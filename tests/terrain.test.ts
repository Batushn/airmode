import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { TerrainDef } from '../src/core/types';
import type { Engine } from '../src/render/engine';
import type { ISimTools } from '../src/sim/api';
import { decodePaint, decodeSculpt } from '../src/editor/brush';
import { PatchLod } from '../src/world/terrain/lod';
import { encodeHorizon, encodeTerrain } from '../src/world/terrain/spec';
import { Terrain } from '../src/world/terrain/terrain';
import { townTree } from '../src/world/terrain/town';

// Whole maps are generated here, which takes its time on a busy machine
vi.setConfig({ testTimeout: 60_000 });

interface Wasm { memory: WebAssembly.Memory; am_alloc(n: number): number; am_terrain(p: number, len: number, n: number, size: number): number }
let wasm: Wasm;
const generate = (spec: Float32Array, n: number, size: number): Float32Array => {
  const p = wasm.am_alloc(spec.length * 4);
  new Float32Array(wasm.memory.buffer, p, spec.length).set(spec);
  const out = wasm.am_terrain(p, spec.length, n, size); // may move the memory
  return new Float32Array(wasm.memory.buffer, out, n * n * 5).slice();
};
beforeAll(async () => {
  const module = await WebAssembly.compile(readFileSync('public/airmode_sim.wasm'));
  const imports: Record<string, Record<string, () => number>> = {};
  for (const i of WebAssembly.Module.imports(module)) (imports[i.module] ??= {})[i.name] = () => 0;
  wasm = (await WebAssembly.instantiate(module, imports)).exports as unknown as Wasm;
});

const DEF: TerrainDef = {
  size: 256, resolution: 129, horizon: 'plains',
  ops: [
    { op: 'fbm', amp: 14, freq: 0.012, octaves: 5, seed: 3, warp: 0.3 },
    { op: 'path', points: [[-128, 0], [0, 20], [128, -10]], width: 6, falloff: 5, smooth: 20 },
  ],
  layers: [{ texture: 'leafy_grass', grass: 1 }, { texture: 'rock_face_03', slope: [30, 38, 90, 91] }, { texture: 'gravel_ground_01', mask: 'path' }, { texture: 'sand_01', mask: 'paint1' }],
};

/** Enough of the engine for everything that does not draw. */
function engine(): Engine {
  const sun = new THREE.DirectionalLight();
  sun.name = 'sun'; sun.position.set(40, 60, -20);
  const scene = new THREE.Scene();
  scene.add(sun);
  return {
    scene, settings: { quality: 'low', view_distance: 1 }, renderer: { copyTextureToTexture: () => undefined }, materials: { patch: <T>(m: T) => m },
    assets: { textureArray: async (ids: string[]) => ({ ids, infos: ids.map(() => ({ size_m: 2, avg: [0.2, 0.2, 0.1], rough: 0.8 })), albedo: new THREE.Texture(), normal: new THREE.Texture(), arm: new THREE.Texture() }) },
  } as unknown as Engine;
}
const tools = { terrain: async (s: Float32Array, n: number, size: number) => generate(s, n, size) } as unknown as ISimTools;
const make = (def: Partial<TerrainDef> = {}) => Terrain.create({ ...structuredClone(DEF), horizon: 'none', ...def }, engine(), { sky: '' }, tools);

describe('terrain spec', () => {
  it('is a list of records with matching lengths', () => {
    for (const spec of [encodeTerrain(DEF), encodeHorizon(DEF).spec]) {
      let i = 0;
      while (i < spec.length) { expect(spec[i]).toBeGreaterThan(0); i += 2 + spec[i + 1]!; }
      expect(i).toBe(spec.length);
    }
  });
});

describe('terrain queries', () => {
  it('returns the samples exactly and splits cells from (x, z) to (x + 1, z + 1)', async () => {
    const t = await make(), cell = 256 / 128, h = (x: number, z: number) => t.heights[z * 129 + x]!;
    expect(t.height(10 * cell - 128, 20 * cell - 128)).toBeCloseTo(h(10, 20), 4);
    expect(t.height(10.5 * cell - 128, 20.5 * cell - 128)).toBeCloseTo((h(10, 20) + h(11, 21)) / 2, 4);
    expect(t.height(10.75 * cell - 128, 20.25 * cell - 128)).toBeCloseTo(0.25 * h(10, 20) + 0.5 * h(11, 20) + 0.25 * h(11, 21), 4);
  });
  it('goes on without a step at the border', async () => {
    const t = await make({ horizon: 'hills' });
    for (let i = 0; i < 400; i++) {
      const a = (i / 400) * 256 - 128;
      for (const [x, z, dx, dz] of [[a, -128, 0, -1], [a, 128, 0, 1], [-128, a, -1, 0], [128, a, 1, 0]] as const) expect(Math.abs(t.height(x, z) - t.height(x + dx * 0.05, z + dz * 0.05))).toBeLessThan(0.25);
    }
  });
  it('gives normals that match the heights', async () => {
    const t = await make(), n = new THREE.Vector3();
    for (const [x, z] of [[10, 40], [-60, -33], [90, 71]] as const) {
      const e = 2, want = new THREE.Vector3(t.height(x - e, z) - t.height(x + e, z), 2 * e, t.height(x, z - e) - t.height(x, z + e)).normalize();
      expect(t.normal(x, z, n).dot(want)).toBeGreaterThan(0.995);
      expect(n.length()).toBeCloseTo(1, 5);
    }
  });
  it('puts gravel on the road, grass beside it, and tells the physics', async () => {
    const t = await make();
    expect(t.layerWeight(2, 0, 20)).toBeGreaterThan(0.9);
    expect(t.layerWeight(2, 0, 60)).toBe(0);
    expect(t.grassDensity(0, 60)).toBeGreaterThan(0.5);
    expect(t.grassDensity(0, 20)).toBeLessThan(0.1);
    const id = (x: number, z: number) => t.materialIds[Math.round((z / 256 + 0.5) * 128) * 129 + Math.round((x / 256 + 0.5) * 128)];
    expect(id(0, 20)).not.toBe(id(0, 60));
    for (let i = 0; i < 200; i++) {
      const x = Math.sin(i * 7) * 120, z = Math.cos(i * 13) * 120;
      expect([0, 1, 2, 3].reduce((s, l) => s + t.layerWeight(l, x, z), 0)).toBeCloseTo(1, 1);
    }
  });
});

describe('terrain editing', () => {
  it('sculpts, paints and saves in the format of the editor', async () => {
    const t = await make(), before = t.height(30, 30), v = t.version;
    const dab = t.sculpt(({ n, heights }) => { for (let z = 70; z < 90; z++) for (let x = 70; x < 90; x++) heights[z * n + x]! += 5; return { x0: 70, z0: 70, x1: 89, z1: 89 }; });
    expect(dab).toEqual({ x0: 70, z0: 70, x1: 89, z1: 89 });
    expect(t.version).toBeGreaterThan(v);
    expect(t.height(30, 30)).toBeCloseTo(before + 5, 4);
    expect(t.layerWeight(3, -50, -50)).toBe(0);
    t.paint((data) => { for (let z = 100; z < 220; z++) for (let x = 100; x < 220; x++) data[(z * 512 + x) * 4 + 1] = 255; return { x0: 100, z0: 100, x1: 219, z1: 219 }; });
    expect(t.layerWeight(3, -50, -50)).toBeGreaterThan(0.95);

    const saved = t.serialize();
    expect(decodeSculpt(saved.sculpt!, 129)![80 * 129 + 80]).toBeCloseTo(5, 1);
    expect(decodePaint(saved.paint!)![(150 * 512 + 150) * 4 + 1]).toBe(255);
    const again = await make(saved);
    expect(again.height(30, 30)).toBeCloseTo(before + 5, 1);
    expect(again.layerWeight(3, -50, -50)).toBeGreaterThan(0.95);
  });
  it('saves nothing for untouched ground and survives damaged data', async () => {
    expect((await make()).serialize()).toEqual({ sculpt: undefined, paint: undefined });
    const t = await make({ sculpt: 'not base64 at all', paint: '####' });
    expect(t.heights).toEqual(t.generated);
  });
});

describe('town', () => {
  it('stands around the square, never inside, on the ground and out of the streets', async () => {
    const t = await make({ horizon: 'city', ops: [{ op: 'flat', height: 0 }], layers: [{ texture: 'concrete_floor_worn_001' }] });
    const mesh = t.root.getObjectByName('town') as THREE.InstancedMesh, m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), c = new THREE.Vector3();
    expect(mesh.count).toBeGreaterThan(800);
    let last = 0, streets = 0;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m); m.decompose(p, q, s);
      for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const) {
        c.set(a, 0, b).applyMatrix4(m);
        expect(Math.max(Math.abs(c.x), Math.abs(c.z))).toBeGreaterThan(128 + 15);
      }
      const d = Math.hypot(Math.max(Math.abs(p.x) - 128, 0), Math.max(Math.abs(p.z) - 128, 0));
      expect(d).toBeGreaterThanOrEqual(last - 1e-2); last = d;
      expect(Math.abs(p.y - t.height(p.x, p.z))).toBeLessThan(6);
      // cars are lower than any house, everything else keeps the front line of its block
      if (s.y > 2 && townTree(p.x, p.z, t.size / 2, (x, z) => t.wide.townAt(x, z)) === 0.16) streets++;
    }
    expect(streets).toBe(0);
    t.dispose();
  });
});

describe('patches', () => {
  it('leaves flat ground out of the shadows, but no slope that turns away from the sun', () => {
    // flat square with one hill of 1:1 slopes around (30, 10)
    const hill = (x: number, z: number): number => Math.max(0, 6 - Math.max(Math.abs(x - 30), Math.abs(z - 10)));
    const lod = new PatchLod({ n: 257, cell: 0.5, bounds: (x, z, s, out) => { let lo = 1e9, hi = -1e9; for (let b = 0; b <= 16; b++) for (let a = 0; a <= 16; a++) { const h = hill((x + (a * s) / 16) * 0.5 - 64, (z + (b * s) / 16) * 0.5 - 64); lo = Math.min(lo, h); hi = Math.max(hi, h); } out[0] = lo; out[1] = hi; } }, 80, 2000);
    const cam = new THREE.PerspectiveCamera(90, 1, 0.1, 1000); cam.position.set(0, 2, 0); cam.updateMatrixWorld();
    lod.update([cam], cam.position);
    const all = lod.shadowCount(1500), view = lod.patches;
    lod.rise = 0.6;
    lod.update([cam], cam.position);
    const left = lod.shadowCount(1500), a = lod.shadow.getAttribute('terPatch').array;
    expect(lod.patches).toBe(view);
    expect(left).toBeLessThan(all / 10);
    for (const [x, z] of [[25, 10], [35, 10], [30, 5], [30, 15]] as const) {
      const lx = (x + 64) * 2, lz = (z + 64) * 2;
      expect(Array.from({ length: left }, (_, i) => i).some((i) => { const s = lod.quads * a[i * 4 + 2]!; return lx >= a[i * 4]! && lx <= a[i * 4]! + s && lz >= a[i * 4 + 1]! && lz <= a[i * 4 + 1]! + s; }), `${x} ${z}`).toBe(true);
    }
  });
  it('cover the ground once, fine ones near the camera', () => {
    const lod = new PatchLod({ n: 129, cell: 2, bounds: (_x, _z, _s, out) => { out[0] = -5; out[1] = 5; } }, 40, 8000);
    const cam = new THREE.PerspectiveCamera(90, 1, 0.1, 5000);
    cam.position.set(0, 60, 0); cam.lookAt(0, 0, -0.001); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    lod.update([cam], cam.position);
    const a = lod.view.getAttribute('terPatch').array, seen = new Map<string, number>();
    // lattice cells below the camera (it looks straight down on +-60 m) are drawn by exactly one patch
    for (let i = 0; i < lod.patches; i++) for (let z = 0; z < lod.quads; z++) for (let x = 0; x < lod.quads; x++) {
      const s = a[i * 4 + 2]!, x0 = a[i * 4]! + x * s, z0 = a[i * 4 + 1]! + z * s;
      for (let q = 0; q < s; q++) for (let p = 0; p < s; p++) { const k = `${x0 + p},${z0 + q}`; seen.set(k, (seen.get(k) ?? 0) + 1); }
    }
    for (let z = 40; z < 88; z++) for (let x = 40; x < 88; x++) expect(seen.get(`${x},${z}`)).toBe(1);
    expect(a[2]).toBe(1);
  });
});
