// Red canyon: the map is built in node with the real prefabs, the baked stone and the real simulator, then the bot flies all three courses.
import { existsSync, readFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'fflate';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

const surface = (): unknown => new Proxy({ measureText: (s: string) => ({ width: String(s).length * 10 }) } as Record<string | symbol, unknown>, {
  get: (t, k) => (k in t ? t[k] : () => (String(k).startsWith('create') || k === 'getImageData' ? { addColorStop: () => undefined, data: new Uint8ClampedArray(4) } : undefined)),
  set: (t, k, v) => { t[k] = v; return true; },
});
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, getContext: surface }) });
vi.stubGlobal('fetch', () => new Promise(() => undefined));
const { mapMeshes, mapSource } = await import('./training.map');
await import('../src/world/prefabs/indoor/index');
const map = (await import('../src/maps/red-canyon')).default;
const { rockTiles, farRocks } = await import('../src/maps/red-canyon/prefabs');
const { fromText, skirt } = await import('../src/maps/red-canyon/codec');
const { MAPS } = await import('../src/maps/index');
const { getPrefab, registerPrefabs, resolveParams } = await import('../src/world/prefabs/registry');
{ const r = await import('../src/world/vegetation/rocks'); registerPrefabs(r.ROCK_PREFABS); registerPrefabs(r.WOOD_PREFABS); registerPrefabs(r.PLANT_PREFABS); }
const { packProbes, probeStamp, unpackProbes } = await import('../src/world/baked');
const { validateMap } = await import('../src/world/validate');
const { resolveCourse } = await import('../src/world/gates');
const { instantiate } = await import('../src/sim/wasm');
const { toHalf } = await import('../src/sim/tools');
const { P, S } = await import('../src/sim/gen');
const { PRESETS, toSimParams } = await import('../src/drone/index');
const { CraftModel } = await import('../src/game/autopilot');
const { flyCourse } = await import('../src/game/bot-flight');

const N = 1025, raw = inflateSync(fromText(map.terrain!.sculpt!)), heights = Float32Array.from(new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)), (v) => v / 100);
const ground = (x: number, z: number): number => {
  const fx = Math.min(N - 1.001, Math.max(0, x + 512)), fz = Math.min(N - 1.001, Math.max(0, z + 512)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, h = (a: number, b: number): number => heights[b * N + a]!;
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
};
const source = mapSource(map, ground), gates = map.courses.map((c) => resolveCourse(c, source));
const file = 'public/airmode_sim.wasm', real = existsSync(file) && readFileSync(file).length > 100_000;

describe('red canyon', () => {
  it('has whole stone: indices in range, no stretched triangles, every level there', () => {
    for (const t of [...rockTiles(), ...farRocks()]) for (const l of t.levels) {
      const n = l.position.length / 3, size = t.key.startsWith('far') ? 100 : 48; let worst = 0;
      expect(l.index.reduce((a, b) => Math.max(a, b), 0), t.key).toBeLessThan(n);
      for (let i = 0; i < l.position.length; i += 3) worst = Math.max(worst, -l.position[i]!, l.position[i]! - size, -l.position[i + 2]!, l.position[i + 2]! - size);
      expect(worst, t.key).toBeLessThan(3);
    }
    expect(skirt(rockTiles()[0]!.levels[0]!, 48, 1, 1).position.length).toBeGreaterThan(0);
  });
  it('uses known prefabs with known parameters', () => {
    for (const o of map.objects) {
      const d = getPrefab(o.prefab); expect(d, `${o.id}: ${o.prefab}`).toBeDefined();
      for (const k of Object.keys(o.params ?? {})) expect(d!.params?.some((p) => p.key === k), `${o.id}: ${o.prefab} has no parameter ${k}`).toBe(true);
    }
  });
  it('has no problems', () => {
    expect(validateMap(map, { groundHeight: ground, gates, openings: (id) => source.object(id)?.openings.length ?? 0, objectBounds: (id) => source.object(id)?.world ?? null }).map((p) => p.text.en)).toEqual([]);
  }, 60_000);
  it('stays inside its download', () => {
    const list = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')) as Record<'textures' | 'models' | 'skies', Record<string, { bytes: number }>>, bytes = new Map<string, number>();
    const add = (kind: 'textures' | 'models' | 'skies', id: string): void => { const a = list[kind][id]; expect(a, `${kind} ${id}`).toBeDefined(); bytes.set(`${kind} ${id}`, a!.bytes); };
    for (const o of [...map.objects, ...map.scatter.flatMap((s) => s.items)]) { const d = getPrefab(o.prefab)!, n = d.needs?.(resolveParams(d, o.params)); n?.textures?.forEach((t) => add('textures', t)); n?.models?.forEach((m) => add('models', m)); }
    for (const l of map.terrain!.layers) add('textures', l.texture);
    add('skies', map.env.sky);
    // the stone itself travels as text, three quarters of it with the compression of the server
    const text = ['rock', 'far', 'sculpt', 'paint', 'light'].reduce((s, f) => s + deflateSync(readFileSync(`src/maps/red-canyon/data/${f}.txt`), { level: 6 }).length, 0);
    console.log('assets', [...bytes].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${(v / 1e6).toFixed(2)}`).join(', '), 'text', (text / 1e6).toFixed(2));
    expect(([...bytes.values()].reduce((a, b) => a + b, 0) + text) / 1e6).toBeLessThan(30);
  }, 60_000);
  it('brings its light along', () => {
    const l = unpackProbes(map.probe!.baked!, toHalf);
    expect(l?.stamp, 'run bake/light.ts stamp (or bake) after changing the map').toBe(probeStamp(map));
    const values = Float32Array.from({ length: 8 * 12 }, (_, i) => (i % 4 === 0 ? 0.01 * (1 + i) : -0.006 * (1 + (i % 7))));
    const back = unpackProbes(packProbes([0, 0, 0], [1, 1, 1], [2, 2, 2], values, 'x'), (v) => v)!;
    expect(back.stamp).toBe('x'); expect(back.data.dims).toEqual([2, 2, 2]);
  });
  it('is listed with the same data', () => {
    const entry = MAPS.find((m) => m.id === map.id)!;
    for (const k of ['name', 'blurb', 'category', 'scale', 'difficulty', 'tags', 'drone'] as const) expect(entry[k]).toEqual(map[k]);
    expect(entry.courses).toEqual(map.courses.map(({ id, name, kind, laps, medals, drone }) => ({ id, name, kind, laps, medals, drone })));
  });
  it.skipIf(!real)('can be flown', async () => {
    const sim = await instantiate(await WebAssembly.compile(readFileSync(file)));
    const placed = { ...map, objects: map.objects.map((o) => (o.snap ? { ...o, snap: false, pos: [o.pos[0], o.pos[1] + ground(o.pos[0], o.pos[2]), o.pos[2]] as [number, number, number] } : o)) };
    sim.setWorld({ meshes: mapMeshes(placed, (p) => /^(car|van|caravan|pilot_tent|gear_table|race_gen)/.test(p)), dynamics: [], heightfield: { heights, materials: new Uint8Array(0), nx: N, nz: N, x0: -512, z0: -512, sx: 1024, sz: 1024 } });
    const clear = (a: THREE.Vector3, b: THREE.Vector3): boolean => { const d = a.distanceTo(b); return d < 1e-4 || !sim.raycast([a.x, a.y, a.z], [(b.x - a.x) / d, (b.y - a.y) / d, (b.z - a.z) / d], d); };
    for (const s of map.spots!) for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) expect(sim.raycast(s.pos, [...d], 1), s.name.en).toBeNull();
    map.courses.forEach((course, i) => {
      const drone = PRESETS.find((x) => x.id === course.drone)!, p = toSimParams(drone), w = map.env.wind!, first = new THREE.Vector3().setFromMatrixPosition(gates[i]![0]!.matrix);
      p[P['env.wind_x']] = w.x; p[P['env.wind_z']] = w.z; p[P['env.turbulence']] = w.turbulence; p[P['env.gust']] = w.gust;
      sim.setParams(p);
      const at = map.spawns.map((s) => ({ s, pos: new THREE.Vector3(s.pos[0], ground(s.pos[0], s.pos[2]) + s.pos[1] + 0.1, s.pos[2]) })).sort((a, b) => a.pos.distanceTo(first) - b.pos.distanceTo(first))[0]!;
      const spawn = { pos: at.pos, quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (at.s.yaw * Math.PI) / 180) };
      const r = flyCourse(sim, p, new CraftModel(sim, p), course, gates[i]!, { level: 0.6, spawn, drone, map: map.id, clear, timeout: 200 });
      expect({ id: course.id, crashed: r.crashed, finished: r.finished, misses: r.misses }, `at ${[S.px, S.py, S.pz].map((k) => sim.state[k]!.toFixed(1)).join()}`).toEqual({ id: course.id, crashed: false, finished: true, misses: 0 });
      expect(r.time).toBeGreaterThan(course.medals.author);
      expect(r.time).toBeLessThan(course.medals.bronze);
    });
  }, 180_000);
});
