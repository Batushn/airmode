// Puts the parameter block of a flight together: drone, gameplay settings, map.
import type { DroneConfig, EnvDef, GameplaySettings, TuneParams, WaterDef } from '../core/types';
import type { ISim } from '../sim/api';
import { P, type ParamKey } from '../sim/gen';
import { clamp } from './maths';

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

/** `min_check` of the flight controller: the lowest 5 % of the stick are closed throttle. */
const MIN_CHECK = 0.05;
/** Cell voltages between which `vbat_sag_compensation` lowers the output, see the mixer of the flight controller. */
const CELL_FULL = 4.2, CELL_WARNING = 3.5;
/**
 * Throttle stick that holds the height. The motors hover at another number: `min_check`, throttle limit, expo, idle and sag compensation lie between them, and on a
 * soft curve they are far apart. It has to be right within a hundredth or two, because a released key and a stick that rests in the centre stay there.
 */
export function hoverStick(sim: Pick<ISim, 'performance' | 'throttleCurve'>, params: Float32Array): number | null {
  // The figures of the drone are for a pack in the middle of a flight. A pack that is never discharged stays as strong as it was at take-off.
  const p = params.slice(), full = p[P['opt.battery']] < 2;
  if (full) p[P['opt.battery']] = 0;
  const motor = sim.performance(p).hover_throttle;
  if (!(motor > 0.02)) return null;
  const low = p[P['fc.dyn_idle_min_rpm']] > 0 ? 0 : p[P['fc.motor_idle']] / 100;
  const high = 1 - ((CELL_FULL - CELL_WARNING) / CELL_FULL) * (full ? 1 : 0.5) * (p[P['fc.vbat_sag_comp']] / 100) * (1 - low);
  const duty = clamp((motor - low) / (high - low), 0, 1);
  let lo = 0, hi = 1;
  for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (sim.throttleCurve(p, m) < duty) lo = m; else hi = m; }
  return MIN_CHECK + (1 - MIN_CHECK) * hi;
}
