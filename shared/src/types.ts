export type TeamId = 'A' | 'B';

export type SeatIndex = 0 | 1 | 2 | 3;

export function getTeamForSeat(seat: SeatIndex): TeamId {
  return seat === 0 || seat === 2 ? 'A' : 'B';
}

export type RoomPhase = 'LOBBY' | 'PLAYING';

export interface RoomPlayer {
  playerId: string;
  nickname: string;
  seat: SeatIndex | null;
  team: TeamId | null;
  ready: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  botControlled: boolean;
  isHost: boolean;
}

export interface GameMetadata {
  id: string;
  name: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  seatCount: number;
  hasTeams: boolean;
}

export interface ChatMessage {
  id: string;
  senderId: string | null;
  senderNickname: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface RoomReactionEvent {
  id: string;
  playerId: string;
  nickname: string;
  seat: SeatIndex | null;
  emoji: string;
  timestamp: number;
}

export interface RoomNudgeEvent {
  fromPlayerId: string;
  fromNickname: string;
  targetPlayerId: string;
  timestamp: number;
}

export interface RoomBotStatusEvent {
  id: string;
  playerId: string;
  nickname: string;
  seat: SeatIndex;
  botControlled: boolean;
  timestamp: number;
}

export type ActiveRoomStatus = 'WAITING' | 'IN_PROGRESS';

export interface ActiveRoomSummary {
  roomCode: string;
  roomName: string;
  hostName: string;
  gameType: string;
  playerCount: number;
  maxPlayers: number;
  status: ActiveRoomStatus;
  hasPassword: boolean;
  createdAt: number;
}

export interface RoomState {
  code: string;
  roomName: string;
  hasPassword: boolean;
  createdAt: number;
  hostPlayerId: string;
  gameId: string;
  phase: RoomPhase;
  players: RoomPlayer[];
  seats: (string | null)[];
  chat: ChatMessage[];
  availableGames: GameMetadata[];
  reconnectGraceMs: number;
  botTakeoverGraceMs: number;
  startedAt: number | null;
}

export interface GameViewPayload<TView = unknown> {
  gameId: string;
  view: TView;
}

export interface PlaceholderGameView {
  gameId: string;
  gameName: string;
  message: string;
  startedAt: number;
  players: Array<{
    playerId: string;
    nickname: string;
    seat: SeatIndex;
    team: TeamId;
  }>;
}

export type SimpleAck = { ok: true } | { ok: false; error: string };

export type RoomJoinErrorCode =
  | 'PASSWORD_REQUIRED'
  | 'WRONG_PASSWORD'
  | 'ROOM_NOT_FOUND'
  | 'VALIDATION_ERROR';

export type RoomJoinAck =
  | {
      ok: true;
      room: RoomState;
      playerId: string;
      reconnected: boolean;
      gameView?: GameViewPayload;
    }
  | {
      ok: false;
      error: string;
      errorCode?: RoomJoinErrorCode;
    };

export interface CreateRoomPayload {
  nickname: string;
  playerToken: string;
  gameId?: string;
  roomName?: string;
  password?: string;
}

export interface JoinRoomPayload {
  code: string;
  nickname: string;
  playerToken: string;
  password?: string;
}
