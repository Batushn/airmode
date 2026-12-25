// Types of the bridge between TypeScript and the wasm simulator (src/sim/sim.ts, src/sim/tools.ts).
import type { Vec3, Quat } from '../core/types';

/** Collision and bake geometry of a world, world space, plain arrays so it can be transferred to workers. */
export interface CollisionMesh { positions: Float32Array; indices: Uint32Array; /** MATERIAL_ID */ material: number }
export interface CollisionGeometry {
  meshes: CollisionMesh[];
  heightfield?: { heights: Float32Array; /** one MATERIAL_ID per sample, or empty */ materials: Uint8Array; nx: number; nz: number; x0: number; z0: number; sx: number; sz: number };
  /** Moving objects in their local frame; pose is updated with Sim.setDynamic(id, ...) */
  dynamics: { id: number; meshes: CollisionMesh[] }[];
}

export interface BakeRequest {
  sunDir: Vec3; sunColor: Vec3;
  /** 9 x RGB */
  skySh: number[][];
  points: { pos: Vec3; color: Vec3; range: number }[];
  min: Vec3; cell: Vec3; dims: Vec3;
  rays: number; bounces: number;
}
/** Half float RGBA volumes, see "Probe volume" in docs/ARCHITECTURE.md */
export interface ProbeVolumeData { min: Vec3; max: Vec3; dims: Vec3; r: Uint16Array; g: Uint16Array; b: Uint16Array }

export interface BenchPoint { throttle: number; thrust_g: number; rpm: number; current_a: number; power_w: number; torque_nm: number; efficiency_g_w: number; vbat: number }
export interface Performance {
  auw_g: number; thrust_to_weight: number; hover_throttle: number; hover_current_a: number; hover_time_s: number;
  max_speed_ms: number; max_current_a: number; max_climb_ms: number;
  roll_accel_dps2: number; pitch_accel_dps2: number; yaw_accel_dps2: number;
  motor_tau_ms: number; disk_loading: number; cruise_time_s: number;
}

export interface RayHit { t: number; normal: Vec3; material: number }

/** Main thread simulator, one instance per page. */
export interface ISim {
  /** Live views into wasm memory, indexed with P, S and I from gen.ts. Re-read the property after setWorld (memory may grow). */
  readonly params: Float32Array;
  readonly state: Float32Array;
  readonly input: Float32Array;
  /** Copies a full block and applies it. Safe in flight. */
  setParams(block: Float32Array): void;
  reset(pos: Vec3, quat: Quat): void;
  teleport(pos: Vec3, quat: Quat, vel: Vec3): void;
  /** Advances the simulation by dt seconds of simulated time with the current input. */
  step(dt: number): void;
  /** Calls back for every event since the last call. `rec` is indexed with E from gen.ts and only valid inside the callback. */
  events(cb: (rec: Float32Array) => void): void;
  setWorld(g: CollisionGeometry | null): void;
  setDynamic(id: number, pos: Vec3, quat: Quat, vel?: Vec3, angVel?: Vec3): void;
  raycast(origin: Vec3, dir: Vec3, maxT: number): RayHit | null;
  /** Blackbox: copies the last `seconds` into a new array of LOG_STRIDE records, oldest first. */
  blackbox(seconds: number): Float32Array;
  rateCurve(params: Float32Array, axis: 0 | 1 | 2, stick: number): number;
  throttleCurve(params: Float32Array, stick: number): number;
  bench(params: Float32Array, throttle: number, allFour?: boolean): BenchPoint;
  performance(params: Float32Array): Performance;
}

/** Heavy jobs on a pool of workers, each with its own wasm instance. */
export interface ISimTools {
  /** n*n heights followed by n*n*4 masks, see am-terrain::generate */
  terrain(spec: Float32Array, n: number, size: number): Promise<Float32Array>;
  /** `stop` is asked between two parts: once it says true the rest is left out and the promise rejects, so the workers are free for something else. */
  bake(geometry: CollisionGeometry, req: BakeRequest, onProgress?: (p: number) => void, stop?: () => boolean): Promise<ProbeVolumeData>;
  bench(params: Float32Array, throttles: number[], allFour?: boolean): Promise<BenchPoint[]>;
  performance(params: Float32Array): Promise<Performance>;
}
// src/sim/sim.ts exports `loadSim(): Promise<ISim>` and src/sim/tools.ts exports `simTools(): ISimTools` (lazy singleton pool).
