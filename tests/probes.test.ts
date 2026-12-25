import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { BuiltWorld, MapDef, Vec3 } from '../src/core/types';
import type { BakeRequest, CollisionGeometry, ISimTools, ProbeVolumeData } from '../src/sim/api';
import { bakeKey, bakeLights, computeProbes, probeGrid } from '../src/world/probes';

const map = (o: Partial<MapDef> = {}): MapDef => ({
  version: 1, id: 'm', name: { en: '', tr: '' }, author: '', blurb: { en: '', tr: '' }, category: 'freestyle', scale: 'normal', difficulty: 1, tags: [], env: { sky: 's' },
  objects: [], scatter: [], spawns: [{ pos: [0, 0, 0], yaw: 0 }], courses: [], bounds: { radius: 300, ceiling: 100 }, ...o,
});
/** Boxes reduced to their two extreme corners plus one more point: enough for the bounds. */
const boxes = (...list: [Vec3, Vec3][]): CollisionGeometry => ({
  meshes: list.map(([a, b]) => ({ positions: new Float32Array([...a, ...b, a[0], b[1], a[2]]), indices: new Uint32Array([0, 1, 2]), material: 6 })), dynamics: [],
});
const count = (d: Vec3) => d[0] * d[1] * d[2];
const top = (g: { min: Vec3; cell: Vec3; dims: Vec3 }) => g.min.map((v, k) => v + g.cell[k]! * (g.dims[k]! - 1));

describe('probe grid', () => {
  it('covers the objects with a margin and stays below the limits', () => {
    const g = probeGrid(map(), boxes([[-20, 0, -10], [30, 8, 15]]))!;
    expect(g.min[0]).toBeCloseTo(-23); expect(g.min[1]).toBeCloseTo(0); expect(g.min[2]).toBeCloseTo(-13);
    expect(top(g)[0]).toBeCloseTo(33); expect(top(g)[1]).toBeCloseTo(11); expect(top(g)[2]).toBeCloseTo(18);
    expect(count(g.dims)).toBeLessThan(60000);
    for (const q of ['low', 'medium', 'high'] as const) expect(count(probeGrid(map(), boxes([[-500, 0, -500], [500, 90, 500]]), q)!.dims)).toBeLessThan(60000);
  });
  it('is finer indoors', () => {
    const room = boxes([[-5, 0, -4], [5, 2.8, 4]]);
    const g = probeGrid(map({ scale: 'whoop' }), room)!;
    expect(Math.max(...g.cell)).toBeLessThan(0.45);
    expect(Math.max(...probeGrid(map({ scale: 'whoop' }), room, 'low')!.cell)).toBeLessThan(0.65);
  });
  it('spends a limited volume where the objects are', () => {
    const objects = Array.from({ length: 9 }, (_, i) => ({ id: `${i}`, prefab: 'x', pos: [200 + i, 0, 0] as Vec3 }));
    const g = probeGrid(map({ objects }), boxes([[-290, 0, -290], [290, 20, 290]]))!;
    expect(g.min[0]).toBeGreaterThan(100); expect(top(g)[0]).toBeLessThanOrEqual(304.001);
  });
  it('starts at the terrain', () => {
    const geo = boxes([[-10, 48, -10], [10, 60, 10]]);
    geo.heightfield = { heights: new Float32Array(81).fill(50), materials: new Uint8Array(0), nx: 9, nz: 9, x0: -100, z0: -100, sx: 200, sz: 200 };
    expect(probeGrid(map(), geo)!.min[1]).toBeCloseTo(50);
  });
  it('spends its probes inside a whoop room of 6 x 3 x 6 m', () => {
    const g = probeGrid(map({ scale: 'whoop', bounds: { radius: 12, ceiling: 3 } }), boxes([[-3.1, -0.1, -3.1], [3.1, 3.1, 3.1]]))!;
    expect(Math.max(...g.cell)).toBeLessThanOrEqual(0.25);
    expect(Math.min(...g.cell)).toBeGreaterThan(0.15);
    const inside = [6, 3, 6].reduce((a, s, k) => a * (s / g.cell[k]!), 1);
    expect(inside / count(g.dims)).toBeGreaterThan(0.45);
  });
  it('covers a bando of 120 m with cells of about two metres', () => {
    const g = probeGrid(map({ bounds: { radius: 125, ceiling: 90 } }), boxes([[-60, -0.3, -60], [60, 20, 60]]))!;
    expect(g.min[0]).toBeLessThanOrEqual(-60); expect(top(g)[0]).toBeGreaterThanOrEqual(60); expect(top(g)[1]).toBeGreaterThanOrEqual(20);
    expect(Math.max(...g.cell)).toBeLessThan(2.2);
    expect(Math.max(...probeGrid(map({ bounds: { radius: 125, ceiling: 90 } }), boxes([[-60, -0.3, -60], [60, 20, 60]]), 'medium')!.cell)).toBeLessThan(2.8);
  });
  it('finds the buildings on a mountain of 1 km', () => {
    // a slope from 0 to 400 m, huts and masts around (250, 300), trees everywhere
    const n = 101, geo = boxes([[-480, 0, -480], [480, 415, 480]]);
    geo.heightfield = { heights: Float32Array.from({ length: n * n }, (_, i) => (i % n) * 4), materials: new Uint8Array(0), nx: n, nz: n, x0: -500, z0: -500, sx: 1000, sz: 1000 };
    const objects = Array.from({ length: 40 }, (_, i) => ({ id: `${i}`, prefab: 'x', pos: [220 + (i % 8) * 8, 0, 80 + Math.floor(i / 8) * 9] as Vec3, snap: true }));
    objects.push({ id: 'cabin', prefab: 'x', pos: [-400, 0, -400], snap: true });
    const g = probeGrid(map({ scale: 'large', objects, spawns: [{ pos: [250, 0, 90], yaw: 0, snap: true }], bounds: { radius: 520, ceiling: 700 } }), geo)!;
    for (const o of objects.slice(0, 40)) {
      const p = [o.pos[0], (o.pos[0] + 500) * 0.4, o.pos[2]];
      for (const k of [0, 1, 2]) { expect(p[k]).toBeGreaterThanOrEqual(g.min[k]!); expect(p[k]).toBeLessThanOrEqual(top(g)[k]!); }
      // roofs too
      expect(p[1]! + 8).toBeLessThan(top(g)[1]!);
    }
    expect(Math.max(...g.cell)).toBeLessThan(3.2);
    // without any hint the middle of the map is as good as any other place
    expect(probeGrid(map({ scale: 'large', objects: [], spawns: [], bounds: { radius: 520, ceiling: 700 } }), geo)).not.toBeNull();
  });
  it('obeys the map', () => {
    const g = probeGrid(map({ probe: { min: [0, 0, 0], max: [10, 5, 20], cell: 1 } }), boxes())!;
    expect(g).toEqual({ min: [0, 0, 0], cell: [1, 1, 1], dims: [11, 6, 21] });
    expect(count(probeGrid(map({ probe: { min: [0, 0, 0], max: [400, 50, 400], cell: 0.5 } }), boxes())!.dims)).toBeLessThan(60000);
    expect(probeGrid(map(), boxes())).toBeNull();
  });
});

describe('baker and renderer', () => {
  // The baker fits probes next to walls to what the shader does with them (sim/crates/am-world/src/shield.rs). Whoever changes one of these lines changes both.
  it('agree about where and how a surface reads the volume', () => {
    const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\s+/g, ' ');
    const shader = read('src/render/glsl.ts'), baker = read('sim/crates/am-world/src/shield.rs');
    expect(shader).toContain('wp + (n * 0.45 + normalize(amCam.xyz - wp) * 0.3) * amPrInv.w');
    expect(baker).toContain('const OFFSET: [f64; 2] = [0.45, 0.75];');
    expect(shader).toContain('vec3 k = min(len * 0.5 / max(l0, 1e-6), 1.0);');
    expect(shader).toContain('return l0 * ((1.0 - k) / (1.0 + k) + 4.0 * k * pow(q, 1.0 + 2.0 * k));');
    expect(baker).toContain('let k = (0.5 * m / l).min(1.0);');
    expect(baker).toContain('value: l * (a + 4.0 * k * lobe)');
  });
});

const lamp = (o: object, x = 0) => ({ pos: new THREE.Vector3(x, 3, 0), dir: new THREE.Vector3(0, -1, 0), color: new THREE.Color(2, 1, 0.5), def: { type: 'point' as const, pos: [0, 0, 0] as Vec3, color: '#fff', intensity: 1, range: 10, ...o } });

describe('baked lamps', () => {
  const grid = { min: [-5, 0, -5] as Vec3, cell: [1, 1, 1] as Vec3, dims: [11, 5, 11] as Vec3 };
  it('encodes range, drawing mode and cone', () => {
    expect(bakeLights([lamp({ bake: true })], grid, 10)).toEqual([{ pos: [0, 3, 0], color: [20, 10, 5], range: 10 }]);
    expect(bakeLights([lamp({ bake: true, realtime: true })], grid, 1)[0]!.range).toBe(-10);
    expect(bakeLights([lamp({ bake: false, realtime: true }), lamp({}, 500)], grid, 1)).toEqual([]);
    const spot = bakeLights([lamp({ type: 'spot', angle: 90 })], grid, 1);
    expect(spot).toHaveLength(2);
    expect(spot[1]!.range).toBe(0); expect(spot[1]!.pos).toEqual([0, -1, 0]);
    expect(spot[1]!.color[0]).toBeCloseTo(Math.SQRT1_2); expect(spot[1]!.color[1]).toBeGreaterThan(spot[1]!.color[0]);
  });
});

describe('computeProbes', () => {
  const env = { sunDir: [0, 1, 0] as Vec3, sunColor: [1, 1, 1] as Vec3, skySh: [[1, 1, 1]] };
  const fake = (l0 = 0) => {
    const calls: BakeRequest[] = [];
    const bake = async (_: CollisionGeometry, r: BakeRequest): Promise<ProbeVolumeData> => {
      calls.push(r);
      return { min: r.min, max: r.min, dims: r.dims, r: new Uint16Array([l0, 0, 0, 0]), g: new Uint16Array(4), b: new Uint16Array(4) };
    };
    return { calls, tools: { bake } as unknown as ISimTools };
  };
  it('bakes once per geometry and light', async () => {
    const { calls, tools } = fake();
    const world = { def: map(), lights: [lamp({ bake: true })] } as unknown as BuiltWorld;
    const geo = boxes([[-5, 0, -5], [5, 3, 5]]);
    const a = await computeProbes(world, geo, env, tools, { quality: 'low' });
    await new Promise((r) => setTimeout(r, 20));
    // moving objects are not baked and must not matter
    const b = await computeProbes(world, { ...geo, dynamics: [{ id: 1, meshes: geo.meshes }] }, env, tools, { quality: 'low' });
    expect(calls).toHaveLength(1);
    expect(b).toEqual(a);
    expect(calls[0]!.skySh).toHaveLength(9); expect(calls[0]!.points).toHaveLength(1);
    expect(calls[0]!.rays % 16).toBe(0);
    await computeProbes(world, geo, { ...env, sunDir: [0, 0.9, 0.1] }, tools, { quality: 'low' });
    const moved = boxes([[-5, 0, -5], [5, 3, 5]]);
    moved.meshes[0]!.positions[7] = 2.9;
    await computeProbes(world, moved, env, tools, { quality: 'low' });
    expect(calls).toHaveLength(3);
    expect(await computeProbes({ def: map() } as unknown as BuiltWorld, boxes(), env, tools)).toBeNull();
  });
  it('does not keep volumes with unfilled probes', async () => {
    const world = { def: map() } as unknown as BuiltWorld;
    const geo = boxes([[-7, 0, -7], [7, 3, 7]]);
    const broken = fake(0xbc00), good = fake(0x8000);
    for (const { tools } of [broken, broken, good, good]) {
      await computeProbes(world, geo, env, tools, { quality: 'low' });
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(broken.calls).toHaveLength(2);
    expect(good.calls).toHaveLength(1);
  });
  it('gives every scene and light its own key', () => {
    const geo = (): CollisionGeometry => ({
      ...boxes([[-5, 0, -5], [5, 3, 5]], [[1, 0, 1], [2, 1, 2]]),
      heightfield: { heights: new Float32Array(9), materials: new Uint8Array(9), nx: 3, nz: 3, x0: 0, z0: 0, sx: 1, sz: 1 },
    });
    const req = (): BakeRequest => ({
      sunDir: [0, 1, 0], sunColor: [1, 1, 1], skySh: Array.from({ length: 9 }, (_, i) => [i, 0, 0]), min: [0, 0, 0], cell: [1, 1, 1], dims: [2, 3, 4], rays: 64, bounces: 2,
      points: [{ pos: [1, 2, 3], color: [1, 1, 1], range: 5 }, { pos: [3, 2, 1], color: [1, 1, 1], range: 5 }],
    });
    const cases: ((g: CollisionGeometry, r: BakeRequest) => void)[] = [
      () => {}, (g) => g.meshes.reverse(), (g) => { g.meshes.pop(); }, (g) => { g.meshes[0]!.material = 7; }, (g) => { g.meshes[0]!.indices.reverse(); },
      (g) => { const p = g.meshes[0]!.positions; [p[0], p[1]] = [p[1]!, p[0]!]; }, (g) => { g.meshes[1]!.positions[0]! += 1e-4; },
      (g) => { g.heightfield!.heights[8] = 0.01; }, (g) => { g.heightfield!.materials[0] = 1; }, (g) => { g.heightfield!.x0 = 1; }, (g) => { delete g.heightfield; },
      (_, r) => { r.points[0]!.color = [1, 1, 1.01]; }, (_, r) => { r.points[0]!.range = -5; }, (_, r) => { r.points.pop(); }, (_, r) => { r.sunColor = [1, 1.01, 1]; }, (_, r) => { r.skySh[8]![2] = 0.001; },
      (_, r) => { r.dims = [3, 2, 4]; }, (_, r) => { r.min = [0, 0.01, 0]; }, (_, r) => { r.cell = [1, 1, 1.01]; }, (_, r) => { r.rays = 80; }, (_, r) => { r.bounces = 3; },
    ];
    const keys = cases.map((change) => { const g = geo(), r = req(); change(g, r); return bakeKey(g, r); });
    expect(new Set(keys).size).toBe(cases.length);
    expect(bakeKey(geo(), req())).toBe(keys[0]);
  });
  it('hashes unaligned material arrays', () => {
    const geo = (last: number): CollisionGeometry => ({ ...boxes(), heightfield: { heights: new Float32Array(9), materials: new Uint8Array([9, 0, 0, 0, 0, 0, 0, 0, 0, last]).subarray(1), nx: 3, nz: 3, x0: 0, z0: 0, sx: 1, sz: 1 } });
    const r: BakeRequest = { sunDir: [0, 1, 0], sunColor: [0, 0, 0], skySh: [], points: [], min: [0, 0, 0], cell: [1, 1, 1], dims: [2, 2, 2], rays: 64, bounces: 1 };
    expect(bakeKey(geo(1), r)).not.toBe(bakeKey(geo(2), r));
    expect(bakeKey(geo(1), r)).toBe(bakeKey(geo(1), r));
  });
});
