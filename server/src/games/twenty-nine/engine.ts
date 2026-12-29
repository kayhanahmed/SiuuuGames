import {
  getTeamForSeat,
  type ActionValidationResult,
  type Card,
  type CompletedTrick,
  type GameLogEntry,
  type PairBonusInfo,
  type RoomPlayer,
  type SeatIndex,
  type Suit,
  type TeamId,
  type TrickPlay,
  type TrumpSelectionMode,
  type TwentyNineAction,
  type TwentyNinePhase,
  type TwentyNinePlayerPublicInfo,
  type TwentyNinePlayerView,
  type TwentyNineRoundResult,
} from '@siuuugames/shared';
import {
  cardsEqual,
  createDeck,
  getCardPoints,
  getHandPoints,
  hasFourJacks,
  isValidCard,
  isValidSuit,
  shuffleDeck,
  validateDeck,
} from './deck.js';
import {
  MATCH_TARGET_SCORE,
  MAX_BID,
  MIN_BID,
  SINGLE_HAND_STAKE,
  TRICKS_PER_ROUND,
  computePairAdjustedTarget,
  determineTrickWinner,
  findTrumpPairHolder,
  getBidOrder,
  getLegalCards,
  getPrePlayRole,
  nextActiveSeat,
  nextSeat,
  oppositeTeam,
  partnerSeat,
} from './rules.js';

const ALL_SEATS: readonly SeatIndex[] = [0, 1, 2, 3];
const MAX_CONSECUTIVE_REDEALS = 50;

export interface TwentyNineOptions {
  deckGenerator?: (dealIndex: number) => Card[];
  decks?: Card[][];
  initialDealerSeat?: SeatIndex;
}

interface SeatPlayer {
  playerId: string;
  nickname: string;
  seat: SeatIndex;
  team: TeamId;
}

interface InternalBiddingState {
  bidOrder: [SeatIndex, SeatIndex, SeatIndex, SeatIndex];
  nextCandidateIndex: number;
  holderSeat: SeatIndex | null;
  challengerSeat: SeatIndex | null;
  turnSeat: SeatIndex | null;
  highestBid: number | null;
  highestBidderSeat: SeatIndex | null;
  passedSeats: SeatIndex[];
}

export interface TwentyNineState {
  players: Record<SeatIndex, SeatPlayer>;
  seatByPlayerId: Record<string, SeatIndex>;
  roundNumber: number;
  dealerSeat: SeatIndex;
  matchScores: Record<TeamId, number>;
  matchWinner: TeamId | null;

  dealCount: number;
  currentDeck: Card[];
  deckGenerator?: (dealIndex: number) => Card[];
  presetDecks?: Card[][];

  phase: TwentyNinePhase;
  hands: Record<SeatIndex, Card[]>;
  bidding: InternalBiddingState;

  bidderSeat: SeatIndex | null;
  bidAmount: number | null;
  effectiveTarget: number | null;

  trumpMode: TrumpSelectionMode | null;
  hiddenTrumpSuit: Suit | null;
  seventhCard: Card | null;
  trumpRevealed: boolean;
  trumpRevealedBySeat: SeatIndex | null;
  mustPlayTrumpSeat: SeatIndex | null;
  pairBonus: PairBonusInfo | null;

  stake: 1 | 2 | 3 | 4;
  isReverse: boolean;
  doubledBySeat: SeatIndex | null;
  redoubledBySeat: SeatIndex | null;
  singleHandSeat: SeatIndex | null;
  foldedSeat: SeatIndex | null;
  readySeats: SeatIndex[];

  trickNumber: number;
  trickLeaderSeat: SeatIndex | null;
  turnSeat: SeatIndex | null;
  currentTrick: TrickPlay[];
  completedTricks: CompletedTrick[];
  tricksWon: Record<TeamId, number>;
  roundCardPoints: Record<TeamId, number>;

  lastRoundResult: TwentyNineRoundResult | null;
  roundLog: GameLogEntry[];
  nextLogId: number;
}

function emptyHands(): Record<SeatIndex, Card[]> {
  return { 0: [], 1: [], 2: [], 3: [] };
}

function cloneHands(hands: Record<SeatIndex, Card[]>): Record<SeatIndex, Card[]> {
  return {
    0: hands[0].map((c) => ({ ...c })),
    1: hands[1].map((c) => ({ ...c })),
    2: hands[2].map((c) => ({ ...c })),
    3: hands[3].map((c) => ({ ...c })),
  };
}

function cloneState(state: TwentyNineState): TwentyNineState {
  return {
    ...state,
    players: {
      0: { ...state.players[0] },
      1: { ...state.players[1] },
      2: { ...state.players[2] },
      3: { ...state.players[3] },
    },
    seatByPlayerId: { ...state.seatByPlayerId },
    matchScores: { ...state.matchScores },
    currentDeck: state.currentDeck.map((c) => ({ ...c })),
    hands: cloneHands(state.hands),
    bidding: {
      ...state.bidding,
      bidOrder: [...state.bidding.bidOrder] as [SeatIndex, SeatIndex, SeatIndex, SeatIndex],
      passedSeats: [...state.bidding.passedSeats],
    },
    seventhCard: state.seventhCard ? { ...state.seventhCard } : null,
    pairBonus: state.pairBonus ? { ...state.pairBonus } : null,
    readySeats: [...state.readySeats],
    currentTrick: state.currentTrick.map((p) => ({ ...p, card: { ...p.card } })),
    completedTricks: state.completedTricks.map((t) => ({
      ...t,
      plays: t.plays.map((p) => ({ ...p, card: { ...p.card } })),
    })),
    tricksWon: { ...state.tricksWon },
    roundCardPoints: { ...state.roundCardPoints },
    lastRoundResult: state.lastRoundResult
      ? {
          ...state.lastRoundResult,
          tricksWon: { ...state.lastRoundResult.tricksWon },
          pairBonus: state.lastRoundResult.pairBonus
            ? { ...state.lastRoundResult.pairBonus }
            : null,
        }
      : null,
    roundLog: state.roundLog.map((entry) => ({ ...entry })),
  };
}

function addLog(state: TwentyNineState, message: string): void {
  state.roundLog.push({
    id: state.nextLogId,
    roundNumber: state.roundNumber,
    message,
  });
  state.nextLogId += 1;
}

function drawNextDeck(state: TwentyNineState): Card[] {
  const dealIndex = state.dealCount;
  state.dealCount += 1;

  let deck: Card[];
  if (state.deckGenerator) {
    deck = state.deckGenerator(dealIndex).map((card) => ({ ...card }));
    validateDeck(deck);
  } else if (state.presetDecks && dealIndex < state.presetDecks.length) {
    deck = state.presetDecks[dealIndex].map((card) => ({ ...card }));
    validateDeck(deck);
  } else {
    deck = shuffleDeck(createDeck());
  }

  state.currentDeck = deck;
  return deck;
}

function resetRoundFields(state: TwentyNineState): void {
  state.hands = emptyHands();
  state.bidding = {
    bidOrder: getBidOrder(state.dealerSeat),
    nextCandidateIndex: 0,
    holderSeat: null,
    challengerSeat: null,
    turnSeat: null,
    highestBid: null,
    highestBidderSeat: null,
    passedSeats: [],
  };
  state.bidderSeat = null;
  state.bidAmount = null;
  state.effectiveTarget = null;
  state.trumpMode = null;
  state.hiddenTrumpSuit = null;
  state.seventhCard = null;
  state.trumpRevealed = false;
  state.trumpRevealedBySeat = null;
  state.mustPlayTrumpSeat = null;
  state.pairBonus = null;
  state.stake = 1;
  state.isReverse = false;
  state.doubledBySeat = null;
  state.redoubledBySeat = null;
  state.singleHandSeat = null;
  state.foldedSeat = null;
  state.readySeats = [];
  state.trickNumber = 0;
  state.trickLeaderSeat = null;
  state.turnSeat = null;
  state.currentTrick = [];
  state.completedTricks = [];
  state.tricksWon = { A: 0, B: 0 };
  state.roundCardPoints = { A: 0, B: 0 };
}

function startDealOne(state: TwentyNineState, consecutiveRedeals = 0): void {
  let redeals = consecutiveRedeals;

  while (true) {
    if (redeals > MAX_CONSECUTIVE_REDEALS) {
      throw new Error('Exceeded maximum consecutive auto-redeals.');
    }

    resetRoundFields(state);
    state.phase = 'DEAL_1';
    const deck = drawNextDeck(state);

    for (const seat of ALL_SEATS) {
      state.hands[seat] = deck.slice(seat * 4, seat * 4 + 4).map((c) => ({ ...c }));
    }

    const zeroPointSeat = ALL_SEATS.find((seat) => getHandPoints(state.hands[seat]) === 0);
    if (zeroPointSeat !== undefined) {
      const playerName = state.players[zeroPointSeat].nickname;
      addLog(
        state,
        `Auto-redeal: ${playerName} (Seat ${zeroPointSeat}) had 0 points in the first 4 cards.`,
      );
      redeals += 1;
      continue;
    }

    const firstBidder = state.bidding.bidOrder[0];
    state.phase = 'BIDDING';
    state.bidding.turnSeat = firstBidder;
    state.turnSeat = firstBidder;
    return;
  }
}

function finishBidding(state: TwentyNineState, winnerSeat: SeatIndex, amount: number): void {
  state.bidderSeat = winnerSeat;
  state.bidAmount = amount;
  state.effectiveTarget = amount;
  state.bidding.holderSeat = winnerSeat;
  state.bidding.challengerSeat = null;
  state.bidding.highestBid = amount;
  state.bidding.highestBidderSeat = winnerSeat;
  state.bidding.turnSeat = null;
  state.phase = 'TRUMP_SELECT';
  state.turnSeat = winnerSeat;
  addLog(
    state,
    `${state.players[winnerSeat].nickname} (Seat ${winnerSeat}) won the bid at ${amount}.`,
  );
}

function runDealTwo(state: TwentyNineState): void {
  state.phase = 'DEAL_2';
  const deck = state.currentDeck;
  const bidderSeat = state.bidderSeat;

  if (bidderSeat === null) {
    throw new Error('Cannot run DEAL_2 without a bidder.');
  }

  for (const seat of ALL_SEATS) {
    const secondFour = deck.slice(16 + seat * 4, 16 + seat * 4 + 4).map((c) => ({ ...c }));
    state.hands[seat] = [...state.hands[seat], ...secondFour];
  }

  if (state.trumpMode === 'SEVENTH_CARD') {
    const seventhCard = deck[16 + bidderSeat * 4 + 2];
    state.seventhCard = { ...seventhCard };
    state.hiddenTrumpSuit = seventhCard.suit;
  }

  const zeroPointSeat = ALL_SEATS.find((seat) => getHandPoints(state.hands[seat]) === 0);
  if (zeroPointSeat !== undefined) {
    addLog(
      state,
      `Auto-redeal: ${state.players[zeroPointSeat].nickname} (Seat ${zeroPointSeat}) had 0 points across all 8 cards.`,
    );
    startDealOne(state, 1);
    return;
  }

  const fourJacksSeat = ALL_SEATS.find((seat) => hasFourJacks(state.hands[seat]));
  if (fourJacksSeat !== undefined) {
    addLog(
      state,
      `Auto-redeal: ${state.players[fourJacksSeat].nickname} (Seat ${fourJacksSeat}) held all 4 Jacks.`,
    );
    startDealOne(state, 1);
    return;
  }

  state.phase = 'PRE_PLAY_CALLS';
  state.turnSeat = null;
  state.readySeats = [];
}

function getBiddingLimits(state: TwentyNineState): { minValidBid: number; canMatch: boolean } {
  const { highestBid, holderSeat, challengerSeat, turnSeat } = state.bidding;
  if (highestBid === null) {
    return { minValidBid: MIN_BID, canMatch: false };
  }
  if (turnSeat !== null && turnSeat === holderSeat) {
    return { minValidBid: highestBid, canMatch: true };
  }
  if (turnSeat !== null && turnSeat === challengerSeat) {
    return { minValidBid: highestBid + 1, canMatch: false };
  }
  return { minValidBid: Math.min(MAX_BID, highestBid + 1), canMatch: false };
}

function finalizeRound(
  state: TwentyNineState,
  scoringTeam: TeamId,
  mode: 'STANDARD' | 'DOUBLE' | 'REDOUBLE' | 'SINGLE_HAND',
  succeeded: boolean,
  scoreDelta: number,
  lastTrickWinnerTeam: TeamId | null,
): void {
  const defendingTeam = oppositeTeam(scoringTeam);
  state.matchScores[scoringTeam] += scoreDelta;

  const result: TwentyNineRoundResult = {
    roundNumber: state.roundNumber,
    mode,
    scoringTeam,
    bidAmount: state.bidAmount,
    effectiveTarget: state.effectiveTarget,
    biddingTeamPoints: state.roundCardPoints[scoringTeam],
    defendingTeamPoints: state.roundCardPoints[defendingTeam],
    lastTrickWinnerTeam,
    tricksWon: { ...state.tricksWon },
    stake: state.stake,
    isReverse: state.isReverse,
    trumpMode: state.trumpMode,
    scoreDelta,
    succeeded,
    pairBonus: state.pairBonus ? { ...state.pairBonus } : null,
  };

  state.lastRoundResult = result;
  state.turnSeat = null;
  state.mustPlayTrumpSeat = null;

  if (state.matchScores[scoringTeam] >= MATCH_TARGET_SCORE) {
    state.matchWinner = scoringTeam;
    state.phase = 'MATCH_OVER';
    addLog(state, `Team ${scoringTeam} won the match (${state.matchScores.A} to ${state.matchScores.B}).`);
  } else if (state.matchScores[scoringTeam] <= -MATCH_TARGET_SCORE) {
    const winner = oppositeTeam(scoringTeam);
    state.matchWinner = winner;
    state.phase = 'MATCH_OVER';
    addLog(state, `Team ${winner} won the match (${state.matchScores.A} to ${state.matchScores.B}).`);
  } else {
    state.phase = 'ROUND_OVER';
    const sign = scoreDelta >= 0 ? `+${scoreDelta}` : String(scoreDelta);
    addLog(
      state,
      `Round ${state.roundNumber} over: Team ${scoringTeam} ${succeeded ? 'succeeded' : 'failed'} (${sign}). Match score A: ${state.matchScores.A}, B: ${state.matchScores.B}.`,
    );
  }
}

export function createInitialState(
  players: RoomPlayer[],
  options?: Record<string, unknown>,
): TwentyNineState {
  const seated = players.filter(
    (p): p is RoomPlayer & { seat: SeatIndex } =>
      p.seat === 0 || p.seat === 1 || p.seat === 2 || p.seat === 3,
  );
  if (seated.length !== 4) {
    throw new Error(`29 Card Game requires exactly 4 seated players, got ${seated.length}.`);
  }

  const playerMap = {} as Record<SeatIndex, SeatPlayer>;
  const seatByPlayerId: Record<string, SeatIndex> = {};

  for (const player of seated) {
    if (playerMap[player.seat]) {
      throw new Error(`Duplicate player assigned to seat ${player.seat}.`);
    }
    const team = player.team ?? getTeamForSeat(player.seat);
    playerMap[player.seat] = {
      playerId: player.playerId,
      nickname: player.nickname,
      seat: player.seat,
      team,
    };
    seatByPlayerId[player.playerId] = player.seat;
  }

  const opts = (options ?? {}) as TwentyNineOptions;
  const initialDealer = opts.initialDealerSeat ?? 0;

  const state: TwentyNineState = {
    players: playerMap,
    seatByPlayerId,
    roundNumber: 1,
    dealerSeat: initialDealer,
    matchScores: { A: 0, B: 0 },
    matchWinner: null,

    dealCount: 0,
    currentDeck: [],
    deckGenerator: opts.deckGenerator,
    presetDecks: opts.decks?.map((deck) => deck.map((card) => ({ ...card }))),

    phase: 'DEAL_1',
    hands: emptyHands(),
    bidding: {
      bidOrder: getBidOrder(initialDealer),
      nextCandidateIndex: 0,
      holderSeat: null,
      challengerSeat: null,
      turnSeat: null,
      highestBid: null,
      highestBidderSeat: null,
      passedSeats: [],
    },

    bidderSeat: null,
    bidAmount: null,
    effectiveTarget: null,

    trumpMode: null,
    hiddenTrumpSuit: null,
    seventhCard: null,
    trumpRevealed: false,
    trumpRevealedBySeat: null,
    mustPlayTrumpSeat: null,
    pairBonus: null,

    stake: 1,
    isReverse: false,
    doubledBySeat: null,
    redoubledBySeat: null,
    singleHandSeat: null,
    foldedSeat: null,
    readySeats: [],

    trickNumber: 0,
    trickLeaderSeat: null,
    turnSeat: null,
    currentTrick: [],
    completedTricks: [],
    tricksWon: { A: 0, B: 0 },
    roundCardPoints: { A: 0, B: 0 },

    lastRoundResult: null,
    roundLog: [],
    nextLogId: 1,
  };

  startDealOne(state);
  return state;
}

export function validateAction(
  state: TwentyNineState,
  playerId: string,
  action: TwentyNineAction,
): ActionValidationResult {
  if (typeof action !== 'object' || action === null || typeof action.type !== 'string') {
    return { valid: false, reason: 'Invalid action payload.' };
  }

  const seat = state.seatByPlayerId[playerId];
  if (seat === undefined) {
    return { valid: false, reason: 'You are not seated in this game.' };
  }

  const player = state.players[seat];

  switch (action.type) {
    case 'BID': {
      if (state.phase !== 'BIDDING') {
        return { valid: false, reason: 'Bidding is not active.' };
      }
      if (state.bidding.turnSeat !== seat) {
        return { valid: false, reason: 'It is not your turn to bid.' };
      }
      if (!Number.isInteger(action.amount)) {
        return { valid: false, reason: 'Bid must be a whole number.' };
      }
      const { minValidBid } = getBiddingLimits(state);
      if (action.amount < MIN_BID || action.amount > MAX_BID) {
        return { valid: false, reason: `Bid must be between ${MIN_BID} and ${MAX_BID}.` };
      }
      if (action.amount < minValidBid) {
        return { valid: false, reason: `Bid must be at least ${minValidBid}.` };
      }
      return { valid: true };
    }

    case 'PASS': {
      if (state.phase !== 'BIDDING') {
        return { valid: false, reason: 'Bidding is not active.' };
      }
      if (state.bidding.turnSeat !== seat) {
        return { valid: false, reason: 'It is not your turn to pass.' };
      }
      return { valid: true };
    }

    case 'SELECT_TRUMP': {
      if (state.phase !== 'TRUMP_SELECT') {
        return { valid: false, reason: 'Trump selection is not active.' };
      }
      if (state.bidderSeat !== seat) {
        return { valid: false, reason: 'Only the bidder can select trump.' };
      }
      if (!isValidSuit(action.suit)) {
        return { valid: false, reason: 'Invalid trump suit.' };
      }
      if (action.reverse !== undefined && typeof action.reverse !== 'boolean') {
        return { valid: false, reason: 'Invalid reverse flag.' };
      }
      return { valid: true };
    }

    case 'SELECT_SEVENTH_CARD': {
      if (state.phase !== 'TRUMP_SELECT') {
        return { valid: false, reason: 'Trump selection is not active.' };
      }
      if (state.bidderSeat !== seat) {
        return { valid: false, reason: 'Only the bidder can choose Seventh Card trump.' };
      }
      if (action.reverse !== undefined && typeof action.reverse !== 'boolean') {
        return { valid: false, reason: 'Invalid reverse flag.' };
      }
      return { valid: true };
    }

    case 'CALL_DOUBLE': {
      if (state.phase !== 'PRE_PLAY_CALLS') {
        return { valid: false, reason: 'Double can only be called before Trick 1.' };
      }
      if (state.singleHandSeat !== null) {
        return { valid: false, reason: 'Cannot double a Single Hand.' };
      }
      if (state.doubledBySeat !== null) {
        return { valid: false, reason: 'This round is already doubled.' };
      }
      if (state.bidderSeat === null) {
        return { valid: false, reason: 'No bidder found for this round.' };
      }
      const biddingTeam = state.players[state.bidderSeat].team;
      if (player.team === biddingTeam) {
        return { valid: false, reason: 'Only the defending team can call Double.' };
      }
      return { valid: true };
    }

    case 'CALL_REDOUBLE': {
      if (state.phase !== 'PRE_PLAY_CALLS') {
        return { valid: false, reason: 'Redouble can only be called before Trick 1.' };
      }
      if (state.singleHandSeat !== null) {
        return { valid: false, reason: 'Cannot redouble a Single Hand.' };
      }
      if (state.doubledBySeat === null) {
        return { valid: false, reason: 'Round must be doubled before calling Redouble.' };
      }
      if (state.redoubledBySeat !== null) {
        return { valid: false, reason: 'This round is already redoubled.' };
      }
      if (state.bidderSeat === null) {
        return { valid: false, reason: 'No bidder found for this round.' };
      }
      if (seat !== state.bidderSeat) {
        return { valid: false, reason: 'Only the bidder can call Redouble.' };
      }
      return { valid: true };
    }

    case 'SELECT_JOKER': {
      if (state.phase !== 'TRUMP_SELECT') {
        return { valid: false, reason: 'Trump selection is not active.' };
      }
      if (state.bidderSeat !== seat) {
        return { valid: false, reason: 'Only the bidder can choose Joker.' };
      }
      return { valid: true };
    }

    case 'CALL_SINGLE_HAND': {
      if (state.phase !== 'PRE_PLAY_CALLS') {
        return { valid: false, reason: 'Single Hand can only be called before Trick 1.' };
      }
      if (state.singleHandSeat !== null) {
        return { valid: false, reason: 'Single Hand has already been declared.' };
      }
      if (state.bidderSeat !== null && getPrePlayRole(seat, state.bidderSeat) === 'BIDDER') {
        return { valid: false, reason: 'The bidder cannot call Single Hand.' };
      }
      return { valid: true };
    }

    case 'READY_FOR_PLAY': {
      if (state.phase !== 'PRE_PLAY_CALLS') {
        return { valid: false, reason: 'Pre-play phase is not active.' };
      }
      if (state.readySeats.includes(seat)) {
        return { valid: false, reason: 'You are already ready to play.' };
      }
      return { valid: true };
    }

    case 'REVEAL_TRUMP': {
      if (state.phase !== 'PLAYING') {
        return { valid: false, reason: 'Cannot reveal trump outside of trick play.' };
      }
      if (state.turnSeat !== seat) {
        return { valid: false, reason: 'You can only reveal trump on your turn.' };
      }
      if (state.singleHandSeat !== null) {
        return { valid: false, reason: 'There is no trump in a Single Hand.' };
      }
      if (state.hiddenTrumpSuit === null) {
        return { valid: false, reason: 'There is no trump to reveal this round.' };
      }
      if (state.trumpRevealed) {
        return { valid: false, reason: 'Trump is already revealed.' };
      }
      if (state.currentTrick.length === 0) {
        return { valid: false, reason: 'Cannot reveal trump when leading a trick.' };
      }
      const ledSuit = state.currentTrick[0].card.suit;
      const hasLedSuit = state.hands[seat].some((card) => card.suit === ledSuit);
      if (hasLedSuit) {
        return { valid: false, reason: 'You must follow suit when able instead of revealing trump.' };
      }
      return { valid: true };
    }

    case 'PLAY_CARD': {
      if (state.phase !== 'PLAYING') {
        return { valid: false, reason: 'Trick play is not active.' };
      }
      if (state.foldedSeat === seat) {
        return { valid: false, reason: 'Your hand is folded for Single Hand.' };
      }
      if (state.turnSeat !== seat) {
        return { valid: false, reason: 'It is not your turn to play.' };
      }
      if (!isValidCard(action.card)) {
        return { valid: false, reason: 'Invalid card.' };
      }
      const hand = state.hands[seat];
      const hasCard = hand.some((card) => cardsEqual(card, action.card));
      if (!hasCard) {
        return { valid: false, reason: 'You do not hold that card.' };
      }

      const ledSuit = state.currentTrick.length > 0 ? state.currentTrick[0].card.suit : null;
      const mustPlayTrump = state.mustPlayTrumpSeat === seat;
      const legalCards = getLegalCards(hand, ledSuit, mustPlayTrump, state.hiddenTrumpSuit);
      const isLegal = legalCards.some((card) => cardsEqual(card, action.card));

      if (!isLegal) {
        if (ledSuit !== null && hand.some((card) => card.suit === ledSuit)) {
          return { valid: false, reason: `You must follow suit (${ledSuit}).` };
        }
        if (mustPlayTrump && state.hiddenTrumpSuit !== null) {
          return {
            valid: false,
            reason: `You must play a trump card (${state.hiddenTrumpSuit}) after revealing trump.`,
          };
        }
        return { valid: false, reason: 'Illegal card play.' };
      }

      return { valid: true };
    }

    case 'NEXT_ROUND': {
      if (state.phase !== 'ROUND_OVER') {
        return { valid: false, reason: 'Round is not over yet.' };
      }
      return { valid: true };
    }

    case 'NEW_MATCH': {
      if (state.phase !== 'MATCH_OVER') {
        return { valid: false, reason: 'Match is not over yet.' };
      }
      return { valid: true };
    }

    default:
      return { valid: false, reason: 'Unknown action type.' };
  }
}

export function applyAction(
  prevState: TwentyNineState,
  playerId: string,
  action: TwentyNineAction,
): TwentyNineState {
  const validation = validateAction(prevState, playerId, action);
  if (!validation.valid) {
    throw new Error(validation.reason ?? 'Invalid 29 action.');
  }

  const state = cloneState(prevState);
  const seat = state.seatByPlayerId[playerId];
  const player = state.players[seat];

  switch (action.type) {
    case 'BID': {
      const b = state.bidding;
      addLog(state, `${player.nickname} (Seat ${seat}) bid ${action.amount}.`);

      if (b.highestBid === null) {
        b.holderSeat = seat;
        b.highestBid = action.amount;
        b.highestBidderSeat = seat;
        b.nextCandidateIndex += 1;

        if (action.amount === MAX_BID || b.nextCandidateIndex >= 4) {
          finishBidding(state, seat, action.amount);
        } else {
          const nextChallenger = b.bidOrder[b.nextCandidateIndex];
          b.nextCandidateIndex += 1;
          b.challengerSeat = nextChallenger;
          b.turnSeat = nextChallenger;
          state.turnSeat = nextChallenger;
        }
        return state;
      }

      if (seat === b.challengerSeat) {
        b.highestBid = action.amount;
        b.highestBidderSeat = seat;
        b.turnSeat = b.holderSeat;
        state.turnSeat = b.holderSeat;
        return state;
      }

      // Holder matches or raises with priority
      b.highestBid = action.amount;
      b.highestBidderSeat = seat;
      if (action.amount === MAX_BID) {
        finishBidding(state, seat, action.amount);
      } else {
        b.turnSeat = b.challengerSeat;
        state.turnSeat = b.challengerSeat;
      }
      return state;
    }

    case 'PASS': {
      const b = state.bidding;
      b.passedSeats.push(seat);
      addLog(state, `${player.nickname} (Seat ${seat}) passed.`);

      if (b.highestBid === null) {
        b.nextCandidateIndex += 1;
        if (b.nextCandidateIndex >= 4) {
          addLog(state, 'Auto-redeal: all 4 players passed without a bid.');
          startDealOne(state, 1);
        } else {
          const nextBidder = b.bidOrder[b.nextCandidateIndex];
          b.turnSeat = nextBidder;
          state.turnSeat = nextBidder;
        }
        return state;
      }

      if (seat === b.challengerSeat) {
        if (b.nextCandidateIndex >= 4) {
          finishBidding(state, b.holderSeat!, b.highestBid);
        } else {
          const nextChallenger = b.bidOrder[b.nextCandidateIndex];
          b.nextCandidateIndex += 1;
          b.challengerSeat = nextChallenger;
          b.turnSeat = nextChallenger;
          state.turnSeat = nextChallenger;
        }
        return state;
      }

      // Holder passed: promote challenger to holder
      const promoted = b.challengerSeat!;
      b.holderSeat = promoted;
      b.challengerSeat = null;

      if (b.highestBid === MAX_BID || b.nextCandidateIndex >= 4) {
        finishBidding(state, promoted, b.highestBid);
      } else {
        const nextChallenger = b.bidOrder[b.nextCandidateIndex];
        b.nextCandidateIndex += 1;
        b.challengerSeat = nextChallenger;
        b.turnSeat = nextChallenger;
        state.turnSeat = nextChallenger;
      }
      return state;
    }

    case 'SELECT_TRUMP': {
      state.trumpMode = 'SUIT';
      state.hiddenTrumpSuit = action.suit;
      state.seventhCard = null;
      state.isReverse = Boolean(action.reverse);
      addLog(state, `${player.nickname} (Seat ${seat}) set the hidden trump card.`);
      runDealTwo(state);
      return state;
    }

    case 'SELECT_SEVENTH_CARD': {
      state.trumpMode = 'SEVENTH_CARD';
      state.isReverse = Boolean(action.reverse);
      addLog(state, `${player.nickname} (Seat ${seat}) set the hidden trump card.`);
      runDealTwo(state);
      return state;
    }

    case 'CALL_DOUBLE': {
      state.doubledBySeat = seat;
      state.stake = 2;
      state.readySeats = [];
      addLog(state, `${player.nickname} (Team ${player.team}) called Double! Stake is now ±2.`);
      return state;
    }

    case 'CALL_REDOUBLE': {
      state.redoubledBySeat = seat;
      state.stake = 4;
      state.readySeats = [];
      addLog(state, `${player.nickname} (Team ${player.team}) called Redouble! Stake is now ±4.`);
      return state;
    }

    case 'SELECT_JOKER': {
      state.trumpMode = 'JOKER';
      state.hiddenTrumpSuit = null;
      state.seventhCard = null;
      state.isReverse = false;
      addLog(
        state,
        `${player.nickname} (Seat ${seat}) chose JOKER: no trump, normal card ranking (J highest).`,
      );
      runDealTwo(state);
      return state;
    }

    case 'CALL_SINGLE_HAND': {
      const folded = partnerSeat(seat);
      state.singleHandSeat = seat;
      state.foldedSeat = folded;
      state.hands[folded] = [];
      state.doubledBySeat = null;
      state.redoubledBySeat = null;
      state.stake = SINGLE_HAND_STAKE;
      state.isReverse = false;
      state.trumpMode = null;
      state.hiddenTrumpSuit = null;
      state.seventhCard = null;
      state.trumpRevealed = false;
      state.trumpRevealedBySeat = null;
      state.mustPlayTrumpSeat = null;
      state.pairBonus = null;
      state.readySeats = [];
      state.phase = 'PLAYING';
      state.trickNumber = 1;
      state.trickLeaderSeat = seat;
      state.turnSeat = seat;
      addLog(
        state,
        `${player.nickname} (Seat ${seat}, Team ${player.team}) declared Single Hand! Partner Seat ${folded} sits out. No trump, stake ±3.`,
      );
      return state;
    }

    case 'READY_FOR_PLAY': {
      state.readySeats.push(seat);
      if (state.readySeats.length === 4) {
        const leader = nextSeat(state.dealerSeat);
        state.phase = 'PLAYING';
        state.trickNumber = 1;
        state.trickLeaderSeat = leader;
        state.turnSeat = leader;
        addLog(state, `Trick 1 begins! ${state.players[leader].nickname} (Seat ${leader}) leads.`);
      }
      return state;
    }

    case 'REVEAL_TRUMP': {
      const trumpSuit = state.hiddenTrumpSuit!;
      state.trumpRevealed = true;
      state.trumpRevealedBySeat = seat;
      state.mustPlayTrumpSeat = seat;
      const reverseSuffix = state.isReverse ? ' + REVERSE (7 > J)' : '';
      addLog(
        state,
        `${player.nickname} (Seat ${seat}) revealed trump: ${trumpSuit.toUpperCase()}${reverseSuffix}!`,
      );

      // Automatic Pair / Marriage check (K + Q of trump unplayed in one player's hand)
      const pairSeat = findTrumpPairHolder(state.hands, trumpSuit);
      if (pairSeat !== null && state.bidderSeat !== null && state.bidAmount !== null) {
        const pairPlayer = state.players[pairSeat];
        const biddingTeam = state.players[state.bidderSeat].team;
        const { adjustment, newTarget } = computePairAdjustedTarget(
          state.bidAmount,
          pairPlayer.team,
          biddingTeam,
        );
        state.effectiveTarget = newTarget;
        state.pairBonus = {
          seat: pairSeat,
          team: pairPlayer.team,
          adjustment,
          newTarget,
        };
        const deltaLabel = adjustment > 0 ? `+${adjustment}` : String(adjustment);
        addLog(
          state,
          `Pair! ${pairPlayer.nickname} (Team ${pairPlayer.team}) holds K+Q of ${trumpSuit}. Target adjusted (${deltaLabel}) to ${newTarget}.`,
        );
      }

      return state;
    }

    case 'PLAY_CARD': {
      const hand = state.hands[seat];
      const idx = hand.findIndex((card) => cardsEqual(card, action.card));
      const [playedCard] = hand.splice(idx, 1);

      state.mustPlayTrumpSeat = null;
      state.currentTrick.push({
        seat,
        playerId,
        card: { ...playedCard },
      });

      const expectedPlays = state.singleHandSeat !== null ? 3 : 4;
      if (state.currentTrick.length < expectedPlays) {
        state.turnSeat = nextActiveSeat(seat, state.foldedSeat);
        return state;
      }

      // Trick complete
      const ledSuit = state.currentTrick[0].card.suit;
      const activeTrump =
        state.singleHandSeat === null && state.trumpRevealed ? state.hiddenTrumpSuit : null;
      const activeReverse =
        state.singleHandSeat === null && state.trumpRevealed && state.isReverse;
      const winnerPlay = determineTrickWinner(state.currentTrick, activeTrump, activeReverse);
      const winnerTeam = state.players[winnerPlay.seat].team;

      let trickPoints = 0;
      for (const play of state.currentTrick) {
        trickPoints += getCardPoints(play.card);
      }

      state.tricksWon[winnerTeam] += 1;
      state.roundCardPoints[winnerTeam] += trickPoints;

      const completed: CompletedTrick = {
        trickNumber: state.trickNumber,
        ledSuit,
        plays: state.currentTrick.map((p) => ({ ...p, card: { ...p.card } })),
        winnerSeat: winnerPlay.seat,
        winnerTeam,
        points: trickPoints,
      };
      state.completedTricks.push(completed);
      state.currentTrick = [];

      // Single Hand resolution
      if (state.singleHandSeat !== null) {
        const soloTeam = state.players[state.singleHandSeat].team;
        if (winnerPlay.seat !== state.singleHandSeat) {
          addLog(
            state,
            `${state.players[winnerPlay.seat].nickname} stopped the Single Hand on Trick ${state.trickNumber}!`,
          );
          finalizeRound(state, soloTeam, 'SINGLE_HAND', false, -SINGLE_HAND_STAKE, winnerTeam);
          return state;
        }
        if (state.trickNumber === TRICKS_PER_ROUND) {
          addLog(
            state,
            `${state.players[state.singleHandSeat].nickname} won all 8 tricks in Single Hand!`,
          );
          finalizeRound(state, soloTeam, 'SINGLE_HAND', true, SINGLE_HAND_STAKE, winnerTeam);
          return state;
        }

        state.trickNumber += 1;
        state.trickLeaderSeat = winnerPlay.seat;
        state.turnSeat = winnerPlay.seat;
        return state;
      }

      // Standard / Double / Redouble resolution
      if (state.trickNumber === TRICKS_PER_ROUND) {
        // +1 point for winning the 8th (last) trick -> 29 total points
        state.roundCardPoints[winnerTeam] += 1;
        const biddingTeam = state.players[state.bidderSeat!].team;
        const target = state.effectiveTarget!;
        const biddingPoints = state.roundCardPoints[biddingTeam];
        const succeeded = biddingPoints >= target;
        const scoreDelta = succeeded ? state.stake : -state.stake;
        const mode =
          state.redoubledBySeat !== null
            ? 'REDOUBLE'
            : state.doubledBySeat !== null
              ? 'DOUBLE'
              : 'STANDARD';
        finalizeRound(state, biddingTeam, mode, succeeded, scoreDelta, winnerTeam);
        return state;
      }

      state.trickNumber += 1;
      state.trickLeaderSeat = winnerPlay.seat;
      state.turnSeat = winnerPlay.seat;
      return state;
    }

    case 'NEXT_ROUND': {
      state.roundNumber += 1;
      state.dealerSeat = nextSeat(state.dealerSeat);
      state.lastRoundResult = null;
      startDealOne(state);
      return state;
    }

    case 'NEW_MATCH': {
      state.roundNumber = 1;
      state.dealerSeat = 0;
      state.matchScores = { A: 0, B: 0 };
      state.matchWinner = null;
      state.lastRoundResult = null;
      state.roundLog = [];
      state.nextLogId = 1;
      startDealOne(state);
      return state;
    }
  }
}

export function getPlayerView(state: TwentyNineState, playerId: string): TwentyNinePlayerView {
  const seat = state.seatByPlayerId[playerId] ?? null;
  const myTeam = seat !== null ? state.players[seat].team : null;
  const myHand = seat !== null ? state.hands[seat].map((c) => ({ ...c })) : [];

  const players: TwentyNinePlayerPublicInfo[] = ALL_SEATS.map((s) => {
    const p = state.players[s];
    return {
      playerId: p.playerId,
      nickname: p.nickname,
      seat: s,
      team: p.team,
      cardCount: state.hands[s].length,
      isDealer: state.dealerSeat === s,
      isBidder: state.bidderSeat === s,
      isFolded: state.foldedSeat === s,
    };
  });

  const hasActiveTrump = state.singleHandSeat === null;
  const isPubliclyRevealed =
    state.trumpRevealed || state.phase === 'ROUND_OVER' || state.phase === 'MATCH_OVER';
  const revealedSuit =
    hasActiveTrump && isPubliclyRevealed && state.hiddenTrumpSuit !== null
      ? state.hiddenTrumpSuit
      : null;
  // Strictly hidden to ALL players (including the bidder) until revealed
  const privateSuit = null;
  const privateSeventhCard = null;
  const visibleIsReverse = state.isReverse && isPubliclyRevealed;
  const visibleTrumpMode =
    state.trumpMode === 'JOKER' || isPubliclyRevealed ? state.trumpMode : null;
  const hasCard = hasActiveTrump && state.trumpMode !== null;

  const ledSuit = state.currentTrick.length > 0 ? state.currentTrick[0].card.suit : null;
  const isMyTurn = seat !== null && state.turnSeat === seat;

  const hasTrumpInHand =
    state.hiddenTrumpSuit !== null &&
    myHand.some((card) => card.suit === state.hiddenTrumpSuit);

  const mustPlayTrump =
    state.phase === 'PLAYING' &&
    isMyTurn &&
    state.mustPlayTrumpSeat === seat &&
    hasTrumpInHand;

  const canRevealTrump =
    state.phase === 'PLAYING' &&
    isMyTurn &&
    state.singleHandSeat === null &&
    state.hiddenTrumpSuit !== null &&
    !state.trumpRevealed &&
    ledSuit !== null &&
    !myHand.some((card) => card.suit === ledSuit);

  const legalCards =
    state.phase === 'PLAYING' && isMyTurn && seat !== null && state.foldedSeat !== seat
      ? getLegalCards(myHand, ledSuit, state.mustPlayTrumpSeat === seat, state.hiddenTrumpSuit)
      : [];

  const { minValidBid, canMatch } = getBiddingLimits(state);

  const canCall = (type: 'CALL_DOUBLE' | 'CALL_REDOUBLE' | 'CALL_SINGLE_HAND'): boolean =>
    state.phase === 'PRE_PLAY_CALLS' && validateAction(state, playerId, { type }).valid;

  return {
    gameId: 'twenty-nine',
    phase: state.phase,
    roundNumber: state.roundNumber,
    dealerSeat: state.dealerSeat,
    turnSeat: state.turnSeat,
    mySeat: seat,
    myTeam,
    myHand,
    players,
    bidding: {
      turnSeat: state.bidding.turnSeat,
      highestBid: state.bidding.highestBid,
      highestBidderSeat: state.bidding.highestBidderSeat,
      holderSeat: state.bidding.holderSeat,
      challengerSeat: state.bidding.challengerSeat,
      passedSeats: [...state.bidding.passedSeats],
      minValidBid,
      canMatch,
    },
    bidderSeat: state.bidderSeat,
    bidAmount: state.bidAmount,
    effectiveTarget: state.effectiveTarget,
    isReverse: visibleIsReverse,
    availableCalls: {
      double: canCall('CALL_DOUBLE'),
      redouble: canCall('CALL_REDOUBLE'),
      singleHand: canCall('CALL_SINGLE_HAND'),
    },
    trump: {
      mode: visibleTrumpMode,
      hasCard,
      noTrump: state.singleHandSeat !== null || state.trumpMode === 'JOKER',
      revealed: state.trumpRevealed,
      revealedSuit,
      privateSuit,
      privateSeventhCard,
      revealedBySeat: state.trumpRevealedBySeat,
      pairBonus: state.pairBonus ? { ...state.pairBonus } : null,
    },
    prePlay: {
      stake: state.stake,
      isReverse: visibleIsReverse,
      doubledBySeat: state.doubledBySeat,
      redoubledBySeat: state.redoubledBySeat,
      singleHandSeat: state.singleHandSeat,
      readySeats: [...state.readySeats],
    },
    trickNumber: state.trickNumber,
    trickLeaderSeat: state.trickLeaderSeat,
    currentTrick: {
      trickNumber: state.trickNumber,
      ledSuit,
      plays: state.currentTrick.map((p) => ({ ...p, card: { ...p.card } })),
    },
    lastCompletedTrick:
      state.completedTricks.length > 0
        ? {
            ...state.completedTricks[state.completedTricks.length - 1],
            plays: state.completedTricks[state.completedTricks.length - 1].plays.map((p) => ({
              ...p,
              card: { ...p.card },
            })),
          }
        : null,
    completedTricksCount: state.completedTricks.length,
    tricksWon: { ...state.tricksWon },
    roundPoints: { ...state.roundCardPoints },
    mustPlayTrump,
    canRevealTrump,
    legalCards,
    matchScores: { ...state.matchScores },
    matchWinner: state.matchWinner,
    lastRoundResult: state.lastRoundResult
      ? {
          ...state.lastRoundResult,
          tricksWon: { ...state.lastRoundResult.tricksWon },
          pairBonus: state.lastRoundResult.pairBonus
            ? { ...state.lastRoundResult.pairBonus }
            : null,
        }
      : null,
    roundLog: state.roundLog.map((entry) => ({ ...entry })),
  };
}
