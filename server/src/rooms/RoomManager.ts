import { randomUUID } from 'node:crypto';
import {
  ALLOWED_REACTIONS,
  BOT_MOVE_DELAY_MS,
  BOT_TAKEOVER_GRACE_MS,
  DEFAULT_GAME_ID,
  MAX_CHAT_HISTORY,
  MAX_CHAT_LENGTH,
  MAX_NICKNAME_LENGTH,
  MAX_ROOM_NAME_LENGTH,
  MAX_ROOM_PASSWORD_LENGTH,
  MIN_NICKNAME_LENGTH,
  NUDGE_COOLDOWN_MS,
  REACTION_COOLDOWN_MS,
  RECONNECT_GRACE_MS,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  SEAT_COUNT,
  getTeamForSeat,
  type ActiveRoomSummary,
  type ChatMessage,
  type CreateRoomPayload,
  type GameViewPayload,
  type JoinRoomPayload,
  type RoomBotStatusEvent,
  type RoomJoinAck,
  type RoomNudgeEvent,
  type RoomPhase,
  type RoomPlayer,
  type RoomReactionEvent,
  type RoomState,
  type SeatIndex,
  type SimpleAck,
} from '@siuuugames/shared';
import type { GameRegistry } from '../games/GameRegistry.js';

interface InternalPlayer {
  playerId: string;
  playerToken: string;
  nickname: string;
  socketId: string | null;
  seat: SeatIndex | null;
  ready: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  botControlled: boolean;
  disconnectTimer: NodeJS.Timeout | null;
  botTakeoverTimer: NodeJS.Timeout | null;
  lastReactionAt: number;
}

interface InternalRoom {
  code: string;
  roomName: string;
  password: string | null;
  createdAt: number;
  hostPlayerId: string;
  gameId: string;
  phase: RoomPhase;
  players: Map<string, InternalPlayer>;
  seats: Array<string | null>;
  chat: ChatMessage[];
  gameState: unknown | null;
  startedAt: number | null;
  lastNudgeAt: number;
  botMoveTimer: NodeJS.Timeout | null;
  abandonedTimer: NodeJS.Timeout | null;
}

interface SocketSession {
  code: string;
  playerId: string;
}

export interface RoomManagerCallbacks {
  onRoomState: (code: string, state: RoomState) => void;
  onChatMessage: (code: string, message: ChatMessage) => void;
  onGameView: (socketId: string, payload: GameViewPayload) => void;
  onRoomsList?: (rooms: ActiveRoomSummary[]) => void;
  onBotStatus?: (code: string, event: RoomBotStatusEvent) => void;
  onReaction?: (code: string, event: RoomReactionEvent) => void;
  onNudge?: (code: string, event: RoomNudgeEvent) => void;
  onDetachSocket?: (socketId: string, code: string) => void;
}

export interface RoomSummary {
  code: string;
  roomName: string;
  hasPassword: boolean;
  gameId: string;
  phase: RoomPhase;
  playerCount: number;
  seatedCount: number;
  seatCount: number;
  createdAt: number;
}

function isValidSeatIndex(seat: unknown): seat is SeatIndex {
  return seat === 0 || seat === 1 || seat === 2 || seat === 3;
}

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

function sanitizeNickname(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

function sanitizeRoomName(raw: string | undefined, fallbackCreatorName: string): string {
  const cleaned = (raw ?? '').trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return `${fallbackCreatorName}'s Table`;
  }
  return cleaned.slice(0, MAX_ROOM_NAME_LENGTH);
}

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly socketToSession = new Map<string, SocketSession>();

  constructor(
    private readonly gameRegistry: GameRegistry,
    private readonly callbacks: RoomManagerCallbacks,
  ) {}

  createRoom(socketId: string, payload: CreateRoomPayload): RoomJoinAck {
    const nickname = sanitizeNickname(payload.nickname ?? '');
    const playerToken = (payload.playerToken ?? '').trim();

    if (nickname.length < MIN_NICKNAME_LENGTH || nickname.length > MAX_NICKNAME_LENGTH) {
      return {
        ok: false,
        error: `Nickname must be between ${MIN_NICKNAME_LENGTH} and ${MAX_NICKNAME_LENGTH} characters.`,
        errorCode: 'VALIDATION_ERROR',
      };
    }
    if (!playerToken) {
      return { ok: false, error: 'Missing player token.', errorCode: 'VALIDATION_ERROR' };
    }

    const rawPassword = (payload.password ?? '').trim();
    if (rawPassword.length > MAX_ROOM_PASSWORD_LENGTH) {
      return {
        ok: false,
        error: `Password must be ${MAX_ROOM_PASSWORD_LENGTH} characters or fewer.`,
        errorCode: 'VALIDATION_ERROR',
      };
    }

    const requestedGameId = payload.gameId ?? DEFAULT_GAME_ID;
    const gameId = this.gameRegistry.has(requestedGameId)
      ? requestedGameId
      : DEFAULT_GAME_ID;

    if (!this.gameRegistry.has(gameId)) {
      return {
        ok: false,
        error: `Game "${gameId}" is not registered.`,
        errorCode: 'VALIDATION_ERROR',
      };
    }

    // Leave any room this socket is currently attached to before creating a new one
    this.detachSocketFromCurrentRoom(socketId, true);

    const code = this.generateUniqueCode();
    const playerId = randomUUID();
    const now = Date.now();
    const roomName = sanitizeRoomName(payload.roomName, nickname);
    const password = rawPassword.length > 0 ? rawPassword : null;

    const player: InternalPlayer = {
      playerId,
      playerToken,
      nickname,
      socketId,
      seat: 0,
      ready: false,
      connected: true,
      disconnectedAt: null,
      botControlled: false,
      disconnectTimer: null,
      botTakeoverTimer: null,
      lastReactionAt: 0,
    };

    const room: InternalRoom = {
      code,
      roomName,
      password,
      createdAt: now,
      hostPlayerId: playerId,
      gameId,
      phase: 'LOBBY',
      players: new Map([[playerId, player]]),
      seats: [playerId, null, null, null],
      chat: [],
      gameState: null,
      startedAt: null,
      lastNudgeAt: 0,
      botMoveTimer: null,
      abandonedTimer: null,
    };

    this.rooms.set(code, room);
    this.socketToSession.set(socketId, { code, playerId });

    this.addSystemMessage(room, `${nickname} created table "${roomName}" (${code})`);
    const snapshot = this.serializeRoom(room);
    this.callbacks.onRoomState(code, snapshot);
    this.emitRoomsList();

    return {
      ok: true,
      room: snapshot,
      playerId,
      reconnected: false,
    };
  }

  joinRoom(socketId: string, payload: JoinRoomPayload): RoomJoinAck {
    const code = normalizeCode(payload.code ?? '');
    const nickname = sanitizeNickname(payload.nickname ?? '');
    const playerToken = (payload.playerToken ?? '').trim();

    if (code.length !== ROOM_CODE_LENGTH) {
      return {
        ok: false,
        error: `Room code must be ${ROOM_CODE_LENGTH} characters.`,
        errorCode: 'VALIDATION_ERROR',
      };
    }
    if (!playerToken) {
      return { ok: false, error: 'Missing player token.', errorCode: 'VALIDATION_ERROR' };
    }

    const room = this.rooms.get(code);
    if (!room) {
      return {
        ok: false,
        error: `Room "${code}" was not found.`,
        errorCode: 'ROOM_NOT_FOUND',
      };
    }

    // Reconnection path: same persistent playerToken (or playerId) already belongs to this room.
    // Reconnecting seated/existing members bypass password re-entry automatically.
    const existing = this.findPlayerByToken(room, playerToken);
    if (existing) {
      this.clearPlayerTimers(existing);
      this.clearAbandonedTimer(room);

      const wasDisconnected = !existing.connected;
      const wasBotControlled = existing.botControlled;
      const previousSocketId = existing.socketId;

      if (previousSocketId && previousSocketId !== socketId) {
        this.socketToSession.delete(previousSocketId);
        this.callbacks.onDetachSocket?.(previousSocketId, code);
      }

      const currentSession = this.socketToSession.get(socketId);
      if (currentSession && currentSession.code !== code) {
        this.detachSocketFromCurrentRoom(socketId, true);
      }

      existing.socketId = socketId;
      existing.connected = true;
      existing.disconnectedAt = null;
      existing.botControlled = false;
      if (nickname.length >= MIN_NICKNAME_LENGTH && nickname.length <= MAX_NICKNAME_LENGTH) {
        existing.nickname = nickname;
      }

      this.socketToSession.set(socketId, { code, playerId: existing.playerId });

      // Immediately cancel any scheduled bot move for this returning player
      // (and reschedule only if a different bot-controlled seat still needs to act).
      if (wasBotControlled) {
        this.clearBotMoveTimer(room);
        this.scheduleBotTurnIfNeeded(room);
        if (existing.seat !== null) {
          this.callbacks.onBotStatus?.(code, {
            id: randomUUID(),
            playerId: existing.playerId,
            nickname: existing.nickname,
            seat: existing.seat,
            botControlled: false,
            timestamp: Date.now(),
          });
        }
        this.addSystemMessage(room, `${existing.nickname} is back and retook control`);
      } else if (wasDisconnected) {
        this.addSystemMessage(room, `${existing.nickname} reconnected`);
      }

      const snapshot = this.serializeRoom(room);
      this.callbacks.onRoomState(code, snapshot);
      this.emitRoomsList();

      const gameView = this.buildGameViewForPlayer(room, existing.playerId);
      return {
        ok: true,
        room: snapshot,
        playerId: existing.playerId,
        reconnected: true,
        ...(gameView ? { gameView } : {}),
      };
    }

    // New player path — enforce optional room password before letting them in
    if (room.password !== null) {
      const provided = (payload.password ?? '').trim();
      if (!provided) {
        return {
          ok: false,
          error: 'This table requires a password.',
          errorCode: 'PASSWORD_REQUIRED',
        };
      }
      if (provided !== room.password) {
        return {
          ok: false,
          error: 'Incorrect table password.',
          errorCode: 'WRONG_PASSWORD',
        };
      }
    }

    if (nickname.length < MIN_NICKNAME_LENGTH || nickname.length > MAX_NICKNAME_LENGTH) {
      return {
        ok: false,
        error: `Nickname must be between ${MIN_NICKNAME_LENGTH} and ${MAX_NICKNAME_LENGTH} characters.`,
        errorCode: 'VALIDATION_ERROR',
      };
    }

    this.detachSocketFromCurrentRoom(socketId, true);
    this.clearAbandonedTimer(room);

    const playerId = randomUUID();
    const openSeat = room.phase === 'LOBBY' ? this.findFirstEmptySeat(room) : null;
    const player: InternalPlayer = {
      playerId,
      playerToken,
      nickname,
      socketId,
      seat: openSeat,
      ready: false,
      connected: true,
      disconnectedAt: null,
      botControlled: false,
      disconnectTimer: null,
      botTakeoverTimer: null,
      lastReactionAt: 0,
    };

    room.players.set(playerId, player);
    if (openSeat !== null) {
      room.seats[openSeat] = playerId;
    }

    this.socketToSession.set(socketId, { code, playerId });
    this.addSystemMessage(room, `${nickname} joined the room`);

    const snapshot = this.serializeRoom(room);
    this.callbacks.onRoomState(code, snapshot);
    this.emitRoomsList();

    const gameView = this.buildGameViewForPlayer(room, playerId);
    return {
      ok: true,
      room: snapshot,
      playerId,
      reconnected: false,
      ...(gameView ? { gameView } : {}),
    };
  }

  leaveRoom(socketId: string): SimpleAck {
    const session = this.socketToSession.get(socketId);
    if (!session) {
      return { ok: true };
    }

    this.socketToSession.delete(socketId);
    const room = this.rooms.get(session.code);
    if (!room) {
      return { ok: true };
    }

    const player = room.players.get(session.playerId);
    if (!player) {
      return { ok: true };
    }

    // If a seated player explicitly leaves mid-match, treat it as a disconnect + immediate bot takeover
    // so the remaining 3 players' active match doesn't break (unless everyone is gone -> prune room).
    if (room.phase === 'PLAYING' && player.seat !== null) {
      this.clearPlayerTimers(player);
      player.socketId = null;
      player.connected = false;
      player.disconnectedAt = Date.now();

      if (this.areAllPlayersDisconnected(room)) {
        this.deleteRoom(room);
        return { ok: true };
      }

      if (room.hostPlayerId === player.playerId) {
        const nextHost = Array.from(room.players.values()).find((p) => p.connected);
        if (nextHost) {
          room.hostPlayerId = nextHost.playerId;
          this.addSystemMessage(room, `${nextHost.nickname} is now the host`);
        }
      }

      this.enableBotForPlayer(room, player, 'left the match');
      this.emitRoomsList();
      return { ok: true };
    }

    this.evictPlayer(room, session.playerId, 'left the room');
    return { ok: true };
  }

  handleDisconnect(socketId: string): void {
    const session = this.socketToSession.get(socketId);
    if (!session) {
      return;
    }

    this.socketToSession.delete(socketId);
    const room = this.rooms.get(session.code);
    if (!room) {
      return;
    }

    const player = room.players.get(session.playerId);
    if (!player) {
      return;
    }

    // Guard against stale socket disconnects after a faster reconnect
    if (player.socketId !== socketId) {
      return;
    }

    this.clearPlayerTimers(player);
    player.socketId = null;
    player.connected = false;
    player.disconnectedAt = Date.now();

    // Active match seated player: start 25-second bot takeover timer (keep seat reserved for seamless reconnect)
    if (room.phase === 'PLAYING' && player.seat !== null) {
      const takeoverSec = Math.round(BOT_TAKEOVER_GRACE_MS / 1000);
      this.addSystemMessage(
        room,
        `${player.nickname} disconnected (bot takes over in ${takeoverSec}s)`,
      );

      player.botTakeoverTimer = setTimeout(() => {
        const latestRoom = this.rooms.get(room.code);
        if (!latestRoom || latestRoom.phase !== 'PLAYING') {
          return;
        }
        const latestPlayer = latestRoom.players.get(player.playerId);
        if (
          !latestPlayer ||
          latestPlayer.connected ||
          latestPlayer.seat === null ||
          latestPlayer.botControlled
        ) {
          return;
        }
        latestPlayer.botTakeoverTimer = null;
        this.enableBotForPlayer(latestRoom, latestPlayer);
      }, BOT_TAKEOVER_GRACE_MS);
      player.botTakeoverTimer.unref?.();

      this.syncAbandonedTimer(room);
      this.callbacks.onRoomState(room.code, this.serializeRoom(room));
      this.emitRoomsList();
      return;
    }

    // Lobby or unseated spectator: 120-second eviction grace timer
    const graceSeconds = Math.round(RECONNECT_GRACE_MS / 1000);
    this.addSystemMessage(
      room,
      `${player.nickname} disconnected (holding seat for ${graceSeconds}s)`,
    );

    player.disconnectTimer = setTimeout(() => {
      const latestRoom = this.rooms.get(room.code);
      if (!latestRoom) {
        return;
      }
      const latestPlayer = latestRoom.players.get(player.playerId);
      if (!latestPlayer || latestPlayer.connected) {
        return;
      }
      latestPlayer.disconnectTimer = null;
      this.evictPlayer(latestRoom, latestPlayer.playerId, 'timed out after disconnect');
    }, RECONNECT_GRACE_MS);
    player.disconnectTimer.unref?.();

    this.syncAbandonedTimer(room);
    this.callbacks.onRoomState(room.code, this.serializeRoom(room));
    this.emitRoomsList();
  }

  /** Host-only immediate bot activation ("Let Bot Play") during the 25s disconnect grace window. */
  activateBot(socketId: string, rawTargetPlayerId: string): SimpleAck {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) {
      return { ok: false, error: 'You are not in a room.' };
    }
    const { room, player } = ctx;

    if (room.hostPlayerId !== player.playerId) {
      return { ok: false, error: 'Only the host can activate a bot.' };
    }
    if (room.phase !== 'PLAYING') {
      return { ok: false, error: 'Bots can only take over during an active match.' };
    }

    const targetId = (rawTargetPlayerId ?? '').trim();
    const target = room.players.get(targetId);
    if (!target || target.seat === null) {
      return { ok: false, error: 'Seated player not found.' };
    }
    if (target.connected) {
      return { ok: false, error: `${target.nickname} is currently connected.` };
    }
    if (target.botControlled) {
      return { ok: true };
    }

    this.clearPlayerTimers(target);
    this.enableBotForPlayer(room, target);
    return { ok: true };
  }

  selectGame(socketId: string, gameId: string): SimpleAck {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) {
      return { ok: false, error: 'You are not in a room.' };
    }
    const { room, player } = ctx;

    if (room.hostPlayerId !== player.playerId) {
      return { ok: false, error: 'Only the host can change the game.' };
    }
    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Cannot change game while a game is in progress.' };
    }

    const plugin = this.gameRegistry.get(gameId);
    if (!plugin) {
      return { ok: false, error: `Unknown game "${gameId}".` };
    }

    if (room.gameId === gameId) {
      return { ok: true };
    }

    room.gameId = gameId;
    for (const member of room.players.values()) {
      member.ready = false;
    }
    this.addSystemMessage(room, `${player.nickname} selected ${plugin.name}`);
    this.callbacks.onRoomState(room.code, this.serializeRoom(room));
    this.emitRoomsList();
    return { ok: true };
  }

  selectSeat(socketId: string, seat: SeatIndex | null): SimpleAck {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) {
      return { ok: false, error: 'You are not in a room.' };
    }
    const { room, player } = ctx;

    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Seats are locked while a game is in progress.' };
    }

    if (seat === null) {
      if (player.seat !== null) {
        room.seats[player.seat] = null;
        player.seat = null;
      }
      player.ready = false;
      this.callbacks.onRoomState(room.code, this.serializeRoom(room));
      return { ok: true };
    }

    if (!isValidSeatIndex(seat)) {
      return { ok: false, error: 'Invalid seat index.' };
    }

    const occupantId = room.seats[seat];
    if (occupantId && occupantId !== player.playerId) {
      return { ok: false, error: 'That seat is already occupied.' };
    }

    if (player.seat === seat) {
      return { ok: true };
    }

    if (player.seat !== null) {
      room.seats[player.seat] = null;
    }
    room.seats[seat] = player.playerId;
    player.seat = seat;
    player.ready = false;

    this.callbacks.onRoomState(room.code, this.serializeRoom(room));
    return { ok: true };
  }

  toggleReady(socketId: string, ready?: boolean): SimpleAck {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) {
      return { ok: false, error: 'You are not in a room.' };
    }
    const { room, player } = ctx;

    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Cannot change ready status during a game.' };
    }
    if (player.seat === null) {
      return { ok: false, error: 'Sit in a seat before readying up.' };
    }

    player.ready = typeof ready === 'boolean' ? ready : !player.ready;
    this.callbacks.onRoomState(room.code, this.serializeRoom(room));
    return { ok: true };
  }

  startGame(socketId: string, options?: Record<string, unknown>): SimpleAck {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) {
      return { ok: false, error: 'You are not in a room.' };
    }
    const { room, player } = ctx;

    if (room.hostPlayerId !== player.playerId) {
      return { ok: false, error: 'Only the host can start the game.' };
    }
    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Game has already started.' };
    }

    const plugin = this.gameRegistry.get(room.gameId);
    if (!plugin) {
      return { ok: false, error: `Selected game "${room.gameId}" is unavailable.` };
    }

    const seatedPlayers = Array.from(room.players.values())
      .filter((p): p is InternalPlayer & { seat: SeatIndex } => p.seat !== null)
      .sort((a, b) => a.seat - b.seat);

    if (seatedPlayers.length < plugin.minPlayers || seatedPlayers.length > plugin.maxPlayers) {
      return {
        ok: false,
        error: `${plugin.name} requires ${plugin.minPlayers} seated players.`,
      };
    }

    const disconnected = seatedPlayers.find((p) => !p.connected);
    if (disconnected) {
      return {
        ok: false,
        error: `Waiting for ${disconnected.nickname} to reconnect.`,
      };
    }

    const notReady = seatedPlayers.find((p) => !p.ready);
    if (notReady) {
      return {
        ok: false,
        error: `${notReady.nickname} is not ready yet.`,
      };
    }

    this.clearBotMoveTimer(room);
    const roomPlayers = seatedPlayers.map((p) => this.serializePlayer(room, p));
    room.gameState = plugin.createInitialState(roomPlayers, options);
    room.phase = 'PLAYING';
    room.startedAt = Date.now();

    this.addSystemMessage(room, `${plugin.name} started!`);
    this.callbacks.onRoomState(room.code, this.serializeRoom(room));
    this.emitRoomsList();
    this.broadcastGameViews(room);
    this.scheduleBotTurnIfNeeded(room);

    return { ok: true };
  }

  backToLobby(socketId: string): SimpleAck {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) {
      return { ok: false, error: 'You are not in a room.' };
    }
    const { room, player } = ctx;

    if (room.phase !== 'PLAYING') {
      return { ok: true };
    }

    this.clearBotMoveTimer(room);
    room.phase = 'LOBBY';
    room.gameState = null;
    room.startedAt = null;

    for (const member of room.players.values()) {
      member.ready = false;
      member.botControlled = false;
      this.clearPlayerTimers(member);

      // Any player still offline when returning to lobby enters standard lobby eviction window
      if (!member.connected) {
        member.disconnectTimer = setTimeout(() => {
          const latestRoom = this.rooms.get(room.code);
          if (!latestRoom) return;
          const latestPlayer = latestRoom.players.get(member.playerId);
          if (!latestPlayer || latestPlayer.connected) return;
          latestPlayer.disconnectTimer = null;
          this.evictPlayer(latestRoom, latestPlayer.playerId, 'timed out after disconnect');
        }, RECONNECT_GRACE_MS);
        member.disconnectTimer.unref?.();
      }
    }

    this.addSystemMessage(room, `${player.nickname} returned the room to the lobby`);
    this.callbacks.onRoomState(room.code, this.serializeRoom(room));
    this.emitRoomsList();
    return { ok: true };
  }

  handleGameAction(socketId: string, action: unknown): SimpleAck {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) {
      return { ok: false, error: 'You are not in a room.' };
    }
    const { room, player } = ctx;

    if (room.phase !== 'PLAYING' || room.gameState === null) {
      return { ok: false, error: 'No active game in this room.' };
    }

    const plugin = this.gameRegistry.get(room.gameId);
    if (!plugin) {
      return { ok: false, error: 'Game plugin not found.' };
    }

    const validation = plugin.validateAction(room.gameState, player.playerId, action);
    if (!validation.valid) {
      return { ok: false, error: validation.reason ?? 'Invalid action.' };
    }

    // Clear any stale scheduled bot move on state transition (round reset, match end, double, play)
    // and re-evaluate cleanly after applying the new state.
    this.clearBotMoveTimer(room);
    room.gameState = plugin.applyAction(room.gameState, player.playerId, action);

    this.broadcastGameViews(room);
    this.scheduleBotTurnIfNeeded(room);

    return { ok: true };
  }

  sendChat(socketId: string, rawText: string): SimpleAck {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) {
      return { ok: false, error: 'You are not in a room.' };
    }
    const { room, player } = ctx;

    const text = (rawText ?? '').trim();
    if (!text) {
      return { ok: false, error: 'Message cannot be empty.' };
    }
    if (text.length > MAX_CHAT_LENGTH) {
      return {
        ok: false,
        error: `Message must be ${MAX_CHAT_LENGTH} characters or fewer.`,
      };
    }

    const message: ChatMessage = {
      id: randomUUID(),
      senderId: player.playerId,
      senderNickname: player.nickname,
      text,
      timestamp: Date.now(),
    };

    room.chat.push(message);
    if (room.chat.length > MAX_CHAT_HISTORY) {
      room.chat.splice(0, room.chat.length - MAX_CHAT_HISTORY);
    }

    this.callbacks.onChatMessage(room.code, message);
    return { ok: true };
  }

  sendReaction(socketId: string, rawEmoji: string): SimpleAck {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) {
      return { ok: false, error: 'You are not in a room.' };
    }
    const { room, player } = ctx;

    const emoji = (rawEmoji ?? '').trim();
    if (!(ALLOWED_REACTIONS as readonly string[]).includes(emoji)) {
      return { ok: false, error: 'Unsupported reaction.' };
    }

    const now = Date.now();
    if (now - player.lastReactionAt < REACTION_COOLDOWN_MS) {
      return { ok: false, error: 'Wait a moment before sending another reaction.' };
    }

    player.lastReactionAt = now;
    const event: RoomReactionEvent = {
      id: randomUUID(),
      playerId: player.playerId,
      nickname: player.nickname,
      seat: player.seat,
      emoji,
      timestamp: now,
    };

    this.callbacks.onReaction?.(room.code, event);
    return { ok: true };
  }

  sendNudge(socketId: string, rawTargetPlayerId: string): SimpleAck {
    const ctx = this.getSessionContext(socketId);
    if (!ctx) {
      return { ok: false, error: 'You are not in a room.' };
    }
    const { room, player } = ctx;

    const targetPlayerId = (rawTargetPlayerId ?? '').trim();
    if (!targetPlayerId || !room.players.has(targetPlayerId)) {
      return { ok: false, error: 'Target player is not in this room.' };
    }
    if (targetPlayerId === player.playerId) {
      return { ok: false, error: 'You cannot nudge yourself.' };
    }

    const now = Date.now();
    const remainingMs = NUDGE_COOLDOWN_MS - (now - room.lastNudgeAt);
    if (remainingMs > 0) {
      return {
        ok: false,
        error: `Please wait ${Math.ceil(remainingMs / 1000)}s before nudging again.`,
      };
    }

    room.lastNudgeAt = now;
    const event: RoomNudgeEvent = {
      fromPlayerId: player.playerId,
      fromNickname: player.nickname,
      targetPlayerId,
      timestamp: now,
    };

    this.callbacks.onNudge?.(room.code, event);
    return { ok: true };
  }

  /**
   * Public summary list of active rooms for the Lobby window.
   * NEVER exposes room passwords—only `hasPassword: boolean`.
   */
  listActiveRooms(): ActiveRoomSummary[] {
    const summaries: ActiveRoomSummary[] = [];

    for (const room of this.rooms.values()) {
      if (room.players.size === 0) {
        continue;
      }
      const plugin = this.gameRegistry.get(room.gameId);
      const host = room.players.get(room.hostPlayerId);
      const maxPlayers = plugin?.maxPlayers ?? SEAT_COUNT;
      // Count active connected members + seated players whose seats are held
      const activeCount = Array.from(room.players.values()).filter(
        (p) => p.connected || p.seat !== null,
      ).length;

      summaries.push({
        roomCode: room.code,
        roomName: room.roomName,
        hostName: host?.nickname ?? 'Host',
        gameType: plugin?.name ?? room.gameId,
        playerCount: Math.min(maxPlayers, activeCount),
        maxPlayers,
        status: room.phase === 'PLAYING' ? 'IN_PROGRESS' : 'WAITING',
        hasPassword: room.password !== null,
        createdAt: room.createdAt,
      });
    }

    summaries.sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'WAITING' ? -1 : 1;
      }
      return b.createdAt - a.createdAt;
    });

    return summaries;
  }

  getRoomSummary(code: string): RoomSummary | null {
    const room = this.rooms.get(normalizeCode(code));
    if (!room) {
      return null;
    }
    const seatedCount = room.seats.filter((seat) => seat !== null).length;
    return {
      code: room.code,
      roomName: room.roomName,
      hasPassword: room.password !== null,
      gameId: room.gameId,
      phase: room.phase,
      playerCount: room.players.size,
      seatedCount,
      seatCount: SEAT_COUNT,
      createdAt: room.createdAt,
    };
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  dispose(): void {
    for (const room of this.rooms.values()) {
      this.clearAllRoomTimers(room);
    }
    this.rooms.clear();
    this.socketToSession.clear();
  }

  private enableBotForPlayer(
    room: InternalRoom,
    player: InternalPlayer,
    reasonSuffix?: string,
  ): void {
    if (player.seat === null || player.connected || player.botControlled) {
      return;
    }

    player.botControlled = true;
    const prefix = reasonSuffix ? `${player.nickname} ${reasonSuffix} — ` : '';
    this.addSystemMessage(room, `${prefix}Bot is now playing for ${player.nickname}`);

    this.callbacks.onRoomState(room.code, this.serializeRoom(room));
    this.callbacks.onBotStatus?.(room.code, {
      id: randomUUID(),
      playerId: player.playerId,
      nickname: player.nickname,
      seat: player.seat,
      botControlled: true,
      timestamp: Date.now(),
    });

    this.scheduleBotTurnIfNeeded(room);
  }

  private scheduleBotTurnIfNeeded(room: InternalRoom): void {
    this.clearBotMoveTimer(room);

    if (room.phase !== 'PLAYING' || room.gameState === null) {
      return;
    }

    const plugin = this.gameRegistry.get(room.gameId);
    if (!plugin?.chooseBotAction) {
      return;
    }

    // Find the first bot-controlled seated player who currently has a legal turn/action
    const botPlayers = Array.from(room.players.values())
      .filter((p): p is InternalPlayer & { seat: SeatIndex } => p.botControlled && !p.connected && p.seat !== null)
      .sort((a, b) => a.seat - b.seat);

    let targetPlayerId: string | null = null;
    for (const botPlayer of botPlayers) {
      const candidateAction = plugin.chooseBotAction(room.gameState, botPlayer.playerId);
      if (
        candidateAction !== null &&
        plugin.validateAction(room.gameState, botPlayer.playerId, candidateAction).valid
      ) {
        targetPlayerId = botPlayer.playerId;
        break;
      }
    }

    if (!targetPlayerId) {
      return;
    }

    const scheduledForId = targetPlayerId;
    room.botMoveTimer = setTimeout(() => {
      const latestRoom = this.rooms.get(room.code);
      if (!latestRoom) {
        return;
      }
      latestRoom.botMoveTimer = null;

      if (latestRoom.phase !== 'PLAYING' || latestRoom.gameState === null) {
        return;
      }

      const latestPlugin = this.gameRegistry.get(latestRoom.gameId);
      if (!latestPlugin?.chooseBotAction) {
        return;
      }

      const latestPlayer = latestRoom.players.get(scheduledForId);
      // Re-check that the seat is still bot-controlled and offline
      if (
        !latestPlayer ||
        !latestPlayer.botControlled ||
        latestPlayer.connected ||
        latestPlayer.seat === null
      ) {
        this.scheduleBotTurnIfNeeded(latestRoom);
        return;
      }

      const action = latestPlugin.chooseBotAction(latestRoom.gameState, latestPlayer.playerId);
      if (
        action === null ||
        !latestPlugin.validateAction(latestRoom.gameState, latestPlayer.playerId, action).valid
      ) {
        return;
      }

      latestRoom.gameState = latestPlugin.applyAction(
        latestRoom.gameState,
        latestPlayer.playerId,
        action,
      );
      this.broadcastGameViews(latestRoom);
      this.scheduleBotTurnIfNeeded(latestRoom);
    }, BOT_MOVE_DELAY_MS);
    room.botMoveTimer.unref?.();
  }

  private broadcastGameViews(room: InternalRoom): void {
    for (const member of room.players.values()) {
      if (member.socketId && member.connected) {
        const viewPayload = this.buildGameViewForPlayer(room, member.playerId);
        if (viewPayload) {
          this.callbacks.onGameView(member.socketId, viewPayload);
        }
      }
    }
  }

  private emitRoomsList(): void {
    this.callbacks.onRoomsList?.(this.listActiveRooms());
  }

  private areAllPlayersDisconnected(room: InternalRoom): boolean {
    for (const member of room.players.values()) {
      if (member.connected) {
        return false;
      }
    }
    return true;
  }

  private syncAbandonedTimer(room: InternalRoom): void {
    if (!this.areAllPlayersDisconnected(room)) {
      this.clearAbandonedTimer(room);
      return;
    }
    if (room.abandonedTimer) {
      return;
    }
    room.abandonedTimer = setTimeout(() => {
      const latestRoom = this.rooms.get(room.code);
      if (!latestRoom) {
        return;
      }
      latestRoom.abandonedTimer = null;
      if (this.areAllPlayersDisconnected(latestRoom)) {
        this.deleteRoom(latestRoom);
      }
    }, RECONNECT_GRACE_MS);
    room.abandonedTimer.unref?.();
  }

  private deleteRoom(room: InternalRoom): void {
    this.clearAllRoomTimers(room);
    for (const member of room.players.values()) {
      if (member.socketId) {
        const mapped = this.socketToSession.get(member.socketId);
        if (mapped && mapped.code === room.code) {
          this.socketToSession.delete(member.socketId);
        }
      }
    }
    room.players.clear();
    this.rooms.delete(room.code);
    this.emitRoomsList();
  }

  private clearPlayerTimers(player: InternalPlayer): void {
    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }
    if (player.botTakeoverTimer) {
      clearTimeout(player.botTakeoverTimer);
      player.botTakeoverTimer = null;
    }
  }

  private clearBotMoveTimer(room: InternalRoom): void {
    if (room.botMoveTimer) {
      clearTimeout(room.botMoveTimer);
      room.botMoveTimer = null;
    }
  }

  private clearAbandonedTimer(room: InternalRoom): void {
    if (room.abandonedTimer) {
      clearTimeout(room.abandonedTimer);
      room.abandonedTimer = null;
    }
  }

  private clearAllRoomTimers(room: InternalRoom): void {
    this.clearBotMoveTimer(room);
    this.clearAbandonedTimer(room);
    for (const player of room.players.values()) {
      this.clearPlayerTimers(player);
    }
  }

  private getSessionContext(
    socketId: string,
  ): { room: InternalRoom; player: InternalPlayer } | null {
    const session = this.socketToSession.get(socketId);
    if (!session) {
      return null;
    }
    const room = this.rooms.get(session.code);
    if (!room) {
      return null;
    }
    const player = room.players.get(session.playerId);
    if (!player) {
      return null;
    }
    return { room, player };
  }

  private detachSocketFromCurrentRoom(socketId: string, evictImmediately: boolean): void {
    const session = this.socketToSession.get(socketId);
    if (!session) {
      return;
    }
    this.socketToSession.delete(socketId);
    const room = this.rooms.get(session.code);
    if (!room) {
      return;
    }
    this.callbacks.onDetachSocket?.(socketId, session.code);

    if (evictImmediately) {
      const player = room.players.get(session.playerId);
      if (player && room.phase === 'PLAYING' && player.seat !== null) {
        this.clearPlayerTimers(player);
        player.socketId = null;
        player.connected = false;
        player.disconnectedAt = Date.now();
        if (this.areAllPlayersDisconnected(room)) {
          this.deleteRoom(room);
        } else {
          this.enableBotForPlayer(room, player, 'left the match');
          this.emitRoomsList();
        }
        return;
      }
      this.evictPlayer(room, session.playerId, 'left the room');
    }
  }

  private evictPlayer(room: InternalRoom, playerId: string, reason: string): void {
    const player = room.players.get(playerId);
    if (!player) {
      return;
    }

    this.clearPlayerTimers(player);

    if (player.socketId) {
      const mapped = this.socketToSession.get(player.socketId);
      if (mapped && mapped.playerId === playerId) {
        this.socketToSession.delete(player.socketId);
      }
    }

    if (player.seat !== null) {
      room.seats[player.seat] = null;
    }

    room.players.delete(playerId);

    if (room.players.size === 0) {
      this.deleteRoom(room);
      return;
    }

    this.addSystemMessage(room, `${player.nickname} ${reason}`);

    if (room.hostPlayerId === playerId) {
      const remaining = Array.from(room.players.values());
      const nextHost = remaining.find((p) => p.connected) ?? remaining[0];
      room.hostPlayerId = nextHost.playerId;
      this.addSystemMessage(room, `${nextHost.nickname} is now the host`);
    }

    this.syncAbandonedTimer(room);
    this.callbacks.onRoomState(room.code, this.serializeRoom(room));
    this.emitRoomsList();
  }

  private findPlayerByToken(room: InternalRoom, playerToken: string): InternalPlayer | undefined {
    for (const player of room.players.values()) {
      if (player.playerToken === playerToken || player.playerId === playerToken) {
        return player;
      }
    }
    return undefined;
  }

  private findFirstEmptySeat(room: InternalRoom): SeatIndex | null {
    for (let i = 0; i < SEAT_COUNT; i += 1) {
      if (room.seats[i] === null) {
        return i as SeatIndex;
      }
    }
    return null;
  }

  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
        const idx = Math.floor(Math.random() * ROOM_CODE_ALPHABET.length);
        code += ROOM_CODE_ALPHABET[idx];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new Error('Failed to generate a unique room code.');
  }

  private addSystemMessage(room: InternalRoom, text: string): void {
    const message: ChatMessage = {
      id: randomUUID(),
      senderId: null,
      senderNickname: 'System',
      text,
      timestamp: Date.now(),
      isSystem: true,
    };

    room.chat.push(message);
    if (room.chat.length > MAX_CHAT_HISTORY) {
      room.chat.splice(0, room.chat.length - MAX_CHAT_HISTORY);
    }

    this.callbacks.onChatMessage(room.code, message);
  }

  private serializePlayer(room: InternalRoom, player: InternalPlayer): RoomPlayer {
    return {
      playerId: player.playerId,
      nickname: player.nickname,
      seat: player.seat,
      team: player.seat !== null ? getTeamForSeat(player.seat) : null,
      ready: player.ready,
      connected: player.connected,
      disconnectedAt: player.disconnectedAt,
      botControlled: player.botControlled,
      isHost: room.hostPlayerId === player.playerId,
    };
  }

  private serializeRoom(room: InternalRoom): RoomState {
    const players = Array.from(room.players.values())
      .map((player) => this.serializePlayer(room, player))
      .sort((a, b) => {
        if (a.seat !== null && b.seat !== null) return a.seat - b.seat;
        if (a.seat !== null) return -1;
        if (b.seat !== null) return 1;
        return a.nickname.localeCompare(b.nickname);
      });

    return {
      code: room.code,
      roomName: room.roomName,
      hasPassword: room.password !== null,
      createdAt: room.createdAt,
      hostPlayerId: room.hostPlayerId,
      gameId: room.gameId,
      phase: room.phase,
      players,
      seats: [...room.seats],
      chat: [...room.chat],
      availableGames: this.gameRegistry.listMetadata(),
      reconnectGraceMs: RECONNECT_GRACE_MS,
      botTakeoverGraceMs: BOT_TAKEOVER_GRACE_MS,
      startedAt: room.startedAt,
    };
  }

  private buildGameViewForPlayer(room: InternalRoom, playerId: string): GameViewPayload | undefined {
    if (room.phase !== 'PLAYING' || room.gameState === null) {
      return undefined;
    }
    const plugin = this.gameRegistry.get(room.gameId);
    if (!plugin) {
      return undefined;
    }
    return {
      gameId: plugin.id,
      view: plugin.getPlayerView(room.gameState, playerId),
    };
  }
}
