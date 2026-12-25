// The numbers of a build: as scales with the whole fleet on them, as a strip with changes, and as thrust stand curves.
import { useMemo } from 'preact/hooks';
import type { ComponentChildren, CSSProperties } from 'preact';
import { L, lang, t } from '../../../core/i18n';
import type { DroneConfig, L10n } from '../../../core/types';
import type { BenchPoint } from '../../../sim/api';
import { Graph, type GraphSeries } from '../../kit';
import { int, percent, speed, weight } from '../../lib/format';
import { complete } from '../lib/fix';
import { num } from '../lib/num';
import { curveOf, statsOf, type Stats } from '../state';

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const money = (n: number) => `$${int(n)}`;

export interface StatDef {
  id: string; label: L10n; short: L10n; hint: L10n;
  get: (s: Stats) => number; format: (v: number) => string;
  /** Which direction is good: 1 more, -1 less, 0 a matter of taste. */
  better: -1 | 0 | 1;
  /** Smallest change worth showing, as a fraction. */
  eps: number;
}
export const STATS: StatDef[] = [
  { id: 'auw', label: L('Weight', 'Ağırlık'), short: L('Weight', 'Ağırlık'), hint: L('Ready to fly, with battery.', 'Bataryayla, uçuşa hazır.'), get: (s) => s.auw_g, format: weight, better: -1, eps: 0.002 },
  { id: 'twr', label: L('Thrust to weight', 'İtki/ağırlık'), short: L('Thrust', 'İtki'), hint: L('How many times its own weight it can lift. 2 hovers and cruises, 6 is agile, 10 and more is violent.', 'Kendi ağırlığının kaç katını kaldırır. 2 ile gezilir, 6 çeviktir, 10 ve üstü vahşidir.'), get: (s) => s.thrust_to_weight, format: (v) => `${num(v)} : 1`, better: 1, eps: 0.01 },
  { id: 'hover', label: L('Hover throttle', 'Hover gazı'), short: L('Hover', 'Hover'), hint: L('Motor power that holds the altitude. The stick sits close to it on a straight throttle curve.', 'İrtifayı koruyan motor gücü. Düz gaz eğrisinde stick de buna yakın durur.'), get: (s) => s.hover_throttle * 100, format: (v) => percent(Math.round(v)), better: -1, eps: 0.01 },
  { id: 'time', label: L('Hover time', 'Hover süresi'), short: L('Hover time', 'Süre'), hint: L('Full pack down to 20%, hovering. Freestyle takes about half of that.', 'Dolu bataryadan %20’ye kadar hover. Freestyle bunun yaklaşık yarısını verir.'), get: (s) => s.hover_time_s, format: clock, better: 1, eps: 0.01 },
  { id: 'speed', label: L('Top speed', 'En yüksek hız'), short: L('Top speed', 'Hız'), hint: L('Level flight, full throttle, no wind.', 'Düz uçuş, tam gaz, rüzgârsız.'), get: (s) => s.max_speed_kmh, format: speed, better: 1, eps: 0.01 },
  { id: 'roll', label: L('Roll acceleration', 'Roll ivmesi'), short: L('Roll', 'Roll'), hint: L('How hard the motors can throw it into a roll, in degrees per second squared.', 'Motorların onu ne kadar sert roll’a atabildiği, derece/saniye kare.'), get: (s) => s.roll_accel_dps2, format: (v) => `${int(v / 1000)}k °/s²`, better: 1, eps: 0.01 },
  { id: 'price', label: L('Price', 'Fiyat'), short: L('Price', 'Fiyat'), hint: L('What the parts would cost in a shop.', 'Parçaların dükkândaki yaklaşık fiyatı.'), get: (s) => s.price_usd, format: money, better: -1, eps: 0.001 },
];

const sign = (d: number) => (d < 0 ? '−' : '+');
/** "+12 g" in green or red, nothing when it does not matter. */
export function Delta({ now, was, def, same = null }: { now: number; was: number; def: Pick<StatDef, 'format' | 'better' | 'eps'>; /** Shown when nothing changed */ same?: ComponentChildren }) {
  const d = now - was;
  if (!Number.isFinite(d) || Math.abs(d) <= Math.abs(was) * def.eps) return <>{same}</>;
  const text = def.format(Math.abs(d)).replace(/ : 1$/, '');
  return !/[1-9]/.test(text) ? <>{same}</> : <span class={`g-delta ${def.better === 0 ? '' : d * def.better > 0 ? 'good' : 'bad'}`}>{sign(d)}{text}</span>;
}

/** One scale per number. Every drone in the garage is a line on it, the needle is this one: that tells more than the number alone. */
export function FleetScales({ drone, fleet }: { drone: DroneConfig; fleet: DroneConfig[] }) {
  const mine = statsOf(drone), all = fleet.map(statsOf).filter((s) => s !== null);
  return (
    <dl class="g-fleet">
      {STATS.map((d) => {
        const v = mine ? d.get(mine) : NaN, list = all.map(d.get).concat(mine ? [v] : []).filter((x) => x > 0), lo = Math.log(Math.min(...list) * 0.94), hi = Math.log(Math.max(...list) * 1.06), pos = (x: number) => `${((Math.log(x) - lo) / (hi - lo || 1) * 100).toFixed(2)}%`;
        return (
          <div key={d.id} title={t(d.hint)}>
            <dt>{t(d.label)}</dt><dd>{mine ? d.format(v) : '–'}</dd>
            <div class="g-ruler" aria-hidden="true">{list.length > 1 && all.map((s, i) => <i key={i} style={{ left: pos(d.get(s)) }} />)}{mine && v > 0 && <b style={{ '--x': pos(v) } as CSSProperties} />}</div>
          </div>
        );
      })}
    </dl>
  );
}

/** Live numbers under the drone while it is being built. */
export function StatStrip({ drone, against }: { drone: DroneConfig; against: DroneConfig | null }) {
  const now = statsOf(drone), was = against ? statsOf(against) : null;
  return (
    <dl class="g-strip">
      {STATS.map((d) => (
        <div key={d.id} title={t(d.hint)}><dt>{t(d.short)}</dt><dd>{now ? d.format(d.get(now)) : '–'}</dd>{now && was ? <Delta now={d.get(now)} was={d.get(was)} def={d} /> : null}</div>
      ))}
    </dl>
  );
}

const X = { min: 0, max: 100, unit: '%', ticks: [0, 25, 50, 75, 100] };
const nice = (v: number) => { const m = 10 ** Math.floor(Math.log10(v || 1)), f = v / m; return (f <= 1.2 ? 1.2 : f <= 1.6 ? 1.6 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 3 ? 3 : f <= 4 ? 4 : f <= 5 ? 5 : f <= 6 ? 6 : f <= 8 ? 8 : 10) * m; };
/** Thrust, current and efficiency of one motor over the throttle, the previous choice dashed behind it. */
export function ThrustStand({ drone, against }: { drone: DroneConfig; against: DroneConfig | null }) {
  const now = curveOf(drone), was = against ? curveOf(against) : null, stats = statsOf(drone), hover = stats ? stats.hover_throttle * 100 : undefined;
  const plots = useMemo(() => {
    if (!now) return null;
    const make = (get: (b: BenchPoint) => number, color: string) => {
      const y = now.map(get), old = was?.map(get), top = nice(Math.max(...y, ...(old ?? []).map((v) => v * 0.98)) * 1.04), x = now.map((b) => b.throttle * 100);
      const series: GraphSeries[] = [...(old ? [{ name: t(L('Before', 'Önce')), color: '--g5', y: old, x, dash: [5, 4], width: 1.5 }] : []), { name: t(L('Now', 'Şimdi')), color, y, x, width: 2.25 }];
      return { series, y: { min: 0, max: top } };
    };
    return [
      { title: L('Thrust per motor', 'Motor başına itki'), unit: 'g', ...make((b) => b.thrust_g, '--yellow') },
      { title: L('Current per motor', 'Motor başına akım'), unit: 'A', ...make((b) => b.current_a, '--red') },
      { title: L('Efficiency', 'Verim'), unit: 'g/W', ...make((b) => (b.throttle < 0.04 ? NaN : b.efficiency_g_w), '--green') },
    ];
  }, [now, was, lang.value]);
  const full = now?.[now.length - 1], fullWas = was?.[was.length - 1];
  return (
    <section class="g-stand" aria-label={t(L('Thrust stand', 'İtki standı'))}>
      {plots ? plots.map((p, i) => (
        <figure key={p.title.en}>
          <figcaption><span>{t(p.title)}</span></figcaption>
          <Graph label={t(p.title)} series={p.series} x={X} y={{ ...p.y, unit: p.unit }} legend={false} markers={hover !== undefined ? [{ x: hover, color: '--g4', ...(i === 0 ? { label: t(L('hover', 'hover')) } : {}) }] : undefined} />
        </figure>
      )) : complete(drone) ? <p class="g-wait">{t(L('The thrust stand is spinning up', 'İtki standı hızlanıyor'))}</p>
        : <p class="g-none">{t(L('Replace the unknown part first, then the stand can measure.', 'Önce bilinmeyen parçayı değiştir, sonra stand ölçebilir.'))}</p>}
      {full && <p class="g-stand-full">{t(L('Full throttle: {g} g at {a} A and {r} rpm per motor, the pack drops to {v} V.', 'Tam gaz: motor başına {g} g, {a} A ve {r} devir/dk, batarya {v} V’a iner.'), { g: Math.round(full.thrust_g), a: num(full.current_a), r: int(full.rpm), v: num(full.vbat) })}{fullWas && Math.abs(fullWas.thrust_g - full.thrust_g) > full.thrust_g * 0.004 ? ` ${t(L('Before: {g} g.', 'Önce: {g} g.'), { g: Math.round(fullWas.thrust_g) })}` : ''}</p>}
    </section>
  );
}
