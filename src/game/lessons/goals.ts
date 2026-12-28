// Checks the goal of a step against the flight, once per frame. Every goal knows how far the pilot is, what is wrong right now and where to go next.
import type { L10n, Sticks, Vec3 } from '../../core/types';
import { L } from '../../core/i18n';
import type { TrickEvent } from '../tricks';
import { clamp, compass, headingDir, wrap180, type Flight } from './flight';
import type { Offset } from './diagnose';
import { measureSnap, meanResult, samplesFromLog, type AxisSamples, type LabResult } from './lab';
import { makeTrack, type GroundFn, type Track } from './track';
import type { Bands, GateSpec, Goal, MetricId, Range, StartPose, Zone } from './types';

export type ViolationId = 'low' | 'high' | 'slow' | 'fast' | 'tilt' | 'heading' | 'yaw_rate' | 'zone' | 'slip' | 'throttle' | 'climb' | 'sink' | 'upright' | 'facing' | 'near' | 'far' | 'off_path' | 'wrong_way' | 'direction';
export const VIOLATIONS: Record<ViolationId, L10n> = {
  low: L('Too low', 'Alçaksın'), high: L('Too high', 'Yüksektesin'), slow: L('Too slow', 'Yavaşsın'), fast: L('Too fast', 'Hızlısın'), tilt: L('Too much lean', 'Fazla yatıyorsun'),
  heading: L('Wrong heading', 'Burun yönü yanlış'), yaw_rate: L('Wrong yaw speed', 'Yaw hızı yanlış'), zone: L('Outside the box', 'Kutunun dışındasın'), slip: L('Skidding', 'Kayıyorsun'),
  throttle: L('Check the throttle', 'Gazı kontrol et'), climb: L('Climbing', 'Tırmanıyorsun'), sink: L('Sinking', 'Çöküyorsun'), upright: L('Not upside down yet', 'Henüz ters değilsin'),
  facing: L('Nose off the target', 'Burun hedefte değil'), near: L('Too close', 'Fazla yakınsın'), far: L('Too far away', 'Fazla uzaksın'), off_path: L('Off the line', 'Çizgiden çıktın'),
  wrong_way: L('Wrong way through the gate', 'Kapıdan ters yönde geçtin'), direction: L('Other direction', 'Öbür yöne'),
};
export type FailId = 'crash' | 'bounds' | 'time' | 'floor' | 'ceiling' | 'hard_landing' | 'missed_gate' | 'wrong_way' | 'lost_path' | 'drop' | 'landed' | 'disarmed' | 'too_slow' | 'lost_target';
export const FAILS: Record<FailId, L10n> = {
  crash: L('Crash', 'Çarptın'), bounds: L('You left the training area', 'Eğitim alanından çıktın'), time: L('Out of time', 'Süre doldu'), floor: L('Below the safety height', 'Güvenli irtifanın altına indin'),
  ceiling: L('Too high', 'Fazla yükseldin'), hard_landing: L('Hard landing', 'Sert iniş'), missed_gate: L('You missed a gate', 'Bir kapıyı kaçırdın'), wrong_way: L('Wrong way through the gate', 'Kapıdan ters yönde geçtin'),
  lost_path: L('You lost the line', 'Çizgiyi kaybettin'), drop: L('Too much height lost', 'Fazla irtifa kaybettin'), landed: L('You touched the ground', 'Yere değdin'), disarmed: L('Motors off', 'Motorlar durdu'),
  too_slow: L('Too slow through the gate', 'Kapıdan fazla yavaş geçtin'), lost_target: L('The target got away', 'Hedef uzaklaştı'),
};

/** One bar of the lesson panel: value inside or outside of its band. */
export interface Gauge { id: string; label: L10n; unit: string; value: number; min: number; max: number; ok: boolean }

/** Running sums behind the star criteria. */
export class Metrics {
  private readonly sum: Partial<Record<MetricId, number>> = {};
  private readonly n: Partial<Record<MetricId, number>> = {};
  private readonly peak: Partial<Record<MetricId, number>> = {};
  reset(): void { for (const o of [this.sum, this.n, this.peak]) for (const k of Object.keys(o)) delete (o as Record<string, number>)[k]; }
  /** Mean of everything added, weighted. */
  mean(id: MetricId, v: number, weight = 1): void { this.sum[id] = (this.sum[id] ?? 0) + v * weight; this.n[id] = (this.n[id] ?? 0) + weight; }
  max(id: MetricId, v: number): void { this.peak[id] = Math.max(this.peak[id] ?? -Infinity, v); }
  min(id: MetricId, v: number): void { this.peak[id] = Math.min(this.peak[id] ?? Infinity, v); }
  set(id: MetricId, v: number): void { this.peak[id] = v; }
  get(id: MetricId): number | undefined { const p = this.peak[id]; if (p !== undefined) return p; const n = this.n[id]; return n ? this.sum[id]! / n : undefined; }
  /** Values of a failed try are thrown away. */
  snapshot(): string { return JSON.stringify([this.sum, this.n, this.peak]); }
  restore(s: string): void { this.reset(); const [a, b, c] = JSON.parse(s) as Record<string, number>[]; Object.assign(this.sum, a); Object.assign(this.n, b); Object.assign(this.peak, c); }
}

export interface GoalEnv {
  f: Flight;
  metrics: Metrics;
  ground: GroundFn;
  /** Tolerance factor: 1, more with the assist. */
  slack: number;
  /** The sticks are keys (or keys and mouse): a key says which way, how far it goes depends on the stick speed setting and on Shift. */
  keys?: boolean;
  courses: Record<string, GateSpec[]>;
  spots: Vec3[];
  /** Teleports for the recovery drill. */
  place(at: Vec3, heading: number, nose: number, bank: number, vel: Vec3): void;
  blackbox?(seconds: number): Float32Array;
  /** Called when a sub target is reached. */
  tick(): void;
}

export interface GoalState {
  progress: number;
  done: boolean;
  fail: FailId | null;
  violation: ViolationId | null;
  readonly gauges: Gauge[];
  /** Next point to fly to. */
  target: Vec3 | null;
  /** Index of the current sub target (gate, zone, stick move). */
  index: number;
  count: number;
  /** Text that replaces the hint line while set, e.g. the current stick move. */
  note: L10n | null;
  /** Seconds left or held, for the counter. */
  held: number;
  update(e: GoalEnv, dt: number): void;
  onTrick?(t: TrickEvent, e: GoalEnv): void;
  /** Moving target of the tracking drill. */
  mover?: Vec3;
  lab?: LabResult;
  /** Where a missed opening was passed, and how the drone stands to an opening it is touching. For the advice after a fail. */
  beside?: Offset;
  near?(): Offset | null;
}

const U_M = 'm', U_MS = 'm/s', U_DEG = '°';
const G = {
  alt: L('Height', 'İrtifa'), speed: L('Speed', 'Hız'), tilt: L('Lean', 'Yatış'), heading: L('Heading', 'Yön'), climb: L('Climb rate', 'Dikey hız'), yaw: L('Yaw rate', 'Yaw hızı'),
  thr: L('Throttle', 'Gaz'), slip: L('Skid', 'Kayma'), dist: L('Distance', 'Mesafe'), frame: L('Aim', 'Nişan'), time: L('Time', 'Süre'),
};
const gauge = (id: string, label: L10n, unit: string, r: Range): Gauge => ({ id, label, unit, value: 0, min: r[0], max: r[1], ok: false });

abstract class Base implements GoalState {
  progress = 0; done = false; fail: FailId | null = null; violation: ViolationId | null = null; gauges: Gauge[] = []; target: Vec3 | null = null; index = 0; count = 1; note: L10n | null = null; held = 0;
  abstract update(e: GoalEnv, dt: number): void;
}

/** Evaluates Bands; keeps the gauges in step. */
class BandCheck {
  readonly gauges: Gauge[] = [];
  private readonly g: Partial<Record<keyof Bands, Gauge>> = {};
  constructor(private readonly b: Bands) {
    const add = (k: keyof Bands, g: Gauge): void => { this.g[k] = g; this.gauges.push(g); };
    if (b.alt) add('alt', gauge('alt', G.alt, U_M, b.alt));
    if (b.speed) add('speed', gauge('speed', G.speed, U_MS, b.speed));
    if (b.tilt) add('tilt', gauge('tilt', G.tilt, U_DEG, b.tilt));
    if (b.climb) add('climb', gauge('climb', G.climb, U_MS, b.climb));
    if (b.heading) add('heading', gauge('heading', G.heading, U_DEG, [-b.heading.tol, b.heading.tol]));
    if (b.yaw_rate) add('yaw_rate', gauge('yaw_rate', G.yaw, '°/s', b.yaw_rate));
    if (b.throttle) add('throttle', gauge('throttle', G.thr, '%', [b.throttle[0] * 100, b.throttle[1] * 100]));
    if (b.slip) add('slip', gauge('slip', G.slip, U_DEG, [-b.slip, b.slip]));
    if (b.facing) add('facing', gauge('facing', G.frame, U_DEG, [-b.facing.tol, b.facing.tol]));
  }
  private put(k: keyof Bands, v: number, lo: number, hi: number, slack: number): -1 | 0 | 1 {
    const g = this.g[k]!, mid = (lo + hi) / 2, half = ((hi - lo) / 2) * slack;
    const a = Number.isFinite(mid) ? mid - half : lo, b = Number.isFinite(mid) ? mid + half : hi;
    g.value = v; g.min = a; g.max = b;
    g.ok = v >= a && v <= b;
    return v < a ? -1 : v > b ? 1 : 0;
  }
  /** First violated condition or null. Collects altitude and slip errors on the way. */
  check(e: GoalEnv): ViolationId | null {
    const b = this.b, f = e.f, s = e.slack;
    let bad: ViolationId | null = null;
    const note = (v: ViolationId): void => { bad ??= v; };
    if (b.alt) { const r = this.put('alt', f.agl, b.alt[0], b.alt[1], s); if (r) note(r < 0 ? 'low' : 'high'); }
    if (b.tilt && this.put('tilt', f.tilt, b.tilt[0], b.tilt[1], s) > 0) note('tilt');
    if (b.inverted && f.uy > -0.6) note('upright');
    if (b.speed) { const r = this.put('speed', f.hspeed, b.speed[0], b.speed[1], s); if (r) note(r < 0 ? 'slow' : 'fast'); }
    if (b.climb) { const r = this.put('climb', f.vy, b.climb[0], b.climb[1], s); if (r) note(r < 0 ? 'sink' : 'climb'); }
    if (b.heading && this.put('heading', wrap180(f.heading - b.heading.deg), -b.heading.tol, b.heading.tol, s)) note('heading');
    if (b.yaw_rate && this.put('yaw_rate', Math.abs(f.wy), b.yaw_rate[0], b.yaw_rate[1], s)) note('yaw_rate');
    if (b.throttle && this.put('throttle', f.throttle * 100, b.throttle[0] * 100, b.throttle[1] * 100, 1)) note('throttle');
    if (b.slip && this.put('slip', f.slip, -b.slip, b.slip, s)) note('slip');
    if (b.facing && this.put('facing', f.bearingTo(b.facing.at), -b.facing.tol, b.facing.tol, s)) note('facing');
    return bad;
  }
  /** Mean errors for the stars. */
  measure(e: GoalEnv, dt: number): void {
    const b = this.b, f = e.f;
    if (b.alt && Number.isFinite(b.alt[1] - b.alt[0])) e.metrics.mean('alt_error', Math.abs(f.agl - (b.alt[0] + b.alt[1]) / 2), dt);
    if (f.hspeed > 3) e.metrics.mean('slip', Math.min(90, Math.abs(f.slip)), dt);
  }
}

export const zoneCentre = (z: Zone): Vec3 => (z.shape === 'cylinder' ? [z.at[0], z.at[1] + (z.h[0] + z.h[1]) / 2, z.at[2]] : z.at);
export function inZone(z: Zone, x: number, y: number, zz: number, slack: number): boolean {
  const dx = x - z.at[0], dy = y - z.at[1], dz = zz - z.at[2];
  if (z.shape === 'sphere') return dx * dx + dy * dy + dz * dz <= (z.r * slack) ** 2;
  if (z.shape === 'cylinder') return dx * dx + dz * dz <= (z.r * slack) ** 2 && dy >= z.h[0] && dy <= z.h[1] * slack;
  const [sx, sz] = headingDir(z.heading ?? 0), fwd = dx * sx + dz * sz, right = dx * -sz + dz * sx;
  return Math.abs(right) <= z.half[0] * slack && Math.abs(dy) <= z.half[1] * slack && Math.abs(fwd) <= z.half[2] * slack;
}

class AckGoal extends Base {
  constructor(private readonly after: number) { super(); }
  update(_e: GoalEnv, dt: number): void { if (this.after > 0) { this.held += dt; this.progress = clamp(this.held / this.after, 0, 1); if (this.held >= this.after) this.done = true; } }
}

/**
 * Share of the travel that counts as a move of a key. The slowest keyboard setting brings the stick to 14 % without Shift, and a key has no
 * noise: any clear move to the asked side means the pilot found the right key, which is what the tour is about.
 */
const KEY_MOVE = 0.12;
/** Seconds a key move has to last: a short press that was meant, not a key brushed on the way to another. */
const KEY_HOLD = 0.12;
class SticksGoal extends Base {
  private hold = 0; private half = 0;
  constructor(private readonly moves: { axis: keyof Sticks; to: number; text: L10n }[]) { super(); this.count = moves.length; this.note = moves[0]?.text ?? null; }
  update(e: GoalEnv, dt: number): void {
    const m = this.moves[this.index];
    if (!m) { this.done = true; return; }
    const v = e.f[m.axis], out = v * Math.sign(m.to), ok = m.to === 0 ? Math.abs(v) < 0.06 : out >= (e.keys ? KEY_MOVE : Math.abs(m.to) * 0.9);
    this.hold = ok ? this.hold + dt : 0;
    // Gimbals that were never calibrated may stop short of the end: most of the way, held a little longer, counts as well
    this.half = m.to !== 0 && out > 0.45 ? this.half + dt : 0;
    if (this.hold > (e.keys ? KEY_HOLD : 0.25) || this.half > 0.55) { this.index++; this.hold = this.half = 0; e.tick(); this.note = this.moves[this.index]?.text ?? null; }
    this.progress = this.index / this.moves.length;
    this.done = this.index >= this.moves.length;
  }
}

class ArmGoal extends Base {
  /** Armed already when the step began, e.g. with the switch still on: then the pilot has to do it once by hand. */
  private already: boolean | null = null; private age = 0;
  constructor(private readonly armed: boolean) { super(); }
  update(e: GoalEnv, dt: number): void {
    this.age += dt;
    this.already ??= this.armed && e.f.armed;
    if (this.already && !e.f.armed) { this.already = false; this.note = null; }
    if (this.already) { if (this.age > 0.4) this.note = L('Armed already. Switch it off, then on again.', 'Zaten arm durumda. Kapat, sonra tekrar aç.'); return; }
    this.held = e.f.armed === this.armed ? this.held + dt : 0; this.done = this.held > 0.4; this.progress = this.done ? 1 : 0;
  }
}

class HoldGoal extends Base {
  private readonly bands: BandCheck;
  private out = 0;
  constructor(private readonly g: Extract<Goal, { type: 'hold' }>) {
    super();
    this.bands = new BandCheck(g); this.gauges = this.bands.gauges;
    if (g.zone) this.target = zoneCentre(g.zone);
  }
  update(e: GoalEnv, dt: number): void {
    const f = e.f, g = this.g;
    let bad = this.bands.check(e);
    if (g.zone && !inZone(g.zone, f.x, f.y, f.z, e.slack)) bad = 'zone';
    if (f.agl < 0.15 || !f.armed) bad ??= 'low';
    this.violation = bad;
    if (!bad) {
      this.held += dt; this.out = 0;
      this.bands.measure(e, dt);
      if (this.target) e.metrics.mean('box_error', f.dist(this.target), dt);
    } else {
      // A short slip costs nothing, longer ones drain the counter
      this.out += dt;
      if (this.out > 0.5) this.held = Math.max(0, this.held - dt * 0.6);
    }
    this.progress = clamp(this.held / g.seconds, 0, 1);
    if (this.held >= g.seconds) { this.done = true; e.metrics.mean('accuracy', 100); }
  }
}

class VisitGoal extends Base {
  private readonly bands: BandCheck;
  constructor(private readonly g: Extract<Goal, { type: 'visit' }>) {
    super();
    this.bands = new BandCheck(g); this.gauges = this.bands.gauges; this.count = g.zones.length; this.target = g.zones[0] ? zoneCentre(g.zones[0]) : null;
  }
  update(e: GoalEnv, dt: number): void {
    const f = e.f, z = this.g.zones[this.index], dwell = this.g.dwell ?? 0;
    if (!z) { this.done = true; return; }
    const bad = this.bands.check(e);
    this.violation = bad;
    if (f.agl > 0.3) this.bands.measure(e, dt);
    if (!bad && inZone(z, f.x, f.y, f.z, e.slack)) {
      this.held += dt;
      if (dwell > 0.5) e.metrics.mean('box_error', f.dist(zoneCentre(z)), dt);
      if (this.held >= dwell) {
        this.index++; this.held = 0; e.tick();
        if (this.index >= this.g.zones.length) { this.done = true; this.progress = 1; return; }
        this.target = zoneCentre(this.g.zones[this.index]);
      }
    } else this.held = Math.max(0, this.held - dt);
    this.progress = (this.index + (dwell > 0 ? clamp(this.held / dwell, 0, 1) : 0)) / this.g.zones.length;
  }
}

/** Frame of an opening: direction, right and up. */
export interface GateFrame { spec: GateSpec; dir: Vec3; right: Vec3; up: Vec3 }
export function gateFrame(spec: GateSpec): GateFrame {
  const [hx, hz] = headingDir(spec.heading), p = ((spec.pitch ?? 0) * Math.PI) / 180, c = Math.cos(p), s = Math.sin(p);
  const dir: Vec3 = [hx * c, s, hz * c], right: Vec3 = [-hz, 0, hx];
  // up = right x dir
  return { spec, dir, right, up: [right[1] * dir[2] - right[2] * dir[1], right[2] * dir[0] - right[0] * dir[2], right[0] * dir[1] - right[1] * dir[0]] };
}
export interface GatePass { hit: boolean; dir: 1 | -1; u: number; v: number; near: boolean }
const pass: GatePass = { hit: false, dir: 1, u: 0, v: 0, near: false };
/** Segment against the plane of an opening. u, v are the offsets from the centre in units of the half opening. */
export function crossGate(g: GateFrame, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, slack = 1): GatePass | null {
  const c = g.spec.at, d = g.dir;
  const a = (x0 - c[0]) * d[0] + (y0 - c[1]) * d[1] + (z0 - c[2]) * d[2], b = (x1 - c[0]) * d[0] + (y1 - c[1]) * d[1] + (z1 - c[2]) * d[2];
  if ((a < 0) === (b < 0)) return null;
  const t = a / (a - b), x = x0 + (x1 - x0) * t - c[0], y = y0 + (y1 - y0) * t - c[1], z = z0 + (z1 - z0) * t - c[2];
  const u = (x * g.right[0] + y * g.right[1] + z * g.right[2]) / (g.spec.size[0] / 2), v = (x * g.up[0] + y * g.up[1] + z * g.up[2]) / (g.spec.size[1] / 2);
  const m = 1 + (0.06 / Math.min(g.spec.size[0], g.spec.size[1])) * 2 + (slack - 1);
  const r = g.spec.shape === 'round' ? Math.hypot(u, v) : g.spec.shape === 'flag' ? (Math.abs(u) <= 1 && Math.abs(v) <= 1 ? 0 : 2) : Math.max(Math.abs(u), Math.abs(v));
  pass.hit = r <= m; pass.near = r <= m + 2.2; pass.dir = a < 0 ? 1 : -1; pass.u = u; pass.v = v;
  return pass;
}

export class GatesGoal extends Base {
  readonly frames: GateFrame[];
  readonly times: number[] = [];
  readonly laps: number[] = [];
  /** Centring per gate: offsets of the last pass, for tips and the coach. */
  readonly offsets: { u: number; v: number; speed: number }[] = [];
  beside?: Offset;
  private t = 0; private lapStart = 0; private px = 0; private py = 0; private pz = 0; private primed = false;
  private minSpeed = Infinity;
  private way = 1;
  /** @param tour a whole track: a missed gate can be flown again, and after a crash it goes on from the last gate */
  constructor(gates: GateSpec[], private readonly lapsWanted: number, readonly tour = false) {
    super();
    this.frames = gates.map(gateFrame);
    this.count = gates.length * lapsWanted + (lapsWanted > 1 ? 1 : 0);
    this.target = gates[0]?.at ?? null;
    this.gauges = [gauge('speed', G.speed, U_MS, [0, Infinity])];
  }
  get current(): GateFrame { return this.frames[this.index % this.frames.length]; }
  /** Times a gate of the tour was flown past. */
  missed = 0;
  /** Where the flight goes on after a crash: behind the last gate, looking at the next one. */
  checkpoint(): StartPose | null {
    if (!this.tour || !this.index) return null;
    const last = this.frames[(this.index - 1) % this.frames.length], a = last.spec.at, b = this.current.spec.at, flat = Math.hypot(last.dir[0], last.dir[2]);
    this.primed = false; this.note = null;
    return { at: [a[0], a[1], a[2]], heading: flat > 0.5 ? compass(last.dir[0], last.dir[2]) : compass(b[0] - a[0], b[2] - a[2]), air: true, speed: Math.min(4, Math.min(...last.spec.size) * 1.6) };
  }
  /** In the frame of the gate that is next, or of the one just passed? */
  near(): Offset | null {
    for (const i of [this.index, this.index - 1]) {
      const g = i >= 0 ? this.frames[i % this.frames.length] : undefined;
      if (!g || g.spec.shape === 'flag') continue;
      const c = g.spec.at, x = this.px - c[0], y = this.py - c[1], z = this.pz - c[2], w = g.spec.size[0] / 2, h = g.spec.size[1] / 2;
      const right = (x * g.right[0] + y * g.right[1] + z * g.right[2]) * this.way, up = x * g.up[0] + y * g.up[1] + z * g.up[2];
      if (Math.abs(x * g.dir[0] + y * g.dir[1] + z * g.dir[2]) < 1 && Math.abs(right) < w + 0.9 && Math.abs(up) < h + 0.9 && Math.max(Math.abs(right) / w, Math.abs(up) / h) > 0.45) return { right, up, w, h };
    }
    return null;
  }
  update(e: GoalEnv, dt: number): void {
    const f = e.f;
    if (!this.frames.length) { this.done = true; return; }
    if (!this.primed) { this.px = f.x; this.py = f.y; this.pz = f.z; this.primed = true; return; }
    this.t += dt;
    const g = this.current, min = g.spec.min_speed ?? 0, sp = this.gauges[0];
    sp.value = f.speed; sp.min = min; sp.ok = f.speed >= min / e.slack;
    if (this.index > 0) { if (f.hspeed < this.minSpeed) this.minSpeed = f.hspeed; e.metrics.mean('avg_speed', f.hspeed, dt); }
    const r = crossGate(g, this.px, this.py, this.pz, f.x, f.y, f.z, e.slack);
    this.violation = null;
    if (r && (Math.abs(f.x - this.px) + Math.abs(f.z - this.pz) + Math.abs(f.y - this.py)) < 12) {
      if (r.hit && (r.dir === 1 || g.spec.both)) {
        if (f.speed < min / e.slack) this.fail = 'too_slow';
        else {
          this.offsets.push({ u: r.u, v: r.v, speed: f.speed });
          if (g.spec.shape !== 'flag') e.metrics.mean('centring', clamp(1 - Math.max(Math.abs(r.u), Math.abs(r.v)) * 0.75, 0, 1) * 100);
          this.times.push(this.t);
          this.index++; e.tick(); this.note = null;
          const n = this.frames.length;
          if (this.index % n === 1 || n === 1) {
            if (this.index > 1) { this.laps.push(this.t - this.lapStart); }
            this.lapStart = this.t;
          }
          if (this.index >= this.count) {
            this.done = true;
            e.metrics.set('min_speed', Number.isFinite(this.minSpeed) ? this.minSpeed : 0);
            if (this.laps.length > 1) { const best = Math.min(...this.laps), worst = Math.max(...this.laps); e.metrics.set('spread', ((worst - best) / best) * 100); }
            const split = this.laps.length ? Math.min(...this.laps) : this.t - (this.times[0] ?? 0);
            e.metrics.min('best_split', split);
          } else this.target = this.current.spec.at;
        }
      } else if (this.tour) { if (!r.hit && r.dir === 1 && r.near) { this.missed++; this.note = L('Gate missed. Turn around and fly through it.', 'Kapıyı kaçırdın. Geri dön ve içinden geç.'); } }
      else if (r.hit) { this.violation = 'wrong_way'; this.fail = 'wrong_way'; }
      else if (r.dir === 1 && r.near) { this.fail = 'missed_gate'; const w = g.spec.size[0] / 2, h = g.spec.size[1] / 2; this.beside = { right: r.u * w, up: r.v * h, w, h }; }
    }
    this.way = f.vx * g.dir[0] + f.vy * g.dir[1] + f.vz * g.dir[2] < 0 ? -1 : 1;
    this.px = f.x; this.py = f.y; this.pz = f.z;
    this.progress = this.index / this.count;
  }
}

class PathGoal extends Base {
  private readonly bands: BandCheck;
  readonly track: Track;
  private s = 0; private on = false; private out = 0;
  private readonly q: Vec3 = [0, 0, 0];
  constructor(private readonly g: Extract<Goal, { type: 'path' }>, ground: GroundFn) {
    super();
    this.bands = new BandCheck(g); this.track = makeTrack(g.path, ground);
    this.gauges = [gauge('dist', L('Off the line', 'Çizgiden sapma'), U_M, [0, g.radius]), ...this.bands.gauges];
    this.target = this.track.at(0, [0, 0, 0]);
  }
  update(e: GoalEnv, dt: number): void {
    const f = e.f, t = this.track, d0 = this.gauges[0], R = this.g.radius * e.slack;
    if (!this.on) {
      const d = t.distance(f.x, f.y, f.z, 0);
      d0.value = d; d0.max = R; d0.ok = d < R;
      // Whoever rushes past the start in the wrong direction has not begun yet
      t.tangent(0, this.q);
      if (d < Math.max(2.5, R) && (f.speed < 2.5 || f.vx * this.q[0] + f.vy * this.q[1] + f.vz * this.q[2] > 0)) this.on = true;
      return;
    }
    this.s = Math.max(this.s, t.closest(f.x, f.y, f.z, this.s, 2, 6));
    const d = t.distance(f.x, f.y, f.z, this.s);
    d0.value = d; d0.max = R; d0.ok = d <= R;
    const bad = this.bands.check(e);
    this.violation = d > R ? 'off_path' : bad;
    this.bands.measure(e, dt);
    e.metrics.mean('path_error', d, dt);
    e.metrics.mean('accuracy', this.violation ? 0 : 100, dt);
    this.out = this.violation ? this.out + dt : Math.max(0, this.out - dt * 2);
    if (d > R * 2.6 + 3) { if (this.s < 8) { this.on = false; this.s = 0; this.out = 0; this.violation = null; this.target = t.at(0, this.q); return; } this.fail = 'lost_path'; }
    this.target = t.at(this.s + clamp(f.speed * 0.6, 3, 14), this.q);
    this.progress = clamp(this.s / t.length, 0, 1);
    if (this.s >= t.length - 1.2) this.done = true;
  }
}

class OrbitGoal extends Base {
  private last = NaN; private sum = 0; private readonly q: Vec3 = [0, 0, 0];
  private lastWy = 0;
  constructor(private readonly g: Extract<Goal, { type: 'orbit' }>) {
    super();
    this.target = g.at;
    this.gauges = [gauge('dist', G.dist, U_M, g.radius)];
    if (g.alt) this.gauges.push(gauge('alt', G.alt, U_M, g.alt));
    if (g.facing) this.gauges.push(gauge('facing', G.frame, U_DEG, [-g.facing, g.facing]));
  }
  update(e: GoalEnv, dt: number): void {
    const f = e.f, g = this.g, s = e.slack, dx = f.x - g.at[0], dz = f.z - g.at[2], r = Math.hypot(dx, dz), a = compass(dx, dz);
    const mid = (g.radius[0] + g.radius[1]) / 2, half = ((g.radius[1] - g.radius[0]) / 2) * s;
    let bad: ViolationId | null = null;
    const gr = this.gauges[0]; gr.value = r; gr.min = mid - half; gr.max = mid + half; gr.ok = Math.abs(r - mid) <= half;
    if (!gr.ok) bad = r < mid ? 'near' : 'far';
    let i = 1;
    if (g.alt) { const ga = this.gauges[i++], m = (g.alt[0] + g.alt[1]) / 2, h = ((g.alt[1] - g.alt[0]) / 2) * s; ga.value = f.y; ga.min = m - h; ga.max = m + h; ga.ok = Math.abs(f.y - m) <= h; if (!ga.ok) bad ??= f.y < m ? 'low' : 'high'; }
    if (g.facing) { const gf = this.gauges[i++], b = f.bearingTo(g.at); gf.value = b; gf.min = -g.facing * s; gf.max = g.facing * s; gf.ok = Math.abs(b) <= g.facing * s; if (!gf.ok) bad ??= 'facing'; }
    if (g.inverted && f.uy > -0.2) bad ??= 'upright';
    const d = Number.isNaN(this.last) ? 0 : wrap180(a - this.last);
    this.last = a;
    // Clockwise seen from above has the centre on the right
    if (!bad && (g.dir === undefined || (g.dir === 'right') === d >= 0 || Math.abs(d) < 0.02)) {
      this.sum += g.dir ? Math.abs(d) : d;
      e.metrics.mean('path_error', Math.abs(r - mid), dt);
      if (g.facing) e.metrics.mean('frame_error', Math.abs(f.bearingTo(g.at)), dt);
      if (g.alt) e.metrics.mean('alt_error', Math.abs(f.y - (g.alt[0] + g.alt[1]) / 2), dt);
      if (dt > 0) e.metrics.mean('yaw_jerk', Math.abs(f.spy - this.lastWy) / dt, dt);
      e.metrics.mean('accuracy', 100, dt);
    } else if (Math.abs(this.sum) > 20) e.metrics.mean('accuracy', 0, dt);
    this.lastWy = f.spy;
    this.violation = bad;
    this.progress = clamp(Math.abs(this.sum) / g.degrees, 0, 1);
    if (Math.abs(this.sum) >= g.degrees) this.done = true;
    if (r > g.radius[1] * 3 + 10) this.fail = 'lost_path';
  }
}

class TrickGoal extends Base {
  constructor(private readonly g: Extract<Goal, { type: 'trick' }>) { super(); this.count = g.count ?? 1; this.target = g.near?.at ?? null; }
  update(e: GoalEnv): void { if (this.g.floor !== undefined && e.f.agl < this.g.floor / e.slack && e.f.uy < 0.3) this.fail = 'floor'; }
  onTrick(t: TrickEvent, e: GoalEnv): void {
    const g = this.g;
    if (!g.any.includes(t.id)) return;
    if (g.near && Math.hypot(t.x - g.near.at[0], t.z - g.near.at[2]) > g.near.r * e.slack) { this.violation = 'far'; return; }
    e.metrics.mean('drop', t.drop);
    if (g.max_drop !== undefined && t.drop > g.max_drop * e.slack) { this.fail = 'drop'; return; }
    if (g.min_height !== undefined && t.value < g.min_height / e.slack) { this.violation = 'low'; return; }
    e.metrics.mean('over_rotation', Math.abs(t.over));
    this.index += Math.max(1, t.count); e.tick();
    this.progress = clamp(this.index / this.count, 0, 1);
    if (this.index >= this.count) this.done = true;
  }
}

class RecoverGoal extends Base {
  private phase: 'place' | 'fly' = 'place';
  private wait = 0; private t = 0; private calm = 0; private y0 = 0;
  constructor(private readonly g: Extract<Goal, { type: 'recover' }>) { super(); this.count = g.cases.length; }
  update(e: GoalEnv, dt: number): void {
    const c = this.g.cases[this.index], f = e.f;
    this.wait += dt;
    if (this.phase === 'place') {
      if (this.wait < 0.7) return;
      e.place(this.g.at, 0, c.pitch, c.roll, c.vel);
      this.phase = 'fly'; this.t = 0; this.calm = 0; this.wait = 0; this.y0 = this.g.at[1];
      return;
    }
    this.t += dt;
    const ok = f.tilt < 22 * e.slack && f.vy > -1.2 && f.hspeed < 9 && this.t > 0.25;
    this.calm = ok ? this.calm + dt : 0;
    this.violation = f.tilt > 22 ? 'tilt' : f.vy < -1.2 ? 'sink' : null;
    if (f.agl < this.g.floor) { this.fail = 'floor'; return; }
    if (this.t > this.g.within * e.slack) { this.fail = 'time'; return; }
    if (this.calm > 0.5) {
      e.metrics.mean('recovery', this.t - 0.5); e.metrics.mean('drop', Math.max(0, this.y0 - f.y));
      this.index++; e.tick(); this.phase = 'place'; this.wait = 0;
      if (this.index >= this.g.cases.length) this.done = true;
    }
    this.progress = this.index / this.g.cases.length;
  }
}

class LandGoal extends Base {
  private sink = 0; private down = 0; private flew = false; private touched = false; private begun = false;
  constructor(private readonly g: Extract<Goal, { type: 'land' }>) {
    super();
    this.target = [g.at[0], g.at[1] + (g.h ?? 0), g.at[2]];
    this.gauges = [gauge('dist', G.dist, U_M, [0, g.r]), gauge('climb', L('Sink rate', 'Çöküş hızı'), U_MS, [0, g.max_touch])];
  }
  update(e: GoalEnv, dt: number): void {
    const f = e.f, g = this.g, d = Math.hypot(f.x - g.at[0], f.z - g.at[2]);
    const [gd, gs] = this.gauges;
    gd.value = d; gd.max = g.r * e.slack; gd.ok = d <= gd.max;
    gs.value = Math.max(0, -f.vy); gs.max = g.max_touch * e.slack; gs.ok = gs.value <= gs.max;
    // Who sinks onto the pad while the step before is still being praised has landed. Nobody has to take off again for that.
    if (!this.begun) { this.begun = true; this.flew = f.armed && d <= gd.max; }
    if (!this.flew) { if (f.agl > 0.4 && !f.contact) this.flew = true; else return; }
    if (!f.contact) { this.sink = this.sink * 0.8 + Math.max(0, -f.vy) * 0.2; this.sink = Math.max(this.sink, -f.vy * 0.9); this.down = 0; this.touched = false; return; }
    if (!this.touched) {
      this.touched = true;
      const onTop = f.y > g.at[1] + (g.h ?? 0) - 0.4;
      if (this.sink > gs.max * 1.8) { this.fail = 'hard_landing'; e.metrics.max('touch', this.sink); return; }
      if (d > gd.max || !onTop) { this.fail = 'landed'; return; }
      e.metrics.max('touch', this.sink); e.metrics.mean('pad', d);
    }
    this.down += dt;
    this.progress = clamp(this.down / 0.6, 0, g.disarm && f.armed ? 0.8 : 1);
    if (this.down > 0.6 && f.speed < 0.3 && (!g.disarm || !f.armed)) this.done = true;
    else this.note = g.disarm && this.down > 0.6 ? L('Now disarm', 'Şimdi disarm et') : null;
  }
}

class TrackGoal extends Base {
  readonly mover: Vec3 = [0, 0, 0];
  private readonly track: Track; private s = 0; private lost = 0;
  constructor(private readonly g: Extract<Goal, { type: 'track' }>, ground: GroundFn) {
    super();
    this.track = makeTrack(g.path, ground); this.track.at(0, this.mover); this.target = this.mover;
    this.gauges = [gauge('dist', G.dist, U_M, g.dist), gauge('facing', G.frame, U_DEG, [-g.frame, g.frame])];
  }
  update(e: GoalEnv, dt: number): void {
    const f = e.f, g = this.g, d = f.dist(this.mover), b = f.bearingTo(this.mover), [gd, gf] = this.gauges;
    // The target waits until the pilot has arrived
    if (this.s > 0 || d < g.dist[1]) this.s += g.speed * dt * clamp(this.s / 6 + 0.25, 0, 1);
    this.track.at(this.track.closed ? this.s : this.s % this.track.length, this.mover);
    const mid = (g.dist[0] + g.dist[1]) / 2, half = ((g.dist[1] - g.dist[0]) / 2) * e.slack;
    gd.value = d; gd.min = mid - half; gd.max = mid + half; gd.ok = Math.abs(d - mid) <= half;
    gf.value = b; gf.min = -g.frame * e.slack; gf.max = g.frame * e.slack; gf.ok = Math.abs(b) <= gf.max;
    this.violation = !gd.ok ? (d < mid ? 'near' : 'far') : !gf.ok ? 'facing' : null;
    if (!this.violation) { this.held += dt; this.lost = 0; e.metrics.mean('frame_error', Math.abs(b), dt); e.metrics.mean('accuracy', 100, dt); }
    else if (this.held > 0) { this.lost += dt; e.metrics.mean('accuracy', 0, dt); if (this.lost > 9) this.fail = 'lost_target'; }
    this.progress = clamp(this.held / g.seconds, 0, 1);
    if (this.held >= g.seconds) this.done = true;
  }
}

class FreefallGoal extends Base {
  private off = 0; private y0 = 0; private low = Infinity; private ready = false;
  constructor(private readonly g: Extract<Goal, { type: 'freefall' }>) {
    super();
    this.gauges = [gauge('alt', G.alt, U_M, [g.catch_above, Infinity]), gauge('throttle', G.thr, '%', [0, 4])];
    this.note = L('Climb to the start height', 'Başlangıç irtifasına çık');
  }
  update(e: GoalEnv, dt: number): void {
    const f = e.f, g = this.g;
    this.gauges[0].value = f.agl; this.gauges[0].ok = f.agl >= g.catch_above; this.gauges[1].value = f.throttle * 100; this.gauges[1].ok = f.throttle <= 0.04;
    if (!this.ready) { if (f.agl >= g.from) { this.ready = true; this.note = L('Cut the throttle', 'Gazı kes'); e.tick(); } this.progress = clamp((f.agl / g.from) * 0.3, 0, 0.3); return; }
    if (f.throttle <= 0.04 && this.off < g.seconds) {
      if (this.off === 0) this.y0 = f.y;
      this.off += dt;
      this.progress = 0.3 + clamp(this.off / g.seconds, 0, 1) * 0.4;
      if (this.off >= g.seconds) { this.note = L('Catch it', 'Yakala'); e.tick(); }
    } else if (this.off < g.seconds) { if (this.off > 0) this.off = 0; }
    else {
      this.low = Math.min(this.low, f.agl);
      if (this.low < g.catch_above / e.slack) { this.fail = 'floor'; return; }
      if (f.vy > -0.5 && f.tilt < 25) { e.metrics.mean('drop', this.y0 - f.y); e.metrics.mean('propwash', f.propwash * 100); this.done = true; this.progress = 1; }
    }
  }
}

/** Sharp stick moves on one axis; the answer of the gyro is measured from the blackbox. */
class SnapsGoal extends Base {
  lab: LabResult | undefined;
  private readonly results: LabResult[] = [];
  private armed = false; private since = 0;
  private readonly ring: AxisSamples = { n: 0, t: new Float32Array(720), sp: new Float32Array(720), gyro: new Float32Array(720) };
  constructor(private readonly g: Extract<Goal, { type: 'snaps' }>) {
    super();
    this.count = g.count;
    this.gauges = [gauge('rate', L('Rotation speed', 'Dönüş hızı'), '°/s', [g.rate, Infinity])];
  }
  update(e: GoalEnv, dt: number): void {
    const f = e.f, ax = this.g.axis, sp = ax === 'roll' ? f.spr : ax === 'pitch' ? f.spp : f.spy, gy = ax === 'roll' ? f.gyr : ax === 'pitch' ? f.gyp : f.gyy, r = this.ring;
    if (r.n >= r.t.length) { const h = r.t.length >> 1; r.t.copyWithin(0, h); r.sp.copyWithin(0, h); r.gyro.copyWithin(0, h); r.n -= h; }
    r.t[r.n] = f.t; r.sp[r.n] = sp; r.gyro[r.n] = gy; r.n++;
    this.gauges[0].value = Math.abs(sp); this.gauges[0].ok = Math.abs(sp) >= this.g.rate;
    if (Math.abs(sp) >= this.g.rate) { this.armed = true; this.since = 0; }
    else if (this.armed && Math.abs(sp) < this.g.rate * 0.12) {
      this.since += dt;
      if (this.since > 0.3) {
        this.armed = false;
        const axis = ax === 'roll' ? 0 : ax === 'pitch' ? 1 : 2, log = e.blackbox?.(2.2);
        const m = (log && log.length ? measureSnap(samplesFromLog(log, axis), this.g.rate) : null) ?? measureSnap(r, this.g.rate);
        if (m) { this.results.push(m); this.lab = meanResult(this.results); this.index++; e.tick(); }
      }
    }
    this.progress = this.index / this.count;
    this.done = this.index >= this.count;
  }
}

/** Throttle punches: how far does the nose wander? */
class PunchGoal extends Base {
  lab: LabResult | undefined;
  private t = 0; private on = false; private err = 0; private n = 0; private peak = 0;
  constructor(count: number) { super(); this.count = count; this.gauges = [gauge('throttle', G.thr, '%', [85, 100])]; }
  update(e: GoalEnv, dt: number): void {
    const f = e.f;
    this.gauges[0].value = f.throttle * 100; this.gauges[0].ok = f.throttle >= 0.85;
    if (!this.on && f.throttle >= 0.85) { this.on = true; this.t = 0; this.err = 0; this.n = 0; this.peak = 0; }
    if (this.on) {
      this.t += dt;
      const d = Math.abs(f.gyp - f.spp); this.err += d * d; this.n++; this.peak = Math.max(this.peak, d);
      if (this.t > 0.9 && f.throttle < 0.6) {
        const error = Math.sqrt(this.err / Math.max(1, this.n));
        const old = this.lab, k = this.index;
        this.lab = { delay: 0, overshoot: 0, bounce: ((old?.bounce ?? 0) * k + this.peak) / (k + 1), error: ((old?.error ?? 0) * k + error) / (k + 1), noise: 0, trace: old?.trace ?? { sp: new Float32Array(1), gyro: new Float32Array(1), span: 1 } };
        this.on = false; this.index++; e.tick();
      }
    }
    this.progress = this.index / this.count; this.done = this.index >= this.count;
  }
}

/** Drops into the own wake, or beside it: shake of the gyro while catching. */
class PropwashGoal extends Base {
  lab: LabResult | undefined;
  private falling = false; private err = 0; private n = 0; private t = 0;
  constructor(private readonly drops: number, private readonly from: number) { super(); this.count = drops; this.gauges = [gauge('alt', G.alt, U_M, [from, Infinity])]; }
  update(e: GoalEnv, dt: number): void {
    const f = e.f;
    this.gauges[0].value = f.agl; this.gauges[0].ok = this.falling || f.agl >= this.from;
    if (!this.falling) { if (f.agl > this.from * 0.6 && f.vy < -5) { this.falling = true; this.err = 0; this.n = 0; this.t = 0; } }
    else {
      if (f.throttle > 0.15) { this.t += dt; const a = f.gyr - f.spr, b = f.gyp - f.spp; this.err += a * a + b * b; this.n++; e.metrics.mean('propwash', f.propwash * 100, dt); }
      if (f.vy > -0.8 && this.t > 0.15) {
        const error = Math.sqrt(this.err / Math.max(1, this.n)), old = this.lab, k = this.index;
        this.lab = { delay: 0, overshoot: 0, bounce: 0, noise: 0, error: ((old?.error ?? 0) * k + error) / (k + 1), trace: { sp: new Float32Array(1), gyro: new Float32Array(1), span: 1 } };
        this.falling = false; this.index++; e.tick();
      }
    }
    this.progress = this.index / this.count; this.done = this.index >= this.count;
  }
}

export function makeGoal(g: Goal, e: GoalEnv): GoalState {
  switch (g.type) {
    case 'ack': return new AckGoal(g.after ?? 0);
    case 'sticks': return new SticksGoal(g.moves);
    case 'arm': return new ArmGoal(g.armed);
    case 'hold': return new HoldGoal(g);
    case 'visit': return new VisitGoal(g);
    case 'gates': return new GatesGoal(g.gates, g.laps ?? 1, g.gates.length * (g.laps ?? 1) > 6);
    case 'course': return new GatesGoal(e.courses[g.course] ?? [], g.laps ?? 1, true);
    case 'spots': return new VisitGoal({ type: 'visit', zones: g.spots.filter((i) => e.spots[i]).map((i) => ({ shape: 'sphere', at: e.spots[i], r: g.r })) });
    case 'path': return new PathGoal(g, e.ground);
    case 'orbit': return new OrbitGoal(g);
    case 'trick': return new TrickGoal(g);
    case 'recover': return new RecoverGoal(g);
    case 'land': return new LandGoal(g);
    case 'track': return new TrackGoal(g, e.ground);
    case 'freefall': return new FreefallGoal(g);
    case 'snaps': return new SnapsGoal(g);
    case 'punch': return new PunchGoal(g.count);
    case 'propwash': return new PropwashGoal(g.drops, g.from);
  }
}
