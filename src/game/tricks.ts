// Trick recognition from attitude and path. The flight is cut into strokes (one continuous rotation about one body axis); strokes that follow each
// other closely form a chain, and the chain is read like a sentence once the craft flies level again. Long manoeuvres (orbits, dives, wall rides,
// inverted flight) have their own small state machines. No allocations while nothing happens.
import type { L10n } from '../core/types';
import { L } from '../core/i18n';
import { clamp, compass, wrap180, type Flight } from './lessons/flight';

export type TrickId =
  | 'roll' | 'front_flip' | 'back_flip' | 'yaw_spin' | 'inverted' | 'inverted_yaw' | 'split_s' | 'immelmann' | 'power_loop' | 'matty_flip' | 'juicy_flick'
  | 'rubiks_cube' | 'stall_turn' | 'trippy_spin' | 'orbit' | 'wall_ride' | 'gap' | 'proximity' | 'dive' | 'freefall' | 'knife_edge';

export interface TrickInfo { name: L10n; points: number; /** lesson that teaches it */ lesson?: string; unit?: L10n }
export const TRICKS: Record<TrickId, TrickInfo> = {
  roll: { name: L('Roll', 'Roll'), points: 100, lesson: 'roll' },
  front_flip: { name: L('Front flip', 'Öne flip'), points: 110, lesson: 'flip' },
  back_flip: { name: L('Back flip', 'Geriye flip'), points: 110, lesson: 'flip' },
  yaw_spin: { name: L('Flat spin', 'Düz yaw spin'), points: 120, lesson: 'yaw-spin' },
  inverted: { name: L('Inverted hang', 'Ters uçuş'), points: 140, lesson: 'inverted', unit: L('s', 'sn') },
  inverted_yaw: { name: L('Inverted yaw spin', 'Ters yaw spin'), points: 320, lesson: 'trippy-spin' },
  split_s: { name: L('Split-S', 'Split-S'), points: 220, lesson: 'split-s' },
  immelmann: { name: L('Immelmann', 'Immelmann'), points: 240, lesson: 'split-s' },
  power_loop: { name: L('Power loop', 'Power loop'), points: 350, lesson: 'power-loop' },
  matty_flip: { name: L('Matty flip', 'Matty flip'), points: 550, lesson: 'matty-flip' },
  juicy_flick: { name: L('Juicy flick', 'Juicy flick'), points: 300, lesson: 'juicy-flick' },
  rubiks_cube: { name: L('Rubik’s cube', 'Rubik küpü'), points: 600, lesson: 'rubiks-cube' },
  stall_turn: { name: L('Stall turn', 'Stall dönüşü'), points: 260, lesson: 'dive-recovery' },
  trippy_spin: { name: L('Trippy spin', 'Trippy spin'), points: 700, lesson: 'trippy-spin' },
  orbit: { name: L('Orbit', 'Orbit'), points: 260, lesson: 'orbit' },
  wall_ride: { name: L('Wall ride', 'Wall ride'), points: 240, lesson: 'wall-ride', unit: L('m', 'm') },
  gap: { name: L('Gap', 'Gap'), points: 200, lesson: 'gap', unit: L('m', 'm') },
  proximity: { name: L('Proximity', 'Yakın geçiş'), points: 80, lesson: 'terrain-follow', unit: L('s', 'sn') },
  dive: { name: L('Dive', 'Dalış'), points: 200, lesson: 'dive-recovery', unit: L('m', 'm') },
  freefall: { name: L('Throttle cut', 'Gaz kesme'), points: 150, lesson: 'throttle-cut', unit: L('m', 'm') },
  knife_edge: { name: L('Knife edge', 'Knife edge'), points: 160, lesson: 'wall-ride', unit: L('s', 'sn') },
};

export interface TrickEvent {
  id: TrickId;
  /** Full turns for flips, rolls and spins, else 1. */
  count: number;
  /** Seconds, metres: see TRICKS[id].unit. 0 when it does not apply. */
  value: number;
  t: number;
  duration: number;
  /** Height lost between the entry and the lowest point, lowest height above the ground. */
  drop: number;
  floor: number;
  /** 0..1: clean rotation, little correction. */
  quality: number;
  /** Rotation past or short of the full turns, deg. */
  over: number;
  /** Where it happened. */
  x: number; y: number; z: number;
}
/** Surface probe: distance along a unit direction or -1, and the vertical part of the surface normal in `ny`. */
export interface Probe { cast(x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number): number; ny: number }

/** A manoeuvre that did not count, for the coach. */
export interface NearMiss { id: TrickId; reason: 'short' | 'over' | 'no_height' | 'no_loop' | 'slow'; deg: number; t: number }

const ON = 85, OFF = 45, R = 0, P = 1, Y = 2;

class Stroke {
  /** `raw` is the angle when the rotation stopped, before the pilot corrected it. */
  axis = 0; sign = 1; ang = 0; raw = 0; h = 0;
  t0 = 0; t1 = 0;
  /** up.y at start and end, lowest in between */
  u0 = 1; u1 = 1; um = 1;
  fy0 = 0; fy1 = 0;
  x0 = 0; y0 = 0; z0 = 0; y1 = 0; lo = 0; hi = 0;
  vx0 = 0; vz0 = 0; course0 = 0; heading0 = 0; heading1 = 0;
  /** Rotation of the flight path, deg, and path length, m */
  turn = 0; len = 0;
  floor = 0; sp0 = 0;
}

export class TrickDetector {
  onTrick: ((e: TrickEvent) => void) | null = null;
  near: NearMiss | null = null;
  private readonly pool = Array.from({ length: 10 }, () => new Stroke());
  private n = 0;
  private active = false;
  private quiet = 0;
  private rival = 0;
  private idle = 0;
  // direction of travel in the last frame
  private dx = 0; private dy = 0; private dz = 0;
  // long manoeuvres
  private invT = 0; private invLong = false; private invFloor = 0; private invY = 0; private invLow = 0; private invGrace = 0;
  private orb = 0; private orbLen = 0; private orbT = 0; private orbBad = 0; private orbFloor = 0;
  private tri = 0; private triLen = 0; private triT = 0; private triBad = 0; private triDone = false;
  private diveTop = 0; private diving = false; private diveT = 0; private diveFloor = 0;
  private cutT = 0; private cutY = 0;
  private knifeT = 0;
  private wallLen = 0; private wallT = 0; private wallBad = 0;
  private gapT = 0; private gapW = 9;
  private proxT = 0; private proxBad = 0;
  private lastCourse = 0;
  /** Compass direction the thrust points to, for the cone of a trippy spin. */
  private lastLean = 0;
  /** Rotation per axis before it was fast enough to count, deg. */
  private readonly lead = new Float32Array(3);
  private cool = 0;
  constructor(private readonly probe: Probe | null = null) {}

  reset(): void {
    this.n = 0; this.active = false; this.quiet = 0; this.rival = 0; this.idle = 0; this.near = null; this.lead.fill(0);
    this.invT = 0; this.orb = 0; this.orbLen = 0; this.orbT = 0; this.tri = 0; this.triLen = 0; this.triT = 0; this.triDone = false; this.diving = false; this.cutT = 0; this.knifeT = 0;
    this.wallLen = 0; this.wallT = 0; this.gapT = 0; this.proxT = 0; this.cool = 0;
  }
  /** True while a rotation or a chain is still open. */
  get busy(): boolean { return this.active || this.n > 0; }

  update(f: Flight): void {
    const dt = f.dt;
    if (dt <= 0) return;
    if (f.crashed || f.contact || !f.armed) {
      // Touching something ends every trick
      if (this.n || this.active || this.diving || this.invT > 0) this.reset();
      this.trackDirection(f);
      return;
    }
    this.strokes(f, dt);
    this.long(f, dt);
    if (this.probe && f.speed > 3.5) this.surfaces(f, dt, this.probe);
    else { this.endWall(f); this.endProx(f); this.gapT = 0; this.gapW = 9; }
    this.trackDirection(f);
  }
  private trackDirection(f: Flight): void {
    const v = f.speed;
    if (v > 1.2) { this.dx = f.vx / v; this.dy = f.vy / v; this.dz = f.vz / v; } else { this.dx = this.dy = this.dz = 0; }
    this.lastCourse = f.course;
  }

  // ───────── strokes

  private begin(f: Flight, axis: number, w: number): void {
    if (this.n >= this.pool.length) { this.finishChain(f); this.n = 0; }
    const s = this.pool[this.n];
    s.axis = axis; s.sign = Math.sign(w); s.ang = this.lead[axis] * w > 0 ? this.lead[axis] : 0; s.h = 0; s.t0 = f.t; s.t1 = f.t; s.u0 = f.uy; s.um = f.uy; s.fy0 = f.fy; s.x0 = f.x; s.y0 = f.y; s.z0 = f.z; s.lo = f.y; s.hi = f.y;
    s.vx0 = f.vx; s.vz0 = f.vz; s.course0 = f.hspeed > 2 ? f.course : f.heading; s.heading0 = f.heading; s.turn = 0; s.len = 0; s.floor = f.agl; s.sp0 = f.speed;
    this.active = true; this.quiet = 0; this.rival = 0;
  }
  private strokes(f: Flight, dt: number): void {
    const wr = f.wr, wp = f.wp, wy = f.wy, ar = Math.abs(wr), ap = Math.abs(wp), ay = Math.abs(wy);
    if (!this.active) {
      this.soft(R, wr, dt); this.soft(P, wp, dt); this.soft(Y, wy, dt);
      const axis = ar >= ap && ar >= ay ? R : ap >= ay ? P : Y, w = axis === R ? wr : axis === P ? wp : wy;
      if (Math.abs(w) > ON) this.begin(f, axis, w);
      else if (this.n) {
        this.idle += dt;
        this.track(this.pool[this.n - 1], f, dt, false);
        // Upside down the pilot may take his time, right side up the sentence is over quickly
        if (this.idle > (f.uy > 0.45 ? 0.35 : 7)) this.finishChain(f);
        return;
      } else return;
    }
    const s = this.pool[this.n], w = s.axis === R ? wr : s.axis === P ? wp : wy;
    s.ang += w * dt;
    this.track(s, f, dt, true);
    const other = s.axis === R ? Math.max(ap, ay) : s.axis === P ? Math.max(ar, ay) : Math.max(ar, ap);
    this.quiet = w * s.sign < OFF ? this.quiet + dt : 0;
    this.rival = other > ON && other > 1.7 * Math.abs(w) ? this.rival + dt : 0;
    if (this.quiet > 0.06 || this.rival > 0.05) this.endStroke(f);
  }
  private soft(axis: number, w: number, dt: number): void {
    const l = this.lead, old = l[axis];
    // Above the threshold the stroke itself begins and takes the lead over
    if (Math.abs(w) <= ON) l[axis] = Math.abs(w) < 12 || old * w < 0 ? 0 : old + w * dt;
  }
  private track(s: Stroke, f: Flight, dt: number, rotating: boolean): void {
    if (rotating) { if (f.uy < s.um) s.um = f.uy; s.t1 = f.t; s.u1 = f.uy; s.fy1 = f.fy; s.y1 = f.y; s.heading1 = f.heading; }
    if (f.y < s.lo) s.lo = f.y;
    if (f.y > s.hi) s.hi = f.y;
    if (f.agl < s.floor) s.floor = f.agl;
    const v = f.speed;
    s.len += v * dt;
    if (v > 1.2 && this.dx * this.dx + this.dy * this.dy + this.dz * this.dz > 0.5) s.turn += Math.acos(clamp((f.vx * this.dx + f.vy * this.dy + f.vz * this.dz) / v, -1, 1)) * 57.29578;
  }
  private endStroke(f: Flight): void {
    const s = this.pool[this.n];
    this.active = false;
    const a = Math.abs(s.ang), h = Math.round(a / 180);
    s.h = h > 0 && Math.abs(a - 180 * h) <= 62 ? h : 0;
    s.raw = s.ang;
    if (a < 100) {
      // A correction. It neither adds to the chain nor ends it.
      if (this.n) { const p = this.pool[this.n - 1]; p.turn += s.turn; p.len += s.len; if (s.lo < p.lo) p.lo = s.lo; if (s.hi > p.hi) p.hi = s.hi; if (s.floor < p.floor) p.floor = s.floor; if (p.axis === s.axis) p.ang += s.ang; }
      this.idle = 0;
      return;
    }
    if (this.n) {
      const p = this.pool[this.n - 1];
      if (p.axis === s.axis && p.sign === s.sign && s.t0 - p.t1 < 0.3) {
        // The pilot paused for a moment: still the same rotation
        p.ang += s.ang; p.raw = p.ang; p.t1 = s.t1; p.u1 = s.u1; p.um = Math.min(p.um, s.um); p.fy1 = s.fy1; p.y1 = s.y1; p.lo = Math.min(p.lo, s.lo); p.hi = Math.max(p.hi, s.hi); p.floor = Math.min(p.floor, s.floor);
        p.turn += s.turn; p.len += s.len; p.heading1 = s.heading1;
        const b = Math.abs(p.ang), k = Math.round(b / 180);
        p.h = k > 0 && Math.abs(b - 180 * k) <= 62 ? k : 0;
        this.idle = 0;
        return;
      }
    }
    this.n++;
    this.idle = 0;
  }

  /** Reads the chain from left to right, the longest matching pattern first. */
  private finishChain(f: Flight): void {
    const q = this.pool, n = this.n;
    this.n = 0; this.idle = 0;
    let i = 0;
    while (i < n) i += this.match(q, i, n, f);
    this.triDone = false;
  }
  private match(q: Stroke[], i: number, n: number, f: Flight): number {
    const a = q[i], b = i + 1 < n ? q[i + 1] : null, c = i + 2 < n ? q[i + 2] : null;
    const rate = (s: Stroke): number => Math.abs(s.ang) / Math.max(0.05, s.t1 - s.t0);
    // Rubik's cube: roll and pitch alternate without a pause, at least four half turns
    if (a.axis !== Y && a.h && b && c) {
      let j = i, halves = 0, prev = -1;
      while (j < n && q[j].axis !== Y && q[j].axis !== prev && q[j].h > 0 && q[j].h < 4 && rate(q[j]) > 260 && (j === i || q[j].t0 - q[j - 1].t1 < 0.45)) { halves += q[j].h; prev = q[j].axis; j++; }
      if (j - i >= 3 && halves >= 4 && q[j - 1].u1 > 0.2) { this.emit('rubiks_cube', q, i, j - 1, f, 1, 0); return j - i; }
    }
    if (b && a.h === 1 && b.h === 1 && b.t0 - a.t1 < 2.6) {
      const lo = Math.min(a.lo, b.lo), hi = Math.max(a.hi, b.hi), reversed = Math.abs(wrap180(b.heading1 - a.course0)) > 100;
      if (a.axis === R && b.axis === P && b.sign < 0 && a.u0 > 0) {
        if (a.y0 - lo > 1.2 && reversed) { this.emit('split_s', q, i, i + 1, f, 1, 0); return 2; }
        this.miss('split_s', 'no_height', a.y0 - lo, f.t);
      }
      if (a.axis === P && a.sign < 0 && b.axis === R && a.u0 > 0) {
        if (hi - a.y0 > 1 && b.y1 > a.y0 - 0.5 && reversed) { this.emit('immelmann', q, i, i + 1, f, 1, 0); return 2; }
      }
      // Onto the back, a look behind, and the same way back
      if (a.axis === P && b.axis === P && a.sign !== b.sign && a.u0 > 0 && b.u1 > 0) { this.emit('juicy_flick', q, i, i + 1, f, 1, b.t0 - a.t1); return 2; }
      if (a.axis === P && b.axis === P && a.sign === b.sign) { this.pitchTurn(q, i, i + 1, f); return 2; }
      if (a.axis === R && b.axis === R) { if (a.sign === b.sign && b.t0 - a.t1 < 0.7) this.emit('roll', q, i, i + 1, f, 1, 0); return 2; }
    }
    if (a.axis === Y && a.h) {
      if (a.fy0 > 0.55 && a.fy1 < -0.35) { this.emit('stall_turn', q, i, i, f, 1, 0); return 1; }
      if (a.um < -0.4 && a.u0 < 0) { if (!this.triDone) this.emit('inverted_yaw', q, i, i, f, Math.max(1, Math.round(a.h / 2)), 0); return 1; }
      if (a.h >= 2 && a.um > 0.35) { this.emit('yaw_spin', q, i, i, f, a.h >> 1, 0); return 1; }
      return 1;
    }
    if (a.h >= 2 && a.um < -0.6) {
      if (a.axis === R) this.emit('roll', q, i, i, f, a.h >> 1, 0); else this.pitchTurn(q, i, i, f);
      return 1;
    }
    const ang = Math.abs(a.ang);
    if (a.axis !== Y && a.um < -0.2 && ang > 190 && ang < 300) this.miss(a.axis === R ? 'roll' : a.sign > 0 ? 'front_flip' : 'back_flip', 'short', 360 - ang, f.t);
    // Too far for one turn and far too short for one and a half
    if (a.axis !== Y && a.um < -0.6 && ang > 420 && ang < 480) this.miss(a.axis === R ? 'roll' : a.sign > 0 ? 'front_flip' : 'back_flip', 'over', ang - 360, f.t);
    return 1;
  }
  /** Full turns about the pitch axis: a flip on the spot, or a loop whose path went around as well. */
  private pitchTurn(q: Stroke[], i: number, j: number, f: Flight): void {
    const a = q[i];
    let ang = 0, turn = 0, len = 0, hi = -1e9, lo = 1e9;
    for (let k = i; k <= j; k++) { ang += Math.abs(q[k].ang); turn += q[k].turn; len += q[k].len; hi = Math.max(hi, q[k].hi); lo = Math.min(lo, q[k].lo); }
    const n = Math.max(1, Math.round(ang / 360));
    if (a.sign < 0) {
      if (turn > 225 && hi - a.y0 > 1.8 && len > 9 && n === 1) this.emit('power_loop', q, i, j, f, 1, hi - a.y0);
      else { if (n === 1 && hi - a.y0 > 1.8 && turn > 120) this.miss('power_loop', 'no_loop', turn, f.t); this.emit('back_flip', q, i, j, f, n, 0); }
    } else {
      const back = a.vx0 * f.vx + a.vz0 * f.vz < 0 && f.hspeed > 1.2 && Math.hypot(a.vx0, a.vz0) > 1.2;
      if (back && a.y0 - lo > 1.3 && turn > 110) this.emit('matty_flip', q, i, j, f, 1, a.y0 - lo);
      else this.emit('front_flip', q, i, j, f, n, 0);
    }
  }
  private miss(id: TrickId, reason: NearMiss['reason'], deg: number, t: number): void { this.near = { id, reason, deg, t }; }
  private emit(id: TrickId, q: Stroke[], i: number, j: number, f: Flight, count: number, value: number): void {
    const a = q[i], b = q[j];
    let lo = 1e9, floor = 1e9, err = 0;
    for (let k = i; k <= j; k++) { lo = Math.min(lo, q[k].lo); floor = Math.min(floor, q[k].floor); err = Math.max(err, Math.abs(Math.abs(q[k].raw) - 180 * q[k].h)); }
    const over = i === j ? Math.abs(a.raw) - 180 * a.h : 0;
    this.fire(id, count, value, f.t, b.t1 - a.t0, Math.max(0, a.y0 - lo), floor, 1 - clamp(err / 62, 0, 1) * 0.55, over, a.x0, a.y0, a.z0);
  }
  private fire(id: TrickId, count: number, value: number, t: number, duration: number, drop: number, floor: number, quality: number, over: number, x: number, y: number, z: number): void {
    this.onTrick?.({ id, count, value, t, duration, drop, floor, quality, over, x, y, z });
  }

  // ───────── long manoeuvres

  /** The way back of a juicy flick has begun: a short hang belongs to it. */
  private get flicking(): boolean {
    const a = this.n ? this.pool[this.n - 1] : null, b = this.active ? this.pool[this.n] : this.n > 1 ? a : null, first = this.active ? a : this.n > 1 ? this.pool[this.n - 2] : null;
    return !!first && !!b && first.axis === P && b.axis === P && first.h === 1 && first.sign !== b.sign;
  }
  private long(f: Flight, dt: number): void {
    const spin = Math.hypot(f.wr, f.wp);
    const turned = f.hspeed > 1.2 ? wrap180(f.course - this.lastCourse) : 0;
    // A jump is a craft that was moved or has just started to move, not a turn
    const dc = Math.abs(turned) < 25 ? turned : 0;
    // Inverted flight
    if (f.uy < -0.72 && spin < 190) {
      if (this.invT === 0) { this.invFloor = f.agl; this.invY = f.y; this.invLow = f.y; }
      this.invT += dt; this.invGrace = 0;
      if (f.agl < this.invFloor) this.invFloor = f.agl;
      if (f.y < this.invLow) this.invLow = f.y;
    } else if (this.invT > 0) {
      this.invGrace += dt;
      if (this.invGrace > 0.15) {
        if (this.invT > 0.6 && !this.triDone && !(this.invT < 1.2 && this.flicking)) this.fire('inverted', 1, this.invT, f.t, this.invT, Math.max(0, this.invY - this.invLow), this.invFloor, 1, 0, f.x, f.y, f.z);
        this.invT = 0;
      }
    }
    // Orbit: nose on the centre, path around it
    const side = Math.abs(f.slip);
    if (f.uy > 0.3 && f.hspeed > 1.8 && side > 45 && side < 135 && dc * -Math.sign(f.slip) >= -0.5) {
      if (this.orbT === 0) this.orbFloor = f.agl;
      this.orb += dc; this.orbLen += f.hspeed * dt; this.orbT += dt; this.orbBad = 0;
      if (f.agl < this.orbFloor) this.orbFloor = f.agl;
      if (Math.abs(this.orb) >= 345) {
        const r = this.orbLen / (Math.abs(this.orb) / 57.29578);
        if (r > 1.2 && r < 60) this.fire('orbit', 1, r, f.t, this.orbT, 0, this.orbFloor, 1, 0, f.x, f.y, f.z);
        this.orb = 0; this.orbLen = 0; this.orbT = 0;
      }
    } else if (this.orbT > 0) { this.orbBad += dt; if (this.orbBad > 0.5) { this.orb = 0; this.orbLen = 0; this.orbT = 0; } }
    // Trippy spin: the same upside down. The thrust draws a cone, so its direction goes around once, whatever the drift does to the path
    const flat = Math.hypot(f.ux, f.uz), lean = flat > 0.3 ? compass(f.ux, f.uz) : this.lastLean, dl = wrap180(lean - this.lastLean);
    this.lastLean = lean;
    if (f.uy < -0.3 && flat > 0.35 && Math.abs(f.wy) > 40) {
      if (Math.abs(dl) < 25) this.tri += dl;
      this.triLen += f.hspeed * dt; this.triT += dt; this.triBad = 0;
      if (Math.abs(this.tri) >= 300) {
        const r = this.triLen / (Math.abs(this.tri) / 57.29578);
        if (r > 0.3 && r < 40) { this.fire('trippy_spin', 1, r, f.t, this.triT, 0, f.agl, 1, 0, f.x, f.y, f.z); this.triDone = true; }
        this.tri = 0; this.triLen = 0; this.triT = 0;
      }
    } else if (this.triT > 0) { this.triBad += dt; if (this.triBad > 0.35) { this.tri = 0; this.triLen = 0; this.triT = 0; } }
    // Dive with a caught exit
    if (!this.diving) {
      if (f.vy > -2) this.diveTop = f.y;
      if (f.vy < -7 && Math.abs(f.fy) > 0.4) { this.diving = true; this.diveT = 0; this.diveFloor = f.agl; }
    } else {
      this.diveT += dt;
      if (f.agl < this.diveFloor) this.diveFloor = f.agl;
      if (f.vy > -2.5) {
        const h = this.diveTop - f.y;
        if (h > 12) this.fire('dive', 1, h, f.t, this.diveT, h, this.diveFloor, 1 - f.propwash * 0.4, 0, f.x, f.y, f.z);
        this.diving = false; this.diveTop = f.y;
      }
    }
    // Throttle off, falling, then caught. Upside down that is the hang from above.
    if (f.throttle < 0.04 && f.vy < -1.5 && f.agl > 1 && f.uy > -0.2) { if (this.cutT === 0) this.cutY = f.y; this.cutT += dt; }
    else if (this.cutT > 0) {
      if (f.throttle > 0.1 || f.vy > 0) {
        const h = this.cutY - f.y;
        if (this.cutT > 0.7 && h > 4 && !this.diving) this.fire('freefall', 1, h, f.t, this.cutT, h, f.agl, 1, 0, f.x, f.y, f.z);
        this.cutT = 0;
      }
    }
    // Knife edge: on the side, straight ahead
    if (Math.abs(f.ry) > 0.86 && f.hspeed > 4.5 && Math.abs(f.wr) < 100 && Math.abs(dc) < 45 * dt) this.knifeT += dt;
    else if (this.knifeT > 0) { if (this.knifeT > 0.6) this.fire('knife_edge', 1, this.knifeT, f.t, this.knifeT, 0, f.agl, 1, 0, f.x, f.y, f.z); this.knifeT = 0; }
  }

  // ───────── surfaces

  private surfaces(f: Flight, dt: number, p: Probe): void {
    if (this.cool > 0) this.cool -= dt;
    const h = Math.max(0.5, f.hspeed), steep = f.hspeed < Math.abs(f.vy);
    // Sideways to the flight direction; in a dive any horizontal direction will do, the wings are the natural one
    let sx = -f.vz / h, sz = f.vx / h;
    if (steep) { const l = Math.hypot(f.rx, f.rz) || 1; sx = f.rx / l; sz = f.rz / l; }
    const right = p.cast(f.x, f.y, f.z, sx, 0, sz, 4), nr = Math.abs(p.ny);
    const left = p.cast(f.x, f.y, f.z, -sx, 0, -sz, 4), nl = Math.abs(p.ny);
    const up = p.cast(f.x, f.y, f.z, 0, 1, 0, 5);
    const down = p.cast(f.x, f.y, f.z, 0, -1, 0, 5);
    const near = Math.min(right < 0 ? 9 : right, left < 0 ? 9 : left);
    // Wall ride: one steep surface at arm's length
    const wall = (right >= 0 && right < 1.6 && nr < 0.45) || (left >= 0 && left < 1.6 && nl < 0.45);
    if (wall && f.hspeed > 4) { this.wallLen += f.hspeed * dt; this.wallT += dt; this.wallBad = 0; }
    else if (this.wallT > 0) { this.wallBad += dt; if (this.wallBad > 0.25) this.endWall(f); }
    // Gap: something on both sides, or a roof close above the ground
    const width = right >= 0 && left >= 0 ? right + left : 9, height = up >= 0 && down >= 0 ? up + down : 9;
    const w = Math.min(width, height * 0.95);
    if (w < 4.2) { this.gapT += dt; if (w < this.gapW) this.gapW = w; }
    else if (this.gapT > 0) {
      if (this.gapT < 1.6 && this.cool <= 0) { this.fire('gap', 1, this.gapW, f.t, this.gapT, 0, f.agl, 1, 0, f.x, f.y, f.z); this.cool = 0.8; }
      this.gapT = 0; this.gapW = 9;
    }
    // Close and fast
    const close = Math.min(near, down < 0 ? 9 : down);
    if (close < 1.1 && f.speed > 8) { this.proxT += dt; this.proxBad = 0; }
    else if (this.proxT > 0) { this.proxBad += dt; if (this.proxBad > 0.4) this.endProx(f); }
  }
  private endWall(f: Flight): void {
    if (this.wallLen > 7) this.fire('wall_ride', 1, this.wallLen, f.t, this.wallT, 0, f.agl, 1, 0, f.x, f.y, f.z);
    this.wallLen = 0; this.wallT = 0; this.wallBad = 0;
  }
  private endProx(f: Flight): void {
    if (this.proxT > 1) this.fire('proximity', 1, this.proxT, f.t, this.proxT, 0, f.agl, 1, 0, f.x, f.y, f.z);
    this.proxT = 0; this.proxBad = 0;
  }
}

/** Points of one trick on its own: size, cleanness and courage. */
export function trickPoints(e: TrickEvent): number {
  const base = TRICKS[e.id].points;
  let k = 1;
  switch (e.id) {
    case 'roll': case 'front_flip': case 'back_flip': case 'yaw_spin': case 'inverted_yaw': k = 1 + 0.8 * (e.count - 1); break;
    case 'inverted': k = clamp(0.4 + e.value * 0.6, 0.5, 4); break;
    case 'dive': k = clamp(e.value / 25, 0.5, 6); break;
    case 'freefall': k = clamp(e.value / 10, 0.5, 4); break;
    case 'wall_ride': k = clamp(e.value / 12, 0.6, 5); break;
    case 'gap': k = clamp(2.4 / Math.max(0.6, e.value), 0.6, 3); break;
    case 'proximity': k = clamp(e.value, 1, 6); break;
    case 'knife_edge': k = clamp(0.4 + e.value * 0.6, 0.6, 3); break;
    case 'juicy_flick': k = clamp(0.8 + e.value * 0.4, 0.8, 1.6); break;
    case 'power_loop': case 'matty_flip': k = clamp(1.2 - Math.abs(e.value - 5) * 0.03, 0.8, 1.2); break;
    default: break;
  }
  // Low is brave: +40 % at 1 m, nothing above 12 m
  const risk = e.id === 'proximity' || e.id === 'gap' ? 1 : 1 + 0.4 * clamp((12 - e.floor) / 11, 0, 1);
  return Math.round((base * k * (0.55 + 0.45 * e.quality) * risk) / 5) * 5;
}

/** Seconds to continue a combo after its first trick. Every further trick shortens the time a little: a long combo has to keep moving. */
const HOLD = 3.4, HOLD_MIN = 2;
export const MAX_MULTIPLIER = 8;
/** Seconds after which a repeated trick is half as stale. */
const FRESH = 35;

/**
 * Points of a freestyle run. Tricks collect in a combo, the combo is multiplied by the number of different tricks in it and banked when the pilot takes a break.
 * Repeating a trick pays less and less and recovers with time; a crash loses the open combo and a part of the banked score.
 */
export class Combo {
  score = 0;
  /** Points of the open combo, not multiplied yet. */
  open = 0;
  /** Tricks in the open combo. */
  chain = 0;
  best = 0;
  crashes = 0;
  private left = 0;
  private length = HOLD;
  private readonly different = new Set<TrickId>();
  readonly flown = new Map<TrickId, { count: number; points: number; stale: number }>();

  get multiplier(): number { return Math.min(MAX_MULTIPLIER, Math.max(1, this.different.size)); }
  /** 0..1 time left to continue. */
  get hold(): number { return this.open > 0 ? Math.max(0, this.left / this.length) : 0; }

  /** @returns the points of this trick before the multiplier */
  add(e: TrickEvent): number {
    let f = this.flown.get(e.id);
    if (!f) this.flown.set(e.id, (f = { count: 0, points: 0, stale: 0 }));
    const points = Math.max(10, Math.round((trickPoints(e) * Math.pow(0.7, f.stale)) / 5) * 5);
    f.count++; f.points += points; f.stale += 1;
    this.open += points;
    this.chain++;
    this.different.add(e.id);
    this.length = Math.max(HOLD_MIN, HOLD - 0.2 * (this.chain - 1));
    this.left = this.length;
    return points;
  }
  /** @param busy a rotation is still going on: the clock waits for it. @returns points banked in this step */
  update(dt: number, busy: boolean): number {
    const k = Math.pow(0.5, dt / FRESH);
    for (const f of this.flown.values()) f.stale *= k;
    if (this.open <= 0 || busy) return 0;
    this.left -= dt;
    return this.left <= 0 ? this.bank() : 0;
  }
  bank(): number {
    const p = this.open * this.multiplier;
    this.score += p;
    if (p > this.best) this.best = p;
    this.open = 0; this.chain = 0; this.different.clear(); this.left = 0;
    return p;
  }
  /** @returns points taken from the banked score */
  crash(): number {
    const lost = Math.min(this.score, Math.max(150, Math.round((this.score * 0.08) / 10) * 10));
    this.score -= lost;
    this.crashes++;
    this.drop();
    return lost;
  }
  /** The run goes on without the open combo. */
  drop(): void { this.open = 0; this.chain = 0; this.different.clear(); this.left = 0; }
  reset(): void { this.drop(); this.score = 0; this.best = 0; this.crashes = 0; this.flown.clear(); }
}

export function isTrickId(id: string): id is TrickId { return id in TRICKS; }

/** Probe backed by the collision world of the simulator. */
export function simProbe(sim: { raycast(o: [number, number, number], d: [number, number, number], max: number): { t: number; normal: readonly number[] } | null }): Probe {
  const o: [number, number, number] = [0, 0, 0], d: [number, number, number] = [0, 0, 0];
  const p: Probe = {
    ny: 0,
    cast(x, y, z, dx, dy, dz, max) {
      o[0] = x; o[1] = y; o[2] = z; d[0] = dx; d[1] = dy; d[2] = dz;
      const h = sim.raycast(o, d, max);
      if (!h) { p.ny = 0; return -1; }
      p.ny = h.normal[1];
      return h.t;
    },
  };
  return p;
}
