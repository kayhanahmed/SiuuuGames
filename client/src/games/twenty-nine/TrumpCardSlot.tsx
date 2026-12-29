import type { TwentyNinePlayerView } from '@siuuugames/shared';
import { Sparkles } from 'lucide-react';
import { SUIT_META } from './cardUtils';

interface TrumpCardSlotProps {
  view: TwentyNinePlayerView;
}

/**
 * Center physical Trump / Mode card between "We" and "They".
 * - Strictly face-down for ALL players (including the Bidder) until revealed.
 * - Flips smoothly in 3D (rotateY(180deg)) on reveal to show the Trump Suit card,
 *   alongside a crisp "REVERSE" badge when Reverse is revealed.
 * - JOKER is announced immediately and shown face-up.
 */
export function TrumpCardSlot({ view }: TrumpCardSlotProps) {
  const { trump, prePlay } = view;
  const singleHand = prePlay.singleHandSeat !== null;
  const isJokerMode = trump.mode === 'JOKER' && !singleHand;
  const hasFlipCard = trump.hasCard && !isJokerMode && !singleHand;
  const showReverseBadge = trump.revealed && view.isReverse && !singleHand && !isJokerMode;
  const sizeClass = 'h-[58px] w-[42px] sm:h-[78px] sm:w-[54px]';

  const revealedMeta = trump.revealedSuit ? SUIT_META[trump.revealedSuit] : null;

  let pill = '—';
  let pillClass = 'bg-slate-900/90 text-slate-400 border-white/15';

  if (singleHand) {
    pill = 'Solo';
    pillClass = 'bg-violet-950/90 text-violet-200 border-violet-400/40';
  } else if (isJokerMode) {
    pill = 'Joker';
    pillClass = 'bg-violet-950/90 text-violet-200 border-violet-400/50';
  } else if (revealedMeta) {
    pill = `${revealedMeta.symbol} ${revealedMeta.label}`;
    pillClass = 'bg-[#f8f3e9] text-[#14181f] border-[#d4af37]/80';
  } else if (hasFlipCard) {
    pill = 'Hidden';
    pillClass = 'bg-slate-900/90 text-[#f3e3a1]/90 border-[#d4af37]/40';
  }

  return (
    <div className="flex flex-col items-center gap-0.5 select-none">
      <span className="text-[9px] font-bold tracking-[0.14em] text-[#f3e3a1]/90 uppercase sm:text-[10px]">
        Trump
      </span>

      <div className="rounded-xl border border-[#d4af37]/60 bg-black/30 p-1 shadow-[inset_0_2px_6px_rgba(0,0,0,0.6)]">
        {isJokerMode ? (
          <div
            className={`${sizeClass} card-face card-gold-frame flex flex-col items-center justify-center gap-0.5 rounded-md bg-gradient-to-br from-[#f8f4ff] to-[#e6daf8] sm:rounded-lg`}
          >
            <Sparkles className="h-5 w-5 text-[#5b21b6] sm:h-6 sm:w-6" />
            <span className="text-[7px] font-extrabold tracking-widest text-[#3b0764] uppercase sm:text-[8px]">
              Joker
            </span>
            <span className="text-[6px] font-bold text-[#6d28d9] uppercase">
              No Trump
            </span>
          </div>
        ) : !hasFlipCard ? (
          <div
            className={`${sizeClass} flex items-center justify-center rounded-md border border-dashed border-[#d4af37]/40 text-center text-[8px] leading-tight text-[#d4af37]/75 sm:rounded-lg`}
          >
            {singleHand ? 'Solo' : 'Trump'}
          </div>
        ) : (
          <div className={`flip-scene ${sizeClass}`}>
            <div className={`flip-inner ${trump.revealed ? 'is-flipped' : ''}`}>
              {/* Completely face-down for ALL players (no private suit peek or Reverse leak) */}
              <div className="flip-face card-back rounded-md sm:rounded-lg">
                <div className="absolute inset-[18%] rotate-45 rounded-[2px] border border-[#d4af37]/60" />
              </div>

              {/* Face-up on reveal: the revealed trump suit */}
              <div className="flip-face flip-face-front card-face card-gold-frame rounded-md sm:rounded-lg">
                {revealedMeta && (
                  <>
                    <span
                      className={`absolute top-1 left-1 text-[9px] leading-none font-bold sm:text-xs ${revealedMeta.textClass}`}
                    >
                      {revealedMeta.symbol}
                    </span>
                    <span
                      className={`absolute right-1 bottom-1 rotate-180 text-[9px] leading-none font-bold sm:text-xs ${revealedMeta.textClass}`}
                    >
                      {revealedMeta.symbol}
                    </span>
                    <div
                      className={`absolute inset-0 flex items-center justify-center text-3xl sm:text-4xl ${revealedMeta.textClass}`}
                    >
                      {revealedMeta.symbol}
                    </div>
                    <span className="absolute inset-x-0 bottom-1.5 text-center text-[6px] font-bold tracking-[0.16em] text-[#8a6a1c] uppercase sm:bottom-2.5 sm:text-[7px]">
                      Trump
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col items-center gap-0.5">
        <span
          className={`rounded-full border px-1.5 text-[9px] leading-4 font-extrabold whitespace-nowrap shadow-sm sm:text-[10px] ${pillClass}`}
        >
          {pill}
        </span>
        {showReverseBadge && (
          <span className="turn-pulse rounded-full border border-[#d4af37] bg-amber-950/90 px-1.5 text-[8px] leading-3.5 font-extrabold tracking-widest whitespace-nowrap text-[#f3e3a1] uppercase shadow-sm sm:text-[9px]">
            REVERSE
          </span>
        )}
      </div>
    </div>
  );
}
