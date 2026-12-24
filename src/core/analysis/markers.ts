// Remembers when something happened during the flight, in the time of the simulator, so that the blackbox can show crashes, gates and tricks.
// Importing this module is enough: it listens on the global bus from then on.
import { S } from '../../sim/gen';
import { app } from '../app';
import { bus } from '../events';
import type { L10n } from '../types';
import type { Marker, MarkerKind } from './log';

const MAX = 400;
const ring: Marker[] = [];

const now = (): number => app?.sim?.state[S.time] ?? 0;
function add(kind: MarkerKind, label?: L10n): void {
  const t = now();
  // A reset sets the clock back to zero and clears the blackbox with it.
  while (ring.length && ring[ring.length - 1].t > t + 0.5) ring.pop();
  ring.push({ t, kind, label });
  if (ring.length > MAX) ring.shift();
}
bus.on('session:start', () => { ring.length = 0; });
bus.on('drone:reset', () => { ring.length = 0; });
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
