// High-rise Site: the concrete skeleton of a 14-storey tower at the end of a working day. The crane, the pit of the next phase and the yard stand around it,
// the city around those. Drawings of the tower in highrise-site/plan.ts, ground in highrise-site/ground.ts, pieces that only this site needs in prefabs.ts.
import { L } from '../core/i18n';
import type { GateDef, MapDef, ObjectDef, PrefabParams, Vec3 } from '../core/types';
import { ground, paint, PIT, SIZE, RES, sculpt } from './highrise-site/ground';
import { GX, GZ, has, HATCH_FLOORS, isAtrium, isCore, LEVEL, NX, NZ, roof, TOP } from './highrise-site/plan';
import './highrise-site/prefabs';

/** Compass heading instead of yaw, 0 = north = -Z. */
const put = (id: string, prefab: string, x: number, z: number, heading = 0, params?: PrefabParams, y = 0, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos: [x, y, z], rot: [0, -heading, 0], snap: true, ...(params ? { params } : {}), ...more });
const row = (n: number, f: (i: number) => ObjectDef): ObjectDef[] => Array.from({ length: n }, (_, i) => f(i));
function rng(seed: number): () => number {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const YELLOW = '#e0a21b', RED = '#b43a28', BLUE = '#1c5c86', ORANGE = '#f26a1b', INK = '#14181d', WHITE = '#f2f1ec';

// ───────── the tower: one object per storey, everything on it is placed through `on`

/** Middle of the tower, its slabs lie a hand above the yard. */
const TX = 10, TZ = -12, UP = 0.15;
const BX = (i: number): number => TX + (GX(i) + GX(i + 1)) / 2, BZ = (j: number): number => TZ + (GZ(j) + GZ(j + 1)) / 2;
const Y = (f: number): number => LEVEL(f) + UP;
const W = -9.85, E = 29.85, N = -28.1, S = 4.1;
/** Object at a height of its own instead of on the ground. */
const at = (id: string, prefab: string, x: number, y: number, z: number, heading = 0, params?: PrefabParams): ObjectDef => put(id, prefab, x, z, heading, params, y, { snap: false });

/** Heading of something that hangs outside a facade. */
const OUT = { s: 0, w: 90, n: 180, e: 270 };
const tower: ObjectDef[] = [
  ...row(TOP + 1, (f) => at(`storey${f}`, 'tower_storey', TX, Y(f), TZ, 0, { level: f, lamps: f === 0 || (f % 2 === 0 && f < 9), seed: 11 + f * 6 })),
  at('core', 'core_formwork', BX(2), Y(TOP) + 2.9, BZ(1), 180, { size: 7.8, seed: 3 }),
  at('boom', 'placing_boom', BX(0) - 0.6, Y(TOP), BZ(3) - 0.5, 0, { height: 6 }),
  // Screens around the three youngest storeys of the first pour
  at('screen_w', 'climbing_screen', W - 0.28, Y(11) - 0.5, TZ, OUT.w, { panels: 12, rows: 3, hatch: 8, hatch_row: 1, logo: 3, color: BLUE, seed: 5 }),
  at('screen_s', 'climbing_screen', BX(0) + 3.4, Y(11) - 0.5, S + 0.28, OUT.s, { panels: 6, rows: 3, logo: 1, color: BLUE, seed: 8 }),
  at('screen_n', 'climbing_screen', BX(1) - 0.4, Y(11) - 0.5, N - 0.28, OUT.n, { panels: 9, rows: 3, hatch: 4, hatch_row: 2, logo: 6, color: BLUE, seed: 9 }),
  put('scaffold_s', 'scaffolding', 21.9, S + 0.95, 0, { bays: 6, levels: 15, net: 0.42, planks: 0.9, seed: 4 }),
  put('scaffold_w', 'scaffolding', W - 0.95, -23.4, 90, { bays: 3, levels: 9, net: 0.35, seed: 7 }),
  put('hoist', 'site_hoist', BX(3) - 2.1, N - 1, OUT.e, { levels: 13, cage: 7, gap: 1 }),
  at('platform0', 'loading_platform', BX(1), Y(7), S, OUT.s, { color: '#d4571e' }),
  at('platform1', 'loading_platform', BX(1), Y(9), N, OUT.n, { color: '#d4571e' }),
  at('platform2', 'loading_platform', E, Y(5), BZ(3), OUT.e, { color: '#d4571e' }),
  at('fan_s', 'catch_fan', BX(1), Y(3) - 0.05, S, OUT.s, { bays: 6 }),
  at('fan_n', 'catch_fan', BX(0) + 3.75, Y(4) - 0.05, N, OUT.n, { bays: 4 }),
  at('fan_e', 'catch_fan', E, Y(8) - 0.05, BZ(0) + 1, OUT.e, { bays: 2 }),
];

/** Material lies in the bays that no line crosses. */
const KEEP: Record<number, [i: number, j: number][]> = {
  0: [[1, 0], [1, 1], [1, 2], [1, 3], [2, 3]], 1: [[2, 3]], 2: [[3, 0]], 3: [[0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [3, 0]], 4: [[3, 0]], 5: [[1, 0], [1, 1], [1, 2], [1, 3], [3, 0], [4, 3]],
  6: [[0, 2], [0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [3, 0]], 7: [[1, 3]], 9: [[4, 0], [4, 1]], 10: [[3, 0]], 12: [[4, 2], [4, 3]], 13: [[3, 0], [3, 1], [3, 2], [3, 3], [2, 3]], 14: [0, 1, 2].flatMap((i) => [0, 1, 2, 3].map((j): [number, number] => [i, j])),
};
const STUFF: [prefab: string, params: PrefabParams, spread: number][] = [
  ['pallet_stack', { type: 'bricks', count: 2 }, 1.6], ['pallet_stack', { type: 'bricks', count: 1, layers: 6 }, 2], ['formwork_stack', { type: 'girders', count: 3 }, 1.2], ['formwork_stack', { type: 'props', count: 4 }, 1.5],
  ['formwork_stack', { type: 'panels', count: 3 }, 1.4], ['cable_drum', { radius: 0.6, count: 1 }, 2], ['site_drums', { count: 4, radius: 1 }, 1.6], ['pallet_stack', { type: 'empty', layers: 6, count: 1 }, 2],
];
const inside: ObjectDef[] = (() => {
  const out: ObjectDef[] = [], r = rng(42);
  for (let f = 0; f <= TOP; f++) for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    if (!has(f, i, j) || isCore(i, j) || isAtrium(i, j) || KEEP[f]?.some(([a, b]) => a === i && b === j)) continue;
    if (i === 3 && j === 0 && f >= HATCH_FLOORS[0] && f <= HATCH_FLOORS[1]) continue;
    const young = roof(i, j) - f, q = r();
    if (young === 1 || q > (f < 5 ? 0.62 : young === 0 ? 0.75 : 0.3)) continue;
    const list = young === 0 ? STUFF.slice(2, 6) : f < 5 ? STUFF : STUFF.slice(1, 7), [prefab, params, s] = list[Math.floor(r() * list.length)]!;
    out.push(at(`in${f}_${i}${j}`, prefab, BX(i) + (r() - 0.5) * 2 * s, Y(f), BZ(j) + (r() - 0.5) * 2 * s, Math.round(r() * 3) * 90 + (r() - 0.5) * 16, { ...params, seed: 1 + Math.floor(r() * 90) }));
  }
  return out;
})();

// ───────── cranes, pit of the second phase

const CRANE = [-17, -8] as const, D = PIT.depth;
const px = (PIT.x0 + PIT.x1) / 2, pz = (PIT.z0 + PIT.z1) / 2;
/** Middle of the lane that stays free from the edge of the pit to the ramp. */
const LANE = -32.6;
const cranes: ObjectDef[] = [
  put('crane', 'tower_crane', CRANE[0], CRANE[1], 0, { height: 72, jib: 55, angle: -97, trolley: 0.74, hook: 13, load: 'beams', color: YELLOW, seed: 2 }),
  ...[5, 10].map((f) => at(`tie${f}`, 'crane_tie', CRANE[0], Y(f) - 0.15, CRANE[1], 0, { length: W - CRANE[0] })),
  put('crane2', 'tower_crane', -50.2, -27.5, 0, { height: 43, jib: 32, angle: -152, trolley: 0.55, hook: 12, load: 'bucket', color: RED, seed: 6 }),
];
const pit: ObjectDef[] = [
  at('wall_w', 'bored_wall', PIT.x0 + 0.65, 0, pz, 270, { length: 46.5, depth: D, rows: 2, seed: 2 }),
  at('wall_e', 'bored_wall', PIT.x1 - 0.65, 0, pz, 90, { length: 46.5, depth: D, rows: 2, seed: 3 }),
  at('wall_n', 'bored_wall', px, 0, PIT.z0 + 0.65, 0, { length: 30, depth: D, rows: 2, seed: 4 }),
  at('wall_s', 'bored_wall', -47.6, 0, PIT.z1 - 0.65, 180, { length: 17, depth: D, rows: 2, seed: 5 }),
  ...[-23, -8].map((z, i) => at(`strut${i}`, 'pipe_strut', px, -1.73, z, 0, { length: 28.7, radius: 0.36, color: '#c7962a' })),
  at('raft', 'raft_foundation', -48.2, -D, -6.5, 90, { width: 25, depth: 12.4, height: 0.8, poured: 0.55, seed: 3 }),
  put('digger', 'excavator', -39.8, -29.6, 285, { swing: 25, boom: 38, stick: 88, seed: 3 }),
  put('spoil', 'material_pile', -44.5, -32, 20, { type: 'gravel', radius: 3, height: 1.7, seed: 4 }),
  put('pump', 'concrete_pump', -48.6, 17.6, 0, { swing: 90, pose: 'down', color: RED }),
  put('mixer0', 'mixer_truck', -48.6, 29.4, 180, { drum: '#b7432c', turning: true, seed: 2 }),
  put('pit_light0', 'site_flood', -27.4, -33.8, 225, { height: 6, power: 2.4 }),
  put('pit_light1', 'site_flood', -54, 7.6, 45, { height: 6, power: 2.2 }),
  put('pit_cages', 'formwork_stack', -28.4, -16, 90, { type: 'cages', count: 3, seed: 5 }),
  put('pit_rebar', 'formwork_stack', -28.2, -2, 92, { type: 'rebar', count: 3, seed: 7 }),
  put('pit_pipes', 'pipe_stack', -37, -14, 90, { type: 'plastic', radius: 0.12, length: 6, cols: 5, layers: 3, seed: 3 }),
  put('pit_drums', 'site_drums', -29, 5, 0, { count: 6, radius: 1.3, seed: 3 }),
  // Mesh rails on the cap beams, open where the lane drops in
  ...([[PIT.x0 + 0.1, pz, 46, 90], [PIT.x1 - 0.1, -6, 32, 90], [-47.5, PIT.z0 + 0.1, 17, 0], [-47.6, PIT.z1 - 0.1, 17, 0]] as const).map(([x, z, l, h], i) => at(`rail${i}`, 'site_guard', x, 0.27, z, h, { length: l })),
];

// ───────── yard

const yard: ObjectDef[] = [
  put('arch', 'finish_arch', 3, 30, 0, { width: 10, height: 4.4, color: INK, accent: ORANGE, sponsor: 'airmode' }),
  put('grid', 'start_podium', 3, 41.5, 0, { count: 6, tilt: 30 }),
  // Container bridge over the haul road to the cabins
  put('slot_n', 'container', 21, 43.5, 90, { length: '6', color: 'blue', wear: 0.4, seed: 4 }),
  put('slot_s', 'container', 21, 51.8, 90, { length: '6', color: 'grey', wear: 0.35, seed: 9 }),
  put('slot_top', 'container', 21, 47.6, 2, { length: '12', color: 'ochre', wear: 0.45, seed: 5 }, 2.6),
  put('cabins', 'site_cabin', 56, 42, 0, { levels: 3, count: 4, color: '#d8dad4', seed: 4 }),
  put('cabins2', 'site_cabin', 47, 58.2, 90, { levels: 2, count: 3, color: '#c9d2d6', seed: 8 }),
  put('toilets', 'site_toilet', 57.6, 29, 90, { count: 4 }),
  put('pipes0', 'pipe_stack', -36, 53.5, 4, { type: 'concrete', radius: 1.05, length: 3, cols: 4, layers: 2, seed: 3 }),
  put('pipes1', 'pipe_stack', -26.5, 55.5, -14, { type: 'concrete', radius: 0.9, length: 2.5, cols: 3, layers: 2, seed: 8 }),
  put('drums', 'cable_drum', -18.6, 53.4, 25, { radius: 1.1, count: 3, seed: 4 }),
  put('beams', 'ibeam_stack', -17.5, 59, 92, { length: 9, cols: 4, layers: 2, seed: 2 }),
  put('store0', 'container', -31.5, 59.6, 90, { length: '12', color: 'green', wear: 0.4, seed: 14 }),
  put('store1', 'container', -44.5, 60.2, 88, { length: '6', color: 'orange', wear: 0.5, doors: 'open', seed: 15 }),
  put('mixer1', 'mixer_truck', 9.5, 57.5, 0, { drum: '#d9d6cc', turning: true, seed: 5 }),
  put('bricks0', 'pallet_stack', 13, 12, 4, { type: 'bricks', count: 6, seed: 2 }), put('bricks1', 'pallet_stack', 13.4, 14, -3, { type: 'bricks', count: 5, seed: 7 }),
  put('bags0', 'pallet_stack', 22, 10.6, 3, { type: 'bags', count: 3, seed: 3 }),
  put('panels0', 'formwork_stack', 29, 12.5, 8, { type: 'panels', count: 6, seed: 2 }), put('panels1', 'formwork_stack', 33, 13, -4, { type: 'panels', count: 4, seed: 3 }),
  put('girders0', 'formwork_stack', 24.4, 15, 2, { type: 'girders', count: 5, seed: 4 }), put('girders1', 'formwork_stack', 28.4, 16.2, -5, { type: 'girders', count: 4, seed: 6 }),
  put('rebar0', 'formwork_stack', 53, 2, 91, { type: 'rebar', count: 4, seed: 8 }), put('rebar1', 'formwork_stack', 56, 3, 88, { type: 'rebar', count: 3, seed: 9 }),
  put('cages0', 'formwork_stack', 52.6, -11, 86, { type: 'cages', count: 3, seed: 3 }), put('cages1', 'formwork_stack', 56.2, -11.6, 93, { type: 'cages', count: 2, seed: 4 }),
  put('props0', 'formwork_stack', 38.4, 5, 82, { type: 'props', count: 5, seed: 5 }), put('props1', 'formwork_stack', 38.8, 1, 95, { type: 'props', count: 3, seed: 6 }),
  put('loader', 'wheel_loader', 49.6, -26, 150, { lift: -14, load: true, seed: 3 }),
  put('gravel', 'material_pile', 53, -33, 10, { type: 'gravel', radius: 4.6, height: 2.7, seed: 2 }), put('sand', 'material_pile', 41.5, -44, 80, { type: 'gravel', radius: 3.8, height: 2.1, seed: 5 }),
  put('silo', 'silo', 27.5, -45.4, 0, { count: 2, type: 'steel', radius: 2, height: 11, color: '#c9ccc6', seed: 3 }),
  put('mixer_s', 'concrete_mixer', 32.6, -43.4, 200, { seed: 4 }), put('bags1', 'pallet_stack', 21, -45.5, 90, { type: 'bags', count: 2, seed: 5 }),
  put('skip0', 'skip', 34.4, -27.5, 92, { color: '#c08a1f', seed: 3 }), put('skip1', 'skip', 35, 24.5, 78, { color: '#3b6a86', seed: 6 }),
  put('truck0', 'truck', 46.2, -13, 176, { kind: 'flatbed', paint: 'white', seed: 4 }),
  put('store2', 'container', 11, -47.8, 91, { length: '6', color: 'red', wear: 0.5, seed: 21 }), put('store3', 'container', 17.6, -47.7, 90, { length: '6', color: 'dark', wear: 0.4, seed: 22 }),
  put('ply0', 'pallet_stack', 5.6, -46.4, 3, { type: 'empty', count: 4, seed: 6 }),
  put('light0', 'light_tower', -20, 21, 285, { height: 8, brightness: 1.4 }), put('light1', 'light_tower', 41, 21, 300, { height: 8, brightness: 1.2 }), put('light2', 'light_tower', -8, -47, 160, { height: 8, brightness: 1.3 }),
  put('genset', 'race_generator', -7.6, 36.5, 40), put('van_a', 'van', 40, 57.6, 95, { paint: 'white', seed: 3 }), put('car_a', 'car', 33.2, 57.4, 88, { body: 'suv', paint: 'graphite', seed: 4 }), put('car_b', 'car', 28, 57.7, 92, { body: 'hatch', paint: 'red', seed: 6 }),
  put('flags0', 'flag_feather', -3.6, 30, 0, { height: 4.6, color: ORANGE, accent: INK, sponsor: 'airmode' }), put('flags1', 'flag_feather', 9.6, 30, 0, { height: 4.6, color: ORANGE, accent: INK, sponsor: 'airmode', side: 'right' }),
  put('digger2', 'excavator', 31.5, 32.5, 215, { size: 0.7, swing: -35, boom: 30, stick: 100, color: '#c9ccc6', seed: 9 }), put('earth2', 'material_pile', 27, 37.2, 35, { type: 'gravel', radius: 2.6, height: 1.3, seed: 8 }),
  put('kerbs', 'pallet_stack', 14.6, 21, 88, { type: 'bricks', count: 6, seed: 12 }), put('kerbs2', 'pallet_stack', 16.4, 21.4, 92, { type: 'bricks', count: 4, seed: 13 }),
  put('bench_cages', 'formwork_stack', 22.6, 23.4, 14, { type: 'cages', count: 3, seed: 31 }), put('bench_rebar', 'formwork_stack', 24, 27.6, 12, { type: 'rebar', count: 4, seed: 32 }), put('bench_mat', 'rebar_mat', 16.6, 27, 14, { width: 6, depth: 4, seed: 33 }, 0.12),
  put('drums0', 'site_drums', 12.8, 35.4, 0, { count: 8, radius: 1.3, seed: 34 }), put('drums1', 'site_drums', 38, 28.6, 0, { count: 5, radius: 0.9, fallen: 0, seed: 35 }), put('bags2', 'pallet_stack', 40.8, 9.6, 20, { type: 'bricks', count: 3, seed: 36 }),
  put('steel', 'ibeam_stack', 38.6, -8, 92, { length: 8, cols: 4, layers: 3, seed: 7 }), put('rubble', 'rubble_pile', 36, -20.5, 0, { radius: 2.4, height: 0.9, seed: 5 }), put('drum_e', 'cable_drum', 37.6, 13.4, 60, { radius: 0.9, count: 2, seed: 9 }),
  put('jersey0', 'jersey_barrier', -22.6, 14, 92, { count: 5, type: 'striped', seed: 3 }), put('jersey1', 'jersey_barrier', -22.3, 26, 88, { count: 4, type: 'striped', seed: 4 }),
];

/** What lies on the open decks. */
const decks: ObjectDef[] = [
  at('deck_mat0', 'rebar_mat', BX(0), Y(TOP), BZ(1), 0, { width: 7, depth: 7, seed: 2 }), at('deck_mat1', 'rebar_mat', BX(0) + 0.2, Y(TOP), BZ(0), 0, { width: 6.8, depth: 6.4, seed: 3 }),
  at('deck_rebar', 'formwork_stack', BX(1) + 1.5, Y(TOP), BZ(3) + 0.6, 2, { type: 'rebar', count: 3, seed: 11 }), at('deck_panels', 'formwork_stack', BX(1) - 1, Y(TOP), BZ(1) - 1.2, 88, { type: 'panels', count: 4, seed: 12 }),
  at('deck_girders', 'formwork_stack', BX(1) + 2.2, Y(TOP), BZ(0) + 1, 4, { type: 'girders', count: 4, seed: 13 }), at('deck_props', 'formwork_stack', BX(2) + 0.5, Y(TOP), BZ(0) - 1.6, 95, { type: 'props', count: 4, seed: 14 }),
  at('deck_clutter', 'site_drums', BX(1) - 2, Y(TOP), BZ(3) + 1.6, 0, { count: 5, radius: 1.1, seed: 15 }),
  at('deck_light0', 'site_flood', BX(0) - 2.9, Y(TOP), BZ(0) - 2.9, 140, { height: 3.5, power: 0.8 }), at('deck_light1', 'site_flood', BX(3) + 3.2, Y(13), BZ(3) + 3, 320, { height: 3.5, power: 0.8 }),
  at('deck_mat2', 'rebar_mat', BX(3), Y(13), BZ(1) + 0.4, 0, { width: 6.8, depth: 7, seed: 4 }), at('deck_cages', 'formwork_stack', BX(3) - 0.6, Y(13), BZ(3) - 0.4, 90, { type: 'cages', count: 2, seed: 16 }),
  at('deck_bricks', 'pallet_stack', BX(4) + 1, Y(12), BZ(3) - 0.6, 6, { type: 'bags', count: 2, seed: 17 }), at('deck_mat3', 'rebar_mat', BX(4), Y(12), BZ(2), 0, { width: 6.8, depth: 6.8, seed: 5 }),
  at('terrace_panels', 'formwork_stack', BX(4) + 2, Y(9), BZ(0) - 1.6, 5, { type: 'panels', count: 3, seed: 18 }), at('terrace_drum', 'cable_drum', BX(4) - 1.8, Y(9), BZ(0) - 1.8, 30, { radius: 0.7, count: 1, seed: 4 }),
];
/** Low things around the start, so that the first picture has a foreground; the line of the race passes above and behind them. */
const front: ObjectDef[] = [
  put('front_rebar0', 'formwork_stack', -13.2, 53, 82, { type: 'rebar', count: 4, seed: 21 }), put('front_rebar1', 'formwork_stack', -14, 54.8, 86, { type: 'rebar', count: 3, seed: 22 }),
  put('front_drum', 'cable_drum', -16.8, 56.6, 65, { radius: 0.75, count: 1, seed: 5 }), put('front_girders', 'formwork_stack', -1, 52.8, 78, { type: 'girders', count: 3, seed: 23 }),
  put('front_ply', 'pallet_stack', -1.6, 55, 12, { type: 'empty', layers: 4, count: 1, seed: 7 }), put('front_ring', 'pipe_stack', 1.6, 56, 100, { type: 'concrete', radius: 0.55, length: 1.6, cols: 2, layers: 1, seed: 9 }),
  ...([[-10.2, 52], [-4.4, 51.6], [-10.6, 41.8], [1.4, 51.4], [8.6, 51.8], [8.8, 38.6]] as const).map(([x, z], i) => put(`cone${i}`, 'cone', x, z, i * 50, { height: 0.7 })),
];

// ───────── gates of the race that are no part of the building

const champ = (id: string, n: number, x: number, z: number, heading: number, raise = 0.25, size: [number, number] = [3.2, 2.4]): ObjectDef =>
  put(id, 'gate_champ', x, z, heading, { width: size[0], height: size[1], raise, number: n, color: n % 2 ? ORANGE : YELLOW, accent: INK, sponsor: n % 2 ? 'airmode' : 'kestrix', design: n % 2 ? 'chevron' : 'checker' });
const led = (id: string, x: number, y: number, z: number, heading: number, size: [number, number], cyan = false): ObjectDef =>
  at(id, 'gate_led_rect', x, y, z, heading, { width: size[0], height: size[1], raise: 0.1, color: cyan ? '#19c8ff' : '#ff8a1c', color2: cyan ? '#0a2bff' : '#ff3c00', pattern: 'chase', brightness: 1.4 });
const props: ObjectDef[] = [
  champ('g_high', 11, -13, -45.6, 90, 12), champ('g_south', 14, -15, 25, 180, 5), champ('g_north', 4, -12, -41, 270), champ('g_ramp', 6, LANE + 0.4, 38.5, 180), champ('g_east', 8, 46, 19, 0, 4),
  // Frames of light in the openings that the courses take, amber for the lap, cyan for the climb
  led('led_hall', BX(1), Y(0), S - 0.9, 0, [5.8, 4.2]), led('led_east', E - 1.3, Y(3), BZ(3), 270, [5.8, 2.7]), led('led_north', BX(1), Y(5), N + 1.3, 180, [5.8, 2.7]),
  led('led_terrace', W + 1.3, Y(6), BZ(3), 90, [5.8, 5.4], true), led('led_out', BX(2), Y(0), S - 0.9, 180, [5.8, 6], true),
  put('g_terrace', 'gate_hoop', BX(4) + 0.9, BZ(1) - 4, 328, { diameter: 3.8, height: 2.8, color: ORANGE, accent: INK }, Y(9), { snap: false }),
];

// ───────── fence, streets, neighbours

const panels = (id: string, x: number, z: number, heading: number, n: number, params: PrefabParams): ObjectDef => put(id, 'hoarding', x, z, heading, { panels: n, ...params });
const HOARD = { type: 'painted', color: '#24556f', graffiti: 0.35, wear: 0.25 };
const fence: ObjectDef[] = [
  panels('fence_s0', -51, 63, 0, 8, { ...HOARD, seed: 2 }), ...row(2, (i) => put(`mesh_s${i}`, 'chainlink_fence', -31 + i * 19.7, 63, 0, { panels: 6, height: 2.4, holes: 0, seed: 13 + i })), panels('fence_s1', 35.5, 63, 0, 21, { ...HOARD, seed: 3 }),
  panels('fence_n0', -30.7, -51, 180, 25, { ...HOARD, type: 'sheet', seed: 4 }), panels('fence_n1', 30.7, -51, 180, 25, { ...HOARD, type: 'sheet', seed: 5 }),
  panels('fence_e0', 61.5, -22.6, 270, 23, { ...HOARD, type: 'sheet', seed: 6 }), panels('fence_e1', 61.5, 34, 270, 23, { ...HOARD, seed: 7 }),
  // Mesh fence to the west, the evening sun comes in over the pit
  ...row(4, (i) => put(`mesh${i}`, 'chainlink_fence', -61.4, -36.6 + i * 28.4, 90, { panels: 9, height: 2.4, holes: 0.05, seed: 3 + i })),
  put('barrier', 'jersey_barrier', -3.4, 65.2, 4, { count: 2, type: 'striped' }), put('barrier2', 'jersey_barrier', 12.4, 65.4, -3, { count: 2, type: 'striped' }),
];

/** Streets around the block, [middle of the carriageway]. */
const ST = { s: 72, n: -60, w: -70, e: 70 }, J = 13.6;
const streets: ObjectDef[] = [
  ...[[ST.w, ST.s], [ST.e, ST.s], [ST.w, ST.n], [ST.e, ST.n]].map(([x, z], i) => put(`junction${i}`, 'road_junction', x, z, i * 90, { crossings: true, surface: 'smooth' })),
  ...[ST.s, ST.n].flatMap((z, s) => [
    ...row(2, (i) => put(`street_x${s}${i}`, 'road', ST.w + J + i * 56.4, z, 90, { length: 56.4, surface: 'smooth', seed: 3 + i + s * 4 })),
    ...row(2, (i) => put(`street_o${s}${i}`, 'road', i ? ST.e + J : ST.w - J, z, i ? 90 : 270, { length: 60, surface: 'smooth', seed: 11 + i + s * 4 })),
    ...row(2, (i) => put(`street_q${s}${i}`, 'road', (i ? 1 : -1) * (ST.e + J + 60), z, i ? 90 : 270, { length: 30, surface: 'smooth', seed: 41 + i + s * 4 })),
  ]),
  ...[ST.w, ST.e].flatMap((x, s) => [
    ...row(2, (i) => put(`street_z${s}${i}`, 'road', x, ST.n + J + (i + 1) * 52.4, 0, { length: 52.4, surface: 'smooth', seed: 21 + i + s * 4 })),
    put(`street_a${s}`, 'road', x, ST.n - J, 0, { length: 60, surface: 'smooth', seed: 31 + s }), put(`street_b${s}`, 'road', x, ST.s + J, 180, { length: 60, surface: 'smooth', seed: 35 + s }),
  ]),
  ...row(5, (i) => put(`lamp_s${i}`, 'street_lamp', -50 + i * 25, 78.6, 180, { height: 8, on: true })), ...row(5, (i) => put(`lamp_n${i}`, 'street_lamp', -50 + i * 25, -53.6, 180, { height: 8, on: true })),
  ...row(4, (i) => put(`lamp_e${i}`, 'street_lamp', 76.6, -38 + i * 28, 90, { height: 8, on: true })), ...row(4, (i) => put(`lamp_w${i}`, 'street_lamp', -76.6, -38 + i * 28, 270, { height: 8, on: true })),
  put('signal0', 'traffic_light', -56.2, 66.2, 270), put('signal1', 'traffic_light', 56.2, 77.8, 90), put('signal2', 'traffic_light', 63.6, -46.4, 180), put('signal3', 'traffic_light', -76.4, 58.4, 0),
  put('bus0', 'bus', 34.5, 74, 270, { paint: 'red', seed: 3 }),
];
const PAINTS = ['white', 'silver', 'graphite', 'black', 'blue', 'red', 'silver', 'white'] as const, BODIES = ['hatch', 'sedan', 'suv', 'hatch', 'coupe'] as const;
const traffic: ObjectDef[] = [
  ...([[-48, 70.1, 90], [-41.5, 70.1, 90], [48.5, 74, 270], [20, 70.2, 90], [71.9, 36, 180], [68.2, -20, 0], [-71.9, -18, 180], [-100, 70.1, 90]] as const)
    .map(([x, z, h], i) => (i % 6 === 4 ? put(`t${i}`, 'van', x, z, h, { paint: PAINTS[i % 8]!, lights: true, seed: i + 2 }) : put(`t${i}`, 'car', x, z, h, { body: BODIES[i % 5]!, paint: PAINTS[(i * 3) % 8]!, lights: true, seed: i + 3 }))),
];

/** Neighbours. Low and green towards the sun in the south-west, so that it reaches the yard; tall in the north and east, where it shines on them. */
const house = (id: string, prefab: string, x: number, z: number, side: 'n' | 'e' | 's' | 'w', params: PrefabParams): ObjectDef => put(id, prefab, x, z, { n: 180, e: 270, s: 0, w: 90 }[side], params);
const flats = (id: string, x: number, z: number, side: 'n' | 'e' | 's' | 'w', floors: number, bays: number, style: 'brick' | 'panel', color: string, seed: number, balconies = true): ObjectDef => house(id, 'apartment_block', x, z, side, { floors, bays, style, color, lit: 0.08, scans: false, balconies, seed });
const office = (id: string, x: number, z: number, side: 'n' | 'e' | 's' | 'w', floors: number, bays: number, color: string, seed: number): ObjectDef => house(id, 'office_block', x, z, side, { floors, bays, style: 'ribbon', color, lit: 0.11, scans: false, seed });
/** Paints on the few walls that the whole neighbourhood shares. */
const CREAM = '#f0dfc0', SAND = '#dcc09a', PALE = '#e6e4dc', SAGE = '#c3ccb8', ROSE = '#dcb8a4', PLAIN = '#ffffff', UMBER = '#c8e2f0', RUST = '#e8f2f6';
const city: ObjectDef[] = [
  // Across the northern street
  flats('n0', -44, -77, 's', 6, 8, 'brick', PLAIN, 3), flats('n1', -9, -80, 's', 8, 9, 'brick', UMBER, 4), flats('n2', 21, -77, 's', 8, 6, 'panel', CREAM, 5), office('n3', 47, -80, 's', 9, 7, '#f4ece2', 6),
  flats('n4', -101, -78, 's', 5, 9, 'panel', SAND, 7, false), flats('n5', 101, -78, 's', 9, 8, 'panel', PALE, 8, false),
  // East
  office('e0', 90, -30, 'w', 8, 9, '#f4ece2', 9), flats('e1', 86, 2, 'w', 7, 7, 'brick', RUST, 10), flats('e2', 87, 33, 'w', 6, 9, 'brick', UMBER, 11, false), flats('e3', 86, 59, 'w', 4, 5, 'panel', CREAM, 3, false),
  flats('e4', 118, -26, 'w', 12, 8, 'panel', SAGE, 12, false), house('e5', 'glass_tower', 128, 20, 'w', { floors: 20, shape: 'box', glass: 'green', width: 26, lit: 0.12, seed: 5 }),
  // South: flats in the east, a park in the west
  flats('s0', 36, 90, 'n', 5, 9, 'panel', SAND, 13), flats('s1', 101, 90, 'n', 6, 8, 'brick', PLAIN, 14, false), flats('s2', 34, 124, 'n', 8, 8, 'panel', PALE, 15, false), flats('s3', 9, 88, 'n', 3, 5, 'brick', UMBER, 5),
  ...row(4, (i) => put(`parked${i}`, 'car', i % 2 ? -105.4 : -98.6, 17 + ((i * 7) % 20) * 2.5, i % 2 ? 270 : 90, { body: BODIES[i % 5]!, paint: PAINTS[(i * 5) % 8]!, seed: i + 30 })),
  // West, low enough to let the sun over
  flats('w0', -86, -41, 'e', 4, 6, 'brick', RUST, 6), flats('w1', -86, -18, 'e', 3, 6, 'panel', CREAM, 9, false), flats('w2', -86, 4, 'e', 4, 5, 'brick', UMBER, 12), flats('w8', -122, -30, 'e', 6, 9, 'panel', ROSE, 16, false),
  // Second row
  flats('b0', -36, -114, 's', 7, 9, 'panel', PALE, 21, false), flats('b2', 64, -116, 's', 8, 9, 'panel', SAND, 23, false),
  flats('b4', -124, 2, 'e', 5, 7, 'panel', CREAM, 25, false), office('b5', 122, 60, 'w', 5, 8, '#f4ece2', 26),
  // Skyline in the haze
  ...([[-78, -152, 22, 'stepped', 'blue'], [38, -166, 27, 'stepped', 'green'], [100, -148, 31, 'box', 'bronze'], [162, -62, 23, 'box', 'clear']] as const)
    .map(([x, z, floors, shape, glass], i) => house(`sky${i}`, 'glass_tower', x, z, 's', { floors, shape, glass, width: 24 + (i % 3) * 3, lit: 0.1, seed: i + 2 })),
  put('ad0', 'billboard', -64, 86, 215, { width: 10, poster: 3, clearance: 5, lit: 0.6 }), put('ad1', 'billboard', 63.6, -66.6, 20, { width: 8, poster: 6, clearance: 5, lit: 0.6 }),
];
const PLOTS: [number, number, number, number][] = [[-112, -92, 64, -66], [64, -92, 120, -66], [76, -56, 82, 66], [98, -44, 106, 50], [76, 78, 130, 104], [-4, 78, 64, 84], [14, 100, 58, 114], [-120, 78, -76, 112], [-114, 18, -88, 62], [-100, -56, -76, 12], [-134, -48, -108, -12], [-61.6, -54, 61.6, -50.6], [-61, 62.8, 61.6, 66.2]];

// ───────── courses

const course1: GateDef[] = [
  { object: 'arch' },
  { object: 'led_hall' },
  { pos: [BX(1), 2.5, N], size: [6.6, 4.4] },
  { object: 'g_north' },
  { pos: [LANE, -3.95, -8], rot: [0, 180, 0], size: [7, 3.4] },
  { object: 'g_ramp' },
  { pos: [21, 1.36, 47.65], rot: [0, -90, 0], size: [5.6, 2.5] },
  { object: 'g_east' },
  { object: 'led_east' },
  { pos: [W, Y(3) + 1.4, BZ(3)], rot: [0, 90, 0], size: [5.6, 2.7] },
  // Around the mast of the crane, over the gate in the north yard and back through the fifth storey
  { object: 'g_high' },
  { object: 'led_north' },
  { pos: [BX(1), Y(5) + 1.4, S], rot: [0, 180, 0], size: [5.6, 2.7] },
  { object: 'g_south' },
];
const course2: GateDef[] = [
  { object: 'arch' },
  { pos: [-12.8, 13, -8], size: [5, 6] },
  { object: 'led_terrace' },
  { pos: [E, Y(6) + 1.6, BZ(3)], rot: [0, -90, 0], size: [6.6, 3.1] },
  { object: 'g_terrace' },
  { pos: [-4, Y(TOP) + 4.4, -18], rot: [0, 180, 0], size: [8, 6] },
  { pos: [BX(2), Y(13) + 0.5, BZ(2) + 0.6], rot: [-90, 0, 0], size: [6, 5.4], kind: 'dive' },
  { object: 'led_out' },
  { pos: [3, 2.2, 30], rot: [0, 180, 0], size: [10, 4.4], kind: 'finish' },
];

/** Hints for the bot and the guide line: the wide way around the mast of the crane, over the terrace and across the deck. */
const line1: Vec3[] = [[-25, 13.5, -4.5], [-27, 14, -24], [-1.5, 20, -39.5], [-28.6, 2.6, -33]];
const line2: Vec3[] = [[-16.5, 18.5, -20.5], [-25.5, 23, -14], [-25, 26, -3], [40, 31, -6], [20, 43, -34], [8, 53, -36], [-5, 57.5, -29], [2, 58.5, -9.5], [10, 34, -8.1], [10.2, 14, -7.6]];

const spot = (en: string, tr: string, pos: Vec3, heading: number, pitch = -8) => ({ name: L(en, tr), pos, yaw: -heading, pitch });

const map: MapDef = {
  version: 1, id: 'highrise-site', name: L('High-rise Site', 'Gökdelen Şantiyesi'), author: 'AIRMODE',
  blurb: L('A bare 14-storey skeleton in the evening sun. Dive the atrium, thread the open floors, skim the pit under its struts and climb around the crane.', 'Akşam güneşinde 14 katlı çıplak bir karkas. Atriyumdan aşağı dal, açık katların içinden geç, çukurda çelik desteklerin altından sıyrıl, vincin etrafında tırman.'),
  category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['construction', 'dive', 'gaps', 'golden hour'],
  env: {
    sky: 'golden_hour', sky_rotation: -88, exposure: 0.35, fog: { density: 0.0012, height_falloff: 0.012 }, grade: { saturation: 1.05, contrast: 1.06 },
    wetness: 0.04, wind: { x: 1.4, z: -0.9, turbulence: 0.14, gust: 0.25 }, ambience: ['city', 'industrial', 'wind'],
  },
  terrain: {
    size: SIZE, resolution: RES, horizon: 'city', grass: { density: 0.7, height: 0.16, dry: 0.25 },
    // One op only: their number turns the centre of the town in the distance to the north
    ops: [{ op: 'flat', height: 0 }],
    layers: [
      { texture: 'grass_path_2', grass: 1, cover: 'meadow', tint: '#c3cf9c' },
      { texture: 'gravel_floor', mask: 'paint0', noise: 0.6, tint: '#cddff8' },
      { texture: 'wood_chip_path', mask: 'paint3', noise: 0.5, material: 'dirt', tint: '#c4dcff' },
      { texture: 'wood_chip_path', mask: 'paint1', noise: 0.55, material: 'dirt', scale: 3.3, tint: '#b6d0f8' },
      { texture: 'concrete_pavers', mask: 'paint2', noise: 0.15, material: 'concrete' },
    ],
    paint: paint(PLOTS), sculpt: sculpt(),
  },
  objects: [...tower, ...inside, ...decks, ...cranes, ...pit, ...yard, ...front, ...props, ...fence, ...streets, ...traffic, ...city],
  scatter: [
    { items: [{ prefab: 'tree_linden', weight: 3, params: { height: 11 } }, { prefab: 'tree_birch', weight: 2, params: { height: 11 } }], count: 7, seed: 4, area: { shape: 'rect', x: -30, z: 102, hx: 27, hz: 10 }, scale: [0.7, 1], min_distance: 8, cluster: 0.3 },
    { items: [{ prefab: 'tree_linden', weight: 3 }, { prefab: 'tree_birch', weight: 1 }], count: 60, seed: 5, area: { shape: 'rect', x: -52, z: 134, hx: 62, hz: 22 }, scale: [0.7, 1.05], min_distance: 6, cluster: 0.35 },
    { items: [{ prefab: 'tree_linden', weight: 2 }, { prefab: 'tree_birch', weight: 2 }], count: 46, seed: 6, area: { shape: 'rect', x: -140, z: 44, hx: 16, hz: 92 }, scale: [0.7, 1.05], min_distance: 6, cluster: 0.4 },
    { items: [{ prefab: 'tree_linden', weight: 3 }, { prefab: 'tree_birch', weight: 1 }], count: 30, seed: 7, area: { shape: 'rect', x: 134, z: 84, hx: 22, hz: 60 }, scale: [0.7, 1], min_distance: 7, cluster: 0.4 },
    { items: [{ prefab: 'tree_linden', params: { height: 10 } }], count: 5, seed: 8, area: { shape: 'path', points: [[4, 80.5], [54, 80.5]], width: 1.5 }, scale: [0.75, 1], min_distance: 6 },
    { items: [{ prefab: 'tree_linden', params: { height: 10 } }], count: 14, seed: 9, area: { shape: 'path', points: [[-54, -68.4], [56, -68.4]], width: 1 }, scale: [0.75, 1.05], min_distance: 7 },
    { items: [{ prefab: 'tree_linden', params: { height: 10 } }], count: 12, seed: 10, area: { shape: 'path', points: [[78.6, -44], [78.6, 56]], width: 1 }, scale: [0.75, 1.05], min_distance: 7 },
    { items: [{ prefab: 'tree_birch', weight: 1 }, { prefab: 'tree_linden', weight: 2 }], count: 40, seed: 11, area: { shape: 'rect', x: 0, z: -118, hx: 140, hz: 18 }, scale: [0.7, 1], min_distance: 8, cluster: 0.4 },
    { items: [{ prefab: 'bush_b' }, { prefab: 'bush_a' }], count: 60, seed: 12, area: { shape: 'path', points: [[-59, -49], [59, -49], [59, 20]], width: 2.4 }, scale: [0.3, 0.7], cluster: 0.6 },
    { items: [{ prefab: 'bush_dry' }, { prefab: 'bush_a' }], count: 50, seed: 13, area: { shape: 'path', points: [[-59, -40], [-59, 60], [-10, 61]], width: 2 }, scale: [0.4, 0.9], cluster: 0.5 },
  ],
  spawns: [
    { pos: [-7, 0.05, 55], yaw: -4, snap: true },
    { pos: [3, 0.5, 41.5], yaw: 0, snap: true },
    { pos: [40, 0.05, -34], yaw: 60, snap: true },
    { pos: [-7.4, Y(TOP) + 0.05, -10], yaw: -90, snap: false },
  ],
  courses: [
    { id: 'site', name: L('Site lap', 'Şantiye turu'), kind: 'race', laps: 3, gates: course1, line: line1, medals: { bronze: 115.5, silver: 86.5, gold: 71.7, author: 64 }, drone: 'race-5' },
    { id: 'topping', name: L('Topping out', 'Son kat'), kind: 'sprint', laps: 1, gates: course2, line: line2, medals: { bronze: 40, silver: 30, gold: 24.8, author: 22.2 }, drone: 'race-5' },
  ],
  spots: [
    spot('Atrium dive', 'Atriyum dalışı', [BX(2) - 6, Y(TOP) + 7, BZ(2) + 1], 90, -42),
    spot('Placing boom', 'Beton bomu', [BX(1), Y(TOP) + 5, BZ(3) + 14], 0, 4),
    spot('Terrace loop', 'Teras loop\'u', [W - 13, Y(6) + 5, BZ(3) + 3], 90, -8),
    spot('Crane mast', 'Vinç direği', [CRANE[0] - 5, 58, CRANE[1] + 12], 25, -25),
    spot('Pit struts', 'Çukur destekleri', [LANE, 1.5, 12], 0, -14),
    spot('Lift shafts', 'Asansör kuyuları', [BX(2) - 1.8, 2.6, N + 5], 180, 2),
    spot('Scaffold run', 'İskele hattı', [38, 12, S + 7], 285, -4),
    spot('Container bridge', 'Konteyner köprüsü', [6, 2.2, 47.6], 90, 0),
  ],
  bounds: { radius: 118, ceiling: 105 },
  // Probes sit at half height of every storey
  probe: { min: [-60, -6.85, -40], max: [38, 59.65, 37], cell: 3.5 },
  drone: 'vanta-5-freestyle',
  thumb: { pos: [-43, 7, 47], yaw: -37.7, pitch: 12.9, fov: 74 },
};
export default map;
