import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { instantiate } from '../src/sim/wasm';
import { PRESETS } from '../src/drone/presets';
import { toSimParams } from '../src/drone/physics';
import { fromSim } from '../src/core/analysis/log';
import { refly } from '../src/core/analysis/refly';
import { fingerprint, fitPhysics } from '../src/core/analysis/fit';
import { P } from '../src/sim/gen';
import { syntheticFlight } from '../dev/blackbox-fixture';
const f2 = (v: unknown) => (typeof v === 'number' ? Number(v.toPrecision(3)) : v);
test('fit', async () => {
  const sim = await instantiate(new WebAssembly.Module(readFileSync('public/airmode_sim.wasm')));
  const src = fromSim(syntheticFlight({ seconds: 30, seed: 7 }), 'sticks');
  for (const d of [PRESETS[0], PRESETS[5]]) {
    const base = toSimParams(d);
    const real = base.slice();
    const mul: [keyof typeof P, number][] = [['motor.kv', 1.1], ['veh.i_roll', 1.2], ['veh.i_pitch', 1.15], ['veh.i_yaw', 1.1], ['batt.r_cell', 1.5], ['imu.noise_dps', 2], ['imu.vibration', 1.6], ['motor.j', 1.3], ['prop.j', 1.3], ['prop.ct_scale', 0.9], ['imu.frame_res_hz', 1.2]];
    for (const [k, m] of mul) real[P[k]] *= m;
    const fr = fingerprint(refly(sim, src, real, 'real'));
    const seen: unknown[] = [];
    const t0 = performance.now();
    const fit = fitPhysics(fr, (p) => { const f = fingerprint(refly(sim, src, p, 'x')); seen.push([f.rpmPerVolt, f.lift, f.lagMs, ...f.authority, f.packMohm, f.floor, f.noise, f.resonanceHz].map(f2)); return f; }, base);
    console.log(d.name, 'real', JSON.stringify([fr.rpmPerVolt, fr.lift, fr.lagMs, ...fr.authority, fr.packMohm, fr.floor, fr.noise, fr.resonanceHz].map(f2)));
    console.log(seen.map((s) => JSON.stringify(s)).join('\n'));
    console.log('before', f2(fit.before), 'after', f2(fit.after), 'ms', Math.round(performance.now() - t0));
    for (const [k, m] of mul) console.log('  ', k, 'wanted', m, 'got', f2(fit.list.find((s) => s.key === k)?.ratio ?? 1), fit.list.find((s) => s.key === k)?.reason.en);
  }
}, 200000);
