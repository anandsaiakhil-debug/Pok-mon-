import { useEffect } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { useAuctionSocket } from './hooks/useAuctionSocket';
import { LandingScreen } from './components/LandingScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { AuctionArena } from './components/AuctionArena';
import { ResultsScreen } from './components/ResultsScreen';

export function App() {
  const {
    credentials,
    snapshot,
    connected,
    reconnecting,
    serverOffsetMs,
    toastError,
    clearError,
    createRoom,
    joinRoom,
    leaveSession,
    actions,
  } = useAuctionSocket();

  useEffect(() => {
    if (!toastError) return;
    const t = window.setTimeout(clearError, 5000);
    return () => window.clearTimeout(t);
  }, [toastError, clearError]);

  return (
    <div className="min-h-dvh">
      <a
        href="#main-content"
        className="visually-hidden focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-amber-400 focus:px-4 focus:py-2 focus:font-bold focus:text-slate-950"
      >
        Skip to main content
      </a>

      {/* Global Toast Error */}
      {toastError && (
        <div
          role="alert"
          className="fixed bottom-4 right-4 z-50 flex max-w-md items-center gap-3 rounded-2xl border border-red-400/50 bg-red-950/95 px-4 py-3 text-sm font-medium text-red-100 shadow-2xl backdrop-blur"
        >
          <AlertTriangle className="h-5 w-5 shrink-0 text-red-300" aria-hidden="true" />
          <span className="flex-1">{toastError}</span>
          <button
            type="button"
            onClick={clearError}
            aria-label="Dismiss notification"
            className="rounded-lg p-1 text-red-200 hover:bg-red-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <main id="main-content" tabIndex={-1} className="outline-none">
        {reconnecting && !snapshot ? (
          <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center">
            <Loader2 className="h-9 w-9 animate-spin text-amber-400" aria-hidden="true" />
            <p className="text-base font-semibold text-slate-200">
              Reconnecting to auction room…
            </p>
          </div>
        ) : !credentials || !snapshot ? (
          <LandingScreen onCreateRoom={createRoom} onJoinRoom={joinRoom} />
        ) : snapshot.status === 'lobby' ? (
          <LobbyScreen
            snapshot={snapshot}
            credentials={credentials}
            onSetReady={actions.setReady}
            onStartAuction={actions.startAuction}
            onKickPlayer={actions.kickPlayer}
            onCancelAuction={actions.cancelAuction}
            onLeave={leaveSession}
          />
        ) : snapshot.status === 'finished' || snapshot.status === 'cancelled' ? (
          <ResultsScreen
            snapshot={snapshot}
            credentials={credentials}
            onSetWinnerCriteria={actions.setWinnerCriteria}
            onLeave={leaveSession}
          />
        ) : (
          <AuctionArena
            snapshot={snapshot}
            credentials={credentials}
            connected={connected}
            serverOffsetMs={serverOffsetMs}
            actions={actions}
            onLeave={leaveSession}
          />
        )}
      </main>
    </div>
  );
}

export default App;

