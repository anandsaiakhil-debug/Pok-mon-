import { describe, expect, it, afterEach } from 'vitest';
import { createDatabase, AuctionStore } from '../server/db';
import { PokeApiService } from '../server/pokeapi';
import { AuctionEngine } from '../server/auctionEngine';
import type { RoomSettings } from '../shared/types';

function createMockFetcher() {
  const sampleTypes = ['fire', 'water', 'grass', 'electric', 'psychic', 'dragon'];
  return (async (url: string | URL | Request) => {
    const str = String(url);
    const match = str.match(/\/pokemon\/(\d+)/);
    const id = match ? Number(match[1]) : 25;
    const typeName = sampleTypes[id % sampleTypes.length];
    return new Response(
      JSON.stringify({
        id,
        name: `pokemon-${id}`,
        types: [{ slot: 1, type: { name: typeName } }],
        abilities: [{ ability: { name: 'static' }, is_hidden: false }],
        sprites: {
          front_default: `https://example.com/${id}.png`,
          other: {
            'official-artwork': {
              front_default: `https://example.com/art/${id}.png`,
            },
          },
        },
        stats: [
          { base_stat: 60, stat: { name: 'hp' } },
          { base_stat: 70, stat: { name: 'attack' } },
          { base_stat: 65, stat: { name: 'defense' } },
          { base_stat: 80, stat: { name: 'special-attack' } },
          { base_stat: 75, stat: { name: 'special-defense' } },
          { base_stat: 90, stat: { name: 'speed' } },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;
}

const DEFAULT_SETTINGS: RoomSettings = {
  auctionName: 'Test Indigo Cup',
  initialBudget: 2000,
  maxPlayers: 4,
  regions: ['kanto'],
  pokemonLimit: 2,
  timerSeconds: 20,
  startingBid: 500,
  minIncrement: 100,
};

describe('AuctionEngine', () => {
  const engines: AuctionEngine[] = [];

  function setup(delayMs = 15) {
    const db = createDatabase(':memory:');
    const store = new AuctionStore(db);
    const pokeApi = new PokeApiService(store, createMockFetcher());
    const engine = new AuctionEngine(store, pokeApi, {
      betweenRoundsDelayMs: delayMs,
    });
    engines.push(engine);
    return { db, store, engine };
  }

  afterEach(() => {
    while (engines.length > 0) {
      engines.pop()?.dispose();
    }
  });

  it('enforces minimum 2 players, ready state, and room limits', async () => {
    const { engine } = setup();

    await expect(
      engine.createRoom({
        hostName: 'Oak',
        settings: { ...DEFAULT_SETTINGS, maxPlayers: 1 },
      })
    ).rejects.toThrow(/between 2 and 20/i);

    const host = await engine.createRoom({
      hostName: 'Oak',
      settings: DEFAULT_SETTINGS,
    });

    const p1 = await engine.joinRoom({
      roomCode: host.snapshot.roomCode,
      trainerName: 'Ash',
    });

    // Cannot start with only 1 player
    await expect(
      engine.startAuction(host.snapshot.roomCode, host.credentials.token)
    ).rejects.toThrow(/at least 2 players/i);

    // Duplicate name rejected
    await expect(
      engine.joinRoom({
        roomCode: host.snapshot.roomCode,
        trainerName: 'ash',
      })
    ).rejects.toThrow(/already taken/i);

    const p2 = await engine.joinRoom({
      roomCode: host.snapshot.roomCode,
      trainerName: 'Misty',
    });

    // Cannot start until all ready
    await expect(
      engine.startAuction(host.snapshot.roomCode, host.credentials.token)
    ).rejects.toThrow(/mark ready/i);

    await engine.setPlayerReady(host.snapshot.roomCode, p1.credentials.token, true);
    await engine.setPlayerReady(host.snapshot.roomCode, p2.credentials.token, true);

    const started = await engine.startAuction(
      host.snapshot.roomCode,
      host.credentials.token
    );
    expect(started.status).toBe('active');
    expect(started.currentRound).not.toBeNull();
    expect(started.currentRound?.pokemon.region).toBe('kanto');
  });

  it('validates bids strictly and prevents simultaneous race conditions', async () => {
    const { engine } = setup();
    const host = await engine.createRoom({
      hostName: 'Oak',
      settings: DEFAULT_SETTINGS,
    });
    const code = host.snapshot.roomCode;
    const p1 = await engine.joinRoom({ roomCode: code, trainerName: 'Ash' });
    const p2 = await engine.joinRoom({ roomCode: code, trainerName: 'Gary' });

    await engine.setPlayerReady(code, p1.credentials.token, true);
    await engine.setPlayerReady(code, p2.credentials.token, true);
    await engine.startAuction(code, host.credentials.token);

    // Below starting bid rejected
    await expect(engine.placeBid(code, p1.credentials.token, 400)).rejects.toThrow(
      /minimum valid bid is 500/i
    );

    // Above budget rejected
    await expect(engine.placeBid(code, p1.credentials.token, 2500)).rejects.toThrow(
      /insufficient budget/i
    );

    // Concurrent identical opening bids: exactly one succeeds, one fails cleanly!
    const [r1, r2] = await Promise.allSettled([
      engine.placeBid(code, p1.credentials.token, 500),
      engine.placeBid(code, p2.credentials.token, 500),
    ]);
    const fulfilled = [r1, r2].filter((r) => r.status === 'fulfilled');
    const rejected = [r1, r2].filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    // Winner of first bid cannot bid against themselves
    const currentSnap = (fulfilled[0] as PromiseFulfilledResult<typeof host.snapshot>).value;
    const currentLeaderToken =
      currentSnap.currentRound?.highestBidderId === p1.credentials.playerId
        ? p1.credentials.token
        : p2.credentials.token;

    await expect(engine.placeBid(code, currentLeaderToken, 700)).rejects.toThrow(
      /already hold the highest bid/i
    );
  });

  it('updates collections, prevents duplicate pokemon, and auto-finishes at limit', async () => {
    const { engine } = setup(10);
    const host = await engine.createRoom({
      hostName: 'Oak',
      settings: { ...DEFAULT_SETTINGS, pokemonLimit: 1, initialBudget: 1000 },
    });
    const code = host.snapshot.roomCode;
    const p1 = await engine.joinRoom({ roomCode: code, trainerName: 'Ash' });
    const p2 = await engine.joinRoom({ roomCode: code, trainerName: 'Misty' });

    await engine.setPlayerReady(code, p1.credentials.token, true);
    await engine.setPlayerReady(code, p2.credentials.token, true);
    const s1 = await engine.startAuction(code, host.credentials.token);
    const firstPokemonId = s1.currentRound!.pokemon.id;

    // Ash wins first Pokemon for 600
    await engine.placeBid(code, p1.credentials.token, 600);
    const resolved1 = await engine.manualResolve(code, host.credentials.token);
    expect(resolved1.status).toBe('resolving');
    expect(resolved1.players.find((p) => p.id === p1.credentials.playerId)?.pokemonPurchased).toBe(1);
    expect(resolved1.players.find((p) => p.id === p1.credentials.playerId)?.remainingBudget).toBe(400);

    // Wait for transition to round 2
    await new Promise((r) => setTimeout(r, 60));

    // Ash reached limit=1, so Ash cannot bid on round 2
    await expect(engine.placeBid(code, p1.credentials.token, 500)).rejects.toThrow(
      /reached your limit/i
    );

    // Misty bids 500 and wins round 2 -> triggers automatic finish!
    const round2Snap = await engine.placeBid(code, p2.credentials.token, 500);
    expect(round2Snap.currentRound!.pokemon.id).not.toBe(firstPokemonId);

    await engine.manualResolve(code, host.credentials.token);
    await new Promise((r) => setTimeout(r, 60));

    const finalSnap = engine.setWinnerCriteria(
      code,
      host.credentials.token,
      'most_remaining_budget'
    );
    const awaitedFinal = await finalSnap;
    expect(awaitedFinal.status).toBe('finished');
    expect(awaitedFinal.history).toHaveLength(2);
    expect(awaitedFinal.winnerCriteria).toBe('most_remaining_budget');
  });

  it('supports pause, resume, timer adjust, and skip pokemon', async () => {
    const { engine } = setup(10);
    const host = await engine.createRoom({
      hostName: 'Oak',
      settings: DEFAULT_SETTINGS,
    });
    const code = host.snapshot.roomCode;
    const p1 = await engine.joinRoom({ roomCode: code, trainerName: 'Red' });
    const p2 = await engine.joinRoom({ roomCode: code, trainerName: 'Blue' });

    await engine.setPlayerReady(code, p1.credentials.token, true);
    await engine.setPlayerReady(code, p2.credentials.token, true);
    await engine.startAuction(code, host.credentials.token);

    const paused = await engine.pauseAuction(code, host.credentials.token);
    expect(paused.status).toBe('paused');

    // Cannot bid while paused
    await expect(engine.placeBid(code, p1.credentials.token, 500)).rejects.toThrow(
      /paused/i
    );

    const adjusted = await engine.adjustTimer(code, host.credentials.token, 10);
    expect((adjusted.currentRound?.pausedRemainingMs ?? 0) > 20_000).toBe(true);

    const resumed = await engine.resumeAuction(code, host.credentials.token);
    expect(resumed.status).toBe('active');

    // Skip marks unsold even if a bid was placed
    await engine.placeBid(code, p1.credentials.token, 500);
    const skipped = await engine.skipPokemon(code, host.credentials.token);
    expect(skipped.history[0]?.status).toBe('unsold');
    expect(skipped.players.find((p) => p.id === p1.credentials.playerId)?.pokemonPurchased).toBe(0);
  });
});

