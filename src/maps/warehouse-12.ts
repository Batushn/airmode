// Warehouse 12: a distribution hall on a weekend. The sun comes through the rooflights and stands in the dust, high racking in the west, a spiral conveyor
// under the open smoke hatch in the middle, a pick mezzanine in the east, twenty dock bays to the south. Drawing in warehouse-12/plan.ts, pieces in prefabs.ts.
import { L } from '../core/i18n';
import type { GateDef, MapDef, ObjectDef, PrefabParams, Vec3 } from '../core/types';
import { AISLES, COLUMNS, CUT, DOCKS, dockX, HATCH, MEZZ, RACK, RACK_L, RIDGE, ROWS, SPIRAL, STREET, SUN, TRUSSES, YARD, Z } from './warehouse-12/plan';
import './warehouse-12/prefabs';

/** Compass heading instead of yaw: 0 = north = -Z, 90 = east = +X. */
const put = (id: string, prefab: string, x: number, y: number, z: number, heading = 0, params?: PrefabParams, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos: [x, y, z], rot: [0, -heading, 0], ...(params ? { params } : {}), ...more });
const row = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
function rng(seed: number): () => number {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const M = MEZZ.y;

// ───────── the building

const hall: ObjectDef[] = [
  ...(['roof', 'floor', 'north', 'west', 'east'] as const).map((part) => put(`shell_${part}`, 'w12_shell', 0, 0, 0, 0, { part })),
  ...COLUMNS.z.map((z, i) => put(`girder${i}`, 'w12_shell', 0, 0, z, 0, { part: 'girder' })),
  ...TRUSSES.map((x, i) => put(`truss${i}`, 'w12_truss', x, 0, 0, 0, { columns: COLUMNS.x.includes(x) })),
  ...DOCKS.map((kind, i) => put(`dock${i}`, 'w12_dock', dockX(i), 0, Z, 0, { kind, n: i + 1 })),
  put('paint', 'w12_paint', 0, 0, 0), put('paint_y', 'w12_paint', 0, 0, 0, 0, { yard: true }), put('shafts', 'w12_shafts', 0, 0, 0),
  // Lamps over the aisles, over the street and above the mezzanine; those in the plaza are off, the sun does it
  ...[-24, ...AISLES].flatMap((z, i) => [-39, -28, -17].map((x, j) => put(`lamp_a${i}${j}`, 'w12_lamp', x, 11.2, z, 0, { drop: 1.2 }))),
  ...[-44, -33, -22, -11, 0, 11, 22, 33, 44].map((x, i) => put(`lamp_s${i}`, 'w12_lamp', x, 11.2, STREET - 1.4, 0, { drop: 1.2, power: i % 4 === 2 ? 0 : 90 })),
  ...[20, 30, 40].flatMap((x, i) => [-21, -11, -1].map((z, j) => put(`lamp_m${i}${j}`, 'w12_lamp', x, 11.2, z, 0, { drop: 1.2, tone: '#fff0d8' }))),
];

// ───────── storage

const racks: ObjectDef[] = [
  ...ROWS.flatMap((z, r) => row(RACK.modules, (m) => put(`rack${r}${m}`, 'w12_rack', RACK.x0 + (m + 0.5) * RACK_L, 0, z, 0, { cut: m === CUT.module, end: m === 0 ? 'west' : m === RACK.modules - 1 ? 'east' : 'none', seed: 1 + ((r * 3 + m * 5) % 4) }))),
  ...row(RACK.modules, (m) => put(`rackn${m}`, 'w12_rack', RACK.x0 + (m + 0.5) * RACK_L, 0, -Z + 0.95, 0, { double: false, end: m === 0 ? 'west' : m === 2 ? 'east' : 'none', seed: 5 + m })),
  ...[-24, ...AISLES].flatMap((z, i) => [RACK.x0, RACK.x0 + 3 * RACK_L].map((x, s) => put(`aisle${i}${s}`, 'w12_aisle', x, 6.9, i ? z : -24.5, 90, { n: i + 1 }))),
];

// ───────── the plaza: spiral, belts, sorter

const plaza: ObjectDef[] = [
  put('spiral', 'w12_spiral', 0, 0, 0, 0),
  put('feed', 'w12_incline', MEZZ.x0 + 1.2, 0, 0, 270, { run: MEZZ.x0 + 1.2 - 2.9, y0: M + 0.95, y1: SPIRAL.top + 0.2, legs: 0, hang: true, count: 5 }),
  put('outfeed', 'w12_incline', 0.6, 0, SPIRAL.ro - 0.55, 180, { run: 9.4, y0: SPIRAL.low + 0.1, y1: 1.05, legs: 2, at: 0.4, count: 4, seed: 3 }),
  put('sorter', 'belt_conveyor', 0.6, 0, 12.6, 90, { length: 17, width: 0.8, height: 0.86, parcels: 9, speed: 0.7, color: '#b3261c' }),
  put('forklift0', 'forklift', -8.2, 0, -12.4, 208, { lift: 1.4, load: true }), put('forklift1', 'forklift', 8.6, 0, 22.7, 84, { lift: 0.15, seed: 2 }),
  ...([[-9, -24.6, 3, 5], [-6.4, -24.4, 4, 4], [-3.4, -24.8, 2, 5], [6.2, -24.5, 4, 5], [8.8, -24.6, 3, 3], [-9.4, -20.2, 2, 4]] as const).map(([x, z, count, layers], i) => put(`north${i}`, 'w12_lot', x, 0, z, 0, { count, layers, seed: 2 + (i % 4) })),
  put('empties0', 'pallet_stack', 6.8, 0, -20.6, 0, { count: 2, layers: 11, seed: 4 }), put('empties1', 'pallet_stack', -8.4, 0, 9.6, 90, { count: 1, layers: 12, seed: 6 }),
  put('drum', 'cable_drum', 9.6, 0, -17, 60, { radius: 0.7, count: 2 }), put('boxes0', 'moving_boxes', 3.6, 0, 9.7, 30, { count: 6, seed: 3 }),
];

// ───────── mezzanine and packing hall below it

const mezz: ObjectDef[] = [
  put('mezz', 'w12_mezz', 0, 0, 0), put('office', 'w12_office', 39.9, M, -20.8, 0),
  put('main_belt', 'belt_conveyor', 29.6, M, 0, 270, { length: 24, width: 0.8, height: 0.9, parcels: 10, speed: 0.7, color: '#b3261c', seed: 2 }, { rot: [0, 180, 0] }),
  ...row(4, (i) => put(`shelf${i}`, 'w12_shelf', 26, M, -24.4 + i * 2.5, 0, { length: 15, seed: 1 + (i % 2) })),
  put('mz_table0', 'workbench', 41.6, M, -5, 270, { w: 2, fpv: true, lit: 1, seed: 2 }), put('mz_boxes', 'moving_boxes', 19.2, M, -4.6, 60, { count: 6, seed: 5 }), put('mz_lot', 'w12_lot', 40.8, M, -9.8, 0, { count: 2, layers: 3, seed: 5 }),
  // Below: packing lines, consumables, drinks
  ...[-23.4, -19.4].flatMap((z, i) => row(3, (j) => put(`pack${i}${j}`, 'workbench', 20.4 + j * 7, 0, z, i ? 180 : 0, { w: 2.4, fpv: false, lit: 1, seed: 3 + ((i + j) % 3) }))),
  ...([[41.6, -22, 4, 4], [38.6, -22.4, 3, 5], [41.4, -13, 3, 3], [38.2, -6.8, 2, 4], [18.6, -14, 2, 3]] as const).map(([x, z, count, layers], i) => put(`below${i}`, 'w12_lot', x, 0, z, 0, { count, layers, seed: 1 + (i % 4) })),
  ...([[17.9, 4, 4], [19.4, 4, 3], [20.9, 3, 5], [31.4, 4, 5], [32.9, 4, 4], [34.4, 3, 3], [35.8, 4, 2]] as const).map(([x, count, layers], i) => put(`lane_u${i}`, 'w12_lot', x, 0, -8.9 + (i % 2) * 0.12, 0, { count: Math.min(count, 3), layers: Math.min(layers, 5), seed: 1 + ((i * 3) % 4) })),
  put('pack_belt', 'belt_conveyor', 28, 0, -16.4, 90, { length: 18, width: 0.6, height: 0.8, parcels: 7, speed: 0.4, color: '#2e6a70', seed: 4 }, { rot: [0, 0, 0] }),
  put('vending', 'vending_machine', 48.9, 0, -20, 270), put('cooler', 'water_cooler', 48.9, 0, -18.6, 270), put('forklift2', 'forklift', 48, 0, -25, 180, { lift: 0.1, seed: 3 }), put('forklift3', 'forklift', 45.8, 0, -25, 180, { lift: 0.1, seed: 4 }),
  put('stage0', 'w12_lot', 24.6, 0, 7.6, 90, { count: 4, layers: 4, seed: 3 }), put('stage1', 'w12_lot', 31.6, 0, 7.6, 90, { count: 4, layers: 5, seed: 2 }), put('stage2', 'pallet_stack', 39.4, 0, 7.4, 0, { count: 3, layers: 9, seed: 3 }),
];

// ───────── goods in front of the doors, the club in the corner

function staging(): ObjectDef[] {
  const r = rng(12), out: ObjectDef[] = [];
  DOCKS.forEach((kind, i) => {
    if (kind === 'open' || kind === 'gate') return;
    for (const dx of kind === 'wall' ? [-1.3, 0.1, 1.5] : [-1.25, 0.35]) if (r() < 0.72) out.push(put(`lane${out.length}`, 'w12_lot', dockX(i) + dx, 0, 25.6 - r() * 0.4, 0, { count: 2 + Math.floor(r() * 2), layers: 2 + Math.floor(r() * 4), seed: 1 + Math.floor(r() * 4) }));
  });
  return out;
}
const club: ObjectDef[] = [
  put('tent_table', 'gear_table', -47.6, 0, 24.2, 90, { width: 1.83, seed: 3 }), put('pad', 'pad_launch', 19.5, 0.003, STREET, 0, { diameter: 1.2 }), put('stand', 'drones', -46.2, 0, 21.8, 40, { kind: 'five' }),
  put('board', 'scoreboard', -49.4, 5.2, 19, 90, { width: 5, height: 1.5, brightness: 1.1 }),
  ...[-13.2, -13.2, 13.4, 13.4].map((x, i) => put(`cone${i}`, 'cone', x, 0, [11.2, 15.2, 11.4, 15.4][i]!, 0, { height: 0.75 })),
];

// ───────── yard and neighbours

const yard: ObjectDef[] = [
  ...DOCKS.flatMap((kind, i) => (kind === 'shut' && i % 3 !== 0 ? [put(`truck${i}`, 'truck', dockX(i), YARD, Z + 6.2, 180, { kind: 'box', paint: (['white', 'red', 'white', 'blue', 'silver'] as const)[i % 5]!, seed: i + 1 })] : [])),
  put('shed_s', 'w12_shed', -14, YARD, 92, 0, { length: 92, width: 36, height: 11, color: '#c0c6c6', band: '#27588c', seed: 2 }), put('shed_se', 'w12_shed', 74, YARD, 88, 0, { length: 60, width: 30, height: 9, color: '#8f9a92', band: '#c79a1c', seed: 3 }),
  put('shed_n', 'w12_shed', -8, YARD, -62, 0, { length: 110, width: 34, height: 10, color: '#a4adb0', band: '#2e6a70', seed: 4 }), put('shed_w', 'w12_shed', -94, YARD, -6, 90, { length: 80, width: 36, height: 12, color: '#d2d4cf', band: '#b3261c', seed: 5 }),
  put('shed_e', 'w12_shed', 96, YARD, -14, 90, { length: 90, width: 34, height: 9.5, color: '#9aa6ab', band: '#51595e', seed: 6 }),
  ...([[-36, 62, 90, 4], [-20, 62, 90, 5], [20, 63, 90, 4]] as const).map(([x, z, h, seed], i) => put(`boxes_y${i}`, 'container_stack', x, YARD, z, h - 90, { cols: 3, rows: 1, tiers: 2 + (i % 2), length: 12, gaps: 0.2, seed })),
  put('fence_s0', 'chainlink_fence', -36, YARD, 67, 0, { panels: 24, height: 2.4, holes: 0 }), put('fence_s1', 'chainlink_fence', 36, YARD, 67, 0, { panels: 24, height: 2.4, holes: 0 }),
  ...[-42, -14, 14, 42].map((x, i) => put(`mast${i}`, 'street_lamp', x, YARD, 58, 0, { style: 'double', height: 10 })),
  ...([[-66, 34], [-64, 52], [66, 36], [63, 56], [-60, -40], [62, -44], [70, 8]] as const).map(([x, z], i) => put(`tree${i}`, 'tree_linden', x, YARD - 0.05, z, i * 71, { height: 11, variant: 1 + (i % 3) })),
  ...[-30, -10, 12, 32].flatMap((x, i) => [put(`ac${i}`, 'roof_ac', x + 4, RIDGE - 1.86, -18, 0, { count: 2 })]), ...[-34, -14, 16, 36].map((x, i) => put(`vent${i}`, 'roof_vent', x, RIDGE - 0.1, 0.9, 0, { kind: i % 2 ? 'turbine' : 'mushroom' })),
  put('gen', 'site_cabin', 56, YARD, 38, 90, { levels: 1, count: 2 }), put('skip0', 'skip', -56, YARD, 32, 80, { full: true }), put('bikes', 'bike_rack', 55.6, YARD, 30, 90, { hoops: 5, bikes: 0.6 }),
  ...[-52.6, 52.8].flatMap((x, i) => [0, 1].map((j) => put(`bol${i}${j}`, 'bollard', x, YARD, 27 - j * 2, 0))),
];

// ───────── courses

const tape = (id: string, x: number, y: number, z: number, heading: number, params: PrefabParams): ObjectDef => put(id, 'w12_gate', x, y, z, heading, params);
const UNDER = 1.5, OVER = -12.6;
const gates: ObjectDef[] = [
  put('start', 'finish_arch', 6, 0, STREET, 270, { width: 5, height: 3.3, sponsor: 'halyard', lights: true }),
  tape('g_west', -36, 0, STREET - 0.2, 270, { width: 3, height: 2.4, number: 1 }),
  tape('g_aisle1', -41.6, 0, 6, 90, { width: 2.5, height: 2.3, number: 2 }),
  tape('g_hop', 0.6, 0, 7, 90, { width: 2.8, height: 2.2, raise: 3.5, number: 3, mount: 'hang', chain: 3.8 }),
  tape('g_under', MEZZ.x0 - 0.9, 0, UNDER, 90, { width: 3, height: 2.6, number: 4 }),
  tape('g_mezz', 20.4, M, OVER, 270, { width: 3, height: 2.3, number: 5 }),
  tape('g_aisle2', -14.6, 0, -18, 270, { width: 2.5, height: 2.3, number: 6 }),
  tape('g_turn', -47.4, 0, -12, 180, { width: 3, height: 2.4, number: 7 }),
  tape('g_aisle3', -41.6, 0, -6, 90, { width: 2.5, height: 2.3, number: 8 }),
  tape('g_orbit', 8.9, 0, -2, 180, { width: 2.8, height: 2.4, number: 9 }),
];
const hole = (x: number, y: number, z: number, heading: number, w: number, h: number, kind?: GateDef['kind']): GateDef => ({ pos: [x, y, z], rot: [0, -heading, 0], size: [w, h], ...(kind ? { kind } : {}) });
const down = (x: number, y: number, z: number, heading: number, w: number, d: number): GateDef => ({ pos: [x, y, z], rot: [-90, -heading, 0], size: [w, d], kind: 'dive' });

/** Docks, two aisles, over the outfeed, under the mezzanine and back over it, then half way round the spiral. */
const courseRound: GateDef[] = [
  { object: 'start' }, { object: 'g_west' }, { object: 'g_aisle1' }, { object: 'g_hop' }, { object: 'g_under' }, { object: 'g_mezz' }, { object: 'g_aisle2' }, { object: 'g_turn' }, { object: 'g_aisle3' }, { object: 'g_orbit' },
];
const lineRound: Vec3[] = [
  [-20, 1.8, STREET], [-43, 2, 18], [-47.2, 2, 12], [-46.6, 1.8, 7], [-28, 1.7, 6], [-13, 2, 6], [8.6, 3.4, 4.2], [30, 1.8, UNDER], [43, 2, UNDER - 0.2], [47.2, 3.6, -4], [44.6, 6.4, -11.6], [32, 6.4, OVER], [10, 5.4, -14.6], [-4, 2.6, -17.4],
  [-30, 1.7, -18], [-45.4, 1.8, -17.2], [-45.6, 1.8, -6.8], [-28, 1.7, -6], [-13, 1.9, -6], [-2, 2.2, -7.2], [6.6, 2.2, -6.2], [9.4, 1.9, 6], [8.6, 1.9, 14.6],
];
/** Through the cross cut, out of a dock door, over the roof, down the hatch and the spiral, home over the racks. */
const DOOR = 12, BACK = 7;
const courseHatch: GateDef[] = [
  { object: 'rack51' }, { object: 'rack01' }, hole(-12, 2, -24.2, 90, 3.6, 3.2), hole(dockX(DOOR), 1.7, Z, 180, 3.1, 3.2), down(0, RIDGE + 0.4, 0, 0, HATCH * 2, HATCH * 2), down(0, SPIRAL.top + 0.6, 0, 0, SPIRAL.ri * 2 - 0.1, SPIRAL.ri * 2 - 0.1),
  hole(-SPIRAL.leg * 0.72, 1.5, 0, 270, 4.4, 2.9), hole(-47.4, 5, -3, 0, 4.4, 4), hole(-35, 9.5, -6, 90, 3.6, 2.2), hole(-15, 9.5, -6, 90, 3.6, 2.2), hole(dockX(BACK), 1.7, Z, 180, 3.1, 3.2, 'finish'),
];
const lineHatch: Vec3[] = [
  [CUT.x, 1.8, 19], [CUT.x, 1.8, 0], [CUT.x + 0.4, 1.9, -22.4], [-26.4, 1.9, -24.4], [-19, 2, -24.4], [2, 2.2, -19], [10.6, 2.3, -8], [11.8, 2.3, 4], [dockX(DOOR), 1.9, 16], [dockX(DOOR), 3, 36], [11, 13, 41], [5, 21, 30], [0.6, 22, 8], [0, 19, 0.6], [0, 5, 0], [-1, 1.7, 0],
  [-14, 1.8, 0], [-30, 1.8, 0], [-44, 2.6, 0], [-45.4, 8.6, -5.9], [-25, 9.5, -6], [-6, 9, -5.4], [-1, 7.6, 7], [-7, 4, 16],
];

const spot = (en: string, tr: string, pos: Vec3, heading: number, pitch = -4) => ({ name: L(en, tr), pos, yaw: -heading, pitch });

const map: MapDef = {
  version: 1, id: 'warehouse-12', name: L('Warehouse 12', 'Depo 12'), author: 'AIRMODE',
  blurb: L('Weekend shift: only the belts are running. Thread the racking, duck under the mezzanine, then climb out of a dock door and drop through the roof hatch into the core of the spiral.', 'Hafta sonu vardiyası: çalışan sadece bantlar. Rafların arasından geç, asma katın altına dal, sonra rampa kapısından çıkıp çatı kapağından spiralin ortasına bırak kendini.'),
  category: 'indoor', scale: 'normal', difficulty: 3, tags: ['indoor', 'warehouse', 'race', 'gaps', 'dive', 'tight'],
  env: {
    sky: 'overcast', sky_rotation: 30, exposure: 1.5, floodlight: { elevation: SUN.elevation, azimuth: SUN.azimuth, lux: 15000, radius: 900, color: '#fff0d8' },
    fog: { density: 0.0016, height_falloff: 0.01 }, grade: { contrast: 1.1, saturation: 1.06, temperature: 0.02 }, bloom: 0.8,
    wind: { x: 0.2, z: -0.4, turbulence: 0.03, gust: 0.05 }, temperature_c: 16, ambience: ['industrial', 'indoor'],
  },
  terrain: { size: 420, resolution: 129, horizon: 'city', ops: [{ op: 'flat', height: YARD + 0.5 }, { op: 'mask_rect', x: 0, z: 15, hx: 116, hz: 98, falloff: 6, target: YARD }],
    layers: [{ texture: 'clean_asphalt', grass: 0, cover: 'none', tint: '#d6d8d7' }, { texture: 'sparse_grass', height: [YARD + 0.12, YARD + 0.3, 90, 100], noise: 0, grass: 0, cover: 'dry', tint: '#c8dcc4' }] },
  objects: [...hall, ...racks, ...plaza, ...mezz, ...staging(), ...club, ...yard, ...gates],
  scatter: [
    // Tree belt around the estate, seen from the roof
    ...([[0, -98, 120, 9, 26], [0, 130, 120, 9, 26], [-130, 15, 9, 100, 20], [130, 15, 9, 100, 20]] as const).map(([x, z, hx, hz, count], i) => ({ items: [{ prefab: 'tree_linden', weight: 2, params: { height: 11 } }, { prefab: 'tree_birch', weight: 1, params: { height: 10 } }], count, seed: 31 + i, area: { shape: 'rect' as const, x, z, hx, hz }, scale: [0.75, 1.15] as [number, number], min_distance: 6, cluster: 0.3 })),
  ],
  spawns: [
    { pos: [19.5, 0.03, STREET], yaw: 90 },
    { pos: [CUT.x, 0.03, 22.6], yaw: 0 },
    { pos: [0, 0.03, -14], yaw: 180 },
    { pos: [24, M + 0.03, -8.6], yaw: 90 },
  ],
  courses: [
    { id: 'round', name: L('Weekend shift', 'Depo turu'), kind: 'race', laps: 3, gates: courseRound, line: lineRound, medals: { bronze: 133, silver: 100, gold: 82.7, author: 73.8 }, drone: 'race-5' },
    { id: 'hatch', name: L('Down the hatch', 'Kapaktan aşağı'), kind: 'freestyle_line', laps: 1, gates: courseHatch, line: lineHatch, medals: { bronze: 45, silver: 33.5, gold: 27.8, author: 24.8 }, drone: 'vanta-5-freestyle' },
  ],
  spots: [
    spot('Spiral core', 'Spiralin gözü', [0, RIDGE + 5, 0.5], 0, -84),
    spot('Cross cut', 'Raf tüneli', [CUT.x, 1.8, 14.4], 0, 0),
    spot('Aisle C', 'C koridoru', [-10.5, 2.2, -12], 270, 2),
    spot('Over the racks', 'Rafların üstü', [-10, 9.3, -12], 270, -4),
    spot('Hoist well', 'Yük kuyusu', [26.5, 1.8, -3.5], 0, 70),
    spot('Mezzanine', 'Asma kat', [42.5, 6.4, -12.6], 270, -4),
    spot('Dock street', 'Rampa yolu', [40, 2.6, 19], 270, 0),
    spot('Roof', 'Çatı', [-24, 17, 20], 60, -16),
  ],
  bounds: { radius: 78, ceiling: 36 },
  probe: { min: [-49.6, 0.3, -27.6], max: [49.6, 13.8, 27.6], cell: 2 },
  drone: 'vanta-5-freestyle',
  thumb: { pos: [-11, 2.4, 18.5], yaw: -38, pitch: 8, fov: 74 },
};
export default map;
