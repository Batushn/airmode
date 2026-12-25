import { readFileSync } from 'node:fs';
import { it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { PRESETS, toSimParams } from '../src/drone/index';
import { P, S, I } from '../src/sim/gen';
import { instantiate } from '../src/sim/wasm';
import { CraftModel, Autopilot, planCourse } from '../src/game/autopilot';
import { COURSES } from './game-courses';
import { lineAt, valueAt } from '../src/game/line';
it('probe', async () => {
  const sim = await instantiate(await WebAssembly.compile(readFileSync('public/airmode_sim.wasm')));
  sim.setWorld({ meshes: [], dynamics: [], heightfield: { heights: new Float32Array(33 * 33), materials: new Uint8Array(33*33), nx: 33, nz: 33, x0: -160, z0: -160, sx: 320, sz: 320 } });
  const p = toSimParams(PRESETS.find((x) => x.id === (process.env.DRONE ?? 'race-5'))!);
  for (const k of ['env.wind_x', 'env.wind_z', 'env.turbulence', 'env.gust'] as const) p[P[k]] = 0;
  sim.setParams(p);
  const craft = new CraftModel(sim, p);
  if (process.env.PERF) { for (const d of PRESETS) { const pp = toSimParams(d); const pf = sim.performance(pp); console.log('# ' + d.id, 'auw', pf.auw_g.toFixed(0), 'twr', pf.thrust_to_weight.toFixed(1), 'hover', pf.hover_throttle.toFixed(2), 'vmax', pf.max_speed_ms.toFixed(1), 'bot vmax', new CraftModel(sim, pp).maxSpeed.toFixed(1), JSON.stringify(Object.fromEntries(Object.entries(new CraftModel(sim, pp).limits(0.5)).map(([a, b]) => [a, +b.toFixed(3)]))), 'rpm', sim.bench(pp, 1, true).rpm.toFixed(0), 'pitch', pp[P['prop.pitch']].toFixed(4), 'pitch speed', (sim.bench(pp, 1, true).rpm / 60 * pp[P['prop.pitch']]).toFixed(1)); } return; }
  // step response
  sim.reset([0, 50, 0], [0, 0, 0, 1]); sim.input.fill(0); sim.input[I.link] = 1; sim.input[I.frozen] = 1; sim.input[I.arm] = 1;
  for (let i = 0; i < 60; i++) sim.step(0.01);
  sim.input[I.frozen] = 0; sim.input[I.throttle] = 0.3; for (let i = 0; i < 20; i++) sim.step(0.01);
  sim.input[I.roll] = craft.stickForRate(0, 300); const o: string[] = []; for (let i = 0; i < 15; i++) { sim.step(0.01); o.push((-sim.state[S.wz] * 57.3).toFixed(0)); }
  console.log('step 300:', o.join(' '), 'wz idx', S.wz);
  const c = COURSES[process.env.COURSE ?? 'slalom'];
  const plan = planCourse(c.course, c.gates, craft, { level: Number(process.env.LEVEL ?? 0.4), start: { pos: new Vector3(0, 0.05, 8), dir: new Vector3(0, 0, -1) } });
  const bot = new Autopilot(craft, plan, p);
  sim.reset([0, -p[P['col.body_bottom']] + 0.012, 8], [0, 0, 0, 1]); sim.input.fill(0); sim.input[I.link] = 1;
  sim.input[I.frozen] = 1; for (let i = 0; i < 30; i++) sim.step(0.01); sim.input[I.arm] = 1; for (let i = 0; i < 30; i++) sim.step(0.01); console.log('step armed', sim.state[S.armed]); sim.input[I.frozen] = 0;
  const up = new Vector3(), q = new Quaternion(), r = new Vector3(), th = new Vector3(), t = new Vector3();
  for (let i = 0; i < 1500 && !bot.done && !sim.state[S.crashed]; i++) {
    const s = bot.update(0.01, sim.state);
    const inp = sim.input; inp[I.roll] = s.roll; inp[I.pitch] = s.pitch; inp[I.yaw] = s.yaw; inp[I.throttle] = s.throttle;
    const st = sim.state;
    if (i % 6 === 0 && bot.error > Number(process.env.ERR ?? 0) && i >= Number(process.env.FROM ?? 0) && i < Number(process.env.N ?? 400)) { up.set(0, 1, 0).applyQuaternion(q.set(st[S.qx], st[S.qy], st[S.qz], st[S.qw]));
      const L = plan.line; lineAt(L.pos, L, bot.s, r); lineAt(plan.profile.thrust, L, bot.s, th).normalize(); lineAt(L.tan, L, bot.s, t);
      const f = (x: number): string => x.toFixed(1).padStart(5); const v = new Vector3(st[S.vx], st[S.vy], st[S.vz]);
      console.log(`#${(i / 100).toFixed(2)} s ${f(bot.s)} v ${f(v.dot(t))}/${f(valueAt(plan.profile.speed, L, bot.s))} err x ${f(r.x - st[S.px])} y ${f(r.y - st[S.py])} z ${f(r.z - st[S.pz])} | plan-up ${f(th.x)}${f(th.y)}${f(th.z)} up ${f(up.x)}${f(up.y)}${f(up.z)} off ${(up.angleTo(th) * 57.3).toFixed(0)} | sticks ${f(s.roll)}${f(s.pitch)}${f(s.yaw)}${f(s.throttle)} curv ${(() => { lineAt(L.curv, L, bot.s, t); return f(t.length() * v.lengthSq()); })()} accel ${f(valueAt(plan.profile.accel, L, bot.s))} gain ${bot.pilot.gain.toFixed(2)} acc ${f(st[S.acc_y] * 9.8)} agl ${f(st[S.agl])} bat ${f(st[S.vbat] ?? 0)}`); }
    sim.step(0.01);
  }
}, 60000);
