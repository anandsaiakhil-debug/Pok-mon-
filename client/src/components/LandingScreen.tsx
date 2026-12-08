import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  Check,
  Coins,
  Crown,
  Flame,
  Globe2,
  LogIn,
  Sparkles,
  Timer,
  Users,
} from 'lucide-react';
import {
  REGIONS,
  type CreateRoomPayload,
  type JoinRoomPayload,
  type RegionId,
} from '@shared/types';

interface LandingScreenProps {
  onCreateRoom: (payload: CreateRoomPayload) => Promise<unknown>;
  onJoinRoom: (payload: JoinRoomPayload) => Promise<unknown>;
}

const TIMER_PRESETS = [10, 15, 20, 30, 45, 60];
const BUDGET_PRESETS = [5000, 10000, 25000, 50000];

export function LandingScreen({ onCreateRoom, onJoinRoom }: LandingScreenProps) {
  const [mode, setMode] = useState<'host' | 'join'>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('join') ? 'join' : 'host';
  });

  // Host setup state
  const [hostName, setHostName] = useState('Professor Oak');
  const [auctionName, setAuctionName] = useState('Indigo League Grand Auction');
  const [initialBudget, setInitialBudget] = useState('10000');
  const [maxPlayers, setMaxPlayers] = useState('6');
  const [pokemonLimit, setPokemonLimit] = useState('6');
  const [timerSeconds, setTimerSeconds] = useState('20');
  const [startingBid, setStartingBid] = useState('500');
  const [minIncrement, setMinIncrement] = useState('100');
  const [selectedRegions, setSelectedRegions] = useState<RegionId[]>([
    'kanto',
    'johto',
    'hoenn',
  ]);

  // Join state
  const [roomCode, setRoomCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('join') ?? '').toUpperCase();
  });
  const [trainerName, setTrainerName] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const formIdPrefix = useId();

  useEffect(() => {
    setFormError(null);
  }, [mode]);

  const allSelected = selectedRegions.length === REGIONS.length;

  const toggleRegion = (id: RegionId) => {
    setSelectedRegions((prev) =>
      prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]
    );
  };

  const toggleAllRegions = () => {
    if (allSelected) {
      setSelectedRegions(['kanto']);
    } else {
      setSelectedRegions(REGIONS.map((r) => r.id));
    }
  };

  const handleHostSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (selectedRegions.length === 0) {
      setFormError('Please select at least one Pokémon region.');
      return;
    }

    const budgetNum = Number(initialBudget);
    const playersNum = Number(maxPlayers);
    const limitNum = Number(pokemonLimit);
    const timerNum = Number(timerSeconds);
    const startNum = Number(startingBid);
    const incNum = Number(minIncrement);

    if (budgetNum < 100) {
      setFormError('Total budget per player must be at least 100.');
      return;
    }
    if (playersNum < 2) {
      setFormError('Number of players must be at least 2.');
      return;
    }
    if (startNum > budgetNum) {
      setFormError('Starting bid cannot be higher than total budget per player.');
      return;
    }

    setSubmitting(true);
    try {
      await onCreateRoom({
        hostName: hostName.trim(),
        settings: {
          auctionName: auctionName.trim(),
          initialBudget: budgetNum,
          maxPlayers: playersNum,
          regions: selectedRegions,
          pokemonLimit: limitNum,
          timerSeconds: timerNum,
          startingBid: startNum,
          minIncrement: incNum,
        },
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to create auction.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await onJoinRoom({
        roomCode: roomCode.trim().toUpperCase(),
        trainerName: trainerName.trim(),
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to join room.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-10">
      {/* Hero Banner */}
      <header className="mb-8 text-center">
        <div className="mx-auto mb-4 inline-flex items-center gap-2.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-4 py-1.5 text-sm font-medium text-amber-200">
          <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
          <span>Real-Time Multiplayer PokéAPI Auction</span>
        </div>

        <h1 className="mx-auto flex flex-wrap items-center justify-center gap-3 text-[clamp(2rem,1.4rem+2.5vw,3.3rem)] font-extrabold tracking-tight text-white">
          <span
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/80 bg-gradient-to-b from-red-500 via-red-600 to-slate-100 shadow-lg shadow-red-500/30"
            aria-hidden="true"
          >
            <span className="h-3.5 w-3.5 rounded-full border-2 border-slate-900 bg-white" />
          </span>
          <span>
            PokéBid <span className="text-amber-400">Arena</span>
          </span>
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-base text-slate-300 sm:text-lg">
          Outbid rival trainers in live synchronized auctions, manage your Pokédollar budget, and
          draft an unstoppable squad across every Pokémon region.
        </p>
      </header>

      {/* Mode Switcher */}
      <div className="mx-auto mb-6 flex max-w-md rounded-2xl border border-slate-700/80 bg-slate-900/80 p-1.5 backdrop-blur">
        <button
          type="button"
          onClick={() => setMode('host')}
          aria-pressed={mode === 'host'}
          className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
            mode === 'host'
              ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-lg shadow-amber-500/20'
              : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
          }`}
        >
          <Crown className="h-4 w-4" aria-hidden="true" />
          <span>Host New Auction</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('join')}
          aria-pressed={mode === 'join'}
          className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
            mode === 'join'
              ? 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-lg shadow-sky-500/20'
              : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
          }`}
        >
          <LogIn className="h-4 w-4" aria-hidden="true" />
          <span>Join Room</span>
        </button>
      </div>

      {formError && (
        <div
          role="alert"
          className="mx-auto mb-6 flex max-w-4xl items-center gap-2.5 rounded-xl border border-red-400/50 bg-red-950/60 px-4 py-3 text-sm font-medium text-red-100"
        >
          <span aria-hidden="true">⚠️</span>
          <span>{formError}</span>
        </div>
      )}

      {mode === 'host' ? (
        <form
          onSubmit={handleHostSubmit}
          className="arena-card mx-auto max-w-4xl rounded-3xl border border-slate-700/70 bg-slate-900/75 p-5 shadow-2xl backdrop-blur-xl sm:p-8"
        >
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-xl font-bold text-white sm:text-2xl">
                Game Setup & Host Controls
              </h2>
              <p className="text-sm text-slate-400">
                Configure budgets, squad limits, regions, and bidding rules before opening the lobby.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Crown className="h-3.5 w-3.5" aria-hidden="true" />
              Host Setup
            </span>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            {/* Auction Name */}
            <div>
              <label
                htmlFor={`${formIdPrefix}-auction-name`}
                className="mb-1.5 block text-sm font-medium text-slate-200"
              >
                Auction Name
              </label>
              <input
                id={`${formIdPrefix}-auction-name`}
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={auctionName}
                onChange={(e) => setAuctionName(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                placeholder="e.g., Kanto Championship Draft"
              />
            </div>

            {/* Host Name */}
            <div>
              <label
                htmlFor={`${formIdPrefix}-host-name`}
                className="mb-1.5 block text-sm font-medium text-slate-200"
              >
                Host Display Name
              </label>
              <input
                id={`${formIdPrefix}-host-name`}
                type="text"
                required
                minLength={2}
                maxLength={24}
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                placeholder="e.g., Professor Oak"
              />
            </div>

            {/* Total Budget */}
            <div>
              <label
                htmlFor={`${formIdPrefix}-budget`}
                className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-200"
              >
                <Coins className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <span>Total Budget per Player (₽)</span>
              </label>
              <input
                id={`${formIdPrefix}-budget`}
                type="number"
                required
                min={100}
                step={50}
                value={initialBudget}
                onChange={(e) => setInitialBudget(e.target.value)}
                className="font-mono-num w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-white focus:border-amber-400 focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {BUDGET_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setInitialBudget(String(preset))}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      Number(initialBudget) === preset
                        ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                        : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    ₽{preset.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>

            {/* Max Players & Pokemon Limit */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor={`${formIdPrefix}-players`}
                  className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-200"
                >
                  <Users className="h-4 w-4 text-sky-400" aria-hidden="true" />
                  <span>Max Players</span>
                </label>
                <input
                  id={`${formIdPrefix}-players`}
                  type="number"
                  required
                  min={2}
                  max={20}
                  value={maxPlayers}
                  onChange={(e) => setMaxPlayers(e.target.value)}
                  className="font-mono-num w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-white focus:border-amber-400 focus:outline-none"
                />
                <span className="mt-1 block text-xs text-slate-400">Minimum 2 players</span>
              </div>

              <div>
                <label
                  htmlFor={`${formIdPrefix}-limit`}
                  className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-200"
                >
                  <Flame className="h-4 w-4 text-red-400" aria-hidden="true" />
                  <span>Pokémon / Player</span>
                </label>
                <input
                  id={`${formIdPrefix}-limit`}
                  type="number"
                  required
                  min={1}
                  max={30}
                  value={pokemonLimit}
                  onChange={(e) => setPokemonLimit(e.target.value)}
                  className="font-mono-num w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-white focus:border-amber-400 focus:outline-none"
                />
                <span className="mt-1 block text-xs text-slate-400">Squad size limit</span>
              </div>
            </div>

            {/* Starting Bid & Min Increment */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor={`${formIdPrefix}-start-bid`}
                  className="mb-1.5 block text-sm font-medium text-slate-200"
                >
                  Starting Bid (₽)
                </label>
                <input
                  id={`${formIdPrefix}-start-bid`}
                  type="number"
                  required
                  min={1}
                  value={startingBid}
                  onChange={(e) => setStartingBid(e.target.value)}
                  className="font-mono-num w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor={`${formIdPrefix}-increment`}
                  className="mb-1.5 block text-sm font-medium text-slate-200"
                >
                  Min Bid Increment (₽)
                </label>
                <input
                  id={`${formIdPrefix}-increment`}
                  type="number"
                  required
                  min={1}
                  value={minIncrement}
                  onChange={(e) => setMinIncrement(e.target.value)}
                  className="font-mono-num w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-white focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Auction Timer */}
            <div>
              <label
                htmlFor={`${formIdPrefix}-timer`}
                className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-200"
              >
                <Timer className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <span>Auction Timer (Seconds)</span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {TIMER_PRESETS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setTimerSeconds(String(sec))}
                      className={`font-mono-num rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
                        Number(timerSeconds) === sec
                          ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                          : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
                <input
                  id={`${formIdPrefix}-timer`}
                  type="number"
                  required
                  min={5}
                  max={300}
                  value={timerSeconds}
                  onChange={(e) => setTimerSeconds(e.target.value)}
                  aria-label="Custom auction timer seconds"
                  className="font-mono-num w-20 rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Regions Selector */}
          <fieldset className="mt-6 rounded-2xl border border-slate-800 bg-slate-950/50 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <legend className="flex items-center gap-2 text-sm font-semibold text-white">
                <Globe2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
                <span>
                  Pokémon Regions ({selectedRegions.length} of {REGIONS.length} selected)
                </span>
              </legend>
              <button
                type="button"
                onClick={toggleAllRegions}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  allSelected
                    ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                    : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500'
                }`}
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{allSelected ? 'All Regions Selected' : 'Select All Regions'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
              {REGIONS.map((region) => {
                const active = selectedRegions.includes(region.id);
                return (
                  <button
                    key={region.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleRegion(region.id)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                      active
                        ? 'border-sky-400/70 bg-sky-500/15 text-white shadow-sm shadow-sky-500/10'
                        : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold">{region.label}</div>
                      <div className="text-[11px] opacity-75">{region.generation}</div>
                    </div>
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-md border text-xs ${
                        active
                          ? 'border-sky-300 bg-sky-400 text-slate-950'
                          : 'border-slate-600 bg-slate-950'
                      }`}
                      aria-hidden="true"
                    >
                      {active ? '✓' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-7 flex flex-col items-center justify-between gap-4 sm:flex-row">
            <p className="text-xs text-slate-400">
              You will receive a unique 6-character Room Code to share with trainers across any
              device.
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 px-7 py-3.5 text-base font-bold text-slate-950 shadow-xl shadow-amber-500/20 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              <Crown className="h-5 w-5" aria-hidden="true" />
              <span>{submitting ? 'Creating Room…' : 'Create Auction Room'}</span>
            </button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={handleJoinSubmit}
          className="arena-card mx-auto max-w-lg rounded-3xl border border-slate-700/70 bg-slate-900/75 p-6 shadow-2xl backdrop-blur-xl sm:p-8"
        >
          <div className="mb-6 border-b border-slate-800 pb-4">
            <h2 className="text-2xl font-bold text-white">Join Multiplayer Lobby</h2>
            <p className="mt-1 text-sm text-slate-400">
              Enter the room code shared by your host and choose your Trainer Name.
            </p>
          </div>

          <div className="space-y-5">
            <div>
              <label
                htmlFor={`${formIdPrefix}-room-code`}
                className="mb-1.5 block text-sm font-medium text-slate-200"
              >
                Auction Room Code
              </label>
              <input
                id={`${formIdPrefix}-room-code`}
                type="text"
                required
                minLength={4}
                maxLength={8}
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="e.g. KNT492"
                className="font-mono-num w-full rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-3 text-center text-2xl font-bold uppercase tracking-[0.25em] text-amber-300 placeholder-slate-600 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor={`${formIdPrefix}-trainer-name`}
                className="mb-1.5 block text-sm font-medium text-slate-200"
              >
                Your Trainer Name
              </label>
              <input
                id={`${formIdPrefix}-trainer-name`}
                type="text"
                required
                minLength={2}
                maxLength={24}
                value={trainerName}
                onChange={(e) => setTrainerName(e.target.value)}
                placeholder="e.g. Ash Ketchum"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-3 text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-500 px-6 py-3.5 text-base font-bold text-white shadow-xl shadow-sky-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <LogIn className="h-5 w-5" aria-hidden="true" />
              <span>{submitting ? 'Joining Lobby…' : 'Enter Auction Lobby'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

