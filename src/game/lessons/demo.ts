// Turns the goal of a step into an autopilot program, and flies whole lessons ahead of time to record the ghost.
import type { Vec3 } from '../../core/types';
import type { TrickId } from '../tricks';
import type { Flight } from './flight';
import { zoneCentre } from './goals';
import type { DemoOp, GateSpec, Goal, StepDef } from './types';
import { BAR } from './field';

const mid = (r: readonly [number, number], fallback: number): number => (Number.isFinite(r[0]) && Number.isFinite(r[1]) ? (r[0] + r[1]) / 2 : Number.isFinite(r[0]) ? r[0] * 1.15 + 0.3 : Number.isFinite(r[1]) ? r[1] * 0.8 : fallback);

export function trickProgram(id: string, near?: Vec3): DemoOp[] {
  const up: DemoOp = { do: 'punch', throttle: 0.62, s: 0.4 };
  const level: DemoOp = { do: 'level', s: 1.4 };
  switch (id as TrickId) {
    case 'roll': return [up, { do: 'rotate', axis: 'roll', deg: 360, rate: 600, throttle: 0.12 }, level];
    case 'front_flip': return [up, { do: 'rotate', axis: 'pitch', deg: 360, rate: 600, throttle: 0.12 }, level];
    case 'back_flip': return [up, { do: 'rotate', axis: 'pitch', deg: -360, rate: 600, throttle: 0.12 }, level];
    case 'yaw_spin': return [{ do: 'rotate', axis: 'yaw', deg: 360, rate: 420, throttle: 0.27 }, level];
    case 'inverted': return [{ do: 'punch', throttle: 0.8, s: 0.5 }, { do: 'rotate', axis: 'roll', deg: 180, rate: 560, throttle: 0.04 }, { do: 'rates', throttle: 0.03, s: 1.3 }, { do: 'rotate', axis: 'roll', deg: 180, rate: 600, throttle: 0.04 }, level];
    case 'split_s': return [{ do: 'rotate', axis: 'roll', deg: 180, rate: 560, throttle: 0.08 }, { do: 'rotate', axis: 'pitch', deg: -95, rate: 420, throttle: 0.12 }, { do: 'rotate', axis: 'pitch', deg: -85, rate: 300, throttle: 0.5 }, { do: 'recover', s: 1.4 }];
    case 'immelmann': return [{ do: 'rotate', axis: 'pitch', deg: -95, rate: 300, throttle: 0.85 }, { do: 'rotate', axis: 'pitch', deg: -85, rate: 400, throttle: 0.12 }, { do: 'rotate', axis: 'roll', deg: 180, rate: 620, throttle: 0.05 }, { do: 'recover', s: 1.4 }];
    case 'juicy_flick': return [up, { do: 'rotate', axis: 'pitch', deg: -180, rate: 640, throttle: 0.05 }, { do: 'rates', throttle: 0.03, s: 0.35 }, { do: 'rotate', axis: 'pitch', deg: 180, rate: 640, throttle: 0.05 }, level];
    case 'rubiks_cube': return [{ do: 'punch', throttle: 0.8, s: 0.45 }, { do: 'rotate', axis: 'pitch', deg: 180, rate: 660, throttle: 0.05 }, { do: 'rotate', axis: 'roll', deg: 360, rate: 660, throttle: 0.05 }, { do: 'rotate', axis: 'pitch', deg: 180, rate: 660, throttle: 0.05 }, level];
    case 'trippy_spin': return [{ do: 'punch', throttle: 0.95, s: 0.55, lean: 7 }, { do: 'cone', tilt: 124, spin: 165, accel: 13, s: 2.35 }, { do: 'level', s: 2.4 }];
    case 'power_loop': { const at = near ?? BAR.at, r = 3.4; return [{ do: 'loop', at: [at[0], at[1] + 0.35, at[2]], r, heading: 0, speed: 9, dir: 'power' }, level]; }
    case 'matty_flip': { const at = near ?? BAR.at, r = 2.7; return [{ do: 'loop', at: [at[0], at[1] + 0.2, at[2]], r, heading: 0, speed: 6.5, dir: 'matty' }, { do: 'level', s: 1.6 }]; }
    case 'dive': return [{ do: 'rotate', axis: 'pitch', deg: 82, rate: 320, throttle: 0.05 }, { do: 'rates', throttle: 0.03, s: 1.25 }, { do: 'rotate', axis: 'pitch', deg: -70, rate: 260, throttle: 0.35 }, { do: 'level', s: 2 }];
    case 'stall_turn': return [{ do: 'rotate', axis: 'pitch', deg: -78, rate: 260, throttle: 0.7 }, { do: 'rates', throttle: 0.1, s: 0.5 }, { do: 'rotate', axis: 'yaw', deg: 180, rate: 400, throttle: 0.1 }, { do: 'rotate', axis: 'pitch', deg: -75, rate: 260, throttle: 0.3 }, level];
    default: return [level];
  }
}

/** Program for a goal without a hand written demo. `passed` gates are behind the pilot already. */
export function goalProgram(g: Goal, f: Flight, passed = 0): DemoOp[] {
  const here: Vec3 = [f.x, f.y, f.z];
  switch (g.type) {
    case 'ack': return [{ do: 'wait', s: 1 }];
    case 'arm': return g.armed ? [{ do: 'arm' }] : [{ do: 'disarm' }];
    case 'sticks': return g.moves.map((m) => ({ do: 'sticks', s: 0.95, keys: [{ t: 0, [m.axis]: 0 }, { t: 0.3, [m.axis]: m.to }, { t: 0.75, [m.axis]: m.to }, { t: 0.95, [m.axis]: 0 }] }) as DemoOp);
    case 'hold': {
      if (g.yaw_rate) return [{ do: 'spin', rate: mid(g.yaw_rate, 60), s: g.seconds + 4, to: g.alt ? mid(g.alt, 2) : f.y }];
      const y = g.zone ? zoneCentre(g.zone)[1] : g.alt ? mid(g.alt, 2) : Math.max(1.2, f.y), c = g.zone ? zoneCentre(g.zone) : here;
      return [{ do: 'hover', at: [c[0], y, c[2]], heading: g.heading?.deg, look: g.facing?.at, s: g.seconds + 6 }];
    }
    case 'visit': return (g.dwell ?? 0) > 0.4
      ? g.zones.map((z) => ({ do: 'hover', at: zoneCentre(z), heading: g.heading?.deg, look: g.facing?.at, s: (g.dwell ?? 0) + 0.3 }) as DemoOp)
      : [{ do: 'fly', path: { kind: 'points', points: [[f.x, Math.max(1, f.y), f.z], ...g.zones.map(zoneCentre)] }, speed: g.speed ? mid(g.speed, 5) : 5, look: g.heading?.deg ?? g.facing?.at ?? 'path' }, { do: 'level', s: 1 }];
    case 'gates': {
      // Small openings and tight turns are flown slowly
      const w = Math.min(...g.gates.map((x) => Math.min(...x.size))), speed = w < 1.2 ? 2.6 : g.gates.length > 8 ? 15 : 9;
      const laps = g.laps ?? 1, rest = passed ? [...Array.from({ length: laps }, () => g.gates).flat(), ...(laps > 1 ? [g.gates[0]] : [])].slice(passed) : g.gates;
      return [{ do: 'race', gates: rest, laps: passed ? 1 : laps, speed: Math.max(speed, ...g.gates.map((x) => (x.min_speed ?? 0) * 1.35)) }, { do: 'level', s: 1 }];
    }
    case 'course': case 'spots': return [];
    case 'path': return [{ do: 'fly', path: g.path, speed: g.speed ? mid(g.speed, 7) : 7, look: g.heading?.deg ?? g.facing?.at ?? 'path' }, { do: 'level', s: 1 }];
    case 'orbit': {
      const r = mid(g.radius, 8), y = g.alt ? mid(g.alt, 3) : f.y, from = (Math.atan2(f.x - g.at[0], -(f.z - g.at[2])) * 180) / Math.PI, t = (g.dir === 'left' ? -1 : 1) * (g.degrees / 360 + 0.15);
      return [{ do: 'fly', path: { kind: 'circle', at: [g.at[0], y, g.at[2]], r, from, turns: t }, speed: Math.min(6.5, Math.sqrt(r * 5.5)), look: g.facing ? g.at : 'path' }, { do: 'level', s: 1 }];
    }
    case 'trick': return Array.from({ length: (g.count ?? 1) + 1 }, () => trickProgram(g.any[0], g.near?.at)).flat();
    case 'recover': return [{ do: 'recover', s: 120 }];
    case 'land': return [{ do: 'land', at: [g.at[0], g.at[1] + (g.h ?? 0), g.at[2]] }, ...(g.disarm ? [{ do: 'disarm' } as DemoOp] : [])];
    case 'track': return [{ do: 'follow', path: g.path, speed: g.speed, gap: (g.dist[0] + g.dist[1]) / 2 - 1.5, height: 2.4, s: g.seconds + 12 }];
    case 'freefall': return [{ do: 'climb', to: g.from + 1.5 }, { do: 'rates', throttle: 0, s: g.seconds + 0.12 }, { do: 'level', s: 2.5 }];
    case 'snaps': return Array.from({ length: g.count + 1 }, (_, i): DemoOp[] => {
      const r = g.rate * 1.25 * (i % 2 ? -1 : 1), move = (x: number): DemoOp => ({ do: 'rates', throttle: 0.27, s: 0.16, [g.axis]: x });
      return [move(r), move(0), move(-r), { do: 'level', s: 1.1 }];
    }).flat();
    case 'punch': return Array.from({ length: g.count + 1 }, (): DemoOp[] => [{ do: 'punch', throttle: 1, s: 0.7 }, { do: 'punch', throttle: 0.05, s: 1.1 }, { do: 'level', s: 1.6 }]).flat();
    case 'propwash': return Array.from({ length: g.drops + 1 }, (): DemoOp[] => [{ do: 'climb', to: g.from + 3 }, { do: 'rates', throttle: 0, s: 0.95 }, { do: 'level', s: 1.8 }]).flat();
  }
}
/** Points of a way through the course of a real map, around its walls. */
export type Route = (course: string, laps: number, at: Vec3, heading: number) => { points: Vec3[]; speed: number };
export const stepProgram = (s: StepDef, f: Flight, courses: Record<string, GateSpec[]> = {}, spots: Vec3[] = [], route?: Route, passed = 0): DemoOp[] => {
  if (s.demo && !passed) return s.demo;
  if (s.goal.type === 'spots') return goalProgram({ type: 'visit', zones: s.goal.spots.filter((i) => spots[i]).map((i) => ({ shape: 'sphere', at: spots[i], r: 4 })), speed: [9, 13] }, f);
  if (s.goal.type === 'course' && route && !passed) { const { points, speed } = route(s.goal.course, s.goal.laps ?? 1, [f.x, f.y, f.z], f.heading); return [{ do: 'fly', path: { kind: 'points', points }, speed, accel: 7 }, { do: 'level', s: 1 }]; }
  if (s.goal.type === 'course') return goalProgram({ type: 'gates', gates: courses[s.goal.course] ?? [], laps: s.goal.laps }, f, passed);
  return goalProgram(s.goal, f, passed);
};
