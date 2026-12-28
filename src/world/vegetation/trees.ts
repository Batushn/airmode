// Prefabs of trees and shrubs: three levels of detail, light shadows, wood colliders.
import * as THREE from 'three';
import type { ParamSpec, PrefabContext, PrefabDef, PrefabParams, PrefabPart, PrefabResult } from '../../core/types';
import { settings } from '../../core/store';
import { sprites } from './bake';
import { barkMaterial } from './bark';
import { type LeafLookup, leafMaterial, patchWith } from './foliage';
import { growHedge, growPlant } from './growth';
import { ImpostorAtlas } from './impostor';
import { Canopy, leafGeometry, woodCollider, woodGeometry } from './mesh';
import { SPECIES, type Season, type Species, rgb } from './species';
import type { TwigAtlas } from './twigs';

/** Materials and atlases that all trees of one species, season and snow level share. */
interface Kit { leaves: TwigAtlas; leafMaterial: THREE.Material; bark: THREE.Material; far: ImpostorAtlas[]; look: LeafLookup; users: Set<object> }
const kits = new Map<string, Kit>();

/** The part of WorldPrefabContext that tells when a map, the scenery around it or a thumbnail studio is done with its plants. */
interface Life { onDispose?(free: () => void): void; onTrim?(trim: (used: ReadonlySet<THREE.Material>) => void): void }
const watched = new WeakSet<object>();
function watch(ctx: PrefabContext & Life): void {
  if (watched.has(ctx)) return;
  watched.add(ctx);
  ctx.onDispose?.(() => release(ctx));
  ctx.onTrim?.((used) => release(ctx, used));
}
/** Takes a context off everything, or off what is not in `used`, and frees what has no user left. Bark belongs to the shared materials. */
function release(ctx: object, used?: ReadonlySet<THREE.Material>): void {
  for (const [key, k] of kits) {
    k.far = k.far.filter((f) => {
      if (!used?.has(f.material) && !used?.has(f.shadowMaterial)) f.users.delete(ctx);
      if (!f.users.size) f.dispose();
      return f.users.size > 0;
    });
    if (!used?.has(k.leafMaterial) && !k.far.some((f) => f.users.has(ctx))) k.users.delete(ctx);
    if (k.users.size) continue;
    k.leaves.target.dispose(); k.leafMaterial.dispose();
    kits.delete(key);
  }
}

function kitFor(ctx: PrefabContext, s: Species, season: Season, snow: number): Kit {
  watch(ctx);
  const quality = settings.value.graphics.quality;
  const key = `${s.id}|${season}|${snow}|${quality}`;
  let k = kits.get(key);
  if (!k) {
    const l = s.leaf;
    const bare = season === 'winter';
    const look: LeafLookup = { through: new THREE.Vector3(...(bare ? [0, 0, 0] as const : season === 'autumn' ? l.through.map((v) => v * 0.7) as [number, number, number] : l.through)), round: bare ? 0.3 : l.round, roughness: bare ? 0.9 : l.roughness, self: bare ? 0.1 : l.self, snow };
    const leaves = s.twig(season)();
    k = { leaves, leafMaterial: leafMaterial(ctx, leaves.target, look), bark: barkMaterial(ctx, s.bark, snow), far: [], look, users: new Set() };
    kits.set(key, k);
  }
  k.users.add(ctx);
  return k;
}

const TILE_SCALE = { low: 0.5, medium: 0.75, high: 1, ultra: 1.25 } as const;
const PER_ATLAS = 4;

/** Dark block of twigs inside a hedge: nobody can look through it. */
function hedgeCore(length: number, height: number, width: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(length - 0.34, height * 0.86, Math.max(0.1, width - 0.36), 1, 1, 1).translate(0, height * 0.43, 0);
  return g;
}
const cores = new WeakMap<object, THREE.Material>();
function coreMaterial(ctx: PrefabContext): THREE.Material {
  let m = cores.get(ctx);
  if (!m) cores.set(ctx, (m = patchWith(ctx)(new THREE.MeshStandardMaterial({ name: 'hedge core', color: new THREE.Color(0.006, 0.009, 0.004), roughness: 1, envMapIntensity: 0.3 }))));
  return m;
}

/** Hedges are long: a picture from one side cannot stand for them, so far away they are drawn with few large cards. */
function buildHedge(ctx: PrefabContext, p: PrefabParams): PrefabResult {
  const s = SPECIES.hedge!, kit = kitFor(ctx, s, 'summer', 0);
  const height = Number(p.height ?? 1.4), length = Number(p.length ?? 3), width = Number(p.width ?? 0.7);
  const plant = growHedge(Number(p.variant ?? 1) * 7919 + 13, height, length, width);
  const canopy = new Canopy(plant.cards, s.leaf.area, 0.2), cells = kit.leaves.cells, sway = s.sway;
  const leaves = (keep: number, grow: number): THREE.BufferGeometry => leafGeometry(plant, { cells, canopy, sway, keep, grow, segments: 1, droop: 0 });
  const wood = woodGeometry(plant, { minRadius: 0.002, repeat: s.repeat, sway, canopy, sides: () => 4 });
  const near = leaves(1, 1), core = hedgeCore(length, height, width);
  return {
    parts: [
      { geometry: core, material: coreMaterial(ctx), castShadow: true, receiveShadow: false, range: [0, Infinity] },
      { geometry: wood, material: kit.bark, castShadow: false, receiveShadow: true, range: [0, 14] },
      { geometry: near, material: kit.leafMaterial, castShadow: true, receiveShadow: true, range: [0, 14] },
      { geometry: leaves(s.mid, 1.42), material: kit.leafMaterial, castShadow: true, receiveShadow: true, range: [14, 45] },
      { geometry: leaves(0.13, 2.5), material: kit.leafMaterial, castShadow: true, receiveShadow: true, range: [45, Infinity] },
    ],
    colliders: woodCollider(plant, 0.012, 0.03),
    bounds: new THREE.Box3(new THREE.Vector3(-length / 2, 0, -width / 2), new THREE.Vector3(length / 2, height, width / 2)),
  };
}

/** Distances are measured from the bounding sphere of the plant and scaled by the quality settings of the world. */
interface Lod { near: number; mid: number; shadows: boolean }

export function buildTree(ctx: PrefabContext, s: Species, p: { variant: number; height: number; season: Season; snow: number }): PrefabResult {
  const kit = kitFor(ctx, s, p.season, p.snow);
  const plant = growPlant(s.habit, p.variant * 7919 + 13, p.height);
  const canopy = new Canopy(plant.cards, s.leaf.area);
  const big = p.height > 3.5;
  const lod: Lod = big ? { near: 11, mid: 42, shadows: true } : { near: 9, mid: 30, shadows: p.height > 0.8 };
  const sway = s.sway;
  const wood = woodGeometry(plant, {
    minRadius: big ? 0.0032 : 0.0024, repeat: s.repeat, sway, canopy, young: s.young, flare: s.flare, ridges: s.flare > 0.3 ? 5 : 0, sink: big ? 0.5 : 0.1,
    sides: (r) => (r > 0.16 ? 14 : r > 0.09 ? 10 : r > 0.045 ? 7 : r > 0.02 ? 5 : 3),
    dirt: (q, r) => 0.45 * Math.exp(-Math.max(0, q[1]) / 0.35) * (r > 0.05 ? 1 : 0.3),
  });
  const cells = kit.leaves.cells;
  const leaves = leafGeometry(plant, { cells, canopy, sway, keep: 1, grow: 1, segments: s.leaf.segments, droop: s.leaf.droop, fold: s.leaf.fold });
  const midWood = woodGeometry(plant, { minRadius: big ? s.midWood ?? 0.013 : 0.007, repeat: s.repeat, sway, canopy, young: s.young, skip: 2, sink: big ? 0.5 : 0.1, flare: s.flare, sides: (r) => (r > 0.1 ? 7 : r > 0.04 ? 4 : 3) });
  const midLeaves = leafGeometry(plant, { cells, canopy, sway, keep: s.mid, grow: 0.94 / Math.sqrt(s.leaf.fold ? 1 : s.mid), segments: s.leaf.fold ? 3 : 1, droop: s.leaf.fold ? s.leaf.droop : 0, fold: s.leaf.fold ? s.leaf.fold : undefined, far: 1 });

  const box = new THREE.Box3();
  for (const g of [wood, leaves]) if (g.boundingBox && !g.boundingBox.isEmpty()) box.union(g.boundingBox);
  box.min.y = 0;
  let radius = 0;
  for (const g of [wood, leaves]) { const a = g.getAttribute('position'); for (let i = 0; i < a.count; i++) radius = Math.max(radius, Math.hypot(a.getX(i), a.getZ(i))); }
  const half = box.max.y / 2;
  const k = TILE_SCALE[settings.value.graphics.quality];
  let atlas = kit.far[kit.far.length - 1];
  if (!atlas || atlas.full) kit.far.push((atlas = new ImpostorAtlas(ctx, PER_ATLAS, [Math.round(s.tile[0] * k), Math.round(s.tile[1] * k)], kit.look)));
  atlas.users.add(ctx);
  const card = atlas.add([{ geometry: wood, atlas: null, color: rgb(s.barkFar) }, { geometry: leaves, atlas: kit.leaves.target, color: new THREE.Color(1, 1, 1) }], { radius: radius * 1.01, half: half * 1.01, center: half });

  const parts: PrefabPart[] = [
    { geometry: wood, material: kit.bark, castShadow: true, receiveShadow: true, range: [0, lod.near] },
    { geometry: leaves, material: kit.leafMaterial, castShadow: true, receiveShadow: true, range: [0, lod.near] },
    { geometry: midWood, material: kit.bark, castShadow: false, receiveShadow: true, range: [lod.near, lod.mid] },
    { geometry: midLeaves, material: kit.leafMaterial, castShadow: false, receiveShadow: true, range: [lod.near, lod.mid] },
    { geometry: card, material: atlas.material, castShadow: lod.shadows, receiveShadow: true, range: [lod.mid, Infinity] },
  ];
  if (lod.shadows) parts.push({ geometry: card, material: atlas.shadowMaterial, castShadow: true, receiveShadow: false, range: [lod.near, lod.mid] });
  // Spacing and picking use the crown, not the longest twig
  const r = radius * 0.86;
  return { parts, colliders: big ? woodCollider(plant, 0.035, 0.035) : p.height > 1.8 ? woodCollider(plant, 0.012, 0.03) : [], bounds: new THREE.Box3(new THREE.Vector3(-r, 0, -r), new THREE.Vector3(r, box.max.y, r)) };
}

const SEASONS: ParamSpec = {
  key: 'season', label: { en: 'Season', tr: 'Mevsim' }, type: 'select', default: 'summer',
  options: [{ value: 'summer', label: { en: 'Summer', tr: 'Yaz' } }, { value: 'autumn', label: { en: 'Autumn', tr: 'Sonbahar' } }, { value: 'winter', label: { en: 'Winter', tr: 'Kış' } }],
};
const SNOW: ParamSpec = { key: 'snow', label: { en: 'Snow', tr: 'Kar' }, type: 'bool', default: false };

function prefab(id: string, s: Species, o: { height?: [number, number, number]; name?: { en: string; tr: string }; tags?: string[]; step?: number } = {}): PrefabDef {
  const [def, min, max] = o.height ?? s.height;
  const params: ParamSpec[] = [
    { key: 'variant', label: { en: 'Variant', tr: 'Varyant' }, type: 'number', default: 1, min: 1, max: s.variants, step: 1 },
    { key: 'height', label: { en: 'Height (m)', tr: 'Boy (m)' }, type: 'number', default: def, min, max, step: o.step ?? (max > 5 ? 1 : 0.1) },
  ];
  if (s.seasons) params.push(SEASONS);
  if (s.snow) params.push(SNOW);
  return {
    id, name: o.name ?? s.name, category: 'tree', tags: ['vegetation', 'variants', ...(o.tags ?? [])], params,
    needs: () => { sprites('leaf').catch(() => {}); return typeof s.bark === 'object' ? { textures: [s.bark.texture] } : {}; },
    build: (ctx, q: PrefabParams) => buildTree(ctx, s, { variant: Number(q.variant ?? 1), height: Number(q.height ?? def), season: (q.season as Season | undefined) ?? 'summer', snow: q.snow === true ? 1 : 0 }),
  };
}

const S = SPECIES as Record<'pine' | 'spruce' | 'birch' | 'oak' | 'broadleaf' | 'poplar' | 'willow' | 'olive' | 'acacia' | 'palm' | 'dead' | 'snag' | 'bush' | 'hazel' | 'blossom' | 'scrub' | 'redpine' | 'stonepine' | 'cypress' | 'beech', Species>;
const metres = (key: string, en: string, tr: string, def: number, min: number, max: number, step: number): ParamSpec => ({ key, label: { en: `${en} (m)`, tr: `${tr} (m)` }, type: 'number', default: def, min, max, step });
export const TREE_PREFABS: PrefabDef[] = [
  prefab('tree_pine', S.pine, { tags: ['conifer', 'forest'] }),
  prefab('tree_spruce', S.spruce, { tags: ['conifer', 'forest', 'mountain'] }),
  prefab('tree_birch', S.birch, { tags: ['deciduous', 'forest'] }),
  prefab('tree_oak', S.oak, { tags: ['deciduous', 'forest', 'park'] }),
  prefab('tree_linden', S.broadleaf, { tags: ['deciduous', 'park', 'street'] }),
  prefab('tree_beech', S.beech, { tags: ['deciduous', 'forest', 'mountain'] }),
  prefab('tree_poplar', S.poplar, { tags: ['deciduous', 'field'] }),
  prefab('tree_willow', S.willow, { tags: ['deciduous', 'river'] }),
  prefab('tree_olive', S.olive, { tags: ['dry', 'mediterranean'] }),
  prefab('tree_acacia', S.acacia, { tags: ['dry', 'savanna'] }),
  prefab('tree_redpine', S.redpine, { tags: ['conifer', 'dry', 'mediterranean'] }),
  prefab('tree_stonepine', S.stonepine, { tags: ['conifer', 'dry', 'mediterranean', 'park'] }),
  prefab('tree_cypress', S.cypress, { tags: ['conifer', 'dry', 'mediterranean', 'garden'] }),
  prefab('tree_palm', S.palm, { tags: ['tropical', 'coast', 'street'] }),
  prefab('tree_dead', S.dead, { tags: ['dead'] }),
  prefab('tree_snag', S.snag, { tags: ['dead', 'conifer'] }),
  prefab('sapling_pine', S.pine, { height: [3, 1.6, 6], step: 0.5, name: { en: 'Young pine', tr: 'Genç çam' }, tags: ['young'] }),
  prefab('sapling_spruce', S.spruce, { height: [2.4, 1, 5], step: 0.2, name: { en: 'Young spruce', tr: 'Genç ladin' }, tags: ['young'] }),
  prefab('sapling_birch', S.birch, { height: [4, 2, 6], step: 0.5, name: { en: 'Young birch', tr: 'Genç huş' }, tags: ['young'] }),
  prefab('sapling_oak', S.oak, { height: [4, 2.5, 6.5], step: 0.5, name: { en: 'Young oak', tr: 'Genç meşe' }, tags: ['young'] }),
  prefab('bush_a', S.bush, { tags: ['shrub'] }),
  prefab('bush_b', S.hazel, { tags: ['shrub', 'forest'] }),
  prefab('bush_flower', S.blossom, { tags: ['shrub', 'garden'] }),
  prefab('bush_dry', S.scrub, { tags: ['shrub', 'dry'] }),
  {
    id: 'hedge_clipped', name: SPECIES.hedge!.name, category: 'tree', tags: ['vegetation', 'variants', 'garden', 'shrub'],
    params: [
      { key: 'variant', label: { en: 'Variant', tr: 'Varyant' }, type: 'number', default: 1, min: 1, max: SPECIES.hedge!.variants, step: 1 },
      metres('length', 'Length', 'Uzunluk', 3, 0.6, 8, 0.2), metres('height', 'Height', 'Boy', 1.4, 0.5, 3, 0.1), metres('width', 'Width', 'Genişlik', 0.7, 0.4, 2, 0.1),
    ],
    needs: () => { sprites('leaf').catch(() => {}); return { textures: ['bark_willow'] }; },
    build: buildHedge,
  },
];
