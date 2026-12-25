// Sümela: morning mist in the Altındere valley. The monastery under its overhang, the aqueduct beside it, a waterfall to fly behind, the stream under the old bridge.
import { L } from '../core/i18n';
import type { CourseDef, GateDef, MapDef, ObjectDef, PrefabParams, Vec3 } from '../core/types';
import { OPS, paint, sculpt } from './sumela/ground';
import { BLOCKS } from './sumela/monastery';
import { BRIDGE, CAMP, DECK, FALL, facing, FRONT, ground, HOUSE, LEDGE, LOOKOUT, onLedge, RES, SHOULDER, SIZE, stream, upland, VEIL, WAY, type XZ } from './sumela/plan';
import { pieceAt, PIECES } from './sumela/rock';
import { woods } from './sumela/woods';
import './sumela/prefabs';

const r2 = (v: number): number => Math.round(v * 100) / 100;
/** Absolute height: whatever belongs to a structure. */
const fix = (id: string, prefab: string, pos: Vec3, yaw = 0, params?: PrefabParams): ObjectDef => ({ id, prefab, pos: [r2(pos[0]), r2(pos[1]), r2(pos[2])], rot: [0, r2(yaw), 0], ...(params ? { params } : {}) });
/** On the ground, `y` is an offset. */
const put = (id: string, prefab: string, at: XZ, yaw = 0, params?: PrefabParams, y = 0): ObjectDef => fix(id, prefab, [at[0], ground(at[0], at[1]) + y, at[1]], yaw, params);

const INK = '#14181d', ORANGE = '#f26a1b', WHITE = '#f2f1ec', BLUE = '#12459c', YELLOW = '#f2c21a';

// ───────── rock and monastery

const monastery: ObjectDef[] = [
  ...PIECES.map((_, piece) => fix(`cliff${piece}`, 'sumela_cliff', pieceAt(piece), 0, { piece })),
  ...BLOCKS.map((b, block) => { const [x, z] = onLedge((b.s0 + b.s1) / 2, 0); return fix(`house${block}`, 'sumela_cells', [x, LEDGE, z], 90, { block }); }),
  fix('aqueduct', 'sumela_aqueduct', [FRONT, LEDGE, 95], 90), fix('court', 'sumela_court', [FRONT, LEDGE, 0], 90),
];

// ───────── water, mist, birds

const air: ObjectDef[] = [
  fix('fall', 'sumela_waterfall', [FALL.x, FALL.top, FALL.z], 90, { height: FALL.top - FALL.foot, width: 5, throw: 3, seed: 2 }), fix('brook0', 'sumela_brook', [0, 0, 0], 0, { part: 0 }), fix('brook1', 'sumela_brook', [0, 0, 0], 0, { part: 1 }), ...Array.from({ length: 12 }, (_, piece) => fix(`rapids${piece}`, 'sumela_rapids', [0, 0, 0], 0, { piece })),
  // Two leaps, the second beside the first
  fix('veil0', 'sumela_waterfall', [VEIL.x, VEIL.top, VEIL.z], 82, { height: 63, width: 9, throw: 2.5, spray: false, seed: 5 }), fix('veil1', 'sumela_waterfall', [VEIL.x + 1.6, VEIL.top - 60, VEIL.z + 2.5], 82, { height: 63, width: 13, throw: 2.5, seed: 6 }),
  ...([[70, 118, -150, 100, 190, 40, 0.2, 2], [-20, 214, -190, 60, 170, 48, 0.24, 3], [150, 176, 90, 95, 220, 50, 0.22, 4], [60, 238, 250, 20, 230, 52, 0.25, 5], [230, 236, -120, 80, 260, 56, 0.25, 6], [-190, 356, 60, 100, 240, 50, 0.25, 7], [40, 60, -250, 10, 170, 40, 0.22, 8], [120, 78, 290, 10, 180, 42, 0.22, 9]] as const)
    .map(([x, y, z, yaw, length, height, dense, seed], i) => fix(`cloud${i}`, 'sumela_cloud', [x, y, z], yaw, { length, height, dense, seed })),
  fix('birds0', 'sumela_birds', [-66, 206, 10], 0, { count: 9, radius: 22, seed: 2 }), fix('birds1', 'sumela_birds', [40, 92, 118], 40, { count: 6, radius: 18, seed: 5 }),
];

// ───────── the shoulder, the path, the stream meadow

/** Boards on the very edge, 130 m above the roofs. */
const RIM: Vec3 = [LOOKOUT[0], r2(upland(LOOKOUT[0] - 1.5, LOOKOUT[1]) + 0.55), LOOKOUT[1]];
const deckYaw = facing(-92 - DECK[0], 14 - DECK[1]);
/** Railing on the open side of the path, in pieces that follow its slope. */
const railing: ObjectDef[] = [];
for (let i = 6, n = 0; i + 4 < WAY.length - 6; i += 4) {
  const a = WAY[i]!, b = WAY[i + 4]!, dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
  const drop = (s: number): number => (a[2] + b[2]) / 2 - ground(mx + nx * s * 6, mz + nz * s * 6), side = drop(1) > drop(-1) ? 1 : -1; if (drop(side) < 1.6 || n % 11 === 10) { n++; continue; }
  const o = side * 1.75, pa = ground(a[0] + nx * o, a[1] + nz * o), pb = ground(b[0] + nx * o, b[1] + nz * o);
  railing.push(fix(`rail${n++}`, 'wooden_fence', [mx + nx * o, (pa + pb) / 2 - 0.05, mz + nz * o], facing(dx, dz) + 90, { kind: 'rail', length: Math.round(l * 2) / 2 + 0.5, height: 1.1, rise: Math.max(-3, Math.min(3, Math.round((pb - pa) * 20) / 20)), seed: 1 + (n % 4) }));
}
const valley: ObjectDef[] = [
  fix('deck', 'sumela_deck', [DECK[0], ground(DECK[0] - 3, DECK[1] + 2) - 0.2, DECK[1]], deckYaw, { width: 9, depth: 7 }),
  fix('rim_deck', 'sumela_deck', [RIM[0], RIM[1] - 0.9, RIM[2]], facing(1, 0), { width: 4.5, depth: 3.5, seed: 4 }),
  fix('bridge', 'stone_bridge', [BRIDGE[0], 0, BRIDGE[1]], 0, { length: 28, width: 4, arches: 1, clearance: 4.3, hump: 1.5, seed: 3 }),
  put('teahouse', 'sumela_teahouse', HOUSE, facing(-1, 0.25) - 90, undefined, 0.1),
  ...([[66, 50, 20], [73, 44, 74], [70, 57, 130], [62, 59, 40]] as const).map(([x, z, yaw], i) => put(`table${i}`, 'picnic_table', [x, z], yaw, { kind: 'old', set: i % 2 === 0, seed: i + 1 })),
  put('bench0', 'bench', [79, 40], -90), put('bench1', 'bench', [80, 52], -90), put('lamp0', 'street_lamp', [70, 27], 0), put('lamp1', 'street_lamp', [48, 26.5], 0),
  ...([[78, 32, 88, 7], [81.5, 58, 66, 7], [76, 65, 40, 6]] as const).map(([x, z, yaw, length], i) => put(`fence${i}`, 'wooden_fence', [x, z], yaw, { kind: 'rail', length, height: 1.1, seed: i + 2 })),
  put('log0', 'log_a', [77, 72], 30), put('log1', 'log_a', [103, 88], 100), put('log2', 'log_a', [79, -64], 64), put('log3', 'log_a', [89, 196], 118),
];

// ───────── courses

/** A place to fly through in the direction (dx, dz). */
const point = (pos: Vec3, dx: number, dz: number, w: number, h: number, kind: GateDef['kind'] = 'checkpoint'): GateDef => ({ pos, rot: [0, facing(dx, dz), 0], size: [w, h], kind });
const START: XZ = [-6, 94], onWater = (z: number, h: number): Vec3 => [r2(stream(z)), h, z], up = (z: number, h: number, toZ: number, w = 9, k: GateDef['kind'] = 'checkpoint'): GateDef => point(onWater(z, h), stream(z + Math.sign(toZ - z) * 6) - stream(z), Math.sign(toZ - z) * 6, w, 5, k);

const dive: CourseDef = {
  id: 'karadag', name: L('Karadağ dive', 'Karadağ dalışı'), kind: 'freestyle_line', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 58.5, silver: 44, gold: 36.3, author: 32.4 },
  gates: [point([-88, 308, -8], 1, 0, 14, 9), { pos: [-79, 262, -9], rot: [-90, facing(1, 0), 0], size: [14, 12], kind: 'dive' }, { pos: [-77, 196, -8], rot: [-78, facing(1, 0), 0], size: [13, 12], kind: 'dive' }, point([-46, 124, -14], 34, -4, 16, 11), point([6, 62, -26], 30, -4, 14, 9), up(-34, 4.4, 0, 12), { object: 'bridge', opening: 0, both: true }, up(66, 3.6, 100), up(104, 3.6, 130, 9, 'finish')],
};
const lap: CourseDef = {
  id: 'kemer', name: L('Under the arches', 'Kemer altı'), kind: 'race', laps: 3, drone: 'race-5', medals: { bronze: 172, silver: 129, gold: 106.9, author: 95.5 },
  gates: [{ object: 'g_start' }, point([-56, 154, 88], -46, 0, 14, 10), { object: 'aqueduct', opening: 2, both: true }, { object: 'aqueduct', opening: 8, both: true }, point([-80, 181, 12], -2, -30, 14, 11), point([-66, 160, -52], 30, -22, 16, 12), point([-14, 82, -44], 40, 22, 15, 11), point([33, 52, 40], 3, 30, 13, 10), point([20, 61, FALL.z], 0, 1, 7, 8), point([36, 96, 176], -2, 20, 16, 12), point([18, 119, 150], -4, -30, 14, 10)],
};
const run: CourseDef = {
  id: 'altindere', name: L('Altındere stream run', 'Altındere koşusu'), kind: 'sprint', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 38.5, silver: 29, gold: 23.8, author: 21.3 },
  gates: [up(300, 3.4, 0), { object: 'g_water0' }, up(196, 3, 0), up(142, 3, 0), { object: 'g_water1' }, up(62, 3, 0), { object: 'bridge', opening: 0 }, up(-30, 2.8, -100), { object: 'g_water2' }, up(-130, 3, -200), up(-196, 4.5, -300, 11, 'finish')],
};
const inWater = (id: string, z: number, color: string, number: number): ObjectDef => { const x = stream(z), h = ground(x, z); return fix(id, 'gate_champ', [x, h - 0.1, z], facing(stream(z - 6) - x, -6), { width: 3.6, height: 2.3, raise: r2(Math.max(0.4, 0.75 - h)), color, accent: INK, sponsor: 'nordprop', number }); };
const race: ObjectDef[] = [
  put('g_start', 'finish_arch', START, facing(-1, 0.1), { width: 6.5, height: 3.6, color: INK, accent: ORANGE }),
  put('pad1', 'pad_launch', [73, 52], 90, { diameter: 1.1, color: ORANGE, accent: INK }, 0.05),
  inWater('g_water0', 252, YELLOW, 1), inWater('g_water1', 100, BLUE, 2), inWater('g_water2', -78, ORANGE, 3),
  put('gear', 'gear_table', [5, 81], 200, { seed: 5 }), put('flag0', 'flag_feather', [-3.5, 100.5], 90, { height: 3.4, color: ORANGE, accent: WHITE, sponsor: 'airmode' }),
];

/** Where each line runs, with the places between the gates that bend it. */
const LINES: Vec3[][] = [
  [[-88, 308, -8], [-79, 262, -9], [-77, 190, -9], [-46, 124, -14], [6, 62, -26], [50, 26, -34], [84, 5, -34], [98, 3, 0]],
  [[START[0], ground(...START) + 2, START[1]], [-56, 154, 88], [-94, 180, 84], [-99, 180, 76], [-90, 180, 64], [-80, 181, 12], [-66, 160, -52], [-40, 118, -56], [-14, 82, -44], [16, 62, -14], [31, 52, 20], [33, 54, 40], [30, 62, 84], [20, 62, 126], [27, 78, 152], [36, 96, 176], [30, 114, 184], [18, 119, 150], [9, 114, 104], [0, 111, 86], [START[0], ground(...START) + 2, START[1]]],
  Array.from({ length: 28 }, (_, i): Vec3 => onWater(310 - i * 19, 3)),
];

const spot = (en: string, tr: string, pos: Vec3, to: Vec3): NonNullable<MapDef['spots']>[number] => ({ name: L(en, tr), pos, yaw: r2(facing(to[0] - pos[0], to[2] - pos[2])), pitch: r2((Math.atan2(to[1] - pos[1], Math.hypot(to[0] - pos[0], to[2] - pos[2])) * 180) / Math.PI) });

const map: MapDef = {
  version: 1, id: 'sumela', name: L('Sümela', 'Sümela'), author: 'AIRMODE',
  blurb: L('A monastery glued into a cliff high above a spruce valley. Drop from the rim past its windows, thread the aqueduct, slip behind the waterfall. In 2010 the first liturgy in 88 years was held here.', 'Ladin ormanının üstünde, sarp kayanın koynuna kurulmuş bir manastır. Tepeden pencerelerin önüne dal, su kemerinin gözlerinden geç, şelalenin arkasına süzül. 2010\'da burada 88 yıl aradan sonra ilk ayin yapıldı.'),
  category: 'cinematic', scale: 'large', difficulty: 4, tags: ['turkiye', 'mountain', 'dive', 'gaps', 'forest', 'mist', 'race'], drone: 'vanta-5-freestyle',
  env: {
    // The front looks east: only the morning lights it
    sky: 'misty', sky_rotation: 20, exposure: 0, floodlight: { elevation: 34, azimuth: 118, lux: 21000, radius: 900, color: '#ffe3bd', glow: 2.4 }, fog: { density: 0.0015, height_falloff: 0.006, base_y: 20 },
    grade: { contrast: 1.17, saturation: 1.12, temperature: 0.02 }, bloom: 0.5, wetness: 0.3, wind: { x: 0.8, z: -1.2, turbulence: 0.2, gust: 0.25 }, temperature_c: 12, air_density: 1.09, ambience: ['forest', 'river', 'wind'],
  },
  terrain: {
    size: SIZE, resolution: RES, horizon: 'mountains', ops: OPS, sculpt: sculpt(), paint: paint(), grass: { density: 0.6, height: 0.28 },
    layers: [
      { texture: 'forrest_ground_01', grass: 0.95, cover: 'forest', albedo: '#3d4327' },
      { texture: 'leafy_grass', mask: 'noise', noise: 0.8, grass: 0.9, cover: 'forest', tint: '#5d7a4e' },
      { texture: 'leafy_grass', mask: 'paint2', noise: 0.5, grass: 1, cover: 'meadow', tint: '#73915f' },
      { texture: 'gravel_ground_01', mask: 'paint1', noise: 0.6, grass: 0.1, cover: 'forest', albedo: '#6f675a' },
      { texture: 'gravel_ground_01', mask: 'paint0', noise: 0.6, grass: 0.04, cover: 'none', scale: 3.4, albedo: '#565650', material: 'rock' },
      { texture: 'rock_face_03', slope: [47, 56, 90, 91], noise: 0.6, scale: 6, albedo: '#57564f', material: 'rock' },
    ],
  },
  water: { y: 0, kind: 'river', wave: 0.08, clarity: 1.3, color: '#33473f', flow: [0, -1.9], bounds: { x: 92, z: 0, hx: 40, hz: 512 } },
  objects: [...monastery, ...air, ...valley, ...railing, ...race, ...woods(LINES)],
  // Beyond the flying area, seen only from high up
  scatter: [{ items: [1, 2, 3].map((variant) => ({ prefab: 'tree_spruce', params: { variant, height: 26 } })), count: 260, seed: 4, exclude: [{ x: 0, z: 0, r: 575 }], scale: [0.9, 1.3], min_distance: 8, sink: 0.6 }],
  spawns: [
    { pos: [DECK[0], r2(ground(DECK[0] - 3, DECK[1] + 2) + 0.75), DECK[1]], yaw: r2(deckYaw) },
    { pos: [RIM[0], RIM[1] + 0.05, RIM[2]], yaw: facing(1, 0) },
    { pos: [73, 0.1, 52], yaw: r2(facing(100 - 73, 22 - 52)), snap: true },
    { pos: [CAMP[0], 0.1, CAMP[1]], yaw: r2(facing(-1, -12)), snap: true },
  ],
  courses: [dive, lap, run],
  spots: [
    spot('The facade', 'Ön cephe', [-46, 172, 34], [-92, 176, 4]), spot('Aqueduct and stair', 'Su kemeri ve merdiven', [-62, 176, 104], [-96, 178, 66]), spot('Courtyard and rock church', 'Avlu ve Kaya Kilisesi', [-101, 179.5, 8], [-116, 175, -14]),
    spot('Edge of the Karadağ', 'Karadağ\'ın kenarı', [-86, 306, 14], [20, 120, 30]), spot('Behind the waterfall', 'Şelalenin arkası', [22, 64, 116], [24, 62, 140]), spot('Old bridge', 'Taş köprü', [r2(stream(50)), 3.4, 50], [100, 4, 22]), spot('Tea house', 'Çay evi', [80, 7, 62], [55, 6, 40]),
  ],
  bounds: { radius: 365, ceiling: 410 },
  probe: { min: [-128, 168, -40], max: [-88, 200, 48], cell: 5 },
  thumb: { pos: [-40, 181, 66], yaw: r2(facing(-52, -68)), pitch: -4, fov: 66 },
};
export default map;
