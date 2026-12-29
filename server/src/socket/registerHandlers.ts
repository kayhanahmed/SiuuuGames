import {
  SOCKET_EVENTS,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@siuuugames/shared';
import type { Server, Socket } from 'socket.io';
import type { RoomManager } from '../rooms/RoomManager.js';

export type TypedIOServer = Server<ClientToServerEvents, ServerToClientEvents>;
export type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

export function registerSocketHandlers(io: TypedIOServer, roomManager: RoomManager): void {
  io.on('connection', (socket: TypedSocket) => {
    // Immediately send the live active rooms list on socket connect
    socket.emit(SOCKET_EVENTS.ROOMS_LIST, roomManager.listActiveRooms());

    socket.on(SOCKET_EVENTS.ROOMS_LIST, (ack) => {
      const list = roomManager.listActiveRooms();
      socket.emit(SOCKET_EVENTS.ROOMS_LIST, list);
      ack?.(list);
    });

    socket.on(SOCKET_EVENTS.ROOM_CREATE, (payload, ack) => {
      const result = roomManager.createRoom(socket.id, payload);
      if (result.ok) {
        socket.join(result.room.code);
      } else {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, { error: result.error });
      }
      ack?.(result);
    });

    socket.on(SOCKET_EVENTS.ROOM_JOIN, (payload, ack) => {
      const result = roomManager.joinRoom(socket.id, payload);
      if (result.ok) {
        socket.join(result.room.code);
      } else if (
        result.errorCode !== 'PASSWORD_REQUIRED' &&
        result.errorCode !== 'WRONG_PASSWORD'
      ) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, { error: result.error });
      }
      ack?.(result);
    });

    socket.on(SOCKET_EVENTS.ROOM_LEAVE, (ack) => {
      const result = roomManager.leaveRoom(socket.id);
      for (const roomCode of socket.rooms) {
        if (roomCode !== socket.id) {
          socket.leave(roomCode);
        }
      }
      ack?.(result);
    });

    socket.on(SOCKET_EVENTS.LOBBY_SELECT_GAME, (payload, ack) => {
      const result = roomManager.selectGame(socket.id, payload?.gameId);
      if (!result.ok) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, { error: result.error });
      }
      ack?.(result);
    });

    socket.on(SOCKET_EVENTS.LOBBY_SELECT_SEAT, (payload, ack) => {
      const result = roomManager.selectSeat(socket.id, payload?.seat ?? null);
      if (!result.ok) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, { error: result.error });
      }
      ack?.(result);
    });

    socket.on(SOCKET_EVENTS.LOBBY_TOGGLE_READY, (payload, ack) => {
      const result = roomManager.toggleReady(socket.id, payload?.ready);
      if (!result.ok) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, { error: result.error });
      }
      ack?.(result);
    });

    socket.on(SOCKET_EVENTS.LOBBY_START_GAME, (ack) => {
      const result = roomManager.startGame(socket.id);
      if (!result.ok) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, { error: result.error });
      }
      ack?.(result);
    });

    socket.on(SOCKET_EVENTS.GAME_BACK_TO_LOBBY, (ack) => {
      const result = roomManager.backToLobby(socket.id);
      if (!result.ok) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, { error: result.error });
      }
      ack?.(result);
    });

    socket.on(SOCKET_EVENTS.GAME_ACTION, (payload, ack) => {
      const result = roomManager.handleGameAction(socket.id, payload?.action);
      if (!result.ok) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, { error: result.error });
      }
      ack?.(result);
    });

    socket.on(SOCKET_EVENTS.GAME_ACTIVATE_BOT, (payload, ack) => {
      const result = roomManager.activateBot(socket.id, payload?.targetPlayerId ?? '');
      if (!result.ok) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, { error: result.error });
      }
      ack?.(result);
    });

    socket.on(SOCKET_EVENTS.CHAT_SEND, (payload, ack) => {
      const result = roomManager.sendChat(socket.id, payload?.text ?? '');
      if (!result.ok) {
        socket.emit(SOCKET_EVENTS.ROOM_ERROR, { error: result.error });
      }
      ack?.(result);
    });

    socket.on(SOCKET_EVENTS.ROOM_REACTION, (payload, ack) => {
      const result = roomManager.sendReaction(socket.id, payload?.emoji ?? '');
      ack?.(result);
    });

    socket.on(SOCKET_EVENTS.ROOM_NUDGE, (payload, ack) => {
      const result = roomManager.sendNudge(socket.id, payload?.targetPlayerId ?? '');
      ack?.(result);
    });

    socket.on('disconnect', () => {
      roomManager.handleDisconnect(socket.id);
    });
  });
}
