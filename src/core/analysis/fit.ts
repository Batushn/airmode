// What a real log says about the quad behind it: Betaflight settings from the header, and physical parameters found by measuring
// the real log and a simulated log of the same flying with the same estimators. The bias of an estimator cancels in the ratio.
import { PARAM_DEFS, type ParamKey } from '../../sim/gen';
import type { L10n, TuneParams } from '../types';
import type { Change } from './advice';
import { AXES, flyingMask, type Channel, type FlightLog } from './log';
import { analysisMask, analyse, packResistance, type Report } from './report';
import { bandRms, coherence, crossSpectrum } from './spectrum';

/** Settings in the header of a blackbox log under the names of this simulator. */
export function tuneFromHeaders(h: Record<string, string>): TuneParams {
  const out: TuneParams = {};
  const DEF = new Map(PARAM_DEFS.map((d) => [d.key as string, d]));
  const put = (key: ParamKey, v: number | undefined): void => { const d = DEF.get(key); if (d && v !== undefined && Number.isFinite(v)) out[key] = Math.max(d.min, Math.min(d.max, v)); };
  const nums = (...names: string[]): number[] => { for (const n of names) if (h[n] !== undefined) return h[n].split(',').map(Number); return []; };
  const one = (key: ParamKey, ...names: string[]): void => put(key, nums(...names)[0]);
  AXES.forEach((a, i) => {
    const pid = nums(`${a}pid`);
    put(`fc.p_${a}`, pid[0]);
    put(`fc.i_${a}`, pid[1]);
    const dMax = nums('d_max')[i];
    const dMin = nums('d_min')[i];
    // Up to 4.5 the PID triple held the high value and d_min the base, later firmware turned that around.
    if (dMax !== undefined) { put(`fc.d_${a}`, pid[2]); put(`fc.d_max_${a}`, dMax || pid[2]); } else { put(`fc.d_${a}`, dMin || pid[2]); put(`fc.d_max_${a}`, pid[2]); }
    put(`fc.f_${a}`, nums('ff_weight', 'feedforward_weight')[i]);
    put(`rates.rc_${a}`, nums('rc_rates')[i]);
    put(`rates.super_${a}`, nums('rates')[i]);
    put(`rates.expo_${a}`, nums('rc_expo')[i]);
    put(`rates.limit_${a}`, nums('rate_limits')[i]);
  });
  one('rates.type', 'rates_type');
  one('rates.thr_mid', 'thr_mid', 'thrmid');
  one('rates.thr_expo', 'thr_expo', 'threxpo');
  one('fc.gyro_lpf1_static_hz', 'gyro_lpf1_static_hz', 'gyro_lowpass_hz');
  const g = nums('gyro_lpf1_dyn_hz', 'gyro_lowpass_dyn_hz');
  put('fc.gyro_lpf1_dyn_min', g[0]);
  put('fc.gyro_lpf1_dyn_max', g[1]);
  one('fc.gyro_lpf2_hz', 'gyro_lpf2_static_hz', 'gyro_lowpass2_hz');
  one('fc.dterm_lpf1_static_hz', 'dterm_lpf1_static_hz', 'dterm_lowpass_hz');
  const d = nums('dterm_lpf1_dyn_hz', 'dterm_lowpass_dyn_hz');
  put('fc.dterm_lpf1_dyn_min', d[0]);
  put('fc.dterm_lpf1_dyn_max', d[1]);
  one('fc.dterm_lpf2_hz', 'dterm_lpf2_static_hz', 'dterm_lowpass2_hz');
  one('fc.dyn_notch_count', 'dyn_notch_count');
  one('fc.dyn_notch_q', 'dyn_notch_q');
  one('fc.dyn_notch_min', 'dyn_notch_min_hz');
  one('fc.dyn_notch_max', 'dyn_notch_max_hz');
  one('fc.rpm_harmonics', 'rpm_filter_harmonics', 'gyro_rpm_notch_harmonics');
  one('fc.rpm_q', 'rpm_filter_q', 'gyro_rpm_notch_q');
  one('fc.rpm_min_hz', 'rpm_filter_min_hz', 'gyro_rpm_notch_min');
  one('fc.tpa_rate', 'tpa_rate');
  one('fc.tpa_breakpoint', 'tpa_breakpoint');
  one('fc.anti_gravity_gain', 'anti_gravity_gain');
  one('fc.iterm_relax', 'iterm_relax');
  one('fc.iterm_relax_type', 'iterm_relax_type');
  one('fc.iterm_relax_cutoff', 'iterm_relax_cutoff');
  one('fc.throttle_boost', 'throttle_boost');
  one('fc.thrust_linear', 'thrust_linear');
  one('fc.motor_output_limit', 'motor_output_limit');
  one('fc.ff_transition', 'ff_transition', 'feedforward_transition');
  one('fc.ff_averaging', 'ff_averaging', 'feedforward_averaging');
  one('fc.ff_smooth_factor', 'ff_smooth_factor', 'feedforward_smooth_factor');
  one('fc.ff_boost', 'ff_boost', 'feedforward_boost');
  one('fc.dyn_idle_min_rpm', 'dynamic_idle_min_rpm', 'dyn_idle_min_rpm');
  const idle = nums('motor_idle', 'digitalidleoffset', 'dshot_idle_value')[0];
  if (idle !== undefined) put('fc.motor_idle', idle / 100);
  return out;
}

/** Quantities that describe the craft and not the pilot. Everything is null when the log does not have the channels. */
export interface Fingerprint {
  report: Report;
  /** Rotational acceleration per unit of PID output, (deg/s^2) for a PID sum of 1000, per axis */
  authority: [number | null, number | null, number | null];
  /** rpm per volt at half motor output */
  rpmPerVolt: number | null;
  /** g along the props at half throttle */
  lift: number | null;
  packMohm: number | null;
  lagMs: number | null;
  noise: number;
  /** RMS of sensor noise away from motors and resonances */
  floor: number;
  resonanceHz: number | null;
  cells: number | null;
}

export function fingerprint(log: FlightLog, report: Report = analyse(log)): Fingerprint {
  const mask = analysisMask(log);
  const c = log.ch;
  const [f0, f1] = [4, 22];
  const lag = (report.motors?.lagMs ?? 25) / 1000;
  const authority = AXES.map((a) => {
    const gyro = c[`gyro_raw_${a}` as Channel] ?? c[`gyro_${a}` as Channel];
    const terms = (['p', 'i', 'd', 'f'] as const).map((t) => c[`${t}_${a}` as Channel]).filter((x): x is Float32Array => !!x);
    if (!gyro || terms.length < 3) return null;
    const u = new Float32Array(log.n);
    for (const t of terms) for (let k = 0; k < log.n; k++) u[k] += t[k];
    const x = crossSpectrum(u, gyro, log.hz, 1, mask);
    let num = 0;
    let den = 0;
    for (let k = Math.ceil(f0 / x.df); k * x.df <= f1; k++) {
      const w = 2 * Math.PI * k * x.df;
      const coh = coherence(x, k);
      const gain = (Math.hypot(x.re[k], x.im[k]) / (x.sxx[k] || 1)) * w * Math.hypot(1, w * lag);
      num += gain * coh * coh;
      den += coh * coh;
    }
    return den > 0.5 ? (num / den) * 1000 : null;
  }) as Fingerprint['authority'];

  let cells: number | null = null;
  if (c.vbat && report.battery) {
    const v = report.battery.start;
    // A pack leaves the charger between 4.0 and 4.35 V per cell
    cells = Math.max(1, Math.round(v / 4.12));
  }
  const order = report.axes[0].orders;
  const top = Math.min(600, log.hz / 2);
  return {
    report, authority,
    rpmPerVolt: rpmPerVolt(log), lift: lift(log),
    packMohm: c.vbat && c.ibat ? packResistance(c.vbat, c.ibat, log.hz) : null,
    lagMs: report.motors?.lagMs ?? null,
    noise: Math.hypot(...(order ? report.axes[0].orders!.harmonicRms : [0])),
    floor: order ? bandRms(order.residual, top * 0.55, top * 0.95) / Math.sqrt(0.4) : 0,
    resonanceHz: report.axes[0].resonances[0]?.hz ?? report.axes[1].resonances[0]?.hz ?? null,
    cells,
  };
}

/** Least squares of y = a m + b m^2 over the flight, evaluated at half output. */
function quadraticAtHalf(m: (i: number) => number, y: (i: number) => number, n: number, step: number, ok: (i: number) => boolean): number | null {
  let s2 = 0, s3 = 0, s4 = 0, y1 = 0, y2 = 0, cnt = 0, lo = 1, hi = 0;
  for (let i = 0; i < n; i += step) {
    if (!ok(i)) continue;
    const x = m(i);
    const v = y(i);
    s2 += x * x; s3 += x ** 3; s4 += x ** 4; y1 += x * v; y2 += x * x * v;
    cnt++;
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  const det = s2 * s4 - s3 * s3;
  if (cnt < 100 || hi - lo < 0.15 || hi < 0.4 || det <= 0) return null;
  const a = (y1 * s4 - y2 * s3) / det;
  const b = (s2 * y2 - s3 * y1) / det;
  return a * 0.5 + b * 0.25;
}

function rpmPerVolt(log: FlightLog): number | null {
  const { m0, rpm0, m1, rpm1, m2, rpm2, m3, rpm3, vbat } = log.ch;
  if (!m0 || !m1 || !m2 || !m3 || !rpm0 || !rpm1 || !rpm2 || !rpm3 || !vbat) return null;
  const mask = flyingMask(log);
  // Slow averages: the rotor lags behind the command by some 20 ms
  const k = Math.max(1, Math.round(log.hz * 0.05));
  const mean = (x: Float32Array[], i: number): number => { let s = 0; for (let j = i; j < i + k; j += 2) s += x[0][j] + x[1][j] + x[2][j] + x[3][j]; return s / (Math.ceil(k / 2) * 4); };
  const cmd = [m0, m1, m2, m3];
  const rpm = [rpm0, rpm1, rpm2, rpm3];
  const lag = Math.round(log.hz * 0.02);
  return quadraticAtHalf((i) => mean(cmd, i), (i) => mean(rpm, i + lag) / vbat[i + lag], log.n - k - lag, k, (i) => mask[i] === 1 && Math.abs(mean(cmd, i) - mean(cmd, Math.max(0, i - k))) < 0.08);
}

function lift(log: FlightLog): number | null {
  const { m0, m1, m2, m3, acc_y } = log.ch;
  if (!m0 || !m1 || !m2 || !m3 || !acc_y) return null;
  const mask = flyingMask(log);
  const k = Math.max(1, Math.round(log.hz * 0.1));
  const lag = Math.round(log.hz * 0.02);
  const cmd = (i: number): number => { let s = 0; for (let j = i; j < i + k; j += 2) s += m0[j] + m1[j] + m2[j] + m3[j]; return s / (Math.ceil(k / 2) * 4); };
  const acc = (i: number): number => { let s = 0; for (let j = i + lag; j < i + lag + k; j += 2) s += acc_y[j]; return s / Math.ceil(k / 2); };
  return quadraticAtHalf(cmd, acc, log.n - k - lag, k, (i) => mask[i] === 1);
}

export interface PhysicalSuggestion extends Change { label: L10n; reason: L10n; /** real / simulated */ ratio: number }

/**
 * Compares two fingerprints of the same flying. `value` reads the parameters the simulated log was flown with.
 * Differences below 5 % are within the scatter of the method and are left alone.
 */
export function suggestPhysics(real: Fingerprint, sim: Fingerprint, value: (k: ParamKey) => number): PhysicalSuggestion[] {
  const out: PhysicalSuggestion[] = [];
  const DEF = new Map(PARAM_DEFS.map((d) => [d.key as string, d]));
  const add = (key: ParamKey, factor: number, label: L10n, reason: (pct: string, more: boolean) => L10n, limit = 2.5): void => {
    if (!Number.isFinite(factor) || Math.abs(factor - 1) < 0.05) return;
    const d = DEF.get(key)!;
    const from = value(key);
    const f = Math.max(1 / limit, Math.min(limit, factor));
    const digits = Math.max(0, Math.ceil(-Math.log10(Math.max(Math.abs(from) * 0.01, 1e-12))));
    const to = Math.max(d.min, Math.min(d.max, Number((from * f).toFixed(digits))));
    if (to === from) return;
    out.push({ key, from, to, label, ratio: factor, reason: reason(String(Math.round(Math.abs(factor - 1) * 100)), factor > 1) });
  };
  const ratio = (a: number | null, b: number | null): number => (a && b && a > 0 && b > 0 ? a / b : NaN);

  if (real.cells && sim.cells && real.cells !== Math.round(value('batt.cells'))) {
    out.push({ key: 'batt.cells', from: value('batt.cells'), to: real.cells, ratio: real.cells / value('batt.cells'), label: { en: 'Battery cells', tr: 'Pil hücre sayısı' }, reason: { en: `The real pack starts at ${real.report.battery!.start.toFixed(1)} V.`, tr: `Gerçek pil ${real.report.battery!.start.toFixed(1).replace('.', ',')} V ile başlıyor.` } });
  }
  const rpm = ratio(real.rpmPerVolt, sim.rpmPerVolt);
  add('motor.kv', rpm, { en: 'Motor KV', tr: 'Motor KV' }, (p, more) => ({ en: `The real motors turn ${p} % ${more ? 'faster' : 'slower'} per volt at the same output.`, tr: `Aynı çıkışta gerçek motorlar volt başına %${p} daha ${more ? 'hızlı' : 'yavaş'} dönüyor.` }));
  const lifting = ratio(real.lift, sim.lift);
  // The new kv already changes thrust with the square of the speed.
  const left = lifting / (Number.isFinite(rpm) && Math.abs(rpm - 1) >= 0.05 ? rpm * rpm : 1);
  add('prop.ct_scale', left, { en: 'Prop thrust', tr: 'Pervane itkisi' }, (p, more) => ({ en: `At the same output the real quad pulls ${p} % ${more ? 'more' : 'less'} g. Correct the weight first if you know it.`, tr: `Aynı çıkışta gerçek drone %${p} daha ${more ? 'fazla' : 'az'} g çekiyor. Ağırlığı biliyorsan önce onu düzelt.` }));
  const lag = ratio(real.lagMs, sim.lagMs);
  const spin = { en: 'The real motors follow the command {p} % {m}.', tr: 'Gerçek motorlar komutu %{p} daha {m} takip ediyor.' };
  add('motor.j', lag, { en: 'Rotor inertia (motor)', tr: 'Rotor ataleti (motor)' }, (p, more) => ({ en: spin.en.replace('{p}', p).replace('{m}', more ? 'later' : 'sooner'), tr: spin.tr.replace('{p}', p).replace('{m}', more ? 'geç' : 'erken') }));
  add('prop.j', lag, { en: 'Rotor inertia (prop)', tr: 'Rotor ataleti (pervane)' }, () => ({ en: 'Goes together with the inertia of the motor.', tr: 'Motorun ataletiyle birlikte değişir.' }));
  const thrust = Number.isFinite(lifting) ? lifting : 1;
  ([['veh.i_roll', 0, 'roll', 'Roll'], ['veh.i_pitch', 1, 'pitch', 'Pitch'], ['veh.i_yaw', 2, 'yaw', 'Yaw']] as const).forEach(([key, a, en, tr]) => {
    const auth = ratio(real.authority[a], sim.authority[a]);
    add(key, (a === 2 ? 1 : thrust) / auth, { en: `Inertia about ${en}`, tr: `${tr} ataleti` }, () => {
      const p = Math.round(Math.abs(auth - 1) * 100);
      return { en: `The real quad turns ${p} % ${auth > 1 ? 'harder' : 'softer'} about ${en} for the same PID output.`, tr: `Aynı PID çıkışında gerçek drone ${tr} ekseninde %${p} daha ${auth > 1 ? 'sert' : 'yumuşak'} dönüyor.` };
    });
  });
  const cells = Math.max(1, value('batt.cells'));
  if (real.packMohm && sim.packMohm) {
    const extra = (real.packMohm - sim.packMohm) / 1000 / (real.cells ?? cells);
    const from = value('batt.r_cell');
    add('batt.r_cell', (from + extra) / from, { en: 'Cell resistance', tr: 'Hücre iç direnci' }, () => ({ en: `The real pack sags like ${real.packMohm!.toFixed(0)} mΩ, the simulated one like ${sim.packMohm!.toFixed(0)} mΩ.`, tr: `Gerçek pil ${real.packMohm!.toFixed(0)} mΩ gibi çöküyor, simülasyondaki ${sim.packMohm!.toFixed(0)} mΩ gibi.` }), 4);
  }
  if (real.floor > 0 && sim.floor > 0) add('imu.noise_dps', real.floor / sim.floor, { en: 'Gyro noise', tr: 'Gyro gürültüsü' }, (p, more) => ({ en: `The noise floor of the real gyro is ${p} % ${more ? 'higher' : 'lower'}.`, tr: `Gerçek gyronun gürültü tabanı %${p} daha ${more ? 'yüksek' : 'düşük'}.` }), 5);
  if (real.noise > 0 && sim.noise > 0) add('imu.vibration', real.noise / sim.noise, { en: 'Vibration', tr: 'Titreşim' }, (p, more) => ({ en: `Motor noise on the raw gyro is ${p} % ${more ? 'stronger' : 'weaker'}.`, tr: `Ham gyrodaki motor gürültüsü %${p} daha ${more ? 'güçlü' : 'zayıf'}.` }), 5);
  if (real.resonanceHz && sim.resonanceHz) add('imu.frame_res_hz', real.resonanceHz / value('imu.frame_res_hz'), { en: 'Frame resonance', tr: 'Gövde rezonansı' }, () => ({ en: `The strongest fixed peak of the real frame is at ${real.resonanceHz!.toFixed(0)} Hz.`, tr: `Gerçek gövdenin en güçlü sabit tepesi ${real.resonanceHz!.toFixed(0)} Hz’de.` }));
  return out;
}
