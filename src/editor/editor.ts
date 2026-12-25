// The map designer without its panels: document, selection, commands, camera and tools. The Preact interface only reads signals and calls methods.
import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import * as THREE from 'three';
import { L, t } from '../core/i18n';
import type { CourseDef, L10n, MapDef, ObjectDef, PrefabParams, Recording, ResolvedGate, Vec3 } from '../core/types';
import type { Engine } from '../render/engine';
import type { ISim } from '../sim/api';
import { composeMatrix } from '../world/gates';
import { getPrefab } from '../world/prefabs/registry';
import type { MapProblem } from '../world/validate';
import { EditorCamera, type CameraState, type FlyKey } from './camera';
import { clipText, parseClip } from './codec';
import { aimCourse, craftFor, estimateCourse, isCircuit, isGate, newCourse, patchCourse, reverseCourse, type LineResult } from './course';
import { Gizmo, type GizmoMode } from './gizmo';
import { History } from './history';
import * as ops from './ops';
import { Overlay } from './overlay';
import { PREFS, savePrefs, type EditorPrefs } from './storage';
import { Stage, type Busy, type Hit } from './stage';
import { GateTool } from './tools/gate';
import { PathTool } from './tools/path';
import { PlaceTool } from './tools/place';
import { PointTool } from './tools/point';
import { ScatterTool } from './tools/scatter';
import { SelectTool } from './tools/select';
import { PaintTool, SculptTool } from './tools/terrain';
import type { Hint, Pointer, Tool, ToolId } from './tools/tool';
import * as X from './xform';

export type Tab = 'build' | 'course' | 'terrain' | 'env' | 'map';
export type SaveState = 'saved' | 'saving' | 'dirty' | 'failed';
export type DialogId = 'help' | 'share' | 'versions' | 'publish' | 'import' | 'array' | 'guide' | null;
export interface FrameStats { triangles: number; calls: number; fps: number; lights: number }
export interface Notice { text: L10n; kind?: 'info' | 'ok' | 'warn' | 'error' }

export interface EditorHost {
  engine: Engine;
  sim: ISim | null;
  /** Full-screen element under the panels. Gets the overlay canvas and the pointer events. */
  view: HTMLElement;
  notify(n: Notice): void;
  /** A map file was dropped on the scene. */
  openFile(f: File): void;
}
/** Everything that survives a test flight or a closed designer. */
export interface EditorMemory { camera: CameraState; tab: Tab; course: string; sel: readonly string[]; locked: string[]; hidden: string[] }

const _box = new THREE.Box3();
/** Last copied pieces, for browsers that do not let a page read the clipboard. Outlives the open map. */
let clipboard = '';
export const ACCENT = '#ffc629';
export const PLATE = '#f1f3f0';
export const INK = '#11171a';

export class Editor {
  readonly history: History;
  readonly cam = new EditorCamera();
  readonly gizmo = new Gizmo();
  readonly overlay: Overlay;
  readonly prefs = signal<EditorPrefs>({ ...PREFS });

  readonly tab = signal<Tab>('build');
  readonly locked = signal<ReadonlySet<string>>(new Set());
  readonly hidden = signal<ReadonlySet<string>>(new Set());
  readonly courseId = signal('');
  readonly save = signal<SaveState>('saved');
  readonly busy = signal<Busy | null>(null);
  readonly line = signal<LineResult | null>(null);
  /** Changes when a gate of the active course was moved, added or turned. */
  readonly gateKey = signal('');
  readonly problems = signal<readonly MapProblem[]>([]);
  readonly stats = signal<FrameStats>({ triangles: 0, calls: 0, fps: 0, lights: 0 });
  readonly hints = signal<readonly Hint[]>([]);
  readonly dialog = signal<DialogId>(null);
  readonly panels = signal(true);
  /** The panel of the step. Only small windows close it, there it would cover the scene. */
  readonly side = signal(true);
  /** Prefab on the cursor of the place tool. */
  readonly armed = signal('');
  readonly gizmoMode = signal<GizmoMode>('move');
  readonly topView = signal(false);
  readonly lightStale = signal(false);
  /** Bumps when bounds or gates of the live world changed, for panels that show them. */
  readonly worldVersion = signal(0);

  readonly select: SelectTool;
  readonly place: PlaceTool;
  readonly gate: GateTool;
  readonly point: PointTool;
  readonly sculpt: SculptTool;
  readonly paint: PaintTool;
  readonly scatter: ScatterTool;
  readonly path: PathTool;
  private readonly _tool = signal<ToolId>('select');
  private readonly tools: Record<ToolId, Tool>;
  readonly course: ReadonlySignal<CourseDef | null>;

  readonly pointer: Pointer = { x: 0, y: 0, dx: 0, dy: 0, shift: false, alt: false, ctrl: false, touch: false };
  inside = false;
  /** True while something is being dragged or flown, background work should wait. */
  get busyHands(): boolean { return this.drag !== null || this.cam.keys.size > 0; }
  private drag: 'tool' | 'look' | 'pan' | 'orbit' | null = null;
  private moved = 0;
  private readonly offs: (() => void)[] = [];
  private time = 0;
  private statTimer = 0;
  private lineTimer: ReturnType<typeof setTimeout> | undefined;
  private suspended = false;
  private frames = 0;
  private readonly canvas = document.createElement('canvas');

  constructor(readonly host: EditorHost, readonly stage: Stage, map: MapDef) {
    this.history = new History(map);
    this.canvas.className = 'ed-overlay';
    host.view.append(this.canvas);
    this.overlay = new Overlay(this.canvas);
    this.select = new SelectTool(this);
    this.place = new PlaceTool(this);
    this.gate = new GateTool(this);
    this.point = new PointTool(this);
    this.sculpt = new SculptTool(this);
    this.paint = new PaintTool(this);
    this.scatter = new ScatterTool(this);
    this.path = new PathTool(this);
    this.tools = { select: this.select, place: this.place, gate: this.gate, point: this.point, sculpt: this.sculpt, paint: this.paint, scatter: this.scatter, path: this.path };
    this.course = computed(() => { const m = this.history.map.value; return m.courses.find((c) => c.id === this.courseId.value) ?? m.courses[0] ?? null; });
    this.cam.extent = this.stage.size;
    this.cam.floor = (x, z) => this.stage.ground(x, z);
    stage.onBusy = (b) => { this.busy.value = b; this.lightStale.value = stage.lightStale; };
    stage.onCourses = () => this.worldChanged();
    this.offs.push(
      effect(() => { const m = this.history.map.value, h = this.hidden.value; stage.apply(m, h); this.lightStale.value = stage.lightStale; }),
      effect(() => { void this.prefs.value; if (this.prefsReady) void savePrefs(this.prefs.value); }),
      effect(() => { void this.history.sel.value; this.refreshHints(); }),
    );
    this.listen();
    this.worldChanged();
  }
  private prefsReady = false;
  setPrefs(p: EditorPrefs): void { this.prefs.value = p; this.cam.speed = p.speed; this.prefsReady = true; }
  patchPrefs(p: Partial<EditorPrefs>): void { this.prefs.value = { ...this.prefs.value, ...p }; if (p.speed) this.cam.speed = p.speed; this.refreshHints(); }

  // ── shorthands

  get map(): MapDef { return this.history.map.peek(); }
  get sel(): readonly string[] { return this.history.sel.peek(); }
  get tool(): ReadonlySignal<ToolId> { return this._tool; }
  get active(): Tool { return this.tools[this._tool.peek()]; }
  readonly ground = (x: number, z: number): number => this.stage.ground(x, z);
  get hasTerrain(): boolean { return !!this.map.terrain; }
  notify(text: L10n, kind?: Notice['kind']): void { this.host.notify({ text, kind }); }
  edit(label: L10n, fn: (m: MapDef) => MapDef, opts?: { key?: string; sel?: readonly string[] }): boolean { return this.history.edit(label, fn, opts); }
  object(id: string): ObjectDef | undefined { return this.map.objects.find((o) => o.id === id); }
  selectedObjects(): ObjectDef[] { const ids = this.selectedIds(); return this.map.objects.filter((o) => ids.has(o.id)); }
  selectedIds(): Set<string> { return new Set(this.sel.filter((r) => r[0] === 'o').map((r) => r.slice(2))); }
  xforms(refs: Iterable<string> = this.sel): Map<string, X.Xform> {
    const out = new Map<string, X.Xform>(), list = [...refs];
    // Looking up thousands of selected pieces one by one takes longer than a frame
    const all = list.length > 8 ? new Map(this.map.objects.map((o) => [X.refObject(o.id), o])) : null;
    for (const r of list) { const o = all?.get(r), x = o ? X.objectXform(o, this.ground) : X.getXform(this.map, r, this.ground); if (x) out.set(r, x); }
    return out;
  }
  /** World box of anything selectable. */
  boxOf(ref: string): THREE.Box3 | null {
    if (ref[0] === 'o') return this.stage.bounds(ref.slice(2));
    const x = X.getXform(this.map, ref, this.ground);
    if (!x) return null;
    const c = new THREE.Vector3(...x.pos);
    const g = X.parseRef(ref);
    const s = g.kind === 'gate' ? Math.max(...(this.map.courses.find((k) => k.id === g.course)?.gates[g.index].size ?? [2, 2])) : 1;
    return new THREE.Box3().setFromCenterAndSize(c, new THREE.Vector3(s, s, s));
  }
  selectionBox(refs: Iterable<string> = this.sel): THREE.Box3 | null {
    const b = new THREE.Box3();
    for (const r of refs) { const x = this.boxOf(r); if (x) b.union(x); }
    return b.isEmpty() ? null : b;
  }
  ray(p: { x: number; y: number } = this.pointer): THREE.Ray { return this.overlay.ray(p.x, p.y); }
  hit(p: { x: number; y: number } = this.pointer, ignore?: ReadonlySet<string>, terrainOnly = false): Hit | null { return this.stage.hit(this.ray(p), ignore, terrainOnly); }

  // ── tools

  setTool(id: ToolId): void {
    const old = this._tool.peek();
    if (old === id) { this.refreshHints(); return; }
    this.tools[old].leave?.();
    this._tool.value = id;
    this.tools[id].enter?.();
    this.refreshHints();
  }
  setTab(t: Tab): void {
    if (this.tab.peek() === t) return;
    this.tab.value = t;
    this.setTool('select');
  }
  refreshHints(): void { this.hints.value = this.active.hints(); this.canvas.style.cursor = this.host.view.style.cursor = this.active.cursor?.() ?? ''; }
  startPlacing(prefab: string, params?: PrefabParams): void {
    const cur = this.prefs.peek().recent;
    this.patchPrefs({ recent: [prefab, ...cur.filter((x) => x !== prefab)].slice(0, 16) });
    this.place.arm(prefab, params);
    this.armed.value = prefab;
    this.setTool('place');
    this.refreshHints();
  }
  toggleFavourite(prefab: string): void {
    const f = this.prefs.peek().favourites;
    this.patchPrefs({ favourites: f.includes(prefab) ? f.filter((x) => x !== prefab) : [...f, prefab] });
  }

  // ── selection

  setSelection(refs: Iterable<string>, mode: 'set' | 'toggle' | 'add' = 'set', groups = true): void {
    const list = groups ? ops.expandGroups(this.map, refs) : [...refs];
    if (mode === 'set') { this.history.select(list); return; }
    const cur = new Set(this.sel);
    const remove = mode === 'toggle' && list.every((r) => cur.has(r));
    for (const r of list) if (remove) cur.delete(r); else cur.add(r);
    this.history.select([...cur]);
  }
  selectAll(): void {
    const l = this.locked.peek(), h = this.hidden.peek();
    this.history.select(this.map.objects.filter((o) => !l.has(o.id) && !h.has(o.id)).map((o) => X.refObject(o.id)));
  }
  selectSame(): void {
    const kinds = new Set(this.selectedObjects().map((o) => o.prefab));
    const l = this.locked.peek(), h = this.hidden.peek();
    this.history.select(this.map.objects.filter((o) => kinds.has(o.prefab) && !l.has(o.id) && !h.has(o.id)).map((o) => X.refObject(o.id)));
  }
  focusSelection(): void { this.cam.focus(this.selectionBox() ?? this.mapBox()); }
  mapBox(): THREE.Box3 {
    _box.makeEmpty();
    for (const o of this.map.objects) { const b = this.stage.bounds(o.id); if (b) _box.union(b); }
    if (_box.isEmpty()) _box.set(new THREE.Vector3(-20, 0, -20), new THREE.Vector3(20, 5, 20));
    return _box.clone();
  }

  // ── commands on the selection

  remove(): void {
    if (this._tool.peek() === 'path') { this.path.back(); return; }
    const n = this.sel.length;
    if (!n) return;
    const only = this.sel.every((r) => r[0] === 's') && this.map.spawns.length <= n;
    if (only) { this.notify(L('The map needs one start block.', 'Haritada en az bir başlangıç noktası kalmalı.'), 'warn'); return; }
    this.edit(L('Delete', 'Sil'), (m) => ops.removeRefs(m, this.sel), { sel: [] });
  }
  /** Copies with an offset. Copied gates do not join the course: only the pilot knows where they belong in it. */
  duplicate(offset: Vec3 = [0, 0, 0]): void {
    const src = this.selectedObjects();
    if (!src.length) return;
    const { objects } = ops.cloneObjects(this.map, src);
    for (const o of objects) o.pos = [X.round(o.pos[0] + offset[0]), X.round(o.pos[1] + offset[1]), X.round(o.pos[2] + offset[2])];
    this.edit(L('Duplicate', 'Çoğalt'), (m) => ops.addObjects(m, objects), { sel: objects.map((o) => X.refObject(o.id)) });
  }
  /** Duplicates one step to the side, so the copy can be seen and grabbed. */
  duplicateBeside(): void {
    const b = this.selectionBox();
    if (!b) return;
    const s = b.getSize(new THREE.Vector3());
    const q = Math.round(this.cam.yaw / (Math.PI / 2)) * (Math.PI / 2);
    const x = Math.round(Math.cos(q)), z = Math.round(-Math.sin(q));
    this.duplicate([X.round(x * s.x, 0.01), 0, X.round(z * s.z, 0.01)]);
  }
  transform(label: L10n, fn: (list: Map<string, X.Xform>) => Map<string, X.Xform>, key?: string): boolean {
    const list = this.xforms();
    if (!list.size) return false;
    return this.edit(label, (m) => X.setXforms(m, fn(list), this.ground), { key });
  }
  /** `level`: a move on the ground, so pieces that stand on the terrain stay on it. */
  private each(label: L10n, fn: (x: X.Xform, ref: string) => X.Xform, key?: string, level = true): boolean {
    return this.transform(label, (l) => new Map([...l].map(([r, x]) => { const n = fn(x, r); return [r, level && this.isSnapped(r) ? X.followGround(x, n, this.ground) : n]; })), key);
  }
  isSnapped(ref: string): boolean {
    const r = X.parseRef(ref);
    return this.hasTerrain && (r.kind === 'object' ? !!this.object(r.id)?.snap : r.kind === 'spawn' && !!this.map.spawns[r.index]?.snap);
  }
  readonly text = (l: L10n): string => t(l);
  mirror(axis: 'x' | 'z', copy = false): void {
    if (copy) this.duplicate();
    const p = this.selectionCenter();
    this.each(L('Mirror', 'Aynala'), (x) => X.mirrored(x, p, axis));
  }
  selectionCenter(): Vec3 {
    const b = this.selectionBox();
    return b ? [(b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2] : X.pivotOf(this.xforms().values());
  }
  turn(deg: number): void {
    const list = this.xforms();
    if (!list.size) return;
    const p = list.size === 1 ? [...list.values()][0].pos : this.selectionCenter();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (deg * Math.PI) / 180);
    this.each(L('Rotate', 'Döndür'), (x) => X.rotatedAround(x, p, q), 'turn');
  }
  /** Moves along the axis that points right / away on the screen. */
  nudge(right: number, away: number, up: number, big: boolean): void {
    const pr = this.prefs.peek();
    const step = (pr.gridOn ? pr.grid : this.map.scale === 'whoop' ? 0.02 : 0.1) * (big ? 10 : 1);
    const q = Math.round(this.cam.yaw / (Math.PI / 2)) * (Math.PI / 2), c = Math.round(Math.cos(q)), s = Math.round(Math.sin(q));
    const d: Vec3 = [(right * c - away * s) * step, up * step, (-right * s - away * c) * step];
    this.each(L('Move', 'Taşı'), (x) => X.translated(x, d), 'nudge', !up);
  }
  align(axis: 0 | 1 | 2, mode: X.AlignMode): void { this.withBoxes(L('Align', 'Hizala'), (xs, bs) => X.aligned(xs, bs, axis, mode)); }
  distribute(axis: 0 | 1 | 2): void { this.withBoxes(L('Distribute', 'Eşit aralıkla diz'), (xs, bs) => X.distributed(xs, bs, axis)); }
  private withBoxes(label: L10n, fn: (xs: X.Xform[], bs: THREE.Box3[]) => X.Xform[]): void {
    this.transform(label, (l) => {
      const refs = [...l.keys()], xs = [...l.values()];
      const boxes = refs.map((r, i) => this.boxOf(r) ?? new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...xs[i].pos), new THREE.Vector3(0.01, 0.01, 0.01)));
      return new Map(fn(xs, boxes).map((x, i) => [refs[i], x]));
    });
  }
  /** Puts the lowest point of each piece on whatever is below it. On open terrain the object follows the ground from then on. */
  drop(): void {
    const ids = this.selectedIds();
    const others = this.xforms();
    this.edit(L('Drop to ground', 'Zemine indir'), (m) => {
      let out = ops.patchObjects(m, ids, (o) => {
        const x = X.objectXform(o, this.ground), b = this.stage.bounds(o.id);
        const base = b ? b.min.y : x.pos[1], under = b ? x.pos[1] - b.min.y : 0;
        const floor = this.stage.floorBelow(x.pos[0], base + 0.3, x.pos[2], ids);
        const g = this.ground(x.pos[0], x.pos[2]);
        const onGround = this.hasTerrain && floor - g < 0.02;
        const { snap: _, ...rest } = o;
        // Trees and rocks reach into the ground on purpose, their origin belongs on the surface
        const lift = ['tree', 'rock', 'nature'].includes(getPrefab(o.prefab)?.category ?? '') ? 0 : under;
        return onGround ? { ...rest, snap: true, pos: [o.pos[0], X.round(lift), o.pos[2]] } : { ...rest, pos: [o.pos[0], X.round(floor + lift), o.pos[2]] };
      });
      const spawns = new Map([...others].filter(([r]) => r[0] === 's').map(([r, x]) => [r, { ...x, pos: [x.pos[0], this.stage.floorBelow(x.pos[0], x.pos[1] + 0.3, x.pos[2], ids) + 0.1, x.pos[2]] as Vec3 }]));
      out = X.setXforms(out, spawns, this.ground);
      return out;
    });
  }
  array(build: (xs: X.Xform[], ids: readonly ObjectDef[]) => X.Xform[][]): void {
    const src = this.selectedObjects();
    if (!src.length) return;
    const xs = src.map((o) => X.objectXform(o, this.ground));
    const sel = src.map((o) => X.refObject(o.id));
    let out = this.map;
    for (const copy of build(xs, src)) {
      const { objects } = ops.cloneObjects(out, src);
      out = ops.addObjects(out, objects.map((o, i) => X.withXform(o, o.snap ? X.followGround(xs[i], copy[i], this.ground) : copy[i], this.ground)));
      sel.push(...objects.map((o) => X.refObject(o.id)));
    }
    this.edit(L('Array', 'Dizi'), () => out, { sel });
  }
  /** A row of the selection along a line, evenly spaced from the place where it stands. The line is a curve the user draws, or the racing line. */
  arrayAlong(count: number, along: 'curve' | 'line'): void {
    const c = this.selectionCenter();
    // What stands on the terrain follows it by itself, only free pieces take the height of the drawn curve
    if (along === 'curve') { this.path.ask(c, (line) => this.array((xs, src) => X.pathArray(xs, count, c, line, false, (i) => !!src[i].snap && this.hasTerrain))); return; }
    const line = this.line.peek()?.points, course = this.course.peek();
    if (line && course) this.array((xs) => X.pathArray(xs, count, c, line, isCircuit(course), () => true));
  }
  group(): void { const ids = this.selectedIds(); if (ids.size > 1) this.edit(L('Group', 'Grupla'), (m) => ops.setGroup(m, ids, ops.newGroupId(m))); }
  ungroup(): void { this.edit(L('Ungroup', 'Grubu çöz'), (m) => ops.setGroup(m, this.selectedIds(), null)); }
  setLocked(ids: Iterable<string>, on: boolean): void {
    const s = new Set(this.locked.peek());
    for (const id of ids) if (on) s.add(id); else s.delete(id);
    this.locked.value = s;
    if (on) this.history.select(this.sel.filter((r) => r[0] !== 'o' || !s.has(r.slice(2))));
  }
  setHidden(ids: Iterable<string>, on: boolean): void {
    const s = new Set(this.hidden.peek());
    for (const id of ids) if (on) s.add(id); else s.delete(id);
    this.hidden.value = s;
    if (on) this.history.select(this.sel.filter((r) => r[0] !== 'o' || !s.has(r.slice(2))));
  }

  async copy(cut = false): Promise<void> {
    const objects = this.selectedObjects();
    if (!objects.length) return;
    const ids = new Set(objects.map((o) => o.id));
    const gates = this.course.peek()?.gates.filter((g) => g.object && ids.has(g.object)).map((g) => ({ object: g.object!, opening: g.opening, kind: g.kind, both: g.both, rot: g.rot }));
    // Heights are stored relative to the ground for snapped objects, so only x and z need a pivot
    const c = this.selectionCenter();
    const text = clipText(objects, gates, [c[0], c[1], c[2]]);
    clipboard = text;
    try { await navigator.clipboard.writeText(text); } catch { /* the copy inside the designer still works */ }
    if (cut) this.remove();
    this.notify(L(`Copied ${objects.length} pieces. You can paste them into any map or chat.`, `${objects.length} parça kopyalandı. Başka bir haritaya ya da sohbete yapıştırabilirsin.`), 'ok');
  }
  async paste(text?: string): Promise<boolean> {
    let s = text ?? '';
    if (!s) { try { s = await navigator.clipboard.readText(); } catch { s = clipboard; } }
    const clip = parseClip(s) ?? parseClip(clipboard);
    if (!clip) return false;
    const h = this.inside ? this.hit() : this.stage.hit(this.overlay.ray(this.overlay.w / 2, this.overlay.h / 2));
    const at: Vec3 = h ? [h.point.x, h.point.y, h.point.z] : clip.pivot;
    let sel: string[] = [];
    this.edit(L('Paste', 'Yapıştır'), (m) => {
      // Gates from another map bring their order along, also into a map that has no course yet
      const c = this.course.peek() ?? (clip.gates?.length ? newCourse(m) : null);
      const r = ops.pasteClip(c && !m.courses.length ? { ...m, courses: [c] } : m, clip, at, c?.id);
      sel = r.sel;
      return r.map;
    });
    this.history.select(sel);
    return true;
  }

  /** A piece is on the hook or a brush is working: commands have to wait for the button. */
  get handsFull(): boolean { return this.drag === 'tool'; }
  /** In the middle of a drag or a brush stroke this takes back that one. */
  undo(): void { if (this.handsFull && this.active.cancel?.()) { this.refreshHints(); return; } const e = this.history.undo(); if (e) this.notify(L(`Undone: ${e.label.en}`, `Geri alındı: ${e.label.tr}`)); }
  redo(): void { const e = this.history.redo(); if (e) this.notify(L(`Redone: ${e.label.en}`, `Yinelendi: ${e.label.tr}`)); }

  // ── courses

  /** The active course, created on demand. */
  ensureCourse(): string {
    const c = this.course.peek();
    if (c) return c.id;
    const n = newCourse(this.map);
    this.history.preview({ ...this.map, courses: [...this.map.courses, n] });
    this.courseId.value = n.id;
    return n.id;
  }
  private worldChanged(): void {
    this.worldVersion.value++;
    clearTimeout(this.lineTimer);
    this.lineTimer = setTimeout(() => this.refreshCourse(), 160);
  }
  resolvedGates(): readonly ResolvedGate[] {
    const c = this.course.peek();
    return c ? this.stage.gates[this.map.courses.indexOf(c)] ?? [] : [];
  }
  /** Index of the gate of the active course whose opening is under the cursor, -1 for none. `max` is the distance of whatever else is there. */
  gateAt({ x, y }: { x: number; y: number }, max = Infinity): number {
    const eye = this.cam.pos;
    let best = -1, near = max + 1;
    this.resolvedGates().forEach((g, i) => {
      const e = g.matrix.elements, d = Math.hypot(e[12] - eye.x, e[13] - eye.y, e[14] - eye.z);
      if (d >= near) return;
      const c = this.overlay.project(e[12], e[13], e[14]);
      // Far gates are small: a circle around the middle counts as well
      if (c && (Math.hypot(c.x - x, c.y - y) < 16 || this.through(e, g.size, x, y))) { best = i; near = d; }
    });
    return best;
  }
  /** Is a point of the screen inside an opening? `e` is the frame of the opening in the world. */
  private through(e: readonly number[], [w, h]: readonly [number, number], x: number, y: number): boolean {
    const quad = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([a, b]) => this.overlay.project(e[12] + (e[0] * a + e[4] * b) / 2, e[13] + (e[1] * a + e[5] * b) / 2, e[14] + (e[2] * a + e[6] * b) / 2));
    return quad.every((q) => q !== null) && within(quad, x, y);
  }
  /** Opening of a piece that the cursor points through, the closest one, or -1. */
  openingAt(id: string, { x, y }: { x: number; y: number }): number {
    const m = this.stage.matrix(id), v = new THREE.Vector3();
    let best = -1, near = Infinity;
    if (m) this.stage.info(id)!.openings.forEach((o, i) => {
      const e = composeMatrix(o.pos, o.rot).premultiply(m).elements, d = v.set(e[12], e[13], e[14]).distanceTo(this.cam.pos);
      if (d < near && this.through(e, o.size, x, y)) { best = i; near = d; }
    });
    return best;
  }
  refreshCourse(): void {
    if (this.suspended) return;
    const c = this.course.peek();
    const gates = this.resolvedGates();
    const spawn = this.stage.world.spawns[0];
    const near = spawn && gates[0] && spawn.pos.distanceTo(new THREE.Vector3().setFromMatrixPosition(gates[0].matrix)) < 60;
    this.gateKey.value = `${c?.id} ${c?.laps} ${gates.map((g) => g.matrix.elements.map((v) => v.toFixed(2)).join()).join(' ')}`;
    this.line.value = c && gates.length === c.gates.length ? estimateCourse(c, gates, craftFor(this.map, c), near ? spawn : undefined) : null;
    const problems = this.stage.world.problems(), line = this.line.peek();
    // The line passes the posts of its own gates closely, that is no mistake
    const hit = c && line && this.firstHit(line.points, new Set(c.gates.flatMap((g) => g.object ?? [])));
    this.problems.value = hit ? [...problems, { level: 'warning', course: c.id, object: hit, text: L(`The racing line runs into “${hit}”.`, `Yarış çizgisi “${hit}” parçasına çarpıyor.`) }] : problems;
  }

  /** Turns all gates of the active course along its flow, after they were moved around. */
  aimGates(): void {
    const c = this.course.peek();
    if (!c) return;
    const done = this.edit(L('Turn the gates to the course', 'Kapıları parkura göre döndür'), (m) => aimCourse(m, c.id, this.ground, (g) => {
      const o = g.object ? this.stage.info(g.object)?.openings[g.opening ?? 0] : undefined;
      if (!o || g.kind === 'dive' || Math.abs(o.rot?.[0] ?? 0) > 45 || !isGate(this.object(g.object!)?.prefab)) return null;
      return (o.rot?.[1] ?? 0) + (g.rot?.[1] ?? 0);
    }));
    if (!done) this.notify(L('The gates face the right way already.', 'Kapılar zaten doğru yöne bakıyor.'));
  }

  /** The other way round. A start block that stood at gate 1 changes to its other side, otherwise the first gate would be flown from behind. */
  reverseCourse(): void {
    const c = this.course.peek(), s = this.stage.world.spawns[0], g = this.resolvedGates()[0]?.matrix.elements;
    if (!c) return;
    const near = !!s && !!g && Math.hypot(s.pos.x - g[12], s.pos.z - g[14]) < (this.map.scale === 'whoop' ? 8 : 40);
    this.edit(L('Reverse the course', 'Parkuru ters çevir'), (m) => { const r = reverseCourse(m, c.id); return near && r !== m ? this.gate.placeStart(r, c.id, true) : r; });
  }

  /** First object that a flown line runs into. */
  lineObstacle(rec: Recording): string | null {
    const line: Vec3[] = [];
    for (let i = 0; i < rec.data.length; i += rec.stride) line.push([rec.data[i + 1], rec.data[i + 2], rec.data[i + 3]]);
    return this.firstHit(line);
  }
  private firstHit(line: readonly Vec3[], skip?: ReadonlySet<string>): string | null {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), ray = new THREE.Ray();
    for (let i = 0; i < line.length; i++) {
      b.set(...line[i]);
      if (i) {
        const d = a.distanceTo(b);
        if (d < 0.3) continue;
        ray.origin.copy(a); ray.direction.copy(b).sub(a).divideScalar(d);
        const hit = this.stage.world.raycast(ray, d, skip && ((id) => skip.has(id)));
        if (hit) return hit.id;
      }
      a.copy(b);
    }
    return null;
  }
  /** Start block on whatever is below the camera, looking the same way. */
  cameraSpawn(): MapDef['spawns'][number] {
    const lim = Math.max(1, Math.min(this.map.bounds.radius, this.stage.size / 2) - 1);
    const x = THREE.MathUtils.clamp(this.cam.pos.x, -lim, lim), z = THREE.MathUtils.clamp(this.cam.pos.z, -lim, lim);
    const y = this.stage.floorBelow(x, this.cam.pos.y + (this.cam.top ? 200 : 0), z, new Set());
    return { pos: [X.round(x), X.round(y + 0.1), X.round(z)], yaw: X.round((this.cam.yaw * 180) / Math.PI, 0.1) };
  }

  // ── view

  setTop(on: boolean): void { this.cam.setTop(on); this.topView.value = on; this.applyLens(); }
  private applyLens(): void {
    const e = this.host.engine;
    e.camera.fov = this.cam.fov;
    e.setLens({ fovDeg: this.diagonal(this.cam.fov), fisheye: 0 });
  }
  /** The engine takes the diagonal angle of the picture. */
  private diagonal(v: number): number {
    const t = Math.tan((v * Math.PI) / 360), a = Math.max(0.2, this.overlay.w / Math.max(1, this.overlay.h));
    return (2 * Math.atan(t * Math.hypot(1, a)) * 180) / Math.PI;
  }
  setGizmoMode(m: GizmoMode): void { this.gizmo.mode = m; this.gizmoMode.value = m; if (this._tool.peek() !== 'select') this.setTool('select'); }

  // ── input

  private at(e: PointerEvent | WheelEvent | DragEvent): Pointer {
    const r = this.host.view.getBoundingClientRect(), p = this.pointer;
    p.x = e.clientX - r.left; p.y = e.clientY - r.top;
    p.shift = e.shiftKey; p.alt = e.altKey; p.ctrl = e.ctrlKey || e.metaKey;
    if ('pointerType' in e) p.touch = e.pointerType === 'touch';
    return p;
  }
  private listen(): void {
    const v = this.host.view;
    const on = <E extends Event>(t: EventTarget, type: string, fn: (e: E) => void, o?: AddEventListenerOptions): void => { t.addEventListener(type, fn as EventListener, o); this.offs.push(() => t.removeEventListener(type, fn as EventListener, o)); };
    on<PointerEvent>(v, 'pointerdown', (e) => {
      if (this.suspended) return;
      (document.activeElement as HTMLElement | null)?.blur?.();
      const p = this.at(e);
      if (p.touch) { v.setPointerCapture(e.pointerId); this.touchDown(e.pointerId, p); return; }
      this.moved = 0; p.dx = p.dy = 0;
      v.setPointerCapture(e.pointerId);
      if (e.button === 2) this.drag = 'look';
      else if (e.button === 1) { this.drag = 'pan'; e.preventDefault(); } else if (e.button === 0 && p.alt && this._tool.peek() === 'select') this.drag = 'orbit';
      else if (e.button === 0) this.drag = this.active.down(p) ? 'tool' : null;
    });
    on<PointerEvent>(v, 'pointermove', (e) => {
      if (this.suspended) return;
      if (e.pointerType === 'touch') { this.touchMove(e); return; }
      const p = this.at(e);
      p.dx = e.movementX; p.dy = e.movementY;
      this.moved += Math.abs(p.dx) + Math.abs(p.dy);
      this.inside = true;
      if (this.drag === 'look') this.cam.look(p.dx, p.dy, this.overlay.h);
      else if (this.drag === 'orbit') this.cam.orbit(p.dx, p.dy, this.overlay.h);
      else if (this.drag === 'pan') this.cam.pan(p.dx, p.dy, this.overlay.h);
      else if (this.drag === 'tool') this.active.drag?.(p);
      else this.active.hover?.(p);
    });
    const up = (e: PointerEvent): void => {
      if (e.pointerType === 'touch') { this.touchUp(e.pointerId, e.type === 'pointercancel'); return; }
      if (this.suspended) return;
      const p = this.at(e), d = this.drag;
      this.drag = null;
      if (d === 'tool') this.active.up?.(p);
      else if (d === 'look' && this.moved < 5) this.escape(true);
    };
    on<PointerEvent>(v, 'pointerup', up);
    on<PointerEvent>(v, 'pointercancel', up);
    on<PointerEvent>(v, 'pointerleave', () => { this.inside = false; });
    on<Event>(v, 'contextmenu', (e) => e.preventDefault());
    on<WheelEvent>(v, 'wheel', (e) => {
      if (this.suspended) return;
      e.preventDefault();
      const p = this.at(e);
      // Browsers turn Shift + wheel into horizontal scrolling
      const raw = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      const steps = -raw / (e.deltaMode === 1 ? 3 : 100);
      if (!p.ctrl && this.active.wheel?.(Math.sign(steps) * Math.max(1, Math.round(Math.abs(steps))), p)) { this.refreshHints(); return; }
      if (this.drag === 'look') { this.setSpeed(this.prefs.peek().speed * Math.pow(1.15, steps)); return; }
      this.cam.zoom(THREE.MathUtils.clamp(steps, -4, 4), this.hit(p)?.point ?? null);
    }, { passive: false });
    on<DragEvent>(v, 'dragover', (e) => {
      const id = this.dragging;
      if (!id && !e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      if (id) { this.inside = true; if (this._tool.peek() !== 'place' || this.place.prefab !== id) { this.startPlacing(id); this.place.once = true; } this.place.hover(this.at(e)); }
    });
    on<DragEvent>(v, 'dragleave', () => { this.inside = false; });
    on<DragEvent>(v, 'drop', (e) => {
      e.preventDefault(); // otherwise the browser leaves the page for the file
      const file = e.dataTransfer?.files[0];
      if (file && !this.dragging) { this.host.openFile(file); return; }
      if (!this.dragging) return;
      this.place.hover(this.at(e));
      this.place.put();
      this.dragging = null;
      this.setTool('select');
    });
    on<Event>(window, 'blur', () => { this.cam.keys.clear(); this.cam.fast = false; });
  }
  // ── fingers: one works with the tool or turns the view, two slide and pinch it
  private readonly fingers = new Map<number, { x: number; y: number }>();
  /** The first finger waits here until it is clear that no second one follows. */
  private tap: { x: number; y: number } | null = null;
  private touchDown(id: number, p: Pointer): void {
    this.fingers.set(id, { x: p.x, y: p.y });
    p.dx = p.dy = 0;
    if (this.fingers.size === 1) { this.tap = { x: p.x, y: p.y }; this.inside = true; this.moved = 0; return; }
    if (this.drag === 'tool') this.active.cancel?.();
    this.tap = null;
    this.drag = 'pan';
  }
  private touchMove(e: PointerEvent): void {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    const others = [...this.fingers.values()].filter((x) => x !== f), was = others[0] && Math.hypot(others[0].x - f.x, others[0].y - f.y);
    const p = this.at(e), t = this.active, dx = p.x - f.x, dy = p.y - f.y;
    f.x = p.x; f.y = p.y; p.dx = dx; p.dy = dy;
    if (others[0]) {
      const o = others[0], now = Math.hypot(o.x - f.x, o.y - f.y), mid = { x: (o.x + f.x) / 2, y: (o.y + f.y) / 2 };
      this.cam.pan(dx / 2, dy / 2, this.overlay.h);
      if (was && now > 20) this.cam.zoom(Math.log(now / was) / -Math.log(0.86), this.hit(mid)?.point ?? null);
      return;
    }
    this.moved += Math.abs(dx) + Math.abs(dy);
    if (this.tap && this.moved > 9) {
      const at = this.tap;
      this.tap = null;
      // Pieces and gates follow the finger and are set down where it lifts, everything else starts under it
      if (t === this.gate || t === this.path || (t === this.place && !this.place.brush.peek().on)) this.drag = null;
      else if (t === this.select && !this.select.grabs({ ...p, ...at })) this.drag = 'orbit';
      else this.drag = t.down({ ...p, ...at }) ? 'tool' : null;
    }
    if (this.tap) return;
    if (this.drag === 'orbit') this.cam.orbit(dx, dy, this.overlay.h); else if (this.drag === 'tool') t.drag?.(p); else if (this.drag === null) t.hover?.(p);
  }
  private touchUp(id: number, lost: boolean): void {
    if (!this.fingers.delete(id) || this.suspended) return;
    const { drag, tap, pointer: p, active: t } = this;
    if (this.fingers.size) return; // the finger that stays goes on sliding the view
    this.drag = null; this.tap = null;
    if (lost) t.cancel?.(); else if (drag === 'tool') t.up?.(p); else if (tap || (drag === null && t !== this.select)) { t.hover?.(p); if (t.down(p)) t.up?.(p); }
    this.inside = false;
    this.select.hovered = null;
  }
  /** Prefab that is being dragged out of the library. */
  dragging: string | null = null;
  setSpeed(s: number): void { this.patchPrefs({ speed: Math.min(6, Math.max(0.1, Math.round(s * 100) / 100)) }); }

  /** Esc and right click: first the running action, then the tool, then the selection. */
  escape(fromMouse = false): void {
    if (this.active.cancel?.()) { this.refreshHints(); return; }
    if (this._tool.peek() !== 'select') { this.setTool('select'); return; }
    if (!fromMouse) this.history.select([]);
  }
  flyKey(code: string, down: boolean): boolean {
    const k = ({ KeyW: 'forward', KeyS: 'back', KeyA: 'left', KeyD: 'right', KeyE: 'up', KeyQ: 'down' } as Record<string, FlyKey>)[code];
    if (!k) return false;
    if (down) this.cam.keys.add(k); else this.cam.keys.delete(k);
    return true;
  }

  // ── frame

  update(dt: number): void {
    if (this.suspended) return;
    this.time += dt; this.frames++;
    const { engine, view } = this.host;
    const w = view.clientWidth || 1, h = view.clientHeight || 1;
    const resized = w !== this.overlay.w || h !== this.overlay.h;
    this.cam.update(dt);
    this.cam.apply(engine.camera);
    this.overlay.w = w; this.overlay.h = h;
    if (resized || this.frames === 1) this.applyLens();
    engine.camera.fov = this.cam.fov;
    this.overlay.setCamera(engine.camera);
    this.active.update?.(dt);
    this.stage.update(dt, this.time, engine.camera);
    this.drawOverlay(w, h);
    this.statTimer += dt;
    if (this.statTimer > 0.5) {
      this.statTimer = 0;
      const s = engine.stats;
      this.stats.value = { triangles: s.triangles, calls: s.calls, fps: s.fps, lights: this.stage.world.lights.filter((l) => l.def.realtime).length };
    }
  }
  private drawOverlay(w: number, h: number): void {
    const o = this.overlay;
    o.begin(this.host.engine.camera, w, h);
    this.select.drawMarkers(o);
    this.active.draw?.(o);
    if (this._tool.peek() !== 'select') this.select.drawSelection(o, false);
  }
  /** Picture without markers and handles, for thumbnails. */
  clearOverlay(): void { this.overlay.ctx.clearRect(0, 0, this.overlay.w, this.overlay.h); }

  // ── life cycle

  memory(): EditorMemory { return { camera: this.cam.save(), tab: this.tab.peek(), course: this.courseId.peek(), sel: this.sel, locked: [...this.locked.peek()], hidden: [...this.hidden.peek()] }; }
  remember(m: Partial<EditorMemory>): void {
    if (m.camera) { this.cam.load(m.camera); this.topView.value = this.cam.top; }
    if (m.tab) this.tab.value = m.tab;
    if (m.course) this.courseId.value = m.course;
    if (m.locked) this.locked.value = new Set(m.locked.filter((id) => this.object(id)));
    if (m.hidden) this.hidden.value = new Set(m.hidden.filter((id) => this.object(id)));
    if (m.sel) this.history.select(m.sel.filter((r) => X.getXform(this.map, r, this.ground)));
  }
  suspend(): void {
    this.active.cancel?.();
    this.setTool('select');
    this.stage.setGhost(null);
    this.suspended = true;
    this.cam.keys.clear();
    this.canvas.hidden = true;
    // What was hidden to work better is there again in the air
    if (this.hidden.peek().size) this.stage.apply(this.map, new Set());
  }
  resume(): void {
    this.stage.restore();
    this.stage.apply(this.map, this.hidden.peek());
    this.canvas.hidden = false;
    this.suspended = false;
    this.applyLens();
    this.worldChanged();
  }
  dispose(): void {
    clearTimeout(this.lineTimer);
    for (const f of this.offs) f();
    this.canvas.remove();
    this.stage.dispose();
  }
}

/** Start values for a camera that looks at the whole map. */
export function overview(map: MapDef): CameraState {
  const s = map.spawns[0];
  const yaw = ((s?.yaw ?? 0) * Math.PI) / 180;
  // Rooms have a ceiling, but it is only visible from below: from above one looks into the house like into a model
  if (map.scale === 'whoop' && s) return { pos: [s.pos[0] + Math.sin(yaw) * 2.6, s.pos[1] + 5.4, s.pos[2] + Math.cos(yaw) * 2.6], yaw, pitch: -0.98, dist: 6.4, top: false, topHeight: 30 };
  const r = map.scale === 'whoop' ? 4 : 26;
  const p: Vec3 = s ? [s.pos[0] + Math.sin(yaw) * r, s.pos[1] + r * 0.5, s.pos[2] + Math.cos(yaw) * r] : [0, r * 0.5, r];
  return { pos: p, yaw, pitch: -0.36, dist: r * 1.1, top: false, topHeight: 300 };
}
export { getPrefab, isCircuit, patchCourse };

/** Is a point inside a polygon on the screen? */
function within(poly: readonly { x: number; y: number }[], x: number, y: number): boolean {
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
  }
  return odd;
}
