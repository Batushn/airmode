// Pointing, boxes, handles: selects things and moves them.
import * as THREE from 'three';
import { L } from '../../core/i18n';
import type { ObjectDef, Vec3 } from '../../core/types';
import { ACCENT, INK, PLATE, getPrefab, isCircuit, type Editor } from '../editor';
import { planeHit, type GizmoDrag, type Handle } from '../gizmo';
import type { Overlay } from '../overlay';
import * as X from '../xform';
import type { Hint, Pointer, Tool } from './tool';

const LABEL = { move: L('Move', 'Taşı'), rotate: L('Rotate', 'Döndür'), scale: L('Scale', 'Ölçekle') };
/** Pull distance in pixels before a click turns into a drag. */
const SLOP = 5;

interface Drag { kind: 'gizmo' | 'slide'; start: Map<string, X.Xform>; lead: string; gizmo?: GizmoDrag; from?: THREE.Vector3; neighbours: X.Obb[]; own: X.Obb | null; /** follow the terrain when moved sideways */ snapped: ReadonlySet<string>; pivot: Vec3 }

export class SelectTool implements Tool {
  readonly id = 'select' as const;
  private press: { x: number; y: number; ref: string | null; mine: boolean } | null = null;
  private boxTo: { x: number; y: number } | null = null;
  private dragging: Drag | null = null;
  private guides: [Vec3, Vec3][] = [];
  /** What the drag did so far, shown next to the cursor. */
  private readout = '';
  hovered: string | null = null;
  /** Clickable plates of the last frame: gate numbers, start blocks, spots. */
  private plates: { ref: string; object?: string; x: number; y: number; w: number; h: number }[] = [];
  constructor(private readonly ed: Editor) {}

  // ── finding

  pickPlate(x: number, y: number): { ref: string; object?: string } | null {
    for (let i = this.plates.length - 1; i >= 0; i--) { const p = this.plates[i]; if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) return p; }
    return null;
  }
  private find(p: Pointer): string | null {
    const plate = this.pickPlate(p.x, p.y);
    if (plate) return plate.object ? X.refObject(plate.object) : plate.ref;
    const h = this.ed.hit(p, this.ed.locked.peek());
    if (h?.object) return X.refObject(h.object);
    // A gate is mostly air: its opening counts as the gate when nothing else is there
    const i = this.ed.gateAt(p, h?.distance), c = this.ed.course.peek();
    if (i < 0 || !c) return null;
    const id = c.gates[i].object;
    return !id ? X.refGate(c.id, i) : this.ed.locked.peek().has(id) || this.ed.hidden.peek().has(id) ? null : X.refObject(id);
  }

  // ── pointer

  hover(p: Pointer): void {
    this.refreshGizmo();
    this.ed.gizmo.hover = this.ed.gizmo.pick(this.ed.overlay, p.x, p.y);
    this.lookup = true;
  }
  /** Rays against every triangle are too much for each mouse event: at most one per frame. */
  private lookup = false;
  update(): void {
    this.refreshGizmo();
    if (!this.lookup) return;
    this.lookup = false;
    const was = this.hovered;
    this.hovered = this.ed.inside && !this.ed.gizmo.hover && !this.press ? this.find(this.ed.pointer) : null;
    if (was !== this.hovered) this.ed.refreshHints();
  }
  /** Would a drag from here move something? If not, a finger turns the view instead. */
  grabs(p: Pointer): boolean {
    this.refreshGizmo();
    const ref = this.ed.gizmo.pick(this.ed.overlay, p.x, p.y) ? '' : this.find(p);
    return ref === '' || (ref !== null && this.ed.sel.includes(ref));
  }
  down(p: Pointer): boolean {
    this.refreshGizmo();
    const g = this.ed.gizmo;
    const h = p.shift ? null : g.pick(this.ed.overlay, p.x, p.y);
    if (h && this.beginGizmo(h, p)) return true;
    const ref = this.find(p);
    this.press = { x: p.x, y: p.y, ref, mine: ref !== null && this.ed.sel.includes(ref) };
    return true;
  }
  drag(p: Pointer): void {
    if (this.dragging) { this.moveDrag(p); return; }
    const s = this.press;
    if (!s) return;
    if (!this.boxTo && Math.hypot(p.x - s.x, p.y - s.y) < SLOP) return;
    if (!this.boxTo && s.mine && !p.shift && !p.ctrl) { this.beginSlide(s.ref!, s); this.moveDrag(p); return; }
    this.boxTo = { x: p.x, y: p.y };
  }
  up(p: Pointer): void {
    const s = this.press;
    this.press = null;
    if (this.dragging) { this.endDrag(); return; }
    if (this.boxTo && s) { this.finishBox(s, this.boxTo, p); this.boxTo = null; return; }
    if (!s) return;
    if (!s.ref) { if (!p.shift && !p.ctrl) this.ed.setSelection([]); return; }
    // Alt picks one member out of a group
    this.ed.setSelection([s.ref], p.shift || p.ctrl ? 'toggle' : 'set', !p.alt);
  }
  cancel(): boolean {
    if (this.dragging) { this.ed.history.cancel(); this.dragging = null; this.ed.gizmo.active = null; this.guides = []; this.press = null; this.readout = ''; return true; }
    if (this.boxTo) { this.boxTo = null; this.press = null; return true; }
    return false;
  }
  leave(): void { this.cancel(); this.ed.gizmo.visible = false; this.ed.gizmo.hover = null; this.hovered = null; }
  enter(): void { this.refreshGizmo(); }

  private finishBox(a: { x: number; y: number }, b: { x: number; y: number }, p: Pointer): void {
    const { ed } = this, o = ed.overlay;
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    const locked = ed.locked.peek(), hidden = ed.hidden.peek();
    const hit: string[] = [];
    for (const obj of ed.map.objects) {
      if (locked.has(obj.id) || hidden.has(obj.id)) continue;
      const box = ed.stage.bounds(obj.id);
      if (!box) continue;
      const c = X.objectXform(obj, ed.ground).pos;
      const q = o.project((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, (box.min.z + box.max.z) / 2) ?? o.project(...c);
      if (q && q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1) hit.push(X.refObject(obj.id));
    }
    for (const pl of this.plates) if (!pl.object && pl.x + pl.w / 2 >= x0 && pl.x + pl.w / 2 <= x1 && pl.y + pl.h / 2 >= y0 && pl.y + pl.h / 2 <= y1) hit.push(pl.ref);
    ed.setSelection(hit, p.shift || p.ctrl ? 'add' : 'set');
  }

  // ── gizmo

  refreshGizmo(): void {
    const { ed } = this, g = ed.gizmo, sel = ed.sel;
    if (this.dragging) return;
    g.visible = sel.length > 0 && ed.active === this;
    if (!g.visible) return;
    const lead = sel[sel.length - 1];
    const x = X.getXform(ed.map, lead, ed.ground);
    if (!x) { g.visible = false; return; }
    if (sel.length === 1) g.pivot.set(...x.pos); else g.pivot.set(...ed.selectionCenter());
    if (ed.prefs.peek().space === 'local' || g.mode === 'scale') X.toQuat(x.rot, g.frame); else g.frame.identity();
    const only = new Set(sel.map((r) => r[0]));
    // Start blocks stand upright, single openings can be resized but have no depth
    g.allow = (h) => (only.has('s') || only.has('p') ? h !== 'rx' && h !== 'rz' && h[0] !== 's' : only.has('g') ? h !== 'sz' && h !== 's' : true);
  }
  private neighbours(skip: ReadonlySet<string>): X.Obb[] {
    const { ed } = this, out: X.Obb[] = [];
    if (skip.size > 30) return out;
    for (const o of ed.map.objects) {
      if (skip.has(o.id)) continue;
      const i = ed.stage.info(o.id);
      if (i) out.push(X.obbOf(X.objectXform(o, ed.ground), i.bounds));
    }
    return out;
  }
  private begin(kind: Drag['kind'], lead: string, label = LABEL.move): Drag {
    const { ed } = this;
    const start = ed.xforms(), ids = ed.selectedIds();
    let own: X.Obb | null = null;
    if (start.size === 1 && lead[0] === 'o') { const i = ed.stage.info(lead.slice(2)); if (i) own = X.obbOf(start.get(lead)!, i.bounds); }
    if (!own) { const b = ed.selectionBox(); if (b) { const c = b.getCenter(new THREE.Vector3()), h = b.getSize(new THREE.Vector3()).multiplyScalar(0.5); own = { center: [c.x, c.y, c.z], half: [h.x, h.y, h.z], yaw: 0 }; } }
    const d: Drag = { kind, start, lead, neighbours: ids.size ? this.neighbours(ids) : [], own, snapped: new Set([...start.keys()].filter((r) => ed.isSnapped(r))), pivot: [ed.gizmo.pivot.x, ed.gizmo.pivot.y, ed.gizmo.pivot.z] };
    ed.history.begin(label);
    this.dragging = d;
    return d;
  }
  private beginGizmo(h: Handle, p: Pointer): boolean {
    const { ed } = this;
    const g = ed.gizmo.start(h, ed.overlay, p.x, p.y);
    if (!g) { ed.gizmo.active = null; return false; }
    // Shift-drag on a handle would be a duplicate in some programs; Ctrl+D is easier to find, so there is only one way
    this.begin('gizmo', ed.sel[ed.sel.length - 1], h[0] === 'r' ? LABEL.rotate : h[0] === 's' ? LABEL.scale : LABEL.move).gizmo = g;
    return true;
  }
  private beginSlide(ref: string, from: { x: number; y: number }): void {
    const d = this.begin('slide', ref);
    const x = d.start.get(ref)!;
    const ray = this.ed.ray(from);
    d.from = planeHit(new THREE.Vector3(...x.pos), new THREE.Vector3(0, 1, 0), ray, 0.03) ?? new THREE.Vector3(...x.pos);
  }

  private moveDrag(p: Pointer): void {
    const d = this.dragging!, { ed } = this, pr = ed.prefs.peek();
    const lead = d.start.get(d.lead)!;
    // Ctrl flips grid and angle snapping while it is held
    const grid = pr.gridOn !== p.ctrl ? pr.grid : 0, angle = pr.angleOn !== p.ctrl ? pr.angle : 0;
    const ray = ed.ray(p);
    this.guides = [];
    this.readout = '';
    const pivot = ed.gizmo.pivot.clone();
    const put = (fn: (x: X.Xform) => X.Xform, level: boolean, refit?: (o: ObjectDef) => ObjectDef): void => {
      const list = new Map([...d.start].map(([r, x]) => { const n = fn(x); return [r, level && d.snapped.has(r) ? X.followGround(x, n, ed.ground) : n]; }));
      let base = ed.history.base;
      if (refit) base = { ...base, objects: base.objects.map((o) => (d.start.has(X.refObject(o.id)) ? refit(o) : o)) };
      ed.history.preview(X.setXforms(base, list, ed.ground));
    };
    const h = d.gizmo?.handle;
    if (h && (h[0] === 'r')) {
      const r = d.gizmo!.move(ray, p.x, p.y);
      if (r?.angle === undefined || !r.axis) return;
      let a = r.angle;
      // One upright object snaps to round headings, everything else to round steps
      if (angle) a = h === 'ry' && d.start.size === 1 && !lead.rot[0] && !lead.rot[2] ? X.snapTo(lead.rot[1] + a, angle) - lead.rot[1] : X.snapTo(a, angle);
      const q = new THREE.Quaternion().setFromAxisAngle(r.axis, (a * Math.PI) / 180);
      put((x) => X.rotatedAround(x, d.start.size === 1 ? lead.pos : d.pivot, q), h === 'ry');
      this.readout = `${X.round(X.wrapDeg(a), 0.1)}°`;
      return;
    }
    if (h && h[0] === 's') {
      const r = d.gizmo!.move(ray, p.x, p.y);
      if (!r?.scale) return;
      const k = r.scale.map((v) => (grid ? Math.max(0.05, X.snapTo(v, 0.05)) : v)) as Vec3;
      const frame = X.toQuat(lead.rot);
      put((x) => X.scaledAround(x, d.pivot, k, frame), false);
      this.readout = `×${X.round(Math.max(...k) === 1 ? Math.min(...k) : Math.max(...k), 0.01)}`;
      return;
    }
    let delta: THREE.Vector3;
    let surface: { terrain: boolean } | null = null;
    if (h === 'free') {
      const hit = ed.hit(p, ed.selectedIds());
      if (!hit) return;
      delta = hit.point.clone().sub(new THREE.Vector3(...lead.pos));
      if (d.start.size > 1) delta.copy(hit.point).sub(new THREE.Vector3(...d.pivot));
      surface = { terrain: hit.object === null && ed.hasTerrain && pr.ground };
      if (grid) { delta.x = X.snapTo(lead.pos[0] + delta.x, grid) - lead.pos[0]; delta.z = X.snapTo(lead.pos[2] + delta.z, grid) - lead.pos[2]; }
      if (pr.normal && d.start.size === 1 && d.lead[0] === 'o') {
        const n: Vec3 = [hit.normal.x, hit.normal.y, hit.normal.z];
        put((x) => ({ ...X.translated(x, [delta.x, delta.y, delta.z]), rot: X.alignToNormal(x.rot[1], n) }), false, (o) => ({ ...o, snap: surface!.terrain || undefined }));
        this.readout = '';
        return;
      }
    } else if (h) {
      const r = d.gizmo!.move(ray, p.x, p.y);
      if (!r?.translate) return;
      delta = r.translate;
      if (grid) {
        if (ed.prefs.peek().space === 'world') {
          const s = (k: 0 | 1 | 2, v: number): number => (Math.abs(v) < 1e-9 ? 0 : X.snapTo(lead.pos[k] + v, grid) - lead.pos[k]);
          delta.set(s(0, delta.x), s(1, delta.y), s(2, delta.z));
        } else { const l = delta.length(); if (l > 0) delta.multiplyScalar(X.snapTo(l, grid) / l); }
      }
    } else {
      const q = planeHit(new THREE.Vector3(...lead.pos), new THREE.Vector3(0, 1, 0), ray, 0.03);
      if (!q) return;
      delta = q.sub(d.from!);
      delta.y = 0;
      if (grid) { delta.x = X.snapTo(lead.pos[0] + delta.x, grid) - lead.pos[0]; delta.z = X.snapTo(lead.pos[2] + delta.z, grid) - lead.pos[2]; }
    }
    // Neighbours: not on a free grid move, not for lone markers
    const flatMove = !h || h === 'free' || h === 'xz' || h === 'x' || h === 'z';
    if (pr.pieces && !p.alt && d.own && d.neighbours.length && flatMove) {
      const m: X.Obb = { ...d.own, center: [d.own.center[0] + delta.x, d.own.center[1] + delta.y, d.own.center[2] + delta.z] };
      const reach = Math.min(1.5, Math.max(ed.map.scale === 'whoop' ? 0.03 : 0.12, ed.overlay.scaleAt(pivot) * 12));
      const s = X.snapToNeighbours(m, near(d.neighbours, m, reach), reach);
      if (s && (h !== 'x' || Math.abs(s.delta[2]) < 1e-3) && (h !== 'z' || Math.abs(s.delta[0]) < 1e-3)) { delta.x += s.delta[0]; delta.z += s.delta[2]; if (h === 'free' || !h) delta.y += Math.abs(s.delta[1]) < reach && !ed.hasTerrain ? s.delta[1] : 0; this.guides = s.guides; }
    }
    put((x) => X.translated(x, [delta.x, delta.y, delta.z]), Math.abs(delta.y) < 1e-6, surface ? (o) => ({ ...o, snap: surface!.terrain || undefined }) : undefined);
    const dist = Math.hypot(delta.x, delta.y, delta.z);
    this.readout = `${dist.toFixed(dist < 10 ? 2 : 1)} m`;
  }
  private endDrag(): void {
    this.ed.history.commit();
    this.dragging = null;
    this.ed.gizmo.active = null;
    this.guides = [];
    this.readout = '';
    this.refreshGizmo();
  }

  // ── picture

  /** Gate numbers, course line, start blocks, spots. Always visible, whatever the tool. */
  drawMarkers(o: Overlay): void {
    const { ed } = this;
    this.plates = [];
    const map = ed.map, course = ed.course.peek(), sel = new Set(ed.sel), tab = ed.tab.peek();
    const strong = tab === 'course' || ed.tool.peek() === 'gate';
    const line = ed.line.peek();
    if (line && line.points.length > 1) o.poly(line.points, { color: ACCENT, width: strong ? 3 : 2, alpha: strong ? 0.85 : 0.35 });
    if (course) {
      const gates = ed.resolvedGates();
      if (!line && gates.length > 1 && strong) {
        const c = gates.map((g) => { const e = g.matrix.elements; return [e[12], e[13], e[14]] as Vec3; });
        o.poly(c, { color: ACCENT, width: 2, dash: [7, 6], alpha: 0.7 }, isCircuit(course));
      }
      gates.forEach((g, i) => {
        const def = course.gates[i];
        if (!def || (def.object && ed.hidden.peek().has(def.object))) return;
        const e = g.matrix.elements;
        const ref = def.object ? X.refObject(def.object) : X.refGate(course.id, i);
        const on = sel.has(ref);
        // Opening with an arrow in the direction of flight
        const [w, h] = g.size, m = g.matrix, V = (x: number, y: number, z: number): Vec3 => { const v = new THREE.Vector3(x, y, z).applyMatrix4(m); return [v.x, v.y, v.z]; };
        if (strong || on || !def.object) {
          o.poly([V(-w / 2, -h / 2, 0), V(w / 2, -h / 2, 0), V(w / 2, h / 2, 0), V(-w / 2, h / 2, 0)], { color: on ? PLATE : ACCENT, width: on ? 2.5 : 1.75, dash: def.object ? undefined : [6, 5], alpha: strong ? 0.95 : 0.6 }, true);
          const a = Math.min(w, h) * 0.5, tip = V(0, 0, -a * 1.7);
          o.poly([V(0, 0, 0), tip], { color: ACCENT, width: 2.5 });
          o.poly([V(-a * 0.35, 0, -a * 1.2), tip, V(a * 0.35, 0, -a * 1.2)], { color: ACCENT, width: 2.5 });
        }
        // The number hangs over the gate, so it hides neither the opening nor the handles
        const top = new THREE.Vector3(e[12], e[13] + Math.max(h, w) * 0.5 + h * 0.35, e[14]);
        const q = o.project(top.x, top.y, top.z);
        if (!q || q.depth > 900) return;
        const size = strong ? 15 : 12;
        const r = o.plate(q.x, q.y - 14, i === 0 ? (isCircuit(course) ? '1 ⚑' : '1') : String(i + 1), { bg: on ? ACCENT : PLATE, ink: INK, size });
        this.plates.push({ ref, object: def.object, ...r });
      });
    }
    map.spawns.forEach((s, i) => {
      const ref = X.refSpawn(i), x = X.getXform(map, ref, ed.ground)!;
      const on = sel.has(ref), k = map.scale === 'whoop' ? 0.12 : 0.55;
      const [dx, dz] = X.dirOf(s.yaw), y = x.pos[1];
      const P = (f: number, r: number): Vec3 => [x.pos[0] + dx * f * k - dz * r * k, y, x.pos[2] + dz * f * k + dx * r * k];
      const pts = [P(1.7, 0), P(-1, 1), P(-0.45, 0), P(-1, -1)];
      const q = o.project(...x.pos);
      if (!q || q.depth > 900) return;
      o.fill(pts, on ? ACCENT : '#43c07c', 0.75);
      o.poly(pts, { color: INK, width: 1.5 }, true);
      this.plates.push({ ref, ...o.plate(q.x, q.y + 20, 'START', { bg: on ? ACCENT : '#14733f', ink: on ? INK : '#fff', size: 11 }) });
    });
    if (tab === 'map') map.spots?.forEach((s, i) => {
      const q = o.project(...s.pos);
      if (!q) return;
      const ref = X.refSpot(i);
      this.plates.push({ ref, ...o.plate(q.x, q.y, ed.text(s.name), { bg: sel.has(ref) ? ACCENT : '#1c5fa8', ink: sel.has(ref) ? INK : '#fff', size: 11 }) });
    });
    if (tab === 'map' || tab === 'course') {
      const r = map.bounds.radius;
      o.circle(new THREE.Vector3(0, ed.ground(0, 0), 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), r, { color: '#f0503c', width: 1.5, dash: [10, 8], alpha: 0.6 }, 0, Math.PI * 2, 128);
    }
  }
  drawSelection(o: Overlay, handles = true): void {
    const { ed } = this;
    const boxes: [THREE.Matrix4, THREE.Box3][] = [];
    for (const r of ed.sel) {
      const id = r[0] === 'o' ? r.slice(2) : '', m = id && ed.stage.matrix(id), i = id && ed.stage.info(id);
      if (m && i) boxes.push([m, i.bounds]);
    }
    if (boxes.length > 400) o.marks(boxes, ACCENT);
    else if (boxes.length > 60) o.manyCorners(boxes, { color: ACCENT, width: 1.25 }, 0.12);
    else for (const [m, b] of boxes) { o.box(m, b, { color: 'rgb(17 23 26 / .5)', width: 3 }); o.box(m, b, { color: ACCENT, width: 1.5 }); }
    if (handles) ed.gizmo.draw(o);
  }
  draw(o: Overlay): void {
    const { ed } = this;
    if (this.hovered && !ed.sel.includes(this.hovered) && this.hovered[0] === 'o') {
      const id = this.hovered.slice(2), m = ed.stage.matrix(id), i = ed.stage.info(id);
      if (m && i) { o.corners(m, i.bounds, { color: '#ffffff', width: 1.75, alpha: 0.9 }); }
      const def = ed.object(id), pf = def && getPrefab(def.prefab);
      if (pf) o.text(ed.pointer.x + 16, ed.pointer.y + 18, ed.text(pf.name), '#ffffff');
    }
    this.drawSelection(o);
    for (const [a, b] of this.guides) o.poly([a, b], { color: '#45c4c0', width: 3 });
    if (this.boxTo && this.press) o.rect(this.press, this.boxTo, ACCENT);
    if (this.readout) o.plate(ed.pointer.x + 34, ed.pointer.y - 18, this.readout, { bg: INK, ink: '#fff', size: 13 });
  }
  hints(): Hint[] {
    if (!this.ed.sel.length) return [
      { keys: ['Click'], text: L('select', 'seç') }, { keys: ['Drag'], text: L('select an area', 'alan seç') }, { keys: ['W A S D'], text: L('fly', 'uç') },
      { keys: ['Right drag'], text: L('look around', 'etrafa bak') }, { keys: ['G'], text: L('place gates', 'kapı yerleştir') }, { keys: ['P'], text: L('test flight', 'deneme uçuşu') },
    ];
    return [
      { keys: ['1', '2', '3'], text: L('move, turn, scale', 'taşı, döndür, ölçekle') }, { keys: ['R'], text: L('turn a step', 'bir adım döndür') }, { keys: ['Ctrl D'], text: L('duplicate', 'çoğalt') },
      { keys: ['V'], text: L('drop to ground', 'zemine indir') }, { keys: ['F'], text: L('focus', 'odaklan') }, { keys: ['Del'], text: L('delete', 'sil') },
    ];
  }
  cursor(): string { return this.hovered ? 'pointer' : ''; }
}

function near(list: readonly X.Obb[], m: X.Obb, reach: number): X.Obb[] {
  const r = Math.hypot(...m.half) + reach;
  return list.filter((o) => Math.hypot(o.center[0] - m.center[0], o.center[1] - m.center[1], o.center[2] - m.center[2]) < r + Math.hypot(...o.half));
}
