// Ground plan of the Night Circuit: a small stadium with a race track in it. The map file, the prefabs and the ground paint all read it.
// x = east, z = south, in metres. Headings are compass degrees, 0 = north = -Z.
import { deflateSync } from 'fflate';

export type XZ = readonly [x: number, z: number];

export const SIZE = 340;
/** Half of the pitch, and the front walls of the two stands. */
export const PITCH = { x: 34, z: 56 };
export const FRONT = { west: -38, east: 38 };
export const MODULE = 12;
/** Centres of the stand modules along z. */
export const WEST = [-36, -24, -12, 0, 12, 24, 36, 48], EAST = [-42, -30, -18, -6, 6, 18, 30, 42];
/** Middle of the concourse under the upper tier of the west stand. */
export const CONCOURSE = -48.7;
export const ARCH: XZ = [3, 38];
export const GRID: XZ = [-3, 50.5];
export const SCREEN: XZ = [0, -62];

/** Middle of the track on the pitch, a closed loop with the concourse in between. */
export const TRACK: XZ[] = [
  [4.5, 47], [3, 38], [-4, 28], [-12, 17], [-16.5, 6], [-16.5, -5], [-14, -17], [-6, -27], [5, -33.5], [13, -40], [13, -47], [7, -50], [0, -50], [-14, -50], [-29, -50.4], [-40, -50], [-46.6, -46.5], [CONCOURSE, -40],
  [CONCOURSE, -28], [CONCOURSE, -16], [-48.2, -7], [-45, -1.4], [-40, 0], [-34, 0], [-24, 0], [-10, 0], [4, 0], [16, 1], [24, 5], [27.5, 13], [27.5, 22], [25, 32], [22, 41], [18, 49], [11.5, 52.8], [6, 51], [4.5, 47],
];

/** Smooth curve as a dense polyline. */
export function curve(pts: readonly XZ[], step = 1): XZ[] {
  const out: XZ[] = [], at = (i: number): XZ => pts[Math.min(pts.length - 1, Math.max(0, i))]!;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, f = (p: number, q: number, r: number, s: number): number => 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
      out.push([f(a[0], b[0], c[0], d[0]), f(a[1], b[1], c[1], d[1])]);
    }
  }
  out.push(at(pts.length - 1));
  return out;
}

/** Four masks for the terrain layers: paved ground, light mowing stripes, the race track, worn grass. */
export function groundPaint(): string {
  const N = 512, d = new Uint8Array(N * N * 4), at = (i: number): number => (i / (N - 1) - 0.5) * SIZE;
  const line = curve(TRACK, 0.8), clamp = (v: number): number => Math.min(1, Math.max(0, v)), M = 255;
  const box = (x: number, z: number, x0: number, x1: number, z0: number, z1: number, soft = 0.6): number => clamp(0.5 + Math.min(x - x0, x1 - x, z - z0, z1 - z) / soft);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = at(i), z = at(j), q = (j * N + i) * 4;
    if (Math.abs(x) > 170 || Math.abs(z) > 170) continue;
    let near = 1e9;
    if (Math.abs(x) < 60 && Math.abs(z) < 62) for (const p of line) { const e = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (e < near) near = e; }
    near = Math.sqrt(near);
    const pitch = box(x, z, -PITCH.x, PITCH.x, -PITCH.z, PITCH.z);
    // stadium floor and forecourt, the street around it, the avenue to the south, the car park to the east
    let paved = Math.max(box(x, z, -72, 58, -84, 84), box(x, z, -88, 104, -104, 100) - box(x, z, -80, 96, -96, 92), box(x, z, -8, 8, 80, 170), box(x, z, 58, 94, -60, 60), box(x, z, -170, -84, -4, 4), box(x, z, 100, 170, -60, -52));
    paved = Math.max(paved * (1 - pitch), 0);
    // two strips of grass with trees break the forecourt
    for (const [x0, x1, z0, z1] of [[-68, -60, -70, -8], [-68, -60, 8, 74], [-50, -12, 72, 79], [12, 50, 72, 79]] as const) paved *= 1 - box(x, z, x0, x1, z0, z1);
    d[q] = paved * M;
    // soft from stripe to stripe: the ground shader frays hard borders like those of wild grass
    d[q + 1] = pitch * clamp(0.5 - 0.9 * Math.sin((z / 5.6) * Math.PI)) * M;
    d[q + 2] = clamp((3.2 - near) / 1.2) * M;
    d[q + 3] = pitch * clamp((4.6 - near) / 2.6) * 0.62 * M;
  }
  const z = deflateSync(d, { level: 6 });
  let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
}
