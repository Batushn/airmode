// The simplified tuning sliders of Betaflight (config/simplified_tuning.c), and the way back from a set of gains to slider positions.
import type { TuneParams, TuneSliders } from '../../../core/types';
import type { ParamKey } from '../../../sim/gen';
import { defOf } from './params';

export type SliderId = keyof TuneSliders;
export const NEUTRAL: TuneSliders = { master: 100, pi: 100, i: 100, d: 100, d_max: 100, ff: 100, pitch_pi: 100, pitch_d: 100, gyro_filter: 100, dterm_filter: 100 };
export const PID_SLIDERS = ['master', 'pi', 'i', 'd', 'd_max', 'ff', 'pitch_pi', 'pitch_d'] as const satisfies readonly SliderId[];

type Get = (k: ParamKey) => number;
const AXES = ['roll', 'pitch', 'yaw'] as const;
const BASE = { roll: { p: 45, i: 80, d: 30, f: 120, dm: 40 }, pitch: { p: 47, i: 84, d: 34, f: 125, dm: 46 }, yaw: { p: 45, i: 80, d: 0, f: 120, dm: 0 } };
const GYRO: [ParamKey, number][] = [['fc.gyro_lpf1_dyn_min', 250], ['fc.gyro_lpf1_dyn_max', 500], ['fc.gyro_lpf1_static_hz', 250], ['fc.gyro_lpf2_hz', 500]];
const DTERM: [ParamKey, number][] = [['fc.dterm_lpf1_dyn_min', 75], ['fc.dterm_lpf1_dyn_max', 150], ['fc.dterm_lpf1_static_hz', 75], ['fc.dterm_lpf2_hz', 150]];

/** Gains before rounding. */
function gains(s: TuneSliders): Map<ParamKey, number> {
  const out = new Map<ParamKey, number>(), m = s.master / 100, pi = s.pi / 100, d = s.d / 100, ff = s.ff / 100, i = s.i / 100, x = s.d_max / 100;
  for (const a of AXES) {
    const b = BASE[a], pd = a === 'pitch' ? s.pitch_d / 100 : 1, pp = a === 'pitch' ? s.pitch_pi / 100 : 1;
    out.set(`fc.p_${a}`, b.p * m * pi * pp);
    out.set(`fc.i_${a}`, b.i * m * pi * i * pp);
    out.set(`fc.d_${a}`, b.d * m * d * pd);
    out.set(`fc.f_${a}`, b.f * m * pp * ff);
    out.set(`fc.d_max_${a}`, b.dm > 0 ? b.dm * m * d * pd * (x + (1 - x) * b.d / b.dm) : 0);
  }
  return out;
}
/** Betaflight assigns the float to an integer, which cuts it off. The small lift only repairs floating point dust. */
const cut = (k: ParamKey, v: number) => Math.min(defOf(k).max, Math.max(0, Math.floor(v + 1e-6)));

/** What a slider set gives on a tune that follows the sliders exactly. */
export function pidsOf(s: TuneSliders): TuneParams { const out: TuneParams = {}; for (const [k, v] of gains(s)) out[k] = cut(k, v); return out; }

/** Factors between the gains in use and what the sliders say, for gains that were set by hand. */
export type Hand = Partial<Record<ParamKey, number>>;
export function handOf(get: Get, s: TuneSliders): Hand {
  const out: Hand = {};
  for (const [k, v] of gains(s)) { const now = get(k); if (Math.abs(now - cut(k, v)) >= 1.5) out[k] = v > 0 ? now / v : now > 0 ? now : 0; }
  return out;
}

/** Moves the gains with the sliders. Gains set by hand keep their ratio to the slider value. */
export function applySliders(get: Get, s: TuneSliders, hand: Hand, which: 'pid' | 'gyro' | 'dterm'): TuneParams {
  const out: TuneParams = {};
  if (which === 'pid') { for (const [k, v] of gains(s)) { const h = hand[k]; out[k] = h === undefined ? cut(k, v) : v > 0 ? Math.min(defOf(k).max, Math.round(v * h)) : h; } return out; }
  // A filter that is switched off stays off.
  for (const [k, base] of which === 'gyro' ? GYRO : DTERM) if (get(k) > 0) out[k] = Math.min(1000, Math.floor(base * (which === 'gyro' ? s.gyro_filter : s.dterm_filter) / 100));
  return out;
}

const pct = (v: number, lo = 0, hi = 200) => Math.min(hi, Math.max(lo, Math.round(v * 100)));
/** Slider positions that come closest to the gains. The master slider only appears when every gain is scaled alike, otherwise it stays at 100. */
export function inferSliders(get: Get): TuneSliders {
  const p = get('fc.p_roll') / 45, d = get('fc.d_roll') / 30, i = p > 0 ? get('fc.i_roll') / 80 / p : 1, f = get('fc.f_roll') / 120;
  const m = Math.max(p, d, f) - Math.min(p, d, f) < 0.03 && p > 0 ? p : 1;
  const dm = get('fc.d_max_roll'), x = d > 0 ? (dm / (40 * d) - 0.75) / 0.25 : 1;
  const filter = (rows: [ParamKey, number][]) => { const r = rows.find(([k]) => get(k) > 0); return r ? pct(get(r[0]) / r[1], 10) : 100; };
  return {
    master: pct(m), pi: pct(p / m), i: pct(i), d: pct(d / m), d_max: pct(x), ff: pct(f / m),
    pitch_pi: p > 0 ? pct(get('fc.p_pitch') / 47 / p) : 100, pitch_d: d > 0 ? pct(get('fc.d_pitch') / 34 / d) : 100,
    gyro_filter: filter(GYRO), dterm_filter: filter(DTERM),
  };
}
/** Stored positions as long as they still describe the tune, otherwise the closest ones. */
export function slidersFor(get: Get, stored?: TuneSliders): TuneSliders {
  if (stored) {
    const s = { ...NEUTRAL, ...stored }, g = gains(s);
    let off = 0; for (const [k, v] of g) if (Math.abs(get(k) - cut(k, v)) >= 1.5) off++;
    if (off <= 4) return s;
  }
  return inferSliders(get);
}
