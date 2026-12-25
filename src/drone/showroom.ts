// The drone on the workbench, behind the menus and in the garage: studio light, soft shadows, a camera with a wide open lens that glides from part to part.
//
//   const room = new Showroom(engine, view);   // view: element that receives drag and wheel, the canvas by default
//   await room.enter(); await room.setDrone(config); room.setView('garage', 0.4);
//   every frame: room.update(dt); engine.render(dt);
import * as THREE from 'three';
import type { ShowroomView } from '../core/app';
import type { DroneConfig, EnvDef, PartKind } from '../core/types';
import type { Engine } from '../render/engine';
import type { Layout } from './layout';
import { buildDroneModel, type DroneModelEx } from './model/build';
import { Backdrop } from './stage/backdrop';
import { ContactShadow } from './stage/contact';
import { studioLight } from './stage/light';
import { Workshop } from './stage/workshop';

interface Shot {
  /** Direction from the drone to the camera in degrees: 0 looks at the nose, 90 at its right side... */
  yaw: number; pitch: number;
  /** Distance in radii of the drone (for close-ups in sizes of the part) and the aim point in millimetres. */
  dist: number; at?: (l: Layout) => [x: number, y: number, z: number]; size?: (l: Layout) => number;
  /** Where the subject stands in the picture, -1..1 from the middle. Menus cover the rest. */
  x: number; y: number;
  /** Slow drift around the subject, degrees to each side. */
  sway: number;
  part?: PartKind;
  /** The drone opens at least this far, for what hides inside. */
  open?: number;
}
const motor = (l: Layout): [number, number, number] => [l.motors[1]![0], l.motorDim.height * 0.55, l.motors[1]![1]];
const SHOTS: Record<Exclude<ShowroomView, 'hidden'>, Shot> = {
  home: { yaw: 34, pitch: 12, dist: 3.9, x: 0.34, y: -0.04, sway: 16 },
  garage: { yaw: 38, pitch: 21, dist: 4.0, x: 0, y: 0.02, sway: 12 },
  tune: { yaw: 25, pitch: 24, dist: 5.0, x: 0.45, y: 0, sway: 10 },
  frame: { yaw: 48, pitch: 30, dist: 3.9, x: 0, y: 0, sway: 8, part: 'frame' },
  motor: { yaw: 40, pitch: 22, dist: 10.5, at: motor, size: (l) => l.motorDim.od / 2 + l.motorDim.height / 3, x: 0, y: 0, sway: 9, part: 'motor' },
  prop: { yaw: 46, pitch: 38, dist: 4.6, at: (l) => [l.motors[1]![0], l.propY, l.motors[1]![1]], size: (l) => l.propRadius, x: 0, y: 0, sway: 8, part: 'prop' },
  battery: { yaw: 122, pitch: 24, dist: 6.4, at: (l) => l.battery_.pos, size: (l) => Math.hypot(...l.battery_.size) / 2, x: 0, y: 0, sway: 9, part: 'battery' },
  camera: { yaw: 24, pitch: 10, dist: 11, at: (l) => l.camera_.pos, size: (l) => l.camera_.size * 0.75, x: 0, y: 0, sway: 9, part: 'camera' },
  electronics: { yaw: 58, pitch: 24, dist: 7.6, at: (l) => [0, (l.board.fcY + l.board.escY) / 2, 2], size: (l) => l.board.half * 1.25, x: 0, y: 0, sway: 8, part: 'fc', open: 0.55 },
  // From behind, so that the nose points up in the picture like in every drawing of a quad
  top: { yaw: 180, pitch: 84, dist: 4.6, x: 0, y: 0, sway: 0 },
};
/** Ducts stand in front of their motors: look over the rim, and at the camera from between the front ducts. */
const DUCTED: Partial<Record<ShowroomView, Shot>> = {
  motor: { ...SHOTS.motor, pitch: 50, dist: 12 }, prop: { ...SHOTS.prop, pitch: 50 }, camera: { ...SHOTS.camera, yaw: 5, pitch: 13, dist: 12, sway: 5 },
};
const DEG = Math.PI / 180, FOV = 28;
/** A little brighter than the engine would meter: the bench is the subject, the dark room is not. */
const ENV: EnvDef = { sky: '', sun_intensity: 0, exposure: 0, fog: { density: 0 }, bloom: 0.55, grade: { contrast: 1.06, saturation: 1.04 } };

/** Screens with panels on both sides mark the space between them with data-showroom. */
function freeSpace(): { x: number; half: number } | null {
  const b = document.querySelector('[data-showroom]')?.getBoundingClientRect(), w = innerWidth;
  return b && b.width > w * 0.15 ? { x: (b.left + b.right) / w - 1, half: b.width / w } : null;
}

const v = new THREE.Vector3(), box = new THREE.Box3();
const mix = (dt: number, halfLife: number): number => 1 - 2 ** (-dt / halfLife);
const turnTo = (from: number, to: number): number => { const d = (to - from) % (2 * Math.PI); return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d; };

export class Showroom {
  /** The drone and what stands with it. Added to the scene of the engine between enter() and leave(). */
  readonly root = new THREE.Group();
  private model: DroneModelEx | null = null;
  private key = '';
  private wanted: DroneConfig | null = null;
  private view: ShowroomView = 'home';
  private shot: Shot = SHOTS.home;
  private inside = false;
  private ready = false;
  private stage: { backdrop: Backdrop; shadow: ContactShadow; shop: Workshop; light: THREE.WebGLRenderTarget } | null = null;
  private explode = 0;
  private explodeTo = 0;
  private drop = 0;
  /** What the hand adds to the camera of the view. */
  private readonly hand = { yaw: 0, pitch: 0, zoom: 1, vYaw: 0, vPitch: 0, drag: null as number | null, idle: 99 };
  private readonly cur = { yaw: 34 * DEG, pitch: 13 * DEG, dist: 1, x: 0.3, y: 0, at: new THREE.Vector3() };
  private snap = true;
  private time = 0;
  /** Seconds since a part was pointed out: it flashes up and then settles, so that the picture stays true to the material. */
  private lit = 0;
  /** Middle and half width of what the panels leave free, -1..1 across the picture. */
  private gap: { x: number; half: number } | null = null;
  private lookAt = 0;
  private readonly stop = new Float32Array(4);
  private readonly whole = new Float32Array([1, 1, 1, 1]);
  private readonly off: (() => void)[] = [];
  /** Lowest point of the drone below its CG. */
  private foot = 0.03;

  constructor(private readonly engine: Engine, view: HTMLElement = engine.renderer.domElement) {
    this.root.name = 'showroom';
    const on = <K extends keyof HTMLElementEventMap>(t: EventTarget, type: K, fn: (e: HTMLElementEventMap[K]) => void): void => { t.addEventListener(type, fn as EventListener, { passive: true }); this.off.push(() => t.removeEventListener(type, fn as EventListener)); };
    const h = this.hand;
    on(view, 'pointerdown', (e) => { if (this.inside && this.view !== 'hidden') { h.drag = e.pointerId; h.vYaw = h.vPitch = 0; } });
    on(window as never, 'pointermove', (e) => {
      if (h.drag !== e.pointerId) return;
      const dx = -e.movementX * 0.0065, dy = e.movementY * 0.0045;
      h.yaw += dx; h.pitch += dy; h.vYaw = dx * 60; h.vPitch = dy * 60; h.idle = 0;
    });
    const up = (e: PointerEvent) => { if (h.drag === e.pointerId) h.drag = null; };
    on(window as never, 'pointerup', up); on(window as never, 'pointercancel', up);
    on(view, 'wheel', (e) => { if (this.inside && this.view !== 'hidden') { h.zoom = THREE.MathUtils.clamp(h.zoom * Math.exp(e.deltaY * 0.0008), 0.5, 1.7); h.idle = 0; } });
  }

  /** Lights the studio and takes over the scene. The drone may be set before or after. */
  async enter(): Promise<void> {
    if (this.inside) return;
    this.inside = true; this.ready = false; this.snap = true;
    const { engine } = this;
    await engine.setEnvironment(ENV);
    engine.setProbes(null);
    engine.setFeed({ style: 'clean', signal: 1, vignette: 0.32, grain: 0.05, sharpen: 0.15 });
    if (!this.inside) return;
    const s = (this.stage ??= this.build());
    engine.scene.add(this.root, s.backdrop.quad);
    this.useLight();
    s.shadow.restart();
    this.ready = true;
  }
  /** Gives the scene back. What was built stays in memory for the next visit, dispose() frees it. */
  leave(): void {
    this.inside = this.ready = false;
    this.hand.drag = null;
    this.root.removeFromParent();
    this.stage?.backdrop.quad.removeFromParent();
  }

  async setDrone(c: DroneConfig | null): Promise<void> {
    this.wanted = c;
    if (!c) { this.model?.dispose(); this.model = null; this.key = ''; this.stage?.shadow.restart(); return; }
    const key = JSON.stringify([c.parts, c.appearance, c.battery_mount, c.battery_offset_mm, c.props_out, c.camera_tilt_deg]);
    if (key === this.key) return;
    this.key = key;
    const other = !this.model || this.model.layout.config.parts.frame !== c.parts.frame;
    const model = await buildDroneModel(c, this.engine);
    if (this.wanted !== c && JSON.stringify(this.wanted) !== JSON.stringify(c)) { model.dispose(); return; }
    this.model?.dispose();
    this.model = model;
    model.setLevel(0);
    model.root.position.set(0, 0, 0);
    model.root.updateMatrixWorld(true);
    // The prop discs are hidden but have bounds: measure the airframe only.
    this.foot = -box.setFromObject(model.levels[1]!).min.y;
    this.root.add(model.root);
    model.setExplode(this.explode);
    this.mark();
    // Another drone is put down on the bench, a changed part appears in place.
    this.drop = other ? 1 : 0;
    this.stage?.shadow.restart();
    await this.engine.precompile(model.root).catch(() => undefined);
  }

  setView(view: ShowroomView, explode?: number): void {
    if (explode !== undefined) this.explodeTo = THREE.MathUtils.clamp(explode, 0, 1);
    if (view === this.view) return;
    this.view = view;
    if (view === 'hidden') { this.hand.drag = null; return; }
    this.shot = SHOTS[view];
    this.lookAt = 0;
    // The camera continues from where it is; the hand starts at zero again.
    const h = this.hand; h.yaw = h.pitch = h.vYaw = h.vPitch = 0; h.zoom = 1; h.idle = 99;
    this.mark();
  }
  private mark(): void { this.model?.highlight(this.shot.part ?? null); this.lit = 0; }

  /** True while there is something to draw. Behind an opaque menu (`hidden`) the last picture can stay. */
  get active(): boolean { return this.ready && this.view !== 'hidden'; }
  /** Draw calls of the workshop behind the drone, which the statistics of the engine do not see. */
  get backdropCalls(): number { return this.stage?.backdrop.calls ?? 0; }

  /** Moves camera and parts and prepares the picture. Call engine.render() afterwards. */
  update(dt: number): void {
    const s = this.stage, m = this.model;
    if (!this.active || !s) return;
    this.time += dt;
    this.useLight();
    const { engine, cur, hand } = this, cam = engine.camera, shot = (m?.layout.duct && DUCTED[this.view]) || this.shot;

    // Parts
    if (m) {
      const was = this.explode, fell = this.drop;
      const to = Math.max(this.explodeTo, shot.open ?? 0);
      this.explode += (to - this.explode) * mix(dt, 0.14);
      if (Math.abs(to - this.explode) < 1e-3) this.explode = to;
      if (this.explode !== was) m.setExplode(this.explode);
      this.drop = this.drop < 2e-3 ? 0 : this.drop * 2 ** (-dt / 0.055);
      const y = this.foot + m.radius * (0.16 * this.drop + 0.62 * this.explode);
      m.root.position.set(0, y, 0);
      m.setRotors(this.stop, this.whole, dt);
      m.setLeds(this.time, 0, false);
      this.lit += dt;
      m.setGlow(0.1 + 0.9 * THREE.MathUtils.smoothstep(this.lit, 0, 0.18) * (1 - THREE.MathUtils.smoothstep(this.lit, 0.45, 1.5)));
      m.root.updateMatrixWorld(true);
      const moving = this.explode !== was || this.drop !== fell;
      if (moving) s.shadow.restart(true); else if (!s.shadow.settled) s.shadow.restart();
    }

    // Camera
    const l = m?.layout, r = m?.radius ?? 0.18, k = this.snap ? 1 : mix(dt, 0.17);
    if (hand.drag === null) {
      hand.idle += dt;
      hand.yaw += hand.vYaw * dt; hand.pitch += hand.vPitch * dt;
      const slow = 2 ** (-dt / 0.16); hand.vYaw *= slow; hand.vPitch *= slow;
    }
    const spread = 1 + 0.42 * this.explode, sway = Math.sin(this.time * 0.105) * shot.sway * DEG * THREE.MathUtils.smoothstep(hand.idle, 1.5, 6);
    const pitch = THREE.MathUtils.clamp(shot.pitch * DEG + hand.pitch, 3.5 * DEG, 86 * DEG);
    hand.pitch = pitch - shot.pitch * DEG;
    cur.yaw += turnTo(cur.yaw, shot.yaw * DEG + hand.yaw + sway) * k;
    cur.pitch += (pitch - cur.pitch) * k;
    const size = l && shot.size ? shot.size(l) * 0.001 : r;
    const portrait = engine.size.x > 2 && engine.size.x < engine.size.y;
    if (this.time >= this.lookAt || this.snap) { this.lookAt = this.time + 0.2; this.gap = freeSpace(); }
    // The whole drone has to fit between the panels, a close-up only stands in the middle of the gap.
    const gap = portrait ? null : this.gap, wide = l?.duct ? 1.08 : 1, fit = gap && !shot.at ? wide / (Math.tan(FOV * DEG / 2) * (engine.size.x / Math.max(1, engine.size.y)) * gap.half * 0.97) : 0;
    cur.dist += (Math.max(shot.dist, fit) * size * hand.zoom * spread * (portrait ? 1.5 : 1) - cur.dist) * k;
    cur.x += ((portrait ? 0 : gap ? gap.x : shot.x) - cur.x) * k; cur.y += (shot.y + (portrait ? 0.25 : 0) - cur.y) * k;
    if (l && shot.at) { const [x, y, z] = shot.at(l); v.set((x - l.cg[0]) * 0.001, this.foot + (y - l.cg[1]) * 0.001, (z - l.cg[2]) * 0.001); v.y += this.lift(shot.part, r); } else v.set(0, this.foot * 0.9 + r * 0.62 * this.explode, 0);
    cur.at.lerp(v, k);
    this.snap = false;

    const half = Math.tan(FOV * DEG / 2), d = cur.dist, aspect = engine.size.y > 1 ? engine.size.x / engine.size.y : cam.aspect;
    cam.fov = FOV; cam.aspect = aspect;
    cam.position.set(-Math.sin(cur.yaw) * Math.cos(cur.pitch), Math.sin(cur.pitch), -Math.cos(cur.yaw) * Math.cos(cur.pitch)).multiplyScalar(d).add(cur.at);
    cam.lookAt(cur.at);
    // The subject moves inside the picture by shifting the camera, its perspective stays the same.
    cam.updateMatrix();
    const e = cam.matrix.elements, sx = -cur.x * half * aspect * d, sy = -cur.y * half * d;
    cam.position.x += e[0]! * sx + e[4]! * sy; cam.position.z += e[2]! * sx + e[6]! * sy;
    cam.position.y = Math.max(0.012 + r * 0.1, cam.position.y + e[1]! * sx + e[5]! * sy);
    engine.setLens(null);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);

    if (m) s.shadow.update(this.explode > 0 ? m.levels[0] ?? m.levels[1]! : m.levels[1]!, Math.max(0.12, r * (2.6 + 1.6 * this.explode)), this.explode > 0 ? 4 : 8);
    s.shop.update();
    s.shop.level.value = engine.exposure / EXPO;
    s.backdrop.scene.environmentIntensity = engine.scene.environmentIntensity;
    const w = engine.size.x, h = engine.size.y;
    if (w > 2) s.backdrop.render(cam, w, h, d, 0.036);
  }
  /** Exploded parts are found where they went. */
  private lift(part: PartKind | undefined, r: number): number {
    const k = this.explode * r / 0.18;
    return k * (0.112 + (part === 'battery' ? 0.096 : part === 'prop' ? 0.045 : part === 'fc' ? 0.03 : 0));
  }

  private useLight(): void {
    const s = this.stage, scene = this.engine.scene;
    if (!s || scene.environment === s.light.texture) return;
    scene.environment = s.backdrop.scene.environment = s.light.texture;
  }

  private build(): NonNullable<Showroom['stage']> {
    const { engine } = this, q = engine.settings.quality, low = q === 'low';
    const pm = new THREE.PMREMGenerator(engine.renderer), eq = studioLight(1 / EXPO), light = pm.fromEquirectangular(eq) as THREE.WebGLRenderTarget;
    eq.dispose(); pm.dispose();
    const backdrop = new Backdrop(engine.renderer, low ? 20 : q === 'medium' ? 32 : 56, low ? 0 : 4, low ? 0.75 : 1), shadow = new ContactShadow(engine.renderer, low ? 384 : 768);
    const shop = new Workshop(engine, shadow);
    backdrop.scene.add(shop.root);
    return { backdrop, shadow, shop, light };
  }

  /** Frees everything. The engine lives on. */
  dispose(): void {
    this.leave();
    for (const f of this.off) f();
    this.model?.dispose(); this.model = null;
    const s = this.stage;
    if (s) { s.shop.dispose(); s.backdrop.dispose(); s.shadow.dispose(); s.light.dispose(); }
    this.stage = null;
  }
}
/** Exposure of the neutral sky the engine falls back to without a sky id: scene units to display units. */
const EXPO = 0.6;

