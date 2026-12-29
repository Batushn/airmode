// Cappadocia: the first sun on fairy chimneys, valleys of tuff and the rock castle of Uçhisar while the balloons rise. The stone, the height of the ground and its
// paint are generated offline (cappadocia/bake); what is true to the place, what is not and the sources stand in cappadocia/plan.ts.
import { L } from '../core/i18n';
import type { CourseDef, GateDef, MapDef, ObjectDef, PrefabParams, ScatterDef, Vec3 } from '../core/types';
import paint from './cappadocia/data/paint.txt?raw';
import places from './cappadocia/data/places.json';
import sculpt from './cappadocia/data/sculpt.txt?raw';
import { CASTLE, CHURCH, CLEAR, facing, FAR, FIELDS, FIN, HOTEL, HOUSE, houseKind, houseYaw, LANES, LIMIT, SIZE, SPAWN, SPAWN_YAW, SUN, TUNNEL, VALLEY, VILLAGE, type XZ } from './cappadocia/plan';
import { rockTiles, SINK } from './cappadocia/prefabs';

const r1 = (v: number): number => Math.round(v * 10) / 10;
/** Stands on the ground; `y` is an offset. */
const put = (id: string, prefab: string, at: XZ, yaw = 0, params?: PrefabParams, y = 0, more?: Partial<ObjectDef>): ObjectDef => ({ id, prefab, pos: [at[0], y, at[1]], rot: [0, yaw, 0], snap: true, ...(params ? { params } : {}), ...more });
const fix = (id: string, prefab: string, pos: Vec3, yaw = 0, params?: PrefabParams, more?: Partial<ObjectDef>): ObjectDef => ({ id, prefab, pos, rot: [0, yaw, 0], ...(params ? { params } : {}), ...more });
/** Same sequence on every start. */
let state = 20241;
const rnd = (): number => { state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff; return state / 0x7fffffff; };

// ───────── stone, near and far

const stone: ObjectDef[] = rockTiles().map((t, i) => ({ id: `stone_${t.key}`, prefab: 'cappa_rock', pos: [0, -SINK, 0], params: { tile: i }, group: 'stone' }));
/** Stands far away in the compass direction and turns its folded side to the valley. */
const distant = (id: string, azimuth: number, away: number, y: number, params: PrefabParams): ObjectDef => fix(id, 'cappa_far', [0, y, 0], 0, { azimuth, away, ...params }, { group: 'far' });
const horizon: ObjectDef[] = [
  distant('erciyes', 113, 3000, -8, { kind: 'volcano', length: 3000, height: 290 }),
  distant('aktepe', 48, 1180, 0, { kind: 'mesa', length: 900, height: 118, pink: 0.85, seed: 3 }), distant('aktepe_low', 74, 1000, 0, { kind: 'ridge', length: 560, height: 44, pink: 0.6, seed: 5 }),
  distant('ridge_n', 8, 980, 0, { kind: 'ridge', length: 820, height: 58, pink: 0.35, seed: 7 }), distant('ridge_nw', 324, 1050, 0, { kind: 'ridge', length: 900, height: 70, pink: 0.15, seed: 9 }), distant('ridge_w', 277, 1100, 0, { kind: 'ridge', length: 1000, height: 84, pink: 0.1, seed: 11 }),
  distant('ridge_sw', 226, 1000, 0, { kind: 'ridge', length: 880, height: 66, pink: 0.2, seed: 13 }), distant('ridge_s', 178, 980, 0, { kind: 'ridge', length: 820, height: 52, pink: 0.3, seed: 15 }), distant('ridge_se', 140, 1080, 0, { kind: 'ridge', length: 700, height: 40, pink: 0.5, seed: 17 }), distant('ridge_e', 98, 1250, 0, { kind: 'ridge', length: 640, height: 34, pink: 0.6, seed: 19 }),
  distant('mesa_n', 20, 1900, 0, { kind: 'mesa', length: 1300, height: 150, pink: 0.5, seed: 21 }), distant('mesa_w', 300, 2000, 0, { kind: 'mesa', length: 1500, height: 170, pink: 0.2, seed: 23 }),
  // A nearer row of low folds in front of the ridges, so that the land steps back in layers
  distant('fold_ne', 32, 690, 0, { kind: 'ridge', length: 520, height: 24, pink: 0.5, seed: 31 }), distant('fold_n', 350, 650, 0, { kind: 'ridge', length: 470, height: 20, pink: 0.3, seed: 33 }), distant('fold_w', 252, 700, 0, { kind: 'ridge', length: 560, height: 28, pink: 0.15, seed: 35 }),
  distant('fold_s', 200, 660, 0, { kind: 'ridge', length: 520, height: 22, pink: 0.25, seed: 37 }), distant('fold_e', 124, 760, 0, { kind: 'ridge', length: 480, height: 18, pink: 0.55, seed: 39 }),
];
const dovecotes: ObjectDef[] = (places.places as [string, number, number, number, number, number, number, number][]).map(([, x, y, z, yaw, width, height, seed], i) => {
  const a = (yaw * Math.PI) / 180;
  return fix(`dovecote${i}`, 'cappa_dovecote', [Math.round((x - Math.sin(a) * 0.1) * 100) / 100, y, Math.round((z - Math.cos(a) * 0.1) * 100) / 100], yaw, { width, height, seed: 1 + (seed % 4) }, { group: 'dovecotes' });
});
/** Blocks that came down from the spires, each set on its own low mound of debris: rough rock, not the smooth skin of the ground. The smallest stay mounds only. */
const fallen: ObjectDef[] = ((places as { blocks?: number[][] }).blocks ?? []).filter((b) => b[3]! >= 0.85).map(([x, y, z, s, seed], i) => fix(`fall${i}`, 'cappa_blocks', [x!, r1(y! - 0.2 * s!), z!], (seed! * 37) % 360, { variant: 4 + (seed! % 5), size: 2, count: seed! % 3 ? 1 : 2 }, { scale: [r1(s! * 0.95), r1(s! * 0.75), r1(s! * 0.95)], group: 'stone' }));

// ───────── village and hotel

const village: ObjectDef[] = VILLAGE.map(([x, z, , y], i) => put(`house${i}`, 'cappa_house', [x, z], houseYaw(i), { ...houseKind(i) }, y, { group: 'village' }));
village.push(fix('terrace_walls', 'cappa_walls', [0, 0, 0], 0, undefined, { group: 'village' }));
const hotel: ObjectDef[] = [fix('terrace', 'cappa_terrace', [HOTEL.x, HOTEL.y, HOTEL.z], HOTEL.yaw)];

// ───────── balloons

/** x, height of the basket, z, radius, pattern, burner on, rise and fall. */
type Lift = [x: number, y: number, z: number, r: number, pattern: number, lit: 0 | 1, hover: number];
const near: Lift[] = [
  // A pair west of the bend that the castle line shoots through, and one low between the chimneys
  [-54, 55, -64, 10, 1, 1, 2], [-26, 59, -38, 10, 2, 0, 2], [8, 27, -100, 8, 7, 1, 3],
  // Over Love valley
  [-74, 46, -230, 11, 3, 0, 4], [52, 24, -300, 9, 6, 1, 3], [-6, 66, -330, 12, 5, 1, 5], [96, 74, -236, 10, 4, 0, 4], [-120, 92, -300, 10, 8, 1, 4], [24, 118, -210, 11, 9, 0, 5], [10, 38, -396, 10, 1, 0, 3], [150, 40, -330, 11, 2, 1, 4],
  // Over the plateau in the east, before the sun
  [150, 62, -60, 11, 5, 1, 4], [214, 104, -10, 12, 1, 0, 5], [262, 42, -96, 10, 7, 0, 3], [300, 128, -150, 12, 3, 1, 5], [330, 70, 40, 11, 8, 1, 4], [120, 132, 20, 10, 6, 0, 5], [240, 60, 150, 10, 4, 1, 4], [180, 118, 220, 12, 2, 0, 5],
  // Around the castle, with room for the dive
  [30, 92, 190, 10, 9, 1, 4], [-210, 116, 30, 11, 6, 1, 4], [-250, 82, 190, 10, 3, 0, 4], [-20, 128, 290, 12, 7, 0, 5], [-300, 130, -90, 12, 4, 0, 5], [-226, 76, -190, 10, 5, 1, 4],
];
const farther: Lift[] = [
  [420, 96, -330, 11, 2, 1, 0], [520, 60, -190, 10, 1, 0, 0], [560, 170, -40, 12, 6, 1, 0], [480, 120, 110, 11, 3, 0, 0], [620, 84, 60, 12, 9, 1, 0], [430, 190, -120, 10, 5, 0, 0], [380, 150, 280, 11, 7, 1, 0], [240, 170, -460, 12, 8, 0, 0], [90, 130, -540, 11, 4, 1, 0],
  [-60, 190, -500, 10, 6, 0, 0], [-260, 150, -450, 12, 1, 1, 0], [310, 60, -520, 10, 3, 1, 0], [640, 150, -250, 12, 2, 0, 0], [160, 220, -620, 12, 5, 0, 0], [-480, 170, -250, 11, 9, 0, 0], [-60, 180, 520, 11, 8, 1, 0], [560, 230, 330, 12, 1, 0, 0], [610, 110, 200, 11, 4, 1, 0],
];
const fly = (id: string, list: Lift[], solid: boolean): ObjectDef[] => list.map(([x, y, z, radius, pattern, lit, hover], i) => fix(`${id}${i}`, 'cappa_balloon', [x, y, z], (i * 53) % 360, { radius, pattern, lit: lit === 1, hover, phase: (i * 7) % 60, solid }, { group: 'balloons' }));
const [bx, bz] = CLEAR[2]!, FIELD: XZ = [216, -36];
const balloons: ObjectDef[] = [
  ...fly('balloon', near, true), ...fly('balloon_far', farther, false),
  // One has come down between the chimneys, the next ones are being filled on the plateau
  put('landed', 'cappa_balloon', [bx, bz], 70, { radius: 8, pattern: 4, lit: true }, 0.02), put('standing1', 'cappa_balloon', [FIELD[0], FIELD[1]], 20, { radius: 10, pattern: 3, lit: true }, 0.02), put('standing2', 'cappa_balloon', [FIELD[0] + 34, FIELD[1] - 24], 100, { radius: 9.5, pattern: 8 }, 0.02),
  put('filling1', 'cappa_balloon', [FIELD[0] - 34, FIELD[1] + 26], -60, { radius: 10, pattern: 6, lying: true }, 0.02), put('filling2', 'cappa_balloon', [FIELD[0] + 8, FIELD[1] + 40], -74, { radius: 9.5, pattern: 5, lying: true }, 0.02),
  put('chase1', 'van', [FIELD[0] - 14, FIELD[1] - 12], 35, { paint: 'white', seed: 3 }), put('chase2', 'car', [FIELD[0] + 20, FIELD[1] + 12], 118, { body: 'suv', paint: 'silver', seed: 5 }), put('chase3', 'van', [FIELD[0] - 18, FIELD[1] + 40], 160, { paint: 'sand', seed: 7 }), put('chase4', 'car', [FIELD[0] + 40, FIELD[1] - 4], 210, { body: 'suv', paint: 'green', seed: 9 }),
  put('chase5', 'car', [82, -281], 104, { body: 'suv', paint: 'white', seed: 4 }),
];

// ───────── fields

const fields: ObjectDef[] = FIELDS.flatMap((f, n) => {
  const out: ObjectDef[] = [], c = Math.cos((f.yaw * Math.PI) / 180), s = Math.sin((f.yaw * Math.PI) / 180), vine = f.kind === 'vine';
  for (let v = -f.hz + 1; v <= f.hz - 1; v += f.row) for (let u = -f.hx + 1; u <= f.hx - 1; u += f.step) {
    if (rnd() < (vine ? 0.08 : 0.12)) continue;
    const a = u + (rnd() - 0.5) * (vine ? 0.5 : 1.4), b = v + (rnd() - 0.5) * (vine ? 0.25 : 1.2), at: XZ = [r1(f.x + a * c + b * s), r1(f.z - a * s + b * c)], k = Math.floor(rnd() * 3) + 1;
    out.push(vine ? put(`vine${n}_${out.length}`, 'bush_a', at, Math.round(rnd() * 359), { variant: k, height: 1, season: k === 3 ? 'autumn' : 'summer' }, -0.05, { scale: 0.8 + 0.3 * rnd(), group: 'fields' })
      : put(`apricot${n}_${out.length}`, 'tree_linden', at, Math.round(rnd() * 359), { variant: k, height: 7, season: k === 2 ? 'autumn' : 'summer' }, -0.05, { scale: 0.62 + 0.2 * rnd(), group: 'fields' }));
  }
  return out;
});

// ───────── pilots and gates

const ORANGE = '#f26a1b', INK = '#14181d', WHITE = '#f2f1ec', TEAL = '#1f7f8c', RED = '#c8202f';
const beside = (at: XZ, yaw: number, right: number, ahead: number): XZ => { const a = (yaw * Math.PI) / 180; return [r1(at[0] + Math.cos(a) * right - Math.sin(a) * ahead), r1(at[1] - Math.sin(a) * right - Math.cos(a) * ahead)]; };
const camp = (right: number, ahead: number): XZ => beside(SPAWN, SPAWN_YAW, right, ahead);
const RACE: XZ = [30, -122], VALLEY_HEAD: XZ = [-38, 201], CLIFF: XZ = [CLEAR[1]![0], CLEAR[1]![1]], CLIFF_YAW = facing(29, -35);
const pilots: ObjectDef[] = [
  put('pad', 'pad_launch', SPAWN, SPAWN_YAW, { diameter: 1.4, color: ORANGE, accent: INK }, 0.02), put('van', 'van', camp(-7, -5), SPAWN_YAW + 62, { paint: 'sand', seed: 3 }), put('desk', 'gear_table', camp(-4.4, -1.4), SPAWN_YAW + 70, { width: 1.8, seed: 4 }), put('tent', 'pilot_tent', camp(6.5, -6), SPAWN_YAW + 160, { width: 4, depth: 3, color: ORANGE, accent: WHITE, sponsor: 'airmode' }),
  put('sock', 'wind_sock', camp(9.5, -1), 0, { height: 4.5, size: 1.6 }), put('power', 'race_generator', camp(-10, -2), 20),
  put('race_pad', 'pad_launch', RACE, 0, { diameter: 1.2, color: TEAL, accent: WHITE }, 0.02), put('head_pad', 'pad_launch', VALLEY_HEAD, facing(48, -33), { diameter: 1.2, color: ORANGE, accent: INK }, 0.02), put('cliff_pad', 'pad_launch', CLIFF, CLIFF_YAW, { diameter: 1.2, color: RED, accent: WHITE }, 0.02), put('cliff_desk', 'gear_table', beside(CLIFF, CLIFF_YAW, 3.4, -1), CLIFF_YAW - 80, { width: 1.8, seed: 6 }),
];
const SCHEMES = [[TEAL, WHITE, 'nordprop', 'chevron'], [ORANGE, INK, 'airmode', 'chevron'], [RED, WHITE, 'signal9', 'checker']] as const;
/** Gate on the ground, flown in the direction (dx, dz). */
const gate = (id: string, number: number, at: XZ, dx: number, dz: number, scheme = 0, size: [number, number] = [3.6, 2.6], raise = 0.9): ObjectDef => { const [color, accent, sponsor, design] = SCHEMES[scheme]!; return put(id, 'gate_champ', at, r1(facing(dx, dz)), { width: size[0], height: size[1], raise, number, color, accent, sponsor, design }, 0, { group: 'gates' }); };
const flag = (id: string, at: XZ, yaw: number, scheme = 0, height = 4): ObjectDef => { const [color, accent, sponsor] = SCHEMES[scheme]!; return put(id, 'flag_feather', at, yaw, { height, color, accent, sponsor }, 0, { group: 'gates' }); };
const gates: ObjectDef[] = [
  gate('a1', 1, [29, -142], -2, -24), gate('a3', 3, [21.5, -227], -5, -30), gate('a5', 5, [26, -312], 9, -30), gate('a7', 7, [6, -361], -3, 30), gate('a9', 9, [-21, -264], -8, 30), gate('a11', 11, [-15, -178], 8, 24), gate('a12', 12, [-5, -150], 14, 16),
  flag('a_f1', [31, -365], 20), flag('a_f2', [20, -377], -70), flag('a_f3', [18, -121.4], 60), flag('a_f4', [26, -121.6], -40), flag('a_f5', [-30.4, -214], 180),
  gate('b1', 1, [10, 169], 40, -15, 1, [4.6, 3.4], 1), gate('b2', 2, [41, 155], 20, -17, 1), gate('b3', 3, [44, -9], -3, -22, 1), gate('b6', 6, [24, -252], 9, -26, 1), gate('b7', 7, [70, -293], 30, -5, 1), gate('b8', 8, [140, -282], 30, 14, 1, [4, 2.8]),
  gate('c6', 6, [-16, -80], -2, -30, 2, [4.4, 3], 1.2),
];

/** Opening of the place itself, flown in the direction (dx, dz). */
const point = (pos: Vec3, dx: number, dz: number, w: number, h: number, more: Partial<GateDef> = {}): GateDef => ({ pos, rot: [0, r1(facing(dx, dz)), 0], size: [w, h], kind: 'checkpoint', ...more });
const along = (yaw: number, w: number, h: number, pos: Vec3): GateDef => ({ pos, rot: [0, yaw, 0], size: [w, h], kind: 'checkpoint' });
const window: GateDef = along(FIN.yaw, 7.4, 7.4, [FIN.x + FIN.hole.u, FIN.hole.y - 0.6, FIN.z]), room: GateDef = along(places.houseYaw, 3.3, 3.2, [HOUSE.x, places.houseFloor + 1.95, HOUSE.z]);
const [ta, tb] = [TUNNEL.a, TUNNEL.b], tx = tb[0] - ta[0], tz = tb[2] - ta[2], shaft = (t: number, up = 2.4): Vec3 => [r1(ta[0] + tx * t), r1(ta[1] + (tb[1] - ta[1]) * t + up), r1(ta[2] + tz * t)];
const [hall] = places.halls as [number, number, number, number, number, number, number][], [hx, hy, hz, hyaw] = hall!, through = (s: number, up = 3): Vec3 => { const a = (hyaw * Math.PI) / 180; return [r1(hx - Math.sin(a) * s), r1(hy + up), r1(hz - Math.cos(a) * s)]; };

const courses: CourseDef[] = [
  {
    id: 'peri', name: L('Fairy chimney slalom', 'Peribacası slalomu'), kind: 'race', laps: 3, drone: 'race-5', medals: { bronze: 119, silver: 89.5, gold: 74, author: 66 },
    gates: [{ object: 'a1' }, window, { object: 'a3' }, point([15.5, 2.6, -275], -1, -30, 7, 6), { object: 'a5' }, point([39.6, 1.4, -358.6], -5, -20, 7.5, 6), { object: 'a7' }, point([-1, 2.6, -309], -6, 30, 9, 6), { object: 'a9' }, point([-30, 3.2, -214], 0, 30, 6, 6), { object: 'a11' }, { object: 'a12' }],
    line: [[41, 1.2, -344], [31, 0.9, -376], [21, 1, -383], [10, 1, -376], [-21, 3, -195], [5, 2.6, -138], [11, 2.6, -119], [21, 2.6, -112], [30, 2.6, -122]],
  },
  {
    id: 'guvercin', name: L('Down Pigeon valley', 'Güvercinlik’ten aşağı'), kind: 'sprint', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 46, silver: 34.5, gold: 28.4, author: 25.4 },
    gates: [{ object: 'b1' }, { object: 'b2' }, along(facing(tx, tz), 3.8, 3.8, shaft(0.04)), along(facing(tx, tz), 3.8, 3.8, shaft(0.96)), { object: 'b3' }, room, window, { object: 'b6' }, { object: 'b7' }, { object: 'b8', kind: 'finish' }],
    line: [[-14, 12.8, 185], [-1, 12, 175.5], [26, 9.6, 163], [52, 9.2, 139], [57, 9.8, 124], shaft(0.5), [38.6, 1.6, -32], [33, 1.9, -54], [26, 2.5, -81.5], [26, 5.5, -104], [28.5, 9.6, -136], [21.5, 6, -227], [38, 2, -277], [104, 3, -297]],
  },
  {
    id: 'kale', name: L('Castle dive', 'Kale dalışı'), kind: 'freestyle_line', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 62.5, silver: 47, gold: 38.9, author: 34.8 },
    gates: [
      point([-40, 78, -50], 30, -21, 13, 12), point([CASTLE.x + 12, 120, CASTLE.z + 2], -30, 2, 18, 12), { pos: [-152, 84, 142], rot: [-90, 0, 0], size: [16, 16], kind: 'dive' }, along(hyaw, 5.4, 4.8, through(-40)), along(hyaw, 5.4, 4.8, through(42)),
      point([-13, 15, -36], -4, -30, 12, 10), { object: 'c6', kind: 'finish' },
    ],
    line: [[-78, 54, -20], [-4, 93, -64], [20, 104, -30], [14, 114, 40], [-24, 120, 100], [-128, 117, 124], [-150, 66, 162], [-128, 63, 196], [-84, 66, 208], [-46, 70, 180], through(0), [-100, 70, 44], [-92, 64, 18], [-66, 55, 8], [-34, 42, 9], [-12, 27, 0]],
  },
];

// ───────── what grows and lies around

const bed: [number, number][] = VALLEY.map(([x, z]) => [x, z]), three = [1, 2, 3];
const exclude = [...CLEAR.map(([x, z, r]) => ({ x, z, r })), { x: RACE[0], z: RACE[1], r: 7 }, { x: VALLEY_HEAD[0], z: VALLEY_HEAD[1], r: 7 }, { x: FIELD[0], z: FIELD[1], r: 62 }, ...FIELDS.map((f) => ({ x: f.x, z: f.z, r: f.hx + 1 })), { x: CASTLE.x, z: CASTLE.z, r: 56 }];
/** Nothing grows in the carved rooms or right in front of their doors. */
const rooms = [{ x: CHURCH.x, z: CHURCH.z, r: 20 }, { x: CHURCH.x + 20, z: CHURCH.z - 4, r: 12 }, { x: CHURCH.x + 34, z: CHURCH.z - 7, r: 10 }, { x: CHURCH.x + 47, z: CHURCH.z - 11, r: 8 }, { x: HOUSE.x, z: HOUSE.z, r: 17 }, { x: HOTEL.x, z: HOTEL.z, r: 25 }];
/** The line of the race through the stream bed stays open. */
const lanes = [...LANES, [-29.5, -227] as XZ].map(([x, z]) => ({ x, z, r: 7.5 }));
const scatter: ScatterDef[] = [
  // Poplars and willows of the stream bed, yellow ones among them
  { items: three.map((variant) => ({ prefab: 'tree_poplar', weight: 3 - variant * 0.6, params: { variant, height: 14, season: variant === 2 ? 'autumn' : 'summer' } })), count: 120, seed: 11, area: { shape: 'path', points: bed, width: 46 }, height: [-4, 14], slope_max: 16, min_distance: 3, cluster: 0.8, scale: [0.6, 1.25], exclude: [...exclude, ...rooms, ...lanes] },
  // Wild apricots, plums and olives on the terraces of the gardens
  { items: three.map((variant) => ({ prefab: 'tree_linden', params: { variant, height: 7, season: variant === 2 ? 'autumn' : 'summer' } })), count: 190, seed: 13, area: { shape: 'path', points: bed, width: 70 }, height: [-4, 16], slope_max: 22, min_distance: 4.5, cluster: 0.55, scale: [0.5, 0.95], exclude: [...exclude, ...rooms, ...lanes] },
  { items: three.map((variant) => ({ prefab: 'tree_linden', params: { variant, height: 7, season: variant === 2 ? 'autumn' : 'summer' } })), count: 260, seed: 17, area: { shape: 'circle', x: 0, z: 0, r: 440 }, height: [14, 60], slope_max: 14, min_distance: 6, cluster: 0.75, scale: [0.5, 0.95], exclude },
  { items: three.map((variant) => ({ prefab: 'tree_poplar', params: { variant, height: 14, season: variant === 2 ? 'autumn' : 'summer' } })), count: 60, seed: 19, area: { shape: 'circle', x: -96, z: 118, r: 170 }, height: [22, 60], slope_max: 16, min_distance: 5, cluster: 0.7, scale: [0.5, 0.9], exclude: [...exclude, { x: CLIFF[0], z: CLIFF[1] - 20, r: 24 }] },
  // Copses and scrub in the hollows of the plateau, seen from the air as dark threads
  ...FAR.map((f, i): ScatterDef => ({ items: [...three.map((variant) => ({ prefab: 'tree_linden', weight: 2, params: { variant, height: 7, season: variant === 2 ? 'autumn' : 'summer' } })), ...three.map((variant) => ({ prefab: 'tree_poplar', params: { variant, height: 12, season: 'summer' } }))], count: 26, seed: 61 + i, area: { shape: 'path', points: f.map(([x, z]) => [x, z] as [number, number]), width: 26 }, slope_max: 24, min_distance: 4, cluster: 0.9, scale: [0.55, 1], exclude })),
  // Thorn and dry scrub
  { items: [...three.map((variant) => ({ prefab: 'bush_dry', weight: 2, params: { variant, height: 0.9 } })), ...three.map((variant) => ({ prefab: 'bush_a', params: { variant, height: 1.4, season: variant === 3 ? 'autumn' : 'summer' } }))], count: 560, seed: 23, area: { shape: 'path', points: bed, width: 92 }, height: [-4, 16], slope_max: 34, min_distance: 1.6, cluster: 0.7, scale: [0.6, 1.4], exclude: [...exclude.slice(0, 5), ...rooms, { x: 19.2, z: -289.8, r: 3.5 }, { x: -26, z: -240, r: 2 }, { x: 51.5, z: -286, r: 2 }] },
  { items: three.map((variant) => ({ prefab: 'bush_dry', params: { variant, height: 0.8 } })), count: 640, seed: 29, area: { shape: 'circle', x: 0, z: 0, r: 430 }, height: [14, 60], slope_max: 24, min_distance: 2, cluster: 0.6, scale: [0.6, 1.5], exclude },
  // Blocks that fell from the hats and the rims
  { items: [1, 2, 3].map((variant) => ({ prefab: 'cappa_blocks', params: { variant, size: 0.9 + variant * 0.35, count: 2 + variant * 2 } })), count: 50, seed: 31, area: { shape: 'path', points: bed, width: 96 }, height: [-4, 16], slope_max: 40, min_distance: 4, cluster: 0.5, scale: [0.6, 1.5], sink: 0.35, align: 0.4, exclude: [...exclude.slice(0, 5), ...rooms, ...lanes] },
];

const spot = (en: string, tr: string, pos: Vec3, to: Vec3): NonNullable<MapDef['spots']>[number] => ({ name: L(en, tr), pos, yaw: r1(facing(to[0] - pos[0], to[2] - pos[2])), pitch: r1((Math.atan2(to[1] - pos[1], Math.hypot(to[0] - pos[0], to[2] - pos[2])) * 180) / Math.PI) });

const map: MapDef = {
  version: 1, id: 'cappadocia', name: L('Cappadocia', 'Kapadokya'), author: 'AIRMODE',
  blurb: L('Dawn over Göreme and Uçhisar, dozens of balloons in the air. Slalom the fairy chimneys, shoot rooms carved into tuff and dive the rock castle. The painted dovecotes in the walls were cut for the droppings: for centuries they fed the vineyards.', 'Göreme ile Uçhisar arasında gün doğuyor, gökyüzü balon dolu. Peribacalarının arasında slalom at, tüfe oyulmuş odalardan geç, Uçhisar Kalesi’nden aşağı dal. Duvarlardaki boyalı güvercinlikler gübresi için oyulmuş: bağlar yüzyıllarca onunla beslendi.'),
  category: 'freestyle', scale: 'large', difficulty: 3, tags: ['turkiye', 'canyon', 'landmark', 'dawn', 'dive', 'gaps', 'surf', 'race'], drone: 'vanta-5-freestyle',
  env: {
    sky: 'dawn', sky_rotation: 10, exposure: 0.2, floodlight: { azimuth: SUN.azimuth, elevation: SUN.elevation, lux: 760, radius: 4000, color: '#ffc99a', glow: 1.5 },
    fog: { density: 0.0051, height_falloff: 0.075, base_y: -2 }, grade: { contrast: 1.1, saturation: 1.1 }, bloom: 1,
    wind: { x: -1.2, z: -0.7, turbulence: 0.14, gust: 0.25 }, temperature_c: 9, ambience: ['wind', 'meadow'],
  },
  terrain: {
    size: SIZE, resolution: 1025, horizon: 'plains', grass: { density: 0.5, height: 0.2, dry: 0.75 }, sculpt, paint,
    ops: [
      { op: 'flat', height: 22 }, { op: 'fbm', amp: 7, freq: 0.003, octaves: 4, seed: 5, gain: 0.45 }, { op: 'canyon', path: bed, width: 150, depth: 23, wall: 0.7, floor_width: 90, noise: 0.4 },
      // Inside the square the sculpted heights are the whole truth
      { op: 'mask_rect', x: 0, z: 0, hx: SIZE / 2, hz: SIZE / 2, falloff: 0.01, target: 0 },
    ],
    layers: [
      { texture: 'withered_grass', albedo: '#94855c', grass: 0.7, cover: 'dry' },
      { texture: 'sand_01', scale: 5.5, slope: [20, 32, 90, 91], noise: 0.5, albedo: '#cdb898', material: 'rock' },
      { texture: 'sand_01', scale: 4, mask: 'paint1', noise: 0.5, albedo: '#c6b190', material: 'sand' },
      { texture: 'dirt_floor', mask: 'paint2', noise: 0.5, albedo: '#8d7352', material: 'dirt', grass: 0.08, cover: 'dry' },
      { texture: 'leafy_grass', mask: 'paint3', noise: 0.6, albedo: '#6d6c3c', grass: 0.9, cover: 'meadow' },
      { texture: 'sand_01', scale: 3, mask: 'paint0', noise: 0.35, albedo: '#d2c0a0', material: 'dirt' },
    ],
  },
  objects: [...stone, ...fallen, ...horizon, ...dovecotes, ...village, ...hotel, ...balloons, ...fields, ...pilots, ...gates],
  scatter,
  spawns: [
    { pos: [SPAWN[0], 0.08, SPAWN[1]], yaw: r1(SPAWN_YAW), snap: true }, { pos: [RACE[0], 0.08, RACE[1]], yaw: 0, snap: true }, { pos: [VALLEY_HEAD[0], 0.08, VALLEY_HEAD[1]], yaw: r1(facing(48, -33)), snap: true }, { pos: [CLIFF[0], 0.08, CLIFF[1]], yaw: r1(CLIFF_YAW), snap: true },
  ],
  courses,
  spots: [
    spot('Uçhisar castle', 'Uçhisar Kalesi', [26, 62, 40], [CASTLE.x, 78, CASTLE.z]), spot('Pigeon valley', 'Güvercinlik Vadisi', [-26, 24, 196], [40, 16, 146]), spot('Rock church', 'Kaya kilisesi', [2, 7, -133], [-40, 6.5, -123]), spot('Cave hotel terrace', 'Mağara otel terası', [-4, 18, -44], [-32, 13, -22]),
    spot('Chimney house', 'Oyma ev', [36, 5, -40], [30, 5, -66]), spot('Rock window', 'Kaya pencere', [32, 9, -138], [27, 11, -166]), spot('Love valley', 'Aşk Vadisi', [2, 14, -186], [-6, 14, -230]), spot('Balloon field', 'Balon kalkış alanı', [168, 30, -62], [220, 24, -20]),
  ],
  bounds: LIMIT,
  probe: { min: [-60, -2, -150], max: [66, 40, 120], cell: 6 },
  thumb: { pos: [-6, 24, -160], yaw: 165.1, pitch: 4.6, fov: 66 },
};
export default map;
