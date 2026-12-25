// The drawings of the tower: grid, levels, which bay is poured on which level and what stands along the facades.
// The geometry, the course and the dressing of the map all read them, so that nothing ends up in a wall.
import { area, type P2 } from '../../world/prefabs/industrial/kit';

export const BAY = 7.5, NX = 5, NZ = 4;
/** Height of the lobby and of all other storeys, slab thickness, cantilever at the facade and at inner voids. */
export const LOBBY = 5.4, FH = 3.5, T = 0.28, EDGE = 1.1, RIM = 0.35;
export const TOP = 14;
/** Grid lines in the frame of the tower: x to the east, z to the south. */
export const GX = (i: number): number => (i - NX / 2) * BAY;
export const GZ = (j: number): number => (j - NZ / 2) * BAY;
/** Floor level of a storey, 0 is the ground slab. */
export const LEVEL = (f: number): number => (f <= 0 ? 0 : LOBBY + (f - 1) * FH);
export const HALF_X = (NX * BAY) / 2, HALF_Z = (NZ * BAY) / 2;

/** Highest slab of every bay, rows from north to south. The west half is one pour ahead, the north-east corner stays a terrace. */
const ROOF = [
  [14, 14, 14, 13, 9],
  [14, 14, 14, 13, 9],
  [14, 14, 0, 13, 12],
  [14, 14, 13, 13, 12],
];
export const isAtrium = (i: number, j: number): boolean => i === 2 && j === 2;
export const isCore = (i: number, j: number): boolean => i === 2 && j === 1;
/** Two storeys in one: the slab of level 7 is missing in the south-west corner. */
const terrace = (i: number, j: number): boolean => (i === 0 && j >= 2) || (i === 1 && j === 3);
/** The entrance hall south of the atrium is two storeys high: the way out of the dive. */
const hall = (i: number, j: number): boolean => i === 2 && j === 3;
export const roof = (i: number, j: number): number => (i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : ROOF[j]![i]!);
export const has = (f: number, i: number, j: number): boolean => {
  if (roof(i, j) < 0) return false;
  if (isAtrium(i, j)) return f === 0;
  return f <= roof(i, j) && !(f === 7 && terrace(i, j)) && !(f === 1 && hall(i, j));
};
/** Clear openings of the core and of the material shaft, [x0, z0, x1, z1]. */
export type Rect = [x0: number, z0: number, x1: number, z1: number];
export const SHAFTS: Rect[] = [[-3.6, -7.35, -0.1, -4.03], [0.1, -7.35, 3.6, -4.03]];
export const STAIR: Rect = [-2.1, -3.77, 3.6, -0.15];
export const HATCH: Rect = [GX(3) + 2.05, GZ(0) + 2.05, GX(4) - 2.05, GZ(1) - 2.05];
export const HATCH_FLOORS = [2, 6] as const;

/**
 * Facades, one letter per bay. South and north from west to east, east and west from north to south.
 *   . open   r guard rail   b brick with windows   B brick with a large opening   h wall under construction
 */
export const FACADE: { s: string; e: string; n: string; w: string }[] = [
  { s: '....b', e: 'b.h.', n: 'b...b', w: 'bh..' },
  { s: 'bB.Bb', e: 'brB.', n: 'bBrbb', w: 'bbr.' },
  { s: 'bbrBh', e: 'Br.b', n: 'bbBrb', w: 'Bbhr' },
  { s: 'hrrbr', e: 'hrr.', n: 'bhrbr', w: 'bhr.' },
  { s: 'rr.hr', e: 'rrrr', n: 'hr.rb', w: 'hrrr' },
  { s: 'r.r.r', e: 'r.rr', n: 'b.rhr', w: 'bbhr' },
  { s: '.rrr.', e: 'rrr.', n: 'rr.rr', w: 'rr..' },
  { s: 'rrrrr', e: 'r.rr', n: 'rrrr.', w: 'rrrr' },
  { s: 'rr.rr', e: '.rrr', n: 'r.rr.', w: 'r.rr' },
  { s: '.rrr.', e: 'rrrr', n: 'rrr.r', w: 'rrr.' },
  { s: 'r.rr.', e: 'rr.r', n: 'rr.rr', w: '.rrr' },
  { s: '..r.r', e: 'rrrr', n: '...rr', w: '....' },
  { s: '..r.r', e: 'rr.r', n: '...r.', w: '....' },
  { s: '..rrr', e: 'rrrr', n: '...rr', w: '....' },
  { s: 'rrrrr', e: 'rrrr', n: 'rrrrr', w: 'rrrr' },
];

/** Union of rectangles minus others, as loops for a slab or a wall. Rectangles that touch become one piece without joints. */
export function outline(add: Rect[], cut: Rect[] = []): { outer: P2[]; holes: P2[][] }[] {
  const cuts = (v: number[]): number[] => [...new Set(v.map((q) => Math.round(q * 1e4) / 1e4))].sort((a, b) => a - b);
  const all = [...add, ...cut], xs = cuts(all.flatMap((r) => [r[0], r[2]])), zs = cuts(all.flatMap((r) => [r[1], r[3]])), W = xs.length - 1, H = zs.length - 1;
  const inside = (r: Rect, x: number, z: number): boolean => x > r[0] && x < r[2] && z > r[1] && z < r[3];
  const fill = Array.from({ length: W * H }, (_, k) => { const i = k % W, j = Math.floor(k / W), x = (xs[i]! + xs[i + 1]!) / 2, z = (zs[j]! + zs[j + 1]!) / 2; return add.some((r) => inside(r, x, z)) && !cut.some((r) => inside(r, x, z)); });
  const on = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < W && j < H && fill[j * W + i]!;
  // Border edges with the solid side on the left
  const edges = new Map<number, [i: number, j: number][]>(), key = (i: number, j: number): number => j * (W + 1) + i;
  const edge = (i: number, j: number, a: number, b: number): void => { const l = edges.get(key(i, j)); if (l) l.push([a, b]); else edges.set(key(i, j), [[a, b]]); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!on(i, j)) continue;
    if (!on(i, j - 1)) edge(i, j, i + 1, j);
    if (!on(i + 1, j)) edge(i + 1, j, i + 1, j + 1);
    if (!on(i, j + 1)) edge(i + 1, j + 1, i, j + 1);
    if (!on(i - 1, j)) edge(i, j + 1, i, j);
  }
  const loops: P2[][] = [];
  for (const [start, list] of edges) while (list.length) {
    let i = start % (W + 1), j = Math.floor(start / (W + 1)), di = 0, dj = 0;
    const loop: P2[] = [];
    for (;;) {
      const out = edges.get(key(i, j))!;
      if (!out.length) break;
      // Where two pieces only touch at a corner the left turn keeps them apart
      const n = out.length > 1 && (di || dj) ? out.findIndex(([a, b]) => di * (b - j) - dj * (a - i) > 0) : 0;
      const [a, b] = out.splice(Math.max(0, n), 1)[0]!;
      if (Math.sign(a - i) !== di || Math.sign(b - j) !== dj) loop.push([xs[i]!, zs[j]!]);
      di = Math.sign(a - i); dj = Math.sign(b - j); i = a; j = b;
      if (key(i, j) === start) break;
    }
    // The start may lie in the middle of an edge
    const [p, q, r] = [loop[loop.length - 1]!, loop[0]!, loop[1]!];
    if ((p[0] === q[0] && q[0] === r[0]) || (p[1] === q[1] && q[1] === r[1])) loop.shift();
    loops.push(loop);
  }
  const outer = loops.filter((l) => area(l) > 0).map((l) => ({ outer: l, holes: [] as P2[][] }));
  for (const h of loops) {
    if (area(h) > 0) continue;
    // Just inside the hole's first corner there is solid material of its owner next to it
    const [x, z] = h[0]!;
    (outer.length === 1 ? outer[0] : outer.find((o) => contains(o.outer, x, z)))?.holes.push(h);
  }
  return outer;
}
function contains(p: P2[], x: number, z: number): boolean {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [ax, az] = p[i]!, [bx, bz] = p[j]!; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c; }
  return c;
}

/** Slab of level f as rectangles; free edges reach over the grid lines. */
export function slabRects(f: number): Rect[] {
  const out: Rect[] = [];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    if (!has(f, i, j)) continue;
    const e = (ni: number, nj: number): number => (has(f, ni, nj) ? 0 : roof(ni, nj) < 0 ? EDGE : RIM);
    out.push([GX(i) - e(i - 1, j), GZ(j) - e(i, j - 1), GX(i + 1) + e(i + 1, j), GZ(j + 1) + e(i, j + 1)]);
  }
  return out;
}
export function slabCuts(f: number): Rect[] {
  if (f === 0) return [];
  return [...SHAFTS, STAIR, ...(f >= HATCH_FLOORS[0] && f <= HATCH_FLOORS[1] ? [HATCH] : [])];
}
