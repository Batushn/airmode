import { useMemo } from 'preact/hooks';
import { AXES, duration, type Channel, type MarkerKind } from '../../core/analysis/log';
import { L, t } from '../../core/i18n';
import type { L10n } from '../../core/types';
import { Button, IconButton } from '../kit';
import { COLOR, number, type Samples } from './plot';
import { Stack, clampView, type Pane, type StackMarker, type Trace } from './stack';
import { axis, cursor, extraPanes, hiddenTraces, view, type Entry, type Match } from './state';

export const AXIS_NAME: L10n[] = [L('Roll', 'Roll'), L('Pitch', 'Pitch'), L('Yaw', 'Yaw')];
export const clock = (v: number, span: number): string => {
  const digits = span < 0.05 ? 4 : span < 0.5 ? 3 : span < 5 ? 2 : span < 20 ? 1 : 0;
  const f = 10 ** digits;
  const r = Math.round(Math.max(0, v) * f) / f;
  const m = Math.floor(r / 60);
  return `${m}:${(r - m * 60).toFixed(digits).padStart(digits ? digits + 3 : 2, '0')}`;
};

const KIND: Partial<Record<MarkerKind, L10n>> = { crash: L('Crash', 'Çarpma'), chop: L('Throttle chop', 'Gaz kesme'), arm: L('Armed', 'Arm edildi') };

type PaneId = 'gyro' | 'pid' | 'motors' | 'throttle' | 'rpm' | 'battery' | 'current';
const OPTIONAL: { id: PaneId; label: L10n; on: boolean }[] = [
  { id: 'pid', label: L('PID terms', 'PID terimleri'), on: true }, { id: 'motors', label: L('Motors', 'Motorlar'), on: true }, { id: 'throttle', label: L('Throttle', 'Gaz'), on: true },
  { id: 'rpm', label: L('RPM', 'Devir'), on: false }, { id: 'battery', label: L('Voltage', 'Voltaj'), on: false }, { id: 'current', label: L('Current', 'Akım'), on: false },
];
const isOn = (id: PaneId): boolean => OPTIONAL.find((o) => o.id === id)!.on !== extraPanes.value.has(id);

export function Traces({ a, b, match }: { a: Entry; b: Entry | null; match: Match | null }) {
  const ax = axis.value;
  const chosen = extraPanes.value;
  const panes = useMemo(() => {
    const { ch, hz } = a.log;
    const name = AXES[ax];
    const s = (c: Channel, id: string, label: string, color: string, o: Partial<Trace> = {}): Trace[] => (ch[c] ? [{ id, label, color, data: ch[c], rate: hz, ...o }] : []);
    const out: Pane[] = [];
    const ghost: Trace[] = b && match && match.same && b.log.ch[`gyro_${name}`] ? [{ id: 'b', label: b.log.name, color: COLOR.b, data: b.log.ch[`gyro_${name}`]!, rate: b.log.hz, x0: match.offset, back: true }] : [];
    out.push({
      id: 'gyro', title: `${t(AXIS_NAME[ax])}`, unit: t(L('deg/s', 'derece/sn')), scale: 'sym', weight: 1.7, digits: 0,
      traces: [...s(`gyro_raw_${name}`, 'raw', t(L('Raw gyro', 'Ham gyro')), COLOR.raw, { dim: true }), ...s(`sp_${name}`, 'sp', t(L('Setpoint', 'Setpoint')), COLOR.target), ...s(`gyro_${name}`, 'gyro', t(L('Gyro', 'Gyro')), COLOR.a), ...ghost],
    });
    if (isOn('pid')) out.push({ id: 'pid', title: t(L('PID terms', 'PID terimleri')), unit: '', scale: 'sym', weight: 1.3, digits: 0, traces: [...s(`p_${name}`, 'p', 'P', COLOR.four[0]), ...s(`i_${name}`, 'i', 'I', COLOR.four[1]), ...s(`d_${name}` as Channel, 'd', 'D', COLOR.four[2]), ...s(`f_${name}`, 'f', 'F', COLOR.four[3])] });
    const four = (p: 'm' | 'rpm'): Trace[] => [0, 1, 2, 3].flatMap((m) => s(`${p}${m}` as Channel, String(m), `M${m + 1}`, COLOR.four[m]));
    if (isOn('motors')) out.push({ id: 'motors', title: t(L('Motors', 'Motorlar')), unit: '%', scale: 'fixed', range: [0, 1], gain: 100, digits: 0, traces: four('m') });
    if (isOn('rpm') && ch.rpm0) out.push({ id: 'rpm', title: t(L('RPM', 'Devir')), unit: '× 1000', scale: 'zero', gain: 1e-3, digits: 1, traces: four('rpm') });
    if (isOn('throttle')) out.push({ id: 'throttle', title: t(L('Throttle', 'Gaz')), unit: '%', scale: 'fixed', range: [0, 1], gain: 100, digits: 0, weight: 0.7, traces: s('throttle', 't', t(L('Throttle', 'Gaz')), COLOR.target) });
    if (isOn('battery') && ch.vbat) out.push({ id: 'battery', title: t(L('Voltage', 'Voltaj')), unit: 'V', scale: 'auto', digits: 2, weight: 0.7, traces: s('vbat', 'v', t(L('Pack', 'Batarya')), COLOR.target) });
    if (isOn('current') && ch.ibat) out.push({ id: 'current', title: t(L('Current', 'Akım')), unit: 'A', scale: 'zero', digits: 0, weight: 0.7, traces: s('ibat', 'a', t(L('Pack', 'Batarya')), COLOR.target) });
    return out.filter((p) => p.traces.length);
  }, [a, b, match, ax, chosen, t(L('en', 'tr'))]);
  const markers = useMemo<StackMarker[]>(() => a.markers.map((m) => ({ x: m.t, kind: m.kind, label: m.label ?? KIND[m.kind] })), [a]);
  const whole: [number, number] = [0, duration(a.log)];
  const zoom = (k: number): void => { const [x, y] = view.value; const c = cursor.value ?? (x + y) / 2; view.value = clampView([c - (c - x) * k, c + (y - c) * k], whole, 0.02); };
  const flip = (id: PaneId): void => { const n = new Set(extraPanes.value); if (n.has(id)) n.delete(id); else n.add(id); extraPanes.value = n; };
  const important = markers.filter((m) => m.kind !== 'chop' && m.kind !== 'arm');
  const jump = (dir: 1 | -1): void => {
    const [x, y] = view.value;
    const c = (x + y) / 2;
    const span = Math.min(y - x, 2);
    const next = dir > 0 ? important.find((m) => m.x > c + 0.02) : [...important].reverse().find((m) => m.x < c - 0.02);
    if (next) { view.value = clampView([next.x - span / 2, next.x + span / 2], whole, 0.02); cursor.value = next.x; }
  };
  return (
    <section class="k-card bb-traces" data-hit>
      <div class="bb-tools">
        <span class="t-small t-muted">{t(L('Rows', 'Satırlar'))}</span>
        {OPTIONAL.map((o) => <button key={o.id} type="button" class="bb-chip" aria-pressed={isOn(o.id)} disabled={(o.id === 'rpm' && !a.log.ch.rpm0) || (o.id === 'battery' && !a.log.ch.vbat) || (o.id === 'current' && !a.log.ch.ibat)} onClick={() => flip(o.id)}>{t(o.label)}</button>)}
        <span class="bb-grow" />
        {b && match && <span class="t-small t-muted">{match.same ? t(L('Same flight, moved by {s} s', 'Aynı uçuş, {s} s kaydırıldı'), { s: number(match.offset, 2) }) : t(L('Two different flights: compare them in the other tabs', 'İki farklı uçuş: diğer sekmelerde karşılaştır'))}</span>}
        {important.length > 0 && <><IconButton size="s" icon="back" label={t(L('Previous event', 'Önceki olay'))} onClick={() => jump(-1)} /><IconButton size="s" icon="next" label={t(L('Next event', 'Sonraki olay'))} onClick={() => jump(1)} /></>}
        <IconButton size="s" icon="minus" label={t(L('Zoom out', 'Uzaklaş'))} onClick={() => zoom(1.6)} />
        <IconButton size="s" icon="plus" label={t(L('Zoom in', 'Yakınlaş'))} onClick={() => zoom(0.6)} />
        <Button size="s" variant="ghost" onClick={() => { view.value = whole; }}>{t(L('Whole log', 'Tüm log'))}</Button>
      </div>
      <Stack panes={panes} domain={whole} view={view} cursor={cursor} markers={markers} hidden={hiddenTraces} formatX={clock} label={t(L('Flight traces over time', 'Zamana göre uçuş eğrileri'))} />
    </section>
  );
}

export const throttleOf = (e: Entry): Samples | null => (e.log.ch.throttle ? { data: e.log.ch.throttle, rate: e.log.hz } : null);
