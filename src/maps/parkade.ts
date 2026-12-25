// Parkade: a five-storey car park after the rain, at the hour when the neon wins against the sky. Two light wells go through all decks, a spiral ramp
// under a neon crown stands at its east end, the shops and signs across the street mirror in the wet road. Drawing in parkade/plan.ts, pieces in prefabs.ts.
import { L } from '../core/i18n';
import type { GateDef, MapDef, ObjectDef, PrefabParams, Vec3 } from '../core/types';
import { AISLE, ALLEY, CROWN, CX, HX, HZ, inWell, J, lane, ROOF, SHOPS, SIGNS, ST, X0, X1, Y, Z0, Z1 } from './parkade/plan';
import './parkade/prefabs';

/** Compass heading instead of yaw: 0 = north = -Z, 90 = east = +X. */
const put = (id: string, prefab: string, x: number, y: number, z: number, heading = 0, params?: PrefabParams, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos: [x, y, z], rot: [0, -heading, 0], ...(params ? { params } : {}), ...more });
const row = (n: number, f: (i: number) => ObjectDef): ObjectDef[] => Array.from({ length: n }, (_, i) => f(i));
function rng(seed: number): () => number {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const WALK = 0.13;

// ───────── the car park

const building: ObjectDef[] = [
  ...row(ROOF + 1, (f) => put(`deck${f}`, 'parkade_storey', 0, 0, 0, 0, { level: f, seed: f + 2 })),
  ...row(ROOF, (f) => put(`turn${f}`, 'parkade_ramp', 0, 0, 0, 0, { level: f })),
  put('crown', 'parkade_crown', 0, 0, 0), put('core', 'parkade_core', X0 - 2.55, 0.1, 12, 0),
  ...row(ROOF, (f) => put(`shine${f}`, 'parkade_shine', 0, Y(f), 0, 0, { kind: 'deck' })), put('shine_roof', 'parkade_shine', 0, Y(ROOF), 0, 0, { kind: 'roof' }), put('shine_street', 'parkade_shine', 0, 0, 0, 0, { kind: 'street' }),
  put('bridge', 'parkade_bridge', CX(3) + 4, Y(2), Z0 - 0.4, 0, { length: 10.2 }),
  ...SIGNS.map((s, i) => put(`neon${i}`, 'parkade_neon', ...s.pos, -s.yaw, { sign: i })),
];

const PAINTS = ['white', 'silver', 'graphite', 'black', 'blue', 'red', 'silver', 'white', 'graphite'] as const, BODIES = ['hatch', 'sedan', 'suv', 'hatch', 'coupe', 'sedan', 'covered'] as const;
/** Cars in the bays: the lower the storey the fuller. Bays next to the lines of the courses stay free. */
function parked(): ObjectDef[] {
  const r = rng(77), out: ObjectDef[] = [], fill = [0.38, 0.32, 0.24, 0.2, 0.13, 0.09];
  for (let f = 0; f <= ROOF; f++) for (let i = 0; i < 7; i++) for (const side of [-1, 1]) for (let q = 0; q < 3; q++) for (const inner of [false, true]) {
    const a = r(), b = r(), c = r(), x = CX(i) + 1.53 + q * 2.466, z = side * (inner ? 2.35 : 14.2);
    if (a > fill[f]!) continue;
    if (inner ? inWell(x, z, 1.4) || i === 6 || i === 0 || (f === 0 && i < 4) || f === ROOF : f === ROOF && side < 0 && Math.abs(x) < 7 ? true : f === 0 && (i === 3 || (side > 0 && (i === 4 || i === 5 || i === 2)))) continue;
    const heading = (side > 0 ? 0 : 180) + (inner ? 180 : 0) + (b < 0.3 ? 180 : 0) + (c - 0.5) * 5, k = out.length;
    out.push(put(`p${k}`, k % 11 === 7 ? 'van' : 'car', x + (c - 0.5) * 0.2, Y(f) + 0.005, z, heading, k % 11 === 7 ? { paint: 'white', seed: 3 } : { body: BODIES[k % 7]!, paint: PAINTS[(k * 5) % 9]!, seed: (k % 5) + 2 }));
  }
  return out;
}

/** Friday evening on the roof: the club has put up a gate, a table and a string of lights. */
const roof: ObjectDef[] = [
  put('van', 'van', CX(0) + 3.4, Y(ROOF), -13.4, 262, { paint: 'graphite', seed: 4 }), put('table', 'gear_table', CX(0) + 8.6, Y(ROOF), -13.6, 175, { width: 1.8, seed: 3 }), put('feather', 'flag_feather', CX(0) + 12.4, Y(ROOF), -15, 20),
  put('pad', 'pad_launch', CX(0) + 9.8, Y(ROOF), -10.6, 0, { diameter: 1.1 }), put('genset', 'race_generator', CX(0) + 6.4, Y(ROOF), -15, 90),
  put('bar', 'parkade_bar', 0, Y(ROOF), -13, 0),
  put('ac0', 'roof_ac', CX(6) + 4, Y(ROOF), -14.6, 0, { count: 3 }), put('ac1', 'roof_duct', CX(5) + 2, Y(ROOF), -15.2, 90, { length: 6 }), put('vent', 'roof_vent', CX(6) + 5.5, Y(ROOF), 14.6, 0),
];

// ───────── streets

const JX = ST.east - ST.west - 2 * J, S = ST.main;
const streets: ObjectDef[] = [
  put('junction_w', 'road_junction', ST.west, 0, S, 0, { surface: 'smooth' }), put('junction_e', 'road_junction', ST.east, 0, S, 0, { surface: 'smooth' }),
  ...row(2, (i) => put(`main${i}`, 'road', ST.west + J + (i * JX) / 2, 0, S, 90, { length: JX / 2, surface: 'smooth', seed: 2 + i })),
  put('main_w', 'road', ST.west - J, 0, S, 270, { length: 50, surface: 'smooth', seed: 5 }), put('main_e', 'road', ST.east + J, 0, S, 90, { length: 50, surface: 'smooth', seed: 6 }),
  ...[ST.west, ST.east].flatMap((x, s) => [
    ...row(2, (i) => put(`north${s}${i}`, 'road', x, 0, S - J - i * 50, 0, { length: 50, surface: 'smooth', seed: 8 + i + s * 3 })), put(`south${s}`, 'road', x, 0, S + J, 180, { length: 60, surface: 'smooth', seed: 14 + s }),
  ]),
  // Pavements between the kerb and the houses
  put('fore', 'paving', 8, 0, (Z1 + 0.45 + S - 5.82) / 2, 0, { width: 80, depth: S - 5.82 - Z1 - 0.45, height: 0.14, kerb: false }),
  put('shops_w', 'paving', 1, 0, (S + 5.82 + SHOPS + 0.6) / 2, 0, { width: 80, depth: SHOPS + 0.6 - S - 5.82, height: 0.14, kerb: false }), put('shops_e', 'paving', 48.5, 0, (S + 5.82 + SHOPS + 0.6) / 2, 0, { width: 15.4, depth: SHOPS + 0.6 - S - 5.82, height: 0.14, kerb: false }),
  put('west_walk', 'paving', (ST.west + 5.8 + X0 - 0.4) / 2, 0, -5.3, 0, { width: X0 - 0.4 - ST.west - 5.8, depth: 45.4, height: 0.14, kerb: false }),
  put('plaza', 'paving', 51.15, 0, -5.3, 0, { width: 10, depth: 45.4, height: 0.14, kerb: false, surface: 'brick' }),
  put('alley', 'parkade_alley', 8, 0, (ALLEY.z0 + ALLEY.z1) / 2 - 0.1, 0, { length: 94, width: ALLEY.z1 - ALLEY.z0 + 0.2 }),
  put('passage', 'paving', 3.5, 0, 47, 0, { width: 6, depth: 18, height: 0.14, kerb: false, surface: 'brick' }),
  put('yard', 'paving', 0, 0, 57.2, 0, { width: 78, depth: 8, height: 0.1, kerb: false, surface: 'concrete' }),
  // Lamps
  ...[-24, 4, 27, 45].map((x, i) => put(`lamp_n${i}`, 'street_lamp', x, WALK, S - 4.5, 0, { height: 8, on: true })), ...[-33, -11, 17, 38].map((x, i) => put(`lamp_s${i}`, 'street_lamp', x, WALK, S + 4.5, 180, { height: 8, on: true })),
  ...[-30, -4, 14].flatMap((z, i) => [put(`lamp_w${i}`, 'street_lamp', ST.west + 4.5, WALK, z, 90, { height: 8, on: true }), put(`lamp_e${i}`, 'street_lamp', ST.east - 4.5, WALK, z, 270, { height: 8, on: true })]),
  put('signal0', 'traffic_light', ST.west + 5, 0.1, S - 5, 90), put('signal1', 'traffic_light', ST.east - 5, 0.1, S + 5, 270), put('signal2', 'traffic_light', ST.west - 5, 0.1, S + 5, 270), put('signal3', 'traffic_light', ST.east + 5, 0.1, S - 5, 90),
  // Along the kerbs
  put('bus', 'bus', 27, 0.03, S + 1.85, 90, { paint: 'red', lights: true, seed: 3 }), put('stop', 'bus_stop', 24, WALK, S + 6, 180, { lit: 1 }),
  ...([[-24, -1.95, 270], [-3, 1.95, 90], [27, -2, 270], [40.5, -1.9, 270], [-70, 1.9, 90], [39, 1.9, 90]] as const).map(([x, z, h], i) => put(`t${i}`, i === 3 ? 'van' : 'car', x, 0.045, S + z, h, i === 3 ? { paint: 'white', lights: true, seed: 5 } : { body: BODIES[(i * 2) % 5]!, paint: PAINTS[(i * 4) % 9]!, lights: true, seed: i + 3 })),
  put('taxi', 'car', ST.west - 1.8, 0.045, -10, 180, { body: 'sedan', paint: 'white', lights: true, seed: 6 }), put('t7', 'car', ST.east + 1.8, 0.045, -18, 0, { body: 'suv', paint: 'graphite', lights: true, seed: 7 }), put('t8', 'car', ST.east - 1.8, 0.045, 6, 180, { body: 'hatch', paint: 'white', lights: true, seed: 8 }),
  ...([[-37.2, 24.6], [-3, 24.4], [19, 24.4], [-19, 35.6], [21, 35.6]] as const).map(([x, z], i) => put(`bin${i}`, 'bin', x, WALK, z, i * 90, { kind: 'street' })),
  put('hydrant', 'hydrant', -29, WALK, 24.2), put('box0', 'utility_box', 17.6, WALK, 18.4, 180), put('bikes', 'bike_rack', -14, WALK, 20.2, 0, { hoops: 6, bikes: 0.7, seed: 4 }),
  ...([[-20, 21.4], [-16.6, 21.4]] as const).map(([x, z], i) => put(`bench${i}`, 'bench', x, WALK, z, 180)),
  ...row(6, (i) => put(`bollard${i}`, 'bollard', CX(4) - 0.4 + (i > 2 ? 17.6 : 0) + (i % 3) * 0.55, WALK, 18.4 + (i % 3) * 1.6, 0)),
  // Trees: a row on the forecourt, a grove on the plaza
  ...([[-26, 20.6], [-11, 20.4], [47.5, 13], [54, 2], [47.8, -12], [54.4, -20]] as const).map(([x, z], i) => put(`tree${i}`, 'tree_linden', x, WALK - 0.02, z, i * 67, { height: 9 }, { scale: 0.62 + (i % 3) * 0.08 })),
  ...([[49, 5.2, 80], [52.6, -6.4, 250]] as const).map(([x, z, h], i) => put(`plaza_bench${i}`, 'bench', x, WALK, z, h)),
  // The alley
  ...([[-26, -26.6, 2, 5], [-9, -18.6, 180, 7], [19, -26.4, 0, 8], [36, -18.8, 170, 4]] as const).map(([x, z, h, n], i) => put(`trash${i}`, 'trash_pile', x, 0.09, z, h, { bags: n, can: i % 2 === 0, seed: i + 2 })),
  ...([[-19.5, -26.5], [-18.2, -26.6], [6.5, -26.6], [28, -18.7], [29.2, -18.8]] as const).map(([x, z], i) => put(`wheelie${i}`, 'bin', x, 0.09, z, i < 3 ? 180 : 0, { kind: 'wheelie', color: ['#2f5a3a', '#37424a', '#2f5a3a', '#7a4a22', '#37424a'][i]! })),
  put('alley_van', 'van', 25.5, 0.08, -25.8, 88, { paint: 'white', seed: 5 }), put('box1', 'utility_box', -14, 0.1, -18.2, 0),
  put('alley_lamp0', 'street_lamp', -30, 0.1, -18.4, 180, { style: 'classic', on: true, height: 4.4 }), put('alley_lamp1', 'street_lamp', 12, 0.1, -27.2, 0, { style: 'classic', on: true, height: 4.4 }), put('alley_lamp2', 'street_lamp', 40, 0.1, -18.4, 180, { style: 'classic', on: true, height: 4.4 }),
  // The backyards and the way through: people live here, bulbs hang across
  ...([[-33.5, 59.4, 272, 1], [-25, 59.5, 90, 4], [16.5, 53.4, 270, 3], [23, 53.5, 91, 0], [30.5, 59.4, 88, 5]] as const).map(([x, z, h, i]) => put(`y${i}`, i === 3 ? 'van' : 'car', x, 0.075, z, h, i === 3 ? { paint: 'white', seed: 3 } : { body: BODIES[i % 6]!, paint: PAINTS[(i * 5 + 2) % 9]!, seed: (i % 5) + 2 })),
  ...([[-19.4, 0], [-18.2, 4], [-17, 0], [35, 0], [36.2, 4]] as const).map(([x, i]) => put(`yard_bin${x}`, 'bin', x, 0.075, 52.75, 0, { kind: 'wheelie', color: i ? '#7a4a22' : '#2f5a3a' })),
  ...([[-21.4, 52.9, 4, 2], [12, 59.8, 6, 5], [34, 59.6, 3, 4]] as const).map(([x, z, n, s], i) => put(`yard_trash${i}`, 'trash_pile', x, 0.075, z, i * 95, { bags: n, can: i === 2, seed: s })),
  put('yard_bikes', 'bike_rack', 7, 0.075, 59.6, 0, { hoops: 6, bikes: 0.7, seed: 4 }), put('yard_box', 'utility_box', -36.8, 0.075, 52.6, 0),
  put('yard_lamp0', 'street_lamp', -20.4, 0.075, 60.1, 0, { style: 'classic', on: true, height: 4.4 }), put('yard_lamp1', 'street_lamp', 19.4, 0.075, 60.1, 0, { style: 'classic', on: true, height: 4.4 }),
  ...([[-29, 6.4, 56.3, 8.6], [-4, 6.4, 57.2, 7], [11, 6.4, 56.3, 8.6], [27, 6.4, 56.3, 8.6]] as const).map(([x, y, z, len], i) => put(`yard_bulbs${i}`, 'parkade_bulbs', x, y, z, 90 + (i % 2 ? 9 : -9), { length: len })),
  ...row(3, (i) => put(`pass_bulbs${i}`, 'parkade_bulbs', 3.3, 5.1, 40.4 + i * 4.6, i % 2 ? 8 : -8, { length: 4.9, sag: 0.4 })),
];

// ───────── the town

type Side = 'n' | 'e' | 's' | 'w';
const house = (id: string, prefab: string, x: number, z: number, front: Side, params: PrefabParams): ObjectDef => put(id, prefab, x, 0, z, { n: 0, e: 90, s: 180, w: 270 }[front] + 180, params);
const DEPTH = (side: number): number => (side * 3.3 + 0.8) / 2;
/** Flats with the front in the plane `line`, whatever their depth. */
const flats = (id: string, front: Side, along: number, line: number, floors: number, bays: number, side: number, style: string, tint: string, lit: number, seed: number, more: PrefabParams = {}): ObjectDef => {
  const d = DEPTH(side), away = front === 's' || front === 'e' ? -d : d, ns = front === 'n' || front === 's';
  return house(id, 'apartment_block', ns ? along : line + away, ns ? line + away : along, front, { floors, bays, side_bays: side, style, color: tint, lit, scans: false, seed, ...more });
};
const office = (id: string, front: Side, along: number, line: number, floors: number, bays: number, side: number, tint: string, lit: number, seed: number): ObjectDef => {
  const d = side * 1.6, away = front === 's' || front === 'e' ? -d : d, ns = front === 'n' || front === 's';
  return house(id, 'office_block', ns ? along : line + away, ns ? line + away : along, front, { floors, bays, side_bays: side, style: 'ribbon', color: tint, lit, scans: false, seed });
};
const CREAM = '#e8d8bc', PALE = '#dcdad2', SAGE = '#bcc6b4', ROSE = '#d6b2a0', PLAIN = '#ffffff';
const town: ObjectDef[] = [
  // Across the street, shops on the ground floor
  flats('s0', 'n', -27.2, SHOPS, 6, 7, 4, 'brick', PLAIN, 0.42, 3, { balconies: false }), office('s1', 'n', -7.2, SHOPS, 9, 5, 5, '#e9e4da', 0.4, 4), flats('s2', 'n', 16.4, SHOPS, 5, 6, 4, 'old', CREAM, 0.45, 5, { balconies: false }),
  flats('s3', 'n', 33.8, SHOPS, 8, 4, 4, 'plaster', ROSE, 0.4, 6, { balconies: false }), office('s4', 'n', 49, SHOPS, 7, 5, 5, '#d9dcdc', 0.35, 7),
  // Behind the alley
  flats('n0', 's', -27, ALLEY.z0, 5, 7, 4, 'brick', PLAIN, 0.36, 8, { shops: false }), flats('n1', 's', -4, ALLEY.z0, 4, 6, 4, 'plaster', PALE, 0.4, 9, { shops: false, balconies: false }), flats('n2', 's', 19.4, ALLEY.z0, 6, 7, 4, 'brick', PLAIN, 0.36, 10, { shops: false }), flats('n3', 's', 42, ALLEY.z0, 5, 6, 4, 'panel', SAGE, 0.36, 11, { shops: false }),
  // West and east streets
  flats('w0', 'e', 10, -53.4, 6, 7, 4, 'old', CREAM, 0.42, 12), office('w1', 'e', -13, -53.4, 8, 6, 5, '#e6dfd2', 0.4, 13), flats('w2', 'e', -37, -53.4, 7, 7, 4, 'panel', PALE, 0.36, 14), flats('w3', 'e', 50, -53.4, 7, 7, 4, 'brick', PLAIN, 0.4, 15),
  flats('e0', 'w', 10, 70.4, 7, 7, 4, 'brick', PLAIN, 0.42, 16), office('e1', 'w', -13, 70.4, 10, 6, 5, '#dfe2e4', 0.4, 17), flats('e2', 'w', -37, 70.4, 6, 7, 4, 'plaster', ROSE, 0.36, 18), flats('e3', 'w', 50, 70.4, 6, 7, 4, 'panel', SAGE, 0.38, 19),
  // Ends of the views
  flats('b0', 'n', -10, 62, 7, 9, 4, 'panel', PALE, 0.36, 20, { shops: false }), flats('b1', 'n', 24, 62, 9, 9, 4, 'brick', PLAIN, 0.36, 21, { shops: false }), flats('b2', 'e', S, -98, 8, 8, 4, 'panel', PALE, 0.4, 22, { shops: false }),
  ...([[106, S, 22, 'w', 'stepped', 'blue'], [-66, -78, 26, 's', 'box', 'bronze'], [-14, -72, 17, 's', 'box', 'green'], [28, -84, 31, 's', 'stepped', 'blue'], [98, -62, 24, 'w', 'box', 'clear'], [-104, -30, 19, 'e', 'box', 'green'], [-92, 86, 23, 'n', 'stepped', 'bronze'], [58, 98, 28, 'n', 'box', 'blue'], [98, 82, 18, 'w', 'box', 'green']] as const)
    .map(([x, z, floors, front, shape, glass], i) => house(`sky${i}`, 'glass_tower', x, z, front, { floors, shape, glass, width: 24 + (i % 3) * 3, lit: 0.45, mast: i % 2 === 0, seed: i + 2 })),
  put('ad0', 'billboard', 16.4, 3.9 + 4 * 3 + 0.4, SHOPS + 3, 0, { width: 12, poster: 7, mount: 'roof', lit: 1 }, { rot: [0, 180, 0] }), put('ad1', 'billboard', -27, 3.3 + 4 * 3 + 0.4, ALLEY.z0 - 3, 0, { width: 10, poster: 4, mount: 'roof', lit: 1 }),
];

// ───────── courses

const led = (id: string, x: number, y: number, z: number, heading: number, w: number, h: number, tint: string, tint2: string, raise = 0.3): ObjectDef => put(id, 'gate_led_rect', x, y, z, heading, { width: w, height: h, raise, color: tint, color2: tint2, pattern: 'chase' });
const START = -12, gates: ObjectDef[] = [
  led('start', START, 0.05, S, 90, 4.4, 3, '#2fdcff', '#1240ff'), led('g_roof', 2, Y(ROOF), 9.6, 90, 3.6, 2.6, '#ff2f86', '#7a18ff'), led('g_west', ST.west, 0.05, 4, 180, 4.4, 3, '#ffab24', '#ff3f2c'),
  led('g_court', -14, 0.1, 56.8, 270, 3.6, 2.8, '#a05cff', '#2f3cff'), led('g_alley', 34, 0.09, -23, 270, 3.4, 2.6, '#3dff92', '#0a9c6a'), led('g_plaza', 51, WALK, 6, 0, 3.6, 2.8, '#a05cff', '#2f3cff'), led('g_alley2', -24, 0.09, -23, 270, 3.4, 2.6, '#3dff92', '#0a9c6a'),
];
const hole = (x: number, y: number, z: number, heading: number, w: number, h: number, kind?: GateDef['kind']): GateDef => ({ pos: [x, y, z], rot: [0, -heading, 0], size: [w, h], ...(kind ? { kind } : {}) });
const down = (x: number, y: number, z: number, heading: number, w: number, d: number): GateDef => ({ pos: [x, y, z], rot: [-90, -heading, 0], size: [w, d], kind: 'dive' });
const spiral = (f: number, deg: number): GateDef => ({ pos: lane(f, deg, 1.75, 7.25), rot: [0, -deg, 0], size: [4.6, 2.9] });

/** Street, spiral, across deck 3, over the roof and down the atrium. */
const courseDecks: GateDef[] = [
  { object: 'start' }, hole(CX(5) + 4, 2, Z1, 0, 7, 3), spiral(0, 90), spiral(0, 270), spiral(1, 90), spiral(1, 270),
  hole(X0, Y(2) + 2.2, -AISLE - 2, 270, 8, 2), { object: 'g_roof' }, down(-15.5, Y(ROOF) + 0.6, 0, 270, 13, 8), hole(X0, 1.9, 0, 270, 9, 3), { object: 'g_west' },
];
const lineDecks: Vec3[] = [
  [1, 2.1, S - 0.4], [HX - 11.5, 1.9, 6], lane(0, 40), lane(0, 135), lane(0, 180), lane(0, 225), lane(0, 315), lane(1, 0), lane(1, 45), lane(1, 135), lane(1, 180), lane(1, 225), lane(1, 315),
  [X1 - 1, Y(2) + 1.8, -5], [8, Y(2) + 1.8, -AISLE], [-14, Y(2) + 1.8, -AISLE - 0.4], [-44, 15, -8], [-44, 21, 4], [-26, 23, 9.4], [12, 22.5, 7.6], [13, 23, 0.4], [2, 23, 0],
];
/** Around the block at street level: plaza, alley, across the ground floor, the passage and the backyards. */
const courseBlock: GateDef[] = [
  { object: 'start' }, { object: 'g_plaza' }, { object: 'g_alley' }, hole(CX(3) + 4, 2, Z0, 180, 7, 3), hole(3.3, 2.1, SHOPS + 1, 180, 4.4, 3.6), { object: 'g_court' },
];
const lineBlock: Vec3[] = [[28, 3, S - 2.6], [46, 2.8, 22], [50, 2.6, -14], [9, 2.4, -22.6], [-3, 2, 2], [0, 2.2, 27], [3.4, 2.1, 49], [-38, 2.6, 55.5], [-45, 2.8, 42]];
/** From the roof into the crown, up the shaft and down the alley. */
const courseCrown: GateDef[] = [
  { object: 'g_roof' }, down(HX, CROWN, HZ, 90, 8.4, 8.4), hole(X1 - 0.3, 1.9, 0, 270, 9, 3), { ...down(12, Y(3) + 0.4, 0, 90, 6.6, 8), rot: [90, -270, 0] }, { object: 'g_alley' }, { object: 'g_alley2' }, { object: 'g_west' }, { object: 'start', kind: 'finish' },
];
const lineCrown: Vec3[] = [[-12, 22, 9.6], [18, 25.5, 6.5], [HX, 14, HZ], [HX - 2, 4.5, HZ], [13.4, 5, 0], [12.4, 22, -0.5], [19, 26, -8], [37, 20, -16.5], [44, 12, -20], [45, 4.5, -22.6]];

const spot = (en: string, tr: string, pos: Vec3, heading: number, pitch = -6) => ({ name: L(en, tr), pos, yaw: -heading, pitch });

const map: MapDef = {
  version: 1, id: 'parkade', name: L('Parkade', 'Kat Otoparkı'), author: 'AIRMODE',
  blurb: L('Rain has just stopped and the neon is on. Wind up the spiral ramp, rip a deck between parked cars, dive the light well from the roof and come out on a street that shines like glass.', 'Yağmur yeni dindi, neonlar yandı. Spiral rampadan döne döne çık, park etmiş arabaların arasından katı baştan sona geç, çatıdan ışıklığa dal ve cam gibi parlayan sokağa fırla.'),
  category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['city', 'neon', 'dusk', 'dive', 'gaps', 'indoor'],
  env: {
    sky: 'dusk', sky_rotation: 200, exposure: -0.45, ambient_intensity: 0.8, fog: { density: 0.0017, height_falloff: 0.015 }, wetness: 0.56, bloom: 1.15, grade: { contrast: 1.1, saturation: 1.14 },
    wind: { x: -0.9, z: 0.5, turbulence: 0.1, gust: 0.2 }, temperature_c: 14, ambience: ['city', 'night'],
  },
  terrain: { size: 360, resolution: 129, horizon: 'city', ops: [{ op: 'flat', height: -0.06 }], layers: [{ texture: 'clean_asphalt', grass: 0, cover: 'none', tint: '#b9bdc2' }] },
  objects: [...building, ...parked(), ...roof, ...streets, ...town, ...gates],
  scatter: [
    // Backyards, seen from above
    ...([[50, 66, 8, 12], [-36, 74, 9, 8], [-8, -53, 40, 6], [-80, -8, 6, 34], [95, 8, 6, 30], [-78, 58, 6, 14], [92, 52, 5, 12]] as const).map(([x, z, hx, hz], i) => ({ items: [{ prefab: 'tree_linden', weight: 2, params: { height: 9 } }, { prefab: 'tree_birch', weight: 1, params: { height: 9 } }], count: i === 2 ? 16 : 9, seed: 20 + i, area: { shape: 'rect' as const, x, z, hx, hz }, scale: [0.7, 1.05] as [number, number], min_distance: 5, cluster: 0.3 })),
  ],
  spawns: [
    // Free flight begins on the crossing in the east with the spiral in front, races on the straight in front of the start gate
    { pos: [62.5, 0.06, S + 3.4], yaw: 62 },
    { pos: [-34, 0.06, S + 0.6], yaw: -90 },
    { pos: [CX(1) + 1.8, Y(ROOF) + 0.05, 9.6], yaw: -90 },
    { pos: [CX(0) + 3, Y(2) + 0.05, AISLE], yaw: -90 },
    { pos: [51, WALK + 0.03, 18], yaw: 0 },
  ],
  courses: [
    { id: 'decks', name: L('Deck by deck', 'Kat kat'), kind: 'race', laps: 2, gates: courseDecks, line: lineDecks, medals: { bronze: 92.5, silver: 69.5, gold: 57.6, author: 51.4 }, drone: 'race-5' },
    { id: 'block', name: L('Round the block', 'Blok turu'), kind: 'race', laps: 3, gates: courseBlock, line: lineBlock, medals: { bronze: 83.5, silver: 63, gold: 52, author: 46.4 }, drone: 'race-5' },
    { id: 'crown', name: L('Crown dive', 'Taç dalışı'), kind: 'freestyle_line', laps: 1, gates: courseCrown, line: lineCrown, medals: { bronze: 29.5, silver: 22, gold: 18.2, author: 16.3 }, drone: 'vanta-5-freestyle' },
  ],
  spots: [
    spot('Neon street', 'Neon sokak', [-37, 2.2, S - 1.5], 86, 6),
    spot('Eye of the spiral', 'Spiralin gözü', [HX, CROWN + 5, HZ + 0.4], 0, -84),
    spot('Atrium', 'Işıklık', [CX(3) + 3, Y(ROOF) + 4, 0], 270, -40),
    spot('Deck three', 'Üçüncü kat', [CX(1), Y(2) + 1.8, AISLE], 90, -2),
    spot('Shaft up', 'Dar ışıklık', [12, 2, 0], 270, 70),
    spot('Back alley', 'Arka sokak', [44, 2.4, -23], 270, 0),
    spot('Club on the roof', 'Çatıdaki kulüp', [CX(3), Y(ROOF) + 2.4, -7], 288, -8),
    spot('The passage', 'Pasaj', [3.5, 2.2, 54], 0, 4),
  ],
  bounds: { radius: 84, ceiling: 70 },
  // Two layers of probes in every storey
  probe: { min: [-37, -0.85, -28], max: [47, 25.15, 38], cell: 2 },
  drone: 'vanta-5-freestyle',
  thumb: { pos: [57, 2.4, 32], yaw: 71, pitch: 9.5, fov: 84 },
};
export default map;
