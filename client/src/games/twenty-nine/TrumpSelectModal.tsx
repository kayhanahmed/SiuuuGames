import { SUITS, type TwentyNineAction, type TwentyNinePlayerView } from '@siuuugames/shared';
import { SUIT_META } from './cardUtils';

interface TrumpSelectModalProps {
  view: TwentyNinePlayerView;
  onAction: (action: TwentyNineAction) => void;
}

export function TrumpSelectModal({ view, onAction }: TrumpSelectModalProps) {
  const bidder = view.players.find((p) => p.seat === view.bidderSeat);
  const isBidder = view.mySeat !== null && view.mySeat === view.bidderSeat;

  if (!isBidder) {
    return (
      <div className="salon-glass inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs text-slate-200">
        <span className="h-2 w-2 animate-pulse rounded-full bg-[#d4af37]" />
        <b className="text-white">{bidder?.nickname ?? 'Bidder'}</b> is selecting hidden trump…
      </div>
    );
  }

  return (
    <div className="salon-glass w-full max-w-sm rounded-2xl p-4 text-center">
      <div className="text-[11px] font-semibold tracking-[0.2em] text-[#d4af37] uppercase">
        Choose Hidden Trump
      </div>
      <p className="mt-1 text-xs text-slate-400">You won the bid at {view.bidAmount}. Others will not see this.</p>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {SUITS.map((suit) => {
          const meta = SUIT_META[suit];
          return (
            <button
              key={suit}
              type="button"
              onClick={() => onAction({ type: 'SELECT_TRUMP', suit })}
              aria-label={meta.label}
              className="card-face flex aspect-[3/4] items-center justify-center rounded-lg text-4xl transition hover:-translate-y-1 active:scale-95"
            >
              <span className={meta.textClass}>{meta.symbol}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => onAction({ type: 'SELECT_SEVENTH_CARD' })}
        className="mt-3 w-full rounded-xl border border-[#d4af37]/50 bg-[#d4af37]/10 px-4 py-2.5 text-sm font-bold text-[#f3e3a1] transition hover:bg-[#d4af37]/20 active:scale-[0.98]"
      >
        Seventh Card (Blind)
      </button>
    </div>
  );
}
