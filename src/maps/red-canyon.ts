// Red Canyon: a river bend in sandstone with a slot canyon as a short cut, an old timber trestle across and a needle in the middle.
// The stone, the height of the ground and its paint are generated offline (red-canyon/bake), the coordinates of everything stand in red-canyon/layout.ts.
import { L } from '../core/i18n';
import type { CourseDef, GateDef, MapDef, ObjectDef, PrefabParams, ScatterDef, Vec3 } from '../core/types';
import light from './red-canyon/data/light.txt?raw';
import paint from './red-canyon/data/paint.txt?raw';
import sculpt from './red-canyon/data/sculpt.txt?raw';
import { DRIFT, GATE, HALL, LEDGE, LIMIT, local, MAIN, MESA, MINE, NEEDLE, RAIL, RIVER, SLOT_LINE, SPAN, SPAWN, TRESTLE, TWINS } from './red-canyon/layout';
import { rockTiles, SINK } from './red-canyon/prefabs';

/** Compass heading, 0 = north = -Z. With `y` as offset over the terrain. */
const put = (id: string, prefab: string, x: number, z: number, heading = 0, params?: PrefabParams, y = 0, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos: [x, y, z], rot: [0, -heading, 0], snap: true, ...(params ? { params } : {}), ...more });
/** The same at a height above the river. */
const fix = (id: string, prefab: string, pos: Vec3, heading = 0, params?: PrefabParams, more?: Partial<ObjectDef>): ObjectDef => ({ id, prefab, pos, rot: [0, -heading, 0], ...(params ? { params } : {}), ...more });
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const flat = (r: readonly (readonly number[])[]): [number, number][] => r.map((p) => [p[0]!, p[1]!]);

// ───────── stone, near and far

const stone: ObjectDef[] = rockTiles().map((t, i) => ({ id: `stone_${t.key}`, prefab: 'canyon_rock', pos: [0, -SINK, 0], params: { tile: i }, group: 'stone' }));
const horizon: ObjectDef[] = [0, 1, 2, 3].map((side) => ({ id: `horizon_${side}`, prefab: 'canyon_horizon', pos: [0, 0, 0], params: { side }, group: 'stone' }));

// ───────── the old line

const ry = RAIL.y, rz = RAIL.z, slot = { x0: RAIL.slot[0], x1: RAIL.slot[1] };
/** Track in handy pieces from x0 to x1. */
const track = (id: string, x0: number, x1: number, piece = 45, buffer = false): ObjectDef[] => {
  const out: ObjectDef[] = [], n = Math.round((x1 - x0) / 5);
  for (let at = 0, i = 0; at < n; i++) { const l = Math.min(piece / 5, n - at) * 5; out.push(fix(`${id}${i}`, 'rail_track', [x0 + at * 5 + l / 2, ry, rz], buffer && i === 0 ? 180 : 0, { length: l, sleepers: 'wood', buffer: buffer && i === 0, seed: 1 + (i % 3) }, { group: 'railway' })); at += l / 5; }
  return out;
};
const railway: ObjectDef[] = [
  ...track('rail_w', slot.x0 - 135, slot.x0, 45, true), ...track('rail_i', slot.x1, TRESTLE.x0), ...track('rail_e', TRESTLE.x1, RAIL.east),
  fix('girder', 'canyon_girder', [(slot.x0 + slot.x1) / 2, ry, rz], 0, { length: slot.x1 - slot.x0 }, { group: 'railway' }),
  fix('trestle', 'canyon_trestle', [56, 0, rz], 0, undefined, { group: 'railway' }),
  // Two cars that never left the siding, and one that went through the hole
  ...track('siding', -124, -14, 40, true).map((o) => ({ ...o, pos: [o.pos[0], ry, rz + 5] as Vec3 })),
  fix('car_box', 'freight_wagon', [-92, ry + 0.61, rz + 5], 0, { type: 'box', open: true, track: false, color: '#7a3f2c', graffiti: 0.2, wear: 0.8, seed: 4 }, { group: 'railway' }),
  fix('car_flat', 'freight_wagon', [-58, ry + 0.61, rz + 5], 180, { type: 'gondola', load: false, track: false, color: '#4e4a44', graffiti: 0, wear: 0.9, seed: 9 }, { group: 'railway' }),
  put('car_wreck', 'freight_wagon', 35.5, rz + 13, 62, { type: 'gondola', load: false, track: false, color: '#6a3a2a', graffiti: 0, wear: 1, seed: 2 }, 1.15, { rot: [80, -62, 9], group: 'railway' }),
  ...([[-314, 4, 3], [-140, 4, 8], [112, 2, 5], [228, 7, 2]] as const).map(([x, n, k], i) => fix(`wire${i}`, 'canyon_poles', [x, ry - 0.2, rz - 7.5], 0, { count: n, span: 39, seed: k }, { group: 'railway' })),
  put('tank', 'canyon_tank', -26, rz - 5.6, 0, undefined, 0, { group: 'railway' }),
];

// ───────── camp at the end of the track, mine, huts

const camp: ObjectDef[] = [
  put('launch', 'pad_launch', SPAWN[0], SPAWN[2], 0, { diameter: 1.6 }, 0.02),
  put('van', 'van', 55.6, 249.5, 196, { paint: 'sand', seed: 3 }), put('camper', 'caravan', 52.5, 240, 256),
  put('tent', 'pilot_tent', 46.5, 252.5, 158, { width: 4, depth: 3, color: '#b3471f', accent: '#f2e6d2', sponsor: 'airmode' }), put('desk', 'gear_table', 45, 249.2, 158, { width: 1.8, seed: 4 }),
  put('sock', 'wind_sock', 39.5, 236.5, 0, { height: 5, size: 1.8 }), put('power', 'race_generator', 51, 254.5, 20), put('jeep', 'car', 39, 252.5, 128, { body: 'suv', paint: 'green', seed: 6 }),
  put('flag_a', 'flag_feather', 19.4, 200.6, 20), put('flag_b', 'flag_feather', 28.4, 200.2, -14),
];
const old: ObjectDef[] = [
  fix('mine', 'canyon_mine', [MINE.x, 0, MINE.z]),
  fix('huts', 'canyon_huts', [LEDGE.x, LEDGE.y - 0.1, LEDGE.z], -LEDGE.yaw + 180),
];

// ───────── race gates

const SCHEMES = [['#f26a1b', '#14181d', 'airmode'], ['#e9e4d6', '#c8202f', 'signal9'], ['#1f7f8c', '#f2efe6', 'nordprop']] as const;
let count = 0;
const gate = (id: string, x: number, z: number, heading: number, raise = 0.6, size: [number, number] = [2.6, 2.1], scheme = 0): ObjectDef => {
  const [color, accent, sponsor] = SCHEMES[scheme]!;
  return put(id, 'gate_champ', x, z, heading, { width: size[0], height: size[1], raise, number: ++count % 100, color, accent, sponsor, design: scheme === 1 ? 'checker' : 'chevron' }, 0, { group: 'gates' });
};
const gates: ObjectDef[] = [
  gate('l1', -18, 82, 300, 0.8, [3.6, 2.4]), gate('l2', -97, 39.5, 272, 0.9), gate('l3', -168, -28, 344, 0.9), gate('l4', -193, -91, 340, 1), gate('l5', -163.4, -187, 12, 1), gate('l6', -167, -247, 20, 1),
  gate('l7', -133, -291, 48, 1.1), gate('l8', 6, -238, 128, 0.9, [3.2, 2.2]), gate('l9', 41, -62, 204, 0.9, [3.2, 2.2]), gate('l10', 30, 34, 194, 0.9, [3.2, 2.2]),
];
count = 0;
const high = (id: string, x: number, y: number, z: number, heading: number): ObjectDef => { const [color, accent, sponsor] = SCHEMES[1]; return fix(id, 'gate_champ', [x, y, z], heading, { width: 3.2, height: 2.3, raise: 0.5, number: ++count, color, accent, sponsor, design: 'checker' }, { group: 'gates' }); };
gates.push(high('h1', -284, ry + 0.6, rz, 90), high('h2', slot.x1 + 6, ry + 0.6, rz, 90), high('h3', TRESTLE.x0 + 5, ry + 0.6, rz, 90), high('h4', TRESTLE.x1 - 8, ry + 0.6, rz, 90));
count = 5;
gates.push(gate('h6', 207, -122, 205, 1, [3.4, 2.4], 1), gate('h7', 183, -72, 216, 1, [3.4, 2.4], 1));
count = 6;
gates.push(gate('n7', -196, -344, 105, 1, [3.4, 2.4], 2));

/** Opening of the canyon itself, flown towards the compass heading. */
const hole = (pos: Vec3, heading: number, size: [number, number], more: Partial<GateDef> = {}): GateDef => ({ pos, rot: [0, -heading, 0], size, ...more });
const under: GateDef = hole([SPAN.x, 11, SPAN.z], 180 - SPAN.yaw, [22, 14]), bay: GateDef = hole([47.7, 6.6, rz], 168, [3.7, 8]);
const window = (k: 0 | 1): GateDef => { const [u, w, h, b] = TWINS.windows[k]!, [x, z] = local(TWINS, u, 0); return hole([x, b + h * 0.46, z], 180 - TWINS.yaw, [w * 0.72, h * 0.66]); };
const shaft: GateDef = { pos: [HALL.shaft.x, 36, HALL.shaft.z], rot: [-90, 0, 0], size: [8, 8], kind: 'dive' };
const eye: GateDef = hole([NEEDLE.x, NEEDLE.eye.y, NEEDLE.z], 180 - NEEDLE.yaw, [NEEDLE.eye.w * 0.7, NEEDLE.eye.h * 0.7]), fin: GateDef = hole([GATE.x, 10, GATE.z], 180 - GATE.yaw, [19, 13]);
const [da, db] = [DRIFT.a, DRIFT.b], drift = (Math.atan2(db[0] - da[0], -(db[2] - da[2])) * 180) / Math.PI, inDrift = (s: number, y = 0): Vec3 => [lerp(da[0], db[0], s), lerp(da[1], db[1], s) + y, lerp(da[2], db[2], s)];

/** Way points between gates for the bot and the guide line. */
const through: Vec3[] = SLOT_LINE.map((p) => [...p] as Vec3), back: Vec3[] = [...through.slice(10)];
const courses: CourseDef[] = [
  { id: 'loop', name: L('Canyon loop', 'Kanyon turu'), kind: 'race', laps: 2, gates: [{ object: 'l1' }, { object: 'l2' }, { object: 'l3' }, { object: 'l4' }, { object: 'l5' }, { object: 'l6' }, { object: 'l7' }, under, { object: 'l8' }, bay, { object: 'l9' }, { object: 'l10' }], medals: { bronze: 159, silver: 119.5, gold: 98.8, author: 88.2 }, drone: 'race-5', line: [[-60, 5.5, 57], ...through, [-122, 6, -300], [-96, 7, -304], [-20, 8, -268], [32, 7, -219], [43.5, 6.6, -196], [51.8, 6.3, -156], [60, 5.8, -125], [58, 5.5, -95], [36, 5, -10], [20, 5.5, 62], [4, 5.5, 74]] },
  { id: 'iron', name: L('High iron', 'Yüksek demiryolu'), kind: 'sprint', laps: 1, gates: [{ object: 'h1' }, { object: 'h2' }, { object: 'h3' }, { object: 'h4' }, hole([146, ry + 3.6, rz], 90, [4.6, 4.8]), { object: 'h6' }, { object: 'h7' }, shaft, hole([82, 9.5, 15], 268, [18, 12]), eye, fin], medals: { bronze: 84, silver: 63, gold: 52.2, author: 46.6 }, drone: 'vanta-5-freestyle', line: [[-215, 46.5, rz], [-80, 47, rz], [-30, 47, rz], [56, 47, rz], [165, 45.7, rz], [182, 45.7, rz], [208, 45.8, rz], [226, 46.3, -175], [237, 47, -164], [226, 47.4, -143], [166, 49, -44], [138, 52, -12], [112, 22, 10], [104, 11, 12], [52, 18, 6], [24, 38, -14], [4, 53, -36], [-14, 60, -40], [-24, 60.5, -20], [-38, 50, 42], [-32, 34, 74], [-2, 18, 106], [27, 11.5, 124]] },
  { id: 'drift', name: L('Miner’s way', 'Madenci yolu'), kind: 'sprint', laps: 1, gates: [hole(inDrift(0.03, 2), drift, [3.4, 3.4]), hole(inDrift(0.88, 2.5), drift, [3.6, 4.4]), { object: 'l4' }, { object: 'l5' }, { object: 'l6' }, window(1), { object: 'n7' }], medals: { bronze: 53, silver: 39.5, gold: 32.8, author: 29.3 }, drone: 'vanta-5-freestyle', line: [inDrift(0.12, 2), inDrift(0.5, 2), inDrift(0.75, 2), [-170, 7.3, -55.5], [-180.5, 7.8, -67.5], ...back, [-134.5, 6.6, -291], [-129, 7, -303], [-132, 7.4, -314], [-146, 7.8, -322], [-178, 8, -327], [-215, 9, -330], [-284, 11, -318], [-296, 10, -330], [-280, 8, -344], [-240, 6, -346]] },
];

// ───────── what grows and lies around

const scatter: ScatterDef[] = [
  { items: [{ prefab: 'rock_cluster', weight: 3, params: { kind: 'red', size: 1.7, count: 5 } }, { prefab: 'rock_cluster', weight: 1, params: { kind: 'red', size: 3.4, count: 3, variant: 3 } }, { prefab: 'rock_cluster', weight: 2, params: { kind: 'red', size: 0.9, count: 7, variant: 5 } }], count: 420, seed: 11, area: { shape: 'path', points: flat(MAIN), width: 78 }, height: [2.2, 11], slope_max: 42, cluster: 0.55, scale: [0.7, 1.35], sink: 0.25, align: 0.4, min_distance: 3 },
  { items: [{ prefab: 'rock_pebbles', params: { kind: 'red', radius: 2.4, size: 0.12, count: 60 } }, { prefab: 'rock_pebbles', params: { kind: 'red', radius: 1.8, size: 0.09, count: 50, variant: 3 } }], count: 260, seed: 13, area: { shape: 'path', points: flat(RIVER), width: 34 }, height: [-0.1, 1.6], cluster: 0.4, scale: [0.7, 1.4], align: 1, collide: false },
  { items: [{ prefab: 'bush_dry', weight: 3 }, { prefab: 'bush_dry', weight: 2, params: { variant: 2, height: 1.3 } }, { prefab: 'bush_dry', params: { variant: 3, height: 0.7 } }], count: 480, seed: 17, area: { shape: 'path', points: flat(MAIN), width: 84 }, height: [0.9, 9], cluster: 0.55, scale: [0.7, 1.4] },
  { items: [{ prefab: 'bush_dry', weight: 3, params: { height: 0.8 } }, { prefab: 'bush_dry', weight: 2, params: { variant: 2, height: 1.2 } }], count: 700, seed: 19, area: { shape: 'circle', x: 0, z: 0, r: 470 }, height: [38.5, 60], cluster: 0.5, scale: [0.7, 1.5] },
  { items: [{ prefab: 'tree_olive', weight: 2, params: { variant: 1, height: 4 } }, { prefab: 'tree_olive', params: { variant: 3, height: 5 } }, { prefab: 'tree_dead', weight: 0.35, params: { variant: 2, height: 5 } }], count: 260, seed: 23, area: { shape: 'circle', x: 0, z: 0, r: 470 }, height: [38.5, 60], cluster: 0.45, scale: [0.6, 1.25], min_distance: 5 },
  { items: [{ prefab: 'tree_linden', weight: 3, params: { variant: 1, height: 11, season: 'autumn' } }, { prefab: 'tree_linden', weight: 2, params: { variant: 2, height: 8, season: 'autumn' } }, { prefab: 'tree_dead', weight: 0.5, params: { variant: 1, height: 8 } }], count: 44, seed: 29, area: { shape: 'path', points: flat(RIVER), width: 30 }, height: [0.75, 2.8], cluster: 0.6, scale: [0.75, 1.2], min_distance: 6, exclude: [{ x: 12, z: 190, r: 24 }, { x: 20, z: 158, r: 17 }, { x: 4, z: 128, r: 24 }] },
  { items: [{ prefab: 'rock_cluster', params: { kind: 'red', size: 1.3, count: 5 } }, { prefab: 'rock_cluster', params: { kind: 'red', size: 2.2, count: 3, variant: 4 } }], count: 220, seed: 31, area: { shape: 'circle', x: 0, z: 0, r: 470 }, height: [38.5, 60], cluster: 0.5, scale: [0.6, 1.4], sink: 0.2, align: 0.5 },
];

const spot = (en: string, tr: string, pos: Vec3, heading: number, pitch = -8) => ({ name: L(en, tr), pos, yaw: -heading, pitch });

const map: MapDef = {
  version: 1, id: 'red-canyon', name: L('Red Canyon', 'Kızıl Kanyon'), author: 'AIRMODE',
  blurb: L('A river bend between walls of red sandstone: a needle with a window, a slot barely wider than a car, a cave with a hole in its roof and a railway trestle that lost its middle.', 'Kızıl kumtaşı duvarlar arasında bir nehir kıvrımı: penceresi olan bir kaya iğnesi, bir arabadan az geniş bir yarık, tavanı delik bir mağara ve ortası çökmüş eski demiryolu köprüsü.'),
  category: 'freestyle', scale: 'large', difficulty: 3, tags: ['canyon', 'freestyle', 'long-range', 'dive', 'desert'],
  env: {
    sky: 'desert', sky_rotation: 265, fog: { density: 0.0005, height_falloff: 0.006 }, grade: { saturation: 1.06, contrast: 1.05 },
    wind: { x: 1.6, z: -0.9, turbulence: 0.16, gust: 0.35 }, ambience: ['wind', 'river'],
  },
  terrain: {
    size: 1024, resolution: 1025, horizon: 'plains', grass: { density: 0.42, height: 0.3, dry: 1, color: '#bf9a5c' },
    ops: [
      { op: 'flat', height: MESA + 2 }, { op: 'fbm', amp: 5, freq: 0.004, octaves: 4, seed: 5, gain: 0.45 },
      { op: 'canyon', path: flat(MAIN), width: 92, depth: MESA + 1, wall: 0.8, floor_width: 62, noise: 0.4 },
      // Inside the square the sculpted heights below are the whole truth
      { op: 'mask_rect', x: 0, z: 0, hx: 512, hz: 512, falloff: 0.01, target: 0 },
    ],
    layers: [
      { texture: 'dirt_floor', scale: 3, tint: '#ffdcc2', material: 'sand', grass: 0.1, cover: 'dune' },
      { texture: 'cliff_side', scale: 9.6, slope: [30, 42, 90, 90], tint: '#fff2e6' },
      { texture: 'gravel_floor', mask: 'paint2', noise: 0.6, tint: '#f0b48c', grass: 0.18, cover: 'dune' },
      { texture: 'dry_riverbed_rock', scale: 4.4, mask: 'paint1', noise: 0.55, albedo: '#b06f49' },
      { texture: 'dry_riverbed_rock', mask: 'paint0', noise: 0.6, albedo: '#8d5b42' },
      { texture: 'mud_cracked_dry_03', mask: 'paint3', noise: 0.5, tint: '#d8a583' },
    ],
    sculpt, paint,
  },
  water: { y: 0, kind: 'river', color: '#4a4a34', clarity: 1.3, wave: 0.1, flow: [0.1, 0.7] },
  objects: [...stone, ...horizon, ...railway, ...camp, ...old, ...gates],
  scatter,
  spawns: [
    { pos: [SPAWN[0], 0.05, SPAWN[2]], yaw: 0, snap: true },
    { pos: [-4, 0.05, 90], yaw: 60, snap: true },
    { pos: [-302, 0.66, rz], yaw: -90, snap: true },
    { pos: [da[0] + 17.9, 0.05, da[2] + 8.95], yaw: -drift, snap: true },
  ],
  courses,
  spots: [
    spot('The Needle', 'İğne', [2, 40, 66], 332, 6), spot('Rust trestle', 'Pas Köprü', [70, 30, -108], 190, -2), spot('The Slot', 'Yarık', [-104, 6, 39], 278, 4), spot('Cathedral', 'Katedral', [62, 8, 18], 86, 6),
    spot('Fin Arch', 'Yüzgeç Kemeri', [22, 8, 196], 14, 4), spot('Rainbow bridge', 'Gökkuşağı Köprüsü', [10, 14, -246], 304, 2), spot('Twins', 'İkizler', [-212, 10, -330], 282, 2), spot('Headframe', 'Kuyu Başı', [MINE.x + 20, MESA + 12, MINE.z + 22], 318, -14),
  ],
  bounds: LIMIT,
  probe: { min: [-420, -2, -400], max: [150, 52, 400], cell: 6, baked: light },
  drone: 'vanta-5-freestyle',
  thumb: { pos: [57, 8, 168], yaw: 27.8, pitch: 15.1, fov: 76 },
};
export default map;
