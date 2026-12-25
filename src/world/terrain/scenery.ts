// What stands in the distance beyond the playable square: woods made of the tree cards of the vegetation module, hedges in the fields, a town.
import * as THREE from 'three';
import type { PrefabParams, QualityLevel, TerrainDef } from '../../core/types';
import type { Engine } from '../../render/engine';
import { rng } from '../../render/noise';
import type { WorldPrefabContext } from '../prefabs/context';
import { fbmNoise, patchNoise } from './noise';
import type { Wide } from './wide';
import { themeOf } from './wide';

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
  private readonly owned: { dispose(): void }[] = [];
  private gone = false;

  constructor(private readonly ground: SceneryGround, private readonly engine: Engine) {
    this.root.name = 'scenery';
    if (ground.def.horizon === 'city') this.city();
    this.ready = ground.wide.forest ? this.woods().catch((e: unknown) => { console.warn('[terrain] the distant woods are missing', e); }) : Promise.resolve();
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
      mesh.name = `woods ${picks[k]!.def.id}`;
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.raycast = () => undefined;
      mesh.receiveShadow = true;
      // Only trees next to the border are inside the shadow cascades; the list is sorted by distance.
      mesh.castShadow = engine.settings.quality !== 'low';
      mesh.onBeforeShadow = () => { mesh.count = near; };
      mesh.onAfterShadow = () => { mesh.count = all; };
      this.owned.push(mesh);
      this.root.add(mesh);
    }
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
        const forest = wide.forestAt(px, pz) * Math.min(1, od / 60);
        // closed woods where the map says so, hedges along the fields, lone trees elsewhere
        const border = wide.fieldBorder(px, pz), wood = forest * forest * (3 - 2 * forest);
        const chance = border >= 0 ? (border < 3.5 ? 0.55 * Math.min(1, Math.max(0, patchNoise(px, pz, 210) * 3 - 1)) : wood > 0.8 ? wood : 0) : Math.max(wood, 0.01);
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
  private get shore(): number { return this.ground.def.horizon === 'sea' ? 1.5 : -1e9; }

  /** A town as a crowd of boxes with a facade shader: low houses outside, blocks further in and one group of towers. */
  private city(): void {
    const { ground, engine } = this, half = ground.size / 2, r = rng(77 + ground.def.ops.length);
    const turn = r() * Math.PI * 2, core = half + 1700, cx = Math.cos(turn) * core, cz = Math.sin(turn) * core;
    const max = { low: 900, medium: 1700, high: 2600, ultra: 3600 }[engine.settings.quality];
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), facade(engine), max);
    const info = new Float32Array(max * 4), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    let i = 0;
    for (let tries = 0; i < max && tries < max * 12; tries++) {
      const near = r() < 0.45;
      const a = near ? r() * Math.PI * 2 : turn + (r() - 0.5) * 2.4, od = near ? 60 + 1500 * r() ** 1.4 : 250 + 3000 * r();
      let x = Math.cos(a) * (half * 1.2 + od), z = Math.sin(a) * (half * 1.2 + od);
      if (Math.max(Math.abs(x), Math.abs(z)) < half + 35) continue;
      // blocks of 90 m with streets in between
      const d = Math.hypot(x - cx, z - cz), grid = 0.35 + Math.floor(patchNoise(x, z, 1900) * 3) * 0.3, c = Math.cos(grid), s = Math.sin(grid);
      let u = x * c + z * s, v = -x * s + z * c;
      const bu = Math.round(u / 92), bv = Math.round(v / 74);
      u = bu * 92 + Math.max(-34, Math.min(34, u - bu * 92)); v = bv * 74 + Math.max(-26, Math.min(26, v - bv * 74));
      x = u * c - v * s; z = u * s + v * c;
      const dense = Math.exp(-((d / 900) ** 2)), built = fbmNoise(x, z, 800);
      if (built + dense < 0.42) continue;
      const tower = dense > 0.35 && r() < dense * 0.55;
      const h = tower ? 45 + 150 * r() ** 1.8 * dense : (6 + 6 * r()) * (1 + 3.2 * dense * r() + (built > 0.6 ? r() * 1.4 : 0));
      const w = tower ? 18 + 22 * r() : 10 + 22 * r(), l = tower ? w * (0.8 + 0.5 * r()) : 10 + 16 * r();
      const y = Math.min(ground.height(x, z), ground.height(x + w / 2, z), ground.height(x - w / 2, z)) - 1;
      m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, -grid), new THREE.Vector3(w, h, l));
      mesh.setMatrixAt(i, m);
      info[i * 4] = r(); info[i * 4 + 1] = r(); info[i * 4 + 2] = tower ? 0.5 + r() * 0.5 : r() * 0.5; info[i * 4 + 3] = r();
      i++;
    }
    mesh.count = i;
    mesh.geometry.setAttribute('house', new THREE.InstancedBufferAttribute(info, 4));
    mesh.name = 'skyline';
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.raycast = () => undefined;
    mesh.receiveShadow = true;
    this.owned.push(mesh, mesh.geometry, mesh.material as THREE.Material);
    this.root.add(mesh);
  }

  dispose(): void {
    this.gone = true;
    this.root.removeFromParent();
    for (const o of this.owned) o.dispose();
    this.context?.dispose();
    this.root.clear();
  }
}

function facade(engine: Engine): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ name: 'skyline', roughness: 0.8 });
  const swap = (s: string, a: string, b: string) => s.replace(a, () => b);
  m.onBeforeCompile = (s) => {
    s.vertexShader = swap(s.vertexShader, '#include <common>', '#include <common>\nattribute vec4 house; varying vec4 vHouse; varying highp vec3 vAt; varying vec3 vSide;');
    s.vertexShader = swap(s.vertexShader, '#include <begin_vertex>', `#include <begin_vertex>
      vHouse = house; vSide = normal;
      vec3 dim = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vAt = position * dim;`);
    let f = s.fragmentShader;
    f = swap(f, '#include <common>', '#include <common>\nvarying vec4 vHouse; varying highp vec3 vAt; varying vec3 vSide; float skyGlass = 0.0; float skyLit = 0.0;');
    f = swap(f, '#include <map_fragment>', /* glsl */ `
      {
        bool roof = vSide.y > 0.5;
        vec3 wall = vHouse.x < 0.3 ? vec3(0.42, 0.39, 0.34) : vHouse.x < 0.55 ? vec3(0.30, 0.16, 0.11) : vHouse.x < 0.8 ? vec3(0.34, 0.34, 0.33) : vec3(0.50, 0.45, 0.36);
        wall *= 0.7 + 0.5 * vHouse.y;
        vec3 col = wall;
        if (roof) col = vHouse.z < 0.5 && vHouse.y > 0.4 ? vec3(0.24, 0.10, 0.06) : vec3(0.17, 0.17, 0.165);
        else {
          vec2 q = vec2(abs(vSide.x) > 0.5 ? vAt.z : vAt.x, vAt.y) / vec2(vHouse.z > 0.5 ? 1.6 : 3.1, 3.3);
          vec2 e = fract(q) - 0.5, w = fwidth(q);
          vec2 size = vHouse.z > 0.5 ? vec2(0.42, 0.36) : vec2(0.24, 0.27);
          vec2 in1 = clamp((size - abs(e)) / max(w, 1e-3) + 0.5, 0.0, 1.0);
          float fine = 1.0 - smoothstep(0.4, 1.1, max(w.x, w.y));
          skyGlass = mix(4.0 * size.x * size.y, in1.x * in1.y, fine);
          float id = fract(sin(dot(floor(q) + vHouse.w * 71.0, vec2(12.9898, 78.233))) * 43758.5453);
          skyLit = mix(0.3, step(0.7, id), fine) * skyGlass;
          col = mix(wall, vec3(0.03, 0.035, 0.04), skyGlass);
        }
        diffuseColor.rgb = col;
      }`);
    f = swap(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.85, 0.12, skyGlass);');
    // at dusk the windows are lit
    f = swap(f, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.72, 0.42) * skyLit * 0.9 * smoothstep(0.12, -0.02, amMisc.z);');
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'terrain-skyline';
  return engine.materials.patch(m);
}
