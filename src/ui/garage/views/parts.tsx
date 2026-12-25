// Parts of one kind as a table against the fitted part: click a row and it is on the drone.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { L, lang, t } from '../../../core/i18n';
import type { DroneConfig, L10n } from '../../../core/types';
import { checkCompatibility, hasPart, part, SPECS, toSimParams, type AntennaSpec, type BatterySpec, type CameraSpec, type EscSpec, type FcSpec, type FrameSpec, type MotorSpec, type PartSpec, type PropSpec, type ReceiverSpec, type VtxSpec } from '../../../drone';
import { units } from '../../../core/store';
import { Icon, List, Specs, Tag, Toggle } from '../../kit';
import { int, weight } from '../../lib/format';
import { issueKey } from '../lib/fix';
import { num, sheet } from '../lib/num';
import { edit, forgetPulls, pullOf } from '../state';
import { Delta, money } from './stats';

export type Kind = PartSpec['kind'];
export const KINDS: { id: Kind; label: L10n; one: L10n }[] = [
  { id: 'frame', label: L('Frame', 'Gövde'), one: L('Frame', 'Gövde') }, { id: 'motor', label: L('Motors', 'Motorlar'), one: L('Motors', 'Motorlar') }, { id: 'prop', label: L('Props', 'Pervaneler'), one: L('Props', 'Pervaneler') }, { id: 'battery', label: L('Battery', 'Batarya'), one: L('Battery', 'Batarya') },
  { id: 'esc', label: L('ESC', 'ESC'), one: L('ESC', 'ESC') }, { id: 'fc', label: L('Flight controller', 'Uçuş kontrolcüsü'), one: L('FC', 'FC') }, { id: 'camera', label: L('Camera', 'Kamera'), one: L('Camera', 'Kamera') }, { id: 'vtx', label: L('Video transmitter', 'Görüntü vericisi'), one: L('VTX', 'VTX') },
  { id: 'antenna', label: L('Antenna', 'Anten'), one: L('Antenna', 'Anten') }, { id: 'receiver', label: L('Receiver', 'Alıcı'), one: L('Receiver', 'Alıcı') }, { id: 'extra', label: L('Extras', 'Ekstralar'), one: L('Extras', 'Ekstralar') },
];
const nf = (v: number, d = 0) => (d ? num(v, d) : int(v));
const SYSTEM: Record<string, L10n> = { analog: L('Analog', 'Analog'), digital: L('Digital HD', 'Dijital HD'), digital_pro: L('Digital Pro', 'Dijital Pro') };
const LAYOUT: Record<string, L10n> = { truex: L('True X', 'True X'), deadcat: L('Deadcat', 'Deadcat'), squashedx: L('Squashed X', 'Squashed X'), stretchedx: L('Stretched X', 'Stretched X'), hx: L('Hybrid X', 'Hybrid X'), whoop: L('Whoop', 'Whoop'), cinewhoop: L('Cinewhoop', 'Cinewhoop'), boxprop: L('Box', 'Kutu') };
const inch = (v: number) => (v < 2 ? `${Math.round(v * 25.4)} mm` : `${nf(+v.toFixed(1), v % 1 ? 1 : 0)}"`);
const cells = ([a, b]: [number, number]) => (a === b ? `${a}S` : `${a}-${b}S`);
const CHEM = { lipo: 'LiPo', lihv: 'LiHV', liion: 'Li-ion' };

/** The few facts somebody reads before the price. */
export function facts(p: PartSpec): string[] {
  switch (p.kind) {
    case 'frame': return [inch(p.prop_max_in), t(LAYOUT[p.layout] ?? L(p.layout, p.layout)), `${Math.round(p.wheelbase_mm)} mm`];
    case 'motor': return [p.stator, `${p.kv} KV`, cells(p.cells)];
    case 'prop': return [`${inch(p.diameter_in)} x ${nf(p.pitch_in, 1)}`, t(L('{n} blades', '{n} kanat'), { n: p.blades })];
    case 'battery': return [`${p.cells}S`, `${p.capacity_mah} mAh`, p.chem === 'liion' ? CHEM.liion : `${p.c_rating}C${p.chem === 'lihv' ? ' HV' : ''}`];
    case 'esc': return [`${p.i_max_a} A`, cells(p.cells), `${sheet(String(p.stack_mm))} mm`, `${p.pwm_khz} kHz`];
    case 'fc': return [p.gyro, `${sheet(String(p.looptime_khz))} kHz`, `${sheet(String(p.stack_mm))} mm`];
    case 'camera': return [t(SYSTEM[p.feed]), `${sheet(String(p.size_mm))} mm`, p.aspect];
    case 'vtx': return [t(SYSTEM[p.system]), `${p.power_mw} mW`];
    case 'antenna': return [];
    case 'receiver': return [p.protocol, `${p.rate_hz} Hz`];
    default: return [];
  }
}
interface Facet { label: L10n; of: (p: PartSpec) => string; name?: (v: string) => string }
export const FACET: Partial<Record<Kind, Facet>> = {
  frame: { label: L('Prop size', 'Pervane ölçüsü'), of: (p) => { const f = p as FrameSpec, d = f.prop_max_in; return d < 2.2 && f.guards ? 'whoop' : d < 4.5 ? '3' : d < 5.6 ? '5' : '7'; }, name: (v) => ({ whoop: 'Whoop', 3: '2-4"', 5: '5"', 7: '6-10"' })[v] ?? v },
  motor: { label: L('Stator', 'Stator'), of: (p) => { const d = parseInt((p as MotorSpec).stator.slice(0, 2), 10); return d < 12 ? 'a' : d < 21 ? 'b' : d < 25 ? 'c' : 'd'; }, name: (v) => ({ a: '07-11', b: '12-20', c: '22-24', d: '25-31' })[v] ?? v },
  prop: { label: L('Size', 'Ölçü'), of: (p) => { const d = (p as PropSpec).diameter_in; return d < 2.2 ? 'w' : d < 4.6 ? '3' : d < 5.6 ? '5' : '7'; }, name: (v) => ({ w: 'Whoop', 3: '2-4"', 5: '5"', 7: '6-10"' })[v] ?? v },
  battery: { label: L('Cells', 'Hücre'), of: (p) => { const n = (p as BatterySpec).cells; return n <= 2 ? '1-2S' : n <= 4 ? '3-4S' : n <= 6 ? '5-6S' : '8S'; } },
  esc: { label: L('Current', 'Akım'), of: (p) => { const a = (p as EscSpec).i_max_a; return a <= 25 ? '5-25 A' : a <= 55 ? '35-55 A' : '60+ A'; } },
  camera: { label: L('System', 'Sistem'), of: (p) => (p as CameraSpec).feed, name: (v) => t(SYSTEM[v]) },
  vtx: { label: L('System', 'Sistem'), of: (p) => (p as VtxSpec).system, name: (v) => t(SYSTEM[v]) },
};

/** The middle column: what this kind of part is chosen by. */
interface Column { label: L10n; get: (p: PartSpec) => number; format: (v: number) => string; better: -1 | 0 | 1; hint: L10n }
const KEY: Partial<Record<Kind, Column>> = {
  frame: { label: L('Toughness', 'Dayanım'), get: (p) => (p as FrameSpec).toughness * 100, format: (v) => `${Math.round(v)}`, better: 1, hint: L('How much crash the arms take. 100 is a normal five inch.', 'Kolların ne kadar çarpışma kaldırdığı. 100 normal bir beş inçtir.') },
  fc: { label: L('Gyro noise', 'Gyro gürültüsü'), get: (p) => (p as FcSpec).gyro_noise_dps, format: (v) => `${nf(v, 2)}°/s`, better: -1, hint: L('Noise of the sensor itself.', 'Sensörün kendi gürültüsü.') },
  camera: { label: L('Latency', 'Gecikme'), get: (p) => (p as CameraSpec).latency_ms, format: (v) => `${Math.round(v)} ms`, better: -1, hint: L('From the lens to the transmitter.', 'Lensten vericiye.') },
  vtx: { label: L('Range', 'Menzil'), get: (p) => (p as VtxSpec).range_m, format: (v) => (v >= 1000 ? `${nf(v / 1000, 1)} km` : `${Math.round(v)} m`), better: 1, hint: L('Clear line of sight.', 'Açık görüş hattında.') },
  antenna: { label: L('Gain', 'Kazanç'), get: (p) => (p as AntennaSpec).gain_dbi, format: (v) => `${nf(v, 1)} dBi`, better: 0, hint: L('More reaches further in one plane and less when you roll.', 'Fazlası tek düzlemde daha uzağa, roll sırasında daha aza ulaşır.') },
  receiver: { label: L('Latency', 'Gecikme'), get: (p) => (p as ReceiverSpec).latency_ms, format: (v) => `${nf(v, 1)} ms`, better: -1, hint: L('Age of your stick when it arrives.', 'Stick hareketinin ulaştığındaki yaşı.') },
};
const THRUST: Column = { label: L('Thrust', 'İtki'), get: () => NaN, format: (v) => weight(v), better: 1, hint: L('All four motors at full throttle, on this drone and its battery.', 'Dört motor tam gazda, bu setup ve bataryasıyla.') };
const PULLS = new Set<Kind>(['motor', 'prop', 'battery', 'esc', 'frame']);
const fmtWeight = (v: number) => (units.value === 'imperial' ? `${nf(v / 28.35, v < 28 ? 2 : 1)} oz` : v < 10 && v % 1 ? `${nf(v, 1)} g` : `${int(v)} g`);

/** Mass of a part on this drone: motors come in fours. */
export const massOf = (p: PartSpec) => p.mass_g * (p.kind === 'motor' || p.kind === 'prop' ? 4 : 1);
export const costOf = (p: PartSpec) => p.price_usd * (p.kind === 'motor' ? 4 : 1);
export const swap = (d: DroneConfig, kind: Kind, id: string): DroneConfig => (kind === 'extra'
  ? { ...d, parts: { ...d.parts, extras: d.parts.extras.includes(id) ? d.parts.extras.filter((x) => x !== id) : [...d.parts.extras, id] } }
  : { ...d, parts: { ...d.parts, [kind]: id } });

type Sort = 'fit' | 'mass' | 'key' | 'price';
interface Row { id: string; p: PartSpec; fits: boolean; why?: L10n; thrust: number | null }

export function PartList({ drone, kind }: { drone: DroneConfig; kind: Kind }) {
  const [sort, setSort] = useState<{ by: Sort; dir: 1 | -1 }>({ by: 'fit', dir: 1 });
  const [facet, setFacet] = useState<string | null>(null), [only, setOnly] = useState(true);
  useEffect(() => { setFacet(null); setSort({ by: 'fit', dir: 1 }); return forgetPulls; }, [kind]);
  const extra = kind === 'extra', fittedId = extra ? undefined : drone.parts[kind], fitted = fittedId && hasPart(fittedId) ? part<PartSpec>(fittedId) : undefined;
  const key = PULLS.has(kind) && kind !== 'frame' ? THRUST : KEY[kind];

  // Every candidate is tried on this very drone: does it fit, what does it pull.
  const rows = useMemo<Row[]>(() => {
    const list = SPECS.filter((p) => p.kind === kind), now = new Set((() => { try { return checkCompatibility(drone).filter((i) => i.level === 'error').map(issueKey); } catch { return []; } })());
    return list.map((p) => {
      try {
        const found = checkCompatibility(extra && drone.parts.extras.includes(p.id) ? drone : swap(drone, kind, p.id)), bad = found.find((i) => i.level === 'error' && !(now.has(issueKey(i)) && !concerns(kind, issueKey(i))));
        // It can be flown, but nobody should learn that only after fitting it.
        return { id: p.id, p, fits: !bad, why: (bad ?? found.find((i) => i.level === 'warn' && concerns(kind, issueKey(i))))?.text, thrust: null };
      }
      catch { return { id: p.id, p, fits: false, thrust: null }; }
    });
  }, [drone.parts, drone.battery_mount, drone.battery_offset_mm, kind]);
  const pullFor = (id: string) => { if (key !== THRUST) return null; try { return pullOf(toSimParams(id === fittedId ? drone : swap(drone, kind, id))); } catch { return null; } };

  const f = FACET[kind], values = f ? [...new Set(rows.map((r) => f.of(r.p)))] : [], home = f && fitted ? f.of(fitted) : null, shownFacet = facet ?? (only ? null : home);
  let list = rows.filter((r) => (!only || r.fits || r.id === fittedId || (extra && drone.parts.extras.includes(r.id))) && (!f || !shownFacet || shownFacet === '*' || f.of(r.p) === shownFacet));
  const thrust = new Map(list.map((r) => [r.id, r.fits || r.id === fittedId ? pullFor(r.id)?.thrust_g ?? null : null]));
  const keyOf = (r: Row) => (key === THRUST ? (thrust.get(r.id) ?? NaN) * 4 : key?.get(r.p) ?? NaN);
  const by: Record<Sort, (r: Row) => number> = { fit: (r) => (fitted ? near(r.p, fitted) : 0), mass: (r) => massOf(r.p), key: (r) => { const v = keyOf(r); return Number.isFinite(v) ? v : -1; }, price: (r) => costOf(r.p) };
  list = [...list].sort((a, b) => (sort.by === 'fit' && fitted ? (sizeOf(a.p) - sizeOf(b.p)) : (by[sort.by](a) - by[sort.by](b)) * sort.dir) || a.p.name.localeCompare(b.p.name));
  const hidden = rows.filter((r) => !r.fits && r.id !== fittedId).length;
  const base = fitted ? { mass: massOf(fitted), price: costOf(fitted), key: fittedId ? (key === THRUST ? (pullFor(fittedId)?.thrust_g ?? NaN) * 4 : key?.get(fitted) ?? NaN) : NaN } : null;

  const head = (id: Sort, label: string, hint?: string) => (
    <button type="button" class="g-th" title={hint} aria-pressed={sort.by === id} onClick={() => setSort((s) => (s.by !== id ? { by: id, dir: id === 'key' && (key?.better ?? 1) > 0 ? -1 : 1 } : s.dir === (id === 'key' && (key?.better ?? 1) > 0 ? -1 : 1) ? { by: id, dir: (s.dir * -1) as 1 | -1 } : { by: 'fit', dir: 1 }))}>
      {label}{sort.by === id && <Icon name="down" size={0.8} class={sort.dir > 0 ? 'up' : ''} />}
    </button>
  );
  return (
    <section class="g-parts" aria-label={t(KINDS.find((k) => k.id === kind)!.label)}>
      {(values.length > 1 || hidden > 0) && (
        <div class="g-filter">
          {f && values.length > 1 && <div class="g-chips" role="group" aria-label={t(f.label)}>{values.map((v) => <button key={v} type="button" aria-pressed={shownFacet === v} onClick={() => setFacet(shownFacet === v ? '*' : v)}>{f.name ? f.name(v) : v}</button>)}</div>}
          {hidden > 0 && <Toggle label={t(L('Only what fits', 'Sadece uyanlar'))} value={only} onChange={(v) => { setOnly(v); setFacet(null); }} />}
        </div>
      )}
      <div class={`g-thead ${key ? '' : 'two'}`}><span>{t(extra ? L('Add or remove', 'Ekle veya çıkar') : L('Compared with what is fitted', 'Takılı parçaya göre'))}</span>{head('mass', t(L('Weight', 'Ağırlık')))}{key && head('key', t(key.label), t(key.hint))}{head('price', t(L('Price', 'Fiyat')))}</div>
      <List class="g-rows" label={t(KINDS.find((k) => k.id === kind)!.label)} items={list} value={fittedId} onChange={(id) => edit((d) => swap(d, kind, id), extra ? undefined : `part-${kind}`)}
        render={({ p, fits, why }) => {
          const on = extra ? drone.parts.extras.includes(p.id) : p.id === fittedId, v = keyOf({ id: p.id, p, fits, thrust: null });
          return (
            <>
              <div class={`g-row ${key ? '' : 'two'} ${on ? 'on' : ''}`}>
                <div class="g-row-name"><b>{on && <Icon name="check" size={1} />}{p.name}</b><span>{[p.brand, ...facts(p)].map((x) => <i key={x}>{x}</i>)}</span></div>
                <span class="g-cell">{base && !on ? <Delta now={massOf(p)} was={base.mass} def={{ format: fmtWeight, better: -1, eps: 0 }} same={same} /> : fmtWeight(massOf(p))}</span>
                {key && <span class="g-cell">{!Number.isFinite(v) ? (fits ? <span class="g-dots" /> : '') : base && !on ? <Delta now={v} was={base.key} def={{ format: key.format, better: key.better, eps: 0.002 }} same={same} /> : key.format(v)}</span>}
                <span class="g-cell">{base && !on ? <Delta now={costOf(p)} was={base.price} def={{ format: money, better: -1, eps: 0 }} same={same} /> : money(costOf(p))}</span>
              </div>
              {extra && <p class="g-says">{t(p.blurb)}</p>}
              {why && (!fits || !on) && <p class={`g-why ${fits ? 'warn' : ''}`}><Icon name="warning" size={0.95} />{t(why)}</p>}
              {on && !extra && <div class="g-more"><p>{t(p.blurb)}</p><Specs rows={p.specs.map(([k, val]) => [t(k), sheet(val)])} /></div>}
            </>
          );
        }} />
      {list.length === 0 && <p class="g-none">{t(L('Nothing in this size. Pick another filter.', 'Bu ölçüde parça yok. Başka bir filtre seç.'))}</p>}
      {extra && <p class="g-none">{t(L('Every extra costs weight and drag.', 'Her ekstra ağırlık ve sürükleme demek.'))} {drone.parts.extras.length ? <Tag>{t(L('{n} on board', '{n} tane takılı'), { n: drone.parts.extras.length })}</Tag> : null}</p>}
    </section>
  );
}
const same = <span class="g-same">=</span>;
/** Problems that a part of this kind could be blamed for. Others were there before and say nothing about the candidate. */
const BLAME: Partial<Record<Kind, RegExp>> = {
  frame: /props|disc|bolt|holes|plates|top plate|frame/i, motor: /motor|bolt|thrust|A per motor/i, prop: /props|disc|per motor|thrust/i, battery: /S |#S|battery|thrust|pack/i, esc: /ESC|all-in-one/, fc: /flight controller|FC|all-in-one/, camera: /camera/i, vtx: /camera and video|VTX/i, extra: /action camera|top plate/i,
};
const concerns = (kind: Kind, key: string) => BLAME[kind]?.test(key) ?? false;
const near = (a: PartSpec, b: PartSpec) => Math.abs(Math.log((a.mass_g + 0.5) / (b.mass_g + 0.5)));
/** Natural order of a kind: small to large. */
function sizeOf(p: PartSpec): number {
  switch (p.kind) {
    case 'frame': return p.prop_max_in * 1000 + p.mass_g / 100;
    case 'motor': return parseFloat(p.stator) * 10 + p.kv / 1e5;
    case 'prop': return p.diameter_in * 100 + p.pitch_in;
    case 'battery': return p.cells * 1e5 + p.capacity_mah;
    case 'esc': return p.i_max_a * 100 + p.cells[1];
    case 'vtx': return p.power_mw;
    default: return p.price_usd;
  }
}
