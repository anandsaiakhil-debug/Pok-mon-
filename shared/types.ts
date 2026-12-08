export type RegionId =
  | 'kanto'
  | 'johto'
  | 'hoenn'
  | 'sinnoh'
  | 'unova'
  | 'kalos'
  | 'alola'
  | 'galar'
  | 'paldea';

export interface RegionDefinition {
  id: RegionId;
  label: string;
  minDex: number;
  maxDex: number;
  generation: string;
}

export const REGIONS: RegionDefinition[] = [
  { id: 'kanto', label: 'Kanto', minDex: 1, maxDex: 151, generation: 'Gen I' },
  { id: 'johto', label: 'Johto', minDex: 152, maxDex: 251, generation: 'Gen II' },
  { id: 'hoenn', label: 'Hoenn', minDex: 252, maxDex: 386, generation: 'Gen III' },
  { id: 'sinnoh', label: 'Sinnoh', minDex: 387, maxDex: 493, generation: 'Gen IV' },
  { id: 'unova', label: 'Unova', minDex: 494, maxDex: 649, generation: 'Gen V' },
  { id: 'kalos', label: 'Kalos', minDex: 650, maxDex: 721, generation: 'Gen VI' },
  { id: 'alola', label: 'Alola', minDex: 722, maxDex: 809, generation: 'Gen VII' },
  { id: 'galar', label: 'Galar', minDex: 810, maxDex: 905, generation: 'Gen VIII' },
  { id: 'paldea', label: 'Paldea', minDex: 906, maxDex: 1025, generation: 'Gen IX' },
];

export type RoomStatus = 'lobby' | 'active' | 'paused' | 'resolving' | 'finished' | 'cancelled';

export type WinnerCriteria =
  | 'none'
  | 'most_pokemon'
  | 'highest_spender'
  | 'most_remaining_budget'
  | 'custom';

export interface RoomSettings {
  auctionName: string;
  initialBudget: number;
  maxPlayers: number;
  regions: RegionId[];
  pokemonLimit: number;
  timerSeconds: number;
  startingBid: number;
  minIncrement: number;
}

export interface PokemonData {
  id: number;
  pokedexNumber: number;
  name: string;
  displayName: string;
  types: string[];
  abilities: string[];
  region: RegionId;
  regionLabel: string;
  imageUrl: string;
  spriteUrl: string;
  baseStats: {
    hp: number;
    attack: number;
    defense: number;
    spAtk: number;
    spDef: number;
    speed: number;
  };
}

export interface PurchasedPokemon {
  auctionItemId: string;
  pokemon: PokemonData;
  purchasePrice: number;
  purchasedAt: number;
  roundNumber: number;
}

export interface PlayerState {
  id: string;
  trainerName: string;
  isReady: boolean;
  isConnected: boolean;
  initialBudget: number;
  totalSpent: number;
  remainingBudget: number;
  pokemonPurchased: number;
  pokemonRemaining: number;
  collection: PurchasedPokemon[];
  joinedAt: number;
}

export interface CurrentAuctionRound {
  auctionItemId: string;
  roundNumber: number;
  pokemon: PokemonData;
  startingBid: number;
  currentHighestBid: number;
  highestBidderId: string | null;
  highestBidderName: string | null;
  bidCount: number;
  startedAt: number;
  endsAt: number;
  pausedRemainingMs: number | null;
  resolutionBanner?: {
    status: 'sold' | 'unsold';
    winnerName: string | null;
    finalPrice: number;
    message: string;
  } | null;
}

export interface BidEntry {
  id: string;
  auctionItemId: string;
  playerId: string;
  trainerName: string;
  amount: number;
  createdAt: number;
}

export interface AuctionHistoryItem {
  id: string;
  roundNumber: number;
  pokemon: PokemonData;
  startingBid: number;
  finalPrice: number | null;
  winnerId: string | null;
  winnerName: string | null;
  bidCount: number;
  status: 'sold' | 'unsold';
  completedAt: number;
}

export interface RoomStateSnapshot {
  roomCode: string;
  status: RoomStatus;
  hostName: string;
  settings: RoomSettings;
  players: PlayerState[];
  currentRound: CurrentAuctionRound | null;
  recentBids: BidEntry[];
  history: AuctionHistoryItem[];
  winnerCriteria: WinnerCriteria;
  customWinnerPlayerId: string | null;
  finishReason: string | null;
  serverNow: number;
  createdAt: number;
}

export interface CreateRoomPayload {
  hostName: string;
  settings: RoomSettings;
}

export interface JoinRoomPayload {
  roomCode: string;
  trainerName: string;
}

export interface SessionCredentials {
  roomCode: string;
  role: 'host' | 'player';
  token: string;
  playerId: string | null;
  displayName: string;
}

export interface ApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

