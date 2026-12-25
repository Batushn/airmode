// Car bodies without modelled meshes: a signed distance function (side silhouette, plan taper, bowed flanks, glasshouse with tumblehome)
// is meshed on a grid that is denser at nose and tail. Windows, lamps, shut lines, wheel arches and the sill are then cut out of the
// triangles in side, front, rear or top view, so every edge is exact and nothing lies on top of the sheet metal.
import type { P2, P3 } from './build';

export interface CarSpec {
  L: number; W: number; H: number;
  /** Axle positions from the front, wheel radius, tyre width. */
  xf: number; xr: number; R: number; tyre: number;
  /** Side silhouette of the lower body and of the glasshouse: x from the nose, y from the ground. */
  body: P2[]; green: P2[];
  /** Half width of the glasshouse at the belt and at the roof, with their heights. */
  gw: [number, number]; gy: [number, number];
  /** Narrowing of the nose and of the tail in plan view. */
  nose: number; tail: number;
  /** Shoulder height. */
  belt: number;
  /** Curvature of nose, screens and roof across the car, 1 for a normal car. */
  curve?: number;
}
const smax = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
const smin = (a: number, b: number, k: number): number => -smax(-a, -b, k);

/** Smooth curve through the points (centripetal, so short segments next to long ones do not overshoot). */
export function spline(p: P2[], step = 0.05): P2[] {
  const o: P2[] = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const p1 = p[i], p2 = p[i + 1], p0 = p[i - 1] ?? [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]], p3 = p[i + 2] ?? [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]], d = (a: P2, b: P2): number => Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1])) || 1e-3;
    const t1 = d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3), n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step)), L = (a: P2, b: P2, ta: number, tb: number, t: number): P2 => { const k = (t - ta) / (tb - ta); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
    for (let j = 0; j < n; j++) { const t = t1 + ((t2 - t1) * j) / n, A = L(p0, p1, 0, t1, t), B = L(p1, p2, t1, t2, t), C = L(p2, p3, t2, t3, t); o.push(L(L(A, B, 0, t2, t), L(B, C, t1, t3, t), t1, t2, t)); }
  }
  o.push(p[p.length - 1]); return o;
}
/** Distance to an outline, tabulated and read back through cubic B-splines: no kinks in the reflections, and quick. */
function outline(poly: P2[], L: number, H: number): (x: number, y: number) => number {
  const h = 0.03, x0 = -0.4, y0 = -0.2, nx = Math.ceil((L + 0.8) / h) + 4, ny = Math.ceil((H + 0.6) / h) + 4, T = new Float32Array(nx * ny), n = poly.length;
  for (let u = 0; u < nx; u++) for (let v = 0; v < ny; v++) {
    const x = x0 + u * h, y = y0 + v * h; let d = Infinity, inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const a = poly[j], b = poly[i], ex = b[0] - a[0], ey = b[1] - a[1], wx = x - a[0], wy = y - a[1], t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1))), dx = wx - ex * t, dy = wy - ey * t;
      d = Math.min(d, dx * dx + dy * dy);
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    T[u * ny + v] = inside ? -Math.sqrt(d) : Math.sqrt(d);
  }
  return (x, y) => {
    const u = Math.max(1, Math.min(nx - 3.001, (x - x0) / h)), v = Math.max(1, Math.min(ny - 3.001, (y - y0) / h)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, a1 = 1 - a, b1 = 1 - b;
    const w0 = a1 * a1 * a1, w1 = 3 * a * a * a - 6 * a * a + 4, w3 = a * a * a, w2 = 6 - w0 - w1 - w3, k0 = b1 * b1 * b1, k1 = 3 * b * b * b - 6 * b * b + 4, k3 = b * b * b, k2 = 6 - k0 - k1 - k3, row = (q: number): number => T[q + j - 1] * k0 + T[q + j] * k1 + T[q + j + 1] * k2 + T[q + j + 2] * k3;
    return (row((i - 1) * ny) * w0 + row(i * ny) * w1 + row((i + 1) * ny) * w2 + row((i + 2) * ny) * w3) / 36;
  };
}

export const ARCH = 1.15;
const bodies = new WeakMap<CarSpec, CarBody>();
export class CarBody {
  /** One body per model: its distance tables take a while, and every colour, level of detail and the dry run before loading ask again. */
  static of(s: CarSpec): CarBody { let b = bodies.get(s); if (!b) bodies.set(s, (b = new CarBody(s))); return b; }
  readonly sdf: (x: number, y: number, z: number) => number;
  /** Height of the shoulder line. */
  readonly line: number;
  constructor(readonly s: CarSpec) {
    this.line = s.belt - 0.12;
    const first = s.body[0], last = s.body[s.body.length - 1], hw = s.W / 2, curve = s.curve ?? 1;
    // the metal goes on below the sill and is cut off there, which leaves a clean edge
    const lower = outline([[last[0] - 0.05, 0], [first[0] + 0.05, 0], ...spline(s.body)], s.L, s.H), green = outline(spline(s.green), s.L, s.H);
    const plan = (x: number): number => {
      const a = Math.max(0, 1 - x / (s.L * 0.3)), b = Math.max(0, 1 - (s.L - x) / (s.L * 0.24));
      return hw - s.nose * a * a * (0.55 + 0.45 * a) - s.tail * b * b;
    };
    const line = this.line, wide = s.belt - 0.24;
    const flank = (y: number): number => { // one long bow from the rocker to the belt with a single shoulder line on it
      const q = y - wide, bow = q > 0 ? 0.8 * q * q : 0.2 * q * q, c = Math.abs(y - line);
      return -bow - 0.009 * (1 - Math.exp(-c / 0.045));
    };
    const arch = (x: number, y: number): number => { const fade = Math.max(0, Math.min(1, (line - y) / 0.16)); if (!fade) return 0; let d = 0; for (const xw of [s.xf, s.xr]) d += Math.exp(-((Math.max(0, Math.hypot(x - xw, y - s.R) - s.R * ARCH) / 0.12) ** 2)); return 0.016 * d * fade * fade * (3 - 2 * fade); };
    const tg = (s.gw[0] - s.gw[1]) / (s.gy[1] - s.gy[0]), cg = 1 / Math.hypot(1, tg);
    this.sdf = (x, y, z) => {
      const az = Math.abs(z), zz = Math.min(1.2, (az / hw) ** 2) * curve, f = 1 - 2 * Math.max(0, Math.min(1, x / s.L)), bow = f * f * f;
      const dl = smax(lower(x - 0.085 * zz * bow, y + 0.03 * zz), az - plan(x) - flank(y) - arch(x, y), 0.085);
      const gz = (az - (s.gw[0] - (y > s.gy[0] ? tg : -0.9) * (y - s.gy[0])) + 0.05 * Math.max(0, (Math.abs(x - s.L * 0.55) / s.L) * 2) ** 2) * cg;
      const dg = smax(green(x - 0.13 * zz * Math.sign(f) * Math.min(1, Math.abs(f) * 2.5), y + 0.05 * zz), gz, 0.1);
      return smin(dl, dg, 0.028);
    };
  }
  normal(x: number, y: number, z: number): P3 {
    const e = 0.004, f = this.sdf, nx = f(x + e, y, z) - f(x - e, y, z), ny = f(x, y + e, z) - f(x, y - e, z), nz = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(nx, ny, nz) || 1;
    return [nx / l, ny / l, nz / l];
  }
  /** First hit from outside. A ray that passes the body ends where it came closest, so a vertex never flies off. */
  cast(o: P3, d: P3, max = 6): P3 {
    const l = Math.hypot(...d); let t = 0, best = 0, near = Infinity;
    for (let i = 0; i < 40 && t <= max; i++) {
      const h = this.sdf(o[0] + (d[0] / l) * t, o[1] + (d[1] / l) * t, o[2] + (d[2] / l) * t);
      if (h < near) { near = h; best = t; }
      if (h < 0.0006) break;
      t += h * 0.8;
    }
    return [o[0] + (d[0] / l) * best, o[1] + (d[1] / l) * best, o[2] + (d[2] / l) * best];
  }
  side(x: number, y: number, sg = 1): P3 { return this.cast([x, y, sg * (this.s.W / 2 + 0.3)], [0, 0, -sg]); }
  front(z: number, y: number): P3 { return this.cast([-0.5, y, z], [1, 0, 0]); }
  rear(z: number, y: number): P3 { return this.cast([this.s.L + 0.5, y, z], [-1, 0, 0]); }
  top(x: number, z: number): P3 { return this.cast([x, this.s.H + 0.5, z], [0, -1, 0]); }

  /** Half of the skin, z >= 0, as surface nets. `step` scales the grid. */
  private net(step: number): Tri[] {
    const S = this.s, f = this.sdf;
    const X = lines([[-0.06, 0.06], [0.5, 0.055], [S.L - 0.55, 0.105], [S.L + 0.06, 0.055]], step), q = 0.021, Y = lines([[0.09, 0.075], [this.line - q, 0.07], [this.line + q, 0.05], [S.belt + 0.1, 0.05], [S.H + 0.05, 0.062]], step); // the shoulder line runs through the middle of a row of cells
    const Z = [-0.06 * step, ...lines([[0.06 * step, 0.12], [S.W * 0.28, 0.12], [S.W / 2 + 0.06, 0.055]], step)];
    const nx = X.length, ny = Y.length, nz = Z.length, V = new Float64Array(nx * ny * nz), id = (i: number, j: number, k: number): number => (i * ny + j) * nz + k;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) V[id(i, j, k)] = f(X[i], Y[j], Z[k]);
    const cell = new Map<number, Vert>();
    for (let i = 0; i + 1 < nx; i++) for (let j = 0; j + 1 < ny; j++) for (let k = 0; k + 1 < nz; k++) {
      let x = 0, y = 0, z = 0, n = 0;
      for (const [a, b] of EDGES) {
        const A = [i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2)], B = [i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2)], u = V[id(A[0], A[1], A[2])], v = V[id(B[0], B[1], B[2])];
        if (u < 0 === v < 0) continue;
        const t = u / (u - v); x += X[A[0]] + (X[B[0]] - X[A[0]]) * t; y += Y[A[1]] + (Y[B[1]] - Y[A[1]]) * t; z += Z[A[2]] + (Z[B[2]] - Z[A[2]]) * t; n++;
      }
      if (!n) continue;
      x /= n; y /= n; z = k ? z / n : 0;
      { // down the slope onto the surface: the slope is taken once, the depth three times
        const e = 0.004, gx = (f(x + e, y, z) - f(x - e, y, z)) / (2 * e), gy = (f(x, y + e, z) - f(x, y - e, z)) / (2 * e), gz = k ? (f(x, y, z + e) - f(x, y, z - e)) / (2 * e) : 0, g2 = Math.max(0.3, gx * gx + gy * gy + gz * gz);
        for (let q = 0; q < 3; q++) { const h = f(x, y, z) / g2; x -= gx * h; y -= gy * h; z -= gz * h; }
      }
      const m = this.normal(x, y, z); cell.set(id(i, j, k), [x, y, z, m[0], m[1], k ? m[2] : 0]);
    }
    const out: Tri[] = [], quad = (...c: number[]): void => {
      const [a, b, d, e] = c.map((q) => cell.get(q)); if (!a || !b || !d || !e) return;
      // split along the diagonal whose ends face the same way, so creases are not sawn
      const dot = (p: Vert, q: Vert): number => p[3] * q[3] + p[4] * q[4] + p[5] * q[5];
      out.push(...(dot(a, d) >= dot(b, e) ? [[a, b, d], [a, d, e]] : [[a, b, e], [b, d, e]]) as Tri[]);
    };
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 1; k < nz; k++) {
      const v = V[id(i, j, k)] < 0;
      if (i + 1 < nx && j && v !== V[id(i + 1, j, k)] < 0) quad(id(i, j - 1, k - 1), id(i, j, k - 1), id(i, j, k), id(i, j - 1, k));
      if (j + 1 < ny && i && v !== V[id(i, j + 1, k)] < 0) quad(id(i - 1, j, k - 1), id(i, j, k - 1), id(i, j, k), id(i - 1, j, k));
      if (k + 1 < nz && i && j && v !== V[id(i, j, k + 1)] < 0) quad(id(i - 1, j - 1, k), id(i, j - 1, k), id(i, j, k), id(i - 1, j, k));
    }
    return out;
  }
  /** The skin split into parts by name, both halves. Cuts are taken in order, what is left is `paint`; a cut into '' is thrown away. */
  parts(step: number, cuts: Cut[]): Map<string, Part> {
    let rest = this.net(step); const L = this.s.L, bins = new Map<string, Tri[]>();
    for (const c of cuts) {
      const v = VIEWS[c.view], poly = ccw(c.poly), xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), keep: Tri[] = []; let bin = bins.get(c.to); if (!bin) bins.set(c.to, (bin = []));
      for (const t of rest) {
        const q = t.map((p) => v.at(p, L));
        if (Math.min(q[0][0], q[1][0], q[2][0]) >= x1 || Math.max(q[0][0], q[1][0], q[2][0]) <= x0 || Math.min(q[0][1], q[1][1], q[2][1]) >= y1 || Math.max(q[0][1], q[1][1], q[2][1]) <= y0 || !v.sees([t[0][3] + t[1][3] + t[2][3], t[0][4] + t[1][4] + t[2][4], t[0][5] + t[1][5] + t[2][5]])) { keep.push(t); continue; }
        let inside: Vert[] = [...t]; const off: Vert[][] = [];
        for (let i = 0; i < poly.length && inside.length; i++) {
          const a = poly[i], b = poly[(i + 1) % poly.length], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1, d = inside.map((p) => { const w = v.at(p, L); return (ex * (w[1] - a[1]) - ey * (w[0] - a[0])) / l; }), I: Vert[] = [], O: Vert[] = [];
          for (let k = 0; k < inside.length; k++) {
            const n = (k + 1) % inside.length, p = inside[k], r = inside[n], dp = Math.abs(d[k]) < 1e-6 ? 0 : d[k], dr = Math.abs(d[n]) < 1e-6 ? 0 : d[n];
            if (dp >= 0) I.push(p); if (dp <= 0) O.push(p);
            if (dp * dr < 0) { const m = mix(p, r, dp / (dp - dr)); I.push(m); O.push(m); }
          }
          if (O.length > 2 && d.some((q) => q < -1e-6)) off.push(O);
          inside = I.length > 2 && d.some((q) => q > 1e-6) ? I : [];
        }
        if (!inside.length) { keep.push(t); continue; }
        fan(inside, bin); for (const o of off) fan(o, keep);
      }
      rest = keep;
    }
    bins.set('paint', [...(bins.get('paint') ?? []), ...rest]); bins.delete('');
    const res = new Map<string, Part>(), maps = new Map(cuts.filter((c) => c.uv).map((c) => [c.to, c]));
    for (const [name, tris] of bins) {
      const P: number[] = [], N: number[] = [], I: number[] = [], UV: number[] = [], seen = new Map<string, number>(), m = maps.get(name), w = m?.uv;
      for (const g of [1, -1]) for (const t of tris) for (const p of t) { const k = `${g}|${p.map((q, i) => Math.round(q * (i < 3 ? 2e4 : 500))).join()}`; let n = seen.get(k); if (n === undefined) { n = P.length / 3; seen.set(k, n); P.push(p[0], p[1], p[2] * g); N.push(p[3], p[4], p[5] * g); if (m && w) { const q = VIEWS[m.view].at(p, L), a = w[0] < 0 ? q[0] * g : q[0]; UV.push((a - w[0]) / (w[2] - w[0]), (q[1] - w[1]) / (w[3] - w[1])); } } I.push(n); }
      if (I.length) res.set(name, { P, N, I: fixWinding(P, N, I), ...(w ? { UV } : {}) });
    }
    return res;
  }
}
export interface Part { P: number[]; N: number[]; I: number[]; UV?: number[] }
/** Position and normal. */
type Vert = [number, number, number, number, number, number];
type Tri = [Vert, Vert, Vert];
/** Convex region of the skin in one view: side (x, y), front and rear (z, y), top (x, z), lamp views run around the corner (z + distance from the end, y). */
export interface Cut { view: 'side' | 'front' | 'rear' | 'top' | 'noseCorner' | 'tailCorner'; poly: P2[]; to: string; /** Area of the view that a drawing covers: left, bottom, right, top. From the middle outwards it is mirrored. */ uv?: [number, number, number, number] }
const VIEWS: Record<Cut['view'], { at: (p: Vert, L: number) => P2; sees: (n: P3) => boolean }> = {
  side: { at: (p) => [p[0], p[1]], sees: (n) => n[2] > 0.75 }, front: { at: (p) => [p[2], p[1]], sees: (n) => n[0] < -0.4 }, rear: { at: (p) => [p[2], p[1]], sees: (n) => n[0] > 0.4 }, top: { at: (p) => [p[0], p[2]], sees: (n) => n[1] > 1.2 },
  noseCorner: { at: (p) => [p[2] + 0.9 * p[0], p[1]], sees: (n) => n[0] < 1 && n[1] < 2.7 }, tailCorner: { at: (p, L) => [p[2] + 0.9 * (L - p[0]), p[1]], sees: (n) => n[0] > -1 && n[1] < 2.7 },
};
const EDGES: P2[] = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
const mix = (a: Vert, b: Vert, t: number): Vert => a.map((v, i) => v + (b[i] - v) * t) as Vert;
const fan = (p: Vert[], out: Tri[]): void => { for (let i = 2; i < p.length; i++) out.push([p[0], p[i - 1], p[i]]); };
const area2 = (p: P2[]): number => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
const ccw = (p: P2[]): P2[] => (area2(p) < 0 ? [...p].reverse() : p);
/** Grid lines through the given stops, each with the spacing used up to it. */
function lines(stops: P2[], k: number): number[] { const o = [stops[0][0]]; for (let i = 1; i < stops.length; i++) { const a = stops[i - 1][0], b = stops[i][0], n = Math.max(1, Math.round((b - a) / (stops[i][1] * k))); for (let j = 1; j <= n; j++) o.push(a + ((b - a) * j) / n); } return o; }
/** Convex outline moved outwards. */
export function inflate(poly: P2[], d: number): P2[] {
  const p = ccw(poly), n = p.length;
  return p.map((v, i): P2 => { const a = p[(i + n - 1) % n], c = p[(i + 1) % n], l0 = Math.hypot(v[0] - a[0], v[1] - a[1]), l1 = Math.hypot(c[0] - v[0], c[1] - v[1]), nx = (v[1] - a[1]) / l0 + (c[1] - v[1]) / l1, ny = -(v[0] - a[0]) / l0 - (c[0] - v[0]) / l1, k = (2 / Math.max(0.5, nx * nx + ny * ny)) * d; return [v[0] + nx * k, v[1] + ny * k]; });
}
/** Polyline with its corners rounded off. */
export function bend(p: P2[], r: number, n = 3): P2[] {
  const o: P2[] = [p[0]];
  for (let i = 1; i + 1 < p.length; i++) {
    const v = p[i], a = p[i - 1], c = p[i + 1], la = Math.hypot(a[0] - v[0], a[1] - v[1]), lc = Math.hypot(c[0] - v[0], c[1] - v[1]), ka = Math.min(r / la, 0.45), kc = Math.min(r / lc, 0.45);
    for (let j = 0; j <= n; j++) { const t = j / n, u = 1 - t, f = (k: 0 | 1): number => (v[k] + (a[k] - v[k]) * ka) * u * u + 2 * v[k] * u * t + (v[k] + (c[k] - v[k]) * kc) * t * t; o.push([f(0), f(1)]); }
  }
  o.push(p[p.length - 1]); return o;
}
/** Convex outline with rounded corners. */
export function soft(poly: P2[], r: number, n = 3): P2[] {
  const p = ccw(poly), o: P2[] = [];
  p.forEach((v, i) => {
    const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length], la = Math.hypot(a[0] - v[0], a[1] - v[1]), lc = Math.hypot(c[0] - v[0], c[1] - v[1]), ka = Math.min(r / la, 0.45), kc = Math.min(r / lc, 0.45), A: P2 = [v[0] + (a[0] - v[0]) * ka, v[1] + (a[1] - v[1]) * ka], C: P2 = [v[0] + (c[0] - v[0]) * kc, v[1] + (c[1] - v[1]) * kc];
    for (let j = 0; j <= n; j++) { const t = j / n, u = 1 - t; o.push([A[0] * u * u + 2 * v[0] * u * t + C[0] * t * t, A[1] * u * u + 2 * v[1] * u * t + C[1] * t * t]); }
  });
  return o;
}
export function hull(pts: P2[]): P2[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (q: P2[]): P2[] => { const h: P2[] = []; for (const v of q) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (v[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (v[0] - h[h.length - 2][0]) <= 1e-9) h.pop(); h.push(v); } return h.slice(0, -1); };
  return [...half(p), ...half([...p].reverse())];
}
/** Cuts of a line of the given width: shut lines, trim, slats. */
export const strokes = (view: Cut['view'], line: P2[], w: number, to: string): Cut[] => line.slice(1).map((b, i): Cut => { const a = line[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = ((b[0] - a[0]) / l) * w * 0.5, y = ((b[1] - a[1]) / l) * w * 0.5; return { view, to, poly: [[a[0] - x + y, a[1] - y - x], [b[0] + x + y, b[1] + y - x], [b[0] + x - y, b[1] + y + x], [a[0] - x - y, a[1] - y + x]] }; });
export function fixWinding(P: number[], N: number[], I: number[]): number[] {
  const o: number[] = [];
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * cx + cy * cy + cz * cz < 1e-16) continue;
    if (cx * (N[a] + N[b] + N[c]) + cy * (N[a + 1] + N[b + 1] + N[c + 1]) + cz * (N[a + 2] + N[b + 2] + N[c + 2]) >= 0) o.push(I[i], I[i + 1], I[i + 2]); else o.push(I[i], I[i + 2], I[i + 1]);
  }
  return o;
}
