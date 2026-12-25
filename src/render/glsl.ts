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
  vec3 d = normalize(vec3(dir.x, max(dir.y, 0.0) * 0.6 + 0.07, dir.z));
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

/** Cascaded sun shadow. Quality comes from AM_SHADOW: 0 none, 1 four taps, 2 nine taps, 3 contact hardening. */
export const SHADOW_GLSL = /* glsl */ `
#if AM_SHADOW > 0
uniform highp sampler2DShadow amShadowMap;
#if AM_SHADOW > 2
uniform highp sampler2D amBlockerMap;
#endif
float amShadowTap(vec2 uv, float z) {
  #ifdef USE_REVERSED_DEPTH_BUFFER
    return texture(amShadowMap, vec3(uv, z));
  #else
    return texture(amShadowMap, vec3(uv, 1.0 - z));
  #endif
}
float amCascade(int c, vec3 wp, vec3 n, float slope) {
  vec2 ls = vec2(dot(amShX.xyz, wp), dot(amShY.xyz, wp));
  float texel = amShC[c].w;
  #if AM_SHADOW > 2
    float top = texture(amBlockerMap, (ls * amShC[c].x + amShC[c].yz) * amShT[c].zw + amShT[c].xy).r;
    float here = dot(amShZ.xyz, wp) * amShD[c].x + amShD[c].y;
    float gap = (top - here) / amShD[c].x;
    // Nothing between this point and the sun: most of a sunlit map ends here after one fetch.
    if (gap < texel) return 1.0;
    float radius = clamp(gap * amShMisc.y * 0.5 / texel, 0.75, 5.0);
  #else
    float radius = 1.0;
  #endif
  vec3 p = wp + n * (texel * (0.6 + radius * 0.9) * (0.35 + slope));
  ls = vec2(dot(amShX.xyz, p), dot(amShY.xyz, p));
  vec2 uv = (ls * amShC[c].x + amShC[c].yz) * amShT[c].zw + amShT[c].xy;
  float z = dot(amShZ.xyz, p) * amShD[c].x + amShD[c].y + texel * 0.6 * amShD[c].x;
  float s = 0.0;
  vec2 px = vec2(amShMisc.z, amShMisc.z) * radius;
  #if AM_SHADOW == 1
    s = amShadowTap(uv + px * vec2(-0.5, -0.5), z) + amShadowTap(uv + px * vec2(0.5, -0.5), z)
      + amShadowTap(uv + px * vec2(-0.5, 0.5), z) + amShadowTap(uv + px * vec2(0.5, 0.5), z);
    s *= 0.25;
  #elif AM_SHADOW == 2
    s = amShadowTap(uv, z) * 4.0
      + (amShadowTap(uv + vec2(px.x, 0.0), z) + amShadowTap(uv - vec2(px.x, 0.0), z) + amShadowTap(uv + vec2(0.0, px.y), z) + amShadowTap(uv - vec2(0.0, px.y), z)) * 2.0
      + amShadowTap(uv + px, z) + amShadowTap(uv - px, z) + amShadowTap(uv + vec2(px.x, -px.y), z) + amShadowTap(uv + vec2(-px.x, px.y), z);
    s *= 1.0 / 16.0;
  #else
    // Two rings and the centre. Each hardware tap already averages 2x2 texels, so the pattern stays free of noise and bands.
    s = amShadowTap(uv, z);
    s += amShadowTap(uv + px * vec2(0.5, 0.0), z) + amShadowTap(uv + px * vec2(0.1545, 0.4755), z) + amShadowTap(uv + px * vec2(-0.4045, 0.2939), z)
       + amShadowTap(uv + px * vec2(-0.4045, -0.2939), z) + amShadowTap(uv + px * vec2(0.1545, -0.4755), z);
    s += amShadowTap(uv + px * vec2(0.9511, 0.3090), z) + amShadowTap(uv + px * vec2(0.5878, 0.8090), z) + amShadowTap(uv + px * vec2(0.0, 1.0), z)
       + amShadowTap(uv + px * vec2(-0.5878, 0.8090), z) + amShadowTap(uv + px * vec2(-0.9511, 0.3090), z) + amShadowTap(uv + px * vec2(-0.9511, -0.3090), z)
       + amShadowTap(uv + px * vec2(-0.5878, -0.8090), z) + amShadowTap(uv + px * vec2(0.0, -1.0), z) + amShadowTap(uv + px * vec2(0.5878, -0.8090), z)
       + amShadowTap(uv + px * vec2(0.9511, -0.3090), z);
    s *= 1.0 / 16.0;
  #endif
  return s;
}
float amSunShadow(vec3 wp, vec3 n) {
  vec2 ls = vec2(dot(amShX.xyz, wp), dot(amShY.xyz, wp));
  int count = int(amShMisc.x);
  float ndl = clamp(dot(n, amSun.xyz), 0.0, 1.0);
  float slope = sqrt(1.0 - ndl * ndl);
  for (int i = 0; i < ${MAX_CASCADES}; i++) {
    if (i >= count) break;
    vec2 e = abs(ls * amShC[i].x + amShC[i].yz - 0.5);
    float edge = (0.485 - max(e.x, e.y)) * 24.0;
    if (edge <= 0.0) continue;
    float s = amCascade(i, wp, n, slope);
    // Cross-fade to the next cascade in a narrow frame, the last one ends in full light.
    return edge >= 1.0 ? s : mix(i == count - 1 ? 1.0 : amCascade(i + 1, wp, n, slope), s, edge);
  }
  return 1.0;
}
#else
float amSunShadow(vec3 wp, vec3 n) { return 1.0; }
#endif
`;

/** Baked irradiance volume: three slabs (R, G, B) stacked along z of one texture to save texture units. */
export const PROBE_GLSL = /* glsl */ `
uniform highp sampler3D amProbeMap;
struct AmProbe { vec4 r; vec4 g; vec4 b; float w; };
AmProbe amProbeAt(vec3 wp, vec3 n) {
  AmProbe o = AmProbe(vec4(0.0), vec4(0.0), vec4(0.0), 0.0);
  if (amPrMin.w < 0.5) return o;
  // Half a cell along the surface normal keeps the light of the other side of a wall out.
  vec3 p = (wp + n * (0.45 * amPrInv.w) - amPrMin.xyz) * amPrInv.xyz;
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
// Irradiance / pi in scene units (not exposed yet).
vec3 amProbeEval(AmProbe o, vec3 n) { vec4 b = vec4(1.0, n); return max(vec3(dot(o.r, b), dot(o.g, b), dot(o.b, b)), 0.0); }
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
