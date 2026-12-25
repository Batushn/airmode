// Pine Run: the map with its whole forest is built in node with the real prefabs and the real simulator, then the bot flies all courses through it.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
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
const { registerPrefabs, getPrefab, resolveParams } = await import('../src/world/prefabs/registry');
const { PLANT_PREFABS, ROCK_PREFABS, WOOD_PREFABS } = await import('../src/world/vegetation/rocks');
registerPrefabs([...ROCK_PREFABS, ...WOOD_PREFABS, ...PLANT_PREFABS]);
const map = (await import('../src/maps/pine-run')).default;
const { ground, heights, RES, SIZE } = await import('../src/maps/pine-run/ground');
const { MAPS } = await import('../src/maps/index');
const { keepOutOf, scatter } = await import('../src/world/scatter');
const { localColliders } = await import('../src/world/collision');
const { composeMatrix } = await import('../src/world/gates');
const { validateMap } = await import('../src/world/validate');
const { resolveCourse } = await import('../src/world/gates');
const { instantiate } = await import('../src/sim/wasm');
const { P, S } = await import('../src/sim/gen');
const { PRESETS, toSimParams } = await import('../src/drone/index');
const { CraftModel } = await import('../src/game/autopilot');
const { flyCourse } = await import('../src/game/bot-flight');
type MapDef = typeof map;

const source = mapSource(map, ground), gates = map.courses.map((c) => resolveCourse(c, source));
const file = 'public/airmode_sim.wasm', real = existsSync(file) && readFileSync(file).length > 100_000;
const out = process.env.LEVELS ? '.cache/pine-flight.txt' : '';
if (out) writeFileSync(out, '');
const log = (...a: unknown[]): void => { if (out) appendFileSync(out, `${a.join(' ')}\n`); };

/** Collision of many plants that share few shapes: every shape is grown once. */
const shapes = new Map<string, ReturnType<typeof localColliders>>();
function plantMeshes(objects: MapDef['objects']): ReturnType<typeof mapMeshes> {
  const all: ReturnType<typeof mapMeshes> = [], v = new THREE.Vector3();
  for (const o of objects) {
    const key = o.prefab + JSON.stringify(o.params ?? {});
    let c = shapes.get(key);
    if (!c) shapes.set(key, (c = localColliders(mapSource({ ...map, objects: [{ ...o, pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 }] }).object(o.id)!.result.colliders)));
    const m = composeMatrix([o.pos[0], o.pos[1] + (o.snap ? ground(o.pos[0], o.pos[2]) : 0), o.pos[2]], o.rot, o.scale);
    for (const q of c) { const positions = new Float32Array(q.positions.length); for (let i = 0; i < positions.length; i += 3) v.fromArray(q.positions, i).applyMatrix4(m).toArray(positions, i); all.push({ positions, indices: q.indices, material: q.material }); }
  }
  return all;
}
/** Everything the scatter plants, as objects of a map of its own. */
function forest(): MapDef['objects'] {
  const keep = keepOutOf(map, gates), nature = new Set(['tree', 'nature', 'rock']), up = new THREE.Vector3(), objects: MapDef['objects'] = [];
  for (const o of map.objects) if (!nature.has(getPrefab(o.prefab)!.category)) { const b = source.object(o.id)!; keep.footprint(b.bounds, b.matrix, 0.3); }
  const land = { height: ground, normal: (x: number, z: number, n: THREE.Vector3) => n.set(ground(x - 0.4, z) - ground(x + 0.4, z), 0.8, ground(x, z - 0.4) - ground(x, z + 0.4)).normalize() };
  for (const [k, s] of map.scatter.entries()) {
    const probe = mapSource({ ...map, objects: s.items.map((i, n) => ({ id: `i${n}`, prefab: i.prefab, pos: [0, 0, 0], params: i.params })) });
    const info = s.items.map((_, n) => { const b = probe.object(`i${n}`)!.bounds, z = b.getSize(up); return { radius: Math.max(z.x, z.z) / 2, height: z.y, organic: true }; });
    const placed = scatter(s, info, land, keep, SIZE / 2 - 2, 0.05);
    log(`scatter ${k}: ${placed.length} of ${s.count}`);
    if (s.collide === false) continue;
    for (const [n, p] of placed.entries()) { const e = new THREE.Euler().setFromRotationMatrix(p.matrix, 'YXZ'), i = s.items[p.item]!; objects.push({ id: `s${k}_${n}`, prefab: i.prefab, params: i.params, pos: p.position.toArray(), rot: [e.x, e.y, e.z].map((q) => (q * 180) / Math.PI) as [number, number, number], scale: p.scale }); }
  }
  return objects;
}

describe('pine run', () => {
  it('uses known prefabs with known parameters', () => {
    expect(new Set(map.objects.map((o) => o.id)).size).toBe(map.objects.length);
    for (const o of [...map.objects, ...map.scatter.flatMap((s) => s.items.map((i) => ({ id: 'scatter', ...i })))]) {
      const d = getPrefab(o.prefab);
      expect(d, `${o.id}: ${o.prefab}`).toBeDefined();
      for (const [k, v] of Object.entries(o.params ?? {})) {
        const s = d!.params?.find((p) => p.key === k);
        expect(s, `${o.id}: ${o.prefab} has no parameter ${k}`).toBeDefined();
        if (s!.type === 'number') { expect(Number(v), `${o.id} ${k}`).toBeGreaterThanOrEqual(s!.min ?? -1e9); expect(Number(v), `${o.id} ${k}`).toBeLessThanOrEqual(s!.max ?? 1e9); }
        if (s!.type === 'select') expect(s!.options!.map((x) => x.value), `${o.id} ${k}`).toContain(String(v));
      }
    }
  }, 600_000);
  it('has no problems', () => {
    const found = validateMap(map, { groundHeight: ground, gates, openings: (id) => source.object(id)?.openings.length ?? 0, objectBounds: (id) => source.object(id)?.world ?? null }).map((p) => p.text.en);
    log(`problems ${JSON.stringify(found)}`);
    expect(found).toEqual([]);
  }, 600_000);
  it('stays inside its budget', () => {
    const list = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')) as Record<'textures' | 'models' | 'skies', Record<string, { bytes: number }>>, bytes = new Map<string, number>();
    const add = (kind: 'textures' | 'models' | 'skies', id: string): void => { const a = list[kind][id]; expect(a, `${kind} ${id}`).toBeDefined(); bytes.set(`${kind} ${kind === 'models' ? id.split('/')[0] : id}`, a!.bytes); };
    for (const o of [...map.objects, ...map.scatter.flatMap((s) => s.items)]) { const d = getPrefab(o.prefab)!, n = d.needs?.(resolveParams(d, o.params)); n?.textures?.forEach((t) => add('textures', t)); n?.models?.forEach((m) => add('models', m)); }
    for (const l of map.terrain!.layers) add('textures', l.texture);
    add('skies', map.env.sky);
    const mb = [...bytes.values()].reduce((a, b) => a + b, 0) / 1e6, count = map.objects.length + map.scatter.reduce((n, s) => n + s.count, 0);
    log(`download ${mb.toFixed(1)} MB: ${[...bytes].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${k} ${(v / 1e6).toFixed(1)}`).join(', ')}`, `\nobjects ${map.objects.length}, with scatter ${count}`);
    expect(mb).toBeLessThan(60);
    expect(count).toBeLessThan(4000);
  }, 600_000);
  it.skipIf(!map.courses.length)('is listed with the same data', () => {
    const entry = MAPS.find((m) => m.id === map.id)!;
    for (const k of ['name', 'blurb', 'category', 'scale', 'difficulty', 'tags', 'drone'] as const) expect(entry[k]).toEqual(map[k]);
    expect(entry.courses).toEqual(map.courses.map(({ id, name, kind, laps, medals, drone }) => ({ id, name, kind, laps, medals, drone })));
  });
  it.skipIf(!real)('can be flown', async () => {
    const sim = await instantiate(await WebAssembly.compile(readFileSync(file)));
    const wood = forest();
    if (process.env.DRAW) draw(wood);
    // Only the trees anybody comes near to
    const near = wood.filter((o) => map.courses.some((c) => c.line!.some((p) => Math.hypot(p[0] - o.pos[0], p[2] - o.pos[2]) < 14)));
    log(`${near.length} things near the lines`);
    sim.setWorld({ meshes: plantMeshes([...map.objects, ...near]), dynamics: [], heightfield: { heights: heights(), materials: new Uint8Array(0), nx: RES, nz: RES, x0: -SIZE / 2, z0: -SIZE / 2, sx: SIZE, sz: SIZE } });
    const clear = (a: THREE.Vector3, b: THREE.Vector3): boolean => { const d = a.distanceTo(b); return d < 1e-4 || !sim.raycast([a.x, a.y, a.z], [(b.x - a.x) / d, (b.y - a.y) / d, (b.z - a.z) / d], d); };
    // Nobody appears inside of something
    for (const s of map.spots!) for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) expect(sim.raycast(s.pos, [...d], 1), s.name.en).toBeNull();
    for (const [i, course] of map.courses.entries()) {
      if (process.env.COURSE && process.env.COURSE !== course.id) continue;
      const drone = PRESETS.find((x) => x.id === course.drone)!, p = toSimParams(drone), w = map.env.wind!;
      p[P['env.wind_x']] = w.x; p[P['env.wind_z']] = w.z; p[P['env.turbulence']] = w.turbulence; p[P['env.gust']] = w.gust;
      sim.setParams(p);
      const { pos: [x, y, z], yaw } = map.spawns[course.id === 'brook' ? 1 : 0]!, top = ground(x, z) + y + 1, floor = top - sim.raycast([x, top, z], [0, -1, 0], 6)!.t;
      const spawn = { pos: new THREE.Vector3(x, floor - p[P['col.body_bottom']]! + 0.012, z), quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (yaw * Math.PI) / 180) };
      for (const level of process.env.LEVELS ? process.env.LEVELS.split(',').map(Number) : [0.6]) {
        const r = flyCourse(sim, p, new CraftModel(sim, p), course, gates[i]!, { level, spawn, drone, map: map.id, clear });
        const at = [S.px, S.py, S.pz].map((k) => sim.state[k]!.toFixed(1)).join(' ');
        if (process.env.LEVELS) { log(course.id, level, JSON.stringify({ t: r.time, laps: r.laps, splits: r.splits.map((q) => +q.toFixed(1)), top: r.topSpeed, dev: r.deviation, fin: r.finished, crash: r.crashed, miss: r.misses, blocked: r.blocked }), at); continue; }
        expect({ id: course.id, crashed: r.crashed, finished: r.finished, misses: r.misses }, `at ${at}`).toEqual({ id: course.id, crashed: false, finished: true, misses: 0 });
      }
    }
  }, 900_000);
});

/** Plan of the map as a picture, to look at the layout without a browser. */
function draw(wood: MapDef['objects']): void {
  const N = 1024, px = new Uint8Array(N * N * 3), at = (v: number): number => (v / (N - 1) - 0.5) * SIZE, to = (v: number): number => Math.round((v / SIZE + 0.5) * (N - 1));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const h = ground(at(i), at(j)), l = Math.max(0, Math.min(1, 0.55 + (ground(at(i) - 1, at(j) - 1) - ground(at(i) + 1, at(j) + 1)) * 0.5)); px.set(h < 0 ? [60, 110, 170] : [70 + h * 6, 110 + h * 4, 60 + h * 5].map((v) => Math.min(255, v * (0.5 + l))), (j * N + i) * 3); }
  const dot = (x: number, z: number, r: number, c: number[]): void => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const u = to(x) + i, v = to(z) + j; if (i * i + j * j <= r * r && u >= 0 && v >= 0 && u < N && v < N) px.set(c, (v * N + u) * 3); } };
  for (const o of wood) dot(o.pos[0], o.pos[2], /^tree/.test(o.prefab) ? 2 : 1, /pine$/.test(o.prefab) ? [20, 60, 30] : /spruce/.test(o.prefab) ? [10, 40, 50] : [160, 160, 150]);
  for (const o of map.objects) dot(o.pos[0], o.pos[2], /^tree/.test(o.prefab) ? 2 : 3, /^tree/.test(o.prefab) ? [40, 100, 20] : /gate/.test(o.prefab) ? [255, 120, 0] : [230, 40, 40]);
  map.courses.forEach((c, k) => { const l = c.line!; for (let i = 0; i + 1 < l.length; i++) for (let t = 0; t < 1; t += 0.05) dot(l[i]![0] + (l[i + 1]![0] - l[i]![0]) * t, l[i]![2] + (l[i + 1]![2] - l[i]![2]) * t, 1, [[255, 200, 40], [90, 150, 255], [255, 90, 220]][k]!); });
  writeFileSync('.cache/pine-plan.ppm', Buffer.concat([Buffer.from(`P6\n${N} ${N}\n255\n`), Buffer.from(px)]));
}
