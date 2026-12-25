// Tunes by flying style: factors on the gains that suit this size of drone, plus the switches that make the difference in feel.
import { hasPart, PRESETS, part, type BatterySpec, type MotorSpec, type PropSpec } from '../../../drone';
import { L } from '../../../core/i18n';
import type { DroneConfig, L10n, TuneParams } from '../../../core/types';
import type { ParamKey } from '../../../sim/gen';
import { defOf, isTuneKey } from './params';

export interface Style {
  id: 'race' | 'freestyle' | 'cinematic' | 'whoop' | 'longrange';
  name: L10n; text: L10n;
  /** Factors on P, I, D, D max, feedforward and on the cutoffs of the gyro and D filters. */
  gain: { p: number; i: number; d: number; dm: number; f: number; gyro: number; dterm: number; /** On the cutoff of I term relax, which depends on the weight of the drone. */ relax: number };
  set: TuneParams;
  /** centre, max, expo for roll and pitch, then yaw. Actual rates, raw numbers. */
  rates: [rc: number, max: number, expo: number, yawRc: number, yawMax: number, yawExpo: number];
  throttle: TuneParams;
}
const NO_THROTTLE_CURVE: TuneParams = { 'rates.thr_mid': 50, 'rates.thr_expo': 0, 'rates.thr_hover': 50 };
export const STYLES: Style[] = [
  {
    id: 'race', name: L('Race', 'Yarış'), text: L('Glued to the stick. Strong feedforward, light filters, wide centre for corrections in the gate.', 'Sticke yapışık. Güçlü feedforward, hafif filtre, kapıda düzeltme için canlı orta.'),
    gain: { p: 1.05, i: 0.95, d: 1, dm: 1, f: 1.3, gyro: 1.2, dterm: 1.15, relax: 1.25 },
    set: { 'fc.ff_smooth_factor': 35, 'fc.ff_boost': 18, 'fc.ff_averaging': 0, 'fc.ff_jitter_factor': 5, 'fc.ff_transition': 0, 'fc.throttle_boost': 7, 'fc.anti_gravity_gain': 80, 'rx.smoothing_auto': 25 },
    rates: [10, 60, 15, 10, 50, 10], throttle: NO_THROTTLE_CURVE,
  },
  {
    id: 'freestyle', name: L('Freestyle', 'Freestyle'), text: L('Clean stops after flips and calm propwash. Fast at the end of the stick, relaxed in the middle.', 'Flip sonunda temiz duruş, sakin propwash. Stickin ucunda hızlı, ortasında rahat.'),
    gain: { p: 1, i: 1, d: 1.08, dm: 1.08, f: 1, gyro: 1, dterm: 1, relax: 0.8 },
    set: { 'fc.ff_smooth_factor': 65, 'fc.ff_boost': 15, 'fc.ff_averaging': 1, 'fc.ff_jitter_factor': 7, 'fc.ff_transition': 0, 'fc.throttle_boost': 5, 'fc.anti_gravity_gain': 80, 'rx.smoothing_auto': 30 },
    rates: [7, 75, 15, 7, 62, 10], throttle: NO_THROTTLE_CURVE,
  },
  {
    id: 'cinematic', name: L('Cinematic', 'Sinematik'), text: L('Every move eases in and out. Little feedforward, slow centre, fine throttle around the hover.', 'Her hareket yumuşak başlar ve biter. Az feedforward, yavaş orta, hover çevresinde hassas gaz.'),
    gain: { p: 0.95, i: 1, d: 1.05, dm: 1, f: 0.35, gyro: 1, dterm: 1, relax: 0.9 },
    set: { 'fc.ff_smooth_factor': 85, 'fc.ff_boost': 0, 'fc.ff_averaging': 2, 'fc.ff_jitter_factor': 12, 'fc.ff_transition': 30, 'fc.throttle_boost': 0, 'fc.anti_gravity_gain': 80, 'rx.smoothing_auto': 80 },
    rates: [4, 42, 30, 4, 34, 30], throttle: { 'rates.thr_mid': 35, 'rates.thr_expo': 35, 'rates.thr_hover': 35 },
  },
  {
    id: 'whoop', name: L('Whoop', 'Whoop'), text: L('For small rooms: strong low throttle, high idle, the same punch on a full and an empty pack.', 'Küçük odalar için: güçlü düşük gaz, yüksek rölanti, dolu ve boş bataryada aynı punch.'),
    gain: { p: 0.95, i: 1, d: 0.95, dm: 0.95, f: 0.9, gyro: 1.1, dterm: 1.1, relax: 1.15 },
    set: { 'fc.ff_smooth_factor': 50, 'fc.ff_boost': 12, 'fc.ff_averaging': 1, 'fc.ff_jitter_factor': 7, 'fc.ff_transition': 0, 'fc.throttle_boost': 5, 'fc.thrust_linear': 20, 'fc.vbat_sag_comp': 80, 'fc.motor_idle': 7, 'rx.smoothing_auto': 30 },
    rates: [8, 60, 25, 8, 50, 20], throttle: { 'rates.thr_mid': 45, 'rates.thr_expo': 20, 'rates.thr_hover': 45 },
  },
  {
    id: 'longrange', name: L('Long range', 'Uzun menzil'), text: L('Holds its line in wind for a long time without work. Slow rates, quiet motors, easy on the pack.', 'Rüzgârda uzun süre uğraştırmadan çizgisini korur. Yavaş dönüş, sessiz motor, bataryaya nazik.'),
    gain: { p: 0.95, i: 1.15, d: 1, dm: 0.95, f: 0.6, gyro: 0.95, dterm: 0.95, relax: 0.75 },
    set: { 'fc.ff_smooth_factor': 75, 'fc.ff_boost': 5, 'fc.ff_averaging': 2, 'fc.ff_jitter_factor': 10, 'fc.ff_transition': 10, 'fc.throttle_boost': 0, 'fc.vbat_sag_comp': 0, 'fc.anti_gravity_gain': 80, 'rx.smoothing_auto': 50 },
    rates: [5, 42, 5, 5, 34, 5], throttle: { 'rates.thr_mid': 30, 'rates.thr_expo': 20, 'rates.thr_hover': 30 },
  },
];

/** The factory drone that is closest in prop size and weight: its gains are a safe start for a build of this class. */
export function classOf(d: DroneConfig): DroneConfig {
  const size = (c: DroneConfig) => { try { const m = part<MotorSpec>(c.parts.motor); return [Math.log(part<PropSpec>(c.parts.prop).diameter_in), Math.log(m.mass_g)] as const; } catch { return [Math.log(5.1), Math.log(33)] as const; } };
  const [a, b] = size(d); let best = PRESETS[0], err = Infinity;
  for (const p of PRESETS) { const [x, y] = size(p), e = Math.abs(x - a) + 0.35 * Math.abs(y - b); if (e < err) { err = e; best = p; } }
  return best;
}
const AXES = ['roll', 'pitch', 'yaw'] as const;
export function applyStyle(d: DroneConfig, s: Style, withRates: boolean): TuneParams {
  const base = classOf(d).tune, out: TuneParams = {}, get = (k: ParamKey) => base[k] ?? defOf(k).def;
  for (const [k, v] of Object.entries(base)) if (isTuneKey(k) && k.startsWith('fc.')) out[k] = v;
  const mul = (k: ParamKey, f: number) => { const def = defOf(k), v = get(k); if (v > 0) out[k] = Math.min(def.max, Math.round(v * f)); };
  for (const a of AXES) { mul(`fc.p_${a}`, s.gain.p); mul(`fc.i_${a}`, s.gain.i); mul(`fc.d_${a}`, s.gain.d); mul(`fc.d_max_${a}`, s.gain.dm); mul(`fc.f_${a}`, s.gain.f); }
  for (const k of ['fc.gyro_lpf1_dyn_min', 'fc.gyro_lpf1_dyn_max', 'fc.gyro_lpf2_hz'] as const) mul(k, s.gain.gyro);
  for (const k of ['fc.dterm_lpf1_dyn_min', 'fc.dterm_lpf1_dyn_max', 'fc.dterm_lpf2_hz'] as const) mul(k, s.gain.dterm);
  mul('fc.iterm_relax_cutoff', s.gain.relax);
  Object.assign(out, s.set);
  // One and two cell packs sag by a fifth, bigger ones do not need the help and lose top end to it.
  if (s.id === 'whoop' && hasPart(d.parts.battery) && part<BatterySpec>(d.parts.battery).cells > 2) out['fc.vbat_sag_comp'] = 0;
  if (withRates) {
    const [rc, max, expo, yrc, ymax, yexpo] = s.rates;
    Object.assign(out, { 'rates.type': 3, 'rates.rc_roll': rc, 'rates.rc_pitch': rc, 'rates.rc_yaw': yrc, 'rates.super_roll': max, 'rates.super_pitch': max, 'rates.super_yaw': ymax, 'rates.expo_roll': expo, 'rates.expo_pitch': expo, 'rates.expo_yaw': yexpo } satisfies TuneParams, s.throttle);
  } else for (const [k, v] of Object.entries(d.tune)) if (k.startsWith('rates.') && isTuneKey(k)) out[k] = v;
  // A chosen radio link belongs to the pilot, not to the style.
  for (const k of ['rx.rate_hz', 'rx.latency_ms', 'rx.jitter_ms', 'rx.deadband', 'rx.yaw_deadband', 'fc.looptime_khz', 'fc.pid_denom'] as const) if (d.tune[k] !== undefined) out[k] = d.tune[k];
  return out;
}
