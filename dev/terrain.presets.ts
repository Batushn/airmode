// Landscapes for judging the ground: each preset is a small map with the camera spots that show its difficult parts.
import type { EnvDef, TerrainDef, WaterDef } from '../src/core/types';

export interface View { x: number; z: number; up: number; yaw: number; pitch: number; fov?: number; abs?: boolean }
export interface Preset { terrain: TerrainDef; env: EnvDef; water?: WaterDef; views: Record<string, View> }

export const PRESETS: Record<string, Preset> = {
  meadow: {
    env: { sky: 'noon_clouds', wind: { x: 2, z: 1, turbulence: 0.3, gust: 0.3 } },
    terrain: {
      size: 512, resolution: 513, horizon: 'hills',
      ops: [
        { op: 'fbm', amp: 9, freq: 0.0036, octaves: 5, seed: 4, warp: 0.35, gain: 0.42 },
        { op: 'erode', iterations: 30, strength: 0.5, seed: 2 },
        { op: 'path', points: [[-250, 60], [-150, 30], [-60, 44], [10, 8], [70, -30], [140, -20], [256, -80]], width: 3.4, falloff: 3.5, smooth: 14, lower: 0.12 },
      ],
      layers: [
        { texture: 'leafy_grass', grass: 1 },
        { texture: 'forrest_ground_01', mask: 'noise', noise: 0.5, grass: 0.8, tint: '#dfe6c4' },
        { texture: 'withered_grass', mask: 'noise', noise: 0.15, grass: 0.7, tint: '#c3c08c' },
        { texture: 'gravel_ground_01', mask: 'path', noise: 0.6 },
      ],
    },
    views: {
      ground: { x: -20, z: 40, up: 1.7, yaw: 60, pitch: -10 },
      path: { x: -78, z: 43, up: 0.9, yaw: 82, pitch: -12 },
      low: { x: 60, z: 90, up: 14, yaw: -30, pitch: -14 },
      high: { x: 0, z: 150, up: 120, yaw: 0, pitch: -14 },
      down: { x: 0, z: 40, up: 60, yaw: 20, pitch: -60 },
    },
  },
  alpine: {
    env: { sky: 'clear_morning', sky_rotation: 0 },
    terrain: {
      size: 2048, resolution: 1025, horizon: 'mountains',
      ops: [
        { op: 'ridged', amp: 520, freq: 0.0011, octaves: 9, gain: 0.5, sharpness: 1.3, seed: 7, warp: 0.35 },
        { op: 'fbm', amp: 60, freq: 0.0024, octaves: 7, seed: 12, warp: 0.3 },
        { op: 'erode', iterations: 60, strength: 0.8, seed: 3 },
      ],
      layers: [
        { texture: 'sparse_grass', grass: 0.6 },
        { texture: 'rocky_terrain_02', mask: 'noise', height: [120, 220, 1e4, 1e4], noise: 0.5 },
        { texture: 'gravel_ground_01', slope: [22, 30, 90, 90], noise: 0.5 },
        { texture: 'rock_face_03', slope: [33, 41, 90, 91], noise: 0.6, scale: 7 },
        { texture: 'snow_02', height: [230, 320, 1e4, 1e4], slope: [0, 0, 40, 52], noise: 0.7 },
      ],
    },
    views: {
      ridge: { x: 0, z: 300, up: 60, yaw: 0, pitch: -8 },
      slope: { x: 180, z: 60, up: 2, yaw: 120, pitch: -6 },
      valley: { x: -300, z: 500, up: 30, yaw: 20, pitch: -4 },
      high: { x: 0, z: 700, up: 350, yaw: 0, pitch: -14 },
      wall: { x: 0, z: 0, up: 8, yaw: 220, pitch: -5 },
    },
  },
  canyon: {
    env: { sky: 'golden_hour' },
    terrain: {
      size: 1024, resolution: 1025, horizon: 'hills',
      ops: [
        { op: 'flat', height: 0 },
        { op: 'fbm', amp: 14, freq: 0.003, octaves: 6, seed: 5, warp: 0.4 },
        { op: 'canyon', path: [[-512, 120], [-330, 40], [-150, 110], [0, 0], [130, -120], [330, -60], [512, -160]], width: 150, depth: 85, wall: 0.85, floor_width: 46, noise: 0.7 },
        { op: 'canyon', path: [[60, 512], [30, 330], [-40, 180], [-60, 60]], width: 90, depth: 70, wall: 0.85, floor_width: 24, noise: 0.7 },
        { op: 'erode', iterations: 16, strength: 0.35, seed: 3 },
        { op: 'path', points: [[-512, 120], [-330, 44], [-150, 108], [0, 2], [130, -118], [330, -62], [512, -160]], width: 7, falloff: 9, smooth: 30 },
      ],
      layers: [
        { texture: 'dry_ground_rocks', tint: '#ffd9bd' },
        { texture: 'red_laterite_soil_stones', mask: 'noise', noise: 0.6 },
        { texture: 'cliff_side', slope: [31, 40, 90, 91], noise: 0.5, scale: 9 },
        { texture: 'sand_01', mask: 'path', tint: '#ffc9a0', noise: 0.8 },
      ],
    },
    views: {
      floor: { x: -30, z: 24, up: 2, yaw: 58, pitch: 4 },
      rim: { x: -40, z: -60, up: 12, yaw: 130, pitch: -18 },
      wall: { x: 60, z: -62, up: 9, yaw: 0, pitch: 6 },
      high: { x: -200, z: 300, up: 160, yaw: 50, pitch: -22 },
      fork: { x: 10, z: 250, up: 6, yaw: -10, pitch: -2 },
    },
  },
  forest: {
    env: { sky: 'overcast', wetness: 0.25 },
    terrain: {
      size: 256, resolution: 513, horizon: 'forest',
      ops: [
        { op: 'fbm', amp: 5, freq: 0.012, octaves: 7, seed: 9, warp: 0.4, gain: 0.45 },
        { op: 'billow', amp: 0.35, freq: 0.16, octaves: 3, seed: 3 },
        { op: 'path', points: [[-128, -20], [-60, -8], [-10, 12], [50, 4], [128, 30]], width: 1.8, falloff: 2.2, smooth: 8, lower: 0.08 },
      ],
      layers: [
        { texture: 'forest_leaves_02', tint: '#c6cbbd' },
        { texture: 'forrest_ground_01', mask: 'noise', noise: 0.6 },
        { texture: 'leafy_grass', mask: 'noise', noise: 0.25, grass: 0.5 },
        { texture: 'wood_chip_path', mask: 'path', noise: 0.7, tint: '#c9c6a8' },
      ],
    },
    views: {
      ground: { x: -12, z: 18, up: 1.6, yaw: 60, pitch: -18 },
      close: { x: -8, z: 14, up: 0.45, yaw: 85, pitch: -22 },
      low: { x: 30, z: 60, up: 9, yaw: -20, pitch: -16 },
      high: { x: 0, z: 100, up: 120, yaw: 0, pitch: -14 },
    },
  },
  coast: {
    env: { sky: 'summer_field', wind: { x: 5, z: 2, turbulence: 0.3, gust: 0.4 } },
    water: { y: 0, wave: 0.7, kind: 'sea', color: '#0b4650', clarity: 6 },
    terrain: {
      size: 1024, resolution: 1025, horizon: 'sea',
      ops: [
        { op: 'fbm', amp: 12, freq: 0.003, octaves: 6, seed: 6, warp: 0.4 },
        { op: 'flat', height: 0 },
        { op: 'fbm', amp: 9, freq: 0.003, octaves: 6, seed: 6, warp: 0.4 },
        { op: 'coast', angle: 100, offset: 40, width: 60, depth: 24, cliff: 34, noise: 2 },
        { op: 'erode', iterations: 14, strength: 0.4, seed: 4 },
      ],
      layers: [
        { texture: 'aerial_grass_rock', grass: 0.8 },
        { texture: 'leafy_grass', mask: 'noise', noise: 0.45, grass: 1 },
        { texture: 'rocky_terrain_02', slope: [22, 30, 90, 91], noise: 0.5 },
        { texture: 'rock_face_03', slope: [34, 42, 90, 91], noise: 0.5, scale: 8 },
        { texture: 'sand_01', height: [-100, -99, 1.8, 3.2], slope: [0, 0, 20, 28] },
      ],
    },
    views: {
      edge: { x: 20, z: 60, up: 6, yaw: 60, pitch: -16 },
      beach: { x: 70, z: -60, up: 2, yaw: 140, pitch: -6, abs: true },
      sea: { x: 200, z: 100, up: 3, yaw: -70, pitch: -2, abs: true },
      high: { x: -60, z: 200, up: 120, yaw: 40, pitch: -14 },
      down: { x: 90, z: 0, up: 60, yaw: 0, pitch: -55, abs: true },
    },
  },
  quarry: {
    env: { sky: 'high_clouds' },
    water: { y: -33, wave: 0.12, kind: 'lake', color: '#1f6f6a', clarity: 3 },
    terrain: {
      size: 512, resolution: 513, horizon: 'plains',
      ops: [
        { op: 'flat', height: 0 },
        { op: 'mound', x: 10, z: 0, radius: 175, height: -44, shape: 'plateau', noise: 0.5 },
        { op: 'terrace', steps: 6, sharpness: 0.9, strength: 0.92 },
        { op: 'fbm', amp: 5, freq: 0.005, octaves: 7, seed: 3, warp: 0.3 },
        { op: 'mound', x: -60, z: 60, radius: 26, height: 9, shape: 'cone', noise: 0.5 },
        { op: 'mound', x: 40, z: 70, radius: 18, height: 6, shape: 'cone', noise: 0.5 },
        { op: 'thermal', iterations: 6, angle: 52 },
        { op: 'path', points: [[250, 170], [150, 130], [90, 70], [20, 90], [-60, 20]], width: 9, falloff: 7, smooth: 40 },
      ],
      layers: [
        { texture: 'gravel_ground_01' },
        { texture: 'sparse_grass', height: [-5, -2, 1e4, 1e4], slope: [0, 0, 24, 32], grass: 0.7 },
        { texture: 'dry_ground_rocks', mask: 'noise', height: [-1e3, -1e3, -6, -3], noise: 0.5 },
        { texture: 'rock_face_03', slope: [32, 40, 90, 91], noise: 0.4, scale: 6 },
        { texture: 'red_laterite_soil_stones', mask: 'path', tint: '#dccab4', noise: 0.8 },
      ],
    },
    views: {
      floor: { x: -40, z: 40, up: 2.5, yaw: 40, pitch: 2 },
      rim: { x: 150, z: 120, up: 10, yaw: -50, pitch: -16 },
      high: { x: 0, z: 230, up: 120, yaw: 0, pitch: -25 },
      terrace: { x: 95, z: -60, up: 3, yaw: 200, pitch: -10 },
    },
  },
  snow: {
    env: { sky: 'overcast', weather: { type: 'snow', amount: 0.5 } },
    water: { y: 0, wave: 0, kind: 'lake', color: '#1d3f4a', clarity: 5, frozen: true },
    terrain: {
      size: 512, resolution: 513, horizon: 'forest',
      ops: [
        { op: 'flat', height: 2 },
        { op: 'fbm', amp: 5, freq: 0.006, octaves: 6, seed: 21, warp: 0.4 },
        { op: 'mound', x: 20, z: -40, radius: 110, height: -11, shape: 'plateau', noise: 0.7 },
        { op: 'erode', iterations: 20, strength: 0.4, seed: 2 },
      ],
      layers: [
        { texture: 'snow_02' },
        { texture: 'withered_grass', slope: [17, 24, 90, 91], noise: 0.9 },
        { texture: 'rock_face_03', slope: [36, 44, 90, 91], noise: 0.6 },
        { texture: 'gravel_ground_01', mask: 'flow', noise: 0.5 },
      ],
    },
    views: {
      lake: { x: 60, z: 70, up: 2.2, yaw: -20, pitch: -5 },
      ice: { x: 20, z: -20, up: 1.2, yaw: 0, pitch: -14, abs: true },
      low: { x: -40, z: 90, up: 12, yaw: 10, pitch: -12 },
      high: { x: 0, z: 200, up: 120, yaw: 0, pitch: -14 },
    },
  },
  river: {
    env: { sky: 'clear_morning', wind: { x: 1.5, z: 0.5, turbulence: 0.2, gust: 0.2 } },
    water: { y: -3.2, wave: 0.2, kind: 'river', flow: [1.6, -0.5], clarity: 1.6 },
    terrain: {
      size: 512, resolution: 513, horizon: 'hills',
      ops: [
        { op: 'fbm', amp: 7, freq: 0.004, octaves: 7, seed: 14, warp: 0.4 },
        { op: 'canyon', path: [[-256, 70], [-150, 60], [-60, 10], [20, 0], [90, -50], [180, -60], [256, -110]], width: 74, depth: 6.5, wall: 0.1, floor_width: 20, noise: 0.8 },
        { op: 'erode', iterations: 20, strength: 0.4, seed: 8 },
      ],
      layers: [
        { texture: 'leafy_grass', grass: 1 },
        { texture: 'sparse_grass', mask: 'noise', noise: 0.6, grass: 0.5 },
        { texture: 'gravel_ground_01', height: [-100, -99, -2.9, -1.9], noise: 0.7 },
        { texture: 'rock_face_03', slope: [33, 42, 90, 91], noise: 0.5 },
      ],
    },
    views: {
      bank: { x: 0, z: 26, up: 1.8, yaw: 60, pitch: -10 },
      stream: { x: -60, z: 10, up: 1.4, yaw: 95, pitch: -6, abs: true },
      high: { x: 0, z: 190, up: 110, yaw: 10, pitch: -22 },
      down: { x: 20, z: 6, up: 16, yaw: 30, pitch: -60, abs: true },
    },
  },
  city: {
    env: { sky: 'summer_field' },
    water: { y: -0.25, wave: 0.12, kind: 'pool', bounds: { x: 0, z: -14, hx: 12, hz: 6 } },
    terrain: {
      size: 256, resolution: 257, horizon: 'city',
      ops: [{ op: 'flat', height: 0 }, { op: 'mask_rect', x: 0, z: -14, hx: 12.5, hz: 6.5, target: -2, falloff: 0.4 }],
      layers: [{ texture: 'concrete_floor_worn_001' }, { texture: 'leafy_grass', mask: 'paint0', grass: 1 }],
    },
    views: {
      pool: { x: 9, z: 0, up: 2.2, yaw: -25, pitch: -14 },
      skyline: { x: 0, z: 60, up: 12, yaw: 0, pitch: 0 },
      high: { x: 0, z: 90, up: 120, yaw: 20, pitch: -12 },
    },
  },
};
