import type { SeatIndex, TwentyNineAction, TwentyNinePlayerView } from '@siuuugames/shared';
import { Check, Circle } from 'lucide-react';

interface PrePlayBarProps {
  view: TwentyNinePlayerView;
  onAction: (action: TwentyNineAction) => void;
}

export function PrePlayBar({ view, onAction }: PrePlayBarProps) {
  const { prePlay, mySeat, myTeam, bidderSeat } = view;
  const biddingTeam = view.players.find((p) => p.seat === bidderSeat)?.team ?? null;
  const isSeated = mySeat !== null;
  const iAmDefender = isSeated && myTeam !== null && biddingTeam !== null && myTeam !== biddingTeam;
  const iAmBidderTeam = isSeated && myTeam !== null && myTeam === biddingTeam;
  const iAmReady = mySeat !== null && prePlay.readySeats.includes(mySeat);

  const canDouble = iAmDefender && prePlay.doubledBySeat === null;
  const canRedouble = iAmBidderTeam && prePlay.doubledBySeat !== null && prePlay.redoubledBySeat === null;
  const nameOf = (seat: number | null) =>
    seat === null ? '' : (view.players.find((p) => p.seat === seat)?.nickname ?? `Seat ${seat}`);

  const btn =
    'rounded-xl border px-3 py-2 text-xs font-bold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <div className="salon-glass w-full max-w-md rounded-2xl p-3 text-center">
      <div className="text-[11px] font-semibold tracking-[0.2em] text-[#d4af37] uppercase">Before Play</div>
      <div className="mt-1 text-xs text-slate-300">
        Stake{' '}
        <b className="text-white">{prePlay.redoubledBySeat !== null ? '4×' : prePlay.doubledBySeat !== null ? '2×' : '1×'}</b>
        {prePlay.doubledBySeat !== null && <span className="text-slate-400"> · Doubled by {nameOf(prePlay.doubledBySeat)}</span>}
        {prePlay.redoubledBySeat !== null && <span className="text-slate-400"> · Redoubled by {nameOf(prePlay.redoubledBySeat)}</span>}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          disabled={!canDouble}
          onClick={() => onAction({ type: 'CALL_DOUBLE' })}
          className={`${btn} border-rose-400/50 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20`}
        >
          Double (2×)
        </button>
        <button
          type="button"
          disabled={!canRedouble}
          onClick={() => onAction({ type: 'CALL_REDOUBLE' })}
          className={`${btn} border-orange-400/50 bg-orange-500/10 text-orange-200 hover:bg-orange-500/20`}
        >
          Redouble (4×)
        </button>
        <button
          type="button"
          disabled={!isSeated}
          onClick={() => onAction({ type: 'CALL_SINGLE_HAND' })}
          className={`${btn} border-violet-400/50 bg-violet-500/10 text-violet-200 hover:bg-violet-500/20`}
        >
          Single Hand (±3)
        </button>
        <button
          type="button"
          disabled={!isSeated || iAmReady}
          onClick={() => onAction({ type: 'READY_FOR_PLAY' })}
          className={`${btn} border-[#d4af37]/60 bg-gradient-to-b from-[#e9d58a] to-[#b8912c] text-[#1a1405]`}
        >
          {iAmReady ? 'Ready ✓' : 'Ready to Play'}
        </button>
      </div>

      <div className="mt-2 flex items-center justify-center gap-3 text-[11px] text-slate-400">
        {view.players.map((p) => {
          const ready = prePlay.readySeats.includes(p.seat as SeatIndex);
          return (
            <span key={p.seat} className="inline-flex items-center gap-1">
              {ready ? <Check className="h-3 w-3 text-emerald-300" /> : <Circle className="h-3 w-3 text-slate-600" />}
              {p.nickname}
            </span>
          );
        })}
      </div>
    </div>
  );
}
