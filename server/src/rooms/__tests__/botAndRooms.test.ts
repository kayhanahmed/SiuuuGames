import {
  BOT_MOVE_DELAY_MS,
  BOT_TAKEOVER_GRACE_MS,
  RECONNECT_GRACE_MS,
  type ActiveRoomSummary,
  type Card,
  type GameViewPayload,
  type Rank,
  type RoomBotStatusEvent,
  type RoomPlayer,
  type RoomState,
  type Suit,
  type TwentyNinePlayerView,
} from '@siuuugames/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameRegistry } from '../../games/GameRegistry.js';
import { cardKey } from '../../games/twenty-nine/deck.js';
import {
  chooseTwentyNineBotAction,
  twentyNinePlugin,
  type TwentyNineState,
} from '../../games/twenty-nine/index.js';
import { RoomManager } from '../RoomManager.js';

function c(rank: Rank, suit: Suit): Card {
  return { rank, suit };
}

function buildDeck(
  firstDeal: [Card[], Card[], Card[], Card[]],
  secondDeal: [Card[], Card[], Card[], Card[]],
): Card[] {
  const used = new Set<string>();
  const all = [...firstDeal.flat(), ...secondDeal.flat()];
  for (const card of all) {
    const key = cardKey(card);
    if (used.has(key)) throw new Error(`Duplicate card in test deck: ${key}`);
    used.add(key);
  }
  return [
    ...firstDeal[0],
    ...firstDeal[1],
    ...firstDeal[2],
    ...firstDeal[3],
    ...secondDeal[0],
    ...secondDeal[1],
    ...secondDeal[2],
    ...secondDeal[3],
  ];
}

function createDeterministicDeck(): Card[] {
  return buildDeck(
    [
      [c('J', 'spades'), c('9', 'spades'), c('A', 'spades'), c('8', 'spades')], // Seat 0 (Alice, Team A)
      [c('J', 'hearts'), c('9', 'hearts'), c('A', 'hearts'), c('10', 'hearts')], // Seat 1 (Bob, Team B)
      [c('J', 'diamonds'), c('K', 'hearts'), c('Q', 'hearts'), c('7', 'diamonds')], // Seat 2 (Cara, Team A)
      [c('J', 'clubs'), c('9', 'clubs'), c('A', 'clubs'), c('10', 'clubs')], // Seat 3 (Dan, Team B)
    ],
    [
      [c('10', 'spades'), c('K', 'spades'), c('Q', 'spades'), c('7', 'spades')],
      [c('8', 'hearts'), c('7', 'hearts'), c('K', 'diamonds'), c('Q', 'diamonds')],
      [c('9', 'diamonds'), c('A', 'diamonds'), c('10', 'diamonds'), c('8', 'diamonds')],
      [c('K', 'clubs'), c('Q', 'clubs'), c('8', 'clubs'), c('7', 'clubs')],
    ],
  );
}

function makeTestPlayers(): RoomPlayer[] {
  return [
    { playerId: 'p0', nickname: 'Alice', seat: 0, team: 'A', ready: true, connected: true, disconnectedAt: null, botControlled: false, isHost: true },
    { playerId: 'p1', nickname: 'Bob', seat: 1, team: 'B', ready: true, connected: true, disconnectedAt: null, botControlled: false, isHost: false },
    { playerId: 'p2', nickname: 'Cara', seat: 2, team: 'A', ready: true, connected: true, disconnectedAt: null, botControlled: false, isHost: false },
    { playerId: 'p3', nickname: 'Dan', seat: 3, team: 'B', ready: true, connected: true, disconnectedAt: null, botControlled: false, isHost: false },
  ];
}

describe('Feature 1: 25-Second Disconnect Bot Takeover & 29 Bot AI', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-29T18:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function setupActiveMatch() {
    const registry = new GameRegistry();
    registry.register(twentyNinePlugin);

    const roomStates: RoomState[] = [];
    const gameViews = new Map<string, TwentyNinePlayerView>();
    const botStatuses: RoomBotStatusEvent[] = [];

    const manager = new RoomManager(registry, {
      onRoomState(_code, state) {
        roomStates.push(state);
      },
      onChatMessage() {},
      onGameView(socketId, payload: GameViewPayload) {
        gameViews.set(socketId, payload.view as TwentyNinePlayerView);
      },
      onBotStatus(_code, event) {
        botStatuses.push(event);
      },
    });

    const c0 = manager.createRoom('s0', { nickname: 'Alice', playerToken: 'tok-0' });
    if (!c0.ok) throw new Error('createRoom failed');
    const code = c0.room.code;

    const c1 = manager.joinRoom('s1', { code, nickname: 'Bob', playerToken: 'tok-1' });
    const c2 = manager.joinRoom('s2', { code, nickname: 'Cara', playerToken: 'tok-2' });
    const c3 = manager.joinRoom('s3', { code, nickname: 'Dan', playerToken: 'tok-3' });
    if (!c1.ok || !c2.ok || !c3.ok) throw new Error('joinRoom failed');

    for (const sid of ['s0', 's1', 's2', 's3']) {
      expect(manager.toggleReady(sid, true).ok).toBe(true);
    }

    expect(
      manager.startGame('s0', {
        decks: [createDeterministicDeck(), createDeterministicDeck()],
        initialDealerSeat: 0,
      }).ok,
    ).toBe(true);

    return {
      manager,
      code,
      ids: { p0: c0.playerId, p1: c1.playerId, p2: c2.playerId, p3: c3.playerId },
      roomStates,
      gameViews,
      botStatuses,
    };
  }

  it('waits 25s on disconnect before activating bot, plays legal moves after 1.2s, and hands back control immediately on reconnect', () => {
    const { manager, code, ids, roomStates, gameViews, botStatuses } = setupActiveMatch();

    // Dealer is Seat 0 (Alice), so Seat 1 (Bob) is up first in BIDDING
    expect(gameViews.get('s0')?.phase).toBe('BIDDING');
    expect(gameViews.get('s0')?.turnSeat).toBe(1);

    // Bob disconnects during his bidding turn
    manager.handleDisconnect('s1');
    const afterDisc = roomStates[roomStates.length - 1];
    const bobDisc = afterDisc.players.find((p) => p.playerId === ids.p1)!;
    expect(bobDisc.connected).toBe(false);
    expect(bobDisc.botControlled).toBe(false);

    // At 24.9s, bot has NOT taken over yet
    vi.advanceTimersByTime(BOT_TAKEOVER_GRACE_MS - 100);
    expect(roomStates[roomStates.length - 1].players.find((p) => p.playerId === ids.p1)!.botControlled).toBe(false);
    expect(botStatuses).toHaveLength(0);
    expect(gameViews.get('s0')?.turnSeat).toBe(1);

    // Cross the 25s mark -> botControlled becomes true and status event fires
    vi.advanceTimersByTime(100);
    const afterTakeover = roomStates[roomStates.length - 1];
    expect(afterTakeover.players.find((p) => p.playerId === ids.p1)!.botControlled).toBe(true);
    expect(botStatuses).toHaveLength(1);
    expect(botStatuses[0].botControlled).toBe(true);
    expect(botStatuses[0].nickname).toBe('Bob');

    // Before 1.2s bot move delay completes, Bob has not moved yet
    vi.advanceTimersByTime(BOT_MOVE_DELAY_MS - 200);
    expect(gameViews.get('s0')?.bidding.passedSeats).not.toContain(1);

    // Complete 1.2s delay -> Bob's bot legally passes in BIDDING, advancing turn to Seat 2 (Cara)
    vi.advanceTimersByTime(200);
    expect(gameViews.get('s0')?.bidding.passedSeats).toContain(1);
    expect(gameViews.get('s0')?.turnSeat).toBe(2);

    // Advance into PRE_PLAY_CALLS where Bob's bot should automatically mark READY_FOR_PLAY
    expect(manager.handleGameAction('s2', { type: 'BID', amount: 16 }).ok).toBe(true);
    expect(manager.handleGameAction('s3', { type: 'PASS' }).ok).toBe(true);
    expect(manager.handleGameAction('s0', { type: 'PASS' }).ok).toBe(true);
    expect(gameViews.get('s0')?.phase).toBe('TRUMP_SELECT');
    expect(manager.handleGameAction('s2', { type: 'SELECT_TRUMP', suit: 'diamonds' }).ok).toBe(true);
    expect(gameViews.get('s0')?.phase).toBe('PRE_PLAY_CALLS');

    // After 1.2s, Bob's bot automatically skips pre-play calls (marks ready)
    vi.advanceTimersByTime(BOT_MOVE_DELAY_MS);
    expect(gameViews.get('s0')?.prePlay.readySeats).toContain(1);

    // Remaining humans ready up -> PLAYING begins, Seat 1 (Bob) leads Trick 1!
    expect(manager.handleGameAction('s0', { type: 'READY_FOR_PLAY' }).ok).toBe(true);
    expect(manager.handleGameAction('s2', { type: 'READY_FOR_PLAY' }).ok).toBe(true);
    expect(manager.handleGameAction('s3', { type: 'READY_FOR_PLAY' }).ok).toBe(true);
    expect(gameViews.get('s0')?.phase).toBe('PLAYING');
    expect(gameViews.get('s0')?.turnSeat).toBe(1);

    // Bob's 1.2s bot move timer is now ticking — Bob reconnects midway at 600ms!
    vi.advanceTimersByTime(600);
    const rejoin = manager.joinRoom('s1-new', {
      code,
      nickname: 'Bob',
      playerToken: 'tok-1',
    });
    expect(rejoin.ok).toBe(true);
    if (!rejoin.ok) throw new Error('rejoin failed');
    expect(rejoin.reconnected).toBe(true);

    const bobReturned = roomStates[roomStates.length - 1].players.find((p) => p.playerId === ids.p1)!;
    expect(bobReturned.connected).toBe(true);
    expect(bobReturned.botControlled).toBe(false);
    expect(botStatuses).toHaveLength(2);
    expect(botStatuses[1].botControlled).toBe(false);

    // Advance past the original 1.2s bot timer — verify the cancelled bot move NEVER fires!
    vi.advanceTimersByTime(2_000);
    expect(gameViews.get('s0')?.currentTrick.plays).toHaveLength(0);
    expect(gameViews.get('s0')?.turnSeat).toBe(1);

    // Bob has full manual control again
    const bobHandCard = (rejoin.gameView?.view as TwentyNinePlayerView).legalCards[0];
    expect(manager.handleGameAction('s1-new', { type: 'PLAY_CARD', card: bobHandCard }).ok).toBe(true);
    expect(gameViews.get('s0')?.currentTrick.plays).toHaveLength(1);

    manager.dispose();
  });

  it('allows only the host to trigger "Let Bot Play" immediately during the 25s grace window', () => {
    const { manager, ids, roomStates, gameViews, botStatuses } = setupActiveMatch();

    // Cannot activate bot for a connected player
    expect(manager.activateBot('s0', ids.p1).ok).toBe(false);

    // Bob disconnects
    manager.handleDisconnect('s1');

    // Non-host (Cara) cannot activate bot
    const nonHostTry = manager.activateBot('s2', ids.p1);
    expect(nonHostTry.ok).toBe(false);

    // Host (Alice) activates bot immediately after 3s (without waiting 25s)
    vi.advanceTimersByTime(3_000);
    expect(manager.activateBot('s0', ids.p1).ok).toBe(true);
    expect(roomStates[roomStates.length - 1].players.find((p) => p.playerId === ids.p1)!.botControlled).toBe(true);
    expect(botStatuses).toHaveLength(1);

    // Bot moves 1.2s later
    vi.advanceTimersByTime(BOT_MOVE_DELAY_MS);
    expect(gameViews.get('s0')?.bidding.passedSeats).toContain(1);

    // Passing the original 25s mark produces no duplicate bot status events
    vi.advanceTimersByTime(BOT_TAKEOVER_GRACE_MS);
    expect(botStatuses).toHaveLength(1);

    manager.dispose();
  });

  it('chooses smart, strictly legal 29 bot moves across TRUMP_SELECT and PLAYING heuristics', () => {
    // Build a deck where Seat 1 has highest points in hearts (J+9 = 5 pts) during TRUMP_SELECT
    const deck = buildDeck(
      [
        [c('J', 'spades'), c('K', 'spades'), c('Q', 'spades'), c('8', 'spades')], // Seat 0
        [c('J', 'hearts'), c('9', 'hearts'), c('A', 'clubs'), c('7', 'clubs')], // Seat 1: hearts=5pts, clubs=1pt
        [c('9', 'diamonds'), c('K', 'diamonds'), c('8', 'diamonds'), c('7', 'diamonds')], // Seat 2
        [c('J', 'clubs'), c('9', 'clubs'), c('8', 'clubs'), c('K', 'clubs')], // Seat 3
      ],
      [
        [c('9', 'spades'), c('A', 'spades'), c('10', 'spades'), c('7', 'spades')],
        [c('A', 'hearts'), c('10', 'hearts'), c('8', 'hearts'), c('7', 'hearts')],
        [c('J', 'diamonds'), c('A', 'diamonds'), c('10', 'diamonds'), c('Q', 'diamonds')],
        [c('10', 'clubs'), c('Q', 'clubs'), c('K', 'hearts'), c('Q', 'hearts')],
      ],
    );

    let state: TwentyNineState = twentyNinePlugin.createInitialState(makeTestPlayers(), {
      decks: [deck],
      initialDealerSeat: 0,
    });

    // 1. BIDDING: Bot on Seat 1 passes
    expect(chooseTwentyNineBotAction(state, 'p1')).toEqual({ type: 'PASS' });

    // Force Seat 1 to win the bid at 16 so we test TRUMP_SELECT on Seat 1
    state = twentyNinePlugin.applyAction(state, 'p1', { type: 'BID', amount: 16 });
    state = twentyNinePlugin.applyAction(state, 'p2', { type: 'PASS' });
    state = twentyNinePlugin.applyAction(state, 'p3', { type: 'PASS' });
    state = twentyNinePlugin.applyAction(state, 'p0', { type: 'PASS' });
    expect(state.phase).toBe('TRUMP_SELECT');

    // 2. TRUMP_SELECT: Picks 'hearts' (5 pts > 1 pt in clubs) with reverse: false
    const trumpMove = chooseTwentyNineBotAction(state, 'p1');
    expect(trumpMove).toEqual({ type: 'SELECT_TRUMP', suit: 'hearts', reverse: false });
    state = twentyNinePlugin.applyAction(state, 'p1', trumpMove!);

    // 3. PRE_PLAY_CALLS: Bot skips Double/Redouble/Single Hand -> READY_FOR_PLAY
    expect(state.phase).toBe('PRE_PLAY_CALLS');
    for (const pid of ['p0', 'p1', 'p2', 'p3']) {
      const preMove = chooseTwentyNineBotAction(state, pid);
      expect(preMove).toEqual({ type: 'READY_FOR_PLAY' });
      state = twentyNinePlugin.applyAction(state, pid, preMove!);
    }
    expect(state.phase).toBe('PLAYING');

    // 4. PLAYING — Leading: Seat 1 holds J♥, 9♥, A♥, 10♥, 8♥, 7♥, A♣, 7♣ -> leads strong J♥!
    const leadMove = chooseTwentyNineBotAction(state, 'p1');
    expect(leadMove).toEqual({ type: 'PLAY_CARD', card: c('J', 'hearts') });
    state = twentyNinePlugin.applyAction(state, 'p1', leadMove!);

    // Seat 2 (Cara, opponent of Seat 1) is void in hearts and trump is hidden -> reveals trump!
    const seat2Reveal = chooseTwentyNineBotAction(state, 'p2');
    expect(seat2Reveal).toEqual({ type: 'REVEAL_TRUMP' });
    state = twentyNinePlugin.applyAction(state, 'p2', seat2Reveal!);

    // Seat 2 still has no hearts after reveal and cannot win -> dumps lowest 0-pt card (7♦)
    const seat2Dump = chooseTwentyNineBotAction(state, 'p2');
    expect(seat2Dump).toEqual({ type: 'PLAY_CARD', card: c('7', 'diamonds') });
    state = twentyNinePlugin.applyAction(state, 'p2', seat2Dump!);

    // Seat 3 (Dan, partner of Seat 1, who is currently winning with J♥!) only has K♥, Q♥ in hearts (0 pts) -> plays Q♥ (lowest)
    const seat3Follow = chooseTwentyNineBotAction(state, 'p3');
    expect(seat3Follow).toEqual({ type: 'PLAY_CARD', card: c('Q', 'hearts') });
    state = twentyNinePlugin.applyAction(state, 'p3', seat3Follow!);

    // Finish entire round using chooseTwentyNineBotAction for all 4 seats -> every move must be strictly valid!
    let guard = 0;
    while (state.phase === 'PLAYING' && guard < 50) {
      const turnSeat = state.turnSeat!;
      const pid = `p${turnSeat}`;
      const botAction = chooseTwentyNineBotAction(state, pid);
      expect(botAction).not.toBeNull();
      expect(twentyNinePlugin.validateAction(state, pid, botAction!).valid).toBe(true);
      state = twentyNinePlugin.applyAction(state, pid, botAction!);
      guard += 1;
    }
    expect(state.phase).toBe('ROUND_OVER');
  });

  it('feeds partner highest point card when partner is winning and beats opponent with lowest winning card', () => {
    // Seat 1 leads 9♣; Seat 2 (opponent) holds J♣, A♣, 7♣ -> should beat 9♣ with J♣ (only card beating 9♣);
    // If Seat 1 leads K♣; Seat 2 holds J♣, 10♣, 7♣ -> lowest winning card beating K♣ is 10♣ (NOT J♣)!
    // And if Seat 0 leads J♠; Seat 1 plays 7♠; Seat 2 (Seat 0's partner!) is void in spades and holds J♦(3), 7♦(0) -> feeds J♦!
    const deck = buildDeck(
      [
        [c('J', 'spades'), c('9', 'spades'), c('A', 'spades'), c('10', 'spades')], // Seat 0
        [c('K', 'clubs'), c('A', 'clubs'), c('7', 'spades'), c('8', 'spades')], // Seat 1
        [c('J', 'clubs'), c('10', 'clubs'), c('7', 'clubs'), c('J', 'diamonds')], // Seat 2
        [c('9', 'clubs'), c('8', 'clubs'), c('K', 'spades'), c('Q', 'spades')], // Seat 3
      ],
      [
        [c('K', 'diamonds'), c('Q', 'diamonds'), c('8', 'diamonds'), c('7', 'diamonds')],
        [c('J', 'hearts'), c('9', 'hearts'), c('A', 'hearts'), c('10', 'hearts')],
        [c('9', 'diamonds'), c('A', 'diamonds'), c('10', 'diamonds'), c('Q', 'clubs')],
        [c('K', 'hearts'), c('Q', 'hearts'), c('8', 'hearts'), c('7', 'hearts')],
      ],
    );

    let state = twentyNinePlugin.createInitialState(makeTestPlayers(), {
      decks: [deck],
      initialDealerSeat: 0,
    });

    // Seat 1 bids 16, chooses hearts
    state = twentyNinePlugin.applyAction(state, 'p1', { type: 'BID', amount: 16 });
    state = twentyNinePlugin.applyAction(state, 'p2', { type: 'PASS' });
    state = twentyNinePlugin.applyAction(state, 'p3', { type: 'PASS' });
    state = twentyNinePlugin.applyAction(state, 'p0', { type: 'PASS' });
    state = twentyNinePlugin.applyAction(state, 'p1', { type: 'SELECT_TRUMP', suit: 'hearts' });
    for (const pid of ['p0', 'p1', 'p2', 'p3']) {
      state = twentyNinePlugin.applyAction(state, pid, { type: 'READY_FOR_PLAY' });
    }

    // Trick 1: Seat 1 leads K♣ -> Seat 2 (opponent) holds J♣, 10♣, Q♣, 7♣ -> lowest card beating K♣ is 10♣!
    state = twentyNinePlugin.applyAction(state, 'p1', { type: 'PLAY_CARD', card: c('K', 'clubs') });
    expect(chooseTwentyNineBotAction(state, 'p2')).toEqual({
      type: 'PLAY_CARD',
      card: c('10', 'clubs'),
    });
    state = twentyNinePlugin.applyAction(state, 'p2', { type: 'PLAY_CARD', card: c('10', 'clubs') });
    state = twentyNinePlugin.applyAction(state, 'p3', { type: 'PLAY_CARD', card: c('8', 'clubs') });

    // Now Seat 0 (partner of Seat 2, who is winning Trick 1 with 10♣!) is void in clubs and holds J♠(3pts) -> feeds J♠!
    expect(chooseTwentyNineBotAction(state, 'p0')).toEqual({
      type: 'PLAY_CARD',
      card: c('J', 'spades'),
    });
  });
});

describe('Feature 2: Live Active Rooms Summary & Optional Room Password', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-29T19:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function setupLobbyManager() {
    const registry = new GameRegistry();
    registry.register(twentyNinePlugin);

    const listBroadcasts: ActiveRoomSummary[][] = [];
    const roomStates: RoomState[] = [];

    const manager = new RoomManager(registry, {
      onRoomState(_code, state) {
        roomStates.push(state);
      },
      onChatMessage() {},
      onGameView() {},
      onRoomsList(rooms) {
        listBroadcasts.push(rooms);
      },
    });

    return { manager, listBroadcasts, roomStates };
  }

  it('defaults roomName, broadcasts rooms:list updates, auto-prunes empty/abandoned rooms, and NEVER leaks passwords', () => {
    const { manager, listBroadcasts, roomStates } = setupLobbyManager();
    const secret = 'SuperSecret29!';

    // 1. Create open room with blank roomName -> defaults to "<CreatorName>'s Table"
    const r1 = manager.createRoom('s-open', {
      nickname: 'Alice',
      playerToken: 'tok-alice',
    });
    expect(r1.ok).toBe(true);
    if (!r1.ok) throw new Error('createRoom failed');
    expect(r1.room.roomName).toBe("Alice's Table");
    expect(r1.room.hasPassword).toBe(false);

    // 2. Create password-protected room with custom name
    vi.advanceTimersByTime(1_000);
    const r2 = manager.createRoom('s-locked', {
      nickname: 'Rafiq',
      playerToken: 'tok-rafiq',
      roomName: 'Friday Night Adda',
      password: `  ${secret}  `,
    });
    expect(r2.ok).toBe(true);
    if (!r2.ok) throw new Error('createRoom failed');
    expect(r2.room.roomName).toBe('Friday Night Adda');
    expect(r2.room.hasPassword).toBe(true);

    const active = manager.listActiveRooms();
    expect(active).toHaveLength(2);
    expect(active[0]).toMatchObject({
      roomCode: r2.room.code,
      roomName: 'Friday Night Adda',
      hostName: 'Rafiq',
      gameType: '29 Card Game',
      playerCount: 1,
      maxPlayers: 4,
      status: 'WAITING',
      hasPassword: true,
    });
    expect(active[1]).toMatchObject({
      roomCode: r1.room.code,
      roomName: "Alice's Table",
      hasPassword: false,
      status: 'WAITING',
    });

    // Strict security check: password string NEVER appears in any room state, list broadcast, or REST summary
    const serializedPayloads = JSON.stringify({
      roomStates,
      listBroadcasts,
      active,
      summary: manager.getRoomSummary(r2.room.code),
    });
    expect(serializedPayloads).not.toContain(secret);

    // 3. Leaving an empty room prunes it immediately from rooms:list
    manager.leaveRoom('s-open');
    expect(manager.listActiveRooms().map((r) => r.roomCode)).toEqual([r2.room.code]);

    // 4. Disconnecting the sole player in the remaining room auto-prunes after reconnect grace expires
    manager.handleDisconnect('s-locked');
    vi.advanceTimersByTime(RECONNECT_GRACE_MS);
    expect(manager.listActiveRooms()).toEqual([]);
    expect(manager.getRoomCount()).toBe(0);

    manager.dispose();
  });

  it('enforces password on join, transitions status to IN_PROGRESS, and allows seated players to reconnect without re-entering password', () => {
    const { manager } = setupLobbyManager();

    const created = manager.createRoom('s0', {
      nickname: 'Alice',
      playerToken: 'tok-0',
      roomName: 'VIP Salon',
      password: 'adda7',
    });
    if (!created.ok) throw new Error('createRoom failed');
    const code = created.room.code;

    // Missing password rejected with PASSWORD_REQUIRED
    const missingPw = manager.joinRoom('s1', {
      code,
      nickname: 'Bob',
      playerToken: 'tok-1',
    });
    expect(missingPw).toMatchObject({
      ok: false,
      errorCode: 'PASSWORD_REQUIRED',
    });

    // Wrong password rejected with WRONG_PASSWORD
    const wrongPw = manager.joinRoom('s1', {
      code,
      nickname: 'Bob',
      playerToken: 'tok-1',
      password: 'wrong',
    });
    expect(wrongPw).toMatchObject({
      ok: false,
      errorCode: 'WRONG_PASSWORD',
    });

    // Correct password succeeds for Bob, Cara, and Dan
    const j1 = manager.joinRoom('s1', { code, nickname: 'Bob', playerToken: 'tok-1', password: 'adda7' });
    const j2 = manager.joinRoom('s2', { code, nickname: 'Cara', playerToken: 'tok-2', password: 'adda7' });
    const j3 = manager.joinRoom('s3', { code, nickname: 'Dan', playerToken: 'tok-3', password: 'adda7' });
    expect(j1.ok && j2.ok && j3.ok).toBe(true);

    expect(manager.listActiveRooms()[0]).toMatchObject({
      roomCode: code,
      playerCount: 4,
      status: 'WAITING',
    });

    // Start match -> status updates to IN_PROGRESS
    for (const sid of ['s0', 's1', 's2', 's3']) {
      manager.toggleReady(sid, true);
    }
    expect(manager.startGame('s0', { decks: [createDeterministicDeck()] }).ok).toBe(true);
    expect(manager.listActiveRooms()[0].status).toBe('IN_PROGRESS');

    // Bob disconnects during the password-protected match and reconnects WITHOUT password
    manager.handleDisconnect('s1');
    const passwordlessReconnect = manager.joinRoom('s1-back', {
      code,
      nickname: 'Bob',
      playerToken: 'tok-1',
      // No password field supplied!
    });
    expect(passwordlessReconnect.ok).toBe(true);
    if (passwordlessReconnect.ok) {
      expect(passwordlessReconnect.reconnected).toBe(true);
    }

    manager.dispose();
  });
});
