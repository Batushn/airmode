import type { ISim } from './api';
import { instantiate, type Wasm } from './wasm';

let compiling: Promise<WebAssembly.Module> | undefined;
/** Compiled once per page, workers receive the same module. */
export function simModule(): Promise<WebAssembly.Module> {
  return (compiling ??= (async () => {
    const url = new URL('airmode_sim.wasm', document.baseURI.replace(/\/dev\/[^/]*$/, '/'));
    const res = await fetch(url);
    if (!res.ok) throw new Error(`could not load the simulator (${res.status})`);
    // compileStreaming needs the right MIME type, which some static hosts do not send
    return WebAssembly.compile(await res.arrayBuffer());
  })());
}

/** A new, independent simulator on the calling thread. */
export async function loadSim(): Promise<ISim & Wasm> {
  return instantiate(await simModule());
}
