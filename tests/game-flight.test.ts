// The bot, the race logic and the recorder together with the real physics: what happens in the browser, without the pictures.
import { existsSync, readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PRESETS, toSimParams } from '../src/drone/index';
import { CraftModel } from '../src/game/autopilot';
import { flyCourse } from '../src/game/bot-flight';
import type { ResolvedGate } from '../src/core/types';
import { P } from '../src/sim/gen';
import { instantiate } from '../src/sim/wasm';
import { COURSES } from './game-courses';

const file = new URL('../public/airmode_sim.wasm', import.meta.url);
const real = existsSync(file) && readFileSync(file).length > 100_000;

describe.skipIf(!real)('bot on the real physics', async () => {
  const sim = await instantiate(await WebAssembly.compile(readFileSync(file)));
  sim.setWorld({ meshes: [], dynamics: [], heightfield: { heights: new Float32Array(33 * 33), materials: new Uint8Array(0), nx: 33, nz: 33, x0: -160, z0: -160, sx: 320, sz: 320 } });
  /** Drone, level, wind in m/s, size of the course: whoops fly the same shapes at a third of the size. */
  const cases: [string, number, number, number][] = [
    ['race-5', 0.35, 0, 1], ['race-5', 0.6, 0, 1], ['race-5', 0.6, 5, 1], ['vanta-5-freestyle', 0.6, 5, 1], ['bando-4s', 0.6, 0, 1], ['longrange-7', 0.6, 5, 1],
    ['cinewhoop-3', 0.35, 0, 1], ['toothpick-3', 0.35, 0, 1], ['whoop-65', 0.35, 0, 0.35],
  ];
  for (const [id, level, wind, scale] of cases) it(`${id} at ${level}, wind ${wind}`, () => {
    const drone = PRESETS.find((x) => x.id === id);
    if (!drone) throw new Error(`no preset ${id}`);
    const p = toSimParams(drone);
    p[P['env.wind_x']] = wind;
    p[P['env.wind_z']] = 0;
    if (!wind) p[P['env.turbulence']] = p[P['env.gust']] = 0;
    for (const [name, c] of Object.entries(COURSES)) {
      sim.setParams(p);
      const craft = new CraftModel(sim, p);
      const gates = c.gates.map((g) => scaled(g, scale));
      const spawn = { pos: new Vector3(0, -p[P['col.body_bottom']] + 0.012, 8 * scale), quat: new Quaternion() };
      const r = flyCourse(sim, p, craft, c.course, gates, { level, spawn, drone, map: 'm' });
      console.log(`${id} ${name} ${level}: planned ${r.planned.toFixed(1)} s, flown ${r.time.toFixed(2)} s, off ${r.deviation.toFixed(2)} m, top ${r.topSpeed.toFixed(1)} m/s, misses ${r.misses}, crashed ${r.crashed}`);
      expect({ name, crashed: r.crashed, finished: r.finished, misses: r.misses }).toEqual({ name, crashed: false, finished: true, misses: 0 });
    }
  }, 60_000);
});

function scaled(g: ResolvedGate, k: number): ResolvedGate {
  if (k === 1) return g;
  const matrix = g.matrix.clone().setPosition(new Vector3().setFromMatrixPosition(g.matrix).multiplyScalar(k));
  return { ...g, matrix, inverse: matrix.clone().invert(), size: [g.size[0] * 0.45, g.size[1] * 0.45] };
}
