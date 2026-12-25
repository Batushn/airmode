// Wind Farm: last sun over rolling wheat. Seven turbines on a ridge, one still on the crane, an old mill on its knoll and a farm in the middle of the harvest.
import { L } from '../core/i18n';
import type { CourseDef, GateDef, MapDef, ObjectDef, PrefabParams, ScatterDef, Vec3 } from '../core/types';
import './meadow-gp/prefabs'; // grain bins and scarecrow
import './wind-farm/prefabs';
import { groundPaint, HERO, LOOKOUT, MILL, OPS, POLES, POLE_Y, POND, RIDGE, seeded, SITE, SIZE, SOUTH, WATER_Y, type XZ } from './wind-farm/plan';

/** Compass heading instead of yaw, standing on the ground; `y` is an offset. */
const put = (id: string, prefab: string, at: XZ, heading = 0, params?: PrefabParams, y = 0, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos: [at[0], y, at[1]], rot: [0, -heading, 0], snap: true, ...(params ? { params } : {}), ...more });
const row = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
const rnd = seeded(15);
const jitter = (a: number): number => (rnd() - 0.5) * 2 * a;

const ORANGE = '#f26a1b', INK = '#14181d', BLUE = '#12459c', WHITE = '#f2f1ec', YELLOW = '#f2c21a', RED = '#c8202f', GREEN = '#0c5f4c';

// ───────── turbines

/** They all look into the same wind, which comes from the south south west. */
const UPWIND = 24;
const turbine = (id: string, at: XZ, i: number): ObjectDef => put(id, 'wind_turbine', at, UPWIND + [0, 2, -3, 1, 4, -1, 2, -2][i % 8]!, { height: 80, rotor: 88, rpm: [8, 7.5, 8.5, 7][i % 4]!, seed: 1 + (i % 4), stripes: true });
/** Beyond the fields the same wind farm goes on. */
const FAR: XZ[] = [[-760, -330], [-690, -470], [690, -400], [780, -250], [-60, -760], [180, -800], [770, 180], [-800, 60]];
const turbines: ObjectDef[] = [
  ...RIDGE.map((p, i) => turbine(`t${i + 1}`, p, i)), turbine('hero', HERO, 6), ...SOUTH.map((p, i) => turbine(`south${i + 1}`, p, i + 3)), ...FAR.map((p, i) => turbine(`far${i}`, p, i + 1)),
  ...[...RIDGE, HERO, ...SOUTH].map(([x, z], i) => put(`cabinet${i}`, 'utility_box', [x + 6.4, z + 3.4], 24, { kind: 'street' }, 0, { scale: 1.6 })),
];

// ───────── building site: number eight goes up

const site: ObjectDef[] = [
  put('stump', 'tower_stump', SITE, 200, { height: 46 }),
  put('crane', 'crawler_crane', [SITE[0] + 15, SITE[1] + 21.2], 324.7, { height: 84, reach: 26, gap: 53, section: 20 }),
  put('tube1', 'tower_section', [384, -40], 180, { length: 22, radius: 2.6 }), put('tube2', 'tower_section', [384.2, -13.5], 180, { length: 22, radius: 2.6 }),
  put('nacelle', 'nacelle_ground', [388, 48], 250),
  ...row(3, (i) => put(`blade${i}`, 'rotor_blade', [456 + (i % 2) * 0.4, 22 + i * 6.4], 95 + i * 0.6, { length: 42 })),
  put('site_office', 'site_cabin', [441, 52], 200, { levels: 1, count: 2, seed: 3 }), put('site_box', 'container', [428, 58], 292, { length: '6', color: 'blue', doors: 'open', wear: 0.3, seed: 5 }), put('site_toilet', 'site_toilet', [449, 56], 204, { count: 1 }),
  put('site_truck', 'truck', [416, 63], 262, { kind: 'flatbed', paint: 'white', seed: 3 }), put('site_van', 'van', [405, 58], 40, { paint: 'white', seed: 6 }), put('site_suv', 'car', [401, 63], 26, { body: 'suv', paint: 'silver', seed: 8 }),
  put('drum', 'cable_drum', [389, 30], 30), put('drum2', 'cable_drum', [391.4, 33], 110),
  ...row(5, (i) => put(`site_cone${i}`, 'cone', [[392, 6], [375, 6], [375.5, -53], [392.5, -53], [430, 14]][i] as unknown as XZ, i * 40, { height: 0.7 })),
];

// ───────── farm

const BARN: XZ = [28, 84], HANGAR: XZ = [74, 84];
const wall = (id: string, a: XZ, b: XZ, prefab: string, params: PrefabParams, step = 6): ObjectDef[] => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / step)), h = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  return row(n, (i) => put(`${id}${i}`, prefab, [a[0] + ((b[0] - a[0]) * (i + 0.5)) / n, a[1] + ((b[1] - a[1]) * (i + 0.5)) / n], h, { ...params, length: Math.round((len / n) * 10) / 10, seed: 2 + (i % 4) }));
};
const farm: ObjectDef[] = [
  put('barn', 'barn', BARN, 0, { length: 22, paint: 'red', lit: 0.8, seed: 3 }), put('shed', 'hangar', HANGAR, 90, { width: 20, length: 26, open: 1, broken: 0, steel: '#8d968f', seed: 4 }),
  put('house', 'farmhouse', [-14, 131], 0, { color: '#efe2c4', lit: 0.5, seed: 4 }), put('greenhouse', 'greenhouse', [-32, 102], 84, { length: 12, seed: 2 }),
  ...row(3, (i) => put(`bin${i}`, 'grain_bin', [62 + i * 8, 121.4], 180, { radius: 3, height: 10.5 })),
  put('loader', 'wheel_loader', [52, 111], 118, { lift: -28, tilt: 24, load: true, color: '#2f7d3a', size: 0.9, seed: 3 }), put('grain_truck', 'truck', [62.5, 110], 92, { kind: 'flatbed', paint: 'red', seed: 6 }),
  put('stack_a', 'hay_bale', [8.4, 74], 88, { shape: 'square', count: 9, layers: 4 }), put('stack_b', 'hay_bale', [7.8, 74], 90, { shape: 'square', count: 8, layers: 4 }), put('stack_c', 'hay_bale', [7.1, 76], 92, { shape: 'square', count: 5, layers: 2 }),
  ...row(3, (i) => put(`yard_bale${i}`, 'hay_bale', [42.4 + (i % 2) * 1.5, 72.8 - i * 1.7], 84 + i * 9, { shape: 'round', count: 2 })),
  put('car', 'car', [2.4, 124], 8, { body: 'hatch', paint: 'blue', seed: 4 }), put('suv', 'car', [6.4, 124.6], 184, { body: 'suv', paint: 'green', seed: 9 }), put('camper', 'caravan', [94, 114], 20, { stripe: '#b8542c' }),
  put('tank', 'water_tank', [90, 100], 0, { kind: 'steel', legs: 3 }), put('pallets', 'pallet_stack', [46.6, 95], 12), put('clutter', 'yard_clutter', [92, 94], 80), put('table', 'picnic_table', [-22, 121], 14, { seed: 2 }),
  ...wall('garden', [-30, 141], [2, 141], 'wooden_fence', { kind: 'picket' }, 4), ...wall('garden_w', [-30, 141], [-30, 120], 'wooden_fence', { kind: 'picket' }, 4),
  ...wall('meadow', [104, 126], [106, 76], 'wooden_fence', { kind: 'rail' }), ...wall('back', [6, 62], [94, 66], 'wooden_fence', { kind: 'rail' }),
  put('yard_tree', 'tree_linden', [-6, 113], 40, { variant: 2, height: 14 }), put('house_tree', 'tree_oak', [-26, 147], 200, { variant: 1, height: 13 }), ...row(6, (i) => put(`fruit${i}`, 'tree_linden', [-52 + (i % 2) * 8 + jitter(1), 112 + Math.floor(i / 2) * 8 + jitter(1)], i * 70, { variant: 1 + (i % 3), height: 8 })),
  put('mast', 'street_lamp', [47, 99.4], 90, { style: 'classic', height: 5, on: true }),
  put('jetty', 'pier', [POND.x + 25, POND.z + 6], 268, { length: 10, width: 1.8, height: 0.7, depth: 2, rail: 'none', lamps: false }, WATER_Y, { snap: false }), put('boat', 'rowing_boat', [POND.x + 13, POND.z + 9.5], 250, { color: 'red' }, WATER_Y, { snap: false }),
  ...([[-58, 142, 2], [-104, 156, 1], [-92, 62, 3], [-60, 72, 1]] as const).map(([x, z, v], i) => put(`willow${i}`, 'tree_willow', [x, z], i * 77, { variant: v, height: 11 + (i % 3) })),
  // avenue along the road
  ...row(8, (i) => put(`poplar${i}`, 'tree_poplar', [-186 - i * 11.5, 183.6 + i * 3.1 + jitter(0.5)], i * 63, { variant: 1 + (i % 3), height: 17 + (i % 4) * 1.4 })), put('poplar_end', 'tree_poplar', [-104, 164.6], 40, { variant: 2, height: 16 }),
  ...POLES.map((p, i) => { const q = POLES[i + 1], h = q ? (Math.atan2(q[0] - p[0], p[1] - q[1]) * 180) / Math.PI : 270; return put(`pole${i}`, 'phone_pole', p, h, { span: q ? Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) * 10) / 10 : 0, rise: q ? Math.round((POLE_Y[i + 1]! - POLE_Y[i]!) * 20) / 20 : 0 }); }),
  put('sign', 'road_sign', [35, 152.6], 90, { kind: 'curve' }),
];
const mill: ObjectDef[] = [
  put('mill', 'tower_mill', MILL, 24, { height: 11, sail: 9, rpm: 5 }), put('mill_table', 'picnic_table', [-184, 63], 30, { kind: 'old', seed: 4 }), put('mill_car', 'car', [-203, 76], 200, { body: 'coupe', paint: 'red', seed: 3 }),
  ...wall('mill_wall', [-214, 60], [-212, 36], 'stone_wall', { kind: 'dry', height: 0.9 }), ...wall('mill_wall_b', [-212, 36], [-196, 27], 'stone_wall', { kind: 'dry', height: 0.8 }), put('mill_oak', 'tree_oak', [-218, 32], 10, { variant: 2, height: 11 }),
];

// ───────── harvest

const CUT: XZ = [26, -53];
const harvest: ObjectDef[] = [
  put('combine', 'combine', CUT, 274, { width: 7.6 }), put('cart', 'truck', [42, -44], 272, { kind: 'flatbed', paint: 'green', seed: 9 }), put('scarecrow', 'scarecrow', [-122, 238], 200),
];
/** Round bales where the press dropped them: middle, turn, number across and along, distance. */
const bales = (id: string, x: number, z: number, heading: number, nx: number, nz: number, gx: number, gz: number, keep: (x: number, z: number) => boolean = () => true): ObjectDef[] => row(nx * nz, (k): ObjectDef | null => {
  const i = k % nx, j = Math.floor(k / nx), a = (heading * Math.PI) / 180, u = (i - (nx - 1) / 2) * gx + jitter(1.4), v = (j - (nz - 1) / 2 + (i % 2) * 0.4) * gz + jitter(3), px = x + u * Math.cos(a) - v * Math.sin(a), pz = z + u * Math.sin(a) + v * Math.cos(a), turn = heading + jitter(16);
  return keep(px, pz) ? put(`${id}${k}`, 'hay_bale', [px, pz], turn, { shape: 'round', count: 1 }, -0.03) : null;
}).filter((o) => o !== null);
const field: ObjectDef[] = [
  ...bales('cut', 34, 12, 84, 5, 7, 14, 19, (x, z) => z > -36 && z < 52 && x > -40 && x < 112), ...bales('ridge_bale', 222, -214, 8, 6, 7, 15, 22), ...bales('west_bale', -284, 110, 10, 3, 6, 18, 24), ...bales('low_bale', -498, 360, 5, 6, 5, 18, 26),
  // along the race the bales mark the way
  ...bales('race_bale', 18, 198, 2, 9, 1, 15, 10, (x) => x < 100), ...bales('race_bale_s', 16, 250, 3, 8, 1, 16, 10),
];

// ───────── courses

const TEAMS = [[ORANGE, INK, 'airmode'], [BLUE, WHITE, 'nordprop'], [YELLOW, INK, 'kestrix'], [GREEN, WHITE, 'volterra'], [RED, WHITE, 'signal9']] as const;
const team = (i: number): { color: string; accent: string; sponsor: string } => { const [color, accent, sponsor] = TEAMS[i % TEAMS.length]!; return { color, accent, sponsor }; };
const arch = (id: string, at: XZ, heading: number, i: number, width = 7, height = 4.6, more: PrefabParams = {}): ObjectDef => put(id, 'gate_inflatable', at, heading, { width, height, ...team(i), ...more });
const gates: ObjectDef[] = [
  put('arch', 'finish_arch', [48, 228], 270, { width: 8, height: 4, color: INK, accent: ORANGE }), put('podium', 'start_podium', [61, 228], 270, { count: 6, tilt: 30 }),
  arch('g2', [0, 222.6], 278, 1, 6.4, 4.2), arch('g3', [-64, 210.4], 285, 2, 6.4, 4.2), put('f4', 'pylon_air', [-128, 186], 325, { height: 9, ...team(2), side: 'left' }),
  put('g6', 'gate_champ', [-133, 126], 6, { ...team(0), number: 5, width: 3.2, height: 2.4 }), put('f7', 'pylon_air', [-116, 80], 52, { height: 9, ...team(1), side: 'left' }),
  put('g4', 'gate_7x6', [-74, 154], 346, { ...team(4), raise: 0.4 }), put('g5', 'gate_champ', [-28, 84], 90, { ...team(3), number: 7 }),
  put('dive', 'dive_table', [132, 140], 12, { size: 3, height: 8.2, ...team(1) }), put('g9', 'gate_champ', [130, 184], 190, { ...team(2), number: 11, width: 3.6, height: 2.4 }),
  put('f10', 'pylon_air', [113, 219], 232, { height: 8, ...team(0), side: 'left' }),
  arch('go', [-24, 281], 338, 0, 7, 4.6), arch('mill_arch', [-170, 24], 336, 2), arch('r0', [-190, -150], 6, 1), arch('r1', [-105, -321], 92, 4), arch('r2', [55, -374], 90, 2), arch('r3', [215, -317], 95, 1), arch('r4', [402, -283], 183, 3),
  arch('r5', [330, 140], 218, 0), arch('end', [120, 246], 264, 4, 8, 5, { finish: true }), arch('drop', [146, 34], 208, 4, 8, 5), arch('mill_back', [-208, 128], 150, 0),
];
const STAGE = 1.128;
const paddock: ObjectDef[] = [
  ...row(4, (i) => put(`tent${i}`, 'pilot_tent', [66 + i * 6, 243 + i * 0.7], 350, { width: 4, depth: 3, ...team(i), walls: i % 2 ? 'sides' : 'back' })), put('gear', 'gear_table', [73, 240.6], 350, { seed: 4 }), put('power', 'race_generator', [92, 247], 30),
  put('stand', 'spectator_stand', [18, 240], 178, { length: 12, rows: 4 }), put('board', 'scoreboard', [38, 240], 196, { width: 4.4, height: 1.8 }),
  ...row(3, (i) => put(`barrier${i}`, 'crowd_barrier', [10 + i * 9.4, 235.2], 180, { count: 4, banner: true, sponsor: ['airmode', 'volterra', 'poyraz'][i]! })),
  ...row(4, (i) => put(`feather${i}`, 'flag_feather', [[54, 221.6], [54, 234.4], [28, 218.6], [-18, 228]][i] as unknown as XZ, 0, { height: 4.6, ...team(i + 1), side: i % 2 ? 'left' : 'right' })),
  // the lay-by with the view: somebody has been waiting here for the light
  // the pad lies on a stack of bales, above the ears of the wheat. The ground rises to the south, the stack stays level.
  ...row(12, (i) => { const l = Math.floor(i / 4), o = ((i % 4) - 1.5) * 0.49, a = l % 2 ? 90 : 0; return put(`stage${i}`, 'hay_bale', a ? [LOOKOUT[0] + o, LOOKOUT[1]] : [LOOKOUT[0], LOOKOUT[1] + o], a + ((i * 7) % 5) - 2, { shape: 'square', count: 2 }, l * 0.374 - 0.02 - (a ? 0 : o * 0.027)); }),
  put('pad', 'pad_launch', LOOKOUT, 358, { diameter: 1, color: ORANGE, accent: INK }, STAGE), put('view_van', 'van', [6.4, 321.6], 74, { paint: 'graphite', seed: 5 }), put('view_table', 'gear_table', [0.8, 320.4], 350, { width: 1.8, seed: 7 }),
  put('view_bench', 'picnic_table', [-13.4, 321.4], 14, { kind: 'old', seed: 6 }), put('view_flag', 'flag_feather', [-14.6, 313.6], 0, { height: 4.2, ...team(0), side: 'right' }), put('sock', 'wind_sock', [11.6, 312], 0, { height: 6, size: 1.8 }),
  ...row(2, (i) => put(`view_bale${i}`, 'hay_bale', [[-20.6, 316], [-21.8, 317.8]][i] as unknown as XZ, 20 + i * 50, { shape: 'round', count: 1 })),
];

const TOP = 116.6; // the roof of the nacelle of the hero
const harvestGp: CourseDef = {
  id: 'harvest', name: L('Harvest Grand Prix', 'Hasat Grand Prix'), kind: 'race', laps: 3, drone: 'race-5', medals: { bronze: 144, silver: 108, gold: 89.4, author: 79.8 },
  gates: [{ object: 'arch', kind: 'finish' }, { object: 'g2' }, { object: 'g3' }, { object: 'f4', kind: 'flag' }, { object: 'g6' }, { object: 'f7', kind: 'flag' }, { object: 'g5' }, { object: 'barn', opening: 2 }, { object: 'shed', opening: 0 }, { object: 'shed', opening: 1, rot: [0, 180, 0] }, { object: 'dive', kind: 'dive' }, { object: 'dive', opening: 4 }, { object: 'g9' }, { object: 'f10', kind: 'flag' }],
};
const ridgeRun: CourseDef = {
  id: 'ridge', name: L('Ridge run', 'Sırt turu'), kind: 'sprint', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 107, silver: 80.5, gold: 66.5, author: 59.3 },
  gates: [{ object: 'go' }, { object: 'g4' }, { object: 'mill_arch' }, { object: 'r0' }, { object: 'r1' }, { object: 'r2' }, { object: 'r3' }, { object: 'r4' }, { object: 'tube1', opening: 0 }, { object: 'tube2', opening: 1 }, { object: 'r5' }, { object: 'end', kind: 'finish' }],
};
const drop: CourseDef = {
  id: 'drop', name: L('Nacelle drop', 'Nasel dalışı'), kind: 'freestyle_line', laps: 1, drone: 'vanta-5-freestyle',
  // a wide berth around the turning sails
  line: [[-180, 33.5, -4], [-206, 32.5, -14], [-229, 33.5, 8], [-236, 35, 50], [-229, 34, 90]], medals: { bronze: 53.5, silver: 40.5, gold: 33.3, author: 29.7 },
  gates: [{ pos: [207, TOP + 2.4, -14.8], rot: [0, 71, 0], size: [6, 5] }, { object: 'drop' }, { object: 'shed', opening: 1 }, { object: 'barn', opening: 0 }, { object: 'g5', rot: [0, 180, 0] }, { object: 'mill_arch' }, { object: 'mill_back' }, { object: 'g3', rot: [0, 180, 0] }, { object: 'g2', rot: [0, 180, 0] }, { object: 'arch', rot: [0, 180, 0], kind: 'finish' }] as GateDef[],
};

// ───────── nature

/** Where people fly no tree may grow. */
const LINES: XZ[][] = [[[48, 228], [0, 226], [-66, 213], [-124, 190], [-140, 160], [-133, 126], [-126, 92], [-108, 76], [-70, 82], [-28, 84]], [[-6, 316], [-24, 281], [-44, 230], [-74, 154], [-130, 90], [-170, 24], [-188, -40], [-190, -150], [-176, -240], [-105, -321]], [[405, -283], [396, -160], [384, -50], [384, 8], [366, 70], [330, 140], [240, 210], [120, 246]], [[215, -12], [146, 34], [116, 76], [90, 84]], [[-28, 84], [-80, 90], [-140, 62], [-170, 24], [-196, -10], [-232, 10], [-240, 60], [-208, 128], [-165, 185], [-64, 214], [0, 226]]];
const CLEAR = LINES.flatMap((l) => l.slice(1).flatMap((b, i) => { const a = l[i]!, n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 14); return row(n, (k) => ({ x: a[0] + ((b[0] - a[0]) * (k + 0.5)) / n, z: a[1] + ((b[1] - a[1]) * (k + 0.5)) / n, r: 13 })); }));
const KEEP = [...CLEAR, ...[...RIDGE, HERO, SITE, ...SOUTH].map(([x, z]) => ({ x, z, r: 30 })), { x: 30, z: 98, r: 66 }, { x: POND.x, z: POND.z, r: 40 }, { x: MILL[0], z: MILL[1], r: 26 }, { x: LOOKOUT[0], z: LOOKOUT[1], r: 40 }, { x: 440, z: 30, r: 48 }];
const LEAF: ScatterDef['items'] = [...row(3, (i) => ({ prefab: 'tree_oak', weight: 2, params: { variant: i + 1, height: 13 + i } })), ...row(3, (i) => ({ prefab: 'tree_linden', weight: 2, params: { variant: i + 1, height: 14 + i } })), { prefab: 'tree_birch', weight: 1, params: { variant: 1, height: 14 } }];
const BUSH: ScatterDef['items'] = [{ prefab: 'bush_a', weight: 3 }, { prefab: 'bush_b', weight: 3 }, { prefab: 'bush_flower', weight: 1 }, { prefab: 'bush_dry', weight: 1 }];
const copse = (x: number, z: number, r: number, count: number, s: number): ScatterDef => ({ items: LEAF, count, seed: s, area: { shape: 'circle', x, z, r }, exclude: KEEP, slope_max: 40, min_distance: 4.8, scale: [0.75, 1.25], cluster: 0.35, sink: 0.15 });
const hedge = (points: [number, number][], count: number, s: number, trees = 0): ScatterDef[] => [
  { items: BUSH, count, seed: s, area: { shape: 'path', points, width: 3.4 }, exclude: KEEP, min_distance: 1.6, scale: [0.8, 1.7], cluster: 0.3, sink: 0.08 },
  ...(trees ? [{ items: LEAF, count: trees, seed: s + 50, area: { shape: 'path', points, width: 3 }, exclude: KEEP, min_distance: 13, scale: [0.55, 1], sink: 0.15 } as ScatterDef] : []),
];
const scatter: ScatterDef[] = [
  copse(-545, 40, 62, 90, 1), copse(-40, 660, 110, 90, 2), copse(330, 575, 70, 80, 3), copse(-480, 545, 70, 80, 4), copse(560, 60, 46, 50, 5), copse(-150, -30, 1, 0, 6), copse(590, -330, 60, 60, 7), copse(-610, -420, 60, 60, 8), copse(300, 384, 20, 22, 9), copse(-246, 150, 15, 10, 10),
  copse(20, -610, 60, 60, 11), copse(520, 400, 60, 60, 12),
  ...hedge([[-440, -78], [-300, -66], [-160, -106], [-78, -117], [60, -103], [148, -118]], 190, 20, 26), ...hedge([[-152, 272], [-92, 271], [-60, 271]], 34, 21, 0), ...hedge([[60, 268], [134, 266], [160, 350], [164, 430]], 80, 22, 8),
  ...hedge([[334, -64], [334, 70], [342, 194], [440, 280]], 110, 23, 12), ...hedge([[-324, 24], [-324, 200]], 60, 24, 8), ...hedge([[160, 60], [168, 98], [168, 160]], 40, 25, 3), ...hedge([[-300, -296], [-276, -118]], 50, 26, 5), ...hedge([[166, -308], [154, -122]], 50, 27, 4), ...hedge([[-206, 268], [-184, 330], [-184, 430]], 60, 28, 6),
  { items: BUSH, count: 26, seed: 31, area: { shape: 'path', points: [[-124, 142], [-104, 154], [-86, 156], [-52, 138], [-48, 110], [-56, 74]], width: 6 }, exclude: [{ x: -74, z: 154, r: 14 }, { x: -60, z: 84, r: 10 }, { x: -66, z: 114, r: 8 }], scale: [0.6, 1.2] },
  { items: [{ prefab: 'rock_stone' }], count: 26, seed: 33, area: { shape: 'circle', x: MILL[0], z: MILL[1], r: 34 }, exclude: [{ x: MILL[0], z: MILL[1], r: 9 }], scale: [0.4, 1.1], min_distance: 2, sink: 0.12, align: 0.6 },
];

const spot = (en: string, tr: string, pos: Vec3, heading: number, pitch = -6): { name: { en: string; tr: string }; pos: Vec3; yaw: number; pitch: number } => ({ name: L(en, tr), pos, yaw: -heading, pitch });

const map: MapDef = {
  version: 1, id: 'wind-farm', name: L('Wind Farm', 'Rüzgâr Çiftliği'), author: 'AIRMODE',
  blurb: L('Last light over rolling wheat. Slalom the towers along the ridge, thread the tower sections on the building site, drop off a nacelle a hundred metres above the farm and time the gap between the blades.', 'Dalgalı buğday tarlalarında günün son ışığı. Sırt boyunca kulelerin arasında slalom yap, şantiyedeki kule parçalarının içinden geç, çiftliğin yüz metre üstündeki naselden aşağı bırak ve kanatların arasındaki boşluğu kolla.'),
  category: 'cinematic', scale: 'large', difficulty: 3, tags: ['open', 'cinematic', 'long range', 'dive', 'golden hour', 'race'], drone: 'vanta-5-freestyle',
  env: {
    sky: 'golden_hour', sky_rotation: -116, exposure: 0.4, fog: { density: 0.00042, height_falloff: 0.01, base_y: 8 }, grade: { contrast: 1.05, saturation: 1.06, temperature: 0.03 }, bloom: 0.5,
    wind: { x: 1.4, z: -3.2, turbulence: 0.35, gust: 0.4 }, temperature_c: 24, ambience: ['meadow', 'wind'],
  },
  terrain: {
    size: SIZE, resolution: 1025, horizon: 'plains', grass: { density: 0.64, height: 0.32, dry: 0.45 }, ops: OPS,
    layers: [
      { texture: 'leafy_grass', grass: 1, cover: 'meadow', tint: '#c4cf8e' },
      { texture: 'withered_grass', mask: 'paint0', noise: 0.2, grass: 1, cover: 'wheat', albedo: '#c9aa62' },
      { texture: 'withered_grass', mask: 'paint1', noise: 0.25, grass: 0.95, cover: 'dry', albedo: '#d0b87c' },
      { texture: 'leafy_grass', mask: 'paint2', noise: 0.2, grass: 1, cover: 'sunflowers', albedo: '#a59a3c' },
      { texture: 'dirt_floor', mask: 'paint3', noise: 0.25, scale: 3.4, grass: 0, cover: 'none', albedo: '#5f5442' },
      { texture: 'gravel_floor', mask: 'path', noise: 0.45, scale: 2.8, grass: 0, cover: 'none', albedo: '#a3947a' },
    ],
    paint: groundPaint(),
  },
  water: { y: WATER_Y, kind: 'lake', wave: 0.1, clarity: 1.4, color: '#2f3a26', bounds: POND },
  objects: [...turbines, ...site, ...farm, ...mill, ...harvest, ...field, ...gates, ...paddock],
  scatter,
  spawns: [
    { pos: [LOOKOUT[0], STAGE + 0.12, LOOKOUT[1]], yaw: 8, snap: true },
    { pos: [61, 0.05, 228], yaw: 90, snap: true },
    { pos: [HERO[0] + 1, 83.6, HERO[1] - 2.6], yaw: 71, snap: true },
    { pos: [384, 0.15, -72], yaw: 180, snap: true },
  ],
  courses: [ridgeRun, harvestGp, drop],
  spots: [
    spot('Lookout', 'Seyir noktası', [-24, 36, 338], 14, -4), spot('Red barn', 'Kırmızı ambar', [-6, 17, 74], 76, -4), spot('Old mill', 'Eski değirmen', [-166, 38, 82], 322, 2), spot('Building site', 'Şantiye', [352, 52, 66], 66, 12),
    spot('Blade gap', 'Kanat boşluğu', [178, 112, 72], 24, 0), spot('Ridge', 'Türbin sırtı', [-470, 84, -330], 84, 2), spot('Combine', 'Biçerdöver', [-8, 17, -22], 118, -6), spot('Pond', 'Gölet', [-128, 14, 146], 48, 0),
  ],
  bounds: { radius: 560, ceiling: 240 },
  // Open country needs no baked light, the barn and the shed do
  probe: { min: [15, 11.6, 73], max: [88, 23, 95], cell: 2.4 },
  thumb: { pos: [-262, 46, 112], yaw: -46.6, pitch: 1, fov: 43 },
};
export default map;
