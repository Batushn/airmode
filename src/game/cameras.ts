// All views of a flight. Every camera is built from continuous rotations, nothing here can flip when the drone passes overhead or rolls through zenith.
import { MathUtils, Quaternion, Vector3, type Box3, type PerspectiveCamera } from 'three';
import type { DroneModel, InputFrame, Vec3 } from '../core/types';
import type { ISim } from '../sim/api';
import { DEG, Tracker, clamp, ease, smoothstep, wrapPi } from './maths';
import { makePose, type Playback, type Pose } from './recording';

export type CameraMode = 'fpv' | 'chase' | 'los' | 'orbit' | 'free' | 'tv';
export type Cast = ISim['raycast'];

/** What the cameras look at. */
export interface Subject { pos: Vector3; quat: Quaternion; vel: Vector3; /** gyro vibration RMS in deg/s and rotor speed in Hz, for the on-board picture */ vibration: number; rotorHz: number; /** half size of the drone */ radius: number }
export interface Lens { /** diagonal field of view */ fovDeg: number; fisheye: number }

/** Diagonal field of view of a picture with the given vertical one. */
export function diagonalFov(verticalDeg: number, aspect: number): number { return (2 * Math.atan(Math.tan((verticalDeg * DEG) / 2) * Math.hypot(1, aspect))) / DEG; }

const UP = new Vector3(0, 1, 0);
const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const half = new Vector3();
const TINY = new Vector3(0.05, 0.05, 0.05);
const qa = new Quaternion();
const o3: Vec3 = [0, 0, 0];
const d3: Vec3 = [0, 0, 0];

/** Free way from `from` towards `to`, 0..1 of the distance, keeping `pad` metres from the wall. */
function openWay(cast: Cast, from: Vector3, to: Vector3, pad: number): number {
  const len = from.distanceTo(to);
  if (len < 1e-3) return 1;
  o3[0] = from.x; o3[1] = from.y; o3[2] = from.z;
  d3[0] = (to.x - from.x) / len; d3[1] = (to.y - from.y) / len; d3[2] = (to.z - from.z) / len;
  const h = cast(o3, d3, len + pad);
  return h ? clamp((h.t - pad) / len, 0.04, 1) : 1;
}

// ───────────────────────────── On board

const HISTORY = 48;
/** Poses of the last frames, so that the picture can be shown as late as the video system delivers it. */
class PoseDelay {
  private readonly t = new Float64Array(HISTORY);
  private readonly d = new Float32Array(HISTORY * 7);
  private n = 0;
  private now = 0;
  reset(): void { this.n = 0; }
  push(dt: number, p: Vector3, q: Quaternion): void {
    this.now += dt;
    const i = this.n++ % HISTORY;
    this.t[i] = this.now;
    this.d.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w], i * 7);
  }
  get(delay: number, p: Vector3, q: Quaternion): void {
    const want = this.now - delay;
    const first = Math.max(0, this.n - HISTORY);
    let k = this.n - 1;
    while (k > first && this.t[k % HISTORY] > want) k--;
    const i = (k % HISTORY);
    const j = (Math.min(k + 1, this.n - 1) % HISTORY);
    const span = this.t[j] - this.t[i];
    const f = span > 1e-9 ? clamp((want - this.t[i]) / span, 0, 1) : 0;
    const d = this.d;
    const x = i * 7;
    const y = j * 7;
    p.set(d[x] + (d[y] - d[x]) * f, d[x + 1] + (d[y + 1] - d[x + 1]) * f, d[x + 2] + (d[y + 2] - d[x + 2]) * f);
    q.set(d[x + 3], d[x + 4], d[x + 5], d[x + 6]).slerp(qa.set(d[y + 3], d[y + 4], d[y + 5], d[y + 6]), f);
  }
}

class FpvCamera {
  /** Lens position and direction in the frame of the drone. */
  readonly offset = new Vector3(0, 0.03, -0.05);
  readonly mount = new Quaternion();
  latency = 0;
  back = false;
  private readonly delay = new PoseDelay();
  private phase = 0;

  setMount(model: DroneModel): void {
    const m = model.cameraMount;
    model.root.updateWorldMatrix(true, true);
    const inv = model.root.matrixWorld.clone().invert().multiply(m.matrixWorld);
    inv.decompose(this.offset, this.mount, c);
  }
  reset(): void { this.delay.reset(); }
  update(dt: number, s: Subject, pos: Vector3, quat: Quaternion): void {
    if (this.latency > 0) { this.delay.push(dt, s.pos, s.quat); this.delay.get(this.latency, pos, quat); }
    else { pos.copy(s.pos); quat.copy(s.quat); }
    pos.addScaledVector(a.copy(this.offset).applyQuaternion(quat), 1);
    if (this.back) quat.multiply(qa.setFromAxisAngle(UP, Math.PI));
    quat.multiply(this.mount);
    // The camera moves with the frame: an angle of rate / (2 pi f), sampled by the frame rate of the picture. Healthy drones stay far below a pixel.
    if (s.vibration > 1 && s.rotorHz > 5) {
      this.phase = (this.phase + s.rotorHz * dt) % 1000;
      const amp = Math.min(0.012, (s.vibration * DEG * 1.414) / (2 * Math.PI * s.rotorHz));
      const f = this.phase * 2 * Math.PI;
      quat.multiply(qa.set(Math.sin(f) * amp * 0.5, Math.sin(f * 1.07 + 1) * amp * 0.25, Math.cos(f * 0.96) * amp * 0.5, 1).normalize());
    }
  }
}

// ───────────────────────────── Chase

class ChaseCamera {
  distance = 1.65;
  private readonly dir = new Vector3(0, 0, -1);
  private readonly at = new Vector3();
  private readonly look = new Vector3();
  private readonly last = new Vector3();
  private readonly moved = new Vector3();
  private readonly track = new Tracker();
  private way = 1;
  private fresh = true;
  constructor(private readonly cast: Cast) {}
  reset(): void { this.fresh = true; this.track.reset(); }

  update(dt: number, s: Subject, pos: Vector3, quat: Quaternion): void {
    // The way the drone really went, right also in slow motion and in a replay at another speed
    if (this.fresh) this.moved.set(0, 0, 0); else this.moved.copy(s.pos).sub(this.last);
    this.last.copy(s.pos);
    // Direction of travel when there is one, else the nose. Both only as a heading, and only while they are clearly horizontal:
    // in a loop or a vertical dive the camera keeps its side instead of swinging round.
    a.copy(s.vel).setY(0);
    const speed = a.length();
    b.set(0, 0, -1).applyQuaternion(s.quat).setY(0);
    const level = clamp((c.set(0, 1, 0).applyQuaternion(s.quat).y - 0.1) / 0.6, 0, 1) * b.length();
    const flat = speed / (s.vel.length() + 0.5);
    const wv = smoothstep(1.5, 7, speed) * flat * flat;
    const wn = (1 - wv) * smoothstep(0.35, 0.8, level);
    if (this.fresh) {
      if (b.lengthSq() > 0.01) this.dir.copy(b).normalize();
      this.way = 1;
    } else {
      a.multiplyScalar(wv / Math.max(speed, 1e-3)).addScaledVector(b, wn / Math.max(b.length(), 1e-3));
      if (a.lengthSq() > 1e-4) {
        const have = Math.atan2(this.dir.x, -this.dir.z);
        const err = wrapPi(Math.atan2(a.x, -a.z) - have);
        const turn = clamp(err * 3.2 * Math.min(1, a.length()), -2.4, 2.4) * dt;
        this.dir.set(Math.sin(have + turn), 0, -Math.cos(have + turn));
      }
    }
    const size = Math.max(0.12, s.radius);
    const reach = this.distance * (size / 0.15) ** 0.7;
    // Falls back a little when the drone gets fast, sits above it, and leads the view.
    const dist = reach * (1 + 0.45 * smoothstep(5, 35, s.vel.length()));
    b.copy(s.pos).addScaledVector(this.dir, -dist);
    b.y += reach * 0.36;
    const way = openWay(this.cast, s.pos, b, 0.18);
    this.way = way < this.way ? way + (this.way - way) * Math.exp(-dt / 0.03) : this.way + (way - this.way) * ease(dt, 0.6);
    a.copy(s.pos).lerp(b, this.way);
    if (this.fresh) this.at.copy(a);
    else {
      // Follow the motion of the drone and close the remaining distance softly.
      this.at.add(this.moved);
      this.at.lerp(a, ease(dt, 0.11));
      if (this.way < 0.98) this.at.lerp(a, ease(dt, 0.03));
    }
    pos.copy(this.at);
    // The lead ends at a quarter of the distance: a punch at 30 m/s would otherwise push the drone out of the picture.
    c.copy(s.pos).addScaledVector(s.vel, Math.min(0.05, 0.25 * dist / Math.max(s.vel.length(), 1e-3)));
    c.y += reach * 0.1;
    if (this.fresh) this.look.copy(c); else { this.look.add(this.moved); this.look.lerp(c, ease(dt, 0.08)); }
    quat.copy(this.track.aim(a.copy(this.look).sub(pos), dt, 0, 0.12));
    this.fresh = false;
  }
}

// ───────────────────────────── Pilot's eyes, crash orbit

class PilotCamera {
  readonly eye = new Vector3(0, 1.7, 0);
  /** Mouse wheel, 0.5 .. 6 */
  zoom = 1;
  fov = 60;
  private readonly track = new Tracker();
  reset(): void { this.track.reset(); }
  update(dt: number, s: Subject, pos: Vector3, quat: Quaternion): void {
    pos.copy(this.eye);
    a.copy(s.pos).addScaledVector(s.vel, 0.04).sub(pos);
    const d = Math.max(0.3, a.length());
    // Below eye level the drone sits in the lower part of the picture: a pilot looks over it and keeps the horizon and the track in view.
    const flat = Math.hypot(a.x, a.z), down = Math.atan2(-a.y, flat);
    if (down > 0 && flat > 0.05) a.y = -Math.tan(down - Math.min(down * 0.6, this.fov * DEG * 0.26)) * flat;
    quat.copy(this.track.aim(a, dt, 0.06, 0.25));
    // The eye concentrates on a distant drone. It should not shrink below what a pilot can still read.
    const want = clamp((2 * Math.atan((s.radius * 26) / d)) / DEG, 13, 64) / this.zoom;
    this.fov += (clamp(want, 4, 95) - this.fov) * ease(dt, 0.5);
  }
}

class OrbitCamera {
  distance = 2.2;
  speed = 0.35;
  private angle = 0;
  private way = 1;
  private readonly centre = new Vector3();
  private readonly track = new Tracker();
  private fresh = true;
  reset(from?: Vector3, subject?: Vector3): void {
    this.fresh = true;
    this.track.reset();
    if (from && subject) this.angle = Math.atan2(from.x - subject.x, from.z - subject.z);
  }
  update(dt: number, s: Subject, pos: Vector3, quat: Quaternion): void {
    if (this.fresh) { this.centre.copy(s.pos); this.way = 1; } else this.centre.lerp(s.pos, ease(dt, 0.12));
    this.angle += this.speed * dt;
    const r = this.distance * (Math.max(0.1, s.radius) / 0.15) ** 0.7;
    b.set(Math.sin(this.angle) * r, r * 0.42, Math.cos(this.angle) * r).add(this.centre);
    a.copy(this.centre).y += 0.1;
    const way = openWay(this.cast, a, b, 0.2);
    this.way = this.fresh ? way : this.way + (way - this.way) * ease(dt, way < this.way ? 0.08 : 0.5);
    pos.copy(a).lerp(b, this.way);
    quat.copy(this.track.aim(c.copy(this.centre).sub(pos), dt, 0, 0.1));
    this.fresh = false;
  }
  constructor(private readonly cast: Cast) {}
}

// ───────────────────────────── Free and photo camera

export class FreeCamera {
  readonly pos = new Vector3();
  yaw = 0;
  pitch = 0;
  roll = 0;
  fov = 55;
  speed = 6;
  ground: ((x: number, z: number) => number) | null = null;
  private readonly vel = new Vector3();
  private readonly keys = new Set<string>();
  private el: HTMLElement | null = null;
  private drag: number | null = null;
  private off: (() => void)[] = [];

  from(pos: Vector3, quat: Quaternion): void {
    this.pos.copy(pos);
    a.set(0, 0, -1).applyQuaternion(quat);
    this.pitch = Math.asin(clamp(a.y, -1, 1));
    // Looking straight up or down the heading comes from the top of the picture.
    if (Math.abs(a.y) > 0.98) { b.set(0, 1, 0).applyQuaternion(quat).multiplyScalar(-Math.sign(a.y)); this.yaw = Math.atan2(-b.x, -b.z); } else this.yaw = Math.atan2(-a.x, -a.z);
    this.roll = 0;
    this.vel.set(0, 0, 0);
  }
  /** Listens for mouse and keys while the camera is in use. */
  attach(el: HTMLElement): void {
    if (this.el) return;
    this.el = el;
    const on = <K extends keyof WindowEventMap>(t: EventTarget, type: K, fn: (e: WindowEventMap[K]) => void, o?: AddEventListenerOptions): void => {
      t.addEventListener(type, fn as EventListener, o);
      this.off.push(() => t.removeEventListener(type, fn as EventListener, o));
    };
    on(el, 'pointerdown', (e) => { this.drag = e.pointerId; el.setPointerCapture?.(e.pointerId); });
    on(el, 'pointermove', (e) => { if (this.drag === e.pointerId) this.turn(e.movementX, e.movementY); });
    on(window, 'pointerup', (e) => { if (this.drag === e.pointerId) this.drag = null; });
    on(el, 'wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.shiftKey) this.speed = clamp(this.speed * Math.exp(-e.deltaY * 0.001), 0.3, 60);
      else this.fov = clamp(this.fov * Math.exp(e.deltaY * 0.0008), 8, 110);
    }, { passive: false });
    on(window, 'keydown', (e) => { if (!(e.target as HTMLElement | null)?.closest?.('input,textarea,select')) this.keys.add(e.code); });
    on(window, 'keyup', (e) => this.keys.delete(e.code));
    on(window, 'blur', () => this.keys.clear());
  }
  detach(): void { for (const f of this.off) f(); this.off = []; this.el = null; this.keys.clear(); this.drag = null; }
  turn(dx: number, dy: number): void {
    const k = 0.0022 * (this.fov / 60);
    this.yaw = wrapPi(this.yaw + dx * k);
    this.pitch = clamp(this.pitch + dy * k, -1.5533, 1.5533);
  }
  /** @param sticks sticks move the camera too: left stick turns, right stick flies */
  update(dt: number, pos: Vector3, quat: Quaternion, sticks?: InputFrame): void {
    const k = this.keys;
    const key = (plus: string, minus: string): number => (k.has(plus) ? 1 : 0) - (k.has(minus) ? 1 : 0);
    let x = key('KeyD', 'KeyA');
    let y = key('KeyE', 'KeyQ');
    let z = key('KeyS', 'KeyW');
    if (sticks && (sticks.source === 'gamepad' || sticks.source === 'radio')) {
      const dead = (v: number): number => (Math.abs(v) < 0.08 ? 0 : v);
      x += dead(sticks.roll); z -= dead(sticks.pitch);
      y += dead(sticks.throttle * 2 - 1);
      this.yaw = wrapPi(this.yaw - dead(sticks.yaw) * 1.6 * dt);
    }
    const boost = k.has('ShiftLeft') || k.has('ShiftRight') ? 4 : k.has('AltLeft') ? 0.25 : 1;
    quat.setFromAxisAngle(UP, this.yaw).multiply(qa.setFromAxisAngle(a.set(1, 0, 0), this.pitch));
    a.set(x, 0, z).applyQuaternion(quat).addScaledVector(UP, y).clampLength(0, 1).multiplyScalar(this.speed * boost);
    this.vel.lerp(a, ease(dt, 0.09));
    this.pos.addScaledVector(this.vel, dt);
    if (this.ground) this.pos.y = Math.max(this.pos.y, this.ground(this.pos.x, this.pos.z) + 0.05);
    this.roll = clamp(this.roll + key('BracketRight', 'BracketLeft') * dt, -Math.PI, Math.PI);
    if (this.roll) quat.multiply(qa.setFromAxisAngle(a.set(0, 0, 1), this.roll));
    pos.copy(this.pos);
  }
}

// ───────────────────────────── Television

interface Shot { from: number; to: number; kind: 'spot' | 'chase'; pos: Vector3 }

/** Plans cameras beside the track for a recording, like a broadcast: each one is chosen for free sight and a nearby pass. */
export class TvDirector {
  readonly shots: Shot[] = [];
  fov = 45;
  private current = -1;
  private readonly track = new Tracker();

  /** Crowns near the part that is being planned. */
  private leaves: Box3[] = [];

  /** @param crowns bounds of trees and bushes: leaves stop no ray and no drone, but a camera between them shows nothing else */
  constructor(play: Playback, private readonly cast: Cast, private readonly ground: (x: number, z: number) => number, radius = 0.15, crowns: readonly Box3[] = []) {
    const pose = makePose();
    const p = new Vector3();
    const dir = new Vector3();
    const side = new Vector3();
    const spot = new Vector3();
    const k = (radius / 0.15) ** 0.8;
    let seed = 7;
    const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    let t = play.start;
    while (t < play.end) {
      play.sample(t, pose);
      const len = clamp(34 / Math.max(6, pose.vel.length()), 1.8, 4.2);
      const end = Math.min(play.end, t + len);
      play.sample((t + end) / 2, pose);
      p.copy(pose.pos);
      dir.copy(pose.vel).setY(0);
      if (dir.lengthSq() < 0.5) dir.set(0, 0, -1).applyQuaternion(pose.quat).setY(0);
      dir.normalize();
      side.set(-dir.z, 0, dir.x);
      this.leaves = crowns.filter((x) => Math.hypot((x.min.x + x.max.x) / 2 - p.x, (x.min.z + x.max.z) / 2 - p.z) < 45 + (x.max.x - x.min.x) / 2);
      let best = 0.55;
      let chosen: Vector3 | null = null;
      for (let i = 0; i < 12; i++) {
        const away = (2.2 + rnd() * 7) * k;
        spot.copy(p).addScaledVector(side, (i % 2 ? 1 : -1) * away).addScaledVector(dir, (rnd() * 0.9 - 0.1) * len * 4 * k);
        const floor = this.ground(spot.x, spot.z);
        spot.y = Math.max(floor + 0.35 * k, i % 3 === 2 ? p.y + rnd() * 3 * k : floor + (0.4 + rnd() * 1.6) * k);
        const score = this.rate(play, spot, t, end, pose) - (0.012 * away) / k + rnd() * 0.06;
        if (score > best) { best = score; chosen = spot.clone(); }
      }
      this.shots.push({ from: t, to: end, kind: chosen ? 'spot' : 'chase', pos: chosen ?? p.clone() });
      t = end;
    }
  }
  /** Share of the time in which the camera sees the drone, minus a penalty for passes that are too close or too far. */
  private rate(play: Playback, spot: Vector3, from: number, to: number, pose: Pose): number {
    let seen = 0;
    const N = 6;
    for (const x of this.leaves) {
      const low = x.min.y + 0.1 * (x.max.y - x.min.y), reach = 0.45 * (x.max.x - x.min.x) + 0.3;
      if (spot.y > low && spot.y < x.max.y + 0.3 && Math.hypot((x.min.x + x.max.x) / 2 - spot.x, (x.min.z + x.max.z) / 2 - spot.z) < reach) return 0;
    }
    for (let i = 0; i < N; i++) {
      play.sample(from + ((to - from) * (i + 0.5)) / N, pose);
      const d = spot.distanceTo(pose.pos);
      if (d < 0.8) return 0;
      if (openWay(this.cast, spot, pose.pos, -0.2) >= 0.999 && !this.hidden(spot, pose.pos)) seen += d > 40 ? 0.4 : 1;
    }
    return seen / N;
  }
  /** Does a crown stand between the two? It is taken as an egg above the bare part of the trunk. */
  private hidden(from: Vector3, to: Vector3): boolean {
    for (const x of this.leaves) {
      const h = x.max.y - x.min.y;
      c.set((x.min.x + x.max.x) / 2, x.min.y + 0.6 * h, (x.min.z + x.max.z) / 2);
      half.set(0.4 * (x.max.x - x.min.x), 0.36 * h, 0.4 * (x.max.z - x.min.z)).max(TINY);
      a.copy(from).sub(c).divide(half); b.copy(to).sub(c).divide(half).sub(a);
      const t = clamp(-a.dot(b) / Math.max(1e-6, b.lengthSq()), 0, 1);
      if (a.addScaledVector(b, t).lengthSq() < 1) return true;
    }
    return false;
  }
  /** Returns false when this part should be shown by the chase camera. */
  update(dt: number, t: number, s: Subject, pos: Vector3, quat: Quaternion): boolean {
    let i = this.current;
    if (i < 0 || !this.shots[i] || t < this.shots[i].from || t >= this.shots[i].to) {
      i = this.shots.findIndex((x) => t >= x.from && t < x.to);
      if (i < 0) i = this.shots.length - 1;
      if (i !== this.current) this.track.reset();
      this.current = i;
    }
    const shot = this.shots[i];
    if (!shot || shot.kind === 'chase') return false;
    pos.copy(shot.pos);
    a.copy(s.pos).sub(pos);
    const d = Math.max(0.5, a.length());
    quat.copy(this.track.aim(a, dt, 0.05, 0.2));
    this.fov += (clamp((2 * Math.atan((s.radius * 9) / d)) / DEG, 16, 70) - this.fov) * ease(dt, 0.35);
    return true;
  }
}

// ───────────────────────────── Rig

export class CameraRig {
  mode: CameraMode = 'fpv';
  readonly fpv = new FpvCamera();
  readonly chase: ChaseCamera;
  readonly los = new PilotCamera();
  readonly orbit: OrbitCamera;
  readonly free = new FreeCamera();
  tv: TvDirector | null = null;
  /** Lens of the FPV camera, from the drone and the feed settings. */
  readonly fpvLens: Lens = { fovDeg: 150, fisheye: 0.5 };
  /** Lens for the current picture. */
  readonly lens: Lens = { fovDeg: 150, fisheye: 0.5 };
  readonly pos = new Vector3();
  readonly quat = new Quaternion();
  aspect = 16 / 9;

  constructor(cast: Cast) { this.chase = new ChaseCamera(cast); this.orbit = new OrbitCamera(cast); }

  setMode(mode: CameraMode, subject?: Subject): void {
    if (mode === this.mode) return;
    if (mode === 'free') this.free.from(this.pos, this.quat);
    if (mode === 'orbit') this.orbit.reset(this.pos, subject?.pos);
    if (mode === 'chase') this.chase.reset();
    if (mode === 'los') this.los.reset();
    this.mode = mode;
  }
  /** After a reset or teleport: no camera may travel from the old place to the new one. */
  snap(): void { this.fpv.reset(); this.chase.reset(); this.los.reset(); this.orbit.reset(); }

  update(dt: number, s: Subject, time = 0, input?: InputFrame): void {
    const { pos, quat, lens } = this;
    let vertical = 0;
    switch (this.mode) {
      case 'fpv':
        this.fpv.update(dt, s, pos, quat);
        lens.fovDeg = this.fpvLens.fovDeg;
        lens.fisheye = this.fpvLens.fisheye;
        break;
      case 'chase': this.chase.update(dt, s, pos, quat); vertical = 56; break;
      case 'los': this.los.update(dt, s, pos, quat); vertical = this.los.fov; break;
      case 'orbit': this.orbit.update(dt, s, pos, quat); vertical = 50; break;
      case 'free': this.free.update(dt, pos, quat, input); vertical = this.free.fov; break;
      case 'tv':
        if (this.tv?.update(dt, time, s, pos, quat)) vertical = this.tv.fov;
        else { this.chase.update(dt, s, pos, quat); vertical = 58; }
        break;
    }
    if (vertical) { lens.fovDeg = diagonalFov(vertical, this.aspect); lens.fisheye = 0; }
  }
  apply(camera: PerspectiveCamera): void {
    camera.position.copy(this.pos);
    camera.quaternion.copy(this.quat);
    camera.updateMatrixWorld();
  }
}
export const verticalFov = (diagonalDeg: number, aspect: number): number => MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(diagonalDeg) / 2) / Math.hypot(1, aspect)));
