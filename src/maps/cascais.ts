// Cascais: a clear morning on the coast west of Lisbon. The striped lighthouse of Santa Marta on its fort at the mouth of a narrow cove, the palace tower in the
// cove, the Boca do Inferno in the west, the citadel and the marina in the east, the fishing beach and the white town in the north.
// The drawing with its sources is in cascais/plan.ts, the monuments in cascais/landmarks.ts, the houses in cascais/town.ts.
import { L } from '../core/i18n';
import type { CourseDef, GateDef, MapDef, ObjectDef, PrefabParams, ScatterDef, Vec3 } from '../core/types';
import { BOCA, BRIDGE, CASA, CASA_Y, CIT_Y, CITADEL, facing, FORT_Y, ground, HALL, land, LH, MOLE, MOLE_Y, onRoad, OPS, over, paint, PALACE, PALACE_Y, polyDist, QUAY_Y, QUAY, ROADS, sculpt, SIZE, SPAWN, SPAWN_YAW, SQUARE_Y, TOWER, type XZ } from './cascais/plan';
import './cascais/prefabs';
import './lighthouse-cape/prefabs';

const fix = (id: string, prefab: string, pos: Vec3, yaw = 0, params?: PrefabParams, more?: Partial<ObjectDef>): ObjectDef => ({ id, prefab, pos, rot: [0, yaw, 0], ...(params ? { params } : {}), ...more });
/** Stands on the ground; `y` is an offset. */
const put = (id: string, prefab: string, at: XZ, yaw = 0, params?: PrefabParams, y = 0): ObjectDef => ({ id, prefab, pos: [at[0], y, at[1]], rot: [0, yaw, 0], snap: true, ...(params ? { params } : {}) });
const seeded = (seed: number): (() => number) => { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const INK = '#16202a', SEA = '#1f8fa0';

// ───────── monuments

const [lx, lz] = LH;
const landmarks: ObjectDef[] = [
  fix('farol', 'cs_farol', [lx, FORT_Y, lz], 6), fix('fort', 'cs_fort', [lx, FORT_Y, lz]),
  fix('casa', 'cs_casa', [CASA[0], CASA_Y, CASA[1]], facing(-1, 0.25)),
  fix('palace', 'cs_palace', [PALACE[0], PALACE_Y, PALACE[1]]),
  fix('citadel', 'cs_citadel', [0, 0, 0]),
  fix('bridge', 'stone_bridge', [BRIDGE.x, 0.5, BRIDGE.z], 0, { length: BRIDGE.len, width: 7, arches: 1, clearance: 9, hump: 0.4, seed: 4 }),
  // Boca do Inferno: what is left of the roof of the cave spans the mouth of the chasm
  fix('boca_arch', 'cs_boca', [BOCA.x, 0, BOCA.z + 13], -11),
  fix('spray1', 'cs_spray', [BOCA.x, 0, BOCA.z - 7], 0, { width: 11, height: 21, period: 9, seed: 1 }), fix('spray2', 'cs_spray', [BOCA.x + 1, 0, BOCA.z + 2], 0, { width: 12, height: 12, period: 9, seed: 2 }),
  fix('spray3', 'cs_spray', [lx - 14, 0, lz + 36], 0, { width: 9, height: 7, period: 11, seed: 3 }), fix('spray4', 'cs_spray', [-120, 0, 124], 0, { width: 10, height: 8, period: 13, seed: 4 }), fix('spray5', 'cs_spray', [-330, 0, 66], 0, { width: 12, height: 9, period: 10, seed: 5 }),
  fix('hall', 'cs_hall', [HALL[0], SQUARE_Y + 0.15, HALL[1]], facing(1, 0)),
];

// ───────── the citadel inside, the fort's palms, the palace park

const inner: ObjectDef[] = [
  fix('gov', 'cs_house', [204, CIT_Y + 0.1, -128], facing(0, 1), { width: 24, depth: 12, floors: 2, paint: 'white', trim: 'stone', balcony: true, seed: 31 }),
  fix('barracks', 'cs_house', [132, CIT_Y + 0.1, -82], facing(1, 0), { width: 22, depth: 9, floors: 2, paint: 'cream', trim: 'ochre', balcony: false, seed: 32 }),
  fix('chapel', 'cs_house', [262, CIT_Y + 0.1, -96], facing(-1, 0), { width: 8, depth: 14, floors: 1, paint: 'white', trim: 'stone', balcony: false, seed: 33 }),
  fix('stores', 'cs_house', [168, CIT_Y + 0.1, -134], facing(0, 1), { width: 18, depth: 9, floors: 1, paint: 'white', trim: 'grey', roof: 'flat', balcony: false, seed: 34 }),
  // The wings of the old barracks and the pousada close the parade ground towards the marina and the bay
  fix('wing_s', 'cs_house', [238, CIT_Y + 0.1, -47], facing(0, -1), { width: 36, depth: 10, floors: 2, paint: 'cream', trim: 'stone', balcony: true, seed: 35 }),
  fix('wing_e', 'cs_house', [279, CIT_Y + 0.1, -82], facing(-1, 0), { width: 30, depth: 9, floors: 2, paint: 'white', trim: 'ochre', balcony: false, seed: 36 }),
  fix('wing_n', 'cs_house', [140, CIT_Y + 0.1, -118], facing(1, 0.3), { width: 20, depth: 9, floors: 2, paint: 'pink', trim: 'stone', balcony: true, seed: 37 }),
  ...([[150, -50, 15], [176, -46, 13], [212, -58, 14], [262, -112, 12], [236, -140, 13], [118, -60, 12], [190, -112, 11]] as const).map(([x, z, h], i) => fix(`cpine${i}`, 'tree_stonepine', [x, CIT_Y, z], i * 47, { variant: 1 + (i % 3), height: h })),
  ...([[-6, 24], [-4, -24], [30, -16], [24, 14], [-18, -2]] as const).map(([x, z], i) => put(`fpalm${i}`, 'tree_palm', [lx + x, lz + z], i * 71, { variant: 1 + (i % 3), height: 11 + (i % 3) * 1.5 })),
  ...([[74, -8], [92, 4], [70, 22], [100, 26], [88, -22], [110, -6], [64, 4]] as const).map(([x, z], i) => put(`ppine${i}`, i % 3 === 2 ? 'tree_cypress' : 'tree_stonepine', [x, z], i * 53, { variant: 1 + (i % 3), height: i % 3 === 2 ? 13 : 15 })),
  ...([[24, 6], [36, 12], [62, 66], [78, 72], [120, -240], [124, -284], [146, -230], [146, -296]] as const).map(([x, z], i) => put(`palm${i}`, 'tree_palm', [x, z], i * 37, { variant: 1 + (i % 3), height: 10 + (i % 4) })),
];

// ───────── houses along the streets

const r = seeded(1867);
const ZONES: [number, number, number][] = [[lx, lz, 36], [CASA[0], CASA[1], 16], [PALACE[0] - 6, PALACE[1] + 2, 28], [84, 10, 36], [BOCA.x + 6, BOCA.z - 18, 48], [HALL[0] + 10, HALL[1], 30], [172, -262, 40], [TOWER[0], TOWER[1], 12], [BRIDGE.x, BRIDGE.z, 24]];
type Box = { x: number; z: number; yaw: number; w: number; d: number };
const boxes: Box[] = [];
const corners = (b: Box, m = 0): XZ[] => { const a = (b.yaw * Math.PI) / 180, fx = -Math.sin(a), fz = -Math.cos(a), rx = Math.cos(a), rz = -Math.sin(a); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [b.x + rx * u * (b.w / 2 + m) + fx * v * (b.d / 2 + m), b.z + rz * u * (b.w / 2 + m) + fz * v * (b.d / 2 + m)] as XZ); };
const apart = (A: XZ[], B: XZ[]): boolean => { for (const P of [A, B]) for (let i = 0; i < 4; i++) { const a = P[i]!, c = P[(i + 1) % 4]!, nx = c[1] - a[1], nz = a[0] - c[0], pa = A.map((p) => p[0] * nx + p[1] * nz), pb = B.map((p) => p[0] * nx + p[1] * nz); if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa)) return true; } return false; };
const PAINTS = ['white', 'white', 'white', 'cream', 'white', 'ochre', 'white', 'pink', 'white', 'white', 'blue', 'cream', 'white'], TRIMS = ['stone', 'stone', 'ochre', 'grey', 'blue', 'stone', 'green'], TILES = ['none', 'none', 'none', 'none', 'blue', 'none', 'green', 'none', 'yellow', 'none', 'none', 'white'];
const houses: ObjectDef[] = [];
for (const [ri, road] of ROADS.entries()) for (const side of [1, -1]) for (const deep of [0, 1, 2]) {
  const pts = road.pts;
  for (let s = 0; s + 1 < pts.length; s++) {
    const a = pts[s]!, b = pts[s + 1]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, nx = -uz * side, nz = ux * side, villa = (a[0] + b[0]) / 2 < -150 && (a[1] + b[1]) / 2 > -100;
    if (villa && deep === 2) continue;
    for (let t = 2; t < len - 2;) {
      const w = villa ? 11 + Math.floor(r() * 3) * 2 : [7, 8, 9, 10, 12][Math.floor(r() * 5)]!, d = villa ? 10 + Math.floor(r() * 3) * 2 : [9, 10, 12][Math.floor(r() * 3)]!, back = road.w / 2 + (villa ? 6 + r() * 6 : 1.6) + deep * (villa ? 24 : 12.5), m = t + w / 2;
      const box: Box = { x: a[0] + ux * m + nx * (back + d / 2), z: a[1] + uz * m + nz * (back + d / 2), yaw: facing(-nx, -nz), w, d };
      const cs = corners(box), hs = cs.map(([x, z]) => ground(x, z)), lo = Math.min(...hs), hi = Math.max(...hs);
      const ok = hi - lo < 1.6 && [...cs, [box.x, box.z] as XZ].every(([x, z]) => land(x, z, 2.5) && !onRoad(x, z, 0.4) && polyDist(CITADEL, x, z) > 8 && !ZONES.some(([zx, zz, zr]) => Math.hypot(x - zx, z - zz) < zr)) && Math.hypot(box.x, box.z) < 372 && boxes.every((o) => apart(corners(o, villa ? 2.5 : 0.3), corners(box, villa ? 2.5 : 0.3)));
      if (!ok) { t += 1.5; continue; }
      boxes.push(box);
      const k = houses.length, floors = villa ? 2 : 2 + Math.floor(r() * 2.2), paintId = PAINTS[Math.floor(r() * PAINTS.length)]!;
      houses.push(fix(`h${k}`, 'cs_house', [box.x, lo + 0.15, box.z], box.yaw, { width: w, depth: d, floors, paint: paintId, trim: TRIMS[Math.floor(r() * TRIMS.length)]!, tiles: villa ? 'none' : TILES[Math.floor(r() * TILES.length)]!, roof: r() < 0.82 ? 'hip' : 'flat', balcony: r() < 0.6, seed: 1 + (k % 9) }));
      if (villa && r() < 0.8) { const g = r() < 0.5 ? 1 : -1; houses.push(put(`vp${k}`, r() < 0.7 ? 'tree_stonepine' : 'tree_palm', [box.x + ux * g * (w / 2 + 4), box.z + uz * g * (w / 2 + 4)], r() * 360, { variant: 1 + Math.floor(r() * 3), height: 11 + r() * 5 })); }
      t += w + (villa ? 8 + r() * 10 : 0.2) + (deep && !villa ? r() * 4 : 0);
    }
  }
  void ri;
}

// ───────── the Boca terraces, the coast road, the beaches, the marina

const [bx, bz] = [BOCA.x, BOCA.z];
const shore: ObjectDef[] = [
  // Viewing terraces of calçada on both sides of the chasm (painted in plan.ts), railings along the drop
  ...[1, -1].map((g) => put(g > 0 ? 'tfence0' : 'tfence1', 'wooden_fence', [bx + g * 12.6, bz - 2], 90, { kind: 'rail', height: 1.1, length: 14, color: 'white' } as PrefabParams, 0.05)),
  ...([[-6, -40], [0, -42], [6, -40], [-12, -38]] as const).map(([x, z], i) => put(`bcar${i}`, 'car', [bx + x, bz + z], 90 + i * 4, { body: (['hatch', 'sedan', 'suv', 'hatch'] as const)[i]!, paint: (['white', 'red', 'silver', 'blue'] as const)[i]!, seed: i + 2 })),
  put('bvan', 'van', [bx + 14, bz - 44], 80, { paint: 'white', seed: 3 }),
  ...[-300, -230, -170, -110, -50, 70, 104, 100, 96, 112].map((x, i) => { const p = ROADS[0]!.pts, z = (() => { for (let k = 0; k + 1 < p.length; k++) if (x >= p[k]![0] && x <= p[k + 1]![0]) return p[k]![1] + ((p[k + 1]![1] - p[k]![1]) * (x - p[k]![0])) / (p[k + 1]![0] - p[k]![0]); return -60 - i * 40; })(); return put(`lamp${i}`, 'street_lamp', [x, z + 4.4], 0, { style: 'lantern', height: 4.2 }); }),
  // Praia da Ribeira: boats pulled up on the sand
  ...Array.from({ length: 11 }, (_, i) => { const z = -292 + i * 5.4, x = 166 + (i % 3) * 3.5 + (i % 2) * 1.6; return put(`rboat${i}`, 'rowing_boat', [x, z], 78 + (i % 4) * 9, { color: (['blue', 'green', 'red', 'white', 'blue', 'red'] as const)[i % 6]!, bob: 0, seed: 1 + i }, 0.25); }),
  ...([[206, -248, 92, 'blue'], [214, -272, 70, 'green'], [224, -232, 110, 'red'], [236, -262, 85, 'white']] as const).map(([x, z, y, c], i) => fix(`rfish${i}`, 'fishing_boat', [x, 0, z], y, { length: 7.5 + i * 0.5, color: c, seed: 3 + i })),
  ...([[200, -292], [210, -218], [244, -246]] as const).map(([x, z], i) => fix(`rbuoy${i}`, 'buoy', [x, 0, z], 0, { kind: 'mooring', size: 0.8 })),
  // Out in the bay and on the Atlantic
  fix('yacht1', 'sailing_boat', [372, 0, -120], 40, { length: 14, sails: 'up', color: 'white', seed: 3 }), fix('yacht2', 'sailing_boat', [330, 0, 250], 70, { length: 12, sails: 'up', color: 'navy', seed: 5 }), fix('yacht3', 'sailing_boat', [-120, 0, 300], 100, { length: 11, sails: 'up', color: 'white', seed: 6 }),
  fix('trawler', 'fishing_boat', [400, 0, 40], 200, { length: 15, color: 'blue', seed: 9 }), fix('buoy_r', 'buoy', [358, 0, 62], 0, { kind: 'port', size: 1.3, lit: 1 }), fix('buoy_g', 'buoy', [318, 0, 6], 0, { kind: 'starboard', size: 1.3, lit: 1 }),
];
// Marina: three pontoons, boats with their masts in rows, the promenade on the breakwater
const marina: ObjectDef[] = [];
{
  const PONTOONS = [150, 190, 230], z0 = QUAY.z1 + 3, z1 = z0 + 128, mr = seeded(99);
  for (const [i, x] of PONTOONS.entries()) {
    for (let k = 0; k < 3; k++) marina.push(fix(`pontoon${i}_${k}`, 'cs_pontoon', [x, 0, z0 + 21 + k * 44], 0, { length: 44, width: 2.4 }));
    for (const side of [-1, 1]) for (let z = z0 + 4; z < z1; z += 5.4) {
      if (mr() < 0.6) continue;
      const len = 9 + Math.floor(mr() * 8) * 0.5;
      marina.push(fix(`yacht_${i}_${side}_${Math.round(z)}`, 'sailing_boat', [x + side * (1.6 + len / 2), 0, z], side > 0 ? -90 : 90, { length: len, sails: 'furled', color: mr() < 0.78 ? 'white' : mr() < 0.5 ? 'navy' : 'red', seed: 1 + Math.floor(mr() * 9) }));
    }
  }
  const [a, b] = [MOLE[1]!, MOLE[2]!];
  for (const [i, t] of [0.15, 0.4, 0.65, 0.9].entries()) { const p: XZ = [a[0] + (b[0] - a[0]) * t * 1.6, a[1] + (b[1] - a[1]) * t * 1.6]; marina.push(fix(`mlamp${i}`, 'street_lamp', [p[0], MOLE_Y, p[1] - 2.6], 0, { style: 'lantern', height: 4.2 })); }
  // The quay under the citadel: paving, the wall into the basin, palms, lamps and benches on the promenade
  const qd = QUAY.z1 - QUAY.z0 - 0.9, qz = (QUAY.z0 + QUAY.z1 - 0.9) / 2 + 0.25;
  for (const [i, x] of [145, 202, 259].entries()) marina.push(fix(`quay${i}`, 'paving', [x, QUAY_Y + 0.03, qz], 0, { width: 57, depth: qd, height: 0, surface: 'pavers', kerb: false }));
  marina.push(fix('quaywall', 'cs_quay', [(QUAY.x0 + QUAY.x1) / 2, QUAY_Y, QUAY.z1 + 1], 0, { length: QUAY.x1 - QUAY.x0, drop: QUAY_Y + 5.4 }));
  marina.push(...[130, 165, 240, 270].map((x, i) => fix(`qpalm${i}`, 'tree_palm', [x, QUAY_Y, -20], i * 50, { variant: 1 + (i % 3), height: 10 })));
  marina.push(...[124, 148, 172, 196, 220, 244, 268].map((x, i) => fix(`qlamp${i}`, 'street_lamp', [x, QUAY_Y, QUAY.z1 - 2.2], 0, { style: 'lantern', height: 4.2 })));
  marina.push(...[136, 184, 208, 256].map((x, i) => fix(`qbench${i}`, 'bench', [x, QUAY_Y + 0.03, QUAY.z1 - 4.2], 180, { kind: 'plain' })));
  // The breakwater: parapet and concrete armour on the side of the open sea
  for (let i = 0; i + 1 < MOLE.length; i++) {
    const a = MOLE[i]!, c = MOLE[i + 1]!, len = Math.hypot(c[0] - a[0], c[1] - a[1]), ux = (c[0] - a[0]) / len, uz = (c[1] - a[1]) / len, mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
    const flip = -uz * (mx - 200) + ux * (mz - 60) < 0, last = i + 2 === MOLE.length;
    marina.push(fix(`mole${i}`, 'cs_mole', [mx - (last ? ux * 1.5 : 0), 0, mz - (last ? uz * 1.5 : 0)], (Math.atan2(-uz, ux) * 180) / Math.PI + (flip ? 180 : 0), { length: len + (last ? -3 : 1.2), top: MOLE_Y, seed: 5 + i }));
  }
}

// ───────── race gear, only on open ground

const race: ObjectDef[] = [
  fix('g_start', 'finish_arch', [138, MOLE_Y, 183.5], facing(1, 0.08), { width: 7, height: 4, color: INK, accent: SEA }),
  fix('pad', 'pad_launch', [SPAWN[0], MOLE_Y + 0.02, SPAWN[1]], SPAWN_YAW, { diameter: 1.2, color: SEA, accent: INK }),
  fix('gear', 'gear_table', [SPAWN[0] + 2.4, MOLE_Y, SPAWN[1] + 2.2], -70, { seed: 3 }),
  put('bpad', 'pad_launch', [bx + 26, bz - 9], facing(-0.7, 1), { diameter: 1.2, color: SEA, accent: INK }, 0.05),
];

// ───────── nature

const scatter: ScatterDef[] = [
  // Limestone blocks at the foot of the cliffs and on the shelves
  { items: [1, 2, 3].map((i) => ({ prefab: 'rock_cluster', params: { variant: i, kind: 'limestone', size: 1.6 + i * 0.6, count: 3 + i } })), count: 130, seed: 21, area: { shape: 'rect', x: -170, z: 110, hx: 260, hz: 70 }, height: [-1.4, 3], slope_max: 55, min_distance: 4, scale: [0.6, 1.5], cluster: 0.6, align: 0.3, sink: 0.4, exclude: [{ x: bx, z: bz + 20, r: 12 }, { x: 18, z: 60, r: 26 }] },
  // Scrub on the cliff tops, bent by the north wind
  { items: [1, 2, 3].flatMap((i) => [{ prefab: 'bush_dry', params: { variant: i, height: 0.8 } }, { prefab: 'bush_flower', weight: 0.7, params: { variant: i, height: 1.0 } }]), count: 300, seed: 22, area: { shape: 'rect', x: -200, z: 40, hx: 250, hz: 90 }, height: [5, 40], slope_max: 32, min_distance: 2.4, scale: [0.6, 1.3], cluster: 0.8, exclude: [{ x: bx + 10, z: bz - 20, r: 40 }, ...ZONES.map(([x, z, rr]) => ({ x, z, r: rr }))] },
  { items: [1, 2, 3].map((i) => ({ prefab: 'tree_stonepine', params: { variant: i, height: 14 } })), count: 95, seed: 23, area: { shape: 'rect', x: -190, z: -20, hx: 240, hz: 90 }, height: [8, 60], slope_max: 25, min_distance: 12, scale: [0.8, 1.2], cluster: 0.7, sink: 0.1, exclude: ZONES.map(([x, z, rr]) => ({ x, z, r: rr })) },
];

// ───────── courses

const point = (pos: Vec3, dx: number, dz: number, w: number, h: number, more: Partial<GateDef> = {}): GateDef => ({ pos, rot: [0, facing(dx, dz), 0], size: [w, h], kind: 'checkpoint', ...more });
const boca: CourseDef = {
  id: 'boca', name: L('Hell\'s Mouth to the cove', 'Boca\'dan koya'), kind: 'sprint', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 59.5, silver: 45, gold: 37, author: 33 },
  gates: [
    // off the terrace and out over the swell, a split-S back down to the water and in under the rock bridge
    point([bx + 12, 22, bz + 84], -0.12, 1, 16, 9), point([bx, 3, bz + 58], 0, -1, 16, 7), { object: 'boca_arch' }, { pos: [bx, 23, bz - 2], rot: [90, 0, 0], size: [14, 14], kind: 'checkpoint' },
    point([-150, 6, 126], 1, 0.1, 16, 8), point([-30, 6, 168], 1, 0.35, 16, 8), point([lx, 6, lz + 50], 1, 0, 16, 8), point([lx + 44, 12, lz - 4], 0, -1, 14, 10), point([lx - 6, 20, lz - 28], -1, 0, 14, 10),
    point([30, 4, 104], -0.12, -1, 12, 7), { object: 'bridge' }, point([17, 4, 44], 0, -1, 11, 6), point([15, 17, 16], 0, -1, 16, 12, { kind: 'finish' }),
  ],
};
const marinaRace: CourseDef = {
  id: 'marina', name: L('Marina circuit', 'Marina turu'), kind: 'race', laps: 2, drone: 'race-5', medals: { bronze: 115.5, silver: 86.5, gold: 71.7, author: 64 },
  gates: [
    { object: 'g_start' }, point([210, 7, 132], 0, -1, 12, 7), point([170, 7, 80], 0, -1, 12, 7), point([210, 7, 28], 0, -1, 12, 7), point([238, 7, -12], 1, 0, 12, 8),
    point([306, 8, -20], 0.75, -0.67, 14, 9), point([318, 8, -80], 0, -1, 16, 10), point([234, 5, -236], -1, -0.2, 16, 8), point([178, 4, -258], -1, 0, 16, 6), point([200, 27, -92], 0, 1, 18, 12), point([118, 11, 40], -0.1, 1, 14, 9),
  ],
};

const map: MapDef = {
  version: 1, id: 'cascais', name: L('Cascais', 'Cascais'), author: 'Airmode',
  blurb: L('A clear Atlantic morning west of Lisbon. Skim the swell into the Boca do Inferno and pull up through its spray, carve around the striped lighthouse of Santa Marta, shoot under the bridge of the cove past the palace tower, slalom the masts of the marina. In 1930 the occultist Aleister Crowley faked his own death at the Boca, helped by the poet Fernando Pessoa.', 'Lizbon\'un batısında açık bir Atlantik sabahı. Dalgaları sıyırarak Boca do Inferno\'ya gir, serpintinin içinden yukarı çek, çizgili Santa Marta fenerinin etrafında dön, saray kulesinin yanından koyun köprüsünün altından geç, marinadaki direklerin arasında slalom at. 1930\'da okültist Aleister Crowley, şair Fernando Pessoa\'nın yardımıyla burada kendi ölümünü sahnelemişti.'),
  category: 'cinematic', scale: 'large', difficulty: 3, tags: ['world', 'sea', 'cliffs', 'town', 'surf', 'gaps', 'race'], drone: 'vanta-5-freestyle',
  env: {
    // Sun in the east-south-east over the bay, a fresh wind from the north
    sky: 'clear_morning', sky_rotation: 18, exposure: 0.3, fog: { density: 0.0005, height_falloff: 0.011, base_y: 0 },
    grade: { contrast: 1.05, saturation: 1.08, temperature: -0.04 }, bloom: 0.35, wind: { x: 0.6, z: 4.2, turbulence: 0.35, gust: 0.45 }, temperature_c: 19, ambience: ['sea', 'wind', 'city'],
  },
  terrain: {
    size: SIZE, resolution: 1025, horizon: 'city', skyline: false, whitewash: true, wooded_above: 120, country: 'dry', ops: OPS, sculpt: sculpt(), paint: paint(), grass: { density: 0.6, height: 0.16, dry: 0.45 },
    layers: [
      { texture: 'sparse_grass', albedo: '#6a6a45', grass: 0.7, cover: 'meadow' },
      { texture: 'rock_wall_10', slope: [30, 42, 90, 91], noise: 0.5, scale: 4, albedo: '#8a8070', material: 'rock' },
      { texture: 'rock_face_03', height: [-60, -59, 0.8, 2.6], slope: [18, 30, 90, 91], noise: 0.4, scale: 3, albedo: '#5a5246', roughness: 0.7, material: 'rock' },
      { texture: 'sand_01', mask: 'paint0', noise: 0.3, albedo: '#d9c8a0', material: 'sand' },
      { texture: 'cobblestone_floor_04', mask: 'paint1', noise: 0, albedo: '#cfcabd', material: 'concrete' },
      { texture: 'sparse_grass', mask: 'paint2', noise: 0.3, albedo: '#5c7a3a', grass: 0.9, cover: 'lawn' },
    ],
  },
  water: { y: 0, kind: 'sea', wave: 0.7, clarity: 8, color: '#0f5f74' },
  objects: [...landmarks, ...inner, ...houses, ...shore, ...marina, ...race],
  scatter,
  spawns: [
    { pos: [SPAWN[0], MOLE_Y + 0.17, SPAWN[1]], yaw: SPAWN_YAW },
    { pos: [130, MOLE_Y + 0.17, 185], yaw: facing(1, 0.08) },
    { pos: [bx + 26, 0.2, bz - 9], yaw: facing(-0.7, 1), snap: true },
    { pos: over(HALL[0] + 22, HALL[1] + 6, 0.2), yaw: facing(1, 0.4) },
  ],
  courses: [boca, marinaRace],
  spots: [
    { name: L('Santa Marta lighthouse', 'Santa Marta feneri'), pos: [lx + 30, FORT_Y + 18, lz + 36], yaw: facing(-30, -36), pitch: -8 },
    { name: L('Boca do Inferno', 'Boca do Inferno'), pos: [bx, 6, bz + 52], yaw: facing(0, -1), pitch: 6 },
    { name: L('Under the cove bridge', 'Koy köprüsünün altı'), pos: [31, 4, 122], yaw: facing(-0.15, -1), pitch: 4 },
    { name: L('Palace tower', 'Saray kulesi'), pos: [14, 22, 30], yaw: facing(1, 1), pitch: -6 },
    { name: L('Citadel walls', 'Hisar surları'), pos: [256, 9, -2], yaw: facing(-1, -0.4), pitch: 4 },
    { name: L('Marina masts', 'Marina direkleri'), pos: [170, 9, 150], yaw: facing(0, -1), pitch: -4 },
    { name: L('Praia da Ribeira', 'Praia da Ribeira'), pos: [246, 7, -250], yaw: facing(-1, 0), pitch: -6 },
  ],
  bounds: { radius: 430, ceiling: 170 },
  probe: { min: [-30, -1, 0], max: [130, 40, 200], cell: 6 },
  thumb: { pos: [190, 34, 200], yaw: facing(-130, -60), pitch: -9, fov: 60 },
};
export default map;
