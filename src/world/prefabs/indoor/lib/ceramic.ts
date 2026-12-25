// Glazed wall tiles. The joints come from the shader, so they stay sharp at 20 cm and fade to their mean colour far away; every tile sits
// a little out of true, which is what breaks up the reflection on a real tiled wall. The glaze colour is the vertex colour.
import * as THREE from 'three';
import type { PrefabContext } from '../../../../core/types';
import type { Build, Surf } from '../../urban/lib/build';
import { tiltGlsl } from './cloth';
import { SMUDGE_PARS, SMUDGE_VERT, SMUDGE_VERT_PARS, smudgeTexture } from '../../urban/lib/palette';

/** `block` is painted concrete masonry: same grid, no glaze, paint in the joints. */
export type TileKind = 'square' | 'metro' | 'mosaic' | 'slab' | 'block';
/** Width, height and shift of every second row, half width of the joint, radius of the edge, roughness; metres. */
const SIZE: Record<TileKind, [number, number, number, number, number, number]> = { square: [0.15, 0.15, 0, 0.0014, 0.0022, 0.14], metro: [0.2, 0.1, 0.1, 0.0014, 0.0022, 0.14], mosaic: [0.05, 0.05, 0, 0.0012, 0.0018, 0.14], slab: [0.6, 0.3, 0.3, 0.0016, 0.0014, 0.3], block: [0.4, 0.2, 0.2, 0.004, 0.006, 0.62] };
const cache = new WeakMap<PrefabContext, Map<TileKind, THREE.MeshStandardMaterial>>();

function material(ctx: PrefabContext, kind: TileKind): THREE.MeshStandardMaterial {
  let set = cache.get(ctx);
  if (!set) cache.set(ctx, (set = new Map()));
  let m = set.get(kind);
  if (m) return m;
  const [w, h, shift, joint, edge, rough] = SIZE[kind], block = kind === 'block';
  m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: rough, vertexColors: true }); m.name = `tiles-${kind}`; m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSmudge = { value: smudgeTexture() };
    sh.vertexShader = SMUDGE_VERT_PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + SMUDGE_VERT);
    sh.fragmentShader = SMUDGE_PARS + sh.fragmentShader
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      const vec2 TILE = vec2(${w.toFixed(4)}, ${h.toFixed(4)});
      vec2 tq = vUv; float tRow = floor(tq.y / TILE.y); tq.x += mod(tRow, 2.0) * ${shift.toFixed(4)};
      vec2 tId = floor(tq / TILE), tE = tq - tId * TILE, tD = min(tE, TILE - tE), tPx = fwidth(vUv) + 1e-6;
      // coverage of the joint inside this pixel, exact for a box filter, so distant walls neither shimmer nor turn white
      vec2 tC = clamp((${joint.toFixed(4)} - tD) / tPx + 0.5, 0.0, 1.0) * min(vec2(1.0), vec2(${(joint * 2).toFixed(4)}) / tPx);
      float tJoint = max(tC.x, tC.y), tNear = 1.0 - smoothstep(0.25, 0.9, max(tPx.x / TILE.x, tPx.y / TILE.y) * 3.0);
      vec3 tR = fract(sin(vec3(dot(tId, vec2(127.1, 311.7)), dot(tId, vec2(269.5, 183.3)), dot(tId, vec2(419.2, 371.9)))) * 43758.5453);
      vec3 smA = smudge(0.7), smB = smudge(3.1);
      diffuseColor.rgb *= 0.95 + 0.05 * tR.z + 0.03 * (smA.g - 0.5);
      diffuseColor.rgb = mix(diffuseColor.rgb, ${block ? 'diffuseColor.rgb * 0.72' : 'vec3(0.50, 0.48, 0.44) * (0.85 + 0.3 * smA.g)'}, tJoint);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(clamp(roughnessFactor + 0.16 * (smA.g - 0.45) + 0.05 * (smB.r - 0.5), 0.05, 1.0), 0.92, tJoint);')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
      {
        // pillowed edge of the glaze, the tilt of the tile and slow waves in it
        vec2 k = exp(-tD / ${edge.toFixed(4)}) * sign(tE - 0.5 * TILE), s = -k * ${block ? '0.7' : '0.34'} + (tR.xy - 0.5) * 0.017 + ${block ? '(vec2(smudge(9.0).r, smudge(7.7).r) - 0.5) * 0.35' : '(vec2(smA.g, smudge(0.83).g) - 0.5) * 0.02'};
        s *= tNear * (1.0 - tJoint);
        ${tiltGlsl('vUv', '-s')}
      }`);
  };
  m.customProgramCacheKey = () => `airmode-tiles-${kind}`;
  if (ctx.patch) m = ctx.patch(m, { triplanar: false });
  set.set(kind, m);
  return m;
}
/** Glazed tiles in a colour; needs UVs in metres (walls, planes and boxes write them). */
export function ceramic(b: Build, color: string, kind: TileKind = 'square'): Surf {
  const c = new THREE.Color(color);
  return { ...b.custom(`tiles-${kind}`, b.dry ? new THREE.MeshStandardMaterial() : material(b.ctx, kind), 'm'), vc: true, tone: [c.r, c.g, c.b] };
}
