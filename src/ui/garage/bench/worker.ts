import { instantiate } from '../../../sim/wasm';
import type { ISim } from '../../../sim/api';
import { runBench, type BenchResult, type Programme } from './run';

export type Msg = { kind: 'init'; module: WebAssembly.Module } | { kind: 'run'; id: number; params: Float32Array; prog: Programme };
export type Reply = { id: number; result?: BenchResult; error?: string };

let sim: Promise<ISim> | undefined;
self.onmessage = async (e: MessageEvent<Msg>) => {
  const m = e.data;
  if (m.kind === 'init') { sim = instantiate(m.module); return; }
  try { const result = runBench((await sim)!, m.params, m.prog); self.postMessage({ id: m.id, result } satisfies Reply); }
  catch (err) { self.postMessage({ id: m.id, error: err instanceof Error ? err.message : String(err) } satisfies Reply); }
};
