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
/** The drone that writes the blackbox. A lesson lends one, and the one in the hangar may have changed since. */
let craft: DroneConfig | null = null;
/** The pause menu can change the drone in the air. What was recorded up to `t` belongs to the drone as it was then. */
const changes: { t: number; drone: DroneConfig | null }[] = [];
/** Rates and looks do not count: the blackbox compares the quad with the rotation it was asked for. */
function fliesAlike(a: DroneConfig | null, b: DroneConfig | null): boolean {
  if (!a || !b) return a === b;
  const body = (d: DroneConfig): string => JSON.stringify([d.parts, d.battery_mount, d.battery_offset_mm, d.props_out, d.overrides]);
  const keys = new Set([...Object.keys(a.tune), ...Object.keys(b.tune)]) as Set<keyof DroneConfig['tune']>;
  return body(a) === body(b) && [...keys].every((k) => k.startsWith('rates.') || a.tune[k] === b.tune[k]);
}

const now = (): number => app?.sim?.state[S.time] ?? 0;
function add(kind: MarkerKind, label?: L10n): void {
  const t = now();
  // A reset sets the clock back to zero and clears the blackbox with it.
  while (ring.length && ring[ring.length - 1].t > t + 0.5) ring.pop();
  ring.push({ t, kind, label });
  if (ring.length > MAX) ring.shift();
}
bus.on('session:start', (req) => { ring.length = 0; changes.length = 0; craft = req.drone; });
bus.on('drone:tuned', (d) => {
  const t = now(), last = changes[changes.length - 1];
  // Everything that is turned in one pause is one change, and none at all when it ends where it began.
  if (last && last.t === t) { if (fliesAlike(last.drone, d)) changes.pop(); } else if (!fliesAlike(craft, d)) changes.push({ t, drone: craft });
  craft = d;
});
bus.on('drone:reset', () => { ring.length = 0; changes.length = 0; });
bus.on('drone:before_reset', () => {
  const sim = app?.sim;
  if (!sim || sim.state[S.time] < MIN_FLIGHT_S) return;
  const piece = piecesOf(sim.blackbox(60)).filter((p) => p.flown >= MIN_FLIGHT_S).at(-1);
  if (piece) past = { records: piece.records, markers: piece.markers, ended: new Date().toISOString(), drone: piece.drone };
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

export interface Piece { records: Float32Array; markers: Marker[]; drone: DroneConfig | null; /** seconds with running motors */ flown: number }
/** Blackbox records cut where the drone was changed, oldest first: an estimate over two tunes would describe neither. */
export function piecesOf(records: Float32Array): Piece[] {
  const n = records.length / LOG_STRIDE, out: Piece[] = [];
  let from = 0;
  for (const c of [...changes, { t: Infinity, drone: craft }]) {
    let lo = from, hi = n;
    while (lo < hi) { const m = (lo + hi) >> 1; if (records[m * LOG_STRIDE + L.time] > c.t) hi = m; else lo = m + 1; }
    if (lo === from) continue;
    const part = from === 0 && lo === n ? records : records.subarray(from * LOG_STRIDE, lo * LOG_STRIDE);
    out.push({ records: part, markers: markersOf(part), drone: c.drone, flown: flownSeconds(part) });
    from = lo;
  }
  return out;
}

/** Seconds with running motors in blackbox records, counted in steps of 50 ms. */
export function flownSeconds(records: Float32Array): number {
  let n = 0;
  for (let i = L.m0; i < records.length; i += 100 * LOG_STRIDE) if (records[i] > 0.02) n++;
  return n * 0.05;
}
