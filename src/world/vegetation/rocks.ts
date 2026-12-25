// Rocks, cliffs, dead wood and potted or wild plants: photoscanned models from the catalogue and stone that is generated.
import * as THREE from 'three';
import type { ColliderDef, L10n, MaterialOpts, ModelId, ParamSpec, PrefabContext, PrefabDef, PrefabParams, PrefabPart, PrefabResult, TextureId } from '../../core/types';
import type { SurfaceMaterial } from '../../sim/gen';
import { type Cap, capped, grained, toned } from './cap';
import { StoneMesh, addBoulder, addTube, boulderShape, type BoulderShape } from './rockform';
import { Rng, clamp, lerp, noise3 } from './rand';
import type { V3 } from './skeleton';

const N = (en: string, tr: string): L10n => ({ en, tr });
const CAP: ParamSpec = {
  key: 'cap', label: N('Cover', 'Örtü'), type: 'select', default: 'none',
  options: [{ value: 'none', label: N('Bare', 'Çıplak') }, { value: 'moss', label: N('Moss', 'Yosun') }, { value: 'snow', label: N('Snow', 'Kar') }],
};
const variantSpec = (n: number): ParamSpec => ({ key: 'variant', label: N('Variant', 'Varyant'), type: 'number', default: 1, min: 1, max: n, step: 1 });
const metres = (key: string, en: string, tr: string, def: number, min: number, max: number, step: number): ParamSpec => ({ key, label: N(`${en} (m)`, `${tr} (m)`), type: 'number', default: def, min, max, step });
const capOf = (p: PrefabParams): Cap => (p.cap === 'moss' || p.cap === 'snow' ? p.cap : 'none');

// ───────────────────────────── Photoscanned models

interface Scan {
  id: string; name: L10n; category: PrefabDef['category']; tags: string[];
  /** One entry per variant. */
  models: ModelId[];
  /** Share of the height that sits in the ground. */
  embed?: number;
  material?: SurfaceMaterial;
  /** Moss and snow make sense. */
  cap?: boolean;
  /** Metres per repeat of a second stone texture for scans that get blurred up close. */
  grain?: number;
}
const GRAIN: TextureId = 'rock_face_03';
function scanned(s: Scan): PrefabDef {
  const params: ParamSpec[] = [];
  if (s.models.length > 1) params.push(variantSpec(s.models.length));
  if (s.cap) params.push(CAP);
  const pick = (p: PrefabParams): ModelId => s.models[clamp(Math.round(Number(p.variant ?? 1)) - 1, 0, s.models.length - 1)]!;
  return {
    id: s.id, name: s.name, category: s.category, tags: [...(s.models.length > 1 ? ['variants'] : []), ...s.tags], params,
    needs: (p) => ({ models: [pick(p)], ...(s.grain ? { textures: [GRAIN] } : {}) }),
    build: (ctx, p) => buildScan(ctx, s, pick(p), capOf(p)),
  };
}
function buildScan(ctx: PrefabContext, s: Scan, id: ModelId, cap: Cap): PrefabResult {
  const m = ctx.model(id);
  const size = m.bounds.getSize(new THREE.Vector3());
  const sink = -(s.embed ?? 0) * size.y - m.bounds.min.y;
  const down = new THREE.Matrix4().makeTranslation(0, sink, 0);
  const reach = size.length() / 2;
  // Smaller than two pixels: no need to draw it
  const end = reach < 0.6 ? Math.max(40, reach * 260) : Infinity;
  const lods = m.lods.filter((l) => l.distance < end);
  const parts: PrefabPart[] = lods.flatMap((l, i) => l.parts.map((q): PrefabPart => ({
    geometry: q.geometry, material: capped(s.grain ? grained(ctx, q.material, GRAIN, s.grain) : q.material, cap), matrix: new THREE.Matrix4().multiplyMatrices(down, q.matrix),
    castShadow: reach > 0.12 || i === 0, receiveShadow: true, range: [l.distance, lods[i + 1]?.distance ?? end],
  })));
  const colliders: ColliderDef[] = m.collider ? [{ shape: 'mesh', geometry: m.collider, matrix: down, material: s.material ?? 'rock' }] : [];
  const bounds = m.bounds.clone().translate(new THREE.Vector3(0, sink, 0));
  bounds.min.y = Math.min(bounds.min.y, 0);
  return { parts, colliders, bounds };
}

// ───────────────────────────── Generated stone

type Kind = 'granite' | 'limestone' | 'basalt' | 'red';
const STONE: Record<Kind, { name: L10n; texture: TextureId; opts: MaterialOpts; /** Gain per channel that takes the brown out of the photograph. */ tone: [number, number, number] }> = {
  granite: { name: N('Granite', 'Granit'), texture: 'rock_face_03', opts: { variation: 0.5 }, tone: [0.6, 0.88, 1.38] },
  limestone: { name: N('Limestone', 'Kireç taşı'), texture: 'rock_face_03', opts: { variation: 0.4 }, tone: [1.3, 1.78, 2.35] },
  basalt: { name: N('Dark basalt', 'Koyu bazalt'), texture: 'rock_wall_10', opts: { variation: 0.5 }, tone: [0.74, 1.24, 2.4] },
  red: { name: N('Red rock', 'Kızıl kaya'), texture: 'cliff_side', opts: { variation: 0.5 }, tone: [0.95, 0.98, 1.1] },
};
const KIND: ParamSpec = { key: 'kind', label: N('Stone', 'Taş'), type: 'select', default: 'granite', options: (Object.keys(STONE) as Kind[]).map((k) => ({ value: k, label: STONE[k].name })) };
const kindOf = (p: PrefabParams): Kind => ((p.kind as string) in STONE ? (p.kind as Kind) : 'granite');
const stone = (ctx: PrefabContext, p: PrefabParams, scale: number): THREE.Material => { const s = STONE[kindOf(p)]; return capped(toned(ctx.material(s.texture, { ...s.opts, scale }), s.tone), capOf(p)); };
const needs = (p: PrefabParams): { textures: TextureId[] } => ({ textures: [STONE[kindOf(p)].texture] });

/** Levels of detail of one mesh recipe. `lod` is 0 (near) .. 2 (far). */
function levels(material: THREE.Material, make: (lod: number, m: StoneMesh) => void, near: number, mid: number, end = Infinity): { parts: PrefabPart[]; far: StoneMesh; bounds: THREE.Box3 } {
  const parts: PrefabPart[] = [];
  let far = new StoneMesh();
  const bounds = new THREE.Box3();
  const range: [number, number][] = [[0, near], [near, mid], [mid, end]];
  for (let i = 0; i < 3; i++) {
    const m = new StoneMesh();
    make(i, m);
    const geometry = m.geometry();
    if (geometry.boundingBox) bounds.union(geometry.boundingBox);
    parts.push({ geometry, material, castShadow: true, receiveShadow: true, range: range[i]! });
    far = m;
  }
  return { parts, far, bounds };
}

/** Rocks of all sizes that fell from the same place: a few big ones, more small ones leaning on them. */
function clusterShapes(rng: Rng, count: number, size: number): BoulderShape[] {
  const list: BoulderShape[] = [];
  const spread = size * 0.5 * Math.sqrt(count);
  for (let i = 0; i < count; i++) {
    const s = size * 0.5 * (i === 0 ? 1 : lerp(0.75, 0.16, Math.pow(i / count, 0.6)) * rng.range(0.75, 1.2));
    let best: V3 = [0, 0, 0], score = -1e9;
    for (let k = 0; k < 14 && i; k++) {
      const a = rng.range(0, 6.283), r = Math.sqrt(rng.next()) * spread * 1.25;
      const q: V3 = [Math.cos(a) * r, 0, Math.sin(a) * r];
      let gap = 1e9;
      for (const o of list) gap = Math.min(gap, Math.hypot(q[0] - o.at[0], q[2] - o.at[2]) - (o.size[0] + o.size[2]) * 0.42 - s * 0.85);
      // touching neighbours look settled, deep overlaps look like one lump
      const v = -Math.abs(gap - 0.02) - (gap < -0.3 * s ? 2 : 0) + rng.next() * 0.1 * size;
      if (v > score) { score = v; best = q; }
    }
    const shape: V3 = [s * rng.range(0.95, 1.35), s * rng.range(0.62, 0.95), s * rng.range(0.75, 1.05)];
    best[1] = shape[1] * rng.range(0.35, 0.6);
    list.push(boulderShape(rng, shape, best));
  }
  return list;
}
function buildCluster(ctx: PrefabContext, p: PrefabParams): PrefabResult {
  const size = Number(p.size ?? 1.8), count = Math.round(Number(p.count ?? 5)), rng = new Rng(Number(p.variant ?? 1) * 6151 + 5);
  const shapes = clusterShapes(rng, count, size);
  const edge = [[0.055, 6, 15], [0.13, 3, 8], [0.3, 2, 4]] as const;
  const { parts, far, bounds } = levels(stone(ctx, p, clamp(size * 0.85, 1, 3)), (lod, m) => {
    const [step, lo, hi] = edge[lod]!;
    for (const s of shapes) addBoulder(m, s, clamp(Math.round((Math.max(...s.size) * 0.62) / (step * Math.sqrt(size))), lo, hi));
  }, 9 * Math.sqrt(size), 30 * Math.sqrt(size), size < 0.7 ? 160 : Infinity);
  // Across a valley only the big ones of the group are left. Maps have hundreds of these, and every shadow map draws them again.
  if (size >= 0.7 && count > 2) {
    const m = new StoneMesh(), last = parts.at(-1)!, out = 80 * Math.sqrt(size); for (const [i, s] of shapes.slice(0, 3).entries()) addBoulder(m, s, i ? 1 : 2);
    last.range = [last.range![0], out]; parts.push({ ...last, geometry: m.geometry(), range: [out, Infinity] });
  }
  bounds.min.y = 0;
  return { parts, colliders: [{ shape: 'mesh', geometry: far.collider(), material: 'rock' }], bounds };
}

/** A handful of stones on the ground. Too small to collide with. */
function buildPebbles(ctx: PrefabContext, p: PrefabParams): PrefabResult {
  const radius = Number(p.radius ?? 1.4), count = Math.round(Number(p.count ?? 40)), size = Number(p.size ?? 0.07), rng = new Rng(Number(p.variant ?? 1) * 3571 + 29);
  const shapes: BoulderShape[] = [];
  for (let i = 0; i < count; i++) {
    const a = rng.range(0, 6.283), r = radius * Math.pow(rng.next(), 0.72);
    const s = size * 0.5 * Math.exp(rng.gauss() * 0.5) * (i % 11 === 0 ? 2 : 1);
    shapes.push(boulderShape(rng, [s * rng.range(1, 1.5), s * rng.range(0.55, 0.9), s * rng.range(0.8, 1.1)], [Math.cos(a) * r, s * 0.22, Math.sin(a) * r], 0.7));
  }
  const end = clamp(size * 900, 40, 120);
  const { parts, bounds } = levels(stone(ctx, p, 0.9), (lod, m) => {
    for (const [i, s] of shapes.entries()) if (lod < 2 || i % 2 === 0) addBoulder(m, s, lod === 0 ? 3 : lod === 1 ? 2 : 1, 0.4);
  }, 5, 16, end);
  bounds.min.y = 0;
  bounds.max.y = Math.max(bounds.max.y, 0.05);
  return { parts: parts.map((q, i) => ({ ...q, castShadow: i === 0 })), colliders: [], bounds };
}

const TUBE = [[1, 1], [0.5, 0.5], [0.25, 0.3]] as const;
/** Free standing column of layered rock, a target for orbits and dives. */
function buildPillar(ctx: PrefabContext, p: PrefabParams): PrefabResult {
  const h = Number(p.height ?? 14), w = Number(p.width ?? 5), v = Number(p.variant ?? 1), rng = new Rng(v * 911 + 3), seed = 1 + rng.int(9999);
  const lean: [number, number] = [rng.spread(0.09), rng.spread(0.09)], waist = rng.range(0.3, 0.7), pinch = rng.range(0.12, 0.34), cell = clamp(w * 0.42, 0.5, 4);
  const radius = (t: number, a: number): number => {
    const foot = 0.75 * Math.exp(-t * h / (w * 0.42));
    const top = Math.sqrt(clamp((1 - t) / (0.35 * w / h), 0, 1));
    return (w / 2) * (0.82 + foot - pinch * Math.exp(-(((t - waist) / 0.22) ** 2)) + 0.32 * (noise3(Math.cos(a) * 1.3 + 4, t * h / w * 0.9, Math.sin(a) * 1.3 + 4, seed) - 0.5) * 2) * top + 0.02;
  };
  const { parts, far, bounds } = levels(stone(ctx, p, clamp(w * 0.8, 2, 6)), (lod, m) => {
    const [ku, kv] = TUBE[lod]!;
    const around = Math.round(clamp((w * 3.1) / (cell * 0.16), 24, 64) * ku), rows = Math.max(6, Math.round(clamp(h / (cell * 0.17), 16, 90) * kv));
    const line: V3[] = [];
    for (let i = 0; i <= rows; i++) { const y = lerp(-0.12 * w, h, i / rows); line.push([lean[0] * y + Math.sin(y / h * 3 + seed) * w * 0.05, y, lean[1] * y + Math.cos(y / h * 2.6 + seed) * w * 0.05]); }
    addTube(m, line, radius, around, { seed, rough: 1, cell, close: true, strata: 1 });
  }, 12 + w * 2, 40 + w * 7);
  bounds.min.y = 0;
  return { parts, colliders: [{ shape: 'mesh', geometry: far.collider(), material: 'rock' }], bounds };
}

/** Natural arch, wide enough to fly through. The opening is offered as a gate. */
function buildArch(ctx: PrefabContext, p: PrefabParams): PrefabResult {
  const span = Number(p.span ?? 8), h = Number(p.height ?? 6), thick = Number(p.thickness ?? 2.6), rng = new Rng(Number(p.variant ?? 1) * 2207 + 41), seed = 1 + rng.int(9999);
  const cell = clamp(thick * 0.55, 0.5, 3), skew = rng.spread(0.16), twist = rng.spread(0.5) * thick;
  const at = (t: number): V3 => {
    const a = Math.PI * t, x = -Math.cos(a) * (span / 2 + thick * 0.5);
    const y = Math.pow(Math.sin(a), 0.72) * (h + thick * 0.5) * (1 + skew * Math.cos(a)) - (t < 0.02 || t > 0.98 ? thick * 0.4 : 0);
    return [x, y, Math.sin(a * 2) * twist];
  };
  const radius = (t: number, a: number): number => {
    const foot = Math.pow(Math.abs(t - 0.5) * 2, 2.4);
    return thick * 0.5 * (0.78 + 0.75 * foot + 0.34 * (noise3(Math.cos(a) + 3, t * 5, Math.sin(a) + 3, seed) - 0.5) * 2);
  };
  const { parts, far, bounds } = levels(stone(ctx, p, clamp(thick, 1.6, 5)), (lod, m) => {
    const [ku, kv] = TUBE[lod]!;
    const length = span + h * 1.6, around = Math.round(clamp((thick * 3.1) / (cell * 0.17), 20, 44) * ku), rows = Math.max(10, Math.round(clamp(length / (cell * 0.19), 30, 120) * kv));
    addTube(m, Array.from({ length: rows + 1 }, (_, i) => at(i / rows)), radius, around, { seed, rough: 1, cell, strata: 0.6 });
  }, 14 + span, 45 + span * 5);
  bounds.min.y = 0;
  const w = span * 0.72, oh = h * 0.72;
  return { parts, colliders: [{ shape: 'mesh', geometry: far.collider(), material: 'rock' }], openings: [{ pos: [0, oh / 2 + 0.1, 0], size: [w, oh] }], bounds };
}

const G = ['nature', 'terrain'];
const FOREST = ['nature', 'forest'];
export const ROCK_PREFABS: PrefabDef[] = [
  { id: 'rock_cluster', name: N('Rock cluster', 'Kaya öbeği'), category: 'rock', tags: ['variants', ...G], params: [variantSpec(6), KIND, metres('size', 'Largest rock', 'En büyük kaya', 1.8, 0.4, 7, 0.1), { key: 'count', label: N('Rocks', 'Kaya sayısı'), type: 'number', default: 5, min: 1, max: 14, step: 1 }, CAP], needs, build: buildCluster },
  { id: 'rock_pebbles', name: N('Loose stones', 'Dağınık taşlar'), category: 'rock', tags: ['variants', ...G], params: [variantSpec(6), KIND, metres('radius', 'Radius', 'Yarıçap', 1.4, 0.4, 4, 0.1), metres('size', 'Stone size', 'Taş boyu', 0.07, 0.03, 0.3, 0.01), { key: 'count', label: N('Stones', 'Taş sayısı'), type: 'number', default: 40, min: 5, max: 120, step: 5 }, CAP], needs, build: buildPebbles },
  { id: 'rock_pillar', name: N('Rock pillar', 'Kaya sütunu'), category: 'rock', tags: ['variants', 'landmark', 'canyon', ...G], params: [variantSpec(6), KIND, metres('height', 'Height', 'Boy', 14, 3, 60, 1), metres('width', 'Width', 'Genişlik', 5, 1, 20, 0.5), CAP], needs, build: buildPillar },
  { id: 'rock_arch', name: N('Rock arch', 'Kaya kemer'), category: 'rock', tags: ['variants', 'landmark', 'canyon', 'gap', ...G], params: [variantSpec(6), KIND, metres('span', 'Opening width', 'Açıklık', 8, 2, 40, 0.5), metres('height', 'Opening height', 'Açıklık yüksekliği', 6, 2, 30, 0.5), metres('thickness', 'Thickness', 'Kalınlık', 2.6, 0.8, 12, 0.2), CAP], needs, build: buildArch },
  scanned({ id: 'rock_boulder_a', name: N('Boulder with lichen', 'Likenli kaya'), category: 'rock', tags: G, models: ['boulder_01'], embed: 0.12, cap: true }),
  scanned({ id: 'rock_boulder_b', name: N('Flat boulder', 'Yassı kaya'), category: 'rock', tags: ['desert', ...G], models: ['namaqualand_boulder_02'], embed: 0.1, cap: true }),
  scanned({ id: 'rock_boulder_c', name: N('Round boulder', 'Yuvarlak kaya'), category: 'rock', tags: ['desert', ...G], models: ['namaqualand_boulder_05'], embed: 0.12, cap: true }),
  scanned({ id: 'rock_mossy', name: N('Mossy rock', 'Yosunlu kaya'), category: 'rock', tags: FOREST, models: ['rock_moss_set_01/rock01', 'rock_moss_set_01/rock02', 'rock_moss_set_01/rock03', 'rock_moss_set_01/rock04', 'rock_moss_set_01/rock05', 'rock_moss_set_01/rock06'], embed: 0.1, cap: true }),
  scanned({ id: 'rock_stone', name: N('Stone', 'Taş'), category: 'rock', tags: G, models: ['rock_07', 'rock_09', 'stone_01'], embed: 0.15, cap: true }),
  scanned({ id: 'cliff_a', name: N('Desert cliff', 'Çöl kayalığı'), category: 'rock', tags: ['cliff', 'desert', ...G], models: ['namaqualand_cliff_02'], grain: 1.6, embed: 0.04, cap: true }),
  scanned({ id: 'cliff_b', name: N('Rock face', 'Kaya yüzü'), category: 'rock', tags: ['cliff', ...G], models: ['rock_face_01', 'rock_face_02'], embed: 0.04, cap: true }),
  scanned({ id: 'cliff_coast', name: N('Coastal cliff', 'Kıyı kayalığı'), category: 'rock', tags: ['cliff', 'coast', ...G], models: ['coastal_cliff_01'], grain: 2.6, embed: 0.03, cap: true }),
  scanned({ id: 'cliff_mountain', name: N('Mountain side', 'Dağ yamacı'), category: 'rock', tags: ['cliff', 'mountain', ...G], models: ['mountainside'], embed: 0.03, cap: true }),
  scanned({ id: 'rocks_coast_a', name: N('Coastal rocks', 'Kıyı kayaları'), category: 'rock', tags: ['coast', ...G], models: ['coast_rocks_01'], grain: 1.4, embed: 0.05, cap: true }),
  scanned({ id: 'rocks_coast_b', name: N('Rocky ground', 'Kayalık zemin'), category: 'rock', tags: ['coast', ...G], models: ['coast_land_rocks_02'], embed: 0.05, cap: true }),
];
export const WOOD_PREFABS: PrefabDef[] = [
  scanned({ id: 'log_a', name: N('Fallen trunk', 'Devrik gövde'), category: 'nature', tags: FOREST, models: ['dead_tree_trunk'], embed: 0.08, material: 'wood', cap: true }),
  scanned({ id: 'log_b', name: N('Weathered log', 'Eskimiş kütük'), category: 'nature', tags: ['coast', ...FOREST], models: ['dead_tree_trunk_02'], embed: 0.08, material: 'wood', cap: true }),
  scanned({ id: 'stump_a', name: N('Tree stump', 'Ağaç kütüğü'), category: 'nature', tags: FOREST, models: ['tree_stump_01', 'tree_stump_02'], embed: 0.05, material: 'wood', cap: true }),
  scanned({ id: 'roots_a', name: N('Pine roots', 'Çam kökleri'), category: 'nature', tags: FOREST, models: ['pine_roots/a', 'pine_roots/b'], embed: 0.05, material: 'wood', cap: true }),
  scanned({ id: 'roots_b', name: N('Root plate', 'Kök yığını'), category: 'nature', tags: FOREST, models: ['root_cluster_01'], embed: 0.05, material: 'wood', cap: true }),
];
export const PLANT_PREFABS: PrefabDef[] = [
  scanned({ id: 'plant_fern', name: N('Fern', 'Eğrelti otu'), category: 'nature', tags: ['plant', ...FOREST], models: ['fern_02/a', 'fern_02/b', 'fern_02/c', 'fern_02/d'] }),
  scanned({ id: 'plant_shrub_a', name: N('Leafy shrub', 'Yapraklı fidan'), category: 'nature', tags: ['plant', 'shrub', ...FOREST], models: ['shrub_02/a', 'shrub_02/b', 'shrub_02/c', 'shrub_02/d'] }),
  scanned({ id: 'plant_shrub_b', name: N('Low shrub', 'Alçak çalı'), category: 'nature', tags: ['plant', 'shrub', ...FOREST], models: ['shrub_03/a', 'shrub_03/b', 'shrub_03/c', 'shrub_03/d'] }),
  scanned({ id: 'plant_shrub_c', name: N('Dense shrub', 'Sık çalı'), category: 'nature', tags: ['plant', 'shrub', 'garden'], models: ['shrub_04'] }),
  scanned({ id: 'plant_weed', name: N('Broad-leaved weed', 'Geniş yapraklı ot'), category: 'nature', tags: ['plant', 'nature'], models: ['weed_plant_02/a', 'weed_plant_02/b', 'weed_plant_02/c', 'weed_plant_02/d', 'weed_plant_02/e'] }),
  scanned({ id: 'plant_pachira', name: N('Money tree', 'Para ağacı'), category: 'indoor', tags: ['plant', 'indoor'], models: ['pachira_aquatica_01/a', 'pachira_aquatica_01/b', 'pachira_aquatica_01/c', 'pachira_aquatica_01/d'], material: 'wood' }),
  scanned({ id: 'plant_pot_a', name: N('Potted plant', 'Saksı bitkisi'), category: 'indoor', tags: ['plant', 'indoor'], models: ['potted_plant_01', 'potted_plant_04'], material: 'plastic' }),
];
