// Closed loop step response from ordinary flying: Wiener deconvolution of setpoint and gyro, the idea behind PIDtoolbox and PID-Analyzer.
//
// Overlapping windows of the flight are pooled into auto and cross spectra (H1 estimate, noise in the gyro averages out).
// Every frequency is then weighted by how sure the estimate is there: the coherence tells signal from noise, so the noise term of
// the Wiener filter is measured and not a constant that would bend the rise time. The integral of the impulse response is the step response.
import { hann, nextPow2, plan } from './fft';
import { accumulateCross, type CrossSpectrum } from './spectrum';

export interface StepResponse {
  /** ms between two points of the curves. */
  dt: number;
  /** Response to a setpoint step of 1, from 0 to 500 ms. */
  curve: Float32Array;
  /** One standard deviation of the curve, from leaving out parts of the flight. */
  sigma: Float32Array;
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
  /** Windows with enough stick movement. */
  segments: number;
  /** 0..1, mean coherence of setpoint and gyro over the frequencies the pilot excited. */
  confidence: number;
}

export interface StepOptions { mask?: Uint8Array | null; /** Only windows whose largest setpoint lies in this range, deg/s */ minRate?: number; maxRate?: number }

const RESPONSE_S = 0.5;
const LEAD_S = 0.04;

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
  const curve = integrate(total, hz, m, fft, re, im);
  const sigma = new Float32Array(m);
  if (groups.length > 1) {
    const mean = new Float64Array(m);
    const sq = new Float64Array(m);
    for (const g of groups) {
      const rest = blank();
      add(rest, total, 1);
      add(rest, g, -1);
      const c = integrate(rest, hz, m, fft, re, im);
      for (let i = 0; i < m; i++) { mean[i] += c[i] / groups.length; sq[i] += (c[i] * c[i]) / groups.length; }
    }
    for (let i = 0; i < m; i++) sigma[i] = Math.sqrt(Math.max(0, sq[i] - mean[i] * mean[i]) * (groups.length - 1));
  }
  return { ...measure(curve, hz), dt: 1000 / hz, curve, sigma, segments: starts.length, confidence: confidence(total) };
}

function integrate(c: CrossSpectrum, hz: number, m: number, fft: ReturnType<typeof plan>, re: Float64Array, im: Float64Array): Float32Array {
  const n = c.n;
  const half = n / 2;
  // Hann windows with 75 % overlap carry about half as much independent information as their number says.
  const k = Math.max(2, c.segments * 0.52);
  // Coherence smoothed over neighbours: zero padding makes them redundant and single bins are noisy.
  const g = new Float64Array(half + 1);
  for (let i = 0; i <= half; i++) {
    let xx = 0, yy = 0, a = 0, b = 0;
    for (let j = Math.max(0, i - 2); j <= Math.min(half, i + 2); j++) { xx += c.sxx[j]; yy += c.syy[j]; a += c.re[j]; b += c.im[j]; }
    const raw = xx * yy > 0 ? (a * a + b * b) / (xx * yy) : 0;
    g[i] = Math.max(0, (raw - 1 / k) / (1 - 1 / k));
  }
  // Beyond the frequency where the pilot stops moving the sticks faster there is only noise left.
  const reach = Math.max(2, Math.round(3 / c.df));
  let edge = half;
  for (let i = Math.round(5 / c.df); i <= half - reach; i++) {
    let m = 0;
    for (let j = i - reach; j <= i + reach; j++) m += g[Math.max(0, j)];
    if (m / (2 * reach + 1) < 0.6) { edge = i; break; }
  }
  let top = 0;
  for (let i = 0; i <= half; i++) if (c.sxx[i] > top) top = c.sxx[i];
  for (let i = 0; i <= half; i++) {
    const q = g[i] > 0 ? 1 / (1 + (1 - g[i]) / (g[i] * k)) : 0;
    // Wiener: noise power of the pooled estimate against the power of the setpoint
    const d = c.sxx[i] + (c.syy[i] * (1 - g[i])) / k + top * 1e-13;
    re[i] = (c.re[i] / d) * q;
    im[i] = (c.im[i] / d) * q;
  }
  if (edge < half) extend(re, im, edge, half);
  for (let i = 1; i < half; i++) { re[n - i] = re[i]; im[n - i] = -im[i]; }
  im[0] = 0;
  im[half] = 0;
  fft.inverse(re, im);
  const out = new Float32Array(m);
  let s = 0;
  // A band limited estimate starts to move slightly before zero.
  for (let i = -Math.round(LEAD_S * hz); i < 0; i++) s += re[n + i];
  for (let i = 0; i < m; i++) { s += re[i]; out[i] = s; }
  return out;
}

/**
 * Continues the frequency response past the last trustworthy bin. Cutting it off there would ring, and that ringing looks exactly like
 * the overshoot we want to measure. Loops roll off along a power law with a steady delay, both are read from the upper part of the band.
 */
function extend(re: Float64Array, im: Float64Array, edge: number, half: number): void {
  const from = Math.max(1, Math.floor(edge * 0.55));
  let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0; // log magnitude over log frequency
  let tx = 0, tp = 0, txx = 0, txp = 0; // phase over frequency
  let last = 0;
  for (let i = from; i <= edge; i++) {
    const x = Math.log(i / edge);
    const y = Math.log(Math.max(1e-6, Math.hypot(re[i], im[i])));
    let ph = Math.atan2(im[i], re[i]);
    if (i > from) ph += 2 * Math.PI * Math.round((last - ph) / (2 * Math.PI));
    last = ph;
    sw++; sx += x; sy += y; sxx += x * x; sxy += x * y;
    const u = i - edge;
    tx += u; tp += ph; txx += u * u; txp += u * ph;
  }
  const slope = Math.max(-4, Math.min(-1, (sw * sxy - sx * sy) / (sw * sxx - sx * sx || 1)));
  const mag = Math.exp((sy - slope * sx) / sw);
  const turn = Math.min(0, (sw * txp - tx * tp) / (sw * txx - tx * tx || 1));
  const phase = (tp - turn * tx) / sw;
  for (let i = from; i <= half; i++) {
    const x = i / edge;
    const own = x < 0.8 ? 1 : x > 1 ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * (x - 0.8)) / 0.2);
    if (own === 1) continue;
    const m = mag * x ** slope;
    const p = phase + turn * (i - edge);
    re[i] = own * re[i] + (1 - own) * m * Math.cos(p);
    im[i] = own * im[i] + (1 - own) * m * Math.sin(p);
  }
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
export function measure(curve: ArrayLike<number>, hz: number): Omit<StepResponse, 'dt' | 'curve' | 'sigma' | 'segments' | 'confidence'> {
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
