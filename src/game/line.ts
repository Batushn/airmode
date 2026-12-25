// Racing line: a smooth path through the gates of a course and the speed a given craft can carry along it.
// Used by the bot, by the guide line and by map previews.
import { Vector3 } from 'three';
import type { ResolvedGate, Vec3 } from '../core/types';
import { clamp } from './maths';

/** What the craft can do. Specific forces in m/s2, thrust includes the part that carries the weight. */
export interface CraftLimits {
  thrust: number;
  vmax: number;
  /** Quadratic drag, 1/m: deceleration = drag * v^2 */
  drag: number;
  /** Drag of the turning rotors, 1/s: deceleration = rotorDrag * v */
  rotorDrag?: number;
  /** Thrust that is left at speed: full - unload * v. The propellers run out of pitch. */
  full?: number;
  unload?: number;
  /** Share of the thrust planned for braking. */
  brake?: number;
  /** Fastest turn of the thrust vector, rad/s */
  turn: number;
  /** Sideways acceleration allowed in a gate per metre of free room around the craft, 1/s2. Hard cornering is where a craft leaves its line. */
  gateCare?: number;
  g?: number;
}

export interface LineSpec {
  gates: ResolvedGate[];
  circuit: boolean;
  /** Gate passes from start to finish, see `passCount`. */
  passes: number;
  /** Start block: the line begins here and climbs away. Without it the line begins at the first gate. */
  start?: { pos: Vector3; dir: Vector3 };
  /** Points between the gates, e.g. CourseDef.line. */
  via?: Vec3[];
  limits: CraftLimits;
  /** Room around the craft, metres. */
  radius: number;
  /** Is the straight way between two points free? */
  clear?: (a: Vector3, b: Vector3) => boolean;
  /** How much the line may lean on the edges of the openings, 0 centre .. 1 up to the margin. */
  cut?: number;
}

/** Points at equal distances. All arrays have 3 values per point except `s`. */
export interface LinePath {
  n: number;
  ds: number;
  length: number;
  pos: Float32Array;
  tan: Float32Array;
  /** Curvature vector (1/m), points to the centre of the turn. */
  curv: Float32Array;
  /** Distance along the line of every gate pass. */
  gateS: number[];
  /** Free room between the craft and the frame at every gate pass, metres. */
  gateRoom: number[];
  /** True when the check with `clear` still finds something in the way. */
  blocked: boolean;
}

interface Node {
  base: Vector3; dir: Vector3; right: Vector3; up: Vector3;
  /** Free range of the crossing point inside the opening. */
  w: number; h: number;
  gate: boolean; fixed: boolean;
  /** Radius around the centre of a gate that the line must not cross backwards. */
  frame: number;
  /** yaw, pitch of the tangent, tangent lengths before and after, offset in the opening */
  x: Float64Array;
  p: Vector3; t: Vector3;
}

const UP = new Vector3(0, 1, 0);
const G = 9.80665;
const LIMIT_YAW = 0.7;

function node(base: Vector3, dir: Vector3, gate: ResolvedGate | null, margin: number, cut: number, fixed = false): Node {
  const d = dir.clone().normalize();
  const right = new Vector3();
  const up = new Vector3();
  if (gate) { right.setFromMatrixColumn(gate.matrix, 0); up.setFromMatrixColumn(gate.matrix, 1); if (right.clone().cross(up).dot(d) > 0) right.negate(); }
  else {
    right.crossVectors(d, UP);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    up.crossVectors(right, d);
  }
  const n: Node = {
    base: base.clone(), dir: d, right, up, gate: !!gate, fixed, frame: gate ? Math.max(gate.size[0], gate.size[1]) / 2 + 2 * margin : 0,
    w: gate ? Math.max(0, gate.size[0] / 2 - margin) * cut : 0, h: gate ? Math.max(0, gate.size[1] / 2 - margin) * cut : 0,
    x: new Float64Array([0, 0, 1, 1, 0, 0]), p: new Vector3(), t: new Vector3(),
  };
  place(n);
  return n;
}
function place(n: Node): void {
  const [yaw, pitch, , , u, v] = n.x;
  n.p.copy(n.base).addScaledVector(n.right, u * n.w).addScaledVector(n.up, v * n.h);
  const c = Math.cos(pitch);
  n.t.copy(n.dir).multiplyScalar(Math.cos(yaw) * c).addScaledVector(n.right, Math.sin(yaw) * c).addScaledVector(n.up, Math.sin(pitch));
}

const d1 = new Vector3();
const d2 = new Vector3();
const tmp = new Vector3();
const tmp2 = new Vector3();
/** Hermite segment and its derivatives at t. */
function curve(a: Node, b: Node, t: number, out: Vector3, first?: Vector3, second?: Vector3): number {
  const D = a.p.distanceTo(b.p);
  const ka = a.x[3] * D;
  const kb = b.x[2] * D;
  const t2 = t * t;
  const t3 = t2 * t;
  out.set(0, 0, 0).addScaledVector(a.p, 2 * t3 - 3 * t2 + 1).addScaledVector(a.t, (t3 - 2 * t2 + t) * ka).addScaledVector(b.p, 3 * t2 - 2 * t3).addScaledVector(b.t, (t3 - t2) * kb);
  first?.set(0, 0, 0).addScaledVector(a.p, 6 * t2 - 6 * t).addScaledVector(a.t, (3 * t2 - 4 * t + 1) * ka).addScaledVector(b.p, 6 * t - 6 * t2).addScaledVector(b.t, (3 * t2 - 2 * t) * kb);
  second?.set(0, 0, 0).addScaledVector(a.p, 12 * t - 6).addScaledVector(a.t, (6 * t - 4) * ka).addScaledVector(b.p, 6 - 12 * t).addScaledVector(b.t, (6 * t - 2) * kb);
  return D;
}

/** Fastest speed at which the thrust can still bend the flight path that much. kx.. is the curvature vector, tx.. the direction. */
function cornerSpeed2(kx: number, ky: number, kz: number, ty: number, l: CraftLimits): number {
  const g = l.g ?? G;
  const a = kx * kx + ky * ky + kz * kz + l.drag * l.drag;
  const b = g * (ky + l.drag * ty);
  const c = l.thrust * l.thrust - g * g;
  return Math.min(l.vmax * l.vmax, (Math.sqrt(Math.max(0, b * b + a * Math.max(0.01, c))) - b) / Math.max(a, 1e-9));
}

/** Price of flying from `from` to `to` through the frame of gate `n` against its direction, as a hairpin right at the gate would do. */
function backwards(n: Node, from: Vector3, to: Vector3): number {
  const a = side0.copy(from).sub(n.base).dot(n.dir);
  const b = side1.copy(to).sub(n.base).dot(n.dir);
  if (a <= 0 || b > 0) return 0;
  const off = side0.lerp(side1, a / (a - b)).length() / n.frame;
  return off < 1 ? 3 - 2 * off : 0;
}
const side0 = new Vector3();
const side1 = new Vector3();

const side2 = new Vector3();
const side3 = new Vector3();
const BELOW = [0];
const AROUND = [1, -1, 0];
/**
 * How many sides of a chord have something closer than `width`. Below it always counts, a kerb or a bank of snow is easily scraped. Left and
 * right only `near` an opening: it may be the mouth of a tunnel.
 */
function pinched(from: Vector3, to: Vector3, width: number, near: boolean, clear: NonNullable<LineSpec['clear']>): number {
  let n = 0;
  for (const s of near ? AROUND : BELOW) {
    side0.subVectors(to, from).cross(UP);
    if (side0.lengthSq() < 1e-9) return 0;
    if (s) side0.setLength(s * width); else side0.copy(UP).multiplyScalar(-width);
    if (!clear(side2.copy(from).add(side0), side3.copy(to).add(side0))) n++;
  }
  return n;
}

const STEPS = 20;
/** Half the width of the craft with a little air, for the way through openings. */
type Limits = CraftLimits & { width?: number };
/** Rough flight time of one segment: corner speeds plus the price of braking and accelerating. */
function cost(a: Node, b: Node, l: Limits, clear?: LineSpec['clear']): number {
  let time = 0;
  let last = -1;
  tmp2.copy(a.p);
  for (let i = 0; i <= STEPS; i++) {
    curve(a, b, i / STEPS, tmp, d1, d2);
    const len = Math.max(1e-4, d1.length());
    const dot = d1.dot(d2) / (len * len);
    const k = 1 / (len * len);
    const v = Math.sqrt(cornerSpeed2((d2.x - d1.x * dot) * k, (d2.y - d1.y * dot) * k, (d2.z - d1.z * dot) * k, d1.y / len, l));
    time += (len / STEPS / Math.max(0.3, v)) * (i === 0 || i === STEPS ? 0.5 : 1);
    if (last >= 0) time += (Math.abs(v - last) * 0.5) / l.thrust;
    last = v;
    if (i > 0) {
      if (clear) {
        if (!clear(tmp2, tmp)) time += 3;
        else if (l.width) time += 1.2 * pinched(tmp2, tmp, l.width, !!((a.gate && i <= 2) || (b.gate && i >= STEPS - 1)), clear);
      }
      if (a.gate && i > 1) time += backwards(a, tmp2, tmp);
      if (b.gate && i < STEPS) time += backwards(b, tmp2, tmp);
      tmp2.copy(tmp);
    }
  }
  return time;
}

function optimise(nodes: Node[], closed: boolean, l: Limits, clear?: LineSpec['clear']): void {
  const n = nodes.length;
  const step = new Float64Array([0.25, 0.2, 0.35, 0.35, 0.5, 0.5]);
  const local = (i: number): number => {
    const a = nodes[i];
    let c = 0;
    if (i > 0 || closed) c += cost(nodes[(i + n - 1) % n], a, l, clear);
    if (i < n - 1 || closed) c += cost(a, nodes[(i + 1) % n], l, clear);
    // Crossing a gate at an angle makes the opening narrower.
    return c + (a.gate ? 0.35 : 0.02) * (a.x[0] * a.x[0] + a.x[1] * a.x[1]);
  };
  for (let round = 0; round < 9; round++) {
    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      if (a.fixed) continue;
      let best = local(i);
      for (let k = 0; k < 6; k++) {
        if (k >= 4 && !a.gate) continue;
        const old = a.x[k];
        const lim = k < 2 ? (a.gate ? LIMIT_YAW : 1.2) : 1;
        for (const s of [step[k], -step[k]]) {
          a.x[k] = k === 2 || k === 3 ? clamp(old + s, 0.35, 2.6) : clamp(old + s, -lim, lim);
          place(a);
          const c = local(i);
          if (c < best - 1e-6) { best = c; break; }
          a.x[k] = old;
          place(a);
        }
      }
    }
    if (round % 2) for (let k = 0; k < 6; k++) step[k] *= 0.6;
  }
}

/**
 * Puts the points of a hand made line between the gates they belong to. Of all ways to merge the two sequences the shortest path is the one that
 * was drawn. A line of a circuit may begin anywhere on the lap, points in front of the first gate of a sprint belong to the way from the start.
 */
function assignVia(gates: Vector3[], via: Vec3[], circuit: boolean, near: number, start?: Vector3): Vector3[][] {
  const pts = via.map((v) => new Vector3(...v)).filter((p) => gates.every((q) => q.distanceTo(p) > near));
  const n = gates.length;
  const m = pts.length;
  let best = Infinity;
  let out: Vector3[][] = gates.map(() => []);
  for (let first = 0; first < (circuit ? Math.max(1, m) : m + 1); first++) {
    const p = circuit ? [...pts.slice(first), ...pts.slice(0, first)] : pts.slice(first);
    let lead = 0;
    if (!circuit) for (let i = 0; i <= first; i++) { const from = i ? pts[i - 1] : start; if (from) lead += from.distanceTo(i < first ? pts[i] : gates[0]); }
    // Shortest way over the gates 0..g and the first i points that ends at the gate (0) or at the point (1), and which of the two came before
    const W = p.length + 1;
    const len = [new Float64Array(n * W).fill(Infinity), new Float64Array(n * W).fill(Infinity)];
    const from = [new Uint8Array(n * W), new Uint8Array(n * W)];
    len[0][0] = lead;
    for (let g = 0; g < n; g++) for (let i = 0; i < W; i++) for (const end of [0, 1]) {
      const [pg, pi] = end ? [g, i - 1] : [g - 1, i];
      if (pg < 0 || pi < 0) continue;
      const at = end ? p[i - 1] : gates[g];
      for (const e of [0, 1]) {
        if (e && pi < 1) continue;
        const l = len[e][pg * W + pi] + at.distanceTo(e ? p[pi - 1] : gates[pg]);
        if (l < len[end][g * W + i]) { len[end][g * W + i] = l; from[end][g * W + i] = e; }
      }
    }
    for (let end = 0; end < (p.length ? 2 : 1); end++) {
      const total = len[end][n * W - 1] + (circuit ? (end ? p[p.length - 1] : gates[n - 1]).distanceTo(gates[0]) : 0);
      if (total >= best) continue;
      best = total;
      out = gates.map(() => []);
      for (let g = n - 1, i = p.length, e = end; g > 0 || i > 0;) {
        const before = from[e][g * W + i];
        if (e) out[g].unshift(p[--i]); else g--;
        e = before;
      }
    }
  }
  return out;
}

/** Straight chords along a segment that hit something. */
function blockedAt(a: Node, b: Node, radius: number, clear: NonNullable<LineSpec['clear']>): number {
  const from = new Vector3();
  const to = new Vector3();
  const side = new Vector3();
  let hits = 0;
  const N = 16;
  for (const [x, y] of [[0, 0], [0, -1], [1, 0], [-1, 0], [0, 1]]) {
    for (let i = 0; i <= N; i++) {
      curve(a, b, i / N, to, d1);
      side.crossVectors(d1, UP).normalize();
      // The offsets fade out near the openings, their frames are supposed to be close.
      const f = Math.sin((Math.PI * i) / N) * radius;
      to.addScaledVector(side, x * f).addScaledVector(UP, y * f);
      if (i > 0 && !clear(from, to)) hits++;
      from.copy(to);
    }
  }
  return hits;
}

/** Does the craft touch something under it, or beside it right before or after an opening? */
function scrapes(a: Node, b: Node, width: number, clear: NonNullable<LineSpec['clear']>): boolean {
  const from = a.p.clone(), to = new Vector3();
  for (let i = 1; i <= STEPS; i++, from.copy(to)) {
    curve(a, b, i / STEPS, to);
    if (pinched(from, to, width, !!((a.gate && i <= 2) || (b.gate && i >= STEPS - 1)), clear)) return true;
  }
  return false;
}

export function planLine(spec: LineSpec): LinePath {
  const { gates, circuit, radius } = spec;
  const limits: Limits = { ...spec.limits, width: radius + 0.06 };
  if (!gates.length) throw new Error('a line needs gates');
  const margin = radius + 0.12 * Math.min(1, gates[0].size[0]);
  const cut = spec.cut ?? 0.7;
  const pos = gates.map((g) => new Vector3().setFromMatrixPosition(g.matrix));
  const span = (i: number): number => pos[i].distanceTo(pos[(i + 1) % pos.length]) || 1;
  const near = Math.max(0.3, Math.min(3, 0.2 * span(0)));
  const vias = spec.via && spec.via.length > 1 ? assignVia(pos, spec.via, circuit, near, spec.start?.pos) : gates.map(() => [] as Vector3[]);

  // One lap (or the whole sprint) as nodes
  const loop: Node[] = [];
  const gateNode: number[] = [];
  gates.forEach((g, i) => {
    const dir = new Vector3(-g.matrix.elements[8], -g.matrix.elements[9], -g.matrix.elements[10]);
    if (g.both) {
      const before = i > 0 ? pos[i - 1] : circuit ? pos[pos.length - 1] : (spec.start?.pos ?? pos[i]);
      const after = i + 1 < pos.length ? pos[i + 1] : circuit ? pos[0] : pos[i];
      if (dir.dot(tmp.copy(after).sub(before)) < 0) dir.negate();
    }
    gateNode.push(loop.length);
    loop.push(node(pos[i], dir, g, margin, cut));
    for (const v of vias[i]) loop.push(node(v, new Vector3(0, 0, -1), null, 0, 0));
  });
  const freeTangents = (): void => {
    loop.forEach((n, i) => {
      if (n.gate) return;
      const a = loop[(i + loop.length - 1) % loop.length].p;
      const b = loop[(i + 1) % loop.length].p;
      n.dir.copy(b).sub(a).normalize();
      n.right.crossVectors(n.dir, UP);
      if (n.right.lengthSq() < 1e-6) n.right.set(1, 0, 0);
      n.right.normalize();
      n.up.crossVectors(n.right, n.dir);
      place(n);
    });
  };
  freeTangents();
  // Starting with longer tangents where the line has to come back on itself saves the search from tight kinks.
  for (let i = 0; i < loop.length - (circuit ? 0 : 1); i++) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    d1.copy(b.p).sub(a.p).normalize();
    a.x[3] = 1 + 0.6 * Math.max(0, -a.t.dot(d1));
    b.x[2] = 1 + 0.6 * Math.max(0, -b.t.dot(d1));
  }
  optimise(loop, circuit, limits);

  // Obstacles: put a point beside or above whatever is in the way and plan again.
  let blocked = false;
  if (spec.clear) {
    const clear = spec.clear;
    for (let round = 0; round < 5; round++) {
      blocked = false;
      for (let i = 0; i < loop.length - (circuit ? 0 : 1); i++) {
        const a = loop[i];
        const b = loop[(i + 1) % loop.length];
        const hits = blockedAt(a, b, radius, clear);
        if (!hits) continue;
        blocked = true;
        const D = a.p.distanceTo(b.p);
        if (loop.length > gates.length * 5) break;
        let best = hits;
        let found: Node | undefined;
        const mid = new Vector3();
        curve(a, b, 0.5, mid, d1);
        const side = new Vector3().crossVectors(d1, UP).normalize();
        for (const r of [0.08, 0.16, 0.3, 0.5]) {
          for (const [x, y] of [[0, 1], [1, 0.3], [-1, 0.3], [0.7, 0.8], [-0.7, 0.8], [0, -0.6]]) {
            const p = mid.clone().addScaledVector(side, x * r * D).addScaledVector(UP, y * r * D);
            const c = node(p, tmp.copy(b.p).sub(a.p), null, 0, 0);
            const h = blockedAt(a, c, radius, clear) + blockedAt(c, b, radius, clear);
            if (h < best) { best = h; found = c; }
          }
          if (best === 0) break;
        }
        if (found) { loop.splice(i + 1, 0, found); for (let g = 0; g < gateNode.length; g++) if (gateNode[g] > i) gateNode[g]++; i++; }
      }
      if (!blocked) {
        // Nothing in the way, but maybe a corner right beside an opening
        const tight = loop.some((a, i) => (circuit || i < loop.length - 1) && scrapes(a, loop[(i + 1) % loop.length], limits.width!, clear));
        if (tight) optimise(loop, circuit, limits, clear);
        break;
      }
      freeTangents();
      optimise(loop, circuit, limits, clear);
    }
  }

  // Unroll the laps between start and finish
  const chain: Node[] = [];
  const marks: number[] = []; // index in chain of every gate pass
  let first: Node | undefined;
  if (spec.start) {
    const s = node(spec.start.pos, tmp.copy(spec.start.dir).setY(0.55), null, 0, 0, true);
    s.x[3] = clamp(7 / Math.max(1, spec.start.pos.distanceTo(pos[0])), 0.25, 0.6);
    chain.push(s);
    // The flying laps come from another side than the start block: the first pass of the first gate gets a direction of its own.
    const g = loop[gateNode[0]];
    first = { ...g, x: new Float64Array([0, 0, 1, 1, 0, 0]), p: new Vector3(), t: new Vector3() };
    place(first);
    const next = loop[(gateNode[0] + 1) % loop.length];
    if (next !== g) optimise([s, first, { ...next, fixed: true }], false, limits, spec.clear);
  }
  for (let pass = 0; pass < spec.passes; pass++) {
    const g = pass % gates.length;
    const a = gateNode[g];
    const b = g + 1 < gates.length ? gateNode[g + 1] : loop.length;
    marks.push(chain.length);
    for (let i = a; i < b; i++) { if (pass === spec.passes - 1 && i > a) break; chain.push(pass === 0 && i === a && first ? first : loop[i]); }
  }
  // Run-out behind the finish
  if (circuit) chain.push(loop[(gateNode[(spec.passes - 1) % gates.length] + 1) % loop.length]);
  else {
    const last = chain[chain.length - 1];
    const reach = clamp((limits.vmax * limits.vmax) / (3 * limits.thrust), 2, 40);
    let end = node(last.p.clone().addScaledVector(last.t, reach).addScaledVector(UP, last.t.y < -0.5 ? reach * 0.6 : reach * 0.12), last.t.clone().setY(0.1), null, 0, 0, true);
    if (spec.clear) for (const f of [1, 0.7, 0.45, 0.25, 0.1]) {
      end = node(last.p.clone().addScaledVector(last.t, reach * f).addScaledVector(UP, reach * f * 0.15), last.t.clone().setY(0.1), null, 0, 0, true);
      if (spec.clear(last.p, end.p)) break;
    }
    chain.push(end);
  }

  // Sample densely, smooth away the curvature steps at the nodes, then space the points evenly
  let shortest = Infinity;
  for (let i = 0; i + 1 < chain.length; i++) shortest = Math.min(shortest, chain[i].p.distanceTo(chain[i + 1].p));
  const ds = clamp(shortest / 40, 0.04, 0.4);
  const raw: number[] = [];
  const markS: number[] = [];
  let len = 0;
  const prev = chain[0].p.clone();
  raw.push(prev.x, prev.y, prev.z);
  let carry = 0;
  const pt = new Vector3();
  for (let i = 0; i + 1 < chain.length; i++) {
    const m = marks.indexOf(i);
    if (m >= 0) markS[m] = len;
    const N = Math.max(60, Math.ceil((chain[i].p.distanceTo(chain[i + 1].p) * 4) / ds));
    for (let k = 1; k <= N; k++) {
      curve(chain[i], chain[i + 1], k / N, pt);
      const seg = pt.distanceTo(prev);
      let at = ds - carry;
      while (at <= seg) {
        const f = at / seg;
        raw.push(prev.x + (pt.x - prev.x) * f, prev.y + (pt.y - prev.y) * f, prev.z + (pt.z - prev.z) * f);
        at += ds;
      }
      carry = seg - (at - ds);
      len += seg;
      prev.copy(pt);
    }
  }
  const n = raw.length / 3;
  const out: LinePath = { n, ds, length: (n - 1) * ds, pos: new Float32Array(raw), tan: new Float32Array(n * 3), curv: new Float32Array(n * 3), gateS: markS, gateRoom: [], blocked };
  smooth(out.pos, n, Math.max(1, Math.round(clamp(shortest * 0.05, ds, 1.2) / ds)));
  derive(out);
  for (let g = 0; g < markS.length; g++) {
    const gate = gates[g % gates.length];
    lineAt(out.pos, out, markS[g], tmp).applyMatrix4(gate.inverse);
    // Leaning on an edge is planned, so it counts only half against the room.
    const open = Math.min(gate.size[0] / 2 - Math.abs(tmp.x) / 2, gate.size[1] / 2 - Math.abs(tmp.y) / 2);
    out.gateRoom.push((spec.clear ? Math.min(open, passage(out, markS[g], open, spec.clear)) : open) - radius);
  }
  return out;
}

/** Free width beside the line in the last metres before an opening and right after it, at most `open`. It is less when the opening has depth. */
function passage(l: LinePath, s: number, open: number, clear: NonNullable<LineSpec['clear']>): number {
  const at = new Vector3(), next = new Vector3(), side = new Vector3(), to = new Vector3();
  let room = open;
  // A plain frame is as thin as a hand, it is measured by its opening
  for (const d of [-2, -1.4, -0.8, 0.8, 1.4]) {
    if (s + d < 0 || s + d + 0.2 > l.length) continue;
    lineAt(l.pos, l, s + d, at);
    side.subVectors(lineAt(l.pos, l, s + d + 0.2, next), at).cross(UP);
    if (side.lengthSq() < 1e-4) continue;
    side.normalize();
    for (const k of [-1, 1]) while (room > 0.1 && !clear(at, to.copy(at).addScaledVector(side, k * room))) room -= 0.08;
  }
  return room;
}

/** Two passes of a box filter over +- w points. The ends stay where they are. */
function smooth(p: Float32Array, n: number, w: number): void {
  const src = new Float32Array(p.length);
  for (let pass = 0; pass < 2; pass++) {
    src.set(p);
    for (let c = 0; c < 3; c++) for (let i = 1; i < n - 1; i++) {
      const r = Math.min(w, i, n - 1 - i);
      let s = 0;
      for (let k = -r; k <= r; k++) s += src[(i + k) * 3 + c];
      p[i * 3 + c] = s / (2 * r + 1);
    }
  }
}
function derive(l: LinePath): void {
  const { n, pos, tan, curv, ds } = l;
  const at = (i: number, c: number): number => pos[clamp(i, 0, n - 1) * 3 + c];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    let x = at(b, 0) - at(a, 0), y = at(b, 1) - at(a, 1), z = at(b, 2) - at(a, 2);
    const k = 1 / (Math.hypot(x, y, z) || 1);
    x *= k; y *= k; z *= k;
    tan[i * 3] = x; tan[i * 3 + 1] = y; tan[i * 3 + 2] = z;
  }
  const w = Math.max(1, Math.round(0.15 / ds));
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - w);
    const b = Math.min(n - 1, i + w);
    for (let c = 0; c < 3; c++) curv[i * 3 + c] = b > a ? (tan[b * 3 + c] - tan[a * 3 + c]) / ((b - a) * ds) : 0;
  }
}

export interface SpeedProfile {
  speed: Float32Array;
  /** Acceleration along the line, m/s2 */
  accel: Float32Array;
  /** Seconds from the start of the line. */
  time: Float32Array;
  /** Direction of the thrust, 3 per point. */
  thrust: Float32Array;
}

/** Quickest speed along the line within the limits of the craft: corners first, then braking and acceleration, then the turn rate. */
export function speedProfile(l: LinePath, lim: CraftLimits, startSpeed = 0, endSpeed = 0): SpeedProfile {
  const { n, ds, tan, curv } = l;
  const g = lim.g ?? G;
  const cap = new Float64Array(n);
  const w = new Float64Array(n); // v^2
  const accel = new Float32Array(n);
  const thrust = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) cap[i] = cornerSpeed2(curv[i * 3], curv[i * 3 + 1], curv[i * 3 + 2], tan[i * 3 + 1], lim);
  if (lim.gateCare) for (let g = 0; g < l.gateRoom.length; g++) {
    const at = l.gateS[g] / ds;
    const reach = 3.5 / ds;
    const most = lim.gateCare * Math.max(0.12, l.gateRoom[g]);
    for (let i = Math.max(0, Math.floor(at - reach)); i <= Math.min(n - 1, at + 0.4 * reach); i++) {
      const bent = Math.hypot(curv[i * 3], curv[i * 3 + 1], curv[i * 3 + 2]);
      if (bent > 1e-4) cap[i] = Math.min(cap[i], most / bent);
    }
  }
  const floor = Math.min(1, (0.06 * lim.vmax) ** 2);
  /** Strongest acceleration (sign 1) or braking (-1) along the line at speed^2 = v2. */
  const push = (i: number, v2: number, sign: 1 | -1): number => {
    const kx = v2 * curv[i * 3], ky = v2 * curv[i * 3 + 1] + g, kz = v2 * curv[i * 3 + 2];
    const along = kx * tan[i * 3] + ky * tan[i * 3 + 1] + kz * tan[i * 3 + 2];
    const v = Math.sqrt(v2);
    const thrust = sign > 0 ? Math.min(lim.thrust, (lim.full ?? Infinity) - (lim.unload ?? 0) * v) : lim.thrust;
    const room = along * along + thrust * thrust - (kx * kx + ky * ky + kz * kz);
    const drag = lim.drag * v2 + (lim.rotorDrag ?? 0) * v;
    let a = sign * Math.sqrt(Math.max(0, room)) - along;
    if (sign < 0) a *= lim.brake ?? 0.8;
    // Neither braking a climb nor speeding up a dive may turn the craft upside down: some of the thrust has to stay above the horizon.
    const slope = tan[i * 3 + 1];
    if (sign * slope < -0.02 && ky > 0) a = sign * Math.min(sign * a, Math.max(0, ky - 0.2 * g) / Math.abs(slope));
    return sign > 0 ? Math.max(0, a - drag) : Math.min(-0.5, a - drag);
  };
  // Direction of the force that bends the path. Acceleration along the line is left out: it switches between full thrust and braking at once,
  // which slowing down would not cure; it is smoothed below instead.
  const bend = new Float32Array(n * 3);
  const weak = new Uint8Array(n);
  const unit = (out: Float32Array, i: number, along: number): number => {
    const o = i * 3;
    const x = w[i] * curv[o] + along * tan[o];
    const y = w[i] * curv[o + 1] + along * tan[o + 1] + g;
    const z = w[i] * curv[o + 2] + along * tan[o + 2];
    const m = Math.hypot(x, y, z);
    out[o] = m > 1e-6 ? x / m : 0;
    out[o + 1] = m > 1e-6 ? y / m : 1;
    out[o + 2] = m > 1e-6 ? z / m : 0;
    return m;
  };
  const solve = (): void => {
    w[0] = Math.min(cap[0], startSpeed * startSpeed);
    for (let i = 1; i < n; i++) w[i] = Math.min(cap[i], w[i - 1] + 2 * ds * push(i - 1, w[i - 1], 1));
    w[n - 1] = Math.min(w[n - 1], endSpeed * endSpeed);
    for (let i = n - 2; i >= 0; i--) w[i] = Math.min(w[i], w[i + 1] - 2 * ds * push(i + 1, w[i + 1], -1));
    for (let i = 0; i < n; i++) weak[i] = unit(bend, i, 0) < 0.3 * g ? 1 : 0;
  };
  /** Lowers the caps around every stretch where `dir` turns faster than `limit`. `whole`: braking and accelerating are included, which
   *  slowing down cures only in part, and not at all near standstill. */
  const relax = (dir: (a: number, b: number) => number, limit: number, whole: boolean): boolean => {
    const slow = whole ? 16 : floor * 1.05;
    let changed = false;
    let i = 0;
    while (i < n - 1) {
      // compare over about 0.12 s of flight
      const v = Math.sqrt(Math.max(floor, w[i]));
      const m = Math.max(1, Math.round((v * 0.12) / ds));
      const j = Math.min(n - 1, i + m);
      const rate = dir(i, j) / Math.max(((j - i) * ds) / v, 1e-3);
      const over = Math.max(rate / limit, !whole && weak[i] ? 1.3 : 0);
      if (over > 1.02 && w[i] > slow) {
        const f = clamp(1 / over, whole ? 0.9 : 0.8, 0.97);
        for (let k = Math.max(0, i - m); k <= Math.min(n - 1, j + m); k++) cap[k] = Math.max(floor, Math.min(cap[k], w[k] * f));
        changed = true;
        i = j + m;
      } else i += Math.max(1, m >> 2);
    }
    return changed;
  };
  // Full power and full braking point the thrust in opposite directions, and the body needs time to swing from one to the other: averaging over
  // the stretch flown in that time makes the slope change gradually. In the slowest spots the average is too high, there everything is lowered.
  const half = new Uint16Array(n);
  const want = new Float64Array(n);
  const excess = new Float64Array(n);
  const smooth = (): void => {
    want.set(w);
    for (let i = 0; i < n; i++) half[i] = Math.min(i, n - 1 - i, Math.round((Math.sqrt(w[i]) * 0.9) / (lim.turn * ds)));
    for (let round = 0; round < 6; round++) {
      let worst = 0;
      for (let i = 0; i < n; i++) {
        let sum = 0;
        for (let k = i - half[i]; k <= i + half[i]; k++) sum += want[k];
        w[i] = sum / (2 * half[i] + 1);
        excess[i] = Math.max(0, w[i] - cap[i]);
        worst = Math.max(worst, excess[i] / Math.max(1, cap[i]));
      }
      if (worst < 0.03) break;
      for (let i = 0; i < n; i++) {
        let m = 0;
        for (let k = i - half[i]; k <= i + half[i]; k++) m = Math.max(m, excess[k]);
        want[i] = Math.max(Math.min(want[i], floor), want[i] - m);
      }
    }
  };
  const turnOf = (dir: Float32Array) => (a: number, b: number): number => {
    a *= 3; b *= 3;
    return Math.acos(clamp(dir[a] * dir[b] + dir[a + 1] * dir[b + 1] + dir[a + 2] * dir[b + 2], -1, 1));
  };
  // The thrust vector turns with the body. Where the profile asks for more than the craft can rotate, everything around gets slower:
  // first for the curves alone, then for the finished profile with its braking and accelerating.
  const speed = new Float32Array(n);
  const time = new Float32Array(n);
  for (let pass = 0; pass < 4; pass++) {
    solve();
    for (let round = 0; round < 40 && relax(turnOf(bend), lim.turn, false); round++) solve();
    smooth();
    for (let i = 0; i < n; i++) speed[i] = Math.sqrt(w[i]);
    for (let i = 0; i < n; i++) {
      const r = Math.min(i, n - 1 - i, Math.max(1, Math.round((speed[i] * 0.06) / ds)));
      accel[i] = r > 0 ? (w[i + r] - w[i - r]) / (4 * r * ds) : 0;
      unit(thrust, i, accel[i] + lim.drag * w[i] + (lim.rotorDrag ?? 0) * speed[i]);
    }
    if (!relax(turnOf(thrust), lim.turn * 1.8, true)) break;
  }
  for (let i = 1; i < n; i++) time[i] = time[i - 1] + (2 * ds) / Math.max(0.05, speed[i] + speed[i - 1]);
  return { speed, accel, time, thrust };
}

/** Linear interpolation in an array of points of a line. */
export function lineAt(a: Float32Array, l: LinePath, s: number, out: Vector3): Vector3 {
  const x = clamp(s / l.ds, 0, l.n - 1.001);
  const i = Math.floor(x);
  const f = x - i;
  const o = i * 3;
  return out.set(a[o] + (a[o + 3] - a[o]) * f, a[o + 1] + (a[o + 4] - a[o + 1]) * f, a[o + 2] + (a[o + 5] - a[o + 2]) * f);
}
export function valueAt(a: Float32Array, l: LinePath, s: number): number {
  const x = clamp(s / l.ds, 0, l.n - 1.001);
  const i = Math.floor(x);
  return a[i] + (a[i + 1] - a[i]) * (x - i);
}
/** Closest point of the line to `p` between two distances. */
export function nearestOn(l: LinePath, p: Vector3, from: number, to: number): number {
  const a = clamp(Math.floor(from / l.ds), 0, l.n - 1);
  const b = clamp(Math.ceil(to / l.ds), a, l.n - 1);
  let best = Infinity;
  let at = a;
  for (let i = a; i <= b; i++) {
    const d = (l.pos[i * 3] - p.x) ** 2 + (l.pos[i * 3 + 1] - p.y) ** 2 + (l.pos[i * 3 + 2] - p.z) ** 2;
    if (d < best) { best = d; at = i; }
  }
  // refine between the neighbours with the tangent
  const o = at * 3;
  const along = (p.x - l.pos[o]) * l.tan[o] + (p.y - l.pos[o + 1]) * l.tan[o + 1] + (p.z - l.pos[o + 2]) * l.tan[o + 2];
  return clamp(at * l.ds + clamp(along, -l.ds, l.ds), 0, l.length);
}
export const headingOf = (d: Vector3): number => Math.atan2(d.x, -d.z);
