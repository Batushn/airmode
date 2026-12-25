// Remembers when something happened during the flight, in the time of the simulator, so that the blackbox can show crashes, gates and tricks,
// and keeps the flight before the last respawn: a reset clears the blackbox of the simulator, and the flight that ended in a wall is the
// one worth a look. Importing this module is enough: it listens on the global bus from then on.
import { L, LOG_STRIDE, S } from '../../sim/gen';
import { app } from '../app';
import { bus } from '../events';
import type { DroneConfig, L10n } from '../types';
import type { Marker, MarkerKind } from './log';

const MAX = 400;
/** Shorter hops are not worth keeping, they would push out a real flight. */
export const MIN_FLIGHT_S = 4;
export interface PastFlight { records: Float32Array; markers: Marker[]; ended: string; drone: DroneConfig | null }
let past: PastFlight | null = null;
/** The flight before the last respawn, null when there was none of at least MIN_FLIGHT_S. */
export const flightBefore = (): PastFlight | null => past;
const ring: Marker[] = [];
let craft: DroneConfig | null = null;
/** The drone that wrote the blackbox. A lesson lends one, and the one in the hangar may have changed since. */
export const flownDrone = (): DroneConfig | null => craft;

const now = (): number => app?.sim?.state[S.time] ?? 0;
function add(kind: MarkerKind, label?: L10n): void {
  const t = now();
  // A reset sets the clock back to zero and clears the blackbox with it.
  while (ring.length && ring[ring.length - 1].t > t + 0.5) ring.pop();
  ring.push({ t, kind, label });
  if (ring.length > MAX) ring.shift();
}
bus.on('session:start', (req) => { ring.length = 0; craft = req.drone; });
bus.on('drone:tuned', (d) => { craft = d; });
bus.on('drone:reset', () => { ring.length = 0; });
bus.on('drone:before_reset', () => {
  const sim = app?.sim;
  if (!sim || sim.state[S.time] < MIN_FLIGHT_S) return;
  const records = sim.blackbox(60);
  if (flownSeconds(records) < MIN_FLIGHT_S) return;
  past = { records, markers: markersOf(records), ended: new Date().toISOString(), drone: craft };
});
bus.on('drone:crash', () => add('crash', { en: 'Crash', tr: 'Çarpma' }));
bus.on('drone:prop_break', (e) => add('prop', { en: `Prop ${e.motor + 1} broken`, tr: `${e.motor + 1}. pervane kırıldı` }));
bus.on('race:gate', (e) => add('gate', { en: `Gate ${e.index + 1}`, tr: `Kapı ${e.index + 1}` }));
bus.on('race:lap', (e) => add('lap', { en: `Lap ${e.lap}`, tr: `Tur ${e.lap}` }));
bus.on('trick', (e) => add('trick', e.name));
bus.on('drone:arm', () => add('arm'));

/** Markers between two simulator times, counted from the first. */
export function markersBetween(t0: number, t1: number): Marker[] {
  return ring.filter((m) => m.t >= t0 && m.t <= t1).map((m) => ({ ...m, t: m.t - t0 }));
}
const markersOf = (records: Float32Array): Marker[] => markersBetween(records[L.time], records[records.length - LOG_STRIDE + L.time]);

/** Seconds with running motors in blackbox records, counted in steps of 50 ms. */
export function flownSeconds(records: Float32Array): number {
  let n = 0;
  for (let i = L.m0; i < records.length; i += 100 * LOG_STRIDE) if (records[i] > 0.02) n++;
  return n * 0.05;
}
