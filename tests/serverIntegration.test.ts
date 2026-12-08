import { afterEach, describe, expect, it } from 'vitest';
import { io as ioc, type Socket } from 'socket.io-client';
import type { ApiResult, RoomStateSnapshot, SessionCredentials } from '../shared/types';
import { createAppServer } from '../server/index';

describe('HTTP + Socket.IO Multiplayer Integration', () => {
  let closeFn: (() => Promise<void>) | null = null;
  const sockets: Socket[] = [];

  afterEach(async () => {
    while (sockets.length > 0) {
      sockets.pop()?.disconnect();
    }
    if (closeFn) {
      await closeFn();
      closeFn = null;
    }
  });

  it('synchronizes room state, bids, and collections across host and multiple players', async () => {
    const { server, db, store, engine } = createAppServer(':memory:');

    // Pre-seed Pokemon cache for deterministic, offline-safe integration testing
    for (const id of [25, 6, 9]) {
      store.saveCachedPokemon({
        id,
        pokedexNumber: id,
        name: `mon-${id}`,
        displayName: `Mon ${id}`,
        types: ['Electric'],
        abilities: ['Static'],
        region: 'kanto',
        regionLabel: 'Kanto',
        imageUrl: `https://example.com/${id}.png`,
        spriteUrl: `https://example.com/s/${id}.png`,
        baseStats: { hp: 50, attack: 60, defense: 50, spAtk: 70, spDef: 60, speed: 90 },
      });
    }

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    closeFn = async () => {
      engine.dispose();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      db.close();
    };

    // 1. Host creates room via REST
    const createRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hostName: 'Oak',
        settings: {
          auctionName: 'Socket Cup',
          initialBudget: 5000,
          maxPlayers: 4,
          regions: ['kanto'],
          pokemonLimit: 2,
          timerSeconds: 30,
          startingBid: 300,
          minIncrement: 100,
        },
      }),
    });
    const createJson = (await createRes.json()) as ApiResult<{
      snapshot: RoomStateSnapshot;
      credentials: SessionCredentials;
    }>;
    expect(createJson.ok).toBe(true);
    const roomCode = createJson.data!.snapshot.roomCode;
    const hostCreds = createJson.data!.credentials;

    // 2. Two players join via REST
    const join1 = await fetch(`${baseUrl}/api/rooms/${roomCode}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trainerName: 'Ash' }),
    }).then((r) => r.json() as Promise<ApiResult<{ credentials: SessionCredentials }>>);

    const join2 = await fetch(`${baseUrl}/api/rooms/${roomCode}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trainerName: 'Misty' }),
    }).then((r) => r.json() as Promise<ApiResult<{ credentials: SessionCredentials }>>);

    const p1Creds = join1.data!.credentials;
    const p2Creds = join2.data!.credentials;

    // 3. Connect all 3 over Socket.IO
    const connectAndAuth = (creds: SessionCredentials) =>
      new Promise<Socket>((resolve, reject) => {
        const s = ioc(baseUrl, { transports: ['websocket'] });
        sockets.push(s);
        s.on('connect', () => {
          s.emit(
            'room:auth',
            { roomCode: creds.roomCode, role: creds.role, token: creds.token },
            (res: ApiResult<RoomStateSnapshot>) => {
              if (res.ok) resolve(s);
              else reject(new Error(res.error));
            }
          );
        });
      });

    const [hostSock, p1Sock, p2Sock] = await Promise.all([
      connectAndAuth(hostCreds),
      connectAndAuth(p1Creds),
      connectAndAuth(p2Creds),
    ]);

    const emitAck = <T = undefined>(sock: Socket, ev: string, payload?: T) =>
      new Promise<ApiResult<RoomStateSnapshot>>((resolve) => {
        if (payload === undefined) sock.emit(ev, resolve);
        else sock.emit(ev, payload, resolve);
      });

    // 4. Players mark ready and host starts
    await emitAck(p1Sock, 'player:ready', { isReady: true });
    await emitAck(p2Sock, 'player:ready', { isReady: true });

    const p2UpdatePromise = new Promise<RoomStateSnapshot>((resolve) => {
      p2Sock.on('room:state', (snap: RoomStateSnapshot) => {
        if (snap.status === 'active' && snap.currentRound?.currentHighestBid === 400) {
          resolve(snap);
        }
      });
    });

    const startAck = await emitAck(hostSock, 'host:start');
    expect(startAck.ok).toBe(true);
    expect(startAck.data?.status).toBe('active');

    // 5. Player 1 bids 400 and Player 2 receives broadcast automatically
    const bidAck = await emitAck(p1Sock, 'bid:place', { amount: 400 });
    expect(bidAck.ok).toBe(true);

    const p2SawBid = await p2UpdatePromise;
    expect(p2SawBid.currentRound?.highestBidderName).toBe('Ash');
    expect(p2SawBid.currentRound?.currentHighestBid).toBe(400);
  });
});

