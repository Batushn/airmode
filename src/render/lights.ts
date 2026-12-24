// Pool of real-time lamps. World code adds as many as it likes, the nearest ones are drawn. The number is not part of the shaders,
// so lamps can come and go without recompiling anything.
import * as THREE from 'three';
import type { FrameBlock } from './frame';
import { MAX_LIGHTS } from './frame';

export interface LampDef {
  type: 'point' | 'spot';
  pos: THREE.Vector3;
  /** Direction of a spot in world space. */
  dir?: THREE.Vector3;
  color: THREE.ColorRepresentation;
  /** Same units as PrefabLight.intensity: 1 = a bright LED bar. */
  intensity: number;
  range: number;
  /** Full opening angle of a spot in degrees. */
  angle?: number;
}
export class Lamp {
  readonly pos = new THREE.Vector3();
  readonly dir = new THREE.Vector3(0, -1, 0);
  readonly color = new THREE.Color();
  intensity = 1;
  range = 10;
  /** Full opening angle in degrees, 0 for a point light. */
  angle = 0;
  visible = true;
  /** @internal fades the lamp in and out when it enters or leaves the chosen set */
  weight = 0;
  /** @internal */
  score = 0;
  constructor(d: LampDef) {
    this.pos.copy(d.pos);
    if (d.dir) this.dir.copy(d.dir).normalize();
    this.color.set(d.color);
    this.intensity = d.intensity;
    this.range = d.range;
    if (d.type === 'spot') this.angle = d.angle ?? 60;
  }
}

export class LightPool {
  readonly lamps: Lamp[] = [];
  limit = MAX_LIGHTS;
  private shown: Lamp[] = [];
  constructor(private frame: FrameBlock) {}

  add(d: LampDef): Lamp { const l = new Lamp(d); this.lamps.push(l); return l; }
  remove(l: Lamp): void {
    for (const list of [this.lamps, this.shown]) { const i = list.indexOf(l); if (i >= 0) list.splice(i, 1); }
  }
  clear(): void { this.lamps.length = 0; this.shown.length = 0; }

  update(eye: THREE.Vector3, dt: number, exposure: number, unit: number): void {
    const shown = this.shown;
    for (const l of this.lamps) {
      const d = Math.max(l.pos.distanceTo(eye) - l.range * 0.5, 0.5);
      // Lamps already on screen get a bonus against flicker between two equal ones.
      l.score = l.visible && l.intensity > 0 ? ((l.intensity * l.range) / (d * d)) * (l.weight > 0 ? 1.3 : 1) : 0;
    }
    // Insertion into a small sorted list, no garbage.
    const step = dt * 4;
    for (let i = shown.length - 1; i >= 0; i--) { const l = shown[i]!; if (l.score <= 0 && l.weight <= 0) shown.splice(i, 1); }
    for (const l of this.lamps) {
      if (l.score <= 0 || shown.includes(l)) continue;
      if (shown.length < this.limit) { shown.push(l); continue; }
      let worst = 0;
      for (let i = 1; i < shown.length; i++) if (shown[i]!.score < shown[worst]!.score) worst = i;
      const w = shown[worst]!;
      if (w.score >= l.score) continue;
      // The loser has to fade out before its place is free.
      w.weight -= step * 2;
      if (w.weight <= 0) { w.weight = 0; shown[worst] = l; }
    }
    const f = this.frame, k = exposure * unit;
    shown.forEach((l, i) => {
      l.weight = Math.min(1, Math.max(0, l.weight + (l.score > 0 ? step : -step)));
      const e = k * l.intensity * l.weight;
      f.set('lightP', l.pos.x, l.pos.y, l.pos.z, 1 / (l.range * l.range), i);
      if (l.angle > 0) {
        const outer = Math.cos(THREE.MathUtils.degToRad(l.angle / 2)), inner = Math.cos(THREE.MathUtils.degToRad(l.angle / 2) * 0.6);
        f.set('lightC', l.color.r * e, l.color.g * e, l.color.b * e, outer, i);
        f.set('lightD', l.dir.x, l.dir.y, l.dir.z, 1 / Math.max(inner - outer, 1e-3), i);
      } else {
        f.set('lightC', l.color.r * e, l.color.g * e, l.color.b * e, -2, i);
        f.set('lightD', 0, -1, 0, 1, i);
      }
    });
    f.setAt('misc', 0, shown.length);
  }
}
