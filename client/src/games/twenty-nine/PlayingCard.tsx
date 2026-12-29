import type { Card, Rank, Suit } from '@siuuugames/shared';
import type { CSSProperties } from 'react';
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
  sm: { box: 'h-14 w-10 rounded-md', index: 'text-[9px]', pip: 'text-lg' },
  md: { box: 'h-20 w-14 rounded-lg sm:h-24 sm:w-16', index: 'text-[11px] sm:text-xs', pip: 'text-3xl' },
  lg: { box: 'h-24 w-16 rounded-lg sm:h-28 sm:w-20', index: 'text-xs sm:text-sm', pip: 'text-4xl' },
  // Sized by the --cw / --ch CSS variables of the surrounding `.fan` container
  fan: { box: 'h-[var(--ch)] w-[var(--cw)] rounded-md sm:rounded-lg', index: 'text-[8px]', pip: 'text-lg' },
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

// Traditional mirrored multi-pip coordinates in a 100x140 card viewBox
const PIP_LAYOUTS: Record<'7' | '8' | '9' | '10', Array<[number, number, boolean]>> = {
  '7': [
    [33, 30, false],
    [67, 30, false],
    [50, 49, false],
    [33, 70, false],
    [67, 70, false],
    [33, 110, true],
    [67, 110, true],
  ],
  '8': [
    [33, 28, false],
    [67, 28, false],
    [50, 49, false],
    [33, 70, false],
    [67, 70, false],
    [50, 91, true],
    [33, 112, true],
    [67, 112, true],
  ],
  '9': [
    [33, 26, false],
    [67, 26, false],
    [33, 55, false],
    [67, 55, false],
    [50, 70, false],
    [33, 85, true],
    [67, 85, true],
    [33, 114, true],
    [67, 114, true],
  ],
  '10': [
    [33, 26, false],
    [67, 26, false],
    [50, 43, false],
    [33, 57, false],
    [67, 57, false],
    [33, 83, true],
    [67, 83, true],
    [50, 97, true],
    [33, 114, true],
    [67, 114, true],
  ],
};

function CourtArtwork({ rank, suit, color }: { rank: 'J' | 'Q' | 'K'; suit: Suit; color: string }) {
  const gold = '#c89e2e';
  const darkGold = '#8a6818';
  return (
    <g>
      {/* Ornate gold-trimmed inner court frame */}
      <rect
        x="19"
        y="20"
        width="62"
        height="100"
        rx="4"
        fill="rgba(212, 175, 55, 0.08)"
        stroke={gold}
        strokeWidth="1.6"
      />
      <rect
        x="22.5"
        y="23.5"
        width="55"
        height="93"
        rx="2.5"
        fill="none"
        stroke="rgba(138, 104, 24, 0.45)"
        strokeWidth="0.9"
      />
      {/* Corner suit pips inside the frame */}
      <SuitGlyph suit={suit} x={30} y={32} scale={0.46} fill={color} />
      <SuitGlyph suit={suit} x={70} y={108} scale={0.46} flip fill={color} />
      {/* Subtle diagonal sash */}
      <line x1="22" y1="70" x2="78" y2="70" stroke="rgba(212,175,55,0.45)" strokeWidth="0.9" />

      {rank === 'J' && (
        <g transform="translate(50 70)">
          {/* Crossed halberd behind shield */}
          <line x1="-18" y1="22" x2="18" y2="-22" stroke={darkGold} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M12 -24 L22 -24 L19 -13 C16 -14 14 -16 12 -24 Z" fill={gold} stroke={darkGold} strokeWidth="0.8" />
          {/* Heraldic shield */}
          <path
            d="M0 -18 L15 -12 L15 2 C15 12 7 19 0 22 C-7 19 -15 12 -15 2 L-15 -12 Z"
            fill="#faf4e6"
            stroke={color}
            strokeWidth="2.2"
          />
          <path
            d="M0 -13 L10.5 -9 L10.5 1.5 C10.5 9 5 14 0 16.5 C-5 14 -10.5 9 -10.5 1.5 L-10.5 -9 Z"
            fill="none"
            stroke={gold}
            strokeWidth="1.2"
          />
          <SuitGlyph suit={suit} x={0} y={2} scale={0.7} fill={color} />
        </g>
      )}

      {rank === 'Q' && (
        <g transform="translate(50 70)">
          {/* Subtle halo */}
          <circle cx="0" cy="-2" r="22" fill="rgba(212,175,55,0.12)" stroke={gold} strokeWidth="1" />
          {/* Royal tiara / crown */}
          <path
            d="M-16 6 L-18 -8 L-9 -1 L0 -15 L9 -1 L18 -8 L16 6 Z"
            fill={gold}
            stroke={darkGold}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <circle cx="-18" cy="-9" r="2" fill={color} />
          <circle cx="0" cy="-16.5" r="2.5" fill={color} />
          <circle cx="18" cy="-9" r="2" fill={color} />
          <rect x="-17" y="6" width="34" height="4.5" rx="1.5" fill={color} />
          {/* Rose medallion below crown */}
          <circle cx="0" cy="20" r="8.5" fill="#faf4e6" stroke={gold} strokeWidth="1.4" />
          <SuitGlyph suit={suit} x={0} y={20} scale={0.44} fill={color} />
        </g>
      )}

      {rank === 'K' && (
        <g transform="translate(50 70)">
          {/* Crossed scepters */}
          <line x1="-18" y1="22" x2="18" y2="-20" stroke={darkGold} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="18" y1="22" x2="-18" y2="-20" stroke={darkGold} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="-18" cy="-20" r="2.6" fill={gold} stroke={darkGold} strokeWidth="0.9" />
          <circle cx="18" cy="-20" r="2.6" fill={gold} stroke={darkGold} strokeWidth="0.9" />
          {/* Sovereign crown */}
          <path
            d="M-18 8 L-20 -7 L-10 -1 L0 -16 L10 -1 L20 -7 L18 8 Z"
            fill={gold}
            stroke={darkGold}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path d="M0 -24 L0 -16 M-3.5 -20.5 L3.5 -20.5" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
          <rect x="-19" y="8" width="38" height="5" rx="1.5" fill={color} />
          {/* Royal jewel dots */}
          <circle cx="-10" cy="10.5" r="1.4" fill="#f3e3a1" />
          <circle cx="0" cy="10.5" r="1.4" fill="#f3e3a1" />
          <circle cx="10" cy="10.5" r="1.4" fill="#f3e3a1" />
          <SuitGlyph suit={suit} x={0} y={22} scale={0.5} fill={color} />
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
        <circle cx="50" cy="70" r="31" fill="rgba(212,175,55,0.10)" stroke="#c89e2e" strokeWidth="1.6" />
        <circle cx="50" cy="70" r="26" fill="none" stroke="#c89e2e" strokeWidth="0.8" strokeDasharray="2.5 2.5" />
        <SuitGlyph suit={suit} x={50} y={70} scale={1.9} fill={color} />
        <SuitGlyph suit={suit} x={50} y={32} scale={0.34} fill="#c89e2e" />
        <SuitGlyph suit={suit} x={50} y={108} scale={0.34} flip fill="#c89e2e" />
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
      {layout.map(([x, y, flip], idx) => (
        <SuitGlyph key={idx} suit={suit} x={x} y={y} scale={0.82} flip={flip} fill={color} />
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
      <div
        style={style}
        className={`card-back ${sizing.box} shrink-0 ${enter} ${className}`}
        aria-hidden="true"
      >
        <div className="absolute inset-[18%] rotate-45 rounded-[3px] border border-[#d4af37]/60" />
        <div className="absolute inset-[32%] rotate-45 rounded-[2px] border border-[#d4af37]/35" />
      </div>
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
        className={`absolute top-[3px] left-[4px] flex flex-col items-center leading-none font-extrabold ${sizing.index} ${meta.textClass}`}
      >
        <span>{card.rank}</span>
        <span className="-mt-[1px] text-[0.82em]">{meta.symbol}</span>
      </div>
      <div
        className={`absolute right-[4px] bottom-[3px] flex rotate-180 flex-col items-center leading-none font-extrabold ${sizing.index} ${meta.textClass}`}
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
