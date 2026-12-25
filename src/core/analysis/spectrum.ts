// Welch power spectra, the throttle versus frequency map and motor order analysis.
// Densities are one-sided and in unit^2/Hz: the sum of psd * df over a band is the variance of the signal in that band.
import { hann, nearPow2, nextPow2, plan } from './fft';
import type { Channel, FlightLog } from './log';

export interface Spectrum { df: number; psd: Float64Array; segments: number }

const db = (v: number): number => 10 * Math.log10(Math.max(v, 1e-12));
export { db as toDb };

/** Calls back with the one-sided density of every segment whose samples are all allowed by the mask. The array is reused. */
export function eachSegment(x: ArrayLike<number>, hz: number, size: number, hop: number, mask: Uint8Array | null, cb: (psd: Float64Array, start: number) => void): void {
  const fft = plan(size);
  const { w, power } = hann(size);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const half = size / 2;
  const psd = new Float64Array(half + 1);
  const scale = 1 / (hz * power);
  const starts: number[] = [];
  let run = 0; // allowed samples in a row up to i
  let next = 0;
  for (let i = 0; i < x.length; i++) {
    run = !mask || mask[i] ? run + 1 : 0;
    const s = i - size + 1;
    if (run >= size && s >= next) { starts.push(s); next = s + hop; }
  }
  // Two real segments share one complex transform.
  const load = (s: number, out: Float64Array): void => {
    let mean = 0;
    for (let i = 0; i < size; i++) mean += x[s + i];
    mean /= size;
    for (let i = 0; i < size; i++) out[i] = (x[s + i] - mean) * w[i];
  };
  for (let j = 0; j < starts.length; j += 2) {
    const pair = j + 1 < starts.length;
    load(starts[j], re);
    if (pair) load(starts[j + 1], im); else im.fill(0);
    fft.forward(re, im);
    for (let part = 0; part < (pair ? 2 : 1); part++) {
      for (let k = 0; k <= half; k++) {
        const m = (size - k) % size;
        const a = part === 0 ? re[k] + re[m] : im[k] + im[m];
        const b = part === 0 ? im[k] - im[m] : re[k] - re[m];
        psd[k] = ((a * a + b * b) / 4) * scale * (k === 0 || k === half ? 1 : 2);
      }
      cb(psd, starts[j + part]);
    }
  }
}

/** Averaged spectrum. `resolution` is the wanted bin width in Hz. */
export function welch(x: ArrayLike<number>, hz: number, resolution = 2, mask: Uint8Array | null = null): Spectrum {
  let size = nearPow2(hz / resolution);
  while (size > x.length && size > 16) size /= 2;
  const sum = new Float64Array(size / 2 + 1);
  let segments = 0;
  eachSegment(x, hz, size, size / 2, mask, (psd) => { for (let k = 0; k < sum.length; k++) sum[k] += psd[k]; segments++; });
  if (segments) for (let k = 0; k < sum.length; k++) sum[k] /= segments;
  return { df: hz / size, psd: sum, segments };
}

/** RMS of the signal between two frequencies. Bins on the border count by their overlap. */
export function bandRms(s: Spectrum, f0: number, f1: number): number {
  let v = 0;
  for (let k = 0; k < s.psd.length; k++) {
    const lo = Math.max(f0, (k - 0.5) * s.df);
    const hi = Math.min(f1, (k + 0.5) * s.df);
    if (hi > lo) v += s.psd[k] * (hi - lo);
  }
  return Math.sqrt(v);
}

export interface ThrottleMap { bins: number; nf: number; df: number; /** bins x nf densities */ psd: Float32Array; count: Uint16Array; /** mean motor speed in Hz per throttle bin, 0 without data */ motorHz: Float32Array }

/** Mean spectrum per throttle range: rows are throttle, columns are frequency. */
export function throttleMap(log: FlightLog, x: Float32Array, mask: Uint8Array | null, bins = 40, resolution = 5): ThrottleMap {
  const size = nearPow2(log.hz / resolution);
  const nf = size / 2 + 1;
  const psd = new Float32Array(bins * nf);
  const count = new Uint16Array(bins);
  const motorHz = new Float32Array(bins);
  const thr = log.ch.throttle;
  const rpm = [log.ch.rpm0, log.ch.rpm1, log.ch.rpm2, log.ch.rpm3];
  if (thr) {
    eachSegment(x, log.hz, size, size / 4, mask, (p, start) => {
      let t = 0;
      for (let i = 0; i < size; i += 4) t += thr[start + i];
      const b = Math.max(0, Math.min(bins - 1, Math.floor((t / (size / 4)) * bins)));
      for (let k = 0; k < nf; k++) psd[b * nf + k] += p[k];
      count[b]++;
      if (rpm[0] && rpm[1] && rpm[2] && rpm[3]) {
        let r = 0;
        for (let i = 0; i < size; i += 4) r += rpm[0][start + i] + rpm[1][start + i] + rpm[2][start + i] + rpm[3][start + i];
        motorHz[b] += r / size / 60;
      }
    });
    for (let b = 0; b < bins; b++) if (count[b]) { motorHz[b] /= count[b]; for (let k = 0; k < nf; k++) psd[b * nf + k] /= count[b]; }
  }
  return { bins, nf, df: log.hz / size, psd, count, motorHz };
}

export interface OrderAnalysis {
  /** Average spectrum of the bins that were not near a motor harmonic: frame resonances and sensor noise stay visible here. */
  residual: Spectrum;
  /** Mean square of the shaking one motor causes, by its frequency: what the frame makes of the motors. NaN where they hardly ever turned at that speed. */
  driven: Float64Array;
  /** Density of the sensor noise alone, (deg/s)^2/Hz: what is left between 300 and 600 Hz in the quietest moments of the flight. */
  floor: number;
  /** Noise power above `from` Hz near motor harmonics as a share of all noise power there, 0..1. */
  motorShare: number;
  /** RMS near harmonic 1, 2 and 3. */
  harmonicRms: [number, number, number];
  /** 10th to 90th percentile of the motor frequency. */
  range: [number, number];
}

const MOTORS: Channel[] = ['rpm0', 'rpm1', 'rpm2', 'rpm3'];

/** Follows the motor speed through the log and separates noise that moves with it from noise at fixed frequencies. */
export function orders(log: FlightLog, x: Float32Array, mask: Uint8Array | null, from = 70, resolution = 4): OrderAnalysis | null {
  const rpm = MOTORS.map((c) => log.ch[c]);
  if (rpm.some((r) => !r)) return null;
  const size = nearPow2(log.hz / resolution);
  const half = size / 2;
  const df = log.hz / size;
  const sum = new Float64Array(half + 1);
  const cnt = new Float64Array(half + 1);
  const driven = new Float64Array(half + 1);
  const passes = new Float64Array(half + 1);
  const seen: number[] = [];
  const h = [0, 0, 0];
  let all = 0;
  let near = 0;
  let segments = 0;
  const hit = new Uint8Array(half + 1);
  const from1 = [0, 0, 0, 0];
  const to1 = [0, 0, 0, 0];
  const f0 = Math.floor(Math.min(300, log.hz * 0.2) / df);
  const f1 = Math.floor(Math.min(600, log.hz * 0.45) / df);
  const cells: number[][] = Array.from({ length: Math.max(1, f1 - f0) }, () => []);
  eachSegment(x, log.hz, size, half, mask, (p, start) => {
    hit.fill(0);
    let mean = 0;
    for (let m = 0; m < 4; m++) {
      const r = rpm[m] as Float32Array;
      let lo = Infinity;
      let hi = 0;
      for (let i = start; i < start + size; i += 8) { const f = r[i] / 60; if (f < lo) lo = f; if (f > hi) hi = f; mean += f; }
      // The line smears over the range the motor went through while the window was open.
      for (let o = 1; o <= 3; o++) for (let k = Math.max(0, Math.floor((lo * o) / df) - 2), e = Math.min(half, Math.ceil((hi * o) / df) + 2); k <= e; k++) if (!hit[k]) hit[k] = o;
      from1[m] = Math.max(0, Math.floor(lo / df) - 2);
      to1[m] = Math.min(half, Math.ceil(hi / df) + 2);
    }
    // The power of the whole line, however far it smears, shared by the motors that turn at the same speed: neither a throttle held for
    // long nor four motors in step look like a resonance then. A motor that swept far says little about each single frequency.
    for (let m = 0; m < 4; m++) {
      let power = 0;
      for (let k = from1[m]; k <= to1[m]; k++) power += p[k] * df;
      let share = 0;
      for (let o = 0; o < 4; o++) if (from1[o] <= to1[m] && to1[o] >= from1[m]) share++;
      const width = to1[m] - from1[m] - 3;
      for (let k = from1[m] + 2; k <= to1[m] - 2; k++) { driven[k] += power / share / width ** 2; passes[k] += 1 / width ** 2; }
    }
    seen.push(mean / (Math.ceil(size / 8) * 4));
    for (let k = Math.ceil(from / df); k <= half; k++) {
      all += p[k];
      if (hit[k]) { near += p[k]; h[hit[k] - 1] += p[k]; }
    }
    for (let k = 0; k <= half; k++) { if (!hit[k]) { sum[k] += p[k]; cnt[k]++; } }
    for (let k = f0; k < f1; k++) cells[k - f0].push(p[k]);
    segments++;
  });
  if (!segments) return null;
  for (let k = 0; k <= half; k++) driven[k] = passes[k] >= 0.1 ? driven[k] / passes[k] : NaN;
  // Bins that are nearly always covered by a harmonic have no honest residual value: interpolate from the neighbours.
  const need = Math.max(Math.min(8, segments * 0.12), segments * 0.04);
  let last = 0;
  for (let k = 0; k <= half; k++) {
    if (cnt[k] >= need) {
      sum[k] /= cnt[k];
      for (let j = last + 1; j < k; j++) sum[j] = sum[last] + ((sum[k] - sum[last]) * (j - last)) / (k - last);
      last = k;
    }
  }
  for (let j = last + 1; j <= half; j++) sum[j] = sum[last];
  // The power of pure noise in one bin is spread exponentially, so its lowest tenth ends at 0.105 of the mean. Whatever the motors add when
  // they sweep past stays above that.
  const low = cells.map((c) => c.sort((a, b) => a - b)[Math.floor(c.length * 0.1)] / 0.10536).sort((a, b) => a - b);
  const floor = low[Math.floor(low.length * 0.3)] ?? 0;
  seen.sort((a, b) => a - b);
  const q = (f: number): number => seen[Math.min(seen.length - 1, Math.floor(f * seen.length))];
  const rms = (v: number): number => Math.sqrt((v / segments) * df);
  return { residual: { df, psd: sum, segments }, driven, floor, motorShare: all > 0 ? near / all : 0, harmonicRms: [rms(h[0]), rms(h[1]), rms(h[2])], range: [q(0.1), q(0.9)] };
}

/**
 * Frequencies the frame answers to. The motors sweep through them with every throttle move: where the line of the motors swells and fades
 * again there is a resonance, no matter how long the pilot stayed at that throttle. The force of an unbalanced rotor grows with the square
 * of its speed, that is taken out first, or every peak would be read too high.
 */
export function drivenPeaks(axes: OrderAnalysis[], f0: number, f1: number, prominence = 3): { hz: number; prominence: number }[] {
  if (!axes.length) return [];
  const { df } = axes[0].residual;
  const n = axes[0].driven.length;
  const y = new Float64Array(n).fill(NaN);
  const wide = Math.max(1, Math.round(8 / df));
  // One frame carries all axes: the mean of their logarithms steadies the curve.
  for (let k = Math.ceil(f0 / df); k < n && k * df <= f1; k++) {
    let s = 0;
    let c = 0;
    for (let j = k - wide; j <= k + wide; j++) for (const o of axes) if (o.driven[j] > 0) { s += db(o.driven[j]) - 40 * Math.log10(j * df); c++; }
    if (c > wide * axes.length) y[k] = s / c;
  }
  const out: { hz: number; prominence: number }[] = [];
  const reach = Math.round(70 / df);
  for (let k = 1; k < n - 1; k++) {
    if (!(y[k] >= y[k - 1]) || !(y[k] >= y[k + 1])) continue;
    // Both flanks have to be seen: how far does the line fall before it rises above this top again?
    let left = 0;
    let right = 0;
    for (let j = k - 1; j >= k - reach && y[j] <= y[k]; j--) left = Math.max(left, y[k] - y[j]);
    for (let j = k + 1; j <= k + reach && y[j] <= y[k]; j++) right = Math.max(right, y[k] - y[j]);
    const p = Math.min(left, right);
    if (p >= prominence) out.push({ hz: k * df, prominence: p });
  }
  return out.sort((a, b) => b.prominence - a.prominence);
}

export interface Peak { hz: number; /** density at the top, dB */ db: number; /** height over the surrounding noise floor, dB */ prominence: number; /** RMS of the peak */ rms: number }

/** Narrow peaks that stand out of the local noise floor, strongest first. */
export function peaks(s: Spectrum, f0: number, f1: number, prominence = 8, max = 5): Peak[] {
  const n = s.psd.length;
  const out: Peak[] = [];
  const reach = Math.max(4, Math.round(40 / s.df));
  const around: number[] = [];
  for (let k = Math.max(2, Math.ceil(f0 / s.df)), e = Math.min(n - 3, Math.floor(f1 / s.df)); k <= e; k++) {
    const v = s.psd[k];
    if (v <= s.psd[k - 1] || v < s.psd[k + 1] || v < s.psd[k - 2] || v < s.psd[k + 2]) continue;
    around.length = 0;
    for (let j = Math.max(0, k - reach); j <= Math.min(n - 1, k + reach); j++) if (Math.abs(j - k) > 3) around.push(s.psd[j]);
    around.sort((a, b) => a - b);
    const floor = around[around.length >> 1] ?? v;
    const p = db(v) - db(floor);
    if (p < prominence) continue;
    // Parabola through the logarithm of the three top bins finds the line between two bins.
    const [a, b, c] = [db(s.psd[k - 1]), db(v), db(s.psd[k + 1])];
    const d = a - 2 * b + c;
    const off = d < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / d)) : 0;
    let i0 = k;
    let i1 = k;
    while (i0 > 1 && k - i0 < reach && s.psd[i0 - 1] < s.psd[i0] && s.psd[i0 - 1] > floor) i0--;
    while (i1 < n - 2 && i1 - k < reach && s.psd[i1 + 1] < s.psd[i1] && s.psd[i1 + 1] > floor) i1++;
    out.push({ hz: (k + off) * s.df, db: b - 0.25 * (a - c) * off, prominence: p, rms: bandRms(s, (i0 - 0.5) * s.df, (i1 + 0.5) * s.df) });
  }
  return out.sort((a, b) => b.rms - a.rms).slice(0, max);
}

/** Pooled auto and cross spectra of an input and an output signal. */
export interface CrossSpectrum { df: number; n: number; sxx: Float64Array; syy: Float64Array; /** conj(X) * Y */ re: Float64Array; im: Float64Array; segments: number }

export function crossSpectrum(x: ArrayLike<number>, y: ArrayLike<number>, hz: number, resolution: number, mask: Uint8Array | null = null): CrossSpectrum {
  let size = nextPow2(hz / resolution);
  while (size > x.length && size > 16) size /= 2;
  const half = size / 2;
  const fft = plan(size);
  const { w } = hann(size);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const out: CrossSpectrum = { df: hz / size, n: size, sxx: new Float64Array(half + 1), syy: new Float64Array(half + 1), re: new Float64Array(half + 1), im: new Float64Array(half + 1), segments: 0 };
  let run = 0;
  let next = 0;
  for (let i = 0; i < x.length; i++) {
    run = !mask || mask[i] ? run + 1 : 0;
    const s = i - size + 1;
    if (run < size || s < next) continue;
    next = s + half;
    accumulateCross(x, y, s, size, size, w, fft, re, im, out);
  }
  return out;
}

/** Adds one windowed segment of `len` samples, zero padded to the transform size, to a pooled estimate. */
export function accumulateCross(
  x: ArrayLike<number>, y: ArrayLike<number>, start: number, len: number, size: number, w: Float64Array,
  fft: { forward(re: Float64Array, im: Float64Array): void }, re: Float64Array, im: Float64Array, out: CrossSpectrum, detrend = true,
): void {
  let mx = 0;
  let my = 0;
  if (detrend) { for (let i = 0; i < len; i++) { mx += x[start + i]; my += y[start + i]; } mx /= len; my /= len; }
  for (let i = 0; i < len; i++) { re[i] = (x[start + i] - mx) * w[i]; im[i] = (y[start + i] - my) * w[i]; }
  for (let i = len; i < size; i++) { re[i] = 0; im[i] = 0; }
  fft.forward(re, im);
  const half = size / 2;
  for (let k = 0; k <= half; k++) {
    const m = (size - k) % size;
    const xr = (re[k] + re[m]) / 2;
    const xi = (im[k] - im[m]) / 2;
    const yr = (im[k] + im[m]) / 2;
    const yi = (re[m] - re[k]) / 2;
    out.sxx[k] += xr * xr + xi * xi;
    out.syy[k] += yr * yr + yi * yi;
    out.re[k] += xr * yr + xi * yi;
    out.im[k] += xr * yi - xi * yr;
  }
  out.segments++;
}

export const coherence = (c: CrossSpectrum, k: number): number => {
  const d = c.sxx[k] * c.syy[k];
  return d > 0 ? (c.re[k] ** 2 + c.im[k] ** 2) / d : 0;
};

/** Delay of y behind x in ms from the slope of the phase between two frequencies, weighted by the shared power. Good for filter delays. */
export function phaseDelay(x: ArrayLike<number>, y: ArrayLike<number>, hz: number, f0: number, f1: number, mask: Uint8Array | null = null): { ms: number; coherence: number } | null {
  const c = crossSpectrum(x, y, hz, Math.min(4, f0 / 1.5), mask);
  if (!c.segments) return null;
  let num = 0;
  let den = 0;
  let coh = 0;
  for (let k = Math.max(1, Math.ceil(f0 / c.df)); k * c.df <= f1 && k < c.sxx.length; k++) {
    const f = k * c.df;
    const g = coherence(c, k);
    const w = Math.hypot(c.re[k], c.im[k]) * g;
    const phi = -Math.atan2(c.im[k], c.re[k]);
    num += w * f * phi;
    den += w * f * f;
    coh += w * f * f * g;
  }
  return den > 0 ? { ms: (num / den / (2 * Math.PI)) * 1000, coherence: coh / den } : null;
}

/** Time constant in ms of a first order lag from x to y, from the phase between two frequencies. A small dead time is counted in. */
export function lagTime(x: ArrayLike<number>, y: ArrayLike<number>, hz: number, f0: number, f1: number, mask: Uint8Array | null = null): { ms: number; coherence: number } | null {
  const c = crossSpectrum(x, y, hz, Math.min(2, f0 / 1.5), mask);
  if (!c.segments) return null;
  const pts: [w: number, phase: number, weight: number][] = [];
  let sum = 0;
  let coh = 0;
  for (let k = Math.max(1, Math.ceil(f0 / c.df)); k * c.df <= f1 && k < c.sxx.length; k++) {
    const g = coherence(c, k);
    const weight = Math.hypot(c.re[k], c.im[k]) * g * k * k;
    pts.push([2 * Math.PI * k * c.df, -Math.atan2(c.im[k], c.re[k]), weight]);
    sum += weight;
    coh += weight * g;
  }
  if (!(sum > 0)) return null;
  const cost = (tau: number): number => { let e = 0; for (const [w, p, g] of pts) e += g * (p - Math.atan(w * tau)) ** 2; return e; };
  // Coarse scan on a logarithmic scale, then golden section
  let best = 0.001;
  for (let tau = 0.001; tau < 0.4; tau *= 1.15) if (cost(tau) < cost(best)) best = tau;
  let a = best / 1.15;
  let b = best * 1.15;
  for (let i = 0; i < 30; i++) { const m1 = b - (b - a) * 0.618; const m2 = a + (b - a) * 0.618; if (cost(m1) < cost(m2)) b = m2; else a = m1; }
  return { ms: ((a + b) / 2) * 1000, coherence: coh / sum };
}

/** Lag of y behind x in ms at the maximum of the normalised cross correlation, up to maxMs. */
export function correlationLag(x: ArrayLike<number>, y: ArrayLike<number>, hz: number, maxMs: number): { ms: number; r: number } {
  const n = Math.min(x.length, y.length);
  const span = Math.ceil((maxMs / 1000) * hz);
  const size = nextPow2(n + span + 2);
  const fft = plan(size);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) { mx += x[i]; my += y[i]; }
  mx /= n; my /= n;
  let ex = 0;
  let ey = 0;
  for (let i = 0; i < n; i++) { re[i] = x[i] - mx; im[i] = y[i] - my; ex += re[i] ** 2; ey += im[i] ** 2; }
  fft.forward(re, im);
  const cr = new Float64Array(size);
  const ci = new Float64Array(size);
  for (let k = 0; k < size; k++) {
    const m = (size - k) % size;
    const xr = (re[k] + re[m]) / 2, xi = (im[k] - im[m]) / 2, yr = (im[k] + im[m]) / 2, yi = (re[m] - re[k]) / 2;
    cr[k] = xr * yr + xi * yi;
    ci[k] = xr * yi - xi * yr;
  }
  fft.inverse(cr, ci);
  let best = 0;
  for (let l = 1; l <= span; l++) if (cr[l] > cr[best]) best = l;
  const a = cr[(best + size - 1) % size];
  const b = cr[best];
  const c = cr[(best + 1) % size];
  const d = a - 2 * b + c;
  const off = best > 0 && best < span && d < 0 ? (0.5 * (a - c)) / d : 0;
  return { ms: ((best + off) / hz) * 1000, r: ex > 0 && ey > 0 ? b / Math.sqrt(ex * ey) : 0 };
}
