import http from 'node:http';
import {
  SOCKET_EVENTS,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@siuuugames/shared';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import { GameRegistry } from './games/GameRegistry.js';
import { twentyNinePlugin } from './games/twenty-nine/index.js';
import { RoomManager } from './rooms/RoomManager.js';
import { registerSocketHandlers } from './socket/registerHandlers.js';

const PORT = Number(process.env.PORT) || 3001;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || '*';

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN === '*' ? true : CLIENT_ORIGIN.split(',') }));
app.use(express.json());

const httpServer = http.createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: CLIENT_ORIGIN === '*' ? true : CLIENT_ORIGIN.split(','),
    methods: ['GET', 'POST'],
  },
});

const gameRegistry = new GameRegistry();
gameRegistry.register(twentyNinePlugin);

const roomManager = new RoomManager(gameRegistry, {
  onRoomState(code, state) {
    io.to(code).emit(SOCKET_EVENTS.ROOM_STATE, state);
  },
  onChatMessage(code, message) {
    io.to(code).emit(SOCKET_EVENTS.CHAT_MESSAGE, message);
  },
  onGameView(socketId, payload) {
    io.to(socketId).emit(SOCKET_EVENTS.GAME_VIEW, payload);
  },
  onRoomsList(rooms) {
    io.emit(SOCKET_EVENTS.ROOMS_LIST, rooms);
  },
  onBotStatus(code, event) {
    io.to(code).emit(SOCKET_EVENTS.ROOM_BOT_STATUS, event);
  },
  onReaction(code, event) {
    io.to(code).emit(SOCKET_EVENTS.ROOM_REACTION, event);
  },
  onNudge(code, event) {
    io.to(code).emit(SOCKET_EVENTS.ROOM_NUDGE, event);
  },
  onDetachSocket(socketId, code) {
    io.sockets.sockets.get(socketId)?.leave(code);
  },
});

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    rooms: roomManager.getRoomCount(),
    games: gameRegistry.listMetadata(),
  });
});

app.get('/api/rooms/:code', (req, res) => {
  const summary = roomManager.getRoomSummary(req.params.code);
  if (!summary) {
    res.status(404).json({ ok: false, error: 'Room not found.' });
    return;
  }
  res.json({ ok: true, room: summary });
});

registerSocketHandlers(io, roomManager);

httpServer.listen(PORT, () => {
  console.log(`[SiuuuGames] Server listening on http://localhost:${PORT}`);
});

function shutdown() {
  roomManager.dispose();
  io.close(() => {
    httpServer.close(() => {
      process.exit(0);
    });
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
