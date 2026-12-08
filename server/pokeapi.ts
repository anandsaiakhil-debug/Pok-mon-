import { REGIONS, type PokemonData, type RegionId } from '../shared/types';
import type { AuctionStore } from './db';

interface PokeApiResponse {
  id: number;
  name: string;
  types: Array<{ slot: number; type: { name: string } }>;
  abilities: Array<{ ability: { name: string }; is_hidden: boolean }>;
  sprites: {
    front_default: string | null;
    other?: {
      'official-artwork'?: {
        front_default: string | null;
      };
      home?: {
        front_default: string | null;
      };
    };
  };
  stats: Array<{ base_stat: number; stat: { name: string } }>;
}

export function getRegionForPokedexId(id: number): { id: RegionId; label: string } {
  const found = REGIONS.find((r) => id >= r.minDex && id <= r.maxDex);
  return found ? { id: found.id, label: found.label } : { id: 'kanto', label: 'Kanto' };
}

export function formatPokemonName(raw: string): string {
  const special: Record<string, string> = {
    'nidoran-f': 'Nidoran♀',
    'nidoran-m': 'Nidoran♂',
    'mr-mime': 'Mr. Mime',
    'mime-jr': 'Mime Jr.',
    'mr-rime': 'Mr. Rime',
    'ho-oh': 'Ho-Oh',
    'porygon-z': 'Porygon-Z',
    'jangmo-o': 'Jangmo-o',
    'hakamo-o': 'Hakamo-o',
    'kommo-o': 'Kommo-o',
    'type-null': 'Type: Null',
    'farfetchd': "Farfetch'd",
    'sirfetchd': "Sirfetch'd",
    'flabebe': 'Flabébé',
  };
  if (special[raw]) return special[raw];
  return raw
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function formatLabel(raw: string): string {
  return raw
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function getCandidateIdsForRegions(regions: RegionId[]): number[] {
  const selected = new Set(regions);
  const ids: number[] = [];
  for (const region of REGIONS) {
    if (selected.has(region.id)) {
      for (let id = region.minDex; id <= region.maxDex; id += 1) {
        ids.push(id);
      }
    }
  }
  return ids;
}

export function mapPokeApiToPokemonData(data: PokeApiResponse): PokemonData {
  const region = getRegionForPokedexId(data.id);
  const artwork =
    data.sprites.other?.['official-artwork']?.front_default ??
    data.sprites.other?.home?.front_default ??
    data.sprites.front_default ??
    `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${data.id}.png`;

  const sprite =
    data.sprites.front_default ??
    `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${data.id}.png`;

  const statMap = new Map<string, number>();
  for (const s of data.stats) {
    statMap.set(s.stat.name, s.base_stat);
  }

  return {
    id: data.id,
    pokedexNumber: data.id,
    name: data.name,
    displayName: formatPokemonName(data.name),
    types: data.types
      .sort((a, b) => a.slot - b.slot)
      .map((t) => formatLabel(t.type.name)),
    abilities: data.abilities.map((a) =>
      a.is_hidden ? `${formatLabel(a.ability.name)} (Hidden)` : formatLabel(a.ability.name)
    ),
    region: region.id,
    regionLabel: region.label,
    imageUrl: artwork,
    spriteUrl: sprite,
    baseStats: {
      hp: statMap.get('hp') ?? 50,
      attack: statMap.get('attack') ?? 50,
      defense: statMap.get('defense') ?? 50,
      spAtk: statMap.get('special-attack') ?? 50,
      spDef: statMap.get('special-defense') ?? 50,
      speed: statMap.get('speed') ?? 50,
    },
  };
}

export class PokeApiService {
  private inflight = new Map<number, Promise<PokemonData>>();

  constructor(
    private readonly store: AuctionStore,
    private readonly fetcher: typeof fetch = fetch
  ) {}

  async getPokemonById(id: number): Promise<PokemonData> {
    const cached = this.store.getCachedPokemon(id);
    if (cached) return cached;

    const existing = this.inflight.get(id);
    if (existing) return existing;

    const promise = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await this.fetcher(`https://pokeapi.co/api/v2/pokemon/${id}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
          throw new Error(`PokéAPI HTTP ${res.status} for #${id}`);
        }
        const json = (await res.json()) as PokeApiResponse;
        const mapped = mapPokeApiToPokemonData(json);
        this.store.saveCachedPokemon(mapped);
        return mapped;
      } finally {
        clearTimeout(timeout);
        this.inflight.delete(id);
      }
    })();

    this.inflight.set(id, promise);
    return promise;
  }

  async pickRandomPokemon(
    regions: RegionId[],
    usedIds: Set<number>,
    recentPrimaryTypes: string[]
  ): Promise<PokemonData | null> {
    const pool = getCandidateIdsForRegions(regions).filter((id) => !usedIds.has(id));
    if (pool.length === 0) return null;

    // Shuffle a small sample of unused IDs to balance randomness, speed, and type diversity.
    const sampleCount = Math.min(5, pool.length);
    const sampledIds: number[] = [];
    const poolCopy = [...pool];
    for (let i = 0; i < sampleCount; i += 1) {
      const idx = Math.floor(Math.random() * poolCopy.length);
      sampledIds.push(poolCopy[idx]);
      poolCopy.splice(idx, 1);
    }

    const recentSet = new Set(recentPrimaryTypes.map((t) => t.toLowerCase()));
    const candidates: PokemonData[] = [];

    // Fetch up to 3 in parallel first for speed and type diversity.
    const batch = await Promise.allSettled(
      sampledIds.slice(0, 3).map((id) => this.getPokemonById(id))
    );
    for (const item of batch) {
      if (item.status === 'fulfilled') {
        candidates.push(item.value);
      }
    }

    if (candidates.length === 0) {
      // Try remaining sampled IDs sequentially as fallback
      for (const id of sampledIds.slice(3)) {
        try {
          const mon = await this.getPokemonById(id);
          candidates.push(mon);
          break;
        } catch {
          // try next
        }
      }
    }

    if (candidates.length === 0) {
      // Fallback: check if any unused Pokemon from the selected regions are already cached in SQLite
      for (const id of pool) {
        const cached = this.store.getCachedPokemon(id);
        if (cached) {
          candidates.push(cached);
          if (candidates.length >= 5) break;
        }
      }
    }

    if (candidates.length === 0) {
      throw new Error('Unable to fetch Pokémon data from PokéAPI right now.');
    }

    const diversePick = candidates.find(
      (c) => !recentSet.has((c.types[0] ?? '').toLowerCase())
    );
    return diversePick ?? candidates[0];
  }

  warmCacheForRegions(regions: RegionId[], count = 4): void {
    const pool = getCandidateIdsForRegions(regions);
    if (pool.length === 0) return;
    for (let i = 0; i < count; i += 1) {
      const id = pool[Math.floor(Math.random() * pool.length)];
      if (!this.store.getCachedPokemon(id)) {
        this.getPokemonById(id).catch(() => {
          // Best-effort prefetch
        });
      }
    }
  }
}
