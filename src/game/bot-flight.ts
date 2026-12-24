// Flies a whole race with the bot faster than real time: author ghosts, medal calibration, tests.
import { Quaternion, Vector3 } from 'three';
import type { CourseDef, DroneConfig, Recording, ResolvedGate } from '../core/types';
import type { ISim } from '../sim/api';
import { I, S } from '../sim/gen';
import { Autopilot, CraftModel, planCourse, type FlightPlan, type PlanOptions } from './autopilot';
import { Race } from './race';
import { Recorder } from './recording';

export type BotSim = Pick<ISim, 'state' | 'input' | 'reset' | 'step'>;
export interface BotRunOptions extends PlanOptions {
  spawn: { pos: Vector3; quat: Quaternion };
  drone: DroneConfig;
  map: string;
  dt?: number;
  /** Give up after this many seconds. */
  timeout?: number;
  plan?: FlightPlan;
}
export interface BotRun {
  finished: boolean; crashed: boolean;
  time: number; laps: number[]; splits: number[];
  /** Largest distance from the line, metres. */
  deviation: number;
  topSpeed: number;
  misses: number;
  planned: number;
  /** Clear way all along the line. */
  blocked: boolean;
  recording: Recording;
}

export function spawnDir(quat: Quaternion): Vector3 { return new Vector3(0, 0, -1).applyQuaternion(quat); }

export function flyCourse(sim: BotSim, params: Float32Array, craft: CraftModel, course: CourseDef, gates: ResolvedGate[], o: BotRunOptions): BotRun {
  const dt = o.dt ?? 1 / 100;
  const plan = o.plan ?? planCourse(course, gates, craft, { ...o, start: { pos: o.spawn.pos, dir: spawnDir(o.spawn.quat) } });
  const bot = new Autopilot(craft, plan, params);
  let misses = 0;
  const race = new Race(course, gates, ((type: string) => { if (type === 'race:miss' || type === 'race:wrong_way') misses++; }) as never, { countdown: 0.5 });
  const rec = new Recorder(60);
  const { x, y, z } = o.spawn.pos;
  const q = o.spawn.quat;
  const input = (): Float32Array => sim.input;
  input().fill(0);
  input()[I.link] = 1;
  input()[I.frozen] = 1;
  sim.reset([x, y, z], [q.x, q.y, q.z, q.w]);
  const a = new Vector3();
  const b = new Vector3(x, y, z);
  let crashed = false;
  let topSpeed = 0;
  const limit = o.timeout ?? 60 + plan.profile.time[plan.line.n - 1] * 2.5;
  let t = 0;
  while (t < limit && race.state.phase !== 'finished') {
    const inp = input();
    inp[I.arm] = 1;
    inp[I.frozen] = race.frozen ? 1 : 0;
    if (race.frozen) inp[I.roll] = inp[I.pitch] = inp[I.yaw] = inp[I.throttle] = 0;
    else {
      const s = bot.update(dt, sim.state);
      inp[I.roll] = s.roll; inp[I.pitch] = s.pitch; inp[I.yaw] = s.yaw; inp[I.throttle] = s.throttle;
    }
    sim.step(dt);
    t += dt;
    const st = sim.state;
    a.copy(b);
    b.set(st[S.px], st[S.py], st[S.pz]);
    const running = race.state.phase === 'running';
    race.update(dt, a, b, { armed: st[S.armed] > 0.5 });
    if (running) {
      rec.add(rec.length ? dt : 0, st, sim.input);
      topSpeed = Math.max(topSpeed, Math.hypot(st[S.vx], st[S.vy], st[S.vz]));
      if (st[S.crashed] > 0.5) { crashed = true; break; }
      if (bot.done && race.state.phase === 'running') break;
    }
  }
  const s = race.state;
  return {
    finished: s.phase === 'finished', crashed, time: s.time, laps: s.lapTimes.slice(), splits: s.splits.slice(), deviation: bot.worst, topSpeed, misses,
    planned: plan.profile.time[plan.line.n - 1], blocked: plan.line.blocked,
    recording: rec.finish({ drone: o.drone, map: o.map, course: course.id, time: s.phase === 'finished' ? s.time : undefined }),
  };
}

/** Reference times that feel right around a bot time: the author medal is a clean, fast run, bronze is a careful first finish. */
export function suggestMedals(time: number): CourseDef['medals'] {
  const r = (x: number): number => Math.round(x * 10) / 10;
  return { author: r(time), gold: r(time * 1.15), silver: r(time * 1.45), bronze: r(time * 2) };
}
