// From the HDR views to the finished picture: ambient occlusion, bloom, light shafts, motion blur, lens, tone curve, anti-aliasing.
import * as THREE from 'three';
import { SMAABlendShader, SMAAEdgesShader, SMAAWeightsShader } from 'three/examples/jsm/shaders/SMAAShader.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import type { FrameBlock } from './frame';
import { FRAME_GLSL } from './frame';
import { HDR_GLSL, NOISE_GLSL } from './glsl';
import type { GpuTimer } from './gpu-timer';
import type { Lens } from './lens';
import { LUT_GLSL } from './lut';

export type DepthMode = 'reversed' | 'standard' | 'log';
export const FULLSCREEN_VERTEX = 'varying highp vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const HALF: THREE.RenderTargetOptions = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
const LDR: THREE.RenderTargetOptions = { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };

type Uniforms = Record<string, THREE.IUniform>;

/** Draws full screen shaders. */
export class Screen {
  /** Never used by the shaders, but three expects a projection. */
  private camera = new THREE.OrthographicCamera();
  private geometry = new THREE.BufferGeometry();
  private mesh: THREE.Mesh;
  constructor(readonly renderer: THREE.WebGLRenderer, private frame: FrameBlock) {
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    // The SMAA shaders of three expect uv.
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    this.mesh = new THREE.Mesh(this.geometry);
    this.mesh.frustumCulled = false;
    this.mesh.matrixWorldAutoUpdate = false;
  }
  material(name: string, fragmentShader: string, uniforms: Uniforms = {}, defines: Record<string, string | number> = {}, vertexShader = FULLSCREEN_VERTEX): THREE.ShaderMaterial {
    const m = new THREE.ShaderMaterial({ name, vertexShader, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    if (fragmentShader.includes('AmFrame')) this.frame.attach(m);
    return m;
  }
  /** rect: part of the canvas to fill when there is no target. */
  draw(m: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null, rect?: { x: number; y: number; w: number; h: number }): void {
    this.mesh.material = m;
    m.uniformsNeedUpdate = true;
    if (!target && rect) this.renderer.setViewport(rect.x, rect.y, rect.w, rect.h);
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.mesh, this.camera);
  }
  dispose(): void { this.geometry.dispose(); }
}

const depthGlsl = (mode: DepthMode) => /* glsl */ `
uniform vec4 uDepth;
#define FAR_DEPTH(d) ${mode === 'reversed' ? '((d) <= 0.0)' : '((d) >= 1.0)'}
float viewZ(float d) { return ${mode === 'log' ? 'exp2(d * uDepth.w) - 1.0' : 'uDepth.z / max(uDepth.x + uDepth.y * d, 1e-9)'}; }
`;

/** Maps picture coordinates to view rays and back to the pixels of the drawn views. */
const LENS_GLSL = /* glsl */ `
uniform vec4 uLens; // k (< 0: flat), radius of the corner, aspect.xy / diagonal  (flat: tangents of the half angles in zw)
uniform mat3 uView[2]; uniform vec4 uExt[2]; // camera -> view, extents: left, bottom, 1 / width, 1 / height
vec3 lensDir(vec2 p) {
  if (uLens.x < -0.5) return vec3(p * uLens.zw, -1.0);
  vec2 q = p * uLens.zw;
  float l = max(length(q), 1e-6), r = l * uLens.y;
  float th = uLens.x > 1e-3 ? atan(uLens.x * r) / uLens.x : r;
  return vec3(q * (sin(th) / l), -cos(th));
}
#if VIEWS == 2
  #define VIEW_OF(d) ((d).x < 0.0 ? 0 : 1)
#else
  #define VIEW_OF(d) 0
#endif
vec2 viewUv(vec3 d, out int v) {
  v = VIEW_OF(d);
  vec3 q = uView[v] * d;
  return (q.xy / max(-q.z, 1e-4) - uExt[v].xy) * uExt[v].zw;
}
uniform sampler2D tColor0; uniform highp sampler2D tDepth0;
#if VIEWS == 2
  uniform sampler2D tColor1; uniform highp sampler2D tDepth1;
  vec4 sceneColor(vec2 uv, int v) { return v == 0 ? textureLod(tColor0, uv, 0.0) : textureLod(tColor1, uv, 0.0); }
  float sceneDepth(vec2 uv, int v) { return v == 0 ? textureLod(tDepth0, uv, 0.0).r : textureLod(tDepth1, uv, 0.0).r; }
#else
  vec4 sceneColor(vec2 uv, int v) { return textureLod(tColor0, uv, 0.0); }
  float sceneDepth(vec2 uv, int v) { return textureLod(tDepth0, uv, 0.0).r; }
#endif
`;

const AO_FRAGMENT = (steps: number, slices: number) => /* glsl */ `
varying highp vec2 vUv;
uniform highp sampler2D tZ; uniform vec4 uExt; uniform vec4 uSize; uniform vec3 uAo; // radius, pixels per tangent, strength
${NOISE_GLSL}
vec3 pos(vec2 uv) { float z = textureLod(tZ, uv, 0.0).r; return vec3((uExt.xy + uv / uExt.zw) * z, -z); }
void main() {
  float z = textureLod(tZ, vUv, 0.0).r;
  float rPix = uAo.x * uAo.y / z;
  if (z > 260.0 || rPix < 1.2) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
  // At grazing distance the radius in pixels is limited, the world radius shrinks with it.
  float lim = min(rPix, uSize.w * 0.14);
  float radius = uAo.x * lim / rPix; rPix = lim;
  vec3 P = pos(vUv);
  vec2 t = uSize.xy;
  vec3 r = pos(vUv + vec2(t.x, 0.0)) - P, l = P - pos(vUv - vec2(t.x, 0.0)), u = pos(vUv + vec2(0.0, t.y)) - P, d = P - pos(vUv - vec2(0.0, t.y));
  vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  vec3 V = normalize(-P);
  float n1 = amIgn(gl_FragCoord.xy), n2 = fract(n1 * 7.0 + amIgn(gl_FragCoord.yx + 17.0));
  float vis = 0.0;
  for (int s = 0; s < ${slices}; s++) {
    float phi = (float(s) + n1) * ${(Math.PI / slices).toFixed(6)};
    vec2 o = vec2(cos(phi), sin(phi));
    vec3 D = vec3(o, 0.0);
    vec3 ortho = D - V * dot(D, V);
    vec3 axis = normalize(cross(D, V));
    vec3 pn = N - axis * dot(N, axis);
    float pl = max(length(pn), 1e-4);
    float cn = clamp(dot(pn, V) / pl, -1.0, 1.0);
    float n = sign(dot(ortho, pn)) * acos(cn);
    float low0 = cos(n + 1.5707963), low1 = cos(n - 1.5707963);
    float h0 = low0, h1 = low1;
    for (int j = 0; j < ${steps}; j++) {
      float q = (float(j) + 0.15 + 0.85 * n2) / ${steps.toFixed(1)};
      vec2 off = o * max(q * q * rPix, float(j) + 1.0) * t;
      vec3 a = pos(vUv + off) - P, b = pos(vUv - off) - P;
      float la = length(a), lb = length(b);
      h0 = max(h0, mix(low0, dot(a, V) / la, clamp(1.6 - 1.6 * la / radius, 0.0, 1.0)));
      h1 = max(h1, mix(low1, dot(b, V) / lb, clamp(1.6 - 1.6 * lb / radius, 0.0, 1.0)));
    }
    float a0 = -acos(clamp(h1, -1.0, 1.0)), a1 = acos(clamp(h0, -1.0, 1.0));
    float sn = sin(n);
    vis += pl * ((cn + 2.0 * a0 * sn - cos(2.0 * a0 - n)) + (cn + 2.0 * a1 * sn - cos(2.0 * a1 - n))) * 0.25;
  }
  vis = clamp(vis / ${slices.toFixed(1)}, 0.0, 1.0);
  vis = mix(1.0, pow(vis, uAo.z), clamp((260.0 - z) / 80.0, 0.0, 1.0) * clamp(rPix - 1.2, 0.0, 1.0));
  gl_FragColor = vec4(vis, z, 0.0, 1.0);
}`;

const AO_BLUR = /* glsl */ `
varying highp vec2 vUv; uniform highp sampler2D tAo; uniform vec2 uStep;
void main() {
  vec2 c = textureLod(tAo, vUv, 0.0).rg;
  float s = c.r * 0.28, w = 0.28;
  // 1 / z is linear across a flat surface: follow its slope, so that floors and ceilings at a grazing angle are smoothed too.
  float r0 = 1.0 / c.g, rp = 1.0 / textureLod(tAo, vUv + uStep, 0.0).g - r0, rm = r0 - 1.0 / textureLod(tAo, vUv - uStep, 0.0).g;
  float slope = abs(rp) < abs(rm) ? rp : rm;
  for (int i = 1; i <= 3; i++) {
    float g = i == 1 ? 0.24 : i == 2 ? 0.17 : 0.09;
    for (int k = -1; k <= 1; k += 2) {
      vec2 a = textureLod(tAo, vUv + uStep * float(i * k), 0.0).rg;
      float q = g * max(0.0, 1.0 - abs(1.0 / a.g - r0 - slope * float(i * k)) * c.g * 40.0);
      s += a.r * q; w += q;
    }
  }
  gl_FragColor = vec4(s / w, c.g, 0.0, 1.0);
}`;

const BLOOM_FIRST = (mode: DepthMode) => /* glsl */ `
varying highp vec2 vUv; uniform vec2 uTexel;
${depthGlsl(mode)}
${HDR_GLSL}
${LENS_GLSL}
void main() {
  vec3 sum = vec3(0.0); float w = 0.0, sky = 0.0;
  for (int i = 0; i < 4; i++) {
    int v; vec2 uv = viewUv(lensDir((vUv + (vec2(float(i & 1), float(i >> 1)) - 0.5) * uTexel) * 2.0 - 1.0), v);
    vec3 c = amDecode(sceneColor(uv, v).rgb);
    float m = max(max(c.r, c.g), c.b);
    // Only what is brighter than white scatters visibly. Averages are weighted against single hot pixels.
    c *= smoothstep(0.9, 3.5, m) * min(1.0, 60.0 / max(m, 1e-3));
    float k = 1.0 / (1.0 + m * 0.35);
    sum += c * k; w += k;
    sky += FAR_DEPTH(sceneDepth(uv, v)) ? 0.25 : 0.0;
  }
  gl_FragColor = vec4(sum / w, sky);
}`;

const BLOOM_DOWN = /* glsl */ `
varying highp vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel;
void main() {
  vec2 t = uTexel;
  vec4 a = textureLod(tSrc, vUv + t * vec2(-2.0, 2.0), 0.0), b = textureLod(tSrc, vUv + t * vec2(0.0, 2.0), 0.0), c = textureLod(tSrc, vUv + t * vec2(2.0, 2.0), 0.0);
  vec4 d = textureLod(tSrc, vUv + t * vec2(-2.0, 0.0), 0.0), e = textureLod(tSrc, vUv, 0.0), f = textureLod(tSrc, vUv + t * vec2(2.0, 0.0), 0.0);
  vec4 g = textureLod(tSrc, vUv + t * vec2(-2.0, -2.0), 0.0), h = textureLod(tSrc, vUv + t * vec2(0.0, -2.0), 0.0), i = textureLod(tSrc, vUv + t * vec2(2.0, -2.0), 0.0);
  vec4 j = textureLod(tSrc, vUv + t * vec2(-1.0, 1.0), 0.0), k = textureLod(tSrc, vUv + t * vec2(1.0, 1.0), 0.0), l = textureLod(tSrc, vUv + t * vec2(-1.0, -1.0), 0.0), m = textureLod(tSrc, vUv + t * vec2(1.0, -1.0), 0.0);
  gl_FragColor = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
}`;
const BLOOM_UP = /* glsl */ `
varying highp vec2 vUv; uniform sampler2D tSrc; uniform sampler2D tBig; uniform vec2 uTexel; uniform float uSpread;
#ifdef SHAFTS
  uniform sampler2D tShaft;
#endif
void main() {
  vec2 t = uTexel;
  vec3 s = textureLod(tSrc, vUv, 0.0).rgb * 4.0;
  s += (textureLod(tSrc, vUv + vec2(t.x, 0.0), 0.0).rgb + textureLod(tSrc, vUv - vec2(t.x, 0.0), 0.0).rgb + textureLod(tSrc, vUv + vec2(0.0, t.y), 0.0).rgb + textureLod(tSrc, vUv - vec2(0.0, t.y), 0.0).rgb) * 2.0;
  s += textureLod(tSrc, vUv + t, 0.0).rgb + textureLod(tSrc, vUv - t, 0.0).rgb + textureLod(tSrc, vUv + vec2(t.x, -t.y), 0.0).rgb + textureLod(tSrc, vUv + vec2(-t.x, t.y), 0.0).rgb;
  vec4 b = textureLod(tBig, vUv, 0.0);
  vec3 o = mix(b.rgb, s / 16.0, uSpread);
  #ifdef SHAFTS
    o += textureLod(tShaft, vUv, 0.0).rgb;
  #endif
  gl_FragColor = vec4(o, b.a);
}`;

/** Light shafts: how much open sky lies between a pixel and the sun, marched over the small sky mask of the bloom chain. */
const SHAFTS = /* glsl */ `
varying highp vec2 vUv; uniform sampler2D tMask; uniform vec3 uSun; uniform vec3 uTint; uniform float uAspect;
${NOISE_GLSL}
void main() {
  vec2 d = uSun.xy - vUv;
  float len = length(d * vec2(uAspect, 1.0));
  d *= min(1.0, 0.75 / max(len, 1e-4));
  float s = 0.0, w = 0.0, j = amIgn(gl_FragCoord.xy);
  for (int i = 0; i < 22; i++) {
    float t = (float(i) + j) / 22.0;
    vec2 p = vUv + d * t;
    if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) break;
    float k = 1.0 - 0.55 * t;
    s += textureLod(tMask, p, 0.0).a * k; w += k;
  }
  float open = w > 0.0 ? s / w : 0.0;
  gl_FragColor = vec4(uTint * (open * exp(-len * 3.2) * uSun.z), 1.0);
}`;

const METER = /* glsl */ `
varying highp vec2 vUv;
${HDR_GLSL}
${LENS_GLSL}
void main() {
  float s = 0.0;
  for (int i = 0; i < 6; i++) {
    int v; vec2 uv = viewUv(lensDir((vUv + vec2(float(i % 3) - 1.0, float(i / 3) - 0.5) * vec2(0.0104, 0.0277)) * 2.0 - 1.0), v);
    s += log2(amLum(amDecode(sceneColor(uv, v).rgb)) + 0.0005);
  }
  gl_FragColor = vec4((s / 6.0 + 12.0) / 20.0);
}`;

const COMPOSITE = (mode: DepthMode) => /* glsl */ `
varying highp vec2 vUv;
${FRAME_GLSL}
${depthGlsl(mode)}
${HDR_GLSL}
${NOISE_GLSL}
${LENS_GLSL}
${LUT_GLSL}
uniform highp sampler3D tLut;
uniform vec4 uFx; // bloom, vignette, grain, chromatic aberration
uniform vec2 uWater; // drops on the lens 0..1, aspect
#ifdef AO
  uniform highp sampler2D tAo0; uniform highp sampler2D tAo1; uniform vec4 uAoSize;
  float occlusion(vec2 uv, int v, float z) {
    vec2 p = uv * uAoSize.xy - 0.5; ivec2 i = ivec2(floor(p)); vec2 f = p - vec2(i);
    ivec2 hi = ivec2(uAoSize.xy) - 1;
    float s = 0.0, w = 0.0;
    for (int k = 0; k < 4; k++) {
      ivec2 o = ivec2(k & 1, k >> 1);
      ivec2 q = clamp(i + o, ivec2(0), hi);
      vec2 a = v == 0 ? texelFetch(tAo0, q, 0).rg : texelFetch(tAo1, q, 0).rg;
      float b = (o.x == 0 ? 1.0 - f.x : f.x) * (o.y == 0 ? 1.0 - f.y : f.y);
      b = (b + 0.001) / (0.004 + abs(a.g - z) / z);
      s += a.r * b; w += b;
    }
    return s / w;
  }
#endif
#ifdef BLOOM
  uniform sampler2D tBloom;
#endif
#ifdef MOTION
  uniform mat4 uMotion; uniform float uShutter;
#endif
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Water on the front glass is far out of focus: soft patches that bend the picture (xy) and smear it (z). They land, shrink and dry up.
vec3 lensWater(vec2 p) {
  vec3 o = vec3(0.0);
  for (int l = 0; l < 2; l++) {
    float n = l == 0 ? 1.9 : 4.3;
    vec2 q = p * vec2(uWater.y, 1.0) * n + float(l) * 11.3, ic = floor(q);
    float h = hash12(ic + 3.1), life = amCam.w * (0.10 + 0.12 * h) + h * 9.0, k = fract(life), gen = floor(life);
    vec3 r = vec3(hash12(ic + gen * 1.7), hash12(ic.yx + gen * 2.3 + 5.0), hash12(ic + gen * 3.1 + 9.0));
    if (r.x > uWater.x * 0.55) continue;
    vec2 d = fract(q) - 0.5 - (r.yz - 0.5) * 0.36;
    d.y += k * 0.08;
    // Never quite round: the outline wobbles with the direction from the middle.
    float w = atan(d.y, d.x), size = (0.15 + 0.17 * r.y) * (1.0 - 0.6 * k * k) * (1.0 + 0.10 * sin(w * 2.0 + r.z * 20.0) + 0.07 * sin(w * 3.0 + r.y * 40.0));
    float a = (1.0 - smoothstep(0.0, 1.0, length(d) / size)) * smoothstep(0.0, 0.03, k) * (1.0 - smoothstep(0.7, 1.0, k));
    a = a * (2.0 - a);
    o.xy -= d / n / vec2(uWater.y, 1.0) * a * 1.35;
    o.z = max(o.z, a);
  }
  return o;
}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float smear = 0.0;
  if (uWater.x > 0.004) { vec3 o = lensWater(p); p += o.xy; smear = o.z; }
  vec3 d = lensDir(p);
  int v; vec2 uv = viewUv(d, v);
  float depth = sceneDepth(uv, v);
  float z = viewZ(depth);
  float ao = 1.0;
  #ifdef AO
    if (!FAR_DEPTH(depth)) ao = occlusion(uv, v, z);
  #endif
  vec3 c = vec3(0.0);
  float blur = 0.0;
  float edge = dot(p * uLens.zw, p * uLens.zw); // 0 centre, 1 corner (lens), also fine for flat pictures
  #ifdef MOTION
    // Where was this point one shutter time ago? The path is followed in ray space, so it bends with the lens.
    vec3 P = d * (z / max(-(uView[v] * d).z, 1e-3));
    vec3 Q = (uMotion * vec4(P, 1.0)).xyz;
    // The drone itself hangs in front of the camera and does not move against it.
    float worn = smoothstep(0.22, 0.34, z);
    vec3 D = (Q - P) * uShutter * worn;
    // Samples follow the length of the streak in pixels.
    vec3 q1 = uView[v] * (P + D), q0 = uView[v] * P;
    float px = q1.z < -1e-3 ? length((q1.xy / -q1.z - q0.xy / -q0.z) * uExt[v].zw * vec2(textureSize(tColor0, 0))) : 40.0;
    int n = clamp(int(px * 0.6) + 1, 1, TAPS);
    n = smear > 0.02 ? TAPS : max(n, 3);
    // A new pattern in every picture, so that the eye averages it away. Later passes smooth what is left of it and do not sharpen here.
    float jitter = amIgn(gl_FragCoord.xy + 5.588238 * floor(mod(amCam.w * 90.0, 64.0))) - 0.5;
    blur = clamp((px - 2.5) / 7.0, 0.0, 1.0);
    D *= min(1.0, 90.0 / max(px, 1.0));
    vec3 wsum = vec3(0.0);
    float turn = hash12(gl_FragCoord.xy + 3.0) * 6.2832;
    for (int i = 0; i < TAPS; i++) {
      if (i >= n) break;
      float t = (float(i) + 0.5 + jitter * 0.9) / float(n);
      float s = fract(float(i) * 0.61803 + 0.5) * 2.0 - 1.0;
      vec3 r = P + D * t;
      // Colour fringes ride on the same samples: outer ones carry more red, inner ones more blue.
      r.xy *= 1.0 + s * uFx.w * edge;
      if (smear > 0.0) { float a = float(i) * 2.39996 + turn; r.xy += vec2(cos(a), sin(a)) * (sqrt((float(i) + 0.5) / float(n)) * 0.02 * smear * -r.z); }
      int rv; vec2 ruv = viewUv(r, rv);
      vec4 h = sceneColor(ruv, rv);
      vec3 w = vec3(1.0 - 0.75 * max(-s, 0.0) , 1.0 - 0.5 * abs(s), 1.0 - 0.75 * max(s, 0.0));
      c += amDecode(h.rgb) * mix(1.0, ao, h.a) * w; wsum += w;
    }
    c /= wsum;
  #else
    vec4 h = sceneColor(uv, v);
    float keep = mix(1.0, ao, h.a);
    c = amDecode(h.rgb);
    if (uFx.w * edge > 0.0004) {
      vec3 r = d; r.xy *= 1.0 + uFx.w * edge; int rv; vec2 ruv = viewUv(r, rv); c.r = amDecode(sceneColor(ruv, rv).rgb).r;
      r = d; r.xy *= 1.0 - uFx.w * edge; ruv = viewUv(r, rv); c.b = amDecode(sceneColor(ruv, rv).rgb).b;
    }
    c *= keep;
  #endif
  #ifdef BLOOM
    c += textureLod(tBloom, vUv, 0.0).rgb * uFx.x;
  #endif
  // Natural light fall-off of a lens.
  float fall = 1.0 - uFx.y * 0.5 * smoothstep(0.0, 1.0, edge * (0.75 + 0.25 * edge));
  c *= fall;
  c = amGrade(tLut, c);
  float t = amCam.w;
  vec2 g = gl_FragCoord.xy + fract(t * vec2(7.13, 3.71)) * 289.0;
  float n0 = hash12(g) + hash12(g + 37.7) - 1.0;
  // Sensor noise sits in the shadows, the last term hides 8 bit steps.
  float lum = dot(c, vec3(0.3, 0.6, 0.1));
  c += n0 * (uFx.z * 0.085 * (1.0 - lum) * (0.35 + lum) + 1.0 / 255.0);
  gl_FragColor = vec4(c, blur);
}`;

/** Last pass for a clean picture: edge smoothing when nothing better ran, then contrast adaptive sharpening. Alpha says how much the motion blurred a pixel. */
const FINISH = /* glsl */ `
varying highp vec2 vUv; uniform sampler2D tSrc; uniform vec4 uOut; uniform float uSharp;
float L(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec2 t = uOut.xy;
  vec4 mid = textureLod(tSrc, vUv, 0.0);
  vec3 m = mid.rgb;
  vec3 n = textureLod(tSrc, vUv + vec2(0.0, t.y), 0.0).rgb, s = textureLod(tSrc, vUv - vec2(0.0, t.y), 0.0).rgb;
  vec3 e = textureLod(tSrc, vUv + vec2(t.x, 0.0), 0.0).rgb, w = textureLod(tSrc, vUv - vec2(t.x, 0.0), 0.0).rgb;
  vec3 o = m;
  #ifdef FXAA
  {
    float lm = L(m), ln = L(n), ls = L(s), le = L(e), lw = L(w);
    float hi = max(lm, max(max(ln, ls), max(le, lw))), lo = min(lm, min(min(ln, ls), min(le, lw)));
    if (hi - lo > max(0.035, hi * 0.11)) {
      float nw = L(textureLod(tSrc, vUv + vec2(-t.x, t.y), 0.0).rgb), ne = L(textureLod(tSrc, vUv + t, 0.0).rgb), sw = L(textureLod(tSrc, vUv - t, 0.0).rgb), se = L(textureLod(tSrc, vUv + vec2(t.x, -t.y), 0.0).rgb);
      float eh = abs(nw + sw - 2.0 * lw) + 2.0 * abs(ln + ls - 2.0 * lm) + abs(ne + se - 2.0 * le);
      float ev = abs(nw + ne - 2.0 * ln) + 2.0 * abs(lw + le - 2.0 * lm) + abs(sw + se - 2.0 * ls);
      bool horizontal = eh >= ev;
      float l1 = horizontal ? ls : lw, l2 = horizontal ? ln : le;
      float g1 = abs(l1 - lm), g2 = abs(l2 - lm);
      float side = horizontal ? t.y : t.x; if (g1 >= g2) side = -side;
      float la = 0.5 * ((g1 >= g2 ? l1 : l2) + lm), gs = 0.25 * max(g1, g2);
      vec2 p0 = vUv + (horizontal ? vec2(0.0, side * 0.5) : vec2(side * 0.5, 0.0));
      vec2 st = horizontal ? vec2(t.x, 0.0) : vec2(0.0, t.y);
      vec2 a = p0, b = p0; float da = 0.0, db = 0.0; bool ea = false, eb = false;
      for (int i = 0; i < 7; i++) {
        float q = i < 2 ? 1.0 : i < 4 ? 1.5 : 3.0;
        if (!ea) { a -= st * q; da = L(textureLod(tSrc, a, 0.0).rgb) - la; ea = abs(da) >= gs; }
        if (!eb) { b += st * q; db = L(textureLod(tSrc, b, 0.0).rgb) - la; eb = abs(db) >= gs; }
        if (ea && eb) break;
      }
      float xa = horizontal ? vUv.x - a.x : vUv.y - a.y, xb = horizontal ? b.x - vUv.x : b.y - vUv.y;
      float near = min(xa, xb), off = 0.0;
      if (((xa < xb ? da : db) < 0.0) != (lm - la < 0.0)) off = 0.5 - near / (xa + xb);
      float avg = (2.0 * (ln + ls + le + lw) + nw + ne + sw + se) / 12.0;
      float sub = smoothstep(0.0, 1.0, clamp(abs(avg - lm) / (hi - lo), 0.0, 1.0));
      off = max(off, sub * sub * 0.6);
      o = textureLod(tSrc, vUv + (horizontal ? vec2(0.0, off * side) : vec2(off * side, 0.0)), 0.0).rgb;
    }
  }
  #endif
  if (uSharp > 0.0) {
    vec3 lo = min(o, min(min(n, s), min(e, w))), hi = max(o, max(max(n, s), max(e, w)));
    vec3 a = sqrt(clamp(min(lo, 1.0 - hi) / max(hi, 1e-3), 0.0, 1.0));
    vec3 k = a * (-1.0 / mix(9.0, 4.8, uSharp));
    o = clamp((o + (n + s + e + w) * k) / (1.0 + 4.0 * k), lo - 0.015, hi + 0.015);
  }
  // Four bilinear taps two thirds of a pixel away make a 3 x 3 box. The jitter of the motion blur has the same mean in every such box, so its grain is gone.
  if (mid.a > 0.01) {
    vec2 h = t * 0.6667;
    vec3 box = textureLod(tSrc, vUv + h, 0.0).rgb + textureLod(tSrc, vUv - h, 0.0).rgb + textureLod(tSrc, vUv + vec2(h.x, -h.y), 0.0).rgb + textureLod(tSrc, vUv + vec2(-h.x, h.y), 0.0).rgb;
    o = mix(o, box * 0.25, mid.a);
  }
  gl_FragColor = vec4(o, mid.a);
}`;

export interface PostQuality {
  ao: 0 | 1 | 2;
  /** Levels of the bloom chain, 0 switches it off. The first level has output / (2 * bloomDivider) pixels. */
  bloomLevels: number;
  bloomDivider: number;
  shafts: boolean;
  motionTaps: number;
  aa: 'off' | 'fxaa' | 'smaa';
}
export interface PostInput {
  /** One or two views with colour and depth. */
  targets: THREE.WebGLRenderTarget[];
  lens: Lens;
  camera: THREE.PerspectiveCamera;
  /** Current camera space -> camera space of the last frame, null after a cut. */
  motion: THREE.Matrix4 | null;
  shutter: number;
  bloom: number;
  vignette: number;
  grain: number;
  aberration: number;
  sharpen: number;
  aoRadius: number;
  /** 0..1 water on the lens. */
  drops: number;
  /** Colour of the shafts, black switches them off. */
  shaftTint: THREE.Color;
  sunDir: THREE.Vector3;
}

export class Post {
  lut: THREE.Data3DTexture | null = null;
  private q: PostQuality = { ao: 0, bloomLevels: 5, bloomDivider: 1, shafts: false, motionTaps: 0, aa: 'off' };
  private width = 1;
  private height = 1;
  private lensU: Uniforms = {
    uLens: { value: new THREE.Vector4() }, uView: { value: [new THREE.Matrix3(), new THREE.Matrix3()] }, uExt: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    tColor0: { value: null }, tColor1: { value: null }, tDepth0: { value: null }, tDepth1: { value: null }, uDepth: { value: new THREE.Vector4() },
  };
  private mZ: THREE.ShaderMaterial;
  private mAo: THREE.ShaderMaterial;
  private mAoBlur: THREE.ShaderMaterial;
  private mFirst: THREE.ShaderMaterial;
  private mDown: THREE.ShaderMaterial;
  private mUp: THREE.ShaderMaterial;
  private mUpShaft: THREE.ShaderMaterial;
  private mShaft: THREE.ShaderMaterial;
  private mMeter: THREE.ShaderMaterial;
  private mComposite: THREE.ShaderMaterial;
  private mFinish: THREE.ShaderMaterial;
  private smaa: { edges: THREE.ShaderMaterial; weights: THREE.ShaderMaterial; blend: THREE.ShaderMaterial; ready: boolean } | null = null;
  private aoT: { z: THREE.WebGLRenderTarget; a: THREE.WebGLRenderTarget; b: THREE.WebGLRenderTarget }[] = [];
  private down: THREE.WebGLRenderTarget[] = [];
  private up: THREE.WebGLRenderTarget[] = [];
  private shaftT: THREE.WebGLRenderTarget | null = null;
  private ldr: THREE.WebGLRenderTarget[] = [];
  readonly meterTarget = new THREE.WebGLRenderTarget(48, 18, LDR);
  private sunUv = new THREE.Vector2();
  /** Combination of features the composite shader was last built for. */
  private variant = -1;
  private tmp = new THREE.Vector3();

  constructor(private screen: Screen, private timer: GpuTimer, private mode: DepthMode) {
    const s = screen;
    const depthDecl = depthGlsl(mode);
    this.mZ = s.material('HalfDepth', `varying highp vec2 vUv; uniform highp sampler2D tDepth; ${depthDecl} void main() { gl_FragColor = vec4(viewZ(texelFetch(tDepth, ivec2(gl_FragCoord.xy) * 2, 0).r)); }`, { tDepth: { value: null }, uDepth: this.lensU.uDepth! });
    this.mAo = s.material('Occlusion', AO_FRAGMENT(4, 2), { tZ: { value: null }, uExt: { value: new THREE.Vector4() }, uSize: { value: new THREE.Vector4() }, uAo: { value: new THREE.Vector3() } });
    this.mAoBlur = s.material('OcclusionBlur', AO_BLUR, { tAo: { value: null }, uStep: { value: new THREE.Vector2() } });
    this.mFirst = s.material('BloomFirst', BLOOM_FIRST(mode), { ...this.lensU, uTexel: { value: new THREE.Vector2() } }, { VIEWS: 1 });
    this.mDown = s.material('BloomDown', BLOOM_DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    const up = () => ({ tSrc: { value: null }, tBig: { value: null }, tShaft: { value: null }, uTexel: { value: new THREE.Vector2() }, uSpread: { value: 0.7 } });
    this.mUp = s.material('BloomUp', BLOOM_UP, up());
    this.mUpShaft = s.material('BloomUpShafts', BLOOM_UP, up(), { SHAFTS: 1 });
    this.mShaft = s.material('LightShafts', SHAFTS, { tMask: { value: null }, uSun: { value: new THREE.Vector3() }, uTint: { value: new THREE.Color() }, uAspect: { value: 1 } });
    this.mMeter = s.material('Meter', METER, this.lensU, { VIEWS: 1 });
    this.mComposite = s.material('Composite', COMPOSITE(mode), {
      ...this.lensU, tLut: { value: null }, uFx: { value: new THREE.Vector4() }, uWater: { value: new THREE.Vector2() },
      tAo0: { value: null }, tAo1: { value: null }, uAoSize: { value: new THREE.Vector4() }, tBloom: { value: null }, uMotion: { value: new THREE.Matrix4() }, uShutter: { value: 0 },
    }, { VIEWS: 1, TAPS: 8 });
    this.mFinish = s.material('Finish', FINISH, { tSrc: { value: null }, uOut: { value: new THREE.Vector4() }, uSharp: { value: 0 } });
  }

  configure(q: PostQuality): void {
    this.q = q;
    this.setCode(this.mAo, AO_FRAGMENT(q.ao === 2 ? 4 : 3, q.ao === 2 ? 2 : 1));
    if (q.aa === 'smaa' && !this.smaa) this.createSmaa();
    this.freeTargets();
  }
  resize(width: number, height: number): void {
    if (width === this.width && height === this.height) return;
    this.width = width; this.height = height;
    this.freeTargets();
  }

  /** Render target for a pass that needs the finished picture as input. */
  ldrTarget(i: number): THREE.WebGLRenderTarget {
    let t = this.ldr[i];
    if (!t || t.width !== this.width || t.height !== this.height) { t?.dispose(); t = this.ldr[i] = new THREE.WebGLRenderTarget(this.width, this.height, LDR); }
    return t;
  }

  /** Everything up to the finished LDR picture. Draws into target. */
  render(i: PostInput, target: THREE.WebGLRenderTarget | null, rect: { x: number; y: number; w: number; h: number }): void {
    const { screen, timer, q } = this;
    this.setup(i);
    const n = i.targets.length, m = this.mComposite, u = m.uniforms, bloom = q.bloomLevels > 0 && i.bloom > 0;
    // Without a previous picture the path has no length. The shader stays the same, so a cut never waits for a compiler.
    const motion = q.motionTaps > 0;
    const variant = n + (q.ao ? 4 : 0) + (bloom ? 8 : 0) + (motion ? 16 : 0) + q.motionTaps * 32;
    if (variant !== this.variant) {
      this.variant = variant;
      this.define(m, { VIEWS: n, AO: q.ao ? 1 : undefined, BLOOM: bloom ? 1 : undefined, MOTION: motion ? 1 : undefined, TAPS: Math.max(q.motionTaps, 3) });
      for (const o of [this.mFirst, this.mMeter]) this.define(o, { VIEWS: n });
    }
    if (q.ao) { timer.begin('ao'); i.targets.forEach((t, k) => { this.occlusion(t, k, i); }); }
    if (bloom) { timer.begin('bloom'); this.bloom(i); }
    u.tLut!.value = this.lut;
    u.uFx!.value.set(i.bloom, i.vignette, i.grain, i.aberration);
    u.uWater!.value.set(i.drops, this.width / this.height);
    if (q.ao) { u.tAo0!.value = this.aoT[0]!.a.texture; u.tAo1!.value = (this.aoT[1] ?? this.aoT[0])!.a.texture; u.uAoSize!.value.set(this.aoT[0]!.a.width, this.aoT[0]!.a.height, 0, 0); }
    u.tBloom!.value = bloom ? this.up[0]!.texture : null;
    if (i.motion) u.uMotion!.value.copy(i.motion); else u.uMotion!.value.identity();
    u.uShutter!.value = i.shutter;
    timer.begin('composite');
    const finish = q.aa !== 'off' || i.sharpen > 0.01;
    if (!finish) { screen.draw(m, target, rect); return; }
    let src = this.ldrTarget(0);
    screen.draw(m, src);
    if (q.aa === 'smaa' && this.smaa?.ready) { timer.begin('smaa'); src = this.runSmaa(src); }
    timer.begin('finish');
    this.define(this.mFinish, { FXAA: q.aa === 'fxaa' || (q.aa === 'smaa' && !this.smaa?.ready) ? 1 : undefined });
    const f = this.mFinish.uniforms;
    f.tSrc!.value = src.texture; f.uSharp!.value = i.sharpen; f.uOut!.value.set(1 / this.width, 1 / this.height, this.width, this.height);
    screen.draw(this.mFinish, target, rect);
  }

  /** Mean brightness of the current picture as log2, on a coarse grid. */
  meter(): void { this.screen.draw(this.mMeter, this.meterTarget); }

  /** Position of the sun in the picture (0..1), z = 1 when it may shine into the lens. */
  private sunInPicture(i: PostInput): number {
    const v = this.tmp.copy(i.sunDir).transformDirection(i.camera.matrixWorldInverse);
    if (i.lens.flat) {
      if (v.z > -0.05) return 0;
      const l = this.lensU.uLens!.value as THREE.Vector4;
      this.sunUv.set(v.x / -v.z / l.z, v.y / -v.z / l.w);
    } else if (!i.lens.picture(v, this.sunUv)) return 0;
    const o = Math.max(Math.abs(this.sunUv.x), Math.abs(this.sunUv.y));
    this.sunUv.multiplyScalar(0.5).addScalar(0.5);
    return Math.min(1, Math.max(0, (1.7 - o) / 0.7));
  }

  private setup(i: PostInput): void {
    const u = this.lensU, lens = i.lens, cam = i.camera;
    const near = cam.near, far = cam.far, d = u.uDepth!.value as THREE.Vector4;
    if (this.mode === 'reversed') d.set(near / (far - near), 1, (far * near) / (far - near), 0);
    else d.set(far / (far - near), -1, (far * near) / (far - near), Math.log2(far + 1));
    const l = u.uLens!.value as THREE.Vector4;
    const a = i.targets[0]!, b = i.targets[1];
    u.tColor0!.value = a.texture; u.tDepth0!.value = a.depthTexture;
    u.tColor1!.value = b?.texture ?? null; u.tDepth1!.value = b?.depthTexture ?? null;
    const mats = u.uView!.value as THREE.Matrix3[], ext = u.uExt!.value as THREE.Vector4[];
    if (lens.flat) {
      const ty = 1 / cam.projectionMatrix.elements[5]!, tx = 1 / cam.projectionMatrix.elements[0]!;
      l.set(-1, 1, tx, ty);
      mats[0]!.identity();
      ext[0]!.set(-tx, -ty, 0.5 / tx, 0.5 / ty);
    } else {
      const diag = Math.hypot(lens.aspect, 1);
      l.set(lens.k, lens.rMax, lens.aspect / diag, 1 / diag);
      lens.views.forEach((v, k) => {
        const c = Math.cos(v.yaw), s = Math.sin(v.yaw), e = v.camera.extent;
        // Inverse of a turn by yaw around Y.
        mats[k]!.set(c, 0, -s, 0, 1, 0, s, 0, c);
        ext[k]!.set(e.x, e.z, 1 / (e.y - e.x), 1 / (e.w - e.z));
      });
    }
  }

  private occlusion(t: THREE.WebGLRenderTarget, k: number, i: PostInput): void {
    const w = Math.max(1, t.width >> 1), h = Math.max(1, t.height >> 1);
    let s = this.aoT[k];
    if (!s || s.z.width !== w || s.z.height !== h) {
      if (s) { s.z.dispose(); s.a.dispose(); s.b.dispose(); }
      const o: THREE.RenderTargetOptions = { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
      // Distances in 32 bit floats where the device can draw them; 16 bit ones are still good to a few centimetres within the reach of the shading.
      const z = this.screen.renderer.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType;
      s = this.aoT[k] = { z: new THREE.WebGLRenderTarget(w, h, { ...o, format: THREE.RedFormat, type: z }), a: new THREE.WebGLRenderTarget(w, h, o), b: new THREE.WebGLRenderTarget(w, h, o) };
    }
    this.mZ.uniforms.tDepth!.value = t.depthTexture;
    this.screen.draw(this.mZ, s.z);
    const u = this.mAo.uniforms, ext = (this.lensU.uExt!.value as THREE.Vector4[])[k]!;
    u.tZ!.value = s.z.texture;
    u.uExt!.value.copy(ext);
    u.uSize!.value.set(1 / w, 1 / h, w, h);
    u.uAo!.value.set(i.aoRadius, h * ext.w, 1.0);
    this.screen.draw(this.mAo, s.b);
    const b = this.mAoBlur.uniforms;
    b.tAo!.value = s.b.texture; b.uStep!.value.set(1 / w, 0);
    // Two passes, ping-pong between the pair, result in a.
    const c = this.aoSwap(w, h);
    this.screen.draw(this.mAoBlur, c);
    b.tAo!.value = c.texture; b.uStep!.value.set(0, 1 / h);
    this.screen.draw(this.mAoBlur, s.a);
  }
  private swap: THREE.WebGLRenderTarget | null = null;
  private aoSwap(w: number, h: number): THREE.WebGLRenderTarget {
    if (!this.swap || this.swap.width !== w || this.swap.height !== h) {
      this.swap?.dispose();
      this.swap = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    }
    return this.swap;
  }

  private bloom(i: PostInput): void {
    const q = this.q, s = this.screen;
    if (this.down.length !== q.bloomLevels) {
      for (const t of [...this.down, ...this.up]) t.dispose();
      this.down = []; this.up = [];
      let w = Math.max(8, Math.round(this.width / (2 * q.bloomDivider))), h = Math.max(8, Math.round(this.height / (2 * q.bloomDivider)));
      for (let l = 0; l < q.bloomLevels; l++) {
        this.down.push(new THREE.WebGLRenderTarget(w, h, HALF));
        if (l < q.bloomLevels - 1) this.up.push(new THREE.WebGLRenderTarget(w, h, HALF));
        w = Math.max(4, w >> 1); h = Math.max(4, h >> 1);
      }
    }
    const d = this.down, up = this.up;
    this.mFirst.uniforms.uTexel!.value.set(1 / d[0]!.width, 1 / d[0]!.height);
    s.draw(this.mFirst, d[0]!);
    for (let l = 1; l < d.length; l++) {
      this.mDown.uniforms.tSrc!.value = d[l - 1]!.texture;
      this.mDown.uniforms.uTexel!.value.set(1 / d[l - 1]!.width, 1 / d[l - 1]!.height);
      s.draw(this.mDown, d[l]!);
    }
    const level = 3 - Math.round(Math.log2(q.bloomDivider));
    let shafts = false;
    if (q.shafts && i.shaftTint.r + i.shaftTint.g + i.shaftTint.b > 0 && level - 2 >= 0 && level < d.length) {
      const strength = this.sunInPicture(i);
      if (strength > 0) {
        const src = d[level - 1]!;
        if (!this.shaftT) this.shaftT = new THREE.WebGLRenderTarget(src.width, src.height, HALF);
        const u = this.mShaft.uniforms;
        u.tMask!.value = src.texture; u.uSun!.value.set(this.sunUv.x, this.sunUv.y, strength); u.uTint!.value.copy(i.shaftTint); u.uAspect!.value = this.width / this.height;
        s.draw(this.mShaft, this.shaftT);
        shafts = true;
      }
    }
    let last = d[d.length - 1]!;
    for (let l = d.length - 2; l >= 0; l--) {
      const m = shafts && l === level - 2 ? this.mUpShaft : this.mUp, u = m.uniforms;
      u.tSrc!.value = last.texture; u.tBig!.value = d[l]!.texture; u.uTexel!.value.set(1 / last.width, 1 / last.height);
      u.tShaft!.value = this.shaftT?.texture ?? null;
      s.draw(m, up[l]!);
      last = up[l]!;
    }
  }

  private createSmaa(): void {
    const image = (get: string): { t: THREE.Texture; p: Promise<void> } => {
      const img = new Image(), t = new THREE.Texture(img);
      t.generateMipmaps = false; t.flipY = false; t.minFilter = t.magFilter = THREE.LinearFilter;
      const p = new Promise<void>((ok, no) => { img.onload = () => { t.needsUpdate = true; ok(); }; img.onerror = no; });
      img.src = (SMAAPass.prototype as unknown as Record<string, () => string>)[get]!();
      return { t, p };
    };
    const area = image('_getAreaTexture'), search = image('_getSearchTexture');
    search.t.minFilter = search.t.magFilter = THREE.NearestFilter;
    const make = (s: { name?: string; vertexShader: string; fragmentShader: string; uniforms: object; defines?: object }, defines: Record<string, string>) =>
      this.screen.material(s.name ?? 'SMAA', s.fragmentShader, THREE.UniformsUtils.clone(s.uniforms as Uniforms), { ...(s.defines as Record<string, string>), ...defines }, s.vertexShader.replace('projectionMatrix * modelViewMatrix * vec4( position, 1.0 )', 'vec4( position.xy, 0.0, 1.0 )'));
    this.smaa = { edges: make(SMAAEdgesShader, { SMAA_THRESHOLD: '0.07' }), weights: make(SMAAWeightsShader, { SMAA_MAX_SEARCH_STEPS: '12' }), blend: make(SMAABlendShader, {}), ready: false };
    this.smaa.weights.uniforms.tArea!.value = area.t;
    this.smaa.weights.uniforms.tSearch!.value = search.t;
    const s = this.smaa;
    void Promise.all([area.p, search.p]).then(() => { s.ready = true; });
  }
  private runSmaa(src: THREE.WebGLRenderTarget): THREE.WebGLRenderTarget {
    const { edges, weights, blend } = this.smaa!, a = this.ldrTarget(1), b = this.ldrTarget(2), o = this.ldrTarget(3), r = this.screen.renderer;
    for (const m of [edges, weights, blend]) (m.uniforms.resolution!.value as THREE.Vector2).set(1 / this.width, 1 / this.height);
    edges.uniforms.tDiffuse!.value = src.texture;
    // The edge pass discards, so its target has to start empty.
    r.setRenderTarget(a); r.setClearColor(0x000000, 0); r.clear(true, false, false);
    this.screen.draw(edges, a);
    weights.uniforms.tDiffuse!.value = a.texture;
    this.screen.draw(weights, b);
    blend.uniforms.tDiffuse!.value = b.texture; blend.uniforms.tColor!.value = src.texture;
    this.screen.draw(blend, o);
    return o;
  }

  /** Sets defines and recompiles only on a real change. undefined removes one. */
  private define(m: THREE.ShaderMaterial, d: Record<string, number | undefined>): void {
    const cur = m.defines as Record<string, number>;
    for (const [k, v] of Object.entries(d)) {
      if (cur[k] === v) continue;
      if (v === undefined) { if (!(k in cur)) continue; delete cur[k]; } else cur[k] = v;
      m.needsUpdate = true;
    }
  }
  private setCode(m: THREE.ShaderMaterial, code: string): void { if (m.fragmentShader !== code) { m.fragmentShader = code; m.needsUpdate = true; } }

  private freeTargets(): void {
    for (const s of this.aoT) { s.z.dispose(); s.a.dispose(); s.b.dispose(); }
    for (const t of [...this.down, ...this.up, ...this.ldr, this.shaftT, this.swap]) t?.dispose();
    this.aoT = []; this.down = []; this.up = []; this.ldr = []; this.shaftT = null; this.swap = null;
  }
  dispose(): void {
    this.freeTargets();
    this.meterTarget.dispose();
    for (const m of [this.mZ, this.mAo, this.mAoBlur, this.mFirst, this.mDown, this.mUp, this.mUpShaft, this.mShaft, this.mMeter, this.mComposite, this.mFinish]) m.dispose();
    if (this.smaa) for (const m of [this.smaa.edges, this.smaa.weights, this.smaa.blend]) m.dispose();
  }
}
