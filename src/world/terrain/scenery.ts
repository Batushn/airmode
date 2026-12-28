// What stands in the distance beyond the playable square: woods made of the tree cards of the vegetation module, hedges in the fields, a town.
import * as THREE from 'three';
import type { PrefabParams, PrefabPart, QualityLevel, SkyId, TerrainDef } from '../../core/types';
import type { Engine } from '../../render/engine';
import { rng } from '../../render/noise';
import type { WorldPrefabContext } from '../prefabs/context';
import { fbmNoise, patchNoise } from './noise';
import type { Wide } from './wide';
import { themeOf } from './wide';
import { Town, townTree } from './town';

/** What the scenery needs to know about the ground it stands on. */
export interface SceneryGround {
  readonly def: TerrainDef;
  readonly size: number;
  readonly wide: Wide;
  height(x: number, z: number): number;
}

const TREES: Record<QualityLevel, { count: number; reach: number }> = {
  low: { count: 7000, reach: 420 }, medium: { count: 18000, reach: 750 }, high: { count: 34000, reach: 1100 }, ultra: { count: 56000, reach: 1500 },
};
const TOWN: Record<QualityLevel, { count: number; reach: number }> = {
  low: { count: 1100, reach: 1500 }, medium: { count: 2400, reach: 2100 }, high: { count: 4200, reach: 2700 }, ultra: { count: 6500, reach: 3300 },
};
/** Distance from the border up to which single trees stand. Farther woods are drawn by the ground shader. */
export const treeReach = (q: QualityLevel): number => TREES[q].reach;

type Pick = [prefab: string, share: number, params: PrefabParams];
function species(def: TerrainDef): Pick[] {
  const theme = themeOf(def), kind = def.horizon;
  if (theme === 'snow') return [['tree_spruce', 0.75, { variant: 1, height: 17, snow: true }], ['tree_spruce', 0.25, { variant: 2, height: 13, snow: true }]];
  if (theme === 'dry' || theme === 'arid') return [['tree_olive', 0.7, { variant: 1, height: 5 }], ['tree_pine', 0.3, { variant: 2, height: 11 }]];
  if (kind === 'mountains') return [['tree_spruce', 0.6, { variant: 1, height: 20 }], ['tree_spruce', 0.25, { variant: 3, height: 15 }], ['tree_pine', 0.15, { variant: 2, height: 17 }]];
  if (kind === 'forest') return [['tree_spruce', 0.35, { variant: 1, height: 20 }], ['tree_pine', 0.25, { variant: 1, height: 18 }], ['tree_oak', 0.25, { variant: 1, height: 16 }], ['tree_birch', 0.15, { variant: 1, height: 15 }]];
  if (kind === 'sea') return [['tree_pine', 0.6, { variant: 1, height: 13 }], ['tree_oak', 0.4, { variant: 2, height: 10 }]];
  return [['tree_oak', 0.4, { variant: 1, height: 15 }], ['tree_linden', 0.35, { variant: 2, height: 16 }], ['tree_poplar', 0.08, { variant: 1, height: 20 }], ['tree_spruce', 0.17, { variant: 2, height: 17 }]];
}

export class Scenery {
  readonly root = new THREE.Group();
  /** Resolves when everything is planted. */
  readonly ready: Promise<void>;
  private context: WorldPrefabContext | null = null;
  private town: Town | null = null;
  private readonly owned: { dispose(): void }[] = [];
  private gone = false;

  constructor(private readonly ground: SceneryGround, private readonly engine: Engine) {
    this.root.name = 'scenery';
    if (ground.wide.town && !ground.def.bare_town) {
      const { count, reach } = TOWN[engine.settings.quality], { wide } = ground;
      const town = this.town = new Town({ half: ground.size / 2, density: (x, z) => wide.townAt(x, z), height: (x, z) => ground.height(x, z), core: wide.core, old: ground.def.old_town, low: ground.def.skyline === false, white: ground.def.whitewash }, engine, count, reach);
      this.owned.push(town);
      if (town.mesh.count) this.root.add(town.mesh);
    }
    this.ready = ground.wide.forest ? this.woods().catch((e: unknown) => { console.warn('[terrain] the distant woods are missing', e); }) : Promise.resolve();
  }

  /** Lights the windows after sunset. */
  update(): void {
    if (!this.town) return;
    const kind = this.engine.env && this.engine.assets.manifest.skies[this.engine.env.sky as SkyId]?.kind;
    this.town.setNight(kind === 'night' ? 1 : kind === 'dusk' ? 0.8 : 0);
  }

  private async woods(): Promise<void> {
    const { ground, engine } = this;
    const [{ createPrefabContext }, { getPrefab, resolveParams }] = await Promise.all([import('../prefabs/context'), import('../prefabs/registry'), import('../vegetation/index')]);
    if (this.gone) return;
    const ctx = this.context = createPrefabContext(engine);
    const picks = species(ground.def).flatMap(([id, share, p]) => { const def = getPrefab(id); return def ? [{ def, share, params: resolveParams(def, p) }] : []; });
    await ctx.preload(picks.map((p) => ({ def: p.def, params: p.params })));
    if (this.gone) { ctx.dispose(); return; }
    const places = this.plant(picks.map((p) => p.share));
    for (let k = 0; k < picks.length; k++) {
      const list = places[k]!;
      if (!list.length) continue;
      const built = await picks[k]!.def.build(ctx, picks[k]!.params);
      if (this.gone) return;
      const card = built.parts.find((p) => p.range && p.range[1] === Infinity);
      if (!card) continue;
      // The crowns of a whole wood shade each other: single leaves may glisten, but not all trees towards the sun at once
      (card.material as THREE.MeshStandardMaterial).roughness = 0.92;
      this.owned.push(card.geometry);
      // One mesh for each quarter of the horizon: a view then leaves out the woods behind it.
      for (let quarter = 0; quarter < 4; quarter++) this.stand(`woods ${picks[k]!.def.id}`, card, list.filter((_, i) => { const o = i - (i % 5); return (list[o]! > 0 ? 1 : 0) + (list[o + 2]! > 0 ? 2 : 0) === quarter; }));
    }
  }
  private stand(name: string, card: PrefabPart, list: number[]): void {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(card.geometry, card.material as THREE.Material, list.length / 5);
    const m = mesh.instanceMatrix.array as Float32Array, c3 = new THREE.Color();
    let near = 0;
    for (let i = 0; i < list.length / 5; i++) {
      const [x, y, z, s, od] = list.slice(i * 5, i * 5 + 5) as [number, number, number, number, number], o = i * 16, a = (x * 12.9898 + z * 78.233) % 6.283, c = Math.cos(a) * s, q = Math.sin(a) * s;
      m[o] = c; m[o + 2] = -q; m[o + 5] = s * (0.92 + 0.16 * ((a * 7) % 1)); m[o + 8] = q; m[o + 10] = c; m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
      // Stands of different age and every tree on its own: from afar a wood is a patchwork of greens, and darker than one tree in the sun
      const stand = fbmNoise(x - 77, z + 41, 150), own = (a * 5.3) % 1, v = 0.42 + 0.42 * stand + 0.22 * own, warm = ((a * 11.7) % 1 - 0.45) * 0.3 + (stand - 0.5) * 0.35;
      mesh.setColorAt(i, c3.setRGB(v * (1 + warm * 0.8), v, v * (1 - warm * 0.35)));
      if (od < 260) near = i + 1;
    }
    const all = mesh.count;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.name = name;
    mesh.computeBoundingSphere(); mesh.matrixAutoUpdate = false; mesh.raycast = () => undefined;
    mesh.receiveShadow = true;
    // Only trees next to the border are inside the shadow cascades; the list is sorted by distance.
    mesh.castShadow = this.engine.settings.quality !== 'low';
    mesh.onBeforeShadow = () => { mesh.count = near; };
    mesh.onAfterShadow = () => { mesh.count = all; };
    this.owned.push(mesh);
    this.root.add(mesh);
  }

  /** x, y, z, scale and distance to the border per tree, one list per species, near trees first. */
  private plant(shares: number[]): number[][] {
    const { ground } = this, { wide } = ground, { count, reach } = TREES[this.engine.settings.quality];
    const half = ground.size / 2, r = rng(1234 + ground.def.ops.length * 77);
    const out: number[][] = shares.map(() => []);
    // rings of growing spacing around the square, so that the forest thins out where the shader takes over
    const rings = 24, cells: [number, number, number][] = [];
    let share = 0;
    for (let k = 0; k < rings; k++) {
      const a = 4 + (reach - 4) * (k / rings) ** 1.35, b = 4 + (reach - 4) * ((k + 1) / rings) ** 1.35;
      const pitch = 6.2 + 7 * (k / rings);
      const area = (2 * (half + b)) ** 2 - (2 * (half + a)) ** 2;
      cells.push([a, b, pitch]); share += area / pitch ** 2;
    }
    const thin = Math.min(1, (count * 2.4) / share);
    for (const [a, b, pitch0] of cells) {
      const pitch = pitch0 / Math.sqrt(thin);
      const outer = half + b;
      for (let z = -outer; z < outer; z += pitch) for (let x = -outer; x < outer; x += pitch) {
        const inner = Math.max(Math.abs(x), Math.abs(z)) - half;
        if (inner < a) { if (x < 0 && Math.abs(z) < half + a) x = Math.max(x, half + a - pitch); continue; }
        const px = x + (r() - 0.5) * pitch * 0.95, pz = z + (r() - 0.5) * pitch * 0.95, od = Math.hypot(Math.max(Math.abs(px) - half, 0), Math.max(Math.abs(pz) - half, 0));
        if (od < 4 || od > reach) continue;
        const forest = wide.forestAt(px, pz);
        // closed woods where the map says so, hedges along the fields, lone trees elsewhere
        const border = wide.fieldBorder(px, pz), wood = forest * forest * (3 - 2 * forest);
        const street = wide.town ? townTree(px, pz, half, (a, b) => wide.townAt(a, b)) : -1;
        const chance = street >= 0 ? street : border >= 0 ? (border < 3.5 ? 0.55 * Math.min(1, Math.max(0, patchNoise(px, pz, 210) * 3 - 1)) : wood > 0.8 ? wood : 0) : Math.max(wood, 0.01);
        if (r() > chance) continue;
        const y = ground.height(px, pz);
        const e = 3, slope = Math.hypot(ground.height(px + e, pz) - y, ground.height(px, pz + e) - y) / e;
        if (slope > 1.1 || y < this.shore) continue;
        // kinds stand in groups
        let q = Math.min(0.999, Math.max(0, fbmNoise(px + 333, pz, 190) * 1.5 - 0.25 + (r() - 0.5) * 0.5)), kind = 0;
        while (kind < shares.length - 1 && q > shares[kind]!) q -= shares[kind++]!;
        const edge = 0.62 + 0.38 * Math.min(1, forest * 1.4);
        out[kind]!.push(px, y - 0.15 - slope * 0.5, pz, (0.72 + 0.55 * r()) * edge, od);
      }
    }
    return out.map((l) => {
      const order = Array.from({ length: l.length / 5 }, (_, i) => i).sort((p, q) => l[p * 5 + 4]! - l[q * 5 + 4]!);
      return order.flatMap((i) => l.slice(i * 5, i * 5 + 5));
    });
  }

  /** Nothing grows below this level, set before the first planting by maps with water. */
  private get shore(): number { const { horizon, ops } = this.ground.def; return horizon === 'sea' || ops.some((o) => o.op === 'coast') ? 1.5 : -1e9; }

  dispose(): void {
    this.gone = true;
    this.root.removeFromParent();
    for (const o of this.owned) o.dispose();
    this.context?.dispose();
    this.root.clear();
  }
}
