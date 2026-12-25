// Sümela: the map is built in node with the real prefabs, the real terrain generator and the real simulator, then the bot flies the courses.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'fflate';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { ResolvedGate } from '../src/core/types';

const surface = (): unknown => new Proxy({ measureText: (s: string) => ({ width: String(s).length * 10 }) } as Record<string | symbol, unknown>, {
  get: (t, k) => (k in t ? t[k] : () => (String(k).startsWith('create') || k === 'getImageData' ? { addColorStop: () => undefined, data: new Uint8ClampedArray(4) } : undefined)),
  set: (t, k, v) => { t[k] = v; return true; },
});
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, getContext: surface }) });
// Pictures of leaves are not wanted here
vi.stubGlobal('fetch', () => new Promise(() => undefined));
const { mapMeshes, mapSource } = await import('./training.map');
const map = (await import('../src/maps/sumela')).default;
const { MAPS } = await import('../src/maps/index');
const { getPrefab, registerPrefabs, resolveParams } = await import('../src/world/prefabs/registry');
{ const r = await import('../src/world/vegetation/rocks'); for (const list of [r.ROCK_PREFABS, r.WOOD_PREFABS, r.PLANT_PREFABS]) registerPrefabs(list); }
// Thousands of trees out of a few dozen kinds: grow each kind once, like the game does
for (const id of new Set(map.objects.map((o) => o.prefab))) if (/tree_|sapling|grove|bush/.test(id)) { const d = getPrefab(id)!, grow = d.build.bind(d), grown = new Map<string, ReturnType<typeof grow>>(); d.build = (ctx, p) => { const k = JSON.stringify(p); if (!grown.has(k)) grown.set(k, grow(ctx, p)); return grown.get(k)!; }; }
const { validateMap } = await import('../src/world/validate');
const { resolveCourse } = await import('../src/world/gates');
const { encodeTerrain } = await import('../src/world/terrain/spec');
const { instantiate } = await import('../src/sim/wasm');
const { P, S } = await import('../src/sim/gen');
const { PRESETS, toSimParams } = await import('../src/drone/index');
const { CraftModel, planCourse } = await import('../src/game/autopilot');
const { flyCourse, spawnDir } = await import('../src/game/bot-flight');

const file = 'public/airmode_sim.wasm', real = existsSync(file) && readFileSync(file).length > 100_000;
const N = map.terrain!.resolution, SIZE = map.terrain!.size;
const notes: string[] = [], note = (...a: unknown[]): void => { notes.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); if (process.env.NOTES) writeFileSync(process.env.NOTES, `${notes.join('\n')}\n`); };

describe.skipIf(!real)('sumela', () => {
  let sim: Awaited<ReturnType<typeof instantiate>>, heights: Float32Array, source: ReturnType<typeof mapSource>, gates: ResolvedGate[][];
  const ground = (x: number, z: number): number => {
    const u = Math.min(N - 1.001, Math.max(0, (x / SIZE + 0.5) * (N - 1))), v = Math.min(N - 1.001, Math.max(0, (z / SIZE + 0.5) * (N - 1))), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * N + i;
    return (heights[k]! * (1 - a) + heights[k + 1]! * a) * (1 - b) + (heights[k + N]! * (1 - a) + heights[k + N + 1]! * a) * b;
  };
  beforeAll(async () => {
    sim = await instantiate(await WebAssembly.compile(readFileSync(file)));
    heights = sim.terrain(encodeTerrain(map.terrain!), N, SIZE).slice(0, N * N);
    // The plan is added to what the generator makes, like Terrain does it
    const cm = new Int16Array(inflateSync(Uint8Array.from(atob(map.terrain!.sculpt!), (c) => c.charCodeAt(0))).buffer); for (let i = 0; i < heights.length; i++) heights[i]! += cm[i]! / 100;
    source = mapSource(map, ground); gates = map.courses.map((c) => resolveCourse(c, source));
    if (process.env.NOTES) {
      const kinds = new Map<string, [number, number]>(); for (const o of map.objects) { const t = performance.now(); source.object(o.id); const k = kinds.get(o.prefab) ?? [0, 0]; k[0]++; k[1] += performance.now() - t; kinds.set(o.prefab, k); } note('built', [...kinds].sort((a, b) => b[1][1] - a[1][1]).map(([k, [n, t]]) => `${k} ${n} ${Math.round(t)} ms`).join(', '));
      const { ground: plan } = await import('../src/maps/sumela/plan'); let worst = 0; for (let x = -300; x <= 300; x += 13) for (let z = -300; z <= 300; z += 13) worst = Math.max(worst, Math.abs(ground(x, z) - plan(x, z))); note('plan against generator', worst.toFixed(2));
      for (const id of ['aqueduct', 'bridge', 'fall', 'g_start', 'g_water0']) note(id, source.object(id)!.openings.map((o, i) => { const e = resolveCourse({ gates: [{ object: id, opening: i }] } as never, source)[0]!.matrix.elements; return `${i}: at ${[e[12], e[13], e[14]].map((q) => q!.toFixed(1)).join(' ')} size ${o.size.map((q) => q.toFixed(1)).join('x')}`; }).join(' | '));
    }
  }, 240_000);
  it('uses known prefabs with known parameters', () => {
    expect(new Set(map.objects.map((o) => o.id)).size).toBe(map.objects.length);
    for (const o of [...map.objects, ...map.scatter.flatMap((s) => s.items.map((i) => ({ ...i, id: 'scatter' })))]) {
      const d = getPrefab(o.prefab);
      expect(d, `${o.id}: ${o.prefab}`).toBeDefined();
      for (const [k, v] of Object.entries(o.params ?? {})) {
        const s = d!.params?.find((p) => p.key === k);
        expect(s, `${o.id}: ${o.prefab} has no parameter ${k}`).toBeDefined();
        if (s!.type === 'number') { expect(Number(v), `${o.id} ${k}`).toBeGreaterThanOrEqual(s!.min ?? -1e9); expect(Number(v), `${o.id} ${k}`).toBeLessThanOrEqual(s!.max ?? 1e9); }
        if (s!.type === 'select') expect(s!.options!.map((x) => x.value), `${o.id} ${k}`).toContain(String(v));
      }
    }
  }, 240_000);
  it('has no problems', () => {
    expect(validateMap(map, { groundHeight: ground, gates, openings: (id) => source.object(id)?.openings.length ?? 0, objectBounds: (id) => source.object(id)?.world ?? null }).map((p) => p.text.en)).toEqual([]);
  }, 240_000);
  it('stays inside its budget', () => {
    const list = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')) as Record<'textures' | 'models' | 'skies', Record<string, { bytes: number }>>, bytes = new Map<string, number>();
    const add = (kind: 'textures' | 'models' | 'skies', id: string): void => { const a = list[kind][id]; expect(a, `${kind} ${id}`).toBeDefined(); bytes.set(`${kind} ${kind === 'models' ? id.split('/')[0] : id}`, a!.bytes); };
    for (const o of [...map.objects, ...map.scatter.flatMap((s) => s.items)]) { const d = getPrefab(o.prefab)!, n = d.needs?.(resolveParams(d, o.params)); n?.textures?.forEach((t) => add('textures', t)); n?.models?.forEach((m) => add('models', m)); }
    for (const l of map.terrain!.layers) add('textures', l.texture);
    add('skies', map.env.sky);
    const total = [...bytes.values()].reduce((a, b) => a + b, 0) / 1e6, count = map.objects.length + map.scatter.reduce((n, s) => n + s.count, 0);
    note('download MB', total.toFixed(1), [...bytes].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${k} ${(v / 1e6).toFixed(1)}`).join(', ')); note('objects', map.objects.length, 'with scatter', count);
    expect(total).toBeLessThan(35);
    expect(count).toBeLessThan(4000);
    expect(map.terrain!.ops.length).toBeLessThanOrEqual(64);
    // Where the triangles are, seen from a few places (without what is scattered)
    if (process.env.NOTES) for (const [x, y, z] of [[11, 108, 72], [-46, 172, 34], [-104, 178, 8], [92, 3, 60], [-86, 306, 14], [120, 390, 200]] as const) {
      const by = new Map<string, number>(); let all = 0;
      for (const o of map.objects) { const w = source.object(o.id)!, b = w.world!, d = Math.hypot((b.min.x + b.max.x) / 2 - x, (b.min.y + b.max.y) / 2 - y, (b.min.z + b.max.z) / 2 - z); let n = 0; for (const q of w.result.parts) if (!q.range || (q.range[0] <= d && q.range[1] > d)) n += (q.geometry.index?.count ?? q.geometry.getAttribute('position').count) / 3; by.set(o.prefab, (by.get(o.prefab) ?? 0) + n); all += n; }
      note('triangles from', [x, y, z], Math.round(all / 1e3), 'k', [...by].sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, v]) => `${k} ${Math.round(v / 1e3)}`).join(', '));
    }
  }, 240_000);
  it('is listed with the same data', () => {
    const entry = MAPS.find((m) => m.id === map.id)!;
    for (const k of ['name', 'blurb', 'category', 'scale', 'difficulty', 'tags', 'drone'] as const) expect(entry[k]).toEqual(map[k]);
    expect(entry.courses).toEqual(map.courses.map(({ id, name, kind, laps, medals, drone }) => ({ id, name, kind, laps, medals, drone })));
    for (const [f, limit] of [[`${map.id}.webp`, 200e3], [`${map.id}-s.webp`, 30e3]] as const) { expect(existsSync(`public/assets/maps/${f}`), f).toBe(true); expect(statSync(`public/assets/maps/${f}`).size).toBeLessThan(limit); }
  });
  it('can be flown', async () => {
    const placed = { ...map, objects: map.objects.map((o) => (o.snap ? { ...o, snap: false, pos: [o.pos[0], o.pos[1] + ground(o.pos[0], o.pos[2]), o.pos[2]] as [number, number, number] } : o)) };
    sim.setWorld({ meshes: mapMeshes(placed), dynamics: [], heightfield: { heights, materials: new Uint8Array(0), nx: N, nz: N, x0: -SIZE / 2, z0: -SIZE / 2, sx: SIZE, sz: SIZE } });
    const clear = (a: THREE.Vector3, b: THREE.Vector3): boolean => { const d = a.distanceTo(b); return d < 1e-4 || !sim.raycast([a.x, a.y, a.z], [(b.x - a.x) / d, (b.y - a.y) / d, (b.z - a.z) / d], d); };
    for (const s of map.spots!) { note(s.name.en, 'above ground', (s.pos[1] - ground(s.pos[0], s.pos[2])).toFixed(1)); for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) expect(sim.raycast(s.pos, [...d], 1), s.name.en).toBeNull(); }
    const levels = process.env.LEVELS ? process.env.LEVELS.split(',').map(Number) : [0.6], bad: unknown[] = [];
    for (const [i, course] of map.courses.entries()) {
      if (process.env.COURSE && process.env.COURSE !== course.id) continue;
      const drone = PRESETS.find((x) => x.id === course.drone)!, p = toSimParams(drone), w = map.env.wind!;
      p[P['env.wind_x']] = w.x; p[P['env.wind_z']] = w.z; p[P['env.turbulence']] = w.turbulence; p[P['env.gust']] = w.gust;
      sim.setParams(p);
      const { pos: [x, y, z], yaw, snap } = map.spawns[{ karadag: 1, kemer: 0, altindere: 3 }[course.id]!]!, top = (snap ? ground(x, z) : 0) + y + 1, floor = top - sim.raycast([x, top, z], [0, -1, 0], 12)!.t;
      note(course.id, 'starts at', floor.toFixed(1));
      const spawn = { pos: new THREE.Vector3(x, floor - p[P['col.body_bottom']]! + 0.012, z), quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (yaw * Math.PI) / 180) };
      for (const level of levels) {
        if (process.env.NOTES && process.env.PLAN) { const q = planCourse(course, gates[i]!, new CraftModel(sim, p), { level, clear, start: { pos: spawn.pos, dir: spawnDir(spawn.quat) } }), [from, to] = process.env.PLAN.split(',').map(Number) as [number, number]; for (let k = 0; k < q.line.n; k += 9) if (q.profile.time[k]! >= from && q.profile.time[k]! <= to) note('plan', q.profile.time[k]!.toFixed(1), ...[0, 1, 2].map((a) => q.line.pos[k * 3 + a]!.toFixed(1)), 'v', q.profile.speed[k]!.toFixed(1)); }
        const r = flyCourse(sim, p, new CraftModel(sim, p), course, gates[i]!, { level, spawn, drone, map: map.id, clear }), at = [S.px, S.py, S.pz].map((k) => sim.state[k]!.toFixed(1)).join(' ');
        note(course.id, level, { gates: gates[i]!.slice(0, 6).map((g) => +g.matrix.elements[13]!.toFixed(1)), t: +r.time.toFixed(2), laps: r.laps.map((q) => +q.toFixed(2)), splits: r.splits.map((q) => +q.toFixed(1)), top: +r.topSpeed.toFixed(1), dev: +r.deviation.toFixed(2), fin: r.finished, crash: r.crashed, miss: r.misses, blocked: r.blocked, plan: +r.planned.toFixed(1) }, at);
        if (r.crashed || !r.finished || r.misses || r.blocked) bad.push([course.id, level, at]);
        if (process.env.NOTES && process.env.TRACE) { const d = r.recording.data, [from, to] = process.env.TRACE.split(',').map(Number) as [number, number]; for (let k = 0; k < d.length; k += 12 * 6) if (d[k]! >= from && d[k]! <= to) note(...[0, 1, 2, 3].map((q) => d[k + q]!.toFixed(1)), 'above', (d[k + 2]! - ground(d[k + 1]!, d[k + 3]!)).toFixed(1)); }
      }
    }
    if (!process.env.LEVELS) expect(bad).toEqual([]);
  }, 300_000);
});
