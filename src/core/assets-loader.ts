// Runtime side of the asset pipeline (tools/assets): textures, skies and models from public/assets.
//
// Conventions of the files (see docs/ASSETS.md):
// - texture sets repeat, their v axis points up in the picture and +G of the normal map is +v, so `texture.xyz * 2 - 1` with the
//   tangent frame (dP/du, dP/dv, N) is right without flips. Alpha of the albedo is height 0..1. arm = occlusion, roughness, metalness.
// - model textures follow glTF (v down), GLTFLoader already corrects normalScale for them.
// - sky textures are equirect in the orientation of three.js, `background` needs the gain map (SKY_GLSL).
//
// Decoding runs in workers. Uploads to the GPU are spread over time slices so that the main thread never stalls for long, and the CPU
// copy is dropped afterwards. Loaded textures are shared by everybody: do not change their parameters and do not clone them.
import * as THREE from 'three';
import { device } from './device';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type {
  AssetProgress, LoadedModel, LoadedModelPart, LoadedSky, LoadedTextureArray, LoadedTextureSet, Manifest, ModelInfo, SkyInfo, TextureInfo,
} from './assets';
import { cutKtx2, skipFor } from './ktx2-cut';
import type { ModelId, SkyId, TextureId } from './types';

/** Radiance of the sky background in direction `dir` (unit vector, before sky_rotation). */
export const SKY_GLSL = /* glsl */ `
vec3 skyBackground(sampler2D base, sampler2D gain, vec3 dir) {
  vec2 uv = vec2(atan(dir.z, dir.x) * 0.15915494309 + 0.5, asin(clamp(dir.y, -1.0, 1.0)) * 0.31830988618 + 0.5);
  return textureLod(base, uv, 0.0).rgb * textureLod(gain, uv, 0.0).r;
}
`;

/** Largest side in pixels that is loaded of the maps of a texture set. */
export interface TextureLimit { albedo: number; normal: number; arm: number; /** So many pixels per metre are plenty: the largest level is left out when the next one still has them. */ perMetre?: number }
export const FULL_SIZE: TextureLimit = { albedo: Infinity, normal: Infinity, arm: Infinity };
const MAPS = ['albedo', 'normal', 'arm'] as const;

const MAX_DOWNLOADS = 6;
const UPLOAD_SLICE_MS = 4;
const RETRIES = 2;

const WHOLE = { skip: 0, bytes: Infinity };

type Task<T> = () => Promise<T>;
/** Runs tasks with limited parallelism, first come first served. */
class Gate {
  private active = 0;
  private readonly waiting: (() => void)[] = [];
  constructor(private readonly limit: number) {}
  async run<T>(task: Task<T>): Promise<T> {
    if (this.active >= this.limit) await new Promise<void>((r) => this.waiting.push(r));
    this.active++;
    try { return await task(); } finally { this.active--; this.waiting.shift()?.(); }
  }
}

/** Which block formats the transcoder may use, filled by detectSupport. The typings do not know it. */
const config = (k: KTX2Loader): Record<string, boolean> => (k as unknown as { workerConfig: Record<string, boolean> }).workerConfig;

const srgb8 = (linear: number): number => {
  const c = Math.min(1, Math.max(0, linear));
  return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
};

function pixels(data: number[], size: number, srgb: boolean): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array(data), size, size);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = size > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = size > 1;
  t.needsUpdate = true;
  return t;
}

const NEUTRAL_INFO: TextureInfo = { albedo: '', normal: '', arm: '', size_m: 1, avg: [0.2, 0.2, 0.2], rough: 0.8, tags: ['fallback'] };

function placeholderSet(info: TextureInfo): LoadedTextureSet {
  const [r, g, b] = info.avg;
  return {
    info,
    albedo: pixels([srgb8(r), srgb8(g), srgb8(b), 128], 1, true),
    normal: pixels([128, 128, 255, 255], 1, false),
    arm: pixels([255, Math.round(info.rough * 255), 0, 255], 1, false),
  };
}

/** Grey one metre checker for ids that do not exist: visible as a mistake, but not disturbing. */
function checkerSet(): LoadedTextureSet {
  const n = 64;
  const d: number[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = ((x >> 5) ^ (y >> 5)) & 1 ? 138 : 116;
    d.push(v, v, v, 128);
  }
  const flat = placeholderSet(NEUTRAL_INFO);
  return { ...flat, albedo: pixels(d, n, true) };
}

/** Plain gradient sky in the same format as a real one. */
function fallbackSky(): LoadedSky {
  const w = 64, h = 32;
  const light = new Uint16Array(w * h * 4);
  const base = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const up = ((y + 0.5) / h) * 2 - 1;
    const t = Math.pow(Math.abs(up), 0.6);
    const c = up > 0 ? [0.95 - 0.6 * t, 0.98 - 0.45 * t, 1 - 0.1 * t] : [0.32, 0.31, 0.3];
    const i = (y * w + x) * 4;
    for (let k = 0; k < 3; k++) { light[i + k] = THREE.DataUtils.toHalfFloat(c[k]); base[i + k] = srgb8(c[k]); }
    light[i + 3] = THREE.DataUtils.toHalfFloat(1); base[i + 3] = 255;
  }
  const lightTex = new THREE.DataTexture(light, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  const baseTex = new THREE.DataTexture(base, w, h);
  baseTex.colorSpace = THREE.SRGBColorSpace;
  const gain = new THREE.DataTexture(new Uint16Array(4).fill(THREE.DataUtils.toHalfFloat(1)), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  for (const t of [lightTex, baseTex, gain]) skyParams(t);
  const info: SkyInfo = {
    light: '', background: '', gain: '', kind: 'day', sun: { dir: [0.45, 0.72, 0.53], color: [1, 0.95, 0.88], intensity: 5 },
    sh: [[2, 2.05, 2.2], [0.35, 0.4, 0.55], ...Array.from({ length: 7 }, () => [0, 0, 0])], horizon: [0.85, 0.9, 0.97], exposure: 0.6, tags: ['fallback'],
  };
  return { info, light: lightTex, background: baseTex, gain };
}

function skyParams(t: THREE.Texture): void {
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.needsUpdate = true;
}

const mipBytes = (t: THREE.Texture): number => {
  const mips = (t.mipmaps ?? []) as { data?: ArrayBufferView | null }[];
  if (mips.length) return mips.reduce((s, m) => s + (m.data?.byteLength ?? 0), 0);
  const image = t.image as { data?: ArrayBufferView } | undefined;
  return image?.data?.byteLength ?? 0;
};

function geometryBytes(g: THREE.BufferGeometry): number {
  let n = g.index?.array.byteLength ?? 0;
  const seen = new Set<ArrayBufferLike>();
  for (const a of Object.values(g.attributes)) {
    const buffer = a.array.buffer as ArrayBufferLike;
    if (!seen.has(buffer)) { seen.add(buffer); n += a.array.byteLength; }
  }
  return n;
}

export class Assets {
  readonly manifest: Manifest;
  /** Estimated GPU memory of everything this loader keeps, in bytes. */
  readonly memory = { textures: 0, geometry: 0 };
  /** Uploaded textures drop their CPU copy. Turn off when a second WebGL context has to use the same textures. */
  releaseCpuCopies = true;
  /** For everything loaded from now on, see setLimit(). */
  limit: TextureLimit = FULL_SIZE;
  /** Sets that were loaded smaller than they are, with the limit they were loaded with. */
  private readonly small = new Map<TextureId, TextureLimit>();
  /** Sets that change over to a better version right now. */
  private readonly turns = new Map<TextureId, Promise<void>>();

  private readonly textures = new Map<TextureId, Promise<LoadedTextureSet>>();
  private readonly placeholders = new Map<TextureId, LoadedTextureSet>();
  private readonly arrays = new Map<string, Promise<LoadedTextureArray>>();
  private readonly models = new Map<ModelId, Promise<LoadedModel>>();
  private readonly gltfs = new Map<string, Promise<GLTF>>();
  private readonly skies = new Map<SkyId, Promise<LoadedSky>>();
  private readonly bytesOf = new WeakMap<THREE.Texture, number>();
  private readonly downloads = new Gate(MAX_DOWNLOADS);
  private readonly uploads: { texture: THREE.Texture; done: () => void }[] = [];
  private uploading = false;
  private readonly listeners = new Set<(p: AssetProgress) => void>();
  private readonly progress: AssetProgress = { done: 0, total: 0, bytes: 0, bytesTotal: 0, label: '' };
  private readonly anisotropy: number;
  private checker?: LoadedTextureSet;
  private uniform?: KTX2Loader;
  private readonly warned = new Set<string>();

  private constructor(private readonly renderer: THREE.WebGLRenderer, private readonly base: string, manifest: Manifest, private readonly ktx2: KTX2Loader, private readonly gltf: GLTFLoader, private readonly makeKtx2: (workers: number) => KTX2Loader) {
    this.manifest = manifest;
    this.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }

  /** `base` is the folder of manifest.json with a trailing slash; by default `assets/` next to the application. */
  static async load(renderer: THREE.WebGLRenderer, base?: string): Promise<Assets> {
    // The dev server lists public/ once at its start and answers 404 for files that the pipeline adds later, except under their real path.
    const app = new URL(import.meta.env.BASE_URL + (import.meta.env.DEV ? 'public/' : ''), document.baseURI);
    const folder = base ? new URL(base, document.baseURI).href : new URL('assets/', app).href;
    const response = await fetch(folder + 'manifest.json');
    if (!response.ok) throw new Error(`assets/manifest.json: HTTP ${response.status}`);
    const manifest = await response.json() as Manifest;
    // Every worker holds its own transcoder heap. An iPhone closes the tab at a memory limit well below what it has, so it gets one.
    const cores = device.ios ? 1 : navigator.hardwareConcurrency || 4;
    const makeKtx2 = (workers: number) => new KTX2Loader().setTranscoderPath(new URL('basis/', app).href).setWorkerLimit(workers).detectSupport(renderer);
    const ktx2 = makeKtx2(cores >= 8 ? 4 : cores >= 4 ? 2 : 1);
    // With BC7 around, everything becomes BC7. Otherwise a Mac gets ETC2 for ETC1S files and ASTC for UASTC files, which cannot share an array.
    if (config(ktx2).bptcSupported) Object.assign(config(ktx2), { astcSupported: false, etc1Supported: false, etc2Supported: false });
    MeshoptDecoder.useWorkers?.(cores >= 4 ? 2 : 1);
    const gltf = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
    return new Assets(renderer, folder, manifest, ktx2, gltf, makeKtx2);
  }

  // ─── Lookups

  has(kind: 'texture' | 'model' | 'sky', id: string): boolean {
    return id in (kind === 'texture' ? this.manifest.textures : kind === 'model' ? this.manifest.models : this.manifest.skies);
  }

  /** Facts about a texture set without loading it; neutral values for unknown ids. */
  textureInfo(id: TextureId): TextureInfo { return this.manifest.textures[id] ?? NEUTRAL_INFO; }

  /** 1x1 textures with the average colour and roughness, available at once. For the time until `texture(id)` resolves. */
  placeholder(id: TextureId): LoadedTextureSet {
    let p = this.placeholders.get(id);
    if (!p) this.placeholders.set(id, p = placeholderSet(this.textureInfo(id)));
    return p;
  }

  // ─── Loading

  texture(id: TextureId): Promise<LoadedTextureSet> {
    return this.cached(this.textures, id, async () => {
      const info = this.manifest.textures[id];
      if (!info) { this.warn(`unknown texture "${id}"`); return this.checker ??= checkerSet(); }
      const limit = this.limit;
      if (MAPS.some((m) => this.cut(info, m, limit).skip)) this.small.set(id, limit); else this.small.delete(id);
      return this.track(id, this.sizeOf(info, limit), async () => {
        const [albedo, normal, arm] = await Promise.all(MAPS.map(async (m) => {
          const file = info[m], t = await this.ktx2Texture(file, this.ktx2, this.cut(info, m, limit));
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.anisotropy = this.anisotropy;
          t.name = file;
          await this.upload(t);
          return t;
        }));
        return { info, albedo, normal, arm };
      });
    }, () => this.checker ??= checkerSet());
  }

  /**
   * Several sets as array textures, for terrain splatting with three samplers. Bigger sets give up their top mip levels to match the
   * smallest one (or `maxSize`). Unknown ids are replaced by the first known one.
   */
  textureArray(ids: TextureId[], opts: { maxSize?: number } = {}): Promise<LoadedTextureArray> {
    const limit = this.limit, key = `${ids.join('|')}@${opts.maxSize ?? 0}/${limit.albedo}/${limit.normal}/${limit.arm}/${limit.perMetre ?? 0}`;
    return this.cached(this.arrays, key, async () => {
      const known = ids.find((id) => id in this.manifest.textures) ?? Object.keys(this.manifest.textures)[0];
      const use = ids.map((id) => {
        if (id in this.manifest.textures) return id;
        this.warn(`unknown texture "${id}" in an array`);
        return known;
      });
      const infos = use.map((id) => this.manifest.textures[id]);
      return this.track(ids.join(', '), infos.reduce((s, i) => s + this.sizeOf(i, limit), 0), async () => {
        const build = async (map: typeof MAPS[number], maxSize: number) => {
          // All layers get the size of the smallest one, so there is no point in loading more of the others. The one that needs most pixels decides about leaving out a level.
          const side = Math.min(maxSize, ...infos.map((i) => i.mips?.[map]?.[0] ?? Infinity), Math.max(...infos.map((i) => (i.mips?.[map]?.[0] ?? Infinity) / 2 ** this.cut(i, map, limit).skip)));
          const file = (i: TextureInfo) => i[map], cut = (i: TextureInfo) => skipFor(i.mips?.[map], side);
          const unique = new Map<string, Promise<THREE.CompressedTexture>>();
          for (const i of infos) if (!unique.has(file(i))) unique.set(file(i), this.ktx2Texture(file(i), this.ktx2, cut(i)));
          let layers = await Promise.all(infos.map((i) => unique.get(file(i))!));
          if (layers.some((l) => l.format !== layers[0].format)) {
            // Phones: ETC1S files arrive as ETC2 and UASTC files as ASTC. Transcode all of them to ETC2 instead.
            for (const i of infos) unique.set(file(i), this.ktx2Texture(file(i), this.uniformKtx2(), cut(i)));
            layers = await Promise.all(infos.map((i) => unique.get(file(i))!));
          }
          const t = stackLayers(layers, maxSize);
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.anisotropy = this.anisotropy;
          await this.upload(t);
          return t;
        };
        const max = opts.maxSize ?? Infinity;
        const [albedo, normal, arm] = await Promise.all(MAPS.map((m) => build(m, Math.min(max, limit[m]))));
        return { ids: use, infos, albedo, normal, arm };
      });
    });
  }

  /** Frees one array texture, for whoever has loaded a better one in its place. */
  dropArray(array: LoadedTextureArray): void {
    for (const [key, p] of this.arrays) void p.then((a) => {
      if (a !== array || this.arrays.get(key) !== p) return;
      this.arrays.delete(key);
      for (const m of MAPS) this.freeTexture(a[m]);
    }, () => undefined);
  }

  /**
   * How much of every texture is loaded from now on. Returns the sets that are now smaller than allowed; after refresh() a new texture(id) brings the
   * better one. What is already loaded in a larger size stays.
   */
  setLimit(limit: TextureLimit): TextureId[] {
    this.limit = limit;
    return [...this.small].filter(([id, had]) => this.textures.has(id) && MAPS.some((m) => this.cut(this.textureInfo(id), m, had).skip > this.cut(this.textureInfo(id), m, limit).skip)).map(([id]) => id);
  }
  /**
   * Loads the given sets again. The old textures live until the returned promise has resolved and `then` ran: whoever shows them changes over there.
   * Several presets in a row change over in their order, otherwise a late smaller set would be shown after it was freed.
   */
  refresh(ids: readonly TextureId[], then: (id: TextureId, set: LoadedTextureSet) => void): void {
    for (const id of ids) {
      const old = this.textures.get(id), had = this.small.get(id);
      this.textures.delete(id);
      const next = this.texture(id), turn = Promise.all([next, this.turns.get(id)]).then(async ([set]) => {
        // Without a connection the smaller one stays.
        if (old && had && set === this.checker) { this.textures.set(id, old); this.small.set(id, had); return; }
        then(id, set);
        const was = await old;
        if (was && was !== set && was !== this.checker) for (const m of MAPS) this.freeTexture(was[m]);
      }).finally(() => { if (this.turns.get(id) === turn) this.turns.delete(id); });
      this.turns.set(id, turn);
    }
  }
  private cut(info: TextureInfo, map: typeof MAPS[number], limit: TextureLimit): { skip: number; bytes: number } {
    const mips = info.mips?.[map], half = (mips?.[0] ?? 0) / 2;
    return skipFor(mips, limit.perMetre && half >= limit.perMetre * info.size_m ? Math.min(limit[map], half) : limit[map]);
  }
  private sizeOf(info: TextureInfo, limit: TextureLimit): number {
    if (!info.mips) return info.bytes ?? 0;
    const cut = MAPS.map((m) => this.cut(info, m, limit).bytes);
    return cut.every((b) => b === Infinity) ? info.bytes ?? 0 : cut.reduce((s, b, i) => s + (b < Infinity ? b : (info.bytes ?? 0) * [0.55, 0.35, 0.1][i]!), 0);
  }

  sky(id: SkyId): Promise<LoadedSky> {
    return this.cached(this.skies, id, async () => {
      const info = this.manifest.skies[id];
      // The workbench behind the menus brings its own light and asks for no sky at all.
      if (!info) { if (id) this.warn(`unknown sky "${id}"`); return fallbackSky(); }
      return this.track(id, info.bytes ?? 0, async () => {
        const [light, background, gain] = await Promise.all([info.light, info.background, info.gain].map(async (file) => {
          const t = await this.ktx2Texture(file);
          skyParams(t);
          t.name = file;
          // The light map stays on the CPU as well: probe baking and the editor sample it.
          await this.upload(t, file === info.light);
          return t as THREE.Texture;
        }));
        return { info, light, background, gain };
      });
    }, fallbackSky);
  }

  model(id: ModelId): Promise<LoadedModel> {
    return this.cached(this.models, id, async () => {
      const info = this.manifest.models[id];
      if (!info) { this.warn(`unknown model "${id}"`); return this.boxModel(); }
      return this.track(id, this.gltfs.has(info.url) ? 0 : info.bytes ?? 0, async () => this.splitModel(info, await this.glb(info.url)));
    }, () => this.boxModel());
  }

  async json<T>(path: string): Promise<T> {
    const buffer = await this.fetchBytes(path);
    return JSON.parse(new TextDecoder().decode(buffer)) as T;
  }

  /** Loads many things at once and resolves when all of them are on the GPU. Failures fall back and never reject. */
  async preload(what: { textures?: Iterable<TextureId>; models?: Iterable<ModelId>; skies?: Iterable<SkyId> }, onProgress?: (p: number) => void): Promise<void> {
    const jobs: Promise<unknown>[] = [
      ...[...new Set(what.skies ?? [])].map((id) => this.sky(id)),
      ...[...new Set(what.textures ?? [])].map((id) => this.texture(id)),
      ...[...new Set(what.models ?? [])].map((id) => this.model(id)),
    ];
    let done = 0;
    await Promise.all(jobs.map((j) => j.then(() => onProgress?.(++done / jobs.length))));
    onProgress?.(1);
  }

  /** Calls back whenever something starts or finishes loading. Returns the function that unsubscribes. */
  onProgress(cb: (p: AssetProgress) => void): () => void {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  }

  // ─── Memory

  /** Frees the given ids (textures, arrays containing them, models, skies), or everything. */
  dispose(ids?: string[]): void {
    const hit = ids && new Set(ids);
    const drop = <T>(map: Map<string, Promise<T>>, free: (v: T) => void, match = (k: string) => !hit || hit.has(k)) => {
      for (const [k, p] of map) if (match(k)) { map.delete(k); void p.then(free, () => undefined); }
    };
    const freeSet = (s: { albedo: THREE.Texture; normal: THREE.Texture; arm: THREE.Texture }) => {
      if (s !== this.checker) for (const t of [s.albedo, s.normal, s.arm]) this.freeTexture(t);
    };
    drop(this.textures, freeSet);
    drop(this.arrays, freeSet, (k) => !hit || k.slice(0, k.lastIndexOf('@')).split('|').some((id) => hit.has(id)));
    drop(this.skies, (s) => { for (const t of [s.light, s.background, s.gain]) this.freeTexture(t); });
    drop(this.models, (m) => {
      if (m.info.url) return; // geometry and materials belong to the glb, freed below
      for (const p of m.lods.flatMap((l) => l.parts)) { p.geometry.dispose(); p.material.dispose(); }
    });
    // A glb stays as long as one of its modules is in use.
    const used = new Set([...this.models.keys()].map((id) => this.manifest.models[id]?.url));
    drop(this.gltfs, (g) => this.freeGltf(g), (url) => !used.has(url));
    if (!hit) {
      for (const p of this.placeholders.values()) for (const t of [p.albedo, p.normal, p.arm]) t.dispose();
      this.placeholders.clear();
      this.ktx2.dispose();
      this.uniform?.dispose();
      this.uniform = undefined;
    }
  }

  /** Frees everything except the given ids. Call it between two maps. */
  trim(keep: Iterable<string>): void {
    const k = new Set(keep);
    const drop = [...this.textures.keys(), ...this.skies.keys(), ...this.models.keys()].filter((id) => !k.has(id));
    for (const key of this.arrays.keys()) {
      const layers = key.slice(0, key.lastIndexOf('@')).split('|');
      if (!layers.every((id) => k.has(id))) drop.push(...layers.filter((id) => !k.has(id)));
    }
    if (drop.length) this.dispose(drop);
  }

  // ─── Internals

  private warn(text: string): void {
    if (this.warned.has(text)) return;
    this.warned.add(text);
    console.warn(`[assets] ${text}, using a fallback`);
  }

  /** One promise per id. A failed load is reported, replaced by the fallback and forgotten so that a later call can try again. */
  private cached<T>(map: Map<string, Promise<T>>, id: string, load: Task<T>, fallback?: () => T): Promise<T> {
    let p = map.get(id);
    if (!p) {
      p = load().catch((e: unknown) => {
        map.delete(id);
        if (!fallback) throw e;
        console.error(`[assets] ${id}:`, e);
        return fallback();
      });
      map.set(id, p);
    }
    return p;
  }

  private async track<T>(label: string, bytes: number, task: Task<T>): Promise<T> {
    const p = this.progress;
    if (p.done === p.total) { p.done = p.total = p.bytes = p.bytesTotal = 0; }
    p.total++;
    p.bytesTotal += bytes;
    p.label = label;
    this.emit();
    try { return await task(); } finally {
      p.done++;
      p.bytes += bytes;
      this.emit();
    }
  }
  private emit(): void { for (const cb of this.listeners) cb({ ...this.progress }); }

  /** `bytes`: only the beginning of the file. A server that does not know ranges sends all of it. */
  private fetchBytes(path: string, bytes = Infinity): Promise<ArrayBuffer> {
    return this.downloads.run(async () => {
      for (let attempt = 0; ; attempt++) {
        try {
          const r = await fetch(this.base + path, bytes < Infinity ? { headers: { Range: `bytes=0-${bytes - 1}` } } : undefined);
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return await r.arrayBuffer();
        } catch (e) {
          if (attempt >= RETRIES) throw new Error(`${path}: ${e instanceof Error ? e.message : String(e)}`);
          await new Promise((r) => setTimeout(r, 300 * 3 ** attempt));
        }
      }
    });
  }

  /** A second transcoder that gives ETC1S and UASTC files the same block format. Only made when an array needs it. */
  private uniformKtx2(): KTX2Loader {
    if (!this.uniform) {
      this.uniform = this.makeKtx2(1);
      const c = config(this.uniform);
      c.astcSupported = false;
      if (c.etc2Supported) c.dxtSupported = false;
    }
    return this.uniform;
  }

  private async ktx2Texture(path: string, loader = this.ktx2, cut = WHOLE): Promise<THREE.CompressedTexture> {
    let buffer = await this.fetchBytes(path, cut.bytes);
    if (cut.skip) {
      const part = cutKtx2(new Uint8Array(buffer), cut.skip);
      if (part.byteLength !== buffer.byteLength) buffer = buffer.slice(0, part.byteLength);
    }
    return new Promise((resolve, reject) => {
      loader.parse(buffer, resolve, (e: unknown) => reject(e instanceof Error ? e : new Error(`${path}: ${String(e)}`)));
    });
  }

  /** Resolves when the texture is on the GPU. */
  private upload(texture: THREE.Texture, keepCpuCopy = false): Promise<void> {
    const bytes = mipBytes(texture);
    this.bytesOf.set(texture, bytes);
    this.memory.textures += bytes;
    return new Promise((resolve) => {
      this.uploads.push({ texture, done: () => { if (this.releaseCpuCopies && !keepCpuCopy) release(texture); resolve(); } });
      if (!this.uploading) { this.uploading = true; setTimeout(this.pump, 0); }
    });
  }
  private readonly pump = (): void => {
    const start = performance.now();
    while (this.uploads.length && performance.now() - start < UPLOAD_SLICE_MS) {
      const job = this.uploads.shift()!;
      this.renderer.initTexture(job.texture);
      job.done();
    }
    if (this.uploads.length) setTimeout(this.pump, 4);
    else this.uploading = false;
  };

  private freeTexture(t: THREE.Texture): void {
    this.memory.textures -= this.bytesOf.get(t) ?? 0;
    this.bytesOf.delete(t);
    t.dispose();
    // The shared depth material of three's shadow pass can bind the map of its last customer again, even after it was disposed. What is left
    // to upload then is one black block instead of missing data.
    const mip = lastMip.get(t);
    if (mip) {
      t.mipmaps = [{ data: new Uint8Array(mip.bytes), width: mip.width, height: mip.height }] as unknown as THREE.Texture['mipmaps'];
      Object.assign(t.image as object, { width: mip.width, height: mip.height });
    }
  }

  private glb(url: string): Promise<GLTF> {
    return this.cached(this.gltfs, url, async () => {
      const buffer = await this.fetchBytes(url);
      const gltf = await this.gltf.parseAsync(buffer, '');
      gltf.scene.updateMatrixWorld(true);
      const textures = new Set<THREE.Texture>();
      gltf.scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        this.memory.geometry += geometryBytes(o.geometry);
        const m = o.material as THREE.MeshStandardMaterial;
        for (const v of Object.values(m)) if (v instanceof THREE.Texture) textures.add(v);
        // Blended wire mesh would cast the shadow of a wall.
        const cut = m.userData.shadowAlphaTest as number | undefined;
        if (cut && m.map && !m.userData.depthMaterial) m.userData.depthMaterial = new THREE.MeshDepthMaterial({ map: m.map, alphaTest: cut, side: THREE.DoubleSide });
      });
      await Promise.all([...textures].map((t) => {
        t.anisotropy = Math.min(4, this.anisotropy);
        return this.upload(t);
      }));
      return gltf;
    });
  }

  private freeGltf(g: GLTF): void {
    const textures = new Set<THREE.Texture>();
    g.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      this.memory.geometry -= geometryBytes(o.geometry);
      o.geometry.dispose();
      const m = o.material as THREE.Material;
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) textures.add(v);
      (m.userData.depthMaterial as THREE.Material | undefined)?.dispose();
      m.dispose();
    });
    for (const t of textures) this.freeTexture(t);
  }

  private splitModel(info: ModelInfo, gltf: GLTF): LoadedModel {
    const prefix = info.node ? `${info.node}:` : '';
    // GLTFLoader sanitises node names, the original one is kept in userData.
    const find = (name: string) => gltf.scene.children.find((o) => (o.userData.name ?? o.name) === name || o.name === THREE.PropertyBinding.sanitizeNodeName(name));
    const lods = info.lods.map((lod, i) => {
      const node = find(`${prefix}LOD${i}`);
      const parts: LoadedModelPart[] = [];
      node?.traverse((o) => { if (o instanceof THREE.Mesh) parts.push({ geometry: o.geometry, material: o.material as THREE.Material, matrix: o.matrixWorld.clone() }); });
      if (!parts.length) throw new Error(`${info.url} has no node ${prefix}LOD${i}`);
      return { distance: lod.distance, parts };
    });
    let collider: THREE.BufferGeometry | undefined;
    if (info.collider) find(info.collider)?.traverse((o) => { if (o instanceof THREE.Mesh) collider = plainGeometry(o); });
    return { info, lods, collider, bounds: new THREE.Box3(new THREE.Vector3(...info.bounds.min), new THREE.Vector3(...info.bounds.max)) };
  }

  private boxModel(): LoadedModel {
    const geometry = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const set = this.checker ??= checkerSet();
    const material = new THREE.MeshStandardMaterial({ map: set.albedo, roughness: 0.8 });
    const info: ModelInfo = { url: '', lods: [{ tris: 12, distance: 0 }], bounds: { min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5] }, tags: ['fallback'] };
    return { info, lods: [{ distance: 0, parts: [{ geometry, material, matrix: new THREE.Matrix4() }] }], bounds: new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5)) };
  }
}

/** Joins layers with the same block format into one array texture, dropping the top levels of bigger ones. */
function stackLayers(layers: THREE.CompressedTexture[], maxSize: number): THREE.CompressedArrayTexture {
  type Mip = { data: Uint8Array; width: number; height: number };
  const chains = layers.map((l) => l.mipmaps as unknown as Mip[]);
  const smallest = Math.min(...chains.map((c) => c[0].width));
  const size = chains[0].map((m) => m.width).concat(smallest).filter((w) => w <= Math.max(smallest > maxSize ? maxSize : smallest, 4)).reduce((a, b) => Math.max(a, b), 4);
  const cut = chains.map((c) => c.slice(c.findIndex((m) => m.width <= size)));
  const levels = Math.min(...cut.map((c) => c.length));
  const mips: Mip[] = [];
  for (let l = 0; l < levels; l++) {
    const step = cut[0][l].data.byteLength;
    const data = new Uint8Array(step * cut.length);
    cut.forEach((c, i) => {
      if (c[l].data.byteLength !== step) throw new Error('texture array: layers have different block formats');
      data.set(new Uint8Array(c[l].data.buffer, c[l].data.byteOffset, step), i * step);
    });
    mips.push({ data, width: cut[0][l].width, height: cut[0][l].height });
  }
  const first = layers[0];
  const t = new THREE.CompressedArrayTexture(mips as unknown as ImageData[], mips[0].width, mips[0].height, layers.length, first.format as THREE.CompressedPixelFormat, first.type);
  t.colorSpace = first.colorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/** Smallest mip level of textures without CPU copy. */
const lastMip = new WeakMap<THREE.Texture, { width: number; height: number; bytes: number }>();

/** Drops the CPU copy. Later parameter changes would need the pixels again, so they are refused with a message instead of turning black. */
function release(t: THREE.Texture): void {
  const mips = (t.mipmaps ?? []) as { data: ArrayBufferView; width: number; height: number }[];
  if (!mips.length) return;
  const last = mips[mips.length - 1];
  lastMip.set(t, { width: last.width, height: last.height, bytes: last.data.byteLength });
  t.mipmaps = mips.map((m) => ({ data: null, width: m.width, height: m.height })) as unknown as THREE.Texture['mipmaps'];
  const refuse = (what: string) => console.warn(`[assets] ${t.name}: ${what} on a shared texture that is already on the GPU is ignored`);
  Object.defineProperty(t, 'needsUpdate', { configurable: true, set(v: boolean) { if (v) refuse('needsUpdate'); } });
  t.clone = () => { refuse('clone()'); return t; };
}

/** Float positions in model space, for the physics. */
function plainGeometry(mesh: THREE.Mesh): THREE.BufferGeometry {
  const from = mesh.geometry.getAttribute('position');
  const positions = new Float32Array(from.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < from.count; i++) v.fromBufferAttribute(from, i).applyMatrix4(mesh.matrixWorld).toArray(positions, i * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const index = mesh.geometry.getIndex();
  g.setIndex(new THREE.BufferAttribute(index ? new Uint32Array(index.array) : Uint32Array.from({ length: from.count }, (_, i) => i), 1));
  return g;
}
