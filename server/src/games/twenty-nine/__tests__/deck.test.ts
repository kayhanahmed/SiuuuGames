import { RANKS, SUITS, type Card, type Rank, type Suit, type TrickPlay } from '@siuuugames/shared';
import { describe, expect, it } from 'vitest';
import {
  CARD_POINTS,
  RANK_STRENGTH,
  REVERSE_RANK_STRENGTH,
  cardKey,
  createDeck,
  getCardPoints,
  getHandPoints,
  hasFourJacks,
  shuffleDeck,
  validateDeck,
} from '../deck.js';
import {
  computePairAdjustedTarget,
  determineTrickWinner,
  getLegalCards,
} from '../rules.js';

function c(rank: Rank, suit: Suit): Card {
  return { rank, suit };
}

function play(seat: 0 | 1 | 2 | 3, card: Card): TrickPlay {
  return { seat, playerId: `p${seat}`, card };
}

describe('29 deck & card helpers', () => {
  it('creates a unique 32-card deck totaling 28 card points', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(32);
    expect(() => validateDeck(deck)).not.toThrow();

    const keys = new Set(deck.map(cardKey));
    expect(keys.size).toBe(32);
    expect(getHandPoints(deck)).toBe(28);
  });

  it('matches exact point values and rank ordering from SPEC.md', () => {
    expect(CARD_POINTS).toEqual({
      J: 3,
      '9': 2,
      A: 1,
      '10': 1,
      K: 0,
      Q: 0,
      '8': 0,
      '7': 0,
    });
    expect(getCardPoints(c('J', 'spades'))).toBe(3);
    expect(getCardPoints(c('9', 'hearts'))).toBe(2);
    expect(getCardPoints(c('A', 'clubs'))).toBe(1);
    expect(getCardPoints(c('10', 'diamonds'))).toBe(1);
    expect(getCardPoints(c('K', 'spades'))).toBe(0);

    const orderedRanks: Rank[] = ['J', '9', 'A', '10', 'K', 'Q', '8', '7'];
    expect([...RANKS]).toEqual(orderedRanks);
    for (let i = 0; i < orderedRanks.length - 1; i += 1) {
      expect(RANK_STRENGTH[orderedRanks[i]]).toBeGreaterThan(RANK_STRENGTH[orderedRanks[i + 1]]);
    }
    expect(SUITS).toEqual(['spades', 'hearts', 'diamonds', 'clubs']);
  });

  it('shuffles without mutating or losing cards', () => {
    const original = createDeck();
    let seed = 0.42;
    const rng = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    const shuffled = shuffleDeck(original, rng);
    expect(shuffled).toHaveLength(32);
    expect(() => validateDeck(shuffled)).not.toThrow();
    expect(shuffled.map(cardKey)).not.toEqual(original.map(cardKey));
    expect(original[0]).toEqual(c('J', 'spades'));
  });

  it('detects all 4 Jacks in a hand', () => {
    expect(
      hasFourJacks([
        c('J', 'spades'),
        c('J', 'hearts'),
        c('J', 'diamonds'),
        c('J', 'clubs'),
        c('7', 'spades'),
      ]),
    ).toBe(true);
    expect(
      hasFourJacks([
        c('J', 'spades'),
        c('J', 'hearts'),
        c('J', 'diamonds'),
        c('9', 'clubs'),
      ]),
    ).toBe(false);
  });

  it('rejects invalid or duplicate decks', () => {
    const deck = createDeck();
    expect(() => validateDeck(deck.slice(0, 31))).toThrow(/32 cards/);
    const dup = [...deck];
    dup[31] = { ...dup[0] };
    expect(() => validateDeck(dup)).toThrow(/Duplicate/);
  });
});

describe('29 rules helpers', () => {
  it('determines trick winner with and without active trump', () => {
    // No trump: highest led suit wins, off-suit J loses
    const noTrumpPlays = [
      play(0, c('10', 'hearts')),
      play(1, c('J', 'spades')),
      play(2, c('9', 'hearts')),
      play(3, c('A', 'hearts')),
    ];
    expect(determineTrickWinner(noTrumpPlays, null).seat).toBe(2);

    // Active trump: lowest trump beats highest led suit
    expect(determineTrickWinner(noTrumpPlays, 'spades').seat).toBe(1);

    // Multiple trumps: highest trump rank wins
    const multiTrumpPlays = [
      play(0, c('J', 'hearts')),
      play(1, c('7', 'clubs')),
      play(2, c('9', 'clubs')),
      play(3, c('A', 'clubs')),
    ];
    expect(determineTrickWinner(multiTrumpPlays, 'clubs').seat).toBe(2);
  });

  it('enforces follow-suit and forced-trump legal card filtering', () => {
    const hand = [c('K', 'hearts'), c('7', 'spades'), c('9', 'clubs')];
    expect(getLegalCards(hand, 'hearts', false, 'clubs')).toEqual([c('K', 'hearts')]);
    expect(getLegalCards(hand, 'diamonds', true, 'clubs')).toEqual([c('9', 'clubs')]);
    expect(getLegalCards(hand, 'diamonds', true, 'spades')).toEqual([c('7', 'spades')]);
    expect(getLegalCards(hand, 'diamonds', true, 'diamonds')).toEqual(hand);
  });

  it('flips the rank order under Reverse (7 > 8 > Q > K > 10 > A > 9 > J)', () => {
    const reverseOrder: Rank[] = ['7', '8', 'Q', 'K', '10', 'A', '9', 'J'];
    for (let i = 0; i < reverseOrder.length - 1; i += 1) {
      expect(REVERSE_RANK_STRENGTH[reverseOrder[i]]).toBeGreaterThan(
        REVERSE_RANK_STRENGTH[reverseOrder[i + 1]],
      );
    }
    // Point values are untouched by Reverse
    expect(CARD_POINTS.J).toBe(3);
    expect(CARD_POINTS['7']).toBe(0);
  });

  it('Reverse: 7 beats J in the led suit and in the trump suit', () => {
    const ledSuitPlays = [
      play(0, c('J', 'diamonds')),
      play(1, c('7', 'diamonds')),
      play(2, c('K', 'diamonds')),
      play(3, c('9', 'diamonds')),
    ];
    expect(determineTrickWinner(ledSuitPlays, null).seat).toBe(0); // J normally
    expect(determineTrickWinner(ledSuitPlays, null, true).seat).toBe(1); // 7 reversed

    const trumpPlays = [
      play(0, c('K', 'diamonds')),
      play(1, c('J', 'hearts')),
      play(2, c('7', 'hearts')),
      play(3, c('9', 'diamonds')),
    ];
    expect(determineTrickWinner(trumpPlays, 'hearts').seat).toBe(1); // J of trump normally
    expect(determineTrickWinner(trumpPlays, 'hearts', true).seat).toBe(2); // 7 of trump reversed

    // Trump still beats the led suit under Reverse
    const trumpOverLed = [play(0, c('7', 'diamonds')), play(1, c('J', 'hearts'))];
    expect(determineTrickWinner(trumpOverLed, 'hearts', true).seat).toBe(1);
  });

  it('clamps Pair target adjustments between 16 and 28', () => {
    expect(computePairAdjustedTarget(18, 'A', 'A')).toEqual({ adjustment: -4, newTarget: 16 });
    expect(computePairAdjustedTarget(22, 'A', 'A')).toEqual({ adjustment: -4, newTarget: 18 });
    expect(computePairAdjustedTarget(26, 'B', 'A')).toEqual({ adjustment: 4, newTarget: 28 });
    expect(computePairAdjustedTarget(20, 'B', 'A')).toEqual({ adjustment: 4, newTarget: 24 });
  });
});
