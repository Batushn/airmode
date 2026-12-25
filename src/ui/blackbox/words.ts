// Numbers and names the way they are written on screen.
import type { Change } from '../../core/analysis/advice';
import { L, lang, t } from '../../core/i18n';
import type { L10n } from '../../core/types';
import type { ParamKey } from '../../sim/gen';
import { decimal } from '../kit/units';
import { number } from './plot';

/** 12 % in English, %12 in Turkish. */
export const percent = (v: number, digits = 0): string => (lang.value === 'tr' ? `%${number(v, digits)}` : `${number(v, digits)}%`);
export const DPS = L('deg/s', 'derece/sn');
/** Number with its unit behind it, percent where the language wants it. */
export const withUnit = (v: number | null | undefined, unit: string, digits: number): string => (v === null || v === undefined || !Number.isFinite(v) ? '–' : unit === '%' ? percent(v, digits) : `${number(v, digits)} ${unit === 'deg/s' ? t(DPS) : unit}`);

const NAMES: Partial<Record<ParamKey, L10n>> = {
  'fc.dterm_lpf1_dyn_min': L('D filter 1, low end', 'D filtresi 1, alt uç'), 'fc.dterm_lpf1_dyn_max': L('D filter 1, high end', 'D filtresi 1, üst uç'), 'fc.dterm_lpf2_hz': L('D filter 2', 'D filtresi 2'),
  'fc.gyro_lpf1_static_hz': L('Gyro filter 1', 'Gyro filtresi 1'), 'fc.gyro_lpf2_hz': L('Gyro filter 2', 'Gyro filtresi 2'),
  'fc.dyn_idle_min_rpm': L('Dynamic idle', 'Dinamik rölanti'), 'fc.rpm_harmonics': L('RPM filter harmonics', 'RPM filtre harmoniği'),
  'fc.dyn_notch_count': L('Dynamic notches', 'Dinamik notch sayısı'), 'fc.dyn_notch_min': L('Notch range, low end', 'Notch aralığı, alt uç'), 'fc.dyn_notch_max': L('Notch range, high end', 'Notch aralığı, üst uç'),
};
export function paramName(key: ParamKey): string {
  const own = NAMES[key];
  if (own) return t(own);
  const m = /^fc\.(p|i|d|d_max|f)_(roll|pitch|yaw)$/.exec(key);
  if (!m) return key;
  return `${m[2][0].toUpperCase()}${m[2].slice(1)} ${{ p: 'P', i: 'I', d: 'D', d_max: 'D max', f: 'FF' }[m[1] as 'p']}`;
}

/** Physical parameters in the units of a workbench instead of SI, the idle speed in rpm instead of hundreds of it. */
const UNITS: Partial<Record<ParamKey, [scale: number, unit: string, digits: number]>> = {
  'motor.kv': [1, 'KV', 0], 'motor.j': [1e7, 'g cm²', 1], 'prop.j': [1e7, 'g cm²', 1], 'veh.i_roll': [1e4, 'kg cm²', 1], 'veh.i_pitch': [1e4, 'kg cm²', 1], 'veh.i_yaw': [1e4, 'kg cm²', 1],
  'fc.dyn_idle_min_rpm': [100, 'rpm', 0], 'batt.r_cell': [1000, 'mΩ', 1], 'batt.cells': [1, 'S', 0], 'imu.noise_dps': [1, 'deg/s', 2], 'imu.frame_res_hz': [1, 'Hz', 0], 'prop.ct_scale': [1, '×', 2], 'imu.vibration': [1, '×', 2],
};
export function changeText(c: Change): { from: string; to: string } {
  const u = UNITS[c.key];
  if (u) return { from: number(c.from * u[0], u[2]), to: withUnit(c.to * u[0], u[1], u[2]) };
  const hz = /_hz$|_min$|_max$/.test(c.key) && !c.key.startsWith('fc.d_max') ? ' Hz' : '';
  return { from: decimal(String(c.from)), to: `${decimal(String(c.to))}${hz}` };
}
