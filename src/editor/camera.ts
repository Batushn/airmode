// Camera of the designer: fly with WASD and the mouse, orbit, pan, zoom to the cursor, focus, and a map view from above.
import * as THREE from 'three';
import type { Vec3 } from '../core/types';

const DEG = Math.PI / 180;
export interface CameraState { pos: Vec3; yaw: number; pitch: number; /** distance to the point that orbit and focus use */ dist: number; top: boolean; topHeight: number }
export type FlyKey = 'forward' | 'back' | 'left' | 'right' | 'up' | 'down';
export const TOP_FOV = 16;
export const FLY_FOV = 60;

const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ');

export class EditorCamera {
  readonly keys = new Set<FlyKey>();
  fast = false;
  slow = false;
  /** Multiplier the user sets. */
  speed = 1;
  pos = new THREE.Vector3(0, 12, 26);
  /** radians */
  yaw = 0; pitch = -0.38;
  dist = 24;
  top = false;
  topHeight = 300;
  private readonly vel = new THREE.Vector3();
  private readonly want = new THREE.Vector3();
  private goal: { pos: THREE.Vector3; yaw: number; pitch: number; topHeight: number; t: number } | null = null;
  /** Lowest height above the ground, set by the editor. */
  floor: ((x: number, z: number) => number) | null = null;
  /** Size of the map, scales the base speed. */
  extent = 200;
  private before: CameraState | null = null;

  get fov(): number { return this.top ? TOP_FOV : FLY_FOV; }
  forward(out: THREE.Vector3): THREE.Vector3 { return out.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)); }
  private right(out: THREE.Vector3): THREE.Vector3 { return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); }
  pivot(out = new THREE.Vector3()): THREE.Vector3 { return this.forward(out).multiplyScalar(this.dist).add(this.pos); }
  /** Metres per second at the current setting. Small maps are flown slower. */
  baseSpeed(): number { return Math.min(28, Math.max(2.2, this.extent * 0.09)) * this.speed; }

  look(dx: number, dy: number, height: number): void {
    if (this.top) { this.pan(dx, dy, height); return; }
    this.goal = null;
    const k = (this.fov * DEG) / height * 1.6;
    this.yaw -= dx * k;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * k, -89 * DEG, 89 * DEG);
  }
  orbit(dx: number, dy: number, height: number): void {
    if (this.top) { this.pan(dx, dy, height); return; }
    this.goal = null;
    const p = this.pivot(_u).clone();
    this.look(dx * 1.6, dy * 1.6, height);
    this.pos.copy(p).addScaledVector(this.forward(_f), -this.dist);
  }
  /** Drags the scene so that the point under the cursor stays there. */
  pan(dx: number, dy: number, height: number): void {
    this.goal = null;
    if (this.top) {
      const m = (2 * this.topHeight * Math.tan((TOP_FOV * DEG) / 2)) / height;
      this.right(_r); _f.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this.pos.addScaledVector(_r, -dx * m).addScaledVector(_f, dy * m);
      return;
    }
    const m = (2 * this.dist * Math.tan((FLY_FOV * DEG) / 2)) / height;
    this.right(_r); this.forward(_f); _u.crossVectors(_r, _f);
    this.pos.addScaledVector(_r, -dx * m).addScaledVector(_u, dy * m);
  }
  /** `at` is the point under the cursor, the wheel moves towards it. */
  zoom(steps: number, at: THREE.Vector3 | null): void {
    this.goal = null;
    const k = Math.pow(0.86, steps);
    if (this.top) {
      const h = THREE.MathUtils.clamp(this.topHeight * k, 8, 6000);
      if (at) { const s = 1 - h / this.topHeight; this.pos.x += (at.x - this.pos.x) * s; this.pos.z += (at.z - this.pos.z) * s; }
      this.topHeight = h;
      return;
    }
    if (at) {
      const d = this.pos.distanceTo(at);
      const move = THREE.MathUtils.clamp(d * (1 - k), -this.extent * 0.3, Math.max(0, d - 0.6));
      _f.copy(at).sub(this.pos).normalize();
      this.pos.addScaledVector(_f, move);
      this.dist = Math.max(0.6, d - move);
    } else this.pos.addScaledVector(this.forward(_f), Math.sign(steps) * Math.min(Math.abs(steps), 4) * Math.max(0.5, this.baseSpeed() * 0.18));
  }
  /** Moves to a view of a box. Keeps the direction, so repeated presses do not spin the world. */
  focus(box: THREE.Box3, instant = false): void {
    const c = box.getCenter(new THREE.Vector3());
    const r = Math.max(0.6, box.getSize(_u).length() / 2);
    const pitch = Math.min(this.pitch, -14 * DEG);
    const d = r / Math.tan((FLY_FOV * DEG) / 2) * 1.25 + 0.5;
    const pos = this.top ? new THREE.Vector3(c.x, this.pos.y, c.z)
      : c.clone().add(new THREE.Vector3(Math.sin(this.yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(this.yaw) * Math.cos(pitch)).multiplyScalar(d));
    this.dist = d;
    this.goTo({ pos, yaw: this.yaw, pitch: this.top ? this.pitch : pitch, topHeight: Math.max(12, (r * 1.7) / Math.tan((TOP_FOV * DEG) / 2)) }, instant);
  }
  goTo(g: { pos: THREE.Vector3; yaw: number; pitch: number; topHeight?: number }, instant = false): void {
    let dy = (g.yaw - this.yaw) % (2 * Math.PI);
    if (dy > Math.PI) dy -= 2 * Math.PI; else if (dy < -Math.PI) dy += 2 * Math.PI;
    const goal = { pos: g.pos.clone(), yaw: this.yaw + dy, pitch: g.pitch, topHeight: g.topHeight ?? this.topHeight, t: 0 };
    if (instant) { this.pos.copy(goal.pos); this.yaw = goal.yaw; this.pitch = goal.pitch; this.topHeight = goal.topHeight; this.goal = null; } else this.goal = goal;
  }
  setTop(on: boolean): void {
    if (on === this.top) return;
    this.goal = null;
    this.vel.set(0, 0, 0);
    if (on) {
      this.before = this.save();
      const c = this.pivot();
      this.topHeight = THREE.MathUtils.clamp(this.dist * 6, 60, this.extent * 5);
      this.pos.set(c.x, c.y, c.z);
      this.yaw = Math.round(this.yaw / (Math.PI / 2)) * (Math.PI / 2);
      this.top = true;
    } else {
      this.top = false;
      const b = this.before;
      this.pitch = b?.pitch ?? -0.5; this.dist = b?.dist ?? 30;
      // Look at what was in the middle of the map view
      const c = this.pos.clone();
      this.pos.copy(c).addScaledVector(this.forward(_f), -this.dist);
    }
  }

  /** Returns true while something moves. */
  update(dt: number): boolean {
    const g = this.goal;
    if (g) {
      g.t += dt;
      const k = 1 - Math.exp(-dt * 11);
      this.pos.lerp(g.pos, k); this.yaw += (g.yaw - this.yaw) * k; this.pitch += (g.pitch - this.pitch) * k; this.topHeight += (g.topHeight - this.topHeight) * k;
      if (g.t > 0.7) { this.pos.copy(g.pos); this.yaw = g.yaw; this.pitch = g.pitch; this.topHeight = g.topHeight; this.goal = null; }
    }
    this.want.set(0, 0, 0);
    if (this.keys.size) {
      this.goal = null;
      this.right(_r);
      if (this.top) _f.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); else this.forward(_f);
      if (this.keys.has('forward')) this.want.add(_f);
      if (this.keys.has('back')) this.want.sub(_f);
      if (this.keys.has('right')) this.want.add(_r);
      if (this.keys.has('left')) this.want.sub(_r);
      if (!this.top) { if (this.keys.has('up')) this.want.y += 1; if (this.keys.has('down')) this.want.y -= 1; }
      const v = this.top ? this.topHeight * 0.22 * this.speed : this.baseSpeed();
      if (this.want.lengthSq() > 0) this.want.normalize().multiplyScalar(v * (this.fast ? 3.5 : this.slow ? 0.25 : 1));
      if (this.top) { if (this.keys.has('up')) this.zoom(dt * 6, null); if (this.keys.has('down')) this.zoom(-dt * 6, null); }
    }
    this.vel.lerp(this.want, 1 - Math.exp(-dt * 12));
    const moving = this.vel.lengthSq() > 1e-5;
    if (moving) this.pos.addScaledVector(this.vel, dt);
    if (!this.top && this.floor) { const y = this.floor(this.pos.x, this.pos.z) + 0.25; if (this.pos.y < y) this.pos.y = y; }
    return moving || !!this.goal;
  }
  /** Writes the transform. In the map view the camera hangs high above with a narrow lens, which is as good as orthographic. */
  apply(cam: THREE.PerspectiveCamera): void {
    if (this.top) { cam.position.set(this.pos.x, this.pos.y + this.topHeight, this.pos.z); _e.set(-Math.PI / 2, this.yaw, 0); } else { cam.position.copy(this.pos); _e.set(this.pitch, this.yaw, 0); }
    cam.quaternion.setFromEuler(_e);
    cam.updateMatrixWorld();
  }
  save(): CameraState { return { pos: this.pos.toArray(), yaw: this.yaw, pitch: this.pitch, dist: this.dist, top: this.top, topHeight: this.topHeight }; }
  load(s: CameraState): void { this.goal = null; this.pos.set(...s.pos); this.yaw = s.yaw; this.pitch = s.pitch; this.dist = s.dist; this.top = s.top; this.topHeight = s.topHeight; }
}
