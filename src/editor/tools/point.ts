// One click on the ground for things that are a place and a direction: start blocks, checkpoints without an object, named spots.
import * as THREE from 'three';
import { L } from '../../core/i18n';
import type { L10n, MapDef, Vec3 } from '../../core/types';
import { patchCourse } from '../course';
import { ACCENT, type Editor } from '../editor';
import { withGates } from '../ops';
import type { Overlay } from '../overlay';
import { dirOf, refGate, refSpawn, refSpot, round, snapTo, wrapDeg, yawOf } from '../xform';
import type { Hint, Pointer, Tool } from './tool';

export type PointKind = 'spawn' | 'checkpoint' | 'spot' | 'center';
const TEXT: Record<PointKind, L10n> = {
  spawn: L('Start block', 'Başlangıç noktası'), checkpoint: L('Checkpoint', 'Kontrol noktası'), spot: L('Named spot', 'Adlandırılmış nokta'), center: L('Centre', 'Merkez'),
};

export class PointTool implements Tool {
  readonly id = 'point' as const;
  kind: PointKind = 'spawn';
  onPick: ((p: Vec3) => void) | null = null;
  private at: THREE.Vector3 | null = null;
  private from: THREE.Vector3 | null = null;
  private yaw = 0;
  private lift = 0;
  constructor(private readonly ed: Editor) {}

  arm(kind: PointKind, onPick?: (p: Vec3) => void): void {
    this.kind = kind;
    this.onPick = onPick ?? null;
    this.lift = kind === 'checkpoint' || kind === 'spot' ? (this.ed.map.scale === 'whoop' ? 0.6 : 2) : 0;
    this.yaw = snapTo((this.ed.cam.yaw * 180) / Math.PI, 15);
    this.ed.setTool('point');
    this.ed.refreshHints();
  }
  leave(): void { this.at = this.from = null; this.onPick = null; }
  hover(p: Pointer): void { this.at = this.ed.hit(p)?.point ?? null; }
  /** Press sets the place, dragging sets the direction. */
  down(p: Pointer): boolean { this.hover(p); this.from = this.at; return !!this.at; }
  drag(p: Pointer): void {
    const q = this.ed.hit(p)?.point;
    if (!q || !this.from) return;
    const dx = q.x - this.from.x, dz = q.z - this.from.z;
    if (Math.hypot(dx, dz) > this.ed.overlay.scaleAt(this.from) * 14) { const pr = this.ed.prefs.peek(); this.yaw = snapTo(yawOf(dx, dz), pr.angleOn ? pr.angle : 0); }
  }
  up(): void {
    const p = this.from, { ed } = this;
    this.from = null;
    if (!p) return;
    const pos: Vec3 = [round(p.x), round(p.y + this.lift), round(p.z)], yaw = round(wrapDeg(this.yaw), 0.1);
    const kind = this.kind;
    if (kind === 'center') { const f = this.onPick; ed.setTool('select'); f?.([round(p.x), round(p.y), round(p.z)]); return; }
    let sel = '';
    ed.history.begin(TEXT[kind]);
    let m: MapDef = ed.map;
    if (kind === 'spawn') {
      const g = ed.ground(p.x, p.z), snap = ed.hasTerrain && p.y - g < 0.05;
      m = { ...m, spawns: [{ pos: [pos[0], snap ? 0.1 : round(p.y + 0.1), pos[2]], yaw, ...(snap ? { snap: true } : {}) }, ...m.spawns.slice(1)] };
      sel = refSpawn(0);
    } else if (kind === 'spot') {
      const n = (m.spots?.length ?? 0) + 1;
      m = { ...m, spots: [...(m.spots ?? []), { name: L(`Spot ${n}`, `Nokta ${n}`), pos, yaw }] };
      sel = refSpot(n - 1);
    } else {
      const id = ed.ensureCourse();
      m = ed.map;
      const n = m.courses.find((c) => c.id === id)!.gates.length;
      const s = m.scale === 'whoop' ? 0.7 : 2.4;
      m = patchCourse(m, id, (c) => withGates(c, [...c.gates, { pos, rot: [0, yaw, 0], size: [s, s], kind: 'checkpoint' }]));
      sel = refGate(id, n);
    }
    ed.history.preview(m, [sel]);
    ed.history.commit();
    ed.setTool('select');
  }
  wheel(steps: number, p: Pointer): boolean {
    if (this.kind === 'center') return false;
    if (p.shift) this.lift = round(Math.max(0, this.lift + steps * (this.ed.map.scale === 'whoop' ? 0.05 : 0.25))); else this.yaw = wrapDeg(this.yaw + steps * this.ed.prefs.peek().angle);
    return true;
  }
  draw(o: Overlay): void {
    const p = this.from ?? this.at;
    if (!p) return;
    const y = p.y + this.lift, k = this.ed.map.scale === 'whoop' ? 0.3 : 1.4, [dx, dz] = dirOf(this.yaw);
    if (this.lift) o.poly([[p.x, p.y, p.z], [p.x, y, p.z]], { color: '#fff', width: 1.5, dash: [4, 4] });
    if (this.kind !== 'center') {
      const tip: Vec3 = [p.x + dx * k, y, p.z + dz * k];
      o.poly([[p.x, y, p.z], tip], { color: ACCENT, width: 3 });
      for (const s of [-1, 1]) o.poly([tip, [tip[0] - (dx - dz * s * 0.6) * k * 0.3, y, tip[2] - (dz + dx * s * 0.6) * k * 0.3]], { color: ACCENT, width: 3 });
    }
    const q = o.project(p.x, y, p.z);
    if (q) { o.dot(q.x, q.y, 5, ACCENT, '#11171a'); o.plate(q.x, q.y + 22, this.ed.text(TEXT[this.kind]), { bg: '#11171a', ink: '#fff', size: 12 }); }
  }
  hints(): Hint[] {
    if (this.kind === 'center') return [{ keys: ['Click'], text: L('choose the centre', 'merkezi seç') }, { keys: ['Esc'], text: L('cancel', 'vazgeç') }];
    return [{ keys: ['Click'], text: L('place', 'yerleştir') }, { keys: ['Drag', 'Wheel'], text: L('direction', 'yön') }, { keys: ['Shift Wheel'], text: L('height', 'yükseklik') }, { keys: ['Esc'], text: L('cancel', 'vazgeç') }];
  }
  cursor(): string { return 'crosshair'; }
}
