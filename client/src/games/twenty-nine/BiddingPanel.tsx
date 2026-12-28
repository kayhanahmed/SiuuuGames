import type { TwentyNineAction, TwentyNinePlayerView } from '@siuuugames/shared';
import { MAX_BID_VALUE } from './constants';

interface BiddingPanelProps {
  view: TwentyNinePlayerView;
  onAction: (action: TwentyNineAction) => void;
}

export function BiddingPanel({ view, onAction }: BiddingPanelProps) {
  const { bidding, mySeat } = view;
  const nameOf = (seat: number | null) =>
    seat === null ? '—' : (view.players.find((p) => p.seat === seat)?.nickname ?? `Seat ${seat}`);

  const isMyTurn = mySeat !== null && bidding.turnSeat === mySeat;
  const amounts: number[] = [];
  const start = bidding.canMatch ? bidding.minValidBid + 1 : bidding.minValidBid;
  for (let n = start; n <= MAX_BID_VALUE; n += 1) amounts.push(n);

  return (
    <div className="salon-glass w-full max-w-sm rounded-2xl p-4 text-center">
      <div className="text-[11px] font-semibold tracking-[0.2em] text-[#d4af37] uppercase">Bidding</div>
      <div className="mt-2 text-sm text-slate-200">
        {bidding.highestBid === null ? (
          'No bids yet — minimum 16'
        ) : (
          <>
            Highest bid <b className="text-xl text-white">{bidding.highestBid}</b> by{' '}
            <b className="text-[#f3e3a1]">{nameOf(bidding.highestBidderSeat)}</b>
          </>
        )}
      </div>
      {bidding.passedSeats.length > 0 && (
        <div className="mt-1 text-xs text-slate-400">
          Passed: {bidding.passedSeats.map((s) => nameOf(s)).join(', ')}
        </div>
      )}

      {isMyTurn ? (
        <div className="mt-3 space-y-3">
          <div className="text-xs font-semibold text-[#f3e3a1]">Your turn to bid</div>
          {bidding.canMatch && bidding.highestBid !== null && (
            <button
              type="button"
              onClick={() => onAction({ type: 'BID', amount: bidding.highestBid as number })}
              className="w-full rounded-xl bg-gradient-to-b from-[#e9d58a] to-[#b8912c] px-4 py-2.5 text-sm font-bold text-[#1a1405] shadow-lg transition active:scale-[0.98]"
            >
              Match {bidding.highestBid}
            </button>
          )}
          <div className="grid grid-cols-5 gap-1.5">
            {amounts.map((amount) => (
              <button
                key={amount}
                type="button"
                onClick={() => onAction({ type: 'BID', amount })}
                className="rounded-lg border border-[#d4af37]/40 bg-white/5 py-2 text-sm font-bold text-white transition hover:bg-[#d4af37]/20 active:scale-95"
              >
                {amount}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onAction({ type: 'PASS' })}
            className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:bg-white/10 active:scale-[0.98]"
          >
            Pass
          </button>
        </div>
      ) : (
        <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#d4af37]" />
          Waiting for <b className="text-white">{nameOf(bidding.turnSeat)}</b> to bid…
        </div>
      )}
    </div>
  );
}
