/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import express from 'express';
import { createServer as createViteServer } from 'vite';
import { Server } from 'socket.io';
import { createServer } from 'http';
import { v4 as uuidv4 } from 'uuid';
import dotenv from 'dotenv';
import {
  ClientIdentityPayload,
  GameState,
  JoinPayload,
  LobbyInitPayload,
  OrbVisualStyle,
  RoomInfo,
  SpectateInitPayload,
  WORLD_SIZE,
  TICK_RATE,
  MAX_ORBS,
  INITIAL_LENGTH,
  SEGMENT_SPACING,
  ORB_SPAWN_RATE,
} from './src/shared/types.ts';
import { sanitizeAvatarUrl, sanitizeNickname } from './src/shared/security.ts';

dotenv.config({ path: '../.env' });

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',
  },
});

const PORT = Number(process.env.PORT) || 3010;

const COLORS = [
  '#ff7eb3', // vibrant pink
  '#ffb86c', // vibrant orange
  '#f1fa8c', // vibrant yellow
  '#50fa7b', // vibrant green
  '#8be9fd', // vibrant blue
  '#bd93f9', // vibrant purple
];

type RoomConfig = {
  id: string;
  name: string;
  maxPlayers: number;
  orbStyle: OrbVisualStyle;
};

type RoomRuntime = RoomConfig & {
  state: GameState;
};

const ROOM_CONFIGS: RoomConfig[] = [
  { id: 'arena-1', name: 'Neon Nexus', maxPlayers: 16, orbStyle: 'dot' },
  { id: 'arena-2', name: 'Apple Rush', maxPlayers: 16, orbStyle: 'apple' },
  { id: 'arena-3', name: 'Leaf Valley', maxPlayers: 16, orbStyle: 'leaf' },
];

const createGameState = (): GameState => ({
  players: {},
  orbs: {},
  leaderboard: [],
});

const rooms: Record<string, RoomRuntime> = Object.fromEntries(
  ROOM_CONFIGS.map((config) => [config.id, { ...config, state: createGameState() }])
);

const socketRooms = new Map<string, string>();
const socketModes = new Map<string, 'playing' | 'spectating' | 'lobby'>();
const reportedMatchSockets = new Set<string>();
const MAX_SEGMENTS_FROM_CLIENT = 2500;

const STATS_ENDPOINT = process.env.SLITHER_STATS_INGEST_URL
  || `${(process.env.APP_URL || 'http://127.0.0.1').replace(/\/$/, '')}/chat/api/internal/slither/match`;

const INTERNAL_SECRET = process.env.CHAT_INTERNAL_SECRET || '';

function sanitizeClientSegments(segments: unknown) {
  if (!Array.isArray(segments)) return [] as { x: number; y: number }[];

  const normalized: { x: number; y: number }[] = [];
  const slice = segments.slice(0, MAX_SEGMENTS_FROM_CLIENT);

  for (const segment of slice) {
    if (!segment || typeof segment !== 'object') continue;
    const x = Number((segment as { x?: unknown }).x);
    const y = Number((segment as { y?: unknown }).y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    normalized.push({ x, y });
  }

  return normalized;
}

function getRoomPopulation(roomId: string) {
  const room = rooms[roomId];
  if (!room) return 0;
  return Object.keys(room.state.players).length;
}

function getRoomSummaries(): RoomInfo[] {
  return ROOM_CONFIGS.map((room) => ({
    id: room.id,
    name: room.name,
    currentPlayers: getRoomPopulation(room.id),
    maxPlayers: room.maxPlayers,
    orbStyle: room.orbStyle,
    previewPlayers: Object.values(rooms[room.id]?.state.players ?? {})
      .filter((entry) => entry.state === 'alive')
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map((entry) => entry.name),
  }));
}

function emitRoomsUpdate() {
  io.emit('rooms_update', getRoomSummaries());
}

function spawnOrb(roomId: string, x?: number, y?: number, value = 1, color?: string, force = false) {
  const room = rooms[roomId];
  if (!room) return;
  if (!force && Object.keys(room.state.orbs).length >= MAX_ORBS) return;
  const id = uuidv4();
  room.state.orbs[id] = {
    id,
    x: x ?? (Math.random() - 0.5) * WORLD_SIZE,
    y: y ?? (Math.random() - 0.5) * WORLD_SIZE,
    value,
    color: color ?? COLORS[Math.floor(Math.random() * COLORS.length)],
  };
}

// Initial orbs
for (const room of ROOM_CONFIGS) {
  for (let i = 0; i < Math.floor(MAX_ORBS * 0.6); i++) {
    spawnOrb(room.id);
  }
}

let snakeCounter = 1;

function selectRoom(socketId: string, preferredRoomId?: string) {
  if (preferredRoomId && rooms[preferredRoomId]) {
    const preferred = rooms[preferredRoomId];
    if (
      getRoomPopulation(preferred.id) < preferred.maxPlayers ||
      Boolean(preferred.state.players[socketId])
    ) {
      return preferred;
    }
  }

  return ROOM_CONFIGS
    .map((entry) => rooms[entry.id])
    .find((room) => room && getRoomPopulation(room.id) < room.maxPlayers);
}

function sanitizeIdentity(identity?: ClientIdentityPayload) {
  const safeNickname = sanitizeNickname(identity?.nickname, `Snake-${snakeCounter++}`);
  const safeAvatarUrl = sanitizeAvatarUrl(identity?.avatarUrl);
  const authUserId = typeof identity?.authUserId === 'string' && identity.authUserId.length <= 128
    ? identity.authUserId
    : null;
  const authToken = typeof identity?.authToken === 'string' && identity.authToken.length <= 4096
    ? identity.authToken
    : null;

  if (authToken) {
    // Reserved for future Laravel token verification on join.
  }

  return {
    nickname: safeNickname,
    avatarUrl: safeAvatarUrl,
    authUserId,
  };
}

function removePlayerFromRoom(socketId: string, dropOrbs: boolean) {
  const roomId = socketRooms.get(socketId);
  if (!roomId) return;
  const room = rooms[roomId];
  if (!room) return;

  const player = room.state.players[socketId];
  if (player) {
    if (dropOrbs && player.state === 'alive') {
      player.segments.forEach((seg, i) => {
        if (i % 2 === 0) spawnOrb(roomId, seg.x, seg.y, 1, player.color, true);
      });
    }
    delete room.state.players[socketId];
  }
}

function didPlayerWinInRoom(playerId: string, roomId: string): boolean {
  const room = rooms[roomId];
  if (!room) return false;

  const board = Object.values(room.state.players)
    .filter((entry) => entry.state === 'alive')
    .sort((a, b) => b.score - a.score);

  return board.length > 0 && board[0].id === playerId;
}

async function reportMatchResult(socketId: string, roomId: string, score: number, isWin: boolean) {
  if (reportedMatchSockets.has(socketId)) return;

  const room = rooms[roomId];
  const player = room?.state.players[socketId];
  if (!player?.authUserId) return;
  if (!INTERNAL_SECRET) return;

  reportedMatchSockets.add(socketId);

  try {
    await fetch(STATS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Chat-Internal-Secret': INTERNAL_SECRET,
      },
      body: JSON.stringify({
        authUserId: player.authUserId,
        nickname: player.name,
        avatarUrl: player.avatarUrl ?? null,
        score: Math.max(0, Math.floor(score)),
        isWin,
        roomId,
        playedAt: new Date().toISOString(),
      }),
    });
  } catch (error) {
    console.error('Failed to ingest slither match stats:', error);
  }
}

function findActiveSocketByAuthUserId(authUserId: string, exceptSocketId?: string): string | null {
  for (const roomConfig of ROOM_CONFIGS) {
    const room = rooms[roomConfig.id];
    if (!room) continue;

    for (const [socketId, player] of Object.entries(room.state.players)) {
      if (socketId === exceptSocketId) continue;
      if (player.state !== 'alive') continue;
      if (player.authUserId && player.authUserId === authUserId) {
        return socketId;
      }
    }
  }

  return null;
}

io.on('connection', (socket) => {
  console.log('Player connected:', socket.id);
  socketModes.set(socket.id, 'lobby');
  socket.emit('rooms_update', getRoomSummaries());

  socket.on('get_rooms', () => {
    socket.emit('rooms_update', getRoomSummaries());
  });

  socket.on('join', (payload?: JoinPayload) => {
    reportedMatchSockets.delete(socket.id);
    const identity = sanitizeIdentity(payload?.identity);

    if (identity.authUserId) {
      const duplicateSocketId = findActiveSocketByAuthUserId(identity.authUserId, socket.id);
      if (duplicateSocketId) {
        socket.emit('join_error', 'You are already in game in another tab/browser.');
        socket.emit('rooms_update', getRoomSummaries());
        return;
      }
    }

    const currentRoomId = socketRooms.get(socket.id);
    const preferredRoomId = typeof payload?.roomId === 'string' ? payload.roomId : undefined;
    const selectedRoom = selectRoom(socket.id, preferredRoomId);

    if (!selectedRoom) {
      socket.emit('join_error', 'No free rooms available right now.');
      socket.emit('rooms_update', getRoomSummaries());
      return;
    }

    if (currentRoomId && currentRoomId !== selectedRoom.id) {
      const previousRoom = rooms[currentRoomId];
      if (previousRoom && previousRoom.state.players[socket.id]) {
        delete previousRoom.state.players[socket.id];
      }
      socket.leave(currentRoomId);
    }

    socket.join(selectedRoom.id);
    socketRooms.set(socket.id, selectedRoom.id);
    socketModes.set(socket.id, 'playing');

    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    const startX = (Math.random() - 0.5) * (WORLD_SIZE - 20);
    const startY = (Math.random() - 0.5) * (WORLD_SIZE - 20);
    const angle = Math.random() * Math.PI * 2;

    const segments = [];
    for (let i = 0; i < INITIAL_LENGTH; i++) {
      segments.push({
        x: startX - Math.cos(angle) * i * SEGMENT_SPACING,
        y: startY - Math.sin(angle) * i * SEGMENT_SPACING,
      });
    }

    selectedRoom.state.players[socket.id] = {
      id: socket.id,
      name: identity.nickname,
      avatarUrl: identity.avatarUrl,
      authUserId: identity.authUserId,
      color,
      segments,
      score: INITIAL_LENGTH,
      isBoosting: false,
      state: 'alive',
      currentAngle: angle,
      inputs: { left: false, right: false, boost: false },
    };

    socket.emit('init', {
      id: socket.id,
      roomId: selectedRoom.id,
      mode: 'playing',
      orbStyle: selectedRoom.orbStyle,
    });
    socket.emit('state', selectedRoom.state);
    emitRoomsUpdate();
  });

  socket.on('spectate', (payload?: { roomId?: string }) => {
    const currentRoomId = socketRooms.get(socket.id);
    const preferredRoomId = typeof payload?.roomId === 'string' ? payload.roomId : undefined;
    const selectedRoom = preferredRoomId && rooms[preferredRoomId] ? rooms[preferredRoomId] : null;

    if (!selectedRoom) {
      socket.emit('join_error', 'Selected room not found.');
      socket.emit('rooms_update', getRoomSummaries());
      return;
    }

    if (currentRoomId && currentRoomId !== selectedRoom.id) {
      socket.leave(currentRoomId);
    }

    removePlayerFromRoom(socket.id, false);
    socket.join(selectedRoom.id);
    socketRooms.set(socket.id, selectedRoom.id);
    socketModes.set(socket.id, 'spectating');

    const initPayload: SpectateInitPayload = {
      roomId: selectedRoom.id,
      mode: 'spectating',
      orbStyle: selectedRoom.orbStyle,
    };
    socket.emit('spectate_init', initPayload);
    socket.emit('state', selectedRoom.state);
    emitRoomsUpdate();
  });

  socket.on('leave_to_lobby', () => {
    const currentRoomId = socketRooms.get(socket.id);

    if (currentRoomId && socketModes.get(socket.id) === 'playing') {
      const room = rooms[currentRoomId];
      const player = room?.state.players[socket.id];
      if (player) {
        const isWin = didPlayerWinInRoom(socket.id, currentRoomId);
        void reportMatchResult(socket.id, currentRoomId, player.score, isWin);
      }
    }

    removePlayerFromRoom(socket.id, false);

    if (currentRoomId) {
      socket.leave(currentRoomId);
    }

    socketRooms.delete(socket.id);
    socketModes.set(socket.id, 'lobby');

    const payload: LobbyInitPayload = { mode: 'lobby' };
    socket.emit('lobby_init', payload);
    socket.emit('rooms_update', getRoomSummaries());
    emitRoomsUpdate();
  });

  socket.on('update_state', (data: { segments?: unknown, score?: unknown, currentAngle?: unknown, isBoosting?: unknown, state?: unknown }) => {
    if (socketModes.get(socket.id) !== 'playing') return;
    const roomId = socketRooms.get(socket.id);
    if (!roomId) return;
    const room = rooms[roomId];
    if (!room) return;

    const player = room.state.players[socket.id];
    if (player && player.state === 'alive') {
      const safeSegments = sanitizeClientSegments(data.segments);
      const safeScore = Number(data.score);
      const safeAngle = Number(data.currentAngle);

      if (safeSegments.length > 0) {
        player.segments = safeSegments;
      }

      if (Number.isFinite(safeScore)) {
        player.score = safeScore;
      }

      if (Number.isFinite(safeAngle)) {
        player.currentAngle = safeAngle;
      }

      player.isBoosting = Boolean(data.isBoosting);
      
      if (data.state === 'dead') {
        void reportMatchResult(socket.id, roomId, player.score, false);
        player.state = 'dead';
        // Drop orbs
        player.segments.forEach((seg, i) => {
          if (i % 2 === 0) spawnOrb(roomId, seg.x, seg.y, 1, player.color, true);
        });
      }
    }
  });

  socket.on('collect_orb', (orbId: string) => {
    if (socketModes.get(socket.id) !== 'playing') return;
    const roomId = socketRooms.get(socket.id);
    if (!roomId) return;
    const room = rooms[roomId];
    if (!room) return;

    if (room.state.orbs[orbId]) {
      delete room.state.orbs[orbId];
    }
  });

  socket.on('disconnect', () => {
    console.log('Player disconnected:', socket.id);
    const shouldDrop = socketModes.get(socket.id) === 'playing';

    const roomId = socketRooms.get(socket.id);
    if (shouldDrop && roomId) {
      const room = rooms[roomId];
      const player = room?.state.players[socket.id];
      if (player) {
        const isWin = didPlayerWinInRoom(socket.id, roomId);
        void reportMatchResult(socket.id, roomId, player.score, isWin);
      }
    }

    removePlayerFromRoom(socket.id, shouldDrop);
    socketRooms.delete(socket.id);
    socketModes.delete(socket.id);
    reportedMatchSockets.delete(socket.id);
    emitRoomsUpdate();
  });
});

// Game Loop
let lastRoomsUpdateTs = 0;

setInterval(() => {
  for (const roomConfig of ROOM_CONFIGS) {
    const room = rooms[roomConfig.id];
    if (!room) continue;

    // Update players (just for boosting orb drops)
    for (const id in room.state.players) {
      const player = room.state.players[id];
      if (player.state === 'alive' && player.isBoosting) {
        if (Math.random() < 0.1 && player.segments.length > 0) {
          const tail = player.segments[player.segments.length - 1];
          spawnOrb(room.id, tail.x, tail.y, 1, player.color, true);
        }
      }
    }

    // Spawn random orbs
    if (Math.random() < ORB_SPAWN_RATE) {
      spawnOrb(room.id);
    }

    // Update leaderboard
    room.state.leaderboard = Object.values(room.state.players)
      .filter(p => p.state === 'alive')
      .sort((a, b) => b.score - a.score)
      .slice(0, 10)
      .map(p => ({
        id: p.id,
        name: p.name,
        score: Math.floor(p.score),
        color: p.color,
        avatarUrl: p.avatarUrl ?? null,
        authUserId: p.authUserId ?? null,
      }));

    // Broadcast room state only to room members
    io.to(room.id).emit('state', room.state);
  }

  // Keep room occupancy fresh in UI (throttled)
  const now = Date.now();
  if (now - lastRoomsUpdateTs > 500) {
    emitRoomsUpdate();
    lastRoomsUpdateTs = now;
  }

}, 1000 / TICK_RATE);

async function startServer() {
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
