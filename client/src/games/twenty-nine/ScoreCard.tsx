import type { TeamId } from '@siuuugames/shared';
import type { CSSProperties } from 'react';
import { CardBack } from './CardBack';

interface ScoreCardProps {
  label: string;
  team: TeamId;
  score: number;
  slideDirection: 'left' | 'right';
  highlight?: boolean;
}

// Traditional 2x3 pip grid for Red 6♦ (positive) and Black 6♠ (negative)
const SIX_PIPS: Array<[number, number]> = [
  [28, 22],
  [72, 22],
  [28, 50],
  [72, 50],
  [28, 78],
  [72, 78],
];

const CARD_BOX = 'h-[40px] w-[30px] sm:h-[60px] sm:w-[44px]';

/**
 * Authentic 29 two-card "Chaka" match score tracker (Red 6♦ + Black 6♠) on the table felt:
 * - At 0: Clearly recognizable fanned Red 6♦ (left ivory corner) + Black 6♠ (right ivory corner)
 *   tucked into a closed navy-and-gold cover sleeve (0 center pips exposed) with a bright gold "0" seal.
 * - At +1..+6 / -1..-6: Face-up Red 6♦ (positive) or Black 6♠ (negative) with a sliding
 *   ornate cover card revealing exact `|score|` pips cleanly.
 */
export function ScoreCard({
  label,
  team,
  score,
  slideDirection,
  highlight = false,
}: ScoreCardProps) {
  const count = Math.min(6, Math.abs(score));
  const isPositive = score > 0;
  const isZero = score === 0;
  const scoreText = score > 0 ? `+${score}` : String(score);

  const pipSymbol = isPositive ? '♦' : '♠';
  const pipColor = isPositive ? 'text-[#b91c1c]' : 'text-[#14181f]';
  const pillClass = isZero
    ? 'bg-[#0b1528] text-[#f3e3a1] border-[#d4af37]/65'
    : isPositive
      ? 'bg-[#b91c1c] text-white border-[#fca5a5]/65'
      : 'bg-[#14181f] text-slate-100 border-white/40';

  const ring = highlight ? 'ring-1 ring-[#d4af37]/85' : '';
  const dir = slideDirection === 'left' ? -1 : 1;

  // Position the sliding cover card inside the card frame so exact `count` pips peek out
  let coverStyle: CSSProperties = {
    transform: 'translate(0%, 0%)',
  };

  if (count === 1) {
    coverStyle = {
      transform: `translate(${dir * 28}%, 28%) rotate(${-dir * 38}deg) scale(1.22)`,
    };
  } else if (count === 2) {
    coverStyle = {
      transform: 'translate(0%, 36%)',
    };
  } else if (count === 3) {
    coverStyle = {
      transform: `translate(${dir * 50}%, 0%)`,
    };
  } else if (count === 4) {
    coverStyle = {
      transform: 'translate(0%, 64%)',
    };
  } else if (count === 5) {
    coverStyle = {
      transform: `translate(${dir * 50}%, 64%)`,
    };
  }

  return (
    <div
      className="flex flex-col items-center gap-0.5 select-none sm:gap-1"
      aria-label={`${label} (Team ${team}) match score ${scoreText}`}
    >
      <span className="text-[8px] font-extrabold tracking-[0.16em] text-[#f3e3a1] uppercase sm:text-[10px]">
        {label}
      </span>

      <div className="relative rounded-lg border border-[#d4af37]/50 bg-black/35 px-1.5 pt-1.5 pb-1 shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)] sm:rounded-xl sm:px-2 sm:pt-2 sm:pb-1.5">
        <div className={`relative ${CARD_BOX}`}>
          {isZero ? (
            <>
              {/* Fanned Red 6♦ pearl-ivory card peeking cleanly on upper-left */}
              <div
                className="card-face absolute inset-0 rounded-[4px] border-[#b91c1c]/55 sm:rounded-md"
                style={{ transform: 'translate(-4px, -3px) rotate(-8deg)' }}
                aria-hidden="true"
              >
                <div className="absolute top-[1.5px] left-[2.5px] flex flex-col items-center leading-none text-[#b91c1c] sm:top-[2px] sm:left-[3px]">
                  <span className="text-[6.5px] font-black sm:text-[9px]">6</span>
                  <span className="text-[6px] sm:text-[8px]">♦</span>
                </div>
              </div>

              {/* Fanned Black 6♠ pearl-ivory card peeking cleanly on upper-right */}
              <div
                className="card-face absolute inset-0 rounded-[4px] border-slate-800/55 sm:rounded-md"
                style={{ transform: 'translate(4px, -3px) rotate(8deg)' }}
                aria-hidden="true"
              >
                <div className="absolute top-[1.5px] right-[2.5px] flex flex-col items-center leading-none text-[#14181f] sm:top-[2px] sm:right-[3px]">
                  <span className="text-[6.5px] font-black sm:text-[9px]">6</span>
                  <span className="text-[6px] sm:text-[8px]">♠</span>
                </div>
              </div>

              {/* Closed ornate cover card sliding over the pip area (0 center pips exposed) */}
              <CardBack
                className={`!absolute inset-x-0 top-[9px] bottom-0 z-10 rounded-[4px] shadow-[0_-2px_6px_rgba(0,0,0,0.5)] sm:top-[13px] sm:rounded-md ${ring}`}
              >
                <div className="flex h-4 w-4 items-center justify-center rounded-full border border-[#f3e3a1]/90 bg-gradient-to-b from-[#f3e3a1] to-[#b8912c] shadow-[0_2px_6px_rgba(0,0,0,0.65)] sm:h-5 sm:w-5">
                  <span className="font-mono text-[9px] leading-none font-black text-[#1a1405] sm:text-[11px]">
                    0
                  </span>
                </div>
              </CardBack>
            </>
          ) : (
            <>
              {/* Peeking second 6-card underneath so ±1..±6 always reads as a 2-card physical stack */}
              <div
                className="card-face absolute inset-0 rounded-[4px] opacity-95 sm:rounded-md"
                style={{ transform: `translate(${dir * 3.5}px, 2px) rotate(${dir * 5}deg)` }}
                aria-hidden="true"
              />

              {/* Face-up active 6-card (Red 6♦ for +, Black 6♠ for -) */}
              <div
                className={`card-face absolute inset-0 z-10 overflow-hidden rounded-[4px] sm:rounded-md ${ring}`}
              >
                <span
                  className={`absolute top-[1.5px] left-[2.5px] text-[6.5px] leading-none font-extrabold sm:top-[2px] sm:left-[3px] sm:text-[8.5px] ${pipColor}`}
                >
                  6
                </span>
                <span
                  className={`absolute right-[2.5px] bottom-[1.5px] rotate-180 text-[6.5px] leading-none font-extrabold sm:right-[3px] sm:bottom-[2px] sm:text-[8.5px] ${pipColor}`}
                >
                  6
                </span>
                {SIX_PIPS.map(([x, y], i) => (
                  <span
                    key={i}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 text-[9.5px] leading-none sm:text-[14px] ${pipColor}`}
                    style={{ left: `${x}%`, top: `${y}%` }}
                  >
                    {pipSymbol}
                  </span>
                ))}

                {/* Sliding ornate cover card masking the remaining (6 - count) pips */}
                {count < 6 && (
                  <CardBack
                    className="!absolute inset-0 z-20 rounded-[3px] shadow-[0_3px_10px_rgba(0,0,0,0.55)] transition-transform duration-500 ease-out sm:rounded-[4px]"
                    style={coverStyle}
                  />
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <span
        className={`min-w-[22px] rounded-full border px-1.5 text-center text-[8.5px] leading-3.5 font-extrabold shadow-sm sm:text-[10px] sm:leading-4 ${pillClass}`}
      >
        {scoreText}
      </span>
    </div>
  );
}
