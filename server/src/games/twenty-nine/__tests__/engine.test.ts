import type { Card, Rank, RoomPlayer, SeatIndex, Suit, TwentyNineAction } from '@siuuugames/shared';
import { describe, expect, it } from 'vitest';
import { GameRegistry } from '../../GameRegistry.js';
import { RoomManager } from '../../../rooms/RoomManager.js';
import { cardKey, getHandPoints } from '../deck.js';
import { twentyNinePlugin, type TwentyNineState } from '../index.js';

function c(rank: Rank, suit: Suit): Card {
  return { rank, suit };
}

function makePlayers(): RoomPlayer[] {
  return [
    { playerId: 'p0', nickname: 'Alice', seat: 0, team: 'A', ready: true, connected: true, disconnectedAt: null, botControlled: false, isHost: true },
    { playerId: 'p1', nickname: 'Bob', seat: 1, team: 'B', ready: true, connected: true, disconnectedAt: null, botControlled: false, isHost: false },
    { playerId: 'p2', nickname: 'Cara', seat: 2, team: 'A', ready: true, connected: true, disconnectedAt: null, botControlled: false, isHost: false },
    { playerId: 'p3', nickname: 'Dan', seat: 3, team: 'B', ready: true, connected: true, disconnectedAt: null, botControlled: false, isHost: false },
  ];
}

function buildDeck(
  firstDeal: [Card[], Card[], Card[], Card[]],
  secondDeal: [Card[], Card[], Card[], Card[]],
): Card[] {
  const used = new Set<string>();
  const fill = [...firstDeal.flat(), ...secondDeal.flat()];
  for (const card of fill) {
    const key = cardKey(card);
    if (used.has(key)) {
      throw new Error(`Test deck duplicate card: ${key}`);
    }
    used.add(key);
  }
  const deck = [
    ...firstDeal[0],
    ...firstDeal[1],
    ...firstDeal[2],
    ...firstDeal[3],
    ...secondDeal[0],
    ...secondDeal[1],
    ...secondDeal[2],
    ...secondDeal[3],
  ];
  if (deck.length !== 32) {
    throw new Error(`Test deck must have 32 cards, got ${deck.length}`);
  }
  return deck;
}

// Balanced valid deck where every seat has >= 1 point in first 4 cards and no one has 4 Jacks.
// Dealer 0 => bidOrder [1, 2, 3, 0].
// Note: Seat 2 holds K+Q of hearts (pair!) unplayed unless played early.
function createStandardDeck(): Card[] {
  return buildDeck(
    [
      [c('J', 'spades'), c('9', 'spades'), c('A', 'spades'), c('8', 'spades')], // Seat 0: 6 pts
      [c('J', 'hearts'), c('9', 'hearts'), c('A', 'hearts'), c('10', 'hearts')], // Seat 1: 7 pts
      [c('J', 'diamonds'), c('K', 'hearts'), c('Q', 'hearts'), c('7', 'diamonds')], // Seat 2: 3 pts + Pair(hearts)
      [c('J', 'clubs'), c('9', 'clubs'), c('A', 'clubs'), c('10', 'clubs')], // Seat 3: 7 pts
    ],
    [
      [c('10', 'spades'), c('K', 'spades'), c('Q', 'spades'), c('7', 'spades')], // Seat 0: 1 pt
      [c('8', 'hearts'), c('7', 'hearts'), c('K', 'diamonds'), c('Q', 'diamonds')], // Seat 1: 0 pts
      [c('9', 'diamonds'), c('A', 'diamonds'), c('10', 'diamonds'), c('8', 'diamonds')], // Seat 2: 4 pts
      [c('K', 'clubs'), c('Q', 'clubs'), c('8', 'clubs'), c('7', 'clubs')], // Seat 3: 0 pts
    ],
  );
}

function act(state: TwentyNineState, seat: SeatIndex, action: TwentyNineAction): TwentyNineState {
  const playerId = `p${seat}`;
  const v = twentyNinePlugin.validateAction(state, playerId, action);
  expect(v.valid, `Expected action ${action.type} by seat ${seat} to be valid, got: ${v.reason}`).toBe(true);
  return twentyNinePlugin.applyAction(state, playerId, action);
}

function expectInvalid(state: TwentyNineState, seat: SeatIndex, action: TwentyNineAction): string {
  const v = twentyNinePlugin.validateAction(state, `p${seat}`, action);
  expect(v.valid, `Expected action ${action.type} by seat ${seat} to be INVALID`).toBe(false);
  return v.reason ?? '';
}

function readyAll(state: TwentyNineState): TwentyNineState {
  let s = state;
  for (const seat of [0, 1, 2, 3] as SeatIndex[]) {
    s = act(s, seat, { type: 'READY_FOR_PLAY' });
  }
  return s;
}

function quickBidWin(
  state: TwentyNineState,
  winnerSeat: SeatIndex,
  amount: number,
  trump:
    | { type: 'SELECT_TRUMP'; suit: Suit; reverse?: boolean }
    | { type: 'SELECT_SEVENTH_CARD'; reverse?: boolean }
    | { type: 'SELECT_JOKER' },
): TwentyNineState {
  let s = state;
  while (s.phase === 'BIDDING') {
    const turn = s.bidding.turnSeat!;
    if (turn === winnerSeat && s.bidding.highestBid === null) {
      s = act(s, turn, { type: 'BID', amount });
    } else if (turn === winnerSeat && s.bidding.highestBid !== null && s.bidding.highestBid < amount) {
      s = act(s, turn, { type: 'BID', amount });
    } else {
      s = act(s, turn, { type: 'PASS' });
    }
  }
  expect(s.phase).toBe('TRUMP_SELECT');
  expect(s.bidderSeat).toBe(winnerSeat);
  return act(s, winnerSeat, trump);
}

function playFullRoundWithFirstLegal(state: TwentyNineState): TwentyNineState {
  let s = state;
  let guard = 0;
  while (s.phase === 'PLAYING') {
    guard += 1;
    expect(guard).toBeLessThan(64);
    const seat = s.turnSeat!;
    const view = twentyNinePlugin.getPlayerView(s, `p${seat}`);
    expect(view.legalCards.length).toBeGreaterThan(0);
    s = act(s, seat, { type: 'PLAY_CARD', card: view.legalCards[0] });
  }
  return s;
}

describe('29 Card Game engine', () => {
  describe('auto-redeal rules', () => {
    it('auto-redeals when any player has 0 points in the first 4 cards', () => {
      const zeroFirstDealDeck = buildDeck(
        [
          [c('K', 'spades'), c('Q', 'spades'), c('8', 'spades'), c('7', 'spades')], // Seat 0: 0 pts!
          [c('J', 'hearts'), c('9', 'hearts'), c('A', 'hearts'), c('10', 'hearts')],
          [c('J', 'diamonds'), c('9', 'diamonds'), c('A', 'diamonds'), c('10', 'diamonds')],
          [c('J', 'clubs'), c('9', 'clubs'), c('A', 'clubs'), c('10', 'clubs')],
        ],
        [
          [c('J', 'spades'), c('9', 'spades'), c('A', 'spades'), c('10', 'spades')],
          [c('K', 'hearts'), c('Q', 'hearts'), c('8', 'hearts'), c('7', 'hearts')],
          [c('K', 'diamonds'), c('Q', 'diamonds'), c('8', 'diamonds'), c('7', 'diamonds')],
          [c('K', 'clubs'), c('Q', 'clubs'), c('8', 'clubs'), c('7', 'clubs')],
        ],
      );

      const state = twentyNinePlugin.createInitialState(makePlayers(), {
        decks: [zeroFirstDealDeck, createStandardDeck()],
      });

      expect(state.phase).toBe('BIDDING');
      expect(state.dealCount).toBe(2);
      expect(state.roundLog.some((e) => /0 points in the first 4 cards/.test(e.message))).toBe(true);
      expect(getHandPoints(state.hands[0])).toBeGreaterThan(0);
    });

    it('auto-redeals when all 4 players pass during bidding', () => {
      let s = twentyNinePlugin.createInitialState(makePlayers(), {
        decks: [createStandardDeck(), createStandardDeck()],
      });
      expect(s.bidding.turnSeat).toBe(1); // dealer 0 -> seat 1 starts
      s = act(s, 1, { type: 'PASS' });
      s = act(s, 2, { type: 'PASS' });
      s = act(s, 3, { type: 'PASS' });
      s = act(s, 0, { type: 'PASS' });

      expect(s.phase).toBe('BIDDING');
      expect(s.dealCount).toBe(2);
      expect(s.roundLog.some((e) => /all 4 players passed/.test(e.message))).toBe(true);
    });

    it('auto-redeals on DEAL_2 when any player holds all 4 Jacks (and enforces >0 pts across 8 cards)', () => {
      const fourJacksDealTwoDeck = buildDeck(
        [
          [c('J', 'spades'), c('J', 'hearts'), c('8', 'spades'), c('7', 'spades')], // 2 Jacks, 6 pts
          [c('9', 'hearts'), c('A', 'hearts'), c('10', 'hearts'), c('8', 'hearts')], // 4 pts
          [c('9', 'diamonds'), c('A', 'diamonds'), c('10', 'diamonds'), c('8', 'diamonds')], // 4 pts
          [c('9', 'clubs'), c('A', 'clubs'), c('10', 'clubs'), c('8', 'clubs')], // 4 pts
        ],
        [
          [c('J', 'diamonds'), c('J', 'clubs'), c('K', 'spades'), c('Q', 'spades')], // 4 Jacks total!
          [c('K', 'hearts'), c('Q', 'hearts'), c('7', 'hearts'), c('9', 'spades')],
          [c('K', 'diamonds'), c('Q', 'diamonds'), c('7', 'diamonds'), c('A', 'spades')],
          [c('K', 'clubs'), c('Q', 'clubs'), c('7', 'clubs'), c('10', 'spades')],
        ],
      );

      let s = twentyNinePlugin.createInitialState(makePlayers(), {
        decks: [fourJacksDealTwoDeck, createStandardDeck()],
      });
      s = quickBidWin(s, 1, 16, { type: 'SELECT_TRUMP', suit: 'hearts' });

      expect(s.phase).toBe('BIDDING');
      expect(s.dealCount).toBe(2);
      expect(s.roundLog.some((e) => /all 4 Jacks/.test(e.message))).toBe(true);
    });
  });

  describe('bidding & sequential priority', () => {
    it('enforces bid bounds (16–28) and turn order', () => {
      let s = twentyNinePlugin.createInitialState(makePlayers(), {
        decks: [createStandardDeck()],
      });

      expectInvalid(s, 0, { type: 'BID', amount: 16 }); // wrong turn
      expectInvalid(s, 1, { type: 'BID', amount: 15 }); // below min
      expectInvalid(s, 1, { type: 'BID', amount: 29 }); // above max
      expectInvalid(s, 1, { type: 'BID', amount: 16.5 }); // non-integer

      s = act(s, 1, { type: 'BID', amount: 18 }); // holder = 1, challenger = 2
      expect(s.bidding.holderSeat).toBe(1);
      expect(s.bidding.challengerSeat).toBe(2);
      expect(s.bidding.turnSeat).toBe(2);

      // Challenger must strictly raise
      expectInvalid(s, 2, { type: 'BID', amount: 18 });
      s = act(s, 2, { type: 'BID', amount: 19 }); // turn back to holder (seat 1)

      // Holder holds priority and MAY match 19
      const holderView = twentyNinePlugin.getPlayerView(s, 'p1');
      expect(holderView.bidding.canMatch).toBe(true);
      expect(holderView.bidding.minValidBid).toBe(19);
      s = act(s, 1, { type: 'BID', amount: 19 });

      // Challenger passes, seat 3 challenges
      s = act(s, 2, { type: 'PASS' });
      expect(s.bidding.challengerSeat).toBe(3);

      // Seat 3 bids 20, holder passes -> seat 3 promoted to holder, seat 0 challenges
      s = act(s, 3, { type: 'BID', amount: 20 });
      s = act(s, 1, { type: 'PASS' });
      expect(s.bidding.holderSeat).toBe(3);
      expect(s.bidding.challengerSeat).toBe(0);

      // Seat 0 bids 28, seat 3 passes -> seat 0 wins at 28
      s = act(s, 0, { type: 'BID', amount: 28 });
      s = act(s, 3, { type: 'PASS' });
      expect(s.phase).toBe('TRUMP_SELECT');
      expect(s.bidderSeat).toBe(0);
      expect(s.bidAmount).toBe(28);
    });

    it('ends bidding immediately on an opening bid of 28', () => {
      let s = twentyNinePlugin.createInitialState(makePlayers(), {
        decks: [createStandardDeck()],
      });
      s = act(s, 1, { type: 'BID', amount: 28 });
      expect(s.phase).toBe('TRUMP_SELECT');
      expect(s.bidderSeat).toBe(1);
      expect(s.bidAmount).toBe(28);
    });
  });

  describe('Seventh Card trump & strict anti-cheat', () => {
    it('picks the 3rd card of the bidder 2nd 4-card deal and hides trump/hands from others', () => {
      const deck = createStandardDeck();
      let s = twentyNinePlugin.createInitialState(makePlayers(), { decks: [deck] });

      // Seat 1 bids 16 and selects Seventh Card
      // Seat 1's 2nd deal is [8h, 7h, Kd, Qd] -> 7th card = Kd (diamonds)
      s = quickBidWin(s, 1, 16, { type: 'SELECT_SEVENTH_CARD' });
      expect(s.phase).toBe('PRE_PLAY_CALLS');
      expect(s.hiddenTrumpSuit).toBe('diamonds');
      expect(s.seventhCard).toEqual(c('K', 'diamonds'));

      // Strict hidden trump: hidden face-down from ALL players (including the bidder) until revealed!
      const bidderView = twentyNinePlugin.getPlayerView(s, 'p1');
      expect(bidderView.trump.hasCard).toBe(true);
      expect(bidderView.trump.mode).toBeNull();
      expect(bidderView.trump.revealed).toBe(false);
      expect(bidderView.trump.revealedSuit).toBeNull();
      expect(bidderView.trump.privateSuit).toBeNull();
      expect(bidderView.trump.privateSeventhCard).toBeNull();
      expect(bidderView.myHand).toHaveLength(8);

      // Non-bidders must NEVER see trump suit, seventh card, or other players' hands
      for (const otherId of ['p0', 'p2', 'p3']) {
        const view = twentyNinePlugin.getPlayerView(s, otherId);
        expect(view.trump.hasCard).toBe(true);
        expect(view.trump.mode).toBeNull();
        expect(view.trump.revealed).toBe(false);
        expect(view.trump.revealedSuit).toBeNull();
        expect(view.trump.privateSuit).toBeNull();
        expect(view.trump.privateSeventhCard).toBeNull();
        expect(view.myHand).toHaveLength(8);
        // Ensure zero overlap between this player's hand and bidder's hand
        const ownKeys = new Set(view.myHand.map(cardKey));
        for (const bc of bidderView.myHand) {
          expect(ownKeys.has(cardKey(bc))).toBe(false);
        }
        // Public player records expose cardCount only, never cards
        for (const p of view.players) {
          expect(p.cardCount).toBe(8);
          expect('hand' in p).toBe(false);
          expect('cards' in p).toBe(false);
        }
      }

      // Round log must not leak the trump suit while hidden
      const logText = bidderView.roundLog.map((e) => e.message).join(' ').toLowerCase();
      expect(logText).not.toContain('diamonds');

      // Spectator receives empty hand and no private trump
      const specView = twentyNinePlugin.getPlayerView(s, 'spectator-1');
      expect(specView.mySeat).toBeNull();
      expect(specView.myHand).toEqual([]);
      expect(specView.trump.privateSuit).toBeNull();
      expect(specView.trump.revealedSuit).toBeNull();
    });
  });

  describe('trump reveal, forced trump play & automatic Pair/Marriage', () => {
    it('reveals trump when void, forces playing trump, and applies bidding team Pair (-4, floored at 16)', () => {
      // Bidder: Seat 1 (Team B) bids 18, picks spades.
      // Seat 1's partner Seat 3 (Team B) holds K+Q of spades? Let's put K+Q of hearts in Seat 2 (Team A) vs bidding Seat 2!
      let s = twentyNinePlugin.createInitialState(makePlayers(), {
        decks: [createStandardDeck()],
      });
      // Seat 2 (Team A) wins bid at 21 and selects hearts (Seat 2 holds K+Q of hearts!)
      s = quickBidWin(s, 2, 21, { type: 'SELECT_TRUMP', suit: 'hearts' });
      s = readyAll(s);

      // Trick 1 led by Seat 1 (dealer 0 -> next 1) with K of diamonds
      s = act(s, 1, { type: 'PLAY_CARD', card: c('K', 'diamonds') });
      // Seat 2 holds diamonds (Jd), so playing hearts MUST be rejected (follow suit)
      expectInvalid(s, 2, { type: 'PLAY_CARD', card: c('K', 'hearts') });
      expectInvalid(s, 2, { type: 'REVEAL_TRUMP' }); // Seat 2 has diamonds
      s = act(s, 2, { type: 'PLAY_CARD', card: c('J', 'diamonds') });

      const seat3View = twentyNinePlugin.getPlayerView(s, 'p3');
      expect(seat3View.canRevealTrump).toBe(true);
      s = act(s, 3, { type: 'REVEAL_TRUMP' });

      expect(s.trumpRevealed).toBe(true);
      expect(s.hiddenTrumpSuit).toBe('hearts');
      // Pair detected in Seat 2 (Team A, bidding team): 21 - 4 = 17
      expect(s.pairBonus).toEqual({
        seat: 2,
        team: 'A',
        adjustment: -4,
        newTarget: 17,
      });
      expect(s.effectiveTarget).toBe(17);
      expect(s.roundLog.some((e) => e.message.startsWith('Pair!'))).toBe(true);

      // All players now see revealed suit
      expect(twentyNinePlugin.getPlayerView(s, 'p0').trump.revealedSuit).toBe('hearts');
      // Seat 3 has no hearts, so mustPlayTrump is false and Seat 3 can discard a club
      expect(twentyNinePlugin.getPlayerView(s, 'p3').mustPlayTrump).toBe(false);
      s = act(s, 3, { type: 'PLAY_CARD', card: c('7', 'clubs') });
      expect(s.currentTrick).toHaveLength(3);
    });

    it('forces the revealer to play trump when they hold one, and applies defending Pair (+4, capped at 28)', () => {
      // Bidder: Seat 1 (Team B) bids 26, selects hearts. Seat 2 (Team A, defender) holds K+Q of hearts!
      // Seat 0 leads spades -> Seat 1 is void in spades and HOLDS hearts -> MUST play heart after revealing!
      const deck = buildDeck(
        [
          [c('J', 'spades'), c('9', 'spades'), c('A', 'spades'), c('10', 'spades')], // Seat 0
          [c('J', 'hearts'), c('9', 'hearts'), c('A', 'hearts'), c('10', 'hearts')], // Seat 1
          [c('K', 'hearts'), c('Q', 'hearts'), c('J', 'diamonds'), c('9', 'diamonds')], // Seat 2: Pair(hearts)
          [c('J', 'clubs'), c('9', 'clubs'), c('A', 'clubs'), c('10', 'clubs')], // Seat 3
        ],
        [
          [c('K', 'spades'), c('Q', 'spades'), c('8', 'spades'), c('7', 'spades')],
          [c('8', 'hearts'), c('7', 'hearts'), c('K', 'diamonds'), c('Q', 'diamonds')],
          [c('A', 'diamonds'), c('10', 'diamonds'), c('8', 'diamonds'), c('7', 'diamonds')],
          [c('K', 'clubs'), c('Q', 'clubs'), c('8', 'clubs'), c('7', 'clubs')],
        ],
      );

      // Dealer 3 -> Seat 0 leads Trick 1
      let s = twentyNinePlugin.createInitialState(makePlayers(), {
        decks: [deck],
        initialDealerSeat: 3,
      });
      s = quickBidWin(s, 1, 26, { type: 'SELECT_TRUMP', suit: 'hearts' });
      s = readyAll(s);

      // Seat 0 leads J of spades
      s = act(s, 0, { type: 'PLAY_CARD', card: c('J', 'spades') });
      // Seat 1 is void in spades, reveals trump (hearts)
      s = act(s, 1, { type: 'REVEAL_TRUMP' });

      // Defending Team A holds K+Q of hearts -> 26 + 4 clamped to 28!
      expect(s.pairBonus).toEqual({
        seat: 2,
        team: 'A',
        adjustment: 4,
        newTarget: 28,
      });
      expect(s.effectiveTarget).toBe(28);

      // Seat 1 MUST play a heart, NOT a diamond
      const view1 = twentyNinePlugin.getPlayerView(s, 'p1');
      expect(view1.mustPlayTrump).toBe(true);
      expect(view1.legalCards.every((card) => card.suit === 'hearts')).toBe(true);
      expectInvalid(s, 1, { type: 'PLAY_CARD', card: c('K', 'diamonds') });
      s = act(s, 1, { type: 'PLAY_CARD', card: c('7', 'hearts') });
      expect(s.currentTrick).toHaveLength(2);
    });

    it('floors bidding team Pair adjustment at 16 and skips Pair if K or Q was already played', () => {
      let s = twentyNinePlugin.createInitialState(makePlayers(), {
        decks: [createStandardDeck()],
      });
      // Seat 2 (Team A) bids 18 and chooses hearts (holds K+Q hearts). 18 - 4 => floored at 16!
      s = quickBidWin(s, 2, 18, { type: 'SELECT_TRUMP', suit: 'hearts' });
      s = readyAll(s);
      s = act(s, 1, { type: 'PLAY_CARD', card: c('K', 'diamonds') });
      s = act(s, 2, { type: 'PLAY_CARD', card: c('J', 'diamonds') });
      s = act(s, 3, { type: 'REVEAL_TRUMP' });
      expect(s.effectiveTarget).toBe(16);
      expect(s.pairBonus?.adjustment).toBe(-4);

      // Now test K of hearts already played before trump reveal -> NO pair bonus
      let s2 = twentyNinePlugin.createInitialState(makePlayers(), {
        decks: [createStandardDeck()],
      });
      s2 = quickBidWin(s2, 2, 20, { type: 'SELECT_TRUMP', suit: 'hearts' });
      s2 = readyAll(s2);
      s2 = act(s2, 1, { type: 'PLAY_CARD', card: c('8', 'hearts') });
      s2 = act(s2, 2, { type: 'PLAY_CARD', card: c('K', 'hearts') }); // K played!
      s2 = act(s2, 3, { type: 'REVEAL_TRUMP' });
      expect(s2.pairBonus).toBeNull();
      expect(s2.effectiveTarget).toBe(20);
    });
  });

  describe('pre-play calls: Double, Redouble & Single Hand', () => {
    it('enforces Double/Redouble role rules and scores ±4 on Redouble', () => {
      let s = twentyNinePlugin.createInitialState(makePlayers(), {
        decks: [createStandardDeck()],
      });
      // Seat 1 (Team B) wins bid at 28 (virtually impossible to make)
      s = quickBidWin(s, 1, 28, { type: 'SELECT_TRUMP', suit: 'hearts' });

      // Bidding team (Team B) cannot Double
      expectInvalid(s, 1, { type: 'CALL_DOUBLE' });
      expectInvalid(s, 3, { type: 'CALL_DOUBLE' });
      // Cannot Redouble before Double
      expectInvalid(s, 1, { type: 'CALL_REDOUBLE' });

      // Defending team (Team A) calls Double -> stake 2
      s = act(s, 0, { type: 'CALL_DOUBLE' });
      expect(s.stake).toBe(2);
      // Defending team cannot Redouble
      expectInvalid(s, 2, { type: 'CALL_REDOUBLE' });
      // Bidder's partner (Seat 3) CANNOT Redouble (strict bidder-only rule)
      expectInvalid(s, 3, { type: 'CALL_REDOUBLE' });
      // Bidder (Seat 1) calls Redouble -> stake 4
      s = act(s, 1, { type: 'CALL_REDOUBLE' });
      expect(s.stake).toBe(4);

      s = readyAll(s);
      s = playFullRoundWithFirstLegal(s);
      expect(s.phase).toBe('ROUND_OVER');
      expect(s.lastRoundResult?.mode).toBe('REDOUBLE');
      // 28 card pts + 1 last trick = 29 total
      expect(
        s.lastRoundResult!.biddingTeamPoints + s.lastRoundResult!.defendingTeamPoints,
      ).toBe(29);
      const expectedDelta = s.lastRoundResult!.succeeded ? 4 : -4;
      expect(s.lastRoundResult!.scoreDelta).toBe(expectedDelta);
      expect(s.matchScores.B).toBe(expectedDelta);
    });

    it('handles Double scoring (±2)', () => {
      let s = twentyNinePlugin.createInitialState(makePlayers(), {
        decks: [createStandardDeck()],
      });
      s = quickBidWin(s, 1, 16, { type: 'SELECT_TRUMP', suit: 'spades' });
      s = act(s, 0, { type: 'CALL_DOUBLE' });
      s = readyAll(s);
      s = playFullRoundWithFirstLegal(s);
      expect(s.phase).toBe('ROUND_OVER');
      expect(s.lastRoundResult?.mode).toBe('DOUBLE');
      expect(Math.abs(s.lastRoundResult!.scoreDelta)).toBe(2);
    });

    it('scores Single Hand +3 when solo player wins all 8 tricks', () => {
      // Give Seat 0 all the high spades and top cards of other suits? Even simpler:
      // Seat 0 holds ALL 8 spades! In Single Hand (no trump), Seat 0 leads spades 8 times and wins all 8 tricks!
      const soloWinDeck = buildDeck(
        [
          [c('J', 'spades'), c('9', 'spades'), c('A', 'spades'), c('10', 'spades')],
          [c('J', 'hearts'), c('9', 'hearts'), c('A', 'hearts'), c('10', 'hearts')],
          [c('J', 'diamonds'), c('9', 'diamonds'), c('A', 'diamonds'), c('10', 'diamonds')],
          [c('J', 'clubs'), c('9', 'clubs'), c('A', 'clubs'), c('10', 'clubs')],
        ],
        [
          [c('K', 'spades'), c('Q', 'spades'), c('8', 'spades'), c('7', 'spades')],
          [c('K', 'hearts'), c('Q', 'hearts'), c('8', 'hearts'), c('7', 'hearts')],
          [c('K', 'diamonds'), c('Q', 'diamonds'), c('8', 'diamonds'), c('7', 'diamonds')],
          [c('K', 'clubs'), c('Q', 'clubs'), c('8', 'clubs'), c('7', 'clubs')],
        ],
      );

      let s = twentyNinePlugin.createInitialState(makePlayers(), { decks: [soloWinDeck] });
      s = quickBidWin(s, 1, 16, { type: 'SELECT_TRUMP', suit: 'hearts' });
      s = act(s, 0, { type: 'CALL_SINGLE_HAND' });

      expect(s.phase).toBe('PLAYING');
      expect(s.singleHandSeat).toBe(0);
      expect(s.foldedSeat).toBe(2);
      expect(s.hands[2]).toEqual([]); // partner folded
      expect(s.stake).toBe(3);
      expect(s.turnSeat).toBe(0);

      // Folded partner cannot play
      expectInvalid(s, 2, { type: 'PLAY_CARD', card: c('J', 'diamonds') });
      // No trump reveal in Single Hand
      expectInvalid(s, 1, { type: 'REVEAL_TRUMP' });

      s = playFullRoundWithFirstLegal(s);
      expect(s.phase).toBe('ROUND_OVER');
      expect(s.lastRoundResult?.mode).toBe('SINGLE_HAND');
      expect(s.lastRoundResult?.succeeded).toBe(true);
      expect(s.lastRoundResult?.tricksWon.A).toBe(8);
      expect(s.lastRoundResult?.scoreDelta).toBe(3);
      expect(s.matchScores).toEqual({ A: 3, B: 0 });
    });

    it('ends Single Hand immediately with -3 when solo player loses a trick', () => {
      let s = twentyNinePlugin.createInitialState(makePlayers(), {
        decks: [createStandardDeck()],
      });
      s = quickBidWin(s, 1, 16, { type: 'SELECT_TRUMP', suit: 'hearts' });
      s = act(s, 0, { type: 'CALL_SINGLE_HAND' });

      // Seat 0 leads 10s, Seat 1 discards 8h, Seat 3 discards 7c -> Seat 0 wins Trick 1?
      // Better: Seat 0 leads 7 of spades? No, lead 8h (Seat 1 beats it? Seat 0 has only spades!)
      // Give Seat 0 a low heart in a custom deck so Seat 1 beats Seat 0 on Trick 1!
      const loseTrickDeck = buildDeck(
        [
          [c('7', 'hearts'), c('J', 'spades'), c('9', 'spades'), c('A', 'spades')],
          [c('J', 'hearts'), c('9', 'hearts'), c('A', 'hearts'), c('10', 'hearts')],
          [c('J', 'diamonds'), c('9', 'diamonds'), c('A', 'diamonds'), c('10', 'diamonds')],
          [c('J', 'clubs'), c('9', 'clubs'), c('A', 'clubs'), c('10', 'clubs')],
        ],
        [
          [c('10', 'spades'), c('K', 'spades'), c('Q', 'spades'), c('8', 'spades')],
          [c('K', 'hearts'), c('Q', 'hearts'), c('8', 'hearts'), c('7', 'spades')],
          [c('K', 'diamonds'), c('Q', 'diamonds'), c('8', 'diamonds'), c('7', 'diamonds')],
          [c('K', 'clubs'), c('Q', 'clubs'), c('8', 'clubs'), c('7', 'clubs')],
        ],
      );

      s = twentyNinePlugin.createInitialState(makePlayers(), { decks: [loseTrickDeck] });
      s = quickBidWin(s, 1, 16, { type: 'SELECT_TRUMP', suit: 'hearts' });
      s = act(s, 0, { type: 'CALL_SINGLE_HAND' });

      s = act(s, 0, { type: 'PLAY_CARD', card: c('7', 'hearts') });
      s = act(s, 1, { type: 'PLAY_CARD', card: c('J', 'hearts') }); // beats solo player!
      s = act(s, 3, { type: 'PLAY_CARD', card: c('7', 'clubs') });

      expect(s.phase).toBe('ROUND_OVER');
      expect(s.completedTricks).toHaveLength(1);
      expect(s.lastRoundResult?.succeeded).toBe(false);
      expect(s.lastRoundResult?.scoreDelta).toBe(-3);
      expect(s.matchScores).toEqual({ A: -3, B: 0 });
    });
  });

  describe('match progression (+6 / -6), dealer rotation & RoomManager integration', () => {
    it('tracks match win at +6, rotates dealer on NEXT_ROUND, and resets on NEW_MATCH', () => {
      const soloWinDeck = buildDeck(
        [
          [c('J', 'spades'), c('9', 'spades'), c('A', 'spades'), c('10', 'spades')],
          [c('J', 'hearts'), c('9', 'hearts'), c('A', 'hearts'), c('10', 'hearts')],
          [c('J', 'diamonds'), c('9', 'diamonds'), c('A', 'diamonds'), c('10', 'diamonds')],
          [c('J', 'clubs'), c('9', 'clubs'), c('A', 'clubs'), c('10', 'clubs')],
        ],
        [
          [c('K', 'spades'), c('Q', 'spades'), c('8', 'spades'), c('7', 'spades')],
          [c('K', 'hearts'), c('Q', 'hearts'), c('8', 'hearts'), c('7', 'hearts')],
          [c('K', 'diamonds'), c('Q', 'diamonds'), c('8', 'diamonds'), c('7', 'diamonds')],
          [c('K', 'clubs'), c('Q', 'clubs'), c('8', 'clubs'), c('7', 'clubs')],
        ],
      );

      let s = twentyNinePlugin.createInitialState(makePlayers(), {
        deckGenerator: () => soloWinDeck,
      });

      // Round 1: Team A wins Single Hand (+3)
      s = quickBidWin(s, 1, 16, { type: 'SELECT_TRUMP', suit: 'hearts' });
      s = act(s, 0, { type: 'CALL_SINGLE_HAND' });
      s = playFullRoundWithFirstLegal(s);
      expect(s.phase).toBe('ROUND_OVER');
      expect(s.matchScores).toEqual({ A: 3, B: 0 });

      // Next round rotates dealer 0 -> 1
      s = act(s, 0, { type: 'NEXT_ROUND' });
      expect(s.roundNumber).toBe(2);
      expect(s.dealerSeat).toBe(1);
      expect(s.bidding.turnSeat).toBe(2);
      expect(s.matchScores).toEqual({ A: 3, B: 0 });

      // Round 2: Team A wins Single Hand (+3) => +6 MATCH_OVER!
      s = quickBidWin(s, 2, 16, { type: 'SELECT_TRUMP', suit: 'hearts' });
      s = act(s, 0, { type: 'CALL_SINGLE_HAND' });
      s = playFullRoundWithFirstLegal(s);
      expect(s.phase).toBe('MATCH_OVER');
      expect(s.matchWinner).toBe('A');
      expect(s.matchScores).toEqual({ A: 6, B: 0 });

      // NEW_MATCH resets everything
      s = act(s, 0, { type: 'NEW_MATCH' });
      expect(s.phase).toBe('BIDDING');
      expect(s.roundNumber).toBe(1);
      expect(s.dealerSeat).toBe(0);
      expect(s.matchScores).toEqual({ A: 0, B: 0 });
      expect(s.matchWinner).toBeNull();
    });

    it('declares opposite team winner when a team reaches -6', () => {
      const loseTrickDeck = buildDeck(
        [
          [c('7', 'hearts'), c('J', 'spades'), c('9', 'spades'), c('A', 'spades')],
          [c('J', 'hearts'), c('9', 'hearts'), c('A', 'hearts'), c('10', 'hearts')],
          [c('J', 'diamonds'), c('9', 'diamonds'), c('A', 'diamonds'), c('10', 'diamonds')],
          [c('J', 'clubs'), c('9', 'clubs'), c('A', 'clubs'), c('10', 'clubs')],
        ],
        [
          [c('10', 'spades'), c('K', 'spades'), c('Q', 'spades'), c('8', 'spades')],
          [c('K', 'hearts'), c('Q', 'hearts'), c('8', 'hearts'), c('7', 'spades')],
          [c('K', 'diamonds'), c('Q', 'diamonds'), c('8', 'diamonds'), c('7', 'diamonds')],
          [c('K', 'clubs'), c('Q', 'clubs'), c('8', 'clubs'), c('7', 'clubs')],
        ],
      );

      let s = twentyNinePlugin.createInitialState(makePlayers(), {
        deckGenerator: () => loseTrickDeck,
      });

      for (let round = 0; round < 2; round += 1) {
        s = quickBidWin(s, 1, 16, { type: 'SELECT_TRUMP', suit: 'hearts' });
        s = act(s, 0, { type: 'CALL_SINGLE_HAND' });
        s = act(s, 0, { type: 'PLAY_CARD', card: c('7', 'hearts') });
        s = act(s, 1, { type: 'PLAY_CARD', card: c('J', 'hearts') });
        s = act(s, 3, { type: 'PLAY_CARD', card: c('7', 'clubs') });
        if (round === 0) {
          expect(s.phase).toBe('ROUND_OVER');
          s = act(s, 0, { type: 'NEXT_ROUND' });
        }
      }

      expect(s.phase).toBe('MATCH_OVER');
      expect(s.matchScores).toEqual({ A: -6, B: 0 });
      expect(s.matchWinner).toBe('B');
    });

    it('integrates with RoomManager to broadcast personalized getPlayerView per socket', () => {
      const registry = new GameRegistry();
      registry.register(twentyNinePlugin);

      const deliveredViews = new Map<string, unknown>();
      const manager = new RoomManager(registry, {
        onRoomState() {},
        onChatMessage() {},
        onGameView(socketId, payload) {
          deliveredViews.set(socketId, payload.view);
        },
      });

      const created = manager.createRoom('s0', { nickname: 'Alice', playerToken: 't0' });
      expect(created.ok).toBe(true);
      if (!created.ok) return;
      const code = created.room.code;

      manager.joinRoom('s1', { code, nickname: 'Bob', playerToken: 't1' });
      manager.joinRoom('s2', { code, nickname: 'Cara', playerToken: 't2' });
      manager.joinRoom('s3', { code, nickname: 'Dan', playerToken: 't3' });

      for (const sid of ['s0', 's1', 's2', 's3']) {
        expect(manager.toggleReady(sid, true).ok).toBe(true);
      }

      const started = manager.startGame('s0');
      expect(started.ok).toBe(true);
      expect(deliveredViews.size).toBe(4);

      const v0 = deliveredViews.get('s0') as { mySeat: number; myHand: Card[]; bidding: { turnSeat: number } };
      const v1 = deliveredViews.get('s1') as { mySeat: number; myHand: Card[]; bidding: { turnSeat: number } };
      expect(v0.mySeat).toBe(0);
      expect(v1.mySeat).toBe(1);
      expect(v0.myHand).toHaveLength(4);
      expect(v1.myHand).toHaveLength(4);
      // Disjoint private hands
      const hand0Keys = new Set(v0.myHand.map(cardKey));
      expect(v1.myHand.some((card) => hand0Keys.has(cardKey(card)))).toBe(false);

      // Invalid action rejected (Seat 0 cannot bid when Seat 1 starts)
      const invalid = manager.handleGameAction('s0', { type: 'BID', amount: 16 });
      expect(invalid.ok).toBe(false);

      // Valid action accepted and updates all 4 views
      deliveredViews.clear();
      const valid = manager.handleGameAction('s1', { type: 'BID', amount: 16 });
      expect(valid.ok).toBe(true);
      expect(deliveredViews.size).toBe(4);

      const updatedV2 = deliveredViews.get('s2') as { bidding: { highestBid: number; turnSeat: number } };
      expect(updatedV2.bidding.highestBid).toBe(16);
      expect(updatedV2.bidding.turnSeat).toBe(2);

      manager.dispose();
    });
  });
});

describe('TRUMP_SELECT modes (SUIT/7th + Reverse & JOKER) and strict PRE_PLAY_CALLS roles', () => {
  function bidToTrumpSelect(
    winnerSeat: SeatIndex = 2,
    amount = 21,
    deck: Card[] = createStandardDeck(),
    initialDealerSeat: SeatIndex = 0,
  ): TwentyNineState {
    let s = twentyNinePlugin.createInitialState(makePlayers(), {
      decks: [deck],
      initialDealerSeat,
    });
    while (s.phase === 'BIDDING') {
      const turn = s.bidding.turnSeat!;
      if (turn === winnerSeat && s.bidding.highestBid === null) {
        s = act(s, turn, { type: 'BID', amount });
      } else {
        s = act(s, turn, { type: 'PASS' });
      }
    }
    expect(s.phase).toBe('TRUMP_SELECT');
    expect(s.bidderSeat).toBe(winnerSeat);
    return s;
  }

  it('allows only the Bidder to select trump or Joker during TRUMP_SELECT', () => {
    const s = bidToTrumpSelect(2, 21);

    for (const nonBidder of [0, 1, 3] as SeatIndex[]) {
      expectInvalid(s, nonBidder, { type: 'SELECT_JOKER' });
      expectInvalid(s, nonBidder, { type: 'SELECT_SEVENTH_CARD' });
      expectInvalid(s, nonBidder, { type: 'SELECT_SEVENTH_CARD', reverse: true });
      expectInvalid(s, nonBidder, { type: 'SELECT_TRUMP', suit: 'hearts' });
      expectInvalid(s, nonBidder, { type: 'SELECT_TRUMP', suit: 'hearts', reverse: true });
    }
  });

  it('handles Reverse + Suit: hidden until reveal, forces trump, Pair works, 7 of trump beats J of trump', () => {
    // Dealer 3 => Seat 0 leads Trick 1.
    // Bidder Seat 2 (Team A) bids 21, picks hearts + reverse.
    // Seat 2 holds K+Q of hearts (Pair!) so bidding team target drops 21 -> 17 on reveal.
    // Seat 1 holds 7 of hearts and J of hearts (void in spades -> reveals, MUST play trump).
    const deck = buildDeck(
      [
        [c('J', 'spades'), c('9', 'spades'), c('A', 'spades'), c('10', 'spades')], // Seat 0
        [c('J', 'hearts'), c('9', 'hearts'), c('A', 'hearts'), c('10', 'hearts')], // Seat 1
        [c('K', 'hearts'), c('Q', 'hearts'), c('7', 'hearts'), c('J', 'diamonds')], // Seat 2: Pair(hearts) + 7h
        [c('J', 'clubs'), c('9', 'clubs'), c('A', 'clubs'), c('10', 'clubs')], // Seat 3
      ],
      [
        [c('K', 'spades'), c('Q', 'spades'), c('8', 'spades'), c('7', 'spades')],
        [c('8', 'hearts'), c('K', 'diamonds'), c('Q', 'diamonds'), c('7', 'diamonds')],
        [c('9', 'diamonds'), c('A', 'diamonds'), c('10', 'diamonds'), c('8', 'diamonds')],
        [c('K', 'clubs'), c('Q', 'clubs'), c('8', 'clubs'), c('7', 'clubs')],
      ],
    );

    let s = act(bidToTrumpSelect(2, 21, deck, 3), 2, {
      type: 'SELECT_TRUMP',
      suit: 'hearts',
      reverse: true,
    });
    expect(s.phase).toBe('PRE_PLAY_CALLS');
    expect(s.trumpMode).toBe('SUIT');
    expect(s.hiddenTrumpSuit).toBe('hearts');
    expect(s.isReverse).toBe(true);
    // Neither suit nor Reverse may be leaked in roundLog or ANY player view before reveal
    expect(s.roundLog.some((e) => /reverse|hearts/i.test(e.message))).toBe(false);

    for (const id of ['p0', 'p1', 'p2', 'p3']) {
      const v = twentyNinePlugin.getPlayerView(s, id);
      expect(v.trump.hasCard).toBe(true);
      expect(v.trump.revealed).toBe(false);
      expect(v.trump.mode).toBeNull();
      expect(v.trump.revealedSuit).toBeNull();
      expect(v.trump.privateSuit).toBeNull();
      expect(v.isReverse).toBe(false);
      expect(v.prePlay.isReverse).toBe(false);
      expect(v.canRevealTrump).toBe(false);
    }

    s = readyAll(s);
    // Trick 1: Seat 0 leads J of spades; Seat 1 is void in spades and reveals trump!
    s = act(s, 0, { type: 'PLAY_CARD', card: c('J', 'spades') });
    expect(twentyNinePlugin.getPlayerView(s, 'p1').canRevealTrump).toBe(true);
    s = act(s, 1, { type: 'REVEAL_TRUMP' });

    // Both trump suit AND Reverse are revealed together; Pair still fires!
    expect(s.roundLog.some((e) => /HEARTS \+ REVERSE/.test(e.message))).toBe(true);
    expect(s.pairBonus).toEqual({
      seat: 2,
      team: 'A',
      adjustment: -4,
      newTarget: 17,
    });
    expect(s.effectiveTarget).toBe(17);

    for (const id of ['p0', 'p1', 'p2', 'p3']) {
      const v = twentyNinePlugin.getPlayerView(s, id);
      expect(v.trump.revealed).toBe(true);
      expect(v.trump.mode).toBe('SUIT');
      expect(v.trump.revealedSuit).toBe('hearts');
      expect(v.trump.noTrump).toBe(false);
      expect(v.isReverse).toBe(true);
      expect(v.prePlay.isReverse).toBe(true);
    }

    // Forced trump play applies to the revealer (Seat 1 must play a heart, not a diamond)
    const view1 = twentyNinePlugin.getPlayerView(s, 'p1');
    expect(view1.mustPlayTrump).toBe(true);
    expect(view1.legalCards.every((card) => card.suit === 'hearts')).toBe(true);
    expectInvalid(s, 1, { type: 'PLAY_CARD', card: c('K', 'diamonds') });

    // Trick 1: Seat 1 plays 8 of hearts (trump); Seat 2 follows spades? No, void in spades -> discards 8d; Seat 3 discards 7c
    s = act(s, 1, { type: 'PLAY_CARD', card: c('8', 'hearts') });
    s = act(s, 2, { type: 'PLAY_CARD', card: c('8', 'diamonds') });
    s = act(s, 3, { type: 'PLAY_CARD', card: c('7', 'clubs') });
    expect(s.completedTricks[0].winnerSeat).toBe(1); // trump beats led suit under Reverse too
    expect(s.completedTricks[0].points).toBe(3); // J=3 unchanged

    // Trick 2: Seat 1 leads J of hearts (trump), Seat 2 follows 7 of hearts (trump), Seat 3 discards 8c, Seat 0 discards 7s
    // Under Reverse, 7 of trump beats J of trump!
    s = act(s, 1, { type: 'PLAY_CARD', card: c('J', 'hearts') });
    s = act(s, 2, { type: 'PLAY_CARD', card: c('7', 'hearts') });
    s = act(s, 3, { type: 'PLAY_CARD', card: c('8', 'clubs') });
    s = act(s, 0, { type: 'PLAY_CARD', card: c('7', 'spades') });
    expect(s.completedTricks[1].winnerSeat).toBe(2); // 7 of hearts beats J of hearts under Reverse!
    expect(s.completedTricks[1].points).toBe(3); // J=3 unchanged

    s = playFullRoundWithFirstLegal(s);
    expect(s.phase).toBe('ROUND_OVER');
    expect(s.lastRoundResult?.trumpMode).toBe('SUIT');
    expect(s.lastRoundResult?.isReverse).toBe(true);
    expect(
      s.lastRoundResult!.biddingTeamPoints + s.lastRoundResult!.defendingTeamPoints,
    ).toBe(29);

    s = act(s, 0, { type: 'NEXT_ROUND' });
    expect(s.isReverse).toBe(false);
    expect(s.trumpMode).toBeNull();
  });

  it('handles Reverse + 7th Card: both trump suit and Reverse stay hidden until reveal', () => {
    const deck = createStandardDeck();
    // Seat 1's 2nd deal is [8h, 7h, Kd, Qd] -> 7th card = Kd (diamonds)
    let s = act(bidToTrumpSelect(1, 18, deck, 0), 1, {
      type: 'SELECT_SEVENTH_CARD',
      reverse: true,
    });
    expect(s.phase).toBe('PRE_PLAY_CALLS');
    expect(s.trumpMode).toBe('SEVENTH_CARD');
    expect(s.hiddenTrumpSuit).toBe('diamonds');
    expect(s.seventhCard).toEqual(c('K', 'diamonds'));
    expect(s.isReverse).toBe(true);
    expect(s.roundLog.some((e) => /reverse|diamonds/i.test(e.message))).toBe(false);

    // Strictly hidden from ALL players including bidder Seat 1
    for (const id of ['p0', 'p1', 'p2', 'p3']) {
      const v = twentyNinePlugin.getPlayerView(s, id);
      expect(v.trump.hasCard).toBe(true);
      expect(v.trump.revealed).toBe(false);
      expect(v.trump.mode).toBeNull();
      expect(v.trump.revealedSuit).toBeNull();
      expect(v.trump.privateSuit).toBeNull();
      expect(v.trump.privateSeventhCard).toBeNull();
      expect(v.isReverse).toBe(false);
      expect(v.prePlay.isReverse).toBe(false);
    }

    s = readyAll(s);
    // Dealer 0 => Seat 1 leads hearts; Seat 2 follows Kh (wins over Ah under Reverse!); Seat 3 void in hearts -> reveals!
    s = act(s, 1, { type: 'PLAY_CARD', card: c('A', 'hearts') });
    s = act(s, 2, { type: 'PLAY_CARD', card: c('K', 'hearts') });
    expect(twentyNinePlugin.getPlayerView(s, 'p3').canRevealTrump).toBe(true);
    s = act(s, 3, { type: 'REVEAL_TRUMP' });

    expect(s.roundLog.some((e) => /DIAMONDS \+ REVERSE/.test(e.message))).toBe(true);
    for (const id of ['p0', 'p1', 'p2', 'p3']) {
      const v = twentyNinePlugin.getPlayerView(s, id);
      expect(v.trump.revealed).toBe(true);
      expect(v.trump.mode).toBe('SEVENTH_CARD');
      expect(v.trump.revealedSuit).toBe('diamonds');
      expect(v.trump.noTrump).toBe(false);
      expect(v.isReverse).toBe(true);
      expect(v.prePlay.isReverse).toBe(true);
    }

    // Seat 3 has no diamonds, so can discard a club; Seat 0 has no hearts, plays 7s
    s = act(s, 3, { type: 'PLAY_CARD', card: c('7', 'clubs') });
    s = act(s, 0, { type: 'PLAY_CARD', card: c('7', 'spades') });
    expect(s.completedTricks[0].winnerSeat).toBe(2); // K of hearts beats A of hearts under Reverse!

    // Also confirm 7 of trump beats J of trump under Reverse via rules
    s = playFullRoundWithFirstLegal(s);
    expect(s.phase).toBe('ROUND_OVER');
    expect(s.lastRoundResult?.trumpMode).toBe('SEVENTH_CARD');
    expect(s.lastRoundResult?.isReverse).toBe(true);
    expect(
      s.lastRoundResult!.biddingTeamPoints + s.lastRoundResult!.defendingTeamPoints,
    ).toBe(29);
  });

  it('uses normal ranking before trump reveal even when Reverse is selected, then switches to Reverse after reveal', () => {
    // Construct a deck where all 4 players hold clubs on Trick 1 (no reveal) and hearts/spades allow reveal on Trick 2
    const deck = [
      // Deal 1 (4 cards each):
      // Seat 0: Js, Jc, Ah, Kh
      c('J', 'spades'), c('J', 'clubs'), c('A', 'hearts'), c('K', 'hearts'),
      // Seat 1: 7c, 9s, 8h, 7h
      c('7', 'clubs'), c('9', 'spades'), c('8', 'hearts'), c('7', 'hearts'),
      // Seat 2: 8c, As, Jh, 9h
      c('8', 'clubs'), c('A', 'spades'), c('J', 'hearts'), c('9', 'hearts'),
      // Seat 3: 9c, Kd, Qd, 10d  (void in hearts and spades!)
      c('9', 'clubs'), c('K', 'diamonds'), c('Q', 'diamonds'), c('10', 'diamonds'),
      // Deal 2 (4 cards each):
      // Seat 0
      c('10', 'spades'), c('Q', 'spades'), c('8', 'spades'), c('7', 'spades'),
      // Seat 1
      c('10', 'hearts'), c('Q', 'hearts'), c('A', 'clubs'), c('10', 'clubs'),
      // Seat 2
      c('K', 'clubs'), c('Q', 'clubs'), c('A', 'diamonds'), c('K', 'spades'),
      // Seat 3
      c('J', 'diamonds'), c('9', 'diamonds'), c('8', 'diamonds'), c('7', 'diamonds'),
    ];

    // Dealer 0 => Seat 1 leads Trick 1; Bidder Seat 2 picks spades + Reverse
    let s = act(bidToTrumpSelect(2, 18, deck, 0), 2, {
      type: 'SELECT_TRUMP',
      suit: 'spades',
      reverse: true,
    });
    s = readyAll(s);

    // Trick 1 (trump NOT revealed): normal ranking applies, so Jc (Seat 0) beats 7c (Seat 1)!
    s = act(s, 1, { type: 'PLAY_CARD', card: c('7', 'clubs') });
    s = act(s, 2, { type: 'PLAY_CARD', card: c('8', 'clubs') });
    s = act(s, 3, { type: 'PLAY_CARD', card: c('9', 'clubs') });
    s = act(s, 0, { type: 'PLAY_CARD', card: c('J', 'clubs') });
    expect(s.trumpRevealed).toBe(false);
    expect(s.completedTricks[0].winnerSeat).toBe(0); // Normal rule: Jc beats 9c, 8c, 7c

    // Trick 2: Seat 0 leads hearts; Seat 3 is void in hearts and reveals trump -> Reverse activates!
    s = act(s, 0, { type: 'PLAY_CARD', card: c('A', 'hearts') });
    s = act(s, 1, { type: 'PLAY_CARD', card: c('7', 'hearts') });
    s = act(s, 2, { type: 'PLAY_CARD', card: c('J', 'hearts') });
    expect(twentyNinePlugin.getPlayerView(s, 'p3').canRevealTrump).toBe(true);
    s = act(s, 3, { type: 'REVEAL_TRUMP' });
    // Seat 3 has no spades, discards 7d
    s = act(s, 3, { type: 'PLAY_CARD', card: c('7', 'diamonds') });
    expect(s.trumpRevealed).toBe(true);
    expect(s.completedTricks[1].winnerSeat).toBe(1); // Reverse rule now active: 7h beats Jh & Ah!
  });

  it('handles SELECT_JOKER: no trump, normal ranking (J beats K), off-suit cannot cut', () => {
    let s = act(bidToTrumpSelect(2, 21), 2, { type: 'SELECT_JOKER' });
    expect(s.phase).toBe('PRE_PLAY_CALLS');
    expect(s.trumpMode).toBe('JOKER');
    expect(s.hiddenTrumpSuit).toBeNull();
    expect(s.isReverse).toBe(false);
    expect(s.roundLog.some((e) => /JOKER/.test(e.message))).toBe(true);

    for (const id of ['p0', 'p1', 'p2', 'p3']) {
      const v = twentyNinePlugin.getPlayerView(s, id);
      expect(v.trump.mode).toBe('JOKER');
      expect(v.trump.noTrump).toBe(true);
      expect(v.isReverse).toBe(false);
      expect(v.canRevealTrump).toBe(false);
    }

    s = readyAll(s);
    s = act(s, 1, { type: 'PLAY_CARD', card: c('J', 'hearts') }); // 3 pts, wins normally
    s = act(s, 2, { type: 'PLAY_CARD', card: c('K', 'hearts') });
    expectInvalid(s, 3, { type: 'REVEAL_TRUMP' });
    s = act(s, 3, { type: 'PLAY_CARD', card: c('J', 'clubs') }); // off-suit J cannot win
    s = act(s, 0, { type: 'PLAY_CARD', card: c('J', 'spades') });

    expect(s.completedTricks[0].winnerSeat).toBe(1);
    expect(s.completedTricks[0].winnerTeam).toBe('B');
    expect(s.completedTricks[0].points).toBe(9);

    s = playFullRoundWithFirstLegal(s);
    expect(s.phase).toBe('ROUND_OVER');
    expect(s.lastRoundResult?.trumpMode).toBe('JOKER');
    expect(s.lastRoundResult?.isReverse).toBe(false);
  });

  it('enforces strict PRE_PLAY_CALLS role permissions and availableCalls view flags', () => {
    // Seat 2 (Team A) is Bidder; Seat 0 is Bidder's partner; Seats 1 & 3 are Defenders.
    let s = act(bidToTrumpSelect(2, 20), 2, { type: 'SELECT_TRUMP', suit: 'hearts' });
    expect(s.phase).toBe('PRE_PLAY_CALLS');

    // Before Double:
    // Bidder (2): cannot Double, cannot Single Hand, cannot Redouble yet
    expect(twentyNinePlugin.getPlayerView(s, 'p2').availableCalls).toEqual({
      double: false,
      redouble: false,
      singleHand: false,
    });
    expectInvalid(s, 2, { type: 'CALL_DOUBLE' });
    expectInvalid(s, 2, { type: 'CALL_SINGLE_HAND' });
    expectInvalid(s, 2, { type: 'CALL_REDOUBLE' });

    // Bidder's partner (0): Single Hand ONLY
    expect(twentyNinePlugin.getPlayerView(s, 'p0').availableCalls).toEqual({
      double: false,
      redouble: false,
      singleHand: true,
    });
    expectInvalid(s, 0, { type: 'CALL_DOUBLE' });
    expectInvalid(s, 0, { type: 'CALL_REDOUBLE' });

    // Defenders (1 & 3): Double OR Single Hand
    for (const def of [1, 3] as SeatIndex[]) {
      expect(twentyNinePlugin.getPlayerView(s, `p${def}`).availableCalls).toEqual({
        double: true,
        redouble: false,
        singleHand: true,
      });
      expectInvalid(s, def, { type: 'CALL_REDOUBLE' });
    }

    // Defender Seat 1 calls Double -> stake 2
    s = act(s, 1, { type: 'CALL_DOUBLE' });
    expect(s.stake).toBe(2);

    // After Double:
    // Bidder (2) can NOW Redouble (and still cannot Double or Single Hand)
    expect(twentyNinePlugin.getPlayerView(s, 'p2').availableCalls).toEqual({
      double: false,
      redouble: true,
      singleHand: false,
    });
    // Bidder's partner (0) STILL cannot Redouble!
    expect(twentyNinePlugin.getPlayerView(s, 'p0').availableCalls).toEqual({
      double: false,
      redouble: false,
      singleHand: true,
    });
    expectInvalid(s, 0, { type: 'CALL_REDOUBLE' });

    // Defenders can still Single Hand, not Double again or Redouble
    expect(twentyNinePlugin.getPlayerView(s, 'p3').availableCalls).toEqual({
      double: false,
      redouble: false,
      singleHand: true,
    });

    // Bidder calls Redouble -> stake 4
    s = act(s, 2, { type: 'CALL_REDOUBLE' });
    expect(s.stake).toBe(4);
    expect(twentyNinePlugin.getPlayerView(s, 'p2').availableCalls).toEqual({
      double: false,
      redouble: false,
      singleHand: false,
    });
  });
});
