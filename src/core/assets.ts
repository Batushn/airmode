// Manifest types and loader contract. Implementation is owned by the asset module, see docs/ARCHITECTURE.md.
import type * as THREE from 'three';
import type { ModelId, SkyId, TextureId, Vec3 } from './types';

export interface TextureInfo {
  /** Files relative to assets/, KTX2. `arm` packs AO, roughness, metalness. `height` lives in the alpha of `albedo` when `heightInAlpha`. */
  albedo: string; normal: string; arm: string;
  heightInAlpha?: boolean;
  /** Real size in metres of one repeat. */
  size_m: number;
  /** Mean linear albedo, for bounce light and far LODs. */
  avg: Vec3;
  /** Mean roughness. */
  rough: number;
  tags: string[];
  /** Pixels of the albedo map (normal: same, arm: half). */
  res?: number;
  /** Transfer size of the whole set in bytes. */
  bytes?: number;
  /** Per file: pixels, then the length of the file without its 1, 2, 3 largest levels. See ktx2-cut.ts. */
  mips?: Record<'albedo' | 'normal' | 'arm', number[]>;
}
export interface ModelInfo {
  url: string; // glb with KTX2 textures and meshopt, one top-level node per LOD: LOD0, LOD1, ...
  lods: { tris: number; distance: number }[];
  /** Low poly collision mesh node name inside the glb, if any. */
  collider?: string;
  bounds: { min: Vec3; max: Vec3 };
  tags: string[];
  /** Foliage cards need alpha test and wind. */
  foliage?: boolean;
  /** Pre-rendered billboard atlas for far trees. */
  impostor?: { albedo: string; normal: string; views: number; size: [w: number, h: number]; center_y: number };
  /** Several models can share one glb (modules of a kit): prefix of the node names, `<node>:LOD0`, `<node>:COLLIDER`. */
  node?: string;
  /** Transfer size of the glb in bytes. */
  bytes?: number;
}
export interface SkyInfo {
  /** Low resolution linear radiance (sun disc and glare removed) for lighting: equirect, KTX2 half float. */
  light: string;
  /** High resolution background, 8 bit. Radiance = texel (sRGB decoded by the sampler) * gain map. Use SKY_GLSL of assets-loader.ts. */
  background: string;
  /** Low resolution half float gain map of the background (red channel). */
  gain: string;
  kind: 'day' | 'golden' | 'overcast' | 'dusk' | 'night' | 'indoor';
  /**
   * Direction towards the sun or moon in world space before sky_rotation. color (linear, largest channel 1) * intensity is the irradiance
   * on a surface facing the sun in the units of the light map, i.e. exactly what THREE.DirectionalLight(color, intensity) needs next to
   * the light map with environmentIntensity 1. Null without a visible sun.
   */
  sun: { dir: Vec3; color: Vec3; intensity: number } | null;
  /** 9 SH coefficients x RGB of the radiance without the sun disc, basis and order of THREE.SphericalHarmonics3 (use with LightProbe.sh or getIrradianceAt / PI). */
  sh: number[][];
  /** Mean radiance of the horizon band, linear RGB: default fog colour. */
  horizon: Vec3;
  /** Radiances are scaled so that a white diffuse card in this light has radiance 1. This is the photographic intent on top: 1 at noon, darker at dusk and night. */
  exposure: number;
  /** Rough real illuminance in lux, to put artificial light in proportion. */
  lux?: number;
  tags: string[];
  /** Transfer size of the three files in bytes. */
  bytes?: number;
}
export interface Manifest {
  version: 1;
  textures: Record<TextureId, TextureInfo>;
  models: Record<ModelId, ModelInfo>;
  skies: Record<SkyId, SkyInfo>;
  misc: Record<string, string>;
  credits: { asset: string; author: string; source: string; license: string }[];
}
export interface LoadedTextureSet { info: TextureInfo; albedo: THREE.Texture; normal: THREE.Texture; arm: THREE.Texture }
export interface LoadedModelPart { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4 }
export interface LoadedModel {
  info: ModelInfo;
  lods: { distance: number; parts: LoadedModelPart[] }[];
  /** Float positions in model space with index, no other attributes. */
  collider?: THREE.BufferGeometry;
  bounds: THREE.Box3;
}
/** Equirect textures in the orientation of three.js (`equirectUv`). `background` is 8 bit and has to be multiplied with `gain`, see SKY_GLSL. */
export interface LoadedSky { info: SkyInfo; light: THREE.Texture; background: THREE.Texture; gain: THREE.Texture }
/** One array texture per map kind, layer i = ids[i]. All layers share the size of the smallest set. */
export interface LoadedTextureArray { ids: TextureId[]; infos: TextureInfo[]; albedo: THREE.CompressedArrayTexture; normal: THREE.CompressedArrayTexture; arm: THREE.CompressedArrayTexture }
export interface AssetProgress { done: number; total: number; bytes: number; bytesTotal: number; label: string }
