// Move, turn and scale handles. The math works on rays, the picture is drawn by the overlay. No scene objects.
import * as THREE from 'three';
import type { Vec3 } from '../core/types';
import type { Overlay } from './overlay';

export type GizmoMode = 'move' | 'rotate' | 'scale';
export type Handle = 'x' | 'y' | 'z' | 'xy' | 'yz' | 'xz' | 'free' | 'rx' | 'ry' | 'rz' | 'sx' | 'sy' | 'sz' | 's';
export const AXIS_COLOR = { x: '#f0503c', y: '#43c07c', z: '#58a6f5' } as const;
const HOT = '#ffc629';
/** Length of the arrows and radius of the rings in pixels. */
const ARM = 92, RING = 84, YAW_RING = 118, PLANE = 34;

const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Parameter of the point on the line `o + t * d` that is closest to the ray. */
export function lineParam(o: THREE.Vector3, d: THREE.Vector3, ray: THREE.Ray): number | null {
  const w = o.clone().sub(ray.origin), b = d.dot(ray.direction), den = 1 - b * b;
  if (den < 1e-4) return null;
  return (b * w.dot(ray.direction) - w.dot(d)) / den;
}
export function planeHit(o: THREE.Vector3, n: THREE.Vector3, ray: THREE.Ray, min = 0.02): THREE.Vector3 | null {
  const den = n.dot(ray.direction);
  if (Math.abs(den) < min) return null;
  const t = o.clone().sub(ray.origin).dot(n) / den;
  return t > 0 ? ray.origin.clone().addScaledVector(ray.direction, t) : null;
}

export interface GizmoDrag {
  handle: Handle;
  /** Result of the current pointer position, relative to the start of the drag. Null while the ray misses. */
  move(ray: THREE.Ray, px: number, py: number): { translate?: THREE.Vector3; angle?: number; axis?: THREE.Vector3; scale?: Vec3 } | null;
}

export class Gizmo {
  mode: GizmoMode = 'move';
  readonly pivot = V();
  /** Orientation of the handles: identity in world space. */
  readonly frame = new THREE.Quaternion();
  hover: Handle | null = null;
  active: Handle | null = null;
  visible = false;
  /** Which handles make sense for the selection: spawns only turn around Y, gates without object cannot be scaled in depth. */
  allow: (h: Handle) => boolean = () => true;
  private readonly ax = { x: V(), y: V(), z: V() };

  private axes(): { x: THREE.Vector3; y: THREE.Vector3; z: THREE.Vector3 } {
    this.ax.x.set(1, 0, 0).applyQuaternion(this.frame); this.ax.y.set(0, 1, 0).applyQuaternion(this.frame); this.ax.z.set(0, 0, 1).applyQuaternion(this.frame);
    return this.ax;
  }
  private handles(): Handle[] {
    const all: Handle[] = this.mode === 'move' ? ['free', 'xz', 'xy', 'yz', 'x', 'y', 'z', 'ry'] : this.mode === 'rotate' ? ['rx', 'ry', 'rz'] : ['s', 'sx', 'sy', 'sz'];
    return all.filter(this.allow);
  }
  private planeAxes(h: 'xy' | 'yz' | 'xz'): [THREE.Vector3, THREE.Vector3, THREE.Vector3] {
    const a = this.axes();
    return h === 'xy' ? [a.x, a.y, a.z] : h === 'yz' ? [a.y, a.z, a.x] : [a.x, a.z, a.y];
  }
  /** Planes sit in the quadrant that faces the camera. */
  private planeCorner(h: 'xy' | 'yz' | 'xz', o: Overlay, s: number): THREE.Vector3[] {
    const [a, b] = this.planeAxes(h);
    const to = o.eye.clone().sub(this.pivot);
    const p = a.clone().multiplyScalar(Math.sign(to.dot(a)) || 1), q = b.clone().multiplyScalar(Math.sign(to.dot(b)) || 1);
    const i = s * 14, k = s * (14 + PLANE);
    return [[i, i], [k, i], [k, k], [i, k]].map(([u, v]) => this.pivot.clone().addScaledVector(p, u).addScaledVector(q, v));
  }

  /** The handle under a pixel. */
  pick(o: Overlay, px: number, py: number): Handle | null {
    if (!this.visible) return null;
    const s = o.scaleAt(this.pivot);
    const c = o.project(this.pivot.x, this.pivot.y, this.pivot.z);
    if (!c) return null;
    const a = this.axes();
    const list = this.handles();
    let best: { h: Handle; d: number } | null = null;
    const offer = (h: Handle, d: number, reach: number): void => { if (list.includes(h) && d < reach && (!best || d < best.d)) best = { h, d }; };
    const center = Math.hypot(px - c.x, py - c.y);
    if (list.includes('free') && center < 11) return 'free';
    if (list.includes('s') && center < 12) return 's';
    for (const h of ['xz', 'xy', 'yz'] as const) {
      if (!list.includes(h) || Math.abs(this.planeAxes(h)[2].dot(o.dir)) < 0.18) continue;
      const q = this.planeCorner(h, o, s).map((p) => o.project(p.x, p.y, p.z));
      if (q.every((p) => p) && inside(q as { x: number; y: number }[], px, py)) offer(h, 3, 4);
    }
    for (const k of ['x', 'y', 'z'] as const) {
      const tip = this.pivot.clone().addScaledVector(a[k], s * ARM);
      const e = o.project(tip.x, tip.y, tip.z);
      if (e && Math.hypot(e.x - c.x, e.y - c.y) > 14) { offer(k, segDist(px, py, c, e, 0.16), 8); offer(`s${k}` as Handle, segDist(px, py, c, e, 0.16), 9); }
    }
    for (const k of ['x', 'y', 'z'] as const) {
      const h = `r${k}` as Handle;
      if (!list.includes(h)) continue;
      const [u, v] = ringBasis(a[k]);
      const r = s * (this.mode === 'move' ? YAW_RING : RING);
      let d = Infinity;
      let prev: { x: number; y: number } | null = null;
      for (let i = 0; i <= 60; i++) {
        const t = (i / 60) * Math.PI * 2;
        const off = u.clone().multiplyScalar(Math.cos(t) * r).addScaledVector(v, Math.sin(t) * r);
        // The far half of a ring is not drawn in rotate mode, so it cannot be grabbed either
        const p = this.mode === 'rotate' && off.dot(o.dir) > r * 0.08 ? null : o.project(this.pivot.x + off.x, this.pivot.y + off.y, this.pivot.z + off.z);
        if (p && prev) d = Math.min(d, segDist(px, py, prev, p, 0));
        prev = p;
      }
      offer(h, d + 1, 8);
    }
    return (best as { h: Handle } | null)?.h ?? null;
  }

  /** Starts a drag. `snapT` rounds distances and `snapA` angles in degrees, both may be changed while dragging (Ctrl). */
  start(h: Handle, o: Overlay, px: number, py: number): GizmoDrag | null {
    const ray = o.ray(px, py);
    const a = this.axes();
    const p0 = this.pivot.clone();
    const s = o.scaleAt(p0);
    this.active = h;
    if (h === 'x' || h === 'y' || h === 'z') {
      const d = a[h].clone();
      const t0 = lineParam(p0, d, ray);
      return t0 === null ? null : { handle: h, move: (r) => { const t = lineParam(p0, d, r); return t === null ? null : { translate: d.clone().multiplyScalar(t - t0) }; } };
    }
    if (h === 'xy' || h === 'yz' || h === 'xz') {
      const n = this.planeAxes(h)[2].clone();
      const q0 = planeHit(p0, n, ray);
      return q0 && { handle: h, move: (r) => { const q = planeHit(p0, n, r); return q && { translate: q.sub(q0) }; } };
    }
    if (h === 'rx' || h === 'ry' || h === 'rz') {
      const n = a[h[1] as 'x' | 'y' | 'z'].clone();
      const q0 = planeHit(p0, n, ray, 0.12);
      if (q0) {
        const v0 = q0.sub(p0);
        let last = 0, turns = 0;
        return { handle: h, move: (r) => {
          const q = planeHit(p0, n, r, 0.02);
          if (!q) return null;
          q.sub(p0);
          let t = Math.atan2(v0.clone().cross(q).dot(n), v0.dot(q));
          if (t - last > Math.PI) turns--; else if (t - last < -Math.PI) turns++;
          last = t; t += turns * 2 * Math.PI;
          return { angle: (t * 180) / Math.PI, axis: n };
        } };
      }
      // Ring seen from the side: pull along it on the screen
      return { handle: h, move: (_r, x, y) => ({ angle: ((x - px) - (y - py)) * 0.6, axis: n }) };
    }
    if (h === 's') return { handle: h, move: (_r, x, y) => { const k = Math.exp(((x - px) - (y - py)) * 0.006); return { scale: [k, k, k] }; } };
    if (h === 'sx' || h === 'sy' || h === 'sz') {
      const k = h[1] as 'x' | 'y' | 'z', d = a[k].clone();
      const t0 = lineParam(p0, d, ray) ?? s * ARM;
      const from = Math.abs(t0) < s * 10 ? s * 10 * (Math.sign(t0) || 1) : t0;
      return { handle: h, move: (r) => { const t = lineParam(p0, d, r); if (t === null) return null; const f = Math.max(0.02, t / from); return { scale: [k === 'x' ? f : 1, k === 'y' ? f : 1, k === 'z' ? f : 1] }; } };
    }
    return { handle: 'free', move: () => null };
  }

  draw(o: Overlay): void {
    if (!this.visible) return;
    const c = o.project(this.pivot.x, this.pivot.y, this.pivot.z);
    if (!c) return;
    const s = o.scaleAt(this.pivot), a = this.axes();
    const list = this.handles(), hot = this.active ?? this.hover;
    const on = (h: Handle): boolean => list.includes(h) && (!this.active || this.active === h);
    const under = 'rgb(17 23 26 / .55)';
    const ring = (h: 'rx' | 'ry' | 'rz', r: number): void => {
      if (!on(h)) return;
      const k = h[1] as 'x' | 'y' | 'z', [u, v] = ringBasis(a[k]);
      const front = this.mode === 'rotate' ? o.dir : undefined;
      o.circle(this.pivot, u, v, s * r, { color: under, width: hot === h ? 6 : 4.5 }, 0, Math.PI * 2, 72, front);
      o.circle(this.pivot, u, v, s * r, { color: hot === h ? HOT : AXIS_COLOR[k], width: hot === h ? 3.5 : 2.25, alpha: this.mode === 'move' && hot !== h ? 0.75 : 1 }, 0, Math.PI * 2, 72, front);
    };
    if (this.mode === 'move') ring('ry', YAW_RING);
    for (const h of ['xz', 'xy', 'yz'] as const) {
      if (!on(h) || Math.abs(this.planeAxes(h)[2].dot(o.dir)) < 0.18) continue;
      const q = this.planeCorner(h, o, s).map((p) => p.toArray() as Vec3);
      const color = hot === h ? HOT : h === 'xz' ? AXIS_COLOR.y : h === 'xy' ? AXIS_COLOR.z : AXIS_COLOR.x;
      o.fill(q, color, hot === h ? 0.55 : 0.3);
      o.poly(q, { color, width: 1.5 }, true);
    }
    if (this.mode !== 'rotate') {
      const order = (['x', 'y', 'z'] as const).slice().sort((p, q) => a[q].dot(o.dir) - a[p].dot(o.dir));
      for (const k of order) {
        const h = (this.mode === 'move' ? k : `s${k}`) as Handle;
        if (!on(h)) continue;
        const tip = this.pivot.clone().addScaledVector(a[k], s * ARM), from = this.pivot.clone().addScaledVector(a[k], s * 12);
        const e = o.project(tip.x, tip.y, tip.z), f = o.project(from.x, from.y, from.z);
        if (!e || !f || Math.hypot(e.x - c.x, e.y - c.y) < 14) continue;
        const color = hot === h ? HOT : AXIS_COLOR[k];
        o.line(from, tip, { color: under, width: hot === h ? 7 : 5.5 });
        o.line(from, tip, { color, width: hot === h ? 4 : 3 });
        const g = o.ctx, ang = Math.atan2(e.y - f.y, e.x - f.x);
        g.save(); g.translate(e.x, e.y); g.rotate(ang); g.fillStyle = color; g.strokeStyle = under; g.lineWidth = 1.5; g.setLineDash([]);
        g.beginPath();
        if (this.mode === 'move') { g.moveTo(13, 0); g.lineTo(-4, 7); g.lineTo(-4, -7); g.closePath(); } else g.rect(-6, -6, 12, 12);
        g.fill(); g.stroke(); g.restore();
      }
    } else for (const h of ['rx', 'rz', 'ry'] as const) ring(h, RING);
    if (on('free') || on('s')) {
      const h: Handle = this.mode === 'scale' ? 's' : 'free';
      if (h === 's') { const g = o.ctx; g.beginPath(); g.rect(c.x - 7, c.y - 7, 14, 14); g.fillStyle = hot === h ? HOT : '#ffffff'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = under; g.stroke(); } else o.dot(c.x, c.y, hot === h ? 8 : 6.5, hot === h ? HOT : '#ffffff', under);
    }
  }
}

function ringBasis(n: THREE.Vector3): [THREE.Vector3, THREE.Vector3] {
  const u = Math.abs(n.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
  u.addScaledVector(n, -u.dot(n)).normalize();
  return [u, n.clone().cross(u)];
}
export function segDist(px: number, py: number, a: { x: number; y: number }, b: { x: number; y: number }, from: number): number {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1;
  const t = Math.min(1, Math.max(from, ((px - a.x) * dx + (py - a.y) * dy) / l));
  return Math.hypot(px - a.x - dx * t, py - a.y - dy * t);
}
function inside(q: readonly { x: number; y: number }[], x: number, y: number): boolean {
  let sign = 0;
  for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length];
    const c = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
    if (c !== 0) { if (sign && Math.sign(c) !== sign) return false; sign = Math.sign(c); }
  }
  return true;
}
