// Iron Bridge: first light over a strait full of fog. The suspension bridge is closed for painting, so deck, cables and truss belong to the pilots; under it
// lie the ferry, the piers of the railway bridge that was here before, and a rock with an old tower.
import { L } from '../core/i18n';
import type { CourseDef, MapDef, ObjectDef, PrefabParams, ScatterDef, Vec3 } from '../core/types';
import { besideRoad, ground, noise, paint, RES, sculpt, shoreX, SIZE, woods } from './iron-bridge/ground';
import { BATTERY, BRIDGE, CABLE_Z, cableY, FERRY, ISLET, MAST, OLD, QUAY, ROADS, seeded, SUN, TERRACES, TOWER_TOP, TOWER_X, VIEW, type XZ } from './iron-bridge/plan';
import './iron-bridge/prefabs';

/** Compass heading instead of yaw, standing on the ground; `y` is an offset. */
const put = (id: string, prefab: string, at: XZ, heading = 0, params?: PrefabParams, y = 0, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos: [at[0], y, at[1]], rot: [0, -heading, 0], snap: true, ...(params ? { params } : {}), ...more });
/** Absolute height: on the deck, in the water, on the quay. */
const fix = (id: string, prefab: string, pos: Vec3, heading = 0, params?: PrefabParams, roll = 0): ObjectDef => ({ id, prefab, pos, rot: [0, -heading, roll], ...(params ? { params } : {}) });
const row = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
const r2 = (v: number): number => Math.round(v * 100) / 100;

const DECK = BRIDGE.deck, IRON = '#b2402a', ORANGE = '#f26a1b', INK = '#14181d', CYAN = '#22d0ff', AMBER = '#ffae2a';

// ───────── the bridge and the works on it

const bridge: ObjectDef[] = [
  fix('bridge', 'suspension_bridge', [0, 0, 0], 0, { span: BRIDGE.span, side: BRIDGE.side, deck: DECK, width: BRIDGE.width, sag: BRIDGE.sag, truss: BRIDGE.truss, water: 14, color: IRON, wear: 0.22, lights: true }),
  fix('cradle', 'deck_cradle', [60, 30.85, 0], 0, { width: 18, drop: 6 }), fix('cradle_w', 'deck_cradle', [-124, 30.85, 0], 0, { width: 18, drop: 4.5 }),
  // Painters on the southern lane, the northern one stays open
  fix('works_van', 'van', [92, DECK, 3.6], 90, { paint: 'white', seed: 3 }), fix('works_truck', 'truck', [104, DECK, 3.6], 270, { kind: 'flatbed', paint: 'graphite', seed: 5 }), fix('works_cabin', 'site_cabin', [122, DECK, 3.9], 0, { levels: 1, count: 1, color: '#c9ccc4', wear: 0.3, seed: 4 }),
  fix('works_skip', 'skip', [134, DECK, 4], 90, { length: 3.6, color: '#b9791d', seed: 2 }), fix('works_barrels', 'yard_clutter', [112, DECK, 4.4], 0, { type: 'barrels', count: 7, radius: 1.3, fallen: 0.1, seed: 6 }), fix('works_light', 'work_light', [87, DECK, 4.6], 240, { height: 2.6, heads: 2 }), fix('works_light2', 'work_light', [140, DECK, 4.6], 110, { height: 2.6, heads: 2 }),
  ...row(10, (i) => fix(`cone${i}`, 'cone', [84 + i * 6.4, DECK, 0.9 + (i === 0 || i === 9 ? 1.6 : 0)], i * 40, { height: 0.75 })),
  fix('works_scaffold', 'scaffolding', [TOWER_X - 4.4, 4.75, 0], 90, { bays: 4, levels: 9, rows: 1, planks: 0.9, net: 0.55, ties: false, seed: 5 }),
  // Closed at both ends
  ...[-1, 1].flatMap((s) => [fix(`shut${s}`, 'jersey_barrier', [s * 346, 37.96, 2.9], 90, { count: 2, type: 'striped', graffiti: 0, seed: 2 }), fix(`shut_light${s}`, 'work_light', [s * 343, 37.96, 5], s * 90, { height: 2.2, heads: 1 })]),
];

// ───────── what is left of the railway bridge

const T = { width: 7, truss: 7, piers: 'none', use: 'open', color: '#5c4336', wear: 0.85 } as const;
const old: ObjectDef[] = [
  fix('old_west', 'truss_bridge', [-181, 0, OLD.z], 0, { ...T, spans: 2, span: OLD.pitch, height: OLD.deck, seed: 3 }),
  fix('old_east', 'truss_bridge', [149, 0, OLD.z], 0, { ...T, spans: 1, span: OLD.pitch, height: OLD.deck, seed: 5 }),
  // One end slid off its pier and lies in the water
  fix('old_fallen', 'truss_bridge', [-113, 2.1, OLD.z], 0, { ...T, spans: 1, span: OLD.pitch, height: 3, seed: 8 }, 28),
  ...[-181, -137, 127, 171].map((x, i) => fix(`old_pier_w${i}`, 'old_pier', [x, 0, OLD.z], 0, { height: OLD.deck - 0.85, broken: 0, light: false, seed: i + 1 })),
  ...OLD.piers.map((x, i) => fix(`old_pier${i}`, 'old_pier', [x, 0, OLD.z], 0, { height: [14.1, 11, 13, 8.5, 12][i]!, broken: [0, 0.6, 0.35, 0.8, 0.45][i]!, light: i > 0, seed: i + 5 })),
];

// ───────── on the water

const mark = (id: string, x: number, z: number, kind: string): ObjectDef => fix(id, 'buoy', [x, 0, z], 0, { kind, size: 1.7, lit: 1, seed: 1 });
const afloat: ObjectDef[] = [
  fix('ferry', 'strait_ferry', [FERRY.x, 0, FERRY.z], FERRY.heading, { length: FERRY.length, color: '#1c5a48' }),
  ...([[-3, -15, 'graphite', 'suv'], [-2.95, -9.6, 'blue', 'hatch'], [-3.05, 3, 'silver', 'sedan'], [-3, 8.4, 'red', 'hatch']] as const).map(([x, z, paintJob, body], i) => { const a = (FERRY.heading * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return fix(`ferry_car${i}`, 'car', [r2(FERRY.x + x * c - z * s), 2.11, r2(FERRY.z + x * s + z * c)], FERRY.heading, { body, paint: paintJob, seed: i + 3 }); }),
  fix('ship', 'cargo_ship', [104, 0, -352], 188, { length: 150, freeboard: 8, cargo: 0.8, tiers: 4, color: '#27465a', wear: 0.35 }),
  mark('buoy1', -96, -118, 'port'), mark('buoy2', 128, -110, 'starboard'), mark('buoy3', -130, 236, 'port'), mark('buoy4', 128, 238, 'starboard'), mark('buoy5', -60, -292, 'port'), mark('buoy6', 8, -140, 'cardinal'),
  fix('boat1', 'fishing_boat', [219.5, 0, 131], 4, { color: 'blue', lit: 1, seed: 2 }), fix('boat2', 'fishing_boat', [219.6, 0, 163], 182, { color: 'red', lit: 0.4, seed: 5 }), fix('boat3', 'fishing_boat', [150, 0, 62], 300, { color: 'white', lit: 1, seed: 7 }),
  fix('dinghy1', 'rowing_boat', [206, 0, 99], 260, { color: 'green' }), fix('dinghy2', 'rowing_boat', [ISLET.x - 20.5, 0, ISLET.z + 18.5], 30, { color: 'blue' }),
  fix('yacht', 'sailing_boat', [176, 0, 214], 330, { length: 11, sails: 'furled', color: 'navy' }),
];
const rock: ObjectDef[] = [
  put('keep', 'old_tower', [ISLET.x, ISLET.z], 200, { height: 19, roof: 'pyramid', lit: 0.7, seed: 4 }, -0.2), put('keeper', 'harbour_house', [ISLET.x + 8.5, ISLET.z + 3], 110, { paint: 'white', length: 7, floors: 1, lit: 1, seed: 3 }, -0.15),
  put('keep_lamp', 'street_lamp', [ISLET.x - 7, ISLET.z + 8], 30, { style: 'classic', height: 4, on: true }), fix('keep_pier', 'pier', [ISLET.x - 11.5, 0, ISLET.z + 16.4], 215, { length: 14, width: 2, height: 1.4, depth: 4, head: 0, rail: 'none', lamps: false }),
];

/** Fog that hangs around the feet of the towers, in the coves and between the piers. */
const wisps: ObjectDef[] = (() => {
  const rnd = seeded(31), kinds = [{ width: 110, height: 20, strength: 0.6 }, { width: 80, height: 15, strength: 0.75 }, { width: 140, height: 28, strength: 0.45 }];
  const at: XZ[] = [[-200, 6], [-196, -34], [200, 4], [203, -36], [-150, 60], [160, 64], [-205, 130], [120, 190], [-60, -70], [60, -70], [0, 40], [-120, 210], [20, 250], [ISLET.x, ISLET.z - 30], [ISLET.x - 34, ISLET.z + 6], [-190, -150], [-180, -230], [170, -170], [190, -250], [80, -290], [-40, -330], [30, -420], [-60, 340], [-180, 330], [60, 360], [130, 300], [-10, -120], [-100, -20], [90, 8]];
  return at.map(([x, z], i) => fix(`wisp${i}`, 'fog_wisp', [r2(x + (rnd() - 0.5) * 16), r2(1 + rnd() * 3), r2(z + (rnd() - 0.5) * 16)], 0, kinds[i % 3]!));
})();

// ───────── fishing quay in the east

const house = (id: string, x: number, z: number, heading: number, paintJob: string, length: number, floors: number, seed: number, y = 0): ObjectDef => put(id, 'harbour_house', [x, z], heading, { paint: paintJob, length, floors, lit: 0.55, seed }, y);
const FRONT = 90;
const village: ObjectDef[] = [
  ...row(3, (i) => fix(`quay${i}`, 'quay_wall', [QUAY.x, QUAY.y, QUAY.z0 + 20 + i * 40], 270, { length: 40, depth: 9, apron: QUAY.apron, rail: false, seed: 1 + i })),
  house('h1', 255, 97, FRONT, 'red', 9, 2, 1), house('h2', 254.5, 108, FRONT, 'white', 8, 2, 2), house('h3', 255, 129, FRONT, 'ochre', 9, 2, 5), house('h4', 255, 140, FRONT, 'blue', 8, 2, 4), house('h5', 254.5, 151, FRONT, 'white', 9, 3, 6), house('h6', 255, 187, FRONT, 'green', 9, 2, 3), house('h7', 254.6, 198, FRONT, 'yellow', 8, 2, 8),
  ...TERRACES.map(([x, z], i) => house(`up${i}`, x, z, [95, 80, 110, 76][i]!, ['ochre', 'red', 'white', 'green'][i]!, 8 + (i % 2), 2, 11 + i, -0.05)),
  fix('jetty', 'pier', [QUAY.x - 14.6, 0, 100], 270, { length: 30, width: 2.6, height: 2.4, depth: 7, head: 5, rail: 'one', lamps: true, lit: 1 }),
  put('bulbs1', 'quay_bulbs', [243, 141], 0, { length: 24 }, 0, { rot: [0, 90, 0] }), put('bulbs2', 'quay_bulbs', [243, 190], 0, { length: 24 }, 0, { rot: [0, 90, 0] }),
  ...[93, 146, 176, 204].map((z, i) => put(`qlamp${i}`, 'street_lamp', [231, z], 90, { style: 'classic', height: 4.6, on: true })),
  put('pots1', 'harbour_clutter', [232, 141], 20, { seed: 2 }), put('pots2', 'harbour_clutter', [231.5, 186], 190, { seed: 5 }), put('pots3', 'harbour_clutter', [234, 109], 80, { seed: 8 }), put('crates', 'pallet_stack', [236, 158], 12, { type: 'boxes', count: 3, layers: 5, seed: 4 }), put('fish_van', 'van', [240, 163], 80, { paint: 'blue', seed: 2 }), put('quay_car', 'car', [246, 181], 175, { body: 'hatch', paint: 'red', seed: 7 }),
  // Race day on the quay
  put('podium', 'start_podium', [257.5, 118.5], 270, { count: 4, tilt: 30 }), put('tent1', 'pilot_tent', [246, 111.4], 90, { color: '#14181d', accent: '#f26a1b' }), put('tent2', 'pilot_tent', [246, 125.8], 90, { color: '#12459c', accent: '#f2f1ec', sponsor: 'nordprop' }), put('flag1', 'flag_feather', [236.4, 114.2], 270, { side: 'left' }), put('flag2', 'flag_feather', [236.4, 122.8], 270, { side: 'right' }),
];

// ───────── western headland

/** Where the pilots start: at the open edge of the terrace. */
const LAUNCH: XZ = [-273.2, 115.6];
const headland: ObjectDef[] = [
  put('tent', 'pilot_tent', [-294, 113], 40, { color: '#14181d', accent: '#f26a1b' }), put('table', 'gear_table', [-288, 116], 34, { seed: 3 }), put('van', 'van', [-297, 129], 205, { paint: 'sand', seed: 6 }), put('car', 'car', [-291.5, 134], 200, { body: 'suv', paint: 'green', seed: 2 }), put('camper', 'caravan', [-283, 139], 172, undefined),
  put('bench1', 'bench', [-282.5, 108.8], 14, { kind: 'park' }), put('bench2', 'bench', [-268.4, 126.8], 84, { kind: 'park' }), put('sock', 'wind_sock', [-288.4, 108.2], 0, { height: 5 }),
  // The wall is gone where the pilots start: from the ground they look straight out over the strait
  ...[-34, -13, 8, 92, 113, 134].map((h, i) => { const a = (h * Math.PI) / 180; return put(`parapet${i}`, 'stone_wall', [r2(VIEW.x + Math.sin(a) * 17.4), r2(VIEW.z - Math.cos(a) * 17.4)], h, { kind: 'dry', length: 6, height: 0.7, seed: i + 1 }, -0.1); }),
  put('pad', 'pad_launch', LAUNCH, 52, { diameter: 1.4 }, 0.02), put('view_flag1', 'flag_feather', [-276.4, 110.6], 40, { side: 'left' }), put('view_flag2', 'flag_feather', [-268, 120.6], 60, { side: 'right', color: '#12459c' }),
  put('fort1', 'bunker', [BATTERY.x + 6, BATTERY.z + 2], 270, { width: 14, depth: 9, graffiti: 0.7, broken: 0.5, seed: 2 }), put('fort2', 'bunker', [BATTERY.x - 1, BATTERY.z - 13], 292, { width: 10, depth: 8, graffiti: 0.4, broken: 0.7, seed: 7 }), put('fort_rubble', 'rubble_pile', [BATTERY.x - 6, BATTERY.z + 9], 30, { radius: 2.4, bricks: false, seed: 4 }),
  put('mast', 'radio_mast', MAST, 20, { height: 70, width: 1.3, guys: 3, wear: 0.3, seed: 2 }, -0.1),
];

const roads: ObjectDef[] = [
  ...(['west', 'spur', 'east', 'down'] as const).map((way): ObjectDef => ({ id: `road_${way}`, prefab: 'strait_road', pos: [0, 0, 0], params: { way, rail: way !== 'spur' } })),
  // They wait for the bridge to open
  ...([[358, -2.4, 'silver', 'sedan', 90], [365.5, -2.5, 'black', 'suv', 90], [373, -3.4, 'blue', 'hatch', 92]] as const).map(([x, z, p, body, h], i) => put(`queue${i}`, 'car', [x, z], h + 180, { body, paint: p, lights: true, seed: i + 11 }, 0.06)), put('queue_bus', 'bus', [386, -7.4], 283, { paint: 'white', lights: true, seed: 4 }, 0.06),
  ...([[-356, 5.6, 0], [-398, -6, 0], [388, 21, 0], [394, 74, 0], [366, 138, 0], [318, 165, 0]] as const).map(([x, z], i) => put(`rlamp${i}`, 'street_lamp', [x, z], i * 50, { style: 'modern', height: 8, on: true })),
];

// ───────── gates

const led = (id: string, pos: Vec3, heading: number, color: string, raise = 0.5, width = 5.4, height = 3.6): ObjectDef => fix(id, 'gate_led_rect', pos, heading, { width, height, raise, color, color2: '#0a48ff', pattern: 'chase', brightness: 2.6 });
/** Inflatable arch: visible through the fog from far away. */
const arch = (id: string, pos: Vec3, heading: number, color: string, accent = '#f4f2ec', width = 5.6, height = 3.8, more: PrefabParams = {}): ObjectDef => fix(id, 'gate_inflatable', pos, heading, { width, height, color, accent, sponsor: 'poyraz', ...more });
const wet = (id: string, x: number, z: number, heading: number, color: string): ObjectDef[] => [fix(`${id}_float`, 'gate_float', [x, 0, z], heading, { width: 9.2 }), arch(id, [x, 0.55, z], heading, color)];
/** Ring around the southern main cable: the cable runs through its lower half. */
const ring = (id: string, x: number): ObjectDef => fix(id, 'gate_led_circle', [x, r2(cableY(x) - 0.1), CABLE_Z], 90, { size: 6, raise: 0.03, color: AMBER, color2: '#ff3a10', pattern: 'chase', brightness: 3 });
const HILL: XZ = [330, 106];
const gates: ObjectDef[] = [
  arch('g_quay', [240, QUAY.y, 118.5], 270, ORANGE, INK, 6, 4, { finish: true, sponsor: 'airmode' }), ...wet('w_a', 105, OLD.z, 250, ORANGE), ...wet('w_b', 17, OLD.z, 300, ORANGE), ...wet('w_c', -118, 2, 348, ORANGE), ...wet('w_d', -71, OLD.z, 250, ORANGE),
  led('g_deck', [70, DECK, -2.2], 90, CYAN, 0.3, 5.4, 3.8), led('g_start', [-272, DECK, -1.5], 90, CYAN, 0.3, 5.4, 3.8), arch('g_anchor', [336, 37.96, 0], 90, ORANGE, '#f4f2ec', 7.5, 5), arch('g_hill', [HILL[0], r2(ground(...HILL) - 0.1), HILL[1]], 246, ORANGE, '#f4f2ec', 6, 5), arch('g_view', [-291, VIEW.y, 126.5], 306, '#12459c', '#f4f2ec', 9, 6.5),
  ring('r1', -110), ring('r2', 0), ring('r3', 110),
];

const shoreLine = (side: -1 | 1, z0: number, z1: number, off: number): [number, number][] => row(24, (i) => { const z = z0 + ((z1 - z0) * i) / 23; return [r2(side * (shoreX(side, z) + off)), z]; });
const roadside = [...ROADS.west.pts, ...ROADS.spur.pts, ...ROADS.east.pts, ...ROADS.down.pts].map((p) => ({ x: p[0], z: p[2], r: 7 }));
/** `slabs`: share of the 60 m scan of a whole shelf. It is heavy, a few of them are enough. */
const coast = (side: -1 | 1, z0: number, z1: number, count: number, seed: number, slabs = 0.12): ScatterDef => ({ items: [...(slabs ? [{ prefab: 'rocks_coast_a', weight: slabs }] : []), { prefab: 'rocks_coast_b', weight: 1 }, { prefab: 'rock_cluster', weight: 3, params: { size: 2.4, count: 6, variant: 2, cap: 'none' } }, { prefab: 'rock_cluster', weight: 3, params: { size: 1.5, count: 9, variant: 5, cap: 'none' } }, { prefab: 'rock_cluster', weight: 2, params: { size: 3.4, count: 4, variant: 3, cap: 'none' } }], count, seed, area: { shape: 'path', points: shoreLine(side, z0, z1, 2), width: 15 }, height: [-2.2, 3.4], scale: [0.7, 1.5], min_distance: 2.4, sink: 0.3, align: 0.3 });
const scatter: ScatterDef[] = [
  coast(-1, -470, -40, 130, 3), coast(-1, 34, 470, 130, 4), coast(1, -470, -40, 120, 5), coast(1, 34, 80, 16, 6, 0), coast(1, 222, 470, 70, 7, 0.1),
  { items: [{ prefab: 'rocks_coast_a', weight: 0.4 }, { prefab: 'rock_cluster', weight: 4, params: { size: 2.4, count: 6, variant: 2, cap: 'none' } }, { prefab: 'rock_cluster', weight: 3, params: { size: 1.5, count: 9, variant: 5, cap: 'none' } }], count: 46, seed: 9, area: { shape: 'path', points: row(17, (i): [number, number] => [r2(ISLET.x + Math.sin((i * Math.PI) / 8) * (ISLET.r + 3)), r2(ISLET.z + Math.cos((i * Math.PI) / 8) * (ISLET.r + 3))]), width: 8 }, height: [-3.5, 1.9], scale: [0.7, 1.4], min_distance: 1.8, sink: 0.3 },
  // Heath and scrub on the open slopes
  ...([[-300, 0, 62], [-280, -190, 100], [-275, 235, 100], [300, -90, 90], [310, 60, 60], [290, 290, 90]] as const).map(([x, z, r], i): ScatterDef => ({ items: [{ prefab: 'bush_a', weight: 2, params: { variant: 1 } }, { prefab: 'bush_a', weight: 2, params: { variant: 3, height: 1.1 } }, { prefab: 'bush_dry', weight: 2 }, { prefab: 'bush_b', params: { variant: 2, height: 2.2 } }, { prefab: 'rock_cluster', params: { size: 1.2, count: 5, variant: 1, cap: 'none' } }], count: 60, seed: 40 + i, area: { shape: 'circle', x, z, r }, exclude: roadside, height: [5, 80], slope_max: 40, cluster: 0.6, scale: [0.6, 1.4], min_distance: 1.6, sink: 0.08 })),
];

// ───────── courses

const on = (x: number, z: number, h: number): Vec3 => [x, r2(Math.max(0, ground(x, z)) + h), z];
const EAST_FACE = { rot: [0, 180, 0] as Vec3 };
const gp: CourseDef = {
  id: 'gp', name: L('Strait Grand Prix', 'Boğaz Grand Prix'), kind: 'race', laps: 2, drone: 'race-5', medals: { bronze: 135, silver: 101, gold: 83.8, author: 74.8 },
  gates: [{ object: 'g_quay', kind: 'finish' }, { object: 'w_a' }, { object: 'w_b' }, { object: 'ferry', opening: 0 }, { object: 'w_c' }, { object: 'g_deck' }, { object: 'bridge', opening: 2, ...EAST_FACE }, { object: 'g_anchor' }, { object: 'g_hill' }],
  line: [[240, 4.8, 118.5], [180, 5, 128], [130, 3.4, 140], [105, 2.9, 150], [70, 3, 163], [40, 3, 162], [17, 2.9, 150], [-14, 3.6, 120], [-44, 4.45, 94], [-58, 4.45, 70], [-74, 4.45, 42], [-102, 3.6, 18], [-118, 2.9, 2], [-124, 8, -22], [-108, 20, -50], [-74, 34, -58], [-38, 43.5, -42], [-8, 46, -20], [26, 43, -6], [70, 40.4, -2.2], [130, 41, -2], [200, 43, 0], [270, 41.5, 0], [336, 40.7, 0], [366, 42, 16], [374, 42, 46], [360, 38, 82], [330, r2(ground(...HILL) + 3.5), 106], [296, 14, 117], [268, 6, 118.5]],
};
const surf: CourseDef = {
  id: 'cable', name: L('Cable surf', 'Kablo sörfü'), kind: 'freestyle_line', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 71.5, silver: 53.5, gold: 44.3, author: 39.5 },
  gates: [{ object: 'g_start' }, { pos: [-TOWER_X, TOWER_TOP + 5.8, CABLE_Z], rot: [0, -90, 0], size: [14, 9], kind: 'checkpoint' }, { object: 'r1' }, { object: 'r2' }, { object: 'r3' }, { pos: [TOWER_X, TOWER_TOP + 5.8, CABLE_Z + 1], rot: [0, -90, 0], size: [14, 9], kind: 'checkpoint' }, { object: 'cradle' }, { object: 'ferry', opening: 1, ...EAST_FACE, kind: 'finish' }],
  line: [[-286, 39.6, -1.5], [-272, 40.3, -1.5], [-259, 43, -1.2], [-246, 53, 0.5], [-233, 68, 3.4], [-220, 82, 6.4], [-209, 90, CABLE_Z], [-200, 91.6, CABLE_Z], ...[-160, -110, -55, 0, 55, 110, 160].map((x): Vec3 => [x, r2(cableY(x) + 2.9), CABLE_Z]), [200, 91.4, CABLE_Z], [218, 92, 13], [230, 84, 28], [222, 66, 44], [198, 47, 46], [160, 34, 32], [120, 28.8, 12], [90, 28.4, 2], [60, 28.35, 0], [24, 24, -4], [-30, 13.5, -17], [-74, 7, -23], [-97, 4.8, -10], [-90, 4.3, 14], [-74, 4.45, 42], [-58, 4.45, 70]],
};
const crossing: CourseDef = {
  id: 'crossing', name: L('Old crossing', 'Eski geçit'), kind: 'sprint', laps: 1, drone: 'race-5', medals: { bronze: 44, silver: 33, gold: 27.2, author: 24.3 },
  gates: [{ object: 'g_quay' }, { object: 'w_a' }, { object: 'w_b' }, { object: 'w_d' }, { object: 'old_west', opening: 2, }, { object: 'g_view', kind: 'finish' }],
  line: [[240, 4.8, 118.5], [180, 5, 128], [130, 3.4, 140], [105, 2.9, 150], [62, 3, 165], [40, 3, 163], [17, 2.9, 150], [-8, 3, 137], [-46, 3, 136], [-71, 2.9, 150], [-92, 7, 164], [-112, 14, 162], [-137, 17.8, 151], [-159, 17.8, 150], [-203, 17.8, 150], [-216, 19.4, 150], [-231, 28.5, 149.5], [-246, 41, 147], [-259, 51.5, 142.5], [-271, 56.8, 137], [-282, 57.6, 131.5], [-291, 57.4, 126.5], [-301, 57.4, 120]],
};

// ───────── forest: it stands where the ground is painted for it

const trees: ObjectDef[] = (() => {
  const rnd = seeded(23), out: ObjectDef[] = [], cells = new Map<string, XZ[]>(), CELL = 5;
  /** Nothing grows into the lines of the courses, as far as they are flown between the crowns. */
  const lanes = [gp, surf, crossing].flatMap((c) => c.line!.flatMap((p, i, l): XZ[] => { const q = l[i + 1]; return q ? row(12, (k) => k / 12).filter((t) => p[1] + (q[1] - p[1]) * t < ground(p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t) + 26).map((t): XZ => [p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t]) : []; }));
  const solid = [...headland, ...village, ...rock, ...roads.slice(4), ...gates].map((o): XZ => [o.pos[0], o.pos[2]]);
  for (let i = 0; i < 60000 && out.length < 2050; i++) {
    const x = (rnd() - 0.5) * 1010, z = (rnd() - 0.5) * 1010, r = Math.hypot(x, z), w = woods(x, z);
    if (rnd() > w * (r > 430 ? 0.55 : 1) || r > 500 || besideRoad(x, z) < 3.2) continue;
    const y = ground(x, z), slope = Math.hypot(ground(x + 2, z) - ground(x - 2, z), ground(x, z + 2) - ground(x, z - 2)) / 4;
    if (y < 5 || slope > 0.8) continue;
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), space = r > 400 ? 6.2 : 4.6;
    let free = solid.every((s) => Math.hypot(s[0] - x, s[1] - z) > 9) && lanes.every((s) => Math.hypot(s[0] - x, s[1] - z) > 8.5);
    for (let a = -2; a <= 2 && free; a++) for (let b = -2; b <= 2 && free; b++) free = (cells.get(`${cx + a},${cz + b}`) ?? []).every((p) => Math.hypot(p[0] - x, p[1] - z) > space);
    if (!free) continue;
    const key = `${cx},${cz}`; (cells.get(key) ?? cells.set(key, []).get(key)!).push([x, z]);
    const k = rnd(), stand = noise(x * 0.02 + 60, z * 0.02), west = x < 0, scale = r2(0.62 + rnd() * 0.5 + stand * 0.25), pine = west ? k < 0.86 : k < 0.3;
    out.push({ id: `t${out.length}`, prefab: pine ? 'tree_pine' : west ? 'tree_spruce' : k < 0.72 ? 'tree_oak' : 'tree_linden', pos: [r2(x), r2(y - 0.1 - slope * 0.4), r2(z)], rot: [0, Math.round(rnd() * 360), 0], scale, params: pine ? { variant: 1 + (i % 4), height: 16 } : west ? { variant: 3, height: 16 } : k < 0.72 ? { variant: 1 + (i % 3), height: 12 } : { variant: 1 + (i % 2), height: 14 }, group: 'trees' });
  }
  return out;
})();

const spot = (en: string, tr: string, pos: Vec3, heading: number, pitch = -6) => ({ name: L(en, tr), pos, yaw: -heading, pitch });

const map: MapDef = {
  version: 1, id: 'iron-bridge', name: L('Iron Bridge', 'Demir Köprü'), author: 'AIRMODE',
  blurb: L('First light over a strait full of fog, and the big bridge is closed for painting. Surf the main cables, thread the towers, shoot the car deck of the ferry and slalom the piers of the bridge that was here before.', 'Sis dolu bir boğazda günün ilk ışığı; büyük köprü boya için trafiğe kapalı. Ana kablolarda sörf yap, kulelerin arasından geç, vapurun araç güvertesine dal, eski köprünün ayakları arasında slalom at.'),
  category: 'freestyle', scale: 'large', difficulty: 3, tags: ['bridge', 'water', 'fog', 'dawn', 'dive', 'surf', 'gaps'],
  env: {
    sky: 'dawn', sky_rotation: 10, exposure: 0.25, floodlight: { azimuth: SUN.azimuth, elevation: SUN.elevation, lux: 520, radius: 4000, color: '#ffb27c', glow: 1.6 },
    fog: { density: 0.003, height_falloff: 0.05, base_y: 0 }, grade: { contrast: 1.12, saturation: 1.14 }, bloom: 1.1,
    wetness: 0, wind: { x: 1.6, z: -1.1, turbulence: 0.14, gust: 0.3 }, temperature_c: 8, ambience: ['sea', 'wind'],
  },
  terrain: {
    size: SIZE, resolution: RES, horizon: 'hills', grass: { density: 0.5, height: 0.32, dry: 0.35 },
    ops: [
      { op: 'flat', height: 52 }, { op: 'fbm', amp: 18, freq: 0.0028, octaves: 4, seed: 8, gain: 0.45 },
      { op: 'canyon', path: [[105, -512], [52, -320], [0, -120], [0, 120], [-48, 320], [-95, 512]], width: 640, depth: 68, wall: 0.25, floor_width: 500, noise: 0.35 },
      // Inside the square the sculpted heights are the whole truth
      { op: 'mask_rect', x: 0, z: 0, hx: 512, hz: 512, falloff: 0.01, target: 0 },
    ],
    layers: [
      { texture: 'sparse_grass', grass: 0.8, cover: 'meadow', tint: '#c9cfae' },
      { texture: 'withered_grass', mask: 'noise', noise: 0.6, grass: 0.8, cover: 'dry', tint: '#cfc49c' },
      { texture: 'forrest_ground_01', mask: 'paint2', noise: 0.5, grass: 0.5, cover: 'forest' },
      { texture: 'cliff_side', scale: 8, mask: 'paint3', noise: 0.5, grass: 0.05, cover: 'heath', albedo: '#6f675d', material: 'rock' },
      { texture: 'gravel_ground_01', mask: 'paint1', noise: 0.6, grass: 0, cover: 'none', albedo: '#5f5b54' },
      { texture: 'gravel_floor', mask: 'paint0', noise: 0.5, grass: 0, cover: 'none', albedo: '#77716a' },
    ],
    paint: paint(), sculpt: sculpt(),
  },
  water: { y: 0, kind: 'sea', wave: 0.16, clarity: 3, color: '#16343b', flow: [0, 0.5] },
  objects: [...bridge, ...old, ...afloat, ...wisps, ...rock, ...village, ...headland, ...roads, ...gates, ...trees],
  scatter,
  spawns: [
    { pos: [LAUNCH[0], 0.08, LAUNCH[1]], yaw: -52, snap: true },
    { pos: [255, QUAY.y + 0.02, 118.5], yaw: 90 },
    { pos: [-296, DECK + 0.02, -1.5], yaw: -90 },
  ],
  courses: [gp, surf, crossing],
  spots: [
    spot('Lookout', 'Seyir terası', on(-270, 118, 3), 52, -2), spot('Tower top', 'Kule tepesi', [-200, TOWER_TOP + 6, -13], 78, -14), spot('Under the deck', 'Tabliye altı', [96, 27, 14], 285, 2), spot('Car deck', 'Araç güvertesi', [-36, 5.4, 108], 330, 0),
    spot('Old crossing', 'Eski geçit', [120, 9, 176], 292, -4), spot('Tower rock', 'Kule kayalığı', [-4, 9, -154], 130, 0), spot('Battery', 'Tabya', on(-284, -76, 4), 96, -4), spot('Fishing quay', 'Balıkçı rıhtımı', [206, 7, 122], 96, -2),
  ],
  bounds: { radius: 440, ceiling: 170 },
  probe: { min: [-84, 1.2, 34], max: [-32, 10.2, 106], cell: 2.1 },
  drone: 'vanta-5-freestyle',
  thumb: { pos: [-258, 53, 110], yaw: -52, pitch: 0, fov: 46 },
};
export { ground };
export default map;
