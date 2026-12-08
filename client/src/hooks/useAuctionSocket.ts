import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type {
  ApiResult,
  CreateRoomPayload,
  JoinRoomPayload,
  RoomStateSnapshot,
  SessionCredentials,
  WinnerCriteria,
} from '../../../shared/types';

const SESSION_KEY = 'pokebid_session_v1';

function loadStoredSession(): SessionCredentials | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionCredentials;
    if (parsed?.roomCode && parsed?.token && parsed?.role) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredSession(creds: SessionCredentials | null): void {
  try {
    if (creds) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(creds));
    } else {
      sessionStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function useAuctionSocket() {
  const [credentials, setCredentials] = useState<SessionCredentials | null>(() =>
    loadStoredSession()
  );
  const [snapshot, setSnapshot] = useState<RoomStateSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(() => loadStoredSession() !== null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [toastError, setToastError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);

  const applySnapshot = useCallback((next: RoomStateSnapshot) => {
    setSnapshot(next);
    if (typeof next.serverNow === 'number') {
      setServerOffsetMs(next.serverNow - Date.now());
    }
  }, []);

  const clearError = useCallback(() => setToastError(null), []);

  const leaveSession = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    saveStoredSession(null);
    setCredentials(null);
    setSnapshot(null);
    setConnected(false);
    setReconnecting(false);
  }, []);

  useEffect(() => {
    if (!credentials) {
      setReconnecting(false);
      return;
    }

    let cancelled = false;
    setReconnecting(true);

    const socket = io(import.meta.env.VITE_SERVER_URL || undefined, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800,
    });
    socketRef.current = socket;

    const authenticate = () => {
      socket.emit(
        'room:auth',
        {
          roomCode: credentials.roomCode,
          role: credentials.role,
          token: credentials.token,
        },
        (res: ApiResult<RoomStateSnapshot>) => {
          if (cancelled) return;
          setReconnecting(false);
          if (res?.ok && res.data) {
            applySnapshot(res.data);
          } else {
            setToastError(res?.error ?? 'Session expired or room no longer exists.');
            saveStoredSession(null);
            setCredentials(null);
            setSnapshot(null);
          }
        }
      );
    };

    socket.on('connect', () => {
      if (cancelled) return;
      setConnected(true);
      authenticate();
    });

    socket.on('disconnect', () => {
      if (cancelled) return;
      setConnected(false);
    });

    socket.on('room:state', (next: RoomStateSnapshot) => {
      if (cancelled) return;
      applySnapshot(next);
    });

    return () => {
      cancelled = true;
      socket.disconnect();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
    };
  }, [credentials, applySnapshot]);

  const emitWithAck = useCallback(
    <TArgs = undefined>(event: string, payload?: TArgs): Promise<RoomStateSnapshot> => {
      return new Promise((resolve, reject) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          reject(new Error('Not connected to the auction server yet.'));
          return;
        }
        const cb = (res: ApiResult<RoomStateSnapshot>) => {
          if (res?.ok && res.data) {
            applySnapshot(res.data);
            resolve(res.data);
          } else {
            const msg = res?.error ?? 'Action failed.';
            setToastError(msg);
            reject(new Error(msg));
          }
        };
        if (payload === undefined) {
          socket.emit(event, cb);
        } else {
          socket.emit(event, payload, cb);
        }
      });
    },
    [applySnapshot]
  );

  const createRoom = useCallback(
    async (payload: CreateRoomPayload) => {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as ApiResult<{
        snapshot: RoomStateSnapshot;
        credentials: SessionCredentials;
      }>;
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error ?? 'Failed to create auction room.');
      }
      saveStoredSession(json.data.credentials);
      applySnapshot(json.data.snapshot);
      setCredentials(json.data.credentials);
      return json.data;
    },
    [applySnapshot]
  );

  const joinRoom = useCallback(
    async (payload: JoinRoomPayload) => {
      const code = payload.roomCode.trim().toUpperCase();
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trainerName: payload.trainerName }),
      });
      const json = (await res.json()) as ApiResult<{
        snapshot: RoomStateSnapshot;
        credentials: SessionCredentials;
      }>;
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error ?? 'Failed to join auction room.');
      }
      saveStoredSession(json.data.credentials);
      applySnapshot(json.data.snapshot);
      setCredentials(json.data.credentials);
      return json.data;
    },
    [applySnapshot]
  );

  const actions = {
    setReady: (isReady: boolean) => emitWithAck('player:ready', { isReady }),
    placeBid: (amount: number) => emitWithAck('bid:place', { amount }),
    startAuction: () => emitWithAck('host:start'),
    pauseAuction: () => emitWithAck('host:pause'),
    resumeAuction: () => emitWithAck('host:resume'),
    adjustTimer: (deltaSeconds: number) =>
      emitWithAck('host:adjustTimer', { deltaSeconds }),
    skipPokemon: () => emitWithAck('host:skip'),
    manualResolve: () => emitWithAck('host:resolve'),
    endAuction: () => emitWithAck('host:end'),
    cancelAuction: () => emitWithAck('host:cancel'),
    kickPlayer: (playerId: string) => emitWithAck('host:kick', { playerId }),
    setWinnerCriteria: (
      criteria: WinnerCriteria,
      customWinnerPlayerId: string | null = null
    ) => emitWithAck('host:winnerCriteria', { criteria, customWinnerPlayerId }),
  };

  return {
    credentials,
    snapshot,
    connected,
    reconnecting,
    serverOffsetMs,
    toastError,
    clearError,
    createRoom,
    joinRoom,
    leaveSession,
    actions,
  };
}

