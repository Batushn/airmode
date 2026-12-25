// GLSL of the water. Runs as a custom shader through Engine.materials.patch, which adds the frame data, haze and the encoding of highlights.
// Output is premultiplied: reflection and scattered light in rgb, coverage of the ground below in alpha.
import { FAR_ORDER } from '../terrain/shader';

const SWELL = /* glsl */ `
// Long waves of the open sea: direction, wavelength, share of the height. Normals and vertices evaluate the same sum.
const vec4 SWELL[6] = vec4[6](vec4(0.94, 0.34, 61.0, 0.34), vec4(0.99, -0.12, 37.0, 0.26), vec4(0.77, 0.64, 23.0, 0.15), vec4(0.83, -0.56, 14.3, 0.10), vec4(0.98, 0.20, 9.1, 0.075), vec4(0.58, 0.81, 6.1, 0.05));
vec2 watTurn(vec2 d) { return vec2(d.x * watB.x - d.y * watB.y, d.x * watB.y + d.y * watB.x); }
`;

export const VERTEX = /* glsl */ `
uniform vec4 watA; uniform vec4 watB; uniform vec4 watFlow; uniform vec4 terGeo; uniform vec4 terWide;
uniform highp sampler2D watIn; uniform highp sampler2D watOut;
varying highp vec3 vWat; // flat position xz, swell height
${SWELL}
void main() {
  #ifdef WAT_PLATE
    vec4 p = modelMatrix * vec4(position, 1.0);
    vWat = vec3(p.xz, 0.0);
  #else
    vec4 p = modelMatrix * vec4(position.x, 0.0, position.z, 1.0);
    vWat = vec3(p.xz, 0.0);
  #endif
  p.y = watA.x;
  #ifdef WAT_SEA
  {
    float cell = position.y * 1.6;
    float bed = -20.0;
    #ifdef WAT_GROUND
      vec2 o = abs(p.xz) - terGeo.w;
      bed = max(o.x, o.y) < 0.0 ? textureLod(watIn, p.xz / terGeo.y + 0.5, 0.0).r : textureLod(watOut, p.xz / terWide.x + 0.5, 0.0).r;
    #endif
    float open = smoothstep(0.0, 9.0, -bed), sum = 0.0; vec2 push = vec2(0.0);
    for (int i = 0; i < 6; i++) {
      float len = SWELL[i].z, k = 6.2832 / len;
      float keep = 1.0 - smoothstep(0.18, 0.5, cell / len);
      if (keep <= 0.0) continue;
      vec2 d = watTurn(SWELL[i].xy);
      float ph = k * dot(d, p.xz) - sqrt(9.81 * k) * watFlow.w;
      float a = SWELL[i].w * watA.z * keep * mix(0.12, 1.0, open);
      sum += a * cos(ph); push -= d * a * sin(ph) * 0.8;
    }
    p.y += sum; p.xz += push; vWat.z = sum;
    // the edge of the water breathes on the beach
    p.y += (1.0 - open) * watA.z * 0.16 * sin(watFlow.w * 0.62 + 0.03 * (p.x + p.z));
  }
  #endif
  gl_Position = projectionMatrix * viewMatrix * p;
  ${FAR_ORDER}
}
`;

/** Need what the material patch declares in front of main(). */
export const FUNCTIONS = /* glsl */ `
vec3 watSky(vec3 d, float rough) {
  float top = log2(float(textureSize(amEnvMap, 0).x));
  return textureLod(amEnvMap, amEnvDir(d), top * rough * (2.0 - rough)).rgb * amExpo.w;
}
// Ground relative to the water level: the playable square, and the wide map joined to its border as in the terrain shader
float watBed(highp vec2 q) {
  #ifdef WAT_GROUND
    vec2 c = clamp(q, -terGeo.w, terGeo.w), s = vec2((terGeo.z - 1.0) / terGeo.z, 0.5 / terGeo.z), w = vec2((terWide.y - 1.0) / terWide.y, 0.5 / terWide.y);
    float od = length(q - c), a = textureLod(watIn, (c / terGeo.y + 0.5) * s.x + s.y, 0.0).r;
    if (od <= 0.0) return a;
    float o = textureLod(watOut, (1.0 - abs(mod(q / terWide.x + 0.5, 2.0) - 1.0)) * w.x + w.y, 0.0).r;
    if (od < terWide.z) o += (a - textureLod(watOut, (c / terWide.x + 0.5) * w.x + w.y, 0.0).r) * (1.0 - smoothstep(0.0, terWide.z, od));
    return o;
  #else
    return -4.0;
  #endif
}
vec4 watGroundCol(highp vec2 q) {
  vec2 o = abs(q) - terGeo.w;
  vec4 c = max(o.x, o.y) < 0.0 ? textureLod(watCol, vec3(q / terGeo.y + 0.5, 0.0), 0.0) : textureLod(watCol, vec3(1.0 - abs(mod(q / terWide.x + 0.5, 2.0) - 1.0), 1.0), 0.0);
  return vec4(c.rgb * c.rgb, c.a);
}
`;

export const FRAGMENT = /* glsl */ `
#include <common>
uniform sampler2D amNoise;
uniform vec4 watA; uniform vec4 watB; uniform highp vec4 watFlow; uniform vec4 watRect; uniform vec3 watDeep; uniform vec3 watSigma; uniform float watTop;
uniform vec4 terGeo; uniform highp vec4 terWide;
uniform sampler2D watRipple; uniform sampler2D watFoamTex; uniform highp sampler2D watIn; uniform highp sampler2D watOut; uniform highp sampler2DArray watCol;
uniform sampler2D watMirror; uniform mat4 watMirrorM;
varying highp vec3 vWat;
${SWELL}
void main() {
  highp vec2 xz = vWat.xy;
  vec2 edge = watRect.zw - abs(xz - watRect.xy);
  if (min(edge.x, edge.y) < 0.0) discard;
  highp vec3 P = vAmPos;
  vec3 toCam = cameraPosition - P;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  bool below = V.y < 0.0;
  float bed = watBed(xz);
  float deep = max(P.y - watA.x - bed, 0.0);
  #ifdef WAT_GROUND
    if (P.y - watA.x < bed - 0.4) discard;
  #endif
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec4 n0 = texture(amNoise, xz / 310.0);
  float sunVis = 1.0 - amSunCol.w * smoothstep(0.46, 0.68, texture(amNoise, (xz - amSun.xz / max(amSun.y, 0.15) * P.y - amWind.xz * amCam.w * 1.6) / 760.0).r * 0.65 + texture(amNoise, (xz - amSun.xz / max(amSun.y, 0.15) * P.y - amWind.xz * amCam.w * 1.6) / 290.0).g * 0.35);
  #ifdef WAT_GROUND
    sunVis *= watGroundCol(xz).a > 0.0 ? clamp(watGroundCol(xz).a * 1.6, 0.0, 1.0) : 0.0;
  #endif
  vec3 sun = amSunCol.rgb * sunVis;
  vec3 ambient = watSky(up, 1.0);

#ifdef WAT_ICE
  // Black ice with white cracks, frozen bubbles and blown snow
  vec4 a = texture(amNoise, xz / 23.0), b = texture(amNoise, xz / 5.1), c = texture(amNoise, xz / 1.3);
  vec2 warp = (a.rg - 0.5) * 1.1 + (b.rg - 0.5) * 0.18;
  float cracks = 0.0, fine = 0.0;
  vec3 R0 = refract(-V, up, 0.76);
  for (int i = 0; i < 6; i++) {
    // a crack is a bright line on the surface and a pale curtain that hangs from it into the ice
    float h = float(i) * 0.03;
    vec2 q = xz + R0.xz / max(-R0.y, 0.2) * h + warp;
    float e = texture(watFoamTex, q / 31.0).r;
    cracks = max(cracks, i == 0 ? smoothstep(0.955, 1.0, e) : smoothstep(0.90, 1.0, e) * (0.5 - 0.075 * float(i)));
  }
  fine = smoothstep(0.80, 0.98, texture(watFoamTex, (xz + warp * 0.6) / 9.1).r) * smoothstep(0.42, 0.7, a.b);
  float bubbles = smoothstep(0.80, 0.93, c.r * 0.7 + b.g * 0.35) * smoothstep(0.45, 0.75, a.g);
  float shore = smoothstep(1.4, 0.15, deep + (b.r - 0.5) * 0.8);
  // snow lies in streaks along the wind
  vec2 s = vec2(dot(xz, watB.xy), dot(xz, vec2(-watB.y, watB.x)));
  float drift = texture(amNoise, s / vec2(130.0, 26.0)).r * 0.6 + texture(amNoise, s / vec2(37.0, 7.0)).g * 0.32 + (b.b - 0.5) * 0.22 + (c.g - 0.5) * 0.10;
  float snow = smoothstep(0.50, 0.66, drift + shore * 0.55 + (n0.r - 0.5) * 0.5);
  vec3 ice = mix(watDeep * 0.55, watDeep * 1.6 + 0.02, smoothstep(3.0, 0.3, deep) * 0.7 + 0.3 * a.g);
  vec3 albedo = ice + vec3(0.42, 0.50, 0.54) * (cracks * 0.55 + fine * 0.16 + bubbles * 0.22);
  albedo = mix(albedo, vec3(0.72, 0.76, 0.80) * (0.92 + 0.1 * c.r), snow);
  float rough = mix(0.05 + 0.16 * a.r * b.g + 0.3 * cracks, 0.85, snow);
  vec2 sl = ((c.rg - 0.5) * 0.02 + (b.rg - 0.5) * 0.02 + vec2(fine) * 0.03) * (1.0 - snow) + ((b.gb - 0.5) * 0.25 + (c.gb - 0.5) * 0.2) * snow;
  vec3 N = normalize(vec3(-sl.x, 1.0, -sl.y));
  float ndv = max(dot(N, V), 0.02);
  vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.01; R = normalize(R);
  float F = 0.02 + 0.98 * pow(1.0 - ndv, 5.0) * (1.0 - rough * 0.8);
  vec3 spec = watSky(R, rough);
  float alpha = 1.0;
  vec3 body = albedo * (sun * max(dot(N, amSun.xyz), 0.0) / PI + ambient);
  float var = rough * rough * 0.25 + 0.0006;
#else
  // Slopes of the ripples: three sizes, each as two pictures sliding through each other so that no pattern travels as a block
  float t = watFlow.w;
  highp vec2 w = xz - watFlow.xy;
  highp vec2 q = vec2(dot(w, watB.xy), dot(w, vec2(-watB.y, watB.x)));
  float L = watB.w, foam = 0.0, lumps = 1.0, var = 0.0, crest = 0.0;
  vec2 slope = vec2(0.0);
  float gusts = 0.55 + 0.9 * smoothstep(0.25, 0.75, texture(amNoise, (xz - amWind.xz * amCam.w * 0.6) / 140.0).r * 0.6 + n0.g * 0.4);
  float calm = mix(1.0, smoothstep(0.0, 1.5, deep), 0.5);
  float amp = watB.z * gusts * calm;
  float share = 0.62;
  for (int i = 0; i < WAT_LAYERS; i++) {
    float c = 0.55 * sqrt(1.56 * L * 0.16);
    mat2 r1 = mat2(0.955, 0.296, -0.296, 0.955), r2 = mat2(0.891, -0.454, 0.454, 0.891);
    vec4 a = texture(watRipple, (r1 * q - vec2(c * t, 0.0)) / L + float(i) * 0.37);
    vec4 b = texture(watRipple, (r2 * q - vec2(c * t * 0.82, 0.0)) / (L * 0.73) + 0.51 + float(i) * 0.19);
    vec2 s = transpose(r1) * a.xy + transpose(r2) * b.xy;
    slope += s * amp * share;
    var += max(a.z - dot(a.xy, a.xy) + b.z - dot(b.xy, b.xy), 0.0) * amp * amp * share * share;
    if (i == 0) crest = a.w + b.w;
    L *= 0.263; share *= 0.74;
  }
  #if WAT_LAYERS < 3
    var += amp * amp * 0.25;
  #endif
  slope = vec2(slope.x * watB.x - slope.y * watB.y, slope.x * watB.y + slope.y * watB.x);
  #ifdef WAT_SEA
  float open = smoothstep(0.0, 9.0, -bed), heave = 0.0, lee = 0.0;
  float foot = length(vec2(length(dFdx(xz)), length(dFdy(xz))));
  for (int i = 0; i < 6; i++) {
    float len = SWELL[i].z, k = 6.2832 / len, keep = 1.0 - smoothstep(0.15, 0.5, foot / len);
    vec2 d = watTurn(SWELL[i].xy);
    float ph = k * dot(d, xz) - sqrt(9.81 * k) * t, a = SWELL[i].w * watA.z * mix(0.12, 1.0, open);
    slope -= d * a * k * sin(ph) * keep; heave += a * cos(ph); lee += a * cos(ph + 0.9);
    var += 0.5 * a * a * k * k * (1.0 - keep * keep);
  }
  #endif
  slope = clamp(slope, -0.9, 0.9);
  if (below) slope = -slope;
  vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
  float sigma = sqrt(var);
  // Of waves smaller than a pixel only the sides that lean towards the camera are visible: distant water reflects higher sky
  vec2 vh = V.xz / max(length(V.xz), 1e-3);
  N = normalize(N + vec3(vh.x, 0.0, vh.y) * sigma * 1.15 * (1.0 - V.y));
  if (dot(N, V) < 0.03) N = normalize(N + V * (0.04 - dot(N, V)));
  float ndv = clamp(dot(N, V), 0.02, 1.0);
  // Mean Fresnel of a rough water surface (Bruneton 2010)
  float F = 0.02 + 0.98 * pow(1.0 - ndv, 5.0 * exp(-2.69 * sigma)) / (1.0 + 22.7 * pow(sigma, 1.5));
  vec3 R = reflect(-V, N);
  if (R.y < 0.0) R.y = -R.y;
  R = normalize(vec3(R.x, max(R.y, 0.005), R.z));
  float rough = clamp(sqrt(sigma * 1.1), 0.02, 0.6);
  vec3 spec = watSky(R, rough);

  #if defined(WAT_MIRROR)
  {
    // The picture of the mirrored camera, shifted by the slope of the waves
    vec4 m = watMirrorM * vec4(P.x, watA.x, P.z, 1.0);
    vec2 uv = m.xy / m.w + vec2(dot(slope, vec2(viewMatrix[0][0], viewMatrix[2][0])), dot(slope, vh)) * vec2(0.45, 0.6) * (0.35 + 0.65 * exp(-dist * 0.03));
    float inside = smoothstep(0.0, 0.03, min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y)));
    if (m.w > 0.0 && inside > 0.0) spec = mix(spec, amDecode(textureLod(watMirror, clamp(uv, 0.002, 0.998), 0.0).rgb), inside * (1.0 - smoothstep(0.1, 0.3, sigma)));
  }
  #elif defined(WAT_STEPS)
  float seen = below ? 0.0 : smoothstep(0.022, 0.05, F);
  if (seen > 0.0) {
    // Shores and mountains in the reflection: march the heights of the ground along the mirrored ray. Not one ray but the cone a rough surface
    // reflects: what counts is how far the ground reaches into it. That stays smooth from pixel to pixel without random steps, and shorelines
    // smear upwards as they do on real water.
    float far = min(watTop / max(R.y, 0.02), 9000.0);
    float s = 1.2 + dist * 0.01, grow = pow(max(far / s, 1.5), 1.0 / float(WAT_STEPS)), cone = 0.028 + 0.75 * sigma + min(fwidth(R.y), 0.2), best = 0.0, at = 0.0;
    vec3 land = vec3(0.0);
    for (int i = 0; i < WAT_STEPS; i++) {
      float bedAt = watBed(P.xz + R.xz * s);
      float a = smoothstep(-cone, cone, bedAt / s - R.y) * smoothstep(0.0, 0.3, bedAt);
      if (a > best + 0.01) {
        // What rises above everything in front of it adds its own strip. Its colour is that of the face, not of the plateau the step landed on.
        float lo = s / grow, hi = s, aLo = best, aHi = a, mid = 0.5 * (a + best);
        for (int k = 0; k < 4; k++) {
          float m = 0.5 * (lo + hi), bedM = watBed(P.xz + R.xz * m), aM = smoothstep(-cone, cone, bedM / m - R.y) * smoothstep(0.0, 0.3, bedM);
          if (aM > mid) { hi = m; aHi = aM; } else { lo = m; aLo = aM; }
        }
        // between the last two, or the place would jump from pixel to pixel
        hi = mix(lo, hi, clamp((mid - aLo) / max(aHi - aLo, 1e-3), 0.0, 1.0));
        vec4 g = 0.5 * (watGroundCol(P.xz + R.xz * hi) + watGroundCol(P.xz + R.xz * hi * 1.02));
        land += (a - best) * g.rgb * (amSunCol.rgb * g.a / PI + ambient * 0.8); at += (a - best) * hi; best = a;
        if (a > 0.985) break;
      }
      s *= grow;
    }
    if (best > 0.0) {
      vec3 tr = amTransmittance(R * (at / best));
      spec = mix(spec, spec * (1.0 - best) + land * tr + amHaze(R) * (1.0 - tr) * best, seen);
    }
  }
  #endif

  // Light that enters, is scattered back and coloured on the way. The ground below is darkened by the terrain shader per colour, here by the clearest one.
  float slant = 1.0 / max(sqrt(1.0 - (1.0 - V.y * V.y) * 0.5625), 0.3);
  float path = deep * (slant + 1.0);
  vec3 T = exp(-watSigma * path);
  float grey = min(watSigma.x, min(watSigma.y, watSigma.z));
  float alpha = 1.0 - exp(-grey * path);
  vec3 body = watDeep * (sun * max(amSun.y, 0.0) * 0.26 + ambient * 0.9) * (1.0 - T);
  #ifdef WAT_SEA
    // sun shining through the crests
    body += (watDeep * 1.6 + vec3(0.0, 0.03, 0.02)) * sun * pow(clamp(dot(-V, amSun.xyz) * 0.5 + 0.5, 0.0, 1.0), 3.0) * clamp(heave / max(watA.z, 0.1) + 0.25, 0.0, 1.0) * 0.35 * min(watA.z, 1.0);
  #endif

  // Foam
  #ifdef WAT_GROUND
  if (watA.w > 0.0) {
    vec2 f1 = texture(watFoamTex, xz / 6.7 + slope * 0.12 + vec2(t * 0.011, -t * 0.007)).rg, f2 = texture(watFoamTex, xz / 2.3 + slope * 0.1 - vec2(t * 0.013, t * 0.009)).rg;
    float lace = clamp(f1.r * 0.62 + f2.g * 0.5, 0.0, 1.0), much = 0.0;
    float n = texture(amNoise, xz / 37.0).g;
    #ifdef WAT_SEA
      // breakers: fronts that run up the beach, a line of foam in front and lace behind it
      float ph = deep * 0.55 + t * 0.21 + n * 0.5 + n0.r * 0.6 + (f1.g - 0.5) * 0.22;
      float front = fract(ph);
      float zone = smoothstep(4.0, 0.8, deep) * (0.45 + 0.9 * smoothstep(0.35, 0.65, texture(amNoise, xz / 23.0 + t * 0.004).b));
      much = zone * smoothstep(0.62, 0.97, front) * smoothstep(1.0, 0.95, front) * 0.80;
      much = max(much, zone * (0.16 + 0.38 * smoothstep(0.0, 0.9, front)));
      // the swash line where the water ends on the sand
      much = max(much, smoothstep(0.30, 0.04, deep) * 0.78);
      // White horses: in gusts the highest crests break. The stronger the wind, the more of them; each is white at the
      // front of the crest and leaves threads on the water behind it.
      float gust = texture(amNoise, (xz - amWind.xz * t * 0.5) / 420.0).b - 0.5;
      float calmer = 2.05 - 0.9 * smoothstep(0.4, 1.8, watA.z) - gust * 0.9, tall = max(watA.z, 0.2);
      float caps = max(0.66 * smoothstep(-0.15, 0.9, crest * 0.55 + heave / tall - calmer), 0.40 * smoothstep(-0.2, 0.9, crest * 0.35 + 0.2 + lee / tall - calmer));
      much = max(much, caps * open * smoothstep(0.25, 0.5, watA.z));
      much *= watA.w;
    #else
      much = smoothstep(0.16, 0.02, deep + (n - 0.5) * 0.12) * 0.55 * watA.w;
      much = max(much, smoothstep(0.3, 1.5, watFlow.z) * smoothstep(1.4, 0.2, deep + n * 0.6) * 0.8 * watA.w);
    #endif
    // The amount decides how far the lace closes: little foam is a net of threads, much foam a sheet with holes
    foam = smoothstep(1.0 - much, 1.32 - much, lace) * smoothstep(0.0, 0.12, much) * 0.94;
    foam = mix(foam, much * much * 0.55, smoothstep(150.0, 700.0, dist));
    lumps = f2.r * 0.6 + f1.g * 0.4;
  }
  #endif
  if (foam > 0.0) {
    vec3 white = vec3(0.74, 0.78, 0.79) * (0.55 + 0.62 * lumps) * (sun * max(amSun.y, 0.05) / PI + ambient);
    body = mix(body, white, foam); alpha = mix(alpha, 1.0, foam); F *= 1.0 - 0.85 * foam;
  }
  if (below) { F = mix(F, 1.0, smoothstep(0.75, 0.6, -V.y)); spec = watDeep * ambient; alpha = 1.0; }
#endif

  // Sun glitter: GGX whose width is the slope variance below the size of a pixel plus the size of the sun
  float a2 = max(2.0 * var, 0.00035);
  vec3 H = normalize(V + amSun.xyz);
  float nh = max(dot(N, H), 0.0), nl = max(dot(N, amSun.xyz), 0.0), vh2 = max(dot(V, H), 0.0);
  float den = nh * nh * (a2 - 1.0) + 1.0;
  float D = a2 / (PI * den * den), G = 0.5 / mix(max(2.0 * nl * ndv, 1e-3), nl + ndv, sqrt(a2));
  float Fs = 0.02 + 0.98 * pow(1.0 - vh2, 5.0);
  vec3 glint = below ? vec3(0.0) : min(sun * nl * D * G * Fs, vec3(900.0));
  #ifndef WAT_ICE
    glint *= 1.0 - foam;
  #endif

  float cover = 1.0;
  #ifdef WAT_GROUND
    cover = smoothstep(0.0, 0.07, deep);
  #endif
  gl_FragColor = vec4((body * (1.0 - F) + spec * F + glint) * cover, mix(alpha, 1.0, F) * cover);
}
`;
