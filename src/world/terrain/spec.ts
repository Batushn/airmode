// Encodes a TerrainDef as the flat f32 op list of am-terrain (format: sim/crates/am-terrain/src/lib.rs), once for the playable square
// and once for the wide map of the scenery around it.
import type { TerrainDef, TerrainOp } from '../../core/types';

const OP = { flat: 1, fbm: 2, ridged: 3, billow: 4, terrace: 5, canyon: 6, mound: 7, mask_radial: 8, mask_rect: 9, coast: 10, path: 11, erode: 12, thermal: 13, relief: 14, sink: 15 } as const;
const SHAPE = { smooth: 0, cone: 1, plateau: 2, crater: 3 } as const;

export type Point = [x: number, z: number];

/** Catmull-Rom through the points, resampled to about `step` metres. Same maths as `resample` in am-terrain. */
export function curvePoints(p: Point[], step: number): Point[] {
  const m = p.length;
  if (m < 2) return p.map((q) => [...q]);
  const at = (i: number): Point => (i < 0 ? [2 * p[0][0] - p[1][0], 2 * p[0][1] - p[1][1]]
    : i >= m ? [2 * p[m - 1][0] - p[m - 2][0], 2 * p[m - 1][1] - p[m - 2][1]] : p[i]);
  const out: Point[] = [[...p[0]]];
  for (let i = 0; i < m - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const k = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let j = 1; j <= k; j++) {
      const t = j / k;
      const f = (a: 0 | 1) => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t * t + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  }
  return out;
}

class Writer {
  readonly v: number[] = [];
  put(op: keyof typeof OP, ...args: number[]): void { this.v.push(OP[op], args.length, ...args); }
}

/** `size` is the side of the map the frequencies refer to, which differs from the side of the generated grid for the horizon. */
function write(w: Writer, o: TerrainOp, size: number): void {
  const freq = (f: number) => (f >= 0.5 ? f / size : f);
  switch (o.op) {
    case 'flat': w.put('flat', o.height); break;
    case 'fbm': w.put('fbm', o.amp, freq(o.freq), o.octaves, o.gain ?? 0.5, o.lacunarity ?? 2, o.seed ?? 1, o.warp ?? 0); break;
    case 'ridged': w.put('ridged', o.amp, freq(o.freq), o.octaves, o.gain ?? 0.5, o.sharpness ?? 1, o.seed ?? 1, o.warp ?? 0); break;
    case 'billow': w.put('billow', o.amp, freq(o.freq), o.octaves, o.seed ?? 1, o.warp ?? 0); break;
    case 'terrace': w.put('terrace', o.steps, o.sharpness, o.strength); break;
    case 'canyon': w.put('canyon', o.width, o.depth, o.wall, o.floor_width ?? o.width * 0.35, o.noise ?? 0.5, ...o.path.flat()); break;
    case 'mound': w.put('mound', o.x, o.z, o.radius, o.height, SHAPE[o.shape ?? 'smooth'], o.noise ?? 0); break;
    case 'mask_radial': w.put('mask_radial', o.x, o.z, o.inner, o.outer, o.target); break;
    case 'mask_rect': w.put('mask_rect', o.x, o.z, o.hx, o.hz, o.rot ?? 0, o.falloff, o.target); break;
    case 'coast': w.put('coast', o.angle, o.offset, o.width, o.depth, o.cliff, o.noise ?? 0.5); break;
    case 'path': w.put('path', o.width, o.falloff, o.smooth, o.lower ?? 0, ...o.points.flat()); break;
    case 'erode': w.put('erode', o.iterations, o.strength, o.seed ?? 1); break;
    case 'thermal': w.put('thermal', o.iterations, o.angle); break;
  }
}

export function encodeTerrain(def: TerrainDef): Float32Array {
  const w = new Writer();
  for (const o of def.ops) write(w, o, def.size);
  return new Float32Array(w.v);
}

/** Continues the ends of a curve that reach the border of the playable square, so that a canyon does not stop there. */
function extend(points: Point[], half: number, by: number): Point[] {
  const near = (p: Point) => Math.max(Math.abs(p[0]), Math.abs(p[1])) > half * 0.86;
  const beyond = (a: Point, b: Point): Point[] => {
    const l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, d: Point = [(a[0] - b[0]) / l, (a[1] - b[1]) / l], n: Point = [-d[1], d[0]];
    // gentle bends instead of a ruler line to the horizon
    return [0.16, 0.38, 0.66, 1].map((t, i) => { const s = Math.sin(i * 2.1 + a[0] * 0.01 + a[1] * 0.017) * by * 0.09; return [a[0] + d[0] * by * t + n[0] * s, a[1] + d[1] * by * t + n[1] * s]; });
  };
  const m = points.length;
  if (m < 2) return points;
  return [...(near(points[0]) ? beyond(points[0], points[1]).reverse() : []), ...points, ...(near(points[m - 1]) ? beyond(points[m - 1], points[m - 2]) : [])];
}

export interface HorizonSpec { spec: Float32Array; size: number; /** height added by the far relief, for the tree line and snow */ relief: number }

/**
 * The wide map: the unbounded ops of the terrain (same seeds, same world coordinates, so both agree at the border), without anything that was
 * placed inside the square, plus the relief of the chosen horizon.
 */
export function encodeHorizon(def: TerrainDef): HorizonSpec {
  const kind = def.horizon ?? 'none';
  const size = Math.max(8192, def.size * 6);
  const half = def.size / 2;
  const w = new Writer();
  const hasCoast = def.ops.some((o) => o.op === 'coast');
  const seed = 1 + def.ops.reduce((s, o) => ('seed' in o && o.seed ? (s * 31 + o.seed) % 9973 : s), 7);
  let relief = 0;
  const late: TerrainOp[] = [];
  for (const o of def.ops) {
    if (o.op === 'canyon') late.push({ ...o, path: extend(o.path, half, size * 0.45), noise: (o.noise ?? 0.5) });
    else if (o.op === 'coast') late.push(o);
    else if (o.op === 'flat' || o.op === 'fbm' || o.op === 'ridged' || o.op === 'billow') write(w, o, def.size);
    // a mound that cannot reach the square is a hill of the horizon: a range or a peak the place is known for
    else if (o.op === 'mound' && Math.hypot(o.x, o.z) - o.radius * 1.35 > half * 1.42) write(w, o, def.size);
  }
  // relief: r0, r1, base, amp, freq, octaves, gain, sharpness, seed, warp
  switch (kind) {
    case 'plains': case 'city':
      w.put('fbm', 7, 1 / 900, 5, 0.45, 2, seed, 0.3);
      w.put('relief', half + 900, 3900, 10, 110, 1 / 1700, 7, 0.45, 0.35, seed + 1, 0.3);
      relief = 120;
      break;
    case 'forest':
      w.put('relief', half * 1.1 + 60, half + 1500, 6, 130, 1 / 1100, 7, 0.45, 0.4, seed + 1, 0.35);
      relief = 130;
      break;
    case 'hills':
      w.put('relief', half * 1.1 + 40, half + 1700, 14, 260, 1 / 1250, 8, 0.47, 0.45, seed + 1, 0.35);
      relief = 270;
      break;
    case 'mountains':
      w.put('relief', half * 1.15 + 120, half + 2400, 130, 1050, 1 / 2300, 9, 0.5, 0.75, seed + 1, 0.35);
      relief = 1100;
      break;
    case 'sea':
      if (hasCoast) { w.put('relief', half + 200, half + 2600, 8, 150, 1 / 1300, 7, 0.46, 0.4, seed + 1, 0.35); relief = 150; }
      break;
    case 'none': break;
  }
  if (relief > 200) w.put('erode', relief > 900 ? 60 : 36, relief > 900 ? 0.8 : 0.5, seed);
  for (const o of late) write(w, o, def.size);
  if (kind === 'sea' && !hasCoast) w.put('sink', half * 1.25, half * 1.25 + 700, 45, seed + 3);
  return { spec: new Float32Array(w.v), size, relief };
}
