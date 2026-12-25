import type { BakeRequest, BenchPoint, CollisionGeometry, ISimTools, Performance, ProbeVolumeData } from './api';
import { simModule } from './sim';
import type { Job } from './worker';

class Lane {
  private readonly worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private readonly waiting = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>();
  private seq = 0;
  busy = 0;
  readonly ready: Promise<unknown>;
  constructor() {
    this.worker.onmessage = (e: MessageEvent<{ id: number; result?: never; error?: string }>) => {
      const w = this.waiting.get(e.data.id);
      this.waiting.delete(e.data.id);
      this.busy--;
      if (e.data.error) w?.reject(new Error(e.data.error)); else w?.resolve(e.data.result as never);
    };
    this.worker.onerror = (e) => { for (const w of this.waiting.values()) w.reject(new Error(e.message || 'worker failed')); this.waiting.clear(); this.busy = 0; };
    this.ready = simModule().then((module) => this.post({ kind: 'init', module }));
  }
  private post<T>(job: Job, transfer: Transferable[] = []): Promise<T> {
    this.busy++;
    return new Promise<T>((resolve, reject) => {
      const id = ++this.seq;
      this.waiting.set(id, { resolve: resolve as never, reject });
      this.worker.postMessage({ id, job }, transfer);
    });
  }
  async run<T>(job: Job, transfer?: Transferable[]): Promise<T> { await this.ready; return this.post<T>(job, transfer); }
}

/** IEEE half floats for RGBA16F textures. */
const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
export function toHalf(v: number): number {
  f32[0] = Number.isFinite(v) ? Math.max(-65504, Math.min(65504, v)) : 0;
  const x = u32[0];
  const sign = (x >>> 16) & 0x8000;
  let e = ((x >>> 23) & 0xff) - 112;
  let m = x & 0x7fffff;
  if (e <= 0) {
    if (e < -10) return sign;
    m |= 0x800000;
    const shift = 14 - e;
    return sign | ((m + (1 << (shift - 1))) >>> shift);
  }
  m += 0x1000;
  if (m & 0x800000) { m = 0; e++; }
  return e >= 31 ? sign | 0x7bff : sign | (e << 10) | (m >>> 13);
}

class SimTools implements ISimTools {
  private lanes: Lane[] = [];
  private readonly size = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2));
  private lane(): Lane {
    const free = this.lanes.find((l) => l.busy === 0);
    if (free) return free;
    if (this.lanes.length < this.size) { const l = new Lane(); this.lanes.push(l); return l; }
    return this.lanes.reduce((a, b) => (a.busy <= b.busy ? a : b));
  }
  terrain(spec: Float32Array, n: number, size: number): Promise<Float32Array> { return this.lane().run({ kind: 'terrain', spec, n, size }); }
  bench(params: Float32Array, throttles: number[], allFour = false): Promise<BenchPoint[]> { return this.lane().run({ kind: 'bench', params, throttles, allFour }); }
  performance(params: Float32Array): Promise<Performance> { return this.lane().run({ kind: 'performance', params }); }

  async bake(geometry: CollisionGeometry, req: BakeRequest, onProgress?: (p: number) => void, stop?: () => boolean): Promise<ProbeVolumeData> {
    while (this.lanes.length < this.size) this.lanes.push(new Lane());
    const lanes = this.lanes;
    const total = req.dims[0] * req.dims[1] * req.dims[2];
    const data = new Float32Array(total * 12);
    // Chunks are small enough for a smooth progress bar and to balance lanes between empty sky and dense interiors.
    const chunk = Math.max(32, Math.ceil(total / (lanes.length * 12)));
    let next = 0;
    let done = 0;
    let stopped = false;
    await Promise.all(lanes.map(async (lane) => {
      await lane.run({ kind: 'world', geometry });
      while (next < total && !(stopped ||= stop?.() ?? false)) {
        const first = next;
        const count = Math.min(chunk, total - first);
        next += count;
        data.set(await lane.run<Float32Array>({ kind: 'bake', req, first, count }), first * 12);
        done += count;
        onProgress?.(done / total);
      }
      await lane.run({ kind: 'world', geometry: null });
    }));
    if (stopped) throw new Error('the bake was stopped');
    const fixed = await this.lane().run<Float32Array>({ kind: 'fix', dims: req.dims, data }, [data.buffer]);
    const r = new Uint16Array(total * 4), g = new Uint16Array(total * 4), b = new Uint16Array(total * 4);
    for (let i = 0; i < total; i++) for (let k = 0; k < 4; k++) {
      r[i * 4 + k] = toHalf(fixed[i * 12 + k]);
      g[i * 4 + k] = toHalf(fixed[i * 12 + 4 + k]);
      b[i * 4 + k] = toHalf(fixed[i * 12 + 8 + k]);
    }
    const max: [number, number, number] = [0, 1, 2].map((k) => req.min[k] + req.cell[k] * (req.dims[k] - 1)) as [number, number, number];
    return { min: req.min, max, dims: req.dims, r, g, b };
  }
}

let shared: SimTools | undefined;
export const simTools = (): ISimTools => (shared ??= new SimTools());
