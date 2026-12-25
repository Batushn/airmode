// Rates: any of the five systems, the curve with your own stick on it, and the throttle curve.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { app } from '../../../core/app';
import { L, lang, t } from '../../../core/i18n';
import type { DroneConfig, L10n, TuneParams } from '../../../core/types';
import type { ParamKey } from '../../../sim/gen';
import { Graph, SegmentedControl, Slider, Toggle, type GraphMarker, type GraphSeries } from '../../kit';
import { int } from '../../lib/format';
import { centreOf, convertRate, maxOf, rateAt, RATE_FIELDS, RATE_NOTE, type RawRate } from '../lib/rates';
import { num, parseNum } from '../lib/num';
import { paramsOf, setTune, valueIn } from '../state';
import { ParamRow } from './editor';
import { PARAMS } from '../lib/params';
import { baseline, simReady } from './evidence';

type Axis = 'roll' | 'pitch' | 'yaw';
const AXES: Axis[] = ['roll', 'pitch', 'yaw'];
export const rawOf = (d: DroneConfig, a: Axis): RawRate => ({ rc: valueIn(d, `rates.rc_${a}`), super: valueIn(d, `rates.super_${a}`), expo: valueIn(d, `rates.expo_${a}`) });
const typeOf = (d: DroneConfig) => Math.round(valueIn(d, 'rates.type'));
const patchOf = (a: Axis, r: Partial<RawRate>): TuneParams => Object.fromEntries(Object.entries(r).map(([k, v]) => [`rates.${k}_${a}`, v])) as TuneParams;
/** The rate the drone really turns: curve and limit. */
const real = (d: DroneConfig, a: Axis, x: number) => Math.min(valueIn(d, `rates.limit_${a}`), rateAt(typeOf(d), rawOf(d, a), x));

const PRESETS: { name: L10n; rp: [number, number, number]; y: [number, number, number] }[] = [
  { name: L('First flights', 'İlk uçuşlar'), rp: [4, 30, 20], y: [4, 24, 20] }, { name: L('Relaxed', 'Rahat'), rp: [6, 50, 15], y: [6, 42, 15] }, { name: L('Freestyle', 'Freestyle'), rp: [7, 75, 15], y: [7, 62, 10] }, { name: L('Race', 'Yarış'), rp: [10, 60, 15], y: [10, 50, 10] }, { name: L('Tricks', 'Trick'), rp: [9, 110, 30], y: [9, 90, 25] },
];

export function RatesEditor({ drone }: { drone: DroneConfig }) {
  const type = typeOf(drone), f = RATE_FIELDS[type], same = (['rc', 'super', 'expo'] as const).every((k) => valueIn(drone, `rates.${k}_roll`) === valueIn(drone, `rates.${k}_pitch`)), [split, setSplit] = useState(!same), linked = !split && same;
  useEffect(() => { if (!same) setSplit(true); }, [same]);
  const neutral = useMemo(() => convertRate(3, { rc: 7, super: 67, expo: 0 }, type), [type]);
  const system = (to: number) => setTune({ 'rates.type': to, ...Object.assign({}, ...AXES.map((a) => patchOf(a, convertRate(type, rawOf(drone, a), to)))) });
  const group = (title: string, on: Axis[], a: Axis) => {
    const r = rawOf(drone, a);
    return (
      <section class="g-axis" key={a}>
        <header><h3><i style={{ background: `var(--axis-${a})` }} />{title}</h3><p>{t(L('{c}°/s around the centre, {m}°/s at the end', 'ortada {c}°/s, uçta {m}°/s'), { c: int(centreOf(type, r)), m: int(real(drone, a, 1)) })}</p></header>
        {(['rc', 'super', 'expo'] as const).map((k) => { const d = f[k], s = d.scale; return (
          <Slider key={k} compact label={t(d.label)} hint={t(d.hint)} value={Number((r[k] * s).toFixed(d.digits))} min={Number((d.min * s).toFixed(2))} max={Number((d.max * s).toFixed(2))} step={s} default={Number((neutral[k] * s).toFixed(d.digits))} format={(v) => `${num(v, d.digits)}${d.unit ? ` ${d.unit}` : ''}`} parse={parseNum} color={`--axis-${a}`}
            onChange={(v) => setTune(Object.assign({}, ...on.map((x) => patchOf(x, { [k]: Math.round(v / s) }))), { key: `rates-${k}-${a}` })} />); })}
      </section>
    );
  };
  return (
    <div class="g-rows-tune">
      <SegmentedControl label={t(L('Rate system', 'Rate sistemi'))} size="s" value={type} onChange={system} hint={t(RATE_NOTE[type])} options={['Betaflight', 'RaceFlight', 'KISS', 'Actual', 'Quick'].map((label, value) => ({ value, label }))} />
      <div class="g-chips" role="group" aria-label={t(L('Ready made rates', 'Hazır rate\'ler'))}>{PRESETS.map((p) => { const want = (x: [number, number, number]) => convertRate(3, { rc: x[0], super: x[1], expo: x[2] }, type), rp = want(p.rp), y = want(p.y), hit = (r: RawRate, a: Axis) => { const o = rawOf(drone, a); return o.rc === r.rc && o.super === r.super && o.expo === r.expo; }; return <button key={p.name.en} type="button" aria-pressed={hit(rp, 'roll') && hit(rp, 'pitch') && hit(y, 'yaw')} onClick={() => setTune({ ...patchOf('roll', rp), ...patchOf('pitch', rp), ...patchOf('yaw', y) })}>{t(p.name)}</button>; })}</div>
      <Toggle label={t(L('Roll and pitch the same', 'Roll ve pitch aynı'))} value={linked} onChange={(v) => { setSplit(!v); if (v) setTune(patchOf('pitch', rawOf(drone, 'roll'))); }} />
      {linked ? group(t(L('Roll and pitch', 'Roll ve pitch')), ['roll', 'pitch'], 'roll') : (['roll', 'pitch'] as const).map((a) => group(a === 'roll' ? 'Roll' : 'Pitch', [a], a))}
      {group('Yaw', ['yaw'], 'yaw')}
      <section class="g-group-tune"><h3>{t(L('Throttle curve', 'Gaz eğrisi'))}</h3>{(['rates.thr_mid', 'rates.thr_expo', 'rates.thr_hover', 'rates.thr_limit_type', ...(valueIn(drone, 'rates.thr_limit_type') ? ['rates.thr_limit_pct'] : [])] as ParamKey[]).map((k) => <ParamRow key={k} drone={drone} p={PARAMS.get(k)!} />)}</section>
      <section class="g-group-tune"><h3>{t(L('Highest rate', 'En yüksek hız'))}</h3>{AXES.map((a) => <ParamRow key={a} drone={drone} p={PARAMS.get(`rates.limit_${a}`)!} />)}</section>
    </div>
  );
}

interface Sticks { roll: number; pitch: number; yaw: number; throttle: number }
/** The connected radio, about 30 times a second and only when it moves. */
function useSticks(): Sticks | null {
  const [s, set] = useState<Sticks | null>(null);
  useEffect(() => {
    let raf = 0, last = 0, old: Sticks | null = null;
    const step = (now: number) => {
      raf = requestAnimationFrame(step);
      if (now - last < 32) return;
      last = now;
      let v: Sticks | null = null;
      try { v = app.input.preview(); } catch { /* no input module in a preview page */ }
      if ((v === null) !== (old === null) || (v && old && (['roll', 'pitch', 'yaw', 'throttle'] as const).some((k) => Math.abs(v[k] - old![k]) > 0.003))) { old = v; set(v); }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);
  return s;
}

const X = Array.from({ length: 101 }, (_, i) => i);
export function RatesView({ drone }: { drone: DroneConfig }) {
  const s = useSticks(), base = baseline(drone), ready = simReady();
  const curves = useMemo(() => {
    const line = (d: DroneConfig, a: Axis) => X.map((x) => real(d, a, x / 100)), now = { roll: line(drone, 'roll'), pitch: line(drone, 'pitch'), yaw: line(drone, 'yaw') }, differs = (a: number[], b: number[]) => a.some((v, i) => Math.abs(v - b[i]) > 2);
    const twin = !differs(now.roll, now.pitch), old = base ? { roll: line(base, 'roll'), yaw: line(base, 'yaw') } : null;
    const series: GraphSeries[] = [
      ...(old && differs(old.roll, now.roll) ? [{ name: t(L('Roll before', 'Roll, önce')), color: '--g5', y: old.roll, dash: [6, 4], width: 1.5 }] : []), ...(old && differs(old.yaw, now.yaw) ? [{ name: t(L('Yaw before', 'Yaw, önce')), color: '--g4', y: old.yaw, dash: [2, 3], width: 1.5 }] : []),
      ...(twin ? [{ name: t(L('Roll and pitch', 'Roll ve pitch')), color: '--axis-roll', y: now.roll, width: 2.5 }] : [{ name: 'Roll', color: '--axis-roll', y: now.roll, width: 2.5 }, { name: 'Pitch', color: '--axis-pitch', y: now.pitch, width: 2.5 }]), { name: 'Yaw', color: '--axis-yaw', y: now.yaw, width: 2.5 },
    ];
    return { series, top: Math.max(...now.roll, ...now.pitch, ...now.yaw, ...(old?.roll ?? []), ...(old?.yaw ?? [])) };
  }, [drone.tune, base, lang.value]);
  const thr = useMemo(() => {
    if (!ready) return null;
    const line = (d: DroneConfig) => { const p = paramsOf(d); return p ? X.map((x) => app.sim.throttleCurve(p, x / 100) * 100) : null; }, now = line(drone), old = base ? line(base) : null;
    return { now, old: old && now && old.some((v, i) => Math.abs(v - now[i]) > 0.5) ? old : null };
  }, [drone.tune, drone.parts, base, ready]);
  const dots: GraphMarker[] = s ? (['pitch', 'roll', 'yaw'] as Axis[]).map((a) => ({ x: Math.abs(s[a]) * 100, y: Math.abs(real(drone, a, Math.abs(s[a]))), color: `--axis-${a}` })) : [];
  const fast = s ? (['roll', 'pitch', 'yaw'] as Axis[]).reduce((a, b) => (Math.abs(s[b]) > Math.abs(s[a]) ? b : a)) : null, m = real(drone, 'roll', 1);
  return (
    <section class="g-flight" aria-label={t(L('Rate curves', 'Rate eğrileri'))}>
      <p class="g-verdict">{fast && s && Math.abs(s[fast]) > 0.06 ? t(L('Your stick asks for {n}°/s of {a}.', 'Stikin {a} için {n}°/s istiyor.'), { n: int(real(drone, fast, Math.abs(s[fast]))), a: fast }) : t(L('A full flip takes {f} s at full stick. Half stick turns {h}°/s.', 'Tam stikte bir flip {f} s sürer. Yarım stik {h}°/s döndürür.'), { f: (360 / Math.max(1, m)).toFixed(2).replace('.', t(L('.', ','))), h: int(real(drone, 'roll', 0.5)) })}</p>
      <div class="g-plot tall"><Graph label={t(L('Turn speed over stick', 'Stike göre dönüş hızı'))} series={curves.series} x={{ min: 0, max: 100, unit: '%', ticks: [0, 25, 50, 75, 100] }} y={{ min: 0, max: Math.max(100, curves.top * 1.08), unit: '°/s' }} markers={dots} /></div>
      {thr?.now && <div class="g-plot"><Graph label={t(L('Throttle over stick', 'Stike göre gaz'))} legend series={[...(thr.old ? [{ name: t(L('Before', 'Önce')), color: '--g5', y: thr.old, dash: [6, 4], width: 1.5 }] : []), { name: t(L('Throttle', 'Gaz')), color: '--axis-throttle', y: thr.now, width: 2.5 }]} x={{ min: 0, max: 100, unit: '%', ticks: [0, 25, 50, 75, 100] }} y={{ min: 0, max: 100, unit: '%', ticks: [0, 50, 100] }} markers={s ? [{ x: s.throttle * 100, y: thr.now[Math.round(s.throttle * 100)], color: '--axis-throttle' }] : undefined} /></div>}
      {!s && <p class="g-caption">{t(L('Connect a radio or gamepad and move the sticks: a dot shows where you are on the curve.', 'Bir kumanda veya gamepad bağlayıp stikleri oynat: bir nokta eğride nerede olduğunu gösterir.'))}</p>}
    </section>
  );
}
