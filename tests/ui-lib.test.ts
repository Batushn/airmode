// Pure helpers of the interface: times, medals, the guess of the graphics preset, plans of courses.
import { describe, expect, it } from 'vitest';
import type { CourseDef, MapDef, Vec3 } from '../src/core/types';
import { coursePlan, gatePoints } from '../src/ui/lib/course';
import { delta, medalFor, parsePct, time } from '../src/ui/lib/format';
import { isSoftwareGpu, rateGpu } from '../src/ui/lib/gpu';

describe('times', () => {
  it('shows minutes only when there are any', () => {
    expect(time(27.342)).toBe('27.342');
    expect(time(67.342)).toBe('1:07.342');
    expect(time(5, 1)).toBe('5.0');
    expect(time(65, 0)).toBe('1:05');
  });
  it('rounds before it splits, so 59.9996 is a full minute', () => expect(time(59.9996)).toBe('1:00.000'));
  it('has a dash for no time and a real minus', () => {
    expect(time(null)).toBe('–'); expect(time(Infinity)).toBe('–');
    expect(delta(-0.2514)).toBe('−0.251'); expect(delta(1.5, 2)).toBe('+1.50');
  });
  it('reads percentages with a decimal comma', () => expect(parsePct('12,5 %')).toBeCloseTo(.125));
});

describe('medals', () => {
  const m = { author: 20, gold: 22, silver: 26, bronze: 32 };
  it('gives the best one that was reached, limits included', () => {
    expect(medalFor(19.9, m)).toBe('author'); expect(medalFor(22, m)).toBe('gold'); expect(medalFor(31, m)).toBe('bronze');
    expect(medalFor(33, m)).toBeUndefined(); expect(medalFor(undefined, m)).toBeUndefined();
  });
});

describe('graphics preset', () => {
  it.each([
    ['NVIDIA GeForce RTX 4070', 8, false, 'ultra'], ['NVIDIA GeForce RTX 3060', 8, false, 'high'], ['NVIDIA GeForce GTX 1050 Ti', 8, false, 'medium'],
    ['AMD Radeon RX 7900 XTX', 16, false, 'ultra'], ['AMD Radeon RX 580', 8, false, 'medium'], ['Intel UHD Graphics 620', 8, false, 'low'],
    ['Apple M1', 8, false, 'medium'], ['Apple M2 Pro', 10, false, 'high'], ['Adreno (TM) 740', 8, true, 'medium'], ['Mali-G57', 8, true, 'low'],
    ['Google SwiftShader', 32, false, 'low'], ['Something new', 16, false, 'medium'], ['Something new', 4, false, 'low'],
    ['NVIDIA GeForce RTX 4070 Laptop GPU', 16, false, 'high'], ['NVIDIA GeForce RTX 2070', 8, false, 'high'], ['NVIDIA GeForce RTX 3080', 16, false, 'ultra'],
    ['NVIDIA GeForce GTX 1650', 12, false, 'medium'], ['NVIDIA GeForce GTX 1660 Ti', 12, false, 'high'], ['NVIDIA GeForce RTX 3050 Laptop GPU', 12, false, 'medium'], ['NVIDIA GeForce MX250', 8, false, 'low'],
    ['AMD Radeon RX 6500 XT', 12, false, 'medium'], ['AMD Radeon RX 7600', 12, false, 'high'], ['Intel Arc A770 Graphics', 16, false, 'high'], ['Intel Arc Graphics', 16, false, 'medium'],
    ['GeForce GTX 980, or similar', 8, false, 'medium'], ['Radeon R9 200 Series, or similar', 8, false, 'medium'], ['Apple GPU', 6, true, 'medium'],
  ] as const)('%s', (name, cores, mobile, want) => expect(rateGpu(name, cores, mobile)).toBe(want));
});

describe('plan of a course', () => {
  const at = (x: number, z: number): Vec3 => [x, 2, z];
  const gate = (pos: Vec3) => ({ pos }) as CourseDef['gates'][number];
  const map = { objects: [{ id: 'g1', kind: 'gate', pos: at(30, 0) }] } as unknown as MapDef;
  const course = { kind: 'race', gates: [gate(at(0, 0)), { object: 'g1' }, gate(at(30, 60)), gate(at(0, 60))] } as unknown as CourseDef;
  it('takes the place of a gate from its object', () => expect(gatePoints(map, course)[1]).toEqual(at(30, 0)));
  it('fits the long side into 100 units and keeps the shape', () => {
    const p = coursePlan(map, course)!;
    expect(p.box).toEqual([-8, -8, 66, 116]);
    expect(p.gates).toHaveLength(4);
    expect(p.length).toBeCloseTo(180);
  });
  it('has nothing to draw for a single gate', () => expect(coursePlan(map, { ...course, gates: course.gates.slice(0, 1) })).toBeNull());
});

describe('software drawing', () => {
  it('knows the renderers that draw on the processor, as gpuOf() names them', () => {
    for (const n of ['SwiftShader Device Subzero', 'Google SwiftShader', 'llvmpipe LLVM 15.0.7, 256 bits', 'Microsoft Basic Render Driver', 'Software Adapter']) expect(isSoftwareGpu(n), n).toBe(true);
  });
  it('leaves real chips alone, also behind a hidden name', () => {
    for (const n of ['Generic Renderer', 'NVIDIA GeForce RTX 3060', 'Apple GPU', 'AMD Radeon Graphics', 'Intel UHD Graphics 620']) expect(isSoftwareGpu(n), n).toBe(false);
    expect(isSoftwareGpu(null)).toBe(false);
  });
});
