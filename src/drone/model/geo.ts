// Small mesh builder for the drone: everything lands in a few merged buffers that share one material.
// Units are millimetres until toBufferGeometry() scales to metres.
import * as THREE from 'three';

/** Surface patterns evaluated in the fragment shader, see material.ts. */
export const PAT = { plain: 0, twill: 1, layers: 2, print: 3, turned: 4, atlas: 5, strap: 6, copper: 7, forged: 8, grain: 9, foam: 10, glow: 11, brushed: 12 } as const;
export type Pattern = (typeof PAT)[keyof typeof PAT];

export interface Surf {
  /** Square root of the linear colour, 0..255: keeps steps fine in the dark. */
  c: [number, number, number];
  rough: number; metal: number; pat: Pattern; coat: number;
}
const tmpColor = new THREE.Color();
export function surf(color: string | [number, number, number], rough = 0.5, metal = 0, pat: Pattern = PAT.plain, coat = 0): Surf {
  let l: [number, number, number];
  if (typeof color === 'string') { tmpColor.set(color); l = [tmpColor.r, tmpColor.g, tmpColor.b]; } else l = color;
  return { c: l.map((v) => Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, v))))) as Surf['c'], rough, metal, pat, coat };
}
export const tint = (s: Surf, k: number): Surf => ({ ...s, c: s.c.map((v) => Math.min(255, Math.round(v * Math.sqrt(k)))) as Surf['c'] });

export type V2 = [number, number];
export type V3 = [number, number, number];
export type UvRect = [u0: number, v0: number, u1: number, v1: number];

export interface PlateShape {
  /** Closed loops with outward normals; the first of a group is the outline, the rest are its holes. */
  loops: { pts: Float32Array; nrm: Float32Array; n: number }[];
  /** Triangles over the concatenated points of all loops. */
  tris: Uint32Array;
}

const v = new THREE.Vector3(), nv = new THREE.Vector3(), nm = new THREE.Matrix3();

export class Geo {
  private pos = new Float32Array(3 * 4096);
  private nor = new Int16Array(4 * 4096);
  private uvs = new Float32Array(2 * 4096);
  private col = new Uint8Array(4 * 4096);
  private srf = new Uint8Array(4 * 4096);
  private idx = new Uint32Array(3 * 8192);
  nv = 0;
  ni = 0;
  s: Surf = surf('#808080');
  private stack: THREE.Matrix4[] = [];
  readonly m = new THREE.Matrix4();
  private flip = false;
  private dirty = true;

  /** Runs `fn` inside a local coordinate system. */
  at(m: THREE.Matrix4 | V3, fn: () => void): void {
    this.stack.push(this.m.clone());
    if (Array.isArray(m)) this.m.multiply(new THREE.Matrix4().makeTranslation(...m)); else this.m.multiply(m);
    this.dirty = true;
    fn();
    this.m.copy(this.stack.pop()!);
    this.dirty = true;
  }
  /** Translation plus Euler angles in degrees (order YXZ). */
  put(p: V3, r: V3, fn: () => void, scale: number | V3 = 1): void {
    const k = THREE.MathUtils.DEG2RAD, s = Array.isArray(scale) ? new THREE.Vector3(...scale) : new THREE.Vector3(scale, scale, scale);
    this.at(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * k, r[1] * k, r[2] * k, 'YXZ')), s), fn);
  }

  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u = 0, w = 0): number {
    if (this.dirty) { nm.getNormalMatrix(this.m); this.flip = this.m.determinant() < 0; this.dirty = false; this.nmat.copy(nm); }
    const i = this.nv++;
    if (i * 3 + 3 > this.pos.length) this.growV();
    v.set(x, y, z).applyMatrix4(this.m);
    nv.set(nx, ny, nz).applyMatrix3(this.nmat).normalize();
    this.pos[i * 3] = v.x; this.pos[i * 3 + 1] = v.y; this.pos[i * 3 + 2] = v.z;
    this.nor[i * 4] = nv.x * 32767; this.nor[i * 4 + 1] = nv.y * 32767; this.nor[i * 4 + 2] = nv.z * 32767;
    this.uvs[i * 2] = u; this.uvs[i * 2 + 1] = w;
    const s = this.s;
    this.col[i * 4] = s.c[0]; this.col[i * 4 + 1] = s.c[1]; this.col[i * 4 + 2] = s.c[2]; this.col[i * 4 + 3] = 255;
    this.srf[i * 4] = s.rough * 255; this.srf[i * 4 + 1] = s.metal * 255; this.srf[i * 4 + 2] = s.pat; this.srf[i * 4 + 3] = s.coat * 255;
    return i;
  }
  private nmat = new THREE.Matrix3();
  tri(a: number, b: number, c: number): void {
    if (this.ni + 3 > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); this.idx = n; }
    this.idx[this.ni++] = a;
    if (this.flip) { this.idx[this.ni++] = c; this.idx[this.ni++] = b; } else { this.idx[this.ni++] = b; this.idx[this.ni++] = c; }
  }
  quad(a: number, b: number, c: number, d: number): void { this.tri(a, b, c); this.tri(a, c, d); }
  private growV(): void {
    const up = <T extends Float32Array | Int16Array | Uint8Array>(a: T): T => { const n = new (a.constructor as new (l: number) => T)(a.length * 2); n.set(a); return n; };
    this.pos = up(this.pos); this.nor = up(this.nor); this.uvs = up(this.uvs); this.col = up(this.col); this.srf = up(this.srf);
  }

  /** Box centred at the origin. Bevelled edges reuse the face normals, so three or four pixels of highlight look round. `top` maps the upper face to an atlas area. */
  box(w: number, h: number, l: number, bevel = 0, faces?: Partial<Record<'top' | 'bottom' | 'front' | 'back' | 'left' | 'right', { uv: UvRect; s?: Surf; turn?: 0 | 1 | 2 | 3 }>>): void {
    const X = w / 2, Y = h / 2, Z = l / 2, b = Math.min(bevel, X * 0.98, Y * 0.98, Z * 0.98), keep = this.s;
    // Face frames: normal, right, up (right x up = normal)
    const F: [name: 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right', n: V3, r: V3, u: V3, hw: number, hh: number, hd: number][] = [
      ['top', [0, 1, 0], [1, 0, 0], [0, 0, -1], X, Z, Y], ['bottom', [0, -1, 0], [1, 0, 0], [0, 0, 1], X, Z, Y],
      ['back', [0, 0, 1], [1, 0, 0], [0, 1, 0], X, Y, Z], ['front', [0, 0, -1], [-1, 0, 0], [0, 1, 0], X, Y, Z],
      ['right', [1, 0, 0], [0, 0, -1], [0, 1, 0], Z, Y, X], ['left', [-1, 0, 0], [0, 0, 1], [0, 1, 0], Z, Y, X],
    ];
    const id: Record<string, number> = {};
    for (const [name, n, r, u, hw, hh, hd] of F) {
      const f = faces?.[name];
      this.s = f?.s ?? keep;
      const q: number[] = [];
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as V2[]) {
        const a = sx * (hw - b), c = sy * (hh - b);
        let uu = a, vv = c;
        if (f) {
          let s1 = (sx + 1) / 2, t1 = (sy + 1) / 2;
          for (let k = 0; k < (f.turn ?? 0); k++) [s1, t1] = [t1, 1 - s1];
          uu = f.uv[0] + (f.uv[2] - f.uv[0]) * s1; vv = f.uv[1] + (f.uv[3] - f.uv[1]) * t1;
        }
        const px = n[0] * hd + r[0] * a + u[0] * c, py = n[1] * hd + r[1] * a + u[1] * c, pz = n[2] * hd + r[2] * a + u[2] * c;
        const i = this.vert(px, py, pz, n[0], n[1], n[2], uu, vv);
        q.push(i);
        if (b > 0) id[`${Math.sign(px)}${Math.sign(py)}${Math.sign(pz)}${n[0] ? 'x' : n[1] ? 'y' : 'z'}`] = i;
      }
      this.quad(q[0], q[1], q[2], q[3]);
    }
    this.s = keep;
    if (b <= 0) return;
    // Printed faces keep their artwork to themselves, the bevel shows the bare material.
    if (faces) for (const k of Object.keys(id)) {
      const i = id[k]!, x = this.pos[i * 3], y = this.pos[i * 3 + 1], z = this.pos[i * 3 + 2], j = this.nv++;
      if (j * 3 + 3 > this.pos.length) this.growV();
      this.pos[j * 3] = x; this.pos[j * 3 + 1] = y; this.pos[j * 3 + 2] = z;
      for (let q = 0; q < 3; q++) this.nor[j * 4 + q] = this.nor[i * 4 + q];
      this.uvs[j * 2] = x; this.uvs[j * 2 + 1] = z;
      this.col.set([keep.c[0], keep.c[1], keep.c[2], 255], j * 4); this.srf.set([keep.rough * 255, keep.metal * 255, keep.pat, keep.coat * 255], j * 4);
      id[k] = j;
    }
    const g = (x: number, y: number, z: number, a: string) => id[`${x}${y}${z}${a}`];
    for (const p of [-1, 1]) for (const t of [-1, 1]) {
      this.facing(g(-1, p, t, 'y'), g(1, p, t, 'y'), g(1, p, t, 'z'), g(-1, p, t, 'z'));
      this.facing(g(p, -1, t, 'z'), g(p, 1, t, 'z'), g(p, 1, t, 'x'), g(p, -1, t, 'x'));
      this.facing(g(p, t, -1, 'x'), g(p, t, 1, 'x'), g(p, t, 1, 'y'), g(p, t, -1, 'y'));
      for (const q of [-1, 1]) this.facing(g(q, p, t, 'x'), g(q, p, t, 'y'), g(q, p, t, 'z'));
    }
  }
  /** Adds a polygon wound so that it faces the way its vertex normals point. */
  private facing(a: number, b: number, c: number, d?: number): void {
    const P = this.pos, N = this.nor, e = (i: number, j: number, k: number) => P[i * 3 + k] - P[j * 3 + k];
    const ux = e(b, a, 0), uy = e(b, a, 1), uz = e(b, a, 2), wx = e(c, a, 0), wy = e(c, a, 1), wz = e(c, a, 2);
    const dot = (uy * wz - uz * wy) * (N[a * 4] + N[c * 4]) + (uz * wx - ux * wz) * (N[a * 4 + 1] + N[c * 4 + 1]) + (ux * wy - uy * wx) * (N[a * 4 + 2] + N[c * 4 + 2]);
    const keep = this.flip; this.flip = false;
    if (dot >= 0) { this.tri(a, b, c); if (d !== undefined) this.tri(a, c, d); } else { this.tri(a, c, b); if (d !== undefined) this.tri(a, d, c); }
    this.flip = keep;
  }

  /**
   * Surface of revolution around Y from a profile of [radius, y] listed from bottom to top on the outside. Corners sharper than 75 degrees stay hard; short bevels borrow the normal of
   * their long neighbours. uv = (arc length around, distance along the profile) in mm.
   */
  lathe(profile: V2[], seg = 24, a0 = 0, a1 = Math.PI * 2, uvFn?: (a: number, t: number, r: number) => V2): void {
    const n = profile.length;
    const sn: V2[] = [], sl: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      const dr = profile[i + 1][0] - profile[i][0], dy = profile[i + 1][1] - profile[i][1], l = Math.hypot(dr, dy) || 1e-6;
      sn.push([dy / l, -dr / l]); sl.push(l);
    }
    const nAt = (i: number, side: 0 | 1): V2 => {
      const a = i - 1, b = i, own = side === 0 ? b : a;
      if (a < 0 || b >= n - 1) return sn[Math.min(Math.max(own, 0), n - 2)];
      const dot = sn[a][0] * sn[b][0] + sn[a][1] * sn[b][1];
      if (dot < 0.26) return sn[own];
      if (sl[a] > sl[b] * 2.5) return sn[a];
      if (sl[b] > sl[a] * 2.5) return sn[b];
      const x = sn[a][0] + sn[b][0], y = sn[a][1] + sn[b][1], l = Math.hypot(x, y) || 1;
      return [x / l, y / l];
    };
    const full = Math.abs(a1 - a0 - Math.PI * 2) < 1e-6;
    let along = 0;
    for (let i = 0; i < n - 1; i++) {
      const [r0, y0] = profile[i], [r1, y1] = profile[i + 1];
      const n0 = nAt(i, 0), n1 = nAt(i + 1, 1);
      let pa = -1, pb = -1;
      for (let k = 0; k <= seg; k++) {
        const a = a0 + (a1 - a0) * (k / seg), s = Math.sin(a), c = Math.cos(a), last = full && k === seg;
        const rm = Math.max(r0, r1);
        const u0 = uvFn ? uvFn(a, along, r0) : [a * rm, along] as V2, u1 = uvFn ? uvFn(a, along + sl[i], r1) : [a * rm, along + sl[i]] as V2;
        const ss = last ? Math.sin(a0) : s, cc = last ? Math.cos(a0) : c;
        const va = this.vert(r0 * ss, y0, r0 * cc, n0[0] * ss, n0[1], n0[0] * cc, u0[0], u0[1]);
        const vb = this.vert(r1 * ss, y1, r1 * cc, n1[0] * ss, n1[1], n1[0] * cc, u1[0], u1[1]);
        if (k > 0) { if (r0 > 1e-6) this.tri(pa, va, vb); if (r1 > 1e-6) this.tri(pa, vb, pb); }
        pa = va; pb = vb;
      }
      along += sl[i];
    }
  }
  /** Closed cylinder standing on y = 0 with bevelled rims. */
  cyl(r: number, h: number, seg = 16, bevel = 0, y = 0): void {
    const b = Math.min(bevel, r * 0.9, h * 0.45);
    this.lathe(b > 0 ? [[0, y], [r - b, y], [r, y + b], [r, y + h - b], [r - b, y + h], [0, y + h]] : [[0, y], [r, y], [r, y + h], [0, y + h]], seg);
  }
  /** Hollow ring. */
  ring(ri: number, ro: number, h: number, seg = 24, bevel = 0, y = 0): void {
    const b = Math.min(bevel, (ro - ri) * 0.45, h * 0.45);
    this.lathe(b > 0
      ? [[ri + b, y], [ro - b, y], [ro, y + b], [ro, y + h - b], [ro - b, y + h], [ri + b, y + h], [ri, y + h - b], [ri, y + b], [ri + b, y]]
      : [[ri, y], [ro, y], [ro, y + h], [ri, y + h], [ri, y]], seg);
  }
  /** Regular prism, for nuts and hex heads. */
  hex(r: number, h: number, y = 0, sides = 6, bevel = 0): void {
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2, b = ((k + 1) / sides) * Math.PI * 2, m = (a + b) / 2;
      const nx = Math.sin(m), nz = Math.cos(m), ax = Math.sin(a), az = Math.cos(a), bx = Math.sin(b), bz = Math.cos(b), ri = r - bevel;
      const p = [this.vert(ax * r, y, az * r, nx, 0, nz), this.vert(bx * r, y, bz * r, nx, 0, nz), this.vert(bx * r, y + h - bevel, bz * r, nx, 0, nz), this.vert(ax * r, y + h - bevel, az * r, nx, 0, nz)];
      this.quad(p[0], p[1], p[2], p[3]);
      const t = [this.vert(ax * r, y + h - bevel, az * r, nx * 0.5, 0.86, nz * 0.5), this.vert(bx * r, y + h - bevel, bz * r, nx * 0.5, 0.86, nz * 0.5), this.vert(bx * ri, y + h, bz * ri, 0, 1, 0), this.vert(ax * ri, y + h, az * ri, 0, 1, 0), this.vert(0, y + h, 0, 0, 1, 0)];
      this.quad(t[0], t[1], t[2], t[3]); this.tri(t[3], t[2], t[4]);
      const d = [this.vert(ax * r, y, az * r, 0, -1, 0), this.vert(bx * r, y, bz * r, 0, -1, 0), this.vert(0, y, 0, 0, -1, 0)];
      this.tri(d[1], d[0], d[2]);
    }
  }
  /** Round tube through points, optionally with a varying radius. */
  tube(path: V3[], r: number | ((t: number) => number), seg = 8, steps = 24, cap = false): void {
    const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
    const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3(), prev = new THREE.Vector3();
    const len = curve.getLength();
    let row: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, rad = typeof r === 'number' ? r : r(t);
      curve.getPointAt(t, P); curve.getTangentAt(t, T);
      if (i === 0) { N.set(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0); N.addScaledVector(T, -N.dot(T)).normalize(); }
      else { N.copy(prev).addScaledVector(T, -prev.dot(T)).normalize(); }
      prev.copy(N); B.crossVectors(T, N);
      const cur: number[] = [];
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        const nx = N.x * c + B.x * s, ny = N.y * c + B.y * s, nz = N.z * c + B.z * s;
        cur.push(this.vert(P.x + nx * rad, P.y + ny * rad, P.z + nz * rad, nx, ny, nz, a * rad, t * len));
      }
      if (i > 0) for (let k = 0; k < seg; k++) this.quad(row[k], row[k + 1], cur[k + 1], cur[k]);
      if (cap && (i === 0 || i === steps)) {
        const sgn = i === 0 ? -1 : 1, c0 = this.vert(P.x, P.y, P.z, T.x * sgn, T.y * sgn, T.z * sgn);
        const rim = cur.map((_, k) => { const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return this.vert(P.x + (N.x * c + B.x * s) * rad, P.y + (N.y * c + B.y * s) * rad, P.z + (N.z * c + B.z * s) * rad, T.x * sgn, T.y * sgn, T.z * sgn); });
        for (let k = 0; k < seg; k++) if (sgn < 0) this.tri(c0, rim[k + 1], rim[k]); else this.tri(c0, rim[k], rim[k + 1]);
      }
      row = cur;
    }
  }
  /**
   * Flat part cut from sheet, lying in XZ between y0 and y1 with a chamfer. `edge` is the surface of the cut, `turn` rotates the weave in radians. `bend` moves vertices, e.g. for domes.
   */
  plate(sh: PlateShape, y0: number, y1: number, chamfer: number, edge?: Surf, turn = 0, crisp = true, bend?: (x: number, z: number) => number): void {
    const face = this.s, ed = edge ?? face, c = Math.min(chamfer, (y1 - y0) * 0.45), ct = Math.cos(turn), st = Math.sin(turn);
    const uv = (x: number, z: number): V2 => [x * ct - z * st, x * st + z * ct];
    const by = bend ?? (() => 0);
    for (const top of [true, false]) {
      this.s = face;
      const base: number[] = [];
      for (const lp of sh.loops) for (let i = 0; i < lp.n; i++) {
        const x = lp.pts[i * 2] - lp.nrm[i * 2] * c, z = lp.pts[i * 2 + 1] - lp.nrm[i * 2 + 1] * c, t = uv(x, z);
        base.push(this.vert(x, (top ? y1 : y0) + by(x, z), z, 0, top ? 1 : -1, 0, t[0], t[1]));
      }
      for (let i = 0; i < sh.tris.length; i += 3) {
        const [a, b, d] = [base[sh.tris[i]], base[sh.tris[i + 1]], base[sh.tris[i + 2]]];
        if (top) this.tri(a, b, d); else this.tri(a, d, b);
      }
    }
    this.s = ed;
    for (const lp of sh.loops) {
      let per = 0;
      const rows: number[][] = [];
      for (let k = 0; k <= lp.n; k++) {
        const i = k % lp.n, x = lp.pts[i * 2], z = lp.pts[i * 2 + 1], nx = lp.nrm[i * 2], nz = lp.nrm[i * 2 + 1], b = by(x, z);
        if (k > 0) { const j = (k - 1) % lp.n; per += Math.hypot(x - lp.pts[j * 2], z - lp.pts[j * 2 + 1]); }
        const ix = x - nx * c, iz = z - nz * c, r: number[] = [];
        r.push(this.vert(x, y0 + c + b, z, nx, 0, nz, per, y0 + c), this.vert(x, y1 - c + b, z, nx, 0, nz, per, y1 - c));
        if (c > 0) {
          const q = crisp ? 0.7 : 0;
          r.push(this.vert(x, y1 - c + b, z, nx, q, nz, per, y1 - c), this.vert(ix, y1 + b, iz, crisp ? nx : 0, crisp ? q : 1, crisp ? nz : 0, per, y1));
          r.push(this.vert(ix, y0 + b, iz, crisp ? nx : 0, crisp ? -q : -1, crisp ? nz : 0, per, y0), this.vert(x, y0 + c + b, z, nx, -q, nz, per, y0 + c));
        }
        rows.push(r);
      }
      for (let k = 0; k < lp.n; k++) {
        const a = rows[k], b = rows[k + 1];
        for (let j = 0; j + 1 < a.length; j += 2) this.quad(a[j], a[j + 1], b[j + 1], b[j]);
      }
    }
    this.s = face;
  }
  /** Rectangle facing +Y, for labels just above a surface. */
  label(w: number, l: number, y: number, uv: UvRect): void {
    const a = this.vert(-w / 2, y, l / 2, 0, 1, 0, uv[0], uv[1]), b = this.vert(w / 2, y, l / 2, 0, 1, 0, uv[2], uv[1]), c = this.vert(w / 2, y, -l / 2, 0, 1, 0, uv[2], uv[3]), d = this.vert(-w / 2, y, -l / 2, 0, 1, 0, uv[0], uv[3]);
    this.quad(a, b, c, d);
  }
  sphere(r: number, seg = 12, a0 = -Math.PI / 2, a1 = Math.PI / 2): void {
    const n = Math.max(3, Math.round(seg / 2 * (a1 - a0) / Math.PI)), p: V2[] = [];
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * (i / n); p.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r]); }
    this.lathe(p, seg);
  }

  /** Same uv for every vertex added since `from`. */
  setUv(from: number, u: number, w: number): void { for (let i = from; i < this.nv; i++) { this.uvs[i * 2] = u; this.uvs[i * 2 + 1] = w; } }
  get empty(): boolean { return this.ni === 0; }
  get tris(): number { return this.ni / 3; }
  /** Raw views for the occlusion pass. */
  get raw(): { pos: Float32Array; nor: Int16Array; col: Uint8Array; idx: Uint32Array; nv: number; ni: number } { return { pos: this.pos, nor: this.nor, col: this.col, idx: this.idx, nv: this.nv, ni: this.ni }; }

  /** Copies another mesh in, moved by `m` (rotation, translation and uniform scale only). */
  append(o: Geo, m?: THREE.Matrix4): void {
    const base = this.nv;
    while ((this.nv + o.nv) * 3 > this.pos.length) this.growV();
    this.pos.set(o.pos.subarray(0, o.nv * 3), base * 3); this.nor.set(o.nor.subarray(0, o.nv * 4), base * 4); this.uvs.set(o.uvs.subarray(0, o.nv * 2), base * 2);
    this.col.set(o.col.subarray(0, o.nv * 4), base * 4); this.srf.set(o.srf.subarray(0, o.nv * 4), base * 4);
    this.nv += o.nv;
    while (this.ni + o.ni > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); this.idx = n; }
    for (let i = 0; i < o.ni; i++) this.idx[this.ni + i] = o.idx[i] + base;
    this.ni += o.ni;
    if (!m) return;
    const r = new THREE.Matrix3().getNormalMatrix(m), mirrored = m.determinant() < 0;
    for (let i = base; i < this.nv; i++) {
      v.fromArray(this.pos, i * 3).applyMatrix4(m).toArray(this.pos, i * 3);
      nv.set(this.nor[i * 4], this.nor[i * 4 + 1], this.nor[i * 4 + 2]).applyMatrix3(r).normalize();
      this.nor[i * 4] = nv.x * 32767; this.nor[i * 4 + 1] = nv.y * 32767; this.nor[i * 4 + 2] = nv.z * 32767;
    }
    if (mirrored) for (let i = this.ni - o.ni; i < this.ni; i += 3) { const t = this.idx[i + 1]; this.idx[i + 1] = this.idx[i + 2]; this.idx[i + 2] = t; }
  }

  /** Metres, optionally relative to an origin given in mm. */
  toBufferGeometry(origin: V3 = [0, 0, 0]): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), p = new Float32Array(this.nv * 3);
    for (let i = 0; i < this.nv; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = (this.pos[i * 3 + k] - origin[k]) * 0.001;
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, this.nv * 4), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uvs.slice(0, this.nv * 2), 2));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col.slice(0, this.nv * 4), 4, true));
    g.setAttribute('aSrf', new THREE.BufferAttribute(this.srf.slice(0, this.nv * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(this.nv < 65536 ? new Uint16Array(this.idx.subarray(0, this.ni)) : this.idx.slice(0, this.ni), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
