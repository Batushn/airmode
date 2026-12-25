// What the yard is made of: cast concrete with weeds in the joints, ballast under the rails, leaf litter outside the fence. Painted from rectangles.
import { deflateSync } from 'fflate';
import { AT, BASIN, CHIMNEY, HX, HZ } from './plan';

export const SIZE = 300;
/** Fence line of the works. */
export const SITE = { x0: -88, x1: 90, z0: -69, z1: 56, gate: 30 };
export const RAIL_Z = -60;
const N = 512;

type Rect = [x0: number, z0: number, x1: number, z1: number];
const CONCRETE: Rect[] = [
  [-38, -14, 48, 3.4], [-42, 3, -38.6, 22], [-42, 17.4, -8, 22], [-11.4, 3, -5, 20], [24, 0, 36, 58], [36, 30, 56, 48], [-52, -56, -31, 6], [-82, -13.6, -42, -5], [-76, -13, -67.4, 24], [-70, 7, -44, 16],
  [-52, -53, 54, -38], [40, -56, 54, 30], [48, 3, 84, 25], [-72, 26, -50, 48], [-8, 2, 50, 31],
];
/** Kept clear: the start pad, and what is seen from it at eye height of a drone. */
const CLEAR: [x: number, z: number, r: number][] = [[44, 34, 9], [36, 29, 8], [28, 24, 7], [47.5, 41, 7]];
const GRAVEL: Rect[] = [[-150, RAIL_Z - 3.4, 62, RAIL_Z + 3.4], [-74, -57, -50, -40], [54, -48, 80, -11], [76, -66, 88, -44], [-8, 30, 24, 36]];

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
function hash(x: number, z: number): number { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function noise(x: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}
const fbm = (x: number, z: number): number => noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1) * 0.3 + noise(x * 4.3, z * 4.3 + 3) * 0.15;
/** Distance to the edge, positive inside. */
const inside = ([x0, z0, x1, z1]: Rect, x: number, z: number): number => Math.min(x - x0, x1 - x, z - z0, z1 - z);
const cover = (all: Rect[], x: number, z: number, wobble: number): number => { let d = -99; for (const r of all) d = Math.max(d, inside(r, x, z)); return clamp((d + wobble) / 1.2 + 0.5); };

/** Channels: concrete, moss and mud in joints and along walls, ballast, forest floor. */
export function groundPaint(): string {
  const d = new Uint8Array(N * N * 4), at = (v: number): number => (v / (N - 1) - 0.5) * SIZE;
  const hall: Rect = [AT[0] - HX - 0.6, AT[2] - HZ - 0.6, AT[0] + HX + 0.6, AT[2] + HZ + 0.6], pool: Rect = [BASIN.x - BASIN.hx - 1.4, BASIN.z - BASIN.hz - 1.4, BASIN.x + BASIN.hx + 1.4, BASIN.z + BASIN.hz + 1.4];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = at(i), z = at(j), q = (j * N + i) * 4, n = fbm(x * 0.13, z * 0.13), fine = fbm(x * 0.6 + 40, z * 0.6);
    const concrete = cover(CONCRETE, x, z, (n - 0.5) * 4.5 + (fine - 0.5) * 1.6);
    // Weeds took the joints of the slabs first and eat their way in from there
    const joint = Math.min(Math.abs((((x + 1.7) / 6) % 1 + 1) % 1 - 0.5), Math.abs((((z + 0.4) / 6) % 1 + 1) % 1 - 0.5)) * 6, old = fbm(x * 0.05 + 9, z * 0.05 + 2);
    const weed = clamp(1.25 - joint * (2.6 - 2.1 * clamp((old - 0.42) * 4))) * clamp((fine - 0.3) * 4), wall = Math.max(clamp(1 + inside(hall, x, z) / 1.6), clamp(1 + inside(pool, x, z) / 1.3), clamp(1 - (Math.hypot(x - CHIMNEY.at[0], z - CHIMNEY.at[2]) - 6) / 1.8));
    let kept = 0;
    for (const [cx, cz, r] of CLEAR) kept = Math.max(kept, clamp((r - Math.hypot(x - cx, z - cz)) / 3));
    const hole = clamp((fbm(x * 0.09 + 31, z * 0.09 + 17) - 0.6) * 9) * (1 - kept), grown = weed * (1 - 0.8 * kept);
    d[q] = 255 * Math.max(concrete, kept) * (1 - hole) * (1 - 0.92 * grown);
    d[q + 1] = 255 * (1 - 0.7 * kept) * clamp(Math.max(grown * concrete * 0.9, wall * clamp((fine - 0.2) * 3), hole * concrete * 0.8, clamp((fbm(x * 0.07 + 80, z * 0.07) - 0.56) * 6) * 0.8));
    d[q + 2] = 255 * cover(GRAVEL, x, z, (n - 0.5) * 3 + (fine - 0.5) * 1.5) * (1 - 0.7 * clamp((fine - 0.6) * 5));
    const out = -inside([SITE.x0, SITE.z0, SITE.x1, SITE.z1], x, z), road = clamp(3.6 - Math.abs(x - roadX(z)));
    d[q + 3] = 255 * clamp((out - 1 + (n - 0.5) * 5) / 3) * (1 - (z > SITE.z1 - 2 ? road : 0));
    if (z > SITE.z1 - 2 && road > 0) { d[q] = Math.max(d[q], 215 * road * clamp(fine * 2.4)); d[q + 1] *= 1 - 0.6 * road; }
  }
  const packed = deflateSync(d, { level: 6 });
  let s = '';
  for (let i = 0; i < packed.length; i += 8192) s += String.fromCharCode(...packed.subarray(i, i + 8192));
  return btoa(s);
}
/** The access road bends into the wood, so that nobody looks down it to the end of the world. */
export const roadX = (z: number): number => SITE.gate + 26 * clamp((z - 62) / 88) ** 1.7;
