// Konak Square: the map is built in node with the real prefabs, the real terrain generator and the real simulator, then the bot flies the courses.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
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
const map = (await import('../src/maps/konak')).default;
const { MAPS } = await import('../src/maps/index');
const { getPrefab, registerPrefabs, resolveParams } = await import('../src/world/prefabs/registry');
{ const r = await import('../src/world/vegetation/rocks'); registerPrefabs(r.ROCK_PREFABS); registerPrefabs(r.WOOD_PREFABS); }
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

describe.skipIf(!real)('konak', () => {
  let sim: Awaited<ReturnType<typeof instantiate>>, heights: Float32Array, source: ReturnType<typeof mapSource>, gates: ResolvedGate[][];
  const ground = (x: number, z: number): number => {
    const u = Math.min(N - 1.001, Math.max(0, (x / SIZE + 0.5) * (N - 1))), v = Math.min(N - 1.001, Math.max(0, (z / SIZE + 0.5) * (N - 1))), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * N + i;
    return (heights[k]! * (1 - a) + heights[k + 1]! * a) * (1 - b) + (heights[k + N]! * (1 - a) + heights[k + N + 1]! * a) * b;
  };
  beforeAll(async () => {
    sim = await instantiate(await WebAssembly.compile(readFileSync(file)));
    heights = sim.terrain(encodeTerrain(map.terrain!), N, SIZE).slice(0, N * N);
    source = mapSource(map, ground); gates = map.courses.map((c) => resolveCourse(c, source));
    note('fountains', source.object('tower')!.openings.map((o, i) => { const e = resolveCourse({ gates: [{ object: 'tower', opening: i }] } as never, source)[0]!.matrix.elements; return `${i}: ${[e[12], e[13], e[14]].map((q) => q!.toFixed(1)).join(' ')} size ${o.size.map((q) => q.toFixed(1)).join('x')}`; }).join(' | '));
  }, 120_000);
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
    note('download MB', total.toFixed(1), [...bytes].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${(v / 1e6).toFixed(1)}`).join(', ')); note('objects', map.objects.length, 'with scatter', count);
    expect(total).toBeLessThan(45);
    expect(count).toBeLessThan(4000);
    expect(map.terrain!.ops.length).toBeLessThanOrEqual(64);
    if (process.env.CAM) for (const [cx, cz] of process.env.CAM.split(';').map((q) => q.split(',').map(Number) as [number, number])) {
      const by = new Map<string, [number, number, number]>(); let sum = 0, cast = 0;
      for (const o of map.objects) { const d = Math.hypot(o.pos[0] - cx, o.pos[2] - cz), e = by.get(o.prefab) ?? [0, 0, 0]; e[2]++; for (const q of source.object(o.id)!.result.parts) if (!q.range || (q.range[0] <= d && q.range[1] > d)) { const n = (q.geometry.index?.count ?? q.geometry.getAttribute('position').count) / 3; e[0] += n; sum += n; if (q.castShadow !== false && d < 160) { e[1] += n; cast += n; } } by.set(o.prefab, e); }
      note('triangles seen from', cx, cz, Math.round(sum), 'casting', Math.round(cast), [...by].sort((a, b) => b[1][0] - a[1][0]).slice(0, 22).map(([a, [n, c, k]]) => `${a}x${k} ${Math.round(n / 1000)}k/${Math.round(c / 1000)}k`).join(', '));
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
    for (const s of map.spots!) { note(s.name.en, 'above ground', (s.pos[1] - Math.max(0, ground(s.pos[0], s.pos[2]))).toFixed(1)); for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) expect(sim.raycast(s.pos, [...d], 1), s.name.en).toBeNull(); }
    if (process.env.SUN) for (const p of [[-28, 0.3, 1], [-33, 0.3, 4], [-30, 0.3, 3], [-26, 0.3, 0]] as [number, number, number][]) for (const e of [0.127, 0.11, 0.14]) { const h = sim.raycast(p, [-0.895, e, 0.427], 400); note('sun', p, e, h ? [0, 1, 2].map((k) => (p[k]! + [-0.895, e, 0.427][k]! * h.t).toFixed(1)) : 'free'); }
    const levels = process.env.LEVELS ? process.env.LEVELS.split(',').map(Number) : [0.6], bad: unknown[] = [];
    for (const [i, course] of map.courses.entries()) {
      if (process.env.COURSE && process.env.COURSE !== course.id) continue;
      const drone = PRESETS.find((x) => x.id === (process.env.DRONE ?? course.drone))!, p = toSimParams(drone), w = map.env.wind!;
      p[P['env.wind_x']] = w.x; p[P['env.wind_z']] = w.z; p[P['env.turbulence']] = w.turbulence; p[P['env.gust']] = w.gust;
      sim.setParams(p);
      const { pos: [x, y, z], yaw } = map.spawns[{ gp: 1, bazaar: 2, clock: 0 }[course.id]!]!, top = Math.max(0, ground(x, z)) + y + 1, floor = top - sim.raycast([x, top, z], [0, -1, 0], 12)!.t;
      note(course.id, 'starts at', floor.toFixed(1));
      const spawn = { pos: new THREE.Vector3(x, floor - p[P['col.body_bottom']]! + 0.012, z), quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (yaw * Math.PI) / 180) };
      for (const level of levels) {
        if (process.env.NOTES && process.env.PLAN) { const q = planCourse(course, gates[i]!, new CraftModel(sim, p), { level, clear, start: { pos: spawn.pos, dir: spawnDir(spawn.quat) } }), [from, to] = process.env.PLAN.split(',').map(Number) as [number, number]; for (let k = 0; k < q.line.n; k += 9) if (q.profile.time[k]! >= from && q.profile.time[k]! <= to) note('plan', q.profile.time[k]!.toFixed(1), ...[0, 1, 2].map((a) => q.line.pos[k * 3 + a]!.toFixed(1)), 'v', q.profile.speed[k]!.toFixed(1)); }
        const r = flyCourse(sim, p, new CraftModel(sim, p), course, gates[i]!, { level, spawn, drone, map: map.id, clear }), at = [S.px, S.py, S.pz].map((k) => sim.state[k]!.toFixed(1)).join(' ');
        note(course.id, level, { gates: gates[i]!.slice(0, 6).map((g) => +g.matrix.elements[13]!.toFixed(1)), t: +r.time.toFixed(2), laps: r.laps.map((q) => +q.toFixed(2)), splits: r.splits.map((q) => +q.toFixed(1)), top: +r.topSpeed.toFixed(1), dev: +r.deviation.toFixed(2), fin: r.finished, crash: r.crashed, miss: r.misses, blocked: r.blocked, plan: +r.planned.toFixed(1) }, at);
        if (r.crashed || !r.finished || r.misses || r.blocked) bad.push([course.id, level, at]);
        { const d = r.recording.data; for (const o of map.objects) if (o.prefab === 'kk_person') { let near = 99; for (let k = 0; k < d.length; k += 12) if (Math.abs(d[k + 2]! - o.pos[1] - 0.9) < 1.6) near = Math.min(near, Math.hypot(d[k + 1]! - o.pos[0], d[k + 3]! - o.pos[2])); if (near < 1.5) { note('a person on the line', course.id, o.id, o.pos, near.toFixed(1)); bad.push([course.id, level, o.id]); } } }
        if (process.env.NOTES && process.env.TRACE) { const d = r.recording.data, [from, to] = process.env.TRACE.split(',').map(Number) as [number, number]; for (let k = 0; k < d.length; k += 12 * 6) if (d[k]! >= from && d[k]! <= to) note(...[0, 1, 2, 3].map((q) => d[k + q]!.toFixed(1)), 'above', (d[k + 2]! - ground(d[k + 1]!, d[k + 3]!)).toFixed(1)); }
      }
    }
    if (!process.env.LEVELS) expect(bad).toEqual([]);
  }, 300_000);
});
