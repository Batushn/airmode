// Pictures of the prefabs for the library: rendered once with the materials of the engine, kept in IndexedDB.
import { signal, type Signal } from '@preact/signals';
import * as THREE from 'three';
import { db } from '../core/db';
import type { PrefabDef } from '../core/types';
import type { Engine } from '../render/engine';
import { createPrefabContext, hash } from '../world/prefabs/context';
import { getPrefab, resolveParams } from '../world/prefabs/registry';

const SIZE = 176;
/** High above the map: no shadow cascade, no probe volume and hardly any haze reaches this point. */
const SKY_Y = 1500;
const TILE = 'tile:';

export class Thumbs {
  private readonly urls = new Map<string, Signal<string | null>>();
  private readonly queue: string[] = [];
  private busy = false;
  private readonly context;
  private target: THREE.WebGLRenderTarget | null = null;
  private light: THREE.WebGLRenderTarget | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(28, 1, 0.05, 4000);
  private readonly canvas = document.createElement('canvas');
  private dead = false;
  /** Set by the editor while a drag runs: pictures can wait, the hand cannot. */
  paused = false;
  constructor(private readonly engine: Engine) { this.context = createPrefabContext(engine); }

  /** Object URL of the picture, null until it is there. Asking for it puts it into the queue. */
  get(id: string): Signal<string | null> {
    let s = this.urls.get(id);
    if (!s) {
      this.urls.set(id, (s = signal<string | null>(null)));
      const def = this.find(id);
      if (def) void db.get<Blob>('cache', this.key(def)).catch(() => undefined).then((b) => { if (b) s!.value = URL.createObjectURL(b); else { this.queue.push(id); void this.pump(); } });
    }
    return s;
  }
  /** Ground materials are shown on a tile, one repeat of the texture wide. */
  texture(id: string): Signal<string | null> { return this.get(TILE + id); }
  private find(id: string): PrefabDef | undefined {
    if (!id.startsWith(TILE)) return getPrefab(id);
    const texture = id.slice(TILE.length), name = { en: texture, tr: texture };
    return {
      id, name, category: 'prop', needs: () => ({ textures: [texture] }),
      build: (ctx) => ({ parts: [{ geometry: new THREE.BoxGeometry(2, 0.12, 2), material: ctx.material(texture, { scale: 2 }) }], colliders: [], bounds: new THREE.Box3(new THREE.Vector3(-1, -0.06, -1), new THREE.Vector3(1, 0.06, 1)) }),
    };
  }
  /** New code or new parameters of a prefab give a new picture. */
  private key(d: PrefabDef): string { return `prefab-thumb/3/${d.id}/${hash(d.build.toString() + JSON.stringify(d.params ?? [])).toString(36)}`; }

  private async pump(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    while (this.queue.length && !this.dead) {
      if (this.paused || document.hidden) { await wait(120); continue; }
      // The newest request is what the user is looking at
      const id = this.queue.pop()!;
      const def = this.find(id);
      if (!def) continue;
      try {
        const blob = await this.shoot(def);
        if (this.dead) return;
        this.urls.get(id)!.value = URL.createObjectURL(blob);
        void db.set('cache', this.key(def), blob).catch(() => undefined);
      } catch (e) { console.warn(`no picture of ${id}`, e); }
      await wait(24);
    }
    this.busy = false;
  }

  private async shoot(def: PrefabDef): Promise<Blob> {
    const params = resolveParams(def);
    await this.context.preload([{ def, params }]);
    await wait(30); // textures reach the materials one task later
    const r = def.build(this.context, params);
    const group = new THREE.Group();
    const node = new THREE.Matrix4();
    for (const p of r.parts) {
      if (p.range && p.range[0] > 0) continue;
      const m = new THREE.Mesh(p.geometry, p.material);
      m.matrixAutoUpdate = false;
      if (p.node !== undefined && r.nodes?.[p.node]) { r.nodes[p.node].animate(0, node); m.matrix.copy(node); if (p.matrix) m.matrix.multiply(p.matrix); } else if (p.matrix) m.matrix.copy(p.matrix);
      m.frustumCulled = false;
      group.add(m);
    }
    group.position.y = SKY_Y;
    this.scene.add(group);
    this.scene.environment = (this.light ??= daylight(this.engine.renderer)).texture;
    const box = r.bounds.isEmpty() ? new THREE.Box3().setFromObject(group) : r.bounds.clone().translate(new THREE.Vector3(0, SKY_Y, 0));
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    // Looking at the front from a little above; long pieces from closer to the side
    const dir = new THREE.Vector3(0.62, 0.42, 1).normalize();
    const cam = this.camera;
    cam.position.copy(c).add(dir);
    cam.lookAt(c);
    cam.updateMatrixWorld();
    // Fit the eight corners instead of a sphere, so that tall and flat things fill the frame too
    const inv = cam.matrixWorld.clone().invert(), q = new THREE.Vector3(), t = Math.tan((cam.fov * Math.PI) / 360);
    let dist = 0.1;
    for (let i = 0; i < 8; i++) { q.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(c).applyMatrix4(new THREE.Matrix4().extractRotation(inv)); dist = Math.max(dist, Math.max(Math.abs(q.x), Math.abs(q.y)) / t + q.z); }
    cam.position.copy(c).addScaledVector(dir, dist * 1.06);
    cam.near = Math.max(0.02, dist - s.length()); cam.far = dist + s.length() * 1.5;
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();

    const gl = this.engine.renderer;
    const N = SIZE * 2;
    this.target ??= new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, samples: 4 });
    const old = { target: gl.getRenderTarget(), color: gl.getClearColor(new THREE.Color()).clone(), alpha: gl.getClearAlpha(), auto: gl.autoClear };
    gl.setRenderTarget(this.target);
    gl.setClearColor(0x000000, 0);
    gl.autoClear = true;
    gl.clear();
    gl.render(this.scene, cam);
    gl.setRenderTarget(old.target); gl.setClearColor(old.color, old.alpha); gl.autoClear = old.auto;
    this.scene.remove(group);
    const px = new Uint16Array(N * N * 4);
    await gl.readRenderTargetPixelsAsync(this.target, 0, 0, N, N, px);
    for (const p of r.parts) if (!p.geometry.userData.shared) p.geometry.dispose();
    return this.develop(px, N);
  }

  /** Exposure from the picture itself, so that a night map gives the same pictures as a sunny one. */
  private develop(px: Uint16Array, N: number): Promise<Blob> {
    const f = new Float32Array(px.length);
    for (let i = 0; i < px.length; i++) f[i] = THREE.DataUtils.fromHalfFloat(px[i]);
    const lum: number[] = [];
    for (let i = 0; i < f.length; i += 4 * 7) if (f[i + 3] > 0.5) lum.push(f[i] * 0.2126 + f[i + 1] * 0.7152 + f[i + 2] * 0.0722);
    lum.sort((a, b) => a - b);
    const mid = lum[Math.floor(lum.length * 0.6)] || 0.2, high = lum[Math.floor(lum.length * 0.96)] || 1;
    const k = Math.min(0.3 / Math.max(1e-4, mid), 1.5 / Math.max(1e-4, high));
    const img = new ImageData(N, N);
    const tone = (v: number): number => { const x = Math.max(0, v * k); const y = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); return 255 * Math.pow(Math.min(1, y), 1 / 2.2); };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = ((N - 1 - y) * N + x) * 4, o = (y * N + x) * 4, a = Math.min(1, f[i + 3]) || 0;
      const u = a > 0.001 ? 1 / a : 0;
      img.data[o] = tone(f[i] * u); img.data[o + 1] = tone(f[i + 1] * u); img.data[o + 2] = tone(f[i + 2] * u); img.data[o + 3] = a * 255;
    }
    const big = document.createElement('canvas');
    big.width = big.height = N;
    big.getContext('2d')!.putImageData(img, 0, 0);
    this.canvas.width = this.canvas.height = SIZE;
    const ctx = this.canvas.getContext('2d')!;
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(big, 0, 0, SIZE, SIZE);
    return new Promise((resolve, reject) => this.canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no blob'))), 'image/webp', 0.9));
  }
  dispose(): void {
    this.dead = true;
    this.target?.dispose();
    this.light?.dispose();
    for (const s of this.urls.values()) if (s.value) URL.revokeObjectURL(s.value);
  }
}
/** Light of the pictures: the same soft daylight on every map, because the pictures are kept and used on all of them. The key light comes over the left shoulder. */
function daylight(gl: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const w = 256, h = 128, px = new Uint16Array(w * h * 4), half = THREE.DataUtils.toHalfFloat, key = new THREE.Vector3(-0.35, 0.75, 0.75).normalize(), d = new THREE.Vector3();
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const lat = ((j + 0.5) / h - 0.5) * Math.PI, lon = ((i + 0.5) / w - 0.5) * 2 * Math.PI, o = (j * w + i) * 4;
    d.set(Math.cos(lon) * Math.cos(lat), Math.sin(lat), Math.sin(lon) * Math.cos(lat));
    const up = Math.max(0, d.y), ground = Math.min(1, Math.max(0, 0.5 - d.y * 6)), lamp = 9 * Math.min(1, Math.max(0, (d.dot(key) - 0.8) / 0.12));
    [0.62 - up * 0.2, 0.7 - up * 0.14, 0.78].forEach((sky, k) => { px[o + k] = half(sky * (1 - ground) + [0.3, 0.28, 0.25][k] * ground + lamp * [1, 0.96, 0.9][k]); });
    px[o + 3] = half(1);
  }
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(gl), old = gl.getRenderTarget(), out = pmrem.fromEquirectangular(t);
  gl.setRenderTarget(old);
  pmrem.dispose(); t.dispose();
  return out;
}
const wait = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });
