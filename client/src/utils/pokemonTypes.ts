import type { PlayerState, WinnerCriteria } from '@shared/types';

export interface TypeTheme {
  badgeClass: string;
  glowColor: string;
  borderAccent: string;
  symbol: string;
}

const TYPE_MAP: Record<string, TypeTheme> = {
  fire: {
    badgeClass: 'bg-orange-500/20 text-orange-200 border-orange-400/50',
    glowColor: 'rgba(249, 115, 22, 0.28)',
    borderAccent: 'border-orange-500/40',
    symbol: '🔥',
  },
  water: {
    badgeClass: 'bg-sky-500/20 text-sky-200 border-sky-400/50',
    glowColor: 'rgba(14, 165, 233, 0.28)',
    borderAccent: 'border-sky-500/40',
    symbol: '💧',
  },
  grass: {
    badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
    glowColor: 'rgba(16, 185, 129, 0.28)',
    borderAccent: 'border-emerald-500/40',
    symbol: '🌿',
  },
  electric: {
    badgeClass: 'bg-amber-400/20 text-amber-200 border-amber-300/50',
    glowColor: 'rgba(251, 191, 36, 0.28)',
    borderAccent: 'border-amber-400/40',
    symbol: '⚡',
  },
  psychic: {
    badgeClass: 'bg-pink-500/20 text-pink-200 border-pink-400/50',
    glowColor: 'rgba(236, 72, 153, 0.28)',
    borderAccent: 'border-pink-500/40',
    symbol: '🔮',
  },
  dragon: {
    badgeClass: 'bg-indigo-500/25 text-indigo-200 border-indigo-400/50',
    glowColor: 'rgba(99, 102, 241, 0.30)',
    borderAccent: 'border-indigo-500/45',
    symbol: '🐉',
  },
  ice: {
    badgeClass: 'bg-cyan-400/20 text-cyan-100 border-cyan-300/50',
    glowColor: 'rgba(34, 211, 238, 0.26)',
    borderAccent: 'border-cyan-400/40',
    symbol: '❄️',
  },
  fighting: {
    badgeClass: 'bg-red-500/20 text-red-200 border-red-400/50',
    glowColor: 'rgba(239, 68, 68, 0.28)',
    borderAccent: 'border-red-500/40',
    symbol: '🥊',
  },
  poison: {
    badgeClass: 'bg-purple-500/20 text-purple-200 border-purple-400/50',
    glowColor: 'rgba(168, 85, 247, 0.28)',
    borderAccent: 'border-purple-500/40',
    symbol: '☠️',
  },
  ground: {
    badgeClass: 'bg-yellow-600/25 text-yellow-200 border-yellow-500/50',
    glowColor: 'rgba(202, 138, 4, 0.26)',
    borderAccent: 'border-yellow-600/40',
    symbol: '⛰️',
  },
  flying: {
    badgeClass: 'bg-sky-300/20 text-sky-100 border-sky-300/45',
    glowColor: 'rgba(125, 211, 252, 0.24)',
    borderAccent: 'border-sky-300/40',
    symbol: '🪽',
  },
  bug: {
    badgeClass: 'bg-lime-500/20 text-lime-200 border-lime-400/50',
    glowColor: 'rgba(132, 204, 22, 0.26)',
    borderAccent: 'border-lime-500/40',
    symbol: '🐞',
  },
  rock: {
    badgeClass: 'bg-stone-500/25 text-stone-200 border-stone-400/50',
    glowColor: 'rgba(168, 162, 158, 0.25)',
    borderAccent: 'border-stone-500/40',
    symbol: '🪨',
  },
  ghost: {
    badgeClass: 'bg-violet-500/25 text-violet-200 border-violet-400/50',
    glowColor: 'rgba(139, 92, 246, 0.30)',
    borderAccent: 'border-violet-500/45',
    symbol: '👻',
  },
  dark: {
    badgeClass: 'bg-slate-600/35 text-slate-200 border-slate-400/50',
    glowColor: 'rgba(100, 116, 139, 0.28)',
    borderAccent: 'border-slate-500/45',
    symbol: '🌙',
  },
  steel: {
    badgeClass: 'bg-zinc-400/20 text-zinc-100 border-zinc-300/45',
    glowColor: 'rgba(161, 161, 170, 0.25)',
    borderAccent: 'border-zinc-400/40',
    symbol: '🛡️',
  },
  fairy: {
    badgeClass: 'bg-rose-400/20 text-rose-100 border-rose-300/50',
    glowColor: 'rgba(244, 114, 182, 0.26)',
    borderAccent: 'border-rose-400/40',
    symbol: '✨',
  },
  normal: {
    badgeClass: 'bg-neutral-400/20 text-neutral-200 border-neutral-400/45',
    glowColor: 'rgba(163, 163, 163, 0.22)',
    borderAccent: 'border-neutral-500/40',
    symbol: '⭐',
  },
};

export function getTypeTheme(typeName?: string): TypeTheme {
  const key = (typeName ?? 'normal').toLowerCase();
  return TYPE_MAP[key] ?? TYPE_MAP.normal;
}

export function formatCurrency(amount: number): string {
  return `₽${amount.toLocaleString()}`;
}

export function formatDexNumber(num: number): string {
  return `#${String(num).padStart(4, '0')}`;
}

export function getWinnersByCriteria(
  players: PlayerState[],
  criteria: WinnerCriteria,
  customWinnerPlayerId: string | null
): PlayerState[] {
  if (players.length === 0 || criteria === 'none') return [];

  if (criteria === 'custom') {
    const chosen = players.find((p) => p.id === customWinnerPlayerId);
    return chosen ? [chosen] : [];
  }

  if (criteria === 'most_pokemon') {
    const max = Math.max(...players.map((p) => p.pokemonPurchased));
    if (max === 0) return [];
    return players.filter((p) => p.pokemonPurchased === max);
  }

  if (criteria === 'highest_spender') {
    const max = Math.max(...players.map((p) => p.totalSpent));
    if (max === 0) return [];
    return players.filter((p) => p.totalSpent === max);
  }

  if (criteria === 'most_remaining_budget') {
    const max = Math.max(...players.map((p) => p.remainingBudget));
    return players.filter((p) => p.remainingBudget === max);
  }

  return [];
}

