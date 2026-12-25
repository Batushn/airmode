// The ground: generated heightfield, live editing, layer weights, collision data and the material that draws it out to the horizon.
import * as THREE from 'three';
import { deflateSync, inflateSync } from 'fflate';
import type { EnvDef, QualityLevel, TerrainDef, TerrainLayer } from '../../core/types';
import type { LoadedTextureArray } from '../../core/assets';
import { MATERIAL_ID, type SurfaceMaterial } from '../../sim/gen';
import type { ISimTools } from '../../sim/api';
import type { Engine } from '../../render/engine';
import { LAYER_SHADOW_ONLY } from '../../render/shadows';
import { Edge } from './edge';
import { Field, MAX_LAYERS, PAINT_N, pathField, splat, type Paths, type Rect } from './fields';
import { PatchLod } from './lod';
import { Scenery, treeReach } from './scenery';
import { injectDepth, injectSurface, lateFunctions, TERRAIN_FUNCTIONS, type TerrainUniforms } from './shader';
import { encodeHorizon, encodeTerrain } from './spec';
import { Wide, wideLayers } from './wide';

export type { Rect } from './fields';
export type { LoadedTextureArray };

interface Level { reach: number; blend: 2 | 3; parallax: number; far: [number, number]; textures: number; splat: number; wide: number; wideSplat: number }
const LEVELS: Record<QualityLevel, Level> = {
  low: { reach: 40, blend: 2, parallax: 0, far: [50, 120], textures: 1024, splat: 512, wide: 257, wideSplat: 512 },
  medium: { reach: 56, blend: 2, parallax: 0, far: [110, 240], textures: 1024, splat: 1024, wide: 513, wideSplat: 512 },
  high: { reach: 80, blend: 3, parallax: 8, far: [180, 400], textures: 2048, splat: 1024, wide: 513, wideSplat: 1024 },
  ultra: { reach: 128, blend: 3, parallax: 16, far: [300, 700], textures: 2048, splat: 1024, wide: 513, wideSplat: 1024 },
};
const RANK: Record<QualityLevel, number> = { low: 0, medium: 1, high: 2, ultra: 3 };
/** Side of everything that is drawn. From 120 m the ground reaches the haze long before. */
const EXTENT = 48000;
/** Side of the colour map for reflections. */
const COLORS = 512;

function guessMaterial(l: TerrainLayer): SurfaceMaterial {
  if (l.material) return l.material;
  const t = l.texture;
  if (/snow/.test(t)) return 'snow';
  if (/sand(?!stone)|beach/.test(t)) return 'sand';
  if (/asphalt/.test(t)) return 'asphalt';
  if (/concrete|paver|pavement/.test(t)) return 'concrete';
  if (/cliff|rock_|_rock|quarry|sandstone|cobble/.test(t) && !/grass/.test(t)) return 'rock';
  if (/grass|leaves|forr?est|moss/.test(t)) return 'grass';
  return 'dirt';
}

const bytesOf = (s: string): Uint8Array => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; };
const base64 = (b: Uint8Array): string => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
/** Never larger than `size`, whatever a shared map claims. */
function unpack(s: string | undefined, size: number): Uint8Array | null {
  if (!s) return null;
  try { const out = new Uint8Array(size); inflateSync(bytesOf(s), { out }); return out; } catch { console.warn('[terrain] damaged editor data is ignored'); return null; }
}

/**
 * Mean albedo of scans that were photographed in special light or season, applied when the map gives no tint: grass between dead leaves becomes a
 * summer meadow, snow taken in the shade gets the brightness of snow, the orange rock face the grey of most mountains.
 */
const NATURAL: Record<string, [number, number, number]> = { leafy_grass: [0.118, 0.138, 0.030], sparse_grass: [0.125, 0.132, 0.034], aerial_grass_rock: [0.128, 0.130, 0.036], rock_face_03: [0.205, 0.185, 0.160], snow_02: [0.76, 0.79, 0.83], snow_floor: [0.74, 0.77, 0.81], snow_field_aerial: [0.72, 0.76, 0.81] };

const lin = (c: string | undefined): THREE.Vector3 => { const k = new THREE.Color(c ?? '#ffffff'); return new THREE.Vector3(k.r, k.g, k.b); };

/** Same data as a live texture, never bound itself: the source of partial uploads. */
function staging(data: Float32Array | Uint8Array | Uint16Array, w: number, format: THREE.PixelFormat, type: THREE.TextureDataType): THREE.DataTexture {
  return new THREE.DataTexture(data as never, w, w, format, type);
}

export class Terrain {
  readonly root = new THREE.Group();
  readonly n: number;
  readonly size: number;
  /** Live collision heights, row major x then z. After writing to it call refreshHeights. */
  readonly heights: Float32Array;
  /** Heights as generated, before sculpting. */
  readonly generated: Float32Array;
  /** 512 x 512 RGBA8 paint channels. */
  readonly paintData: Uint8Array;
  readonly materialIds: Uint8Array;
  /** Mean linear albedo of the visible ground. */
  readonly albedo = new THREE.Color();
  readonly timings: Record<string, number> = {};
  /** Shared with the water: heights and the wide map. */
  readonly uniforms: TerrainUniforms;
  readonly field: Field;
  readonly wide: Wide;
  readonly mesh: THREE.Mesh;
  /** The part of the ground that the second view of a wide lens sees. */
  private readonly side: THREE.Mesh;
  private readonly edge: Edge;
  /** Highest point of the square. */
  private crest = 0;

  private layers: TerrainLayer[];
  private weights: Uint8Array;
  private roads: Paths | null;
  private readonly level: Level;
  private quality: QualityLevel;
  private viewDistance: number;
  private lod: PatchLod;
  private readonly shadowMesh: THREE.Mesh;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly depth: THREE.MeshDepthMaterial;
  private readonly packed: Uint16Array;
  private readonly blockN: number;
  private blocks!: Float32Array;
  private readonly sunDir = new THREE.Vector3();
  private wideShade: Float32Array | null = null;
  private sunStale = 0;
  private scenery: Scenery;
  private sun: THREE.Object3D | undefined;
  private readonly eye = new THREE.Vector3();
  private arrays: LoadedTextureArray;
  /** Preset the arrays were loaded for, see RANK. */
  private arraysOf: number;
  private colors: THREE.DataArrayTexture | null = null;
  private disposed = false;
  /** Counts changes of the heights. */
  version = 0;

  static async create(def: TerrainDef, engine: Engine, env: EnvDef, sim: ISimTools): Promise<Terrain> {
    void env; // light arrives through the engine, see update()
    const t0 = performance.now();
    const quality = engine.settings.quality;
    const level = LEVELS[quality];
    const horizon = encodeHorizon(def);
    const n = def.resolution, wn = level.wide;
    const layers = wideLayers(def, horizon.relief);
    let gen = 0;
    const [near, far, arrays] = await Promise.all([
      sim.terrain(encodeTerrain(def), n, def.size).then((r) => { gen = performance.now() - t0; return r; }),
      sim.terrain(horizon.spec, wn, horizon.size),
      engine.assets.textureArray(layers.map((l) => l.texture), { maxSize: level.textures }),
    ]);
    const t1 = performance.now();
    const t = new Terrain(def, engine, level, quality, near, far, horizon, layers, arrays);
    t.timings.generate = gen;
    t.timings.wait = t1 - t0;
    t.timings.build = performance.now() - t1;
    return t;
  }

  private constructor(readonly def: TerrainDef, private readonly engine: Engine, level: Level, quality: QualityLevel, near: Float32Array, far: Float32Array, horizon: { size: number; relief: number }, layers: TerrainLayer[], arrays: LoadedTextureArray) {
    this.level = level;
    this.quality = quality;
    this.viewDistance = engine.settings.view_distance;
    this.layers = layers;
    this.arrays = arrays;
    this.arraysOf = RANK[quality];
    const n = this.n = def.resolution;
    this.size = def.size;
    this.root.name = 'terrain';
    this.heights = near.slice(0, n * n);
    this.generated = near.slice(0, n * n);
    const masks = near.slice(n * n);
    const delta = unpack(def.sculpt, n * n * 2);
    if (delta) { const cm = new Int16Array(delta.buffer); for (let i = 0; i < n * n; i++) this.heights[i] += cm[i] / 100; }
    this.paintData = unpack(def.paint, PAINT_N * PAINT_N * 4) ?? new Uint8Array(PAINT_N * PAINT_N * 4);
    this.field = new Field(n, def.size, this.heights, masks);
    if (delta) this.exposeRock({ x0: 0, z0: 0, x1: n - 1, z1: n - 1 }, new Int16Array(delta.buffer));

    const S = level.splat;
    this.weights = new Uint8Array(S * S * 8);
    this.roads = pathField(def, S);
    splat(this.splatSource(), this.weights);
    this.materialIds = new Uint8Array(n * n);
    this.classify({ x0: 0, z0: 0, x1: n - 1, z1: n - 1 });

    const wn = level.wide;
    this.wide = new Wide(def, far.slice(0, wn * wn), far.slice(wn * wn), wn, horizon.size, layers, horizon.relief, this.field, level.wideSplat);
    this.edge = new Edge(n, def.size, this.wide.blend);
    this.edge.build(this.heights, (x, z) => this.wide.height(x, z));
    this.packed = new Uint16Array(n * n * 4);

    const V4 = () => new THREE.Vector4(0, 0, 0, 0);
    this.uniforms = {
      terGeo: { value: new THREE.Vector4(this.field.cell, def.size, n, def.size / 2) },
      terWide: { value: new THREE.Vector4(horizon.size, wn, this.wide.blend, this.wide.canopy) },
      terLod: { value: new THREE.Vector4(1, 0.8, 0, -1e6) },
      terCam: { value: new THREE.Vector3() },
      terH: { value: this.texture(this.heights, n, THREE.RedFormat, THREE.FloatType) },
      terHO: { value: this.texture(this.wide.field.heights, wn, THREE.RedFormat, THREE.FloatType) },
      terEdge: { value: this.edge.texture },
      terF: { value: this.texture(this.packed, n, THREE.RGBAFormat, THREE.HalfFloatType) },
      terFO: { value: this.texture(new Uint16Array(wn * wn * 4), wn, THREE.RGBAFormat, THREE.HalfFloatType) },
      terS: { value: this.arrayTexture(this.weights, S, 2) },
      terSO: { value: this.arrayTexture(this.wide.splat, this.wide.res, 3) },
      terAlb: { value: null }, terNrm: { value: null }, terArm: { value: null },
      terLay: { value: Array.from({ length: MAX_LAYERS }, V4) }, terTint: { value: Array.from({ length: MAX_LAYERS }, () => new THREE.Vector3(1, 1, 1)) }, terAvg: { value: Array.from({ length: MAX_LAYERS }, V4) }, terSoak: { value: new Float32Array(MAX_LAYERS) }, terTorn: { value: new Float32Array(MAX_LAYERS).fill(1) },
      terRing: { value: V4() }, terWat: { value: V4() },
    };
    this.bindLayers();
    this.pack(this.field, this.packed);

    // LOD
    const quadsPerBlock = this.blockN = 8;
    this.buildBlocks({ x0: 0, z0: 0, x1: n - 1, z1: n - 1 }, quadsPerBlock);
    this.lod = this.makeLod();

    this.material = new THREE.MeshStandardMaterial({ name: 'terrain', roughness: 1, metalness: 0 });
    this.setDefines();
    const u = this.uniforms;
    this.material.onBeforeCompile = (s) => injectSurface(s, u);
    this.material.customProgramCacheKey = () => `terrain|${JSON.stringify(this.material.defines)}`;
    engine.materials.patch(this.material);
    lateFunctions(this.material, TERRAIN_FUNCTIONS);
    // Slopes that turn away from the sun cast the shadow. If the lit side did, a low sun would light it triangle by triangle.
    this.material.shadowSide = THREE.BackSide;
    this.depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    this.depth.defines = { ...(this.wide.forest ? { TER_FOREST: 1 } : {}) };
    this.depth.onBeforeCompile = (s) => injectDepth(s, u);
    this.depth.customProgramCacheKey = () => `terrain-depth|${this.wide.forest}`;

    this.mesh = new THREE.Mesh(this.lod.view, this.material);
    this.mesh.name = 'ground';
    this.mesh.receiveShadow = true;
    this.shadowMesh = new THREE.Mesh(this.lod.shadow, this.material);
    this.shadowMesh.name = 'ground shadow';
    this.shadowMesh.castShadow = true;
    this.shadowMesh.layers.set(LAYER_SHADOW_ONLY);
    this.shadowMesh.customDepthMaterial = this.depth;
    this.shadowMesh.onBeforeShadow = (_r, _o, _c, cam) => {
      const o = cam as THREE.OrthographicCamera;
      this.lod.shadow.instanceCount = this.lod.shadowCount(this.shadowReach(o.isOrthographicCamera ? (o.right - o.left) / 2 : 100));
    };
    this.shadowMesh.onAfterShadow = () => { this.lod.shadow.instanceCount = 0; };
    this.side = new THREE.Mesh(this.lod.side, this.material);
    this.side.name = 'ground side';
    this.side.receiveShadow = true;
    // Two views, two lists: a camera that is not the second one (a reflection, a preview) draws the first.
    this.mesh.onBeforeRender = (_r, _s, camera) => { this.lod.view.instanceCount = camera === this.second ? 0 : this.lod.patchesOf(0); };
    this.side.onBeforeRender = (_r, _s, camera) => { this.lod.side.instanceCount = camera === this.second ? this.lod.patchesOf(1) : 0; };
    for (const m of [this.mesh, this.side, this.shadowMesh]) { m.frustumCulled = false; m.matrixAutoUpdate = false; m.raycast = () => undefined; }
    this.scenery = new Scenery(this, engine);
    this.root.add(this.mesh, this.side, this.shadowMesh, this.scenery.root);
    this.meanAlbedo();
    engine.beforeDraw?.add(this.cull);
  }

  // ─── Queries

  /** Height of the collision surface. Outside the square: of the scenery. */
  height(x: number, z: number): number {
    const n = this.n, m = n - 1, h = this.heights;
    const fx = (x / this.size + 0.5) * m, fz = (z / this.size + 0.5) * m;
    if (fx < 0 || fz < 0 || fx > m || fz > m) return this.wide.height(x, z) + this.edge.offset(x, z);
    const ix = Math.min(m - 1, Math.floor(fx)), iz = Math.min(m - 1, Math.floor(fz)), u = fx - ix, v = fz - iz, i = iz * n + ix;
    // two triangles, split from (ix, iz) to (ix + 1, iz + 1) like the collision mesh
    return u >= v ? h[i] + u * (h[i + 1] - h[i]) + v * (h[i + n + 1] - h[i + 1]) : h[i] + v * (h[i + n] - h[i]) + u * (h[i + n + 1] - h[i + n]);
  }
  /** Smooth normal, for things that stand on the ground. */
  normal<T extends THREE.Vector3>(x: number, z: number, out: T): T {
    const half = this.size / 2;
    if (Math.abs(x) <= half && Math.abs(z) <= half) out.set(-this.field.sample(this.field.slope, 2, 0, x, z), 1, -this.field.sample(this.field.slope, 2, 1, x, z));
    else { const e = 2; out.set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)); }
    return out.normalize() as T;
  }
  layerWeight(layer: number, x: number, z: number): number {
    if (layer < 0 || layer >= this.layers.length) return 0;
    const S = this.level.splat, u = (x / this.size + 0.5) * S - 0.5, v = (z / this.size + 0.5) * S - 0.5;
    if (u < -0.5 || v < -0.5 || u > S - 0.5 || v > S - 0.5) return 0;
    const ix = Math.min(S - 2, Math.max(0, Math.floor(u))), iz = Math.min(S - 2, Math.max(0, Math.floor(v)));
    const fu = Math.min(1, Math.max(0, u - ix)), fv = Math.min(1, Math.max(0, v - iz));
    const w = this.weights, o = (layer > 3 ? S * S * 4 + layer - 4 : layer) + (iz * S + ix) * 4;
    return ((w[o] * (1 - fu) + w[o + 4] * fu) * (1 - fv) + (w[o + S * 4] * (1 - fu) + w[o + S * 4 + 4] * fu) * fv) / 255;
  }
  /** 0..1, how much grass grows here according to the layers. */
  grassDensity(x: number, z: number): number {
    let s = 0;
    for (let i = 0; i < this.def.layers.length && i < MAX_LAYERS; i++) { const g = this.def.layers[i].grass; if (g) s += g * this.layerWeight(i, x, z); }
    return s;
  }
  /** Mean albedo of the ground at a point, linear. */
  color(x: number, z: number, out: THREE.Color): THREE.Color {
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < this.layers.length; i++) {
      const w = this.layerWeight(i, x, z);
      if (!w) continue;
      const a = this.uniforms.terAvg.value[i], t = this.uniforms.terTint.value[i];
      r += w * a.x * t.x; g += w * a.y * t.y; b += w * a.z * t.z;
    }
    return out.setRGB(r, g, b);
  }

  // ─── Frame

  update(_dt: number, _t: number, camera: THREE.Camera): void {
    camera.updateMatrixWorld();
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    this.uniforms.terCam.value.copy(this.eye);
    const s = this.engine.settings;
    if (s.quality !== this.quality || s.view_distance !== this.viewDistance) this.configure();
    this.scenery.update();
    const sun = this.sun?.parent ? this.sun : (this.sun = this.engine.scene.getObjectByName('sun'));
    if (sun) {
      const p = sun.position, l = p.length() || 1;
      if (Math.abs(p.x / l - this.sunDir.x) + Math.abs(p.y / l - this.sunDir.y) + Math.abs(p.z / l - this.sunDir.z) > 1e-3) {
        this.sunDir.copy(p).divideScalar(l);
        this.lightWide();
        this.lightInner();
      }
    }
    if (this.sunStale > 0 && performance.now() > this.sunStale) this.lightInner();
    // The camera of the picture is culled when it is drawn, see Engine.beforeDraw. This is for others, a reflection for example.
    if (camera !== this.engine.camera) { this.one[0] = camera; this.cull(this.one); }
  }
  private readonly cull = (eyes: readonly THREE.Camera[]): void => {
    this.second = eyes[1] ?? null;
    this.lod.rise = Math.max(0, this.sunDir.y) / Math.max(1e-3, Math.hypot(this.sunDir.x, this.sunDir.z));
    this.lod.update(eyes, this.eye);
    this.side.visible = !!this.second;
  };
  private second: THREE.Camera | null = null;
  private readonly one: THREE.Camera[] = [];
  /** Horizontal distance from the camera within which the ground can throw a shadow into a cascade of this radius. */
  private shadowReach(radius: number): number {
    const up = Math.max(this.sunDir.y, 0.08), flat = Math.sqrt(Math.max(1 - up * up, 0));
    const above = Math.max(2, this.crest - Math.min(this.height(this.eye.x, this.eye.z), this.eye.y) + radius * 0.3);
    return Math.min(radius * (0.6 + 1.25 / Math.max(up, 0.25)) + (above * flat) / up, radius * 1.6 + 140);
  }
  /** Patches drawn in the last frame, for statistics. */
  get patches(): number { return this.lod.patches; }
  get triangles(): number { return this.lod.patches * this.lod.quads ** 2 * 2; }

  /** Set by Water: ground below the level is seen through it, sand just above it is wet. */
  setWater(w: { y: number; sigma: THREE.Vector3; still: boolean } | null): void {
    this.uniforms.terLod.value.w = w ? w.y : -1e6;
    if (!w) return;
    const s = w.sigma, clear = Math.min(s.x, s.y, s.z);
    this.uniforms.terWat.value.set(s.x - clear, s.y - clear, s.z - clear, w.still ? 0.6 : 1);
  }
  /** Mean colour (square root of the albedo) and sunlight 0..1 on the ground as two slices, the square and the wide map. For reflections in water. */
  colorMap(): THREE.DataArrayTexture {
    if (!this.colors) { this.colors = this.arrayTexture(new Uint8Array(COLORS * COLORS * 8), COLORS, 2); this.paintColors(); }
    return this.colors;
  }

  // ─── Editing

  /** Runs a brush on the live heights and refreshes what it touched. */
  sculpt(stroke: (grid: { n: number; size: number; heights: Float32Array }) => Rect | null): Rect | null {
    const r = stroke({ n: this.n, size: this.size, heights: this.heights });
    if (r) this.refreshHeights(r);
    return r;
  }
  paint(stroke: (data: Uint8Array, size: number) => Rect | null): Rect | null {
    const r = stroke(this.paintData, this.size);
    if (r) this.refreshPaint(r);
    return r;
  }
  refreshHeights(rect?: Rect): void {
    this.version++;
    const m = this.n - 1;
    const r: Rect = rect ? { x0: Math.max(0, rect.x0 - 1), z0: Math.max(0, rect.z0 - 1), x1: Math.min(m, rect.x1 + 1), z1: Math.min(m, rect.z1 + 1) } : { x0: 0, z0: 0, x1: m, z1: m };
    this.field.updateSlopes(r);
    this.exposeRock(r);
    this.pack(this.field, this.packed, r);
    this.upload(this.uniforms.terH.value!, this.heights, this.n, THREE.RedFormat, THREE.FloatType, r);
    this.upload(this.uniforms.terF.value!, this.packed, this.n, THREE.RGBAFormat, THREE.HalfFloatType, r);
    this.buildBlocks(r, this.blockN);
    if (r.x0 === 0 || r.z0 === 0 || r.x1 === m || r.z1 === m) { this.edge.build(this.heights, (x, z) => this.wide.height(x, z)); this.lod.invalidate(); } else this.lod.invalidate(r.x0, r.z0, r.x1, r.z1);
    this.resplat(r.x0 / m, r.z0 / m, r.x1 / m, r.z1 / m, 1);
    this.sunStale = performance.now() + 160;
  }
  refreshPaint(rect?: Rect): void {
    const m = PAINT_N - 1, r = rect ?? { x0: 0, z0: 0, x1: m, z1: m };
    this.resplat(r.x0 / m, r.z0 / m, r.x1 / m, r.z1 / m, 2);
  }
  /** New rules, tints or textures on the same ground. */
  async setLayers(layers: TerrainLayer[]): Promise<void> {
    this.def.layers = layers;
    const next = wideLayers(this.def, this.wide.relief);
    const same = next.length === this.layers.length && next.every((l, i) => l.texture === this.layers[i].texture);
    if (!same) {
      const arrays = await this.engine.assets.textureArray(next.map((l) => l.texture), { maxSize: LEVELS[this.quality].textures });
      if (this.disposed) return;
      this.arrays = arrays;
    }
    this.layers = next;
    this.setDefines();
    this.material.needsUpdate = true;
    this.bindLayers();
    this.resplat(0, 0, 1, 1, 0);
    splat({ field: this.wide.field, layers: next, res: this.wide.res }, this.wide.splat);
    this.uniforms.terSO.value!.needsUpdate = true;
    this.meanAlbedo();
  }
  /** Circle on the ground that follows the brush; radius 0 hides it. */
  setBrushRing(x: number, z: number, radius: number): void { this.uniforms.terRing.value.set(x, z, radius, radius > 0 ? 0.9 : 0); }

  serialize(): { sculpt?: string; paint?: string } {
    const cm = new Int16Array(this.n * this.n);
    let any = false;
    for (let i = 0; i < cm.length; i++) { cm[i] = Math.round(Math.min(320, Math.max(-320, this.heights[i] - this.generated[i])) * 100); if (cm[i]) any = true; }
    return {
      sculpt: any ? base64(deflateSync(new Uint8Array(cm.buffer), { level: 6 })) : undefined,
      paint: this.paintData.some((v) => v) ? base64(deflateSync(this.paintData, { level: 6 })) : undefined,
    };
  }

  dispose(): void {
    this.disposed = true;
    this.engine.beforeDraw?.delete(this.cull);
    this.root.removeFromParent();
    const u = this.uniforms;
    for (const t of [u.terH, u.terHO, u.terF, u.terFO, u.terS, u.terSO]) t.value?.dispose();
    this.colors?.dispose();
    this.edge.dispose();
    this.lod.dispose();
    this.material.dispose();
    this.depth.dispose();
    this.scenery.dispose();
  }

  // ─── Internals

  private makeLod(): PatchLod {
    const l = LEVELS[this.quality];
    const lod = new PatchLod({ n: this.n, cell: this.field.cell, bounds: (x, z, s, out) => this.bounds(x, z, s, out) }, Math.min(205, Math.round(l.reach * (this.def.detail ?? 1) * Math.min(1.6, Math.max(0.7, this.engine.settings.view_distance)))), EXTENT);
    this.uniforms.terLod.value.x = lod.near;
    this.uniforms.terLod.value.y = lod.morphStart;
    this.uniforms.terLod.value.z = treeReach(this.quality);
    return lod;
  }
  private configure(): void {
    this.quality = this.engine.settings.quality;
    if (RANK[this.quality] > this.arraysOf) void this.sharpen();
    this.viewDistance = this.engine.settings.view_distance;
    this.lod.dispose();
    this.lod = this.makeLod();
    this.mesh.geometry = this.lod.view;
    this.side.geometry = this.lod.side;
    this.shadowMesh.geometry = this.lod.shadow;
    this.setDefines();
    this.material.needsUpdate = true;
    this.scenery.dispose();
    this.scenery = new Scenery(this, this.engine);
    this.root.add(this.scenery.root);
  }
  /** A better preset was chosen: small presets load small textures, and the ground fills half of the picture. */
  private async sharpen(): Promise<void> {
    const rank = this.arraysOf = RANK[this.quality], old = this.arrays;
    const arrays = await this.engine.assets.textureArray(this.layers.map((l) => l.texture), { maxSize: LEVELS[this.quality].textures });
    // Meanwhile the map was closed, got other layers or an even better preset
    if (this.disposed || this.arrays !== old || this.arraysOf !== rank) return;
    if (arrays === old || arrays.ids.some((id, i) => id !== old.ids[i])) return;
    this.arrays = arrays;
    this.bindLayers();
    this.engine.assets.dropArray(old);
  }
  /** Resolves when the woods around the map are planted. */
  get ready(): Promise<void> { return this.scenery.ready; }
  private setDefines(): void {
    const l = LEVELS[this.quality];
    this.material.defines = {
      ...this.material.defines, TER_LAYERS: Math.max(1, this.layers.length), TER_TOP: l.blend, TER_POM: l.parallax, TER_FAR0: l.far[0].toFixed(1), TER_FAR1: l.far[1].toFixed(1),
      ...(this.wide.forest ? { TER_FOREST: 1 } : {}), ...(this.wide.farmland ? { TER_FIELDS: 1 } : {}), ...(this.wide.town ? { TER_TOWN: 1 } : {}),
    };
  }
  private bindLayers(): void {
    const u = this.uniforms;
    u.terAlb.value = this.arrays.albedo; u.terNrm.value = this.arrays.normal; u.terArm.value = this.arrays.arm;
    this.layers.forEach((l, i) => {
      const info = this.arrays.infos[i], scale = l.scale ?? info.size_m;
      const snow = /snow/.test(l.texture) ? 1 : 0;
      // parallax depth: a share of the repeat, stones and tufts of a 2 m texture are some centimetres high
      u.terLay.value[i].set(1 / scale, l.roughness ?? 1, Math.min(0.09, 0.022 * Math.min(scale, 4)) * (snow ? 0.6 : 1), snow);
      const name = `${l.texture} ${l.material ?? ''}`;
      u.terSoak.value[i] = /asphalt|concrete|tile|pav|brick/.test(name) ? 0 : /grass|leaves|moss|forr?est|sand_0|wood_chip/.test(name) ? 1 : /gravel|pebble|rocks|stones/.test(name) ? 0.6 : 0.2;
      u.terTorn.value[i] = l.noise === 0 && l.mask?.startsWith('paint') ? 0 : 1; // stripes of a mower, markings
      const want = l.albedo ? lin(l.albedo).toArray() : l.tint ? undefined : NATURAL[l.texture];
      if (want) u.terTint.value[i].set(want[0] / info.avg[0], want[1] / info.avg[1], want[2] / info.avg[2]); else u.terTint.value[i].copy(lin(l.tint));
      u.terAvg.value[i].set(...info.avg, info.rough);
    });
  }
  private splatSource() { return { field: this.field, layers: this.def.layers, res: this.level.splat, paint: this.paintData, paths: this.roads }; }

  /** Sculpted slopes show rock like generated ones. */
  private exposeRock(r: Rect, cm?: Int16Array): void {
    const n = this.n, S = this.field.slope, M = this.field.masks;
    for (let z = r.z0; z <= r.z1; z++) for (let x = r.x0; x <= r.x1; x++) {
      const i = z * n + x;
      if (cm ? !cm[i] : Math.abs(this.heights[i] - this.generated[i]) < 0.02) continue;
      const t = Math.min(1, Math.max(0, (Math.hypot(S[i * 2], S[i * 2 + 1]) - 0.55) / 0.55));
      M[i * 4] = t * t * (3 - 2 * t);
    }
  }
  /** Refreshes the layer weights of a part given in 0..1 of the square. */
  private resplat(u0: number, v0: number, u1: number, v1: number, pad: number): void {
    const S = this.level.splat, c = (v: number) => Math.min(S - 1, Math.max(0, v));
    const r: Rect = { x0: c(Math.floor(u0 * S) - pad - 1), z0: c(Math.floor(v0 * S) - pad - 1), x1: c(Math.ceil(u1 * S) + pad), z1: c(Math.ceil(v1 * S) + pad) };
    splat(this.splatSource(), this.weights, r);
    const tex = this.uniforms.terS.value!;
    for (let k = 0; k < 2; k++) this.upload(tex, this.weights.subarray(k * S * S * 4, (k + 1) * S * S * 4), S, THREE.RGBAFormat, THREE.UnsignedByteType, r, k);
    const m = this.n - 1, g = (v: number, f: typeof Math.floor) => Math.min(m, Math.max(0, f((v / S) * m)));
    this.classify({ x0: g(r.x0, Math.floor), z0: g(r.z0, Math.floor), x1: g(r.x1 + 1, Math.ceil), z1: g(r.z1 + 1, Math.ceil) });
  }
  private classify(r: Rect): void {
    const ids = this.def.layers.map((l) => MATERIAL_ID[guessMaterial(l)]), count = Math.min(ids.length, MAX_LAYERS);
    const S = this.level.splat, n = this.n, w = this.weights, slice = S * S * 4;
    for (let z = r.z0; z <= r.z1; z++) for (let x = r.x0; x <= r.x1; x++) {
      const k = (Math.min(S - 1, Math.floor((z / (n - 1)) * S)) * S + Math.min(S - 1, Math.floor((x / (n - 1)) * S))) * 4;
      let best = 0, top = -1;
      for (let i = 0; i < count; i++) { const v = i > 3 ? w[slice + k + i - 4] : w[k + i]; if (v > top) { top = v; best = i; } }
      this.materialIds[z * n + x] = ids[best] ?? 0;
    }
  }

  private lightWide(): void {
    const f = this.wide.field;
    this.wideShade = f.castSun(this.sunDir, f.cell * 1.2);
    const data = (this.uniforms.terFO.value as THREE.DataTexture).image.data as unknown as Uint16Array;
    this.pack(f, data);
    this.uniforms.terFO.value!.needsUpdate = true;
  }
  private lightInner(): void {
    this.sunStale = 0;
    const shade = this.wideShade, wide = this.wide.field;
    this.field.castSun(this.sunDir, Math.max(1.6, this.field.cell * 2.5), shade ? (x, z) => wide.sample(shade, 1, 0, x, z) - 4 : undefined);
    this.pack(this.field, this.packed);
    this.uniforms.terF.value!.needsUpdate = true;
    if (this.colors) this.paintColors();
  }
  private paintColors(): void {
    const N = COLORS, out = this.colors!.image.data as Uint8Array, d = this.sunDir;
    const u = this.uniforms, count = this.layers.length;
    const col = this.layers.map((_, i) => { const a = u.terAvg.value[i], t = u.terTint.value[i]; return [a.x * t.x, a.y * t.y, a.z * t.z]; });
    for (const [slice, f, w, S] of [[0, this.field, this.weights, this.level.splat], [1, this.wide.field, this.wide.splat, this.wide.res]] as const) {
      const block = S * S * 4;
      for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
        const k = (Math.floor(((z + 0.5) / N) * S) * S + Math.floor(((x + 0.5) / N) * S)) * 4;
        let r = 0, g = 0, b = 0, s = 0;
        for (let i = 0; i < count; i++) { const q = i > 3 ? w[block + k + i - 4] : w[k + i]; if (q) { const c = col[i]; r += c[0] * q; g += c[1] * q; b += c[2] * q; s += q; } }
        s = 1 / Math.max(s, 1); r *= s; g *= s; b *= s;
        if (slice) { const t = w[block * 2 + k] / 255; r += (0.03 - r) * t; g += (0.045 - g) * t; b += (0.016 - b) * t; }
        const n = f.n, i = Math.round((z / (N - 1)) * (n - 1)) * n + Math.round((x / (N - 1)) * (n - 1));
        const gx = f.slope[i * 2], gz = f.slope[i * 2 + 1], lit = Math.max(0, (d.y - gx * d.x - gz * d.z) / Math.sqrt(1 + gx * gx + gz * gz)) * f.sun[i];
        const o = (slice * N * N + z * N + x) * 4;
        out[o] = Math.sqrt(r) * 255; out[o + 1] = Math.sqrt(g) * 255; out[o + 2] = Math.sqrt(b) * 255; out[o + 3] = lit * 255;
      }
    }
    this.colors!.needsUpdate = true;
  }

  private pack(f: Field, out: Uint16Array, r: Rect = { x0: 0, z0: 0, x1: f.n - 1, z1: f.n - 1 }): void {
    const half = THREE.DataUtils.toHalfFloat, { n, slope, sun, masks } = f;
    for (let z = r.z0; z <= r.z1; z++) for (let x = r.x0; x <= r.x1; x++) {
      const i = z * n + x, o = i * 4;
      out[o] = half(slope[i * 2]); out[o + 1] = half(slope[i * 2 + 1]); out[o + 2] = half(sun[i]); out[o + 3] = half(masks[i * 4 + 3]);
    }
  }

  private texture(data: Float32Array | Uint16Array, n: number, format: THREE.PixelFormat, type: THREE.TextureDataType): THREE.DataTexture {
    const t = new THREE.DataTexture(data as never, n, n, format, type);
    if (type === THREE.HalfFloatType) { t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; }
    t.needsUpdate = true;
    return t;
  }
  private arrayTexture(data: Uint8Array, n: number, layers: number): THREE.DataArrayTexture {
    const t = new THREE.DataArrayTexture(data as never, n, n, layers);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }
  private readonly region = new THREE.Box2();
  private readonly target = new THREE.Vector3();
  private upload(dst: THREE.Texture, data: Float32Array | Uint8Array | Uint16Array, n: number, format: THREE.PixelFormat, type: THREE.TextureDataType, r: Rect, slice = 0): void {
    // Big areas and textures that never reached the GPU go the normal way
    if ((r.x1 - r.x0 + 1) * (r.z1 - r.z0 + 1) > n * n * 0.6) { dst.needsUpdate = true; return; }
    const src = staging(data, n, format, type);
    this.region.min.set(r.x0, r.z0); this.region.max.set(r.x1 + 1, r.z1 + 1);
    this.engine.renderer.copyTextureToTexture(src, dst, this.region, this.target.set(r.x0, r.z0, slice));
  }

  /** Height range per block of cells, for culling. */
  private buildBlocks(r: Rect, q: number): void {
    const n = this.n, b = (n - 1) / q, h = this.heights;
    this.blocks ??= new Float32Array(b * b * 2);
    const c = (v: number) => Math.min(b - 1, Math.max(0, Math.floor(v)));
    for (let bz = c((r.z0 - 1) / q); bz <= c(r.z1 / q); bz++) for (let bx = c((r.x0 - 1) / q); bx <= c(r.x1 / q); bx++) {
      let lo = 1e9, hi = -1e9;
      for (let z = bz * q; z <= bz * q + q; z++) for (let x = bx * q; x <= bx * q + q; x++) { const v = h[z * n + x]; if (v < lo) lo = v; if (v > hi) hi = v; }
      this.blocks[(bz * b + bx) * 2] = lo; this.blocks[(bz * b + bx) * 2 + 1] = hi;
    }
    this.crest = -1e9;
    for (let i = 1; i < this.blocks.length; i += 2) if (this.blocks[i] > this.crest) this.crest = this.blocks[i];
  }
  private bounds(x: number, z: number, s: number, out: [number, number]): void {
    const m = this.n - 1, q = this.blockN, b = m / q, cell = this.field.cell, half = this.size / 2;
    let lo = 1e9, hi = -1e9;
    if (x < m && z < m && x + s > 0 && z + s > 0) {
      const x0 = Math.max(0, x / q), x1 = Math.min(b, (x + s) / q), z0 = Math.max(0, z / q), z1 = Math.min(b, (z + s) / q);
      for (let bz = Math.floor(z0); bz < z1; bz++) for (let bx = Math.floor(x0); bx < x1; bx++) {
        const i = (bz * b + bx) * 2;
        if (this.blocks[i] < lo) lo = this.blocks[i];
        if (this.blocks[i + 1] > hi) hi = this.blocks[i + 1];
      }
    }
    if (x < 0 || z < 0 || x + s > m || z + s > m) {
      // sampled outside, with a margin for what lies between the samples
      const k = 8;
      for (let j = 0; j <= k; j++) for (let i = 0; i <= k; i++) {
        const v = this.height((x + (s * i) / k) * cell - half, (z + (s * j) / k) * cell - half);
        if (v < lo) lo = v; if (v > hi) hi = v;
      }
      const margin = (hi - lo) * 0.25 + 2;
      lo -= margin; hi += margin + this.wide.canopy;
    }
    out[0] = lo; out[1] = hi;
  }
  private meanAlbedo(): void {
    const c = new THREE.Color();
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { this.color(((i + 0.5) / 16 - 0.5) * this.size, ((j + 0.5) / 16 - 0.5) * this.size, c); r += c.r; g += c.g; b += c.b; }
    this.albedo.setRGB(r / 256, g / 256, b / 256);
  }
}
