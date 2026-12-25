// Betaflight CLI text in and out: `set p_roll = 45`, as in a dump, a diff or a snippet from a forum.
import type { TuneParams, TuneSliders } from '../../../core/types';
import { PARAM_DEFS, P, type ParamKey } from '../../../sim/gen';
import { antiGravity, D_NAMES, DEFAULTS, firmwareOf, hasDMin, RENAMED, type Firmware } from './firmware';
import { applySliders, handOf, PID_SLIDERS, slidersFor } from './sliders';

interface Entry { key: ParamKey; name: string; /** CLI value = value * scale */ scale?: number; words?: string[]; section?: 'profile' | 'rateprofile' }
const FILTER = ['PT1', 'BIQUAD', 'PT2', 'PT3'], ONOFF = ['OFF', 'ON'];
const AXES = ['roll', 'pitch', 'yaw'] as const;
const pid = (key: ParamKey, name: string, x: Partial<Entry> = {}): Entry => ({ key, name, section: 'profile', ...x });
const rate = (key: ParamKey, name: string, x: Partial<Entry> = {}): Entry => ({ key, name, section: 'rateprofile', ...x });
const TABLE: Entry[] = [
  { key: 'fc.gyro_lpf1_type', name: 'gyro_lpf1_type', words: FILTER }, { key: 'fc.gyro_lpf1_static_hz', name: 'gyro_lpf1_static_hz' },
  { key: 'fc.gyro_lpf2_type', name: 'gyro_lpf2_type', words: FILTER }, { key: 'fc.gyro_lpf2_hz', name: 'gyro_lpf2_static_hz' },
  { key: 'fc.gyro_notch1_hz', name: 'gyro_notch1_hz' }, { key: 'fc.gyro_notch1_cutoff', name: 'gyro_notch1_cutoff' }, { key: 'fc.gyro_notch2_hz', name: 'gyro_notch2_hz' }, { key: 'fc.gyro_notch2_cutoff', name: 'gyro_notch2_cutoff' },
  { key: 'fc.gyro_lpf1_dyn_min', name: 'gyro_lpf1_dyn_min_hz' }, { key: 'fc.gyro_lpf1_dyn_max', name: 'gyro_lpf1_dyn_max_hz' },
  { key: 'fc.dyn_notch_count', name: 'dyn_notch_count' }, { key: 'fc.dyn_notch_q', name: 'dyn_notch_q' }, { key: 'fc.dyn_notch_min', name: 'dyn_notch_min_hz' }, { key: 'fc.dyn_notch_max', name: 'dyn_notch_max_hz' },
  { key: 'fc.rpm_harmonics', name: 'rpm_filter_harmonics' }, { key: 'fc.rpm_q', name: 'rpm_filter_q' }, { key: 'fc.rpm_min_hz', name: 'rpm_filter_min_hz' }, { key: 'fc.rpm_fade_range', name: 'rpm_filter_fade_range_hz' }, { key: 'fc.rpm_lpf_hz', name: 'rpm_filter_lpf_hz' },
  { key: 'fc.motor_idle', name: 'motor_idle', scale: 100 }, { key: 'fc.pid_denom', name: 'pid_process_denom' },
  { key: 'rx.smoothing', name: 'rc_smoothing', words: ONOFF }, { key: 'rx.smoothing_auto', name: 'rc_smoothing_auto_factor' }, { key: 'rx.smoothing_cutoff', name: 'rc_smoothing_setpoint_cutoff' }, { key: 'rx.deadband', name: 'deadband' }, { key: 'rx.yaw_deadband', name: 'yaw_deadband' },
  ...AXES.flatMap((a) => [pid(`fc.p_${a}`, `p_${a}`), pid(`fc.i_${a}`, `i_${a}`), pid(`fc.d_${a}`, `d_${a}`), pid(`fc.f_${a}`, `f_${a}`), pid(`fc.d_max_${a}`, `d_max_${a}`)]),
  pid('fc.d_max_gain', 'd_max_gain'), pid('fc.d_max_advance', 'd_max_advance'), pid('fc.pidsum_limit', 'pidsum_limit'), pid('fc.pidsum_limit_yaw', 'pidsum_limit_yaw'),
  pid('fc.iterm_windup', 'iterm_windup'), pid('fc.iterm_limit', 'iterm_limit'), pid('fc.iterm_relax', 'iterm_relax', { words: ['OFF', 'RP', 'RPY', 'RP_INC', 'RPY_INC'] }), pid('fc.iterm_relax_type', 'iterm_relax_type', { words: ['GYRO', 'SETPOINT'] }), pid('fc.iterm_relax_cutoff', 'iterm_relax_cutoff'), pid('fc.iterm_rotation', 'iterm_rotation', { words: ONOFF }),
  pid('fc.anti_gravity_gain', 'anti_gravity_gain'), pid('fc.anti_gravity_p_gain', 'anti_gravity_p_gain'), pid('fc.anti_gravity_cutoff', 'anti_gravity_cutoff_hz'),
  pid('fc.tpa_mode', 'tpa_mode', { words: ['PD', 'D'] }), pid('fc.tpa_rate', 'tpa_rate'), pid('fc.tpa_breakpoint', 'tpa_breakpoint'), pid('fc.tpa_low_rate', 'tpa_low_rate'), pid('fc.tpa_low_breakpoint', 'tpa_low_breakpoint'), pid('fc.tpa_low_always', 'tpa_low_always', { words: ONOFF }),
  pid('fc.ff_transition', 'feedforward_transition'), pid('fc.ff_averaging', 'feedforward_averaging', { words: ['OFF', '2_POINT', '3_POINT', '4_POINT'] }), pid('fc.ff_smooth_factor', 'feedforward_smooth_factor'), pid('fc.ff_jitter_factor', 'feedforward_jitter_factor'), pid('fc.ff_boost', 'feedforward_boost'), pid('fc.ff_max_rate_limit', 'feedforward_max_rate_limit'),
  pid('fc.throttle_boost', 'throttle_boost'), pid('fc.throttle_boost_cutoff', 'throttle_boost_cutoff'), pid('fc.thrust_linear', 'thrust_linear'), pid('fc.motor_output_limit', 'motor_output_limit'), pid('fc.vbat_sag_comp', 'vbat_sag_compensation'),
  pid('fc.dyn_idle_min_rpm', 'dyn_idle_min_rpm'), pid('fc.dyn_idle_p', 'dyn_idle_p_gain'), pid('fc.dyn_idle_i', 'dyn_idle_i_gain'), pid('fc.dyn_idle_d', 'dyn_idle_d_gain'), pid('fc.dyn_idle_max_increase', 'dyn_idle_max_increase'),
  pid('fc.mixer_type', 'mixer_type', { words: ['LEGACY', 'LINEAR', 'DYNAMIC'] }), pid('fc.yaw_lowpass_hz', 'yaw_lowpass_hz'),
  pid('fc.dterm_lpf1_type', 'dterm_lpf1_type', { words: FILTER }), pid('fc.dterm_lpf1_static_hz', 'dterm_lpf1_static_hz'), pid('fc.dterm_lpf1_dyn_min', 'dterm_lpf1_dyn_min_hz'), pid('fc.dterm_lpf1_dyn_max', 'dterm_lpf1_dyn_max_hz'), pid('fc.dterm_lpf1_dyn_expo', 'dterm_lpf1_dyn_expo'),
  pid('fc.dterm_lpf2_type', 'dterm_lpf2_type', { words: FILTER }), pid('fc.dterm_lpf2_hz', 'dterm_lpf2_static_hz'), pid('fc.dterm_notch_hz', 'dterm_notch_hz'), pid('fc.dterm_notch_cutoff', 'dterm_notch_cutoff'),
  pid('fc.angle_p', 'angle_p_gain'), pid('fc.angle_ff', 'angle_feedforward'), pid('fc.angle_ff_smoothing', 'angle_feedforward_smoothing_ms'), pid('fc.angle_limit', 'angle_limit'), pid('fc.angle_earth_ref', 'angle_earth_ref'),
  pid('fc.horizon_strength', 'horizon_level_strength'), pid('fc.horizon_limit_sticks', 'horizon_limit_sticks'), pid('fc.horizon_limit_degrees', 'horizon_limit_degrees'), pid('fc.horizon_delay_ms', 'horizon_delay_ms'),
  pid('fc.acro_trainer_limit', 'acro_trainer_angle_limit'), pid('fc.acro_trainer_gain', 'acro_trainer_gain'), pid('fc.acro_trainer_lookahead', 'acro_trainer_lookahead_ms'),
  pid('fc.launch_throttle', 'launch_trigger_throttle_percent'), pid('fc.launch_gain', 'launch_control_gain'), pid('fc.launch_angle_limit', 'launch_angle_limit'),
  rate('rates.type', 'rates_type', { words: ['BETAFLIGHT', 'RACEFLIGHT', 'KISS', 'ACTUAL', 'QUICK'] }),
  ...AXES.flatMap((a) => [rate(`rates.rc_${a}`, `${a}_rc_rate`), rate(`rates.super_${a}`, `${a}_srate`), rate(`rates.expo_${a}`, `${a}_expo`), rate(`rates.limit_${a}`, `${a}_rate_limit`)]),
  rate('rates.thr_mid', 'thr_mid'), rate('rates.thr_expo', 'thr_expo'), rate('rates.thr_hover', 'thr_hover'), rate('rates.thr_limit_type', 'throttle_limit_type', { words: ['OFF', 'SCALE', 'CLIP'] }), rate('rates.thr_limit_pct', 'throttle_limit_percent'),
];
export const CLI_NAME: ReadonlyMap<ParamKey, string> = new Map<ParamKey, string>([...TABLE.map((e) => [e.key, e.name] as const), ['fc.rpm_weight1', 'rpm_filter_weights'], ['fc.rpm_weight2', 'rpm_filter_weights'], ['fc.rpm_weight3', 'rpm_filter_weights'], ['fc.airmode', 'feature AIRMODE']]);
export const CLI_TABLE: readonly Readonly<Entry>[] = TABLE;

const WEIGHTS = ['fc.rpm_weight1', 'fc.rpm_weight2', 'fc.rpm_weight3'] as const;
const SLIDER: Record<string, keyof TuneSliders> = {
  simplified_master_multiplier: 'master', simplified_pi_gain: 'pi', simplified_i_gain: 'i', simplified_d_gain: 'd', simplified_d_max_gain: 'd_max', simplified_dmax_gain: 'd_max', simplified_feedforward_gain: 'ff',
  simplified_pitch_pi_gain: 'pitch_pi', simplified_pitch_d_gain: 'pitch_d', simplified_dterm_filter_multiplier: 'dterm_filter', simplified_gyro_filter_multiplier: 'gyro_filter',
};
const AXIS_D = AXES.map((a) => [`fc.d_${a}`, `fc.d_max_${a}`] as const);

export interface CliResult {
  tune: TuneParams;
  /** Slider lines, only the ones in the text. */
  sliders: Partial<TuneSliders>;
  /** Settings that were understood and count, of several profiles only those of the active one */
  used: number;
  /** Lines with a setting the simulator has no use for, or that made no sense. */
  ignored: string[];
  /** Values outside the allowed range, moved to the nearest one: "tpa_rate 130 -> 100" */
  clamped: string[];
  /** The text is a whole dump or diff: what it does not mention is at the default of its firmware. */
  complete: boolean;
  firmware: Firmware; version?: string;
  /** 1-based number of the profile and rate profile that was read, when the text holds several. */
  profile?: number; rateprofile?: number;
  craft?: string;
  /** Bidirectional DShot is switched off, so the RPM filter and dynamic idle of this drone do not run. */
  noRpm: boolean;
}

const OURS = '# AIRMODE tune';
/** Reads any mix of CLI lines. A dump with several profiles ends with the active one, that is the one used. */
export function parseCli(text: string): CliResult {
  const by = new Map(TABLE.map((e) => [e.name, e])), { firmware, version } = firmwareOf(text), dMin = hasDMin(firmware);
  interface Bag { tune: TuneParams; sliders: Partial<TuneSliders>; clamped: string[] }
  const bag = (): Bag => ({ tune: {}, sliders: {}, clamped: [] }), main = bag(), profiles = new Map<number, Bag>(), rateprofiles = new Map<number, Bag>();
  let section: 'main' | 'profile' | 'rateprofile' = 'main', prof = -1, rprof = -1, craft: string | undefined, complete = false, noRpm = false, noNotch = false, noAg = false;
  const ignored: string[] = [], pick = (m: Map<number, Bag>, i: number) => { let b = m.get(i); if (!b) m.set(i, (b = bag())); return b; };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#')) {
      if (/^#\s*(diff|dump)\b/i.test(line) || /^#\s*Betaflight\s*\//i.test(line) || line.startsWith(OURS)) complete = true;
      craft ??= /^#\s*name:\s*(\S.*)$/i.exec(line)?.[1];
      continue;
    }
    let m = /^(profile|rateprofile)\s+(\d+)$/i.exec(line);
    if (m) { section = m[1].toLowerCase() as 'profile' | 'rateprofile'; if (section === 'profile') prof = +m[2]; else rprof = +m[2]; continue; }
    if (/^(batch\s|defaults\b|save\b|exit\b|diff\b|dump\b|board_name|manufacturer_id|mcu_id|signature|profile_|get\s)/i.test(line)) { if (/^defaults\b/i.test(line)) complete = true; continue; }
    // A dump lists every feature with a minus first and then the ones in use, so the last line counts.
    m = /^feature\s+(-?)(AIRMODE|DYNAMIC_FILTER|ANTI_GRAVITY)$/i.exec(line);
    if (m) {
      const f = m[2].toUpperCase();
      if (f === 'AIRMODE') main.tune['fc.airmode'] = m[1] ? 0 : 1; else if (f === 'DYNAMIC_FILTER') noNotch = !!m[1]; else noAg = !!m[1];
      continue;
    }
    m = /^set\s+([a-z0-9_]+)\s*=\s*(.*)$/i.exec(line) ?? /^([a-z0-9_]+)\s*=\s*(.+)$/i.exec(line);
    if (!m) { ignored.push(line); continue; }
    const said = m[1].toLowerCase(), name = RENAMED[said] ?? (dMin ? D_NAMES[said] : undefined) ?? said, value = m[2].trim();
    if (name === 'craft_name' || name === 'name') { if (value && value !== '-') craft = value; continue; }
    if (name === 'profile_name' || name === 'rateprofile_name') continue;
    if (name === 'dshot_bidir') { noRpm = /^(OFF|0)$/i.test(value); continue; }
    if (name === 'dyn_notch_width_percent') { main.tune['fc.dyn_notch_count'] = parseInt(value, 10) > 0 ? 2 : 1; continue; }
    const slider = SLIDER[name], e = by.get(name);
    // Up to 4.3 the TPA lived in the rate profile.
    const home = slider ? (name.includes('gyro') ? undefined : 'profile') : section === 'rateprofile' && /^tpa_(rate|breakpoint|mode)$/.test(name) ? 'rateprofile' : e?.section;
    const target = home === 'profile' && prof >= 0 ? pick(profiles, prof) : home === 'rateprofile' && rprof >= 0 ? pick(rateprofiles, rprof) : main;
    if (slider) { const v = parseInt(value, 10); if (Number.isFinite(v)) target.sliders[slider] = Math.min(200, Math.max(0, v)); else ignored.push(line); continue; }
    if (name === 'rpm_filter_weights') { const w = value.split(',').map((x) => parseInt(x, 10)); if (w.length && w.every((x) => x >= 0 && x <= 100)) WEIGHTS.forEach((k, i) => { if (w[i] !== undefined) main.tune[k] = w[i]; }); else ignored.push(line); continue; }
    if (!e) { ignored.push(line); continue; }
    let v: number;
    if (e.words) { const u = value.toUpperCase(); v = e.words.indexOf(u); if (v < 0 && name === 'mixer_type' && u === 'EZLANDING') v = 1; if (v < 0 && name === 'feedforward_averaging') v = ['OFF', 'ON', 'AVERAGED_2', 'AVERAGED_3', 'AVERAGED_4'].indexOf(u) - 1; if (v < 0 && /^\d+$/.test(u) && +u < e.words.length) v = +u; if (v < 0) { ignored.push(line); continue; } }
    else { v = parseFloat(value) / (e.scale ?? 1); if (!Number.isFinite(v)) { ignored.push(line); continue; } if (name === 'anti_gravity_gain') v = Math.round(antiGravity(v, firmware)); }
    const d = PARAM_DEFS[P[e.key]], c = Math.min(d.max, Math.max(d.min, v));
    if (c !== v) target.clamped.push(`${said} ${value} → ${+(c * (e.scale ?? 1)).toFixed(2)}`);
    target.tune[e.key] = c;
  }
  const a = profiles.get(prof), b = rateprofiles.get(rprof), tune: TuneParams = { ...main.tune, ...a?.tune, ...b?.tune, ...(noNotch ? { 'fc.dyn_notch_count': 0 } : {}), ...(noAg ? { 'fc.anti_gravity_gain': 0 } : {}) }, sliders = { ...main.sliders, ...a?.sliders };
  const used = Object.keys(tune).length + Object.keys(sliders).length;
  if (dMin) for (const [low, high] of AXIS_D) {
    // d_min at 0, or above D, means that D does not move at all.
    const lo = tune[low] ?? (complete ? DEFAULTS[firmware][low] ?? PARAM_DEFS[P[low]].def : undefined), hi = tune[high] ?? (complete ? DEFAULTS[firmware][high] ?? PARAM_DEFS[P[high]].def : undefined);
    if (hi !== undefined && lo !== undefined && (lo === 0 || lo > hi)) tune[low] = hi; else if (lo === 0) delete tune[low];
  }
  if (noRpm) { tune['fc.rpm_harmonics'] = 0; tune['fc.dyn_idle_min_rpm'] = 0; }
  return {
    tune, sliders, used, ignored, clamped: [...main.clamped, ...(a?.clamped ?? []), ...(b?.clamped ?? [])], complete, firmware, version, noRpm,
    profile: profiles.size > 1 ? prof + 1 : undefined, rateprofile: rateprofiles.size > 1 ? rprof + 1 : undefined, craft,
  };
}

const GAIN = /^fc\.(p|i|d|f|d_max)_(roll|pitch|yaw)$/, GYRO_LPF = /^fc\.gyro_lpf/, DTERM_LPF = /^fc\.dterm_lpf/;
/** The tune after the text. `wipe` starts from the defaults of the firmware it came from, otherwise from the tune in use. */
export function applyCli(r: CliResult, get: (k: ParamKey) => number, now: { tune: TuneParams; sliders?: TuneSliders }, wipe: boolean): { tune: TuneParams; sliders?: TuneSliders } {
  const base: TuneParams = wipe ? { ...DEFAULTS[r.firmware] } : { ...now.tune }, said = Object.keys(r.tune), told = (re: RegExp) => said.some((k) => re.test(k)), moved = Object.keys(r.sliders).length > 0;
  const at = (k: ParamKey) => base[k] ?? (wipe ? PARAM_DEFS[P[k]].def : get(k)), before = slidersFor(at, wipe ? undefined : now.sliders), s = { ...before, ...r.sliders };
  // A dump names the gains its sliders lead to. A few lines typed by hand do not, there the sliders have to move them.
  if (moved && !wipe) {
    if (PID_SLIDERS.some((k) => r.sliders[k] !== undefined) && !told(GAIN)) Object.assign(base, applySliders(at, s, handOf(at, before), 'pid'));
    if (r.sliders.gyro_filter !== undefined && !told(GYRO_LPF)) Object.assign(base, applySliders(at, s, {}, 'gyro'));
    if (r.sliders.dterm_filter !== undefined && !told(DTERM_LPF)) Object.assign(base, applySliders(at, s, {}, 'dterm'));
  }
  return { tune: { ...base, ...r.tune }, sliders: moved ? s : undefined };
}

/** Version the text is written for: up to 4.5 there is a d_min instead of a d_max. */
export type CliTarget = 'now' | '4.5';
const NAMES_45 = new Map([...Object.entries(D_NAMES).map(([old, now]) => [now, old] as const), ['motor_idle', 'dshot_idle_value'], ['simplified_d_max_gain', 'simplified_dmax_gain']]);

/** Lines for the CLI of a real flight controller. Without `all` only what differs from the Betaflight defaults. */
export function printCli(read: (k: ParamKey) => number, name: string, sliders: TuneSliders, all = false, target: CliTarget = 'now'): string {
  const lines: Record<'main' | 'profile' | 'rateprofile', string[]> = { main: [], profile: [], rateprofile: [] }, old = target === '4.5';
  // A D that never moves is written as d_min = 0 there.
  const fixed = new Map<ParamKey, number>(old ? AXIS_D.filter(([low, high]) => read(high) <= read(low)).flatMap(([low, high]) => [[low, 0], [high, read(low)]] as const) : []);
  const get = (k: ParamKey) => fixed.get(k) ?? read(k), called = (n: string) => (old ? NAMES_45.get(n) ?? n : n);
  // The defaults that moved between 2025.12 and the next version are always written.
  const differs = (k: ParamKey) => all || (!old && k in DEFAULTS['2025.12']) || Math.abs(get(k) - (DEFAULTS[target][k] ?? PARAM_DEFS[P[k]].def)) > PARAM_DEFS[P[k]].step / 2;
  for (const e of TABLE) {
    if (e.name === 'iterm_limit' || (old && e.key === 'rates.thr_hover') || !differs(e.key)) continue;
    const v = get(e.key);
    lines[e.section ?? 'main'].push(`set ${called(e.name)} = ${e.words ? e.words[v] ?? e.words[0] : Math.round(v * (e.scale ?? 1))}`);
  }
  if (WEIGHTS.some(differs)) lines.main.push(`set rpm_filter_weights = ${WEIGHTS.map(get).join(',')}`);
  if (differs('fc.airmode')) lines.main.push(`feature ${get('fc.airmode') ? '' : '-'}AIRMODE`);
  for (const [n, k] of Object.entries(SLIDER)) if (n !== 'simplified_dmax_gain' && (all || sliders[k] !== 100)) lines[k === 'gyro_filter' ? 'main' : 'profile'].push(`set ${called(n)} = ${sliders[k]}`);
  const safe = name.replace(/[\r\n#]+/g, ' ').trim();
  return [`${OURS} for Betaflight ${old ? '4.5' : '2025.12 and newer'}: ${safe}`, ...(get('fc.rpm_harmonics') > 0 ? ['# The RPM filter needs bidirectional DShot: set dshot_bidir = ON'] : []), ...lines.main, '', 'profile 0', ...lines.profile, '', 'rateprofile 0', ...lines.rateprofile, ''].join('\n');
}
