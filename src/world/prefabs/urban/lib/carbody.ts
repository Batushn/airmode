// Car bodies without modelled meshes: a signed distance function (side silhouette, plan taper, barrel shaped flanks, glasshouse with
// tumblehome) is wrapped with a structured grid. Normals come from the distance field, so paint reflections flow like on pressed steel.
import type { Build, P2, P3, Surf } from './build';

export interface CarSpec {
  L: number; W: number; H: number;
  /** Axle positions from the front, wheel radius, tyre width. */
  xf: number; xr: number; R: number; tyre: number;
  /** Side silhouette of the lower body and of the glasshouse: x from the nose, y from the ground. */
  body: P2[]; green: P2[];
  round: number; roundG: number;
  /** Half width of the glasshouse at the belt and at the roof, with their heights. */
  gw: [number, number]; gy: [number, number];
  /** Narrowing of the nose and of the tail in plan view. */
  nose: number; tail: number;
  /** Shoulder height. */
  belt: number;
  spineY?: number;
}
const smax = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
const smin = (a: number, b: number, k: number): number => -smax(-a, -b, k);

function polySdf(poly: P2[], r: number): (x: number, y: number) => number {
  // inset by r, then grow back: rounds the convex corners
  const area = poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const P = area > 0 ? poly : [...poly].reverse(), n = P.length;
  const I = P.map((p, i): P2 => {
    const a = P[(i + n - 1) % n], c = P[(i + 1) % n], l0 = Math.hypot(p[0] - a[0], p[1] - a[1]), l1 = Math.hypot(c[0] - p[0], c[1] - p[1]);
    const d0 = [(p[0] - a[0]) / l0, (p[1] - a[1]) / l0], d1 = [(c[0] - p[0]) / l1, (c[1] - p[1]) / l1], nx = -(d0[1] + d1[1]), ny = d0[0] + d1[0], k = (2 / Math.max(0.35, nx * nx + ny * ny)) * r;
    return [p[0] + nx * k, p[1] + ny * k];
  });
  return (x, y) => {
    let d = Infinity, inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const a = I[j], b = I[i], ex = b[0] - a[0], ey = b[1] - a[1], wx = x - a[0], wy = y - a[1], t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey))), dx = wx - ex * t, dy = wy - ey * t;
      d = Math.min(d, dx * dx + dy * dy);
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return (inside ? -Math.sqrt(d) : Math.sqrt(d)) - r;
  };
}

export class CarBody {
  readonly sdf: (x: number, y: number, z: number) => number;
  constructor(readonly s: CarSpec) {
    const lower = polySdf(s.body, s.round), green = polySdf(s.green, s.roundG), hw = s.W / 2;
    const plan = (x: number): number => {
      const a = Math.max(0, 1 - x / (s.L * 0.3)), b = Math.max(0, 1 - (s.L - x) / (s.L * 0.24));
      return hw - s.nose * a * a * (0.55 + 0.45 * a) - s.tail * b * b;
    };
    const flank = (y: number): number => { // barrel, shoulder crease, tuck-in at the rocker
      const d = y - (s.belt - 0.2), up = Math.max(0, d), lo = Math.max(0, -d);
      return -0.16 * up * up - 0.13 * lo * lo - 0.02 * Math.exp(-(((y - (s.belt - 0.33)) / 0.09) ** 2));
    };
    const tg = (s.gw[0] - s.gw[1]) / (s.gy[1] - s.gy[0]), cg = 1 / Math.hypot(1, tg);
    this.sdf = (x, y, z) => {
      const az = Math.abs(z), dl = smax(lower(x, y), az - plan(x) - flank(y), 0.1);
      const gz = (az - (s.gw[0] - tg * (y - s.gy[0])) + 0.05 * Math.max(0, (Math.abs(x - s.L * 0.55) / s.L) * 2) ** 2) * cg;
      const dg = smax(green(x, y), gz, 0.13);
      return smin(dl, dg, 0.045);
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

  /** Painted shell. q: 1 full, 0.5 half resolution. Wheel arches are cut by pulling the grid lines onto the arch circles. */
  shell(b: Build, s: Surf, q = 1, sink?: (p: P3, n: P3) => boolean, archR = this.s.R * 1.17): void {
    const S = this.s, y0 = S.spineY ?? 0.52, xa = 0.5, xb = S.L - 0.5, bottom = Math.min(...S.body.map((p) => p[1])), caps = Math.round(16 * q), mid = Math.round(((xb - xa) / 0.065) * q);
    const rows0 = [-32, -26, -20, -14, -8, -2, 4, 10, 15, 19, 22.5, 26, 29.5, 33, 38, 43, 47, 51, 54.5, 58, 62, 67, 73, 81, 90], rows = q >= 1 ? rows0 : rows0.filter((_, i) => i % 2 === 0);
    const cols: { x: number; f: number; e: number }[] = [];
    for (let i = 0; i < caps; i++) cols.push({ x: xa, f: 0.02 + (i / caps) * 0.98, e: -1 });
    for (let i = 0; i <= mid; i++) cols.push({ x: xa + ((xb - xa) * i) / mid, f: 1, e: 0 });
    for (let i = caps - 1; i >= 0; i--) cols.push({ x: xb, f: 0.02 + (i / caps) * 0.98, e: 1 });
    const nr = rows.length, P: number[] = [], N: number[] = [], snap: number[] = [];
    for (const c of cols) for (const deg of rows) {
      // around the nose and the tail the lower rows spread until they meet below the pole, otherwise a wedge stays open there
      const th = ((c.e && deg < 0 ? deg * (1 + 1.82 * (1 - c.f * c.f)) : deg) * Math.PI) / 180, ph = c.f * Math.PI * 0.5, d: P3 = [c.e * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th) * Math.sin(ph)];
      let p = this.cast([c.x + d[0] * 4, y0 + d[1] * 4, d[2] * 4], [-d[0], -d[1], -d[2]]), sn = 0;
      for (const xw of [S.xf, S.xr]) {
        const dx = p[0] - xw, dy = p[1] - S.R, r = Math.hypot(dx, dy);
        if (p[2] > S.W * 0.3 && r < archR + 0.012 && deg < 30) { const k = archR / Math.max(r, 1e-3); let nx = xw + dx * k, ny = S.R + dy * k; if (r < 0.02) { nx = xw; ny = S.R + archR; } p = this.side(nx, Math.max(ny, bottom + 0.03)); p[1] = Math.max(ny, bottom - 0.01); sn = xw; }
      }
      const nm = this.normal(...p);
      if (!sn && sink?.(p, nm)) p = [p[0] - nm[0] * 0.02, p[1] - nm[1] * 0.02, p[2] - nm[2] * 0.02];
      P.push(...p); N.push(...nm); snap.push(sn);
    }
    const I: number[] = [];
    for (let i = 0; i + 1 < cols.length; i++) for (let j = 0; j + 1 < nr; j++) {
      const a = i * nr + j, bb = a + nr, c = bb + 1, d = a + 1;
      if (snap[a] && snap[a] === snap[bb] && snap[a] === snap[c] && snap[a] === snap[d]) continue;
      I.push(a, bb, c, a, c, d);
    }
    // left half is the mirror image
    b.mesh(s, P, N, fixWinding(P, N, I));
    const Pm = P.map((v, i) => (i % 3 === 2 ? -v : v)), Nm = N.map((v, i) => (i % 3 === 2 ? -v : v));
    b.mesh(s, Pm, Nm, fixWinding(Pm, Nm, I));
  }
  /** Sheet on the surface between two curves given in a view plane; `lift` pushes it out along the normal. */
  patch(b: Build, s: Surf, lo: P2[], hi: P2[], view: (a: number, y: number) => P3, nu: number, nv: number, lift: number): void {
    const at = (c: P2[], t: number): P2 => { const L = c.map((p, i) => (i ? Math.hypot(p[0] - c[i - 1][0], p[1] - c[i - 1][1]) : 0)), tot = L.reduce((x, y) => x + y, 0); let d = t * tot; for (let i = 1; i < c.length; i++) { if (d <= L[i] || i === c.length - 1) { const k = Math.min(1, d / (L[i] || 1)); return [c[i - 1][0] + (c[i][0] - c[i - 1][0]) * k, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * k]; } d -= L[i]; } return c[0]; };
    const P: number[] = [], N: number[] = [], I: number[] = [], U: number[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p0 = at(lo, i / nu), p1 = at(hi, i / nu), t = j / nv, q = view(p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t), n = this.normal(...q);
      P.push(q[0] + n[0] * lift, q[1] + n[1] * lift, q[2] + n[2] * lift); N.push(...n); U.push(i / nu, t);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, c = a + nu + 2; I.push(a, a + 1, c, a, c, a + nu + 1); }
    b.mesh(s, P, N, fixWinding(P, N, I), U);
  }
  /** Flat band along a line on the surface: shut lines, rubber seals, trim. */
  ribbon(b: Build, s: Surf, line: P2[], view: (a: number, y: number) => P3, width: number, lift: number, step = 0.08, closed = false): void {
    const pts: P3[] = [], ln = closed ? [...line, line[0]] : line;
    for (let i = 0; i + 1 < ln.length; i++) { const n = Math.max(1, Math.round(Math.hypot(ln[i + 1][0] - ln[i][0], ln[i + 1][1] - ln[i][1]) / step)); for (let k = 0; k < n; k++) { const t = k / n; pts.push(view(ln[i][0] + (ln[i + 1][0] - ln[i][0]) * t, ln[i][1] + (ln[i + 1][1] - ln[i][1]) * t)); } }
    pts.push(view(...ln[ln.length - 1]));
    const P: number[] = [], N: number[] = [], I: number[] = [], m = pts.length;
    for (let i = 0; i < m; i++) {
      const p = pts[i], a = closed ? pts[(i + m - 2) % (m - 1)] : pts[Math.max(0, i - 1)], c = closed ? pts[(i + 1) % (m - 1)] : pts[Math.min(m - 1, i + 1)], n = this.normal(...p), t = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let x = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]]; const l = Math.hypot(x[0], x[1], x[2]) || 1; x = x.map((v) => (v / l) * width * 0.5);
      for (const g of [-1, 1]) { P.push(p[0] + x[0] * g + n[0] * lift, p[1] + x[1] * g + n[1] * lift, p[2] + x[2] * g + n[2] * lift); N.push(...n); }
      if (i + 1 < m) { const k = i * 2; I.push(k, k + 1, k + 3, k, k + 3, k + 2); }
    }
    b.mesh(s, P, N, fixWinding(P, N, I));
  }
}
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
