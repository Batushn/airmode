import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { MapDef, PrefabContext, PrefabDef, PrefabParams, ResolvedGate } from '../src/core/types';
import { CollisionBuilder, localColliders } from '../src/world/collision';
import { composeMatrix, gateCrossed, resolveCourse } from '../src/world/gates';
import { InstanceSystem } from '../src/world/instancing';
import { rng } from '../src/world/prefabs/context';
import { RACE_PREFABS } from '../src/world/prefabs/race/index';
import { buildWorld } from '../src/world/build';
import { protoKey, registerPrefabs, resolveParams } from '../src/world/prefabs/registry';
import { keepOutOf, scatter, type Ground } from '../src/world/scatter';
import { readMap, validateMap } from '../src/world/validate';

const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const ctx = (): PrefabContext => {
  const cache = new Map<string, THREE.MeshStandardMaterial>();
  const get = (k: string) => { let m = cache.get(k); if (!m) cache.set(k, (m = new THREE.MeshStandardMaterial({ name: k }))); return m; };
  return {
    material: (id, o) => get(id + JSON.stringify(o ?? {})),
    plain: (o) => get(JSON.stringify(o)),
    model: () => ({ lods: [{ distance: 0, parts: [{ geometry: box, material: get('model'), matrix: new THREE.Matrix4() }] }], bounds: new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5)) }),
    rng,
  };
};
const extremes = (d: PrefabDef): PrefabParams[] => {
  const low: PrefabParams = {}, high: PrefabParams = {};
  for (const s of d.params ?? []) {
    low[s.key] = s.type === 'number' ? s.min! : s.type === 'bool' ? false : s.type === 'select' ? s.options![0]!.value : s.default;
    high[s.key] = s.type === 'number' ? s.max! : s.type === 'bool' ? true : s.type === 'select' ? s.options![s.options!.length - 1]!.value : s.default;
  }
  return [{}, low, high];
};
const each = (g: THREE.BufferGeometry, cb: (a: number, b: number, c: number) => void) => { const i = g.index!; for (let t = 0; t < i.count; t += 3) cb(i.getX(t), i.getX(t + 1), i.getX(t + 2)); };

describe('race prefabs', () => {
  it('have unique ids, names in two languages and sane parameters', () => {
    expect(new Set(RACE_PREFABS.map((d) => d.id)).size).toBe(RACE_PREFABS.length);
    for (const d of RACE_PREFABS) {
      expect(d.name.en && d.name.tr, d.id).toBeTruthy();
      for (const s of d.params ?? []) {
        expect(s.label.en && s.label.tr, `${d.id}.${s.key}`).toBeTruthy();
        if (s.type === 'number') { expect(Number(s.default)).toBeGreaterThanOrEqual(s.min!); expect(Number(s.default)).toBeLessThanOrEqual(s.max!); }
        if (s.type === 'select') expect(s.options!.map((o) => o.value)).toContain(s.default);
      }
    }
  });
  for (const d of RACE_PREFABS) it(`${d.id} builds solid geometry`, () => {
    for (const raw of extremes(d)) {
      const r = d.build(ctx(), resolveParams(d, raw));
      const label = `${d.id} ${JSON.stringify(raw)}`;
      expect(r.parts.length, label).toBeGreaterThan(0);
      expect(r.bounds.isEmpty(), label).toBe(false);
      expect(r.bounds.max.length() + r.bounds.min.length(), label).toBeLessThan(400);
      if (d.tags?.includes('gate')) expect(r.openings?.length, label).toBeGreaterThan(0);
      if (d.id !== 'hover_box' && d.id !== 'float_number') expect(r.colliders.length, label).toBeGreaterThan(0);
      const v = [0, 1, 2].map(() => new THREE.Vector3()), n = new THREE.Vector3(), f = new THREE.Vector3(), e = new THREE.Vector3();
      let near = 0;
      for (const p of r.parts) {
        const pos = p.geometry.getAttribute('position'), nor = p.geometry.getAttribute('normal');
        expect((pos.array as Float32Array).every(Number.isFinite), `${label} positions`).toBe(true);
        expect((nor.array as Float32Array).every(Number.isFinite), `${label} normals`).toBe(true);
        for (const a of Object.values(p.geometry.attributes)) expect(a.count, label).toBe(pos.count);
        expect(p.geometry.index, label).toBeTruthy();
        let bad = 0, all = 0, top = 0;
        for (const i of p.geometry.index!.array) top = Math.max(top, i);
        expect(top, `${label} index`).toBeLessThan(pos.count);
        each(p.geometry, (a, b, c) => {
          v[0]!.fromBufferAttribute(pos, a); v[1]!.fromBufferAttribute(pos, b); v[2]!.fromBufferAttribute(pos, c);
          f.subVectors(v[1]!, v[0]!).cross(e.subVectors(v[2]!, v[0]!));
          if (f.length() < 1e-9) return;
          f.normalize();
          n.set(0, 0, 0);
          for (const i of [a, b, c]) n.add(e.fromBufferAttribute(nor, i));
          all++;
          if (f.dot(n) < 0) bad++;
        });
        expect(bad / Math.max(1, all), `${label}: ${bad} of ${all} triangles of ${(p.material as THREE.Material).name} face the wrong way`).toBeLessThan(p.range && p.range[0] > 0 ? 0.05 : 0.015);
        if (!p.range || p.range[0] === 0) near += p.geometry.index!.count / 3;
      }
      expect(near, `${label} triangles`).toBeLessThan(raw === extremes(d)[2] ? 4e5 : 2.2e5);
    }
  });
});

describe('gates', () => {
  const gate = (over: Partial<ResolvedGate> = {}): ResolvedGate => { const matrix = composeMatrix([0, 1, 0], [0, 0, 0]); return { matrix, inverse: matrix.clone().invert(), size: [1.5, 1.5], kind: 'gate', both: false, ...over }; };
  const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  it('counts a pass along -Z, a wrong way and a miss', () => {
    expect(gateCrossed(gate(), P(0, 1, 1), P(0, 1, -1), 0.05)).toBe('pass');
    expect(gateCrossed(gate(), P(0, 1, -1), P(0, 1, 1), 0.05)).toBe('wrong_way');
    expect(gateCrossed(gate({ both: true }), P(0, 1, -1), P(0, 1, 1), 0.05)).toBe('pass');
    expect(gateCrossed(gate(), P(2, 1, 1), P(2, 1, -1), 0.05)).toBeNull();
    expect(gateCrossed(gate(), P(0, 1, 2), P(0, 1, 1), 0.05)).toBeNull();
  });
  it('is not fooled by one frame at 200 km/h or by touching the plane', () => {
    expect(gateCrossed(gate(), P(0.3, 1.2, 0.9), P(0.2, 1.1, -0.95), 0.05)).toBe('pass');
    // ends exactly on the plane: counted once, with the next step
    const a = gateCrossed(gate(), P(0, 1, 0.5), P(0, 1, 0), 0.05), b = gateCrossed(gate(), P(0, 1, 0), P(0, 1, -0.5), 0.05);
    expect([a, b].filter(Boolean)).toEqual(['pass']);
  });
  it('takes the opening from the prefab and falls back to the bounds', () => {
    const def = RACE_PREFABS.find((d) => d.id === 'gate_5ft')!;
    const r = def.build(ctx(), resolveParams(def, {}));
    const matrix = composeMatrix([10, 0, 5], [0, 90, 0]);
    const [g] = resolveCourse({ id: 'c', name: { en: 'x', tr: 'x' }, kind: 'race', laps: 1, gates: [{ object: 'a' }], medals: { bronze: 4, silver: 3, gold: 2, author: 1 } }, { object: () => ({ matrix, openings: r.openings!, bounds: r.bounds }) });
    expect(g!.size[0]).toBeCloseTo(1.52, 1);
    const p = new THREE.Vector3().setFromMatrixPosition(g!.matrix);
    expect(p.x).toBeCloseTo(10, 3); expect(p.y).toBeGreaterThan(0.7);
    expect(gateCrossed(g!, P(11, p.y, 5), P(9, p.y, 5), 0.05)).toBe('pass');
  });
});

describe('validation', () => {
  it('survives hostile input', () => {
    for (const bad of [null, 1, 'x', [], {}, { objects: 5 }, { version: 'x', objects: [{ id: '__proto__', prefab: 'constructor', pos: ['a', null, Infinity] }] }]) {
      const r = readMap(bad);
      if (r) { expect(Array.isArray(r.map.objects)).toBe(true); for (const o of r.map.objects) expect(o.pos.every(Number.isFinite)).toBe(true); }
    }
    const huge = readMap({ version: 1, id: 'x', name: 'Huge', objects: Array.from({ length: 60000 }, (_, i) => ({ id: `o${i}`, prefab: 'cone', pos: [1e30, -1e30, i], rot: [NaN, 0, 0], scale: 1e9 })) });
    expect(huge!.map.objects.length).toBeLessThan(60000);
    for (const o of huge!.map.objects.slice(0, 50)) for (const x of o.pos) expect(Math.abs(x)).toBeLessThan(1e5);
  });
  it('ends with crafted long ids', () => {
    const base = 'x'.repeat(66);
    const r = readMap({ objects: [...Array.from({ length: 40 }, (_, i) => ({ id: `${base}_${i}`, prefab: 'cone' })), ...Array.from({ length: 40 }, () => ({ id: `${base}_3`, prefab: 'cone' }))] })!;
    expect(new Set(r.map.objects.map((o) => o.id)).size).toBe(80);
  });
  it('finds a course without gates and duplicate ids', () => {
    const r = readMap({ version: 1, id: 'm', name: 'M', objects: [{ id: 'a', prefab: 'cone', pos: [0, 0, 0] }, { id: 'a', prefab: 'cone', pos: [1, 0, 0] }], courses: [{ id: 'c', name: 'C', kind: 'race', gates: [{ object: 'nope' }] }], spawns: [] })!;
    expect(new Set(r.map.objects.map((o) => o.id)).size).toBe(r.map.objects.length);
    const p = [...r.problems, ...validateMap(r.map)];
    expect(p.length).toBeGreaterThan(0);
    for (const x of p) expect(x.text.en && x.text.tr).toBeTruthy();
  });
});

describe('scatter', () => {
  const map = readMap({ version: 1, id: 's', name: 'S', objects: [], spawns: [{ pos: [0, 0, 0], yaw: 0 }], bounds: { radius: 60 } })!.map;
  const ground: Ground = { height: (x) => x * 0.1, normal: (_x, _z, o) => o.set(-0.1, 1, 0).normalize() };
  const def = { items: [{ prefab: 'cone' }], scale: [0.8, 1.2], area: { shape: 'circle', x: 0, z: 0, r: 50 }, count: 400, seed: 4 } as MapDef['scatter'][number];
  const run = (seed: number) => scatter({ ...def, seed }, [{ radius: 0.4, height: 1, organic: true }], ground, keepOutOf(map, []), 100, -Infinity);
  it('is repeatable and seeded', () => {
    const a = run(4), b = run(4), c = run(5);
    expect(a.length).toBeGreaterThan(40);
    expect(a.map((p) => p.matrix.elements)).toEqual(b.map((p) => p.matrix.elements));
    expect(a.map((p) => p.matrix.elements[12])).not.toEqual(c.map((p) => p.matrix.elements[12]));
  });
  it('stays on the ground, inside the area and away from the spawn', () => {
    for (const p of run(4)) {
      const e = p.matrix.elements, x = e[12]!, y = e[13]!, z = e[14]!;
      expect(Math.hypot(x, z)).toBeLessThanOrEqual(50.01);
      expect(Math.hypot(x, z)).toBeGreaterThan(1);
      expect(Math.abs(y - x * 0.1)).toBeLessThan(0.3);
    }
  });
});

describe('collision and instancing', () => {
  it('merges shapes per material and keeps scaled boxes in place', () => {
    const b = new CollisionBuilder();
    for (const c of localColliders([{ shape: 'box', pos: [0, 0, 0], half: [0.5, 1, 1.5], material: 'metal' }])) b.add(c, composeMatrix([5, 0, 0], [0, 90, 0], 2));
    const g = b.build();
    const bb = new THREE.Box3();
    for (const m of g.meshes) bb.union(new THREE.Box3().setFromArray(m.positions));
    expect(g.meshes.length).toBe(1);
    expect(bb.min.x).toBeCloseTo(5 - 3, 4); expect(bb.max.y).toBeCloseTo(2, 4); expect(bb.max.z).toBeCloseTo(1, 4);
  });
  it('adds, moves, picks and removes 2000 objects', () => {
    const def = RACE_PREFABS.find((d) => d.id === 'cone')!;
    const s = new InstanceSystem(24);
    const proto = s.addProto(def.build(ctx(), resolveParams(def, {})));
    const h: number[] = [];
    for (let i = 0; i < 2000; i++) h.push(s.add(proto, composeMatrix([(i % 50) * 3, 0, Math.floor(i / 50) * 3])));
    s.flush();
    expect(s.raycast(new THREE.Ray(new THREE.Vector3(30, 5, 30), new THREE.Vector3(0, -1, 0)), 100, () => true)?.object).toBe(h[10 * 50 + 10]);
    s.move(h[510]!, composeMatrix([500, 0, 500]));
    s.flush();
    expect(s.raycast(new THREE.Ray(new THREE.Vector3(30, 5, 30), new THREE.Vector3(0, -1, 0)), 100, () => true)).toBeNull();
    expect(s.raycast(new THREE.Ray(new THREE.Vector3(500, 5, 500), new THREE.Vector3(0, -1, 0)), 100, () => true)?.object).toBe(h[510]);
    for (const x of h) s.remove(x);
    s.flush();
    expect(s.raycast(new THREE.Ray(new THREE.Vector3(3, 5, 3), new THREE.Vector3(0, -1, 0)), 100, () => true)).toBeNull();
    s.dispose();
  });
  it('frees shapes that are not used any more', () => {
    const def = RACE_PREFABS.find((d) => d.id === 'pylon')!, c = ctx();
    const s = new InstanceSystem(24);
    const keep = s.addProto(def.build(c, resolveParams(def, {})));
    const one = s.add(keep, composeMatrix([0, 0, 0]));
    s.flush();
    const before = s.stats();
    for (let i = 0; i < 60; i++) {
      const p = s.addProto(def.build(c, resolveParams(def, {})));
      const o = s.add(p, composeMatrix([20, 0, i]));
      s.flush();
      s.removeProto(p); // still in use: nothing happens
      expect(s.stats().protos).toBe(2);
      s.remove(o);
      s.removeProto(p);
      s.flush();
    }
    expect(s.stats()).toEqual({ ...before, slots: expect.any(Number) });
    expect(s.stats().slots).toBeLessThanOrEqual(before.slots * 2);
    expect(s.raycast(new THREE.Ray(new THREE.Vector3(0, 9, 0), new THREE.Vector3(0, -1, 0)))?.object).toBe(one);
    s.dispose();
  });
  it('gives equal parameters one key', () => {
    const def = RACE_PREFABS.find((d) => d.id === 'cone')!;
    expect(protoKey('cone', resolveParams(def, {}))).toBe(protoKey('cone', resolveParams(def, { height: 0.5, junk: 3 } as never)));
  });
});

describe('live world', () => {
  registerPrefabs([{
    id: 'test_swing', name: { en: 'Swing', tr: 'Salıncak' }, category: 'race',
    params: [{ key: 'reach', type: 'number', default: 2, min: 1, max: 100, label: { en: 'Reach', tr: 'Uzanma' } }],
    build: (c, p) => ({
      parts: [{ geometry: box, material: c.plain({ color: '#808080' }), node: 0 }], bounds: new THREE.Box3(new THREE.Vector3(-3, 0, -1), new THREE.Vector3(3, 1, 1)),
      colliders: [{ shape: 'box', pos: [0, 0.5, 0], half: [0.5, 0.5, 0.5], material: 'metal', node: 0 }, { shape: 'box', pos: [0, 0, 0], half: [0.1, 0.1, 0.1], material: 'metal' }],
      nodes: [{ animate: (t, out) => { out.makeTranslation(Number(p.reach) * t, 0, 0); } }],
      lights: [{ type: 'point', pos: [0, 1, 0], color: '#ff0000', intensity: 2, range: 5, realtime: true }],
    }),
  }]);
  const setup = () => {
    const c = ctx(), scene = new THREE.Scene(), calls = { lights: 0, dynamic: [] as { id: number; pos: number[]; vel: number[] }[], world: 0 };
    const engine = {
      scene, camera: new THREE.PerspectiveCamera(), size: new THREE.Vector2(1600, 900), drawn: new THREE.Vector2(1600, 900), settings: { quality: 'high', probes: false, view_distance: 1 }, assets: { texture: () => Promise.resolve({}), model: () => Promise.reject(new Error('none')) },
      materials: { material: c.material, plain: c.plain, patch: (m: THREE.Material) => m, adopt: <T>(m: T) => m, trim: () => undefined },
      setEnvironment: () => Promise.resolve(), setGround: () => undefined, setProbes: () => undefined, invalidateShadows: () => undefined, precompile: () => Promise.resolve(),
      setLights: (l: unknown[]) => { calls.lights = l.length; },
    };
    const sim = { setWorld: () => { calls.world++; }, setDynamic: (id: number, pos: number[], _q: number[], vel: number[]) => { calls.dynamic.push({ id, pos: [...pos], vel: [...vel] }); } };
    return { engine: engine as never, sim: sim as never, scene, calls };
  };
  const map = (): MapDef => ({
    version: 1, id: 't', name: { en: 't', tr: 't' }, author: '', blurb: { en: '', tr: '' }, category: 'race', scale: 'normal', difficulty: 1, tags: [], env: { sky: 'noon_clouds' }, scatter: [], bounds: { radius: 60, ceiling: 40 },
    objects: [{ id: 'a', prefab: 'gate_5ft', pos: [0, 0, 0] }, { id: 's', prefab: 'test_swing', pos: [10, 0, 0] }], spawns: [{ pos: [0, 1, 5], yaw: 90 }],
    courses: [{ id: 'c', name: { en: 'c', tr: 'c' }, kind: 'race', laps: 1, gates: [{ object: 'a' }], medals: { bronze: 9, silver: 8, gold: 7, author: 6 } }],
  });
  const cam = new THREE.PerspectiveCamera();

  it('builds, reports progress in both languages and moves bodies', async () => {
    const { engine, sim, scene, calls } = setup(), seen: number[] = [];
    const w = await buildWorld(map(), engine, sim, (p, l) => { seen.push(p); expect(l.en && l.tr).toBeTruthy(); });
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(seen.at(-1)).toBe(1);
    expect(w.gates[0]).toHaveLength(1);
    expect(w.spawns[0]!.pos.toArray()).toEqual([0, 1, 5]);
    expect(calls.lights).toBe(1);
    expect(calls.world).toBe(1);
    w.update(0.01, 0, cam);
    w.update(0.01, 0.01, cam);
    const [first, second] = calls.dynamic;
    expect(first!.vel).toEqual([0, 0, 0]);
    expect(first!.pos[0]).toBeCloseTo(10);
    expect(second!.vel[0]).toBeCloseTo(2);
    w.dispose();
    expect(scene.children).toHaveLength(0);
  });
  it('edits objects while it runs', async () => {
    const { engine, sim, scene } = setup();
    const w = await buildWorld(map(), engine, sim);
    const start = w.instances.stats();
    // a slider that is dragged: every value is a new shape, old ones are freed
    for (let i = 1; i <= 60; i++) await w.updateObject({ id: 's', prefab: 'test_swing', pos: [10, 0, 0], params: { reach: i } });
    expect(w.instances.stats().protos).toBeLessThan(start.protos + 20);
    expect(w.instances.stats().objects).toBe(2);
    // a group is pasted, one of it is deleted before its shape is ready, another one is changed
    const all = Array.from({ length: 50 }, (_, i) => w.addObject({ id: `n${i}`, prefab: 'cone', pos: [i, 0, 20] }));
    w.removeObject('n7');
    all.push(w.updateObject({ id: 'n8', prefab: 'pylon', pos: [8, 0, 30] }));
    await Promise.all(all);
    expect(w.instances.stats().objects).toBe(2 + 49);
    expect(w.objectBounds('n7')).toBeNull();
    expect(w.objectBounds('n8')!.min.z).toBeGreaterThan(25);
    expect(w.pick(new THREE.Ray(new THREE.Vector3(3, 9, 20), new THREE.Vector3(0, -1, 0)))).toBe('n3');
    w.batch(() => { for (let i = 0; i < 50; i++) w.removeObject(`n${i}`); });
    expect(w.instances.stats().objects).toBe(2);
    expect(w.def.objects.map((o) => o.id)).toEqual(['a', 's']);
    // gates follow their object at once
    await w.updateObject({ id: 'a', prefab: 'gate_5ft', pos: [4, 0, 0] });
    expect(w.gates[0]![0]!.matrix.elements[12]).toBeCloseTo(4);
    // an edit that is still loading must not survive the world
    const late = w.addObject({ id: 'late', prefab: 'hay_bale', pos: [0, 0, 0] });
    w.dispose();
    await late;
    expect(w.objectBounds('late')).toBeNull();
    expect(scene.children).toHaveLength(0);
  });
});
