// Dual contouring of the stone, one square tile at a time, then simplified to three levels of detail.
import { MeshoptSimplifier as S } from 'meshoptimizer';
import { bare, ground, rock, shade } from './field';
import { clamp } from './noise';

export const TILE = 48;
export interface Level { position: Float32Array; normal: Float32Array; color: Float32Array; index: Uint32Array }
const Y0 = -3, Y1 = 95;

interface Raw { p: number[]; idx: number[]; lock: number[] }
/** Surface of the tile whose corner is (x0, z0) on a lattice of h metres. */
export function contour(x0: number, z0: number, h: number, size = TILE, field: (x: number, y: number, z: number) => number = rock, floorAt: (x: number, z: number) => number = ground, isBare: (x: number, z: number) => boolean = bare, y1 = Y1, y0 = Y0): Raw {
  // nodes -1 .. n+1 so that the cells of the neighbours along the border come out the same on both sides
  const n = Math.round(size / h), nx = n + 3, ny = Math.round((y1 - y0) / h) + 1, F = new Float32Array(nx * nx * ny), B = 4;
  const at = (i: number, j: number, k: number): number => (k * nx + i) * ny + j;
  const X = (i: number): number => x0 + (i - 1) * h, Y = (j: number): number => y0 + j * h, Z = (k: number): number => z0 + (k - 1) * h;
  const nb = Math.ceil(nx / B), mb = Math.ceil(ny / B);
  // Coarse look first: only blocks near the surface are sampled
  let any = false;
  const need = new Uint8Array(nb * nb * mb), sign = new Float32Array(nb * nb * mb), reach = B * h * 0.87 * 1.7 + 2.6;
  for (let c = 0; c < nb; c++) for (let a = 0; a < nb; a++) {
    const cx = X(Math.min(a * B + B / 2, nx - 1)), cz = Z(Math.min(c * B + B / 2, nx - 1)), g = ground2(floorAt, cx, cz, B * h), skip = isBare(cx, cz) && isBare(cx + B * h, cz) && isBare(cx - B * h, cz) && isBare(cx, cz + B * h) && isBare(cx, cz - B * h);
    for (let b = 0; b < mb; b++) {
      const q = (c * nb + a) * mb + b, y = Y(b * B + B / 2);
      if (skip || y + B * h < g - 1.5) { sign[q] = 9; continue; }
      const f = field(cx, y, cz); sign[q] = f;
      if (Math.abs(f) < reach) { need[q] = 1; any = true; }
    }
  }
  const out: Raw = { p: [], idx: [], lock: [] };
  if (!any) return out;
  for (let c = 0; c < nb; c++) for (let a = 0; a < nb; a++) for (let b = 0; b < mb; b++) {
    const q = (c * nb + a) * mb + b, f = need[q]!;
    for (let k = c * B; k < Math.min(nx, c * B + B); k++) for (let i = a * B; i < Math.min(nx, a * B + B); i++) { const x = X(i), z = Z(k); for (let j = b * B; j < Math.min(ny, b * B + B); j++) F[at(i, j, k)] = f ? field(x, Y(j), z) : sign[q]!; }
  }
  // Blocks that were skipped take the sign of a wrong guess at times: close the seams between sampled and skipped blocks silently by keeping only faces of sampled ones.
  const sampled = (i: number, j: number, k: number): boolean => need[(Math.floor(k / B) * nb + Math.floor(i / B)) * mb + Math.floor(j / B)] === 1;
  const cell = new Int32Array(nx * nx * ny).fill(-1), E = 0.12, low: boolean[] = [];
  const root = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, fa: number, fb: number): number => {
    let lo = 0, hi = 1, fl = fa, fh = fb;
    for (let r = 0; r < 4; r++) { const t = clamp(fl / (fl - fh), 0.08, 0.92), m = lo + (hi - lo) * t, v = field(ax + (bx - ax) * m, ay + (by - ay) * m, az + (bz - az) * m); if ((v > 0) === (fl > 0)) { lo = m; fl = v; } else { hi = m; fh = v; } if (hi - lo < 0.03) break; }
    return (lo + hi) / 2;
  };
  const grad = (x: number, y: number, z: number): [number, number, number] => { const q0 = field(x + E, y - E, z - E), q1 = field(x - E, y - E, z + E), q2 = field(x - E, y + E, z - E), q3 = field(x + E, y + E, z + E), a = q1 + q2 - q0 - q3, b = q0 + q1 - q2 - q3, c = q0 + q2 - q1 - q3, l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };
  const CE = [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1], [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1]] as const;
  const edgeCache = new Map<number, number[]>();
  const crossing = (i: number, j: number, k: number, ax: number): number[] => {
    const key = at(i, j, k) * 3 + ax; let e = edgeCache.get(key);
    if (!e) { const i2 = i + (ax === 0 ? 1 : 0), j2 = j + (ax === 1 ? 1 : 0), k2 = k + (ax === 2 ? 1 : 0), t = root(X(i), Y(j), Z(k), X(i2), Y(j2), Z(k2), F[at(i, j, k)]!, F[at(i2, j2, k2)]!), x = X(i) + (X(i2) - X(i)) * t, y = Y(j) + (Y(j2) - Y(j)) * t, z = Z(k) + (Z(k2) - Z(k)) * t; e = [x, y, z, ...grad(x, y, z)]; edgeCache.set(key, e); }
    return e;
  };
  const vertex = (i: number, j: number, k: number): number => {
    const key = at(i, j, k); let v = cell[key]!; if (v >= 0) return v;
    let mx = 0, my = 0, mz = 0, m = 0; const hits: number[][] = [];
    for (const [a, b, c, d, e, f] of CE) { const f0 = F[at(i + a, j + b, k + c)]!, f1 = F[at(i + d, j + e, k + f)]!; if ((f0 > 0) === (f1 > 0)) continue; const r = crossing(i + a, j + b, k + c, d > a ? 0 : e > b ? 1 : 2); hits.push(r); mx += r[0]!; my += r[1]!; mz += r[2]!; m++; }
    if (!m) { mx = X(i) + h / 2; my = Y(j) + h / 2; mz = Z(k) + h / 2; m = 1; }
    mx /= m; my /= m; mz /= m;
    // least squares of the tangent planes, pulled gently to the mean
    let a00 = 0.12, a01 = 0, a02 = 0, a11 = 0.12, a12 = 0, a22 = 0.12, b0 = 0, b1 = 0, b2 = 0;
    for (const r of hits) { const [x, y, z, nx_, ny_, nz_] = r as [number, number, number, number, number, number], d = nx_ * (x - mx) + ny_ * (y - my) + nz_ * (z - mz); a00 += nx_ * nx_; a01 += nx_ * ny_; a02 += nx_ * nz_; a11 += ny_ * ny_; a12 += ny_ * nz_; a22 += nz_ * nz_; b0 += nx_ * d; b1 += ny_ * d; b2 += nz_ * d; }
    const det = a00 * (a11 * a22 - a12 * a12) - a01 * (a01 * a22 - a12 * a02) + a02 * (a01 * a12 - a11 * a02) || 1;
    const dx = (b0 * (a11 * a22 - a12 * a12) - a01 * (b1 * a22 - a12 * b2) + a02 * (b1 * a12 - a11 * b2)) / det, dy = (a00 * (b1 * a22 - a12 * b2) - b0 * (a01 * a22 - a12 * a02) + a02 * (a01 * b2 - b1 * a02)) / det, dz = (a00 * (a11 * b2 - b1 * a12) - a01 * (a01 * b2 - b1 * a02) + b0 * (a01 * a12 - a11 * a02)) / det;
    const c = 0.06 * h;
    v = out.p.length / 3;
    out.p.push(clamp(mx + dx, X(i) + c, X(i) + h - c), clamp(my + dy, Y(j) + c, Y(j) + h - c), clamp(mz + dz, Z(k) + c, Z(k) + h - c));
    { const px = out.p[v * 3]!, py = out.p[v * 3 + 1]!, pz = out.p[v * 3 + 2]!; low.push(py < floorAt(px, pz) - 1); }
    // cells 0 and n+1 lie in the neighbours, cells 1 and n are touched by both
    out.lock.push(i <= 1 || k <= 1 || i >= n || k >= n ? 1 : 0);
    return (cell[key] = v);
  };
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    const P = out.p;
    if (low[a] && low[b] && low[c] && low[d]) return;
    const l = (u: number, v: number): number => (P[u * 3]! - P[v * 3]!) ** 2 + (P[u * 3 + 1]! - P[v * 3 + 1]!) ** 2 + (P[u * 3 + 2]! - P[v * 3 + 2]!) ** 2;
    if (l(a, c) <= l(b, d)) flip ? out.idx.push(a, c, b, a, d, c) : out.idx.push(a, b, c, a, c, d);
    else flip ? out.idx.push(a, d, b, b, d, c) : out.idx.push(a, b, d, b, c, d);
  };
  for (let k = 1; k <= n; k++) for (let i = 1; i <= n; i++) for (let j = 1; j < ny - 1; j++) {
    const f = F[at(i, j, k)]! > 0;
    if (!sampled(i, j, k)) continue;
    if ((F[at(i + 1, j, k)]! > 0) !== f && sampled(i + 1, j, k)) quad(vertex(i, j - 1, k - 1), vertex(i, j, k - 1), vertex(i, j, k), vertex(i, j - 1, k), !f);
    if ((F[at(i, j + 1, k)]! > 0) !== f && sampled(i, j + 1, k)) quad(vertex(i - 1, j, k - 1), vertex(i - 1, j, k), vertex(i, j, k), vertex(i, j, k - 1), !f);
    if ((F[at(i, j, k + 1)]! > 0) !== f && sampled(i, j, k + 1)) quad(vertex(i - 1, j - 1, k), vertex(i, j - 1, k), vertex(i, j, k), vertex(i - 1, j, k), !f);
  }
  return out;
}
function ground2(g: (x: number, z: number) => number, x: number, z: number, r: number): number { return Math.min(g(x, z), g(x + r, z), g(x - r, z), g(x, z + r), g(x, z - r)); }

const DIRS: number[][] = [];
for (let i = 0; i < 18; i++) { const t = Math.acos(1 - (2 * (i + 0.5)) / 18), a = i * 2.39996; DIRS.push([Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)]); }
function occlusion(x: number, y: number, z: number, nx: number, ny: number, nz: number, field: (x: number, y: number, z: number, lite?: boolean) => number): number {
  let open = 0, w = 0;
  const ox = x + nx * 0.25, oy = y + ny * 0.25, oz = z + nz * 0.25, g = ground(x, z);
  for (const [a, b, c] of DIRS as [number, number, number][]) {
    const d = a * nx + b * ny + c * nz; if (d < 0.12) continue;
    let v = 1;
    for (const s of [0.5, 1.2, 2.6, 5, 8.5]) { const py = oy + b * s; if (py < g - 0.2 || field(ox + a * s, py, oz + c * s, true) > 0.1) { v = Math.min(1, s / 12); break; } }
    open += v * d; w += d;
  }
  return w ? open / w : 1;
}

/** Turns an index over bare positions into vertices with a normal per face side, so that ledges stay crisp. */
export function dress(pos: Float32Array, idx: Uint32Array, field: typeof rock, tone: typeof shade | Float32Array, ao: boolean, E = 0.14, skirt?: { on: (v: number) => boolean; depth: number }): Level {
  const P: number[] = [], Nn: number[] = [], C: number[] = [], I = new Uint32Array(idx.length), twins: number[][] = [], col = [0, 0, 0, 0, 0], aoOf = new Map<number, number>();
  let t = 0;
  for (let q = 0; q < idx.length; q += 3) {
    const v = [idx[q]!, idx[q + 1]!, idx[q + 2]!], p = v.map((i) => [pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!]) as [number[], number[], number[]];
    const ux = p[1][0]! - p[0][0]!, uy = p[1][1]! - p[0][1]!, uz = p[1][2]! - p[0][2]!, wx = p[2][0]! - p[0][0]!, wy = p[2][1]! - p[0][1]!, wz = p[2][2]! - p[0][2]!;
    let fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx; const L = Math.hypot(fx, fy, fz);
    if (L < 1e-7) continue;
    fx /= L; fy /= L; fz /= L;
    const cx = (p[0][0]! + p[1][0]! + p[2][0]!) / 3, cy = (p[0][1]! + p[1][1]! + p[2][1]!) / 3, cz = (p[0][2]! + p[1][2]! + p[2][2]!) / 3;
    for (let k = 0; k < 3; k++) {
      const [x, y, z] = p[k] as [number, number, number], dl = Math.hypot(cx - x, cy - y, cz - z) || 1, s = Math.min(0.5 * dl, E * 2.8) / dl, sx = x + (cx - x) * s, sy = y + (cy - y) * s, sz = z + (cz - z) * s;
      // four corners of a tetrahedron are enough for the gradient
      const q0 = field(sx + E, sy - E, sz - E), q1 = field(sx - E, sy - E, sz + E), q2 = field(sx - E, sy + E, sz - E), q3 = field(sx + E, sy + E, sz + E);
      let a = q1 + q2 - q0 - q3, b = q0 + q1 - q2 - q3, c = q0 + q2 - q1 - q3; const l = Math.hypot(a, b, c) || 1;
      a = a / l + 0.55 * fx; b = b / l + 0.55 * fy; c = c / l + 0.55 * fz;
      let m = Math.hypot(a, b, c) || 1; a /= m; b /= m; c /= m;
      if (a * fx + b * fy + c * fz < 0.45) { a = a * 0.35 + fx; b = b * 0.35 + fy; c = c * 0.35 + fz; m = Math.hypot(a, b, c) || 1; a /= m; b /= m; c /= m; }
      const have = (twins[v[k]!] ??= []);
      let id = have.find((i) => Nn[i * 3]! * a + Nn[i * 3 + 1]! * b + Nn[i * 3 + 2]! * c > 0.9);
      if (id === undefined) {
        id = P.length / 3; have.push(id); P.push(x, y, z); Nn.push(a, b, c);
        if (tone instanceof Float32Array) { const q = v[k]! * 4; C.push(tone[q]!, tone[q + 1]!, tone[q + 2]!, tone[q + 3]!); I[t++] = id; continue; }
        let o = aoOf.get(v[k]!); if (o === undefined) { o = ao ? occlusion(x, y, z, a, b, c, field) : 1; aoOf.set(v[k]!, o); }
        tone(x, y, z, b, o, col); C.push(col[0]!, col[1]!, col[2]!, col[3]!);
      }
      I[t++] = id;
    }
  }
  const index = Array.from(I.subarray(0, t));
  if (skirt) {
    // Neighbouring tiles may show another level of detail: hang a strip into the stone along the seam
    const open = new Map<number, [number, number]>(), N = pos.length / 3;
    for (let q = 0; q < idx.length; q += 3) for (let k = 0; k < 3; k++) { const a = idx[q + k]!, b = idx[q + ((k + 1) % 3)]!; if (!open.delete(b * N + a)) open.set(a * N + b, [a, b]); }
    const low = new Map<number, number>(), drop = (v: number): number => { let d = low.get(v); if (d === undefined) { const i = twins[v]![0]!; d = P.length / 3; low.set(v, d); P.push(P[i * 3]! - Nn[i * 3]! * skirt.depth, P[i * 3 + 1]! - Nn[i * 3 + 1]! * skirt.depth, P[i * 3 + 2]! - Nn[i * 3 + 2]! * skirt.depth); Nn.push(Nn[i * 3]!, Nn[i * 3 + 1]!, Nn[i * 3 + 2]!); C.push(C[i * 4]!, C[i * 4 + 1]!, C[i * 4 + 2]!, C[i * 4 + 3]!); } return d; };
    for (const [a, b] of open.values()) { if (!skirt.on(a) || !skirt.on(b) || !twins[a]?.length || !twins[b]?.length) continue; const i = twins[a]![0]!, j = twins[b]![0]!, c = drop(a), d = drop(b); index.push(i, c, j, j, c, d, i, j, c, j, d, c); }
  }
  return { position: new Float32Array(P), normal: new Float32Array(Nn), color: new Float32Array(C), index: new Uint32Array(index) };
}

/** Share of the triangles to keep, largest error in metres, metres of error for a full change of colour. */
export interface LevelSpec { ratio: number; error: number; colour: number }
/** Coarser levels out of the finest one. Borders are free, skirts close the seams. */
export async function coarser(l: Level, x0: number, z0: number, size: number, specs: (LevelSpec & { skirt: number; grain: number })[], field: typeof rock = rock): Promise<Level[]> {
  await S.ready;
  const map = new Map<string, number>(), pos: number[] = [], att: number[] = [], idx = new Uint32Array(l.index.length), at: number[] = [];
  for (let i = 0; i < l.position.length / 3; i++) { const p = [l.position[i * 3]!, l.position[i * 3 + 1]!, l.position[i * 3 + 2]!], k = p.map((v) => Math.round(v * 500)).join(); let v = map.get(k); if (v === undefined) { v = pos.length / 3; map.set(k, v); pos.push(...p); att.push(l.color[i * 4]!, l.color[i * 4 + 1]!, l.color[i * 4 + 2]!, l.color[i * 4 + 3]!); } at[i] = v; }
  let t = 0; for (let q = 0; q < l.index.length; q += 3) { const a = at[l.index[q]!]!, b = at[l.index[q + 1]!]!, c = at[l.index[q + 2]!]!; if (a !== b && b !== c && a !== c) { idx[t++] = a; idx[t++] = b; idx[t++] = c; } }
  const full = idx.slice(0, t), base = new Float32Array(pos), near = (p: Float32Array, d: number) => (v: number): boolean => { const x = p[v * 3]! - x0, z = p[v * 3 + 2]! - z0; return x < d || z < d || x > size - d || z > size - d; };
  // The finest level keeps its vertices and only gets the skirt
  const fine: Level = { position: l.position, normal: l.normal, color: l.color, index: l.index }, open = new Map<number, [number, number]>(), N = pos.length / 3, on = near(base, 0.51);
  for (let q = 0; q < l.index.length; q += 3) for (let k = 0; k < 3; k++) { const i = l.index[q + k]!, j = l.index[q + ((k + 1) % 3)]!, a = at[i]!, b = at[j]!; if (a === b) continue; if (!open.delete(b * N + a)) open.set(a * N + b, [i, j]); }
  { const P = Array.from(l.position), Nn = Array.from(l.normal), C = Array.from(l.color), index = Array.from(l.index), low = new Map<number, number>(), drop = (i: number): number => { let d = low.get(i); if (d === undefined) { d = P.length / 3; low.set(i, d); for (let k = 0; k < 3; k++) { P.push(P[i * 3 + k]! - Nn[i * 3 + k]! * 0.5); Nn.push(Nn[i * 3 + k]!); } for (let k = 0; k < 4; k++) C.push(C[i * 4 + k]!); } return d; };
    for (const [i, j] of open.values()) if (on(at[i]!) && on(at[j]!)) { const c = drop(i), d = drop(j); index.push(i, c, j, j, c, d, i, j, c, j, d, c); }
    fine.position = new Float32Array(P); fine.normal = new Float32Array(Nn); fine.color = new Float32Array(C); fine.index = new Uint32Array(index); }
  const out: Level[] = [fine];
  for (const s of specs) {
    const p = base.slice(), a = new Float32Array(att), list = full.slice(), w = s.colour, [n] = S.simplifyWithUpdate(list, p, 3, a, 4, [w, w, w], null, Math.floor((full.length * s.ratio) / 3) * 3, s.error, ['ErrorAbsolute', 'Prune']) as unknown as [number, number];
    out.push(dress(p, list.slice(0, n), field, a, false, s.grain, { on: near(p, 0.51 + s.error), depth: s.skirt }));
  }
  return out;
}
export async function levels(raw: Raw, specs: LevelSpec[], field: typeof rock = rock, tone: typeof shade = shade, ao = true): Promise<Level[]> {
  await S.ready;
  if (!raw.idx.length) return [];
  const count = raw.p.length / 3, base = new Float32Array(raw.p), attr = new Float32Array(count * 3), col = [0, 0, 0, 0, 0], lock = new Uint8Array(raw.lock);
  for (let i = 0; i < count; i++) { tone(base[i * 3]!, base[i * 3 + 1]!, base[i * 3 + 2]!, 0, 1, col); attr.set([col[0]!, col[1]!, col[2]!], i * 3); }
  const out: Level[] = [], full = new Uint32Array(raw.idx);
  for (const s of specs) {
    const pos = base.slice(), at = attr.slice(), list = full.slice(), w = s.colour;
    const [n] = S.simplifyWithUpdate(list, pos, 3, at, 3, [w, w, w], lock, Math.floor((full.length * s.ratio) / 3) * 3, s.error, ['ErrorAbsolute', 'Prune']) as unknown as [number, number];
    out.push(dress(pos, list.slice(0, n), field, tone, ao));
  }
  return out;
}
