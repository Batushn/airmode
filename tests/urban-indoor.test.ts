// Every urban and indoor prefab builds with its defaults and with the extremes of every parameter: finite numbers, sane sizes, seeds that
// repeat. The canvas artwork is drawn into a stub, only the geometry is looked at.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { PrefabContext, PrefabDef, PrefabParams, PrefabResult } from '../src/core/types';

const surface = (): unknown => new Proxy({ measureText: (s: string) => ({ width: String(s).length * 10 }) } as Record<string | symbol, unknown>, {
  get: (t, k) => (k in t ? t[k] : (...a: unknown[]) => (void a, String(k).startsWith('create') || k === 'getImageData' ? { addColorStop: () => undefined, data: new Uint8ClampedArray(4) } : undefined)),
  set: (t, k, v) => { t[k] = v; return true; },
});
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, getContext: surface }) });

const { getPrefab, allPrefabs, resolveParams } = await import('../src/world/prefabs/registry');
const manifest = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')) as Record<'textures' | 'models', Record<string, { bytes: number }>>;
await import('../src/world/prefabs/urban/index');
await import('../src/world/prefabs/indoor/index');

/** The stand-in for a scan is a cylinder: the kits take a box for a model that is not loaded and draw their own piece. */
function fakeContext(asked?: { textures: Set<string>; models: Set<string> }): PrefabContext {
  const cache = new Map<string, THREE.MeshStandardMaterial>();
  const get = (k: string) => { let m = cache.get(k); if (!m) { m = new THREE.MeshStandardMaterial(); m.name = k; cache.set(k, m); } return m; };
  return {
    material: (id, o) => { asked?.textures.add(id); if (o?.overlay) asked?.textures.add(o.overlay.texture); return get(id + JSON.stringify(o ?? {})); },
    plain: (o) => get(JSON.stringify(o)),
    model: (id) => (asked?.models.add(id), { lods: [{ distance: 0, parts: [{ geometry: new THREE.CylinderGeometry(0.3, 0.3, 0.9, 8), material: get('model'), matrix: new THREE.Matrix4() }] }], bounds: new THREE.Box3(new THREE.Vector3(-0.3, -0.45, -0.3), new THREE.Vector3(0.3, 0.45, 0.3)) }),
    rng: (seed) => { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; },
  };
}
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
const finite = (id: string, what: string, a: ArrayLike<number>) => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) throw new Error(`${id}: ${what} is not finite at ${i}`); };

function check(id: string, r: PrefabResult) {
  let near = 0, far = 0;
  const mats = new Set<string>();
  expect(r.parts.length, `${id} draws something`).toBeGreaterThan(0);
  for (const p of r.parts) {
    for (const k of ['position', 'normal', 'uv', 'color']) { const a = p.geometry.getAttribute(k); if (a) finite(id, k, a.array); }
    const n = p.geometry.getAttribute('position').count, x = p.geometry.index?.array;
    if (x) for (let i = 0; i < x.length; i++) if (x[i]! >= n) throw new Error(`${id}: index out of range`);
    if (!p.range || p.range[0] === 0) { near += tris(p.geometry); mats.add(p.material.uuid); }
    if (!p.range || p.range[1] > 400) far += tris(p.geometry);
  }
  for (const c of r.colliders) {
    if (c.shape === 'mesh') finite(id, 'collider', c.geometry.getAttribute('position').array);
    else finite(id, `collider ${c.shape}`, Object.values(c).flat(2).filter((v): v is number => typeof v === 'number'));
  }
  for (const l of r.lights ?? []) finite(id, 'light', [...l.pos, l.intensity, l.range]);
  for (const o of r.openings ?? []) finite(id, 'opening', [...o.pos, ...o.size]);
  finite(id, 'bounds', [...r.bounds.min.toArray(), ...r.bounds.max.toArray()]);
  expect(r.bounds.isEmpty(), `${id} has a size`).toBe(false);
  return { near, far, mats: mats.size, size: r.bounds.getSize(new THREE.Vector3()) };
}
const defaults = (d: PrefabDef): PrefabParams => Object.fromEntries((d.params ?? []).map((s) => [s.key, s.default]));

describe('urban and indoor prefabs', () => {
  const rows: string[] = [];
  for (const def of allPrefabs()) it(def.id, () => {
    const ctx = fakeContext(), base = defaults(def);
    def.build(ctx, base);
    const t = performance.now(), r = def.build(ctx, base), ms = performance.now() - t, s = check(def.id, r);
    const need = def.needs?.(resolveParams(def, base)), files = new Map([...(need?.textures ?? []).map((k) => [k, manifest.textures[k]] as const), ...(need?.models ?? []).map((k) => [k.split('/')[0]!, manifest.models[k]] as const)]);
    for (const [k, f] of files) expect(f, `${def.id} asks for ${k}, which the asset manifest does not have`).toBeDefined();
    const mb = [...files.values()].reduce((n, f) => n + f!.bytes, 0) / 1e6;
    rows.push(`${def.category.padEnd(9)} ${def.id.padEnd(18)} near ${String(Math.round(s.near)).padStart(6)}  far ${String(Math.round(s.far)).padStart(6)}  materials ${String(s.mats).padStart(2)}  colliders ${String(r.colliders.length).padStart(3)}  lights ${String(r.lights?.length ?? 0).padStart(2)}  openings ${String(r.openings?.length ?? 0).padStart(2)}  ${s.size.toArray().map((v) => v.toFixed(1)).join(' x ').padEnd(20)} ${ms.toFixed(0)} ms  ${mb.toFixed(1)} MB`);
    // what gets loaded comes from a dry run, whose random numbers fall differently: it has to cover every seed
    for (const seed of 'seed' in base ? [1, 2, 3, 5, 8, 13, 21, 34] : [1]) {
      const asked = { textures: new Set<string>(), models: new Set<string>() }, p = resolveParams(def, { ...base, ...('seed' in base ? { seed } : {}) }), n = def.needs?.(p);
      def.build(fakeContext(asked), p);
      for (const k of ['textures', 'models'] as const) expect([...asked[k]].filter((i) => !(n?.[k] ?? []).includes(i)), `${def.id} seed ${seed} uses ${k} it does not announce`).toEqual([]);
    }
    const again = def.build(ctx, base);
    expect(again.parts.map((p) => tris(p.geometry)), `${def.id} repeats`).toEqual(r.parts.map((p) => tris(p.geometry)));
    for (const spec of def.params ?? []) {
      // the shell of a room is the same code everywhere, one prefab is enough for it
      if (def.id !== 'room' && /^wall_/.test(spec.key)) continue;
      const values = spec.type === 'number' ? [spec.min ?? 0, spec.max ?? 1] : spec.type === 'bool' ? [true, false] : spec.type === 'select' ? (spec.options ?? []).map((o) => o.value) : ['#123456'];
      for (const v of values) check(`${def.id} ${spec.key}=${String(v)}`, def.build(ctx, { ...base, [spec.key]: v }));
    }
    expect(new Set((def.params ?? []).map((s) => s.key)).size, `${def.id} uses every parameter key once`).toBe((def.params ?? []).length);
    expect(def.name.en && def.name.tr, `${def.id} has a name in both languages`).toBeTruthy();
    for (const spec of def.params ?? []) expect(spec.label.en && spec.label.tr, `${def.id}.${spec.key} has a label in both languages`).toBeTruthy();
  }, 120000);
  it('prints the numbers', () => { console.log(rows.join('\n')); expect(getPrefab('living_room')).toBeDefined(); });
});
