// One stay on a map: loading, start block, flying, crash, reset, race, replay. The application calls frame() once per displayed frame.
import { Quaternion, Vector2, Vector3 } from 'three';
import { bus } from '../core/events';
import { L } from '../core/i18n';
import { bestFor, paused, setSetting, settings, submitTime } from '../core/store';
import type { BestTime, BuiltWorld, CourseDef, DroneConfig, DroneModel, GameplaySettings, InputFrame, L10n, Quat, Recording, ResolvedGate, SessionRequest, Settings, TuneParams, Vec3 } from '../core/types';
import type { GameAudio } from '../audio/index';
import { buildDroneModel, part, toSimParams } from '../drone/index';
import type { Input } from '../input/index';
import { osdName, type Osd, type OsdExtra } from '../osd/index';
import type { Engine } from '../render/engine';
import type { ISim } from '../sim/api';
import { E, EVENT_TYPE, I, P, S, STATE_COUNT } from '../sim/gen';
import { simModule } from '../sim/sim';
import { presentable } from '../ui/garage/lib/fix';
import { gatePointer, hud, note, showTip, type CrashView, type PromptKind, type ResultView } from '../ui/hud-state';
import { buildWorld } from '../world/build';
import { Autopilot, CraftModel, planCourse, type FlightPlan } from './autopilot';
import { suggestMedals } from './bot-flight';
import type { BotJob, BotReply } from './bot-worker';
import { CameraRig, TvDirector, type CameraMode, type Subject } from './cameras';
import { MAX_SLICE } from './clock';
import { gateDir, gatePos } from './gate-math';
import { Ghost, type GhostKind } from './ghost';
import { RaceGuide } from './guide';
import { HudBridge } from './hud-bridge';
import { clamp, ease, levelLook, smoothstep } from './maths';
import { applyEnvironment, hoverStick, withTune } from './params';
import { Race } from './race';
import { Playback, Recorder, bestKey, loadRecording, makePose, saveRecording } from './recording';
import { ReplayPlayer, RotorTable } from './replay';
import { MAX_PILOTS } from '../net/protocol';
import { SignalModel, radioOf } from './signal';
import { StartStand, leanOn, standLean } from './stand';

export interface SessionDeps {
  engine: Engine; sim: ISim; input: Input; audio: GameAudio; osd: Osd; osdCanvas: HTMLCanvasElement;
  /** Element that receives mouse and wheel for the free camera. */
  view: HTMLElement;
}

/** Lessons and freestyle plug in here. They see every simulated frame and may move the drone through the session. */
export interface SessionExtension {
  /** The extension judges crashes and places the drone itself. */
  readonly ownsReset: boolean;
  /** Settings that hold for this flight only, e.g. calm air in the first lessons. */
  readonly gameplay?: Partial<GameplaySettings>;
  /** Others fly the same race: seconds since GO by the clock of all, null while the start is open. It does not stop for a pause and nobody starts it over alone. */
  clock?(): number | null | undefined;
  /** Drives recording, time and prompts. @param dt time of the flight, `real` that of the clock on the wall: slow motion does not hold up others */
  update(dt: number, input: InputFrame, real: number): void;
  /** 3D markers, ghosts. Called with the camera of this frame. */
  draw?(dt: number, camera: Vector3): void;
  /** `again` after a crash: the drone comes back, a running task goes on. Without it everything starts over. */
  reset(again: boolean): void;
  dispose(): void;
}
export type ExtensionFactory = (s: Session) => SessionExtension;

type Phase = 'fly' | 'crash' | 'rewind';
/** Held in the air until the pilot has the throttle: respawn at a gate, rewind after a crash. */
interface Hold { pos: Vector3; quat: Quaternion; vel: Vector3; throttle: number; since: number }

const UPSIDE_DOWN = 0.15;
const BOT_SLICE = 0.01;
const NEEDS_SWITCH_OFF = 5;
const ANGLE = 1;
const BOT_RESET = 1.5;
const FLIPPED_RESET = 5;
const REWIND = 5;
const REWIND_SHOW = 0.75;
const OUT_SECONDS = 5;
/** Seconds under control after a hit until it is forgiven. */
const CAUGHT = 0.45;
const CAMERAS: CameraMode[] = ['fpv', 'chase', 'los'];
const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const uv = new Vector2();
const q = new Quaternion();
const v3 = (v: Vector3): Vec3 => [v.x, v.y, v.z];
const q4 = (x: Quaternion): Quat => [x.x, x.y, x.z, x.w];
/** True once per browser, for explanations that nobody wants to read twice. */
const told = new Set<string>();
function firstTime(what: string): boolean {
  if (told.has(what)) return false;
  told.add(what);
  try { const k = `airmode.told.${what}`; if (localStorage.getItem(k)) return false; localStorage.setItem(k, '1'); } catch { /* storage is blocked: once per visit */ }
  return true;
}
const EMPTY: InputFrame = { roll: 0, pitch: 0, yaw: 0, throttle: 0, arm: false, mode: 0, turtle: false, launch: false, actions: [], source: 'none' };

/** A flight that is shown in place of the own one, e.g. how a step of a lesson is done: cameras, model and sound follow it. */
export interface Guest { readonly subject: Subject; throttle: number; camera: CameraMode }

export class Session {
  world!: BuiltWorld;
  model!: DroneModel;
  params!: Float32Array;
  craft!: CraftModel;
  drone: DroneConfig;
  readonly rig: CameraRig;
  readonly recorder = new Recorder(180);
  readonly signal: SignalModel;
  readonly guide = new RaceGuide();
  readonly hudBridge: HudBridge;
  readonly subject: Subject = { pos: new Vector3(), quat: new Quaternion(), vel: new Vector3(), vibration: 0, rotorHz: 0, radius: 0.15 };
  race: Race | null = null;
  course: CourseDef | null = null;
  gates: ResolvedGate[] = [];
  plan: FlightPlan | null = null;
  /** Racing line of the course around everything solid. */
  private track: FlightPlan['line'] | undefined;
  bot: Autopilot | null = null;
  replay: ReplayPlayer | null = null;
  extension: SessionExtension | null = null;
  ghosts: Partial<Record<GhostKind, Ghost>> = {};
  /** Start block: position of the centre of gravity with the drone resting on the ground. */
  readonly start = { pos: new Vector3(), quat: new Quaternion() };
  /** Where the craft really stands at the start: in a race it leans forward on a stand. */
  private readonly block = { pos: new Vector3(), quat: new Quaternion() };
  private stand: StartStand | null = null;
  /** Simulated time in seconds and time of the moving parts of the map. */
  time = 0;
  worldTime = 0;
  /** Milliseconds of the last frame, smoothed. */
  readonly cost = { sim: 0, logic: 0, render: 0 };
  photo = false;
  /** Stops the time without opening the pause menu, for tests. */
  frozen = false;
  disposed = false;

  private phase: Phase = 'fly';
  private crash: CrashView['kind'] | null = null;
  private crashAge = 0;
  /** Last hard hit, change of velocity in m/s, and the seconds since. */
  private shock = 0;
  private shockAge = 9;
  /** Hardest contact of the last moment, m/s, and seconds since then. */
  private knock = 0;
  private knockAge = 9;
  /** Seconds of controlled flight since a hit. */
  private free = 0;
  private hold: Hold | null = null;
  private flipped = 0;
  /** Seconds the simulator has reported damage that is not to be seen, e.g. a burnt motor. */
  private failing = 0;
  private stuck = 0;
  private outside = 0;
  private sunk = 0;
  private dead = 0;
  private slow = 1;
  private ramp = 1;
  private lessonSlow = 1;
  private tune: TuneParams | null = null;
  private guest: Guest | null = null;
  private readonly guestState = new Float32Array(STATE_COUNT);
  private topRpm = 0;
  private forcedMode: number | null = null;
  private lastMode = -1;
  private rewindClock = 0;
  private rewindFrom = 0;
  private rewindTo = 0;
  private rewindPlay: Playback | null = null;
  private readonly rewindPose = makePose();
  private wantedCamera: CameraMode = 'fpv';
  private readonly prev = new Vector3();
  private readonly at = new Vector3();
  private readonly sticks0 = new Float32Array(4);
  private readonly sticks1 = new Float32Array(4);
  private readonly rpm = new Float32Array(4);
  private readonly health = new Float32Array(4);
  private readonly spin = new Float32Array(4);
  private readonly feed = { style: 'clean' as 'clean' | 'digital' | 'analog', signal: 1, vignette: 0, grain: 0, sharpen: 0, drops: 0 };
  /** The lens the engine has. Starts as none: the workbench behind the menus leaves its own. */
  private readonly lens: { fovDeg: number; fisheye: number; aspect?: number } = { fovDeg: 0, fisheye: 0 };
  private readonly botFrame: InputFrame = { ...EMPTY, actions: [] };
  private osdOn = true;
  private launched = false;
  private finishAge = -1;
  private pendingResult: ResultView | null = null;
  private attempts = 0;
  private inPool = false;
  /** Crashes of this stay in acro. */
  private falls = 0;
  /** Seconds of a bad picture, until it was explained once. */
  private noisy = 0;
  /** Seconds the next gate has been out of the picture. */
  private blind = 0;
  /** The result page the running replay was opened from. */
  private reviewed: ResultView | null = null;
  private worker: Worker | null = null;
  private readonly off: (() => void)[] = [];
  /** Seconds armed since the last reset, the flight timer of the goggles. */
  private airtime = 0;

  private constructor(readonly deps: SessionDeps, readonly req: SessionRequest) {
    // A drone from storage or from a share code may carry a part that no longer exists.
    this.drone = presentable(req.drone);
    const cast: ISim['raycast'] = (o, d, m) => deps.sim.raycast(o, d, m);
    this.rig = new CameraRig(cast);
    this.signal = new SignalModel(cast);
    this.hudBridge = new HudBridge(deps.engine, deps.input);
  }

  // ───────────────────────────── Loading

  static async create(deps: SessionDeps, req: SessionRequest, onProgress: (p: number, label: L10n) => void, extension?: ExtensionFactory): Promise<Session> {
    const s = new Session(deps, req);
    try { await s.load(onProgress, extension); } catch (e) { s.dispose(); throw e; }
    return s;
  }
  private async load(onProgress: (p: number, label: L10n) => void, extension?: ExtensionFactory): Promise<void> {
    const { engine, sim, view } = this.deps;
    const { req } = this;
    // Both run at once. When one fails the other still has to be taken down.
    const [built, made] = await Promise.allSettled([
      req.world ? Promise.resolve(req.world) : buildWorld(req.map, engine, sim, (p, l) => onProgress(p * 0.92, l)),
      buildDroneModel(this.drone, engine),
    ]);
    if (built.status === 'fulfilled') this.world = built.value;
    if (made.status === 'fulfilled') this.model = made.value;
    if (built.status === 'rejected') throw built.reason;
    if (made.status === 'rejected') throw made.reason;
    const { world } = this;
    onProgress(0.93, L('Getting the drone ready', 'Drone hazırlanıyor'));
    engine.scene.add(this.model.root, this.guide.root);
    if (req.autopilot) this.botLevel = typeof req.autopilot === 'number' ? req.autopilot : 0.6;
    this.setupDrone();

    const { map } = req;
    if (req.mode === 'race' || req.course) {
      const i = Math.max(0, map.courses.findIndex((x) => x.id === req.course));
      const c = map.courses[i];
      this.course = c ? { ...c, laps: req.laps ?? c.laps } : null;
      this.records = !map.id.startsWith('room-') && (!c || req.laps === undefined || req.laps === c.laps);
      this.gates = world.gates[i] ?? [];
    }
    // Balloons, rotors and flags have no place yet, their bodies all lie at the middle of the map. The racing line would go around that heap and through the real thing.
    world.update(0, this.worldTime, engine.camera);
    this.findStart();
    if (req.online) this.lineUp(req.online.lane);
    if (this.course && this.gates.length && (req.mode === 'race' || req.mode === 'editor_test')) this.setupRace();
    this.placeStand();
    this.placePilot();
    this.rig.free.ground = (x, z) => world.groundHeight(x, z);
    this.off.push(() => this.rig.free.detach());
    const wheel = (e: WheelEvent): void => { if (this.rig.mode === 'los') this.rig.los.zoom = clamp(this.rig.los.zoom * Math.exp(-e.deltaY * 0.001), 0.5, 6); };
    view.addEventListener('wheel', wheel, { passive: true });
    this.off.push(() => view.removeEventListener('wheel', wheel));
    this.off.push(bus.on('settings', (v) => this.applySettings(v)));
    this.off.push(bus.on('race:finish', (e) => this.finished(e.time, e.laps, e.best)));
    this.applySettings(settings.value);
    this.hudBridge.begin(this.race);
    this.extension = extension?.(this) ?? null;
    if (this.extension?.gameplay) { this.compileParams(); sim.setParams(this.params); }
    this.reset();

    // Shaders are compiled and the first pictures drawn behind the loading screen, so that the first seconds of flight do not stutter.
    onProgress(0.95, L('Preparing the picture', 'Görüntü hazırlanıyor'));
    await engine.precompile();
    if (this.disposed) return;
    for (let i = 0; i < 2; i++) {
      this.frame(0, EMPTY);
      await new Promise<void>((r) => { setTimeout(r, 0); });
    }
    onProgress(1, L('Ready to fly', 'Uçuşa hazır'));
  }

  /** Everything that depends on the parts of the drone. */
  private setupDrone(): void {
    const { sim, audio } = this.deps;
    this.compileParams();
    sim.setParams(this.params);
    this.craft = new CraftModel(sim, this.params);
    this.subject.radius = Math.max(this.params[P['col.half_x']], this.params[P['col.half_z']]);
    this.rig.fpv.setMount(this.model);
    this.signal.radio = radioOf(this.drone, part);
    audio.setParams(this.params);
    this.applyLens();
  }
  private compileParams(): void {
    const g = { ...settings.value.gameplay, ...this.extension?.gameplay };
    const base = toSimParams(this.drone, g);
    applyEnvironment(base, this.req.map.env, this.req.map.water, g.wind);
    if (this.inPool) base[P['env.water_y']] = this.req.map.water!.y;
    this.params = withTune(base, this.tune);
    const { sim, input } = this.deps;
    input.hoverThrottle = clamp(hoverStick(sim, this.params) ?? input.hoverThrottle, 0.08, 0.8);
  }
  private applyLens(): void {
    const feed = settings.value.feed;
    this.rig.fpvLens.fovDeg = this.drone.camera_fov_deg;
    this.rig.fpvLens.fisheye = feed.lens;
    this.rig.fpv.latency = feed.latency ? (part<{ latency_ms: number } & ReturnType<typeof part>>(this.drone.parts.camera)?.latency_ms ?? 0) / 1000 : 0;
  }

  /** False for a race with another number of laps than the course has, and on a map that belongs to the host of a room. */
  private records = true;
  private setupRace(): void {
    const { course, gates } = this;
    if (!course) return;
    const best = this.records ? bestFor(this.req.map.id, course.id) : undefined;
    this.race = new Race(course, gates, bus.emit as never, { best, records: this.records, tolerance: settings.value.gameplay.gate_assist ? 0.45 : undefined });
    this.plan = planCourse(course, gates, this.craft, { level: 0.6, start: { pos: this.start.pos, dir: a.set(0, 0, -1).applyQuaternion(this.start.quat).clone() }, clear: (x, y) => this.clear(x, y) });
    this.track = this.plan.line;
    this.guide.setLine(this.track);
    void this.loadGhosts(best);
  }
  /** Straight way free of obstacles? */
  readonly clear = (from: Vector3, to: Vector3): boolean => {
    const d = from.distanceTo(to);
    return d < 1e-4 || !this.deps.sim.raycast([from.x, from.y, from.z], [(to.x - from.x) / d, (to.y - from.y) / d, (to.z - from.z) / d], d);
  };

  /** The spawn of the map; for a course the one that suits its first gate, or a place in front of that gate. */
  private findStart(): void {
    const { spawns } = this.world;
    let s = spawns[0] ?? { pos: new Vector3(0, 0.2, 0), quat: new Quaternion() };
    const gate = this.gates[0];
    if (gate) {
      let best = Infinity, far = Infinity, distant: typeof s | undefined;
      const local = new Vector3();
      for (const x of spawns) {
        local.copy(x.pos).applyMatrix4(gate.inverse);
        const facing = a.set(0, 0, -1).applyQuaternion(x.quat).dot(b.copy(gatePos(gate, b)).sub(x.pos).normalize());
        const score = local.length() * (local.z > 0 || gate.both ? 1 : 3) * (facing > 0.3 ? 1 : 2.5);
        if (local.length() < 70 && score < best) { best = score; s = x; }
        if (score < far) { far = score; distant = x; }
      }
      if (best === Infinity) {
        const dir = gateDir(gate, new Vector3()).setY(0);
        if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
        dir.normalize();
        const back = clamp(gate.size[0] * 5, 1.5, 12);
        const pos = gatePos(gate, new Vector3()).addScaledVector(dir, -back);
        const { water } = this.req.map, high = pos.y;
        pos.y = this.world.groundHeight(pos.x, pos.z) + 0.1;
        s = { pos, quat: levelLook(dir, new Quaternion()) };
        // A first gate on top of a tower or above a lake: nobody can stand in front of it, the way there begins at a spawn further off.
        if (distant && (high - pos.y > 25 || (water && !water.frozen && !water.bounds && pos.y < water.y))) s = distant;
      }
    }
    this.start.quat.copy(s.quat);
    this.start.pos.copy(this.rest(s.pos));
  }
  /** Drones that start together stand beside each other, further rows behind. Every browser finds the same places. */
  private lineUp(lane: number): void {
    const { pos, quat } = this.start, small = this.req.map.scale === 'whoop', gap = small ? 0.35 : 1.1, free: Vector3[] = [pos.clone()];
    const up = new Vector3(0, 0.3, 0), from = pos.clone().add(up), ahead = new Vector3(0, 0, small ? -0.8 : -2.5).applyQuaternion(quat), half = small ? 0.11 : 0.17, corner = new Vector3();
    // Not over an edge: the ground is as high below every arm
    const even = (p: Vector3): boolean => [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([x, z]) => Math.abs(this.rest(corner.set(x! * half, 0, z! * half).applyQuaternion(quat).add(p)).y - p.y) < (small ? 0.03 : 0.12));
    // Where the start stands on something small, the others start from the floor around it
    for (const drop of small ? [0.05, 0.9] : [0.35, 1.5]) for (const row of [0, 1, 2, 3]) for (const side of [0, -1, 1, -2, 2]) {
      if (free.length >= MAX_PILOTS) break;
      const p = new Vector3(side * gap, 0, row * gap * 1.4).applyQuaternion(quat).add(pos);
      p.copy(this.rest(p));
      const over = p.clone().add(up);
      if (free.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < gap * 0.9) || Math.abs(p.y - pos.y) > drop || !even(p) || !this.clear(from, over) || !this.clear(over, over.clone().add(ahead))) continue;
      free.push(p);
    }
    this.start.pos.copy(free[lane % free.length]!);
  }
  private placeStand(): void {
    const { block, start } = this;
    const lean = this.race ? standLean(this.drone.camera_tilt_deg) : 0;
    const half = this.params[P['col.half_z']];
    block.pos.copy(start.pos);
    block.quat.copy(start.quat);
    leanOn(block.pos, block.quat, lean, half);
    this.stand?.dispose();
    this.stand = null;
    if (!lean) return;
    this.stand = new StartStand(this.deps.engine, lean, half);
    this.stand.root.position.copy(start.pos).y += this.params[P['col.body_bottom']] - 0.012;
    this.stand.root.quaternion.copy(start.quat);
    this.deps.engine.scene.add(this.stand.root);
  }
  /** Height at which the drone stands on whatever is below `pos`. */
  private rest(pos: Vector3): Vector3 {
    const h = this.deps.sim.raycast([pos.x, pos.y + 0.5, pos.z], [0, -1, 0], 6);
    const floor = h ? pos.y + 0.5 - h.t : Math.min(pos.y, this.world.groundHeight(pos.x, pos.z));
    return c.set(pos.x, floor - this.params[P['col.body_bottom']] + 0.012, pos.z);
  }
  /** The pilot stands behind the start block. */
  private placePilot(): void {
    const { pos, quat } = this.start;
    const k = this.req.map.scale === 'whoop' ? 0.45 : 1;
    b.set(0.9 * k, 0, 3.2 * k).applyQuaternion(quat).add(pos);
    a.copy(pos).y += 0.8;
    b.y = pos.y + 1.65;
    const d = a.distanceTo(b);
    const h = this.deps.sim.raycast(v3(a), [(b.x - a.x) / d, (b.y - a.y) / d, (b.z - a.z) / d], d + 0.3);
    if (h) b.lerpVectors(a, b, clamp((h.t - 0.35) / d, 0.15, 1));
    this.rig.los.eye.copy(b);
    this.signal.pilot.copy(b);
    a.set(0, 0, -1).applyQuaternion(quat);
    this.deps.audio.setPilot(v3(b), (Math.atan2(-a.x, -a.z) * 180) / Math.PI);
  }

  // ───────────────────────────── Ghosts

  private async loadGhosts(best: BestTime | undefined): Promise<void> {
    const course = this.course!;
    const key = best?.recording ?? bestKey(this.req.map.id, course.id);
    const rec = await loadRecording(key).catch(() => undefined);
    if (this.disposed) return;
    if (rec?.data.length) await this.setGhost('best', rec);
    if (settings.value.gameplay.ghost === 'author') this.askAuthor();
  }
  private async setGhost(kind: GhostKind, rec: Recording): Promise<void> {
    const { engine } = this.deps;
    try {
      const g = await Ghost.create(rec, kind, { model: (d) => buildDroneModel(presentable(d), engine), params: (d) => toSimParams(presentable(d)), patch: (m) => engine.materials.patch(m) });
      if (this.disposed) { g.dispose(); return; }
      this.ghosts[kind]?.dispose();
      this.ghosts[kind] = g;
      engine.scene.add(g.root);
    } catch (e) { console.warn('ghost could not be built', e); }
  }
  /** The bot flies the course with this drone in the background, in calm air. */
  private reference(course: CourseDef, levels: number[]): Promise<BotReply> {
    this.worker?.terminate();
    const worker = (this.worker = new Worker(new URL('./bot-worker.ts', import.meta.url), { type: 'module' }));
    return new Promise<BotReply>((resolve) => {
      worker.onmessage = (e: MessageEvent<BotReply>) => resolve(e.data);
      worker.onerror = (e) => resolve({ ok: false, error: e.message });
      void simModule().then((module) => {
        const job: BotJob = {
          module, params: this.params, course, drone: this.drone, map: this.req.map.id, levels, line: this.track,
          gates: this.gates.map((g) => ({ matrix: g.matrix.toArray(), size: g.size, kind: g.kind, both: g.both })),
          spawn: { pos: this.start.pos.toArray(), quat: this.start.quat.toArray() },
        };
        worker.postMessage(job);
      });
    }).finally(() => { worker.terminate(); if (this.worker === worker) this.worker = null; });
  }
  /** The author run, the first time it is wanted. */
  private askAuthor(): void {
    if (this.worker || this.ghosts.author || !this.course || !this.gates.length) return;
    void this.reference(this.course, [0.8, 0.9, 0.65, 0.5, 0.35]).then((r) => {
      if (this.disposed) return;
      if (r.ok) void this.setGhost('author', r.run.recording); else console.warn(r.error);
    });
  }
  /** Author time and medals for the course of this session with its drone. For map makers: `await __app.session.calibrate()`. */
  async calibrate(): Promise<{ time: number; laps: number[]; level: number; medals: CourseDef['medals'] }> {
    if (!this.course || !this.gates.length) throw new Error('this flight has no course');
    const r = await this.reference(this.course, [0.5, 0.65, 0.8, 0.9]);
    if (!r.ok) throw new Error(r.error);
    return { time: r.run.time, laps: r.run.laps, level: r.level, medals: suggestMedals(r.run.time) };
  }

  // ───────────────────────────── Bot

  /** The bot takes the sticks. */
  engage(level: number): void {
    if (this.course && this.gates.length && !(this.plan?.loopFrom && this.req.mode !== 'race')) {
      const endless = this.req.mode !== 'race';
      this.plan = planCourse(this.course, this.gates, this.craft, { level, endless, start: { pos: this.start.pos, dir: new Vector3(0, 0, -1).applyQuaternion(this.start.quat) }, clear: (x, y) => this.clear(x, y) });
    }
    this.bot = new Autopilot(this.craft, this.plan, this.params);
    if (!this.plan) this.bot.hover(c.copy(this.start.pos).add(a.set(0, 2.5, 0)).clone(), a.set(0, 0, -1).applyQuaternion(this.start.quat));
    this.botLevel = level;
  }
  private botLevel = 0;
  private flyBot(dt: number): InputFrame {
    const f = this.botFrame;
    const st = this.deps.sim.state;
    f.arm = !this.crash;
    f.mode = 0;
    f.source = 'none';
    if (st[S.armed] > 0.5 && this.bot && !this.race?.frozen) {
      const s = this.bot.update(dt, st);
      f.roll = s.roll; f.pitch = s.pitch; f.yaw = s.yaw; f.throttle = s.throttle;
    } else f.roll = f.pitch = f.yaw = f.throttle = 0;
    return f;
  }

  // ───────────────────────────── Settings and live changes

  get practice(): boolean { return this.req.mode !== 'race'; }

  private applySettings(s: Settings): void {
    this.applyLens();
    this.compileParams();
    this.deps.sim.setParams(this.params);
    this.slow = this.practice ? clamp(s.gameplay.slowmo, 0.1, 1) : 1;
    if (this.race && s.gameplay.ghost === 'author') this.askAuthor();
  }
  /** Values on top of the tune, used by the tuning lessons. */
  setTune(t: TuneParams | null): void { this.tune = t; this.compileParams(); this.deps.sim.setParams(this.params); }
  setSlowmo(k: number): void { this.lessonSlow = k; }
  /** Behind a pause the time starts slowly, the thumbs have to find the sticks first. A race runs on in real time. */
  ease(): void { if (this.practice && this.phase === 'fly' && this.deps.sim.state[S.armed] > 0.5) this.ramp = 0.25; }
  /** Speed the pilot has chosen for practice, 1 = real time. */
  get pace(): number { return this.slow; }
  /** Shows another flight, null goes back to the own drone, which waits meanwhile wherever it is held. */
  setGuest(g: Guest | null): void {
    if (g && !this.topRpm) this.topRpm = this.deps.sim.bench(this.params, 1, true).rpm;
    this.guest = g;
    this.rig.setMode(g ? g.camera : this.wantedCamera, g ? g.subject : this.subject);
    this.cut();
  }
  /** What the state of the simulator would look like for the guest, as far as eyes and ears notice. */
  private playGuest(g: Guest, own: Float32Array): Float32Array {
    const s = this.guestState, { pos, quat, vel } = g.subject;
    s.set(own);
    s[S.px] = pos.x; s[S.py] = pos.y; s[S.pz] = pos.z; s[S.vx] = vel.x; s[S.vy] = vel.y; s[S.vz] = vel.z;
    s[S.qx] = quat.x; s[S.qy] = quat.y; s[S.qz] = quat.z; s[S.qw] = quat.w;
    for (let i = 0; i < 4; i++) { s[S.rpm0 + i] = this.topRpm * (0.07 + 0.93 * Math.max(0, g.throttle) ** 0.7); s[S.phealth0 + i] = 1; }
    s[S.fc_throttle] = g.throttle; s[S.armed] = 1; s[S.in_contact] = 0;
    return s;
  }
  /** Flight mode asked for by a lesson. The pilot can still switch. */
  setMode(mode: number): void { this.forcedMode = mode; this.lastMode = -1; }

  async applyDrone(wanted: DroneConfig): Promise<void> {
    const old = this.drone, d = presentable(wanted);
    this.drone = d;
    bus.emit('drone:tuned', d);
    const look = JSON.stringify([old.parts, old.appearance, old.battery_mount, old.battery_offset_mm, old.props_out, old.camera_tilt_deg]) !== JSON.stringify([d.parts, d.appearance, d.battery_mount, d.battery_offset_mm, d.props_out, d.camera_tilt_deg]);
    if (look) {
      const { engine } = this.deps;
      const model = await buildDroneModel(d, engine);
      if (this.disposed || this.drone !== d) { model.dispose(); return; }
      this.model.root.removeFromParent();
      this.model.dispose();
      this.model = model;
      engine.scene.add(model.root);
    }
    this.setupDrone();
    this.placeStand();
  }

  // ───────────────────────────── Placing the drone

  /** The next race against the same people on the same course. */
  nextRound(): void {
    if (this.replay) { this.replay = this.reviewed = null; this.rig.tv = null; hud.visible.value = true; hud.replaying.value = false; this.listenFree(); }
    if (this.guest) this.setGuest(null);
    this.setPhoto(false);
    this.reset(false, true);
  }
  /** Back to the start block. Everything that has to happen is synchronous, the next picture shows the new position. */
  reset(again = false, round = false): void {
    const phase = this.race?.state.phase;
    if (!round && this.extension?.clock?.() !== undefined && (phase === 'running' || phase === 'finished')) {
      // The race of the others goes on, a new start is only another place
      if (phase === 'running') this.place(this.block.pos, this.block.quat);
      return;
    }
    if (!again) {
      this.finishAge = -1;
      this.pendingResult = null;
      hud.result.value = null;
      if (!this.demo) this.bot = null;
    }
    if (this.extension?.ownsReset) { this.extension.reset(again); return; }
    this.place(this.block.pos, this.block.quat);
    if (!again) { this.recorder.clear(); this.time = 0; }
    if (this.race) {
      this.race.restart(this.attempts++ > 0);
      this.guide.seek(0);
      this.recorder.clear();
    }
    if (this.demo) this.engage(this.botLevel || 0.6);
    this.extension?.reset(again);
  }
  /** Puts a fresh drone somewhere. With `hold` it hangs in the air until the pilot gives throttle. */
  place(pos: Vector3, quat: Quaternion, hold?: { vel: Vector3 }, soc = 1): void {
    const { sim } = this.deps;
    bus.emit('drone:before_reset');
    if (soc < 1) { sim.params[P['batt.soc']] = clamp(soc, 0.02, 1); sim.setParams(sim.params.slice()); }
    sim.reset(v3(pos), q4(quat));
    if (soc < 1) sim.setParams(this.params);
    sim.events(() => {});
    this.moved();
    this.deps.osd.reset();
    this.phase = 'fly';
    this.crash = null;
    this.crashAge = this.free = this.flipped = this.failing = this.stuck = this.outside = this.sunk = this.dead = this.shock = 0;
    this.airtime = 0;
    this.launched = false;
    this.ramp = 1;
    this.sticks0.fill(0);
    this.hold = hold ? { pos: pos.clone(), quat: quat.clone(), vel: hold.vel.clone(), throttle: this.deps.input.hoverThrottle * 0.55, since: 0 } : null;
    this.signal.reset();
    this.rig.setMode(this.wantedCamera, this.subject);
    this.cut();
    bus.emit('drone:reset');
  }
  /** The position changed without flying there. */
  moved(): void {
    const s = this.deps.sim.state;
    this.at.set(s[S.px], s[S.py], s[S.pz]);
    this.prev.copy(this.at);
    this.recorder.cut();
    this.race?.moved();
    this.readSubject(s);
    this.cut();
  }
  /** The camera jumps: nothing may be smoothed or smeared across it. */
  private cut(): void { this.rig.snap(); this.deps.engine.cut(); }

  /** R: start block, or the last gate in a race that is under way. */
  private userReset(): void {
    if (this.extension?.ownsReset) { this.extension.reset(true); return; }
    if (this.race && this.race.passed > 0 && this.race.state.phase === 'running' && this.crash) this.respawn(); else this.restart();
  }
  restart(): void { if (this.race?.passed && this.extension?.clock?.() !== undefined) this.respawn(); else this.reset(); }

  /** T: at the last gate with the clock running, or a few seconds back in free flight. */
  respawn(): void {
    if (this.extension?.ownsReset) { this.extension.reset(true); return; }
    const gate = this.race?.lastGate;
    const soc = this.deps.sim.state[S.soc];
    if (this.race) {
      if (!gate || this.race.state.phase !== 'running') { this.reset(); return; }
      const dir = gateDir(gate, new Vector3());
      const next = this.race.next;
      if (Math.abs(dir.y) > 0.7) { dir.set(0, 0, -1); if (next) gatePos(next, dir).sub(gatePos(gate, a)); }
      dir.setY(0);
      if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1);
      const pos = gatePos(gate, new Vector3());
      this.place(pos, levelLook(dir.normalize(), q), { vel: new Vector3() }, settings.value.gameplay.battery === 2 ? soc : 1);
      this.bot?.joinGate(this.race.passed - 1);
      return;
    }
    // Free flight: the last place where the drone was flying upright, a little above it.
    const play = new Playback(this.recorder.view());
    if (play.count < 100) { this.reset(); return; }
    const pose = makePose();
    for (let t = play.end - 1.5; t > play.start; t -= 0.25) {
      play.sample(t, pose);
      if (pose.throttle < 0.02) continue;
      const above = this.deps.sim.raycast(v3(pose.pos), [0, 1, 0], 1);
      if (above) continue;
      b.set(0, 0, -1).applyQuaternion(pose.quat).setY(0);
      if (b.lengthSq() < 0.05) continue;
      this.place(pose.pos.clone(), levelLook(b.normalize(), q), { vel: new Vector3() });
      return;
    }
    this.reset();
  }

  /** Z: five seconds back in time. The film runs backwards, then the flight goes on from there. */
  rewind(): void {
    if (!this.practice || this.phase === 'rewind' || this.replay || this.extension?.ownsReset) return;
    if (this.recorder.duration < 0.5) return;
    this.rewindPlay = new Playback(this.recorder.view());
    this.rewindFrom = this.recorder.now;
    this.rewindTo = Math.max(this.rewindPlay.start, this.rewindFrom - REWIND);
    this.rewindClock = 0;
    this.phase = 'rewind';
  }
  private stepRewind(dt: number): void {
    this.rewindClock += dt;
    const play = this.rewindPlay!;
    const x = clamp(this.rewindClock / REWIND_SHOW, 0, 1);
    const t = this.rewindFrom + (this.rewindTo - this.rewindFrom) * x * x * (3 - 2 * x);
    const p = play.sample(t, this.rewindPose);
    this.subject.pos.copy(p.pos); this.subject.quat.copy(p.quat); this.subject.vel.copy(p.vel).multiplyScalar(-REWIND / REWIND_SHOW);
    if (x < 1) return;
    const { sim } = this.deps;
    const st = sim.state;
    const whole = st[S.phealth0] > 0.95 && st[S.phealth1] > 0.95 && st[S.phealth2] > 0.95 && st[S.phealth3] > 0.95;
    this.rewindPlay = null;
    const low = p.pos.y - this.world.groundHeight(p.pos.x, p.pos.z) < 0.25 && p.vel.length() < 1;
    this.recorder.truncate(t);
    if (st[S.armed] > 0.5 && whole && !this.crash) {
      sim.teleport(v3(p.pos), q4(p.quat), v3(p.vel));
      this.phase = 'fly';
      this.moved();
      this.ramp = 0.2; // the pilot gets a moment to find the sticks again
    } else this.place(p.pos.clone(), p.quat.clone(), low ? undefined : { vel: p.vel.clone() });
  }

  // ───────────────────────────── Frame

  setCamera(mode: CameraMode, quiet = false): void {
    if (this.guest) { this.guest.camera = mode; this.rig.setMode(mode, this.guest.subject); this.deps.engine.cut(); return; }
    this.wantedCamera = mode;
    this.rig.setMode(mode, this.subject);
    this.deps.engine.cut();
    if (!quiet) this.hudBridge.camera(mode);
  }
  setPhoto(on: boolean): void {
    if (on === this.photo) return;
    this.photo = on;
    hud.photo.value = on;
    this.rig.setMode(on ? 'free' : this.replay ? this.replay.camera.peek() : this.wantedCamera, this.subject);
    this.listenFree();
  }
  /** Mouse and keys belong to the free camera only while it is in use. */
  private listenFree(): void { if (this.rig.mode === 'free') this.rig.free.attach(this.deps.view); else this.rig.free.detach(); }

  /**
   * One displayed frame.
   * @param dt real time in seconds, already smoothed
   * @param polled sticks read right before this call
   */
  frame(dt: number, polled: InputFrame): void {
    const t0 = performance.now();
    this.advance(dt, polled);
    this.draw(dt, polled, t0);
  }
  /** Simulates without pictures, e.g. to start a test in the middle of a race. */
  skip(seconds: number): void { for (let t = 0; t < seconds; t += 1 / 60) this.advance(1 / 60, EMPTY); this.cut(); }

  private readonly now = { input: EMPTY, simDt: 0, simMs: 0, still: false };
  /** Everything that moves. */
  private advance(dt: number, polled: InputFrame): void {
    const { sim } = this.deps;
    const still = this.photo || this.frozen || (paused.peek() && !this.replay);
    let input = polled;
    let simDt = 0;
    let simMs = 0;

    if (this.replay) {
      this.stepReplay(still ? 0 : dt);
      simDt = this.replay.dt;
    } else {
      if (!still) this.actions(polled);
      if (!still && this.phase === 'rewind') this.stepRewind(dt);
      else if (!still) {
        this.ramp = Math.min(1, this.ramp + dt * 0.7);
        simDt = dt * this.slow * this.lessonSlow * this.ramp;
        if (this.bot) input = this.botFrame;
        const t1 = performance.now();
        this.simulate(simDt, input);
        simMs = performance.now() - t1;
        this.events();
        this.extension?.update(simDt, input, dt);
        this.watch(simDt, sim.state, input);
        this.readSubject(sim.state);
      } else if (this.phase !== 'rewind') this.readSubject(sim.state);
    }
    this.worldTime += simDt;
    const { now } = this;
    now.input = input; now.simDt = simDt; now.simMs = simMs; now.still = still;
  }

  /** The picture of the state that was just simulated: no frame of delay between sticks, drone and camera. */
  private draw(dt: number, polled: InputFrame, t0: number): void {
    const { sim, engine, audio } = this.deps;
    const { input, simDt, simMs, still } = this.now;
    const { rig, model, guest } = this;
    const state = this.replay ? this.replay.state : guest ? this.playGuest(guest, sim.state) : sim.state;
    const subject = guest ? guest.subject : this.subject;
    this.pickCamera();
    rig.aspect = engine.camera.aspect || rig.aspect;
    rig.update(still && !this.photo ? 0 : dt, subject, this.replay ? this.replay.time.peek() : 0, polled);
    rig.apply(engine.camera);
    const onboard = rig.mode === 'fpv';
    model.root.position.copy(subject.pos);
    model.root.quaternion.copy(subject.quat);
    model.root.visible = !onboard || settings.peek().feed.props_in_view;
    model.setOnboard(onboard);
    for (let i = 0; i < 4; i++) { this.rpm[i] = state[S.rpm0 + i]; this.health[i] = state[S.phealth0 + i]; }
    model.setRotors(this.rpm, this.health, simDt);
    model.setLeds(this.worldTime, state[S.fc_throttle], state[S.armed] > 0.5);
    this.world.update(simDt, this.worldTime, engine.camera);
    // First the race: without one it hides the guide, and a lesson with gates shows it again
    this.raceVisuals(simDt);
    this.extension?.draw?.(simDt, engine.camera.position);

    this.picture(dt, onboard);
    if (onboard && !still) this.explainNoise(dt);
    const t2 = performance.now();
    engine.render(dt);
    const t3 = performance.now();
    this.pointAtGate(still ? 0 : dt);
    audio.update(state, engine.camera, still ? 0 : dt);
    this.interface(dt, state, input, onboard);
    const t4 = performance.now();
    const k = 0.05;
    this.cost.sim += (simMs - this.cost.sim) * k;
    this.cost.render += (t3 - t2 - this.cost.render) * k;
    this.cost.logic += (t2 - t0 - simMs + (t4 - t3) - this.cost.logic) * k;
  }

  private readSubject(s: Float32Array): void {
    const x = this.subject;
    x.pos.set(s[S.px], s[S.py], s[S.pz]);
    x.quat.set(s[S.qx], s[S.qy], s[S.qz], s[S.qw]);
    x.vel.set(s[S.vx], s[S.vy], s[S.vz]);
    x.vibration = s[S.vibration];
    x.rotorHz = (s[S.rpm0] + s[S.rpm1] + s[S.rpm2] + s[S.rpm3]) / 240;
  }

  /** Runs the simulator in slices. The sticks move evenly from the last frame to this one, GO falls exactly between two slices. */
  private simulate(dt: number, f: InputFrame): void {
    if (dt <= 0) return;
    const { sim } = this.deps;
    const { race, sticks0, sticks1 } = this;
    // The bot decides every 10 ms, whatever the display does. Between the frames of a slow computer it would fly blind.
    const auto = !!this.bot;
    const slice = auto ? BOT_SLICE : MAX_SLICE;
    if (auto) this.flyBot(Math.min(dt, slice));
    sticks1[0] = f.roll; sticks1[1] = f.pitch; sticks1[2] = f.yaw; sticks1[3] = f.throttle;
    const mode = this.forcedMode ?? f.mode;
    if (race && this.extension?.clock) {
      race.follow(this.extension.clock());
      // The race did not wait for a pause or a late start: the recording has the same gap, otherwise its ghost would be ahead of the run
      const gap = race.state.phase === 'running' ? race.state.time - this.recorder.now : 0;
      if (gap > 0.3 && this.extension.clock() !== undefined) this.recorder.skip(gap);
    }
    const frozen = sim.input[I.frozen] > 0.5;
    this.deps.input.assist = this.hold || (frozen && !race && sim.state[S.agl] > 0.3) ? 'held' : frozen || mode !== ANGLE ? 'off' : sim.state[S.landed] > 0.5 || sim.state[S.in_contact] > 0.5 || sim.state[S.agl] < 0.12 ? 'ground' : sim.state[S.agl] < 2.5 ? 'low' : 'air';
    this.deps.input.climb = sim.state[S.vy];
    const up = 1 - 2 * (sim.state[S.qx] ** 2 + sim.state[S.qz] ** 2);
    this.deps.input.lean = up > 0.2 ? Math.max(0.6, up) ** -0.9 : 1;
    let left = dt;
    for (let guard = 0; left > 1e-7 && guard < 64; guard++) {
      let h = Math.min(left, slice + 1e-6);
      if (left - h < 0.002) h = left;
      if (race && race.untilGo > 0 && race.untilGo < h) h = Math.max(1e-4, race.untilGo);
      left -= h;
      const k = 1 - left / dt;
      const i = sim.input;
      if (auto) {
        if (guard > 0) this.flyBot(h);
        i[I.roll] = f.roll; i[I.pitch] = f.pitch; i[I.yaw] = f.yaw; i[I.throttle] = f.throttle;
      } else for (let n = 0; n < 4; n++) i[n] = sticks0[n] + (sticks1[n] - sticks0[n]) * k;
      // The flight controller wants to see the switch off after a refused attempt. The input layer and the bot only ask when they mean it.
      i[I.arm] = f.arm && sim.state[S.arm_block] !== NEEDS_SWITCH_OFF ? 1 : 0;
      i[I.mode] = mode;
      i[I.turtle] = f.turtle ? 1 : 0;
      i[I.launch] = f.launch ? 1 : 0;
      i[I.link] = settings.peek().gameplay.radio_failsafe && this.signal.failsafe ? 0 : 1;
      if (!this.extension?.ownsReset) i[I.frozen] = this.hold || (race?.frozen && !f.launch) ? 1 : 0;
      sim.step(h);
      this.time += h;
      const s = sim.state;
      this.prev.copy(this.at);
      this.at.set(s[S.px], s[S.py], s[S.pz]);
      if (race) {
        const before = race.state.phase;
        race.update(h, this.prev, this.at, { armed: s[S.armed] > 0.5, launch: f.launch });
        if (before !== 'running' && race.state.phase === 'running') { this.recorder.clear(); this.recorder.add(0, s, i); continue; }
      }
      this.recorder.add(h, s, i);
    }
    sticks0.set(sticks1);
  }

  private events(): void {
    this.deps.sim.events(this.onEvent);
  }
  private readonly onEvent = (r: Float32Array): void => {
    const pos: Vec3 = [r[E.x], r[E.y], r[E.z]];
    switch (r[E.type]) {
      case EVENT_TYPE.contact:
        if (r[E.aux] > this.knock || this.knockAge > 0.1) { this.knock = r[E.aux]; this.knockAge = 0; }
        bus.emit('drone:contact', { pos, normal: [r[E.nx], r[E.ny], r[E.nz]], impulse: r[E.impulse], speed: r[E.aux], material: r[E.material] });
        break;
      case EVENT_TYPE.prop_strike: bus.emit('drone:prop_strike', { motor: r[E.aux] | 0, pos }); break;
      case EVENT_TYPE.prop_break: bus.emit('drone:prop_break', { motor: r[E.aux] | 0, pos }); break;
      case EVENT_TYPE.crash: this.setCrash('crash', r[E.impulse], r[E.aux]); break;
      case EVENT_TYPE.arm: bus.emit('drone:arm'); break;
      case EVENT_TYPE.disarm: if (!this.hold) bus.emit('drone:disarm'); break;
      case EVENT_TYPE.motor_burn:
        this.deps.audio.play('motor_burn', 1, pos);
        showTip(L('A motor burned out', 'Bir motor yandı'), L('It ran too hot for too long. Smaller props or shorter full throttle keep the motors cool.', 'Uzun süre fazla ısındı. Daha küçük pervane ya da kısa tam gaz motorları serin tutar.'));
        break;
    }
  };

  /** @param speed change of velocity in the hit, 0 when the flight ended without one */
  private setCrash(kind: CrashView['kind'], impulse = 0, speed = 0): void {
    // Hits after the first one are felt too, e.g. when the wreck comes down from a roof.
    if (this.crash && speed > this.shock * 0.6) { this.shock = speed; this.shockAge = 0; }
    if (this.crash || this.finishAge >= 0) return;
    this.shock = speed;
    this.shockAge = 0;
    if (this.extension?.ownsReset) { bus.emit('drone:crash', { pos: v3(this.at), impulse, speed }); return; }
    // At the bottom of a pond the hit is felt before the water has done its work.
    if (kind === 'crash' && this.deps.sim.state[S.in_water] > 0.5) kind = 'water';
    this.crash = kind;
    this.crashAge = this.free = 0;
    this.comfort();
    bus.emit('drone:crash', { pos: v3(this.at), impulse, speed });
  }

  /** Looks for everything that ends a flight: upside down, stuck, wet, out of bounds, no propellers left. */
  private watch(dt: number, s: Float32Array, f: InputFrame): void {
    if (this.hold) this.release(dt, s, f);
    // Launch control lets go as soon as the throttle comes up, whatever the countdown says.
    if (f.launch && this.race?.frozen && this.at.distanceTo(this.block.pos) > 0.5 + this.subject.radius) { note(L('False start: wait for GO', 'Erken kalkış: UÇ yazısını bekle')); this.reset(); return; }
    const { map } = this.req;
    const speed = this.subject.vel.set(s[S.vx], s[S.vy], s[S.vz]).length();
    const upY = 1 - 2 * (s[S.qx] ** 2 + s[S.qz] ** 2);
    const contact = s[S.in_contact] > 0.5 || s[S.landed] > 0.5;
    const flying = s[S.armed] > 0.5 && !contact && speed > 0.5;
    if (flying) this.launched = true;
    if (s[S.armed] > 0.5) this.airtime += dt;

    const water = map.water;
    if (water?.bounds && !water.frozen) {
      const w = water.bounds;
      const inside = Math.abs(s[S.px] - w.x) < w.hx && Math.abs(s[S.pz] - w.z) < w.hz;
      if (inside !== this.inPool) { this.inPool = inside; this.params[P['env.water_y']] = inside ? water.y : -1000; this.deps.sim.setParams(this.params); }
    }

    if (!this.extension?.ownsReset) {
      const broken = Math.min(s[S.phealth0], s[S.phealth1], s[S.phealth2], s[S.phealth3]) < 0.35;
      // The simulator also reports a whole drone that lies on its back: that one can still be turned over, and while it turns over it is no new crash.
      const failed = s[S.crashed] > 0.5, onBack = !broken && contact && upY < 0.4;
      this.failing = failed && !broken && !onBack && !f.turtle ? this.failing + dt : 0;
      // A broken propeller ends the flight a moment before the hit is measured, the contact tells how hard it was.
      if (failed && (broken || this.failing > 0.25 || (onBack && !f.turtle))) this.setCrash(onBack ? 'flipped' : 'crash', 0, this.knockAge < 0.1 && this.knock > 2 ? this.knock : 0);
      if (failed && onBack && this.crash === 'crash') this.crash = 'flipped';
      this.knockAge += dt;
      this.sunk = s[S.in_water] > 0.5 ? this.sunk + dt : 0;
      if (this.sunk > 0.15) this.setCrash('water');
      this.flipped = contact && upY < UPSIDE_DOWN && speed < 1.2 && !f.turtle ? this.flipped + dt : 0;
      if (this.flipped > 0.9) this.setCrash('flipped');
      // Full throttle and no movement: caught in a net, under a table, props gone
      this.stuck = contact && this.launched && !f.turtle && speed < 0.4 && ((s[S.armed] > 0.5 && f.throttle > 0.35) || broken) ? this.stuck + dt : 0;
      if (this.stuck > (broken ? 1.2 : 2.2)) this.setCrash(broken ? 'crash' : 'stuck');
      // Empty pack: the drone stays where it came down.
      this.dead = settings.peek().gameplay.battery === 2 && s[S.soc] <= 0.005 && contact && speed < 0.3 ? this.dead + dt : 0;
      if (this.dead > 1.5) this.setCrash('stuck');
      if (this.crash === 'flipped' && f.turtle) this.crash = null;
      if (this.crash === 'flipped' && upY > 0.7) this.crash = null;
      if (this.crash === 'stuck' && speed > 1.5) this.crash = null;
      // A hit that the pilot catches is no crash: flying on under control, or standing on its feet with everything in place.
      const control = s[S.armed] > 0.5 && s[S.crashed] < 0.5 && !broken && Math.hypot(s[S.wx], s[S.wy], s[S.wz]) < 9 && (contact ? upY > 0.8 && speed < 1 : f.throttle > 0.05);
      this.free = control ? this.free + dt : 0;
      if (this.crash === 'crash' && this.free > CAUGHT) this.crash = null;
    }

    const far = Math.hypot(s[S.px], s[S.pz]) - map.bounds.radius;
    const high = s[S.py] - map.bounds.ceiling;
    const lost = s[S.py] < this.world.groundHeight(s[S.px], s[S.pz]) - 6;
    this.outside = far > 0 || high > 0 || lost ? this.outside + dt : Math.max(0, this.outside - 3 * dt);
    if (this.outside > OUT_SECONDS || far > map.bounds.radius * 0.25 + 40 || lost) { this.outside = 0; if (this.race?.passed) this.respawn(); else this.reset(true); return; }

    if (this.crash) {
      this.crashAge += dt;
      if ((settings.peek().gameplay.auto_reset || this.bot) && !f.turtle && this.crashAge >= this.resetDelay()) { if (this.race && this.race.passed > 0 && this.race.state.phase === 'running') this.respawn(); else this.reset(true); }
    }
    // The bot does not fly back for a gate, it starts again from the last one.
    if (this.demo && !this.hold && this.race?.state.missed && this.race.state.phase === 'running') { this.respawn(); return; }
    this.finishRace(dt);
  }

  /** Seconds from a crash to the automatic reset. Against the clock every second hurts; otherwise a whole drone on its back leaves time to try turtle mode. */
  private resetDelay(): number {
    if (this.bot) return BOT_RESET;
    const set = settings.peek().gameplay.reset_delay_s;
    // Below a second somebody has asked for quick resets.
    return this.crash === 'flipped' && this.practice && set >= 1 ? Math.max(set, FLIPPED_RESET) : set;
  }
  /** Lets go of a held drone as soon as the pilot is ready. */
  private release(dt: number, s: Float32Array, f: InputFrame): void {
    const h = this.hold!;
    h.since += dt;
    if (h.since < 0.2 || s[S.armed] < 0.5 || (f.throttle < h.throttle && !this.bot)) return;
    this.hold = null;
    this.deps.sim.teleport(v3(h.pos), q4(h.quat), v3(h.vel));
    this.moved();
    if (h.vel.lengthSq() > 4) this.ramp = 0.3;
  }

  private actions(f: InputFrame): void {
    for (const x of f.actions) {
      switch (x) {
        case 'reset': this.userReset(); break;
        case 'reset_checkpoint': this.respawn(); break;
        case 'restart_race': this.restart(); break;
        case 'rewind': this.rewind(); break;
        case 'camera': this.setCamera(CAMERAS[(CAMERAS.indexOf(this.guest?.camera ?? this.wantedCamera) + 1) % CAMERAS.length]); break;
        case 'look_back': this.rig.fpv.back = !this.rig.fpv.back; break;
        case 'mode': this.forcedMode = null; break;
        case 'slowmo':
          if (!this.practice) { note(L('Slow motion works in practice only', 'Ağır çekim sadece antrenmanda')); break; }
          this.slow = this.slow < 1 ? 1 : settings.value.gameplay.slowmo < 1 ? settings.value.gameplay.slowmo : 0.5;
          break;
        case 'ghost': {
          const order = ['off', 'best', 'author'] as const;
          const next = order[(order.indexOf(settings.value.gameplay.ghost) + 1) % 3];
          setSetting('gameplay', { ghost: next });
          note(next === 'off' ? L('Ghost off', 'Hayalet kapalı') : next === 'best' ? L('Ghost: your best run', 'Hayalet: en iyi turun') : L('Ghost: author', 'Hayalet: yapımcı'));
          break;
        }
        case 'photo': this.setPhoto(true); break;
        case 'osd': this.osdOn = !this.osdOn; note(this.osdOn ? L('OSD on', 'OSD açık') : L('OSD off', 'OSD kapalı')); break;
        case 'sticks': hud.showSticks.value = !hud.showSticks.value; break;
      }
    }
    if (f.mode !== this.lastMode && this.forcedMode === null) { if (this.lastMode >= 0) this.hudBridge.mode(f.mode); this.lastMode = f.mode; }
  }

  // ───────────────────────────── Picture and interface

  private pickCamera(): void {
    if (this.photo || this.guest) return;
    if (this.replay) { const m = this.replay.camera.peek(); if (m !== this.rig.mode) { this.rig.setMode(m, this.subject); this.listenFree(); this.deps.engine.cut(); } return; }
    // After a crash that nobody resets the camera looks at the wreck from outside.
    const g = settings.peek().gameplay;
    const wreck = this.crash && this.crashAge > 1.4 && !(g.auto_reset || this.bot) && this.phase === 'fly' && this.wantedCamera === 'fpv';
    if (wreck) this.rig.setMode('orbit', this.subject);
    else if (this.finishAge > 0.4) this.rig.setMode('orbit', this.subject);
    else if (this.rig.mode === 'orbit') { this.rig.setMode(this.wantedCamera, this.subject); this.cut(); }
  }
  private raceVisuals(dt: number): void {
    const { race, guide } = this;
    const g = settings.peek().gameplay;
    const show = !!race && race.state.phase !== 'finished' && !this.replay && !this.photo;
    guide.root.visible = show;
    const t = race ? race.state.time : -1;
    const running = race?.state.phase === 'running' && !this.replay && this.extension?.clock?.() === undefined;
    const cam = this.deps.engine.camera.position;
    this.ghosts.best?.update(t, cam, running && g.ghost === 'best');
    this.ghosts.author?.update(t, cam, running && g.ghost === 'author');
    if (!show || !race) return;
    guide.setGates(race.next, race.afterNext, !!race.state.missed);
    guide.update(dt, this.subject.pos, this.subject.vel.length(), this.deps.engine.exposure, g.guide_line);
  }
  private picture(dt: number, onboard: boolean): void {
    const { engine } = this.deps;
    const { feed: cfg } = settings.peek();
    const { feed, lens, rig, subject } = this;
    if (!this.replay) this.signal.update(dt, subject.pos, subject.quat, subject.vel.length(), cfg.signal_loss);
    const system = this.signal.radio.system;
    feed.style = !onboard ? 'clean' : cfg.style === 'camera' ? (system === 'analog' ? 'analog' : 'digital') : cfg.style;
    // A hit shakes the plug of the transmitter: the picture breaks up for a moment, a flicker after a bump and a dark half second after a wall at full speed.
    const force = smoothstep(2, 17, this.shock);
    this.shockAge += dt;
    const shock = this.crash === 'water' ? smoothstep(0, 0.8, this.crashAge) : force * smoothstep(0.25 + 0.65 * force, 0.03, this.shockAge) * 0.95;
    feed.signal = onboard && !this.replay ? this.signal.video * (1 - shock) : 1;
    feed.vignette = onboard ? cfg.vignette : 0;
    feed.grain = onboard ? cfg.grain : 0;
    feed.sharpen = onboard ? cfg.sharpen : 0.15;
    feed.drops = onboard ? this.world.weather?.lens ?? 0 : 0;
    engine.setFeed(feed);
    const aspect = onboard && cfg.aspect !== 'fill' ? (cfg.aspect === '4:3' ? 4 / 3 : 16 / 9) : undefined;
    if (Math.abs(lens.fovDeg - rig.lens.fovDeg) > 0.01 || lens.fisheye !== rig.lens.fisheye || lens.aspect !== aspect) {
      lens.fovDeg = rig.lens.fovDeg; lens.fisheye = rig.lens.fisheye; lens.aspect = aspect;
      engine.setLens(lens);
    }
  }
  /** Acro is hard with the first radio, and with keys even more. After three crashes there is no doubt that a way in is welcome. */
  private comfort(): void {
    if (this.demo || this.req.mode === 'race' || this.lastMode > 0 || ++this.falls !== 3 || !firstTime('angle')) return;
    const keys = this.deps.input.activeDevice.peek().source === 'keyboard', key = Object.entries(settings.peek().controls.keyboard).find(([, c]) => c === 'mode')?.[0].replace(/^Key/, '');
    showTip(L('Everybody crashes here at first', 'Burada önce herkes düşer'), keys && key
      ? L(`In angle mode the drone levels itself when you let go. The ${key} key switches the flight mode. The lessons under Training build up acro step by step.`, `Angle modunda drone, sen bırakınca kendini düzeltir. Uçuş modunu ${key} tuşu değiştirir. Eğitim bölümündeki dersler acro’yu adım adım öğretir.`)
      : L('In angle mode the drone levels itself when you let go. The flight mode button or switch changes it. The lessons under Training build up acro step by step.', 'Angle modunda drone, sen bırakınca kendini düzeltir. Uçuş modunu mod tuşu ya da anahtarı değiştirir. Eğitim bölümündeki dersler acro’yu adım adım öğretir.'));
  }
  /** A picture that breaks up looks like a fault of the program to somebody who never flew FPV. Said once, then never again. */
  private explainNoise(dt: number): void {
    const { signal } = this, bad = signal.video < 0.62 && !this.crash && !this.replay && !this.guest && !this.demo;
    this.noisy = bad ? this.noisy + dt : 0;
    if (this.noisy < 0.6 || !firstTime('noise')) return;
    showTip(L('The picture breaks up', 'Görüntü bozuluyor'), signal.obstacle > 6
      ? L('Something stands between you and the drone, a hill or a building, and holds back its video signal. Climb or come back and it clears up. How strong this is can be set under Settings, Goggles.', 'Seninle drone arasında bir tepe ya da bina var, görüntü sinyali zor geçiyor. Yüksel ya da geri dön, düzelir. Ne kadar bozulacağını Ayarlar, Gözlük bölümünden seçebilirsin.')
      : L('The drone is far away from you and its video signal gets weak. Come back and it clears up. How strong this is can be set under Settings, Goggles.', 'Drone senden çok uzakta, görüntü sinyali zayıfladı. Geri dön, düzelir. Ne kadar bozulacağını Ayarlar, Gözlük bölümünden seçebilirsin.'));
  }
  /** Where the next gate is while the picture does not show it: an arrow at the edge, the way the pilot has to turn. */
  private pointAtGate(dt: number): void {
    const { guide } = this, { engine } = this.deps, gate = guide.root.visible && !this.guest && !this.crash ? guide.target : undefined, x = gatePointer;
    let want = 0;
    if (gate) {
      gatePos(gate, a);
      x.distance = a.distanceTo(this.subject.pos);
      // The frame leaves the picture just before the drone goes through it: that needs no arrow.
      const { pos, vel } = this.subject, through = x.distance < 3 + vel.length() * 0.35 && (a.x - pos.x) * vel.x + (a.y - pos.y) * vel.y + (a.z - pos.z) * vel.z > 0;
      const seen = engine.project(a, uv) && uv.x > 0.02 && uv.x < 0.98 && uv.y > 0.03 && uv.y < 0.97;
      this.blind = seen || through ? 0 : this.blind + dt;
      if (this.blind > 0.2) {
        want = 1;
        a.applyMatrix4(engine.camera.matrixWorldInverse);
        // Behind the camera height hardly matters: the way there is a turn.
        const side = a.z > 0 ? (a.x < 0 ? -1 : 1) * Math.hypot(a.x, a.z) : a.x;
        x.angle = Math.atan2(side, a.y);
        x.missed = guide.off;
      }
    } else this.blind = 0;
    x.on += (want - x.on) * ease(dt, 0.08);
  }
  private prompt(s: Float32Array, f: InputFrame): PromptKind | null {
    if (this.bot || this.replay || this.guest || this.phase !== 'fly') return null;
    if (this.crash) return this.crash === 'flipped' ? 'turtle' : null;
    if (f.source === 'none') return 'no_input';
    if (s[S.armed] > 0.5) return this.hold || (!this.launched && !this.extension?.ownsReset && !this.race?.frozen && (this.race ? this.race.state.time : this.time) > 1.2) ? 'throttle_up' : null;
    const block = this.deps.input.armBlock.peek();
    if (block) return block;
    switch (s[S.arm_block]) { case 1: return 'throttle'; case 2: return 'tilted'; case 3: return 'turtle'; case 4: return 'battery'; }
    return 'arm';
  }
  private interface(dt: number, state: Float32Array, input: InputFrame, onboard: boolean): void {
    const g = settings.peek().gameplay;
    const { signal } = this;
    this.hudBridge.update({
      dt, state, input: this.replay ? this.replayInput() : input, prompt: this.prompt(state, input), crash: this.crash,
      resetIn: this.crash && (g.auto_reset || this.bot) ? Math.max(0, this.resetDelay() - this.crashAge) : undefined,
      resetAtGate: !!this.race?.passed && this.race.state.phase === 'running',
      boundsLeft: this.outside > 0.05 ? OUT_SECONDS - this.outside : null,
      failsafe: g.radio_failsafe && signal.failsafe ? signal.lost : null,
      speed: this.replay ? 1 : this.slow * this.lessonSlow, cells: this.params[P['batt.cells']], realBattery: g.battery === 2 && !this.replay, simMs: this.cost.sim,
    });
    const osd = onboard && !this.guest && this.osdOn && hud.visible.peek() && !this.photo && !this.replay && !hud.result.peek();
    if (this.deps.osdCanvas.hidden === osd) this.deps.osdCanvas.hidden = !osd;
    if (osd) this.drawOsd(state, input);
  }
  private readonly osdExtra: OsdExtra = { signal: 1, linkQuality: 100, rssiDbm: -40, flightTime: 0, craftName: '', homeDistance: 0, homeBearing: 0, cells: 6, armBlock: null, launch: false };
  private drawOsd(s: Float32Array, input: InputFrame): void {
    const x = this.osdExtra;
    x.signal = this.signal.video; x.linkQuality = this.signal.failsafe ? 0 : Math.max(1, this.signal.lq); x.rssiDbm = Math.round(this.signal.rssi);
    x.flightTime = this.airtime;
    const dx = this.start.pos.x - s[S.px], dz = this.start.pos.z - s[S.pz];
    x.homeDistance = Math.hypot(dx, dz);
    x.homeBearing = (Math.atan2(dx, -dz) * 180) / Math.PI - s[S.att_yaw];
    x.cells = this.params[P['batt.cells']]; x.craftName = osdName(settings.peek().pilot_name, this.drone.name);
    x.launch = input.launch && this.race?.frozen === true;
    this.deps.osd.draw(s, x);
  }
  private readonly replayFrame: InputFrame = { ...EMPTY, actions: [], arm: true };
  private replayInput(): InputFrame {
    const p = this.replay!.pose;
    const f = this.replayFrame;
    f.roll = p.roll; f.pitch = p.pitch; f.yaw = p.yaw; f.throttle = p.throttle;
    return f;
  }

  // ───────────────────────────── Race finish

  /** Ends the flight with a result: the bot stops the drone, then the result page opens. */
  finish(result: ResultView): void {
    if (this.finishAge >= 0) return;
    this.finishAge = 0;
    this.pendingResult = result;
    if (!this.demo) void import('./debrief').then((m) => { if (!this.disposed) m.debrief(this, result); }).catch((e) => { console.warn('the coach has nothing to say', e); });
  }
  private finished(time: number, laps: number[], best: boolean): void {
    const { race, course } = this;
    if (!race || !course || this.replay) return;
    const { map } = this.req;
    const recording = this.recorder.finish({ drone: this.drone, map: map.id, course: course.id, time });
    const previous = this.records ? bestFor(map.id, course.id)?.time : undefined;
    this.finish({
      kind: 'race', map, drone: this.drone.name, course, time, laps, medal: race.state.medal, previous, best, online: this.extension?.clock?.() !== undefined,
      save: async () => { await saveRecording(recording); },
      watch: () => this.review(recording),
    });
    if (this.demo || !this.records) return; // the bot sets no records
    const key = bestKey(map.id, course.id);
    if (previous === undefined || time < previous) { void saveRecording(recording, key); void this.setGhost('best', recording); }
    void submitTime({ map: map.id, course: course.id, drone: this.drone.id, time, laps, date: new Date().toISOString(), recording: key, splits: race.state.splits.slice() });
  }
  /** Behind the finish the bot brings the drone to a stop, then the result appears. */
  private finishRace(dt: number): void {
    if (this.finishAge < 0) return;
    this.finishAge += dt;
    if (!this.bot) {
      this.bot = new Autopilot(this.craft, null, this.params);
      a.copy(this.subject.pos).addScaledVector(this.subject.vel, 0.7);
      const h = this.deps.sim.raycast(v3(this.subject.pos), [0, -1, 0], 40);
      a.y = Math.max(a.y, this.subject.pos.y - (h ? h.t : 0) + 1.6);
      this.bot.hover(a.clone(), b.set(0, 0, -1).applyQuaternion(this.subject.quat).setY(0).normalize());
    }
    if (this.finishAge > 1.3 && this.pendingResult && !this.demo) { hud.result.value = this.pendingResult; this.pendingResult = null; }
  }
  /** Flights of the bot without a pilot at the sticks: attract mode, tests. */
  get demo(): boolean { return !!this.req.autopilot; }

  // ───────────────────────────── Replay

  startReplay(rec: Recording): ReplayPlayer {
    const { sim } = this.deps;
    this.replay = new ReplayPlayer(rec, new RotorTable(sim, this.params));
    hud.replaying.value = true;
    this.rig.tv = new TvDirector(this.replay.playback, (o, d, m) => sim.raycast(o, d, m), (x, z) => this.world.groundHeight(x, z), this.subject.radius, this.world.crowns?.());
    this.rig.setMode('tv', this.subject);
    this.guide.root.visible = false;
    for (const g of Object.values(this.ghosts)) if (g) g.root.visible = false;
    return this.replay;
  }
  /** Shows the flight behind the open result page. */
  review(rec: Recording): void {
    const result = hud.result.peek();
    // The replay has to exist before the result closes: the interface looks for it in that moment.
    this.startReplay(rec);
    hud.result.value = null;
    this.reviewed = result;
  }
  /** Closes a replay that was opened from the result page and opens that page again. False for any other replay. */
  closeReview(): boolean {
    const result = this.reviewed;
    if (!this.replay || !result) return false;
    this.replay = this.reviewed = null;
    hud.replaying.value = false;
    this.rig.tv = null;
    // The simulator stood still meanwhile: the drone hovers where it was behind the finish.
    this.readSubject(this.deps.sim.state);
    this.rig.setMode('orbit', this.subject);
    this.listenFree();
    this.cut();
    hud.visible.value = true;
    hud.result.value = result;
    return true;
  }
  stopReplay(): void {
    if (!this.replay) return;
    this.replay = null;
    hud.replaying.value = false;
    this.rig.tv = null;
    this.rig.setMode(this.wantedCamera, this.subject);
    this.reset();
  }
  private stepReplay(dt: number): void {
    const r = this.replay!;
    r.update(dt);
    const p = r.pose;
    this.subject.pos.copy(p.pos); this.subject.quat.copy(p.quat); this.subject.vel.copy(p.vel);
    this.subject.vibration = 0;
    this.subject.rotorHz = r.state[S.rpm0] / 60;
    if (r.jumped) { r.jumped = false; this.cut(); }
  }

  /** Copy of the flight so far, e.g. for "save replay" in free flight. */
  capture(seconds = Infinity): Recording {
    return this.recorder.finish({ drone: this.drone, map: this.req.map.id, course: this.course?.id }, Math.max(0, this.recorder.now - seconds));
  }

  get crashed(): CrashView['kind'] | null { return this.crash; }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (!this.demo && this.req.mode === 'free' && this.recorder.duration > 40) { const rec = this.capture(), { id } = this.req.map; void import('./debrief').then((m) => { m.review({ recording: rec, gates: [], map: id, mode: 'free' }); }).catch(() => { /* marks of one flight less */ }); }
    for (const f of this.off) f();
    this.off.length = 0;
    this.worker?.terminate();
    this.worker = null;
    this.extension?.dispose();
    this.hudBridge.end();
    for (const g of Object.values(this.ghosts)) g?.dispose();
    this.ghosts = {};
    this.guide.dispose();
    this.stand?.dispose();
    if (this.model) { this.model.root.removeFromParent(); this.model.dispose(); }
    // A borrowed world goes back to its owner
    if (this.world !== this.req.world) this.world?.dispose();
    this.deps.osdCanvas.hidden = true;
  }
}
