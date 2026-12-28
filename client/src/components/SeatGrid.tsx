import {
  getTeamForSeat,
  type RoomPlayer,
  type SeatIndex,
  type TeamId,
} from '@siuuugames/shared';
import {
  CheckCircle2,
  Clock,
  Crown,
  LogOut,
  Plus,
  WifiOff,
} from 'lucide-react';
import { useEffect, useState } from 'react';

interface SeatGridProps {
  seats: (string | null)[];
  players: RoomPlayer[];
  currentPlayerId: string | null;
  reconnectGraceMs: number;
  disabled?: boolean;
  onSelectSeat: (seat: SeatIndex | null) => void;
}

const TEAM_CONFIG: Array<{
  team: TeamId;
  label: string;
  seatIndices: SeatIndex[];
  accentBorder: string;
  accentBadge: string;
  accentText: string;
  accentDot: string;
}> = [
  {
    team: 'A',
    label: 'Team A',
    seatIndices: [0, 2],
    accentBorder: 'border-emerald-500/30',
    accentBadge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    accentText: 'text-emerald-400',
    accentDot: 'bg-emerald-400',
  },
  {
    team: 'B',
    label: 'Team B',
    seatIndices: [1, 3],
    accentBorder: 'border-sky-500/30',
    accentBadge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    accentText: 'text-sky-400',
    accentDot: 'bg-sky-400',
  },
];

function formatRemainingSeconds(
  disconnectedAt: number | null,
  graceMs: number,
  now: number,
): number {
  if (!disconnectedAt) return Math.ceil(graceMs / 1000);
  const elapsed = now - disconnectedAt;
  return Math.max(0, Math.ceil((graceMs - elapsed) / 1000));
}

export function SeatGrid({
  seats,
  players,
  currentPlayerId,
  reconnectGraceMs,
  disabled = false,
  onSelectSeat,
}: SeatGridProps) {
  const [now, setNow] = useState(() => Date.now());
  const hasDisconnectedPlayer = players.some((p) => !p.connected);

  useEffect(() => {
    if (!hasDisconnectedPlayer) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasDisconnectedPlayer]);

  const playerById = new Map(players.map((p) => [p.playerId, p]));
  const unseatedPlayers = players.filter((p) => p.seat === null);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {TEAM_CONFIG.map((config) => (
          <div
            key={config.team}
            className={`rounded-2xl border bg-slate-900/70 p-3.5 ${config.accentBorder}`}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${config.accentDot}`} />
                <h3 className={`text-sm font-semibold tracking-wide uppercase ${config.accentText}`}>
                  {config.label}
                </h3>
              </div>
              <span className="text-xs text-slate-400">
                Seats {config.seatIndices.join(' & ')}
              </span>
            </div>

            <div className="space-y-2.5">
              {config.seatIndices.map((seatIndex) => {
                const occupantId = seats[seatIndex];
                const occupant = occupantId ? playerById.get(occupantId) : undefined;
                const isSelf = occupant?.playerId === currentPlayerId;
                const team = getTeamForSeat(seatIndex);

                if (!occupant) {
                  return (
                    <button
                      key={seatIndex}
                      type="button"
                      disabled={disabled}
                      onClick={() => onSelectSeat(seatIndex)}
                      className="group flex w-full items-center justify-between rounded-xl border border-dashed border-slate-700 bg-slate-950/50 px-3.5 py-3.5 text-left transition hover:border-slate-500 hover:bg-slate-900 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-dashed border-slate-700 text-slate-500 transition group-hover:border-slate-400 group-hover:text-slate-200">
                          <Plus className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="text-sm font-medium text-slate-300 group-hover:text-white">
                            Empty Seat {seatIndex}
                          </div>
                          <div className="text-xs text-slate-500">
                            Tap to sit in Team {team}
                          </div>
                        </div>
                      </div>
                      <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${config.accentBadge}`}>
                        Sit
                      </span>
                    </button>
                  );
                }

                const remaining = !occupant.connected
                  ? formatRemainingSeconds(occupant.disconnectedAt, reconnectGraceMs, now)
                  : null;

                return (
                  <div
                    key={seatIndex}
                    className={`rounded-xl border px-3.5 py-3 transition ${
                      isSelf
                        ? 'border-amber-400/50 bg-slate-800/80 shadow-sm shadow-amber-500/5'
                        : 'border-slate-700/80 bg-slate-950/70'
                    } ${!occupant.connected ? 'opacity-80' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-white">
                            {occupant.nickname}
                          </span>
                          {occupant.isHost && (
                            <span
                              title="Host"
                              className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 border border-amber-500/30"
                            >
                              <Crown className="h-2.5 w-2.5" />
                              Host
                            </span>
                          )}
                          {isSelf && (
                            <span className="rounded-full bg-slate-700 px-1.5 py-0.5 text-[10px] font-medium text-slate-200">
                              You
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                          <span>Seat {seatIndex}</span>
                          {!occupant.connected && (
                            <span className="inline-flex items-center gap-1 font-medium text-rose-400">
                              <WifiOff className="h-3 w-3" />
                              Reconnecting… {remaining}s
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        {occupant.ready ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Ready
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 text-xs font-medium text-slate-400">
                            <Clock className="h-3 w-3" />
                            Waiting
                          </span>
                        )}

                        {isSelf && !disabled && (
                          <button
                            type="button"
                            onClick={() => onSelectSeat(null)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 transition hover:text-rose-300"
                          >
                            <LogOut className="h-3 w-3" />
                            Stand up
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {unseatedPlayers.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-3.5">
          <div className="mb-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">
            Spectators / Unseated ({unseatedPlayers.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {unseatedPlayers.map((player) => (
              <span
                key={player.playerId}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-950 px-3 py-1 text-xs text-slate-200"
              >
                {player.isHost && <Crown className="h-3 w-3 text-amber-400" />}
                {player.nickname}
                {player.playerId === currentPlayerId && (
                  <span className="text-slate-400">(you)</span>
                )}
                {!player.connected && (
                  <span className="text-rose-400">• offline</span>
                )}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
