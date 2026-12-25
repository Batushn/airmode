// Courses that every version of the bot has to fly: wide, tight, weaving, with a dive.
import { Quaternion, Vector3 } from 'three';
import type { CourseDef, ResolvedGate } from '../src/core/types';
import { gateAt } from '../src/game/gate-math';

const course = (kind: CourseDef['kind'], laps: number, n: number): CourseDef => ({ id: 'c', name: { en: '', tr: '' }, kind, laps, gates: Array.from({ length: n }, () => ({})), medals: { bronze: 9, silver: 9, gold: 9, author: 9 } });
export const spawn = { pos: new Vector3(0, 0.05, 8), quat: new Quaternion() };
export const COURSES: Record<string, { gates: ResolvedGate[]; course: CourseDef }> = {
  oval: { course: course('race', 3, 6), gates: [gateAt([0, 1.5, -10], 0), gateAt([0, 1.5, -40], 0), gateAt([20, 1.5, -60], -90), gateAt([40, 1.5, -40], 180), gateAt([40, 1.5, -5], 180), gateAt([20, 1.5, 15], 90)] },
  hairpins: { course: course('race', 2, 6), gates: [gateAt([0, 1.5, -10], 0), gateAt([4, 1.5, -40], 0), gateAt([12, 1.5, -40], 180), gateAt([12, 1.5, -12], 180), gateAt([20, 1.5, -12], 0), gateAt([26, 3, -45], -90)] },
  slalom: { course: course('sprint', 1, 6), gates: [0, 1, 2, 3, 4, 5].map((i) => gateAt([i % 2 ? 4 : -4, 1.5, -15 - i * 13], 0)) },
  dive: { course: course('sprint', 1, 4), gates: [gateAt([0, 2, -15], 0), gateAt([0, 12, -40], 0), gateAt([0, 8, -48], 0, [3, 3], { pitch: -90, kind: 'dive' }), gateAt([0, 2, -30], 180)] },
};
