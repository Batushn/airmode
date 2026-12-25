// Shader patch that turns any three.js material into a world material: cascaded shadows, haze, probe light, light pool, LOD dither, wind.
import * as THREE from 'three';
import type { FrameBlock } from './frame';
import { FOG_GLSL, FRAME_GLSL, HDR_GLSL, LIGHT_LOOP_GLSL, NOISE_GLSL, PROBE_GLSL, SHADOW_GLSL } from './glsl';

/** Everything that changes the program. Kept small on purpose: numbers belong into uniforms. */
export interface PatchFlags {
  /** Own texture sampling (triplanar or uv) instead of the maps of the material. */
  surface?: 'triplanar' | 'uv';
  overlay?: boolean;
  /** Hides the repeat of stochastic textures. */
  breakTiling?: boolean;
  wind?: boolean;
  translucent?: boolean;
  fade?: boolean;
  /** Reflections stay visible on transparent surfaces. */
  glass?: boolean;
  /** Mapping and variation follow the object, for things that move. */
  local?: boolean;
  additive?: boolean;
}

export interface PatchShared {
  frame: FrameBlock;
  uniforms: {
    amEnvMap: THREE.IUniform<THREE.Texture | null>;
    amShadowMap: THREE.IUniform<THREE.Texture | null>;
    amBlockerMap: THREE.IUniform<THREE.Texture | null>;
    amProbeMap: THREE.IUniform<THREE.Data3DTexture>;
    amNoise: THREE.IUniform<THREE.Texture>;
  };
  /** 0 off, 1..3 filter quality, see SHADOW_GLSL. */
  shadow: number;
  /** 0 low .. 3 ultra */
  quality: number;
  /** Without EXT_clip_control depth is logarithmic, custom shaders get the code for it here. */
  logDepth: boolean;
}

const VERTEX_PARS = /* glsl */ `
${FRAME_GLSL}
varying highp vec3 vAmPos;
#ifdef AM_SURFACE
  attribute vec3 aWear;
  varying vec2 vAmWear;
  #ifdef AM_TRIPLANAR
    varying highp vec3 vAmObj;
    varying vec3 vAmN;
    flat varying mat3 vAmRot;
  #else
    varying highp vec2 vAmUv;
  #endif
#endif
#ifdef AM_FADE
  #ifndef AM_BATCH_FADE
    attribute vec4 aRange;
  #endif
  flat varying vec2 vAmFade;
#endif
#ifdef AM_WIND
  attribute vec4 aWind;
  uniform sampler2D amNoise;
#endif
mat4 amModel() {
  #if defined(USE_BATCHING)
    return modelMatrix * getBatchingMatrix(getIndirectIndex(gl_DrawID));
  #elif defined(USE_INSTANCING)
    return modelMatrix * instanceMatrix;
  #else
    return modelMatrix;
  #endif
}
`;

/** Replaces <project_vertex> for foliage. aWind is (sway, flutter, phase, 0.5), without it height above the origin decides. */
const WIND_PROJECT = /* glsl */ `
mat4 amM = amModel();
vec3 amOrigin = amM[3].xyz;
vec4 amW = amM * vec4(transformed, 1.0);
{
  bool tagged = abs(aWind.w - 0.5) < 0.1;
  float h = max(amW.y - amOrigin.y, 0.0);
  float sway = tagged ? aWind.x : clamp(h * h * 0.02, 0.0, 1.0);
  float flutter = tagged ? aWind.y : clamp(h * 1.5, 0.0, 1.0);
  float phase = tagged ? aWind.z * 6.2832 : amHashV(transformed);
  float time = amCam.w;
  float speed = length(amWind.xz);
  vec2 dir = speed > 0.01 ? amWind.xz / speed : vec2(1.0, 0.0);
  // A gust front travels over the map with the wind.
  float gust = textureLod(amNoise, (amOrigin.xz - amWind.xz * time) / 90.0, 0.0).r;
  float force = speed * (0.35 + amWind.w * 1.3 * gust * gust);
  float slow = sin(time * (0.9 + 0.25 * fract(amOrigin.x * 0.37)) + amOrigin.x * 0.6 + amOrigin.z * 0.4);
  float mid = sin(time * 2.7 + phase + amOrigin.z);
  amW.xz += dir * sway * force * (0.045 + 0.02 * slow) + vec2(-dir.y, dir.x) * sway * force * 0.014 * mid;
  amW.y -= sway * force * force * 0.0011;
  float f = flutter * min(force, 9.0) * 0.0042 * (0.6 + amWind.y);
  amW.xyz += f * vec3(sin(time * 7.1 + phase * 3.0 + transformed.y * 5.0), sin(time * 8.3 + phase * 5.0 + transformed.x * 6.0), sin(time * 6.4 + phase * 4.0 + transformed.z * 5.0));
}
vec4 mvPosition = viewMatrix * amW;
gl_Position = projectionMatrix * mvPosition;
`;
const WIND_PARS = /* glsl */ `
float amHashV(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 4375.5453) * 6.2832; }
`;

const VERTEX_MAIN = /* glsl */ `
{
  // World position back from clip space: works for every vertex pipeline (skinning, instancing, custom shaders) alike.
  highp vec3 amV = vec3(0.0, 0.0, -gl_Position.w);
  amV.x = (gl_Position.x - projectionMatrix[2][0] * amV.z) / projectionMatrix[0][0];
  amV.y = (gl_Position.y - projectionMatrix[2][1] * amV.z) / projectionMatrix[1][1];
  vAmPos = transpose(mat3(viewMatrix)) * amV + cameraPosition;
}
#if defined(AM_SURFACE) || defined(AM_FADE)
  mat4 amMdl = amModel();
#endif
#ifdef AM_SURFACE
  vAmWear = abs(aWear.z - 0.5) < 0.1 ? aWear.xy : vec2(0.0);
  #ifdef AM_TRIPLANAR
    vec3 amS = vec3(length(amMdl[0].xyz), length(amMdl[1].xyz), length(amMdl[2].xyz));
    vAmObj = position * amS;
    vAmN = normal / max(amS, vec3(1e-6));
    vAmRot = mat3(amMdl[0].xyz / amS.x, amMdl[1].xyz / amS.y, amMdl[2].xyz / amS.z);
  #else
    vAmUv = uv;
  #endif
#endif
#if defined(AM_FADE) && defined(AM_BATCH_FADE)
  // Prefab batches (src/world/instancing.ts) pick the level on the CPU and hand over the fade per instance, see "Instancing" in docs/ARCHITECTURE.md.
  float amBf = getBatchingFade();
  vAmFade = amBf >= 0.0 ? vec2(amBf, 1.0) : vec2(1.0, -amBf);
#elif defined(AM_FADE)
  // Distance to the object origin, so that a whole object fades at once and both levels agree.
  if (aRange.w > 1.5) {
    float d = distance(amMdl[3].xyz, cameraPosition);
    vAmFade = vec2(clamp((d - aRange.x) / aRange.z + 0.5, 0.0, 1.0), aRange.y > 0.0 ? clamp((aRange.y - d) / aRange.z + 0.5, 0.0, 1.0) : 1.0);
    if (vAmFade.x <= 0.0 || vAmFade.y <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  } else vAmFade = vec2(1.0);
#endif
`;

const FRAGMENT_PARS = /* glsl */ `
${FRAME_GLSL}
varying highp vec3 vAmPos;
#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)
  #define AM_ENV envMap
#else
  uniform samplerCube amEnvMap;
  #define AM_ENV amEnvMap
#endif
${HDR_GLSL}
${NOISE_GLSL}
${FOG_GLSL}
#ifdef AM_LIT
  uniform sampler2D amNoise;
  ${SHADOW_GLSL}
  ${PROBE_GLSL}
  uniform vec4 amMatA; // 1 / repeat size, normal strength, variation, wetness factor
  uniform vec4 amMatB; // overlay: 1 / repeat size, amount, translucency, keeps to level faces
  float amAmbient = 0.0;
  float amCloud(vec3 wp) {
    if (amSunCol.w <= 0.0) return 1.0;
    // Follow the sun direction down to a common height, so walls and ground get the same cloud.
    vec2 q = wp.xz - amSun.xz / max(amSun.y, 0.15) * wp.y - amWind.xz * amCam.w * 1.6;
    float n = texture(amNoise, q / 760.0).r * 0.65 + texture(amNoise, q / 290.0).g * 0.35;
    return 1.0 - amSunCol.w * smoothstep(0.46, 0.68, n);
  }
#endif
#ifdef AM_FADE
  flat varying vec2 vAmFade;
#endif
#ifdef AM_SURFACE
  uniform sampler2D amAlb; uniform sampler2D amNrm; uniform sampler2D amArm;
  #ifdef AM_OVERLAY
    uniform sampler2D amAlb2; uniform sampler2D amNrm2; uniform sampler2D amArm2;
  #endif
  varying vec2 vAmWear;
  #ifdef AM_TRIPLANAR
    varying highp vec3 vAmObj; varying vec3 vAmN; flat varying mat3 vAmRot;
  #else
    varying highp vec2 vAmUv;
  #endif
  struct AmTexel { vec4 a; vec2 g; vec3 r; };
  void amFetch(sampler2D A, sampler2D N, sampler2D R, vec2 uv, vec2 dx, vec2 dy, out AmTexel o) {
    #ifdef AM_BREAK
      // Two shifted copies chosen by slow noise and joined where their brightness agrees.
      float k = textureGrad(amNoise, uv * 0.071, dx * 0.071, dy * 0.071).b * 9.0;
      float i = floor(k), f = k - i;
      vec2 oa = fract(sin(vec2(3.17, 7.31) * (i + 1.0)) * 43.7), ob = fract(sin(vec2(3.17, 7.31) * (i + 2.0)) * 43.7);
      if (f > 0.35) {
        vec4 a1 = textureGrad(A, uv + ob, dx, dy); vec2 n1 = textureGrad(N, uv + ob, dx, dy).xy; vec3 r1 = textureGrad(R, uv + ob, dx, dy).rgb;
        if (f < 0.65) {
          vec4 a0 = textureGrad(A, uv + oa, dx, dy);
          float m = smoothstep(0.35, 0.65, f + 0.5 * dot(a1.rgb - a0.rgb, vec3(0.5)) * (0.65 - f) * 3.0);
          o.a = mix(a0, a1, m);
          o.g = mix(textureGrad(N, uv + oa, dx, dy).xy, n1, m);
          o.r = mix(textureGrad(R, uv + oa, dx, dy).rgb, r1, m);
        } else { o.a = a1; o.g = n1; o.r = r1; }
      } else {
        o.a = textureGrad(A, uv + oa, dx, dy); o.g = textureGrad(N, uv + oa, dx, dy).xy; o.r = textureGrad(R, uv + oa, dx, dy).rgb;
      }
    #else
      o.a = textureGrad(A, uv, dx, dy); o.g = textureGrad(N, uv, dx, dy).xy; o.r = textureGrad(R, uv, dx, dy).rgb;
    #endif
    vec2 t = o.g * 2.0 - 1.0;
    o.g = t / max(sqrt(max(1.0 - dot(t, t), 0.0)), 0.3);
  }
  // Derivatives are only defined outside of branches, so they are taken once in amSurface().
  #ifdef AM_TRIPLANAR
    highp vec3 amDx; highp vec3 amDy;
  #else
    highp vec2 amDx; highp vec2 amDy; vec3 amT; vec3 amB;
  #endif
  void amSample(sampler2D A, sampler2D N, sampler2D R, float inv, out vec4 alb, out vec3 grad, out vec3 arm) {
    AmTexel t;
    #ifdef AM_TRIPLANAR
      vec3 p = vAmObj * inv;
      vec3 px = amDx * inv, py = amDy * inv;
      vec3 n = normalize(vAmN);
      vec3 w = pow(abs(n), vec3(9.0));
      w /= w.x + w.y + w.z;
      w = max(w - 0.03, 0.0); w /= w.x + w.y + w.z;
      vec3 s = vec3(n.x < 0.0 ? -1.0 : 1.0, n.y < 0.0 ? -1.0 : 1.0, n.z < 0.0 ? -1.0 : 1.0);
      alb = vec4(0.0); grad = vec3(0.0); arm = vec3(0.0);
      // Flat walls and floors touch one plane only, the branches keep them as cheap as plain uv mapping.
      if (w.x > 0.0) { vec2 k = vec2(-s.x, 1.0); amFetch(A, N, R, p.zy * k, px.zy * k, py.zy * k, t); alb += t.a * w.x; arm += t.r * w.x; grad += vec3(0.0, t.g.y, -s.x * t.g.x) * w.x; }
      if (w.y > 0.0) { vec2 k = vec2(s.y, -1.0); amFetch(A, N, R, p.xz * k, px.xz * k, py.xz * k, t); alb += t.a * w.y; arm += t.r * w.y; grad += vec3(s.y * t.g.x, 0.0, -t.g.y) * w.y; }
      if (w.z > 0.0) { vec2 k = vec2(s.z, 1.0); amFetch(A, N, R, p.xy * k, px.xy * k, py.xy * k, t); alb += t.a * w.z; arm += t.r * w.z; grad += vec3(s.z * t.g.x, t.g.y, 0.0) * w.z; }
      grad = vAmRot * grad;
    #else
      amFetch(A, N, R, vAmUv * inv, amDx * inv, amDy * inv, t);
      alb = t.a; arm = t.r;
      grad = amT * t.g.x + amB * t.g.y;
    #endif
  }
  vec3 amAlbedo; vec3 amArmV; vec3 amGrad; float amHeight; float amWet;
  void amSurface() {
    #ifdef AM_TRIPLANAR
      amDx = dFdx(vAmObj); amDy = dFdy(vAmObj);
    #else
      amDx = dFdx(vAmUv); amDy = dFdy(vAmUv);
      // Cotangent frame in world space.
      vec3 q0 = dFdx(vAmPos), q1 = dFdy(vAmPos), gn = normalize(cross(q0, q1));
      amT = cross(q1, gn) * amDx.x + cross(gn, q0) * amDy.x; amB = cross(q1, gn) * amDx.y + cross(gn, q0) * amDy.y;
      float det = max(dot(amT, amT), dot(amB, amB));
      det = det > 0.0 ? inversesqrt(det) : 0.0;
      amT *= det; amB *= det;
    #endif
    vec4 a;
    amSample(amAlb, amNrm, amArm, amMatA.x, a, amGrad, amArmV);
    amGrad *= amMatA.y;
    #if defined(AM_LOCAL) && defined(AM_TRIPLANAR)
      vec3 vp = vAmObj;
    #else
      vec3 vp = vAmPos;
    #endif
    // Large scale unevenness: no real wall or meadow has the same value everywhere.
    vec2 nq = vp.xz + vp.y * vec2(0.37, 0.81);
    vec2 nr = mat2(0.79864, 0.60182, -0.60182, 0.79864) * nq;
    vec4 n1 = texture(amNoise, nq / 27.0), n2 = texture(amNoise, nr / 5.3);
    #if AM_QUALITY > 0
      // A second, turned layer of another size: seen from above, one layer alone shows its grid.
      n1 = clamp((n1 + texture(amNoise, nr / 71.0) - 1.0) * 0.75 + 0.5, 0.0, 1.0);
    #endif
    float blot = n1.r * 0.6 + n2.g * 0.4;
    #ifdef AM_OVERLAY
      float m = clamp((n1.g * 0.7 + n2.r * 0.5 - 1.0 + amMatB.y * 1.15) * 3.0 + (0.5 - a.a) * 0.9 + (0.75 - amArmV.r) * 0.8 + vAmWear.x, 0.0, 1.0) * step(0.001, amMatB.y);
      #ifdef AM_TRIPLANAR
        m *= mix(1.0, smoothstep(0.6, 0.88, (vAmRot * normalize(vAmN)).y), amMatB.w);
      #endif
      if (m > 0.004) {
        vec4 a2; vec3 g2; vec3 r2;
        amSample(amAlb2, amNrm2, amArm2, amMatB.x, a2, g2, r2);
        a = mix(a, a2, m); amGrad = mix(amGrad, g2 * amMatA.y, m); amArmV = mix(amArmV, r2, m);
      }
    #endif
    amAlbedo = a.rgb; amHeight = a.a;
    float v = amMatA.z;
    amAlbedo *= 1.0 + (blot - 0.5) * v * 0.85;
    // Slight hue drift towards warm dirt in the dark blotches.
    amAlbedo *= mix(vec3(1.0), vec3(1.05, 1.0, 0.92), (1.0 - blot) * v * 0.6);
    amArmV.g = clamp(amArmV.g * (1.0 + (n2.b - 0.5) * v * 0.45), 0.02, 1.0);
    // Dirt collects in cavities, edges are worn bright.
    amAlbedo = mix(amAlbedo, amAlbedo * vec3(0.36, 0.33, 0.29), vAmWear.x * (0.55 + 0.45 * n2.r));
    amArmV.g = mix(amArmV.g, 0.92, vAmWear.x * 0.6);
    float worn = clamp(vAmWear.y * 1.6 - n2.r * 0.9, 0.0, 1.0);
    amAlbedo = mix(amAlbedo, amAlbedo * 1.35 + 0.045, worn);
    amArmV.g = mix(amArmV.g, amArmV.g * 0.75, worn);
    amWet = amExpo.z * amMatA.w;
  }
#endif
`;

/** Wetness runs after the normal is known: puddles need level ground. */
const NORMAL_STAGE = /* glsl */ `
#ifdef AM_SURFACE
  {
    vec3 nw = transformNormalByInverseViewMatrix(normal, viewMatrix);
    vec3 g = amGrad;
    if (amWet > 0.0) {
      float level = smoothstep(0.90, 0.995, nw.y);
      float pn = texture(amNoise, vAmPos.xz / 9.0).r * 0.65 + texture(amNoise, vAmPos.xz / 2.3).g * 0.2 + (1.0 - amHeight) * 0.25;
      float puddle = level * smoothstep(0.74 - amWet * 0.26, 0.80 - amWet * 0.2, pn);
      float porous = clamp(amArmV.g * 1.3 - 0.2, 0.0, 1.0);
      float damp = amWet * mix(0.55, 1.0, clamp(nw.y, 0.0, 1.0));
      diffuseColor.rgb *= mix(1.0, mix(0.85, 0.42, porous), max(damp, puddle));
      roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.45 + 0.05, damp);
      roughnessFactor = mix(roughnessFactor, 0.045, puddle);
      g *= 1.0 - 0.93 * puddle;
      #if AM_QUALITY > 0
      if (puddle > 0.0 && amFogC.w > 0.0) {
        // Rings of falling drops, one per cell and moment, two layers against a visible grid.
        float near = clamp(1.6 - distance(vAmPos, amCam.xyz) / 9.0, 0.0, 1.0) * amFogC.w * puddle;
        for (int i = 0; i < 2 && near > 0.0; i++) {
          vec2 q = vAmPos.xz * (3.1 + float(i) * 1.7) + float(i) * 7.3; vec2 ic = floor(q);
          float t = amCam.w * 1.1 + amHash(vec3(ic, 7.0)), ph = fract(t);
          float h = amHash(vec3(ic, floor(t)));
          vec2 d = fract(q) - 0.5 - (vec2(h, fract(h * 17.0)) - 0.5) * 0.5;
          float r = length(d), x = (r - ph * 0.42) * 22.0;
          g.xz += d / max(r, 1e-3) * sin(x * 2.0) * exp(-x * x) * (1.0 - ph) * step(0.35, fract(h * 7.0)) * 0.13 * near;
        }
      }
      #endif
    }
    #ifdef DOUBLE_SIDED
      g *= faceDirection;
    #endif
    normal = normalize(mat3(viewMatrix) * (nw + g - nw * dot(nw, g)));
  }
#endif
`;

const PROBE_STAGE = /* glsl */ `
#if defined(RE_IndirectDiffuse)
  #ifdef AM_PROBES
  {
    vec3 nw = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix);
    AmProbe gi = amProbeAt(vAmPos, transformNormalByInverseViewMatrix(nonPerturbedNormal, viewMatrix));
    if (gi.w > 0.0) {
      vec3 e = amProbeEval(gi, nw) * (PI * amExpo.x);
      #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
        // Reflections of the sky fade with the visible part of the sky, what replaces them is the light of the room itself.
        float occ = clamp(amLum(e) / max(amLum(iblIrradiance), 1e-5), 0.0, 1.0);
        vec3 rw = transformDirectionByInverseViewMatrix(reflect(-geometryViewDir, geometryNormal), viewMatrix);
        vec3 room = amProbeEval(gi, rw) * amExpo.x;
        radiance = mix(radiance, radiance * occ + room * (1.0 - occ), gi.w);
        clearcoatRadiance = mix(clearcoatRadiance, clearcoatRadiance * occ + room * (1.0 - occ), gi.w);
      #endif
      iblIrradiance = mix(iblIrradiance, e, gi.w);
    }
  }
  #endif
#endif
`;

const AO_STAGE = /* glsl */ `
#ifdef AM_SURFACE
  {
    float ao = mix(1.0, amArmV.r, 0.9) * (1.0 - 0.6 * vAmWear.x);
    reflectedLight.indirectDiffuse *= ao;
    float nv = saturate(dot(geometryNormal, geometryViewDir));
    reflectedLight.indirectSpecular *= computeSpecularOcclusion(nv, ao, material.roughness);
  }
#endif
`;

const TRANSLUCENT_STAGE = /* glsl */ `
#if defined(AM_TRANSLUCENT) && NUM_DIR_LIGHTS > 0
  {
    vec3 L = directionalLights[0].direction;
    float through = saturate(dot(-geometryNormal, L)) * 0.55 + 0.12;
    float glow = pow(saturate(dot(geometryViewDir, -normalize(L + geometryNormal * 0.35))), 5.0) * 1.5;
    // Light that crossed a leaf is greener and more saturated than light reflected by it.
    vec3 leaf = material.diffuseContribution * mix(vec3(1.0), material.diffuseContribution / max(max3(material.diffuseContribution), 1e-3), 0.55) * 1.5;
    reflectedLight.directDiffuse += leaf * RECIPROCAL_PI * directionalLights[0].color * amSunVis * amMatB.z * (through + glow);
  }
#endif
`;

const FINAL_STAGE = /* glsl */ `
{
  vec3 amV = vAmPos - amCam.xyz;
  vec3 amTr = amTransmittance(amV);
  vec3 amHz = amHaze(normalize(amV)) * (1.0 - amTr);
  #if defined(AM_ADDITIVE)
    gl_FragColor.rgb *= amTr;
  #elif defined(AM_GLASS)
    gl_FragColor.rgb = gl_FragColor.rgb * amTr + amHz * gl_FragColor.a;
  #else
    #if defined(AM_LIT) && defined(OPAQUE)
      // The alpha channel of the scene tells the occlusion pass how much of the light is ambient. Sunlight, lamps and haze are not occluded.
      vec3 amLit = gl_FragColor.rgb * amTr;
      gl_FragColor.a = clamp(amAmbient, 0.0, 1.0) * amLum(amLit) / max(amLum(amLit + amHz), 1e-5);
    #endif
    gl_FragColor.rgb = gl_FragColor.rgb * amTr + amHz;
  #endif
  gl_FragColor.rgb = amEncode(max(gl_FragColor.rgb, 0.0));
}
`;

function replace(src: string, find: string, by: string): string { return src.includes(find) ? src.replace(find, () => by) : src; }

const lightsBegin = (() => {
  let s = THREE.ShaderChunk.lights_fragment_begin as string;
  s = replace(s, 'getDirectionalLightInfo( directionalLight, directLight );', /* glsl */ `getDirectionalLightInfo( directionalLight, directLight );
    #if UNROLLED_LOOP_INDEX == 0
      directLight.color *= amSunVis;
    #endif`);
  s = replace(s, '#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )', `#if defined(RE_Direct) && AM_LIGHTS
    ${LIGHT_LOOP_GLSL}
    #endif
    #if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )`);
  return /* glsl */ `
  vec3 amGeoN = transformNormalByInverseViewMatrix(nonPerturbedNormal, viewMatrix);
  float amSunVis = amSunCol.r + amSunCol.g > 0.0 ? amSunShadow(vAmPos, amGeoN) * amCloud(vAmPos) : 1.0;
  ${s}`;
})();

/** Appends code to the end of main(). */
function atEnd(src: string, code: string): string { const i = src.lastIndexOf('}'); return `${src.slice(0, i)}\n${code}\n}`; }
function beforeMain(src: string, code: string): string { return src.replace(/void\s+main\s*\(\s*(void)?\s*\)/, (m) => `${code}\n${m}`); }

export function patchShader(shader: { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }, m: THREE.Material, f: PatchFlags, shared: PatchShared, own: Record<string, THREE.IUniform>): void {
  const lit = !!((m as THREE.MeshStandardMaterial).isMeshStandardMaterial || (m as THREE.MeshLambertMaterial).isMeshLambertMaterial || (m as THREE.MeshPhongMaterial).isMeshPhongMaterial);
  const depth = !!(m as THREE.MeshDepthMaterial).isMeshDepthMaterial;
  const custom = !!(m as THREE.ShaderMaterial).isShaderMaterial;
  // three hands its program parameters to onBeforeCompile: batched prefabs always carry a LOD fade.
  const fade = f.fade || !!(shader as { batching?: boolean }).batching;
  Object.assign(shader.uniforms, shared.uniforms, own);
  const defines = [
    lit && 'AM_LIT', f.surface && 'AM_SURFACE', f.surface === 'triplanar' && 'AM_TRIPLANAR', f.overlay && shared.quality > 0 && 'AM_OVERLAY', f.breakTiling && shared.quality > 0 && 'AM_BREAK',
    f.wind && 'AM_WIND', f.translucent && 'AM_TRANSLUCENT', fade && 'AM_FADE', f.glass && 'AM_GLASS', f.local && 'AM_LOCAL', lit && 'AM_PROBES',
    f.additive && 'AM_ADDITIVE',
  ].filter(Boolean).map((d) => `#define ${d}`).join('\n') + `\n#define AM_SHADOW ${lit ? shared.shadow : 0}\n#define AM_QUALITY ${shared.quality}\n#define AM_LIGHTS 1\n`;

  let v = shader.vertexShader;
  v = beforeMain(v, defines + VERTEX_PARS + (f.wind ? WIND_PARS : ''));
  if (f.wind) v = replace(v, '#include <project_vertex>', WIND_PROJECT);
  let p = shader.fragmentShader;
  // Shadow passes only need the wind and the holes of alpha tested surfaces.
  if (depth) {
    if (f.surface) {
      const uv = f.surface === 'uv' ? 'uv' : 'amAxis.y > 0.5 ? position.xz : amAxis.x > 0.5 ? position.zy : position.xy';
      v = atEnd(beforeMain(v, 'varying highp vec2 vAmCut;'), `vec3 amAxis = abs(normal); vAmCut = (${uv}) * amMatA.x;`).replace('varying highp vec2 vAmCut;', 'varying highp vec2 vAmCut; uniform vec4 amMatA;');
      p = beforeMain(p, 'varying highp vec2 vAmCut; uniform sampler2D amAlb;');
      p = replace(p, '#include <map_fragment>', 'diffuseColor.a *= texture(amAlb, vAmCut).a;');
    }
    shader.vertexShader = v;
    shader.fragmentShader = p;
    return;
  }
  if (custom && shared.logDepth && !v.includes('logdepthbuf_vertex')) {
    v = atEnd(beforeMain(v, 'varying highp float vAmW;'), 'vAmW = 1.0 + gl_Position.w;');
    p = atEnd(beforeMain(p, 'uniform float logDepthBufFC; varying highp float vAmW;'), 'gl_FragDepth = log2(vAmW) * logDepthBufFC * 0.5;');
  }
  shader.vertexShader = atEnd(v, VERTEX_MAIN);

  p = beforeMain(p, defines + FRAGMENT_PARS);
  if (fade) p = p.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, (s) => `${s}
    { float amD = amIgn(gl_FragCoord.xy); if (amD >= vAmFade.y || amD < 1.0 - vAmFade.x) discard; }`);
  if (custom) { shader.fragmentShader = atEnd(p, FINAL_STAGE); return; }
  if (f.surface) {
    p = replace(p, '#include <map_fragment>', 'amSurface();\n diffuseColor.rgb *= amAlbedo;\n#ifdef USE_ALPHATEST\n diffuseColor.a *= amHeight;\n#endif');
    // With multisampling a pixel on a silhouette can be shaded beside its triangle, where the vertex colour runs on below zero: a black dot in the sky.
    p = replace(p, '#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = clamp(diffuseColor.rgb, 0.0, 1.0);');
    p = replace(p, '#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * amArmV.g;');
    p = replace(p, '#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * amArmV.b;');
  }
  // The edge lies in the middle of the ramp: leaves keep their size, and a multisampled picture gets it in steps of coverage.
  p = replace(p, '#include <alphatest_fragment>', `#if defined(USE_ALPHATEST) && defined(ALPHA_TO_COVERAGE)
    diffuseColor.a = clamp((diffuseColor.a - alphaTest) / max(fwidth(diffuseColor.a), 1e-4) + 0.5, 0.0, 1.0);
    if (diffuseColor.a <= 0.0) discard;
    #else
    #include <alphatest_fragment>
    #endif`);
  if (lit) {
    p = replace(p, '#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL_STAGE}`);
    p = replace(p, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= amExpo.y;');
    // Leaves hide each other from most of the sky, and thousands of edges at a grazing angle would sparkle white.
    if (f.translucent) p = replace(p, '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 *= 0.3; material.specularColor *= 0.6; material.specularColorBlended *= 0.6;');
    p = replace(p, '#include <lights_fragment_begin>', lightsBegin);
    p = replace(p, '#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${PROBE_STAGE}`);
    p = replace(p, '#include <aomap_fragment>', `#include <aomap_fragment>\n${AO_STAGE}\n${TRANSLUCENT_STAGE}
      amAmbient = amLum(reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular) / max(amLum(reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular + reflectedLight.directDiffuse + reflectedLight.directSpecular + totalEmissiveRadiance), 1e-5);`);
    if (f.glass) p = replace(p, '#include <opaque_fragment>', /* glsl */ `
      float amF = clamp(max3(totalSpecular), 0.0, 1.0);
      gl_FragColor = vec4(totalDiffuse * opacity + totalSpecular + totalEmissiveRadiance, clamp(opacity + amF * (1.0 - opacity), 0.0, 1.0));`);
  }
  p = replace(p, '#include <fog_fragment>', FINAL_STAGE);
  shader.fragmentShader = p;
}
