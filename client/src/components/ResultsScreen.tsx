import { useState } from 'react';
import {
  Award,
  Coins,
  Crown,
  PiggyBank,
  RotateCcw,
  Sparkles,
  Trophy,
  XOctagon,
} from 'lucide-react';
import type {
  RoomStateSnapshot,
  SessionCredentials,
  WinnerCriteria,
} from '@shared/types';
import { formatCurrency, getWinnersByCriteria } from '../utils/pokemonTypes';
import { CollectionGrid } from './CollectionGrid';
import { AuctionHistoryPanel } from './AuctionHistoryPanel';

interface ResultsScreenProps {
  snapshot: RoomStateSnapshot;
  credentials: SessionCredentials;
  onSetWinnerCriteria: (
    criteria: WinnerCriteria,
    customWinnerPlayerId?: string | null
  ) => Promise<unknown>;
  onLeave: () => void;
}

const CRITERIA_OPTIONS: Array<{ value: WinnerCriteria; label: string }> = [
  { value: 'none', label: 'Show Statistics Only (No Automatic Winner)' },
  { value: 'most_pokemon', label: 'Most Pokémon Purchased' },
  { value: 'highest_spender', label: 'Highest Total Amount Spent' },
  { value: 'most_remaining_budget', label: 'Most Remaining Budget' },
  { value: 'custom', label: "Host's Selected Winner" },
];

export function ResultsScreen({
  snapshot,
  credentials,
  onSetWinnerCriteria,
  onLeave,
}: ResultsScreenProps) {
  const isHost = credentials.role === 'host';
  const isCancelled = snapshot.status === 'cancelled';
  const [updatingCriteria, setUpdatingCriteria] = useState(false);

  const soldItems = snapshot.history.filter((h) => h.status === 'sold');
  const unsoldItems = snapshot.history.filter((h) => h.status === 'unsold');
  const totalVolume = snapshot.players.reduce((sum, p) => sum + p.totalSpent, 0);
  const totalBids = snapshot.history.reduce((sum, h) => sum + h.bidCount, 0);

  const maxSpent =
    snapshot.players.length > 0
      ? Math.max(...snapshot.players.map((p) => p.totalSpent))
      : 0;
  const highestSpenders =
    maxSpent > 0 ? snapshot.players.filter((p) => p.totalSpent === maxSpent) : [];

  const maxRemaining =
    snapshot.players.length > 0
      ? Math.max(...snapshot.players.map((p) => p.remainingBudget))
      : 0;
  const mostRemainingPlayers = snapshot.players.filter(
    (p) => p.remainingBudget === maxRemaining
  );

  const selectedWinners = getWinnersByCriteria(
    snapshot.players,
    snapshot.winnerCriteria,
    snapshot.customWinnerPlayerId
  );

  const handleCriteriaChange = async (
    criteria: WinnerCriteria,
    customId: string | null = snapshot.customWinnerPlayerId
  ) => {
    setUpdatingCriteria(true);
    try {
      const targetCustom =
        criteria === 'custom'
          ? customId ?? snapshot.players[0]?.id ?? null
          : null;
      await onSetWinnerCriteria(criteria, targetCustom);
    } finally {
      setUpdatingCriteria(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      {/* Header Banner */}
      <header
        className={`arena-card mb-6 rounded-3xl border p-6 shadow-2xl backdrop-blur-xl sm:p-8 ${
          isCancelled
            ? 'border-red-400/40 bg-red-950/30'
            : 'border-amber-400/40 bg-gradient-to-br from-slate-900/95 via-slate-900/90 to-amber-950/30'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-200">
              {isCancelled ? (
                <>
                  <XOctagon className="h-4 w-4 text-red-300" aria-hidden="true" />
                  <span>Auction Cancelled</span>
                </>
              ) : (
                <>
                  <Trophy className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <span>Final Auction Results</span>
                </>
              )}
            </div>
            <h1 className="text-2xl font-extrabold text-white sm:text-4xl">
              {snapshot.settings.auctionName}
            </h1>
            <p className="mt-1.5 text-sm text-slate-300">
              {snapshot.finishReason ?? 'The auction has concluded.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onLeave}
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg transition hover:brightness-110"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
        </div>

        {/* Summary Stats */}
        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
            <dt className="text-xs text-slate-400">Pokémon Auctioned</dt>
            <dd className="font-mono-num mt-1 text-2xl font-extrabold text-white">
              {snapshot.history.length}
            </dd>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
            <dt className="text-xs text-slate-400">Sold / Unsold</dt>
            <dd className="font-mono-num mt-1 text-2xl font-extrabold text-emerald-300">
              {soldItems.length}{' '}
              <span className="text-base font-semibold text-slate-400">
                / {unsoldItems.length}
              </span>
            </dd>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
            <dt className="text-xs text-slate-400">Total Volume Spent</dt>
            <dd className="font-mono-num mt-1 text-2xl font-extrabold text-amber-300">
              {formatCurrency(totalVolume)}
            </dd>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
            <dt className="text-xs text-slate-400">Total Bids Placed</dt>
            <dd className="font-mono-num mt-1 text-2xl font-extrabold text-sky-300">
              {totalBids}
            </dd>
          </div>
        </dl>
      </header>

      {/* Financial Highlights + Host Winner Criteria */}
      {!isCancelled && (
        <div className="mb-6 grid gap-5 lg:grid-cols-12">
          {/* Highest Spender */}
          <div className="arena-card rounded-3xl border border-orange-400/35 bg-slate-900/80 p-5 lg:col-span-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-300">
              <Coins className="h-4 w-4" aria-hidden="true" />
              <span>Highest Spending Player</span>
            </div>
            <div className="mt-2 text-xl font-extrabold text-white">
              {highestSpenders.length > 0
                ? highestSpenders.map((p) => p.trainerName).join(', ')
                : 'No purchases made'}
            </div>
            <div className="font-mono-num mt-1 text-sm font-bold text-orange-200">
              Total Spent: {formatCurrency(maxSpent)}
            </div>
          </div>

          {/* Most Remaining Budget */}
          <div className="arena-card rounded-3xl border border-emerald-400/35 bg-slate-900/80 p-5 lg:col-span-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <PiggyBank className="h-4 w-4" aria-hidden="true" />
              <span>Most Remaining Budget</span>
            </div>
            <div className="mt-2 text-xl font-extrabold text-white">
              {mostRemainingPlayers.length > 0
                ? mostRemainingPlayers.map((p) => p.trainerName).join(', ')
                : '—'}
            </div>
            <div className="font-mono-num mt-1 text-sm font-bold text-emerald-200">
              Remaining: {formatCurrency(maxRemaining)}
            </div>
          </div>

          {/* Host Winner Criteria Control */}
          <div className="arena-card rounded-3xl border border-amber-400/45 bg-amber-500/10 p-5 lg:col-span-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Crown className="h-4 w-4" aria-hidden="true" />
              <span>Winner Criteria (Host Choice)</span>
            </div>

            {isHost ? (
              <div className="mt-2.5 space-y-2.5">
                <label htmlFor="winner-criteria-select" className="visually-hidden">
                  Choose winner criteria
                </label>
                <select
                  id="winner-criteria-select"
                  disabled={updatingCriteria}
                  value={snapshot.winnerCriteria}
                  onChange={(e) =>
                    handleCriteriaChange(e.target.value as WinnerCriteria)
                  }
                  className="w-full rounded-xl border border-amber-400/40 bg-slate-950 px-3 py-2 text-sm font-semibold text-white focus:border-amber-300 focus:outline-none"
                >
                  {CRITERIA_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                {snapshot.winnerCriteria === 'custom' && (
                  <div>
                    <label htmlFor="custom-winner-select" className="visually-hidden">
                      Select custom winner trainer
                    </label>
                    <select
                      id="custom-winner-select"
                      disabled={updatingCriteria}
                      value={snapshot.customWinnerPlayerId ?? ''}
                      onChange={(e) => handleCriteriaChange('custom', e.target.value)}
                      className="w-full rounded-xl border border-amber-400/40 bg-slate-950 px-3 py-2 text-sm font-semibold text-white focus:border-amber-300 focus:outline-none"
                    >
                      {snapshot.players.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.trainerName} ({p.pokemonPurchased} Pokémon)
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-200">
                {
                  CRITERIA_OPTIONS.find((c) => c.value === snapshot.winnerCriteria)
                    ?.label
                }
              </p>
            )}

            {selectedWinners.length > 0 && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-300/50 bg-amber-400/20 px-3 py-2 text-sm font-bold text-amber-100">
                <Award className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <span>
                  Winner{selectedWinners.length > 1 ? 's' : ''}:{' '}
                  {selectedWinners.map((w) => w.trainerName).join(' & ')}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* All Players & Their Collections */}
      <section className="mb-8 space-y-5" aria-label="Trainer Final Squads">
        <h2 className="flex items-center gap-2 text-xl font-extrabold text-white">
          <Sparkles className="h-5 w-5 text-amber-400" aria-hidden="true" />
          <span>All Trainers & Final Pokémon Collections</span>
        </h2>

        {snapshot.players.map((player) => {
          const isWinner = selectedWinners.some((w) => w.id === player.id);
          return (
            <div
              key={player.id}
              className={`arena-card rounded-3xl border p-5 shadow-xl ${
                isWinner
                  ? 'border-amber-400 bg-gradient-to-br from-amber-500/15 to-slate-900/90'
                  : 'border-slate-700/70 bg-slate-900/80'
              }`}
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-800 text-base font-bold text-white">
                    {player.trainerName.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-xl font-bold text-white">{player.trainerName}</h3>
                      {isWinner && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-extrabold uppercase text-slate-950">
                          <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                          Selected Winner
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400">
                      Initial Budget: {formatCurrency(player.initialBudget)}
                    </p>
                  </div>
                </div>

                <dl className="flex flex-wrap gap-4 text-sm">
                  <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3.5 py-2">
                    <dt className="text-[11px] text-slate-400">Pokémon Purchased</dt>
                    <dd className="font-mono-num font-bold text-white">
                      {player.pokemonPurchased} / {snapshot.settings.pokemonLimit}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3.5 py-2">
                    <dt className="text-[11px] text-slate-400">Total Spent</dt>
                    <dd className="font-mono-num font-bold text-orange-300">
                      {formatCurrency(player.totalSpent)}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3.5 py-2">
                    <dt className="text-[11px] text-slate-400">Remaining Budget</dt>
                    <dd className="font-mono-num font-bold text-emerald-300">
                      {formatCurrency(player.remainingBudget)}
                    </dd>
                  </div>
                </dl>
              </div>

              <CollectionGrid
                collection={player.collection}
                emptyMessage={`${player.trainerName} did not purchase any Pokémon.`}
              />
            </div>
          );
        })}
      </section>

      {/* Complete History */}
      <AuctionHistoryPanel history={snapshot.history} />
    </div>
  );
}

