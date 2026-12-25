// Leaf, needle and impostor materials: volume lighting, light that shines through leaves, stable cut-out at every distance.
import * as THREE from 'three';
import type { MaterialOpts, PrefabContext } from '../../core/types';
import { coverage, useRenderer } from './bake';

type Shader = THREE.WebGLProgramParametersWithUniforms;
type Hooked = THREE.Material & { onBeforeRender(r: THREE.WebGLRenderer, ...rest: unknown[]): void };

/** Adds shader code in front of whatever hook the material already has. The world patch is applied afterwards and sees the result. */
export function extend<T extends THREE.Material>(m: T, key: string, edit: (s: Shader) => void): T {
  const before = m.onBeforeCompile, cacheKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (this: THREE.Material, s, r) { edit(s); before.call(this, s, r); };
  m.customProgramCacheKey = function (this: THREE.Material) { return `${key}|${cacheKey.call(this)}`; };
  // The first draw tells the bakers which renderer the map uses
  const draw = (m as Hooked).onBeforeRender;
  (m as Hooked).onBeforeRender = function (this: THREE.Material, r: THREE.WebGLRenderer, ...rest: unknown[]) { useRenderer(r); SOFT.value = (r.getRenderTarget()?.samples ?? 0) > 1 ? 1 : 0; draw?.call(this, r, ...rest); };
  return m;
}
/** 1 while a multisampled target is drawn: only then a pixel can be covered in part. */
const SOFT = { value: 0 };
export function swap(src: string, find: string, by: string): string {
  if (!src.includes(find)) throw new Error(`shader chunk not found: ${find}`);
  return src.replace(find, () => by);
}
export const patchWith = (ctx: PrefabContext) => <T extends THREE.Material>(m: T, o?: MaterialOpts & { wind?: boolean }): T => ctx.patch?.(m, o) ?? m;

/** Scattering of a leafy surface. Expects `leafThrough` (colour and strength of transmitted light) and `leafSun` (own shadowing) as globals. */
export const LEAF_LIGHT = /* glsl */ `
vec3 leafThrough = vec3(0.0);
float leafSun = 1.0;
void RE_Direct_Leaf(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  float nl = dot(geometryNormal, directLight.direction);
  vec3 light = directLight.color * leafSun;
  // Leaves point everywhere: a crown never ends in a sharp terminator
  float front = saturate((nl + 0.28) / 1.28);
  reflectedLight.directDiffuse += front * light * BRDF_Lambert(material.diffuseContribution);
  float back = saturate((0.45 - nl) / 1.45);
  float toward = saturate(dot(-geometryViewDir, directLight.direction));
  // Against the sun the mirror of a rounded crown would turn every leaf white; real leaves glow there in their own colour
  reflectedLight.directSpecular += 0.5 * (1.0 - 0.9 * toward) * saturate(nl) * light * BRDF_GGX(directLight.direction, geometryViewDir, geometryNormal, material);
  reflectedLight.directDiffuse += light * RECIPROCAL_PI * leafThrough * (back * 0.7 + 0.6 * toward * toward * toward * toward);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf
`;

export interface LeafLookup {
  /** Colour and strength of light that shines through. */
  through: THREE.Vector3;
  /** 0 flat cards .. 1 the crown is shaded like a smooth volume. */
  round: number;
  roughness: number;
  /** Shadow inside the crown that the shadow map does not resolve, 0..1. */
  self: number;
  tint?: THREE.Color;
  snow?: number;
}

export const TREE_HASH = 'float treeHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }';
const VERTEX_PARS = /* glsl */ `
attribute vec4 aLeaf;
varying vec4 vLeaf;
varying float vTree;
${TREE_HASH}
`;
const VERTEX = /* glsl */ `
vLeaf = aLeaf;
{
  #ifdef USE_BATCHING
    vec3 leafO = batchingMatrix[3].xyz;
  #elif defined(USE_INSTANCING)
    vec3 leafO = instanceMatrix[3].xyz;
  #else
    vec3 leafO = modelMatrix[3].xyz;
  #endif
  vTree = treeHash(floor(leafO.xz * 8.0));
}
`;
/** Up close the texels of thin leaves would show as beads along their edges: a smooth filter takes over as soon as the picture is magnified. */
export const SMOOTH_TAP = /* glsl */ `
vec4 smoothTap(sampler2D t, vec2 uv, vec2 size, float bias) {
  vec2 x = dFdx(uv) * size, y = dFdy(uv) * size;
  if (max(dot(x, x), dot(y, y)) > 0.5) return texture2D(t, uv, bias);
  vec2 p = uv * size - 0.5, i = floor(p), f = p - i, f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w3 = f3 / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 a = w0 + w1, b = w2 + w3;
  vec2 u0 = (i - 0.5 + w1 / a) / size, u1 = (i + 1.5 + w3 / b) / size;
  return (textureLod(t, u0, 0.0) * a.x + textureLod(t, vec2(u1.x, u0.y), 0.0) * b.x) * a.y + (textureLod(t, vec2(u0.x, u1.y), 0.0) * a.x + textureLod(t, u1, 0.0) * b.x) * b.y;
}
`;
/** Alpha that keeps its coverage when the texture gets small, and cards that dissolve before they turn into a line. */
export const CUTOUT = /* glsl */ `
uniform float leafCover[8];
float leafLod(vec2 uv, vec2 size) {
  vec2 x = dFdx(uv) * size, y = dFdy(uv) * size;
  return clamp(0.5 * log2(max(abs(x.x * y.y - x.y * y.x), 1e-6)), 0.0, 6.99);
}
float leafAlpha(float a, vec2 uv, vec2 size) {
  float lod = leafLod(uv, size);
  int i = int(lod);
  return a * mix(leafCover[i], leafCover[i + 1], fract(lod));
}
`;

/**
 * Threshold between 0 and 1 in cells of one pixel that stick to the surface (hashed alpha testing, Wyman and McGuire 2017). Without multisampling
 * needles and blades that are thinner than a pixel become a fine grain with the right coverage. `p` counts texels, `along` stretches the cells along v.
 */
export const GRAIN = /* glsl */ `
// one sample per pixel has to take the structure from the picture itself
#ifdef ALPHA_TO_COVERAGE
  #define LEAF_BIAS -0.6
#else
  #define LEAF_BIAS -1.2
#endif
float grainHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float grainCut(vec2 p, float along) {
  vec2 x = dFdx(p), y = dFdy(p);
  float s = -0.5 * log2(max(max(dot(x, x), dot(y, y)), 1e-6)), f = fract(s);
  p.y *= along;
  float a = mix(grainHash(floor(p * exp2(floor(s)))), grainHash(floor(p * exp2(floor(s) + 1.0)) + 71.0), f), m = max(min(f, 1.0 - f), 1e-3);
  float t = a < m ? a * a / (2.0 * m * (1.0 - m)) : a < 1.0 - m ? (a - 0.5 * m) / (1.0 - m) : 1.0 - (1.0 - a) * (1.0 - a) / (2.0 * m * (1.0 - m));
  return mix(0.42, clamp(t, 0.0, 1.0), 0.86);
}
`;
/** Needles and far leaves are thinner than a pixel: they cover it in part instead of melting into plates. Needs `leafRaw` (unscaled alpha), `leafFine` (0 big .. 1 thinner than a pixel) and `leafCell` (texels). */
export const SOFT_EDGE = /* glsl */ `
#ifdef ALPHA_TO_COVERAGE
  {
    float hard = smoothstep(alphaTest, alphaTest + fwidth(diffuseColor.a), diffuseColor.a);
    diffuseColor.a = mix(hard, min(leafRaw * 1.3, 1.0), leafFine * leafSoft);
    if (diffuseColor.a < 0.1) discard;
  }
#else
  if (mix(diffuseColor.a, min(leafRaw * 1.12, 1.0), leafFine) < mix(alphaTest, grainCut(leafCell, 0.55), leafFine)) discard;
#endif
`;
export const softUniform = (): THREE.IUniform<number> => SOFT;

export function leafMaterial(ctx: PrefabContext, atlas: THREE.WebGLRenderTarget, o: LeafLookup): THREE.MeshStandardMaterial {
  const map = atlas.textures[0]!, data = atlas.textures[1]!;
  const m = new THREE.MeshStandardMaterial({ map, roughness: o.roughness, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.42 });
  m.alphaToCoverage = true;
  m.shadowSide = THREE.DoubleSide;
  if (o.tint) m.color.copy(o.tint);
  const uniforms = {
    leafData: { value: data }, leafCover: coverage(atlas), leafSoft: SOFT, leafSize: { value: new THREE.Vector2(atlas.width, atlas.height) },
    leafThroughK: { value: o.through }, leafK: { value: new THREE.Vector4(o.round, o.self, o.snow ?? 0, 0) },
  };
  extend(m, `veg-leaf${o.snow ? '-snow' : ''}`, (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = swap(s.vertexShader, '#include <common>', `#include <common>\n${VERTEX_PARS}`);
    s.vertexShader = swap(s.vertexShader, '#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX}`);
    let f = s.fragmentShader;
    f = swap(f, '#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LEAF_LIGHT}`);
    f = swap(f, '#include <common>', `#include <common>
      varying vec4 vLeaf; varying float vTree;
      uniform sampler2D leafData; uniform vec2 leafSize; uniform float leafSoft; uniform vec3 leafThroughK; uniform vec4 leafK;
      ${CUTOUT}${SMOOTH_TAP}${GRAIN}`);
    f = swap(f, '#include <map_fragment>', /* glsl */ `
      vec4 leafTex = smoothTap(map, vMapUv, leafSize, LEAF_BIAS);
      vec3 cardN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
      vec3 cardV = normalize(vViewPosition);
      if (dot(cardN, cardV) < 0.0) cardN = -cardN;
      float leafEdge = smoothstep(0.03, 0.26, dot(cardN, cardV)), leafRaw = leafTex.a * leafEdge, leafFine = smoothstep(0.0, 1.2, leafLod(vMapUv, leafSize));
      vec2 leafCell = vMapUv * leafSize + floor(vLeaf.y * 255.0 + 0.5) * 7.0;
      leafTex.a = leafAlpha(leafTex.a, vMapUv, leafSize) * leafEdge;
      // every twig and every tree has its own green
      float hue = vLeaf.y - 0.5, tree = vTree - 0.5;
      leafTex.rgb *= vec3(1.0 + hue * 0.22 + tree * 0.24, 1.0 + hue * 0.08 + tree * 0.14, 1.0 - hue * 0.1) * (1.0 + (fract(vLeaf.y * 7.7) - 0.5) * 0.3);
      diffuseColor *= leafTex;`);
    f = swap(f, '#include <alphatest_fragment>', SOFT_EDGE);
    f = swap(f, '#include <normal_fragment_begin>', /* glsl */ `
      float faceDirection = gl_FrontFacing ? 1.0 : -1.0;
      vec4 leafD = texture2D(leafData, vMapUv);
      vec3 volumeN = normalize(vNormal);
      vec3 leafQ0 = dFdx(-vViewPosition), leafQ1 = dFdy(-vViewPosition);
      vec2 leafS0 = dFdx(vMapUv), leafS1 = dFdy(vMapUv);
      vec3 leafT = cross(leafQ1, cardN) * leafS0.x + cross(cardN, leafQ0) * leafS1.x;
      vec3 leafB = cross(leafQ1, cardN) * leafS0.y + cross(cardN, leafQ0) * leafS1.y;
      float leafDet = max(dot(leafT, leafT), dot(leafB, leafB));
      vec3 leafM = leafD.xyz * 2.0 - 1.0;
      vec3 leafN = normalize((leafDet > 0.0 ? (leafT * leafM.x + leafB * leafM.y) * inversesqrt(leafDet) : vec3(0.0)) + cardN * max(leafM.z, 0.15));
      vec3 normal = normalize(mix(leafN, volumeN, leafK.x));
      vec3 nonPerturbedNormal = volumeN;
      float leafSky = vLeaf.x;
      // far levels do not throw the shadow of every leaf: the sky they see stands in for it
      leafSun = mix(1.0, smoothstep(0.02, mix(0.62, 0.85, vLeaf.w), leafSky), leafK.y) * (1.0 - 0.27 * vLeaf.w);
      vec3 leafC = diffuseColor.rgb;
      #ifdef LEAF_SNOW
      {
        // clumps lie on what faces up, from below only the laden rims show, and needles stick out everywhere
        vec3 skyN = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
        float up = max(smoothstep(-0.5, 0.6, dot(cardN, skyN)), (0.62 + 0.14 * vLeaf.w) * smoothstep(-0.35, 0.55, dot(volumeN, skyN)));
        vec4 grain = texture2D(amNoise, vMapUv * 0.55 + vec2(vLeaf.y * 7.3, vTree * 3.1)), fine = texture2D(amNoise, vMapUv * 2.7 + vLeaf.y);
        float snow = smoothstep(0.4, 0.62, leafK.z * up * (0.42 + 0.42 * leafSky) + (grain.r - 0.5) * 1.1 + (fine.g - 0.5) * 0.7);
        snow *= 0.93 - 0.4 * smoothstep(0.55, 0.75, fine.r);
        // frozen needles are darker and duller than those of a summer tree
        diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.8, 0.76, 1.0), vec3(0.76, 0.8, 0.86) * (0.86 + 0.2 * fine.b), snow);
        leafC *= 0.6 * (1.0 - snow);
      }
      #endif
      leafThrough = pow(max(leafC, vec3(0.0)), vec3(0.88)) * leafThroughK * leafD.a;`);
    f = swap(f, '#include <aomap_fragment>', /* glsl */ `#include <aomap_fragment>
      {
        float leafAo = 0.14 + 0.86 * leafSky;
        reflectedLight.indirectDiffuse *= leafAo * (1.0 + 0.45 * leafD.a);
        reflectedLight.indirectSpecular *= leafAo * leafAo * 0.7;
      }`);
    s.fragmentShader = o.snow ? `#define LEAF_SNOW\n${f}` : f;
  });
  const patch = patchWith(ctx);
  patch(m, { wind: true });
  m.userData.depthMaterial = leafDepth(ctx, atlas);
  return m;
}

function leafDepth(ctx: PrefabContext, atlas: THREE.WebGLRenderTarget): THREE.Material {
  const d = new THREE.MeshDepthMaterial({ map: atlas.textures[0]!, alphaTest: 0.42, side: THREE.DoubleSide });
  const size = new THREE.Vector2(atlas.width, atlas.height);
  extend(d, 'veg-leaf-depth', (s) => {
    s.uniforms.leafSize = { value: size };
    s.uniforms.leafCover = coverage(atlas);
    s.fragmentShader = swap(s.fragmentShader, '#include <common>', `#include <common>\nuniform vec2 leafSize;\n${CUTOUT}`);
    s.fragmentShader = swap(s.fragmentShader, '#include <map_fragment>', 'diffuseColor.a = leafAlpha(texture2D(map, vMapUv).a, vMapUv, leafSize);');
  });
  return patchWith(ctx)(d, { wind: true });
}
