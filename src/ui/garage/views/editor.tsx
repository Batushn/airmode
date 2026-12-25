// One row per parameter: name, words, scale with the default marked, what it was, and the way back.
import type { ComponentChildren } from 'preact';
import { L, lang, t } from '../../../core/i18n';
import type { DroneConfig } from '../../../core/types';
import type { ParamKey } from '../../../sim/gen';
import { Icon, SegmentedControl, Select, Slider, Toggle, withUnit } from '../../kit';
import { CLI_NAME } from '../lib/cli';
import { RATE_FIELDS } from '../lib/rates';
import { groupsOf, PARAMS, TABS, type ParamInfo, type TabId } from '../lib/params';
import { num, parseNum } from '../lib/num';
import { changedKeys, hardwareDefault, opened, setTune, valueIn } from '../state';

const digits = (s: number) => (String(s).split('.')[1]?.length ?? 0);
/** A parameter without effect because another one switches it off. */
function asleep(d: DroneConfig, k: ParamKey): boolean {
  const v = (x: ParamKey) => valueIn(d, x);
  if (k === 'fc.gyro_lpf1_static_hz') return v('fc.gyro_lpf1_dyn_min') > 0;
  if (k === 'fc.gyro_lpf1_dyn_max') return v('fc.gyro_lpf1_dyn_min') === 0;
  if (k === 'fc.dterm_lpf1_static_hz') return v('fc.dterm_lpf1_dyn_min') > 0;
  if (k === 'fc.dterm_lpf1_dyn_max' || k === 'fc.dterm_lpf1_dyn_expo') return v('fc.dterm_lpf1_dyn_min') === 0;
  if (/notch(1|2)_cutoff|dterm_notch_cutoff/.test(k)) return v(k.replace('_cutoff', '_hz') as ParamKey) === 0;
  if (/^fc\.rpm_/.test(k) && k !== 'fc.rpm_harmonics') { const w = /weight(\d)/.exec(k)?.[1]; return v('fc.rpm_harmonics') < (w ? +w : 1); }
  if (/^fc\.dyn_notch_/.test(k) && k !== 'fc.dyn_notch_count') return v('fc.dyn_notch_count') === 0;
  if (/^fc\.dyn_idle_/.test(k) && k !== 'fc.dyn_idle_min_rpm') return v('fc.dyn_idle_min_rpm') === 0;
  if (/^fc\.iterm_relax_/.test(k)) return v('fc.iterm_relax') === 0;
  if (/^rx\.smoothing_/.test(k)) return v('rx.smoothing') === 0 || (k === 'rx.smoothing_auto' && v('rx.smoothing_cutoff') > 0);
  if (k === 'fc.throttle_boost_cutoff') return v('fc.throttle_boost') === 0;
  if (k === 'rates.thr_limit_pct') return v('rates.thr_limit_type') === 0;
  return false;
}
/** Sliders over the full range of the schema would leave the useful part a few pixels wide. */
const REACH: Partial<Record<ParamKey, number>> = { 'fc.f_roll': 300, 'fc.f_pitch': 300, 'fc.f_yaw': 300, 'fc.d_roll': 120, 'fc.d_pitch': 120, 'fc.d_yaw': 120, 'fc.d_max_roll': 120, 'fc.d_max_pitch': 120, 'fc.d_max_yaw': 120, 'fc.p_roll': 150, 'fc.p_pitch': 150, 'fc.p_yaw': 150, 'fc.dterm_lpf1_dyn_min': 300, 'fc.dterm_lpf1_dyn_max': 500, 'fc.dterm_lpf1_static_hz': 300, 'fc.dterm_lpf2_hz': 400, 'fc.horizon_delay_ms': 2000, 'fc.dyn_idle_min_rpm': 100 };

export function ParamRow({ drone, p, where, terse }: { drone: DroneConfig; p: ParamInfo; /** Tab and group, in search results */ where?: string; /** The group already explains it */ terse?: boolean }) {
  const v = valueIn(drone, p.key), def = hardwareDefault(drone, p.key), was = opened.value ? valueIn(opened.value, p.key) : v, changed = changedKeys.value.has(p.key), off = asleep(drone, p.key);
  // The three numbers of a rate curve mean something else in every rate system.
  const m = /^rates\.(rc|super|expo)_/.exec(p.key), rate = m && RATE_FIELDS[Math.round(valueIn(drone, 'rates.type'))]?.[m[1] as 'rc' | 'super' | 'expo'];
  // The idle speed is stored in hundreds of rpm, like in Betaflight, nobody has to know that.
  const rpm = p.unit === 'x100 rpm', by = rate ? rate.scale : rpm ? 100 : 1, unit = rate ? rate.unit : rpm ? 'rpm' : p.unit === 'us' ? 'µs' : p.unit, d = rate ? rate.digits : Math.max(digits(p.step), def % 1 ? 1 : 0);
  const show = (x: number) => (p.options ? t(p.options[Math.round(x)] ?? p.options[0]) : p.toggle ? t(x ? L('on', 'açık') : L('off', 'kapalı')) : p.off && x === 0 ? t(p.off) : withUnit(num(x * by, d), unit === 'enum' || unit === 'bool' ? '' : unit.replace('deg', '°')));
  const set = (x: number) => setTune({ [p.key]: Math.abs(x - def) < 1e-9 ? null : x }, { key: p.key });
  const label = where && p.axis ? `${rate ? t(rate.label) : t(p.group).split(',')[0]} ${t(p.label).toLocaleLowerCase(lang.value)}` : t(p.label), reset = Math.abs(v - def) > 1e-9;
  // A coarse grid that starts beside the round numbers (1, 11, 21) would never let anybody type 300.
  const step = p.step > 1 && (p.def - p.min) % p.step ? 1 : p.step;
  const max = Math.max(REACH[p.key] ?? p.max, v, def), cli = CLI_NAME.get(p.key);
  // The scale has its own way back to the default, switches and lists need one beside them.
  const plain = p.toggle || p.options, back = plain && <button type="button" class={`k-reset ${reset ? '' : 'k-hidden'}`} tabIndex={reset ? 0 : -1} aria-hidden={!reset} title={t(L('Default: {v}', 'Varsayılan: {v}'), { v: show(def) })} aria-label={`${label}: ${t(L('Default: {v}', 'Varsayılan: {v}'), { v: show(def) })}`} onClick={() => setTune({ [p.key]: null })}><Icon name="reset" size={0.95} /></button>;
  return (
    <div class={`g-tune-row ${plain ? 'plain' : ''} ${changed ? 'changed' : ''} ${off ? 'asleep' : ''}`}>
      <div class="g-tune-name"><span>{p.axis && <i style={{ background: `var(--axis-${p.axis})` }} />}{label}</span>{where ? <small>{where}</small> : cli && <small>{cli}</small>}{changed && <b>{t(L('was {v}', 'önce {v}'), { v: show(was) })}</b>}</div>
      {p.toggle ? <Toggle class="g-bare" label={label} value={v > 0.5} onChange={(x) => set(x ? 1 : 0)} />
        : p.options ? (p.options.length <= 4 ? <SegmentedControl hideLabel size="s" label={label} value={Math.round(v)} onChange={set} options={p.options.map((o, value) => ({ value, label: t(o) }))} /> : <Select hideLabel label={label} value={Math.round(v)} onChange={set} options={p.options.map((o, value) => ({ value, label: t(o) }))} />)
          : <Slider compact hideLabel label={label} value={v} min={p.min} max={max} step={step} default={def} color={p.axis ? `--axis-${p.axis}` : undefined} format={(x) => (p.off && x === 0 ? t(p.off) : show(x))} parse={(s) => (p.off && s.trim().toLocaleLowerCase(lang.value) === t(p.off) ? 0 : parseNum(s) / by)} onChange={set} class="g-tune-slider" />}
      {back}
      {(!terse || off) && <p class="g-tune-help">{off ? t(L('No effect right now, another setting switches this off.', 'Şu an etkisi yok, başka bir ayar bunu devre dışı bırakıyor.')) : t(rate ? rate.hint : p.help)}</p>}
    </div>
  );
}

export function TabEditor({ drone, tab, children }: { drone: DroneConfig; tab: TabId; children?: ComponentChildren }) {
  const def = TABS.find((x) => x.id === tab)!;
  return (
    <div class="g-rows-tune">
      <p class="g-intro">{t(def.intro)}</p>
      {children}
      {groupsOf(tab).map((g) => { const shared = g.items.length === 3 && g.items.every((i) => i.axis && i.help === g.items[0].help); return (
        <section key={g.title.en} class="g-group-tune"><h3>{t(g.title)}</h3>{shared && <p class="g-shared">{t(g.items[0].help)}</p>}{g.items.map((p) => <ParamRow key={p.key} drone={drone} p={p} terse={shared} />)}</section>); })}
    </div>
  );
}

const fold = (s: string) => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '');
export function searchParams(q: string): ParamInfo[] {
  // Everything is written gyro here, some pilots spell it the way they say it.
  const words = fold(q).replace(/jiro/g, 'gyro').split(/[\s_]+/).filter(Boolean);
  if (!words.length) return [];
  const score = (p: ParamInfo) => { const name = fold(`${p.label.en} ${p.label.tr} ${p.group.en} ${p.group.tr} ${CLI_NAME.get(p.key) ?? ''} ${p.key}`.replace(/[_.]/g, ' ')), text = fold(`${p.help.en} ${p.help.tr}`); let s = 0; for (const w of words) { if (name.includes(w)) s += name.split(' ').some((x) => x.startsWith(w)) ? 3 : 2; else if (text.includes(w)) s += 1; else return 0; } return s; };
  return [...PARAMS.values()].map((p) => ({ p, s: score(p) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.p).slice(0, 40);
}
/** Where a value lives. "Type" or "Cutoff" say nothing without their group, the three axes carry it in their name already. */
const placeOf = (p: ParamInfo) => { const tab = t(TABS.find((x) => x.id === p.tab)!.label), group = t(p.group); return p.axis || group === tab ? tab : `${tab}, ${group}`; };
/** Everything that is not where it was, and everything that is not the Betaflight default. */
export function ChangedList({ drone }: { drone: DroneConfig }) {
  const now = [...changedKeys.value].map((k) => PARAMS.get(k)).filter((p) => p !== undefined), rest = [...PARAMS.values()].filter((p) => !changedKeys.value.has(p.key) && Math.abs(valueIn(drone, p.key) - hardwareDefault(drone, p.key)) > 1e-9);
  const group = (title: string, list: ParamInfo[]) => list.length > 0 && <section class="g-group-tune"><h3>{title}</h3>{list.map((p) => <ParamRow key={p.key} drone={drone} p={p} where={placeOf(p)} terse />)}</section>;
  return (
    <div class="g-rows-tune">
      {!now.length && <p class="g-intro">{t(L('Nothing changed since you opened this drone.', 'Bu drone’u açtığından beri bir şey değişmedi.'))}</p>}
      {group(t(L('Changed since you opened it', 'Açtığından beri değişenler')), now)}
      {group(t(L('Not at the Betaflight default', 'Betaflight varsayılanında olmayanlar')), rest)}
    </div>
  );
}
export function SearchResults({ drone, query }: { drone: DroneConfig; query: string }) {
  const hits = searchParams(query);
  return (
    <div class="g-rows-tune">
      <p class="g-intro">{hits.length ? t(L('{n} settings for “{q}”', '“{q}” için {n} ayar'), { n: hits.length, q: query.trim() }) : t(L('Nothing is called “{q}”. Try the name from the Betaflight CLI, or a word like bounce.', '“{q}” adında bir şey yok. Betaflight CLI adını veya “seker” gibi bir kelimeyi dene.'), { q: query.trim() })}</p>
      <section class="g-group-tune">{hits.map((p) => <ParamRow key={p.key} drone={drone} p={p} where={placeOf(p)} />)}</section>
    </div>
  );
}
