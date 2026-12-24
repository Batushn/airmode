// Seeded placement of trees, rocks and clutter. Same definition and terrain -> same result on every machine.
import * as THREE from 'three';
import type { CourseDef, MapDef, ResolvedGate, ScatterDef } from '../core/types';
import { rng } from './prefabs/context';

export interface Ground { height(x: number, z: number): number; normal(x: number, z: number, out: THREE.Vector3): THREE.Vector3 }

type Shape =
  | { kind: 'circle'; x: number; z: number; r: number }
  /** Corridor between two points. Objects that stay well below the flight line are allowed. */
  | { kind: 'segment'; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; r: number; flying: boolean }
  | { kind: 'box'; x: number; z: number; hx: number; hz: number; cos: number; sin: number };

const CELL = 8;

/** Areas that have to stay free, in a coarse grid so that thousands of candidates stay cheap. */
export class KeepOut {
  private readonly grid = new Map<number, Shape[]>();
  private key(cx: number, cz: number): number { return (cx + 2048) * 4096 + cz + 2048; }
  private put(s: Shape, x0: number, z0: number, x1: number, z1: number): void {
    // Shapes are entered with a margin of one cell, bigger objects than that test against the shape itself through `reach`
    for (let cx = Math.floor(x0 / CELL) - 1; cx <= Math.floor(x1 / CELL) + 1; cx++)
      for (let cz = Math.floor(z0 / CELL) - 1; cz <= Math.floor(z1 / CELL) + 1; cz++) {
        const k = this.key(cx, cz);
        const l = this.grid.get(k);
        if (l) l.push(s); else this.grid.set(k, [s]);
      }
  }
  circle(x: number, z: number, r: number): void { this.put({ kind: 'circle', x, z, r }, x - r, z - r, x + r, z + r); }
  segment(a: ArrayLike<number>, b: ArrayLike<number>, r: number, flying: boolean): void {
    // Long segments are cut so that a diagonal does not fill a huge square of the grid
    const len = Math.hypot(b[0]! - a[0]!, b[2]! - a[2]!);
    const n = Math.max(1, Math.ceil(len / 24));
    for (let i = 0; i < n; i++) {
      const at = (k: number, t: number) => a[k]! + (b[k]! - a[k]!) * t;
      const t0 = i / n, t1 = (i + 1) / n;
      const s: Shape = { kind: 'segment', x0: at(0, t0), y0: at(1, t0), z0: at(2, t0), x1: at(0, t1), y1: at(1, t1), z1: at(2, t1), r, flying };
      this.put(s, Math.min(s.x0, s.x1) - r, Math.min(s.z0, s.z1) - r, Math.max(s.x0, s.x1) + r, Math.max(s.z0, s.z1) + r);
    }
  }
  /** Footprint of a placed object: its local box seen from above. */
  footprint(bounds: THREE.Box3, matrix: THREE.Matrix4, margin: number): void {
    const c = bounds.getCenter(new THREE.Vector3()).applyMatrix4(matrix);
    const e = matrix.elements;
    const sx = Math.hypot(e[0]!, e[2]!), sz = Math.hypot(e[8]!, e[10]!);
    const s = bounds.getSize(new THREE.Vector3());
    const yaw = Math.atan2(-e[2]!, e[0]!);
    const hx = (s.x * sx) / 2 + margin, hz = (s.z * sz) / 2 + margin;
    const r = Math.hypot(hx, hz);
    this.put({ kind: 'box', x: c.x, z: c.z, hx, hz, cos: Math.cos(yaw), sin: Math.sin(yaw) }, c.x - r, c.z - r, c.x + r, c.z + r);
  }
  /** `radius` is the footprint of the candidate, `top` its highest point. */
  blocked(x: number, z: number, radius: number, top: number): boolean {
    const l = this.grid.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!l) return false;
    const reach = Math.min(radius, CELL);
    for (const s of l) {
      if (s.kind === 'circle') {
        if (Math.hypot(x - s.x, z - s.z) < s.r + reach) return true;
      } else if (s.kind === 'segment') {
        const dx = s.x1 - s.x0, dz = s.z1 - s.z0;
        const t = Math.min(1, Math.max(0, ((x - s.x0) * dx + (z - s.z0) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(x - s.x0 - dx * t, z - s.z0 - dz * t) < s.r + reach && !(s.flying && top < s.y0 + (s.y1 - s.y0) * t - 1.8)) return true;
      } else {
        const dx = x - s.x, dz = z - s.z;
        if (Math.abs(dx * s.cos - dz * s.sin) < s.hx + reach * 0.6 && Math.abs(dx * s.sin + dz * s.cos) < s.hz + reach * 0.6) return true;
      }
    }
    return false;
  }
}

/** Flight corridors, start blocks and terrain paths of a map. */
export function keepOutOf(def: MapDef, gates: ResolvedGate[][]): KeepOut {
  const k = new KeepOut();
  const corridor = def.scale === 'whoop' ? 0.8 : def.scale === 'large' ? 4 : 2.6;
  def.courses.forEach((c: CourseDef, i) => {
    const pts = c.line && c.line.length > 1 ? c.line : (gates[i] ?? []).map((g) => { const e = g.matrix.elements; return [e[12]!, e[13]!, e[14]!]; });
    const loop = c.kind !== 'sprint' && c.kind !== 'freestyle_line' && pts.length > 2;
    for (let j = 0; j + 1 < pts.length + (loop ? 1 : 0); j++) k.segment(pts[j]!, pts[(j + 1) % pts.length]!, corridor, true);
    for (const g of gates[i] ?? []) k.circle(g.matrix.elements[12]!, g.matrix.elements[14]!, Math.max(g.size[0] / 2 + 1, corridor));
  });
  for (const s of def.spawns) k.circle(s.pos[0], s.pos[2], def.scale === 'whoop' ? 1 : 4);
  for (const op of def.terrain?.ops ?? []) if (op.op === 'path') for (let i = 0; i + 1 < op.points.length; i++) {
    const a = op.points[i]!, b = op.points[i + 1]!;
    k.segment([a[0], 0, a[1]], [b[0], 0, b[1]], op.width / 2, false);
  }
  return k;
}

export interface Placement { item: number; matrix: THREE.Matrix4; position: THREE.Vector3; scale: number; tint: THREE.Color }
export interface ScatterItemInfo { radius: number; height: number; /** nature gets more colour variation than technical things */ organic: boolean }

/** Smooth value noise 0..1 for clusters. */
function noise(x: number, z: number, seed: number): number {
  const h = (i: number, j: number) => {
    let a = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1274126177);
    a = Math.imul(a ^ (a >>> 13), 1103515245);
    return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
  };
  const xi = Math.floor(x), zi = Math.floor(z);
  const s = (t: number) => t * t * (3 - 2 * t);
  const u = s(x - xi), v = s(z - zi);
  const a = h(xi, zi), b = h(xi + 1, zi), c = h(xi, zi + 1), d = h(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function scatter(def: ScatterDef, info: ScatterItemInfo[], ground: Ground, keep: KeepOut, half: number, minY: number): Placement[] {
  const rand = rng(def.seed);
  const out: Placement[] = [];
  const total = def.items.reduce((s, i) => s + Math.max(0, i.weight ?? 1), 0);
  if (!total || def.count <= 0) return out;
  const area = def.area ?? { shape: 'rect' as const, x: 0, z: 0, hx: half, hz: half };
  const [s0, s1] = def.scale ?? [1, 1];
  const cluster = Math.min(1, Math.max(0, def.cluster ?? 0));
  const slopeCos = Math.cos(((def.slope_max ?? 50) * Math.PI) / 180);
  const size = areaSize(area);
  // Without an explicit distance the spacing follows from density and object size
  const typical = info.reduce((s, i) => s + i.radius, 0) / info.length;
  const gap = def.min_distance ?? Math.min(typical * 1.1, Math.sqrt(size / def.count) * 0.55);
  const freq = 1 / Math.max(6, Math.min(60, Math.sqrt(size) / 7));
  const cell = Math.max(0.05, gap / Math.SQRT2);
  const grid = new Map<number, number[]>();
  const gkey = (cx: number, cz: number) => (cx + 65536) * 131072 + cz + 65536;
  const n = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const tilt = new THREE.Quaternion();
  const turn = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const p: [number, number] = [0, 0];
  const tries = def.count * 24 + 200;
  for (let i = 0; i < tries && out.length < def.count; i++) {
    samplePoint(area, rand, p);
    const [x, z] = p;
    // One random number per decision, drawn before any rejection, keeps the sequence independent of the terrain
    const pick = rand() * total, su = rand(), yaw = rand() * Math.PI * 2, cu = rand(), t1 = rand(), t2 = rand();
    if (Math.abs(x) > half || Math.abs(z) > half) continue;
    if (cluster > 0) {
      const f = noise(x * freq, z * freq, def.seed) * 0.7 + noise(x * freq * 2.7, z * freq * 2.7, def.seed + 7) * 0.3;
      const c = THREE.MathUtils.smoothstep(f, 0.5 - 0.35 * (1 - cluster), 0.72);
      if (cu > 1 - cluster + cluster * c) continue;
    }
    let item = 0;
    for (let acc = 0; item < def.items.length - 1; item++) { acc += Math.max(0, def.items[item]!.weight ?? 1); if (pick < acc) break; }
    const inf = info[item]!;
    // Small ones are more common than big ones
    const sc = s0 + (s1 - s0) * su * (0.55 + 0.45 * su);
    if (def.exclude?.some((e) => Math.hypot(x - e.x, z - e.z) < e.r)) continue;
    const y = ground.height(x, z);
    if (!Number.isFinite(y) || (def.height ? y < def.height[0] || y > def.height[1] : y < minY)) continue;
    ground.normal(x, z, n);
    if (n.y < slopeCos) continue;
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    let near = false;
    if (gap > 0) for (let a = -2; a <= 2 && !near; a++) for (let b = -2; b <= 2 && !near; b++) {
      const l = grid.get(gkey(cx + a, cz + b));
      if (l) for (let k = 0; k < l.length; k += 2) if ((l[k]! - x) ** 2 + (l[k + 1]! - z) ** 2 < gap * gap) { near = true; break; }
    }
    if (near) continue;
    if (keep.blocked(x, z, inf.radius * sc * 0.7, y + inf.height * sc)) continue;
    const k = gkey(cx, cz);
    const l = grid.get(k);
    if (l) l.push(x, z); else grid.set(k, [x, z]);
    turn.setFromAxisAngle(up, yaw);
    tilt.setFromUnitVectors(up, n);
    const q = new THREE.Quaternion().slerp(tilt, Math.min(1, Math.max(0, def.align ?? 0))).multiply(turn);
    const position = new THREE.Vector3(x, y - (def.sink ?? 0) * sc, z);
    const amount = inf.organic ? 0.13 : 0.05;
    const light = 1 + (t1 - 0.5) * 2 * amount;
    const warm = (t2 - 0.5) * amount;
    out.push({
      item, position, scale: sc, tint: new THREE.Color(light * (1 + warm), light, light * (1 - warm)),
      matrix: new THREE.Matrix4().compose(position, q, scale.setScalar(sc)),
    });
  }
  return out;
}

type Area = NonNullable<ScatterDef['area']>;
function areaSize(a: Area): number {
  if (a.shape === 'circle') return Math.PI * a.r * a.r;
  if (a.shape === 'rect') return 4 * a.hx * a.hz;
  let l = 0;
  for (let i = 0; i + 1 < a.points.length; i++) l += Math.hypot(a.points[i + 1]![0] - a.points[i]![0], a.points[i + 1]![1] - a.points[i]![1]);
  return l * a.width;
}
function samplePoint(a: Area, rand: () => number, out: [number, number]): void {
  const u = rand(), v = rand();
  if (a.shape === 'circle') {
    const r = a.r * Math.sqrt(u), t = v * Math.PI * 2;
    out[0] = a.x + Math.cos(t) * r; out[1] = a.z + Math.sin(t) * r;
  } else if (a.shape === 'rect') {
    const x = (u * 2 - 1) * a.hx, z = (v * 2 - 1) * a.hz, t = ((a.rot ?? 0) * Math.PI) / 180;
    out[0] = a.x + x * Math.cos(t) + z * Math.sin(t); out[1] = a.z - x * Math.sin(t) + z * Math.cos(t);
  } else {
    let total = 0;
    for (let i = 0; i + 1 < a.points.length; i++) total += Math.hypot(a.points[i + 1]![0] - a.points[i]![0], a.points[i + 1]![1] - a.points[i]![1]);
    let s = u * total;
    out[0] = a.points[0]?.[0] ?? 0; out[1] = a.points[0]?.[1] ?? 0;
    for (let i = 0; i + 1 < a.points.length; i++) {
      const p = a.points[i]!, q = a.points[i + 1]!;
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (s > l && i + 2 < a.points.length) { s -= l; continue; }
      const k = l ? s / l : 0, off = (v - 0.5) * a.width;
      out[0] = p[0] + (q[0] - p[0]) * k - ((q[1] - p[1]) / (l || 1)) * off;
      out[1] = p[1] + (q[1] - p[1]) * k + ((q[0] - p[0]) / (l || 1)) * off;
      return;
    }
  }
}
