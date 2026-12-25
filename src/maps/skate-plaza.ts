// Skate Plaza: a concrete park in the old town, dug into the square below the brick arches of the tramway. Drawing in skate-plaza/plan.ts, ground in ground.ts,
// pieces that only this park has in prefabs.ts. +X is east, -Z is north.
import { L } from '../core/i18n';
import type { GateDef, MapDef, ObjectDef, PrefabParams, ScatterDef, Vec3 } from '../core/types';
import { HILL, paint, RES, sculpt, SIZE } from './skate-plaza/ground';
import { arch, DEPOT, POOL, RAIL, SLAB, SNAKE } from './skate-plaza/plan';
import { CORAL, CREAM, MUSTARD, NAVY, TEAL } from './skate-plaza/prefabs';

const put = (id: string, prefab: string, x: number, z: number, yaw = 0, params?: PrefabParams, y = 0, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos: [x, y, z], rot: [0, yaw, 0], snap: true, ...(params ? { params } : {}), ...more });
/** On the slab, and everything else with a height of its own. */
const fix = (id: string, prefab: string, x: number, z: number, yaw = 0, params?: PrefabParams, y: number = SLAB, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos: [x, y, z], rot: [0, yaw, 0], ...(params ? { params } : {}), ...more });
const row = (n: number, f: (i: number) => ObjectDef): ObjectDef[] => Array.from({ length: n }, (_, i) => f(i));
/** Repeatable spread for a series of things, -1..1. */
const jit = (i: number, s: number): number => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
const N = 0, W = 90, S = 180, E = -90;

// ───────── the park

/** Deck of the big wooden ramp. */
const VERT = SLAB + 3.9;

const park: ObjectDef[] = [
  fix('slab', 'sp_park', 0, 0, 0, undefined, 0), fix('people', 'sp_people', 0, 0, 0, undefined, 0),
  fix('pipe', 'sp_fullpipe', 22, -10, E),
  fix('hump', 'sp_hump', SNAKE.x, 2, 0, { length: 26, height: 3.3 }),
  fix('vert', 'skate_halfpipe', 30, 14, 90, { height: 3.9, radius: 3.9, flat: 4, width: 16, surface: 'wood', rail: false }),
  fix('pad', 'pad_launch', 23.2, 8.4, 73, { diameter: 1.1, color: CORAL, accent: NAVY }, VERT),
  fix('seats', 'sp_steps', -14, -19.6, 0, { width: 17, rows: 4 }),
  fix('sail0', 'sp_sail', -19.5, -19.5, 8, { size: 7.5, height: 6.4, color: CORAL }), fix('sail1', 'sp_sail', -9.6, -19, 96, { size: 7, height: 6.9, color: MUSTARD }),
  // Street section
  fix('funbox', 'skate_funbox', 1.5, 20.5, 90, { height: 0.8, width: 5.5, length: 9.5 }),
  fix('stairs', 'skate_stairs', 19.5, 31.5, 90, { steps: 7, width: 4.5 }),
  fix('quarter0', 'skate_quarter', 3, 35.6, S, { height: 1.8, radius: 2.4, width: 12 }), fix('quarter1', 'skate_quarter', -33.5, -23.6, 0, { height: 1.6, radius: 2.4, width: 7 }),
  fix('spine', 'skate_spine', 41.4, 0.5, 0, { height: 1.5, width: 6 }),
  fix('ledge0', 'skate_ledge', -11, 19.5, 84, { length: 4.5, height: 0.45, depth: 0.7 }), fix('ledge1', 'skate_ledge', -20.5, 20, 60, { length: 3, height: 0.35, depth: 1.6, surface: 'granite' }), fix('ledge2', 'skate_ledge', 7, 29.4, 0, { length: 4, height: 0.4, depth: 0.6, surface: 'granite' }),
  fix('rail0', 'skate_rail', -11.4, 22.4, 87, { kind: 'flat', length: 5.5, height: 0.4, color: 'red' }), fix('rail1', 'skate_rail', -4.6, 32, 78, { kind: 'kinked', length: 6, height: 0.35 }), fix('rainbow', 'skate_rail', 10.2, 17.6, 0, { kind: 'rainbow', length: 5, height: 0.6, color: 'red' }),
  fix('wall0', 'graffiti_wall', 45.2, 13, W, { length: 24, height: 3, art: 0 }), fix('wall1', 'graffiti_wall', -47.9, 21, W, { length: 16, height: 2.6, art: 2 }), fix('wall2', 'graffiti_wall', -1.5, -24.6, 4, { length: 8, height: 2.8, art: 4 }),
  // Light for the evening
  ...([[-44.6, -21.6, -45], [43.4, -21.4, 45], [-44.8, 33.6, -135], [31.5, -22.6, 0]] as const).map(([x, z, yaw], i) => fix(`mast${i}`, 'floodlight_mast', x, z, yaw, { height: 13, lamps: 4, lights: false, seed: i + 1 })),
  ...([[-20.4, 8, 30, TEAL, false], [-6.8, 13.2, 100, CORAL, true], [-16.4, -15.8, 80, MUSTARD, false], [12.2, 21.4, 20, NAVY, false], [-26.6, 11, 160, CREAM, true], [24.6, 24.6, 60, CORAL, false]] as const).map(([x, z, yaw, color, flipped], i) => fix(`board${i}`, 'sp_board', x, z, yaw, { color, flipped })),
  ...([[-7.6, 13.9, 0], [16.9, 24.8, 90], [-26.4, -13, 90]] as const).map(([x, z, yaw], i) => fix(`bench_p${i}`, 'bench', x, z, yaw + 180, { kind: 'plain' })), fix('bin_p0', 'bin', -4.9, 14.2, 0, { kind: 'street' }), fix('bin_p1', 'bin', 17, 27.4, 0, { kind: 'street' }),
];

// ───────── the tramway

const rails: ObjectDef[] = [
  ...row(3, (i) => fix(`via${i}`, 'viaduct', (i - 1) * 8 * RAIL.span, RAIL.z, 0, { type: 'arch', spans: 8, span: RAIL.span, height: RAIL.deck, width: RAIL.width, graffiti: 0.85, lights: false, seed: i + 3 }, 0)),
  fix('tramway', 'sp_tramway', 0, RAIL.z, 0, { half: RAIL.half }, RAIL.deck + 0.02),
  // The line ends in the ground floors of the terminus buildings
  fix('term_w', 'office_block', -141, RAIL.z, 90, { floors: 6, bays: 6, style: 'brick', scans: false, seed: 4 }, 0), fix('term_e', 'office_block', 141, RAIL.z, -90, { floors: 6, bays: 6, style: 'brick', scans: false, seed: 6 }, 0),
  // Life below the arches
  put('stall0', 'picnic_table', arch(2) - 1.6, RAIL.z + 1, 12, { kind: 'old' }), put('stall1', 'picnic_table', arch(2) + 1.8, RAIL.z - 1.6, 80, { kind: 'old', seed: 3 }), put('racks', 'bike_rack', arch(3) + 0.4, RAIL.z + 2, 0, { hoops: 6, bikes: 0.8, seed: 4 }), put('racks2', 'bike_rack', arch(5) + 2.6, RAIL.z - 2.2, 0, { hoops: 4, bikes: 0.6, seed: 9 }),
  put('crates', 'pallet_stack', arch(6) - 3, RAIL.z + 1.2, 6, { count: 2, layers: 8, seed: 5 }), put('trash0', 'trash_pile', arch(6) + 3.4, RAIL.z - 1.4, 40, { bags: 5, seed: 3 }),
];

// ───────── the old tram depot

const { x: DX, z: DZ, half: DH } = DEPOT;
const depot: ObjectDef[] = [
  fix('depot', 'factory_hall', DX, DZ, 0, { bays: 8, width: 18, height: 8, roof: 'gable', wall: 'red', broken: 0.12, crane: false, graffiti: 0.7, lights: true, steel: '#3f6a6a', seed: 4 }, 0),
  fix('oldtram', 'sp_tram', DX - 5.6, DZ + 5.4, 90, { color: '#b5432f' }, 0.07),
  fix('ramp0', 'skate_quarter', DX + 6.3, DZ + 12.4, E, { height: 1.9, radius: 2.4, width: 10, surface: 'wood', rail: false }, 0.06), fix('ramp1', 'skate_spine', DX + 6, DZ - 13, 90, { height: 1.2, width: 5, surface: 'wood' }, 0.06),
  fix('dbench', 'bench', DX + 8, DZ + 0.6, E, { kind: 'plain' }, 0.06), fix('dcrates', 'pallet_stack', DX + 7.4, DZ - 5.6, 4, { count: 2, layers: 7, seed: 8 }, 0.06), fix('dtyres', 'yard_clutter', DX - 7, DZ - 12, 0, { type: 'tyres', count: 7, radius: 1.3, fallen: 0.5, seed: 4 }, 0.06), fix('ddrum', 'cable_drum', DX - 6.6, DZ - 19, 20, { radius: 0.9, lying: true, cable: false }, 0.06),
  // Yard
  put('cafe', 'container', 74, -52, 90, { length: 6, color: 'ochre', doors: 'through', logo: false, graffiti: 0.4, seed: 3 }), put('box0', 'container', 78.6, -66, 0, { length: 12, color: 'blue', doors: 'closed', graffiti: 0.9, seed: 5 }), put('box1', 'container', 78.6, -66, 3, { length: 12, color: 'red', doors: 'closed', graffiti: 0.6, seed: 7 }, 2.6),
  put('cafe_t0', 'picnic_table', 69, -48.6, 10), put('cafe_t1', 'picnic_table', 73.4, -47.4, 40, { seed: 4 }), put('cafe_t2', 'picnic_table', 78, -48.8, 80, { seed: 6 }),
  put('ycar0', 'van', 58, -72, 172, { paint: 'white', seed: 4 }), put('ycar1', 'car', 62.4, -72.4, 184, { body: 'hatch', paint: 'red', seed: 5 }), put('ycar2', 'car', 71.2, -72, 2, { body: 'sedan', paint: 'graphite', seed: 6 }),
  put('ytruck', 'truck', 79.6, 22, 4, { kind: 'box', paint: 'white', seed: 3 }), put('ypallets', 'pallet_stack', 77.2, 4, 0, { count: 3, layers: 6, seed: 6 }), put('yskip', 'skip', 79.4, -10, 8, { length: 4, seed: 3 }), put('yreels', 'cable_drum', 78, -16.6, 60, { radius: 1.2, count: 2 }),
  put('ywall', 'graffiti_wall', 53.6, -64, 90, { length: 24, height: 2.6, art: 3 }), put('ylamp0', 'street_lamp', 54.4, 38, 90, { height: 7 }), put('ylamp1', 'street_lamp', 55, -24, 90, { height: 7 }),
];

// ───────── court, playground and lawns north of the arches

const north: ObjectDef[] = [
  fix('court', 'basketball_court', -22, -62, 90, { size: 'full', color: 'red', fence: true }, 0.02),
  put('play', 'playground', 8.6, -73.6, 14, { seed: 3 }), put('swings', 'swing_set', 11.6, -59.5, 80, { seats: 2 }), put('dome', 'climbing_dome', 17.6, -79, 0, { radius: 2.4 }),
  ...([[-2.2, -60, 90], [2.4, -66, -90], [-2.2, -74, 90], [2.4, -55, -90], [-44, -50.2, 180], [36, -49.8, 180]] as const).map(([x, z, yaw], i) => put(`bench${i}`, 'bench', x, z, yaw, { kind: 'park' })),
  ...([[-3, -70], [3, -58], [-41, -50], [44, -49.6]] as const).map(([x, z], i) => put(`bin${i}`, 'bin', x, z, i * 90, { kind: 'street' })),
  ...([[0, -51.4, 0], [0, -80, 0], [-46, -50.6, 0], [30, -50.2, 0]] as const).map(([x, z, yaw], i) => put(`lamp_n${i}`, 'street_lamp', x + 2.6, z, yaw, { style: 'classic', height: 4.5 })),
  put('statue', 'statue', HILL.x, HILL.z, 200, { figure: 'wings', height: 1.9 }, -0.05),
];

// ───────── streets

const X = -60.5, Z = 64, J = 13.6;
const road = (id: string, x: number, z: number, yaw: number, length: number, seed: number, params?: PrefabParams): ObjectDef => fix(id, 'road', x, z, yaw, { length, seed, ...params }, 0);
const streets: ObjectDef[] = [
  fix('junction', 'road_junction', X, Z, 0, { kind: 'cross' }, 0),
  road('st_n0', X, Z - J, N, 60, 2, { crossing: 'middle' }), road('st_n1', X, Z - J - 60, N, 13.4, 3), road('st_n2', X, Z - J - 73.4, N, 26, 4, { sidewalk_width: 1 }), road('st_n3', X, Z - J - 99.4, N, 60, 5), road('st_n4', X, Z - J - 159.4, N, 18, 6),
  road('st_s', X, Z + J, S, 50, 7), road('st_w', X - J, Z, W, 53, 8), road('st_e0', X + J, Z, E, 60, 9, { crossing: 'middle' }), road('st_e1', X + J + 60, Z, E, 60, 10), road('st_e2', X + J + 120, Z, E, 54, 11),
  put('sig0', 'traffic_light', -53.6, 57.2, 180, undefined, 0.12), put('sig1', 'traffic_light', -67.4, 70.8, 0, undefined, 0.12), put('stop', 'bus_stop', -22, 58.9, 180, { seed: 3 }, 0.14),
  ...row(6, (i) => put(`lamp_s${i}`, 'street_lamp', -34 + i * 25, 58.8, 0, { height: 8 }, 0.12)), ...row(4, (i) => put(`lamp_w${i}`, 'street_lamp', -55.4, 40 - i * 21, 270, { height: 8 }, 0.12)), ...row(2, (i) => put(`lamp_x${i}`, 'street_lamp', -55.4, -56 - i * 22, 270, { height: 8 }, 0.12)),
  put('bus', 'bus', -8, 62.2, E, { paint: 'blue', seed: 2 }, 0.04),
  ...([['car', -58.8, 30, 0, 'hatch', 'blue'], ['car', -62.2, 6, 180, 'suv', 'sand'], ['van', -58.8, -52, 0, '', 'silver'], ['car', 28, 65.8, 90, 'sedan', 'white'], ['car', -62.2, -74, 180, 'coupe', 'black'], ['car', 50, 62.2, -90, 'hatch', 'green']] as const)
    .map(([prefab, x, z, yaw, body, color], i) => put(`traffic${i}`, prefab, x, z, yaw, { ...(body ? { body } : {}), paint: color, seed: i + 11 }, 0.05)),
  put('kiosk', 'corner_shop', 41, 51, 180, { seed: 4 }), put('board_ad', 'billboard', -72.4, -31.4, 84, { width: 7, poster: 4, clearance: 4.5, lights: false }),
];

// ───────── the houses around the square

/** `side` the front looks to. */
const house = (id: string, prefab: string, x: number, z: number, side: 'n' | 'e' | 's' | 'w', params: PrefabParams): ObjectDef => fix(id, prefab, x, z, { n: S, e: 90, s: 0, w: E }[side], params, 0);
const flats = (id: string, x: number, z: number, side: 'n' | 'e' | 's' | 'w', floors: number, bays: number, style: 'brick' | 'plaster' | 'old' | 'panel', color: string, seed: number, more?: PrefabParams): ObjectDef => house(id, 'apartment_block', x, z, side, { floors, bays, style, color, seed, scans: false, ...more });
const PLAIN = '#ffffff', OCHRE = '#e8c284', ROSE = '#e2b49c', SAGE = '#c2cfb8', SKY = '#bfd3dc', IVORY = '#f3e8d2';
const TOWN = [ROSE, OCHRE, SKY, IVORY, SAGE] as const;
const city: ObjectDef[] = [
  // West: the house with the plane on it turns its blind side to the park
  flats('mural_house', -79.6, -17, 's', 7, 7, 'plaster', IVORY, 5, { side_bays: 5, shops: false }), fix('mural', 'sp_gable', -67.45, -17, 90, { width: 17.7, height: 23 }, 0),
  ...row(4, (i) => house(`town${i}`, 'townhouse', -72.2, -3.4 + i * 8.05 + 0.4, 'e', { floors: 3 + (i % 2), width: 8, color: TOWN[i % 5]!, seed: i + 2 })),
  flats('w1', -74.2, 43, 'e', 6, 6, 'brick', PLAIN, 3), flats('w2', -74.2, -58, 'e', 5, 8, 'old', ROSE, 7), flats('w3', -74.2, -88, 'e', 6, 7, 'brick', PLAIN, 9),
  // North
  flats('n0', -38, -92.4, 's', 5, 8, 'old', OCHRE, 11), flats('n1', -12, -92.4, 's', 6, 7, 'brick', PLAIN, 12), ...row(3, (i) => house(`town_n${i}`, 'townhouse', 4.4 + i * 8.05, -91.4, 's', { floors: 4 - (i % 2), width: 8, style: i === 1 ? 'brick' : 'plaster', color: TOWN[(i + 2) % 5]!, seed: i + 21 })), flats('n2', 39, -92.4, 's', 6, 8, 'plaster', SAGE, 13), flats('n3', 67, -92.4, 's', 5, 7, 'old', IVORY, 14),
  // East, behind the depot
  flats('e0', 92, -62, 'w', 6, 8, 'brick', PLAIN, 15), flats('e1', 92, -12, 'w', 7, 8, 'plaster', ROSE, 16), flats('e2', 92, 14.6, 'w', 5, 7, 'old', SKY, 17, { shops: false }), flats('e3', 92, 41, 'w', 6, 8, 'brick', PLAIN, 18),
  // South, behind the pilots
  flats('s0', -36, 77.4, 'n', 5, 8, 'old', SKY, 19), house('s1', 'office_block', -8.6, 79, 'n', { floors: 5, bays: 8, style: 'brick', color: '#f4ece2', scans: false, seed: 6 }), ...row(3, (i) => house(`town_s${i}`, 'townhouse', 8.6 + i * 8.05, 76.4, 'n', { floors: 3 + (i % 2), width: 8, style: i === 2 ? 'brick' : 'plaster', color: TOWN[(i * 2 + 1) % 5]!, seed: i + 31 })), flats('s2', 43, 77.4, 'n', 6, 8, 'plaster', OCHRE, 20), flats('s3', 71, 77.4, 'n', 5, 7, 'brick', PLAIN, 22), flats('s4', 98, 77.4, 'n', 6, 8, 'old', IVORY, 23),
  flats('sw', -88, 78, 'n', 6, 7, 'plaster', SAGE, 24), flats('nw', -92, 46, 's', 5, 6, 'old', PLAIN, 25, { balconies: false }),
  // Second row
  ...([[-106, -82, 'e', 8, 'panel'], [-112, 12, 'e', 9, 'panel'], [-44, -118, 's', 9, 'panel'], [26, -120, 's', 8, 'brick'], [118, -78, 'w', 9, 'panel'], [116, 22, 'w', 8, 'panel'], [-18, 106, 'n', 8, 'panel'], [60, 108, 'n', 9, 'panel']] as const).map(([x, z, side, floors, style], i) => flats(`far${i}`, x, z, side, floors, 8, style, TOWN[i % 5]!, 40 + i, { balconies: false, shops: false })),
];

// ───────── green: planes along the streets, lawns, islands

const tree = (id: string, x: number, z: number, i: number, height: number, y?: number): ObjectDef => ({ ...put(id, 'tree_linden', x + jit(i, 1) * 0.4, z + jit(i, 2) * 0.4, i * 67, { variant: (i % 3) + 1, height }, y ?? -0.05), scale: 0.9 + 0.12 * (jit(i, 3) + 1) });
const planes: ObjectDef[] = [
  ...row(5, (i) => tree(`plane_w${i}`, -53, 44 - i * 9.6, i, 12)),
  ...([[-41, 53], [-31, 54], [-10, 53.4], [0, 54], [10, 53], [20, 54.2], [30, 53.4]] as const).map(([x, z], i) => tree(`plane_s${i}`, x, z, i + 9, 12)),
  ...([[-47, -56], [-47, -67], [-46, -78], [-33, -78.6], [-20, -79], [-8, -78], [5, -53.6], [20, -54], [17, -66], [46, -56], [47, -67], [45, -78], [33, -79.4], [38, -54.4]] as const).map(([x, z], i) => tree(`plane_n${i}`, x, z, i + 17, 11 + (i % 3) * 1.5)),
  ...([[51, -20], [51.2, -9], [51, 6], [51.2, 20]] as const).map(([x, z], i) => tree(`plane_e${i}`, x, z, i + 33, 9)),
  // On the islands of the slab
  ...([[-18.4, 27.4], [-9.8, 27.7], [13.7, 14], [-24.2, 33.3]] as const).map(([x, z], i) => tree(`plane_i${i}`, x, z, i + 41, 8)),
];
const clear = [{ x: -22, z: -62, r: 18 }];
const scatter: ScatterDef[] = [
  { items: [{ prefab: 'bush_a', weight: 2 }, { prefab: 'bush_flower', weight: 2 }, { prefab: 'plant_shrub_c' }], count: 26, seed: 3, area: { shape: 'path', points: [[-14, 27.5], [-9, 27.5]], width: 4 }, scale: [0.35, 0.55], min_distance: 0.7, collide: false },
  { items: [{ prefab: 'bush_a', weight: 2 }, { prefab: 'bush_flower', weight: 2 }], count: 16, seed: 5, area: { shape: 'path', points: [[13.6, 5], [13.6, 14]], width: 3.4 }, scale: [0.35, 0.55], min_distance: 0.7, collide: false },
  { items: [{ prefab: 'bush_a' }, { prefab: 'bush_b' }], count: 60, seed: 7, area: { shape: 'path', points: [[-50, -80.5], [50, -80.5], [50.4, -52]], width: 2 }, scale: [0.4, 0.8], min_distance: 1.2, cluster: 0.4, exclude: clear },
  { items: [{ prefab: 'bush_a' }, { prefab: 'bush_flower' }], count: 44, seed: 9, area: { shape: 'path', points: [[-53, -26], [-53, 48]], width: 2 }, scale: [0.35, 0.7], min_distance: 1, cluster: 0.5 },
  { items: [{ prefab: 'bush_a' }, { prefab: 'bush_flower' }], count: 46, seed: 11, area: { shape: 'path', points: [[-44, 55.8], [-24, 55.8], [-14, 55.8], [32, 55.8]], width: 1.6 }, scale: [0.35, 0.7], min_distance: 1, cluster: 0.4 },
  { items: [{ prefab: 'plant_weed', weight: 3 }, { prefab: 'plant_shrub_b' }], count: 70, seed: 13, area: { shape: 'path', points: [[-46, -31], [50, -31]], width: 1.2 }, scale: [0.5, 1], min_distance: 0.8, cluster: 0.6, collide: false },
  // Courtyards behind the first row
  { items: [{ prefab: 'tree_linden', weight: 3 }, { prefab: 'tree_birch', weight: 1 }], count: 34, seed: 15, area: { shape: 'rect', x: -100, z: 0, hx: 22, hz: 110 }, scale: [0.7, 1], min_distance: 8, exclude: [{ x: -80, z: -17, r: 17 }, { x: -112, z: 12, r: 16 }, { x: -106, z: -82, r: 16 }, { x: -92, z: 46, r: 14 }, { x: -88, z: 78, r: 15 }] },
  { items: [{ prefab: 'tree_linden', weight: 3 }, { prefab: 'tree_birch', weight: 1 }], count: 26, seed: 17, area: { shape: 'rect', x: 112, z: 0, hx: 10, hz: 110 }, scale: [0.7, 1], min_distance: 8, exclude: [{ x: 118, z: -78, r: 16 }, { x: 116, z: 22, r: 16 }, { x: 98, z: 77, r: 16 }] },
  { items: [{ prefab: 'tree_linden', weight: 3 }, { prefab: 'tree_birch', weight: 1 }], count: 26, seed: 19, area: { shape: 'rect', x: 0, z: -110, hx: 100, hz: 9 }, scale: [0.7, 1], min_distance: 8, exclude: [{ x: -44, z: -118, r: 16 }, { x: 26, z: -120, r: 16 }] },
  { items: [{ prefab: 'tree_linden', weight: 3 }, { prefab: 'tree_birch', weight: 1 }], count: 26, seed: 21, area: { shape: 'rect', x: 22, z: 102, hx: 90, hz: 12 }, scale: [0.7, 1], min_distance: 8, exclude: [{ x: -18, z: 106, r: 16 }, { x: 60, z: 108, r: 16 }] },
];

// ───────── courses

const gate = (id: string, x: number, z: number, yaw: number, number: number, color: string, y = 0): ObjectDef => fix(id, 'gate_champ', x, z, yaw, { color, accent: '#101418', sponsor: 'kestrix', design: 'chevron', number, width: 3.05, height: 2.2 }, y);
const gates: ObjectDef[] = [
  put('start', 'finish_arch', 6, 43.5, W, { width: 6, height: 3.5, color: '#14181d', accent: '#e8553a', sponsor: 'airmode', text: 'START / FINISH' }),
  put('table', 'gear_table', 30.4, 50.6, 178, { width: 1.8, seed: 3 }), put('pad_race', 'pad_launch', 27, 43.5, W, { diameter: 1.2, color: CORAL, accent: NAVY }), fix('pad_line', 'pad_launch', 41.5, -9.8, W, { diameter: 1.2, color: TEAL, accent: NAVY }),
  gate('g2', SNAKE.x, 27.4, N, 2, '#e8553a', SLAB), gate('g5', -21, -47.3, E, 5, '#1b8f8f'), gate('g12', 43, 43.6, W, 12, '#e8553a'),
];
const circuit: GateDef[] = [
  { object: 'start' }, { object: 'g2' }, { object: 'hump' }, { object: 'via1', opening: 0 }, { object: 'g5' }, { object: 'via1', opening: 4, rot: [0, 180, 0] }, { object: 'pipe' }, { object: 'via1', opening: 7 }, { object: 'via2', opening: 1, rot: [0, 180, 0] },
  { pos: [DX, 2.8, DZ - DH], rot: [0, 180, 0], size: [5.4, 4.8] }, { pos: [DX, 2.8, DZ + DH], rot: [0, 180, 0], size: [5.4, 4.8] }, { object: 'g12' },
];
/** Wide out of the first arch and into the next one, along the fence of the court. */
const lap: Vec3[] = [[-37.7, 3.3, -44.4], [-32.4, 3.5, -48.8], [-4, 3, -47.9], [3.6, 3.1, -44.6]];
/** Between the parapet and the wire, on the track the tram does not use. */
const TRACK = RAIL.z + 2.1, OVER = RAIL.deck + 2.9;
const session: GateDef[] = [
  { object: 'pipe', opening: 1 },
  { pos: [-13, OVER, TRACK], rot: [0, 90, 0], size: [3.6, 3.6], kind: 'checkpoint' }, { pos: [-32, OVER, TRACK], rot: [0, 90, 0], size: [3.6, 3.6], kind: 'checkpoint' },
  { pos: [-31, 7.5, -14], rot: [0, -153, 0], size: [9, 6], kind: 'checkpoint' },
  { pos: [POOL.x, -0.35, POOL.z], rot: [0, -90, 0], size: [8, 3.4], kind: 'checkpoint' },
  { pos: [30, 2.9, 14], rot: [0, 180, 0], size: [6.4, 4.6] }, { object: 'start' },
];
/** Over the sails to the viaduct, off its edge and over the rail of the hump bridge, out of the pool around the tree. */
const carve: Vec3[] = [[8, 4.2, -10.6], [1, 8.4, -18], [-5, 12.6, -29], [-40.5, 11.4, -28], [-27.5, 4.6, -4], [6, 2, 2.4], [18.5, 4, -1.4]];

const spot = (en: string, tr: string, pos: Vec3, yaw: number, pitch = -8) => ({ name: L(en, tr), pos, yaw, pitch });

const map: MapDef = {
  version: 1, id: 'skate-plaza', name: L('Skate Plaza', 'Kaykay Meydanı'), author: 'AIRMODE',
  blurb: L('A concrete park under the arches of the old tramway. Carve the snake run, drop into the pool, shoot the full pipe and race the yellow tram along the viaduct.', 'Eski tramvay kemerlerinin altında beton bir park. Yılan kanalında kıvrıl, havuza dal, tam borunun içinden fırla, viyadükte sarı tramvayla yarış.'),
  category: 'freestyle', scale: 'normal', difficulty: 2, tags: ['freestyle', 'city', 'skatepark', 'surf', 'gaps', 'race'],
  env: {
    sky: 'summer_field', sky_rotation: -14, exposure: 0.15, fog: { density: 0.0011, height_falloff: 0.012, max_opacity: 0.8 }, grade: { saturation: 1.14, contrast: 1.1, temperature: 0.04 },
    wetness: 0, wind: { x: 1.1, z: -0.6, turbulence: 0.08, gust: 0.18 }, temperature_c: 26, ambience: ['city', 'crowd'],
  },
  terrain: {
    size: SIZE, resolution: RES, horizon: 'city', grass: { density: 0.8, height: 0.12, dry: 0.12 },
    ops: [{ op: 'flat', height: 0 }],
    layers: [
      { texture: 'leafy_grass', grass: 1, cover: 'lawn', tint: '#a4cfa0' },
      { texture: 'wood_chip_path', mask: 'paint2', noise: 0.6, material: 'dirt', tint: '#c4dcff', grass: 0.2, cover: 'lawn' },
      { texture: 'concrete_pavers', mask: 'paint0', noise: 0.12, material: 'concrete', albedo: '#8b857a' },
      { texture: 'asphalt_02', mask: 'paint1', noise: 0.25, material: 'asphalt' },
    ],
    paint: paint(), sculpt: sculpt(),
  },
  objects: [...park, ...rails, ...depot, ...north, ...streets, ...city, ...planes, ...gates],
  scatter,
  spawns: [
    // On the deck of the vert ramp, the whole park below
    { pos: [23.2, VERT + 0.04, 8.4], yaw: 73 },
    { pos: [27, 0.05, 43.5], yaw: 90, snap: true },
    { pos: [41.5, SLAB + 0.02, -9.8], yaw: 90 },
    { pos: [-14, SLAB + 0.02, -14.4], yaw: 200 },
    { pos: [26, RAIL.deck + 0.06, TRACK], yaw: 90 },
  ],
  courses: [
    { id: 'gp', name: L('Plaza Grand Prix', 'Meydan Grand Prix'), kind: 'race', laps: 3, gates: circuit, line: lap, medals: { bronze: 140, silver: 105, gold: 87, author: 78 }, drone: 'race-5' },
    { id: 'session', name: L('Evening session', 'Akşam seansı'), kind: 'freestyle_line', laps: 1, gates: session, line: carve, medals: { bronze: 45, silver: 34, gold: 28, author: 25 }, drone: 'vanta-5-freestyle' },
  ],
  spots: [
    spot('The pool', 'Havuz', [9, 3.6, 10], 65, -22), spot('Snake run', 'Yılan kanalı', [SNAKE.x, 2, 31], 0, -14), spot('Full pipe', 'Tam boru', [11, 2.8, -10], -90, 0), spot('Vert ramp', 'Dik rampa', [30, 5.5, 27], 0, -12),
    spot('Tram deck', 'Tramvay hattı', [30, RAIL.deck + 3, TRACK], 90, -2), spot('Old depot', 'Eski tramvay deposu', [DX, 3, DZ + DH + 9], 0, 0), spot('Court under the planes', 'Çınar altı saha', [-22, 5, -46], 0, -14), spot('Paper plane', 'Kâğıt uçak', [-44, 13, -17], 90, -3),
  ],
  bounds: { radius: 112, ceiling: 70 },
  probe: { min: [-50, -3.4, -42.5], max: [77, 11.5, 40], cell: 2.8 },
  drone: 'vanta-5-freestyle',
  thumb: { pos: [8.4, 4.9, 12], yaw: 59, pitch: -4, fov: 72 },
};
export default map;
