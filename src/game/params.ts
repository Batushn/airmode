// Puts the parameter block of a flight together: drone, gameplay settings, map.
import type { DroneConfig, EnvDef, GameplaySettings, TuneParams, WaterDef } from '../core/types';
import type { ISim } from '../sim/api';
import { P, type ParamKey } from '../sim/gen';

const RHO0 = 1.225;
export function airDensity(env: EnvDef): number { return env.air_density ?? (RHO0 * 288.15) / (273.15 + (env.temperature_c ?? 15)); }

/** Writes env.* into a block made by toSimParams. Without a map: calm sea level. */
export function applyEnvironment(p: Float32Array, env: EnvDef | null, water: WaterDef | undefined, windScale: number): Float32Array {
  const w = env?.wind;
  p[P['env.rho']] = env ? airDensity(env) : RHO0;
  p[P['env.temp']] = env?.temperature_c ?? 20;
  p[P['env.wind_x']] = (w?.x ?? 0) * windScale;
  p[P['env.wind_z']] = (w?.z ?? 0) * windScale;
  p[P['env.turbulence']] = (w?.turbulence ?? 0) * windScale;
  p[P['env.gust']] = (w?.gust ?? 0) * windScale;
  // A pool or a pond does not cover the whole map. The vehicle only knows a level, the session switches it on over the water. Ice is ground, not water.
  p[P['env.water_y']] = water && !water.bounds && !water.frozen ? water.y : -1000;
  return p;
}
export function withTune(block: Float32Array, tune: TuneParams | null): Float32Array {
  if (!tune) return block;
  const out = block.slice();
  for (const [k, v] of Object.entries(tune)) if (typeof v === 'number' && k in P) out[P[k as ParamKey]] = v;
  return out;
}
export type ParamSource = (c: DroneConfig, g?: GameplaySettings) => Float32Array;

/** Throttle stick that holds the height. The motors hover at another number: throttle limit and expo lie between them, and on a soft curve they are far apart. */
export function hoverStick(sim: Pick<ISim, 'performance' | 'throttleCurve'>, params: Float32Array): number | null {
  const duty = sim.performance(params).hover_throttle;
  if (!(duty > 0.02)) return null;
  let lo = 0, hi = 1;
  for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (sim.throttleCurve(params, m) < duty) lo = m; else hi = m; }
  return hi;
}
