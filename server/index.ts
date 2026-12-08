import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { Server, type Socket } from 'socket.io';
import type {
  ApiResult,
  CreateRoomPayload,
  JoinRoomPayload,
  RoomStateSnapshot,
  SessionCredentials,
  WinnerCriteria,
} from '../shared/types';
import { createDatabase, AuctionStore } from './db';
import { PokeApiService } from './pokeapi';
import { AuctionEngine } from './auctionEngine';

interface SocketAuthData {
  roomCode?: string;
  role?: 'host' | 'player';
  token?: string;
  playerId?: string | null;
}

type AckFn = (res: ApiResult<RoomStateSnapshot>) => void;

function getLanAddresses(): string[] {
  const interfaces = os.networkInterfaces();
  const ips: string[] = [];
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        ips.push(entry.address);
      }
    }
  }
  return ips;
}

export function createAppServer(dbPath?: string, pokeFetcher?: typeof fetch) {
  const db = createDatabase(dbPath);
  const store = new AuctionStore(db);
  const pokeApi = new PokeApiService(store, pokeFetcher);
  const engine = new AuctionEngine(store, pokeApi);

  const app = express();
  app.use(cors());
  app.use(express.json());

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
  });

  engine.setOnRoomUpdate((roomCode, snapshot) => {
    io.to(`room:${roomCode}`).emit('room:state', snapshot);
  });
  engine.resumePendingTimersOnBoot();

  // Track active socket count per playerId so page refresh does not flicker offline
  const playerSocketCounts = new Map<string, number>();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, serverNow: Date.now() });
  });

  app.get('/api/network-info', (_req, res) => {
    res.json({
      ok: true,
      data: {
        lanIps: getLanAddresses(),
        serverPort: Number(process.env.PORT ?? 3001),
      },
    });
  });

  app.post('/api/rooms', async (req, res) => {
    try {
      const payload = req.body as CreateRoomPayload;
      const result = await engine.createRoom(payload);
      res.status(201).json({ ok: true, data: result });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to create room.',
      });
    }
  });

  app.post('/api/rooms/:code/join', async (req, res) => {
    try {
      const payload: JoinRoomPayload = {
        roomCode: req.params.code,
        trainerName: req.body?.trainerName ?? '',
      };
      const result = await engine.joinRoom(payload);
      res.status(200).json({ ok: true, data: result });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to join room.',
      });
    }
  });

  app.post('/api/rooms/:code/verify', (req, res) => {
    const code = req.params.code.toUpperCase();
    const { role, token } = req.body as { role?: 'host' | 'player'; token?: string };
    if (!role || !token) {
      res.status(400).json({ ok: false, error: 'Missing session credentials.' });
      return;
    }
    const auth = engine.authenticateSocket(code, role, token);
    if (!auth.valid) {
      res.status(401).json({ ok: false, error: 'Session is invalid or expired.' });
      return;
    }
    const snapshot = store.getSnapshot(code);
    if (!snapshot) {
      res.status(404).json({ ok: false, error: 'Room not found.' });
      return;
    }
    res.json({ ok: true, data: { snapshot, playerId: auth.playerId } });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const snapshot = store.getSnapshot(req.params.code.toUpperCase());
    if (!snapshot) {
      res.status(404).json({ ok: false, error: 'Room not found.' });
      return;
    }
    res.json({ ok: true, data: snapshot });
  });

  const handleAction = async (
    ack: AckFn | undefined,
    fn: () => Promise<RoomStateSnapshot> | RoomStateSnapshot
  ) => {
    try {
      const snapshot = await fn();
      ack?.({ ok: true, data: snapshot });
    } catch (err) {
      ack?.({
        ok: false,
        error: err instanceof Error ? err.message : 'Action failed.',
      });
    }
  };

  io.on('connection', (socket: Socket) => {
    const authData = socket.data as SocketAuthData;

    socket.on(
      'room:auth',
      (
        creds: Pick<SessionCredentials, 'roomCode' | 'role' | 'token'>,
        ack?: AckFn
      ) => {
        const code = creds.roomCode?.trim().toUpperCase();
        if (!code || !creds.role || !creds.token) {
          ack?.({ ok: false, error: 'Missing credentials.' });
          return;
        }
        const verified = engine.authenticateSocket(code, creds.role, creds.token);
        if (!verified.valid) {
          ack?.({ ok: false, error: 'Invalid or expired room session.' });
          return;
        }

        // Leave previous room if any
        if (authData.roomCode && authData.roomCode !== code) {
          socket.leave(`room:${authData.roomCode}`);
        }

        authData.roomCode = code;
        authData.role = creds.role;
        authData.token = creds.token;
        authData.playerId = verified.playerId;

        socket.join(`room:${code}`);

        if (creds.role === 'player' && verified.playerId) {
          const prev = playerSocketCounts.get(verified.playerId) ?? 0;
          playerSocketCounts.set(verified.playerId, prev + 1);
          engine.setPlayerConnection(code, verified.playerId, true);
        }

        const snapshot = store.getSnapshot(code);
        if (snapshot) {
          socket.emit('room:state', snapshot);
          ack?.({ ok: true, data: snapshot });
        } else {
          ack?.({ ok: false, error: 'Room not found.' });
        }
      }
    );

    socket.on('player:ready', (payload: { isReady: boolean }, ack?: AckFn) => {
      if (!authData.roomCode || authData.role !== 'player' || !authData.token) {
        ack?.({ ok: false, error: 'Not authenticated as a player.' });
        return;
      }
      handleAction(ack, () =>
        engine.setPlayerReady(authData.roomCode!, authData.token!, Boolean(payload?.isReady))
      );
    });

    socket.on('bid:place', (payload: { amount: number }, ack?: AckFn) => {
      if (!authData.roomCode || authData.role !== 'player' || !authData.token) {
        ack?.({ ok: false, error: 'Only joined players can place bids.' });
        return;
      }
      handleAction(ack, () =>
        engine.placeBid(authData.roomCode!, authData.token!, payload?.amount)
      );
    });

    socket.on('host:start', (ack?: AckFn) => {
      if (!authData.roomCode || authData.role !== 'host' || !authData.token) {
        ack?.({ ok: false, error: 'Only the host can start the auction.' });
        return;
      }
      handleAction(ack, () => engine.startAuction(authData.roomCode!, authData.token!));
    });

    socket.on('host:pause', (ack?: AckFn) => {
      if (!authData.roomCode || authData.role !== 'host' || !authData.token) {
        ack?.({ ok: false, error: 'Only the host can pause the auction.' });
        return;
      }
      handleAction(ack, () => engine.pauseAuction(authData.roomCode!, authData.token!));
    });

    socket.on('host:resume', (ack?: AckFn) => {
      if (!authData.roomCode || authData.role !== 'host' || !authData.token) {
        ack?.({ ok: false, error: 'Only the host can resume the auction.' });
        return;
      }
      handleAction(ack, () => engine.resumeAuction(authData.roomCode!, authData.token!));
    });

    socket.on('host:adjustTimer', (payload: { deltaSeconds: number }, ack?: AckFn) => {
      if (!authData.roomCode || authData.role !== 'host' || !authData.token) {
        ack?.({ ok: false, error: 'Only the host can adjust the timer.' });
        return;
      }
      handleAction(ack, () =>
        engine.adjustTimer(
          authData.roomCode!,
          authData.token!,
          Number(payload?.deltaSeconds ?? 0)
        )
      );
    });

    socket.on('host:skip', (ack?: AckFn) => {
      if (!authData.roomCode || authData.role !== 'host' || !authData.token) {
        ack?.({ ok: false, error: 'Only the host can skip a Pokémon.' });
        return;
      }
      handleAction(ack, () => engine.skipPokemon(authData.roomCode!, authData.token!));
    });

    socket.on('host:resolve', (ack?: AckFn) => {
      if (!authData.roomCode || authData.role !== 'host' || !authData.token) {
        ack?.({ ok: false, error: 'Only the host can manually resolve an auction.' });
        return;
      }
      handleAction(ack, () => engine.manualResolve(authData.roomCode!, authData.token!));
    });

    socket.on('host:end', (ack?: AckFn) => {
      if (!authData.roomCode || authData.role !== 'host' || !authData.token) {
        ack?.({ ok: false, error: 'Only the host can end the auction.' });
        return;
      }
      handleAction(ack, () => engine.endAuction(authData.roomCode!, authData.token!));
    });

    socket.on('host:cancel', (ack?: AckFn) => {
      if (!authData.roomCode || authData.role !== 'host' || !authData.token) {
        ack?.({ ok: false, error: 'Only the host can cancel the auction.' });
        return;
      }
      handleAction(ack, () => engine.cancelAuction(authData.roomCode!, authData.token!));
    });

    socket.on('host:kick', (payload: { playerId: string }, ack?: AckFn) => {
      if (!authData.roomCode || authData.role !== 'host' || !authData.token) {
        ack?.({ ok: false, error: 'Only the host can remove players.' });
        return;
      }
      handleAction(ack, () =>
        engine.kickPlayer(authData.roomCode!, authData.token!, payload?.playerId)
      );
    });

    socket.on(
      'host:winnerCriteria',
      (
        payload: { criteria: WinnerCriteria; customWinnerPlayerId?: string | null },
        ack?: AckFn
      ) => {
        if (!authData.roomCode || authData.role !== 'host' || !authData.token) {
          ack?.({ ok: false, error: 'Only the host can choose winner criteria.' });
          return;
        }
        handleAction(ack, () =>
          engine.setWinnerCriteria(
            authData.roomCode!,
            authData.token!,
            payload.criteria,
            payload.customWinnerPlayerId ?? null
          )
        );
      }
    );

    socket.on('disconnect', () => {
      if (authData.role === 'player' && authData.playerId && authData.roomCode) {
        const nextCount = Math.max(
          0,
          (playerSocketCounts.get(authData.playerId) ?? 1) - 1
        );
        if (nextCount === 0) {
          playerSocketCounts.delete(authData.playerId);
          engine.setPlayerConnection(authData.roomCode, authData.playerId, false);
        } else {
          playerSocketCounts.set(authData.playerId, nextCount);
        }
      }
    });
  });

  // Serve built client assets when running in production mode
  const clientDistDir = path.resolve(process.cwd(), 'dist', 'client');
  if (fs.existsSync(path.join(clientDistDir, 'index.html'))) {
    app.use(express.static(clientDistDir));
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  return { app, server, io, db, store, engine };
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 3001);
  const { server } = createAppServer();
  server.listen(port, '0.0.0.0', () => {
    const ips = getLanAddresses();
    console.log(`[Server] Pokémon Auction Server listening on http://localhost:${port}`);
    for (const ip of ips) {
      console.log(`[Server] LAN URL: http://${ip}:${port}`);
    }
  });
}
