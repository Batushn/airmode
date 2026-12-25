import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import * as THREE from 'three';
import { PRESETS, toSimParams, computeLayout } from '../src/drone';
import { instantiate } from '../src/sim/wasm';
import { I, S } from '../src/sim/gen';
import { hoverThrottle } from '../src/ui/garage/bench/run';

test('cg', async () => {
  const sim = await instantiate(await WebAssembly.compile(readFileSync(new URL('../public/airmode_sim.wasm', import.meta.url))));
  for (const off of [-45, 0, 45]) {
    const d = { ...PRESETS[0], battery_offset_mm: [off, PRESETS[0].battery_offset_mm[1]] as [number, number] }, l = computeLayout(d), p = toSimParams(d), hover = hoverThrottle(sim, p);
    sim.setWorld(null); sim.setParams(p); sim.reset([0, 500, 0], [0, 0, 0, 1]);
    const u = sim.input; u.fill(0); u[I.link] = 1; u[I.frozen] = 1;
    const go = (s: number) => { for (let k = Math.round(s / 0.004); k > 0; k--) sim.step(0.004); };
    go(0.12); sim.input[I.arm] = 1; go(1); sim.input[I.throttle] = hover; go(0.35); sim.input[I.frozen] = 0; go(1.2);
    const nose = () => { const s = sim.state, f = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(s[S.qx], s[S.qy], s[S.qz], s[S.qw])); return Math.asin(f.y) * 57.3; };
    const m = () => [0, 1, 2, 3].map((i) => sim.state[(S as any)[`motor${i}`] ?? (S as any)[`m${i}`] ?? 0].toFixed(2)).join(' ');
    const out: string[] = [`cg ${(l.cg[2] - l.motors.reduce((a, x) => a + x[1], 0) / 4).toFixed(1)}`, `hover nose ${nose().toFixed(2)}`];
    sim.input[I.throttle] = 1; for (let k = 0; k < 5; k++) { go(0.06); out.push(`up ${nose().toFixed(2)}`); }
    sim.input[I.throttle] = 0; for (let k = 0; k < 6; k++) { go(0.06); out.push(`cut ${nose().toFixed(2)}`); }
    console.log(out.join(' | '));
  }
  expect(1).toBe(1);
}, 60000);
