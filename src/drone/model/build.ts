// Puts the pieces together: levels of detail, spinning parts, damage, LEDs, exploded view and highlight.
import * as THREE from 'three';
import type { DroneConfig, DroneModel, PartKind } from '../../core/types';
import type { Engine } from '../../render/engine';
import { computeLayout, type Layout } from '../layout';
import { buildFrame } from './airframe';
import { Atlas } from './atlas';
import { buildAntennas, buildCamera, buildCapacitor, buildExtras, buildReceiver, buildStack, buildVtx } from './avionics';
import { Build, type Detail } from './ctx';
import { bakeField, type Field } from './field';
import { Geo, type V2, type V3 } from './geo';
import { airframeMaterial, discMaterial, lensMaterial, makeUniforms, propMaterial, type DiscUniforms, type DroneUniforms } from './material';
import { buildBattery, buildWires, discGeometry, motorBell, motorStator, propGeo, type BladeCut } from './power';

export interface ModelOptions {
  /** `flight` leaves out the close-up level. Ghosts and distant traffic load in a third of the time and memory. */
  detail?: 'full' | 'flight';
}
export interface DroneModelEx extends DroneModel {
  readonly layout: Layout;
  /** Half of the diagonal including the propellers, metres. */
  readonly radius: number;
  /** Triangles of the levels, for budgets. */
  readonly triangles: number[];
  /** Root of each level of detail, 0 = close-up (missing with `detail: 'flight'`). */
  readonly levels: readonly (THREE.Object3D | undefined)[];
  /** Fixes the level of detail, null for automatic. */
  setLevel(level: 0 | 1 | 2 | null): void;
  /** How strongly highlight() shows, 0..1: rim light on the part, less light on the rest. */
  setGlow(strength: number): void;
}

const EXPOSURE = 1 / 170;
/** Below this speed single blades are drawn, above it the swept disc. rad/s */
const BLADES = 60, DISC = 150;
/** Damage states by health: whole, chipped, broken, only the hub left. */
const stateOf = (h: number): number => (h > 0.82 ? 0 : h > 0.45 ? 1 : h > 0.05 ? 2 : 3);
const CUTS: (BladeCut | undefined)[] = [undefined, { len: [0.93, 0.98, 0.86, 0.96], nick: 0.32 }, { len: [0.46, 0.97, 0.63, 0.35], nick: 0.45 }, { len: [0.14, 0.09, 0.2], nick: 0 }];
const REACH = [1, 0.98, 0.97, 0.18];

const pause = (): Promise<void> => new Promise((ok) => setTimeout(ok, 0));

interface Rotor { pivots: THREE.Object3D[]; bells: THREE.Object3D[]; blades: THREE.Mesh[]; disc: THREE.Mesh; u: DiscUniforms; dir: 1 | -1; angle: number; speed: number; state: number }
interface Piece { mesh: THREE.Object3D; kind: PartKind; rest: THREE.Vector3; explode: THREE.Vector3; material: 'body' | 'spin' | 'prop' | 'other' }

function parts(b: Build): void {
  buildFrame(b); buildStack(b); buildCapacitor(b); buildCamera(b); buildVtx(b); buildAntennas(b); buildReceiver(b); buildBattery(b); buildExtras(b);
  if (b.q < 2) buildWires(b);
}
/** Seen from the camera of the drone: only what reaches out in front of it. */
const OUTER = /^(arm\d|duct\d|wires\d|motor\d|led|guard|bumper|skid)/;

export async function buildDroneModel(c: DroneConfig, engine: Engine, opts: ModelOptions = {}): Promise<DroneModelEx> {
  const l = computeLayout(c), full = opts.detail !== 'flight';
  // Labels need the web font of the interface; without it the canvas falls back silently.
  await document.fonts?.ready;
  const model = new Model(l, engine, full);
  await model.build(full);
  return model;
}

class Model implements DroneModelEx {
  readonly root = new THREE.Group();
  readonly cameraMount = new THREE.Object3D();
  readonly triangles = [0, 0, 0];
  get levels(): readonly (THREE.Object3D | undefined)[] { return this.holder.levels; }
  readonly radius: number;
  private readonly rotors: Rotor[] = [];
  private readonly pieces: Piece[] = [];
  private readonly u: DroneUniforms = makeUniforms();
  /** Spinning parts turn inside the visibility field, they only use the occlusion baked into their vertices. */
  private readonly uSpin: DroneUniforms;
  private readonly atlas: Atlas;
  private field!: Field;
  private readonly owned = new Set<{ dispose(): void }>();
  private readonly mats: Record<'body' | 'spin' | 'prop' | 'other', { plain: THREE.Material; marked: THREE.Material; dimmed: THREE.Material }>;
  private readonly flight: { body: THREE.Material; spin: THREE.Material; prop: THREE.Material };
  private readonly inner: THREE.Object3D[] = [];
  private readonly propCache = new Map<string, THREE.BufferGeometry>();
  private readonly holder: LevelSwitch;
  private readonly marks: { marked: THREE.Vector4; dimmed: THREE.Vector4 }[] = [];
  private readonly outlines = new Map<string, V2[][]>();
  private explode = 0;
  private onboard = false;
  private disposed = false;

  constructor(readonly layout: Layout, private readonly engine: Engine, full: boolean) {
    const l = layout;
    this.root.name = `drone:${l.config.id}`;
    this.radius = (Math.max(...l.motors.map(([x, z]) => Math.hypot(x, z))) + l.propRadius) * 0.001;
    this.atlas = this.own(new Atlas(full ? 2048 : 1024, full ? 1 : 0.5));
    this.u.dAtlas.value = this.atlas.texture;
    this.uSpin = { ...this.u, dBox1: { value: new THREE.Vector4(1, 1, 1, 0) } };
    const patch = <T extends THREE.Material>(m: T, glass = false): T => this.own(engine.materials.patch(m, { glass }));
    const mark = () => { const k = { marked: new THREE.Vector4(), dimmed: new THREE.Vector4() }; this.marks.push(k); return k; };
    const trio = (u: DroneUniforms) => { const k = mark(); return { plain: patch(airframeMaterial(u, true)), marked: patch(airframeMaterial(u, true, k.marked)), dimmed: patch(airframeMaterial(u, true, k.dimmed)) }; };
    const prop = (k?: THREE.Vector4) => { const m = propMaterial(this.uSpin); if (k) (m.userData.mark as THREE.IUniform<THREE.Vector4>).value = k; return patch(m, true); };
    const lens = patch(lensMaterial(), true), k = mark();
    this.mats = full
      ? { body: trio(this.u), spin: trio(this.uSpin), prop: { plain: prop(), marked: prop(k.marked), dimmed: prop(k.dimmed) }, other: { plain: lens, marked: lens, dimmed: lens } }
      : (null as never);
    this.flight = { body: patch(airframeMaterial(this.u, false)), spin: patch(airframeMaterial(this.uSpin, false)), prop: full ? this.mats.prop.plain : prop() };
    this.setGlow(1);
    this.holder = new LevelSwitch(engine.camera, this.radius);
    this.root.add(this.holder);
  }

  private own<T extends { dispose(): void }>(x: T): T { this.owned.add(x); return x; }
  private mm(p: readonly number[]): THREE.Vector3 { const { cg } = this.layout; return new THREE.Vector3((p[0]! - cg[0]) * 0.001, (p[1]! - cg[1]) * 0.001, (p[2]! - cg[2]) * 0.001); }

  async build(full: boolean): Promise<void> {
    const l = this.layout;
    const mid = new Build(l, 1, this.atlas, this.outlines);
    parts(mid);
    const stator = motorStator(mid), bell = motorBell(mid);
    await pause();

    // Visibility field from the medium mesh: every level shares it.
    const solids = [...mid.groups.values()].map((g): { geo: Geo; m?: THREE.Matrix4 } => ({ geo: g.geo }));
    for (const [x, z] of l.motors) { const m = new THREE.Matrix4().makeTranslation(x, 0, z); solids.push({ geo: stator, m }, { geo: bell, m }); }
    this.field = bakeField(solids, full ? 96 : 56);
    this.own(this.field.texture);
    this.u.dField.value = this.field.texture;
    this.u.dBox0.value.set(this.field.min[0] - l.cg[0], this.field.min[1] - l.cg[1], this.field.min[2] - l.cg[2], this.field.cell * 1.05);
    this.u.dBox1.value.set(1 / this.field.size[0], 1 / this.field.size[1], 1 / this.field.size[2], 1);
    await pause();

    const out = l.config.props_out ? 1 : -1;
    for (let i = 0; i < 4; i++) {
      const d = discMaterial();
      this.own(this.engine.materials.patch(d.material, { glass: true }));
      d.u.dBlades.value = l.prop.blades;
      const tint = d.u.dTint.value.set(l.prop.design.carbon ? '#1b1b1d' : l.config.appearance.prop_color);
      // A dark prop leaves a dark veil, a bright one a milky one; both lose saturation in the blur.
      tint.lerp(new THREE.Color(0.35, 0.35, 0.36), 0.12);
      const disc = new THREE.Mesh(this.cached('disc', () => discGeometry(l)), d.material);
      disc.visible = false; disc.renderOrder = 6;
      const dir = (i === 0 || i === 3 ? out : -out) as 1 | -1;
      d.u.dDir.value = dir;
      this.rotors.push({ pivots: [], bells: [], blades: [], disc, u: d.u, dir, angle: i * 1.1 + 0.35, speed: 0, state: 0 });
      disc.position.copy(this.mm([l.motors[i]![0], l.propY, l.motors[i]![1]]));
      this.root.add(disc);
    }

    // Level 1: chase view. Two meshes, so that the on-board view can drop what sits around the lens.
    this.merged(1, mid, stator, bell);
    await pause();
    const far = new Build(l, 2, this.atlas, this.outlines);
    parts(far);
    this.merged(2, far, motorStator(far), motorBell(far));
    await pause();
    if (full && !this.disposed) await this.close();
    this.outlines.clear();
    this.atlas.texture.needsUpdate = true;

    const cam = l.camera_, tilt = THREE.MathUtils.degToRad(cam.tilt);
    this.cameraMount.rotation.x = tilt;
    this.cameraMount.position.copy(this.mm([cam.pos[0], cam.pos[1] + Math.sin(tilt) * cam.size * 0.62, cam.pos[2] - Math.cos(tilt) * cam.size * 0.62]));
    this.root.add(this.cameraMount);
    this.spin();
  }

  private cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.propCache.get(key);
    if (!g) { g = this.own(make()); this.propCache.set(key, g); }
    return g;
  }
  private blade(q: Detail, dir: 1 | -1, state: number): THREE.BufferGeometry { return this.cached(`p${q}|${dir}|${state}`, () => propGeo(this.layout, dir, q, CUTS[state]).toBufferGeometry()); }

  private level(q: Detail): THREE.Group {
    const g = new THREE.Group();
    this.holder.levels[q] = g;
    this.holder.add(g);
    return g;
  }
  /** Bell and propeller of all four motors for one level. */
  private spinning(q: Detail, level: THREE.Object3D, bell: Geo, spin: THREE.Material, prop: THREE.Material): THREE.Mesh[][] {
    const l = this.layout, bg = this.own(bell.toBufferGeometry());
    this.triangles[q] += 4 * bell.tris;
    return this.rotors.map((r, i) => {
      const [x, z] = l.motors[i]!, pivot = new THREE.Object3D(), b = new THREE.Mesh(bg, spin), p = new THREE.Mesh(this.blade(q, r.dir, 0), prop);
      pivot.position.copy(this.mm([x, 0, z])); p.position.y = l.propY * 0.001; p.renderOrder = 5;
      b.castShadow = p.castShadow = true; b.receiveShadow = p.receiveShadow = true;
      pivot.add(b, p); level.add(pivot);
      r.pivots.push(pivot); r.bells.push(b); r.blades[q] = p;
      this.triangles[q] += (p.geometry.index!.count) / 3;
      return [b, p];
    });
  }

  private merged(q: 1 | 2, b: Build, stator: Geo, bell: Geo): void {
    const level = this.level(q), core = new Geo(), outer = new Geo(), l = this.layout;
    for (const [name, g] of b.groups) (OUTER.test(name) ? outer : core).append(g.geo);
    for (const [x, z] of l.motors) outer.append(stator, new THREE.Matrix4().makeTranslation(x, 0, z));
    for (const [geo, hide] of [[outer, false], [core, true]] as const) {
      if (geo.empty) continue;
      const m = new THREE.Mesh(this.own(geo.toBufferGeometry(l.cg)), this.flight.body);
      m.castShadow = m.receiveShadow = true;
      level.add(m);
      this.triangles[q] += geo.tris;
      if (hide) this.inner.push(m);
    }
    this.spinning(q, level, bell, this.flight.spin, this.flight.prop);
  }

  /** Level 0: one mesh per component, full materials. */
  private async close(): Promise<void> {
    const l = this.layout, b = new Build(l, 0, this.atlas, this.outlines), level = this.level(0);
    const steps = [buildFrame, buildStack, (x: Build) => { buildCapacitor(x); buildCamera(x); buildVtx(x); buildAntennas(x); buildReceiver(x); }, buildBattery, buildExtras, buildWires];
    for (const s of steps) { s(b); await pause(); }
    const stator = motorStator(b);
    for (const [name, g] of b.groups) {
      if (g.geo.empty) continue;
      const m = new THREE.Mesh(this.own(g.geo.toBufferGeometry(l.cg)), this.mats.body.plain);
      m.name = name; m.castShadow = m.receiveShadow = true;
      level.add(m);
      this.triangles[0] += g.geo.tris;
      this.piece(m, g.kind, g.explode, 'body');
      if (!OUTER.test(name)) this.inner.push(m);
    }
    l.motors.forEach(([x, z], i) => {
      const at = new Geo();
      at.append(stator, new THREE.Matrix4().makeTranslation(x, 0, z));
      const m = new THREE.Mesh(this.own(at.toBufferGeometry(l.cg)), this.mats.body.plain);
      m.name = `stator${i}`; m.castShadow = m.receiveShadow = true;
      level.add(m);
      this.triangles[0] += at.tris;
      this.piece(m, 'motor', [Math.sign(x) * 34, 4, Math.sign(z) * 34], 'body');
    });
    await pause();
    this.spinning(0, level, motorBell(b), this.mats.spin.plain, this.mats.prop.plain).forEach(([bell, prop], i) => {
      const [x, z] = l.motors[i]!, ux = Math.sign(x) * 34, uz = Math.sign(z) * 34, lift = l.motorDim.height;
      const pivot = bell!.parent!;
      // The pivot turns, so the spread goes to the pivot and only the lift to the parts.
      this.piece(pivot, 'motor', [ux, 4, uz], 'other');
      this.piece(bell!, 'motor', [0, lift * 1.1, 0], 'spin');
      this.piece(prop!, 'prop', [0, lift * 2.3 + 10, 0], 'prop');
    });
    if (!b.lens.empty) {
      const m = new THREE.Mesh(this.own(b.lens.toBufferGeometry(l.cg)), this.mats.other.plain);
      m.renderOrder = 4;
      level.add(m);
      const cam = b.groups.get('camera')!;
      this.piece(m, 'camera', cam.explode, 'other');
      this.inner.push(m);
      this.triangles[0] += b.lens.tris;
    }
  }
  private piece(mesh: THREE.Object3D, kind: PartKind, explode: V3, material: Piece['material']): void {
    const k = this.radius / 0.18;
    this.pieces.push({ mesh, kind, rest: mesh.position.clone(), explode: new THREE.Vector3(...explode).multiplyScalar(0.001 * Math.max(0.35, Math.min(1.8, k))), material });
  }

  // ── DroneModel

  setRotors(rpm: ArrayLike<number>, health: ArrayLike<number>, dt: number): void {
    for (let i = 0; i < 4; i++) {
      const r = this.rotors[i]!, state = stateOf(health[i] ?? 1);
      r.speed = Math.abs(rpm[i] ?? 0) * (Math.PI / 30);
      r.angle = (r.angle + r.dir * r.speed * dt) % (Math.PI * 2);
      if (state !== r.state) {
        r.state = state;
        r.blades.forEach((m, q) => { m.geometry = this.blade(q as Detail, r.dir, state); });
      }
    }
    this.spin();
  }
  private spin(): void {
    for (const r of this.rotors) {
      const t = THREE.MathUtils.smoothstep(r.speed, BLADES, DISC), blades = t < 0.995, disc = t > 0.005 && r.state < 3;
      for (const p of r.pivots) p.rotation.y = r.angle;
      for (const b of r.blades) if (b) b.visible = blades || r.state === 3;
      r.disc.visible = disc && this.explode < 0.01;
      const u = r.u;
      u.dGain.value = t; u.dSweep.value = r.speed * EXPOSURE; u.dAngle.value = r.angle; u.dTip.value = REACH[r.state]!;
    }
  }

  setLeds(t: number, throttle: number, armed: boolean): void {
    const a = this.layout.config.appearance, led = this.u.dLed.value;
    this.u.dTime.value = t % 1000;
    ledColor.set(a.led_color);
    let k = 1;
    if (a.led_mode === 'off') k = 0;
    else if (a.led_mode === 'throttle') { ledColor.setHSL(0.62 - 0.62 * Math.min(1, throttle), 1, 0.5); k = 0.35 + 0.9 * throttle; }
    else if (a.led_mode === 'blink') k = armed ? (t % 1.1 < 0.07 || (t % 1.1 > 0.16 && t % 1.1 < 0.23) ? 2.2 : 0.06) : t % 1 < 0.5 ? 0.8 : 0.1;
    led.set(ledColor.r * k, ledColor.g * k, ledColor.b * k, a.led_mode === 'rainbow' ? 1 : 0);
  }

  setOnboard(onboard: boolean): void {
    if (onboard === this.onboard) return;
    this.onboard = onboard;
    for (const o of this.inner) o.visible = !onboard;
    this.holder.onboard = onboard;
  }

  setExplode(t: number): void {
    this.explode = t;
    for (const p of this.pieces) p.mesh.position.copy(p.rest).addScaledVector(p.explode, t);
    this.u.dBox1.value.w = 1 - Math.min(1, t * 2.5) * 0.85;
    this.spin();
  }

  highlight(kind: PartKind | null): void {
    const stack = kind === 'fc' || kind === 'esc';
    for (const p of this.pieces) {
      if (!(p.mesh instanceof THREE.Mesh)) continue;
      // The four in one board and the flight controller are one stack to the eye.
      const set = this.mats[p.material];
      p.mesh.material = kind === null ? set.plain : p.kind === kind || (stack && (p.kind === 'fc' || p.kind === 'esc')) ? set.marked : set.dimmed;
    }
  }

  setGlow(s: number): void { for (const k of this.marks) { k.marked.set(0.62 * s, 0.30 * s, 0.07 * s, 1 + 0.15 * s); k.dimmed.set(0, 0, 0, 1 - 0.6 * s); } }

  setLevel(level: 0 | 1 | 2 | null): void { this.holder.fixed = level; }

  dispose(): void {
    this.disposed = true;
    this.root.removeFromParent();
    for (const o of this.owned) o.dispose();
    this.owned.clear();
  }
}
const ledColor = new THREE.Color();

/** Chooses the level by how large the drone is in the picture. Runs with the scene graph update, so replays, photo mode and ghosts need no call. */
class LevelSwitch extends THREE.Object3D {
  readonly levels: (THREE.Object3D | undefined)[] = [];
  fixed: 0 | 1 | 2 | null = null;
  onboard = false;
  private last = -1;
  constructor(private readonly camera: THREE.PerspectiveCamera, private readonly radius: number) { super(); }
  override updateMatrixWorld(force?: boolean): void {
    let want = this.fixed ?? -1;
    if (want < 0) {
      const e = this.parent!.matrixWorld.elements, c = this.camera.matrixWorld.elements;
      const d = Math.hypot(e[12]! - c[12]!, e[13]! - c[13]!, e[14]! - c[14]!) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / this.radius;
      // Size in the picture with a bit of inertia against flicker at the border.
      const near = this.last === 0 ? 3.5 : 3, far = this.last === 2 ? 34 : 40;
      want = this.onboard ? 1 : d < near ? 0 : d < far ? 1 : 2;
    }
    if (want === 0 && !this.levels[0]) want = 1;
    if (want !== this.last) { this.last = want; this.levels.forEach((g, i) => { if (g) g.visible = i === want; }); }
    super.updateMatrixWorld(force);
  }
}
