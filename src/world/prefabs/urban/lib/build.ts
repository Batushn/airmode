// Geometry accumulator for one prefab. Everything drawn with the same surface ends in one merged buffer, so a furnished room or a
// complete building costs a handful of draw calls.
import * as THREE from 'three';
import type { ColliderDef, MaterialOpts, PrefabContext, PrefabLight, PrefabOpening, PrefabPart, PrefabResult, Vec3 } from '../../../../core/types';
import type { SurfaceMaterial } from '../../../../sim/gen';
import { atlasSlot, atlasMaterial, type AtlasDraw } from './atlas';
import { paletteMaterial, swatchUv } from './palette';

export type P2 = [number, number];
export type P3 = Vec3;

/** Where a primitive goes: material plus how its UVs are written. */
export interface Surf {
  id: string;
  material: THREE.Material;
  /** none: triplanar; m: metres; fix: every vertex gets uv0; rect: 0..1 mapped to an atlas rectangle. */
  uv: 'none' | 'm' | 'fix' | 'rect';
  uv0?: [number, number];
  rect?: [u0: number, v0: number, u1: number, v1: number];
  /** Write the colour attribute. */
  vc: boolean;
  /** Vertex colour multiplier of this surface. */
  tone: P3;
  /** The texture grain runs along v. */
  grainV?: boolean;
}
export interface PrimOpts {
  rot?: P3;
  /** Collider of the same shape. */
  c?: SurfaceMaterial;
  /** Edge rounding in metres, boxes and extrusions. */
  bevel?: number;
  /** Axis of the wood grain for surfaces with UVs: 0 x, 1 y, 2 z. Default: the longest side. */
  grain?: 0 | 1 | 2;
  /** Faces to leave out: any of 'x','X','y','Y','z','Z' (lower case = negative side). */
  skip?: string;
  /** Multiplies the vertex colour. */
  tone?: number;
}
interface Bucket { surf: Surf; wear: number[] | null; pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[]; range?: [number, number]; node?: number; cast: boolean }

const D = Math.PI / 180;
const _c = new THREE.Color();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3();
export function xform(pos: P3 = [0, 0, 0], rot: P3 = [0, 0, 0], scale: number | P3 = 1): THREE.Matrix4 {
  const s = typeof scale === 'number' ? [scale, scale, scale] : scale;
  return new THREE.Matrix4().compose(_p.set(...pos), _q.setFromEuler(_e.set(rot[0] * D, rot[1] * D, rot[2] * D, 'YXZ')), new THREE.Vector3(s[0], s[1], s[2]));
}

// Topology of the bevelled box: corner c (bits x,y,z) has one vertex per adjacent face, id = c * 3 + axis.
const BOX_TRIS: number[] = (() => {
  const out: number[] = [];
  const P = (id: number): THREE.Vector3 => {
    const c = Math.floor(id / 3), a = id % 3, v = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1];
    return new THREE.Vector3(...v.map((k, i) => k * (i === a ? 1 : 0.8)) as P3);
  };
  const tri = (a: number, b: number, c: number): void => {
    const A = P(a), B = P(b), C = P(c);
    const n = B.clone().sub(A).cross(C.clone().sub(A));
    if (n.dot(A.add(B).add(C)) >= 0) out.push(a, b, c); else out.push(a, c, b);
  };
  const quad = (a: number, b: number, c: number, d: number): void => { tri(a, b, c); tri(a, c, d); };
  for (let a = 0; a < 3; a++) {
    const u = 1 << ((a + 1) % 3), v = 1 << ((a + 2) % 3), w = 1 << a;
    for (const s of [0, w]) quad(s * 3 + a, (s | u) * 3 + a, (s | u | v) * 3 + a, (s | v) * 3 + a);
    const b = (a + 1) % 3, c = (a + 2) % 3;
    for (const p of [0, u, v, u | v]) quad(p * 3 + b, (p | w) * 3 + b, (p | w) * 3 + c, p * 3 + c);
  }
  for (let c = 0; c < 8; c++) tri(c * 3, c * 3 + 1, c * 3 + 2);
  return out;
})();
const FACE_KEYS = ['x', 'X', 'y', 'Y', 'z', 'Z'];

export class Build {
  readonly rng: () => number;
  private buckets = new Map<string, Bucket>();
  private extra: PrefabPart[] = [];
  readonly colliders: ColliderDef[] = [];
  readonly openings: PrefabOpening[] = [];
  readonly lights: PrefabLight[] = [];
  readonly nodes: { animate(t: number, out: THREE.Matrix4): void }[] = [];
  private M = new THREE.Matrix4();
  private stack: THREE.Matrix4[] = [];
  private R?: [number, number];
  private N?: number;
  private cast = true;
  private noCollide = 0;
  /** Leaves scanned details out, in maps that have to save their download. */
  noScans = false;
  /** Extra vertex tint from the position in the prefab: dirt near the ground, soot, faded tops. */
  grime?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number;
  /** Dirt in cavities and worn edges of textured surfaces, both 0..1 (the `aWear` attribute of the world materials). */
  wear?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => [dirt: number, worn: number];

  constructor(readonly ctx: PrefabContext, seed = 1, /** Only records which assets are used. */ readonly dry = false) { this.rng = ctx.rng(seed); }

  // ── surfaces
  /**
   * Triplanar PBR texture set. A tint goes into the vertex colours instead of the material: the world draws one batch per material, so
   * ten house colours still cost one draw call.
   */
  tex(id: string, o: MaterialOpts = {}): Surf {
    const { tint, ...rest } = o, opts: MaterialOpts = { variation: 0.35, ...rest, vertexColors: true };
    if (tint) _c.set(tint);
    return { id: `t:${id}:${JSON.stringify(opts)}`, material: this.dry ? this.ctx.material(id, opts) : exposed(this.ctx, id, opts), uv: o.triplanar === false ? 'm' : 'none', vc: true, tone: tint ? [_c.r, _c.g, _c.b] : [1, 1, 1] };
  }
  /** Texture set mapped with UVs in metres, so grain and weave follow each piece. */
  tuv(id: string, o: MaterialOpts = {}): Surf { return { ...this.tex(id, { ...o, triplanar: false }), grainV: GRAIN_V.has(id) }; }
  /** Sawn posts, beams and rails: one continuous grain that runs along the piece. */
  timber(tint: string): Surf { return this.tuv('oak_veneer_01', { tint, roughness: 1.5 }); }
  /** Plain colour. All of them share one material (a palette texture). `e` is emitted radiance. */
  pal(color: string, rough = 0.6, metal = 0, e?: { color: string; k: number }): Surf {
    if (this.dry) return DRY;
    const m = paletteMaterial(this.ctx);
    return { id: 'pal', material: m, uv: 'fix', uv0: swatchUv(color, rough, metal, e), vc: true, tone: [1, 1, 1] };
  }
  plain(o: Parameters<PrefabContext['plain']>[0]): Surf { return { id: `p:${JSON.stringify(o)}`, material: this.ctx.plain(o), uv: 'none', vc: false, tone: [1, 1, 1] }; }
  /** Printed (or glowing) artwork from a canvas. The drawing gets a w x h pixel area. */
  art(key: string, w: number, h: number, draw: AtlasDraw, kind: 'print' | 'glow' | 'gloss' | 'lens' = 'print'): Surf {
    if (this.dry) return DRY;
    const slot = atlasSlot(key, w, h, draw);
    return { id: `a:${slot.page}:${kind}`, material: atlasMaterial(this.ctx, slot.page, kind), uv: 'rect', rect: slot.rect, vc: false, tone: [1, 1, 1] };
  }
  custom(id: string, material: THREE.Material, uv: Surf['uv'] = 'm'): Surf { return { id: `c:${id}`, material, uv, vc: false, tone: [1, 1, 1] }; }

  // ── state
  at(pos: P3, fn: () => void, rot?: P3, scale?: number | P3): void { this.push(xform(pos, rot, scale)); fn(); this.pop(); }
  push(m: THREE.Matrix4): void { this.stack.push(this.M); this.M = this.M.clone().multiply(m); }
  pop(): void { this.M = this.stack.pop()!; }
  get matrix(): THREE.Matrix4 { return this.M.clone(); }
  /** Level of detail: everything inside is drawn between the two distances. */
  lod(near: number, far: number, fn: () => void): void { const old = this.R; this.R = [near, far]; fn(); this.R = old; }
  shadow(on: boolean, fn: () => void): void { const old = this.cast; this.cast = on; fn(); this.cast = old; }
  ghost(fn: () => void): void { this.noCollide++; fn(); this.noCollide--; }
  node(animate: (t: number, out: THREE.Matrix4) => void, fn: (index: number) => void): number {
    const i = this.nodes.push({ animate }) - 1, old = this.N, M = this.M, st = this.stack;
    this.N = i; this.M = new THREE.Matrix4(); this.stack = [];
    fn(i);
    this.N = old; this.M = M; this.stack = st;
    return i;
  }

  // ── raw output
  private bucket(s: Surf): Bucket {
    const w = !!this.wear && s.id.startsWith('t:'), key = `${s.id}|${this.R ?? ''}|${this.N ?? ''}|${this.cast}|${w}`;
    let b = this.buckets.get(key);
    if (!b) { b = { surf: s, wear: w ? [] : null, pos: [], nor: [], uv: [], col: [], idx: [], range: this.R, node: this.N, cast: this.cast }; this.buckets.set(key, b); }
    return b;
  }
  /** Adds an indexed mesh. `uv` in metres for 'm' surfaces, 0..1 for 'rect'. */
  mesh(s: Surf, pos: ArrayLike<number>, nor: ArrayLike<number>, idx: ArrayLike<number>, uv?: ArrayLike<number>, tone = 1, colors?: ArrayLike<number>): void {
    if (this.dry) return;
    const b = this.bucket(s), e = this.M.elements, base = b.pos.length / 3, n = pos.length / 3;
    const det = this.M.determinant();
    _m.copy(this.M).invert(); const g = _m.elements; // normals: inverse transpose
    const ou = s.uv === 'm' ? this.rng() * 3 : 0, ov = s.uv === 'm' ? this.rng() * 3 : 0;
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a = nor[i * 3], c = nor[i * 3 + 1], d = nor[i * 3 + 2];
      const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
      let nx = g[0] * a + g[1] * c + g[2] * d, ny = g[4] * a + g[5] * c + g[6] * d, nz = g[8] * a + g[9] * c + g[10] * d;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      b.pos.push(X, Y, Z); b.nor.push(nx, ny, nz);
      if (b.wear) b.wear.push(...this.wear!(X, Y, Z, nx, ny, nz));
      if (s.uv === 'fix') b.uv.push(s.uv0![0], s.uv0![1]);
      else if (s.uv === 'm') b.uv.push((uv ? uv[i * 2] : x) + ou, (uv ? uv[i * 2 + 1] : y) + ov);
      else if (s.uv === 'rect') { const r = s.rect!, u = uv ? uv[i * 2] : 0, v = uv ? uv[i * 2 + 1] : 0; b.uv.push(r[0] + (r[2] - r[0]) * u, r[1] + (r[3] - r[1]) * v); }
      if (s.vc) {
        const k = tone * (this.grime ? this.grime(X, Y, Z, nx, ny, nz) : 1);
        b.col.push(s.tone[0] * k * (colors ? colors[i * 3] : 1), s.tone[1] * k * (colors ? colors[i * 3 + 1] : 1), s.tone[2] * k * (colors ? colors[i * 3 + 2] : 1));
      }
    }
    if (det >= 0) for (let i = 0; i < idx.length; i++) b.idx.push(base + idx[i]);
    else for (let i = 0; i < idx.length; i += 3) b.idx.push(base + idx[i], base + idx[i + 2], base + idx[i + 1]);
  }
  /** Adds a finished geometry. */
  geom(s: Surf, g: THREE.BufferGeometry, m?: THREE.Matrix4): void {
    if (m) this.push(m);
    const idx = g.index ? g.index.array : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i);
    this.mesh(s, g.attributes.position.array, g.attributes.normal.array, idx, g.attributes.uv?.array);
    if (m) this.pop();
  }

  // ── primitives
  /** Quad a, b, c, d counter-clockwise seen from outside. */
  quad(s: Surf, a: P3, b: P3, c: P3, d: P3, o: { uv?: number[]; tone?: number; tones?: number[] } = {}): void {
    if (this.dry) return;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const w = Math.hypot(ux, uy, uz), h = Math.hypot(vx, vy, vz);
    const uv = o.uv ?? (s.uv === 'rect' ? [0, 0, 1, 0, 1, 1, 0, 1] : [0, 0, w, 0, w, h, 0, h]);
    const t = o.tones;
    this.mesh(s, [...a, ...b, ...c, ...d], [nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz], [0, 1, 2, 0, 2, 3], uv, o.tone ?? 1,
      t ? [t[0], t[0], t[0], t[1], t[1], t[1], t[2], t[2], t[2], t[3], t[3], t[3]] : undefined);
  }
  /** Flat rectangular frame in the xy plane, front at z = depth, `t` wide inwards. Back and outer sides are left out unless asked for. */
  frame(s: Surf, w: number, h: number, t: number, depth: number, pos: P3, o: { rot?: P3; outer?: boolean; back?: boolean; bottom?: number } = {}): void {
    const x = w / 2, y = h / 2, X = x - t, Y0 = -y + (o.bottom ?? t), Y1 = y - t, z = depth;
    this.at(pos, () => {
      this.quad(s, [-x, -y, z], [x, -y, z], [X, Y0, z], [-X, Y0, z]); this.quad(s, [x, -y, z], [x, y, z], [X, Y1, z], [X, Y0, z]); this.quad(s, [x, y, z], [-x, y, z], [-X, Y1, z], [X, Y1, z]); this.quad(s, [-x, y, z], [-x, -y, z], [-X, Y0, z], [-X, Y1, z]);
      this.quad(s, [-X, Y0, z], [X, Y0, z], [X, Y0, 0], [-X, Y0, 0]); this.quad(s, [X, Y0, z], [X, Y1, z], [X, Y1, 0], [X, Y0, 0]); this.quad(s, [X, Y1, z], [-X, Y1, z], [-X, Y1, 0], [X, Y1, 0]); this.quad(s, [-X, Y1, z], [-X, Y0, z], [-X, Y0, 0], [-X, Y1, 0]);
      if (o.outer) { this.quad(s, [x, -y, z], [-x, -y, z], [-x, -y, 0], [x, -y, 0]); this.quad(s, [x, y, z], [x, -y, z], [x, -y, 0], [x, y, 0]); this.quad(s, [-x, y, z], [x, y, z], [x, y, 0], [-x, y, 0]); this.quad(s, [-x, -y, z], [-x, y, z], [-x, y, 0], [-x, -y, 0]); }
      if (o.back) { this.quad(s, [x, -y, 0], [-x, -y, 0], [-X, Y0, 0], [X, Y0, 0]); this.quad(s, [x, y, 0], [x, -y, 0], [X, Y0, 0], [X, Y1, 0]); this.quad(s, [-x, y, 0], [x, y, 0], [X, Y1, 0], [-X, Y1, 0]); this.quad(s, [-x, -y, 0], [-x, y, 0], [-X, Y1, 0], [-X, Y0, 0]); }
    }, o.rot);
  }
  /** Rectangle centred at pos facing +Z before rotation. */
  plane(s: Surf, w: number, h: number, pos: P3, rot?: P3, uv?: number[]): void {
    this.at(pos, () => this.quad(s, [-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0], { uv }), rot);
  }
  /** Box centred at pos. Bevelled boxes get weighted normals: the edges catch light like real ones for the same vertex count. */
  box(s: Surf, size: P3, pos: P3, o: PrimOpts = {}): void {
    if (this.dry) return;
    const hx = Math.abs(size[0]) / 2, hy = Math.abs(size[1]) / 2, hz = Math.abs(size[2]) / 2, h = [hx, hy, hz];
    const b = Math.min(o.bevel ?? 0, Math.min(hx, hy, hz) * 0.98);
    const long = o.grain ?? (hx >= hy && hx >= hz ? 0 : hy >= hz ? 1 : 2);
    const P: number[] = [], N: number[] = [], U: number[] = [];
    for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) {
      const sg = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1], p = [0, 0, 0], n = [0, 0, 0];
      for (let i = 0; i < 3; i++) p[i] = sg[i] * (i === a ? h[i] : h[i] - b);
      n[a] = sg[a];
      P.push(...p); N.push(...n);
      if (s.uv === 'm') {
        const g = long === a ? (a + 1) % 3 : long, t = 3 - a - g; // grain axis and the other one in this face
        const gv = p[g] + a * 0.37, tv = p[t] + (sg[a] > 0 ? 0.71 : 0);
        if (s.grainV) U.push(tv, gv); else U.push(gv, tv);
      } else if (s.uv === 'rect') {
        const uu = a === 0 ? (sg[0] > 0 ? -sg[2] : sg[2]) : a === 1 ? sg[0] : (sg[2] > 0 ? sg[0] : -sg[0]), vv = a === 1 ? -sg[2] * sg[1] : sg[1];
        U.push(uu * 0.5 + 0.5, vv * 0.5 + 0.5);
      }
    }
    let idx = b > 0 ? BOX_TRIS : BOX_FLAT;
    if (o.skip) { // each face owns 6 indices at a fixed place in the flat template
      if (b > 0) idx = BOX_TRIS;
      else { const keep: number[] = []; for (let f = 0; f < 6; f++) if (!o.skip.includes(FACE_KEYS[f])) keep.push(...BOX_FLAT.slice(f * 6, f * 6 + 6)); idx = keep; }
    }
    const go = (): void => this.mesh(s, P, N, idx, U.length ? U : undefined, o.tone ?? 1);
    this.at(pos, go, o.rot);
    if (o.c) this.cbox(o.c, size, pos, o.rot);
  }
  /** Cylinder or cone frustum around Y, centred at pos. */
  cyl(s: Surf, r: number | [bottom: number, top: number], h: number, pos: P3, o: PrimOpts & { seg?: number; caps?: 0 | 1 | 2 | 3; arc?: [number, number]; flat?: boolean } = {}): void {
    const [r0, r1] = typeof r === 'number' ? [r, r] : r, b = Math.min(o.bevel ?? 0, h / 2, Math.max(r0, r1));
    const caps = o.caps ?? 3; // 1 bottom, 2 top
    const prof: P2[] = [];
    if (caps & 1) prof.push([0, -h / 2]);
    if (b > 0) prof.push([Math.max(0, r0 - b), -h / 2], [r0, -h / 2 + b], [r1, h / 2 - b], [Math.max(0, r1 - b), h / 2]);
    else prof.push([r0, -h / 2], [r1, h / 2]);
    if (caps & 2) prof.push([0, h / 2]);
    this.lathe(s, prof, pos, { rot: o.rot, seg: o.seg, arc: o.arc, flat: o.flat, tone: o.tone });
    if (o.c) this.ccyl(o.c, Math.max(r0, r1), h, pos, o.rot);
  }
  /** Surface of revolution around Y; profile points [radius, y] from bottom to top on the outside. Edges sharper than 40 degrees stay hard. */
  lathe(s: Surf, prof: P2[], pos: P3, o: { rot?: P3; seg?: number; arc?: [number, number]; flat?: boolean; tone?: number; sharp?: number } = {}): void {
    if (this.dry) return;
    const seg = o.seg ?? Math.max(6, Math.min(48, Math.round(6 + 26 * Math.sqrt(Math.max(...prof.map((p) => p[0])))))), [a0, a1] = o.arc ?? [0, 360];
    const cosSharp = Math.cos((o.sharp ?? 40) * D);
    const segN: P2[] = [];
    for (let i = 0; i + 1 < prof.length; i++) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1; segN.push([dy / l, -dr / l]); }
    const P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [];
    let len = 0;
    for (let i = 0; i + 1 < prof.length; i++) {
      const p = prof[i], q = prof[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l < 1e-6) continue;
      const n = segN[i], np = i > 0 && !o.flat && n[0] * segN[i - 1][0] + n[1] * segN[i - 1][1] > cosSharp ? [n[0] + segN[i - 1][0], n[1] + segN[i - 1][1]] : n;
      const nq = i + 1 < segN.length && !o.flat && n[0] * segN[i + 1][0] + n[1] * segN[i + 1][1] > cosSharp ? [n[0] + segN[i + 1][0], n[1] + segN[i + 1][1]] : n;
      const base = P.length / 3, rr = Math.max(p[0], q[0]), cap = Math.abs(n[1]) > 0.999;
      for (let k = 0; k <= seg; k++) {
        const a = (a0 + ((a1 - a0) * k) / seg) * D, sa = Math.sin(a), ca = Math.cos(a);
        for (const [pt, nn, at] of [[p, np, len], [q, nq, len + l]] as [P2, number[], number][]) {
          const m = Math.hypot(nn[0], nn[1]) || 1;
          P.push(pt[0] * sa, pt[1], pt[0] * ca); N.push((nn[0] / m) * sa, nn[1] / m, (nn[0] / m) * ca);
          if (s.uv === 'rect') { if (cap) U.push(0.5 + (0.5 * pt[0] * sa) / rr, 0.5 - ((n[1] > 0 ? 0.5 : -0.5) * pt[0] * ca) / rr); else U.push(k / seg, at / Math.max(1e-6, this.profLen(prof))); }
          else if (cap) U.push(pt[0] * sa, pt[0] * ca); else if (s.grainV) U.push((a * rr), at); else U.push(at, a * rr);
        }
        if (k < seg) { const j = base + k * 2; if (q[0] > 1e-6) I.push(j, j + 3, j + 1); if (p[0] > 1e-6) I.push(j, j + 2, j + 3); }
      }
      len += l;
    }
    this.at(pos, () => this.mesh(s, P, N, I, U, o.tone ?? 1), o.rot);
  }
  private profLen(p: P2[]): number { let l = 0; for (let i = 0; i + 1 < p.length; i++) l += Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); return l; }

  sphere(s: Surf, r: number | P3, pos: P3, o: { rot?: P3; seg?: number; half?: boolean } = {}): void {
    const R = typeof r === 'number' ? [r, r, r] : r, n = o.seg ?? 16, m = Math.ceil(n / 2), prof: P2[] = [];
    for (let i = 0; i <= m; i++) { const a = o.half ? (i / m) * 90 : -90 + (i / m) * 180; prof.push([Math.cos(a * D), Math.sin(a * D)]); }
    this.push(xform(pos, o.rot, R as P3)); this.lathe(s, prof, [0, 0, 0], { seg: n, sharp: 80 }); this.pop();
  }
  /** Round bar along a poly line. Corners are mitred; use `smooth` to round the path first. */
  tube(s: Surf, pts: P3[], r: number, o: { seg?: number; closed?: boolean; caps?: boolean; c?: SurfaceMaterial; tone?: number } = {}): void {
    const n = o.seg ?? 8, prof: P2[] = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; prof.push([Math.cos(a) * r, Math.sin(a) * r]); }
    this.sweep(s, prof, pts, { closedPath: o.closed, closedProfile: true, caps: o.caps ?? !o.closed, smooth: true, tone: o.tone });
    if (o.c) for (let i = 0; i + 1 < pts.length + (o.closed ? 1 : 0); i++) this.cbar(o.c, pts[i], pts[(i + 1) % pts.length], r);
  }
  /**
   * Sweeps a 2D profile (x = right of the path, y = up) along a path with mitred corners. Profile counter-clockwise seen against the
   * direction of travel gives outward faces.
   */
  sweep(s: Surf, prof: P2[], pts: P3[], o: { closedPath?: boolean; closedProfile?: boolean; caps?: boolean; smooth?: boolean; up?: P3; tone?: number; scale?: (t: number) => number } = {}): void {
    if (this.dry) return;
    const n = pts.length, np = prof.length, cp = o.closedProfile ?? true;
    const up = new THREE.Vector3(...(o.up ?? [0, 1, 0]));
    const V = pts.map((p) => new THREE.Vector3(...p)), frames: { r: THREE.Vector3; u: THREE.Vector3 }[] = [];
    let last: THREE.Vector3 | undefined;
    for (let i = 0; i < n; i++) {
      const a = o.closedPath ? V[(i + n - 1) % n] : V[Math.max(0, i - 1)], b = o.closedPath ? V[(i + 1) % n] : V[Math.min(n - 1, i + 1)];
      const d0 = V[i].clone().sub(a), d1 = b.clone().sub(V[i]);
      if (d0.lengthSq() < 1e-12) d0.copy(d1); if (d1.lengthSq() < 1e-12) d1.copy(d0);
      d0.normalize(); d1.normalize();
      const t = d0.clone().add(d1); if (t.lengthSq() < 1e-6) t.copy(d1); t.normalize();
      const r = t.clone().cross(up);
      if (r.lengthSq() < 1e-4) r.copy(last ?? new THREE.Vector3(1, 0, 0)).addScaledVector(t, -(last ?? new THREE.Vector3(1, 0, 0)).dot(t));
      r.normalize(); last = r;
      const u = r.clone().cross(t).normalize(), k = 1 / Math.max(0.3, Math.sqrt((1 + d0.dot(d1)) / 2));
      // stretch across the corner so the bar keeps its width
      const turn = d1.clone().sub(d0); if (turn.lengthSq() > 1e-6) { turn.normalize(); const cr = Math.abs(turn.dot(r)), cu = Math.abs(turn.dot(u)); r.multiplyScalar(1 + (k - 1) * cr); u.multiplyScalar(1 + (k - 1) * cu); }
      frames.push({ r, u });
    }
    const P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [];
    const segs = o.closedPath ? n : n - 1, edges = cp ? np : np - 1;
    const pn: P2[] = []; // profile edge normals
    for (let j = 0; j < edges; j++) { const a = prof[j], b = prof[(j + 1) % np], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; pn.push([(b[1] - a[1]) / l, -(b[0] - a[0]) / l]); }
    const put = (i: number, p: P2): P3 => { const f = frames[i % n], q = V[i % n], k = o.scale ? o.scale(i / (n - 1)) : 1; return [q.x + (f.r.x * p[0] + f.u.x * p[1]) * k, q.y + (f.r.y * p[0] + f.u.y * p[1]) * k, q.z + (f.r.z * p[0] + f.u.z * p[1]) * k]; };
    const nn = (i: number, e: P2): P3 => { const f = frames[i % n], v = f.r.clone().normalize().multiplyScalar(e[0]).addScaledVector(f.u.clone().normalize(), e[1]).normalize(); return [v.x, v.y, v.z]; };
    let along = 0;
    for (let i = 0; i < segs; i++) {
      const L = V[(i + 1) % n].distanceTo(V[i]);
      let across = 0;
      for (let j = 0; j < edges; j++) {
        const a = prof[j], b = prof[(j + 1) % np], w = Math.hypot(b[0] - a[0], b[1] - a[1]), base = P.length / 3;
        const e = pn[j], pr = pn[(j + edges - 1) % edges], nx = pn[(j + 1) % edges];
        const na: P2 = o.smooth ? [e[0] + pr[0], e[1] + pr[1]] : e, nb: P2 = o.smooth ? [e[0] + nx[0], e[1] + nx[1]] : e;
        P.push(...put(i, a), ...put(i, b), ...put(i + 1, b), ...put(i + 1, a));
        N.push(...nn(i, na), ...nn(i, nb), ...nn(i + 1, nb), ...nn(i + 1, na));
        if (s.uv === 'rect') { const k0 = i / segs, k1 = (i + 1) / segs, m0 = j / edges, m1 = (j + 1) / edges; U.push(k0, m0, k0, m1, k1, m1, k1, m0); }
        else if (s.grainV) U.push(across, along, across + w, along, across + w, along + L, across, along + L);
        else U.push(along, across, along, across + w, along + L, across + w, along + L, across);
        I.push(base, base + 1, base + 2, base, base + 2, base + 3);
        across += w;
      }
      along += L;
    }
    if (o.caps && !o.closedPath) for (const end of [0, n - 1]) {
      const tris = THREE.ShapeUtils.triangulateShape(prof.map((p) => new THREE.Vector2(...p)), []), base = P.length / 3;
      const other = end === 0 ? 1 : n - 2, d = V[end].clone().sub(V[other]).normalize();
      for (const p of prof) { P.push(...put(end, p)); N.push(d.x, d.y, d.z); U.push(p[0], p[1]); }
      for (const [a, b, c] of tris) if (end === 0) I.push(base + a, base + b, base + c); else I.push(base + a, base + c, base + b);
    }
    // the winding follows the handedness of the profile; fix it once from the first face
    this.mesh(s, P, N, orient(P, N, I), U, o.tone ?? 1);
  }
  /** Extrudes a polygon (x, y) along z, centred on z = 0. Optional bevel on both rims. */
  extrude(s: Surf, poly: P2[], depth: number, pos: P3 = [0, 0, 0], o: PrimOpts & { holes?: P2[][]; smooth?: number; caps?: 0 | 1 | 2 | 3; edge?: Surf } = {}): void {
    if (this.dry) return;
    const outer = THREE.ShapeUtils.area(poly.map((p) => new THREE.Vector2(...p))) < 0 ? [...poly].reverse() : poly;
    const holes = (o.holes ?? []).map((h) => (THREE.ShapeUtils.area(h.map((p) => new THREE.Vector2(...p))) > 0 ? [...h].reverse() : h));
    const b = o.bevel ?? 0, hz = depth / 2, cs = Math.cos((o.smooth ?? 32) * D), caps = o.caps ?? 3;
    const P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [], Pe: number[] = [], Ne: number[] = [], Ue: number[] = [], Ie: number[] = [];
    const inset = (ring: P2[]): P2[] => (b <= 0 ? ring : ring.map((p, i) => {
      const a = ring[(i + ring.length - 1) % ring.length], c = ring[(i + 1) % ring.length];
      const d0 = nrm2(p[0] - a[0], p[1] - a[1]), d1 = nrm2(c[0] - p[0], c[1] - p[1]), nx = -(d0[1] + d1[1]), ny = d0[0] + d1[0], l2 = nx * nx + ny * ny || 1;
      const k = Math.min(4, 2 / l2) * b; return [p[0] + nx * k, p[1] + ny * k];
    }));
    const xs = outer.map((p) => p[0]), ys = outer.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), sx = Math.max(...xs) - x0 || 1, sy = Math.max(...ys) - y0 || 1;
    const rings = [outer, ...holes], ins = rings.map(inset);
    if (caps) {
      const tris = THREE.ShapeUtils.triangulateShape(ins[0].map((p) => new THREE.Vector2(...p)), ins.slice(1).map((h) => h.map((p) => new THREE.Vector2(...p)))), flat = ins.flat();
      for (const sg of [1, -1]) {
        if (!(caps & (sg > 0 ? 2 : 1))) continue;
        const base = P.length / 3;
        for (const p of flat) { P.push(p[0], p[1], sg * hz); N.push(0, 0, sg); if (s.uv === 'rect') U.push(sg > 0 ? (p[0] - x0) / sx : 1 - (p[0] - x0) / sx, (p[1] - y0) / sy); else if (o.grain === 1 ? !s.grainV : s.grainV) U.push(p[1], p[0]); else U.push(p[0], p[1]); }
        for (const [i, j, k] of tris) if (sg > 0) I.push(base + i, base + j, base + k); else I.push(base + i, base + k, base + j);
      }
    }
    rings.forEach((ring, ri) => {
      const m = ring.length; let along = 0;
      const en = ring.map((p, i) => { const q = ring[(i + 1) % m], d = nrm2(q[0] - p[0], q[1] - p[1]); return [d[1], -d[0]] as P2; });
      for (let i = 0; i < m; i++) {
        const j = (i + 1) % m, p = ring[i], q = ring[j], e = en[i], pr = en[(i + m - 1) % m], nx = en[j], w = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (w < 1e-7) continue;
        const np = e[0] * pr[0] + e[1] * pr[1] > cs ? nrm2(e[0] + pr[0], e[1] + pr[1]) : e, nq = e[0] * nx[0] + e[1] * nx[1] > cs ? nrm2(e[0] + nx[0], e[1] + nx[1]) : e;
        const face = (A: P2, B: P2, za: number, zb: number, nz0: number, nz1: number, flatN: boolean): void => {
          const base = Pe.length / 3;
          for (const [pt, z, nn, nz] of [[A, za, np, nz0], [B, za, nq, nz0], [B === q ? q : B, zb, nq, nz1], [A, zb, np, nz1]] as [P2, number, P2, number][]) {
            const l = Math.hypot(nn[0], nn[1], nz) || 1; Pe.push(pt[0], pt[1], z); Ne.push(flatN ? nn[0] : nn[0] / l, flatN ? nn[1] : nn[1] / l, flatN ? 0 : nz / l);
          }
          if (s.grainV) Ue.push(za, along, za, along + w, zb, along + w, zb, along); else Ue.push(along, za, along + w, za, along + w, zb, along, zb);
          Ie.push(base, base + 1, base + 2, base, base + 2, base + 3);
        };
        face(p, q, -hz + b, hz - b, 0, 0, true);
        if (b > 0) for (const sg of [1, -1]) {
          const A = ins[ri][i], B = ins[ri][j], base = Pe.length / 3;
          Pe.push(p[0], p[1], sg * (hz - b), q[0], q[1], sg * (hz - b), B[0], B[1], sg * hz, A[0], A[1], sg * hz);
          Ne.push(np[0], np[1], 0, nq[0], nq[1], 0, 0, 0, sg, 0, 0, sg); Ue.push(along, 0, along + w, 0, along + w, b, along, b);
          if (sg > 0) Ie.push(base, base + 1, base + 2, base, base + 2, base + 3); else Ie.push(base, base + 2, base + 1, base, base + 3, base + 2);
        }
        along += w;
      }
    });
    this.at(pos, () => { if (I.length) this.mesh(s, P, N, I, U, o.tone ?? 1); this.mesh(o.edge ?? s, Pe, Ne, Ie, Ue, o.tone ?? 1); }, o.rot);
  }
  /** Parametric sheet with smooth normals. f(u, v) with u, v in 0..1; the front side is where du x dv points. */
  grid(s: Surf, nu: number, nv: number, f: (u: number, v: number) => P3, o: { double?: boolean; closedU?: boolean; uv?: (u: number, v: number) => P2; tone?: (u: number, v: number) => number; /** Pulls the normals this way: thin cloth passes light on, its folds are never as dark as those of a solid. */ lean?: P3 } = {}): void {
    if (this.dry) return;
    const P: number[] = [], U: number[] = [], I: number[] = [], C: number[] = [], W = nu + 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv; P.push(...f(u, v)); U.push(...(o.uv ? o.uv(u, v) : ([u, v] as P2))); const t = o.tone ? o.tone(u, v) : 1; C.push(t, t, t);
    }
    if (s.uv === 'm' && !o.uv) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { // arc length parametrisation
      const k = j * W + i, d = (a: number, b: number): number => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
      U[k * 2] = i ? U[(k - 1) * 2] + d(k, k - 1) : 0; U[k * 2 + 1] = j ? U[(k - W) * 2 + 1] + d(k, k - W) : 0;
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i; I.push(a, a + 1, a + W + 1, a, a + W + 1, a + W); }
    const N = smoothNormals(P, I);
    if (o.closedU) for (let j = 0; j <= nv; j++) { const a = j * W, b = a + nu; for (let k = 0; k < 3; k++) { const m = N[a * 3 + k] + N[b * 3 + k]; N[a * 3 + k] = N[b * 3 + k] = m; } }
    if (o.lean) for (let i = 0; i < N.length; i += 3) { const x = N[i] + o.lean[0], y = N[i + 1] + o.lean[1], z = N[i + 2] + o.lean[2], l = Math.hypot(x, y, z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l; }
    this.mesh(s, P, N, I, U, 1, C);
    if (o.double) this.mesh(s, P, N.map((x) => -x), flip(I), U, 1, C);
  }
  /** Upholstery: a box that is puffed up between the seams. */
  cushion(s: Surf, size: P3, pos: P3, o: { rot?: P3; puff?: number; round?: number; n?: number; c?: SurfaceMaterial; sag?: number; seam?: Surf } = {}): void {
    if (this.dry) return;
    const puff = o.puff ?? 0.25, thin = size.indexOf(Math.min(...size)), H = size.map((v) => v / 2) as P3, R = Math.min(o.round ?? 0.45, 0.499) * size[thin], A = (thin + 1) % 3, B = (thin + 2) % 3;
    const step = (Math.max(...size) - 2 * R) / Math.max(1, (o.n ?? 8) - 3), P: number[] = [], I: number[] = [], U: number[] = [], M = new Map<string, number>(), k0 = this.rng() * 10;
    // Two cells for the edge rounding of each face (the split at tan 22.5 deg makes the arc even), the rest evenly.
    const cuts = H.map((h) => { const i = h - R, m = Math.max(1, Math.round((2 * i) / step)), t = [0.414 * R, R]; return [...t.map((v) => -i - v).reverse(), ...Array.from({ length: m + 1 }, (_, k) => -i + (2 * i * k) / m), ...t.map((v) => i + v)]; });
    const vert = (p: P3, u: number, v: number, face: number): number => {
      const key = `${face}|${u.toFixed(5)}|${v.toFixed(5)}`, hit = M.get(key); if (hit !== undefined) return hit;
      const q = p.map((x, i) => Math.max(R - H[i], Math.min(H[i] - R, x))) as P3, l = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) || 1, r = q.map((x, i) => x + ((p[i] - x) / l) * R) as P3;
      const a = r[A] / H[A], c = r[B] / H[B], crown = (1 - a * a) * (1 - c * c), wob = 0.0022 * Math.sin(r[0] * 13 + k0) * Math.cos(r[2] * 11 + r[1] * 9 + k0 * 1.7);
      r[thin] = r[thin] * (1 - puff * (1 - (1 - a ** 4) * (1 - c ** 4))) * (1 + 0.35 * puff * crown) + wob;
      if (o.sag && r[1] > 0) r[1] -= o.sag * crown;
      const id = P.length / 3; P.push(...r); U.push(u, v); M.set(key, id); return id;
    };
    for (let f = 0; f < 6; f++) {
      const ax = f >> 1, i1 = (ax + 1) % 3, i2 = (ax + 2) % 3, C1 = cuts[i1], C2 = cuts[i2];
      const c = (i: number, j: number): number => { const p: P3 = [0, 0, 0]; p[ax] = f % 2 ? H[ax] : -H[ax]; p[i1] = C1[i]; p[i2] = C2[j]; return vert(p, C1[i], C2[j], f); };
      for (let j = 0; j + 1 < C2.length; j++) for (let i = 0; i + 1 < C1.length; i++) { const p = c(i, j), q = c(i + 1, j), r = c(i + 1, j + 1), t = c(i, j + 1); if (f % 2) I.push(p, q, r, p, r, t); else I.push(p, r, q, p, t, r); }
    }
    this.at(pos, () => {
      this.mesh(s, P, weldNormals(P, I), I, U);
      if (o.seam) { const loop: P3[] = []; for (const [sa, sb, from] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) for (const d of [0, 30, 60, 90]) { const w = ((from + d) * Math.PI) / 180, p: P3 = [0, 0, 0]; p[A] = sa * (H[A] - R) + Math.cos(w) * (R + 0.001); p[B] = sb * (H[B] - R) + Math.sin(w) * (R + 0.001); loop.push(p); } this.tube(o.seam, loop, 0.0032, { seg: 5, closed: true }); }
    }, o.rot);
    if (o.c) this.cbox(o.c, size, pos, o.rot);
  }

  // ── models
  /** Places a manifest model with its LODs. The model is scaled uniformly; `fit` scales it to a size along one axis. */
  model(id: string, pos: P3, o: { rot?: P3; scale?: number; fit?: { axis: 0 | 1 | 2; size: number }; c?: SurfaceMaterial | 'hull'; cut?: number; cullAt?: number; cast?: boolean; center?: boolean; /** Back plane of the model at pos.z instead of its middle. */ back?: boolean } = {}): THREE.Box3 {
    const m = this.ctx.model(id), size = m.bounds.getSize(new THREE.Vector3());
    const k = o.fit ? o.fit.size / Math.max(1e-3, size.getComponent(o.fit.axis)) : o.scale ?? 1;
    const c = m.bounds.getCenter(new THREE.Vector3());
    const base = new THREE.Matrix4().makeTranslation(o.center === false ? 0 : -c.x, -m.bounds.min.y, o.back ? -m.bounds.min.z : o.center === false ? 0 : -c.z);
    const mat = this.M.clone().multiply(xform(pos, o.rot, k)).multiply(base), first = Math.min(o.cut ?? 0, m.lods.length - 1);
    for (let i = first; i < m.lods.length; i++) {
      const near = i === first ? 0 : m.lods[i].distance * k, far = i + 1 < m.lods.length ? m.lods[i + 1].distance * k : o.cullAt ?? 1e9;
      const lo = Math.max(near, this.R?.[0] ?? 0), hi = Math.min(far, this.R?.[1] ?? 1e9);
      if (lo >= hi) continue;
      for (const p of m.lods[i].parts) this.extra.push({ geometry: p.geometry, material: p.material, matrix: mat.clone().multiply(p.matrix), castShadow: o.cast ?? true, receiveShadow: true, node: this.N, ...(lo > 0 || hi < 1e8 ? { range: [lo, hi] as [number, number] } : {}) });
    }
    const box = m.bounds.clone().applyMatrix4(xform(pos, o.rot, k).multiply(base));
    if (o.c && !this.noCollide) {
      if (m.collider && o.c !== 'hull') this.colliders.push({ shape: 'mesh', geometry: m.collider, matrix: mat, material: o.c, ...(this.N !== undefined ? { node: this.N } : {}) });
      else this.cboxM(o.c === 'hull' ? 'default' : o.c, [size.x * k, size.y * k, size.z * k], this.M.clone().multiply(xform([pos[0], pos[1], pos[2]], o.rot)).multiply(new THREE.Matrix4().makeTranslation(0, (size.y * k) / 2, o.back ? (size.z * k) / 2 : 0)));
    }
    return box;
  }

  /**
   * A scanned model, or the procedural piece while the asset is not there. The context answers a missing model with a one metre box, which
   * must never stand in a room.
   */
  prop(id: string, pos: P3, o: Parameters<Build['model']>[2] = {}, fallback?: () => void): boolean {
    const m = this.ctx.model(id);
    if (this.dry || m.lods.length === 0 || (m.lods.length === 1 && m.lods[0].parts[0]?.geometry instanceof THREE.BoxGeometry)) { fallback?.(); return false; }
    this.model(id, pos, { cullAt: 45, ...o });
    return true;
  }

  // ── colliders
  private cboxM(material: SurfaceMaterial, size: P3, m: THREE.Matrix4): void {
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s);
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    this.colliders.push({ shape: 'box', pos: [p.x, p.y, p.z], half: [Math.abs(size[0] * s.x) / 2, Math.abs(size[1] * s.y) / 2, Math.abs(size[2] * s.z) / 2], ...rotOf(e), material, ...(this.N !== undefined ? { node: this.N } : {}) });
  }
  cbox(material: SurfaceMaterial, size: P3, pos: P3, rot?: P3): void { if (!this.noCollide) this.cboxM(material, size, this.M.clone().multiply(xform(pos, rot))); }
  ccyl(material: SurfaceMaterial, r: number, h: number, pos: P3, rot?: P3): void {
    if (this.noCollide) return;
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); this.M.clone().multiply(xform(pos, rot)).decompose(p, q, s);
    this.colliders.push({ shape: 'cylinder', pos: [p.x, p.y, p.z], r: r * Math.abs(s.x), h: h * Math.abs(s.y), ...rotOf(new THREE.Euler().setFromQuaternion(q, 'YXZ')), material, ...(this.N !== undefined ? { node: this.N } : {}) });
  }
  /** Thin box along a segment: rails, cables, beams. */
  cbar(material: SurfaceMaterial, a: P3, b: P3, r: number): void {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length(); if (l < 1e-4 || this.noCollide) return;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
    this.cboxM(material, [r * 2, r * 2, l], this.M.clone().multiply(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1))));
  }
  /** Collision mesh from triangles built with a throw-away builder, in the current frame. */
  cmesh(material: SurfaceMaterial, fn: (b: Build) => void): void {
    if (this.dry) return;
    if (this.noCollide) return;
    const t = new Build(this.ctx, 1); t.push(this.M); fn(t);
    const g = t.merged(); if (g) this.colliders.push({ shape: 'mesh', geometry: g, material, ...(this.N !== undefined ? { node: this.N } : {}) });
  }
  /** All triangles as one position-only geometry. */
  merged(): THREE.BufferGeometry | null {
    const pos: number[] = [], idx: number[] = [];
    for (const b of this.buckets.values()) { const base = pos.length / 3; for (const v of b.pos) pos.push(v); for (const i of b.idx) idx.push(i + base); }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(new THREE.BufferAttribute(pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1)); return g;
  }

  light(l: PrefabLight): void {
    const p = new THREE.Vector3(...l.pos).applyMatrix4(this.M), d = l.dir ? new THREE.Vector3(...l.dir).transformDirection(this.M) : undefined;
    this.lights.push({ ...l, pos: [p.x, p.y, p.z], ...(d ? { dir: [d.x, d.y, d.z] as P3 } : {}) });
  }
  /** Gate opening centred at pos, flown along local -Z of the given rotation. */
  opening(pos: P3, size: P2, rot: P3 = [0, 0, 0]): void {
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); this.M.clone().multiply(xform(pos, rot)).decompose(p, q, s);
    this.openings.push({ pos: [p.x, p.y, p.z], ...rotOf(new THREE.Euler().setFromQuaternion(q, 'YXZ')), size });
  }
  /** Adds a ready part (custom attributes). The matrix of the current frame is applied. */
  part(p: PrefabPart): void { if (!this.dry) this.extra.push({ castShadow: this.cast, receiveShadow: true, range: this.R, node: this.N, ...p, matrix: this.M.clone().multiply(p.matrix ?? new THREE.Matrix4()) }); }

  result(): PrefabResult {
    const parts: PrefabPart[] = [], bounds = new THREE.Box3();
    for (const b of this.buckets.values()) {
      if (!b.idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.pos), 3));
      const n = new Int8Array(b.nor.length); for (let i = 0; i < n.length; i++) n[i] = Math.round(b.nor[i] * 127);
      g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true));
      if (b.surf.uv !== 'none') g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b.uv), 2));
      if (b.surf.vc) { const c = new Uint8Array(b.col.length); for (let i = 0; i < c.length; i++) c[i] = Math.max(0, Math.min(255, Math.round(b.col[i] * 255))); g.setAttribute('color', new THREE.BufferAttribute(c, 3, true)); }
      if (b.wear) { // the third component marks the attribute as present
        const n4 = b.pos.length / 3, w = new Uint8Array(n4 * 4); for (let i = 0; i < n4; i++) { w[i * 4] = Math.round(THREE.MathUtils.clamp(b.wear[i * 2], 0, 1) * 255); w[i * 4 + 1] = Math.round(THREE.MathUtils.clamp(b.wear[i * 2 + 1], 0, 1) * 255); w[i * 4 + 2] = 128; }
        g.setAttribute('aWear', new THREE.BufferAttribute(w, 4, true));
      }
      g.setIndex(new THREE.BufferAttribute(b.pos.length / 3 > 65535 ? new Uint32Array(b.idx) : new Uint16Array(b.idx), 1));
      g.computeBoundingBox(); g.computeBoundingSphere();
      if (b.node === undefined) bounds.union(g.boundingBox!);
      parts.push({ geometry: g, material: b.surf.material, castShadow: b.cast, receiveShadow: true, ...(b.range ? { range: b.range } : {}), ...(b.node !== undefined ? { node: b.node } : {}) });
    }
    for (const p of this.extra) {
      if (!p.geometry.boundingBox) p.geometry.computeBoundingBox();
      if (p.node === undefined && p.material.name !== 'light-beam') bounds.union(p.geometry.boundingBox!.clone().applyMatrix4(p.matrix ?? new THREE.Matrix4()));
      parts.push(p);
    }
    if (this.nodes.length) for (const p of parts) if (p.node !== undefined && p.material.name !== 'light-beam') {
      const m = new THREE.Matrix4(), g = p.geometry.boundingBox!;
      for (let i = 0; i < 16; i++) { this.nodes[p.node].animate(i * 3.7, m); bounds.union(g.clone().applyMatrix4(p.matrix ?? new THREE.Matrix4()).applyMatrix4(m)); }
    }
    return { parts, colliders: this.colliders, bounds, ...(this.openings.length ? { openings: this.openings } : {}), ...(this.lights.length ? { lights: this.lights } : {}), ...(this.nodes.length ? { nodes: this.nodes } : {}) };
  }
}

/**
 * Some photographed sets are much darker than the real surface (white plaster reflects 60 to 80 % of the light, its texture 25 %), others have a
 * colour cast (concrete that is green, slate that is yellow). Vertex colours cannot brighten, so these sets get a copy of the world material
 * with a factor per channel. One factor per set: no extra draw calls.
 */
const GAIN: Record<string, number | P3> = {
  white_plaster_02: [2.35, 2.4, 2.6], beige_wall_001: 1.7, worn_cracked_plaster: [2.3, 2.8, 4.2], concrete_wall_001: 1.45, concrete_wall_008: [1.4, 1.47, 1.95], concrete_slab_wall: 1.2, concrete_pavers: [2.07, 2.2, 2.55], brick_pavement_02: [2.05, 2.1, 2.2],
  concrete_floor_worn_001: 1.7, red_brick: 1.15, painted_worn_brick: [1.7, 1.8, 2.5], dirty_carpet: 2.4, worn_asphalt: [1.35, 2, 2.55], asphalt_02: [0.68, 0.65, 0.75], roof_slates_02: [0.46, 0.54, 0.76], clay_roof_tiles_02: [0.85, 1.2, 1.6],
  wood_floor_deck: [1, 2.4, 4.5], bark_willow: 2.6, rock_wall_08: 2.3, weathered_planks: 1.9, wood_planks_grey: 2.1, plywood: [1.5, 1.8, 2.6], wood_table_001: [2, 3, 4], brick_wall_10: 1.5,
};
const brighter = new WeakMap<PrefabContext, Map<string, THREE.MeshStandardMaterial>>();
function exposed(ctx: PrefabContext, id: string, opts: MaterialOpts): THREE.Material {
  const base = ctx.material(id, opts), gain = GAIN[id];
  if (!gain) return base;
  let all = brighter.get(ctx); if (!all) brighter.set(ctx, (all = new Map()));
  let m = all.get(base.uuid); if (!m) { m = base.clone(); if (typeof gain === 'number') m.color.multiplyScalar(gain); else m.color.multiply(new THREE.Color(...gain)); all.set(base.uuid, m); }
  return m;
}

const DRY: Surf = { id: 'dry', material: new THREE.MeshBasicMaterial(), uv: 'none', vc: false, tone: [1, 1, 1] };
const BOX_FLAT: number[] = (() => { // two triangles per face, order x X y Y z Z
  const out: number[] = [];
  for (let a = 0; a < 3; a++) for (const hi of [0, 1]) {
    const w = 1 << a, u = 1 << ((a + 1) % 3), v = 1 << ((a + 2) % 3), s = hi ? w : 0, q = [s, s | u, s | u | v, s | v].map((c) => c * 3 + a);
    if (hi) out.push(q[0], q[1], q[2], q[0], q[2], q[3]); else out.push(q[0], q[2], q[1], q[0], q[3], q[2]);
  }
  return out;
})();

/** Poly Haven sets whose grain or board direction runs along the v axis of the texture. */
const GRAIN_V = new Set<string>(['plywood', 'oak_veneer_01', 'black_walnut_veneer_01', 'wood_table_001', 'raw_plank_wall', 'weathered_planks', 'wood_planks_grey']);

function rotOf(e: THREE.Euler): { rot?: P3 } { const r: P3 = [e.x / D, e.y / D, e.z / D]; return Math.abs(r[0]) + Math.abs(r[1]) + Math.abs(r[2]) < 1e-4 ? {} : { rot: r }; }
function nrm2(x: number, y: number): P2 { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; }
function flip(I: number[]): number[] { const o: number[] = []; for (let i = 0; i < I.length; i += 3) o.push(I[i], I[i + 2], I[i + 1]); return o; }
function orient(P: number[], N: number[], I: number[]): number[] {
  let sum = 0;
  for (let i = 0; i < Math.min(I.length, 600); i += 3) {
    const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    sum += Math.sign((uy * vz - uz * vy) * N[a] + (uz * vx - ux * vz) * N[a + 1] + (ux * vy - uy * vx) * N[a + 2]);
  }
  return sum < 0 ? flip(I) : I;
}
export function smoothNormals(P: number[], I: number[]): number[] {
  const N = new Array<number>(P.length).fill(0);
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const k of [a, b, c]) { N[k] += n[0]; N[k + 1] += n[1]; N[k + 2] += n[2]; }
  }
  return N;
}
function weldNormals(P: number[], I: number[]): number[] {
  const N = smoothNormals(P, I), m = new Map<string, number[]>();
  for (let i = 0; i < P.length; i += 3) { const k = `${P[i].toFixed(4)},${P[i + 1].toFixed(4)},${P[i + 2].toFixed(4)}`; const l = m.get(k); if (l) l.push(i); else m.set(k, [i]); }
  for (const l of m.values()) if (l.length > 1) for (let c = 0; c < 3; c++) { let t = 0; for (const i of l) t += N[i + c]; for (const i of l) N[i + c] = t; }
  return N;
}
/** Rounds the corners of a poly line with arcs of `r`. */
export function rounded(pts: P3[], r: number, n = 4, closed = false): P3[] {
  const out: P3[] = [], m = pts.length;
  for (let i = 0; i < m; i++) {
    if (!closed && (i === 0 || i === m - 1)) { out.push(pts[i]); continue; }
    const p = new THREE.Vector3(...pts[i]), a = new THREE.Vector3(...pts[(i + m - 1) % m]).sub(p), b = new THREE.Vector3(...pts[(i + 1) % m]).sub(p), k = Math.min(r, a.length() * 0.49, b.length() * 0.49);
    a.normalize().multiplyScalar(k).add(p); b.normalize().multiplyScalar(k).add(p);
    for (let j = 0; j <= n; j++) { const t = j / n, q = a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(b, t * t); out.push([q.x, q.y, q.z]); }
  }
  return out;
}
export function arcPts(cx: number, cy: number, r: number, a0: number, a1: number, n: number): P2[] { const o: P2[] = []; for (let i = 0; i <= n; i++) { const a = (a0 + ((a1 - a0) * i) / n) * D; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; }
export const num = (p: Record<string, number | string | boolean>, k: string, d: number): number => { const v = Number(p[k] ?? d); return Number.isFinite(v) ? v : d; };
export const str = (p: Record<string, number | string | boolean>, k: string, d: string): string => String(p[k] ?? d);
export const flag = (p: Record<string, number | string | boolean>, k: string, d: boolean): boolean => (p[k] === undefined ? d : p[k] === true || p[k] === 'true' || p[k] === 1);
export const pick = <T>(rng: () => number, a: readonly T[]): T => a[Math.min(a.length - 1, Math.floor(rng() * a.length))];
