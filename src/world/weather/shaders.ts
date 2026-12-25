// GLSL of the particles. Every instance owns a fixed place in a box that repeats through the world; the camera sees the copy around it.

const PLACE = /* glsl */ `
attribute vec4 seed;
uniform vec4 wBox; uniform vec3 wFall; uniform highp vec3 wDrift; uniform vec3 wSpeed; uniform highp vec3 wEye; uniform float wAmount; uniform float wPixel;
varying vec2 vUvW; varying float vA; varying float vS;
#ifdef W_GROUND
uniform vec4 terGeo; uniform highp sampler2D terH;
float wGround(vec2 xz) {
  vec2 q = (xz / terGeo.y + 0.5) * (terGeo.z - 1.0);
  if (min(q.x, q.y) < 0.0 || max(q.x, q.y) > terGeo.z - 1.0) return -1e5;
  return texelFetch(terH, ivec2(q + 0.5), 0).r;
}
#else
float wGround(vec2 xz) { return -1e5; }
#endif
highp vec3 wPlace(highp vec3 moved) {
  vec3 box = vec3(wBox.x, wBox.y, wBox.x);
  highp vec3 q = seed.xyz * box + moved - wEye + box * 0.5;
  return wEye + mod(q, box) - box * 0.5;
}
void wOut(highp vec3 p, float a) {
  gl_Position = a > 0.0 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  vA = a;
}
`;
/** Light on things in the air: the sky from all sides, the sun mostly from behind them. Custom shaders have no light uniforms of three. */
const LIT = /* glsl */ `
varying vec2 vUvW; varying float vA; varying float vS;
vec3 wSky(vec3 d, float blur) { float top = log2(float(textureSize(amEnvMap, 0).x)); return textureLod(amEnvMap, amEnvDir(d), top * blur).rgb * amExpo.w; }
float wPhase(vec3 v, float g) { float mu = dot(v, amSun.xyz); return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5); }
`;

export const RAIN_VERTEX = /* glsl */ `
${PLACE}
void main() {
  // drops of different size fall 7 to 10 m/s
  float fast = 0.85 + 0.35 * seed.w;
  highp vec3 p = wPlace(wDrift * vec3(1.0, fast, 1.0));
  vec3 rel = wFall * vec3(1.0, fast, 1.0) - wSpeed;
  float sp = length(rel);
  vec3 dir = rel / max(sp, 0.1);
  vec3 to = wEye - p;
  float d = length(to);
  // length of the streak = path during the exposure of a camera frame
  float len = clamp(sp * 0.019, 0.06, 0.85);
  vec3 side = normalize(cross(dir, to));
  float real = 0.0016 * wBox.z * (0.7 + 0.6 * seed.w), wide = max(real, d * wPixel * 0.9);
  float a = wBox.w * min(1.0, real / wide * 2.2);
  a *= smoothstep(0.25, 0.9, d) * (1.0 - smoothstep(0.36, 0.5, d / wBox.x));
  if (p.y < wGround(p.xz) + 0.05) a = 0.0;
  p += side * position.x * wide + dir * (position.y - 0.5) * len;
  vUvW = vec2(position.x + 0.5, position.y); vS = seed.w;
  wOut(p, a);
}
`;
export const RAIN_FRAGMENT = /* glsl */ `
${LIT}
void main() {
  vec3 v = normalize(vAmPos - cameraPosition);
  // a drop shows the sky from above and behind it upside down
  vec3 c = mix(wSky(vec3(v.x, abs(v.y) * 0.4 + 0.35, v.z), 0.7), wSky(-v, 0.8), 0.2) * 1.1 + amSunCol.rgb * wPhase(v, 0.75) * 0.02;
  float a = vA * smoothstep(0.0, 0.25, vUvW.y) * smoothstep(1.0, 0.75, vUvW.y) * (1.0 - pow(abs(vUvW.x * 2.0 - 1.0), 2.0)) * 0.5;
  gl_FragColor = vec4(c * a, a);
}
`;

export const SPLASH_VERTEX = /* glsl */ `
${PLACE}
void main() {
  // every place gets a drop about three times a second, each time somewhere else
  float life = fract(amCam.w * 2.7 + seed.y * 7.0), turn = floor(amCam.w * 2.7 + seed.y * 7.0);
  vec2 jump = fract(vec2(seed.x, seed.z) + turn * vec2(0.7548, 0.5698));
  vec2 xz = wEye.xz + mod(jump * wBox.x - wEye.xz + wBox.x * 0.5, vec2(wBox.x)) - wBox.x * 0.5;
  float y = wGround(xz);
  highp vec3 p = vec3(xz.x, y + 0.012, xz.y);
  vec3 to = wEye - p; float d = length(to);
  float a = y < -9e4 ? 0.0 : (1.0 - smoothstep(0.3, 0.5, d / wBox.x)) * (1.0 - life) * smoothstep(0.0, 0.1, life);
  float size = 0.035 + 0.05 * life * (0.6 + seed.w);
  vec3 side = normalize(vec3(-to.z, 0.0, to.x));
  p += side * position.x * size * 1.6 + vec3(0.0, 1.0, 0.0) * position.y * size * (1.0 - 0.5 * life);
  vUvW = vec2(position.x + 0.5, position.y); vS = life + seed.w * 13.0;
  wOut(p, a);
}
`;
export const SPLASH_FRAGMENT = /* glsl */ `
${LIT}
void main() {
  vec3 v = normalize(vAmPos - cameraPosition);
  vec2 q = vec2(vUvW.x * 2.0 - 1.0, vUvW.y);
  // a small crown: droplets on parabolas
  float a = 0.0, life = fract(vS);
  for (int i = 0; i < 5; i++) {
    float k = float(i) - 2.0, h = fract(vS * 3.7 + float(i) * 0.37);
    vec2 c = vec2(k * 0.36 * (0.4 + life), (0.35 + 0.5 * h) * life * (1.6 - life) * 1.2);
    a = max(a, smoothstep(0.13, 0.04, length(q - c)));
  }
  a *= vA * 0.55;
  if (a < 0.01) discard;
  gl_FragColor = vec4((wSky(vec3(v.x, 0.5, v.z), 0.7) * 1.1 + amSunCol.rgb * 0.04) * a, a);
}
`;

export const FLAKE_VERTEX = /* glsl */ `
${PLACE}
void main() {
  bool dust = wBox.w > 0.5;
  float fast = 0.65 + 0.7 * seed.w;
  highp vec3 p = wPlace(wDrift * vec3(1.0, fast, 1.0));
  float t = amCam.w * (0.7 + 0.8 * seed.x), ph = seed.z * 40.0;
  p += vec3(sin(t * 1.3 + ph) + 0.4 * sin(t * 3.1 + ph), 0.35 * sin(t * 1.7 + ph * 2.0), cos(t * 1.1 + ph * 1.7)) * (dust ? 0.3 : 0.16);
  vec3 to = wEye - p; float d = length(to);
  float real = dust ? 0.0035 + 0.004 * seed.w * seed.w : (0.0045 + 0.006 * seed.w * seed.w) * wBox.z, wide = max(real, d * wPixel * (dust ? 0.75 : 0.95));
  float a = min(1.0, pow(real / wide, 1.4) * (dust ? 0.9 : 1.4)) * smoothstep(0.12, 0.45, d) * (1.0 - smoothstep(0.36, 0.5, d / wBox.x));
  if (p.y < wGround(p.xz) + 0.02) a = 0.0;
  // In fast flight flakes smear to short lines
  vec3 rel = wFall - wSpeed, view = to / max(d, 1e-3);
  vec3 along = rel - view * dot(rel, view);
  float sp = length(along), smear = clamp(sp * 0.006, 0.0, 0.30);
  vec3 dir = sp > 0.01 ? along / sp : vec3(0.0, 1.0, 0.0), side = normalize(cross(dir, view));
  p += side * position.x * wide + dir * (position.y - 0.5) * (wide + smear);
  a *= sqrt(wide / (wide + smear));
  vUvW = vec2(position.x + 0.5, position.y); vS = smear / wide;
  wOut(p, a * (dust ? 0.6 : 1.0));
}
`;
export const FLAKE_FRAGMENT = /* glsl */ `
${LIT}
uniform vec4 wBox;
void main() {
  vec3 v = normalize(vAmPos - cameraPosition);
  bool dust = wBox.w > 0.5;
  // round ends at any length
  float L = vS + 1.0; vec2 q = vec2(vUvW.x * 2.0 - 1.0, (vUvW.y * 2.0 - 1.0) * L);
  q.y = max(abs(q.y) - (L - 1.0), 0.0);
  float a = vA * smoothstep(1.0, 0.35, length(q));
  if (a < 0.004) discard;
  vec3 tint = dust ? vec3(0.62, 0.50, 0.36) : vec3(0.92, 0.94, 0.97);
  vec3 c = tint * (wSky(vec3(0.0, 1.0, 0.0), 0.95) * 0.85 + amSunCol.rgb * (0.10 + wPhase(v, dust ? 0.7 : 0.5) * (dust ? 0.12 : 0.05)));
  gl_FragColor = vec4(c * a, a);
}
`;

export const LEAF_VERTEX = /* glsl */ `
${PLACE}
varying vec3 vN;
void main() {
  float fast = 0.6 + 0.6 * seed.w;
  highp vec3 p = wPlace(wDrift * vec3(1.0, fast, 1.0));
  float t = amCam.w * (1.4 + 1.6 * seed.x), ph = seed.z * 40.0;
  p += vec3(sin(t * 0.9 + ph), 0.25 * sin(t * 1.8 + ph), cos(t * 0.7 + ph)) * 0.6;
  float d = length(wEye - p);
  float a = (1.0 - smoothstep(0.42, 0.5, d / wBox.x)) * step(0.35, d);
  if (p.y < wGround(p.xz) + 0.03) a = 0.0;
  // tumbling: two rotations of different speed
  float c1 = cos(t * 1.9 + ph), s1 = sin(t * 1.9 + ph), c2 = cos(t * 0.8 + ph * 2.0), s2 = sin(t * 0.8 + ph * 2.0);
  vec3 X = vec3(c2, s2 * s1, s2 * c1), Y = vec3(0.0, c1, -s1);
  float size = 0.035 + 0.045 * seed.w;
  vec2 q = vec2(position.x, position.y - 0.5);
  float curl = 0.35 * (q.x * q.x * 4.0);
  vN = cross(X, Y);
  p += (X * q.x * 0.72 + Y * q.y + vN * curl * 0.4) * size;
  vUvW = vec2(position.x + 0.5, position.y); vS = seed.w;
  wOut(p, a);
}
`;
export const LEAF_FRAGMENT = /* glsl */ `
#include <common>
${LIT}
varying vec3 vN;
void main() {
  vec2 q = vUvW * 2.0 - 1.0;
  // pointed oval with a stem and a paler rib
  float w = 0.92 * pow(max(1.0 - abs(q.y), 0.0), 0.62) * (0.85 - 0.25 * q.y);
  if (abs(q.x) > w && !(q.y < -0.7 && abs(q.x) < 0.06)) discard;
  if (vA <= 0.0) discard;
  vec3 c = mix(mix(vec3(0.33, 0.10, 0.018), vec3(0.45, 0.26, 0.03), smoothstep(0.2, 0.6, vS)), vec3(0.16, 0.15, 0.03), smoothstep(0.7, 1.0, vS));
  c *= 0.85 + 0.35 * smoothstep(0.10, 0.0, abs(q.x));
  vec3 n = normalize(vN);
  vec3 v = normalize(vAmPos - cameraPosition);
  if (dot(n, v) > 0.0) n = -n;
  float front = max(dot(n, amSun.xyz), 0.0), back = max(dot(-n, amSun.xyz), 0.0);
  vec3 light = amSunCol.rgb * (front + back * 0.55) / PI + wSky(normalize(n + vec3(0.0, 0.6, 0.0)), 0.95);
  gl_FragColor = vec4(c * light, 1.0);
}
`;
