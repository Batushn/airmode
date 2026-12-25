// GLSL shared by the material patch, the sky and the post passes.
import { FRAME_GLSL, MAX_CASCADES, MAX_LIGHTS } from './frame';

export const HDR_GLSL = /* glsl */ `
// The scene is written with highlights compressed (identity below 0.6, logarithmic above), so the MSAA resolve and bilinear
// taps average something close to what the eye sees. Without it every edge against the sky aliases.
vec3 amEncode(vec3 c) {
  float m = max(max(c.r, c.g), max(c.b, 1e-5));
  return m <= 0.6 ? c : c * ((0.6 + 0.416 * log2(min(m, 4096.0) / 0.6)) / m);
}
vec3 amDecode(vec3 c) {
  float m = max(max(c.r, c.g), max(c.b, 1e-5));
  return m <= 0.6 ? c : c * (0.6 * exp2((min(m, 6.0) - 0.6) / 0.416) / m);
}
float amLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

export const NOISE_GLSL = /* glsl */ `
float amIgn(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float amHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
`;

/** Needs FRAME_GLSL and a \`samplerCube AM_ENV\` holding the prefiltered environment. */
export const FOG_GLSL = /* glsl */ `
vec3 amEnvDir(vec3 d) { return vec3(dot(amEnv0.xyz, d), dot(amEnv1.xyz, d), dot(amEnv2.xyz, d)); }
// Optical depth between the camera and a point through haze that thins out with height.
float amOpticalDepth(vec3 v) {
  float k = amFogA.y;
  float a = amFogA.x * exp(min(-(amCam.y - amFogA.z) * k, 3.0));
  float t = clamp(k * v.y, -30.0, 30.0);
  return a * length(v) * (abs(t) > 1e-3 ? (1.0 - exp(-t)) / t : 1.0 - 0.5 * t);
}
// Radiance of infinitely thick haze in a view direction: the blurred sky just above the horizon plus the forward peak of the sun.
vec3 amHaze(vec3 dir) {
  vec3 d = normalize(vec3(dir.x, max(dir.y, 0.0) * 0.6 + 0.24, dir.z));
  vec3 c = textureLod(AM_ENV, amEnvDir(d), amFogC.x).rgb * amExpo.w;
  c = mix(c, amFogB.rgb, amFogB.w);
  float mu = max(dot(dir, amSun.xyz), 0.0);
  float g = amFogC.y;
  float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);
  return c + amSunCol.rgb * (amSun.w * hg);
}
vec3 amTransmittance(vec3 v) {
  // Short wavelengths scatter more: distant hills turn blue, not grey.
  vec3 t = exp(-amOpticalDepth(v) * mix(vec3(1.0), vec3(0.72, 1.0, 1.42), amFogC.z));
  return max(t, vec3(amFogA.w));
}
vec3 amApplyFog(vec3 c, vec3 wp) {
  vec3 v = wp - amCam.xyz;
  vec3 t = amTransmittance(v);
  return c * t + amHaze(normalize(v)) * (1.0 - t);
}
`;

const SPIRAL = Array.from({ length: 16 }, (_, i) => {
  const r = Math.sqrt((i + 0.5) / 16), a = i * 2.39996323;
  return `amShadowTap(q + k * vec2(${(r * Math.cos(a)).toFixed(4)}, ${(r * Math.sin(a)).toFixed(4)}))`;
}).join(' + ');

/** Cascaded sun shadow. Quality comes from AM_SHADOW: 0 none, 1 four taps, 2 nine taps, 3 contact hardening. */
export const SHADOW_GLSL = /* glsl */ `
#if AM_SHADOW > 0
uniform highp sampler2DShadow amShadowMap;
#if AM_SHADOW > 2
uniform highp sampler2D amBlockerMap;
#endif
float amShadowTap(vec3 p) {
  #ifdef USE_REVERSED_DEPTH_BUFFER
    return texture(amShadowMap, p);
  #else
    return texture(amShadowMap, vec3(p.xy, 1.0 - p.z));
  #endif
}
// foot: half a pixel laid out on the surface along its long side, w its length, wide: its short side. Ground seen at a flat angle has pixels
// that are metres deep, the filter grows along with them. Otherwise shadows of poles and trees break into crawling dots at a distance.
float amCascade(int c, vec3 wp, vec3 n, float slope, vec4 foot, float wide) {
  vec2 ls = vec2(dot(amShX.xyz, wp), dot(amShY.xyz, wp));
  float texel = amShC[c].w;
  float reach = min(foot.w, 0.012 / amShC[c].x);
  vec3 fw = foot.xyz * (reach / max(foot.w, 1e-5));
  vec3 ax = vec3(vec2(dot(amShX.xyz, fw), dot(amShY.xyz, fw)) * amShC[c].x * amShT[c].zw, dot(amShZ.xyz, fw) * amShD[c].x);
  // Turned a little against the pattern of the filter, so that every tap lands on a place of its own along the pixel.
  #if AM_SHADOW == 1
    const vec2 turn = vec2(1.0, 0.5);
  #elif AM_SHADOW == 2
    const vec2 turn = vec2(0.75, 0.25);
  #else
    const vec2 turn = vec2(1.0, 0.0);
  #endif
  ax *= dot(ax.xy, turn) < 0.0 ? -1.0 : 1.0;
  #if AM_SHADOW > 2
    vec2 at = (ls * amShC[c].x + amShC[c].yz) * amShT[c].zw + amShT[c].xy;
    float top = textureLod(amBlockerMap, at, 0.0).r;
    if (reach > texel * 2.0) top = max(top, max(textureLod(amBlockerMap, at + ax.xy * 0.7, 0.0).r - ax.z * 0.7, textureLod(amBlockerMap, at - ax.xy * 0.7, 0.0).r + ax.z * 0.7));
    float here = dot(amShZ.xyz, wp) * amShD[c].x + amShD[c].y;
    float gap = (top - here) / amShD[c].x;
    // Nothing between this point and the sun: most of a sunlit map ends here.
    if (gap < texel) return 1.0;
    float radius = clamp(gap * amShMisc.y * 0.5 / texel, 0.75, 5.0);
  #else
    float radius = 1.2;
  #endif
  radius = max(radius, min(0.5 + wide / texel, 4.0));
  vec3 p = wp + n * (texel * (0.6 + radius * 0.9) * (0.35 + slope) + reach * 0.02);
  ls = vec2(dot(amShX.xyz, p), dot(amShY.xyz, p));
  vec3 q = vec3((ls * amShC[c].x + amShC[c].yz) * amShT[c].zw + amShT[c].xy, dot(amShZ.xyz, p) * amShD[c].x + amShD[c].y + texel * 0.6 * amShD[c].x);
  float px = amShMisc.z * radius;
  ax *= max(1.0 - px / max(length(ax.xy), 1e-7), 0.0);
  // Unit disc -> shadow map, stretched along the pixel.
  mat2x3 k = mat2x3(vec3(px, 0.0, 0.0) + ax * turn.x, vec3(0.0, px, 0.0) + ax * turn.y);
  float s;
  #if AM_SHADOW == 1
    s = amShadowTap(q + k * vec2(-0.5, -0.5)) + amShadowTap(q + k * vec2(0.5, -0.5)) + amShadowTap(q + k * vec2(-0.5, 0.5)) + amShadowTap(q + k * vec2(0.5, 0.5));
    s *= 0.25;
  #elif AM_SHADOW == 2
    s = amShadowTap(q) * 4.0
      + (amShadowTap(q + k[0]) + amShadowTap(q - k[0]) + amShadowTap(q + k[1]) + amShadowTap(q - k[1])) * 2.0
      + amShadowTap(q + k[0] + k[1]) + amShadowTap(q - k[0] - k[1]) + amShadowTap(q + k[0] - k[1]) + amShadowTap(q - k[0] + k[1]);
    s *= 1.0 / 16.0;
  #else
    // Seen from any side the taps of a spiral line up evenly, rings would show as steps in wide penumbras. Each hardware tap already averages
    // 2x2 texels, so the pattern stays free of noise.
    s = ${SPIRAL};
    s *= 1.0 / 16.0;
  #endif
  return s;
}
float amCascades(vec3 wp, vec3 n) {
  vec2 ls = vec2(dot(amShX.xyz, wp), dot(amShY.xyz, wp));
  int count = int(amShMisc.x);
  float ndl = clamp(dot(n, amSun.xyz), 0.0, 1.0);
  float slope = sqrt(1.0 - ndl * ndl);
  vec3 v = wp - amCam.xyz;
  float d = max(length(v), 1e-4), nv = dot(n, v) / d, wide = amShMisc.w * d;
  vec4 foot;
  foot.xyz = (v / d - n * nv) * (wide / max(abs(nv), 0.01));
  foot.w = length(foot.xyz);
  for (int i = 0; i < ${MAX_CASCADES}; i++) {
    if (i >= count) break;
    vec2 e = abs(ls * amShC[i].x + amShC[i].yz - 0.5);
    float edge = (0.485 - max(e.x, e.y)) * 24.0;
    if (edge <= 0.0) continue;
    float s = amCascade(i, wp, n, slope, foot, wide);
    // Cross-fade to the next cascade in a narrow frame, the last one ends in full light.
    return edge >= 1.0 ? s : mix(i == count - 1 ? 1.0 : amCascade(i + 1, wp, n, slope, foot, wide), s, edge);
  }
  return 1.0;
}
#else
float amCascades(vec3 wp, vec3 n) { return 1.0; }
#endif
// Floodlights that stand in for the sun light only their stadium, see EnvDef.floodlight.
float amSunShadow(vec3 wp, vec3 n) {
  float reach = amPrDim.w > 0.0 ? 1.0 - smoothstep(0.8, 1.0, length(wp.xz) * amPrDim.w) : 1.0;
  return reach > 0.0 ? reach * amCascades(wp, n) : 0.0;
}
`;

/** Baked irradiance volume: three slabs (R, G, B) stacked along z of one texture to save texture units. */
export const PROBE_GLSL = /* glsl */ `
uniform highp sampler3D amProbeMap;
struct AmProbe { vec4 r; vec4 g; vec4 b; float w; };
AmProbe amProbeAt(vec3 wp, vec3 n) {
  AmProbe o = AmProbe(vec4(0.0), vec4(0.0), vec4(0.0), 0.0);
  if (amPrMin.w < 0.5) return o;
  // A step along the surface normal and towards the camera, which is on the right side of the wall, keeps the light of the other side out.
  vec3 p = (wp + (n * 0.45 + normalize(amCam.xyz - wp) * 0.3) * amPrInv.w - amPrMin.xyz) * amPrInv.xyz;
  // Full strength up to the last sample, then one cell to fade: walls that close a tightly fitted volume keep the baked light.
  vec3 e = (0.5 - abs(p - 0.5)) * amPrDim.xyz;
  o.w = clamp(1.0 + min(min(e.x, e.y), e.z), 0.0, 1.0);
  if (o.w <= 0.0) return o;
  p = clamp(p, 0.0, 1.0);
  vec3 uvw = (p * (amPrDim.xyz - 1.0) + 0.5) / amPrDim.xyz;
  float slab = 1.0 / 3.0;
  uvw.z = clamp(uvw.z, 0.5 / amPrDim.z, 1.0 - 0.5 / amPrDim.z) * slab;
  o.r = texture(amProbeMap, uvw);
  o.g = texture(amProbeMap, uvw + vec3(0.0, 0.0, slab));
  o.b = texture(amProbeMap, uvw + vec3(0.0, 0.0, 2.0 * slab));
  return o;
}
// Irradiance / pi in scene units (not exposed yet). The plain sum L0 + dot(L1, n) turns negative next to a patch of sunlight, which leaves black
// stains on the wall around it. This curve has the same mean and the same direction and stays above zero (after Geomerics, 2010).
vec3 amProbeEval(AmProbe o, vec3 n) {
  vec3 l0 = max(vec3(o.r.x, o.g.x, o.b.x), 0.0), len = vec3(length(o.r.yzw), length(o.g.yzw), length(o.b.yzw));
  vec3 k = min(len * 0.5 / max(l0, 1e-6), 1.0);
  vec3 q = clamp(0.5 + 0.5 * vec3(dot(o.r.yzw, n), dot(o.g.yzw, n), dot(o.b.yzw, n)) / max(len, 1e-6), 0.0, 1.0);
  return l0 * ((1.0 - k) / (1.0 + k) + 4.0 * k * pow(q, 1.0 + 2.0 * k));
}
`;

export const LIGHT_LOOP_GLSL = /* glsl */ `
for (int i = 0; i < ${MAX_LIGHTS}; i++) {
  if (float(i) >= amMisc.x) break;
  vec3 lv = amLightP[i].xyz - vAmPos;
  float d2 = dot(lv, lv);
  float win = clamp(1.0 - d2 * amLightP[i].w * d2 * amLightP[i].w, 0.0, 1.0);
  if (win <= 0.0) continue;
  vec3 ld = lv * inversesqrt(d2);
  float at = win * win / max(d2, 0.0025);
  if (amLightC[i].w > -1.5) { float q = clamp((dot(-ld, amLightD[i].xyz) - amLightC[i].w) * amLightD[i].w, 0.0, 1.0); at *= q * q; }
  if (at <= 0.0) continue;
  directLight.color = amLightC[i].rgb * at;
  directLight.direction = mat3(viewMatrix) * ld;
  directLight.visible = true;
  RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
}
`;

export { FRAME_GLSL };
