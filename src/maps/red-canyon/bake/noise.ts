// Gradient noise for the offline generator.
const P = new Uint8Array(1024);
{ let a = 0x5eed; const r = (): number => { a = (Math.imul(a, 1103515245) + 12345) & 0x7fffffff; return a / 0x7fffffff; };
  const p = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j]!, p[i]!]; } for (let i = 0; i < 1024; i++) P[i] = p[i & 255]!; }
export const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const f = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const G2 = [1, 0, -1, 0, 0, 1, 0, -1, 0.7071, 0.7071, -0.7071, 0.7071, 0.7071, -0.7071, -0.7071, -0.7071];
/** -1..1 */
export function n2(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y), dx = x - xi, dy = y - yi, X = xi & 255, Y = yi & 255, s = seed & 255;
  const g = (i: number, j: number): number => { const h = (P[P[P[X + i]! + Y + j]! + s]! & 7) * 2; return G2[h]! * (dx - i) + G2[h + 1]! * (dy - j); };
  const u = f(dx), v = f(dy);
  return 1.5 * lerp(lerp(g(0, 0), g(1, 0), u), lerp(g(0, 1), g(1, 1), u), v);
}
const g3 = (h: number, x: number, y: number, z: number): number => { const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
export function n3(x: number, y: number, z: number, seed = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), dx = x - xi, dy = y - yi, dz = z - zi, X = (xi + seed * 17) & 255, Y = yi & 255, Z = zi & 255;
  const u = f(dx), v = f(dy), w = f(dz);
  const A = P[X]! + Y, B = P[X + 1]! + Y, AA = P[A]! + Z, AB = P[A + 1]! + Z, BA = P[B]! + Z, BB = P[B + 1]! + Z;
  return lerp(
    lerp(lerp(g3(P[AA]! & 15, dx, dy, dz), g3(P[BA]! & 15, dx - 1, dy, dz), u), lerp(g3(P[AB]! & 15, dx, dy - 1, dz), g3(P[BB]! & 15, dx - 1, dy - 1, dz), u), v),
    lerp(lerp(g3(P[AA + 1]! & 15, dx, dy, dz - 1), g3(P[BA + 1]! & 15, dx - 1, dy, dz - 1), u), lerp(g3(P[AB + 1]! & 15, dx, dy - 1, dz - 1), g3(P[BB + 1]! & 15, dx - 1, dy - 1, dz - 1), u), v), w);
}
export const fbm2 = (x: number, y: number, oct: number, seed = 0): number => { let s = 0, a = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * n2(x, y, seed + i * 7); n += a; a *= 0.5; x = x * 2.03 + 11.3; y = y * 2.03 - 7.1; } return s / n; };
/** Integer hash 0..1 */
export const hash = (i: number, j: number, s = 0): number => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 2147483647 ^ 0x2545f491); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const V = { cell: 0, edge: 0 };
/** Jittered cells: a random value of the cell (0..1) and the distance to the nearest border, in cells. The result is reused. */
export function cells(x: number, y: number, seed: number): typeof V {
  const xi = Math.floor(x), yi = Math.floor(y);
  let d1 = 9, d2 = 9, c = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const X = xi + i, Y = yi + j, px = X + 0.12 + 0.76 * hash(X, Y, seed), py = Y + 0.12 + 0.76 * hash(X, Y, seed + 1), d = Math.hypot(px - x, py - y);
    if (d < d1) { d2 = d1; d1 = d; c = hash(X, Y, seed + 2); } else if (d < d2) d2 = d;
  }
  V.cell = c; V.edge = d2 - d1;
  return V;
}
