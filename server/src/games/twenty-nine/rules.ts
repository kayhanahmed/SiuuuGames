import type { Card, SeatIndex, Suit, TeamId, TrickPlay, TrumpSelectionMode } from '@siuuugames/shared';
import { RANK_STRENGTH, REVERSE_RANK_STRENGTH } from './deck.js';

export const MIN_BID = 16;
export const MAX_BID = 28;
export const PAIR_ADJUSTMENT = 4;
export const MATCH_TARGET_SCORE = 6;
export const TRICKS_PER_ROUND = 8;
export const SINGLE_HAND_STAKE = 3;

export function nextSeat(seat: SeatIndex): SeatIndex {
  return ((seat + 1) % 4) as SeatIndex;
}

export function partnerSeat(seat: SeatIndex): SeatIndex {
  return ((seat + 2) % 4) as SeatIndex;
}

export function oppositeTeam(team: TeamId): TeamId {
  return team === 'A' ? 'B' : 'A';
}

export type PrePlayRole = 'BIDDER' | 'BIDDER_PARTNER' | 'DEFENDER';

/** Who a seat is relative to the bidder; drives strict PRE_PLAY_CALLS permissions. */
export function getPrePlayRole(seat: SeatIndex, bidderSeat: SeatIndex): PrePlayRole {
  if (seat === bidderSeat) return 'BIDDER';
  if (seat === partnerSeat(bidderSeat)) return 'BIDDER_PARTNER';
  return 'DEFENDER';
}

/** REVERSE and JOKER rounds are played with no trump suit at all. */
export function isNoTrumpMode(mode: TrumpSelectionMode | null): boolean {
  return mode === 'REVERSE' || mode === 'JOKER';
}

export function nextActiveSeat(seat: SeatIndex, foldedSeat: SeatIndex | null): SeatIndex {
  let candidate = nextSeat(seat);
  if (foldedSeat !== null && candidate === foldedSeat) {
    candidate = nextSeat(candidate);
  }
  return candidate;
}

export function getBidOrder(dealerSeat: SeatIndex): [SeatIndex, SeatIndex, SeatIndex, SeatIndex] {
  const s0 = nextSeat(dealerSeat);
  const s1 = nextSeat(s0);
  const s2 = nextSeat(s1);
  const s3 = nextSeat(s2);
  return [s0, s1, s2, s3];
}

export function getLegalCards(
  hand: readonly Card[],
  ledSuit: Suit | null,
  mustPlayTrump: boolean,
  trumpSuit: Suit | null,
): Card[] {
  if (ledSuit !== null) {
    const suitMatches = hand.filter((card) => card.suit === ledSuit);
    if (suitMatches.length > 0) {
      return suitMatches.map((card) => ({ ...card }));
    }
  }

  if (mustPlayTrump && trumpSuit !== null) {
    const trumpMatches = hand.filter((card) => card.suit === trumpSuit);
    if (trumpMatches.length > 0) {
      return trumpMatches.map((card) => ({ ...card }));
    }
  }

  return hand.map((card) => ({ ...card }));
}

export function determineTrickWinner(
  plays: readonly TrickPlay[],
  activeTrumpSuit: Suit | null,
  reverse = false,
): TrickPlay {
  if (plays.length === 0) {
    throw new Error('Cannot determine winner of an empty trick.');
  }

  const strength = reverse ? REVERSE_RANK_STRENGTH : RANK_STRENGTH;

  const ledSuit = plays[0].card.suit;
  let winner = plays[0];

  for (let i = 1; i < plays.length; i += 1) {
    const current = plays[i];
    const currentIsTrump = activeTrumpSuit !== null && current.card.suit === activeTrumpSuit;
    const winnerIsTrump = activeTrumpSuit !== null && winner.card.suit === activeTrumpSuit;

    if (currentIsTrump && !winnerIsTrump) {
      winner = current;
      continue;
    }

    if (currentIsTrump && winnerIsTrump) {
      if (strength[current.card.rank] > strength[winner.card.rank]) {
        winner = current;
      }
      continue;
    }

    if (!winnerIsTrump && current.card.suit === ledSuit) {
      if (
        winner.card.suit !== ledSuit ||
        strength[current.card.rank] > strength[winner.card.rank]
      ) {
        winner = current;
      }
    }
  }

  return winner;
}

export function findTrumpPairHolder(
  hands: Record<SeatIndex, Card[]>,
  trumpSuit: Suit,
): SeatIndex | null {
  const seats: SeatIndex[] = [0, 1, 2, 3];
  for (const seat of seats) {
    const hand = hands[seat];
    const hasKing = hand.some((card) => card.suit === trumpSuit && card.rank === 'K');
    const hasQueen = hand.some((card) => card.suit === trumpSuit && card.rank === 'Q');
    if (hasKing && hasQueen) {
      return seat;
    }
  }
  return null;
}

export function computePairAdjustedTarget(
  bidAmount: number,
  pairTeam: TeamId,
  biddingTeam: TeamId,
): { adjustment: -4 | 4; newTarget: number } {
  if (pairTeam === biddingTeam) {
    return {
      adjustment: -4,
      newTarget: Math.max(MIN_BID, bidAmount - PAIR_ADJUSTMENT),
    };
  }
  return {
    adjustment: 4,
    newTarget: Math.min(MAX_BID, bidAmount + PAIR_ADJUSTMENT),
  };
}
