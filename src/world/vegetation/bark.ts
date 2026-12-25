// Bark: photoscanned sets from the shared catalogue, painted birch bark and the bark of palms.
import * as THREE from 'three';
import type { PrefabContext, TextureId } from '../../core/types';
import { palmBark } from './bake';
import { capped } from './cap';
import { extend, patchWith, swap } from './foliage';
import { CROWN_SHADE } from './mesh';
import { Rng, noise3, smooth } from './rand';

export type BarkKind = { texture: TextureId; tint?: string } | 'birch' | 'palm';

const cache = new Map<string, { map: THREE.Texture; normal: THREE.Texture }>();

/** Paper-white bark with lenticels, peeling edges and black scars. One repeat is 0.55 m around and 1.1 m along the trunk. */
function birchTextures(): { map: THREE.Texture; normal: THREE.Texture } {
  const hit = cache.get('birch');
  if (hit) return hit;
  const W = 256, H = 512;
  const rng = new Rng(77);
  const color = new Uint8ClampedArray(W * H * 4), height = new Float32Array(W * H);
  const wrap = (x: number) => ((x % W) + W) % W;
  // periodic noise: two shifted copies are blended over the seam
  const n = (x: number, y: number, fx: number, fy: number, s: number) => {
    const a = x / W, b = y / H;
    const v = (i: number, j: number) => noise3((a + i) * fx, (b + j) * fy, s, s);
    return (v(0, 0) * (1 - a) + v(-1, 0) * a) * (1 - b) + (v(0, -1) * (1 - a) + v(-1, -1) * a) * b;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const big = n(x, y, 3, 4, 1), fine = n(x, y, 40, 90, 2), bands = n(x, y, 2.2, 60, 3);
    const v = 0.74 + (big - 0.5) * 0.2 + (fine - 0.5) * 0.1 + (bands - 0.5) * 0.16;
    const warm = smooth(0.52, 0.78, n(x, y, 4, 14, 4));
    color[i * 4] = 255 * v; color[i * 4 + 1] = 255 * v * (0.965 - warm * 0.07); color[i * 4 + 2] = 255 * v * (0.905 - warm * 0.17); color[i * 4 + 3] = 255;
    height[i] = 0.5 + (bands - 0.5) * 0.35 + (fine - 0.5) * 0.15;
  }
  const dab = (cx: number, cy: number, rx: number, ry: number, k: number, rough: number): void => {
    for (let dy = -Math.ceil(ry * 1.5); dy <= ry * 1.5; dy++) for (let dx = -Math.ceil(rx * 1.5); dx <= rx * 1.5; dx++) {
      const x = wrap(cx + dx), y = (((cy + dy) % H) + H) % H, i = Math.round(y) * W + Math.round(x);
      if (Math.round(x) >= W || Math.round(y) >= H) continue;
      const edge = Math.hypot(dx / rx, dy / ry) + (noise3(x * 0.13, y * 0.13, 9) - 0.5) * rough;
      const m = (1 - smooth(0.65, 1.05, edge)) * k;
      if (m <= 0) continue;
      for (let c = 0; c < 3; c++) color[i * 4 + c] = color[i * 4 + c]! * (1 - m) + [46, 40, 35][c]! * m;
      height[i] = height[i]! - m * 0.28;
    }
  };
  // lenticels: short dark dashes across the trunk
  for (let i = 0; i < 230; i++) dab(rng.range(0, W), rng.range(0, H), rng.range(3, 20) * (rng.chance(0.15) ? 1.8 : 1), rng.range(0.7, 1.7), rng.range(0.35, 0.85), 0.5);
  // branch scars: dark chevrons
  for (let i = 0; i < 7; i++) {
    const x = rng.range(0, W), y = rng.range(0, H), s = rng.range(7, 22);
    dab(x, y, s * 0.8, s * 0.34, 0.92, 1.4);
    // the arms of the scar hang down and thin out
    for (const q of [-1, 1]) for (let k = 1; k < 6; k++) dab(x + q * s * 0.28 * k, y - s * 0.05 * k * k, s * 0.34, s * 0.16 * (1 - k * 0.13), 0.7 - k * 0.09, 1.2);
  }
  const normal = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const h = (a: number, b: number) => height[(((y + b) % H + H) % H) * W + wrap(x + a)]!;
    const dx = (h(-1, 0) - h(1, 0)) * 2.4, dy = (h(0, -1) - h(0, 1)) * 2.4, l = Math.hypot(dx, dy, 1), i = (y * W + x) * 4;
    normal[i] = (dx / l) * 127 + 128; normal[i + 1] = (dy / l) * 127 + 128; normal[i + 2] = (1 / l) * 127 + 128; normal[i + 3] = 255;
  }
  const make = (data: Uint8ClampedArray | Uint8Array, srgb: boolean): THREE.Texture => {
    const t = new THREE.DataTexture(new Uint8Array(data), W, H);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  const out = { map: make(color, true), normal: make(normal, false) };
  cache.set('birch', out);
  return out;
}

/** Dirt and moss from the vertex data, snow on the weather side and on top of branches. */
function weathered(m: THREE.MeshStandardMaterial, moss: THREE.Color, snow: number, key: string): void {
  extend(m, key, (s) => {
    s.uniforms.barkMoss = { value: new THREE.Vector4(moss.r, moss.g, moss.b, snow) };
    s.vertexShader = swap(s.vertexShader, '#include <common>', '#include <common>\nattribute vec4 aWear; varying vec3 vWear;');
    s.vertexShader = swap(s.vertexShader, '#include <begin_vertex>', `#include <begin_vertex>\nvWear = vec3(max(aWear.x - (1.0 - aWear.w) * ${CROWN_SHADE.toFixed(2)}, 0.0), aWear.w, aWear.y);`);
    s.fragmentShader = swap(s.fragmentShader, '#include <common>', '#include <common>\nvarying vec3 vWear; uniform vec4 barkMoss;');
    s.fragmentShader = swap(s.fragmentShader, '#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, barkMoss.rgb * (0.6 + 0.8 * diffuseColor.g), clamp(vWear.x * 1.2 - diffuseColor.r * 0.35, 0.0, 0.9));\n// young wood is brown and smooth\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.062, 0.04) * (0.7 + 0.6 * diffuseColor.g), vWear.z);');
    s.fragmentShader = swap(s.fragmentShader, '#include <aomap_fragment>', '#include <aomap_fragment>\n{ float ao = 0.18 + 0.82 * vWear.y; reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao * ao; reflectedLight.directDiffuse *= 0.55 + 0.45 * vWear.y; }');
    s.fragmentShader = swap(s.fragmentShader, '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (barkMoss.a > 0.0) {
        vec3 up = (viewMatrix * vec4(0.18, 0.95, 0.25, 0.0)).xyz;
        float w = smoothstep(0.35, 0.6, dot(normal, up) * barkMoss.a + diffuseColor.g * 0.1);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.84, 0.9), w);
      }`);
  });
}

/** Own bark textures: uv repeats of the tube geometry fit both sets. */
export function barkMaterial(ctx: PrefabContext, kind: BarkKind, snow: number): THREE.Material {
  if (typeof kind === 'object') return capped(ctx.material(kind.texture, { triplanar: false, scale: 1, tint: kind.tint, variation: 0.35, wind: true }), snow ? 'snow' : 'none');
  const m = new THREE.MeshStandardMaterial({ roughness: kind === 'birch' ? 0.72 : 0.88 });
  if (kind === 'birch') {
    const t = birchTextures();
    m.map = t.map; m.normalMap = t.normal; m.normalScale.set(0.9, 0.9);
  } else {
    m.color.set('#ffffff');
    void palmBark().then((t) => { m.map = t.color; m.normalMap = t.normal; m.needsUpdate = true; });
  }
  weathered(m, new THREE.Color(kind === 'birch' ? '#2c2620' : '#4a4334'), snow, `veg-bark-${kind}`);
  return patchWith(ctx)(m, { wind: true });
}
