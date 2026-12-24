// Tuning lab: how well did the gyro follow the setpoint? Works on blackbox records (2 kHz) or on samples taken once per frame.
import { L as LOG, LOG_STRIDE } from '../../sim/gen';

export interface LabTrace {
  /** 96 samples over `span` seconds, deg/s, positive in the direction of the move */
  sp: Float32Array; gyro: Float32Array; span: number;
}
export interface LabResult {
  /** Milliseconds between setpoint and gyro at half height */
  delay: number;
  /** Highest gyro above the highest setpoint, % */
  overshoot: number;
  /** Swing back after the stick is released, % of the move */
  bounce: number;
  /** RMS difference between gyro and setpoint, deg/s */
  error: number;
  /** Noise in the motor commands, % */
  noise: number;
  trace: LabTrace;
}
export const TRACE_N = 96;

/** Samples of one axis with a common time base. */
export interface AxisSamples { n: number; t: Float32Array; sp: Float32Array; gyro: Float32Array; motor?: Float32Array }

export function samplesFromLog(log: Float32Array, axis: 0 | 1 | 2): AxisSamples {
  const n = Math.floor(log.length / LOG_STRIDE), t = new Float32Array(n), sp = new Float32Array(n), gyro = new Float32Array(n), motor = new Float32Array(n);
  const spAt = LOG.sp_roll + axis, gAt = LOG.gyro_roll + axis;
  for (let i = 0; i < n; i++) { const o = i * LOG_STRIDE; t[i] = log[o + LOG.time]; sp[i] = log[o + spAt]; gyro[i] = log[o + gAt]; motor[i] = log[o + LOG.m0]; }
  return { n, t, sp, gyro, motor };
}

/** Analyses the last sharp move in the samples. Null when there is none that reached `rate` deg/s. */
export function measureSnap(d: AxisSamples, rate: number): LabResult | null {
  let peak = -1, sign = 1;
  for (let i = d.n - 1; i >= 0; i--) if (Math.abs(d.sp[i]) >= rate) { peak = i; sign = Math.sign(d.sp[i]); break; }
  if (peak < 1) return null;
  let a = peak, b = peak;
  const low = rate * 0.12;
  while (a > 0 && d.sp[a] * sign > low) a--;
  while (b < d.n - 1 && d.sp[b] * sign > low) b++;
  const tail = d.t[b] + 0.25;
  let end = b;
  while (end < d.n - 1 && d.t[end] < tail) end++;
  let top = 0, gTop = 0, back = 0, err = 0, m = 0;
  for (let i = a; i <= end; i++) {
    const s = d.sp[i] * sign, g = d.gyro[i] * sign;
    if (s > top) top = s;
    if (g > gTop) gTop = g;
    if (i > b && -g > back) back = -g;
    err += (s - g) ** 2; m++;
  }
  const half = (v: Float32Array, level: number): number => { for (let i = a; i <= end; i++) if (v[i] * sign >= level) { const p = Math.max(a, i - 1), q = v[p] * sign, r = v[i] * sign; return d.t[p] + (r > q ? (level - q) / (r - q) : 0) * (d.t[i] - d.t[p]); } return NaN; };
  const delay = (half(d.gyro, top / 2) - half(d.sp, top / 2)) * 1000;
  let noise = 0;
  if (d.motor) {
    // High pass of the motor command: difference to a 10 ms moving mean
    const w = 20; let acc = 0, k = 0;
    for (let i = Math.max(a, w); i <= end; i++) { let mean = 0; for (let j = i - w; j <= i; j++) mean += d.motor[j]; acc += (d.motor[i] - mean / (w + 1)) ** 2; k++; }
    noise = k ? Math.sqrt(acc / k) * 100 : 0;
  }
  const t0 = d.t[a] - 0.05, span = Math.max(0.3, d.t[end] - t0), sp = new Float32Array(TRACE_N), gyro = new Float32Array(TRACE_N);
  let j = 0;
  for (let i = 0; i < TRACE_N; i++) {
    const t = t0 + (span * i) / (TRACE_N - 1);
    while (j < d.n - 1 && d.t[j] < t) j++;
    sp[i] = d.sp[j] * sign; gyro[i] = d.gyro[j] * sign;
  }
  return {
    delay: Number.isFinite(delay) ? delay : 0, overshoot: top > 0 ? Math.max(0, (gTop / top - 1) * 100) : 0, bounce: top > 0 ? (back / top) * 100 : 0,
    error: Math.sqrt(err / Math.max(1, m)), noise, trace: { sp, gyro, span },
  };
}
/** Mean of several measurements; the trace is the last one. */
export function meanResult(r: LabResult[]): LabResult {
  const n = r.length || 1, sum = (k: 'delay' | 'overshoot' | 'bounce' | 'error' | 'noise'): number => r.reduce((s, x) => s + x[k], 0) / n;
  return { delay: sum('delay'), overshoot: sum('overshoot'), bounce: sum('bounce'), error: sum('error'), noise: sum('noise'), trace: r[r.length - 1]?.trace ?? { sp: new Float32Array(TRACE_N), gyro: new Float32Array(TRACE_N), span: 1 } };
}
