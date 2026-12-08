import { useEffect, useId, useState, type FormEvent } from 'react';
import { AlertCircle, Gavel, Lock, TrendingUp } from 'lucide-react';
import type {
  BidEntry,
  CurrentAuctionRound,
  PlayerState,
  RoomSettings,
  RoomStatus,
} from '@shared/types';
import { formatCurrency } from '../utils/pokemonTypes';

interface BiddingControlsProps {
  round: CurrentAuctionRound;
  status: RoomStatus;
  settings: RoomSettings;
  player: PlayerState;
  recentBids: BidEntry[];
  onPlaceBid: (amount: number) => Promise<unknown>;
}

export function BiddingControls({
  round,
  status,
  settings,
  player,
  recentBids,
  onPlaceBid,
}: BiddingControlsProps) {
  const minRequired =
    round.bidCount === 0
      ? round.startingBid
      : round.currentHighestBid + settings.minIncrement;

  const [customAmount, setCustomAmount] = useState(String(minRequired));
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const inputId = useId();
  const errorId = useId();

  useEffect(() => {
    setCustomAmount(String(minRequired));
    setLocalError(null);
  }, [minRequired, round.auctionItemId]);

  const isHighestBidder = round.highestBidderId === player.id;
  const reachedLimit = player.pokemonPurchased >= settings.pokemonLimit;
  const cannotAffordMin = player.remainingBudget < minRequired;
  const isRoundOpen = status === 'active';

  let blockReason: string | null = null;
  if (status === 'paused') {
    blockReason = 'Auction is paused by the host.';
  } else if (status === 'resolving') {
    blockReason = 'Round completed — loading next Pokémon…';
  } else if (reachedLimit) {
    blockReason = `You have reached your limit of ${settings.pokemonLimit} Pokémon.`;
  } else if (isHighestBidder) {
    blockReason = 'You already hold the highest bid!';
  } else if (cannotAffordMin) {
    blockReason = `Insufficient budget for next bid (${formatCurrency(minRequired)}).`;
  }

  const canBidAmount = (amt: number) =>
    isRoundOpen &&
    !submitting &&
    !reachedLimit &&
    !isHighestBidder &&
    amt >= minRequired &&
    amt <= player.remainingBudget;

  const quickButtons =
    round.bidCount === 0
      ? [
          { label: `Start ${formatCurrency(round.startingBid)}`, amount: round.startingBid },
          {
            label: `+${formatCurrency(settings.minIncrement)}`,
            amount: round.startingBid + settings.minIncrement,
          },
          {
            label: `+${formatCurrency(settings.minIncrement * 3)}`,
            amount: round.startingBid + settings.minIncrement * 3,
          },
          {
            label: `+${formatCurrency(settings.minIncrement * 5)}`,
            amount: round.startingBid + settings.minIncrement * 5,
          },
        ]
      : [
          {
            label: `+${formatCurrency(settings.minIncrement)}`,
            amount: round.currentHighestBid + settings.minIncrement,
          },
          {
            label: `+${formatCurrency(settings.minIncrement * 2)}`,
            amount: round.currentHighestBid + settings.minIncrement * 2,
          },
          {
            label: `+${formatCurrency(settings.minIncrement * 5)}`,
            amount: round.currentHighestBid + settings.minIncrement * 5,
          },
          {
            label: `+${formatCurrency(settings.minIncrement * 10)}`,
            amount: round.currentHighestBid + settings.minIncrement * 10,
          },
        ];

  const submitBid = async (amount: number) => {
    setLocalError(null);
    if (!Number.isFinite(amount) || !Number.isInteger(amount)) {
      setLocalError('Enter a whole number bid amount.');
      return;
    }
    if (amount < minRequired) {
      setLocalError(`Bid must be at least ${formatCurrency(minRequired)}.`);
      return;
    }
    if (amount > player.remainingBudget) {
      setLocalError(
        `Bid exceeds your remaining budget (${formatCurrency(player.remainingBudget)}).`
      );
      return;
    }
    setSubmitting(true);
    try {
      await onPlaceBid(amount);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Bid rejected.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCustomSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitBid(Math.floor(Number(customAmount)));
  };

  return (
    <section
      aria-label="Trainer Bidding Panel"
      className="arena-card rounded-3xl border border-sky-500/35 bg-slate-900/85 p-5 shadow-xl backdrop-blur-xl sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-200">
            Trainer Bidding Console
          </span>
          <h3 className="mt-1 text-lg font-bold text-white">{player.trainerName}</h3>
        </div>
        <div className="flex flex-wrap gap-3 text-right">
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-1.5">
            <div className="text-[11px] text-slate-400">Your Budget Left</div>
            <div className="font-mono-num text-base font-bold text-emerald-300">
              {formatCurrency(player.remainingBudget)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-1.5">
            <div className="text-[11px] text-slate-400">Squad Slots</div>
            <div className="font-mono-num text-base font-bold text-white">
              {player.pokemonPurchased} / {settings.pokemonLimit}
            </div>
          </div>
        </div>
      </div>

      {blockReason && (
        <div
          role="status"
          className={`mb-4 flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium ${
            isHighestBidder
              ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-100'
              : 'border-amber-400/40 bg-amber-500/15 text-amber-100'
          }`}
        >
          <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{blockReason}</span>
        </div>
      )}

      {/* Quick Bid Increment Buttons */}
      <div className="mb-4">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Quick Bid Increments (Min valid: {formatCurrency(minRequired)})
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {quickButtons.map((btn) => {
            const enabled = canBidAmount(btn.amount);
            return (
              <button
                key={btn.label}
                type="button"
                disabled={!enabled}
                onClick={() => submitBid(btn.amount)}
                className="flex flex-col items-center justify-center rounded-2xl border border-amber-400/45 bg-gradient-to-b from-amber-500/20 to-amber-600/10 px-3 py-2.5 text-center transition hover:border-amber-300 hover:from-amber-500/35 hover:to-amber-600/20 active:scale-[0.98] disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-slate-950/50 disabled:opacity-45"
              >
                <span className="font-mono-num text-sm font-extrabold text-amber-200">
                  {btn.label}
                </span>
                <span className="font-mono-num text-[11px] text-slate-300">
                  Total {formatCurrency(btn.amount)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Bid Form */}
      <form onSubmit={handleCustomSubmit} className="space-y-2">
        <label
          htmlFor={inputId}
          className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
        >
          Custom Bid Amount (₽)
        </label>
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <input
            id={inputId}
            type="number"
            min={minRequired}
            max={Math.max(minRequired, player.remainingBudget)}
            value={customAmount}
            onChange={(e) => {
              setCustomAmount(e.target.value);
              setLocalError(null);
            }}
            aria-invalid={localError ? 'true' : 'false'}
            aria-describedby={localError ? errorId : undefined}
            disabled={!isRoundOpen || reachedLimit || isHighestBidder || cannotAffordMin}
            className="font-mono-num flex-1 rounded-xl border border-slate-700 bg-slate-950/85 px-4 py-3 text-lg font-bold text-white focus:border-amber-400 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!canBidAmount(Math.floor(Number(customAmount)))}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-3 text-base font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Gavel className="h-5 w-5" aria-hidden="true" />
            <span>{submitting ? 'Placing…' : 'Place Bid'}</span>
          </button>
        </div>
        {localError && (
          <p
            id={errorId}
            role="alert"
            className="flex items-center gap-1.5 text-sm font-medium text-red-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{localError}</span>
          </p>
        )}
      </form>

      {/* Live Bid Feed */}
      <div className="mt-5 border-t border-slate-800 pt-4">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
          <TrendingUp className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          <span>Live Bid Activity</span>
        </div>
        {recentBids.length === 0 ? (
          <p className="text-xs text-slate-500">No bids placed on this Pokémon yet.</p>
        ) : (
          <ul className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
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
    </section>
  );
}

