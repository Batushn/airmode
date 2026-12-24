// A small, fast quad for demo flights: rate controlled attitude, thrust along the body axis, drag, flat ground. It writes the same state block as the
// real simulator, so a ghost can be flown ahead of time in a few milliseconds and unit tests run without wasm.
import { I, INPUT_COUNT, S, STATE_COUNT } from '../../sim/gen';
import type { Quat, Vec3 } from '../../core/types';
import { clamp, type Flight } from './flight';

const G = 9.80665, RAD = Math.PI / 180;

export interface MiniQuadOptions {
  /** Thrust to weight at full throttle. */ twr?: number;
  /** Rate and thrust response, seconds. */ tau?: number;
  angle_limit?: number;
  ground?: (x: number, z: number) => number;
}
/** "Actual" rates with the defaults of the schema: 70 deg/s around centre, 670 at full stick. */
export const DEFAULT_RATES = { center: 70, max: 670 };
export const actualRate = (stick: number): number => stick * DEFAULT_RATES.center + (DEFAULT_RATES.max - DEFAULT_RATES.center) * stick * Math.abs(stick);

export class MiniQuad {
  readonly state = new Float32Array(STATE_COUNT);
  readonly input = new Float32Array(INPUT_COUNT);
  private readonly p: Vec3 = [0, 0, 0];
  private readonly v: Vec3 = [0, 0, 0];
  private readonly q: Quat = [0, 0, 0, 1];
  private readonly w: Vec3 = [0, 0, 0]; // body rad/s
  private readonly sp: Vec3 = [0, 0, 0]; // pilot deg/s
  private thrust = 0;
  private armed = false;
  private crashed = false;
  private time = 0;
  private readonly twr: number;
  private readonly tau: number;
  private readonly limit: number;
  private readonly ground: (x: number, z: number) => number;
  constructor(o: MiniQuadOptions = {}) {
    this.twr = o.twr ?? 8.5; this.tau = o.tau ?? 0.035; this.limit = o.angle_limit ?? 60; this.ground = o.ground ?? (() => 0);
    this.reset([0, 0, 0], [0, 0, 0, 1]);
  }
  get hoverThrottle(): number { return Math.pow(1 / this.twr, 1 / 1.6); }
  reset(pos: Vec3, quat: Quat): void {
    this.time = 0; this.armed = false; this.crashed = false; this.thrust = 0;
    this.teleport([pos[0], Math.max(pos[1], this.ground(pos[0], pos[2]) + 0.03), pos[2]], quat, [0, 0, 0]);
    this.w.fill(0); this.sp.fill(0);
    this.write(false);
  }
  teleport(pos: Vec3, quat: Quat, vel: Vec3): void {
    for (let i = 0; i < 3; i++) { this.p[i] = pos[i]; this.v[i] = vel[i]; }
    for (let i = 0; i < 4; i++) this.q[i] = quat[i];
    this.write(false);
  }
  step(dt: number): void {
    const n = Math.max(1, Math.ceil(dt / 0.0025));
    let touch = false;
    for (let i = 0; i < n; i++) touch = this.sub(dt / n) || touch;
    this.time += dt;
    this.write(touch);
  }
  private sub(h: number): boolean {
    const inp = this.input, q = this.q, v = this.v, p = this.p, w = this.w;
    const arm = inp[I.arm] > 0.5;
    if (arm && !this.armed && inp[I.throttle] < 0.05 && !this.crashed) this.armed = true;
    if (!arm) this.armed = false;
    const [x, y, z, qw] = q;
    const ux = 2 * (x * y - qw * z), uy = 1 - 2 * (x * x + z * z), uz = 2 * (y * z + qw * x);
    const ry = 2 * (x * y + qw * z), fy = -2 * (y * z - qw * x);
    const sp = this.sp;
    if (inp[I.mode] >= 1 && inp[I.mode] < 5) {
      const bank = Math.atan2(-ry, uy) / RAD, down = -Math.asin(clamp(fy, -1, 1)) / RAD;
      sp[0] = clamp((inp[I.roll] * this.limit - bank) * 9, -600, 600);
      sp[1] = clamp((inp[I.pitch] * this.limit - down) * 9, -600, 600);
    } else { sp[0] = actualRate(inp[I.roll]); sp[1] = actualRate(inp[I.pitch]); }
    sp[2] = actualRate(inp[I.yaw]);
    const k = this.armed ? Math.min(1, h / this.tau) : 0;
    w[0] += (-sp[1] * RAD - w[0]) * k; w[1] += (-sp[2] * RAD - w[1]) * k; w[2] += (-sp[0] * RAD - w[2]) * k;
    const cmd = this.armed ? this.twr * G * Math.pow(clamp(inp[I.throttle], 0, 1), 1.6) + 0.35 : 0;
    this.thrust += (cmd - this.thrust) * Math.min(1, h / 0.04);
    const sv = Math.hypot(v[0], v[1], v[2]), c = 0.25 + 0.0106 * sv;
    v[0] += (ux * this.thrust - v[0] * c) * h;
    v[1] += (uy * this.thrust - G - v[1] * c) * h;
    v[2] += (uz * this.thrust - v[2] * c) * h;
    for (let i = 0; i < 3; i++) p[i] += v[i] * h;
    const hx = w[0] * h * 0.5, hy = w[1] * h * 0.5, hz = w[2] * h * 0.5;
    const nx = q[0] + q[3] * hx + q[1] * hz - q[2] * hy, ny = q[1] + q[3] * hy + q[2] * hx - q[0] * hz;
    const nz = q[2] + q[3] * hz + q[0] * hy - q[1] * hx, nw = q[3] - q[0] * hx - q[1] * hy - q[2] * hz;
    const l = Math.hypot(nx, ny, nz, nw);
    q[0] = nx / l; q[1] = ny / l; q[2] = nz / l; q[3] = nw / l;
    const floor = this.ground(p[0], p[2]) + 0.03;
    if (p[1] <= floor) {
      if (v[1] < -5 || uy < 0.5 || Math.hypot(v[0], v[2]) > 9) { this.crashed = true; this.armed = false; }
      p[1] = floor;
      if (v[1] < 0) v[1] = v[1] < -0.6 ? -0.15 * v[1] : 0;
      const f = Math.exp(-6 * h);
      v[0] *= f; v[2] *= f;
      // The legs level the craft
      const yaw = Math.atan2(2 * (q[0] * q[2] + q[3] * q[1]), 1 - 2 * (q[0] * q[0] + q[1] * q[1]));
      const s = Math.min(1, h * 25);
      if (uy > 0.5) {
        const ty = Math.sin(yaw / 2), tw = Math.cos(yaw / 2), sg = ty * q[1] + tw * q[3] < 0 ? -1 : 1;
        q[0] += (0 - q[0]) * s; q[1] += (ty * sg - q[1]) * s; q[2] += (0 - q[2]) * s; q[3] += (tw * sg - q[3]) * s;
      }
      return true;
    }
    return false;
  }
  private write(contact: boolean): void {
    const s = this.state, [x, y, z, qw] = this.q, v = this.v;
    s[S.time] = this.time;
    s[S.px] = this.p[0]; s[S.py] = this.p[1]; s[S.pz] = this.p[2];
    s[S.qx] = x; s[S.qy] = y; s[S.qz] = z; s[S.qw] = qw;
    s[S.vx] = v[0]; s[S.vy] = v[1]; s[S.vz] = v[2];
    s[S.wx] = this.w[0]; s[S.wy] = this.w[1]; s[S.wz] = this.w[2];
    s[S.sp_roll] = this.sp[0]; s[S.sp_pitch] = this.sp[1]; s[S.sp_yaw] = this.sp[2];
    s[S.gyro_roll] = -this.w[2] / RAD; s[S.gyro_pitch] = -this.w[0] / RAD; s[S.gyro_yaw] = -this.w[1] / RAD;
    s[S.gforce] = this.thrust / G;
    s[S.agl] = this.p[1] - this.ground(this.p[0], this.p[2]);
    s[S.fc_throttle] = this.input[I.throttle];
    s[S.vbat] = 24; s[S.soc] = 1;
    s[S.armed] = this.armed ? 1 : 0; s[S.crashed] = this.crashed ? 1 : 0;
    s[S.in_contact] = contact ? 1 : 0;
    s[S.landed] = contact && Math.hypot(v[0], v[1], v[2]) < 0.15 ? 1 : 0;
    const climb = v[1], sink = -climb;
    // Falling into the own wake with thrust on
    s[S.propwash] = clamp((sink - 4) / 8, 0, 1) * clamp(this.input[I.throttle] * 3 - 0.3, 0, 1) * (Math.hypot(v[0], v[2]) < 4 ? 1 : 0.3);
  }
}

/** Yaw only orientation for a compass heading in degrees. */
export const headingQuat = (deg: number): Quat => { const a = (-deg * RAD) / 2; return [0, Math.sin(a), 0, Math.cos(a)]; };
/** Attitude from heading, nose-up and right-bank angles in degrees. */
export function attitudeQuat(heading: number, nose: number, bank: number): Quat {
  const a = (-heading * RAD) / 2, b = (nose * RAD) / 2, c = (-bank * RAD) / 2;
  const [sa, ca, sb, cb, sc, cc] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)];
  // Y(a) * X(b) * Z(c)
  return [ca * sb * cc + sa * cb * sc, sa * cb * cc - ca * sb * sc, ca * cb * sc - sa * sb * cc, ca * cb * cc + sa * sb * sc];
}
export type FlightSource = { state: Float32Array; input: Float32Array; step(dt: number): void; reset(p: Vec3, q: Quat): void; teleport(p: Vec3, q: Quat, v: Vec3): void };
export type { Flight };
