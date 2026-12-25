// Geometry writer of the industrial kit. Everything a prefab draws with one material ends up in one buffer, so a building
// with thousands of members costs a handful of draw calls. UVs are in metres and run along the member, which lets
// wood grain, corrugation and rust streaks follow the construction instead of the world axes.
import * as THREE from 'three';
import type { ColliderDef, MaterialOpts, ModelId, PrefabContext, PrefabLight, PrefabOpening, PrefabPart, PrefabResult, TextureId, Vec3 } from '../../../core/types';
import type { SurfaceMaterial } from '../../../sim/gen';
import { ATLAS, CELLS, surfaces, type Cell, type Surfaces } from './surfaces';

export type P2 = [number, number];
export type P3 = Vec3;
export const DEG = Math.PI / 180;
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

interface Buf { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[]; /** Base dirt per vertex, scanned surfaces only. */ dirt: number[] | null; n: number; mat: THREE.Material; range?: [number, number]; shadow: boolean; node?: number }
interface Col { pos: number[]; idx: number[]; mat: SurfaceMaterial; node?: number }

export interface BoxOpts { /** Chamfer in metres. */ bevel?: number; /** Faces to leave out: any of +x -x +y -y +z -z, e.g. '-y+y'. */ skip?: string; /** Keep uv aligned with the local axes instead of a random offset per piece. */ align?: boolean }
export interface CylOpts { capA?: boolean; capB?: boolean; caps?: boolean; /** Surface faces the axis. */ inside?: boolean; a0?: number; a1?: number }
export interface PolyOpts { bevel?: number; /** Which surfaces to emit. */ front?: boolean; back?: boolean; side?: boolean; /** Position of the middle plane. */ z?: number; /** Random offset of rim vertices for broken edges. */ align?: boolean; solid?: boolean }
export interface TubeOpts { caps?: boolean; solid?: boolean; closed?: boolean }

const FACES: { k: string; n: P3; t: P3; b: P3 }[] = [
  { k: '+x', n: [1, 0, 0], t: [0, 0, -1], b: [0, 1, 0] },
  { k: '-x', n: [-1, 0, 0], t: [0, 0, 1], b: [0, 1, 0] },
  { k: '+y', n: [0, 1, 0], t: [1, 0, 0], b: [0, 0, -1] },
  { k: '-y', n: [0, -1, 0], t: [1, 0, 0], b: [0, 0, 1] },
  { k: '+z', n: [0, 0, 1], t: [1, 0, 0], b: [0, 1, 0] },
  { k: '-z', n: [0, 0, -1], t: [-1, 0, 0], b: [0, 1, 0] },
];

const tmpColor = new THREE.Color();
const cssCache = new Map<string, P3>();
/** sRGB components 0..1 of a css colour. */
export function rgb(css: string): P3 {
  let c = cssCache.get(css);
  if (!c) { tmpColor.set(css).convertLinearToSRGB(); c = [tmpColor.r, tmpColor.g, tmpColor.b]; cssCache.set(css, c); }
  return c;
}

export class Kit {
  readonly s: Surfaces;
  readonly rnd: () => number;
  /** While set, shapes also write collision geometry with this material. */
  solid: SurfaceMaterial | null = null;
  /** Loose material: no splash zone and no soot on scanned surfaces. */
  clean = false;
  /** Texture turned by 90 degrees, for grain that runs across the shape. tex() and use() switch it off. */
  turned = false;
  /** Distance range of what is written from now on. */
  range: [number, number] | undefined;
  shadow = true;
  node: number | undefined;
  readonly openings: PrefabOpening[] = [];
  readonly lights: PrefabLight[] = [];
  readonly nodes: NonNullable<PrefabResult['nodes']> = [];
  private readonly bufs = new Map<string, Buf>();
  private readonly cols = new Map<string, Col>();
  private readonly extra: PrefabPart[] = [];
  private readonly extraBounds = new THREE.Box3();
  private b!: Buf;
  private mat!: THREE.Material;
  private c: [number, number, number, number] = [255, 255, 255, 255];
  private tone: P3 = [1, 1, 1];
  private M = new THREE.Matrix4();
  private flip = false;
  private readonly stack: { m: THREE.Matrix4; f: boolean }[] = [];
  private uo = 0;
  private vo = 0;
  private scan = false;
  private dirt = 0;

  constructor(readonly ctx: PrefabContext, seed: number) {
    this.s = surfaces(ctx);
    this.rnd = ctx.rng(Math.round(seed * 7919) + 17);
  }

  // ── random helpers
  r(a: number, b: number): number { return a + (b - a) * this.rnd(); }
  i(a: number, b: number): number { return Math.floor(this.r(a, b + 1)); }
  chance(p: number): boolean { return this.rnd() < p; }
  pick<T>(a: readonly T[]): T { return a[Math.min(a.length - 1, Math.floor(this.rnd() * a.length))]; }

  // ── state
  /** Scanned texture set, uv mapped in metres. `shade` multiplies the albedo. */
  tex(id: TextureId, opts: MaterialOpts = {}, shade: number | P3 = 1): this {
    this.mat = this.ctx.material(id, { triplanar: false, vertexColors: true, ...opts });
    this.scan = true; this.turned = false;
    if (typeof shade !== 'number') { const m = Math.max(...shade); this.tone = [shade[0] / m, shade[1] / m, shade[2] / m]; return this.shade(m); }
    this.tone = [1, 1, 1];
    return this.shade(shade);
  }
  /** Brightness on top of the tone given to tex(), or a colour of its own. */
  shade(s: number | P3): this {
    const [r, g, b] = typeof s === 'number' ? [s * this.tone[0], s * this.tone[1], s * this.tone[2]] : s;
    this.c = [clamp(r, 0, 1) * 255, clamp(g, 0, 1) * 255, clamp(b, 0, 1) * 255, 255];
    return this;
  }
  /** Painted steel of any colour; wear 0 = new, 1 = nothing but rust. */
  steel(css: string, wear = 0.2): this { return this.paint(this.s.steel, css, wear); }
  /** Painted steel folded like a container wall, folds along v. For flat quads. */
  ribbed(css: string, wear = 0.2): this { return this.paint(this.s.ribbed, css, wear); }
  /** Bare or galvanised metal. */
  metal(css = '#9ba1a4', wear = 0.08): this { return this.paint(this.s.galv, css, wear); }
  rust(tone = 1): this { return this.paint(this.s.steel, '#6b4a3a', tone); }
  /** Rubber, plastic, cloth: the same shader without metal or rust. */
  matte(css: string, wear = 0): this { return this.paint(this.s.matte, css, wear); }
  private paint(m: THREE.Material, css: string, wear: number): this {
    this.mat = m; this.scan = false;
    const [r, g, b] = rgb(css);
    this.c = [r * 255, g * 255, b * 255, clamp(wear, 0, 1) * 255];
    return this;
  }
  use(m: THREE.Material, shade: number | P3 = 1, alpha = 1): this { this.mat = m; this.scan = this.turned = false; this.tone = [1, 1, 1]; this.shade(shade); this.c[3] = alpha * 255; return this; }
  near(d: number): this { this.range = [0, d]; return this; }
  far(d: number): this { this.range = [d, 1e5]; return this; }
  all(): this { this.range = undefined; return this; }
  /** Runs `f` with detail settings (distance limit, shadow, collision) and restores them. */
  detail(d: number, f: () => void, shadow = false, hit: SurfaceMaterial | null = null): this {
    const { range, shadow: s, solid } = this;
    this.range = [0, d]; this.shadow = shadow; this.solid = hit;
    f();
    this.range = range; this.shadow = s; this.solid = solid;
    return this;
  }
  /** Runs `f` with another collision material (null = none). */
  hit(m: SurfaceMaterial | null, f: () => void): this { const o = this.solid; this.solid = m; f(); this.solid = o; return this; }

  /** Local frame: translate, then yaw, pitch, roll in degrees. */
  at(x: number, y: number, z: number, f: () => void, yaw = 0, pitch = 0, roll = 0, scale: number | Vec3 = 1): this {
    this.stack.push({ m: this.M.clone(), f: this.flip });
    const s: Vec3 = typeof scale === 'number' ? [scale, scale, scale] : scale;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch * DEG, yaw * DEG, roll * DEG, 'YXZ')), new THREE.Vector3(...s));
    this.M = this.M.clone().multiply(m);
    if (s[0] * s[1] * s[2] < 0) this.flip = !this.flip;
    f();
    const o = this.stack.pop()!;
    this.M = o.m; this.flip = o.f;
    return this;
  }
  /** Runs `f` twice, the second time mirrored in x (or z). */
  mirror(f: (side: 1 | -1) => void, axis: 'x' | 'z' = 'x'): this {
    f(1);
    return this.at(0, 0, 0, () => f(-1), 0, 0, 0, axis === 'x' ? [-1, 1, 1] : [1, 1, -1]);
  }
  /** Frame with its Y axis from a to b. `up` steers the local Z axis. */
  along(a: P3, b: P3, f: (len: number) => void, up?: P3): this {
    const y = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = y.length();
    if (len < 1e-5) return this;
    y.divideScalar(len);
    const ref = up ? new THREE.Vector3(...up) : Math.abs(y.y) > 0.999 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const x = new THREE.Vector3().crossVectors(y, ref);
    if (x.lengthSq() < 1e-8) x.set(1, 0, 0); else x.normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    this.stack.push({ m: this.M.clone(), f: this.flip });
    this.M = this.M.clone().multiply(new THREE.Matrix4().makeBasis(x, y, z).setPosition(a[0], a[1], a[2]));
    f(len);
    const o = this.stack.pop()!;
    this.M = o.m; this.flip = o.f;
    return this;
  }
  /** Point of the current frame in prefab space. */
  world(x: number, y: number, z: number): Vec3 { const v = new THREE.Vector3(x, y, z).applyMatrix4(this.M); return [v.x, v.y, v.z]; }

  // ── low level
  private begin(jitter = false): void {
    const r = this.range;
    const key = `${this.mat.uuid}|${r ? `${r[0]},${r[1]}` : ''}|${this.shadow ? 1 : 0}|${this.node ?? ''}`;
    let b = this.bufs.get(key);
    if (!b) { b = { pos: [], nor: [], uv: [], col: [], idx: [], dirt: this.scan ? [] : null, n: 0, mat: this.mat, range: r ? [r[0], r[1]] : undefined, shadow: this.shadow, node: this.node }; this.bufs.set(key, b); }
    this.b = b;
    if (b.dirt) this.dirt = this.clean ? -1 : this.rnd() * 0.24;
    if (jitter) { this.uo = this.rnd() * 7.3; this.vo = this.rnd() * 7.3; } else { this.uo = 0; this.vo = 0; }
  }
  private v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, shade = 1): number {
    const e = this.M.elements;
    const b = this.b;
    b.pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    const ax = e[0] * nx + e[4] * ny + e[8] * nz, ay = e[1] * nx + e[5] * ny + e[9] * nz, az = e[2] * nx + e[6] * ny + e[10] * nz;
    const l = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
    b.nor.push(ax / l, ay / l, az / l);
    if (this.turned) b.uv.push(v + this.vo, u + this.uo); else b.uv.push(u + this.uo, v + this.vo);
    b.dirt?.push(this.dirt);
    const c = this.c;
    if (shade === 1) b.col.push(c[0], c[1], c[2], c[3]);
    else b.col.push(clamp(c[0] * shade, 0, 255), clamp(c[1] * shade, 0, 255), clamp(c[2] * shade, 0, 255), c[3]);
    return b.n++;
  }
  private t(a: number, b: number, c: number): void { if (this.flip) this.b.idx.push(a, c, b); else this.b.idx.push(a, b, c); }
  private q(a: number, b: number, c: number, d: number): void { this.t(a, b, c); this.t(a, c, d); }

  /** Raw collision triangles in the current frame. */
  collide(pts: P3[], tris: number[], m: SurfaceMaterial | null = this.solid): void {
    if (!m) return;
    const key = `${m}|${this.node ?? ''}`;
    let c = this.cols.get(key);
    if (!c) { c = { pos: [], idx: [], mat: m, node: this.node }; this.cols.set(key, c); }
    const base = c.pos.length / 3;
    const e = this.M.elements;
    for (const [x, y, z] of pts) c.pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    for (let i = 0; i < tris.length; i += 3) {
      if (this.flip) c.idx.push(base + tris[i], base + tris[i + 2], base + tris[i + 1]);
      else c.idx.push(base + tris[i], base + tris[i + 1], base + tris[i + 2]);
    }
  }
  /** Box that only collides. */
  cbox(x: number, y: number, z: number, sx: number, sy: number, sz: number, m: SurfaceMaterial | null = this.solid): void {
    const pts: P3[] = [];
    for (let i = 0; i < 8; i++) pts.push([x + (i & 1 ? sx : -sx) / 2, y + (i & 2 ? sy : -sy) / 2, z + (i & 4 ? sz : -sz) / 2]);
    this.collide(pts, [0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6, 0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3], m);
  }
  /** Closed prism that only collides, axis from a to b. */
  ccyl(a: P3, b: P3, r0: number, r1 = r0, seg = 8, m: SurfaceMaterial | null = this.solid): void {
    if (!m) return;
    this.along(a, b, (len) => {
      const pts: P3[] = [], tri: number[] = [];
      // Circumscribed a little so the flats do not sit inside the drawn surface
      const k = 1 / Math.cos(Math.PI / seg) * 0.5 + 0.5;
      for (let i = 0; i < seg; i++) { const w = (i / seg) * Math.PI * 2; pts.push([Math.cos(w) * r0 * k, 0, Math.sin(w) * r0 * k], [Math.cos(w) * r1 * k, len, Math.sin(w) * r1 * k]); }
      for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; tri.push(i * 2, i * 2 + 1, j * 2 + 1, i * 2, j * 2 + 1, j * 2); if (i > 1) tri.push(0, (i - 1) * 2, i * 2, 1, i * 2 + 1, (i - 1) * 2 + 1); }
      this.collide(pts, tri, m);
    });
  }

  // ── shapes
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, o: BoxOpts = {}): this {
    this.begin(!o.align);
    const h = [sx / 2, sy / 2, sz / 2];
    const bv = Math.min(o.bevel ?? 0, h[0] * 0.49, h[1] * 0.49, h[2] * 0.49);
    const id: number[] = new Array<number>(24).fill(-1);
    for (let f = 0; f < 6; f++) {
      const F = FACES[f];
      if (o.skip?.includes(F.k)) continue;
      const ax = f >> 1;
      const c: number[] = [];
      for (let q = 0; q < 4; q++) {
        const s = q === 0 || q === 3 ? -1 : 1, w = q < 2 ? -1 : 1;
        const p = [0, 0, 0];
        for (let a = 0; a < 3; a++) p[a] = a === ax ? F.n[a] * h[a] : (F.t[a] * s + F.b[a] * w) * (h[a] - bv);
        const u = p[0] * F.t[0] + p[1] * F.t[1] + p[2] * F.t[2], vv = p[0] * F.b[0] + p[1] * F.b[1] + p[2] * F.b[2];
        const n = this.v(x + p[0], y + p[1], z + p[2], F.n[0], F.n[1], F.n[2], o.align ? u + x * F.t[0] + z * F.t[2] : u, o.align ? vv + y * F.b[1] + z * F.b[2] : vv);
        c.push(n);
        const j = (ax + 1) % 3, k = (ax + 2) % 3;
        id[f * 4 + (p[j] > 0 ? 1 : 0) + (p[k] > 0 ? 2 : 0)] = n;
      }
      this.q(c[0], c[1], c[2], c[3]);
    }
    if (bv > 0) {
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3;
        for (let m = 0; m < 4; m++) {
          const si = m & 1, sj = m >> 1;
          const fi = (i * 2 + (si ? 0 : 1)) * 4, fj = (j * 2 + (sj ? 0 : 1)) * 4;
          // On face i the bits are (j, k); on face j they are (k, i)
          const a0 = id[fi + sj], a1 = id[fi + sj + 2], b0 = id[fj + si * 2], b1 = id[fj + si * 2 + 1];
          if (a0 < 0 || b0 < 0) continue;
          if (si === sj) this.q(a0, b0, b1, a1); else this.q(a0, a1, b1, b0);
        }
      }
      for (let m = 0; m < 8; m++) {
        const X = m & 1, Y = (m >> 1) & 1, Z = m >> 2;
        const a = id[(X ? 0 : 1) * 4 + Y + Z * 2], b = id[(Y ? 2 : 3) * 4 + Z + X * 2], c = id[(Z ? 4 : 5) * 4 + X + Y * 2];
        if (a < 0 || b < 0 || c < 0) continue;
        if ((X + Y + Z) % 2 === 1) this.t(a, b, c); else this.t(a, c, b);
      }
    }
    if (this.solid) this.cbox(x, y, z, sx, sy, sz);
    return this;
  }
  /** Box standing on y0. */
  post(x: number, y0: number, z: number, sx: number, h: number, sz: number, o?: BoxOpts): this { return this.box(x, y0 + h / 2, z, sx, h, sz, o); }
  /** Rectangular member between two points; w is across, d is towards `up`. */
  beam(a: P3, b: P3, w: number, d = w, o: BoxOpts & { up?: P3; caps?: boolean } = {}): this {
    return this.along(a, b, (len) => { this.box(0, len / 2, 0, w, len, d, o.caps === false ? { ...o, skip: '+y-y' } : o); }, o.up);
  }
  /** Prism with a closed 2D profile (counter clockwise, x across, y towards `up`), swept from a to b. Flat shaded. `hull` collides as its box. */
  profile(a: P3, b: P3, pts: P2[], up?: P3, caps = true, hull = false): this {
    return this.along(a, b, (len) => {
      this.begin(true);
      const n = pts.length;
      let run = 0;
      for (let i = 0; i < n; i++) {
        const p = pts[i], q = pts[(i + 1) % n];
        const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy);
        if (l < 1e-6) continue;
        const nx = dy / l, ny = -dx / l;
        const i0 = this.v(p[0], 0, p[1], nx, 0, ny, run, 0), i1 = this.v(q[0], 0, q[1], nx, 0, ny, run + l, 0);
        const i2 = this.v(q[0], len, q[1], nx, 0, ny, run + l, len), i3 = this.v(p[0], len, p[1], nx, 0, ny, run, len);
        this.q(i3, i2, i1, i0);
        run += l;
      }
      if (caps) {
        const tri = triangulate(pts, []);
        for (const [y, ny] of [[0, -1], [len, 1]] as const) {
          const base = pts.map((p) => this.v(p[0], y, p[1], 0, ny, 0, p[0], p[1]));
          for (let i = 0; i < tri.length; i += 3) if (ny < 0) this.t(base[tri[i]], base[tri[i + 1]], base[tri[i + 2]]); else this.t(base[tri[i]], base[tri[i + 2]], base[tri[i + 1]]);
        }
      }
      if (this.solid && hull) {
        const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        this.cbox((x0 + x1) / 2, len / 2, (y0 + y1) / 2, x1 - x0, len, y1 - y0);
      } else if (this.solid) {
        const tri: number[] = [], ends = triangulate(pts, []);
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri.push(i + n, j + n, j, i + n, j, i); }
        for (let i = 0; i < ends.length; i += 3) tri.push(ends[i], ends[i + 1], ends[i + 2], ends[i] + n, ends[i + 2] + n, ends[i + 1] + n);
        this.collide([0, len].flatMap((y) => pts.map((p): P3 => [p[0], y, p[1]])), tri);
      }
    }, up);
  }
  /** Rolled I section, h is the height towards `up` (default world up). */
  ibeam(a: P3, b: P3, h: number, w = h * 0.5, up?: P3, t = Math.max(0.012, h * 0.045)): this {
    const x = w / 2, y = h / 2, tw = t * 0.7 / 2 + 0.002;
    return this.profile(a, b, [[-x, -y], [x, -y], [x, -y + t], [tw, -y + t], [tw, y - t], [x, y - t], [x, y], [-x, y], [-x, y - t], [-tw, y - t], [-tw, -y + t], [-x, -y + t]], up, true, true);
  }
  /** Cold formed or rolled channel, open towards +x. */
  channel(a: P3, b: P3, h: number, w = h * 0.4, up?: P3, t = 0.01): this {
    const y = h / 2;
    return this.profile(a, b, [[0, -y], [w, -y], [w, -y + t], [t, -y + t], [t, y - t], [w, y - t], [w, y], [0, y]], up, true, true);
  }
  /** Equal angle section. */
  angle(a: P3, b: P3, s: number, up?: P3, t = Math.max(0.006, s * 0.1)): this {
    return this.profile(a, b, [[0, 0], [s, 0], [s, t], [t, t], [t, s], [0, s]], up, false, true);
  }
  /** Cone frustum or cylinder from a to b. */
  cyl(a: P3, b: P3, r0: number, r1 = r0, seg = 12, o: CylOpts = {}): this {
    return this.along(a, b, (len) => {
      this.begin(true);
      const a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2;
      const full = a1 - a0 > 6.28;
      const slope = (r0 - r1) / len, s = o.inside ? -1 : 1;
      const ids: number[] = [];
      for (let i = 0; i <= seg; i++) {
        const w = lerp(a0, a1, i / seg), c = Math.cos(w), d = Math.sin(w), u = w * Math.max(r0, r1);
        ids.push(this.v(c * r0, 0, d * r0, c * s, slope * s, d * s, u, 0), this.v(c * r1, len, d * r1, c * s, slope * s, d * s, u, len));
      }
      for (let i = 0; i < seg; i++) { const k = i * 2; if (o.inside) this.q(ids[k], ids[k + 2], ids[k + 3], ids[k + 1]); else this.q(ids[k], ids[k + 1], ids[k + 3], ids[k + 2]); }
      const cap = (y: number, r: number, ny: number) => {
        const base: number[] = [];
        for (let i = 0; i < seg + (full ? 0 : 1); i++) { const w = lerp(a0, a1, i / seg); base.push(this.v(Math.cos(w) * r, y, Math.sin(w) * r, 0, ny, 0, Math.cos(w) * r, Math.sin(w) * r)); }
        for (let i = 2; i < base.length; i++) if (ny > 0) this.t(base[0], base[i], base[i - 1]); else this.t(base[0], base[i - 1], base[i]);
      };
      if ((o.caps ?? o.capA) && r0 > 0) cap(0, r0, -1);
      if ((o.caps ?? o.capB) && r1 > 0) cap(len, r1, 1);
      if (this.solid && full) this.ccyl([0, 0, 0], [0, len, 0], r0, r1, r0 > 1.2 ? 16 : r0 > 0.3 ? 10 : 6);
    });
  }
  /** Round bar or pipe along a polyline with mitred corners. */
  tube(pts: P3[], r: number, seg = 6, o: TubeOpts = {}): this {
    const n = pts.length;
    if (n < 2) return this;
    this.begin(true);
    const V = pts.map((p) => new THREE.Vector3(...p));
    const dir: THREE.Vector3[] = [];
    for (let i = 0; i < n - 1; i++) dir.push(V[i + 1].clone().sub(V[i]).normalize());
    let nrm = Math.abs(dir[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    nrm.addScaledVector(dir[0], -nrm.dot(dir[0])).normalize();
    let run = 0;
    let prev: number[] = [];
    for (let i = 0; i < n; i++) {
      const d0 = dir[Math.max(0, i - 1)], d1 = dir[Math.min(n - 2, i)];
      const t = d0.clone().add(d1).normalize();
      if (i > 0) run += V[i].distanceTo(V[i - 1]);
      const q = new THREE.Quaternion().setFromUnitVectors(d0, d1);
      const miter = 1 / Math.max(0.35, d0.dot(t));
      nrm.addScaledVector(d0, -nrm.dot(d0)).normalize();
      const a = nrm.clone(), b = new THREE.Vector3().crossVectors(d0, a);
      // Plane of the mitre: project the ring of the incoming segment on the bisecting plane
      const ring: number[] = [];
      for (let k = 0; k <= seg; k++) {
        const w = (k / seg) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w);
        const o3 = a.clone().multiplyScalar(c * r).addScaledVector(b, s * r);
        const nn = o3.clone().divideScalar(r);
        const along = o3.dot(t) / Math.max(0.2, d0.dot(t));
        if (miter > 1.0005) o3.addScaledVector(d0, -along);
        ring.push(this.v(V[i].x + o3.x, V[i].y + o3.y, V[i].z + o3.z, nn.x, nn.y, nn.z, (k / seg) * Math.PI * 2 * r, run));
      }
      if (i > 0) for (let k = 0; k < seg; k++) this.q(prev[k], prev[k + 1], ring[k + 1], ring[k]);
      if (o.caps && (i === 0 || i === n - 1)) {
        const dd = i === 0 ? d0.clone().negate() : d1;
        const base = ring.slice(0, seg).map((_, k) => { const w = (k / seg) * Math.PI * 2; const p = V[i].clone().addScaledVector(a, Math.cos(w) * r).addScaledVector(b, Math.sin(w) * r); return this.v(p.x, p.y, p.z, dd.x, dd.y, dd.z, 0, 0); });
        for (let k = 2; k < seg; k++) if (i === 0) this.t(base[0], base[k], base[k - 1]); else this.t(base[0], base[k - 1], base[k]);
      }
      prev = ring;
      nrm.applyQuaternion(q);
    }
    if (this.solid && o.solid !== false) for (let i = 0; i < n - 1; i++) this.ccyl(pts[i], pts[i + 1], Math.max(r, 0.015), Math.max(r, 0.015), r > 0.25 ? 8 : 4);
    return this;
  }
  /** Surface of revolution around local Y. Profile from bottom to top with the outside to the right (+r). */
  lathe(pts: P2[], seg = 24, o: { a0?: number; a1?: number; shade?: (a: number, y: number) => number; inside?: boolean; crease?: number; solidSeg?: number } = {}): this {
    this.begin(true);
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, m = pts.length;
    const crease = Math.cos((o.crease ?? 32) * DEG), s = o.inside ? -1 : 1;
    const sn: P2[] = [];
    for (let i = 0; i < m - 1; i++) { const dr = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dr, dy) || 1; sn.push([dy / l, -dr / l]); }
    const blend = (i: number, j: number): P2 => {
      const a = sn[i], b = sn[j];
      if (!b || a[0] * b[0] + a[1] * b[1] < crease) return a;
      const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1;
      return [x / l, y / l];
    };
    let run = 0;
    for (let i = 0; i < m - 1; i++) {
      const [r0, y0] = pts[i], [r1, y1] = pts[i + 1], n0 = blend(i, i - 1), n1 = blend(i, i + 1), l = Math.hypot(r1 - r0, y1 - y0);
      const ids: number[] = [];
      const ur = Math.max(r0, r1);
      for (let k = 0; k <= seg; k++) {
        const w = lerp(a0, a1, k / seg), c = Math.cos(w), d = Math.sin(w), u = w * ur;
        ids.push(this.v(c * r0, y0, d * r0, c * n0[0] * s, n0[1] * s, d * n0[0] * s, u, run, o.shade?.(w, y0)), this.v(c * r1, y1, d * r1, c * n1[0] * s, n1[1] * s, d * n1[0] * s, u, run + l, o.shade?.(w, y1)));
      }
      run += l;
      for (let k = 0; k < seg; k++) {
        const j = k * 2;
        if (o.inside) { if (r0 > 1e-4) this.t(ids[j], ids[j + 2], ids[j + 3]); if (r1 > 1e-4 || r0 <= 1e-4) this.t(ids[j], ids[j + 3], ids[j + 1]); }
        else { if (r1 > 1e-4) this.t(ids[j], ids[j + 1], ids[j + 3]); if (r0 > 1e-4) this.t(ids[j], ids[j + 3], ids[j + 2]); }
      }
    }
    if (this.solid) {
      const cs = o.solidSeg ?? Math.min(seg, 20), pp: P3[] = [], tri: number[] = [];
      for (let k = 0; k <= cs; k++) { const w = lerp(a0, a1, k / cs); for (const [r, y] of pts) pp.push([Math.cos(w) * r, y, Math.sin(w) * r]); }
      for (let k = 0; k < cs; k++) for (let i = 0; i < m - 1; i++) {
        const a = k * m + i, b = a + 1, c = a + m, d = c + 1;
        if (o.inside) tri.push(a, d, b, a, c, d); else tri.push(a, b, d, a, d, c);
      }
      this.collide(pp, tri);
    }
    return this;
  }
  /** Extruded polygon with holes in the local XY plane, `t` thick around z. Front faces +Z. */
  poly(outer: P2[], holes: P2[][], t: number, o: PolyOpts = {}): this {
    this.begin(!(o.align ?? true));
    const z = o.z ?? 0, zf = z + t / 2, zb = z - t / 2;
    const out = area(outer) < 0 ? [...outer].reverse() : outer;
    const hs = holes.map((h) => (area(h) > 0 ? [...h].reverse() : h));
    const bv = Math.min(o.bevel ?? 0, t * 0.45);
    const capO = bv ? inset(out, bv) : out, capH = bv ? hs.map((h) => inset(h, bv)) : hs;
    const flat = [capO, ...capH].flat();
    const tri = triangulate(capO, capH);
    const front = o.front === false ? null : flat.map((p) => this.v(p[0], p[1], zf, 0, 0, 1, p[0], p[1]));
    const back = o.back === false ? null : flat.map((p) => this.v(p[0], p[1], zb, 0, 0, -1, -p[0], p[1]));
    for (let i = 0; i < tri.length; i += 3) {
      if (front) this.t(front[tri[i]], front[tri[i + 1]], front[tri[i + 2]]);
      if (back) this.t(back[tri[i]], back[tri[i + 2]], back[tri[i + 1]]);
    }
    if (o.side !== false) {
      let base = 0;
      for (const loop of [out, ...hs]) {
        const n = loop.length;
        let run = 0;
        const en: P2[] = loop.map((p, i) => { const q = loop[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
        for (let i = 0; i < n; i++) {
          const p = loop[i], q = loop[(i + 1) % n], N = en[i], prev = en[(i + n - 1) % n], next = en[(i + 1) % n];
          const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
          const soft = (a: P2, b: P2): P2 => { if (a[0] * b[0] + a[1] * b[1] < 0.86) return a; const x = a[0] + b[0], y = a[1] + b[1], k = Math.hypot(x, y); return [x / k, y / k]; };
          const n0 = soft(N, prev), n1 = soft(N, next);
          const i0 = this.v(p[0], p[1], zb + bv, n0[0], n0[1], 0, run, zb), i1 = this.v(q[0], q[1], zb + bv, n1[0], n1[1], 0, run + l, zb);
          const i2 = this.v(q[0], q[1], zf - bv, n1[0], n1[1], 0, run + l, zf), i3 = this.v(p[0], p[1], zf - bv, n0[0], n0[1], 0, run, zf);
          this.q(i0, i1, i2, i3);
          if (bv) {
            const a = base + i, b = base + ((i + 1) % n);
            if (front) this.q(i3, i2, front[b], front[a]);
            if (back) this.q(i1, i0, back[a], back[b]);
          }
          run += l;
        }
        base += n;
      }
    }
    if (this.solid && o.solid !== false) {
      const all = [out, ...hs].flat(), k = all.length, pts: P3[] = [...all.map((p): P3 => [p[0], p[1], zf]), ...all.map((p): P3 => [p[0], p[1], zb])];
      const ct = bv ? triangulate(out, hs) : tri, ci: number[] = [];
      for (let i = 0; i < ct.length; i += 3) ci.push(ct[i], ct[i + 1], ct[i + 2], k + ct[i], k + ct[i + 2], k + ct[i + 1]);
      let base = 0;
      for (const loop of [out, ...hs]) { const n = loop.length; for (let i = 0; i < n; i++) { const a = base + i, b = base + ((i + 1) % n); ci.push(k + a, k + b, b, k + a, b, a); } base += n; }
      this.collide(pts, ci);
    }
    return this;
  }
  /** Parametric surface; normals from the grid. `f(u, v)` with u, v in 0..1; the front is where du x dv points. */
  grid(nu: number, nv: number, f: (u: number, v: number) => P3, o: { uv?: (u: number, v: number) => P2; shade?: (u: number, v: number) => number; back?: boolean; solid?: boolean; flat?: boolean } = {}): this {
    this.begin(!o.uv);
    const p: THREE.Vector3[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(new THREE.Vector3(...f(i / nu, j / nv)));
    const w = nu + 1, at = (i: number, j: number) => p[clamp(j, 0, nv) * w + clamp(i, 0, nu)];
    // Real arc lengths keep the texel density without an explicit uv function
    const au = new Array<number>(p.length).fill(0), av = new Array<number>(p.length).fill(0);
    if (!o.uv) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const k = j * w + i;
      if (i) au[k] = au[k - 1] + p[k].distanceTo(p[k - 1]);
      if (j) av[k] = av[k - w] + p[k].distanceTo(p[k - w]);
    }
    const emit = (s: 1 | -1) => {
      const ids: number[] = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const k = j * w + i, n = at(i + 1, j).clone().sub(at(i - 1, j)).cross(at(i, j + 1).clone().sub(at(i, j - 1))).normalize().multiplyScalar(s);
        const uv = o.uv ? o.uv(i / nu, j / nv) : [au[k], av[k]];
        ids.push(this.v(p[k].x, p[k].y, p[k].z, n.x, n.y, n.z, uv[0], uv[1], o.shade?.(i / nu, j / nv)));
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = ids[j * w + i], b = ids[j * w + i + 1], c = ids[(j + 1) * w + i + 1], d = ids[(j + 1) * w + i]; if (s > 0) this.q(a, b, c, d); else this.q(d, c, b, a); }
    };
    emit(1);
    if (o.back) emit(-1);
    if (this.solid && o.solid !== false) {
      const tri: number[] = [];
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i; tri.push(a, a + 1, a + w + 1, a, a + w + 1, a + w); }
      this.collide(p.map((v): P3 => [v.x, v.y, v.z]), tri);
    }
    return this;
  }
  /** Flat quad, counter clockwise. uv in metres along the first and the last edge. */
  quad(a: P3, b: P3, c: P3, d: P3, o: { uv?: [P2, P2, P2, P2]; back?: boolean; shade?: [number, number, number, number]; align?: boolean } = {}): this {
    this.begin(!o.uv && !o.align);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n: P3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...n) || 1;
    n = [n[0] / l, n[1] / l, n[2] / l];
    const lu = Math.hypot(...u), lw = Math.hypot(...w), t = o.uv ?? [[0, 0], [lu, 0], [lu, lw], [0, lw]];
    const pts = [a, b, c, d];
    for (const s of o.back ? [1, -1] : [1]) {
      const i = pts.map((p, k) => this.v(p[0], p[1], p[2], n[0] * s, n[1] * s, n[2] * s, t[k][0], t[k][1], o.shade?.[k]));
      if (s > 0) this.q(i[0], i[1], i[2], i[3]); else this.q(i[3], i[2], i[1], i[0]);
    }
    if (this.solid) this.collide([a, b, c, d], [0, 1, 2, 0, 2, 3]);
    return this;
  }
  /** Rough lump: a box with displaced corners, flat shaded. Broken concrete, bricks, stones. */
  chunk(x: number, y: number, z: number, sx: number, sy: number, sz: number, rough = 0.25): this {
    return this.at(x, y, z, () => {
      this.begin(true);
      const p: P3[] = [];
      for (let i = 0; i < 8; i++) p.push([(i & 1 ? 0.5 : -0.5) * sx * this.r(1 - rough, 1), (i & 2 ? 0.5 : -0.5) * sy * this.r(1 - rough, 1), (i & 4 ? 0.5 : -0.5) * sz * this.r(1 - rough, 1)]);
      for (const f of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3]]) {
        const [a, b, c, d] = f.map((i) => p[i]);
        const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
        const n: P3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        const l = Math.hypot(...n) || 1;
        const e = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), g = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
        const uv = [[0, 0], [e, 0], [e, g], [0, g]];
        const id = [a, b, c, d].map((q, k) => this.v(q[0], q[1], q[2], n[0] / l, n[1] / l, n[2] / l, uv[k][0], uv[k][1]));
        this.q(id[0], id[1], id[2], id[3]);
      }
    }, this.r(0, 360), this.r(-35, 35), this.r(-35, 35));
  }

  // ── overlays
  /** Decal from the atlas in the local XY plane facing +Z, centred at x, y. */
  decal(cell: Cell, x: number, y: number, w: number, h: number, o: { z?: number; rot?: number; alpha?: number; tint?: string; flipX?: boolean } = {}): this {
    const old = { mat: this.mat, scan: this.scan, c: this.c, solid: this.solid, shadow: this.shadow };
    this.mat = this.s.decals; this.scan = false; this.solid = null; this.shadow = false;
    this.shade(o.tint ? (() => { const c = new THREE.Color(o.tint); return [c.r, c.g, c.b] as P3; })() : [1, 1, 1]);
    this.c[3] = (o.alpha ?? 1) * 255;
    const [cx, cy, cw, ch] = CELLS[cell], e = 1.5;
    let u0 = (cx + e) / ATLAS, u1 = (cx + cw - e) / ATLAS;
    const v0 = 1 - (cy + ch - e) / ATLAS, v1 = 1 - (cy + e) / ATLAS;
    if (o.flipX) [u0, u1] = [u1, u0];
    const z = o.z ?? 0.008;
    this.at(x, y, z, () => { this.quad([-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0], { uv: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] }); }, 0, 0, o.rot ?? 0);
    Object.assign(this, old);
    return this;
  }
  /** Decal lying on the floor (local XZ plane). */
  floor(cell: Cell, x: number, y: number, z: number, w: number, d: number, rot = 0, alpha = 1, tint?: string): this {
    return this.at(x, y, z, () => { this.decal(cell, 0, 0, w, d, { alpha, tint, z: 0.008 }); }, rot, -90, 0);
  }

  /** Decal bent around local Y: centred at angle `a` (radians), top edge at y, following the radius `r(y)`. */
  wrap(cell: Cell, r: (y: number) => number, a: number, y: number, w: number, h: number, o: { alpha?: number; tint?: string; seg?: number; rows?: number; flipX?: boolean; /** Fades the upper end, for stains that start in the middle of a wall. */ fade?: boolean } = {}): this {
    const old = { mat: this.mat, scan: this.scan, c: this.c, solid: this.solid, shadow: this.shadow };
    this.mat = this.s.decals; this.scan = false; this.solid = null; this.shadow = false;
    this.shade(o.tint ? (() => { const c = new THREE.Color(o.tint); return [c.r, c.g, c.b] as P3; })() : [1, 1, 1]);
    this.c[3] = (o.alpha ?? 1) * 255;
    const [cx, cy, cw, ch] = CELLS[cell], e = 1.5, R = r(y), nu = o.seg ?? clamp(Math.ceil(w / Math.sqrt(R * 0.12)), 2, 12), nv = o.rows ?? 2;
    let u0 = (cx + e) / ATLAS, u1 = (cx + cw - e) / ATLAS;
    if (o.flipX) [u0, u1] = [u1, u0];
    const v0 = 1 - (cy + ch - e) / ATLAS, v1 = 1 - (cy + e) / ATLAS, half = w / 2 / R;
    this.grid(nu, nv, (i, j) => { const g = a + half - i * half * 2, yy = y - h + j * h, q = r(yy) + 0.012; return [Math.cos(g) * q, yy, Math.sin(g) * q]; }, { uv: (i, j) => [lerp(u0, u1, i), lerp(v0, v1, j)] });
    if (o.fade) for (let q = this.b.n - nu - 1; q < this.b.n; q++) this.b.col[q * 4 + 3] = 0;
    Object.assign(this, old);
    return this;
  }

  // ── models, lights, openings
  /** Model of the manifest. Missing models are skipped so a prefab never fails because of its dressing. */
  model(id: ModelId, x: number, y: number, z: number, yaw = 0, scale = 1, o: { pitch?: number; roll?: number; /** 'cyl' for barrels and other upright round things. */ collide?: 'box' | 'cyl' | false; material?: SurfaceMaterial; far?: number; ground?: boolean } = {}): boolean {
    let m: ReturnType<PrefabContext['model']>;
    try { m = this.ctx.model(id); } catch { return false; }
    if (!m.lods.length) return false;
    this.at(x, y - (o.ground === false ? 0 : m.bounds.min.y * scale), z, () => {
      const far = o.far ?? 160;
      m.lods.forEach((l, i) => {
        const next = m.lods[i + 1]?.distance ?? far;
        if (l.distance >= far) return;
        for (const p of l.parts) this.extra.push({ geometry: p.geometry, material: p.material, matrix: this.M.clone().multiply(p.matrix), castShadow: this.shadow, receiveShadow: true, range: [l.distance, Math.min(next, far)], node: this.node });
      });
      const b = m.bounds, box = b.clone().applyMatrix4(this.M);
      this.extraBounds.union(box);
      if (o.collide !== false) {
        const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
        if (o.collide === 'cyl') this.ccyl([c.x, b.min.y, c.z], [c.x, b.max.y, c.z], (s.x + s.z) / 4, undefined, 10, o.material ?? 'metal');
        else this.cbox(c.x, c.y, c.z, s.x, s.y, s.z, o.material ?? 'metal');
      }
    }, yaw, o.pitch ?? 0, o.roll ?? 0, scale);
    return true;
  }
  light(l: PrefabLight): this {
    const p = this.world(...l.pos);
    const d = l.dir ? new THREE.Vector3(...l.dir).transformDirection(this.M) : undefined;
    this.lights.push({ bake: true, ...l, pos: p, ...(d ? { dir: [d.x, d.y, d.z] as Vec3 } : {}) });
    return this;
  }
  /** Flyable opening centred at the point, flown along local -Z of the current frame turned by yaw / pitch. */
  opening(x: number, y: number, z: number, w: number, h: number, yaw = 0, pitch = 0): this {
    this.at(x, y, z, () => {
      const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
      this.M.decompose(p, q, s);
      const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
      this.openings.push({ pos: [p.x, p.y, p.z], rot: [e.x / DEG, e.y / DEG, e.z / DEG], size: [w, h] });
    }, yaw, pitch);
    return this;
  }

  finish(): PrefabResult {
    const parts: PrefabPart[] = [];
    const bounds = new THREE.Box3();
    for (const b of this.bufs.values()) {
      if (!b.idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(b.col), 4, true));
      g.setIndex(b.n > 65535 ? new THREE.BufferAttribute(new Uint32Array(b.idx), 1) : new THREE.BufferAttribute(new Uint16Array(b.idx), 1));
      g.computeBoundingBox();
      g.computeBoundingSphere();
      if (b.dirt) g.setAttribute('aWear', new THREE.BufferAttribute(grime(b.pos, b.nor, b.dirt), 4, true));
      if (b.node === undefined) bounds.union(g.boundingBox!);
      parts.push({ geometry: g, material: b.mat, castShadow: b.shadow && !b.mat.transparent, receiveShadow: true, range: b.range, node: b.node });
    }
    const colliders: ColliderDef[] = [];
    for (const c of this.cols.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(c.idx), 1));
      colliders.push({ shape: 'mesh', geometry: g, material: c.mat, node: c.node });
    }
    if (!this.extraBounds.isEmpty()) bounds.union(this.extraBounds);
    if (bounds.isEmpty()) bounds.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
    return {
      parts: [...parts, ...this.extra], colliders, bounds,
      ...(this.openings.length ? { openings: this.openings } : {}),
      ...(this.lights.length ? { lights: this.lights } : {}),
      ...(this.nodes.length ? { nodes: this.nodes } : {}),
    };
  }
}

/** Dirt for the `aWear` attribute of world materials: splash zone near the ground, soot below ceilings, uneven from piece to piece. */
function grime(pos: number[], nor: number[], base: number[]): Uint8Array {
  const out = new Uint8Array(base.length * 4);
  for (let i = 0; i < base.length; i++) {
    const y = pos[i * 3 + 1], ny = nor[i * 3 + 1];
    const foot = ny < 0.5 ? 0.42 * Math.exp(-Math.max(0, y) / 0.8) : 0;
    out[i * 4] = base[i] < 0 ? 0 : clamp(base[i] + foot + (ny < -0.6 ? 0.16 : 0), 0, 0.8) * 255;
    out[i * 4 + 2] = 128;
  }
  return out;
}

// ── 2D helpers
export function area(p: P2[]): number { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; }

function triangulate(outer: P2[], holes: P2[][]): number[] {
  const V = (p: P2) => new THREE.Vector2(p[0], p[1]);
  const all = [outer, ...holes].flat();
  const out: number[] = [];
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(outer.map(V), holes.map((h) => h.map(V)))) {
    const A = all[a], B = all[b], C = all[c];
    const s = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
    if (Math.abs(s) < 1e-9) continue;
    if (s > 0) out.push(a, b, c); else out.push(a, c, b);
  }
  return out;
}

/** Offsets a loop to its inside (outer loops counter clockwise, holes clockwise). */
function inset(p: P2[], d: number): P2[] {
  const n = p.length;
  return p.map((c, i): P2 => {
    const a = p[(i + n - 1) % n], b = p[(i + 1) % n];
    const l0 = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, l1 = Math.hypot(b[0] - c[0], b[1] - c[1]) || 1;
    const n0: P2 = [-(c[1] - a[1]) / l0, (c[0] - a[0]) / l0], n1: P2 = [-(b[1] - c[1]) / l1, (b[0] - c[0]) / l1];
    const k = d / Math.max(0.3, 1 + n0[0] * n1[0] + n0[1] * n1[1]);
    return [c[0] + (n0[0] + n1[0]) * k, c[1] + (n0[1] + n1[1]) * k];
  });
}

export const rect = (x0: number, y0: number, x1: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** Rectangle with a segmental or round arch on top; `rise` is the height of the arch above y1. */
export function archRect(x0: number, y0: number, x1: number, y1: number, rise: number, seg = 8): P2[] {
  const w = x1 - x0, cx = (x0 + x1) / 2, R = (w * w / 4 + rise * rise) / (2 * rise), cy = y1 + rise - R, a = Math.asin(clamp(w / 2 / R, -1, 1));
  const p: P2[] = [[x0, y0], [x1, y0]];
  for (let i = 0; i <= seg; i++) { const t = lerp(a, -a, i / seg); p.push([cx + Math.sin(t) * R, cy + Math.cos(t) * R]); }
  return p;
}
/** Points of a polyline with rounded corners, for pipe elbows and handrails. */
export function rounded(pts: P3[], r: number, seg = 4): P3[] {
  const out: P3[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = new THREE.Vector3(...pts[i - 1]), b = new THREE.Vector3(...pts[i]), c = new THREE.Vector3(...pts[i + 1]);
    const u = a.sub(b), w = c.sub(b), k = Math.min(r, u.length() * 0.49, w.length() * 0.49);
    const p = b.clone().add(u.normalize().multiplyScalar(k)), q = b.clone().add(w.normalize().multiplyScalar(k));
    for (let s = 0; s <= seg; s++) { const t = s / seg, m = p.clone().multiplyScalar((1 - t) ** 2).addScaledVector(b, 2 * t * (1 - t)).addScaledVector(q, t * t); out.push([m.x, m.y, m.z]); }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
