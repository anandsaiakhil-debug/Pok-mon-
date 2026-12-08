import { useEffect, useState } from 'react';
import { Crown, Layers, ShieldCheck, Wifi, WifiOff } from 'lucide-react';
import type { PlayerState, RoomStateSnapshot, SessionCredentials } from '@shared/types';
import { PokemonStageCard } from './PokemonStageCard';
import { BiddingControls } from './BiddingControls';
import { HostControlDeck } from './HostControlDeck';
import { PlayerDashboard } from './PlayerDashboard';
import { AuctionHistoryPanel } from './AuctionHistoryPanel';
import { CollectionGrid } from './CollectionGrid';
import { CollectionModal } from './CollectionModal';

interface AuctionArenaProps {
  snapshot: RoomStateSnapshot;
  credentials: SessionCredentials;
  connected: boolean;
  serverOffsetMs: number;
  actions: {
    placeBid: (amount: number) => Promise<unknown>;
    pauseAuction: () => Promise<unknown>;
    resumeAuction: () => Promise<unknown>;
    adjustTimer: (deltaSeconds: number) => Promise<unknown>;
    skipPokemon: () => Promise<unknown>;
    manualResolve: () => Promise<unknown>;
    endAuction: () => Promise<unknown>;
    cancelAuction: () => Promise<unknown>;
  };
  onLeave: () => void;
}

export function AuctionArena({
  snapshot,
  credentials,
  connected,
  serverOffsetMs,
  actions,
  onLeave,
}: AuctionArenaProps) {
  const isHost = credentials.role === 'host';
  const myPlayer = snapshot.players.find((p) => p.id === credentials.playerId) ?? null;

  const [inspectedPlayerId, setInspectedPlayerId] = useState<string | null>(null);
  const [bottomTab, setBottomTab] = useState<'collections' | 'history'>('collections');
  const [selectedCollectionTab, setSelectedCollectionTab] = useState<string>(
    () => credentials.playerId ?? snapshot.players[0]?.id ?? ''
  );
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const inspectedPlayer =
    snapshot.players.find((p) => p.id === inspectedPlayerId) ?? null;

  // Keep selected collection tab valid
  useEffect(() => {
    if (
      snapshot.players.length > 0 &&
      !snapshot.players.some((p) => p.id === selectedCollectionTab)
    ) {
      setSelectedCollectionTab(credentials.playerId ?? snapshot.players[0].id);
    }
  }, [snapshot.players, selectedCollectionTab, credentials.playerId]);

  // Announce round transitions politely for screen readers
  useEffect(() => {
    const round = snapshot.currentRound;
    if (!round) return;
    if (snapshot.status === 'resolving' && round.resolutionBanner) {
      setLiveAnnouncement(round.resolutionBanner.message);
    } else if (snapshot.status === 'active' && round.bidCount === 0) {
      setLiveAnnouncement(
        `Round ${round.roundNumber}: ${round.pokemon.displayName} is up for auction starting at ${round.startingBid}.`
      );
    }
  }, [
    snapshot.currentRound?.auctionItemId,
    snapshot.status,
    snapshot.currentRound?.resolutionBanner?.message,
  ]);

  const activeCollectionPlayer: PlayerState | undefined =
    snapshot.players.find((p) => p.id === selectedCollectionTab) ?? snapshot.players[0];

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 lg:py-6">
      {/* Centralized Screen Reader Announcement */}
      <div className="visually-hidden" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Top Arena Header */}
      <header
        className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 backdrop-blur ${
          isHost
            ? 'border-amber-400/45 bg-amber-500/10'
            : 'border-sky-400/35 bg-slate-900/80'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-xl ${
              isHost ? 'bg-amber-400 text-slate-950' : 'bg-sky-500 text-white'
            }`}
          >
            {isHost ? (
              <Crown className="h-5 w-5" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold text-white sm:text-xl">
                {snapshot.settings.auctionName}
              </h1>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                  isHost
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-sky-500/25 text-sky-200'
                }`}
              >
                {isHost ? 'Host Dashboard' : `Trainer: ${credentials.displayName}`}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
              <span>
                Room:{' '}
                <strong className="font-mono-num text-amber-300">{snapshot.roomCode}</strong>
              </span>
              <span>•</span>
              <span>
                Squad Limit:{' '}
                <strong className="font-mono-num text-slate-200">
                  {snapshot.settings.pokemonLimit}
                </strong>
              </span>
              <span>•</span>
              <span>
                Min Inc:{' '}
                <strong className="font-mono-num text-slate-200">
                  ₽{snapshot.settings.minIncrement.toLocaleString()}
                </strong>
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
              connected
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : 'border-red-400/40 bg-red-500/15 text-red-200'
            }`}
          >
            {connected ? (
              <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{connected ? 'Live Sync' : 'Reconnecting…'}</span>
          </span>
          <button
            type="button"
            onClick={onLeave}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            Exit Room
          </button>
        </div>
      </header>

      {/* Main Arena Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Stage: Current Pokémon + Controls */}
        <div className="space-y-6 lg:col-span-7">
          {snapshot.currentRound ? (
            <>
              <PokemonStageCard
                round={snapshot.currentRound}
                status={snapshot.status}
                timerSeconds={snapshot.settings.timerSeconds}
                serverOffsetMs={serverOffsetMs}
              />

              {isHost ? (
                <HostControlDeck
                  status={snapshot.status}
                  round={snapshot.currentRound}
                  recentBids={snapshot.recentBids}
                  onPause={actions.pauseAuction}
                  onResume={actions.resumeAuction}
                  onAdjustTimer={actions.adjustTimer}
                  onSkip={actions.skipPokemon}
                  onResolve={actions.manualResolve}
                  onEndAuction={actions.endAuction}
                  onCancelAuction={actions.cancelAuction}
                />
              ) : (
                myPlayer && (
                  <BiddingControls
                    round={snapshot.currentRound}
                    status={snapshot.status}
                    settings={snapshot.settings}
                    player={myPlayer}
                    recentBids={snapshot.recentBids}
                    onPlaceBid={actions.placeBid}
                  />
                )
              )}
            </>
          ) : (
            <div className="arena-card rounded-3xl border border-slate-700 bg-slate-900/80 p-10 text-center text-slate-300">
              Loading next Pokémon…
            </div>
          )}
        </div>

        {/* Right Column: Live Player Scoreboard */}
        <div className="lg:col-span-5">
          <PlayerDashboard
            players={snapshot.players}
            pokemonLimit={snapshot.settings.pokemonLimit}
            myPlayerId={credentials.playerId}
            highestBidderId={snapshot.currentRound?.highestBidderId ?? null}
            onInspectPlayer={(p) => setInspectedPlayerId(p.id)}
          />
        </div>
      </div>

      {/* Bottom Section: Collections Explorer + Auction History */}
      <div className="mt-6">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBottomTab('collections')}
            aria-pressed={bottomTab === 'collections'}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition ${
              bottomTab === 'collections'
                ? 'border-sky-400 bg-sky-500/20 text-white'
                : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
            <span>Trainer Collections</span>
          </button>
          <button
            type="button"
            onClick={() => setBottomTab('history')}
            aria-pressed={bottomTab === 'history'}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition ${
              bottomTab === 'history'
                ? 'border-amber-400 bg-amber-500/20 text-white'
                : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>Auction History ({snapshot.history.length})</span>
          </button>
        </div>

        {bottomTab === 'collections' ? (
          <section
            aria-label="Trainer Pokémon Collections"
            className="arena-card rounded-3xl border border-slate-700/70 bg-slate-900/80 p-5 shadow-xl"
          >
            <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
              {snapshot.players.map((p) => {
                const active = p.id === activeCollectionPlayer?.id;
                const isMe = p.id === credentials.playerId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedCollectionTab(p.id)}
                    className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                      active
                        ? 'border-sky-400 bg-sky-500/20 text-white'
                        : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                    }`}
                  >
                    {p.trainerName}
                    {isMe ? ' (You)' : ''} • {p.pokemonPurchased}/
                    {snapshot.settings.pokemonLimit}
                  </button>
                );
              })}
            </div>

            {activeCollectionPlayer && (
              <CollectionGrid
                collection={activeCollectionPlayer.collection}
                emptyMessage={`${activeCollectionPlayer.trainerName} hasn't acquired any Pokémon yet.`}
              />
            )}
          </section>
        ) : (
          <AuctionHistoryPanel history={snapshot.history} />
        )}
      </div>

      {/* Inspect Any Player's Collection Modal */}
      <CollectionModal
        player={inspectedPlayer}
        pokemonLimit={snapshot.settings.pokemonLimit}
        onClose={() => setInspectedPlayerId(null)}
      />
    </div>
  );
}

