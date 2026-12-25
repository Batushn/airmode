// Geometry kit of the race equipment: pipes, bevelled boxes, cloth, lathes. Everything is written once per level of detail and fused per material.
import * as THREE from 'three';
import type { ColliderDef, PrefabContext, PrefabLight, PrefabOpening, PrefabPart, PrefabResult, Vec3 } from '../../../core/types';
import type { SurfaceMaterial } from '../../../sim/gen';

export type P2 = readonly [number, number];
export type Mat = THREE.Material;
const RAD = Math.PI / 180;

/** Smooth curve through a few points, for cables and straps. */
export function curve(pts: readonly Vec3[], steps: number): Vec3[] {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  return c.getPoints(steps).map((p): Vec3 => [p.x, p.y, p.z]);
}

/** Growing vertex buffer. aWear = (dirt, edge wear, 0.5) and aWind = (sway, flutter, phase, 0.5) are read by the world material patch. */
class Buffer3 {
  p: number[] = []; n: number[] = []; u: number[] = []; w: number[] = []; s: number[] = []; i: number[] = [];
  cloth = false;
  get count(): number { return this.p.length / 3; }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2));
    g.setAttribute('aWear', new THREE.BufferAttribute(new Uint8Array(this.w.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255))), 3, true));
    if (this.cloth) g.setAttribute('aWind', new THREE.BufferAttribute(new Uint8Array(this.s.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255))), 4, true));
    g.setIndex(this.i);
    return g;
  }
}

interface Bucket { material: Mat; buffer: Buffer3; cast: boolean; receive: boolean; node: number }
export interface TubeOpts { radial?: number; caps?: boolean; closed?: boolean; /** metres of pipe per texture repeat */ uv?: number; r1?: number; dirt?: (t: number) => number }
export interface ClothOpts { uvAt?: (u: number, v: number) => P2; uv?: [number, number, number, number]; wind?: (u: number, v: number) => [sway: number, flutter: number]; flip?: boolean; phase?: number; dirt?: (u: number, v: number) => number }

const turn = new THREE.Quaternion();
const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();

export class Kit {
  /** 0 full detail, 1 mid distance, 2 far. */
  detail = 0;
  readonly colliders: ColliderDef[] = [];
  readonly openings: PrefabOpening[] = [];
  readonly lights: PrefabLight[] = [];
  readonly nodes: NonNullable<PrefabResult['nodes']> = [];
  private readonly parts: PrefabPart[] = [];
  private readonly stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private readonly normals: THREE.Matrix3[] = [new THREE.Matrix3()];
  private buckets = new Map<string, Bucket>();
  private cast = true;
  private nodeIndex = -1;
  readonly bounds = new THREE.Box3();

  constructor(readonly ctx: PrefabContext) {}

  // ── structure

  /** Runs `draw` once per level of detail. `near` and `mid` are the switch distances in metres, `far` hides the object. */
  lods(draw: () => void, near = 20, mid = 65, far = Infinity): void {
    const edges = [0, near, mid, far];
    for (let d = 0; d < 3; d++) {
      this.detail = d;
      draw();
      this.flush([edges[d]!, edges[d + 1]!]);
    }
    this.detail = 0;
  }
  private flush(range?: [number, number]): void {
    for (const b of this.buckets.values()) {
      if (!b.buffer.i.length) continue;
      const geometry = b.buffer.build();
      geometry.computeBoundingBox();
      if (!range || range[0] === 0) this.bounds.union(geometry.boundingBox!);
      this.parts.push({
        geometry, material: b.material, castShadow: b.cast, receiveShadow: b.receive,
        ...(range && (range[0] > 0 || Number.isFinite(range[1])) ? { range } : {}), ...(b.node >= 0 ? { node: b.node } : {}),
      });
    }
    this.buckets = new Map();
  }
  /** Draws with a local transform: position and Euler degrees (YXZ). */
  at(pos: Vec3, rot: Vec3 | number | null, draw: () => void, scale: number | Vec3 = 1): void {
    const r: Vec3 = typeof rot === 'number' ? [0, rot, 0] : rot ?? [0, 0, 0];
    const s = typeof scale === 'number' ? [scale, scale, scale] : scale;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * RAD, r[1] * RAD, r[2] * RAD, 'YXZ')), new THREE.Vector3(s[0], s[1], s[2]));
    m.premultiply(this.m);
    this.stack.push(m);
    this.normals.push(new THREE.Matrix3().getNormalMatrix(m));
    draw();
    this.stack.pop();
    this.normals.pop();
  }
  noShadow(draw: () => void): void { const c = this.cast; this.cast = false; draw(); this.cast = c; }
  /** Geometry drawn inside moves with a node; its coordinates are relative to the node. */
  node(animate: (t: number, out: THREE.Matrix4) => void): number { return this.nodes.push({ animate }) - 1; }
  inNode(i: number, draw: () => void): void {
    const old = this.nodeIndex;
    this.nodeIndex = i;
    this.stack.push(new THREE.Matrix4());
    this.normals.push(new THREE.Matrix3());
    draw();
    this.stack.pop();
    this.normals.pop();
    this.nodeIndex = old;
  }
  add(part: PrefabPart): void { this.parts.push(part); part.geometry.computeBoundingBox(); const b = part.geometry.boundingBox!.clone(); if (part.matrix) b.applyMatrix4(part.matrix); if (!part.range || part.range[0] === 0) this.bounds.union(b); }
  /** Places a glTF model with its own LODs. */
  model(id: string, pos: Vec3 = [0, 0, 0], rot: Vec3 | number | null = null, scale: number | Vec3 = 1): THREE.Box3 {
    const m = this.ctx.model(id);
    this.at(pos, rot, () => {
      m.lods.forEach((l, i) => {
        const far = m.lods[i + 1]?.distance ?? Infinity;
        for (const p of l.parts) this.add({ geometry: p.geometry, material: p.material, matrix: this.m.clone().multiply(p.matrix), ...(i > 0 || Number.isFinite(far) ? { range: [i === 0 ? 0 : l.distance, far] as [number, number] } : {}) });
      });
    }, scale);
    return m.bounds;
  }
  finish(): PrefabResult {
    this.flush();
    if (this.bounds.isEmpty()) this.bounds.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
    return {
      parts: this.parts, colliders: this.colliders, bounds: this.bounds,
      ...(this.openings.length ? { openings: this.openings } : {}), ...(this.lights.length ? { lights: this.lights } : {}), ...(this.nodes.length ? { nodes: this.nodes } : {}),
    };
  }

  private get m(): THREE.Matrix4 { return this.stack[this.stack.length - 1]!; }
  private bucket(material: Mat, cloth = false): Buffer3 {
    const key = `${material.uuid}|${this.cast}|${this.nodeIndex}`;
    let b = this.buckets.get(key);
    if (!b) this.buckets.set(key, (b = { material, buffer: new Buffer3(), cast: this.cast, receive: true, node: this.nodeIndex }));
    // Without the attribute the shader bends everything that stands high, also sandbags and chairs
    if (cloth || material.userData.sways === true) b.buffer.cloth = true;
    return b.buffer;
  }
  private vertex(b: Buffer3, x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, dirt = 0, edge = 0, sway = 0, flutter = 0, phase = 0): number {
    v0.set(x, y, z).applyMatrix4(this.m);
    v1.set(nx, ny, nz).applyMatrix3(this.normals[this.normals.length - 1]!).normalize();
    b.p.push(v0.x, v0.y, v0.z);
    b.n.push(v1.x, v1.y, v1.z);
    b.u.push(u, v);
    b.w.push(dirt, edge, 0.5);
    b.s.push(sway, flutter, phase, 0.5);
    return b.count - 1;
  }
  /** Segment count for the current level of detail. */
  seg(n: number, min = 3): number { return Math.max(min, Math.round(n / [1, 1.8, 3.6][this.detail]!)); }

  // ── shapes

  /** Pipe along a polyline, mitred at the corners. */
  tube(mat: Mat, path: readonly Vec3[], r: number, o: TubeOpts = {}): void {
    const b = this.bucket(mat);
    const n = path.length;
    if (n < 2) return;
    const radial = this.seg(o.radial ?? 12);
    const closed = o.closed ?? false;
    const pts = path.map((p) => new THREE.Vector3(...p));
    const dir = (i: number) => pts[(i + 1) % n]!.clone().sub(pts[i]!).normalize();
    const frames: { t: THREE.Vector3; x: THREE.Vector3; y: THREE.Vector3; k: number; bis: THREE.Vector3 | null }[] = [];
    let x = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = i > 0 ? dir(i - 1) : closed ? dir(n - 1) : null;
      const c = i < n - 1 || closed ? dir(i) : null;
      const t = a && c ? a.clone().add(c).normalize() : (a ?? c)!;
      if (i === 0) { x.set(0, 1, 0); if (Math.abs(t.y) > 0.9) x.set(1, 0, 0); } else x = x.clone().applyQuaternion(turn.setFromUnitVectors(frames[i - 1]!.t, t));
      x = x.clone().addScaledVector(t, -x.dot(t)).normalize();
      const cos = a && c ? Math.max(0.35, a.dot(t)) : 1;
      const bis = a && c && cos < 0.9999 ? c.clone().sub(a).normalize() : null;
      frames.push({ t, x: x.clone(), y: new THREE.Vector3().crossVectors(t, x), k: 1 / cos, bis });
    }
    const uvLen = o.uv ?? 1;
    let len = 0, total = 0;
    for (let i = 0; i + 1 < n; i++) total += pts[i]!.distanceTo(pts[i + 1]!);
    const rows = closed ? n + 1 : n;
    const base: number[] = [];
    for (let j = 0; j < rows; j++) {
      const i = j % n;
      const f = frames[i]!;
      if (j > 0) len += pts[(j - 1) % n]!.distanceTo(pts[i]!);
      const rad = o.r1 !== undefined && total > 0 ? r + (o.r1 - r) * (len / total) : r;
      base.push(b.count);
      for (let k = 0; k <= radial; k++) {
        const a = (k / radial) * Math.PI * 2;
        const nx = f.x.x * Math.cos(a) + f.y.x * Math.sin(a), ny = f.x.y * Math.cos(a) + f.y.y * Math.sin(a), nz = f.x.z * Math.cos(a) + f.y.z * Math.sin(a);
        // stretch along the bisector so that the pipe keeps its width around the corner
        const s = f.bis ? (nx * f.bis.x + ny * f.bis.y + nz * f.bis.z) * (f.k - 1) : 0;
        const p = pts[i]!;
        this.vertex(b, p.x + (nx + (f.bis?.x ?? 0) * s) * rad, p.y + (ny + (f.bis?.y ?? 0) * s) * rad, p.z + (nz + (f.bis?.z ?? 0) * s) * rad, nx, ny, nz, len / uvLen, k / radial, o.dirt?.(total ? len / total : 0) ?? 0);
      }
    }
    for (let j = 0; j + 1 < rows; j++) for (let k = 0; k < radial; k++) {
      const a = base[j]! + k, c = base[j + 1]! + k;
      b.i.push(a, a + 1, c, a + 1, c + 1, c);
    }
    if (!closed && (o.caps ?? true) && this.detail < 2) for (const end of [0, n - 1]) {
      const f = frames[end]!;
      const s = end === 0 ? -1 : 1;
      const rad = end === 0 ? r : o.r1 ?? r;
      const p = pts[end]!;
      const c = this.vertex(b, p.x, p.y, p.z, f.t.x * s, f.t.y * s, f.t.z * s, 0.5, 0.5);
      for (let k = 0; k <= radial; k++) {
        const a = (k / radial) * Math.PI * 2;
        this.vertex(b, p.x + (f.x.x * Math.cos(a) + f.y.x * Math.sin(a)) * rad, p.y + (f.x.y * Math.cos(a) + f.y.y * Math.sin(a)) * rad, p.z + (f.x.z * Math.cos(a) + f.y.z * Math.sin(a)) * rad, f.t.x * s, f.t.y * s, f.t.z * s, 0.5, 0.5);
      }
      for (let k = 0; k < radial; k++) if (s > 0) b.i.push(c, c + 1 + k, c + 2 + k); else b.i.push(c, c + 2 + k, c + 1 + k);
    }
  }
  /** Straight pipe between two points. */
  rod(mat: Mat, a: Vec3, b: Vec3, r: number, radial = 10, o: TubeOpts = {}): void { this.tube(mat, [a, b], r, { radial, ...o }); }

  /** Box with chamfered edges, centred. Without a bevel it is a plain box. UVs are in metres. */
  box(mat: Mat, size: Vec3, pos: Vec3 = [0, 0, 0], bevel = 0.006, rot: Vec3 | null = null, dirt = 0): void {
    this.at(pos, rot, () => {
      const b = this.bucket(mat);
      const h = [size[0] / 2, size[1] / 2, size[2] / 2] as const;
      const e = this.detail > 1 ? 0 : Math.min(bevel, h[0] * 0.45, h[1] * 0.45, h[2] * 0.45);
      const quad = (c: Vec3[], n: Vec3, wear: number) => {
        const ax = Math.abs(n[0]) >= Math.abs(n[1]) && Math.abs(n[0]) >= Math.abs(n[2]) ? 0 : Math.abs(n[1]) >= Math.abs(n[2]) ? 1 : 2;
        const ids = c.map((q) => {
          const u = ax === 0 ? -q[2] * Math.sign(n[0]) : ax === 1 ? q[0] : q[0] * Math.sign(n[2]);
          const v = ax === 1 ? -q[2] : q[1];
          return this.vertex(b, q[0], q[1], q[2], n[0], n[1], n[2], u, v, dirt * (ax === 1 ? 0.4 : Math.max(0, 1 - (q[1] + h[1]) * 2)), wear);
        });
        for (let k = 1; k + 1 < ids.length; k++) b.i.push(ids[0]!, ids[k]!, ids[k + 1]!);
      };
      for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
        const u = (ax + 1) % 3, v = (ax + 2) % 3;
        const n: Vec3 = [0, 0, 0]; n[ax] = s;
        const c = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, d]) => { const q: Vec3 = [0, 0, 0]; q[ax] = s * h[ax]!; q[u] = a * (h[u]! - e); q[v] = d * (h[v]! - e); return q; });
        quad(s > 0 ? c : c.reverse(), n, 0.1);
      }
      if (e <= 0) return;
      for (let ax = 0; ax < 3; ax++) for (const su of [-1, 1]) for (const sv of [-1, 1]) {
        const u = (ax + 1) % 3, v = (ax + 2) % 3;
        const n: Vec3 = [0, 0, 0]; n[u] = su * Math.SQRT1_2; n[v] = sv * Math.SQRT1_2;
        const at = (a: number, eu: number, ev: number): Vec3 => { const q: Vec3 = [0, 0, 0]; q[ax] = a * (h[ax]! - e); q[u] = su * (h[u]! - eu); q[v] = sv * (h[v]! - ev); return q; };
        const c = [at(-1, 0, e), at(1, 0, e), at(1, e, 0), at(-1, e, 0)];
        quad(su * sv > 0 ? c.reverse() : c, n, 1);
      }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
        const k = 1 / Math.sqrt(3);
        const c: Vec3[] = [[sx * h[0], sy * (h[1] - e), sz * (h[2] - e)], [sx * (h[0] - e), sy * h[1], sz * (h[2] - e)], [sx * (h[0] - e), sy * (h[1] - e), sz * h[2]]];
        quad(sx * sy * sz > 0 ? c : c.reverse(), [sx * k, sy * k, sz * k], 1);
      }
    });
  }

  /** Solid of revolution around Y. Profile from bottom to top as [radius, y]; edges sharper than 35 degrees stay hard. */
  lathe(mat: Mat, profile: readonly P2[], radial = 20, o: { uv?: number; dirt?: (y: number) => number; bump?: (a: number, y: number) => number } = {}): void {
    const b = this.bucket(mat);
    const n = this.seg(radial, 5);
    const segs: { a: P2; b: P2; nx: number; ny: number }[] = [];
    for (let i = 0; i + 1 < profile.length; i++) {
      const p = profile[i]!, q = profile[i + 1]!;
      const dr = q[0] - p[0], dy = q[1] - p[1];
      const l = Math.hypot(dr, dy);
      if (l > 1e-6) segs.push({ a: p, b: q, nx: dy / l, ny: -dr / l });
    }
    let len = 0;
    segs.forEach((s, i) => {
      const smooth = (o2: typeof s | undefined): P2 => {
        if (!o2 || s.nx * o2.nx + s.ny * o2.ny < 0.82) return [s.nx, s.ny];
        const x = s.nx + o2.nx, y = s.ny + o2.ny, l = Math.hypot(x, y);
        return [x / l, y / l];
      };
      const n0 = smooth(segs[i - 1]), n1 = smooth(segs[i + 1]);
      const l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
      const base = b.count;
      for (const [p, nn, vv] of [[s.a, n0, len], [s.b, n1, len + l]] as const) for (let k = 0; k <= n; k++) {
        const a = (k / n) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a);
        const r = p[0] * (1 + (o.bump?.(a, p[1]) ?? 0));
        this.vertex(b, c * r, p[1], -d * r, c * nn[0], nn[1], -d * nn[0], k / n, vv / (o.uv ?? 1), o.dirt?.(p[1]) ?? 0);
      }
      for (let k = 0; k < n; k++) b.i.push(base + k, base + k + 1, base + n + 1 + k, base + k + 1, base + n + 2 + k, base + n + 1 + k);
      len += l;
    });
  }

  /** Small turned part at a position. */
  lathe2(mat: Mat, pos: Vec3, profile: readonly P2[], radial = 12): void { this.at(pos, null, () => this.lathe(mat, profile, radial)); }

  /** Horizontal disc with planar UVs and a height function. */
  disc(mat: Mat, r: number, y: number, radial: number, lift: (x: number, z: number) => number): void {
    const b = this.bucket(mat);
    const n = this.seg(radial, 10), rings = [6, 2, 1][this.detail]!;
    const base = b.count;
    this.vertex(b, 0, y + lift(0, 0), 0, 0, 1, 0, 0.5, 0.5);
    for (let j = 1; j <= rings; j++) for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, q = (r * j) / rings, x = Math.cos(a) * q, z = -Math.sin(a) * q;
      const e = 0.01, k = j === rings ? 0 : 1;
      this.vertex(b, x, y + lift(x, z) * k, z, (-(lift(x + e, z) - lift(x - e, z)) / (2 * e)) * k, 1, (-(lift(x, z + e) - lift(x, z - e)) / (2 * e)) * k, 0.5 + (x / r) * 0.5, 0.5 - (z / r) * 0.5);
    }
    for (let i = 0; i < n; i++) b.i.push(base, base + 1 + i, base + 1 + ((i + 1) % n));
    for (let j = 1; j < rings; j++) for (let i = 0; i < n; i++) {
      const a = base + 1 + (j - 1) * n + i, c = base + 1 + (j - 1) * n + ((i + 1) % n);
      b.i.push(a, a + n, c, c, a + n, c + n);
    }
  }
  /** Quad lying on its back, facing +Y. */
  quadUp(mat: Mat, w: number, d: number, pos: Vec3): void { this.quad(mat, w, d, pos, [-90, 0, 0]); }

  /** Ring in the XY plane. */
  torus(mat: Mat, r: number, tube: number, radial = 40, section = 10, arc = Math.PI * 2, start = 0): void {
    const n = this.seg(radial, 10);
    const full = arc > Math.PI * 1.999;
    const pts: Vec3[] = [];
    for (let i = 0; i < n + (full ? 0 : 1); i++) { const a = start + (i / n) * arc; pts.push([Math.cos(a) * r, Math.sin(a) * r, 0]); }
    this.tube(mat, pts, tube, { closed: full, radial: section });
  }

  /** Surface grid. `f` maps u, v in 0..1 to a point; the front side is where du x dv points. */
  cloth(mat: Mat, nu: number, nv: number, f: (u: number, v: number) => Vec3, o: ClothOpts = {}): void {
    const b = this.bucket(mat, o.wind !== undefined);
    const U = this.seg(nu, 1), V = this.seg(nv, 1);
    const [s0, t0, s1, t1] = o.uv ?? [0, 0, 1, 1];
    const base = b.count;
    const e = 1e-3;
    const sg = o.flip ? -1 : 1;
    for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
      const u = i / U, v = j / V;
      const p = f(u, v);
      const pu = f(Math.min(1, u + e), v), mu = f(Math.max(0, u - e), v), pv = f(u, Math.min(1, v + e)), mv = f(u, Math.max(0, v - e));
      v1.set(pu[0] - mu[0], pu[1] - mu[1], pu[2] - mu[2]);
      v2.set(pv[0] - mv[0], pv[1] - mv[1], pv[2] - mv[2]);
      v1.cross(v2).normalize().multiplyScalar(sg);
      const w = o.wind?.(u, v) ?? [0, 0];
      const nx = v1.x, ny = v1.y, nz = v1.z, q = o.uvAt?.(u, v);
      this.vertex(b, p[0], p[1], p[2], nx, ny, nz, q ? q[0] : s0 + (s1 - s0) * u, q ? q[1] : t0 + (t1 - t0) * v, o.dirt?.(u, v) ?? 0, 0, w[0], w[1], Math.abs((o.phase ?? 0) + u * 0.31 + v * 0.17) % 1);
    }
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
      const a = base + j * (U + 1) + i, c = a + 1, d = a + U + 1, g = d + 1;
      if (o.flip) b.i.push(a, d, c, c, d, g); else b.i.push(a, c, d, c, g, d);
    }
  }
  /** Grid with free positions along both axes: `f` places the points, `flip` turns the front side. */
  grid(mat: Mat, xs: readonly number[], ys: readonly number[], f: (x: number, y: number) => Vec3, uv: (x: number, y: number) => P2, flip = false, wind?: (x: number, y: number) => [number, number], phase = 0): void {
    const b = this.bucket(mat, wind !== undefined);
    const base = b.count, nx = xs.length, ny = ys.length;
    const e = 5e-4, X = xs[nx - 1]!, Y = ys[ny - 1]!;
    const sg = flip ? -1 : 1;
    for (const y of ys) for (const x of xs) {
      const p = f(x, y);
      const pu = f(Math.min(X, x + e), y), mu = f(Math.max(xs[0]!, x - e), y), pv = f(x, Math.min(Y, y + e)), mv = f(x, Math.max(ys[0]!, y - e));
      v1.set(pu[0] - mu[0], pu[1] - mu[1], pu[2] - mu[2]).cross(v2.set(pv[0] - mv[0], pv[1] - mv[1], pv[2] - mv[2])).normalize().multiplyScalar(sg);
      const t = uv(x, y), w = wind?.(x, y) ?? [0, 0];
      this.vertex(b, p[0], p[1], p[2], v1.x, v1.y, v1.z, t[0], t[1], 0, 0, w[0], w[1], Math.abs(phase + x * 0.23 + y * 0.41) % 1);
    }
    for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
      const a = base + j * nx + i, c = a + 1, d = a + nx, g = d + 1;
      if (flip) b.i.push(a, d, c, c, d, g); else b.i.push(a, c, d, c, g, d);
    }
  }
  /** Flat quad: centre, half sizes, facing +Z of the current transform. */
  quad(mat: Mat, w: number, h: number, pos: Vec3 = [0, 0, 0], rot: Vec3 | null = null, uv: [number, number, number, number] = [0, 0, 1, 1]): void {
    this.at(pos, rot, () => {
      const b = this.bucket(mat);
      const c = b.count;
      this.vertex(b, -w / 2, -h / 2, 0, 0, 0, 1, uv[0], uv[1]);
      this.vertex(b, w / 2, -h / 2, 0, 0, 0, 1, uv[2], uv[1]);
      this.vertex(b, w / 2, h / 2, 0, 0, 0, 1, uv[2], uv[3]);
      this.vertex(b, -w / 2, h / 2, 0, 0, 0, 1, uv[0], uv[3]);
      b.i.push(c, c + 1, c + 2, c, c + 2, c + 3);
    });
  }
  /** Closed polygon (counter-clockwise, XY) extruded along Z with chamfered front and back edges. */
  extrude(mat: Mat, outline: readonly P2[], depth: number, bevel = 0): void {
    const shape = outline.map((p) => new THREE.Vector2(p[0], p[1]));
    if (THREE.ShapeUtils.area(shape) < 0) shape.reverse();
    const n = shape.length;
    const tris = THREE.ShapeUtils.triangulateShape(shape, []);
    const b = this.bucket(mat);
    const e = this.detail > 0 ? 0 : bevel;
    const inset = shape.map((p, i) => {
      const a = shape[(i + n - 1) % n]!, c = shape[(i + 1) % n]!;
      const d0 = p.clone().sub(a).normalize(), d1 = c.clone().sub(p).normalize();
      const m = new THREE.Vector2(-(d0.y + d1.y), d0.x + d1.x);
      const l = m.lengthSq() < 1e-6 ? 1 : m.length();
      m.divideScalar(l);
      return p.clone().addScaledVector(m, e / Math.max(0.35, Math.sqrt((1 + d0.dot(d1)) / 2)));
    });
    const z = depth / 2;
    for (const s of [1, -1]) {
      const base = b.count;
      for (const p of inset) this.vertex(b, p.x, p.y, z * s, 0, 0, s, p.x * s, p.y, 0, 0.1);
      for (const t of tris) if (s > 0) b.i.push(base + t[0]!, base + t[1]!, base + t[2]!); else b.i.push(base + t[0]!, base + t[2]!, base + t[1]!);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const p = shape[i]!, q = shape[j]!;
      const nx = q.y - p.y, ny = p.x - q.x, l = Math.hypot(nx, ny) || 1;
      const wall = (a: THREE.Vector2, c: THREE.Vector2, za: number, a2: THREE.Vector2, c2: THREE.Vector2, zb: number, nz: number, wear: number) => {
        const k = Math.hypot(1, nz);
        const base = b.count;
        for (const [r, zz] of [[a, za], [c, za], [c2, zb], [a2, zb]] as const) this.vertex(b, r.x, r.y, zz, nx / l / k, ny / l / k, nz / k, r === a || r === a2 ? 0 : l, zz, 0, wear);
        b.i.push(base, base + 2, base + 1, base, base + 3, base + 2);
      };
      // from front to back: outward normal needs this order
      if (e > 0) { wall(inset[i]!, inset[j]!, z, p, q, z - e, 1, 1); wall(p, q, -z + e, inset[i]!, inset[j]!, -z, -1, 1); }
      wall(p, q, z - e, p, q, -z + e, 0, 0.2);
    }
  }

  // ── collision, openings, light

  solidBox(material: SurfaceMaterial, size: Vec3, pos: Vec3, rot?: Vec3): void {
    this.colliders.push({ shape: 'box', material, half: [size[0] / 2, size[1] / 2, size[2] / 2], ...this.pose(pos, rot), ...(this.nodeIndex >= 0 ? { node: this.nodeIndex } : {}) });
  }
  solidRod(material: SurfaceMaterial, a: Vec3, b: Vec3, r: number): void {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const h = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    this.colliders.push({ shape: 'cylinder', material, r, h, ...this.pose([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [e.x / RAD, e.y / RAD, e.z / RAD]), ...(this.nodeIndex >= 0 ? { node: this.nodeIndex } : {}) });
  }
  solidPath(material: SurfaceMaterial, path: readonly Vec3[], r: number, closed = false): void {
    for (let i = 0; i + 1 < path.length + (closed ? 1 : 0); i++) this.solidRod(material, path[i]!, path[(i + 1) % path.length]!, r);
  }
  /** Flat bars along a path in the XY plane: `h` across the path, `d` along Z. */
  solidBar(material: SurfaceMaterial, path: readonly Vec3[], h: number, d: number, closed = false): void {
    for (let i = 0; i + 1 < path.length + (closed ? 1 : 0); i++) {
      const a = path[i]!, b = path[(i + 1) % path.length]!, dx = b[0] - a[0], dy = b[1] - a[1];
      this.solidBox(material, [Math.hypot(dx, dy) + h * 0.5, h, d], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [0, 0, Math.atan2(dy, dx) / RAD]);
    }
  }
  /** Pose of a collider under the current transform (rigid transforms only). */
  private pose(pos: Vec3, rot?: Vec3): { pos: Vec3; rot?: Vec3 } {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((rot?.[0] ?? 0) * RAD, (rot?.[1] ?? 0) * RAD, (rot?.[2] ?? 0) * RAD, 'YXZ'));
    const mq = new THREE.Quaternion().setFromRotationMatrix(this.m);
    const p = new THREE.Vector3(...pos).applyMatrix4(this.m);
    const e = new THREE.Euler().setFromQuaternion(mq.multiply(q), 'YXZ');
    return { pos: [p.x, p.y, p.z], rot: [e.x / RAD, e.y / RAD, e.z / RAD] };
  }
  opening(pos: Vec3, size: [number, number], rot?: Vec3): void { this.openings.push({ ...this.pose(pos, rot), size }); }
  light(l: PrefabLight): void { this.lights.push({ ...l, pos: this.pose(l.pos).pos }); }
}

// ───────────────────────────── Helpers

/** Replaces the corners of a polyline by arcs, like pipe bends. */
export function bend(path: readonly Vec3[], radius: number, steps: number, closed = false): Vec3[] {
  const out: Vec3[] = [];
  const n = path.length;
  for (let i = 0; i < n; i++) {
    if (!closed && (i === 0 || i === n - 1)) { out.push(path[i]!); continue; }
    const p = new THREE.Vector3(...path[i]!), a = new THREE.Vector3(...path[(i + n - 1) % n]!).sub(p), c = new THREE.Vector3(...path[(i + 1) % n]!).sub(p);
    const la = a.length(), lc = c.length();
    a.normalize(); c.normalize();
    const angle = a.angleTo(c);
    if (angle > Math.PI - 0.02) { out.push(path[i]!); continue; }
    const d = Math.min(radius / Math.tan(angle / 2), la * 0.49, lc * 0.49);
    const p0 = p.clone().addScaledVector(a, d), p1 = p.clone().addScaledVector(c, d);
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const q = p0.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(p1, t * t);
      out.push([q.x, q.y, q.z]);
    }
  }
  return out;
}
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
