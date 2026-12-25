// Alpine Dive: a cirque in the last sun of a winter day. Cable car station at 600 m, frozen tarn at 200 m, and three couloirs to surf in between.
import { L } from '../core/i18n';
import type { CourseDef, MapDef, ObjectDef, PrefabParams, ScatterDef, Vec3 } from '../core/types';
import './alpine-dive/prefabs';
import { atTop, BRIDGE, BRIDGE_Y, DOCK, facing, HUT, LINE, LINE_YAW, onLine, ROPE, SUMMIT, SUPPORTS, TOP, TOP_Y, VALLEY, VALLEY_Y, type XZ } from './alpine-dive/plan';
import { ICE, ROAD, terrain } from './alpine-dive/terrain';

const row = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
/** Stands on the ground; `y` is an offset. */
const put = (id: string, prefab: string, at: XZ, yaw = 0, params?: PrefabParams, y = 0, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos: [at[0], y, at[1]], rot: [0, yaw, 0], snap: true, ...(params ? { params } : {}), ...more });
/** Absolute height, for everything that belongs to a structure or stands on the ice. */
const fix = (id: string, prefab: string, pos: Vec3, yaw = 0, params?: PrefabParams, more?: Partial<ObjectDef>): ObjectDef => ({ id, prefab, pos, rot: [0, yaw, 0], ...(params ? { params } : {}), ...more });
let state = 20;
const rnd = (): number => { state = (state * 16807) % 2147483647; return state / 2147483647; };
const between = (a: number, b: number): number => a + (b - a) * rnd();

const RED = '#b3221c', INK = '#14181d', WHITE = '#f2f1ec', ORANGE = '#f26a1b', BLUE = '#12459c', YELLOW = '#f2c21a', GREEN = '#0c5f4c';

// ───────── cable car

const top: ObjectDef[] = [
  fix('station', 'cable_station', [TOP[0], TOP_Y, TOP[1]], LINE_YAW, { terrace: true, deep: 11, snow: 0.6 }),
  fix('line', 'cableway', [TOP[0], TOP_Y + ROPE, TOP[1]], LINE_YAW, {
    length: LINE, drop: TOP_Y - VALLEY_Y, sag: 0.03, speed: 7, phase: 0.42, color: RED,
    ...Object.fromEntries(SUPPORTS.flatMap((s, i) => [[`d${i + 1}`, s.d], [`y${i + 1}`, TOP_Y + ROPE - s.ground - s.height]])),
  }),
  ...SUPPORTS.map((s, i) => fix(`support${i + 1}`, 'cable_support', [onLine(s.d)[0], s.ground, onLine(s.d)[1]], LINE_YAW, { height: s.height, deep: i < 2 ? 9 : 3 })),
  fix('pad', 'pad_launch', atTop(18.4, DOCK, -6.9), LINE_YAW + 45, { diameter: 1.4, color: ORANGE, accent: INK }),
  fix('flag_l', 'flag_feather', atTop(15.6, DOCK, -8.35), LINE_YAW - 45, { height: 3.6, color: ORANGE, accent: INK, side: 'right' }),
  fix('flag_r', 'flag_feather', atTop(19.8, DOCK, -4.2), LINE_YAW - 45, { height: 3.6, color: ORANGE, accent: INK, side: 'left' }),
  ...row(3, (i) => fix(`deck_table${i}`, 'picnic_table', atTop(11.2 + (i % 2) * 3.4, DOCK, -4.6 + i * 3.6), LINE_YAW + [4, -7, 12][i]!, { set: i !== 1, seed: i + 3 })),
  fix('deck_bench', 'bench', atTop(8.3, DOCK, -5.4), LINE_YAW + 90, { length: 2.4 }),
  fix('deck_sock', 'wind_sock', atTop(8.6, DOCK, -8), LINE_YAW, { height: 4.6, size: 1.6 }),
  fix('station_mast', 'antenna_mast', atTop(-5.4, 11.3, 6.6), LINE_YAW, { height: 6, dish: true }),
  put('station_radio', 'radio_mast', [452, -168], 30, { height: 34, guys: 2, width: 0.8, wear: 0.15 }, -0.4),
  put('station_sign', 'trail_sign', [386, -222], 40, { seed: 2 }),
  put('station_groomer', 'snow_groomer', [404, -221], -62, { color: '#c9871a' }, 0.02),
];
const bottom: ObjectDef[] = [
  fix('valley_station', 'cable_station', [VALLEY[0], VALLEY_Y, VALLEY[1]], LINE_YAW + 180, { terrace: false, deep: 5, snow: 0.7, seed: 4 }),
  ...row(7, (i) => put(`car${i}`, 'car', [-158 + (i % 4) * 5.6 + (i > 3 ? 3 : 0), 626 + Math.floor(i / 4) * 13], 36 + (i > 3 ? 180 : 0) + between(-4, 4), { body: ['suv', 'hatch', 'sedan', 'suv', 'hatch', 'coupe', 'suv'][i]!, paint: ['graphite', 'red', 'silver', 'white', 'blue', 'black', 'sand'][i]!, seed: i + 5 })),
  put('van', 'van', [-124, 628], 40, { paint: 'white', seed: 3 }),
  put('bus', 'bus', [-172, 611], 52, { paint: 'blue', seed: 2 }),
  put('ski_school', 'log_cabin', [-112, 596], -150, { lit: 0.8, seed: 5 }),
  put('valley_sign', 'trail_sign', [-133, 594], 10, { seed: 6 }),
  put('valley_groomer', 'snow_groomer', [-104, 568], 118, { color: RED }, 0.02),
  ...row(4, (i) => put(`lamp${i}`, 'street_lamp', ([[-120, 645], [-163, 641], [-181, 606], [-138, 606]] as XZ[])[i]!, [220, 130, 90, 0][i]!, { style: 'classic', height: 5, on: true })),
  put('parking_sign', 'road_sign', [-112, 648], 200, { kind: 'parking' }),
  put('curve_sign', 'road_sign', [-190, 516], 180, { kind: 'curve' }),
];

/** Ploughed snow on both sides of the road, with gaps for the car park and the race. */
const banks: ObjectDef[] = [];
for (let i = 0; i + 1 < ROAD.length; i++) {
  const [a, b] = [ROAD[i]!, ROAD[i + 1]!], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(d / 15));
  for (let k = 0; k < n; k++) for (const s of [-1, 1]) {
    const t = (k + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, ux = (b[0] - a[0]) / d, uz = (b[1] - a[1]) / d, off = between(4.7, 5.3), h = between(0.5, 1.25);
    const at: XZ = [x - uz * off * s, z + ux * off * s];
    if ((at[1] > 296 && at[1] < 402 && at[0] < -160) || (Math.hypot(at[0] + 141, at[1] - 634) < 27) || (at[1] > 552 && at[1] < 612 && s > 0)) continue;
    // Steep side to the road
    banks.push(put(`bank${i}_${k}${s > 0 ? 'r' : 'l'}`, 'snow_bank', at, facing(ux, uz) + (s > 0 ? -90 : 90), { length: Math.round(d / n + 2.5), height: Math.round(h * 5) / 5, width: 2.6, seed: 1 + Math.floor(rnd() * 5) }, -0.05));
  }
}
banks.push(...row(5, (i) => { const a = [200, 245, 290, 20, 60][i]! * Math.PI / 180; return put(`lot_bank${i}`, 'snow_bank', [-141 + Math.sin(a) * 23, 634 + Math.cos(a) * 21], (a * 180) / Math.PI + 180, { length: 15, height: 1.8, width: 4.5, seed: i + 1 }, -0.1); }));

// ───────── mountain

const [bw, be] = BRIDGE, bridgeSpan = Math.hypot(be[0] - bw[0], be[1] - bw[1]);
const hut: ObjectDef[] = [
  fix('hut', 'alpine_hut', [HUT[0], 440, HUT[1]], 196, { snow: 0.6, lit: 1, seed: 2 }),
  put('hut_bench', 'bench', [134, -9.4], 14, { length: 2.2 }),
  put('hut_table', 'picnic_table', [129, -13], 30, { set: true, seed: 2 }),
  put('hut_sign', 'trail_sign', [127, -7], 70, { seed: 3 }),
  put('hut_mast', 'antenna_mast', [148.5, -28], 0, { height: 5, dish: true }),
  put('hut_wood', 'log_a', [148, -14], 70),
  put('hut_groomer', 'snow_groomer', [153, -36], 60, { color: RED }, 0.02),
  put('hut_solar', 'solar_array', [133, -30.5], 196, { columns: 4, rows: 2 }),
  fix('bridge', 'rope_footbridge', [(bw[0] + be[0]) / 2, BRIDGE_Y[0], (bw[1] + be[1]) / 2], (Math.atan2(-(be[1] - bw[1]), be[0] - bw[0]) * 180) / Math.PI, { span: bridgeSpan, sag: 3.6, rise: BRIDGE_Y[1] - BRIDGE_Y[0], clear: 34 }),
  put('bridge_sign', 'trail_sign', [131, 5], -60, { seed: 5 }),
];
/** Fences above the hut: x, z, yaw with +Z down the slope, slope, length. */
const FENCES: [number, number, number, number, number][] = [[181, -119, 36, 35, 16], [235, -101, 13, 48, 20], [260, -121, 12, 37, 16], [131, -161, 24, 42, 16], [170, -141, 4, 48, 20], [150, -186, 34, 48, 16], [212, -96, -20, 44, 12]];
const mountain: ObjectDef[] = [
  put('cross', 'summit_cross', SUMMIT, 150, { height: 5.5 }, -0.1),
  put('summit_flag', 'wind_sock', [-206, -476], 0, { height: 3, size: 1.1 }),
  put('window', 'rock_arch', [206, -237], facing(-50, 95), { variant: 3, kind: 'granite', span: 32, height: 24, thickness: 6, cap: 'snow' }, -5),
  ...([[338, -224, 17, 7, 2], [316, -240, 25, 9, 4], [297, -218, 15, 6, 1], [276, -236, 29, 10, 5], [251, -221, 18, 8, 3], [262, -256, 13, 6, 6], [226, -262, 16, 7, 2]] as const).map(([x, z, height, width, variant], i) => put(`needle${i}`, 'rock_pillar', [x, z], i * 71, { variant, kind: 'granite', height, width, cap: 'snow' }, -2.5)),
  put('arch', 'rock_arch', [-131, -262], facing(38, 80), { variant: 5, kind: 'granite', span: 22, height: 15, thickness: 5, cap: 'snow' }, -3),
  put('icefall', 'icefall', [-1, 97], 0, { width: 17, height: 78, lean: 33, deep: 7, seed: 3 }, 0),
  put('icefall_side', 'icefall', [-23, 96], 6, { width: 8, height: 44, lean: 34, deep: 6, seed: 9 }, 0),
  ...FENCES.map(([x, z, yaw, slope, length], i) => put(`fence${i}`, 'avalanche_fence', [x, z], yaw, { length, slope, seed: i + 1 }, 0)),
];

/** Markers of the ski run from the valley station up to the shore, blue on both sides. */
const PISTE: XZ[] = [[-112, 548], [-92, 512], [-88, 476], [-104, 446]];
const piste = PISTE.flatMap((p, i) => [-1, 1].map((s) => put(`piste${i}${s > 0 ? 'r' : 'l'}`, 'piste_pole', [p[0] + s * 13, p[1] + s * 5], i * 40, { color: '#1f4fa8' })));

// ───────── race on the lake

const course: ObjectDef[] = [
  fix('gp_arch', 'finish_arch', [38, ICE, 396], facing(-58, 24), { width: 8, height: 4, color: INK, accent: ORANGE }),
  fix('gp_podium', 'start_podium', [46.5, ICE, 392.5], facing(-58, 24), { count: 6, tilt: 30 }),
  put('gp2', 'gate_7x6', [-21, 428], facing(-50, 27), { color: YELLOW, accent: INK, sponsor: 'kestrix', number: 2 }),
  put('gp4', 'gate_champ', [-133, 474], facing(-60, -14), { color: BLUE, accent: WHITE, sponsor: 'nordprop', number: 4 }),
  put('gp6', 'gate_7x6', [-161, 268], facing(38, -36), { color: GREEN, accent: WHITE, sponsor: 'volterra', number: 6 }),
  put('gp7', 'gate_champ', [-92, 240], facing(60, -4), { color: RED, accent: WHITE, sponsor: 'signal9', number: 7 }),
  put('gp8', 'gate_hoop', [-6, 227], facing(60, 0), { diameter: 2.6, height: 3.2, color: ORANGE }),
  put('gp9', 'gate_champ', [70, 250], facing(50, 34), { color: YELLOW, accent: INK, sponsor: 'kestrix', number: 9 }),
  fix('gp10', 'pylon_air', [97, ICE, 306], facing(-6, 40), { height: 7, color: RED, accent: WHITE, sponsor: 'signal9', side: 'right' }),
  put('gp11', 'gate_7x6', [85, 364], facing(-24, 36), { color: BLUE, accent: WHITE, sponsor: 'nordprop', number: 11 }),
  fix('finish', 'gate_inflatable', [-14, ICE, 296], 180, { width: 7, height: 4.6, color: RED, accent: WHITE, sponsor: 'airmode', finish: true }),
];
const paddock: ObjectDef[] = [
  ...row(3, (i) => put(`tent${i}`, 'pilot_tent', [78 + i * 6.4, 415 + i * 5], 140 + i * 4, { width: 4, depth: 3, color: [ORANGE, INK, BLUE][i]!, accent: WHITE, sponsor: ['airmode', 'kestrix', 'nordprop'][i]!, walls: 'back' })),
  put('gear', 'gear_table', [75, 424], 120, { seed: 4 }),
  put('power', 'race_generator', [104, 425], 60),
  put('stand', 'spectator_stand', [66, 435], 158, { length: 12, rows: 4 }),
  ...row(3, (i) => put(`barrier${i}`, 'crowd_barrier', [44 + i * 9.4, 425 - i * 2.2], 193, { count: 4, banner: true, sponsor: ['airmode', 'volterra', 'poyraz'][i]! })),
  ...row(4, (i) => fix(`ice_flag${i}`, 'flag_feather', [[24, ICE, 392], [28, ICE, 409], [-84, ICE, 262], [90, ICE, 330]][i] as Vec3, facing(-58, 24), { height: 4, color: [ORANGE, BLUE, YELLOW, RED][i]!, accent: WHITE, sponsor: ['airmode', 'nordprop', 'kestrix', 'signal9'][i]!, side: i === 1 ? 'left' : 'right' })),
];
const shore: ObjectDef[] = [
  fix('gallery', 'avalanche_gallery', [-178, 205.02, 345], 0, { bays: 10, bay: 6, snow: 1.1, lights: true, seed: 3 }),
  put('closed', 'crowd_barrier', [-141, 241], facing(28, -26), { count: 4, banner: false }),
  put('closed_sign', 'road_sign', [-146, 243], facing(28, -26) + 180, { kind: 'noentry' }),
  put('closed_bank', 'snow_bank', [-133, 233], facing(28, -26) + 180, { length: 16, height: 2.6, width: 8, seed: 4 }, -0.1),
  fix('pier', 'pier', [-117, ICE + 0.05, 312], 68, { length: 16, height: 1, depth: 4, rail: 'one', lamps: true, lit: 1 }),
  fix('boat', 'rowing_boat', [-104, ICE + 0.02, 318], 24, { color: 'green', bob: 0 }, { rot: [2, 24, 7] }),
  put('boathouse', 'log_cabin', [-140, 303], 68, { lit: 0.5, seed: 2 }),
];

// ───────── nature

const TARN = [{ x: -30, z: 335, r: 106 }, { x: 48, z: 292, r: 86 }, { x: -86, z: 372, r: 74 }, { x: 20, z: 380, r: 68 }];
const PLACES = [...TARN, { x: -150, z: 565, r: 34 }, { x: -141, z: 634, r: 27 }, { x: 80, z: 424, r: 26 }, { x: -178, z: 345, r: 16 }, { x: -98, z: 500, r: 26 }];
const spruce = (height: number, weight = 1): ScatterDef['items'] => row(4, (i) => ({ prefab: 'tree_spruce', weight, params: { variant: i + 1, height: height + i * 1.5, snow: true } }));
const wood = (x: number, z: number, r: number, count: number, seed: number, items: ScatterDef['items'], more: Partial<ScatterDef> = {}): ScatterDef =>
  ({ items, count, seed, area: { shape: 'circle', x, z, r }, height: [100, 330], slope_max: 44, min_distance: 3.2, scale: [0.75, 1.25], cluster: 0.55, sink: 0.25, exclude: PLACES, ...more });
const boulders = (x: number, z: number, r: number, count: number, seed: number, size: number, height: [number, number], more: Partial<ScatterDef> = {}): ScatterDef => ({
  items: row(4, (i) => ({ prefab: 'rock_cluster', params: { variant: i + 1, kind: 'granite', size: size * (0.7 + 0.3 * i), count: 3 + i * 2, cap: 'snow' } })),
  count, seed, area: { shape: 'circle', x, z, r }, height, slope_max: 46, min_distance: 6, scale: [0.6, 1.5], cluster: 0.6, align: 0.6, sink: 0.35, exclude: PLACES, ...more,
});
const scatter: ScatterDef[] = [
  wood(-330, 470, 170, 330, 11, spruce(15)), wood(330, 470, 190, 330, 12, spruce(15)), wood(-300, 690, 150, 170, 13, spruce(17)), wood(250, 700, 170, 200, 14, spruce(17)),
  // Singles and small groups on the valley floor, crippled ones up to the tree line
  wood(40, 600, 190, 90, 15, spruce(12), { cluster: 0.8, slope_max: 25 }),
  wood(0, 330, 330, 130, 16, spruce(6), { height: [200, 345], cluster: 0.7 }),
  wood(0, 420, 330, 120, 17, row(4, (i) => ({ prefab: 'sapling_spruce', params: { variant: i + 1, height: 2.2, snow: true } })), { height: [120, 350], min_distance: 1.5, sink: 0.12 }),
  wood(0, 400, 360, 40, 18, row(3, (i) => ({ prefab: 'tree_snag', params: { variant: i + 1, height: 9, snow: true } })), { height: [190, 340], cluster: 0.2 }),
  boulders(0, 330, 260, 90, 21, 1.6, [198, 330]), boulders(60, -60, 260, 130, 22, 2.2, [330, 600]), boulders(-220, -180, 260, 120, 23, 2.4, [330, 700], { cluster: 0.4 }), boulders(330, -160, 170, 60, 24, 2.6, [400, 640]),
];

// ───────── lines

const dive: CourseDef = {
  id: 'dive', name: L('The Dive', 'Büyük Dalış'), kind: 'sprint', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 54, silver: 40, gold: 34, author: 30 },
  gates: [
    { pos: atTop(18.6, DOCK + 2.2, -7.1), rot: [0, LINE_YAW - 45, 0], size: [6, 4.2] },
    { pos: [306, 571, -228], rot: [0, 80, 0], size: [14, 11], kind: 'checkpoint' },
    { object: 'window' },
    { pos: [92, 431, -42], rot: [0, 165, 0], size: [13, 10], kind: 'checkpoint' },
    { object: 'finish', kind: 'finish' },
  ],
};
const summit: CourseDef = {
  id: 'summit', name: L('Summit to ice', 'Zirveden buza'), kind: 'freestyle_line', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 52, silver: 39, gold: 32, author: 28 },
  gates: [{ pos: [-203, 850, -456], rot: [0, 200, 0], size: [9, 7] }, { object: 'arch' }, { pos: [-76, 455, -72], rot: [0, 170, 0], size: [16, 12], kind: 'checkpoint' }, { object: 'finish', kind: 'finish' }],
};
const gp: CourseDef = {
  id: 'ice-gp', name: L('Tarn Grand Prix', 'Buz Gölü Grand Prix'), kind: 'race', laps: 2, drone: 'race-5', medals: { bronze: 110, silver: 82, gold: 68, author: 61 },
  gates: [
    { object: 'gp_arch' }, { object: 'gp2' }, { object: 'support3', opening: 0 }, { object: 'gp4' }, { object: 'gallery', opening: 0 }, { object: 'gp6' }, { object: 'gp7' },
    { object: 'gp8' }, { object: 'gp9' }, { object: 'gp10', kind: 'flag' }, { object: 'gp11' },
  ],
};

const map: MapDef = {
  version: 1, id: 'alpine-dive', name: L('Alpine Dive', 'Alp Dalışı'), author: 'Airmode',
  blurb: L('Four hundred metres of snow and rock below the cable car station. Surf the couloirs, dive under the footbridge and pull out over the frozen tarn.', 'Teleferik istasyonunun altında dört yüz metre kar ve kaya. Kulvarlarda kay, asma köprünün altından dal, donmuş gölün üstünde topla.'),
  category: 'cinematic', scale: 'large', difficulty: 3, tags: ['mountain', 'snow', 'dive', 'surf', 'long range'], drone: 'vanta-5-freestyle',
  env: {
    sky: 'high_clouds', sky_rotation: -47, exposure: 0, fog: { density: 0.00016, height_falloff: 0.0025, base_y: 180 },
    grade: { contrast: 1.06, saturation: 1.05, temperature: -0.03 }, bloom: 0.5, weather: { type: 'snow', amount: 0.12 },
    wind: { x: 1.5, z: -2.5, turbulence: 0.5, gust: 0.5 }, temperature_c: -9, air_density: 1.02, ambience: ['wind'],
  },
  terrain,
  water: { y: ICE, wave: 0, frozen: true, kind: 'lake', bounds: { x: -17, z: 337, hx: 138, hz: 100 } },
  objects: [...top, ...bottom, ...banks, ...hut, ...mountain, ...piste, ...course, ...paddock, ...shore],
  scatter,
  spawns: [
    { pos: atTop(18.4, DOCK + 0.1, -6.9), yaw: 92 },
    { pos: [-207, 0.15, -466], yaw: 196, snap: true },
    { pos: [58, ICE + 0.1, 387.8], yaw: facing(-58, 24) },
    { pos: [122, 0.15, -30], yaw: 122, snap: true },
    { pos: [-120, 0.15, 580], yaw: -30, snap: true },
  ],
  courses: [dive, summit, gp],
  spots: [
    { name: L('Sun deck', 'Güneş terası'), pos: atTop(22, DOCK + 5, -14), yaw: LINE_YAW + 130, pitch: -14 },
    { name: L('The window', 'Kaya penceresi'), pos: [238, 520, -285], yaw: facing(-32, 48), pitch: -8 },
    { name: L('Summit cross', 'Zirve haçı'), pos: [-226, 858, -484], yaw: facing(30, 26), pitch: -14 },
    { name: L('Hut couloir', 'Kulübe kulvarı'), pos: [86, 452, -70], yaw: 180, pitch: -32 },
    { name: L('Footbridge', 'Asma köprü'), pos: [84, 404, 62], yaw: 0, pitch: 12 },
    { name: L('Frozen waterfall', 'Donmuş şelale'), pos: [22, 262, 152], yaw: 24, pitch: 18 },
    { name: L('Avalanche gallery', 'Çığ galerisi'), pos: [-178, 208, 402], yaw: 0 },
    { name: L('The tarn', 'Buz gölü'), pos: [36, 212, 432], yaw: 34, pitch: 4 },
  ],
  bounds: { radius: 770, ceiling: 950 },
  probe: { min: [372, 594.5, -218], max: [420, 611, -168], cell: 1.8 },
  thumb: { pos: [380, 616, -170], yaw: 80, pitch: -10, fov: 60 },
};
export default map;
