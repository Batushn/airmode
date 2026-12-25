// Work for the GPU outside the frame: twig atlases, impostors and tufts are rendered once per species when a map loads.
import * as THREE from 'three';
import leafUrl from './atlas/leaf.webp?url';
import leafNormalUrl from './atlas/leaf_n.webp?url';
import groundUrl from './atlas/ground.webp?url';
import groundNormalUrl from './atlas/ground_n.webp?url';
import palmUrl from './atlas/palm_bark.webp?url';
import palmNormalUrl from './atlas/palm_bark_n.webp?url';

let renderer: THREE.WebGLRenderer | null = null;
let anisotropy = 4;
const waiting: (() => void)[] = [];
let scheduled = false;

/** Tells the bakers which renderer to use. Safe to call again and again; materials do it before they are drawn for the first time. */
export function useRenderer(r: THREE.WebGLRenderer): void {
  if (renderer === r) return;
  renderer = r;
  anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy());
  schedule();
}
function schedule(): void {
  if (!renderer || scheduled || !waiting.length) return;
  scheduled = true;
  // never inside a running render call
  setTimeout(() => {
    scheduled = false;
    for (const go of waiting.splice(0)) go();
  }, 0);
}
/** Resolves when a renderer is known and no frame is being drawn. */
function turn(): Promise<THREE.WebGLRenderer> {
  return new Promise((resolve) => { waiting.push(() => resolve(renderer!)); schedule(); });
}

/** Runs a bake with saved and restored renderer state as soon as its source is loaded. Bakes run in the order of the calls. */
export function bake<T>(source: Promise<T>, job: (r: THREE.WebGLRenderer, v: T) => void): Promise<void> {
  const mine = chain.then(() => run(source, job));
  chain = mine.catch((e: unknown) => { console.error('vegetation bake failed', e); });
  return mine;
}
let chain: Promise<void> = Promise.resolve();
async function run<T>(source: Promise<T>, job: (r: THREE.WebGLRenderer, v: T) => void): Promise<void> {
  const value = await source;
  const r = await turn();
  const target = r.getRenderTarget(), auto = r.autoClear, tone = r.toneMapping, shadow = r.shadowMap.autoUpdate, xr = r.xr.enabled, info = r.info.autoReset;
  const color = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
  r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.shadowMap.autoUpdate = false; r.xr.enabled = false; r.info.autoReset = false;
  try { job(r, value); } finally {
    r.setRenderTarget(target);
    r.setClearColor(color, alpha);
    r.autoClear = auto; r.toneMapping = tone; r.shadowMap.autoUpdate = shadow; r.xr.enabled = xr; r.info.autoReset = info;
  }
}
/** Resolves when every requested atlas and impostor is on the GPU. */
export async function vegetationReady(): Promise<void> {
  for (let c = chain; ;) { await c; if (c === chain) break; c = chain; }
}

// ───────────────────────────── Sprite atlases

async function load(url: string, srgb: boolean, mips = true): Promise<THREE.Texture> {
  const blob = await (await fetch(url)).blob();
  const bitmap = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const t = new THREE.Texture(bitmap as unknown as HTMLImageElement);
  t.flipY = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.generateMipmaps = mips;
  t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  t.onUpdate = () => { bitmap.close(); t.onUpdate = null; };
  return t;
}

export interface SpriteSource { color: THREE.Texture; normal: THREE.Texture }
const sources = new Map<string, Promise<SpriteSource>>();
let freeTimer: ReturnType<typeof setTimeout> | undefined;
const URLS = { leaf: [leafUrl, leafNormalUrl], ground: [groundUrl, groundNormalUrl] } as const;

/** Photographed leaves or ground plants. Downloaded once, dropped from the GPU some seconds after the last bake. */
export function sprites(name: keyof typeof URLS): Promise<SpriteSource> {
  let s = sources.get(name);
  if (!s) {
    s = Promise.all([load(URLS[name][0], true), load(URLS[name][1], false)]).then(([color, normal]) => ({ color, normal }));
    sources.set(name, s);
    // A download that failed may be tried again by the next plant.
    s.catch(() => { if (sources.get(name) === s) sources.delete(name); });
  }
  clearTimeout(freeTimer);
  freeTimer = setTimeout(async () => {
    await vegetationReady();
    for (const p of sources.values()) p.then((t) => { t.color.dispose(); t.normal.dispose(); }, () => {});
    sources.clear();
  }, 20000);
  return s;
}

let palm: Promise<SpriteSource> | undefined;
export function palmBark(): Promise<SpriteSource> {
  return (palm ??= Promise.all([load(palmUrl, true), load(palmNormalUrl, false)]).then(([color, normal]) => {
    for (const t of [color, normal]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return { color, normal };
  }));
}

// ───────────────────────────── Targets

/** Colour (sRGB, alpha) and data (normal and one free channel) with mipmaps. The textures exist at once and are filled by the bake. */
const covers = new WeakMap<THREE.WebGLRenderTarget, THREE.IUniform<Float32Array>>();
/** Per mip level the factor that brings alpha back to the threshold of the cut-out. Filled in after the bake. */
export const coverage = (t: THREE.WebGLRenderTarget): THREE.IUniform<Float32Array> => covers.get(t)!;
export const CUT = 0.42;
/** Needles melt into a closed plate in small mipmaps. Reads the levels back and finds the threshold that lets as many texels through as the plant really covers. */
function measure(r: THREE.WebGLRenderer, t: THREE.WebGLRenderTarget, area: [number, number, number, number], from: number): void {
  const gl = r.getContext() as WebGL2RenderingContext;
  const texture = (r.properties.get(t.textures[0]!) as { __webglTexture?: WebGLTexture }).__webglTexture, cover = coverage(t).value;
  if (!texture) return;
  const fb = gl.createFramebuffer();
  r.state.bindFramebuffer(gl.FRAMEBUFFER, fb);
  let share = 0;
  for (let l = from; l < cover.length; l++) {
    const w = area[2] >> l, h = area[3] >> l;
    if (Math.min(w, h) < 8) { cover[l] = l ? cover[l - 1]! : 1; continue; }
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, l);
    const px = new Uint8Array(w * h * 4), bins = new Uint32Array(256);
    gl.readPixels(area[0] >> l, area[1] >> l, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (let i = 3; i < px.length; i += 4) bins[px[i]!]!++;
    if (l === from) { for (let i = 0; i < 256; i++) share += (bins[i]! * i) / 255; share /= w * h; }
    let left = share * w * h, i = 255;
    for (; i > 25 && left > 0; i--) left -= bins[i]!;
    cover[l] = Math.min(2.2, Math.max(0.55, (CUT * 255) / i));
  }
  r.state.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fb);
}

export function atlasTarget(w: number, h: number, wrap: THREE.Wrapping = THREE.ClampToEdgeWrapping): THREE.WebGLRenderTarget {
  const t = new THREE.WebGLRenderTarget(w, h, { count: 2, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy, wrapS: wrap, wrapT: wrap });
  t.textures[0]!.colorSpace = THREE.SRGBColorSpace;
  covers.set(t, { value: new Float32Array(8).fill(1) });
  return t;
}
function rawTarget(w: number, h: number): THREE.WebGLRenderTarget {
  const t = new THREE.WebGLRenderTarget(w, h, { count: 2, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  t.textures[0]!.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
quad.frustumCulled = false;
const flatCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
let resolveMaterial: THREE.ShaderMaterial | null = null;

/**
 * Draws at `over` times the resolution, then shrinks into `out`. Colours of covered texels are spread into the empty ones, so that neither
 * filtering nor mipmaps ever show the background around a leaf. `area` limits the result to a part of `out`.
 */
export function drawAtlas(r: THREE.WebGLRenderer, out: THREE.WebGLRenderTarget, over: number, draw: (raw: THREE.WebGLRenderTarget) => void, area?: [x: number, y: number, w: number, h: number]): void {
  const whole = !area;
  area ??= [0, 0, out.width, out.height];
  const raw = rawTarget(area[2] * over, area[3] * over);
  r.setRenderTarget(raw);
  r.setClearColor(0x000000, 0);
  r.clear(true, true, false);
  draw(raw);
  resolveMaterial ??= new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    uniforms: { a: { value: null }, b: { value: null }, base: { value: 1 } },
    vertexShader: 'out vec2 q; void main() { q = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D a, b; uniform float base; in vec2 q;
      layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
      void main() {
        vec4 c = textureLod(a, q, base), n = textureLod(b, q, base);
        float alpha = c.a;
        for (float l = base + 1.0; l < 12.0 && c.a < 0.04; l++) { c = textureLod(a, q, l); n = textureLod(b, q, l); }
        vec3 rgb = c.a > 0.0 ? c.rgb / c.a : vec3(0.05, 0.07, 0.03);
        vec4 m = c.a > 0.0 ? n / c.a : vec4(0.5, 0.5, 1.0, 1.0);
        o0 = vec4(rgb, alpha); o1 = m;
      }`,
  });
  resolveMaterial.uniforms.a!.value = raw.textures[0];
  resolveMaterial.uniforms.b!.value = raw.textures[1];
  resolveMaterial.uniforms.base!.value = Math.log2(over);
  quad.material = resolveMaterial;
  out.viewport.set(...area);
  out.scissor.set(...area);
  out.scissorTest = true;
  r.setRenderTarget(out);
  r.render(quad, flatCamera);
  // mipmaps are made when three.js leaves the target
  r.setRenderTarget(null);
  measure(r, out, area, whole ? 1 : 0);
  raw.dispose();
}
