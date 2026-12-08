import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { PlayerState } from '@shared/types';
import { formatCurrency } from '../utils/pokemonTypes';
import { CollectionGrid } from './CollectionGrid';

interface CollectionModalProps {
  player: PlayerState | null;
  pokemonLimit: number;
  onClose: () => void;
}

export function CollectionModal({
  player,
  pokemonLimit,
  onClose,
}: CollectionModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (player && !dialog.open) {
      dialog.showModal();
    } else if (!player && dialog.open) {
      dialog.close();
    }
  }, [player]);

  // Fallback light dismiss on backdrop click for browsers without closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && outside(e)) dialog.close();
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="collection-modal-title"
      onClose={onClose}
    >
      {player && (
        <div className="w-[min(94vw,880px)] overflow-hidden rounded-3xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-6 py-4">
            <div>
              <h1 id="collection-modal-title" className="text-xl font-bold text-white">
                {player.trainerName}&apos;s Pokémon Collection
              </h1>
              <p className="mt-0.5 text-xs text-slate-400">
                Purchased {player.pokemonPurchased} / {pokemonLimit} Pokémon • Spent{' '}
                <span className="font-mono-num text-amber-300">
                  {formatCurrency(player.totalSpent)}
                </span>{' '}
                • Remaining{' '}
                <span className="font-mono-num text-emerald-300">
                  {formatCurrency(player.remainingBudget)}
                </span>
              </p>
            </div>
            <form method="dialog">
              <button
                autoFocus
                aria-label="Close collection modal"
                className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-300 transition hover:bg-slate-700 hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </form>
          </div>

          <div className="max-h-[70dvh] overflow-y-auto p-6">
            <CollectionGrid
              collection={player.collection}
              emptyMessage={`${player.trainerName} hasn't won any Pokémon yet.`}
            />
          </div>
        </div>
      )}
    </dialog>
  );
}

