// A whole build as text: a short share code for chats and a readable file. Whatever comes in is checked piece by piece, it was written by a stranger.
import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import { DEFAULT_APPEARANCE, hasPart, PRESETS, part } from '../../../drone';
import { L } from '../../../core/i18n';
import type { DroneAppearance, DroneConfig, L10n, TuneParams, TuneSliders } from '../../../core/types';
import { P, PARAM_DEFS, type ParamKey } from '../../../sim/gen';
import { NEUTRAL } from './sliders';
import { isTuneKey } from './params';

const PREFIX = 'AM1-';
/** Text both sides know, so a code only carries what is special about a build. Frozen: changing it breaks every code that is out there. */
const DICTIONARY = strToU8('"fc.dyn_idle_min_rpm":"fc.motor_idle":"fc.tpa_rate":"fc.tpa_breakpoint":"fc.iterm_relax_cutoff":"fc.ff_smooth_factor":"fc.ff_boost":"fc.ff_averaging":"fc.ff_jitter_factor":"fc.ff_transition":"fc.throttle_boost":"fc.vbat_sag_comp":"fc.thrust_linear":"fc.anti_gravity_gain":"fc.d_max_gain":"fc.d_max_advance":"fc.rpm_harmonics":"fc.rpm_q":"fc.dyn_notch_count":"fc.dyn_notch_q":"fc.dyn_notch_min":"fc.dyn_notch_max":"fc.gyro_lpf1_type":"fc.gyro_lpf1_static_hz":"fc.gyro_lpf1_dyn_min":"fc.gyro_lpf1_dyn_max":"fc.gyro_lpf2_hz":"fc.dterm_lpf1_static_hz":"fc.dterm_lpf1_dyn_min":"fc.dterm_lpf1_dyn_max":"fc.dterm_lpf2_hz":"rx.smoothing_auto":"rx.rate_hz":"rx.latency_ms":"rates.thr_mid":"rates.thr_expo":"rates.thr_hover":"rates.thr_limit_type":"rates.thr_limit_pct":"rates.limit_roll":"rates.limit_pitch":"rates.limit_yaw":"fc.p_roll":45,"fc.i_roll":80,"fc.d_roll":30,"fc.d_max_roll":40,"fc.f_roll":120,"fc.p_pitch":47,"fc.i_pitch":84,"fc.d_pitch":34,"fc.d_max_pitch":46,"fc.f_pitch":125,"fc.p_yaw":45,"fc.i_yaw":80,"fc.f_yaw":120,"rates.type":3,"rates.rc_roll":7,"rates.rc_pitch":7,"rates.rc_yaw":7,"rates.super_roll":67,"rates.super_pitch":67,"rates.super_yaw":60,"rates.expo_roll":0,"rates.expo_pitch":0,"rates.expo_yaw":0,"o":{"veh.mass":"motor.kv":"prop.ct_scale":"s":{"master":100,"pi":100,"i":100,"d":100,"d_max":100,"ff":100,"pitch_pi":100,"pitch_d":100,"gyro_filter":100,"dterm_filter":100},"a":{"frame_color":"#17181b","arm_color":"#2a2b2e","prop_color":"#cfe3ea","motor_color":"#17181b","tpu_color":"#1c1d20","strap_color":"#17181b","led_color":"#29c4ff","led_mode":"solid","canopy":"none","carbon_finish":"matte"},"g":[1,25,155,"top",0,0],"p":["vanta-5","vanta-2207-1950","skarn-5136","kor-6s-1300","kuvars-4in1-55","kuvars-f7-pro","telgraf-air","telgraf-air-pro","tepe-stub","elr-nano-250","gps-m10","tpu-skids"],"t":{"n":"');

/** The longest text a code may unpack to. A real build has about 2 KB. */
const MAX_TEXT = 65_536;

const ORDER = ['frame', 'motor', 'prop', 'battery', 'esc', 'fc', 'camera', 'vtx', 'antenna', 'receiver'] as const;
interface Compact { n: string; p: string[]; g: [number, number, number, string, number, number]; t: TuneParams; o?: TuneParams; s?: TuneSliders; a: DroneAppearance }

const b64 = (u: Uint8Array) => { let s = ''; for (const c of u) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export function shareCode(d: DroneConfig): string {
  const c: Compact = {
    n: d.name, p: [...ORDER.map((k) => d.parts[k]), ...d.parts.extras], g: [d.props_out ? 1 : 0, d.camera_tilt_deg, d.camera_fov_deg, d.battery_mount, ...d.battery_offset_mm], t: d.tune,
    ...(d.overrides && Object.keys(d.overrides).length ? { o: d.overrides } : {}), ...(d.sliders ? { s: d.sliders } : {}), a: d.appearance,
  };
  return PREFIX + b64(deflateSync(strToU8(JSON.stringify(c)), { level: 9, dictionary: DICTIONARY }));
}
/** File content: the plain configuration, readable and editable. */
export const fileOf = (d: DroneConfig): string => { const { preset: _p, blurb: _b, ...rest } = d; return JSON.stringify({ app: 'airmode', kind: 'drone', drone: rest }, null, 2); };
export const fileName = (d: DroneConfig) => `${d.name.normalize('NFKD').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'drone'}.airmode.json`;

export class ImportError extends Error { constructor(readonly text: L10n) { super(text.en); } }
const bad = () => new ImportError(L('This is not an AIRMODE drone. Paste a code that starts with AM1- or pick an exported file.', 'Bu bir AIRMODE drone’u değil. AM1- ile başlayan bir kod yapıştır veya dışa aktarılmış bir dosya seç.'));

const num = (v: unknown, a: number, b: number, def: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : def);
const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : {});
const color = (v: unknown, def: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : def);
const one = <T extends string>(v: unknown, of: readonly T[], def: T): T => (of.includes(v as T) ? v as T : def);
const PHYSICAL = /^(veh|motor|esc|prop|batt|aero|imu|col)\./;
function params(v: unknown, ok: (k: string) => boolean): TuneParams {
  const out: TuneParams = {};
  for (const [k, x] of Object.entries(obj(v))) if (k in P && ok(k) && typeof x === 'number' && Number.isFinite(x)) { const d = PARAM_DEFS[P[k as ParamKey]]; out[k as ParamKey] = Math.min(d.max, Math.max(d.min, x)); }
  return out;
}
function sliders(v: unknown): TuneSliders | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const s = { ...NEUTRAL };
  for (const k of Object.keys(s) as (keyof TuneSliders)[]) s[k] = Math.round(num((v as Record<string, unknown>)[k], k.endsWith('filter') ? 10 : 0, 200, 100));
  return s;
}

/** Builds a valid configuration from anything that looks like one. `missing` lists parts this version does not know, they are replaced. */
export function sanitize(input: unknown): { drone: DroneConfig; missing: string[] } {
  const v = obj(input), parts = obj(v.parts), missing: string[] = [];
  if (!ORDER.some((k) => typeof parts[k] === 'string')) throw bad();
  const like = PRESETS.find((p) => p.parts.frame === parts.frame) ?? PRESETS[0], a = obj(v.appearance), D = DEFAULT_APPEARANCE;
  const fitted = {} as DroneConfig['parts'];
  for (const k of ORDER) { const id = parts[k]; const known = typeof id === 'string' && hasPart(id) && isKind(k, id); if (!known) missing.push(String(id ?? k).slice(0, 40)); fitted[k] = known ? id : like.parts[k]; }
  fitted.extras = (Array.isArray(parts.extras) ? parts.extras : []).filter((id): id is string => { const known = typeof id === 'string' && hasPart(id) && isKind('extra', id); if (!known) missing.push(String(id).slice(0, 40)); return known; }).filter((id, i, all) => all.indexOf(id) === i).slice(0, 8);
  const off = Array.isArray(v.battery_offset_mm) ? v.battery_offset_mm : [];
  const drone: DroneConfig = {
    version: 1, id: '', name: typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, 32) : like.name, parts: fitted, props_out: v.props_out !== false,
    camera_tilt_deg: num(v.camera_tilt_deg, 0, 65, 25), camera_fov_deg: num(v.camera_fov_deg, 90, 170, 150), battery_mount: one(v.battery_mount, ['top', 'bottom'] as const, 'top'), battery_offset_mm: [num(off[0], -60, 60, 0), num(off[1], -10, 30, 0)],
    tune: params(v.tune, isTuneKey),
    appearance: {
      frame_color: color(a.frame_color, D.frame_color), arm_color: color(a.arm_color, D.arm_color), prop_color: color(a.prop_color, D.prop_color), motor_color: color(a.motor_color, D.motor_color), tpu_color: color(a.tpu_color, D.tpu_color), strap_color: color(a.strap_color, D.strap_color), led_color: color(a.led_color, D.led_color),
      led_mode: one(a.led_mode, ['off', 'solid', 'rainbow', 'throttle', 'blink'] as const, D.led_mode), canopy: one(a.canopy, ['none', 'low', 'full'] as const, D.canopy), carbon_finish: one(a.carbon_finish, ['matte', 'gloss', 'forged'] as const, D.carbon_finish),
    },
  };
  const over = params(v.overrides, (k) => PHYSICAL.test(k)); if (Object.keys(over).length) drone.overrides = over;
  const s = sliders(v.sliders); if (s) drone.sliders = s;
  if (Array.isArray(v.profiles)) drone.profiles = v.profiles.slice(0, 3).map((p, i) => { const q = obj(p), ps = sliders(q.sliders); return { name: typeof q.name === 'string' && q.name.trim() ? q.name.trim().slice(0, 24) : `${i + 1}`, tune: params(q.tune, isTuneKey), ...(ps ? { sliders: ps } : {}) }; });
  return { drone, missing };
}
const isKind = (kind: string, id: string) => part(id).kind === kind;

/** Reads a share code or the text of an exported file. */
export function readShared(text: string): { drone: DroneConfig; missing: string[] } {
  const s = text.trim(), m = /AM1-([A-Za-z0-9_-]+)/.exec(s);
  try {
    if (m && !s.startsWith('{')) {
      const c = JSON.parse(strFromU8(inflateSync(unb64(m[1]), { dictionary: DICTIONARY, out: new Uint8Array(MAX_TEXT) }))) as Partial<Compact>, p = Array.isArray(c.p) ? c.p : [], g = Array.isArray(c.g) ? c.g : [];
      return sanitize({ name: c.n, parts: { ...Object.fromEntries(ORDER.map((k, i) => [k, p[i]])), extras: p.slice(ORDER.length) }, props_out: g[0] !== 0, camera_tilt_deg: g[1], camera_fov_deg: g[2], battery_mount: g[3], battery_offset_mm: [g[4], g[5]], tune: c.t, overrides: c.o, sliders: c.s, appearance: c.a });
    }
    const j = obj(JSON.parse(s));
    return sanitize(j.drone ?? j);
  } catch (e) { throw e instanceof ImportError ? e : bad(); }
}
