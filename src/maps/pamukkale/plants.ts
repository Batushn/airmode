// Plants of the dry land around the site, and groups of them that cost two triangles each.
import * as THREE from 'three';
import type { PrefabContext, PrefabDef, PrefabParams, PrefabResult } from '../../core/types';
import { SPECIES, type Species } from '../../world/vegetation/species';
import { buildTree, TREE_PREFABS } from '../../world/vegetation/trees';

/** Turkish pine in the light of late summer: dusty yellow green. The dark one of the library turns into a black dot when it is seen from above. */
const PINE: Species = { ...SPECIES.redpine!, id: 'pamukkale-pine', leaf: { ...SPECIES.redpine!.leaf, through: [0.75, 0.9, 0.34], self: 0.32 } };
const SUN = new THREE.Color(1.95, 1.72, 1.25), DUST = new THREE.Color(1.45, 1.25, 1.1);
/** The material belongs to the species, which only this map uses. */
const light = (r: PrefabResult, by: THREE.Color): PrefabResult => { for (const p of r.parts) if (p.material.alphaTest > 0 && p.material instanceof THREE.MeshStandardMaterial) p.material.color.copy(by); return r; };
const own = (from: string, id: string, en: string, tr: string, s: Species, by: THREE.Color): PrefabDef => ({
  ...TREE_PREFABS.find((t) => t.id === from)!, id, name: { en, tr }, tags: ['vegetation', 'pamukkale'],
  build: (ctx, p: PrefabParams) => light(buildTree(ctx, s, { variant: Number(p.variant ?? 1), height: Number(p.height ?? s.height[0]), season: 'summer', snow: 0 }), by),
});
/** Evergreen shrub of the slopes, a kermes oak rather than the moist hazel of the library. */
const MAQUIS: Species = { ...SPECIES.hazel!, id: 'pamukkale-maquis', leaf: { ...SPECIES.hazel!.leaf, self: 0.4 } };
export const PLANTS: PrefabDef[] = [own('tree_redpine', 'pamukkale_pine', 'Dusty pine', 'Tozlu kızılçam', PINE, SUN), own('bush_b', 'pamukkale_maquis', 'Maquis shrub', 'Maki çalısı', MAQUIS, DUST)];

// ───────── groups

export type Sort = 'pine' | 'maquis' | 'scrub' | 'olive' | 'poplar';
const KIND: Record<Sort, [s: Species, height: number, variant: number, by?: THREE.Color]> = { pine: [PINE, 9, 1, SUN], maquis: [MAQUIS, 2.2, 1, DUST], scrub: [SPECIES.scrub!, 0.9, 1], olive: [SPECIES.olive!, 5, 1], poplar: [SPECIES.poplar!, 13, 1] };
interface Card { geometry: THREE.BufferGeometry; material: THREE.Material }
const cards = new WeakMap<PrefabContext, Partial<Record<Sort, Card | null>>>();
/** The picture that stands for a plant in the distance. */
function cardOf(ctx: PrefabContext, sort: Sort): Card | null {
  let own = cards.get(ctx); if (!own) cards.set(ctx, (own = {}));
  if (own[sort] !== undefined) return own[sort]!;
  const [s, height, variant, by] = KIND[sort], r = buildTree(ctx, s, { variant, height, season: 'summer', snow: 0 }); if (by) light(r, by);
  const p = r.parts.find((q) => q.geometry.hasAttribute('aCard') && q.range?.[1] === Infinity);
  return (own[sort] = p ? { geometry: p.geometry, material: p.material } : null);
}
/** Many plants in one geometry: x, y, z of the foot and size, one after the other. A card finds its place in what its corners have beyond the unit square. */
export function group(ctx: PrefabContext, sort: Sort, list: readonly number[]): Card | null {
  const card = list.length ? cardOf(ctx, sort) : null; if (!card) return null;
  const n = list.length / 4, g = new THREE.BufferGeometry(), src = card.geometry, I = src.index!, index = new Uint32Array(n * I.count);
  for (const [name, a] of Object.entries(src.attributes)) {
    const w = a.itemSize, out = new Float32Array(n * a.count * w);
    for (let i = 0; i < n; i++) for (let v = 0; v < a.count; v++) for (let c = 0; c < w; c++) {
      const q = a.getComponent(v, c), s = list[i * 4 + 3]!;
      out[(i * a.count + v) * w + c] = name === 'position' ? q + list[i * 4 + c]! : name === 'aCard' && c < 3 ? q * s : q;
    }
    g.setAttribute(name, new THREE.BufferAttribute(out, w));
  }
  const corners = src.getAttribute('position').count; for (let i = 0; i < n; i++) for (let k = 0; k < I.count; k++) index[i * I.count + k] = i * corners + I.getX(k);
  g.setIndex(new THREE.BufferAttribute(index, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
  return { geometry: g, material: card.material };
}
