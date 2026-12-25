// The ground of the site: pit with its ramp, spoil heaps, haul roads. Heights are exact here, so that walls, tests and the course can read them.
import { deflateSync } from 'fflate';

export const SIZE = 320, RES = 513;
const CELL = SIZE / (RES - 1), PAINT = 512;
/** Fence line of the plot, [x0, z0, x1, z1]. */
export const PLOT = [-61, -51, 61, 63] as const;
/** Edge of the excavation on the grid of the terrain. */
export const PIT = { x0: -56.25, x1: -25, z0: -36.25, z1: 10, depth: 6 } as const;
export const RAMP = { x0: -36.25, x1: -28.1, bottom: 8, top: 34 } as const;
const HEAPS: [x: number, z: number, r: number, h: number][] = [[-47.5, -43.8, 6.6, 2.7], [-38.6, -44.6, 5, 1.8], [-54, 52, 7, 3], [-46.5, 55, 5.2, 1.9], [54, -43, 5.5, 2]];
/** Lorries run here, [half width, points]. */
const HAUL: [w: number, p: [number, number][]][] = [
  [3.4, [[4.5, 74], [4.5, 48], [-2, 41], [-16, 40], [-29, 41], [-32.2, 35], [-32.2, 8], [-34, -4], [-36, -26]]],
  [2.8, [[4.5, 52], [16, 39], [34, 36], [44.5, 26], [45, -6], [42, -30], [28, -40], [4, -40.5], [-20, -40]]],
  [2.6, [[-16, 40], [-34, 43], [-47, 37], [-49, 14]]], [2.2, [[3, 44], [3, 8]]],
];

const hash = (x: number, z: number): number => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x: number, z: number): number => { const i = Math.floor(x), j = Math.floor(z), e = (t: number) => t * t * (3 - 2 * t), u = e(x - i), v = e(z - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const fbm = (x: number, z: number): number => noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1) * 0.3 + noise(x * 4.3, z * 4.3 + 3) * 0.15;
const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const inRect = (x: number, z: number, x0: number, z0: number, x1: number, z1: number): number => Math.min(x - x0, x1 - x, z - z0, z1 - z);
function toLine(p: [number, number][], x: number, z: number): number {
  let d = 1e9;
  for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1]!, [bx, bz] = p[i]!, l = (bx - ax) ** 2 + (bz - az) ** 2, t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l); d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az))); }
  return d;
}
const haul = (x: number, z: number): number => { let k = 0; for (const [w, p] of HAUL) k = Math.max(k, clamp((w + 0.9 - toLine(p, x, z)) / 1.8)); return k; };

function shape(x: number, z: number): number {
  const e = 1e-3, inPit = inRect(x, z, PIT.x0, PIT.z0, PIT.x1, PIT.z1) > e;
  if (inPit) return -PIT.depth + (inRect(x, z, PIT.x0, PIT.z0, PIT.x1, PIT.z1) > 1.5 ? (fbm(x * 0.21, z * 0.21) - 0.5) * 0.34 : 0);
  let h = 0;
  if (z >= PIT.z1 - e && z <= RAMP.top) {
    // Cut with sloped sides of dug earth
    const floor = (-PIT.depth * (RAMP.top - z)) / (RAMP.top - RAMP.bottom), out = Math.max(RAMP.x0 - x, x - RAMP.x1, 0);
    h = Math.min(0, floor + out * 1.9 + (out ? (fbm(x * 0.5, z * 0.5) - 0.5) * 0.7 : 0));
  }
  for (const [cx, cz, r, top] of HEAPS) { const d = Math.hypot((x - cx) * 0.9, z - cz) / r; if (d < 1) h += top * (1 - d * d) * (0.72 + 0.56 * fbm(x * 0.55 + cx, z * 0.55)); }
  // Trodden, driven and rained on, except below walls and the fence
  const flat = Math.min(clamp((inRect(x, z, PLOT[0], PLOT[1], PLOT[2], PLOT[3]) - 1.5) / 3), clamp(-(inRect(x, z, -13, -31, 33, 7) + 1) / 4), clamp(-(inRect(x, z, PIT.x0 - 1.5, PIT.z0 - 1.5, PIT.x1 + 1.5, PIT.z1 + 1.5) + 0.5) / 2));
  return h + flat * ((fbm(x * 0.16, z * 0.16) - 0.5) * 0.3 - haul(x, z) * 0.05);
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
/** paint0 gravel of the site, paint1 mud of the haul roads, paint2 paved plots of the neighbours, paint3 dug earth. */
export function paint(plots: readonly (readonly [x0: number, z0: number, x1: number, z1: number])[]): string {
  const d = new Uint8Array(PAINT * PAINT * 4);
  for (let j = 0; j < PAINT; j++) for (let i = 0; i < PAINT; i++) {
    const x = (i / (PAINT - 1) - 0.5) * SIZE, z = (j / (PAINT - 1) - 0.5) * SIZE, q = (j * PAINT + i) * 4, n = fbm(x * 0.35, z * 0.35), in0 = inRect(x, z, PLOT[0], PLOT[1], PLOT[2], PLOT[3]);
    // Weeds are left along the fence
    d[q] = 255 * clamp((in0 - 0.4 - 7 * noise(x * 0.12, z * 0.12) ** 2) / 1.8 + 0.25);
    if (in0 > -14) d[q + 1] = 255 * clamp(haul(x, z) * (0.15 + 1.35 * fbm(x * 0.7, z * 0.7)));
    let p = 0;
    for (const r of plots) p = Math.max(p, clamp(inRect(x, z, r[0], r[1], r[2], r[3]) / 0.8 + 0.5));
    d[q + 2] = 255 * p;
    if (in0 > 0) {
      let e = Math.max(clamp(inRect(x, z, PIT.x0 - 1.2, PIT.z0 - 1.2, PIT.x1 + 1.2, PIT.z1 + 1.2) + 0.5), clamp(inRect(x, z, RAMP.x0 - 5, 8, RAMP.x1 + 5, RAMP.top + 3) / 2));
      for (const [cx, cz, r] of HEAPS) e = Math.max(e, clamp((1.25 - Math.hypot(x - cx, z - cz) / r) * 3));
      d[q + 3] = 255 * e;
    }
  }
  return pack(d);
}
