import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import type { RayHit } from '../src/sim/api';
import { MATERIAL_ID } from '../src/sim/gen';
import { DEFAULT_RADIO, SignalModel, type RadioParts } from '../src/game/signal';

let rays = 0;
const free = () => { rays++; return null; };
/** Wall in the plane z = -10, `thick` metres, `top` metres high. */
const wall = (thick: number, top: number, material: number) => (o: number[], d: number[], max: number): RayHit | null => {
  rays++;
  const front = d[2] < 0 ? -10 : -10 - thick;
  if (Math.abs(d[2]) < 1e-6) return null;
  const t = (front - o[2]) / d[2];
  if (t < 0 || t > max || o[1] + d[1] * t > top) return null;
  return { t, normal: [0, 0, 1], material };
};
const level = new Quaternion();
function run(cast: (o: never, d: never, m: number) => RayHit | null, p: Vector3, radio: RadioParts = DEFAULT_RADIO, o: { strength?: number; speed?: number; quat?: Quaternion } = {}) {
  const s = new SignalModel(cast as never, radio);
  s.pilot.set(0, 1.7, 0);
  let min = 1, sum = 0, n = 0;
  for (let i = 0; i < 600; i++) { s.update(1 / 60, p, o.quat ?? level, o.speed ?? 10, o.strength ?? 1); if (i > 120) { min = Math.min(min, s.video); sum += s.video; n++; } }
  return { s, min, mean: sum / n };
}

describe('signal', () => {
  it('is perfect nearby and fades out with distance', () => {
    expect(run(free, new Vector3(20, 5, 0)).min).toBeGreaterThan(0.98);
    let last = 2;
    for (const d of [300, 1000, 3000, 9000]) { const m = run(free, new Vector3(d, 60, 0)).mean; expect(m).toBeLessThanOrEqual(last + 1e-6); last = m; }
    expect(last).toBeLessThan(0.3);
  });
  it('uses few rays', () => {
    rays = 0;
    run(free, new Vector3(20, 5, 0));
    expect(rays).toBeLessThan(10 * 24);
  });
  it('suffers behind concrete, hardly behind a fabric or a tree', () => {
    const p = new Vector3(0, 1.7, -120);
    const weak: RadioParts = { ...DEFAULT_RADIO, range_m: 400 };
    const c = run(wall(0.3, 100, MATERIAL_ID.concrete) as never, p, weak);
    const f = run(wall(0.02, 100, MATERIAL_ID.fabric) as never, p, weak);
    expect(c.s.obstacle).toBeGreaterThan(12);
    expect(f.s.obstacle).toBeLessThan(3);
    expect(c.min).toBeLessThan(f.min - 0.2);
  });
  it('bends over low obstacles', () => {
    const p = new Vector3(0, 1.7, -120);
    expect(run(wall(8, 2.5, MATERIAL_ID.concrete) as never, p).s.obstacle).toBeLessThan(12);
    expect(run(wall(8, 60, MATERIAL_ID.concrete) as never, p).s.obstacle).toBeGreaterThan(25);
  });
  it('loses signal when the antenna points at the pilot', () => {
    const p = new Vector3(600, 1.7, 0);
    const flat = run(free, p, { ...DEFAULT_RADIO, system: 'analog' });
    const tip = run(free, p, { ...DEFAULT_RADIO, system: 'analog' }, { quat: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2) });
    expect(tip.mean).toBeLessThan(flat.mean - 0.1);
  });
  it('degrades analogue gradually and digital late', () => {
    const p = new Vector3(1300, 100, 0);
    expect(run(free, p, { ...DEFAULT_RADIO, system: 'digital' }).mean).toBeGreaterThan(run(free, p, { ...DEFAULT_RADIO, system: 'analog' }).mean + 0.1);
  });
  it('can be switched off and declares failsafe only when the link is gone', () => {
    const far = new Vector3(60000, 100, 0);
    const off = run(free, far, DEFAULT_RADIO, { strength: 0 });
    expect(off.min).toBeCloseTo(1, 9);
    expect(off.s.failsafe).toBe(true);
    expect(run(free, new Vector3(1000, 100, 0)).s.failsafe).toBe(false);
    expect(run(free, new Vector3(1000, 100, 0)).s.lq).toBeGreaterThan(90);
  });
});
