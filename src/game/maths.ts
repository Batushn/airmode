// Small allocation-free helpers shared by the game modules.
import { Matrix4, Quaternion, Vector3 } from 'three';

export const DEG = Math.PI / 180;
export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Frame rate independent smoothing factor for a time constant. */
export const ease = (dt: number, tau: number): number => (tau <= 0 ? 1 : 1 - Math.exp(-dt / tau));
export const wrapPi = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

const UP = new Vector3(0, 1, 0);
const f = new Vector3();
const g = new Vector3();
const r = new Vector3();
const u = new Vector3();
const dq = new Quaternion();
const m = new Matrix4();

/** Rotation that looks along `dir` (-Z) with the horizon level. `dir` must not be vertical. */
export function levelLook(dir: Vector3, out: Quaternion): Quaternion {
  f.copy(dir).normalize();
  r.crossVectors(f, UP);
  if (r.lengthSq() < 1e-10) r.set(1, 0, 0);
  r.normalize();
  u.crossVectors(r, f);
  m.makeBasis(r, u, f.negate());
  return out.setFromRotationMatrix(m);
}

/**
 * Points a camera at things without ever flipping. A plain lookAt turns by 180 degrees when the target passes overhead. Here the view turns by
 * the shortest rotation and the horizon is levelled gently, with less force the steeper the view is.
 */
export class Tracker {
  readonly quat = new Quaternion();
  private started = false;
  reset(): void { this.started = false; }
  /** @param tau time constant of the pan, 0 follows exactly */
  aim(dir: Vector3, dt: number, tau = 0, level = 0.35): Quaternion {
    if (dir.lengthSq() < 1e-8) return this.quat;
    if (!this.started) { this.started = true; return levelLook(dir, this.quat); }
    g.copy(dir).normalize();
    f.set(0, 0, -1).applyQuaternion(this.quat);
    dq.setFromUnitVectors(f, g);
    if (tau > 0) dq.slerp(IDENTITY, 1 - ease(dt, tau));
    this.quat.premultiply(dq);
    // roll against the horizon around the view direction
    f.set(0, 0, -1).applyQuaternion(this.quat);
    const flat = 1 - f.y * f.y;
    if (flat > 1e-6) {
      r.set(1, 0, 0).applyQuaternion(this.quat);
      u.set(0, 1, 0).applyQuaternion(this.quat);
      const roll = Math.atan2(r.y, u.y);
      dq.setFromAxisAngle(f, roll * ease(dt, level) * flat * flat);
      this.quat.premultiply(dq);
    }
    return this.quat.normalize();
  }
}
export const IDENTITY = new Quaternion();
