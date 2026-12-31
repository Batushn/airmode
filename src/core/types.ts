// Shared contracts between the modules. Changing a type here affects every owner: add optional fields, do not rename.
import type * as THREE from 'three';
import type { ParamKey, SurfaceMaterial } from '../sim/gen';
import type { Lang } from './i18n';

export type Vec3 = [number, number, number];
/** x, y, z, w */
export type Quat = [number, number, number, number];
export interface L10n {
  en: string; tr: string;
  /** For the other languages: a catalog key with {names}, filled from `v`, when the English is put together from parts (see X in core/i18n). */
  k?: string; v?: Record<string, L10n | string | number>;
  /** First letter in upper case, for a part that starts a sentence. */
  up?: boolean;
}

// ───────────────────────────── Drones

export type PartKind = 'frame' | 'motor' | 'prop' | 'battery' | 'esc' | 'fc' | 'camera' | 'vtx' | 'antenna' | 'receiver' | 'extra';

export interface PartBase {
  id: string;
  kind: PartKind;
  /** Invented brand and product names only. Specs are realistic. */
  name: string;
  brand: string;
  mass_g: number;
  price_usd: number;
  blurb: L10n;
  /** Short facts for the part card. */
  specs: [label: L10n, value: string][];
}
export interface FramePart extends PartBase {
  kind: 'frame';
  layout: 'truex' | 'deadcat' | 'squashedx' | 'stretchedx' | 'hx' | 'whoop' | 'cinewhoop' | 'boxprop';
  wheelbase_mm: number;
  /** Motor positions in mm: +x right, +z back, order rear right, front right, rear left, front left. */
  motors_mm: [number, number][];
  prop_max_in: number;
  arm_thickness_mm: number;
  arm_width_mm: number;
  stack_mm: number[]; // 16, 20, 25.5, 30.5
  motor_mount_mm: number;
  body: { width_mm: number; height_mm: number; length_mm: number };
  guards: boolean;
  resonance_hz: number;
  toughness: number;
}
export interface MotorPart extends PartBase {
  kind: 'motor';
  stator: string; // "2207"
  kv: number;
  r_ohm: number;
  i0_a: number;
  i0_v: number;
  i_max_a: number;
  poles: number;
  rotor_inertia: number;
  cells: [min: number, max: number];
  mount_mm: number;
}
export interface PropPart extends PartBase {
  kind: 'prop';
  diameter_in: number;
  pitch_in: number;
  blades: number;
  chord_mm: number;
  ct_scale: number;
  cq_scale: number;
  stiffness: number;
}
export interface BatteryPart extends PartBase {
  kind: 'battery';
  cells: number;
  capacity_mah: number;
  c_rating: number;
  r_cell_ohm: number;
  chem: 'lipo' | 'lihv' | 'liion';
  size_mm: [w: number, h: number, l: number];
}
export interface EscPart extends PartBase { kind: 'esc'; i_max_a: number; pwm_khz: number; r_on_ohm: number; latency_us: number; cells: [number, number]; stack_mm: number }
export interface FcPart extends PartBase { kind: 'fc'; gyro: string; gyro_noise_dps: number; looptime_khz: number; stack_mm: number }
export interface CameraPart extends PartBase { kind: 'camera'; feed: 'analog' | 'digital' | 'digital_pro'; fov_deg: number; aspect: '4:3' | '16:9'; latency_ms: number; size_mm: number }
export interface VtxPart extends PartBase { kind: 'vtx'; system: 'analog' | 'digital' | 'digital_pro'; power_mw: number; range_m: number }
export interface AntennaPart extends PartBase { kind: 'antenna'; gain_dbi: number }
export interface ReceiverPart extends PartBase { kind: 'receiver'; protocol: string; rate_hz: number; latency_ms: number; range_m: number }
export interface ExtraPart extends PartBase { kind: 'extra'; size_mm: Vec3; cda_add: number } // action camera, GPS, LED strip
export type Part = FramePart | MotorPart | PropPart | BatteryPart | EscPart | FcPart | CameraPart | VtxPart | AntennaPart | ReceiverPart | ExtraPart;

export interface DroneAppearance {
  frame_color: string;
  arm_color: string;
  prop_color: string;
  motor_color: string;
  tpu_color: string;
  strap_color: string;
  led_color: string;
  led_mode: 'off' | 'solid' | 'rainbow' | 'throttle' | 'blink';
  canopy: 'none' | 'low' | 'full';
  carbon_finish: 'matte' | 'gloss' | 'forged';
}

export type TuneParams = Partial<Record<ParamKey, number>>;

/** Positions of the simplified tuning sliders in percent, 100 is the Betaflight default. Only a memory for the tuning screen: the gains in `tune` are what flies. */
export interface TuneSliders { master: number; pi: number; i: number; d: number; d_max: number; ff: number; pitch_pi: number; pitch_d: number; gyro_filter: number; dterm_filter: number }

export interface DroneConfig {
  version: 1;
  id: string;
  name: string;
  /** Presets are read only, editing one creates a copy. */
  preset?: boolean;
  blurb?: L10n;
  parts: {
    frame: string; motor: string; prop: string; battery: string; esc: string; fc: string;
    camera: string; vtx: string; antenna: string; receiver: string; extras: string[];
  };
  props_out: boolean;
  camera_tilt_deg: number;
  camera_fov_deg: number;
  battery_mount: 'top' | 'bottom';
  /** Fine placement in mm, + back / up. */
  battery_offset_mm: [forward_back: number, up: number];
  /** fc.*, rates.* and rx.* overrides over the schema defaults. */
  tune: TuneParams;
  /** Up to 3 rate/PID profiles besides the active tune. */
  profiles?: { name: string; tune: TuneParams; sliders?: TuneSliders }[];
  /** Slider positions that belong to `tune`. */
  sliders?: TuneSliders;
  /** Expert overrides of physical parameters (veh.*, motor.*, prop.*, batt.*, aero.*). */
  overrides?: TuneParams;
  appearance: DroneAppearance;
}

export interface DroneStats {
  auw_g: number; thrust_to_weight: number; hover_throttle: number; hover_current_a: number; hover_time_s: number;
  max_speed_kmh: number; max_current_a: number; max_climb_ms: number;
  roll_accel_dps2: number; pitch_accel_dps2: number; yaw_accel_dps2: number;
  motor_tau_ms: number; disk_loading: number; cruise_time_s: number; price_usd: number;
  /** Compatibility problems, e.g. prop does not fit the frame. */
  issues: { level: 'warn' | 'error'; text: L10n }[];
}

/** A drawable drone built from its parts. Origin at the CG, -Z forward, real size in metres. */
export interface DroneModel {
  root: THREE.Group;
  /** rpm in Betaflight motor order; handles spin, blur discs and damage. */
  setRotors(rpm: ArrayLike<number>, health: ArrayLike<number>, dt: number): void;
  setLeds(t: number, throttle: number, armed: boolean): void;
  /** Camera position and orientation relative to root (tilt included). */
  cameraMount: THREE.Object3D;
  /** Hide parts that would sit inside the lens in the on-board view. */
  setOnboard(onboard: boolean): void;
  /** Exploded view 0..1 for the garage. */
  setExplode(t: number): void;
  /** Highlights the parts of one kind, or none. */
  highlight(kind: PartKind | null): void;
  dispose(): void;
}

// ───────────────────────────── Maps

/** Id of an environment in public/assets/manifest.json `skies`. */
export type SkyId = string;
/** Id of a texture set in public/assets/manifest.json `textures`. */
export type TextureId = string;
/** Id of a model in public/assets/manifest.json `models`. */
export type ModelId = string;

export interface EnvDef {
  sky: SkyId;
  /** Rotates sky and sun around Y, degrees. */
  sky_rotation?: number;
  /** EV offset applied on top of the calibrated exposure of the sky. */
  exposure?: number;
  sun_intensity?: number; // multiplier
  ambient_intensity?: number; // multiplier
  /** Floodlights of a stadium in place of the sun or moon: one shadowed key light from `elevation` degrees above the horizon, in the compass direction the sun of
   *  the sky has, `lux` strong on a surface facing it (white paper in the light of the sky alone has the `lux` of the sky), inside `radius` metres around the origin.
   *  `azimuth` (0 = -Z, 90 = +X) sets the direction itself, for skies without a sun: the pale disc behind snow clouds.
   *  `glow` lights up the haze around its direction like a sun does, 1 = as much as the sky's own sun would (default 0). */
  floodlight?: { elevation: number; azimuth?: number; lux: number; radius: number; color?: string; glow?: number };
  fog?: { density: number; height_falloff?: number; base_y?: number; color?: string; max_opacity?: number };
  grade?: { contrast?: number; saturation?: number; temperature?: number; tint?: number; lift?: number; gain?: number };
  bloom?: number;
  wetness?: number; // 0..1 wet ground
  weather?: { type: 'none' | 'rain' | 'snow' | 'dust' | 'leaves'; amount: number };
  wind?: { x: number; z: number; turbulence: number; gust: number };
  air_density?: number;
  temperature_c?: number;
  /** Ambience loops from the audio module. */
  ambience?: ('meadow' | 'forest' | 'wind' | 'sea' | 'city' | 'industrial' | 'indoor' | 'night' | 'rain' | 'crowd' | 'river')[];
}

/**
 * Applied in order, like a modifier stack on a heightfield in metres. `flat` first, then noise, shapes, erosion, and `path`/`mask_*` last.
 * - fbm adds -amp..amp, ridged and billow add 0..amp. `freq` is in cycles per metre (0.004 = hills 250 m apart); values >= 0.5 are read as cycles
 *   per map side. `warp` bends the pattern, relative to its wavelength (0.3 natural, 1 strongly folded). gain 0.5, lacunarity 2, sharpness 1 by default.
 * - terrace: number of steps between the lowest and the highest point, sharpness and strength 0..1.
 * - canyon: smooth curve through `path`, rim to rim `width`, `wall` 0..1 (0 valley, 1 vertical walls with strata ledges), floor_width defaults to 0.35 width,
 *   noise 0..1 frays the rim. Ends close to the map border continue into the distance.
 * - mound: negative height digs. crater = bowl with a raised rim. noise 0..1 roughens the outline.
 * - coast: sea lies in compass direction `angle` (0 = -Z, 90 = +X), shoreline `offset` metres from the origin, `width` of the beach/shelf, sea bed at -depth,
 *   `cliff` = height of the cliff edge added to the land (0 = beach), noise 0..1 = bays and headlands.
 * - path: graded road bed `width` wide, blended over `falloff` metres, height smoothed over `smooth` metres along the curve, sunk by `lower`.
 * - erode: rivers, gullies and sediment; 60 iterations with strength 0.5..1 is a good start. thermal: scree slopes at the talus `angle` in degrees.
 */
export type TerrainOp =
  | { op: 'flat'; height: number }
  | { op: 'fbm'; amp: number; freq: number; octaves: number; gain?: number; lacunarity?: number; seed?: number; warp?: number }
  | { op: 'ridged'; amp: number; freq: number; octaves: number; gain?: number; sharpness?: number; seed?: number; warp?: number }
  | { op: 'billow'; amp: number; freq: number; octaves: number; seed?: number; warp?: number }
  | { op: 'terrace'; steps: number; sharpness: number; strength: number }
  | { op: 'canyon'; path: [x: number, z: number][]; width: number; depth: number; wall: number; floor_width?: number; noise?: number }
  | { op: 'mound'; x: number; z: number; radius: number; height: number; shape?: 'smooth' | 'cone' | 'plateau' | 'crater'; noise?: number }
  | { op: 'mask_radial'; x: number; z: number; inner: number; outer: number; target: number } // blends towards `target` height inside
  | { op: 'mask_rect'; x: number; z: number; hx: number; hz: number; rot?: number; falloff: number; target: number }
  | { op: 'coast'; angle: number; offset: number; width: number; depth: number; cliff: number; noise?: number }
  | { op: 'path'; points: [x: number, z: number][]; width: number; falloff: number; smooth: number; lower?: number }
  | { op: 'erode'; iterations: number; strength: number; seed?: number }
  | { op: 'thermal'; iterations: number; angle: number };

export interface TerrainLayer {
  texture: TextureId;
  /** Repeat size in metres; defaults to the real size of the texture. */
  scale?: number;
  /** Where the layer shows. Ranges are [fade in start, full, full, fade out end]; the first layer is the base. */
  slope?: [number, number, number, number]; // degrees
  height?: [number, number, number, number]; // metres
  /** Use a mask of the generator: flow, sediment, rock or a painted channel. */
  mask?: 'flow' | 'sediment' | 'rock' | 'paint0' | 'paint1' | 'paint2' | 'paint3' | 'noise' | 'path';
  noise?: number; // 0..1 edge breakup, 0 on a painted mask cuts the border straight
  tint?: string;
  /** Mean colour the layer gets whatever the scan looks like, in place of `tint`. */
  albedo?: string;
  roughness?: number; // multiplier
  material?: SurfaceMaterial;
  grass?: number; // 0..1 density of grass blades growing on this layer
  /** What `grass` consists of. Without it the texture name decides (leaves -> forest, withered -> dry, snow, sand -> dune, otherwise meadow). */
  cover?: GroundCover;
}
export type GroundCover = 'meadow' | 'lawn' | 'dry' | 'forest' | 'heath' | 'dune' | 'wheat' | 'sunflowers' | 'reeds' | 'snow' | 'none';

export interface TerrainDef {
  size: number; // metres, square, centred at the origin
  resolution: 129 | 257 | 513 | 1025;
  ops: TerrainOp[];
  layers: TerrainLayer[]; // up to 6
  /** Editor sculpting: base64 of deflated Int16 deltas in centimetres, resolution^2. */
  sculpt?: string;
  /** Editor painting: base64 of deflated RGBA8 (paint0..3), 512^2. */
  paint?: string;
  /** Distant ring of scenery beyond the playable square. */
  horizon?: 'none' | 'plains' | 'hills' | 'mountains' | 'sea' | 'city' | 'forest';
  /** The town of the horizon 'city' has closed rows of old houses where slab blocks would stand. */
  old_town?: boolean;
  /** The map brings its own city: the ground beyond the square looks built up, but no houses stand there. */
  bare_town?: boolean;
  /** false: the town of the horizon 'city' has no towers in its centre (an old city without a skyline of high-rises). */
  skyline?: boolean;
  /** Houses of the town beyond the square are whitewashed under terracotta roofs (Portugal, Andalusia, the Aegean). */
  whitewash?: boolean;
  /** Beyond the square, ground higher than this many metres is wooded whatever the country: a forested range above a dry coast. */
  wooded_above?: number;
  /** The town of the horizon 'city' fills every direction and climbs the slopes, without fields between (a big city on hills). */
  dense_town?: boolean;
  /** What grows beyond the square, when the ground of the map alone gives the wrong idea: olives and pines instead of a green country for example. */
  country?: 'lush' | 'dry' | 'arid' | 'snow';
  grass?: { density: number; height: number; color?: string; dry?: number };
}

/** clarity: metres one can see into the water. wave: 0 mirror, 0.3 breeze, 1 rough. flow: m/s along x and z. frozen: ice that carries a drone, waves and flow are ignored. */
export interface WaterDef { y: number; color?: string; clarity?: number; wave: number; flow?: [number, number]; kind?: 'lake' | 'sea' | 'river' | 'pool'; bounds?: { x: number; z: number; hx: number; hz: number }; frozen?: boolean }

export interface ScatterDef {
  /** Prefab ids with weights. */
  items: { prefab: string; weight?: number; params?: PrefabParams }[];
  count: number;
  seed: number;
  area?: { shape: 'circle'; x: number; z: number; r: number } | { shape: 'rect'; x: number; z: number; hx: number; hz: number; rot?: number } | { shape: 'path'; points: [number, number][]; width: number };
  /** Keep out zones: circles in metres. Course gates, spawn and paths with `clear` are always kept free. */
  exclude?: { x: number; z: number; r: number }[];
  slope_max?: number;
  height?: [number, number];
  min_distance?: number;
  scale?: [number, number];
  cluster?: number; // 0 uniform .. 1 strongly clustered
  align?: number; // 0 upright .. 1 follow the ground normal
  sink?: number;
  collide?: boolean;
}

export type PrefabParams = Record<string, number | string | boolean>;

export interface ObjectDef {
  /** Unique inside the map. */
  id: string;
  prefab: string;
  pos: Vec3;
  /** Euler degrees, order YXZ: [pitch, yaw, roll]. */
  rot?: Vec3;
  scale?: number | Vec3;
  params?: PrefabParams;
  /** Put pos.y on the terrain, pos.y is then an offset. */
  snap?: boolean;
  group?: string;
}

export interface GateDef {
  /** Existing object to use as gate, or a stand-alone opening with pos/rot/size. */
  object?: string;
  pos?: Vec3;
  rot?: Vec3;
  /** Opening width and height in metres. */
  size?: [number, number];
  /** Which opening of a multi-opening prefab. */
  opening?: number;
  /** Fly through -Z (default), or in both directions. */
  both?: boolean;
  /** Opening flown vertically: dive gates have rot pitch -90. */
  kind?: 'gate' | 'flag' | 'dive' | 'checkpoint' | 'finish';
}

export interface CourseDef {
  id: string;
  name: L10n;
  kind: 'race' | 'sprint' | 'freestyle_line' | 'whoop';
  laps: number;
  gates: GateDef[]; // the first one is start/finish for circuits
  /** Reference times in seconds for the default drone. */
  medals: { bronze: number; silver: number; gold: number; author: number };
  /** Racing line, optional: used by the guide line, the bot and the preview camera. */
  line?: Vec3[];
  drone?: string;
}

export interface MapDef {
  version: 1;
  id: string;
  name: L10n;
  author: string;
  blurb: L10n;
  category: 'training' | 'race' | 'freestyle' | 'cinematic' | 'indoor';
  scale: 'whoop' | 'normal' | 'large';
  difficulty: 1 | 2 | 3 | 4 | 5;
  tags: string[];
  env: EnvDef;
  terrain?: TerrainDef; // indoor maps may have none
  water?: WaterDef;
  objects: ObjectDef[];
  scatter: ScatterDef[];
  spawns: { pos: Vec3; yaw: number; snap?: boolean }[];
  courses: CourseDef[];
  /** Named spots for freestyle challenges and the preview fly-through. */
  spots?: { name: L10n; pos: Vec3; yaw: number; pitch?: number }[];
  /** Soft limit in metres from the origin. Beyond it the pilot gets a warning and then a reset. */
  bounds: { radius: number; ceiling: number };
  /** Volume for baked bounce light. Defaults to the bounds of the objects. */
  probe?: {
    min: Vec3; max: Vec3; cell?: number;
    /** Light baked offline (src/world/baked.ts), used as long as the map is the one it was baked for. Saves the live bake while loading. */
    baked?: string;
  };
  /** Drone suggestion (preset id). */
  drone?: string;
  /** Camera of the thumbnail. */
  thumb?: { pos: Vec3; yaw: number; pitch: number; fov?: number };
}

/** What menus list without loading the map. src/maps/index.ts exports `MAPS: MapEntry[]` in the order of docs/MAPS.md. */
export interface MapEntry extends Pick<MapDef, 'id' | 'name' | 'blurb' | 'category' | 'scale' | 'difficulty' | 'tags' | 'drone'> {
  /** Edge length of the playable square in metres. */
  size_m?: number;
  courses: Pick<CourseDef, 'id' | 'name' | 'kind' | 'laps' | 'medals' | 'drone'>[];
  /** The whole map, usually a dynamic import. */
  load(): Promise<MapDef>;
}

// ───────────────────────────── Prefabs

export interface ParamSpec {
  key: string;
  label: L10n;
  type: 'number' | 'select' | 'color' | 'bool';
  default: number | string | boolean;
  min?: number; max?: number; step?: number;
  options?: { value: string; label: L10n }[];
}

export interface PrefabPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  /** Local transform inside the prefab. */
  matrix?: THREE.Matrix4;
  castShadow?: boolean;
  /** Throws the shadow in place of `geometry`. Slightly slimmer than coarse levels of detail, it keeps big organic shapes from shading themselves. */
  caster?: THREE.BufferGeometry;
  /** Throws a shadow and is never seen itself. */
  shadowOnly?: boolean;
  receiveShadow?: boolean;
  /** Draw only while the camera is between these distances (level of detail). */
  range?: [near: number, far: number];
  /** Moves with the dynamic node of this index. */
  node?: number;
}

export type ColliderDef =
  | { shape: 'box'; pos: Vec3; half: Vec3; rot?: Vec3; material: SurfaceMaterial; node?: number }
  | { shape: 'cylinder'; pos: Vec3; r: number; h: number; rot?: Vec3; material: SurfaceMaterial; node?: number } // axis Y
  | { shape: 'mesh'; geometry: THREE.BufferGeometry; matrix?: THREE.Matrix4; material: SurfaceMaterial; node?: number };

export interface PrefabLight { type: 'point' | 'spot'; pos: Vec3; dir?: Vec3; color: string; /** lumen-like units, 1 = a bright LED bar */ intensity: number; range: number; angle?: number; bake?: boolean; realtime?: boolean }

/** Opening that can be used as a gate. Local transform, flown along local -Z. */
export interface PrefabOpening { pos: Vec3; rot?: Vec3; size: [number, number] }

export interface PrefabResult {
  parts: PrefabPart[];
  colliders: ColliderDef[];
  openings?: PrefabOpening[];
  lights?: PrefabLight[];
  /** Moving sub-objects: returns the local transform of node i at time t. */
  nodes?: { animate(t: number, out: THREE.Matrix4): void }[];
  /** Local bounds, used by the editor and by scatter spacing. */
  bounds: THREE.Box3;
}

export type PrefabCategory = 'gate' | 'race' | 'structure' | 'industrial' | 'urban' | 'nature' | 'rock' | 'tree' | 'prop' | 'indoor' | 'vehicle' | 'light' | 'training';

export interface PrefabDef {
  id: string;
  name: L10n;
  category: PrefabCategory;
  tags?: string[];
  params?: ParamSpec[];
  /** Models and texture sets that must be loaded before build() is called. */
  needs?: (params: PrefabParams) => { models?: ModelId[]; textures?: TextureId[] };
  /** Pure: same params -> same result. Called once per distinct param set, instances share the result. */
  build(ctx: PrefabContext, params: PrefabParams): PrefabResult;
}

export interface PrefabContext {
  /** PBR material of a texture set, already patched for fog, probes and shadows. Cached. */
  material(texture: TextureId, opts?: MaterialOpts): THREE.MeshStandardMaterial;
  /** Plain coloured PBR material. Cached. */
  plain(opts: { color: string; roughness?: number; metalness?: number; emissive?: string; emissiveIntensity?: number; transparent?: boolean; opacity?: number; doubleSide?: boolean; clearcoat?: number }): THREE.MeshStandardMaterial;
  /** Loaded glTF model split into primitives with patched materials and LODs. */
  model(id: ModelId): { lods: { distance: number; parts: { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4 }[] }[]; collider?: THREE.BufferGeometry; bounds: THREE.Box3 };
  rng(seed: number): () => number;
  /** Materials.patch for materials a prefab makes itself (canvas textures, decals). Same function the engine uses. */
  patch?<T extends THREE.Material>(m: T, opts?: MaterialOpts & { wind?: boolean }): T;
  /** For prefabs that bake textures at build time (leaf atlases, impostors). Without it they bake after the first frame. */
  renderer?: THREE.WebGLRenderer;
}

export interface MaterialOpts {
  /** World-space repeat in metres; defaults to the real size of the texture set. */
  scale?: number;
  /** Triplanar mapping in object space, so geometry needs no UVs. Default true. With false the `uv` attribute is used, in metres (divided by `scale`). */
  triplanar?: boolean;
  tint?: string;
  roughness?: number;
  metalness?: number;
  normalScale?: number;
  /** Second texture set mixed in by noise and by dirt in the cavities. `level` 0 to 1: how much it keeps to faces that look up (sand, dust, snow). */
  overlay?: { texture: TextureId; amount: number; scale?: number; level?: number };
  /** Break up tiling with large scale variation 0..1. */
  variation?: number;
  doubleSide?: boolean;
  alphaTest?: number;
  wetness?: number;
  /** Multiply the albedo with the `color` attribute of the geometry (baked grime, moss, faded paint). */
  vertexColors?: boolean;
  /** Sways in the wind: needs the vertex attribute aWind (sway, flutter, phase, 0.5) or uses the height above the origin. */
  wind?: boolean;
}

/** What the world builder returns for a MapDef. */
export interface BuiltWorld {
  /** Rain and snow; `lens` 0..1 is the water on the lens of the camera. */
  readonly weather?: { readonly lens: number } | null;
  def: MapDef;
  root: THREE.Group;
  gates: ResolvedGate[][]; // per course
  spawns: { pos: THREE.Vector3; quat: THREE.Quaternion }[];
  groundHeight(x: number, z: number): number;
  /** World bounds of trees and bushes taller than a metre. */
  crowns?(): THREE.Box3[];
  /** Animations, LODs, grass and water. */
  update(dt: number, t: number, camera: THREE.Camera): void;
  dispose(): void;
}

export interface ResolvedGate {
  /** Opening frame: -Z is the direction of flight, X right, Y up of the opening. */
  matrix: THREE.Matrix4;
  inverse: THREE.Matrix4;
  size: [number, number];
  kind: NonNullable<GateDef['kind']>;
  both: boolean;
  objectId?: string;
}

// ───────────────────────────── Input

/** Output of the input module, one per frame. Pilot axes: + roll right, + nose down (stick forward), + yaw right. */
export interface Sticks { roll: number; pitch: number; yaw: number; /** 0..1 */ throttle: number }
export interface InputFrame extends Sticks {
  arm: boolean;
  mode: number; // see schema INPUT.mode
  turtle: boolean;
  launch: boolean;
  /** Edge-triggered actions since the last frame. */
  actions: InputAction[];
  source: 'radio' | 'gamepad' | 'keyboard' | 'touch' | 'mouse' | 'none';
}
export type InputAction = 'reset' | 'reset_checkpoint' | 'pause' | 'camera' | 'mode' | 'arm_toggle' | 'osd' | 'screenshot' | 'rewind' | 'slowmo' | 'photo' | 'restart_race' | 'look_back' | 'help' | 'ghost' | 'sticks';

// ───────────────────────────── Settings

export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';
export interface GraphicsSettings {
  quality: QualityLevel;
  /** 0.4..1.5 of the screen's pixels. Below 1 the picture is drawn smaller and enlarged by `upscaler`, above 1 the scene is drawn larger and reduced. */
  resolution_scale: number;
  /** How a picture drawn smaller than the screen is enlarged: FSR 1 (edge adaptive, then sharpened) or a plain smooth stretch. */
  upscaler: 'fsr' | 'smooth';
  auto_resolution: boolean;
  target_fps: 30 | 60 | 90 | 120 | 144 | 240;
  shadows: 0 | 1 | 2 | 3;
  ao: 0 | 1 | 2;
  antialias: 'off' | 'fxaa' | 'smaa' | 'msaa';
  foliage: number; // 0..1.5 density
  view_distance: number; // 0.5..2
  motion_blur: number; // 0..1
  bloom: number; // 0..1
  probes: boolean;
  fps_limit: number; // 0 none
}
export interface FeedSettings {
  /** What the goggles show. `camera` uses the camera and VTX fitted to the drone. */
  style: 'camera' | 'clean' | 'digital' | 'analog';
  /** 0..1 strength of interference with distance and obstacles. */
  signal_loss: number;
  lens: number; // 0..1 fisheye amount
  props_in_view: boolean;
  vignette: number;
  grain: number;
  sharpen: number;
  aspect: 'fill' | '16:9' | '4:3';
  /** Show the picture as late as the video system of the drone delivers it. Off by default. */
  latency?: boolean;
}
export interface AudioSettings { master: number; motors: number; wind: number; ambience: number; ui: number; crash: number; mode: 'onboard' | 'pilot'; voice_laps: boolean }
export interface OsdElement { id: string; x: number; y: number; on: boolean } // position on a 53x20 grid
export interface OsdSettings { font: 'betaflight' | 'bold' | 'digital'; scale: number; elements: OsdElement[]; units: 'metric' | 'imperial'; sticks: boolean; sticks_mode: 1 | 2 | 3 | 4 }
export interface GameplaySettings {
  damage: 0 | 1 | 2;
  battery: 0 | 1 | 2;
  motor_heat: boolean;
  propwash: number;
  ground_effect: number;
  wind: number; // multiplier of the map wind
  auto_reset: boolean;
  reset_delay_s: number;
  ghost: 'off' | 'best' | 'author';
  guide_line: boolean;
  gate_assist: boolean;
  slowmo: number; // 0.25..1 simulation speed for practice
  /** Lessons fly the drone they were written for (default) or the pilot's own. */
  lesson_drone?: boolean;
  /** Losing the radio link completely disarms the drone, like a real failsafe. Off by default. */
  radio_failsafe?: boolean;
}
export interface AxisBinding { index: number; min: number; center: number; max: number; invert: boolean; expo?: number; deadband?: number }
export interface SwitchBinding { kind: 'axis' | 'button'; index: number; /** Threshold range on axes -1..1 */ range?: [number, number]; toggle?: boolean }
export interface ControllerProfile {
  /** Gamepad.id this profile belongs to. */
  id: string;
  name: string;
  type: 'radio' | 'gamepad';
  axes: { roll: AxisBinding; pitch: AxisBinding; yaw: AxisBinding; throttle: AxisBinding & { /** Self-centering sticks: center is zero or hover */ mode: 'full' | 'center_zero' | 'center_hover' } };
  switches: Partial<Record<'arm' | 'mode_angle' | 'mode_horizon' | 'mode_acro' | 'turtle' | 'launch' | InputAction, SwitchBinding>>;
}
export interface ControlSettings {
  profiles: ControllerProfile[];
  keyboard: Record<string, string>; // KeyboardEvent.code -> command
  keyboard_rate: number;
  mouse_enabled: boolean;
  mouse_sensitivity: number;
  touch_mode: 1 | 2 | 3 | 4;
  auto_arm: boolean;
  default_mode: number;
}
/** `scale` 0.8..1.4 sizes the whole interface, `motion` overrides the system preference for reduced motion. */
export interface InterfaceSettings { scale: number; motion: 'auto' | 'full' | 'reduced'; /** Race clock, lap, delta */ hud: boolean; /** Loading tips and lesson advice */ tips: boolean; /** Anonymous usage statistics, see game/stats.ts */ stats: boolean }
export interface Settings {
  version: 1;
  language: Lang;
  graphics: GraphicsSettings;
  feed: FeedSettings;
  audio: AudioSettings;
  osd: OsdSettings;
  gameplay: GameplaySettings;
  controls: ControlSettings;
  pilot_name: string;
  drone_id: string;
  seen_intro: boolean;
  interface: InterfaceSettings;
}

// ───────────────────────────── Game

export type GameMode = 'free' | 'race' | 'training' | 'freestyle' | 'editor_test';
export interface SessionRequest {
  map: MapDef;
  drone: DroneConfig;
  mode: GameMode;
  course?: string; // CourseDef id for race
  /** The bot flies: true or its aggressiveness 0..1. Used by the attract mode, demos and tests. */
  autopilot?: boolean | number;
  lesson?: string; // lesson id for training
  /** Together with others: the place in the row of drones at the start. */
  online?: { lane: number; /** Number of the flight in the room */ round: number };
  /** Laps in place of those of the course. Such a race sets no records. */
  laps?: number;
  /** A world that is already built from `map`, e.g. by the map designer. The session flies in it and leaves it alive. */
  world?: BuiltWorld;
}

export interface LapResult { time: number; splits: number[]; valid: boolean }
/** `time` runs from GO. `lap` is 1-based, `gate` is the index of the next gate, `splits` are the times since GO at every gate passed so far (all laps),
 *  `best` is the reference time for the whole race and `delta` the difference to it at the last gate. `countdown` is 3, 2, 1, 0 = GO. */
export interface RaceState { holeshot?: number; /** The next gate was flown past. */ missed?: boolean; wrong_way?: boolean; medal?: 'bronze' | 'silver' | 'gold' | 'author'; phase: 'staging' | 'countdown' | 'running' | 'finished'; time: number; lap: number; laps: number; gate: number; gates: number; splits: number[]; lapTimes: number[]; best?: number; delta?: number; countdown: number }

/** Compact recording of a flight. Samples at 50 Hz: t, px py pz, qx qy qz qw, throttle, roll, pitch, yaw. */
export interface Recording { version: 1; hz: number; stride: 12; data: Float32Array; drone: DroneConfig; map: string; course?: string; time?: number; date: string }

export interface BestTime { map: string; course: string; drone: string; time: number; laps: number[]; date: string; recording?: string; /** Times since GO at every gate, see RaceState.splits */ splits?: number[] }

/** Events on the global bus, see src/core/events.ts */
export interface GameEvents {
  'session:start': SessionRequest;
  'session:end': void;
  /** speed: approach speed, m/s. impulse in N s */
  'drone:contact': { pos: Vec3; normal: Vec3; impulse: number; speed: number; material: number };
  'drone:prop_strike': { motor: number; pos: Vec3 };
  'drone:prop_break': { motor: number; pos: Vec3 };
  /** speed: change of velocity in the hit, m/s, 0 when the flight ended without one */
  'drone:crash': { pos: Vec3; impulse: number; speed: number };
  /** The drone in the air got another setup or tune. */
  'drone:tuned': DroneConfig;
  'drone:arm': void;
  'drone:disarm': void;
  /** Right before a respawn sets the simulator back: the flight, its clock and its blackbox are still there. */
  'drone:before_reset': void;
  'drone:reset': void;
  'race:gate': { index: number; time: number; delta?: number };
  'race:lap': { lap: number; time: number; best: boolean; /** Seconds against the best lap so far. */ delta?: number };
  'race:finish': { time: number; laps: number[]; medal?: 'bronze' | 'silver' | 'gold' | 'author'; best: boolean };
  'race:countdown': { n: number };
  'race:miss': { index: number };
  'race:wrong_way': { index: number };
  'trick': { id: string; name: L10n; points: number; combo: number };
  'lesson:step': { index: number; done: boolean };
  'lesson:done': { stars: 0 | 1 | 2 | 3 };
  'ui:click': void; 'ui:hover': void; 'ui:back': void; 'ui:confirm': void; 'ui:error': void;
  'settings': Settings;
}
