// Per-frame constants shared by every world material and post pass, uploaded once per render call as a uniform buffer.
import * as THREE from 'three';

export const MAX_CASCADES = 4;
export const MAX_LIGHTS = 8;

/** Offsets in vec4 units. Must match the AmFrame block below. */
const LAYOUT = {
  cam: 0, // xyz camera position, w time in seconds
  sun: 1, // xyz direction towards the sun, w strength of the sun glow in the haze
  sunCol: 2, // rgb exposed sun irradiance, w depth of the cloud shadows
  expo: 3, // exposure, emissive scale, wetness of the map, exposed environment intensity
  fogA: 4, // density, height falloff, base height, minimum transmittance
  fogB: 5, // rgb tint, w weight of the tint against the sky colour
  fogC: 6, // mip of the environment used as haze colour, phase g, wavelength dependence, rain amount
  wind: 7, // xz direction * speed, y turbulence, w gust
  shX: 8, shY: 9, shZ: 10, // world -> light space rows
  shMisc: 11, // cascade count, tan of the sun radius * 2, atlas texel size (uv), half the angle of a pixel
  shC: 12, // [4] scale, offset xy, world size of a texel
  shT: 16, // [4] tile offset xy, tile scale xy
  shD: 20, // [4] depth scale, depth offset, -, -
  prMin: 24, // xyz min corner, w enabled
  prInv: 25, // xyz 1 / size, w cell size
  prDim: 26, // xyz dims, w 1 / reach of the floodlights around the origin, 0 = a real sun
  env0: 27, env1: 28, env2: 29, // rows of the rotation world -> environment map
  misc: 30, // light count, lod dither seed, sin(sun elevation), interior brightness of unlit far shadow
  lightP: 31, // [8] position, 1 / range^2
  lightC: 39, // [8] exposed colour, cos of the outer cone (-2 for point lights)
  lightD: 47, // [8] direction, 1 / (cos inner - cos outer)
} as const;
export const FRAME_VEC4S = 55;

export const FRAME_GLSL = /* glsl */ `
layout(std140) uniform AmFrame {
  highp vec4 amCam; vec4 amSun; vec4 amSunCol; vec4 amExpo;
  highp vec4 amFogA; vec4 amFogB; vec4 amFogC; highp vec4 amWind;
  highp vec4 amShX; highp vec4 amShY; highp vec4 amShZ; highp vec4 amShMisc;
  highp vec4 amShC[${MAX_CASCADES}]; highp vec4 amShT[${MAX_CASCADES}]; highp vec4 amShD[${MAX_CASCADES}];
  highp vec4 amPrMin; highp vec4 amPrInv; highp vec4 amPrDim;
  vec4 amEnv0; vec4 amEnv1; vec4 amEnv2; vec4 amMisc;
  highp vec4 amLightP[${MAX_LIGHTS}]; vec4 amLightC[${MAX_LIGHTS}]; vec4 amLightD[${MAX_LIGHTS}];
};
`;

export class FrameBlock {
  readonly data = new Float32Array(FRAME_VEC4S * 4);
  readonly group: THREE.UniformsGroup;

  constructor() {
    this.group = new THREE.UniformsGroup();
    this.group.setName('AmFrame');
    this.group.add(new THREE.Uniform(this.data));
  }

  set(key: keyof typeof LAYOUT, x: number, y: number, z: number, w: number, index = 0): void {
    const o = (LAYOUT[key] + index) * 4;
    const d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = w;
  }
  setW(key: keyof typeof LAYOUT, w: number, index = 0): void { this.data[(LAYOUT[key] + index) * 4 + 3] = w; }
  setAt(key: keyof typeof LAYOUT, component: 0 | 1 | 2 | 3, v: number, index = 0): void { this.data[(LAYOUT[key] + index) * 4 + component] = v; }
  get(key: keyof typeof LAYOUT, component: 0 | 1 | 2 | 3, index = 0): number { return this.data[(LAYOUT[key] + index) * 4 + component]!; }

  /** Lets a material read the block. Not copied by Material.clone(), so the material patch calls this again for clones. */
  attach(m: THREE.Material): void { (m as THREE.Material & { uniformsGroups?: THREE.UniformsGroup[] }).uniformsGroups = [this.group]; }
}
