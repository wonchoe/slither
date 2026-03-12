/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import { create } from 'zustand';
import { io, Socket } from 'socket.io-client';
import { GameState, InitPayload, LobbyInitPayload, OrbVisualStyle, RoomInfo, SpectateInitPayload } from '../shared/types';
import { sanitizeAvatarUrl, sanitizeNickname } from '../shared/security';

type AuthIdentity = {
  userId: string;
  nickname: string;
  avatarUrl: string | null;
  authToken: string | null;
};

type LaravelIdentityCandidate = {
  id?: unknown;
  nickname?: unknown;
  name?: unknown;
  avatar?: unknown;
  avatarUrl?: unknown;
  token?: unknown;
};

type CursorStyleAuthCandidate = {
  token?: unknown;
  user?: LaravelIdentityCandidate;
};

declare global {
  interface Window {
    __LARAVEL_AUTH_USER__?: LaravelIdentityCandidate;
    __CURSOR_STYLE_AUTH__?: CursorStyleAuthCandidate;
  }
}

const MAX_SEGMENTS_TO_SEND = 2500;

const sanitizeSegments = (segments: unknown) => {
  if (!Array.isArray(segments)) return [] as { x: number; y: number }[];

  const normalized: { x: number; y: number }[] = [];
  const slice = segments.slice(0, MAX_SEGMENTS_TO_SEND);

  for (const segment of slice) {
    if (!segment || typeof segment !== 'object') continue;
    const x = Number((segment as { x?: unknown }).x);
    const y = Number((segment as { y?: unknown }).y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    normalized.push({ x, y });
  }

  return normalized;
};

interface GameStore {
  socket: Socket | null;
  gameState: GameState | null;
  playerId: string | null;
  currentRoomId: string | null;
  currentRoomOrbStyle: OrbVisualStyle;
  sessionMode: 'lobby' | 'spectating' | 'playing';
  rooms: RoomInfo[];
  joinError: string | null;
  nickname: string;
  authIdentity: AuthIdentity | null;
  connect: () => void;
  setNickname: (nickname: string) => void;
  requestRooms: () => void;
  joinGame: (roomId: string) => void;
  spectateRoom: (roomId: string) => void;
  leaveToLobby: () => void;
  sendPlayerState: (data: any) => void;
  sendCollectOrb: (orbId: string) => void;
}

export const globalGameState: { current: GameState | null } = { current: null };
let lastUiUpdate = 0;

const STORAGE_NICKNAME_KEY = 'snake.nickname';

function getStoredNickname() {
  if (typeof window === 'undefined') return 'Snake';
  return sanitizeNickname(window.localStorage.getItem(STORAGE_NICKNAME_KEY), 'Snake');
}

function getLaravelIdentity(): AuthIdentity | null {
  if (typeof window === 'undefined') return null;

  const cursorStyleAuth = window.__CURSOR_STYLE_AUTH__;
  const cursorStyleUser = cursorStyleAuth?.user;
  const cursorStyleToken = typeof cursorStyleAuth?.token === 'string' ? cursorStyleAuth.token.trim() : '';

  if (cursorStyleUser && typeof cursorStyleUser === 'object') {
    const userId = String(cursorStyleUser.id ?? '').trim();
    if (userId) {
      const preferredName = cursorStyleUser.nickname ?? cursorStyleUser.name;
      const nickname = sanitizeNickname(preferredName, 'Snake');
      const avatarUrl = sanitizeAvatarUrl(cursorStyleUser.avatarUrl ?? cursorStyleUser.avatar);

      return {
        userId,
        nickname,
        avatarUrl,
        authToken: cursorStyleToken || null,
      };
    }
  }

  const candidate = window.__LARAVEL_AUTH_USER__;
  if (!candidate || typeof candidate !== 'object') return null;

  const userId = String(candidate.id ?? '').trim();
  if (!userId) return null;

  const preferredName = candidate.nickname ?? candidate.name;
  const nickname = sanitizeNickname(preferredName, 'Snake');
  const avatarUrl = sanitizeAvatarUrl(candidate.avatarUrl ?? candidate.avatar);

  const token = typeof candidate.token === 'string' ? candidate.token.trim() : '';

  return {
    userId,
    nickname,
    avatarUrl,
    authToken: token || null,
  };
}

export const useGameStore = create<GameStore>((set, get) => ({
  socket: null,
  gameState: null,
  playerId: null,
  currentRoomId: null,
  currentRoomOrbStyle: 'dot',
  sessionMode: 'lobby',
  rooms: [],
  joinError: null,
  nickname: getStoredNickname(),
  authIdentity: getLaravelIdentity(),
  connect: () => {
    if (get().socket) return;

    const authIdentity = get().authIdentity;
    const socket = io({
      auth: authIdentity?.authToken ? { token: authIdentity.authToken } : undefined,
    });

    socket.on('connect', () => {
      console.log('Connected to server');
      socket.emit('get_rooms');
    });

    socket.on('init', (payload: string | InitPayload) => {
      if (typeof payload === 'string') {
        set({ playerId: payload, sessionMode: 'playing', joinError: null });
        return;
      }
      set({
        playerId: payload.id,
        currentRoomId: payload.roomId,
        currentRoomOrbStyle: payload.orbStyle ?? 'dot',
        sessionMode: payload.mode ?? 'playing',
        joinError: null,
      });
    });

    socket.on('spectate_init', (payload: SpectateInitPayload) => {
      set({
        playerId: null,
        currentRoomId: payload.roomId,
        currentRoomOrbStyle: payload.orbStyle ?? 'dot',
        sessionMode: 'spectating',
        joinError: null,
      });
    });

    socket.on('lobby_init', (_payload: LobbyInitPayload) => {
      globalGameState.current = null;
      set({
        playerId: null,
        currentRoomId: null,
        currentRoomOrbStyle: 'dot',
        sessionMode: 'lobby',
        gameState: null,
        joinError: null,
      });
    });

    socket.on('rooms_update', (rooms: RoomInfo[]) => {
      set((state) => {
        let nextStyle = state.currentRoomOrbStyle;
        if (state.currentRoomId) {
          const currentRoom = rooms.find((room) => room.id === state.currentRoomId);
          if (currentRoom) {
            nextStyle = currentRoom.orbStyle;
          }
        }

        return { rooms, currentRoomOrbStyle: nextStyle };
      });
    });

    socket.on('join_error', (message: string) => {
      set({ joinError: message });
    });

    socket.on('state', (state: GameState) => {
      globalGameState.current = state;
      const now = Date.now();
      if (now - lastUiUpdate > 100) { // Throttle React updates to 10Hz
        set({ gameState: state });
        lastUiUpdate = now;
      }
    });

    set({ socket });
  },
  setNickname: (nickname: string) => {
    const safeNickname = sanitizeNickname(nickname, 'Snake');
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_NICKNAME_KEY, safeNickname);
    }
    set({ nickname: safeNickname });
  },
  requestRooms: () => {
    const { socket } = get();
    if (socket) {
      socket.emit('get_rooms');
    }
  },
  joinGame: (roomId: string) => {
    const { socket, nickname, authIdentity } = get();
    if (socket) {
      set({ joinError: null });
      const safeNickname = sanitizeNickname(
        authIdentity?.nickname ? authIdentity.nickname : nickname,
        'Snake'
      );
      const safeAvatarUrl = sanitizeAvatarUrl(authIdentity?.avatarUrl);

      socket.emit('join', {
        roomId,
        identity: {
          nickname: safeNickname,
          avatarUrl: safeAvatarUrl ?? undefined,
          authUserId: authIdentity?.userId,
          authToken: authIdentity?.authToken ?? undefined,
        },
      });
    }
  },
  spectateRoom: (roomId: string) => {
    const { socket } = get();
    if (socket) {
      set({ joinError: null });
      socket.emit('spectate', { roomId });
    }
  },
  leaveToLobby: () => {
    const { socket } = get();
    if (socket) {
      socket.emit('leave_to_lobby');
    }
  },
  sendPlayerState: (data) => {
    const { socket } = get();
    if (socket) {
      const payload = {
        segments: sanitizeSegments(data?.segments),
        score: Number.isFinite(Number(data?.score)) ? Number(data.score) : 0,
        currentAngle: Number.isFinite(Number(data?.currentAngle)) ? Number(data.currentAngle) : 0,
        isBoosting: Boolean(data?.isBoosting),
        state: data?.state === 'dead' ? 'dead' : 'alive',
      };
      socket.emit('update_state', payload);
    }
  },
  sendCollectOrb: (orbId) => {
    const { socket } = get();
    if (socket) {
      socket.emit('collect_orb', orbId);
    }
  },
}));
