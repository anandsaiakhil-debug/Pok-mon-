import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AuctionHistoryItem,
  BidEntry,
  CurrentAuctionRound,
  PlayerState,
  PokemonData,
  PurchasedPokemon,
  RoomSettings,
  RoomStateSnapshot,
  RoomStatus,
  WinnerCriteria,
} from '../shared/types';

export interface RoomRow {
  room_code: string;
  host_name: string;
  host_token: string;
  status: RoomStatus;
  settings_json: string;
  winner_criteria: WinnerCriteria;
  custom_winner_player_id: string | null;
  finish_reason: string | null;
  current_round_id: string | null;
  round_ends_at: number | null;
  paused_remaining_ms: number | null;
  created_at: number;
  updated_at: number;
}

export interface PlayerRow {
  id: string;
  room_code: string;
  trainer_name: string;
  token: string;
  is_ready: number;
  is_connected: number;
  initial_budget: number;
  total_spent: number;
  remaining_budget: number;
  pokemon_purchased: number;
  joined_at: number;
}

export interface AuctionItemRow {
  id: string;
  room_code: string;
  round_number: number;
  pokemon_id: number;
  pokemon_json: string;
  starting_bid: number;
  current_highest_bid: number;
  highest_bidder_id: string | null;
  highest_bidder_name: string | null;
  bid_count: number;
  status: 'active' | 'sold' | 'unsold';
  started_at: number;
  completed_at: number | null;
}

export interface CollectionRow {
  id: string;
  room_code: string;
  player_id: string;
  auction_item_id: string;
  pokemon_id: number;
  pokemon_json: string;
  purchase_price: number;
  round_number: number;
  purchased_at: number;
}

export interface BidRow {
  id: string;
  room_code: string;
  auction_item_id: string;
  player_id: string;
  trainer_name: string;
  amount: number;
  created_at: number;
}

export function createDatabase(dbPath?: string): DatabaseSync {
  const targetPath =
    dbPath ?? process.env.DB_PATH ?? path.resolve(process.cwd(), 'data', 'pokemon_auction.db');

  if (targetPath !== ':memory:') {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS rooms (
      room_code TEXT PRIMARY KEY,
      host_name TEXT NOT NULL,
      host_token TEXT NOT NULL,
      status TEXT NOT NULL,
      settings_json TEXT NOT NULL,
      winner_criteria TEXT NOT NULL DEFAULT 'none',
      custom_winner_player_id TEXT,
      finish_reason TEXT,
      current_round_id TEXT,
      round_ends_at INTEGER,
      paused_remaining_ms INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY,
      room_code TEXT NOT NULL,
      trainer_name TEXT NOT NULL,
      token TEXT NOT NULL,
      is_ready INTEGER NOT NULL DEFAULT 0,
      is_connected INTEGER NOT NULL DEFAULT 1,
      initial_budget INTEGER NOT NULL,
      total_spent INTEGER NOT NULL DEFAULT 0,
      remaining_budget INTEGER NOT NULL,
      pokemon_purchased INTEGER NOT NULL DEFAULT 0,
      joined_at INTEGER NOT NULL,
      FOREIGN KEY (room_code) REFERENCES rooms(room_code) ON DELETE CASCADE,
      UNIQUE (room_code, trainer_name)
    );

    CREATE TABLE IF NOT EXISTS pokemon_cache (
      id INTEGER PRIMARY KEY,
      data_json TEXT NOT NULL,
      cached_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auction_items (
      id TEXT PRIMARY KEY,
      room_code TEXT NOT NULL,
      round_number INTEGER NOT NULL,
      pokemon_id INTEGER NOT NULL,
      pokemon_json TEXT NOT NULL,
      starting_bid INTEGER NOT NULL,
      current_highest_bid INTEGER NOT NULL DEFAULT 0,
      highest_bidder_id TEXT,
      highest_bidder_name TEXT,
      bid_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      completed_at INTEGER,
      FOREIGN KEY (room_code) REFERENCES rooms(room_code) ON DELETE CASCADE,
      UNIQUE (room_code, pokemon_id)
    );

    CREATE TABLE IF NOT EXISTS bids (
      id TEXT PRIMARY KEY,
      room_code TEXT NOT NULL,
      auction_item_id TEXT NOT NULL,
      player_id TEXT NOT NULL,
      trainer_name TEXT NOT NULL,
      amount INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (room_code) REFERENCES rooms(room_code) ON DELETE CASCADE,
      FOREIGN KEY (auction_item_id) REFERENCES auction_items(id) ON DELETE CASCADE,
      FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS collections (
      id TEXT PRIMARY KEY,
      room_code TEXT NOT NULL,
      player_id TEXT NOT NULL,
      auction_item_id TEXT NOT NULL UNIQUE,
      pokemon_id INTEGER NOT NULL,
      pokemon_json TEXT NOT NULL,
      purchase_price INTEGER NOT NULL,
      round_number INTEGER NOT NULL,
      purchased_at INTEGER NOT NULL,
      FOREIGN KEY (room_code) REFERENCES rooms(room_code) ON DELETE CASCADE,
      FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
      UNIQUE (room_code, pokemon_id)
    );

    CREATE INDEX IF NOT EXISTS idx_players_room ON players(room_code);
    CREATE INDEX IF NOT EXISTS idx_items_room ON auction_items(room_code, round_number);
    CREATE INDEX IF NOT EXISTS idx_bids_item ON bids(auction_item_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_collections_player ON collections(room_code, player_id);
  `);

  return db;
}

export class AuctionStore {
  constructor(public readonly db: DatabaseSync) {}

  getCachedPokemon(id: number): PokemonData | null {
    const row = this.db
      .prepare('SELECT data_json FROM pokemon_cache WHERE id = ?')
      .get(id) as { data_json: string } | undefined;
    if (!row) return null;
    return JSON.parse(row.data_json) as PokemonData;
  }

  saveCachedPokemon(pokemon: PokemonData): void {
    this.db
      .prepare(
        'INSERT OR REPLACE INTO pokemon_cache (id, data_json, cached_at) VALUES (?, ?, ?)'
      )
      .run(pokemon.id, JSON.stringify(pokemon), Date.now());
  }

  getRoomRow(roomCode: string): RoomRow | null {
    const row = this.db
      .prepare('SELECT * FROM rooms WHERE room_code = ?')
      .get(roomCode.toUpperCase()) as RoomRow | undefined;
    return row ?? null;
  }

  getPlayers(roomCode: string): PlayerRow[] {
    return this.db
      .prepare('SELECT * FROM players WHERE room_code = ? ORDER BY joined_at ASC')
      .all(roomCode) as unknown as PlayerRow[];
  }

  getPlayerById(playerId: string): PlayerRow | null {
    const row = this.db
      .prepare('SELECT * FROM players WHERE id = ?')
      .get(playerId) as PlayerRow | undefined;
    return row ?? null;
  }

  getPlayerByToken(roomCode: string, token: string): PlayerRow | null {
    const row = this.db
      .prepare('SELECT * FROM players WHERE room_code = ? AND token = ?')
      .get(roomCode, token) as PlayerRow | undefined;
    return row ?? null;
  }

  getUsedPokemonIds(roomCode: string): Set<number> {
    const rows = this.db
      .prepare('SELECT pokemon_id FROM auction_items WHERE room_code = ?')
      .all(roomCode) as unknown as { pokemon_id: number }[];
    return new Set(rows.map((r) => r.pokemon_id));
  }

  getRecentPrimaryTypes(roomCode: string, limit = 3): string[] {
    const rows = this.db
      .prepare(
        'SELECT pokemon_json FROM auction_items WHERE room_code = ? ORDER BY round_number DESC LIMIT ?'
      )
      .all(roomCode, limit) as unknown as { pokemon_json: string }[];
    return rows
      .map((r) => (JSON.parse(r.pokemon_json) as PokemonData).types[0])
      .filter(Boolean);
  }

  getNextRoundNumber(roomCode: string): number {
    const row = this.db
      .prepare('SELECT COALESCE(MAX(round_number), 0) AS max_round FROM auction_items WHERE room_code = ?')
      .get(roomCode) as { max_round: number };
    return (row?.max_round ?? 0) + 1;
  }

  getAuctionItemById(id: string): AuctionItemRow | null {
    const row = this.db
      .prepare('SELECT * FROM auction_items WHERE id = ?')
      .get(id) as AuctionItemRow | undefined;
    return row ?? null;
  }

  getSnapshot(
    roomCode: string,
    resolutionBanner?: CurrentAuctionRound['resolutionBanner']
  ): RoomStateSnapshot | null {
    const room = this.getRoomRow(roomCode);
    if (!room) return null;

    const settings = JSON.parse(room.settings_json) as RoomSettings;
    const playerRows = this.getPlayers(room.room_code);
    const collectionRows = this.db
      .prepare('SELECT * FROM collections WHERE room_code = ? ORDER BY purchased_at ASC')
      .all(room.room_code) as unknown as CollectionRow[];

    const collectionsByPlayer = new Map<string, PurchasedPokemon[]>();
    for (const row of collectionRows) {
      const list = collectionsByPlayer.get(row.player_id) ?? [];
      list.push({
        auctionItemId: row.auction_item_id,
        pokemon: JSON.parse(row.pokemon_json) as PokemonData,
        purchasePrice: row.purchase_price,
        purchasedAt: row.purchased_at,
        roundNumber: row.round_number,
      });
      collectionsByPlayer.set(row.player_id, list);
    }

    const players: PlayerState[] = playerRows.map((p) => ({
      id: p.id,
      trainerName: p.trainer_name,
      isReady: p.is_ready === 1,
      isConnected: p.is_connected === 1,
      initialBudget: p.initial_budget,
      totalSpent: p.total_spent,
      remainingBudget: p.remaining_budget,
      pokemonPurchased: p.pokemon_purchased,
      pokemonRemaining: Math.max(0, settings.pokemonLimit - p.pokemon_purchased),
      collection: collectionsByPlayer.get(p.id) ?? [],
      joinedAt: p.joined_at,
    }));

    let currentRound: CurrentAuctionRound | null = null;
    let recentBids: BidEntry[] = [];

    if (room.current_round_id) {
      const item = this.getAuctionItemById(room.current_round_id);
      if (item) {
        currentRound = {
          auctionItemId: item.id,
          roundNumber: item.round_number,
          pokemon: JSON.parse(item.pokemon_json) as PokemonData,
          startingBid: item.starting_bid,
          currentHighestBid: item.current_highest_bid,
          highestBidderId: item.highest_bidder_id,
          highestBidderName: item.highest_bidder_name,
          bidCount: item.bid_count,
          startedAt: item.started_at,
          endsAt: room.round_ends_at ?? Date.now(),
          pausedRemainingMs: room.paused_remaining_ms,
          resolutionBanner: resolutionBanner ?? null,
        };

        const bidRows = this.db
          .prepare(
            'SELECT * FROM bids WHERE auction_item_id = ? ORDER BY created_at DESC, amount DESC LIMIT 20'
          )
          .all(item.id) as unknown as BidRow[];
        recentBids = bidRows.map((b) => ({
          id: b.id,
          auctionItemId: b.auction_item_id,
          playerId: b.player_id,
          trainerName: b.trainer_name,
          amount: b.amount,
          createdAt: b.created_at,
        }));
      }
    }

    const historyRows = this.db
      .prepare(
        "SELECT * FROM auction_items WHERE room_code = ? AND status IN ('sold', 'unsold') ORDER BY round_number DESC"
      )
      .all(room.room_code) as unknown as AuctionItemRow[];

    const history: AuctionHistoryItem[] = historyRows.map((h) => ({
      id: h.id,
      roundNumber: h.round_number,
      pokemon: JSON.parse(h.pokemon_json) as PokemonData,
      startingBid: h.starting_bid,
      finalPrice: h.status === 'sold' ? h.current_highest_bid : null,
      winnerId: h.highest_bidder_id,
      winnerName: h.highest_bidder_name,
      bidCount: h.bid_count,
      status: h.status as 'sold' | 'unsold',
      completedAt: h.completed_at ?? h.started_at,
    }));

    return {
      roomCode: room.room_code,
      status: room.status,
      hostName: room.host_name,
      settings,
      players,
      currentRound,
      recentBids,
      history,
      winnerCriteria: room.winner_criteria,
      customWinnerPlayerId: room.custom_winner_player_id,
      finishReason: room.finish_reason,
      serverNow: Date.now(),
      createdAt: room.created_at,
    };
  }
}

