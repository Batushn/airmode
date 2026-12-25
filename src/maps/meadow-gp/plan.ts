// Ground plan of Meadow GP: where the lines run and what the ground looks like there. The map file puts the objects on it.
// x = east, z = south, in metres. Headings are compass degrees, 0 = north = -Z.
import { deflateSync } from 'fflate';

export type XZ = readonly [x: number, z: number];

export const SIZE = 440;
export const WATER_Y = -1.15;

export const ARCH: XZ = [0, 26];
export const GRID: XZ = [0, 49.5];
export const OAK: XZ = [-17, -35];
export const KNOLL = { x: -7, z: -31, r: 45, h: 6.4 };
export const BALLOON: XZ = [33, -65];
export const BRIDGE: XZ = [-68, 82];
export const YARD = { x: -99, z: -36, hx: 24, hz: 30, y: 1.1 };
export const BARN = { at: [-92, -21] as XZ, heading: 44 };
export const SILO: XZ = [-105, -49];
export const FARMHOUSE: XZ = [-119, -56];
export const PITS = { x: 6, z: 81, hx: 50, hz: 21, y: 0.35 };

/** The brook leaves the pond to the south, turns behind the paddock and finds its way out of the valley. */
export const BROOK: XZ[] = [[-64, 24], [-66, 46], [-69, 62], [-68, 74], [-68, 90], [-65, 106], [-56, 124], [-55, 144], [-64, 166], [-72, 192], [-78, 226]];
export const LANE_EAST: XZ[] = [[222, 92], [160, 90], [110, 96], [60, 99], [10, 98.5], [-24, 95], [-46, 85], [-59.6, 82]];
export const LANE_WEST: XZ[] = [[-76.4, 82], [-86, 79], [-99, 64], [-106, 42], [-108, 14], [-105, -8], [-106, -30]];

/** Middle of the mown strip of the race course. */
export const RIBBON: XZ[] = [[0, 26], [0.5, 0], [-1.5, -30], [3, -62], [10, -80], [21, -91], [36, -90], [50, -84], [68, -74], [78, -64], [76, -51], [66, -40], [53, -26], [42, -14], [33, -7]];
const RETURN: XZ[] = [[42, -14], [53, -10], [60, 1], [57, 11], [54, 20], [47, 34], [36, 43], [20, 46], [6, 41], [0, 26]];
const APPROACH: XZ[] = [[0, 56], [0, 26]];

/** The hay field, already cut, and the sunflowers with a lane for the sprayer through the middle. */
export const HAY = { x: -73, z: -99, hx: 27, hz: 27, rot: 12 };
const SUNFLOWERS = { x: 101, z: -8, hx: 15, hz: 42, rot: 4, lane: 2.9 };

/** Places where feet, wheels and propellers have worn the grass away: x, z, radius, strength. */
const WORN: [number, number, number, number][] = [
  [-1.6, 52.8, 3.3, 1.1], [1.9, 52.4, 3.1, 1], [0, 26, 5, 0.9], [0.5, 4, 2.6, 1], [-1.5, -30, 2.8, 1], [4, -65, 2.6, 1], [50, -84, 2.8, 1], [66, -40, 2.8, 1], [42, -14, 3.4, 1.1], [36, 43, 3, 1],
  [78, -64, 4.4, 1], [27, 14, 7, 0.8], [27, 7, 5, 0.8], [27, 21, 5, 0.8], [-20, 12, 5, 0.9], [-15, 22, 3, 0.8], [52, 66, 5.5, 1], [59, 78, 4, 1], [-42, 15, 3.4, 0.9], [-101, -47, 10, 1.4], [-103, -33, 8, 1.4], [-82, -10, 7, 1.2], [-112, -46, 7, 1.2], [-17, -35, 4.5, 0.7], [33, -65, 4.5, 0.8], [47, -65, 3.5, 0.8],
  [-38, 132, 3.5, 0.9],
];
/** Footpaths and wheel tracks: points, width, strength. */
const TRACKS: [XZ[], number, number][] = [
  [[[-41, 68], [-24, 67], [0, 66.5], [18, 67], [38, 68], [50, 67]], 3.6, 0.95], [[[0, 54], [0, 66], [1, 82], [2, 97]], 2.6, 1], [[[22, 84.5], [44, 85], [63, 84], [70, 91], [68, 98]], 3.2, 0.85],
  [[[-42, 67], [-46, 48], [-43, 30], [-41, 16]], 1.2, 0.85], [[[38, 67], [36, 52], [30, 30], [30, 6]], 1.5, 0.8], [[[-106, -30], [-100, -36], [-96, -48], [-90, -62], [-80, -72]], 3.4, 1.1], [[[-105, -8], [-95, -8], [-82, -10]], 3, 1], [[[-99.5, -28.3], [-84.5, -13.8]], 11.5, 1.6],
  // the balloon crew came across the field with a van and a trailer
  [[[70, 92], [73, 60], [76, 20], [72, -12], [62, -26], [56, -42], [50, -53], [47.5, -62]], 0.7, 0.75], [[[71.7, 92], [74.7, 60], [77.7, 20], [73.6, -11.2], [63.6, -25.2], [57.7, -41.6], [51.7, -52.4], [49.2, -61.5]], 0.7, 0.75],
];

/** Smooth closed or open curve as a dense polyline. */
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
export const nearest = (line: readonly XZ[], x: number, z: number): number => {
  let m = Infinity;
  for (const p of line) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < m) m = d; }
  return Math.sqrt(m);
};
/** Small deterministic generator, so that the meadow looks the same every time. */
export function seeded(seed: number): () => number {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Position relative to a turned rectangle. */
function inRect(r: { x: number; z: number; rot: number }, x: number, z: number): XZ {
  const a = (r.rot * Math.PI) / 180, dx = x - r.x, dz = z - r.z;
  return [dx * Math.cos(a) + dz * Math.sin(a), dz * Math.cos(a) - dx * Math.sin(a)];
}

/** Four masks for the terrain layers: mown grass, worn earth, stubble, sunflowers. */
export function groundPaint(): string {
  const N = 512, d = new Uint8Array(N * N * 4), at = (i: number): number => (i / (N - 1) - 0.5) * SIZE, px = (v: number): number => ((v / SIZE) + 0.5) * (N - 1);
  const add = (i: number, j: number, c: number, v: number): void => { const q = (j * N + i) * 4 + c, b = Math.min(255, Math.max(0, v * 255)); if (b > d[q]!) d[q] = b; };
  const disc = (x: number, z: number, r: number, c: number, v: (k: number) => number): void => {
    for (let j = Math.max(0, Math.floor(px(z - r))); j <= Math.min(N - 1, Math.ceil(px(z + r))); j++) for (let i = Math.max(0, Math.floor(px(x - r))); i <= Math.min(N - 1, Math.ceil(px(x + r))); i++) {
      const k = Math.hypot(at(i) - x, at(j) - z) / r;
      if (k < 1) add(i, j, c, v(k));
    }
  };
  const stroke = (pts: readonly XZ[], w: number, c: number, s = 1): void => { for (const [x, z] of curve(pts, 0.8)) disc(x, z, w / 2 + 0.7, c, (k) => s * Math.min(1, (1 - k) * (w / 2 + 0.7))); };
  stroke(RIBBON, 7, 0); stroke(RETURN, 7, 0); stroke(APPROACH, 17, 0);
  stroke([[-42, 58], [44, 58]], 9, 0); stroke([[-42, 67], [50, 67]], 12, 0); stroke([[-44, 80], [60, 81]], 16, 0); stroke([[-38, 90], [62, 90]], 10, 0);
  stroke([[27, 2], [27, 26]], 15, 0); stroke([[-34, 138], [-48, 117]], 9, 0); stroke([[29, -65], [45, -65]], 13, 0);
  stroke([[-124, -44], [-124, -66], [-108, -70]], 12, 0);
  for (const [x, z, r, s] of WORN) disc(x, z, r, 1, (k) => s * Math.min(1, (1 - k) * 1.7));
  for (const [pts, w, s] of TRACKS) stroke(pts, w, 1, s);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = at(i), z = at(j), [hx, hz] = inRect(HAY, x, z), [sx, sz] = inRect(SUNFLOWERS, x, z);
    const h = Math.min(HAY.hx - Math.abs(hx), HAY.hz - Math.abs(hz));
    if (h > 0) add(i, j, 2, h / 1.6);
    const s = Math.min(SUNFLOWERS.hx - Math.abs(sx), SUNFLOWERS.hz - Math.abs(sz)), lane = Math.abs(sx) - SUNFLOWERS.lane;
    if (s > 0) { add(i, j, 3, Math.min(s, lane) / 1.1); if (lane < 0.6) add(i, j, 1, 0.55); }
  }
  const z = deflateSync(d, { level: 6 });
  let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
}
