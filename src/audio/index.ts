// Everything you hear. The game calls update() once per frame while flying and setDrone/setAmbience when they change; all other sounds
// listen to the event bus on their own. The audio context is created on the first user gesture, as browsers demand.
import { effect } from '@preact/signals';
import { bus } from '../core/events';
import { lang } from '../core/i18n';
import { paused } from '../core/store';
import type { AudioSettings, DroneConfig, Vec3 } from '../core/types';
import { toSimParams } from '../drone/physics';
import { MATERIAL_ID, P, S, type SurfaceMaterial } from '../sim/gen';
import { AMBIENCES, type AmbienceId } from './ambience-dsp';
import { createNodes, type SynthNodes } from './nodes';
import { DEFAULT_ROTOR, ROTOR_DEFAULTS, ROTOR_PARAMS, type RotorSpec } from './rotor-dsp';
import { renderSound, SURFACE_SOUND, type SoundName, type SurfaceSound, type SurfaceVariant } from './sfx';
import { absorption, distanceGain, makeOutside, outside, type Ears } from './spatial';
import { finishText, hush, lapText, speak } from './voice';

export { AMBIENCES, type AmbienceId } from './ambience-dsp';
export { SOUNDS, type SoundName } from './sfx';
export type { RotorSpec } from './rotor-dsp';

/** Position and direction of the ears. A THREE.Camera fits. */
export interface AudioListenerLike { matrixWorld: { elements: ArrayLike<number> } }

type Bus = 'motors' | 'wind' | 'ambience' | 'ui' | 'crash';
const BUSES: Bus[] = ['motors', 'wind', 'ambience', 'ui', 'crash'];
/** Balance of the buses at full volume. */
const TRIM: Record<Bus, number> = { motors: 0.85, wind: 0.8, ambience: 2.3, ui: 0.6, crash: 0.95 };
/** Cues of a race have to come through four motors at full throttle; interface sounds play in silence. */
const CUE = 2.3;
/** Sliders feel linear when the amplitude grows faster than the slider. */
const fader = (v: number): number => Math.pow(Math.min(1.5, Math.max(0, v)), 1.5);
/**
 * The audio device may refuse to start or wake, an iPhone does that during a call or while another app holds the sound ("InvalidStateError: Failed
 * to start the audio device"). The game stays silent then, and the next tap or key asks again.
 */
const refused = (): void => {};

const K = Object.fromEntries(ROTOR_PARAMS.map((n, i) => [n, i])) as Record<(typeof ROTOR_PARAMS)[number], number>;
const MATERIAL_NAMES = Object.keys(MATERIAL_ID) as SurfaceMaterial[];
/** The camera sits on the drone when it is closer than this. */
const ONBOARD_RANGE = 0.6;
/** Gates climb a pentatonic scale, any order of them sounds right. */
const GATE_SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
const semitones = (n: number): number => Math.pow(2, n / 12);

/** Acoustic data of a drone from its parameter block. */
export function rotorSpec(p: Float32Array): RotorSpec {
  const d = p[P['prop.diameter']], blades = p[P['prop.blades']], mass = p[P['veh.mass']], duct = p[P['prop.duct']];
  // Static thrust coefficient of small props, good to about 10 %. update() corrects it from the measured thrust.
  const ct = 0.215 * Math.pow(p[P['prop.pitch']] / d, 0.7) * Math.pow(blades / 3, 0.6) * p[P['prop.ct_scale']] * (1 + 0.2 * duct);
  const hoverRpm = 60 * Math.sqrt((mass * 9.81) / 4 / (ct * 1.225 * d ** 4));
  return { diameter: d, chord: p[P['prop.chord']], blades, poles: p[P['motor.poles']], duct, hoverRpm, resonance: p[P['imu.frame_res_hz']], size: Math.min(1.25, Math.max(0.7, Math.pow(mass / 0.68, 0.1))) };
}

export class GameAudio {
  private a: AudioSettings;
  private ctx: AudioContext | null = null;
  private nodes: SynthNodes | null = null;
  private master: GainNode | null = null;
  /** Everything that belongs to the flight and goes quiet in the pause menu. */
  private flight: GainNode | null = null;
  private readonly bus: Partial<Record<Bus, GainNode>> = {};
  private readonly buffers = new Map<string, AudioBuffer>();
  private worker: Worker | null = null;
  private starting: Promise<void> | null = null;
  private readonly off: (() => void)[] = [];
  private disposed = false;

  private spec: RotorSpec = { ...DEFAULT_ROTOR };
  private mass = 0.68;
  private cells = 6;
  /** Thrust of one rotor over rpm squared without inflow. */
  private kt = 0;
  private ktGuess = 0;
  private ambience: number[] = AMBIENCES.map(() => 0);
  private readonly values = Float32Array.from(ROTOR_PARAMS, (n) => ROTOR_DEFAULTS[n]);
  private readonly out = makeOutside();
  private readonly ears: Ears = { x: 0, y: 1.7, z: 0, vx: 0, vy: 0, vz: 0, rx: 1, ry: 0, rz: 0, height: 1.7 };
  private pilot: { x: number; y: number; z: number; rx: number; rz: number } | null = null;
  private wasOutside = false;
  private onboardMix = 1;
  private beat = 0;
  private now = 0;
  private lastSeen = { x: 0, y: 0, z: 0 };

  private lastHit = -1;
  private lastHitSpeed = 0;
  private lastTick = -1;
  private lastHover = -1;
  private material: SurfaceMaterial = 'default';
  private scrape: { kind: SurfaceSound; src: AudioBufferSourceNode; gain: GainNode; quiet: number } | null = null;
  private wasWet = false;
  private cellAverage = 4.2;
  private nextBeep = 0;
  private lostTimer = -1;
  private voices = 0;
  private lapTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(a: AudioSettings) {
    this.a = a;
    this.ktGuess = this.kt = this.thrustConstant();
    this.listen();
  }

  /** Creates or wakes the audio context. Has to run inside a user gesture once; the class also does that by itself on the first click or key. */
  resume(): void {
    if (this.disposed || typeof AudioContext === 'undefined') return;
    if (!this.ctx) this.starting ??= this.start().catch((e: unknown) => this.failed(e));
    else if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume().catch(refused);
  }
  /** Resolves when all nodes exist (test pages). */
  async ready(): Promise<void> { this.resume(); await this.starting; }
  get context(): AudioContext | null { return this.ctx; }
  /** Output delay of the browser and the sound card in ms, for the statistics page. */
  get latencyMs(): number { return this.ctx ? (this.ctx.baseLatency + (this.ctx.outputLatency || 0)) * 1000 : 0; }

  /** A context that did not come up is thrown away, so that the next gesture starts a new one. */
  private failed(e: unknown): void {
    console.warn('the audio did not start', e);
    this.ctx?.close().catch(refused);
    this.ctx = this.nodes = this.master = this.flight = null;
    this.starting = null;
  }
  private async start(): Promise<void> {
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    const master = (this.master = ctx.createGain()), flight = (this.flight = ctx.createGain());
    for (const b of BUSES) { const g = (this.bus[b] = ctx.createGain()); g.connect(b === 'ui' ? master : flight); }
    flight.connect(master);
    this.levels(0);
    const nodes = await createNodes(ctx);
    if (this.disposed) { ctx.close().catch(refused); return; }
    this.nodes = nodes;
    nodes.motors.connect(this.bus.motors!);
    nodes.wind.connect(this.bus.wind!);
    nodes.ambience.connect(this.bus.ambience!);
    master.connect(nodes.limiter);
    nodes.limiter.connect(ctx.destination);
    nodes.setSpec(this.spec);
    this.sendAmbience();
    this.prerender(ctx);
    if (document.hidden) ctx.suspend().catch(refused);
  }

  private prerender(ctx: AudioContext): void {
    try {
      const w = (this.worker = new Worker(new URL('./sfx-worker.ts', import.meta.url), { type: 'module' }));
      w.onmessage = (e: MessageEvent<{ name: string; left: Float32Array<ArrayBuffer>; right: Float32Array<ArrayBuffer> | null; done?: boolean }>) => {
        const m = e.data;
        if (m.done) { w.terminate(); this.worker = null; } else this.keep(ctx, m.name, m.left, m.right);
      };
      // Sounds are then rendered on first use.
      w.onerror = () => { w.terminate(); this.worker = null; };
      w.postMessage(ctx.sampleRate);
    } catch { this.worker = null; }
  }
  private keep(ctx: BaseAudioContext, name: string, left: Float32Array, right: Float32Array | null): AudioBuffer {
    const b = ctx.createBuffer(right ? 2 : 1, left.length, ctx.sampleRate);
    b.copyToChannel(left as Float32Array<ArrayBuffer>, 0);
    if (right) b.copyToChannel(right as Float32Array<ArrayBuffer>, 1);
    this.buffers.set(name, b);
    return b;
  }

  // ───────────────────────── Settings and scene

  applySettings(a: AudioSettings): void {
    this.a = a;
    this.levels(0.04);
    if (!a.voice_laps) hush();
  }
  private levels(time: number): void {
    const { ctx } = this;
    if (!ctx || !this.master || !this.flight) return;
    const set = (g: GainNode, v: number): void => { if (time > 0) g.gain.setTargetAtTime(v, ctx.currentTime, time); else g.gain.value = v; };
    set(this.master, fader(this.a.master));
    set(this.flight, paused.peek() ? 0 : 1);
    for (const b of BUSES) set(this.bus[b]!, fader(this.a[b]) * TRIM[b] * (b === 'ambience' ? this.duck : 1));
  }
  /** The microphone on the drone hears its own motors, not the birds. */
  private duck = 1;
  private appliedDuck = 1;

  /** Motor and propeller sound of this drone. */
  setDrone(c: DroneConfig): void { this.setParams(toSimParams(c)); }
  /** The same from a parameter block, for the tuning bench. */
  setParams(p: Float32Array): void {
    this.spec = rotorSpec(p);
    this.mass = p[P['veh.mass']];
    this.cells = p[P['batt.cells']];
    this.kt = this.ktGuess = this.thrustConstant();
    this.nodes?.setSpec(this.spec);
  }
  private thrustConstant(): number { return (this.mass * 9.81) / 4 / this.spec.hoverRpm ** 2; }

  /** Ambience of the map (EnvDef.ambience), empty or undefined for silence. */
  setAmbience(ids: readonly AmbienceId[] | undefined): void {
    const list = ids ?? [];
    const g = 1 / Math.sqrt(Math.max(1, list.length * 0.6));
    this.ambience = AMBIENCES.map((id) => (list.includes(id) ? g : 0));
    this.sendAmbience();
  }
  private sendAmbience(): void { this.nodes?.setAmbience(paused.peek() ? AMBIENCES.map(() => 0) : this.ambience); }

  /** Where the pilot stands for the 'pilot' mix. Without it: 2.5 m behind the spot where the drone was first seen. */
  setPilot(pos: Vec3 | null, yawDeg = 0): void {
    if (!pos) { this.pilot = null; return; }
    const y = (yawDeg * Math.PI) / 180;
    this.pilot = { x: pos[0], y: pos[1], z: pos[2], rx: Math.cos(y), rz: -Math.sin(y) };
  }

  // ───────────────────────── Per frame

  /**
   * Call once per rendered frame while the simulation runs. When the calls stop the motors fade out within 0.2 s.
   * @param state simulation state (S from sim/gen)
   * @param listener the camera, or null when there is none (motor bench)
   */
  update(state: Float32Array, listener: AudioListenerLike | null, dt: number): void {
    const v = this.values;
    this.now += dt;
    this.beat = (this.beat + 1) % 65536;
    const x = state[S.px], y = state[S.py], z = state[S.pz];
    const qx = state[S.qx], qy = state[S.qy], qz = state[S.qz], qw = state[S.qw];
    this.lastSeen.x = x; this.lastSeen.y = y; this.lastSeen.z = z;
    this.placeEars(state, listener, dt);
    const upX = 2 * (qx * qy - qw * qz), upY = 1 - 2 * (qx * qx + qz * qz), upZ = 2 * (qy * qz + qw * qx);
    const o = outside(this.out, this.ears, x, y, z, state[S.vx], state[S.vy], state[S.vz], upX, upY, upZ, state[S.agl]);

    const calm = state[S.airspeed] < 2 && state[S.propwash] < 0.1 && state[S.agl] > 0.5;
    for (let i = 0; i < 4; i++) {
      const rpm = Math.abs(state[S.rpm0 + i]), thrust = state[S.thrust0 + i], health = state[S.phealth0 + i];
      v[K.rpm0 + i] = rpm;
      v[K.health0 + i] = health;
      const k = rpm > 0.25 * this.spec.hoverRpm ? thrust / (rpm * rpm) : this.kt;
      v[K.load0 + i] = Math.min(1.8, Math.max(0, k / this.kt));
      // The estimate of the thrust coefficient is replaced by what the simulated prop really does in calm hover.
      if (calm && health > 0.98 && rpm > 0.6 * this.spec.hoverRpm) this.kt = Math.min(this.ktGuess * 1.8, Math.max(this.ktGuess * 0.5, this.kt + (k - this.kt) * Math.min(1, dt * 0.4)));
    }
    const hover = Math.sqrt((this.mass * 9.81) / 4 / this.kt);
    if (Math.abs(hover / this.spec.hoverRpm - 1) > 0.05) { this.spec = { ...this.spec, hoverRpm: hover }; this.ktGuess = this.kt; this.nodes?.setSpec(this.spec); }

    v[K.airspeed] = state[S.airspeed];
    v[K.propwash] = Math.min(1, Math.max(state[S.propwash], state[S.vrs]));
    v[K.onboard] = this.onboardMix;
    v[K.doppler] = this.onboardMix > 0.99 ? 1 : o.doppler;
    v[K.gain] = o.gain; v[K.panL] = o.panL; v[K.panR] = o.panR; v[K.absorb] = o.absorb; v[K.echoDelay] = o.echoDelay; v[K.echoGain] = o.echoGain; v[K.axial] = o.axial;
    v[K.beat] = this.beat;
    this.nodes?.setRotor(v);

    const spin = Math.min(1, (v[0] + v[1] + v[2] + v[3]) / (2 * this.spec.hoverRpm));
    this.duck = 1 - 0.6 * this.onboardMix * spin;
    if (Math.abs(this.duck - this.appliedDuck) > 0.05) { this.appliedDuck = this.duck; this.levels(0.15); }
    this.watchContact(state, dt);
    this.watchBattery(state, dt);
  }

  private placeEars(state: Float32Array, listener: AudioListenerLike | null, dt: number): void {
    const e = this.ears, m = listener?.matrixWorld.elements;
    const x = state[S.px], y = state[S.py], z = state[S.pz], agl = state[S.agl];
    if (!this.pilot) {
      const { qx, qy, qz, qw } = { qx: state[S.qx], qy: state[S.qy], qz: state[S.qz], qw: state[S.qw] };
      const bx = 2 * (qx * qz + qw * qy), bz = 1 - 2 * (qx * qx + qy * qy), n = Math.hypot(bx, bz) || 1;
      this.pilot = { x: x + (bx / n) * 2.5, y: y - Math.min(Math.max(agl, 0), 3) + 1.7, z: z + (bz / n) * 2.5, rx: bz / n, rz: -bx / n };
    }
    const near = !m || Math.hypot(m[12] - x, m[13] - y, m[14] - z) < ONBOARD_RANGE;
    const target = near && this.a.mode === 'onboard' ? 1 : 0;
    const step = dt / 0.12;
    this.onboardMix = target > this.onboardMix ? Math.min(target, this.onboardMix + step) : Math.max(target, this.onboardMix - step);
    if (near || !m) {
      const p = this.pilot;
      e.x = p.x; e.y = p.y; e.z = p.z; e.rx = p.rx; e.ry = 0; e.rz = p.rz;
      e.vx = e.vy = e.vz = 0;
      e.height = 1.7;
      this.wasOutside = false;
      return;
    }
    // Speed of a following camera, for the doppler. A cut to another camera is not a movement.
    const k = 1 / Math.max(dt, 0.001), dx = (m[12] - e.x) * k, dy = (m[13] - e.y) * k, dz = (m[14] - e.z) * k;
    const moved = this.wasOutside && Math.hypot(dx, dy, dz) < 90;
    const a = Math.min(1, dt / 0.06);
    e.vx = moved ? e.vx + (dx - e.vx) * a : 0; e.vy = moved ? e.vy + (dy - e.vy) * a : 0; e.vz = moved ? e.vz + (dz - e.vz) * a : 0;
    e.x = m[12]; e.y = m[13]; e.z = m[14];
    const n = Math.hypot(m[0], m[1], m[2]) || 1;
    e.rx = m[0] / n; e.ry = m[1] / n; e.rz = m[2] / n;
    e.height = Math.max(0.3, m[13] - (y - agl));
    this.wasOutside = true;
  }

  // ───────────────────────── One-shots

  /**
   * Plays a sound of sfx.ts. `pos` places it in the world, without it the sound is in the head (interface).
   * Unknown names are reported once and ignored.
   */
  play(name: SoundName | (string & {}), gain = 1, pos?: Vec3): void { this.shot(name, pos ? 'crash' : 'ui', gain, { pos }); }

  private shot(name: string, bus: Bus, gain: number, o: { rate?: number; pos?: Vec3; delay?: number } = {}): void {
    const { ctx } = this;
    const dest = this.bus[bus];
    // A suspended context would play everything at once when it wakes up.
    if (!ctx || !dest || !this.nodes || ctx.state !== 'running' || gain < 0.003 || this.voices > 28) return;
    let b = this.buffers.get(name);
    if (!b) {
      const r = renderSound(name, ctx.sampleRate);
      if (!r) { console.warn(`unknown sound "${name}"`); this.buffers.set(name, ctx.createBuffer(1, 1, ctx.sampleRate)); return; }
      b = this.keep(ctx, name, r.left, r.right);
    }
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = o.rate ?? 1;
    const g = ctx.createGain();
    let node: AudioNode = src;
    let level = gain;
    if (o.pos && this.onboardMix < 0.5) {
      const e = this.ears, dx = o.pos[0] - e.x, dy = o.pos[1] - e.y, dz = o.pos[2] - e.z, d = Math.max(0.3, Math.hypot(dx, dy, dz));
      level *= Math.min(1.2, distanceGain(d) * 1.6);
      if (d > 12) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = absorption(d); f.Q.value = 0.3; node.connect(f); node = f; }
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, ((dx * e.rx + dy * e.ry + dz * e.rz) / d) * 0.8 * Math.min(1, d / 1.5)));
      node.connect(p);
      node = p;
      // Sound needs its time: a crash on the other side of the field is seen first.
      o.delay = (o.delay ?? 0) + d / 343;
    }
    g.gain.value = level;
    node.connect(g).connect(dest);
    this.voices++;
    src.onended = () => { this.voices--; g.disconnect(); };
    src.start(ctx.currentTime + (o.delay ?? 0));
  }

  private here(): Vec3 { return [this.lastSeen.x, this.lastSeen.y, this.lastSeen.z]; }

  /** @param speed change of velocity in the hit, m/s */
  private hit(speed: number, material: SurfaceMaterial, pos: Vec3): void {
    if (speed < 0.12) return;
    // One crash is a series of contacts within milliseconds: only a clearly harder one may follow at once.
    if (this.now - this.lastHit < 0.05 && speed < this.lastHitSpeed * 1.5) return;
    this.lastHit = this.now;
    this.lastHitSpeed = speed;
    const loud = 1 - Math.exp(-speed / 4.5), heavy = speed > 2.6;
    const kind = SURFACE_SOUND[material], n = Math.floor(Math.random() * 3) as 0 | 1 | 2, half = Math.floor(Math.random() * 2) as SurfaceVariant;
    // Small drones click, big ones thud. A harder hit also excites more of the low end.
    const pitch = Math.pow(0.68 / Math.max(0.02, this.mass), 0.12) * (0.94 + Math.random() * 0.12);
    const soft = kind === 'soil' || kind === 'sand' || kind === 'snow' || kind === 'cloth' || kind === 'foliage';
    this.shot(`hit_${kind}_${half}`, 'crash', 0.1 + 0.95 * loud, { rate: pitch * (1.12 - 0.22 * loud), pos });
    this.shot(heavy ? `body_heavy_${n}` : `body_light_${n}`, 'crash', (soft ? 0.5 : 0.85) * (0.12 + 0.9 * loud), { rate: pitch, pos });
  }

  private watchContact(state: Float32Array, dt: number): void {
    const speed = Math.hypot(state[S.vx], state[S.vy], state[S.vz]);
    const wet = state[S.in_water] > 0.5;
    if (wet && !this.wasWet && speed > 0.4) this.shot('splash', 'crash', Math.min(1, 0.25 + speed / 12), { rate: 1.15 - Math.min(0.35, speed / 40), pos: this.here() });
    this.wasWet = wet;
    const sliding = state[S.in_contact] > 0.5 && speed > 0.35 && !wet;
    const kind = SURFACE_SOUND[this.material];
    const s = this.scrape, { ctx } = this;
    if (!ctx || !this.nodes || ctx.state !== 'running') return;
    if (sliding && s?.kind !== kind) {
      this.endScrape();
      const buffer = this.buffers.get(`scrape_${kind}`);
      if (!buffer) return; // still being rendered
      const src = ctx.createBufferSource(), gain = ctx.createGain();
      src.buffer = buffer;
      src.loop = true;
      gain.gain.value = 0;
      src.connect(gain).connect(this.bus.crash!);
      src.start(0, Math.random());
      this.scrape = { kind, src, gain, quiet: 0 };
    }
    const r = this.scrape;
    if (!r) return;
    const level = sliding ? Math.min(0.75, 0.08 + speed * 0.055) * (this.onboardMix > 0.5 ? 1 : Math.min(1, this.out.gain * 1.5)) : 0;
    r.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.025);
    r.src.playbackRate.setTargetAtTime(0.65 + Math.min(0.9, speed * 0.05), ctx.currentTime, 0.05);
    r.quiet = sliding ? 0 : r.quiet + dt;
    if (r.quiet > 0.6) this.endScrape();
  }
  private endScrape(): void {
    const s = this.scrape;
    if (!s || !this.ctx) return;
    s.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    s.src.stop(this.ctx.currentTime + 0.15);
    s.src.onended = () => s.gain.disconnect();
    this.scrape = null;
  }

  private watchBattery(state: Float32Array, dt: number): void {
    const beep = (name: SoundName, every: number): void => {
      if (this.now < this.nextBeep) return;
      this.nextBeep = this.now + every;
      this.shot(name, 'motors', 0.3, { pos: this.here() });
    };
    if (state[S.armed] > 0.5) {
      this.lostTimer = -1;
      // Sag in a punch must not set it off, so it listens to the average of the last seconds.
      this.cellAverage += (state[S.vbat] / Math.max(1, this.cells) - this.cellAverage) * Math.min(1, dt / 2.5);
      if (this.cellAverage < 3.3 && this.cellAverage > 1) beep('land_now', 1.3);
      else if (this.cellAverage < 3.5 && this.cellAverage > 1) beep('low_battery', 3.5);
      return;
    }
    this.cellAverage = Math.max(this.cellAverage, state[S.vbat] / Math.max(1, this.cells));
    // After a crash the beacon helps to find the quad in the grass.
    if (state[S.crashed] > 0.5) { if (this.lostTimer < 0) this.lostTimer = 0; }
    if (this.lostTimer < 0) return;
    this.lostTimer += dt;
    if (this.lostTimer > 6 && this.lostTimer < 60) beep('lost_model', 2.4);
  }

  // ───────────────────────── Events

  private listen(): void {
    const on = <T extends Parameters<typeof bus.on>[0]>(type: T, fn: Parameters<typeof bus.on<T>>[1]): void => { this.off.push(bus.on(type, fn)); };
    const say = (text: string): void => { if (this.a.voice_laps) speak(text, lang.value, fader(this.a.master) * Math.min(1, 0.4 + this.a.ui)); };
    on('ui:click', () => this.shot('click', 'ui', 0.55));
    on('ui:hover', () => { const t = performance.now(); if (t - this.lastHover > 45) { this.lastHover = t; this.shot('hover', 'ui', 0.4, { rate: 0.97 + Math.random() * 0.06 }); } });
    on('ui:back', () => this.shot('back', 'ui', 0.55));
    on('ui:confirm', () => this.shot('confirm', 'ui', 0.6));
    on('ui:error', () => this.shot('error', 'ui', 0.6));

    on('session:start', () => { this.pilot = null; this.now = 0; this.lastHit = this.lastTick = -1; this.nextBeep = 0; this.lostTimer = -1; this.cellAverage = 4.2; this.wasWet = false; this.duck = this.appliedDuck = 1; this.levels(0.05); this.shot('esc_start', 'motors', 0.16, { delay: 0.5 }); });
    on('session:end', () => { this.endScrape(); this.setAmbience([]); hush(); });
    on('drone:contact', (e) => { this.material = MATERIAL_NAMES[e.material] ?? 'default'; this.hit(e.impulse / this.mass, this.material, e.pos); });
    on('drone:crash', (e) => { if (e.speed > 0) this.hit(Math.max(3, e.speed), this.material, e.pos); });
    on('drone:prop_strike', (e) => { if (this.now - this.lastTick > 0.035) { this.lastTick = this.now; this.shot('prop_tick', 'crash', 0.45 + Math.random() * 0.2, { rate: 0.85 + Math.random() * 0.4, pos: e.pos }); } });
    on('drone:prop_break', (e) => this.shot('prop_break', 'crash', 0.9, { rate: 0.95 + Math.random() * 0.1, pos: e.pos }));
    on('drone:arm', () => this.shot('arm', 'motors', 0.2, { pos: this.here() }));
    on('drone:disarm', () => this.shot('disarm', 'motors', 0.2, { pos: this.here() }));
    on('drone:reset', () => { this.lostTimer = -1; this.wasWet = false; this.endScrape(); this.shot('reset', 'ui', 0.4); });

    on('race:gate', (e) => this.shot(e.delta === undefined ? 'gate' : e.delta <= 0 ? 'gate_fast' : 'gate_slow', 'ui', 0.7 * CUE, { rate: semitones(GATE_SCALE[e.index % GATE_SCALE.length]) }));
    on('race:miss', () => this.shot('miss', 'ui', 0.7 * CUE));
    on('race:countdown', (e) => this.shot(e.n > 0 ? 'countdown' : 'go', 'ui', 0.8 * CUE));
    // The last lap and the finish arrive together: the finish wins.
    on('race:lap', (e) => { this.lapTimer = setTimeout(() => { this.shot(e.best ? 'lap_best' : 'lap', 'ui', 0.75 * CUE); say(lapText(e.lap, e.time, e.best, lang.value)); }, 0); });
    on('race:finish', (e) => { clearTimeout(this.lapTimer); this.shot(`medal_${e.medal ?? 'none'}`, 'ui', 0.75 * CUE, { delay: 0.12 }); say(finishText(e.time, e.best, lang.value)); });
    on('trick', (e) => this.shot('trick', 'ui', 0.55 * CUE, { rate: semitones(Math.min(12, Math.max(0, e.combo - 1) * 2)) }));
    on('lesson:step', (e) => { if (e.done) this.shot('step', 'ui', 0.65 * CUE); });
    on('lesson:done', (e) => this.shot(e.stars > 0 ? 'lesson' : 'fail', 'ui', 0.75 * CUE));
    on('settings', (s) => this.applySettings(s.audio));

    this.off.push(effect(() => { const p = paused.value; this.levels(0.03); this.sendAmbience(); if (p) hush(); }));
    if (typeof window === 'undefined') return;
    const wake = (): void => this.resume();
    for (const t of ['pointerdown', 'keydown', 'touchend'] as const) { window.addEventListener(t, wake, { passive: true, capture: true }); this.off.push(() => window.removeEventListener(t, wake, { capture: true })); }
    const visibility = (): void => {
      if (!this.ctx) return;
      if (!document.hidden) { this.ctx.resume().catch(refused); return; }
      hush();
      // A short fade first, cutting a running sound is audible as a click.
      this.master!.gain.setTargetAtTime(0, this.ctx.currentTime, 0.012);
      setTimeout(() => { if (document.hidden) this.ctx?.suspend().catch(refused); this.levels(0); }, 70);
    };
    document.addEventListener('visibilitychange', visibility);
    this.off.push(() => document.removeEventListener('visibilitychange', visibility));
  }

  dispose(): void {
    this.disposed = true;
    for (const f of this.off.splice(0)) f();
    clearTimeout(this.lapTimer);
    this.worker?.terminate();
    hush();
    this.ctx?.close().catch(refused);
    this.ctx = null;
    this.nodes = null;
  }
}
