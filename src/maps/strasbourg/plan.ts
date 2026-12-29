// The drawing of Strasbourg's Grande Île. The city is turned by 15 degrees so that the axis of the cathedral runs along +x: x is east-north-east,
// +z south-south-east, -z north-north-west. Water at y = 0, the island and the quays 3 m above it.
//
// True to the place
// - Cathédrale Notre-Dame, https://en.wikipedia.org/wiki/Strasbourg_Cathedral and https://fr.wikipedia.org/wiki/Cathédrale_Notre-Dame_de_Strasbourg:
//   spire 142 m (142.11 m), the tallest building of the world from 1647 to 1874; length 112 m; west massif 51.5 m wide; nave 63 m long, 32 m wide with the
//   aisles, central vessel 16 m, vaults at 32 m; rose window 14 m across (finished 1345); crossing tower 58 m; first stone of the west front 1277; platform at
//   66 m (330 steps, https://structurae.net/en/structures/strasbourg-cathedral gives the front as 66 m high); octagon by Ulrich Ensingen 1399-1419, about three
//   times as high as it is wide, with four open spiral-stair turrets; openwork spire by Johannes Hültz 1419-1439 as a pyramid of eight stepped stages, crowned by
//   lantern and cross (octagon to about 100 m, spire to 132 m, lantern and cross 10 m: the French break-down quoted in the same search). Pink-red Vosges sandstone.
//   The front faces west-south-west (true bearing about 255 degrees); Rue Mercière runs straight away from it and frames the spire.
// - Barrage Vauban, https://en.wikipedia.org/wiki/Barrage_Vauban and https://structurae.net/fr/ouvrages/barrage-vauban: 120 m of sandstone, 13 arches over
//   the whole width of the Ill, roof terrace open since 1966. Ponts Couverts: three square towers of the 13th/14th century in a line across the channels.
// - Measured in photographs against storeys of 3 m: towers of the Ponts Couverts 8.5 m square and 27 m to the tip; Maison Kammerzell (1467/1589) with a stone
//   ground floor and three jettied timber storeys at the north-west corner of the cathedral square; Palais Rohan (1732-1742) between Place du Château and the Ill.
// - Sun: Strasbourg, 28 December, an hour before sunset: azimuth about 228 degrees, 6-7 degrees high (NOAA solar calculator). In this turned map that is 243.
// Changed
// - Petite France lies about 1 km west of the cathedral, here 350 m; Place Kléber with the great Christmas tree 220 m instead of 450 m; Rue Mercière is 75 m
//   long instead of about 100 m; the Fossé du Faux-Rempart runs 245 m north of the cathedral instead of about 330 m. The Ill is a little straighter.
// - Rue Mercière is 11 m wide (about 9 m in reality) and the lanes of Petite France up to 2 m wider, so that a drone passes the garlands. The arches of the
//   Barrage Vauban are open: in reality sluices and grilles close part of them. The lock of Petite France stands open with both gates against the walls.
// - The quays are vertical walls of sandstone that stand 1.9 m out from the edge of the ground into the water (the ground of the map cannot be vertical);
//   the houses of Petite France stand in the water on their own stone feet. The map has one water level: the Ill and the canals of Petite France lie at the
//   same height, and Petite France is lowered around its canals instead (quays 1.5-1.8 m over the water, the rest of the island 3 m). The swing bridge
//   stands swung open along its quay, as it does for every tour boat.
// - Courtyards, back wings, workshops and sheds fill the blocks behind the street fronts; their places are invented.
// - The Vosges (west) and the Black Forest (east) lie 20-50 km away; here they are a ring of hazy ridges 3.2-3.85 km out, as high as they look from the
//   city (1-2 degrees, Champ du Feu, Donon and Hornisgrinde a little higher), the Rhine plain to the north and south flat.
// - All houses are free inventions in the manner of the old town; shops carry plain words, no names. The keepers' house on the platform is simplified.
// - The fence and the pile of presents round the Christmas tree on Place Kléber, the café terraces and the people are invented for the season.
import type { Vec3 } from '../../core/types';

export type XZ = [x: number, z: number];
export const SIZE = 800, RES = 513, G = 3, BED = -2.6;
/** West face of the cathedral and its axis. */
export const FX = 100;
const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const seeded = (seed: number): (() => number) => { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const RAD = Math.PI / 180;
/** Yaw of an object whose -Z looks along a direction. */
export const facing = (dx: number, dz: number): number => Math.atan2(-dx, -dz) / RAD;

// ───────── water

export interface Line { id: string; half: number; pts: XZ[] }
interface Rect { x0: number; x1: number; z0: number; z1: number }
export const WATER: Line[] = [
  { id: 'ill-west', half: 45, pts: [[-420, 150], [-306, 150]] },
  { id: 'c1', half: 6.5, pts: [[-262, 116], [-150, 116], [-128, 121], [-104, 138]] },
  { id: 'c2', half: 7, pts: [[-262, 148], [-100, 148]] },
  { id: 'c3', half: 6.5, pts: [[-262, 180], [-150, 180], [-128, 175], [-104, 160]] },
  { id: 'ill', half: 20, pts: [[-112, 148], [40, 150], [170, 148], [262, 156], [330, 170], [420, 192]] },
  { id: 'faux', half: 9, pts: [[-276, 100], [-276, -245], [420, -245]] },
];
/** The basin between the Barrage Vauban and the Ponts Couverts. */
export const BASIN: Rect = { x0: -306, x1: -256, z0: 93, z1: 206 };
export const BARRAGE = { x: -300, z0: 90, z1: 210, depth: 12 } as const;
/** Towers of the Ponts Couverts and the channels they stand between. */
export const TOWERS: XZ[] = [[-250, 101], [-250, 132], [-250, 164.5]];
export const LOCK = { x0: -182, x1: -152, z: 148, half: 7 } as const;
export const SWING: XZ = [-136, 148];
/** Low bridges over the Ill: x of the middle. */
export const BRIDGES = [-78, 22, 108, 248];

const seg = (x: number, z: number, a: XZ, b: XZ): { d: number; t: number } => { const ux = b[0] - a[0], uz = b[1] - a[1], t = clamp(((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz)); return { d: Math.hypot(x - a[0] - ux * t, z - a[1] - uz * t), t }; };
const lineDist = (l: Line, x: number, z: number): number => { let d = 1e9; for (let i = 0; i + 1 < l.pts.length; i++) d = Math.min(d, seg(x, z, l.pts[i]!, l.pts[i + 1]!).d); return d - l.half; };
const rectDist = (r: Rect, x: number, z: number): number => { const dx = Math.max(r.x0 - x, x - r.x1), dz = Math.max(r.z0 - z, z - r.z1); return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz); };
/** Metres from the nearest quay edge, negative over the water. */
export function wet(x: number, z: number): number { let d = rectDist(BASIN, x, z); for (const l of WATER) d = Math.min(d, lineDist(l, x, z)); return d; }

// ───────── ground

/**
 * Petite France lies low by its water: the islands and the banks of the three channels drop towards the canals, so that the quays and the stone feet of the
 * tanners' houses stand 1.5-1.8 m over the water instead of 3 m. The Ponts Couverts and the quays of the Ill keep the height of the rest of the island.
 */
export function sink(x: number, z: number): number {
  const wx = clamp((x + 240) / 10) * clamp((-110 - x) / 10), wz = clamp((z - 92) / 8) * clamp((204 - z) / 8);
  return wx * wz ? wx * wz * (1.2 + 0.25 * clamp(1 - Math.max(0, wet(x, z)) / 5)) : 0;
}
function shape(x: number, z: number): number {
  const d = wet(x, z), g = G - sink(x, z);
  if (d >= 0) return g;
  return lerp(g, BED, clamp(-d / 1.7)) - 0.6 * clamp((-d - 4) / 10);
}
let grid: Float32Array | undefined;
const CELL = SIZE / (RES - 1);
export function heights(): Float32Array {
  if (grid) return grid;
  const g = new Float32Array(RES * RES); for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) g[j * RES + i] = Math.round(shape(i * CELL - SIZE / 2, j * CELL - SIZE / 2) * 100) / 100;
  return (grid = g);
}
export function ground(x: number, z: number): number {
  const h = heights(), u = Math.min(RES - 1.001, Math.max(0, (x + SIZE / 2) / CELL)), v = Math.min(RES - 1.001, Math.max(0, (z + SIZE / 2) / CELL)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * RES + i;
  return (h[k]! * (1 - a) + h[k + 1]! * a) * (1 - b) + (h[k + RES]! * (1 - a) + h[k + RES + 1]! * a) * b;
}
export const over = (p: XZ, up: number): Vec3 => [p[0], ground(...p) + up, p[1]];

// ───────── streets, squares, monuments

export const STREETS: Line[] = [
  { id: 'merciere', half: 5.5, pts: [[-20, 0], [56, 0]] },
  { id: 'grandrue', half: 4.5, pts: [[-64, 10], [-100, 32], [-132, 62], [-150, 99]] },
  { id: 'arcades', half: 5, pts: [[-40, -28], [-40, -112]] },
  { id: 'hallebardes', half: 4, pts: [[55, -42], [-36, -44]] },
  { id: 'dome', half: 4.5, pts: [[174, -41], [176, -236]] },
  { id: 'north', half: 4, pts: [[56, -37], [250, -37]] },
  { id: 'maroquin', half: 4, pts: [[-20, 46], [86, 46]] },
  { id: 'freres', half: 4.5, pts: [[220, -37], [220, 118]] },
  { id: 'quai-n', half: 5, pts: [[-104, 123], [130, 123]] },
  { id: 'quai-ne', half: 5, pts: [[214, 124], [262, 131], [330, 145], [420, 166]] },
  { id: 'quai-s', half: 5, pts: [[-104, 174], [40, 175], [170, 173], [258, 181], [326, 195], [420, 217]] },
  { id: 'bain', half: 4, pts: [[-246, 104.5], [-150, 104.5], [-128, 109], [-108, 118]] },
  { id: 'pf-s', half: 4, pts: [[-246, 191.5], [-150, 191.5], [-120, 186]] },
  { id: 'thomas', half: 4.5, pts: [[-150, 99], [-104, 123]] },
  { id: 'n1', half: 4, pts: [[-262, -95], [400, -95]] }, { id: 'n2', half: 4, pts: [[-262, -170], [400, -170]] },
  { id: 'n3', half: 3.5, pts: [[-120, -232], [-120, -40], [-100, 60]] }, { id: 'n4', half: 3.5, pts: [[-200, -232], [-200, 92]] },
  { id: 'n5', half: 3.5, pts: [[60, -232], [60, -100]] }, { id: 'n6', half: 3.5, pts: [[300, -232], [300, 140]] }, { id: 'n7', half: 3.5, pts: [[0, -232], [0, -50]] },
  { id: 'e1', half: 4, pts: [[220, 30], [400, 30]] },
  { id: 'l1', half: 3.5, pts: [[-100, 84], [100, 84]] }, { id: 'l2', half: 3.5, pts: [[20, 46], [20, 118]] }, { id: 'l3', half: 3.5, pts: [[-72, 30], [-72, 118]] },
  { id: 'l4', half: 3.5, pts: [[-36, -76], [170, -76]] }, { id: 'l6', half: 3.5, pts: [[224, 84], [400, 92]] }, { id: 'l7', half: 3.5, pts: [[262, -37], [262, 128]] },
  { id: 'l8', half: 3.5, pts: [[10, -44], [10, -95]] }, { id: 'l9', half: 3.5, pts: [[-150, 70], [-72, 70]] }, { id: 'l10', half: 3.5, pts: [[120, -37], [120, -95]] },
  { id: 'l11', half: 3.5, pts: [[-120, -40], [-46, -40]] }, { id: 'l12', half: 3.5, pts: [[-200, -40], [-262, -40]] }, { id: 'l13', half: 3.5, pts: [[-262, 10], [-200, 10]] }, { id: 'e2', half: 3.5, pts: [[360, -232], [360, 150]] }, { id: 'w1', half: 3.5, pts: [[-262, 30], [-60, 30]] },
  { id: 's1', half: 4, pts: [[-400, 250], [400, 270]] }, { id: 's2', half: 3.5, pts: [[-400, 330], [400, 345]] },
  { id: 's3', half: 3.5, pts: [[-60, 180], [-60, 400]] }, { id: 's4', half: 3.5, pts: [[60, 180], [60, 400]] }, { id: 's5', half: 3.5, pts: [[180, 180], [190, 400]] }, { id: 's6', half: 3.5, pts: [[300, 200], [300, 400]] },
  { id: 's7', half: 3.5, pts: [[-180, 200], [-190, 400]] }, { id: 's8', half: 3.5, pts: [[-300, 220], [-310, 400]] },
  { id: 'w2', half: 4, pts: [[-400, 60], [-290, 60]] }, { id: 'w3', half: 4, pts: [[-400, -60], [-290, -60]] }, { id: 'w4', half: 3.5, pts: [[-400, -170], [-290, -170]] }, { id: 'w5', half: 3.5, pts: [[-340, -400], [-340, 60]] },
  { id: 'nn1', half: 4, pts: [[-400, -300], [400, -300]] }, { id: 'nn2', half: 3.5, pts: [[-400, -360], [400, -370]] }, { id: 'nn3', half: 3.5, pts: [[-150, -254], [-150, -400]] }, { id: 'nn4', half: 3.5, pts: [[100, -254], [100, -400]] }, { id: 'nn5', half: 3.5, pts: [[300, -254], [300, -400]] },
];
export const PARVIS: XZ[] = [[55, -41], [100, -41], [100, 41], [55, 41]];
export const CHATEAU: XZ[] = [[100, 29], [206, 29], [206, 58], [118, 58], [118, 41], [100, 41]];
/** Musée de l'Œuvre Notre-Dame: two stone houses on the west side of Place du Château. */
export const MUSEE: XZ[] = [[104, 40.5], [118.6, 40.5], [118.6, 61.5], [104, 61.5]];
export const GUTENBERG: XZ[] = [[-66, -28], [-20, -28], [-20, 24], [-66, 24]];
export const KLEBER: XZ[] = [[-126, -172], [-46, -172], [-46, -112], [-126, -112]];
export const ROHAN = { x0: 130, x1: 212, z0: 60, z1: 118 } as const;
export const KAMMERZELL = { x: 66, z: -41, w: 17, d: 10 } as const;
/** Christmas tree of Place Kléber. */
export const TREE: XZ = [-86, -142];
const OPEN: XZ[][] = [PARVIS, CHATEAU, MUSEE, GUTENBERG, KLEBER, [[98, -29], [214, -29], [214, 29], [98, 29]], [[ROHAN.x0, ROHAN.z0], [ROHAN.x1, ROHAN.z0], [ROHAN.x1, ROHAN.z1], [ROHAN.x0, ROHAN.z1]]];
export const inside = (p: readonly XZ[], x: number, z: number): boolean => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i]!, [d, e] = p[j]!; if (b > z !== e > z && x < ((d - a) * (z - b)) / (e - b) + a) c = !c; } return c; };
export function street(x: number, z: number): number { let d = 1e9; for (const l of STREETS) d = Math.min(d, lineDist(l, x, z)); return d; }
/** Where no house may stand. */
function closed(x: number, z: number): boolean {
  if (wet(x, z) < 0.3 || street(x, z) < -0.1 || OPEN.some((p) => inside(p, x, z))) return true;
  if (Math.hypot(x - TOWERS[0]![0], z - TOWERS[0]![1]) < 9 || (x > -312 && x < -238 && z > 86 && z < 214) || (Math.abs(x - KAMMERZELL.x) < KAMMERZELL.w / 2 + 0.5 && z < KAMMERZELL.z + 0.5 && z > KAMMERZELL.z - KAMMERZELL.d - 0.5)) return true;
  return Math.abs(x) > SIZE / 2 - 4 || Math.abs(z) > SIZE / 2 - 4;
}

// ───────── houses

/** How far the quay walls and the houses on the water stand out from the edge of the ground into the canal (their face is vertical, the ground is not). */
export const WATERFRONT = 1.9;
/** A plot: middle of the front, the direction the front looks (yaw in degrees), width and depth. */
export interface Lot { x: number; z: number; yaw: number; w: number; d: number; street: string; water: boolean }
const dirOf = (yaw: number): { f: XZ; r: XZ } => ({ f: [Math.sin(yaw * RAD), Math.cos(yaw * RAD)], r: [Math.cos(yaw * RAD), -Math.sin(yaw * RAD)] });
/** Point of a plot: u to the right of the front, v from the front to the back. */
export const onLot = (l: Lot, u: number, v: number): XZ => { const { f, r } = dirOf(l.yaw); return [l.x + r[0] * u - f[0] * v, l.z + r[1] * u - f[1] * v]; };
/** Does the point lie on the plot, with a margin? */
export const onPlot = (l: Lot, x: number, z: number, m = 0): boolean => { const { f, r } = dirOf(l.yaw), dx = x - l.x, dz = z - l.z, u = dx * r[0] + dz * r[1], v = -(dx * f[0] + dz * f[1]); return Math.abs(u) <= l.w / 2 + m && v >= -m && v <= l.d + m; };
/** Floor of a house on its plot: the lowest ground under it, on the water only the part on land. */
export const base = (l: Lot): number => { let y = 1e9; for (const u of [-0.45, 0, 0.45]) for (const v of l.water ? [0.55, 0.8, 0.97] : [0.05, 0.5, 0.95]) { const [x, z] = onLot(l, u * l.w, v * l.d); if (!l.water || wet(x, z) > 0.5) y = Math.min(y, ground(x, z)); } return y > 100 ? G : Math.round(y * 100) / 100; };
const corners = (l: Lot, m: number): XZ[] => [onLot(l, -l.w / 2 + m, m), onLot(l, l.w / 2 - m, m), onLot(l, l.w / 2 - m, l.d - m), onLot(l, -l.w / 2 + m, l.d - m)];
const apart = (A: XZ[], B: XZ[]): boolean => { for (const P of [A, B]) for (let i = 0; i < 4; i++) { const a = P[i]!, b = P[(i + 1) % 4]!, nx = b[1] - a[1], nz = a[0] - b[0], pa = A.map((p) => p[0] * nx + p[1] * nz), pb = B.map((p) => p[0] * nx + p[1] * nz); if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return true; } return false; };
/** Near the lines that are flown low: here every house is a house of its own, further away whole rows are one piece. */
export const core = (x: number, z: number): boolean => (x > -270 && x < 120 && z > 60 && z < 215) || (x > -75 && x < 240 && z > -75 && z < 180) || Math.hypot(x - TREE[0], z - TREE[1]) < 75 || (x > -170 && x < -30 && z > -40 && z < 120);
export function layout(): { lots: Lot[]; rows: Lot[]; backs: Back[]; yards: XZ[] } {
  const lots: Lot[] = [], rows: Lot[] = [], r = seeded(1277);
  const cells = new Map<number, XZ[][]>(), cell = (v: number): number => Math.floor(v / 45), add = (q: XZ[]): void => { const k = cell((q[0]![0] + q[2]![0]) / 2) * 1000 + cell((q[0]![1] + q[2]![1]) / 2), l = cells.get(k); if (l) l.push(q); else cells.set(k, [q]); };
  const free = (l: Lot): boolean => {
    const nu = Math.ceil(l.w / 1.5), nv = Math.ceil(l.d / 1.8);
    for (let u = 0; u <= nu; u++) for (let v = 0; v <= nv; v++) { const p = onLot(l, (u / nu - 0.5) * (l.w - 0.8), 0.6 + (v / nv) * (l.d - 1)); if (closed(p[0], p[1])) return false; }
    const c = corners(l, 0.3), mid = onLot(l, 0, l.d / 2), i = cell(mid[0]), j = cell(mid[1]);
    for (let p = i - 1; p <= i + 1; p++) for (let q = j - 1; q <= j + 1; q++) if (!(cells.get(p * 1000 + q) ?? []).every((o) => apart(o, c))) return false;
    return true;
  };
  const walk = (id: string, pts: XZ[], half: number, widths: number[], depths: number[], out: Lot[], want: (l: Lot) => boolean, sides = [1, -1], water = false): void => {
    for (const side of sides) for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i]!, b = pts[i + 1]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, nx = -uz * side, nz = ux * side, yaw = Math.atan2(-nx, -nz) / RAD;
      for (let t = -2; t < len + 1;) {
        let hit: Lot | null = null; const first = Math.floor(r() * widths.length);
        for (let k = 0; k < widths.length && !hit; k++) for (const d of depths) {
          const w = widths[(first + k) % widths.length]!, m = t + w / 2, l: Lot = { x: a[0] + ux * m + nx * half, z: a[1] + uz * m + nz * half, yaw, w, d, street: id, water };
          if (want(l) && free(l)) { hit = l; break; }
        }
        // A house on the water stands in it: its front goes down with the quay wall, the slope of the bank disappears under it
        if (hit && water) { const { f } = dirOf(hit.yaw); hit = { ...hit, x: hit.x + f[0] * WATERFRONT, z: hit.z + f[1] * WATERFRONT, d: hit.d + WATERFRONT }; }
        if (hit) { out.push(hit); add(corners(hit, 0.3)); t += hit.w; } else t += 1;
      }
    }
  };
  const near = (l: Lot): boolean => core(l.x, l.z), far = (l: Lot): boolean => !core(l.x, l.z);
  // Houses on the water of Petite France first, then the cathedral square, then the streets
  for (const id of ['c1', 'c2', 'c3']) { const w = WATER.find((q) => q.id === id)!; walk(id, w.pts, w.half + 0.1, [9, 11, 7.5, 13], id === 'c2' ? [8.6] : [13, 11, 8.6], lots, near, [1, -1], true); }
  walk('parvis-w', [[55.5, -36], [55.5, -6]], 0, [8, 9.5, 7], [12, 10], lots, near, [1]); walk('parvis-w2', [[55.5, 6], [55.5, 40]], 0, [8, 9.5, 7], [12, 10], lots, near, [1]);
  walk('parvis-s', [[99, 41.2], [57, 41.2]], 0, [9, 7.5, 10.5], [12, 10], lots, near, [-1]); walk('parvis-n', [[77, -41.2], [99, -41.2]], 0, [8, 7, 6.5], [12, 10], lots, near, [-1]);
  for (const s of STREETS) walk(s.id, s.pts, s.half, s.id === 'merciere' ? [7.5, 9, 6.5, 10] : [7, 8.5, 10, 12, 6.5], [13, 11, 9], lots, near);
  walk('kleber', [[-126, -112.5], [-46, -112.5]], 0, [10, 12, 9], [13, 11], lots, near, [1]); walk('kleber-n', [[-46, -172.4], [-126, -172.4]], 0, [10, 12, 9], [13, 11], lots, near, [1]);
  walk('gutenberg', [[-20, 24.5], [-66, 24.5]], 0, [9, 10.5, 8], [12, 10], lots, near, [-1]); walk('chateau-e', [[206.5, 20], [206.5, 58]], 0, [9, 11], [12], lots, near, [-1]);
  for (const s of STREETS) walk(s.id, s.pts, s.half, [30, 24, 18, 12], [14, 12, 10], rows, far);
  // The insides of the blocks: a wing behind most houses, back houses across the end of the yards, workshops and sheds in what is left, so that the
  // blocks seen from above are full of roofs and small yards instead of rings of fronts around an empty square
  const backs: Back[] = [], yards: XZ[] = [], rb = seeded(1584);
  const put = (l: Lot, u: number, v: number, w: number, d: number, kind: Back['kind'], floors: number): boolean => {
    for (const k of [1, 0.7, 0.5]) { const [x, z] = onLot(l, u, v), c: Back = { x, z, yaw: l.yaw, w, d: d * k, street: l.street, water: false, kind, floors }; if (c.d >= 3 && free(c)) { backs.push(c); add(corners(c, 0.3)); return true; } }
    return false;
  };
  for (const l of [...lots.filter((q) => !q.water), ...rows]) {
    // a row stands for several houses: a wing every nine metres or so
    const n = Math.max(1, Math.round(l.w / 9)), pw = l.w / n;
    for (let i = 0; i < n; i++) {
      const u0 = -l.w / 2 + pw * (i + 0.5), side = rb() < 0.5 ? -1 : 1, ww = Math.min(pw - 1, 3.6 + rb() * 2.6), len = 5 + rb() * 9;
      if (rb() < 0.72 && ww >= 3) put(l, u0 + side * (pw / 2 - ww / 2), l.d, ww, len, 'wing', 1 + Math.floor(rb() * 2.6));
      if (rb() < 0.45) { const gap = 4.5 + rb() * 6; put(l, u0, l.d + gap, Math.max(4, pw - 0.6 - rb() * 2), 5 + rb() * 4, rb() < 0.3 ? 'shed' : 'house', 1 + Math.floor(rb() * 2.4)); }
    }
  }
  // Views and starts that must stay open: the spots of the map and the spawns
  const KEEP: [number, number, number][] = [[-226, 190, 10], [-272, 210, 12], [-150, 148, 8], [226, 122, 8], [-121, -126, 8], [10, 0, 8], [76, -20, 8], [-36, -124, 12]];
  // and the line of the race around the cathedral, which cuts across some yards
  const TOUR: XZ[] = [[70, 0], [10, 0], [-34, -6], [-40, -70], [-60, -126], [-10, -43], [150, -37], [220, -37], [220, 2], [203, 31], [150, 44], [110, 34], [70, 0]];
  const seg = (x: number, z: number, a: XZ, c: XZ): number => { const dx = c[0] - a[0], dz = c[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz); };
  const kept = (c: Lot): boolean => KEEP.some(([x, z, r]) => Math.hypot(c.x - x, c.z - z) < r + Math.max(c.w, c.d) / 2) || TOUR.some((a, i) => i > 0 && seg(c.x, c.z, TOUR[i - 1]!, a) < 9 + Math.max(c.w, c.d) / 2);
  for (let i = backs.length - 1; i >= 0; i--) if (kept(backs[i]!)) backs.splice(i, 1);
  // What is still empty: workshops and sheds turned like the nearest house, every other place stays a yard, some with a tree
  const all = [...lots, ...rows];
  for (let z = -SIZE / 2 + 8; z < SIZE / 2 - 8; z += 6.5) for (let x = -SIZE / 2 + 8; x < SIZE / 2 - 8; x += 6.5) {
    const jx = x + (rb() - 0.5) * 2.5, jz = z + (rb() - 0.5) * 2.5;
    if (closed(jx, jz) || street(jx, jz) < 2.5) continue;
    let near: Lot | null = null, best = 30; for (const l of all) { const d = Math.hypot(l.x - jx, l.z - jz); if (d < best) { best = d; near = l; } }
    if (!near) continue;
    const roll = rb(), w = 4 + rb() * 5, d = 4 + rb() * 5;
    const c: Back = { ...near, x: jx, z: jz, w, d, kind: roll < 0.45 ? 'shed' : 'house', floors: 1 + Math.floor(rb() * 2), water: false };
    const { f } = dirOf(near.yaw); c.x += f[0] * d / 2; c.z += f[1] * d / 2;
    if (roll < 0.62 && !kept(c) && free(c)) { backs.push(c); add(corners(c, 0.3)); }
    else if (roll > 0.8 && free({ ...c, w: 5, d: 5 })) yards.push([jx, jz]);
  }
  return { lots, rows, backs, yards };
}
export interface Back extends Lot { kind: 'wing' | 'house' | 'shed'; floors: number }
