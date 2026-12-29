import { SUITS, type TwentyNineAction, type TwentyNinePlayerView } from '@siuuugames/shared';
import { ArrowLeftRight, Layers, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { SUIT_META } from './cardUtils';

interface TrumpSelectModalProps {
  view: TwentyNinePlayerView;
  onAction: (action: TwentyNineAction) => void;
}

export function TrumpSelectModal({ view, onAction }: TrumpSelectModalProps) {
  const [reverse, setReverse] = useState(false);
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
        You won the bid at <b className="text-white">{view.bidAmount}</b>. Pick a hidden trump suit or 7th card.
      </p>

      {/* Optional Reverse modifier (applies to Suit or 7th Card; kept hidden until reveal) */}
      <button
        type="button"
        role="switch"
        aria-checked={reverse}
        onClick={() => setReverse((prev) => !prev)}
        className={`mt-3 flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition active:scale-[0.99] ${
          reverse
            ? 'border-[#d4af37] bg-[#d4af37]/15 text-[#f3e3a1]'
            : 'border-white/15 bg-white/[0.04] text-slate-300 hover:border-[#d4af37]/40'
        }`}
      >
        <div className="flex items-center gap-2">
          <ArrowLeftRight className={`h-4 w-4 shrink-0 ${reverse ? 'text-[#f3e3a1]' : 'text-slate-400'}`} />
          <div>
            <div className="text-xs font-bold leading-tight">Reverse (7 High, J Low)</div>
            <div className="text-[10px] text-slate-400">
              Combine with a suit or 7th card · hidden until reveal
            </div>
          </div>
        </div>
        <span
          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition ${
            reverse
              ? 'border-[#d4af37] bg-[#d4af37]'
              : 'border-white/20 bg-slate-800'
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
              reverse ? 'translate-x-[17px]' : 'translate-x-[2px]'
            }`}
          />
        </span>
      </button>

      {/* 4 Hidden Trump Suits */}
      <div className="mt-3 grid grid-cols-4 gap-2">
        {SUITS.map((suit) => {
          const meta = SUIT_META[suit];
          return (
            <button
              key={suit}
              type="button"
              onClick={() =>
                onAction({
                  type: 'SELECT_TRUMP',
                  suit,
                  ...(reverse ? { reverse: true } : {}),
                })
              }
              aria-label={`Select ${meta.label} as hidden trump${reverse ? ' with Reverse' : ''}`}
              className={`card-face card-sheen flex aspect-[3/4] flex-col items-center justify-center gap-0.5 rounded-xl transition hover:-translate-y-1 active:scale-95 ${
                reverse ? 'card-gold-frame ring-1 ring-[#d4af37]/70' : ''
              }`}
            >
              <span className={`text-3xl sm:text-4xl ${meta.textClass}`}>{meta.symbol}</span>
              <span className="text-[9px] font-bold tracking-wide text-slate-700 uppercase">
                {meta.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* 7th Card (honors Reverse toggle) & Joker (standalone No Trump) */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() =>
            onAction({
              type: 'SELECT_SEVENTH_CARD',
              ...(reverse ? { reverse: true } : {}),
            })
          }
          className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-3 py-2.5 text-center transition active:scale-[0.98] ${
            reverse
              ? 'border-[#d4af37] bg-[#d4af37]/20 hover:bg-[#d4af37]/25'
              : 'border-[#d4af37]/50 bg-[#d4af37]/10 hover:bg-[#d4af37]/20'
          }`}
        >
          <Layers className="h-4 w-4 text-[#f3e3a1]" />
          <span className="text-xs font-bold text-[#f3e3a1]">
            7th Card{reverse ? ' + Reverse' : ''}
          </span>
          <span className="text-[10px] leading-tight text-amber-100/70">Blind trump</span>
        </button>

        <button
          type="button"
          onClick={() => onAction({ type: 'SELECT_JOKER' })}
          className="flex flex-col items-center justify-center gap-1 rounded-xl border border-violet-400/50 bg-violet-500/10 px-3 py-2.5 text-center transition hover:bg-violet-500/20 active:scale-[0.98]"
        >
          <Sparkles className="h-4 w-4 text-violet-200" />
          <span className="text-xs font-bold text-violet-200">Joker</span>
          <span className="text-[10px] leading-tight text-violet-100/70">No trump · Normal</span>
        </button>
      </div>
    </div>
  );
}
