import type {
  ActiveRoomSummary,
  ChatMessage,
  CreateRoomPayload,
  GameViewPayload,
  JoinRoomPayload,
  RoomBotStatusEvent,
  RoomJoinAck,
  RoomNudgeEvent,
  RoomReactionEvent,
  RoomState,
  SeatIndex,
  SimpleAck,
} from './types.js';

export const SOCKET_EVENTS = {
  // Client -> Server (and Server -> Client for ROOMS_LIST, ROOM_REACTION, ROOM_NUDGE)
  ROOMS_LIST: 'rooms:list',
  ROOM_CREATE: 'room:create',
  ROOM_JOIN: 'room:join',
  ROOM_LEAVE: 'room:leave',
  LOBBY_SELECT_GAME: 'lobby:selectGame',
  LOBBY_SELECT_SEAT: 'lobby:selectSeat',
  LOBBY_TOGGLE_READY: 'lobby:toggleReady',
  LOBBY_START_GAME: 'lobby:startGame',
  GAME_BACK_TO_LOBBY: 'game:backToLobby',
  GAME_ACTION: 'game:action',
  GAME_ACTIVATE_BOT: 'game:activateBot',
  CHAT_SEND: 'chat:send',
  ROOM_REACTION: 'room:reaction',
  ROOM_NUDGE: 'room:nudge',

  // Server -> Client
  ROOM_STATE: 'room:state',
  ROOM_BOT_STATUS: 'room:botStatus',
  GAME_VIEW: 'game:view',
  CHAT_MESSAGE: 'chat:message',
  ROOM_ERROR: 'room:error',
} as const;

export interface ClientToServerEvents {
  [SOCKET_EVENTS.ROOMS_LIST]: (
    ack?: (rooms: ActiveRoomSummary[]) => void,
  ) => void;
  [SOCKET_EVENTS.ROOM_CREATE]: (
    payload: CreateRoomPayload,
    ack?: (res: RoomJoinAck) => void,
  ) => void;
  [SOCKET_EVENTS.ROOM_JOIN]: (
    payload: JoinRoomPayload,
    ack?: (res: RoomJoinAck) => void,
  ) => void;
  [SOCKET_EVENTS.ROOM_LEAVE]: (ack?: (res: SimpleAck) => void) => void;
  [SOCKET_EVENTS.LOBBY_SELECT_GAME]: (
    payload: { gameId: string },
    ack?: (res: SimpleAck) => void,
  ) => void;
  [SOCKET_EVENTS.LOBBY_SELECT_SEAT]: (
    payload: { seat: SeatIndex | null },
    ack?: (res: SimpleAck) => void,
  ) => void;
  [SOCKET_EVENTS.LOBBY_TOGGLE_READY]: (
    payload: { ready?: boolean },
    ack?: (res: SimpleAck) => void,
  ) => void;
  [SOCKET_EVENTS.LOBBY_START_GAME]: (ack?: (res: SimpleAck) => void) => void;
  [SOCKET_EVENTS.GAME_BACK_TO_LOBBY]: (ack?: (res: SimpleAck) => void) => void;
  [SOCKET_EVENTS.GAME_ACTION]: (
    payload: { action: unknown },
    ack?: (res: SimpleAck) => void,
  ) => void;
  [SOCKET_EVENTS.GAME_ACTIVATE_BOT]: (
    payload: { targetPlayerId: string },
    ack?: (res: SimpleAck) => void,
  ) => void;
  [SOCKET_EVENTS.CHAT_SEND]: (
    payload: { text: string },
    ack?: (res: SimpleAck) => void,
  ) => void;
  [SOCKET_EVENTS.ROOM_REACTION]: (
    payload: { emoji: string },
    ack?: (res: SimpleAck) => void,
  ) => void;
  [SOCKET_EVENTS.ROOM_NUDGE]: (
    payload: { targetPlayerId: string },
    ack?: (res: SimpleAck) => void,
  ) => void;
}

export interface ServerToClientEvents {
  [SOCKET_EVENTS.ROOMS_LIST]: (rooms: ActiveRoomSummary[]) => void;
  [SOCKET_EVENTS.ROOM_STATE]: (state: RoomState) => void;
  [SOCKET_EVENTS.ROOM_BOT_STATUS]: (event: RoomBotStatusEvent) => void;
  [SOCKET_EVENTS.GAME_VIEW]: (payload: GameViewPayload) => void;
  [SOCKET_EVENTS.CHAT_MESSAGE]: (message: ChatMessage) => void;
  [SOCKET_EVENTS.ROOM_REACTION]: (event: RoomReactionEvent) => void;
  [SOCKET_EVENTS.ROOM_NUDGE]: (event: RoomNudgeEvent) => void;
  [SOCKET_EVENTS.ROOM_ERROR]: (payload: { error: string }) => void;
}
