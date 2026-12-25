// Snow and moss on stone and wood.
import * as THREE from 'three';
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
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.84, 0.90) * (0.94 + 0.1 * capB), capM);
          roughnessFactor = mix(roughnessFactor, 0.62, capM);
          normal = normalize(mix(normal, nonPerturbedNormal, capM * 0.75));` : /* glsl */ `
          float capM = smoothstep(0.46, 0.92, capN.y * 0.62 + capA * 0.5 + (capB - 0.5) * 0.55);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.030, 0.043, 0.009), vec3(0.105, 0.125, 0.026), capB) * (0.7 + 0.7 * capA), capM * 0.92);
          roughnessFactor = mix(roughnessFactor, 0.96, capM);`}
      }
      #include <lights_physical_fragment>`);
  });
  own.set(cap, c);
  return c;
}
