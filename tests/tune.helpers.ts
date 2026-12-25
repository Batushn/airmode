// Flies a preset through the manoeuvres a tuner uses, on the real simulator: controller, radio link, battery and airframe together.
// tests/tune.test.ts locks the results, tools/tune-check.mjs prints them.
import type { DroneConfig, Vec3 } from '../src/core/types';
import { toSimParams } from '../src/drone/physics';
import { I, P, S } from '../src/sim/gen';
import type { Wasm } from '../src/sim/wasm';

export type Axis = 0 | 1 | 2;
export const AXES = ['roll', 'pitch', 'yaw'] as const;
const DT = 1 / 1000, START: Vec3 = [0, 1500, 0];

export interface Step {
  /** Rate the stick asks for, deg/s. */
  target: number;
  /** Gyro behind the setpoint at half of the rate, ms. */
  delay: number;
  /** 10 to 90 % of the gyro, ms. */
  rise: number;
  /** Peak above the asked rate, %. */
  over: number;
  /** From the stick movement until the rate stays within 5 %, of slow craft within 5 deg/s, ms. */
  settle: number;
}
export interface Flip { /** 360 degrees from the start of the stick movement, s. */ time: number; /** Rate against the direction of the flip after centring, % of the flip rate. */ bounce: number; /** Until the rate stays below 3 % of the flip rate, ms after centring. */ settle: number }
export interface Shake { /** Error of roll and pitch from 10 to 60 Hz, both axes together, deg/s RMS. */ rms: number; peak: number; /** Strongest frequency of the error, Hz. */ hz: number; /** Share of the time a motor stands at a limit, %. */ limit: number }
export interface Report {
  id: string;
  auw: number;
  /** Static thrust to weight with a full pack and with 3.6 V per cell at rest. */
  tw: number; twLow: number;
  hoverThrottle: number; hoverAmps: number; hoverMin: number;
  /** Trimmed level flight, km/h, and vertical climb, m/s. */
  speed: number; climb: number;
  /** Punch from hover: best 0.1 s of climb acceleration in g, speed after a second, lowest cell voltage. */
  punch: number; punchSpeed: number; sag: number; peakAmps: number;
  tau: number;
  half: Step[]; full: Step[];
  flips: Flip[];
  chop: Shake; splitS: Shake;
  /** Gyro in hover after the filters and before them, deg/s RMS. */
  noise: number; noiseRaw: number;
  /** A minute of hard flying: hottest winding, mean current, share of motor limits, minutes until 80 % of the pack is used. */
  temp: number; hardAmps: number; hardLimit: number; hardMin: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const smooth = (u: number): number => { const t = clamp(u, 0, 1); return t * t * (3 - 2 * t); };

export class Pilot {
  readonly sim: Wasm;
  readonly q: Float32Array;
  readonly s: Float32Array;
  readonly i: Float32Array;
  private lift = 0.3;
  private height = START[1];
  readonly hover: number;
  constructor(sim: Wasm, q: Float32Array) {
    this.sim = sim; this.q = q;
    for (const k of ['env.wind_x', 'env.wind_z', 'env.turbulence', 'env.gust'] as const) q[P[k]] = 0;
    sim.setWorld(null); sim.setParams(q);
    this.hover = sim.performance(q).hover_throttle;
    sim.reset(START, [0, 0, 0, 1]); sim.step(DT); sim.reset(START, [0, 0, 0, 1]);
    this.s = sim.state; this.i = sim.input;
    this.i.fill(0); this.i[I.link] = 1; this.i[I.frozen] = 1;
    this.run(0.3, () => 0); this.i[I.arm] = 1; this.run(0.8, () => 0);
    if (this.s[S.armed] < 0.5) throw new Error('does not arm');
    this.i[I.frozen] = 0;
    this.lift = this.hover;
    this.calm(3);
  }
  /** Throttle stick that holds the height, a slow hand. */
  hold(): number {
    const { s } = this, a = clamp((this.height - s[S.py]) * 1.2, -4, 4) - s[S.vy];
    this.lift = clamp(this.lift + a * 0.3 * DT, 0, 1);
    return clamp(this.lift + a * 0.08, 0, 1);
  }
  run(seconds: number, throttle?: ((t: number) => number) | null, each?: (t: number) => void): void {
    for (let n = Math.round(seconds / DT), k = 0; k < n; k++) { const t = k * DT; this.i[I.throttle] = throttle ? throttle(t) : this.hold(); each?.(t); this.sim.step(DT); }
  }
  /** Level and steady at the current height, sticks centred. */
  calm(seconds = 1.6): void {
    this.i[I.roll] = this.i[I.pitch] = this.i[I.yaw] = 0; this.i[I.mode] = 1;
    if (Math.hypot(this.s[S.vx], this.s[S.vy], this.s[S.vz]) > 1) { this.sim.teleport(START, [0, 0, 0, 1], [0, 0, 0]); this.lift = this.hover; }
    this.height = this.s[S.py];
    this.run(seconds); this.i[I.mode] = 0; this.run(0.25);
  }
}
const stick = (a: Axis): number => [I.roll, I.pitch, I.yaw][a];
const gyro = (a: Axis): number => [S.gyro_roll, S.gyro_pitch, S.gyro_yaw][a];
const setpoint = (a: Axis): number => [S.sp_roll, S.sp_pitch, S.sp_yaw][a];

/** Stick from the centre to `amount` within 40 ms, the fastest a hand moves it. */
export function step(p: Pilot, axis: Axis, amount: number, ramp = 0.04): Step {
  const target = p.sim.rateCurve(p.q, axis, amount), g: number[] = [], sp: number[] = [];
  p.run(axis === 2 ? 0.5 : 0.35, null, (t) => { p.i[stick(axis)] = amount * smooth(t / ramp); if (t > 0) { g.push(p.s[gyro(axis)] / target); sp.push(p.s[setpoint(axis)] / target); } });
  p.i[stick(axis)] = 0; p.run(0.15);
  const at = (v: number[], level: number): number => { const k = v.findIndex((x) => x >= level); return k < 0 ? v.length : k; };
  const near = Math.max(0.05, 5 / Math.abs(target));
  let last = 0; g.forEach((x, k) => { if (Math.abs(x - 1) > near) last = k + 1; });
  return { target: Math.abs(target), delay: at(g, 0.5) - at(sp, 0.5), rise: at(g, 0.9) - at(g, 0.1), over: (Math.max(...g) - 1) * 100, settle: last };
}

export function flip(p: Pilot, axis: Axis): Flip {
  const target = p.sim.rateCurve(p.q, axis, 1), dir = Math.sign(target), rate = Math.abs(target);
  let angle = 0, time = 0;
  // The hand goes back early enough to end near level.
  const lead = 360 - rate * 0.045;
  let t = 0;
  for (; angle < lead && t < 4; t += DT) p.run(DT, () => p.hover, () => { p.i[stick(axis)] = smooth(t / 0.04); angle += p.s[gyro(axis)] * dir * DT; });
  const released = t;
  let bounce = 0, settle = 0;
  p.run(0.6, () => p.hover, (u) => {
    p.i[stick(axis)] = 1 - smooth(u / 0.05);
    const g = p.s[gyro(axis)] * dir; angle += g * DT;
    if (!time && angle >= 360) time = released + u;
    if (u > 0.03) bounce = Math.max(bounce, -g);
    if (Math.abs(g) > rate * 0.03) settle = u * 1000;
  });
  // Too slow to reach the full turn after centring: the time at full rate counts.
  if (!time) time = released + (360 - angle) / rate + 0.045;
  return { time, bounce: (bounce / rate) * 100, settle };
}

/**
 * Error of roll and pitch between 10 and 60 Hz, what pilots see and hear as propwash. The tenth of a second after a stick movement does not count,
 * that is the lag of the tune. Same filter as tests/closed_loop.rs of am-vehicle.
 */
class Shaker {
  private readonly out: [number[], number[]] = [[], []];
  private readonly mem = [new Float64Array(4), new Float64Array(4)];
  private at = 0; private n = 0; private quiet = 0;
  take(p: Pilot, moving = false): void {
    const { s, q } = p, k = (hz: number): number => 1 - Math.exp(-2 * Math.PI * hz * DT), hp = k(7), lp = k(90);
    this.quiet = moving ? 0.12 : this.quiet - DT;
    [s[S.gyro_roll] - s[S.sp_roll], s[S.gyro_pitch] - s[S.sp_pitch]].forEach((e, a) => {
      const m = this.mem[a];
      for (const j of [0, 1]) { m[j] += (e - m[j]) * hp; e -= m[j]; }
      for (const j of [2, 3]) { m[j] += (e - m[j]) * lp; e = m[j]; }
      if (this.quiet <= 0) this.out[a].push(e);
    });
    if (limited(s, q)) this.at++;
    this.n++;
  }
  result(): Shake {
    let sum = 0, peak = 0, best = 0, hz = 0;
    for (const e of this.out) for (const v of e) { sum += v * v; peak = Math.max(peak, Math.abs(v)); }
    for (let f = 8; f <= 90; f += 2) {
      let pw = 0;
      for (const e of this.out) { let re = 0, im = 0; e.forEach((v, k) => { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * k) / e.length); re += v * w * Math.cos(2 * Math.PI * f * k * DT); im += v * w * Math.sin(2 * Math.PI * f * k * DT); }); pw += re * re + im * im; }
      if (pw > best) { best = pw; hz = f; }
    }
    return { rms: Math.sqrt(sum / Math.max(1, this.out[0].length)), peak, hz, limit: (100 * this.at) / Math.max(1, this.n) };
  }
}
/** Mean over different turbulence. */
const mean = (all: Shake[]): Shake => { const m = (g: (x: Shake) => number): number => all.reduce((a, x) => a + g(x), 0) / all.length; return { rms: m((x) => x.rms), peak: m((x) => x.peak), hz: m((x) => x.hz), limit: m((x) => x.limit) }; };
function limited(s: Float32Array, q: Float32Array): boolean {
  const hi = 0.995 * q[P['fc.motor_output_limit']] / 100;
  return s[S.cmd0] >= hi || s[S.cmd1] >= hi || s[S.cmd2] >= hi || s[S.cmd3] >= hi;
}
/** Runs a manoeuvre with other seeds of the turbulence. */
export function seeds(sim: Wasm, params: Float32Array, n: number, fly: (p: Pilot) => Shake): Shake {
  return mean(Array.from({ length: n }, (_, k) => { const q = params.slice(); q[P['opt.seed']] = k + 1; return fly(new Pilot(sim, q)); }));
}

/** A hop, closed throttle, 2.3 seconds of falling back into the own wake, then the catch. */
export function chop(p: Pilot): Shake {
  const w = new Shaker(), up = catchThrottle(p);
  p.run(0.35, () => up); p.run(2.3, () => 0);
  p.run(0.8, () => up, () => w.take(p));
  return w.result();
}
/** Half roll with closed throttle, half loop down, power from the vertical on. */
export function splitS(p: Pilot): Shake {
  const w = new Shaker(), up = catchThrottle(p), { s, i } = p;
  // Speed first, a split S from a standstill is a flip.
  i[I.mode] = 1; i[I.pitch] = 0.6; p.run(1.2); i[I.mode] = 0; i[I.pitch] = 0; p.run(0.1);
  let a = 0;
  for (let t = 0; a < 180 - Math.abs(s[S.gyro_roll]) * 0.045 && t < 3; t += DT) p.run(DT, () => 0, () => { i[I.roll] = smooth(t / 0.04); a += s[S.gyro_roll] * DT; });
  p.run(0.35, () => 0, (t) => { i[I.roll] = 1 - smooth(t / 0.04); });
  a = 0;
  for (let t = 0; a < 165 && t < 4; t += DT) p.run(DT, () => (a > 90 ? up : 0), () => { i[I.pitch] = -0.62 * smooth(t / 0.06); a -= s[S.gyro_pitch] * DT; w.take(p, a < 60); });
  p.run(0.7, () => up, (t) => { i[I.pitch] = -0.62 * (1 - smooth(t / 0.05)); w.take(p, t < 0.05); });
  return w.result();
}
/** Stick of about two and a half times the hover thrust. */
const catchThrottle = (p: Pilot): number => clamp(p.hover * 1.8, 0, 1);

/** Voltage of the resting pack as state of charge. */
export function socAt(sim: Wasm, q: Float32Array, volts: number): number {
  const r = q.slice(); let lo = 0, hi = 1;
  for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; r[P['batt.soc']] = m; if (sim.bench(r, 0).vbat / q[P['batt.cells']] < volts) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

/** Everything in one go; `quick` leaves out the minute of hard flying. */
export function measure(sim: Wasm, drone: DroneConfig, quick = false, patch?: (q: Float32Array) => void): Report {
  const q = toSimParams(drone); patch?.(q);
  const full = sim.performance(q), low = q.slice(); low[P['batt.soc']] = socAt(sim, q, 3.6);
  const r = { id: drone.id, auw: full.auw_g, tw: full.thrust_to_weight, twLow: sim.performance(low).thrust_to_weight, hoverThrottle: full.hover_throttle * 100, hoverAmps: full.hover_current_a, hoverMin: full.hover_time_s / 60, speed: full.max_speed_ms * 3.6, climb: full.max_climb_ms, tau: full.motor_tau_ms } as Report;
  const p = new Pilot(sim, q), { s } = p;

  let n = 0, f = 0, raw = 0;
  p.run(1, null, () => { n += 2; f += s[S.gyro_roll] ** 2 + s[S.gyro_pitch] ** 2; raw += s[S.gyro_raw_roll] ** 2 + s[S.gyro_raw_pitch] ** 2; });
  r.noise = Math.sqrt(f / n); r.noiseRaw = Math.sqrt(raw / n);

  r.half = []; r.full = []; r.flips = [];
  for (const a of [0, 1, 2] as const) { r.half.push(step(p, a, 0.5)); p.calm(); r.full.push(step(p, a, 1)); p.calm(); }
  for (const a of [0, 1] as const) { r.flips.push(flip(p, a)); p.calm(); }

  let best = 0, sag = Infinity, amps = 0; const v0 = s[S.vy]; const v: number[] = [];
  p.run(1, (t) => p.hover + (1 - p.hover) * smooth(t / 0.05), () => { v.push(s[S.vy]); sag = Math.min(sag, s[S.vbat]); amps = Math.max(amps, s[S.ibat]); });
  for (let k = 100; k < v.length; k++) best = Math.max(best, (v[k] - v[k - 100]) / 0.1);
  r.punch = best / 9.81; r.punchSpeed = s[S.vy] - v0; r.sag = sag / q[P['batt.cells']]; r.peakAmps = amps;
  p.calm();
  r.chop = seeds(sim, q, quick ? 2 : 4, chop);
  r.splitS = seeds(sim, q, quick ? 2 : 4, splitS);
  if (!quick) Object.assign(r, hard(sim, q));
  return r;
}

/** One minute of hard flying: punch, flips both ways, speed run, tight turns, drops, catches. The pack empties for real, a real one lasts two to four minutes like this. */
export function hard(sim: Wasm, params: Float32Array): Pick<Report, 'temp' | 'hardAmps' | 'hardLimit' | 'hardMin'> {
  const q = params.slice(); q[P['opt.battery']] = 2;
  const p = new Pilot(sim, q), { s, i } = p, used = s[S.mah];
  let temp = 0, at = 0, n = 0;
  const watch = (): void => { temp = Math.max(temp, s[S.mtemp0], s[S.mtemp1], s[S.mtemp2], s[S.mtemp3]); if (limited(s, q)) at++; n++; };
  const mid = clamp(p.hover * 1.55, 0, 1);
  for (let lap = 0; lap < 10; lap++) {
    p.run(0.45, (t) => p.hover + (1 - p.hover) * bump(t, 0.45), watch);
    p.run(0.6, () => p.hover * 0.8, (t) => { i[I.roll] = lap % 2 ? -bump(t, 0.6) : bump(t, 0.6); watch(); });
    p.run(0.6, () => 0.05, watch);
    i[I.mode] = 1;
    p.run(1.8, () => mid, (t) => { i[I.pitch] = 0.85 * smooth(t / 0.1); watch(); });
    p.run(0.6, () => clamp(p.hover * 2.4, 0, 0.9), (t) => { i[I.roll] = (lap % 2 ? -0.9 : 0.9) * bump(t, 0.6); watch(); });
    p.run(0.7, () => 0.1, watch);
    i[I.mode] = 0; i[I.roll] = i[I.pitch] = 0;
    p.run(0.6, () => mid, (t) => { i[I.pitch] = -bump(t, 0.6); watch(); });
    p.run(0.65, null, watch);
    i[I.pitch] = 0;
  }
  const minutes = (n * DT) / 60, mah = s[S.mah] - used;
  return { temp, hardAmps: (mah * 60) / 1000 / minutes, hardLimit: (100 * at) / n, hardMin: (0.8 * q[P['batt.capacity_ah']] * 1000) / (mah / minutes) };
}
/** Smooth stick stroke out and back. */
const bump = (t: number, len: number): number => smooth(t / 0.08) * (1 - smooth((t - len + 0.1) / 0.08));
