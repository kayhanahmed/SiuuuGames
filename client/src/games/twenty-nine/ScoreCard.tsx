import type { TeamId } from '@siuuugames/shared';

interface ScoreCardProps {
  team: TeamId;
  score: number;
  highlight?: boolean;
}

// 6 pips arranged top-to-bottom in two neat rows? Wait: for exact 1..6 exposure with an
// overlapping cover card, we render the active 6-card (Red 6♥ or Black 6♠) with exact `count`
// exposed pips above the cover card edge so zero pips are ever half-chopped or ambiguous.
const SIX_PIP_ROWS: Array<[number, number]> = [
  [30, 19],
  [70, 19],
  [30, 39],
  [70, 39],
  [30, 59],
  [70, 59],
];

const CARD_BOX = 'h-[58px] w-[42px] sm:h-[82px] sm:w-[58px]';

/**
 * Traditional 29 two-card overlapping "Chaka" score stack (Red 6♥ + Black 6♠).
 * - Score 0: closed stack showing a neat 0 medallion.
 * - Positive (+1..+6): Red 6♥ revealed with exact N exposed crimson heart pips.
 * - Negative (-1..-6): Black 6♠ revealed with exact N exposed obsidian spade pips.
 */
export function ScoreCard({ team, score, highlight = false }: ScoreCardProps) {
  const count = Math.min(6, Math.abs(score));
  const isPositive = score > 0;
  const isZero = score === 0;
  const label = score > 0 ? `+${score}` : String(score);

  const activePip = isPositive ? '♥' : '♠';
  const activeColor = isPositive ? 'text-[#b91c1c]' : 'text-[#14181f]';
  const badgeClass = isPositive
    ? 'bg-[#b91c1c] text-white border-[#fca5a5]/40'
    : 'bg-[#14181f] text-slate-100 border-white/25';

  // Snap the overlapping cover edge cleanly below the last exposed row
  const coverOffsetPct = isZero ? 0 : count <= 2 ? 32 : count <= 4 ? 52 : 72;
  const ring = highlight ? 'ring-2 ring-[#d4af37]/80' : '';

  return (
    <div
      className="flex flex-col items-center gap-0.5 select-none"
      aria-label={`Team ${team} match score ${label}`}
    >
      <div className={`relative ${CARD_BOX} overflow-visible`}>
        {isZero ? (
          <>
            {/* Back (Red 6♥) peeking subtly beneath the closed stack */}
            <div
              className="card-face absolute inset-0 translate-x-[4px] translate-y-[3px] rotate-[4deg] rounded-md border-[#b91c1c]/40 sm:rounded-lg"
              aria-hidden="true"
            >
              <span className="absolute top-0.5 right-1 text-[8px] font-bold text-[#b91c1c] sm:text-[10px]">
                6♥
              </span>
            </div>
            {/* Front closed card */}
            <div
              className={`card-back absolute inset-0 flex items-center justify-center rounded-md sm:rounded-lg ${ring}`}
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#d4af37]/70 bg-[#0b1528]/90 text-xs font-extrabold text-[#f3e3a1] sm:h-7 sm:w-7 sm:text-sm">
                0
              </span>
            </div>
          </>
        ) : (
          <>
            {/* Under-card (the opposite 6-card) slightly fanned behind when full 6 is exposed */}
            <div
              className={`card-face absolute inset-0 rounded-md transition-transform duration-500 sm:rounded-lg ${
                isPositive ? 'border-slate-700/40' : 'border-[#b91c1c]/40'
              }`}
              style={{
                transform: 'translate(5px, 4px) rotate(6deg)',
              }}
              aria-hidden="true"
            >
              <span
                className={`absolute top-0.5 right-1 text-[8px] font-extrabold sm:text-[10px] ${
                  isPositive ? 'text-[#14181f]' : 'text-[#b91c1c]'
                }`}
              >
                {isPositive ? '6♠' : '6♥'}
              </span>
            </div>

            {/* Active scoring 6-card (Red 6♥ for +, Black 6♠ for -) */}
            <div
              className={`card-face absolute inset-0 overflow-hidden rounded-md sm:rounded-lg ${ring}`}
            >
              <span
                className={`absolute top-0.5 left-1 text-[8px] leading-none font-extrabold sm:text-[10px] ${activeColor}`}
              >
                6
              </span>
              {SIX_PIP_ROWS.map(([x, y], i) => {
                const exposed = i < count;
                return (
                  <span
                    key={i}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 text-[11px] leading-none transition-all duration-300 sm:text-[15px] ${
                      exposed ? activeColor : 'opacity-0'
                    }`}
                    style={{ left: `${x}%`, top: `${y}%` }}
                  >
                    {activePip}
                  </span>
                );
              })}

              {/* Sliding cover card edge masking the un-scored portion of the 6-card */}
              {count < 6 && (
                <div
                  className="card-back absolute inset-x-0 bottom-0 rounded-t-[4px] border-t border-[#d4af37]/80 transition-all duration-500"
                  style={{ top: `${coverOffsetPct}%` }}
                  aria-hidden="true"
                />
              )}
            </div>

            {/* Crisp numeric badge underneath */}
            <span
              className={`absolute -bottom-2 left-1/2 z-10 -translate-x-1/2 rounded-full border px-1.5 text-[10px] leading-4 font-extrabold shadow-md sm:text-[11px] ${badgeClass}`}
            >
              {label}
            </span>
          </>
        )}
      </div>
      <span className="mt-1.5 text-[9px] font-semibold tracking-wider text-amber-100/80 uppercase sm:text-[10px]">
        Team {team}
      </span>
    </div>
  );
}
