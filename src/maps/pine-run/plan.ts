// Ground plan of Pine Run: where water, trails and buildings are. The ground, the prefabs and the map file read it.
// x = east, z = south, in metres. Headings are compass degrees, 0 = north = -Z.

export type XZ = readonly [x: number, z: number];

export const LAKE = { x: 4, z: -6, rx: 42, rz: 27, bed: -2.3 };
/** The clearing falls towards the shore, so that the water is in the first picture. */
export const CLEARING = { x: 0, z: 50, r: 25, y: (z: number): number => 0.5 + 3.4 * Math.min(1.1, Math.max(0, (z - 23) / 38)) ** 1.25 };
/** Compass direction and height of the low sun behind the mist. */
export const SUN = { azimuth: 38, elevation: 28 };
export const CABIN: XZ = [-22, 35];
/** Fire lookout on its knoll, seen from the whole valley. The trail runs between its legs. */
export const TOWER = { x: 26, z: -62, height: 30, rise: 8.2 };
/** Where the forestry stacks its logs. */
export const YARD = { x: -104, z: 6, r: 20, y: 4.4 };
export const SPRING: XZ = [-105, -101];
export const ARCH: XZ = [4, 44];
export const GRID: XZ = [4, 61];

/** The brook comes from a spring in the north-west, fills the lake and leaves to the east. */
export const BROOK_IN: XZ[] = [[-124, -94], [-110, -91], [-95, -78], [-83, -64], [-70, -50], [-52, -35], [-30, -19]];
export const BROOK_OUT: XZ[] = [[34, 1], [52, 7], [72, 12], [92, 21], [108, 34], [119, 50], [136, 63], [164, 66], [196, 74]];
export const COVERED: XZ = [72, 12];
export const FOOTLOG: XZ = [-83, -64];

/** Single track: the race loop in the east, the old trail in the west, the way out of the brook in the south-east. */
export const TRAIL_EAST: XZ[] = [[2, -32], [1, -41], [8, -53], [26, -62], [48, -70], [71, -66], [88, -48], [94, -24], [86, -4], [72, 12], [63, 29], [70, 49], [83, 66], [78, 88], [54, 101], [28, 99], [9, 84], [4, 64], [4, 44]];
export const TRAIL_WEST: XZ[] = [[1, -41], [-14, -58], [-38, -74], [-64, -80], [-83, -64], [-99, -47], [-109, -24], [-104, 4], [-92, 28], [-70, 44], [-46, 52], [-24, 55], [-6, 54]];
export const TRAIL_SOUTH: XZ[] = [[121, 58], [119, 74], [104, 92], [80, 102], [54, 101]];
/** Gravel of the forestry: to the cabin from the south, to the log yard from the west. */
export const ROADS: XZ[][] = [[[-12, 60], [-17, 78], [-32, 106], [-40, 140], [-38, 192]], [[-104, 6], [-124, 12], [-146, 8], [-168, 14], [-192, 12]]];

/** Smooth open curve as a dense polyline. */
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
/** Index of the closest point and its distance. */
export function closest(line: readonly XZ[], x: number, z: number): { i: number; d: number } {
  let m = Infinity, i = 0;
  for (let k = 0; k < line.length; k++) { const p = line[k]!, d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < m) { m = d; i = k; } }
  return { i, d: Math.sqrt(m) };
}
/** Compass heading of a line at the point closest to `p`. */
export function headingAt(line: readonly XZ[], p: XZ): number {
  const c = curve(line), i = closest(c, p[0], p[1]).i, a = c[Math.max(0, i - 2)]!, b = c[Math.min(c.length - 1, i + 2)]!;
  return (Math.atan2(b[0] - a[0], a[1] - b[1]) * 180) / Math.PI;
}
/** Small deterministic generator, so that the forest looks the same every time. */
export function seeded(seed: number): () => number {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
