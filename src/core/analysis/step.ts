// Closed loop step response from ordinary flying: Wiener deconvolution of setpoint and gyro, the idea behind PIDtoolbox and PID-Analyzer.
//
// Overlapping windows of the flight are pooled into auto and cross spectra (noise in the gyro averages out). The impulse response is then
// the least squares answer to those spectra, every frequency weighted by how sure it is there, with two things known beforehand: a quad
// cannot answer before the stick moves, and its answer is smooth. A plain spectral division knows neither. Pilots hardly move the sticks
// faster than 20 Hz, so it would have to guess the rest of the spectrum, and the guess decides about rise time and overshoot.
// The integral of the impulse response is the step response.
import { hann, nextPow2, plan } from './fft';
import { accumulateCross, type CrossSpectrum } from './spectrum';

/** What a step or a flick does, times from the moment the stick passes the middle. */
export interface StepNumbers {
  /** Largest value of the curve. */
  peak: number;
  peakMs: number;
  /** Where the curve settles, 1 is perfect. */
  steady: number;
  /** Percent above the settled value, 0 without overshoot. */
  overshoot: number;
  /** 10 % to 90 % of the settled value. */
  riseMs: number;
  /** Time to 50 % of the settled value. */
  latencyMs: number;
  /** Last time the curve leaves the +-5 % band around the settled value. */
  settleMs: number;
  /** Lowest point after the peak in percent under the settled value: bounce back. */
  undershoot: number;
}
/** Answer to the quickest move a thumb makes, 40 ms from end to end. This is what the pilot sees; an ideal step is quicker than any stick. */
export interface Flick extends StepNumbers { curve: Float32Array; sigma: Float32Array }
export interface StepResponse extends StepNumbers {
  /** ms between two points of the curves. */
  dt: number;
  /** Response to a setpoint step of 1, from 0 to 500 ms. */
  curve: Float32Array;
  /** One standard deviation of the curve, from leaving out parts of the flight. */
  sigma: Float32Array;
  flick: Flick;
  /** Windows with enough stick movement. */
  segments: number;
  /** 0..1, mean coherence of setpoint and gyro over the frequencies the pilot excited. */
  confidence: number;
}

export interface StepOptions { mask?: Uint8Array | null; /** Only windows whose largest setpoint lies in this range, deg/s */ minRate?: number; maxRate?: number }

const RESPONSE_S = 0.5;

export function stepResponse(sp: Float32Array, gyro: Float32Array, hz: number, opts: StepOptions = {}): StepResponse | null {
  const len = Math.min(sp.length, Math.round(3 * hz));
  if (len < hz * 0.8) return null;
  const size = nextPow2(len + RESPONSE_S * hz);
  const half = size / 2;
  const { w } = hann(len);
  const hop = Math.max(1, len >> 2);
  const lo = opts.minRate ?? 20;
  const hi = opts.maxRate ?? Infinity;
  const mask = opts.mask ?? null;

  const starts: number[] = [];
  for (let s = 0; s + len <= sp.length; s += hop) {
    let max = 0;
    let ok = true;
    for (let i = s; i < s + len; i++) {
      if (mask && !mask[i]) { ok = false; break; }
      // What the window fades out does not count as excitation.
      const v = Math.abs(sp[i]) * w[i - s];
      if (v > max) max = v;
    }
    if (ok && max >= lo && max < hi) starts.push(s);
  }
  if (!starts.length) return null;

  const fft = plan(size);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const blank = (): CrossSpectrum => ({ df: hz / size, n: size, sxx: new Float64Array(half + 1), syy: new Float64Array(half + 1), re: new Float64Array(half + 1), im: new Float64Array(half + 1), segments: 0 });
  const groups: CrossSpectrum[] = [];
  const G = Math.min(8, starts.length);
  starts.forEach((s, i) => {
    const g = Math.floor((i * G) / starts.length);
    accumulateCross(sp, gyro, s, len, size, w, fft, re, im, (groups[g] ??= blank()), false);
  });
  const total = blank();
  const add = (into: CrossSpectrum, c: CrossSpectrum, k: number): void => {
    for (let i = 0; i <= half; i++) { into.sxx[i] += k * c.sxx[i]; into.syy[i] += k * c.syy[i]; into.re[i] += k * c.re[i]; into.im[i] += k * c.im[i]; }
    into.segments += k * c.segments;
  };
  for (const g of groups) add(total, g, 1);

  const m = Math.round(RESPONSE_S * hz) + 1;
  const curve = integrate(total, hz, m);
  const sigma = new Float32Array(m);
  if (groups.length > 1) {
    const mean = new Float64Array(m);
    const sq = new Float64Array(m);
    for (const g of groups) {
      const rest = blank();
      add(rest, total, 1);
      add(rest, g, -1);
      const c = integrate(rest, hz, m);
      for (let i = 0; i < m; i++) { mean[i] += c[i] / groups.length; sq[i] += (c[i] * c[i]) / groups.length; }
    }
    for (let i = 0; i < m; i++) sigma[i] = Math.sqrt(Math.max(0, sq[i] - mean[i] * mean[i]) * (groups.length - 1));
  }
  return { ...measure(curve, hz), dt: 1000 / hz, curve, sigma, flick: flick(curve, sigma, hz), segments: starts.length, confidence: confidence(total) };
}

/** The flick starts at 0, passes the middle at 20 ms and rests from 40 ms on. */
export const FLICK_MS = 40;
/** Weights of the flick: its speed, a bell curve whose steep part (10 to 90 %) takes 19 ms. */
export function flickShape(hz: number): Float64Array {
  const n = Math.round((FLICK_MS / 1000) * hz);
  const out = new Float64Array(n + 1);
  let sum = 0;
  for (let i = 0; i <= n; i++) { out[i] = Math.exp(-0.5 * (((i / n - 0.5) * FLICK_MS) / 8) ** 2) * Math.sin((Math.PI * i) / n) ** 0.5; sum += out[i]; }
  for (let i = 0; i <= n; i++) out[i] /= sum;
  return out;
}
function flick(curve: Float32Array, sigma: Float32Array, hz: number): Flick {
  const k = flickShape(hz);
  const blend = (x: Float32Array): Float32Array => x.map((_, i) => { let s = 0; for (let j = 0; j < k.length && j <= i; j++) s += k[j] * x[i - j]; return s; });
  const c = blend(curve);
  const m = measure(c, hz);
  const half = FLICK_MS / 2;
  return { ...m, curve: c, sigma: blend(sigma), latencyMs: m.latencyMs - half, peakMs: m.peakMs - half, settleMs: Math.max(0, m.settleMs - half) };
}

/** Smooth building blocks of an impulse response: cubic B-splines from 0 to 500 ms, 4 ms wide at the start and wider towards the end. */
interface Basis { count: number; /** value of every block at every sample */ x: Float32Array[]; /** spectrum up to TOP_HZ */ re: Float64Array[]; im: Float64Array[]; bins: number }
const TOP_HZ = 150;
const bases = new Map<string, Basis>();
function basis(hz: number, n: number): Basis {
  const key = `${hz}/${n}`;
  const known = bases.get(key);
  if (known) return known;
  const knots = [0, 0, 0, 0];
  for (let t = 0, d = 0.004; t < RESPONSE_S;) { if (t >= 0.04) d *= 1.15; t += d; knots.push(t); }
  const m = Math.round(RESPONSE_S * hz) + 1;
  const bins = Math.min(n / 2, Math.floor((TOP_HZ * n) / hz)) + 1;
  const out: Basis = { count: 0, x: [], re: [], im: [], bins };
  const spline = (i: number, k: number, t: number): number => {
    if (k === 0) return t >= knots[i] && t < knots[i + 1] ? 1 : 0;
    const p = knots[i + k] - knots[i];
    const q = knots[i + k + 1] - knots[i + 1];
    return (p > 0 ? ((t - knots[i]) / p) * spline(i, k - 1, t) : 0) + (q > 0 ? ((knots[i + k + 1] - t) / q) * spline(i + 1, k - 1, t) : 0);
  };
  const fft = plan(n);
  // The first block is not zero at zero: the answer to a stick starts from rest, so it is left out.
  for (let i = 1; i + 4 < knots.length; i++) {
    const x = new Float32Array(m);
    for (let k = 0; k < m; k++) x[k] = spline(i, 3, k / hz);
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    re.set(x);
    fft.forward(re, im);
    out.x.push(x); out.re.push(re.slice(0, bins)); out.im.push(im.slice(0, bins));
    out.count++;
  }
  bases.set(key, out);
  if (bases.size > 4) bases.delete(bases.keys().next().value as string);
  return out;
}

/** Nonlinear parts of a flight controller answer at frequencies the pilot did not ask for, some 60 dB below the main movement. */
const DISTORTION = 1e-6;
/** How much the impulse response usually bends from one block to the next, 1/s. A quick loop peaks near 100. */
const BEND = 20;

function integrate(c: CrossSpectrum, hz: number, m: number): Float32Array {
  const b = basis(hz, c.n);
  const K = b.count;
  // Hann windows with 75 % overlap carry about half as much independent information as their number says.
  const k = Math.max(2, c.segments * 0.52);
  let top = 0;
  for (let i = 0; i < b.bins; i++) if (c.syy[i] > top) top = c.syy[i];
  const A = new Float64Array(K * K);
  const v = new Float64Array(K);
  const reach = 2;
  for (let i = 0; i < b.bins; i++) {
    // Noise from the coherence, smoothed over neighbours: zero padding makes them redundant and single bins are noisy.
    let xx = 0, yy = 0, re = 0, im = 0;
    const lo = Math.max(0, i - reach), hi = Math.min(c.sxx.length - 1, i + reach);
    for (let j = lo; j <= hi; j++) { xx += c.sxx[j]; yy += c.syy[j]; re += c.re[j]; im += c.im[j]; }
    const g = xx * yy > 0 ? (re * re + im * im) / (xx * yy) : 0;
    const noise = (yy * Math.max(0, 1 - g)) / (hi - lo + 1) + top * DISTORTION;
    const w = ((k / 2) * (i === 0 ? 0.5 : 1)) / noise;
    const [sx, cr, ci] = [c.sxx[i] * w, c.re[i] * w, c.im[i] * w];
    for (let p = 0; p < K; p++) {
      const pr = b.re[p][i], pi = b.im[p][i];
      v[p] += pr * cr + pi * ci;
      const [ar, ai] = [pr * sx, pi * sx];
      const row = p * K;
      for (let q = p; q < K; q++) A[row + q] += ar * b.re[q][i] + ai * b.im[q][i];
    }
  }
  const bend = (hz / BEND) ** 2;
  // Second differences, with silence before the first and after the last block
  for (let p = -1; p <= K; p++) for (const [i, a] of [[p - 1, 1], [p, -2], [p + 1, 1]] as const) for (const [j, d] of [[p - 1, 1], [p, -2], [p + 1, 1]] as const) if (i >= 0 && j >= i && j < K) A[i * K + j] += a * d * bend;
  const x = solve(A, v, K);
  const out = new Float32Array(m);
  let s = 0;
  let before = 0;
  for (let i = 0; i < m; i++) {
    let h = 0;
    for (let p = 0; p < K; p++) h += x[p] * b.x[p][i];
    s += (h + before) / 2;
    before = h;
    out[i] = s;
  }
  return out;
}

/** Cholesky, upper triangle of a symmetric positive matrix. */
function solve(A: Float64Array, v: Float64Array, n: number): Float64Array {
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      let s = A[i * n + j];
      for (let k = 0; k < i; k++) s -= A[k * n + i] * A[k * n + j];
      if (j === i) A[i * n + i] = Math.sqrt(Math.max(s, 1e-300)); else A[i * n + j] = s / A[i * n + i];
    }
  }
  const x = v.slice();
  for (let i = 0; i < n; i++) { for (let k = 0; k < i; k++) x[i] -= A[k * n + i] * x[k]; x[i] /= A[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) x[i] -= A[i * n + k] * x[k]; x[i] /= A[i * n + i]; }
  return x;
}

function confidence(c: CrossSpectrum): number {
  let num = 0;
  let den = 0;
  for (let k = Math.max(1, Math.round(1 / c.df)); k * c.df < 25; k++) {
    const d = c.sxx[k] * c.syy[k];
    if (d <= 0) continue;
    const w = Math.sqrt(c.sxx[k]);
    num += (w * (c.re[k] ** 2 + c.im[k] ** 2)) / d;
    den += w;
  }
  return den > 0 ? num / den : 0;
}

/** Characteristic numbers of a step response sampled at hz. */
export function measure(curve: ArrayLike<number>, hz: number): StepNumbers {
  const at = (ms: number): number => Math.min(curve.length - 1, Math.round((ms / 1000) * hz));
  const ms = (i: number): number => (i / hz) * 1000;
  let steady = 0;
  const [a, b] = [at(280), at(450)];
  for (let i = a; i <= b; i++) steady += curve[i];
  steady /= b - a + 1;
  let p = 0;
  for (let i = 0; i <= at(250); i++) if (curve[i] > curve[p]) p = i;
  const cross = (level: number): number => {
    const v = level * steady;
    for (let i = 1; i < curve.length; i++) if (curve[i] >= v && curve[i - 1] < v) return ms(i - 1 + (v - curve[i - 1]) / (curve[i] - curve[i - 1]));
    return NaN;
  };
  let low = curve[p];
  for (let i = p; i <= at(280); i++) if (curve[i] < low) low = curve[i];
  let settle = 0;
  for (let i = curve.length - 1; i >= 0; i--) if (Math.abs(curve[i] / steady - 1) > 0.05) { settle = i + 1; break; }
  return {
    peak: curve[p], peakMs: ms(p), steady,
    overshoot: Math.max(0, (curve[p] / steady - 1) * 100),
    undershoot: Math.max(0, (1 - low / steady) * 100),
    riseMs: cross(0.9) - cross(0.1), latencyMs: cross(0.5), settleMs: ms(settle),
  };
}
