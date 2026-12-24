// Wood and foliage of one plant before it becomes triangles: tapered branch chains plus twig cards that hang on them.
import { Rng, clamp, lerp } from './rand';

export type V3 = [number, number, number];
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** Any unit vector perpendicular to d, turned by `roll` around it. */
export function side(d: V3, roll: number): V3 {
  const ref: V3 = Math.abs(d[1]) < 0.94 ? [0, 1, 0] : [1, 0, 0];
  const s = norm(cross(d, ref));
  const u = cross(s, d);
  const c = Math.cos(roll), n = Math.sin(roll);
  return [s[0] * c + u[0] * n, s[1] * c + u[1] * n, s[2] * c + u[2] * n];
}

export interface Chain {
  pts: V3[];
  r: number[];
  level: number;
  parent: number;
  /** Wind: all wood of one main limb shares a phase, the weight grows with the distance from the trunk. */
  phase: number;
  bend: number[];
  /** Length of path from the root up to the first point, for bark texture continuity. */
  start: number;
}
export interface Card {
  pos: V3;
  /** Direction from stem to tip and the side vector of the card, both unit. */
  dir: V3;
  side: V3;
  size: number;
  /** Cell of the species' twig atlas. */
  cell: number;
  phase: number;
  bend: number;
  /** Lower is more important: the reduced LODs keep the first part of the list. */
  rank: number;
}

export interface Sample { pos: V3; dir: V3; r: number; bend: number; phase: number; dist: number }

export interface BranchSpec {
  dir: V3;
  length: number;
  r0: number;
  r1: number;
  segments: number;
  /** Random direction change per metre, radians. */
  gnarl?: number;
  /** Constant pull per metre: + up, - down. */
  tropism?: number;
  /** Pull along the branch as a function of t, replaces tropism. */
  pull?: (t: number) => number;
  /** Exponent of the taper, 1 linear. */
  taper?: number;
}

export class Plant {
  readonly chains: Chain[] = [];
  readonly cards: Card[] = [];
  /** Metres of branch after which the wind reaches the full amplitude. */
  flexLength = 3;
  constructor(readonly rng: Rng) {}

  /** Adds a chain that starts at `at` on its parent; -1 grows from the ground. */
  branch(parent: number, t: number, s: BranchSpec, origin: V3 = [0, 0, 0]): number {
    const rng = this.rng;
    const from = parent >= 0 ? this.at(parent, t) : { pos: origin, dir: s.dir, r: s.r0, bend: 0, phase: 0, dist: 0 };
    const level = parent >= 0 ? this.chains[parent]!.level + 1 : 0;
    const step = s.length / s.segments;
    const pts: V3[] = [from.pos], r: number[] = [Math.min(s.r0, from.r * 0.92 || s.r0)], bend = [from.bend];
    if (parent < 0) r[0] = s.r0;
    let d = norm(s.dir);
    const g = (s.gnarl ?? 0) * step;
    // slow wander instead of white noise: branches bend, they do not zigzag
    let wander: V3 = [rng.gauss(), rng.gauss(), rng.gauss()];
    for (let i = 1; i <= s.segments; i++) {
      const u = i / s.segments;
      wander = add([wander[0] * 0.55, wander[1] * 0.55, wander[2] * 0.55], [rng.gauss(), rng.gauss(), rng.gauss()], 0.8);
      const pull = (s.pull ? s.pull(u) : s.tropism ?? 0) * step;
      d = norm([d[0] + wander[0] * g, d[1] + wander[1] * g + pull, d[2] + wander[2] * g]);
      pts.push(add(pts[i - 1]!, d, step));
      r.push(lerp(r[0]!, s.r1, Math.pow(u, s.taper ?? 1)));
      bend.push(level === 0 ? 0 : clamp(from.bend + (step * i) / this.flexLength, 0, 1));
    }
    this.chains.push({ pts, r, level, parent, phase: level === 1 ? rng.next() : from.phase, bend, start: from.dist });
    return this.chains.length - 1;
  }

  /** Point on a chain, t 0..1 by index. */
  at(chain: number, t: number): Sample {
    const c = this.chains[chain]!;
    const n = c.pts.length - 1;
    const f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), k = f - i;
    const seg = len(sub(c.pts[1]!, c.pts[0]!));
    return { pos: mix3(c.pts[i]!, c.pts[i + 1]!, k), dir: norm(sub(c.pts[i + 1]!, c.pts[i]!)), r: lerp(c.r[i]!, c.r[i + 1]!, k), bend: lerp(c.bend[i]!, c.bend[i + 1]!, k), phase: c.phase, dist: c.start + f * seg };
  }

  card(at: Sample, dir: V3, sideHint: V3, size: number, cell: number): void {
    const d = norm(dir);
    let s = sub(sideHint, [d[0] * dot(sideHint, d), d[1] * dot(sideHint, d), d[2] * dot(sideHint, d)]);
    s = len(s) < 1e-3 ? side(d, 0) : norm(s);
    this.cards.push({ pos: at.pos, dir: d, side: s, size, cell, phase: at.phase, bend: at.bend, rank: this.rng.next() });
  }

  get height(): number { return Math.max(...this.chains.map((c) => Math.max(...c.pts.map((p) => p[1]))), ...this.cards.map((c) => c.pos[1] + Math.max(0, c.dir[1]) * c.size)); }
}

// ───────────────────────────── Space colonisation

export interface ColonizeSpec {
  /** Points that the twigs try to reach. */
  targets: V3[];
  /** Step of growth, radius of attraction and radius at which a target counts as reached, metres. */
  step: number;
  reach: number;
  kill: number;
  /** Existing wood the crown grows out of, with its trunk radius left to the pipe model. */
  stem: V3[];
  up?: number;
  gnarl?: number;
  /** Radius of the outermost twigs and exponent of the pipe model (2 = area preserving). */
  tip: number;
  pipe: number;
  /** Radius of the stem at the ground. Everything in between is stretched so that forks still look right. */
  trunk?: number;
  maxNodes?: number;
}

/**
 * Grows a crown towards target points (Runions et al. 2007). The result is a set of chains: at each fork the thicker branch goes on, the
 * others start new chains. Radii follow the pipe model, so trunk and limbs always carry what is above them.
 */
export function colonize(plant: Plant, s: ColonizeSpec): void {
  const rng = plant.rng;
  const pos: V3[] = [], parent: number[] = [], dirs: V3[] = [];
  const addNode = (p: V3, par: number, d: V3): number => { pos.push(p); parent.push(par); dirs.push(d); return pos.length - 1; };
  for (let i = 0; i < s.stem.length; i++) addNode(s.stem[i]!, i - 1, norm(sub(s.stem[Math.min(i + 1, s.stem.length - 1)]!, s.stem[Math.max(0, i - 1)]!)));
  const targets = s.targets.slice();
  const nearest = new Int32Array(targets.length).fill(-1);
  const dist = new Float32Array(targets.length).fill(Infinity);
  let alive = targets.length, from = 0;
  const max = s.maxNodes ?? 1600;
  for (let iter = 0; iter < 200 && alive > 0 && pos.length < max; iter++) {
    // only new nodes can be closer than what is known
    for (let t = 0; t < targets.length; t++) {
      if (dist[t]! < 0) continue;
      const a = targets[t]!;
      for (let n = from; n < pos.length; n++) {
        const p = pos[n]!;
        const d = Math.hypot(a[0] - p[0], a[1] - p[1], a[2] - p[2]);
        if (d < dist[t]!) { dist[t] = d; nearest[t] = n; }
      }
      if (dist[t]! < s.kill) { dist[t] = -1; alive--; }
    }
    from = pos.length;
    const pull = new Map<number, V3>();
    for (let t = 0; t < targets.length; t++) {
      if (dist[t]! < 0 || dist[t]! > s.reach) continue;
      const n = nearest[t]!;
      const d = norm(sub(targets[t]!, pos[n]!));
      const v = pull.get(n);
      if (v) { v[0] += d[0]; v[1] += d[1]; v[2] += d[2]; } else pull.set(n, d);
    }
    if (!pull.size) {
      // nothing in reach: the leader grows straight towards the closest target
      let best = -1;
      for (let t = 0; t < targets.length; t++) if (dist[t]! > 0 && (best < 0 || dist[t]! < dist[best]!)) best = t;
      if (best < 0) break;
      pull.set(nearest[best]!, norm(sub(targets[best]!, pos[nearest[best]!]!)));
    }
    for (const [n, v] of pull) {
      const g = s.gnarl ?? 0.2;
      const d = norm(add(add(norm(v), dirs[n]!, 0.55), [rng.gauss() * g, (s.up ?? 0) + rng.gauss() * g, rng.gauss() * g]));
      const p = add(pos[n]!, d, s.step * rng.range(0.85, 1.15));
      // two targets on opposite sides would make a node bounce in place
      if (pos.length > from && len(sub(p, pos[pos.length - 1]!)) < s.step * 0.2) continue;
      addNode(p, n, d);
    }
    if (pos.length === from) break;
  }

  // radii from the tips down
  const kids: number[][] = pos.map(() => []);
  for (let i = 1; i < pos.length; i++) if (parent[i]! >= 0) kids[parent[i]!]!.push(i);
  const flow = new Float64Array(pos.length);
  const tip = Math.pow(s.tip, s.pipe);
  for (let i = pos.length - 1; i >= 0; i--) { if (!kids[i]!.length) flow[i] = tip; else flow[i]! += tip * 0.12; if (parent[i]! >= 0) flow[parent[i]!]! += flow[i]!; }
  const radius = Array.from(flow, (f) => Math.pow(f, 1 / s.pipe));
  if (s.trunk) {
    const k = Math.log(s.trunk / s.tip) / Math.log(radius[0]! / s.tip);
    for (let i = 0; i < radius.length; i++) radius[i] = s.tip * Math.pow(radius[i]! / s.tip, k);
  }
  // relax the zigzag of the growth steps
  for (let k = 0; k < 2; k++) for (let i = s.stem.length; i < pos.length; i++) {
    const c = kids[i]!, p = parent[i]!;
    if (c.length !== 1 || p < 0) continue;
    pos[i] = mix3(pos[i]!, mix3(pos[p]!, pos[c[0]!]!, 0.5), 0.5);
  }

  const walk = (first: number, par: number, level: number, phase: number, bend0: number, start: number): void => {
    const chain: Chain = { pts: [], r: [], level, parent: par, phase: level === 1 ? rng.next() : phase, bend: [], start };
    const id = plant.chains.push(chain) - 1;
    const branches: [number, number, number, number][] = [];
    let bend = bend0, d = start, last: V3 | null = null;
    if (parent[first]! >= 0) { const p = parent[first]!; chain.pts.push(pos[p]!); chain.r.push(Math.min(radius[first]! * 1.25, radius[p]! * 0.95)); chain.bend.push(bend); last = pos[p]!; }
    for (let n = first; ;) {
      const step = last ? len(sub(pos[n]!, last)) : 0;
      d += step;
      if (level > 0) bend = clamp(bend + step / plant.flexLength, 0, 1);
      chain.pts.push(pos[n]!); chain.r.push(radius[n]!); chain.bend.push(bend);
      last = pos[n]!;
      const c = kids[n]!;
      if (!c.length) break;
      let best = c[0]!;
      for (const k of c) if (radius[k]! > radius[best]!) best = k;
      for (const k of c) if (k !== best) branches.push([k, bend, d, 0]);
      n = best;
    }
    for (const [k, b, dd] of branches) walk(k, id, level + 1, chain.phase, b, dd);
  };
  walk(0, -1, 0, 0, 0, 0);
}

/** Random points in clumps on the shell of an ellipsoid: crowns of broad-leaved trees are cauliflowers, not balloons. */
export function clumpTargets(rng: Rng, center: V3, radii: V3, clumps: number, perClump: number, clumpRadius: number, fill: number, accept: (p: V3) => boolean = () => true): V3[] {
  const out: V3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  const inside = (p: V3): number => Math.hypot((p[0] - center[0]) / radii[0], (p[1] - center[1]) / radii[1], (p[2] - center[2]) / radii[2]);
  const turn = rng.range(0, 6.28);
  for (let i = 0; i < clumps; i++) {
    const y = 1 - (2 * (i + 0.5)) / clumps, r = Math.sqrt(1 - y * y), a = i * golden + turn;
    const k = rng.range(0.62, 0.92);
    const c: V3 = [center[0] + Math.cos(a) * r * radii[0] * k + rng.spread(0.3), center[1] + (y + rng.spread(0.12)) * radii[1] * k, center[2] + Math.sin(a) * r * radii[2] * k + rng.spread(0.3)];
    const cr = clumpRadius * rng.range(0.7, 1.25);
    for (let j = 0; j < perClump; j++) {
      const p: V3 = [c[0] + rng.gauss() * cr * 0.55, c[1] + rng.gauss() * cr * 0.42, c[2] + rng.gauss() * cr * 0.55];
      if (inside(p) < 1.15 && accept(p)) out.push(p);
    }
  }
  for (let j = 0; j < fill; j++) {
    const u = rng.spread(1), a = rng.range(0, 6.283), rr = Math.cbrt(rng.next()), s = Math.sqrt(1 - u * u);
    const p: V3 = [center[0] + Math.cos(a) * s * rr * radii[0], center[1] + u * rr * radii[1], center[2] + Math.sin(a) * s * rr * radii[2]];
    if (accept(p)) out.push(p);
  }
  return out;
}
