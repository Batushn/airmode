import { it } from 'vitest';
import { CarBody } from '../src/world/prefabs/urban/lib/carbody';
const s = { L: 4.06, W: 1.77, H: 1.46, xf: 0.82, xr: 3.38, R: 0.318, tyre: 0.21, round: 0.075, roundG: 0.06, nose: 0.2, tail: 0.09, belt: 0.98, gw: [0.79, 0.565], gy: [0.96, 1.4], body: [[0.09, 0.2], [0.0, 0.36], [0.0, 0.56], [0.1, 0.72], [0.52, 0.87], [1.02, 0.965], [2.3, 0.99], [3.55, 1.03], [3.92, 1.03], [4.04, 0.8], [4.06, 0.45], [3.96, 0.24]], green: [[0.86, 0.9], [1.62, 1.385], [2.05, 1.465], [2.8, 1.455], [3.55, 1.385], [3.74, 1.33], [3.98, 0.93], [3.9, 0.7], [1.0, 0.7]] } as any;
it('t', () => {
  const b = new CarBody(s) as any; const out: string[] = [];
  for (let k = 0; k < 3; k++) { let t = performance.now(); const n = b.net(1); out.push(`net ${n.length * 2} tris ${(performance.now() - t).toFixed(0)} ms`); t = performance.now(); for (let i = 0; i < 1e5; i++) b.sdf(1 + (i % 7) * 0.3, 0.5, 0.8); out.push(`sdf ${((performance.now() - t) / 100).toFixed(2)} us`); }
  throw new Error(out.join(' | '));
});
