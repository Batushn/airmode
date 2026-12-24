// Undo and redo. The document is an immutable MapDef: an edit replaces it, unchanged branches are shared, so keeping
// 300 steps costs little and every kind of edit is undoable without writing an inverse for it.
import { signal, type ReadonlySignal } from '@preact/signals';
import type { L10n, MapDef } from '../core/types';

export interface Snapshot { readonly map: MapDef; readonly sel: readonly string[] }
export interface HistoryEntry { label: L10n; before: Snapshot; after: Snapshot; key?: string; at: number }

const LIMIT = 300;
/** Edits with the same key within this time become one step (slider drags, typing, arrow keys). */
const COALESCE_MS = 900;

export class History {
  private readonly _map;
  private readonly _sel;
  private readonly _past = signal<readonly HistoryEntry[]>([]);
  private readonly _future = signal<readonly HistoryEntry[]>([]);
  private open: { label: L10n; before: Snapshot } | null = null;

  constructor(map: MapDef, private readonly now: () => number = () => performance.now()) {
    this._map = signal<MapDef>(map);
    this._sel = signal<readonly string[]>([]);
  }
  get map(): ReadonlySignal<MapDef> { return this._map; }
  get sel(): ReadonlySignal<readonly string[]> { return this._sel; }
  get past(): ReadonlySignal<readonly HistoryEntry[]> { return this._past; }
  get future(): ReadonlySignal<readonly HistoryEntry[]> { return this._future; }
  private snap(): Snapshot { return { map: this._map.peek(), sel: this._sel.peek() }; }

  select(sel: readonly string[]): void {
    const cur = this._sel.peek();
    if (cur.length === sel.length && cur.every((s, i) => s === sel[i])) return;
    this._sel.value = sel;
    this.seal();
  }

  /** One undoable step. Returns false when nothing changed. `key` merges a quick series of edits. */
  edit(label: L10n, fn: (m: MapDef) => MapDef, opts: { key?: string; sel?: readonly string[] } = {}): boolean {
    this.commit();
    const before = this.snap();
    const next = fn(before.map);
    const sel = opts.sel ?? before.sel;
    if (next === before.map) { if (opts.sel) this._sel.value = sel; return false; }
    this._map.value = next;
    this._sel.value = sel;
    this.push(label, before, { map: next, sel }, opts.key);
    return true;
  }

  private push(label: L10n, before: Snapshot, after: Snapshot, key?: string): void {
    const at = this.now();
    const past = this._past.peek();
    const last = past[past.length - 1];
    if (key && last?.key === key && at - last.at < COALESCE_MS && !this._future.peek().length) {
      this._past.value = [...past.slice(0, -1), { ...last, after, at }];
      return;
    }
    this._past.value = [...past.slice(Math.max(0, past.length + 1 - LIMIT)), { label, before, after, key, at }];
    if (this._future.peek().length) this._future.value = [];
  }
  /** The next edit starts a new step even when its key matches. */
  seal(): void {
    const past = this._past.peek();
    const last = past[past.length - 1];
    if (last?.key) this._past.value = [...past.slice(0, -1), { ...last, key: undefined }];
  }

  // ── Drags: many previews, one step.
  get dragging(): boolean { return this.open !== null; }
  begin(label: L10n): void { this.commit(); this.open = { label, before: this.snap() }; }
  /** The map as it was when the drag began. */
  get base(): MapDef { return this.open?.before.map ?? this._map.peek(); }
  preview(map: MapDef, sel?: readonly string[]): void {
    this._map.value = map;
    if (sel) this._sel.value = sel;
  }
  commit(): boolean {
    const o = this.open;
    if (!o) return false;
    this.open = null;
    const after = this.snap();
    if (after.map === o.before.map) return false;
    this.push(o.label, o.before, after);
    return true;
  }
  cancel(): void {
    const o = this.open;
    if (!o) return;
    this.open = null;
    this._map.value = o.before.map;
    this._sel.value = o.before.sel;
  }

  undo(): HistoryEntry | null {
    if (this.open) { this.cancel(); return null; }
    const past = this._past.peek();
    const e = past[past.length - 1];
    if (!e) return null;
    this._past.value = past.slice(0, -1);
    this._future.value = [...this._future.peek(), { ...e, key: undefined }];
    this._map.value = e.before.map;
    this._sel.value = e.before.sel;
    return e;
  }
  redo(): HistoryEntry | null {
    this.commit();
    const future = this._future.peek();
    const e = future[future.length - 1];
    if (!e) return null;
    this._future.value = future.slice(0, -1);
    this._past.value = [...this._past.peek(), e];
    this._map.value = e.after.map;
    this._sel.value = e.after.sel;
    return e;
  }
}
