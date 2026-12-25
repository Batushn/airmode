// Cold Towers: a coal power station in the fourth winter after it went cold. Two of the three cooling towers are already being torn down, the crew has gone
// home for the holidays and left the lamps on. Site plan in cold-towers/plan.ts, ground in cold-towers/ground.ts, own pieces and the snow in prefabs.ts.
import { L } from '../core/i18n';
import type { CourseDef, MapDef, ObjectDef, PrefabParams, ScatterDef, Vec3 } from '../core/types';
import { ground, paint, RES, sculpt, SIZE } from './cold-towers/ground';
import { A, B, C, HALL_Z, onTower, POND, RAIL_Z, ROADS, STATION, TIPPLER, TRANSFER, type TowerPlan, type XZ } from './cold-towers/plan';
import { TOWER_LEGS } from './cold-towers/prefabs';

/** On the ground, compass heading in degrees (0 = north = -Z, 90 = east). */
const put = (id: string, prefab: string, x: number, z: number, heading = 0, params?: PrefabParams, y = 0, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos: [x, y, z], rot: [0, -heading, 0], snap: true, ...(params ? { params } : {}), ...more });
/** At a height of its own. */
const at = (id: string, prefab: string, x: number, y: number, z: number, heading = 0, params?: PrefabParams): ObjectDef => put(id, prefab, x, z, heading, params, y, { snap: false });
const row = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
function rng(seed: number): () => number {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Compass heading of a direction. */
const to = (dx: number, dz: number): number => (Math.atan2(dx, -dz) * 180) / Math.PI;
const deg = (a: number): number => (a + 360) % 360;

const ORANGE = '#f26a1b', INK = '#14181d', WHITE = '#f2f1ec', YELLOW = '#f2c21a', RUST = '#7c3a2b';

// ───────── the works

const coolingTower = (id: string, t: TowerPlan, seed: number): ObjectDef => at(id, 'gutted_cooling_tower', t.x, 0, t.z, 0, {
  height: t.height, p1: deg(t.portals[0]), p2: deg(t.portals[1]), h1: t.holes ? deg(t.holes[0]) : -1, h2: t.holes ? deg(t.holes[1]) : -1, hy: 34, hr: 7.5, notch: t.notch ?? -1, depth: 62, wide: 136, seed,
});
const bridgeA = onTower(A, 0, 43), bridgeB: XZ = [STATION.x - 36, STATION.z - 4];
const works: ObjectDef[] = [
  coolingTower('tower_a', A, 3), coolingTower('tower_b', B, 5), coolingTower('tower_c', C, 8),
  at('station', 'cold_power_station', STATION.x, 0, STATION.z, 0, { units: 3, height: STATION.boiler, stack: 66, broken: 0.4, lights: true, seed: 6 }),
  put('stack', 'cold_chimney', 72, -92, 20, { height: 138, radius: 6.6, type: 'concrete', open: true, wear: 0.55, seed: 4 }),
  // Pipes between the station and the towers
  at('bridge', 'cold_pipe_bridge', (bridgeA[0] + bridgeB[0]) / 2, 0, (bridgeA[1] + bridgeB[1]) / 2, to(bridgeB[0] - bridgeA[0], bridgeB[1] - bridgeA[1]) - 90, { span: Math.round(Math.hypot(bridgeB[0] - bridgeA[0], bridgeB[1] - bridgeA[1])), height: 13, size: 3.6, fill: 0.4, wear: 0.6, seed: 2 }),
  at('rack0', 'cold_pipe_rack', -22, 0, 34, 0, { bays: 13, width: 5, height: 6.5, levels: 2, fill: 0.7, wear: 0.6, seed: 5 }),
  at('rack1', 'cold_pipe_rack', 26, 0, 24.5, 90, { bays: 3, width: 5, height: 6.5, levels: 2, fill: 0.7, wear: 0.6, seed: 7 }),
  at('mains', 'water_mains', -11, 0, 50, 0, { length: 78, cut: 10, seed: 3 }),
  at('mains_b', 'water_mains', -112, 0, -14, to(1, -0.45) - 90, { length: 30, cut: 8, seed: 5 }),
  put('tanks', 'cold_tank_farm', -20, -146, 90, { cols: 2, rows: 1, radius: 9, height: 11, color: '#c9c4b6', wear: 0.6, seed: 2 }),
  // Coal: unloading hall over the tracks, two belts and the tower between them, a crane over the heaps
  at('tippler', 'cold_hangar', TIPPLER.x, 0, TIPPLER.z, 90, { width: TIPPLER.width, length: TIPPLER.length, open: 0.95, broken: 0.45, lights: true, steel: '#6d6a60', seed: 7 }),
  at('belt0', 'cold_conveyor', TRANSFER[0], 0, 86, 0, { length: 92, rise: 13.4, start: 1.6, belt: 1.4, cover: 'gallery', load: false, color: '#6a7470', wear: 0.6, seed: 2 }),
  at('belt1', 'cold_conveyor', (TRANSFER[0] - 3 + 107) / 2, 0, (TRANSFER[1] - 2 - 14) / 2, 0, { length: Math.round(Math.hypot(TRANSFER[0] - 3 - 107, TRANSFER[1] - 2 + 14)), rise: 23, start: 15, belt: 1.4, cover: 'gallery', load: false, color: '#6a7470', wear: 0.6, seed: 4 }),
  at('transfer', 'transfer_tower', TRANSFER[0], 0, TRANSFER[1], 0, { height: 23, belt: 15, seed: 3 }),
  at('gantry', 'cold_gantry_crane', 224, 0, 44, 180, { type: 'goliath', span: 50, height: 24, base: 11, trolley: 0.2, color: '#a8791f', wear: 0.65, lights: false, seed: 3 }),
  put('water_tower', 'cold_water_tower', 138, 98, 0, { type: 'concrete', height: 26, radius: 6, wear: 0.5, seed: 3 }),
  // Offices and workshops
  put('offices', 'cold_concrete_frame', -70, 172, 0, { bays_x: 7, bays_z: 2, floors: 4, bay: 6, broken: 0.5, walls: 0.45, infill: 'red', graffiti: 0.6, seed: 11 }, -0.05),
  put('workshop', 'cold_factory_hall', 86, 92, 90, { bays: 7, width: 20, height: 7, roof: 'saw', wall: 'red', broken: 0.5, crane: true, lights: true, graffiti: 0.6, seed: 5 }),
  put('pump_house', 'cold_brick_warehouse', -140, 146, 200, { bays: 4, floors: 1, width: 11, broken: 0.5, graffiti: 0.5, escape: false, seed: 6 }),
];
// Conveyors rise along their own x axis
{ const b0 = works.find((o) => o.id === 'belt0')!, b1 = works.find((o) => o.id === 'belt1')!; b0.rot = [0, 90, 0]; b1.rot = [0, (Math.atan2(TRANSFER[1] - 2 + 14, -(TRANSFER[0] - 3 - 107)) * 180) / Math.PI, 0]; }

const TRACKS = [RAIL_Z - 4.2, RAIL_Z, RAIL_Z + 4.2] as const, TOP = 0.61;
const wagons = (id: string, type: string, x: number, track: 0 | 1 | 2, count: number, color: string, seed: number, load = false): ObjectDef => at(id, 'cold_freight_wagon', x, TOP, TRACKS[track], 0, { type, count, track: false, load, color, wear: 0.65, graffiti: 0.7, seed });
const railway: ObjectDef[] = [
  at('track_w', 'cold_rail_track', 24, 0, RAIL_Z, 180, { length: 140, tracks: 3, sleepers: 'wood', buffer: true, seed: 2 }),
  at('track_m', 'cold_rail_track', 164, 0, RAIL_Z, 0, { length: 140, tracks: 3, sleepers: 'wood', seed: 4 }), at('track_e', 'cold_rail_track', 309, 0, RAIL_Z, 0, { length: 150, tracks: 3, sleepers: 'wood', seed: 6 }),
  wagons('coal0', 'hopper', 44, 2, 5, RUST, 3, true), wagons('coal1', 'hopper', 148, 2, 2, '#3f5a4c', 5, true), wagons('coal2', 'hopper', 232, 1, 4, RUST, 9), wagons('box0', 'box', -22, 0, 2, '#46616e', 6), wagons('oil0', 'tank', 246, 2, 3, '#33383c', 4), wagons('flat0', 'gondola', 10, 1, 1, '#5b4a3a', 8, true),
];

/** Yard behind the boiler house: bays with transformers, line to the north-east. */
const grid: ObjectDef[] = [
  ...row(3, (i) => put(`trafo${i}`, 'transformer', 150 + i * 17, -52, 0, { seed: i + 2 })),
  ...row(3, (i) => put(`busbar${i}`, 'cold_steel_truss', 168, -74 - i * 16, 0, { length: 56, size: 1.6, height: 10.5, color: '#8b9391', wear: 0.4, seed: i + 1 })),
  ...([[168, -128], [235, -205], [300, -280]] as const).map(([x, z], i) => put(`pylon${i}`, 'cold_power_pylon', x, z, to(66, -76), { height: 44, span: 100, sag: 3, end: i === 0, wear: 0.4, seed: i + 1 })),
  ...row(2, (i) => put(`grid_fence${i}`, 'cold_chainlink_fence', 168, i ? -120 : -40, 0, { panels: 24, holes: 0.12, seed: 4 + i })),
];

// ───────── demolition site and litter of the works

const crew: ObjectDef[] = [
  put('dig0', 'cold_excavator', -120, 113, 318, { swing: 25, boom: 38, stick: 80, size: 1.5, color: '#d0860a', wear: 0.35, seed: 3 }), put('dig1', 'cold_excavator', -52, 62, 262, { swing: -20, boom: 50, stick: 100, size: 1.25, color: '#c9562a', seed: 5 }),
  put('tipper0', 'cold_dump_truck', -57, 44, 8, { load: true, size: 0.75, color: '#cf8a0e', seed: 2 }), put('loader0', 'cold_wheel_loader', 206, 82, 120, { lift: -22, load: true, seed: 4 }),
  put('cabins', 'cold_site_cabin', -36, 84, 168, { levels: 2, count: 4, color: '#c8d0d2', lights: true, seed: 3 }), put('skip0', 'cold_skip', -51, 80, 70, { color: '#3b6a86', full: true, seed: 2 }), put('skip1', 'cold_skip', -57, 33, 20, { color: '#c08a1f', full: true, seed: 5 }),
  put('light0', 'cold_work_light', -70, 48, 60, { height: 4, heads: 4, tilt: 25, lights: true, seed: 2 }), put('light1', 'cold_work_light', -47, 71, 330, { height: 4, heads: 4, tilt: 20, lights: true, seed: 3 }), put('light2', 'cold_work_light', -156, 4, 240, { height: 4, heads: 4, tilt: 10, lights: true, seed: 6 }),
  put('scrap0', 'cold_ibeam_stack', -30, 66, 80, { length: 9, cols: 5, layers: 2, seed: 4 }), put('scrap1', 'cold_pipe_stack', -20, 72, 95, { type: 'steel', radius: 0.45, length: 8, cols: 5, layers: 3, seed: 6 }),
  put('rubble0', 'cold_rubble_pile', -48, 22, 0, { radius: 5.5, height: 2.2, slabs: 7, seed: 4 }), put('rubble1', 'cold_rubble_pile', 112, 34, 0, { radius: 4, height: 1.3, slabs: 5, seed: 7 }), put('rubble2', 'cold_rubble_pile', 22, -30, 0, { radius: 4.5, height: 1.5, slabs: 4, seed: 9 }),
  put('barrier0', 'cold_jersey_barrier', -44, 8, 100, { count: 6, type: 'striped', seed: 2 }), put('barrier1', 'cold_jersey_barrier', 118, -20, 0, { count: 5, type: 'concrete', graffiti: 0.6, seed: 5 }),
];
const litter: ObjectDef[] = [
  ...([[16, 66], [-14, 138], [112, 128], [14, -64], [150, 36], [-60, 116]] as const).map(([x, z], i) => put(`mast${i}`, 'cold_floodlight_mast', x, z, 60 * i, { height: 22, head: 'ring', lamps: 6, lights: false, wear: 0.4, seed: i + 1 })),
  put('drums0', 'cold_cable_drum', 30, 74, 20, { radius: 1.2, count: 4, seed: 3 }), put('drums1', 'cold_cable_drum', 132, -38, 70, { radius: 1, count: 3, seed: 6 }),
  put('barrels0', 'cold_yard_clutter', 40, 84, 0, { type: 'barrels', count: 14, radius: 3, seed: 3 }), put('barrels1', 'cold_yard_clutter', -8, -118, 0, { type: 'barrels', count: 12, radius: 3, seed: 5 }), put('tyres0', 'cold_yard_clutter', 122, 78, 0, { type: 'tyres', count: 12, radius: 2.6, seed: 4 }), put('crates0', 'cold_yard_clutter', 28, 58, 0, { type: 'crates', count: 8, radius: 2.4, seed: 7 }),
  put('pallets0', 'cold_pallet_stack', 34, 66, 12, { type: 'empty', count: 5, layers: 9, seed: 2 }), put('pallets1', 'cold_pallet_stack', 116, 112, 80, { type: 'empty', count: 4, layers: 8, seed: 5 }),
  put('pipes0', 'cold_pipe_stack', 10, 136, 90, { type: 'concrete', radius: 1.2, length: 3, cols: 4, layers: 2, seed: 5 }), put('pipes1', 'cold_pipe_stack', -92, -22, 24, { type: 'steel', radius: 0.6, length: 9, cols: 4, layers: 2, seed: 2 }),
  put('coal_p', 'cold_material_pile', 134, 128, 0, { type: 'coal', radius: 5, height: 2.6, seed: 3 }), put('coal_q', 'cold_material_pile', 190, 134, 40, { type: 'coal', radius: 6, height: 3.2, seed: 6 }),
  put('wreck0', 'cold_car', -46, 156, 85, { body: 'sedan', paint: 'sand', seed: 4 }), put('wreck1', 'cold_van', 58, 112, 200, { paint: 'blue', seed: 5 }),
  put('pier', 'cold_pier', POND.x + 38, POND.z + 2, 90, { length: 24, width: 2.4, height: 1.3, depth: 3 }, 0, { snap: false, pos: [POND.x + 46, POND.ice, POND.z + 4] }),
  put('fence_w', 'cold_chainlink_fence', -76, 214, 0, { panels: 40, holes: 0.12, seed: 2 }), put('fence_e', 'cold_chainlink_fence', 64, 214, 0, { panels: 40, holes: 0.12, seed: 3 }), put('fence_f', 'cold_chainlink_fence', 184, 214, 0, { panels: 40, holes: 0.12, seed: 3 }),
  put('gate_house', 'cold_site_cabin', 12, 204, 270, { levels: 1, count: 1, color: '#b9b4a2', lights: true, seed: 8 }),
];
/** Pilots parked beside the tracks. */
const START: XZ = [26, 110], AIM = to(-103, -41);
const paddock: ObjectDef[] = [
  put('arch', 'finish_arch', START[0], START[1], AIM, { width: 8, height: 4, color: INK, accent: ORANGE, sponsor: 'airmode' }),
  put('grid', 'cold_start_podium', START[0] + 10.6, START[1] + 4.2, AIM, { count: 6, tilt: 30 }),
  put('pilot_van', 'cold_van', 42, 125, 72, { paint: 'white', seed: 3 }), put('pilot_car', 'cold_car', 50, 124, 88, { body: 'suv', paint: 'graphite', seed: 7 }),
  put('tent', 'pilot_tent', 34.5, 125, 160, { width: 4, depth: 3, color: ORANGE, accent: INK, sponsor: 'airmode', walls: 'back' }), put('table', 'gear_table', 34, 123.6, 160, { seed: 5 }), put('genset', 'race_generator', 38, 121.4, 40),
  ...([[-66, 84, 'left', 130], [-58, -14, 'right', 20], [150, 128, 'right', 270], [14, 28, 'left', 90]] as const).map(([x, z, side, h], i) => put(`flag${i}`, 'flag_feather', x, z, h, { height: 4.5, color: [ORANGE, YELLOW, ORANGE, YELLOW][i]!, accent: i % 2 ? INK : WHITE, sponsor: (['airmode', 'kestrix', 'nordprop', 'kestrix'] as const)[i]!, side })),
  at('pond_gate', 'gate_champ', POND.x - 6, POND.ice, POND.z - 24, 170, { color: YELLOW, accent: INK, sponsor: 'kestrix', number: 7 }),
  put('finish', 'gate_inflatable', -92, 133, 100, { width: 7, height: 4.6, color: ORANGE, accent: WHITE, sponsor: 'airmode', finish: true }),
];

/** What the plough pushed aside, on both sides of the roads. */
const banks: ObjectDef[] = [];
{
  const r = rng(12), free = [...works, ...crew, ...litter, ...paddock, ...railway].filter((o) => !/tower_|station/.test(o.id)).map((o) => o.pos);
  for (const [w, p] of ROADS) for (let i = 0; i + 1 < p.length; i++) {
    const [ax, az] = p[i]!, [bx, bz] = p[i + 1]!, d = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / d, uz = (bz - az) / d, n = Math.max(1, Math.round(d / 13));
    for (let j = 0; j < n; j++) for (const s of [-1, 1]) {
      const t = (j + 0.5) / n, off = w + 1.6 + r() * 0.5, x = ax + (bx - ax) * t - uz * off * s, z = az + (bz - az) * t + ux * off * s, h = 0.4 + r() ** 2 * 1.2, seed = 1 + Math.floor(r() * 4);
      // Not across other roads, tracks and things
      const crosses = ROADS.some(([q, l]) => l.some((_, k) => { if (k === 0 || (l === p && k - 1 === i)) return false; const [cx, cz] = l[k - 1]!, [ex, ez] = l[k]!, m = (ex - cx) ** 2 + (ez - cz) ** 2, f = Math.min(1, Math.max(0, ((x - cx) * (ex - cx) + (z - cz) * (ez - cz)) / m)); return Math.hypot(x - cx - f * (ex - cx), z - cz - f * (ez - cz)) < q + 2.4; }));
      if (crosses || Math.abs(z - RAIL_Z) < 11 || free.some((q) => Math.hypot(q[0] - x, q[2] - z) < 6.5) || [A, B, C].some((q) => Math.hypot(q.x - x, q.z - z) < 48) || (x > 28 && x < 112 && z > -62 && z < 18) || r() < 0.12) continue;
      banks.push(put(`bank${banks.length}`, 'cold_snow_bank', x, z, to(ux, uz) - 90 + (s > 0 ? 0 : 180), { length: Math.round(d / n + 2), height: Math.round(h * 5) / 5, width: 2.8, seed }, -0.06));
    }
  }
}
// Snow that came in through the holes of the roofs
const drifts: ObjectDef[] = ([[46, HALL_Z - 4, 7, 1.1, 5], [83, HALL_Z + 5, 8, 1.3, 6], [98, HALL_Z - 5, 6, 0.8, 4], [62, STATION.z + 3, 7, 0.9, 5], [140, RAIL_Z - 8, 9, 1, 4.5]] as const).map(([x, z, length, height, width], i) => at(`drift${i}`, 'cold_snow_bank', x, 0.1, z, i * 47, { length, height, width, seed: i + 1 }));

// ───────── woods

const spruce = (height: number): ScatterDef['items'] => row(4, (i) => ({ prefab: 'tree_spruce', params: { variant: i + 1, height: height + i * 1.5, snow: true } }));
const wood = (x: number, z: number, r: number, count: number, seed: number, more: Partial<ScatterDef> = {}): ScatterDef =>
  ({ items: spruce(14), count, seed, area: { shape: 'circle', x, z, r }, slope_max: 42, min_distance: 3.4, scale: [0.7, 1.25], cluster: 0.45, sink: 0.25, height: [1.2, 90], ...more });
const scatter: ScatterDef[] = [
  wood(-330, -60, 90, 200, 11), wood(-250, -240, 110, 230, 12), wood(-60, -250, 110, 230, 13), wood(110, -260, 90, 150, 14), wood(320, -60, 90, 200, 15), wood(330, 240, 80, 115, 16), wood(150, 290, 95, 200, 17), wood(-130, 290, 110, 240, 18), wood(-320, 230, 90, 175, 19), wood(330, 60, 70, 95, 20, { exclude: [{ x: 240, z: 55, r: 46 }] }),
  // Young trees and stalks that took over the yard
  { items: row(3, (i) => ({ prefab: 'sapling_spruce', params: { variant: i + 1, height: 2.2, snow: true } })), count: 54, seed: 31, area: { shape: 'rect', x: -20, z: 20, hx: 260, hz: 180 }, min_distance: 3, cluster: 0.7, scale: [0.6, 1.3], sink: 0.1, height: [-0.6, 3], exclude: [A, B, C].map((t) => ({ x: t.x, z: t.z, r: 47 })).concat([{ x: 70, z: -20, r: 62 }, { x: POND.x, z: POND.z, r: 62 }, { x: 222, z: 50, r: 48 }, { x: 150, z: 150, r: 34 }, { x: 20, z: 116, r: 40 }]) },
  { items: row(3, (i) => ({ prefab: 'tree_dead', params: { variant: i + 1 } })), count: 26, seed: 32, area: { shape: 'rect', x: -10, z: 30, hx: 270, hz: 175 }, min_distance: 14, cluster: 0.3, scale: [0.7, 1.1], sink: 0.15, height: [-0.6, 3], exclude: [A, B, C].map((t) => ({ x: t.x, z: t.z, r: 52 })).concat([{ x: 70, z: -20, r: 70 }, { x: POND.x, z: POND.z, r: 62 }, { x: 222, z: 50, r: 58 }, { x: 150, z: 150, r: 44 }, { x: 0, z: 110, r: 64 }]) },
];

// ───────── lines

const RACE = 'race-5', FREE = 'vanta-5-freestyle';
const portal = (t: TowerPlan, i: 0 | 1, out: boolean): CourseDef['gates'][number] => { const a = t.portals[i], [x, z] = onTower(t, a, t.height * 0.42); return { pos: [x, (TOWER_LEGS - 1.3) / 2 + 0.1, z], rot: [0, 90 - a + (out ? 180 : 0), 0], size: [8.4, 7.4] }; };
const east = -90, west = 90;
const lap: CourseDef = {
  id: 'works', name: L('Works lap', 'Santral turu'), kind: 'race', laps: 2, drone: RACE, medals: { bronze: 117, silver: 87.5, gold: 72.6, author: 64.9 },
  gates: [
    { object: 'arch' }, portal(C, 0, false), portal(C, 1, true), portal(A, 0, false), portal(A, 1, true),
    { pos: [STATION.x - 35.75, 13.6, HALL_Z], rot: [0, east, 0], size: [4.6, 9] }, { pos: [STATION.x + 35.75, 13.6, HALL_Z], rot: [0, east, 0], size: [4.6, 9] },
    { pos: [226, 16.5, 44], rot: [0, 184, 0], size: [18, 9] },
    { pos: [TIPPLER.x + 21, 4.2, RAIL_Z - 3.6], rot: [0, west, 0], size: [10, 7] }, { pos: [TIPPLER.x - 21, 4.2, RAIL_Z - 3.6], rot: [0, west, 0], size: [10, 7] },
  ],
  line: [[-104, 3.6, 70], [-132, 3.6, 46], [-122, 3.6, 32], [-68, 3.4, -58], [-54, 3.4, -60], [0, 7, -14], [70, 13.4, HALL_Z], [126.2, 14, 0.4], [150, 15, 5], [206, 17, 20], [224, 12, 84], [214, 6.5, 128], [196, 4.6, 145], [80, 4.6, 133]],
};
const three: CourseDef = {
  id: 'three', name: L('Three towers', 'Üç kule'), kind: 'sprint', laps: 1, drone: FREE, medals: { bronze: 87.5, silver: 65.5, gold: 54.3, author: 48.5 },
  gates: [
    { object: 'arch' }, { pos: [A.x, A.height + 1, A.z], rot: [-90, 0, 0], size: [32, 32], kind: 'dive' }, portal(A, 0, true), portal(C, 1, false),
    { pos: [onTower(C, 130, 24)[0], 47, onTower(C, 130, 24)[1]], rot: [0, 90 - 130 + 180, 0], size: [16, 16] },
    { pos: [onTower(B, 84, 26.5)[0], 34, onTower(B, 84, 26.5)[1]], rot: [0, 90 - 84, 0], size: [12, 12] }, { pos: [onTower(B, 262, 26.5)[0], 34, onTower(B, 262, 26.5)[1]], rot: [0, 90 - 262 + 180, 0], size: [12, 12] },
    { object: 'pond_gate' }, { object: 'finish', kind: 'finish' },
  ],
  line: [[0, 14, 96], [-20, 42, 60], [-38, 74, 14], [-52, 100, -30], [-61, 108, -60], [-62, 60, -73], [-62, 26, -73], [-72, 7, -56], [-94, 4.2, -2], [-108, 12, 38], [-118, 27, 56], [-160, 52, 92], [-180, 46, 60], [-190, 38, -110], [-232, 40, -112], [-252, 34, -50], [-250, 18, 40], [-234, 5, 96], [-206, 1.6, 158], [-184, 3.6, 152], [-160, 3.6, 137], [-134, 3, 132.5], [-112, 2.6, 133.5]],
};

const spot = (en: string, tr: string, pos: Vec3, heading: number, pitch = -8) => ({ name: L(en, tr), pos, yaw: -heading, pitch });
const map: MapDef = {
  version: 1, id: 'cold-towers', name: L('Cold Towers', 'Soğuk Kuleler'), author: 'AIRMODE',
  blurb: L('The last coal went up the belts four winters ago. Dive a cooling tower from rim to basin, shoot through the holes the wreckers left, and rip the turbine hall while the snow comes in through the roof.', 'Son kömür dört kış önce yandı. Soğutma kulesine tepesinden dal, yıkım ekibinin açtığı deliklerden geç, çatısından kar yağan türbin holünde gazı kökle.'),
  category: 'freestyle', scale: 'large', difficulty: 3, tags: ['industrial', 'snow', 'dive', 'bando', 'gaps', 'race'], drone: FREE,
  env: {
    sky: 'snow', sky_rotation: 40, exposure: -0.6, floodlight: { elevation: 21, azimuth: 118, lux: 21000, radius: 2400, color: '#ffdcb4' }, fog: { density: 0.0014, height_falloff: 0.006 }, grade: { contrast: 1.18, saturation: 1.02, temperature: -0.07 }, bloom: 0.4,
    weather: { type: 'snow', amount: 0.35 }, wind: { x: 2.6, z: 1.4, turbulence: 0.35, gust: 0.4 }, temperature_c: -11, air_density: 1.33, ambience: ['wind', 'industrial'],
  },
  terrain: {
    size: SIZE, resolution: RES, horizon: 'forest', grass: { density: 0.5, height: 0.4 }, ops: [{ op: 'flat', height: 0 }],
    layers: [
      { texture: 'snow_02' },
      { texture: 'snow_02', mask: 'paint3', noise: 0.6, grass: 0.5, cover: 'snow' },
      { texture: 'snow_02', mask: 'paint2', noise: 0.6, albedo: '#82888f', scale: 3.1 },
      { texture: 'gravel_floor', mask: 'paint0', noise: 0.6, albedo: '#1d1e21', scale: 3, material: 'rock' },
      { texture: 'asphalt_02', mask: 'paint1', noise: 0.3, albedo: '#50555a', material: 'asphalt' },
    ],
    paint: paint(), sculpt: sculpt(),
  },
  water: { y: POND.ice, wave: 0, frozen: true, color: '#2f4a55', kind: 'lake', bounds: { x: POND.x, z: POND.z, hx: POND.hx, hz: POND.hz } },
  objects: [...works, ...railway, ...grid, ...crew, ...litter, ...paddock, ...banks, ...drifts],
  scatter,
  spawns: [
    { pos: [START[0] + 10.6, 0.45, START[1] + 4.2], yaw: -AIM, snap: true }, { pos: [-2, 0.15, 128], yaw: 30, snap: true }, { pos: [STATION.x - 28, 0.3, HALL_Z + 6.8], yaw: -90 }, { pos: [-90, 0.2, C.z + 4], yaw: 60 }, { pos: [POND.x + 30, POND.ice + 0.1, POND.z], yaw: 40 },
  ],
  courses: [lap, three],
  spots: [
    spot('The well', 'Kuyu', [A.x + 9, A.height + 22, A.z + 34], 345, -42), spot('Broken crown', 'Kırık taç', [-196, 54, 2], 58, -14), spot('Wreckers’ window', 'Yıkım penceresi', [B.x + 6, 32, B.z + 58], 355, 0), spot('Turbine hall', 'Türbin holü', [STATION.x - 30, 11, HALL_Z], 90, -8),
    spot('Coal belts', 'Kömür bantları', [212, 34, 0], 235, -14), spot('Rail yard', 'Ray sahası', [120, 6, 144], 270, -2), spot('Water mains', 'Su boruları', [40, 5, 58], 260, -6), spot('The pond', 'Buz havuzu', [POND.x - 40, 6, POND.z + 26], 48, 4),
  ],
  bounds: { radius: 345, ceiling: 190 },
  probe: { min: [STATION.x - 38, 0, STATION.z - 12], max: [STATION.x + 38, 25, STATION.z + 35], cell: 2.4 },
  thumb: { pos: [26, 3.4, 136], yaw: 30, pitch: 12, fov: 70 },
};
export { ground };
export default map;
