// Leaves, straw and snow, drawn by the shader in metres of the prefab: no download, no UVs, and still sharp when the camera is 20 cm away.
import * as THREE from 'three';
import type { PrefabContext } from '../../../../core/types';
import type { Build, Surf } from './build';
import { SMUDGE_PARS, SMUDGE_VERT, SMUDGE_VERT_PARS, smudgeTexture } from './palette';

/**
 * leaf: for single quads. Both faces keep the normal of the bush they grow on: a leaf lets light through, so its back is not the dark side of a
 * solid, and one quad does the work of two. foliage: the dense mass behind those quads. straw: pressed hay. snow: settled snow.
 */
export type NatureKind = 'leaf' | 'foliage' | 'straw' | 'snow';

const HELP = /* glsl */ `
vec3 natH(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
vec2 natQ() { vec3 a = abs(vObjN); return a.x > a.y && a.x > a.z ? vObjP.zy : (a.y > a.z ? vObjP.xz : vObjP.xy); }
vec3 natBump(vec3 n, vec3 p, float h) { vec3 dx = dFdx(p), dy = dFdy(p), r1 = cross(dy, n), r2 = cross(n, dx); float d = dot(dx, r1); return normalize(abs(d) * n - sign(d) * (dFdx(h) * r1 + dFdy(h) * r2)); }
vec2 natTilt = vec2(0.0); float natHeight = 0.0;
`;
/** Each body changes diffuseColor and may set natTilt (leaning leaves) or natHeight (metres of relief). */
const BODY: Record<Exclude<NatureKind, 'leaf'>, string> = {
  foliage: /* glsl */ `{
    vec2 p = natQ(); vec3 base = diffuseColor.rgb; float px = max(length(dFdx(p)), length(dFdy(p))) / 0.05, near = 1.0 - smoothstep(0.25, 0.8, px), sum = 0.0, light = 0.13;
    for (int k = 0; k < 2; k++) {
      vec2 q = p / (k == 0 ? 0.052 : 0.043) + float(k) * vec2(3.7, 9.1), c = floor(q), f = q - c; float top = -1.0, m = 0.0, shade = 0.0; vec2 lean = vec2(0.0);
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j)); vec3 h = natH(c + g + float(k) * 57.0); vec2 d = f - g - 0.1 - 0.8 * h.xy; float a = h.z * 6.2832, s = sin(a), o = cos(a); d = vec2(o * d.x + s * d.y, o * d.y - s * d.x);
        float in1 = smoothstep(0.0, 0.05 + px, 0.36 * (1.0 - abs(d.x * 1.45 + 0.1)) - abs(d.y)), order = fract(h.x * 7.3 + h.z * 3.1);
        if (in1 > 0.02 && order > top) { top = order; m = in1; shade = (0.4 + 0.75 * order) * (d.y > 0.0 ? 1.0 : 0.8) * (0.72 + 0.5 * d.x); lean = (h.xy - 0.5) * 0.9; }
      }
      light = mix(light, shade, m); natTilt = mix(natTilt, lean, m * near);
    }
    diffuseColor.rgb = base * mix(0.62 + 0.3 * (smudge(1.7).r - 0.5), light, near) * vec3(0.86 + 0.28 * smudge(0.35).g, 1.0, 1.0);
  }`,
  straw: /* glsl */ `{
    vec2 p = natQ(); float px = max(length(dFdx(p)), length(dFdy(p))) / 0.004, near = 1.0 - smoothstep(0.35, 1.3, px), v = 0.0, w = 0.0;
    for (int k = 0; k < 3; k++) {
      float a = (float(k) - 1.0) * 0.32 + 0.12 * sin(p.x * 3.0 + float(k)), s = sin(a), o = cos(a); vec2 q = vec2(o * p.x + s * p.y, o * p.y - s * p.x) / vec2(0.075, 0.0042) + float(k) * 13.0; q.x += natH(vec2(floor(q.y), float(k))).x * 9.0;
      vec3 h = natH(floor(q)); float across = 1.0 - pow(abs(fract(q.y) * 2.0 - 1.0), 3.0), on = step(0.45, h.y); v = mix(v, h.x * (0.35 + 0.65 * across), on); w = mix(w, across * h.z, on);
    }
    natHeight = 0.0016 * w * near; float big = smudge(1.3).g, fine = smudge(5.0).b;
    diffuseColor.rgb *= mix(0.62, 0.22 + 1.0 * v, near) * (0.72 + 0.5 * big) * (0.85 + 0.3 * fine);
  }`,
  snow: /* glsl */ `{
    vec3 a = smudge(0.45), b = smudge(1.9), c = smudge(9.0); natHeight = 0.016 * a.g + 0.004 * b.g + 0.0011 * c.r;
    diffuseColor.rgb *= 0.95 + 0.06 * (b.g - 0.5) + 0.05 * (c.r - 0.5);
  }`,
};
const ROUGH: Record<NatureKind, number> = { leaf: 0.68, foliage: 0.8, straw: 0.95, snow: 0.72 };
const cache = new WeakMap<PrefabContext, Map<NatureKind, THREE.MeshStandardMaterial>>();

function material(ctx: PrefabContext, kind: NatureKind): THREE.MeshStandardMaterial {
  let set = cache.get(ctx); if (!set) cache.set(ctx, (set = new Map()));
  let m = set.get(kind); if (m) return m;
  m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: ROUGH[kind], vertexColors: true, side: kind === 'leaf' ? THREE.DoubleSide : THREE.FrontSide }); m.name = kind;
  if (kind === 'leaf') m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); };
  else m.onBeforeCompile = (sh) => {
    sh.uniforms.uSmudge = { value: smudgeTexture() };
    sh.vertexShader = SMUDGE_VERT_PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + SMUDGE_VERT);
    sh.fragmentShader = SMUDGE_PARS + HELP + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + BODY[kind])
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${kind === 'foliage' ? 'normal = normalize(normal + vec3(natTilt, 0.0));' : 'normal = natBump(normal, -vViewPosition, natHeight);'}`);
  };
  m.customProgramCacheKey = () => `airmode-nature-${kind}`;
  if (ctx.patch) m = ctx.patch(m, { triplanar: false });
  set.set(kind, m); return m;
}
export function nature(b: Build, color: string, kind: NatureKind): Surf {
  const c = new THREE.Color(color);
  return { ...b.custom(`nature-${kind}`, b.dry ? new THREE.MeshStandardMaterial() : material(b.ctx, kind), 'none'), vc: true, tone: [c.r, c.g, c.b] };
}
