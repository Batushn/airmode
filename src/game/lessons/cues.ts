// The living part of the lesson marks: a diamond over the place to fly to, an arrow at the edge of the picture when that place is out of sight,
// and the drone-sized target of the tracking lesson. The still parts (boxes, pads, lines) come from game/lesson-markers.ts.
import { BufferGeometry, Color, Float32BufferAttribute, Group, IcosahedronGeometry, Matrix4, Mesh, OctahedronGeometry, type PerspectiveCamera, type ShaderMaterial, TorusGeometry, Vector3 } from 'three';
import { AFTER, glow, NEXT } from '../guide';
import { clamp } from './flight';
import type { LessonRunner } from './engine';
import { GatesGoal, zoneCentre } from './goals';

const HOT = new Color(1, 0.45, 0.1);
const to = new Vector3(), fwd = new Vector3(), side = new Vector3(), up = new Vector3(), at = new Vector3(), bx = new Vector3(), by = new Vector3();
const m = new Matrix4();

function tinted(g: BufferGeometry, color: Color, fade: (x: number, y: number, z: number) => number): BufferGeometry {
  const p = g.getAttribute('position'), n = p.count, f = new Float32Array(n), t = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { f[i] = fade(p.getX(i), p.getY(i), p.getZ(i)); color.toArray(t, i * 3); }
  g.setAttribute('aFade', new Float32BufferAttribute(f, 1));
  g.setAttribute('aTint', new Float32BufferAttribute(t, 3));
  return g;
}
/** Arrow in the XY plane, tip at +Y. */
function arrow(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([0, 0.5, 0, 0.42, -0.1, 0, 0.42, -0.38, 0, 0, 0.2, 0, -0.42, -0.38, 0, -0.42, -0.1, 0], 3));
  g.setIndex([0, 3, 1, 1, 3, 2, 0, 5, 3, 5, 4, 3]);
  return tinted(g, NEXT, () => 0.95);
}

export class LessonCues {
  readonly root = new Group();
  private readonly world: ShaderMaterial = glow();
  private readonly near: ShaderMaterial = glow();
  private readonly veil: ShaderMaterial = glow();
  private readonly diamond = new Mesh(tinted(new OctahedronGeometry(1).scale(0.62, 1, 0.62), NEXT, (_x, y) => 0.45 + 0.5 * Math.abs(y)), this.world);
  /** The same mark behind a wall or a rock: on a map nobody knows yet the next place is often hidden. */
  private readonly behind = new Mesh(tinted(new OctahedronGeometry(1).scale(0.62, 1, 0.62), NEXT, (_x, y) => 0.4 + 0.35 * Math.abs(y)), this.veil);
  private readonly pointer = new Mesh(arrow(), this.near);
  private readonly mover = new Group();
  private readonly stem = new Mesh(tinted(new BufferGeometry().setAttribute('position', new Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, -1, 0, -0.5, -1, 0, 0, 0, -0.5, 0, 0, 0.5, 0, -1, 0.5, 0, -1, -0.5], 3)).setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]), AFTER, (_x, y) => (y < -0.5 ? 0.05 : 0.5)), this.world);
  private time = 0;
  private aside = 0;

  constructor() {
    this.root.name = 'lesson cues';
    this.world.uniforms.uNear.value = this.veil.uniforms.uNear.value = 1.4;
    this.veil.depthTest = false;
    this.mover.add(new Mesh(tinted(new IcosahedronGeometry(0.24, 2), HOT, (_x, y) => 0.75 + y), this.world), new Mesh(tinted(new TorusGeometry(0.55, 0.035, 8, 40).rotateX(Math.PI / 2), HOT, () => 0.9), this.world));
    this.root.add(this.diamond, this.behind, this.pointer, this.mover, this.stem);
    this.root.traverse((o) => { o.renderOrder = 21; if (o instanceof Mesh) { o.castShadow = o.receiveShadow = false; o.frustumCulled = false; } });
    this.pointer.renderOrder = 30;
  }

  update(dt: number, runner: LessonRunner, camera: PerspectiveCamera, exposure: number, ground: (x: number, z: number) => number): void {
    this.time += dt;
    const live = runner.phase !== 'done' && runner.phase !== 'praise', g = runner.goal, type = runner.step?.goal.type, target = live && type !== 'sticks' && type !== 'arm' && type !== 'ack' ? g?.target : null;
    this.world.uniforms.uLevel.value = this.near.uniforms.uLevel.value = this.veil.uniforms.uLevel.value = 1 / Math.max(1e-4, exposure);
    const mv = live ? g?.mover : undefined;
    this.mover.visible = this.stem.visible = !!mv;
    if (mv) {
      this.mover.position.set(mv[0], mv[1], mv[2]);
      this.mover.rotation.set(Math.sin(this.time * 2.1) * 0.12, this.time * 1.5, 0);
      this.stem.position.copy(this.mover.position);
      this.stem.scale.set(0.05, Math.max(0.1, mv[1] - ground(mv[0], mv[2])), 0.05);
    }
    if (!target) { this.diamond.visible = this.behind.visible = this.pointer.visible = false; this.aside = 0; return; }
    to.set(target[0], target[1], target[2]).sub(camera.position);
    const d = to.length();
    // Rings and lines show the way themselves, the diamond is for places in the open and for the next gate of a whole track
    const tour = type === 'course' || type === 'spots', open = !mv && (tour || type === 'hold' || type === 'visit' || type === 'land' || type === 'orbit');
    this.diamond.visible = open && d > (type === 'course' ? 1.5 : 4);
    this.behind.visible = this.diamond.visible && tour;
    if (this.diamond.visible) {
      const s = clamp(d * (tour ? 0.024 : 0.014), type === 'course' ? 0.05 : 0.12, tour ? 9 : 1.4);
      this.diamond.position.set(target[0], target[1] + this.lift(runner) + s * 1.6 + Math.sin(this.time * 2.4) * s * 0.25, target[2]);
      this.diamond.scale.setScalar(s);
      this.diamond.rotation.y = this.time * 1.4;
      this.behind.position.copy(this.diamond.position); this.behind.scale.copy(this.diamond.scale); this.behind.rotation.copy(this.diamond.rotation);
    }
    // Out of the picture: an arrow near the edge, turned towards the target
    const e = camera.matrixWorld.elements;
    fwd.set(-e[8], -e[9], -e[10]).normalize(); side.set(e[0], e[1], e[2]).normalize(); up.set(e[4], e[5], e[6]).normalize();
    to.divideScalar(d || 1);
    const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * Math.min(1.35, camera.aspect)), off = Math.acos(clamp(to.dot(fwd), -1, 1));
    this.aside = clamp(this.aside + (off > half * 0.95 && d > 3 ? dt : -dt) * 5, 0, 1);
    this.pointer.visible = this.aside > 0.02;
    if (!this.pointer.visible) return;
    let x = to.dot(side), y = to.dot(up);
    const l = Math.hypot(x, y);
    if (l < 0.05) { x = 1; y = 0; } else { x /= l; y /= l; }
    const r = Math.tan((camera.fov * Math.PI) / 360) * 0.66, k = 1 + 0.06 * Math.sin(this.time * 6);
    at.copy(camera.position).addScaledVector(fwd, 1).addScaledVector(side, x * r * k * 1.15).addScaledVector(up, y * r * k);
    const s = r * 0.17 * this.aside;
    bx.copy(side).multiplyScalar(y * s).addScaledVector(up, -x * s);
    by.copy(side).multiplyScalar(x * s).addScaledVector(up, y * s);
    m.makeBasis(bx, by, fwd.multiplyScalar(-s));
    m.setPosition(at);
    this.pointer.matrixAutoUpdate = false;
    this.pointer.matrix.copy(m);
    this.pointer.matrixWorldNeedsUpdate = true;
  }
  /** Height of the mark above its centre. */
  private lift(runner: LessonRunner): number {
    const g = runner.step.goal;
    const z = g.type === 'hold' ? g.zone : g.type === 'visit' ? g.zones[Math.min(runner.goal.index, g.zones.length - 1)] : undefined;
    if (g.type === 'course' && runner.goal instanceof GatesGoal) return runner.goal.current.spec.size[1] / 2;
    if (!z) return g.type === 'land' ? 1.2 : g.type === 'orbit' ? 0 : 0.8;
    return z.shape === 'box' ? z.half[1] : z.shape === 'sphere' ? z.r * 0.85 : z.at[1] + z.h[1] - zoneCentre(z)[1];
  }
  dispose(): void {
    this.root.removeFromParent();
    this.root.traverse((o) => { if (o instanceof Mesh) (o.geometry as BufferGeometry).dispose(); });
    this.world.dispose(); this.near.dispose(); this.veil.dispose();
  }
}
