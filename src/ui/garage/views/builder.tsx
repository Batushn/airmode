// The workbench: the build sheet on the left, the shelf for the chosen row on the right, the drone and its numbers between them.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { app, type ShowroomView } from '../../../core/app';
import { L, t } from '../../../core/i18n';
import { go } from '../../../core/store';
import type { DroneConfig, L10n } from '../../../core/types';
import { hasPart, part, type PartSpec } from '../../../drone';
import { Button, clickSound, hoverSound, Icon, IconButton, SegmentedControl, toast } from '../../kit';
import { UndoButtons, useUndoKeys } from './undo';
import { Screen } from '../../shell';
import { findFixes, issueKey, presentable, type Fix, type Issue } from '../lib/fix';
import { canUndo, draft, edit, issuesOf, opened, previous, revert, undo } from '../state';
import { KINDS, PartList, type Kind } from './parts';
import { BatterySetup, bellColorOf, CameraSetup, DirectionSetup, ExpertSetup, LookSetup } from './setup';
import { StatStrip, ThrustStand } from './stats';

type Extra = 'pack' | 'view' | 'spin' | 'look' | 'expert';
export type Row = Kind | Extra;
const SETUP: { id: Extra; label: L10n; value: (d: DroneConfig) => string }[] = [
  { id: 'pack', label: L('Battery position', 'Batarya konumu'), value: (d) => { const [z] = d.battery_offset_mm; return `${t(d.battery_mount === 'top' ? L('Top', 'Üstte') : L('Underneath', 'Altta'))}${z ? `, ${z > 0 ? '+' : '−'}${Math.abs(z)} mm` : ''}`; } },
  { id: 'view', label: L('Camera angle', 'Kamera açısı'), value: (d) => `${Math.round(d.camera_tilt_deg)}°, FOV ${Math.round(d.camera_fov_deg)}°` },
  { id: 'spin', label: L('Prop direction', 'Pervane yönü'), value: (d) => t(d.props_out ? L('Props out', 'Dışa dönüş') : L('Props in', 'İçe dönüş')) },
  { id: 'look', label: L('Look', 'Görünüm'), value: (d) => t({ matte: L('Matte carbon', 'Mat karbon'), gloss: L('Gloss carbon', 'Parlak karbon'), forged: L('Forged carbon', 'Dövme karbon') }[d.appearance.carbon_finish]) },
  { id: 'expert', label: L('Expert values', 'Uzman değerleri'), value: (d) => { const n = Object.keys(d.overrides ?? {}).length; return n ? t(L('{n} changed', '{n} değişti'), { n }) : t(L('From the parts', 'Parçalardan')); } },
];
const VIEW: Record<Row, ShowroomView> = { frame: 'frame', motor: 'motor', prop: 'prop', battery: 'battery', esc: 'electronics', fc: 'electronics', camera: 'camera', vtx: 'electronics', antenna: 'electronics', receiver: 'electronics', extra: 'garage', pack: 'battery', view: 'camera', spin: 'top', look: 'garage', expert: 'garage' };
/** Row of the build sheet, kept while switching to the tuning screen and back. */
export const row = signal<Row>('motor');
const standOpen = signal(false), against = signal<'previous' | 'opened'>('previous');

/** On a phone the stand and the shelf take turns. */
const narrow = () => matchMedia('(max-height: 520px)').matches;

const Swatches = ({ d }: { d: DroneConfig }) => <span class="g-dabs">{[d.appearance.frame_color, d.appearance.prop_color, bellColorOf(d), d.appearance.strap_color].map((c, i) => <i key={i} style={{ background: c }} />)}</span>;

/** The search for a fix tries a few hundred builds, so it runs once per build and after the picture is up. */
function useFixes(drone: DroneConfig | null, issues: Issue[]): ReadonlyMap<string, Fix> {
  const [fixes, setFixes] = useState<ReadonlyMap<string, Fix>>(new Map());
  useEffect(() => { setFixes(new Map()); if (!drone || !issues.length) return; const id = setTimeout(() => setFixes(findFixes(drone, issues)), 30); return () => clearTimeout(id); }, [drone?.parts, drone?.battery_mount, drone?.battery_offset_mm]);
  return fixes;
}
function Problems({ issues, fixes }: { issues: Issue[]; fixes: ReadonlyMap<string, Fix> }) {
  const shown = new Set<Fix>();
  return (
    <ul class="g-problems" data-hit>
      {[...issues].sort((a, b) => Number(b.level === 'error') - Number(a.level === 'error')).slice(0, 4).map((i) => { const f = fixes.get(issueKey(i)), again = !!f && shown.has(f); if (f) shown.add(f); return (
        <li key={issueKey(i)} class={i.level}><Icon name="warning" size={1.15} /><p>{t(i.text)}</p>{f && (again ? <em>{t(L('Solved by the same change', 'Aynı değişiklik çözer'))}</em> : <Button size="s" variant="plate" onClick={() => edit(() => f.config)}>{t(f.label)}</Button>)}</li>); })}
    </ul>
  );
}

export function Builder({ onDone }: { onDone: () => void }) {
  const d = draft.value, r = row.value, kind = KINDS.find((k) => k.id === r), setup = SETUP.find((s) => s.id === r);
  const [sheet, setSheet] = useState(true);
  useEffect(() => { if (d) app.showroom(presentable(d), VIEW[r], 0); }, [d, r]);
  useUndoKeys();
  const issues = useMemo(() => issuesOf(d), [d]), fixes = useFixes(d, issues);
  if (!d) return null;
  const whole = presentable(d), was = against.value === 'previous' ? previous.value ?? opened.value : opened.value, blamed = blame(issues, fixes), bench = !['view', 'spin', 'look', 'pack'].includes(r), stand = standOpen.value && bench;
  const line = (id: Row, label: string, value: string, end?: preact.ComponentChildren) => (
    <button key={id} type="button" role="tab" id={`g-tab-${id}`} aria-controls="g-shelf" aria-selected={id === r} class="g-line" onPointerEnter={hoverSound} onClick={() => { clickSound(); row.value = id; setSheet(true); if (narrow()) standOpen.value = false; }}>
      <small>{label}</small><b>{value}</b>{end}{blamed.has(id) && <Icon name="warning" size={1.05} class={blamed.get(id)} />}
    </button>
  );
  const nameOf = (id: string) => { if (!hasPart(id)) return t(L('Unknown part', 'Bilinmeyen parça')); const p = part<PartSpec>(id); return p.kind === 'motor' ? `${p.name} ${p.kv}KV` : p.name; };
  return (
    <Screen section={undefined} title={d.name} scrim="none" class={`g-builder ${sheet ? 'open' : ''}`} onBack={onDone} actions={<>
      <UndoButtons />
      <Button size="s" icon="reset" disabled={!canUndo.value} class="g-wide" onClick={() => { revert(); toast(L('Back to how it was when you opened it', 'Açtığın andaki haline döndü'), { action: { label: L('Undo', 'Geri al'), run: undo } }); }}>{t(L('Start over', 'Baştan başla'))}</Button>
      <Button size="s" icon="settings" class="g-wide" onClick={() => go('tune', d.id)}>{t(L('Tune', 'Tune'))}</Button>
      <Button size="s" variant="primary" icon="check" onClick={onDone}>{t(L('Done', 'Tamam'))}</Button></>}>
      <nav class="g-panel g-build" data-hit role="tablist" aria-orientation="vertical" aria-label={t(L('Build sheet', 'Setup listesi'))}
        onKeyDown={(e) => { const s = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!s) return; e.preventDefault(); e.stopPropagation(); const list = [...e.currentTarget.querySelectorAll<HTMLElement>('.g-line')], n = list[(list.indexOf(document.activeElement as HTMLElement) + s + list.length) % list.length]; n?.focus(); n?.click(); }}>
        <div class="g-scroll">
          {KINDS.map((k) => (k.id === 'extra' ? line(k.id, t(k.label), d.parts.extras.length ? d.parts.extras.map(nameOf).join(', ') : t(L('None', 'Yok'))) : line(k.id, t(k.label), nameOf(d.parts[k.id]))))}
          <hr />
          {SETUP.map((s) => line(s.id, t(s.label), s.value(d), s.id === 'look' ? <Swatches d={d} /> : undefined))}
        </div>
      </nav>
      <div data-showroom class={`g-stage ${stand ? 'stand' : ''}`}>
        {issues.length > 0 && <Problems issues={issues} fixes={fixes} />}
        <div class="g-panel g-numbers" data-hit>
          {bench && <div class="g-numbers-top">
            <button type="button" class="g-fold" aria-expanded={stand} onClick={() => { clickSound(); if (narrow()) setSheet(stand); standOpen.value = !stand; }}><Icon name="down" size={1} class={stand ? '' : 'up'} />{t(L('Thrust stand', 'İtki standı'))}</button>
            <SegmentedControl hideLabel size="s" label={t(L('Compare with', 'Karşılaştır'))} value={against.value} onChange={(v) => { against.value = v; }} options={[{ value: 'previous', label: t(L('Last change', 'Son değişiklik')) }, { value: 'opened', label: t(L('As it was', 'İlk hali')) }]} />
          </div>}
          {stand && <ThrustStand drone={d} against={was && was !== d ? was : null} />}
          <StatStrip drone={d} against={was && was !== d ? was : null} />
        </div>
      </div>
      <div class="g-panel g-shelf" id="g-shelf" role="tabpanel" aria-labelledby={`g-tab-${r}`} data-hit>
        <header><h2 class="t-head">{t((kind ?? setup)!.label)}</h2><IconButton icon="close" class="g-shelf-close" label={t(L('Close', 'Kapat'))} size="s" onClick={() => setSheet(false)} /></header>
        <div class="g-scroll" key={r}>
          {kind ? <PartList drone={d} kind={kind.id} /> : r === 'pack' ? <BatterySetup drone={whole} /> : r === 'view' ? <CameraSetup drone={whole} /> : r === 'spin' ? <DirectionSetup drone={d} /> : r === 'look' ? <LookSetup drone={whole} /> : <ExpertSetup drone={whole} />}
        </div>
      </div>
    </Screen>
  );
}

/** Which rows of the sheet a problem belongs to. */
function blame(issues: Issue[], fixes: ReadonlyMap<string, Fix>): Map<Row, string> {
  const out = new Map<Row, string>(), RE: [RegExp, Row[]][] = [[/props|prop disc/i, ['prop']], [/bolt pattern/i, ['motor']], [/flight controller is/i, ['fc']], [/ESC is #/i, ['esc']], [/FC and ESC|all-in-one/i, ['fc', 'esc']], [/this motor|motor is wound/i, ['battery']], [/this ESC|ESC does not start/i, ['esc']], [/ESC is rated|ESC rating/i, ['esc']], [/motor is good/i, ['prop']], [/Thrust to weight/i, ['motor']], [/pack would/i, ['battery']], [/camera does not fit/i, ['camera']], [/different systems/i, ['camera', 'vtx']], [/VTX/i, ['vtx']], [/heavy by|hangs over|underneath|under the belly/i, ['pack']], [/action camera|dead weight/i, ['extra']]];
  for (const i of issues) for (const r of (fixes.get(issueKey(i))?.kinds as Row[] | undefined) ?? RE.find(([re]) => re.test(issueKey(i)))?.[1] ?? []) if (out.get(r) !== 'error') out.set(r, i.level);
  return out;
}
