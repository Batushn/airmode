// Drawing of the skate park: outlines of everything that is dug into the slab. Ground, prefabs and courses read it, so that they agree.
export type P2 = [x: number, z: number];

/** Top of the concrete. */
export const SLAB = 0.05;
export const PARK = { x0: -49, x1: 46, z0: -26.5, z1: 38, chamfer: 4 } as const;
/** Brick viaduct of the tram, arches every 11 m. Arch i of the middle section stands at -38.5 + 11 i. */
export const RAIL = { z: -36, deck: 9, width: 9, span: 11, half: 132 } as const;
export const arch = (i: number): number => -38.5 + 11 * i;
export const POOL = { x: -6, z: 4, deep: 2.9, shallow: 1.7 } as const;
export const SNAKE = { x: -34.5, z0: 24, z1: -17, half: 3.3, depth: 1.8 } as const;
export const DEPOT = { x: 66, z: 10, half: 24 } as const;

/** Smooth closed curve through the points, `n` samples of equal length, counter-clockwise seen from above with +z down the page. */
function closed(ctrl: P2[], n: number): P2[] {
  const m = ctrl.length, fine: P2[] = [];
  for (let i = 0; i < m; i++) for (let k = 0; k < 24; k++) {
    const t = k / 24, [a, b, c, d] = [-1, 0, 1, 2].map((q) => ctrl[(i + q + m) % m]!) as [P2, P2, P2, P2];
    fine.push([0, 1].map((q) => 0.5 * (2 * b[q]! + (c[q]! - a[q]!) * t + (2 * a[q]! - 5 * b[q]! + 4 * c[q]! - d[q]!) * t * t + (3 * b[q]! - a[q]! - 3 * c[q]! + d[q]!) * t ** 3)) as P2);
  }
  return even(fine, n);
}
function even(p: P2[], n: number): P2[] {
  const len = [0];
  for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]!; len.push(len[i]! + Math.hypot(q[0] - p[i]![0], q[1] - p[i]![1])); }
  const out: P2[] = [];
  for (let k = 0, i = 0; k < n; k++) { const s = (k / n) * len[p.length]!; while (len[i + 1]! <= s) i++; const t = (s - len[i]!) / (len[i + 1]! - len[i]!), a = p[i]!, b = p[(i + 1) % p.length]!; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  let area = 0; for (let i = 0; i < n; i++) { const a = out[i]!, b = out[(i + 1) % n]!; area += a[0] * b[1] - b[0] * a[1]; }
  return area > 0 ? out.reverse() : out;
}

/** Kidney, the deep end in the east. */
export const poolRing: P2[] = closed(([[11, 0.5], [9, 5.2], [4, 6.2], [0, 4.4], [-4.5, 5.5], [-9.4, 5.2], [-11.2, 0], [-8.5, -5.4], [-2.5, -6.6], [4, -6.6], [9, -5]] as P2[]).map(([x, z]): P2 => [x + POOL.x, z + POOL.z]), 96);
export const poolDepth = (x: number): number => { const t = Math.min(1, Math.max(0, (x - POOL.x + 9) / 16)); return POOL.shallow + (POOL.deep - POOL.shallow) * t * t * (3 - 2 * t); };

export const snakeX = (z: number): number => SNAKE.x + 1.8 * Math.sin(((z - 4) / 20) * Math.PI * 2) * Math.min(1, Math.max(0, Math.min(SNAKE.z0 - z, z - SNAKE.z1) / 5));
export const snakeRing: P2[] = (() => {
  const n = 60, mid: P2[] = Array.from({ length: n + 1 }, (_, i) => { const z = SNAKE.z0 + ((SNAKE.z1 - SNAKE.z0) * i) / n; return [snakeX(z), z]; }), l: P2[] = [], r: P2[] = [];
  mid.forEach(([x, z], i) => { const a = mid[Math.max(0, i - 1)]!, b = mid[Math.min(n, i + 1)]!, k = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / k, v = (b[1] - a[1]) / k; l.push([x + v * SNAKE.half, z - u * SNAKE.half]); r.push([x - v * SNAKE.half, z + u * SNAKE.half]); });
  const cap = ([x, z]: P2, from: number): P2[] => Array.from({ length: 11 }, (_, i) => { const a = from + ((i + 1) / 12) * Math.PI; return [x + Math.cos(a) * SNAKE.half, z + Math.sin(a) * SNAKE.half]; });
  // Up the east side, around the north end, down the west side, around the south end
  const east = l[0]![0] > r[0]![0] ? l : r, west = east === l ? r : l;
  return even([...east, ...cap(mid[n]!, 0).map(([x, z]): P2 => [x, 2 * mid[n]![1] - z]), ...[...west].reverse(), ...cap(mid[0]!, 0).reverse()], 132);
})();

/** Raised lawns with trees in the slab: centre, half size, corner radius. */
export const ISLES = [{ x: -14, z: 27.5, hx: 7, hz: 2.6, r: 2.2 }, { x: 13.6, z: 9.5, hx: 2.6, hz: 7, r: 2.2 }, { x: -24, z: 33.4, hx: 3.4, hz: 2, r: 1.9 }] as const;
export const isleRing = (i: (typeof ISLES)[number], grow = 0): P2[] => {
  const out: P2[] = [], r = i.r + grow, ax = i.hx - i.r, az = i.hz - i.r;
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]] as const) for (let k = 0; k <= 8; k++) { const a = ((a0 + (90 * k) / 8) * Math.PI) / 180; out.push([i.x + sx * ax + Math.cos(a) * r, i.z + sz * az + Math.sin(a) * r]); }
  return out.reverse();
};

/** Signed distance to a ring, negative inside. */
export function toRing(ring: P2[], x: number, z: number): number {
  let d = 1e9, inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[j]!, [bx, bz] = ring[i]!, l = (bx - ax) ** 2 + (bz - az) ** 2 || 1e-9, t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l));
    d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)));
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside ? -d : d;
}
