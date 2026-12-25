// Frame of the designer: bar on top, panel of the active step on the left, what is selected on the right, tools below.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { L, t } from '../../core/i18n';
import type { L10n } from '../../core/types';
import { Button, Icon, IconButton, inputDevice, KeyHint, Progress, Tabs, type IconName } from '../../ui/kit';
import type { Designer } from '../index';
import type { SaveState, Tab } from '../editor';
import { DesignerContext, ToolButton, fmt, useDesigner, useEditor } from './context';
import { CoursePanel } from './course';
import { Dialogs } from './dialogs';
import { EnvironmentPanel } from './environment';
import { Inspector } from './inspector';
import { Library } from './library';
import { MapPanel } from './map';
import { StartPage } from './start';
import { TerrainPanel } from './terrain';
import './editor.css';

export function EditorRoot({ designer }: { designer: Designer }) {
  const view = designer.view.value, d = inputDevice.value;
  return (
    <DesignerContext.Provider value={designer}>
      <div class="am ed" data-nav={d === 'mouse' || d === 'touch' || view === 'edit' ? 'pointer' : 'pad'}>
        {view === 'start' && <StartPage />}
        {view === 'loading' && <Loading />}
        {view === 'edit' && designer.editor.value && <Workspace key={designer.editor.value.map.id} />}
      </div>
    </DesignerContext.Provider>
  );
}

function Loading() {
  const { p, label } = useDesigner().progress.value;
  return <main class="ed-loading"><div><h1 class="t-wide">{t(label)}</h1><Progress value={p} label={t(label)} /></div></main>;
}

const TABS: { id: Tab; label: L10n; icon: IconName }[] = [
  { id: 'build', label: L('Build', 'Kur'), icon: 'garage' }, { id: 'course', label: L('Course', 'Parkur'), icon: 'gate' }, { id: 'terrain', label: L('Terrain', 'Arazi'), icon: 'map' },
  { id: 'env', label: L('Light and air', 'Işık ve hava'), icon: 'wind' }, { id: 'map', label: L('Map', 'Harita'), icon: 'rules' },
];

const NARROW = matchMedia('(max-width: 899px)');
/** Phones and small windows: one panel at a time, and none while the hands are in the scene. */
function useNarrow(): boolean {
  const [narrow, set] = useState(NARROW.matches);
  useEffect(() => { const on = (): void => set(NARROW.matches); NARROW.addEventListener('change', on); return () => NARROW.removeEventListener('change', on); }, []);
  return narrow;
}

function Workspace() {
  const ed = useEditor(), tab = ed.tab.value, narrow = useNarrow(), side = !narrow || ed.side.value;
  useEffect(() => { ed.side.value = !narrow; }, [narrow]);
  // A tool was picked up: it is needed in the scene, not behind the panel
  useEffect(() => { if (narrow && ed.tool.value !== 'select') ed.side.value = false; }, [narrow, ed.tool.value, ed.armed.value]);
  useEffect(() => { document.body.classList.add('ed-open'); return () => document.body.classList.remove('ed-open'); }, []);
  if (!ed.panels.value) return <><div class="ed-hints ed-hints-low"><KeyHint keys={['U']}>{t(L('Show the panels', 'Panelleri göster'))}</KeyHint></div><Dialogs /></>;
  return (
    <>
      <TopBar />
      {side && <aside class="ed-left" data-hit aria-label={t(TABS.find((x) => x.id === tab)!.label)}>
        {tab === 'build' && <Library />}{tab === 'course' && <CoursePanel />}{tab === 'terrain' && <TerrainPanel />}{tab === 'env' && <EnvironmentPanel />}{tab === 'map' && <MapPanel />}
      </aside>}
      {!(narrow && side) && <Inspector />}
      <BottomBar panel={narrow ? <ToolButton icon={side ? 'close' : TABS.find((x) => x.id === tab)!.icon} text={t(TABS.find((x) => x.id === tab)!.label)} label={side ? L('Close the panel', 'Paneli kapat') : L('Open the panel', 'Paneli aç')} on={side} onClick={() => { ed.side.value = !side; }} /> : undefined} />
      <BusyNote />
      <Dialogs />
    </>
  );
}

const SAVE: Record<SaveState, L10n> = { saved: L('Saved', 'Kaydedildi'), saving: L('Saving', 'Kaydediliyor'), dirty: L('Changed', 'Değişti'), failed: L('Not saved', 'Kaydedilemedi') };

function TopBar() {
  const d = useDesigner(), ed = useEditor();
  const map = ed.history.map.value, save = ed.save.value, past = ed.history.past.value, future = ed.history.future.value;
  const gates = ed.course.value?.gates.length ?? 0;
  const errors = ed.problems.value.filter((p) => p.level === 'error').length;
  return (
    <header class="ed-top" data-hit>
      <div class="ed-top-name">
        <IconButton icon="back" label={t(L('Close the map', 'Haritayı kapat'))} sound="back" onClick={() => { void d.leave(); }} />
        <button type="button" class="ed-name" onClick={() => ed.setTab('map')} title={t(L('Name, description and more', 'Ad, açıklama ve diğerleri'))}><b>{t(map.name)}</b><span class={`ed-save ed-save-${save}`}>{t(SAVE[save])}</span></button>
      </div>
      <Tabs shoulder label={t(L('Steps', 'Adımlar'))} value={ed.tab.value} onChange={(x) => { ed.setTab(x); ed.side.value = true; }} tabs={TABS.map((x) => ({ id: x.id, label: t(x.label), icon: x.icon, ...(x.id === 'course' && gates ? { badge: gates } : x.id === 'map' && errors ? { badge: '!' } : {}) }))} />
      <div class="ed-top-end">
        <ToolButton icon={{ ed: 'undo' }} label={past.length ? L(`Undo: ${past[past.length - 1].label.en}`, `Geri al: ${past[past.length - 1].label.tr}`) : L('Undo', 'Geri al')} keys="Ctrl Z" disabled={!past.length} onClick={() => ed.undo()} />
        <ToolButton icon={{ ed: 'redo' }} label={L('Redo', 'Yinele')} keys="Ctrl Y" disabled={!future.length} onClick={() => ed.redo()} />
        <ToolButton icon="link" label={L('Share and export', 'Paylaş ve dışa aktar')} onClick={() => { ed.dialog.value = 'share'; }} />
        <ToolButton icon="info" class="ed-help" label={L('Keys and help', 'Tuşlar ve yardım')} keys="F1" onClick={() => { ed.dialog.value = 'help'; }} />
        <Button icon="race" disabled={!gates} onClick={() => { void d.test('start'); }} title={`${t(L('Fly the course against the clock', 'Parkuru süreye karşı uç'))}  (Shift P)`}>{t(L('Race', 'Yarış'))}</Button>
        <Button variant="primary" icon="fly" onClick={() => { void d.test('camera'); }} title={`${t(L('Take off below the camera', 'Kameranın altından kalk'))}  (P)`}>{t(L('Fly here', 'Burada uç'))}</Button>
      </div>
    </header>
  );
}

const GRIDS = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10], ANGLES = [1, 5, 10, 15, 30, 45, 90];
/** Steps through a list of sizes: click for the next one, right click for the one before. */
function Stepper({ value, list, unit, label, onChange }: { value: number; list: number[]; unit: string; label: L10n; onChange: (v: number) => void }) {
  const go = (d: number): void => { const i = list.findIndex((x) => x >= value - 1e-9); onChange(list[(Math.max(0, i) + d + list.length) % list.length]); };
  return <button type="button" class="ed-step t-num" title={t(label)} aria-label={`${t(label)}: ${value} ${unit}`} onClick={() => go(1)} onContextMenu={(e) => { e.preventDefault(); go(-1); }}>{value}{unit === '°' ? '°' : ` ${unit}`}</button>;
}

function BottomBar({ panel }: { /** Opens and closes the panel of the step in small windows. */ panel?: ComponentChildren }) {
  const ed = useEditor(), mode = ed.gizmoMode.value, pr = ed.prefs.value, tool = ed.tool.value, st = ed.stats.value, hints = ed.hints.value;
  const pick = tool === 'select';
  return (
    <>
      {pr.showHints && <div class="ed-hints">{hints.map((h) => <KeyHint key={h.keys.join()} keys={h.keys.map(keyName)}>{t(h.text)}</KeyHint>)}</div>}
      <footer class="ed-bottom" data-hit>
        {panel && <div class="ed-tools">{panel}</div>}
        <div class="ed-tools" role="group" aria-label={t(L('Handles', 'Tutamaçlar'))}>
          <ToolButton icon={{ ed: 'move' }} label={L('Move', 'Taşı')} keys="1" on={pick && mode === 'move'} onClick={() => ed.setGizmoMode('move')} />
          <ToolButton icon={{ ed: 'rotate' }} label={L('Rotate', 'Döndür')} keys="2" on={pick && mode === 'rotate'} onClick={() => ed.setGizmoMode('rotate')} />
          <ToolButton icon={{ ed: 'scale' }} label={L('Scale', 'Ölçekle')} keys="3" on={pick && mode === 'scale'} onClick={() => ed.setGizmoMode('scale')} />
          <ToolButton icon={{ ed: pr.space }} label={pr.space === 'world' ? L('World axes; click for own axes', 'Dünya eksenleri; kendi eksenleri için tıkla') : L('Own axes; click for world axes', 'Kendi eksenleri; dünya eksenleri için tıkla')} keys="X" onClick={() => ed.patchPrefs({ space: pr.space === 'world' ? 'local' : 'world' })} />
        </div>
        <div class="ed-tools ed-snaps" role="group" aria-label={t(L('Snapping', 'Yapışma'))}>
          <ToolButton icon={{ ed: 'grid' }} label={L('Snap to the grid', 'Izgaraya yapış')} keys="C" on={pr.gridOn} onClick={() => ed.patchPrefs({ gridOn: !pr.gridOn })} />
          <Stepper value={pr.grid} list={GRIDS} unit="m" label={L('Grid size', 'Izgara aralığı')} onChange={(grid) => ed.patchPrefs({ grid, gridOn: true })} />
          <ToolButton icon={{ ed: 'angle' }} label={L('Turn in steps', 'Adım adım döndür')} on={pr.angleOn} onClick={() => ed.patchPrefs({ angleOn: !pr.angleOn })} />
          <Stepper value={pr.angle} list={ANGLES} unit="°" label={L('Angle step', 'Açı adımı')} onChange={(angle) => ed.patchPrefs({ angle, angleOn: true })} />
          <ToolButton icon={{ ed: 'magnet' }} label={L('Snap to other pieces', 'Diğer parçalara yapış')} keys="J" on={pr.pieces} onClick={() => ed.patchPrefs({ pieces: !pr.pieces })} />
          <ToolButton icon={{ ed: 'ground' }} label={L('New pieces follow the ground', 'Yeni parçalar zemini izler')} on={pr.ground} onClick={() => ed.patchPrefs({ ground: !pr.ground })} />
          <ToolButton icon={{ ed: 'slope' }} label={L('Lean new pieces along the surface', 'Yeni parçaları yüzeye yatır')} keys="N" on={pr.normal} onClick={() => ed.patchPrefs({ normal: !pr.normal })} />
        </div>
        <div class="ed-tools ed-view" role="group" aria-label={t(L('View', 'Görünüm'))}>
          <ToolButton icon={{ ed: 'ruler' }} label={L('Tape measure', 'Şerit metre')} keys="K" on={tool === 'path' && ed.path.measuring} onClick={() => { if (tool === 'path' && ed.path.measuring) ed.setTool('select'); else ed.path.measure(); }} />
          <ToolButton icon={{ ed: 'top' }} label={L('Map view from above', 'Yukarıdan harita görünümü')} keys="T" on={ed.topView.value} onClick={() => ed.setTop(!ed.topView.peek())} />
          <ToolButton icon={{ ed: 'focus' }} label={L('Show the selection, or everything', 'Seçimi ya da her şeyi göster')} keys="F" onClick={() => ed.focusSelection()} />
          <Stepper value={pr.speed} list={[0.25, 0.5, 1, 2, 4]} unit="×" label={L('Camera speed', 'Kamera hızı')} onChange={(s) => ed.setSpeed(s)} />
        </div>
        <span class="ed-stats t-num" title={t(L('Frames per second and triangles in view', 'Saniyedeki kare sayısı ve görünen üçgenler'))}>{Math.round(st.fps)} fps · {fmt(st.triangles / 1e6, 1)} M</span>
      </footer>
    </>
  );
}
const KEY_NAMES: Record<string, L10n> = {
  Click: L('Click', 'Tık'), Drag: L('Drag', 'Sürükle'), Wheel: L('Wheel', 'Tekerlek'), 'Shift Wheel': L('Shift + wheel', 'Shift + tekerlek'), 'Alt Wheel': L('Alt + wheel', 'Alt + tekerlek'), 'Click 1': L('Click gate 1', '1. kapıya tıkla'),
  'Right drag': L('Right drag', 'Sağ tuşla sürükle'), 'Middle drag': L('Middle drag', 'Orta tuşla sürükle'), drag: L('drag', 'sürükle'), Arrows: L('Arrows', 'Oklar'),
};
export const keyName = (k: string): string => (k in KEY_NAMES ? t(KEY_NAMES[k]) : k);

function BusyNote() {
  const b = useEditor().busy.value;
  if (!b) return null;
  return <div class="ed-busy" role="status"><Icon name="timer" size={1.1} /><span>{t(b.label)}</span><Progress value={b.p} label={t(b.label)} /></div>;
}
