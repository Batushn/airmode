// Iron Bridge: built in node with the real prefabs and the real simulator, then the bot flies all three courses.
//   NOTES=1 writes .cache/iron-notes.txt, LEVELS=0.6,0.85 flies at other levels, COURSE=gp picks one course, DRAW=1 draws the plan
import { appendFileSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

const surface = (): unknown => new Proxy({ measureText: (s: string) => ({ width: String(s).length * 10 }) } as Record<string | symbol, unknown>, {
  get: (t, k) => (k in t ? t[k] : () => (String(k).startsWith('create') || k === 'getImageData' ? { addColorStop: () => undefined, data: new Uint8ClampedArray(4) } : undefined)),
  set: (t, k, v) => { t[k] = v; return true; },
});
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, getContext: surface }) });
vi.stubGlobal('fetch', () => new Promise(() => undefined));
const { mapMeshes, mapSource } = await import('./training.map');
const { default: map, ground } = await import('../src/maps/iron-bridge');
const { heights, RES, SIZE } = await import('../src/maps/iron-bridge/ground');
const { MAPS } = await import('../src/maps/index');
const { getPrefab, loadPrefabModules, resolveParams } = await import('../src/world/prefabs/registry');
const { validateMap } = await import('../src/world/validate');
const { composeMatrix, resolveCourse } = await import('../src/world/gates');
const { localColliders } = await import('../src/world/collision');
const { instantiate } = await import('../src/sim/wasm');
const { P, S } = await import('../src/sim/gen');
const { PRESETS, toSimParams } = await import('../src/drone/index');
const { CraftModel } = await import('../src/game/autopilot');
const { flyCourse } = await import('../src/game/bot-flight');
await loadPrefabModules();

const NOTES = process.env.NOTES ? '.cache/iron-notes.txt' : '';
if (NOTES) writeFileSync(NOTES, '');
const note = (...a: unknown[]): void => { if (NOTES) appendFileSync(NOTES, `${a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')}\n`); };
// Trees are grown once per kind, everything else is built as it stands
const bare = { ...map, objects: map.objects.filter((o) => o.group !== 'trees') };
const source = mapSource(bare, ground), gates = map.courses.map((c) => resolveCourse(c, source));
const file = 'public/airmode_sim.wasm', real = existsSync(file) && readFileSync(file).length > 100_000;

if (process.env.DRAW) draw();
describe('iron bridge', () => {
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
  }, 60_000);
  it('has no problems', () => {
    const found = validateMap(bare, { groundHeight: ground, gates, openings: (id) => source.object(id)?.openings.length ?? 0, objectBounds: (id) => source.object(id)?.world ?? null }).map((p) => p.text.en);
    note('problems', found);
    expect(found).toEqual([]);
  }, 120_000);
  it('stays inside its budget', () => {
    const list = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')) as Record<'textures' | 'models' | 'skies', Record<string, { bytes: number }>>, bytes = new Map<string, number>();
    const add = (kind: 'textures' | 'models' | 'skies', id: string): void => { const a = list[kind][id]; expect(a, `${kind} ${id}`).toBeDefined(); bytes.set(`${kind} ${kind === 'models' ? id.split('/')[0] : id}`, a!.bytes); };
    for (const o of [...map.objects, ...map.scatter.flatMap((s) => s.items)]) { const d = getPrefab(o.prefab)!, n = d.needs?.(resolveParams(d, o.params)); n?.textures?.forEach((t) => add('textures', t)); n?.models?.forEach((m) => add('models', m)); }
    for (const l of map.terrain!.layers) add('textures', l.texture);
    add('skies', map.env.sky);
    const mb = [...bytes.values()].reduce((a, b) => a + b, 0) / 1e6, count = map.objects.length + map.scatter.reduce((n, s) => n + s.count, 0);
    note('download MB', mb.toFixed(1), [...bytes].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${k} ${(v / 1e6).toFixed(1)}`).join(', '), 'objects', map.objects.length, 'with scatter', count);
    if (NOTES) { const by = new Map<string, number>(); for (const o of bare.objects) { let n = 0; for (const q of source.object(o.id)!.result.parts) if (!q.range || (q.range[0] <= 150 && q.range[1] > 150)) n += (q.geometry.index?.count ?? q.geometry.getAttribute('position').count) / 3; by.set(o.prefab, (by.get(o.prefab) ?? 0) + n); } note('triangles at 150 m', [...by].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([a, b]) => `${a} ${Math.round(b)}`).join(', ')); }
    expect(mb).toBeLessThan(60);
    expect(count).toBeLessThan(4000);
  }, 120_000);
  it('is listed with the same data', () => {
    const entry = MAPS.find((m) => m.id === map.id)!;
    for (const k of ['name', 'blurb', 'category', 'scale', 'difficulty', 'tags', 'drone'] as const) expect(entry[k]).toEqual(map[k]);
    expect(entry.courses).toEqual(map.courses.map(({ id, name, kind, laps, medals, drone }) => ({ id, name, kind, laps, medals, drone })));
    for (const [f, limit] of [[`${map.id}.webp`, 200e3], [`${map.id}-s.webp`, 30e3]] as const) { expect(existsSync(`public/assets/maps/${f}`), f).toBe(true); expect(statSync(`public/assets/maps/${f}`).size).toBeLessThan(limit); }
  });
  it.skipIf(!real)('can be flown', async () => {
        const sim = await instantiate(await WebAssembly.compile(readFileSync(file)));
    // Of the forest only the trees anybody comes near to
    const near = map.objects.filter((o) => o.group === 'trees' && map.courses.some((c) => c.line!.some((p, i, l) => { const q = l[i + 1] ?? p, dx = q[0] - p[0], dz = q[2] - p[2], t = Math.min(1, Math.max(0, ((o.pos[0] - p[0]) * dx + (o.pos[2] - p[2]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p[0] + dx * t - o.pos[0], p[2] + dz * t - o.pos[2]) < 16; })));
    note('trees near the lines', near.length);
    const placed = { ...map, objects: bare.objects.map((o) => (o.snap ? { ...o, snap: false, pos: [o.pos[0], o.pos[1] + ground(o.pos[0], o.pos[2]), o.pos[2]] as [number, number, number] } : o)) };
    const shapes = new Map<string, ReturnType<typeof localColliders>>(), meshes = mapMeshes(placed), v = new THREE.Vector3();
    for (const o of near) {
      const key = o.prefab + JSON.stringify(o.params);
      let c = shapes.get(key);
      if (!c) shapes.set(key, (c = localColliders(mapSource({ ...map, objects: [{ ...o, pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 }] }).object(o.id)!.result.colliders)));
      const m = composeMatrix(o.pos, o.rot, o.scale);
      for (const q of c) { const positions = new Float32Array(q.positions.length); for (let i = 0; i < positions.length; i += 3) v.fromArray(q.positions, i).applyMatrix4(m).toArray(positions, i); meshes.push({ positions, indices: q.indices, material: q.material }); }
    }
    sim.setWorld({ meshes, dynamics: [], heightfield: { heights: heights(), materials: new Uint8Array(0), nx: RES, nz: RES, x0: -SIZE / 2, z0: -SIZE / 2, sx: SIZE, sz: SIZE } });
    const clear = (a: THREE.Vector3, b: THREE.Vector3): boolean => { const d = a.distanceTo(b); return d < 1e-4 || !sim.raycast([a.x, a.y, a.z], [(b.x - a.x) / d, (b.y - a.y) / d, (b.z - a.z) / d], d); };
    if (NOTES) for (const c of map.courses) for (let i = 0; i + 1 < c.line!.length; i++) if (!clear(new THREE.Vector3(...c.line![i]!), new THREE.Vector3(...c.line![i + 1]!))) note(c.id, 'line blocked between', c.line![i]!, c.line![i + 1]!);
    for (const s of map.spots!) for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) expect(sim.raycast(s.pos, [...d], 1), s.name.en).toBeNull();
    map.courses.forEach((c, k) => gates[k]!.forEach((g, i) => {
      for (const u of [-0.33, 0, 0.33]) for (const v of [-0.33, 0, 0.33]) if (!clear(new THREE.Vector3(u * g.size[0], v * g.size[1], 0.6).applyMatrix4(g.matrix), new THREE.Vector3(u * g.size[0], v * g.size[1], -0.6).applyMatrix4(g.matrix))) { note(c.id, 'gate', i, 'blocked at', u, v, 'centre', [12, 13, 14].map((q) => +g.matrix.elements[q]!.toFixed(1))); if (!NOTES) expect(`${c.id} gate ${i + 1}`).toBe('open'); }
    }));
    const levels = process.env.LEVELS ? process.env.LEVELS.split(',').map(Number) : [0.6], bad: unknown[] = [];
    for (const [i, course] of map.courses.entries()) {
      if (process.env.COURSE && process.env.COURSE !== course.id) continue;
      const drone = PRESETS.find((x) => x.id === course.drone)!, p = toSimParams(drone), w = map.env.wind!;
      p[P['env.wind_x']] = w.x; p[P['env.wind_z']] = w.z; p[P['env.turbulence']] = w.turbulence; p[P['env.gust']] = w.gust;
      sim.setParams(p);
      const { pos: [x, y, z], yaw, snap } = map.spawns[course.id === 'cable' ? 0 : 1]!, top = (snap ? ground(x, z) : 0) + y + 1, floor = top - sim.raycast([x, top, z], [0, -1, 0], 12)!.t;
      const spawn = { pos: new THREE.Vector3(x, floor - p[P['col.body_bottom']]! + 0.012, z), quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (yaw * Math.PI) / 180) };
      for (const level of levels) {
        const r = flyCourse(sim, p, new CraftModel(sim, p), course, gates[i]!, { level, spawn, drone, map: map.id, clear }), at = [S.px, S.py, S.pz].map((k) => sim.state[k]!.toFixed(1)).join(' ');
        note(course.id, level, { t: +r.time.toFixed(2), laps: r.laps.map((q) => +q.toFixed(2)), splits: r.splits.map((q) => +q.toFixed(1)), top: +r.topSpeed.toFixed(1), dev: +r.deviation.toFixed(2), fin: r.finished, crash: r.crashed, miss: r.misses, blocked: r.blocked, plan: +r.planned.toFixed(1) }, at);
        if (r.crashed || !r.finished || r.misses || r.blocked) bad.push([course.id, level, at]);
      }
    }
    if (!process.env.LEVELS) expect(bad).toEqual([]);
  }, 600_000);
});

/** Plan of the map as a picture, to look at the layout without a browser. */
function draw(): void {
  const N = 1024, px = new Uint8Array(N * N * 3), at = (v: number): number => (v / (N - 1) - 0.5) * SIZE, to = (v: number): number => Math.round((v / SIZE + 0.5) * (N - 1));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const h = ground(at(i), at(j)), l = Math.max(0, Math.min(1, 0.55 + (ground(at(i) - 1, at(j) - 1) - ground(at(i) + 1, at(j) + 1)) * 0.35)); px.set((h < 0 ? [50 + h * 2, 100 + h * 4, 160 + h * 3] : [90 + h * 1.6, 120 + h * 1.2, 80 + h * 1.4]).map((v) => Math.max(0, Math.min(255, v * (0.5 + l)))), (j * N + i) * 3); }
  const dot = (x: number, z: number, r: number, c: number[]): void => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const u = to(x) + i, v = to(z) + j; if (i * i + j * j <= r * r && u >= 0 && v >= 0 && u < N && v < N) px.set(c, (v * N + u) * 3); } };
  for (const o of map.objects) if (o.group === 'trees') dot(o.pos[0], o.pos[2], 1, /pine|spruce/.test(o.prefab) ? [20, 60, 30] : [70, 110, 20]); else dot(o.pos[0], o.pos[2], 2, /gate/.test(o.prefab) ? [255, 120, 0] : [230, 40, 40]);
  map.courses.forEach((c, k) => { const l = c.line!; for (let i = 0; i + 1 < l.length; i++) for (let t = 0; t < 1; t += 0.02) dot(l[i]![0] + (l[i + 1]![0] - l[i]![0]) * t, l[i]![2] + (l[i + 1]![2] - l[i]![2]) * t, 0, [[255, 220, 40], [120, 200, 255], [255, 90, 220]][k]!); });
  writeFileSync('.cache/iron-plan.ppm', Buffer.concat([Buffer.from(`P6\n${N} ${N}\n255\n`), Buffer.from(px)]));
}
