import { PlayingCard } from './PlayingCard';

export type FanSide = 'top' | 'left' | 'right';

interface OpponentFanProps {
  count: number;
  side: FanSide;
}

/**
 * A fanned hand of face-down cards resting along the table rail.
 * Card size comes from the `.fan` CSS variables (--cw / --ch), roughly 2x the old mini stacks.
 */
export function OpponentFan({ count, side }: OpponentFanProps) {
  const n = Math.max(0, Math.min(8, count));
  const mid = (n - 1) / 2;
  const widthExpr = `calc(var(--cw) * (1 + var(--fan-step, 0.25) * ${Math.max(0, n - 1)}))`;
  const heightExpr = 'calc(var(--ch) * 1.12)';

  const pill = (
    <span className="absolute -bottom-1.5 left-1/2 z-20 -translate-x-1/2 rounded-full border border-[#1a1405]/40 bg-[#d4af37] px-1.5 text-[10px] leading-3.5 font-bold text-[#1a1405] shadow-md sm:-bottom-2 sm:px-2 sm:text-[11px] sm:leading-4">
      {n}
    </span>
  );

  if (n === 0) {
    return (
      <div
        className="fan flex items-center justify-center rounded-lg border border-dashed border-white/15 px-3 text-[10px] text-slate-500"
        style={{ height: heightExpr }}
      >
        no cards
      </div>
    );
  }

  const fan = (
    <div className="relative" style={{ width: widthExpr, height: heightExpr }}>
      {Array.from({ length: n }).map((_, i) => (
        <div
          key={i}
          className="absolute top-0"
          style={{
            left: `calc(var(--cw) * var(--fan-step, 0.25) * ${i})`,
            transform: `rotate(${-(i - mid) * 3}deg)`,
            transformOrigin: 'top center',
            zIndex: i,
          }}
        >
          <PlayingCard faceDown size="fan" />
        </div>
      ))}
    </div>
  );

  if (side === 'top') {
    return (
      <div className="fan relative" style={{ width: widthExpr, height: heightExpr }}>
        {fan}
        {pill}
      </div>
    );
  }

  // Left / right: rotate the whole fan so the cards extend toward the centre of the table.
  const rotation = side === 'left' ? -90 : 90;
  return (
    <div className="fan relative" style={{ width: heightExpr, height: widthExpr }}>
      <div
        className="absolute top-1/2 left-1/2"
        style={{
          width: widthExpr,
          height: heightExpr,
          transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
        }}
      >
        {fan}
      </div>
      {pill}
    </div>
  );
}
