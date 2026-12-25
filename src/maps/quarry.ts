// Quarry: a limestone pit whose road winds up in a spiral from a turquoise sump to the silos on the rim. Plan and heights in quarry/plan.ts and quarry/ground.ts,
// rock faces in quarry/stone.ts, machines of its own in quarry/prefabs.ts.
import { L } from '../core/i18n';
import type { CourseDef, GateDef, MapDef, ObjectDef, PrefabParams, ScatterDef, Vec3 } from '../core/types';
import { ground, paint, RES, sculpt, SIZE } from './quarry/ground';
import { ACCESS, at, BELT, BELT2, climb, crest, FLOOR, HOUSE, onRoad, PILES, POOL, RIB, RIM, SILO, SPOIL, START_TURN, TRANSFER, WATER, type XZ } from './quarry/plan';
import './quarry/prefabs';
import { WALLS } from './quarry/stone';

/** On the ground, compass heading in degrees (0 = north = -Z, 90 = east). */
const put = (id: string, prefab: string, [x, z]: XZ, heading = 0, params?: PrefabParams, y = 0, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos: [x, y, z], rot: [0, -heading, 0], snap: true, ...(params ? { params } : {}), ...more });
/** At a height of its own. */
const fix = (id: string, prefab: string, [x, z]: XZ, y: number, heading = 0, params?: PrefabParams): ObjectDef => put(id, prefab, [x, z], heading, params, y, { snap: false });
const row = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
/** Compass heading of a direction, and of the road where it climbs. */
const to = (dx: number, dz: number): number => (Math.atan2(dx, -dz) * 180) / Math.PI;
const uphill = (turn: number, off = 6): number => { const a = onRoad(turn - 0.004, off), b = onRoad(turn + 0.004, off); return to(b[0] - a[0], b[1] - a[1]); };
const toward = (a: XZ, b: XZ): number => to(b[0] - a[0], b[1] - a[1]);
const ORANGE = '#f26a1b', INK = '#14181d', WHITE = '#f2f1ec', YELLOW = '#f2c21a', OCHRE = '#b98a2e';

// ───────── rock

const rock: ObjectDef[] = [
  ...WALLS.map((w, i) => ({ id: `wall_${w.face}_${w.piece}`, prefab: 'quarry_wall', pos: [0, 0, 0] as Vec3, params: { piece: i }, group: 'rock' })),
  { id: 'rib', prefab: 'quarry_rib', pos: [RIB.x, FLOOR, RIB.z], rot: [0, RIB.yaw, 0], group: 'rock' },
];

// ───────── plant

const house: XZ = [HOUSE.x, HOUSE.z];
/** Belts climb along their own x axis. */
const belt = (id: string, mid: XZ, heading: number, y: number, params: PrefabParams): ObjectDef => fix(id, 'conveyor', mid, y, heading - 90, { color: OCHRE, wear: 0.45, ...params });
const stacker = (i: number): ObjectDef => {
  const [x, z, , h] = PILES[i]!, d = Math.hypot(x - house[0], z - house[1]), l = Math.round(d - 12), heading = toward(house, [x, z]), mid = 12 + l / 2, a = (heading * Math.PI) / 180;
  return belt(`stacker${i}`, [house[0] + Math.sin(a) * mid, house[1] - Math.cos(a) * mid], heading, FLOOR, { length: l, rise: h + 1.5, start: 1.6, belt: 1.2, cover: 'open', seed: i + 2 });
};
const plant: ObjectDef[] = [
  fix('screens', 'quarry_screen_house', house, FLOOR, HOUSE.heading, { belt: BELT.start, seed: 3 }),
  belt('belt0', BELT.mid, HOUSE.heading, FLOOR, { length: BELT.length, rise: BELT.rise, start: BELT.start, belt: 1.4, cover: 'gallery', seed: 5 }),
  fix('crusher', 'quarry_screen_house', TRANSFER, RIM, HOUSE.heading + 180, { belt: 7.6, chutes: false, seed: 8 }),
  belt('belt1', BELT2, 133, RIM, { length: 44, rise: 18, start: 9, belt: 1.4, cover: 'gallery', seed: 7 }),
  fix('silos', 'silo', SILO, RIM, 43, { count: 4, height: 22, radius: 4.2, type: 'concrete', color: '#cfc8b8', wear: 0.4, seed: 4 }),
  ...row(3, stacker),
];

// ───────── machines at work

const road = (id: string, prefab: string, turn: number, off: number, params?: PrefabParams, turned = 0, y = 0): ObjectDef => put(id, prefab, onRoad(turn, off), uphill(turn, off) + turned, params, y);
const fleet: ObjectDef[] = [
  put('dig0', 'excavator', [47, -43], 62, { swing: -25, boom: 40, stick: 85, size: 1.9, color: '#d0860a', wear: 0.3, seed: 3 }), put('tipper0', 'dump_truck', [36, -46], 235, { load: true, size: 1.35, color: '#d0860a', seed: 2 }),
  put('loader0', 'wheel_loader', [-24, -47], 285, { lift: 12, tilt: 30, load: true, size: 1.6, seed: 4 }), put('loader1', 'wheel_loader', [22, 27], 205, { lift: -30, load: true, size: 1.5, color: '#c9562a', seed: 6 }),
  put('tipper1', 'dump_truck', [6, 34], 285, { load: false, size: 1.35, color: '#d0860a', seed: 5 }),
  road('tipper2', 'dump_truck', 0.57, 6.4, { load: true, size: 1.35, color: '#d0860a', seed: 7 }), road('tipper3', 'dump_truck', 1.86, 6.4, { load: false, size: 1.35, color: '#d0860a', seed: 9 }, 180),
  // North terrace: the next blast is being drilled
  road('drill0', 'quarry_drill_rig', 2.735, 17, { seed: 1 }, 30), road('drill1', 'quarry_drill_rig', 2.712, 18.4, { seed: 4 }, 70), road('dig1', 'excavator', 2.66, 17.5, { swing: 30, boom: 48, stick: 95, size: 1.6, color: '#c9562a', seed: 5 }, 120), road('pickup', 'car', 2.752, 18.5, { body: 'suv', paint: 'white', seed: 4 }, 12),
  fix('raft', 'quarry_pump_raft', [-54, -8], WATER, 168, { hose: 42, seed: 2 }),
];
const litter: ObjectDef[] = [
  ...([[-8, 50, 20], [101, -24, 250], [16, -4, 300]] as const).map(([x, z, h], i) => put(`mast${i}`, 'floodlight_mast', [x, z], h, { height: 16, lamps: 6, head: 'panel', lights: false, wear: 0.35, seed: i + 1 })),
  put('pipes0', 'pipe_stack', [60, 60], 70, { type: 'steel', radius: 0.4, length: 9, cols: 5, layers: 3, seed: 2 }), put('beams0', 'ibeam_stack', [66, -28], 100, { length: 9, cols: 4, layers: 2, seed: 4 }), put('barrels0', 'yard_clutter', [60, -26], 0, { type: 'barrels', count: 12, radius: 2.4, seed: 3 }),
  put('tyres0', 'yard_clutter', [-6, 40], 0, { type: 'tyres', count: 16, radius: 3, seed: 4 }), put('tyres1', 'yard_clutter', [30, -30], 0, { type: 'tyres', count: 9, radius: 2.2, seed: 7 }), put('skip0', 'skip', [27, -24], 40, { color: '#3b6a86', full: true, seed: 2 }), put('drums0', 'cable_drum', [62, -34], 20, { radius: 1.1, count: 3, seed: 3 }),
  put('cabins0', 'site_cabin', [2, 52], 188, { levels: 1, count: 2, color: '#d8d2c0', lights: true, seed: 3 }), put('water', 'water_tower', [100, -8], 0, { type: 'steel', height: 14, radius: 3, color: '#c8b98f', wear: 0.55, seed: 3 }),
  ...([[-4, 20, 4.5, 'sand'], [4, 12.5, 3.6, 'sand'], [98, 27, 4, 'gravel'], [44, 54, 5, 'sand'], [-2, 48, 3.4, 'gravel']] as const).map(([x, z, radius, type], i) => put(`heap${i}`, 'material_pile', [x, z], 40 * i, { type, radius, height: radius * 0.6, stretch: 1.4, seed: i + 2 })),
  put('scrap0', 'steel_truss', [101, 14], 25, { length: 14, size: 1.6, height: 0, color: '#7c4a34', wear: 0.8, seed: 3 }), put('pallets0', 'pallet_stack', [66, 58], 30, { type: 'bags', count: 3, layers: 4, seed: 3 }), put('light0', 'work_light', [38, -34], 330, { height: 3, heads: 4, tilt: 15, lights: false, seed: 2 }),
  road('barrier0', 'jersey_barrier', 0.985, 4, { count: 5, type: 'striped', seed: 2 }),
];
const beside = (i: number, t: number, off: number): XZ => { const [ax, az] = ACCESS[i]!, [bx, bz] = ACCESS[i + 1]!, l = Math.hypot(bx - ax, bz - az); return [ax + (bx - ax) * t - ((bz - az) / l) * off, az + (bz - az) * t + ((bx - ax) / l) * off]; };
const rim: ObjectDef[] = [
  put('office', 'site_cabin', beside(1, 0.7, 17), 344, { levels: 2, count: 4, color: '#d8d2c0', lights: true, seed: 6 }), put('truck0', 'dump_truck', beside(2, 0.2, -13), 80, { load: false, size: 1.35, color: '#d0860a', seed: 3 }), put('diesel', 'tank_farm', [212, 58], 0, { cols: 2, rows: 1, radius: 3, height: 5, color: '#d6d5cd', seed: 3 }),
  put('car0', 'car', beside(1, 0.2, 13), 60, { body: 'suv', paint: 'white', seed: 2 }), put('car1', 'car', beside(1, 0.42, 13.5), 60, { body: 'hatch', paint: 'red', seed: 5 }), put('car2', 'van', beside(1, 0.66, 9.5), 85, { paint: 'white', seed: 4 }),
  put('truck1', 'truck', [176, -34], 210, { kind: 'flatbed', paint: 'blue', seed: 4 }),
  ...([[226, -150], [234, -36], [222, 96]] as const).map((p, i) => put(`pylon${i}`, 'power_pylon', [p[0], p[1]], 172, { height: 34, span: i < 2 ? 116 : 130, sag: 4, seed: i + 1 })),
  put('boulders0', 'rock_cluster', beside(0, 0.6, -13), 30, { kind: 'limestone', size: 2.6, count: 4, variant: 2 }), put('boulders1', 'rock_cluster', beside(2, 0.5, 12), 80, { kind: 'limestone', size: 2.2, count: 4, variant: 4 }),
];

// ───────── pilots

const START = onRoad(START_TURN, 4.2), RAFT: XZ = [-55.3, -7.2], AIM = toward(START, RAFT), a = (AIM * Math.PI) / 180;
/** Beside the start: `back` metres behind the arch, `side` to the right. */
const pit = (side: number, back: number): XZ => [START[0] + Math.cos(a) * side - Math.sin(a) * back, START[1] + Math.sin(a) * side + Math.cos(a) * back];
const SCHEMES = [[ORANGE, INK, 'airmode'], [WHITE, '#c8202f', 'signal9'], ['#1f7f8c', WHITE, 'nordprop']] as const;
const gate = (id: string, p: XZ, heading: number, number: number, scheme: 0 | 1 | 2 = 0, raise = 0.6, y?: number): ObjectDef => {
  const [color, accent, sponsor] = SCHEMES[scheme], params = { width: 3.2, height: 2.3, raise, number, color, accent, sponsor, design: scheme === 1 ? 'checker' : 'chevron' };
  return y === undefined ? put(id, 'gate_champ', p, heading, params) : fix(id, 'gate_champ', p, y, heading, params);
};
const P5: XZ = [80, 21];
const paddock: ObjectDef[] = [
  put('arch', 'finish_arch', START, AIM, { width: 8, height: 4, color: INK, accent: ORANGE, sponsor: 'airmode' }), put('podium', 'start_podium', pit(0, 9.5), AIM, { count: 6, tilt: 30 }),
  put('tent0', 'pilot_tent', pit(12, 14.5), AIM + 8, { width: 4, depth: 3, color: ORANGE, accent: INK, sponsor: 'airmode', walls: 'back' }), put('tent1', 'pilot_tent', pit(17.5, 14), AIM + 4, { width: 3, depth: 3, color: '#1f7f8c', accent: WHITE, sponsor: 'nordprop', walls: 'back' }),
  put('desk', 'gear_table', pit(12, 12.6), AIM, { seed: 5 }), put('genset', 'race_generator', pit(21, 14.5), AIM + 40), put('van0', 'van', pit(27, 14), AIM + 95, { paint: 'white', seed: 3 }), put('van1', 'car', pit(34, 15), AIM + 80, { body: 'suv', paint: 'graphite', seed: 7 }),
  put('sock', 'wind_sock', pit(-27, 6), 0, { height: 5, size: 1.8 }), put('flagA', 'flag_feather', pit(6.4, 0.5), AIM, { height: 4, color: ORANGE, accent: INK, sponsor: 'airmode', side: 'right' }), put('flagB', 'flag_feather', pit(-6.4, 0.5), AIM, { height: 4, color: YELLOW, accent: INK, sponsor: 'kestrix', side: 'left' }),
  gate('g2', RAFT, AIM, 2, 0, 0.5, WATER + 0.47), gate('g5', P5, 133, 5, 0, 0.8), gate('g6', onRoad(0.135, 5), uphill(0.135, 5), 6, 0, 1), gate('g7', onRoad(1.245, 14.5), uphill(1.245, 14.5), 7, 0, 0.8),
  gate('h2', onRoad(3.86, 5.5), uphill(3.86, 5.5) + 180, 2, 1, 0.8), gate('h3', onRoad(3.72, 5), uphill(3.72, 5) + 180, 3, 1, 0.8), gate('h4', onRoad(2.6, 6), uphill(2.6, 6) + 180, 4, 1, 0.8), gate('h5', onRoad(2.46, 6), uphill(2.46, 6) + 180, 5, 1, 0.8), gate('h6', onRoad(1.2, 9), uphill(1.2, 9) + 180, 6, 1, 0.8),
  put('gateway', 'finish_arch', onRoad(3.995, 6), uphill(3.99, 6) + 180, { width: 10, height: 6.5, color: INK, accent: '#c8202f', sponsor: 'signal9', text: 'START' }),
  put('finish', 'gate_inflatable', [-68, -45], 285, { width: 7, height: 4.6, color: '#c8202f', accent: WHITE, sponsor: 'signal9', finish: true }),
];

// ───────── lines

const RACE = 'race-5', FREE = 'vanta-5-freestyle';
/** Openings of the rock and of the plant, flown towards a heading. */
const hole = (pos: Vec3, heading: number, size: [number, number], more: Partial<GateDef> = {}): GateDef => ({ pos, rot: [0, -heading, 0], size, ...more });
const inRib = (z: number, y: number): Vec3 => { const q = (RIB.yaw * Math.PI) / 180; return [RIB.x + z * Math.sin(q), FLOOR + y, RIB.z + z * Math.cos(q)]; };
const across = 90 - RIB.yaw, tunnel = hole(inRib(RIB.tunnel[0], 3.8), across, [8, 6]), window = (back: boolean): GateDef => hole(inRib(RIB.window[0], RIB.window[1]), across + (back ? 180 : 0), [4.4, 4.4]);
const over = (turn: number, off: number, up: number): Vec3 => { const [x, z] = onRoad(turn, off); return [x, FLOOR + climb(turn) + up, z]; };
const lap: CourseDef = {
  id: 'pit', name: L('Pit lap', 'Ocak turu'), kind: 'race', laps: 3, drone: RACE, medals: { bronze: 110, silver: 82.5, gold: 68.3, author: 61 },
  gates: [{ object: 'arch' }, { object: 'g2' }, tunnel, hole([HOUSE.x, FLOOR + 3.5, HOUSE.z], 133.4, [8, 5]), { object: 'g5' }, { object: 'g6' }, { object: 'g7' }],
  line: [[-45, 9, 30], [-51, 4.5, -26], [-40, 5, -35], [-18, 5.4, -35], [26, 5.2, -29], [97, 5, 40], [90, 5.5, 57], [70, 8, 66], over(0.19, 6, 13), over(1.2, 13, 6)],
};
const haul: CourseDef = {
  id: 'haul', name: L('Haul road', 'Kamyon yolu'), kind: 'sprint', laps: 1, drone: FREE, medals: { bronze: 63.5, silver: 48, gold: 39.5, author: 35.3 },
  gates: [{ object: 'gateway' }, { object: 'h2' }, { object: 'h3' }, { object: 'h4' }, { object: 'h5' }, { object: 'h6' }, hole([HOUSE.x, FLOOR + 10.2, HOUSE.z], 313.4, [5, 4]), window(true), { object: 'finish', kind: 'finish' }],
  line: [over(3.93, 5.5, 3), over(2.67, 10, 3), over(1.39, 13, 5.5), over(1.3, 11, 6), [50, 29, 88], [97, 21, 58], [93, 15.5, 30], [66, 12.8, 6], [29, 13.6, -20], [-24, 10, -26]],
};
const beltRun: CourseDef = {
  id: 'belt', name: L('Belt line', 'Bant hattı'), kind: 'freestyle_line', laps: 1, drone: FREE, medals: { bronze: 49.5, silver: 37, gold: 30.7, author: 27.4 },
  gates: [{ object: 'arch' }, window(false), hole([BELT2[0], RIM + 7.5, BELT2[1]], 223, [8.4, 8], { both: true }), hole([63, FLOOR + 5.5, -35], 285, [6, 6]), { ...tunnel, rot: [0, -across - 180, 0] }, { object: 'finish', kind: 'finish' }],
  line: [[-46, 21, 40], [-40, 16.5, 0], [-22, 15.8, -17], [22, 20, -26], [48, 34, -50], [82, 50, -78], [110, 64, -122], [138, 68, -134], [162, 63, -116], [136, 58, -66], [118, 48, -46], [92, 24, -34]],
};

// ───────── what grows and lies around

const trees = (kinds: [string, number, number][], count: number, seed: number, more: Partial<ScatterDef> = {}): ScatterDef => ({
  items: kinds.flatMap(([prefab, height, weight]) => row(2, (i) => ({ prefab, weight, params: { variant: i + 1, height: height + i * 2 } }))), count, seed, area: { shape: 'circle', x: 0, z: 0, r: 330 }, height: [RIM - 1.5, 90], slope_max: 34, cluster: 0.55, scale: [0.75, 1.25], sink: 0.2, min_distance: 4, ...more,
});
/** Machines and roads outside of the rim stay clear. */
const yards = [{ x: SILO[0], z: SILO[1], r: 32 }, { x: TRANSFER[0], z: TRANSFER[1], r: 17 }, { x: BELT2[0], z: BELT2[1], r: 18 }, { x: 206, z: 34, r: 30 }, { x: 212, z: 58, r: 14 }, ...ACCESS.map(([x, z]) => ({ x, z, r: 15 })), { x: 194, z: 17, r: 14 }, { x: 216, z: 8, r: 14 }];
const heaps = SPOIL.map(([x, z, rx, rz]) => ({ x, z, r: Math.min(rx, rz) * 0.62 }));
const boulder = (size: number, count: number, variant: number, weight = 1) => ({ prefab: 'rock_cluster', weight, params: { kind: 'limestone', size, count, variant } });
/** Along the foot of every face: what fell since the last blast. */
const foot = (face: number, count: number): ScatterDef => ({
  items: [boulder(0.8, 7, 1, 3), boulder(1.3, 5, 3, 2), boulder(2, 3, 5, 0.7), { prefab: 'rock_pebbles', weight: 3, params: { kind: 'limestone', radius: 2, size: 0.12, count: 60, variant: 2 } }],
  count, seed: 40 + face, area: { shape: 'path', points: row(61, (i) => onRoad(face - 1 + i / 60, crest(face + i / 60) - crest(face - 1 + i / 60) - 3.4)), width: 2.6 }, slope_max: 50, cluster: 0.5, scale: [0.6, 1.25], sink: 0.22, align: 0.6, min_distance: 1.6,
});
const scatter: ScatterDef[] = [
  trees([['tree_pine', 14, 3], ['tree_oak', 9, 2], ['tree_birch', 10, 1]], 640, 11, { exclude: [...yards, ...heaps] }),
  trees([['sapling_birch', 3, 2], ['sapling_pine', 2.4, 2], ['bush_b', 2.2, 3], ['bush_a', 1.3, 3]], 520, 12, { min_distance: 2, exclude: yards }),
  // Birches and weeds that settled on the old benches
  { items: [...row(3, (i) => ({ prefab: 'sapling_birch', weight: 1, params: { variant: i + 1, height: 2.6 } })), ...row(3, (i) => ({ prefab: 'bush_dry', weight: 3, params: { variant: i + 1, height: 0.8 } })), { prefab: 'plant_weed', weight: 3, params: { variant: 2 } }, { prefab: 'plant_weed', weight: 3, params: { variant: 4 } }], count: 260, seed: 21, area: { shape: 'circle', x: 5, z: -2, r: 175 }, height: [12.5, 49], slope_max: 30, cluster: 0.7, scale: [0.6, 1.2], min_distance: 1.5, collide: false },
  ...[1, 2, 3, 4].map((f) => foot(f, 130)),
  { items: [boulder(1.2, 6, 2, 3), boulder(2.4, 4, 4, 1), boulder(3.4, 2, 6, 0.4)], count: 34, seed: 31, area: { shape: 'circle', x: -42, z: -55, r: 17 }, slope_max: 60, cluster: 0.2, scale: [0.6, 1.2], sink: 0.3, align: 0.8, min_distance: 1.6 },
  { items: [boulder(1.2, 6, 3, 3), boulder(2.4, 4, 5, 1), boulder(3, 2, 1, 0.4)], count: 24, seed: 32, area: { shape: 'circle', x: 58, z: -55, r: 14 }, slope_max: 60, cluster: 0.2, scale: [0.6, 1.2], sink: 0.3, align: 0.8, min_distance: 1.6 },
  // The floor: blocks too big for the crusher, crumbs that fell off the trucks
  { items: [boulder(0.7, 6, 2, 3), boulder(1.5, 3, 4, 1), { prefab: 'rock_pebbles', weight: 6, params: { kind: 'limestone', radius: 2.4, size: 0.12, count: 60, variant: 4 } }], count: 230, seed: 34, area: { shape: 'circle', x: 18, z: -2, r: 105 }, height: [1.4, 3.4], slope_max: 20, cluster: 0.6, scale: [0.6, 1.3], sink: 0.2, align: 1, min_distance: 1.6 },
  { items: [boulder(0.7, 6, 1, 2), { prefab: 'rock_pebbles', weight: 4, params: { kind: 'limestone', radius: 2.2, size: 0.1, count: 60, variant: 3 } }], count: 90, seed: 33, area: { shape: 'circle', x: POOL.x, z: POOL.z, r: 52 }, height: [0.05, 2.4], cluster: 0.4, scale: [0.6, 1.3], sink: 0.2, align: 1, collide: false },
];

const spot = (en: string, tr: string, pos: Vec3, heading: number, pitch = -8) => ({ name: L(en, tr), pos, yaw: -heading, pitch });
const spawn = pit(0, 9.5), rimStart = at(0.021, crest(4) + 6);
const map: MapDef = {
  version: 1, id: 'quarry', name: L('Quarry', 'Taş Ocağı'), author: 'AIRMODE',
  blurb: L('White limestone, a turquoise sump and nobody at work on Saturdays. Drop off the terrace, skim the water, shoot the tunnel in the rib and climb the haul road back up.', 'Bembeyaz kireç taşı, dibinde turkuaz bir göl ve cumartesi günü kimsenin olmadığı bir ocak. Terastan aşağı bırak, suyu sıyır, kaya perdesindeki tünelden geç, kamyon yolundan yukarı tırman.'),
  category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['quarry', 'industrial', 'dive', 'gaps', 'water', 'race'], drone: FREE,
  env: {
    sky: 'clear_morning', sky_rotation: -108, exposure: -0.05, fog: { density: 0.0007, height_falloff: 0.01 }, grade: { contrast: 1.03, saturation: 1.02, temperature: 0.02 }, bloom: 0.3,
    weather: { type: 'dust', amount: 0.12 }, wind: { x: 1.4, z: -1, turbulence: 0.2, gust: 0.35 }, temperature_c: 22, ambience: ['wind', 'industrial'],
  },
  terrain: {
    size: SIZE, resolution: RES, detail: 1.6, horizon: 'hills', grass: { density: 0.55, height: 0.45, dry: 0.45 }, ops: [{ op: 'flat', height: 52 }],
    layers: [
      { texture: 'leafy_grass', grass: 0.9, cover: 'meadow' },
      { texture: 'rock_face_03', scale: 5.4, slope: [40, 50, 90, 90], albedo: '#b4a78f' },
      { texture: 'gravel_ground_01', mask: 'paint0', noise: 0.35, albedo: '#c3b8a2', material: 'rock' },
      { texture: 'dirt_floor', scale: 3, mask: 'paint1', noise: 0.5, albedo: '#d3c8b3', material: 'rock' },
      { texture: 'dry_ground_rocks', mask: 'paint2', noise: 0.6, albedo: '#8d8574', material: 'rock' },
      { texture: 'red_laterite_soil_stones', scale: 2.6, mask: 'paint3', noise: 0.6, albedo: '#8a6246', grass: 0.2, cover: 'dry' },
    ],
    paint: paint(), sculpt: sculpt(),
  },
  water: { y: WATER, kind: 'lake', color: '#1fb5ad', clarity: 5, wave: 0.08, bounds: { x: POOL.x, z: POOL.z, hx: POOL.rx + 8, hz: POOL.rz + 6 } },
  objects: [...rock, ...plant, ...fleet, ...litter, ...rim, ...paddock],
  scatter,
  spawns: [
    { pos: [spawn[0], 0.45, spawn[1]], yaw: -AIM, snap: true }, { pos: [rimStart[0], 0.1, rimStart[1]], yaw: 0, snap: true }, { pos: [18, 0.1, 6], yaw: 60, snap: true }, { pos: [192, 0.1, 6], yaw: 95, snap: true },
  ],
  courses: [lap, haul, beltRun],
  spots: [
    spot('Drop-in', 'Terastan atlayış', over(START_TURN, 5, 3), AIM, -14), spot('Blue sump', 'Turkuaz göl', [-24, 7, 30], 312, -10), spot('The rib', 'Kaya perdesi', [-26, 8, -30], 96, -2), spot('Screen house', 'Eleme kulesi', [12, 12, 14], 48, 0),
    spot('Belt line', 'Bant hattı', [58, 34, -4], 36, 6), spot('Silos', 'Silolar', [146, 66, -10], 38, 0), spot('North terrace', 'Kuzey terası', over(2.76, 8, 5), uphill(2.76, 8) + 180, -8), spot('Haul road', 'Kamyon yolu', over(0.3, 6, 4), uphill(0.3, 6), 2),
  ],
  bounds: { radius: 245, ceiling: 170 },
  probe: { min: [-3, 1, -46], max: [15, 24, -6], cell: 2.4 },
  thumb: { pos: [-72, 37, 72], yaw: -44.4, pitch: -11.9, fov: 72 },
};
export { ground };
export default map;
