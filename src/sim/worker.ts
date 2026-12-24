import { instantiate, type Wasm } from './wasm';
import type { BakeRequest, CollisionGeometry } from './api';

export type Job =
  | { kind: 'init'; module: WebAssembly.Module }
  | { kind: 'terrain'; spec: Float32Array; n: number; size: number }
  | { kind: 'world'; geometry: CollisionGeometry | null }
  | { kind: 'bake'; req: BakeRequest; first: number; count: number }
  | { kind: 'fix'; dims: [number, number, number]; data: Float32Array }
  | { kind: 'bench'; params: Float32Array; throttles: number[]; allFour: boolean }
  | { kind: 'performance'; params: Float32Array };

let wasm: Wasm | undefined;
let module: WebAssembly.Module | undefined;
const scope = self as unknown as { postMessage(m: unknown, t?: Transferable[]): void; onmessage: ((e: MessageEvent) => void) | null };

async function handle(job: Job): Promise<[unknown, Transferable[]]> {
  if (job.kind === 'init') { module = job.module; wasm = await instantiate(module); return [null, []]; }
  const w = wasm!;
  switch (job.kind) {
    case 'terrain': { const r = w.terrain(job.spec, job.n, job.size); return [r, [r.buffer as ArrayBuffer]]; }
    // wasm memory never shrinks: start over with a fresh instance to give a big world back
    case 'world': if (job.geometry) w.setWorld(job.geometry); else wasm = await instantiate(module!); return [null, []];
    case 'bake': { const r = w.bake(job.req, job.first, job.count); return [r, [r.buffer as ArrayBuffer]]; }
    case 'fix': { const r = w.fixInvalid(job.dims, job.data); return [r, [r.buffer as ArrayBuffer]]; }
    case 'bench': return [job.throttles.map((t) => w.bench(job.params, t, job.allFour)), []];
    case 'performance': return [w.performance(job.params), []];
  }
}
let queue = Promise.resolve();
scope.onmessage = (e: MessageEvent<{ id: number; job: Job }>) => {
  const { id, job } = e.data;
  queue = queue.then(async () => {
    try { const [result, transfer] = await handle(job); scope.postMessage({ id, result }, transfer); }
    catch (err) { scope.postMessage({ id, error: String((err as Error)?.message ?? err) }); }
  });
};
