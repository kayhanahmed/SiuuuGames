import { RANKS, SUITS, type Card, type Rank, type Suit } from '@siuuugames/shared';

export const CARD_POINTS: Record<Rank, number> = {
  J: 3,
  '9': 2,
  A: 1,
  '10': 1,
  K: 0,
  Q: 0,
  '8': 0,
  '7': 0,
};

export const RANK_STRENGTH: Record<Rank, number> = {
  J: 7,
  '9': 6,
  A: 5,
  '10': 4,
  K: 3,
  Q: 2,
  '8': 1,
  '7': 0,
};

// Reverse call: trick-winning order is flipped to 7 > 8 > Q > K > 10 > A > 9 > J.
// Card POINT values (CARD_POINTS) are unchanged.
export const REVERSE_RANK_STRENGTH: Record<Rank, number> = {
  '7': 7,
  '8': 6,
  Q: 5,
  K: 4,
  '10': 3,
  A: 2,
  '9': 1,
  J: 0,
};

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ suit, rank });
    }
  }
  return deck;
}

export function shuffleDeck(deck: readonly Card[], rng: () => number = Math.random): Card[] {
  const copy = deck.map((card) => ({ ...card }));
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const temp = copy[i];
    copy[i] = copy[j];
    copy[j] = temp;
  }
  return copy;
}

export function getCardPoints(card: Card): number {
  return CARD_POINTS[card.rank];
}

export function getHandPoints(hand: readonly Card[]): number {
  let total = 0;
  for (const card of hand) {
    total += CARD_POINTS[card.rank];
  }
  return total;
}

export function cardsEqual(a: Card, b: Card): boolean {
  return a.suit === b.suit && a.rank === b.rank;
}

export function isValidSuit(value: unknown): value is Suit {
  return typeof value === 'string' && (SUITS as readonly string[]).includes(value);
}

export function isValidRank(value: unknown): value is Rank {
  return typeof value === 'string' && (RANKS as readonly string[]).includes(value);
}

export function isValidCard(value: unknown): value is Card {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return isValidSuit(candidate.suit) && isValidRank(candidate.rank);
}

export function hasFourJacks(hand: readonly Card[]): boolean {
  let jackCount = 0;
  for (const card of hand) {
    if (card.rank === 'J') {
      jackCount += 1;
    }
  }
  return jackCount === 4;
}

export function cardKey(card: Card): string {
  return `${card.suit}:${card.rank}`;
}

export function validateDeck(deck: readonly Card[]): void {
  if (deck.length !== 32) {
    throw new Error(`Invalid 29 deck: expected 32 cards, got ${deck.length}.`);
  }
  const seen = new Set<string>();
  for (const card of deck) {
    if (!isValidCard(card)) {
      throw new Error(`Invalid card in 29 deck: ${JSON.stringify(card)}.`);
    }
    const key = cardKey(card);
    if (seen.has(key)) {
      throw new Error(`Duplicate card in 29 deck: ${key}.`);
    }
    seen.add(key);
  }
}
