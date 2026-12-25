// Quarry: the map is built in node with the real prefabs and the real simulator, then the bot flies both courses through it.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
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

const map = (await import('../src/maps/quarry')).default;
const { ground, RES, SIZE } = await import('../src/maps/quarry/ground');
const { MAPS } = await import('../src/maps/index');
const { getPrefab, registerPrefabs, resolveParams } = await import('../src/world/prefabs/registry');
{ const r = await import('../src/world/vegetation/rocks'); registerPrefabs(r.ROCK_PREFABS); registerPrefabs(r.WOOD_PREFABS); registerPrefabs(r.PLANT_PREFABS); }
const { validateMap } = await import('../src/world/validate');
const { resolveCourse } = await import('../src/world/gates');
const { instantiate } = await import('../src/sim/wasm');
const { P, S } = await import('../src/sim/gen');
const { PRESETS, toSimParams } = await import('../src/drone/index');
const { CraftModel } = await import('../src/game/autopilot');
const { flyCourse } = await import('../src/game/bot-flight');

const source = mapSource(map, ground), gates = map.courses.map((c) => resolveCourse(c, source));
const file = 'public/airmode_sim.wasm', real = existsSync(file) && readFileSync(file).length > 100_000;

/** Only with LEVELS set: numbers for the designer. */
const note = (...a: unknown[]): void => appendFileSync('.cache/qa/quarry-numbers.txt', `${a.join(' ')}\n`);

describe('quarry', () => {
  it('uses known prefabs with known parameters', () => {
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
  }, 60_000);
  it('has no problems', () => {
    expect(validateMap(map, { groundHeight: ground, gates, openings: (id) => source.object(id)?.openings.length ?? 0, objectBounds: (id) => source.object(id)?.world ?? null }).map((p) => p.text.en)).toEqual([]);
  }, 60_000);
  it('builds without broken numbers', () => {
    for (const o of map.objects) for (const p of source.object(o.id)!.result.parts) expect((p.geometry.getAttribute('position').array as Float32Array).every(Number.isFinite), o.id).toBe(true);
  }, 60_000);
  it('stays inside its download', () => {
    const list = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')) as Record<'textures' | 'models' | 'skies', Record<string, { bytes: number }>>, bytes = new Map<string, number>();
    const add = (kind: 'textures' | 'models' | 'skies', id: string): void => { const a = list[kind][id]; expect(a, `${kind} ${id}`).toBeDefined(); bytes.set(`${kind} ${kind === 'models' ? id.split('/')[0] : id}`, a!.bytes); };
    for (const o of [...map.objects, ...map.scatter!.flatMap((s) => s.items)]) { const d = getPrefab(o.prefab)!, n = d.needs?.(resolveParams(d, o.params)); n?.textures?.forEach((t) => add('textures', t)); n?.models?.forEach((m) => add('models', m)); }
    for (const l of map.terrain!.layers) add('textures', l.texture);
    add('skies', map.env.sky);
    const mb = [...bytes.values()].reduce((a, b) => a + b, 0) / 1e6;
    if (process.env.LEVELS) console.log('download', mb.toFixed(1), 'MB,', [...bytes].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${(v / 1e6).toFixed(1)}`).join(', '));
    expect(mb).toBeLessThan(45);
  }, 60_000);
  it('is listed with the same data', () => {
    const entry = MAPS.find((m) => m.id === map.id)!;
    for (const k of ['name', 'blurb', 'category', 'scale', 'difficulty', 'tags', 'drone'] as const) expect(entry[k]).toEqual(map[k]);
    expect(entry.courses).toEqual(map.courses.map(({ id, name, kind, laps, medals, drone }) => ({ id, name, kind, laps, medals, drone })));
  });
  it.skipIf(!real)('can be flown', async () => {
    const sim = await instantiate(await WebAssembly.compile(readFileSync(file)));
    const placed = { ...map, objects: map.objects.map((o) => (o.snap ? { ...o, snap: false, pos: [o.pos[0], o.pos[1] + ground(o.pos[0], o.pos[2]), o.pos[2]] as [number, number, number] } : o)) };
    const bed = ground;
    const heights = Float32Array.from({ length: RES * RES }, (_, k) => bed(((k % RES) / (RES - 1) - 0.5) * SIZE, (Math.floor(k / RES) / (RES - 1) - 0.5) * SIZE));
    sim.setWorld({ meshes: mapMeshes(placed), dynamics: [], heightfield: { heights, materials: new Uint8Array(0), nx: RES, nz: RES, x0: -SIZE / 2, z0: -SIZE / 2, sx: SIZE, sz: SIZE } });
    const clear = (a: THREE.Vector3, b: THREE.Vector3): boolean => { const d = a.distanceTo(b); return d < 1e-4 || !sim.raycast([a.x, a.y, a.z], [(b.x - a.x) / d, (b.y - a.y) / d, (b.z - a.z) / d], d); };
    // Nobody appears inside of something
    for (const s of map.spots!) for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) expect(sim.raycast(s.pos, [...d], 1), s.name.en).toBeNull();
    for (const [i, course] of map.courses.entries()) {
      const drone = PRESETS.find((x) => x.id === course.drone)!, p = toSimParams(drone), w = map.env.wind!;
      p[P['env.wind_x']] = w.x; p[P['env.wind_z']] = w.z; p[P['env.turbulence']] = w.turbulence; p[P['env.gust']] = w.gust;
      sim.setParams(p);
      const { pos: [x, y, z], yaw } = map.spawns[0]!, top = ground(x, z) + y + 1, floor = top - sim.raycast([x, top, z], [0, -1, 0], 6)!.t;
      const spawn = { pos: new THREE.Vector3(x, floor - p[P['col.body_bottom']]! + 0.012, z), quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (yaw * Math.PI) / 180) };
      for (const level of process.env.LEVELS ? process.env.LEVELS.split(',').map(Number) : [0.6]) {
        const r = flyCourse(sim, p, new CraftModel(sim, p), course, gates[i]!, { level, spawn, drone, map: map.id, clear });
        const at = [S.px, S.py, S.pz].map((k) => sim.state[k]!.toFixed(1)).join(' ');
        if (process.env.LEVELS) { note(course.id, level, JSON.stringify({ t: r.time, laps: r.laps, splits: r.splits.map((q) => +q.toFixed(1)), top: r.topSpeed, dev: r.deviation, fin: r.finished, crash: r.crashed, miss: r.misses, blocked: r.blocked }), at); continue; }
        expect({ id: course.id, crashed: r.crashed, finished: r.finished, misses: r.misses, blocked: r.blocked }, `at ${at}`).toEqual({ id: course.id, crashed: false, finished: true, misses: 0, blocked: false });
        expect(r.time).toBeGreaterThan(course.medals.author);
      }
    }
  }, 180_000);
  it.skipIf(!process.env.LEVELS)('counts', () => {
    let tri = 0; const by = new Map<string, number>();
    for (const o of map.objects) { let n = 0; for (const q of source.object(o.id)!.result.parts) if (!q.range || q.range[0] <= 150 && q.range[1] > 150) n += (q.geometry.index?.count ?? q.geometry.getAttribute('position').count) / 3; tri += n; by.set(o.prefab, (by.get(o.prefab) ?? 0) + n); }
    note('objects', map.objects.length, 'scatter', map.scatter.reduce((a, q) => a + q.count, 0), 'triangles at 150 m', Math.round(tri), [...by].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([a, b]) => `${a} ${Math.round(b)}`).join(', '));
  }, 60_000);
});
