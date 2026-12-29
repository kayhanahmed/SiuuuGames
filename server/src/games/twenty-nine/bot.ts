import {
  SUITS,
  type Card,
  type SeatIndex,
  type Suit,
  type TrickPlay,
  type TwentyNineAction,
} from '@siuuugames/shared';
import { CARD_POINTS, RANK_STRENGTH, REVERSE_RANK_STRENGTH } from './deck.js';
import { getPlayerView, validateAction, type TwentyNineState } from './engine.js';
import { determineTrickWinner, partnerSeat } from './rules.js';

/** Publicly visible card counting: suits whose Jack has already been played this round. */
function getPlayedJacks(
  state: TwentyNineState,
  currentPlays: readonly TrickPlay[],
): Set<Suit> {
  const playedJacks = new Set<Suit>();
  for (const trick of state.completedTricks) {
    for (const play of trick.plays) {
      if (play.card.rank === 'J') {
        playedJacks.add(play.card.suit);
      }
    }
  }
  for (const play of currentPlays) {
    if (play.card.rank === 'J') {
      playedJacks.add(play.card.suit);
    }
  }
  return playedJacks;
}

function pickLowestDumpCard(
  cards: readonly Card[],
  activeTrump: Suit | null,
  strength: Record<Card['rank'], number>,
): Card {
  const sorted = [...cards].sort((a, b) => {
    // 1. Prefer 0-point cards (7, 8, Q, K) over point cards (10, A, 9, J)
    const ptsDiff = CARD_POINTS[a.rank] - CARD_POINTS[b.rank];
    if (ptsDiff !== 0) return ptsDiff;

    // 2. Preserve known trump cards if a non-trump discard is legal
    const aTrump = activeTrump !== null && a.suit === activeTrump ? 1 : 0;
    const bTrump = activeTrump !== null && b.suit === activeTrump ? 1 : 0;
    if (aTrump !== bTrump) return aTrump - bTrump;

    // 3. Lowest trick-winning rank strength first
    return strength[a.rank] - strength[b.rank];
  });
  return { ...sorted[0] };
}

function chooseLeadCard(
  legal: readonly Card[],
  isReverse: boolean,
  strength: Record<Card['rank'], number>,
  playedJacks: ReadonlySet<Suit>,
): Card {
  const suitCounts: Record<Suit, number> = {
    spades: 0,
    hearts: 0,
    diamonds: 0,
    clubs: 0,
  };
  const suitStrengthSum: Record<Suit, number> = {
    spades: 0,
    hearts: 0,
    diamonds: 0,
    clubs: 0,
  };

  for (const card of legal) {
    suitCounts[card.suit] += 1;
    suitStrengthSum[card.suit] += strength[card.rank];
  }

  // Lead a guaranteed boss honor:
  // - Normal mode: J, or 9 ONLY if the J of that suit has already been played
  // - Reverse mode: 7 or 8
  const bossHonors = legal.filter((card) =>
    isReverse
      ? card.rank === '7' || card.rank === '8'
      : card.rank === 'J' || (card.rank === '9' && playedJacks.has(card.suit)),
  );
  if (bossHonors.length > 0) {
    const sortedHonors = [...bossHonors].sort((a, b) => {
      const strDiff = strength[b.rank] - strength[a.rank];
      if (strDiff !== 0) return strDiff;
      return suitCounts[b.suit] - suitCounts[a.suit];
    });
    return { ...sortedHonors[0] };
  }

  // Never lead an unprotected 9 while the J of that suit is still unplayed, unless forced
  const isUnprotectedNine = (card: Card) =>
    !isReverse && card.rank === '9' && !playedJacks.has(card.suit);
  const safeLeads = legal.filter((card) => !isUnprotectedNine(card));
  const pool = safeLeads.length > 0 ? safeLeads : legal;

  // Otherwise lead a safe card from the longest suit (preferring 0-pt probes over risking A/10)
  const sortedByLongestSuit = [...pool].sort((a, b) => {
    const countDiff = suitCounts[b.suit] - suitCounts[a.suit];
    if (countDiff !== 0) return countDiff;
    const ptsDiff = CARD_POINTS[a.rank] - CARD_POINTS[b.rank];
    if (ptsDiff !== 0) return ptsDiff;
    const strDiff = strength[b.rank] - strength[a.rank];
    if (strDiff !== 0) return strDiff;
    return suitStrengthSum[b.suit] - suitStrengthSum[a.suit];
  });
  return { ...sortedByLongestSuit[0] };
}

/**
 * Chooses a strictly legal, fair (anti-cheat safe) 29 move for a bot-controlled seat.
 * Uses only `getPlayerView(state, playerId)` and publicly played tricks so the bot
 * never peeks at hidden trump, unrevealed Reverse flags, or other players' hands.
 */
export function chooseTwentyNineBotAction(
  state: TwentyNineState,
  playerId: string,
): TwentyNineAction | null {
  const view = getPlayerView(state, playerId);
  const seat: SeatIndex | null = view.mySeat;
  if (seat === null) {
    return null;
  }

  let candidate: TwentyNineAction | null = null;

  switch (view.phase) {
    case 'BIDDING': {
      if (view.bidding.turnSeat !== seat) {
        return null;
      }
      // Always pass unless forced as the only legal option
      if (validateAction(state, playerId, { type: 'PASS' }).valid) {
        candidate = { type: 'PASS' };
      } else {
        candidate = { type: 'BID', amount: view.bidding.minValidBid };
      }
      break;
    }

    case 'TRUMP_SELECT': {
      if (view.bidderSeat !== seat) {
        return null;
      }
      // Pick the suit in hand with highest 29 card points (J=3, 9=2, A=1, 10=1) and count tie-breaker; Reverse off
      let bestSuit: Suit = SUITS[0];
      let bestPoints = -1;
      let bestCount = -1;
      let bestStrength = -1;

      for (const suit of SUITS) {
        const cardsInSuit = view.myHand.filter((c) => c.suit === suit);
        const points = cardsInSuit.reduce((sum, c) => sum + CARD_POINTS[c.rank], 0);
        const count = cardsInSuit.length;
        const strengthSum = cardsInSuit.reduce((sum, c) => sum + RANK_STRENGTH[c.rank], 0);

        if (
          points > bestPoints ||
          (points === bestPoints && count > bestCount) ||
          (points === bestPoints && count === bestCount && strengthSum > bestStrength)
        ) {
          bestSuit = suit;
          bestPoints = points;
          bestCount = count;
          bestStrength = strengthSum;
        }
      }

      candidate = { type: 'SELECT_TRUMP', suit: bestSuit, reverse: false };
      break;
    }

    case 'PRE_PLAY_CALLS': {
      // Never call Double, Redouble, or Single Hand — simply mark ready to skip
      if (view.prePlay.readySeats.includes(seat)) {
        return null;
      }
      candidate = { type: 'READY_FOR_PLAY' };
      break;
    }

    case 'PLAYING': {
      if (view.turnSeat !== seat || view.legalCards.length === 0) {
        return null;
      }

      const legal = view.legalCards;
      const plays = view.currentTrick.plays;
      const isReverse = view.isReverse;
      const strength = isReverse ? REVERSE_RANK_STRENGTH : RANK_STRENGTH;
      const activeTrump = view.trump.revealed ? view.trump.revealedSuit : null;
      const playedJacks = getPlayedJacks(state, plays);
      const isUnprotectedNine = (card: Card) =>
        !isReverse && card.rank === '9' && !playedJacks.has(card.suit);

      if (plays.length === 0) {
        candidate = {
          type: 'PLAY_CARD',
          card: chooseLeadCard(legal, isReverse, strength, playedJacks),
        };
        break;
      }

      const expectedPlays = view.prePlay.singleHandSeat !== null ? 3 : 4;
      const isLastToPlay = plays.length >= expectedPlays - 1;
      const currentWinner = determineTrickWinner(plays, activeTrump, isReverse);
      const isPartnerWinning =
        view.prePlay.singleHandSeat === null && currentWinner.seat === partnerSeat(seat);

      if (isPartnerWinning) {
        // Is partner's current winning card safe from an unplayed Jack in a later seat?
        const partnerCardIsBoss = isReverse
          ? currentWinner.card.rank === '7'
          : currentWinner.card.rank === 'J' ||
            (currentWinner.card.rank === '9' && playedJacks.has(currentWinner.card.suit));
        const safeToFeedHeavyPoints = isLastToPlay || partnerCardIsBoss;

        // Feed point cards without unnecessarily trumping partner; protect 9/J if an opponent still acts behind us
        const pointCards = legal.filter((c) => {
          if (CARD_POINTS[c.rank] <= 0) return false;
          if (!safeToFeedHeavyPoints && !isReverse && (c.rank === '9' || c.rank === 'J')) {
            return false;
          }
          return true;
        });
        const nonRuffingPointCards = pointCards.filter(
          (c) =>
            activeTrump === null ||
            c.suit !== activeTrump ||
            currentWinner.card.suit === activeTrump,
        );
        const pool = nonRuffingPointCards.length > 0 ? nonRuffingPointCards : pointCards;

        if (pool.length > 0) {
          const sortedPoints = [...pool].sort((a, b) => {
            const ptsDiff = CARD_POINTS[b.rank] - CARD_POINTS[a.rank];
            if (ptsDiff !== 0) return ptsDiff;
            // Between A and 10 (both 1 pt), feed the lower trick-strength card first
            return strength[a.rank] - strength[b.rank];
          });
          candidate = { type: 'PLAY_CARD', card: { ...sortedPoints[0] } };
        } else {
          candidate = {
            type: 'PLAY_CARD',
            card: pickLowestDumpCard(legal, activeTrump, strength),
          };
        }
        break;
      }

      // Opponent is currently winning the trick:
      // If void in led suit and trump is hidden, reveal trump so we can attempt to win with trump
      if (view.canRevealTrump && validateAction(state, playerId, { type: 'REVEAL_TRUMP' }).valid) {
        candidate = { type: 'REVEAL_TRUMP' };
        break;
      }

      const ledSuit = plays[0].card.suit;
      const winningCards = legal.filter(
        (card) =>
          determineTrickWinner([...plays, { seat, playerId, card }], activeTrump, isReverse)
            .seat === seat,
      );

      if (winningCards.length > 0) {
        // If an opponent still plays after us, avoid throwing an unprotected 9 into an unplayed J
        const safeWinners = isLastToPlay
          ? winningCards
          : winningCards.filter((card) => !isUnprotectedNine(card));

        if (safeWinners.length > 0) {
          const sortedWinners = [...safeWinners].sort((a, b) => {
            const aRuff = activeTrump !== null && a.suit === activeTrump && a.suit !== ledSuit ? 1 : 0;
            const bRuff = activeTrump !== null && b.suit === activeTrump && b.suit !== ledSuit ? 1 : 0;
            if (aRuff !== bRuff) return aRuff - bRuff;
            return strength[a.rank] - strength[b.rank];
          });
          candidate = { type: 'PLAY_CARD', card: { ...sortedWinners[0] } };
        } else {
          // Only winning card is an unprotected 9 with an opponent behind us -> duck with a 0-pt card if possible
          const zeroPointDumps = legal.filter((c) => CARD_POINTS[c.rank] === 0);
          candidate = {
            type: 'PLAY_CARD',
            card:
              zeroPointDumps.length > 0
                ? pickLowestDumpCard(zeroPointDumps, activeTrump, strength)
                : { ...winningCards[0] },
          };
        }
      } else {
        // Unable to win -> dump the lowest-value card (7, 8, Q, K)
        candidate = {
          type: 'PLAY_CARD',
          card: pickLowestDumpCard(legal, activeTrump, strength),
        };
      }
      break;
    }

    default:
      return null;
  }

  if (candidate && validateAction(state, playerId, candidate).valid) {
    return candidate;
  }

  // Fallback guarantee: ensure any returned move is strictly legal
  if (view.phase === 'PLAYING' && view.legalCards.length > 0) {
    const fallback: TwentyNineAction = { type: 'PLAY_CARD', card: { ...view.legalCards[0] } };
    if (validateAction(state, playerId, fallback).valid) {
      return fallback;
    }
  }

  return null;
}
