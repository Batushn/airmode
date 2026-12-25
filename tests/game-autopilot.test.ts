import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import type { DroneConfig } from '../src/core/types';
import { MiniQuad, actualRate } from '../src/game/lessons/model';
import { PARAM_COUNT, P } from '../src/sim/gen';
import { CraftModel, planCourse } from '../src/game/autopilot';
import { flyCourse } from '../src/game/bot-flight';
import { COURSES, spawn } from './game-courses';

const drone = { id: 'd', name: 'd', parts: {} } as unknown as DroneConfig;
const params = new Float32Array(PARAM_COUNT);
params[P['rx.latency_ms']] = 6.5;
params[P['col.half_x']] = params[P['col.half_z']] = 0.115;
const craft = new CraftModel({
  rateCurve: (_p, _a, s) => actualRate(s), throttleCurve: (_p, s) => s,
  bench: (_p, t) => ({ thrust_g: 1500 * t ** 1.6 }) as never,
  performance: () => ({ thrust_to_weight: 8.5, max_speed_ms: 70 }) as never,
}, params);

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
