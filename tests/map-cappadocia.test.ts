// Cappadocia: the map is built in node with the real prefabs, the real terrain generator and the real simulator, then the bot flies the courses.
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
const map = (await import('../src/maps/cappadocia')).default;
const { MAPS } = await import('../src/maps/index');
const { getPrefab, registerPrefabs, resolveParams } = await import('../src/world/prefabs/registry');
{ const r = await import('../src/world/vegetation/rocks'); registerPrefabs(r.ROCK_PREFABS); registerPrefabs(r.WOOD_PREFABS); }
const { validateMap } = await import('../src/world/validate');
const { resolveCourse } = await import('../src/world/gates');
const { keepOutOf, scatter } = await import('../src/world/scatter');
const { encodeTerrain } = await import('../src/world/terrain/spec');
const { instantiate } = await import('../src/sim/wasm');
const { P, S } = await import('../src/sim/gen');
const { PRESETS, toSimParams } = await import('../src/drone/index');
const { CraftModel, planCourse } = await import('../src/game/autopilot');
const { flyCourse, spawnDir } = await import('../src/game/bot-flight');

const file = 'public/airmode_sim.wasm', real = existsSync(file) && readFileSync(file).length > 100_000;
const N = map.terrain!.resolution, SIZE = map.terrain!.size;
/** Metres between the flown line and the nearest leaf. */
const CLEARANCE = 1.5;
const notes: string[] = [], note = (...a: unknown[]): void => { notes.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); if (process.env.NOTES) writeFileSync(process.env.NOTES, `${notes.join('\n')}\n`); };

describe.skipIf(!real)('cappadocia', () => {
  /** Where the bot has really been, x y z in a row, per flight. */
  const flown: { name: string; at: number[] }[] = [];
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
    if (process.env.NOTES) { const by = new Map<string, number>(); for (const o of map.objects) { let n = 0; for (const q of source.object(o.id)!.result.parts) if (!q.range || (q.range[0] <= 150 && q.range[1] > 150)) n += (q.geometry.index?.count ?? q.geometry.getAttribute('position').count) / 3; by.set(o.prefab, (by.get(o.prefab) ?? 0) + n); } note('triangles at 150 m', [...by].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([a, b]) => `${a} ${Math.round(b)}`).join(', ')); }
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
      const { pos: [x, y, z], yaw } = map.spawns[{ peri: 1, guvercin: 2, kale: 3 }[course.id]!]!, top = ground(x, z) + y + 1, floor = top - sim.raycast([x, top, z], [0, -1, 0], 12)!.t;
      note(course.id, 'starts at', floor.toFixed(1));
      const spawn = { pos: new THREE.Vector3(x, floor - p[P['col.body_bottom']]! + 0.012, z), quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (yaw * Math.PI) / 180) };
      for (const level of levels) {
        if (process.env.NOTES && process.env.PLAN) { const q = planCourse(course, gates[i]!, new CraftModel(sim, p), { level, clear, start: { pos: spawn.pos, dir: spawnDir(spawn.quat) } }), [from, to] = process.env.PLAN.split(',').map(Number) as [number, number]; for (let k = 0; k < q.line.n; k += 9) if (q.profile.time[k]! >= from && q.profile.time[k]! <= to) note('plan', q.profile.time[k]!.toFixed(1), ...[0, 1, 2].map((a) => q.line.pos[k * 3 + a]!.toFixed(1)), 'v', q.profile.speed[k]!.toFixed(1)); }
        const r = flyCourse(sim, p, new CraftModel(sim, p), course, gates[i]!, { level, spawn, drone, map: map.id, clear }), at = [S.px, S.py, S.pz].map((k) => sim.state[k]!.toFixed(1)).join(' ');
        note(course.id, level, { gates: gates[i]!.slice(0, 6).map((g) => +g.matrix.elements[13]!.toFixed(1)), t: +r.time.toFixed(2), laps: r.laps.map((q) => +q.toFixed(2)), splits: r.splits.map((q) => +q.toFixed(1)), top: +r.topSpeed.toFixed(1), dev: +r.deviation.toFixed(2), fin: r.finished, crash: r.crashed, miss: r.misses, blocked: r.blocked, plan: +r.planned.toFixed(1) }, at);
        if (r.crashed || !r.finished || r.misses || r.blocked) bad.push([course.id, level, at]);
        { const d = r.recording.data, track: number[] = []; for (let k = 0; k < d.length; k += 12) track.push(d[k + 1]!, d[k + 2]!, d[k + 3]!); flown.push({ name: `${course.id} ${level}`, at: track }); }
        if (process.env.NOTES && process.env.TRACE) { const d = r.recording.data, [from, to] = process.env.TRACE.split(',').map(Number) as [number, number]; for (let k = 0; k < d.length; k += 12 * 6) if (d[k]! >= from && d[k]! <= to) note(...[0, 1, 2, 3].map((q) => d[k + q]!.toFixed(1)), 'above', (d[k + 2]! - ground(d[k + 1]!, d[k + 3]!)).toFixed(1)); }
      }
    }
    if (!process.env.LEVELS) expect(bad).toEqual([]);
  }, 300_000);
  it('has no leaves in the way of the courses', () => {
    // The same planting as in the game, compared twig by twig with the flown lines
    const nature = new Set(['tree', 'nature', 'rock']), plants: { name: string; matrix: THREE.Matrix4; points: Float32Array; reach: number; top: number }[] = [], v = new THREE.Vector3(), keep = keepOutOf(map, gates);
    const land = { height: ground, normal: (x: number, z: number, n: THREE.Vector3) => n.set(ground(x - 0.5, z) - ground(x + 0.5, z), 1, ground(x, z - 0.5) - ground(x, z + 0.5)).normalize() };
    const leafy = (prefab: string): boolean => /^(tree|bush|sapling)_/.test(prefab), crowns = new WeakMap<object, { points: Float32Array; reach: number; top: number }>();
    const crown = (b: NonNullable<ReturnType<typeof source.object>>): { points: Float32Array; reach: number; top: number } => {
      let c = crowns.get(b.result);
      if (!c) { const all: number[] = []; let reach = 0, top = 0; for (const q of b.result.parts) if (!q.range || q.range[0] === 0) { const p = q.geometry.getAttribute('position'); for (let i = 0; i < p.count; i += 2) { all.push(p.getX(i), p.getY(i), p.getZ(i)); reach = Math.max(reach, Math.hypot(p.getX(i), p.getZ(i))); top = Math.max(top, p.getY(i)); } } crowns.set(b.result, (c = { points: new Float32Array(all), reach, top })); }
      return c;
    };
    for (const o of map.objects) {
      if (!nature.has(getPrefab(o.prefab)!.category)) { const b = source.object(o.id)!; keep.footprint(b.bounds, b.matrix, 0.3); }
      else if (leafy(o.prefab)) { const b = source.object(o.id)!; plants.push({ name: o.id, matrix: b.matrix, ...crown(b) }); }
    }
    for (const [k, s] of map.scatter.entries()) {
      const kinds = mapSource({ ...map, objects: s.items.map((i, n) => ({ id: `i${n}`, prefab: i.prefab, pos: [0, 0, 0], params: i.params })) });
      const placed = scatter(s, s.items.map((_, n) => { const z = kinds.object(`i${n}`)!.bounds.getSize(v); return { radius: Math.max(z.x, z.z) / 2, height: z.y, organic: true }; }), land, keep, SIZE / 2 - 2, -Infinity);
      note(`scatter ${k}`, s.items[0]!.prefab, placed.length, 'of', s.count);
      for (const p of placed) if (leafy(s.items[p.item]!.prefab)) plants.push({ name: `scatter ${k} ${s.items[p.item]!.prefab} x${p.scale.toFixed(2)}`, matrix: p.matrix, ...crown(kinds.object(`i${p.item}`)!) });
    }
    const near: string[] = [];
    for (const { name: flight, at } of flown) for (const p of plants) {
      const e = p.matrix.elements, size = Math.hypot(e[0]!, e[1]!, e[2]!), some: number[] = [];
      for (let i = 0; i < at.length; i += 6) if (Math.hypot(at[i]! - e[12]!, at[i + 2]! - e[14]!) < p.reach * size + 3 && at[i + 1]! - e[13]! < p.top * size + 3) some.push(at[i]!, at[i + 1]!, at[i + 2]!);
      if (!some.length) continue;
      let best = 9, where = '';
      for (let i = 0; i < p.points.length; i += 3) { v.fromArray(p.points, i).applyMatrix4(p.matrix); for (let k = 0; k < some.length; k += 3) { const d = Math.hypot(some[k]! - v.x, some[k + 1]! - v.y, some[k + 2]! - v.z); if (d < best) { best = d; where = [some[k]!, some[k + 1]!, some[k + 2]!].map((q) => q.toFixed(1)).join(' '); } } }
      if (best < 2.5) note('plant', best.toFixed(2), p.name, 'at', [e[12]!, e[13]!, e[14]!].map((q) => q.toFixed(1)).join(' '), 'flown', where, 'by', flight);
      if (best < CLEARANCE) near.push(`${p.name} at ${e[12]!.toFixed(1)} ${e[14]!.toFixed(1)}, ${best.toFixed(2)} m from ${flight} at ${where}`);
    }
    if (!process.env.COURSE) expect(near).toEqual([]);
  }, 300_000);
});
