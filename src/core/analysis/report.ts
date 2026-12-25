// Everything the analyser knows about one log, in numbers.
import { AXES, axisChannel, flyingMask, type Axis, type FlightLog, type Marker } from './log';
import { bandRms, eachSegment, lagTime, drivenPeaks, orders, peaks, phaseDelay, toDb, welch, type OrderAnalysis, type Peak, type Spectrum } from './spectrum';
import { stepResponse, type StepResponse } from './step';
import { nearPow2 } from './fft';

/** Below this frequency the gyro shows flying, above it only noise the filters should remove. */
export const NOISE_HZ = 80;
export const WASH_BAND = [10, 80] as const;

export interface AxisReport {
  step: StepResponse | null;
  raw: Spectrum | null;
  filtered: Spectrum;
  dterm: Spectrum | null;
  /** RMS above NOISE_HZ, deg/s */
  noiseRaw: number;
  noiseFiltered: number;
  /** How much the gyro filters take away, dB */
  attenuation: number;
  /** RMS of the D term above NOISE_HZ in percent of motor output */
  dNoise: number;
  filterDelayMs: number | null;
  /** RMS of setpoint minus gyro over the whole flight, deg/s */
  tracking: number;
  /** How fast the quad turns away while the stick rests, deg/s: size of the mean error of every rest */
  drift: number;
  propwash: { rms: number; calm: number; score: number };
  /** Noise at fixed frequencies: frame and screws */
  resonances: Peak[];
  orders: OrderAnalysis | null;
}
export interface Report {
  hz: number;
  duration: number;
  /** Seconds with running motors */
  flight: number;
  axes: [AxisReport, AxisReport, AxisReport];
  /** End of every throttle chop, seconds */
  chops: number[];
  /** 0..100 over roll and pitch, null without a throttle chop */
  propwash: number | null;
  motors: {
    /** Share of the flight with at least one motor at the limit / at idle */
    high: number; low: number;
    /** RMS above NOISE_HZ in percent of full output */
    noise: number;
    /** Average output per motor, 0..1 */
    mean: [number, number, number, number];
    /** Time constant from command to rpm in ms, null without rpm data */
    lagMs: number | null;
  } | null;
  battery: { start: number; end: number; min: number; maxA: number; meanA: number; mah: number; /** pack resistance in mOhm, sag over current */ rMohm: number | null } | null;
}

/** Ends of throttle chops: at least `drop` less throttle within a quarter of a second. */
export function throttleChops(log: FlightLog, drop = 0.2): number[] {
  const x = log.ch.throttle;
  const out: number[] = [];
  if (!x) return out;
  const step = Math.max(1, Math.round(log.hz / 100));
  const n = Math.floor(log.n / step);
  let last = -100;
  for (let k = 3; k < n - 2; k++) {
    const v = x[k * step];
    let top = v;
    for (let j = Math.max(0, k - 25); j < k; j++) if (x[j * step] > top) top = x[j * step];
    if (top - v >= drop && x[(k + 2) * step] >= v - 0.01 && k - last >= 40) { out.push((k * step) / log.hz); last = k; }
  }
  return out;
}

/** 100 is a craft that ignores its own wash (under 2 deg/s), 0 shakes with 60 deg/s and more. */
export const washScore = (rms: number): number => Math.round(100 * (1 - Math.max(0, Math.min(1, Math.log(Math.max(rms, 1e-3) / 2) / Math.log(30)))));

/** Tumbling and hitting things: the gyro is far away from what the controller could have asked for. */
export function detectCrashes(log: FlightLog): number[] {
  const sp = AXES.map((_, a) => axisChannel(log, 'sp', a as Axis));
  const gy = AXES.map((_, a) => axisChannel(log, 'gyro', a as Axis));
  const out: number[] = [];
  const hold = Math.round(log.hz * 0.02);
  let run = 0;
  let last = -Infinity;
  for (let i = 0; i < log.n; i++) {
    let e = 0;
    for (let a = 0; a < 3; a++) { const s = sp[a]; const g = gy[a]; if (s && g) e = Math.max(e, Math.abs(g[i] - s[i]) - 0.5 * Math.abs(s[i])); }
    run = e > 500 ? run + 1 : 0;
    if (run === hold) { const t = (i - hold + 1) / log.hz; if (t - last > 1.5) out.push(t); last = t; }
  }
  return out;
}

/** Markers that can be read out of the signals themselves, for logs without events. */
export function derivedMarkers(log: FlightLog): Marker[] {
  const own = log.markers;
  const out: Marker[] = [...own];
  if (!own.some((m) => m.kind === 'crash')) for (const t of detectCrashes(log)) out.push({ t, kind: 'crash' });
  for (const t of throttleChops(log)) out.push({ t, kind: 'chop' });
  return out.sort((a, b) => a.t - b.t);
}

/** Flight without the moments around a crash. */
export function analysisMask(log: FlightLog): Uint8Array {
  const mask = flyingMask(log);
  const crashes = [...log.markers.filter((m) => m.kind === 'crash').map((m) => m.t), ...detectCrashes(log)];
  for (const t of crashes) mask.fill(0, Math.max(0, Math.round((t - 0.3) * log.hz)), Math.min(log.n, Math.round((t + 1) * log.hz)));
  return mask;
}

function lowpass(x: Float32Array, hz: number, f: number): Float32Array {
  const k = 1 - Math.exp((-2 * Math.PI * f) / hz);
  const out = new Float32Array(x.length);
  // forward and backward: no phase shift
  let a = x[0];
  for (let i = 0; i < x.length; i++) { a += k * (x[i] - a); out[i] = a; }
  for (let i = x.length - 1; i >= 0; i--) { a += k * (out[i] - a); out[i] = a; }
  return out;
}

/** Adds the frequency at which the frame answers to the motors. It is too well hidden under their noise for the fixed peaks of the residual. */
function addFrame(axes: AxisReport[], f1: number): void {
  const own = axes.slice(0, 2).filter((x) => x.orders && x.raw);
  const orders = own.map((x) => x.orders!);
  if (!orders.length) return;
  // Slower than the motors usually turn there are only a few quick passes, too few to tell a resonance from chance.
  const [d] = drivenPeaks(orders, Math.max(NOISE_HZ, 0.75 * orders[0].range[0]), f1, 1.8);
  if (!d) return;
  for (const x of own) {
    if (x.resonances.some((p) => Math.abs(p.hz / d.hz - 1) < 0.1)) continue;
    x.resonances.push({ hz: d.hz, prominence: d.prominence, db: toDb(x.raw!.psd[Math.round(d.hz / x.raw!.df)]), rms: bandRms(x.raw!, d.hz * 0.92, d.hz * 1.08) });
    x.resonances.sort((a, b) => b.rms - a.rms);
  }
}

export function analyse(log: FlightLog): Report {
  const mask = analysisMask(log);
  const { hz, n } = log;
  let fly = 0;
  for (let i = 0; i < n; i++) fly += mask[i];
  const chops = throttleChops(log);
  const washLen = nearPow2(0.5 * hz);
  const calm = mask.slice();
  for (const t of chops) calm.fill(0, Math.max(0, Math.round((t - 0.1) * hz)), Math.min(n, Math.round(t * hz) + washLen));

  const axis = (a: Axis): AxisReport => {
    const sp = axisChannel(log, 'sp', a) ?? new Float32Array(n);
    const gy = axisChannel(log, 'gyro', a) ?? new Float32Array(n);
    const raw = axisChannel(log, 'gyro_raw', a);
    const d = axisChannel(log, 'd', a);
    const filtered = welch(gy, hz, 2, mask);
    const rawS = raw ? welch(raw, hz, 2, mask) : null;
    const dS = d ? welch(d, hz, 2, mask) : null;
    const err = new Float32Array(n);
    let sq = 0;
    for (let i = 0; i < n; i++) { err[i] = sp[i] - gy[i]; if (mask[i]) sq += err[i] * err[i]; }
    // Every rest of the stick counts with its mean: what shakes to and fro in there is not for the I term to cure.
    let drift = 0;
    let rested = 0;
    const settle = Math.round(0.3 * hz);
    for (let i = 0, rest = 0, sum = 0; i <= n; i++) {
      if (i < n && Math.abs(sp[i]) < 15 && calm[i]) { if (++rest > settle) sum += err[i]; continue; }
      if (rest > settle + 0.25 * hz) { drift += Math.abs(sum); rested += rest - settle; }
      rest = sum = 0;
    }
    let wash = 0;
    let washN = 0;
    const [f0, f1] = WASH_BAND;
    for (const t of chops) {
      const s = Math.round(t * hz);
      if (s + washLen > n) continue;
      eachSegment(err.subarray(s, s + washLen), hz, washLen, washLen, mask.subarray(s, s + washLen), (psd) => {
        wash += bandRms({ df: hz / washLen, psd, segments: 1 }, f0, f1) ** 2;
        washN++;
      });
    }
    const washRms = washN ? Math.sqrt(wash / washN) : 0;
    const order = raw ? orders(log, raw, mask) : null;
    const top = hz / 2;
    const noiseRaw = rawS ? bandRms(rawS, NOISE_HZ, top) : 0;
    const noiseFiltered = bandRms(filtered, NOISE_HZ, top);
    return {
      step: stepResponse(sp, gy, hz, { mask }),
      raw: rawS, filtered, dterm: dS, noiseRaw, noiseFiltered,
      attenuation: noiseRaw > 0 && noiseFiltered > 0 ? 20 * Math.log10(noiseRaw / noiseFiltered) : 0,
      // PID sums are in thousandths of the motor range
      dNoise: dS ? bandRms(dS, NOISE_HZ, top) / 10 : 0,
      filterDelayMs: raw ? phaseDelay(raw, gy, hz, 8, 60, mask)?.ms ?? null : null,
      tracking: fly ? Math.sqrt(sq / fly) : 0,
      drift: rested > hz * 0.5 ? drift / rested : 0,
      propwash: { rms: washRms, calm: bandRms(welch(err, hz, 4, calm), f0, f1), score: washN ? washScore(washRms) : 100 },
      // What makes up less than a tenth of the noise is a ripple in the floor.
      resonances: order ? peaks(order.residual, NOISE_HZ, Math.min(600, top * 0.95), 6, 3).filter((p) => p.rms > 0.1 * noiseRaw) : [],
      orders: order,
    };
  };
  const axes: Report['axes'] = [axis(0), axis(1), axis(2)];
  addFrame(axes, Math.min(600, hz * 0.475));
  const counted = chops.filter((t) => Math.round(t * hz) + washLen <= n).length;
  return {
    hz, duration: n / hz, flight: fly / hz, axes, chops,
    propwash: counted ? Math.round((axes[0].propwash.score + axes[1].propwash.score) / 2) : null,
    motors: motorReport(log, mask, fly),
    battery: batteryReport(log, mask),
  };
}

function motorReport(log: FlightLog, mask: Uint8Array, fly: number): Report['motors'] {
  const m = [log.ch.m0, log.ch.m1, log.ch.m2, log.ch.m3];
  if (m.some((x) => !x) || !fly) return null;
  const [a, b, c, d] = m as Float32Array[];
  let floor = 1;
  for (let i = 0; i < log.n; i++) if (mask[i]) { const v = Math.min(a[i], b[i], c[i], d[i]); if (v < floor) floor = v; }
  let high = 0;
  let low = 0;
  const mean: [number, number, number, number] = [0, 0, 0, 0];
  for (let i = 0; i < log.n; i++) {
    if (!mask[i]) continue;
    if (Math.max(a[i], b[i], c[i], d[i]) >= 0.99) high++;
    if (Math.min(a[i], b[i], c[i], d[i]) <= floor + 0.004) low++;
    mean[0] += a[i]; mean[1] += b[i]; mean[2] += c[i]; mean[3] += d[i];
  }
  let noise = 0;
  for (const x of m as Float32Array[]) noise += bandRms(welch(x, log.hz, 4, mask), NOISE_HZ, log.hz / 2) ** 2 / 4;
  return {
    high: high / fly, low: low / fly, noise: Math.sqrt(noise) * 100,
    mean: mean.map((v) => v / fly) as typeof mean,
    lagMs: motorLag(log, mask),
  };
}

/** Time constant between motor command and rpm in ms, ESC delay included. */
export function motorLag(log: FlightLog, mask: Uint8Array): number | null {
  let sum = 0;
  let weight = 0;
  for (const k of [0, 1, 2, 3] as const) {
    const m = log.ch[`m${k}`];
    const r = log.ch[`rpm${k}`];
    if (!m || !r) return null;
    const p = lagTime(m, r, log.hz, 2, 14, mask);
    if (p && p.coherence > 0.3) { sum += p.ms * p.coherence; weight += p.coherence; }
  }
  return weight > 0 ? sum / weight : null;
}

function batteryReport(log: FlightLog, mask: Uint8Array): Report['battery'] {
  const v = log.ch.vbat;
  const a = log.ch.ibat;
  if (!v) return null;
  let first = -1;
  let last = 0;
  let min = Infinity;
  let maxA = 0;
  let sumA = 0;
  for (let i = 0; i < log.n; i++) {
    if (a) { sumA += a[i]; if (a[i] > maxA) maxA = a[i]; }
    if (!mask[i]) continue;
    if (first < 0) first = i;
    last = i;
    if (v[i] < min) min = v[i];
  }
  if (first < 0) return null;
  return { start: v[first], end: v[last], min, maxA, meanA: sumA / log.n, mah: sumA / log.hz / 3.6, rMohm: a ? packResistance(v, a, log.hz) : null };
}

/** Sag over current in mOhm: regression after removing the slow discharge curve from both signals. */
export function packResistance(v: Float32Array, a: Float32Array, hz: number): number | null {
  const step = Math.max(1, Math.round(hz / 50));
  const n = Math.floor(v.length / step);
  if (n < 200) return null;
  const vs = new Float32Array(n);
  const as = new Float32Array(n);
  for (let k = 0; k < n; k++) { let x = 0; let y = 0; for (let i = 0; i < step; i++) { x += v[k * step + i]; y += a[k * step + i]; } vs[k] = x / step; as[k] = y / step; }
  const vm = lowpass(vs, 50, 0.08);
  const am = lowpass(as, 50, 0.08);
  let saa = 0;
  let sav = 0;
  for (let k = 0; k < n; k++) { const da = as[k] - am[k]; saa += da * da; sav += da * (vs[k] - vm[k]); }
  if (saa / n < 1) return null;
  const r = (-sav / saa) * 1000;
  return r > 0 ? r : null;
}
