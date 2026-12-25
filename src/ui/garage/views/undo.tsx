// Undo and redo for both screens of the bench: two buttons and the usual keys.
import { useEffect } from 'preact/hooks';
import { L, t } from '../../../core/i18n';
import { canRedo, canUndo, redo, undo } from '../state';

export function useUndoKeys(): void {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      // Text fields have their own undo. A scale is an input too, but it has none.
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).matches?.('input:not([type="range"]), textarea')) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, []);
}
const Arrow = () => <svg viewBox="0 0 24 24" class="k-icon" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="square" aria-hidden="true"><path d="M8.5 4.5 4 9l4.5 4.5M4.6 9H14a5.25 5.25 0 0 1 0 10.5H9" /></svg>;
export function UndoButtons() {
  return <span class="g-undo">
    <button type="button" class="k-btn k-btn-ghost k-btn-icon k-btn-m" aria-label={t(L('Undo', 'Geri al'))} title={t(L('Undo (Ctrl+Z)', 'Geri al (Ctrl+Z)'))} disabled={!canUndo.value} onClick={undo}><Arrow /></button>
    <button type="button" class="k-btn k-btn-ghost k-btn-icon k-btn-m g-redo" aria-label={t(L('Redo', 'Yinele'))} title={t(L('Redo (Ctrl+Y)', 'Yinele (Ctrl+Y)'))} disabled={!canRedo.value} onClick={redo}><Arrow /></button>
  </span>;
}
