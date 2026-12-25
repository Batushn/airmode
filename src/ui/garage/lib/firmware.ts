// What older Betaflight versions called their settings and where their defaults were, read from the sources of 4.2 to 2025.12.
// The simulator itself speaks the current names and starts from the current defaults (sim/gen.ts).
import type { TuneParams } from '../../../core/types';

export type Firmware = '4.2' | '4.3' | '4.4' | '4.5' | '2025.12' | 'now';
/** Up to 4.5 d_roll was the high value and d_min_roll the one at rest. Since 2025.12 d_roll is the one at rest and d_max_roll the high one. */
export const hasDMin = (f: Firmware): boolean => f !== 'now' && f !== '2025.12';

const V2025: TuneParams = { 'fc.d_max_gain': 37, 'fc.d_max_advance': 20 };
const V45: TuneParams = { ...V2025, 'fc.iterm_windup': 85, 'fc.ff_averaging': 0, 'fc.ff_smooth_factor': 25 };
// No low throttle TPA, no feedforward and no earth reference in angle mode yet.
const V44: TuneParams = { ...V45, 'fc.tpa_low_rate': 0, 'fc.angle_limit': 55, 'fc.angle_ff': 0, 'fc.angle_earth_ref': 0 };
const V43: TuneParams = { ...V44, 'fc.dyn_notch_min': 150 };
const V42: TuneParams = {
  ...V43,
  'fc.p_roll': 42, 'fc.i_roll': 85, 'fc.d_roll': 23, 'fc.d_max_roll': 35, 'fc.f_roll': 90, 'fc.p_pitch': 46, 'fc.i_pitch': 90, 'fc.d_pitch': 25, 'fc.d_max_pitch': 38, 'fc.f_pitch': 95, 'fc.i_yaw': 90, 'fc.f_yaw': 90,
  'fc.iterm_windup': 100, 'fc.yaw_lowpass_hz': 0, 'fc.ff_averaging': 1, 'fc.ff_smooth_factor': 37, 'fc.ff_jitter_factor': 0, 'fc.ff_max_rate_limit': 100,
  'fc.gyro_lpf1_static_hz': 200, 'fc.gyro_lpf1_dyn_min': 200, 'fc.gyro_lpf2_hz': 250, 'fc.dterm_lpf1_static_hz': 150, 'fc.dterm_lpf1_dyn_min': 70, 'fc.dterm_lpf1_dyn_max': 170,
  'fc.dyn_notch_count': 2, 'fc.dyn_notch_q': 120, 'fc.rpm_fade_range': 0,
  'rates.type': 0, 'rates.rc_roll': 100, 'rates.rc_pitch': 100, 'rates.rc_yaw': 100, 'rates.super_roll': 70, 'rates.super_pitch': 70, 'rates.super_yaw': 70,
};
/** Defaults that differ from the ones of the simulator. */
export const DEFAULTS: Record<Firmware, TuneParams> = { '4.2': V42, '4.3': V43, '4.4': V44, '4.5': V45, '2025.12': V2025, now: {} };

/** The version from the line Betaflight prints first, or a guess from names that only some versions know. */
export function firmwareOf(text: string): { firmware: Firmware; /** As printed, "4.3.1" */ version?: string } {
  const m = /^#\s*Betaflight\s*\/.*?\s((\d{1,4})\.(\d{1,2})(?:\.\d+)?)/im.exec(text);
  if (m) {
    const major = +m[2], minor = +m[3], version = m[1];
    if (major > 2025) return { firmware: 'now', version };
    // 4.6 was the working title of 2025.12.
    if (major > 4 || (major === 4 && minor > 5)) return { firmware: '2025.12', version };
    return { firmware: major < 4 || minor <= 2 ? '4.2' : (`4.${minor}` as Firmware), version };
  }
  if (/^# AIRMODE tune for Betaflight 4\.5/m.test(text)) return { firmware: '4.5' };
  if (/^\s*(set\s+)?(dyn_lpf_|ff_(boost|smooth|interp|max|spike)|gyro_rpm_notch|gyro_lowpass|dterm_lowpass|dyn_notch_width|idle_min_rpm|d_min_boost|feed_forward)/im.test(text)) return { firmware: '4.2' };
  if (/^\s*(set\s+)?(level_limit|angle_level_strength|anti_gravity_mode|horizon_tilt)|anti_gravity_gain\s*=\s*\d{4}/im.test(text)) return { firmware: '4.3' };
  if (/^\s*(set\s+)?(d_min_(roll|pitch|yaw)|dshot_idle_value)\b/im.test(text)) return { firmware: '4.5' };
  return { firmware: 'now' };
}

/** Names that changed and still mean the same. */
export const RENAMED: Readonly<Record<string, string>> = {
  dyn_lpf_gyro_min_hz: 'gyro_lpf1_dyn_min_hz', dyn_lpf_gyro_max_hz: 'gyro_lpf1_dyn_max_hz', gyro_lowpass_hz: 'gyro_lpf1_static_hz', gyro_lowpass_type: 'gyro_lpf1_type', gyro_lowpass2_hz: 'gyro_lpf2_static_hz', gyro_lowpass2_type: 'gyro_lpf2_type',
  dyn_lpf_dterm_min_hz: 'dterm_lpf1_dyn_min_hz', dyn_lpf_dterm_max_hz: 'dterm_lpf1_dyn_max_hz', dterm_lowpass_hz: 'dterm_lpf1_static_hz', dterm_lowpass_type: 'dterm_lpf1_type', dterm_lowpass2_hz: 'dterm_lpf2_static_hz', dterm_lowpass2_type: 'dterm_lpf2_type', dyn_lpf_dterm_curve_expo: 'dterm_lpf1_dyn_expo',
  ff_boost: 'feedforward_boost', ff_smooth_factor: 'feedforward_smooth_factor', ff_max_rate_limit: 'feedforward_max_rate_limit', ff_interpolate_sp: 'feedforward_averaging', feed_forward_transition: 'feedforward_transition',
  dyn_idle_min_rpm_x100: 'dyn_idle_min_rpm', idle_min_rpm: 'dyn_idle_min_rpm', gyro_rpm_notch_harmonics: 'rpm_filter_harmonics', gyro_rpm_notch_q: 'rpm_filter_q', gyro_rpm_notch_min: 'rpm_filter_min_hz', rpm_notch_lpf: 'rpm_filter_lpf_hz', dshot_idle_value: 'motor_idle',
  level_limit: 'angle_limit', angle_level_strength: 'angle_p_gain', rc_smoothing_mode: 'rc_smoothing', thrust_linearization: 'thrust_linear', d_min_boost_gain: 'd_max_gain', d_min_gain: 'd_max_gain', d_min_advance: 'd_max_advance',
};
/** The D names of versions with d_min, in today's words. */
export const D_NAMES: Readonly<Record<string, string>> = { d_roll: 'd_max_roll', d_pitch: 'd_max_pitch', d_yaw: 'd_max_yaw', d_min_roll: 'd_roll', d_min_pitch: 'd_pitch', d_min_yaw: 'd_yaw' };

/** Up to 4.3 anti gravity ran from 1000 to 30000 with 3500 where 80 is today, in 4.2 it started at 1000 instead of 0. */
export const antiGravity = (v: number, f: Firmware): number => (v <= 250 ? v : f === '4.2' ? Math.max(0, v - 1000) * 0.032 : (v * 80) / 3500);
