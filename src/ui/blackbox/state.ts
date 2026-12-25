// Open logs, what is selected, and the results of the worker as signals.
import { signal, type Signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { app } from '../../core/app';
import { db } from '../../core/db';
import { L as T, t } from '../../core/i18n';
import { applyChanges, type Change } from '../../core/analysis/advice';
import { duration, fromSim, type Axis, type Channel, type FlightLog, type Marker } from '../../core/analysis/log';
import { flightBefore, MIN_FLIGHT_S, piecesOf, type Piece } from '../../core/analysis/markers';
import type { Report } from '../../core/analysis/report';
import { deleteDrone, saveDrone, setSetting, userDrones } from '../../core/store';
import type { DroneConfig } from '../../core/types';
import { L, LOG_STRIDE } from '../../sim/gen';
import { toast } from '../kit';
import { currentDrone, droneById } from '../content';
import { JobError, job } from './jobs';

export interface Entry {
  log: FlightLog;
  /** Markers of the log plus those found in the signals */
  markers: Marker[];
  created: string;
  /** Drone the log was flown with, null for real quads */
  drone: DroneConfig | null;
  saved: boolean;
}
export interface SavedInfo { id: string; name: string; created: string; seconds: number; source: FlightLog['source']; drone: DroneConfig | null }

export type Tab = 'traces' | 'frequency' | 'step' | 'tuning' | 'real';
export const tab = signal<Tab>('traces');
export const entries = signal<Entry[]>([]);
export const savedLogs = signal<SavedInfo[]>([]);
export const aId = signal<string | null>(null);
export const bId = signal<string | null>(null);
export const axis = signal<Axis>(0);
/** Visible window of the traces and the part every estimate is made from, in seconds of log A. */
export const view = signal<[number, number]>([0, 1]);
export const part = signal<[number, number]>([0, 1]);
export const cursor = signal<number | null>(null);
export const hiddenTraces = signal<ReadonlySet<string>>(new Set(['gyro.raw', 'battery.ibat']));
export const extraPanes = signal<ReadonlySet<string>>(new Set());
export const busy = signal<{ label: string; progress?: number } | null>(null);

export const entry = (id: string | null): Entry | null => entries.value.find((e) => e.log.id === id) ?? null;

export function select(id: string): void {
  const e = entries.peek().find((x) => x.log.id === id);
  if (!e) return;
  aId.value = id;
  if (bId.peek() === id) bId.value = null;
  const d = duration(e.log);
  view.value = [0, d];
  part.value = [0, d];
  cursor.value = null;
}

export const fail = (e: unknown): void => {
  console.error('blackbox', e);
  toast(e instanceof JobError && e.text ? e.text : t(T('That did not work: {why}', 'Olmadı: {why}'), { why: e instanceof Error ? e.message : String(e) }), { kind: 'error', time: 9000 });
};

export function addLog(log: FlightLog, markers: Marker[], drone: DroneConfig | null, saved = false, created = new Date().toISOString()): Entry {
  const e: Entry = { log, markers, drone, saved, created };
  // Unsaved logs of earlier visits make room: a minute of flight is 15 MB.
  const loose = entries.peek().filter((x) => !x.saved);
  const drop = new Set(loose.slice(0, Math.max(0, loose.length - 3)).filter((x) => x.log.id !== aId.peek() && x.log.id !== bId.peek()).map((x) => x.log.id));
  for (const id of drop) void job('drop', { id });
  entries.value = [...entries.peek().filter((x) => !drop.has(x.log.id)), e];
  return e;
}

const KEEP_S = 8;
/**
 * Copies the blackbox of the running simulator, and the flight before the last respawn. A flight in which the drone was retuned comes as
 * two logs, before and after. Returns the one to look at: the newest, unless it has only just begun. Null when nothing was flown.
 */
export async function capture(seconds = 60): Promise<Entry | null> {
  if (!app?.sim) return null;
  const before = flightBefore();
  const old = before && (await take(before.records, before.markers, t(T('Flight before the reset', 'Sıfırlamadan önceki uçuş')), before.drone, before.ended));
  const [last, prev] = piecesOf(app.sim.blackbox(seconds)).filter((p) => p.flown >= 0.2).slice(-2).reverse();
  if (!last) return old;
  const copy = (p: Piece, name: string): Promise<Entry> => take(p.records, p.markers, name, p.drone);
  const older = prev && prev.flown >= MIN_FLIGHT_S ? await copy(prev, t(T('Flight before the change', 'Değişiklikten önceki uçuş'))) : null;
  const newest = t(T('Last flight', 'Son uçuş')), now = await copy(last, newest);
  // What was the last flight on an earlier visit is not the last one any more.
  for (const e of entries.peek()) if (e !== now && !e.saved && e.log.name === newest) rename(e, t(T('Earlier flight', 'Daha önceki uçuş')));
  if (older) return last.flown < MIN_FLIGHT_S ? older : now;
  return old && last.flown < KEEP_S && duration(old.log) > duration(now.log) ? old : now;
}
function rename(e: Entry, name: string): Entry {
  const next = { ...e, log: { ...e.log, name } };
  entries.value = entries.peek().map((x) => (x === e ? next : x));
  return next;
}
async function take(records: Float32Array, marks: Marker[], name: string, drone: DroneConfig | null, created?: string): Promise<Entry> {
  // The same flight seen again by another visit is not a new log.
  const end = [0, L.gyro_raw_roll, L.vbat].map((c) => records[records.length - LOG_STRIDE + c]).join('/');
  const same = entries.peek().find((e) => e.log.meta.headers.sim_end === end);
  if (same) return same.saved || same.log.name === name ? same : rename(same, name);
  const log = fromSim(records, name, marks);
  log.meta.headers.sim_end = end;
  return addLog(log, await job('put', { log }), drone ?? currentDrone.peek() ?? null, false, created);
}

export async function importFiles(files: File[]): Promise<void> {
  const head = files.find((f) => /headers?\.csv$/i.test(f.name));
  const main = files.filter((f) => f !== head);
  if (!main.length && head) main.push(head);
  for (const f of main) {
    if (/\.(bbl|bfl|txt)$/i.test(f.name)) {
      toast(T('That is a raw blackbox file. Run "blackbox_decode {f}" first and open the CSV it writes.'.replace('{f}', f.name), 'Bu ham bir blackbox dosyası. Önce "blackbox_decode {f}" çalıştır, sonra yazdığı CSV dosyasını aç.'.replace('{f}', f.name)), { kind: 'warn', time: 9000 });
      continue;
    }
    busy.value = { label: t(T('Reading {f}', '{f} okunuyor'), { f: f.name }) };
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const { log, markers } = await job('csv', { bytes, name: f.name.replace(/\.csv$/i, ''), headers: head && head !== f ? await head.text() : undefined }, { transfer: [bytes.buffer as ArrayBuffer] });
      addLog(log, markers, null);
      const before = aId.peek();
      select(log.id);
      const old = entries.peek().find((e) => e.log.id === before);
      if (old && old.log.source !== log.source) bId.value = before;
    } catch (e) { fail(e); }
    busy.value = null;
  }
}

const download = (blob: Blob, name: string): void => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
};
export async function exportCsv(e: Entry): Promise<void> {
  busy.value = { label: t(T('Writing the CSV', 'CSV yazılıyor')) };
  try { download(await job('export', { id: e.log.id }), `airmode-${e.log.name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.01.csv`); } catch (x) { fail(x); }
  busy.value = null;
}

// ───────────────────────── saved logs: 16 bit per sample, one record per log

const KEY = (id: string): string => `blackbox/${id}`;
const INDEX = 'blackbox-index';
const MAX_SAVED = 8;
interface Packed { log: Omit<FlightLog, 'ch'>; ch: Record<string, { lo: number; step: number; q: Uint16Array }> }

const pack = ({ ch, ...log }: FlightLog): Packed => ({
  log,
  ch: Object.fromEntries(Object.entries(ch).map(([k, x]) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < x.length; i++) { if (x[i] < lo) lo = x[i]; if (x[i] > hi) hi = x[i]; }
    const step = (hi - lo) / 65535 || 1;
    const q = new Uint16Array(x.length);
    for (let i = 0; i < x.length; i++) q[i] = Math.round((x[i] - lo) / step);
    return [k, { lo, step, q }];
  })),
});
const unpack = (p: Packed): FlightLog => ({ ...p.log, ch: Object.fromEntries(Object.entries(p.ch).map(([k, c]) => { const x = new Float32Array(c.q.length); for (let i = 0; i < x.length; i++) x[i] = c.lo + c.q[i] * c.step; return [k, x]; })) as FlightLog['ch'] });

export async function loadIndex(): Promise<void> { savedLogs.value = (await db.get<SavedInfo[]>('kv', INDEX).catch(() => undefined)) ?? []; }
export async function saveLog(e: Entry, name: string): Promise<void> {
  const log = { ...e.log, name };
  try {
    await db.set('cache', KEY(log.id), pack(log));
    let index = [{ id: log.id, name, created: e.created, seconds: duration(log), source: log.source, drone: e.drone }, ...savedLogs.peek().filter((x) => x.id !== log.id)];
    for (const x of index.slice(MAX_SAVED)) await db.delete('cache', KEY(x.id));
    index = index.slice(0, MAX_SAVED);
    await db.set('kv', INDEX, index);
    savedLogs.value = index;
    entries.value = entries.peek().map((x) => (x.log.id === log.id ? { ...x, log, saved: true } : x));
    toast(T('Log saved', 'Log kaydedildi'), { kind: 'ok' });
  } catch (x) { fail(x); }
}
export async function deleteLog(id: string): Promise<void> {
  await db.delete('cache', KEY(id));
  savedLogs.value = savedLogs.peek().filter((x) => x.id !== id);
  await db.set('kv', INDEX, savedLogs.value);
  if (bId.peek() === id) bId.value = null;
  if (aId.peek() !== id) { entries.value = entries.peek().filter((x) => x.log.id !== id); void job('drop', { id }); }
}
/** Brings a saved log back into memory. */
export async function openLog(id: string): Promise<Entry | null> {
  const open = entries.peek().find((e) => e.log.id === id);
  if (open) return open;
  const info = savedLogs.peek().find((x) => x.id === id);
  const p = info && (await db.get<Packed>('cache', KEY(id)));
  if (!info || !p) return null;
  const log = unpack(p);
  return addLog(log, await job('put', { log }), info.drone, true, info.created);
}

// ───────────────────────── results

/** Result of a worker job that belongs to the current selection. The previous one stays visible, greyed, until the new one is there. */
export function useJob<R>(key: string | null, run: () => Promise<R>, delay = 120): { data: R | null; stale: boolean } {
  const [state, set] = useState<{ key: string; data: R } | null>(null);
  useEffect(() => {
    if (key === null || state?.key === key) return;
    let alive = true;
    const timer = setTimeout(() => { run().then((data) => { if (alive) set({ key, data }); }, (e) => { if (alive) fail(e); }); }, state ? delay : 0);
    return () => { alive = false; clearTimeout(timer); };
  }, [key]);
  return { data: key === null ? null : state?.data ?? null, stale: state?.key !== key };
}

const reports = new Map<string, Promise<Report>>();
export function report(e: Entry, [t0, t1]: [number, number]): Promise<Report> {
  const key = `${e.log.id}/${t0.toFixed(2)}/${t1.toFixed(2)}`;
  let r = reports.get(key);
  if (!r) {
    reports.set(key, (r = job('report', { id: e.log.id, t0, t1 })));
    r.catch(() => reports.delete(key));
    if (reports.size > 24) reports.delete(reports.keys().next().value as string);
  }
  return r;
}
export const wholeOf = (e: Entry): [number, number] => [0, duration(e.log)];
/** Report of A over the chosen part and of B over all of it. */
export const useReport = (e: Entry | null, range: [number, number] | null): { data: Report | null; stale: boolean } =>
  useJob(e && range ? `${e.log.id}/${range[0].toFixed(2)}/${range[1].toFixed(2)}` : null, () => report(e!, range!));

export interface Match { /** seconds to add to the time of B */ offset: number; /** both logs show the same stick movements */ same: boolean }
export const useAlign = (a: Entry | null, b: Entry | null): Match | null =>
  // Below 0.6 two flights lie on top of each other only by chance.
  useJob<Match>(a && b ? `${a.log.id}/${b.log.id}` : null, () => job('align', { a: a!.log.id, b: b!.log.id }).then(({ offset, r }) => ({ offset, same: r > 0.6 }))).data;

// ───────────────────────── tuning

/** Log id -> drone its changes went to. A preset gets a copy with the first change, the next one has to land in the same copy. */
const targets: Signal<Readonly<Record<string, string>>> = signal({});
/** The drone that a change would go to: the latest version of the one in the log, otherwise the one in the hangar. */
export const targetDrone = (e: Entry | null): DroneConfig | null => (e && droneById(targets.value[e.log.id])) ?? droneById(e?.drone?.id) ?? currentDrone.value ?? e?.drone ?? null;

export async function applyToDrone(e: Entry, d: DroneConfig, changes: Change[], what: string): Promise<DroneConfig | null> {
  const next = applyChanges(d, changes, () => `drone-${Date.now().toString(36)}`, t(T('tuned', 'ayarlı')));
  const put = async (x: DroneConfig): Promise<void> => {
    if (!x.preset) await saveDrone(x);
    setSetting('drone_id', x.id);
    targets.value = { ...targets.peek(), [e.log.id]: x.id };
    app?.applyDrone?.(x);
  };
  const isNew = !userDrones.peek().some((x) => x.id === next.id);
  try { await put(next); } catch (x) { fail(x); return null; }
  toast(isNew ? t(T('{what}: saved as {name}', '{what}: {name} olarak kaydedildi'), { what, name: next.name }) : t(T('{what}: applied to {name}', '{what}: {name} drone’una uygulandı'), { what, name: next.name }), {
    kind: 'ok', time: 8000, action: { label: T('Undo', 'Geri al'), run: () => { void put(d).then(() => (isNew ? deleteDrone(next.id) : undefined), fail); } },
  });
  return next;
}

export const hasChannel = (e: Entry | null, c: Channel): boolean => !!e?.log.ch[c];
