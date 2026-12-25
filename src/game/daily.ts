// Which map everybody flies today. Small, because the start screen needs it; the tasks are made in challenges.ts.
import type { MapEntry } from '../core/types';

/** Repeatable random numbers 0..1. */
export function randomFrom(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
export function hash(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/** Day in UTC, so that everybody flies the same one. */
export const dayKey = (d = new Date()): string => d.toISOString().slice(0, 10);
export interface Daily { day: string; map: string; drone?: string; seed: number }
type MapLike = Pick<MapEntry, 'id' | 'category' | 'scale' | 'drone'> & { user?: boolean };

/** The map of the day. No map comes twice within a round. The training ground is for lessons, a day there would be no treat. */
export function dailyFor(maps: readonly MapLike[], date = new Date()): Daily | null {
  const day = dayKey(date), list = maps.filter((m) => !m.user && m.category !== 'training').slice().sort((a, b) => (a.id < b.id ? -1 : 1));
  if (!list.length) return null;
  const n = Math.floor(Date.parse(`${day}T00:00:00Z`) / 864e5), round = Math.floor(n / list.length), r = randomFrom(hash(`round ${round}`));
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  const map = list[n % list.length];
  return { day, map: map.id, drone: map.drone, seed: hash(`daily ${day} ${map.id}`) };
}
/** Days in a row with at least one daily task done, up to today or yesterday. */
export function dailyStreak(done: (day: string) => boolean, date = new Date()): number {
  let n = 0;
  const d = new Date(date);
  if (!done(dayKey(d))) d.setUTCDate(d.getUTCDate() - 1);
  while (done(dayKey(d))) { n++; d.setUTCDate(d.getUTCDate() - 1); }
  return n;
}
