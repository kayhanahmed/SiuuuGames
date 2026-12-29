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
import { CardBack } from '../games/twenty-nine/CardBack';

interface SeatGridProps {
  seats: (string | null)[];
  players: RoomPlayer[];
  currentPlayerId: string | null;
  reconnectGraceMs: number;
  disabled?: boolean;
  onSelectSeat: (seat: SeatIndex | null) => void;
}

const SEAT_POSITIONS: Array<{
  seatIndex: SeatIndex;
  wrapperClass: string;
}> = [
  // Top & Bottom = Team A (seats 2 & 0)
  {
    seatIndex: 2,
    wrapperClass: 'top-[4%] left-1/2 -translate-x-1/2',
  },
  {
    seatIndex: 0,
    wrapperClass: 'bottom-[4%] left-1/2 -translate-x-1/2',
  },
  // Left & Right = Team B (seats 3 & 1)
  {
    seatIndex: 3,
    wrapperClass: 'top-1/2 left-[2.5%] -translate-y-1/2 sm:left-[3.5%]',
  },
  {
    seatIndex: 1,
    wrapperClass: 'top-1/2 right-[2.5%] -translate-y-1/2 sm:right-[3.5%]',
  },
];

function getTeamMeta(team: TeamId) {
  if (team === 'A') {
    return {
      pill: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
      avatarRing: 'border-emerald-400/60 bg-emerald-950/80 text-emerald-200',
      emptyHover: 'hover:border-emerald-300/75 hover:bg-emerald-500/10',
    };
  }
  return {
    pill: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
    avatarRing: 'border-sky-400/60 bg-sky-950/80 text-sky-200',
    emptyHover: 'hover:border-sky-300/75 hover:bg-sky-500/10',
  };
}

function getInitials(nickname: string): string {
  const parts = nickname.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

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
    <div className="space-y-3.5">
      {/* Interactive Mini Emerald-Felt & Brass-Rail Oval Table */}
      <div className="lobby-table-stage">
        <div className="table-trim">
          <div className="table-felt">
            {/* Subtle center partnership legend medallion */}
            <div className="pointer-events-none absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5 text-center select-none">
              <div className="flex items-center">
                <div className="-mr-3 -rotate-[12deg] drop-shadow-[0_6px_12px_rgba(0,0,0,0.5)]">
                  <CardBack className="h-11 w-8 rounded-[4px] sm:h-14 sm:w-10 sm:rounded-md" />
                </div>
                <div className="z-10 rotate-[10deg] drop-shadow-[0_6px_12px_rgba(0,0,0,0.55)]">
                  <CardBack className="h-11 w-8 rounded-[4px] sm:h-14 sm:w-10 sm:rounded-md" />
                </div>
              </div>
              <div className="hidden rounded-full border border-[#d4af37]/30 bg-black/30 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-[#e9d58a]/85 backdrop-blur-sm sm:block">
                <span className="text-emerald-300">Team A</span> (Top &amp; Bottom) ·{' '}
                <span className="text-sky-300">Team B</span> (Left &amp; Right)
              </div>
              <div className="rounded-full border border-[#d4af37]/25 bg-black/30 px-2 py-0.5 text-[9px] font-semibold text-[#e9d58a]/80 sm:hidden">
                <span className="text-emerald-300">A</span> T/B ·{' '}
                <span className="text-sky-300">B</span> L/R
              </div>
            </div>

            {/* 4 Seats Positioned Around the Oval Table */}
            {SEAT_POSITIONS.map(({ seatIndex, wrapperClass }) => {
              const occupantId = seats[seatIndex];
              const occupant = occupantId ? playerById.get(occupantId) : undefined;
              const isSelf = occupant?.playerId === currentPlayerId;
              const team = getTeamForSeat(seatIndex);
              const meta = getTeamMeta(team);

              if (!occupant) {
                return (
                  <div key={seatIndex} className={`absolute z-10 ${wrapperClass}`}>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onSelectSeat(seatIndex)}
                      className={`group flex min-w-[104px] flex-col items-center gap-1 rounded-2xl border border-dashed border-[#d4af37]/55 bg-[#061d19]/75 px-3 py-2 text-center backdrop-blur-sm transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 sm:min-w-[138px] sm:flex-row sm:gap-2.5 sm:px-3.5 sm:py-2.5 sm:text-left ${meta.emptyHover}`}
                    >
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-dashed border-[#d4af37]/60 text-[#f3e3a1] transition group-hover:scale-105 group-hover:border-[#f3e3a1] sm:h-8 sm:w-8">
                        <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold whitespace-nowrap text-[#f3e3a1] group-hover:text-white sm:text-xs">
                          + Take Seat
                        </div>
                        <div className="mt-0.5 flex items-center justify-center gap-1 sm:justify-start">
                          <span className={`rounded-full border px-1.5 text-[9px] font-bold ${meta.pill}`}>
                            Team {team}
                          </span>
                          <span className="hidden text-[9px] text-slate-400 sm:inline">
                            Seat {seatIndex}
                          </span>
                        </div>
                      </div>
                    </button>
                  </div>
                );
              }

              const remaining = !occupant.connected
                ? formatRemainingSeconds(occupant.disconnectedAt, reconnectGraceMs, now)
                : null;
              const isReadyOnline = occupant.ready && occupant.connected;

              return (
                <div key={seatIndex} className={`absolute z-10 ${wrapperClass}`}>
                  <div
                    className={`salon-glass flex min-w-[110px] flex-col items-center gap-1.5 rounded-2xl px-2.5 py-2 transition sm:min-w-[152px] sm:flex-row sm:items-center sm:gap-2.5 sm:px-3 sm:py-2.5 ${
                      isReadyOnline
                        ? 'border-emerald-400/70 ring-2 ring-emerald-400/45 shadow-[0_0_20px_rgba(52,211,153,0.28)]'
                        : isSelf
                          ? 'border-[#d4af37]/80 ring-1 ring-[#d4af37]/40'
                          : 'border-[#d4af37]/30'
                    } ${!occupant.connected ? 'border-amber-400/60 ring-1 ring-amber-400/35' : ''}`}
                  >
                    {/* Monogram Avatar Badge */}
                    <div
                      className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-xs font-black tracking-wide shadow-md sm:h-10 sm:w-10 sm:text-sm ${
                        isReadyOnline
                          ? 'border-emerald-400 bg-emerald-950/90 text-emerald-200'
                          : meta.avatarRing
                      }`}
                    >
                      {getInitials(occupant.nickname)}
                      {occupant.isHost && (
                        <span
                          title="Host"
                          className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-[#1a1405] bg-[#d4af37] text-[#1a1405] shadow"
                        >
                          <Crown className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </div>

                    {/* Player Details */}
                    <div className="min-w-0 flex-1 text-center sm:text-left">
                      <div className="flex items-center justify-center gap-1 sm:justify-start">
                        <span className="max-w-[78px] truncate text-xs font-bold text-[#fcfaf4] sm:max-w-[96px] sm:text-sm">
                          {occupant.nickname}
                        </span>
                        {isSelf && (
                          <span className="hidden rounded bg-[#d4af37]/20 px-1 py-0.5 text-[9px] font-bold text-[#f3e3a1] sm:inline">
                            You
                          </span>
                        )}
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center justify-center gap-1 sm:justify-start">
                        <span className={`rounded-full border px-1.5 text-[9px] font-bold ${meta.pill}`}>
                          {team}
                        </span>

                        {!occupant.connected ? (
                          <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                            <WifiOff className="h-2.5 w-2.5" />
                            {remaining}s
                          </span>
                        ) : occupant.ready ? (
                          <span className="inline-flex items-center gap-0.5 rounded-full border border-emerald-400/45 bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-200">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            Ready
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 rounded-full border border-white/15 bg-white/5 px-1.5 py-0.5 text-[9px] font-medium text-slate-300">
                            <Clock className="h-2.5 w-2.5" />
                            Seat {seatIndex}
                          </span>
                        )}
                      </div>

                      {isSelf && !disabled && (
                        <button
                          type="button"
                          onClick={() => onSelectSeat(null)}
                          className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-[#d9ccb2]/75 transition hover:text-rose-300"
                        >
                          <LogOut className="h-2.5 w-2.5" />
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
      </div>

      {/* Spectators / Unseated Strip */}
      {unseatedPlayers.length > 0 && (
        <div className="salon-glass rounded-2xl border-[#d4af37]/25 p-3.5">
          <div className="mb-2 text-[11px] font-bold tracking-[0.16em] text-[#e9d58a]/85 uppercase">
            Spectators / Unseated ({unseatedPlayers.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {unseatedPlayers.map((player) => (
              <span
                key={player.playerId}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#d4af37]/25 bg-black/40 px-3 py-1 text-xs text-[#fcfaf4]"
              >
                {player.isHost && <Crown className="h-3 w-3 text-[#d4af37]" />}
                {player.nickname}
                {player.playerId === currentPlayerId && (
                  <span className="text-[#d9ccb2]/70">(you)</span>
                )}
                {!player.connected && (
                  <span className="text-amber-300">• offline</span>
                )}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
