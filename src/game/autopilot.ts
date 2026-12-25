// A bot that flies courses with nothing but the four sticks: a geometric attitude and position controller whose output goes through the
// inverse rate curve and the inverse thrust curve of the drone. It works for a 65 mm whoop as well as for a 5 inch racer.
import { Quaternion, Vector3 } from 'three';
import type { CourseDef, ResolvedGate, Sticks, Vec3 } from '../core/types';
import type { ISim } from '../sim/api';
import { P, S } from '../sim/gen';
import { lineAt, nearestOn, planLine, speedProfile, valueAt, type CraftLimits, type LinePath, type LineSpec, type SpeedProfile } from './line';
import { DEG, clamp, ease } from './maths';
import { isCircuit, passCount } from './race';

const G = 9.80665;
/** Feedback across the line: 1/s2 and 1/s. */
const KP = 22;
const KD = 8.5;
/** Feedback along the line, 1/s. */
const SPEED_GAIN = 3.2;
/** Fastest change of the commanded rate, rad/s2. */
const SLEW = 160;
const UP = new Vector3(0, 1, 0);
const TABLE = 48;

/** What the controller has to know about a drone: how sticks turn into rates and thrust. */
export class CraftModel {
  /** deg/s for stick 0..1 in steps of 1 / TABLE, per pilot axis */
  private readonly rates = [new Float32Array(TABLE + 1), new Float32Array(TABLE + 1), new Float32Array(TABLE + 1)];
  /** Specific thrust in m/s2 for the throttle stick, all motors, hovering air. */
  private readonly thrust = new Float32Array(TABLE + 1);
  readonly maxThrust: number;
  readonly maxSpeed: number;
  readonly maxRate: number;
  readonly radius: number;
  /** Body drag at racing tilt, 1/m. */
  private readonly drag: number;
  /** Drag along the thrust axis, 1/m. It hides in the reading of the accelerometer. */
  readonly topDrag: number;
  private readonly sideDrag: number;
  /** Air that passes the discs per m/s, relative to the mass of the craft, 1/m. Ducts turn all of it into their direction. */
  private readonly flow: number;
  private readonly duct: number;
  /** Drag of the open rotors: deceleration = rotorDrag * v * sqrt(thrust) */
  private readonly rotorDrag: number;
  /** Thrust lost per m/s of air through the discs from below, relative to sqrt(static thrust). */
  private readonly unload: number;

  constructor(sim: Pick<ISim, 'rateCurve' | 'throttleCurve' | 'bench' | 'performance'>, params: Float32Array) {
    for (let a = 0; a < 3; a++) {
      let top = 0;
      for (let i = 0; i <= TABLE; i++) this.rates[a][i] = top = Math.max(top, sim.rateCurve(params, a as 0 | 1 | 2, i / TABLE));
    }
    const perf = sim.performance(params);
    const twr = perf.thrust_to_weight > 1.2 ? perf.thrust_to_weight : 6;
    this.maxThrust = twr * G;
    // The shape of the curve comes from the thrust stand, its scale from the measured thrust to weight ratio.
    const bench = new Float32Array(TABLE + 1);
    for (let i = 0; i <= TABLE; i += 4) bench[i] = Math.max(0, sim.bench(params, i / TABLE, true).thrust_g);
    if (!(bench[TABLE] > 0)) for (let i = 0; i <= TABLE; i += 4) bench[i] = (i / TABLE) ** 1.7;
    for (let i = 0; i < TABLE; i += 4) for (let k = 1; k < 4; k++) bench[i + k] = bench[i] + ((bench[i + 4] - bench[i]) * k) / 4;
    for (let i = 0; i <= TABLE; i++) {
      const duty = clamp(sim.throttleCurve(params, i / TABLE), 0, 1) * TABLE;
      const k = Math.min(TABLE - 1, Math.floor(duty));
      this.thrust[i] = ((bench[k] + (bench[k + 1] - bench[k]) * (duty - k)) / bench[TABLE]) * this.maxThrust;
    }
    for (let i = 1; i <= TABLE; i++) this.thrust[i] = Math.max(this.thrust[i], this.thrust[i - 1] + 1e-3);
    this.maxRate = Math.min(this.rates[0][TABLE], this.rates[1][TABLE]);
    this.radius = Math.hypot(params[P['col.half_x']], params[P['col.half_z']]) * 0.8 || 0.12;

    const mass = params[P['veh.mass']];
    if (mass > 0) {
      const disc = Math.PI * params[P['prop.diameter']] ** 2; // four rotors
      this.sideDrag = (0.6125 / mass) * params[P['aero.cda_z']];
      this.topDrag = (0.6125 / mass) * params[P['aero.cda_y']];
      this.drag = (0.6125 / mass) * (0.75 * params[P['aero.cda_y']] + 0.25 * params[P['aero.cda_z']]);
      this.rotorDrag = Math.sqrt((1.225 * disc) / (2 * mass)) * 0.18;
      this.flow = (1.225 * disc) / mass;
      this.duct = params[P['prop.duct']];
      const duct = this.duct > 0.3;
      // A propeller stops pulling somewhat above its pitch speed. The factors come from flights at constant speed in the simulator.
      const pitchSpeed = (sim.bench(params, 1, true).rpm / 60) * params[P['prop.pitch']];
      this.unload = Math.sqrt(this.maxThrust) / Math.max(5, pitchSpeed * (duct ? 1.03 : 1.5));
      // Level flight: thrust carries weight and drag. Bisection for the speed where nothing is left.
      let lo = 2;
      let hi = 120;
      for (let i = 0; i < 24; i++) {
        const v = (lo + hi) / 2;
        const need = this.dragAt(v, this.maxThrust);
        if (this.thrustAt(this.maxThrust, (v * need) / Math.hypot(need, G)) > Math.hypot(need, G)) lo = v; else hi = v;
      }
      this.maxSpeed = lo;
    } else {
      this.maxSpeed = perf.max_speed_ms > 2 ? perf.max_speed_ms : 25;
      this.drag = Math.sqrt(Math.max(1, this.maxThrust ** 2 - G * G)) / this.maxSpeed ** 2;
      this.rotorDrag = this.topDrag = this.sideDrag = this.unload = this.duct = 0;
      this.flow = 1;
    }
  }
  stickForRate(axis: 0 | 1 | 2, dps: number): number { return Math.sign(dps) * invert(this.rates[axis], Math.abs(dps)); }
  /** Stick position for a thrust in m/s2. */
  stickForThrust(a: number): number { return invert(this.thrust, a); }
  /** Static thrust that leaves `a` while the craft moves with `axial` m/s along its thrust axis. */
  staticThrust(a: number, axial: number): number {
    const k = this.unload * Math.max(0, axial);
    return ((k + Math.sqrt(k * k + 4 * Math.max(0, a))) / 2) ** 2;
  }
  /** Thrust that is left of a static thrust at an axial speed. */
  thrustAt(a: number, axial: number): number { return Math.max(0, a - this.unload * Math.max(0, axial) * Math.sqrt(a)); }
  /**
   * Thrust vector that produces the specific force `want` (acceleration + g) at velocity `v`: the rest comes from the air. Its drag depends on the
   * attitude, because rotors and ducts only resist movement across their axis, and there it also carries weight when the craft leans into the wind.
   */
  solveThrust(want: Vector3, v: Vector3, axis: Vector3): Vector3 {
    const speed = v.length();
    let size = want.length();
    if (speed < 0.5 || this.topDrag === 0) return axis.copy(want).normalize();
    for (let i = 0; i < 6; i++) {
      const along = v.dot(axis);
      const across = this.rotorResistance(size, along) + this.sideDrag * speed;
      // axis part: topDrag * speed * along, across the axis: across * (v - along * axis)
      solved.copy(want).addScaledVector(v, across).addScaledVector(axis, along * (this.topDrag * speed - across));
      size = Math.max(1, solved.length());
      axis.lerp(solved.multiplyScalar(1 / size), 0.6).normalize();
    }
    want.copy(axis).multiplyScalar(size);
    return axis;
  }
  /** Resistance of the rotors against movement across their axis, 1/s. */
  private rotorResistance(thrust: number, axial: number): number {
    const open = this.rotorDrag * Math.sqrt(Math.max(0, thrust));
    if (this.duct === 0) return open;
    const half = Math.max(0, axial) / 2;
    return open + this.duct * this.flow * (half + Math.sqrt(half * half + Math.max(0, thrust) / (2 * this.flow)));
  }
  /** Deceleration by the air in level flight at speed v, m/s2, with the lean that belongs to it. */
  dragAt(v: number, thrust: number): number { return v * (this.drag * v + 0.55 * this.rotorResistance(thrust, 0.8 * v)); }
  thrustForStick(u: number): number {
    const x = clamp(u, 0, 1) * TABLE;
    const i = Math.min(TABLE - 1, Math.floor(x));
    return this.thrust[i] + (this.thrust[i + 1] - this.thrust[i]) * (x - i);
  }
  /** @param level 0 careful .. 1 on the limit */
  limits(level: number): CraftLimits {
    const l = clamp(level, 0, 1);
    // Small craft fly through small gates: the same reaction time has to leave less than half the error.
    const size = Math.sqrt(clamp(this.radius / 0.1, 0.4, 1)) * (this.duct > 0.3 ? 0.88 : 1);
    const thrust = Math.max(1.35 * G, G + (this.maxThrust * (0.24 + 0.5 * l) - G) * size);
    const vmax = Math.min(this.maxSpeed * (0.4 + 0.5 * l) * size, 45);
    return {
      thrust, vmax, turn: Math.min(this.maxRate * 0.6 * DEG, (2.6 + 5.2 * l) * size), brake: 0.36 + 0.16 * l, gateCare: 30 + 75 * l,
      drag: this.drag, rotorDrag: 0.55 * this.rotorResistance(0.5 * thrust, 0.6 * vmax),
      full: 0.93 * this.maxThrust, unload: 0.85 * this.unload * Math.sqrt(this.maxThrust),
    };
  }
}
function invert(t: Float32Array, y: number): number {
  if (y <= t[0]) return 0;
  if (y >= t[TABLE]) return 1;
  let lo = 0;
  let hi = TABLE;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= y) lo = m; else hi = m; }
  return (lo + (y - t[lo]) / Math.max(1e-6, t[hi] - t[lo])) / TABLE;
}

const solved = new Vector3();
const q = new Quaternion();
const qi = new Quaternion();
const bodyUp = new Vector3();
const bodyFwd = new Vector3();
const want = new Vector3();
const nose = new Vector3();
const spin = new Vector3();
const tmp = new Vector3();

/** Attitude and thrust controller: takes the wanted acceleration and the wanted direction of the nose, gives stick positions. */
export class StickPilot {
  readonly sticks: Sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
  /** Real thrust relative to the table. Learned in flight: sag, damage, air density and inflow all end up here. */
  gain = 1;
  private lastThrust = 0;
  /** Seconds without a hard rotation. */
  private calm = 0;
  /** Commanded body rates, rad/s. */
  private readonly rate = new Vector3();
  constructor(readonly craft: CraftModel, public stiffness = 12) {}
  reset(): void { this.gain = 1; this.lastThrust = this.calm = 0; this.rate.set(0, 0, 0); const s = this.sticks; s.roll = s.pitch = s.yaw = s.throttle = 0; }

  /**
   * @param force wanted specific force without gravity, i.e. acceleration + g upwards, world frame, m/s2
   * @param heading direction the nose should look, world frame
   * @param ff turn rate of the wanted attitude, world frame, rad/s
   */
  update(dt: number, state: Float32Array, force: Vector3, heading: Vector3, ff?: Vector3): Sticks {
    q.set(state[S.qx], state[S.qy], state[S.qz], state[S.qw]);
    bodyUp.set(0, 1, 0).applyQuaternion(q);
    bodyFwd.set(0, 0, -1).applyQuaternion(q);
    const size = force.length();
    if (size > 1e-3) want.copy(force).multiplyScalar(1 / size); else want.copy(bodyUp);

    // Tilt first: shortest rotation of the thrust axis
    spin.crossVectors(bodyUp, want);
    const sin = spin.length();
    const angle = Math.atan2(sin, bodyUp.dot(want));
    if (sin > 1e-4) spin.multiplyScalar(1 / sin); else spin.copy(bodyFwd); // upside down: roll over
    // Far away the turn is limited so that the craft can stop it again.
    spin.multiplyScalar(angle < 0.6 ? this.stiffness * angle : Math.sqrt(1.2 * this.stiffness * this.stiffness * (angle - 0.3)) );

    // Then the nose, measured around the thrust axis
    nose.copy(heading).addScaledVector(want, -heading.dot(want));
    if (nose.lengthSq() > 0.02) {
      nose.normalize();
      tmp.copy(bodyFwd).addScaledVector(want, -bodyFwd.dot(want));
      if (tmp.lengthSq() > 0.02) {
        tmp.normalize();
        const err = Math.atan2(spinDot(tmp, nose, want), tmp.dot(nose));
        spin.addScaledVector(want, clamp(err * 5, -4.5, 4.5));
      }
    }
    if (ff) spin.add(ff);
    spin.clampLength(0, this.craft.maxRate * 0.9 * DEG);
    this.calm = spin.lengthSq() < 7 ? this.calm + dt : 0;

    // World rate -> body rate -> pilot axes (+ roll right, + nose down, + yaw right)
    spin.applyQuaternion(qi.copy(q).conjugate());
    // Sudden stick movements make the mixer raise all motors for the torque, which throws the craft upwards. Thumbs need time as well.
    const k = tmp.copy(spin).sub(this.rate).length();
    if (k > SLEW * dt) this.rate.addScaledVector(tmp, (SLEW * dt) / k); else this.rate.copy(spin);
    const r = this.rate;
    const s = this.sticks;
    s.roll = this.craft.stickForRate(0, -r.z / DEG);
    s.pitch = this.craft.stickForRate(1, -r.x / DEG);
    s.yaw = this.craft.stickForRate(2, -r.y / DEG);

    const axial = state[S.vx] * bodyUp.x + state[S.vy] * bodyUp.y + state[S.vz] * bodyUp.z;
    // Learn how much thrust really comes out. Not while turning hard, then the mixer adds thrust by itself, and hardly at low thrust,
    // where the drag of the body is larger than what is to be measured.
    const speed = Math.hypot(state[S.vx], state[S.vy], state[S.vz]);
    const measured = state[S.acc_y] * G + this.craft.topDrag * axial * speed;
    const sure = clamp(this.lastThrust / (0.25 * this.craft.maxThrust + 0.5 * G), 0, 1);
    if (this.lastThrust > 2 && measured > 1 && !state[S.in_contact] && this.calm > 0.08) this.gain += (clamp(measured / this.lastThrust, 0.6, 1.5) - this.gain) * ease(dt, 0.35) * sure * sure;
    // While the body is still turning no thrust fits exactly. The height counts three times: what was meant for braking must not lift the craft.
    const flat = bodyUp.x * bodyUp.x + bodyUp.z * bodyUp.z;
    const thrust = Math.max(0, (3 * bodyUp.y * force.y + bodyUp.x * force.x + bodyUp.z * force.z) / (3 * bodyUp.y * bodyUp.y + flat));
    s.throttle = clamp(this.craft.stickForThrust(this.craft.staticThrust(thrust / this.gain, axial)), 0, 1);
    this.lastThrust += (this.craft.thrustAt(this.craft.thrustForStick(s.throttle), axial) - this.lastThrust) * ease(dt, 0.05);
    return s;
  }
}
/** (a x b) . n */
const spinDot = (a: Vector3, b: Vector3, n: Vector3): number => (a.y * b.z - a.z * b.y) * n.x + (a.z * b.x - a.x * b.z) * n.y + (a.x * b.y - a.y * b.x) * n.z;

export interface FlightPlan { line: LinePath; profile: SpeedProfile; limits: CraftLimits; /** distance after which an endless flight jumps back by one lap, 0 = no loop */ loopFrom: number; loopBy: number }

export interface PlanOptions {
  /** 0 careful .. 1 on the limit */
  level?: number;
  start?: { pos: Vector3; dir: Vector3 };
  clear?: LineSpec['clear'];
  /** Fly laps for ever. */
  endless?: boolean;
}

/** Racing line and speed for a course and a drone. Takes some 10 ms. */
export function planCourse(course: Pick<CourseDef, 'kind' | 'laps' | 'gates' | 'line'>, gates: ResolvedGate[], craft: CraftModel, o: PlanOptions = {}): FlightPlan {
  const level = o.level ?? 0.6;
  const limits = craft.limits(level);
  const circuit = isCircuit(course as CourseDef);
  const laps = o.endless && circuit ? 3 : Math.max(1, course.laps);
  const passes = circuit ? passCount({ ...course, laps } as CourseDef) : gates.length;
  const line = planLine({ gates, circuit, passes, start: o.start, via: course.line as Vec3[] | undefined, limits, radius: craft.radius, clear: o.clear, cut: 0.2 + 0.35 * level });
  const profile = speedProfile(line, limits, 0.5, 0);
  const loop = o.endless && circuit;
  const n = gates.length;
  return { line, profile, limits, loopFrom: loop ? line.gateS[2 * n] : 0, loopBy: loop ? line.gateS[2 * n] - line.gateS[n] : 0 };
}

/** The same line at another level: only the speeds are new. The background worker has no walls to plan around, so it gets the line from here. */
export function planAlong(line: LinePath, craft: CraftModel, level: number): FlightPlan {
  const limits = craft.limits(level);
  return { line, profile: speedProfile(line, limits, 0.5, 0), limits, loopFrom: 0, loopBy: 0 };
}

const pos = new Vector3();
const vel = new Vector3();
const ref = new Vector3();
const tan = new Vector3();
const curv = new Vector3();
const force = new Vector3();
const head = new Vector3();
const f0 = new Vector3();
const f1 = new Vector3();
const turn = new Vector3();

export class Autopilot {
  readonly pilot: StickPilot;
  /** Distance flown along the line. */
  s = 0;
  /** Distance from the line in metres, now and the largest value since the start. */
  error = 0;
  worst = 0;
  private readonly lag: number;
  private airborne = false;
  private stalled = 0;
  /** Seconds in the air. */
  private flying = 0;
  private readonly hold = new Vector3();
  private holding = false;
  private readonly bias = new Vector3();
  private readonly axis = new Vector3(0, 1, 0);

  constructor(readonly craft: CraftModel, public plan: FlightPlan | null, params?: Float32Array) {
    // rotating a large craft takes longer, so it looks further ahead
    this.lag = 0.055 + (params ? params[P['rx.latency_ms']] * 1e-3 : 0.007) + clamp(craft.radius - 0.1, 0, 0.3) * 0.15;
    this.pilot = new StickPilot(craft);
  }
  reset(): void { this.s = 0; this.error = this.worst = 0; this.airborne = this.holding = false; this.flying = this.stalled = 0; this.bias.set(0, 0, 0); this.axis.set(0, 1, 0); this.pilot.reset(); }
  get sticks(): Sticks { return this.pilot.sticks; }
  /** End of the line reached. */
  get done(): boolean { return this.holding; }
  /** Joins the line at the closest point, for a start in mid-air. */
  join(state: Float32Array): void {
    if (!this.plan) return;
    this.s = nearestOn(this.plan.line, pos.set(state[S.px], state[S.py], state[S.pz]), 0, this.plan.line.length);
    this.airborne = true;
    this.flying = 1;
    this.holding = false;
  }
  /** Goes on from gate pass `pass` (0 is the first), for a start behind a gate. */
  joinGate(pass: number): void {
    if (!this.plan) return;
    this.s = this.plan.line.gateS[Math.min(pass, this.plan.line.gateS.length - 1)] ?? 0;
    this.airborne = true;
    this.flying = 1;
    this.stalled = 0;
    this.holding = false;
    this.bias.set(0, 0, 0);
    this.pilot.reset();
  }
  /** Stay at a point, nose in the direction of `dir`. */
  hover(at: Vector3, dir: Vector3): void { this.hold.copy(at); head.copy(dir); this.holding = true; }

  update(dt: number, state: Float32Array): Sticks {
    pos.set(state[S.px], state[S.py], state[S.pz]);
    vel.set(state[S.vx], state[S.vy], state[S.vz]);
    const plan = this.plan;
    if (this.holding || !plan) return this.station(dt, state);
    const { line, profile, limits } = plan;

    if (!this.airborne) {
      // Lift off straight up, then tilt: the arms are still touching the ground.
      if (state[S.agl] < this.craft.radius * 0.8 + 0.05 && vel.y < 0.7) {
        lineAt(line.tan, line, 0, head);
        return this.pilot.update(dt, state, force.set(0, Math.min(limits.thrust, 1.7 * G), 0), head);
      }
      this.airborne = true;
    }
    this.flying += dt;
    if (plan.loopFrom && this.s >= plan.loopFrom) this.s -= plan.loopBy;
    const v = vel.length();
    const before = this.s;
    this.s = Math.max(before, nearestOn(line, pos, before - 0.5, before + Math.max(1, v * dt * 3 + 0.02 * v + line.ds * 3)));
    // Pushed off the line by wind or a collision there may be no closer point ahead: then the target moves on by itself and pulls the craft along.
    this.stalled = this.s - before > 0.3 * dt ? 0 : this.stalled + dt;
    if (this.stalled > 0.8) this.s += 2 * dt;
    if (this.s >= line.length - Math.max(0.3, line.ds * 2)) {
      this.hold.copy(lineAt(line.pos, line, line.length, ref));
      this.holding = true;
      return this.station(dt, state);
    }

    lineAt(line.pos, line, this.s, ref);
    lineAt(line.tan, line, this.s, tan);
    const along = vel.dot(tan);
    const lead = Math.max(0, along) * (this.lag + dt * 0.5);
    const ahead = Math.min(line.length, this.s + lead);

    // Feedforward from the line at the speed the craft really has, a little ahead because attitude follows late
    lineAt(line.curv, line, ahead, curv);
    const refSpeed = valueAt(profile.speed, line, this.s + Math.max(0.3, lead * 0.5));
    const v2 = Math.min(along * along, 1.3 * refSpeed * refSpeed + 1);
    force.copy(curv).multiplyScalar(v2);
    lineAt(line.tan, line, ahead, f0);
    // The planned braking belongs to the planned speed. A craft that is already slower needs less of it, or it would stop in front of the corner.
    const share = clamp(along / Math.max(1, refSpeed), 0, 1.25);
    force.addScaledVector(f0, clamp(valueAt(profile.accel, line, ahead) * share + SPEED_GAIN * (refSpeed - along), -0.8 * limits.thrust, 0.9 * limits.thrust));

    // Feedback across the line. The gains scale with what the craft can do.
    ref.sub(pos);
    this.error = ref.length();
    this.worst = Math.max(this.worst, this.error);
    const cross = tmpA.copy(ref).addScaledVector(tan, -ref.dot(tan));
    const slip = tmpB.copy(vel).addScaledVector(tan, -along);
    this.bias.addScaledVector(cross, dt * 3).clampLength(0, 3);
    // Right after lifting off the line is still below the craft, pulling down to it would put the nose into the ground.
    if (this.flying < 1) cross.multiplyScalar(this.flying * this.flying);
    force.addScaledVector(clampLen(cross, 1.6), KP).addScaledVector(clampLen(slip, 5), -KD).add(this.bias);

    force.addScaledVector(UP, G);
    // Turn rate of the thrust direction along the line
    const step = Math.max(line.ds, along * 0.04);
    lineAt(profile.thrust, line, ahead, f0).normalize();
    lineAt(profile.thrust, line, ahead + step, f1).normalize();
    turn.crossVectors(f0, f1).multiplyScalar(Math.max(0, along) / step).clampLength(0, limits.turn * 1.3);
    // Too high: let it fall, but do not turn over for it. Only a line that is flown inverted by plan may do that. The speed profile plans crests
    // with as little lift (0.2 g): with more of it here the craft would sail over every crest and miss the gate behind it.
    if (f0.y > 0.15) force.y = Math.max(force.y, 0.2 * G);
    // What the air does by itself is taken off, at most for the planned speed: a craft that is too fast may well be slowed down by it.
    if (this.craft.topDrag > 0) this.craft.solveThrust(force, tmpA.copy(vel).clampLength(0, refSpeed + 1), this.axis);
    else force.addScaledVector(tan, this.craft.dragAt(Math.min(refSpeed, v), 0));

    const max = this.craft.maxThrust * 0.95;
    if (force.lengthSq() > max * max) force.setLength(max);
    if (this.flying < 1) force.y = Math.max(force.y, 0.7 * G);
    if (force.lengthSq() < 4) force.addScaledVector(UP, 2);

    // Look where the line goes
    lineAt(line.tan, line, this.s + Math.max(0.6, along * 0.35), head);
    if (head.y * head.y > 0.9) { bodyFwd.set(0, 0, -1).applyQuaternion(q.set(state[S.qx], state[S.qy], state[S.qz], state[S.qw])); head.lerp(bodyFwd, 0.8); }
    return this.pilot.update(dt, state, force, head, turn);
  }

  private station(dt: number, state: Float32Array): Sticks {
    ref.copy(this.hold).sub(pos);
    this.error = ref.length();
    force.copy(clampLen(ref, 2)).multiplyScalar(3.5).addScaledVector(vel, -3.2).clampLength(0, 0.7 * this.craft.maxThrust);
    force.y = Math.max(force.y, -0.6 * G);
    force.addScaledVector(UP, G);
    if (head.lengthSq() < 0.1 || Math.abs(head.y) > 0.9) head.set(0, 0, -1).applyQuaternion(q.set(state[S.qx], state[S.qy], state[S.qz], state[S.qw]));
    return this.pilot.update(dt, state, force, head);
  }
}
const tmpA = new Vector3();
const tmpB = new Vector3();
const clampLen = (v: Vector3, m: number): Vector3 => v.clampLength(0, m);
