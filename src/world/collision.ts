// Turns prefab colliders into triangle soups for the simulator and the probe baker.
import * as THREE from 'three';
import type { ColliderDef } from '../core/types';
import type { CollisionGeometry, CollisionMesh } from '../sim/api';
import { MATERIAL_ID } from '../sim/gen';
import { composeMatrix } from './gates';

/** Colliders of a prefab in its local frame, merged by surface material and moving node (-1 = static). */
export interface LocalCollider extends CollisionMesh { node: number }

const BOX_P = [-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1];
const BOX_I = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5];

function cylinder(r: number, h: number): { p: number[]; i: number[] } {
  // thin poles do not need a round section
  const n = r < 0.03 ? 6 : r < 0.3 ? 8 : 14;
  const p: number[] = [], i: number[] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    p.push(Math.cos(a) * r, -h / 2, Math.sin(a) * r, Math.cos(a) * r, h / 2, Math.sin(a) * r);
    const b = (k + 1) % n;
    i.push(k * 2, k * 2 + 1, b * 2 + 1, k * 2, b * 2 + 1, b * 2);
    if (k > 1) i.push(0, (k - 1) * 2, k * 2, 1, k * 2 + 1, (k - 1) * 2 + 1);
  }
  return { p, i };
}

class Soup {
  p: number[] = [];
  i: number[] = [];
  constructor(readonly material: number, readonly node: number) {}
  add(p: ArrayLike<number>, i: ArrayLike<number>, m: THREE.Matrix4 | null): void {
    const base = this.p.length / 3;
    const e = m?.elements;
    for (let k = 0; k < p.length; k += 3) {
      const x = p[k]!, y = p[k + 1]!, z = p[k + 2]!;
      if (e) this.p.push(e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, e[2]! * x + e[6]! * y + e[10]! * z + e[14]!);
      else this.p.push(x, y, z);
    }
    for (let k = 0; k < i.length; k++) this.i.push(i[k]! + base);
  }
}

export function localColliders(defs: ColliderDef[]): LocalCollider[] {
  const soups = new Map<string, Soup>();
  const m = new THREE.Matrix4();
  for (const c of defs) {
    const material = MATERIAL_ID[c.material] ?? 0;
    const node = c.node ?? -1;
    const key = `${material}|${node}`;
    let s = soups.get(key);
    if (!s) soups.set(key, (s = new Soup(material, node)));
    if (c.shape === 'box') {
      composeMatrix(c.pos, c.rot, c.half, m);
      s.add(BOX_P, BOX_I, m);
    } else if (c.shape === 'cylinder') {
      const g = cylinder(c.r, c.h);
      composeMatrix(c.pos, c.rot, 1, m);
      s.add(g.p, g.i, m);
    } else {
      const pos = c.geometry.getAttribute('position');
      const p = new Float32Array(pos.count * 3);
      for (let k = 0; k < pos.count; k++) { p[k * 3] = pos.getX(k); p[k * 3 + 1] = pos.getY(k); p[k * 3 + 2] = pos.getZ(k); }
      const idx = c.geometry.index;
      const i = new Uint32Array(idx ? idx.count : pos.count);
      for (let k = 0; k < i.length; k++) i[k] = idx ? idx.getX(k) : k;
      s.add(p, i, c.matrix ?? null);
    }
  }
  return [...soups.values()].map((s) => ({ positions: new Float32Array(s.p), indices: new Uint32Array(s.i), material: s.material, node: s.node }));
}

/** Collects static geometry per surface material and moving geometry per dynamic id. */
export class CollisionBuilder {
  private readonly items: { mesh: LocalCollider; matrix: THREE.Matrix4 }[] = [];
  private readonly dynamics: CollisionGeometry['dynamics'] = [];

  add(mesh: LocalCollider, matrix: THREE.Matrix4): void { this.items.push({ mesh, matrix }); }

  /** Geometry of one moving node. The pose given to the simulator has no scale, so the scale goes into the vertices. */
  addDynamic(id: number, meshes: LocalCollider[], scale: THREE.Vector3): void {
    this.dynamics.push({
      id,
      meshes: meshes.map((m) => {
        const positions = m.positions.slice();
        for (let i = 0; i < positions.length; i += 3) { positions[i]! *= scale.x; positions[i + 1]! *= scale.y; positions[i + 2]! *= scale.z; }
        return { positions, indices: m.indices, material: m.material };
      }),
    });
  }

  build(heightfield?: CollisionGeometry['heightfield']): CollisionGeometry {
    const sizes = new Map<number, { v: number; i: number }>();
    for (const { mesh } of this.items) {
      const s = sizes.get(mesh.material) ?? { v: 0, i: 0 };
      s.v += mesh.positions.length;
      s.i += mesh.indices.length;
      sizes.set(mesh.material, s);
    }
    const out = new Map<number, CollisionMesh & { v: number; i: number }>();
    for (const [material, s] of sizes) out.set(material, { material, positions: new Float32Array(s.v), indices: new Uint32Array(s.i), v: 0, i: 0 });
    for (const { mesh, matrix } of this.items) {
      const t = out.get(mesh.material)!;
      const e = matrix.elements;
      const p = mesh.positions;
      const base = t.v / 3;
      const flip = matrix.determinant() < 0;
      for (let k = 0; k < p.length; k += 3) {
        const x = p[k]!, y = p[k + 1]!, z = p[k + 2]!;
        t.positions[t.v++] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
        t.positions[t.v++] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
        t.positions[t.v++] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
      }
      const ix = mesh.indices;
      for (let k = 0; k < ix.length; k += 3) {
        t.indices[t.i++] = ix[k]! + base;
        t.indices[t.i++] = ix[k + (flip ? 2 : 1)]! + base;
        t.indices[t.i++] = ix[k + (flip ? 1 : 2)]! + base;
      }
    }
    return {
      meshes: [...out.values()].filter((m) => m.indices.length > 0).map(({ positions, indices, material }) => ({ positions, indices, material })),
      ...(heightfield ? { heightfield } : {}),
      dynamics: this.dynamics,
    };
  }
}
