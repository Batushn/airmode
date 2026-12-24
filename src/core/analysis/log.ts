// A flight log in columns. The simulator and imported blackbox files end up in this one shape, so every view and estimator serves both.
import { L, LOG_STRIDE } from '../../sim/gen';
import type { L10n } from '../types';

export type SimChannel = Exclude<keyof typeof L, 'time'>;
/** Channels only real logs have. rc_* are -1..1 (throttle 0..1), acc_* are g with +y up through the props. */
export type ExtraChannel = 'd_yaw' | 'rc_roll' | 'rc_pitch' | 'rc_yaw' | 'rc_throttle' | 'acc_x' | 'acc_y' | 'acc_z';
export type Channel = SimChannel | ExtraChannel;
export const SIM_CHANNELS = (Object.keys(L) as (keyof typeof L)[]).filter((k): k is SimChannel => k !== 'time');

export type Axis = 0 | 1 | 2;
export const AXES = ['roll', 'pitch', 'yaw'] as const;
export type AxisName = (typeof AXES)[number];

export type MarkerKind = 'crash' | 'gate' | 'lap' | 'trick' | 'prop' | 'reset' | 'chop' | 'arm';
/** Time in seconds from the start of the log. */
export interface Marker { t: number; kind: MarkerKind; label?: L10n; end?: number }

export interface LogMeta {
  firmware?: string;
  craft?: string;
  date?: string;
  motorPoles: number;
  /** Raw header lines of a real log, lower case keys. */
  headers: Record<string, string>;
  /** Things the pilot should know about an import: missing columns, gaps, guesses. */
  notes: L10n[];
}
export interface FlightLog {
  id: string;
  name: string;
  source: 'sim' | 'csv';
  hz: number;
  n: number;
  ch: Partial<Record<Channel, Float32Array>>;
  meta: LogMeta;
  markers: Marker[];
}

export const duration = (log: FlightLog): number => log.n / log.hz;
export const channel = (log: FlightLog, c: Channel): Float32Array | undefined => log.ch[c];
export const axisChannel = (log: FlightLog, prefix: 'sp' | 'gyro' | 'gyro_raw' | 'p' | 'i' | 'd' | 'f', axis: Axis): Float32Array | undefined =>
  log.ch[`${prefix}_${AXES[axis]}` as Channel];

/** Snaps a measured rate to the usual loop dividers, so that frequencies come out as round numbers. */
export function snapRate(hz: number): number {
  for (const base of [8000, 6400, 3200, 1000]) for (let d = 1; d <= 64; d *= 2) if (Math.abs(base / d / hz - 1) < 0.006) return base / d;
  return hz;
}

let seq = 0;
export const logId = (): string => `${Date.now().toString(36)}-${(seq++).toString(36)}`;

/** Splits the interleaved records of ISim.blackbox() into columns. */
export function fromSim(records: Float32Array, name: string, markers: Marker[] = []): FlightLog {
  const n = Math.floor(records.length / LOG_STRIDE);
  const ch: FlightLog['ch'] = {};
  for (const key of SIM_CHANNELS) {
    const out = new Float32Array(n);
    for (let i = 0, k = L[key]; i < n; i++, k += LOG_STRIDE) out[i] = records[k];
    ch[key] = out;
  }
  // The FC may run slower than the nominal log rate, so the rate comes from the time stamps and not from LOG_HZ.
  const span = n > 1 ? records[(n - 1) * LOG_STRIDE + L.time] - records[L.time] : 0;
  const hz = span > 0 ? snapRate((n - 1) / span) : 2000;
  return { id: logId(), name, source: 'sim', hz, n, ch, meta: { motorPoles: 14, headers: {}, notes: [] }, markers };
}

/** A part of a log, sharing the sample memory. */
export function slice(log: FlightLog, t0: number, t1: number): FlightLog {
  const a = Math.max(0, Math.min(log.n, Math.round(t0 * log.hz)));
  const b = Math.max(a, Math.min(log.n, Math.round(t1 * log.hz)));
  if (a === 0 && b === log.n) return log;
  const ch: FlightLog['ch'] = {};
  for (const [k, v] of Object.entries(log.ch)) ch[k as Channel] = v.subarray(a, b);
  const shift = a / log.hz;
  return { ...log, n: b - a, ch, markers: log.markers.filter((m) => m.t >= shift && m.t <= b / log.hz).map((m) => ({ ...m, t: m.t - shift, end: m.end === undefined ? undefined : m.end - shift })) };
}

/** 1 where the motors are running. On the ground, disarmed and after a crash there is nothing to analyse. */
export function flyingMask(log: FlightLog): Uint8Array {
  const mask = new Uint8Array(log.n);
  const m = [log.ch.m0, log.ch.m1, log.ch.m2, log.ch.m3];
  const thr = log.ch.throttle;
  if (!m[0] || !m[1] || !m[2] || !m[3]) return mask.fill(1);
  for (let i = 0; i < log.n; i++) {
    const mean = (m[0][i] + m[1][i] + m[2][i] + m[3][i]) / 4;
    mask[i] = mean > 0.02 ? 1 : 0;
  }
  // Idling before take-off: everything up to the first real throttle input is not flight.
  if (thr) {
    let i = 0;
    while (i < log.n && thr[i] < 0.12) mask[i++] = 0;
    if (i >= log.n) mask.fill(1);
  }
  return mask;
}
