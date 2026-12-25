// One material for the whole airframe. Colour, roughness, metalness, clear coat and the surface pattern travel in the vertices, so carbon, anodised aluminium,
// printed TPU, circuit boards and labels end up in the same draw call. Patterns are computed analytically and fade out before they alias.
import * as THREE from 'three';

export interface DroneUniforms {
  /** Printed labels and circuit boards. */
  dAtlas: THREE.IUniform<THREE.Texture | null>;
  /** Visibility field of the airframe: rgb = 2 * L1, a = L0 of the open directions, over the box dBox0 .. 1 / dBox1 in mm. */
  dField: THREE.IUniform<THREE.Data3DTexture | null>;
  dBox0: THREE.IUniform<THREE.Vector4>; // w: how far to step away from the surface, mm
  dBox1: THREE.IUniform<THREE.Vector4>; // w: strength, 0 in the exploded view
  dLed: THREE.IUniform<THREE.Vector4>; // rgb and mode: 0 solid, 1 rainbow
  dTime: THREE.IUniform<number>;
}
export const makeUniforms = (): DroneUniforms => ({
  dAtlas: { value: null }, dField: { value: null }, dBox0: { value: new THREE.Vector4(0, 0, 0, 3) }, dBox1: { value: new THREE.Vector4(1, 1, 1, 0) },
  dLed: { value: new THREE.Vector4() }, dTime: { value: 0 },
});

const VERT_PARS = /* glsl */ `
attribute vec4 aCol; attribute vec4 aSrf;
varying vec4 vDCol; varying vec4 vDSrf; varying highp vec2 vDUv; varying vec3 vDObj; varying vec3 vDNor;
`;
const VERT = /* glsl */ `
vDCol = aCol; vDSrf = aSrf; vDUv = uv; vDObj = position * 1000.0; vDNor = normal;
`;

const FRAG_PARS = /* glsl */ `
varying vec4 vDCol; varying vec4 vDSrf; varying highp vec2 vDUv; varying vec3 vDObj; varying vec3 vDNor;
uniform sampler2D dAtlas; uniform highp sampler3D dField; uniform vec4 dBox0; uniform vec4 dBox1; uniform vec4 dLed; uniform float dTime; uniform vec4 dMark; uniform mat3 normalMatrix;
float dRough = 0.5, dMetal = 0.0, dCoat = 0.0, dAniso = 0.0, dCoatR = 0.08; vec2 dSlope = vec2(0.0), dFib = vec2(1.0, 0.0); vec3 dGlow = vec3(0.0);
float dHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float dNoise(vec3 p) {
  vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  vec2 a = i.xy + i.z * vec2(37.0, 17.0), b = a + vec2(37.0, 17.0);
  float x0 = mix(mix(dHash(a), dHash(a + vec2(1, 0)), f.x), mix(dHash(a + vec2(0, 1)), dHash(a + vec2(1, 1)), f.x), f.y);
  float x1 = mix(mix(dHash(b), dHash(b + vec2(1, 0)), f.x), mix(dHash(b + vec2(0, 1)), dHash(b + vec2(1, 1)), f.x), f.y);
  return mix(x0, x1, f.z);
}
vec3 dHue(float h) { return clamp(abs(fract(h + vec3(0.0, 0.6667, 0.3333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
void dSurface(inout vec3 alb) {
  int pat = int(vDSrf.z * 255.0 + 0.5);
  dRough = vDSrf.x; dMetal = vDSrf.y; dCoat = vDSrf.w;
  highp vec2 uv = vDUv;
  vec2 fw = max(fwidth(uv), vec2(1e-6));
  float px = max(fw.x, fw.y);
  // Handling marks: slow roughness drift that every real surface has.
  float smudge = dNoise(vDObj * 0.16) * 0.6 + dNoise(vDObj * 0.55) * 0.4;
  if (pat == 1) {
    // 2x2 twill of 3K tows, about 2 mm wide. Warp runs along v, weft along u.
    vec2 q = uv / 1.9; vec2 c = floor(q), f = q - c - 0.5;
    float k = mod(c.x + c.y, 4.0);
    bool warp = k < 1.5;
    // Position along the visible float, -1..1 over its two crossings.
    float along = warp ? (mod(c.y + c.x, 4.0) + f.y - 0.5) : (mod(c.x + c.y - 2.0, 4.0) + f.x - 0.5);
    float across = warp ? f.x : f.y;
    float fade = 1.0 - smoothstep(0.12, 0.40, px / 1.9);
    float crown = across * 2.0;
    // Pressed flat under the resin: the tows hardly stand out, they catch the light because their fibres run in different directions.
    vec2 sl = warp ? vec2(crown * 0.13, along * along * along * 0.13) : vec2(along * along * along * 0.13, crown * 0.13);
    dSlope = sl * fade;
    dFib = warp ? vec2(0.0, 1.0) : vec2(1.0, 0.0);
    // Filaments inside the tow.
    float fil = dHash(vec2(floor((across + 0.5) * 26.0), warp ? c.x : c.y + 71.0));
    float gap = smoothstep(0.40, 0.5, abs(across)), under = smoothstep(0.55, 1.0, abs(along));
    fil = mix(0.5, fil, 1.0 - smoothstep(0.012, 0.035, px / 1.9));
    alb *= 1.2 * mix(0.95, (0.78 + 0.44 * fil) * (1.0 - 0.38 * gap) * (1.0 - 0.30 * under) * (warp ? 1.10 : 0.90), fade);
    // The fibre direction turns over the edge of a tow; a hard switch would draw black and white saw teeth.
    dAniso = mix(0.68, 0.46, 1.0 - smoothstep(0.03, 0.15, px / 1.9)) * mix(0.3, 1.0, fade) * smoothstep(0.0, clamp(0.9 * px / 1.9, 0.08, 0.3), min(0.5 - abs(across), 1.0 - abs(along)));
    dRough = clamp(dRough + (fil - 0.5) * 0.08 * fade, 0.05, 1.0);
    // Graphite reflects more than plastic, but less than metal.
    dMetal = 0.40;
  } else if (pat == 2) {
    // Cut edge: plies of 0.25 mm, dusty from the router.
    float fade = 1.0 - smoothstep(0.045, 0.11, fw.y);
    float ply = sin(uv.y * 25.13), g = dHash(floor(vec2(uv.x * 5.0, uv.y * 4.0)));
    alb *= mix(1.15, 0.75 + 0.5 * step(0.0, ply) + 0.5 * (g - 0.5), fade);
    dSlope = vec2((g - 0.5) * 0.25, cos(uv.y * 25.13) * 0.18) * fade;
  } else if (pat == 3) {
    // Fused filament: 0.24 mm layers with slightly uneven lines.
    float fade = 1.0 - smoothstep(0.035, 0.095, fw.y);
    float w = mix(0.5, dNoise(vec3(uv.x * 0.12, floor(uv.y / 0.24) * 3.7, 1.0)), fade);
    float ph = fract(uv.y / 0.24) - 0.5;
    dSlope = vec2((w - 0.5) * 0.12, ph * 1.5) * fade;
    alb *= mix(0.91, 1.0 - 0.42 * smoothstep(0.30, 0.5, abs(ph)), fade) * (0.92 + 0.16 * w) * (0.95 + 0.1 * smudge);
    // Seen from further away the ribs are only a satin sheen.
    dRough = min(1.0, dRough + 0.10 * (1.0 - fade));
  } else if (pat == 4 || pat == 12) {
    // Turned (4) or brushed (12) metal: fine grooves that stretch the highlight.
    float s = pat == 4 ? uv.y : uv.y;
    float fade = 1.0 - smoothstep(0.03, 0.12, fw.y);
    float g = dHash(vec2(floor(s * 16.0), 3.0)) + dHash(vec2(floor(s * 41.0), 9.0)) - 1.0;
    dSlope = vec2(0.0, g * (pat == 4 ? 0.012 : 0.03) * fade);
    dFib = vec2(1.0, 0.0); dAniso = pat == 4 ? 0.45 : 0.7;
    dRough = clamp(dRough * (1.0 + g * 0.08), 0.04, 1.0);
  } else if (pat == 5) {
    vec4 t = texture2D(dAtlas, uv);
    // Alpha 1 is ink or solder mask, one half is bare gold or tin.
    alb = t.rgb;
    float bare = 1.0 - smoothstep(0.55, 0.9, t.a);
    dMetal = mix(dMetal, 1.0, bare); dRough = mix(dRough, 0.28, bare);
    // Etched copper lifts the solder mask a little.
    float h = dot(alb, vec3(0.4));
    dSlope = vec2(dFdx(h) / fw.x, dFdy(h) / fw.y) * 0.0006;
  } else if (pat == 6) {
    // Nylon webbing with rubber print.
    vec2 q = uv / vec2(1.25, 0.8); q.x += 0.5 * mod(floor(q.y), 2.0);
    vec2 f = fract(q) - 0.5; float fade = 1.0 - smoothstep(0.2, 0.45, px / 0.8);
    dSlope = f * vec2(0.55, 0.8) * fade; alb *= mix(0.85, 1.0 - 0.7 * dot(f, f) * 1.6, fade);
  } else if (pat == 7) {
    // Enamelled wire laid turn by turn.
    float p = fract(uv.y / 0.36) - 0.5, fade = 1.0 - smoothstep(0.06, 0.15, fw.y);
    dSlope = vec2(0.0, p * 2.1 * fade);
    alb *= mix(0.75, 1.0 - 0.8 * smoothstep(0.3, 0.5, abs(p)), fade); dFib = vec2(1.0, 0.0); dAniso = 0.6;
  } else if (pat == 8) {
    // Forged carbon: chopped tows pressed in every direction.
    vec2 q = uv / 5.5, ic = floor(q); float best = -1.0, ang = 0.0, edge = 1.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = ic + vec2(x, y); float r = dHash(g), a = dHash(g + 57.0) * 6.2832;
      vec2 d = q - g - vec2(dHash(g + 13.0), dHash(g + 29.0)), e = vec2(d.x * cos(a) + d.y * sin(a), -d.x * sin(a) + d.y * cos(a));
      float m = max(abs(e.x) / 1.1, abs(e.y) / (0.35 + 0.3 * r));
      if (m < 1.0 && r > best) { best = r; ang = a; edge = m; }
    }
    float fade = 1.0 - smoothstep(0.6, 2.0, px);
    dFib = vec2(cos(ang), sin(ang)); dAniso = 0.86; dMetal = 0.5; alb *= 2.0 * mix(0.8, 0.45 + 1.1 * max(best, 0.0) * (1.0 - 0.35 * smoothstep(0.8, 1.0, edge)), fade);
    dSlope = vec2(cos(ang * 3.0), sin(ang * 5.0)) * 0.05 * fade;
  } else if (pat == 9) {
    // Moulded plastic with an eroded tool finish.
    float fade = 1.0 - smoothstep(0.08, 0.25, px); vec3 o = vDObj * 5.0;
    float n = dNoise(o); dSlope = vec2(dNoise(o + vec3(0.3, 0.0, 0.2)) - n, dNoise(o + vec3(0.0, 0.3, 0.2)) - n) * 0.11 * fade;
  } else if (pat == 10) {
    float n = dNoise(vDObj * 2.2); alb *= 0.7 + 0.5 * n;
  } else if (pat == 11) {
    // LEDs: u >= 0 is the position along a user strip, u < 0 keeps the vertex colour.
    vec3 own = uv.x < -0.5 ? alb * 5.0 : (dLed.w > 0.5 ? dHue(uv.x * 0.9 + dTime * 0.35) * 0.9 + 0.03 : dLed.rgb);
    dGlow = own * (uv.x < -0.5 ? 1.0 : 9.0); alb = vec3(0.6);
  }
  // Black anodising is a thin dyed layer over bright metal, it never gets as dark as paint.
  if (dMetal > 0.8) alb = alb * 0.93 + 0.05;
  dRough = clamp(dRough * (0.86 + 0.28 * smudge), 0.035, 1.0);
  dCoatR = 0.05 + 0.10 * smudge * smudge;
}
`;
const FRAG_NORMAL = /* glsl */ `
vec3 dT = vec3(1.0, 0.0, 0.0), dB = vec3(0.0, 1.0, 0.0);
{
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vDUv), s1 = dFdy(vDUv);
  vec3 a = cross(q1, normal), b = cross(normal, q0);
  dT = a * s0.x + b * s1.x; dB = a * s0.y + b * s1.y;
  float d = max(dot(dT, dT), dot(dB, dB));
  if (d > 1e-22) { float k = inversesqrt(d); dT *= k; dB *= k; normal = normalize(normal + dT * dSlope.x + dB * dSlope.y); }
}
`;
const FRAG_MATERIAL = /* glsl */ `
#ifdef USE_CLEARCOAT
  material.clearcoat = dCoat; material.clearcoatRoughness = min(dCoatR + geometryRoughness, 1.0);
#endif
#ifdef USE_ANISOTROPY
  vec3 dF = dT * dFib.x + dB * dFib.y; dF -= normal * dot(dF, normal);
  float dl = dot(dF, dF);
  if (dAniso > 0.0 && dl > 1e-8) {
    material.anisotropy = dAniso; material.alphaT = mix(pow2(material.roughness), 1.0, pow2(dAniso));
    material.anisotropyT = dF * inversesqrt(dl); material.anisotropyB = normalize(cross(normal, material.anisotropyT));
  } else {
    // Any valid frame will do; the one three derives from constant coordinates is zero and poisons the pixel with NaN.
    material.anisotropy = 0.0; material.alphaT = pow2(material.roughness);
    material.anisotropyT = normalize(cross(normal, abs(normal.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))); material.anisotropyB = cross(normal, material.anisotropyT);
  }
#endif
`;
const FRAG_AO = /* glsl */ `
#ifdef DRONE_POOL
{ float pool = 1.0 / pow(1.0 + dot(vAmPos.xz, vAmPos.xz) * DRONE_POOL, 1.6); reflectedLight.indirectDiffuse *= pool; reflectedLight.indirectSpecular *= mix(pool, 1.0, 0.3);
  #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect *= mix(pool, 1.0, 0.3);
  #endif
}
#endif
{
  // Open directions around this point of the airframe as first order harmonics: one fetch gives occlusion for any normal and any reflection.
  vec3 dN = normalize(vDNor);
  float ao = vDCol.a, so = vDCol.a, sv = 1.0;
  if (dBox1.w > 0.0) {
    vec4 f = texture(dField, (vDObj + dN * dBox0.w - dBox0.xyz) * dBox1.xyz);
    vec3 l1 = f.rgb * 2.0 - 1.0;
    float open = clamp(f.a + dot(l1, dN), 0.0, 1.0);
    // View space directions back to the drone.
    vec3 r = reflect(-geometryViewDir, geometryNormal) * normalMatrix;
    float refl = clamp(f.a + 1.5 * dot(l1, r), 0.0, 1.0);
    ao *= mix(1.0, open, dBox1.w); so *= mix(1.0, mix(refl, open, 0.35), dBox1.w);
    #if NUM_DIR_LIGHTS > 0
      sv = mix(1.0, clamp((f.a + 1.5 * dot(l1, directionalLights[0].direction * normalMatrix)) * 2.2, 0.0, 1.0), dBox1.w);
    #endif
  }
  // Multiple bounces between bright parts keep the cavities from going black.
  vec3 bounce = max(vec3(ao), ((ao * (2.0404 * material.diffuseContribution - 0.3324) - 4.7951 * material.diffuseContribution + 0.6417) * ao + 2.7552 * material.diffuseContribution + 0.6903) * ao);
  reflectedLight.indirectDiffuse *= bounce; reflectedLight.indirectSpecular *= so;
  reflectedLight.directDiffuse *= sv; reflectedLight.directSpecular *= sv;
  #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect *= so; clearcoatSpecularDirect *= sv;
  #endif
}
`;

type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> };
export function injectSurface(s: Shader, u: DroneUniforms, mark: THREE.IUniform<THREE.Vector4>): void {
  Object.assign(s.uniforms, u, { dMark: mark });
  s.vertexShader = s.vertexShader.replace('#include <common>', () => `#include <common>\n${VERT_PARS}`).replace('#include <begin_vertex>', () => `#include <begin_vertex>\n${VERT}`);
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', () => `#include <common>\n${FRAG_PARS}`)
    .replace('#include <color_fragment>', () => '#include <color_fragment>\nvec3 dAlb = vDCol.rgb * vDCol.rgb; dSurface(dAlb); diffuseColor.rgb = dAlb * dMark.w;')
    .replace('#include <roughnessmap_fragment>', () => '#include <roughnessmap_fragment>\nroughnessFactor = dRough;')
    .replace('#include <metalnessmap_fragment>', () => '#include <metalnessmap_fragment>\nmetalnessFactor = dMetal;')
    .replace('#include <normal_fragment_maps>', () => `#include <normal_fragment_maps>\n${FRAG_NORMAL}`)
    .replace('#include <emissivemap_fragment>', () => '#include <emissivemap_fragment>\ntotalEmissiveRadiance += dGlow + dMark.rgb * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.4) * 1.7;')
    .replace('#include <lights_physical_fragment>', () => `#include <lights_physical_fragment>\n${FRAG_MATERIAL}`)
    .replace('#include <aomap_fragment>', () => `#include <aomap_fragment>\n${FRAG_AO}`);
}

/** `hero` is the garage version with clear coat and stretched highlights, the flight version is a plain standard material. */
export function airframeMaterial(u: DroneUniforms, hero: boolean, mark = new THREE.Vector4(0, 0, 0, 1)): THREE.MeshStandardMaterial {
  const m = hero ? new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.06, anisotropy: 0.5, roughness: 1 }) : new THREE.MeshStandardMaterial({ roughness: 1 });
  const uniform = { value: mark };
  m.onBeforeCompile = (s) => injectSurface(s as unknown as Shader, u, uniform);
  m.customProgramCacheKey = () => `drone-body-${hero ? 1 : 0}`;
  m.name = hero ? 'drone' : 'drone-flight';
  return m;
}

/** Tinted polycarbonate: thin parts let light through, highlights stay on top. Per pixel opacity in vDCol.a. */
export function propMaterial(u: DroneUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshPhysicalMaterial({ roughness: 1, transparent: true, ior: 1.58, clearcoat: 0 });
  const mark = { value: new THREE.Vector4(0, 0, 0, 1) }, fade = { value: 1 };
  m.userData.fade = fade; m.userData.mark = mark;
  m.onBeforeCompile = (s) => {
    injectSurface(s as unknown as Shader, u, mark);
    Object.assign(s.uniforms, { dFade: fade });
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform float dFade;\nvoid main() {')
      // Light travels a longer way through the plastic when the surface is seen at a flat angle.
      .replace('#include <emissivemap_fragment>', () => `#include <emissivemap_fragment>
        float dNv = max(abs(dot(normal, normalize(vViewPosition))), 0.12);
        float dOp = 1.0 - pow(max(1.0 - vDCol.a, 0.0), 1.0 / dNv);
        dOp = clamp(dOp, 0.0, 1.0) * dFade;
        // Pale dye swallows little of what is behind it, smoke and black swallow a lot.
        float dCover = dOp * mix(0.96, 0.50, smoothstep(0.02, 0.62, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))));
        #define opacity dOp`)
      .replace(FRAG_AO, () => /* glsl */ `
        #if defined(USE_ENVMAP) && defined(STANDARD)
          // Backlight: what falls on the far side glows through, saturated by the dye.
          reflectedLight.indirectDiffuse += getIBLIrradiance(-geometryNormal) * diffuseColor.rgb * RECIPROCAL_PI * (1.0 - 0.7 * vDCol.a);
        #endif
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse += saturate(dot(-geometryNormal, directionalLights[0].direction)) * directionalLights[0].color * diffuseColor.rgb * RECIPROCAL_PI * 0.55 * DRONE_SUN;
        #endif`)
      .replace('#include <opaque_fragment>', () => `#include <opaque_fragment>\n${GLASS_OUT}`);
  };
  m.customProgramCacheKey = () => 'drone-prop';
  m.defines = { ...m.defines, DRONE_SUN: 'amSunVis' };
  m.name = 'drone-prop';
  return m;
}
/** Premultiplied output: only the diffuse part is thinned by the opacity. Overrides whatever the opaque chunk wrote. */
const GLASS_OUT = /* glsl */ `
{ float hi = clamp(max(totalSpecular.r, max(totalSpecular.g, totalSpecular.b)), 0.0, 1.0);
  gl_FragColor = vec4(totalDiffuse * dCover * 0.86 + totalSpecular * dFade + totalEmissiveRadiance, clamp(dCover + hi * (1.0 - dCover) * dFade, 0.0, 1.0)); }
`;

/** Front glass of the camera and of the action camera. Goes through the glass path of the engine. */
export function lensMaterial(): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x050608, roughness: 0.03, transparent: true, opacity: 0.18, ior: 1.6, iridescence: 0.7, iridescenceIOR: 1.9, iridescenceThicknessMinimum: 260, iridescenceThicknessMaximum: 420 });
  m.name = 'drone-lens';
  return m;
}

/**
 * Spinning propeller. The blade pattern is box filtered over the angle swept during the exposure, so the same disc shows frozen blades, streaks and an even veil.
 * uv = (radius 0..1, chord angle), aCol.a is unused; geometry sits on the swept volume.
 */
export interface DiscUniforms { dSweep: THREE.IUniform<number>; dAngle: THREE.IUniform<number>; dBlades: THREE.IUniform<number>; dGain: THREE.IUniform<number>; dTip: THREE.IUniform<number>; dTint: THREE.IUniform<THREE.Color>; dDir: THREE.IUniform<number> }
export function discMaterial(): { material: THREE.MeshStandardMaterial; u: DiscUniforms } {
  const u: DiscUniforms = { dSweep: { value: 0 }, dAngle: { value: 0 }, dBlades: { value: 3 }, dGain: { value: 0 }, dTip: { value: 1 }, dTint: { value: new THREE.Color(1, 1, 1) }, dDir: { value: 1 } };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.38, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aDisc; varying vec2 vDisc; varying vec3 vPlane; varying vec3 vTan;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDisc = aDisc; vPlane = position; vTan = normalize(normalMatrix * vec3(position.z, 0.0, -position.x) + vec3(1e-6));');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', () => /* glsl */ `#include <common>
        varying vec2 vDisc; varying vec3 vPlane; varying vec3 vTan;
        uniform float dSweep, dAngle, dBlades, dGain, dTip, dDir; uniform vec3 dTint;
        float dOp;
        float dCover(float phi, float w) {
          // Integral of the periodic blade pattern over the sweep, analytic. Pattern: 1 for |a| < w / 2, period p.
          float p = 6.2831853 / dBlades; float s = max(dSweep, 0.012);
          float a = phi - s * 0.5, b = phi + s * 0.5;
          float ia = floor(a / p + 0.5) * w + clamp(a - floor(a / p + 0.5) * p, -w * 0.5, w * 0.5);
          float ib = floor(b / p + 0.5) * w + clamp(b - floor(b / p + 0.5) * p, -w * 0.5, w * 0.5);
          return (ib - ia) / s;
        }`)
      .replace('#include <color_fragment>', () => /* glsl */ `#include <color_fragment>
        float dR = vDisc.x;
        if (dR > dTip) discard;
        float phi = atan(vPlane.x, vPlane.z) - dAngle;
        float cov = dCover(phi, vDisc.y);
        diffuseColor.rgb = dTint;
        // Two walls of the swept volume share the coverage. Grazing rays cross more blades.
        float nvD = max(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.10);
        dOp = clamp(1.0 - pow(1.0 - clamp(cov, 0.0, 0.98) * 0.27, 1.0 / (0.35 + 0.65 * nvD)), 0.0, 0.9) * dGain;
        dOp *= smoothstep(dTip, dTip - 0.035, dR) * 0.85 + 0.15 * step(dR, dTip);`)
      .replace('#include <normal_fragment_maps>', () => /* glsl */ `#include <normal_fragment_maps>
        // Blades are pitched, so their mean normal leans against the direction of rotation: that makes the two bright fans opposite each other.
        normal = normalize(normal + normalize(vTan) * dDir * 0.42 * faceDirection);`)
      .replace('#include <opaque_fragment>', () => /* glsl */ `#include <opaque_fragment>
        gl_FragColor = vec4(totalDiffuse * dOp + totalSpecular * min(dOp * 1.6, 1.0), dOp);`);
  };
  m.customProgramCacheKey = () => 'drone-disc';
  m.name = 'drone-disc';
  return { material: m, u };
}
