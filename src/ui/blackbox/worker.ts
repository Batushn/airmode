// Heavy analysis off the main thread. The worker keeps a copy of every open log.
import { align } from '../../core/analysis/compare';
import { CsvError, parseCsv, parseHeaders, toCsv } from '../../core/analysis/csv';
import { fingerprint, fitPhysics, type PhysicalFit } from '../../core/analysis/fit';
import { slice, type Channel, type FlightLog } from '../../core/analysis/log';
import { analyse, analysisMask, derivedMarkers, type Report } from '../../core/analysis/report';
import { refly } from '../../core/analysis/refly';
import { throttleMap, type ThrottleMap } from '../../core/analysis/spectrum';
import { stepResponse, type StepResponse } from '../../core/analysis/step';
import { AXES, type Marker } from '../../core/analysis/log';
import type { L10n } from '../../core/types';
import { instantiate } from '../../sim/wasm';

export interface Jobs {
  put: [{ log: FlightLog }, Marker[]];
  drop: [{ id: string }, null];
  report: [{ id: string; t0: number; t1: number }, Report];
  steps: [{ id: string; t0: number; t1: number; lo: number; hi: number }, (StepResponse | null)[]];
  map: [{ id: string; t0: number; t1: number; channel: Channel }, ThrottleMap | null];
  csv: [{ bytes: Uint8Array; name: string; headers?: string }, { log: FlightLog; markers: Marker[] }];
  export: [{ id: string }, Blob];
  align: [{ a: string; b: string }, { offset: number; r: number }];
  refly: [{ id: string; t0: number; t1: number; params: Float32Array; module: WebAssembly.Module; name: string }, { log: FlightLog; markers: Marker[] }];
  physics: [{ id: string; t0: number; t1: number; params: Float32Array; module: WebAssembly.Module }, PhysicalFit];
}
export type JobKind = keyof Jobs;
export interface Reply { id: number; result?: unknown; error?: string; text?: L10n; progress?: number }

/** Half a minute measures everything the fit needs, and it is flown several times. */
const FIT_S = 30;
const ROUNDS = 3;
const logs = new Map<string, FlightLog>();
const get = (id: string): FlightLog => { const l = logs.get(id); if (!l) throw new Error(`log ${id} is not loaded`); return l; };
const scope = self as unknown as { postMessage(m: Reply): void; onmessage: ((e: MessageEvent) => void) | null };

async function run(kind: JobKind, a: never, progress: (p: number) => void): Promise<unknown> {
  const q = a as Record<string, never>;
  switch (kind) {
    case 'put': { const log = q.log as FlightLog; logs.set(log.id, log); return derivedMarkers(log); }
    case 'drop': logs.delete(q.id); return null;
    case 'report': return analyse(slice(get(q.id), q.t0, q.t1));
    case 'steps': {
      const log = slice(get(q.id), q.t0, q.t1);
      const mask = analysisMask(log);
      return AXES.map((x) => { const sp = log.ch[`sp_${x}`]; const gy = log.ch[`gyro_${x}`]; return sp && gy ? stepResponse(sp, gy, log.hz, { mask, minRate: q.lo, maxRate: q.hi }) : null; });
    }
    case 'map': { const log = slice(get(q.id), q.t0, q.t1); const x = log.ch[q.channel as Channel]; return x ? throttleMap(log, x, analysisMask(log)) : null; }
    case 'csv': {
      const log = parseCsv(q.bytes, q.name, q.headers ? parseHeaders(q.headers) : undefined);
      logs.set(log.id, log);
      return { log, markers: derivedMarkers(log) };
    }
    case 'export': return new Blob(toCsv(get(q.id)), { type: 'text/csv' });
    case 'align': return align(get(q.a), get(q.b));
    case 'refly': {
      const log = refly(await instantiate(q.module), slice(get(q.id), q.t0, q.t1), q.params, q.name, progress);
      logs.set(log.id, log);
      return { log, markers: derivedMarkers(log) };
    }
    case 'physics': {
      const sim = await instantiate(q.module);
      const real = slice(get(q.id), q.t0, Math.min(q.t1, q.t0 + FIT_S));
      const flights = ROUNDS + 1;
      return fitPhysics(fingerprint(real), (params, round) => fingerprint(refly(sim, real, params, '', (p) => progress((round + p) / flights))), q.params, ROUNDS);
    }
  }
}

let queue: Promise<void> = Promise.resolve();
scope.onmessage = (e: MessageEvent<{ id: number; kind: JobKind; args: never }>) => {
  const { id, kind, args } = e.data;
  queue = queue.then(async () => {
    try { scope.postMessage({ id, result: await run(kind, args, (progress) => scope.postMessage({ id, progress })) }); } catch (err) {
      scope.postMessage({ id, error: String((err as Error)?.message ?? err), text: err instanceof CsvError ? err.text : undefined });
    }
  });
};
