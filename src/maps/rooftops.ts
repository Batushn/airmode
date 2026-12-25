// Rooftops: downtown at blue hour. Two towers with a lit bridge between them close the avenue, the start is on a helipad 90 m above the traffic.
// The drawing of the town is in rooftops/plan.ts, pieces that only this city needs are in rooftops/prefabs.ts.
import { L } from '../core/i18n';
import type { GateDef, MapDef, ObjectDef, PrefabParams, Vec3 } from '../core/types';
import { ARM, AVENUES, BLOCKS, CORE, CROSS, FRONT, house, HOUSES, type Lot, LOW, measure, RES, rng, type Side, SIZE, TWIN, YARD } from './rooftops/plan';
import './rooftops/prefabs';

const PINK = '#ff2d8a', CYAN = '#35e0ff', YELLOW = '#ffc21f', AMBER = '#ff9a3c';
/** Object at a height of its own. Compass heading instead of yaw: 0 = north = -Z, 90 = east. */
const at = (id: string, prefab: string, x: number, y: number, z: number, heading = 0, params?: PrefabParams): ObjectDef => ({ id, prefab, pos: [x, y, z], rot: [0, -heading, 0], ...(params ? { params } : {}) });
const row = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
/** Heading of something whose front (+Z) looks to a side. */
const FACE: Record<Side, number> = { s: 0, w: 90, n: 180, e: 270 };
const roofY = (l: Lot): number => l.h + YARD;
const on = (l: Lot, id: string, prefab: string, x: number, z: number, heading = 0, params?: PrefabParams, up = 0): ObjectDef => at(id, prefab, x, roofY(l) + up, z, heading, params);
const { pad, pool, tanks, glass, brick, north, twinW, twinE, east, west } = CORE;

// ───────── streets

const ROAD = { lanes: 4, sidewalk_width: 4, marking: 'double' };
/** Road pieces between two points on a line, as few as possible. */
function street(id: string, x: number, z: number, heading: number, length: number): ObjectDef[] {
  const n = Math.ceil(length / 60), l = Math.round((length / n) * 2) / 2, a = (heading * Math.PI) / 180;
  return row(n, (i) => at(`${id}${i}`, 'road', x + Math.sin(a) * i * l, 0, z - Math.cos(a) * i * l, heading, { ...ROAD, length: l, seed: 1 + (i % 2) }));
}
const END = SIZE / 2 + 30;
const streets: ObjectDef[] = [
  // The avenue ends at the towers
  at('cross_n', 'road_junction', 0, 0, -78, 90, { kind: 't', lanes: 4, sidewalk_width: 4 }),
  ...AVENUES.flatMap((x) => CROSS.filter((z) => x || z > 0).map((z) => at(`cross_${x}_${z}`, 'road_junction', x, 0, z, 0, { lanes: 4, sidewalk_width: 4 }))),
  ...AVENUES.flatMap((x, i) => [...street(`av${i}m`, x, 78 - ARM, 0, 156 - 2 * ARM), ...street(`av${i}s`, x, 78 + ARM, 180, END - 78 - ARM), ...(x ? street(`av${i}n`, x, -78 - ARM, 0, END - 78 - ARM) : [])]),
  ...CROSS.flatMap((z, i) => [...street(`cr${i}a`, ARM, z, 90, 104 - 2 * ARM), ...street(`cr${i}b`, -ARM, z, 270, 104 - 2 * ARM), ...street(`cr${i}c`, 104 + ARM, z, 90, END - 104 - ARM), ...street(`cr${i}d`, -104 - ARM, z, 270, END - 104 - ARM)]),
  at('plaza', 'paving', 0, 0, -127, 0, { width: 22.4, depth: 77, height: 0.16, surface: 'pavers', kerb: false }),
  ...[-1, 1].map((s) => at(`garden${s}`, 'paving', s * 51, 0, -145, 0, { width: 79, depth: 40, height: 0.18, surface: 'brick' })),
];
const lamp = (id: string, x: number, z: number, side: Side): ObjectDef => at(id, 'rt_lamp', x, 0.13, z, FACE[side]);
const lamps: ObjectDef[] = [
  ...AVENUES.flatMap((x, k) => [...row(5, (i) => i * 26 - 52), ...row(5, (i) => 104 + i * 27), ...(x ? row(5, (i) => -104 - i * 27) : [])].map((z, i) => lamp(`lamp_a${k}_${i}`, x + (i % 2 ? 9.8 : -9.8), z, i % 2 ? 'w' : 'e'))),
  ...CROSS.flatMap((z, k) => row(14, (i) => -221 + i * 34).filter((x) => AVENUES.every((a) => Math.abs(x - a) > 18)).map((x, i) => lamp(`lamp_c${k}_${i}`, x, z + (i % 2 ? 9.8 : -9.8), i % 2 ? 'n' : 's'))),
  ...row(4, (i) => at(`lamp_p${i}`, 'street_lamp', i % 2 ? 9.4 : -9.4, 0.16, -128 - i * 11, FACE[i % 2 ? 'w' : 'e'], { style: 'classic', height: 4, on: true })),
];
const signal = (id: string, x: number, z: number, heading: number): ObjectDef => at(id, 'traffic_light', x, 0.13, z, heading);
const signals: ObjectDef[] = [
  signal('sig0', 7.8, -62, 0), signal('sig1', -16, -70.2, 270), signal('sig2', 16, -85.8, 90),
  signal('sig3', 7.8, 94, 0), signal('sig4', -7.8, 62, 180), signal('sig5', -16, 85.8, 270), signal('sig6', 16, 70.2, 90),
  ...[-104, 104].flatMap((x, i) => [signal(`sig_${i}a`, x + 7.8, -62, 0), signal(`sig_${i}b`, x - 7.8, 62, 180), signal(`sig_${i}c`, x - 16, -70.2, 270), signal(`sig_${i}d`, x + 16, 70.2, 90)]),
];
/** Lanes from the middle of the street, traffic keeps right. */
const IN = 1.75, OUT = 4.95, FAR = SIZE / 2 + 20;
const flow = (id: string, x: number, z: number, heading: number, length: number, count: number, seed: number, more: PrefabParams = {}): ObjectDef => at(id, 'rt_traffic', x, 0.06, z, heading, { length, count, speed: 11, seed, buses: 0.08, ...more });
const traffic: ObjectDef[] = [
  // Round the corner into the avenue and out of it again
  flow('flow_s', -FAR, -78 + OUT, 90, 2 * FAR + 40, 16, 3, { turn: 90, turn_at: FAR - OUT - 6, buses: 0, solid: true, speed: 12 }), flow('flow_n', OUT, FAR, 0, 2 * FAR + 60, 16, 5, { turn: 90, turn_at: FAR + 78 - OUT - 6, buses: 0, solid: true, speed: 10 }),
  flow('flow_e0', -FAR, -78 + IN, 90, 2 * FAR, 9, 7), flow('flow_w0', FAR, -78 - IN, 270, 2 * FAR, 10, 9, { speed: 12 }), flow('flow_w1', FAR, -78 - OUT, 270, 2 * FAR, 8, 10, { buses: 0.3, speed: 9 }),
  flow('flow_e1', -FAR, 78 + IN, 90, 2 * FAR, 10, 11), flow('flow_w2', FAR, 78 - IN, 270, 2 * FAR, 10, 13, { speed: 12 }), flow('flow_s1', -IN, 60, 180, FAR - 60, 5, 15, { speed: 13 }),
  ...[-104, 104].flatMap((x, i) => [flow(`flow_o${i}`, x + IN, FAR, 0, 2 * FAR, 8, 21 + i, { speed: 12 }), flow(`flow_p${i}`, x - IN, -FAR, 180, 2 * FAR, 8, 31 + i)]),
  // Parked along the kerbs of the quiet streets
  ...[-104, 104].flatMap((x, i) => [[58, 116], [240, 140], [-98, 140]].flatMap(([z, l], j) => [at(`park_${i}${j}r`, 'rt_traffic', x + 5.7, 0.03, z!, 0, { length: l!, count: Math.round(l! / 6.2), speed: 0, seed: 41 + i * 7 + j, buses: 0 }), at(`park_${i}${j}l`, 'rt_traffic', x - 5.7, 0.03, z! - l!, 180, { length: l!, count: Math.round(l! / 6.2), speed: 0, seed: 61 + i * 7 + j, buses: 0 })])),
];

// ───────── the towers: lines of light on every step, a bridge at the level of the middle roofs

const step = (k: number): number => Math.round((TWIN.w * k) / 1.5) * 1.5, STEPS = [[0.55, step(1)], [0.82, step(0.8)], [1, step(0.58)]] as const;
const BRIDGE = 60;
const towers: ObjectDef[] = [
  ...[twinW, twinE].flatMap((t, i) => STEPS.map(([k, w], j) => at(`edge${i}${j}`, 'rt_crown', t.x, Math.round(TWIN.floors * k) * 3.9 + 1.2 + YARD + 1.35, t.z, 0, { width: w, depth: w, height: j === 2 ? 16 : 0, color: CYAN, power: j === 2 ? 15 : 12, drop: Math.round(TWIN.floors * k) * 3.9 - (j ? Math.round(TWIN.floors * STEPS[j - 1]![0]) * 3.9 : 0) - 0.2 }))),
  at('bridge', 'rt_skybridge', 0, BRIDGE, TWIN.z, 0, { length: 23, width: 7, floors: 2, color: CYAN }),
];

// ───────── screens and signs in the canyon

const wall = (side: Side): number => (side === 'e' ? -FRONT + 0.34 : FRONT - 0.34);
const screen = (id: string, side: Side, z: number, y: number, width: number, height: number, poster: number): ObjectDef => at(id, 'rt_screen', wall(side), y, z, FACE[side], { width, height, poster });
const blade = (id: string, word: string, side: Side, z: number, y: number, color: string): ObjectDef => at(id, 'rt_blade', side === 'e' ? -FRONT + 0.1 : FRONT - 0.1, y, z, FACE[side], { word, color });
const signs: ObjectDef[] = [
  screen('scr_cinema', 'w', -45, 27, 11, 19, 7), screen('scr_radio', 'e', 4, 22, 11, 18, 2), screen('scr_kumo', 'e', 47, 34, 17, 8, 4), screen('scr_air', 'w', 4, 38, 15, 7, 10), screen('scr_coffee', 'e', -44, 20, 9, 14, 0),
  blade('sg_hotel', 'HOTEL', 'e', -25, 13, PINK), blade('sg_cinema', 'CINEMA', 'w', -32, 12, '#ff4fa0'), blade('sg_jazz', 'JAZZ', 'w', 17, 7, '#4f8bff'), blade('sg_noodles', 'NOODLES', 'e', -11, 7, '#ff5a2a'), blade('sg_bar', 'BAR', 'e', 33, 8, AMBER),
  blade('sg_radio', 'RADIO', 'w', 92, 9, CYAN), blade('sg_deli', 'NOODLES', 'e', 93, 7, '#7dff6a'), blade('sg_hotel2', 'HOTEL', 'w', 122, 16, AMBER), blade('sg_park', 'PARK', 'e', 126, 8, '#4f8bff'),
];

// ───────── on the roofs

const frame = (l: Lot, id: string, x: number, z: number, heading: number, raise: number, number: number, color = PINK, width = 5, height = 3.2): ObjectDef => on(l, id, 'rt_frame', x, z, heading, { width, height, raise, number, color });
const PAD_H = 3.8;
const roofs: ObjectDef[] = [
  // Helipad over the plant room
  on(pad, 'helipad', 'helipad', pad.x, 48, 0, { radius: 9, height: PAD_H, lit: 1 }), frame(pad, 'g_start', -21.4, 31.6, 9, 5.1, 1), on(pad, 'pad_screen', 'rt_screen', -37.6, 47, 270, { width: 16, height: 6.5, raise: 2.6, poster: 10 }),
  on(pad, 'pad_stair', 'roof_stairhead', -34.5, 32.6, 0), on(pad, 'pad_ac', 'roof_ac', -29.4, 30.2, 0, { count: 4 }), on(pad, 'pad_mast', 'antenna_mast', -13.6, 62.6, 0, { height: 6 }), on(pad, 'pad_duct', 'roof_duct', -31, 62.2, 90, { length: 9, size: 0.9 }), on(pad, 'pad_vent', 'roof_vent', -13.6, 36, 0, { kind: 'turbine' }),
  // Bar and pool
  on(pool, 'pool', 'rt_pool', -25, 15.1, 0, { width: 24, depth: 7.8 }), frame(pool, 'g_pool', -18, -9.2, 4, 2.6, 2), on(pool, 'pool_stair', 'roof_stairhead', -35.6, 3, 90), on(pool, 'pool_ac', 'roof_ac', -33.5, -11.8, 180, { count: 6 }), on(pool, 'pool_duct', 'roof_duct', -14.4, 3, 0, { length: 11, size: 0.7, end: 'horn' }),
  on(pool, 'pool_vent0', 'roof_vent', -28.4, -8, 0, { kind: 'mushroom' }), on(pool, 'pool_vent1', 'roof_vent', -30, -8.6, 0, { kind: 'mushroom' }), on(pool, 'pool_dish', 'antenna_mast', -37, -6, 0, { height: 3.5 }),
  // Water tanks
  frame(tanks, 'g_tanks', -19, -58.2, 9, 2.7, 3), on(tanks, 'tank0', 'water_tank', -24.6, -58.4, 20, { kind: 'timber', legs: 4 }), on(tanks, 'tank1', 'water_tank', -13.9, -58, 70, { kind: 'timber', legs: 4 }), on(tanks, 'tank2', 'water_tank', -34.5, -57.6, 45, { kind: 'timber', legs: 3 }),
  on(tanks, 'tanks_sun', 'solar_array', -27, -27.6, 0, { columns: 14, rows: 3 }), on(tanks, 'tanks_screen', 'rt_screen', -36.8, -42, 270, { width: 12, height: 5, raise: 3.4, poster: 5 }), on(tanks, 'tanks_ac', 'roof_ac', -14, -42, 90, { count: 5 }), on(tanks, 'tanks_stair', 'roof_stairhead', -14.2, -28, 0), on(tanks, 'tanks_mast', 'antenna_mast', -12.8, -50, 0, { height: 7 }),
  // Tall house at the corner
  frame(north, 'g_north', 27, -57.6, 192, 4, 6, PINK, 6, 4), on(north, 'north_ac', 'roof_ac', 36.6, -42, 90, { count: 6 }), on(north, 'north_duct', 'roof_duct', 14.6, -44, 0, { length: 12, size: 1 }), on(north, 'north_sun', 'solar_array', 27, -27.4, 0, { columns: 12, rows: 3 }), on(north, 'north_mast', 'antenna_mast', 36.8, -61.6, 0, { height: 9 }), on(north, 'north_stair', 'roof_stairhead', 14.2, -26, 0), on(north, 'north_vent', 'roof_vent', 15, -58, 0, { kind: 'turbine' }),
  // Brick house
  frame(brick, 'g_brick', 15.6, 14.6, 188, 3.4, 7), on(brick, 'brick_tank', 'water_tank', 34.4, 14.6, 30, { kind: 'timber', legs: 3.4 }), on(brick, 'brick_tank2', 'water_tank', 29, 15, 10, { kind: 'steel', count: 2 }), on(brick, 'brick_duct', 'roof_duct', 34.6, 1, 0, { length: 10, size: 0.8 }), on(brick, 'brick_ac', 'roof_ac', 26, -10.6, 0, { count: 5 }), on(brick, 'brick_stair', 'roof_stairhead', 34, -9.6, 90), on(brick, 'brick_vent', 'roof_vent', 15, -9, 0, { kind: 'box' }),
  // Glass house: a rim of amber light and the screen that the north run looks at
  on(glass, 'glass_rim', 'rt_crown', glass.x, glass.z, 0, { width: glass.w, depth: glass.d, height: 0, color: AMBER, power: 7 }, 1.35), on(glass, 'glass_screen', 'rt_screen', 24.6, 33, 180, { width: 16, height: 7, raise: 2, poster: 4 }), on(glass, 'glass_mast', 'antenna_mast', 34, 61, 0, { height: 10 }),
  // East of the towers
  frame(east, 'g_east', 52, -95.4, 208, 7, 5), on(east, 'east_tank', 'water_tank', 69.6, -95.6, 15, { kind: 'timber', legs: 3 }), on(east, 'east_ac', 'roof_ac', 60, -118.6, 0, { count: 6 }), on(east, 'east_duct', 'roof_duct', 70, -108, 0, { length: 9, size: 0.9 }), on(east, 'east_mast', 'antenna_mast', 48, -119, 0, { height: 6 }),
  on(west, 'west_tank', 'water_tank', -73, -95.4, 40, { kind: 'timber', legs: 4.6 }), on(west, 'west_sun', 'solar_array', -60, -95, 0, { columns: 10, rows: 3 }), on(west, 'west_ac', 'roof_ac', -51, -106, 90, { count: 5 }), on(west, 'west_stair', 'roof_stairhead', -73, -115, 0),
];
/** Machines on the bare roofs of the offices around, so that they look used from above. */
function dress(l: Lot, seed: number): ObjectDef[] {
  const r = rng(seed), m = measure(l.prefab, l.params), out: ObjectDef[] = [], c = l.side === 's' ? 0 : l.side === 'w' ? 90 : l.side === 'n' ? 180 : 270, a = (-c * Math.PI) / 180;
  const put = (k: number, prefab: string, u: number, v: number, turn: number, params: PrefabParams): void => { out.push(on(l, `dr_${l.id}${k}`, prefab, l.x + u * Math.cos(a) + v * Math.sin(a), l.z - u * Math.sin(a) + v * Math.cos(a), c + turn, params)); };
  const u = m.front / 2 - 2.4, v = m.depth / 2 - 2.2, s = r() < 0.5 ? -1 : 1;
  put(0, 'roof_stairhead', -s * (u - 0.4), -v + 1.2, 0, {}); put(1, 'roof_ac', s * u * 0.55, -v, 0, { count: 3 + Math.floor(r() * 3) });
  if (r() < 0.55) put(2, 'water_tank', s * u, v * 0.35 * (r() - 0.3), Math.round(r() * 90), { kind: r() < 0.7 ? 'timber' : 'steel', legs: 3 }); else put(2, 'roof_duct', s * u, 0, 0, { length: 8 });
  if (r() < 0.6) put(3, 'antenna_mast', -s * u, v * 0.6, 0, { height: 5 }); return out;
}
/** Every office carries a plant room; its fans show from the air. */
const plants = HOUSES.filter((l) => l.prefab === 'office_block').map((l, i) => { const m = measure(l.prefab, l.params); return at(`fans_${l.id}`, 'rt_fans', l.x, roofY(l) + 2.8, l.z, FACE[l.side], { width: Math.round(m.front * 4.5) / 10, depth: Math.round(m.depth * 4) / 10, seed: 1 + (i % 2) }); }).filter((o) => o.id !== 'fans_pad');
const dressed = HOUSES.filter((l) => l.prefab === 'office_block' && !Object.values(CORE).includes(l) && Math.hypot(l.x, l.z) < 190).flatMap((l, i) => dress(l, 71 + i));

// ───────── gates that hang between the houses

const TOP = roofY(pad) + PAD_H;
const gates: ObjectDef[] = [
  at('g_bridge', 'rt_bracket', 0, BRIDGE - 6, TWIN.z, 18, { width: 8, height: 5, arm: 3.4, mount: 'hang', color: PINK }),
  at('g_canyon', 'rt_bracket', 4, 80, 45, 180, { width: 5, height: 4, arm: 7.3, color: PINK }),
  at('g_drop', 'rt_bracket', -5.4, 62, 7, 0, { width: 5.4, height: 5.4, arm: 5.9, flat: true, color: YELLOW }),
  at('g_portal', 'rt_frame', 0, 0.16, -99, 0, { width: 8, height: 5, raise: 0, number: 0, color: YELLOW }),
  // Footbridge from the third floor of one house to the other
  at('footbridge', 'truss_bridge', 0, 0, -44, 0, { spans: 1, span: 22, height: 9, truss: 3.4, width: 3.6, position: 'through', piers: 'none', use: 'road', color: '#5b6a72', wear: 0.3 }),
];

/** The low road: through the alley between two houses, up the yard behind them and past the foot of the western tower. */
const ALLEY = 24, YARD_X = -50, SLOT = -42.6;
const low: ObjectDef[] = [
  at('g_alley', 'rt_frame', -26, YARD, ALLEY, 270, { width: 5, height: 3.6, raise: 1.6, number: 3, color: CYAN }), at('g_yard', 'rt_frame', YARD_X, YARD, -44, 4, { width: 5, height: 3.6, raise: 2, number: 4, color: CYAN }),
  at('g_slot', 'rt_frame', SLOT, YARD, -106, 0, { width: 5, height: 3.6, raise: 2, number: 5, color: CYAN }), at('g_garden', 'rt_frame', -21, 0.18, -139, 90, { width: 5, height: 3.6, raise: 1.4, number: 6, color: CYAN }),
  blade('sg_alley', 'DELI', 'e', ALLEY, 13, AMBER),
  at('al_bin0', 'bin', -20, YARD, 27.2, 180, { kind: 'wheelie' }), at('al_bin1', 'bin', -20.8, YARD, 27.1, 174, { kind: 'wheelie', color: '#33465e' }), at('al_bin2', 'bin', -21.7, YARD, 27.2, 183, { kind: 'wheelie', color: '#6a3226' }), at('al_bags', 'trash_pile', -31.6, YARD, 26.9, 10, { bags: 6, seed: 3 }),
  at('al_box', 'utility_box', -16.2, YARD, 27.6, 180, {}), at('al_skip', 'skip', -35.5, YARD, 21.4, 90, { color: '#3b6a86', seed: 4 }), at('al_lamp0', 'street_lamp', -22.6, YARD, 27.6, 180, { style: 'classic', height: 4, on: true }), at('al_lamp1', 'street_lamp', -37.6, YARD, 27.2, 180, { style: 'classic', height: 4, on: true }),
  at('yard_cars', 'rt_traffic', -41, 0.06, 60, 0, { length: 70, count: 11, speed: 0, seed: 91, buses: 0 }), at('yard_cars2', 'rt_traffic', -41, 0.06, -26, 0, { length: 36, count: 6, speed: 0, seed: 92, buses: 0 }), at('yard_cars3', 'rt_traffic', 41.2, 0.06, 62, 0, { length: 34, count: 6, speed: 0, seed: 93, buses: 0 }),
  ...[-158, 158].flatMap((x, i) => [[62, 124], [214, 118], [-96, 118]].map(([z, l], j) => at(`lot_${i}${j}`, 'rt_traffic', x, 0.06, z!, 0, { length: l!, count: Math.round(l! / 6), speed: 0, seed: 101 + i * 3 + j, buses: 0 }))),
  ...[-158, 158].flatMap((x, i) => row(4, (k) => at(`lot_lamp${i}${k}`, 'rt_lamp', x + (x > 0 ? 5 : -5), YARD, [-150, -34, 34, 150][k]!, x > 0 ? 90 : 270, { height: 7 }))),
  ...row(4, (i) => at(`yard_lamp${i}`, 'street_lamp', i % 2 ? 40.4 : -40.2, YARD, i < 2 ? -30 : 26, i % 2 ? 270 : 90, { height: 7, on: true })),
  at('court', 'basketball_court', 57, 0.12, 2, 90, {}), ...[-1, 1].map((q) => at(`court_lamp${q}`, 'street_lamp', 57 + q * 9.4, YARD, 2, q > 0 ? 90 : 270, { height: 8, style: 'double', on: true })),
  ...row(6, (i) => at(`plaza_bench${i}`, 'bench', i % 2 ? 8.6 : -8.6, 0.16, -112 - Math.floor(i / 2) * 9, i % 2 ? 90 : 270, {})), ...row(8, (i) => at(`plaza_pot${i}`, 'planter', i % 2 ? 9.6 : -9.6, 0.16, -92.5 - Math.floor(i / 2) * 9, 90, { kind: 'long', count: 2 })),
];

// ───────── courses

const ground: GateDef[] = [{ pos: [0, 2.66, -99], rot: [0, 180, 0], size: [8, 5] }, { pos: [0, 4.4, -44], rot: [0, 180, 0], size: [11, 6] }, { object: 'g_alley' }, { object: 'g_yard' }, { object: 'g_slot' }, { object: 'g_garden' }];
const lap: GateDef[] = [{ object: 'g_start' }, { object: 'g_pool' }, { object: 'g_tanks' }, { object: 'g_bridge' }, { object: 'g_east' }, { object: 'g_north' }, { object: 'g_brick' }, { object: 'g_canyon' }];
const drop: GateDef[] = [
  { object: 'g_start' }, { object: 'g_drop' }, { pos: [0, 4.4, -44], size: [11, 6] }, { object: 'g_portal' }, { object: 'g_east' }, { object: 'g_north' },
  { pos: [pad.x, TOP + 3.4, 47], rot: [0, -207, 0], size: [9, 5], kind: 'finish' },
];
/** Hints for the bot and the guide line: around the towers, around the south side of the helipad. */
const line1: Vec3[] = [[17, 58, -137], [40, 64, -145], [57, 70, -127], [40, 84, -76], [-9, 88, 80], [-24, 95, 68]];
const line2: Vec3[] = [[-12, 96, 21], [-5.4, 86, 9], [9, 16, -136], [36, 44, -148], [58, 67, -129], [40, 84, -76]];

const line3: Vec3[] = [[YARD_X - 1, 4, 10], [YARD_X, 4.2, -20], [-46, 4.4, -78]];

const spot = (en: string, tr: string, pos: Vec3, heading: number, pitch = -8) => ({ name: L(en, tr), pos, yaw: -heading, pitch });

const map: MapDef = {
  version: 1, id: 'rooftops', name: L('Rooftops', 'Çatılar'), author: 'AIRMODE',
  blurb: L('Blue hour, ninety metres above the traffic. Take off from the helipad, jump from roof to roof, shoot the gap under the sky bridge and drop into a canyon of neon.', 'Mavi saat, trafiğin doksan metre üstü. Helikopter pistinden kalk, çatıdan çatıya atla, gök köprüsünün altındaki boşluğa dal, neon ışıklı kanyona bırak kendini.'),
  category: 'freestyle', scale: 'normal', difficulty: 4, tags: ['city', 'night', 'dive', 'gaps', 'neon', 'race'],
  env: {
    sky: 'dusk', sky_rotation: 162, exposure: -0.95, ambient_intensity: 0.8, fog: { density: 0.0011, height_falloff: 0.014, color: '#7086ba' }, grade: { temperature: -0.85, tint: -0.45, saturation: 1.1, contrast: 1.08 }, bloom: 1.2,
    wetness: 0.1, wind: { x: 1.2, z: 1.6, turbulence: 0.16, gust: 0.3 }, ambience: ['city', 'night', 'wind'],
  },
  terrain: {
    size: SIZE, resolution: RES, horizon: 'city',
    ops: [{ op: 'flat', height: LOW }, ...BLOCKS.map(([x, z, hx, hz]) => ({ op: 'mask_rect' as const, x, z, hx, hz, falloff: 2, target: YARD }))],
    layers: [{ texture: 'worn_asphalt', material: 'asphalt', grass: 0 }, { texture: 'concrete_pavers', mask: 'noise', noise: 0.6, material: 'concrete', grass: 0 }],
  },
  objects: [...HOUSES.map(house), ...streets, ...lamps, ...signals, ...traffic, ...towers, ...signs, ...roofs, ...plants, ...dressed, ...gates, ...low],
  scatter: [
    { items: [{ prefab: 'tree_linden', weight: 3, params: { height: 10 } }, { prefab: 'tree_birch', weight: 1, params: { height: 10 } }], count: 19, seed: 4, area: { shape: 'rect', x: 0, z: -147, hx: 88, hz: 16 }, exclude: [{ x: 0, z: -140, r: 14 }, { x: 30, z: -140, r: 13 }, { x: 52, z: -132, r: 9 }, { x: -14, z: -139, r: 9 }, { x: -28, z: -140, r: 9 }, { x: -41, z: -136, r: 10 }], min_distance: 8, scale: [0.7, 1] },
    ...([[-168, 0, 5, 60, 12, 9], [168, 0, 5, 60, 12, 10], [-168, 158, 5, 56, 10, 11], [168, 158, 5, 56, 10, 12], [-168, -158, 5, 56, 10, 13], [168, -158, 5, 56, 10, 14], [-66, 0, 5, 58, 12, 5], [57, 44, 12, 18, 8, 6], [57, -42, 12, 20, 8, 7], [0, 155, 60, 60, 20, 8]] as const).map(([x, z, hx, hz, count, seed]) => ({ items: [{ prefab: 'tree_linden', params: { height: 10 } }], count, seed, area: { shape: 'rect' as const, x, z, hx, hz }, min_distance: 8, scale: [0.55, 0.9] as [number, number] })),
  ],
  spawns: [
    { pos: [-23.4, TOP + 0.05, 40.6], yaw: -10 },
    { pos: [0, 0.25, -146], yaw: 180 },
    { pos: [-33, roofY(pool) + 0.05, -8.4], yaw: -70 },
    { pos: [25, roofY(north) + 0.05, -24], yaw: 0 },
  ],
  courses: [
    { id: 'roofs', name: L('Rooftop GP', 'Çatı Grand Prix'), kind: 'race', laps: 3, gates: lap, line: line1, medals: { bronze: 123.5, silver: 92.5, gold: 76.7, author: 68.5 }, drone: 'race-5' },
    { id: 'drop', name: L('Canyon drop', 'Kanyon dalışı'), kind: 'sprint', laps: 1, gates: drop, line: line2, medals: { bronze: 39.5, silver: 29.5, gold: 24.5, author: 21.8 }, drone: 'vanta-5-freestyle' },
    { id: 'street', name: L('Street level', 'Sokak seviyesi'), kind: 'race', laps: 3, gates: ground, line: line3, medals: { bronze: 69.5, silver: 52, gold: 43.1, author: 38.5 }, drone: 'race-5' },
  ],
  spots: [
    spot('Helipad edge', 'Pist kenarı', [-14, TOP + 4, 34], 10, -6),
    spot('Sky bridge', 'Gök köprüsü', [0, BRIDGE + 14, -80], 0, -8),
    spot('Light crowns', 'Işıklı taçlar', [-25, 184, -76], 0, -6),
    spot('Avenue dive', 'Cadde dalışı', [0, 92, 14], 0, -62),
    spot('Pool terrace', 'Havuzlu teras', [-25, roofY(pool) + 5, 26], 0, -14),
    spot('Water tanks', 'Su depoları', [-19, roofY(tanks) + 4.4, -46], 0, -2),
    spot('Neon canyon', 'Neon kanyonu', [0, 14, 56], 0, 4),
    spot('Tower garden', 'Kule bahçesi', [0, 5, -156], 180, 6),
  ],
  bounds: { radius: 225, ceiling: 225 },
  probe: { min: [-204, 1.6, -224], max: [204, 101, 224], cell: 9 },
  drone: 'vanta-5-freestyle',
  thumb: { pos: [-14, 96, 40], yaw: -8, pitch: -4, fov: 78 },
};
export default map;
