// The PrefabContext handed to PrefabDef.build(): engine materials, preloaded models, seeded random numbers.
import * as THREE from 'three';
import type { Engine } from '../../render/engine';
import type { MaterialOpts, ModelId, PrefabContext, PrefabDef, PrefabParams, TextureId } from '../../core/types';

type ContextModel = ReturnType<PrefabContext['model']>;
export interface WorldPrefabContext extends PrefabContext {
  patch<T extends THREE.Material>(m: T, opts?: MaterialOpts & { wind?: boolean }): T;
  /**
   * Loads models and texture sets named by `needs` of the given prefabs. Missing assets are reported once and replaced by a stand-in.
   * `onModels`: from here on shapes can be built, materials show their mean colour until the textures are there.
   */
  preload(items: { def: PrefabDef; params: PrefabParams }[], onProgress?: (done: number, total: number) => void, onModels?: () => void): Promise<void>;
  /** For modules that keep materials or textures of their own: called when the world of this context is disposed. */
  onDispose(free: () => void): void;
  /** Called while a map is edited, with every material that is still in use: colour pickers leave hundreds of unused ones behind. */
  onTrim(trim: (used: ReadonlySet<THREE.Material>) => void): void;
  trim(used: ReadonlySet<THREE.Material>): void;
  dispose(): void;
}

/** Small, fast and good enough for placement: mulberry32. */
export function rng(seed: number): () => number {
  let a = (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function createPrefabContext(engine: Engine): WorldPrefabContext {
  const models = new Map<ModelId, ContextModel>();
  const { materials, assets } = engine;
  const free: (() => void)[] = [];
  const trims: ((used: ReadonlySet<THREE.Material>) => void)[] = [];

  const standIn = (id: ModelId): ContextModel => {
    const geometry = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    console.warn(`model ${id} is not loaded, a box is used`);
    return {
      lods: [{ distance: 0, parts: [{ geometry, material: materials.plain({ color: '#8a8a86', roughness: 0.9 }), matrix: new THREE.Matrix4() }] }],
      bounds: new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5)),
    };
  };
  const loadModel = async (id: ModelId): Promise<void> => {
    if (models.has(id)) return;
    try {
      const m = materials.adopt(await assets.model(id));
      models.set(id, { lods: m.lods, collider: m.collider, bounds: m.bounds });
    } catch (e) {
      console.warn(`model ${id} failed to load`, e);
    }
  };

  return {
    material: (texture, opts) => materials.material(texture, opts),
    plain: (opts) => materials.plain(opts),
    patch: (m, opts) => materials.patch(m, opts),
    model(id) {
      let m = models.get(id);
      if (!m) models.set(id, (m = standIn(id)));
      return m;
    },
    rng,
    onDispose: (f) => { free.push(f); },
    onTrim: (f) => { trims.push(f); },
    trim(used) { for (const f of trims) f(used); },
    dispose() { trims.length = 0; for (const f of free.splice(0)) f(); models.clear(); },
    async preload(items, onProgress, onModels) {
      const wantedModels = new Set<ModelId>();
      const wantedTextures = new Set<TextureId>();
      for (const { def, params } of items) {
        const n = def.needs?.(params);
        n?.models?.forEach((m) => { if (!models.has(m)) wantedModels.add(m); });
        n?.textures?.forEach((t) => wantedTextures.add(t));
      }
      const total = wantedModels.size + wantedTextures.size;
      let done = 0;
      const step = () => onProgress?.(++done, total);
      await Promise.all([
        Promise.all([...wantedModels].map((m) => loadModel(m).then(step))).then(onModels),
        ...[...wantedTextures].map((t) => assets.texture(t).then(step, (e: unknown) => { console.warn(`texture ${t} failed to load`, e); step(); })),
      ]);
    },
  };
}
