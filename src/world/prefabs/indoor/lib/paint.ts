// Emulsion paint on plasterboard. Photographed plaster is far too stained for a home: what a camera sees from 20 cm is an even colour, the
// orange peel of the roller and a hint of unevenness in grazing light. Colours are vertex colours, so all painted walls are one material.
import * as THREE from 'three';
import type { PrefabContext } from '../../../../core/types';
import type { Build, Surf } from '../../urban/lib/build';
import { tiltGlsl } from './cloth';
import { mulberry, SMUDGE_PARS, SMUDGE_VERT, SMUDGE_VERT_PARS, smudgeTexture } from '../../urban/lib/palette';

/** Repeat of the roller pattern in metres. */
const REPEAT = 0.32;
let peel: THREE.DataTexture | undefined;
/** Tiling normal map: xy slope of the paint film, z height for the roughness. */
function peelTexture(): THREE.DataTexture {
  if (peel) return peel;
  const S = 256, h = new Float32Array(S * S), r = mulberry(23);
  // blobs of 2 to 6 mm, as a roller leaves them
  for (let i = 0; i < 5200; i++) {
    const x = r() * S, y = r() * S, R = 1 + r() * r() * 2.6, k = (0.4 + r() * 0.6) * (r() < 0.82 ? 1 : -0.7), n = Math.ceil(R * 2.4);
    for (let j = -n; j <= n; j++) for (let q = -n; q <= n; q++) { const X = Math.floor(x) + q, Y = Math.floor(y) + j, d = ((X - x) ** 2 + (Y - y) ** 2) / (R * R); h[((Y % S + S) % S) * S + ((X % S + S) % S)] += k * Math.exp(-d); }
  }
  const d = new Uint8Array(S * S * 4), at = (x: number, y: number): number => h[((y + S) % S) * S + ((x + S) % S)]!;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const k = (y * S + x) * 4, sx = at(x - 1, y) - at(x + 1, y), sy = at(x, y - 1) - at(x, y + 1), v = (s: number): number => Math.round(255 * Math.min(1, Math.max(0, 0.5 + s * 0.3)));
    d[k] = v(sx); d[k + 1] = v(sy); d[k + 2] = Math.round(255 * Math.min(1, at(x, y) * 0.35)); d[k + 3] = 255;
  }
  peel = new THREE.DataTexture(d, S, S); peel.wrapS = peel.wrapT = THREE.RepeatWrapping; peel.magFilter = THREE.LinearFilter; peel.minFilter = THREE.LinearMipmapLinearFilter; peel.generateMipmaps = true; peel.anisotropy = 8; peel.needsUpdate = true;
  return peel;
}
const cache = new WeakMap<PrefabContext, THREE.MeshStandardMaterial>();
function material(ctx: PrefabContext): THREE.MeshStandardMaterial {
  let m = cache.get(ctx);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.74, vertexColors: true }); m.name = 'wall-paint';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSmudge = { value: smudgeTexture() }; sh.uniforms.uPeel = { value: peelTexture() };
    sh.vertexShader = SMUDGE_VERT_PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + SMUDGE_VERT);
    sh.fragmentShader = SMUDGE_PARS + 'uniform sampler2D uPeel;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 smA = smudge(0.23), smB = smudge(0.9);\ndiffuseColor.rgb *= 0.965 + 0.04 * smA.g + 0.03 * smB.g;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
      {
        vec3 a = abs(vObjN);
        vec2 q = a.x > a.y && a.x > a.z ? vObjP.zy : (a.y > a.z ? vObjP.xz : vObjP.xy);
        ${tiltGlsl('q', `(texture2D(uPeel, q * ${(1 / REPEAT).toFixed(3)}).xy - 0.5) * 0.2`)}
      }`);
  };
  m.customProgramCacheKey = () => 'airmode-paint';
  if (ctx.patch) m = ctx.patch(m, { triplanar: false });
  cache.set(ctx, m);
  return m;
}
export function painted(b: Build, color: string): Surf {
  const c = new THREE.Color(color);
  return { ...b.custom('paint', b.dry ? new THREE.MeshStandardMaterial() : material(b.ctx), 'none'), vc: true, tone: [c.r, c.g, c.b] };
}
