// Gate geometry: resolves the openings of a course and detects passes with a swept test.
import * as THREE from 'three';
import type { CourseDef, GateDef, PrefabOpening, ResolvedGate, Vec3 } from '../core/types';

const RAD = Math.PI / 180;
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

/** Transform of an object or opening: position, Euler degrees [pitch, yaw, roll] in YXZ order, scale. */
export function composeMatrix(pos: ArrayLike<number>, rot?: ArrayLike<number>, scale?: number | ArrayLike<number>, out = new THREE.Matrix4()): THREE.Matrix4 {
  _p.set(pos[0]!, pos[1]!, pos[2]!);
  _q.setFromEuler(_e.set((rot?.[0] ?? 0) * RAD, (rot?.[1] ?? 0) * RAD, (rot?.[2] ?? 0) * RAD, 'YXZ'));
  if (typeof scale === 'number') _s.setScalar(scale); else if (scale) _s.set(scale[0]!, scale[1]!, scale[2]!); else _s.setScalar(1);
  return out.compose(_p, _q, _s);
}

/** Removes the scale of a matrix and applies it to the opening size, so that gate space is always in metres. */
export function makeGate(frame: THREE.Matrix4, size: [number, number], kind: ResolvedGate['kind'], both: boolean, objectId?: string): ResolvedGate {
  frame.decompose(_p, _q, _s);
  const matrix = new THREE.Matrix4().compose(_p, _q, new THREE.Vector3(1, 1, 1));
  return { matrix, inverse: matrix.clone().invert(), size: [size[0] * _s.x, size[1] * _s.y], kind, both, ...(objectId ? { objectId } : {}) };
}

export interface GateSource {
  /** World matrix and openings of a map object, or undefined when it does not exist. */
  object(id: string): { matrix: THREE.Matrix4; openings: PrefabOpening[]; bounds: THREE.Box3 } | undefined;
}

export function resolveGate(g: GateDef, source: GateSource): ResolvedGate {
  const kind = g.kind ?? 'gate';
  const both = g.both ?? false;
  const obj = g.object ? source.object(g.object) : undefined;
  if (obj) {
    const o = obj.openings[Math.min(g.opening ?? 0, Math.max(0, obj.openings.length - 1))];
    if (o) {
      const m = composeMatrix(o.pos, o.rot).premultiply(obj.matrix);
      // rot on a gate that uses an object turns the direction of flight inside the opening
      if (g.rot) m.multiply(composeMatrix([0, 0, 0], g.rot));
      return makeGate(m, g.size ?? o.size, kind, both, g.object);
    }
    // Objects without an opening become a checkpoint as large as their bounds
    const c = obj.bounds.getCenter(new THREE.Vector3());
    const s = obj.bounds.getSize(new THREE.Vector3());
    return makeGate(composeMatrix([c.x, c.y, c.z], g.rot).premultiply(obj.matrix), g.size ?? [Math.max(1, s.x), Math.max(1, s.y)], kind, both, g.object);
  }
  return makeGate(composeMatrix(g.pos ?? [0, 1.5, 0], g.rot), g.size ?? [1.52, 1.52], kind, both);
}
export const resolveCourse = (c: CourseDef, source: GateSource): ResolvedGate[] => c.gates.map((g) => resolveGate(g, source));

/**
 * Did the segment p0 -> p1 pass the opening? `radius` is the size of the craft: touching the inner edge still counts,
 * flying past the outside of the frame never does, because the frame is thicker than nothing.
 */
export function gateCrossed(gate: ResolvedGate, p0: THREE.Vector3 | Vec3, p1: THREE.Vector3 | Vec3, radius: number): 'pass' | 'wrong_way' | null {
  const a = Array.isArray(p0) ? _a.fromArray(p0) : _a.copy(p0);
  const b = Array.isArray(p1) ? _b.fromArray(p1) : _b.copy(p1);
  a.applyMatrix4(gate.inverse);
  b.applyMatrix4(gate.inverse);
  const forward = a.z > 0 && b.z <= 0;
  if (!forward && !(a.z <= 0 && b.z > 0)) return null;
  const t = a.z / (a.z - b.z);
  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t;
  if (Math.abs(x) > gate.size[0] / 2 + radius || Math.abs(y) > gate.size[1] / 2 + radius) return null;
  return forward || gate.both ? 'pass' : 'wrong_way';
}

/** Distance along the ray to the gate plane inside the opening, for guide arrows and the bot. Negative when behind. */
export function gateDistance(gate: ResolvedGate, p: THREE.Vector3): number { return _a.copy(p).applyMatrix4(gate.inverse).z; }
