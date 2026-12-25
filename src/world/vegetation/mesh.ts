// Turns a Plant into triangles: bark tubes, twig cards, colliders. Also the light that reaches each leaf through the crown.
import * as THREE from 'three';
import type { ColliderDef } from '../../core/types';
import { clamp, smooth } from './rand';
import { type Card, type Chain, type Plant, type V3, add, cross, dot, len, norm, side, sub } from './skeleton';

/** Growing vertex buffers. */
class Buf {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; wind: number[] = []; extra: number[] = []; index: number[] = [];
  get count(): number { return this.pos.length / 3; }
  vertex(p: V3, n: V3, u: number, v: number, sway: number, flutter: number, phase: number, e0: number, e1: number, e2: number, e3 = 0.5): number {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2]);
    this.uv.push(u, v);
    const q = (x: number) => Math.round(clamp(x, 0, 1) * 255);
    this.wind.push(q(sway), q(flutter), q(phase), 128);
    this.extra.push(q(e0), q(e1), q(e2), q(e3));
    return this.count - 1;
  }
  tri(a: number, b: number, c: number): void { this.index.push(a, b, c); }
  geometry(extraName: string): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('aWind', new THREE.BufferAttribute(new Uint8Array(this.wind), 4, true));
    g.setAttribute(extraName, new THREE.BufferAttribute(new Uint8Array(this.extra), 4, true));
    g.setIndex(this.count > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.index), 1) : new THREE.BufferAttribute(new Uint16Array(this.index), 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

// ───────────────────────────── Light inside the crown

const DIRS: { d: V3; w: number }[] = (() => {
  const out: { d: V3; w: number }[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < 22; i++) {
    const y = 1 - (2 * (i + 0.5)) / 22, r = Math.sqrt(1 - y * y);
    // the sky is brighter than the ground
    out.push({ d: [Math.cos(i * golden) * r, y, Math.sin(i * golden) * r], w: y > 0 ? 1 : 0.32 });
  }
  return out;
})();

/** Leaf density on a grid. Answers how much of the sky a point sees and from which side most light comes. */
export class Canopy {
  private readonly d: Float32Array;
  private readonly n: [number, number, number];
  private readonly min: V3;
  private readonly cell: number;
  constructor(cards: readonly Card[], area: number, margin = 0.5) {
    const lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9];
    for (const c of cards) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, c.pos[k]! - margin); hi[k] = Math.max(hi[k]!, c.pos[k]! + margin); }
    if (!cards.length) { lo.fill(0); hi.fill(1); }
    const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    this.cell = Math.max(span / 26, 0.05);
    this.min = lo;
    this.n = [0, 1, 2].map((k) => Math.ceil((hi[k]! - lo[k]!) / this.cell) + 1) as [number, number, number];
    this.d = new Float32Array(this.n[0] * this.n[1] * this.n[2]);
    const volume = this.cell ** 3;
    for (const c of cards) {
      const a = (c.size * c.size * area) / volume / 2;
      for (const t of [0.3, 0.75]) {
        const i = this.at(add(c.pos, c.dir, c.size * t));
        if (i >= 0) this.d[i]! += a;
      }
    }
  }
  private at(p: V3): number {
    const x = Math.floor((p[0] - this.min[0]) / this.cell), y = Math.floor((p[1] - this.min[1]) / this.cell), z = Math.floor((p[2] - this.min[2]) / this.cell);
    return x < 0 || y < 0 || z < 0 || x >= this.n[0] || y >= this.n[1] || z >= this.n[2] ? -1 : (y * this.n[2] + z) * this.n[0] + x;
  }
  /** Sky visibility 0..1 and mean direction of the light that arrives. */
  light(p: V3): { sky: number; dir: V3 } {
    let sum = 0, all = 0;
    const b: V3 = [0, 0, 0];
    for (const { d, w } of DIRS) {
      let tau = 0;
      for (let k = 0; k < 14; k++) {
        const i = this.at(add(p, d, this.cell * (0.7 + k)));
        if (i < 0) break;
        tau += this.d[i]!;
        if (tau * this.cell > 12) break;
      }
      const t = Math.exp(-tau * this.cell * 0.55) * w;
      sum += t; all += w;
      b[0] += d[0] * t; b[1] += d[1] * t; b[2] += d[2] * t;
    }
    return { sky: sum / all, dir: norm(b) };
  }
}

// ───────────────────────────── Wood

/** Share of the missing sky light that is stored as dirt on wood. */
export const CROWN_SHADE = 0.78;

export interface WoodOpts {
  /** Chains thinner than this at their base are left out. */
  minRadius: number;
  /** Sides of the tube for a radius in metres. */
  sides: (r: number) => number;
  /** Keep every n-th ring. */
  skip?: number;
  /** Metres of bark in one texture repeat. */
  repeat: number;
  /** Root flare: relative widening at the ground and number of ridges. */
  flare?: number;
  ridges?: number;
  /** Extends the trunk into the ground. */
  sink?: number;
  /** Sway of the crown per squared height. */
  sway: number;
  canopy?: Canopy | null;
  /** Radius below which wood counts as a young twig, for barks that change with age. */
  young?: number;
  /** Dirt on the bark by height and radius, 0..1. */
  dirt?: (p: V3, r: number) => number;
}

/** Sway of a point: the trunk bends with the square of the height, branches add their own share. */
export const swayAt = (y: number, bend: number, k: number): number => clamp(y * y * k + bend * 0.35, 0, 1);

export function woodGeometry(plant: Plant, o: WoodOpts): THREE.BufferGeometry {
  const b = new Buf();
  for (const c of plant.chains) {
    const n = c.pts.length;
    if (n < 2 || c.r[Math.min(1, n - 1)]! < o.minRadius) continue;
    tube(b, c, o, plant.rng.next() * 6.28);
  }
  return b.geometry('aWear');
}

function tube(b: Buf, c: Chain, o: WoodOpts, roll: number): void {
  const skip = o.skip ?? 1;
  const rings: number[] = [];
  for (let i = 0; i < c.pts.length; i++) if (i % skip === 0 || i === c.pts.length - 1) { if (i && c.r[i]! < o.minRadius * 0.4) { rings.push(i); break; } rings.push(i); }
  if (rings.length < 2) rings.push(c.pts.length - 1);
  const trunk = c.level === 0;
  const baseR = c.r[0]!;
  const sides = Math.max(3, o.sides(baseR));
  const around = Math.max(1, Math.round((baseR * Math.PI * 2) / o.repeat));
  // thin wood shows a smaller piece of bark instead of a squeezed one
  const vScale = 1 / Math.max(0.12, (baseR * Math.PI * 2) / around);
  let along = c.start, prev: V3 | null = null;
  let s = side(norm(sub(c.pts[rings[1]!]!, c.pts[0]!)), roll);
  let first = -1;
  const list: { p: V3; r: number; d: V3; i: number }[] = [];
  rings.forEach((i, k) => {
    const p = c.pts[i]!;
    const d = norm(sub(c.pts[rings[Math.min(rings.length - 1, k + 1)]!]!, c.pts[rings[Math.max(0, k - 1)]!]!));
    list.push({ p, r: c.r[i]!, d, i });
  });
  if (trunk && o.sink) list.unshift({ p: add(list[0]!.p, [0, -1, 0], o.sink), r: list[0]!.r, d: [0, 1, 0], i: 0 });
  // more rings where the root flare needs them
  if (trunk && o.flare) {
    const [a, q] = [list[o.sink ? 1 : 0]!, list[o.sink ? 2 : 1]!];
    const l = len(sub(q.p, a.p));
    const extra = [0.18, 0.45].filter((h) => h < l * 0.8).map((h) => ({ p: add(a.p, norm(sub(q.p, a.p)), h), r: a.r + ((q.r - a.r) * h) / l, d: a.d, i: 0 }));
    list.splice(o.sink ? 2 : 1, 0, ...extra);
  }
  for (let k = 0; k < list.length; k++) {
    const { p, r, d, i } = list[k]!;
    if (prev) along += len(sub(p, prev));
    prev = p;
    s = norm(sub(s, [d[0] * dot(s, d), d[1] * dot(s, d), d[2] * dot(s, d)]));
    const t = cross(d, s);
    const h = p[1];
    const flare = trunk && o.flare ? o.flare * Math.exp(-Math.max(0, h) / 0.32) : 0;
    const sky = o.canopy ? o.canopy.light(p).sky : 1;
    // inside the crown it is dark: the ambient light of the engine knows nothing about leaves
    const dirt = clamp((o.dirt?.(p, r) ?? 0) + (1 - sky) * CROWN_SHADE, 0, 1);
    const bend = c.bend[i]!, young = o.young ? 1 - smooth(o.young * 0.45, o.young, r) : 0;
    const sway = swayAt(h, bend, o.sway);
    const start = b.count;
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const lobe = o.ridges ? 1 + flare * (0.5 + 0.8 * Math.max(0, Math.sin(a * o.ridges + roll))) + 0.035 * Math.sin(a * 3 + h * 1.7 + roll) : 1 + flare;
      const n: V3 = [s[0] * Math.cos(a) + t[0] * Math.sin(a), s[1] * Math.cos(a) + t[1] * Math.sin(a), s[2] * Math.cos(a) + t[2] * Math.sin(a)];
      b.vertex(add(p, n, r * lobe), flare > 0.02 ? norm([n[0], n[1] + flare * 0.6, n[2]]) : n, (j / sides) * around, along * vScale, sway, 0, c.phase * smooth(0, 0.35, bend), dirt, young, 0.5, sky);
    }
    if (first >= 0) for (let j = 0; j < sides; j++) {
      const p0 = start - (sides + 1) + j, p1 = start + j;
      b.tri(p0, p0 + 1, p1); b.tri(p0 + 1, p1 + 1, p1);
    }
    first = start;
  }
}

// ───────────────────────────── Leaves

export interface CellRect { /** uv corners, stem at the middle of the lower edge */ u0: number; v0: number; u1: number; v1: number; aspect: number; /** share of the card length below the stem point */ base: number }

export interface LeafOpts {
  cells: CellRect[];
  canopy: Canopy;
  sway: number;
  /** Share of the cards that is kept, the kept ones grow by `grow`. */
  keep: number;
  grow: number;
  /** Quads along a card. */
  segments: number;
  /** 1: this level throws no shadow of its own leaves, the shader darkens the crown instead. */
  far?: number;
  /** How far the tip sinks, in card lengths. */
  droop: number;
  /** Bends both halves up along the middle: the section of a palm leaf. */
  fold?: number;
}

export function leafGeometry(plant: Plant, o: LeafOpts): THREE.BufferGeometry {
  const b = new Buf();
  for (const c of plant.cards) {
    if (c.rank >= o.keep) continue;
    const cell = o.cells[c.cell % o.cells.length]!;
    const L = c.size * o.grow, W = L * cell.aspect;
    const flat = norm(cross(c.side, c.dir));
    const center = add(c.pos, c.dir, L * 0.5);
    const light = o.canopy.light(center);
    const up = flat[1] < 0 ? -1 : 1;
    const face: V3 = [flat[0] * up, flat[1] * up, flat[2] * up];
    const hue = (c.rank * 7.13) % 1;
    const levels = o.segments;
    const start = b.count;
    const xs = o.fold ? [-0.5, 0, 0.5] : [-0.5, 0.5];
    for (let k = 0; k <= levels; k++) {
      const v = k / levels;
      const along = v - cell.base;
      const sink = o.droop * v * v * L * (1 - 0.6 * Math.abs(c.dir[1]));
      const mid = add(add(c.pos, c.dir, along * L), [0, -1, 0], sink);
      for (const x of xs) {
        const p = add(add(mid, c.side, x * W * (o.fold ? 1 - 0.3 * o.fold : 1)), face, Math.abs(x) * W * (o.fold ?? 0));
        // the crown is lit like a volume: every corner leans away from the centre of its card a little
        const n = norm(add(add(light.dir, face, 0.35), sub(p, center), 0.55 / L));
        b.vertex(p, n, cell.u0 + (cell.u1 - cell.u0) * (x + 0.5), cell.v0 + (cell.v1 - cell.v0) * v, swayAt(p[1], c.bend, o.sway), 0.25 + 0.75 * v, c.phase, light.sky, hue, 0.5, o.far ?? 0);
      }
    }
    const w = xs.length;
    for (let k = 0; k < levels; k++) for (let j = 0; j + 1 < w; j++) { const i = start + k * w + j; b.tri(i, i + 1, i + w + 1); b.tri(i, i + w + 1, i + w); }
  }
  return b.geometry('aLeaf');
}

// ───────────────────────────── Colliders

/** Low poly hull of trunk and strong branches, never further than `slack` metres (and a fifth of the radius) from the picture. Fewer triangles than cylinders per segment, which counts with thousands of trees. */
export function woodCollider(plant: Plant, minRadius: number, slack: number): ColliderDef[] {
  const pos: number[] = [], index: number[] = [];
  for (const c of plant.chains) {
    if (c.r[Math.min(1, c.r.length - 1)]! < minRadius) continue;
    const n = c.r[0]! > 0.12 ? 6 : c.r[0]! > 0.05 ? 4 : 3;
    let end = 1;
    while (end < c.pts.length - 1 && c.r[end + 1]! >= minRadius * 0.7) end++;
    const keep = new Set([0, end]);
    // Douglas and Peucker on the line and on its thickness
    const split = (a: number, b: number): void => {
      const A = c.pts[a]!, ab = sub(c.pts[b]!, A), l2 = Math.max(dot(ab, ab), 1e-9);
      let worst = 1, at = -1;
      for (let i = a + 1; i < b; i++) {
        const ap = sub(c.pts[i]!, A), t = Math.min(1, Math.max(0, dot(ap, ab) / l2));
        const off = len(sub(ap, [ab[0] * t, ab[1] * t, ab[2] * t])) + Math.abs(c.r[a]! + (c.r[b]! - c.r[a]!) * t - c.r[i]!);
        const e = off / Math.max(slack, c.r[i]! * 0.2);
        if (e > worst) { worst = e; at = i; }
      }
      if (at > 0) { keep.add(at); split(a, at); split(at, b); }
    };
    split(0, end);
    let last = -1, s: V3 | null = null;
    for (const i of [...keep].sort((x, y) => x - y)) {
      const p = c.pts[i]!, d = norm(sub(c.pts[Math.min(i + 1, c.pts.length - 1)]!, c.pts[Math.max(0, i - 1)]!));
      // the ring is carried along the branch without a twist
      s = s ? norm(add(s, d, -dot(s, d))) : side(d, 0);
      const t = cross(d, s), base = pos.length / 3;
      const r = c.r[i]! * 1.06, y0 = c.level === 0 && i === 0 ? -0.4 : 0;
      for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r; pos.push(p[0] + s[0] * x + t[0] * y, p[1] + s[1] * x + t[1] * y + y0, p[2] + s[2] * x + t[2] * y); }
      if (last >= 0) for (let j = 0; j < n; j++) { const q = (j + 1) % n; index.push(last + j, last + q, base + j, last + q, base + q, base + j); }
      last = base;
    }
  }
  if (!index.length) return [];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  return [{ shape: 'mesh', geometry: g, material: 'wood' }];
}
