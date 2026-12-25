// Flies the reference run of a course in the background with its own simulator, so that the game keeps its frame rate.
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { CourseDef, DroneConfig, ResolvedGate } from '../core/types';
import { instantiate } from '../sim/wasm';
import { P } from '../sim/gen';
import { CraftModel, planAlong } from './autopilot';
import { flyCourse, type BotRun } from './bot-flight';
import type { LinePath } from './line';

export interface BotJob {
  module: WebAssembly.Module;
  params: Float32Array;
  course: CourseDef;
  gates: { matrix: number[]; size: [number, number]; kind: ResolvedGate['kind']; both: boolean }[];
  spawn: { pos: number[]; quat: number[] };
  drone: DroneConfig;
  map: string;
  /** Tried in this order until one run is clean. */
  levels: number[];
  /** Line that was planned with the walls and hills of the map in view. */
  line?: LinePath;
}
export type BotReply = { ok: true; run: BotRun; level: number } | { ok: false; error: string };

export async function runJob(job: BotJob): Promise<BotReply> {
  const sim = await instantiate(job.module);
  // Calm air: the reference run should not depend on a gust.
  const params = job.params.slice();
  params[P['env.wind_x']] = params[P['env.wind_z']] = params[P['env.gust']] = params[P['env.turbulence']] = 0;
  sim.setParams(params);
  const craft = new CraftModel(sim, params);
  const gates = job.gates.map((g): ResolvedGate => { const matrix = new Matrix4().fromArray(g.matrix); return { matrix, inverse: matrix.clone().invert(), size: g.size, kind: g.kind, both: g.both }; });
  const spawn = { pos: new Vector3().fromArray(job.spawn.pos), quat: new Quaternion().fromArray(job.spawn.quat) };
  let best: { run: BotRun; level: number } | null = null;
  for (const level of job.levels) {
    const run = flyCourse(sim, params, craft, job.course, gates, { level, spawn, drone: job.drone, map: job.map, plan: job.line && planAlong(job.line, craft, level) });
    if (run.finished && !run.crashed && run.misses === 0 && (!best || run.time < best.run.time)) best = { run, level };
    else if (best) break;
  }
  return best ? { ok: true, ...best } : { ok: false, error: 'the bot could not finish the course' };
}

const scope = globalThis as unknown as { document?: unknown; postMessage?: (m: BotReply, t?: Transferable[]) => void; onmessage?: (e: MessageEvent<BotJob>) => void };
if (!scope.document && typeof scope.postMessage === 'function' && 'WorkerGlobalScope' in globalThis) {
  scope.onmessage = (e) => {
    runJob(e.data)
      .then((r) => scope.postMessage!(r, r.ok ? [r.run.recording.data.buffer as ArrayBuffer] : []))
      .catch((err: unknown) => scope.postMessage!({ ok: false, error: String(err) }));
  };
}
