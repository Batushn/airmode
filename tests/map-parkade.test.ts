// Parkade: the map is built in node with the real prefabs and the real simulator, then the bot flies all courses through it.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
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
const map = (await import('../src/maps/parkade')).default;
const SIZE = 360, RES = 129, ground = (): number => -0.06;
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

describe('parkade', () => {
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
  }, 240_000);
  it('has no problems', () => {
    expect(validateMap(map, { groundHeight: ground, gates, openings: (id) => source.object(id)?.openings.length ?? 0, objectBounds: (id) => source.object(id)?.world ?? null }).map((p) => p.text.en)).toEqual([]);
  }, 240_000);
  it('builds without broken numbers', () => {
    for (const o of map.objects) for (const p of source.object(o.id)!.result.parts) expect((p.geometry.getAttribute('position').array as Float32Array).every(Number.isFinite), o.id).toBe(true);
  }, 240_000);
  it('stays inside its download', () => {
    const list = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')) as Record<'textures' | 'models' | 'skies', Record<string, { bytes: number }>>, bytes = new Map<string, number>();
    const add = (kind: 'textures' | 'models' | 'skies', id: string): void => { const a = list[kind][id]; expect(a, `${kind} ${id}`).toBeDefined(); bytes.set(`${kind} ${kind === 'models' ? id.split('/')[0] : id}`, a!.bytes); };
    for (const o of [...map.objects, ...map.scatter!.flatMap((s) => s.items)]) { const d = getPrefab(o.prefab)!, n = d.needs?.(resolveParams(d, o.params)); n?.textures?.forEach((t) => add('textures', t)); n?.models?.forEach((m) => add('models', m)); }
    for (const l of map.terrain!.layers) add('textures', l.texture);
    add('skies', map.env.sky);
    expect([...bytes.values()].reduce((a, b) => a + b, 0) / 1e6).toBeLessThan(45);
  }, 240_000);
  it('is listed with the same data', () => {
    const entry = MAPS.find((m) => m.id === map.id)!;
    for (const k of ['name', 'blurb', 'category', 'scale', 'difficulty', 'tags', 'drone'] as const) expect(entry[k]).toEqual(map[k]);
    expect(entry.courses).toEqual(map.courses.map(({ id, name, kind, laps, medals, drone }) => ({ id, name, kind, laps, medals, drone })));
  });
  it('begins its races in front of the first gate', () => {
    // The rule of Session.findStart
    const starts = gates.map(([gate]) => {
      const score = map.spawns.map((x) => {
        const pos = new THREE.Vector3(...x.pos), local = pos.clone().applyMatrix4(gate!.inverse), to = new THREE.Vector3().setFromMatrixPosition(gate!.matrix).sub(pos).normalize();
        const facing = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), (x.yaw * Math.PI) / 180).dot(to);
        return local.length() * (local.z > 0 || gate!.both ? 1 : 3) * (facing > 0.3 ? 1 : 2.5);
      });
      return score.indexOf(Math.min(...score));
    });
    expect(starts).toEqual([1, 1, 2]);
  });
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
      const s = map.spawns[course.id === 'crown' ? 2 : 1]!, [x, y, z] = s.pos, floor = y + 1 - sim.raycast([x, y + 1, z], [0, -1, 0], 6)!.t;
      sim.setParams(p);
      const spawn = { pos: new THREE.Vector3(x, floor - p[P['col.body_bottom']]! + 0.012, z), quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (s.yaw * Math.PI) / 180) };
      const r = flyCourse(sim, p, new CraftModel(sim, p), course, gates[i]!, { level: Number(process.env.LEVEL ?? 0.6), spawn, drone, map: map.id, clear });
      expect.soft({ id: course.id, crashed: r.crashed, finished: r.finished, misses: r.misses, blocked: r.blocked }, `at ${[S.px, S.py, S.pz].map((k) => sim.state[k]!.toFixed(1))}, ${r.splits.length} gates, ${r.time.toFixed(1)} s`).toEqual({ id: course.id, crashed: false, finished: true, misses: 0, blocked: false });
      if (process.env.FLY) writeFileSync(process.env.FLY, `${course.id} level ${process.env.LEVEL ?? 0.6}: ${r.finished ? 'finished' : 'not finished'} ${r.time.toFixed(2)} s, laps ${r.laps.map((v) => v.toFixed(1))}, top ${r.topSpeed.toFixed(1)} m/s, off the line ${r.deviation.toFixed(1)} m\n`, { flag: 'a' });
    });
  }, 600_000);
});
