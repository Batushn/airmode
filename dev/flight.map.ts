// Two small maps for the flight checks: a race field with every kind of gate and a pond to fall into, and a paved yard at night.
import type { GateDef, MapDef, ObjectDef, PrefabParams, Vec3 } from '../src/core/types';

const put = (id: string, prefab: string, x: number, z: number, yaw = 0, params?: PrefabParams, y = 0): ObjectDef => ({ id, prefab, pos: [x, y, z], rot: [0, yaw, 0], snap: true, ...(params ? { params } : {}) });
const gates = (...ids: (string | GateDef)[]): GateDef[] => ids.map((g) => (typeof g === 'string' ? { object: g } : g));
const spawn = (x: number, z: number, yaw = 0): { pos: Vec3; yaw: number; snap: boolean } => ({ pos: [x, 0.03, z], yaw, snap: true });

export const FIELD: MapDef = {
  version: 1, id: 'dev-field', name: { en: 'Flight check field', tr: 'Uçuş deneme sahası' }, author: 'dev', blurb: { en: 'Race field for scripted checks.', tr: 'Otomatik denemeler için yarış sahası.' },
  category: 'race', scale: 'normal', difficulty: 2, tags: ['dev'], drone: 'race-5',
  env: { sky: 'clear_morning', fog: { density: 0.0008, height_falloff: 0.012 }, wind: { x: 1.2, z: 0.6, turbulence: 0.1, gust: 0.2 }, ambience: ['meadow', 'wind'] },
  terrain: {
    size: 256, resolution: 257, horizon: 'forest', grass: { density: 0.8, height: 0.09 },
    ops: [{ op: 'fbm', amp: 3, freq: 0.008, octaves: 4, seed: 3, warp: 0.3, gain: 0.42 }, { op: 'mask_radial', x: 0, z: -10, inner: 62, outer: 104, target: 0 }, { op: 'mound', x: 78, z: 34, radius: 17, height: -1.8 }],
    layers: [{ texture: 'leafy_grass', grass: 1, cover: 'lawn' }, { texture: 'sparse_grass', mask: 'noise', noise: 0.5, grass: 0.8, cover: 'lawn' }],
  },
  water: { y: -0.45, wave: 0.15, kind: 'lake', bounds: { x: 78, z: 34, hx: 20, hz: 20 } },
  objects: [
    put('arch', 'finish_arch', 0, -6), put('g1', 'gate_5ft', 2, -26, -8), put('g2', 'gate_7x6', 14, -46, -50, { sponsor: 'volterra' }), put('g3', 'gate_double', 36, -50, -100), put('f1', 'flag_feather', 50, -40, 0, { height: 5 }),
    put('g4', 'gate_7x6', 46, -20, 170), put('g5', 'gate_ladder', 40, 4, 160, { levels: 3 }), put('g6', 'gate_hoop', 24, 22, 90), put('g7', 'gate_5ft', 6, 20, 78), put('podium', 'start_podium', 0, 9.4, 0, { count: 4, tilt: 0 }),
    put('tent', 'pilot_tent', -13, 8, 90), put('tent2', 'pilot_tent', -13, 12, 90, { color: '#12459c', accent: '#f2f1ec', sponsor: 'nordprop' }), put('light', 'light_tower', -16, -14, 60), put('sock', 'wind_sock', -9, -4),
    put('c1', 'cone', -2.4, 5), put('c2', 'cone', 2.4, 5), put('hay', 'hay_bale', 10, -30, 20, { count: 3 }), put('tyres', 'tyre_stack', 30, -58, 0, { count: 4 }), put('stand', 'spectator_stand', -16, -34, 90, { length: 12, rows: 5 }), put('banner', 'banner', 20, -62, 0),
  ],
  scatter: [{ items: [{ prefab: 'tree_birch', weight: 2 }, { prefab: 'tree_oak' }, { prefab: 'tree_spruce', weight: 2 }], count: 170, seed: 3, area: { shape: 'rect', x: 0, z: 0, hx: 122, hz: 122 }, exclude: [{ x: 8, z: -14, r: 84 }], cluster: 0.6, scale: [0.8, 1.3] }],
  spawns: [spawn(0, 7)],
  courses: [
    { id: 'gp', name: { en: 'Grand prix', tr: 'Büyük ödül' }, kind: 'race', laps: 3, drone: 'race-5', gates: gates('arch', 'g1', 'g2', 'g3', { object: 'g4' }, 'g5', { object: 'g6', both: true }, { object: 'g7', both: true }), medals: { bronze: 90, silver: 60, gold: 48, author: 42 } },
    { id: 'sprint', name: { en: 'Short sprint', tr: 'Kısa sprint' }, kind: 'sprint', laps: 1, drone: 'race-5', gates: gates('arch', 'g1', 'g2', 'g3'), medals: { bronze: 14, silver: 9, gold: 7, author: 6 } },
  ],
  bounds: { radius: 118, ceiling: 70 },
};

export const YARD: MapDef = {
  version: 1, id: 'dev-yard', name: { en: 'Flight check yard', tr: 'Uçuş deneme avlusu' }, author: 'dev', blurb: { en: 'Lit yard at night.', tr: 'Geceleyin ışıklı avlu.' },
  category: 'race', scale: 'normal', difficulty: 2, tags: ['dev'], drone: 'vanta-5-freestyle',
  env: { sky: 'night', wetness: 0.4, ambience: ['city'] },
  terrain: { size: 160, resolution: 129, ops: [{ op: 'flat', height: 0 }], layers: [{ texture: 'asphalt_track' }], horizon: 'city' },
  objects: [
    put('arch', 'finish_arch', 0, -4, 0, { lights: true }), put('l1', 'gate_led_rect', 4, -22, -20, { width: 2.2, height: 2.2, color: '#ff3b30' }), put('l2', 'gate_led_hex', 20, -30, -90, { size: 2.4, color: '#2f8bff' }), put('l3', 'gate_led_circle', 30, -14, 180, { size: 2.4, color: '#37d67a' }),
    put('l4', 'gate_led_rect', 22, 8, 100, { width: 2.2, height: 2.2, color: '#ffb020' }), put('lt', 'light_tower', -14, -10, 60), put('lt2', 'light_tower', 34, 10, 230),
  ],
  scatter: [], spawns: [spawn(0, 8)],
  courses: [{ id: 'gp', name: { en: 'Night laps', tr: 'Gece turları' }, kind: 'race', laps: 2, gates: gates('arch', 'l1', 'l2', 'l3', { object: 'l4', both: true }), medals: { bronze: 50, silver: 35, gold: 27, author: 23 } }],
  bounds: { radius: 75, ceiling: 50 },
};
