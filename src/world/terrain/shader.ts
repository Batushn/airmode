// GLSL of the terrain. Injected into MeshStandardMaterial and MeshDepthMaterial before Engine.materials.patch adds light, shadows and haze.
//
// Ground is one function h(x, z) on a global lattice whose cells are the samples of the collision heightfield: exact samples inside the
// playable square, mirrored samples blending into the wide map outside. All levels of detail and both materials evaluate the same function,
// which is why there are neither cracks nor seams.
import * as THREE from 'three';

export interface TerrainUniforms {
  /** cell, size, samples per side, half size */
  terGeo: THREE.IUniform<THREE.Vector4>;
  /** size and samples of the wide map, width of the blend at the border, canopy height */
  terWide: THREE.IUniform<THREE.Vector4>;
  /** finest range in metres, start of the morph 0..1, far distance clamp, water level for wet sand (or -1e6) */
  terLod: THREE.IUniform<THREE.Vector4>;
  terCam: THREE.IUniform<THREE.Vector3>;
  terH: THREE.IUniform<THREE.Texture | null>;
  terHO: THREE.IUniform<THREE.Texture | null>;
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
  /** brush ring of the editor: x, z, radius, strength (0 off) */
  terRing: THREE.IUniform<THREE.Vector4>;
}

const VERTEX_PARS = /* glsl */ `
attribute vec4 terPatch; // lattice origin xz, lattice step
uniform vec4 terGeo; uniform vec4 terWide; uniform vec4 terLod; uniform vec3 terCam;
uniform highp sampler2D terH; uniform highp sampler2D terHO;
#ifdef TER_FOREST
uniform highp sampler2DArray terSO;
#endif
varying highp vec3 vTerPos;
#ifdef TER_FOREST
float terCanopy(vec2 xz) {
  vec2 q = floor(xz / 7.0);
  return 0.62 + 0.38 * fract(sin(dot(mod(q, 811.0), vec2(12.9898, 78.233))) * 43758.5453);
}
#endif
float terWideH(vec2 xz) {
  // manual bilinear: 32 bit floats are not filterable everywhere and 16 bits would show steps
  float m = terWide.y - 1.0;
  vec2 f = clamp((xz / terWide.x + 0.5) * m, vec2(0.0), vec2(m - 0.001));
  // beyond the wide map the land goes on mirrored
  vec2 g = xz / terWide.x + 0.5;
  f = clamp((1.0 - abs(mod(g, 2.0) - 1.0)) * m, vec2(0.0), vec2(m - 0.001));
  ivec2 i = ivec2(f); vec2 t = f - vec2(i);
  t = t * t * (3.0 - 2.0 * t) * 0.35 + t * 0.65;
  float a = texelFetch(terHO, i, 0).r, b = texelFetch(terHO, i + ivec2(1, 0), 0).r;
  float c = texelFetch(terHO, i + ivec2(0, 1), 0).r, d = texelFetch(terHO, i + ivec2(1, 1), 0).r;
  float h = mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
  #ifdef TER_FOREST
    float cover = textureLod(terSO, vec3((f + 0.5) / terWide.y, 2.0), 0.0).r;
    h += cover * terWide.w * terCanopy(xz);
  #endif
  return h;
}
float terHeight(vec2 lat) {
  float m = terGeo.z - 1.0;
  vec2 e = max(max(-lat, lat - m), 0.0);
  float od = length(e) * terGeo.x;
  float inner = 0.0;
  if (od < terWide.z || od == 0.0) {
    vec2 q = abs(lat); q = m - abs(mod(q, 2.0 * m) - m);
    inner = texelFetch(terH, ivec2(q + 0.5), 0).r;
    if (od == 0.0) return inner;
  }
  return mix(inner, terWideH(lat * terGeo.x - terGeo.w), smoothstep(0.0, terWide.z, od));
}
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
  return vec3(xz.x, h, xz.y);
}
`;

const FRAGMENT_PARS = /* glsl */ `
varying highp vec3 vTerPos;
uniform vec4 terGeo; uniform highp vec4 terWide; uniform vec4 terLod; uniform highp vec3 terCam; uniform vec4 terRing;
uniform sampler2D terF; uniform sampler2D terFO;
uniform highp sampler2DArray terS; uniform highp sampler2DArray terSO;
uniform highp sampler2DArray terAlb; uniform highp sampler2DArray terNrm; uniform highp sampler2DArray terArm;
uniform vec4 terLay[6]; uniform vec3 terTint[6]; uniform vec4 terAvg[6];

vec3 terAlbedo; vec3 terGrad; vec3 terSurf; float terHgt; vec3 terN; float terSun; float terSky; float terFlow; float terSnow;

struct TerTex { vec4 a; vec3 g; vec3 r; };
float terLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

// One projection of one layer. Every few repeats another copy, shifted and slightly turned, takes over where the heights agree.
void terFetch(float l, vec2 uv, vec2 dx, vec2 dy, float turn, bool full, out vec4 a, out vec2 g, out vec3 r) {
  float k = texture(amNoise, uv * 0.043 + l * 0.37).b * 7.0;
  float i = floor(k), f = k - i;
  vec2 h0 = fract(sin(vec2(3.17, 7.31) * (i + 1.0 + l)) * 43.7), h1 = fract(sin(vec2(3.17, 7.31) * (i + 2.0 + l)) * 43.7);
  float t0 = (h0.x - 0.5) * turn, t1 = (h1.x - 0.5) * turn;
  mat2 r0 = mat2(cos(t0), sin(t0), -sin(t0), cos(t0)), r1 = mat2(cos(t1), sin(t1), -sin(t1), cos(t1));
  bool first = f < 0.62, second = f > 0.38;
  vec4 a0 = vec4(0.0), a1 = vec4(0.0);
  vec2 u0 = r0 * uv + h0, u1 = r1 * uv + h1;
  if (first) a0 = textureGrad(terAlb, vec3(u0, l), r0 * dx, r0 * dy);
  if (second) a1 = textureGrad(terAlb, vec3(u1, l), r1 * dx, r1 * dy);
  float m = !second ? 0.0 : !first ? 1.0 : smoothstep(0.3, 0.7, (f - 0.38) / 0.24 + (a1.a - a0.a) * 0.7);
  a = mix(a0, a1, m);
  g = vec2(0.0); r = vec3(1.0, terAvg[int(l)].w, 0.0);
  if (full) {
    // normal and roughness come from the stronger copy only
    vec2 u = m > 0.5 ? u1 : u0; mat2 q = m > 0.5 ? r1 : r0;
    vec2 t = textureGrad(terNrm, vec3(u, l), q * dx, q * dy).xy * 2.0 - 1.0;
    g = transpose(q) * (t / max(sqrt(max(1.0 - dot(t, t), 0.0)), 0.3));
    r = textureGrad(terArm, vec3(u, l), q * dx, q * dy).rgb;
  }
}

void terProject(float l, highp vec3 p, vec3 px, vec3 py, float inv, float steep, vec3 n, float turn, bool full, out TerTex o) {
  o.a = vec4(0.0); o.g = vec3(0.0); o.r = vec3(0.0);
  vec4 a; vec2 g; vec3 r;
  if (steep < 1.0) {
    vec2 k = vec2(inv, -inv);
    terFetch(l, p.xz * k, px.xz * k, py.xz * k, turn, full, a, g, r);
    o.a = a * (1.0 - steep); o.r = r * (1.0 - steep); o.g = vec3(g.x, 0.0, -g.y) * (1.0 - steep);
  }
  if (steep > 0.0) {
    vec2 s = vec2(n.x < 0.0 ? -1.0 : 1.0, n.z < 0.0 ? -1.0 : 1.0);
    float side = smoothstep(0.42, 0.58, abs(n.x) / max(abs(n.x) + abs(n.z), 1e-3));
    if (side > 0.0) { vec2 k = vec2(-s.x, 1.0) * inv; terFetch(l, p.zy * k, px.zy * k, py.zy * k, 0.0, full, a, g, r); float w = steep * side; o.a += a * w; o.r += r * w; o.g += vec3(0.0, g.y, -s.x * g.x) * w; }
    if (side < 1.0) { vec2 k = vec2(s.y, 1.0) * inv; terFetch(l, p.xy * k, px.xy * k, py.xy * k, 0.0, full, a, g, r); float w = steep * (1.0 - side); o.a += a * w; o.r += r * w; o.g += vec3(s.y * g.x, g.y, 0.0) * w; }
  }
}

void terLayerAt(int i, highp vec3 p, vec3 px, vec3 py, float steep, float dist, float mid, float farther, out TerTex o) {
  float l = float(i);
  vec4 q = terLay[i];
  if (farther < 1.0) terProject(l, p, px, py, q.x, steep, terN, 0.7, true, o);
  else { o.a = vec4(terAvg[i].rgb, 0.5); o.g = vec3(0.0); o.r = vec3(1.0, terAvg[i].w, 0.0); }
  if (mid > 0.0) {
    // The same picture again, much larger: keeps structure at distances where the fine one has become a flat average
    TerTex b;
    float inv = q.x * 0.137;
    terProject(l, p + 13.7, px, py, inv, steep, terN, 1.4, true, b);
    vec3 avg = max(terAvg[i].rgb, vec3(0.004));
    vec3 ratio = clamp(b.a.rgb / avg, 0.35, 2.2);
    o.a.rgb = mix(o.a.rgb, avg, farther) * mix(vec3(1.0), ratio, mid * 0.85);
    o.a.a = mix(o.a.a, b.a.a, mid * 0.5);
    o.g = mix(o.g * (1.0 - farther), b.g, mid * 0.6);
    o.r.r = mix(o.r.r, b.r.r, mid * 0.6);
  }
  o.a.rgb *= terTint[i];
  o.r.g = clamp(o.r.g * q.y, 0.03, 1.0);
}

void terShade() {
  highp vec3 p = vTerPos;
  highp vec3 toCam = terCam - p;
  float dist = length(toCam);
  vec3 px = dFdx(p), py = dFdy(p);
  // where we are: inside, in the blend zone, or on the wide map
  vec2 uv = p.xz / terGeo.y + 0.5;
  vec2 tile = mod(floor(uv), 2.0);
  vec2 flip = 1.0 - 2.0 * tile;
  vec2 muv = 1.0 - abs(mod(uv, 2.0) - 1.0);
  float od = length(max(abs(p.xz) - terGeo.w, 0.0));
  float wide = smoothstep(0.0, terWide.z, od);
  vec4 n1 = texture(amNoise, p.xz / 61.0), n2 = texture(amNoise, (p.xz + p.y * vec2(0.4, 0.7)) / 8.3), n3 = texture(amNoise, p.zx / 430.0);
  vec4 f = vec4(0.0); vec4 s0 = vec4(0.0), s1 = vec4(0.0), cover = vec4(0.0);
  // borders of the layers fray at the scale of tufts, not of splat texels
  vec2 fray = (n2.rg - 0.5) * 1.5 / terGeo.y;
  if (wide < 1.0) {
    f = texture(terF, muv * ((terGeo.z - 1.0) / terGeo.z) + 0.5 / terGeo.z);
    f.xy *= flip;
    s0 = texture(terS, vec3(muv + fray, 0.0)); s1 = texture(terS, vec3(muv + fray, 1.0));
  }
  if (wide > 0.0) {
    vec2 g = p.xz / terWide.x + 0.5;
    vec2 gf = 1.0 - 2.0 * mod(floor(g), 2.0);
    vec2 gm = 1.0 - abs(mod(g, 2.0) - 1.0);
    vec4 fo = texture(terFO, gm * ((terWide.y - 1.0) / terWide.y) + 0.5 / terWide.y);
    fo.xy *= gf;
    vec2 go = gm + (n1.rg - 0.5) * 26.0 / terWide.x;
    f = mix(f, fo, wide);
    s0 = mix(s0, texture(terSO, vec3(go, 0.0)), wide); s1 = mix(s1, texture(terSO, vec3(go, 1.0)), wide);
    cover = texture(terSO, vec3(go, 2.0)) * wide;
    s1.w *= 1.0 - wide;
  }
  terN = normalize(vec3(-f.x, 1.0, -f.y));
  terSun = f.z; terSky = f.w; terFlow = s1.z;

  // the two (three) strongest layers
  float w[6]; w[0] = s0.x; w[1] = s0.y; w[2] = s0.z; w[3] = s0.w; w[4] = s1.x; w[5] = s1.y;
  int i0 = 0, i1 = 0, i2 = 0; float w0 = -1.0, w1 = -1.0, w2 = -1.0;
  for (int i = 0; i < TER_LAYERS; i++) {
    if (w[i] > w0) { w2 = w1; i2 = i1; w1 = w0; i1 = i0; w0 = w[i]; i0 = i; }
    else if (w[i] > w1) { w2 = w1; i2 = i1; w1 = w[i]; i1 = i; }
    else if (w[i] > w2) { w2 = w[i]; i2 = i; }
  }
  float steep = smoothstep(0.66, 0.54, terN.y);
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
    float kn = texture(amNoise, uvp * 0.043 + float(i0) * 0.37).b * 7.0;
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
    float sharp = mix(5.0, 1.6, farther);
    float e0 = (w0 - 0.5) * sharp + t0.a.a, e1 = (w1 - 0.5) * sharp + t1.a.a, e2 = -9.0;
    // a crown of grass or a stone sticks out of the layer that covers its surroundings
    #if TER_TOP > 2
    TerTex t2;
    if (w2 > 0.06) { terLayerAt(i2, p, px, py, steep, dist, mid, farther, t2); e2 = (w2 - 0.5) * sharp + t2.a.a; }
    #endif
    float top = max(e0, max(e1, e2)) - mix(0.28, 0.9, farther);
    float b0 = max(e0 - top, 0.0) * step(0.004, w0), b1 = max(e1 - top, 0.0) * smoothstep(0.02, 0.06, w1), b2 = 0.0;
    float sum = b0 + b1;
    #if TER_TOP > 2
    if (w2 > 0.06) { b2 = max(e2 - top, 0.0) * smoothstep(0.06, 0.12, w2); sum += b2; }
    #endif
    sum = 1.0 / max(sum, 1e-4); b0 *= sum; b1 *= sum; b2 *= sum;
    a = t0.a * b0 + t1.a * b1; g = t0.g * b0 + t1.g * b1; r = t0.r * b0 + t1.r * b1;
    snow = terLay[i0].w * b0 + terLay[i1].w * b1;
    #if TER_TOP > 2
    if (b2 > 0.0) { a += t2.a * b2; g += t2.g * b2; r += t2.r * b2; snow += terLay[i2].w * b2; }
    #endif
  }

  // No meadow has one colour: blotches from metres to hundreds of metres in value, warmth and saturation
  float blot = (n1.r - 0.5) * 0.55 + (n2.g - 0.5) * 0.3 * (1.0 - farther) + (n3.g - 0.5) * 0.75;
  float calm = 1.0 - 0.75 * snow;
  a.rgb *= 1.0 + blot * 0.42 * calm;
  a.rgb = mix(a.rgb, a.rgb * vec3(1.13, 1.0, 0.78), clamp((n3.r - 0.35) * 1.1 + (n1.b - 0.5) * 0.5, 0.0, 1.0) * 0.55 * calm);
  a.rgb = mix(vec3(terLum(a.rgb)), a.rgb, 1.0 - 0.22 * n1.g * calm);
  r.g = clamp(r.g * (0.93 + 0.14 * n2.b), 0.03, 1.0);

  #ifdef TER_FOREST
  if (cover.r > 0.01) {
    // Closed forest seen from outside: crowns of 5 to 9 m as a displaced, bumpy surface
    float edge = clamp((cover.r - 0.5 + (n1.b - 0.5) * 0.5 + (n2.r - 0.5) * 0.35) * 3.5 + 0.5, 0.0, 1.0);
    if (edge > 0.0) {
      vec2 q = p.xz / 7.3;
      float best = 9.0, second = 9.0; vec2 dv = vec2(0.0); float id = 0.0;
      vec2 c = floor(q);
      float detail = 1.0 - smoothstep(900.0, 2200.0, dist);
      if (detail > 0.0) {
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 o = c + vec2(float(x), float(y));
          vec2 h = fract(sin(vec2(dot(o, vec2(127.1, 311.7)), dot(o, vec2(269.5, 183.3)))) * 43758.5453);
          vec2 d = o + 0.2 + 0.6 * h - q; float e = dot(d, d);
          if (e < best) { second = best; best = e; dv = d; id = h.x; } else if (e < second) second = e;
        }
      }
      float rr = sqrt(best);
      float gap = smoothstep(0.0, 0.32, sqrt(second) - rr);
      vec3 leaf = mix(vec3(0.018, 0.034, 0.012), vec3(0.052, 0.068, 0.020), clamp(id * 0.8 * detail + 0.45 * n3.b + (n1.r - 0.5) * 0.6, 0.0, 1.0));
      leaf *= mix(0.62, mix(0.3, 1.12, gap) * (1.1 - rr * 0.35), detail);
      a.rgb = mix(a.rgb, leaf, edge);
      g = mix(g, vec3(-dv.x, 0.0, -dv.y) * 1.9 * detail + vec3(n2.r - 0.5, 0.0, n2.g - 0.5) * 0.8, edge);
      r = mix(r, vec3(mix(0.55, 0.25 + 0.75 * gap, detail), 0.86, 0.0), edge);
      terSnow = 0.0; snow *= 1.0 - edge * 0.85;
    }
  }
  #endif
  #ifdef TER_FIELDS
  if (cover.g > 0.02) {
    // Farmland: strips of 90 by 220 m in blocks of different direction, each with its own crop
    vec2 w0 = p.xz + (n3.rg - 0.5) * 160.0;
    vec2 block = floor(w0 / 900.0);
    float ang = 0.35 + 0.9 * fract(sin(dot(block, vec2(41.3, 289.1))) * 437.5);
    vec2 q = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * w0 / vec2(90.0, 220.0);
    q.x += 0.4 * floor(q.y);
    vec2 cell = floor(q), in1 = (0.5 - abs(q - cell - 0.5)) * vec2(90.0, 220.0);
    float id = fract(sin(dot(cell, vec2(127.1, 311.7)) + block.x * 3.1) * 43758.5453);
    vec3 crop = id < 0.3 ? vec3(0.052, 0.088, 0.020) : id < 0.52 ? vec3(0.095, 0.118, 0.033) : id < 0.7 ? vec3(0.225, 0.180, 0.082) : id < 0.84 ? vec3(0.112, 0.078, 0.050) : vec3(0.070, 0.098, 0.028);
    float rows = sin(dot(p.xz, vec2(cos(ang), sin(ang))) * 1.7) * (1.0 - smoothstep(120.0, 500.0, dist));
    crop *= 0.84 + 0.32 * n1.r + 0.07 * rows;
    // tracks and hedges along the borders
    float border = min(in1.x, in1.y);
    float hedge = (1.0 - smoothstep(2.0, 4.5, border + (n2.g - 0.5) * 3.0)) * step(0.45, fract(id * 9.7) + n1.g * 0.3);
    crop = mix(crop, vec3(0.028, 0.042, 0.014), hedge);
    float k = smoothstep(0.35, 0.6, cover.g + (n1.g - 0.5) * 0.25);
    a.rgb = mix(a.rgb, crop, k * 0.92);
    g = mix(g, vec3(0.0), k * 0.5);
    r = mix(r, vec3(mix(1.0, 0.7, hedge), 0.92, 0.0), k);
  }
  #endif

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
    float pn = texture(amNoise, vTerPos.xz / 9.0).r * 0.55 + texture(amNoise, vTerPos.xz / 2.3).g * 0.15 + (1.0 - terHgt) * 0.3 + smoothstep(0.3, 0.7, terFlow) * 0.12;
    float puddle = wet > 0.0 ? level * smoothstep(0.76 - wet * 0.26, 0.82 - wet * 0.2, pn) * (1.0 - terSnow) : 0.0;
    float porous = clamp(terSurf.g * 1.3 - 0.2, 0.0, 1.0);
    diffuseColor.rgb *= mix(1.0, mix(0.85, 0.45, porous), max(damp, puddle));
    roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.5 + 0.05, damp);
    roughnessFactor = mix(roughnessFactor, 0.045, puddle);
    g *= 1.0 - 0.93 * puddle;
    #if AM_QUALITY > 0
    if (puddle > 0.0 && amFogC.w > 0.0) {
      vec2 q = vTerPos.xz * 5.5; vec2 ic = floor(q);
      float h = amHash(vec3(ic, 7.0)); float ph = fract(amCam.w * 1.3 + h);
      vec2 d = fract(q) - 0.5 - (vec2(h, fract(h * 17.0)) - 0.5) * 0.4;
      float r = length(d); float ring = sin((r - ph * 0.5) * 55.0) * smoothstep(0.06, 0.0, abs(r - ph * 0.5)) * (1.0 - ph);
      g.xz += d / max(r, 1e-3) * ring * 0.5 * amFogC.w * puddle;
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
  float ao = mix(1.0, terSurf.r, 0.85) * mix(terSky, 1.0, baked);
  reflectedLight.indirectDiffuse *= ao;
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
  v = swap(v, '#include <project_vertex>', `#include <project_vertex>\n${FAR_CLAMP}`);
  shader.vertexShader = v;
  let f = shader.fragmentShader;
  // The functions use amNoise and helpers of the material patch, which end up right in front of main()
  f = swap(f, '#include <map_fragment>', 'terShade();\ndiffuseColor.rgb = terAlbedo;');
  f = swap(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = terSurf.g;');
  f = swap(f, '#include <metalnessmap_fragment>', 'float metalnessFactor = terSurf.b;');
  f = swap(f, '#include <normal_fragment_maps>', NORMAL_STAGE);
  // The sun reaches a slope only where neither the cascades nor the baked shadow of the mountains is in the way
  f = swap(f, '#include <lights_fragment_begin>', '#define amCloud(p) (amCloud(p) * terSun)\n#include <lights_fragment_begin>');
  f = swap(f, '#include <lights_fragment_end>', `#include <lights_fragment_end>\n${AO_STAGE}`);
  shader.fragmentShader = f;
}
/** Runs after the patch: puts the terrain functions between the declarations of the patch and main(). */
export function injectFunctions(shader: Shader): void {
  shader.fragmentShader = shader.fragmentShader.replace(/void\s+main\s*\(\s*(void)?\s*\)/, (m) => `${FRAGMENT_PARS}\n${m}`);
}

/** Scenery beyond the far plane is drawn at the far plane instead of being cut off. */
const FAR_CLAMP = /* glsl */ `
#ifdef USE_REVERSED_DEPTH_BUFFER
  gl_Position.z = max(gl_Position.z, 1e-7 * gl_Position.w);
#elif !defined(USE_LOGARITHMIC_DEPTH_BUFFER)
  gl_Position.z = min(gl_Position.z, 0.999999 * gl_Position.w);
#endif
`;

export function injectDepth(shader: Shader, uniforms: TerrainUniforms): void {
  Object.assign(shader.uniforms, uniforms);
  let v = shader.vertexShader;
  v = swap(v, '#include <common>', `#include <common>\n${VERTEX_PARS}`);
  v = swap(v, '#include <begin_vertex>', 'vec3 transformed = terPosition();\nvTerPos = transformed;');
  shader.vertexShader = v;
}
