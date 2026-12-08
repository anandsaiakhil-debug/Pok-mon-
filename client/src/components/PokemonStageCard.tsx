import { useEffect, useState } from 'react';
import { Flame, Gavel, Pause, Shield, Sparkles, Timer } from 'lucide-react';
import type { CurrentAuctionRound, RoomStatus } from '@shared/types';
import { formatCurrency, formatDexNumber, getTypeTheme } from '../utils/pokemonTypes';

interface PokemonStageCardProps {
  round: CurrentAuctionRound;
  status: RoomStatus;
  timerSeconds: number;
  serverOffsetMs: number;
}

export function PokemonStageCard({
  round,
  status,
  timerSeconds,
  serverOffsetMs,
}: PokemonStageCardProps) {
  const [remainingMs, setRemainingMs] = useState(() =>
    status === 'paused' && round.pausedRemainingMs !== null
      ? round.pausedRemainingMs
      : Math.max(0, round.endsAt - (Date.now() + serverOffsetMs))
  );

  useEffect(() => {
    if (status === 'paused' && round.pausedRemainingMs !== null) {
      setRemainingMs(round.pausedRemainingMs);
      return;
    }
    if (status === 'resolving') {
      setRemainingMs(0);
      return;
    }

    const update = () => {
      const serverNow = Date.now() + serverOffsetMs;
      setRemainingMs(Math.max(0, round.endsAt - serverNow));
    };
    update();
    const id = window.setInterval(update, 100);
    return () => window.clearInterval(id);
  }, [round.endsAt, round.pausedRemainingMs, status, serverOffsetMs]);

  const totalMs = Math.max(1000, timerSeconds * 1000);
  const progress = Math.min(1, Math.max(0, remainingMs / totalMs));
  const secondsLeft = Math.ceil(remainingMs / 1000);
  const isUrgent = status === 'active' && secondsLeft <= 5;

  const primaryType = getTypeTheme(round.pokemon.types[0]);
  const ringCircumference = 2 * Math.PI * 26;
  const ringOffset = ringCircumference * (1 - progress);

  const statRows = [
    { label: 'HP', val: round.pokemon.baseStats.hp },
    { label: 'ATK', val: round.pokemon.baseStats.attack },
    { label: 'DEF', val: round.pokemon.baseStats.defense },
    { label: 'SPA', val: round.pokemon.baseStats.spAtk },
    { label: 'SPD', val: round.pokemon.baseStats.spDef },
    { label: 'SPE', val: round.pokemon.baseStats.speed },
  ];

  return (
    <section
      aria-label={`Current Pokémon: ${round.pokemon.displayName}`}
      className={`arena-card relative overflow-hidden rounded-3xl border bg-slate-900/85 p-5 shadow-2xl backdrop-blur-xl sm:p-6 ${primaryType.borderAccent}`}
    >
      {/* Ambient Type Glow */}
      <div
        className="pointer-events-none absolute -top-20 right-0 h-72 w-72 rounded-full blur-3xl"
        style={{ background: primaryType.glowColor }}
        aria-hidden="true"
      />

      {/* Resolution Overlay Banner */}
      {status === 'resolving' && round.resolutionBanner && (
        <div
          role="status"
          aria-live="polite"
          className={`absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center backdrop-blur-md ${
            round.resolutionBanner.status === 'sold'
              ? 'bg-emerald-950/85 text-emerald-50'
              : 'bg-slate-950/88 text-slate-100'
          }`}
        >
          <div
            className={`mb-3 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-extrabold uppercase tracking-widest ${
              round.resolutionBanner.status === 'sold'
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-slate-700 text-slate-200'
            }`}
          >
            <Gavel className="h-4 w-4" aria-hidden="true" />
            <span>{round.resolutionBanner.status === 'sold' ? 'Pokémon Sold!' : 'Unsold'}</span>
          </div>
          <p className="max-w-md text-xl font-extrabold sm:text-2xl">
            {round.resolutionBanner.message}
          </p>
          <p className="mt-2 text-sm opacity-80">Preparing next Pokémon…</p>
        </div>
      )}

      {/* Top Row: Round + Dex + Timer */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-slate-700 bg-slate-950/80 px-3 py-1 text-xs font-bold uppercase tracking-wider text-slate-300">
            Round #{round.roundNumber}
          </span>
          <span className="font-mono-num rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-200">
            {formatDexNumber(round.pokemon.pokedexNumber)}
          </span>
          <span className="rounded-full border border-sky-400/35 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-200">
            {round.pokemon.regionLabel} Region
          </span>
        </div>

        {/* Countdown Clock */}
        <div
          className={`flex items-center gap-3 rounded-2xl border px-3.5 py-2 transition ${
            status === 'paused'
              ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
              : isUrgent
              ? 'animate-pulse border-red-400/70 bg-red-500/20 text-red-100'
              : 'border-slate-700 bg-slate-950/80 text-white'
          }`}
        >
          <div className="relative flex h-12 w-12 items-center justify-center">
            <svg className="h-12 w-12 -rotate-90" viewBox="0 0 60 60" aria-hidden="true">
              <circle
                cx="30"
                cy="30"
                r="26"
                fill="none"
                stroke="rgba(148, 163, 184, 0.2)"
                strokeWidth="5"
              />
              <circle
                cx="30"
                cy="30"
                r="26"
                fill="none"
                stroke={
                  status === 'paused'
                    ? '#fbbf24'
                    : isUrgent
                    ? '#f87171'
                    : '#34d399'
                }
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-[stroke-dashoffset] duration-100 ease-linear"
              />
            </svg>
            {status === 'paused' ? (
              <Pause className="absolute h-4 w-4 text-amber-300" aria-hidden="true" />
            ) : (
              <Timer className="absolute h-4 w-4 opacity-80" aria-hidden="true" />
            )}
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider opacity-75">
              {status === 'paused' ? 'Paused' : 'Time Left'}
            </div>
            <div className="font-mono-num text-2xl font-extrabold leading-none">
              {secondsLeft}s
            </div>
          </div>
        </div>
      </div>

      {/* Timer Linear Bar */}
      <div className="relative z-10 mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className={`h-full rounded-full transition-[width] duration-100 ease-linear ${
            status === 'paused'
              ? 'bg-amber-400'
              : isUrgent
              ? 'bg-red-500'
              : 'bg-gradient-to-r from-emerald-400 to-sky-400'
          }`}
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      </div>

      {/* Main Content Grid: Artwork + Info */}
      <div className="relative z-10 mt-5 grid items-center gap-6 md:grid-cols-12">
        {/* Artwork Stage */}
        <div className="flex flex-col items-center md:col-span-5">
          <div
            className="relative flex aspect-square w-full max-w-[260px] items-center justify-center rounded-3xl border border-slate-700/60 bg-slate-950/75 p-4 shadow-inner"
            style={{
              backgroundImage: `radial-gradient(circle at center, ${primaryType.glowColor}, transparent 72%)`,
            }}
          >
            <img
              src={round.pokemon.imageUrl}
              alt={`${round.pokemon.displayName} official artwork`}
              className="animate-float-slow h-full w-full object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.65)]"
            />
          </div>
        </div>

        {/* Details & Current Bid */}
        <div className="space-y-4 md:col-span-7">
          <div>
            <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {round.pokemon.displayName}
            </h2>

            {/* Type Badges */}
            <div className="mt-2.5 flex flex-wrap gap-2">
              {round.pokemon.types.map((typeName) => {
                const theme = getTypeTheme(typeName);
                return (
                  <span
                    key={typeName}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wide ${theme.badgeClass}`}
                  >
                    <span aria-hidden="true">{theme.symbol}</span>
                    <span>{typeName}</span>
                  </span>
                );
              })}
            </div>
          </div>

          {/* Abilities */}
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span>Abilities / Skills</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {round.pokemon.abilities.map((ability) => (
                <span
                  key={ability}
                  className="rounded-xl border border-slate-700 bg-slate-950/75 px-3 py-1 text-xs font-medium text-slate-200"
                >
                  {ability}
                </span>
              ))}
            </div>
          </div>

          {/* Compact Base Stats */}
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Shield className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              <span>Base Combat Stats</span>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {statRows.map((s) => (
                <div
                  key={s.label}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 px-2 py-1.5 text-center"
                >
                  <div className="text-[10px] font-bold text-slate-400">{s.label}</div>
                  <div className="font-mono-num text-sm font-bold text-slate-100">{s.val}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Bid Price Display */}
          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-3.5">
              <div className="text-xs font-medium text-slate-400">Starting Bid</div>
              <div className="font-mono-num mt-1 text-xl font-bold text-slate-200">
                {formatCurrency(round.startingBid)}
              </div>
            </div>

            <div
              key={`${round.auctionItemId}-${round.bidCount}`}
              className="animate-bid-pop rounded-2xl border border-amber-400/50 bg-gradient-to-br from-amber-500/20 to-orange-500/10 p-3.5"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-amber-200">
                <span className="inline-flex items-center gap-1">
                  <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                  Current Highest Bid
                </span>
                <span className="font-mono-num">{round.bidCount} bids</span>
              </div>
              <div className="font-mono-num mt-1 text-2xl font-extrabold text-amber-300">
                {round.bidCount > 0
                  ? formatCurrency(round.currentHighestBid)
                  : 'No Bids Yet'}
              </div>
              <div className="mt-1 truncate text-xs text-slate-200">
                {round.highestBidderName ? (
                  <>
                    Leading:{' '}
                    <strong className="text-white">{round.highestBidderName}</strong>
                  </>
                ) : (
                  <span className="text-slate-400">
                    Open at {formatCurrency(round.startingBid)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

