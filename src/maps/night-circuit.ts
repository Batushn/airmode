// Night Circuit: a small stadium under floodlights. The track crosses the pitch, dives into the concourse under the main stand, comes out of the
// players' tunnel and drops through a tilted halo that hangs in a crown of truss arches.
import { L } from '../core/i18n';
import type { GateDef, MapDef, ObjectDef, PrefabParams, Vec3 } from '../core/types';
import { ARCH, CONCOURSE, EAST, FRONT, GRID, groundPaint, PITCH, SCREEN, SIZE, WEST, type XZ } from './night-circuit/plan';
import './night-circuit/prefabs';

/** Compass heading instead of yaw. */
const put = (id: string, prefab: string, at: XZ, heading = 0, params?: PrefabParams, y = 0, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos: [at[0], y, at[1]], rot: [0, -heading, 0], ...(params ? { params } : {}), ...more });
const row = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
const seeded = (seed: number): (() => number) => { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const rnd = seeded(8), jitter = (a: number): number => (rnd() - 0.5) * 2 * a;

const ORANGE = '#ff7a1f', AMBER = '#ffb23a', CYAN = '#19c8ff', BLUE = '#1a4dff', PINK = '#ff2f8e', VIOLET = '#7a2bff', GREEN = '#38ff7a', INK = '#14181d', WHITE = '#f2f1ec';
const TEAMS = [['#f26a1b', INK, 'airmode'], ['#12459c', WHITE, 'nordprop'], ['#f2c21a', INK, 'kestrix'], ['#0c5f4c', WHITE, 'volterra'], ['#c8202f', WHITE, 'signal9'], ['#7a1f6e', WHITE, 'gyrello'], ['#e9e4d6', INK, 'halyard'], ['#1d7f8c', WHITE, 'poyraz']] as const;
/** Where the running picture begins on the i-th board of a row, `step` metres apart. */
const strip = (i: number, step: number): number => (((i * step) % 24) + 24) % 24;
const team = (i: number): { color: string; accent: string; sponsor: string } => { const [color, accent, sponsor] = TEAMS[i % TEAMS.length]!; return { color, accent, sponsor }; };

// ───────── the race course, colours change from orange at the start over blue and pink to green before the finish

const led = (color: string, color2: string, pattern = 'chase'): PrefabParams => ({ color, color2, pattern, brightness: 1.7 });
const course: ObjectDef[] = [
  put('arch', 'finish_arch', ARCH, 0, { width: 9, height: 4, color: INK, accent: '#f26a1b', sponsor: 'airmode', lights: true }),
  put('podium', 'start_podium', GRID, 0, { count: 6, tilt: 30 }),
  put('g2', 'gate_led_rect', [-12, 17], 334, { width: 2.6, height: 2.1, raise: 0.5, ...led(ORANGE, '#ff3a0a') }),
  put('g3', 'gate_led_hex', [-16.5, -5], 0, { size: 2.5, raise: 0.4, ...led(AMBER, ORANGE, 'duo') }),
  put('g4', 'gate_led_rect', [-6, -27], 52, { width: 2.4, height: 2, raise: 0.9, ...led(CYAN, BLUE) }),
  put('apex', 'nc_marker', [9.6, -42.6], 340, { number: 0, height: 4.2, side: 'right', ...led(CYAN, VIOLET) }),
  put('g5', 'tunnel_led', [-6.4, -50], 270, { shape: 'arch', size: 4, length: 7.2, spacing: 1.2, raise: 0.05, ...led(CYAN, VIOLET) }),
  put('g6', 'gate_led_rect', [CONCOURSE, -40.5], 180, { width: 3.2, height: 2.5, raise: 0.3, ...led(BLUE, CYAN), brightness: 0.9 }),
  put('g7', 'gate_led_hex', [CONCOURSE, -20], 180, { size: 2.8, raise: 0.3, ...led(PINK, VIOLET, 'duo'), brightness: 0.8 }),
  put('g9', 'gate_led_circle', [-24, 0], 90, { size: 2.8, raise: 4.6, ...led(PINK, '#ff6a2f') }),
  put('g11', 'gate_led_hex', [17, 1.2], 100, { size: 2.6, raise: 0.5, ...led(GREEN, '#0aa0ff', 'duo') }),
  put('g12', 'gate_led_rect', [27.5, 20], 183, { width: 2.4, height: 1.9, raise: 0.2, levels: 2, ...led(GREEN, '#0a9c6a') }),
  put('g13', 'gate_led_circle', [23.2, 38], 197, { size: 2.7, raise: 0.4, ...led(AMBER, GREEN, 'duo') }),
  put('g14', 'nc_marker', [12.5, 47], 270, { number: 0, height: 4.6, side: 'left', ...led(ORANGE, AMBER) }),
  // number and way to go, on the outside of the line
  put('m2', 'nc_marker', [-15, 18.6], 334, { number: 2, turn: 'right', color: ORANGE }),
  put('m3', 'nc_marker', [-19.4, -5], 0, { number: 3, turn: 'right', color: AMBER }),
  put('m4', 'nc_marker', [-7.9, -30], 52, { number: 4, turn: 'left', color: CYAN }),
  put('m5', 'nc_marker', [-1.4, -53.2], 270, { number: 6, turn: 'ahead', color: CYAN }),
  put('m6', 'nc_marker', [CONCOURSE - 2.9, -41], 180, { number: 7, turn: 'ahead', color: CYAN }),
  put('m7', 'nc_marker', [CONCOURSE - 2.9, -20], 180, { number: 8, turn: 'left', color: PINK }),
  put('m9', 'nc_marker', [-34.4, 3.6], 90, { number: 10, turn: 'up', color: PINK }),
  put('m11', 'nc_marker', [16.4, -2.2], 100, { number: 12, turn: 'right', color: GREEN }),
  put('m12', 'nc_marker', [30, 20], 183, { number: 13, turn: 'up', color: GREEN }),
  put('m13', 'nc_marker', [25.8, 37.2], 197, { number: 14, turn: 'right', color: AMBER }),
  ...row(8, (i) => put(`trail${i}`, 'nc_trail', [0, 0], 0, { part: i })),
  put('lines', 'nc_pitch', [0, 0]),
];

// ───────── the show run over the roofs of the stadium

const show: ObjectDef[] = [
  put('crest', 'gate_led_circle', [50.9, -12], 0, { size: 3.4, raise: 1.1, ...led(PINK, VIOLET) }, 7.55),
  put('backstage', 'gate_led_rect', [4, -73.5], 270, { width: 3.6, height: 2.6, raise: 0.6, ...led(CYAN, BLUE) }),
  put('sweep', 'gate_led_rect', [-21, -39], 262, { width: 3, height: 2.4, raise: 4.2, ...led(BLUE, CYAN) }),
];

// ───────── stadium

const stadium: ObjectDef[] = [
  ...WEST.map((z, i) => put(`west${i}`, 'nc_stand', [FRONT.west, z], 270, { kind: 'main', tunnel: z === 0, end: i === 0 ? 'right' : i === WEST.length - 1 ? 'left' : 'none', seed: 1 + ((i * 5) % 7), start: strip(-i, 12) })),
  ...EAST.map((z, i) => put(`east${i}`, 'nc_stand', [FRONT.east, z], 90, { kind: 'terrace', end: i === 0 ? 'left' : i === EAST.length - 1 ? 'right' : 'none', seed: 11 + ((i * 3) % 5), color: i % 2 ? '#1c3f78' : '#23508f' })),
  put('crown', 'nc_crown', [0, 0], 0, { span: 32, height: 18, halo: 7, level: 9, tilt: 65 }),
  put('screen', 'nc_screen', SCREEN, 0, { width: 24, height: 4.8 }),
  put('stage', 'nc_stage', [-13.5, -57.4], 0, { width: 11, depth: 4 }),
  put('stage2', 'nc_stage', [13.5, -57.4], 0, { width: 11, depth: 4 }),
  put('mast_n', 'nc_mast', [58, -40], 280, { height: 31, tilt: 32 }), put('mast_s', 'nc_mast', [58, 40], 260, { height: 31, tilt: 32 }),
  // LED boards around the pitch: open at the tunnel, in the corner where the track leaves and under the screen
  ...row(18, (i): ObjectDef | null => { const z = -44 + i * 6 - 4; return Math.abs(z) < 4 || z < -42 ? null : put(`bw${i}`, 'nc_board', [-PITCH.x - 1.4, z], 270, { length: 6, light: i % 3 === 0, start: strip(-i, 6) }); }).filter((o) => o !== null),
  ...row(16, (i) => put(`be${i}`, 'nc_board', [PITCH.x + 1.4, -45 + i * 6], 90, { length: 6, light: i % 3 === 0, start: strip(i, 6) })),
  ...row(11, (i) => put(`bs${i}`, 'nc_board', [-30 + i * 6, PITCH.z + 1.6], 180, { length: 6, light: i % 3 === 0, start: strip(-i, 6) })),
  put('bn0', 'nc_board', [-25, -57.5], 0, { length: 6 }), put('bn1', 'nc_board', [25, -57.5], 0, { length: 6 }), put('bn2', 'nc_board', [31, -57.5], 0, { length: 6, start: 6 }),
  ...([[-19.6, -59, 0, CYAN], [19.6, -59, 3, CYAN], [-30, -60, 1.4, PINK], [30, -60, 5, PINK], [-33, 55, 2.2, ORANGE], [33, 55, 6.1, ORANGE], [-13.4, 13.4, 4, CYAN], [13.4, -13.4, 7, CYAN], [54, -53, 8, VIOLET], [54, 53, 0.7, VIOLET]] as const)
    .map(([x, z, phase, color], i) => put(`beam${i}`, 'nc_beam', [x, z], i * 71, { phase, color, power: 0.34, width: 3, length: 26 + (i % 3) * 8, lean: 16 + (i % 4) * 7, sweep: 18 })),
];

// ───────── people, pits, backstage

const life: ObjectDef[] = [
  ...row(7, (i) => put(`tent${i}`, 'pilot_tent', [-33 + i * 11 + (i > 2 ? 2 : 0), 65.5 + jitter(0.4)], 180 + jitter(3), { width: 5, depth: 3, ...team(i), walls: 'back' })),
  ...row(5, (i) => put(`gear${i}`, 'gear_table', [-27.6 + i * 13.6, 64.6 + jitter(0.3)], 180 + jitter(10), { width: 1.8, seed: i + 2 })),
  ...row(6, (i) => put(`fans_s${i}`, 'nc_fans', [-30 + i * 12, 60.2], 180, { length: 10, rows: 2 + (i % 2), fill: 0.62, seed: i + 1 })),
  ...row(2, (i) => put(`fans_n${i}`, 'nc_fans', [i ? 27.5 : -26, -60.2], 0, { length: 11, rows: 4, fill: 0.85, seed: i + 9 })),
  ...row(4, (i) => put(`tentlamp${i}`, 'light_tower', [-39 + i * 26, 72.5], 0, { height: 6, lamps: 4, tilt: 28, brightness: 0.35 })),
  ...row(5, (i) => put(`flag_w${i}`, 'flag_feather', [-36.6 + i * 0.01, 58.6 + i * 2.2], 180, { height: 4, ...team(i) })),
  ...row(5, (i) => put(`flag_e${i}`, 'flag_feather', [36.8, 58.6 + i * 2.2], 180, { height: 4, ...team(i + 3), side: 'right' })),
  put('entrance', 'finish_arch', [0, 82], 0, { width: 12, height: 5, color: '#f26a1b', accent: INK, sponsor: 'airmode', text: '', lights: true }),
  // backstage
  put('rig0', 'truck', [-15, -79], 88, { kind: 'box', paint: 'black', seed: 3 }), put('rig1', 'truck', [-3.6, -80.4], 92, { kind: 'box', paint: 'white', seed: 5 }), put('rig2', 'truck', [21, -79.4], 268, { kind: 'box', paint: 'graphite', seed: 8 }),
  put('ob', 'van', [11, -80], 270, { paint: 'white', seed: 4 }), put('power0', 'race_generator', [13.5, -69.4], 180), put('power1', 'race_generator', [-12.5, -69.2], 0, { color: '#2f6f9a' }),
  put('backlight', 'light_tower', [27.5, -72], 60, { height: 7, lamps: 4, tilt: 34, brightness: 0.4 }),
  ...row(4, (i) => put(`net${i}`, 'crowd_barrier', [-29 + (i % 2) * 58, -66 - Math.floor(i / 2) * 5], 90, { count: 2, banner: true, sponsor: ['kestrix', 'nordprop', 'volterra', 'signal9'][i]! })),
  // forecourt behind the main stand
  ...row(7, (i) => put(`lamp_w${i}`, 'street_lamp', [-57.8, -45 + i * 16], 270, { style: 'double', height: 7, on: i % 2 === 0 })),
  ...row(5, (i) => put(`bench_w${i}`, 'bench', [-59, -38 + i * 18], 270)),
  put('merch0', 'pilot_tent', [-57.2, 14], 90, { width: 4, depth: 3, ...team(6), walls: 'back' }), put('merch1', 'pilot_tent', [-57.2, -30], 90, { width: 4, depth: 3, ...team(0), walls: 'back' }),
  ...row(3, (i) => put(`fans_w${i}`, 'nc_fans', [[-57.4, -57.2, -57][i]!, [18.6, -25.6, 44][i]!], [320, 200, 90][i]!, { length: [5, 4, 6][i]!, rows: 2, fill: 0.6, seed: 20 + i })),
];

// ───────── the town around it

/** Lamp at the edge of a street, its arm reaches over the lane behind it. */
const street = (id: string, at: XZ, heading: number): ObjectDef[] => { const a = (heading * Math.PI) / 180; return [put(`lamp_${id}`, 'street_lamp', at, heading, { style: 'modern', height: 8, on: true }), put(`pool_${id}`, 'nc_pool', [at[0] - Math.sin(a) * 2.4, at[1] + Math.cos(a) * 2.4])]; };
const BAYS = 36, bay = (i: number): number => (i - (BAYS - 1) / 2) * 2.6;
const town: ObjectDef[] = [
  put('blockw0', 'apartment_block', [-106, -62], 270, { balconies: false, floors: 7, bays: 10, style: 'panel', lit: 0.4, seed: 4 }), put('blockw1', 'office_block', [-108, -18], 270, { floors: 9, bays: 9, style: 'ribbon', lit: 1, seed: 6 }),
  put('blockw2', 'apartment_block', [-106, 26], 270, { balconies: false, floors: 6, bays: 11, style: 'brick', lit: 0.3, seed: 9 }), put('blockw3', 'apartment_block', [-107, 68], 270, { balconies: false, floors: 8, bays: 9, style: 'panel', lit: 0.2, seed: 12 }),
  put('towern0', 'glass_tower', [-44, -128], 0, { floors: 24, width: 26, depth: 22, shape: 'stepped', glass: 'blue', lit: 0.35, seed: 2 }), put('towern1', 'glass_tower', [34, -132], 0, { floors: 31, width: 28, depth: 24, shape: 'stepped', glass: 'green', lit: 0.3, seed: 7 }),
  put('blockn', 'apartment_block', [-4, -124], 0, { balconies: false, floors: 9, bays: 11, style: 'brick', lit: 0.35, seed: 3 }), put('blockn2', 'office_block', [78, -124], 0, { floors: 8, bays: 9, style: 'ribbon', lit: 1, seed: 14 }),
  put('blocke0', 'apartment_block', [124, -30], 90, { balconies: false, floors: 7, bays: 10, style: 'brick', lit: 0.3, seed: 21 }), put('blocke1', 'apartment_block', [122, 26], 90, { balconies: false, floors: 9, bays: 10, style: 'panel', lit: 0.35, seed: 23 }),
  put('blocks0', 'apartment_block', [-44, 118], 180, { balconies: false, floors: 6, bays: 12, style: 'brick', lit: 0.3, seed: 25 }), put('blocks1', 'apartment_block', [42, 118], 180, { balconies: false, floors: 7, bays: 12, style: 'panel', lit: 0.4, seed: 27 }),
  put('blocks2', 'glass_tower', [-92, 124], 180, { floors: 22, width: 24, depth: 22, shape: 'box', glass: 'bronze', lit: 0.3, seed: 11 }),
  put('ad0', 'billboard', [-74, 82], 220, { width: 10, poster: 3, clearance: 6, lights: true, lit: 1 }), put('ad1', 'billboard', [70, -72], 330, { width: 10, poster: 6, clearance: 6, lights: true, lit: 1 }),
  ...row(7, (i) => street(`n${i}`, [-72 + i * 25, -95], 180)).flat(), ...row(7, (i) => street(`s${i}`, [-72 + i * 25 - (i === 3 ? 13 : 0), 91], 0)).flat(),
  ...row(6, (i) => street(`ww${i}`, [-79, -70 + i * 28], 90)).flat(), ...row(5, (i) => street(`e${i}`, [86.6, -48 + i * 24], 270)).flat(),
  // car park on the far side of the open terrace
  put('bays0', 'nc_bays', [70.4, 0], 90, { count: BAYS }), put('bays1', 'nc_bays', [81.6, 0], 270, { count: BAYS }),
  ...row(9, (i) => { const east = i > 4, k = east ? (i - 5) * 9 + rnd() * 7 : i * 7 + rnd() * 5; return put(`car${i}`, 'car', [(east ? 81.6 : 70.4) + jitter(0.25), bay(Math.min(BAYS - 1, Math.floor(k)))], (east ? 270 : 90) + jitter(2), { body: ['hatch', 'suv', 'sedan', 'coupe'][i % 4]!, paint: ['white', 'silver', 'graphite', 'blue', 'red', 'black'][(i * 5) % 6]!, seed: 3 + (i % 4) }); }),
];

const trees: ObjectDef[] = [
  ...row(12, (i) => put(`plane_w${i}`, 'tree_linden', [-64 + jitter(0.6), -64 + i * 11.4 + (i > 5 ? 3 : 0) + jitter(1)], i * 53, { variant: 1 + (i % 3), height: 10 + (i % 3) })),
  ...row(8, (i) => put(`plane_s${i}`, 'tree_linden', [(i < 4 ? -46 + i * 10 : -24 + i * 10) + jitter(0.8), 75.5 + jitter(0.5)], i * 97, { variant: 1 + (i % 3), height: 9 + (i % 3) })),
  ...row(9, (i) => put(`plane_n${i}`, 'tree_linden', [-66 + i * 16 + jitter(2), -89.5 + jitter(0.8)], i * 71, { variant: 1 + (i % 3), height: 11 + (i % 4) })),
];

// ───────── courses

const gp: GateDef[] = [
  { object: 'arch', kind: 'finish' }, { object: 'g2' }, { object: 'g3' }, { object: 'g4' }, { object: 'apex', kind: 'flag' }, { object: 'g5' }, { object: 'g6' }, { object: 'g7' }, { object: 'west3', opening: 0 }, { object: 'g9' },
  { object: 'crown', opening: 0, kind: 'dive' }, { object: 'g11' }, { object: 'g12', opening: 1 }, { object: 'g13' }, { object: 'g14', kind: 'flag' },
];
const run: GateDef[] = [
  { object: 'arch' }, { object: 'crown', opening: 1 }, { object: 'sweep' },
  { pos: [-47.4, 13.2, 36], rot: [0, 180, 0], size: [6, 3.4], kind: 'checkpoint' },
  { object: 'crest' }, { object: 'backstage' }, { object: 'g9' }, { object: 'crown', opening: 0, kind: 'dive' }, { object: 'g11', kind: 'finish' },
];

// Straight into and out of the LED tunnel, and wide in the concourse before the players' tunnel
const gpLine: Vec3[] = [[12.6, 2.2, -45.4], [2.2, 1.9, -50], [-14.6, 2, -50.2], [-49.4, 1.9, -9], [-45.6, 1.7, -0.5]];
/** Over gate 4 on the way up to the roof, straight along the top of the terrace, then clear of the generators and the stage behind the screen. */
const runLine: Vec3[] = [[-2.4, 5, -21], [50.9, 10.6, 24], [50.9, 10.4, 6], [-14, 4.6, -72.4], [-31, 6.4, -58]];

const spot = (en: string, tr: string, pos: Vec3, heading: number, pitch = -6) => ({ name: L(en, tr), pos, yaw: -heading, pitch });

const map: MapDef = {
  version: 1, id: 'night-circuit', name: L('Night Circuit', 'Gece Pisti'), author: 'AIRMODE',
  blurb: L('Final night in a small stadium, sold out. Rip the pitch between LED gates, cut through the concourse under the main stand, shoot out of the tunnel and dive the halo.', 'Küçük bir stadyumda final gecesi, biletler tükendi. LED kapıların arasından sahayı geç, ana tribünün altındaki koridora dal, tünelden fırla ve halkadan aşağı in.'),
  category: 'race', scale: 'normal', difficulty: 3, tags: ['race', 'night', 'stadium', 'led', 'dive'],
  env: {
    sky: 'night', sky_rotation: 15, exposure: -4, ambient_intensity: 3.2, floodlight: { elevation: 48, lux: 50, radius: 92, color: '#eef3ff' },
    fog: { density: 0.0022, height_falloff: 0.03 }, wetness: 0.08, bloom: 1.1, grade: { contrast: 1.05, saturation: 1.08 },
    wind: { x: 0.8, z: 0.5, turbulence: 0.08, gust: 0.15 }, temperature_c: 16, ambience: ['crowd', 'city'],
  },
  terrain: {
    size: SIZE, resolution: 257, horizon: 'city', ops: [{ op: 'flat', height: 0 }],
    // mown so short that single blades would only look like dirt on it
    layers: [
      { texture: 'leafy_grass', scale: 1.3, grass: 0, cover: 'none', albedo: '#5a7239' },
      { texture: 'leafy_grass', scale: 1.3, mask: 'paint1', noise: 0, grass: 0, cover: 'none', albedo: '#778f4c' },
      { texture: 'leafy_grass', mask: 'paint3', scale: 1.3, noise: 0.8, grass: 0, cover: 'none', albedo: '#76683f' },
      { texture: 'clean_asphalt', mask: 'paint0', noise: 0.1, grass: 0, cover: 'none', tint: '#9a9da1' },
    ],
    paint: groundPaint(),
  },
  objects: [...course, ...show, ...stadium, ...life, ...town, ...trees],
  scatter: [],
  spawns: [
    { pos: [3.2, 0.05, 50], yaw: 0, snap: true },
    { pos: [CONCOURSE, 0.05, 40], yaw: 0, snap: true },
    { pos: [0, 0.05, 76], yaw: 0, snap: true },
  ],
  courses: [
    { id: 'gp', name: L('Night Grand Prix', 'Gece Grand Prix'), kind: 'race', laps: 3, gates: gp, line: gpLine, medals: { bronze: 102, silver: 76.5, gold: 63.4, author: 56.6 }, drone: 'race-5' },
    { id: 'show', name: L('Show run', 'Gösteri turu'), kind: 'sprint', laps: 1, gates: run, line: runLine, medals: { bronze: 42, silver: 31.5, gold: 26.1, author: 23.3 }, drone: 'vanta-5-freestyle' },
  ],
  spots: [
    spot('Start grid', 'Start çizgisi', [-9, 2.6, 55], 14, 0),
    spot('Under the crown', 'Tacın altı', [-13, 2.4, 22], 32, 14),
    spot('Players’ tunnel', 'Oyuncu tüneli', [-27, 2.6, 5], 246, 0),
    spot('Concourse', 'Tribün altı', [CONCOURSE, 2.2, 32], 0, -2),
    spot('Under the roof', 'Çatının altı', [-44.5, 13, 50], 12, -14),
    spot('Big screen', 'Dev ekran', [9, 3, -34], 345, 12),
    spot('Top of the terrace', 'Açık tribünün tepesi', [49, 11, 44], 312, -14),
    spot('Pit lane', 'Pit alanı', [28, 3.4, 71], 300, -4),
  ],
  bounds: { radius: 98, ceiling: 60 },
  probe: { min: [-54, 0, -66], max: [54, 18, 60], cell: 2.5 },
  drone: 'race-5',
  thumb: { pos: [-3, 2.2, 22], yaw: -6, pitch: 14.5, fov: 75 },
};
export default map;
