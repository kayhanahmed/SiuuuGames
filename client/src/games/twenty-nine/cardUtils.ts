import type { Card, Rank, SeatIndex, Suit } from '@siuuugames/shared';

export interface SuitMeta {
  symbol: string;
  label: string;
  textClass: string;
}

export const SUIT_META: Record<Suit, SuitMeta> = {
  spades: { symbol: '♠', label: 'Spades', textClass: 'text-[#14181f]' },
  hearts: { symbol: '♥', label: 'Hearts', textClass: 'text-[#b91c1c]' },
  diamonds: { symbol: '♦', label: 'Diamonds', textClass: 'text-[#b91c1c]' },
  clubs: { symbol: '♣', label: 'Clubs', textClass: 'text-[#14181f]' },
};

export const SUIT_DISPLAY_ORDER: Suit[] = ['spades', 'hearts', 'clubs', 'diamonds'];

export const RANK_ORDER: Rank[] = ['J', '9', 'A', '10', 'K', 'Q', '8', '7'];

export function sortHandBySuit(hand: readonly Card[]): Card[] {
  return [...hand].sort((a, b) => {
    const suitDiff = SUIT_DISPLAY_ORDER.indexOf(a.suit) - SUIT_DISPLAY_ORDER.indexOf(b.suit);
    if (suitDiff !== 0) return suitDiff;
    return RANK_ORDER.indexOf(a.rank) - RANK_ORDER.indexOf(b.rank);
  });
}

export function cardsEqual(a: Card, b: Card): boolean {
  return a.suit === b.suit && a.rank === b.rank;
}

export function isCardInList(card: Card, list: readonly Card[]): boolean {
  return list.some((entry) => cardsEqual(entry, card));
}

export type RelativePosition = 'bottom' | 'right' | 'top' | 'left';

export function getRelativePosition(seat: SeatIndex, perspectiveSeat: SeatIndex): RelativePosition {
  const offset = (seat - perspectiveSeat + 4) % 4;
  switch (offset) {
    case 0:
      return 'bottom';
    case 1:
      return 'right';
    case 2:
      return 'top';
    default:
      return 'left';
  }
}

export function seatAtPosition(position: RelativePosition, perspectiveSeat: SeatIndex): SeatIndex {
  const offsets: Record<RelativePosition, number> = { bottom: 0, right: 1, top: 2, left: 3 };
  return ((perspectiveSeat + offsets[position]) % 4) as SeatIndex;
}

export function cardLabel(card: Card): string {
  return `${card.rank}${SUIT_META[card.suit].symbol}`;
}
