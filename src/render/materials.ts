// World materials. Everything visible passes through patch(), which adds shadows, haze, probe light, lamps and LOD fades to three's shaders.
import * as THREE from 'three';
import type { Assets } from '../core/assets-loader';
import type { LoadedModel, LoadedTextureSet } from '../core/assets';
import type { MaterialOpts, PrefabContext, TextureId } from '../core/types';
import type { PatchFlags, PatchShared } from './patch';
import { patchShader } from './patch';

export type PlainOpts = Parameters<PrefabContext['plain']>[0];
export interface PatchOpts extends MaterialOpts {
  /** Foliage: bends with the wind of the map. Attribute `aWind` vec4 (sway 0..1, flutter 0..1, phase 0..1, 0.5) steers it, otherwise the height above the object origin. */
  wind?: boolean;
  /** 0..1 sunlight shining through leaves, cloth or paper. */
  translucency?: number;
  /** Transparent surface with full strength reflections. plain() sets it for smooth transparent materials. */
  glass?: boolean;
  /** Screen-door fade by distance through the attribute `aRange`, see fadeRange(). Prefab batches have their own. */
  fade?: boolean;
  /** Mapping and variation stick to the object instead of the world. For things that move. */
  local?: boolean;
}

/** Surfaces with a visible pattern cannot be shifted against themselves to hide the repeat. */
const PATTERN = /brick|tile|plank|panel|sheet|plate|grat(e|ing)|corrugat|shutter|pave|cobble|container|slab|block|factory|fabric|rock_wall|anti_slip|concrete_wall|bark|wood_(?!chip)|laminate|parquet|veneer|roof|slate|wallpaper|ceiling|door|window/;

const patched = new WeakSet<THREE.Material>();
const VEC = (x: number, y: number, z: number, w: number) => ({ value: new THREE.Vector4(x, y, z, w) });

// A material brings its own depth material for wind and alpha tested shadows (userData.depthMaterial). three looks for it on the mesh,
// this forwards the question, so nobody has to remember to assign it. An explicit customDepthMaterial still wins.
const explicitDepth = new WeakMap<THREE.Mesh, THREE.Material>();
Object.defineProperty(THREE.Mesh.prototype, 'customDepthMaterial', {
  configurable: true,
  get(this: THREE.Mesh) { return explicitDepth.get(this) ?? (this.material as THREE.Material | undefined)?.userData?.depthMaterial; },
  set(this: THREE.Mesh, m: THREE.Material | undefined) { if (m) explicitDepth.set(this, m); else explicitDepth.delete(this); },
});

export class Materials {
  private cache = new Map<string, THREE.MeshStandardMaterial>();
  private live = new Set<THREE.Material>();
  /** Alpha tested materials: with MSAA their edges are smoothed by alpha to coverage. */
  private cutouts = new Set<THREE.Material>();
  private msaa = false;
  private share = 0.5;
  private waiting = new Set<Promise<unknown>>();
  /** Texture sets each cached material is made of. */
  private made = new WeakMap<THREE.Material, TextureId[]>();
  private bound = new Map<TextureId, { info: LoadedTextureSet['info']; slots: Record<'a' | 'n' | 'r', THREE.IUniform<THREE.Texture>> }>();

  constructor(private assets: Assets, private shared: PatchShared) {}

  /** PBR material of a texture set. Returns at once with the mean colour, the maps follow when they are loaded. Cached, do not modify it. */
  material(texture: TextureId, opts: PatchOpts = {}): THREE.MeshStandardMaterial {
    return this.cached(`t|${texture}|${stable(opts)}`, () => {
      const base = this.slots(texture), over = opts.overlay ? this.slots(opts.overlay.texture) : null;
      const m = new THREE.MeshStandardMaterial({
        name: texture, color: opts.tint ?? '#ffffff', roughness: opts.roughness ?? 1, metalness: opts.metalness ?? 1,
        vertexColors: opts.vertexColors ?? false, alphaTest: opts.alphaTest ?? 0, side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      });
      this.made.set(m, over ? [texture, opts.overlay!.texture] : [texture]);
      const pattern = PATTERN.test(texture);
      const own: Record<string, THREE.IUniform> = {
        amAlb: base.slots.a, amNrm: base.slots.n, amArm: base.slots.r,
        amMatA: VEC(1 / (opts.scale ?? base.info.size_m), opts.normalScale ?? 1, opts.variation ?? (pattern ? 0.3 : 0.5), opts.wetness ?? 1),
        amMatB: VEC(over ? 1 / (opts.overlay!.scale ?? over.info.size_m) : 1, opts.overlay?.amount ?? 0, opts.translucency ?? 0, opts.overlay?.level ?? 0),
      };
      if (over) { own.amAlb2 = over.slots.a; own.amNrm2 = over.slots.n; own.amArm2 = over.slots.r; }
      return this.apply(m, {
        surface: opts.triplanar === false ? 'uv' : 'triplanar', overlay: !!over, breakTiling: !pattern && !opts.alphaTest,
        wind: opts.wind, translucent: !!opts.translucency, fade: opts.fade, local: opts.local,
      }, own);
    });
  }

  /** Plain coloured material. Smooth and transparent becomes glass. emissiveIntensity 1 shines as bright as white paper, LEDs want 3 to 12. */
  plain(opts: PlainOpts): THREE.MeshStandardMaterial {
    return this.cached(`p|${stable(opts)}`, () => {
      const p = { color: opts.color, roughness: opts.roughness ?? 0.6, metalness: opts.metalness ?? 0, side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide };
      const m = opts.clearcoat ? new THREE.MeshPhysicalMaterial({ ...p, clearcoat: opts.clearcoat, clearcoatRoughness: 0.06 }) : new THREE.MeshStandardMaterial(p);
      if (opts.emissive) { m.emissive.set(opts.emissive); m.emissiveIntensity = opts.emissiveIntensity ?? 1; }
      if (opts.transparent) { m.transparent = true; m.opacity = opts.opacity ?? 0.3; m.depthWrite = false; }
      return this.patch(m, { glass: !!opts.transparent && p.roughness < 0.35 && !opts.emissive });
    });
  }

  /** Makes any three.js material part of the world. Safe to call twice. Works for ShaderMaterials too, see "Custom shaders" in docs/ARCHITECTURE.md. */
  patch<T extends THREE.Material>(m: T, opts: PatchOpts = {}): T {
    if (patched.has(m)) return m;
    const std = m as unknown as THREE.MeshStandardMaterial;
    if (opts.doubleSide) m.side = THREE.DoubleSide;
    if (opts.alphaTest !== undefined) m.alphaTest = opts.alphaTest;
    if (std.isMeshStandardMaterial) {
      if (opts.tint) std.color.multiply(new THREE.Color(opts.tint));
      if (opts.roughness !== undefined) std.roughness = opts.roughness;
      if (opts.metalness !== undefined) std.metalness = opts.metalness;
      if (opts.normalScale !== undefined) std.normalScale.setScalar(opts.normalScale);
      if (opts.vertexColors) std.vertexColors = true;
    }
    return this.apply(m, { wind: opts.wind, translucent: !!opts.translucency, glass: opts.glass, fade: opts.fade }, { amMatA: VEC(1, 1, 0, opts.wetness ?? 0), amMatB: VEC(1, 0, opts.translucency ?? 0, 0) });
  }

  /** Patches all parts of a loaded glTF model and returns it. */
  adopt(model: LoadedModel): LoadedModel {
    for (const l of model.lods) for (const p of l.parts) this.patch(p.material, model.info.foliage ? { wind: true, translucency: 0.8 } : {});
    return model;
  }

  /** Resolves when all textures requested so far have arrived. */
  async settled(): Promise<void> { while (this.waiting.size) await Promise.all([...this.waiting]); }

  /** @internal called by the engine when settings change the shaders */
  recompile(): void { for (const m of this.live) { m.needsUpdate = true; const d = m.userData.depthMaterial as THREE.Material | undefined; if (d) d.needsUpdate = true; } }
  /** @internal */
  multisample(on: boolean): void { if (on !== this.msaa) { this.msaa = on; this.cutouts.forEach((m) => this.cover(m)); } }
  /** @internal mean share of ambient light on foliage, see cover() */
  ambient(share: number): void { this.share = share; this.cutouts.forEach((m) => { m.blendAlpha = share; }); }
  /** @internal binds the maps again after Assets dropped or lost them */
  reload(): void {
    for (const [id, { slots }] of this.bound) {
      const p = this.assets.placeholder(id);
      slots.a.value = p.albedo; slots.n.value = p.normal; slots.r.value = p.arm;
      this.stream(id);
    }
  }

  /** @internal shows better versions of these texture sets as soon as they are loaded */
  refresh(ids: readonly TextureId[]): void {
    this.assets.refresh(ids, (id, t) => { const s = this.bound.get(id)?.slots; if (s) { s.a.value = t.albedo; s.n.value = t.normal; s.r.value = t.arm; } });
  }

  /** Forgets cached materials nobody draws any more. Call it after a map was disposed. */
  trim(scene: THREE.Object3D): void {
    const used = new Set<THREE.Material>();
    scene.traverse((o) => { const m = (o as THREE.Mesh).material; if (Array.isArray(m)) m.forEach((x) => used.add(x)); else if (m) used.add(m); });
    for (const [k, m] of this.cache) if (!used.has(m)) { this.cache.delete(k); m.dispose(); }
    const sets = new Set([...this.cache.values()].flatMap((m) => this.made.get(m) ?? []));
    for (const id of this.bound.keys()) if (!sets.has(id)) this.bound.delete(id);
  }
  dispose(): void { for (const m of [...this.live]) m.dispose(); this.cache.clear(); this.bound.clear(); }

  private cached(key: string, make: () => THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
    let m = this.cache.get(key);
    if (!m) this.cache.set(key, (m = make()));
    return m;
  }

  /** Uniform slots of a texture set, shared by all materials that use it. */
  private slots(id: TextureId): { info: LoadedTextureSet['info']; slots: Record<'a' | 'n' | 'r', THREE.IUniform<THREE.Texture>> } {
    let b = this.bound.get(id);
    if (!b) {
      const p = this.assets.placeholder(id);
      this.bound.set(id, (b = { info: p.info, slots: { a: { value: p.albedo }, n: { value: p.normal }, r: { value: p.arm } } }));
      this.stream(id);
    }
    return b;
  }
  private stream(id: TextureId): void {
    const slots = this.bound.get(id)!.slots;
    const job: Promise<void> = this.assets.texture(id).then((t) => { slots.a.value = t.albedo; slots.n.value = t.normal; slots.r.value = t.arm; }, () => undefined).finally(() => this.waiting.delete(job));
    this.waiting.add(job);
  }

  private apply<T extends THREE.Material>(m: T, flags: PatchFlags, own: Record<string, THREE.IUniform>): T {
    const shared = this.shared, custom = !!(m as unknown as THREE.ShaderMaterial).isShaderMaterial;
    flags.additive ||= m.blending === THREE.AdditiveBlending;
    // Hooks the material already had run first and stay part of the program key.
    const hook = Object.hasOwn(m, 'onBeforeCompile') ? m.onBeforeCompile : null, key = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null;
    const inner = hook && !key ? hook.toString() : '';
    const id = Object.entries(flags).filter(([, v]) => v).map(([k, v]) => `${k}${v === true ? '' : String(v)}`).join();
    m.onBeforeCompile = (shader, renderer) => { hook?.call(m, shader, renderer); patchShader(shader as never, m, flags, shared, own); };
    m.customProgramCacheKey = () => `am|${id}|${shared.shadow}|${shared.quality}|${key ? key.call(m) : inner}`;
    shared.frame.attach(m);
    this.blend(m, flags);
    if (!m.transparent && !flags.additive && (m.alphaTest > 0 || m.alphaToCoverage) && (m as unknown as THREE.MeshStandardMaterial).isMeshStandardMaterial) { this.cutouts.add(m); this.cover(m); }
    // Thin walls and one-sided planes have to stop the sun from both sides.
    if (m.shadowSide === null) m.shadowSide = THREE.DoubleSide;
    if (!m.userData.depthMaterial && !m.transparent && !custom && (flags.wind || (flags.surface && m.alphaTest > 0))) m.userData.depthMaterial = this.depthMaterial(m, flags, own);

    const clone = Object.getPrototypeOf(m).clone as () => T;
    m.clone = (() => {
      // copy() sends userData through JSON and does not take the hooks along.
      const depth = m.userData.depthMaterial as THREE.Material | undefined;
      delete m.userData.depthMaterial;
      const c = clone.call(m);
      if (depth) m.userData.depthMaterial = depth;
      if (hook) c.onBeforeCompile = hook;
      if (key) c.customProgramCacheKey = key;
      return this.apply(c, { ...flags }, own);
    }) as never;
    this.live.add(m);
    patched.add(m);
    m.addEventListener('dispose', () => { this.live.delete(m); this.cutouts.delete(m); (m.userData.depthMaterial as THREE.Material | undefined)?.dispose(); });
    return m;
  }

  /** The alpha channel of the scene belongs to the occlusion pass, transparent surfaces must not write their opacity into it. */
  private blend(m: THREE.Material, f: PatchFlags): void {
    if (!m.transparent && !f.additive) return;
    if (m.blending !== THREE.NormalBlending && m.blending !== THREE.AdditiveBlending) return;
    const add = m.blending === THREE.AdditiveBlending, pre = m.premultipliedAlpha || f.glass;
    m.blending = THREE.CustomBlending;
    m.blendEquation = THREE.AddEquation;
    m.blendSrc = pre ? THREE.OneFactor : THREE.SrcAlphaFactor;
    m.blendDst = add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
    m.blendSrcAlpha = THREE.ZeroFactor;
    m.blendDstAlpha = add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
    if (f.glass) m.premultipliedAlpha = false;
  }

  /** Coverage needs the alpha that the occlusion pass reads as the share of ambient light. Blending replaces what is stored by a constant. */
  private cover(m: THREE.Material): void {
    m.alphaToCoverage = this.msaa;
    m.blending = this.msaa ? THREE.CustomBlending : THREE.NormalBlending;
    m.blendEquation = THREE.AddEquation;
    m.blendSrc = THREE.OneFactor; m.blendDst = THREE.ZeroFactor;
    m.blendSrcAlpha = THREE.ConstantAlphaFactor; m.blendDstAlpha = THREE.ZeroFactor;
    m.blendAlpha = this.share;
    m.needsUpdate = true;
  }

  private depthMaterial(m: THREE.Material, flags: PatchFlags, own: Record<string, THREE.IUniform>): THREE.MeshDepthMaterial {
    const s = m as THREE.MeshStandardMaterial, shared = this.shared;
    const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: m.alphaTest });
    if (!flags.surface) { d.map = s.map; d.alphaMap = s.alphaMap; }
    const f: PatchFlags = { wind: flags.wind, surface: m.alphaTest > 0 ? flags.surface : undefined };
    d.onBeforeCompile = (shader) => { patchShader(shader as never, d, f, shared, own); };
    d.customProgramCacheKey = () => `amd|${f.wind ? 'w' : ''}${f.surface ?? ''}|${shared.quality}`;
    shared.frame.attach(d);
    return d;
  }
}

/**
 * Gives a geometry a visible distance range for materials with `fade: true`: it fades in around `near` and out around `far` (0 = never),
 * each over `band` metres. Two levels of detail with the same switch distance and band cross-fade without holes.
 */
export function fadeRange(g: THREE.BufferGeometry, near: number, far: number, band = 4): THREE.BufferGeometry {
  g.setAttribute('aRange', new THREE.InstancedBufferAttribute(new Float32Array([near, far, Math.max(band, 0.01), 2]), 4, false, 1 << 20));
  return g;
}

function stable(o: object): string {
  return JSON.stringify(o, (_k, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
}
