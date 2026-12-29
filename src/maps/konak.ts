// Konak Square, İzmir: the clock tower of 1901 between the gulf and the bazaar, an hour before sunset. Measurements, sources and what was changed for flying
// are in konak/plan.ts. +X points inland, -X out to sea, -Z up the coast.
import { L } from '../core/i18n';
import type { GateDef, MapDef, ObjectDef, PrefabParams, ScatterDef, Vec3 } from '../core/types';
import { ALLEY, BACK, BED_PALMS, BEDS, BRIDGE, LANE, MANSION, MOSQUE, paint, PARTERRE, PIER, PITS, QUAY, ROAD_X, SIZE, SQUARE, TRAM_X, WATER_Y, YARDS } from './konak/plan';
import { farParts } from './konak/far';
import { SIT, STAND } from './konak/people';
import './konak/prefabs';

const T = SQUARE.top, N = 0, W = 90, S = 180, E = -90;
const put = (id: string, prefab: string, x: number, z: number, yaw = 0, params?: PrefabParams, y: number = T, more?: Partial<ObjectDef>): ObjectDef => ({ id, prefab, pos: [x, y, z], rot: [0, yaw, 0], ...(params ? { params } : {}), ...more });
const row = (n: number, f: (i: number) => ObjectDef): ObjectDef[] => Array.from({ length: n }, (_, i) => f(i));
/** Repeatable spread for a series of things, -1..1. */
const jit = (i: number, s: number): number => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };

// ───────── the square

const palm = (id: string, x: number, z: number, i: number, height: number, y = 0): ObjectDef => put(id, 'tree_palm', x, z, i * 73, { variant: (i % 4) + 1, height }, y);
const heart: ObjectDef[] = [
  put('square', 'kk_square', 0, 0, 0, undefined, 0), put('tower', 'kk_tower', 0, 0), put('mosque', 'kk_mosque', MOSQUE.x, MOSQUE.z), put('mansion', 'kk_mansion', MANSION.x, MANSION.z, E), put('wing', 'kk_wing', 116, 7, 0, { width: 56, depth: 12 }), put('wing2', 'kk_wing', 100, -20, 0, { width: 24, depth: 11 }),
  put('jets', 'kk_jets', -44.6, 0, 0, undefined, 0.2),
  put('flag0', 'kk_flag', 67.5, -9, 0, { height: 13, size: 2.2, turn: 6 }), put('flag1', 'kk_flag', 67.5, 19, 0, { height: 13, size: 2.2, turn: -8 }),
  // Palms: one tall and one young on every lawn, placed so that mosque and mansion show beside the tower from the sea side, a few in rings of stone, two rows between square and road
  ...([[14.5, 4.2], [13.4, 4.6], [11, 4], [12.2, 4.4]] as const).flatMap(([h0, h1], i) => [palm(`bed_a${i}`, ...BED_PALMS[i * 2]!, i, h0), palm(`bed_b${i}`, ...BED_PALMS[i * 2 + 1]!, i + 1, h1)]),
  ...PITS.map(([x, z], i) => palm(`pit${i}`, x, z, i + 5, 8 + ((i * 5) % 4) * 1.3)),
  // Low clumps in the lawns: where each quarter ends at a path and one in the middle against the inner kerb, never against a trunk
  ...[0, 1, 2, 3].flatMap((q) => ([[13.7, 17], [13.7, 73], [10.7, 45]] as const).flatMap(([r, deg], c) => row(4, (k): ObjectDef => { const i = q * 12 + c * 4 + k, t = ((q * 90 + deg + jit(i, 31) * 3) * Math.PI) / 180, u = (k * 2.4 + q), d = k ? 0.35 + 0.4 * Math.abs(jit(i, 32)) : 0;
    return put(`clump${i}`, k % 3 === 1 ? 'bush_a' : 'bush_flower', Math.cos(t) * r + Math.cos(u) * d, Math.sin(t) * r + Math.sin(u) * d, i * 47, { variant: 1 + (i % 2), height: 0.6 + 0.25 * Math.abs(jit(i, 33)) }, 0); }))).filter((o) => BED_PALMS.every(([x, z]) => Math.hypot(o.pos[0] - x, o.pos[2] - z) > 0.9)),
  ...row(22, (i) => { const k = Math.floor(i / 2); return palm(`alley${i}`, (i % 2 ? ALLEY.x1 : ALLEY.x0) + jit(i, 3) * 0.3, -47.5 + k * ALLEY.step, i, 9.5 + 2 * jit(i, 4)); }),
  ...([[-27, 15, W], [-27, -13, W], [-20.6, -19.3, -45 + S], [19.7, -20.3, -135 + S], [20, 19.6, -45], [-20.6, 19.8, 45], [34, -28, N], [44.4, 40, S], [-30, 30, W], [-30, -30, W], [10, 48.6, S], [-4, 48.6, S], [12, -46.4, N], [-2, -46.4, N], [52, -10, E], [52, 20, E]] as const).map(([x, z, yaw], i) => put(`bench${i}`, 'kk_bench', x, z, yaw + S, { kind: 'park' })),
  ...([[-28, 20], [-28, -20], [22, 26], [22, -26], [-6, 38], [-6, -46], [40, 24], [40, -44], [-38, 0], [66, 6], [50, -4], [32, 52], [-38, 50], [-38, -50], [70, 40]] as const).map(([x, z], i) => put(`lamp${i}`, 'kk_lamp', x, z, i * 40)),
  ...([[-29.4, 17], [21, -22.4], [53, 23.4], [-4, -47]] as const).map(([x, z], i) => put(`bin${i}`, 'bin', x, z, i * 90, { kind: 'street' })),
  put('gevrek0', 'kk_cart', -20.6, 10, 28), put('gevrek1', 'kk_cart', 58, 36.4, 100), put('chestnut', 'kk_cart', 28.6, 13, 160, { tea: true }), put('balloons', 'kk_balloons', 11, 24.6, 30),
  // Groups by use. North edge, by the path from the mosque: a kiosk with a bin and seats. North-west corner: bicycles. South edge, clear of the start
  // straight: a shaded shelter beside the paper kiosk. West of the tower, among the pigeons: the seed seller. All of it lies 9 m or more off every course line.
  put('kiosk0', 'kk_kiosk', 30, -50.4, 0, { word: 'BÜFE', color: '#2e6b57' }), put('kbin0', 'bin', 27.2, -49.2, 0, { kind: 'street' }), put('kbench0', 'kk_bench', 35.6, -47.8, S, { kind: 'park' }), put('kbench1', 'kk_bench', 24.2, -47.8, S, { kind: 'park' }),
  put('bikes0', 'kk_bikes', -24, -51.6, 0, { count: 8 }), put('kbin1', 'bin', -29.4, -51, 0, { kind: 'street' }),
  put('shelter', 'kk_canopy', -25, 52.6, 0, { length: 7.2 }), put('kiosk1', 'kk_kiosk', -35.6, 53.2, S, { word: 'GAZETE', color: '#7a2a24' }), put('kbin2', 'bin', -20.2, 51.4, 0, { kind: 'street' }),
  put('feed', 'kk_feed', -16, -9, 30), put('feeder', 'kk_person', -16.5, -9.7, 30 + S, { look: 9, pose: 'stand' }), put('kbin3', 'bin', -13.6, -11, 0, { kind: 'street' }),
  put('birds0', 'kk_pigeons', -19, -3.6, 0, { count: 70, radius: 6, seed: 1 }), put('birds1', 'kk_pigeons', 24, 3, 0, { count: 36, radius: 4.4, seed: 2 }), put('birds2', 'kk_pigeons', 38, -18.6, 0, { count: 26, radius: 3, seed: 3 }), put('flock', 'kk_flock', 4, -4, 0, { count: 22, radius: 26, height: 15, speed: 9, seed: 4 }),
];

/** Pairs talk, single ones walk or look at their phone. */
const alone = ([x, z]: readonly number[]): boolean => STAND.filter((q) => Math.hypot(q[0] - x!, q[1] - z!) < 1.8).length === 1;
/** Tea tables under the plane tree. The guests sit on the stools with these numbers, a quarter turn apart. */
const TEA = [[164.6, 41.4, 10], [173.8, 42.4, 60], [166.2, 50.2, 100], [172.8, 50.4, 20], [162.6, 47.4, 40]] as const, GUESTS = [[0, 0], [0, 2], [1, 1], [2, 0], [2, 1], [3, 3]] as const;
const people: ObjectDef[] = [
  ...STAND.map((q, i) => put(`person${i}`, 'kk_person', q[0], q[1], q[2], { look: (i * 7) % 16, pose: Math.abs(q[2]) === 90 && q[0] > 75 ? 'walk' : !alone(q) ? 'stand' : i % 5 < 3 ? 'walk' : 'phone' }, T + (q[0] < -86 && q[0] > -97 ? 0.26 : 0))),
  ...SIT.map(([x, z, a], i) => put(`sitting${i}`, 'kk_person', x, z, a, { look: (i * 3 + 2) % 16, pose: 'sit' }, T + 0.02)),
  ...GUESTS.map(([t, s], i) => { const [x, z, yaw] = TEA[t], a = yaw + s * 90, r = (a * Math.PI) / 180; return put(`guest${i}`, 'kk_person', x + Math.sin(r) * 0.78, z + Math.cos(r) * 0.78, a, { look: (i * 5 + 3) % 16, pose: 'sit' }, T - 0.02); }),
];

// ───────── road, tram and shore

const shorePalm = (i: number): ObjectDef => palm(`shore${i}`, -100.8 + jit(i, 5) * 0.3, -232 + i * 9.9, i + 2, 8 + 2 * jit(i, 6));
const lane = (i: number): number => ROAD_X + [-5.2, -1.8, 1.8, 5.2][i]!;
const shore: ObjectDef[] = [
  ...row(8, (i) => put(`road${i}`, 'road', ROAD_X, 240 - i * 60, N, { length: 60, lanes: 4, seed: i + 2, crossing: i === 3 || i === 4 ? 'middle' : 'none', sidewalk_width: 1.6 }, 0)),
  put('tramline', 'kk_tramline', TRAM_X, 0, 0, undefined, 0), put('tram0', 'kk_tram', TRAM_X - 1.7, 0, 0, { phase: 0.14 }, 0), put('tram1', 'kk_tram', TRAM_X + 1.7, 0, 0, { phase: 0.72 }, 0),
  put('bridge', 'kk_bridge', BRIDGE.x, BRIDGE.z, 0, undefined, 0),
  ...([['bus', 3, 96, 'white'], ['bus', 3, 84, 'white'], ['car', 2, 20, 'silver'], ['car', 3, -8, 'sand'], ['van', 2, -166, 'white'], ['car', 2, -112, 'graphite'], ['car', 3, -150, 'red'], ['car', 0, 52, 'white'], ['car', 1, 12, 'sand'], ['car', 0, -14, 'blue'], ['bus', 0, -124, 'red'], ['car', 1, -146, 'silver'], ['van', 1, 130, 'graphite'], ['car', 2, 150, 'white'], ['car', 0, 176, 'black'], ['car', 1, -190, 'white']] as const)
    .map(([prefab, l, z, color], i) => put(`traffic${i}`, prefab === 'bus' ? prefab : `kk_${prefab}`, lane(l), z, l > 1 ? N : S, { ...(prefab === 'car' ? { body: ['sedan', 'hatch', 'suv'][i % 3]! } : {}), paint: color, seed: i + 3 }, 0.04)),
  put('stop', 'bus_stop', -66.4, 76, E, { seed: 3 }, 0.14),
  ...row(9, (i) => put(`rlamp${i}`, 'street_lamp', -66.7, 200 - i * 50 + 10, E, { height: 9 }, 0.1)),
  ...row(48, shorePalm).filter((o) => Math.abs(o.pos[2] - BRIDGE.z) > 6 && Math.abs(o.pos[2] - PIER.z) > 12),
  ...row(18, (i) => put(`qbench${i}`, 'kk_bench', -104.6, -200 + i * 21, W + S, { kind: 'park' })).filter((o) => Math.abs(o.pos[2] - PIER.z) > 12),
  ...row(11, (i) => put(`qlamp${i}`, 'kk_lamp', -98.9, -210 + i * 39, 0)),
  put('gevrek2', 'kk_cart', -102.6, 44, 95), put('birds3', 'kk_pigeons', -107, 14, 0, { count: 24, radius: 3.4, seed: 5 }),
  put('pier', 'kk_pier', QUAY, PIER.z, 0, undefined, 0), put('ferry0', 'kk_ferry', -156, PIER.z + 14.2, S, undefined, WATER_Y), put('ferry1', 'kk_ferry', -314, -40, 0, { sail: 260 }, WATER_Y),
  put('boat0', 'kk_fishing', QUAY - 3.4, -24, 0, { length: 8, color: 'blue', seed: 2 }, WATER_Y), put('boat1', 'kk_fishing', QUAY - 3.4, -39, 180, { length: 9, color: 'white', seed: 5 }, WATER_Y), put('sail0', 'kk_sailing', -196, -118, 60, { length: 10, sails: 'up' }, WATER_Y), put('sail1', 'kk_sailing', -236, 172, 130, { length: 12, sails: 'up', color: 'navy' }, WATER_Y), put('buoy0', 'buoy', -206, 40, 0, { kind: 'starboard', size: 1.4 }, WATER_Y), put('buoy1', 'buoy', -206, 96, 0, { kind: 'port', size: 1.4 }, WATER_Y),
  put('gulls0', 'kk_flock', -160, 30, 0, { count: 14, radius: 34, height: 13, speed: 8, gulls: true, seed: 6 }, 0), put('gulls1', 'kk_flock', -128, -60, 0, { count: 10, radius: 22, height: 9, speed: 7, gulls: true, seed: 7 }, 0),
];

// ───────── Kemeraltı

const shops = (id: string, x: number, z: number, yaw: number, width: number, seed: number, more?: PrefabParams): ObjectDef => put(id, 'kk_shops', x, z, yaw, { count: 4, width, depth: 8, seed, ...more }, T);
const south = LANE.z + LANE.half, north = LANE.z - LANE.half, SAILS = ['#b3242b', '#2a6f97', '#e6dcc4', '#d9a02a', '#1f7a6a', '#b3242b', '#4b6fa8'];
const bazaar: ObjectDef[] = [
  shops('ln0', 98.5, north, 0, 20, 1), shops('ln1', 118.5, north, 0, 20, 7), shops('ln2', 138.5, north, 0, 20, 11), shops('ln3', 157.5, north, 0, 18, 16),
  shops('ls0', 90.5, south, S, 20.2, 4), shops('ls1', 110.7, south, S, 20.2, 9), shops('ls2', 130.9, south, S, 20.2, 14), shops('ls3', 150.6, south, S, 19.2, 19),
  ...row(4, (i) => shops(`bw${i}`, BACK.x - BACK.half, 20.3 - i * 19.2, 90, 19.2, 23 + i * 3)), ...row(6, (i) => shops(`be${i}`, BACK.x + BACK.half, 55.2 - i * 20.4, E, 20.4, 41 + i * 5)),
  put('entrance', 'kk_entrance', 79, LANE.z, E, { width: 7.6 }),
  // Cloths and lamps above the lane
  ...row(8, (i) => put(`sail_l${i}`, 'kk_shade', 87 + i * 9.4, LANE.z + jit(i, 7) * 0.3, jit(i, 8) * 7, { length: 5 + jit(i, 9) * 0.7, width: 5.4, color: SAILS[i % 7]!, striped: i % 3 === 1 }, 5.55 + jit(i, 10) * 0.3)),
  ...row(5, (i) => put(`sail_b${i}`, 'kk_shade', BACK.x + jit(i, 11) * 0.2, 14 - i * 11.5, 90 + jit(i, 12) * 8, { length: 5.4, width: 5, color: SAILS[(i + 3) % 7]!, striped: i % 2 === 0 }, 5.2 + jit(i, 13) * 0.25)),
  ...row(7, (i) => put(`lamps_l${i}`, 'kk_string', 91.7 + i * 9.4, LANE.z, 0, { width: 7.2 }, 5.1)), ...row(4, (i) => put(`lamps_b${i}`, 'kk_string', BACK.x, 8.2 - i * 11.5, 90, { width: 6.8 }, 4.7)),
  // Under the plane tree
  put('cinar', 'tree_linden', 169.5, 45.6, 40, { variant: 2, height: 13 }, 0), ...TEA.map(([x, z, yaw], i) => put(`tea${i}`, 'kk_tea', x, z, yaw, { seed: i + 2 })), put('gevrek3', 'kk_cart', 163.4, 46.4, 70, { tea: true }),
  put('birds4', 'kk_pigeons', 170, 38.8, 0, { count: 14, radius: 2, seed: 9 }),
];

// ───────── the town

type Side = 'n' | 'e' | 's' | 'w';
const face = (side: Side): number => ({ n: S, e: 90, s: 0, w: E })[side];
const TOWN = ['#efe0c0', '#e2b49c', '#cfd6cf', '#f3e8d2', '#e3cfa9', '#d8cfc0'] as const;
/** Balconies are three quarters of the triangles of a block, so only the fronts next to the open places have them. */
const FRONT = new Set(['n1', 's0', 's5', 's7', 'e1']);
const flats = (id: string, x: number, z: number, side: Side, floors: number, bays: number, style: 'plaster' | 'panel' | 'old' | 'brick', seed: number, more?: PrefabParams): ObjectDef => put(id, 'kk_flats', x, z, face(side), { floors, bays, side_bays: 3, style, color: TOWN[seed % 6]!, seed, scans: false, detail: 16, ...(FRONT.has(id) ? {} : { balconies: false }), ...more }, 0);
const slab = (id: string, x: number, z: number, side: Side, floors: number, bays: number, style: 'ribbon' | 'piers', color: string, seed: number): ObjectDef => put(id, 'kk_slab', x, z, face(side), { floors, bays, side_bays: 4, style, color, seed }, 0);
const town: ObjectDef[] = [
  // North of the square, behind the mosque
  slab('n_slab', 52, -70, 's', 11, 12, 'ribbon', '#eeece6', 3), flats('n1', 92, -70, 's', 7, 8, 'plaster', 4), flats('n2', 121, -70, 's', 6, 8, 'panel', 5), flats('n3', 150, -70, 's', 7, 8, 'plaster', 6), flats('n4', 180, -70, 's', 5, 8, 'old', 7),
  slab('n_tower', 20, -160, 's', 18, 8, 'piers', '#cbc4b8', 5), flats('n5', 62, -104, 'w', 8, 8, 'panel', 8), flats('n6', 100, -104, 's', 8, 8, 'plaster', 9), flats('n7', 134, -104, 's', 9, 8, 'panel', 10), flats('n8', 168, -104, 's', 7, 8, 'plaster', 11), flats('n9', -14, -168, 's', 7, 7, 'plaster', 12), flats('n10', -44, -172, 's', 8, 7, 'panel', 13), flats('n11', 66, -140, 'w', 9, 8, 'plaster', 14), flats('n12', -48, -204, 'w', 7, 8, 'plaster', 15), flats('n13', -48, -234, 'w', 8, 8, 'panel', 16), flats('n14', 110, -138, 's', 10, 8, 'panel', 17),
  // The blocks between the lanes
  ...row(8, (i) => put(`house_n${i}`, 'kk_house', 98.6 + i * 8.05, -41.4, S, { floors: 3 + (i % 3 === 1 ? 1 : 0), width: 8, color: TOWN[(i * 2) % 6]!, style: 'plaster', seed: i + 2 }, 0)), flats('in0', 136, -17, 's', 5, 8, 'plaster', 18, { shops: false }), flats('in1', 156.4, 6, 'e', 5, 6, 'old', 19, { shops: false, balconies: false }),
  // South of the square and of the bazaar
  flats('s0', 52, 67.4, 'n', 8, 9, 'panel', 21), flats('s1', 90.5, 54.6, 'n', 6, 7, 'plaster', 22, { shops: false }), flats('s2', 117, 54.6, 'n', 7, 8, 'panel', 23, { shops: false }), flats('s3', 144.4, 54.8, 'n', 6, 7, 'plaster', 24, { shops: false }), flats('s4', 172, 69, 'n', 6, 8, 'old', 25),
  flats('s5', 42, 92, 'w', 8, 8, 'plaster', 26), flats('s6', 42, 122, 'w', 7, 8, 'panel', 27), flats('s7', 42, 152, 'w', 8, 8, 'plaster', 28), flats('s8', 80, 88, 'n', 7, 8, 'plaster', 29), flats('s9', 112, 86, 'n', 8, 8, 'plaster', 30), flats('s10', 144, 88, 'n', 7, 8, 'panel', 31), flats('s11', 86, 120, 'n', 8, 9, 'panel', 32), flats('s12', 126, 118, 'n', 6, 9, 'plaster', 33), flats('s13', -48, 172, 'n', 6, 7, 'plaster', 34), flats('s14', -20, 172, 'n', 8, 7, 'panel', 35), flats('s15', 8, 174, 'n', 7, 7, 'plaster', 36), flats('s16', -48, 212, 'w', 7, 8, 'plaster', 37),
  // East of the back lane
  ...([[-52, 7], [-22, 6], [8, 8], [38, 6], [72, 7]] as const).map(([z, floors], i) => flats(`e${i}`, 203, z, 'w', floors, 8, i % 2 ? 'panel' : 'plaster', 40 + i, { shops: false })), ...([[-84, 8], [-34, 7], [-4, 9], [26, 7], [58, 8], [92, 7]] as const).map(([z, floors], i) => flats(`ee${i}`, 232, z, 'w', floors, 8, i % 2 ? 'plaster' : 'panel', 50 + i, { shops: false })),
  // Parked cars along the streets behind
  ...row(20, (i) => { const [x0, z0, dx, dz, yaw] = ([[92, -61.4, 6.2, 0, E], [96, -112, 7, 0, W], [92, 81.6, 6.6, 0, E], [193, -66, 0, 7.4, N], [90, 111.4, 7.2, 0, W]] as const)[i % 5]!, k = Math.floor(i / 5) * 2 + (jit(i, 21) > 0.3 ? 1 : 0); return put(`park${i}`, i % 7 === 3 ? 'kk_van' : 'kk_car', x0 + dx * k, z0 + dz * k, yaw + 2 * jit(i, 22), { ...(i % 7 === 3 ? {} : { body: ['hatch', 'sedan', 'suv'][i % 3]! }), paint: ['white', 'silver', 'graphite', 'red', 'white', 'blue', 'sand', 'black'][i % 8]!, seed: i + 30 }, 0); }),
  ...farParts().map((part) => put(`far${part}`, 'kk_far', 0, 0, 0, { part }, 0)),
];

// ───────── green

const tree = (id: string, x: number, z: number, i: number, height: number): ObjectDef => put(id, 'tree_linden', x, z, i * 67, { variant: (i % 3) + 1, height }, -0.05);
const parks: ObjectDef[] = [
  ...([[-8, -72], [8, -84], [-28, -78], [22, -76], [-40, -96], [-10, -122], [12, -124], [-34, -132], [26, -112], [-44, -120]] as const).map(([x, z], i) => tree(`park_n${i}`, x, z, i, 9 + (i % 4) * 1.4)),
  ...([[-50, 78], [-34, 92], [-10, 74], [8, 88], [-48, 118], [-28, 128], [-6, 118], [12, 132], [-56, 142], [22, 74], [-30, 72], [20, 112]] as const).map(([x, z], i) => tree(`park_s${i}`, x, z, i + 12, 9 + (i % 4) * 1.5)),
  ...([[-46, 88, 8], [-16, 96, 9], [0, 106, 8], [-40, 104, 9], [-20, -98, 9], [0, -104, 8], [-50, -84, 10], [18, -98, 9]] as const).map(([x, z, h], i) => palm(`park_p${i}`, x, z, i, h)),
  ...([[92, 4, 7], [100, -6, 8], [122, -8, 7], [146, 18, 7], [108, 18.6, 7], [128, 18.4, 7.5]] as const).map(([x, z, h], i) => tree(`yard${i}`, x, z, i + 30, h)),
];
const soft = (seed: number, count: number, area: ScatterDef['area'], scale: [number, number], items: ScatterDef['items'] = [{ prefab: 'bush_flower', weight: 2 }, { prefab: 'bush_a' }]): ScatterDef => ({ items, count, seed, area, scale, min_distance: 0.8, collide: false });
const scatter: ScatterDef[] = [
  ...YARDS.map(([x0, z0, x1, z1], i): ScatterDef => ({ items: [{ prefab: 'tree_linden' }], count: Math.round(((x1 - x0) * (z1 - z0)) / (i > 5 ? 330 : 130)), seed: 31 + i, area: { shape: 'rect', x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: Math.max(1, (x1 - x0) / 2 - 2), hz: (z1 - z0) / 2 - 2 }, scale: [0.5, 0.75], min_distance: 6 })),
  ...PARTERRE.map(([x0, z0, x1, z1], i) => soft(3 + i, 34, { shape: 'rect', x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2 - 0.7, hz: (z1 - z0) / 2 - 0.7 }, [0.3, 0.5])),
  // Clipped bushes between road and lawn, loose ones in the parks
  soft(7, 90, { shape: 'path', points: [[-65, -50], [-65, 55]], width: 1.2 }, [0.4, 0.65], [{ prefab: 'bush_a' }]), soft(9, 60, { shape: 'path', points: [[-64, 64], [-64, 148]], width: 1.6 }, [0.4, 0.8]), soft(11, 60, { shape: 'path', points: [[-64, -92], [-64, -240]], width: 1.6 }, [0.4, 0.8]),
  soft(13, 46, { shape: 'rect', x: -18, z: 106, hx: 44, hz: 40 }, [0.5, 1]), soft(15, 40, { shape: 'rect', x: -10, z: -108, hx: 40, hz: 38 }, [0.5, 1]),
];

// ───────── courses

const RED = '#c8202f', TURQ = '#138a96';
const gate = (id: string, x: number, z: number, yaw: number, number: number, color = RED): ObjectDef => put(id, 'gate_champ', x, z, yaw, { color, accent: '#101418', sponsor: 'kestrix', design: 'chevron', number, width: 3.4, height: 2.4 });
const gates: ObjectDef[] = [
  put('start', 'kk_arch', 14, 42.75, W, { width: 7, height: 3.8, color: '#14181d', accent: '#c8202f', sponsor: 'airmode', text: 'START / FINISH' }), put('pad_race', 'pad_launch', 26, 42.75, W, { diameter: 1.2, color: RED, accent: '#16365c' }), put('table', 'gear_table', 28.4, 47, 178, { width: 1.8, seed: 3 }),
  gate('g2', -55, 13, N, 2), gate('g3', -55, -30, N, 3), gate('g4', -24, -31, E, 4), gate('g6', 60, -4, S, 6),
  put('pad_pier', 'pad_launch', -183, PIER.z, E, { diameter: 1.2, color: TURQ, accent: '#f2f1ec' }), gate('p2', -107, 14, N, 2, TURQ), gate('p3', -107, -38, N, 3, TURQ), gate('p6', -55, -38.5, S, 6, TURQ), put('finish', 'gate_inflatable', BACK.x, 0, N, { width: 5, height: 3.4, color: TURQ, accent: '#f4f2ec', sponsor: 'poyraz', finish: true }),
];
const circle = (x: number, y: number, z: number, yaw: number, w: number, h: number): GateDef => ({ pos: [x, y, z], rot: [0, yaw, 0], size: [w, h], kind: 'checkpoint' });
const gp: GateDef[] = [{ object: 'start' }, circle(-42, 2.6, 42.75, W, 6, 4.4), { object: 'g2' }, { object: 'g3' }, { object: 'g4' }, circle(0, 3.4, -21, E, 7, 5), circle(46, 3, -42, E, 8, 5), { object: 'g6' }];
const sprint: GateDef[] = [circle(-163, 9.8, PIER.z, E, 12, 5), { object: 'p2' }, { object: 'p3' }, circle(-99, 8.8, BRIDGE.z, N, 9, 5), { object: 'bridge', opening: 0, rot: [0, 180, 0] }, { object: 'p6' }, circle(-50, 2.6, -4.75, -135, 5, 4), circle(-22, 3.4, 18.5, E, 6, 5), { object: 'entrance' }, circle(124, 2.7, LANE.z, E, 4.6, 4), circle(156, 2.7, LANE.z, E, 4.6, 4), circle(175.6, 2.8, 35.2, -45, 4.4, 4), { object: 'finish' }];
/** Up around the tower, over the ball and down its sea side, under the footbridge and back over it. */
const clock: GateDef[] = [circle(0, 9, 14, E, 7, 6), circle(14, 14, 0, N, 7, 6), circle(0, 19, -14, W, 7, 6), circle(-14, 24, 0, S, 7, 6), circle(1, 30.5, 9, -60, 8, 6), circle(0, 31, 0, W, 8, 6), { pos: [-9, 15, 0], rot: [-78, 90, 0], size: [8, 6], kind: 'checkpoint' }, circle(-24, 3.4, 0, W, 8, 5), { object: 'bridge', opening: 0 }, circle(-76, 14.5, BRIDGE.z - 3, S, 12, 6), { object: 'g3', rot: [0, 180, 0] }];

const spot = (en: string, tr: string, pos: Vec3, yaw: number, pitch = -8) => ({ name: L(en, tr), pos, yaw, pitch });
const map: MapDef = {
  version: 1, id: 'konak', name: L('Konak Square', 'Konak Meydanı'), author: 'AIRMODE',
  blurb: L('İzmir in the evening sun. Orbit the marble clock tower of 1901, skim the palms along the gulf and slip under the awnings of Kemeraltı. The earthquake of 1974 stopped the clock at four minutes past two, today it runs again.', "İzmir'de akşam güneşi. 1901'den kalma mermer saat kulesinin çevresinde dön, körfez boyunca palmiyeleri sıyır, Kemeraltı'nın tentelerinin altına dal. 1974 depremi saati ikiyi dört geçe durdurmuştu, bugün yeniden işliyor."),
  category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['turkiye', 'city', 'landmark', 'sea', 'golden hour', 'gaps', 'race'],
  env: {
    // An hour before sunset the sun stands over the gulf, a little south of west
    sky: 'golden_hour', sky_rotation: -104.7, exposure: 0.1, fog: { density: 0.00056, height_falloff: 0.003, max_opacity: 0.88 }, grade: { saturation: 1.02, contrast: 1.07, temperature: -0.12 },
    wetness: 0, wind: { x: 3.4, z: 0.6, turbulence: 0.14, gust: 0.25 }, temperature_c: 27, ambience: ['sea', 'city', 'crowd'],
  },
  terrain: {
    size: SIZE, resolution: 257, horizon: 'city', bare_town: true, grass: { density: 0.45, height: 0.1, dry: 0.15 },
    ops: [{ op: 'flat', height: 0 }, { op: 'coast', angle: 270, offset: -QUAY - 4, width: 2, depth: 9, cliff: 0, noise: 0 },
      // The beach that comes with every coast stays below the paving
      { op: 'mask_rect', x: -104, z: 0, hx: 8, hz: 256, falloff: 1.5, target: -0.3 }],
    layers: [{ texture: 'leafy_grass', grass: 1, cover: 'lawn', tint: '#b4cf98' }, { texture: 'concrete_pavers', mask: 'paint0', noise: 0.12, material: 'concrete', albedo: '#8f8472' }, { texture: 'dirt_floor', mask: 'paint1', noise: 0.35, material: 'dirt', albedo: '#6b5a46', grass: 0.08, cover: 'lawn' }, { texture: 'asphalt_02', mask: 'paint2', noise: 0.2, material: 'asphalt' }],
    paint: paint(),
  },
  water: { y: WATER_Y, kind: 'sea', wave: 0.32, clarity: 2.2, color: '#1f4a52' },
  objects: [...heart, ...people, ...shore, ...bazaar, ...town, ...parks, ...gates],
  scatter,
  spawns: [{ pos: [-39.5, T + 0.02, 5.5], yaw: E - 2 }, { pos: [26, T + 0.02, 42.75], yaw: W }, { pos: [-183, T + 0.02, PIER.z], yaw: E }, { pos: [71, T + 0.02, LANE.z], yaw: E }],
  courses: [
    { id: 'gp', name: L('Square Grand Prix', 'Meydan Grand Prix'), kind: 'race', laps: 4, gates: gp, medals: { bronze: 79.5, silver: 59.5, gold: 49.3, author: 44.1 }, drone: 'race-5' },
    { id: 'bazaar', name: L('From the ferry to Kemeraltı', "Vapurdan Kemeraltı'na"), kind: 'sprint', laps: 1, gates: sprint, medals: { bronze: 37.5, silver: 28.5, gold: 23.4, author: 20.9 }, drone: 'vanta-5-freestyle' },
    { id: 'clock', name: L('Round the clock', 'Saat turu'), kind: 'freestyle_line', laps: 1, gates: clock, medals: { bronze: 30.5, silver: 23, gold: 18.8, author: 16.8 }, drone: 'vanta-5-freestyle' },
  ],
  spots: [
    spot('Clock tower', 'Saat Kulesi', [-22, 9, 9], -68, 4), spot('Fountain arches', 'Çeşme kemerleri', [-10.5, 4, 10.5], -45, -2), spot('Yalı Mosque', 'Yalı Camii', [33, 6, -20], -66, -4), spot("Governor's Mansion", 'Hükûmet Konağı', [54, 6, 22], -58, 0),
    spot('Footbridge', 'Yaya köprüsü', [-69, 5, -47], 21, 0), spot('Ferry pier', 'Vapur iskelesi', [-122, 7, 46], 120, -8), spot('Way into Kemeraltı', "Kemeraltı'nın girişi", [70, 2.6, LANE.z], E, 0), spot('Tea under the tree', 'Ağaç altında çay', [176.5, 2.8, 34], 160, -4),
  ],
  bounds: { radius: 200, ceiling: 110 },
  probe: { min: [-64, -0.5, -58], max: [84, 16, 58], cell: 4 },
  drone: 'vanta-5-freestyle',
  thumb: { pos: [-31, 2.6, 15], yaw: -61.4, pitch: 12, fov: 62 },
};
export default map;

