// Leaf, needle and impostor materials: volume lighting, light that shines through leaves, stable cut-out at every distance.
import * as THREE from 'three';
import type { MaterialOpts, PrefabContext } from '../../core/types';
import { useRenderer } from './bake';

type Shader = THREE.WebGLProgramParametersWithUniforms;
type Hooked = THREE.Material & { onBeforeRender(r: THREE.WebGLRenderer, ...rest: unknown[]): void };

/** Adds shader code in front of whatever hook the material already has. The world patch is applied afterwards and sees the result. */
export function extend<T extends THREE.Material>(m: T, key: string, edit: (s: Shader) => void): T {
  const before = m.onBeforeCompile, cacheKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (this: THREE.Material, s, r) { edit(s); before.call(this, s, r); };
  m.customProgramCacheKey = function (this: THREE.Material) { return `${key}|${cacheKey.call(this)}`; };
  // The first draw tells the bakers which renderer the map uses
  const draw = (m as Hooked).onBeforeRender;
  (m as Hooked).onBeforeRender = function (this: THREE.Material, r: THREE.WebGLRenderer, ...rest: unknown[]) { useRenderer(r); draw?.call(this, r, ...rest); };
  return m;
}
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
  reflectedLight.directSpecular += saturate(nl) * light * BRDF_GGX(directLight.direction, geometryViewDir, geometryNormal, material);
  float back = saturate((0.45 - nl) / 1.45);
  float toward = saturate(dot(-geometryViewDir, directLight.direction));
  reflectedLight.directDiffuse += light * RECIPROCAL_PI * leafThrough * (back * 0.75 + 0.9 * toward * toward * toward * toward);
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
const CUTOUT = /* glsl */ `
float leafAlpha(float a, vec2 uv, vec2 size) {
  vec2 x = dFdx(uv) * size, y = dFdy(uv) * size;
  float lod = clamp(0.5 * log2(max(dot(x, x), dot(y, y))), 0.0, 5.0);
  return a * (1.0 + lod * 0.3);
}
`;

export function leafMaterial(ctx: PrefabContext, atlas: THREE.WebGLRenderTarget, o: LeafLookup): THREE.MeshStandardMaterial {
  const map = atlas.textures[0]!, data = atlas.textures[1]!;
  const m = new THREE.MeshStandardMaterial({ map, roughness: o.roughness, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.42 });
  m.alphaToCoverage = true;
  m.shadowSide = THREE.DoubleSide;
  if (o.tint) m.color.copy(o.tint);
  const uniforms = {
    leafData: { value: data }, leafSize: { value: new THREE.Vector2(atlas.width, atlas.height) },
    leafThroughK: { value: o.through }, leafK: { value: new THREE.Vector4(o.round, o.self, o.snow ?? 0, 0) },
  };
  extend(m, 'veg-leaf', (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = swap(s.vertexShader, '#include <common>', `#include <common>\n${VERTEX_PARS}`);
    s.vertexShader = swap(s.vertexShader, '#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX}`);
    let f = s.fragmentShader;
    f = swap(f, '#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LEAF_LIGHT}`);
    f = swap(f, '#include <common>', `#include <common>
      varying vec4 vLeaf; varying float vTree;
      uniform sampler2D leafData; uniform vec2 leafSize; uniform vec3 leafThroughK; uniform vec4 leafK;
      ${CUTOUT}${SMOOTH_TAP}`);
    f = swap(f, '#include <map_fragment>', /* glsl */ `
      vec4 leafTex = smoothTap(map, vMapUv, leafSize, 0.0);
      vec3 cardN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
      vec3 cardV = normalize(vViewPosition);
      if (dot(cardN, cardV) < 0.0) cardN = -cardN;
      leafTex.a = leafAlpha(leafTex.a, vMapUv, leafSize) * smoothstep(0.03, 0.26, dot(cardN, cardV));
      // every twig and every tree has its own green
      float hue = vLeaf.y - 0.5, tree = vTree - 0.5;
      leafTex.rgb *= vec3(1.0 + hue * 0.22 + tree * 0.24, 1.0 + hue * 0.08 + tree * 0.14, 1.0 - hue * 0.1) * (1.0 + (fract(vLeaf.y * 7.7) - 0.5) * 0.3);
      diffuseColor *= leafTex;`);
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
      leafSun = mix(1.0, smoothstep(0.02, 0.62, leafSky), leafK.y);
      vec3 leafC = diffuseColor.rgb;
      #ifdef LEAF_SNOW
      {
        // snow lies on what faces up, thinner towards the shaded inside
        float up = dot(cardN, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) * 0.6 + leafM.z * 0.1;
        float snow = smoothstep(0.62, 0.8, leafK.z * smoothstep(0.05, 0.5, up) * (0.75 + 0.5 * leafSky) + (fract(vLeaf.y * 3.3) - 0.5) * 0.25 + dot(leafC, vec3(0.8)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.82, 0.88), snow);
        leafC *= 1.0 - snow;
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
    s.fragmentShader = swap(s.fragmentShader, '#include <common>', `#include <common>\nuniform vec2 leafSize;\n${CUTOUT}`);
    s.fragmentShader = swap(s.fragmentShader, '#include <map_fragment>', 'diffuseColor.a = leafAlpha(texture2D(map, vMapUv).a, vMapUv, leafSize);');
  });
  return patchWith(ctx)(d, { wind: true });
}
