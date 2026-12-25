// Curves in space: lesson paths, demo flights and the moving target of the tracking lesson.
import type { Vec3 } from '../../core/types';
import type { GateSpec, PathSpec } from './types';
import { clamp, headingDir, wrap180 } from './flight';

export type GroundFn = (x: number, z: number) => number;
const flat: GroundFn = () => 0;

/** Arc length sampled curve through points (centripetal Catmull-Rom). */
export class Track {
  readonly n: number;
  readonly length: number;
  /** x, y, z per sample */
  readonly p: Float32Array;
  readonly s: Float32Array;
  constructor(points: readonly Vec3[], readonly closed = false, step = 0.4) {
    const raw = points.length < 2 ? [points[0] ?? [0, 0, 0], points[0] ?? [0, 0, 0]] : closed ? [...points, points[0]] : [...points];
    const dense: Vec3[] = [];
    const at = (i: number): readonly number[] => {
      const m = raw.length;
      if (closed) return raw[((i % (m - 1)) + (m - 1)) % (m - 1)];
      if (i < 0) return [2 * raw[0][0] - raw[1][0], 2 * raw[0][1] - raw[1][1], 2 * raw[0][2] - raw[1][2]];
      if (i >= m) return [2 * raw[m - 1][0] - raw[m - 2][0], 2 * raw[m - 1][1] - raw[m - 2][1], 2 * raw[m - 1][2] - raw[m - 2][2]];
      return raw[i];
    };
    const d = (a: readonly number[], b: readonly number[]): number => Math.max(1e-3, Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])));
    for (let i = 0; i + 1 < raw.length; i++) {
      const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2);
      const t1 = d(a, b), t2 = t1 + d(b, c), t3 = t2 + d(c, e);
      const k = Math.max(2, Math.ceil(Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2]) / step));
      for (let j = i === 0 ? 0 : 1; j <= k; j++) {
        const t = t1 + ((t2 - t1) * j) / k;
        const out: Vec3 = [0, 0, 0];
        for (let q = 0; q < 3; q++) {
          const A1 = (a[q] * (t1 - t) + b[q] * t) / t1;
          const A2 = (b[q] * (t2 - t) + c[q] * (t - t1)) / (t2 - t1);
          const A3 = (c[q] * (t3 - t) + e[q] * (t - t2)) / (t3 - t2);
          const B1 = (A1 * (t2 - t) + A2 * t) / t2;
          const B2 = (A2 * (t3 - t) + A3 * (t - t1)) / (t3 - t1);
          out[q] = (B1 * (t2 - t) + B2 * (t - t1)) / (t2 - t1);
        }
        dense.push(out);
      }
    }
    this.n = dense.length;
    this.p = new Float32Array(this.n * 3);
    this.s = new Float32Array(this.n);
    let len = 0;
    dense.forEach((q, i) => {
      this.p.set(q, i * 3);
      if (i) len += Math.hypot(q[0] - dense[i - 1][0], q[1] - dense[i - 1][1], q[2] - dense[i - 1][2]);
      this.s[i] = len;
    });
    this.length = len;
  }
  private index(s: number): number {
    let lo = 0, hi = this.n - 1;
    while (lo + 1 < hi) { const m = (lo + hi) >> 1; if (this.s[m] <= s) lo = m; else hi = m; }
    return lo;
  }
  wrap(s: number): number { return this.closed ? ((s % this.length) + this.length) % this.length : clamp(s, 0, this.length); }
  at(s: number, out: Vec3): Vec3 {
    const q = this.wrap(s), i = this.index(q), j = Math.min(this.n - 1, i + 1), ds = this.s[j] - this.s[i];
    const f = ds > 0 ? (q - this.s[i]) / ds : 0;
    for (let k = 0; k < 3; k++) out[k] = this.p[i * 3 + k] + (this.p[j * 3 + k] - this.p[i * 3 + k]) * f;
    return out;
  }
  private static readonly a: Vec3 = [0, 0, 0];
  private static readonly b: Vec3 = [0, 0, 0];
  private static readonly c: Vec3 = [0, 0, 0];
  tangent(s: number, out: Vec3): Vec3 {
    const h = 0.4, a = this.at(s - h, Track.a), b = this.at(s + h, Track.b);
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l = Math.hypot(x, y, z) || 1;
    out[0] = x / l; out[1] = y / l; out[2] = z / l;
    return out;
  }
  /** Arc length of the closest point within `window` metres of the hint. */
  closest(x: number, y: number, z: number, hint: number, back = 3, ahead = 8): number {
    let best = Infinity, at = hint;
    const step = 0.4, from = this.closed ? hint - back : Math.max(0, hint - back), to = this.closed ? hint + ahead : Math.min(this.length, hint + ahead);
    const q = Track.a;
    for (let s = from; s <= to; s += step) {
      this.at(s, q);
      const d = (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2;
      if (d < best) { best = d; at = s; }
    }
    // Between the samples: project onto the tangent
    const t = this.tangent(at, Track.c);
    this.at(at, q);
    at += clamp((x - q[0]) * t[0] + (y - q[1]) * t[1] + (z - q[2]) * t[2], -step, step);
    return this.closed ? at : clamp(at, 0, this.length);
  }
  distance(x: number, y: number, z: number, s: number): number {
    const q = this.at(s, Track.a);
    return Math.hypot(q[0] - x, q[1] - y, q[2] - z);
  }
}

/** Turns the declarative description into control points. */
export function pathPoints(p: PathSpec, ground: GroundFn = flat): { points: Vec3[]; closed: boolean } {
  switch (p.kind) {
    case 'points': return { points: p.points, closed: p.closed ?? false };
    case 'terrain': return { points: p.points.map(([x, z]) => [x, ground(x, z) + p.height, z]), closed: false };
    case 'circle': {
      const n = Math.max(12, Math.ceil(Math.abs(p.turns) * 16));
      return {
        points: Array.from({ length: n + 1 }, (_, i) => { const [x, z] = headingDir(p.from + (360 * p.turns * i) / n); return [p.at[0] + x * p.r, p.at[1], p.at[2] + z * p.r]; }),
        closed: false,
      };
    }
    case 'eight': {
      // Around pole a to the left, through the middle, around pole b to the right: starts and ends in the crossing point.
      const [ax, , az] = p.a, [bx, , bz] = p.b, mx = (ax + bx) / 2, mz = (az + bz) / 2, y = p.a[1];
      const half = Math.hypot(ax - bx, az - bz) / 2, ex = (ax - bx) / (2 * half), ez = (az - bz) / (2 * half), nx = -ez, nz = ex;
      const reach = half + p.r, pts: Vec3[] = [];
      const per = 28;
      for (let i = 0; i <= per * p.laps; i++) {
        const t = (i / per) * Math.PI * 2;
        // Lissajous 1:2 widened to radius r at the lobes
        const u = Math.sin(t) * reach, v = Math.sin(2 * t) * p.r * 1.02;
        pts.push([mx + ex * u + nx * v, y, mz + ez * u + nz * v]);
      }
      return { points: pts, closed: false };
    }
    case 'slalom': {
      const P = p.poles, last = P.length - 1;
      const dx = P[last][0] - P[0][0], dz = P[last][2] - P[0][2], l = Math.hypot(dx, dz) || 1, tx = dx / l, tz = dz / l, rx = -tz, rz = tx;
      const pts: Vec3[] = [[P[0][0] - tx * p.lead, P[0][1], P[0][2] - tz * p.lead]];
      P.forEach((q, i) => {
        const side = i % 2 ? -p.side : p.side;
        pts.push([q[0] + rx * side, q[1], q[2] + rz * side]);
        if (i < last) pts.push([(q[0] + P[i + 1][0]) / 2, (q[1] + P[i + 1][1]) / 2, (q[2] + P[i + 1][2]) / 2]);
      });
      pts.push([P[last][0] + tx * p.lead, P[last][1], P[last][2] + tz * p.lead]);
      return { points: pts, closed: false };
    }
  }
}
export function makeTrack(p: PathSpec, ground?: GroundFn): Track { const r = pathPoints(p, ground); return new Track(r.points, r.closed); }

/** One steady bend from a point and a direction to another one: like an arc when an arc fits, without the two kinks of a spline through helper points. */
function bend(a: Vec3, u: Vec3, b: Vec3, w: Vec3, out: Vec3[]): void {
  const c: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...c) || 1e-3, n = Math.round(l / 2.2);
  const reach = (d: Vec3): number => { const k = clamp((d[0] * c[0] + d[1] * c[1] + d[2] * c[2]) / l, -1, 1); return l * Math.min(2, 2 / (1 + k)); }, m0 = reach(u), m1 = reach(w);
  for (let i = 1; i < n; i++) {
    const t = i / n, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = 1 - h0, g0 = t3 - 2 * t2 + t, g1 = t3 - t2;
    const q: Vec3 = [0, 0, 0];
    for (let k = 0; k < 3; k++) q[k] = h0 * a[k] + h1 * b[k] + g0 * m0 * u[k] + g1 * m1 * w[k];
    q[1] = Math.max(0.5, q[1]);
    out.push(q);
  }
}

/** Points of a line through openings: straight through each one, one steady bend between them. */
export function gateLine(gates: GateSpec[], laps: number, from?: Vec3): Vec3[] {
  const pts: Vec3[] = [], all: GateSpec[] = [];
  for (let l = 0; l < laps; l++) all.push(...gates);
  if (laps > 1) all.push(gates[0]);
  const dir = (g: GateSpec): Vec3 => { const [hx, hz] = headingDir(g.heading), p = ((g.pitch ?? 0) * Math.PI) / 180; return [hx * Math.cos(p), Math.sin(p), hz * Math.cos(p)]; };
  /** Straight way before and after an opening, m. */
  const run = 0.9, along = (g: GateSpec, d: Vec3, m: number): Vec3 => [g.at[0] + d[0] * m, Math.max(0.5, g.at[1] + d[1] * m), g.at[2] + d[2] * m];
  let at: Vec3 | undefined, heading: Vec3 | undefined;
  if (from && all.length) { at = from; const b = along(all[0], dir(all[0]), -run), l = Math.hypot(b[0] - from[0], b[1] - from[1], b[2] - from[2]) || 1; heading = [(b[0] - from[0]) / l, (b[1] - from[1]) / l, (b[2] - from[2]) / l]; pts.push(from); }
  all.forEach((g, i) => {
    const d = dir(g), next = all[i + 1], e = next ? Math.hypot(next.at[0] - g.at[0], next.at[1] - g.at[1], next.at[2] - g.at[2]) : Infinity;
    if (at && heading) { const b = along(g, d, -run); bend(at, heading, b, d, pts); pts.push(b); }
    pts.push(g.at);
    // Back through the same plane: a teardrop behind the opening
    if (next && Math.abs(d[1]) < 0.86 && e < 12 && Math.abs(wrap180(next.heading - g.heading)) > 120) {
      const [hx, hz] = headingDir(g.heading), k = Math.max(0.35, Math.min(1, g.size[0] / 2)), side = i % 2 ? -1 : 1, rx = -hz * side, rz = hx * side, y = (u: number): number => Math.max(0.6, g.at[1] + (next.at[1] - g.at[1]) * u);
      const put = (f: number, r: number, u: number): void => { pts.push([g.at[0] + hx * f * k + rx * r * k, y(u), g.at[2] + hz * f * k + rz * r * k]); };
      put(3, -0.1, 0.02); put(6.5, -2, 0.25); put(9.6, 0, 0.5); put(6.5, 2, 0.8); put(3, 0.1, 1);
      at = heading = undefined;
      return;
    }
    at = along(g, d, run); heading = d;
    pts.push(at);
  });
  if (at && heading) pts.push(along(all[all.length - 1], heading, 5));
  return pts;
}
