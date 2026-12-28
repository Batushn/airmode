// The renderer behind everything: owns the WebGL context and turns the scene into the picture in the goggles.
import * as THREE from 'three';
import { Assets, FULL_SIZE, type TextureLimit } from '../core/assets-loader';
import type { EnvDef, GraphicsSettings, SkyId } from '../core/types';
import type { ProbeVolumeData } from '../sim/api';
import { Feed, type FeedOpts } from './feed';
import { FrameBlock } from './frame';
import { GpuTimer } from './gpu-timer';
import { Lens, clampFov, type LensDef } from './lens';
import { LightPool, type Lamp } from './lights';
import { gradeLut } from './lut';
import { Materials } from './materials';
import { noiseTexture } from './noise';
import { MIN_SCALE, Pace } from './pace';
import type { PatchShared } from './patch';
import { Post, Screen, type DepthMode, type PostInput, type PostQuality } from './post';
import { SunShadows } from './shadows';
import { Sky } from './sky';
import { Upscaler } from './upscale';
import { LightMeter } from './meter';

export { LAYER_SHADOW_ONLY } from './shadows';
export type { Lamp, LampDef } from './lights';
export type { LensDef } from './lens';
export type { FeedOpts } from './feed';

export interface EngineStats { fps: number; frameMs: number; gpuMs: number; calls: number; triangles: number; scale: number }
/** A lamp of a map. color already contains the intensity (linear, 1 = a bright LED bar). */
export interface MapLight { type: 'point' | 'spot'; pos: THREE.Vector3; dir?: THREE.Vector3; color: THREE.Color; range: number; angle?: number }

interface Tier { dpr: number; anisotropy: number; bloomDivider: number; bloomLevels: number; shafts: boolean; taps: number; lights: number; edge: number }
const TIERS: Record<GraphicsSettings['quality'], Tier> = {
  low: { dpr: 1, anisotropy: 2, bloomDivider: 2, bloomLevels: 4, shafts: false, taps: 4, lights: 3, edge: 0.7 },
  medium: { dpr: 1.5, anisotropy: 4, bloomDivider: 1, bloomLevels: 6, shafts: true, taps: 6, lights: 6, edge: 0.9 },
  high: { dpr: 2, anisotropy: 8, bloomDivider: 1, bloomLevels: 6, shafts: true, taps: 8, lights: 8, edge: 1 },
  ultra: { dpr: 2, anisotropy: 16, bloomDivider: 1, bloomLevels: 7, shafts: true, taps: 12, lights: 8, edge: 1.15 },
};
/**
 * Phones and tablets: the screen has two to four pixels per CSS pixel, more than a small chip can fill. The picture is drawn for at most this many
 * pixels and the browser enlarges it the rest of the way; what the game draws below that comes from the resolution setting and FSR.
 */
const MOBILE: Record<GraphicsSettings['quality'], { dpr: number; pixels: number }> = {
  low: { dpr: 1.5, pixels: 1.0e6 }, medium: { dpr: 1.75, pixels: 1.4e6 }, high: { dpr: 2, pixels: 2.0e6 }, ultra: { dpr: 2.5, pixels: 2.8e6 },
};
const LEVEL = { low: 0, medium: 1, high: 2, ultra: 3 } as const;

/** Why there is no graphics context. `blocked`: WebGL is switched off or was taken away after a crash of the graphics driver; `old`: only WebGL 1; `features`: a part the renderer needs is missing. */
export class GraphicsError extends Error {
  constructor(readonly reason: 'blocked' | 'old' | 'features', readonly detail: string) { super(`WebGL 2: ${reason}${detail ? ` (${detail})` : ''}`); this.name = 'GraphicsError'; }
}

/** The graphics context, with a second try without the wish for the fast chip, which some drivers refuse. */
function openContext(canvas: HTMLCanvasElement): WebGL2RenderingContext {
  let why = '';
  const note = (e: Event): void => { why = (e as WebGLContextEvent).statusMessage || why; };
  canvas.addEventListener('webglcontextcreationerror', note);
  const base: WebGLContextAttributes = { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false };
  const gl = canvas.getContext('webgl2', { ...base, powerPreference: 'high-performance' }) ?? canvas.getContext('webgl2', base);
  canvas.removeEventListener('webglcontextcreationerror', note);
  if (!gl) {
    let old = false;
    try { old = !!document.createElement('canvas').getContext('webgl'); } catch { /* no WebGL at all */ }
    throw new GraphicsError(typeof WebGL2RenderingContext === 'undefined' || old ? 'old' : 'blocked', why);
  }
  // The scene is drawn in half floats. Every WebGL 2 device of the last ten years can do that, some only with the smaller of the two extensions.
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new GraphicsError('features', 'EXT_color_buffer_float');
  return gl;
}
/** What the presets load of every texture. Low needs a quarter and medium half of the download; on high only levels are left out that show from less than a metre away. */
const TEXTURES: Record<GraphicsSettings['quality'], TextureLimit> = {
  low: { albedo: 512, normal: 512, arm: 256 }, medium: { albedo: 1024, normal: 512, arm: 512 }, high: { ...FULL_SIZE, perMetre: 490 }, ultra: FULL_SIZE,
};

function hdrTarget(w: number, h: number, samples: number): THREE.WebGLRenderTarget {
  const depth = new THREE.DepthTexture(w, h, THREE.FloatType);
  depth.format = THREE.DepthFormat;
  depth.minFilter = depth.magFilter = THREE.NearestFilter;
  return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthTexture: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
}

export class Engine {
  readonly scene = new THREE.Scene();
  /** Set its transform before render(). The field of view follows the lens; without a lens (setLens(null)) `fov` is yours. */
  readonly camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.03, 4000);
  readonly stats: EngineStats = { fps: 0, frameMs: 0, gpuMs: 0, calls: 0, triangles: 0, scale: 1 };
  readonly materials: Materials;
  /** Real-time lamps besides the ones of the map: landing lights, sparks. */
  readonly lights: LightPool;
  settings: GraphicsSettings;
  /** Null until the first setEnvironment(), nothing is drawn before that. */
  env: EnvDef | null = null;
  /** Size of the picture in device pixels. */
  readonly size = new THREE.Vector2(1, 1);
  /** Size the scene is drawn at before it is enlarged to `size`: smaller with a resolution below 100 % and while the automatic resolution saves. */
  readonly drawn = new THREE.Vector2(1, 1);
  contextLost = false;
  /** How the last warm-up of a map went: for the statistics, which want to know what costs a slow driver the most. */
  warmup = { steps: 0, ms: 0, slowest: 0 };

  /**
   * Called right before a picture is drawn with the cameras that draw it: `camera`, or the two turned views behind a wide lens. What is culled by hand
   * should be culled for each of them, otherwise a wide lens draws everything twice.
   */
  readonly beforeDraw = new Set<(eyes: readonly THREE.PerspectiveCamera[]) => void>();

  private frame: FrameBlock;
  private readonly single: THREE.PerspectiveCamera[] = [this.camera];
  private sky: Sky;
  private shadows: SunShadows;
  private screen: Screen;
  private post: Post;
  private feed: Feed;
  private upscaler: Upscaler;
  /** Size the scene and its effects are drawn at. Smaller than the picture when it is enlarged afterwards. */
  private inner = { w: 1, h: 1, up: false };
  /** Seconds in a row below 20 frames per second while the automatic resolution is on. */
  private strain = 0;
  private timer: GpuTimer;
  private lens = new Lens();
  private lensDef: LensDef | null = null;
  private lensDirty = true;
  private sizeDirty = true;
  private rect = { x: 0, y: 0, w: 1, h: 1 };
  private views: THREE.WebGLRenderTarget[] = [];
  private shared: PatchShared;
  private probes: THREE.Data3DTexture;
  private lut: THREE.Data3DTexture;
  private time = 0;
  private readonly pacer = new Pace();
  private lastTick = 0;
  private late = 0;
  private prevWorld = new THREE.Matrix4();
  private havePrev = false;
  private motion = new THREE.Matrix4();
  private adapt = 0;
  private adaptTarget = 0;
  /** The next measurement counts at once. */
  private snap = true;
  private scenes = 0;
  private meterWait = 0;
  private meterBusy = false;
  private lightMeter: LightMeter;
  /** Adaptation and cut count when the measurement under way was started. */
  private meterFrom = { at: 0, scene: 0 };
  private meterData = new Uint8Array(48 * 18 * 4);
  private mapLamps: Lamp[] = [];
  private envCall = 0;
  private observer: ResizeObserver | null = null;
  private listeners = new Set<(state: 'lost' | 'restored') => void>();
  /** Reused every frame. */
  private input: PostInput;
  private tmp = new THREE.Vector3();
  /** Draws without instances are left out. Off for still pictures: the one behind the loading screen compiles every program of the map. */
  private skipEmpty = false;
  /** While warming up only these objects are drawn, see warm(). */
  private gate: Set<THREE.Object3D> | null = null;
  /** Materials whose programs have been drawn once. Forgotten with the context. */
  private warmed = new WeakSet<THREE.Material>();

  /** Creates the renderer on a canvas and loads the asset manifest. */
  static async create(canvas: HTMLCanvasElement, settings: GraphicsSettings, o: { mobile?: boolean } = {}): Promise<Engine> {
    const gl = openContext(canvas);
    // Reversed depth keeps a prop at 3 cm and a ridge at 4 km apart without any cost. Without the extension depth is logarithmic.
    const reversed = !!gl.getExtension('EXT_clip_control');
    const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: false, reversedDepthBuffer: reversed, logarithmicDepthBuffer: !reversed });
    const assets = await Assets.load(renderer);
    return new Engine(renderer, assets, settings, reversed ? 'reversed' : 'log', !!o.mobile);
  }

  private constructor(readonly renderer: THREE.WebGLRenderer, readonly assets: Assets, settings: GraphicsSettings, mode: DepthMode, private readonly mobile: boolean) {
    const r = renderer;
    this.settings = { ...settings };
    r.outputColorSpace = THREE.LinearSRGBColorSpace; // the grade already writes display values
    r.toneMapping = THREE.NoToneMapping;
    r.autoClear = false;
    r.info.autoReset = false;
    r.setPixelRatio(1);
    // Asking for the log of every program makes the browser wait for each of them.
    r.debug.checkShaderErrors = import.meta.env.DEV;
    // A batch that has nothing in view, or the half of the ground that belongs to the other eye, still costs three.js a full material
    // setup before it finds no instances to draw. A third of all draws in a city.
    const direct = r.renderBufferDirect.bind(r);
    r.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
      if ((this.skipEmpty && isEmpty(object, geometry)) || (this.gate && !this.gate.has(object))) return;
      direct(camera, scene, geometry, material, object, group);
    };
    this.scene.matrixWorldAutoUpdate = false;
    this.frame = new FrameBlock();
    this.lights = new LightPool(this.frame);
    this.probes = new THREE.Data3DTexture(new Uint16Array(4), 1, 1, 1);
    this.probes.type = THREE.HalfFloatType;
    this.probes.needsUpdate = true;
    this.shared = {
      frame: this.frame, shadow: 0, quality: 0, logDepth: mode === 'log',
      uniforms: { amEnvMap: { value: null }, amShadowMap: { value: null }, amBlockerMap: { value: null }, amProbeMap: { value: this.probes }, amNoise: { value: noiseTexture() } },
    };
    this.materials = new Materials(assets, this.shared);
    this.sky = new Sky(r, this.scene, this.frame);
    this.shadows = new SunShadows(r, this.frame);
    this.scene.add(this.shadows.light);
    this.timer = new GpuTimer(r.getContext() as WebGL2RenderingContext);
    this.screen = new Screen(r, this.frame);
    this.post = new Post(this.screen, this.timer, mode);
    this.lightMeter = new LightMeter(this.screen, this.post.meterTarget);
    this.feed = new Feed(this.screen);
    this.upscaler = new Upscaler(this.screen);
    this.input = { targets: this.views, lens: this.lens, camera: this.camera, motion: null, shutter: 0, bloom: 0, vignette: 0, grain: 0, aberration: 0, sharpen: 0, drops: 0, aoRadius: 0.7, shaftTint: new THREE.Color(), sunDir: new THREE.Vector3(0, 1, 0) };
    this.lut = gradeLut();
    this.post.lut = this.lut;
    this.applySettings(settings);
    r.domElement.addEventListener('webglcontextlost', this.onLost);
    r.domElement.addEventListener('webglcontextrestored', this.onRestored);
    if (typeof ResizeObserver !== 'undefined') { this.observer = new ResizeObserver(() => { this.sizeDirty = true; }); this.observer.observe(r.domElement); }
  }

  // ── what the world sets

  /** Sky, sun, haze, exposure, grade and weather. Resolves when the sky is on screen. The last call wins. */
  async setEnvironment(env: EnvDef): Promise<void> {
    const call = ++this.envCall;
    const sky = await this.assets.sky(env.sky as SkyId);
    if (call !== this.envCall) return;
    this.env = env;
    const s = this.sky.apply(sky, env);
    this.shared.uniforms.amEnvMap.value = this.sky.environment!.texture;
    // Hazy light has soft shadows, a clear sun has an angular size of half a degree. Both a bit larger than real, because the filter is small.
    this.shadows.setSun(s.sunDir, s.info.kind === 'overcast' ? 0.12 : s.info.kind === 'night' ? 0.03 : 0.022);
    gradeLut(env.grade, this.lut);
    this.frame.setAt('expo', 2, env.wetness ?? 0);
    this.setWind(env.wind?.x ?? 1.2, env.wind?.z ?? 0.5, env.wind?.turbulence ?? 0.2, env.wind?.gust ?? 0.2);
    this.materials.ambient(s.hasSun ? 0.5 : 0.9);
    this.adapt = this.adaptTarget = 0;
    this.jump();
  }
  /** Changes the wind without touching the rest. m/s, turbulence and gust 0..1. */
  setWind(x: number, z: number, turbulence: number, gust: number): void { this.frame.set('wind', x, turbulence, z, gust); }
  /** 0..1, for weather that changes while flying. */
  setWetness(v: number): void { this.frame.setAt('expo', 2, v); }
  /** Mean colour of the ground, for the light that comes from below. */
  setGround(c: THREE.Color): void { this.sky.setGround(c); this.shared.uniforms.amEnvMap.value = this.sky.environment?.texture ?? null; }
  /** Direction towards the sun or moon, its irradiance in scene units and the light of the sky. For bakers and custom shaders. */
  get sun(): { dir: THREE.Vector3; color: THREE.Color; visible: boolean } { const s = this.sky.state; return { dir: s?.sunDir ?? new THREE.Vector3(0, 1, 0), color: this.sky.irradiance, visible: !!s?.hasSun }; }
  /** The nine SH coefficients of the sky light in world space (sky_rotation and ambient_intensity applied), basis of THREE.SphericalHarmonics3. */
  get environmentSh(): number[][] { return this.sky.sh; }
  /** Scene units (candela) of a PrefabLight with colour 1 and intensity 1. Lamps and the probe baker share it. */
  get lampScale(): number { return this.sky.state?.lampScale ?? 1; }
  /** Scene units -> display units (1 = white paper in the sun), including the adaptation of the eye. */
  get exposure(): number { return this.frame.get('expo', 0); }

  /** Baked light of the map, null for none. */
  setProbes(v: ProbeVolumeData | null): void {
    const f = this.frame, old = this.probes;
    if (!v) { f.set('prMin', 0, 0, 0, 0); return; }
    const [x, y, z] = v.dims, n = x * y * z * 4;
    const data = new Uint16Array(n * 3);
    data.set(v.r.subarray(0, n), 0); data.set(v.g.subarray(0, n), n); data.set(v.b.subarray(0, n), 2 * n);
    const t = new THREE.Data3DTexture(data, x, y, z * 3);
    t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    this.probes = t;
    this.shared.uniforms.amProbeMap.value = t;
    old.dispose();
    const size = [0, 1, 2].map((i) => v.max[i]! - v.min[i]!);
    const cell = Math.min(...size.map((s, i) => s / Math.max(1, v.dims[i]! - 1)));
    f.set('prMin', v.min[0], v.min[1], v.min[2], this.settings.probes ? 1 : 0);
    f.set('prInv', 1 / size[0]!, 1 / size[1]!, 1 / size[2]!, cell);
    f.set('prDim', x, y, z, f.get('prDim', 3));
  }
  /** Real-time lamps of the map. The nearest ones light the scene. Replaces the previous list. */
  setLights(list: MapLight[]): void {
    for (const l of this.mapLamps) this.lights.remove(l);
    this.mapLamps = list.map((l) => this.lights.add({ ...l, intensity: 1 }));
  }
  /** Forces new shadows, after something large appeared or vanished. */
  invalidateShadows(): void { this.shadows.invalidate(); }

  // ── what the camera sets

  /**
   * Lens of the current camera. fovDeg is the diagonal field of view, fisheye 0 = flat, 0.5 = typical FPV lens, 1 = strongest.
   * `aspect` letterboxes the picture. null: flat picture with the `fov` of `camera`.
   */
  setLens(l: LensDef | null): void {
    const a = this.lensDef;
    if (a === l || (a && l && a.fovDeg === l.fovDeg && a.fisheye === l.fisheye && a.aspect === l.aspect)) return;
    this.lensDef = l && { ...l };
    this.lensDirty = true;
  }
  /** Look of the goggles. signal 1 = perfect, below about 0.5 the picture suffers, 0 = lost. */
  setFeed(f: FeedOpts): void { Object.assign(this.feed.opts, f); }
  /** Call when the camera jumps, so that nothing smears across the cut and the exposure fits at once. */
  cut(): void { this.havePrev = false; this.jump(); }
  private jump(): void { this.scenes++; this.snap = true; this.meterWait = 0; }

  /** World position -> picture, x and y 0..1 from the top left. Returns false behind the camera. */
  project(p: THREE.Vector3, out: THREE.Vector2): boolean {
    const v = this.tmp.copy(p).applyMatrix4(this.camera.matrixWorldInverse);
    let ok = true;
    if (this.lens.flat) {
      ok = v.z < -1e-4;
      const e = this.camera.projectionMatrix.elements;
      out.set((v.x * e[0]!) / Math.max(-v.z, 1e-4), (v.y * e[5]!) / Math.max(-v.z, 1e-4));
    } else ok = this.lens.picture(v, out);
    const c = this.canvasSize;
    out.set((this.rect.x + (out.x * 0.5 + 0.5) * this.rect.w) / c.x, 1 - (this.rect.y + (out.y * 0.5 + 0.5) * this.rect.h) / c.y);
    return ok;
  }
  /** View ray through a point of the picture, x and y 0..1 from the top left. */
  ray(x: number, y: number, out: THREE.Ray): THREE.Ray {
    const c = this.canvasSize, px = ((x * c.x - this.rect.x) / this.rect.w) * 2 - 1, py = (((1 - y) * c.y - this.rect.y) / this.rect.h) * 2 - 1;
    const e = this.camera.projectionMatrix.elements, d = out.direction;
    if (this.lens.flat) d.set(px / e[0]!, py / e[5]!, -1); else this.lens.direction(px, py, d);
    out.origin.setFromMatrixPosition(this.camera.matrixWorld);
    d.transformDirection(this.camera.matrixWorld);
    return out;
  }

  // ── settings and size

  applySettings(g: GraphicsSettings): void {
    this.settings = { ...g };
    const tier = TIERS[g.quality];
    this.shadows.configure(g.shadows, g.view_distance);
    this.shared.uniforms.amShadowMap.value = this.shadows.target?.depthTexture ?? null;
    this.shared.uniforms.amBlockerMap.value = this.shadows.blockers?.texture ?? null;
    if (this.shared.shadow !== this.shadows.filter || this.shared.quality !== LEVEL[g.quality]) {
      this.shared.shadow = this.shadows.filter;
      this.shared.quality = LEVEL[g.quality];
      this.materials.recompile();
    }
    this.materials.multisample(g.antialias === 'msaa');
    this.materials.refresh(this.assets.setLimit(TEXTURES[g.quality]));
    this.lights.limit = tier.lights;
    const q: PostQuality = {
      ao: g.ao, bloomLevels: g.bloom > 0 ? tier.bloomLevels : 0, bloomDivider: tier.bloomDivider, shafts: tier.shafts && g.bloom > 0,
      motionTaps: g.motion_blur > 0 ? tier.taps : 0, aa: g.antialias === 'msaa' ? 'off' : g.antialias,
    };
    this.post.configure(q);
    this.frame.setAt('prMin', 3, g.probes && this.probes.image.width > 1 ? 1 : 0);
    this.pacer.reset();
    this.sizeDirty = true;
  }
  /** Reads the size of the canvas again. The engine also watches the element itself. */
  resize(): void { this.sizeDirty = true; }

  private canvasSize = new THREE.Vector2(1, 1);
  private forced: { w: number; h: number } | null = null;

  private layout(): void {
    const g = this.settings, tier = TIERS[g.quality], c = this.renderer.domElement;
    const cssW = c.clientWidth || c.width, cssH = c.clientHeight || c.height;
    let dpr = Math.min(globalThis.devicePixelRatio || 1, tier.dpr);
    if (this.mobile) { const m = MOBILE[g.quality]; dpr = Math.min(globalThis.devicePixelRatio || 1, m.dpr, Math.sqrt(m.pixels / Math.max(1, cssW * cssH))); }
    const fit = Math.min(1, g.resolution_scale), ss = Math.max(1, g.resolution_scale);
    // Below half a pixel per pixel of the page gates turn into blocks
    this.pacer.floor = THREE.MathUtils.clamp(Math.ceil(10 / (dpr * fit)) / 20, MIN_SCALE, 0.75);
    const max = this.renderer.capabilities.maxTextureSize;
    const w = Math.min(max, this.forced?.w ?? Math.max(1, Math.round(cssW * dpr)));
    const h = Math.min(max, this.forced?.h ?? Math.max(1, Math.round(cssH * dpr)));
    if (w !== this.canvasSize.x || h !== this.canvasSize.y || c.width !== w || c.height !== h) this.renderer.setSize(w, h, false);
    this.canvasSize.set(w, h);
    const aspect = this.lensDef?.aspect;
    let rw = w, rh = h;
    if (aspect && Math.abs(aspect / (w / h) - 1) > 0.01) { if (aspect < w / h) rw = Math.round(h * aspect); else rh = Math.round(w / aspect); }
    this.rect = { x: (w - rw) >> 1, y: (h - rh) >> 1, w: rw, h: rh };
    this.size.set(rw, rh);
    // Scene, effects and goggles are drawn smaller and enlarged at the end: the automatic resolution then saves on everything, not only on the scene.
    const k = this.forced ? 1 : fit * this.pacer.scale, up = k < 0.99;
    const iw = up ? Math.max(1, Math.round(rw * k)) : rw, ih = up ? Math.max(1, Math.round(rh * k)) : rh;
    this.inner = { w: iw, h: ih, up };
    this.drawn.set(iw, ih);
    this.post.resize(iw, ih);
    this.feed.resize(iw, ih);
    this.stats.scale = (iw / rw) * ss;

    const cam = this.camera;
    this.lens.setup(this.lensDef, iw, ih, cam.near, cam.far, ss * ss * tier.edge);
    const sizes = this.lens.flat ? [{ width: Math.round(iw * ss), height: Math.round(ih * ss) }] : this.lens.views;
    const samples = g.antialias === 'msaa' ? 4 : 0;
    this.views.splice(sizes.length).forEach(free);
    sizes.forEach((s, i) => {
      const old = this.views[i];
      if (old && old.width === s.width && old.height === s.height && old.samples === samples) return;
      if (old) free(old);
      this.views[i] = hdrTarget(s.width, s.height, samples);
    });
    this.sizeDirty = this.lensDirty = false;
  }

  /** Projection of the logical camera, which others use for culling. It covers at least what the lens shows. */
  private aim(): void {
    const cam = this.camera, l = this.lensDef, aspect = this.rect.w / this.rect.h;
    let fov = cam.fov, a = aspect;
    if (l && this.lens.flat) fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(clampFov(l.fovDeg, 0)) / 2) / Math.hypot(aspect, 1)));
    else if (l) {
      let x = 0, y = 0;
      for (const v of this.lens.views) {
        const e = v.camera.extent;
        x = Math.max(x, Math.tan(Math.min(1.45, Math.abs(v.yaw) + Math.atan(Math.max(-e.x, e.y))))); y = Math.max(y, e.w / Math.cos(Math.min(1.2, Math.abs(v.yaw))));
      }
      fov = THREE.MathUtils.radToDeg(2 * Math.atan(y)); a = x / y;
    }
    cam.fov = fov; cam.aspect = a;
    cam.updateProjectionMatrix();
  }

  // ── one picture

  render(dt: number): void {
    const now = performance.now(), wall = Math.min(0.25, (now - this.lastTick) / 1000);
    this.lastTick = now;
    if (this.contextLost || !this.sky.state) return;
    this.pace(wall);
    if (this.sizeDirty || this.lensDirty) this.layout();
    this.draw(dt, null);
  }

  private draw(dt: number, still: 'still' | null): void {
    const { renderer: r, scene, camera: cam, frame: f, timer, post } = this;
    r.info.reset();
    this.skipEmpty = !still;
    this.time += dt;
    this.aim();
    cam.updateMatrixWorld(true);
    scene.updateMatrixWorld();
    this.lens.follow(cam);
    const eyes = this.lens.flat ? this.single : this.lens.eyes;
    for (const cull of this.beforeDraw) cull(eyes);
    const eye = this.tmp.setFromMatrixPosition(cam.matrixWorld);
    f.set('cam', eye.x, eye.y, eye.z, this.time % 3600);

    // Eyes and cameras adjust to brightness, so a dark hall opens up and the exit glows.
    const speed = this.adaptTarget < this.adapt ? 3.2 : 1.3;
    this.adapt += (this.adaptTarget - this.adapt) * (1 - Math.exp(-dt * speed));
    const s = this.sky.state!;
    this.sky.expose(s.exposure * 2 ** this.adapt);
    this.lights.update(eye, dt, this.exposure, s.lampScale);

    timer.begin('shadows');
    const views = this.views, first = eyes[0]!;
    this.shadows.update(scene, cam, dt, s.hasSun, 1 / (first.projectionMatrix.elements[5]! * views[0]!.height));

    timer.begin('scene');
    for (let i = 0; i < views.length; i++) {
      const target = views[i]!;
      r.setRenderTarget(target);
      // The sky covers what is left open, only the depth has to be reset.
      r.clear(true, true, false);
      r.render(scene, eyes[i]!);
    }

    // Camera space now -> camera space of the last frame.
    this.motion.copy(this.prevWorld).invert().multiply(cam.matrixWorld);
    if (this.havePrev && this.motion.elements[10]! < 0.2) this.havePrev = false;
    if (this.havePrev && Math.hypot(this.motion.elements[12]!, this.motion.elements[13]!, this.motion.elements[14]!) > Math.max(6, 90 * dt)) this.havePrev = false;
    const g = this.settings, o = this.feed.opts;
    const shutter = dt > 1e-4 && !still ? Math.min(1.2, (g.motion_blur / 60) / dt) : 0;
    const sunny = s.hasSun && s.info.kind !== 'night';
    const sun = this.sky.irradiance, m = Math.max(sun.r, sun.g, sun.b, 1e-6), haze = THREE.MathUtils.clamp(f.get('fogA', 0) * 900, 0.35, 1.6);
    const clean = o.style === 'clean', needFeed = this.feed.active, i = this.input, up = this.inner.up ? this.upscaler.source(this.inner.w, this.inner.h) : null;
    i.motion = this.havePrev ? this.motion : null; i.shutter = shutter;
    i.bloom = g.bloom * (this.env?.bloom ?? 1) * 0.15; i.vignette = o.vignette; i.grain = clean ? o.grain * 0.5 : o.grain;
    i.aberration = clean ? 0 : 0.0022; i.sharpen = needFeed || up ? 0 : o.sharpen; i.drops = o.drops ?? 0;
    i.shaftTint.copy(sun).multiplyScalar(sunny ? (0.16 * haze) / m : 0); i.sunDir.copy(s.sunDir);
    post.render(i, needFeed ? post.ldrTarget(4) : up, this.rect);
    if (needFeed) { timer.begin('feed'); this.feed.render(post.ldrTarget(4), up, this.rect, dt, this.time); }
    if (up) {
      timer.begin('upscale');
      // The goggles sharpen their own picture already; RCAS only gives back what the enlargement took.
      if (g.upscaler === 'fsr') this.upscaler.render(this.rect, needFeed ? 0.4 : 0.35 + 0.65 * o.sharpen); else this.upscaler.stretch(this.rect);
    }

    if (!still) this.meter(dt);
    timer.endFrame();
    this.prevWorld.copy(cam.matrixWorld);
    this.havePrev = true;
    const st = this.stats;
    st.calls = r.info.render.calls; st.triangles = r.info.render.triangles;
    st.gpuMs = timer.total;
  }

  private meter(dt: number): void {
    const lm = this.lightMeter;
    if (this.meterBusy && lm.usable) {
      const mean = lm.poll();
      if (mean === null && lm.usable) return;
      this.meterBusy = false;
      if (mean !== null) this.measured(mean, this.meterFrom.at, this.meterFrom.scene);
    }
    this.meterWait -= dt;
    if (this.meterBusy || this.meterWait > 0) return;
    this.meterWait = 0.2; // the eye adapts slowly anyway
    this.meterBusy = true;
    const at = this.adapt, scene = this.scenes;
    this.post.meter();
    if (lm.start()) { this.meterFrom.at = at; this.meterFrom.scene = scene; return; }
    // Without trustworthy queries the pixels are read back, which costs a wait for the graphics card.
    this.renderer.readRenderTargetPixelsAsync(this.post.meterTarget, 0, 0, 48, 18, this.meterData).then(() => {
      this.meterBusy = false;
      let sum = 0, weight = 0;
      for (let y = 0; y < 18; y++) for (let x = 0; x < 48; x++) {
        const u = (x - 23.5) / 24, v = (y - 8.5) / 9, w = Math.exp(-(u * u + v * v) * 1.1);
        sum += w * ((this.meterData[(y * 48 + x) * 4]! / 255) * 20 - 12); weight += w;
      }
      this.measured(sum / weight, at, scene);
    }, () => { this.meterBusy = false; });
  }
  /** `picture`: weighted mean of the meter picture in stops, taken while the adaptation was `at`. */
  private measured(picture: number, at: number, scene: number): void {
    if (scene !== this.scenes) return; // measured before the cut
    // What the picture would measure without adaptation. Dusk and night are meant to stay dark, but a lit room at night is not:
    // anything between the two levels is left alone.
    const mean = picture - at, high = Math.log2(0.25), low = high + Math.min(0, Math.log2(this.sky.state!.info.exposure));
    // The first stop of darkness is mostly left alone: a forest may look like one. Rooms are far below that.
    const dark = low - mean, open = dark > 0 ? Math.min(2.2, 0.35 * dark + 0.55 * Math.max(0, dark - 1)) : 0;
    this.adaptTarget = mean > high ? Math.max(low < high ? -1.6 : -0.35, (high - mean) * 0.85) : open;
    // After a cut the eye is already used to the place.
    if (this.snap) { this.adapt = this.adaptTarget; this.snap = false; }
  }

  /** Frame statistics and automatic resolution. */
  private pace(wall: number): void {
    const st = this.stats, g = this.settings;
    if (wall <= 0) return;
    const k = Math.min(1, wall * 3);
    st.frameMs += (wall * 1000 - st.frameMs) * (st.frameMs ? k : 1);
    st.fps = 1000 / Math.max(st.frameMs, 0.01);
    // One long frame is a hitch, several in a row are a machine that needs help most of all.
    this.late = wall > 0.2 ? this.late + 1 : 0;
    // A machine that the smaller picture cannot help, or that is short of processor time: fewer plants, a shorter view and no shadows help both.
    this.strain = g.auto_resolution && st.frameMs > 50 && !document.hidden ? this.strain + wall : Math.max(0, this.strain - wall * 2);
    if (!g.auto_resolution || this.late === 1 || document.hidden) return;
    if (!this.pacer.update(wall, st.frameMs, this.timer.available ? st.gpuMs : 0, g.target_fps)) return;
    this.sizeDirty = true;
    this.timer.reset();
  }

  /** Seconds in a row below 20 frames per second, with the automatic resolution on: the settings ask too much of this machine. */
  get strained(): number { return this.strain; }
  relax(): void { this.strain = 0; }

  /** Median GPU time of every pass in ms, while the timer extension exists. */
  get timings(): Record<string, number> { return this.timer.passes; }

  // ── life cycle

  /** Compiles all shaders of the scene (or of a part) in the background, so that nothing stalls at the first sight of an object. */
  async precompile(root: THREE.Object3D = this.scene): Promise<void> {
    if (this.sizeDirty || this.lensDirty) this.layout();
    this.aim();
    const r = this.renderer;
    r.setRenderTarget(this.views[0]!);
    const job = r.compileAsync(root, this.camera, this.scene);
    r.setRenderTarget(null);
    await job;
    if (!this.sky.state || this.contextLost) return;
    if (stepwise()) await this.warm(root);
    // One picture brings in the rest: shadow passes, post, feed, and the upload of textures and buffers.
    if (root === this.scene && !this.contextLost) { this.shadows.invalidate(); this.draw(0, 'still'); }
  }

  /**
   * The first pictures, drawn a few materials at a time. compileAsync() leaves work for the first draw: the shadow programs, and on Windows the
   * variants that Direct3D builds for each vertex layout and target. In one picture that work blocks the GPU process for tens of seconds on a
   * cold shader cache, its watchdog takes the context away, and Chrome then blocks WebGL for the page. In steps that each end with a fence, no
   * single task of the GPU process runs long. Players saw this on new and old cards alike, and a retry with a warm cache worked.
   * The world is warmed before its light probes are baked, the whole scene before the first picture. Objects out of view are drawn too.
   */
  private async warm(root: THREE.Object3D): Promise<void> {
    const t0 = performance.now(), byMaterial = new Map<THREE.Material, THREE.Object3D[]>();
    if (root !== this.scene) this.warmup = { steps: 0, ms: 0, slowest: 0 };
    root.traverseVisible((o) => {
      const m = (o as THREE.Mesh).material;
      const key = Array.isArray(m) ? m[0] : m;
      if (!key || this.warmed.has(key)) return;
      const list = byMaterial.get(key);
      if (list) list.push(o); else byMaterial.set(key, [o]);
    });
    const lists = [...byMaterial.entries()];
    let steps = 0, slowest = this.warmup.slowest;
    for (let i = 0; i < lists.length && !this.contextLost; i += WARM_STEP) {
      const s0 = performance.now(), step = lists.slice(i, i + WARM_STEP), objects = step.flatMap(([, l]) => l);
      const culled = objects.map((o) => o.frustumCulled);
      this.gate = new Set(objects);
      try {
        for (const o of objects) o.frustumCulled = false;
        this.shadows.invalidate();
        this.draw(0, 'still');
      } finally {
        this.gate = null;
        objects.forEach((o, k) => { o.frustumCulled = culled[k]!; });
      }
      for (const [m] of step) this.warmed.add(m);
      await settle(this.renderer.getContext() as WebGL2RenderingContext);
      steps++;
      slowest = Math.max(slowest, performance.now() - s0);
    }
    this.shadows.invalidate();
    this.warmup = { steps: this.warmup.steps + steps, ms: this.warmup.ms + Math.round(performance.now() - t0), slowest: Math.round(slowest) };
  }

  /** Picture of the current view, without HUD. Optional size in pixels. */
  async screenshot(w?: number, h?: number): Promise<Blob> {
    const c = this.renderer.domElement;
    if (w && h) { this.forced = { w: Math.round(w), h: Math.round(h) }; this.layout(); } else if (this.sizeDirty || this.lensDirty) this.layout();
    this.draw(0, 'still');
    // toBlob has to be asked in the same task: the browser empties the canvas afterwards.
    const blob = new Promise<Blob>((ok, no) => { c.toBlob((b) => { if (b) ok(b); else no(new Error('the canvas gave no picture')); }, 'image/png'); });
    if (this.forced) { this.forced = null; this.layout(); this.draw(0, 'still'); }
    return blob;
  }

  /** Reports lost and restored graphics contexts. After a restore, geometry without a CPU copy has to be built again: reload the map. */
  onContext(cb: (state: 'lost' | 'restored') => void): () => void { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; }
  private onLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.warmed = new WeakSet();
    this.views.splice(0).forEach(free);
    this.lightMeter.lost();
    this.meterBusy = false;
    // The loader dropped the CPU copies after the upload, so everything is fetched again (from the HTTP cache).
    this.assets.trim([]);
    for (const l of this.listeners) l('lost');
  };
  private onRestored = (): void => {
    this.timer.restore();
    this.sizeDirty = true;
    this.shadows.prepare();
    this.shadows.invalidate();
    this.materials.reload();
    void Promise.all([this.env ? this.setEnvironment(this.env) : null, this.materials.settled()]).then(() => {
      this.contextLost = false;
      this.cut();
      for (const l of this.listeners) l('restored');
    });
  };

  dispose(): void {
    this.observer?.disconnect();
    const c = this.renderer.domElement;
    c.removeEventListener('webglcontextlost', this.onLost);
    c.removeEventListener('webglcontextrestored', this.onRestored);
    this.views.splice(0).forEach(free);
    this.materials.dispose();
    this.sky.dispose();
    this.shadows.dispose();
    this.lightMeter.dispose();
    this.post.dispose();
    this.feed.dispose();
    this.upscaler.dispose();
    this.screen.dispose();
    this.timer.dispose();
    this.probes.dispose();
    this.lut.dispose();
    this.shared.uniforms.amNoise.value.dispose();
    this.assets.dispose();
    this.renderer.dispose();
  }
}

function free(t: THREE.WebGLRenderTarget): void { t.depthTexture?.dispose(); t.dispose(); }

/** Materials per step of the warm-up. Each one may cost a slow driver a second on a cold cache. */
const WARM_STEP = 3;
/**
 * Windows draws WebGL through Direct3D, where the first use of a program is expensive. Elsewhere the steps only make the loading longer.
 * `?warm=steps` or `?warm=one` decides for tests.
 */
function stepwise(): boolean {
  const q = new URLSearchParams(location.search).get('warm');
  if (q) return q === 'steps';
  // After a lost context anywhere, the careful way: the page reloaded itself because the driver gave up.
  let lost = false;
  try { lost = Number(sessionStorage.getItem('airmode.lost') ?? 0) > 0; } catch { /* storage is blocked */ }
  return lost || /Windows/.test(navigator.userAgent);
}
/** Waits until the GPU has done all that was sent, without blocking: every wait is its own task, in the page and in the GPU process. */
async function settle(gl: WebGL2RenderingContext): Promise<void> {
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  if (!sync) { await new Promise((r) => setTimeout(r, 0)); return; }
  try {
    for (let i = 0; i < 2000; i++) {
      const s = gl.clientWaitSync(sync, 0, 0);
      if (s !== gl.TIMEOUT_EXPIRED) return;
      await new Promise((r) => setTimeout(r, 2));
    }
  } finally { gl.deleteSync(sync); }
}
/** True for a draw that three.js would set up completely and then give no instances: a batch without visible parts, an empty instanced mesh. */
export function isEmpty(object: THREE.Object3D, geometry: THREE.BufferGeometry): boolean {
  const o = object as THREE.Object3D & { isBatchedMesh?: boolean; _multiDrawCount?: number; isInstancedMesh?: boolean; count?: number };
  if (o.isBatchedMesh) return o._multiDrawCount === 0;
  if (o.isInstancedMesh) return o.count === 0;
  return (geometry as THREE.InstancedBufferGeometry).isInstancedBufferGeometry === true && (geometry as THREE.InstancedBufferGeometry).instanceCount === 0;
}
