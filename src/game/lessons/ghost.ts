// Flies a whole lesson with the autopilot, ahead of time and many times faster than real time. The result is the ghost that shows how it is done,
// and the same function lets the tests prove that every lesson can be completed.
import type { Quat, Vec3 } from '../../core/types';
import { I, S } from '../../sim/gen';
import { stepProgram, type Route } from './demo';
import { LessonRunner, type LessonHost } from './engine';
import { GatesGoal } from './goals';
import { MiniQuad } from './model';
import type { Flight } from './flight';
import { AutoPilot, type AutoPilotOptions, type PilotOut } from './pilot';
import type { GroundFn } from './track';
import type { DemoOp, GateSpec, LessonDef } from './types';

/** x y z qx qy qz qw roll pitch yaw throttle, one row every 1/GHOST_HZ seconds */
export const GHOST_STRIDE = 11, GHOST_HZ = 40;
export interface StepGhost { step: number; n: number; data: Float32Array; duration: number }

export interface Craft {
  readonly state: Float32Array; readonly input: Float32Array;
  step(dt: number): void;
  reset(p: Vec3, q: Quat): void; teleport(p: Vec3, q: Quat, v: Vec3): void;
  blackbox?(seconds: number): Float32Array;
  raycast?(o: Vec3, d: Vec3, max: number): { t: number; normal: Vec3 } | null;
}
export interface DemoOptions {
  /** Obstacles for tricks that need them; the built-in craft flies through everything. */
  raycast?: Craft['raycast'];
  ground?: GroundFn;
  courses?: Record<string, GateSpec[]>; spots?: Vec3[]; spawns?: LessonHost['spawns']; route?: Route;
  craft?: Craft; pilot?: Partial<AutoPilotOptions>;
  setTune?: LessonHost['setTune'];
  /** Gives up after this many simulated seconds. */
  max?: number;
  record?: boolean;
  dt?: number;
  /** Eyes and hands of a person between the flight and the program: what is seen, and what the fingers make of it. */
  human?: { see(f: Flight, dt: number): Flight; move(want: PilotOut, f: Flight, dt: number, op?: DemoOp): PilotOut };
  /** Called after every step, for diagnostics. */
  watch?(runner: LessonRunner, pilot: AutoPilot): void;
}
export interface DemoFlight { runner: LessonRunner; finished: boolean; time: number; ghosts: StepGhost[]; /** what went wrong on the way */ fails: string[] }

export function flyLesson(def: LessonDef, o: DemoOptions = {}): DemoFlight {
  // Start blocks on other maps are tables and roofs: around it, the block is the ground
  const block = def.start.spawn === undefined ? undefined : o.spawns?.[def.start.spawn]?.at;
  const ground: GroundFn | undefined = block ? (x, z) => Math.max(o.ground?.(x, z) ?? 0, Math.hypot(x - block[0], z - block[2]) < 0.6 ? block[1] : -Infinity) : o.ground;
  const quad = o.craft ? null : new MiniQuad({ ground }), craft = o.craft ?? quad!;
  const dt = o.dt ?? 0.01;
  // The model has no freeze, so hold it here
  const hold = { p: [0, 0, 0] as Vec3, q: [0, 0, 0, 1] as Quat };
  const keep = (p: Vec3, q: Quat): void => { for (let i = 0; i < 3; i++) hold.p[i] = p[i]; for (let i = 0; i < 4; i++) hold.q[i] = q[i]; };
  const sim: LessonHost['sim'] = quad ? { state: quad.state, input: quad.input, reset: (p, q) => { keep(p, q); quad.reset(p, q); }, teleport: (p, q, v) => { keep(p, q); quad.teleport(p, q, v); }, ...(o.raycast ? { raycast: o.raycast } : {}) } : craft;
  const pilot = new AutoPilot({ hover: quad ? quad.hoverThrottle : 0.3, ground, ...o.pilot });
  const runner = new LessonRunner(def, { sim, ground, setMode: (m) => { craft.input[I.mode] = m; pilot.mode = m; }, setTune: o.setTune, courses: o.courses, spots: o.spots, spawns: o.spawns }, { silent: true, autoNext: true });
  const ghosts: StepGhost[] = [], fails: string[] = [], max = o.max ?? 60 + def.minutes * 60;
  let rec: number[] = [], recT = 0, epoch = -1, idle = 0, lastFail = false, step = 0, missed = 0, back = false;
  const close = (): void => {
    if (o.record && rec.length > GHOST_STRIDE * 8) { const g: StepGhost = { step, n: rec.length / GHOST_STRIDE, data: Float32Array.from(rec), duration: rec.length / GHOST_STRIDE / GHOST_HZ }; const i = ghosts.findIndex((x) => x.step === step); if (i >= 0) ghosts[i] = g; else ghosts.push(g); }
    rec = [];
  };
  runner.start();
  const f = runner.flight;
  let t = 0;
  for (; t < max && runner.phase !== 'done'; t += dt) {
    // Fresh views every time: the memory of the simulator may have grown
    const inp = craft.input, st = craft.state;
    if (runner.epoch !== epoch) {
      back = false; close(); epoch = runner.epoch; step = runner.index; idle = 0;
      f.update(craft.state, pilot.out, 0);
      if (o.pilot) pilot.configure(o.pilot);
      const air = runner.phase === 'ready' || runner.phase === 'card' || (f.y - (ground?.(f.x, f.z) ?? 0) > 0.3 && !f.contact);
      // In the air the waiting phase arms; on the ground the pilot does it, and takes off unless the demo wants something else
      const hands = ['arm', 'sticks', 'ack'].includes(runner.step.goal.type);
      pilot.run([...(!air && !hands && !f.armed ? [{ do: 'arm' as const }] : []), ...(!air && !hands && runner.step.demo === undefined ? [{ do: 'climb' as const, to: f.y + 2.2 }] : []), ...stepProgram(runner.step, f, o.courses, o.spots, o.route)]);
    }
    // A pilot who missed a gate of a whole track, or was put back behind the last one, takes it from there
    const tour = runner.goal instanceof GatesGoal && runner.goal.tour ? runner.goal : null;
    if (tour && (back || tour.missed > missed)) {
      const at = tour.current.spec.at, d = tour.current.dir, before: Vec3 = [at[0] - d[0] * 9, Math.max(1, at[1] - d[1] * 9), at[2] - d[2] * 9];
      pilot.run([...(back ? [] : [{ do: 'hover' as const, at: before, heading: tour.current.spec.heading, s: 0.2 }]), ...stepProgram(runner.step, f, o.courses, o.spots, o.route, tour.index)]);
    }
    missed = tour?.missed ?? 0; back = false;
    const waiting = runner.phase === 'ready' || runner.phase === 'card', out = waiting ? pilot.out : o.human ? o.human.move(pilot.update(o.human.see(f, dt), dt), f, dt, pilot.op) : pilot.update(f, dt);
    if (pilot.done) { idle += dt; if (idle > 2.5 && runner.phase === 'fly') { idle = 0; pilot.run(stepProgram(runner.step, f, o.courses, o.spots, o.route)); } } else idle = 0;
    // Waiting in the air: arm at zero throttle, then take over
    if (waiting) { out.roll = out.pitch = out.yaw = 0; out.arm = st[S.armed] > 0.5 || t % 0.8 > 0.1; out.throttle = st[S.armed] > 0.5 ? pilot.hoverThrottle : 0; }
    inp[I.roll] = out.roll; inp[I.pitch] = out.pitch; inp[I.yaw] = out.yaw; inp[I.throttle] = out.throttle; inp[I.arm] = out.arm ? 1 : 0;
    craft.step(dt);
    if (quad && inp[I.frozen] > 0.5) quad.teleport(hold.p, hold.q, [0, 0, 0]);
    const phase = runner.update(out, dt);
    if (phase === 'fail') { if (!lastFail) fails.push(`${runner.step.id}:${runner.fail}`); lastFail = true; } else { back = lastFail; lastFail = false; }
    if (o.record && phase === 'fly') { recT += dt; if (recT >= 1 / GHOST_HZ) { recT -= 1 / GHOST_HZ; rec.push(st[S.px], st[S.py], st[S.pz], st[S.qx], st[S.qy], st[S.qz], st[S.qw], out.roll, out.pitch, out.yaw, out.throttle); } }
    o.watch?.(runner, pilot);
  }
  close();
  return { runner, finished: runner.phase === 'done', time: t, ghosts, fails };
}

/** Pose of a ghost at time t; out = x y z qx qy qz qw roll pitch yaw throttle. */
export function sampleGhost(g: StepGhost, t: number, out: Float32Array): void {
  const u = Math.max(0, Math.min(g.n - 1.001, t * GHOST_HZ)), i = Math.floor(u), k = u - i, a = i * GHOST_STRIDE, b = Math.min(g.n - 1, i + 1) * GHOST_STRIDE, d = g.data;
  const sg = d[a + 3] * d[b + 3] + d[a + 4] * d[b + 4] + d[a + 5] * d[b + 5] + d[a + 6] * d[b + 6] < 0 ? -1 : 1;
  for (let j = 0; j < GHOST_STRIDE; j++) out[j] = d[a + j] + (d[b + j] * (j >= 3 && j < 7 ? sg : 1) - d[a + j]) * k;
  const l = Math.hypot(out[3], out[4], out[5], out[6]) || 1;
  for (let j = 3; j < 7; j++) out[j] /= l;
}
