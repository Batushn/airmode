// Container port: the map is built in node with the real prefabs and the real simulator, then the bot flies both courses through it.
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

const surface = (): unknown => new Proxy({ measureText: (s: string) => ({ width: String(s).length * 10 }) } as Record<string | symbol, unknown>, {
  get: (t, k) => (k in t ? t[k] : () => (String(k).startsWith('create') || k === 'getImageData' ? { addColorStop: () => undefined, data: new Uint8ClampedArray(4) } : undefined)),
  set: (t, k, v) => { t[k] = v; return true; },
});
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, getContext: surface }) });
// Pictures of leaves are not wanted here
vi.stubGlobal('fetch', () => new Promise(() => undefined));
const { mapMeshes, mapSource } = await import('./training.map');
const map = (await import('../src/maps/container-port')).default;
const { MAPS } = await import('../src/maps/index');
const { getPrefab, loadPrefabModules, resolveParams } = await import('../src/world/prefabs/registry');
const { encodeTerrain } = await import('../src/world/terrain/spec');
const { validateMap } = await import('../src/world/validate');
const { resolveCourse } = await import('../src/world/gates');
const { instantiate } = await import('../src/sim/wasm');
const { P, S } = await import('../src/sim/gen');
const { PRESETS, toSimParams } = await import('../src/drone/index');
const { CraftModel } = await import('../src/game/autopilot');
const { flyCourse } = await import('../src/game/bot-flight');
await loadPrefabModules();

const file = 'public/airmode_sim.wasm', real = existsSync(file) && readFileSync(file).length > 100_000;

describe('container port', () => {
  it('uses known prefabs with known parameters', () => {
    expect(new Set(map.objects.map((o) => o.id)).size).toBe(map.objects.length);
    for (const o of map.objects) {
      const d = getPrefab(o.prefab);
      expect(d, `${o.id}: ${o.prefab}`).toBeDefined();
      for (const [k, v] of Object.entries(o.params ?? {})) {
        const s = d!.params?.find((p) => p.key === k);
        expect(s, `${o.id}: ${o.prefab} has no parameter ${k}`).toBeDefined();
        if (s!.type === 'number') { expect(Number(v), `${o.id} ${k}`).toBeGreaterThanOrEqual(s!.min ?? -1e9); expect(Number(v), `${o.id} ${k}`).toBeLessThanOrEqual(s!.max ?? 1e9); }
        if (s!.type === 'select') expect(s!.options!.map((x) => x.value), `${o.id} ${k}`).toContain(String(v));
      }
    }
    for (const s of map.scatter ?? []) for (const i of s.items) expect(getPrefab(i.prefab), i.prefab).toBeDefined();
  }, 60_000);
  it('stays inside its download', () => {
    const list = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')) as Record<'textures' | 'models' | 'skies', Record<string, { bytes: number }>>, bytes = new Map<string, number>();
    const add = (kind: 'textures' | 'models' | 'skies', id: string): void => { const a = list[kind][id]; expect(a, `${kind} ${id}`).toBeDefined(); bytes.set(`${kind} ${id}`, a!.bytes); };
    for (const o of [...map.objects, ...(map.scatter ?? []).flatMap((s) => s.items)]) { const d = getPrefab(o.prefab)!, n = d.needs?.(resolveParams(d, 'params' in o ? o.params : undefined)); n?.textures?.forEach((t) => add('textures', t)); n?.models?.forEach((m) => add('models', m.split('/')[0]!)); }
    for (const l of map.terrain!.layers) add('textures', l.texture);
    add('skies', map.env.sky);
    expect([...bytes.values()].reduce((a, b) => a + b, 0) / 1e6).toBeLessThan(25);
  }, 60_000);
  it('is listed with the same data', () => {
    const entry = MAPS.find((m) => m.id === map.id)!;
    for (const k of ['name', 'blurb', 'category', 'scale', 'difficulty', 'tags', 'drone'] as const) expect(entry[k]).toEqual(map[k]);
    expect(entry.courses).toEqual(map.courses.map(({ id, name, kind, laps, medals, drone }) => ({ id, name, kind, laps, medals, drone })));
    for (const f of [`${map.id}.webp`, `${map.id}-s.webp`]) expect(existsSync(`public/assets/maps/${f}`), f).toBe(true);
  });
  it.skipIf(!real)('has open gates and can be flown', async () => {
    const sim = await instantiate(await WebAssembly.compile(readFileSync(file))), n = 1025, size = map.terrain!.size;
    const heights = (sim.terrain(encodeTerrain(map.terrain!), n, size) as Float32Array).slice(0, n * n);
    const ground = (x: number, z: number): number => {
      const at = (v: number): number => Math.min(n - 1.001, Math.max(0, (v / size + 0.5) * (n - 1))), a = at(x), b = at(z), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, h = (p: number, q: number): number => heights[q * n + p]!;
      return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
    };
    const source = mapSource(map, ground), gates = map.courses.map((c) => resolveCourse(c, source));
    // Only the ship on the roads, far out in the haze, lies outside on purpose
    const problems = validateMap(map, { groundHeight: ground, gates, openings: (id) => source.object(id)?.openings.length ?? 0, objectBounds: (id) => source.object(id)?.world ?? null }).map((p) => p.text.en);
    expect(problems).toHaveLength(1); expect(problems[0]).toContain('roads');
    const placed = { ...map, objects: map.objects.map((o) => (o.snap ? { ...o, snap: false, pos: [o.pos[0], o.pos[1] + ground(o.pos[0], o.pos[2]), o.pos[2]] as [number, number, number] } : o)) };
    sim.setWorld({ meshes: mapMeshes(placed), dynamics: [], heightfield: { heights, materials: new Uint8Array(0), nx: n, nz: n, x0: -size / 2, z0: -size / 2, sx: size, sz: size } });
    const clear = (a: THREE.Vector3, b: THREE.Vector3): boolean => { const d = a.distanceTo(b); return d < 1e-4 || !sim.raycast([a.x, a.y, a.z], [(b.x - a.x) / d, (b.y - a.y) / d, (b.z - a.z) / d], d); };
    map.courses.forEach((c, k) => gates[k]!.forEach((g, i) => {
      for (const u of [-0.33, 0, 0.33]) for (const v of [-0.33, 0, 0.33]) expect(clear(new THREE.Vector3(u * g.size[0], v * g.size[1], 0.6).applyMatrix4(g.matrix), new THREE.Vector3(u * g.size[0], v * g.size[1], -0.6).applyMatrix4(g.matrix)), `${c.id} gate ${i + 1} at ${u}, ${v}`).toBe(true);
    }));
    // Nobody appears inside of something
    for (const s of map.spots!) for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) expect(sim.raycast(s.pos, [...d], 1), s.name.en).toBeNull();
    map.courses.forEach((course, i) => {
      const drone = PRESETS.find((x) => x.id === course.drone)!, p = toSimParams(drone), w = map.env.wind!, start = map.spawns[course.kind === 'race' ? 1 : 0]!;
      p[P['env.wind_x']] = w.x; p[P['env.wind_z']] = w.z; p[P['env.turbulence']] = w.turbulence; p[P['env.gust']] = w.gust;
      sim.setParams(p);
      const spawn = { pos: new THREE.Vector3(start.pos[0], start.pos[1] - p[P['col.body_bottom']]! + 0.012, start.pos[2]), quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), start.yaw * Math.PI / 180) };
      const r = flyCourse(sim, p, new CraftModel(sim, p), course, gates[i]!, { level: 0.6, spawn, drone, map: map.id, clear });
      expect({ id: course.id, crashed: r.crashed, finished: r.finished, misses: r.misses, blocked: r.blocked }, `at ${[S.px, S.py, S.pz].map((k) => sim.state[k]!.toFixed(1))}`).toEqual({ id: course.id, crashed: false, finished: true, misses: 0, blocked: false });
      expect(r.time).toBeGreaterThan(course.medals.author);
      expect(r.time).toBeLessThan(course.medals.silver);
    });
  }, 300_000);
});
