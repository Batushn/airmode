/** Small deterministic random generator (mulberry32) with the distributions the plant builders need. */
export class Rng {
  private s: number;
  constructor(seed: number) { this.s = (seed * 2654435761) >>> 0 || 1; }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number): number { return a + (b - a) * this.next(); }
  /** Symmetric around 0 with the given amplitude. */
  spread(a: number): number { return (this.next() * 2 - 1) * a; }
  /** Roughly normal, standard deviation 1. */
  gauss(): number { return (this.next() + this.next() + this.next() + this.next() - 2) * 1.732; }
  int(n: number): number { return Math.min(n - 1, Math.floor(this.next() * n)); }
  pick<T>(a: readonly T[]): T { return a[this.int(a.length)]!; }
  chance(p: number): boolean { return this.next() < p; }
  /** Integer with the expected value v. */
  round(v: number): number { return Math.floor(v + this.next()); }
}

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Value noise 0..1 in three dimensions, for surfaces that need no particular look. */
export function noise3(x: number, y: number, z: number, seed = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = x - xi, fy = y - yi, fz = z - zi;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
  const h = (i: number, j: number, k: number): number => {
    let n = Math.imul(xi + i, 374761393) + Math.imul(yi + j, 668265263) + Math.imul(zi + k, 2147483647) + Math.imul(seed, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const a = lerp(lerp(h(0, 0, 0), h(1, 0, 0), ux), lerp(h(0, 1, 0), h(1, 1, 0), ux), uy);
  const b = lerp(lerp(h(0, 0, 1), h(1, 0, 1), ux), lerp(h(0, 1, 1), h(1, 1, 1), ux), uy);
  return lerp(a, b, uz);
}
export function fbm3(x: number, y: number, z: number, octaves: number, seed = 0): number {
  let v = 0, a = 0.5, n = 0;
  for (let i = 0; i < octaves; i++) { v += a * noise3(x, y, z, seed + i * 17); n += a; a *= 0.5; x *= 2.03; y *= 2.03; z *= 2.03; }
  return v / n;
}
