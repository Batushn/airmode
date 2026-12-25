// The virtual test bench: flies the same short programme with any tune and measures what the gyro made of it.
// Pure code on top of the simulator, so it runs in a worker and in the tests.
import { L as LOG, I, LOG_HZ, LOG_STRIDE, P, S, type ParamKey } from '../../../sim/gen';
import type { ISim } from '../../../sim/api';
import { plan } from '../../../core/analysis/fft';

export const AXES = ['roll', 'pitch', 'yaw'] as const;
export type Axis = (typeof AXES)[number];

export interface StepResult {
  /** Setpoint and filtered gyro in deg/s, one sample per ms from the moment the stick moves. */
  sp: Float32Array; gyro: Float32Array;
  /** deg/s asked for. */
  target: number;
  /** Percent above the target after the stick went in, and behind zero after it was let go. */
  overshoot: number; bounce: number;
  /** ms the drone is behind the stick at half of the way, and from 10 % to 90 % of the target. */
  delay: number; rise: number;
  /** ms until the gyro stays within 7 % of the target. NaN when it never does. */
  settle: number;
  /** Slow oscillation while the rate is held, percent of the target, RMS. */
  wobble: number;
  /** Swings back and forth after the stop that are larger than 3 % of the target. One is a bounce, more is ringing. */
  swings: number;
  /** Motors at their limit during the move, 0..1. */
  saturation: number;
}
export interface PunchResult { /** ms from the start of the punch */ t0: number; gyro: [Float32Array, Float32Array]; throttle: Float32Array; /** Largest unwanted rotation, deg/s */ kick: number; /** Angle it drifted to, deg */ drift: number }
export interface WashResult { gyro: [Float32Array, Float32Array]; throttle: Float32Array; /** RMS of the unwanted rotation in the dirty air, deg/s */ rms: number; /** 0..100, 100 = nothing to feel */ score: number }
export interface NoiseResult {
  /** Fast part of the motor commands in percent of full throttle, RMS. Heats motors. */
  motor: number;
  /** Fast part of the filtered gyro, deg/s RMS, and of the raw one. */
  gyro: number; raw: number;
  /** Spectra of raw and filtered gyro (roll) in dB over 1 deg/s, one value per HZ_PER_BIN. */
  before: Float32Array; after: Float32Array; hzPerBin: number;
  /** Mean speed of the motors during the measurement, Hz. */
  motorHz: number; throttle: number;
}
export interface BenchResult { steps: Record<Axis, StepResult>; punch: PunchResult; wash: WashResult; noise: NoiseResult; hover: number }
/** Everything the comparison of two tunes needs to share: they have to fly exactly the same sticks. */
export interface Programme { target: Record<Axis, number>; noiseThrottle: number }

const DT = 0.004;
/** The stick goes in, stays and comes back. A quick thumb needs about 60 ms for the way: an instant jump would only test how the motors saturate. */
const HOLD = 0.28, REST = 0.28, FLICK = 0.06;
/** Rotation in the pictures of punch and drop, ms. */
export const PUNCH_MS = 700, WASH_MS = 800;

/** How hard the drone is pushed: 60 % of its full stick rate, never more than its motors can follow for sure. */
export function programme(params: Float32Array, maxRate: (axis: 0 | 1 | 2) => number): Programme {
  const cap = params[P['prop.diameter']] > 0.2 ? 240 : params[P['prop.diameter']] > 0.16 ? 320 : 420;
  const t = (a: 0 | 1 | 2, top: number) => Math.round(Math.max(100, Math.min(top, maxRate(a) * 0.6)) / 10) * 10;
  return { target: { roll: t(0, cap), pitch: t(1, cap), yaw: t(2, cap * 0.6) }, noiseThrottle: 0.55 };
}

/** Throttle at which four motors carry the weight, from the thrust stand. */
export function hoverThrottle(sim: ISim, params: Float32Array): number {
  const w = params[P['veh.mass']] * 1000 / 4;
  let lo = 0.02, hi = 1;
  for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (sim.bench(params, m).thrust_g < w) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

/** Speed of the downwash in a hover, m/s: falling a little faster than this meets it. */
function inducedVelocity(params: Float32Array): number { const d = params[P['prop.diameter']]; return Math.sqrt(params[P['veh.mass']] * 9.81 / (2 * 1.225 * Math.PI * d * d)); }

/** The dirty air is random, a few drops give a fair average. */
const DROPS = 3;
const RATE = 1000;
/** A straight stick curve and still air: only the tune may differ between two runs. */
function neutral(params: Float32Array): Float32Array {
  const b = params.slice(), set = (k: ParamKey, v: number) => { b[P[k]] = v; };
  set('rates.type', 3);
  for (const a of AXES) { set(`rates.rc_${a}`, RATE / 10); set(`rates.super_${a}`, RATE / 10); set(`rates.expo_${a}`, 0); set(`rates.limit_${a}`, 1998); }
  set('rates.thr_mid', 50); set('rates.thr_expo', 0); set('rates.thr_hover', 50); set('rates.thr_limit_type', 0);
  for (const k of ['env.wind_x', 'env.wind_z', 'env.turbulence', 'env.gust'] as const) set(k, 0);
  set('env.water_y', -1000); set('opt.damage', 0); set('opt.battery', 1); set('opt.motor_heat', 0); set('batt.soc', 0.85); set('opt.seed', 7);
  return b;
}

/** Copies columns of the log into 1 kHz arrays that start at `t` seconds. */
class Tape {
  private readonly n: number;
  constructor(private readonly log: Float32Array) { this.n = Math.floor(log.length / LOG_STRIDE); }
  private at(t: number): number { let a = 0, b = this.n - 1; while (a < b) { const m = (a + b) >> 1; if (this.log[m * LOG_STRIDE + LOG.time] < t) a = m + 1; else b = m; } return a; }
  cut(col: number, t: number, ms: number): Float32Array { const i = this.at(t), out = new Float32Array(ms), k = LOG_HZ / 1000; for (let j = 0; j < ms; j++) out[j] = this.log[Math.min(this.n - 1, i + Math.round(j * k)) * LOG_STRIDE + col]; return out; }
  /** Every record of a column between two times. */
  full(col: number, t: number, s: number): Float32Array { const a = this.at(t), b = Math.min(this.n, a + Math.round(s * LOG_HZ)), out = new Float32Array(Math.max(0, b - a)); for (let j = a; j < b; j++) out[j - a] = this.log[j * LOG_STRIDE + col]; return out; }
}

export function runBench(sim: ISim, params: Float32Array, prog: Programme): BenchResult {
  const block = neutral(params), hover = hoverThrottle(sim, block);
  sim.setWorld(null);
  sim.setParams(block);
  sim.reset([0, 1500, 0], [0, 0, 0, 1]);
  const u = sim.input; u.fill(0); u[I.link] = 1; u[I.frozen] = 1;
  const go = (s: number) => { for (let k = Math.round(s / DT); k > 0; k--) sim.step(DT); };
  const stick = (k: 'roll' | 'pitch' | 'yaw' | 'throttle' | 'arm' | 'frozen', v: number) => { sim.input[I[k]] = v; };
  // The receiver needs a moment to find its link, only then the switch arms.
  go(0.12); stick('arm', 1);
  for (let t = 0; t < 3 && sim.state[S.armed] < 0.5; t += DT) go(DT);
  if (sim.state[S.armed] < 0.5) throw new Error('the test drone did not arm');
  stick('throttle', hover); go(0.35);
  stick('frozen', 0); go(0.35);
  const now = () => sim.state[S.time];

  // Drops first, from a calm hover: climb a little, cut, fall back into the own downwash and catch.
  const tWash: number[] = [], fall = -1.25 * inducedVelocity(block), climb = Math.min(1, hover * 1.7);
  for (let k = 0; k < DROPS; k++) {
    stick('throttle', climb); go(0.3); stick('throttle', 0);
    for (let t = 0; t < 1.8 && sim.state[S.vy] > fall; t += DT) go(DT);
    tWash.push(now());
    stick('throttle', Math.min(1, hover * 1.9)); go(WASH_MS / 1000 + 0.02);
    stick('throttle', hover); go(0.3);
  }
  const tNoise = now() + 0.25;
  stick('throttle', prog.noiseThrottle); go(0.95);
  stick('throttle', hover); go(0.35);
  const begin: Record<Axis, number> = { roll: 0, pitch: 0, yaw: 0 };
  for (const a of AXES) {
    const x = prog.target[a] / RATE;
    begin[a] = now();
    const move = (from: number, to: number, s: number) => { for (let t = DT; t <= FLICK + 1e-6; t += DT) { const u = Math.min(1, t / FLICK); stick(a, from + (to - from) * u * u * (3 - 2 * u)); go(DT); } go(s - FLICK); };
    move(0, x, HOLD); move(x, 0, REST);
    // back to level for the next axis
    move(0, -x, HOLD); move(-x, 0, 0.2);
  }
  const tPunch = now();
  stick('throttle', 1); go(0.45); stick('throttle', 0); go(0.27);

  const total = now();
  const tape = new Tape(sim.blackbox(total + 0.1));
  const steps = {} as Record<Axis, StepResult>;
  AXES.forEach((a, i) => { steps[a] = step(tape, begin[a], i, prog.target[a]); });
  return { steps, punch: punch(tape, tPunch), wash: wash(tape, tWash), noise: noise(tape, tNoise, prog.noiseThrottle), hover };
}

const SP = [LOG.sp_roll, LOG.sp_pitch, LOG.sp_yaw], GYRO = [LOG.gyro_roll, LOG.gyro_pitch, LOG.gyro_yaw], RAW = [LOG.gyro_raw_roll, LOG.gyro_raw_pitch, LOG.gyro_raw_yaw];
const MOTORS = [LOG.m0, LOG.m1, LOG.m2, LOG.m3];

/** Mean over the last `n` samples: takes motor noise off the picture without moving edges by more than a millisecond. */
function smooth(x: Float32Array, n: number): Float32Array { const out = new Float32Array(x.length), h = n >> 1; for (let i = 0; i < x.length; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - h); j <= Math.min(x.length - 1, i + h); j++) { s += x[j]; c++; } out[i] = s / c; } return out; }

/** Turning points that are at least `th` apart, from `from` to the end. */
function turns(x: Float32Array, from: number, th: number): number {
  let n = 0, dir = 0, lo = x[from], hi = lo;
  for (let i = from; i < x.length; i++) {
    lo = Math.min(lo, x[i]); hi = Math.max(hi, x[i]);
    const down = dir >= 0 && x[i] < hi - th, up = dir <= 0 && x[i] > lo + th;
    if (down || up) { if (dir) n++; dir = up ? 1 : -1; lo = hi = x[i]; }
  }
  return n;
}

function step(tape: Tape, t: number, axis: number, target: number): StepResult {
  const ms = Math.round((HOLD + REST) * 1000), sp = tape.cut(SP[axis], t, ms), raw = tape.cut(GYRO[axis], t, ms), g = smooth(raw, 5);
  const off = Math.round(HOLD * 1000);
  const cross = (level: number) => { for (let i = 1; i < off; i++) if (g[i] >= level * target && g[i - 1] < level * target) return i - 1 + (level * target - g[i - 1]) / (g[i] - g[i - 1]); return NaN; };
  let top = 0; for (let i = 0; i < off; i++) if (g[i] > top) top = g[i];
  let low = 0; for (let i = off; i < ms; i++) if (g[i] < low) low = g[i];
  let settle = NaN; for (let i = off - 1; i >= 0; i--) if (Math.abs(g[i] / target - 1) > 0.07) { settle = i + 1 < off - 10 ? i + 1 : NaN; break; }
  let w = 0, m = 0; const a = off - 120; for (let i = a; i < off; i++) m += g[i] / 120; for (let i = a; i < off; i++) w += (g[i] - m) ** 2 / 120;
  let sat = 0; const cmd = MOTORS.map((c) => tape.cut(c, t, 80)); for (let i = 0; i < 80; i++) if (cmd.some((c) => c[i] > 0.985)) sat++;
  return { sp, gyro: raw, target, overshoot: Math.max(0, (top / target - 1) * 100), bounce: Math.max(0, -low / target * 100), delay: cross(0.5) - FLICK * 500, rise: cross(0.9) - cross(0.1), settle, wobble: Math.sqrt(w) / target * 100, swings: turns(g, off, target * 0.03), saturation: sat / 80 };
}

const bias = (x: Float32Array, n: number) => { let s = 0; for (let i = 0; i < n; i++) s += x[i]; return s / n; };
function punch(tape: Tape, t: number): PunchResult {
  const g: [Float32Array, Float32Array] = [tape.cut(GYRO[0], t, PUNCH_MS), tape.cut(GYRO[1], t, PUNCH_MS)];
  let kick = 0, drift = 0;
  for (const x of g) { const s = smooth(x, 9); let a = 0; for (let i = 0; i < 450; i++) { kick = Math.max(kick, Math.abs(s[i])); a += s[i] / 1000; drift = Math.max(drift, Math.abs(a)); } }
  return { t0: 0, gyro: g, throttle: tape.cut(LOG.throttle, t, PUNCH_MS), kick, drift };
}
function wash(tape: Tape, times: number[]): WashResult {
  let first: [Float32Array, Float32Array] | undefined, s = 0, n = 0;
  for (const t of times) {
    const g: [Float32Array, Float32Array] = [tape.cut(GYRO[0], t, WASH_MS), tape.cut(GYRO[1], t, WASH_MS)];
    first ??= g;
    for (const x of g) { const f = smooth(x, 7); for (let i = 30; i < WASH_MS; i++) { s += f[i] ** 2; n++; } }
  }
  const rms = Math.sqrt(s / Math.max(1, n));
  return { gyro: first!, throttle: tape.cut(LOG.throttle, times[0], WASH_MS), rms, score: Math.round(100 / (1 + (rms / 26) ** 1.4)) };
}

const N = 1024;
function noise(tape: Tape, t: number, throttle: number): NoiseResult {
  const s = 0.68, raw = tape.full(RAW[0], t, s), out = tape.full(GYRO[0], t, s);
  const a = spectrum(raw), b = spectrum(out);
  let m = 0; for (const c of MOTORS) m += fast(tape.full(c, t, s)) ** 2 / 4;
  let hz = 0; for (const c of [LOG.rpm0, LOG.rpm1, LOG.rpm2, LOG.rpm3]) hz += bias(tape.full(c, t, s), 400) / 240;
  return { motor: Math.sqrt(m) * 100, gyro: fast(out), raw: fast(raw), before: a, after: b, hzPerBin: LOG_HZ / N, motorHz: hz, throttle };
}
/** RMS of what is faster than about 30 Hz: neither the pilot nor the airframe moves that fast. */
function fast(x: Float32Array): number { const k = 1 - Math.exp(-2 * Math.PI * 30 / LOG_HZ); let lp = x[0] ?? 0, lp2 = lp, s = 0, n = 0; for (let i = 0; i < x.length; i++) { lp += k * (x[i] - lp); lp2 += k * (lp - lp2); if (i > 200) { s += (x[i] - lp2) ** 2; n++; } } return Math.sqrt(s / Math.max(1, n)); }
/** Welch average, Hann window, amplitude in dB over 1 deg/s. */
function spectrum(x: Float32Array): Float32Array {
  const p = new Float64Array(N / 2), re = new Float64Array(N), im = new Float64Array(N); let c = 0;
  for (let s = 0; s + N <= x.length; s += N / 4) {
    let mean = 0; for (let i = 0; i < N; i++) mean += x[s + i] / N;
    for (let i = 0; i < N; i++) { re[i] = (x[s + i] - mean) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); im[i] = 0; }
    plan(N).forward(re, im); c++;
    for (let i = 0; i < N / 2; i++) p[i] += re[i] ** 2 + im[i] ** 2;
  }
  const out = new Float32Array(N / 2);
  for (let i = 0; i < N / 2; i++) out[i] = 20 * Math.log10(Math.max(1e-4, Math.sqrt(p[i] / Math.max(1, c)) * 4 / N));
  return out;
}
