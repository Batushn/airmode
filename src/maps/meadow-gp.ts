// Meadow GP: race day of a flying club in a valley full of flowers. The course is mown through the high grass, a tethered balloon marks the far turn.
import { L } from '../core/i18n';
import type { GateDef, MapDef, ObjectDef, PrefabParams, Vec3 } from '../core/types';
import { ARCH, BALLOON, BARN, BRIDGE, BROOK, curve, FARMHOUSE, GRID, groundPaint, HAY, KNOLL, LANE_EAST, LANE_WEST, nearest, OAK, PITS, RIBBON, seeded, SILO, SIZE, SUNFLOWERS, WATER_Y, YARD, type XZ } from './meadow-gp/plan';
import './meadow-gp/prefabs';

/** Compass heading instead of yaw, standing on the ground unless `y` is given in `more.snap: false`. */
const put = (id: string, prefab: string, at: XZ, heading = 0, params?: PrefabParams, y = 0, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos: [at[0], y, at[1]], rot: [0, -heading, 0], snap: true, ...(params ? { params } : {}), ...more });
const row = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

const ORANGE = '#f26a1b', INK = '#14181d', BLUE = '#12459c', WHITE = '#f2f1ec', YELLOW = '#f2c21a', RED = '#c8202f', GREEN = '#0c5f4c', PLUM = '#7a1f6e';
const TEAMS = [[ORANGE, INK, 'airmode'], [BLUE, WHITE, 'nordprop'], [YELLOW, INK, 'kestrix'], [GREEN, WHITE, 'volterra'], [RED, WHITE, 'signal9'], [PLUM, WHITE, 'gyrello'], ['#e9e4d6', INK, 'halyard'], ['#1d7f8c', WHITE, 'poyraz']] as const;
const team = (i: number): { color: string; accent: string; sponsor: string } => { const [color, accent, sponsor] = TEAMS[i % TEAMS.length]!; return { color, accent, sponsor }; };

// ───────── the race course

const course: ObjectDef[] = [
  put('arch', 'finish_arch', ARCH, 0, { width: 8, height: 4, color: INK, accent: ORANGE }),
  put('podium', 'start_podium', [GRID[0], GRID[1] + 3.2], 0, { count: 6, tilt: 30 }),
  put('g2', 'gate_champ', [0.5, 4], 0, { ...team(1), number: 2, width: 2.6, height: 2.1 }),
  put('g3', 'gate_7x6', [-2, -28], 356, { ...team(4), number: 3, design: 'checker' }),
  put('g4', 'gate_5ft', [3.6, -60], 14, { ...team(2), number: 4 }),
  put('p5', 'pylon_air', [22, -87], 64, { height: 7.5, color: RED, accent: WHITE, sponsor: 'volterra' }),
  put('g6', 'gate_champ', [50, -84], 101, { ...team(3), number: 6, width: 2.6, height: 2.1 }),
  put('dive', 'dive_table', [78, -64], 35, { size: 2.7, height: 6.4, color: BLUE, accent: WHITE, sponsor: 'nordprop' }),
  put('g8', 'gate_5ft', [66, -40], 208, { ...team(0), number: 8 }),
  put('g9', 'gate_ladder', [42, -14], 231, { levels: 3, ...team(5), number: 9 }),
  put('f10', 'flag_feather', [57.5, 1.5], 165, { height: 4.6, color: YELLOW, accent: INK, sponsor: 'kestrix', side: 'left' }),
  put('f11', 'flag_feather', [57.5, 20], 205, { height: 4.6, color: ORANGE, accent: WHITE, sponsor: 'airmode', side: 'right' }),
  put('g12', 'gate_7x6', [36, 43], 258, { ...team(1), number: 12, design: 'blocks' }),
];
const straight: ObjectDef[] = [
  ...[-1, 1].flatMap((s) => row(3, (i) => put(`feather${s}${i}`, 'flag_feather', [s * (i ? 8.2 : 9.6), [34, 18, 9][i]!], s < 0 ? 90 : 270, { height: 5, color: [YELLOW, ORANGE, BLUE][i]!, accent: i ? WHITE : INK, sponsor: ['kestrix', 'airmode', 'nordprop'][i]!, side: s < 0 ? 'right' : 'left' }))),
  put('stand', 'spectator_stand', [27, 14], 90, { length: 15, rows: 5 }),
  put('stand_net', 'safety_net', [19.5, 13.5], 90, { length: 24, height: 5 }),
  put('stand_rail', 'crowd_barrier', [18.2, 13.5], 270, { count: 9, banner: true, sponsor: 'kestrix' }),
  ...row(5, (i) => put(`stand_flag${i}`, 'flag_feather', [31.5, 6.5 + i * 3.8], 270, { height: 5, color: TEAMS[i]![0], accent: TEAMS[i]![1], sponsor: TEAMS[i]![2] })),
  put('board', 'scoreboard', [-15, 21], 332, { width: 5, height: 2 }),
  put('timing', 'pilot_tent', [-21, 11], 270, { width: 4, depth: 3, ...team(0), walls: 'sides' }),
  put('timing_power', 'race_generator', [-24.5, 14.5], 40),
  put('sock', 'wind_sock', [14.5, 36], 0, { height: 6.5, size: 2 }),
  ...row(4, (i) => put(`ad_w${i}`, 'banner', [-12.5 - (i % 2) * 0.15, 2 - i * 4.2], 90, { width: 3.6, height: 0.95, color: TEAMS[(i * 3 + 1) % 6]![0], sponsor: TEAMS[(i * 3 + 1) % 6]![2] })),
  ...row(5, (i) => put(`cone${i}`, 'cone', [[7, 31], [-7, 31], [30, 35], [44, 51], [71, -66]][i] as unknown as XZ, i * 50, { height: 0.5 })),
];

// ───────── fast markers of the pylon race; two of them float on the pond and stand between the sunflowers

const pylons: ObjectDef[] = [
  put('west1', 'pylon_air', [-38, -62], 292, { height: 11, color: YELLOW, accent: INK, sponsor: 'kestrix', side: 'right' }),
  put('west2', 'pylon_air', [-60, 6], 180, { height: 11, color: ORANGE, accent: WHITE, sponsor: 'airmode', side: 'right' }, WATER_Y, { snap: false }),
  put('west3', 'pylon_air', [-34, 42], 122, { height: 11, color: YELLOW, accent: INK, sponsor: 'kestrix', side: 'right' }),
  put('east1', 'pylon_air', [26, -46], 40, { height: 11, color: BLUE, accent: WHITE, sponsor: 'nordprop' }),
  put('east2', 'pylon_air', [90, -80], 130, { height: 11, color: RED, accent: WHITE, sponsor: 'signal9' }),
  put('east3', 'pylon_air', [80, 40], 218, { height: 11, color: BLUE, accent: WHITE, sponsor: 'nordprop' }),
];

// ───────── paddock

const rnd = seeded(71);
const jitter = (a: number): number => (rnd() - 0.5) * 2 * a;
const PAINT = ['white', 'silver', 'graphite', 'blue', 'red', 'green', 'sand', 'black'], BODY = ['hatch', 'suv', 'sedan', 'hatch', 'coupe'];
const paddock: ObjectDef[] = [
  put('net_w', 'safety_net', [-23, 61.5], 0, { length: 34, height: 4.5 }),
  put('net_e', 'safety_net', [22, 61.5], 0, { length: 32, height: 4.5 }),
  ...row(9, (i) => put(`tent${i}`, 'pilot_tent', [i < 5 ? -39 + i * 7 + jitter(0.5) : 11 + (i - 5) * 7.2 + jitter(0.5), 71.5 + jitter(0.6)], 180 + jitter(5), { width: i % 3 === 1 ? 4 : 3, depth: 3, ...team(i * 3 + 1), walls: (['back', 'sides', 'back', 'none'] as const)[i % 4]! })),
  ...row(4, (i) => put(`gear${i}`, 'gear_table', [[-28.4, -13.6, 15, 36.2][i]!, 73.4], 180 + jitter(12), { width: 1.6, seed: i + 3 })),
  put('power0', 'race_generator', [-21.4, 75.6], 200), put('power1', 'race_generator', [22, 75.6], 160, { color: '#2f6f9a' }),
  put('entrance', 'gate_inflatable', [1.6, 86], 4, { width: 6.5, height: 3.8, color: RED, accent: WHITE, sponsor: 'volterra' }),
  put('snack', 'gazebo', [52, 66], 0, { radius: 2.6, color: 'white' }),
  ...row(4, (i) => put(`picnic${i}`, 'picnic_table', [[46.5, 47.5, 57.5, 58][i]!, [70.5, 62.5, 62, 70][i]!], jitter(30), { seed: i + 1 })),
  put('toilets', 'site_toilet', [61, 78.5], 262, { count: 3, color: '#2f7a5a' }),
  ...row(3, (i) => put(`van${i}`, 'van', [[-37, -9.5, 32][i]!, [79.5, 79, 79.5][i]!], [96, 262, 84][i]! + jitter(6), { paint: ['white', 'graphite', 'blue'][i]!, seed: i + 2 })),
  ...row(3, (i) => put(`caravan${i}`, 'caravan', [-38 + i * 8.6, 89 + jitter(0.8)], 78 + jitter(14), { stripe: ['#b8542c', '#2d6a8a', '#7d8a3a'][i]! })),
  ...row(11, (i) => put(`car${i}`, 'car', [25 + i * 3.15 + jitter(0.25), (i === 4 ? 89.8 : 89.3) + jitter(0.5)], (rnd() > 0.35 ? 0 : 180) + jitter(5), { body: BODY[i % 5]!, paint: PAINT[(i * 3 + 1) % 8]!, seed: 11 + i })),
  put('tape_s', 'barrier_tape', [-22, 97], 184, { length: 30 }),
  put('rail_n', 'wooden_fence', [38, 94.6], 0, { kind: 'rail', length: 20, seed: 4 }), put('rail_n2', 'wooden_fence', [58, 94.6], 0, { kind: 'rail', length: 20, seed: 5 }),
  put('sign', 'road_sign', [71.5, 95.4], 270, { kind: 'parking' }),
  put('crew', 'van', [57, -55.5], 332, { paint: 'red', seed: 9 }),
  ...row(6, (i) => put(`bunting${i}`, 'bunting', [i < 3 ? -37.5 + i * 12 : 13.5 + (i - 3) * 12, 65], 0, { length: 12, height: 3.6 })),
];

// ───────── farm, pond, brook

const wall = (id: string, a: XZ, b: XZ, prefab = 'stone_wall', params: PrefabParams = { kind: 'dry', height: 1 }): ObjectDef[] => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / 6)), h = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  return row(n, (i) => put(`${id}${i}`, prefab, [a[0] + ((b[0] - a[0]) * (i + 0.5)) / n, a[1] + ((b[1] - a[1]) * (i + 0.5)) / n], h, { ...params, length: Math.round((len / n) * 10) / 10 + 0.1, seed: 5 + i * 3 }));
};
const farm: ObjectDef[] = [
  put('barn', 'barn', BARN.at, BARN.heading, { length: 16, paint: 'red', seed: 3 }),
  put('farmhouse', 'farmhouse', FARMHOUSE, 108, { color: '#efe2c4', seed: 4 }),
  put('silo', 'silo', SILO, 0, { count: 1, height: 14, radius: 2.4, type: 'steel', wear: 0.4, seed: 5 }),
  put('loader', 'wheel_loader', [-101, -37], 64, { lift: -30, tilt: 20, load: false, color: '#2f7d3a', size: 0.85, seed: 3 }),
  put('farm_truck', 'truck', [-109.5, -21], 8, { kind: 'flatbed', paint: 'green', seed: 6 }),
  ...row(4, (i) => put(`stack${i}`, 'hay_bale', [[-82, -80.5, -84.6, -87][i]!, [-29.5, -31.6, -32, -10][i]!], [48, 130, 20, 44][i]!, { shape: i < 3 ? 'round' : 'square', count: i < 3 ? 1 : 6, layers: i < 3 ? 1 : 3 })),
  ...wall('wall_n', [-126, -71], [-104, -72]), ...wall('wall_e', [-111, -6], [-111, 14]), ...wall('wall_s', [-128, -10], [-112, -8]),
  ...wall('paddock', [-101, 14], [-99, 44], 'wooden_fence', { kind: 'rail', height: 1.2 }),
  // An orchard behind the house and one big tree in the yard
  ...row(9, (i) => put(`fruit${i}`, 'tree_linden', [-134 + (i % 3) * 7 + jitter(0.8), -36 + Math.floor(i / 3) * 7 + jitter(0.8)], jitter(180), { variant: 1 + (i % 3), height: 8 })),
  put('yard_tree', 'tree_linden', [-112.5, -34.5], 40, { variant: 2, height: 14 }),
  put('pier', 'pier', [-41.5, 15], 262, { length: 9, width: 1.8, height: 0.75, depth: 2, head: 3.5, rail: 'none', lamps: false }, WATER_Y, { snap: false }),
  put('boat', 'rowing_boat', [-48.5, 19.5], 250, undefined, WATER_Y, { snap: false }),
  put('bench', 'bench', [-37.5, 21], 285),
  put('bridge', 'stone_bridge', BRIDGE, 0, { length: 12, width: 4.6, clearance: 2.5, hump: 0.5 }, -1.3, { snap: false }),
  ...([[-84, 26, 1], [-101, 4, 2], [-42, -12, 3], [-41, 34, 1], [-79, 42, 2], [-57, 60, 3]] as const).map(([x, z, v], i) => put(`willow${i}`, 'tree_willow', [x, z], i * 77, { variant: v, height: 11 + (i % 3) })),
];

const HAY_LINE = curve([[-108, -56], [-90, -70], [-70, -86], [-46, -100]]);
const WOOD_LINE = curve([[-46, -100], [-24, -113], [0, -117], [20, -106], [46, -62]]);
/** Round bales where the press dropped them, in rows across the slope. */
const bales: ObjectDef[] = row(4, (r) => row(4, (i): ObjectDef | null => {
  const u = -HAY.hx + 7 + r * 13.4 + jitter(1.5), v = -HAY.hz + 6 + i * 13.6 + (r % 2) * 5 + jitter(3), a = (HAY.rot * Math.PI) / 180;
  const at: XZ = [HAY.x + u * Math.cos(a) - v * Math.sin(a), HAY.z + v * Math.cos(a) + u * Math.sin(a)];
  // the farm run comes through here
  return nearest(HAY_LINE, at[0], at[1]) < 3.6 || Math.abs(v) > HAY.hz - 2 ? null : put(`bale${r}${i}`, 'hay_bale', at, HAY.rot + 90 * (rnd() > 0.6 ? 1 : 0) + jitter(24), { shape: 'round', count: 1 });
})).flat().filter((o) => o !== null);

// ───────── the farm run: hoops where there is no hole of its own

const hoops: ObjectDef[] = [
  put('run_start', 'gate_inflatable', [-45.5, 121], 327, { width: 6, height: 3.6, color: GREEN, accent: WHITE, sponsor: 'halyard' }),
  put('hoop_hay', 'gate_hoop', [-70, -86], 52, { diameter: 3.2, height: 2.5, color: YELLOW, accent: INK }),
  put('hoop_wood', 'gate_hoop', [0, -117], 92, { diameter: 3, height: 2.6, color: ORANGE, accent: INK }),
  put('hoop_flower', 'gate_hoop', [104, -54], 186, { diameter: 3, height: 2.4, color: RED, accent: WHITE }),
  put('hoop_row', 'gate_hoop', [101.4, -14], 184, { diameter: 3, height: 2.2, color: ORANGE, accent: WHITE }),
  put('hoop_field', 'gate_hoop', [98, 35], 187, { diameter: 3, height: 2.1, color: YELLOW, accent: INK }),
];

// ───────── trees set by hand: the oak, the birch wood with a way through, poplars along the farm lane, limes along the road

const wood: ObjectDef[] = (() => {
  const out: XZ[] = [], r = seeded(23);
  for (let k = 0; k < 900 && out.length < 34; k++) {
    const a = r() * 2 * Math.PI, q = Math.sqrt(r()), x = -1 + Math.cos(a) * q * 33, z = -118 + Math.sin(a) * q * 15, d = nearest(WOOD_LINE, x, z);
    // trunks stand close to the way through, but never in it
    if (d > 2.7 && nearest(out, x, z) > (d < 6 ? 3.6 : 4.8) && nearest(RIBBON, x, z) > 9) out.push([x, z]);
  }
  return out.map((p, i) => put(`birch${i}`, 'tree_birch', p, i * 47, { variant: 1 + (i % 3), height: 13 + (i % 4) * 1.5 }));
})();
const trees: ObjectDef[] = [
  put('oak', 'tree_oak', OAK, 30, { variant: 1, height: 17 }),
  ...wood,
  ...row(9, (i) => put(`poplar${i}`, 'tree_poplar', [-112.5 - (i % 2) * 0.6, 22 + i * 6.6], i * 63, { variant: 1 + (i % 3), height: 16 + (i % 3) * 1.6 })),
  ...row(10, (i) => put(`lime${i}`, i % 4 === 2 ? 'tree_oak' : 'tree_linden', [-34 + i * 15 + jitter(1.5), 104.5 + jitter(0.8)], i * 71, { variant: 1 + (i % 3), height: 12.5 + (i % 3) * 1.5 })),
  put('shade_w', 'tree_linden', [-48, 73], 10, { variant: 3, height: 13 }), put('shade_e', 'tree_linden', [55, 74.5], 200, { variant: 1, height: 12 }),
  put('field_oak', 'tree_oak', [84, -101], 120, { variant: 2, height: 15 }), put('field_lime2', 'tree_linden', [69, -110], 40, { variant: 3, height: 13 }), put('scarecrow', 'scarecrow', [90.5, 21], 250), put('field_lime', 'tree_linden', [-38, -20], 15, { variant: 2, height: 13 }),
];

// ───────── courses

const gp: GateDef[] = [
  { object: 'arch', kind: 'finish' }, { object: 'g2' }, { object: 'g3' }, { object: 'g4' }, { object: 'p5', kind: 'flag' }, { object: 'g6' }, { object: 'dive', kind: 'dive' }, { object: 'g8' },
  { object: 'g9', opening: 2 }, { object: 'g9', opening: 0, rot: [0, 180, 0] }, { object: 'f10', kind: 'flag' }, { object: 'f11', kind: 'flag' }, { object: 'g12' },
];
/** Figure eight through the arch: left over the pond, right along the sunflowers. */
const cup: GateDef[] = [
  { object: 'arch', kind: 'finish' }, { object: 'west1', kind: 'flag' }, { object: 'west2', kind: 'flag' }, { object: 'west3', kind: 'flag' },
  { object: 'arch' }, { object: 'east1', kind: 'flag' }, { object: 'east2', kind: 'flag' }, { object: 'east3', kind: 'flag' },
];
const run: GateDef[] = [
  { object: 'run_start' }, { object: 'bridge' }, { object: 'barn', opening: 0 }, { object: 'barn', opening: 2, rot: [0, 180, 0] }, { object: 'hoop_hay' }, { object: 'hoop_wood' },
  { object: 'hot_air' }, { object: 'hoop_flower' }, { object: 'hoop_row' }, { object: 'hoop_field' }, { object: 'east3', kind: 'flag' }, { object: 'arch', kind: 'finish' },
];

const spot = (en: string, tr: string, pos: Vec3, heading: number, pitch = -8) => ({ name: L(en, tr), pos, yaw: -heading, pitch });
const away = (r: number, ...more: { x: number; z: number; r: number }[]): { x: number; z: number; r: number }[] => [{ x: 0, z: 0, r }, { x: -110, z: -40, r: 38 }, { x: -73, z: -99, r: 36 }, { x: 101, z: -8, r: 44 }, ...more];

const map: MapDef = {
  version: 1, id: 'meadow-gp', name: L('Meadow GP', 'Çayır GP'), author: 'AIRMODE',
  blurb: L('Club race day in a summer valley. The course is mown through high grass, over the oak hill and around a tethered balloon.', 'Yaz vadisinde kulüp yarış günü. Parkur yüksek otların içinden biçilmiş; meşeli tepenin üstünden ve iple bağlı balonun yanından geçiyor.'),
  category: 'race', scale: 'normal', difficulty: 2, tags: ['race', 'open', 'nature', 'summer'],
  env: {
    sky: 'noon_clouds', sky_rotation: 0, exposure: 0.3, sun_intensity: 1.08, fog: { density: 0.0009, height_falloff: 0.012 }, grade: { saturation: 1.07, contrast: 1.04, temperature: 0.03 },
    wind: { x: 1.8, z: -1.1, turbulence: 0.12, gust: 0.25 }, ambience: ['meadow', 'wind', 'crowd'],
  },
  terrain: {
    size: SIZE, resolution: 513, horizon: 'hills', grass: { density: 0.9, height: 0.34 },
    ops: [
      // a bowl between wooded hills, open to the south-west where the brook leaves
      { op: 'flat', height: 4 }, { op: 'fbm', amp: 4.5, freq: 0.0055, octaves: 4, seed: 6, warp: 0.3, gain: 0.42 },
      { op: 'mound', x: -20, z: -226, radius: 165, height: 22, noise: 0.3 }, { op: 'mound', x: 216, z: -40, radius: 130, height: 17, noise: 0.3 }, { op: 'mound', x: -232, z: -70, radius: 122, height: 15, noise: 0.3 },
      { op: 'mask_rect', x: -62, z: 176, hx: 16, hz: 64, rot: 8, falloff: 46, target: 0.2 },
      { op: 'mask_radial', x: 0, z: 0, inner: 78, outer: 176, target: 0 },
      { op: 'fbm', amp: 0.75, freq: 0.017, octaves: 3, seed: 31, gain: 0.45 },
      { op: 'mound', x: KNOLL.x, z: KNOLL.z, radius: KNOLL.r, height: KNOLL.h, noise: 0.18 },
      { op: 'mound', x: 92, z: 62, radius: 26, height: 2.4, noise: 0.3 }, { op: 'mound', x: 24, z: -72, radius: 20, height: 1.6, noise: 0.3 },
      { op: 'mask_rect', x: PITS.x, z: PITS.z, hx: PITS.hx, hz: PITS.hz, falloff: 11, target: PITS.y }, { op: 'mask_rect', x: YARD.x, z: YARD.z, hx: YARD.hx, hz: YARD.hz, falloff: 14, target: YARD.y },
      { op: 'mound', x: -62, z: 11, radius: 35, height: -3.4, noise: 0.35 }, { op: 'mound', x: -73, z: -3, radius: 22, height: -2, noise: 0.35 },
      { op: 'mound', x: -55, z: 82, radius: 14, height: 1.7, shape: 'plateau' }, { op: 'mound', x: -81, z: 82, radius: 14, height: 1.7, shape: 'plateau' },
      { op: 'canyon', path: BROOK as [number, number][], width: 12, depth: 2.5, wall: 0, floor_width: 4.4, noise: 0.35 },
      { op: 'path', points: LANE_EAST as [number, number][], width: 3.6, falloff: 2.5, smooth: 12, lower: 0.05 }, { op: 'path', points: LANE_WEST as [number, number][], width: 3.4, falloff: 2.5, smooth: 12, lower: 0.05 },
    ],
    layers: [
      { texture: 'leafy_grass', grass: 1, cover: 'meadow', tint: '#a1bd8d' },
      { texture: 'withered_grass', mask: 'paint2', noise: 0.25, grass: 0.9, cover: 'dry', tint: '#eff2c5' },
      { texture: 'leafy_grass', mask: 'paint0', noise: 0.15, grass: 1, cover: 'lawn', tint: '#b5eca7' },
      { texture: 'grass_path_2', mask: 'paint1', noise: 0.6, grass: 0.22, cover: 'lawn' },
      // seen from far away the field itself has to be yellow, the plants end at some seventy metres
      { texture: 'leafy_grass', mask: 'paint3', noise: 0.2, grass: 1, cover: 'sunflowers', tint: '#d3dc7c' },
      { texture: 'gravel_ground_01', mask: 'path', noise: 0.5 },
    ],
    paint: groundPaint(),
  },
  water: { y: WATER_Y, kind: 'lake', wave: 0.12, clarity: 1.5, color: '#2c3d2a', bounds: { x: -60, z: 104, hx: 42, hz: 122 } },
  objects: [...course, ...straight, ...pylons, ...paddock, ...farm, ...bales, ...hoops, ...trees, put('hot_air', 'hot_air_balloon', BALLOON, 118, { radius: 11, height: 10.5 })],
  scatter: [
    { items: [{ prefab: 'tree_linden', weight: 3 }, { prefab: 'tree_oak', weight: 3 }, { prefab: 'tree_birch', weight: 2 }, { prefab: 'tree_spruce', weight: 2 }], count: 300, seed: 5, area: { shape: 'circle', x: 0, z: 0, r: 216 }, exclude: away(157), cluster: 0.55, scale: [0.85, 1.3], min_distance: 4.6 },
    { items: [{ prefab: 'bush_a', weight: 2 }, { prefab: 'bush_b', weight: 2 }, { prefab: 'bush_flower' }], count: 220, seed: 9, area: { shape: 'circle', x: 0, z: 0, r: 200 }, exclude: away(150), cluster: 0.7, scale: [0.7, 1.4] },
    { items: [{ prefab: 'bush_a', weight: 2 }, { prefab: 'bush_flower', weight: 2 }, { prefab: 'bush_b' }], count: 46, seed: 14, area: { shape: 'path', points: [[-44, -72], [-40, -90], [-42, -122]], width: 4 }, scale: [0.6, 1.2] },
    { items: [{ prefab: 'bush_b', weight: 2 }, { prefab: 'bush_flower' }], count: 60, seed: 15, area: { shape: 'path', points: [[76, 104], [112, 101], [150, 95]], width: 5 }, scale: [0.6, 1.2] },
    { items: [{ prefab: 'bush_a' }, { prefab: 'bush_b' }], count: 34, seed: 17, area: { shape: 'path', points: BROOK.slice(1) as [number, number][], width: 22 }, scale: [0.5, 1], min_distance: 2.5 },
  ],
  spawns: [
    { pos: [GRID[0], 0.05, GRID[1]], yaw: 0, snap: true },
    { pos: [-38, 0.05, 132.5], yaw: 33, snap: true },
    { pos: [30, 0.05, -70], yaw: -36, snap: true },
  ],
  courses: [
    { id: 'gp', name: L('Meadow Grand Prix', 'Çayır Grand Prix'), kind: 'race', laps: 3, gates: gp, medals: { bronze: 1, silver: 1, gold: 1, author: 1 }, drone: 'race-5' },
    { id: 'cup', name: L('Pylon Cup', 'Direk Kupası'), kind: 'race', laps: 2, gates: cup, medals: { bronze: 1, silver: 1, gold: 1, author: 1 }, drone: 'race-5' },
    { id: 'farm', name: L('Farm run', 'Köy turu'), kind: 'sprint', laps: 1, gates: run, medals: { bronze: 1, silver: 1, gold: 1, author: 1 }, drone: 'vanta-5-freestyle' },
  ],
  spots: [
    spot('Start straight', 'Start düzlüğü', [-7, 3.2, 60], 8, -4),
    spot('Oak hill', 'Meşe tepesi', [16, 9, -10], 305, -6),
    spot('Balloon', 'Balon', [22, 9, -40], 132, 12),
    spot('Dive table', 'Dalış masası', [90, 11, -54], 230, -22),
    spot('Red barn', 'Kırmızı ambar', [-72, 4, 4], 318, -4),
    spot('Pond and brook', 'Gölet ve dere', [-66, 2.5, 62], 354, -4),
    spot('Sunflowers', 'Ayçiçekleri', [101, 4, 40], 352, -6),
  ],
  bounds: { radius: 150, ceiling: 120 },
  // The open field needs no baked light, the barn does
  probe: { min: [-116, -1, -50], max: [-74, 12, 2], cell: 1.6 },
  drone: 'race-5',
  thumb: { pos: [-9, 3.4, 47], yaw: -22, pitch: 2, fov: 62 },
};
export default map;
