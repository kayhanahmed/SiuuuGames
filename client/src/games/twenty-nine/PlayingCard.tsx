import type { Card, Rank, Suit } from '@siuuugames/shared';
import type { CSSProperties } from 'react';
import { CardBack } from './CardBack';
import { SUIT_META } from './cardUtils';

export type CardSize = 'xs' | 'sm' | 'md' | 'lg' | 'fan';

interface PlayingCardProps {
  card?: Card;
  faceDown?: boolean;
  size?: CardSize;
  playable?: boolean;
  dimmed?: boolean;
  highlight?: boolean;
  badge?: string;
  animateEnter?: boolean;
  onClick?: () => void;
  style?: CSSProperties;
  className?: string;
}

const SIZE_CLASSES: Record<CardSize, { box: string; index: string; pip: string }> = {
  xs: { box: 'h-10 w-7 rounded-[5px]', index: 'text-[8px]', pip: 'text-sm' },
  sm: { box: 'h-13 w-9 rounded-md', index: 'text-[8.5px]', pip: 'text-base' },
  md: { box: 'h-[100px] w-[70px] rounded-xl sm:h-[108px] sm:w-[74px] sm:rounded-xl', index: 'text-[12px] sm:text-[13px]', pip: 'text-3xl sm:text-3xl' },
  lg: { box: 'h-[104px] w-[70px] rounded-xl sm:h-[124px] sm:w-[86px] sm:rounded-xl', index: 'text-[12px] sm:text-[15px]', pip: 'text-3xl sm:text-4xl' },
  // Sized by the --cw / --ch CSS variables of the surrounding `.fan` container
  fan: { box: 'h-[var(--ch)] w-[var(--cw)] rounded-[6px] sm:rounded-lg', index: 'text-[8px]', pip: 'text-lg' },
};

const SUIT_HEX: Record<Suit, string> = {
  spades: '#14181f',
  clubs: '#14181f',
  hearts: '#b91c1c',
  diamonds: '#b91c1c',
};

// Traditional SVG suit paths centered at (0,0), roughly 24x24 units
function SuitGlyph({
  suit,
  x,
  y,
  scale = 1,
  flip = false,
  fill,
}: {
  suit: Suit;
  x: number;
  y: number;
  scale?: number;
  flip?: boolean;
  fill: string;
}) {
  const sy = flip ? -scale : scale;
  let path: string;
  switch (suit) {
    case 'hearts':
      path =
        'M0 10 C-10 3 -12 -5 -6 -9 C-3 -11 0 -8 0 -5 C0 -8 3 -11 6 -9 C12 -5 10 3 0 10 Z';
      break;
    case 'diamonds':
      path = 'M0 -11 L9 0 L0 11 L-9 0 Z';
      break;
    case 'spades':
      path =
        'M0 -11 C-4 -5 -11 -1 -11 4 C-11 7.5 -7.5 9 -4 6.8 C-2.5 5.8 -1.5 4.8 -1.2 4.2 L-3.6 10.5 L3.6 10.5 L1.2 4.2 C1.5 4.8 2.5 5.8 4 6.8 C7.5 9 11 7.5 11 4 C11 -1 4 -5 0 -11 Z';
      break;
    case 'clubs':
      path =
        'M0 -10.5 C3.5 -10.5 6 -7.8 6 -4.5 C6 -2.6 5 -1.1 3.8 -0.2 C4.6 -0.7 5.5 -1 6.5 -1 C9.5 -1 11.5 1.3 11.5 4 C11.5 6.8 9.2 8.8 6.5 8.8 C4.3 8.8 2.4 7.4 1.5 5.6 L3.6 11 L-3.6 11 L-1.5 5.6 C-2.4 7.4 -4.3 8.8 -6.5 8.8 C-9.2 8.8 -11.5 6.8 -11.5 4 C-11.5 1.3 -9.5 -1 -6.5 -1 C-5.5 -1 -4.6 -0.7 -3.8 -0.2 C-5 -1.1 -6 -2.6 -6 -4.5 C-6 -7.8 -3.5 -10.5 0 -10.5 Z';
      break;
  }
  return <path d={path} fill={fill} transform={`translate(${x} ${y}) scale(${scale} ${sy})`} />;
}

// Clean, symmetric, inset pip coordinates inside the safe center zone (never collides with corner indices)
const PIP_LAYOUTS: Record<'7' | '8' | '9' | '10', Array<[number, number, boolean]>> = {
  '7': [
    [36, 36, false],
    [64, 36, false],
    [50, 53, false],
    [36, 70, false],
    [64, 70, false],
    [36, 104, true],
    [64, 104, true],
  ],
  '8': [
    [36, 35, false],
    [64, 35, false],
    [50, 52, false],
    [36, 70, false],
    [64, 70, false],
    [50, 88, true],
    [36, 105, true],
    [64, 105, true],
  ],
  '9': [
    [36, 34, false],
    [64, 34, false],
    [36, 56, false],
    [64, 56, false],
    [50, 70, false],
    [36, 84, true],
    [64, 84, true],
    [36, 106, true],
    [64, 106, true],
  ],
  '10': [
    [36, 34, false],
    [64, 34, false],
    [50, 46, false],
    [36, 59, false],
    [64, 59, false],
    [36, 81, true],
    [64, 81, true],
    [50, 94, true],
    [36, 106, true],
    [64, 106, true],
  ],
};

function CourtArtwork({ rank, suit, color }: { rank: 'J' | 'Q' | 'K'; suit: Suit; color: string }) {
  const gold = '#c89e2e';
  const darkGold = '#8a6818';
  return (
    <g>
      {/* Symmetric double-lined royal inner frame inset cleanly away from corner indices */}
      <rect
        x="21"
        y="24"
        width="58"
        height="92"
        rx="5"
        fill="rgba(212, 175, 55, 0.08)"
        stroke={gold}
        strokeWidth="1.4"
      />
      <rect
        x="24.5"
        y="27.5"
        width="51"
        height="85"
        rx="3"
        fill="none"
        stroke="rgba(138, 104, 24, 0.4)"
        strokeWidth="0.8"
      />
      {/* Symmetric top & bottom center diamond accents */}
      <path d="M50 25 L53 28 L50 31 L47 28 Z" fill={gold} />
      <path d="M50 109 L53 112 L50 115 L47 112 Z" fill={gold} />
      {/* Subtle horizontal center line */}
      <line x1="25" y1="70" x2="75" y2="70" stroke="rgba(212,175,55,0.32)" strokeWidth="0.8" />

      {rank === 'J' && (
        <g transform="translate(50 70)">
          {/* Symmetric twin crossed spears behind heraldic shield */}
          <line x1="-16" y1="20" x2="16" y2="-20" stroke={darkGold} strokeWidth="2" strokeLinecap="round" />
          <line x1="16" y1="20" x2="-16" y2="-20" stroke={darkGold} strokeWidth="2" strokeLinecap="round" />
          <path d="M12 -22 L19 -22 L17 -14 Z" fill={gold} stroke={darkGold} strokeWidth="0.7" />
          <path d="M-12 -22 L-19 -22 L-17 -14 Z" fill={gold} stroke={darkGold} strokeWidth="0.7" />
          {/* Centered symmetric heraldic shield */}
          <path
            d="M0 -18 L15 -12 L15 2 C15 12 7 18 0 21 C-7 18 -15 12 -15 2 L-15 -12 Z"
            fill="#faf4e6"
            stroke={color}
            strokeWidth="2"
          />
          <path
            d="M0 -13 L10.5 -8.5 L10.5 1.5 C10.5 8.5 5 13.5 0 16 C-5 13.5 -10.5 8.5 -10.5 1.5 L-10.5 -8.5 Z"
            fill="none"
            stroke={gold}
            strokeWidth="1.1"
          />
          <SuitGlyph suit={suit} x={0} y={1.5} scale={0.74} fill={color} />
        </g>
      )}

      {rank === 'Q' && (
        <g transform="translate(50 70)">
          {/* Symmetric halo medallion */}
          <circle cx="0" cy="0" r="22" fill="rgba(212,175,55,0.1)" stroke={gold} strokeWidth="1" />
          {/* Symmetric royal tiara */}
          <path
            d="M-15 -2 L-17 -14 L-8 -8 L0 -20 L8 -8 L17 -14 L15 -2 Z"
            fill={gold}
            stroke={darkGold}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <circle cx="-17" cy="-15.5" r="1.9" fill={color} />
          <circle cx="0" cy="-21.5" r="2.2" fill={color} />
          <circle cx="17" cy="-15.5" r="1.9" fill={color} />
          <rect x="-16" y="-2" width="32" height="4" rx="1.5" fill={color} />
          {/* Symmetric suit medallion below crown */}
          <circle cx="0" cy="14" r="10.5" fill="#faf4e6" stroke={gold} strokeWidth="1.3" />
          <SuitGlyph suit={suit} x={0} y={14} scale={0.58} fill={color} />
        </g>
      )}

      {rank === 'K' && (
        <g transform="translate(50 70)">
          {/* Symmetric crossed scepters */}
          <line x1="-17" y1="21" x2="17" y2="-19" stroke={darkGold} strokeWidth="2" strokeLinecap="round" />
          <line x1="17" y1="21" x2="-17" y2="-19" stroke={darkGold} strokeWidth="2" strokeLinecap="round" />
          <circle cx="-17" cy="-19" r="2.4" fill={gold} stroke={darkGold} strokeWidth="0.8" />
          <circle cx="17" cy="-19" r="2.4" fill={gold} stroke={darkGold} strokeWidth="0.8" />
          {/* Symmetric sovereign crown */}
          <path
            d="M-16 0 L-18 -13 L-9 -7 L0 -19 L9 -7 L18 -13 L16 0 Z"
            fill={gold}
            stroke={darkGold}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path d="M0 -25.5 L0 -19 M-3 -22.5 L3 -22.5" stroke={color} strokeWidth="2" strokeLinecap="round" />
          <rect x="-17" y="0" width="34" height="4.5" rx="1.5" fill={color} />
          <circle cx="-9" cy="2.25" r="1.2" fill="#f3e3a1" />
          <circle cx="0" cy="2.25" r="1.2" fill="#f3e3a1" />
          <circle cx="9" cy="2.25" r="1.2" fill="#f3e3a1" />
          <SuitGlyph suit={suit} x={0} y={16.5} scale={0.62} fill={color} />
        </g>
      )}
    </g>
  );
}

function CardFaceArtwork({ rank, suit }: { rank: Rank; suit: Suit }) {
  const color = SUIT_HEX[suit];

  if (rank === 'A') {
    return (
      <svg viewBox="0 0 100 140" className="h-full w-full" aria-hidden="true">
        <rect
          x="21"
          y="24"
          width="58"
          height="92"
          rx="5"
          fill="none"
          stroke="rgba(200, 158, 46, 0.35)"
          strokeWidth="1"
        />
        <circle cx="50" cy="70" r="25" fill="rgba(212,175,55,0.10)" stroke="#c89e2e" strokeWidth="1.5" />
        <circle cx="50" cy="70" r="20.5" fill="none" stroke="#c89e2e" strokeWidth="0.75" strokeDasharray="2.5 2.5" />
        <SuitGlyph suit={suit} x={50} y={70} scale={1.65} fill={color} />
        <path d="M50 32 L53 35 L50 38 L47 35 Z" fill="#c89e2e" />
        <path d="M50 102 L53 105 L50 108 L47 105 Z" fill="#c89e2e" />
      </svg>
    );
  }

  if (rank === 'J' || rank === 'Q' || rank === 'K') {
    return (
      <svg viewBox="0 0 100 140" className="h-full w-full" aria-hidden="true">
        <CourtArtwork rank={rank} suit={suit} color={color} />
      </svg>
    );
  }

  const layout = PIP_LAYOUTS[rank];
  return (
    <svg viewBox="0 0 100 140" className="h-full w-full" aria-hidden="true">
      <rect
        x="21"
        y="24"
        width="58"
        height="92"
        rx="5"
        fill="none"
        stroke="rgba(200, 158, 46, 0.22)"
        strokeWidth="0.9"
      />
      {layout.map(([x, y, flip], idx) => (
        <SuitGlyph key={idx} suit={suit} x={x} y={y} scale={0.68} flip={flip} fill={color} />
      ))}
    </svg>
  );
}

export function PlayingCard({
  card,
  faceDown = false,
  size = 'md',
  playable = false,
  dimmed = false,
  highlight = false,
  badge,
  animateEnter = false,
  onClick,
  style,
  className = '',
}: PlayingCardProps) {
  const sizing = SIZE_CLASSES[size];
  const enter = animateEnter ? 'card-enter' : '';

  if (faceDown || !card) {
    return (
      <CardBack
        style={style}
        className={`${sizing.box} shrink-0 ${enter} ${className}`}
      />
    );
  }

  const meta = SUIT_META[card.suit];
  const goldFrame = playable || highlight || card.rank === 'J' || card.rank === '9';

  const body = (
    <>
      {size === 'xs' ? (
        <div className={`absolute inset-0 flex items-center justify-center ${sizing.pip} ${meta.textClass}`}>
          {meta.symbol}
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-0 p-[1px]">
          <CardFaceArtwork rank={card.rank} suit={card.suit} />
        </div>
      )}
      <div
        className={`absolute top-[4px] left-[4.5px] flex flex-col items-center leading-none font-extrabold tracking-tighter ${sizing.index} ${meta.textClass}`}
      >
        <span>{card.rank}</span>
        <span className="-mt-[1px] text-[0.82em]">{meta.symbol}</span>
      </div>
      <div
        className={`absolute right-[4.5px] bottom-[4px] flex rotate-180 flex-col items-center leading-none font-extrabold tracking-tighter ${sizing.index} ${meta.textClass}`}
      >
        <span>{card.rank}</span>
        <span className="-mt-[1px] text-[0.82em]">{meta.symbol}</span>
      </div>
      {badge && (
        <span className="absolute top-0 right-0 rounded-bl-md bg-[#d4af37] px-1 text-[8px] font-bold text-[#1a1405]">
          {badge}
        </span>
      )}
    </>
  );

  // NOTE: never use CSS opacity to dim a card - hand cards overlap, and opacity would let
  // the neighbouring card bleed through. A solid darkening filter keeps every card 100% opaque.
  const classes = [
    'card-face card-sheen shrink-0 select-none transition-all duration-200',
    sizing.box,
    goldFrame ? 'card-gold-frame' : '',
    playable ? 'card-playable -translate-y-2 hover:-translate-y-4' : '',
    dimmed ? 'brightness-[0.55] saturate-[0.75]' : '',
    enter,
    className,
  ].join(' ');

  if (playable && onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        style={style}
        className={`${classes} focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]`}
        aria-label={`Play ${card.rank} of ${card.suit}`}
      >
        {body}
      </button>
    );
  }

  return (
    <div style={style} className={classes}>
      {body}
    </div>
  );
}
