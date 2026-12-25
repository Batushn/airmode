// Main thread side of the test bench: one worker, the newest wish wins, results are remembered.
import { simModule } from '../../../sim/sim';
import type { BenchResult, Programme } from './run';
import type { Msg, Reply } from './worker';

interface Job { key: string; params: Float32Array; prog: Programme; done: (r: BenchResult | null) => void; fail: (e: Error) => void; slot: string }
const cache = new Map<string, BenchResult>();
let worker: Worker | undefined, ready: Promise<void> | undefined, running: Job | undefined, seq = 0;
let waiting: Job[] = [];
let idle: ReturnType<typeof setTimeout> | undefined;

/** Parameters and stick programme as a short text. */
export function keyOf(params: Float32Array, prog?: Programme): string {
  let a = 0x811c9dc5, b = 0x9e3779b9; const u = new Uint32Array(params.buffer, params.byteOffset, params.length);
  for (const v of u) { a = Math.imul(a ^ v, 0x01000193) >>> 0; b = (Math.imul(b, 31) + v) >>> 0; }
  return `${a.toString(36)}${b.toString(36)}${prog ? `/${prog.target.roll}/${prog.target.pitch}/${prog.target.yaw}/${prog.noiseThrottle}` : ''}`;
}
export const known = (key: string): BenchResult | undefined => cache.get(key);

function open(): Promise<void> {
  return (ready ??= (async () => {
    const module = await simModule();
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<Reply>) => {
      const j = running; running = undefined;
      if (j && e.data.id === seq) { if (e.data.result) { cache.set(j.key, e.data.result); if (cache.size > 40) cache.delete(cache.keys().next().value!); j.done(e.data.result); } else j.fail(new Error(e.data.error)); }
      next();
    };
    worker.onerror = (e) => { running?.fail(new Error(e.message || 'the test bench failed')); running = undefined; close(); };
    worker.postMessage({ kind: 'init', module } satisfies Msg);
  })());
}
function next(): void {
  if (running) return;
  const j = waiting.shift();
  clearTimeout(idle);
  // The worker holds its own copy of the simulator, about 20 MB. Nobody needs that while the screen is closed.
  if (!j) { idle = setTimeout(close, 20_000); return; }
  const hit = cache.get(j.key);
  if (hit) { j.done(hit); next(); return; }
  running = j;
  void open().then(() => worker!.postMessage({ kind: 'run', id: ++seq, params: j.params, prog: j.prog } satisfies Msg)).catch((e: Error) => { running = undefined; ready = undefined; j.fail(e); });
}
function close(): void { worker?.terminate(); worker = undefined; ready = undefined; }

/** Flies the programme. A newer call with the same `slot` replaces one that has not started, which then resolves to null. */
export function fly(slot: string, params: Float32Array, prog: Programme): Promise<BenchResult | null> {
  const key = keyOf(params, prog), hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  return new Promise((done, fail) => {
    waiting = waiting.filter((j) => { if (j.slot === slot) j.done(null); return j.slot !== slot; });
    waiting.push({ key, params, prog, done, fail, slot });
    next();
  });
}
