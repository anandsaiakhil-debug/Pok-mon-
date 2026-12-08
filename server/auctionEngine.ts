import crypto from 'node:crypto';
import type {
  CreateRoomPayload,
  CurrentAuctionRound,
  JoinRoomPayload,
  RegionId,
  RoomSettings,
  RoomStateSnapshot,
  SessionCredentials,
  WinnerCriteria,
} from '../shared/types';
import { REGIONS } from '../shared/types';
import type { AuctionItemRow, AuctionStore, PlayerRow } from './db';
import type { PokeApiService } from './pokeapi';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const VALID_REGION_IDS = new Set<RegionId>(REGIONS.map((r) => r.id));

export interface EngineOptions {
  betweenRoundsDelayMs?: number;
  onRoomUpdate?: (roomCode: string, snapshot: RoomStateSnapshot) => void;
}

export class AuctionEngine {
  private roomLocks = new Map<string, Promise<unknown>>();
  private roundTimers = new Map<string, NodeJS.Timeout>();
  private transitionTimers = new Map<string, NodeJS.Timeout>();
  private readonly betweenRoundsDelayMs: number;
  private onRoomUpdate?: (roomCode: string, snapshot: RoomStateSnapshot) => void;

  constructor(
    private readonly store: AuctionStore,
    private readonly pokeApi: PokeApiService,
    options: EngineOptions = {}
  ) {
    this.betweenRoundsDelayMs = options.betweenRoundsDelayMs ?? 2400;
    this.onRoomUpdate = options.onRoomUpdate;
  }

  setOnRoomUpdate(cb: (roomCode: string, snapshot: RoomStateSnapshot) => void): void {
    this.onRoomUpdate = cb;
  }

  dispose(): void {
    for (const timer of this.roundTimers.values()) clearTimeout(timer);
    for (const timer of this.transitionTimers.values()) clearTimeout(timer);
    this.roundTimers.clear();
    this.transitionTimers.clear();
  }

  private withRoomLock<T>(roomCode: string, task: () => Promise<T> | T): Promise<T> {
    const code = roomCode.toUpperCase();
    const prev = this.roomLocks.get(code) ?? Promise.resolve();
    const next = prev.then(
      () => task(),
      () => task()
    );
    const tracked = next
      .then(
        () => undefined,
        () => undefined
      )
      .finally(() => {
        if (this.roomLocks.get(code) === tracked) {
          this.roomLocks.delete(code);
        }
      });
    this.roomLocks.set(code, tracked);
    return next;
  }

  private clearTimers(roomCode: string): void {
    const code = roomCode.toUpperCase();
    const rt = this.roundTimers.get(code);
    if (rt) {
      clearTimeout(rt);
      this.roundTimers.delete(code);
    }
    const tt = this.transitionTimers.get(code);
    if (tt) {
      clearTimeout(tt);
      this.transitionTimers.delete(code);
    }
  }

  private scheduleRoundTimeout(roomCode: string, endsAt: number): void {
    const code = roomCode.toUpperCase();
    const existing = this.roundTimers.get(code);
    if (existing) clearTimeout(existing);

    const delay = Math.max(0, endsAt - Date.now());
    const timer = setTimeout(() => {
      this.roundTimers.delete(code);
      this.resolveCurrentRound(code, 'timer').catch((err) => {
        console.error(`[AuctionEngine] Timer resolution error for ${code}:`, err);
      });
    }, delay);
    this.roundTimers.set(code, timer);
  }

  private emitSnapshot(
    roomCode: string,
    resolutionBanner?: CurrentAuctionRound['resolutionBanner']
  ): RoomStateSnapshot | null {
    const snapshot = this.store.getSnapshot(roomCode, resolutionBanner);
    if (snapshot && this.onRoomUpdate) {
      this.onRoomUpdate(roomCode.toUpperCase(), snapshot);
    }
    return snapshot;
  }

  private generateUniqueRoomCode(): string {
    for (let attempt = 0; attempt < 25; attempt += 1) {
      let code = '';
      for (let i = 0; i < 6; i += 1) {
        code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
      }
      if (!this.store.getRoomRow(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  private validateSettings(raw: RoomSettings): RoomSettings {
    const auctionName = raw.auctionName?.trim() || 'Grand Pokémon Auction';
    const initialBudget = Math.floor(Number(raw.initialBudget));
    const maxPlayers = Math.floor(Number(raw.maxPlayers));
    const pokemonLimit = Math.floor(Number(raw.pokemonLimit));
    const timerSeconds = Math.floor(Number(raw.timerSeconds));
    const startingBid = Math.floor(Number(raw.startingBid));
    const minIncrement = Math.floor(Number(raw.minIncrement));
    const regions = Array.from(
      new Set((raw.regions ?? []).filter((r): r is RegionId => VALID_REGION_IDS.has(r)))
    );

    if (!Number.isFinite(initialBudget) || initialBudget < 100) {
      throw new Error('Initial budget per player must be at least 100.');
    }
    if (!Number.isFinite(maxPlayers) || maxPlayers < 2 || maxPlayers > 20) {
      throw new Error('Number of players must be between 2 and 20.');
    }
    if (regions.length === 0) {
      throw new Error('Select at least one Pokémon region.');
    }
    if (!Number.isFinite(pokemonLimit) || pokemonLimit < 1 || pokemonLimit > 30) {
      throw new Error('Pokémon limit per player must be between 1 and 30.');
    }
    if (!Number.isFinite(timerSeconds) || timerSeconds < 5 || timerSeconds > 300) {
      throw new Error('Auction timer must be between 5 and 300 seconds.');
    }
    if (!Number.isFinite(startingBid) || startingBid < 1) {
      throw new Error('Starting bid must be at least 1.');
    }
    if (startingBid > initialBudget) {
      throw new Error('Starting bid cannot exceed total budget per player.');
    }
    if (!Number.isFinite(minIncrement) || minIncrement < 1) {
      throw new Error('Minimum bid increment must be at least 1.');
    }

    return {
      auctionName,
      initialBudget,
      maxPlayers,
      regions,
      pokemonLimit,
      timerSeconds,
      startingBid,
      minIncrement,
    };
  }

  async createRoom(
    payload: CreateRoomPayload
  ): Promise<{ snapshot: RoomStateSnapshot; credentials: SessionCredentials }> {
    const hostName = payload.hostName?.trim();
    if (!hostName || hostName.length < 2 || hostName.length > 24) {
      throw new Error('Host name must be between 2 and 24 characters.');
    }
    const settings = this.validateSettings(payload.settings);
    const roomCode = this.generateUniqueRoomCode();
    const hostToken = crypto.randomUUID();
    const now = Date.now();

    this.store.db
      .prepare(
        `INSERT INTO rooms (
          room_code, host_name, host_token, status, settings_json,
          winner_criteria, created_at, updated_at
        ) VALUES (?, ?, ?, 'lobby', ?, 'none', ?, ?)`
      )
      .run(roomCode, hostName, hostToken, JSON.stringify(settings), now, now);

    // Warm PokéAPI cache in the background for snappy round starts.
    this.pokeApi.warmCacheForRegions(settings.regions, 5);

    const snapshot = this.store.getSnapshot(roomCode)!;
    return {
      snapshot,
      credentials: {
        roomCode,
        role: 'host',
        token: hostToken,
        playerId: null,
        displayName: hostName,
      },
    };
  }

  async joinRoom(
    payload: JoinRoomPayload
  ): Promise<{ snapshot: RoomStateSnapshot; credentials: SessionCredentials }> {
    const code = payload.roomCode?.trim().toUpperCase();
    const trainerName = payload.trainerName?.trim();

    if (!code) throw new Error('Room code is required.');
    if (!trainerName || trainerName.length < 2 || trainerName.length > 24) {
      throw new Error('Trainer name must be between 2 and 24 characters.');
    }

    return this.withRoomLock(code, () => {
      const room = this.store.getRoomRow(code);
      if (!room) throw new Error('Auction room not found. Check your room code.');
      if (room.status !== 'lobby') {
        throw new Error('This auction has already started or ended.');
      }

      const settings = JSON.parse(room.settings_json) as RoomSettings;
      const players = this.store.getPlayers(code);
      if (players.length >= settings.maxPlayers) {
        throw new Error(`Room is full (${settings.maxPlayers}/${settings.maxPlayers} players).`);
      }

      if (
        players.some((p) => p.trainer_name.toLowerCase() === trainerName.toLowerCase())
      ) {
        throw new Error(`Trainer name "${trainerName}" is already taken in this room.`);
      }

      const playerId = crypto.randomUUID();
      const playerToken = crypto.randomUUID();
      const now = Date.now();

      this.store.db
        .prepare(
          `INSERT INTO players (
            id, room_code, trainer_name, token, is_ready, is_connected,
            initial_budget, total_spent, remaining_budget, pokemon_purchased, joined_at
          ) VALUES (?, ?, ?, ?, 0, 1, ?, 0, ?, 0, ?)`
        )
        .run(
          playerId,
          code,
          trainerName,
          playerToken,
          settings.initialBudget,
          settings.initialBudget,
          now
        );

      const snapshot = this.emitSnapshot(code)!;
      return {
        snapshot,
        credentials: {
          roomCode: code,
          role: 'player',
          token: playerToken,
          playerId,
          displayName: trainerName,
        },
      };
    });
  }

  authenticateSocket(
    roomCode: string,
    role: 'host' | 'player',
    token: string
  ): { valid: boolean; playerId: string | null } {
    const code = roomCode.trim().toUpperCase();
    const room = this.store.getRoomRow(code);
    if (!room) return { valid: false, playerId: null };

    if (role === 'host') {
      return { valid: room.host_token === token, playerId: null };
    }
    const player = this.store.getPlayerByToken(code, token);
    if (!player) return { valid: false, playerId: null };
    return { valid: true, playerId: player.id };
  }

  setPlayerConnection(roomCode: string, playerId: string, connected: boolean): void {
    const code = roomCode.trim().toUpperCase();
    const room = this.store.getRoomRow(code);
    if (!room) return;
    this.store.db
      .prepare('UPDATE players SET is_connected = ? WHERE id = ? AND room_code = ?')
      .run(connected ? 1 : 0, playerId, code);
    this.emitSnapshot(code);
  }

  async setPlayerReady(
    roomCode: string,
    playerToken: string,
    isReady: boolean
  ): Promise<RoomStateSnapshot> {
    const code = roomCode.trim().toUpperCase();
    return this.withRoomLock(code, () => {
      const room = this.store.getRoomRow(code);
      if (!room) throw new Error('Room not found.');
      if (room.status !== 'lobby') {
        throw new Error('Ready status can only be changed in the lobby.');
      }
      const player = this.store.getPlayerByToken(code, playerToken);
      if (!player) throw new Error('Invalid player session.');

      this.store.db
        .prepare('UPDATE players SET is_ready = ? WHERE id = ?')
        .run(isReady ? 1 : 0, player.id);

      return this.emitSnapshot(code)!;
    });
  }

  async kickPlayer(
    roomCode: string,
    hostToken: string,
    playerId: string
  ): Promise<RoomStateSnapshot> {
    const code = roomCode.trim().toUpperCase();
    return this.withRoomLock(code, () => {
      const room = this.requireHostRoom(code, hostToken);
      if (room.status !== 'lobby') {
        throw new Error('Players can only be removed while in the lobby.');
      }
      this.store.db
        .prepare('DELETE FROM players WHERE id = ? AND room_code = ?')
        .run(playerId, code);
      return this.emitSnapshot(code)!;
    });
  }

  private requireHostRoom(roomCode: string, hostToken: string) {
    const room = this.store.getRoomRow(roomCode.toUpperCase());
    if (!room) throw new Error('Room not found.');
    if (room.host_token !== hostToken) {
      throw new Error('Only the host can perform this action.');
    }
    return room;
  }

  async startAuction(roomCode: string, hostToken: string): Promise<RoomStateSnapshot> {
    const code = roomCode.trim().toUpperCase();
    return this.withRoomLock(code, async () => {
      const room = this.requireHostRoom(code, hostToken);
      if (room.status !== 'lobby') {
        throw new Error('Auction has already started.');
      }
      const players = this.store.getPlayers(code);
      if (players.length < 2) {
        throw new Error('At least 2 players are required to start the auction.');
      }
      const notReady = players.filter((p) => p.is_ready !== 1);
      if (notReady.length > 0) {
        throw new Error(
          `Waiting for ${notReady.map((p) => p.trainer_name).join(', ')} to mark ready.`
        );
      }

      return this.startNextRoundLocked(code);
    });
  }

  private async startNextRoundLocked(code: string): Promise<RoomStateSnapshot> {
    const room = this.store.getRoomRow(code);
    if (!room) throw new Error('Room not found.');
    const settings = JSON.parse(room.settings_json) as RoomSettings;

    const usedIds = this.store.getUsedPokemonIds(code);
    const recentTypes = this.store.getRecentPrimaryTypes(code, 3);
    const pokemon = await this.pokeApi.pickRandomPokemon(
      settings.regions,
      usedIds,
      recentTypes
    );

    if (!pokemon) {
      this.finishRoomLocked(
        code,
        'All available Pokémon from the selected regions have been auctioned.'
      );
      return this.emitSnapshot(code)!;
    }

    const roundId = crypto.randomUUID();
    const roundNumber = this.store.getNextRoundNumber(code);
    const now = Date.now();
    const endsAt = now + settings.timerSeconds * 1000;

    this.store.db.exec('BEGIN IMMEDIATE');
    try {
      this.store.db
        .prepare(
          `INSERT INTO auction_items (
            id, room_code, round_number, pokemon_id, pokemon_json,
            starting_bid, current_highest_bid, highest_bidder_id, highest_bidder_name,
            bid_count, status, started_at
          ) VALUES (?, ?, ?, ?, ?, ?, 0, NULL, NULL, 0, 'active', ?)`
        )
        .run(
          roundId,
          code,
          roundNumber,
          pokemon.id,
          JSON.stringify(pokemon),
          settings.startingBid,
          now
        );

      this.store.db
        .prepare(
          `UPDATE rooms
           SET status = 'active', current_round_id = ?, round_ends_at = ?,
               paused_remaining_ms = NULL, updated_at = ?
           WHERE room_code = ?`
        )
        .run(roundId, endsAt, now, code);

      this.store.db.exec('COMMIT');
    } catch (err) {
      this.store.db.exec('ROLLBACK');
      throw err;
    }

    this.scheduleRoundTimeout(code, endsAt);
    this.pokeApi.warmCacheForRegions(settings.regions, 3);
    return this.emitSnapshot(code)!;
  }

  async placeBid(
    roomCode: string,
    playerToken: string,
    rawAmount: number
  ): Promise<RoomStateSnapshot> {
    const code = roomCode.trim().toUpperCase();
    const amount = Math.floor(Number(rawAmount));

    return this.withRoomLock(code, () => {
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error('Bid amount must be a positive whole number.');
      }

      const now = Date.now();
      this.store.db.exec('BEGIN IMMEDIATE');
      try {
        const room = this.store.getRoomRow(code);
        if (!room) throw new Error('Room not found.');
        if (room.status !== 'active') {
          throw new Error(
            room.status === 'paused'
              ? 'Auction is paused by the host.'
              : 'Bidding is not currently active.'
          );
        }
        if (!room.current_round_id || !room.round_ends_at) {
          throw new Error('No active Pokémon round right now.');
        }
        if (now > room.round_ends_at) {
          throw new Error('Time has expired for this Pokémon!');
        }

        const settings = JSON.parse(room.settings_json) as RoomSettings;
        const player = this.store.getPlayerByToken(code, playerToken);
        if (!player) throw new Error('Invalid player session.');

        if (player.pokemon_purchased >= settings.pokemonLimit) {
          throw new Error(
            `You have already reached your limit of ${settings.pokemonLimit} Pokémon.`
          );
        }

        const item = this.store.getAuctionItemById(room.current_round_id);
        if (!item || item.status !== 'active') {
          throw new Error('This Pokémon auction has already closed.');
        }

        if (item.highest_bidder_id === player.id) {
          throw new Error('You already hold the highest bid for this Pokémon.');
        }

        const minRequired =
          item.bid_count === 0
            ? item.starting_bid
            : item.current_highest_bid + settings.minIncrement;

        if (amount < minRequired) {
          throw new Error(
            `Minimum valid bid is ${minRequired.toLocaleString()}.`
          );
        }

        if (amount > player.remaining_budget) {
          throw new Error(
            `Insufficient budget. Your remaining budget is ${player.remaining_budget.toLocaleString()}.`
          );
        }

        const bidId = crypto.randomUUID();
        this.store.db
          .prepare(
            `INSERT INTO bids (id, room_code, auction_item_id, player_id, trainer_name, amount, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
          .run(bidId, code, item.id, player.id, player.trainer_name, amount, now);

        this.store.db
          .prepare(
            `UPDATE auction_items
             SET current_highest_bid = ?, highest_bidder_id = ?, highest_bidder_name = ?, bid_count = bid_count + 1
             WHERE id = ?`
          )
          .run(amount, player.id, player.trainer_name, item.id);

        this.store.db
          .prepare('UPDATE rooms SET updated_at = ? WHERE room_code = ?')
          .run(now, code);

        this.store.db.exec('COMMIT');
      } catch (err) {
        this.store.db.exec('ROLLBACK');
        throw err;
      }

      return this.emitSnapshot(code)!;
    });
  }

  async resolveCurrentRound(
    roomCode: string,
    reason: 'timer' | 'manual' | 'skip'
  ): Promise<RoomStateSnapshot | null> {
    const code = roomCode.trim().toUpperCase();
    return this.withRoomLock(code, () => {
      this.clearTimers(code);

      const room = this.store.getRoomRow(code);
      if (!room || !room.current_round_id) return null;
      if (room.status !== 'active' && room.status !== 'paused') {
        return this.store.getSnapshot(code);
      }

      const settings = JSON.parse(room.settings_json) as RoomSettings;
      const now = Date.now();
      let banner: CurrentAuctionRound['resolutionBanner'] = null;
      let finishReason: string | null = null;

      this.store.db.exec('BEGIN IMMEDIATE');
      try {
        const freshRoom = this.store.getRoomRow(code)!;
        const item = this.store.getAuctionItemById(freshRoom.current_round_id!);
        if (!item || item.status !== 'active') {
          this.store.db.exec('ROLLBACK');
          return this.store.getSnapshot(code);
        }

        const pokemon = JSON.parse(item.pokemon_json);
        const canSell =
          reason !== 'skip' &&
          item.bid_count > 0 &&
          item.highest_bidder_id !== null;

        let winnerRow: PlayerRow | null = null;
        if (canSell && item.highest_bidder_id) {
          winnerRow = this.store.getPlayerById(item.highest_bidder_id);
        }

        if (
          winnerRow &&
          winnerRow.pokemon_purchased < settings.pokemonLimit &&
          winnerRow.remaining_budget >= item.current_highest_bid
        ) {
          const finalPrice = item.current_highest_bid;
          this.store.db
            .prepare(
              "UPDATE auction_items SET status = 'sold', completed_at = ? WHERE id = ?"
            )
            .run(now, item.id);

          this.store.db
            .prepare(
              `INSERT INTO collections (
                id, room_code, player_id, auction_item_id, pokemon_id,
                pokemon_json, purchase_price, round_number, purchased_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              crypto.randomUUID(),
              code,
              winnerRow.id,
              item.id,
              item.pokemon_id,
              item.pokemon_json,
              finalPrice,
              item.round_number,
              now
            );

          this.store.db
            .prepare(
              `UPDATE players
               SET total_spent = total_spent + ?,
                   remaining_budget = remaining_budget - ?,
                   pokemon_purchased = pokemon_purchased + 1
               WHERE id = ?`
            )
            .run(finalPrice, finalPrice, winnerRow.id);

          banner = {
            status: 'sold',
            winnerName: winnerRow.trainer_name,
            finalPrice,
            message: `SOLD! ${pokemon.displayName} joins ${winnerRow.trainer_name}'s team for ${finalPrice.toLocaleString()}!`,
          };
        } else {
          this.store.db
            .prepare(
              "UPDATE auction_items SET status = 'unsold', highest_bidder_id = NULL, highest_bidder_name = NULL, completed_at = ? WHERE id = ?"
            )
            .run(now, item.id);

          banner = {
            status: 'unsold',
            winnerName: null,
            finalPrice: 0,
            message:
              reason === 'skip'
                ? `SKIPPED by host — ${pokemon.displayName} remains unsold.`
                : `UNSOLD — No valid bids for ${pokemon.displayName}.`,
          };
        }

        this.store.db
          .prepare(
            "UPDATE rooms SET status = 'resolving', paused_remaining_ms = NULL, updated_at = ? WHERE room_code = ?"
          )
          .run(now, code);

        const updatedPlayers = this.store.getPlayers(code);
        finishReason = this.checkFinishCondition(updatedPlayers, settings);

        this.store.db.exec('COMMIT');
      } catch (err) {
        this.store.db.exec('ROLLBACK');
        throw err;
      }

      const snapshot = this.emitSnapshot(code, banner);

      const transition = setTimeout(() => {
        this.transitionTimers.delete(code);
        this.withRoomLock(code, async () => {
          const latest = this.store.getRoomRow(code);
          if (!latest || latest.status !== 'resolving') return;
          if (finishReason) {
            this.finishRoomLocked(code, finishReason);
            this.emitSnapshot(code);
          } else {
            await this.startNextRoundLocked(code);
          }
        }).catch((err) => {
          console.error(`[AuctionEngine] Transition error for ${code}:`, err);
        });
      }, this.betweenRoundsDelayMs);

      this.transitionTimers.set(code, transition);
      return snapshot;
    });
  }

  private checkFinishCondition(players: PlayerRow[], settings: RoomSettings): string | null {
    if (players.length === 0) return 'No players remaining.';
    const incomplete = players.filter((p) => p.pokemon_purchased < settings.pokemonLimit);
    if (incomplete.length === 0) {
      return `All players have purchased ${settings.pokemonLimit} Pokémon!`;
    }
    const anyCanAffordStart = incomplete.some(
      (p) => p.remaining_budget >= settings.startingBid
    );
    if (!anyCanAffordStart) {
      return 'No remaining eligible players have enough budget for the starting bid.';
    }
    return null;
  }

  private finishRoomLocked(code: string, reason: string): void {
    this.clearTimers(code);
    this.store.db
      .prepare(
        `UPDATE rooms
         SET status = 'finished', current_round_id = NULL, round_ends_at = NULL,
             paused_remaining_ms = NULL, finish_reason = ?, updated_at = ?
         WHERE room_code = ?`
      )
      .run(reason, Date.now(), code);
  }

  async pauseAuction(roomCode: string, hostToken: string): Promise<RoomStateSnapshot> {
    const code = roomCode.trim().toUpperCase();
    return this.withRoomLock(code, () => {
      const room = this.requireHostRoom(code, hostToken);
      if (room.status !== 'active' || !room.round_ends_at) {
        throw new Error('Auction can only be paused while active.');
      }
      this.clearTimers(code);
      const remainingMs = Math.max(1000, room.round_ends_at - Date.now());
      this.store.db
        .prepare(
          "UPDATE rooms SET status = 'paused', paused_remaining_ms = ?, updated_at = ? WHERE room_code = ?"
        )
        .run(remainingMs, Date.now(), code);

      return this.emitSnapshot(code)!;
    });
  }

  async resumeAuction(roomCode: string, hostToken: string): Promise<RoomStateSnapshot> {
    const code = roomCode.trim().toUpperCase();
    return this.withRoomLock(code, () => {
      const room = this.requireHostRoom(code, hostToken);
      if (room.status !== 'paused') {
        throw new Error('Auction is not paused.');
      }
      const settings = JSON.parse(room.settings_json) as RoomSettings;
      const remainingMs = room.paused_remaining_ms ?? settings.timerSeconds * 1000;
      const endsAt = Date.now() + Math.max(1000, remainingMs);

      this.store.db
        .prepare(
          "UPDATE rooms SET status = 'active', round_ends_at = ?, paused_remaining_ms = NULL, updated_at = ? WHERE room_code = ?"
        )
        .run(endsAt, Date.now(), code);

      this.scheduleRoundTimeout(code, endsAt);
      return this.emitSnapshot(code)!;
    });
  }

  async adjustTimer(
    roomCode: string,
    hostToken: string,
    deltaSeconds: number
  ): Promise<RoomStateSnapshot> {
    const code = roomCode.trim().toUpperCase();
    return this.withRoomLock(code, () => {
      const room = this.requireHostRoom(code, hostToken);
      if (room.status !== 'active' && room.status !== 'paused') {
        throw new Error('Timer can only be adjusted during an active or paused round.');
      }
      const deltaMs = Math.round(deltaSeconds * 1000);
      const now = Date.now();

      if (room.status === 'active') {
        const currentRemaining = (room.round_ends_at ?? now) - now;
        const nextRemaining = Math.min(300_000, Math.max(3_000, currentRemaining + deltaMs));
        const nextEndsAt = now + nextRemaining;
        this.store.db
          .prepare('UPDATE rooms SET round_ends_at = ?, updated_at = ? WHERE room_code = ?')
          .run(nextEndsAt, now, code);
        this.scheduleRoundTimeout(code, nextEndsAt);
      } else {
        const currentRemaining = room.paused_remaining_ms ?? 10_000;
        const nextRemaining = Math.min(300_000, Math.max(3_000, currentRemaining + deltaMs));
        this.store.db
          .prepare(
            'UPDATE rooms SET paused_remaining_ms = ?, updated_at = ? WHERE room_code = ?'
          )
          .run(nextRemaining, now, code);
      }

      return this.emitSnapshot(code)!;
    });
  }

  async skipPokemon(roomCode: string, hostToken: string): Promise<RoomStateSnapshot> {
    const code = roomCode.trim().toUpperCase();
    const room = this.requireHostRoom(code, hostToken);
    if (room.status !== 'active' && room.status !== 'paused') {
      throw new Error('Can only skip while a Pokémon is on the auction block.');
    }
    const snap = await this.resolveCurrentRound(code, 'skip');
    return snap ?? this.store.getSnapshot(code)!;
  }

  async manualResolve(roomCode: string, hostToken: string): Promise<RoomStateSnapshot> {
    const code = roomCode.trim().toUpperCase();
    const room = this.requireHostRoom(code, hostToken);
    if (room.status !== 'active' && room.status !== 'paused') {
      throw new Error('Can only resolve while a Pokémon is on the auction block.');
    }
    const snap = await this.resolveCurrentRound(code, 'manual');
    return snap ?? this.store.getSnapshot(code)!;
  }

  async endAuction(roomCode: string, hostToken: string): Promise<RoomStateSnapshot> {
    const code = roomCode.trim().toUpperCase();
    return this.withRoomLock(code, () => {
      const room = this.requireHostRoom(code, hostToken);
      if (room.status === 'finished' || room.status === 'cancelled') {
        return this.store.getSnapshot(code)!;
      }
      this.clearTimers(code);
      const now = Date.now();

      this.store.db.exec('BEGIN IMMEDIATE');
      try {
        if (room.current_round_id) {
          const item = this.store.getAuctionItemById(room.current_round_id);
          if (item && item.status === 'active') {
            this.store.db
              .prepare(
                "UPDATE auction_items SET status = 'unsold', highest_bidder_id = NULL, highest_bidder_name = NULL, completed_at = ? WHERE id = ?"
              )
              .run(now, item.id);
          }
        }
        this.finishRoomLocked(code, 'Auction ended by the host.');
        this.store.db.exec('COMMIT');
      } catch (err) {
        this.store.db.exec('ROLLBACK');
        throw err;
      }

      return this.emitSnapshot(code)!;
    });
  }

  async cancelAuction(roomCode: string, hostToken: string): Promise<RoomStateSnapshot> {
    const code = roomCode.trim().toUpperCase();
    return this.withRoomLock(code, () => {
      const room = this.requireHostRoom(code, hostToken);
      if (room.status === 'finished' || room.status === 'cancelled') {
        return this.store.getSnapshot(code)!;
      }
      this.clearTimers(code);
      const now = Date.now();
      if (room.current_round_id) {
        this.store.db
          .prepare(
            "UPDATE auction_items SET status = 'unsold', completed_at = ? WHERE id = ? AND status = 'active'"
          )
          .run(now, room.current_round_id);
      }
      this.store.db
        .prepare(
          `UPDATE rooms
           SET status = 'cancelled', current_round_id = NULL, round_ends_at = NULL,
               paused_remaining_ms = NULL, finish_reason = 'Auction cancelled by the host.', updated_at = ?
           WHERE room_code = ?`
        )
        .run(now, code);

      return this.emitSnapshot(code)!;
    });
  }

  async setWinnerCriteria(
    roomCode: string,
    hostToken: string,
    criteria: WinnerCriteria,
    customWinnerPlayerId: string | null = null
  ): Promise<RoomStateSnapshot> {
    const code = roomCode.trim().toUpperCase();
    return this.withRoomLock(code, () => {
      const room = this.requireHostRoom(code, hostToken);
      if (room.status !== 'finished') {
        throw new Error('Winner criteria can only be selected after the auction finishes.');
      }
      if (criteria === 'custom' && customWinnerPlayerId) {
        const player = this.store.getPlayerById(customWinnerPlayerId);
        if (!player || player.room_code !== code) {
          throw new Error('Selected winner does not belong to this room.');
        }
      }
      this.store.db
        .prepare(
          'UPDATE rooms SET winner_criteria = ?, custom_winner_player_id = ?, updated_at = ? WHERE room_code = ?'
        )
        .run(criteria, criteria === 'custom' ? customWinnerPlayerId : null, Date.now(), code);

      return this.emitSnapshot(code)!;
    });
  }

  resumePendingTimersOnBoot(): void {
    const activeRooms = this.store.db
      .prepare("SELECT room_code, round_ends_at FROM rooms WHERE status = 'active'")
      .all() as unknown as { room_code: string; round_ends_at: number | null }[];

    for (const r of activeRooms) {
      this.scheduleRoundTimeout(r.room_code, r.round_ends_at ?? Date.now());
    }
  }
}
