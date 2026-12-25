// Proving Ground: a disused airstrip turned into a flying school. Everything the lessons use stands here, at the coordinates of game/lessons/field.ts.
import { deflateSync } from 'fflate';
import { L } from '../core/i18n';
import type { GateDef, MapDef, ObjectDef, PrefabParams, Vec3 } from '../core/types';
import { BAR, BOXES, CIRCLE, CIRCUIT, DIVE, EIGHT, FIELD_RADIUS, GATE_SILL, GRID, HAIRPIN, HOVER, LADDER, LAUNCH, MOUNDS, PADS, RINGS, RUNWAY, SLALOM, SLOT, TOWER, WALL } from '../game/lessons/field';

/** Compass heading instead of yaw, 0 = north = -Z. */
const put = (id: string, prefab: string, x: number, z: number, heading = 0, params?: PrefabParams, y = 0, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos: [x, y, z], rot: [0, -heading, 0], snap: true, ...(params ? { params } : {}), ...more });
const row = (n: number, f: (i: number) => ObjectDef): ObjectDef[] => Array.from({ length: n }, (_, i) => f(i));

const ORANGE = '#f26a1b', INK = '#14181d', BLUE = '#12459c', WHITE = '#f2f1ec', YELLOW = '#f2c21a', RED = '#c8202f', GREEN = '#0c5f4c';
const DESIGNS = [[ORANGE, INK, 'airmode'], [BLUE, WHITE, 'nordprop'], [YELLOW, INK, 'kestrix'], [GREEN, WHITE, 'volterra'], [RED, INK, 'signal9'], ['#7a1f6e', WHITE, 'gyrello']] as const;

// ───────── runway and tuning strip

const strip = (RUNWAY.south - RUNWAY.north) / 3;
const runway: ObjectDef[] = [
  ...row(2, (i) => put(`strip${i}`, 'road', RUNWAY.x, RUNWAY.south - i * strip, 0, { length: strip, lanes: 2, surface: 'old', marking: 'dashed', crossing: i ? 'none' : 'start', sidewalk_left: false, sidewalk_right: false, seed: 3 + i })),
  // The last piece runs the other way, so that both ends have threshold bars
  put('strip2', 'road', RUNWAY.x, RUNWAY.north, 180, { length: strip, lanes: 2, surface: 'old', marking: 'dashed', crossing: 'start', sidewalk_left: false, sidewalk_right: false, seed: 5 }),
  ...row(22, (i) => put(`edge${i}`, 'cone', i % 2 ? 4.9 : -4.9, RUNWAY.start - Math.floor(i / 2) * 10, 0, { height: 0.46 })),
  ...[RUNWAY.start, RUNWAY.finish].flatMap((z, i) => [-1, 1].map((s) => put(`line${i}${s < 0 ? 'w' : 'e'}`, 'flag_feather', s * 6.4, z, s < 0 ? 90 : 270, { height: 4, color: i ? RED : GREEN, accent: WHITE, sponsor: i ? 'signal9' : 'volterra', side: s < 0 ? 'right' : 'left' }))),
  ...[0, 20, 40, 60, 80].map((m) => put(`metre${m}`, 'float_number', 8.6, RUNWAY.start - m, 0, { value: m, size: 1.1, height: 0.35, color: '#f4f2ea', glow: false })),
];

// ───────── hover box, pads, circle

const hover: ObjectDef[] = [
  put('pad', 'pad_launch', LAUNCH[0], LAUNCH[2], 0, { diameter: 2.4 }),
  ...[-1, 1].map((s) => put(`gateway${s}`, 'flag_feather', s * 5.2, LAUNCH[2] - 7, s < 0 ? 90 : 270, { height: 4.6, color: ORANGE, accent: INK, side: s < 0 ? 'right' : 'left' })),
  put('box', 'target_rings', HOVER[0], HOVER[2], 0, { size: 6, count: 2, color: YELLOW, accent: WHITE }),
  ...[[-3, -3], [3, -3], [3, 3], [-3, 3]].map(([x, z], i) => put(`corner${i}`, 'cone', HOVER[0] + x * 1.15, HOVER[2] + z * 1.15, 0, { height: 0.7 })),
  ...Object.entries(PADS).map(([id, p], i) => put(`pad_${id}`, 'pad_landing', p[0], p[2], 0, { size: 3, color: [RED, BLUE, GREEN, ORANGE][i] })),
  put('circle_pole', 'pylon', CIRCLE.at[0], CIRCLE.at[2], 0, { height: 4 }),
  ...row(CIRCLE.cones, (i) => { const a = (i / CIRCLE.cones) * 2 * Math.PI; return put(`circle${i}`, 'cone', CIRCLE.at[0] + Math.sin(a) * CIRCLE.r, CIRCLE.at[2] - Math.cos(a) * CIRCLE.r, 0, { height: 0.5 }); }),
];

// ───────── forward flight

const turns: ObjectDef[] = [
  ...row(SLALOM.count, (i) => put(`pole${i}`, 'pylon', SLALOM.x, SLALOM.from - i * SLALOM.gap, 0, { height: 4.2, color: i % 2 ? '#1f5fa8' : '#d92b20' })),
  put('eight_a', 'pylon_air', EIGHT.a[0], EIGHT.a[2], 0, { height: 8, color: '#e2571c' }),
  put('eight_b', 'pylon_air', EIGHT.b[0], EIGHT.b[2], 0, { height: 8, color: '#1f5fa8', sponsor: 'nordprop' }),
  // Hay at the feet of the mounds, on the side away from the line over the top
  ...MOUNDS.map((m, i) => put(`hay${i}`, 'hay_bale', m.x - m.r + 1, m.z + (i % 2 ? 3 : -2), 20 + i * 35, { shape: 'round', count: 1 + (i % 2) })),
];

// ───────── gates: lane, circuit, rings, stacks

const square = (id: string, x: number, z: number, heading: number, size: number, number: number): ObjectDef => {
  const [color, accent, sponsor] = DESIGNS[number % DESIGNS.length];
  return put(id, 'gate_champ', x, z, heading, { width: size, height: size, raise: GATE_SILL, number, color, accent, sponsor, design: number % 3 === 1 ? 'checker' : 'chevron' });
};
const gates: ObjectDef[] = [
  ...CIRCUIT.map((g, i) => square(`g${i + 1}`, g.at[0], g.at[2], g.heading, g.size[0], i + 1)),
  put('hairpin', 'pylon_air', HAIRPIN.flag[0], HAIRPIN.flag[2], 0, { height: 5, color: YELLOW, accent: INK, sponsor: 'kestrix' }),
  put('grid', 'start_podium', GRID[0], GRID[2] + 3.2, 0, { count: 6, tilt: 30 }),
  ...RINGS.map((r, i) => put(`ring${i + 1}`, 'gate_hoop', r.at[0], r.at[2], r.heading, { diameter: r.d, height: r.at[1], color: [YELLOW, ORANGE, RED, YELLOW, ORANGE, RED][i], accent: INK })),
  put('garden', 'target_rings', 84, 46, 0, { size: 4, count: 3 }),
  put('slot_w', 'container', SLOT.at[0] - SLOT.width / 2 - 3.029, SLOT.at[2], 90, { length: '6', color: 'blue', wear: 0.35, seed: 4 }),
  put('slot_e', 'container', SLOT.at[0] + SLOT.width / 2 + 3.029, SLOT.at[2], 270, { length: '6', color: 'ochre', wear: 0.3, seed: 9 }),
  put('ladder', 'gate_ladder', LADDER.at[0], LADDER.at[2], 0, { levels: LADDER.levels, color: BLUE, accent: WHITE, sponsor: 'nordprop' }, 0, { scale: LADDER.scale }),
];

// ───────── truss work: power loop bar and dive frame

const T = 0.29;
/** Square frame of truss on four legs with a clear opening of `size`, its middle at height y. */
const frame = (x: number, y: number, z: number, size: number): ObjectDef[] => {
  const o = size / 2 + T / 2;
  return [
    ...[-1, 1].map((s) => put(`dive_x${s}`, 'truss', x, z + s * o, 0, { length: size + 2 * T }, y - T / 2)),
    ...[-1, 1].map((s) => put(`dive_z${s}`, 'truss', x + s * o, z, 90, { length: size }, y - T / 2)),
    ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b], i) => put(`dive_leg${i}`, 'truss', x + a * o, z + b * o, 0, { length: y - T / 2, direction: 'y' })),
  ];
};
const structures: ObjectDef[] = [
  put('bar', 'truss', BAR.at[0], BAR.at[2], 0, { length: BAR.width, size: T }, BAR.at[1] - T / 2),
  ...[-1, 1].map((s) => put(`bar_post${s}`, 'truss', BAR.at[0] + s * (BAR.width / 2 + T / 2), BAR.at[2], 0, { length: BAR.at[1] + 0.4, direction: 'y' })),
  ...[-1, 1].map((s) => put(`bar_flag${s}`, 'flag_feather', BAR.at[0] + s * (BAR.width / 2 + 1.6), BAR.at[2] + 1, 90, { height: 5, color: ORANGE, side: s < 0 ? 'right' : 'left' })),
  ...frame(DIVE.at[0], DIVE.at[1], DIVE.at[2], DIVE.size),
  put('dive_mat', 'pad_landing', DIVE.at[0], DIVE.at[2], 0, { size: 2.2, color: ORANGE }),
  put('tower', 'water_tower', TOWER.at[0], TOWER.at[2], 30, { height: 26.5, radius: 4.05, type: 'steel', color: '#c9cfcc', wear: 0.4 }),
  put('wall', 'container_stack', WALL.x, (WALL.from + WALL.to) / 2, 0, { cols: 1, rows: 4, tiers: 3, gaps: 0, tunnels: 0, color: 'mix', wear: 0.34, seed: 6 }),
  put('block', 'paving', BOXES[0].at[0], BOXES[0].at[2], 0, { width: BOXES[0].side, depth: BOXES[0].side, height: BOXES[0].at[1], surface: 'concrete' }),
  put('block_mark', 'pad_landing', BOXES[0].at[0], BOXES[0].at[2], 0, { size: 1.8, color: GREEN }, BOXES[0].at[1]),
  put('high_box', 'container', BOXES[1].at[0], BOXES[1].at[2], 0, { length: '6', color: 'red', wear: 0.3, seed: 2 }),
  put('high_mark', 'pad_landing', BOXES[1].at[0], BOXES[1].at[2], 0, { size: 1.8, color: RED }, 2.6),
];

// ───────── pits, south of the launch pad, and everything around the field

const pits: ObjectDef[] = [
  ...[-15, -10.6, -6.2, 7, 11.4].map((x, i) => put(`tent${i}`, 'pilot_tent', x, 111 + (i % 2) * 0.4, 180 + (i - 2) * 1.5, { width: 4, depth: 3, color: DESIGNS[i][0], accent: DESIGNS[i][1], sponsor: DESIGNS[i][2] })),
  put('desk', 'gear_table', 3, 106.4, 180, { width: 1.8, seed: 3 }),
  put('net_w', 'safety_net', -12.5, 103, 0, { length: 19, height: 3.5 }),
  put('net_e', 'safety_net', 12.5, 103, 0, { length: 19, height: 3.5 }),
  put('board', 'scoreboard', -29, 106, 160, { width: 4, height: 1.8, brightness: 0.7 }),
  put('power', 'race_generator', 16, 113, 40),
  put('office', 'site_cabin', 27, 116, 180, { levels: 2, count: 2, color: '#d8dad4', seed: 4 }),
  put('hangar', 'hangar', -52, 128, 180, { width: 24, length: 26, open: 1, broken: 0, steel: '#7f908f', seed: 3 }),
  put('sock', 'wind_sock', 21, 84, 0, { height: 6.5, size: 2.4 }),
  put('stand', 'spectator_stand', 50, 60, 270, { length: 12, rows: 4 }),
  put('fence', 'crowd_barrier', 45.5, 60, 90, { count: 5, banner: true, sponsor: 'kestrix' }),
  put('van0', 'van', -20, 119, 80, { paint: 'white', seed: 2 }),
  put('van1', 'van', -13, 120.5, 96, { paint: 'blue', seed: 5 }),
  put('car0', 'car', 3, 120, 172, { body: 'suv', paint: 'red', seed: 3 }),
  put('car1', 'car', 6.4, 120.6, 185, { body: 'hatch', paint: 'silver', seed: 7 }),
  put('car2', 'car', 9.9, 120.2, 176, { body: 'sedan', paint: 'blue', seed: 9 }),
  put('camper', 'caravan', 40, 119, 200, { stripe: '#2d6a8a' }),
  ...[-34, 47].map((x, i) => put(`bench${i}`, 'bench', x, 98, 180 + i * 8)),
  ...[[-12, -132, 0], [50, -118, 335], [44, -24, 270], [118, 40, 270], [-42, 34, 90]].map(([x, z, h], i) => put(`banner${i}`, 'banner', x, z, h, { width: 5, height: 1, color: DESIGNS[(i + 1) % 6][0], sponsor: DESIGNS[(i + 1) % 6][2] })),
  put('tyres0', 'tyre_stack', 37.6, -88, 340, { count: 3, height: 3, paint: 'red' }),
  put('tyres1', 'tyre_stack', 6, -129.6, 262, { count: 3, height: 3, paint: 'yellow' }),
  // Two rows of poplars mark the ends of the old airfield
  ...row(9, (i) => put(`poplar_n${i}`, 'tree_poplar', -72 + i * 18, -160 - (i % 2) * 2, i * 77, undefined, 0, { scale: 0.92 + (i % 3) * 0.09 })),
  ...row(6, (i) => put(`poplar_s${i}`, 'tree_poplar', 60 + i * 15, 139 - i * 6, i * 53, undefined, 0, { scale: 0.95 + (i % 2) * 0.1 })),
];

// ───────── ground: mown lanes along the runway and worn earth where people walk and drones land

const SIZE = 420, N = 512;
function groundPaint(): string {
  const d = new Uint8Array(N * N * 4), at = (v: number): number => (v / (N - 1) - 0.5) * SIZE;
  const worn: [x: number, z: number, r: number][] = [
    [LAUNCH[0], LAUNCH[2], 3.4], [HOVER[0], HOVER[2], 2.6], [GRID[0], GRID[2] + 1, 4.5], [0, 107, 5], [-9, 107, 6], [10, 107, 5], [SLOT.at[0], SLOT.at[2] + 3, 2.4], [LADDER.at[0], LADDER.at[2], 2.6], [BAR.at[0], BAR.at[2], 3], [WALL.x - 3, -68, 3], [CIRCLE.at[0], CIRCLE.at[2], 2.2],
    ...Object.values(PADS).map((p): [number, number, number] => [p[0], p[2], 2.6]), ...CIRCUIT.map((g): [number, number, number] => [g.at[0], g.at[2], 2.8]), ...RINGS.map((r): [number, number, number] => [r.at[0], r.at[2], 1.7]),
  ];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = at(i), z = at(j), q = (j * N + i) * 4, R = Math.hypot(x, z);
    // Lanes of six metres; the mounds stay long
    const w = x < -108 ? 0 : Math.min(1, Math.max(0, (166 - R) / 6));
    const s = Math.abs((((x + 3) / 12) % 1 + 1) % 1 - 0.5) * 2;
    d[q] = 255 * w * Math.min(1, Math.max(0, (s - 0.5) * 7 + 0.5));
    let e = 0;
    for (const [cx, cz, r] of worn) { const k = 1 - Math.hypot(x - cx, z - cz) / r; if (k > e) e = k; }
    d[q + 1] = 255 * Math.min(1, e * 1.5);
  }
  const z = deflateSync(d, { level: 6 });
  let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
}

const club: GateDef[] = CIRCUIT.map((_, i) => ({ object: `g${i + 1}` }));
/** One pass through every kind of obstacle on the east side. */
const tour: GateDef[] = [
  { object: 'g1' }, { object: 'g2' }, { pos: [SLOT.at[0], 1.35, SLOT.at[2]], size: [SLOT.width, SLOT.height] }, { object: 'ladder', opening: 1 },
  { pos: DIVE.at, rot: [-90, 0, 0], size: [DIVE.size, DIVE.size], kind: 'dive' }, { object: 'ring3' }, { object: 'ring4' }, { object: 'ring5' }, { object: 'ring6' }, { object: 'ring1' }, { object: 'ring2' },
];

const spot = (en: string, tr: string, pos: Vec3, heading: number, pitch = -8) => ({ name: L(en, tr), pos, yaw: -heading, pitch });

const map: MapDef = {
  version: 1, id: 'proving-ground', name: L('Proving Ground', 'Deneme Sahası'), author: 'AIRMODE',
  blurb: L('A quiet airfield turned into a flying school. Pads, poles, rings, gates and a tower to dive, each with lessons of its own.', 'Uçuş okuluna çevrilmiş sakin bir havaalanı. Pistler, direkler, halkalar, kapılar ve dalış kulesi, her birinin kendi dersleri var.'),
  category: 'training', scale: 'normal', difficulty: 1, tags: ['training', 'open', 'beginner'],
  env: {
    sky: 'clear_morning', sky_rotation: 0, fog: { density: 0.0007, height_falloff: 0.012 }, grade: { saturation: 1.04, contrast: 1.03 },
    wind: { x: 0.7, z: 0.4, turbulence: 0.06, gust: 0.1 }, ambience: ['meadow', 'wind'],
  },
  terrain: {
    size: SIZE, resolution: 513, horizon: 'forest', grass: { density: 0.85, height: 0.08 },
    ops: [
      { op: 'flat', height: 0 }, { op: 'fbm', amp: 5, freq: 0.007, octaves: 4, seed: 11, warp: 0.3, gain: 0.42 },
      { op: 'mask_radial', x: 0, z: 0, inner: FIELD_RADIUS - 6, outer: 206, target: 0 },
      ...MOUNDS.map((m) => ({ op: 'mound' as const, x: m.x, z: m.z, radius: m.r, height: m.h })),
      { op: 'path', points: [[-210, 160], [-120, 140], [-34, 126], [24, 125], [58, 128], [84, 150], [96, 210]], width: 4, falloff: 2.5, smooth: 12, lower: 0.04 },
    ],
    layers: [
      { texture: 'leafy_grass', grass: 1, cover: 'lawn' },
      { texture: 'leafy_grass', mask: 'paint0', noise: 0.12, grass: 1, cover: 'lawn', tint: '#b5e4ae' },
      { texture: 'sparse_grass', mask: 'noise', noise: 0.4, grass: 0.8, cover: 'lawn' },
      { texture: 'grass_path_2', mask: 'paint1', noise: 0.7, grass: 0.25, cover: 'lawn' },
      { texture: 'gravel_ground_01', mask: 'path', noise: 0.5 },
    ],
    paint: groundPaint(),
  },
  objects: [...runway, ...hover, ...turns, ...gates, ...structures, ...pits],
  scatter: [
    { items: [{ prefab: 'tree_linden', weight: 3 }, { prefab: 'tree_oak', weight: 2 }, { prefab: 'tree_birch', weight: 2 }, { prefab: 'tree_spruce', weight: 1 }], count: 230, seed: 5, area: { shape: 'circle', x: 0, z: 0, r: 207 }, exclude: [{ x: 0, z: 0, r: 179 }], cluster: 0.55, scale: [0.8, 1.3], min_distance: 5 },
    { items: [{ prefab: 'bush_a', weight: 2 }, { prefab: 'bush_b', weight: 2 }, { prefab: 'bush_flower' }], count: 190, seed: 9, area: { shape: 'circle', x: 0, z: 0, r: 206 }, exclude: [{ x: 0, z: 0, r: 174 }], cluster: 0.7, scale: [0.6, 1.2] },
    { items: [{ prefab: 'bush_a' }, { prefab: 'bush_flower' }], count: 26, seed: 21, area: { shape: 'rect', x: -146, z: 0, hx: 8, hz: 80 }, cluster: 0.4, scale: [0.6, 1] },
  ],
  spawns: [
    { pos: [LAUNCH[0], 0.05, LAUNCH[2]], yaw: 0, snap: true },
    { pos: [GRID[0], 0.05, GRID[2]], yaw: 0, snap: true },
    { pos: [BAR.at[0], 0.05, BAR.at[2] + 26], yaw: 0, snap: true },
    { pos: [84, 0.05, 72], yaw: 0, snap: true },
  ],
  courses: [
    { id: 'club', name: L('Club circuit', 'Kulüp parkuru'), kind: 'race', laps: 3, gates: club, medals: { bronze: 90, silver: 66, gold: 51, author: 43 }, drone: 'race-5' },
    { id: 'tour', name: L('Obstacle tour', 'Engel turu'), kind: 'sprint', laps: 1, gates: tour, medals: { bronze: 42, silver: 28, gold: 20.5, author: 16.5 }, drone: 'race-5' },
  ],
  spots: [
    spot('Water tower', 'Su kulesi', [TOWER.at[0], TOWER.h + 3, TOWER.at[2] + 12], 0, -20),
    spot('Loop bar', 'Loop barı', [BAR.at[0], BAR.at[1] + 1.5, BAR.at[2] + 12], 0, -8),
    spot('Container wall', 'Konteyner duvarı', [WALL.x - 6, 5, WALL.from + 8], 20, -6),
    spot('Ring garden', 'Halka bahçesi', [84, 6, 70], 0, -10),
    spot('Air pylons', 'Şişme direkler', [(EIGHT.a[0] + EIGHT.b[0]) / 2, 6, EIGHT.a[2] + 20], 0, -6),
    spot('Mounds', 'Tümsekler', [-122, 7, 78], 0, -10),
    spot('Dive frame', 'Dalış çerçevesi', [DIVE.at[0], DIVE.at[1] + 5, DIVE.at[2] + 9], 0, -35),
    spot('Hangar', 'Hangar', [-52, 3.5, 108], 180, -2),
  ],
  bounds: { radius: FIELD_RADIUS, ceiling: 120 },
  drone: 'trainer-5',
  thumb: { pos: [62, 30, 112], yaw: 38, pitch: -15, fov: 58 },
};
export default map;
