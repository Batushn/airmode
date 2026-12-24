import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { PrefabContext, PrefabParams, PrefabResult } from '../src/core/types';
import { INDUSTRIAL } from '../src/world/prefabs/industrial/index';

function fakeContext(): PrefabContext {
  const cache = new Map<string, THREE.MeshStandardMaterial>();
  const get = (k: string) => { let m = cache.get(k); if (!m) { m = new THREE.MeshStandardMaterial(); m.name = k; cache.set(k, m); } return m; };
  return {
    material: (id, o) => get(id + JSON.stringify(o ?? {})),
    plain: (o) => get(JSON.stringify(o)),
    model: () => ({ lods: [{ distance: 0, parts: [{ geometry: new THREE.BoxGeometry(0.6, 0.9, 0.6), material: get('model'), matrix: new THREE.Matrix4() }] }], bounds: new THREE.Box3(new THREE.Vector3(-0.3, -0.45, -0.3), new THREE.Vector3(0.3, 0.45, 0.3)) }),
    rng: (seed) => { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; },
  };
}
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
interface Stat { near: number; far: number; parts: number; mats: number; col: number; size: THREE.Vector3; ms: number }
function check(id: string, r: PrefabResult): Omit<Stat, 'ms'> {
  let near = 0, far = 0, col = 0;
  const mats = new Set<string>();
  expect(r.parts.length, `${id} draws something`).toBeGreaterThan(0);
  for (const p of r.parts) {
    const a = p.geometry.getAttribute('position').array as Float32Array;
    for (const v of a) if (!Number.isFinite(v)) throw new Error(`${id}: NaN in positions`);
    for (const v of p.geometry.getAttribute('normal').array as Float32Array) if (!Number.isFinite(v)) throw new Error(`${id}: NaN in normals`);
    const uv = p.geometry.getAttribute('uv'); if (uv) for (const v of uv.array as Float32Array) if (!Number.isFinite(v)) throw new Error(`${id}: NaN in uv`);
    mats.add(p.material.uuid);
    if (!p.range || p.range[0] === 0) near += tris(p.geometry);
    if (!p.range || p.range[1] > 250) far += tris(p.geometry);
  }
  for (const c of r.colliders) if (c.shape === 'mesh') { const a = c.geometry.getAttribute('position').array as Float32Array; for (const v of a) if (!Number.isFinite(v)) throw new Error(`${id}: NaN in colliders`); col += tris(c.geometry); }
  expect(r.bounds.isEmpty()).toBe(false);
  for (const o of r.openings ?? []) expect(Math.min(...o.size), `${id} opening is flyable`).toBeGreaterThanOrEqual(1.2);
  return { near, far, parts: r.parts.length, mats: mats.size, col, size: r.bounds.getSize(new THREE.Vector3()) };
}

describe('industrial prefabs', () => {
  const rows: string[] = [];
  for (const def of INDUSTRIAL) it(def.id, () => {
    const ctx = fakeContext();
    const defaults: PrefabParams = Object.fromEntries((def.params ?? []).map((s) => [s.key, s.default]));
    const t = performance.now();
    const r = def.build(ctx, defaults);
    const ms = performance.now() - t;
    const s = check(def.id, r);
    rows.push(`${def.id.padEnd(20)} near ${String(Math.round(s.near)).padStart(7)}  far ${String(Math.round(s.far)).padStart(6)}  col ${String(Math.round(s.col)).padStart(6)}  parts ${String(s.parts).padStart(3)}  mats ${String(s.mats).padStart(2)}  ${s.size.toArray().map((v) => v.toFixed(1)).join(' x ').padEnd(22)} ${ms.toFixed(0)} ms`);
    // Same parameters, same result
    const again = def.build(ctx, defaults);
    expect(again.parts.map((p) => tris(p.geometry))).toEqual(r.parts.map((p) => tris(p.geometry)));
    // Extremes of every parameter build, too
    for (const spec of def.params ?? []) {
      const values = spec.type === 'number' ? [spec.min ?? 0, spec.max ?? 1] : spec.type === 'bool' ? [true, false] : spec.type === 'select' ? (spec.options ?? []).map((o) => o.value) : ['#123456'];
      for (const v of values) check(`${def.id} ${spec.key}=${v}`, def.build(ctx, { ...defaults, [spec.key]: v }));
    }
    def.needs?.(defaults);
  }, 60000);
  it('prints the numbers', () => { console.log(rows.join('\n')); expect(new Set(INDUSTRIAL.map((d) => d.id)).size).toBe(INDUSTRIAL.length); });
});
