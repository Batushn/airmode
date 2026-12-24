import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import type { CourseDef, DroneConfig, ResolvedGate } from '../src/core/types';
import { MiniQuad, actualRate } from '../src/game/lessons/model';
import { PARAM_COUNT, P } from '../src/sim/gen';
import { CraftModel, planCourse } from '../src/game/autopilot';
import { flyCourse } from '../src/game/bot-flight';
import { gateAt } from '../src/game/gate-math';

export const drone = { id: 'd', name: 'd', parts: {} } as unknown as DroneConfig;
const params = new Float32Array(PARAM_COUNT);
params[P['rx.latency_ms']] = 6.5;
params[P['col.half_x']] = params[P['col.half_z']] = 0.115;
const craft = new CraftModel({
  rateCurve: (_p, _a, s) => actualRate(s), throttleCurve: (_p, s) => s,
  bench: (_p, t) => ({ thrust_g: 1500 * t ** 1.6 }) as never,
  performance: () => ({ thrust_to_weight: 8.5, max_speed_ms: 70 }) as never,
}, params);

const course = (kind: CourseDef['kind'], laps: number, n: number): CourseDef => ({ id: 'c', name: { en: '', tr: '' }, kind, laps, gates: Array.from({ length: n }, () => ({})), medals: { bronze: 9, silver: 9, gold: 9, author: 9 } });
const spawn = { pos: new Vector3(0, 0.05, 8), quat: new Quaternion() };
export const COURSES: Record<string, { gates: ResolvedGate[]; course: CourseDef }> = {
  oval: { course: course('race', 3, 6), gates: [gateAt([0, 1.5, -10], 0), gateAt([0, 1.5, -40], 0), gateAt([20, 1.5, -60], -90), gateAt([40, 1.5, -40], 180), gateAt([40, 1.5, -5], 180), gateAt([20, 1.5, 15], 90)] },
  hairpins: { course: course('race', 2, 6), gates: [gateAt([0, 1.5, -10], 0), gateAt([4, 1.5, -40], 0), gateAt([12, 1.5, -40], 180), gateAt([12, 1.5, -12], 180), gateAt([20, 1.5, -12], 0), gateAt([26, 3, -45], -90)] },
  slalom: { course: course('sprint', 1, 6), gates: [0, 1, 2, 3, 4, 5].map((i) => gateAt([i % 2 ? 4 : -4, 1.5, -15 - i * 13], 0)) },
  dive: { course: course('sprint', 1, 4), gates: [gateAt([0, 2, -15], 0), gateAt([0, 12, -40], 0), gateAt([0, 8, -48], 0, [3, 3], { pitch: -90, kind: 'dive' }), gateAt([0, 2, -30], 180)] },
};

describe('autopilot with an idealised quad', () => {
  for (const [name, c] of Object.entries(COURSES)) for (const level of [0.3, 0.7, 1]) {
    it(`${name} at ${level}`, () => {
      const t0 = performance.now();
      const plan = planCourse(c.course, c.gates, craft, { level, start: { pos: spawn.pos, dir: new Vector3(0, 0, -1) } });
      const ms = performance.now() - t0;
      const r = flyCourse(new MiniQuad(), params, craft, c.course, c.gates, { level, spawn, drone, map: 'm', plan });
      console.log(name, level, `plan ${ms.toFixed(0)} ms, ${plan.line.length.toFixed(0)} m, planned ${r.planned.toFixed(1)} s, flown ${r.time.toFixed(2)} s, off ${r.deviation.toFixed(2)} m, top ${r.topSpeed.toFixed(1)} m/s, misses ${r.misses} crashed ${r.crashed}`);
      expect(r.crashed).toBe(false);
      expect(r.finished).toBe(true);
      expect(r.misses).toBe(0);
    });
  }
});
