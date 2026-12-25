// Autopilot that flies like a pilot: it only moves the four sticks. It records the ghosts of the lessons, and the tests let it take every lesson.
import type { Sticks, Vec3 } from '../../core/types';
import { clamp, compass, headingDir, wrap180, type Flight } from './flight';
import { DEFAULT_RATES } from './model';
import { gateLine, makeTrack, Track, type GroundFn } from './track';
import type { DemoOp } from './types';

const G = 9.80665, DEG = 180 / Math.PI;

/** Stick deflection for a rotation rate, inverse of the rate curve of the tune. */
export type RateInverse = (axis: 0 | 1 | 2, dps: number) => number;
export const defaultRateInverse: RateInverse = (_axis, dps) => {
  const c = DEFAULT_RATES.center, m = DEFAULT_RATES.max - c, r = Math.min(Math.abs(dps), DEFAULT_RATES.max);
  return Math.sign(dps) * ((-c + Math.sqrt(c * c + 4 * m * r)) / (2 * m));
};
/** Inverse of any monotonic curve, tabulated once. */
export function tabulateRates(curve: (axis: 0 | 1 | 2, stick: number) => number): RateInverse {
  const N = 128, tab = [0, 1, 2].map((a) => Float32Array.from({ length: N + 1 }, (_, i) => curve(a as 0 | 1 | 2, i / N)));
  return (axis, dps) => {
    const t = tab[axis], r = Math.abs(dps);
    if (r >= t[N]) return Math.sign(dps);
    let lo = 0, hi = N;
    while (lo + 1 < hi) { const m = (lo + hi) >> 1; if (t[m] <= r) lo = m; else hi = m; }
    return (Math.sign(dps) * (lo + (r - t[lo]) / Math.max(1e-3, t[hi] - t[lo]))) / N;
  };
}

/** Speed limit along a curve from lateral and longitudinal acceleration. */
function speedProfile(t: Track, speed: number, lat: number, accel: number, start: number, stop: boolean): Float32Array {
  const n = t.n, v = new Float32Array(n), P = t.p;
  const look = 4;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - look), b = Math.min(n - 1, i + look), m = i;
    const ax = P[m * 3] - P[a * 3], ay = P[m * 3 + 1] - P[a * 3 + 1], az = P[m * 3 + 2] - P[a * 3 + 2];
    const bx = P[b * 3] - P[m * 3], by = P[b * 3 + 1] - P[m * 3 + 1], bz = P[b * 3 + 2] - P[m * 3 + 2];
    const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz);
    const k = la > 0.01 && lb > 0.01 ? Math.hypot(bx / lb - ax / la, by / lb - ay / la, bz / lb - az / la) / ((la + lb) / 2) : 0;
    v[i] = Math.min(speed, Math.sqrt(lat / Math.max(k, 1e-4)));
  }
  v[0] = Math.min(v[0], Math.max(1.5, start));
  if (stop) v[n - 1] = 0.4;
  for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * accel * (t.s[i] - t.s[i - 1])));
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * accel * 0.8 * (t.s[i + 1] - t.s[i])));
  return v;
}

export interface PilotOut extends Sticks { arm: boolean }
export interface AutoPilotOptions {
  rates?: RateInverse; hover: number;
  /** Stick for a specific thrust in m/s2 along the body axis. Without it the simple model of the demo craft is used. */
  thrust?: (a: number) => number;
  /** INPUT.mode */
  mode?: number; angle_limit?: number; ground?: GroundFn;
  /** Firmness of the hands, 1 = machine. Around 0.4 it corrects as softly as a person has to who sees everything a quarter of a second late. */
  firm?: number;
  /** Share of the usual speed through gates. */
  pace?: number;
}

export class AutoPilot {
  readonly out: PilotOut = { roll: 0, pitch: 0, yaw: 0, throttle: 0, arm: false };
  mode: number;
  private ops: DemoOp[] = [];
  private index = 0;
  private opT = 0;
  private fresh = true;
  private hover = 0.3;
  private rates: RateInverse = defaultRateInverse;
  private limit = 60;
  private firm = 1;
  private pace = 1;
  private readonly ground: GroundFn;
  private lift: (a: number) => number = (a) => this.hover * Math.pow(a / G, 1 / 1.6);
  // op state
  private track: Track | null = null;
  private profile: Float32Array | null = null;
  private s = 0;
  private acc = 0;
  private heading = 0;
  private hold: Vec3 = [0, 0, 0];
  private phase = 0;
  private spin = 0;
  private readonly plane: Vec3 = [0, 0, 0];
  private vint = 0;
  /** Real thrust relative to the table: air from the side, a sagging battery and drag all end up here. Learned in flight. */
  private gain = 1;
  private asked = G;
  private want = 0;
  private readonly before: Vec3 = [0, 0, 0];
  private readonly a: Vec3 = [0, 0, 0];
  private readonly q: Vec3 = [0, 0, 0];
  private readonly q2: Vec3 = [0, 0, 0];
  private readonly tan: Vec3 = [0, 0, 0];
  private readonly tan2: Vec3 = [0, 0, 0];

  constructor(o: AutoPilotOptions) { this.mode = o.mode ?? 0; this.ground = o.ground ?? (() => 0); this.configure(o); }
  /** Another drone or another tune under the same program. */
  configure(o: Partial<AutoPilotOptions>): void {
    if (o.rates) this.rates = o.rates;
    if (o.hover) this.hover = o.hover;
    if (o.thrust) this.lift = o.thrust;
    if (o.angle_limit) this.limit = o.angle_limit;
    if (o.firm) this.firm = o.firm;
    if (o.pace) this.pace = o.pace;
  }
  get hoverThrottle(): number { return this.hover; }
  get done(): boolean { return this.index >= this.ops.length; }
  /** Current operation, for diagnostics. */
  get op(): DemoOp | undefined { return this.ops[this.index]; }
  /** Starts a program. Keeps the arm switch and the learned hover throttle. */
  run(ops: DemoOp[]): void { this.ops = ops; this.index = 0; this.opT = 0; this.fresh = true; }

  update(f: Flight, dt: number): PilotOut {
    const op = this.ops[this.index];
    this.learn(f, dt);
    if (!op) {
      if (this.out.arm && !f.landed && f.agl > 0.12) this.station(f, this.hold, this.heading, dt);
      else { this.out.roll = this.out.pitch = this.out.yaw = this.out.throttle = 0; }
      return this.out;
    }
    if (this.fresh) { this.begin(op, f); this.fresh = false; }
    this.opT += dt;
    const o = this.out, r0 = o.roll, p0 = o.pitch, y0 = o.yaw, t0 = o.throttle, done = this.fly(op, f, dt);
    // Fingers have inertia. Without it the radio sends spikes and the motors answer them
    if (op.do !== 'sticks' && f.armed) {
      const k = Math.min(1, dt / 0.022);
      o.roll = r0 + (o.roll - r0) * k; o.pitch = p0 + (o.pitch - p0) * k; o.yaw = y0 + (o.yaw - y0) * k; o.throttle = t0 + (o.throttle - t0) * Math.min(1, dt / 0.03);
    }
    if (done) {
      this.index++; this.opT = 0; this.fresh = true;
      if (this.done) { this.hold[0] = f.x; this.hold[1] = f.y; this.hold[2] = f.z; this.heading = f.heading; }
    }
    return this.out;
  }

  /** Compares the thrust it asked for with the acceleration that came. */
  private learn(f: Flight, dt: number): void {
    const b = this.before, ax = (f.vx - b[0]) / dt, ay = (f.vy - b[1]) / dt + G, az = (f.vz - b[2]) / dt, got = ax * f.ux + ay * f.uy + az * f.uz;
    b[0] = f.vx; b[1] = f.vy; b[2] = f.vz;
    if (this.want > 3) this.asked += (this.want - this.asked) * Math.min(1, dt / 0.05);
    if (f.contact || !f.armed) this.gain = 1;
    else if (this.want > 3 && got > 0 && got < 150 && Math.abs(f.wr) + Math.abs(f.wp) < 160) this.gain = clamp(this.gain + (clamp((this.gain * got) / this.asked, 0.4, 2.5) - this.gain) * Math.min(1, dt / 0.35), 0.6, 1.9);
    this.want = 0;
  }
  private begin(op: DemoOp, f: Flight): void {
    this.acc = 0; this.phase = 0; this.s = 0; this.spin = 0;
    this.heading = f.heading;
    this.hold[0] = f.x; this.hold[1] = f.y; this.hold[2] = f.z;
    if (op.do === 'race' || op.do === 'fly') {
      const t = (this.track = op.do === 'race' ? new Track(gateLine(op.gates, op.laps ?? 1, [f.x, f.y, f.z])) : makeTrack(op.path, this.ground));
      const lead = t.at(0, this.q), d = Math.hypot(lead[0] - f.x, lead[1] - f.y, lead[2] - f.z);
      this.phase = d < 1.2 || f.hspeed > 3 ? 1 : 0;
      // Indoors there is no room to drift wide
      const speed = op.do === 'race' ? Math.min(op.speed, Math.max(op.speed * this.pace, ...op.gates.map((g) => (g.min_speed ?? 0) * 1.2))) : op.speed;
      this.profile = speedProfile(t, speed, speed < 3 ? 1.6 : Math.max(5, speed * 1.35), (op.do === 'fly' ? op.accel : 9) ?? 5, this.phase ? f.speed : 1.5, op.do === 'fly' && (op.stop ?? false));
    }
    if (op.do === 'follow') this.track = makeTrack(op.path, this.ground);
    if (op.do === 'loop') { const [x, z] = headingDir(op.heading); this.plane[0] = -z; this.plane[1] = 0; this.plane[2] = x; this.heading = op.heading; }
  }

  private fly(op: DemoOp, f: Flight, dt: number): boolean {
    const o = this.out;
    switch (op.do) {
      case 'wait': if (o.arm && f.agl > 0.12) this.station(f, this.hold, this.heading, dt); else o.roll = o.pitch = o.yaw = o.throttle = 0; return this.opT >= op.s;
      // The switch has to go off once when an attempt was refused
      case 'arm': o.arm = f.armed || this.opT % 0.8 > 0.1; o.roll = o.pitch = o.yaw = o.throttle = 0; return f.armed && this.opT > 0.3;
      case 'disarm': o.arm = false; o.roll = o.pitch = o.yaw = o.throttle = 0; return this.opT > 0.3;
      case 'sticks': {
        const v = sampleKeys(op.keys, this.opT, o);
        if (!v) return true;
        return this.opT >= op.s;
      }
      case 'hover': {
        const h = op.look ? compass(op.look[0] - f.x, op.look[2] - f.z) : op.heading ?? this.heading;
        this.station(f, op.at, h, dt);
        const near = f.dist(op.at) < 0.45 && f.speed < 0.7 && Math.abs(wrap180(h - f.heading)) < 8;
        if (near) this.acc += dt;
        return this.acc >= op.s || this.opT > op.s + 25;
      }
      case 'climb': this.hold[1] = op.to; this.station(f, this.hold, this.heading, dt); return Math.abs(f.y - op.to) < 0.5 && Math.abs(f.vy) < 0.8;
      case 'level': {
        this.a[0] = 0; this.a[2] = 0; this.a[1] = G + clamp(-f.vy * 3, -6, 14);
        this.attitude(f, this.a, this.heading);
        return this.opT >= op.s;
      }
      case 'recover': {
        // Upright first, and only as much throttle as helps
        this.a[0] = clamp(-f.vx * 0.8, -4, 4); this.a[2] = clamp(-f.vz * 0.8, -4, 4); this.a[1] = G + clamp(-f.vy * 3, -3, 26);
        this.attitude(f, this.a, f.heading);
        if (f.uy < 0.3) o.throttle = 0;
        return this.opT >= op.s;
      }
      case 'spin': {
        this.heading += op.rate * dt;
        this.hold[1] = op.to;
        this.station(f, this.hold, f.heading, dt);
        o.yaw = this.rates(2, op.rate);
        return this.opT >= op.s;
      }
      case 'cone': {
        this.heading += op.spin * dt;
        const [tx, tz] = headingDir(this.heading), s = Math.sin(op.tilt / DEG), c = Math.cos(op.tilt / DEG), sg = Math.sign(op.spin);
        // Nose along the tangent, thrust towards the centre
        this.aim(f, -tz * s * sg, c, tx * s * sg, tx, tz, op.spin);
        this.thrust(Math.abs(f.uy) > 0.97 ? 0.5 : op.accel);
        return this.opT >= op.s;
      }
      case 'punch': { const [hx, hz] = headingDir(this.heading), k = Math.tan((op.lean ?? 0) / DEG); this.a[0] = hx * k; this.a[1] = 1; this.a[2] = hz * k; this.attitude(f, this.a, this.heading); o.throttle = this.raw(op.throttle); return this.opT >= op.s; }
      case 'rates': o.roll = this.rates(0, op.roll ?? 0); o.pitch = this.rates(1, op.pitch ?? 0); o.yaw = this.rates(2, op.yaw ?? 0); o.throttle = this.raw(op.throttle); return this.opT >= op.s;
      case 'rotate': {
        const w = op.axis === 'roll' ? f.wr : op.axis === 'pitch' ? f.wp : f.wy;
        this.acc += w * dt;
        const left = Math.abs(op.deg) - this.acc * Math.sign(op.deg);
        const lead = Math.abs(w) * 0.045;
        const r = Math.sign(op.deg) * clamp((left - lead) * 14, 60, op.rate);
        o.roll = op.axis === 'roll' ? this.rates(0, r) : 0; o.pitch = op.axis === 'pitch' ? this.rates(1, r) : 0; o.yaw = op.axis === 'yaw' ? this.rates(2, r) : this.rates(2, op.yaw ?? 0);
        o.throttle = this.raw(op.throttle);
        return left <= lead + 4;
      }
      case 'follow': return this.chase(op, f, dt);
      case 'race': case 'fly': return this.follow(op.do === 'fly' ? op.look : undefined, f, dt);
      case 'loop': return this.loop(op, f, dt);
      case 'land': {
        const h = this.ground(op.at[0], op.at[2]);
        const top = Math.max(op.at[1], h), above = f.y - top, d = Math.hypot(f.x - op.at[0], f.z - op.at[2]);
        if (f.landed || (f.contact && this.opT > 1) || above < 0.06) { o.throttle = 0; o.roll = o.pitch = o.yaw = 0; this.acc += dt; if (this.acc > 0.4) return true; return false; }
        const want = d < 0.35 || above < 0.6 ? -clamp(above * 0.55, 0.28, 1.5) : 0;
        this.q[0] = op.at[0]; this.q[1] = f.y + want * 0.55; this.q[2] = op.at[2];
        this.station(f, this.q, this.heading, dt, want);
        return this.opT > 40;
      }
    }
  }

  /** Flies to a point and holds it, with the given vertical speed. */
  private station(f: Flight, at: Vec3, heading: number, dt: number, vy = 0): void {
    const ex = at[0] - f.x, ez = at[2] - f.z, d = Math.hypot(ex, ez);
    // Far away: as fast as it can still stop; close: proportional
    const w = this.firm, k = d > 0.01 ? Math.min(d * 1.15 * w, Math.sqrt(d * 6 * w), this.mode === 1 ? 5 : 7) / d : 0;
    this.vint = clamp(this.vint + (at[1] - f.y + (vy - f.vy) * 0.3) * dt * 1.2 * w, -3, 3);
    this.a[0] = clamp((ex * k - f.vx) * 2.6 * w, -9, 9);
    this.a[2] = clamp((ez * k - f.vz) * 2.6 * w, -9, 9);
    this.a[1] = G + (clamp((at[1] - f.y) * 4, -5, 7) + (vy - f.vy) * 3.2) * w + this.vint;
    this.attitude(f, this.a, heading);
  }

  private follow(look: 'path' | Vec3 | number | undefined, f: Flight, dt: number): boolean {
    const t = this.track!, prof = this.profile!;
    if (this.phase === 0) {
      t.at(0, this.q);
      t.tangent(0, this.tan);
      this.station(f, this.q, look === undefined || look === 'path' ? compass(this.tan[0], this.tan[2]) : typeof look === 'number' ? look : compass(look[0] - f.x, look[2] - f.z), dt);
      if (f.dist(this.q) < 0.8 && f.speed < 1.5) this.phase = 1;
      return false;
    }
    this.s = t.closest(f.x, f.y, f.z, this.s, 0.8, 6);
    const v0 = this.speedAt(prof, t, this.s + f.speed * 0.12), v1 = this.speedAt(prof, t, this.s + f.speed * 0.12 + 0.8);
    const at = t.at(this.s, this.q), tn = t.tangent(this.s, this.tan);
    const ahead = this.s + f.speed * 0.13, h = 1.6;
    // centripetal acceleration from the turn of the tangent a little ahead
    const u1 = t.tangent(ahead + h, this.tan2);
    const kx1 = u1[0], ky1 = u1[1], kz1 = u1[2];
    const u0 = t.tangent(ahead - h, this.tan2);
    const v = f.speed, k = (v * v) / (2 * h), along = clamp(((v1 * v1 - v0 * v0) / 1.6), -8, 8);
    const c = 0.25 + 0.0106 * v, w = this.firm;
    this.vint = clamp(this.vint + (at[1] - f.y) * dt * 1.5, -3, 3);
    this.a[0] = (kx1 - u0[0]) * k + ((tn[0] * v0 - f.vx) * 2.6 + clamp(at[0] - f.x, -2, 2) * 3) * w + tn[0] * along + f.vx * c;
    this.a[1] = (ky1 - u0[1]) * k + ((tn[1] * v0 - f.vy) * 3.2 + clamp(at[1] - f.y, -2, 2) * 5) * w + tn[1] * along + f.vy * c + G + this.vint;
    this.a[2] = (kz1 - u0[2]) * k + ((tn[2] * v0 - f.vz) * 2.6 + clamp(at[2] - f.z, -2, 2) * 3) * w + tn[2] * along + f.vz * c;
    // Never push downwards harder than free fall here, that would flip the craft
    if (this.a[1] < 1.2) this.a[1] = 1.2;
    let head = this.heading;
    if (look === undefined || look === 'path') { const q = t.tangent(this.s + Math.max(1, v * 0.22), this.tan2); if (Math.hypot(q[0], q[2]) > 0.25) head = compass(q[0], q[2]); }
    else if (typeof look === 'number') head = look;
    else head = compass(look[0] - f.x, look[2] - f.z);
    const turn = wrap180(head - this.heading) / Math.max(dt, 1e-3);
    if (Math.abs(turn) < 600) this.spin += (clamp(turn, -250, 250) - this.spin) * Math.min(1, dt / 0.12);
    this.heading = head;
    this.attitude(f, this.a, head, this.spin * 0.8);
    return this.s >= t.length - 0.6 || this.opT > 240;
  }
  /** Behind a moving target, nose on it. The target starts like the one of the tracking goal. */
  private chase(op: Extract<DemoOp, { do: 'follow' }>, f: Flight, dt: number): boolean {
    const t = this.track!;
    this.s += op.speed * dt * clamp(this.s / 6 + 0.25, 0, 1);
    const m = t.at(this.s, this.q), b = t.at(Math.max(0, this.s - op.gap), this.q2), tn = t.tangent(Math.max(0, this.s - op.gap), this.tan), v = this.s > op.gap ? op.speed : 0;
    this.a[0] = clamp((tn[0] * v + (b[0] - f.x) * 1.2 - f.vx) * 2.4, -9, 9);
    this.a[2] = clamp((tn[2] * v + (b[2] - f.z) * 1.2 - f.vz) * 2.4, -9, 9);
    this.a[1] = G + clamp((b[1] + op.height - f.y) * 4, -5, 7) - f.vy * 3.2;
    const head = compass(m[0] - f.x, m[2] - f.z);
    this.spin += (clamp(wrap180(head - this.heading) / Math.max(dt, 1e-3), -200, 200) - this.spin) * Math.min(1, dt / 0.12);
    this.heading = head;
    this.attitude(f, this.a, head, this.spin * 0.6);
    return this.opT > op.s;
  }
  private speedAt(p: Float32Array, t: Track, s: number): number {
    const i = clamp(Math.round((clamp(s, 0, t.length) / t.length) * (t.n - 1)), 0, t.n - 1);
    return p[i];
  }

  /** Vertical circles: the thrust vector stays in the plane of the loop, so there is no trouble with headings while upside down. */
  private loop(op: Extract<DemoOp, { do: 'loop' }>, f: Flight, dt: number): boolean {
    const [hx, hz] = headingDir(op.heading), cx = op.at[0], cy = op.at[1], cz = op.at[2];
    const u = (f.x - cx) * hx + (f.z - cz) * hz, w = f.y - cy, side = (f.x - cx) * -hz + (f.z - cz) * hx;
    const vu = f.vx * hx + f.vz * hz, vs = f.vx * -hz + f.vz * hx;
    const o = this.out;
    const dirSign = op.dir === 'power' ? 1 : -1;
    if (this.phase === 0) {
      // Run in: tangent below the centre (power loop) or above it (matty)
      const y = cy - dirSign * op.r;
      const lead = op.dir === 'power' ? 0.8 : -0.4;
      this.a[0] = hx * (op.speed - vu) * 2.5 + hz * (side * 2.4 + vs * 2.6);
      this.a[2] = hz * (op.speed - vu) * 2.5 - hx * (side * 2.4 + vs * 2.6);
      this.a[1] = G + clamp((y - f.y) * 5 - f.vy * 3.5, -6, 10);
      this.attitude(f, this.a, op.heading);
      if (u > -lead) { this.phase = op.dir === 'power' ? 2 : 1; this.acc = 0; }
      return false;
    }
    if (this.phase === 1) {
      // Matty: throttle off and flip forwards onto the back
      this.acc += f.wp * dt;
      o.roll = 0; o.yaw = 0; o.throttle = 0.02;
      o.pitch = this.rates(1, clamp((165 - this.acc - f.wp * 0.045) * 14, 80, 640));
      if (this.acc > 150) { this.phase = 2; this.acc = 0; }
      return false;
    }
    // angle on the circle, 0 at the entry, growing in the direction of flight
    const ang = op.dir === 'power' ? Math.atan2(u, -w) : Math.atan2(u, w);
    if (ang > 0.5 && ang < 2.5) this.spin = 1;
    const r = Math.max(0.5, Math.hypot(u, w)), nu = -u / r, nw = -w / r;
    const tu = nw * dirSign, tw = -nu * dirSign;
    // Centre direction where the craft will be once the attitude has followed
    const lead = (f.speed * 0.05) / r;
    const cu = nu * Math.cos(lead) - tu * Math.sin(lead), cw = nw * Math.cos(lead) - tw * Math.sin(lead);
    const vt = vu * tu + f.vy * tw, vr = vu * nu + f.vy * nw;
    const ar = Math.max(vt, op.speed * 0.8) ** 2 / op.r + (r - op.r) * 6 - vr * 4;
    const at = (op.speed - vt) * 3;
    const au = cu * ar + tu * at, aw = cw * ar + tw * at + G;
    // Attitude: up along (au, aw) in the plane, right vector fixed
    const l = Math.hypot(au, aw) || 1, upx = (hx * au) / l, upy = aw / l, upz = (hz * au) / l;
    // Error about the right axis: signed angle from the current up to the wanted up
    const px = this.plane[0], pz = this.plane[2];
    const crossR = (f.uy * upz - f.uz * upy) * px + (f.ux * upy - f.uy * upx) * pz, dot = f.ux * upx + f.uy * upy + f.uz * upz;
    let e = Math.atan2(crossR, dot) * DEG; // + means nose up
    // Turn on in the direction of the loop when the wanted attitude is almost opposite
    if (dirSign > 0 && e < -150) e += 360; else if (dirSign < 0 && e > 150) e -= 360;
    o.pitch = this.rates(1, clamp(-e * 11, -660, 660));
    // Keep the wing axis square to the plane of the loop, in every attitude
    o.roll = this.rates(0, clamp(-(px * f.ux + pz * f.uz) * DEG * 7, -200, 200));
    o.yaw = this.rates(2, clamp(-(px * f.fx + pz * f.fz) * DEG * 6, -200, 200));
    this.thrust(l * clamp(dot, 0.1, 1));
    const finish = op.dir === 'power' ? this.spin === 1 && ang < 0.35 && ang > -0.6 : this.spin === 1 && (ang > 2.95 || ang < -2.2);
    return finish || this.opT > 14;
  }

  /** Turns a wanted specific force (world, m/s^2) and heading into sticks. */
  private attitude(f: Flight, a: Vec3, heading: number, yawRate = 0): void {
    // Too high in a fast turn means less thrust, not more bank
    const o = this.out, ay = Math.max(a[1], 0.55 * Math.min(G, Math.hypot(a[0], a[2]))), l = Math.hypot(a[0], ay, a[2]) || 1;
    let ux = a[0] / l, uy = ay / l, uz = a[2] / l;
    const maxTilt = this.mode === 1 ? 32 : 78, tilt = Math.acos(clamp(uy, -1, 1)) * DEG;
    if (tilt > maxTilt) { const h = Math.hypot(ux, uz) || 1, s = Math.sin(maxTilt / DEG); ux = (ux / h) * s; uz = (uz / h) * s; uy = Math.cos(maxTilt / DEG); }
    const [hx, hz] = headingDir(heading);
    if (this.mode >= 1 && this.mode < 5) {
      const [cx, cz] = headingDir(f.heading);
      const fwd = Math.asin(clamp(ux * cx + uz * cz, -1, 1)) * DEG, right = Math.asin(clamp(ux * -cz + uz * cx, -1, 1)) * DEG;
      o.pitch = clamp(fwd / this.limit, -1, 1); o.roll = clamp(right / this.limit, -1, 1);
      o.yaw = this.rates(2, clamp(wrap180(heading - f.heading) * 3 + yawRate, -220, 220));
    } else this.aim(f, ux, uy, uz, hx, hz, yawRate);
    const push = Math.max(0, a[0] * f.ux + a[1] * f.uy + a[2] * f.uz);
    this.thrust(push);
  }
  /** Rate commands towards an attitude given by its up vector and the horizontal direction of the nose. */
  private aim(f: Flight, ux: number, uy: number, uz: number, hx: number, hz: number, yawRate: number): void {
    const o = this.out;
    // right = forward x up, forward = up x right
    let rx = -hz * uy, ry = hz * ux - hx * uz, rz = hx * uy;
    const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
    const fx = uy * rz - uz * ry, fy = uz * rx - ux * rz, fz = ux * ry - uy * rx;
    // Rotation error in the body frame, from the vectors: sum of current x wanted
    const ex = (f.ry * rz - f.rz * ry) + (f.uy * uz - f.uz * uy) + (f.fy * fz - f.fz * fy);
    const ey = (f.rz * rx - f.rx * rz) + (f.uz * ux - f.ux * uz) + (f.fz * fx - f.fx * fz);
    const ez = (f.rx * ry - f.ry * rx) + (f.ux * uy - f.uy * ux) + (f.fx * fy - f.fy * fx);
    const tr = f.rx * rx + f.ry * ry + f.rz * rz + f.ux * ux + f.uy * uy + f.uz * uz + f.fx * fx + f.fy * fy + f.fz * fz;
    const sin = Math.hypot(ex, ey, ez) / 2, ang = Math.atan2(sin, (tr - 1) / 2) * DEG, k = sin > 1e-4 ? ang / (2 * sin) : DEG / 2;
    const er = (ex * f.rx + ey * f.ry + ez * f.rz) * k, eu = (ex * f.ux + ey * f.uy + ez * f.uz) * k, ef = (ex * f.fx + ey * f.fy + ez * f.fz) * k;
    // Rotation about right + = nose up, about up + = yaw left, about forward + = roll right
    // The turn itself is fed forward on all three axes: a banked quad turns with pitch and yaw together
    const w = this.firm;
    o.roll = this.rates(0, clamp(ef * 7.5 * w - yawRate * f.fy, -620, 620));
    o.pitch = this.rates(1, clamp(-er * 7.5 * w + yawRate * f.ry, -620, 620));
    o.yaw = this.rates(2, clamp(-eu * 5 * w + yawRate * f.uy, -380, 380));
  }
  private thrust(a: number): void {
    this.want = a;
    this.out.throttle = clamp(this.lift(a / this.gain), 0, 1);
  }
  /** Programs give the throttle for a craft with 8.5 times its weight in thrust; others get the stick that pushes as hard. */
  private raw(k: number): number { return k <= 0.02 ? 0 : k >= 0.99 ? 1 : clamp(this.lift(8.5 * G * Math.pow(k, 1.6)), 0, 1); }
}

/** Linear interpolation of stick keyframes with a soft in and out. Returns false past the end. */
export function sampleKeys(keys: readonly { t: number; roll?: number; pitch?: number; yaw?: number; throttle?: number }[], t: number, out: Sticks): boolean {
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1].t <= t) i++;
  const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)], d = b.t - a.t;
  const f0 = d > 0 ? clamp((t - a.t) / d, 0, 1) : 1, f = f0 * f0 * (3 - 2 * f0);
  const mix = (p: number | undefined, q: number | undefined, base: number): number => { const u = p ?? base, w = q ?? u; return u + (w - u) * f; };
  out.roll = mix(a.roll, b.roll, 0); out.pitch = mix(a.pitch, b.pitch, 0); out.yaw = mix(a.yaw, b.yaw, 0); out.throttle = mix(a.throttle, b.throttle, 0);
  return t <= keys[keys.length - 1].t;
}
