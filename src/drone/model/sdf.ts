// Flat parts are described as 2D distance fields (negative inside) and traced into outlines. Unions with a radius give the fillets a CNC router leaves behind.
import * as THREE from 'three';
import type { PlateShape, V2 } from './geo';

export type Sdf = (x: number, z: number) => number;

export const circle = (cx: number, cz: number, r: number): Sdf => (x, z) => Math.hypot(x - cx, z - cz) - r;
export const rbox = (cx: number, cz: number, hx: number, hz: number, r = 0, rot = 0): Sdf => {
  const c = Math.cos(rot), s = Math.sin(rot);
  return (x, z) => {
    const dx = x - cx, dz = z - cz, px = Math.abs(dx * c + dz * s) - hx + r, pz = Math.abs(-dx * s + dz * c) - hz + r;
    return Math.hypot(Math.max(px, 0), Math.max(pz, 0)) + Math.min(Math.max(px, pz), 0) - r;
  };
};
/** Segment with a radius that changes from ra to rb. */
export const taper = (ax: number, az: number, bx: number, bz: number, ra: number, rb: number): Sdf => {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9;
  return (x, z) => { const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2)); return Math.hypot(x - ax - dx * t, z - az - dz * t) - (ra + (rb - ra) * t); };
};
export const slot = (cx: number, cz: number, half: number, r: number, rot = 0): Sdf => taper(cx - Math.sin(rot) * half, cz - Math.cos(rot) * half, cx + Math.sin(rot) * half, cz + Math.cos(rot) * half, r, r);
export const polygon = (p: V2[], r = 0): Sdf => (x, z) => {
  let d = Infinity, inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j], ex = xj - xi, ez = zj - zi, wx = x - xi, wz = z - zi;
    const t = Math.min(1, Math.max(0, (wx * ex + wz * ez) / (ex * ex + ez * ez || 1e-9)));
    d = Math.min(d, Math.hypot(wx - ex * t, wz - ez * t));
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return (inside ? -d : d) - r;
};
const smin = (a: number, b: number, k: number): number => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const union = (k: number, ...f: Sdf[]): Sdf => (x, z) => { let d = f[0](x, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, z), k); return d; };
export const cut = (body: Sdf, ...holes: Sdf[]): Sdf => (x, z) => { let d = body(x, z); for (const h of holes) d = Math.max(d, -h(x, z)); return d; };
/** Cut with rounded inner corners. */
export const cutSoft = (k: number, body: Sdf, ...holes: Sdf[]): Sdf => (x, z) => { let d = body(x, z); for (const h of holes) d = -smin(-d, h(x, z), k); return d; };
export const both = (k: number, a: Sdf, b: Sdf): Sdf => (x, z) => -smin(-a(x, z), -b(x, z), k);
export const mirrorX = (f: Sdf): Sdf => (x, z) => f(Math.abs(x), z);
export const mirrorZ = (f: Sdf): Sdf => (x, z) => f(x, Math.abs(z));

/** Traces the zero line on a grid, snaps the points onto it and drops the ones that carry no shape. `tol` is the allowed deviation in mm. */
export function trace(f: Sdf, bounds: [x0: number, z0: number, x1: number, z1: number], cell: number, tol: number): PlateShape {
  const [x0, z0, x1, z1] = bounds, nx = Math.ceil((x1 - x0) / cell) + 3, nz = Math.ceil((z1 - z0) / cell) + 3, ox = x0 - cell, oz = z0 - cell;
  const g = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) g[j * nx + i] = f(ox + i * cell, oz + j * cell) || 1e-6;
  // Edge ids: 2 * cell index for the edge along x, + 1 for the edge along z.
  const next = new Map<number, number>();
  const at = (i: number, j: number) => g[j * nx + i];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = at(i, j) < 0, b = at(i + 1, j) < 0, c = at(i + 1, j + 1) < 0, d = at(i, j + 1) < 0;
    const code = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
    if (code === 0 || code === 15) continue;
    const e0 = 2 * (j * nx + i), e1 = 2 * (j * nx + i + 1) + 1, e2 = 2 * ((j + 1) * nx + i), e3 = e0 + 1;
    // Direction keeps the inside on the left when looking along the edge with z pointing down.
    const S: Record<number, number[]> = { 1: [e0, e3], 2: [e1, e0], 3: [e1, e3], 4: [e2, e1], 5: [e0, e3, e2, e1], 6: [e2, e0], 7: [e2, e3], 8: [e3, e2], 9: [e0, e2], 10: [e1, e0, e3, e2], 11: [e1, e2], 12: [e3, e1], 13: [e0, e1], 14: [e3, e0] };
    const s = S[code];
    for (let k = 0; k < s.length; k += 2) next.set(s[k], s[k + 1]);
  }
  const point = (e: number): V2 => {
    const i0 = e >> 1, i = i0 % nx, j = (i0 / nx) | 0, va = g[i0], horizontal = (e & 1) === 0, vb = horizontal ? g[i0 + 1] : g[i0 + nx], t = va / (va - vb);
    return [ox + (i + (horizontal ? t : 0)) * cell, oz + (j + (horizontal ? 0 : t)) * cell];
  };
  const h = 0.02;
  const grad = (x: number, z: number): V2 => { const a = f(x + h, z) - f(x - h, z), b = f(x, z + h) - f(x, z - h), l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
  const rings: V2[][] = [];
  while (next.size) {
    const start = next.keys().next().value as number;
    const ring: V2[] = [];
    let e = start;
    for (;;) { const n = next.get(e); if (n === undefined) break; next.delete(e); ring.push(point(e)); e = n; if (e === start) break; }
    if (ring.length < 6) continue;
    for (const p of ring) for (let k = 0; k < 2; k++) { const d = f(p[0], p[1]); if (Math.abs(d) < cell) { const n = grad(p[0], p[1]); p[0] -= n[0] * d; p[1] -= n[1] * d; } }
    const s = simplify(ring, tol);
    if (s.length >= 3) rings.push(s);
  }
  const area = (r: V2[]) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
  const loops: PlateShape['loops'] = [], tris: number[] = [];
  const outer = rings.filter((r) => Math.sign(area(r)) === Math.sign(area(rings.reduce((a, b) => (Math.abs(area(a)) > Math.abs(area(b)) ? a : b), rings[0]))));
  const holes = rings.filter((r) => !outer.includes(r));
  const inside = (p: V2, r: V2[]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  let base = 0;
  for (const o of outer) {
    const hs = holes.filter((q) => inside(q[0], o)), group = [o, ...hs];
    // three wants (x, y) with y up; z points down here, so triangles come out facing -Y and are flipped.
    const t = THREE.ShapeUtils.triangulateShape(o.map((p) => new THREE.Vector2(p[0], p[1])), hs.map((q) => q.map((p) => new THREE.Vector2(p[0], p[1]))));
    const all = group.flat();
    for (const [a, b, c] of t) {
      const [A, B, C] = [all[a], all[b], all[c]], up = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0;
      if (up) tris.push(base + a, base + b, base + c); else tris.push(base + a, base + c, base + b);
    }
    for (const r of group) {
      const n = r.length, pts = new Float32Array(n * 2), nrm = new Float32Array(n * 2);
      // Same orientation for every loop (outline and holes): walls are emitted with the solid on one side.
      for (let i = 0; i < n; i++) { pts[i * 2] = r[i][0]; pts[i * 2 + 1] = r[i][1]; const q = grad(r[i][0], r[i][1]); nrm[i * 2] = q[0]; nrm[i * 2 + 1] = q[1]; }
      loops.push({ pts, nrm, n }); base += n;
    }
  }
  return { loops, tris: new Uint32Array(tris) };
}

/** Douglas-Peucker on a closed ring. */
function simplify(r: V2[], tol: number): V2[] {
  const n = r.length;
  if (n < 8) return r;
  let far = 0, fd = -1;
  for (let i = 1; i < n; i++) { const d = Math.hypot(r[i][0] - r[0][0], r[i][1] - r[0][1]); if (d > fd) { fd = d; far = i; } }
  const keep = new Uint8Array(n); keep[0] = keep[far] = 1;
  const st: V2[] = [[0, far], [far, n]];
  while (st.length) {
    const [a, b] = st.pop()!, A = r[a], B = r[b % n], dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz) || 1e-9;
    let m = -1, md = tol;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((r[i][0] - A[0]) * dz - (r[i][1] - A[1]) * dx) / l; if (d > md) { md = d; m = i; } }
    if (m > 0) { keep[m] = 1; st.push([a, m], [m, b]); }
  }
  return r.filter((_, i) => keep[i]);
}
