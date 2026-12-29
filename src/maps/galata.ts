// Galata: blue hour around the tower of 1348. The lanes fall from its square to the Golden Horn, the old city lies across the water.
// The drawing with its sources is in galata/plan.ts, everything built is in galata/tower, houses, street and water.
import { L } from '../core/i18n';
import type { CourseDef, GateDef, MapDef, ObjectDef, PrefabParams, Vec3 } from '../core/types';
import { paint, sculpt } from './galata/ground';
import { BRIDGE, facing, ground, layout, loc, type Lot, MOSQUE, onBridge, onLot, over, RES, seeded, SHORE, SIZE, STAIRS, START_LOT, STREETS, street, TOWER, type XZ } from './galata/plan';
import { eave, ivySide } from './galata/houses';
import { RUBBLE } from './galata/tower';
import './galata/prefabs';
import './konak/prefabs';
import './rooftops/prefabs';

const INK = '#1c1f24', AMBER = '#e08a2c';
const fix = (id: string, prefab: string, pos: Vec3, yaw = 0, params?: PrefabParams, more?: Partial<ObjectDef>): ObjectDef => ({ id, prefab, pos, rot: [0, yaw, 0], ...(params ? { params } : {}), ...more });
/** On the ground at a place measured from the tower. */
const put = (id: string, prefab: string, x: number, z: number, yaw = 0, params?: PrefabParams, y = 0): ObjectDef => fix(id, prefab, over(loc(x, z), y), yaw, params);
const round = (v: number, s: number): number => Math.round(v / s) * s;

// ───────── houses

const { lots, rows } = layout(), r = seeded(77);
const STYLES = ['levant', 'classic', 'levant', 'brick', 'classic', 'levant', 'plain', 'bank'];
const floorsOf = new Map<Lot, number>();
/** Height of a roof edge. */
const top = (l: Lot): number => ground(l.x, l.z) + 0.15 + eave(floorsOf.get(l)!);
/** Is the side wall g (1 right, -1 left) of a plot covered by houses next to it? */
const hidden = (l: Lot, g: number, t: number): boolean => { const p = onLot(l, g * (l.w / 2 + 0.7), t * l.d); return lots.some((o) => { if (o === l) return false; const a = (o.yaw * Math.PI) / 180, x = p[0] - o.x, z = p[1] - o.z, u = x * Math.cos(a) - z * Math.sin(a), v = -(x * Math.sin(a) + z * Math.cos(a)); return Math.abs(u) < o.w / 2 && v > 0 && v < o.d; }); };
const covered = (l: Lot, g: number): boolean => [0.12, 0.5, 0.88].every((t) => hidden(l, g, t));
/** Side walls the lanes see get windows and a corner shop (1 left, 2 right), and where nothing stands beside them at all a bay window (+4, +8). */
const open = (l: Lot): number => [-1, 1].reduce((m, g, i) => m + (hidden(l, g, 0.12) ? 0 : (1 << i) + ([0.5, 0.88].some((t) => hidden(l, g, t)) ? 0 : 4 << i)), 0);
const houses: ObjectDef[] = lots.map((l, i) => {
  const near = Math.hypot(l.x - TOWER[0], l.z - TOWER[1]) < 60, k = Math.floor(r() * 8), q = r(), v = Math.floor(r() * 3);
  const floors = l.fixed === 'start' ? 5 : l.fixed ? 5 : near ? 4 + Math.floor(q * 2) : 4 + Math.floor(q * 2.6), style = l.fixed === 'start' ? 'classic' : l.fixed || (l.street === 'bankalar' && k % 2) ? 'bank' : STYLES[k]!;
  floorsOf.set(l, floors);
  const roof = l.fixed === 'start' ? 'cafe' : l.fixed ? 'terrace' : r() < 0.62 ? 'tile' : 'terrace';
  return fix(`h${i}`, 'gl_house', [l.x, ground(l.x, l.z) + 0.15, l.z], l.yaw, { width: round(l.w, 0.5), depth: l.d, floors, style, roof, paint: 1 + ((k * 3 + v * 2 + (roof === 'tile' ? 1 : 0)) % 8), clear: l.run, lit: 0.5, seed: 1 + v, look: i + 1, ...(near || l.fixed?.startsWith('bank') || Math.hypot(l.x - TOWER[0], l.z - TOWER[1] - 40) < 110 ? { open: open(l) } : {}), ...(ivySide(1 + v, floors) && covered(l, ivySide(1 + v, floors)) ? { ivy: false } : {}) });
});
const town: ObjectDef[] = rows.map((l, i) => { const a = onLot(l, -l.w / 2, 0), b = onLot(l, l.w / 2, 0); return fix(`r${i}`, 'gl_row', [l.x, Math.min(ground(l.x, l.z), (ground(...a) + ground(...b)) / 2) + 0.1, l.z], l.yaw, { length: round(l.w, 0.5), depth: l.d, seed: 1 + (i % 7) }); });

// ───────── the tower, its square, the start

const [tx, tz] = TOWER, SQ = ground(tx + 9, tz + 2), DECK = top(lots[0]!) + 0.13, roofPt = (u: number, v: number, up = 0): Vec3 => { const p = onLot(START_LOT, u, v); return [p[0], DECK + up, p[1]]; };
const START = roofPt(2.2, 1.5, 1), START_YAW = facing(-6, 63);
const landmark: ObjectDef[] = [
  fix('tower', 'gl_tower', [tx, SQ - 0.04, tz]), ...Array.from({ length: RUBBLE + 1 }, (_, part) => fix(`stones${part}`, 'gl_stones', [tx, SQ - 0.04, tz], 0, { part })),
  fix('fountain', 'gl_fountain', over(loc(44, -27.2), 0), -24),
  put('cafe1', 'gl_cafe', 33, 9.6, 14, { tables: 5, seed: 1 }), put('cafe2', 'gl_cafe', 47.4, -4, -84, { tables: 4, seed: 2 }), put('cafe3', 'gl_cafe', 6, -27.6, 2, { tables: 4, seed: 3 }),
  put('simit', 'gl_simit', 21.5, 10.5, 200), put('bench1', 'bench', 12.5, 11, 40, { kind: 'park' }), put('bench2', 'bench', 40, -13, -90, { kind: 'park' }), put('bench3', 'bench', 40, -9, -90, { kind: 'park' }),
  put('lamp1', 'gl_lantern', 14, -19, 0, { height: 4.4, arms: 3 }), put('lamp2', 'gl_lantern', 36, 3.5, 0, { height: 4.4, arms: 3 }), put('lamp3', 'gl_lantern', 42.5, -20, 0, { height: 4.4, arms: 3 }), put('lamp4', 'gl_lantern', 15, 14.5, 0, { height: 4.4, arms: 3 }), put('lamp5', 'gl_lantern', -9.5, 9, 0, { height: 4.4, arms: 3 }),
  put('tree1', 'tree_linden', 26.5, 8, 30, { height: 11 }), put('tree2', 'tree_linden', 45, 1.5, 100, { height: 9 }), put('tree3', 'tree_linden', 37, -26, 200, { height: 9.5 }),
  ...([[11.4, 5, 1], [21, 12, 2], [41, -14.6, 3], [33, 7, 4], [-7.5, -11.5, 2]] as const).map(([x, z, seed], i) => put(`cat${i}`, 'gl_cat', x, z, 40 + i * 77, { seed }, 0.01)),
  fix('mosque', 'gl_mescit', over(MOSQUE, 0.1), 60, { lit: 0.8 }), put('m_tree', 'tree_linden', -20, 54, 0, { height: 10 }),
  // The terrace of the pilot: one floor of a café that is closed today
  fix('pad', 'pad_launch', [START[0], START[1], START[2]], START_YAW, { diameter: 1.1, color: AMBER, accent: INK }),
  fix('stage', 'gl_stage', roofPt(2.2, 2.0), 180), fix('t_lamp1', 'gl_lantern', roofPt(-6.7, 0.9), 0, { height: 3 }), fix('t_lamp2', 'gl_lantern', roofPt(6.7, 0.9), 0, { height: 3 }),
  ...[-6.9, 6.9].map((u, i) => fix(`t_bulbs${i}`, 'gl_bulbs', roofPt(u, 6.9, 2.95), 90, { length: 11.6, sag: 0.35 })), ...[-6.9, 6.9].map((u, i) => fix(`t_lampb${i}`, 'gl_lantern', roofPt(u, 12.8), 0, { height: 3 })),
  fix('gear', 'gear_table', roofPt(-5.6, 10.6), 60, { seed: 4 }), fix('t_cafe', 'gl_cafe', roofPt(-4.4, 3.4), 0, { tables: 2, parasol: false, seed: 2 }), fix('t_cat', 'gl_cat', roofPt(5.4, 3.0), 190, { seed: 1 }),
  ...[-6.7, 6.7].map((u, i) => fix(`t_plant${i}`, 'planter', roofPt(u, i ? 8.5 : 7), 90, { kind: 'long', count: 2 })),
];

// ───────── lanes

/** Point on a street with its direction, by the distance from its beginning. */
const along = (id: string, s: number): { p: XZ; yaw: number; half: number } => { const l = STREETS.find((q) => q.id === id)!; let k = 0; for (; k + 2 < l.pts.length; k++) { const d = Math.hypot(l.pts[k + 1]![0] - l.pts[k]![0], l.pts[k + 1]![1] - l.pts[k]![1]); if (s <= d) break; s -= d; } const a = l.pts[k]!, b = l.pts[k + 1]!, d = Math.hypot(b[0] - a[0], b[1] - a[1]); return { p: [a[0] + ((b[0] - a[0]) * s) / d, a[1] + ((b[1] - a[1]) * s) / d], yaw: facing(b[0] - a[0], b[1] - a[1]), half: l.half }; };
const across = (id: string, lane: string, s: number, prefab: string, up: number, extra: PrefabParams = {}): ObjectDef => { const q = along(lane, s); return fix(id, prefab, over(q.p, up), q.yaw, { length: Math.round((q.half * 2 + 0.7) * 10) / 10, ...extra }); };
/** Beside a lane, s metres along it and off metres from its middle (+ to the right going down). `inward`: fronts of props turn to the middle, people to the wall. */
const by = (lane: string, s: number, off: number): { p: XZ; yaw: number; inward: number } => { const a = along(lane, s), c = along(lane, s + 0.6), dx = c.p[0] - a.p[0], dz = c.p[1] - a.p[1], L = Math.hypot(dx, dz) || 1, rx = -dz / L, rz = dx / L, g = Math.sign(off) || 1; return { p: [a.p[0] + rx * off, a.p[1] + rz * off], yaw: facing(dx, dz), inward: facing(rx * g, rz * g) }; };
const at = (id: string, prefab: string, lane: string, s: number, off: number, params?: PrefabParams, turn = 0): ObjectDef => { const q = by(lane, s, off); return fix(id, prefab, over(q.p, 0), q.inward + turn, params); };
const who = (id: string, lane: string, s: number, off: number, look: number, pose: 'stand' | 'walk' | 'phone', turn = 0): ObjectDef => { const q = by(lane, s, off); return fix(id, 'kk_person', over(q.p, 0), (pose === 'walk' ? q.yaw : q.inward) + turn, { look, pose }); };
/** Life in the lanes, against the walls and clear of the line the race flies down Camekan (it keeps to the west side between 40 and 75 m and to the east beyond 100 m). */
const life: ObjectDef[] = [
  at('c_menu1', 'gl_menu', 'camekan', 33, -2.75, { seed: 1 }), fix('c_cafe1', 'gl_cafe', over(by('camekan', 37, -1.95).p, 0), by('camekan', 37, -1.95).yaw + 90, { tables: 2, parasol: false, seed: 2 }), who('c_p1', 'camekan', 43, -2.4, 3, 'stand', 20), who('c_p2', 'camekan', 43.6, -2.1, 8, 'stand', -150),
  at('c_sc1', 'gl_scooter', 'camekan', 50, -2.6, { seed: 1 }, 90), at('c_stall1', 'gl_stall', 'camekan', 57, -2.75, { kind: 1 }), who('c_p3', 'camekan', 56.4, -1.6, 13, 'phone', 30), at('c_bin1', 'bin', 'camekan', 63, -2.9, { kind: 'street' }),
  fix('c_cafe2', 'gl_cafe', over(by('camekan', 70, -1.95).p, 0), by('camekan', 70, -1.95).yaw + 90, { tables: 2, parasol: false, seed: 3 }), at('c_menu2', 'gl_menu', 'camekan', 66, -2.75, { seed: 2 }), at('c_sc2', 'gl_scooter', 'camekan', 76, -2.6, { seed: 4 }, 90),
  at('c_sc3', 'gl_scooter', 'camekan', 81, 2.6, { seed: 2 }, -90), at('c_menu3', 'gl_menu', 'camekan', 84, 2.75, { seed: 3 }), who('c_p4', 'camekan', 87, 2.3, 6, 'stand', -30), who('c_p5', 'camekan', 87.7, 2.0, 11, 'stand', 160), who('c_p6', 'camekan', 91, 1.7, 4, 'walk'),
  at('c_stall2', 'gl_stall', 'camekan', 95, 2.75, { kind: 0 }), who('c_p7', 'camekan', 95.5, 1.6, 15, 'phone', 200), who('c_p8', 'camekan', 98.6, 2.2, 2, 'stand', 40), at('c_bin2', 'bin', 'camekan', 102, 2.9, { kind: 'street' }),
  at('c_menu4', 'gl_menu', 'camekan', 107, 2.75, { seed: 4 }), fix('c_cafe3', 'gl_cafe', over(by('camekan', 112, 1.95).p, 0), by('camekan', 112, 1.95).yaw - 90, { tables: 2, parasol: false, seed: 1 }), at('c_bin3', 'bin', 'camekan', 118, 2.9, { kind: 'street' }), at('c_sc4', 'gl_scooter', 'camekan', 122, 2.6, { seed: 5 }, -90),
  // Around the tower: boards beside the cafés, a stall of glass beads, scooters and shoppers along the row to the north
  put('q_menu1', 'gl_menu', 30.2, 12.6, 200, { seed: 3 }), put('q_menu2', 'gl_menu', 45.2, -7.6, 100, { seed: 1 }), put('q_menu3', 'gl_menu', 9.4, -30, 190, { seed: 4 }),
  put('q_stall', 'gl_stall', 18.5, 16.5, 215, { kind: 2 }), put('q_seller', 'kk_person', 18.9, 17.6, 35, { look: 5, pose: 'stand' }), put('q_buyer', 'kk_person', 17.8, 15.3, 215, { look: 10, pose: 'phone' }),
  put('q_sc1', 'gl_scooter', 2.2, -33.6, 84, { seed: 3 }), put('q_sc2', 'gl_scooter', 4.0, -33.8, 96, { seed: 6 }), put('q_bin1', 'bin', 36.6, 6.4, 0, { kind: 'street' }), put('q_bin2', 'bin', 13, -33.4, 0, { kind: 'street' }),
  put('q_p1', 'kk_person', 10.4, -35.4, -4, { look: 1, pose: 'stand' }), put('q_p2', 'kk_person', 11.3, -35.0, 170, { look: 12, pose: 'stand' }), put('q_p3', 'kk_person', 22.4, -35.2, -6, { look: 7, pose: 'phone' }), put('q_p4', 'kk_person', -12, 13.4, 120, { look: 14, pose: 'walk' }), put('q_p5', 'kk_person', 26, 21, 200, { look: 9, pose: 'walk' }),
];
const lanes: ObjectDef[] = [
  ...[26, 40, 54, 68, 82, 96, 110].map((s, i) => across(`bulbs${i}`, 'camekan', s, 'gl_bulbs', 7.2 + (i % 2) * 0.5, { sag: 0.5 })),
  ...[33, 61, 89, 117].map((s, i) => across(`wash${i}`, 'camekan', s, 'gl_washing', 9.4 + (i % 2) * 1.1, { seed: i + 1 })),
  ...[[14, 'gl_bulbs'], [30, 'gl_washing'], [46, 'gl_bulbs'], [66, 'gl_washing'], [84, 'gl_bulbs']].map(([s, p], i) => across(`hen${i}`, 'hendek', s as number, p as string, 8.6 + (i % 2), p === 'gl_washing' ? { seed: i + 3 } : { sag: 0.6 })),
  ...[[60, 'gl_washing'], [78, 'gl_bulbs'], [128, 'gl_washing']].map(([s, p], i) => across(`dede${i}`, 'galipdede', s as number, p as string, 9 + (i % 2), p === 'gl_washing' ? { seed: i + 5 } : {})),
  ...[10, 24, 44, 58].map((s, i) => across(`yuk${i}`, 'yuksek', s, i % 2 ? 'gl_washing' : 'gl_bulbs', 8.4, i % 2 ? { seed: i + 2 } : {})),
  ...[12, 28].map((s, i) => across(`bil${i}`, 'billur', s, 'gl_bulbs', 7.4)), ...[20, 44].map((s, i) => across(`cam${i}`, 'camii', s, i ? 'gl_bulbs' : 'gl_washing', 8.2)),
  // Pots beside the doors
  ...lots.filter((l, i) => i % 3 !== 1 && !l.fixed && Math.hypot(l.x - tx - 8, l.z - tz - 40) < 95).map((l, i) => { const p = onLot(l, (i % 2 ? 0.2 : -0.3) * l.w, -0.06); return fix(`pots${i}`, 'gl_doorside', [p[0], ground(...p), p[1]], l.yaw, { seed: 1 + (i % 9) }); }),
  // Lanterns on every other house of the lanes near the tower
  ...lots.filter((l, i) => i % 2 === 0 && !l.fixed && Math.hypot(l.x - tx, l.z - tz - 40) < 125).map((l, i) => { const p = onLot(l, l.w / 2 - 0.25, -0.04); return fix(`wall${i}`, 'gl_lantern', [p[0], ground(...p), p[1]], l.yaw, { wall: true, height: 3.4 }); }),
];
const lower: ObjectDef[] = [
  fix('stairs', 'gl_kamondo', [loc(STAIRS.x, 0)[0], STAIRS.y0 + 0.02, loc(0, STAIRS.foot)[1]]),
  put('s_tree1', 'tree_linden', 7.6, 146.4, 20, { height: 8 }), put('taxi1', 'car', 27, 178.4, 91, { body: 'sedan', paint: 'graphite', seed: 2 }), put('car1', 'car', 34, 178.2, 90, { body: 'hatch', paint: 'white', seed: 4 }), put('car2', 'car', -18, 175.6, 72, { body: 'hatch', paint: 'red', seed: 6 }),
  ...[-60, -32, -8, 38, 62].map((x, i) => { const p = loc(x, 160), s = [...Array(40).keys()].map((k) => p[1] + k * 0.5).find((z) => street(p[0], z).bit?.street.id === 'bankalar' && street(p[0], z).d < -0.6) ?? p[1]; return fix(`bl${i}`, 'gl_lantern', over([p[0], s], 0), 0, { height: 5, arms: 2 }); }),
  // Karaköy: the shore road, the quay, the pier hall
  fix('flow1', 'rt_traffic', [loc(-150, 0)[0], 2.46, loc(0, 211)[1]], -90, { length: 252, count: 13, speed: 8, seed: 5, buses: 0.12 }), fix('flow2', 'rt_traffic', [loc(102, 0)[0], 2.46, loc(0, 207.6)[1]], 90, { length: 252, count: 12, speed: 7, seed: 9, buses: 0.1 }),
  ...Array.from({ length: 10 }, (_, i) => fix(`quay${i}`, 'gl_quay', [-270 + i * 60, 0, loc(0, SHORE)[1]], 0, { length: 60 })),
  put('pierhall', 'gl_pierhall', -58, 235.6, 0, undefined, -0.04), put('q_simit', 'gl_simit', -30, 226, 160), put('q_cafe1', 'gl_cafe', -8, 236, 0, { tables: 6, seed: 4 }), put('q_cafe2', 'gl_cafe', 82, 236, 0, { tables: 6, seed: 5 }),
  ...[-130, -100, -76, -34, -14, 76, 100, 130].map((x, i) => put(`ql${i}`, 'gl_lantern', x, 239, 90, { height: 5.4, arms: 2 })),
  ...[-140, -118, -92, -20, 6, 92, 116, 140].map((x, i) => put(`qt${i}`, i % 3 ? 'tree_linden' : 'tree_linden', x, 226, i * 57, { height: 9 + (i % 3) })),
  ...[-24, -2, 84].map((x, i) => put(`qb${i}`, 'bench', x, 240, 0, { kind: 'park' })), put('q_cat', 'gl_cat', -22.8, 239, 30, { seed: 3 }), put('q_cat2', 'gl_cat', 8, 237.6, 200, { seed: 2 }),
  fix('bridge', 'gl_bridge', [BRIDGE.from[0], 0, BRIDGE.from[1]], facing(onBridge(1)[0] - BRIDGE.from[0], onBridge(1)[1] - BRIDGE.from[1]), { length: BRIDGE.length }),
  fix('ferry1', 'gl_ferry', [loc(-58, 0)[0], 0, loc(0, SHORE + 6.6)[1]], 90, { length: 48, seed: 1 }), fix('ferry2', 'gl_ferry', [190, 0, 250], 0, { length: 50, circle: 74, seed: 3 }), fix('ferry3', 'gl_ferry', [-215, 0, 236], 0, { length: 46, circle: 60, seed: 5 }),
  fix('boat1', 'fishing_boat', [loc(92, 0)[0], 0, loc(0, SHORE + 3.2)[1]], 90, { length: 9, color: 'blue', lit: 1, seed: 2 }), fix('boat2', 'fishing_boat', [loc(108, 0)[0], 0, loc(0, SHORE + 3.4)[1]], 92, { length: 10, color: 'red', lit: 1, seed: 5 }),
  fix('oldcity', 'gl_oldcity', [0, 0, 0]),
  fix('gulls1', 'gl_gulls', [tx + 6, SQ + 58, tz + 8], 0, { count: 6, radius: 24, seed: 1 }), fix('gulls2', 'gl_gulls', [loc(-30, 0)[0], 17, loc(0, 262)[1]], 0, { count: 9, radius: 20, seed: 2 }), fix('gulls3', 'gl_gulls', [...onBridge(120, -40).slice(0, 1), 16, onBridge(120, -40)[1]] as Vec3, 0, { count: 7, radius: 22, seed: 3 }),
];

// ───────── gates: light frames of the town, on open ground

const gate = (id: string, x: number, z: number, dx: number, dz: number, p: PrefabParams = {}): ObjectDef => put(id, 'gl_frame', x, z, facing(dx, dz), { width: 5.6, height: 3.6, raise: 0.9, ...p });
const gates: ObjectDef[] = [gate('g_square', 31, -13, -31, -7, { width: 6.4, height: 3.8 }), gate('g_hendek', -41, -43, -26, -32, { width: 5.4 }), gate('g_dede', 62.6, -17, 7, 37, { width: 5 }), gate('g_quay', -6, 224, -4, 30, { width: 6.4, height: 3.8 })];

/** Free checkpoint: place from the tower, height above the ground or, with `abs`, above the sea. */
const free = (x: number, z: number, up: number, dx: number, dz: number, w: number, h: number, abs = false, more: Partial<GateDef> = {}): GateDef => { const p = loc(x, z); return { pos: [p[0], up + (abs ? 0 : ground(...p)), p[1]], rot: [0, facing(dx, dz), 0], size: [w, h], kind: 'checkpoint', ...more }; };
const kule: CourseDef = {
  id: 'kule', name: L('Tower circuit', 'Kule turu'), kind: 'race', laps: 3, drone: 'race-5', medals: { bronze: 55.5, silver: 41.5, gold: 34.5, author: 30.8 },
  gates: [{ object: 'g_square' }, { object: 'g_hendek' }, free(-34, -88, 66, 20, -16, 16, 12, true), free(12, -98, 68, 30, 2, 16, 12, true), { object: 'g_dede' }],
};
const inis: CourseDef = {
  id: 'inis', name: L('Down to the Horn', 'Haliç’e iniş'), kind: 'sprint', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 39, silver: 29, gold: 24.1, author: 21.5 },
  gates: [free(20, -14, 56, -4, 30, 13, 9, true), free(23.5, 42, 3.6, -2, 20, 5.8, 5), free(4.5, 96, 3.6, -7, 24, 5.8, 5), free(4, 130, 3.8, 6, 14, 5.8, 5), free(14, 163, 5.4, 0, 30, 6.5, 5), free(-1, 199, 4.2, -9, 21, 6, 5), { object: 'g_quay' }, free(-72, 352, 4, 6, 40, 16, 8, true), { ...free(-43, 387, 2.7, 0.878, 0.479, 26, 4.2, true) }, free(22, 398, 8, 26, -8, 18, 12, true, { kind: 'finish' })],
};
const dalis: CourseDef = {
  id: 'dalis', name: L('Tower dive', 'Kule dalışı'), kind: 'freestyle_line', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 24, silver: 18, gold: 14.8, author: 13.2 },
  gates: [free(21, 0, 80, 0, 30, 14, 12, true), free(0, 21, 88, -30, 0, 14, 12, true), free(-21, 0, 96, 0, -30, 14, 12, true), free(0, -22, 104, 30, 0, 14, 12, true), { pos: [loc(23, 0)[0], 72, loc(0, -5)[1]], rot: [-90, 0, 0], size: [15, 15], kind: 'dive' }, { object: 'g_square' }, { object: 'g_hendek', kind: 'finish' }],
};

const map: MapDef = {
  version: 1, id: 'galata', name: L('Galata', 'Galata'), author: 'Airmode',
  blurb: L('Blue hour in İstanbul. Spiral the tower of 1348, dive its cone and drop through the lanes and the Kamondo stairs to the Golden Horn. In the 1630s, the story goes, Hezarfen Ahmed Çelebi glided from this gallery all the way to Üsküdar.', 'İstanbul’da mavi saat. 1348’den kalma kulenin etrafında spiral çiz, külahından dal, sokaklardan ve Kamondo Merdivenleri’nden Haliç’e in. Rivayete göre Hezarfen Ahmed Çelebi 1630’larda bu kuleden süzülüp ta Üsküdar’a kondu.'),
  category: 'freestyle', scale: 'normal', difficulty: 4, tags: ['turkiye', 'city', 'old town', 'dive', 'gaps', 'water', 'dusk'], drone: 'vanta-5-freestyle',
  env: {
    // The glow of the sunset stands behind Süleymaniye, west-south-west
    sky: 'dusk', sky_rotation: -115, exposure: -1.12, ambient_intensity: 1.7, fog: { density: 0.0006, height_falloff: 0.012, color: '#5469a4' }, grade: { temperature: -0.44, tint: -0.22, saturation: 1.12, contrast: 1.06 }, bloom: 1.15,
    wetness: 0.22, wind: { x: 1.6, z: -1.2, turbulence: 0.2, gust: 0.3 }, temperature_c: 17, ambience: ['city', 'sea', 'night'],
  },
  terrain: {
    size: SIZE, resolution: RES, horizon: 'city', old_town: true,
    ops: [{ op: 'flat', height: 40 }, { op: 'coast', angle: 180, offset: loc(0, SHORE)[1], width: 10, depth: 8, cliff: 0 }, { op: 'mask_rect', x: 0, z: 0, hx: SIZE / 2, hz: SIZE / 2, falloff: 0.01, target: 0 }],
    sculpt: sculpt(), paint: paint(),
    layers: [{ texture: 'cobblestone_floor_04', material: 'rock', grass: 0, albedo: '#6d675e' }, { texture: 'concrete_pavers', mask: 'paint0', noise: 0, material: 'concrete', grass: 0, albedo: '#837b6e' }, { texture: 'clean_asphalt', mask: 'paint1', noise: 0, material: 'asphalt', grass: 0 }],
  },
  water: { y: 0, kind: 'sea', wave: 0.16, clarity: 2.5, color: '#0b2c3a' },
  objects: [...landmark, ...houses, ...town, ...lanes, ...life, ...lower, ...gates],
  scatter: [],
  spawns: [
    { pos: [START[0], START[1] + 0.05, START[2]], yaw: START_YAW },
    { pos: over(loc(44, -9), 0.05), yaw: facing(-31, -7), snap: false },
    { pos: over(loc(-2, 222), 0.05), yaw: facing(-10, 40) },
    { pos: over(loc(11, 173), 0.05), yaw: facing(0.6, -10) },
  ],
  courses: [kule, inis, dalis],
  spots: [
    { name: L('The gallery', 'Seyir terası'), pos: [tx + 20, SQ + 42, tz - 14], yaw: facing(-20, 15), pitch: -2 },
    { name: L('Tower square', 'Kule meydanı'), pos: over(loc(38, -5), 3), yaw: facing(-38, 2), pitch: 22 },
    { name: L('Washing lines', 'Çamaşır ipleri'), pos: over(loc(20, 58), 4), yaw: facing(-12, 40), pitch: 2 },
    { name: L('Kamondo stairs', 'Kamondo Merdivenleri'), pos: over(loc(14, 176), 4), yaw: facing(0, -10), pitch: 12 },
    { name: L('Karaköy quay', 'Karaköy rıhtımı'), pos: over(loc(-26, 232), 6), yaw: facing(-20, 50), pitch: 2 },
    { name: L('Under the bridge', 'Köprü altı'), pos: [onBridge(165, -44)[0], 3.4, onBridge(165, -44)[1]], yaw: facing(0.878, 0.479), pitch: 2 },
    { name: L('Over the roofs', 'Çatıların üstü'), pos: [loc(-30, 0)[0], 72, loc(0, -96)[1]], yaw: facing(40, 110), pitch: -6 },
  ],
  bounds: { radius: 318, ceiling: 175 },
  probe: { min: [-104, 0, -236], max: [104, 74, 128], cell: 6.5 },
  thumb: { pos: [40, 78, -224], yaw: facing(-34, 100), pitch: -4, fov: 58 },
};
export default map;
