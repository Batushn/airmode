// Pamukkale: a late summer afternoon over the white slope. Basins of warm water in thirty five steps, the lake at its foot, on top the ruins of Hierapolis.
import { L } from '../core/i18n';
import type { CourseDef, MapDef, ObjectDef, PrefabParams, ScatterDef, Vec3 } from '../core/types';
import { BATHS, BOWL, DEG, facing, GATE, ground, LAKE, onSlope, OPS, over, paint, PATHS, POOL, POOL_Y, ROAD, sculpt, SIZE, SOUTH_GATE, street, STREET_LEN, STREET_Y, STREET_YAW, surface, THEATRE, THEATRE_Y, type XZ } from './pamukkale/plan';
import { PIECES as LAND } from './pamukkale/far';
import './pamukkale/prefabs';
import { PIECES } from './pamukkale/travertine';

const row = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
/** Stands on the ground; `y` is an offset. */
const put = (id: string, prefab: string, at: XZ, yaw = 0, params?: PrefabParams, y = 0): ObjectDef => ({ id, prefab, pos: [at[0], y, at[1]], rot: [0, yaw, 0], snap: true, ...(params ? { params } : {}) });
/** Absolute height: whatever belongs to a structure. */
const fix = (id: string, prefab: string, pos: Vec3, yaw = 0, params?: PrefabParams): ObjectDef => ({ id, prefab, pos, rot: [0, yaw, 0], ...(params ? { params } : {}) });
const dice = (seed: number): (() => number) => { let s = seed * 7919 + 17; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s >>> 8) / 16777216; }; };
/** Point over the middle of the street. */
const above = (s: number, y: number): Vec3 => { const [x, z] = street(s); return [x, y, z]; };
const deg = (a: number): number => a * DEG;

const INK = '#14181d', WHITE = '#f2f1ec', ORANGE = '#f26a1b', TEAL = '#0f8f94', YELLOW = '#f2c21a';

// ───────── the slope and the spring

const slope: ObjectDef[] = row(PIECES, (piece) => fix(`t${piece}`, 'pamukkale_travertine', [0, 0, 0], 0, { piece }));
const far: ObjectDef[] = row(LAND, (part) => fix(`far${part}`, 'pamukkale_far', [0, 0, 0], 0, { part }));
const spring: ObjectDef[] = [fix('spring', 'pamukkale_spring', [POOL[0], POOL_Y, POOL[1]]), fix('sunken', 'pamukkale_sunken', [POOL[0], POOL_Y, POOL[1]])];

// ───────── the city

const EAST = facing(-(SOUTH_GATE[1] - GATE[1]) / STREET_LEN, (SOUTH_GATE[0] - GATE[0]) / STREET_LEN);
const city: ObjectDef[] = [
  fix('frontinus', 'pamukkale_frontinus', [GATE[0], STREET_Y - 0.02, GATE[1]], STREET_YAW), fix('south_gate', 'pamukkale_south_gate', [SOUTH_GATE[0], STREET_Y - 0.02, SOUTH_GATE[1]], STREET_YAW, { seed: 4 }),
  ...row(4, (piece) => fix(`paving${piece}`, 'pamukkale_paving', [SOUTH_GATE[0], STREET_Y, SOUTH_GATE[1]], STREET_YAW, { piece })),
  // The eastern row of the street was set up again, of the western one stumps are left
  ...row(7, (i) => { const [x, z] = street(15.5 + i * 22, 8.5); return fix(`pil_e${i}`, 'pamukkale_pillars', [x, STREET_Y - 0.05, z], EAST + 180, { ruin: [0.5, 0.25, 0.1, 0, 0.1, 0.05, 0.2][i]!, seed: i + 1 }); }),
  ...row(7, (i) => { const [x, z] = street(15.5 + i * 22, -8.5); return fix(`pil_w${i}`, 'pamukkale_pillars', [x, STREET_Y - 0.05, z], EAST, { ruin: [0.9, 0.75, 0.6, 0.7, 0.5, 0.55, 0.3][i]!, wall: i % 3 !== 1, seed: i + 11 }); }),
  fix('theatre', 'pamukkale_theatre', [THEATRE[0], THEATRE_Y, THEATRE[1]], 0, { seed: 5 }), fix('baths', 'pamukkale_baths', [BATHS[0], 82.32, BATHS[1]], 35, { seed: 3 }),
];
const CASTLE: XZ = [92, 262];
const wall = (id: string, at: XZ, yaw: number, length: number, height: number, seed: number, more: PrefabParams = {}): ObjectDef => put(id, 'pamukkale_wall', at, yaw, { length, height, seed, ...more }, 0);
/** Outline of a building of which the lower courses are left: x, z, width, depth, turn. */
const house = (id: string, x: number, z: number, w: number, d: number, yaw: number, h: number, seed: number): ObjectDef[] => { const c = Math.cos(deg(yaw)), s = Math.sin(deg(yaw)), at = (u: number, v: number): XZ => [x + u * c + v * s, z - u * s + v * c]; return [wall(`${id}n`, at(0, -d / 2), yaw, w, h, seed, { door: seed % 2 ? 2.2 : 0 }), wall(`${id}s`, at(0, d / 2), yaw, w, h * 0.6, seed + 1, { kind: 'rubble' }), wall(`${id}e`, at(w / 2, 0), yaw + 90, d, h * 0.8, seed + 2), wall(`${id}w`, at(-w / 2, 0), yaw + 90, d, h * 0.5, seed + 3, { kind: seed % 3 ? 'ashlar' : 'rubble' })]; };
const ruins: ObjectDef[] = [
  put('castle', 'pamukkale_castle', CASTLE, 0, { seed: 6 }),
  // Cathedral and pillared church beside the street, temple of Apollo and nymphaeum above the spring
  ...house('cathedral', -8, -122, 24, 15, 34, 5.2, 1), ...house('church', -62, -190, 18, 12, 34, 3.8, 4), ...house('temple', 176, -92, 18, 13, 12, 3, 2), ...house('nymph', 150, -106, 20, 7, 12, 4.6, 6), ...house('gym', 20, -58, 26, 16, 34, 2.4, 3), ...house('west', -128, -112, 18, 14, 34, 3.2, 5), ...house('west2', -176, -168, 16, 13, 34, 2.8, 7), ...house('agora_h', -20, -232, 20, 12, 34, 3, 8),
  ...row(6, (i) => { const u = -7 + i * 2.8; return put(`cat${i}`, 'pamukkale_column', [-8 + u * 0.83, -122 - u * 0.56], 34, { state: i === 4 ? 'stump' : 'whole', height: 5.2, d: 0.62, seed: 1 + (i % 3) }, 0.1); }), ...row(6, (i) => put(`tem${i}`, 'pamukkale_column', [168 + i * 3.2, -86 - i * 0.68], 12, { state: i % 3 === 1 ? 'stump' : 'whole', height: i % 3 === 1 ? 2.6 : 6, d: 0.74, marble: true, seed: 4 + (i % 2) }, 0.1)),
  // Northern agora east of the street: rows of columns, most of them broken
  ...row(26, (i) => { const [x, z] = street(24 + (i % 13) * 9.6, i < 13 ? 34 : 74), q = (i * 7) % 13; return put(`ag${i}`, 'pamukkale_column', [x, z], 34 + i * 40, q < 4 ? { state: 'whole', height: 4.6, d: 0.6, seed: 7 } : q < 9 ? { state: 'stump', height: 1.8, d: 0.62, seed: 8 } : { state: 'lying', height: 4.4, d: 0.6, seed: 9 }, 0.02); }),
  ...([[-98, -136], [-32, -86], [22, -96], [60, -70], [-90, -214], [36, -30], [84, 24], [196, -70], [204, -140], [206, -56], [158, -78], [100, -90], [-190, -262], [-122, -276], [-150, -122], [-200, -118], [-240, -160], [70, 60], [52, -140], [10, -176], [90, -170], [140, -190], [34, -240], [170, 20], [210, 60]] as XZ[]).map((at, i) => put(`blocks${i}`, 'pamukkale_blocks', at, i * 53, { count: i % 3 ? 14 : 24, radius: i % 3 ? 4 : 6.5, seed: 1 + (i % 5) })),
  ...([[-108, -70, 20, 12, 1.8], [-196, -64, 50, 14, 2.4], [-226, -20, 64, 10, 1.6], [116, 30, 80, 12, 2.2], [140, 70, 96, 16, 2.6], [130, 130, 70, 12, 1.8], [190, -20, 100, 14, 2.4], [60, -110, 34, 14, 2], [110, -140, 124, 12, 2.4], [70, -210, 34, 18, 2.6], [-10, -290, 30, 16, 2.2], [90, -290, 110, 14, 2]] as const).map(([x, z, yaw, length, height], i) => wall(`w${i}`, [x, z], yaw, length, height, 2 + (i % 5), { kind: i % 2 ? 'rubble' : 'ashlar', door: i % 4 === 1 ? 2.4 : 0 })),
];

// ───────── the city of the dead: 1200 tombs in reality

const tombs: ObjectDef[] = (() => {
  const out: ObjectDef[] = [], way = PATHS[2]!, rnd = dice(41), taken: [number, number, number][] = [];
  const free = (x: number, z: number, r: number): boolean => { if (taken.some(([a, b, q]) => Math.hypot(a - x, b - z) < q + r) || Math.hypot(x, z) > 432) return false; taken.push([x, z, r]); return true; };
  const place = (i: number, x: number, z: number, yaw: number): void => {
    const q = rnd(), r = q < 0.12 ? 7.2 : q < 0.4 ? 4.6 : 2.7; if (!free(x, z, r)) return;
    if (q < 0.12) out.push(put(`tomb${i}`, 'pamukkale_tumulus', [x, z], yaw, { radius: 4.5 + (i % 3) * 0.5, seed: 1 + (i % 3) })); else if (q < 0.4) out.push(put(`tomb${i}`, 'pamukkale_tomb', [x, z], yaw, { roof: i % 4 !== 1, chest: i % 4 === 1, seed: 1 + (i % 5) }));
    else out.push(put(`tomb${i}`, 'pamukkale_sarcophagus', [x, z], yaw + (rnd() - 0.5) * 24, { base: (['steps', 'tall', 'none', 'steps'] as const)[i % 4]!, open: i % 3 === 0, seed: 1 + (i % 9) }));
  };
  let n = 0; for (let s = 0; s + 1 < way.length; s++) { const a = way[s]!, b = way[s + 1]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len; for (let d = s ? 3 : 25; d < len; d += 6.5) for (const e of [-1, 1]) for (const off of [7.5, 15, 24]) { const o = e * (off + rnd() * 3), k = d + rnd() * 3; place(n++, a[0] + dx * k - dz * o, a[1] + dz * k + dx * o, facing(dz * e, -dx * e) + 180); } }
  for (let i = 0; i < 130; i++) { const a = -2.02 - rnd() * 0.95, r = 260 + rnd() * 160, x = Math.cos(a) * r - 20, z = Math.sin(a) * r + 20; if (Math.hypot(x - GATE[0], z - GATE[1]) > 36 && ground(x, z) > 78 && Math.hypot(x - BOWL[0], z - BOWL[1]) > 270) place(n++, x, z, rnd() * 360); }
  return out;
})();

// ───────── the foot of the slope: lake, park, village

const park: ObjectDef[] = [
  ...([[-196, 196, 30, 'white'], [-122, 204, 200, 'blue'], [-108, 236, 110, 'white'], [-178, 254, 250, 'red'], [-163, 208, 80, 'white']] as const).map(([x, z, yaw, color], i) => fix(`boat${i}`, 'pamukkale_boat', [x, -0.6, z], yaw, { color, seed: 1 + i })),
  ...([[-196, 286, 170], [-172, 289, 178], [-130, 288, 186], [-104, 284, 200], [-84, 268, 230], [-226, 262, 140]] as const).map(([x, z, yaw], i) => put(`bench${i}`, 'bench', [x, z], yaw + 180, { kind: i % 2 ? 'park' : 'painted' })), ...([[-214, 296], [-206, 292], [-92, 298], [-84, 293], [-118, 300]] as XZ[]).map((at, i) => put(`picnic${i}`, 'picnic_table', at, i * 37, { seed: 1 + i, kind: i % 2 ? 'old' : 'new' })),
  ...row(9, (i) => put(`lamp${i}`, 'street_lamp', [-262 + i * 27, 303 + (i < 2 ? 3 : i > 6 ? 6 * (i - 6) : 2)], 0, { style: 'classic', height: 3.8 })),
  // Not two straight rows: the front follows the lakeside street, lanes run back between the houses and the houses turn to them
  ...([[-302, 331, 186, '#efe6d6', 2], [-278, 328, 177, '#e9d6ba', 3], [-254, 336, 184, '#f1ece2', 2], [-225, 331, 172, '#e7c9a4', 3], [-197, 333, 181, '#f3eee4', 2], [-171, 330, 176, '#e4d3c0', 3], [-145, 336, 188, '#f0e2cc', 2], [-113, 333, 170, '#ead8b8', 3], [-88, 342, 160, '#f4efe6', 2],
    [-293, 365, 4, '#eee4d2', 2], [-268, 359, 358, '#e5d2b6', 2], [-250, 381, 92, '#f2ede3', 3], [-230, 368, 270, '#e8cfae', 2], [-249, 402, 86, '#efe8da', 2], [-231, 393, 266, '#e6d5bd', 3], [-205, 363, 6, '#f1e9db', 2], [-179, 371, 354, '#ebdcc4', 2],
    [-161, 389, 92, '#efe6d6', 2], [-142, 380, 268, '#e9d6ba', 3], [-162, 410, 96, '#f1ece2', 2], [-120, 367, 352, '#e7c9a4', 2], [-101, 386, 338, '#f3eee4', 3], [-211, 398, 12, '#e4d3c0', 2], [-282, 393, 178, '#f0e2cc', 2]] as const).map(([x, z, yaw, color, floors], i) => put(`house${i}`, i % 5 === 4 ? 'farmhouse' : 'townhouse', [x, z], yaw, i % 5 === 4 ? { color, seed: 1 + (i % 3) } : { floors, width: 9 + (i % 3), color, roof: 'low', seed: 1 + (i % 4) })),
  ...([[-258, 317.6, 90, 'hatch', 'silver'], [-246, 318, 90, 'sedan', 'white'], [-212, 317, 90, 'suv', 'red'], [-182, 316.4, 90, 'hatch', 'blue'], [-132, 316.2, 88, 'sedan', 'white'], [-118, 317, 84, 'hatch', 'white']] as const).map(([x, z, yaw, body, paint], i) => put(`car${i}`, 'car', [x, z], yaw, { body, paint, seed: 1 + i })), put('bus', 'bus', [-290, 306], 86, { paint: 'white', seed: 2 }, 0.05),
];

// ───────── visitors: barefoot on the white stone, in shoes everywhere else

const people: ObjectDef[] = (() => {
  const rnd = dice(9), out: ObjectDef[] = [], poses = ['stand', 'walk', 'phone', 'stand', 'walk'] as const; let n = 0;
  const group = (x: number, z: number, count: number, r: number): void => { for (let i = 0; i < count; i++) { const a = rnd() * 6.28, q = r * Math.sqrt(rnd()) + 0.4, px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q; out.push(fix(`v${n}`, 'pamukkale_visitor', [px, surface(px, pz), pz], rnd() * 360, { look: (n * 5) % 16, pose: poses[n % 5]! })); n++; } };
  for (const [p, d, c, r] of [[122, 30, 3, 3], [113, 14, 5, 3.5], [101, 27, 4, 2.6], [86, 10, 5, 3.4], [76, 24, 3, 2.4], [62, 20, 4, 3], [55, 5, 3, 3], [47, -4, 6, 4], [36, 4, 4, 3], [26, -3, 5, 3.5], [14, 6, 3, 2.5], [4, -3, 4, 3], [62, 30, 2, 1.5], [88, 26, 2, 1.5]] as const) group(...onSlope(deg(p), d), c, r);
  for (const [x, z, c, r] of [[...street(34), 4, 2.5], [...street(76), 3, 1.6], [...street(118, 2), 4, 2], [...street(152, -3), 3, 1.6], [104, -44, 5, 2], [128, -22, 3, 1.6], [208, -92, 3, 1.6], [-170, 284, 3, 1.4], [-120, 292, 4, 2], [-60, -76, 2, 1.2]] as [number, number, number, number][]) group(x, z, c, r);
  return out;
})();

// ───────── the pilots

const RIM_START = 121, START = onSlope(deg(RIM_START), -21), START_DIR: XZ = [Math.sin(deg(RIM_START)), Math.cos(deg(RIM_START))], START_YAW = facing(...START_DIR);
const back = (d: number, side = 0): XZ => [START[0] - START_DIR[0] * d - START_DIR[1] * side, START[1] - START_DIR[1] * d + START_DIR[0] * side];
const RIDGE: XZ = [330, -96];
const pilots: ObjectDef[] = [
  put('g_start', 'finish_arch', START, START_YAW, { width: 7, height: 3.8, color: INK, accent: ORANGE }), put('podium', 'start_podium', back(12), START_YAW, { count: 6, tilt: 30 }),
  put('tent', 'pilot_tent', back(9, -13), START_YAW + 60, { width: 4, depth: 3, color: ORANGE, accent: WHITE, sponsor: 'airmode', walls: 'back' }), put('tent2', 'pilot_tent', back(15, -13.5), START_YAW + 60, { width: 4, depth: 3, color: TEAL, accent: WHITE, sponsor: 'kestrix', walls: 'back' }), put('race_gear', 'gear_table', back(8, -9), START_YAW + 30, { seed: 6 }), put('sock', 'wind_sock', back(20, -10), 0, { height: 5, size: 1.4 }),
  put('g_rim', 'gate_champ', onSlope(deg(66), -19), facing(Math.sin(deg(66)), Math.cos(deg(66))), { color: TEAL, accent: WHITE, sponsor: 'nordprop', number: 2 }),
  put('g_lake', 'gate_champ', [-84, 252], facing(-26, 27), { color: YELLOW, accent: INK, sponsor: 'kestrix', number: 3 }), put('g_shore', 'gate_champ', [-150, 283], facing(-1, 0), { color: ORANGE, accent: WHITE, sponsor: 'signal9', number: 4 }),
  put('flag0', 'flag_feather', [-222, 270], 90, { height: 4, color: ORANGE, accent: INK, sponsor: 'airmode' }), put('flag1', 'flag_feather', onSlope(deg(136), -13), 40, { height: 4, color: YELLOW, accent: INK, sponsor: 'kestrix' }),
];
// ───────── trees

const crown = (at: XZ, i: number, height = 13): ObjectDef => put(`cyp${i}`, 'tree_cypress', at, i * 71, { variant: 1 + (i % 3), height }, -0.15);
const planted: ObjectDef[] = [
  ...row(17, (i) => crown(street(12 + i * 9.4, 19 + (i % 3)), i, 11 + (i % 3))), ...row(7, (i) => crown(street(30 + i * 20, -20 - (i % 2) * 3), 20 + i, 12)),
  ...([[110, -72], [148, -70], [104, -22], [152, -26], [92, -50], [160, -48], [38, 26], [78, -18], [30, -12], [86, 20], [218, -150], [214, -46]] as XZ[]).map((at, i) => crown(at, 30 + i, 13)),
  // Palms and oleanders around the spring
  ...([[104, -52], [116, -74], [146, -66], [153, -42], [140, -22], [112, -24]] as XZ[]).map((at, i) => put(`palm${i}`, 'tree_palm', at, i * 60, { variant: 1 + (i % 3), height: 8 + (i % 3) }, -0.1)),
  ...row(30, (i) => { const a = (i / 30) * 6.28 + 0.1 * ((i * 7) % 5), r = 22.6 + ((i * 5) % 7) * 0.55; return put(`ole${i}`, 'bush_flower', [POOL[0] + Math.cos(a) * r, POOL[1] + Math.sin(a) * r], i * 83, { variant: 1 + (i % 2), height: 2 + ((i * 3) % 4) * 0.2 }, -0.05); }),
  // Willows, plane trees and poplars at the lake
  ...([[-222, 236], [-218, 208], [-82, 210], [-196, 276], [-104, 270], [-152, 231]] as XZ[]).map((at, i) => put(`wil${i}`, 'tree_willow', at, i * 47, { variant: 1 + (i % 3), height: i === 5 ? 6 : 9 }, -0.1)),
  ...row(15, (i) => { const a = deg(-12 + i * 11.4), q = 70 + ((i * 7) % 5) * 1.1; return put(`foot${i}`, (['tree_willow', 'bush_b', 'tree_linden', 'bush_flower', 'tree_poplar'] as const)[i % 5]!, [BOWL[0] + Math.cos(a) * q, BOWL[1] - Math.sin(a) * q], i * 57, { variant: 1 + (i % 2), height: [7, 2.2, 7, 2, 12][i % 5]! }, -0.1); }),
  ...([[-240, 288], [-222, 296], [-180, 300], [-156, 298], [-72, 288], [-60, 302], [-250, 270], [-64, 262], [-52, 280]] as XZ[]).map((at, i) => put(`lin${i}`, 'tree_linden', at, i * 77, { variant: 1 + (i % 3), height: 9 + (i % 3) }, -0.1)),
];
const clear = [
  { x: BOWL[0], z: BOWL[1], r: 256 }, ...row(12, (i) => { const [x, z] = street(-10 + i * 17); return { x, z, r: 23 }; }), { x: GATE[0], z: GATE[1], r: 26 }, ...row(8, (i) => ({ x: -168 - i * 11, z: -285 - i * 16, r: 8 })),
  { x: POOL[0], z: POOL[1], r: 32 }, { x: BATHS[0], z: BATHS[1], r: 27 }, { x: THEATRE[0] + 4, z: THEATRE[1], r: 60 }, { x: 215, z: -100, r: 24 }, { x: CASTLE[0], z: CASTLE[1], r: 18 }, { x: 178, z: -94, r: 14 }, { x: 150, z: -106, r: 13 }, { x: -8, z: -122, r: 16 }, { x: 24, z: -58, r: 17 }, { x: RIDGE[0], z: RIDGE[1], r: 12 }, { x: 96, z: -40, r: 10 },
];
const trees = (prefab: string, n: number, height: number, weight = 1): ScatterDef['items'] => row(n, (i) => ({ prefab, weight, params: { variant: i + 1, height } }));
const boulders = (size: number, n = 3): ScatterDef['items'] => row(n, (i) => ({ prefab: 'rock_cluster', params: { variant: i + 1, kind: 'limestone', size: size * (0.7 + 0.35 * i), count: 3 + i * 2 } }));
const rect = (x: number, z: number, hx: number, hz: number, rot = 0): ScatterDef['area'] => ({ shape: 'rect', x, z, hx, hz, rot });
const scatter: ScatterDef[] = [
  { items: [...trees('pamukkale_pine', 3, 11), ...trees('tree_cypress', 3, 13, 0.7)], count: 170, seed: 3, area: rect(120, -20, 130, 230), slope_max: 30, height: [70, 150], min_distance: 6, scale: [0.7, 1.2], cluster: 0.75, sink: 0.2, exclude: clear },
  { items: trees('pamukkale_pine', 3, 10), count: 480, seed: 4, area: rect(300, -60, 110, 340), slope_max: 36, height: [84, 220], min_distance: 5, scale: [0.6, 1.2], cluster: 0.9, sink: 0.2, exclude: clear },
  { items: [...trees('tree_olive', 3, 5), ...trees('pamukkale_pine', 2, 9, 0.5), ...trees('tree_cypress', 3, 12, 0.35)], count: 150, seed: 5, area: rect(-160, -260, 250, 150), slope_max: 30, height: [70, 120], min_distance: 7, scale: [0.6, 1.1], cluster: 0.6, sink: 0.12, exclude: [...clear, { x: -210, z: -340, r: 34 }, { x: -172, z: -290, r: 24 }] },
  // Bushes, thistles, single stones
  { items: [...trees('bush_dry', 3, 0.8), ...trees('bush_a', 3, 1.5, 0.7), ...trees('pamukkale_maquis', 2, 1.9, 0.5)], count: 760, seed: 11, area: { shape: 'circle', x: 0, z: 0, r: 420 }, slope_max: 44, height: [64, 220], min_distance: 2.6, scale: [0.5, 1.4], cluster: 0.8, sink: 0.05, exclude: clear },
  { items: boulders(1), count: 210, seed: 14, area: { shape: 'circle', x: 40, z: -40, r: 400 }, height: [70, 220], slope_max: 48, min_distance: 5, scale: [0.5, 1.7], cluster: 0.7, align: 0.5, sink: 0.35, exclude: clear },
  // The bare slope of the fault beside the white one
  { items: [...trees('bush_dry', 3, 0.9), ...trees('pamukkale_maquis', 3, 2.2, 1), ...trees('bush_a', 3, 1.8), ...trees('pamukkale_pine', 3, 8, 0.5), ...trees('tree_olive', 2, 4.5, 0.5)], count: 420, seed: 21, area: rect(60, 360, 110, 90, 25), slope_max: 46, height: [3, 84], min_distance: 3.4, scale: [0.6, 1.3], cluster: 0.6, sink: 0.1, exclude: [{ x: -20, z: 360, r: 9 }, { x: 20, z: 390, r: 10 }, { x: CASTLE[0], z: CASTLE[1], r: 18 }, { x: -45, z: 292, r: 26 }] },
  { items: [...trees('bush_dry', 3, 0.9), ...trees('pamukkale_maquis', 3, 2.2, 1), ...trees('bush_a', 3, 1.8), ...trees('pamukkale_pine', 3, 8, 0.5), ...trees('tree_olive', 2, 4.5, 0.5)], count: 340, seed: 22, area: rect(-390, 130, 70, 100, -20), slope_max: 46, height: [3, 84], min_distance: 3.4, scale: [0.6, 1.3], cluster: 0.6, sink: 0.1 },
  // Gardens of the village
  { items: [...trees('tree_olive', 3, 5), ...trees('tree_linden', 2, 7, 0.7), ...trees('tree_poplar', 2, 13, 0.5), ...trees('bush_flower', 2, 1.8, 0.7)], count: 120, seed: 23, area: rect(-200, 368, 150, 46), height: [0.6, 20], slope_max: 24, min_distance: 6, scale: [0.6, 1.1], cluster: 0.4, sink: 0.1, exclude: [...park.filter((o) => o.prefab.endsWith('house')).map((o) => ({ x: o.pos[0], z: o.pos[2], r: 9 })), ...row(24, (i) => { const t = (i / 23) * (ROAD.length - 1), k = Math.min(ROAD.length - 2, Math.floor(t)), f = t - k, a = ROAD[k]!, b = ROAD[k + 1]!; return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, r: 8 }; })] },
  { items: [...trees('tree_olive', 3, 5), ...trees('bush_a', 3, 1.8), ...trees('bush_flower', 2, 1.6, 0.4)], count: 60, seed: 24, area: rect(-290, 250, 46, 56), height: [0.6, 14], slope_max: 30, min_distance: 5, scale: [0.6, 1.1], cluster: 0.5, sink: 0.1, exclude: [{ x: -290, z: 306, r: 9 }, { x: -250, z: 311, r: 9 }, { x: -222, z: 270, r: 12 }] },
];

// ───────── courses

type Kind = 'checkpoint' | 'gate' | 'dive' | 'finish';
const point = (pos: Vec3, dx: number, dz: number, w: number, h: number, kind: Kind = 'checkpoint') => ({ pos, rot: [0, facing(dx, dz), 0] as Vec3, size: [w, h] as [number, number], kind });
/** Checkpoint on the white slope: `up` metres above the stone, flown towards (da, dd): along the slope clockwise, downhill. */
const step = (a: number, d: number, up: number, da: number, dd: number, w: number, h: number, kind: Kind = 'checkpoint') => { const p = deg(a), [x, z] = onSlope(p, d); return point(over(x, z, up), Math.sin(p) * da - Math.cos(p) * dd, Math.cos(p) * da + Math.sin(p) * dd, w, h, kind); };
const lap: CourseDef = {
  id: 'traverten', name: L('White terraces lap', 'Beyaz teraslar'), kind: 'race', laps: 3, drone: 'race-5', medals: { bronze: 196, silver: 147, gold: 122, author: 108.9 },
  gates: [
    { object: 'g_start' }, { object: 'g_rim' }, step(40, -4, 3.4, 1, 0.25, 12, 7), step(17, 36, 4, 0.45, 1, 14, 8), step(6, 104, 4, 0.1, 1, 14, 8), { object: 'g_lake' }, { object: 'g_shore' }, { object: 'flag0', kind: 'flag' }, step(112, 132, 8, -0.05, -1, 18, 12), step(119, 78, 12.5, -0.2, -1, 18, 14), step(125, 20, 10, -0.3, -1, 18, 12), { object: 'flag1', kind: 'flag' },
  ],
};
const sprint: CourseDef = {
  id: 'hierapolis', name: L('Through Hierapolis', 'Hierapolis geçidi'), kind: 'sprint', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 48, silver: 36, gold: 29.7, author: 26.5 },
  gates: [
    point([-186, ground(-186, -312) + 3, -312], 32, 58, 9, 6), { object: 'frontinus', opening: 2, both: true }, point(above(110, STREET_Y + 2.4), SOUTH_GATE[0] - GATE[0], SOUTH_GATE[1] - GATE[1], 9, 5), point(above(38, STREET_Y + 2.4), SOUTH_GATE[0] - GATE[0], SOUTH_GATE[1] - GATE[1], 8, 4.4), { object: 'south_gate', both: true }, point([28, 86.2, -40], 32, 34, 14, 8),
    { object: 'baths', opening: 2, both: true }, point([102, 88.5, 26], 34, -20, 16, 9), point([POOL[0] + 6, POOL_Y + 3.4, POOL[1] - 4], 14, -16, 14, 8), point([180, 94, -98], 40, -2, 14, 8), point([207, 96, -100], 40, 0, 9, 5), { object: 'theatre', opening: 0, both: true }, point([286, 110, -100], 30, 0, 18, 10, 'finish'),
  ],
};
const dive: CourseDef = {
  id: 'dalis', name: L('Theatre to lake dive', 'Tiyatrodan göle'), kind: 'freestyle_line', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 55.5, silver: 41.5, gold: 34.4, author: 30.7 },
  gates: [
    point([302, 117, -100], -1, 0, 16, 9), { object: 'theatre', opening: 0, both: true }, point([184, 92, -88], -40, 20, 16, 9), point([POOL[0], POOL_Y + 3, POOL[1]], -30, 36, 14, 8), step(24, -8, 4, 0, 1, 16, 9), step(22, 22, 5, 0, 1, 16, 10), step(24, 66, 6, 0, 1, 16, 11), step(28, 126, 4.6, 0, 1, 16, 9), point([-128, 2.4, 210], -40, 10, 16, 5), point([-196, 3.4, 236], -20, 30, 14, 7), point([-172, 4, 283], 40, 0, 16, 9, 'finish'),
  ],
};

const MAIN = 69, HOME = onSlope(deg(MAIN), -3), HOME_YAW = facing(2, 31);
const map: MapDef = {
  version: 1, id: 'pamukkale', name: L('Pamukkale', 'Pamukkale'), author: 'Airmode',
  blurb: L('Surf down thirty five steps of white stone and warm water, then climb back up to Roman Hierapolis: through the three arches of Frontinus, along the pillars, out of the stage door of the theatre. The springs bring some 250 litres of warm water every second, and the white stone they leave behind is still growing.', 'Bembeyaz teraslardan basamak basamak süzül, göle in, sonra Hierapolis\'e geri tırman: Frontinus Kapısı\'nın kemerlerinden geç, sütunları sıyır, tiyatronun sahne kapısından çık. Kaynaklardan saniyede yaklaşık 250 litre sıcak su gelir; bıraktığı beyaz taş hâlâ büyüyor.'),
  category: 'cinematic', scale: 'large', difficulty: 3, tags: ['turkiye', 'ruins', 'water', 'surf', 'dive', 'gaps', 'race'], drone: 'vanta-5-freestyle',
  env: {
    // Afternoon sun from the south-west: it rakes along the steps and draws the shadow of every rim
    sky: 'autumn', sky_rotation: -92, exposure: 0.2, fog: { density: 0.0012, height_falloff: 0.006, base_y: 0 }, grade: { contrast: 1.06, saturation: 1.02, temperature: -0.1 }, bloom: 0.3, wind: { x: 1.4, z: -0.8, turbulence: 0.25, gust: 0.25 }, temperature_c: 33, ambience: ['meadow', 'wind', 'river'],
  },
  terrain: {
    size: SIZE, resolution: 1025, horizon: 'plains', ops: OPS, sculpt: sculpt(), paint: paint(), grass: { density: 0.55, height: 0.2, dry: 0.8 },
    layers: [
      { texture: 'withered_grass', albedo: '#988756', grass: 0.8, cover: 'dry' },
      { texture: 'leafy_grass', mask: 'paint1', noise: 0.5, albedo: '#5f7a36', grass: 0.7, cover: 'meadow' },
      { texture: 'dry_ground_rocks', slope: [17, 27, 90, 91], noise: 0.7, albedo: '#94825f', material: 'dirt', grass: 0.25, cover: 'dry' },
      { texture: 'gravel_floor', mask: 'path', noise: 0.6, albedo: '#c2ae8b', material: 'dirt' },
      { texture: 'white_plaster_02', mask: 'paint0', noise: 0.6, scale: 3, albedo: '#cfc8b8', material: 'rock' },
      { texture: 'rock_face_03', slope: [42, 52, 90, 91], noise: 0.5, scale: 5, albedo: '#b5ab98', material: 'rock' },
    ],
  },
  water: { y: -0.6, kind: 'lake', wave: 0.04, clarity: 0.55, color: '#3c7f7c', bounds: { x: LAKE.x, z: LAKE.z, hx: 78, hz: 66 } },
  objects: [...slope, ...far, ...spring, ...city, ...ruins, ...tombs, ...park, ...people, ...pilots, ...planted],
  scatter,
  spawns: [
    { pos: [HOME[0], surface(...HOME) + 0.2, HOME[1]], yaw: HOME_YAW },
    { pos: [back(12)[0], 0.6, back(12)[1]], yaw: START_YAW, snap: true },
    { pos: [-203, 0.2, -338], yaw: facing(17, 26), snap: true },
    { pos: [RIDGE[0], 0.2, RIDGE[1]], yaw: 90, snap: true },
  ],
  courses: [lap, sprint, dive],
  spots: [
    { name: L('White terraces', 'Beyaz teraslar'), pos: [HOME[0], 87, HOME[1]], yaw: HOME_YAW, pitch: -10 },
    { name: L('Lake at the foot', 'Eteğindeki göl'), pos: [-186, 7, 292], yaw: facing(40, -60), pitch: 14 },
    { name: L('Gate of Frontinus', 'Frontinus Kapısı'), pos: [-166, 90, -278], yaw: facing(16, 28), pitch: 0 },
    { name: L('Street of the pillars', 'Sütunlu cadde'), pos: above(20, 89), yaw: STREET_YAW, pitch: -4 },
    { name: L('City of the dead, 1200 tombs', '1200 mezarlı nekropol'), pos: [-216, ground(-216, -340) + 7, -340], yaw: facing(44, 60), pitch: -8 },
    { name: L('Theatre', 'Tiyatro'), pos: [294, 119, -112], yaw: facing(-50, 10), pitch: -20 },
    { name: L('Antique pool', 'Antik havuz'), pos: [106, 90, -24], yaw: facing(22, -24), pitch: -14 },
  ],
  bounds: { radius: 412, ceiling: 230 },
  probe: { min: [-170, 72, -80], max: [60, 90, 60], cell: 12 },
  thumb: { pos: [HOME[0], 88, HOME[1]], yaw: HOME_YAW, pitch: -10, fov: 64 },
};
export default map;
