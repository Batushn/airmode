// Snow and moss on stone and wood, grey tones of photographed stone, and fine grain for scans that are larger than their textures.
import * as THREE from 'three';
import type { PrefabContext, TextureId } from '../../core/types';
import { extend, swap } from './foliage';

export type Cap = 'none' | 'moss' | 'snow';
const caps = new WeakMap<THREE.Material, Map<Cap, THREE.Material>>();
/** Copy of a world material with moss or snow on everything that looks up. The copy is cached with its original. */
export function capped<T extends THREE.Material>(m: T, cap: Cap): T {
  if (cap === 'none' || !(m as unknown as THREE.MeshStandardMaterial).isMeshStandardMaterial) return m;
  let own = caps.get(m);
  if (!own) caps.set(m, (own = new Map()));
  const hit = own.get(cap);
  if (hit) return hit as T;
  const c = m.clone() as T;
  // the noise and the world position come from the engine patch, which is applied after this hook
  extend(c, `cap-${cap}`, (s) => {
    s.fragmentShader = swap(s.fragmentShader, '#include <lights_physical_fragment>', /* glsl */ `
      {
        vec3 capN = transformNormalByInverseViewMatrix(normal, viewMatrix);
        float capA = texture(amNoise, vAmPos.xz / 2.9 + vAmPos.y * 0.11).r, capB = texture(amNoise, vAmPos.xz / 0.61 + vAmPos.y * 0.4).g;
        ${cap === 'snow' ? /* glsl */ `
          float capM = smoothstep(0.30, 0.46, dot(capN, vec3(0.16, 0.96, 0.23)) + (capA - 0.5) * 0.35 + (capB - 0.5) * 0.3);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.65, 0.72) * (0.9 + 0.16 * capB), capM);
          roughnessFactor = mix(roughnessFactor, 0.62, capM);
          normal = normalize(mix(normal, nonPerturbedNormal, capM * 0.6));` : /* glsl */ `
          float capM = smoothstep(0.46, 0.92, capN.y * 0.62 + capA * 0.5 + (capB - 0.5) * 0.55);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.030, 0.043, 0.009), vec3(0.105, 0.125, 0.026), capB) * (0.7 + 0.7 * capA), capM * 0.92);
          roughnessFactor = mix(roughnessFactor, 0.96, capM);`}
      }
      #include <lights_physical_fragment>`);
  });
  own.set(cap, c);
  return c;
}

const tones = new WeakMap<THREE.Material, Map<string, THREE.Material>>();
/** Copy of a world material with its colour multiplied, brighter than white is allowed. */
export function toned<T extends THREE.MeshStandardMaterial>(m: T, rgb: readonly [number, number, number]): T {
  let own = tones.get(m);
  if (!own) tones.set(m, (own = new Map()));
  const key = rgb.join();
  let c = own.get(key) as T | undefined;
  if (!c) { c = m.clone() as T; c.color.setRGB(rgb[0], rgb[1], rgb[2]); own.set(key, c); }
  return c;
}

/** The live map slots of a world material: they start with a plain colour and get the real maps when those have arrived. */
function mapSlots(m: THREE.Material): Record<string, THREE.IUniform> {
  const s = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  m.onBeforeCompile(s as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  return s.uniforms;
}
const grains = new WeakMap<THREE.Material, THREE.Material>();
/** Cliffs of 90 m have texels as large as a hand. Close to the camera a second, small stone texture gives them grain. */
export function grained<T extends THREE.Material>(ctx: PrefabContext, m: T, texture: TextureId, metres: number): T {
  if (!(m as unknown as THREE.MeshStandardMaterial).isMeshStandardMaterial) return m;
  const hit = grains.get(m);
  if (hit) return hit as T;
  const c = m.clone() as T, maps = mapSlots(ctx.material(texture));
  extend(c, 'grain', (s) => {
    s.uniforms.grainA = maps.amAlb!; s.uniforms.grainN = maps.amNrm!; s.uniforms.grainK = { value: 1 / metres };
    s.fragmentShader = swap(s.fragmentShader, '#include <common>', '#include <common>\nuniform sampler2D grainA; uniform sampler2D grainN; uniform float grainK;');
    s.fragmentShader = swap(s.fragmentShader, '#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
      {
        vec3 gP = vAmPos * grainK, gX = dFdx(gP), gY = dFdy(gP);
        float gNear = 1.0 - smoothstep(5.0, 34.0, distance(vAmPos, cameraPosition));
        if (gNear > 0.0) {
          vec3 gN = transformNormalByInverseViewMatrix(normal, viewMatrix), gW = pow(abs(gN), vec3(6.0));
          gW /= gW.x + gW.y + gW.z;
          vec3 gA = textureGrad(grainA, gP.zy, gX.zy, gY.zy).rgb * gW.x + textureGrad(grainA, gP.xz, gX.xz, gY.xz).rgb * gW.y + textureGrad(grainA, gP.xy, gX.xy, gY.xy).rgb * gW.z;
          vec3 gM = textureLod(grainA, vec2(0.5), 12.0).rgb;
          vec2 tx = textureGrad(grainN, gP.zy, gX.zy, gY.zy).xy * 2.0 - 1.0, ty = textureGrad(grainN, gP.xz, gX.xz, gY.xz).xy * 2.0 - 1.0, tz = textureGrad(grainN, gP.xy, gX.xy, gY.xy).xy * 2.0 - 1.0;
          vec3 gG = (vec3(0.0, tx.y, tx.x) * gW.x + vec3(ty.x, 0.0, ty.y) * gW.y + vec3(tz.x, tz.y, 0.0) * gW.z) * gNear;
          diffuseColor.rgb *= mix(vec3(1.0), clamp(gA / max(gM, vec3(0.01)), 0.35, 2.2), 0.75 * gNear);
          normal = normalize(mat3(viewMatrix) * (gN + gG - gN * dot(gN, gG)));
        }
      }`);
  });
  grains.set(m, c);
  return c;
}
