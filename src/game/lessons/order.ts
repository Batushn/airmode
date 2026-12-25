// Which lesson comes next. Works on the plain metadata, so the menus can use it without loading the lessons themselves.
import type { LessonMeta } from './types';

export type Progress = Record<string, { stars: number } | undefined>;
type Entry = Pick<LessonMeta, 'id' | 'after'>;
/** done, next (the suggestion), open, or early: possible at any time, but other lessons make it easier. Nothing is ever locked. */
export type LessonState = 'done' | 'next' | 'open' | 'early';

/** Flying a later lesson with two stars counts as proof for everything it builds on. */
export function knownOf(list: readonly Entry[], p: Progress): Set<string> {
  const known = new Set<string>(), after = new Map(list.map((l) => [l.id, l.after]));
  const add = (id: string): void => { if (known.has(id)) return; known.add(id); after.get(id)?.forEach(add); };
  // Proof first: a single star further down must not stop the walk
  for (const l of list) if ((p[l.id]?.stars ?? 0) >= 2) add(l.id);
  for (const l of list) if ((p[l.id]?.stars ?? 0) >= 1) known.add(l.id);
  return known;
}
/** The next lesson worth flying: first one that is neither flown nor proven, whose requirements are met. After that, the ones with missing stars. */
export function nextOf<T extends Entry>(list: readonly T[], p: Progress, after?: string): T | undefined {
  const known = knownOf(list, p), from = after ? list.findIndex((l) => l.id === after) + 1 : 0, order = [...list.slice(from), ...list.slice(0, from)], stars = (l: T): number => p[l.id]?.stars ?? 0;
  return order.find((l) => !known.has(l.id) && l.after.every((a) => known.has(a))) ?? order.find((l) => !known.has(l.id)) ?? order.filter((l) => stars(l) < 3).sort((a, b) => stars(a) - stars(b))[0];
}
export function statesOf(list: readonly Entry[], p: Progress): Record<string, LessonState> {
  const known = knownOf(list, p), next = nextOf(list, p)?.id, out: Record<string, LessonState> = {};
  for (const l of list) out[l.id] = (p[l.id]?.stars ?? 0) > 0 ? 'done' : l.id === next ? 'next' : l.after.every((a) => known.has(a)) ? 'open' : 'early';
  return out;
}
export type Experience = 'new' | 'angle' | 'acro' | 'expert';
/** Where to start for a pilot who already flies. Blocks nothing. */
export const startingPoint = (e: Experience): string => ({ new: 'first-arm', angle: 'hover-acro', acro: 'coordinated-turn', expert: 'power-loop' })[e];
