import type { L10n } from '../../core/types';
import type { JobKind, Jobs, Reply } from './worker';

export class JobError extends Error { constructor(message: string, readonly text?: L10n) { super(message); } }

let worker: Worker | undefined;
let seq = 0;
const waiting = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void; progress?: (p: number) => void }>();

/** Runs one job in the analysis worker. The worker starts with the first job. */
export function job<K extends JobKind>(kind: K, args: Jobs[K][0], opts: { transfer?: Transferable[]; progress?: (p: number) => void } = {}): Promise<Jobs[K][1]> {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<Reply>) => {
      const w = waiting.get(e.data.id);
      if (!w) return;
      if (e.data.progress !== undefined) { w.progress?.(e.data.progress); return; }
      waiting.delete(e.data.id);
      if (e.data.error !== undefined) w.reject(new JobError(e.data.error, e.data.text)); else w.resolve(e.data.result as never);
    };
    worker.onerror = (e) => { for (const w of waiting.values()) w.reject(new JobError(e.message || 'analysis worker failed')); waiting.clear(); worker = undefined; };
  }
  return new Promise((resolve, reject) => {
    const id = ++seq;
    waiting.set(id, { resolve: resolve as never, reject, progress: opts.progress });
    worker!.postMessage({ id, kind, args }, opts.transfer ?? []);
  });
}
