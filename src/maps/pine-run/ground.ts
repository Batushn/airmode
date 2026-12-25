// The ground of the valley. Heights are exact here, so that gates, bridges, courses and tests can read them.
import { deflateSync } from 'fflate';
import { BROOK_IN, BROOK_OUT, CABIN, CLEARING, closest, COVERED, curve, FOOTLOG, LAKE, ROADS, SPRING, TOWER, TRAIL_EAST, TRAIL_SOUTH, TRAIL_WEST, type XZ, YARD } from './plan';

export const SIZE = 384, RES = 513;
const CELL = SIZE / (RES - 1), PAINT = 512;

const hash = (x: number, z: number): number => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x: number, z: number): number => { const i = Math.floor(x), j = Math.floor(z), e = (t: number) => t * t * (3 - 2 * t), u = e(x - i), v = e(z - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
export const fbm = (x: number, z: number): number => noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1) * 0.3 + noise(x * 4.3, z * 4.3 + 3) * 0.15;
const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Distance to a polyline, looked up in a coarse grid. */
function field(lines: XZ[][]): (x: number, z: number) => { d: number; line: number; i: number } {
  const G = 97, step = SIZE / (G - 1), near = lines.map((l) => { const g = new Uint16Array(G * G); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) g[j * G + i] = closest(l, i * step - SIZE / 2, j * step - SIZE / 2).i; return g; });
  return (x, z) => {
    let d = Infinity, line = 0, at = 0;
    const gx = Math.min(G - 1, Math.max(0, Math.round((x + SIZE / 2) / step))), gz = Math.min(G - 1, Math.max(0, Math.round((z + SIZE / 2) / step)));
    lines.forEach((l, k) => {
      const c = near[k]![gz * G + gx]!;
      for (let i = Math.max(0, c - 7); i <= Math.min(l.length - 1, c + 7); i++) { const q = Math.hypot(l[i]![0] - x, l[i]![1] - z); if (q < d) { d = q; line = k; at = i; } }
    });
    return { d, line, i: at };
  };
}
const brooks = [BROOK_IN, BROOK_OUT].map((l) => curve(l)), toBrook = field(brooks);
const ways = [TRAIL_EAST, TRAIL_WEST, TRAIL_SOUTH, ...ROADS].map((l) => curve(l)), toWay = field(ways);
/** Half width of the trodden or driven bed. */
const HALF = [0.75, 0.75, 0.75, 1.7, 1.9];

/** Level places: x, z, radius, blend, height. */
const LEVELS: [number, number, number, number, number][] = [
  [YARD.x, YARD.z, YARD.r - 3, 14, YARD.y], [COVERED[0], COVERED[1], 11, 20, 3.55], [FOOTLOG[0], FOOTLOG[1], 9, 18, 3.5], [SPRING[0], SPRING[1], 4.5, 20, 1.4], [CABIN[0], CABIN[1], 6.5, 9, 1.6],
];
export const lakeEdge = (x: number, z: number): number => { const dx = (x - LAKE.x) / LAKE.rx, dz = (z - LAKE.z) / LAKE.rz; return Math.hypot(dx, dz) * (0.86 + 0.28 * noise(x * 0.055 + 4, z * 0.055)); };

function base(x: number, z: number): number {
  const r = Math.hypot(x, z), valley = 0.12 + 0.88 * smooth(10, 62, toBrook(x, z).d);
  let h = 1.9 + 5.6 * Math.max(0, fbm(x * 0.017 + 3, z * 0.017) - 0.22) * (0.35 + 0.65 * valley) + 17 * smooth(92, 200, r) * valley * (0.45 + 0.9 * noise(x * 0.013 + 9, z * 0.013));
  h += 0.55 * (fbm(x * 0.11, z * 0.11) - 0.5);
  const t = Math.hypot(x - TOWER.x, z - TOWER.z) * (0.9 + 0.2 * noise(x * 0.09, z * 0.09));
  h = lerp(h, 3 + TOWER.rise, smooth(33, 6.5, t));
  h = lerp(h, CLEARING.y(z), smooth(CLEARING.r + 12, CLEARING.r - 4, Math.hypot(x - CLEARING.x, z - CLEARING.z)));
  for (const [lx, lz, lr, lf, ly] of LEVELS) h = lerp(h, ly, smooth(lr + lf, lr, Math.hypot(x - lx, z - lz)));
  return h;
}
/** The bed of a trail follows the ground, but without its bumps. */
const beds = ways.map((l, k) => {
  const raw = l.map(([x, z]) => base(x, z)), w = k < 3 ? 6 : 10;
  return raw.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - w); j <= Math.min(raw.length - 1, i + w); j++) { const q = 1 - Math.abs(j - i) / (w + 1); s += raw[j]! * q; n += q; } return s / n; });
});
function shape(x: number, z: number): number {
  let h = base(x, z);
  const way = toWay(x, z), half = HALF[way.line]!;
  if (way.d < half + 4) h = lerp(beds[way.line]![way.i]! - 0.1, h, smooth(half, half + 3.6, way.d));
  const e = lakeEdge(x, z);
  if (e < 1.36) h = lerp(LAKE.bed, h, smooth(0.74, 1.36, e));
  // no canal: bays and shallow banks, but not where something spans it
  const b = toBrook(x, z), free = smooth(11, 22, Math.min(Math.hypot(x - COVERED[0], z - COVERED[1]), Math.hypot(x - FOOTLOG[0], z - FOOTLOG[1]))), bay = free * smooth(0.42, 0.8, noise(x * 0.085 + 11, z * 0.085 + 2)), wide = 1.2 + 0.9 * noise(x * 0.14, z * 0.14) + 2 * bay;
  if (b.d < 15) h = lerp(Math.min(h, -0.65), h, smooth(wide, 6.2 + 2 * noise(x * 0.07 + 5, z * 0.07) + 5.5 * bay + 1.6 * free * noise(x * 0.31, z * 0.31), b.d));
  return h;
}

let grid: Float32Array | undefined;
export const heights = (): Float32Array => {
  if (!grid) { grid = new Float32Array(RES * RES); for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) grid[j * RES + i] = Math.round(shape(i * CELL - SIZE / 2, j * CELL - SIZE / 2) * 100) / 100; }
  return grid;
};
/** Height of the ground, the same as in the terrain. */
export function ground(x: number, z: number): number {
  const h = heights(), u = Math.min(RES - 1.001, Math.max(0, (x + SIZE / 2) / CELL)), v = Math.min(RES - 1.001, Math.max(0, (z + SIZE / 2) / CELL)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * RES + i;
  return (h[k]! * (1 - a) + h[k + 1]! * a) * (1 - b) + (h[k + RES]! * (1 - a) + h[k + RES + 1]! * a) * b;
}
/** Distance to the next trail or road, minus its half width. */
export const besideWay = (x: number, z: number): number => { const w = toWay(x, z); return w.d - HALF[w.line]!; };
export const besideBrook = (x: number, z: number): number => toBrook(x, z).d;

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
/** paint0 bare earth of trails and roads, paint1 gravel along the water, paint2 grass where light reaches the ground, paint3 bark and chips of the log yard. */
export function paint(): string {
  const d = new Uint8Array(PAINT * PAINT * 4);
  for (let j = 0; j < PAINT; j++) for (let i = 0; i < PAINT; i++) {
    const x = (i / (PAINT - 1) - 0.5) * SIZE, z = (j / (PAINT - 1) - 0.5) * SIZE, q = (j * PAINT + i) * 4, n = fbm(x * 0.16, z * 0.16), way = toWay(x, z), half = HALF[way.line]!, road = way.line > 2, h = ground(x, z);
    // Wheels leave two ruts and a green strip in between, boots a single one
    const rut = road ? Math.max(clamp(1.25 - Math.abs(way.d - 0.95) / 0.6), 0.35 * clamp(half + 0.6 - way.d)) : clamp((half + 0.75 - way.d) / 0.9);
    const clearing = Math.hypot(x - CLEARING.x, z - CLEARING.z) + (n - 0.45) * 22, yard = Math.hypot(x - YARD.x, z - YARD.z) + (n - 0.45) * 14;
    const start = clamp(1.2 - Math.hypot((x - 4) / 4.6, (z - 62.5) / 4.6)) * 0.9, porch = clamp(1.25 - Math.hypot(x + 18, z - 39.5) / 5) * 0.8;
    const chips = smooth(YARD.r + 1, YARD.r - 8, yard);
    d[q] = 255 * clamp(Math.max(rut * (0.7 + n), start, porch, chips * 0.4 * n));
    d[q + 1] = 255 * smooth(0.55, -0.1, h + (n - 0.45) * 0.9);
    d[q + 2] = 255 * clamp(Math.max(smooth(CLEARING.r + 5, CLEARING.r - 5, clearing), smooth(YARD.r + 7, YARD.r - 1, yard) * 0.8, smooth(1.5, 0.5, h) * 0.85, smooth(0.66, 0.74, noise(x * 0.045 + 21, z * 0.045)) * 0.8, road ? smooth(5, 1.5, way.d) * 0.7 : 0));
    d[q + 3] = 255 * chips * clamp(0.3 + n * 1.4);
  }
  return pack(d);
}
