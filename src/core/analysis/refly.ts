// Flies a recorded log again: the setpoint and throttle of the log drive a simulated quad, so both logs share stick for stick the same flight.
import { I, L, LOG_STRIDE, P, S, type ParamKey } from '../../sim/gen';
import type { ISim } from '../../sim/api';
import { align } from './compare';
import { AXES, fromSim, slice, type Channel, type FlightLog } from './log';

/** Longest stretch in seconds: the blackbox ring of the simulator holds one minute. */
export const REFLY_MAX_S = 55;
const STEP = 0.002;
/** Seconds with running motors before the log starts */
const LEAD = 0.4;

/** @param params full parameter block of the simulated drone */
export function refly(sim: ISim, source: FlightLog, params: Float32Array, name: string, onProgress?: (p: number) => void): FlightLog {
  const log = source.n / source.hz > REFLY_MAX_S ? slice(source, 0, REFLY_MAX_S) : source;
  const sp = AXES.map((a) => log.ch[`sp_${a}` as Channel] ?? new Float32Array(log.n));
  const thr = log.ch.throttle ?? new Float32Array(log.n);
  let top = 200;
  for (const x of sp) for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > top) top = Math.abs(x[i]);
  top = Math.min(1990, Math.ceil(top / 10 + 1) * 10);

  const block = params.slice();
  const set = (k: ParamKey, v: number): void => { block[P[k]] = v; };
  // A straight stick curve and a perfect radio: the log already holds what the pilot's curve, link and smoothing made of the sticks.
  set('rates.type', 3);
  for (const a of AXES) { set(`rates.rc_${a}`, top / 10); set(`rates.super_${a}`, top / 10); set(`rates.expo_${a}`, 0); set(`rates.limit_${a}`, 1998); }
  set('rates.thr_mid', 50); set('rates.thr_expo', 0); set('rates.thr_limit_type', 0);
  set('rx.rate_hz', 1000); set('rx.latency_ms', 0); set('rx.jitter_ms', 0); set('rx.deadband', 0); set('rx.yaw_deadband', 0);
  set('env.wind_x', 0); set('env.wind_z', 0); set('env.turbulence', 0); set('env.gust', 0); set('env.water_y', -1000);
  set('opt.damage', 0); set('opt.battery', 2); set('opt.motor_heat', 0);
  const vbat = log.ch.vbat;
  if (vbat) {
    const cell = vbat[0] / Math.max(1, Math.round(vbat[0] / 4.12));
    // Resting voltage of a LiPo cell: 4.2 V full, about 3.7 V at 20 %
    set('batt.soc', Math.max(0.2, Math.min(1, (cell - 3.58) / 0.6)));
  }

  sim.setWorld(null);
  sim.setParams(block);
  sim.reset([0, 6000, 0], [0, 0, 0, 1]);
  const input = sim.input;
  input.fill(0);
  input[I.link] = 1;
  input[I.frozen] = 1;
  // The receiver of a fresh simulator needs a moment to find its link, only then does the switch arm.
  let lead = 0;
  for (let on = 0; lead < 5 && on < LEAD; lead += STEP) { sim.input[I.arm] = lead > 0.1 ? 1 : 0; sim.step(STEP); if (sim.state[S.armed] > 0.5) on += STEP; }
  if (sim.state[S.armed] < 0.5) throw new Error('the simulated quad did not arm');
  const begin = sim.state[S.time];
  const steps = Math.floor(log.n / log.hz / STEP);
  const acc = [new Float32Array(steps), new Float32Array(steps), new Float32Array(steps)];
  const at = (x: Float32Array, t: number): number => { const p = t * log.hz; const i = Math.min(log.n - 2, Math.floor(p)); return x[i] + (x[i + 1] - x[i]) * Math.min(1, p - i); };
  for (let k = 0; k < steps; k++) {
    const t = (k + 1) * STEP;
    const u = sim.input;
    u[I.roll] = at(sp[0], t) / top;
    u[I.pitch] = at(sp[1], t) / top;
    u[I.yaw] = at(sp[2], t) / top;
    u[I.throttle] = Math.max(0, Math.min(1, at(thr, t)));
    u[I.frozen] = 0;
    sim.step(STEP);
    const s = sim.state;
    acc[0][k] = s[S.acc_x]; acc[1][k] = s[S.acc_y]; acc[2][k] = s[S.acc_z];
    if (k % 500 === 0) onProgress?.(k / steps);
  }
  const records = sim.blackbox(steps * STEP);
  // Records of the lead-in may still be in front, the times are counted from the reset.
  let first = 0;
  while (first < records.length && records[first + L.time] < begin) first += LOG_STRIDE;
  const out = fromSim(records.subarray(first), name);
  (['acc_x', 'acc_y', 'acc_z'] as const).forEach((c, a) => {
    const x = new Float32Array(out.n);
    const k = 1 / out.hz / STEP;
    for (let i = 0; i < out.n; i++) { const p = Math.min(steps - 1.001, i * k); const j = Math.floor(p); x[i] = acc[a][j] + (acc[a][j + 1] - acc[a][j]) * (p - j); }
    out.ch[c] = x;
  });
  const { offset } = align(log, out);
  // What is left is the smoothing of the simulated link, a few ms at most.
  return offset < 0 && offset > -0.1 ? slice(out, -offset, out.n / out.hz) : out;
}
