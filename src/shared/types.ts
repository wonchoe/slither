/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import { GAME_CONFIG, getMaxOrbs } from './gameConfig';

export type GameState = {
  players: Record<string, Player>;
  orbs: Record<string, Orb>;
  leaderboard: LeaderboardEntry[];
};

export type PlayerState = 'alive' | 'dead' | 'spectating';

export type Player = {
  id: string;
  name: string;
  avatarUrl?: string | null;
  authUserId?: string | null;
  color: string;
  segments: { x: number; y: number }[];
  score: number;
  isBoosting: boolean;
  state: PlayerState;
  currentAngle: number;
  inputs: { left: boolean; right: boolean; boost: boolean };
};

export type Orb = {
  id: string;
  x: number;
  y: number;
  value: number;
  color: string;
};

export type OrbVisualStyle = 'dot' | 'apple' | 'leaf';

export type LeaderboardEntry = {
  id: string;
  name: string;
  score: number;
  color: string;
  avatarUrl?: string | null;
  authUserId?: string | null;
};

export type RoomInfo = {
  id: string;
  name: string;
  currentPlayers: number;
  maxPlayers: number;
  previewPlayers: string[];
  orbStyle: OrbVisualStyle;
};

export type InitPayload = {
  id: string;
  roomId: string;
  mode?: 'playing';
  orbStyle?: OrbVisualStyle;
};

export type SpectateInitPayload = {
  roomId: string;
  mode: 'spectating';
  orbStyle?: OrbVisualStyle;
};

export type LobbyInitPayload = {
  mode: 'lobby';
};

export type ClientIdentityPayload = {
  nickname?: string;
  avatarUrl?: string;
  authUserId?: string;
  authToken?: string;
};

export type JoinPayload = {
  roomId?: string;
  identity?: ClientIdentityPayload;
};

export const WORLD_CONFIG = GAME_CONFIG;

export const WORLD_SIZE = WORLD_CONFIG.size;
export const ORB_VISUAL_STYLE = WORLD_CONFIG.orbVisualStyle;
export const BASE_SPEED = 15;
export const BOOST_SPEED = 30;
export const TICK_RATE = 60; // 60 updates per second
export const ORB_SPAWN_RATE = 0.1; // Orbs per tick
export const MAX_ORBS = getMaxOrbs(WORLD_CONFIG);
export const INITIAL_LENGTH = 10;
export const SEGMENT_SPACING = 0.5;
export const TURN_SPEED = Math.PI * 3; // Radians per second

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
