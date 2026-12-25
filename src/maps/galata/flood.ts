// Floodlight that belongs to the building: warm lamps on the ground, on the ledges and behind the railing light the stone in the shader, with the relief of the
// texture, at any distance. Real lamps would fade out thirty metres away and the probes are too coarse for the sweep of light on a round wall.
import type * as THREE from 'three';
import type { Build, Surf } from '../../world/prefabs/urban/lib/build';

const done = new WeakMap<THREE.Material, Map<string, THREE.Material>>();
/** `glsl` is the body of `vec3 flood(vec3 p, vec3 n, vec3 v)`: light in the colour of the lamps at the place p of the prefab with the normal n; v is the plain face normal. */
export function flooded(b: Build, s: Surf, key: string, glsl: string): Surf {
  if (b.dry || !(s.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) return s;
  let all = done.get(s.material); if (!all) done.set(s.material, (all = new Map()));
  let m = all.get(key);
  if (!m) {
    m = s.material.clone(); m.name = `${s.material.name}-${key}`; const inner = m.onBeforeCompile, cache = m.customProgramCacheKey;
    m.onBeforeCompile = (sh, r) => {
      inner.call(m, sh, r);
      sh.vertexShader = `varying vec3 vFloodP; varying vec3 vFloodN; varying mat3 vFloodM;\n${sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
vFloodP = position; vFloodN = normal; { mat4 fm = modelMatrix;
#ifdef USE_INSTANCING
fm = fm * instanceMatrix;
#endif
#ifdef USE_BATCHING
fm = fm * batchingMatrix;
#endif
vFloodM = transpose(mat3(fm)); }`)}`;
      sh.fragmentShader = `varying vec3 vFloodP; varying vec3 vFloodN; varying mat3 vFloodM;
float floodRing(vec3 p, vec3 n, float R, float y, float count, float reach) {
  float w = 6.2831853 / count, a = atan(p.x, p.z), k = floor(a / w), s = 0.0;
  for (int i = 0; i < 2; i++) { float q = (k + float(i)) * w; vec3 L = vec3(sin(q) * R, y, cos(q) * R) - p; float d = dot(L, L); s += max(dot(n, L) / sqrt(d), 0.0) / (1.0 + d / (reach * reach)); }
  return s;
}
vec3 flood(vec3 p, vec3 n, vec3 v) { ${glsl} }
${sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * flood(vFloodP, normalize(vFloodM * inverseTransformDirection(normal, viewMatrix)), normalize(vFloodN));`)}`;
    };
    m.customProgramCacheKey = () => `${cache.call(m)}|flood-${key}`;
    all.set(key, m);
  }
  return { ...s, id: `${s.id}|${key}`, material: m };
}
