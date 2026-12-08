import { CheckCircle2, History, MinusCircle } from 'lucide-react';
import type { AuctionHistoryItem } from '@shared/types';
import { formatCurrency, formatDexNumber } from '../utils/pokemonTypes';

interface AuctionHistoryPanelProps {
  history: AuctionHistoryItem[];
}

export function AuctionHistoryPanel({ history }: AuctionHistoryPanelProps) {
  return (
    <section
      aria-label="Auction History"
      className="arena-card rounded-3xl border border-slate-700/70 bg-slate-900/80 p-5 shadow-xl backdrop-blur-xl"
    >
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-amber-400" aria-hidden="true" />
          <h2 className="text-lg font-bold text-white">Auction History</h2>
        </div>
        <span className="text-xs font-semibold text-slate-400">
          {history.length} Completed
        </span>
      </div>

      {history.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-800 bg-slate-950/40 px-4 py-6 text-center text-sm text-slate-400">
          Completed Pokémon auctions will appear here with final prices and winners.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-sm">
            <caption className="visually-hidden">
              History of all auctioned Pokémon, winners, final prices, bid counts, and status
            </caption>
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                <th scope="col" className="pb-2.5 pr-3">
                  Pokémon
                </th>
                <th scope="col" className="pb-2.5 pr-3">
                  Winner
                </th>
                <th scope="col" className="pb-2.5 pr-3">
                  Final Price
                </th>
                <th scope="col" className="pb-2.5 pr-3">
                  Bids
                </th>
                <th scope="col" className="pb-2.5">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {history.map((item) => (
                <tr key={item.id} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={item.pokemon.spriteUrl}
                        alt={item.pokemon.displayName}
                        className="h-9 w-9 shrink-0 rounded-lg bg-slate-950 object-contain"
                      />
                      <div>
                        <div className="font-semibold text-white">
                          {item.pokemon.displayName}
                        </div>
                        <div className="font-mono-num text-[11px] text-slate-400">
                          Rd {item.roundNumber} • {formatDexNumber(item.pokemon.pokedexNumber)}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 font-medium text-slate-200">
                    {item.winnerName ?? <span className="text-slate-500">—</span>}
                  </td>
                  <td className="font-mono-num py-2.5 pr-3 font-bold text-amber-300">
                    {item.finalPrice !== null ? (
                      formatCurrency(item.finalPrice)
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                  <td className="font-mono-num py-2.5 pr-3 text-slate-300">
                    {item.bidCount}
                  </td>
                  <td className="py-2.5">
                    {item.status === 'sold' ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-200">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Sold
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-slate-300">
                        <MinusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Unsold
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

