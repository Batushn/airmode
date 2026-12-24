// Low level wrapper of the wasm module. Runs on the main thread and inside workers.
import { EVENT_STRIDE, INPUT_COUNT, LOG_STRIDE, PARAM_COUNT, PARAM_DEFS, STATE_COUNT } from './gen';
import type { BakeRequest, BenchPoint, CollisionGeometry, ISim, Performance, RayHit } from './api';
import type { Quat, Vec3 } from '../core/types';

type Fn = (...a: number[]) => number;
interface Exports { memory: WebAssembly.Memory; [k: string]: Fn | WebAssembly.Memory }

function schemaHash(): number {
  let h = 2166136261;
  for (const p of PARAM_DEFS) for (let i = 0; i < p.key.length; i++) h = Math.imul(h ^ p.key.charCodeAt(i), 16777619);
  return (h ^ (STATE_COUNT << 16) ^ INPUT_COUNT) >>> 0;
}

export async function instantiate(source: WebAssembly.Module): Promise<Wasm> {
  const instance = await WebAssembly.instantiate(source, {});
  return new Wasm(instance.exports as unknown as Exports);
}

export class Wasm implements ISim {
  private readonly f: Record<string, Fn>;
  private readonly memory: WebAssembly.Memory;
  private readonly pParams: number;
  private readonly pState: number;
  private readonly pInput: number;
  private readonly pBlock: number;
  private buf: ArrayBuffer;
  private vParams!: Float32Array;
  private vState!: Float32Array;
  private vInput!: Float32Array;

  constructor(ex: Exports) {
    this.memory = ex.memory;
    this.f = ex as unknown as Record<string, Fn>;
    if (this.f.am_schema() >>> 0 !== schemaHash()) throw new Error('airmode_sim.wasm was built from another parameter schema, run `npm run sim`');
    this.pParams = this.f.am_params_ptr();
    this.pState = this.f.am_state_ptr();
    this.pInput = this.f.am_input_ptr();
    this.pBlock = this.f.am_alloc(PARAM_COUNT * 4);
    this.buf = this.memory.buffer;
    this.views();
  }
  private views(): void {
    this.buf = this.memory.buffer;
    this.vParams = new Float32Array(this.buf, this.pParams, PARAM_COUNT);
    this.vState = new Float32Array(this.buf, this.pState, STATE_COUNT);
    this.vInput = new Float32Array(this.buf, this.pInput, INPUT_COUNT);
  }
  get params(): Float32Array { if (this.buf !== this.memory.buffer) this.views(); return this.vParams; }
  get state(): Float32Array { if (this.buf !== this.memory.buffer) this.views(); return this.vState; }
  get input(): Float32Array { if (this.buf !== this.memory.buffer) this.views(); return this.vInput; }

  private f32(ptr: number, len: number): Float32Array { return new Float32Array(this.memory.buffer, ptr, len); }
  private scratch(ptr: number): Float32Array { return this.f32(ptr, this.f.am_scratch_len()); }
  private block(p: Float32Array): number { this.f32(this.pBlock, PARAM_COUNT).set(p); return this.pBlock; }
  /** Copies arrays into wasm memory for the duration of the call. */
  private lend(arrays: (Float32Array | Uint32Array | Uint8Array)[], fn: (...ptr: number[]) => void): void {
    const ptrs = arrays.map((a) => {
      if (!a.byteLength) return 0;
      const p = this.f.am_alloc(a.byteLength);
      if (!p) throw new Error('out of memory in the simulator');
      new Uint8Array(this.memory.buffer, p, a.byteLength).set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
      return p;
    });
    try { fn(...ptrs); } finally { ptrs.forEach((p, i) => { if (p) this.f.am_free(p, arrays[i].byteLength); }); }
  }

  setParams(block: Float32Array): void { this.params.set(block); this.f.am_apply(); }
  reset(p: Vec3, q: Quat): void { this.f.am_reset(p[0], p[1], p[2], q[0], q[1], q[2], q[3]); }
  teleport(p: Vec3, q: Quat, v: Vec3): void { this.f.am_teleport(p[0], p[1], p[2], q[0], q[1], q[2], q[3], v[0], v[1], v[2]); }
  step(dt: number): void { this.f.am_step(dt); }
  events(cb: (rec: Float32Array) => void): void {
    const n = this.f.am_events_len();
    if (!n) return;
    const all = this.f32(this.f.am_events_ptr(), n).slice();
    this.f.am_events_clear();
    for (let i = 0; i + EVENT_STRIDE <= n; i += EVENT_STRIDE) cb(all.subarray(i, i + EVENT_STRIDE));
  }
  setWorld(g: CollisionGeometry | null): void {
    const f = this.f;
    f.am_world_clear();
    if (g) {
      for (const m of g.meshes) this.lend([m.positions, m.indices], (v, i) => f.am_world_mesh(v, m.positions.length, i, m.indices.length, m.material));
      const h = g.heightfield;
      if (h) this.lend([h.heights, h.materials], (hp, mp) => f.am_world_heightfield(hp, mp, h.materials.length, h.nx, h.nz, h.x0, h.z0, h.sx, h.sz));
      for (const d of g.dynamics) for (const m of d.meshes) this.lend([m.positions, m.indices], (v, i) => f.am_world_dynamic(d.id, v, m.positions.length, i, m.indices.length, m.material));
    }
    f.am_world_commit();
  }
  setDynamic(id: number, p: Vec3, q: Quat, v: Vec3 = [0, 0, 0], w: Vec3 = [0, 0, 0]): void {
    this.f.am_world_pose(id, p[0], p[1], p[2], q[0], q[1], q[2], q[3], v[0], v[1], v[2], w[0], w[1], w[2]);
  }
  raycast(o: Vec3, d: Vec3, maxT: number): RayHit | null {
    const p = this.f.am_raycast(o[0], o[1], o[2], d[0], d[1], d[2], maxT);
    if (!p) return null;
    const r = this.scratch(p);
    return { t: r[0], normal: [r[1], r[2], r[3]], material: r[4] };
  }
  blackbox(seconds: number): Float32Array {
    const p = this.f.am_log(Math.round(seconds * 2000));
    const out = this.scratch(p).slice();
    this.f.am_scratch_free();
    return out.subarray(0, Math.floor(out.length / LOG_STRIDE) * LOG_STRIDE);
  }
  rateCurve(params: Float32Array, axis: 0 | 1 | 2, stick: number): number { return this.f.am_rate_curve(this.block(params), axis, stick); }
  throttleCurve(params: Float32Array, stick: number): number { return this.f.am_throttle_curve(this.block(params), stick); }
  bench(params: Float32Array, throttle: number, allFour = false): BenchPoint {
    const r = this.scratch(this.f.am_bench(this.block(params), throttle, allFour ? 1 : 0));
    return { throttle: r[0], thrust_g: r[1], rpm: r[2], current_a: r[3], power_w: r[4], torque_nm: r[5], efficiency_g_w: r[6], vbat: r[7] };
  }
  performance(params: Float32Array): Performance {
    const r = this.scratch(this.f.am_performance(this.block(params)));
    return {
      auw_g: r[0], thrust_to_weight: r[1], hover_throttle: r[2], hover_current_a: r[3], hover_time_s: r[4], max_speed_ms: r[5], max_current_a: r[6], max_climb_ms: r[7],
      roll_accel_dps2: r[8], pitch_accel_dps2: r[9], yaw_accel_dps2: r[10], motor_tau_ms: r[11], disk_loading: r[12], cruise_time_s: r[13],
    };
  }
  terrain(spec: Float32Array, n: number, size: number): Float32Array {
    let out!: Float32Array;
    this.lend([spec], (p) => { out = this.scratch(this.f.am_terrain(p, spec.length, n, size)).slice(); });
    this.f.am_scratch_free();
    return out;
  }
  /** 12 floats per probe for probes first..first+count. */
  bake(r: BakeRequest, first: number, count: number): Float32Array {
    const lights = new Float32Array(33 + r.points.length * 7);
    lights.set(r.sunDir, 0);
    lights.set(r.sunColor, 3);
    r.skySh.forEach((c, i) => lights.set(c, 6 + i * 3));
    r.points.forEach((p, i) => lights.set([...p.pos, ...p.color, p.range], 33 + i * 7));
    let out!: Float32Array;
    this.lend([lights], (p) => {
      out = this.scratch(this.f.am_bake(p, lights.length, ...r.min, ...r.cell, ...r.dims, r.rays, r.bounces, first, count)).slice();
    });
    this.f.am_scratch_free();
    return out;
  }
  /** Fills probes that sit inside geometry from their neighbours, in place. */
  fixInvalid(dims: Vec3, data: Float32Array): Float32Array {
    if (!this.f.am_fix_invalid) return data;
    const p = this.f.am_alloc(data.byteLength);
    this.f32(p, data.length).set(data);
    this.f.am_fix_invalid(dims[0], dims[1], dims[2], p, data.length);
    data.set(this.f32(p, data.length));
    this.f.am_free(p, data.byteLength);
    return data;
  }
}
