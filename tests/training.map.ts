// Builds the prefabs of a map in node, without textures, to look at their openings, bounds and colliders.
import * as THREE from 'three';
import type { MapDef, PrefabContext, PrefabOpening, PrefabResult, ResolvedGate } from '../src/core/types';
import type { CollisionMesh } from '../src/sim/api';
import { localColliders } from '../src/world/collision';
import { composeMatrix, resolveCourse } from '../src/world/gates';
import { getPrefab, registerPrefabs, resolveParams } from '../src/world/prefabs/registry';
import { INDUSTRIAL } from '../src/world/prefabs/industrial/index';
import { RACE_PREFABS } from '../src/world/prefabs/race/index';
import '../src/world/prefabs/urban/index';
import { TREE_PREFABS } from '../src/world/vegetation/trees';

registerPrefabs(INDUSTRIAL); registerPrefabs(RACE_PREFABS); registerPrefabs(TREE_PREFABS);

function context(): PrefabContext {
  const cache = new Map<string, THREE.MeshStandardMaterial>();
  const get = (k: string): THREE.MeshStandardMaterial => { let m = cache.get(k); if (!m) { m = new THREE.MeshStandardMaterial(); m.name = k; cache.set(k, m); } return m; };
  return {
    material: (id, o) => get(id + JSON.stringify(o ?? {})),
    plain: (o) => get(JSON.stringify(o)),
    model: () => ({ lods: [{ distance: 0, parts: [{ geometry: new THREE.BoxGeometry(0.6, 0.9, 0.6), material: get('model'), matrix: new THREE.Matrix4() }] }], bounds: new THREE.Box3(new THREE.Vector3(-0.3, -0.45, -0.3), new THREE.Vector3(0.3, 0.45, 0.3)) }),
    rng: (seed) => { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; },
  };
}
export interface BuiltObject { matrix: THREE.Matrix4; openings: PrefabOpening[]; bounds: THREE.Box3; world: THREE.Box3; result: PrefabResult }

export function mapSource(map: MapDef, ground: (x: number, z: number) => number = () => 0): { object(id: string): BuiltObject | undefined } {
  const ctx = context(), built = new Map<string, BuiltObject>();
  return {
    object(id) {
      const have = built.get(id);
      if (have) return have;
      const o = map.objects.find((x) => x.id === id), d = o && getPrefab(o.prefab);
      if (!o || !d) return undefined;
      const result = d.build(ctx, resolveParams(d, o.params)), matrix = composeMatrix([o.pos[0], o.pos[1] + (o.snap ? ground(o.pos[0], o.pos[2]) : 0), o.pos[2]], o.rot, o.scale);
      const b: BuiltObject = { matrix, openings: result.openings ?? [], bounds: result.bounds, world: result.bounds.clone().applyMatrix4(matrix), result };
      built.set(id, b);
      return b;
    },
  };
}
export const mapGates = (map: MapDef): ResolvedGate[][] => { const s = mapSource(map); return map.courses.map((c) => resolveCourse(c, s)); };
/** Everything solid on the map, in the format of the simulator. */
export function mapMeshes(map: MapDef, skip: (prefab: string) => boolean = () => false): CollisionMesh[] {
  const s = mapSource(map), out: CollisionMesh[] = [], v = new THREE.Vector3();
  for (const o of map.objects) {
    if (skip(o.prefab)) continue;
    const b = s.object(o.id);
    if (!b) continue;
    for (const c of localColliders(b.result.colliders)) {
      const positions = new Float32Array(c.positions.length);
      for (let i = 0; i < positions.length; i += 3) v.fromArray(c.positions, i).applyMatrix4(b.matrix).toArray(positions, i);
      out.push({ positions, indices: c.indices, material: c.material });
    }
  }
  return out;
}
