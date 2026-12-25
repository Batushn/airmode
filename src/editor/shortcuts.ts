// All keys of the designer in one table: the same list runs the commands and fills the overview behind F1.
import { L } from '../core/i18n';
import type { L10n } from '../core/types';
import type { Editor, Tab } from './editor';

export interface Shortcut { keys: string[]; text: L10n; group: 'view' | 'edit' | 'place' | 'fly' | 'app'; /** KeyboardEvent.code, or `key:x` for the letter whatever the layout */ on?: string[]; ctrl?: boolean; shift?: boolean; run?: (ed: Editor, a: EditorActions) => void }
/** What the page around the editor does. */
export interface EditorActions { test(from: 'camera' | 'start'): void; save(): void }

export const GROUPS: Record<Shortcut['group'], L10n> = {
  view: L('Camera', 'Kamera'), place: L('Build', 'Kur'), edit: L('Edit', 'Düzenle'), fly: L('Snapping and tools', 'Yapışma ve araçlar'), app: L('Map', 'Harita'),
};
const TABS: Tab[] = ['build', 'course', 'terrain', 'env', 'map'];
const ids = (ed: Editor): Set<string> => ed.selectedIds();

export const SHORTCUTS: Shortcut[] = [
  { group: 'view', keys: ['W A S D'], text: L('Fly', 'Uç') },
  { group: 'view', keys: ['Q', 'E'], text: L('Down, up', 'Aşağı, yukarı') },
  { group: 'view', keys: ['Shift'], text: L('Fly faster', 'Hızlı uç') },
  { group: 'view', keys: ['Right drag'], text: L('Look around', 'Etrafa bak') },
  { group: 'view', keys: ['Middle drag'], text: L('Slide the view', 'Görüntüyü kaydır') },
  { group: 'view', keys: ['Alt', 'drag'], text: L('Orbit', 'Etrafında dön') },
  { group: 'view', keys: ['Wheel'], text: L('Zoom to the cursor', 'İmlece yaklaş') },
  { group: 'view', keys: ['F'], text: L('Show the selection, or the whole map', 'Seçimi ya da tüm haritayı göster'), on: ['KeyF'], run: (e) => e.focusSelection() },
  { group: 'view', keys: ['T'], text: L('Map view from above', 'Yukarıdan harita görünümü'), on: ['KeyT'], run: (e) => e.setTop(!e.topView.peek()) },
  { group: 'view', keys: ['+', '-'], text: L('Camera speed', 'Kamera hızı'), on: ['NumpadAdd', 'Equal'], run: (e) => e.setSpeed(e.prefs.peek().speed * 1.25) },
  { group: 'view', keys: [], text: L('', ''), on: ['NumpadSubtract', 'Minus'], run: (e) => e.setSpeed(e.prefs.peek().speed / 1.25) },
  { group: 'view', keys: ['U'], text: L('Hide or show the panels', 'Panelleri gizle, göster'), on: ['KeyU'], run: (e) => { e.panels.value = !e.panels.peek(); } },

  { group: 'place', keys: ['G'], text: L('Place gates; again: gate at the cursor', 'Kapı yerleştir; tekrar: imlece kapı'), on: ['KeyG'], run: (e) => { if (e.tool.peek() === 'gate') e.gate.put(); else { if (e.tab.peek() !== 'course') e.setTab('course'); e.setTool('gate'); } } },
  { group: 'place', keys: ['R', 'Shift R'], text: L('Turn one step', 'Bir adım döndür'), on: ['KeyR'], run: (e) => turn(e, 1) },
  { group: 'place', keys: [], text: L('', ''), on: ['KeyR'], shift: true, run: (e) => turn(e, -1) },
  { group: 'place', keys: ['V'], text: L('Drop to the ground', 'Zemine indir'), on: ['KeyV'], run: (e) => e.drop() },
  { group: 'place', keys: ['M', 'Shift M'], text: L('Mirror left-right, front-back', 'Sağ-sol, ön-arka aynala'), on: ['KeyM'], run: (e) => e.mirror('x') },
  { group: 'place', keys: [], text: L('', ''), on: ['KeyM'], shift: true, run: (e) => e.mirror('z') },
  { group: 'place', keys: ['Arrows'], text: L('Nudge; with Shift ten steps', 'Azıcık kaydır; Shift ile on adım') },
  { group: 'place', keys: ['Page Up', 'Page Down'], text: L('Nudge up, down', 'Azıcık yukarı, aşağı'), on: ['PageUp'], run: (e) => e.nudge(0, 0, 1, false) },
  { group: 'place', keys: [], text: L('', ''), on: ['PageDown'], run: (e) => e.nudge(0, 0, -1, false) },
  { group: 'place', keys: ['B'], text: L('Array of the selection', 'Seçimden dizi oluştur'), on: ['KeyB'], run: (e) => { if (e.sel.length) e.dialog.value = 'array'; } },

  { group: 'edit', keys: ['Ctrl Z', 'Ctrl Y'], text: L('Undo, redo', 'Geri al, yinele'), on: ['key:z'], ctrl: true, run: (e) => e.undo() },
  { group: 'edit', keys: [], text: L('', ''), on: ['key:z'], ctrl: true, shift: true, run: (e) => e.redo() },
  { group: 'edit', keys: [], text: L('', ''), on: ['key:y'], ctrl: true, run: (e) => e.redo() },
  { group: 'edit', keys: ['Ctrl D'], text: L('Duplicate', 'Çoğalt'), on: ['key:d'], ctrl: true, run: (e) => e.duplicateBeside() },
  { group: 'edit', keys: ['Ctrl C', 'Ctrl X', 'Ctrl V'], text: L('Copy, cut, paste, also between maps', 'Kopyala, kes, yapıştır; haritalar arasında da'), on: ['key:c'], ctrl: true, run: (e) => { void e.copy(); } },
  { group: 'edit', keys: [], text: L('', ''), on: ['key:x'], ctrl: true, run: (e) => { void e.copy(true); } },
  { group: 'edit', keys: ['Delete'], text: L('Delete', 'Sil'), on: ['Delete', 'Backspace'], run: (e) => e.remove() },
  { group: 'edit', keys: ['Ctrl G', 'Ctrl Shift G'], text: L('Group, ungroup', 'Grupla, grubu çöz'), on: ['key:g'], ctrl: true, run: (e) => e.group() },
  { group: 'edit', keys: [], text: L('', ''), on: ['key:g'], ctrl: true, shift: true, run: (e) => e.ungroup() },
  { group: 'edit', keys: ['Ctrl A'], text: L('Select everything', 'Tümünü seç'), on: ['key:a'], ctrl: true, run: (e) => e.selectAll() },
  { group: 'edit', keys: ['H', 'Shift H'], text: L('Hide, show all', 'Gizle, tümünü göster'), on: ['KeyH'], run: (e) => e.setHidden(ids(e), true) },
  { group: 'edit', keys: [], text: L('', ''), on: ['KeyH'], shift: true, run: (e) => e.setHidden([...e.hidden.peek()], false) },
  { group: 'edit', keys: ['L', 'Shift L'], text: L('Lock, unlock all', 'Kilitle, tüm kilitleri aç'), on: ['KeyL'], run: (e) => e.setLocked(ids(e), true) },
  { group: 'edit', keys: [], text: L('', ''), on: ['KeyL'], shift: true, run: (e) => e.setLocked([...e.locked.peek()], false) },
  { group: 'edit', keys: ['Esc'], text: L('Stop, deselect', 'Bırak, seçimi kaldır') },

  { group: 'fly', keys: ['1', '2', '3'], text: L('Move, turn, scale', 'Taşı, döndür, ölçekle'), on: ['Digit1'], run: (e) => e.setGizmoMode('move') },
  { group: 'fly', keys: [], text: L('', ''), on: ['Digit2'], run: (e) => e.setGizmoMode('rotate') },
  { group: 'fly', keys: [], text: L('', ''), on: ['Digit3'], run: (e) => e.setGizmoMode('scale') },
  { group: 'fly', keys: ['X'], text: L('World or own axes', 'Dünya ya da kendi eksenleri'), on: ['KeyX'], run: (e) => e.patchPrefs({ space: e.prefs.peek().space === 'world' ? 'local' : 'world' }) },
  { group: 'fly', keys: ['C'], text: L('Grid on or off', 'Izgara açık, kapalı'), on: ['KeyC'], run: (e) => e.patchPrefs({ gridOn: !e.prefs.peek().gridOn }) },
  { group: 'fly', keys: ['J'], text: L('Snap to pieces', 'Parçalara yapış'), on: ['KeyJ'], run: (e) => e.patchPrefs({ pieces: !e.prefs.peek().pieces }) },
  { group: 'fly', keys: ['N'], text: L('Stand along the surface', 'Yüzeye göre yatır'), on: ['KeyN'], run: (e) => e.patchPrefs({ normal: !e.prefs.peek().normal }) },
  { group: 'fly', keys: ['K'], text: L('Tape measure', 'Şerit metre'), on: ['KeyK'], run: (e) => { if (e.tool.peek() === 'path' && e.path.measuring) e.setTool('select'); else e.path.measure(); } },
  { group: 'fly', keys: ['Ctrl'], text: L('Hold: the other way round for grid and angle', 'Basılı tut: ızgara ve açı tersine döner') },
  { group: 'fly', keys: ['[', ']'], text: L('Brush size', 'Fırça boyu'), on: ['BracketLeft'], run: (e) => size(e, -2) },
  { group: 'fly', keys: [], text: L('', ''), on: ['BracketRight'], run: (e) => size(e, 2) },

  { group: 'app', keys: ['P'], text: L('Test flight from the camera', 'Kameradan deneme uçuşu'), on: ['KeyP'], run: (_e, a) => a.test('camera') },
  { group: 'app', keys: ['Shift P'], text: L('Test flight from the start block', 'Başlangıçtan deneme uçuşu'), on: ['KeyP'], shift: true, run: (_e, a) => a.test('start') },
  { group: 'app', keys: ['Ctrl S'], text: L('Save a version', 'Sürüm kaydet'), on: ['key:s'], ctrl: true, run: (_e, a) => a.save() },
  { group: 'app', keys: ['F2 … F6'], text: L('Build, course, terrain, environment, map', 'Kur, parkur, arazi, ortam, harita') },
  { group: 'app', keys: ['F1'], text: L('This overview', 'Bu liste'), on: ['F1'], run: (e) => { e.dialog.value = e.dialog.peek() === 'help' ? null : 'help'; } },
];

function turn(e: Editor, dir: 1 | -1): void {
  const t = e.tool.peek();
  if (t === 'place') e.place.turn(dir); else if (t === 'gate') e.gate.turn(dir); else e.turn(dir * e.prefs.peek().angle);
}
function size(e: Editor, steps: number): void { e.active.wheel?.(steps, { ...e.pointer, shift: false, alt: false }); }

const typing = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.matches('input:not([type=range]):not([type=checkbox]):not([type=color]), textarea, select') || t.isContentEditable);

/** Returns the function that removes the listeners. Runs before the focus navigation of the interface (capture phase). */
export function installKeys(ed: Editor, actions: EditorActions, active: () => boolean): () => void {
  const down = (e: KeyboardEvent): void => {
    if (!active()) return;
    ed.pointer.shift = e.shiftKey; ed.pointer.alt = e.altKey; ed.pointer.ctrl = e.ctrlKey || e.metaKey;
    if (typing(e.target)) return;
    const ctrl = e.ctrlKey || e.metaKey, dialog = ed.dialog.peek() !== null;
    const take = (): void => { e.preventDefault(); e.stopPropagation(); };
    if (e.code === 'F1') { take(); ed.dialog.value = ed.dialog.peek() === 'help' ? null : 'help'; return; }
    if (dialog || document.querySelector('.k-scrim')) return;
    const tab = /^F([2-6])$/.exec(e.code);
    if (tab && !ctrl) { take(); ed.setTab(TABS[Number(tab[1]) - 2]); return; }
    if (e.key === 'Escape') { take(); ed.escape(); return; }
    if (e.key === 'Enter' && ed.tool.peek() === 'path') { take(); ed.path.finish(); return; }
    if (e.key === 'Alt') { e.preventDefault(); return; } // otherwise Firefox and Windows open the menu bar
    ed.cam.fast = e.shiftKey;
    if (!ctrl && !e.altKey && ed.flyKey(e.code, true)) { take(); return; }
    const arrow = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[e.code];
    if (arrow && !ctrl) {
      // With nothing selected the arrows belong to the focus navigation of the panels
      if (!ed.sel.length || (e.target instanceof HTMLElement && e.target.matches('input[type=range]'))) return;
      take(); if (!ed.handsFull) ed.nudge(arrow[0], arrow[1], 0, e.shiftKey); return;
    }
    const key = `key:${e.key.toLowerCase()}`;
    for (const s of SHORTCUTS) {
      if (!s.run || !s.on || !!s.ctrl !== ctrl || !!s.shift !== e.shiftKey) continue;
      if (!s.on.includes(e.code) && !s.on.includes(key)) continue;
      take();
      // A command in the middle of a drag would change what the hand is holding. Undo lets go of it.
      if (ed.handsFull && (s.group === 'edit' || s.group === 'place') && s.on[0] !== 'key:z') return;
      if (!e.repeat || ['BracketLeft', 'BracketRight', 'PageUp', 'PageDown', 'KeyR'].includes(e.code) || s.on[0] === 'key:z') s.run(ed, actions);
      return;
    }
  };
  const up = (e: KeyboardEvent): void => {
    ed.pointer.shift = e.shiftKey; ed.pointer.alt = e.altKey; ed.pointer.ctrl = e.ctrlKey || e.metaKey;
    ed.cam.fast = e.shiftKey;
    ed.flyKey(e.code, false);
  };
  const paste = (e: ClipboardEvent): void => {
    if (!active() || typing(e.target) || ed.dialog.peek()) return;
    const text = e.clipboardData?.getData('text/plain') ?? '';
    e.preventDefault();
    void ed.paste(text).then((ok) => { if (!ok) ed.notify(L('There are no map pieces on the clipboard.', 'Panoda harita parçası yok.'), 'warn'); });
  };
  window.addEventListener('keydown', down, true);
  window.addEventListener('keyup', up, true);
  window.addEventListener('paste', paste);
  return () => { window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true); window.removeEventListener('paste', paste); };
}
