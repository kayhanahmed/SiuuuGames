import type { TwentyNinePlayerView } from '@siuuugames/shared';
import { ArrowLeftRight, Sparkles } from 'lucide-react';
import { SUIT_META } from './cardUtils';

interface TrumpCardSlotProps {
  view: TwentyNinePlayerView;
}

/**
 * Physical trump / mode card lying on the felt inside a brass-rimmed slot.
 * - SUIT / SEVENTH_CARD: face-down while hidden (private suit peek for bidder only),
 *   smooth 3D flip (rotateY(180deg)) on reveal.
 * - REVERSE / JOKER: face-up mode card immediately upon selection.
 */
export function TrumpCardSlot({ view }: TrumpCardSlotProps) {
  const { trump, prePlay } = view;
  const singleHand = prePlay.singleHandSeat !== null;
  const isReverseMode = trump.mode === 'REVERSE' && !singleHand;
  const isJokerMode = trump.mode === 'JOKER' && !singleHand;
  const hasHiddenTrump = (trump.mode === 'SUIT' || trump.mode === 'SEVENTH_CARD') && !singleHand;
  const sizeClass = 'h-[58px] w-[42px] sm:h-[88px] sm:w-[60px]';

  const revealedMeta = trump.revealedSuit ? SUIT_META[trump.revealedSuit] : null;
  const peekMeta = trump.privateSuit ? SUIT_META[trump.privateSuit] : null;

  let caption = 'Trump';
  if (singleHand) caption = 'No trump';
  else if (isReverseMode) caption = 'Reverse · 7 high';
  else if (isJokerMode) caption = 'Joker · No trump';
  else if (revealedMeta) caption = `${revealedMeta.label} trump`;
  else if (hasHiddenTrump && peekMeta) {
    caption = trump.mode === 'SEVENTH_CARD' ? '7th card (hidden)' : 'Your trump';
  } else if (hasHiddenTrump) caption = 'Hidden trump';

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div className="rounded-xl border border-[#d4af37]/60 bg-black/30 p-1 shadow-[inset_0_2px_6px_rgba(0,0,0,0.6)]">
        {isReverseMode ? (
          <div className={`${sizeClass} card-face card-gold-frame flex flex-col items-center justify-center gap-0.5 rounded-lg bg-gradient-to-br from-[#fff8e6] to-[#f1dfaa]`}>
            <ArrowLeftRight className="h-5 w-5 text-[#8a6818] sm:h-7 sm:w-7" />
            <span className="text-[7px] font-extrabold tracking-widest text-[#5e460d] uppercase sm:text-[9px]">
              Reverse
            </span>
            <span className="text-[6px] font-bold text-[#8a6818] uppercase sm:text-[7px]">
              7 High
            </span>
          </div>
        ) : isJokerMode ? (
          <div className={`${sizeClass} card-face card-gold-frame flex flex-col items-center justify-center gap-0.5 rounded-lg bg-gradient-to-br from-[#f8f4ff] to-[#e6daf8]`}>
            <Sparkles className="h-5 w-5 text-[#5b21b6] sm:h-7 sm:w-7" />
            <span className="text-[7px] font-extrabold tracking-widest text-[#3b0764] uppercase sm:text-[9px]">
              Joker
            </span>
            <span className="text-[6px] font-bold text-[#6d28d9] uppercase sm:text-[7px]">
              No Trump
            </span>
          </div>
        ) : !hasHiddenTrump ? (
          <div
            className={`${sizeClass} flex items-center justify-center rounded-lg border border-dashed border-[#d4af37]/40 text-center text-[8px] leading-tight text-[#d4af37]/75 sm:text-[9px]`}
          >
            {singleHand ? 'Solo' : 'Trump'}
          </div>
        ) : (
          <div className={`flip-scene ${sizeClass}`}>
            <div className={`flip-inner ${trump.revealed ? 'is-flipped' : ''}`}>
              <div className="flip-face card-back rounded-lg">
                {peekMeta && (
                  <div
                    className="absolute top-1/2 left-1/2 z-10 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#f8f3e9] text-sm shadow-md sm:h-7 sm:w-7 sm:text-base"
                    title="Only you can see this"
                  >
                    <span className={peekMeta.textClass}>{peekMeta.symbol}</span>
                  </div>
                )}
              </div>
              <div className="flip-face flip-face-front card-face card-gold-frame rounded-lg">
                {revealedMeta && (
                  <>
                    <span className={`absolute top-1 left-1 text-[10px] leading-none font-bold sm:text-xs ${revealedMeta.textClass}`}>
                      {revealedMeta.symbol}
                    </span>
                    <span className={`absolute right-1 bottom-1 rotate-180 text-[10px] leading-none font-bold sm:text-xs ${revealedMeta.textClass}`}>
                      {revealedMeta.symbol}
                    </span>
                    <div className={`absolute inset-0 flex items-center justify-center text-3xl sm:text-5xl ${revealedMeta.textClass}`}>
                      {revealedMeta.symbol}
                    </div>
                    <span className="absolute inset-x-0 bottom-2 text-center text-[6px] font-bold tracking-[0.18em] text-[#8a6a1c] uppercase sm:bottom-3.5 sm:text-[7px]">
                      Trump
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      <span className="max-w-[82px] text-center text-[8px] leading-tight font-semibold tracking-wide text-[#f3e3a1]/90 uppercase sm:text-[9px]">
        {caption}
      </span>
    </div>
  );
}
