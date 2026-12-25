// The pilot's drone behind the menus: a landing pad on the field at the edge of the day, one camera position per menu.
import * as THREE from 'three';
import type { ShowroomView } from '../core/app';
import type { DroneConfig, DroneModel, EnvDef, PartKind } from '../core/types';
import { buildDroneModel } from '../drone/index';
import type { Engine } from '../render/engine';
import { DEG, clamp, ease } from './maths';

interface View {
  /** Direction from the drone to the camera, degrees. 0 looks at the nose. */
  yaw: number; pitch: number;
  /** Distance and aim point in radii of the drone. */
  dist: number; at?: [number, number, number];
  fov?: number;
  /** Where the drone stands in the picture, -1..1. The menus cover the rest. */
  x: number; y: number;
  part?: PartKind;
  spin?: boolean;
}
const VIEWS: Record<Exclude<ShowroomView, 'hidden'>, View> = {
  home: { yaw: 32, pitch: 11, dist: 5.4, x: 0.34, y: -0.06, spin: true },
  garage: { yaw: 38, pitch: 24, dist: 6, x: 0, y: 0.02, spin: true },
  tune: { yaw: 25, pitch: 28, dist: 7.6, x: 0.45, y: 0, spin: true },
  frame: { yaw: 48, pitch: 34, dist: 5.4, x: 0, y: 0, part: 'frame' },
  motor: { yaw: 40, pitch: 22, dist: 2.7, at: [-0.52, 0.05, -0.42], x: 0, y: 0, part: 'motor' },
  prop: { yaw: 42, pitch: 42, dist: 3.4, at: [-0.52, 0.1, -0.42], x: 0, y: 0, part: 'prop' },
  battery: { yaw: 120, pitch: 24, dist: 3.2, at: [0, 0.12, 0.05], x: 0, y: 0, part: 'battery' },
  camera: { yaw: 22, pitch: 10, dist: 2.3, at: [0, 0.12, -0.3], x: 0, y: 0, part: 'camera' },
  electronics: { yaw: 70, pitch: 16, dist: 2.7, at: [0, 0.1, 0], x: 0, y: 0, part: 'fc' },
  top: { yaw: 0, pitch: 86, dist: 6.4, x: 0, y: 0 },
};
/** Low sun from the side of the camera draws every edge of the carbon plates. */
const ENV: EnvDef = { sky: 'golden_hour', sky_rotation: 200, exposure: 0, fog: { density: 0.0009, max_opacity: 0.6 }, bloom: 0.7 };
const SPIN = 5 * DEG;
const PAD = 0.055;

const v = new THREE.Vector3();
const box = new THREE.Box3();

export class Showroom {
  private readonly root = new THREE.Group();
  private readonly table = new THREE.Group();
  private stage: THREE.Object3D | null = null;
  private model: DroneModel | null = null;
  private config: DroneConfig | null = null;
  private key = '';
  private wanted: View | null = VIEWS.home;
  private visible = false;
  private ready = false;
  private ticket = 0;
  private radius = 0.15;
  private explode = 0;
  private explodeTo = 0;
  /** Turntable, turned by hand or slowly by itself. */
  private turn = 0;
  private push = 0;
  private idle = 0;
  private zoom = 1;
  private drag: number | null = null;
  private still = 0;
  private time = 0;
  private readonly cur = { yaw: 40 * DEG, pitch: 14 * DEG, dist: 6, fov: 28, x: 0.3, y: 0, at: new THREE.Vector3() };
  private readonly rpm = new Float32Array(4);
  private readonly health = new Float32Array([1, 1, 1, 1]);
  private readonly off: (() => void)[] = [];

  constructor(private readonly engine: Engine, view: HTMLElement) {
    this.root.name = 'showroom';
    this.root.add(this.table);
    const on = <K extends keyof HTMLElementEventMap>(t: EventTarget, type: K, fn: (e: HTMLElementEventMap[K]) => void): void => { t.addEventListener(type, fn as EventListener, { passive: true }); this.off.push(() => t.removeEventListener(type, fn as EventListener)); };
    on(view, 'pointerdown', (e) => { if (this.visible) this.drag = e.pointerId; });
    on(window, 'pointermove', (e) => { if (this.drag === e.pointerId) { this.push = e.movementX * 0.008 * 60; this.turn += e.movementX * 0.008; this.idle = 0; this.still = 0; } });
    on(window, 'pointerup', (e) => { if (this.drag === e.pointerId) this.drag = null; });
    on(view, 'wheel', (e) => { if (this.visible) { this.zoom = clamp(this.zoom * Math.exp(e.deltaY * 0.0008), 0.55, 1.6); this.still = 0; } });
  }

  /** Resolves when the stage and its drone are on screen. */
  async settled(): Promise<void> {
    while (this.visible && (!this.ready || (this.config && !this.model))) await new Promise((r) => { setTimeout(r, 30); });
    await this.engine.materials.settled();
  }

  /** Menus over the picture move or the window changed: draw again. */
  dirty(): void { this.still = 0; }

  async show(d: DroneConfig | null, view: ShowroomView, explode: number): Promise<void> {
    const ticket = ++this.ticket;
    this.still = 0;
    const next = view === 'hidden' ? null : VIEWS[view];
    if (next !== this.wanted) { this.zoom = 1; this.idle = 0; }
    this.wanted = next;
    this.explodeTo = explode;
    if (!this.visible) {
      this.visible = true;
      this.ready = false;
      this.engine.scene.add(this.root);
      this.build();
      await this.engine.setEnvironment(ENV);
      this.engine.setProbes(null);
      this.engine.setFeed({ style: 'clean', signal: 1, vignette: 0.25, grain: 0, sharpen: 0.2 });
      if (this.visible) { this.ready = true; this.engine.cut(); this.engine.invalidateShadows(); }
    }
    if (d && ticket <= this.ticket) await this.setDrone(d);
    this.model?.highlight(next?.part ?? null);
  }
  hide(): void {
    this.ticket++;
    this.visible = this.ready = false;
    this.root.removeFromParent();
  }

  private async setDrone(d: DroneConfig): Promise<void> {
    const key = JSON.stringify([d.parts, d.appearance, d.battery_mount, d.battery_offset_mm, d.props_out, d.camera_tilt_deg]);
    this.config = d;
    if (key === this.key && this.model) return;
    this.key = key;
    const model = await buildDroneModel(d, this.engine);
    if (this.config !== d) { model.dispose(); return; }
    this.model?.root.removeFromParent();
    this.model?.dispose();
    this.model = model;
    this.table.add(model.root);
    model.root.position.set(0, 0, 0);
    model.setExplode(0);
    model.root.updateMatrixWorld(true);
    // Local bounds: the turntable must not change the size.
    const back = this.table.rotation.y;
    this.table.rotation.y = 0;
    this.table.updateMatrixWorld(true);
    box.setFromObject(model.root);
    this.table.rotation.y = back;
    box.getSize(v);
    this.radius = Math.max(0.05, Math.hypot(v.x, v.z) / 2);
    model.root.position.y = PAD + this.table.position.y - box.min.y;
    model.setExplode(this.explode);
    model.highlight(this.wanted?.part ?? null);
    this.still = 0;
  }

  private build(): void {
    if (this.stage) return;
    const { materials } = this.engine;
    const stage = new THREE.Group();
    const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 96).rotateX(-Math.PI / 2), materials.material('sparse_grass', { variation: 0.6 }));
    ground.receiveShadow = true;
    // A folding landing pad: hard rubber mat, painted ring
    const mat = materials.plain({ color: '#1b1f21', roughness: 0.82 });
    const paint = materials.plain({ color: '#ffc629', roughness: 0.6 });
    const white = materials.plain({ color: '#e8ebe7', roughness: 0.6 });
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.62, PAD, 96), mat);
    pad.position.y = PAD / 2;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.54, 96).rotateX(-Math.PI / 2), paint);
    ring.position.y = PAD + 0.0008;
    const inner = new THREE.Mesh(new THREE.RingGeometry(0.235, 0.25, 96).rotateX(-Math.PI / 2), white);
    inner.position.y = PAD + 0.0008;
    for (const m of [pad, ring, inner]) { m.receiveShadow = true; m.castShadow = m === pad; }
    stage.add(ground, pad, ring, inner);
    this.stage = stage;
    this.root.add(stage);
  }

  frame(dt: number): void {
    if (!this.visible || !this.ready) return;
    const w = this.wanted;
    // Behind a menu that covers everything the picture stands still and costs nothing.
    this.still = w ? 0 : this.still + dt;
    if (this.still > 1.2) return;
    this.time += dt;
    const { cur } = this;
    if (w) {
      const k = ease(dt, 0.32);
      cur.yaw += (w.yaw * DEG - cur.yaw) * k;
      cur.pitch += (w.pitch * DEG - cur.pitch) * k;
      cur.dist += (w.dist * this.zoom - cur.dist) * k;
      cur.fov += ((w.fov ?? 28) - cur.fov) * k;
      cur.x += (w.x - cur.x) * k;
      cur.y += (w.y - cur.y) * k;
      const at = w.at ?? [0, 0, 0];
      cur.at.lerp(v.set(at[0], at[1], at[2]), k);
    }
    this.idle += dt;
    if (this.drag === null) {
      this.push *= Math.exp(-dt * 3.5);
      const auto = w?.spin ? SPIN * clamp((this.idle - 1.5) / 2, 0, 1) : 0;
      this.turn += (this.push + auto) * dt;
      // Close-ups look at one part, the drone turns back to it.
      if (w && !w.spin && this.idle > 1.5) this.turn += (Math.round(this.turn / (2 * Math.PI)) * 2 * Math.PI - this.turn) * ease(dt, 0.5);
    }
    this.table.rotation.y = this.turn;
    if (Math.abs(this.explodeTo - this.explode) > 1e-4) { this.explode += (this.explodeTo - this.explode) * ease(dt, 0.18); this.model?.setExplode(this.explode); }
    this.model?.setRotors(this.rpm, this.health, dt);
    this.model?.setLeds(this.time, 0, false);

    const cam = this.engine.camera;
    const r = this.radius;
    const portrait = cam.aspect < 1;
    const d = cur.dist * r * (portrait ? 1.35 / Math.max(0.5, cam.aspect) * 0.62 : 1) * (1 + this.explode * 0.5);
    v.copy(cur.at).multiplyScalar(r);
    v.y += PAD + r * 0.28;
    cam.position.set(Math.sin(cur.yaw + Math.PI) * Math.cos(cur.pitch) * d, Math.sin(cur.pitch) * d, Math.cos(cur.yaw + Math.PI) * Math.cos(cur.pitch) * d).add(v);
    cam.lookAt(v);
    // The aim point moves inside the picture by shifting the camera, the perspective of the drone stays the same.
    const half = Math.tan((cur.fov * DEG) / 2);
    cam.updateMatrix();
    const e = cam.matrix.elements;
    const sx = -(portrait ? 0 : cur.x) * half * cam.aspect * d;
    const sy = -(cur.y + (portrait ? 0.25 : 0)) * half * d;
    cam.position.x += e[0] * sx + e[4] * sy;
    cam.position.y = Math.max(0.02, cam.position.y + e[1] * sx + e[5] * sy);
    cam.position.z += e[2] * sx + e[6] * sy;
    cam.updateMatrixWorld();
    this.engine.setLens(null);
    cam.fov = cur.fov;
    this.engine.render(dt);
  }

  dispose(): void {
    this.hide();
    for (const f of this.off) f();
    this.model?.dispose();
    this.stage?.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  }
}
