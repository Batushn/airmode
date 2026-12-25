// The course in one go: every click adds the next gate, turned the way the course flows, and the start block appears behind the first one.
import * as THREE from 'three';
import { L } from '../../core/i18n';
import type { GateDef, MapDef, ObjectDef, Vec3 } from '../../core/types';
import { allPrefabs } from '../../world/prefabs/registry';
import { composeMatrix } from '../../world/gates';
import { flowYaws, gatePlaces, isCircuit, isGate, patchCourse, startBlock } from '../course';
import { ACCENT, INK, getPrefab, type Editor } from '../editor';
import { addObjects, idSource, withGates } from '../ops';
import type { Overlay } from '../overlay';
import { GHOST } from '../stage';
import { objectXform, refObject, round, setXforms, snapTo, withXform, wrapDeg, yawOf, type Xform } from '../xform';
import { standBeside } from './place';
import type { Hint, Pointer, Tool } from './tool';

export class GateTool implements Tool {
  readonly id = 'gate' as const;
  private spot: Omit<ObjectDef, 'id'> | null = null;
  private lift = 0;
  /** Extra turn the user dialled in for the next gate. */
  private twist = 0;
  /** Gates of this session that still turn with the flow. A gate that was turned by hand is left alone. */
  private readonly auto = new Map<string, number>();
  private stale = false;
  /** An existing piece under the cursor that could be used as the gate. */
  private use: { id: string; opening: number } | null = null;
  private closing = false;
  /** Number of gates in front of the first inserted one, -1 while gates are added at the end. */
  private from = -1;
  /** What was inserted since then. Undone ones no longer count. */
  private added: string[] = [];
  constructor(private readonly ed: Editor) {}

  /** The remembered gate, or the first one that fits the size of the map. */
  get prefab(): string {
    const p = this.ed.prefs.peek().gate;
    if (p && getPrefab(p)) return p;
    return gateChoices(this.ed.map.scale === 'whoop' || this.ed.map.category === 'indoor' && this.ed.map.bounds.radius < 30)[0]?.id ?? '';
  }
  enter(): void {
    this.stale = true;
    this.twist = 0;
    this.from = -1; this.added = [];
    this.auto.clear();
    this.ed.history.select([]);
    if (!this.prefab) this.ed.notify(L('No gate prefabs are loaded.', 'Yüklü kapı parçası yok.'), 'warn');
  }
  leave(): void { this.ed.stage.setGhost(null); this.spot = null; this.use = null; }
  hover(_p: Pointer): void { this.stale = true; }
  /** The next gates go into the middle of the course instead of its end. */
  insertAfter(index: number): void { this.ed.setTab('course'); this.ed.setTool('gate'); this.from = index + 1; this.added = []; this.stale = true; this.ed.refreshHints(); }
  get inserting(): boolean { const n = this.ed.course.peek()?.gates.length ?? 0; return this.before(n) < n; }
  /** How many gates the pilot flies before the next one. */
  private before(n: number): number {
    if (this.from < 0) return n;
    const used = new Set(this.ed.course.peek()?.gates.map((g) => g.object));
    return Math.min(n, this.from + this.added.filter((id) => used.has(id)).length);
  }

  private centers(): Vec3[] { return this.ed.resolvedGates().map((g) => [g.matrix.elements[12], g.matrix.elements[13], g.matrix.elements[14]]); }
  private refresh(): void {
    const { ed } = this;
    this.use = null; this.closing = false;
    const hit = ed.inside ? ed.hit() : null;
    // Whoever clicks a gate that stands already means that gate, also when the ray goes through its opening
    const again = ed.inside ? ed.gateAt(ed.pointer, hit?.distance) : -1, course = ed.course.peek();
    if (again >= 0 && course) {
      const g = course.gates[again], n = this.before(course.gates.length);
      this.closing = !this.inserting && again === 0 && course.gates.length > 2;
      // The same gate twice in a row cannot be flown
      this.use = !this.closing && g.object && again !== n - 1 && again !== n && again !== 0 ? { id: g.object, opening: g.opening ?? 0 } : null;
      ed.stage.setGhost(null); this.spot = null;
      return;
    }
    if (!hit) { ed.stage.setGhost(null); this.spot = null; return; }
    if (hit.object) {
      const c = ed.course.peek(), open = ed.stage.info(hit.object)?.openings ?? [];
      let best = ed.openingAt(hit.object, ed.pointer);
      if (best < 0 && open.length && isGate(ed.object(hit.object)?.prefab)) {
        // The frame of a gate means the gate. Towers and cubes have several openings: the one closest to the cursor.
        const m = ed.stage.matrix(hit.object)!;
        let d = Infinity;
        open.forEach((o, i) => { const k = new THREE.Vector3(...o.pos).applyMatrix4(m).distanceTo(hit.point); if (k < d) { d = k; best = i; } });
      }
      // Everything else is something to stand on: the roof of a container, the floor of a room
      if (best >= 0) {
        const taken = c?.gates.some((g) => g.object === hit.object && (g.opening ?? 0) === best);
        if (!taken || open.length > 1) { this.use = { id: hit.object, opening: best }; ed.stage.setGhost(null); this.spot = null; return; }
      }
    }
    const pr = ed.prefs.peek(), pts = this.centers(), last = pts[this.before(pts.length) - 1];
    const towards = (q: { x: number; z: number }): number => (last ? yawOf(q.x - last[0], q.z - last[2]) : this.facing());
    const on = ed.pointer.alt ? hit : standBeside(ed, hit, wrapDeg(towards(hit.point) + this.twist));
    const p: Vec3 = [on.point.x, on.point.y, on.point.z];
    if (pr.gridOn !== ed.pointer.ctrl) { p[0] = snapTo(p[0], pr.grid); p[2] = snapTo(p[2], pr.grid); if (!on.object) p[1] = ed.ground(p[0], p[2]); }
    // Right after a click the cursor still points at the gate that was just placed
    if (last && Math.hypot(p[0] - last[0], p[2] - last[2]) < (ed.map.scale === 'whoop' ? 0.25 : 1)) { ed.stage.setGhost(null); this.spot = null; return; }
    const yaw = towards({ x: p[0], z: p[2] });
    const snap = !on.object && ed.hasTerrain && pr.ground;
    const def = withXform({ id: '', prefab: this.prefab, pos: [0, 0, 0], ...(snap ? { snap: true } : {}) }, { pos: [p[0], p[1] + this.lift, p[2]], rot: [0, wrapDeg(yaw + this.twist), 0], scale: [1, 1, 1] }, ed.ground);
    const { id: _, ...rest } = def;
    this.spot = rest;
    ed.stage.setGhost(rest);
  }
  /** The first gate looks away from the camera. */
  private facing(): number { const a = (this.ed.cam.yaw * 180) / Math.PI; return snapTo(a, 15); }

  /** Adds the gate under the cursor. Also bound to the G key, so one hand flies the camera and the other places gates. */
  put(): void {
    const { ed } = this;
    this.refresh();
    if (this.closing) { this.close(); ed.setTool('select'); ed.notify(L('Lap closed. “Race” at the top right starts the clock.', 'Tur kapandı. Sağ üstteki “Yarış” düğmesi süreyi başlatır.'), 'ok'); return; }
    if (!this.spot && !this.use) return;
    ed.history.begin(L('Add gate', 'Kapı ekle'));
    const course = ed.ensureCourse();
    let map = ed.map;
    const first = map.courses.find((c) => c.id === course)!.gates.length === 0;
    let gate: GateDef;
    let placed: string | null = null;
    if (this.use) gate = { object: this.use.id, ...(this.use.opening ? { opening: this.use.opening } : {}), ...(this.fromBehind(this.use) ? { rot: [0, 180, 0] as Vec3 } : {}) };
    else {
      placed = idSource(map)();
      map = addObjects(map, [{ ...this.spot!, id: placed }]);
      gate = { object: placed };
    }
    map = patchCourse(map, course, (c) => { const n = this.before(c.gates.length); return withGates(c, [...c.gates.slice(0, n), gate, ...c.gates.slice(n)]); });
    if (placed && ed.prefs.peek().autoAim) { this.auto.set(placed, this.twist); map = this.aim(map, course); }
    if (first || this.auto.has(map.courses.find((c) => c.id === course)!.gates[0]?.object ?? '')) map = this.placeStart(map, course, first);
    ed.history.preview(map, []);
    ed.history.commit();
    if (gate.object) this.added.push(gate.object);
    this.twist = 0;
    this.stale = true;
    ed.refreshHints();
  }
  /** Does the course reach this opening from its back? Dive openings keep their direction. */
  private fromBehind({ id, opening }: { id: string; opening: number }): boolean {
    const { ed } = this, pts = this.centers(), last = pts[this.before(pts.length) - 1], o = ed.stage.info(id)?.openings[opening], m = ed.stage.matrix(id);
    if (!o || !m) return false;
    const at = composeMatrix(o.pos, o.rot).premultiply(m), way = new THREE.Vector3(0, 0, -1).transformDirection(at);
    const from = last ? new THREE.Vector3(...last) : ed.cam.pos;
    return Math.abs(way.y) < 0.6 && way.dot(new THREE.Vector3().setFromMatrixPosition(at).sub(from)) < 0;
  }
  /** Now that the lap is round, the first and the last gate know both their neighbours. */
  private close(): void {
    const { ed } = this, id = ed.course.peek()!.id;
    ed.edit(L('Close the lap', 'Turu kapat'), (m) => {
      const c = m.courses.find((x) => x.id === id)!;
      const kind = c.kind === 'sprint' || c.kind === 'freestyle_line' ? 'race' : c.kind;
      const aimed = this.aim(patchCourse(m, id, (x) => ({ ...x, kind })), id, true);
      return this.auto.has(c.gates[0]?.object ?? '') ? this.placeStart(aimed, id, true) : aimed;
    });
  }
  /** Turns the gates of this session along the course. The direction out of a gate is known once the next one stands. */
  private aim(map: MapDef, course: string, closed = false): MapDef {
    const c = map.courses.find((x) => x.id === course)!;
    const at = gatePlaces(map, c, this.ed.ground);
    if (!at) return map;
    const yaws = flowYaws(at.map((x) => x.pos), closed || this.inserting && isCircuit(c)), n = this.before(c.gates.length - 1);
    const turn = new Map<string, Xform>();
    c.gates.forEach((g, i) => {
      const x = at[i], extra = this.auto.get(g.object ?? '');
      if (extra === undefined || (this.inserting ? Math.abs(i - n) > 1 : i < c.gates.length - 2 && i !== 0)) return;
      if (c.gates.length === 1) return;
      turn.set(refObject(g.object!), { ...x, rot: [x.rot[0], round(wrapDeg(yaws[i] + extra), 0.1), x.rot[2]] });
    });
    return setXforms(map, turn, this.ed.ground);
  }
  /** The start block in front of gate 1. While more gates follow it only moves with the first two, `first` puts it there in any case. */
  placeStart(map: MapDef, course: string, first: boolean): MapDef {
    const c = map.courses.find((x) => x.id === course)!;
    const o = map.objects.find((x) => x.id === c.gates[0]?.object);
    if (!o || (!first && c.gates.length > 2)) return map;
    const { ed } = this, x = objectXform(o, ed.ground), whoop = map.scale === 'whoop', gate = { pos: x.pos, yaw: x.rot[1] + (c.gates[0].rot?.[1] ?? 0) };
    // The start stands in front of the gate, but not inside the sofa or the wall behind it
    const want = whoop ? 1.6 : 9, keep = whoop ? 0.3 : 1.2, eye = x.pos[1] + (whoop ? 0.35 : 1.1), self = new Set([o.id]);
    const back = startBlock(gate, 1).pos, free = ed.stage.hit(new THREE.Ray(new THREE.Vector3(x.pos[0], eye, x.pos[2]), new THREE.Vector3(back[0] - x.pos[0], 0, back[2] - x.pos[2]).normalize()), self)?.distance ?? Infinity;
    const s = startBlock(gate, Math.max(want * 0.3, Math.min(want, free - keep)));
    const y = ed.stage.floorBelow(s.pos[0], eye, s.pos[2], self) + (whoop ? 0.05 : 0.1);
    const spawn = ed.hasTerrain ? { ...s, pos: [s.pos[0], round(y - ed.ground(s.pos[0], s.pos[2])), s.pos[2]] as Vec3 } : { pos: [s.pos[0], round(y), s.pos[2]] as Vec3, yaw: s.yaw };
    return { ...map, spawns: [spawn, ...map.spawns.slice(1)] };
  }

  down(): boolean { this.put(); return false; }
  wheel(steps: number, p: Pointer): boolean {
    const pr = this.ed.prefs.peek();
    if (p.shift) this.lift = round(Math.max(-1, this.lift + steps * (this.ed.map.scale === 'whoop' ? 0.05 : 0.25)));
    else if (p.alt) return false;
    else this.turn(steps * (pr.angleOn ? 1 : 0.34));
    this.stale = true;
    return true;
  }
  turn(steps: number): void { this.twist = wrapDeg(this.twist + steps * this.ed.prefs.peek().angle); this.stale = true; }
  update(): void { if (this.stale) { this.stale = false; this.refresh(); } }

  draw(o: Overlay): void {
    const { ed } = this, pts = this.centers(), n = this.before(pts.length);
    const info = ed.stage.info(GHOST), m = ed.stage.matrix(GHOST);
    let at: THREE.Vector3 | null = null;
    if (this.spot && info && m) {
      const open = info.openings[0];
      at = (open ? new THREE.Vector3(...open.pos) : info.bounds.getCenter(new THREE.Vector3())).applyMatrix4(m);
      const f = new THREE.Vector3(0, 0, -1).transformDirection(m), side = new THREE.Vector3(1, 0, 0).transformDirection(m);
      const len = open ? open.size[0] * 0.9 : 1.5, tip = at.clone().addScaledVector(f, len);
      o.line(at, tip, { color: ACCENT, width: 3 });
      for (const s of [-1, 1]) o.line(tip, tip.clone().addScaledVector(f, -len * 0.3).addScaledVector(side, s * len * 0.2), { color: ACCENT, width: 3 });
      const q = o.project(at.x, at.y + (open?.size[1] ?? 2) * 0.9, at.z);
      if (q) o.plate(q.x, q.y - 10, String(n + 1), { bg: ACCENT, ink: INK, size: 17 });
    } else if (this.use) {
      const b = ed.stage.info(this.use.id), mm = ed.stage.matrix(this.use.id);
      if (b && mm) {
        const op = b.openings[this.use.opening];
        at = new THREE.Vector3(...op.pos).applyMatrix4(mm);
        o.box(mm, b.bounds, { color: ACCENT, width: 2 });
        const q = o.project(at.x, at.y, at.z);
        if (q) o.plate(q.x, q.y, `+ ${n + 1}`, { bg: ACCENT, ink: INK, size: 17 });
      }
    } else if (this.closing) { const q = o.project(...pts[0]); if (q) o.plate(q.x, q.y, ed.text(L('Close the lap', 'Turu kapat')), { bg: '#43c07c', ink: INK, size: 15 }); at = new THREE.Vector3(...pts[0]); }
    if (at && n) {
      o.line(new THREE.Vector3(...pts[n - 1]), at, { color: ACCENT, width: 2, dash: [8, 6] });
      if (this.inserting && pts[n]) o.line(at, new THREE.Vector3(...pts[n]), { color: ACCENT, width: 2, dash: [8, 6] });
      const d = at.distanceTo(new THREE.Vector3(...pts[n - 1]));
      o.text(ed.pointer.x + 18, ed.pointer.y + 26, `${d.toFixed(1)} m${this.lift ? `  +${this.lift} m` : ''}`, '#ffffff');
    }
  }
  hints(): Hint[] {
    return [
      { keys: ['Click', 'G'], text: L('add the next gate', 'sıradaki kapıyı ekle') }, { keys: ['Wheel', 'R'], text: L('turn', 'döndür') }, { keys: ['Shift Wheel'], text: L('height', 'yükseklik') },
      ...(this.inserting ? [] : [{ keys: ['Click 1'], text: L('close the lap', 'turu kapat') }]), { keys: ['Esc'], text: L('done', 'bitir') },
    ];
  }
  cursor(): string { return 'crosshair'; }
}

/** Prefabs that can be flown through, gates of the right size first. */
export function gateChoices(whoop: boolean): ReturnType<typeof allPrefabs> {
  const small = (d: { id: string; tags?: string[] }): boolean => /whoop|tiny|micro/.test(`${d.id} ${d.tags?.join(' ') ?? ''}`);
  const rank = (d: ReturnType<typeof allPrefabs>[number]): number => (small(d) === whoop ? 0 : 10) + (d.category === 'gate' ? 0 : 5) + (/flag|cone|pole|net/.test(d.id) ? 3 : 0);
  return allPrefabs().filter((d) => d.category === 'gate' || d.tags?.includes('gate')).map((d, i) => ({ d, i })).sort((a, b) => rank(a.d) - rank(b.d) || a.i - b.i).map((x) => x.d);
}
