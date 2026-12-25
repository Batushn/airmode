// Whoop House: the map is built in node with the real prefabs and the real simulator, then the bot flies all courses through it.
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
const map = (await import('../src/maps/whoop-house')).default;
const { LAWN } = await import('../src/maps/whoop-house/plan');
const { MAPS } = await import('../src/maps/index');
const { getPrefab, resolveParams } = await import('../src/world/prefabs/registry');
const { validateMap } = await import('../src/world/validate');
const { probeStamp, unpackProbes } = await import('../src/world/baked');
const { resolveCourse } = await import('../src/world/gates');
const { instantiate } = await import('../src/sim/wasm');
const { P, S } = await import('../src/sim/gen');
const { PRESETS, toSimParams } = await import('../src/drone/index');
const { CraftModel } = await import('../src/game/autopilot');
const { flyCourse } = await import('../src/game/bot-flight');

const ground = (): number => LAWN, source = mapSource(map, ground), gates = map.courses.map((c) => resolveCourse(c, source));
const file = 'public/airmode_sim.wasm', real = existsSync(file) && readFileSync(file).length > 100_000;

describe('whoop house', () => {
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
    for (const o of [...map.objects, ...map.scatter.flatMap((s) => s.items)]) { const d = getPrefab(o.prefab)!, n = d.needs?.(resolveParams(d, o.params)); n?.textures?.forEach((t) => add('textures', t)); n?.models?.forEach((m) => add('models', m)); }
    for (const l of map.terrain!.layers) add('textures', l.texture);
    add('skies', map.env.sky);
    const total = [...bytes.values()].reduce((a, b) => a + b, 0) / 1e6;
    expect(total).toBeLessThan(25);
  }, 60_000);
  it('comes with the light of this state of the house', () => {
    // After moving something: src/maps/whoop-house/bake/light.ts. With another stamp the browser would bake for minutes while loading.
    expect(unpackProbes(map.probe!.baked!, (v) => v)?.stamp).toBe(probeStamp(map));
  });
  it('is listed with the same data', () => {
    const entry = MAPS.find((m) => m.id === map.id)!;
    for (const k of ['name', 'blurb', 'category', 'scale', 'difficulty', 'tags', 'drone'] as const) expect(entry[k]).toEqual(map[k]);
    expect(entry.courses).toEqual(map.courses.map(({ id, name, kind, laps, medals, drone }) => ({ id, name, kind, laps, medals, drone })));
  });
  it.skipIf(!real)('can be flown', async () => {
    const sim = await instantiate(await WebAssembly.compile(readFileSync(file)));
    sim.setWorld({ meshes: mapMeshes(map, (p) => /^(townhouse|harbour_house|farmhouse|car)$/.test(p)), dynamics: [], heightfield: { heights: new Float32Array(33 * 33).fill(LAWN), materials: new Uint8Array(0), nx: 33, nz: 33, x0: -40, z0: -40, sx: 80, sz: 80 } });
    const clear = (a: THREE.Vector3, b: THREE.Vector3): boolean => { const d = a.distanceTo(b); return d < 1e-4 || !sim.raycast([a.x, a.y, a.z], [(b.x - a.x) / d, (b.y - a.y) / d, (b.z - a.z) / d], d); };
    // Nobody appears inside of something
    for (const s of map.spots!) for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) expect(sim.raycast(s.pos, [...d], 0.3), s.name.en).toBeNull();
    const [x, y, z] = map.spawns[0]!.pos, floor = y + 0.5 - sim.raycast([x, y + 0.5, z], [0, -1, 0], 2)!.t;
    expect(floor).toBeCloseTo(y, 1);
    const log: string[] = [], bad: string[] = [];
    map.courses.forEach((course, i) => {
      const drone = PRESETS.find((d) => d.id === course.drone)!, p = toSimParams(drone), w = map.env.wind!;
      p[P['env.wind_x']] = w.x; p[P['env.wind_z']] = w.z; p[P['env.turbulence']] = w.turbulence; p[P['env.gust']] = w.gust;
      for (const level of process.env.MAP_REPORT ? [0.6, 0.9] : [0.6]) {
        sim.setParams(p);
        const spawn = { pos: new THREE.Vector3(x, floor - p[P['col.body_bottom']]! + 0.006, z), quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (map.spawns[0]!.yaw * Math.PI) / 180) };
        const r = flyCourse(sim, p, new CraftModel(sim, p), course, gates[i]!, { level, spawn, drone, map: map.id, clear });
        const text = `${course.id} ${level}: ${r.finished ? 'finished' : 'FAILED'} ${r.time.toFixed(2)} laps ${r.laps.map((t) => t.toFixed(1))} splits ${r.splits.length} crash ${r.crashed} miss ${r.misses} blocked ${r.blocked} dev ${r.deviation.toFixed(2)} top ${r.topSpeed.toFixed(1)} plan ${r.planned.toFixed(1)} at ${[S.px, S.py, S.pz].map((k) => sim.state[k]!.toFixed(2))}`;
        log.push(text);
        if (!r.finished || r.crashed || r.misses || r.blocked || (level === 0.6 && r.time < course.medals.author)) bad.push(text);
      }
    });
    if (process.env.MAP_REPORT) writeFileSync(process.env.MAP_REPORT, log.join('\n'));
    expect(bad).toEqual([]);
  }, 180_000);
});
