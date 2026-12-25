// Lighthouse Cape: the last hour of light on a cape that the sea has almost cut off. Bridge, cleft, lighthouse, stacks in the surf, a harbour in the shade.
import { L } from '../core/i18n';
import type { CourseDef, MapDef, ObjectDef, PrefabParams, ScatterDef, Vec3 } from '../core/types';
import { ARCH, BRIDGE, BRIDGE_Y, CARS, EYE, facing, ground, HARBOUR, HELIPAD, LIGHT, OPS, SIZE, SPAWN, SPAWN_YAW, STACKS, sculpt, TOWER, YARD, type XZ } from './lighthouse-cape/plan';
import { ROCK } from './lighthouse-cape/prefabs';

const row = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
/** Stands on the ground; `y` is an offset. */
const put = (id: string, prefab: string, at: XZ, yaw = 0, params?: PrefabParams, y = 0, more?: Partial<ObjectDef>): ObjectDef => ({ id, prefab, pos: [at[0], y, at[1]], rot: [0, yaw, 0], snap: true, ...(params ? { params } : {}), ...more });
/** Absolute height: whatever stands in the sea or belongs to a structure. */
const fix = (id: string, prefab: string, pos: Vec3, yaw = 0, params?: PrefabParams, more?: Partial<ObjectDef>): ObjectDef => ({ id, prefab, pos, rot: [0, yaw, 0], ...(params ? { params } : {}), ...more });

const RED = '#b3221c', INK = '#14181d', WHITE = '#f2f1ec', ORANGE = '#f26a1b', BLUE = '#12459c', YELLOW = '#f2c21a';

// ───────── the light and its yard

const [lx, lz] = LIGHT;
const light: ObjectDef[] = [
  fix('lighthouse', 'lighthouse', [lx, YARD - 0.05, lz], 180, { height: 34, band: RED, on: true }),
  put('keeper', 'harbour_house', [lx + 17.5, lz - 7], 250, { paint: 'white', length: 10, floors: 1, lit: 0.7, seed: 4 }),
  put('store', 'harbour_house', [lx + 13, lz + 12], 215, { paint: 'white', length: 6, floors: 1, lit: 0, seed: 7 }),
  put('mast', 'antenna_mast', [lx + 9, lz + 15.5], 20, { height: 7, dish: true }),
  put('sock', 'wind_sock', [lx - 15, lz + 9], 0, { height: 5, size: 1.6 }),
  put('table', 'picnic_table', [lx - 11, lz - 2], 74, { kind: 'old', set: true, seed: 4 }),
  put('bench', 'bench', [lx - 14.5, lz + 3], -96, { kind: 'park' }),
  put('helipad', 'helipad', HELIPAD, 20, { radius: 6.5, height: 0.6, lit: 0 }),
  put('keeper_car', 'car', [lx + 5, lz - 16.5], 118, { body: 'suv', paint: 'green', seed: 3 }),
];

// ───────── walls: fields on the plateau, the road, the edge

/** A run of wall that follows the ground, with every piece tilted to its slope. */
const run = (id: string, points: XZ[], prefab = 'stone_wall', params: PrefabParams = { kind: 'dry', height: 1.1 }, piece = 5, skip: number[] = []): ObjectDef[] => {
  const out: ObjectDef[] = [];
  let n = 0;
  for (let s = 0; s + 1 < points.length; s++) {
    const a = points[s]!, b = points[s + 1]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(len / piece)), yaw = (Math.atan2(-(b[1] - a[1]), b[0] - a[0]) * 180) / Math.PI;
    for (let i = 0; i < k; i++, n++) {
      if (skip.includes(n)) continue;
      const p = (t: number): XZ => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], u = p(i / k), v = p((i + 1) / k), c = p((i + 0.5) / k), yu = ground(...u), yv = ground(...v);
      out.push(fix(`${id}${n}`, prefab, [c[0], (yu + yv) / 2 - 0.08, c[1]], yaw, { ...params, length: Math.round((len / k) * 2) / 2 + 0.5, rise: Math.max(-3, Math.min(3, Math.round((yv - yu) * 20) / 20)), seed: 1 + ((n * 3) % 7) }));
    }
  }
  return out;
};
const walls: ObjectDef[] = [
  ...run('yard', [[2, 78], [1, 100], [14, 114], [34, 112], [47, 100], [47, 78], [32, 70]], 'stone_wall', { kind: 'dry', height: 1 }),
  ...run('lane_w', [[14, -84], [18, -112], [22, -150], [10, -196]], undefined, undefined, 5, [7, 8, 15]),
  ...run('field_a', [[10, -198], [-48, -204], [-92, -222]], undefined, undefined, 5, [5]), ...run('field_b', [[-48, -204], [-60, -262], [-40, -300]], undefined, undefined, 5, [6]),
  ...run('field_c', [[34, -208], [60, -222], [62, -290], [36, -300]], undefined, undefined, 5, [9]), ...run('field_d', [[62, -290], [120, -300]]),
  ...run('west', [[-150, -196], [-204, -168], [-252, -160]], undefined, undefined, 5, [4, 5]),
  ...run('isle', [[-4, -16], [-9, 6], [-20, 14], [-32, 10]], undefined, undefined, 5, [3]),
  ...run('rail', [[-50, -140], [-37, -112]], 'wooden_fence', { kind: 'rail', height: 1.15 }, 6), ...run('rail_n', [[-6, -86], [16, -79]], 'wooden_fence', { kind: 'rail', height: 1.15 }, 6),
  ...run('rail_s', [[34, -26], [52, -22], [62, -8]], 'wooden_fence', { kind: 'rail', height: 1.15 }, 6),
];

// ───────── the neck: bridge, car park, the pilot's things at the spawn

const neck: ObjectDef[] = [
  fix('bridge', 'stone_bridge', [BRIDGE[0], BRIDGE_Y - 10.72, BRIDGE[1]], 90, { length: 40, width: 4, arches: 1, clearance: 10, hump: 1, seed: 2 }),
  // A slab of the roof is left where the sea once had a tunnel
  fix('span', 'sea_stack', [70, 0, -48.5], 80, { width: 46, thick: 9, height: 28, hole_w: 23, hole_h: 21, hole_y: 0.5, taper: 0, seed: 9 }),
  put('van', 'van', [CARS[0] - 3, CARS[1] + 3], 97, { paint: 'white', seed: 5 }), put('car1', 'car', [CARS[0] - 2.4, CARS[1] - 1], 93, { body: 'hatch', paint: 'red', seed: 2 }), put('car2', 'car', [CARS[0] - 2, CARS[1] - 5], 88, { body: 'sedan', paint: 'silver', seed: 7 }),
  put('sign', 'road_sign', [30.5, -84], 168, { kind: 'direction' }), put('no_entry', 'road_sign', [25.4, -74.6], 176, { kind: 'noentry' }),
  put('pad', 'pad_launch', SPAWN, SPAWN_YAW, { diameter: 1.2, color: ORANGE, accent: INK }),
  put('gear', 'gear_table', [SPAWN[0] + 1.4, SPAWN[1] - 5.2], 10, { seed: 4 }),
  put('flag1', 'flag_feather', [SPAWN[0] - 5, SPAWN[1] + 1.5], 180, { height: 3.4, color: ORANGE, accent: INK, sponsor: 'airmode' }),
  put('tower', 'old_tower', TOWER, 12, { height: 20, roof: 'battlement', lit: 0, seed: 3 }),
  put('tower_rubble', 'rubble_pile', [TOWER[0] + 6.6, TOWER[1] + 4], 30, { radius: 2.6, height: 0.9, slabs: 0, bricks: true, seed: 4 }),
];

// ───────── rocks in the surf

const stone = (id: string, s: { at: XZ; yaw: number; width: number; thick: number; height: number; seed?: number; hole_w?: number; hole_h?: number; hole_y?: number }, taper = 0.3): ObjectDef =>
  fix(id, 'sea_stack', [s.at[0], 0, s.at[1]], s.yaw, { width: s.width, thick: s.thick, height: s.height, hole_w: s.hole_w ?? 0, hole_h: s.hole_h ?? 0, hole_y: s.hole_y ?? 4, taper, seed: s.seed ?? 1 });
const rocks: ObjectDef[] = [stone('eye', { ...EYE, seed: 2 }, 0.28), stone('arch', { ...ARCH, seed: 6 }, 0.14), ...STACKS.map((s, i) => stone(`stack${i}`, s, 0.25 + (i % 3) * 0.12))];

// ───────── the harbour on the lee side

const [hx, hz] = HARBOUR;
const harbour: ObjectDef[] = [
  fix('pier', 'pier', [hx - 4, 0, hz + 40], 180, { length: 44, width: 3, height: 1.7, depth: 6, head: 10, rail: 'one', lamps: true, lit: 1, seed: 3 }),
  fix('yard', 'paving', [hx - 1, ground(hx, hz) - 0.02, hz - 1], 0, { width: 46, depth: 17, height: 0.12, surface: 'cobble', kerb: true }),
  put('house1', 'harbour_house', [hx + 13, hz - 7], 335, { paint: 'red', length: 9, floors: 2, lit: 0.6, seed: 2 }), put('house2', 'harbour_house', [hx + 28, hz + 2], 318, { paint: 'yellow', length: 8, floors: 2, lit: 0.4, seed: 5 }), put('house3', 'harbour_house', [hx - 32, hz - 3], 20, { paint: 'blue', length: 8, floors: 1, lit: 0.5, seed: 8 }),
  put('clutter1', 'harbour_clutter', [hx + 6, hz + 9], 20, { pots: 5, seed: 2 }), put('clutter2', 'harbour_clutter', [hx - 24, hz + 7], 200, { pots: 4, lifebuoy: false, seed: 6 }),
  put('barrels', 'yard_clutter', [hx + 5, hz - 12], 0, { type: 'crates', count: 7, radius: 1.6, seed: 3 }),
  put('beached1', 'rowing_boat', [hx - 14, hz + 12], 24, { color: 'green', bob: 0 }, 0.32, { rot: [3, 24, 11] }), put('beached2', 'rowing_boat', [hx - 18.4, hz + 10], 38, { color: 'red', bob: 0, seed: 4 }, 0.32, { rot: [3, 38, -10] }),
  fix('boat1', 'fishing_boat', [hx + 1.6, 0, hz + 50], 6, { length: 11, color: 'blue', lit: 1, seed: 2 }), fix('boat2', 'fishing_boat', [hx - 9.4, 0, hz + 43], 183, { length: 9, color: 'red', seed: 5 }),
  fix('boat3', 'fishing_boat', [hx + 34, 0, hz + 62], 130, { length: 12, color: 'green', seed: 7 }), fix('tender', 'rowing_boat', [hx + 20, 0, hz + 44], 80, { color: 'blue', seed: 3 }),
  fix('yacht', 'sailing_boat', [hx + 46, 0, hz + 98], 200, { length: 11, sails: 'furled', color: 'navy', seed: 3 }),
  put('lamp1', 'street_lamp', [hx + 3, hz + 3], 30, { style: 'classic', height: 4.5, on: true }), put('lamp2', 'street_lamp', [hx - 22, hz + 1], 100, { style: 'classic', height: 4.5, on: true }),
  put('truck', 'truck', [hx - 10, hz - 9], 62, { kind: 'flatbed', paint: 'blue', seed: 4 }),
  fix('buoy_r', 'buoy', [hx - 6, 0, hz + 126], 0, { kind: 'port', size: 1.3, lit: 1 }), fix('buoy_g', 'buoy', [hx + 28, 0, hz + 136], 0, { kind: 'starboard', size: 1.3, lit: 1 }), fix('buoy_c', 'buoy', [-216, 0, 118], 0, { kind: 'cardinal', size: 1.6, lit: 1 }),
  // Out at sea
  fix('sail1', 'sailing_boat', [-250, 0, 232], 128, { length: 14, sails: 'up', color: 'white', seed: 2 }), fix('sail2', 'sailing_boat', [96, 0, 318], 84, { length: 12, sails: 'up', color: 'red', seed: 5 }), fix('trawler', 'fishing_boat', [-330, 0, 96], 70, { length: 17, color: 'red', lit: 1, seed: 9 }),
];

// ───────── race around the light

const G = { start: [-30, 42] as XZ, west: [-13, 88] as XZ, south: [16, 124] as XZ, east: [60, 88] as XZ, drop: [66, 26] as XZ }, RUN: XZ = [27, 42];
const race: ObjectDef[] = [
  put('g_start', 'finish_arch', G.start, facing(...RUN), { width: 7, height: 3.8, color: INK, accent: ORANGE }),
  put('podium', 'start_podium', [G.start[0] - 5.4, G.start[1] - 8.4], facing(...RUN), { count: 6, tilt: 30 }),
  put('g_west', 'gate_7x6', G.west, facing(16, 40), { color: YELLOW, accent: INK, sponsor: 'kestrix', number: 2, raise: 0.8 }),
  put('g_south', 'pylon_air', G.south, facing(40, 4), { height: 6, color: RED, accent: WHITE, sponsor: 'signal9', side: 'left' }),
  put('g_east', 'gate_champ', G.east, facing(3, -46), { color: BLUE, accent: WHITE, sponsor: 'nordprop', number: 4 }),
  put('g_drop', 'gate_inflatable', G.drop, facing(22, -34), { width: 7, height: 4.6, color: ORANGE, accent: INK, sponsor: 'kestrix' }),
  put('tent', 'pilot_tent', [-13, 26], 60, { width: 4, depth: 3, color: ORANGE, accent: WHITE, sponsor: 'airmode', walls: 'back' }), put('tent2', 'pilot_tent', [-10, 32], 66, { width: 4, depth: 3, color: INK, accent: ORANGE, sponsor: 'kestrix', walls: 'back' }),
  put('race_gear', 'gear_table', [-16.5, 31.5], 60, { seed: 6 }), put('power', 'race_generator', [-8, 24], 20),
  put('flag2', 'flag_feather', [-36, 68], 150, { height: 4, color: BLUE, accent: WHITE, sponsor: 'nordprop' }), put('flag3', 'flag_feather', [-14, 112], 90, { height: 4, color: YELLOW, accent: INK, sponsor: 'kestrix' }), put('flag4', 'flag_feather', [72, 62], 0, { height: 4, color: RED, accent: WHITE, sponsor: 'signal9', side: 'right' }),
];

// ───────── nature

const clear = [{ x: lx + 4, z: lz, r: 27 }, { x: SPAWN[0], z: SPAWN[1], r: 9 }, { x: BRIDGE[0], z: BRIDGE[1], r: 26 }, { x: CARS[0], z: CARS[1], r: 10 }, { x: HELIPAD[0], z: HELIPAD[1], r: 9 }, { x: hx, z: hz, r: 20 }, { x: 206, z: -156, r: 12 }, { x: TOWER[0], z: TOWER[1], r: 8 }];
const boulders = (size: number, kind: string, n = 3): ScatterDef['items'] => row(n, (i) => ({ prefab: 'rock_cluster', params: { variant: i + 1, kind, size: size * (0.7 + 0.35 * i), count: 3 + i * 2 } }));
const scatter: ScatterDef[] = [
  // Blocks at the foot of the cliffs and in the shallows
  { items: boulders(2.6, 'limestone'), count: 270, seed: 11, area: { shape: 'circle', x: 0, z: 0, r: 330 }, height: [-1.6, 3.4], slope_max: 50, min_distance: 4, scale: [0.6, 1.6], cluster: 0.6, align: 0.3, sink: 0.4, exclude: [{ x: hx - 4, z: hz + 30, r: 34 }, { x: 0, z: -54, r: 22 }, { x: 40, z: -54, r: 22 }, { x: 80, z: -48, r: 20 }] },
  // Stones in the grass
  { items: boulders(1.1, 'limestone'), count: 120, seed: 13, area: { shape: 'circle', x: 0, z: -60, r: 330 }, height: [24, 60], slope_max: 30, min_distance: 7, scale: [0.5, 1.3], cluster: 0.7, align: 0.6, sink: 0.35, exclude: clear },
  // Gorse and thorn, bent low by the wind
  { items: [...row(3, (i) => ({ prefab: 'bush_flower', weight: 1.4, params: { variant: i + 1, height: 1.1 } })), ...row(3, (i) => ({ prefab: 'bush_dry', params: { variant: i + 1, height: 0.8 } }))], count: 420, seed: 14, area: { shape: 'circle', x: 0, z: -80, r: 340 }, height: [6, 60], slope_max: 34, min_distance: 2.2, scale: [0.6, 1.4], cluster: 0.85, exclude: clear },
  { items: [...row(4, (i) => ({ prefab: 'sapling_pine', params: { variant: i + 1, height: 4.5 } })), ...row(3, (i) => ({ prefab: 'bush_b', params: { variant: i + 1, height: 2.2 } }))], count: 150, seed: 15, area: { shape: 'circle', x: 190, z: -250, r: 110 }, height: [9, 60], slope_max: 32, min_distance: 3.5, scale: [0.7, 1.3], cluster: 0.9, sink: 0.15, exclude: clear },
  { items: row(4, (i) => ({ prefab: 'tree_pine', params: { variant: i + 1, height: 9 } })), count: 90, seed: 16, area: { shape: 'rect', x: -60, z: -390, hx: 330, hz: 50 }, height: [20, 80], slope_max: 32, min_distance: 6, scale: [0.7, 1.2], cluster: 0.85, sink: 0.15 },
];

// ───────── courses

const point = (pos: Vec3, dx: number, dz: number, w: number, h: number, kind: 'checkpoint' | 'gate' | 'dive' = 'checkpoint') => ({ pos, rot: [0, facing(dx, dz), 0] as Vec3, size: [w, h] as [number, number], kind });
const coast: CourseDef = {
  id: 'coast', name: L('Coast line', 'Sahil hattı'), kind: 'sprint', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 52.5, silver: 39.5, gold: 32.5, author: 29 },
  gates: [
    point([-33, 37, -66], -14, 18, 14, 9), { object: 'eye' }, point([-92, 13, 142], 42, 16, 16, 14), { object: 'arch', both: true }, point([104, 20, 88], 6, -50, 18, 16), point([112, 11, 0], 6, -40, 16, 14),
    point([166, 7, -112], 6, -30, 12, 8), { object: 'finish', kind: 'finish' },
  ],
  line: [[-25, 37.4, -77], [-33, 37, -66], [-54, 30, -46], [-92, 17, -14], [-128, 13.5, 34], [-138, 13, 76], [-126, 13, 118], [-92, 13, 142], [-46, 11, 142], [18, 10.5, 163], [66, 14, 158], [98, 18, 124], [104, 20, 88], [104, 16, 40], [112, 11, 0], [130, 9, -52], [154, 8, -90], [166, 7, -112], [170, 7, -146], [168, 9.5, -178]],
};
const keeper: CourseDef = {
  id: 'keeper', name: L("Keeper's round", 'Fenerci turu'), kind: 'race', laps: 3, drone: 'race-5', medals: { bronze: 116.5, silver: 87.5, gold: 72.4, author: 64.7 },
  gates: [{ object: 'g_start' }, { object: 'g_west' }, { object: 'g_south', kind: 'flag' }, { object: 'g_east' }, { object: 'g_drop' }, point([104, 13, -44], -30, -4, 14, 14), { object: 'span', both: true }, { object: 'bridge' }, point([-48, 15, -60], -30, 2, 16, 16), point([-74, 27, -10], 4, 36, 16, 14)],
};
const dive: CourseDef = {
  id: 'dive', name: L("Keeper's dive", 'Fener dalışı'), kind: 'freestyle_line', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 39.5, silver: 29.5, gold: 24.5, author: 21.9 },
  gates: [
    point([lx - 13, YARD + 38, lz - 6], 2, 20, 14, 10), { pos: [lx - 6, YARD + 22, lz + 20], rot: [-90, 0, 0], size: [16, 14], kind: 'dive' }, point([-34, 12, 146], -30, -6, 16, 14), point([-104, 12, 82], -14, -30, 16, 14), { object: 'eye', both: true },
    point([-62, 13, -58], 30, -2, 16, 14), { object: 'bridge', both: true }, { object: 'span', both: true }, { ...point([112, 12, -46], 30, 2, 18, 16), kind: 'finish' as const },
  ],
};

const map: MapDef = {
  version: 1, id: 'lighthouse-cape', name: L('Lighthouse Cape', 'Fener Burnu'), author: 'Airmode',
  blurb: L('The last hour of light on a cape the sea has almost cut off. Thread the Needle\'s Eye, shoot the cleft under the old bridge and dive the lighthouse down to the surf.', 'Denizin karadan neredeyse kopardığı bir burunda günün son ışığı. İğne Deliği\'nden geç, eski köprünün altındaki yarıktan gazla, fenerin tepesinden dalgalara dal.'),
  category: 'cinematic', scale: 'large', difficulty: 3, tags: ['sea', 'cliffs', 'dive', 'gaps', 'sunset', 'surf'], drone: 'vanta-5-freestyle',
  env: {
    // Sun low over the sea in the west-south-west: it lights the cliffs of the cape from the side
    sky: 'sunset', sky_rotation: -118, exposure: 0, fog: { density: 0.00042, height_falloff: 0.012, base_y: 0 },
    grade: { contrast: 1.06, saturation: 1.1, temperature: 0.08 }, bloom: 0.6, wind: { x: 3.2, z: -1.4, turbulence: 0.45, gust: 0.5 }, temperature_c: 14, ambience: ['sea', 'wind'],
  },
  terrain: {
    size: SIZE, resolution: 1025, horizon: 'sea', ops: OPS, sculpt: sculpt(), grass: { density: 0.75, height: 0.17, dry: 0.4 },
    layers: [
      // Shingle at the shore, turf above the reach of the waves
      { texture: 'coast_sand_rocks_02', albedo: '#8a7a60', material: 'sand' },
      { texture: 'leafy_grass', height: [1.7, 3.1, 900, 901], noise: 0.5, albedo: '#66693a', grass: 0.95, cover: 'meadow' },
      { texture: 'withered_grass', height: [2.2, 3.6, 900, 901], mask: 'noise', noise: 0.8, albedo: '#8b7a4c', grass: 0.8, cover: 'dry' },
      { texture: 'gravel_floor', mask: 'path', noise: 0.6, albedo: '#9a8c75', material: 'dirt' },
      { texture: 'rock_face_03', slope: [36, 45, 90, 91], noise: 0.5, scale: 5, albedo: ROCK, material: 'rock' },
      { texture: 'rock_face_03', height: [-60, -59, 1.2, 3.2], slope: [26, 36, 90, 91], noise: 0.5, scale: 3, albedo: '#3a3530', roughness: 0.7, material: 'rock' },
    ],
  },
  water: { y: 0, kind: 'sea', wave: 0.62, clarity: 5, color: '#0c4450' },
  objects: [...light, ...walls, ...neck, ...rocks, ...harbour, ...race, put('finish', 'gate_inflatable', [168, -178], facing(-3, -30), { width: 7, height: 4.6, color: RED, accent: WHITE, sponsor: 'airmode', finish: true })],
  scatter,
  spawns: [
    { pos: [SPAWN[0], 0.15, SPAWN[1]], yaw: SPAWN_YAW, snap: true },
    { pos: [G.start[0] - 5.4, 0.6, G.start[1] - 8.4], yaw: facing(...RUN), snap: true },
    { pos: [lx - 12, 0.15, lz - 14], yaw: 172, snap: true },
    { pos: [hx - 1, 0.15, hz + 6], yaw: 176, snap: true },
    { pos: [-216, 0.15, -100], yaw: facing(238, 192), snap: true },
  ],
  courses: [coast, keeper, dive],
  spots: [
    { name: L('The light', 'Fener'), pos: [lx - 34, YARD + 30, lz + 26], yaw: facing(34, -26), pitch: -6 },
    { name: L("Needle's Eye", 'İğne Deliği'), pos: [-104, 15, -8], yaw: facing(-24, 42), pitch: 2 },
    { name: L('The cleft', 'Yarık'), pos: [-66, 9, -59], yaw: facing(30, -1), pitch: 8 },
    { name: L('Tip arch', 'Burun kemeri'), pos: [-26, 10, 156], yaw: facing(44, 7), pitch: 2 },
    { name: L('Shingle cove', 'Çakıl koyu'), pos: [-102, 8, -120], yaw: facing(40, 190), pitch: 4 },
    { name: L('Fishing harbour', 'Balıkçı limanı'), pos: [150, 12, -96], yaw: facing(34, -60), pitch: -8 },
    { name: L('Watch tower', 'Gözcü kulesi'), pos: [TOWER[0] - 16, 66, TOWER[1] - 12], yaw: facing(120, 340), pitch: -6 },
  ],
  bounds: { radius: 385, ceiling: 190 },
  probe: { min: [-58, -1, -82], max: [108, 38, -20], cell: 5.5 },
  thumb: { pos: [-120, 40, -96], yaw: facing(90, 156), pitch: -5, fov: 62 },
};
export default map;
