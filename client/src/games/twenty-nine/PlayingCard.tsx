import type { Card } from '@siuuugames/shared';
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
  sm: { box: 'h-14 w-10 rounded-md', index: 'text-[10px]', pip: 'text-xl' },
  md: { box: 'h-20 w-14 rounded-lg sm:h-24 sm:w-16', index: 'text-xs sm:text-sm', pip: 'text-3xl sm:text-4xl' },
  lg: { box: 'h-24 w-16 rounded-lg sm:h-28 sm:w-20', index: 'text-sm sm:text-base', pip: 'text-4xl sm:text-5xl' },
  // Sized by the --cw / --ch CSS variables of the surrounding `.fan` container
  fan: { box: 'h-[var(--ch)] w-[var(--cw)] rounded-md sm:rounded-lg', index: 'text-[8px]', pip: 'text-lg' },
};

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
      <div className={`absolute top-1 left-1.5 flex flex-col items-center leading-none font-bold ${sizing.index} ${meta.textClass}`}>
        <span>{card.rank}</span>
        <span>{meta.symbol}</span>
      </div>
      <div className={`absolute inset-0 flex items-center justify-center ${sizing.pip} ${meta.textClass}`}>
        {meta.symbol}
      </div>
      <div className={`absolute right-1.5 bottom-1 flex rotate-180 flex-col items-center leading-none font-bold ${sizing.index} ${meta.textClass}`}>
        <span>{card.rank}</span>
        <span>{meta.symbol}</span>
      </div>
      {badge && (
        <span className="absolute -top-0 right-0 rounded-bl-md bg-[#d4af37] px-1 text-[8px] font-bold text-[#1a1405]">
          {badge}
        </span>
      )}
    </>
  );

  // NOTE: never use CSS opacity to dim a card - hand cards overlap, and opacity would let
  // the neighbouring card bleed through. A solid darkening filter keeps every card opaque.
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
