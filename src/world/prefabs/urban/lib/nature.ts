// Leaves, soil, straw and snow, drawn by the shader: no download, and still sharp when the camera is 20 cm away.
import * as THREE from 'three';
import type { PrefabContext } from '../../../../core/types';
import type { Build, Surf } from './build';
import { SMUDGE_PARS, SMUDGE_VERT, SMUDGE_VERT_PARS, smudgeTexture } from './palette';

/**
 * leaf: for single quads, see `leafUv`: the outline, the veins and the lobes are cut by the shader, so a leaf costs two triangles. Both faces keep
 * the normal of the bush they grow on: a leaf lets light through, so its back is not the dark side of a solid. foliage: the dense mass behind
 * those quads. straw: pressed hay. snow: settled snow. soil: crumbly garden earth.
 */
export type NatureKind = 'leaf' | 'foliage' | 'straw' | 'snow' | 'soil';
export type LeafShape = 'ovate' | 'round' | 'pinnate' | 'floret' | 'monstera' | 'heart';
const SHAPES: LeafShape[] = ['ovate', 'round', 'pinnate', 'floret', 'monstera', 'heart'];
/** UVs of a leaf quad: foot left, foot right, tip right, tip left. The number of the shape travels in u, so all leaves share one material. */
export function leafUv(shape: LeafShape, v0 = 0, v1 = 1): number[] { const u = SHAPES.indexOf(shape) * 2; return [u, v0, u + 1, v0, u + 1, v1, u, v1]; }

const HELP = /* glsl */ `
vec3 natH(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
vec2 natQ() { vec3 a = abs(vObjN); return a.x > a.y && a.x > a.z ? vObjP.zy : (a.y > a.z ? vObjP.xz : vObjP.xy); }
/** dh: change of the height from pixel to pixel. */
vec3 natBump(vec3 n, vec3 p, vec2 dh) { vec3 dx = dFdx(p), dy = dFdy(p), r1 = cross(dy, n), r2 = cross(n, dx); float d = dot(dx, r1); return normalize(abs(d) * n - sign(d) * (dh.x * r1 + dh.y * r2)); }
vec2 natTilt = vec2(0.0), natSlope = vec2(0.0); float natHeight = 0.0;
`;
const LEAF = /* glsl */ `
varying vec2 vLeaf;
float leafVein = 0.0, leafTone = 1.0, leafEye = 0.0;
float leafWave(float x) { return 1.0 - smoothstep(0.0, 0.14, abs(fract(x) - 0.5)); }
/** Positive inside the outline. p.x runs from -1 to 1 across the quad, p.y from the foot to the tip. */
float leafShape(float kind, vec2 p) {
  float ax = abs(p.x), y = clamp(p.y, 0.0, 1.0);
  if (kind < 0.5) {
    leafVein = max(1.0 - smoothstep(0.02, 0.09, ax), 0.5 * leafWave(y * 7.0 - ax * 1.3));
    return 0.97 * pow(sin(3.1415 * pow(y, 0.78)), 0.8) - ax;
  }
  if (kind < 1.5) {
    vec2 q = vec2(p.x, y * 2.0 - 1.0); float r = length(q), a = atan(q.x, -q.y);
    leafVein = 0.7 * (1.0 - smoothstep(0.0, 0.16, abs(sin(a * 3.5)) * r)); leafTone = 1.0 - 0.28 * exp(-pow((r - 0.55) / 0.13, 2.0));
    return (0.95 - 0.08 * abs(sin(a * 5.0))) * mix(0.2, 1.0, smoothstep(0.0, 0.32, abs(a))) - r;
  }
  if (kind < 2.5) {
    vec2 P = vec2(ax * 0.4, y); float d = 0.011 - P.x - step(0.8, y);
    for (int i = 0; i < 5; i++) {
      bool end = i == 4; float fi = float(i), len = end ? 0.33 : 0.37 - 0.05 * fi; vec2 dir = end ? vec2(0.0, 1.0) : vec2(0.876, 0.482), q = P - vec2(0.0, end ? 0.67 : 0.14 + 0.165 * fi);
      float t = dot(q, dir) / len, c = abs(dot(q, vec2(-dir.y, dir.x))) / len;
      if (t > 0.0 && t < 1.0) { float w = 0.31 * pow(sin(3.1415 * pow(t, 0.66)), 0.75) * (0.86 + 0.2 * abs(sin(t * 11.0))) - c; if (w > d) { d = w; leafVein = 1.0 - smoothstep(0.0, 0.035, c); } }
    }
    return d;
  }
  if (kind < 3.5) {
    vec2 q = vec2(p.x, y * 2.0 - 1.0); float r = length(q), a = atan(q.x, q.y);
    leafTone = 0.72 + 0.4 * r; leafEye = 1.0 - smoothstep(0.1, 0.17, r);
    return 0.97 * (0.5 + 0.5 * pow(abs(cos(a * 2.5)), 0.55)) - r;
  }
  if (kind < 4.5) {
    float hw = 0.98 * pow(sin(3.1415 * pow(y, 0.6)), 0.62), k = y * 5.5 - ax * 1.5, f = abs(fract(k) - 0.5), rel = ax / max(hw, 0.01), row = step(0.06, y) * step(y - ax * 0.27, 0.86);
    leafVein = max(1.0 - smoothstep(0.01, 0.045, ax), 0.45 * smoothstep(0.42, 0.5, f)); leafTone = 0.9 + 0.12 * f;
    float hole = length(vec2((ax - 0.2) / 0.09, (fract(k) - 0.5) / 0.17)) - 1.0;
    return min(min(hw - ax, mix(1.0, f - 0.2 * smoothstep(0.36, 0.6, rel), row)), mix(1.0, hole, row));
  }
  leafVein = max(1.0 - smoothstep(0.02, 0.08, ax), 0.3 * leafWave(y * 5.0 - ax * 1.8));
  return 0.97 * pow(sin(3.1415 * pow(y, 0.52)), 0.75) - ax;
}
`;
/** Each body changes diffuseColor and may set natTilt (leaning leaves), natHeight (metres of relief) or natSlope (its change per pixel). */
const BODY: Record<NatureKind, string> = {
  leaf: /* glsl */ `{
    float kind = floor(vLeaf.x * 0.5 + 0.0001); vec2 p = vec2((vLeaf.x - 2.0 * kind) * 2.0 - 1.0, vLeaf.y); if (leafShape(kind, p) < 0.0) discard;
    diffuseColor.rgb *= leafTone * (p.x > 0.0 ? 1.04 : 0.94); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + 0.012, 0.5 * leafVein); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.3, 0.05), leafEye);
    if (!gl_FrontFacing) diffuseColor.rgb *= vec3(1.12, 1.08, 0.95);
  }`,
  foliage: /* glsl */ `{
    vec2 p = natQ(); vec3 base = diffuseColor.rgb; float px = max(length(dFdx(p)), length(dFdy(p))) / 0.05, near = 1.0 - smoothstep(0.25, 0.8, px), light = 0.13;
    for (int k = 0; k < 2; k++) {
      vec2 q = p / (k == 0 ? 0.052 : 0.043) + float(k) * vec2(3.7, 9.1), c = floor(q), f = q - c; float top = -1.0, m = 0.0, shade = 0.0; vec2 lean = vec2(0.0);
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j)); vec3 h = natH(c + g + float(k) * 57.0); vec2 d = f - g - 0.1 - 0.8 * h.xy; float a = h.z * 6.2832, s = sin(a), o = cos(a); d = vec2(o * d.x + s * d.y, o * d.y - s * d.x);
        float in1 = smoothstep(0.0, 0.05 + px, 0.36 * (1.0 - abs(d.x * 1.45 + 0.1)) - abs(d.y)), order = fract(h.x * 7.3 + h.z * 3.1);
        if (in1 > 0.02 && order > top) { top = order; m = in1; shade = (0.4 + 0.75 * order) * (d.y > 0.0 ? 1.0 : 0.8) * (0.72 + 0.5 * d.x); lean = (h.xy - 0.5) * 0.9; }
      }
      light = mix(light, shade, m); natTilt = mix(natTilt, lean, m * near);
    }
    diffuseColor.rgb = base * mix(0.5 + 0.3 * (smudge(1.7).r - 0.5), light, near) * vec3(0.86 + 0.28 * smudge(0.35).g, 1.0, 1.0);
  }`,
  straw: /* glsl */ `{
    vec2 p = natQ(); float px = length(vec2(dFdx(p.y), dFdy(p.y))) / 0.0045, near = 1.0 - smoothstep(0.4, 1.7, px), v = 0.3, w = 0.0, hue = 0.4;
    for (int k = 0; k < 4; k++) {
      float n = float(k), a = (n - 1.5) * 0.2 + 0.16 * sin(p.x * 2.1 + n * 2.4), s = sin(a), o = cos(a); vec2 q = vec2(o * p.x + s * p.y, o * p.y - s * p.x) / vec2(0.1 + 0.02 * n, 0.0045 + 0.0006 * n) + n * 13.0; float row = floor(q.y); q.x += natH(vec2(row, n)).x * 9.0;
      vec3 h = natH(vec2(floor(q.x), row) + n * 31.0); float along = fract(q.x), across = 1.0 - pow(abs(fract(q.y) * 2.0 - 1.0), 2.5), on = step(0.5, h.y) * smoothstep(0.0, 0.3, across) * smoothstep(0.0, 0.03, along) * smoothstep(1.0, 0.97, along);
      v = mix(v, (0.55 + 0.5 * h.x) * (0.55 + 0.45 * across), on); w = mix(w, across * (0.4 + 0.6 * h.x), on); hue = mix(hue, h.z, on);
    }
    natHeight = 0.0014 * w * near; float big = smudge(1.3).g, fine = smudge(5.0).b, lump = smudge(0.5).b;
    diffuseColor.rgb *= mix(0.62, 0.24 + 0.85 * v, near) * mix(vec3(1.05, 0.96, 0.8), vec3(0.95, 1.0, 0.92), hue) * (0.62 + 0.4 * big + 0.28 * lump) * (0.82 + 0.36 * fine);
  }`,
  snow: /* glsl */ `{
    vec3 a = smudge(0.45), b = smudge(1.9), c = smudge(9.0); natHeight = 0.016 * a.g + 0.004 * b.g + 0.0011 * c.r;
    diffuseColor.rgb *= 0.95 + 0.06 * (b.g - 0.5) + 0.05 * (c.r - 0.5);
  }`,
  soil: /* glsl */ `{
    // The slope is computed, not taken from screen derivatives of the height: those are the same for 2 x 2 pixels and crumbs this small turn into blocks.
    vec2 p = natQ(), dx = dFdx(p), dy = dFdy(p), slope = vec2(0.0); float px = max(length(dx), length(dy)), deep = 1.0, speck = 0.0; vec3 a = smudge(1.1), g = smudge(7.0); p += 0.02 * (vec2(a.g, smudge(1.7).r) - 0.5);
    for (int k = 0; k < 3; k++) {
      float size = k == 0 ? 0.061 : k == 1 ? 0.023 : 0.0095, fade = 1.0 - smoothstep(0.12, 0.45, px / size), tone = 0.74, high = 0.0; vec2 q = p / size + float(k) * 5.3, c = floor(q), f = q - c, lean = vec2(0.0);
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 o = vec2(float(i), float(j)); vec3 h = natH(c + o + float(k) * 41.0); float r = 0.14 + 0.72 * h.z * h.z; vec2 s = vec2(1.0, 0.75 + 0.5 * h.x), e = (f - o - h.xy) * s / r; float up = r * (1.0 - dot(e, e));
        if (up > high) { high = up; lean = -2.0 * e * s; tone = 0.72 + 0.5 * h.y; if (k == 2) speck = step(0.99, h.x) * step(dot(e, e), 0.36) * fade; }
      }
      slope += 0.42 * lean * fade; deep *= mix(1.0, tone, fade * 0.75);
    }
    natSlope = vec2(dot(slope, dx), dot(slope, dy));
    diffuseColor.rgb *= deep * (0.72 + 0.6 * a.g) * (0.8 + 0.4 * g.r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.4, 0.36), speck);
  }`,
};
const ROUGH: Record<NatureKind, number> = { leaf: 0.6, foliage: 0.8, straw: 0.95, snow: 0.72, soil: 0.97 };
const cache = new WeakMap<PrefabContext, Map<NatureKind, THREE.MeshStandardMaterial>>();

function material(ctx: PrefabContext, kind: NatureKind): THREE.MeshStandardMaterial {
  let set = cache.get(ctx); if (!set) cache.set(ctx, (set = new Map()));
  let m = set.get(kind); if (m) return m;
  m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: ROUGH[kind], vertexColors: true, side: kind === 'leaf' ? THREE.DoubleSide : THREE.FrontSide }); m.name = kind;
  if (kind === 'leaf') m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec2 vLeaf;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = uv;');
    sh.fragmentShader = LEAF + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + BODY.leaf)
      // seen from behind, a leaf shows the light of the side it is seen from
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0') + '\n{ vec3 lv = normalize(vViewPosition); float lf = dot(normal, lv); if (lf < 0.0) normal = normalize(normal - 1.9 * lf * lv); }');
  };
  else m.onBeforeCompile = (sh) => {
    sh.uniforms.uSmudge = { value: smudgeTexture() };
    sh.vertexShader = SMUDGE_VERT_PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + SMUDGE_VERT);
    sh.fragmentShader = SMUDGE_PARS + HELP + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + BODY[kind])
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${kind === 'foliage' ? 'normal = normalize(normal + vec3(natTilt, 0.0));' : 'normal = natBump(normal, -vViewPosition, natSlope + vec2(dFdx(natHeight), dFdy(natHeight)));'}`);
  };
  m.customProgramCacheKey = () => `airmode-nature-${kind}`;
  if (ctx.patch) m = ctx.patch(m, { triplanar: false });
  set.set(kind, m); return m;
}
export function nature(b: Build, color: string, kind: NatureKind): Surf {
  const c = new THREE.Color(color), leaf = kind === 'leaf';
  return { ...b.custom(`nature-${kind}`, b.dry ? new THREE.MeshStandardMaterial() : material(b.ctx, kind), leaf ? 'rect' : 'none'), ...(leaf ? { rect: [0, 0, 1, 1] as [number, number, number, number] } : {}), vc: true, tone: [c.r, c.g, c.b] };
}
/** One leaf that grows along +z from the origin with its face up; `bend` radians downwards over its length. */
export function blade(b: Build, s: Surf, shape: LeafShape, w: number, l: number, o: { bend?: number; seg?: number; tone?: number } = {}): void {
  const n = o.seg ?? 1, bend = o.bend ?? 0, u = SHAPES.indexOf(shape) * 2, P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = []; let y = 0, z = 0;
  for (let i = 0; i <= n; i++) {
    const a = -bend * ((i + 0.25) / (n + 0.25)), c = Math.cos(a), q = Math.sin(a); for (const g of [-1, 1]) { P.push((g * w) / 2, y, z); N.push(g * 0.28, c, -q); U.push(u + (g + 1) / 2, i / n); }
    if (i < n) { const m = i * 2; I.push(m, m + 2, m + 1, m + 1, m + 2, m + 3); const d = -bend * ((i + 0.75) / (n + 0.25)); y += (Math.sin(d) * l) / n; z += (Math.cos(d) * l) / n; }
  }
  b.mesh(s, P, N, I, U, o.tone ?? 1);
}
