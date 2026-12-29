import type { TwentyNinePlayerView } from '@siuuugames/shared';
import { Sparkles } from 'lucide-react';
import { CardBack } from './CardBack';
import { SUIT_META } from './cardUtils';

interface TrumpCardSlotProps {
  view: TwentyNinePlayerView;
}

/**
 * Center physical Trump / Mode card between "We" and "They" directly on the table felt.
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
  const sizeClass = 'h-[36px] w-[27px] sm:h-[60px] sm:w-[44px]';

  const revealedMeta = trump.revealedSuit ? SUIT_META[trump.revealedSuit] : null;

  let pill = 'Set';
  let pillClass = 'bg-slate-950/90 text-[#d4af37]/80 border-[#d4af37]/35';

  if (singleHand) {
    pill = 'Solo';
    pillClass = 'bg-violet-950/90 text-violet-200 border-violet-400/45';
  } else if (isJokerMode) {
    pill = 'Joker';
    pillClass = 'bg-violet-950/90 text-violet-200 border-violet-400/55';
  } else if (revealedMeta) {
    pill = `${revealedMeta.symbol} ${revealedMeta.label}`;
    pillClass = 'bg-[#f8f3e9] text-[#14181f] border-[#d4af37]';
  } else if (hasFlipCard) {
    pill = 'Hidden';
    pillClass = 'bg-[#1a1405] text-[#f3e3a1] border-[#d4af37]/75';
  }

  return (
    <div className="flex flex-col items-center gap-0.5 select-none sm:gap-1">
      <span className="text-[8px] font-extrabold tracking-[0.16em] text-[#f3e3a1] uppercase sm:text-[10px]">
        Trump
      </span>

      <div className="rounded-lg border border-[#d4af37]/70 bg-black/35 px-1 pt-1 pb-0.5 shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)] sm:rounded-xl sm:px-2 sm:pt-2 sm:pb-1.5">
        {isJokerMode ? (
          <div
            className={`${sizeClass} card-face card-gold-frame flex flex-col items-center justify-center gap-0.5 rounded-[4px] bg-gradient-to-br from-[#f8f4ff] to-[#e6daf8] sm:rounded-md`}
          >
            <Sparkles className="h-4 w-4 text-[#5b21b6] sm:h-6 sm:w-6" />
            <span className="text-[6.5px] font-extrabold tracking-widest text-[#3b0764] uppercase sm:text-[8px]">
              Joker
            </span>
          </div>
        ) : !hasFlipCard ? (
          <div
            className={`${sizeClass} relative flex flex-col items-center justify-center rounded-[4px] border border-dashed border-[#d4af37]/55 bg-[#08221d]/80 text-center sm:rounded-md`}
          >
            <span className="text-[9px] leading-none tracking-widest text-[#d4af37]/65 sm:text-xs">
              ♠♥
            </span>
            <span className="mt-0.5 text-[9px] leading-none tracking-widest text-[#d4af37]/65 sm:text-xs">
              ♦♣
            </span>
          </div>
        ) : (
          <div className={`flip-scene ${sizeClass}`}>
            <div className={`flip-inner ${trump.revealed ? 'is-flipped' : ''}`}>
              {/* Completely face-down for ALL players with a static gold seal (no private suit or Reverse leak) */}
              <CardBack
                showSheen
                className="flip-face rounded-[4px] ring-1 ring-[#d4af37]/80 sm:rounded-md"
              >
                <div className="flex h-4 w-4 items-center justify-center rounded-full border border-[#f3e3a1]/85 bg-[#1b0a18]/90 shadow-[0_2px_6px_rgba(0,0,0,0.75)] sm:h-5 sm:w-5">
                  <span className="font-serif text-[9px] leading-none font-black text-[#f3e3a1] sm:text-xs">
                    ?
                  </span>
                </div>
              </CardBack>

              {/* Face-up on reveal: the revealed trump suit */}
              <div className="flip-face flip-face-front card-face card-gold-frame rounded-[4px] sm:rounded-md">
                {revealedMeta && (
                  <>
                    <span
                      className={`absolute top-0.5 left-1 text-[8px] leading-none font-bold sm:top-1 sm:text-xs ${revealedMeta.textClass}`}
                    >
                      {revealedMeta.symbol}
                    </span>
                    <span
                      className={`absolute right-1 bottom-0.5 rotate-180 text-[8px] leading-none font-bold sm:bottom-1 sm:text-xs ${revealedMeta.textClass}`}
                    >
                      {revealedMeta.symbol}
                    </span>
                    <div
                      className={`absolute inset-0 flex items-center justify-center text-2xl sm:text-4xl ${revealedMeta.textClass}`}
                    >
                      {revealedMeta.symbol}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-row items-center gap-1 sm:flex-col sm:gap-0.5">
        <span
          className={`rounded-full border px-1.5 text-[8.5px] leading-3.5 font-extrabold whitespace-nowrap shadow-sm sm:text-[10px] sm:leading-4 ${pillClass}`}
        >
          {pill}
        </span>
        {showReverseBadge && (
          <span className="turn-pulse rounded-full border border-[#d4af37] bg-amber-950/95 px-1.5 text-[7.5px] leading-3.5 font-extrabold tracking-widest whitespace-nowrap text-[#f3e3a1] uppercase shadow-sm sm:text-[9px]">
            REVERSE
          </span>
        )}
      </div>
    </div>
  );
}
