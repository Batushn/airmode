// Clicking points one after the other: a tape measure, and the curve that a row of pieces follows.
import * as THREE from 'three';
import { L } from '../../core/i18n';
import type { Vec3 } from '../../core/types';
import { ACCENT, INK, type Editor } from '../editor';
import type { Overlay } from '../overlay';
import { smoothCurve } from '../xform';
import type { Hint, Pointer, Tool } from './tool';

const len = (a: Vec3, b: Vec3): number => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
const metres = (v: number): string => `${v.toFixed(v < 10 ? 2 : 1)} m`;
const TAPE = '#45c4c0';

export class PathTool implements Tool {
  readonly id = 'path' as const;
  private pts: Vec3[] = [];
  private at: Vec3 | null = null;
  private stale = false;
  /** Gets the finished curve and the points that were clicked. Null: this is the tape measure. */
  private use: ((line: Vec3[], points: Vec3[]) => void) | null = null;
  /** Points that were there before the first click. */
  private given = 0;
  constructor(private readonly ed: Editor) {}

  measure(): void { this.begin(null, []); }
  /** Asks for a curve that starts at `from`, or at the first click. */
  ask(from: Vec3 | null, use: NonNullable<PathTool['use']>): void { this.begin(use, from ? [from] : []); }
  private begin(use: PathTool['use'], pts: Vec3[]): void {
    this.ed.setTool('path');
    this.use = use; this.pts = pts; this.given = pts.length; this.stale = true;
    this.ed.refreshHints();
  }
  get measuring(): boolean { return !this.use; }
  leave(): void { this.pts = []; this.at = null; this.use = null; }
  hover(_p: Pointer): void { this.stale = true; }
  update(): void {
    if (!this.stale) return;
    this.stale = false;
    const { ed } = this;
    // Pieces that are being laid out must not catch the ray of their own curve
    const h = ed.inside ? ed.hit(ed.pointer, this.use ? ed.selectedIds() : undefined) : null;
    this.at = h && [h.point.x, h.point.y, h.point.z];
  }
  down(_p: Pointer): boolean {
    this.stale = true;
    this.update();
    const p = this.at, last = this.pts[this.pts.length - 1];
    if (!p) return false;
    // The second click of a double click ends the curve, like in every drawing program
    if (last && len(p, last) < this.ed.overlay.scaleAt(new THREE.Vector3(...last)) * 6) { this.finish(); return false; }
    this.pts = [...this.pts, p];
    return false;
  }
  finish(): void {
    const { use, pts } = this;
    if (!use || pts.length < 2) return;
    this.ed.setTool('select');
    use(smoothCurve(pts, 0.5), pts);
  }
  /** Takes the last point back. A curve that starts at a piece keeps that point. */
  back(): void { if (this.pts.length > this.given) this.pts = this.pts.slice(0, -1); }
  cancel(): boolean { if (this.use || !this.pts.length) return false; this.pts = []; return true; }

  draw(o: Overlay): void {
    const { ed, at, use } = this, all = at ? [...this.pts, at] : this.pts, color = use ? ACCENT : TAPE;
    if (all.length > 1) {
      o.poly(use ? smoothCurve(all, 0.5) : all, { color: INK, width: 5, alpha: 0.55 });
      o.poly(use ? smoothCurve(all, 0.5) : all, { color, width: 2.5 });
    }
    for (const p of all) { const q = o.project(...p); if (q) o.dot(q.x, q.y, p === at ? 3.5 : 5, color, INK); }
    if (use || all.length < 2) return;
    let total = 0;
    for (let i = 1; i < all.length; i++) {
      const a = all[i - 1], b = all[i], d = len(a, b), q = o.project((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      total += d;
      if (q && all.length > 2 && d > 0.05) o.plate(q.x, q.y, metres(d), { bg: INK, ink: '#fff', size: 12 });
    }
    // Height and slope of the piece that is being pulled out right now
    const a = all[all.length - 2], b = all[all.length - 1], rise = b[1] - a[1], flat = Math.hypot(b[0] - a[0], b[2] - a[2]), q = at ? ed.pointer : o.project(...b);
    if (!q) return;
    o.plate(q.x + 44, q.y - 20, metres(total), { bg: TAPE, ink: INK, size: 15 });
    if (Math.abs(rise) > 0.02) o.text(q.x + 18, q.y + 22, `${rise > 0 ? '↑' : '↓'} ${metres(Math.abs(rise))}   ↔ ${metres(flat)}   ${Math.round((Math.atan2(Math.abs(rise), flat || 1e-9) * 180) / Math.PI)}°`, '#ffffff');
  }
  hints(): Hint[] {
    if (this.use) return [{ keys: ['Click'], text: L('next point of the curve', 'eğrinin sıradaki noktası') }, { keys: ['Enter'], text: L('finish the curve', 'eğriyi bitir') }, { keys: ['Del'], text: L('take a point back', 'son noktayı geri al') }, { keys: ['Esc'], text: L('cancel', 'vazgeç') }];
    return [{ keys: ['Click'], text: L('set a point', 'nokta koy') }, { keys: ['Del'], text: L('take a point back', 'son noktayı geri al') }, { keys: ['Esc'], text: L('clear, then leave', 'temizle, sonra çık') }];
  }
  cursor(): string { return 'crosshair'; }
}
