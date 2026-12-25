// Saved maps, their last 20 versions, their pictures, and what the designer remembers between visits.
import { deflateSync, strFromU8, strToU8 } from 'fflate';
import { db } from '../core/db';
import { saveMap, userMaps } from '../core/store';
import type { MapDef } from '../core/types';
import { inflateCapped } from './codec';

export const VERSIONS = 20;
export interface MapVersion { at: string; why: 'auto' | 'save' | 'test' | 'restore'; objects: number; gates: number; data: Uint8Array }
const versionsKey = (id: string): string => `map-versions/${id}`;
const thumbKey = (id: string): string => `map-thumb/${id}`;

const pack = (m: MapDef): Uint8Array => deflateSync(strToU8(JSON.stringify(m)), { level: 6 });
export const openVersion = (v: MapVersion): MapDef => JSON.parse(strFromU8(inflateCapped(v.data, 64e6))) as MapDef;
const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

export const loadVersions = async (id: string): Promise<MapVersion[]> => (await db.get<MapVersion[]>('kv', versionsKey(id)).catch(() => undefined)) ?? [];
/** Adds a version unless it equals the newest one. Newest first. */
export async function pushVersion(map: MapDef, why: MapVersion['why']): Promise<MapVersion[]> {
  const old = await loadVersions(map.id);
  const data = pack(map);
  if (old[0] && same(old[0].data, data)) return old;
  const next = [{ at: new Date().toISOString(), why, objects: map.objects.length, gates: map.courses.reduce((n, c) => n + c.gates.length, 0), data }, ...old].slice(0, VERSIONS);
  await db.set('kv', versionsKey(map.id), next);
  return next;
}

/** Saves shortly after the last change, and keeps a version every few minutes. */
export class Autosave {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pending: MapDef | null = null;
  private lastVersion = 0;
  private running: Promise<void> = Promise.resolve();
  constructor(private readonly state: (s: 'saved' | 'saving' | 'dirty' | 'failed') => void, private readonly delay = 1200, private readonly versionEvery = 180_000) {}

  touch(map: MapDef): void {
    this.pending = map;
    this.state('dirty');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.flush(); }, this.delay);
  }
  /** Writes now. `why` forces a version. */
  flush(why?: MapVersion['why'], map: MapDef | null = this.pending): Promise<void> {
    clearTimeout(this.timer);
    this.pending = null;
    if (!map) return this.running;
    return (this.running = this.running.then(async () => {
      this.state('saving');
      try {
        await saveMap(map);
        const now = Date.now();
        if (why || now - this.lastVersion > this.versionEvery) { await pushVersion(map, why ?? 'auto'); this.lastVersion = now; }
        if (!this.pending) this.state('saved');
      } catch (e) {
        console.error('saving the map failed', e);
        this.pending ??= map;
        this.state('failed');
      }
    }));
  }
  dispose(): void { void this.flush(); }
}

export async function saveThumb(id: string, picture: Blob): Promise<void> { await db.set('cache', thumbKey(id), picture); }
export const loadThumb = (id: string): Promise<Blob | undefined> => db.get<Blob>('cache', thumbKey(id)).catch(() => undefined);
export async function forgetMap(id: string): Promise<void> { await Promise.all([db.delete('kv', versionsKey(id)), db.delete('cache', thumbKey(id))]); }
export const isUserMap = (id: string): boolean => userMaps.value.some((m) => m.id === id);

/** Personal settings of the designer. */
export interface EditorPrefs {
  favourites: string[]; recent: string[]; gate: string; grid: number; gridOn: boolean; angle: number; angleOn: boolean; ground: boolean; normal: boolean; pieces: boolean;
  space: 'world' | 'local'; speed: number; showGrid: boolean; showHints: boolean; autoAim: boolean; seenGuide: boolean;
}
export const PREFS: EditorPrefs = {
  favourites: [], recent: [], gate: '', grid: 1, gridOn: false, angle: 15, angleOn: true, ground: true, normal: false, pieces: true,
  space: 'world', speed: 1, showGrid: true, showHints: true, autoAim: true, seenGuide: false,
};
export const loadPrefs = async (): Promise<EditorPrefs> => ({ ...PREFS, ...(await db.get<Partial<EditorPrefs>>('kv', 'editor-prefs').catch(() => undefined)) });
export const savePrefs = (p: EditorPrefs): Promise<unknown> => db.set('kv', 'editor-prefs', p).catch(() => undefined);

export function download(name: string, content: Blob | string, type = 'application/json'): void {
  const url = URL.createObjectURL(typeof content === 'string' ? new Blob([content], { type }) : content);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
/** Name of a map as it may be used for files and for src/maps/community: small letters, digits, dashes. */
export const slugOf = (m: Pick<MapDef, 'name' | 'id'>): string => (m.name.en || m.id).replace(/[ıİ]/g, 'i').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 48).replace(/-+$/, '') || 'map';
export const fileName = (m: MapDef): string => `${slugOf(m)}.airmode.json`;
