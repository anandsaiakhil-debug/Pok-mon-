import type { PurchasedPokemon } from '@shared/types';
import { formatCurrency, formatDexNumber, getTypeTheme } from '../utils/pokemonTypes';

interface CollectionGridProps {
  collection: PurchasedPokemon[];
  emptyMessage?: string;
}

export function CollectionGrid({
  collection,
  emptyMessage = 'No Pokémon purchased yet.',
}: CollectionGridProps) {
  if (collection.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-950/50 px-4 py-8 text-center text-sm text-slate-400">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
      {collection.map((entry) => {
        const primary = getTypeTheme(entry.pokemon.types[0]);
        return (
          <article
            key={entry.auctionItemId}
            className={`arena-card flex flex-col justify-between rounded-2xl border bg-slate-950/80 p-4 shadow-md transition hover:border-slate-500 ${primary.borderAccent}`}
            style={{
              backgroundImage: `radial-gradient(circle at top right, ${primary.glowColor}, transparent 62%)`,
            }}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/90 p-1.5">
                <img
                  src={entry.pokemon.imageUrl}
                  alt={entry.pokemon.displayName}
                  className="h-full w-full object-contain"
                  loading="lazy"
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num text-[11px] font-bold text-slate-400">
                    {formatDexNumber(entry.pokemon.pokedexNumber)}
                  </span>
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                    {entry.pokemon.regionLabel}
                  </span>
                </div>
                <h4 className="mt-0.5 truncate text-base font-bold text-white">
                  {entry.pokemon.displayName}
                </h4>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {entry.pokemon.types.map((t) => {
                    const theme = getTypeTheme(t);
                    return (
                      <span
                        key={t}
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${theme.badgeClass}`}
                      >
                        <span aria-hidden="true">{theme.symbol}</span>
                        <span>{t}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-3 border-t border-slate-800/90 pt-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Skills / Abilities
              </div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {entry.pokemon.abilities.map((ab) => (
                  <span
                    key={ab}
                    className="rounded-lg border border-slate-800 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-200"
                  >
                    {ab}
                  </span>
                ))}
              </div>

              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-slate-400">Purchase Price</span>
                <span className="font-mono-num rounded-lg bg-amber-500/15 px-2.5 py-0.5 font-bold text-amber-300">
                  {formatCurrency(entry.purchasePrice)}
                </span>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

