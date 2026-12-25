// Sculpting and painting on the running terrain. A stroke works on the live arrays, the map gets the packed result when the button is released.
import { signal } from '@preact/signals';
import * as THREE from 'three';
import { L } from '../../core/i18n';
import type { Vec3 } from '../../core/types';
import { Sculptor, encodePaint, encodeSculpt, paintDab, unionRect, type Brush, type Rect, type SculptTool as Mode } from '../brush';
import { ACCENT, type Editor } from '../editor';
import type { Overlay } from '../overlay';
import { round } from '../xform';
import { drawBrush } from './place';
import type { Hint, Pointer, Tool } from './tool';

export interface BrushSettings { radius: number; strength: number; hardness: number }
const UP = new THREE.Vector3(0, 1, 0);

abstract class BrushTool implements Tool {
  abstract readonly id: 'sculpt' | 'paint';
  readonly brush = signal<BrushSettings>({ radius: 14, strength: 0.5, hardness: 0.2 });
  protected at: THREE.Vector3 | null = null;
  protected working = false;
  private stale = false;
  constructor(protected readonly ed: Editor) {}
  enter(): void { this.ed.history.select([]); const s = this.ed.stage.size; if (this.brush.peek().radius > s / 4) this.patch({ radius: round(s / 10, 0.5) }); }
  leave(): void { this.cancel(); this.at = null; }
  patch(b: Partial<BrushSettings>): void { this.brush.value = { ...this.brush.peek(), ...b }; }
  protected aim(p: { x: number; y: number }): THREE.Vector3 | null { return (this.at = this.ed.inside || this.working ? this.ed.hit(p, undefined, true)?.point ?? null : null); }
  hover(_p: Pointer): void { this.stale = true; }
  drag(_p: Pointer): void { this.stale = true; }
  abstract down(p: Pointer): boolean;
  abstract cancel(): boolean;
  update(dt: number): void {
    if (this.stale) { this.stale = false; this.aim(this.ed.pointer); }
    if (this.working && this.at) this.stroke(Math.min(dt, 0.05));
  }
  protected abstract stroke(dt: number): void;
  protected dab(): Brush { const b = this.brush.peek(); return { x: this.at!.x, z: this.at!.z, ...b }; }
  wheel(steps: number, p: Pointer): boolean {
    const b = this.brush.peek();
    if (p.shift) this.patch({ strength: round(Math.min(1, Math.max(0.05, b.strength + steps * 0.05)), 0.01) }); else this.grow(steps);
    return true;
  }
  grow(steps: number): void { this.patch({ radius: round(Math.min(this.ed.stage.size / 3, Math.max(0.5, this.brush.peek().radius * Math.pow(1.12, steps))), 0.1) }); }
  cursor(): string { return this.at ? 'none' : 'crosshair'; }
  draw(o: Overlay): void { if (this.at) { const b = this.brush.peek(); drawBrush(this.ed, o, this.at, b.radius, UP, ACCENT, b.hardness); } }
  abstract hints(): Hint[];
}

export class SculptTool extends BrushTool {
  readonly id = 'sculpt' as const;
  readonly mode = signal<Mode>('raise');
  private before: Float32Array | null = null;
  private dirty: Rect | null = null;
  private level = 0;
  private ramp: THREE.Vector3 | null = null;
  private since = 0;
  private sculptor: Sculptor | null = null;

  down(p: Pointer): boolean {
    const g = this.ed.stage.grid;
    this.working = true;
    if (!this.aim(p) || !g) { this.working = false; if (!g) this.ed.notify(L('This map has no terrain yet. Add one in the terrain tab.', 'Bu haritada henüz arazi yok. Arazi sekmesinden ekle.'), 'warn'); return false; }
    if (this.sculptor?.grid !== g) this.sculptor = new Sculptor(g);
    this.before = g.heights.slice();
    this.dirty = null;
    this.level = this.at!.y;
    this.ramp = this.mode.peek() === 'ramp' ? this.at!.clone() : null;
    return true;
  }
  protected stroke(dt: number): void {
    const s = this.sculptor!, b = this.dab(), p = this.ed.pointer;
    let mode = this.mode.peek(), r: Rect | null;
    if (mode === 'ramp') {
      // The ramp is drawn new from the untouched terrain on every move
      const g = s.grid, old = this.dirty;
      if (old) for (let j = old.z0; j <= old.z1; j++) g.heights.set(this.before!.subarray(j * g.n + old.x0, j * g.n + old.x1 + 1), j * g.n + old.x0);
      const h = this.heightBefore(this.at!.x, this.at!.z);
      r = s.ramp({ x: this.ramp!.x, y: this.ramp!.y, z: this.ramp!.z }, { x: this.at!.x, y: h, z: this.at!.z }, b.radius, b.hardness, this.before!);
      const both = unionRect(old, r);
      this.dirty = r;
      if (both) this.ed.stage.heightsChanged(both);
      return;
    }
    // The two modifiers every sculpting program has: Shift smooths, Alt turns the brush around
    if (p.shift) mode = 'smooth'; else if (p.alt) mode = mode === 'raise' ? 'lower' : mode === 'lower' ? 'raise' : mode;
    r = s.dab(mode, b, dt, this.level);
    if (!r) return;
    this.dirty = unionRect(this.dirty, r);
    this.ed.stage.heightsChanged(r);
    // Raising moves the ground under the cursor
    this.since += dt;
    if (this.since > 0.1) { this.since = 0; this.ed.stage.resnapNear(b.x, b.z, b.radius); }
  }
  private heightBefore(x: number, z: number): number {
    const g = this.sculptor!.grid, c = g.size / (g.n - 1), i = Math.round((x + g.size / 2) / c), j = Math.round((z + g.size / 2) / c);
    return this.before![Math.min(g.n - 1, Math.max(0, j)) * g.n + Math.min(g.n - 1, Math.max(0, i))];
  }
  up(): void {
    if (!this.working) return;
    this.working = false; this.ramp = null;
    const { ed } = this;
    if (!this.dirty) return;
    this.dirty = null; this.before = null;
    const delta = ed.stage.sculptDelta(), t = ed.map.terrain;
    if (!delta || !t) return;
    const sculpt = encodeSculpt(delta);
    const map = { ...ed.map, terrain: { ...t, ...(sculpt ? { sculpt } : {}) } };
    if (!sculpt) delete map.terrain.sculpt;
    ed.stage.adopt(map);
    ed.edit(L('Sculpt terrain', 'Araziyi şekillendir'), () => map);
    ed.stage.resnapNear(0, 0, 1e6);
    ed.stage.replant();
  }
  cancel(): boolean {
    if (!this.working) return false;
    this.working = false; this.ramp = null;
    const g = this.sculptor?.grid;
    if (g && this.before && this.dirty) { g.heights.set(this.before); this.ed.stage.heightsChanged(this.dirty); this.ed.stage.resnapNear(0, 0, 1e6); }
    this.dirty = null; this.before = null;
    return true;
  }
  override draw(o: Overlay): void {
    super.draw(o);
    if (this.ramp && this.at) {
      const a: Vec3 = [this.ramp.x, this.ramp.y, this.ramp.z], b: Vec3 = [this.at.x, this.at.y, this.at.z];
      o.poly([a, b], { color: ACCENT, width: 3 });
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      o.text(this.ed.pointer.x + 18, this.ed.pointer.y + 24, `${l.toFixed(0)} m  ${Math.round(Math.abs(Math.atan2(b[1] - a[1], l) * 180) / Math.PI)}°`, '#fff');
    }
  }
  hints(): Hint[] {
    if (this.mode.peek() === 'ramp') return [{ keys: ['Drag'], text: L('from start to end', 'baştan sona sürükle') }, { keys: ['Wheel'], text: L('width', 'genişlik') }, { keys: ['Esc'], text: L('done', 'bitir') }];
    return [
      { keys: ['Drag'], text: L('sculpt', 'şekillendir') }, { keys: ['Wheel'], text: L('size', 'boyut') }, { keys: ['Shift Wheel'], text: L('strength', 'güç') },
      { keys: ['Shift'], text: L('smooth', 'yumuşat') }, { keys: ['Alt'], text: L('lower instead of raise', 'yükseltme yerine alçalt') }, { keys: ['Esc'], text: L('done', 'bitir') },
    ];
  }
}

export class PaintTool extends BrushTool {
  readonly id = 'paint' as const;
  /** Paint channel 0..3, or -1 to erase. */
  readonly channel = signal(0);
  private before: Uint8Array | null = null;
  private touched = false;

  down(p: Pointer): boolean {
    this.working = true;
    const d = this.ed.stage.paint;
    if (!this.aim(p) || !d) { this.working = false; return false; }
    this.before = d.slice();
    this.touched = false;
    return true;
  }
  protected stroke(dt: number): void {
    const d = this.ed.stage.paint, g = this.ed.stage.grid;
    if (!d || !g) return;
    const erase = this.ed.pointer.shift;
    const r = paintDab(d, g.size, erase ? -1 : this.channel.peek(), this.dab(), dt);
    if (r) { this.touched = true; this.ed.stage.paintChanged(r); }
  }
  up(): void {
    if (!this.working) return;
    this.working = false; this.before = null;
    const { ed } = this, d = ed.stage.paint, t = ed.map.terrain;
    if (!this.touched || !d || !t) return;
    const paint = encodePaint(d);
    const map = { ...ed.map, terrain: { ...t, ...(paint ? { paint } : {}) } };
    if (!paint) delete map.terrain.paint;
    ed.stage.adopt(map);
    ed.edit(L('Paint terrain', 'Araziyi boya'), () => map);
  }
  cancel(): boolean {
    if (!this.working) return false;
    this.working = false;
    const d = this.ed.stage.paint;
    if (d && this.before && this.touched) { d.set(this.before); this.ed.stage.paintChanged({ x0: 0, z0: 0, x1: 511, z1: 511 }); }
    this.before = null;
    return true;
  }
  hints(): Hint[] {
    return [{ keys: ['Drag'], text: L('paint', 'boya') }, { keys: ['Shift'], text: L('erase', 'sil') }, { keys: ['Wheel'], text: L('size', 'boyut') }, { keys: ['Shift Wheel'], text: L('strength', 'güç') }, { keys: ['Esc'], text: L('done', 'bitir') }];
  }
}
