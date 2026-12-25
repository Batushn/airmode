// The ground under and around the park: dug out below the concrete, flat streets, a hill to surf in the north. Heights are exact here, tests and courses read them.
import { deflateSync } from 'fflate';
import { ISLES, isleRing, PARK, poolRing, snakeRing, toRing } from './plan';

export const SIZE = 256, RES = 513;
const CELL = SIZE / (RES - 1), PAINT = 512;
export const HILL = { x: 29, z: -66, r: 14, h: 3.3 } as const;

const hash = (x: number, z: number): number => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x: number, z: number): number => { const i = Math.floor(x), j = Math.floor(z), e = (t: number) => t * t * (3 - 2 * t), u = e(x - i), v = e(z - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const fbm = (x: number, z: number): number => noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1) * 0.3 + noise(x * 4.3, z * 4.3 + 3) * 0.15;
const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const inRect = (x: number, z: number, x0: number, z0: number, x1: number, z1: number): number => Math.min(x - x0, x1 - x, z - z0, z1 - z);
/** Distance into the slab, chamfered corners included. */
const inPark = (x: number, z: number): number => { const { x0, x1, z0, z1, chamfer: c } = PARK, dx = Math.min(x - x0, x1 - x), dz = Math.min(z - z0, z1 - z); return Math.min(dx, dz, (dx + dz - c) / Math.SQRT2); };

const near = (ring: [number, number][], grow: number): ((x: number, z: number) => number) => {
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]), b = [Math.min(...xs) - grow, Math.min(...zs) - grow, Math.max(...xs) + grow, Math.max(...zs) + grow] as const;
  return (x, z) => (x < b[0] || x > b[2] || z < b[1] || z > b[3] ? 99 : toRing(ring, x, z));
};
const pool = near(poolRing, 2), snake = near(snakeRing, 2), isles = ISLES.map((i) => near(isleRing(i), 2));

/** Basketball court, level. */
const COURT = [-39.2, -72.4, -4.8, -51.6] as const;

function shape(x: number, z: number): number {
  const p = inPark(x, z);
  if (p > 0.2) {
    let h = -0.35;
    // The steps of the ground stay hidden under the slab around each hole
    if (pool(x, z) < 1.1) h = -3.7;
    if (snake(x, z) < 1.1) h = -2.7;
    for (const i of isles) { const d = i(x, z); if (d < -0.05) h = 0.14 + 0.3 * clamp(-d / 2.4); }
    return h;
  }
  // Roads bring their own bed
  if (5.4 - Math.abs(x + 60.5) > 0 || 5.4 - Math.abs(z - 64) > 0 || Math.max(Math.abs(x + 60.5), Math.abs(z - 64)) < 11) return -0.12;
  const q = clamp(1 - Math.hypot(x - HILL.x, z - HILL.z) / HILL.r), lawn = clamp(inRect(x, z, -52, -80, 52, -51) / 4) * clamp(-inRect(x, z, ...COURT) / 3);
  return HILL.h * q * q * (3 - 2 * q) + lawn * (fbm(x * 0.12, z * 0.12) - 0.42) * 0.55;
}

let grid: Float32Array | undefined;
const heights = (): Float32Array => {
  if (!grid) { grid = new Float32Array(RES * RES); for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) grid[j * RES + i] = Math.round(shape(i * CELL - SIZE / 2, j * CELL - SIZE / 2) * 100) / 100; }
  return grid;
};
/** Height of the ground, the same as in the terrain. */
export function ground(x: number, z: number): number {
  const h = heights(), u = Math.min(RES - 1.001, Math.max(0, (x + SIZE / 2) / CELL)), v = Math.min(RES - 1.001, Math.max(0, (z + SIZE / 2) / CELL)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * RES + i;
  return (h[k]! * (1 - a) + h[k + 1]! * a) * (1 - b) + (h[k + RES]! * (1 - a) + h[k + RES + 1]! * a) * b;
}

function pack(bytes: Uint8Array): string {
  const z = deflateSync(bytes, { level: 6 });
  let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
}
export function sculpt(): string {
  const h = heights(), d = new Int16Array(h.length);
  for (let i = 0; i < h.length; i++) d[i] = Math.round(h[i]! * 100);
  return pack(new Uint8Array(d.buffer));
}

type Rect = readonly [x0: number, z0: number, x1: number, z1: number];
/** Paved squares, yards of asphalt, and the lawns that are cut out of the paving. */
const PAVED: Rect[] = [[-55, -86, 53, 58.4], [-69, -48, -64, 84], [-92, -30, -66, -4], [-69, 69, 128, 72]], YARD: Rect[] = [[52, -86, 85, 58.4]];
const LAWNS: Rect[] = [[-51.5, -81.5, -3.6, -51.2], [3.4, -81.5, 51, -50.5], [-54.6, -28, -51.2, 50], [-46, 47.8, -21, 57], [-15, 48.6, 33, 57], [48.4, -24, 54, 30]];
/** paint0 paving, paint1 asphalt, paint2 bare earth under the trees. */
export function paint(): string {
  const d = new Uint8Array(PAINT * PAINT * 4), edge = (r: Rect, x: number, z: number): number => inRect(x, z, r[0], r[1], r[2], r[3]);
  for (let j = 0; j < PAINT; j++) for (let i = 0; i < PAINT; i++) {
    const x = (i / (PAINT - 1) - 0.5) * SIZE, z = (j / (PAINT - 1) - 0.5) * SIZE, q = (j * PAINT + i) * 4;
    let lawn = -9, paved = -9, yard = -9;
    for (const r of LAWNS) lawn = Math.max(lawn, edge(r, x, z)); for (const r of PAVED) paved = Math.max(paved, edge(r, x, z)); for (const r of YARD) yard = Math.max(yard, edge(r, x, z));
    lawn = Math.min(lawn, -edge(COURT, x, z));
    const park = inPark(x, z);
    if (park > 0) { lawn = Math.max(-9, ...isles.map((f) => -f(x, z))); paved = 9; }
    d[q] = 255 * clamp(Math.min(paved, -lawn) / 0.5 + 0.5);
    d[q + 1] = 255 * clamp(Math.min(yard, -lawn) / 0.5 + 0.5);
    // Trodden shortcuts and roots
    d[q + 2] = 255 * clamp((fbm(x * 0.22, z * 0.22) - 0.56) * 5) * clamp(lawn / 1.5) * 0.8;
  }
  return pack(d);
}
