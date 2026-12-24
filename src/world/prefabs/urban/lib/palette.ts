// One material for every plain coloured thing: colour, roughness, metalness and glow come from a small swatch texture, each vertex
// points at the centre of its swatch. A room full of plastic, lacquer and steel is one draw call.
import * as THREE from 'three';
import type { PrefabContext } from '../../../../core/types';

const N = 48;
const colorData = new Uint8Array(N * N * 4).fill(255);
const armData = new Uint8Array(N * N * 4).fill(255);
const glowData = new Uint16Array(N * N * 4);
const tex = (data: Uint8Array | Uint16Array, type: THREE.TextureDataType, srgb: boolean): THREE.DataTexture => {
  const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, N, N, THREE.RGBAFormat, type);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true;
  return t;
};
const colorTex = tex(colorData, THREE.UnsignedByteType, true), armTex = tex(armData, THREE.UnsignedByteType, false), glowTex = tex(glowData, THREE.HalfFloatType, false);
const slots = new Map<string, [number, number]>();
const _c = new THREE.Color();

export function swatchUv(color: string, rough: number, metal: number, e?: { color: string; k: number }): [number, number] {
  const key = `${color}|${rough.toFixed(2)}|${metal.toFixed(2)}|${e ? e.color + e.k.toFixed(2) : ''}`;
  let uv = slots.get(key);
  if (uv) return uv;
  let i = slots.size;
  if (i >= N * N) { console.warn('[prefabs] palette full, reusing the last swatch'); i = N * N - 1; }
  uv = [((i % N) + 0.5) / N, (Math.floor(i / N) + 0.5) / N];
  slots.set(key, uv);
  const hex = _c.set(color).getHex(THREE.SRGBColorSpace), k = i * 4;
  colorData[k] = hex >> 16; colorData[k + 1] = (hex >> 8) & 255; colorData[k + 2] = hex & 255;
  armData[k] = 255; armData[k + 1] = Math.round(THREE.MathUtils.clamp(rough, 0.02, 1) * 255); armData[k + 2] = Math.round(metal * 255);
  if (e) { _c.set(e.color).multiplyScalar(e.k); glowData[k] = THREE.DataUtils.toHalfFloat(_c.r); glowData[k + 1] = THREE.DataUtils.toHalfFloat(_c.g); glowData[k + 2] = THREE.DataUtils.toHalfFloat(_c.b); }
  colorTex.needsUpdate = armTex.needsUpdate = glowTex.needsUpdate = true;
  return uv;
}

/** Tiling smudges: r fine grain, g soft blotches, b streaks. Shared by the palette, the glass and the prints. */
export const smudgeTexture = (() => {
  let t: THREE.DataTexture | undefined;
  return (): THREE.DataTexture => {
    if (t) return t;
    const S = 256, d = new Uint8Array(S * S * 4), rnd = mulberry(7);
    const lattice = (n: number): ((x: number, y: number) => number) => {
      const g = Float32Array.from({ length: n * n }, () => rnd());
      return (x, y) => { const X = x * n, Y = y * n, i = Math.floor(X), j = Math.floor(Y), f = X - i, h = Y - j, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h), q = (a: number, b: number): number => g[(((b % n) + n) % n) * n + (((a % n) + n) % n)]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
    };
    const f = [64, 128, 5, 11, 23].map(lattice), sx = lattice(90), sy = lattice(6);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S, k = (y * S + x) * 4;
      d[k] = 255 * (0.35 * f[0](u, v) + 0.35 * f[1](u, v) + 0.3 * rnd());
      d[k + 1] = 255 * (0.5 * f[2](u, v) + 0.3 * f[3](u, v) + 0.2 * f[4](u, v));
      d[k + 2] = 255 * (0.65 * sx(u, sy(u, v) * 0.03) + 0.35 * f[3](u, v)); d[k + 3] = 255;
    }
    t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  };
})();
export function mulberry(a: number): () => number { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** GLSL for a one-fetch box projection of the smudge texture in object space. */
export const SMUDGE_PARS = /* glsl */ `
uniform sampler2D uSmudge;
varying vec3 vObjP; varying vec3 vObjN;
vec3 smudge(float s) { vec3 a = abs(vObjN); vec2 q = a.x > a.y && a.x > a.z ? vObjP.zy : (a.y > a.z ? vObjP.xz : vObjP.xy); return texture2D(uSmudge, q * s).rgb; }
`;
export const SMUDGE_VERT_PARS = 'varying vec3 vObjP; varying vec3 vObjN;\n';
export const SMUDGE_VERT = '\nvObjP = position; vObjN = normal;\n';

const cache = new WeakMap<PrefabContext, THREE.MeshStandardMaterial>();
export function paletteMaterial(ctx: PrefabContext): THREE.MeshStandardMaterial {
  let m = cache.get(ctx);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({ map: colorTex, roughnessMap: armTex, metalnessMap: armTex, emissiveMap: glowTex, emissive: 0xffffff, roughness: 1, metalness: 1, vertexColors: true });
  m.name = 'palette';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSmudge = { value: smudgeTexture() };
    sh.vertexShader = SMUDGE_VERT_PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + SMUDGE_VERT);
    // Handling marks and dust: nothing in the real world has one constant roughness.
    sh.fragmentShader = SMUDGE_PARS + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 smA = smudge(0.9), smB = smudge(4.3);\ndiffuseColor.rgb *= 0.93 + 0.1 * smA.g + 0.05 * (smB.r - 0.5);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (smA.g - 0.5) * 0.22 * (1.0 - roughnessFactor * 0.6) + (smB.r - 0.5) * 0.12, 0.04, 1.0);');
  };
  m.customProgramCacheKey = () => 'airmode-palette';
  m = ctx.patch ? ctx.patch(m, { triplanar: false }) : m;
  cache.set(ctx, m);
  return m;
}
