// Readable flight telemetry computed from the raw state block. One mutable object, no allocations per frame.
// Shared by the lessons, the trick detector, freestyle and the coach.
import { S } from '../../sim/gen';
import type { Sticks, Vec3 } from '../../core/types';

const DEG = 180 / Math.PI;
/** Wraps an angle in degrees to -180..180. */
export const wrap180 = (a: number): number => { const w = (a + 180) % 360; return (w < 0 ? w + 360 : w) - 180; };
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
/** Compass heading in degrees of the direction (x, z). */
export const compass = (x: number, z: number): number => Math.atan2(x, -z) * DEG;
export const headingDir = (deg: number): [x: number, z: number] => [Math.sin(deg / DEG), -Math.cos(deg / DEG)];

export class Flight {
  /** Seconds since reset() of this object, and the last step. */
  t = 0; dt = 0;
  x = 0; y = 0; z = 0;
  vx = 0; vy = 0; vz = 0;
  qx = 0; qy = 0; qz = 0; qw = 1;
  /** Body axes in the world: up, right, forward. */
  ux = 0; uy = 1; uz = 0;
  rx = 1; ry = 0; rz = 0;
  fx = 0; fy = 0; fz = -1;
  speed = 0; hspeed = 0;
  /** deg/s, + roll right, + nose down, + yaw right */
  wr = 0; wp = 0; wy = 0;
  spr = 0; spp = 0; spy = 0;
  gyr = 0; gyp = 0; gyy = 0;
  /** 0 level .. 180 upside down */
  tilt = 0;
  /** + right wing down, -180..180 */
  bank = 0;
  /** Nose above the horizon, deg */
  nose = 0;
  /** Compass heading of the nose (kept while the nose points straight up or down) and of the ground track. */
  heading = 0; course = 0;
  /** course - heading, deg. 0 below 1.5 m/s. */
  slip = 0;
  agl = 0;
  g = 1;
  propwash = 0;
  vbat = 0;
  soc = 1;
  armed = false; contact = false; crashed = false; landed = false;
  roll = 0; pitch = 0; yaw = 0; throttle = 0;
  private started = false;

  reset(): void { this.t = 0; this.dt = 0; this.started = false; }

  update(s: Float32Array, k: Sticks, dt: number): void {
    this.dt = dt;
    this.t += dt;
    this.x = s[S.px]; this.y = s[S.py]; this.z = s[S.pz];
    this.vx = s[S.vx]; this.vy = s[S.vy]; this.vz = s[S.vz];
    const x = (this.qx = s[S.qx]), y = (this.qy = s[S.qy]), z = (this.qz = s[S.qz]), w = (this.qw = s[S.qw]);
    this.rx = 1 - 2 * (y * y + z * z); this.ry = 2 * (x * y + w * z); this.rz = 2 * (x * z - w * y);
    this.ux = 2 * (x * y - w * z); this.uy = 1 - 2 * (x * x + z * z); this.uz = 2 * (y * z + w * x);
    this.fx = -2 * (x * z + w * y); this.fy = -2 * (y * z - w * x); this.fz = -(1 - 2 * (x * x + y * y));
    this.hspeed = Math.hypot(this.vx, this.vz);
    this.speed = Math.hypot(this.hspeed, this.vy);
    this.wr = -s[S.wz] * DEG; this.wp = -s[S.wx] * DEG; this.wy = -s[S.wy] * DEG;
    this.spr = s[S.sp_roll]; this.spp = s[S.sp_pitch]; this.spy = s[S.sp_yaw];
    this.gyr = s[S.gyro_roll]; this.gyp = s[S.gyro_pitch]; this.gyy = s[S.gyro_yaw];
    this.tilt = Math.acos(clamp(this.uy, -1, 1)) * DEG;
    this.bank = Math.atan2(-this.ry, this.uy) * DEG;
    this.nose = Math.asin(clamp(this.fy, -1, 1)) * DEG;
    if (Math.abs(this.fy) < 0.985 || !this.started) this.heading = compass(this.fx, this.fz);
    if (this.hspeed > 0.3) this.course = compass(this.vx, this.vz);
    this.slip = this.hspeed > 1.5 ? wrap180(this.course - this.heading) : 0;
    this.agl = s[S.agl];
    this.g = s[S.gforce];
    this.propwash = s[S.propwash];
    this.vbat = s[S.vbat]; this.soc = s[S.soc];
    this.armed = s[S.armed] > 0.5; this.contact = s[S.in_contact] > 0.5; this.crashed = s[S.crashed] > 0.5; this.landed = s[S.landed] > 0.5;
    this.roll = k.roll; this.pitch = k.pitch; this.yaw = k.yaw; this.throttle = k.throttle;
    this.started = true;
  }
  dist(p: Vec3): number { return Math.hypot(this.x - p[0], this.y - p[1], this.z - p[2]); }
  /** Angle between the nose and the direction to a point, horizontally. Signed, + means the point is to the right. */
  bearingTo(p: Vec3): number { return wrap180(compass(p[0] - this.x, p[2] - this.z) - this.heading); }
}

/**
 * Counts changes of direction per axis with a hysteresis of 3 % travel. Smooth pilots need few corrections; the number does not depend on how far
 * the sticks move, so a hard roll is not punished.
 */
export class StickMeter {
  /** Direction changes per second over the last seconds, all four axes. */
  rate = 0;
  /** Direction changes since reset. */
  reversals = 0;
  seconds = 0;
  private readonly peak = new Float32Array(4);
  private readonly dir = new Int8Array(4);
  constructor(private readonly eps = 0.03) {}
  reset(): void { this.rate = 0; this.reversals = 0; this.seconds = 0; this.peak.fill(0); this.dir.fill(0); }
  private axis(i: number, v: number): number {
    const d = v - this.peak[i];
    if (this.dir[i] === 0) { if (Math.abs(d) > this.eps) { this.dir[i] = d > 0 ? 1 : -1; this.peak[i] = v; } return 0; }
    if (d * this.dir[i] > 0) { this.peak[i] = v; return 0; }
    if (Math.abs(d) > this.eps) { this.dir[i] = -this.dir[i]; this.peak[i] = v; return 1; }
    return 0;
  }
  update(k: Sticks, dt: number): void {
    if (dt <= 0) return;
    const n = this.axis(0, k.roll) + this.axis(1, k.pitch) + this.axis(2, k.yaw) + this.axis(3, k.throttle * 2);
    this.reversals += n;
    this.seconds += dt;
    const a = Math.min(1, dt / 2.5);
    this.rate += (n / dt - this.rate) * a;
  }
  /** 0..100 */
  get score(): number { return smoothScore(this.seconds > 1 ? this.reversals / this.seconds : 0); }
}
/** Around 2 corrections per second is calm (87), 5 is busy (63), 10 is a fight (32). */
export const smoothScore = (perSecond: number): number => 100 * Math.exp(-Math.pow(perSecond / 9, 1.3));
