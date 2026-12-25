// Export, import and reset of everything the browser stores. Recordings stay out of the backup file: they are large and can be exported one by one.
import { db } from '../../core/db';
import { defaultSettings } from '../../core/defaults';
import { bestTimes, progress, saveDrone, saveMap, settings, userDrones, userMaps } from '../../core/store';
import type { BestTime, DroneConfig, MapDef, Settings } from '../../core/types';
import { guessGpu } from './gpu';

interface Backup { app: 'airmode'; version: 1; date: string; settings: Settings; drones: DroneConfig[]; maps: MapDef[]; times: BestTime[]; progress: typeof progress.value }

export function download(name: string, data: Blob | string): void {
  const url = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type: 'application/json' }) : data);
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export async function exportAll(): Promise<void> {
  const b: Backup = { app: 'airmode', version: 1, date: new Date().toISOString(), settings: settings.value, drones: userDrones.value, maps: userMaps.value, times: bestTimes.value, progress: progress.value };
  download(`airmode-${b.date.slice(0, 10)}.json`, JSON.stringify(b));
}
/** Merges a backup into what is there: newer or better entries win. */
export async function importAll(text: string): Promise<{ drones: number; maps: number; times: number }> {
  const b = JSON.parse(text) as Partial<Backup>;
  if (b.app !== 'airmode' || !Array.isArray(b.drones) || !Array.isArray(b.maps)) throw new Error('unknown file');
  // Read like a shared drone, piece by piece: a gap in the file would stop the garage on every visit
  const { sanitize } = await import('../garage/lib/share');
  let drones = 0;
  for (const d of b.drones) if (typeof d?.id === 'string' && d.parts) { try { await saveDrone({ ...sanitize(d).drone, id: d.id }); drones++; } catch { /* nothing in it that is a drone */ } }
  // A damaged map would stop the lists that show it, on every visit
  const { readMap } = await import('../../world/validate');
  let maps = 0;
  for (const m of b.maps) { const map = typeof m?.id === 'string' && Array.isArray(m.objects) ? readMap(m)?.map : undefined; if (map) { await saveMap(map); maps++; } }
  const times = [...bestTimes.value];
  for (const n of b.times ?? []) {
    if (typeof n?.time !== 'number') continue;
    const i = times.findIndex((x) => x.map === n.map && x.course === n.course && x.drone === n.drone);
    if (i < 0) times.push(n); else if (n.time < times[i]!.time) times[i] = n; else continue;
    await db.set('times', `${n.map}/${n.course}/${n.drone}`, n);
  }
  bestTimes.value = times;
  const merged = { ...progress.value };
  for (const [k, v] of Object.entries(b.progress ?? {})) { const o = merged[k]; merged[k] = o ? { stars: Math.max(o.stars, v.stars), score: Math.max(o.score, v.score), date: v.date > o.date ? v.date : o.date } : v; }
  progress.value = merged;
  await db.set('kv', 'progress', merged);
  if (b.settings?.version === 1) { const d = defaultSettings(); settings.value = { ...d, ...b.settings, graphics: settings.value.graphics, seen_intro: true }; }
  return { drones, maps, times: b.times?.length ?? 0 };
}
export function resetSettings(): void {
  const d = defaultSettings(guessGpu().quality);
  settings.value = { ...d, language: settings.value.language, pilot_name: settings.value.pilot_name, drone_id: settings.value.drone_id, seen_intro: true };
}
export async function resetAll(): Promise<void> {
  for (const store of ['kv', 'drones', 'maps', 'recordings', 'times', 'progress'] as const) for (const k of await db.keys(store)) await db.delete(store, String(k));
  try { localStorage.removeItem('airmode.last'); } catch { /* storage blocked: nothing was stored either */ }
  const language = settings.value.language;
  settings.value = { ...defaultSettings(guessGpu().quality), language };
  userDrones.value = []; userMaps.value = []; bestTimes.value = []; progress.value = {};
}
export async function storageUse(): Promise<{ replays: number; bytes: number }> {
  const [keys, est] = await Promise.all([db.keys('recordings').catch(() => []), navigator.storage?.estimate?.().catch(() => undefined)]);
  return { replays: keys.length, bytes: est?.usage ?? 0 };
}
