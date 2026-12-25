// The bot, the race logic and the recorder together with the real physics: what happens in the browser, without the pictures.
import { existsSync, readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PRESETS, toSimParams } from '../src/drone/index';
import { CraftModel } from '../src/game/autopilot';
import { flyCourse } from '../src/game/bot-flight';
import { P } from '../src/sim/gen';
import { instantiate } from '../src/sim/wasm';
import { COURSES } from './game-courses';

const file = new URL('../public/airmode_sim.wasm', import.meta.url);
const real = existsSync(file) && readFileSync(file).length > 100_000;

describe.skipIf(!real)('bot on the real physics', async () => {
  const sim = await instantiate(await WebAssembly.compile(readFileSync(file)));
  sim.setWorld({ meshes: [], dynamics: [], heightfield: { heights: new Float32Array(33 * 33), materials: new Uint8Array(0), nx: 33, nz: 33, x0: -160, z0: -160, sx: 320, sz: 320 } });
  const calm = (id: string): Float32Array => {
    const d = PRESETS.find((x) => x.id === id);
    if (!d) throw new Error(`no preset ${id}`);
    const p = toSimParams(d);
    for (const k of ['env.wind_x', 'env.wind_z', 'env.turbulence', 'env.gust'] as const) p[P[k]] = 0;
    return p;
  };
  for (const [name, c] of Object.entries(COURSES)) for (const level of [0.4, 0.8]) {
    it(`flies ${name} at ${level}`, () => {
      const p = calm('race-5');
      sim.setParams(p);
      const craft = new CraftModel(sim, p);
      const spawn = { pos: new Vector3(0, -p[P['col.body_bottom']] + 0.012, 8), quat: new Quaternion() };
      const t0 = performance.now();
      const r = flyCourse(sim, p, craft, c.course, c.gates, { level, spawn, drone: PRESETS[0], map: 'm' });
      console.log(`${name} ${level}: planned ${r.planned.toFixed(1)} s, flown ${r.time.toFixed(2)} s, off ${r.deviation.toFixed(2)} m, top ${r.topSpeed.toFixed(1)} m/s, misses ${r.misses}, crashed ${r.crashed}, ${(performance.now() - t0).toFixed(0)} ms`);
      expect(r.crashed).toBe(false);
      expect(r.finished).toBe(true);
    });
  }
});
