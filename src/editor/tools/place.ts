// Puts prefabs into the map: one per click with a live preview, or many with a brush.
import * as THREE from 'three';
import { signal } from '@preact/signals';
import { L } from '../../core/i18n';
import type { ObjectDef, PrefabParams, Vec3 } from '../../core/types';
import { ACCENT, getPrefab, type Editor } from '../editor';
import * as ops from '../ops';
import type { Overlay } from '../overlay';
import { GHOST, type Hit } from '../stage';
import * as X from '../xform';
import type { Hint, Pointer, Tool } from './tool';

export interface BrushOptions { on: boolean; radius: number; spacing: number; scaleMin: number; scaleMax: number; turn: boolean }

export class PlaceTool implements Tool {
  readonly id = 'place' as const;
  prefab = '';
  params: PrefabParams | undefined;
  /** Drag and drop from the library places one piece and goes back to selecting. */
  once = false;
  readonly brush = signal<BrushOptions>({ on: false, radius: 6, spacing: 3, scaleMin: 0.85, scaleMax: 1.15, turn: true });
  private yaw = 0;
  private scale = 1;
  private lift = 0;
  private spot: Omit<ObjectDef, 'id'> | null = null;
  private center: THREE.Vector3 | null = null;
  private normal = new THREE.Vector3(0, 1, 0);
  private guides: [Vec3, Vec3][] = [];
  private stroke: { placed: THREE.Vector3[]; ids: () => string } | null = null;
  private stale = false;
  constructor(private readonly ed: Editor) {}

  arm(prefab: string, params?: PrefabParams): void {
    if (prefab !== this.prefab) { this.scale = 1; this.lift = 0; }
    this.prefab = prefab;
    this.params = params;
    this.once = false;
    this.stale = true;
  }
  enter(): void { this.stale = true; this.ed.history.select([]); }
  leave(): void { this.ed.stage.setGhost(null); this.spot = null; this.stroke = null; this.once = false; }

  hover(_p: Pointer): void { this.stale = true; }
  private refresh(): void {
    const { ed } = this;
    if (!ed.inside) { ed.stage.setGhost(null); this.spot = null; this.center = null; return; }
    const hit = ed.hit();
    if (!hit) { ed.stage.setGhost(null); this.spot = null; this.center = null; return; }
    this.center = hit.point; this.normal = hit.normal;
    if (this.brush.peek().on) { ed.stage.setGhost(null); return; }
    // Alt or "lean along the surface" hang a piece on the wall
    const on = ed.pointer.alt || ed.prefs.peek().normal ? hit : standBeside(ed, hit, this.yaw, this.scale);
    this.spot = this.resolve(on.point, on.normal, on.object === null, ed.pointer);
    ed.stage.setGhost(this.spot);
  }
  /** Grid, ground, surface direction and neighbours turn a point into a placement. */
  resolve(point: THREE.Vector3, normal: THREE.Vector3, onGround: boolean, p: Pick<Pointer, 'alt' | 'ctrl'>, yaw = this.yaw, scale = this.scale): Omit<ObjectDef, 'id'> {
    const { ed } = this, pr = ed.prefs.peek();
    const at: Vec3 = [point.x, point.y, point.z];
    if (pr.gridOn !== p.ctrl) { at[0] = X.snapTo(at[0], pr.grid); at[2] = X.snapTo(at[2], pr.grid); if (onGround) at[1] = ed.ground(at[0], at[2]); }
    const tilt = pr.normal && normal.y > -0.99 ? X.alignToNormal(yaw, [normal.x, normal.y, normal.z]) : ([0, yaw, 0] as Vec3);
    let x: X.Xform = { pos: [at[0], at[1] + this.lift, at[2]], rot: tilt, scale: [scale, scale, scale] };
    this.guides = [];
    const own = ed.stage.info(GHOST);
    if (pr.pieces && !p.alt && own && !tilt[0] && !tilt[2]) {
      const m = X.obbOf(x, own.bounds);
      const reach = Math.min(1.5, Math.max(ed.map.scale === 'whoop' ? 0.03 : 0.12, ed.overlay.scaleAt(point) * 14));
      const others: X.Obb[] = [];
      const r = Math.hypot(...m.half) + reach;
      for (const o of ed.map.objects) {
        const b = ed.stage.bounds(o.id);
        if (!b || b.distanceToPoint(point) > r) continue;
        const i = ed.stage.info(o.id);
        if (i) others.push(X.obbOf(X.objectXform(o, ed.ground), i.bounds));
      }
      const s = X.snapToNeighbours(m, others, reach);
      if (s) {
        // On terrain only the sideways part counts, otherwise walls climb out of a slope
        const dy = onGround && ed.hasTerrain ? 0 : s.delta[1];
        x = { ...x, pos: [x.pos[0] + s.delta[0], x.pos[1] + dy, x.pos[2] + s.delta[2]], rot: [0, s.yaw ?? yaw, 0] };
        this.guides = s.guides;
      }
    }
    const snap = onGround && ed.hasTerrain && pr.ground;
    const def: ObjectDef = X.withXform({ id: '', prefab: this.prefab, pos: [0, 0, 0], ...(this.params ? { params: this.params } : {}), ...(snap ? { snap: true } : {}) }, x, ed.ground);
    const { id: _, ...rest } = def;
    return rest;
  }
  /** Adds the piece under the cursor. */
  put(): string | null {
    this.refresh();
    if (!this.spot) return null;
    const { ed } = this, spot = this.spot;
    const id = ops.idSource(ed.map)();
    ed.edit(L('Place', 'Yerleştir'), (m) => ops.addObjects(m, [{ ...spot, id }]), { sel: this.once ? [X.refObject(id)] : [] });
    return id;
  }

  down(p: Pointer): boolean {
    if (this.brush.peek().on) {
      this.refresh();
      this.ed.history.begin(L('Brush', 'Fırça'));
      this.stroke = { placed: [], ids: ops.idSource(this.ed.map) };
      this.dab(p);
      return true;
    }
    this.put();
    return true;
  }
  drag(p: Pointer): void { this.stale = true; if (this.stroke) this.dab(p); }
  up(): void { if (this.stroke) { this.stroke = null; this.ed.history.commit(); } }
  cancel(): boolean { if (this.stroke) { this.stroke = null; this.ed.history.cancel(); return true; } return false; }

  /** Fills the circle until the spacing is used up. */
  private dab(p: Pointer): void {
    const { ed } = this, b = this.brush.peek(), s = this.stroke!;
    const hit = ed.hit(p, new Set(ed.map.objects.map((o) => o.id).filter((id) => ed.object(id)?.prefab === this.prefab)));
    if (!hit) return;
    this.center = hit.point; this.normal = hit.normal;
    const others = ed.map.objects.filter((o) => o.prefab === this.prefab).map((o) => o.pos);
    const add: ObjectDef[] = [];
    const tries = Math.min(24, Math.ceil((b.radius / b.spacing) ** 2 * 1.5) + 1);
    for (let i = 0; i < tries; i++) {
      const a = Math.random() * Math.PI * 2, r = i === 0 && !s.placed.length ? 0 : Math.sqrt(Math.random()) * b.radius;
      const x = hit.point.x + Math.cos(a) * r, z = hit.point.z + Math.sin(a) * r;
      if (others.some((q) => Math.hypot(q[0] - x, q[2] - z) < b.spacing) || s.placed.some((q) => Math.hypot(q.x - x, q.z - z) < b.spacing)) continue;
      const y = ed.hasTerrain && !hit.object ? ed.ground(x, z) : hit.point.y;
      const point = new THREE.Vector3(x, y, z);
      const n = ed.hasTerrain && !hit.object ? ed.stage.world.terrain!.normal(x, z, new THREE.Vector3()) : hit.normal;
      const scale = X.round(b.scaleMin + Math.random() * Math.max(0, b.scaleMax - b.scaleMin), 0.01);
      const spot = this.resolve(point, n, !hit.object, { alt: true, ctrl: ed.prefs.peek().gridOn }, b.turn ? Math.round(Math.random() * 360) : this.yaw, scale);
      s.placed.push(point);
      add.push({ ...spot, id: s.ids() });
    }
    if (add.length) ed.history.preview(ops.addObjects(ed.map, add));
  }

  wheel(steps: number, p: Pointer): boolean {
    const { ed } = this, pr = ed.prefs.peek();
    if (this.brush.peek().on) { const b = this.brush.peek(); this.brush.value = { ...b, radius: X.round(Math.min(60, Math.max(0.2, b.radius * Math.pow(1.12, steps))), 0.1) }; return true; }
    if (p.shift) this.lift = X.round(this.lift + steps * (pr.gridOn ? pr.grid : ed.map.scale === 'whoop' ? 0.05 : 0.25));
    else if (p.alt) this.scale = X.round(Math.min(20, Math.max(0.05, this.scale * Math.pow(1.05, steps))), 0.01);
    else this.turn(steps);
    this.stale = true;
    return true;
  }
  turn(steps: number): void { const pr = this.ed.prefs.peek(); this.yaw = X.wrapDeg(this.yaw + steps * (pr.angleOn ? pr.angle : 5)); this.stale = true; }

  update(): void { if (this.stale) { this.stale = false; this.refresh(); } }
  draw(o: Overlay): void {
    const b = this.brush.peek();
    if (b.on && this.center && this.ed.inside) { drawBrush(this.ed, o, this.center, b.radius, this.normal); return; }
    const m = this.spot && this.ed.stage.matrix(GHOST), i = this.spot && this.ed.stage.info(GHOST);
    if (!m || !i) return;
    o.box(m, i.bounds, { color: ACCENT, width: 1.75, dash: [6, 5] });
    for (const [a, c] of this.guides) o.poly([a, c], { color: '#45c4c0', width: 3 });
    const s = i.bounds.getSize(new THREE.Vector3()).multiplyScalar(this.scale);
    const f = (v: number): string => v.toFixed(v < 1 ? 2 : 1);
    o.text(this.ed.pointer.x + 18, this.ed.pointer.y + 24, `${f(s.x)} × ${f(s.y)} × ${f(s.z)} m${this.yaw ? `  ${this.yaw}°` : ''}${this.lift ? `  ${this.lift > 0 ? '+' : ''}${this.lift} m` : ''}`, '#ffffff');
  }
  hints(): Hint[] {
    if (this.brush.peek().on) return [{ keys: ['Drag'], text: L('paint pieces', 'parçaları boya') }, { keys: ['Wheel'], text: L('brush size', 'fırça boyu') }, { keys: ['Esc'], text: L('done', 'bitir') }];
    return [
      { keys: ['Click'], text: L('place', 'yerleştir') }, { keys: ['Wheel', 'R'], text: L('turn', 'döndür') }, { keys: ['Shift Wheel'], text: L('height', 'yükseklik') },
      { keys: ['Alt Wheel'], text: L('size', 'boyut') }, { keys: ['Alt'], text: L('place freely', 'serbest yerleştir') }, { keys: ['Esc'], text: L('done', 'bitir') },
    ];
  }
  cursor(): string { return 'crosshair'; }
  get name(): string { const d = getPrefab(this.prefab); return d ? this.ed.text(d.name) : this.prefab; }
}

/** The ghost was aimed at a wall: it stands beside it on whatever is below, instead of sticking out of the wall. */
export function standBeside(ed: Editor, hit: Hit, yaw: number, s = 1): Hit {
  const own = ed.stage.info(GHOST);
  if (!own || !hit.object || Math.abs(hit.normal.y) > 0.5) return hit;
  const n = new THREE.Vector3(hit.normal.x, 0, hit.normal.z).normalize();
  const m = X.obbOf({ pos: [hit.point.x, 0, hit.point.z], rot: [0, yaw, 0], scale: [s, s, s] }, own.bounds);
  const c = Math.cos((yaw * Math.PI) / 180), k = Math.sin((yaw * Math.PI) / 180);
  const reach = Math.abs(c * n.x - k * n.z) * m.half[0] + Math.abs(k * n.x + c * n.z) * m.half[2];
  const out = reach - (m.center[0] - hit.point.x) * n.x - (m.center[2] - hit.point.z) * n.z;
  const from = hit.point.clone().addScaledVector(n, Math.max(0.02, out));
  const below = ed.stage.hit(new THREE.Ray(from, new THREE.Vector3(0, -1, 0)));
  return below ? { ...below, normal: new THREE.Vector3(0, 1, 0) } : hit;
}

/** Circle that follows the terrain. */
export function drawBrush(ed: Editor, o: Overlay, c: THREE.Vector3, radius: number, normal: THREE.Vector3, color = ACCENT, inner = 0): void {
  const ring = (r: number): Vec3[] => Array.from({ length: 65 }, (_, i) => {
    const a = (i / 64) * Math.PI * 2, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
    const flat = c.y - (normal.x * (x - c.x) + normal.z * (z - c.z)) / Math.max(0.2, normal.y);
    return [x, ed.hasTerrain ? ed.ground(x, z) + 0.04 : flat, z];
  });
  const r = ring(radius);
  o.poly(r, { color: 'rgb(17 23 26 / .6)', width: 4 });
  o.poly(r, { color, width: 2 });
  if (inner > 0.02) o.poly(ring(radius * inner), { color, width: 1.25, dash: [4, 5], alpha: 0.7 });
}
