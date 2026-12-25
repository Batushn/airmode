// Pine Run: a misty morning in a valley full of pines. The trail starts at a cabin on the lake, runs between the legs of the fire lookout and
// through a covered bridge; the brook below it is a course of its own.
import { L } from '../core/i18n';
import type { CourseDef, MapDef, ObjectDef, PrefabParams, ScatterDef, Vec3 } from '../core/types';
import { besideBrook, besideWay, ground, lakeEdge, paint, RES, sculpt, SIZE } from './pine-run/ground';
import { ARCH, BROOK_IN, BROOK_OUT, CABIN, CLEARING, closest, COVERED, curve, FOOTLOG, GRID, headingAt, LAKE, ROADS, seeded, SPRING, SUN, TOWER, TRAIL_EAST, TRAIL_SOUTH, TRAIL_WEST, type XZ, YARD } from './pine-run/plan';
import './pine-run/prefabs';

/** Compass heading instead of yaw, standing on the ground. */
const put = (id: string, prefab: string, at: XZ, heading = 0, params?: PrefabParams, y = 0, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos: [at[0], y, at[1]], rot: [0, -heading, 0], snap: true, ...(params ? { params } : {}), ...more });
/** Absolute height, for bridges and everything in the water. */
const fix = (id: string, prefab: string, pos: Vec3, heading = 0, params?: PrefabParams, roll = 0): ObjectDef => ({ id, prefab, pos, rot: [0, -heading, roll], ...(params ? { params } : {}) });
const row = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
const r2 = (v: number): number => Math.round(v * 100) / 100;

const ORANGE = '#f26a1b', BLUE = '#1f4fa8', YELLOW = '#f2c21a', GREEN = '#1d3a26', INK = '#14181d';
const EAST = curve(TRAIL_EAST), WEST = curve(TRAIL_WEST), SOUTH = curve(TRAIL_SOUTH), BROOK = [curve(BROOK_IN), curve([BROOK_IN[BROOK_IN.length - 1]!, [2, -4], BROOK_OUT[0]!]), curve(BROOK_OUT)].flat();

// ───────── gates and bridges

/** Gate across a trail, turned into its direction. */
const gate = (id: string, line: readonly XZ[], at: XZ, number: number, color: string, width = 2.6, height = 2.2): ObjectDef => put(id, 'trail_gate', at, headingAt(line, at), { width, height, number, color, seed: 1 + (number % 5) });
/** Gate whose posts stand in the water. */
const wet = (id: string, line: readonly XZ[], at: XZ, number: number, color: string, width: number, height: number, deep: number): ObjectDef => fix(id, 'trail_gate', [at[0], 0, at[1]], headingAt(line, at), { width, height, number, color, deep, seed: 1 + (number % 5) });
/** Trunk from bank to bank across the brook. */
function windfall(id: string, at: XZ, heading: number, length: number, radius: number, seed: number, lift = 0): ObjectDef {
  const a = (heading * Math.PI) / 180, ux = Math.cos(a), uz = Math.sin(a), h = (t: number): number => ground(at[0] + ux * length * t, at[1] + uz * length * t);
  const y0 = h(-0.44) + radius * 0.75 + lift, y1 = h(0.44) + radius * 0.5, y = (y0 + y1) / 2;
  return fix(id, 'fallen_pine', [at[0], r2(y), at[1]], heading, { length, radius, gap: Math.max(1.6, Math.min(3, Math.round((y - radius - 0.25) * 10) / 10)), seed }, r2((Math.atan2(y1 - y0, length * 0.88) * 180) / Math.PI));
}
const towerHeading = headingAt(TRAIL_EAST, [TOWER.x, TOWER.z]), bridgeHeading = headingAt(TRAIL_EAST, COVERED), DECK = 3.62;
const works: ObjectDef[] = [
  put('arch', 'trail_gate', ARCH, 0, { width: 7, height: 3.6, finish: true, color: ORANGE, seed: 2 }),
  put('tower', 'fire_tower', [TOWER.x, TOWER.z], towerHeading, { height: TOWER.height, deep: 1.6 }),
  fix('bridge', 'covered_bridge', [COVERED[0], DECK, COVERED[1]], bridgeHeading, { length: 16, clear: 2.5 }),
  fix('footbridge', 'log_footbridge', [FOOTLOG[0], 3.6, FOOTLOG[1]], headingAt(TRAIL_WEST, FOOTLOG), { length: 15, clear: 2.6 }),
  gate('e2', TRAIL_EAST, [2, -36], 2, ORANGE), gate('e4', TRAIL_EAST, [71, -66], 4, ORANGE), gate('e5', TRAIL_EAST, [94, -25], 5, ORANGE), gate('e7', TRAIL_EAST, [69, 47], 7, ORANGE), gate('e8', TRAIL_EAST, [81, 83], 8, ORANGE), gate('e9', TRAIL_EAST, [48, 101.6], 9, ORANGE), gate('e10', TRAIL_EAST, [9, 84], 10, ORANGE),
  gate('w3', TRAIL_WEST, [-38, -74], 3, BLUE, 3, 2.4), gate('w4', TRAIL_WEST, [-96, -51], 4, BLUE, 2.8, 2.4), gate('w6', TRAIL_WEST, [-81, 38], 6, BLUE, 2.8, 2.4), gate('w7', TRAIL_WEST, [-46, 52], 7, BLUE, 2.8, 2.4), gate('w8', TRAIL_WEST, [-9, 54.3], 8, BLUE, 3.4, 2.6),
  wet('b1', BROOK, [-97, -80], 1, YELLOW, 4.4, 2.8, 1.8), wet('b4', BROOK, [4, -4.5], 4, YELLOW, 4, 2.8, 3.2), wet('b7', BROOK, [104, 30], 7, YELLOW, 4.2, 2.8, 1.8),
  gate('b8', TRAIL_SOUTH, [118, 76], 8, YELLOW, 2.8, 2.3), gate('b9', TRAIL_SOUTH, [90, 98.6], 9, YELLOW, 2.8, 2.3),
  windfall('fallen1', [-60, -42], headingAt(BROOK, [-60, -42]), 20, 0.48, 3, 0.5), windfall('fallen2', [50, 6.4], headingAt(BROOK, [50, 6.4]) + 14, 18, 0.42, 7, 0.4),
];

// ───────── lake, cabin, trailhead

const lakeside: ObjectDef[] = [
  put('cabin', 'log_cabin', CABIN, -45, { lit: 0.9, seed: 4 }),
  fix('pier', 'pier', [17, 0, 19.1], 0, { length: 17, width: 2, height: 0.7, depth: 3, head: 3.5, rail: 'none', lamps: false }),
  fix('boat', 'rowing_boat', [20.4, 0, 12], 172, { color: 'green' }), fix('boat2', 'rowing_boat', [-12.5, 0.02, 17.6], 40, { color: 'red', bob: 0.4, seed: 4 }),
  put('podium', 'start_podium', [GRID[0], GRID[1] + 3.2], 0, { count: 4, tilt: 30, color: ORANGE }),
  put('map_board', 'trail_map', [10.6, 50.5], -24),
  put('tent', 'pilot_tent', [-8, 66], 100, { color: GREEN, accent: '#efe9da', width: 3, depth: 3 }),
  put('tent_table', 'gear_table', [14.5, 63], 82, { seed: 5 }), put('picnic', 'picnic_table', [19, 31], 24, { kind: 'old', seed: 3 }), put('picnic2', 'picnic_table', [-14.5, 47.5], 70, { kind: 'old', set: false, seed: 8 }),
  put('van', 'van', [-14.6, 73], 10, { paint: 'green', seed: 4 }), put('car', 'car', [-22.4, 80], 200, { body: 'suv', paint: 'sand', seed: 9 }), put('car2', 'car', [-26.5, 87], 24, { body: 'hatch', paint: 'graphite', seed: 6 }),
  put('flag_l', 'flag_feather', [-1.6, 45.6], 0, { height: 3.4, color: ORANGE, accent: INK, side: 'left' }), put('flag_r', 'flag_feather', [9.6, 45.6], 0, { height: 3.4, color: ORANGE, accent: INK, side: 'right' }),
  put('firewood', 'log_deck', [-30.5, 38], 40, { length: 2, cols: 9, layers: 6, radius: 0.09, seed: 4 }), put('block', 'stump_a', [-27, 43], 30, { variant: 1 }),
  // ring of stones with two logs to sit on
  put('fire', 'rock_cluster', [13, 34], 0, { size: 0.5, count: 9, cap: 'none', variant: 3 }), put('sit1', 'log_a', [10.4, 34.6], 80, undefined, 0, { scale: 0.7 }), put('sit2', 'log_a', [14, 36.8], 5, undefined, 0, { scale: 0.62 }),
  put('stump_table', 'stump_a', [12.4, 57], 0, { variant: 2 }),
  ...([[-37, 60, 95, 6], [-31, 60.6, 95, 6], [24, 46, 158, 6], [26.4, 51.5, 158, 6]] as const).map(([x, z, h, length], i) => put(`fence${i}`, 'wooden_fence', [x, z], h, { kind: 'rail', length, height: 1.1, seed: i + 2 })),
];

// ───────── log yard

const yard: ObjectDef[] = (() => {
  const h = headingAt(TRAIL_WEST, [YARD.x, YARD.z]), a = (h * Math.PI) / 180, at = (along: number, side: number): XZ => [r2(YARD.x + Math.sin(a) * along + Math.cos(a) * side), r2(YARD.z - Math.cos(a) * along + Math.sin(a) * side)];
  return [
    // two decks leave a lane as wide as the loader
    put('deck1', 'log_deck', at(0, 4.6), h - 90, { length: 7, cols: 9, layers: 7, radius: 0.24, seed: 1 }), put('deck2', 'log_deck', at(0.6, -4.5), h - 90, { length: 6.5, cols: 8, layers: 6, radius: 0.25, seed: 2 }),
    put('deck3', 'log_deck', at(-9.5, 6.4), h - 72, { length: 6, cols: 10, layers: 4, radius: 0.19, seed: 3 }), put('deck4', 'log_deck', at(9.5, -7), h - 100, { length: 6, cols: 7, layers: 6, radius: 0.22, seed: 4 }), put('deck5', 'log_deck', at(10.5, 8.5), h - 60, { length: 4, cols: 11, layers: 8, radius: 0.13, seed: 5 }),
    put('loader', 'wheel_loader', at(-8.5, -9), h + 40, { lift: -20, load: false, color: '#d18a0c', seed: 2 }), put('truck', 'truck', at(3, -14.5), h + 8, { kind: 'flatbed', paint: 'green', seed: 4 }), put('fuel', 'yard_clutter', at(-13, -4), 0, { type: 'barrels', count: 4, radius: 1.2, seed: 3 }),
    ...row(17, (i) => { const q = i * 2.399, d = 15 + ((i * 7) % 11); const p = at(Math.cos(q) * d, Math.sin(q) * d); return besideWay(p[0], p[1]) > 1 ? put(`cut${i}`, 'stump_a', p, i * 77, { variant: 1 + (i % 2) }, -0.04, { scale: 0.8 + (i % 4) * 0.14 }) : null; }).filter((o) => o !== null),
  ];
})();

// ───────── signs and rocks set by hand

const arrow = (id: string, line: readonly XZ[], at: XZ, side: 'left' | 'right', off: number, color = ORANGE): ObjectDef => { const h = headingAt(line, at), a = (h * Math.PI) / 180; return put(id, 'trail_arrow', [r2(at[0] + Math.cos(a) * off), r2(at[1] + Math.sin(a) * off)], h, { side, color }); };
const details: ObjectDef[] = [
  arrow('a1', TRAIL_EAST, [6, -51], 'right', -2.4), arrow('a2', TRAIL_EAST, [80, -59], 'right', -2.6), arrow('a3', TRAIL_EAST, [93, -14], 'right', -2.6), arrow('a4', TRAIL_EAST, [62.6, 33], 'left', 2.6), arrow('a5', TRAIL_EAST, [83, 72], 'right', -2.6), arrow('a6', TRAIL_EAST, [18, 94], 'right', -2.6),
  arrow('a7', TRAIL_WEST, [-104, -40], 'left', 2.6, BLUE), arrow('a8', TRAIL_WEST, [-98, 18], 'left', 2.6, BLUE), arrow('a9', TRAIL_WEST, [-6, -50], 'left', 2.6, BLUE), arrow('a10', TRAIL_SOUTH, [121, 62], 'right', -2.6, YELLOW),
  ...([[15, -76, 2.6, 5, 2], [38, -77, 3.1, 6, 3], [42, -52, 2.2, 5, 4], [17, -50, 2, 4, 1], [29, -46, 2.8, 7, 5], [12, -66, 1.8, 5, 6], [-113, -100, 2.6, 8, 2], [-123, -101, 3.4, 9, 4], [-116, -84, 2.2, 6, 1], [-34, -8, 1.9, 5, 3], [44, -18, 2.4, 6, 5], [-26, 14, 1.4, 5, 2], [38, 21, 1.6, 6, 6]] as const).map(([x, z, size, count, variant], i) => put(`rock${i}`, 'rock_cluster', [x, z], i * 67, { size, count, variant, cap: 'moss' }, -0.15)),
  // an islet with one tree in the western bay
  put('islet', 'rock_cluster', [-14, -9], 40, { size: 3.4, count: 7, variant: 5, cap: 'moss' }, 1.35), put('islet_pine', 'sapling_pine', [-14, -9.4], 0, { variant: 2, height: 4.5 }, 3.2),
];

// ───────── trees close to the trails: tall trunks, no low branches in the way

const LINES = [EAST, WEST, SOUTH, BROOK];
const lanes: ObjectDef[] = (() => {
  const rnd = seeded(41), out: XZ[] = [], objects: ObjectDef[] = [], solid = [...works, ...lakeside, ...yard].filter((o) => o.prefab !== 'trail_gate').map((o): XZ => [o.pos[0], o.pos[2]]);
  for (const line of [EAST, WEST, SOUTH]) for (let i = 4; i < line.length - 2; i += 3) for (const s of [-1, 1]) {
    const a = line[i - 1]!, b = line[i + 1]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, off = 2.9 + rnd() * 2.2, x = line[i]![0] - ((b[1] - a[1]) / l) * off * s + (rnd() - 0.5), z = line[i]![1] + ((b[0] - a[0]) / l) * off * s + (rnd() - 0.5), kind = rnd(), turn = rnd() * 360;
    if (rnd() > 0.72 || Math.min(...LINES.map((q) => closest(q, x, z).d)) < 2.7 || besideBrook(x, z) < 6.5 || lakeEdge(x, z) < 1.2 || Math.hypot(x - CLEARING.x, z - CLEARING.z) < CLEARING.r + 3 || Math.hypot(x - YARD.x, z - YARD.z) < YARD.r + 2 || Math.hypot(x - TOWER.x, z - TOWER.z) < 11 || closest(out, x, z).d < 3.4 || closest(solid, x, z).d < 5 || ROADS.some((q) => closest(curve(q), x, z).d < 4)) continue;
    // over the brook course only what stands on the banks
    out.push([x, z]);
    objects.push(put(`t${objects.length}`, kind < 0.9 ? 'tree_pine' : 'tree_snag', [r2(x), r2(z)], turn, kind < 0.9 ? { variant: Math.floor(kind * 10) % 4 ? 3 : 2, height: 18 } : { variant: 1 + Math.floor(rnd() * 2), height: 13 }, 0, { scale: r2(0.86 + rnd() * 0.32) }));
  }
  return objects;
})();

// ───────── light in the mist

const shafts: ObjectDef[] = (() => {
  const rnd = seeded(77), out: XZ[] = [], objects: ObjectDef[] = [];
  const shaft = (x: number, z: number): void => {
    // The light comes from the north-east and starts between the crowns, over open ground nothing holds it back
    const a = (SUN.azimuth * Math.PI) / 180, u = x + Math.sin(a) * 14, v = z - Math.cos(a) * 14;
    if (lakeEdge(x, z) < 1.3 || lakeEdge(u, v) < 1.3 || Math.hypot(u - CLEARING.x, v - CLEARING.z) < CLEARING.r + 2 || Math.hypot(u - YARD.x, v - YARD.z) < YARD.r || closest(out, x, z).d < 7) return;
    out.push([x, z]);
    const k = rnd();
    objects.push(put(`shaft${objects.length}`, 'sun_shaft', [r2(x), r2(z)], SUN.azimuth, k < 0.4 ? { height: 11, width: 2.6, power: 0.1 } : k < 0.75 ? { height: 13, width: 3.6, power: 0.085 } : { height: 14, width: 5.4, power: 0.065 }, -0.4));
  };
  for (const line of [EAST, WEST, SOUTH]) for (let i = 9; i < line.length - 8; i += 14) if (rnd() < 0.85) shaft(line[i]![0] + (rnd() - 0.5) * 9, line[i]![1] + (rnd() - 0.5) * 9);
  // edge of the clearing and the shore, seen from the start
  for (const [x, z] of [[30, 38], [27, 56], [34, 47], [-33, 49], [-36, 40], [37, 26], [30, -46], [44, -40], [-20, -38], [-44, -26], [52, 30], [22, 70]] as const) shaft(x, z);
  return objects;
})();

// ───────── forest

const PINES = [1, 2, 3, 4].map((variant) => ({ prefab: 'tree_pine', weight: variant === 3 ? 5 : 1.1, params: { variant, height: 18 } }));
const SPRUCES = [1, 2, 3, 4].map((variant) => ({ prefab: 'tree_spruce', weight: variant === 3 ? 2 : 0.9, params: { variant, height: 16 } }));
const OPEN = [{ x: CLEARING.x, z: CLEARING.z, r: CLEARING.r + 1 }, { x: YARD.x, z: YARD.z, r: YARD.r + 4 }, { x: TOWER.x, z: TOWER.z, r: 9.5 }, { x: CABIN[0], z: CABIN[1], r: 8 }, { x: SPRING[0], z: SPRING[1], r: 5 }, { x: LAKE.x + 6, z: 24, r: 11 }, { x: LAKE.x + 4, z: -38, r: 7 }];
const brookside = (pts: readonly XZ[], width: number): ScatterDef['area'] => ({ shape: 'path', points: pts.map((p): [number, number] => [p[0], p[1]]), width });
const scatter: ScatterDef[] = [
  { items: [...PINES, ...SPRUCES, { prefab: 'tree_birch', weight: 1.2, params: { variant: 3, height: 14 } }, { prefab: 'tree_snag', weight: 0.5, params: { variant: 1, height: 13 } }], count: 1420, seed: 5, area: { shape: 'circle', x: 0, z: 0, r: 152 }, exclude: OPEN, cluster: 0.2, scale: [0.74, 1.3], min_distance: 4, sink: 0.05 },
  // the slopes around the valley, only seen from afar
  { items: [...PINES, ...SPRUCES.map((s) => ({ ...s, weight: 1.6 }))], count: 880, seed: 8, exclude: [{ x: 0, z: 0, r: 151 }], scale: [0.95, 1.45], min_distance: 5.4, sink: 0.05 },
  { items: [{ prefab: 'sapling_spruce', params: { variant: 1, height: 2.4 } }, { prefab: 'sapling_spruce', params: { variant: 3, height: 1.6 } }, { prefab: 'sapling_pine', params: { variant: 2, height: 3 } }], count: 210, seed: 12, area: { shape: 'circle', x: 0, z: 0, r: 135 }, exclude: OPEN, cluster: 0.75, scale: [0.6, 1.35], min_distance: 1.2 },
  { items: [{ prefab: 'bush_b', params: { variant: 1 } }, { prefab: 'bush_a', params: { variant: 2 } }], count: 70, seed: 19, area: { shape: 'circle', x: 0, z: 0, r: 120 }, exclude: OPEN.map((o) => ({ ...o, r: o.r - 4 })), cluster: 0.7, scale: [0.6, 1.1] },
  { items: [1, 2, 3, 4].map((variant) => ({ prefab: 'plant_fern', params: { variant } })), count: 90, seed: 23, area: { shape: 'circle', x: 0, z: 0, r: 120 }, exclude: OPEN, cluster: 0.8, scale: [0.8, 1.5], min_distance: 0.7, collide: false },
  // where people pass close by, the edges of the trail are green
  ...([[TRAIL_EAST, 130, 61], [TRAIL_WEST, 100, 62], [TRAIL_SOUTH, 30, 63]] as const).map(([line, count, seed]): ScatterDef => ({ items: [1, 2, 3, 4].map((variant) => ({ prefab: 'plant_fern', params: { variant } })), count, seed, area: brookside(line, 13), exclude: OPEN, cluster: 0.5, scale: [0.8, 1.6], min_distance: 0.8, collide: false })),
  { items: [1, 2, 3, 4, 5, 6].map((variant) => ({ prefab: 'rock_mossy', params: { variant, cap: 'moss' } })), count: 120, seed: 29, area: { shape: 'circle', x: 0, z: 0, r: 128 }, exclude: OPEN, cluster: 0.5, scale: [0.6, 1.5], sink: 0.1, align: 0.5 },
  { items: [1, 2, 3, 4, 5, 6].map((variant) => ({ prefab: 'rock_mossy', params: { variant, cap: 'moss' } })), count: 70, seed: 31, area: brookside(BROOK_IN, 8), height: [-0.35, 1.2], scale: [0.5, 1.3], min_distance: 0.9, sink: 0.12, align: 0.4 },
  { items: [1, 2, 3, 4, 5, 6].map((variant) => ({ prefab: 'rock_mossy', params: { variant, cap: 'moss' } })), count: 90, seed: 37, area: brookside(BROOK_OUT, 8), height: [-0.35, 1.2], scale: [0.5, 1.3], min_distance: 0.9, sink: 0.12, align: 0.4 },
  // green and stones on the banks
  ...([[BROOK_IN, 80, 71], [BROOK_OUT, 80, 72]] as const).map(([line, count, seed]): ScatterDef => ({ items: [1, 2, 3, 4].map((variant) => ({ prefab: 'plant_fern', params: { variant } })), count, seed, area: brookside(line, 17), height: [0.35, 6], exclude: OPEN, cluster: 0.45, scale: [0.8, 1.7], min_distance: 0.7, align: 0.6, collide: false })),
  { items: [{ prefab: 'log_a' }, { prefab: 'log_b' }, { prefab: 'stump_a', params: { variant: 1 } }, { prefab: 'stump_a', params: { variant: 2 } }, { prefab: 'roots_a', params: { variant: 1 } }], count: 90, seed: 43, area: { shape: 'circle', x: 0, z: 0, r: 125 }, exclude: OPEN, scale: [0.8, 1.4], sink: 0.05, align: 0.8 },
];

// ───────── courses

/** Points of a line in the air: along a trail or the brook between two places, `h` metres above ground or water. */
function along(line: readonly XZ[], from: XZ, to: XZ, h: number, step = 9): Vec3[] {
  const a = closest(line, from[0], from[1]).i, b = closest(line, to[0], to[1]).i, n = Math.max(1, Math.round(Math.abs(b - a) / step));
  return row(n + 1, (i) => { const [x, z] = line[Math.round(a + ((b - a) * i) / n)]!; return [r2(x), r2(Math.max(0, ground(x, z)) + h), r2(z)] as Vec3; });
}
const onBridge: Vec3 = [COVERED[0], DECK + 1.4, COVERED[1]];
const single: CourseDef = {
  id: 'single', name: L('Single track', 'Tek patika'), kind: 'race', laps: 3, drone: 'race-5', medals: { bronze: 150, silver: 112.5, gold: 93.1, author: 83.2 },
  gates: [{ object: 'arch', kind: 'finish' }, { object: 'e2' }, { object: 'tower' }, { object: 'e4' }, { object: 'e5' }, { object: 'bridge' }, { object: 'e7' }, { object: 'e8' }, { object: 'e9' }, { object: 'e10' }],
  line: [[4, 3.9, 44], [3.6, 2.4, 22], [3, 1.6, -6], ...along(EAST, [2, -36], [78, 4], 1.5), onBridge, ...along(EAST, [65, 24], [4, 64], 1.5)],
};
/** Middle of the open cab on top of the lookout. */
const CAB: Vec3 = [TOWER.x, r2(ground(TOWER.x, TOWER.z) + TOWER.height + 1.8), TOWER.z];
const watch: CourseDef = {
  id: 'watch', name: L('Fire watch', 'Yangın nöbeti'), kind: 'sprint', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 47, silver: 35, gold: 29.1, author: 26 },
  gates: [{ object: 'arch', kind: 'finish' }, { pos: CAB, rot: [0, 180 - towerHeading, 0], size: [3.8, 1.45] }, { object: 'w3' }, { object: 'w4' }, { pos: [YARD.x, r2(ground(YARD.x, YARD.z) + 1.5), YARD.z], rot: [0, -headingAt(TRAIL_WEST, [YARD.x, YARD.z]), 0], size: [4.4, 2.8], kind: 'checkpoint' }, { object: 'w6' }, { object: 'w7' }, { object: 'w8' }],
  line: [[4, 3.9, 44], [8, 5, 18], [24, 14, -8], [46, 28, -32], [58, 38, -52], [53, 42, -70], [40, 43, -68], CAB, [13, 42.8, -56.5], [0, 37, -54.5], [-13, 25, -60], [-25, 12, -68], ...along(WEST, [-38, -74], [-68, -78.6], 1.6), [FOOTLOG[0], 5.35, FOOTLOG[1]], ...along(WEST, [-94, -53], [-9, 54], 1.6)],
};
const brook: CourseDef = {
  id: 'brook', name: L('Down the brook', 'Dereden aşağı'), kind: 'sprint', laps: 1, drone: 'race-5', medals: { bronze: 55.5, silver: 41.5, gold: 34.3, author: 30.6 },
  gates: [{ object: 'b1' }, { object: 'footbridge' }, { object: 'fallen1' }, { object: 'b4' }, { object: 'fallen2' }, { object: 'bridge', opening: 1 }, { object: 'b7' }, { object: 'b8' }, { object: 'b9' }, { object: 'e9' }, { object: 'e10' }, { object: 'arch', kind: 'finish' }],
  line: [...along(BROOK, [-97, -80], [112, 40], 1.4), [119, 2.6, 52], ...along(SOUTH, [121, 60], [70, 103], 1.5), ...along(EAST, [54, 101], [4, 50], 1.5)],
};

const spot = (en: string, tr: string, at: XZ, y: number, heading: number, pitch = -6) => ({ name: L(en, tr), pos: [at[0], r2(Math.max(0, ground(at[0], at[1])) + y), at[1]] as Vec3, yaw: -heading, pitch });

const map: MapDef = {
  version: 1, id: 'pine-run', name: L('Pine Run', 'Çam Koşusu'), author: 'AIRMODE',
  blurb: L('First light over a valley full of pines. Skim the lake, thread the legs of the fire lookout, shoot through the covered bridge, or stay low and follow the brook under it.', 'Çam dolu bir vadide sabahın ilk ışığı. Gölü sıyır, yangın kulesinin ayakları arasından geç, çatılı köprüye dal; ya da alçakta kal, köprünün altından dereyi izle.'),
  category: 'race', scale: 'normal', difficulty: 3, tags: ['race', 'forest', 'nature', 'gaps', 'mist', 'lake'],
  env: {
    sky: 'misty', sky_rotation: 54, exposure: 0.1, floodlight: { ...SUN, lux: 16500, radius: 900, color: '#ffe0b4', glow: 3.2 }, fog: { density: 0.0043, height_falloff: 0.02, base_y: 2 }, grade: { contrast: 1.08, saturation: 1.06, temperature: 0.05 }, bloom: 1.1,
    wetness: 0.25, wind: { x: 0.9, z: 0.5, turbulence: 0.1, gust: 0.15 }, temperature_c: 9, ambience: ['forest', 'river', 'wind'],
  },
  terrain: {
    size: SIZE, resolution: RES, horizon: 'forest', grass: { density: 0.62, height: 0.3 }, ops: [{ op: 'flat', height: 0 }],
    layers: [
      { texture: 'forrest_ground_01', grass: 0.95, cover: 'forest', albedo: '#57523a' },
      { texture: 'brown_mud_leaves_01', mask: 'noise', noise: 0.6, grass: 0.6, cover: 'forest', albedo: '#494029' },
      { texture: 'leafy_grass', mask: 'paint2', noise: 0.5, grass: 1, cover: 'meadow', tint: '#a1bd8d' },
      { texture: 'wood_chip_path', mask: 'paint3', noise: 0.6, grass: 0, cover: 'none', material: 'dirt' },
      { texture: 'gravel_ground_01', mask: 'paint1', noise: 0.6, grass: 0.12, cover: 'reeds', albedo: '#6d675c' },
      { texture: 'dirt_floor', mask: 'paint0', noise: 0.6, grass: 0, cover: 'none', albedo: '#6a533f' },
    ],
    paint: paint(), sculpt: sculpt(),
  },
  water: { y: 0, kind: 'lake', wave: 0.05, clarity: 1.6, color: '#1e2c26', bounds: { x: 32, z: -10, hx: 160, hz: 90 } },
  objects: [...works, ...lakeside, ...yard, ...details, ...lanes, ...shafts],
  scatter,
  spawns: [
    { pos: [GRID[0], 0.05, GRID[1]], yaw: 0, snap: true },
    { pos: [SPRING[0], 0.1, SPRING[1]], yaw: -165, snap: true },
    { pos: [YARD.x + 9, 0.1, YARD.z + 12], yaw: 60, snap: true },
  ],
  courses: [single, watch, brook],
  spots: [
    spot('Lake shore', 'Göl kıyısı', [12, 27], 2.2, 344), spot('Fire lookout', 'Yangın kulesi', [44, -34], 14, 330, 12), spot('Covered bridge', 'Çatılı köprü', [96, 18], 2, 262, 4), spot('Log yard', 'Tomruk sahası', [-88, 14], 4, 288, -8),
    spot('Footbridge', 'Kütük köprü', [-66, -44], 2.4, 318, 4), spot('Cabin', 'Kulübe', [-8, 52], 2.4, 318, -2), spot('Single track', 'Patika', [90, -44], 2, 168, 0),
  ],
  bounds: { radius: 165, ceiling: 110 },
  probe: { min: [58, 0, -2], max: [86, 9, 26], cell: 1.6 },
  drone: 'race-5',
  thumb: { pos: [8, 1.7, 24], yaw: -36, pitch: 6, fov: 68 },
};
export { ground };
export default map;
