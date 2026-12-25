// Bando 9: concrete factory no. 9, closed for decades. Three floors, a light well, a corner that fell down, a lift shaft, a chimney with a hole in it.
import { L } from '../core/i18n';
import type { GateDef, MapDef, ObjectDef, PrefabParams, ScatterDef, Vec3 } from '../core/types';
import { groundPaint, RAIL_Z, roadX, SITE, SIZE } from './bando-9/ground';
import { AT, at, BASIN, bayGate, CHIMNEY, chimneyRadius, SIGN, TOWER, WELL, Y } from './bando-9/plan';
import './bando-9/prefabs';

const put = (id: string, prefab: string, x: number, z: number, yaw = 0, params?: PrefabParams, y = 0, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos: [x, y, z], rot: [0, yaw, 0], snap: true, ...(params ? { params } : {}), ...more });
/** Without snapping: things on floors and roofs, and everything that has to line up with the building. */
const fix = (id: string, prefab: string, pos: Vec3, yaw = 0, params?: PrefabParams, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos, rot: [0, yaw, 0], ...(params ? { params } : {}), ...more });
const times = (n: number, f: (i: number) => ObjectDef): ObjectDef[] => Array.from({ length: n }, (_, i) => f(i));
/** Repeatable spread for a series of things, -1..1. */
const jit = (i: number, s: number): number => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };

const [cx, , cz] = CHIMNEY.at;

// ───────── the works

const works: ObjectDef[] = [
  ...times(6, (part) => fix(`hall${part}`, 'b9_hall', AT, 0, { part })),
  fix('tower', 'b9_tower', AT), fix('letters', 'b9_sign', AT),
  fix('chimney', 'b9_chimney', CHIMNEY.at), fix('basin', 'b9_basin', [BASIN.x, 0, BASIN.z]),
  fix('boiler', 'factory_hall', [-58, 0, -27.4], 0, { bays: 4, width: 16, height: 9, wall: 'red', roof: 'gable', crane: false, broken: 0.6, graffiti: 0.3, seed: 7 }),
  fix('bridge', 'pipe_bridge', [-40.8, 0, AT[2] - 3], 0, { span: 17, height: 9, size: 3.6, fill: 0.3, color: '#6f7d78', wear: 0.75, seed: 4 }),
  fix('sheds', 'factory_hall', [67, 0, -29], 0, { bays: 5, width: 22, height: 8.5, wall: 'red', roof: 'saw', broken: 0.55, graffiti: 0.7, seed: 3 }),
  fix('goliath', 'gantry_crane', [65, 0, 14], 0, { type: 'goliath', span: 24, height: 14, base: 8, trolley: 0.66, color: '#b88f2a', wear: 0.8, lights: false }),
  fix('rack', 'pipe_rack', [0, 0, -46], 0, { bays: 8, width: 8, height: 5.5, levels: 2, fill: 0.7, wear: 0.8, color: '#66736f', seed: 5 }),
  fix('coal', 'conveyor', [-61, 0, -48.9], -90, { length: 17, rise: 6.6, cover: 'gallery', load: false, wear: 0.85, color: '#7b6f5a' }),
  put('annex', 'b9_annex', -61, 37),
  put('watertower', 'water_tower', 80, -56, 20, { height: 24, radius: 3.4, type: 'steel', color: '#a9aea6', wear: 0.85 }),
];

// ───────── on the building

const roof = Y[3];
const onTop: ObjectDef[] = [
  fix('tank', 'water_tank', at(32.4, roof, -1.8), 15, { kind: 'steel', legs: 2.2, count: 2 }),
  ...([[-27, -8.2, 'mushroom'], [-21, -4.6, 'turbine'], [-9.4, -9.4, 'box'], [10.5, 9, 'mushroom'], [13, -5, 'turbine'], [31, 8.6, 'box']] as const).map(([x, z, kind], i) => fix(`vent${i}`, 'roof_vent', at(x, roof, z), i * 70, { kind })),
  // Birches grow out of the gravel on the roof and on the edge of the break
  ...([[-33.4, 9.3, 0.62], [-32.2, 7.4, 0.4], [-8.6, 9.6, 0.5], [-14.6, 10.4, 0.7], [-13.4, 8.8, 0.45], [33.6, -10, 0.6], [9.8, -10.4, 0.5]] as const).map(([x, z, s], i) => fix(`roofbirch${i}`, 'sapling_birch', at(x, roof - 0.05, z), i * 50, undefined, { scale: s })),
  ...([[-26, 9.2, 0.7], [-21.6, 1.7, 0.55], [2.6, -3.4, 0.8], [-3.6, 0.2, 0.55]] as const).map(([x, z, s], i) => fix(`wellbirch${i}`, 'sapling_birch', at(x, Y[0] - 0.05, z), i * 80, undefined, { scale: s })),
];
// Ivy: [anchor in building coordinates, yaw of the wall normal, width, height]
const climbers: ObjectDef[] = ([
  [[-32.9, 0.1, 12.43], 0, 5.5, 11.5, 1.2], [[-12.4, 0.1, 12.43], 0, 2.8, 6, 1.2], [[17.9, 0.1, 12.43], 0, 2.6, 12, 1.5], [[34.6, 0.1, 12.43], 0, 3, 8, 1.2],
  [[TOWER.x - TOWER.half - TOWER.wall - 0.02, 0.1, 15.2], -90, 4, 14, 1.2], [[36.33, 0.1, 6.4], 90, 9, 10, 1.1], [[-36.33, 0.1, -8.6], -90, 5, 9, 1], [[-22, 0.1, -12.43], 180, 7, 10, 1.1], [[10, 0.1, -12.43], 180, 3.6, 12, 1.4], [[31, 0.1, -12.43], 180, 5, 7, 1],
] as [Vec3, number, number, number, number][]).map(([p, yaw, width, height, density], i) => fix(`ivy${i}`, 'b9_ivy', at(...p), yaw, { width, height, density, seed: i + 1, autumn: 0.15 + 0.1 * (i % 4) }));

// ───────── on the floors: machines that were too heavy to steal, and the lights of the pilots

const indoor: ObjectDef[] = [
  ...([['press', -14.8, -8.8, 180, 0], ['drill', -8.6, -8.8, 180, 0], ['lathe', 8.8, -8.9, 0, 0], ['press', 27.4, -8.9, 180, 0], ['lathe', 33, 8.6, 180, 0]] as const).map(([type, x, z, yaw], i) => fix(`machine${i}`, 'b9_machine', at(x, Y[0] + 0.48, z), yaw, { type, seed: i + 1 })),
  ...([['cabinets', 13, 0, -8.6, 90], ['cabinets', -33.4, 0, -11, 180], ['tank', 33.4, 0, -1.6, 20], ['tank', -28.6, 0, -9.4, 80], ['lockers', -7.6, 1, 10.9, 180], ['lockers', 28.6, 1, -11.1, 0], ['cabinets', -19, 1, -8.8, -90], ['drill', 10.6, 1, -8.4, 150], ['lathe', 14.6, 2, 9.6, 172], ['lockers', -13, 2, -8.8, -90], ['cabinets', 34, 2, 10.9, 180], ['press', -27, 1, -8.4, 200]] as const)
    .map(([type, x, f, z, yaw], i) => fix(`relic${i}`, 'b9_machine', at(x, Y[f], z), yaw, { type, seed: i + 11 })),
  ...([[3.4, 0, 9.6, 'tyres'], [24.4, 0, -4.2, 'barrels'], [-10.4, 1, -3.4, 'barrels'], [21, 1, 9.4, 'tyres'], [27, 2, -9, 'barrels'], [-15, 2, 8.6, 'tyres']] as const).map(([x, f, z, type], i) => fix(`leftover${i}`, 'yard_clutter', at(x > 0 && x < 4 ? -9.4 : x, Y[f], z), i * 60, { type, count: 6, radius: 1.4, fallen: 0.5, seed: i + 3 })),
  fix('bulbs0', 'b9_festoon', at(21, Y[1] - 0.45, 0.42), 0, { length: 17.4, fix: 3, sag: 0.3 }), fix('bulbs1', 'b9_festoon', at(-0.1, Y[1] - 0.5, -6.35), 0, { length: 11.6, fix: 2, sag: 0.35, seed: 2 }),
  fix('bulbs2', 'b9_festoon', at(-24, Y[3] - 0.5, -5.6), 0, { length: 23.4, fix: 4, sag: 0.25, seed: 3 }), fix('bulbs3', 'b9_festoon', at(TOWER.x - TOWER.half + 0.12, TOWER.top - 0.6, TOWER.z0 + 0.5), 0, { length: 18, upright: true, seed: 4 }),
  fix('bulbs4', 'b9_festoon', [cx - 3.3, 16.4, cz], 0, { length: 14, upright: true, seed: 5 }),
  ...([[21, 0, 8.4, 4], [19.6, 0, 0.6, 52], [8.6, 0, -2.6, 118], [3.4, 0, 8.6, 180], [-26, 2, -3, -90], [-15.6, 2, -3, -90]] as const).map(([x, f, z, yaw], i) => fix(`arrow${i}`, 'b9_arrow', at(x, Y[f] + 0.002, z), yaw)),
];

// ───────── the yard

const gravelAlong = (id: string, x: number, z: number, yaw: number, length: number, i: number): ObjectDef => fix(id, 'b9_drift', [x, 0, z], yaw, { length, depth: 0.7 + 0.35 * (i % 3), seed: i + 1 });
const letterAt = at(SIGN.x + SIGN.step * 3 + SIGN.w / 2, 0, 0)[0];
const yard: ObjectDef[] = [
  // The R came down here
  { id: 'fallen', prefab: 'b9_letter', pos: [letterAt + 0.6, 0.55, -9.6], rot: [-76, -24, 6] },
  put('crater', 'rubble_pile', letterAt - 1.2, -11.8, 30, { radius: 1.6, height: 0.5, slabs: 1, seed: 8 }),
  // Two floors on a heap, spilled out of the corner
  fix('spill0', 'rubble_pile', at(-25.6, 0, 13.4), 10, { radius: 4.8, height: 1.9, slabs: 9, seed: 3 }), fix('spill1', 'rubble_pile', at(-19.6, 0, 14.6), 80, { radius: 2.8, height: 0.9, slabs: 4, seed: 5 }), fix('spill2', 'rubble_pile', at(-30.6, 0, 13.6), 200, { radius: 2.2, height: 0.8, slabs: 3, seed: 6 }),
  // The demolition firm knocked a hole in the chimney and went bankrupt
  put('digger', 'excavator', -43, -1.8, 80, { swing: 8, boom: 30, stick: 100, curl: 60, wear: 0.95, color: '#c88b1c', size: 1.15 }),
  put('skip0', 'skip', -35.4, -9.4, 24, { length: 5, height: 1.6, wear: 0.8, color: '#5c7a4c' }),
  put('tapes', 'barrier_tape', -47, 23.4, 12, { length: 11, height: 1, lines: 2 }),
  // Under the goliath: what nobody bought
  put('beams0', 'ibeam_stack', 58, 9.6, 90, { length: 9, cols: 6, layers: 3, size: 0.42, wear: 1, seed: 2 }), put('beams1', 'ibeam_stack', 63.6, 13.6, 86, { length: 7, cols: 4, layers: 2, size: 0.5, wear: 1, seed: 4 }),
  put('pipes0', 'pipe_stack', 71, 11, 0, { type: 'steel', radius: 0.42, length: 11, cols: 5, layers: 3, wear: 0.95, seed: 5 }),
  put('siding1', 'rail_track', 66, 21.6, 0, { length: 34, sleepers: 'wood', buffer: true, seed: 6 }), put('wagon5', 'freight_wagon', 71.4, 21.6, 0, { type: 'box', open: true, track: false, graffiti: 1, wear: 0.95, color: '#77402c', seed: 9 }),
  put('wagon6', 'freight_wagon', 55.6, 21.6, 0, { type: 'flat', open: false, load: false, track: false, wear: 0.95, color: '#4d4a44', seed: 5 }), put('beams2', 'ibeam_stack', 85, 4, 4, { length: 10, cols: 5, layers: 3, size: 0.36, wear: 1, seed: 7 }),
  // Meadow in the middle: culvert pipes, drums, the goal of the works team
  put('culverts', 'pipe_stack', -21, 33, 62, { type: 'concrete', radius: 1.2, length: 5, cols: 3, layers: 2, wear: 0.8, seed: 3 }), put('culvert', 'pipe_stack', -29.6, 27.6, 20, { type: 'concrete', radius: 1.2, length: 5, cols: 1, layers: 1, wear: 0.8, seed: 4 }),
  put('drum0', 'cable_drum', 13, 27, 35, { radius: 1.15, cable: false, seed: 2 }), put('drum1', 'cable_drum', 15.4, 29.2, 0, { radius: 0.95, lying: true, cable: false, seed: 3 }), put('drum2', 'cable_drum', 9.3, 29.8, 100, { radius: 1.3, cable: true, seed: 4 }),
  put('goal', 'football_goal', -9, 44, 90), put('goal2', 'football_goal', 15.6, 42.4, -84),
  put('heap0', 'rubble_pile', -38, 41, 0, { radius: 6.5, height: 2.6, slabs: 9, seed: 11 }), put('heap1', 'rubble_pile', 2, 25.4, 0, { radius: 3.6, height: 1.3, slabs: 5, seed: 13 }),
  put('barrels0', 'yard_clutter', -36.6, -1.4, 20, { type: 'barrels', count: 9, radius: 1.9, fallen: 0.45, seed: 4 }), put('barrels1', 'yard_clutter', 43.6, -9, 0, { type: 'tyres', count: 9, radius: 2.2, fallen: 0.6, seed: 6 }), put('tyres0', 'yard_clutter', 21.6, -10.8, 0, { type: 'tyres', count: 12, radius: 2, fallen: 0.7, seed: 7 }), put('tyres1', 'yard_clutter', -72, 18, 0, { type: 'tyres', count: 10, radius: 2.4, fallen: 0.8, seed: 9 }),
  put('pallets0', 'pallet_stack', 41.9, -1.8, 12, { count: 3, layers: 6, seed: 3 }), put('pallets1', 'pallet_stack', -30.4, -41, 5, { count: 3, layers: 5, seed: 5 }),
  put('barrier0', 'jersey_barrier', 22.6, 47.5, 72, { count: 4, graffiti: 0.8, seed: 2 }), put('barrier1', 'jersey_barrier', 51.6, 29.4, 98, { count: 3, graffiti: 0.7, seed: 5 }),
  put('truck', 'truck', 58.6, -7.6, 82, { kind: 'flatbed', paint: 'sand', seed: 6 }),
  // Pilots at the south gate
  put('pad', 'pad_launch', 44, 34, 0, { diameter: 1.4, color: '#e0a11c', accent: '#1b1e21' }), put('table', 'gear_table', 47.4, 36.2, 145, { width: 1.8, seed: 4 }), put('van', 'van', 50.6, 39.6, 128, { paint: 'graphite', seed: 3 }), put('wagon', 'car', 45.2, 43, 96, { body: 'suv', paint: 'sand', seed: 12 }),
  put('cabin', 'site_cabin', 40.6, 52, 180, { levels: 1, count: 2, wear: 0.9, lights: false, color: '#b9b8a6', seed: 5 }),
  ...([[37.6, 44, -90], [50.6, 18, 90], [21.8, 32, 90], [-7.4, 21.6, 180], [-43.6, 24, -90], [-79.4, 2, -90], [53.6, -47.5, 90], [-32, -52.6, 0]] as const).map(([x, z, yaw], i) => put(`lamp${i}`, 'street_lamp', x, z, yaw, { style: 'modern', height: 8 }, 0, { rot: [jit(i, 1) * 2.5, yaw, jit(i, 2) * 3] })),
  // Grit against the walls
  ...([[-12, 12.9, 0, 9], [3.6, 12.9, 0, 6], [14.4, 12.9, 0, 8], [33.4, 12.9, 0, 6], [36.8, 2, 90, 9], [-36.9, -6, -90, 8], [-26, -12.9, 180, 9], [4, -12.9, 180, 10], [25, -12.9, 180, 7]] as const).map(([x, z, yaw, l], i) => { const p = at(x, 0, z); return gravelAlong(`grit${i}`, p[0], p[2], yaw, l, i); }),
];

// ───────── rails north of the factory

const rails: ObjectDef[] = [
  put('siding', 'rail_track', (SITE.x0 - 62 + 56) / 2, RAIL_Z, 0, { length: 200, sleepers: 'wood', buffer: false, seed: 3 }),
  ...([['tank', -44, 0], ['box', -22.6, 1], ['gondola', 3, 0], ['box', 23.4, 1], ['flat', 43.2, 0]] as const).map(([type, x, open], i) => put(`wagon${i}`, 'freight_wagon', x, RAIL_Z, 0, { type, open: !!open, load: i === 2, track: false, graffiti: 0.9, wear: 0.9, color: ['#4d5358', '#6e3a2a', '#5a4a3c', '#54624f', '#4b4540'][i], seed: i + 2 })),
  put('sleepers', 'ibeam_stack', 64, -62, 8, { length: 8, cols: 4, layers: 2, size: 0.16, wear: 1, seed: 9 }),
];

// ───────── fence

type Run = [x: number, z: number, yaw: number, panels: number];
function run(from: [number, number], to: [number, number], skip: [number, number][] = []): Run[] {
  const l = Math.hypot(to[0] - from[0], to[1] - from[1]), ux = (to[0] - from[0]) / l, uz = (to[1] - from[1]) / l, yaw = (-Math.atan2(uz, ux) * 180) / Math.PI, out: Run[] = [];
  let a = 0;
  for (const [s0, s1] of [...skip, [l, l]] as [number, number][]) { const free = s0 - a, n = Math.max(1, Math.round(free / 27.5)), each = Math.floor(free / n / 2.5); for (let i = 0; i < n && each > 0; i++) { const m = a + (i + 0.5) * (free / n); out.push([from[0] + ux * m, from[1] + uz * m, yaw, each]); } a = s1; }
  return out;
}
const fences: ObjectDef[] = [
  ...run([SITE.x0, SITE.z0], [SITE.x1, SITE.z0]), ...run([SITE.x1, SITE.z0], [SITE.x1, SITE.z1]), ...run([SITE.x1, SITE.z1], [SITE.x0, SITE.z1], [[SITE.x1 - SITE.gate - 5, SITE.x1 - SITE.gate + 5]]), ...run([SITE.x0, SITE.z1], [SITE.x0, SITE.z0], [[SITE.z1 - RAIL_Z - 4, SITE.z1 - RAIL_Z + 3.4]]),
].map(([x, z, yaw, panels], i) => put(`fence${i}`, 'b9_fence', x, z, yaw, { panels, missing: 0.05 + 0.06 * (i % 3), graffiti: z > 0 || x > 80 ? 0.6 : 0.3, seed: 1 + (i % 7) }));

// ───────── courses: the pilots who come here built their gates from water pipe

const H = Y[0] + 0.02;
const pvc = (id: string, x: number, z: number, yaw: number, number: number, scale = 1.2, y = 0): ObjectDef => put(id, 'gate_5ft', x, z, yaw, { style: 'fabric', color: number % 2 ? '#e0a11c' : '#c23b2a', accent: '#17191b', sponsor: 'signal9', design: 'chevron', number }, y, { scale });
const gates: ObjectDef[] = [
  pvc('g1', -9, 13, 87, 1, 1.35), pvc('g2', -54, 13.8, 88, 2, 1.35), pvc('g5', -27.4, -44.4, -68, 5, 1.35), put('ring', 'gate_hoop', 0, -46, -90, { diameter: 2.4, height: 1.45, color: '#e0a11c', accent: '#17191b' }), pvc('g6', 26.4, -46, -90, 7, 1.35), pvc('g7', 45.6, -40, -132, 8, 1.35), pvc('g8', 47.4, -10, 180, 9, 1.35), pvc('g9', 36, 14.4, 90, 10, 1.35), pvc('g13', 7.4, 1.5, 176, 14, 1.35),
];
const facing = (dx: number, dz: number): number => (Math.atan2(-dx, -dz) * 180) / Math.PI;
const hole = (() => { const a = (CHIMNEY.yaw * Math.PI) / 180, r = chimneyRadius(3) - 0.2; return { pos: [cx + Math.sin(a) * r, 3.05, cz + Math.cos(a) * r] as Vec3, yaw: facing(Math.sin(a), Math.cos(a)) }; })();
const shaft = at(TOWER.x, 0, (TOWER.z0 + TOWER.z1) / 2);
const missing: GateDef = { pos: at(SIGN.x + SIGN.step * 3 + SIGN.w / 2, SIGN.y + SIGN.h / 2 + 0.1, SIGN.z), rot: [0, 180, 0], size: [SIGN.step + 0.5, SIGN.h - 0.1] };

const circuit: GateDef[] = [
  { object: 'g1' }, { object: 'g2' },
  { pos: [cx, 3, -8.9], rot: [0, -90, 0], size: [7, 5], kind: 'checkpoint' },
  { pos: [-39.6, 3.6, AT[2] - 3], rot: [0, 0, 0], size: [9, 6.6], kind: 'checkpoint' },
  { object: 'g5' }, { object: 'ring' }, { object: 'g6' },
  { object: 'g7' }, { object: 'g8' }, { object: 'g9' },
  bayGate('S', 9, 0, false), { pos: at(12, H + 1.5, -3), rot: [0, 90, 0], size: [3.5, 3] }, bayGate('S', 6, 0, true), { object: 'g13' },
];
/** Wide around the chimney and clear of the corner of the boiler house. The short way is there for those who dare. */
const lap: Vec3[] = [[-64.8, 1.7, 10.4], [-67.8, 2.1, 2.6], [-65, 2.5, -5], [-50, 2.8, -11], [-44.4, 3.1, -17.6], [-34.4, 2.8, -39.4], [-17.6, 1.9, -46.6], [49.8, 2, -31]];
const inside: GateDef[] = [
  bayGate('S', 3, 0, false), bayGate('W', 2, 1, true),
  // Over the roof of the boiler house, back down into the mouth of the pipe bridge
  { pos: [-62, 15.4, -22.6], rot: [0, 0, 0], size: [9, 6], kind: 'checkpoint' }, { pos: [-48.6, 10.9, AT[2] - 3 + 1.1], rot: [0, -90, 0], size: [2.5, 3.1] }, bayGate('W', 1, 2, false, { pos: at(-36, Y[2] + 2.05, -3), size: [5.2, 3] }), { pos: at(-12, Y[2] + 1.5, -3), rot: [0, -90, 0], size: [3.5, 3] },
  { ...missing }, { pos: [shaft[0], TOWER.top, shaft[2]], rot: [-90, 0, 0], size: [4.5, 4.4], kind: 'dive' }, { pos: at(TOWER.x, 1.8, TOWER.z1 + TOWER.wall / 2), rot: [0, 180, 0], size: [3.2, 3.1], kind: 'finish' },
];
/** Up through the fallen corner between the last column and the edge of the slab, wide over the boiler house, out of the light well clear of its corner column. */
const climb: Vec3[] = [[-15.4, 3.4, -20.8], [-20.2, 5.4, -23], [-45, 11.2, -18.6], [-56, 14.8, -17], [-57.4, 13.9, -28.6], [-0.6, 11.6, -27.7]];
const line9: GateDef[] = [
  { pos: [-37, 37, -16.4], rot: [0, 128, 0], size: [13, 12], kind: 'checkpoint' },
  { pos: [cx, CHIMNEY.H + 0.2, cz], rot: [-90, 0, 0], size: [3.7, 3.7], kind: 'dive' }, { pos: hole.pos, rot: [0, hole.yaw, 0], size: [4.1, 5.2] },
  { pos: [BASIN.x, 3, BASIN.z - 0.6], rot: [0, -86, 0], size: [10, 6], kind: 'checkpoint' },
  { ...missing, rot: [0, 0, 0] }, { pos: at((WELL.x0 + WELL.x1) / 2 - 0.6, Y[3] + 0.5, 1.4), rot: [-90, 0, 0], size: [5.6, 5], kind: 'dive' }, { ...bayGate('S', 6, 0, true), kind: 'finish' },
];

/** The two dives are too narrow for a line that only knows the gates. */
const down: Vec3[] = [
  [-48, 47.4, -7.8], [cx + 3.4, 52.4, cz - 2.5], ...[38, 26, 15, 8].map((y): Vec3 => [cx, y, cz]), [BASIN.x, 1.7, BASIN.z - 0.6], at(0, 8.6, 0.2), at(0.8, 3.9, 1.3),
];

// ───────── green

const wood = [{ prefab: 'tree_birch', weight: 5 }, { prefab: 'tree_spruce', weight: 3 }, { prefab: 'tree_oak', weight: 2 }], edge = SIZE / 2 - 3;
const strip = (x0: number, z0: number, x1: number, z1: number, count: number, seed: number): ScatterDef[] => {
  const area = { shape: 'rect' as const, x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2 };
  return [
    { items: wood, count, seed, area, cluster: 0.35, scale: [0.75, 1.25], min_distance: 3.4 },
    { items: [{ prefab: 'plant_shrub_b', weight: 3 }, { prefab: 'sapling_birch', weight: 2 }], count: Math.round(count * 0.6), seed: seed + 50, area, cluster: 0.6, scale: [0.6, 1.2], min_distance: 2 },
  ];
};
const scatter: ScatterDef[] = [
  ...strip(-edge, -edge, edge, SITE.z0 - 3.5, 240, 3), ...strip(-edge, SITE.z1 + 3.5, edge, edge, 260, 7), ...strip(-edge, SITE.z0, SITE.x0 - 3.5, SITE.z1, 125, 11), ...strip(SITE.x1 + 3.5, SITE.z0, edge, SITE.z1, 125, 15),
  // Inside the fence the birches are thirty years younger
  { items: [{ prefab: 'sapling_birch', weight: 4 }, { prefab: 'plant_shrub_b', weight: 3 }, { prefab: 'tree_birch' }], count: 60, seed: 31, area: { shape: 'rect', x: -18, z: 39, hx: 34, hz: 15 }, cluster: 0.6, scale: [0.55, 1.05], min_distance: 2 },
  { items: [{ prefab: 'sapling_birch', weight: 3 }, { prefab: 'plant_shrub_b', weight: 2 }], count: 26, seed: 33, area: { shape: 'rect', x: -80, z: 20, hx: 6, hz: 32 }, cluster: 0.4, scale: [0.6, 1.1], min_distance: 2 },
  { items: [{ prefab: 'sapling_birch', weight: 3 }, { prefab: 'plant_shrub_b', weight: 3 }], count: 30, seed: 35, area: { shape: 'rect', x: 74, z: 42, hx: 14, hz: 11 }, cluster: 0.5, scale: [0.6, 1.1], min_distance: 2 },
  { items: [{ prefab: 'sapling_birch', weight: 3 }, { prefab: 'plant_shrub_b', weight: 2 }], count: 34, seed: 37, area: { shape: 'rect', x: 0, z: -65.6, hx: 84, hz: 2.4 }, cluster: 0.5, scale: [0.5, 1], min_distance: 1.6 },
  { items: [{ prefab: 'plant_shrub_b', weight: 3 }, { prefab: 'sapling_birch' }], count: 40, seed: 39, area: { shape: 'rect', x: 0, z: -20, hx: 86, hz: 40 }, cluster: 0.5, scale: [0.4, 0.8], min_distance: 2.5 },
  { items: [{ prefab: 'plant_weed', weight: 3 }, { prefab: 'plant_shrub_b' }], count: 90, seed: 43, area: { shape: 'rect', x: 4, z: -8, hx: 56, hz: 40 }, cluster: 0.6, scale: [0.7, 1.4], min_distance: 1.2, collide: false },
];

const spot = (en: string, tr: string, pos: Vec3, yaw: number, pitch = -8) => ({ name: L(en, tr), pos, yaw, pitch });

const map: MapDef = {
  version: 1, id: 'bando-9', name: L('Bando 9', 'Bando 9'), author: 'AIRMODE',
  blurb: L('Factory no. 9 has been empty for decades. Three floors of open windows, a corner that fell down, a lift shaft, and a chimney with a way in at the top and a way out at the foot.', '9 numaralı fabrika yıllardır boş. Üç kat açık pencere, çökmüş bir köşe, asansör boşluğu ve tepesinden girilip dibinden çıkılan bir baca.'),
  category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['bando', 'freestyle', 'dive', 'indoor'],
  env: {
    sky: 'overcast', sky_rotation: 60, exposure: 0.1, wetness: 0.55, fog: { density: 0.0011, height_falloff: 0.012, max_opacity: 0.85 },
    grade: { saturation: 1.04, contrast: 1.15, temperature: 0.02 }, wind: { x: -1.2, z: 0.8, turbulence: 0.1, gust: 0.2 }, temperature_c: 9, ambience: ['wind', 'industrial', 'forest'],
  },
  terrain: {
    size: SIZE, resolution: 513, horizon: 'forest', grass: { density: 0.8, height: 0.3, dry: 0.28 },
    ops: [
      { op: 'flat', height: 2.2 }, { op: 'fbm', amp: 5, freq: 0.012, octaves: 4, seed: 9, warp: 0.3, gain: 0.45 },
      { op: 'mask_rect', x: (SITE.x0 + SITE.x1) / 2, z: (SITE.z0 + SITE.z1) / 2, hx: (SITE.x1 - SITE.x0) / 2 + 2, hz: (SITE.z1 - SITE.z0) / 2 + 2, falloff: 16, target: 0 },
      { op: 'mask_rect', x: -120, z: RAIL_Z, hx: 40, hz: 3.4, falloff: 6, target: 0 },
      { op: 'path', points: [55, 75, 95, 115, 135, 149].map((z): [number, number] => [roadX(z), z]), width: 6, falloff: 4, smooth: 14, lower: 0.05 },
      { op: 'mask_rect', x: BASIN.x, z: BASIN.z, hx: BASIN.hx + 0.35, hz: BASIN.hz + 0.35, falloff: 0.55, target: BASIN.floor },
    ],
    layers: [
      { texture: 'sparse_grass', grass: 1, cover: 'meadow' },
      { texture: 'sparse_grass', mask: 'paint3', noise: 0.6, scale: 3.1, tint: '#d4f0ff', grass: 0.3, cover: 'forest' },
      { texture: 'gravel_floor', mask: 'paint2', noise: 0.6, tint: '#8f9aa8', grass: 0.08, cover: 'dry' },
      { texture: 'cracked_concrete', mask: 'paint0', noise: 0.35, tint: '#bcc5ca', material: 'concrete' },
      { texture: 'sparse_grass', mask: 'paint1', noise: 0.7, scale: 1.3, tint: '#a8c8c8', grass: 0.4, cover: 'dry' },
      // Steep banks. Without a sixth layer the hills around would bring a rock scan of 2.7 MB along that nobody sees under the trees.
      { texture: 'sparse_grass', slope: [30, 43, 90, 91], noise: 0.6, scale: 3.1, tint: '#d4f0ff', grass: 0.2, cover: 'forest' },
    ],
    paint: groundPaint(),
  },
  water: { y: BASIN.water, kind: 'pool', wave: 0.012, clarity: 0.9, color: '#26352c', bounds: { x: BASIN.x, z: BASIN.z, hx: BASIN.hx, hz: BASIN.hz } },
  objects: [...works, ...onTop, ...climbers, ...indoor, ...yard, ...rails, ...fences, ...gates],
  scatter,
  spawns: [
    { pos: [44, 0.06, 34], yaw: 50, snap: true },
    { pos: [6, 0.05, 8], yaw: 70, snap: true },
    { pos: at(3, Y[0] + 0.02, -9.4), yaw: 180 },
    { pos: at(17, Y[3] + 0.03, -2), yaw: 95 },
    // Start of the line down the flue: on the roof, face to face with the chimney
    { pos: at(-17, Y[3] + 0.03, -9.6), yaw: 128 },
  ],
  courses: [
    { id: 'yard', name: L('Works circuit', 'Fabrika turu'), kind: 'race', laps: 3, gates: circuit, line: lap, medals: { bronze: 97.7, silver: 73.3, gold: 60.8, author: 54.3 }, drone: 'race-5' },
    { id: 'floors', name: L('Floor by floor', 'Kat kat'), kind: 'sprint', laps: 1, gates: inside, line: climb, medals: { bronze: 28.4, silver: 21.3, gold: 17.7, author: 15.8 }, drone: 'race-5' },
    { id: 'flue', name: L('Down the flue', 'Baca dalışı'), kind: 'freestyle_line', laps: 1, gates: line9, line: down, medals: { bronze: 27.4, silver: 20.5, gold: 17, author: 15.2 }, drone: 'race-5' },
  ],
  spots: [
    spot('Chimney', 'Baca', [-40, 9, 9], 77, 16), spot('Fallen corner', 'Çökmüş köşe', [-22, 5, 0], 0, 4), spot('Lift shaft', 'Asansör boşluğu', [shaft[0], 27, 4], 0, -38), spot('The missing R', 'Düşen R', [letterAt, 18, -2], 0, -14),
    spot('Light well', 'Aydınlık', at(0.5, 18.6, 9), 0, -48), spot('Pipe bridge', 'Boru köprüsü', [-40.8, 5.5, -8], 0, 8), spot('Goliath crane', 'Portal vinç', [52, 7, 36], -28, 2), spot('Boxcar', 'Kapalı vagon', [-22.6, 3.4, -52.6], 0, -4),
  ],
  bounds: { radius: 125, ceiling: 90 },
  probe: { min: [-68, -0.4, -44], max: [80, 14.4, 2], cell: 1.4 },
  drone: 'vanta-5-freestyle',
  thumb: { pos: [41, 2.4, 27], yaw: 56, pitch: 6, fov: 62 },
};
export default map;
