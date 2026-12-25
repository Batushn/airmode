// Warehouse 12: the map is built in node with the real prefabs and the real simulator, then the bot flies all courses through it.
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
await import('../src/world/prefabs/indoor/index');
const map = (await import('../src/maps/warehouse-12')).default;
const SIZE = 420, RES = 129, ground = (): number => -1.2;
const { MAPS } = await import('../src/maps/index');
const { getPrefab, resolveParams } = await import('../src/world/prefabs/registry');
const { validateMap } = await import('../src/world/validate');
const { resolveCourse } = await import('../src/world/gates');
const { instantiate } = await import('../src/sim/wasm');
const { P, S } = await import('../src/sim/gen');
const { PRESETS, toSimParams } = await import('../src/drone/index');
const { CraftModel } = await import('../src/game/autopilot');
const { flyCourse } = await import('../src/game/bot-flight');

const source = mapSource(map, ground), gates = map.courses.map((c) => resolveCourse(c, source));
const file = 'public/airmode_sim.wasm', real = existsSync(file) && readFileSync(file).length > 100_000;

describe('warehouse-12', () => {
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
    expect([...bytes.values()].reduce((a, b) => a + b, 0) / 1e6).toBeLessThan(45);
  }, 60_000);
  it('is listed with the same data', () => {
    const entry = MAPS.find((m) => m.id === map.id)!;
    for (const k of ['name', 'blurb', 'category', 'scale', 'difficulty', 'tags', 'drone'] as const) expect(entry[k]).toEqual(map[k]);
    expect(entry.courses).toEqual(map.courses.map(({ id, name, kind, laps, medals, drone }) => ({ id, name, kind, laps, medals, drone })));
  });
  it('parks its forklifts clear of everything else', () => {
    const box = (o: (typeof map.objects)[number]): THREE.Box3 => {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(...o.pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...((o.rot ?? [0, 0, 0]).map((d) => (d * Math.PI) / 180) as [number, number, number]), 'YXZ')), new THREE.Vector3(1, 1, 1)), b = new THREE.Box3();
      for (const p of source.object(o.id)!.result.parts) { p.geometry.computeBoundingBox(); b.union(p.geometry.boundingBox!.clone().applyMatrix4(m)); }
      return b;
    };
    const small = map.objects.filter((o) => /^(w12_lot|w12_gate|w12_rack|w12_dock|pallet_stack|belt_conveyor|cable_drum|moving_boxes|cone|finish_arch|workbench|vending_machine|water_cooler)$/.test(o.prefab)).map((o) => [o.id, box(o)] as const);
    for (const f of map.objects.filter((o) => o.prefab === 'forklift')) { const b = box(f).expandByScalar(-0.05); expect(small.filter(([, q]) => q.intersectsBox(b)).map(([id]) => id), `${f.id} ${JSON.stringify([b.min.toArray(), b.max.toArray()].map((v) => v.map((x) => +x.toFixed(1))))}`).toEqual([]); }
  });
  it.skipIf(!process.env.COUNT)('counts its triangles', () => {
    const by = new Map<string, [number, number, number]>();
    for (const o of map.objects) { const e = by.get(o.prefab) ?? [0, 0, 0]; e[0]++; for (const p of source.object(o.id)!.result.parts) { const n = (p.geometry.index?.count ?? p.geometry.getAttribute('position').count) / 3; if (!p.range?.[0]) e[1] += n; if ((p.range?.[1] ?? 1e9) > 60 && !p.range?.[0]) e[2] += n; } by.set(o.prefab, e); }
    console.log([...by].sort((a, b) => b[1][1] - a[1][1]).slice(0, 24).map(([k, v]) => `${k} x${v[0]} near ${Math.round(v[1])} beyond 60 m ${Math.round(v[2])}`).join('\n'));
  }, 60_000);
  it.skipIf(!real)('can be flown', async () => {
    const sim = await instantiate(await WebAssembly.compile(readFileSync(file)));
    const placed = { ...map, objects: map.objects.map((o) => (o.snap ? { ...o, snap: false, pos: [o.pos[0], o.pos[1] + ground(), o.pos[2]] as [number, number, number] } : o)) };
    const heights = Float32Array.from({ length: RES * RES }, () => ground());
    sim.setWorld({ meshes: mapMeshes(placed, (p) => /^glass_tower/.test(p)), dynamics: [], heightfield: { heights, materials: new Uint8Array(0), nx: RES, nz: RES, x0: -SIZE / 2, z0: -SIZE / 2, sx: SIZE, sz: SIZE } });
    const clear = (a: THREE.Vector3, b: THREE.Vector3): boolean => { const d = a.distanceTo(b); return d < 1e-4 || !sim.raycast([a.x, a.y, a.z], [(b.x - a.x) / d, (b.y - a.y) / d, (b.z - a.z) / d], d); };
    // Nobody appears inside of something
    for (const s of map.spots!) for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) expect(sim.raycast(s.pos, [...d], 1), s.name.en).toBeNull();
    const w = map.env.wind!;
    map.courses.forEach((course, i) => {
      if (process.env.COURSE && process.env.COURSE !== course.id) return;
      const drone = PRESETS.find((x) => x.id === course.drone)!, p = toSimParams(drone);
      p[P['env.wind_x']] = w.x; p[P['env.wind_z']] = w.z; p[P['env.turbulence']] = w.turbulence; p[P['env.gust']] = w.gust;
      const s = map.spawns[course.id === 'hatch' ? 1 : 0]!, [x, y, z] = s.pos, floor = y + 1 - sim.raycast([x, y + 1, z], [0, -1, 0], 6)!.t;
      sim.setParams(p);
      const spawn = { pos: new THREE.Vector3(x, floor - p[P['col.body_bottom']]! + 0.012, z), quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (s.yaw * Math.PI) / 180) };
      const r = flyCourse(sim, p, new CraftModel(sim, p), course, gates[i]!, { level: Number(process.env.LEVEL ?? 0.6), spawn, drone, map: map.id, clear });
      expect.soft({ id: course.id, crashed: r.crashed, finished: r.finished, misses: r.misses, blocked: r.blocked }, `at ${[S.px, S.py, S.pz].map((k) => sim.state[k]!.toFixed(1))}, ${r.splits.length} gates, ${r.time.toFixed(1)} s`).toEqual({ id: course.id, crashed: false, finished: true, misses: 0, blocked: false });
      if (process.env.FLY) console.log(course.id, `level ${process.env.LEVEL ?? 0.6}: ${r.finished ? 'finished' : 'not finished'} ${r.time.toFixed(2)} s, laps ${r.laps.map((v) => v.toFixed(1))}, top ${r.topSpeed.toFixed(1)} m/s, off the line ${r.deviation.toFixed(1)} m`);
    });
  }, 180_000);
});
