// Blackbox analyser: traces, noise, step response, tuning advice and the comparison with a real quad.
//   <Blackbox/>      the whole screen (route 'blackbox')
//   <BlackboxView/>  only the content, for a panel that brings its own frame; <BlackboxActions/> are the buttons that belong to it
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { L, lang, t } from '../../core/i18n';
import { duration } from '../../core/analysis/log';
import { go } from '../../core/store';
import type { L10n } from '../../core/types';
import { app } from '../../core/app';
import { Button, Dialog, EmptyState, IconButton, Progress, SegmentedControl, Select, Tabs, TextField } from '../kit';
import { date } from '../lib/format';
import { Screen } from '../shell';
import { Frequency } from './frequency';
import { Real } from './real';
import { Overview, type StackMarker } from './stack';
import { aId, axis, bId, busy, capture, deleteLog, entries, entry, exportCsv, importFiles, loadIndex, openLog, part, saveLog, savedLogs, select, tab, useAlign, useReport, view, wholeOf, type Entry, type Tab } from './state';
import { Step } from './step';
import { AXIS_NAME, clock, throttleOf, Traces } from './traces';
import { Tuning } from './tuning';

export { addLog, aId, bId, capture, importFiles, select, tab } from './state';

const TABS: { id: Tab; label: L10n }[] = [
  { id: 'traces', label: L('Traces', 'Eğriler') }, { id: 'step', label: L('Step response', 'Adım cevabı') }, { id: 'frequency', label: L('Noise', 'Gürültü') },
  { id: 'tuning', label: L('Tuning', 'Ayar') }, { id: 'real', label: L('Real quad', 'Gerçek drone') },
];

let picker: HTMLInputElement | null = null;
const pick = (): void => picker?.click();

export function Blackbox() {
  useEffect(() => { app?.showroom?.(null, 'hidden'); }, []);
  return <Screen title={L('Blackbox', 'Blackbox')} class="bb-screen" actions={<BlackboxActions />}><BlackboxView /></Screen>;
}

export function BlackboxActions() {
  const a = entry(aId.value);
  const [shelf, setShelf] = useState(false);
  return (
    <>
      <Button size="s" icon="upload" onClick={pick}>{t(L('Open CSV', 'CSV aç'))}</Button>
      <Button size="s" icon="data" disabled={!a || busy.value !== null} onClick={() => a && void exportCsv(a)}>{t(L('Export CSV', 'CSV kaydet'))}</Button>
      <Button size="s" icon="replay" disabled={!a && !savedLogs.value.length} onClick={() => setShelf(true)}>{t(L('Saved logs', 'Kayıtlı loglar'))}</Button>
      <input ref={(x) => { picker = x; }} type="file" accept=".csv,.txt,.bbl,.bfl" multiple hidden onChange={(e) => { void importFiles([...(e.currentTarget.files ?? [])]); e.currentTarget.value = ''; }} />
      {shelf && <Shelf a={a} onClose={() => setShelf(false)} />}
    </>
  );
}

function Shelf({ a, onClose }: { a: Entry | null; onClose: () => void }) {
  const [name, setName] = useState(a ? `${a.drone?.name ?? a.log.name}` : '');
  const save = (): void => { if (a) void saveLog(a, name.trim() || a.log.name); };
  return (
    <Dialog open onClose={onClose} size="m" title={t(L('Saved logs', 'Kayıtlı loglar'))}>
      {a && !a.saved && <div class="bb-save"><TextField label={t(L('Keep the open log as', 'Açık logu şu adla sakla'))} value={name} onChange={setName} onEnter={save} maxLength={40} /><Button variant="primary" onClick={save}>{t(L('Save log', 'Logu kaydet'))}</Button></div>}
      <ul class="bb-shelf">
        {savedLogs.value.map((x) => (
          <li key={x.id}>
            <span><b>{x.name}</b><small>{date(x.created)}, {Math.round(x.seconds)} s{x.source === 'csv' ? `, ${t(L('real quad', 'gerçek drone'))}` : x.drone ? `, ${x.drone.name}` : ''}</small></span>
            <Button size="s" disabled={x.id === aId.value} onClick={() => void openLog(x.id).then((e) => { if (e) { select(e.log.id); onClose(); } })}>{t(L('Open', 'Aç'))}</Button>
            <Button size="s" variant="ghost" disabled={x.id === aId.value} onClick={() => void openLog(x.id).then((e) => { if (e) { bId.value = e.log.id; onClose(); } })}>{t(L('Compare', 'Karşılaştır'))}</Button>
            <IconButton size="s" icon="trash" label={t(L('Delete log', 'Logu sil'))} onClick={() => void deleteLog(x.id)} />
          </li>
        ))}
        {!savedLogs.value.length && <li class="t-muted">{t(L('No log saved yet. Up to 8 are kept.', 'Henüz kayıtlı log yok. En fazla 8 tane saklanır.'))}</li>}
      </ul>
    </Dialog>
  );
}

export function BlackboxView() {
  const [ready, setReady] = useState(false);
  const [over, setOver] = useState(false);
  useEffect(() => {
    let alive = true;
    void (async () => {
      await loadIndex();
      const known = new Set(entries.peek().map((x) => x.log.id));
      const e = await capture(60).catch((x) => { console.error('blackbox: no log from the simulator', x); return null; });
      // A new flight comes up by itself, unless a log of a real quad is being worked on.
      if (alive && e && (aId.peek() === null || (!known.has(e.log.id) && entry(aId.peek())?.log.source !== 'csv'))) select(e.log.id);
      if (alive) setReady(true);
    })();
    return () => { alive = false; };
  }, []);
  const a = entry(aId.value);
  const b = entry(bId.value);
  const T = tab.value;
  const match = useAlign(a, b);
  // The other log of the same flight is judged over the same stretch, a different flight over all of it.
  const [p0, p1] = part.value;
  const whole = b ? wholeOf(b) : null;
  const rangeB = useMemo<[number, number] | null>(() => {
    if (!whole) return null;
    if (!match?.same) return whole;
    const r: [number, number] = [Math.max(0, p0 - match.offset), Math.min(whole[1], p1 - match.offset)];
    return r[1] - r[0] > 2 ? r : whole;
  }, [b, match, p0, p1]);
  const needs = T === 'frequency' || T === 'tuning';
  const ra = useReport(needs ? a : null, a ? part.value : null);
  const rb = useReport(needs ? b : null, rangeB);
  const markers = useMemo<StackMarker[]>(() => (a?.markers ?? []).map((m) => ({ x: m.t, kind: m.kind })), [a]);
  const strip = useMemo(() => (a ? throttleOf(a) : null), [a]);
  const drop = (e: DragEvent): void => { e.preventDefault(); setOver(false); void importFiles([...(e.dataTransfer?.files ?? [])]); };

  return (
    <div class={`bb ${over ? 'bb-over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (e.target === e.currentTarget) setOver(false); }} onDrop={drop}>
      <div class="bb-bar" data-hit>
        <Tabs shoulder label={t(L('Views', 'Görünümler'))} tabs={TABS.map((x) => ({ id: x.id, label: t(x.label) }))} value={T} onChange={(id) => { tab.value = id; }} />
        <span class="bb-grow" />
        <LogSelect which="a" a={a} b={b} />
        <LogSelect which="b" a={a} b={b} />
      </div>
      {a && <div class="bb-range" data-hit>
        {T !== 'step' && T !== 'real' && <SegmentedControl hideLabel size="s" label={t(L('Axis', 'Eksen'))} value={axis.value} onChange={(v) => { axis.value = v; }} options={AXIS_NAME.map((n, i) => ({ value: i as 0 | 1 | 2, label: t(n) }))} />}
        <Overview trace={strip} domain={wholeOf(a)} view={T === 'traces' ? view : part} markers={markers} minSpan={T === 'traces' ? 0.02 : Math.min(4, duration(a.log))} label={T === 'traces' ? t(L('Visible part of the log', 'Logun görünen bölümü')) : t(L('Part of the log that is analysed', 'Logun incelenen bölümü'))} />
        <Span which={T === 'traces' ? 'view' : 'part'} whole={duration(a.log)} />
      </div>}
      <div class="bb-main" role="tabpanel">
        {T === 'real' ? <Real a={a} onImport={pick} />
          : !a ? (ready ? <Nothing /> : <div class="bb-wait"><Progress label={t(L('Reading the blackbox', 'Blackbox okunuyor'))} /></div>)
            : T === 'traces' ? <Traces a={a} b={b} match={match} />
              : T === 'step' ? <Step a={a} b={b} rangeB={rangeB ?? [0, 1]} />
                : !ra.data ? <div class="bb-wait"><Progress label={t(L('Analysing', 'İnceleniyor'))} /></div>
                  : T === 'frequency' ? <Frequency a={a} b={b} ra={ra.data} rb={b ? rb.data : null} stale={ra.stale} />
                    : <Tuning a={a} b={b} ra={ra.data} rb={b ? rb.data : null} stale={ra.stale} />}
      </div>
      {busy.value && busy.value.progress === undefined && <div class="bb-wait"><Progress label={busy.value.label} /><span>{busy.value.label}</span></div>}
    </div>
  );
}

function Nothing() {
  return (
    <section class="k-card bb-intro" data-hit>
      <EmptyState icon="graph" title={t(L('No flight recorded yet', 'Henüz kayıtlı uçuş yok'))}
        text={t(L('The simulator records every flight with 2000 samples per second and keeps the last minute. Fly, then come back here. CSV files of a real quad work as well.', 'Simülatör her uçuşu saniyede 2000 örnekle kaydeder ve son dakikayı saklar. Uç, sonra buraya dön. Gerçek bir drone’un CSV dosyaları da olur.'))}
        action={<div class="bb-tools"><Button variant="primary" icon="fly" onClick={() => go('maps')}>{t(L('Choose a map', 'Harita seç'))}</Button><Button icon="upload" onClick={pick}>{t(L('Open a CSV file', 'CSV dosyası aç'))}</Button></div>} />
    </section>
  );
}

function LogSelect({ which, a, b }: { which: 'a' | 'b'; a: Entry | null; b: Entry | null }) {
  const l = lang.value;
  const options = useMemo(() => {
    const open = entries.value.map((e) => ({ value: e.log.id, label: e.saved || e.log.source === 'csv' ? e.log.name : `${e.log.name}, ${date(e.created)}` }));
    const rest = savedLogs.value.filter((s) => !open.some((o) => o.value === s.id)).map((s) => ({ value: s.id, label: s.name }));
    return [...open, ...rest];
  }, [entries.value, savedLogs.value, l]);
  if (which === 'a' ? !options.length : !a || options.length < 2) return null;
  const change = (id: string): void => {
    if (which === 'b' && !id) { bId.value = null; return; }
    void openLog(id).then((e) => { if (!e) return; if (which === 'a') select(id); else bId.value = id; });
  };
  return (
    <label class={`bb-log bb-log-${which}`}>
      <i />
      <Select hideLabel label={which === 'a' ? t(L('Log', 'Log')) : t(L('Compare with', 'Şununla karşılaştır'))} value={(which === 'a' ? a?.log.id : b?.log.id) ?? ''} onChange={change}
        options={which === 'a' ? (a ? options : [{ value: '', label: t(L('Choose a log', 'Log seç')) }, ...options]) : [{ value: '', label: t(L('Compare with a log', 'Bir logla karşılaştır')) }, ...options.filter((o) => o.value !== a?.log.id)]} />
    </label>
  );
}

/** Length of the chosen stretch, and the way back to all of it. */
function Span({ which, whole }: { which: 'view' | 'part'; whole: number }) {
  const s = which === 'view' ? view : part;
  const [x, y] = s.value;
  const all = y - x > whole - 0.01;
  return <button type="button" class="bb-span t-small t-num" disabled={all} title={t(L('Show all', 'Hepsini göster'))} onClick={() => { s.value = [0, whole]; }}>{all ? `${clock(whole, 60)}` : `${clock(x, y - x)} – ${clock(y, y - x)}`}</button>;
}
