// Maps for testing the world builder: a club race on a meadow and a night track with LED gates.
import type { GateDef, MapDef, ObjectDef, PrefabParams, Vec3 } from '../src/core/types';

const objects = (list: [id: string, prefab: string, x: number, z: number, yaw: number, params?: PrefabParams, y?: number][]): ObjectDef[] =>
  list.map(([id, prefab, x, z, yaw, params, y]) => ({ id, prefab, pos: [x, y ?? 0, z] as Vec3, rot: [0, yaw, 0] as Vec3, snap: true, ...(params ? { params } : {}) }));
const gates = (...ids: (string | [string, number])[]): GateDef[] => ids.map((g) => (typeof g === 'string' ? { object: g } : { object: g[0], opening: g[1] }));
const medals = { bronze: 60, silver: 45, gold: 36, author: 32 };

const meadow: MapDef = {
  version: 1, id: 'demo', name: { en: 'Builder demo', tr: 'Kurucu denemesi' }, author: 'dev', blurb: { en: '', tr: '' }, category: 'race', scale: 'normal', difficulty: 2, tags: [],
  env: { sky: 'noon_clouds', wind: { x: 2, z: 1, turbulence: 0.3, gust: 0.3 } },
  terrain: {
    size: 256, resolution: 257, horizon: 'forest', grass: { density: 0.8, height: 0.14 },
    ops: [{ op: 'fbm', amp: 3, freq: 0.006, octaves: 5, seed: 4, warp: 0.3, gain: 0.42 }, { op: 'mask_rect', x: 0, z: 0, hx: 45, hz: 32, falloff: 30, target: 0 }, { op: 'path', points: [[-128, 40], [-40, 38], [30, 44], [128, 30]], width: 3.2, falloff: 3, smooth: 14, lower: 0.1 }],
    layers: [{ texture: 'leafy_grass', grass: 1 }, { texture: 'sparse_grass', mask: 'noise', noise: 0.5, grass: 0.8 }, { texture: 'gravel_ground_01', mask: 'path', noise: 0.6 }],
  },
  objects: objects([
    ['start', 'start_podium', 0, 26, 0], ['finish', 'finish_arch', 0, 14, 0], ['g1', 'gate_5ft', -3, -6, 12], ['g2', 'gate_double', 10, -24, -35, { sponsor: 'volterra' }], ['f1', 'flag_feather', 28, -30, -80],
    ['g3', 'gate_7x6', 34, -10, 190], ['hur', 'gate_hurdle', 33, 6, 180], ['tw', 'gate_tower_dive', 22, 22, 90], ['g4', 'gate_ladder', -22, 20, 80, { levels: 3 }], ['g5', 'gate_dive', -36, 4, 30], ['g6', 'gate_hoop', -26, -16, -40], ['py', 'pylon_air', -14, -30, 0],
    ['infl', 'gate_inflatable', 12, 2, 90], ['tent1', 'pilot_tent', -6, 34, 180], ['tent2', 'pilot_tent', -1.5, 34.5, 176, { color: '#12459c', accent: '#f2f1ec', sponsor: 'nordprop' }], ['gen', 'race_generator', -10, 35, 40], ['stand', 'spectator_stand', 14, 35, 180, { length: 10, rows: 5 }],
    ['score', 'scoreboard', 26, 34, 200], ['net', 'safety_net', 8, 29.5, 0, { length: 45, height: 4 }], ['lt', 'light_tower', -18, 34, 200], ['sock', 'wind_sock', 40, 26, 0],
    ['b1', 'banner', -40, 30, 20], ['b2', 'banner', 44, -20, -70, { sponsor: 'gyrello' }], ['t1', 'tyre_stack', 5, 8, 0, { count: 3 }], ['h1', 'hay_bale', -9, 4, 20, { count: 4, layers: 2 }], ['c1', 'cone', -2.5, 11, 0], ['c2', 'cone', 2.5, 11, 0], ['tp', 'barrier_tape', -24, 30, 5, { length: 14 }],
    ['pad', 'pad_launch', 4, 24.5, 0], ['land', 'pad_landing', 12, 22, 10],
  ]),
  scatter: [
    { items: [{ prefab: 'tree_birch', weight: 2 }, { prefab: 'tree_oak' }, { prefab: 'tree_spruce', weight: 2 }], count: 260, seed: 3, area: { shape: 'rect', x: 0, z: 0, hx: 125, hz: 125 }, exclude: [{ x: 0, z: 0, r: 62 }], cluster: 0.7, scale: [0.8, 1.3] },
    { items: [{ prefab: 'bush_a' }, { prefab: 'bush_flower' }], count: 200, seed: 8, exclude: [{ x: 0, z: 0, r: 50 }], cluster: 0.8, scale: [0.6, 1.2] },
  ],
  spawns: [{ pos: [0, 0.4, 26], yaw: 0, snap: true }],
  courses: [{ id: 'gp', name: { en: 'GP', tr: 'GP' }, kind: 'race', laps: 3, gates: gates('finish', 'g1', ['g2', 0], 'f1', 'g3', 'hur', ['tw', 0], ['tw', 1], ['g4', 2], 'g5', 'g6', 'py'), medals }],
  bounds: { radius: 110, ceiling: 80 },
};
const ring = (n: number, r: number, f: (i: number, a: number) => [string, string, PrefabParams?]): ObjectDef[] => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2, [id, prefab, params] = f(i, a);
  return { id, prefab, pos: [Math.cos(a) * r, 0, Math.sin(a) * r * 0.7] as Vec3, rot: [0, (-a * 180) / Math.PI, 0] as Vec3, ...(params ? { params } : {}) };
});
const KINDS = ['gate_led_rect', 'gate_led_hex', 'gate_led_circle'];
const COLORS = ['#19c8ff', '#ff2d9b', '#2bff9a', '#ffae1a', '#8a3dff', '#ff3a22'];
const night: MapDef = {
  ...meadow, id: 'demo-night', env: { sky: 'night', wetness: 0.4 }, terrain: undefined, scatter: [], scale: 'normal',
  objects: [
    ...ring(12, 26, (i) => [`l${i}`, KINDS[i % 3]!, { color: COLORS[i % 6]!, width: 2.2, height: 2.2, size: 2.4 }]),
    ...objects([['tunnel', 'tunnel_led', 0, 0, 90, { shape: 'arch', length: 12 }], ['arch', 'finish_arch', 0, 9, 0, { lights: true }], ['lt1', 'light_tower', -30, -22, 220], ['lt2', 'light_tower', 30, 22, 40], ['score', 'scoreboard', 0, -30, 0], ['st', 'spectator_stand', 0, 28, 180, { length: 14 }]]),
  ].map((o) => ({ ...o, snap: undefined })),
  spawns: [{ pos: [0, 0.4, 15], yaw: 0 }],
  courses: [{ id: 'gp', name: { en: 'Night', tr: 'Gece' }, kind: 'race', laps: 3, gates: gates('arch', 'tunnel', 'l0', 'l3'), medals }],
};
export const DEMOS: Record<string, MapDef> = { demo: meadow, 'demo-night': night };
