// Marks of a lesson in the world: boxes to hover in, pads, lines to follow. One mesh per step, thin luminous strokes instead of solid walls.
import { BufferAttribute, BufferGeometry, Color, Group, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import type { Vec3 } from '../core/types';
import { AFTER, glow, MISS, NEXT } from './guide';
import { headingQuat } from './lessons/model';
import { makeTrack, type GroundFn } from './lessons/track';
import type { MarkerDef } from './lessons/types';
import { clamp } from './maths';

const COLORS: Record<NonNullable<MarkerDef['color']>, Color> = { target: NEXT, info: AFTER, warn: MISS, done: new Color(0.3, 0.55, 0.45) };
const a = new Vector3();
const b = new Vector3();
const u = new Vector3();
const v = new Vector3();
const d = new Vector3();
const m = new Matrix4();
const UP = new Vector3(0, 1, 0);

class Strokes {
  readonly pos: number[] = [];
  readonly fade: number[] = [];
  readonly tint: number[] = [];
  readonly index: number[] = [];
  private color = NEXT;
  use(c: Color): void { this.color = c; }
  vertex(p: Vector3, fade: number): number {
    this.pos.push(p.x, p.y, p.z);
    this.fade.push(fade);
    this.tint.push(this.color.r, this.color.g, this.color.b);
    return this.fade.length - 1;
  }
  quad(i: number, j: number, k: number, l: number): void { this.index.push(i, j, k, i, k, l); }
  /** Square rod from p to q. */
  rod(p: Vector3, q: Vector3, w: number, f0: number, f1 = f0): void {
    d.subVectors(q, p).normalize();
    u.crossVectors(d, Math.abs(d.y) > 0.9 ? v.set(1, 0, 0) : UP).normalize().multiplyScalar(w / 2);
    v.crossVectors(d, u).normalize().multiplyScalar(w / 2);
    const c = new Vector3();
    const ring = (at: Vector3, f: number): number[] => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => this.vertex(c.copy(at).addScaledVector(u, x).addScaledVector(v, y), f));
    const r0 = ring(p, f0), r1 = ring(q, f1);
    for (let i = 0; i < 4; i++) this.quad(r0[i], r0[(i + 1) % 4], r1[(i + 1) % 4], r1[i]);
  }
  /** Edge of a box: strong at the corners, faint between them, so the box reads without fencing the view. */
  edge(p: Vector3, q: Vector3, w: number): void {
    const l = p.distanceTo(q), k = Math.min(0.3, 1.1 / l);
    const p1 = p.clone().lerp(q, k), q1 = q.clone().lerp(p, k);
    this.rod(p, p1, w, 0.9); this.rod(q, q1, w, 0.9); this.rod(p1, q1, w * 0.45, 0.28);
  }
  chevron(at: Vector3, dir: Vector3, up: Vector3, size: number, fade: number): void {
    u.crossVectors(dir, up);
    if (u.lengthSq() < 1e-4) u.set(1, 0, 0);
    u.normalize();
    const c = new Vector3();
    const p = (x: number, z: number): number => this.vertex(c.copy(at).addScaledVector(u, x * size).addScaledVector(dir, -z * size), fade);
    const i = [p(-0.5, 0.3), p(0, -0.18), p(0.5, 0.3), p(0.5, 0.52), p(0, 0.06), p(-0.5, 0.52)];
    this.index.push(i[0], i[1], i[4], i[0], i[4], i[5], i[1], i[2], i[3], i[1], i[3], i[4]);
  }
  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('aFade', new BufferAttribute(new Float32Array(this.fade), 1));
    g.setAttribute('aTint', new BufferAttribute(new Float32Array(this.tint), 3));
    g.setIndex(this.index);
    return g;
  }
}

function box(s: Strokes, k: MarkerDef, at: Vec3, w: number): void {
  const [x, y, z] = k.size ?? [4, 2, 4];
  m.makeRotationFromQuaternion(new Quaternion(...headingQuat(k.heading ?? 0))).setPosition(at[0], at[1], at[2]);
  const corner = (i: number): Vector3 => new Vector3((i & 1 ? x : -x) / 2, (i & 2 ? y : -y) / 2, (i & 4 ? z : -z) / 2).applyMatrix4(m);
  for (const [i, j] of y > 0.01 ? [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] : [[0, 1], [4, 5], [0, 4], [1, 5]]) s.edge(corner(i), corner(j), w);
}

function add(s: Strokes, k: MarkerDef, ground: GroundFn): void {
  s.use(COLORS[k.color ?? 'target']);
  const at = k.at ?? [0, 0, 0];
  switch (k.kind) {
    case 'box': box(s, k, at, clamp(Math.min(...(k.size ?? [4, 2, 4])) * 0.014, 0.012, 0.05)); break;
    case 'pad': {
      const y = Math.max(at[1], ground(at[0], at[2])) + 0.04;
      box(s, { ...k, size: [k.size?.[0] ?? 3, 0, k.size?.[2] ?? 3] }, [at[0], y, at[2]], 0.06);
      break;
    }
    case 'ring': {
      const r = (k.size?.[0] ?? 2) / 2, n = 40;
      const heading = ((k.heading ?? 0) * Math.PI) / 180, pitch = ((k.pitch ?? 0) * Math.PI) / 180;
      const dir = new Vector3(Math.sin(heading) * Math.cos(pitch), Math.sin(pitch), -Math.cos(heading) * Math.cos(pitch));
      const side = new Vector3(Math.cos(heading), 0, Math.sin(heading)), up = new Vector3().crossVectors(side, dir).normalize();
      const p = (i: number, out: Vector3): Vector3 => out.set(at[0], at[1], at[2]).addScaledVector(side, Math.cos((i / n) * 2 * Math.PI) * r).addScaledVector(up, Math.sin((i / n) * 2 * Math.PI) * r);
      for (let i = 0; i < n; i++) s.rod(p(i, new Vector3()), p(i + 1, new Vector3()), clamp(r * 0.04, 0.015, 0.08), 0.85);
      break;
    }
    case 'arrow': {
      const h = ((k.heading ?? 0) * Math.PI) / 180, size = k.size?.[0] ?? 1.4;
      d.set(Math.sin(h), 0, -Math.cos(h));
      const dir = d.clone(), y = Math.max(at[1], ground(at[0], at[2]) + 0.05);
      for (let i = 0; i < 3; i++) s.chevron(a.set(at[0], y, at[2]).addScaledVector(dir, (i - 1) * size * 0.75), dir, UP, size, 0.45 + 0.22 * i);
      break;
    }
    case 'beam': {
      const h = k.size?.[1] ?? 24, r = (k.size?.[0] ?? 0.4) / 2, y = Math.max(at[1], ground(at[0], at[2]));
      s.rod(a.set(at[0], y, at[2]).clone(), b.set(at[0], y + h, at[2]).clone(), r, 0.7, 0);
      break;
    }
    case 'path': case 'line': {
      if (!k.path) break;
      const t = makeTrack(k.path, ground), p: Vec3 = [0, 0, 0], tn: Vec3 = [0, 0, 0];
      if (k.kind === 'line') {
        for (let x = 0; x < t.length; x += 1.5) {
          t.at(x, p); a.set(...p);
          t.at(Math.min(t.length, x + 0.9), p);
          s.rod(a.clone(), b.set(...p).clone(), 0.05, 0.6);
        }
        break;
      }
      const gap = clamp(t.length / 60, 1.8, 3.5);
      for (let x = gap / 2; x < t.length; x += gap) {
        t.at(x, p); t.tangent(x, tn);
        const dir = new Vector3(...tn), up = new Vector3().crossVectors(new Vector3().crossVectors(dir, UP), dir);
        // Slightly below the line, so that the pilot who flies it sees the arrows and not their edges.
        s.chevron(a.set(p[0], p[1], p[2]).addScaledVector(up, -0.35), dir, up, 0.7, 0.6);
      }
      break;
    }
  }
}

export class LessonMarkers {
  readonly root = new Group();
  private readonly material = glow();
  private mesh: Mesh | null = null;
  private seen = 0;
  constructor() { this.root.name = 'lesson markers'; this.material.uniforms.uNear.value = 1.6; }

  show(list: readonly MarkerDef[], ground: GroundFn): void {
    this.clear();
    if (!list.length) return;
    const s = new Strokes();
    for (const k of list) add(s, k, ground);
    this.mesh = new Mesh(s.build(), this.material);
    this.mesh.renderOrder = 20;
    this.root.add(this.mesh);
    this.seen = 0;
  }
  private clear(): void { if (!this.mesh) return; this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh = null; }
  update(dt: number, exposure: number): void {
    this.seen += dt;
    // New marks light up for a moment and catch the eye.
    this.material.uniforms.uLevel.value = ((0.8 + 0.9 * Math.exp(-this.seen * 2.5)) / Math.max(1e-4, exposure));
  }
  dispose(): void { this.clear(); this.root.removeFromParent(); this.material.dispose(); }
}
