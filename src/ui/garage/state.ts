// The drone on the bench: one draft for garage, tuning screen and pause menu, with undo, automatic saving and the comparison to how it was.
import { batch, computed, signal } from '@preact/signals';
import { app } from '../../core/app';
import { L, t } from '../../core/i18n';
import { deleteDrone, saveDrone, setSetting, settings, userDrones } from '../../core/store';
import type { DroneConfig, DroneStats, L10n, TuneParams, TuneSliders } from '../../core/types';
import { checkCompatibility, priceOf, toSimParams } from '../../drone';
import type { BenchPoint, Performance } from '../../sim/api';
import { P, PARAM_DEFS, type ParamKey } from '../../sim/gen';
import { simTools } from '../../sim/tools';
import { allDrones, droneById } from '../content';
import { toast } from '../kit';
import { keyOf } from './bench/client';
import type { Issue } from './lib/fix';

// ───────────────────────── draft

export const draft = signal<DroneConfig | null>(null);
/** The drone as it was when it was opened, the usual thing to compare with. */
export const opened = signal<DroneConfig | null>(null);
/** The build before the last change that touched the numbers. */
export const previous = signal<DroneConfig | null>(null);
interface Step { cfg: DroneConfig; key?: string; at: number }
const undoStack = signal<Step[]>([]), redoStack = signal<Step[]>([]);
export const canUndo = computed(() => undoStack.value.length > 0), canRedo = computed(() => redoStack.value.length > 0);

/** Same drone again keeps the undo history: garage and tuning are two views of one bench. */
export function open(id?: string): DroneConfig | null {
  const d = droneById(id) ?? (id ? undefined : droneById(draft.peek()?.id)) ?? droneById(settings.peek().drone_id) ?? allDrones.peek()[0] ?? null;
  // The blackbox may have tuned the stored drone meanwhile, then the draft is out of date.
  if (d && draft.peek()?.id === d.id && (unsaved || draft.peek() === d)) return draft.peek();
  flush();
  batch(() => { draft.value = d; opened.value = d; previous.value = null; undoStack.value = []; redoStack.value = []; });
  return d;
}

/** "Vanta 5 (2)": many names end in a number of their own, and a copy of a copy counts on. */
const uniqueName = (want: string) => {
  const taken = new Set(allDrones.peek().map((d) => d.name)), base = want.replace(/ \(\d+\)$/, '').slice(0, 27);
  let n = want.slice(0, 32);
  for (let i = 2; taken.has(n); i++) n = `${base} (${i})`;
  return n;
};
let ids = 0;
const newId = () => `own-${Date.now().toString(36)}${(ids++).toString(36)}`;
/** A copy that belongs to the pilot. */
export function copyOf(d: DroneConfig, name?: string): DroneConfig { const { preset: _p, blurb: _b, ...rest } = d; return { ...structuredClone(rest), id: newId(), name: uniqueName(name ?? (d.preset ? t(L('My {n}', 'Benim {n}'), { n: d.name }) : d.name)) }; }

let saveTimer: ReturnType<typeof setTimeout> | undefined, unsaved: DroneConfig | null = null;
/** Writes a waiting change now. Called when a screen closes. */
export function flush(): void { clearTimeout(saveTimer); if (unsaved) { const d = unsaved; unsaved = null; void saveDrone(d).catch((e) => { console.error('drone could not be saved', e); toast(L('Your browser did not store the drone. Export it to keep it.', 'Tarayıcı drone’u kaydetmedi. Kaybetmemek için dışa aktar.'), { kind: 'error' }); }); } }
function save(d: DroneConfig): void { unsaved = d; clearTimeout(saveTimer); saveTimer = setTimeout(flush, 350); }
if (typeof window !== 'undefined') window.addEventListener('pagehide', flush);

const physical = (d: DroneConfig) => JSON.stringify([d.parts, d.battery_mount, d.battery_offset_mm, d.props_out, d.overrides]);
/** The one way to change the drone. Changes with the same `key` in quick succession are one undo step, so a drag is one step. A factory drone turns into a copy first. */
export function edit(fn: (d: DroneConfig) => DroneConfig, key?: string): void {
  let d = draft.peek();
  if (!d) return;
  if (d.preset) {
    const from = d;
    d = copyOf(d);
    const own = d;
    batch(() => {
      if (settings.peek().drone_id === from.id) setSetting('drone_id', own.id);
      draft.value = own; opened.value = { ...from, id: own.id, name: own.name }; undoStack.value = [];
    });
    userDrones.value = [...userDrones.peek(), own];
    toast(L(`Factory drones stay as they are. You are working on your own copy, ${own.name}.`, `Fabrika drone’ları değişmez. Kendi kopyan üzerinde çalışıyorsun: ${own.name}.`), { icon: 'copy', time: 5000 });
  }
  const next = fn(d);
  if (next === d) return;
  const now = Date.now(), stack = undoStack.peek(), last = stack[stack.length - 1], same = key !== undefined && last?.key === key && now - last.at < 1200;
  batch(() => {
    if (!same && physical(next) !== physical(d)) previous.value = d;
    undoStack.value = same ? [...stack.slice(0, -1), { ...last, at: now }] : [...stack.slice(-99), { cfg: d, key, at: now }];
    redoStack.value = [];
    draft.value = next;
  });
  save(next); applySoon(next);
}
function travel(from: typeof undoStack, to: typeof undoStack): void {
  const s = from.peek(), step = s[s.length - 1], d = draft.peek();
  if (!step || !d) return;
  batch(() => { from.value = s.slice(0, -1); to.value = [...to.peek(), { cfg: d, at: 0 }]; if (physical(step.cfg) !== physical(d)) previous.value = d; draft.value = step.cfg; });
  save(step.cfg); applySoon(step.cfg);
}
export const undo = () => travel(undoStack, redoStack);
export const redo = () => travel(redoStack, undoStack);
/** Back to how it was when it was opened, as one step that can be undone. */
export function revert(): void { const o = opened.peek(); if (o) edit((d) => ({ ...o, id: d.id, name: d.name, preset: undefined })); }

let applyTimer: ReturnType<typeof setTimeout> | undefined;
/** Only means something while a flight is paused: the drone in the air gets the change at once. */
export const live = signal(false);
function applySoon(d: DroneConfig): void { if (!live.peek()) return; clearTimeout(applyTimer); applyTimer = setTimeout(() => app.applyDrone(d), 60); }

// ───────────────────────── tune

export const valueIn = (d: DroneConfig, k: ParamKey): number => d.tune[k] ?? hardwareDefault(d, k);
const RX = new Set<ParamKey>(['rx.rate_hz', 'rx.latency_ms', 'rx.jitter_ms', 'fc.looptime_khz', 'fc.pid_denom']);
const rxCache = new WeakMap<DroneConfig['parts'], Float32Array>();
/** The value without a tune: the Betaflight default, for link and loop rate what the fitted boards bring. */
export function hardwareDefault(d: DroneConfig, k: ParamKey): number {
  if (!RX.has(k)) return PARAM_DEFS[P[k]].def;
  let p = rxCache.get(d.parts);
  if (!p) { try { p = toSimParams({ ...d, tune: {}, overrides: undefined }); } catch { return PARAM_DEFS[P[k]].def; } rxCache.set(d.parts, p); }
  return p[P[k]];
}
/** Changes some values, `null` returns one to its default. */
export function setTune(patch: Partial<Record<ParamKey, number | null>>, o: { key?: string; sliders?: TuneSliders } = {}): void {
  edit((d) => {
    const tune: TuneParams = { ...d.tune };
    let changed = o.sliders !== undefined;
    for (const [k, v] of Object.entries(patch) as [ParamKey, number | null][]) { if ((tune[k] ?? null) !== v) changed = true; if (v === null) delete tune[k]; else tune[k] = v; }
    return changed ? { ...d, tune, ...(o.sliders ? { sliders: o.sliders } : {}) } : d;
  }, o.key);
}
/** Parameters whose value differs from the drone as it was opened. */
export const changedKeys = computed<ReadonlySet<ParamKey>>(() => {
  const a = draft.value, b = opened.value, out = new Set<ParamKey>();
  if (a && b && a !== b) for (const k of new Set([...Object.keys(a.tune), ...Object.keys(b.tune)]) as Set<ParamKey>) if (Math.abs(valueIn(a, k) - valueIn(b, k)) > 1e-6) out.add(k);
  return out;
});

// ───────────────────────── numbers from the simulator

/** The physical half of the parameters: without gains, rates, radio, weather and gameplay options. */
function bodyKey(p: Float32Array): string { return keyOf(p.slice(P['veh.mass'], P['env.rho'])); }
const perf = signal<ReadonlyMap<string, Performance>>(new Map());
const pending = new Set<string>();
export const paramsOf = (d: DroneConfig): Float32Array | null => { try { return toSimParams(d); } catch { return null; } };
/** Flight numbers of a drone. Null until the simulator has flown it, asking starts that. */
export function performanceOf(d: DroneConfig | null): Performance | null {
  const p = d && paramsOf(d);
  if (!p) return null;
  const key = bodyKey(p), hit = perf.value.get(key);
  if (hit) return hit;
  if (!pending.has(key)) {
    pending.add(key);
    simTools().performance(p).then((r) => { const m = new Map(perf.peek()); m.set(key, r); if (m.size > 300) m.delete(m.keys().next().value!); perf.value = m; }, (e) => console.error('performance failed', e)).finally(() => pending.delete(key));
  }
  return null;
}
export type Stats = Omit<DroneStats, 'issues'>;
export function statsOf(d: DroneConfig | null): Stats | null {
  const r = performanceOf(d);
  if (!r || !d) return null;
  const { max_speed_ms, ...rest } = r;
  return { ...rest, max_speed_kmh: max_speed_ms * 3.6, price_usd: priceOf(d) };
}
export function issuesOf(d: DroneConfig | null): Issue[] { try { return d ? checkCompatibility(d) : []; } catch { return [{ level: 'error', text: L('This build has a part that does not exist.', 'Bu setupta var olmayan bir parça var.') }]; } }

const curves = signal<ReadonlyMap<string, BenchPoint[]>>(new Map());
export const THROTTLES = Array.from({ length: 21 }, (_, i) => i / 20);
/** Thrust stand curve of one motor while all four pull on the pack. */
export function curveOf(d: DroneConfig | null): BenchPoint[] | null {
  const p = d && paramsOf(d);
  if (!p) return null;
  const key = bodyKey(p), hit = curves.value.get(key);
  if (hit) return hit;
  if (!pending.has(`c${key}`)) {
    pending.add(`c${key}`);
    simTools().bench(p, THROTTLES, true).then((r) => { const m = new Map(curves.peek()); m.set(key, r); if (m.size > 200) m.delete(m.keys().next().value!); curves.value = m; }, (e) => console.error('thrust stand failed', e)).finally(() => pending.delete(`c${key}`));
  }
  return null;
}
const pulls = signal<ReadonlyMap<string, BenchPoint>>(new Map());
let queue: { key: string; p: Float32Array }[] = [], working = 0;
/** Full throttle point of many candidate builds, a few milliseconds each, in the background. */
export function pullOf(p: Float32Array): BenchPoint | null {
  const key = bodyKey(p), hit = pulls.value.get(key);
  if (hit) return hit;
  if (!pending.has(`f${key}`)) { pending.add(`f${key}`); queue.push({ key, p }); if (working < 2) void work(); }
  return null;
}
async function work(): Promise<void> {
  working++;
  let done: [string, BenchPoint][] = [];
  const show = () => { if (done.length) { const m = new Map(pulls.peek()); for (const [k, v] of done) m.set(k, v); if (m.size > 900) for (const k of [...m.keys()].slice(0, 300)) m.delete(k); pulls.value = m; done = []; } };
  for (let j = queue.shift(); j; j = queue.shift()) {
    try { done.push([j.key, (await simTools().bench(j.p, [1], true))[0]]); } catch (e) { console.error('thrust stand failed', e); } finally { pending.delete(`f${j.key}`); }
    if (done.length >= 6) show();
  }
  show(); working--;
}
/** Candidates nobody looks at any more. */
export function forgetPulls(): void { for (const j of queue) pending.delete(`f${j.key}`); queue = []; }

// ───────────────────────── list

export const remove = async (d: DroneConfig): Promise<void> => {
  const list = allDrones.peek(), i = list.findIndex((x) => x.id === d.id), next = userDrones.peek().filter((x) => x.id !== d.id).at(-1) ?? list.filter((x) => x.id !== d.id)[Math.max(0, i - 1)] ?? list[0];
  clearTimeout(saveTimer); if (unsaved?.id === d.id) unsaved = null;
  if (settings.peek().drone_id === d.id && next) setSetting('drone_id', next.id);
  await deleteDrone(d.id);
  if (draft.peek()?.id === d.id) { draft.value = null; if (next) open(next.id); }
  toast(L(`${d.name} is gone`, `${d.name} silindi`), { action: { label: L('Undo', 'Geri al'), run: () => { void saveDrone(d); open(d.id); } } });
};
export async function add(d: DroneConfig): Promise<void> { await saveDrone(d); open(d.id); }
export const say = (text: L10n, vars?: Record<string, string | number>): string => t(text, vars);
