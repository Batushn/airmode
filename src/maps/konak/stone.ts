// Masonry of the square, drawn by the shader from the position inside the prefab: cut stone, marble, the mosque's courses of stone and brick, the
// paving. Joints stay sharp at 20 cm and fade to their mean colour far away. The vertex colour is the colour of the stone.
import * as THREE from 'three';
import type { PrefabContext } from '../../core/types';
import { tiltGlsl } from '../../world/prefabs/indoor/lib/cloth';
import type { Build, Surf } from '../../world/prefabs/urban/lib/build';
import { SMUDGE_PARS, SMUDGE_VERT, SMUDGE_VERT_PARS, smudgeTexture } from '../../world/prefabs/urban/lib/palette';

export type Masonry = 'ashlar' | 'marble' | 'courses' | 'pavers' | 'slabs';

/** Coordinates of a wall: along the face and up. */
const WALL = 'vec2 kh = normalize(vObjN.xz + vec2(1e-4, 0.0)), kq = abs(vObjN.y) > 0.8 ? vObjP.xz : vec2(vObjP.z * kh.x - vObjP.x * kh.y, vObjP.y);';
/** Running bond of w x h: id of the stone in kId, distance to its edge in kD, share of the pixel that is joint in kJ. */
const bond = (w: string, h: string, joint: string): string => /* glsl */ `
  vec2 kS = vec2(${w}, ${h}); float kRow = floor(kq.y / kS.y), kOff = kH(vec2(kRow, 3.7)).x; vec2 kp = vec2(kq.x + (0.5 * mod(kRow, 2.0) + 0.22 * kOff) * kS.x, kq.y), kId = floor(kp / kS), kE = kp - kId * kS, kD = min(kE, kS - kE), kPx = fwidth(kq) + 1e-6;
  vec2 kC = clamp((vec2(${joint}) - kD) / kPx + 0.5, 0.0, 1.0) * min(vec2(1.0), vec2(2.0 * ${joint}) / kPx); float kJ = max(kC.x, kC.y), kNear = 1.0 - smoothstep(0.15, 0.7, max(kPx.x / kS.x, kPx.y / kS.y)); vec3 kR = kH(kId + 11.0);`;
// The worn edge of a stone is 6 mm wide: it fades before it gets thinner than a pixel, otherwise it glitters in low sun
const TILT = 'vec2 kSl = -exp(-kD / 0.006) * sign(kE - 0.5 * kS) * 0.5 * clamp(1.6 - max(kPx.x, kPx.y) / 0.005, 0.0, 1.0) + (kR.xy - 0.5) * 0.05 + (vec2(smudge(5.1).r, smudge(4.3).r) - 0.5) * kRough; kSl *= kNear * (1.0 - kJ);';

const COLOR: Record<Masonry, string> = {
  // Honey coloured patina, darker where rain never washes, blocks of two quarries
  ashlar: /* glsl */ `${WALL}${bond('0.86', '0.41', '0.0032')} float kRough = 0.35;
    float kPat = smoothstep(0.42, 0.78, 0.5 * smudge(0.17).g + 0.3 * smudge(0.61).g + 0.28 * kR.z);
    diffuseColor.rgb *= mix(vec3(1.05, 1.03, 1.0), vec3(0.86, 0.75, 0.58), kPat * 0.85) * (0.92 + 0.13 * kR.x);
    diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.55, 0.85, smudge(0.37).b) * (1.0 - 0.5 * kPat); diffuseColor.rgb *= 0.9 + 0.2 * smudge(3.7).r;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.56, 0.48), kJ);`,
  marble: /* glsl */ `${WALL} vec2 kS = vec2(1.0), kE = vec2(0.5), kD = vec2(0.5), kPx = vec2(0.0); float kJ = 0.0, kNear = 1.0, kRough = 0.12; vec3 kR = vec3(0.5);
    vec3 kv = smudge(0.23), kw = smudge(1.13); float kVein = pow(1.0 - abs(2.0 * fract(1.7 * kv.g + 0.55 * kw.g + dot(vObjP, vec3(0.31, 0.47, 0.23))) - 1.0), 9.0);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.74, 0.77), kVein * 0.7) * (0.92 + 0.12 * kw.g); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.79, 0.66), smoothstep(0.55, 0.8, kv.g));`,
  // One course of cut stone, three of thin brick
  courses: /* glsl */ `${WALL} float kM = 0.45, kStone = 0.29, kC0 = floor(kq.y / kM), kf = kq.y - kC0 * kM; bool kBrick = kf > kStone; vec2 kS = kBrick ? vec2(0.27, (kM - kStone) / 3.0) : vec2(0.34 + 0.3 * kH(vec2(kC0, 1.0)).x, kStone);
    vec2 kp = vec2(kq.x + kH(vec2(kC0, floor((kf - kStone) / kS.y) + 9.0)).x * 0.7, kBrick ? kf - kStone : kf), kId = floor(kp / kS) + vec2(0.0, kC0 * 7.0), kE = mod(kp, kS), kD = min(kE, kS - kE), kPx = fwidth(kq) + 1e-6;
    float kw = kBrick ? 0.009 : 0.008; vec2 kC = clamp((vec2(kw) - kD) / kPx + 0.5, 0.0, 1.0) * min(vec2(1.0), vec2(2.0 * kw) / kPx); float kJ = max(kC.x, kC.y), kNear = 1.0 - smoothstep(0.1, 0.6, kPx.y / kS.y), kRough = 0.8; vec3 kR = kH(kId + 5.0);
    vec3 kSt = mix(vec3(1.0, 0.96, 0.89), vec3(0.72, 0.65, 0.56), kR.x * kR.x); if (kR.y > 0.94) kSt = vec3(0.4, 0.36, 0.34);
    vec3 kBr = mix(vec3(0.7, 0.42, 0.32), vec3(0.54, 0.31, 0.24), kR.x); diffuseColor.rgb *= mix(kSt, kBrick ? kBr : kSt, kBrick ? 1.0 : 0.0) * (0.84 + 0.3 * smudge(2.1).g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.58, 0.51, 0.42), kJ * 0.8);`,
  // The square: slabs of pink and beige stone, grey bands in a grid, dirt of a hundred thousand feet
  pavers: /* glsl */ `vec2 kq = vObjP.xz;${bond('0.62', '0.31', '0.0045')} float kRough = 0.3;
    vec2 kg = abs(mod(kq + 5.2, 10.4) - 5.2), kgp = clamp((0.42 - kg) / kPx + 0.5, 0.0, 1.0); float kBand = max(kgp.x, kgp.y);
    vec3 kc = mix(vec3(1.02, 0.95, 0.87), vec3(0.95, 0.83, 0.76), kR.x); kc = mix(kc, vec3(0.86, 0.84, 0.8), step(0.8, kR.y)); kc = mix(kc, vec3(0.56, 0.59, 0.63), kBand * 0.85);
    float kWorn = smudge(0.031).g * 0.6 + smudge(0.12).g * 0.4; diffuseColor.rgb *= kc * (0.9 + 0.17 * kR.z) * (0.78 + 0.42 * kWorn) * (0.93 + 0.14 * smudge(1.9).r);
    diffuseColor.rgb *= 1.0 - 0.14 * smoothstep(0.5, 0.85, smudge(0.21).g); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.5, kJ);`,
  // Large slabs of the promenade and the lanes
  slabs: /* glsl */ `vec2 kq = vObjP.zx;${bond('0.9', '0.45', '0.005')} float kRough = 0.5;
    diffuseColor.rgb *= mix(vec3(1.0, 0.98, 0.94), vec3(0.78, 0.77, 0.75), kR.x) * (0.8 + 0.35 * (smudge(0.05).g * 0.6 + smudge(0.21).g * 0.4)) * (0.92 + 0.16 * smudge(2.3).r); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45, kJ);`,
};
const ROUGH: Record<Masonry, [stone: number, joint: number]> = { ashlar: [0.82, 0.95], marble: [0.42, 0.42], courses: [0.88, 0.97], pavers: [0.6, 0.92], slabs: [0.7, 0.92] };

const cache = new WeakMap<PrefabContext, Map<Masonry, THREE.MeshStandardMaterial>>();
function material(ctx: PrefabContext, kind: Masonry): THREE.MeshStandardMaterial {
  let set = cache.get(ctx); if (!set) cache.set(ctx, (set = new Map()));
  let m = set.get(kind); if (m) return m;
  m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: ROUGH[kind][0], vertexColors: true }); m.name = `konak-${kind}`;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSmudge = { value: smudgeTexture() };
    sh.vertexShader = SMUDGE_VERT_PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + SMUDGE_VERT);
    sh.fragmentShader = SMUDGE_PARS + 'vec3 kH(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOR[kind]}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(clamp(roughnessFactor + 0.3 * (smudge(0.8).g - 0.5) + 0.12 * (kR.y - 0.5), 0.12, 1.0), ${ROUGH[kind][1].toFixed(2)}, kJ);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ ${TILT} ${tiltGlsl('kq', '-kSl')} }`);
  };
  m.customProgramCacheKey = () => `airmode-konak-${kind}`;
  if (ctx.patch) m = ctx.patch(m, { triplanar: false });
  set.set(kind, m); return m;
}
export function masonry(b: Build, kind: Masonry, color: string): Surf {
  const c = new THREE.Color(color);
  return { ...b.custom(`konak-${kind}`, b.dry ? new THREE.MeshStandardMaterial() : material(b.ctx, kind), 'none'), vc: true, tone: [c.r, c.g, c.b] };
}
