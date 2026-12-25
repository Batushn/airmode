// GLSL of the terrain. Injected into MeshStandardMaterial and MeshDepthMaterial before Engine.materials.patch adds light, shadows and haze.
//
// Ground is one function h(x, z) on a global lattice whose cells are the samples of the collision heightfield: exact samples inside the
// playable square, the wide map plus the fading difference at the border outside. All levels of detail and both materials evaluate the same function,
// which is why there are neither cracks nor seams.
import * as THREE from 'three';
import { EDGE_GLSL } from './edge';
import { TOWN_GLSL } from './town';

export interface TerrainUniforms {
  /** cell, size, samples per side, half size */
  terGeo: THREE.IUniform<THREE.Vector4>;
  /** size and samples of the wide map, width of the blend at the border, canopy height */
  terWide: THREE.IUniform<THREE.Vector4>;
  /** finest range in metres, start of the morph 0..1, distance from the border where the closed canopy begins, water level (or -1e6) */
  terLod: THREE.IUniform<THREE.Vector4>;
  terCam: THREE.IUniform<THREE.Vector3>;
  terH: THREE.IUniform<THREE.Texture | null>;
  terHO: THREE.IUniform<THREE.Texture | null>;
  /** what the border of the square adds to the wide map, see edge.ts */
  terEdge: THREE.IUniform<THREE.Texture | null>;
  terF: THREE.IUniform<THREE.Texture | null>;
  terFO: THREE.IUniform<THREE.Texture | null>;
  terS: THREE.IUniform<THREE.Texture | null>;
  terSO: THREE.IUniform<THREE.Texture | null>;
  terAlb: THREE.IUniform<THREE.Texture | null>;
  terNrm: THREE.IUniform<THREE.Texture | null>;
  terArm: THREE.IUniform<THREE.Texture | null>;
  /** 1 / repeat, roughness factor, relief in metres, snow */
  terLay: THREE.IUniform<THREE.Vector4[]>;
  terTint: THREE.IUniform<THREE.Vector3[]>;
  /** mean albedo and mean roughness */
  terAvg: THREE.IUniform<THREE.Vector4[]>;
  /** how well the layer lets rain through, 1 = no puddles */
  terSoak: THREE.IUniform<Float32Array>;
  /** 1 = tufts and stones tear the border of the layer, 0 = it is cut straight */
  terTorn: THREE.IUniform<Float32Array>;
  /** brush ring of the editor: x, z, radius, strength (0 off) */
  terRing: THREE.IUniform<THREE.Vector4>;
  /** absorption of the water per metre and colour beyond that of its clearest one, movement of the surface */
  terWat: THREE.IUniform<THREE.Vector4>;
}

/** Behind the far plane depth goes on in the right order instead of being cut off, so the horizon may be tens of kilometres away. */
export const FAR_ORDER = /* glsl */ `
#ifdef USE_REVERSED_DEPTH_BUFFER
  if (projectionMatrix[0][2] == 0.0) {
    float farA = projectionMatrix[2][2], farD = 0.98 * projectionMatrix[3][2] / farA;
    if (gl_Position.w > farD) gl_Position.z = farA * 0.0204082 * pow(farD / gl_Position.w, 3.0) * gl_Position.w;
  } else gl_Position.z = max(gl_Position.z, 1e-9 * gl_Position.w);
#else
  gl_Position.z = min(gl_Position.z, 0.999999 * gl_Position.w);
#endif
`;

/**
 * float terHeight(lattice position): the ground everywhere, for the terrain and everything that stands on it. Lattice = (xz + terGeo.w) / terGeo.x.
 * Needs the uniforms terGeo, terWide, terLod, terH, terHO, terEdge (declared here), and terSO when TER_FOREST adds the closed canopy of distant woods.
 */
export const TERRAIN_HEIGHT = /* glsl */ `
${EDGE_GLSL}
float terWideH(vec2 xz) {
  // manual bilinear: 32 bit floats are not filterable everywhere and 16 bits would show steps; beyond the wide map the land goes on mirrored
  float m = terWide.y - 1.0;
  vec2 f = clamp((1.0 - abs(mod(xz / terWide.x + 0.5, 2.0) - 1.0)) * m, vec2(0.0), vec2(m - 0.001));
  ivec2 i = ivec2(f); vec2 t = f - vec2(i);
  t = t * t * (3.0 - 2.0 * t) * 0.35 + t * 0.65;
  float a = texelFetch(terHO, i, 0).r, b = texelFetch(terHO, i + ivec2(1, 0), 0).r;
  float c = texelFetch(terHO, i + ivec2(0, 1), 0).r, d = texelFetch(terHO, i + ivec2(1, 1), 0).r;
  float h = mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
  #ifdef TER_FOREST
    float od = length(max(abs(xz) - terGeo.w, 0.0));
    // the last single trees stand in it up to their crowns, so that no gap opens where they end
    if (od > terLod.z * 0.55) h += textureLod(terSO, vec3((f + 0.5) / terWide.y, 2.0), 0.0).r * terWide.w * smoothstep(terLod.z * 0.55, terLod.z * 0.95, od)
      * (0.78 + 0.22 * fract(sin(dot(mod(floor(xz / 7.0), 811.0), vec2(12.9898, 78.233))) * 43758.5453));
  #endif
  return h;
}
float terHeight(vec2 lat) {
  float m = terGeo.z - 1.0;
  if (min(lat.x, lat.y) >= 0.0 && max(lat.x, lat.y) <= m) return texelFetch(terH, ivec2(lat + 0.5), 0).r;
  return terWideH(lat * terGeo.x - terGeo.w) + terEdgeOffset(lat);
}
`;

const VERTEX_PARS = /* glsl */ `
attribute vec4 terPatch; // lattice origin xz, lattice step
uniform vec4 terGeo; uniform vec4 terWide; uniform vec4 terLod; uniform vec3 terCam;
uniform highp sampler2D terH; uniform highp sampler2D terHO;
#ifdef TER_FOREST
uniform highp sampler2DArray terSO;
#endif
varying highp vec3 vTerPos;
varying vec2 vTerSlope;
${TERRAIN_HEIGHT}
vec3 terPosition() {
  float step = terPatch.z;
  vec2 lat = terPatch.xy + position.xy * step;
  float h = terHeight(lat);
  vec2 xz = lat * terGeo.x - terGeo.w;
  float r = terLod.x * step;
  float m = clamp((distance(vec3(xz.x, h, xz.y), terCam) / r - terLod.y) / (1.0 - terLod.y), 0.0, 1.0);
  vec2 odd = mod(position.xy, 2.0) * step;
  if (m > 0.0 && odd.x + odd.y > 0.0) {
    float a = terHeight(lat - odd);
    // Fully morphed vertices coincide with one of the next level: a mere T-junction would leak single pixels
    if (m >= 1.0) { lat -= odd; h = a; xz = lat * terGeo.x - terGeo.w; }
    else h = mix(h, 0.5 * (a + terHeight(lat + odd)), m);
  }
  // Around the border no slope map exists, so the slope comes from the heights
  vTerSlope = vec2(0.0);
  vec2 beyond = max(abs(xz) - terGeo.w, 0.0);
  if (beyond.x + beyond.y > 0.0 && max(beyond.x, beyond.y) < terWide.z) {
    float e = max(step, 1.0);
    vTerSlope = vec2(terHeight(lat + vec2(e, 0.0)) - terHeight(lat - vec2(e, 0.0)), terHeight(lat + vec2(0.0, e)) - terHeight(lat - vec2(0.0, e))) / (2.0 * e * terGeo.x);
  }
  return vec3(xz.x, h, xz.y);
}
`;

export const TERRAIN_FUNCTIONS = /* glsl */ `
varying highp vec3 vTerPos;
varying vec2 vTerSlope;
uniform vec4 terGeo; uniform highp vec4 terWide; uniform vec4 terLod; uniform highp vec3 terCam; uniform vec4 terRing;
uniform sampler2D terF; uniform sampler2D terFO;
uniform highp sampler2DArray terS; uniform highp sampler2DArray terSO;
uniform highp sampler2DArray terAlb; uniform highp sampler2DArray terNrm; uniform highp sampler2DArray terArm;
uniform vec4 terLay[6]; uniform vec3 terTint[6]; uniform vec4 terAvg[6]; uniform float terSoak[6]; uniform float terTorn[6]; uniform vec4 terWat;

vec3 terAlbedo; vec3 terGrad; vec3 terSurf; float terHgt; vec3 terN; float terSun; float terSky; float terFlow; float terSnow; float terDrain;

struct TerTex { vec4 a; vec3 g; vec3 r; };
float terLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

// One projection of one layer. Every few repeats another copy, shifted and turned, takes over where the heights agree.
void terFetch(float l, vec2 uv, vec2 dx, vec2 dy, float turn, bool broad, out vec4 a, out vec2 g, out vec3 r) {
  float k = texture(amNoise, uv * 0.09 + l * 0.37).b * (broad ? 4.0 : 5.0);
  float i = floor(k), f = k - i;
  vec2 h0 = fract(sin(vec2(3.17, 7.31) * (i + 1.0 + l)) * 43.7), h1 = fract(sin(vec2(3.17, 7.31) * (i + 2.0 + l)) * 43.7);
  float t0 = (h0.x - 0.5) * turn, t1 = (h1.x - 0.5) * turn;
  mat2 r0 = mat2(cos(t0), sin(t0), -sin(t0), cos(t0)), r1 = mat2(cos(t1), sin(t1), -sin(t1), cos(t1));
  bool first = broad || f < 0.68, second = broad || f > 0.32;
  vec4 a0 = vec4(0.0), a1 = vec4(0.0);
  vec2 u0 = r0 * uv + h0, u1 = r1 * uv + h1;
  if (first) a0 = textureGrad(terAlb, vec3(u0, l), r0 * dx, r0 * dy);
  if (second) a1 = textureGrad(terAlb, vec3(u1, l), r1 * dx, r1 * dy);
  // blown up, two parts of a picture differ in brightness as a whole: a narrow seam would run through the ground like the grain of wood
  float m = broad ? smoothstep(0.0, 1.0, f) : !second ? 0.0 : !first ? 1.0 : smoothstep(0.2, 0.8, (f - 0.32) / 0.36 + (a1.a - a0.a) * 0.7);
  a = mix(a0, a1, m);
  // normal and roughness come from the stronger copy only
  vec2 u = m > 0.5 ? u1 : u0; mat2 q = m > 0.5 ? r1 : r0;
  // Scanned ground is never quite level. Less its mean tilt (the last mip), or each copy would catch the light from another side
  vec2 t = (textureGrad(terNrm, vec3(u, l), q * dx, q * dy).xy - textureLod(terNrm, vec3(0.5, 0.5, l), 16.0).xy) * 2.0;
  g = transpose(q) * (t / max(sqrt(max(1.0 - dot(t, t), 0.0)), 0.3));
  r = textureGrad(terArm, vec3(u, l), q * dx, q * dy).rgb;
}

void terProject(float l, highp vec3 p, vec3 px, vec3 py, float inv, float steep, vec3 n, float turn, bool broad, out TerTex o) {
  o.a = vec4(0.0); o.g = vec3(0.0); o.r = vec3(0.0);
  vec4 a; vec2 g; vec3 r;
  if (steep < 1.0) {
    vec2 k = vec2(inv, -inv);
    terFetch(l, p.xz * k, px.xz * k, py.xz * k, turn, broad, a, g, r);
    o.a = a * (1.0 - steep); o.r = r * (1.0 - steep); o.g = vec3(g.x, 0.0, -g.y) * (1.0 - steep);
  }
  if (steep > 0.0) {
    vec2 s = vec2(n.x < 0.0 ? -1.0 : 1.0, n.z < 0.0 ? -1.0 : 1.0);
    float side = smoothstep(0.42, 0.58, abs(n.x) / max(abs(n.x) + abs(n.z), 1e-3));
    if (side > 0.0) { vec2 k = vec2(-s.x, 1.0) * inv; terFetch(l, p.zy * k, px.zy * k, py.zy * k, 0.0, broad, a, g, r); float w = steep * side; o.a += a * w; o.r += r * w; o.g += vec3(0.0, g.y, -s.x * g.x) * w; }
    if (side < 1.0) { vec2 k = vec2(s.y, 1.0) * inv; terFetch(l, p.xy * k, px.xy * k, py.xy * k, 0.0, broad, a, g, r); float w = steep * (1.0 - side); o.a += a * w; o.r += r * w; o.g += vec3(s.y * g.x, g.y, 0.0) * w; }
  }
}

void terLayerAt(int i, highp vec3 p, vec3 px, vec3 py, float steep, float dist, float mid, float farther, out TerTex o) {
  float l = float(i);
  vec4 q = terLay[i];
  vec3 avg = max(terAvg[i].rgb, vec3(0.004));
  // The picture at its true size, 7 times and 45 times larger. Each keeps structure at distances where the finer one has become a flat average,
  // never more than two of them are read. A repeat that covers only a few dozen pixels would show as a woven pattern, so it goes before that.
  // Snow has no such structure: its ripples blown up to metres would look like scratches.
  float bold = 1.0 - 0.8 * q.w;
  float foot = sqrt(length(cross(px, py))) * q.x;
  farther = max(farther, smoothstep(0.014, 0.045, foot));
  // the cavities fade as well, otherwise a line runs across snow and gravel where the texture ends
  if (farther < 1.0) { terProject(l, p, px, py, q.x, steep, terN, 0.7, false, o); o.r = mix(o.r, vec3(1.0, terAvg[i].w, 0.0), farther); }
  else { o.a = vec4(avg, 0.5); o.g = vec3(0.0); o.r = vec3(1.0, terAvg[i].w, 0.0); }
  if (mid > 0.0) {
    TerTex b;
    float vast = farther < 1.0 ? 0.0 : max(smoothstep(TER_FAR1, TER_FAR1 * 4.0, dist), smoothstep(0.014, 0.045, foot * 0.137));
    if (vast < 1.0) {
      terProject(l, p + 13.7, px, py, q.x * 0.137, steep, terN, 6.3, true, b);
      // a single dark stone would come back every few steps as a dot of a pattern
      vec3 ratio = clamp(b.a.rgb / avg, 0.6, 1.7);
      float k = mid * (1.0 - vast);
      o.a.rgb = mix(o.a.rgb, avg, farther) * mix(vec3(1.0), ratio, k * 0.85 * bold);
      o.a.a = mix(o.a.a, b.a.a, k * 0.5);
      o.g = mix(o.g * (1.0 - farther), b.g, k * 0.6 * bold);
      o.r.r = mix(o.r.r, b.r.r, k * 0.6);
    }
    // even this one repeats, after some hundred metres: on far mountains it would show as rows of bricks
    vast *= 1.0 - smoothstep(0.012, 0.04, foot * 0.022);
    if (vast > 0.0) {
      terProject(l, p + 71.3, px, py, q.x * 0.022, steep, terN, 6.3, true, b);
      o.a.rgb *= mix(vec3(1.0), clamp(b.a.rgb / avg, 0.55, 1.8), vast * 0.7 * bold);
      o.g = mix(o.g, b.g, vast * (0.5 + 0.4 * steep) * bold);
      o.r.r = mix(o.r.r, b.r.r, vast * 0.7);
    }
  }
  o.a.rgb *= terTint[i];
  o.r.g = clamp(o.r.g * q.y, 0.03, 1.0);
}

#ifdef TER_TOWN
${TOWN_GLSL}
#endif

void terShade() {
  highp vec3 p = vTerPos;
  highp vec3 toCam = terCam - p;
  float dist = length(toCam);
  vec3 px = dFdx(p), py = dFdy(p);
  float under = terLod.w - p.y; // metres below the water
  vec2 bend = vec2(0.0);
  if (under > 0.0 && terWat.w > 0.0 && dist < 160.0) {
    // seen through moving water the ground wobbles, more so in the deep
    float tm = amCam.w * 0.045;
    bend = texture(amNoise, p.xz / 5.3 + vec2(tm, -tm * 0.7)).rg + texture(amNoise, p.xz / 3.1 - vec2(tm * 0.8, tm)).gr - 1.0;
    p.xz += bend * min(under, 2.5) * 0.16 * terWat.w;
  }
  // where we are: inside, around the border, or on the wide map
  vec2 uv = p.xz / terGeo.y + 0.5;
  float od = length(max(abs(p.xz) - terGeo.w, 0.0));
  float wide = smoothstep(0.0, terWide.z, od);
  // each noise turned its own way: along a common lattice they would add up to rows across a meadow
  highp vec2 ra = mat2(0.8, 0.6, -0.6, 0.8) * p.xz, rb = mat2(0.28, 0.96, -0.96, 0.28) * p.xz;
  vec4 n1 = texture(amNoise, ra / 61.0), n2 = texture(amNoise, (mat2(0.9, -0.436, 0.436, 0.9) * p.xz + p.y * vec2(0.4, 0.7)) / 8.3), n3 = texture(amNoise, rb / 430.0);
  // Metres per pixel, whatever the bumps of the canopy do. Noise that repeats every few pixels would cover far hills with a weave.
  float metre = min(length(px), length(py)) / sqrt(clamp(toCam.y / dist + 0.25, 0.1, 1.0));
  n1 = mix(n1, vec4(0.5), smoothstep(1.5, 5.0, metre)); n2 = mix(n2, vec4(0.5), smoothstep(0.25, 1.2, metre));
  vec4 f = vec4(0.0); vec4 s0 = vec4(0.0), s1 = vec4(0.0), cover = vec4(0.0);
  // borders of the layers fray at the scale of tufts, not of splat texels
  vec2 fray = (n2.rg - 0.5) * 0.8 / terGeo.y;
  if (wide < 1.0) {
    f = texture(terF, clamp(uv, 0.0, 1.0) * ((terGeo.z - 1.0) / terGeo.z) + 0.5 / terGeo.z);
    // outside, the layers of the border run on, more and more scattered so that they do not smear into stripes
    // (by smooth noise: one with small detail would fold the map over itself into specks and loops)
    vec2 stray = (vec2(texture(amNoise, p.xz / 300.0).b, texture(amNoise, p.zx / 330.0 + 0.4).b) - 0.5) * min(od * 0.6, 26.0) + (vec2(texture(amNoise, p.zx / 110.0).b, texture(amNoise, p.xz / 120.0 + 0.7).b) - 0.5) * min(od * 0.25, 8.0);
    vec2 muv = clamp(uv + stray / terGeo.y, 0.0, 1.0);
    s0 = texture(terS, vec3(muv + fray, 0.0)); s1 = texture(terS, vec3(muv + fray, 1.0));
  }
  if (wide > 0.0) {
    vec2 g = p.xz / terWide.x + 0.5;
    vec2 gf = 1.0 - 2.0 * mod(floor(g), 2.0);
    vec2 gm = 1.0 - abs(mod(g, 2.0) - 1.0);
    vec4 fo = texture(terFO, gm * ((terWide.y - 1.0) / terWide.y) + 0.5 / terWide.y);
    fo.xy *= gf;
    vec2 go = gm + (vec2(texture(amNoise, p.xz / 170.0).b, texture(amNoise, p.zx / 210.0 + 0.4).b) - 0.5) * 16.0 / terWide.x;
    f.zw = mix(f.zw, fo.zw, smoothstep(0.0, 40.0, od));
    f.xy = mix(vTerSlope, fo.xy, smoothstep(0.6, 1.0, od / terWide.z));
    // the layers change over sooner than the heights: far out the border has nothing to say about the ground
    float own = smoothstep(0.0, min(terWide.z, 170.0), od);
    s0 = mix(s0, texture(terSO, vec3(go, 0.0)), own); s1 = mix(s1, texture(terSO, vec3(go, 1.0)), own);
    cover = texture(terSO, vec3(go, 2.0)) * own;
    s1.w *= 1.0 - own;
  }
  terN = normalize(vec3(-f.x, 1.0, -f.y));
  terSun = f.z; terSky = f.w; terFlow = s1.z;

  float w[6]; w[0] = s0.x; w[1] = s0.y; w[2] = s0.z; w[3] = s0.w; w[4] = s1.x; w[5] = s1.y;
  // Snow lies in patches with a clear edge at any distance. It competes with all bare ground together: against each layer alone it would win
  // wherever two of them meet and draw their borders in white.
  float white = 0.0;
  for (int i = 0; i < TER_LAYERS; i++) white += w[i] * terLay[i].w;
  if (white > 0.0 && white < 1.0) {
    vec2 qs = mat2(0.8, 0.6, -0.6, 0.8) * p.xz;
    float wind = (texture(amNoise, qs / 210.0).g - 0.5) * 0.52 + (n1.b - 0.5) * 0.20 + (texture(amNoise, qs / 27.0).g - 0.5) * 0.26 * (1.0 - smoothstep(500.0, 1600.0, dist)) + (texture(amNoise, qs / 7.1 + p.y * 0.07).r - 0.5) * 0.20 * (1.0 - smoothstep(150.0, 500.0, dist));
    // here it ends in a step, there it thins out
    float thin = mix(0.015, 0.10, smoothstep(0.35, 0.65, n1.g));
    float lies = smoothstep(0.5 - thin, 0.5 + thin, white + wind * smoothstep(0.0, 0.12, white) * smoothstep(1.0, 0.88, white));
    lies = mix(lies, white, smoothstep(900.0, 3500.0, dist));
    for (int i = 0; i < TER_LAYERS; i++) w[i] *= terLay[i].w > 0.5 ? lies / max(white, 1e-3) : (1.0 - lies) / max(1.0 - white, 1e-3);
  }

  // the two (three) strongest layers
  int i0 = 0, i1 = 0, i2 = 0; float w0 = 0.0, w1 = 0.0, w2 = 0.0, w3 = 0.0;
  for (int i = 0; i < TER_LAYERS; i++) {
    if (w[i] > w0) { w3 = w2; w2 = w1; i2 = i1; w1 = w0; i1 = i0; w0 = w[i]; i0 = i; }
    else if (w[i] > w1) { w3 = w2; w2 = w1; i2 = i1; w1 = w[i]; i1 = i; }
    else if (w[i] > w2) { w3 = w2; w2 = w[i]; i2 = i; }
    else w3 = max(w3, w[i]);
  }
  // Less the first one that is left out: where two layers change rank nothing jumps
  #if TER_TOP > 2
    w0 -= w3; w1 -= w3; w2 -= w3;
  #else
    w0 -= w2; w1 -= w2;
  #endif
  w0 = max(w0, 0.005);
  terDrain = 0.0;
  for (int i = 0; i < TER_LAYERS; i++) terDrain += w[i] * terSoak[i];
  float steep = smoothstep(0.80, 0.68, terN.y);
  float mid = smoothstep(7.0, 55.0, dist), farther = smoothstep(TER_FAR0, TER_FAR1, dist);

  #if TER_POM > 0
  float pom = (1.0 - smoothstep(3.0, 11.0, dist)) * (1.0 - steep);
  if (pom > 0.01) {
    // Parallax: walk along the view ray through the relief of the dominant layer
    vec4 q = terLay[i0];
    vec3 v = toCam / dist;
    vec2 k = vec2(q.x, -q.x);
    vec2 slope = v.xz / max(dot(v, terN), 0.22) * q.z * pom;
    float lod = log2(max(length(px.xz), length(py.xz)) * q.x * float(textureSize(terAlb, 0).x) + 1e-6);
    vec2 uvp = p.xz * k;
    float kn = texture(amNoise, uvp * 0.09 + float(i0) * 0.37).b * 7.0;
    float ki = floor(kn) + (fract(kn) > 0.5 ? 1.0 : 0.0);
    vec2 h0 = fract(sin(vec2(3.17, 7.31) * (ki + 1.0 + float(i0))) * 43.7);
    float t0 = (h0.x - 0.5) * 0.7; mat2 r0 = mat2(cos(t0), sin(t0), -sin(t0), cos(t0));
    float layer = 1.0 / float(TER_POM), z = 1.0, prev = 1.0, hp = 1.0, hh = 1.0;
    vec2 at = vec2(0.0);
    float j = amIgn(gl_FragCoord.xy) * layer;
    z -= j;
    for (int i = 0; i < TER_POM; i++) {
      at = -slope * (1.0 - z);
      hh = textureLod(terAlb, vec3(r0 * (uvp + at * k) + h0, float(i0)), lod).a;
      if (hh >= z) break;
      prev = z; hp = hh; z -= layer;
    }
    float c = clamp((prev - hp) / max((prev - hp) + (hh - z), 1e-4), 0.0, 1.0);
    p.xz += -slope * (1.0 - mix(prev, z, c));
  }
  #endif

  TerTex t0; terLayerAt(i0, p, px, py, steep, dist, mid, farther, t0);
  vec4 a = t0.a; vec3 g = t0.g, r = t0.r; float snow = terLay[i0].w;
  if (w1 > 0.02) {
    TerTex t1; terLayerAt(i1, p, px, py, steep, dist, mid, farther, t1);
    // Close up stones and tufts stick out of the layer that covers their surroundings, from afar both blend like paint
    float soft = smoothstep(12.0, 90.0, dist), sharp = mix(2.6, 1.0, soft);
    // tufts and stones of a hand's to a step's width fray the border
    float torn = (texture(amNoise, ra / 4.7 + 0.3).r - 0.5) * 0.95 + (texture(amNoise, rb / 1.37).r - 0.5) * 0.65;
    torn *= (1.0 - soft) * (i0 < i1 ? 1.0 : -1.0) * terTorn[max(i0, i1)];
    float e0 = (w0 - 0.5) * sharp + t0.a.a + torn, e1 = (w1 - 0.5) * sharp + t1.a.a - torn, e2 = -9.0;
    #if TER_TOP > 2
    TerTex t2;
    if (w2 > 0.06) { terLayerAt(i2, p, px, py, steep, dist, mid, farther, t2); e2 = (w2 - 0.5) * sharp + t2.a.a; }
    #endif
    float top = max(e0, max(e1, e2)) - mix(0.5, 1.0, soft);
    float b0 = mix(max(e0 - top, 0.0), w0, soft) * step(0.004, w0), b1 = mix(max(e1 - top, 0.0), w1, soft) * smoothstep(0.02, 0.06, w1), b2 = 0.0;
    float sum = b0 + b1;
    #if TER_TOP > 2
    if (w2 > 0.06) { b2 = mix(max(e2 - top, 0.0), w2, soft) * smoothstep(0.06, 0.12, w2); sum += b2; }
    #endif
    sum = 1.0 / max(sum, 1e-4); b0 *= sum; b1 *= sum; b2 *= sum;
    a = t0.a * b0 + t1.a * b1; g = t0.g * b0 + t1.g * b1; r = t0.r * b0 + t1.r * b1;
    snow = terLay[i0].w * b0 + terLay[i1].w * b1;
    #if TER_TOP > 2
    if (b2 > 0.0) { a += t2.a * b2; g += t2.g * b2; r += t2.r * b2; snow += terLay[i2].w * b2; }
    #endif
  }

  // Wheels press two darker, smoother lanes into a road
  if (s1.w > 0.25) {
    float in0 = (s1.w * 255.0 - 128.0) / 20.0;
    float lane = smoothstep(0.42, 0.12, abs(in0 - 0.72)) * smoothstep(-0.2, 0.3, in0) * (0.6 + 0.6 * n1.b);
    a.rgb *= 1.0 - 0.24 * lane; g *= 1.0 - 0.45 * lane;
    // trodden earth along the edges
    float soil = smoothstep(0.55, 0.0, abs(in0 + 0.05 + (n2.b - 0.5) * 0.5)) * (0.35 + 0.65 * texture(amNoise, p.xz / 1.7).g);
    a.rgb = mix(a.rgb, a.rgb * vec3(0.66, 0.58, 0.46), soil * 0.75);
  }
  // Tufts of one to three metres: what is left of the relief of grass and gravel once single blades are smaller than a pixel
  float tufts = (texture(amNoise, rb / 9.7 + p.y * 0.11).b - 0.5) * 0.6 + (texture(amNoise, ra / 4.1).r - 0.5) * 0.5;
  tufts *= smoothstep(10.0, 45.0, dist) * (1.0 - smoothstep(150.0, 420.0, dist)) * (1.0 - snow);
  a.rgb *= 1.0 + tufts * 0.42;
  g += vec3(tufts, 0.0, -tufts) * 0.22;
  // No meadow has one colour: blotches from metres to hundreds of metres in value, warmth and saturation
  float blot = (n1.r - 0.5) * 0.55 + (n2.g - 0.5) * 0.3 * (1.0 - farther) + (n3.g - 0.5) * 0.75;
  float calm = 1.0 - 0.75 * snow;
  a.rgb *= 1.0 + blot * 0.42 * calm;
  a.rgb = mix(a.rgb, a.rgb * vec3(1.13, 1.0, 0.78), clamp((n3.r - 0.35) * 1.1 + (n1.b - 0.5) * 0.5, 0.0, 1.0) * 0.55 * calm);
  a.rgb = mix(vec3(terLum(a.rgb)), a.rgb, 1.0 - 0.22 * n1.g * calm);
  r.g = clamp(r.g * (0.93 + 0.14 * n2.b), 0.03, 1.0);

  #ifdef TER_FOREST
  if (cover.r > 0.01) {
    float edge = smoothstep(0.25, 0.75, cover.r + (n1.b - 0.5) * 0.45 + (n2.r - 0.5) * 0.2);
    float closed = smoothstep(terLod.z * 0.5, terLod.z * 0.85, od);
    // Near the border real trees stand on dark litter, further out the woods are one surface of crowns 5 to 9 m wide
    vec3 litter = mix(vec3(0.050, 0.044, 0.022), vec3(0.036, 0.052, 0.016), smoothstep(0.38, 0.62, n1.g * 0.6 + n2.b * 0.4)) * (0.6 + 0.8 * n2.r);
    a.rgb = mix(a.rgb, litter, edge * (1.0 - closed) * 0.85);
    edge *= closed;
    if (edge > 0.0) {
      vec2 q = p.xz / 7.3 + (n2.rg - 0.5) * 0.7 + vec2(n1.b - 0.5, 0.0) * 0.9;
      float best = 9.0; vec2 dv = vec2(0.0); float id = 0.0;
      vec2 c = floor(q);
      float detail = 1.0 - smoothstep(0.7, 2.0, metre);
      if (detail > 0.0) {
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 o = c + vec2(float(x), float(y));
          vec2 h = fract(sin(vec2(dot(o, vec2(127.1, 311.7)), dot(o, vec2(269.5, 183.3)))) * 43758.5453);
          vec2 d = o + h - q; float e = dot(d, d) * (0.6 + 0.9 * fract(h.x * 7.3 + h.y));
          if (e < best) { best = e; dv = d; id = h.x; }
        }
      }
      float dome = 1.0 - clamp(best * 1.3, 0.0, 1.0);
      // Seen from outside a wood is much darker than its leaves: most of the light gets lost between the crowns
      vec3 leaf = mix(vec3(0.012, 0.023, 0.007), vec3(0.029, 0.042, 0.011), clamp((id - 0.5) * 0.7 * detail + 0.35 + 0.4 * n3.b + (n1.r - 0.5) * 0.5, 0.0, 1.0));
      leaf *= mix(0.72 + 0.7 * (texture(amNoise, p.xz / 97.0).g - 0.5), (0.45 + 0.55 * dome) * (0.7 + 0.6 * n2.r), detail);
      leaf = mix(leaf, vec3(0.40, 0.43, 0.48), snow * (0.18 + 0.30 * dome * detail));
      a.rgb = mix(a.rgb, leaf, edge);
      g = mix(g, vec3(-dv.x, 0.0, -dv.y) * 1.1 * detail + vec3(n2.r - 0.5, 0.0, n2.g - 0.5) * 0.9, edge);
      r = mix(r, vec3(mix(0.6, 0.35 + 0.65 * dome, detail), 0.86, 0.0), edge);
      snow *= 1.0 - edge * 0.85;
    }
  }
  #endif
  #ifdef TER_FIELDS
  if (od > 25.0 && dist < 9000.0) {
    // Farmland: strips of 90 by 220 m in blocks of different direction. A field belongs to the land use at its centre, so its borders stay straight.
    vec2 w0 = p.xz + 16.0 * sin(p.zx / vec2(310.0, 270.0));
    vec2 block = floor(w0 / 900.0);
    float ang = 0.35 + 0.9 * fract(dot(block, vec2(0.7548, 0.5698)) + 0.31); // src/world/terrain/wide.ts plants hedges along the same borders
    mat2 turn = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
    vec2 size = vec2(90.0, 220.0), q = turn * w0 / size;
    float row = floor(q.y); q.x += 0.4 * row;
    vec2 cell = floor(q), in1 = (0.5 - abs(q - cell - 0.5)) * size;
    vec2 centre = transpose(turn) * ((cell + 0.5 - vec2(0.4 * row, 0.0)) * size);
    float use = textureLod(terSO, vec3(1.0 - abs(mod(centre / terWide.x + 0.5, 2.0) - 1.0), 2.0), 0.0).g * smoothstep(20.0, 130.0, length(max(abs(centre) - terGeo.w, 0.0)));
    if (use > 0.4) {
      float id = fract(sin(dot(cell, vec2(127.1, 311.7)) + block.x * 3.1) * 43758.5453);
      vec3 crop = id < 0.32 ? vec3(0.098, 0.112, 0.026) : id < 0.52 ? vec3(0.140, 0.135, 0.038) : id < 0.70 ? vec3(0.250, 0.195, 0.090) : id < 0.80 ? vec3(0.300, 0.240, 0.130) : id < 0.90 ? vec3(0.120, 0.085, 0.055) : vec3(0.092, 0.110, 0.034);
      float along = dot(p.xz, vec2(cos(ang), sin(ang)));
      crop *= 0.74 + 0.30 * n1.r + 0.26 * n3.g + 0.16 * (n2.g - 0.5) + 0.10 * sin(along * 1.7) * (1.0 - smoothstep(90.0, 350.0, dist));
      // tramlines of the tractor
      crop *= 1.0 - 0.22 * smoothstep(0.35, 0.15, abs(fract(along / 18.0) - 0.5) * 18.0) * (1.0 - smoothstep(300.0, 900.0, dist));
      float border = min(in1.x, in1.y);
      float strip = 1.0 - smoothstep(1.2, 2.6, border + (n2.g - 0.5) * 1.6);
      crop = mix(crop, fract(id * 9.7) > 0.5 ? vec3(0.036, 0.050, 0.018) : vec3(0.100, 0.105, 0.045), strip);
      float k = smoothstep(0.05, 0.9, border) * (1.0 - smoothstep(0.35, 0.6, cover.r));
      a.rgb = mix(a.rgb, crop, k * 0.94);
      g *= 1.0 - k * 0.6;
      r = mix(r, vec3(0.95, 0.92, 0.0), k);
    }
  }
  #endif
  #ifdef TER_TOWN
  if (cover.b > 0.02) terTown(p, dist, n1, n2, snow, a, g, r);
  #endif

  if (under > 0.0) {
    // The way down and up again takes the warm colours first; waves focus the sun to a net of light on the shallow ground
    float down = under * (1.0 / max(sqrt(1.0 - (1.0 - pow(toCam.y / dist, 2.0)) * 0.5625), 0.3) + 1.0);
    a.rgb *= exp(-terWat.rgb * down) * 0.8;
    float shallow = smoothstep(0.03, 0.35, under) * smoothstep(2.6, 0.5, under) * terWat.w * smoothstep(60.0, 15.0, dist);
    if (shallow > 0.0) {
      float tm = amCam.w * 0.06;
      vec2 q = vTerPos.xz / 2.9;
      float c0 = texture(amNoise, q + vec2(tm, tm * 0.6)).r - texture(amNoise, q * 1.13 - vec2(tm * 0.9, tm * 0.4) + 0.4).g;
      float c1 = texture(amNoise, q * 0.83 + vec2(-tm, tm * 0.8) + 0.7).b - texture(amNoise, q * 0.97 + vec2(tm * 0.5, -tm)).r;
      float net = pow(1.0 - min(abs(c0) * 1.4, 1.0), 4.0) + pow(1.0 - min(abs(c1) * 1.4, 1.0), 4.0);
      a.rgb *= 1.0 + shallow * (net * 0.55 - 0.32);
    }
  }
  terSnow = snow;
  terAlbedo = a.rgb; terHgt = a.a; terGrad = g; terSurf = r;
  if (terRing.w > 0.0) {
    float d = abs(length(vTerPos.xz - terRing.xy) - terRing.z);
    float line = 1.0 - smoothstep(0.0, max(dist * 0.0035, 0.02), d);
    terAlbedo = mix(terAlbedo, vec3(1.0, 0.75, 0.2), line * terRing.w);
  }
}
`;

/** After the normal is known: wetness, puddles, normal of the detail. Uses the same look as the material patch for other surfaces. */
const NORMAL_STAGE = /* glsl */ `
{
  vec3 nw = terN;
  vec3 g = terGrad;
  float wet = amExpo.z;
  // damp sand above the water line
  float shore = terLod.w > -1e5 ? (1.0 - smoothstep(0.15, 0.75, vTerPos.y - terLod.w + (terHgt - 0.5) * 0.25)) : 0.0;
  float damp = max(wet * mix(0.6, 1.0, clamp(nw.y, 0.0, 1.0)), shore) * (1.0 - terSnow);
  if (damp > 0.0) {
    float level = smoothstep(0.90, 0.995, nw.y);
    vec2 qr = mat2(0.8, 0.6, -0.6, 0.8) * vTerPos.xz; // turned against each other the noises do not repeat as a grid
    float pn = texture(amNoise, vTerPos.xz / 53.0).g * 0.36 + texture(amNoise, qr / 11.3).r * 0.32 + texture(amNoise, qr / 2.3).g * 0.12 + (1.0 - terHgt) * 0.2 + smoothstep(0.3, 0.7, terFlow) * 0.12;
    // grass and litter let the water through, only packed or sealed ground keeps it
    float rim = 0.71 - wet * 0.12 + terDrain * 0.15;
    float puddle = wet > 0.0 ? level * smoothstep(rim - 0.015, rim + 0.085, pn) * (1.0 - terSnow) : 0.0;
    float porous = clamp(terSurf.g * 1.3 - 0.2, 0.0, 1.0);
    diffuseColor.rgb *= mix(1.0, mix(0.85, 0.45, porous), max(damp, puddle));
    roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.5 + 0.05, damp * (wet > 0.0 ? 1.0 : 0.35));
    roughnessFactor = mix(roughnessFactor, 0.045, puddle);
    g *= 1.0 - 0.93 * puddle;
    #if AM_QUALITY > 0
    float close = 1.0 - smoothstep(5.0, 16.0, distance(vTerPos, terCam));
    if (puddle > 0.0 && close > 0.0 && amFogC.w > 0.0) {
      vec2 q = vTerPos.xz * 5.5; vec2 ic = floor(q);
      float h = amHash(vec3(ic, 7.0)); float ph = fract(amCam.w * 1.3 + h);
      vec2 d = fract(q) - 0.5 - (vec2(h, fract(h * 17.0)) - 0.5) * 0.4;
      float r = length(d); float ring = sin((r - ph * 0.5) * 55.0) * smoothstep(0.06, 0.0, abs(r - ph * 0.5)) * (1.0 - ph);
      g.xz += d / max(r, 1e-3) * ring * 0.5 * amFogC.w * puddle * close;
    }
    #endif
  }
  nonPerturbedNormal = normalize(mat3(viewMatrix) * nw);
  normal = normalize(mat3(viewMatrix) * (nw + g - nw * dot(nw, g)));
}
`;

const AO_STAGE = /* glsl */ `
{
  // Large scale occlusion of valleys. Inside the baked light volume the probes know better.
  vec3 pv = (vTerPos - amPrMin.xyz) * amPrInv.xyz;
  vec3 pe = (0.5 - abs(pv - 0.5)) * amPrDim.xyz;
  float baked = amPrMin.w < 0.5 ? 0.0 : clamp(min(min(pe.x, pe.y), pe.z), 0.0, 1.0);
  float open = mix(terSky, 1.0, baked), ao = mix(1.0, terSurf.r, 0.85) * open;
  // What hides the sky is ground itself, half of it in the sun: canyons glow in the colour of their walls
  vec3 walls = (1.0 - open) * terSurf.r * terAlbedo;
  reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * (ao + walls * 0.6) + walls * diffuseColor.rgb * RECIPROCAL_PI * amSunCol.rgb * (0.16 + 0.3 * max(amSun.y, 0.0));
  float nv = saturate(dot(geometryNormal, geometryViewDir));
  reflectedLight.indirectSpecular *= computeSpecularOcclusion(nv, ao, material.roughness);
}
`;

const swap = (src: string, find: string, by: string): string => {
  if (!src.includes(find)) throw new Error(`terrain shader: ${find} is missing`);
  return src.replace(find, () => by);
};

type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> };

export function injectSurface(shader: Shader, uniforms: TerrainUniforms): void {
  Object.assign(shader.uniforms, uniforms);
  let v = shader.vertexShader;
  v = swap(v, '#include <common>', `#include <common>\n${VERTEX_PARS}`);
  v = swap(v, '#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);');
  v = swap(v, '#include <begin_vertex>', 'vec3 transformed = terPosition();\nvTerPos = transformed;');
  v = swap(v, '#include <project_vertex>', `#include <project_vertex>\n${FAR_ORDER}`);
  shader.vertexShader = v;
  let f = shader.fragmentShader;
  // The functions use amNoise and helpers of the material patch, which end up right in front of main()
  f = swap(f, '#include <map_fragment>', 'terShade();\ndiffuseColor.rgb = terAlbedo;');
  f = swap(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = terSurf.g;');
  f = swap(f, '#include <metalnessmap_fragment>', 'float metalnessFactor = terSurf.b;');
  f = swap(f, '#include <normal_fragment_maps>', NORMAL_STAGE);
  // The sun reaches a slope only where neither the cascades nor the baked shadow of the mountains is in the way
  f = swap(f, '#include <lights_fragment_begin>', `// ...and shadows of clouds blur into each other far away
#define amCloud(p) (mix(amCloud(p), 0.85, smoothstep(1800.0, 6000.0, distance(p, terCam))) * terSun)
#include <lights_fragment_begin>`);
  // Rough ground shades itself at grazing angles. Without this every meadow turns white towards the sun.
  f = swap(f, '#include <lights_physical_fragment>', `#include <lights_physical_fragment>
material.specularF90 = clamp(1.4 - 1.3 * material.roughness, 0.15, 1.0);`);
  f = swap(f, '#include <lights_fragment_end>', `#include <lights_fragment_end>\n${AO_STAGE}`);
  shader.fragmentShader = f;
}
/**
 * GLSL that uses the declarations of the material patch can only stand behind them, right in front of main().
 * Call after Engine.materials.patch.
 */
export function lateFunctions(m: THREE.Material, code: string): void {
  const patched = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    patched.call(m, s, r);
    s.fragmentShader = s.fragmentShader.replace(/void\s+main\s*\(\s*(void)?\s*\)/, (main) => `${code}\n${main}`);
  };
}

export function injectDepth(shader: Shader, uniforms: TerrainUniforms): void {
  Object.assign(shader.uniforms, uniforms);
  let v = shader.vertexShader;
  v = swap(v, '#include <common>', `#include <common>\n${VERTEX_PARS}`);
  v = swap(v, '#include <begin_vertex>', 'vec3 transformed = terPosition();\nvTerPos = transformed;');
  // The caster stands back by about a step of the lattice. Slopes a low sun only grazes would otherwise be lit and shaded triangle by triangle.
  v = swap(v, '#include <project_vertex>', '#include <project_vertex>\nmvPosition.z -= 0.4 + 0.35 * terPatch.z * terGeo.x;\ngl_Position = projectionMatrix * mvPosition;');
  shader.vertexShader = v;
}
