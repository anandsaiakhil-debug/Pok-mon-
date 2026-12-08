import { useRef, useState } from 'react';
import {
  CheckCircle,
  Clock,
  Crown,
  Flag,
  Pause,
  Play,
  SkipForward,
  TrendingUp,
  XOctagon,
} from 'lucide-react';
import type { BidEntry, CurrentAuctionRound, RoomStatus } from '@shared/types';
import { formatCurrency } from '../utils/pokemonTypes';

interface HostControlDeckProps {
  status: RoomStatus;
  round: CurrentAuctionRound;
  recentBids: BidEntry[];
  onPause: () => Promise<unknown>;
  onResume: () => Promise<unknown>;
  onAdjustTimer: (deltaSeconds: number) => Promise<unknown>;
  onSkip: () => Promise<unknown>;
  onResolve: () => Promise<unknown>;
  onEndAuction: () => Promise<unknown>;
  onCancelAuction: () => Promise<unknown>;
}

export function HostControlDeck({
  status,
  round,
  recentBids,
  onPause,
  onResume,
  onAdjustTimer,
  onSkip,
  onResolve,
  onEndAuction,
  onCancelAuction,
}: HostControlDeckProps) {
  const [busy, setBusy] = useState(false);
  const [confirmMode, setConfirmMode] = useState<'end' | 'cancel' | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const openConfirm = (mode: 'end' | 'cancel') => {
    setConfirmMode(mode);
    dialogRef.current?.showModal();
  };

  const handleConfirmClose = async () => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const result = dialog.returnValue;
    dialog.returnValue = '';
    if (result === 'confirm' && confirmMode) {
      await run(confirmMode === 'end' ? onEndAuction : onCancelAuction);
    }
    setConfirmMode(null);
  };

  const isResolving = status === 'resolving';

  return (
    <section
      aria-label="Host Command Deck"
      className="arena-card rounded-3xl border-2 border-amber-400/50 bg-gradient-to-b from-amber-950/35 to-slate-900/90 p-5 shadow-xl backdrop-blur-xl sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/20 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-slate-950">
            <Crown className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
              Host Command Deck
            </span>
            <h3 className="text-lg font-bold text-white">Live Auction Controls</h3>
          </div>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
            status === 'paused'
              ? 'bg-amber-500/25 text-amber-200'
              : status === 'resolving'
              ? 'bg-sky-500/25 text-sky-200'
              : 'bg-emerald-500/25 text-emerald-200'
          }`}
        >
          {status}
        </span>
      </div>

      {/* Primary Controls */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {status === 'paused' ? (
          <button
            type="button"
            disabled={busy || isResolving}
            onClick={() => run(onResume)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>Resume</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={busy || isResolving}
            onClick={() => run(onPause)}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/20 px-4 py-3 text-sm font-bold text-amber-100 transition hover:bg-amber-500/30 disabled:opacity-50"
          >
            <Pause className="h-4 w-4" aria-hidden="true" />
            <span>Pause</span>
          </button>
        )}

        <button
          type="button"
          disabled={busy || isResolving}
          onClick={() => run(onResolve)}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/20 px-4 py-3 text-sm font-bold text-emerald-100 transition hover:bg-emerald-500/30 disabled:opacity-50"
        >
          <CheckCircle className="h-4 w-4" aria-hidden="true" />
          <span>
            {round.bidCount > 0 ? 'Resolve & Sell' : 'Resolve Unsold'}
          </span>
        </button>

        <button
          type="button"
          disabled={busy || isResolving}
          onClick={() => run(onSkip)}
          className="col-span-2 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-4 py-3 text-sm font-bold text-slate-100 transition hover:bg-slate-700 disabled:opacity-50 sm:col-span-1"
        >
          <SkipForward className="h-4 w-4" aria-hidden="true" />
          <span>Skip Pokémon</span>
        </button>
      </div>

      {/* Timer Adjustment & End/Cancel */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
            <Clock className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            Adjust Timer:
          </span>
          {[-5, 10, 30].map((delta) => (
            <button
              key={delta}
              type="button"
              disabled={busy || isResolving}
              onClick={() => run(() => onAdjustTimer(delta))}
              className="font-mono-num rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-200 transition hover:border-sky-400 hover:text-white disabled:opacity-45"
            >
              {delta > 0 ? `+${delta}s` : `${delta}s`}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => openConfirm('end')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-200 transition hover:bg-sky-500/25"
          >
            <Flag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>End Auction</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => openConfirm('cancel')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-400/45 bg-red-500/15 px-3 py-1.5 text-xs font-bold text-red-200 transition hover:bg-red-500/25"
          >
            <XOctagon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cancel</span>
          </button>
        </div>
      </div>

      {/* Live Bid Feed */}
      <div className="mt-4 border-t border-slate-800/80 pt-3">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
          <TrendingUp className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
          <span>Live Bid Stream</span>
        </div>
        {recentBids.length === 0 ? (
          <p className="text-xs text-slate-500">Waiting for opening bid…</p>
        ) : (
          <ul className="max-h-32 space-y-1.5 overflow-y-auto pr-1">
            {recentBids.slice(0, 8).map((bid, idx) => (
              <li
                key={bid.id}
                className={`flex items-center justify-between rounded-lg px-3 py-1.5 text-xs ${
                  idx === 0
                    ? 'border border-amber-400/35 bg-amber-500/15 font-semibold text-amber-100'
                    : 'bg-slate-950/60 text-slate-300'
                }`}
              >
                <span>{bid.trainerName}</span>
                <span className="font-mono-num font-bold">{formatCurrency(bid.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Native Accessible Confirmation Modal */}
      <dialog
        ref={dialogRef}
        aria-labelledby="host-confirm-title"
        onClose={handleConfirmClose}
      >
        <div className="w-[min(92vw,420px)] rounded-3xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-2xl">
          <h1 id="host-confirm-title" className="text-xl font-bold text-white">
            {confirmMode === 'end' ? 'End Auction Now?' : 'Cancel Entire Auction?'}
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            {confirmMode === 'end'
              ? 'This will close bidding immediately and take all trainers to the Final Results screen.'
              : 'This will cancel the auction room for all connected trainers.'}
          </p>
          <form method="dialog" className="mt-6 flex justify-end gap-3">
            <button
              value="cancel"
              autoFocus
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-700"
            >
              Keep Playing
            </button>
            <button
              value="confirm"
              className={`rounded-xl px-4 py-2 text-sm font-bold ${
                confirmMode === 'end'
                  ? 'bg-sky-500 text-white hover:bg-sky-400'
                  : 'bg-red-500 text-white hover:bg-red-400'
              }`}
            >
              {confirmMode === 'end' ? 'End Auction' : 'Cancel Auction'}
            </button>
          </form>
        </div>
      </dialog>
    </section>
  );
}

