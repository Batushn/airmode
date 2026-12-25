// What a real log says about the quad behind it: Betaflight settings from the header, and physical parameters found by measuring
// the real log and a simulated log of the same flying with the same estimators. The bias of an estimator cancels in the ratio.
import { P, PARAM_DEFS, type ParamKey } from '../../sim/gen';
import type { L10n, TuneParams } from '../types';
import type { Change } from './advice';
import { AXES, flyingMask, type Channel, type FlightLog } from './log';
import { analysisMask, analyse, packResistance, type Report } from './report';
import { coherence, crossSpectrum } from './spectrum';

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
  // Up to 4.3 the scale went to 30000, with 3500 where newer firmware says 80.
  const boost = nums('anti_gravity_gain')[0];
  put('fc.anti_gravity_gain', boost > 250 ? Math.round((boost * 80) / 3500) : boost);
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
  /** RMS of the white noise of the sensor up to half the log rate */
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
  const top = log.hz / 2;
  return {
    report, authority,
    rpmPerVolt: rpmPerVolt(log), lift: lift(log),
    packMohm: c.vbat && c.ibat ? packResistance(c.vbat, c.ibat, log.hz) : null,
    lagMs: report.motors?.lagMs ?? null,
    noise: Math.hypot(...(order ? report.axes[0].orders!.harmonicRms : [0])),
    floor: order ? Math.sqrt(order.floor * top) : 0,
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

/** One thing that can be measured, the parameters that set it, and the place it has in a fingerprint. */
interface Knob { keys: ParamKey[]; of: (f: Fingerprint) => number | null }
const KNOBS: Knob[] = [
  { keys: ['motor.kv'], of: (f) => f.rpmPerVolt }, { keys: ['prop.ct_scale'], of: (f) => f.lift }, { keys: ['motor.j', 'prop.j'], of: (f) => f.lagMs },
  { keys: ['veh.i_roll'], of: (f) => f.authority[0] }, { keys: ['veh.i_pitch'], of: (f) => f.authority[1] }, { keys: ['veh.i_yaw'], of: (f) => f.authority[2] },
  { keys: ['batt.r_cell'], of: (f) => f.packMohm }, { keys: ['imu.noise_dps'], of: (f) => f.floor || null }, { keys: ['imu.vibration'], of: (f) => f.noise || null },
  { keys: ['imu.frame_res_hz'], of: (f) => f.resonanceHz },
];
/** How the logarithm of every measurement (row) follows the logarithm of every knob (column), measured on a 5 inch quad in the simulator. */
const SLOPES = [
  [0.53, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0.66, 0.85, 0, 0, 0, 0, -0.07, 0, 0, 0],
  [1.2, 0, 0.97, 0, 0, 0, 0, 0, 0, 0],
  [0.47, 0.25, 0.19, -0.65, 0, 0, 0, 0, 0, 0],
  [0.5, 0.55, 0.19, 0, -0.65, 0, 0, 0, 0, 0],
  [0.1, 0.05, 0.95, 0, 0, -0.85, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0.96, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 1, 0, 0],
  [0.6, 0.3, 0, 0, 0, 0, 0, 0, 1, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
];

export interface PhysicalFit { list: PhysicalSuggestion[]; /** mean difference of the measurements before and after, in percent */ before: number; after: number; /** how many physical numbers this log could tell */ measured: number; sim: Fingerprint }
/**
 * Finds the physical parameters that make the simulated quad behave like the real one. `fly` flies the sticks of the real log with a
 * parameter block. All measurements depend on several parameters, so the fit flies, measures, corrects and flies again; what the
 * simulator answers also corrects the table of slopes on the way (Broyden).
 */
export function fitPhysics(real: Fingerprint, fly: (params: Float32Array, round: number) => Fingerprint, start: Float32Array, rounds = 3): PhysicalFit {
  const DEF = new Map(PARAM_DEFS.map((d) => [d.key as string, d]));
  const first = fly(start, 0);
  const base = start.slice();
  // The number of cells is read directly and not fitted.
  if (real.cells) base[P['batt.cells']] = real.cells;
  const cellsDiffer = base[P['batt.cells']] !== start[P['batt.cells']];
  const flown0 = cellsDiffer ? fly(base, 0) : first;
  const use = KNOBS.map((k, i) => i).filter((i) => KNOBS[i].of(real) && KNOBS[i].of(flown0) && KNOBS[i].keys.every((k) => base[P[k]] > 0));
  const n = use.length;
  const J = use.map((r) => use.map((c) => SLOPES[r][c]));
  const error = (f: Fingerprint): number[] => use.map((i) => { const v = KNOBS[i].of(f); return v && v > 0 ? Math.log(v / KNOBS[i].of(real)!) : 0; });
  // A noise floor that is off by half matters less than thrust that is off by half.
  const size = (y: number[]): number => Math.sqrt(y.reduce((s, v, i) => s + (v * (use[i] >= 7 ? 0.3 : 1)) ** 2, 0) / Math.max(1, n));
  let x = new Array<number>(n).fill(0);
  let y = error(flown0);
  let best = { x, y, f: flown0 };
  const block = (v: number[]): Float32Array => {
    const p = base.slice();
    use.forEach((i, q) => { for (const k of KNOBS[i].keys) { const d = DEF.get(k)!; p[P[k]] = Math.max(d.min, Math.min(d.max, base[P[k]] * Math.exp(v[q]))); } });
    return p;
  };
  for (let round = 1; round <= rounds && size(y) > 0.01; round++) {
    const dx = linear(J.map((r) => r.slice()), y.map((v) => -v)).map((v) => Math.max(-0.7, Math.min(0.7, v)));
    const nx = x.map((v, i) => Math.max(-1.6, Math.min(1.6, v + dx[i])));
    const f = fly(block(nx), round);
    const ny = error(f);
    const step = nx.map((v, i) => v - x[i]);
    const len = step.reduce((s, v) => s + v * v, 0);
    if (len > 1e-6) for (let r = 0; r < n; r++) { const miss = ny[r] - y[r] - J[r].reduce((s, v, c) => s + v * step[c], 0); for (let c = 0; c < n; c++) J[r][c] += (miss * step[c]) / len; }
    x = nx;
    y = ny;
    if (size(y) < size(best.y)) best = { x, y, f };
  }
  const factors: Partial<Record<ParamKey, number>> = {};
  // Noise that does not follow its knob comes from somewhere else, so turning the knob would be a guess.
  use.forEach((i, q) => { if (i < 7 || Math.abs(best.y[q]) < 0.12) for (const k of KNOBS[i].keys) factors[k] = Math.exp(best.x[q]); });
  return { list: suggestPhysics(real, first, (k) => start[P[k]], factors), before: 100 * Math.expm1(size(error(flown0))), after: 100 * Math.expm1(size(best.y)), measured: n, sim: best.f };
}
/** Gauss elimination with pivoting. */
function linear(A: number[][], b: number[]): number[] {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    [b[c], b[p]] = [b[p], b[c]];
    const d = Math.abs(A[c][c]) > 0.05 ? A[c][c] : 0.05 * (Math.sign(A[c][c]) || 1);
    for (let r = c + 1; r < n; r++) { const f = A[r][c] / d; if (f) { for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; } }
    A[c][c] = d;
  }
  for (let r = n - 1; r >= 0; r--) { for (let k = r + 1; k < n; k++) b[r] -= A[r][k] * b[k]; b[r] /= A[r][r]; }
  return b;
}

/**
 * Compares two fingerprints of the same flying. `value` reads the parameters the simulated log was flown with, `fitted` holds the
 * corrections of fitPhysics; without them every parameter is scaled by the one measurement it dominates.
 * Differences below 5 % are within the scatter of the method and are left alone.
 */
export function suggestPhysics(real: Fingerprint, sim: Fingerprint, value: (k: ParamKey) => number, fitted?: Partial<Record<ParamKey, number>>): PhysicalSuggestion[] {
  const out: PhysicalSuggestion[] = [];
  const DEF = new Map(PARAM_DEFS.map((d) => [d.key as string, d]));
  const add = (key: ParamKey, simple: number, label: L10n, reason: (pct: string, more: boolean) => L10n, limit = 2.5): void => {
    const factor = fitted ? fitted[key] ?? NaN : simple;
    if (!Number.isFinite(factor) || Math.abs(factor - 1) < 0.05) return;
    const d = DEF.get(key)!;
    const from = value(key);
    const f = Math.max(1 / limit, Math.min(limit, factor));
    const digits = Math.max(0, Math.ceil(-Math.log10(Math.max(Math.abs(from) * 0.01, 1e-12))));
    const to = Math.max(d.min, Math.min(d.max, Number((from * f).toFixed(digits))));
    if (to === from) return;
    const measured = Number.isFinite(simple) ? simple : factor;
    // The other corrections can pull a measurement past its target, then this parameter brings it back.
    const back = measured > 1 !== factor > 1 || Math.abs(measured - 1) < 0.03;
    out.push({ key, from, to, label, ratio: factor, reason: back ? { en: 'Brings the measurement back in line after the other changes.', tr: 'Diğer değişikliklerden sonra ölçümü yerine oturtur.' } : reason(String(Math.round(Math.abs(measured - 1) * 100)), measured > 1) });
  };
  const ratio = (a: number | null, b: number | null): number => (a && b && a > 0 && b > 0 ? a / b : NaN);

  if (real.cells && sim.cells && real.cells !== Math.round(value('batt.cells'))) {
    out.push({ key: 'batt.cells', from: value('batt.cells'), to: real.cells, ratio: real.cells / value('batt.cells'), label: { en: 'Battery cells', tr: 'Batarya hücre sayısı' }, reason: { en: `The real pack starts at ${real.report.battery!.start.toFixed(1)} V.`, tr: `Gerçek batarya ${real.report.battery!.start.toFixed(1).replace('.', ',')} V ile başlıyor.` } });
  }
  const rpm = ratio(real.rpmPerVolt, sim.rpmPerVolt);
  add('motor.kv', rpm, { en: 'Motor KV', tr: 'Motor KV' }, (p, more) => ({ en: `The real motors turn ${p}% ${more ? 'faster' : 'slower'} per volt at the same output.`, tr: `Aynı çıkışta gerçek motorlar volt başına %${p} daha ${more ? 'hızlı' : 'yavaş'} dönüyor.` }));
  const lifting = ratio(real.lift, sim.lift);
  // The new kv already changes thrust with the square of the speed.
  const left = lifting / (Number.isFinite(rpm) && Math.abs(rpm - 1) >= 0.05 ? rpm * rpm : 1);
  add('prop.ct_scale', left, { en: 'Prop thrust', tr: 'Pervane itkisi' }, (p, more) => ({ en: `At the same output the real quad pulls ${p}% ${more ? 'more' : 'less'} g. Correct the weight first if you know it.`, tr: `Aynı çıkışta gerçek drone %${p} daha ${more ? 'fazla' : 'az'} g çekiyor. Ağırlığı biliyorsan önce onu düzelt.` }));
  const lag = ratio(real.lagMs, sim.lagMs);
  const spin = { en: 'The real motors follow the command {p}% {m}.', tr: 'Gerçek motorlar komutu %{p} daha {m} takip ediyor.' };
  add('motor.j', lag, { en: 'Rotor inertia (motor)', tr: 'Rotor ataleti (motor)' }, (p, more) => ({ en: spin.en.replace('{p}', p).replace('{m}', more ? 'later' : 'sooner'), tr: spin.tr.replace('{p}', p).replace('{m}', more ? 'geç' : 'erken') }));
  add('prop.j', lag, { en: 'Rotor inertia (prop)', tr: 'Rotor ataleti (pervane)' }, () => ({ en: 'Goes together with the inertia of the motor.', tr: 'Motorun ataletiyle birlikte değişir.' }));
  const thrust = Number.isFinite(lifting) ? lifting : 1;
  ([['veh.i_roll', 0, 'roll', 'Roll'], ['veh.i_pitch', 1, 'pitch', 'Pitch'], ['veh.i_yaw', 2, 'yaw', 'Yaw']] as const).forEach(([key, a, en, tr]) => {
    const auth = ratio(real.authority[a], sim.authority[a]);
    add(key, (a === 2 || fitted ? 1 : thrust) / auth, { en: `Inertia about ${en}`, tr: `${tr} ataleti` }, () => {
      const p = Math.round(Math.abs(auth - 1) * 100);
      return { en: `The real quad turns ${p}% ${auth > 1 ? 'harder' : 'softer'} about ${en} for the same PID output.`, tr: `Aynı PID çıkışında gerçek drone ${tr} ekseninde %${p} daha ${auth > 1 ? 'sert' : 'yumuşak'} dönüyor.` };
    });
  });
  const cells = Math.max(1, value('batt.cells'));
  if (real.packMohm && sim.packMohm) {
    const extra = (real.packMohm - sim.packMohm) / 1000 / (real.cells ?? cells);
    const from = value('batt.r_cell');
    add('batt.r_cell', (from + extra) / from, { en: 'Cell resistance', tr: 'Hücre iç direnci' }, () => ({ en: `The real pack sags like ${real.packMohm!.toFixed(0)} mΩ, the simulated one like ${sim.packMohm!.toFixed(0)} mΩ.`, tr: `Gerçek batarya ${real.packMohm!.toFixed(0)} mΩ gibi çöküyor, simülasyondaki ${sim.packMohm!.toFixed(0)} mΩ gibi.` }), 4);
  }
  if (real.floor > 0 && sim.floor > 0) add('imu.noise_dps', real.floor / sim.floor, { en: 'Gyro noise', tr: 'Gyro gürültüsü' }, (p, more) => ({ en: `The noise floor of the real gyro is ${p}% ${more ? 'higher' : 'lower'}.`, tr: `Gerçek gyronun gürültü tabanı %${p} daha ${more ? 'yüksek' : 'düşük'}.` }), 5);
  if (real.noise > 0 && sim.noise > 0) add('imu.vibration', real.noise / sim.noise, { en: 'Vibration', tr: 'Titreşim' }, (p, more) => ({ en: `Motor noise on the raw gyro is ${p}% ${more ? 'stronger' : 'weaker'}.`, tr: `Ham gyrodaki motor gürültüsü %${p} daha ${more ? 'güçlü' : 'zayıf'}.` }), 5);
  if (real.resonanceHz && sim.resonanceHz) add('imu.frame_res_hz', real.resonanceHz / sim.resonanceHz, { en: 'Frame resonance', tr: 'Gövde rezonansı' }, () => ({ en: `The strongest fixed peak of the real frame is at ${real.resonanceHz!.toFixed(0)} Hz.`, tr: `Gerçek gövdenin en güçlü sabit tepesi ${real.resonanceHz!.toFixed(0)} Hz’de.` }));
  return out;
}
