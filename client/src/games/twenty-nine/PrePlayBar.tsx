import type { SeatIndex, TwentyNineAction, TwentyNinePlayerView } from '@siuuugames/shared';
import { Check, Circle, Layers, Swords, User, Zap } from 'lucide-react';
import type { ReactNode } from 'react';

interface PrePlayBarProps {
  view: TwentyNinePlayerView;
  onAction: (action: TwentyNineAction) => void;
}

interface CallCardProps {
  icon: ReactNode;
  title: string;
  tag: string;
  description: string;
  enabled: boolean;
  active: boolean;
  onClick: () => void;
}

function CallCard({ icon, title, tag, description, enabled, active, onClick }: CallCardProps) {
  return (
    <button
      type="button"
      disabled={!enabled}
      onClick={onClick}
      className={`group relative flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition active:scale-[0.98] disabled:cursor-not-allowed ${
        active
          ? 'turn-pulse border-[#d4af37] bg-[#d4af37]/15'
          : enabled
            ? 'border-[#d4af37]/40 bg-white/[0.05] hover:border-[#d4af37]/85 hover:bg-[#d4af37]/12'
            : 'border-white/10 bg-white/[0.02] brightness-75'
      }`}
    >
      <div className="flex w-full items-center justify-between gap-1">
        <span className="flex items-center gap-1.5 text-sm font-bold text-white">
          <span className="text-[#d4af37]">{icon}</span>
          {title}
        </span>
        <span
          className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
            active ? 'bg-[#d4af37] text-[#1a1405]' : 'bg-white/10 text-[#f3e3a1]'
          }`}
        >
          {active ? 'Called' : tag}
        </span>
      </div>
      <span className="text-[11px] leading-snug text-slate-400">{description}</span>
    </button>
  );
}

export function PrePlayBar({ view, onAction }: PrePlayBarProps) {
  const { prePlay, mySeat, availableCalls, trump } = view;
  const isSeated = mySeat !== null;
  const isBidder = mySeat !== null && mySeat === view.bidderSeat;
  const iAmReady = mySeat !== null && prePlay.readySeats.includes(mySeat);

  const nameOf = (seat: number | null) =>
    seat === null ? '' : (view.players.find((p) => p.seat === seat)?.nickname ?? `Seat ${seat}`);

  const pills: string[] = [];
  if (trump.mode === 'REVERSE') pills.push('REVERSE · No Trump · 7 High');
  if (trump.mode === 'JOKER') pills.push('JOKER · No Trump · Normal');
  if (prePlay.doubledBySeat !== null) pills.push(`Doubled · ${nameOf(prePlay.doubledBySeat)}`);
  if (prePlay.redoubledBySeat !== null) pills.push(`Redoubled · ${nameOf(prePlay.redoubledBySeat)}`);

  const stake = prePlay.redoubledBySeat !== null ? '4×' : prePlay.doubledBySeat !== null ? '2×' : '1×';

  // Only show each player the calls their role is strictly permitted to make
  const showDouble = availableCalls.double || prePlay.doubledBySeat !== null;
  const showRedouble = availableCalls.redouble || prePlay.redoubledBySeat !== null;
  const showSingleHand = availableCalls.singleHand;
  const hasAnyCard = showDouble || showRedouble || showSingleHand;

  return (
    <div className="salon-glass w-full max-w-md rounded-3xl p-3 sm:p-4">
      <div className="text-center">
        <div className="text-[11px] font-semibold tracking-[0.25em] text-[#d4af37] uppercase">Before Play</div>
        <p className="mt-0.5 text-xs text-slate-400">
          Stake <b className="text-white">{stake}</b> · make any allowed call, then ready up
        </p>
      </div>

      <div className="mt-2 flex min-h-6 flex-wrap items-center justify-center gap-1.5">
        {pills.length === 0 ? (
          <span className="rounded-full border border-white/10 px-2.5 py-0.5 text-[10px] text-slate-500">
            Standard round
          </span>
        ) : (
          pills.map((pill) => (
            <span
              key={pill}
              className="turn-pulse rounded-full border border-[#d4af37] bg-[#d4af37]/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-[#f3e3a1]"
            >
              {pill}
            </span>
          ))
        )}
      </div>

      {hasAnyCard ? (
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {showDouble && (
            <CallCard
              icon={<Swords className="h-3.5 w-3.5" />}
              title="Double"
              tag="2×"
              description="Raise round stake to ±2"
              enabled={availableCalls.double}
              active={prePlay.doubledBySeat !== null}
              onClick={() => onAction({ type: 'CALL_DOUBLE' })}
            />
          )}
          {showRedouble && (
            <CallCard
              icon={<Zap className="h-3.5 w-3.5" />}
              title="Redouble"
              tag="4×"
              description="Bidder response — stake ±4"
              enabled={availableCalls.redouble}
              active={prePlay.redoubledBySeat !== null}
              onClick={() => onAction({ type: 'CALL_REDOUBLE' })}
            />
          )}
          {showSingleHand && (
            <CallCard
              icon={<User className="h-3.5 w-3.5" />}
              title="Single Hand"
              tag="±3"
              description="Solo 1v2, win all 8 tricks"
              enabled={availableCalls.singleHand}
              active={prePlay.singleHandSeat !== null}
              onClick={() => onAction({ type: 'CALL_SINGLE_HAND' })}
            />
          )}
        </div>
      ) : (
        <p className="mt-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-center text-xs text-slate-300">
          {isBidder
            ? 'No calls available yet — you may Redouble only if a defender calls Double.'
            : 'Ready up when you are set for Trick 1.'}
        </p>
      )}

      <button
        type="button"
        disabled={!isSeated || iAmReady}
        onClick={() => onAction({ type: 'READY_FOR_PLAY' })}
        className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#f3e3a1] via-[#d4af37] to-[#9a7420] px-4 py-2.5 text-sm font-extrabold tracking-wide text-[#1a1405] shadow-lg transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Layers className="h-4 w-4" />
        {iAmReady ? 'Ready ✓ — waiting for others' : 'Ready to Play'}
      </button>

      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
        {view.players.map((p) => {
          const ready = prePlay.readySeats.includes(p.seat as SeatIndex);
          return (
            <span key={p.seat} className="inline-flex items-center gap-1">
              {ready ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Circle className="h-3 w-3 text-slate-600" />}
              <span className={ready ? 'text-slate-200' : ''}>{p.nickname}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
