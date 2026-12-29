import type { SeatIndex, TeamId } from '../types.js';

export const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'] as const;
export type Suit = (typeof SUITS)[number];

export const RANKS = ['J', '9', 'A', '10', 'K', 'Q', '8', '7'] as const;
export type Rank = (typeof RANKS)[number];

export interface Card {
  suit: Suit;
  rank: Rank;
}

export type TwentyNinePhase =
  | 'DEAL_1'
  | 'BIDDING'
  | 'TRUMP_SELECT'
  | 'DEAL_2'
  | 'PRE_PLAY_CALLS'
  | 'PLAYING'
  | 'ROUND_OVER'
  | 'MATCH_OVER';

export type TrumpSelectionMode = 'SUIT' | 'SEVENTH_CARD' | 'JOKER';

export type TwentyNineAction =
  | { type: 'BID'; amount: number }
  | { type: 'PASS' }
  | { type: 'SELECT_TRUMP'; suit: Suit; reverse?: boolean }
  | { type: 'SELECT_SEVENTH_CARD'; reverse?: boolean }
  | { type: 'SELECT_JOKER' }
  | { type: 'CALL_DOUBLE' }
  | { type: 'CALL_REDOUBLE' }
  | { type: 'CALL_SINGLE_HAND' }
  | { type: 'READY_FOR_PLAY' }
  | { type: 'REVEAL_TRUMP' }
  | { type: 'PLAY_CARD'; card: Card }
  | { type: 'NEXT_ROUND' }
  | { type: 'NEW_MATCH' };

export interface TrickPlay {
  seat: SeatIndex;
  playerId: string;
  card: Card;
}

export interface TrickState {
  trickNumber: number;
  ledSuit: Suit | null;
  plays: TrickPlay[];
}

export interface CompletedTrick {
  trickNumber: number;
  ledSuit: Suit;
  plays: TrickPlay[];
  winnerSeat: SeatIndex;
  winnerTeam: TeamId;
  points: number;
}

export interface PairBonusInfo {
  seat: SeatIndex;
  team: TeamId;
  adjustment: -4 | 4;
  newTarget: number;
}

export interface GameLogEntry {
  id: number;
  roundNumber: number;
  message: string;
}

export interface TwentyNinePlayerPublicInfo {
  playerId: string;
  nickname: string;
  seat: SeatIndex;
  team: TeamId;
  cardCount: number;
  isDealer: boolean;
  isBidder: boolean;
  isFolded: boolean;
}

export interface TwentyNineBiddingView {
  turnSeat: SeatIndex | null;
  highestBid: number | null;
  highestBidderSeat: SeatIndex | null;
  holderSeat: SeatIndex | null;
  challengerSeat: SeatIndex | null;
  passedSeats: SeatIndex[];
  minValidBid: number;
  canMatch: boolean;
}

export interface TwentyNinePrePlayView {
  stake: 1 | 2 | 3 | 4;
  doubledBySeat: SeatIndex | null;
  redoubledBySeat: SeatIndex | null;
  singleHandSeat: SeatIndex | null;
  isReverse: boolean;
  readySeats: SeatIndex[];
}

export interface TwentyNineTrumpView {
  mode: TrumpSelectionMode | null;
  /** True when a trump/mode card is placed on the table (hides which mode until reveal). */
  hasCard: boolean;
  /** True for JOKER rounds and Single Hand: nothing to reveal, no trump suit. */
  noTrump: boolean;
  revealed: boolean;
  revealedSuit: Suit | null;
  privateSuit: Suit | null;
  privateSeventhCard: Card | null;
  revealedBySeat: SeatIndex | null;
  pairBonus: PairBonusInfo | null;
}

export interface TwentyNineRoundResult {
  roundNumber: number;
  mode: 'STANDARD' | 'DOUBLE' | 'REDOUBLE' | 'SINGLE_HAND';
  trumpMode: TrumpSelectionMode | null;
  scoringTeam: TeamId;
  bidAmount: number | null;
  effectiveTarget: number | null;
  biddingTeamPoints: number;
  defendingTeamPoints: number;
  lastTrickWinnerTeam: TeamId | null;
  tricksWon: Record<TeamId, number>;
  stake: 1 | 2 | 3 | 4;
  isReverse: boolean;
  scoreDelta: number;
  succeeded: boolean;
  pairBonus: PairBonusInfo | null;
}

export interface TwentyNineAvailableCalls {
  double: boolean;
  redouble: boolean;
  singleHand: boolean;
}

export interface TwentyNinePlayerView {
  gameId: 'twenty-nine';
  phase: TwentyNinePhase;
  roundNumber: number;
  dealerSeat: SeatIndex;
  turnSeat: SeatIndex | null;
  mySeat: SeatIndex | null;
  myTeam: TeamId | null;
  myHand: Card[];
  players: TwentyNinePlayerPublicInfo[];
  bidding: TwentyNineBiddingView;
  bidderSeat: SeatIndex | null;
  bidAmount: number | null;
  effectiveTarget: number | null;
  isReverse: boolean;
  /** Pre-play calls this viewer may make right now (server-validated). */
  availableCalls: TwentyNineAvailableCalls;
  trump: TwentyNineTrumpView;
  prePlay: TwentyNinePrePlayView;
  trickNumber: number;
  trickLeaderSeat: SeatIndex | null;
  currentTrick: TrickState;
  lastCompletedTrick: CompletedTrick | null;
  completedTricksCount: number;
  tricksWon: Record<TeamId, number>;
  roundPoints: Record<TeamId, number>;
  mustPlayTrump: boolean;
  canRevealTrump: boolean;
  legalCards: Card[];
  matchScores: Record<TeamId, number>;
  matchWinner: TeamId | null;
  lastRoundResult: TwentyNineRoundResult | null;
  roundLog: GameLogEntry[];
}
