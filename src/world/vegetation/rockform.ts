// Shapes of stone: boulders cut by random planes, pillars and arches from displaced tubes. Triplanar photo textures supply the fine detail.
import * as THREE from 'three';
import { Rng, clamp, noise3, smooth } from './rand';
import { type V3, add, cross, len, norm, sub } from './skeleton';

const hash = (x: number, y: number, z: number, s: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(s, 974634777);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

/** Broken faces: every cell of a jittered grid is a tilted plane, the borders are cracks. About -1..1, `edge` 0 in a crack .. 1 on a face. */
export function facets(p: V3, seed: number, out: { v: number; edge: number }): void {
  const cx = Math.floor(p[0]), cy = Math.floor(p[1]), cz = Math.floor(p[2]);
  let d1 = 1e9, d2 = 1e9, sum = 0, all = 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const x = cx + i, y = cy + j, z = cz + k;
    const dx = p[0] - x - hash(x, y, z, seed), dy = p[1] - y - hash(x, y, z, seed + 1), dz = p[2] - z - hash(x, y, z, seed + 2);
    const d = dx * dx + dy * dy + dz * dz;
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    const w = Math.exp(-14 * d);
    sum += w * ((hash(x, y, z, seed + 3) - 0.5) * 0.9 + (hash(x, y, z, seed + 4) - 0.5) * 1.6 * dx + (hash(x, y, z, seed + 5) - 0.5) * 1.6 * dy + (hash(x, y, z, seed + 6) - 0.5) * 1.6 * dz);
    all += w;
  }
  out.v = all > 1e-9 ? sum / all : 0;
  out.edge = clamp((Math.sqrt(d2) - Math.sqrt(d1)) * 4, 0, 1);
}

/** Growing buffers of stone: position and wear (dirt, worn edges, marker of the material patch). Normals follow from the triangles. */
export class StoneMesh {
  pos: number[] = []; wear: number[] = []; index: number[] = [];
  vertex(p: V3, dirt: number, worn: number): number {
    this.pos.push(p[0], p[1], p[2]);
    this.wear.push(Math.round(clamp(dirt, 0, 1) * 255), Math.round(clamp(worn, 0, 1) * 255), 128, 255);
    return this.pos.length / 3 - 1;
  }
  /** Leaves out what is buried deeper than `floor`. */
  tri(a: number, b: number, c: number, floor: number): void {
    const y = this.pos;
    if (y[a * 3 + 1]! < floor && y[b * 3 + 1]! < floor && y[c * 3 + 1]! < floor) return;
    this.index.push(a, b, c);
  }
  get triangles(): number { return this.index.length / 3; }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.index), 1) : new THREE.BufferAttribute(new Uint16Array(this.index), 1));
    g.computeVertexNormals();
    g.setAttribute('aWear', new THREE.BufferAttribute(new Uint8Array(this.wear), 4, true));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
  collider(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setIndex([...this.index]);
    return g;
  }
}

interface Ball { dirs: V3[]; tris: [number, number, number][] }
const balls = new Map<number, Ball>();
/** Sphere with shared corners, 20 n^2 triangles. */
function ball(n: number): Ball {
  const hit = balls.get(n);
  if (hit) return hit;
  const g = new THREE.IcosahedronGeometry(1, n - 1), a = g.getAttribute('position'), ids = new Map<string, number>(), dirs: V3[] = [], tris: Ball['tris'] = [];
  const id = (i: number): number => {
    const key = `${Math.round(a.getX(i) * 4000)},${Math.round(a.getY(i) * 4000)},${Math.round(a.getZ(i) * 4000)}`;
    let v = ids.get(key);
    if (v === undefined) { v = dirs.length; ids.set(key, v); dirs.push(norm([a.getX(i), a.getY(i), a.getZ(i)])); }
    return v;
  };
  for (let i = 0; i < a.count; i += 3) tris.push([id(i), id(i + 1), id(i + 2)]);
  g.dispose();
  const out = { dirs, tris };
  balls.set(n, out);
  return out;
}

export interface BoulderShape { planes: { n: V3; h: number }[]; size: V3; seed: number; turn: number; at: V3; rough: number }

/** One boulder: size is half its extent. Flat broken faces, rounded a little by the weather. */
export function boulderShape(rng: Rng, size: V3, at: V3, rough = 1): BoulderShape {
  const planes: BoulderShape['planes'] = [];
  const n = 9 + rng.int(5);
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.4 + rng.spread(0.5), r = Math.sqrt(1 - y * y);
    planes.push({ n: norm([Math.cos(a) * r + rng.spread(0.35), y + rng.spread(0.35), Math.sin(a) * r + rng.spread(0.35)]), h: rng.range(0.72, 1) });
  }
  return { planes, size, seed: 1 + rng.int(9999), turn: rng.range(0, 6.283), at, rough };
}
const probe = { v: 0, edge: 1 };
/** Adds the boulder with 20 n^2 triangles. */
export function addBoulder(m: StoneMesh, s: BoulderShape, n: number, buried = 0.3): void {
  const { dirs, tris } = ball(n);
  const big = Math.max(...s.size), c = Math.cos(s.turn), q = Math.sin(s.turn);
  const start = m.pos.length / 3;
  for (const d of dirs) {
    // soft minimum over the planes: a chamfered polyhedron
    let sum = 0;
    for (const p of s.planes) { const k = d[0] * p.n[0] + d[1] * p.n[1] + d[2] * p.n[2]; if (k > 0.02) sum += Math.exp(-14 * (p.h / k - 0.6)); }
    const r = Math.min(1.35, 0.6 - Math.log(sum + 1e-9) / 14);
    const u: V3 = [d[0] * r, d[1] * r, d[2] * r];
    facets([u[0] * 2.3 + 7, u[1] * 2.3 + 7, u[2] * 2.3 + 7], s.seed, probe);
    let v = probe.v * 0.13, crack = 1 - probe.edge;
    facets([u[0] * 5.6 + 19, u[1] * 5.6 + 19, u[2] * 5.6 + 19], s.seed + 40, probe);
    v += probe.v * 0.045;
    crack = Math.max(crack * 0.9, (1 - probe.edge) * 0.45);
    v += (noise3(u[0] * 1.7 + 3, u[1] * 1.7, u[2] * 1.7, s.seed) - 0.5) * 0.22 - crack * 0.014;
    const k = (r + v * s.rough);
    const x = d[0] * k * s.size[0], y = d[1] * k * s.size[1], z = d[2] * k * s.size[2];
    const w: V3 = [s.at[0] + x * c - z * q, s.at[1] + y, s.at[2] + x * q + z * c];
    const low = Math.exp(-Math.max(0, w[1]) / (0.1 + 0.16 * big));
    m.vertex(w, 0.55 * low + crack * 0.3 + (d[1] < -0.2 ? 0.25 : 0), smooth(0.05, 0.16, v) * 0.5 * (1 - crack));
  }
  const floor = -buried * s.size[1];
  for (const [a, b, e] of tris) m.tri(start + a, start + b, start + e, floor);
}

/** Stone around a line: pillars, arches. `radius` returns the reach of the surface without the breaks. */
export function addTube(m: StoneMesh, line: V3[], radius: (t: number, angle: number) => number, around: number, o: { seed: number; rough: number; cell: number; close?: boolean; strata?: number }): void {
  const n = line.length;
  const first = m.pos.length / 3;
  let s: V3 = [1, 0, 0];
  for (let i = 0; i < n; i++) {
    const p = line[i]!, d = norm(sub(line[Math.min(n - 1, i + 1)]!, line[Math.max(0, i - 1)]!));
    s = sub(s, [d[0] * (s[0] * d[0] + s[1] * d[1] + s[2] * d[2]), d[1] * (s[0] * d[0] + s[1] * d[1] + s[2] * d[2]), d[2] * (s[0] * d[0] + s[1] * d[1] + s[2] * d[2])]);
    s = len(s) < 1e-3 ? norm(cross(d, [0, 0, 1])) : norm(s);
    const t = cross(d, s);
    for (let j = 0; j < around; j++) {
      const a = (j / around) * Math.PI * 2, dir: V3 = [s[0] * Math.cos(a) + t[0] * Math.sin(a), s[1] * Math.cos(a) + t[1] * Math.sin(a), s[2] * Math.cos(a) + t[2] * Math.sin(a)];
      const r = radius(i / (n - 1), a);
      const q = add(p, dir, r);
      const k = 1 / o.cell;
      facets([q[0] * k + 11, q[1] * k * 0.8 + 11, q[2] * k + 11], o.seed, probe);
      let v = probe.v * 0.36, crack = 1 - probe.edge;
      facets([q[0] * k * 2.7 + 5, q[1] * k * 2.3 + 5, q[2] * k * 2.7 + 5], o.seed + 30, probe);
      v += probe.v * 0.13;
      crack = Math.max(crack, (1 - probe.edge) * 0.4);
      // harder and softer layers stand out and fall back
      if (o.strata) { const y = q[1] * k * 1.6 + noise3(q[0] * k * 0.4, q[1] * k * 0.4, q[2] * k * 0.4, o.seed) * 1.4; v += o.strata * (noise3(0.5, y, 0.5, o.seed + 9) - 0.5) * 1.1; }
      v += (noise3(q[0] * k * 0.45, q[1] * k * 0.45, q[2] * k * 0.45, o.seed + 5) - 0.5) * 0.7;
      const w = add(q, dir, (v * o.cell * 0.5 - crack * o.cell * 0.03) * o.rough * clamp(r / o.cell, 0, 1));
      m.vertex(w, 0.5 * Math.exp(-Math.max(0, w[1]) / (o.cell * 0.4)) + crack * 0.32 + (dir[1] < -0.3 ? 0.2 : 0), smooth(0.08, 0.3, v) * 0.45 * (1 - crack));
    }
  }
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j < around; j++) {
    const a = first + i * around + j, b = first + i * around + ((j + 1) % around), c = a + around, d = b + around;
    m.tri(a, b, d, -1.2 * o.cell); m.tri(a, d, c, -1.2 * o.cell);
  }
  if (o.close) {
    const p = line[n - 1]!, top = m.vertex(p, 0, 0.2), base = first + (n - 1) * around;
    for (let j = 0; j < around; j++) m.tri(base + j, base + ((j + 1) % around), top, -1e9);
  }
}
