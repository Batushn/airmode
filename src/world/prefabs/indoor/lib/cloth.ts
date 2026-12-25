// Plain cotton for bed linen, curtains and bean bags: a fine weave that shows at 20 cm and fades with distance, soft creases, no gloss.
// Photographed weaves are all coarse upholstery; on a duvet they read as burlap. The dye is the vertex colour.
import * as THREE from 'three';
import type { PrefabContext } from '../../../../core/types';
import type { Build, Surf } from '../../urban/lib/build';
import { SMUDGE_PARS, SMUDGE_VERT, SMUDGE_VERT_PARS, smudgeTexture } from '../../urban/lib/palette';

let weave: THREE.DataTexture | undefined;
/** Plain weave of 32 threads, xy slope, z height. */
function weaveTexture(): THREE.DataTexture {
  if (weave) return weave;
  const S = 256, T = 8, h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = Math.floor(x / T), j = Math.floor(y / T), u = ((x % T) + 0.5) / T, v = ((y % T) + 0.5) / T, warp = (i + j) % 2 === 0;
    h[y * S + x] = warp ? Math.sin(Math.PI * u) * (0.55 + 0.45 * Math.sin(Math.PI * v)) : Math.sin(Math.PI * v) * (0.55 + 0.45 * Math.sin(Math.PI * u));
  }
  const d = new Uint8Array(S * S * 4), at = (x: number, y: number): number => h[((y + S) % S) * S + ((x + S) % S)]!, q = (s: number): number => Math.round(255 * Math.min(1, Math.max(0, 0.5 + s * 0.6)));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = (y * S + x) * 4; d[k] = q(at(x - 1, y) - at(x + 1, y)); d[k + 1] = q(at(x, y - 1) - at(x, y + 1)); d[k + 2] = Math.round(255 * at(x, y)); d[k + 3] = 255; }
  weave = new THREE.DataTexture(d, S, S); weave.wrapS = weave.wrapT = THREE.RepeatWrapping; weave.magFilter = THREE.LinearFilter; weave.minFilter = THREE.LinearMipmapLinearFilter; weave.generateMipmaps = true; weave.anisotropy = 8; weave.needsUpdate = true;
  return weave;
}
/** Tilts `normal` by a slope given along a 2D coordinate, with the frame from screen derivatives (no tangents needed). */
export const tiltGlsl = (coord: string, slope: string): string => /* glsl */ `{
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), q1p = cross(q1, normal), q0p = cross(normal, q0);
  vec2 s0 = dFdx(${coord}), s1 = dFdy(${coord}), sl = ${slope};
  vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
  float det = max(dot(T, T), dot(B, B));
  if (det > 0.0) normal = normalize(normal + (T * sl.x + B * sl.y) * inversesqrt(det));
}`;
const cache = new WeakMap<PrefabContext, THREE.MeshStandardMaterial>();
function material(ctx: PrefabContext): THREE.MeshStandardMaterial {
  let m = cache.get(ctx);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, vertexColors: true }); m.name = 'cotton'; m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSmudge = { value: smudgeTexture() }; sh.uniforms.uWeave = { value: weaveTexture() };
    sh.vertexShader = SMUDGE_VERT_PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + SMUDGE_VERT);
    sh.fragmentShader = SMUDGE_PARS + 'uniform sampler2D uWeave;\n' + sh.fragmentShader
      // 32 threads on 32 mm
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 wv = texture2D(uWeave, vUv * 31.25).xyz; float soft = texture2D(uSmudge, vUv * 1.7).g;\ndiffuseColor.rgb *= (0.86 + 0.2 * wv.z) * (0.96 + 0.08 * soft);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      ${tiltGlsl('vUv', '(wv.xy - 0.5) * 0.5 + (vec2(texture2D(uSmudge, vUv * 2.3).g, texture2D(uSmudge, vUv.yx * 2.3 + 0.37).g) - 0.5) * 0.3')}`);
  };
  m.customProgramCacheKey = () => 'airmode-cotton';
  if (ctx.patch) m = ctx.patch(m, { triplanar: false });
  cache.set(ctx, m);
  return m;
}
/** Dyed cotton; needs UVs in metres, which grids and cushions write. */
export function cotton(b: Build, color: string): Surf {
  const c = new THREE.Color(color);
  return { ...b.custom('cotton', b.dry ? new THREE.MeshStandardMaterial() : material(b.ctx), 'm'), vc: true, tone: [c.r, c.g, c.b] };
}
