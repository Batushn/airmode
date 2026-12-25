// Bando 9: the list of objects and courses, the way through every gate and the download. The bot flies the courses in the game itself.
import { existsSync, readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import map from '../src/maps/bando-9';
import { MAPS } from '../src/maps/index';
import { getPrefab, registerPrefabs, resolveParams } from '../src/world/prefabs/registry';
import { resolveCourse } from '../src/world/gates';
import { PLANT_PREFABS } from '../src/world/vegetation/rocks';
import { validateMap } from '../src/world/validate';
import { newSim } from './training.helpers';
import { mapGates, mapMeshes, mapSource } from './training.map';

registerPrefabs(PLANT_PREFABS);
// Pictures of leaves are not wanted here, and the paint of the vehicles goes to an empty canvas
vi.stubGlobal('fetch', () => new Promise(() => undefined));
const blank: unknown = new Proxy(() => blank, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' || k === 'height' ? 64 : blank), set: () => true, apply: () => blank });
vi.stubGlobal('document', { createElement: () => blank });

describe('bando 9', () => {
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
    for (const s of map.scatter!) for (const i of s.items) expect(getPrefab(i.prefab), i.prefab).toBeDefined();
  });
  it('has no problems but the wanted turn into the pipe bridge', () => {
    const source = mapSource(map);
    expect(validateMap(map, { groundHeight: () => 0, gates: mapGates(map), openings: (id) => source.object(id)?.openings.length ?? 0 }).map((p) => p.text.en)).toEqual(['“Floor by floor”: gate 3 seems to face the wrong way.']);
  }, 60_000);
  it('leaves every gate open', async () => {
    const sim = await newSim(), source = mapSource(map);
    sim.setWorld({ meshes: mapMeshes(map), dynamics: [] });
    for (const c of map.courses) resolveCourse(c, source).forEach((g, i) => {
      for (const u of [-0.33, 0, 0.33]) for (const v of [-0.33, 0, 0.33]) {
        const a = new Vector3(u * g.size[0], v * g.size[1], 0.6).applyMatrix4(g.matrix), d = new Vector3(u * g.size[0], v * g.size[1], -0.6).applyMatrix4(g.matrix).sub(a), l = d.length();
        expect(sim.raycast([a.x, a.y, a.z], [d.x / l, d.y / l, d.z / l], l), `${c.id} gate ${i + 1} at ${u}, ${v}`).toBeNull();
      }
    });
  }, 120_000);
  it('stays inside its download', () => {
    const list = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')) as Record<'textures' | 'models' | 'skies', Record<string, { bytes: number }>>, bytes = new Map<string, number>();
    const add = (kind: 'textures' | 'models' | 'skies', id: string): void => { const a = list[kind][id]; expect(a, `${kind} ${id}`).toBeDefined(); bytes.set(`${kind} ${id}`, a!.bytes); };
    for (const o of [...map.objects, ...map.scatter!.flatMap((s) => s.items)]) { const d = getPrefab(o.prefab)!, n = d.needs?.(resolveParams(d, 'params' in o ? o.params : undefined)); n?.textures?.forEach((t) => add('textures', t)); n?.models?.forEach((m) => add('models', m.split('/')[0]!)); }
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
});
