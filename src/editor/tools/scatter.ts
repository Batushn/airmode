// Areas of the scatter rules: draw a stroke or a circle to plant, pull the handles of an existing area, clear a spot.
import { signal } from '@preact/signals';
import * as THREE from 'three';
import { L } from '../../core/i18n';
import type { MapDef, ScatterDef, Vec3 } from '../../core/types';
import { ACCENT, type Editor } from '../editor';
import type { Overlay } from '../overlay';
import { round } from '../xform';
import { drawBrush } from './place';
import type { Hint, Pointer, Tool } from './tool';

export type ScatterMode = 'edit' | 'stroke' | 'circle' | 'clear';
/** What the stroke plants. The panel fills it from a ready-made mix. */
export interface ScatterRecipe { items: ScatterDef['items']; /** per 100 m² */ density: number; min_distance?: number; scale?: [number, number]; slope_max?: number; cluster?: number; align?: number; sink?: number; collide?: boolean }
type Grab = { rule: number; kind: 'center' | 'radius' | 'hx' | 'hz'; dx: number; dz: number };

export const areaSize = (a: ScatterDef['area'], size: number): number => {
  if (!a) return size * size;
  if (a.shape === 'circle') return Math.PI * a.r * a.r;
  if (a.shape === 'rect') return 4 * a.hx * a.hz;
  let l = 0;
  for (let i = 1; i < a.points.length; i++) l += Math.hypot(a.points[i][0] - a.points[i - 1][0], a.points[i][1] - a.points[i - 1][1]);
  return l * a.width + (Math.PI * a.width * a.width) / 4;
};

export class ScatterTool implements Tool {
  readonly id = 'scatter' as const;
  readonly mode = signal<ScatterMode>('stroke');
  /** Selected rule in the list. */
  readonly rule = signal(-1);
  readonly width = signal(16);
  recipe: ScatterRecipe | null = null;
  private at: THREE.Vector3 | null = null;
  private pts: [number, number][] = [];
  private grab: Grab | null = null;
  private stale = false;
  constructor(private readonly ed: Editor) {}

  leave(): void { this.cancel(); this.at = null; }
  private aim(p: { x: number; y: number }): THREE.Vector3 | null { return (this.at = this.ed.hit(p, undefined, true)?.point ?? null); }
  hover(_p: Pointer): void { this.stale = true; }
  update(): void { if (this.stale) { this.stale = false; if (this.ed.inside) this.aim(this.ed.pointer); else this.at = null; } }

  private handles(): { x: number; z: number; kind: Grab['kind'] }[] {
    const a = this.ed.map.scatter[this.rule.peek()]?.area;
    if (!a || a.shape === 'path') return [];
    if (a.shape === 'circle') return [{ x: a.x, z: a.z, kind: 'center' }, { x: a.x + a.r, z: a.z, kind: 'radius' }];
    const c = Math.cos(((a.rot ?? 0) * Math.PI) / 180), s = Math.sin(((a.rot ?? 0) * Math.PI) / 180);
    return [{ x: a.x, z: a.z, kind: 'center' }, { x: a.x + a.hx * c, z: a.z - a.hx * s, kind: 'hx' }, { x: a.x + a.hz * s, z: a.z + a.hz * c, kind: 'hz' }];
  }
  down(p: Pointer): boolean {
    const q = this.aim(p);
    for (const h of this.handles()) {
      const s = this.ed.overlay.project(h.x, this.ed.ground(h.x, h.z), h.z);
      if (s && Math.hypot(s.x - p.x, s.y - p.y) < 13) { this.ed.history.begin(L('Move area', 'Alanı taşı')); this.grab = { rule: this.rule.peek(), kind: h.kind, dx: 0, dz: 0 }; return true; }
    }
    if (!q) return false;
    if (this.mode.peek() === 'edit') return false;
    this.pts = [[round(q.x, 0.1), round(q.z, 0.1)]];
    return true;
  }
  drag(p: Pointer): void {
    const q = this.aim(p);
    if (!q) return;
    if (this.grab) {
      const g = this.grab;
      this.ed.history.preview(patchRule(this.ed.history.base, g.rule, (r) => {
        const a = r.area;
        if (a?.shape === 'circle') return { ...r, area: g.kind === 'center' ? { ...a, x: round(q.x, 0.1), z: round(q.z, 0.1) } : { ...a, r: round(Math.max(0.5, Math.hypot(q.x - a.x, q.z - a.z)), 0.1) } };
        if (a?.shape === 'rect') {
          if (g.kind === 'center') return { ...r, area: { ...a, x: round(q.x, 0.1), z: round(q.z, 0.1) } };
          const t = ((a.rot ?? 0) * Math.PI) / 180, dx = q.x - a.x, dz = q.z - a.z;
          return { ...r, area: g.kind === 'hx' ? { ...a, hx: round(Math.max(0.5, Math.abs(dx * Math.cos(t) - dz * Math.sin(t))), 0.1) } : { ...a, hz: round(Math.max(0.5, Math.abs(dx * Math.sin(t) + dz * Math.cos(t))), 0.1) } };
        }
        return r;
      }));
      return;
    }
    const last = this.pts[this.pts.length - 1];
    if (!last) return;
    if (this.mode.peek() === 'circle') { this.pts = [this.pts[0], [round(q.x, 0.1), round(q.z, 0.1)]]; return; }
    if (Math.hypot(q.x - last[0], q.z - last[1]) > Math.max(0.5, this.width.peek() * 0.3) && this.pts.length < 250) this.pts.push([round(q.x, 0.1), round(q.z, 0.1)]);
  }
  up(): void {
    if (this.grab) { this.grab = null; this.ed.history.commit(); return; }
    const { ed } = this, pts = this.pts, w = this.width.peek();
    this.pts = [];
    if (!pts.length) return;
    if (this.mode.peek() === 'clear') {
      if (!ed.map.scatter.length) return;
      const holes = pts.map(([x, z]) => ({ x, z, r: round(w / 2, 0.1) }));
      ed.edit(L('Clear plants', 'Bitkileri temizle'), (m) => ({ ...m, scatter: m.scatter.map((s) => ({ ...s, exclude: [...(s.exclude ?? []), ...holes].slice(-250) })) }));
      return;
    }
    const r = this.recipe;
    if (!r) { ed.notify(L('Choose what to plant first.', 'Önce ne dikeceğini seç.'), 'warn'); return; }
    const area: ScatterDef['area'] = this.mode.peek() === 'circle'
      ? { shape: 'circle', x: pts[0][0], z: pts[0][1], r: Math.max(1, round(pts[1] ? Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) : w / 2, 0.1)) }
      : pts.length === 1 ? { shape: 'circle', x: pts[0][0], z: pts[0][1], r: round(w / 2, 0.1) } : { shape: 'path', points: pts, width: round(w, 0.1) };
    const { density, ...rest } = r;
    const rule: ScatterDef = { ...structuredClone(rest), area, count: Math.min(5000, Math.max(1, Math.round((areaSize(area, ed.stage.size) * density) / 100))), seed: Math.floor(Math.random() * 1e6) };
    ed.edit(L('Plant', 'Bitki ekle'), (m) => ({ ...m, scatter: [...m.scatter, rule] }));
    this.rule.value = ed.map.scatter.length - 1;
  }
  cancel(): boolean {
    if (this.grab) { this.grab = null; this.ed.history.cancel(); return true; }
    if (this.pts.length) { this.pts = []; return true; }
    return false;
  }
  wheel(steps: number): boolean { this.width.value = round(Math.min(200, Math.max(0.5, this.width.peek() * Math.pow(1.12, steps))), 0.1); return true; }

  draw(o: Overlay): void {
    const { ed } = this, y = (x: number, z: number): number => ed.ground(x, z) + 0.1;
    ed.map.scatter.forEach((r, i) => { if (r.area) this.outline(o, r.area, i === this.rule.peek()); });
    for (const h of this.handles()) { const q = o.project(h.x, y(h.x, h.z), h.z); if (q) o.dot(q.x, q.y, h.kind === 'center' ? 7 : 6, h.kind === 'center' ? '#ffffff' : ACCENT, '#11171a'); }
    const mode = this.mode.peek(), color = mode === 'clear' ? '#f0503c' : ACCENT;
    if (mode === 'circle' && this.pts[1]) this.outline(o, { shape: 'circle', x: this.pts[0][0], z: this.pts[0][1], r: Math.hypot(this.pts[1][0] - this.pts[0][0], this.pts[1][1] - this.pts[0][1]) }, true);
    else if (this.pts.length > 1) this.outline(o, { shape: 'path', points: this.pts, width: this.width.peek() }, true, color);
    if (this.at && mode !== 'edit' && !this.grab) drawBrush(ed, o, this.at, this.width.peek() / 2, new THREE.Vector3(0, 1, 0), color);
  }
  private outline(o: Overlay, a: NonNullable<ScatterDef['area']>, on: boolean, color = on ? ACCENT : '#a3b0b6'): void {
    const { ed } = this, P = (x: number, z: number): Vec3 => [x, ed.ground(x, z) + 0.12, z], s = { color, width: on ? 2.25 : 1.25, alpha: on ? 1 : 0.7 };
    if (a.shape === 'circle') o.poly(Array.from({ length: 65 }, (_, i) => P(a.x + Math.cos((i / 32) * Math.PI) * a.r, a.z + Math.sin((i / 32) * Math.PI) * a.r)), s);
    else if (a.shape === 'rect') {
      const t = ((a.rot ?? 0) * Math.PI) / 180, c = Math.cos(t), n = Math.sin(t), pts: Vec3[] = [];
      const corner = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]];
      for (let k = 0; k < 4; k++) for (let i = 0; i < 12; i++) { const u = (corner[k][0] + ((corner[k + 1][0] - corner[k][0]) * i) / 12) * a.hx, v = (corner[k][1] + ((corner[k + 1][1] - corner[k][1]) * i) / 12) * a.hz; pts.push(P(a.x + u * c + v * n, a.z - u * n + v * c)); }
      o.poly(pts, s, true);
    } else {
      const left: Vec3[] = [], right: Vec3[] = [], w = a.width / 2;
      a.points.forEach((p, i) => {
        const q = a.points[Math.min(a.points.length - 1, i + 1)], b = a.points[Math.max(0, i - 1)], l = Math.hypot(q[0] - b[0], q[1] - b[1]) || 1;
        const nx = -(q[1] - b[1]) / l, nz = (q[0] - b[0]) / l;
        left.push(P(p[0] + nx * w, p[1] + nz * w)); right.push(P(p[0] - nx * w, p[1] - nz * w));
      });
      o.poly([...left, ...right.reverse()], s, true);
    }
  }
  hints(): Hint[] {
    const m = this.mode.peek();
    if (m === 'edit') return [{ keys: ['Drag'], text: L('pull the dots of the area', 'alanın noktalarını çek') }, { keys: ['Esc'], text: L('done', 'bitir') }];
    return [{ keys: ['Drag'], text: m === 'clear' ? L('clear plants', 'bitkileri temizle') : m === 'circle' ? L('draw a circle', 'daire çiz') : L('plant along a stroke', 'çizgi boyunca dik') }, { keys: ['Wheel'], text: L('width', 'genişlik') }, { keys: ['Esc'], text: L('done', 'bitir') }];
  }
  cursor(): string { return this.mode.peek() === 'edit' ? '' : 'crosshair'; }
}
export const patchRule = (m: MapDef, i: number, fn: (r: ScatterDef) => ScatterDef): MapDef => ({ ...m, scatter: m.scatter.map((r, k) => (k === i ? fn(r) : r)) });
