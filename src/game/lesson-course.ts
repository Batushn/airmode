// The courses of a real map in the words of the lessons, and the way through them for the demonstration: the line of the race bot, which knows the walls.
import { Vector3 } from 'three';
import type { MapDef, ResolvedGate, Vec3 } from '../core/types';
import { planCourse, type CraftModel, type PlanOptions } from './autopilot';
import type { Route } from './lessons/demo';
import type { LinePath } from './line';
import type { GateSpec } from './lessons/types';

const p = new Vector3();
const e = new Vector3();
/** Opening of a map gate as a lesson sees it. */
export function specOf(g: ResolvedGate): GateSpec {
  p.setFromMatrixPosition(g.matrix);
  e.set(-g.matrix.elements[8], -g.matrix.elements[9], -g.matrix.elements[10]).normalize();
  return { at: [p.x, p.y, p.z], heading: (Math.atan2(e.x, -e.z) * 180) / Math.PI, pitch: (Math.asin(Math.max(-1, Math.min(1, e.y))) * 180) / Math.PI, size: g.size, both: g.both, shape: g.kind === 'flag' ? 'flag' : 'rect' };
}
/** All courses under their id and under #0, #1 ... */
export function courseGates(map: Pick<MapDef, 'courses'>, gates: ResolvedGate[][]): Record<string, GateSpec[]> {
  return Object.fromEntries(map.courses.flatMap((c, i) => { const list = (gates[i] ?? []).map(specOf); return [[c.id, list], [`#${i}`, list]]; }));
}
/** The way through a course from where the drone stands. @param id id or #index */
export function courseLine(map: Pick<MapDef, 'courses'>, gates: ResolvedGate[][], craft: CraftModel, id: string, laps: number, at: Vec3, heading: number, clear?: PlanOptions['clear']): LinePath {
  const i = id.startsWith('#') ? Number(id.slice(1)) : map.courses.findIndex((c) => c.id === id), a = (heading * Math.PI) / 180;
  return planCourse({ ...map.courses[i], laps }, gates[i], craft, { level: 0.2, start: { pos: new Vector3(...at), dir: new Vector3(Math.sin(a), 0, -Math.cos(a)) }, clear }).line;
}
export function courseRoute(map: Pick<MapDef, 'courses' | 'scale'>, gates: ResolvedGate[][], craft: CraftModel, clear?: PlanOptions['clear']): Route {
  return (id, laps, at, heading) => {
    const line = courseLine(map, gates, craft, id, laps, at, heading, clear), small = map.scale === 'whoop';
    const step = Math.max(1, Math.round((small ? 0.35 : 1.5) / line.ds)), points: Vec3[] = [];
    for (let k = 0; k < line.n; k += step) points.push([line.pos[k * 3], line.pos[k * 3 + 1], line.pos[k * 3 + 2]]);
    return { points, speed: small ? 2.2 : map.scale === 'large' ? 16 : 12 };
  };
}
