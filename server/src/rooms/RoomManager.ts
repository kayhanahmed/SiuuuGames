import { randomUUID } from 'node:crypto';
import {
  ALLOWED_REACTIONS,
  DEFAULT_GAME_ID,
  MAX_CHAT_HISTORY,
  MAX_CHAT_LENGTH,
  MAX_NICKNAME_LENGTH,
  MIN_NICKNAME_LENGTH,
  NUDGE_COOLDOWN_MS,
  REACTION_COOLDOWN_MS,
  RECONNECT_GRACE_MS,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  SEAT_COUNT,
  getTeamForSeat,
  type ChatMessage,
  type CreateRoomPayload,
  type GameViewPayload,
  type JoinRoomPayload,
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
  disconnectTimer: NodeJS.Timeout | null;
  lastReactionAt: number;
}

interface InternalRoom {
  code: string;
  hostPlayerId: string;
  gameId: string;
  phase: RoomPhase;
  players: Map<string, InternalPlayer>;
  seats: Array<string | null>;
  chat: ChatMessage[];
  gameState: unknown | null;
  startedAt: number | null;
  lastNudgeAt: number;
}

interface SocketSession {
  code: string;
  playerId: string;
}

export interface RoomManagerCallbacks {
  onRoomState: (code: string, state: RoomState) => void;
  onChatMessage: (code: string, message: ChatMessage) => void;
  onGameView: (socketId: string, payload: GameViewPayload) => void;
  onReaction?: (code: string, event: RoomReactionEvent) => void;
  onNudge?: (code: string, event: RoomNudgeEvent) => void;
  onDetachSocket?: (socketId: string, code: string) => void;
}

export interface RoomSummary {
  code: string;
  gameId: string;
  phase: RoomPhase;
  playerCount: number;
  seatedCount: number;
  seatCount: number;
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
      };
    }
    if (!playerToken) {
      return { ok: false, error: 'Missing player token.' };
    }

    const requestedGameId = payload.gameId ?? DEFAULT_GAME_ID;
    const gameId = this.gameRegistry.has(requestedGameId)
      ? requestedGameId
      : DEFAULT_GAME_ID;

    if (!this.gameRegistry.has(gameId)) {
      return { ok: false, error: `Game "${gameId}" is not registered.` };
    }

    // Leave any room this socket is currently attached to before creating a new one
    this.detachSocketFromCurrentRoom(socketId, true);

    const code = this.generateUniqueCode();
    const playerId = randomUUID();
    const player: InternalPlayer = {
      playerId,
      playerToken,
      nickname,
      socketId,
      seat: 0,
      ready: false,
      connected: true,
      disconnectedAt: null,
      disconnectTimer: null,
      lastReactionAt: 0,
    };

    const room: InternalRoom = {
      code,
      hostPlayerId: playerId,
      gameId,
      phase: 'LOBBY',
      players: new Map([[playerId, player]]),
      seats: [playerId, null, null, null],
      chat: [],
      gameState: null,
      startedAt: null,
      lastNudgeAt: 0,
    };

    this.rooms.set(code, room);
    this.socketToSession.set(socketId, { code, playerId });

    this.addSystemMessage(room, `${nickname} created room ${code}`);
    const snapshot = this.serializeRoom(room);
    this.callbacks.onRoomState(code, snapshot);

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
      return { ok: false, error: `Room code must be ${ROOM_CODE_LENGTH} characters.` };
    }
    if (!playerToken) {
      return { ok: false, error: 'Missing player token.' };
    }

    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `Room "${code}" was not found.` };
    }

    // Reconnection path: same playerToken already belongs to this room
    const existing = this.findPlayerByToken(room, playerToken);
    if (existing) {
      if (existing.disconnectTimer) {
        clearTimeout(existing.disconnectTimer);
        existing.disconnectTimer = null;
      }

      const wasDisconnected = !existing.connected;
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
      if (nickname.length >= MIN_NICKNAME_LENGTH && nickname.length <= MAX_NICKNAME_LENGTH) {
        existing.nickname = nickname;
      }

      this.socketToSession.set(socketId, { code, playerId: existing.playerId });

      if (wasDisconnected) {
        this.addSystemMessage(room, `${existing.nickname} reconnected`);
      }

      const snapshot = this.serializeRoom(room);
      this.callbacks.onRoomState(code, snapshot);

      const gameView = this.buildGameViewForPlayer(room, existing.playerId);
      return {
        ok: true,
        room: snapshot,
        playerId: existing.playerId,
        reconnected: true,
        ...(gameView ? { gameView } : {}),
      };
    }

    // New player path
    if (nickname.length < MIN_NICKNAME_LENGTH || nickname.length > MAX_NICKNAME_LENGTH) {
      return {
        ok: false,
        error: `Nickname must be between ${MIN_NICKNAME_LENGTH} and ${MAX_NICKNAME_LENGTH} characters.`,
      };
    }

    this.detachSocketFromCurrentRoom(socketId, true);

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
      disconnectTimer: null,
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

    player.socketId = null;
    player.connected = false;
    player.disconnectedAt = Date.now();

    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
    }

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
      this.evictPlayer(latestRoom, latestPlayer.playerId, 'timed out after disconnect');
    }, RECONNECT_GRACE_MS);
    player.disconnectTimer.unref?.();

    this.callbacks.onRoomState(room.code, this.serializeRoom(room));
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

  startGame(socketId: string): SimpleAck {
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

    const roomPlayers = seatedPlayers.map((p) => this.serializePlayer(room, p));
    room.gameState = plugin.createInitialState(roomPlayers);
    room.phase = 'PLAYING';
    room.startedAt = Date.now();

    this.addSystemMessage(room, `${plugin.name} started!`);
    this.callbacks.onRoomState(room.code, this.serializeRoom(room));

    for (const member of room.players.values()) {
      if (member.socketId && member.connected) {
        const viewPayload = this.buildGameViewForPlayer(room, member.playerId);
        if (viewPayload) {
          this.callbacks.onGameView(member.socketId, viewPayload);
        }
      }
    }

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

    room.phase = 'LOBBY';
    room.gameState = null;
    room.startedAt = null;
    for (const member of room.players.values()) {
      member.ready = false;
    }

    this.addSystemMessage(room, `${player.nickname} returned the room to the lobby`);
    this.callbacks.onRoomState(room.code, this.serializeRoom(room));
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

    room.gameState = plugin.applyAction(room.gameState, player.playerId, action);

    for (const member of room.players.values()) {
      if (member.socketId && member.connected) {
        const viewPayload = this.buildGameViewForPlayer(room, member.playerId);
        if (viewPayload) {
          this.callbacks.onGameView(member.socketId, viewPayload);
        }
      }
    }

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

  getRoomSummary(code: string): RoomSummary | null {
    const room = this.rooms.get(normalizeCode(code));
    if (!room) {
      return null;
    }
    const seatedCount = room.seats.filter((seat) => seat !== null).length;
    return {
      code: room.code,
      gameId: room.gameId,
      phase: room.phase,
      playerCount: room.players.size,
      seatedCount,
      seatCount: SEAT_COUNT,
    };
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  dispose(): void {
    for (const room of this.rooms.values()) {
      for (const player of room.players.values()) {
        if (player.disconnectTimer) {
          clearTimeout(player.disconnectTimer);
          player.disconnectTimer = null;
        }
      }
    }
    this.rooms.clear();
    this.socketToSession.clear();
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
      this.evictPlayer(room, session.playerId, 'left the room');
    }
  }

  private evictPlayer(room: InternalRoom, playerId: string, reason: string): void {
    const player = room.players.get(playerId);
    if (!player) {
      return;
    }

    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }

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
      this.rooms.delete(room.code);
      return;
    }

    this.addSystemMessage(room, `${player.nickname} ${reason}`);

    if (room.hostPlayerId === playerId) {
      const remaining = Array.from(room.players.values());
      const nextHost = remaining.find((p) => p.connected) ?? remaining[0];
      room.hostPlayerId = nextHost.playerId;
      this.addSystemMessage(room, `${nextHost.nickname} is now the host`);
    }

    this.callbacks.onRoomState(room.code, this.serializeRoom(room));
  }

  private findPlayerByToken(room: InternalRoom, playerToken: string): InternalPlayer | undefined {
    for (const player of room.players.values()) {
      if (player.playerToken === playerToken) {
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
      hostPlayerId: room.hostPlayerId,
      gameId: room.gameId,
      phase: room.phase,
      players,
      seats: [...room.seats],
      chat: [...room.chat],
      availableGames: this.gameRegistry.listMetadata(),
      reconnectGraceMs: RECONNECT_GRACE_MS,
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
