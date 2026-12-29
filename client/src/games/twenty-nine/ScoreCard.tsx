import type { TeamId } from '@siuuugames/shared';

interface ScoreCardProps {
  team: TeamId;
  score: number;
  highlight?: boolean;
}

// Pip layouts (percent x / y) matching a traditional playing card of that number.
const PIP_LAYOUTS: Record<number, Array<[number, number]>> = {
  1: [[50, 46]],
  2: [[50, 24], [50, 68]],
  3: [[50, 20], [50, 46], [50, 72]],
  4: [[30, 24], [70, 24], [30, 68], [70, 68]],
  5: [[30, 24], [70, 24], [50, 46], [30, 68], [70, 68]],
  6: [[30, 20], [70, 20], [30, 46], [70, 46], [30, 72], [70, 72]],
};

const CARD_SIZE = 'h-[62px] w-11 sm:h-[92px] sm:w-16';

/**
 * Traditional 29 "chaka" score tracker: a red card showing N red pips for +N,
 * a black card showing N black pips for -N, and a plain card back at zero.
 */
export function ScoreCard({ team, score, highlight = false }: ScoreCardProps) {
  const pips = Math.min(6, Math.abs(score));
  const positive = score > 0;
  const symbol = positive ? (team === 'A' ? '♥' : '♦') : team === 'A' ? '♠' : '♣';
  const colorClass = positive ? 'text-[#b91c1c]' : 'text-[#14181f]';
  const badgeClass = positive ? 'bg-[#b91c1c] text-white' : 'bg-[#14181f] text-white ring-1 ring-white/30';
  const ring = highlight ? 'ring-2 ring-[#d4af37]/80' : '';
  const label = score > 0 ? `+${score}` : String(score);

  return (
    <div className="flex flex-col items-center gap-1" aria-label={`Team ${team} score ${label}`}>
      <div className="relative">
        <div key={score} className="card-enter">
          {score === 0 ? (
            <div className={`card-back ${CARD_SIZE} rounded-md sm:rounded-lg ${ring}`}>
              <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-[#f3e3a1] sm:text-lg">
                0
              </span>
            </div>
          ) : (
            <div className={`card-face ${CARD_SIZE} rounded-md sm:rounded-lg ${ring}`}>
              <span className={`absolute top-0.5 left-1 text-[9px] leading-none font-extrabold sm:text-[11px] ${colorClass}`}>
                {team}
              </span>
              {PIP_LAYOUTS[pips].map(([x, y], i) => (
                <span
                  key={i}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 text-[13px] leading-none sm:text-xl ${colorClass}`}
                  style={{ left: `${x}%`, top: `${y}%` }}
                >
                  {symbol}
                </span>
              ))}
            </div>
          )}
        </div>
        {score !== 0 && (
          <span
            className={`absolute -bottom-2 left-1/2 z-10 -translate-x-1/2 rounded-full px-1.5 text-[10px] leading-4 font-extrabold shadow-md sm:text-xs ${badgeClass}`}
          >
            {label}
          </span>
        )}
      </div>
      <span className="mt-1 text-[9px] font-semibold tracking-wider text-slate-300 uppercase sm:text-[10px]">
        Team {team}
      </span>
    </div>
  );
}
