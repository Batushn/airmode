// What the menus list: maps, drones, lessons. The modules that own the data are loaded after the first screen is up, so the start stays light.
import { computed, signal } from '@preact/signals';
import { app } from '../core/app';
import { back, go, route, settings, userDrones, userMaps } from '../core/store';
import { flushStats, track } from '../game/stats';
import { L, t } from '../core/i18n';
import type { DroneConfig, DroneStats, MapDef, MapEntry, SessionRequest } from '../core/types';
import type { Chapter, LessonMeta } from '../game/lessons/types';
import { hud, resetHud } from './hud-state';
import { toast } from './kit';

/** A built-in map, or one of the pilot's own. */
export type MapInfo = MapEntry & { user?: boolean };

export const builtinMaps = signal<MapInfo[]>([]);
export const presets = signal<DroneConfig[]>([]);
export const lessons = signal<LessonMeta[]>([]);
export const chapters = signal<Chapter[]>([]);
export const droneStats = signal<((d: DroneConfig) => DroneStats | null) | null>(null);
export const contentReady = signal(false);

export const infoOf = (m: MapDef, user = false): MapInfo => ({ id: m.id, name: m.name, blurb: m.blurb, category: m.category, scale: m.scale, difficulty: m.difficulty, tags: m.tags, size_m: m.terrain?.size ?? m.bounds.radius * 2, drone: m.drone, courses: user ? m.courses.filter((c) => c.gates.length > 0) : m.courses, user, load: async () => m });
export const allMaps = computed<MapInfo[]>(() => [...builtinMaps.value, ...userMaps.value.map((m) => infoOf(m, true))]);
export const mapInfo = (id: string | undefined) => allMaps.value.find((m) => m.id === id);
export const allDrones = computed<DroneConfig[]>(() => [...presets.value, ...userDrones.value]);
export const droneById = (id: string | undefined) => allDrones.value.find((d) => d.id === id);
export const currentDrone = computed<DroneConfig | undefined>(() => droneById(settings.value.drone_id) ?? allDrones.value[0]);

/** Pictures rendered from the maps: 1600x900 and 480x270. */
export const pictures = { url: (id: string, small: boolean) => `${import.meta.env.BASE_URL}assets/maps/${id}${small ? '-s' : ''}.webp` };

// ───────────────────────── last session, for "continue" on the home screen

export interface LastSession { map: string; course?: string; mode: SessionRequest['mode'] }
const LAST = 'airmode.last';
/** With storage blocked even looking at localStorage throws, so nothing may touch it outside of this try. */
function readLast(): LastSession | null { try { return JSON.parse(localStorage.getItem(LAST) ?? 'null') as LastSession | null; } catch { return null; } }
export const lastSession = signal<LastSession | null>(readLast());

let launching = false;
/** Opens the loading screen, starts the session and returns to the menu when that fails. */
/** False when it did not come to a flight, the reason is on the screen then. */
export async function launch(req: Omit<SessionRequest, 'map'> & { map: MapInfo | MapDef }): Promise<boolean> {
  if (launching) return false;
  launching = true;
  // Sent before anything is loaded: a tab that the system closes for lack of memory while the map loads sends nothing after this.
  if (!req.autopilot) { track('map_open', { map: 'load' in req.map && !req.map.user ? req.map.id : 'custom', quality: settings.peek().graphics.quality }); flushStats(); }
  try {
    resetHud();
    const def = 'load' in req.map ? null : req.map;
    hud.loading.value = { req: null, map: def, progress: 0, label: L('Opening the map', 'Harita açılıyor') };
    pendingMap.value = 'load' in req.map ? req.map : infoOf(req.map);
    // From a running flight (next lesson, next course) the way back still leads to the menu.
    if (route.peek().screen === 'game') route.value = { screen: 'game', arg: req.map.id, mode: req.mode }; else go('game', req.map.id, req.mode);
    const map = 'load' in req.map ? await req.map.load() : req.map;
    const full: SessionRequest = { ...req, map };
    hud.loading.value = { req: full, map, progress: .02, label: L('Opening the map', 'Harita açılıyor') };
    const t0 = performance.now();
    await app.start(full);
    if (!req.autopilot) track('map_load', { map: 'load' in req.map && !req.map.user ? map.id : 'custom', seconds: Math.round((performance.now() - t0) / 100) / 10, quality: settings.peek().graphics.quality });
    if (req.autopilot || req.mode === 'editor_test' || req.online) return true; // a demonstration is nothing to continue, a test flight belongs to the designer, one with others to their room
    lastSession.value = { map: map.id, course: req.course, mode: req.mode };
    try { localStorage.setItem(LAST, JSON.stringify(lastSession.value)); } catch { /* private window: forgotten after this visit */ }
    return true;
  } catch (e) {
    console.error('session failed to start', e);
    back();
    const why = e instanceof Error ? e.message : String(e), files = /fetch|network|load failed|dynamically imported|could not load/i.test(why);
    track('map_load_failed', { map: 'load' in req.map && !req.map.user ? req.map.id : 'custom', reason: !navigator.onLine ? 'offline' : files ? 'files' : 'other' });
    toast(!navigator.onLine ? t(L('There is no connection and this map was never opened here. Maps you have flown before also work offline.', 'Bağlantı yok ve bu harita burada hiç açılmadı. Daha önce uçtuğun haritalar internetsiz de çalışır.'))
      : files ? t(L('Some files of this map did not arrive. Check the connection and try again, or load the page again.', 'Bu haritanın bazı dosyaları inmedi. Bağlantıyı kontrol edip tekrar dene ya da sayfayı yenile.'))
      : t(L('The map could not be loaded: {why}', 'Harita yüklenemedi: {why}'), { why }), { kind: 'error', time: 9000 });
    return false;
  } finally { hud.loading.value = null; launching = false; }
}
/** The map on the loading screen before its definition has arrived. */
export const pendingMap = signal<MapInfo | null>(null);

// ───────────────────────── sources

/** Filled by the modules that own the data; a dev page may pass its own set. */
export interface ContentSource {
  maps(): Promise<MapInfo[]>;
  drones(): Promise<{ presets: DroneConfig[]; stats: (d: DroneConfig) => DroneStats | null }>;
  lessons(): Promise<{ lessons: LessonMeta[]; chapters: Chapter[] }>;
}
export async function loadContent(src: ContentSource): Promise<void> {
  const part = async <T>(name: string, p: Promise<T>, use: (v: T) => void) => { try { use(await p); } catch (e) { console.error(`${name} failed to load`, e); } };
  await Promise.all([
    part('maps', src.maps(), (m) => { builtinMaps.value = m; }),
    part('drones', src.drones(), (d) => { presets.value = d.presets; droneStats.value = d.stats; }),
    part('lessons', src.lessons(), (l) => { lessons.value = l.lessons; chapters.value = [...l.chapters].sort((a, b) => a.order - b.order); }),
  ]);
  contentReady.value = true;
}
