import type { PlaceholderGameView, RoomState } from '@siuuugames/shared';
import { ArrowLeft, Crown, Gamepad2, Sparkles, WifiOff } from 'lucide-react';

interface GameStartedPlaceholderProps {
  room: RoomState;
  gameView: PlaceholderGameView | null;
  currentPlayerId: string | null;
  busy?: boolean;
  onBackToLobby: () => void;
}

export function GameStartedPlaceholder({
  room,
  gameView,
  currentPlayerId,
  busy = false,
  onBackToLobby,
}: GameStartedPlaceholderProps) {
  const selectedGame = room.availableGames.find((g) => g.id === room.gameId);
  const gameName = gameView?.gameName ?? selectedGame?.name ?? room.gameId;

  const teamA = room.players.filter((p) => p.team === 'A').sort((a, b) => (a.seat ?? 0) - (b.seat ?? 0));
  const teamB = room.players.filter((p) => p.team === 'B').sort((a, b) => (a.seat ?? 0) - (b.seat ?? 0));

  return (
    <section className="rounded-2xl border border-emerald-500/30 bg-slate-900/80 p-5 sm:p-7">
      <div className="flex flex-col items-center text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-300">
          <Gamepad2 className="h-7 w-7" />
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
          <Sparkles className="h-3.5 w-3.5" />
          Phase 1 Placeholder
        </span>
        <h2 className="mt-3 text-2xl font-bold tracking-tight text-white">
          Game Started
        </h2>
        <p className="mt-1 text-sm font-medium text-emerald-300">{gameName}</p>
        <p className="mt-2 max-w-md text-sm text-slate-400">
          {gameView?.message ??
            'All 4 players are seated and ready. The 29 Card Game engine and card table UI will be built in Phases 2 and 3.'}
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-emerald-500/25 bg-slate-950/60 p-3.5">
          <div className="mb-2 text-xs font-semibold tracking-wide text-emerald-400 uppercase">
            Team A (Seats 0 & 2)
          </div>
          <ul className="space-y-1.5">
            {teamA.map((player) => (
              <li
                key={player.playerId}
                className="flex items-center justify-between text-sm text-slate-200"
              >
                <span className="flex items-center gap-1.5 truncate">
                  {player.isHost && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                  {player.nickname}
                  {player.playerId === currentPlayerId && (
                    <span className="text-xs text-slate-400">(you)</span>
                  )}
                </span>
                <span className="flex items-center gap-1.5 text-xs text-slate-400">
                  {!player.connected && <WifiOff className="h-3 w-3 text-rose-400" />}
                  Seat {player.seat}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-sky-500/25 bg-slate-950/60 p-3.5">
          <div className="mb-2 text-xs font-semibold tracking-wide text-sky-400 uppercase">
            Team B (Seats 1 & 3)
          </div>
          <ul className="space-y-1.5">
            {teamB.map((player) => (
              <li
                key={player.playerId}
                className="flex items-center justify-between text-sm text-slate-200"
              >
                <span className="flex items-center gap-1.5 truncate">
                  {player.isHost && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                  {player.nickname}
                  {player.playerId === currentPlayerId && (
                    <span className="text-xs text-slate-400">(you)</span>
                  )}
                </span>
                <span className="flex items-center gap-1.5 text-xs text-slate-400">
                  {!player.connected && <WifiOff className="h-3 w-3 text-rose-400" />}
                  Seat {player.seat}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-6 flex justify-center">
        <button
          type="button"
          disabled={busy}
          onClick={onBackToLobby}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-5 py-3 text-sm font-semibold text-white transition hover:border-slate-500 hover:bg-slate-700 active:scale-[0.99] disabled:opacity-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Lobby
        </button>
      </div>
    </section>
  );
}
