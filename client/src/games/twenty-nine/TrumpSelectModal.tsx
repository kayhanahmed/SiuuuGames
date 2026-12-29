import { SUITS, type TwentyNineAction, type TwentyNinePlayerView } from '@siuuugames/shared';
import { ArrowLeftRight, Sparkles, Layers } from 'lucide-react';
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
        <b className="text-white">{bidder?.nickname ?? 'Bidder'}</b> is choosing trump / mode…
      </div>
    );
  }

  return (
    <div className="salon-glass w-full max-w-sm rounded-3xl p-4 text-center">
      <div className="text-[11px] font-semibold tracking-[0.22em] text-[#d4af37] uppercase">
        Choose Trump / Mode
      </div>
      <p className="mt-1 text-xs text-slate-400">
        You won the bid at <b className="text-white">{view.bidAmount}</b>. Pick a hidden trump suit or a special mode.
      </p>

      {/* 4 Hidden Trump Suits */}
      <div className="mt-3 grid grid-cols-4 gap-2">
        {SUITS.map((suit) => {
          const meta = SUIT_META[suit];
          return (
            <button
              key={suit}
              type="button"
              onClick={() => onAction({ type: 'SELECT_TRUMP', suit })}
              aria-label={`Select ${meta.label} as hidden trump`}
              className="card-face card-sheen flex aspect-[3/4] flex-col items-center justify-center gap-0.5 rounded-xl transition hover:-translate-y-1 active:scale-95"
            >
              <span className={`text-3xl sm:text-4xl ${meta.textClass}`}>{meta.symbol}</span>
              <span className="text-[9px] font-bold tracking-wide text-slate-700 uppercase">
                {meta.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* 3 Special Modes */}
      <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => onAction({ type: 'SELECT_SEVENTH_CARD' })}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-[#d4af37]/50 bg-[#d4af37]/10 px-2.5 py-2.5 text-center transition hover:bg-[#d4af37]/20 active:scale-[0.98] sm:flex-col sm:gap-1"
        >
          <Layers className="h-4 w-4 text-[#f3e3a1]" />
          <span className="text-xs font-bold text-[#f3e3a1]">7th Card</span>
          <span className="text-[10px] leading-tight text-amber-100/70">Blind trump</span>
        </button>

        <button
          type="button"
          onClick={() => onAction({ type: 'SELECT_REVERSE' })}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/10 px-2.5 py-2.5 text-center transition hover:bg-amber-500/20 active:scale-[0.98] sm:flex-col sm:gap-1"
        >
          <ArrowLeftRight className="h-4 w-4 text-amber-200" />
          <span className="text-xs font-bold text-amber-200">Reverse</span>
          <span className="text-[10px] leading-tight text-amber-100/70">No trump · 7 high</span>
        </button>

        <button
          type="button"
          onClick={() => onAction({ type: 'SELECT_JOKER' })}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-violet-400/50 bg-violet-500/10 px-2.5 py-2.5 text-center transition hover:bg-violet-500/20 active:scale-[0.98] sm:flex-col sm:gap-1"
        >
          <Sparkles className="h-4 w-4 text-violet-200" />
          <span className="text-xs font-bold text-violet-200">Joker</span>
          <span className="text-[10px] leading-tight text-violet-100/70">No trump · Normal</span>
        </button>
      </div>
    </div>
  );
}
