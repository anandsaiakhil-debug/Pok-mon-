import { Crown, Eye, Users } from 'lucide-react';
import type { PlayerState } from '@shared/types';
import { formatCurrency } from '../utils/pokemonTypes';

interface PlayerDashboardProps {
  players: PlayerState[];
  pokemonLimit: number;
  myPlayerId: string | null;
  highestBidderId: string | null;
  onInspectPlayer: (player: PlayerState) => void;
}

export function PlayerDashboard({
  players,
  pokemonLimit,
  myPlayerId,
  highestBidderId,
  onInspectPlayer,
}: PlayerDashboardProps) {
  return (
    <section
      aria-label="Live Player Dashboard"
      className="arena-card rounded-3xl border border-slate-700/70 bg-slate-900/80 p-5 shadow-xl backdrop-blur-xl"
    >
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-sky-400" aria-hidden="true" />
          <h2 className="text-lg font-bold text-white">Live Player Scoreboard</h2>
        </div>
        <span className="text-xs font-semibold text-slate-400">
          {players.length} Trainers
        </span>
      </div>

      <div className="space-y-3">
        {players.map((player) => {
          const isMe = player.id === myPlayerId;
          const isLeading = player.id === highestBidderId;
          const isFull = player.pokemonPurchased >= pokemonLimit;
          const budgetPct =
            player.initialBudget > 0
              ? Math.round((player.remainingBudget / player.initialBudget) * 100)
              : 0;

          return (
            <div
              key={player.id}
              className={`rounded-2xl border p-3.5 transition ${
                isLeading
                  ? 'border-amber-400/60 bg-amber-500/10'
                  : isMe
                  ? 'border-sky-400/45 bg-sky-500/10'
                  : 'border-slate-800 bg-slate-950/70'
              }`}
            >
              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      player.isConnected ? 'bg-emerald-400' : 'bg-slate-600'
                    }`}
                    title={player.isConnected ? 'Online' : 'Offline'}
                  />
                  <span className="font-bold text-white">{player.trainerName}</span>
                  {isMe && (
                    <span className="rounded bg-sky-500/30 px-1.5 py-0.5 text-[10px] font-bold uppercase text-sky-200">
                      You
                    </span>
                  )}
                  {isLeading && (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-slate-950">
                      <Crown className="h-3 w-3" aria-hidden="true" />
                      High Bid
                    </span>
                  )}
                  {isFull && (
                    <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-200">
                      Full
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onInspectPlayer(player)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:border-sky-400 hover:text-white"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Collection ({player.pokemonPurchased})</span>
                </button>
              </div>

              {/* Metrics Grid */}
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <div>
                  <dt className="text-slate-400">Initial</dt>
                  <dd className="font-mono-num font-semibold text-slate-200">
                    {formatCurrency(player.initialBudget)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Spent</dt>
                  <dd className="font-mono-num font-semibold text-orange-300">
                    {formatCurrency(player.totalSpent)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Remaining</dt>
                  <dd className="font-mono-num font-bold text-emerald-300">
                    {formatCurrency(player.remainingBudget)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Pokémon</dt>
                  <dd className="font-mono-num font-bold text-white">
                    {player.pokemonPurchased}/{pokemonLimit}{' '}
                    <span className="font-normal text-slate-400">
                      ({player.pokemonRemaining} left)
                    </span>
                  </dd>
                </div>
              </dl>

              {/* Remaining Budget Bar */}
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-400 transition-all duration-300"
                  style={{ width: `${budgetPct}%` }}
                />
              </div>

              {/* Mini Collection Sprites */}
              {player.collection.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {player.collection.map((item) => (
                    <div
                      key={item.auctionItemId}
                      title={`${item.pokemon.displayName} (${formatCurrency(item.purchasePrice)})`}
                      className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-1.5 py-0.5 text-[11px] text-slate-200"
                    >
                      <img
                        src={item.pokemon.spriteUrl}
                        alt={item.pokemon.displayName}
                        className="h-5 w-5 object-contain"
                      />
                      <span className="max-w-[76px] truncate">{item.pokemon.displayName}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

