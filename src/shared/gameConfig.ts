/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

export type WorldPreset = {
  size: number;
  orbDensity: number;
  baseMaxOrbs: number;
  minZoom: number;
  maxZoom: number;
  zoomStep: number;
  orbVisualStyle: 'dot' | 'apple';
};

export const WORLD_PRESETS = {
  small: {
    size: 220,
    orbDensity: 0.012,
    baseMaxOrbs: 320,
    minZoom: 0.75,
    maxZoom: 1.8,
    zoomStep: 0.1,
    orbVisualStyle: 'apple',
  },
  medium: {
    size: 300,
    orbDensity: 0.01,
    baseMaxOrbs: 300,
    minZoom: 0.75,
    maxZoom: 1.8,
    zoomStep: 0.1,
    orbVisualStyle: 'apple',
  },
  large: {
    size: 420,
    orbDensity: 0.009,
    baseMaxOrbs: 280,
    minZoom: 0.65,
    maxZoom: 2,
    zoomStep: 0.1,
    orbVisualStyle: 'apple',
  },
} as const satisfies Record<string, WorldPreset>;

export type WorldPresetKey = keyof typeof WORLD_PRESETS;

export const ACTIVE_WORLD_PRESET: WorldPresetKey = 'medium';

export const GAME_CONFIG: WorldPreset = WORLD_PRESETS[ACTIVE_WORLD_PRESET];

export const getMaxOrbs = (config: WorldPreset = GAME_CONFIG) => {
  return Math.max(config.baseMaxOrbs, Math.floor(config.size * config.size * config.orbDensity));
};
