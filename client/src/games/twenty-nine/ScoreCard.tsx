import type { TeamId } from '@siuuugames/shared';
import type { CSSProperties } from 'react';

interface ScoreCardProps {
  label: string;
  team: TeamId;
  score: number;
  slideDirection: 'left' | 'right';
  highlight?: boolean;
}

// Traditional 2x3 pip grid for Red 6♦ (positive) and Black 6♠ (negative)
const SIX_PIPS: Array<[number, number]> = [
  [27, 22],
  [73, 22],
  [27, 50],
  [73, 50],
  [27, 78],
  [73, 78],
];

const CARD_BOX = 'h-[58px] w-[42px] sm:h-[78px] sm:w-[54px]';

/**
 * Authentic 29 sliding two-card "Chaka" match score tracker:
 * - Underneath: face-up Red 6♦ (+1..+6) or Black 6♠ (-1..-6).
 * - On top: face-down ornate cover card that slides smoothly to expose exact N pips.
 * - At 0: cover sits completely flush over the 6-card (0 pips exposed).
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
    ? 'bg-slate-900/90 text-slate-300 border-white/15'
    : isPositive
      ? 'bg-[#b91c1c] text-white border-[#fca5a5]/45'
      : 'bg-[#14181f] text-slate-100 border-white/30';

  const ring = highlight ? 'ring-1 ring-[#d4af37]/80' : '';
  const dir = slideDirection === 'left' ? -1 : 1;

  // Slide / pivot the top face-down cover card so exact `count` pips peek out cleanly
  let coverStyle: CSSProperties = {
    transform: 'translate(0%, 0%) rotate(0deg)',
    zIndex: 2,
  };
  let coverOrigin = 'center center';

  if (count === 1) {
    // Gently pivot corner open to reveal 1 top pip
    coverOrigin = dir < 0 ? 'bottom left' : 'bottom right';
    coverStyle = {
      transform: `rotate(${dir * 24}deg) translate(${dir * 6}%, 16%)`,
      zIndex: 2,
    };
  } else if (count === 2) {
    // Slide down to expose the top 2 pips
    coverStyle = {
      transform: 'translate(0%, 34%)',
      zIndex: 2,
    };
  } else if (count === 3) {
    // Slide sideways to expose the entire outer column of 3 pips
    coverStyle = {
      transform: `translate(${dir * 46}%, 0%)`,
      zIndex: 2,
    };
  } else if (count === 4) {
    // Slide down to expose the top 4 pips
    coverStyle = {
      transform: 'translate(0%, 62%)',
      zIndex: 2,
    };
  } else if (count === 5) {
    // Slide sideways + down to expose 5 pips
    coverStyle = {
      transform: `translate(${dir * 46}%, 62%)`,
      zIndex: 2,
    };
  } else if (count === 6) {
    // All 6 pips exposed; cover card tucked visibly behind
    coverStyle = {
      transform: `translate(${dir * 16}%, 6%) rotate(${dir * 6}deg)`,
      zIndex: 0,
    };
  }

  return (
    <div
      className="flex flex-col items-center gap-0.5 select-none"
      aria-label={`${label} (Team ${team}) match score ${scoreText}`}
    >
      <span className="text-[9px] font-bold tracking-[0.14em] text-[#f3e3a1]/90 uppercase sm:text-[10px]">
        {label}
      </span>

      <div className="relative rounded-xl border border-[#d4af37]/45 bg-black/25 p-1 shadow-[inset_0_2px_6px_rgba(0,0,0,0.55)]">
        <div className={`relative ${CARD_BOX} overflow-visible`}>
          {/* Face-up 6-card underneath (Red 6♦ for +, Black 6♠ for -) */}
          <div
            className={`card-face absolute inset-0 z-[1] rounded-md sm:rounded-lg ${ring}`}
          >
            {!isZero && (
              <>
                <span
                  className={`absolute top-0.5 left-1 text-[7px] leading-none font-extrabold sm:text-[9px] ${pipColor}`}
                >
                  6
                </span>
                <span
                  className={`absolute right-1 bottom-0.5 rotate-180 text-[7px] leading-none font-extrabold sm:text-[9px] ${pipColor}`}
                >
                  6
                </span>
                {SIX_PIPS.map(([x, y], i) => (
                  <span
                    key={i}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 text-[12px] leading-none sm:text-[16px] ${pipColor}`}
                    style={{ left: `${x}%`, top: `${y}%` }}
                  >
                    {pipSymbol}
                  </span>
                ))}
              </>
            )}
          </div>

          {/* Face-down cover card sliding smoothly on top */}
          <div
            className="card-back absolute inset-0 rounded-md transition-all duration-500 ease-out sm:rounded-lg"
            style={{ ...coverStyle, transformOrigin: coverOrigin }}
            aria-hidden="true"
          >
            <div className="absolute inset-[18%] rotate-45 rounded-[2px] border border-[#d4af37]/55" />
          </div>
        </div>
      </div>

      <span
        className={`rounded-full border px-1.5 text-[9px] leading-4 font-extrabold shadow-sm sm:text-[10px] ${pillClass}`}
      >
        {scoreText}
      </span>
    </div>
  );
}
