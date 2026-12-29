import type { TwentyNinePlayerView } from '@siuuugames/shared';
import { SUIT_META } from './cardUtils';

interface TrumpCardSlotProps {
  view: TwentyNinePlayerView;
}

/**
 * Physical trump card lying on the felt in a brass-rimmed slot. Face-down while hidden
 * (only the bidder gets a tiny private suit peek) and flips in 3D the moment trump is revealed.
 */
export function TrumpCardSlot({ view }: TrumpCardSlotProps) {
  const { trump, prePlay } = view;
  const singleHand = prePlay.singleHandSeat !== null;
  const hasTrump = trump.mode !== null && !singleHand;
  const sizeClass = 'h-[64px] w-11 sm:h-[96px] sm:w-16';

  const revealedMeta = trump.revealedSuit ? SUIT_META[trump.revealedSuit] : null;
  const peekMeta = trump.privateSuit ? SUIT_META[trump.privateSuit] : null;

  let caption = 'Trump';
  if (singleHand) caption = 'No trump';
  else if (revealedMeta) caption = `${revealedMeta.label} is trump`;
  else if (hasTrump && peekMeta) caption = trump.mode === 'SEVENTH_CARD' ? 'Your 7th-card trump' : 'Your trump (hidden)';
  else if (hasTrump) caption = 'Trump (hidden)';

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="rounded-xl border border-[#d4af37]/60 bg-black/25 p-1 shadow-[inset_0_2px_6px_rgba(0,0,0,0.6)]">
        {!hasTrump ? (
          <div
            className={`${sizeClass} flex items-center justify-center rounded-lg border border-dashed border-[#d4af37]/40 text-center text-[9px] leading-tight text-[#d4af37]/70`}
          >
            {singleHand ? 'No trump' : 'Trump'}
          </div>
        ) : (
          <div className={`flip-scene ${sizeClass}`}>
            <div className={`flip-inner ${trump.revealed ? 'is-flipped' : ''}`}>
              <div className="flip-face card-back rounded-lg">
                {peekMeta && (
                  <div
                    className="absolute top-1/2 left-1/2 z-10 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#f8f3e9] text-base shadow-md sm:h-7 sm:w-7"
                    title="Only you can see this"
                  >
                    <span className={peekMeta.textClass}>{peekMeta.symbol}</span>
                  </div>
                )}
              </div>
              <div className="flip-face flip-face-front card-face card-gold-frame rounded-lg">
                {revealedMeta && (
                  <>
                    <span className={`absolute top-1 left-1.5 text-[11px] leading-none font-bold ${revealedMeta.textClass}`}>
                      {revealedMeta.symbol}
                    </span>
                    <span className={`absolute right-1.5 bottom-1 rotate-180 text-[11px] leading-none font-bold ${revealedMeta.textClass}`}>
                      {revealedMeta.symbol}
                    </span>
                    <div className={`absolute inset-0 flex items-center justify-center text-4xl sm:text-5xl ${revealedMeta.textClass}`}>
                      {revealedMeta.symbol}
                    </div>
                    <span className="absolute inset-x-0 bottom-3 text-center text-[7px] font-bold tracking-[0.2em] text-[#8a6a1c] uppercase sm:bottom-4 sm:text-[8px]">
                      Trump
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      <span className="max-w-[88px] text-center text-[9px] leading-tight font-semibold tracking-wide text-[#e9d58a]/90 uppercase sm:text-[10px]">
        {caption}
      </span>
    </div>
  );
}
