// What a tune does, shown instead of told: the virtual test flight, the filter response, TPA, the levelling modes and the way of a stick move.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { L, lang, t } from '../../../core/i18n';
import type { DroneConfig, L10n } from '../../../core/types';
import type { ParamKey } from '../../../sim/gen';
import { app } from '../../../core/app';
import { Button, Graph, SegmentedControl, Slider, type GraphSeries } from '../../kit';
import { fly, keyOf, known } from '../bench/client';
import { percent } from '../../lib/format';
import { AXES, programme, PUNCH_MS, WASH_MS, type Axis, type BenchResult } from '../bench/run';
import { chain, delayOf, DELAY_HZ, response } from '../lib/filters';
import { maxOf } from '../lib/rates';
import { num } from '../lib/num';
import { curveOf, opened, paramsOf, performanceOf, valueIn } from '../state';

const AXIS: Record<Axis, L10n> = { roll: L('Roll', 'Roll'), pitch: L('Pitch', 'Pitch'), yaw: L('Yaw', 'Yaw') };

// ───────────────────────── test flight

/** A tune to compare with, chosen by the pilot. Without one it is the tune the drone was opened with. */
export const pinned = signal<DroneConfig | null>(null);
export const baseline = (d: DroneConfig): DroneConfig | null => { const p = pinned.value; return p && p.id === d.id ? p : opened.value?.id === d.id ? opened.value : null; };

function useFlight(slot: string, params: Float32Array | null, prog: ReturnType<typeof programme> | null, wait: number): { r: BenchResult | null; stale: boolean; failed: boolean } {
  const key = params && prog ? keyOf(params, prog) : '', hit = key ? known(key) : undefined;
  const [state, set] = useState<{ key: string; r: BenchResult } | null>(null), [failed, fail] = useState(false);
  useEffect(() => {
    if (!params || !prog || known(key)) return;
    let on = true; fail(false);
    const id = setTimeout(() => { fly(slot, params, prog).then((r) => { if (on && r) set({ key, r }); }, (e) => { console.error('test flight failed', e); if (on) fail(true); }); }, wait);
    return () => { on = false; clearTimeout(id); };
  }, [key]);
  return hit ? { r: hit, stale: false, failed: false } : { r: state?.r ?? null, stale: state?.key !== key, failed };
}

/** One sentence a pilot can act on, for the state of the tune itself. */
export function verdict(r: BenchResult): { tone: 'good' | 'fair' | 'bad'; text: L10n } {
  const s = r.steps, rp = [s.roll, s.pitch], wob = Math.max(s.roll.wobble, s.pitch.wobble), over = Math.max(...rp.map((x) => Math.max(x.overshoot, x.bounce * 0.8))), worst: Axis = Math.max(s.roll.overshoot, s.roll.bounce * 0.8) >= Math.max(s.pitch.overshoot, s.pitch.bounce * 0.8) ? 'roll' : 'pitch', late = Math.max(s.roll.rise / 75, s.pitch.rise / 75, s.roll.delay / 46, s.pitch.delay / 46);
  if (r.hover > 0.8) return { tone: 'bad', text: L('This build can barely lift itself, no tune will save it. Sort out motor, prop and battery in the garage first.', 'Bu kurulum kendini zor kaldırıyor, tune onu kurtarmaz. Önce garajda motor, pervane ve bataryayı düzelt.') };
  if (wob > 7 || r.noise.gyro > 8) return { tone: 'bad', text: L('It shakes and does not settle. Bring the master down, or D up if D is low.', 'Titriyor ve oturmuyor. Master’ı düşür, D düşükse D’yi yükselt.') };
  if (r.noise.motor > 2.5) return { tone: 'bad', text: L('The motors get a rough signal and will run hot. Lower D or filter more.', 'Motorlara giden sinyal pürüzlü, ısınırlar. D’yi düşür veya filtreyi artır.') };
  if (over > 24) return { tone: 'bad', text: L(`Bounces hard at the end of a ${worst}. It needs more D, or less P and feedforward.`, `${worst === 'roll' ? 'Roll' : 'Pitch'} sonunda sertçe sekiyor. Daha çok D ya da daha az P ve feedforward ister.`) };
  const ring: Axis = s.roll.swings >= s.pitch.swings ? 'roll' : 'pitch', swings = s[ring].swings, Ring = ring === 'roll' ? 'Roll' : 'Pitch';
  if (swings > 3) return { tone: swings > 6 ? 'bad' : 'fair', text: L(`Keeps swinging after a ${ring} stops. P is too high for this little D.`, `${Ring} durduktan sonra sallanmaya devam ediyor. P, bu kadar az D için fazla yüksek.`) };
  if (over > 12) return { tone: 'fair', text: L(`Bounces a little at the end of a ${worst}. A bit more D or less feedforward would catch it.`, `${worst === 'roll' ? 'Roll' : 'Pitch'} sonunda biraz sekiyor. Biraz daha D veya daha az feedforward bunu düzeltir.`) };
  if (s.yaw.overshoot > 45) return { tone: 'fair', text: L('Roll and pitch stop clean, yaw swings past the target. Less yaw I or feedforward calms it.', 'Roll ve pitch temiz duruyor, yaw hedefi aşıyor. Daha az yaw I veya feedforward sakinleştirir.') };
  if (late > 1) return { tone: 'fair', text: L('Stops clean but follows slowly. There is room for more P and feedforward.', 'Temiz duruyor ama yavaş takip ediyor. Daha çok P ve feedforward için yer var.') };
  return { tone: 'good', text: r.wash.score < 45 ? L('Stops clean. In its own dirty air it still wobbles, as this size does.', 'Temiz duruyor. Kendi kirli havasında yine de sallanıyor, bu boy böyledir.') : L('Stops clean and settles at once.', 'Temiz duruyor, hemen oturuyor.') };
}

interface Reading { label: L10n; hint: L10n; get: (r: BenchResult, a: Axis) => number; format: (v: number) => string; better: -1 | 1; eps: number }
const READ: Reading[] = [
  { label: L('Overshoot', 'Hedefi aşma'), hint: L('How far it turns past the target.', 'Hedefi ne kadar geçtiği.'), get: (r, a) => r.steps[a].overshoot, format: (v) => percent(Math.round(v)), better: -1, eps: 1 },
  { label: L('Delay', 'Gecikme'), hint: L('How far the drone is behind your thumb in the middle of a quick move, radio included.', 'Hızlı bir hareketin ortasında drone’un parmağının ne kadar gerisinde olduğu, kumanda dahil.'), get: (r, a) => r.steps[a].delay, format: (v) => `${Math.round(v)} ms`, better: -1, eps: 0.8 },
  { label: L('Rise time', 'Yükselme'), hint: L('From 10 to 90% of the turn speed.', 'Dönüş hızının %10’undan %90’ına.'), get: (r, a) => r.steps[a].rise, format: (v) => `${Math.round(v)} ms`, better: -1, eps: 1 },
  { label: L('Motor noise', 'Motor gürültüsü'), hint: L('Fast shaking of the motor signal in percent of full throttle. Above 2 the motors get hot.', 'Motor sinyalindeki hızlı titreşim, tam gazın yüzdesi. 2’nin üstünde motorlar ısınır.'), get: (r) => r.noise.motor, format: (v) => percent(num(v, v < 1 ? 2 : 1)), better: -1, eps: 0.05 },
  { label: L('Propwash', 'Propwash'), hint: L('Score of three drops into its own downwash. 100 means you feel nothing.', 'Kendi pervane rüzgârına üç düşüşün puanı. 100 hiçbir şey hissetmezsin demek.'), get: (r) => r.wash.score, format: (v) => `${Math.round(v)}`, better: 1, eps: 1.5 },
];
type Plot = Axis | 'punch' | 'drop';

export function TestFlight({ drone, compact }: { drone: DroneConfig; compact?: boolean }) {
  const [plot, setPlot] = useState<Plot>('roll'), base = baseline(drone), axis: Axis = plot === 'pitch' || plot === 'yaw' ? plot : 'roll';
  const now = useMemo(() => paramsOf(drone), [drone.parts, drone.tune, drone.overrides, drone.battery_mount, drone.battery_offset_mm, drone.props_out]);
  // Same body, other tune: only then the comparison is about the tune.
  const was = useMemo(() => (base && base.tune !== drone.tune ? paramsOf({ ...drone, tune: base.tune }) : null), [now, base]);
  const prog = useMemo(() => { const p = was ?? now; if (!p) return null; const ty = valueIn(base && was ? base : drone, 'rates.type'), c = base && was ? base : drone; return programme(p, (a) => Math.min(valueIn(c, `rates.limit_${AXES[a]}`), maxOf(ty, { rc: valueIn(c, `rates.rc_${AXES[a]}`), super: valueIn(c, `rates.super_${AXES[a]}`), expo: valueIn(c, `rates.expo_${AXES[a]}`) }))); }, [was ?? now]);
  const old = useFlight('was', was, prog, 0), cur = useFlight('now', now, prog, 220);
  const r = cur.r, o = was ? old.r : null;
  const view = useMemo(() => {
    if (!r) return null;
    const nowName = t(L('This tune', 'Bu tune')), oldName = t(L('Before', 'Önce'));
    if (plot === 'punch' || plot === 'drop') {
      const g = plot === 'punch' ? r.punch : r.wash, go = o ? (plot === 'punch' ? o.punch : o.wash) : null, ms = plot === 'punch' ? PUNCH_MS : WASH_MS;
      let m = 25; for (const x of [g, go]) if (x) for (const c of x.gyro) for (const v of c) m = Math.max(m, Math.abs(v)); m = Math.min(400, Math.ceil(m / 25) * 25);
      const series: GraphSeries[] = [...(go ? [{ name: oldName, color: '--g5', y: go.gyro[0], width: 1.25, dash: [4, 3] }] : []), { name: `${nowName}, roll`, color: '--axis-roll', y: g.gyro[0], width: 1.75 }, { name: 'Pitch', color: '--axis-pitch', y: g.gyro[1], width: 1.75 }];
      return { series, x: { min: 0, max: ms, unit: 'ms' }, y: { min: -m, max: m, unit: '°/s' } };
    }
    const s = r.steps[axis], q = o?.steps[axis], hi = Math.max(...s.gyro, ...(q?.gyro ?? [s.target])), lo = Math.min(...s.gyro, ...(q?.gyro ?? [0])), top = Math.max(s.target * 1.15, Math.min(hi, s.target * 2) * 1.05);
    const series: GraphSeries[] = [{ name: t(L('Stick', 'Stick')), color: '--g6', y: s.sp, width: 1.25, dash: [2, 3] }, ...(q ? [{ name: oldName, color: '--g5', y: q.gyro, width: 1.75, dash: [6, 4] }] : []), { name: nowName, color: `--axis-${axis}`, y: s.gyro, width: 2.5 }];
    return { series, x: { min: 0, max: s.gyro.length, unit: 'ms' }, y: { min: Math.min(-s.target * 0.12, Math.max(lo, -s.target) * 1.1), max: top, unit: '°/s' } };
  }, [r, o, plot, lang.value]);
  if (!now) return <div class="g-flight"><p class="g-verdict bad">{t(L('A part of this drone is gone from the shop. Fit another one in the garage, then the bench can fly it.', 'Bu drone’un bir parçası artık dükkânda yok. Garajda yenisini tak, sonra test uçuşu yapılır.'))}</p></div>;
  if (cur.failed && !r) return <div class="g-flight"><p class="g-verdict bad">{t(L('The test drone did not take off with this tune.', 'Test drone’u bu tune ile havalanmadı.'))}</p></div>;
  const v = r && verdict(r);
  return (
    <section class={`g-flight ${cur.stale ? 'busy' : ''}`} aria-label={t(L('Test flight', 'Test uçuşu'))} aria-busy={cur.stale}>
      <p class={`g-verdict ${v?.tone ?? ''}`} aria-live="polite">{v ? t(v.text) : t(L('Flying the test programme', 'Test programı uçuluyor'))}</p>
      <div class="g-flight-top">
        <SegmentedControl hideLabel size="s" label={t(L('Test', 'Test'))} value={plot} onChange={setPlot} options={[...AXES.map((a) => ({ value: a as Plot, label: t(AXIS[a]) })), { value: 'punch' as Plot, label: t(L('Punch', 'Punch')) }, { value: 'drop' as Plot, label: t(L('Drop', 'Düşüş')) }]} />
        {!compact && (pinned.value?.id === drone.id
          ? <Button size="s" variant="ghost" icon="close" onClick={() => { pinned.value = null; }}>{t(L('Compare with the start', 'Başlangıçla karşılaştır'))}</Button>
          : <Button size="s" variant="ghost" onClick={() => { pinned.value = drone; }}>{t(L('Compare with this one', 'Bununla karşılaştır'))}</Button>)}
      </div>
      <div class="g-plot">{view && <Graph label={t(L('Turn speed over time: stick, old tune and new tune', 'Zamana göre dönüş hızı: stick, eski tune ve yeni tune'))} {...view} />}</div>
      <p class="g-caption">{t(plot === 'punch' ? L('Full throttle from a hover. A good tune keeps both lines flat.', 'Hover’dan tam gaz. İyi bir tune iki çizgiyi de düz tutar.') : plot === 'drop' ? L('Falls into its own downwash and catches. The wobble is propwash.', 'Kendi pervane rüzgârına düşer ve toparlar. Salınım propwash’tır.') : L('Stick in, hold, let go. The line should climb at once, stay flat and stop on zero.', 'Sticki it, tut, bırak. Çizgi hemen yükselmeli, düz kalmalı ve sıfırda durmalı.'))}</p>
      <dl class="g-readings">
        {READ.map((d) => { const x = r ? d.get(r, axis) : NaN, y = o ? d.get(o, axis) : NaN, diff = x - y, big = Number.isFinite(diff) && Math.abs(diff) >= d.eps; return (
          <div key={d.label.en} title={t(d.hint)}><dt>{t(d.label)}</dt><dd>{Number.isFinite(x) ? d.format(x) : '–'}</dd>{big && <span class={`g-delta ${diff * d.better > 0 ? 'good' : 'bad'}`}>{t(L('was {v}', 'önce {v}'), { v: d.format(y) })}</span>}</div>); })}
      </dl>
    </section>
  );
}

// ───────────────────────── filters

const FMAX = 1000, FREQ = Array.from({ length: 260 }, (_, i) => 10 * (FMAX / 10) ** (i / 259));
/** Speed of the motors at a throttle in Hz, from the thrust stand of this build. */
function motorHz(d: DroneConfig, thr: number): number { const c = curveOf(d); if (!c) return 100 + 400 * thr; const i = Math.min(c.length - 2, Math.floor(thr * (c.length - 1))), f = thr * (c.length - 1) - i; return (c[i].rpm + (c[i + 1].rpm - c[i].rpm) * f) / 60; }
const throttle = signal(40);
export function FilterView({ drone }: { drone: DroneConfig }) {
  const thr = throttle.value / 100, base = baseline(drone), hz = motorHz(drone, thr);
  const get = (k: ParamKey) => valueIn(drone, k), now = chain(get, thr, hz), was = base && base.tune !== drone.tune ? chain((k) => valueIn(base, k), thr, hz) : null;
  const all = [...now.gyro, ...now.dterm], y = useMemo(() => {
    const line = (s: typeof all) => FREQ.map((f) => Math.max(-60, response(s, f).db));
    return { gyro: line(now.gyro), d: line(all), old: was ? line(was.gyro) : null, oldD: was ? line([...was.gyro, ...was.dterm]) : null };
  }, [drone.tune, was, thr, hz]);
  const same = (a: number[] | null, b: number[]) => !a || a.every((v, i) => Math.abs(v - b[i]) < 0.05);
  const series: GraphSeries[] = [
    ...(same(y.old, y.gyro) ? [] : [{ name: t(L('Gyro before', 'Gyro, önce')), color: '--g5', x: FREQ, y: y.old!, dash: [6, 4], width: 1.5 }]), ...(same(y.oldD, y.d) ? [] : [{ name: t(L('D before', 'D, önce')), color: '--g4', x: FREQ, y: y.oldD!, dash: [2, 3], width: 1.5 }]),
    { name: t(L('Gyro to P', 'Gyrodan P’ye')), color: '--axis-pitch', x: FREQ, y: y.gyro, width: 2.25 }, { name: t(L('Gyro to D', 'Gyrodan D’ye')), color: '--orange', x: FREQ, y: y.d, width: 2.25 },
  ];
  const g = delayOf(now.gyro), d = delayOf(all), go = was ? delayOf(was.gyro) : g, dz = was ? delayOf([...was.gyro, ...was.dterm]) : d, notches = delayOf(now.gyro.filter((s) => /rpm|notch|dyn/.test(s.id)));
  const read = (label: L10n, v: number, old: number, hint: L10n) => <div title={t(hint)}><dt>{t(label)}</dt><dd>{num(v, 2)} ms</dd>{Math.abs(v - old) >= 0.02 && <span class={`g-delta ${v < old ? 'good' : 'bad'}`}>{t(L('was {v}', 'önce {v}'), { v: `${num(old, 2)} ms` })}</span>}</div>;
  return (
    <section class="g-flight" aria-label={t(L('Filter response', 'Filtre tepkisi'))}>
      <p class="g-verdict">{g < 0.05 ? t(L('Nothing is filtered. Every shake of the motors goes straight into the loop.', 'Hiçbir şey filtrelenmiyor. Motorların her titreşimi doğrudan döngüye giriyor.')) : t(L('P works on a gyro signal that is {g}\u00a0ms old, D on one that is {d}\u00a0ms old.', 'P, {g}\u00a0ms eski bir gyro sinyaliyle çalışıyor, D ise {d}\u00a0ms eskisiyle.'), { g: num(g), d: num(d) })}</p>
      <div class="g-plot tall"><Graph label={t(L('What the filters let through at every frequency', 'Filtrelerin her frekansta ne kadarını geçirdiği'))} series={series} x={{ min: 10, max: FMAX, unit: 'Hz', log: true, ticks: [10, 20, 50, 100, 200, 500, 1000] }} y={{ min: -60, max: 9, unit: 'dB', ticks: [-60, -45, -30, -15, 0] }} bands={[{ from: 10, to: 80, color: '--blue', label: t(L('control', 'kontrol')) }]} markers={[1, 2, 3].map((h) => ({ x: hz * h, color: '--g4', ...(hz * h < FMAX * (h > 1 ? 0.85 : 1) ? { label: h === 1 ? t(L('motors', 'motorlar')) : `x${h}` } : {}) })).filter((m) => m.x < FMAX)} /></div>
      <Slider compact label={t(L('At throttle', 'Gaz'))} value={throttle.value} min={0} max={100} step={1} unit="%" color="--axis-throttle" onChange={(v) => { throttle.value = v; }} />
      <dl class="g-readings three">
        {read(L('Delay to P', 'P’ye gecikme'), g, go, L(`Phase delay at ${DELAY_HZ} Hz, the speed of quick corrections.`, `${DELAY_HZ} Hz’te faz gecikmesi, hızlı düzeltmelerin hızı.`))}
        {read(L('Delay to D', 'D’ye gecikme'), d, dz, L('Gyro and D filters together.', 'Gyro ve D filtreleri birlikte.'))}
        {read(L('Share of the notches', 'Notch’ların payı'), notches, notches, L('RPM filter, dynamic and fixed notches.', 'RPM filtresi, dinamik ve sabit notch’lar.'))}
      </dl>
      <p class="g-caption">{t(L('0 dB passes untouched, minus 20 leaves a tenth. The blue zone is where you and propwash live: the lines should stay at zero there.', '0 dB olduğu gibi geçer, eksi 20’de onda biri kalır. Mavi bölge senin ve propwash’ın alanı: çizgiler orada sıfırda kalmalı.'))}</p>
    </section>
  );
}

/** What the test flight measured: the raw gyro and what the loop works with. */
export function SpectrumView({ drone }: { drone: DroneConfig }) {
  const p = useMemo(() => paramsOf(drone), [drone.parts, drone.tune, drone.overrides]), prog = useMemo(() => (p ? programme(p, () => 670) : null), [p]), { r, stale } = useFlight('noise', p, prog, 260);
  const plot = useMemo(() => {
    if (!r) return null;
    const { before, after, hzPerBin } = r.noise, n = Math.min(before.length, Math.floor(FMAX / hzPerBin)), x = Array.from({ length: n - 1 }, (_, i) => (i + 1) * hzPerBin), cut = (a: ArrayLike<number>) => x.map((_, i) => Math.max(-80, a[i + 1])), b = cut(before), a = cut(after);
    return { x, b, a, top: Math.ceil(Math.max(...b, ...a) / 10) * 10 + 5 };
  }, [r]);
  if (!r || !plot) return null;
  const m = r.noise.motorHz;
  return (
    <section class={`g-flight ${stale ? 'busy' : ''}`} aria-label={t(L('Measured noise', 'Ölçülen gürültü'))}>
      <h3 class="g-evidence-title">{t(L('Measured at {n}% throttle', '%{n} gazda ölçülen'), { n: Math.round(r.noise.throttle * 100) })}</h3>
      <div class="g-plot"><Graph legend label={t(L('Noise over frequency before and after the filters', 'Filtrelerden önce ve sonra frekansa göre gürültü'))} series={[{ name: t(L('Raw gyro', 'Ham gyro')), color: '--g5', x: plot.x, y: plot.b, width: 1.25 }, { name: t(L('After the filters', 'Filtrelerden sonra')), color: '--axis-pitch', x: plot.x, y: plot.a, width: 1.75 }]} x={{ min: 0, max: FMAX, unit: 'Hz' }} y={{ min: plot.top - 80, max: plot.top, unit: 'dB' }} markers={m > 0 && m < FMAX ? [{ x: m, color: '--g4', label: t(L('motors', 'motorlar')) }] : undefined} /></div>
      <p class="g-caption">{t(L('The peak of the motors should be gone in the filtered line. Everything left of 80 Hz is the flight itself.', 'Motorların tepe noktası filtreli çizgide kaybolmalı. 80 Hz’in solundaki her şey uçuşun kendisi.'))}</p>
    </section>
  );
}

// ───────────────────────── TPA

export function TpaView({ drone }: { drone: DroneConfig }) {
  const factor = (d: DroneConfig) => { const v = (k: ParamKey) => valueIn(d, k), bp = (v('fc.tpa_breakpoint') - 1000) / 1000, rate = v('fc.tpa_rate') / 100, lb = (v('fc.tpa_low_breakpoint') - 1000) / 1000, lr = v('fc.tpa_low_rate') / 100; return (x: number) => { const s = x / 100; return 100 * (s < lb && lb > 0.01 ? 1 - lr * (lb - s) / lb : 1 - (bp < 1 ? rate * Math.max(0, s - bp) / (1 - bp) : 0)); }; };
  const base = baseline(drone), pd = valueIn(drone, 'fc.tpa_mode') === 0, moved = base && (['fc.tpa_rate', 'fc.tpa_breakpoint', 'fc.tpa_low_rate', 'fc.tpa_low_breakpoint'] as const).some((k) => valueIn(base, k) !== valueIn(drone, k)), hover = performanceOf(drone)?.hover_throttle;
  return (
    <section class="g-flight" aria-label="TPA">
      <p class="g-verdict">{valueIn(drone, 'fc.tpa_rate') === 0 ? t(L('TPA is off. Expect buzzing at full throttle on a strong quad.', 'TPA kapalı. Güçlü bir drone’da tam gazda vızıltı bekle.')) : t(L('At full throttle {x} works with {n}% of its gain.', 'Tam gazda {x}, kazancının %{n} kadarıyla çalışır.'), { x: pd ? t(L('P and D', 'P ve D')) : 'D', n: Math.round(factor(drone)(100)) })}</p>
      <div class="g-plot"><Graph label={t(L('Gain over throttle', 'Gaza göre kazanç'))} series={[...(moved ? [{ name: t(L('Before', 'Önce')), color: '--g5', y: factor(base), dash: [6, 4], width: 1.5 }] : []), { name: pd ? t(L('Gain of P and D', 'P ve D kazancı')) : t(L('Gain of D', 'D kazancı')), color: '--axis-throttle', y: factor(drone), width: 2.5 }]} x={{ min: 0, max: 100, unit: '%', label: '' }} y={{ min: 0, max: Math.max(110, Math.ceil(factor(drone)(0) / 10) * 10 + 10), unit: '%' }} markers={hover ? [{ x: hover * 100, color: '--g4', label: t(L('hover', 'hover')) }] : undefined} legend /></div>
      <p class="g-caption">{t(L('Left is zero throttle, right is full.', 'Sol sıfır gaz, sağ tam gaz.'))}</p>
    </section>
  );
}

// ───────────────────────── angle and horizon

export function LevelView({ drone }: { drone: DroneConfig }) {
  const v = (k: ParamKey) => valueIn(drone, k), limit = v('fc.angle_limit'), hs = v('fc.horizon_strength'), sticks = v('fc.horizon_limit_sticks');
  return (
    <section class="g-flight" aria-label={t(L('Levelling modes', 'Düzeltme modları'))}>
      <p class="g-verdict">{t(L('Half stick in Angle holds {a}°. Horizon stops levelling at {s}% stick and flips from there.', 'Angle’da yarım stick {a}° tutar. Horizon %{s} stickte düzeltmeyi bırakır, oradan sonra takla atar.'), { a: Math.round(limit / 2), s: Math.min(100, sticks) })}</p>
      <div class="g-plot"><Graph label={t(L('Angle over stick', 'Sticke göre açı'))} series={[{ name: t(L('Angle: tilt', 'Angle: eğim')), color: '--axis-roll', y: (x) => x / 100 * limit, width: 2.5 }]} legend x={{ min: 0, max: 100, unit: '%' }} y={{ min: 0, max: 90, unit: '°', ticks: [0, 30, 60, 90] }} /></div>
      <div class="g-plot"><Graph label={t(L('Horizon levelling over stick', 'Sticke göre Horizon düzeltmesi'))} series={[{ name: t(L('Horizon: levelling strength', 'Horizon: düzeltme gücü')), color: '--blue', y: (x) => hs * Math.max(0, 1 - x / sticks), width: 2.5, fill: true }]} legend x={{ min: 0, max: 100, unit: '%' }} y={{ min: 0, max: Math.max(100, hs * 1.1) }} /></div>
    </section>
  );
}

// ───────────────────────── start block

export function LaunchView({ drone }: { drone: DroneConfig }) {
  const limit = valueIn(drone, 'fc.launch_angle_limit'), at = valueIn(drone, 'fc.launch_throttle'), a = limit || 45, r = a * Math.PI / 180, len = 86, px = 158, py = 124, c = Math.cos(r), s = Math.sin(r), P = (u: number, v: number) => `${(px - u * c + v * s).toFixed(1)} ${(py - u * s - v * c).toFixed(1)}`, high = py - len * s + 9 * c, back = px - len * c - 9 * s;
  return (
    <section class="g-flight" aria-label={t(L('Launch control', 'Start kontrolü'))}>
      <p class="g-verdict">{t(limit ? L('Leans up to {a}° on the block and jumps when the throttle passes {n}%.', 'Blokta {a}°’ye kadar eğilir, gaz %{n} üstüne çıkınca fırlar.') : L('Leans as far as you push it and jumps when the throttle passes {n}%.', 'İttiğin kadar eğilir, gaz %{n} üstüne çıkınca fırlar.'), { a: Math.round(limit), n: Math.round(at) })}</p>
      <svg class="g-block" viewBox="0 0 260 150" role="img" aria-label={t(L('Drone waiting on the start block', 'Start bloğunda bekleyen drone'))}>
        <path class="ground" d="M0 136H260" /><path class="wedge" d={`M${back.toFixed(1)} 136V${high.toFixed(1)}L${P(0, -9)}V136Z`} />
        {[10, len - 10].map((u) => <g key={u}><path class="arm" d={`M${P(u, 0)}L${P(u, 11)}`} /><path class="disc" d={`M${P(u - 25, 13)}L${P(u + 25, 13)}`} /></g>)}<path class="frame" d={`M${P(4, 0)}L${P(len - 4, 0)}`} /><path class="pack" d={`M${P(len / 2 - 15, 9)}L${P(len / 2 + 15, 9)}`} />
        <path class="way" d={`M${P(len / 2, 30)}L${P(len / 2, 60)}M${P(len / 2 - 7, 52)}L${P(len / 2, 60)}L${P(len / 2 + 7, 52)}`} />
        <g transform="translate(222 20)"><rect class="tube" width="16" height="108" /><rect class="fill" y={108 - at * 1.08} width="16" height={at * 1.08} /><path class="mark" d={`M-7 ${108 - at * 1.08}H23`} /></g>
      </svg>
      <p class="g-caption">{t(L('Hold the throttle just below the mark, lean with the pitch stick, punch on the signal.', 'Gazı işaretin hemen altında tut, pitch stickiyle eğil, işaretle birlikte gaza bas.'))}</p>
    </section>
  );
}

// ───────────────────────── way of a stick move

export function LinkView({ drone }: { drone: DroneConfig }) {
  const v = (k: ParamKey) => valueIn(drone, k), rate = v('rx.rate_hz'), perf = performanceOf(drone), cut = v('rx.smoothing_cutoff') || Math.max(15, Math.floor(rate * 1.5 / (1 + v('rx.smoothing_auto') / 10)));
  const c = chain(v, 0.4, motorHz(drone, 0.4));
  const parts: { name: L10n; ms: number; color: string }[] = [
    { name: L('Waiting for the next packet', 'Sıradaki paketi bekleme'), ms: 500 / rate, color: '--g5' }, { name: L('Radio link', 'Kumanda bağlantısı'), ms: v('rx.latency_ms'), color: '--axis-yaw' },
    { name: L('RC smoothing', 'RC yumuşatma'), ms: v('rx.smoothing') ? 3000 / (2 * Math.PI * cut * 1.9614592) : 0, color: '--axis-pitch' }, { name: L('Filters and loop', 'Filtreler ve döngü'), ms: delayOf(c.gyro) + 0.5 * v('fc.pid_denom') / v('fc.looptime_khz'), color: '--orange' }, { name: L('Motors spinning up', 'Motorların hızlanması'), ms: perf?.motor_tau_ms ?? 0, color: '--axis-throttle' },
  ], sum = parts.reduce((a, p) => a + p.ms, 0);
  return (
    <section class="g-flight" aria-label={t(L('Way of a stick move', 'Bir stick hareketinin yolu'))}>
      <p class="g-verdict">{t(L('A move of your thumb reaches the props after about {n} ms.', 'Parmağının hareketi yaklaşık {n} ms sonra pervaneye ulaşır.'), { n: Math.round(sum) })}</p>
      <div class="g-way" aria-hidden="true">{parts.map((p) => <i key={p.name.en} style={{ flexGrow: Math.max(0.001, p.ms), background: `var(${p.color})` }} />)}</div>
      <dl class="g-way-list">{parts.map((p) => <div key={p.name.en}><dt><i style={{ background: `var(${p.color})` }} />{t(p.name)}</dt><dd>{num(p.ms)} ms</dd></div>)}</dl>
      <p class="g-caption">{t(L('Your real radio and screen add their own delay on top of this.', 'Gerçek kumandan ve ekranın bunun üstüne kendi gecikmelerini ekler.'))}</p>
    </section>
  );
}
export const simReady = () => { try { return !!app.sim; } catch { return false; } };
