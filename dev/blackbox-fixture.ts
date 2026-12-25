// Synthetic flights with known answers for the analyser: used by tests/analysis.test.ts and by dev/blackbox.html.
import { L, LOG_STRIDE } from '../src/sim/gen';

export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function gaussian(r: () => number): () => number {
  return () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
}

/** Stick work of a freestyle pilot: holds and moves of random size, blended in 50 to 160 ms. */
export function pilotSetpoint(hz: number, seconds: number, seed: number, max = 500): Float32Array {
  const r = rng(seed);
  const out = new Float32Array(Math.round(hz * seconds));
  let v = 0;
  for (let i = 0; i < out.length;) {
    const target = r() < 0.4 ? 0 : (r() * 2 - 1) * max * (r() < 0.6 ? 0.4 : 1);
    const move = Math.round(hz * (0.05 + 0.11 * r()));
    const hold = Math.round(hz * (0.05 + 0.4 * r()));
    for (let k = 0; k < move && i < out.length; k++, i++) { const x = (k + 1) / move; out[i] = v + (target - v) * x * x * x * (10 - 15 * x + 6 * x * x); }
    for (let k = 0; k < hold && i < out.length; k++, i++) out[i] = target;
    v = target;
  }
  return out;
}

/** Output of wn^2 / (s^2 + 2 zeta wn s + wn^2) with a transport delay, integrated with 16 substeps. */
export function secondOrder(x: Float32Array, hz: number, wn: number, zeta: number, delayS = 0): Float32Array {
  const out = new Float32Array(x.length);
  const sub = 16;
  const h = 1 / hz / sub;
  const d = delayS * hz;
  let y = 0;
  let v = 0;
  const input = (t: number): number => { const p = t - d; if (p <= 0) return x[0]; const k = Math.min(x.length - 2, Math.floor(p)); return x[k] + (x[k + 1] - x[k]) * Math.min(1, p - k); };
  y = x[0];
  for (let i = 1; i < x.length; i++) {
    for (let s = 0; s < sub; s++) {
      const u = input(i - 1 + (s + 0.5) / sub);
      // midpoint rule
      const a1 = wn * wn * (u - y) - 2 * zeta * wn * v;
      const ym = y + (h / 2) * v;
      const vm = v + (h / 2) * a1;
      y += h * vm;
      v += h * (wn * wn * (u - ym) - 2 * zeta * wn * vm);
    }
    out[i] = y;
  }
  return out;
}

export interface FlightOptions {
  seconds?: number; seed?: number; hz?: number;
  /** Closed loop per axis: natural frequency rad/s, damping, delay s. */
  loop?: [wn: number, zeta: number, delay: number][];
  /** Raw gyro noise at motor speed, deg/s amplitude */
  motorNoise?: number;
  resonance?: { hz: number; amp: number };
  propwash?: number;
  dNoise?: number;
}

/** A complete 2 kHz record in the layout of ISim.blackbox(). The loop is not simulated physically: setpoint to gyro is a second order system. */
export function syntheticFlight(o: FlightOptions = {}): Float32Array {
  const hz = o.hz ?? 2000;
  const seconds = o.seconds ?? 40;
  const n = Math.round(hz * seconds);
  const out = new Float32Array(n * LOG_STRIDE);
  const r = rng(o.seed ?? 7);
  const g = gaussian(r);
  const loop = o.loop ?? [[95, 0.5, 0.004], [80, 0.62, 0.004], [60, 0.85, 0.005]];
  const sp = [0, 1, 2].map((a) => pilotSetpoint(hz, seconds, (o.seed ?? 7) * 10 + a, a === 2 ? 250 : 520));
  const gyro = sp.map((s, a) => secondOrder(s, hz, ...loop[a]));
  // Throttle: cruise with punches and chops
  const thr = new Float32Array(n);
  const chops: number[] = [];
  let level = 0.3;
  for (let i = Math.round(0.8 * hz); i < n;) {
    const punch = r() < 0.35;
    const target = punch ? 0.75 + 0.25 * r() : 0.22 + 0.2 * r();
    const move = Math.round(hz * 0.09);
    if (level - target > 0.25) chops.push(i + move);
    for (let k = 0; k < move && i < n; k++, i++) thr[i] = level + ((target - level) * (k + 1)) / move;
    for (let k = 0, h = Math.round(hz * (punch ? 0.3 + 0.5 * r() : 0.7 + 1.2 * r())); k < h && i < n; k++, i++) thr[i] = target;
    level = target;
  }
  const wash = new Float32Array(n);
  for (const c of chops) for (let i = c; i < Math.min(n, c + 0.5 * hz); i++) wash[i] = Math.max(wash[i], Math.sin((Math.PI * (i - c)) / (0.5 * hz)));
  const phase = [0, 1.7, 3.1, 4.4];
  const rpm = [0, 0, 0, 0];
  let ring = 0;
  let ringV = 0;
  let mah = 0;
  let sag = 0;
  const iTerm = [0, 0, 0];
  const prev = [0, 0, 0];
  const dState = [0, 0, 0];
  const lp = [0, 0, 0];
  const res = o.resonance ?? { hz: 214, amp: 1.6 };
  for (let i = 0; i < n; i++) {
    const t = i / hz;
    const at = i * LOG_STRIDE;
    const armed = thr[i] > 0 || i > hz * 0.5;
    out[at + L.time] = t;
    const mix = [0, 0, 0, 0];
    let vib = 0;
    for (let m = 0; m < 4; m++) {
      phase[m] = (phase[m] + (2 * Math.PI * rpm[m]) / 60 / hz) % (2 * Math.PI);
      const a = (o.motorNoise ?? 7) * Math.min(1, (rpm[m] / 24000) ** 2 + 0.05);
      vib += a * (Math.sin(phase[m]) + 0.45 * Math.sin(2 * phase[m] + 1) + 0.3 * Math.sin(3 * phase[m] + 2)) * 0.5;
    }
    // frame resonance: a lightly damped oscillator shaken by noise
    // (the integration step bends high frequencies upwards, this undoes it)
    const wr = 2 * hz * Math.sin((Math.PI * res.hz) / hz);
    ringV += (-wr * wr * ring - 2 * 0.03 * wr * ringV + g() * res.amp * wr * wr * 0.25) / hz;
    ring += ringV / hz;
    for (let a = 0; a < 3; a++) {
      const w = wash[i] * (o.propwash ?? 14) * (Math.sin(2 * Math.PI * 27 * t + a) + 0.6 * Math.sin(2 * Math.PI * 41 * t + 2 * a)) * (a === 2 ? 0.3 : 1);
      const clean = armed ? gyro[a][i] + w : 0;
      const raw = clean + (armed ? (vib + ring) * (a === 2 ? 0.4 : 1) : 0) + 0.12 * g();
      lp[a] += (1 - Math.exp((-2 * Math.PI * 120) / hz)) * (raw - lp[a]);
      const filt = clean + (lp[a] - clean) * 0.12;
      const err = sp[a][i] - filt;
      iTerm[a] += armed ? (err * 0.35) / hz * 8 : 0;
      const dr = armed ? -(filt - prev[a]) * hz * 0.012 : 0;
      dState[a] += 0.25 * (dr - dState[a]);
      prev[a] = filt;
      const p = armed ? err * 1.35 : 0;
      const d = a === 2 ? 0 : dState[a] + (armed ? (o.dNoise ?? 4) * g() : 0);
      const f = armed && i > 0 ? (sp[a][i] - sp[a][i - 1]) * hz * 0.013 : 0;
      out[at + L.sp_roll + a] = sp[a][i];
      out[at + L.gyro_roll + a] = filt;
      out[at + L.gyro_raw_roll + a] = raw;
      out[at + L.p_roll + a] = p;
      out[at + L.i_roll + a] = Math.max(-400, Math.min(400, iTerm[a]));
      if (a < 2) out[at + L.d_roll + a] = d;
      out[at + L.f_roll + a] = f;
      const sum = (p + iTerm[a] + d + f) / 1000;
      const signs = [[-1, 1, -1], [-1, -1, 1], [1, 1, 1], [1, -1, -1]]; // roll, pitch, yaw per motor
      for (let m = 0; m < 4; m++) mix[m] += signs[m][a] * sum;
    }
    let amps = 0;
    for (let m = 0; m < 4; m++) {
      const cmd = armed ? Math.max(0.055, Math.min(1, 0.055 + thr[i] * 0.945 + mix[m])) : 0;
      const vb = 25 - sag;
      const target = cmd * vb * 1950 * (1 - 0.32 * cmd);
      rpm[m] += ((target - rpm[m]) * (1 / 0.022)) / hz;
      amps += 38 * cmd ** 2.4;
      out[at + L.m0 + m] = cmd;
      out[at + L.rpm0 + m] = rpm[m];
    }
    mah += amps / 3.6 / hz;
    sag = amps * 0.026 + (mah / 1300) * 3.2;
    out[at + L.throttle] = thr[i];
    out[at + L.vbat] = 25 - sag;
    out[at + L.ibat] = amps;
  }
  return out;
}

export interface RateLoop { /** 1/s: crossover without lags */ kp: number; ki: number; kd: number; ff: number; /** motor time constant s */ motor: number; /** gyro and D filter cutoff Hz */ filter: number; dFilter: number; /** loop and ESC delay s */ delay: number }
/** A rate controller around motors with lag: closer to a real quad than a pure second order system. Disturbance is added as angular acceleration. */
export function rateLoop(sp: Float32Array, hz: number, c: RateLoop, disturbance?: (i: number) => number): { gyro: Float32Array; p: Float32Array; d: Float32Array } {
  const gyro = new Float32Array(sp.length);
  const pt = new Float32Array(sp.length);
  const dt = new Float32Array(sp.length);
  const sub = 8;
  const h = 1 / hz / sub;
  const lag = new Float32Array(Math.max(1, Math.round(c.delay / h)));
  const kf = 1 - Math.exp(-2 * Math.PI * c.filter * h);
  const kdF = 1 - Math.exp(-2 * Math.PI * c.dFilter * h);
  let w = 0, acc = 0, f = 0, prevF = 0, d = 0, i = 0, head = 0, prevSp = sp[0];
  for (let n = 0; n < sp.length; n++) {
    const a = n ? sp[n - 1] : sp[0];
    const extra = disturbance?.(n) ?? 0;
    for (let s = 0; s < sub; s++) {
      const target = a + ((sp[n] - a) * (s + 1)) / sub;
      f += kf * (w - f);
      const err = target - f;
      i += c.ki * err * h;
      d += kdF * ((-(f - prevF) / h) * c.kd - d);
      const ff = (c.ff * (target - prevSp)) / h;
      prevF = f; prevSp = target;
      lag[head] = c.kp * err + i + d + ff;
      head = (head + 1) % lag.length;
      acc += ((lag[head] - acc) * h) / c.motor;
      w += (acc + extra) * h;
    }
    gyro[n] = w; pt[n] = c.kp * (sp[n] - f); dt[n] = d;
  }
  return { gyro, p: pt, d: dt };
}
