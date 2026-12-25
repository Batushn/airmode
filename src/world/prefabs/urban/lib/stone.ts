// Polished terrazzo and granite: stone chips in a binder, drawn by the shader from cell noise, so a chip has a sharp edge 20 cm away and the
// floor fades to its mean colour in the distance. Colour of the binder is the vertex colour. Needs UVs in metres.
import * as THREE from 'three';
import type { PrefabContext } from '../../../../core/types';
import type { Build, Surf } from './build';
import { SMUDGE_PARS, SMUDGE_VERT, SMUDGE_VERT_PARS, smudgeTexture } from './palette';

/** floor: chips up to 14 mm in slabs of 60 cm; granite: dense dark and light grains; quartz: fine grains for worktops. */
export type StoneKind = 'floor' | 'granite' | 'quartz';
interface Mix { cells: [number, number]; fill: [number, number]; chips: [string, string, string]; slab: number; rough: number }
const MIX: Record<StoneKind, Mix> = {
  floor: { cells: [0.017, 0.006], fill: [0.62, 0.5], chips: ['#8d857a', '#5c5a58', '#b98f6e'], slab: 0.6, rough: 0.24 },
  granite: { cells: [0.009, 0.004], fill: [0.75, 0.7], chips: ['#5b5a5a', '#2f2f31', '#a7a29b'], slab: 0, rough: 0.5 },
  quartz: { cells: [0.005, 0.0022], fill: [0.5, 0.45], chips: ['#b9b3a8', '#8f8a82', '#ffffff'], slab: 0, rough: 0.22 },
};
const cache = new WeakMap<PrefabContext, Map<StoneKind, THREE.MeshStandardMaterial>>(), rgb = (c: string): string => { const q = new THREE.Color(c); return `vec3(${q.r.toFixed(4)}, ${q.g.toFixed(4)}, ${q.b.toFixed(4)})`; };

function material(ctx: PrefabContext, kind: StoneKind): THREE.MeshStandardMaterial {
  let set = cache.get(ctx); if (!set) cache.set(ctx, (set = new Map()));
  let m = set.get(kind); if (m) return m;
  const x = MIX[kind], layer = (i: 0 | 1): string => /* glsl */ `{
        // nearest and second nearest seed: the border between two cells is the edge of a chip
        vec2 q = vUv / ${x.cells[i].toFixed(4)}, c = floor(q), f = q - c; float a = 9.0, b = 9.0; vec2 id = c;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), o = stH(c + g).xy, d = g + 0.15 + 0.7 * o - f; float e = dot(d, d); if (e < a) { b = a; a = e; id = c + g; } else b = min(b, e); }
        vec3 h = stH(id + 17.0); float px = max(fwidth(q.x), fwidth(q.y)), near = 1.0 - smoothstep(0.35, 1.1, px), edge = sqrt(b) - sqrt(a), on = step(h.z, ${x.fill[i].toFixed(2)}) * smoothstep(0.05, 0.05 + max(px, 0.06), edge);
        vec3 chip = h.x < 0.45 ? ${rgb(x.chips[0])} : h.x < 0.75 ? ${rgb(x.chips[1])} : ${rgb(x.chips[2])}, mean = (${rgb(x.chips[0])} * 0.45 + ${rgb(x.chips[1])} * 0.3 + ${rgb(x.chips[2])} * 0.25);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(mean, chip * (0.8 + 0.4 * h.y), near), mix(${(x.fill[i] * 0.62).toFixed(3)}, on, near));
      }`;
  m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: x.rough, vertexColors: true }); m.name = `stone-${kind}`; m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSmudge = { value: smudgeTexture() };
    sh.vertexShader = SMUDGE_VERT_PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + SMUDGE_VERT);
    sh.fragmentShader = SMUDGE_PARS + 'vec3 stH(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }\n' + sh.fragmentShader
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      ${layer(1)}${layer(0)}
      vec3 smA = smudge(0.6), smB = smudge(2.7); diffuseColor.rgb *= 0.95 + 0.1 * (smA.g - 0.5);
      ${x.slab ? `vec2 sE = mod(vUv, ${x.slab.toFixed(2)}), sD = min(sE, ${x.slab.toFixed(2)} - sE), sP = fwidth(vUv) + 1e-6, sC = clamp((0.0012 - sD) / sP + 0.5, 0.0, 1.0) * min(vec2(1.0), vec2(0.0024) / sP); float slab = max(sC.x, sC.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.15, 0.14), slab);` : 'const float slab = 0.0;'}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(clamp(roughnessFactor + 0.22 * (smA.g - 0.45) + 0.06 * (smB.r - 0.5), 0.06, 1.0), 0.9, slab);');
  };
  m.customProgramCacheKey = () => `airmode-stone-${kind}`;
  if (ctx.patch) m = ctx.patch(m, { triplanar: false });
  set.set(kind, m); return m;
}
export function stone(b: Build, color: string, kind: StoneKind): Surf {
  const c = new THREE.Color(color);
  return { ...b.custom(`stone-${kind}`, b.dry ? new THREE.MeshStandardMaterial() : material(b.ctx, kind), 'm'), vc: true, tone: [c.r, c.g, c.b] };
}
