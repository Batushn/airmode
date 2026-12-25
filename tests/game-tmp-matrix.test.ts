import { readFileSync } from 'node:fs';
import { it } from 'vitest';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { PRESETS, toSimParams } from '../src/drone/index';
import { CraftModel } from '../src/game/autopilot';
import { flyCourse } from '../src/game/bot-flight';
import { P } from '../src/sim/gen';
import { instantiate } from '../src/sim/wasm';
import { COURSES } from './game-courses';
it('matrix', async () => {
  const sim = await instantiate(await WebAssembly.compile(readFileSync('public/airmode_sim.wasm')));
  sim.setWorld({ meshes: [], dynamics: [], heightfield: { heights: new Float32Array(33 * 33), materials: new Uint8Array(33 * 33), nx: 33, nz: 33, x0: -160, z0: -160, sx: 320, sz: 320 } });
  const ids = (process.env.DRONES ?? 'race-5,vanta-5-freestyle,bando-4s,cinewhoop-3,whoop-65,whoop-75,toothpick-3,longrange-7,punch-8s,lifter-10,trainer-5').split(',');
  const levels = (process.env.LEVELS ?? '0.3,0.6,0.9').split(',').map(Number);
  let bad = 0, all = 0;
  for (const id of ids) {
    const drone = PRESETS.find((x) => x.id === id)!;
    const p = toSimParams(drone);
    p[P['env.wind_x']] = Number(process.env.WIND ?? 0); p[P['env.wind_z']] = 0; if (!process.env.WIND) p[P['env.turbulence']] = p[P['env.gust']] = 0;
    const small = id.startsWith('whoop') ? 0.35 : 1;
    const out: string[] = [];
    for (const [name, c] of Object.entries(COURSES)) for (const level of levels) {
      sim.setParams(p);
      const craft = new CraftModel(sim, p);
      const gates = c.gates.map((g) => ({ ...g, matrix: new Matrix4().copy(g.matrix).setPosition(new Vector3().setFromMatrixPosition(g.matrix).multiplyScalar(small)), size: g.size.map((x) => x * Math.max(0.45, small)) as typeof g.size, }) as typeof g).map((g) => ({ ...g, inverse: g.matrix.clone().invert() }));
      const spawn = { pos: new Vector3(0, -p[P['col.body_bottom']] + 0.012, 8 * small), quat: new Quaternion() };
      const r = flyCourse(sim, p, craft, c.course, gates, { level, spawn, drone, map: 'm' });
      all++; const ok = r.finished && !r.crashed && !r.misses; if (!ok) bad++;
      out.push(`${name[0]}${level} ${r.planned.toFixed(1)}/${r.time.toFixed(1)} ${r.deviation.toFixed(2)}${ok ? '' : r.crashed ? ' CRASH' : r.finished ? ` MISS${r.misses}` : ' LOST'}`);
    }
    console.log(id.padEnd(18), out.join(' | '));
  }
  console.log('bad', bad, 'of', all);
}, 600000);
