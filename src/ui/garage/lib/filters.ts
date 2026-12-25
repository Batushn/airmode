// Frequency response of the filter chain between gyro, PID loop and D term, with the same difference equations as the flight controller.
import type { ParamKey } from '../../../sim/gen';

type Get = (k: ParamKey) => number;
/** Numerator and denominator of a biquad in z^-1. */
type Bq = [b0: number, b1: number, b2: number, a1: number, a2: number];
export interface Stage { id: string; /** Hz the stage runs at */ fs: number; parts: { bq: Bq; weight: number }[] }

const pt1 = (fc: number, fs: number): Bq => { const w = 2 * Math.PI * fc / fs, k = w / (w + 1); return [k, 0, 0, k - 1, 0]; };
/** RBJ bilinear lowpass, Butterworth. */
function lowpass(fc: number, fs: number): Bq { const w = 2 * Math.PI * Math.min(fc, fs * 0.48) / fs, c = Math.cos(w), a = Math.sin(w) / Math.SQRT2, n = 1 + a; return [(1 - c) / 2 / n, (1 - c) / n, (1 - c) / 2 / n, -2 * c / n, (1 - a) / n]; }
function notch(f: number, q: number, fs: number): Bq { const w = 2 * Math.PI * Math.min(f, fs * 0.48) / fs, c = Math.cos(w), a = Math.sin(w) / (2 * q), n = 1 + a; return [1 / n, -2 * c / n, 1 / n, -2 * c / n, (1 - a) / n]; }
/** Q of a notch from its centre and lower edge. */
export const notchQ = (f: number, cut: number) => f * cut / (f * f - cut * cut);

const lpf = (id: string, type: number, fc: number, fs: number): Stage | null => {
  if (!(fc > 0)) return null;
  const n = type === 2 ? 2 : type === 3 ? 3 : 1, k = type === 2 ? 1.553774 : type === 3 ? 1.9614592 : 1;
  return { id, fs, parts: type === 1 ? [{ bq: lowpass(fc, fs), weight: 1 }] : Array.from({ length: n }, () => ({ bq: pt1(fc * k, fs), weight: 1 })) };
};
/** Cutoff of a dynamic lowpass at a throttle of 0..1. */
export const dynCutoff = (min: number, max: number, expo: number, t: number) => (max - min) * (t * (1 - t) * expo / 10 + t) + min;

export interface Chain { gyro: Stage[]; dterm: Stage[] }
/** `motorHz` is the speed of the motors at this throttle. The dynamic notches sit where they usually settle: on the noise the RPM filter leaves, or on the motors without it. */
export function chain(get: Get, throttle: number, motorHz: number): Chain {
  const fg = get('fc.looptime_khz') * 1000, fp = fg / Math.max(1, get('fc.pid_denom')), gyro: Stage[] = [], dterm: Stage[] = [];
  const push = (to: Stage[], s: Stage | null) => { if (s && s.parts.length) to.push(s); };
  const fixed = (id: string, f: number, cut: number): Stage | null => (f > 0 && cut > 0 && cut < f ? { id, fs: fp, parts: [{ bq: notch(f, notchQ(f, cut), fp), weight: 1 }] } : null);
  const dyn = (min: number, max: number, still: number, expo: number) => (min > 0 ? dynCutoff(min, Math.max(min, max), expo, throttle) : still);

  push(gyro, lpf('lpf2', get('fc.gyro_lpf2_type'), get('fc.gyro_lpf2_hz'), fg));
  const rpm: Stage = { id: 'rpm', fs: fp, parts: [] }, lo = get('fc.rpm_min_hz'), fade = get('fc.rpm_fade_range'), q = get('fc.rpm_q') / 100;
  for (let h = 1; h <= get('fc.rpm_harmonics'); h++) {
    const weight = get(`fc.rpm_weight${h as 1 | 2 | 3}`) / 100;
    // Four motors never turn at exactly the same speed.
    for (const m of [0.97, 0.99, 1.01, 1.03]) { const f = motorHz * m * h, w = weight * (fade > 0 ? Math.min(1, Math.max(0, (f - lo) / fade)) : f > lo ? 1 : 0); if (w > 0) rpm.parts.push({ bq: notch(Math.max(lo, f), q, fp), weight: w }); }
  }
  push(gyro, rpm);
  push(gyro, fixed('notch1', get('fc.gyro_notch1_hz'), get('fc.gyro_notch1_cutoff')));
  push(gyro, fixed('notch2', get('fc.gyro_notch2_hz'), get('fc.gyro_notch2_cutoff')));
  push(gyro, lpf('lpf1', get('fc.gyro_lpf1_type'), dyn(get('fc.gyro_lpf1_dyn_min'), get('fc.gyro_lpf1_dyn_max'), get('fc.gyro_lpf1_static_hz'), 5), fp));
  const n = get('fc.dyn_notch_count'), a = get('fc.dyn_notch_min'), b = Math.max(a, get('fc.dyn_notch_max')), dq = get('fc.dyn_notch_q') / 100;
  if (n > 0) {
    const free = get('fc.rpm_harmonics') === 0, at = Array.from({ length: n }, (_, i) => (free ? motorHz * (i + 1) : a * (b / a) ** ((i + 1) / (n + 1))));
    push(gyro, { id: 'dyn', fs: fp, parts: at.map((f) => ({ bq: notch(Math.min(b, Math.max(a, f)), dq, fp), weight: 1 })) });
  }
  push(dterm, fixed('dnotch', get('fc.dterm_notch_hz'), get('fc.dterm_notch_cutoff')));
  push(dterm, lpf('dlpf1', get('fc.dterm_lpf1_type'), dyn(get('fc.dterm_lpf1_dyn_min'), get('fc.dterm_lpf1_dyn_max'), get('fc.dterm_lpf1_static_hz'), get('fc.dterm_lpf1_dyn_expo')), fp));
  push(dterm, lpf('dlpf2', get('fc.dterm_lpf2_type'), get('fc.dterm_lpf2_hz'), fp));
  return { gyro, dterm };
}

/** Complex response of some stages at one frequency. */
export function response(stages: Stage[], f: number): { db: number; /** Phase lag as time */ delay: number } {
  let re = 1, im = 0;
  for (const s of stages) {
    const w = 2 * Math.PI * f / s.fs, c1 = Math.cos(w), s1 = -Math.sin(w), c2 = Math.cos(2 * w), s2 = -Math.sin(2 * w);
    for (const { bq: [b0, b1, b2, a1, a2], weight } of s.parts) {
      const nr = b0 + b1 * c1 + b2 * c2, ni = b1 * s1 + b2 * s2, dr = 1 + a1 * c1 + a2 * c2, di = a1 * s1 + a2 * s2, d = dr * dr + di * di;
      const hr = weight * (nr * dr + ni * di) / d + 1 - weight, hi = weight * (ni * dr - nr * di) / d;
      [re, im] = [re * hr - im * hi, re * hi + im * hr];
    }
  }
  // The lag stays far below half a turn at the frequencies the delay is asked for.
  return { db: 20 * Math.log10(Math.max(1e-6, Math.hypot(re, im))), delay: -Math.atan2(im, re) / (2 * Math.PI * f) * 1000 };
}
/** Delay in ms at the speed of quick stick moves and propwash corrections. */
export const DELAY_HZ = 30;
export const delayOf = (stages: Stage[]): number => (stages.length ? response(stages, DELAY_HZ).delay : 0);
