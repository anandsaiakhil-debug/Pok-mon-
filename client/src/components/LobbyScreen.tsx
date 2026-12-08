import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Link2,
  Play,
  ShieldCheck,
  UserMinus,
  Users,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { REGIONS, type RoomStateSnapshot, type SessionCredentials } from '@shared/types';
import { formatCurrency } from '../utils/pokemonTypes';

interface LobbyScreenProps {
  snapshot: RoomStateSnapshot;
  credentials: SessionCredentials;
  onSetReady: (isReady: boolean) => Promise<unknown>;
  onStartAuction: () => Promise<unknown>;
  onKickPlayer: (playerId: string) => Promise<unknown>;
  onCancelAuction: () => Promise<unknown>;
  onLeave: () => void;
}

export function LobbyScreen({
  snapshot,
  credentials,
  onSetReady,
  onStartAuction,
  onKickPlayer,
  onCancelAuction,
  onLeave,
}: LobbyScreenProps) {
  const isHost = credentials.role === 'host';
  const myPlayer = snapshot.players.find((p) => p.id === credentials.playerId);

  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [lanIps, setLanIps] = useState<string[]>([]);

  useEffect(() => {
    fetch('/api/network-info')
      .then((r) => r.json())
      .then((json) => {
        if (json?.ok && Array.isArray(json.data?.lanIps)) {
          setLanIps(json.data.lanIps);
        }
      })
      .catch(() => {});
  }, []);

  const joinUrl = `${window.location.origin}/?join=${snapshot.roomCode}`;
  const lanJoinUrl =
    lanIps.length > 0
      ? `${window.location.protocol}//${lanIps[0]}:${window.location.port || '80'}/?join=${snapshot.roomCode}`
      : null;

  const readyCount = snapshot.players.filter((p) => p.isReady).length;
  const allReady = snapshot.players.length >= 2 && readyCount === snapshot.players.length;

  const copyText = async (text: string, which: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'code') {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
      }
    } catch {
      // Fallback ignored
    }
  };

  const regionLabels = snapshot.settings.regions
    .map((id) => REGIONS.find((r) => r.id === id)?.label ?? id)
    .join(', ');

  const handleStart = async () => {
    setBusyAction(true);
    try {
      await onStartAuction();
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleReady = async () => {
    if (!myPlayer) return;
    setBusyAction(true);
    try {
      await onSetReady(!myPlayer.isReady);
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      {/* Top Role Banner */}
      <div
        className={`mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-5 py-4 backdrop-blur ${
          isHost
            ? 'border-amber-400/40 bg-amber-500/10'
            : 'border-sky-400/40 bg-sky-500/10'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-xl ${
              isHost ? 'bg-amber-400 text-slate-950' : 'bg-sky-500 text-white'
            }`}
          >
            {isHost ? (
              <Crown className="h-6 w-6" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                  isHost
                    ? 'bg-amber-400/25 text-amber-200'
                    : 'bg-sky-400/25 text-sky-200'
                }`}
              >
                {isHost ? 'Host Lobby Control' : 'Trainer Lobby'}
              </span>
              <span className="text-xs text-slate-400">
                Hosted by <strong className="text-slate-200">{snapshot.hostName}</strong>
              </span>
            </div>
            <h1 className="text-xl font-bold text-white sm:text-2xl">
              {snapshot.settings.auctionName}
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={onLeave}
          className="rounded-xl border border-slate-700 bg-slate-900/80 px-4 py-2 text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
        >
          Leave Lobby
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Room Code + Settings */}
        <div className="space-y-6 lg:col-span-5">
          {/* Room Code Card */}
          <section className="arena-card rounded-3xl border border-slate-700/70 bg-slate-900/80 p-6 shadow-xl">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              Auction Room Code
            </h2>
            <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-slate-950/90 px-4 py-4">
              <span className="font-mono-num text-3xl font-extrabold tracking-[0.22em] text-amber-300 sm:text-4xl">
                {snapshot.roomCode}
              </span>
              <button
                type="button"
                onClick={() => copyText(snapshot.roomCode, 'code')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-amber-400/60 hover:text-white"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copiedCode ? 'Copied!' : 'Copy'}</span>
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                onClick={() => copyText(joinUrl, 'link')}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 py-2.5 text-sm font-semibold text-sky-200 transition hover:bg-sky-500/25"
              >
                <Link2 className="h-4 w-4" aria-hidden="true" />
                <span>{copiedLink ? 'Invite Link Copied!' : 'Copy Invite Link'}</span>
              </button>

              {lanJoinUrl && window.location.hostname === 'localhost' && (
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-300">
                  <div className="font-semibold text-slate-200">
                    Multi-Device LAN Join URL:
                  </div>
                  <div className="font-mono-num mt-1 break-all text-sky-300">{lanJoinUrl}</div>
                </div>
              )}
            </div>
          </section>

          {/* Configured Rules */}
          <section className="arena-card rounded-3xl border border-slate-700/70 bg-slate-900/80 p-6 shadow-xl">
            <h2 className="mb-4 text-base font-bold text-white">Configured Auction Rules</h2>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <dt className="text-xs text-slate-400">Budget / Player</dt>
                <dd className="font-mono-num mt-0.5 font-bold text-amber-300">
                  {formatCurrency(snapshot.settings.initialBudget)}
                </dd>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <dt className="text-xs text-slate-400">Squad Limit</dt>
                <dd className="font-mono-num mt-0.5 font-bold text-white">
                  {snapshot.settings.pokemonLimit} Pokémon
                </dd>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <dt className="text-xs text-slate-400">Starting Bid</dt>
                <dd className="font-mono-num mt-0.5 font-bold text-emerald-300">
                  {formatCurrency(snapshot.settings.startingBid)}
                </dd>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <dt className="text-xs text-slate-400">Min Increment</dt>
                <dd className="font-mono-num mt-0.5 font-bold text-sky-300">
                  +{formatCurrency(snapshot.settings.minIncrement)}
                </dd>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <dt className="text-xs text-slate-400">Round Timer</dt>
                <dd className="font-mono-num mt-0.5 font-bold text-white">
                  {snapshot.settings.timerSeconds}s / Pokémon
                </dd>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <dt className="text-xs text-slate-400">Player Cap</dt>
                <dd className="font-mono-num mt-0.5 font-bold text-white">
                  2 – {snapshot.settings.maxPlayers} Trainers
                </dd>
              </div>
              <div className="col-span-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <dt className="text-xs text-slate-400">Selected Regions</dt>
                <dd className="mt-1 font-medium text-slate-200">{regionLabels}</dd>
              </div>
            </dl>
          </section>
        </div>

        {/* Right Column: Players + Ready/Start Controls */}
        <div className="flex flex-col justify-between gap-6 lg:col-span-7">
          <section className="arena-card flex-1 rounded-3xl border border-slate-700/70 bg-slate-900/80 p-6 shadow-xl">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div className="flex items-center gap-2.5">
                <Users className="h-5 w-5 text-sky-400" aria-hidden="true" />
                <h2 className="text-lg font-bold text-white">
                  Joined Trainers ({snapshot.players.length} / {snapshot.settings.maxPlayers})
                </h2>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  snapshot.players.length >= 2
                    ? 'bg-emerald-500/20 text-emerald-200'
                    : 'bg-amber-500/20 text-amber-200'
                }`}
              >
                {snapshot.players.length < 2
                  ? `Need ${2 - snapshot.players.length} more trainer(s)`
                  : `${readyCount} / ${snapshot.players.length} Ready`}
              </span>
            </div>

            {snapshot.players.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-950/40 px-4 py-12 text-center">
                <Users className="mb-3 h-10 w-10 text-slate-500" aria-hidden="true" />
                <p className="text-base font-semibold text-slate-300">
                  Waiting for trainers to join…
                </p>
                <p className="mt-1 max-w-sm text-sm text-slate-400">
                  Share room code <strong className="text-amber-300">{snapshot.roomCode}</strong>{' '}
                  or send the invite link. Minimum 2 trainers required.
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {snapshot.players.map((player) => {
                  const isMe = player.id === credentials.playerId;
                  return (
                    <li
                      key={player.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 transition ${
                        isMe
                          ? 'border-sky-400/50 bg-sky-500/10'
                          : 'border-slate-800 bg-slate-950/60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-slate-700 to-slate-800 text-sm font-bold text-white">
                          {player.trainerName.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-white">{player.trainerName}</span>
                            {isMe && (
                              <span className="rounded bg-sky-500/30 px-1.5 py-0.5 text-[10px] font-bold uppercase text-sky-200">
                                You
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                            {player.isConnected ? (
                              <span className="inline-flex items-center gap-1 text-emerald-300">
                                <Wifi className="h-3 w-3" aria-hidden="true" />
                                Online
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-slate-500">
                                <WifiOff className="h-3 w-3" aria-hidden="true" />
                                Offline
                              </span>
                            )}
                            <span>•</span>
                            <span className="font-mono-num">
                              Budget: {formatCurrency(player.initialBudget)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        {player.isReady ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-200">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Ready
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-300">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            Waiting
                          </span>
                        )}

                        {isHost && (
                          <button
                            type="button"
                            onClick={() => onKickPlayer(player.id)}
                            aria-label={`Remove ${player.trainerName}`}
                            className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-red-300 transition hover:bg-red-500/25"
                          >
                            <UserMinus className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Action Footer */}
          <div className="arena-card rounded-3xl border border-slate-700/70 bg-slate-900/80 p-5 shadow-xl">
            {isHost ? (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="text-sm text-slate-300">
                  {snapshot.players.length < 2 ? (
                    <span>At least 2 trainers must join before starting.</span>
                  ) : !allReady ? (
                    <span>Waiting for all joined trainers to click Ready.</span>
                  ) : (
                    <span className="font-semibold text-emerald-300">
                      All trainers are ready! Launch the first Pokémon now.
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onCancelAuction}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-200 transition hover:bg-red-500/20"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Cancel Room</span>
                  </button>
                  <button
                    type="button"
                    disabled={!allReady || busyAction}
                    onClick={handleStart}
                    className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 px-6 py-3 text-base font-bold text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Play className="h-5 w-5" aria-hidden="true" />
                    <span>{busyAction ? 'Starting…' : 'Start Auction'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="text-sm text-slate-300">
                  {myPlayer?.isReady
                    ? 'You are ready! Waiting for the host to start the auction.'
                    : 'Click Ready when you are prepared for the first Pokémon.'}
                </div>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={handleToggleReady}
                  className={`inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-base font-bold shadow-lg transition ${
                    myPlayer?.isReady
                      ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                      : 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white hover:brightness-110'
                  }`}
                >
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  <span>{myPlayer?.isReady ? 'Ready! (Click to Unready)' : 'Mark Ready'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

