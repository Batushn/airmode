import { describe, expect, it } from 'vitest';
import { MIN_SCALE, Pace } from '../src/render/pace';

/** A machine: ms of the graphics card for the pixels of a full picture, ms that do not depend on them, ms of the processor. */
interface Machine { pixels: number; fixed: number; cpu: number; hz: number; timer: boolean; fps: number; noise?: number }
function fly(m: Machine | ((t: number) => Machine), seconds: number, p = new Pace()) {
  let frame = 16, gpuSeen = 0, t = 0, seed = 1;
  const steps: { t: number; scale: number }[] = [];
  const window: number[] = [];
  while (t < seconds) {
    const k = typeof m === 'function' ? m(t) : m;
    seed = (seed * 16807) % 2147483647;
    const gpu = (k.fixed + k.pixels * p.scale ** 2) * (1 + (k.noise ?? 0) * (seed / 2147483647 - 0.5)), beat = 1000 / k.hz;
    const wall = Math.ceil(Math.max(gpu, k.cpu, beat) / beat - 1e-6) * beat;
    t += wall / 1000;
    frame += (wall - frame) * Math.min(1, wall * 0.003);
    window.push(gpu); if (window.length > 20) window.shift();
    gpuSeen = [...window].sort((a, b) => a - b)[window.length >> 1]!;
    if (p.update(wall / 1000, frame, k.timer ? gpuSeen : 0, k.fps)) { steps.push({ t, scale: p.scale }); window.length = 0; }
  }
  return { steps, scale: p.scale, late: steps.filter((s) => s.t > seconds / 2).length };
}

describe('automatic resolution', () => {
  it('leaves a fast machine alone', () => {
    expect(fly({ pixels: 5, fixed: 2, cpu: 4, hz: 144, timer: true, fps: 90 }, 60).steps).toEqual([]);
    expect(fly({ pixels: 5, fixed: 2, cpu: 4, hz: 60, timer: false, fps: 90 }, 60).steps).toEqual([]);
  });
  it('finds a resolution that holds within three seconds and stays there', () => {
    const r = fly({ pixels: 24, fixed: 2, cpu: 4, hz: 144, timer: true, fps: 90, noise: 0.15 }, 120);
    expect(r.scale).toBeGreaterThan(0.5); expect(r.scale).toBeLessThan(0.7);
    expect(r.steps[0]!.t).toBeLessThan(1); expect(r.steps.filter((s) => s.t > 3).length).toBeLessThanOrEqual(2);
    expect(r.late).toBe(0);
  });
  it('does not blur the picture when the processor or the geometry is what is slow', () => {
    expect(fly({ pixels: 4, fixed: 2, cpu: 30, hz: 60, timer: true, fps: 60 }, 60).steps).toEqual([]);
    const cpu = fly({ pixels: 4, fixed: 2, cpu: 30, hz: 60, timer: false, fps: 60 }, 60);
    expect(cpu.scale).toBeGreaterThan(0.9);
    expect(fly({ pixels: 2, fixed: 26, cpu: 4, hz: 60, timer: true, fps: 60 }, 25).scale).toBe(1);
  });
  it('does not draw more pictures than the display shows', () => {
    expect(fly({ pixels: 11, fixed: 2, cpu: 4, hz: 60, timer: true, fps: 90 }, 60).steps).toEqual([]);
  });
  it('comes back when the hard part of a map is over', () => {
    const r = fly((t) => ({ pixels: t < 20 ? 30 : 8, fixed: 2, cpu: 4, hz: 60, timer: true, fps: 60 }), 60);
    expect(Math.min(...r.steps.map((s) => s.scale))).toBeLessThan(0.75);
    expect(r.scale).toBe(1);
  });
  it('is not fooled by a place that becomes harder while the picture gets smaller', () => {
    let slow = 0;
    const load = (t: number): Machine => ({ pixels: 22 * (1 + 0.35 * Math.sin(t / 4)), fixed: 1, cpu: 4, hz: 60, timer: true, fps: 60, noise: 0.25 });
    const r = fly(load, 150);
    for (let t = 10, i = 0; t < 150; t += 0.1) { while (r.steps[i + 1] && r.steps[i + 1]!.t < t) i++; if (load(t).pixels * r.steps[i]!.scale ** 2 + 1 > 18) slow++; }
    expect(slow / 1400).toBeLessThan(0.15);
  });
  it('works without a timer, and tries a larger picture less and less often', () => {
    const r = fly({ pixels: 30, fixed: 1, cpu: 4, hz: 60, timer: false, fps: 60 }, 300);
    expect(r.scale).toBeGreaterThanOrEqual(MIN_SCALE); expect(r.scale).toBeLessThan(0.75);
    expect(r.late).toBeLessThanOrEqual(4);
  });
});
