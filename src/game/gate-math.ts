import { Quaternion, Vector3 } from 'three';
import type { ResolvedGate, Vec3 } from '../core/types';
import { composeMatrix, gateCrossed, makeGate } from '../world/gates';

const p = new Vector3();
const q = new Vector3();
const hit = { t: 0, wrong: false };

/** Passing with the edge of the props over the inner edge of the frame still counts. */
export const CRAFT_RADIUS = 0.06;

/** `gateCrossed` plus the fraction of the way from `a` to `b` where it happened. The result object is reused. */
export function crossing(gate: ResolvedGate, a: Vector3, b: Vector3, radius = CRAFT_RADIUS): { t: number; wrong: boolean } | null {
  const r = gateCrossed(gate, a, b, radius);
  if (!r) return null;
  const za = p.copy(a).applyMatrix4(gate.inverse).z;
  const zb = q.copy(b).applyMatrix4(gate.inverse).z;
  hit.t = za === zb ? 0 : Math.min(1, Math.max(0, za / (za - zb)));
  hit.wrong = r === 'wrong_way';
  return hit;
}

/** Stand-alone gate for tests and tools. `yaw` in degrees, 0 is flown towards -Z. */
export function gateAt(pos: Vec3, yaw = 0, size: [number, number] = [1.8, 1.8], opts: { pitch?: number; kind?: ResolvedGate['kind']; both?: boolean } = {}): ResolvedGate {
  return makeGate(composeMatrix(pos, [opts.pitch ?? 0, yaw, 0]), size, opts.kind ?? 'gate', opts.both ?? false);
}
export const gatePos = (g: ResolvedGate, out: Vector3): Vector3 => out.setFromMatrixPosition(g.matrix);
/** Direction of flight through the gate. */
export const gateDir = (g: ResolvedGate, out: Vector3): Vector3 => out.set(-g.matrix.elements[8], -g.matrix.elements[9], -g.matrix.elements[10]).normalize();
export const gateQuat = (g: ResolvedGate, out: Quaternion): Quaternion => out.setFromRotationMatrix(g.matrix);
