// Application state shared by the UI and the game. Persistent parts live in IndexedDB.
import { effect, signal, computed } from '@preact/signals';
import { bus } from './events';
import { db } from './db';
import { defaultSettings } from './defaults';
import { detectLanguage, isLang, lang, loadLanguage } from './i18n';
import type { BestTime, DroneConfig, GameMode, MapDef, Settings } from './types';

export type Screen = 'home' | 'maps' | 'race' | 'online' | 'train' | 'garage' | 'tune' | 'designer' | 'replays' | 'blackbox' | 'settings' | 'credits' | 'game';
export interface Route { screen: Screen; /** e.g. settings tab, map id, lesson id */ arg?: string; mode?: GameMode }

export const settings = signal<Settings>(defaultSettings());
export const route = signal<Route>({ screen: 'home' });
/** User drones. Presets come from src/drone. */
export const userDrones = signal<DroneConfig[]>([]);
export const userMaps = signal<MapDef[]>([]);
export const bestTimes = signal<BestTime[]>([]);
/** lesson or challenge id -> stars and best score */
export const progress = signal<Record<string, { stars: number; score: number; date: string }>>({});
export const booted = signal(false);
export const paused = signal(false);
export const units = computed(() => settings.value.osd.units);

const history: Route[] = [];
export function go(screen: Screen, arg?: string, mode?: GameMode): void {
  history.push(route.value);
  if (history.length > 50) history.shift();
  route.value = { screen, arg, mode };
}
export function back(): void { route.value = history.pop() ?? { screen: 'home' }; }

/** Immutable update of one settings section. */
export function setSetting<K extends keyof Settings>(section: K, patch: Settings[K] extends object ? Partial<Settings[K]> : Settings[K]): void {
  const cur = settings.value[section];
  settings.value = { ...settings.value, [section]: typeof cur === 'object' && cur !== null ? { ...cur, ...(patch as object) } : patch };
}

function merge<T>(base: T, over: unknown): T {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return (over ?? base) as T;
  if (typeof over !== 'object' || over === null) return base;
  const out: Record<string, unknown> = { ...(base as object) };
  for (const [k, v] of Object.entries(over)) out[k] = k in out ? merge(out[k], v) : v;
  return out as T;
}

/** Says whether this browser had settings already: on the very first visit the caller picks the graphics preset. */
export async function loadStore(): Promise<boolean> {
  const [s, drones, maps, times, prog] = await Promise.all([
    db.get<Settings>('kv', 'settings'), db.all<DroneConfig>('drones'), db.all<MapDef>('maps'), db.all<BestTime>('times'), db.get<Record<string, never>>('kv', 'progress'),
  ]).catch(() => [undefined, [], [], [], undefined] as const);
  if (s) {
    const v = merge(defaultSettings(s.graphics?.quality), s), own = s.controls?.keyboard;
    if (!isLang(v.language)) v.language = detectLanguage();
    // A key that was given away must not come back from the default map; only commands the saved map does not know get their key.
    const known = new Set(Object.values(own ?? {}));
    const fresh = Object.entries(defaultSettings().controls.keyboard).filter(([k, cmd]) => !known.has(cmd) && !(own && k in own));
    settings.value = own ? { ...v, controls: { ...v.controls, keyboard: { ...Object.fromEntries(fresh), ...own } } } : v;
  }
  // A drone without its parts list can neither be shown nor flown.
  userDrones.value = drones.filter((d) => typeof d?.id === 'string' && Array.isArray(d.parts?.extras));
  userMaps.value = [...maps];
  bestTimes.value = [...times];
  progress.value = prog ?? {};
  lang.value = settings.value.language;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let first = true;
  effect(() => {
    const v = settings.value;
    lang.value = v.language;
    if (typeof document !== 'undefined') document.documentElement.lang = v.language;
    if (first) { first = false; return; }
    clearTimeout(timer);
    timer = setTimeout(() => { keep(db.set('kv', 'settings', v)); }, 250);
    bus.emit('settings', v);
  });
  // The first screen in the chosen language, not English for a moment.
  await loadLanguage(settings.value.language);
  booted.value = true;
  return !!s;
}

/** A full or closed storage costs the memory of this visit, never the flight. */
const keep = (p: Promise<unknown>): Promise<unknown> => p.catch((e: unknown) => { console.warn('the browser did not store this', e); });
export async function saveDrone(d: DroneConfig): Promise<void> {
  // A drone keeps its place in the lists while it is being worked on.
  const old = userDrones.value;
  userDrones.value = old.some((x) => x.id === d.id) ? old.map((x) => (x.id === d.id ? d : x)) : [...old, d];
  await db.set('drones', d.id, d);
}
export async function deleteDrone(id: string): Promise<void> { userDrones.value = userDrones.value.filter((x) => x.id !== id); await db.delete('drones', id); }
export async function saveMap(m: MapDef): Promise<void> { userMaps.value = [...userMaps.value.filter((x) => x.id !== m.id), m]; await db.set('maps', m.id, m); }
export async function deleteMap(id: string): Promise<void> { userMaps.value = userMaps.value.filter((x) => x.id !== id); await db.delete('maps', id); }

/** Keeps the best time per map + course (+ drone). Returns true for a new record. */
export async function submitTime(t: BestTime): Promise<boolean> {
  const key = `${t.map}/${t.course}/${t.drone}`;
  const old = bestTimes.value.find((x) => `${x.map}/${x.course}/${x.drone}` === key);
  if (old && old.time <= t.time) return false;
  bestTimes.value = [...bestTimes.value.filter((x) => x !== old), t];
  await keep(db.set('times', key, t));
  return true;
}
export function bestFor(map: string, course: string): BestTime | undefined {
  return bestTimes.value.filter((x) => x.map === map && x.course === course).sort((a, b) => a.time - b.time)[0];
}
export async function setProgress(id: string, stars: number, score: number): Promise<void> {
  const old = progress.value[id];
  if (old && old.stars >= stars && old.score >= score) return;
  progress.value = { ...progress.value, [id]: { stars: Math.max(stars, old?.stars ?? 0), score: Math.max(score, old?.score ?? 0), date: new Date().toISOString() } };
  await keep(db.set('kv', 'progress', progress.value));
}
