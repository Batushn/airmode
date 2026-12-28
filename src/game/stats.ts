// Anonymous usage statistics that show what to improve: which maps and modes are flown, how long flights last, how fast
// the game runs on which graphics chips, which controllers people use and what goes wrong.
//
// Nothing that points to a person is sent: no pilot name, no room code, no map or drone names made by players, no id kept
// in the browser. The session id lives in memory only and changes with a reload or after an hour without events. The
// server (Aptabase) reads the country from the address of the request and does not store the address.
//
// Off in builds without a server (forks, local builds), when the pilot switches it off in Settings, Data, and when the
// browser asks sites not to track (Global Privacy Control, Do Not Track).
import { effect } from '@preact/signals';
import { bus } from '../core/events';
import { device } from '../core/device';
import { route, settings, userDrones, userMaps } from '../core/store';
import type { Engine } from '../render/engine';
import type { Input } from '../input/index';

type Value = string | number | boolean | null | undefined;
type Props = Record<string, Value>;

const HOST = String(import.meta.env.VITE_STATS_HOST ?? '').replace(/\/+$/, '');
const KEY = String(import.meta.env.VITE_STATS_KEY ?? '');
export const VERSION = String(import.meta.env.VITE_STATS_VERSION ?? 'dev').slice(0, 7);
const nav = (typeof navigator === 'undefined' ? {} : navigator) as Navigator & { globalPrivacyControl?: boolean };
/** The browser asked sites not to track. */
export const statsRefused = nav.globalPrivacyControl === true || nav.doNotTrack === '1';
/** This build sends statistics at all. */
export const statsBuilt = !!HOST && !!KEY;
const allowed = (): boolean => statsBuilt && !statsRefused && settings.peek().interface.stats !== false;

const queue: object[] = [];
let session = '', lastEvent = 0, sent = 0, timer: ReturnType<typeof setTimeout> | null = null;
/** A runaway loop must not flood the server. */
const MAX_EVENTS = 400;

function sessionId(now: number): string {
  if (!session || now - lastEvent > 3600_000) session = `${Math.floor(now / 1000)}${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
  lastEvent = now;
  return session;
}

/** Aptabase takes strings and numbers. Written feedback may be long, everything else is short. */
const LONG: Record<string, number> = { message: 1500, details: 800 };
function clean(p: Props): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(p)) {
    if (v === undefined || v === null) continue;
    out[k] = typeof v === 'boolean' ? (v ? 'yes' : 'no') : typeof v === 'number' ? (Number.isFinite(v) ? v : 0) : v.slice(0, LONG[k] ?? 120);
  }
  return out;
}
const event = (name: string, props: Props): object => {
  const now = Date.now();
  return { timestamp: new Date(now).toISOString(), sessionId: sessionId(now), eventName: name, systemProps: { locale: settings.peek().language, isDebug: !!import.meta.env.DEV, appVersion: VERSION, sdkVersion: 'airmode-web@1' }, props: clean(props) };
};

/** Graphics chip and the last flight, for the details of a bug report. */
export const known: { gpu: string | null; flight: { map?: string; mode: string; fps: number; fps_low: number } | null } = { gpu: null, flight: null };

/** Written feedback. The pilot sends it on purpose, so it goes even with the statistics switched off. True when it arrived. */
export async function sendFeedback(props: Props): Promise<boolean> {
  if (!statsBuilt) return false;
  try {
    const r = await fetch(`${HOST}/api/v0/events`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'App-Key': KEY }, body: JSON.stringify([event('feedback', props)]) });
    return r.ok;
  } catch { return false; }
}

/** Records one event. Sent in small batches. */
export function track(name: string, props: Props = {}): void {
  if (!allowed() || sent >= MAX_EVENTS) return;
  sent++;
  queue.push(event(name, props));
  if (queue.length >= 20) flushStats();
  else timer ??= setTimeout(flushStats, 5000);
}

/** Sends what waits. `keepalive` lets it leave while the page closes. */
export function flushStats(): void {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!queue.length) return;
  const batch = queue.splice(0, 25);
  if (!allowed()) { queue.length = 0; return; }
  fetch(`${HOST}/api/v0/events`, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'App-Key': KEY }, body: JSON.stringify(batch) }).catch(() => { /* offline or blocked: these are lost, nothing depends on them */ });
  if (queue.length) timer = setTimeout(flushStats, 1000);
}

/** Names that players gave (their maps, their drones) stay at home. */
const mapId = (id: string | undefined): string | undefined => (id && userMaps.peek().some((m) => m.id === id) ? 'custom' : id);
const droneId = (id: string): string => (userDrones.peek().some((d) => d.id === id) ? 'custom' : id);
const courseOf = (map: string, course: string | undefined): string | undefined => (course && mapId(map) === 'custom' ? 'custom' : course);
const round = (x: number, step = 1): number => Math.round(x / step) * step;
const median = (a: number[]): number => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]!; };
/** Error text without addresses, which can carry a path of the machine. */
const scrub = (s: string): string => s.replace(/(https?|file|blob|chrome-extension):\/\/\S+/g, '<url>').replace(/\s+/g, ' ').trim();

export interface StatsContext { engine: Engine; input: Input; gpu: string | null; returning: boolean; trouble: string | null }

/** Starts listening. Called once the stored settings are known, so a pilot who switched it off is never counted. */
export function startStats(c: StatsContext): void {
  known.gpu = c.gpu;
  if (!statsBuilt) return;
  const g = settings.peek().graphics;
  track('app_start', {
    device: device.mobile ? (device.ios ? 'ios' : device.android ? 'android' : 'mobile') : 'desktop',
    installed: device.installed, gpu: c.gpu ?? 'unknown', quality: g.quality, resolution: round(g.resolution_scale, 0.05), upscaler: g.upscaler,
    screen: `${screen.width}x${screen.height}`, pixel_ratio: round(devicePixelRatio, 0.25), cores: navigator.hardwareConcurrency || 0, memory: device.memory,
    pilot: c.returning ? 'returning' : 'new', language: settings.peek().language,
  });
  if (c.trouble) track('graphics_trouble', { kind: c.trouble, quality: g.quality, gpu: c.gpu ?? 'unknown' });

  // Menu screens: the way through the game. Only the settings tab goes along as detail.
  let lastScreen = '';
  effect(() => {
    const r = route.value;
    if (r.screen === 'game' || r.screen === lastScreen) return;
    lastScreen = r.screen;
    track('screen', { name: r.screen, tab: r.screen === 'settings' ? r.arg : undefined });
  });

  // Controllers: which radios and pads come, and whether they work without calibration.
  const seen = new Set<string>();
  effect(() => {
    for (const d of c.input.connected.value) {
      if (seen.has(d.id)) continue;
      seen.add(d.id);
      track('controller', { type: d.type, name: d.name.slice(0, 60), calibrated: d.calibrated, axes: d.axes });
    }
  });

  // One flight: from the start to leaving it. Demonstrations of the bot are not flights.
  let flight: { map: string | undefined; mode: string; course?: string; lesson?: string; online: boolean; t0: number; crashes: number; resets: number; tricks: number; fps: number[]; gpuMs: number[] } | null = null;
  let sampler: ReturnType<typeof setInterval> | null = null;
  bus.on('session:start', (req) => {
    if (req.autopilot) { flight = null; return; }
    const map = mapId(req.map.id);
    flight = { map, mode: req.mode, course: courseOf(req.map.id, req.course), lesson: req.lesson, online: !!req.online, t0: performance.now(), crashes: 0, resets: 0, tricks: 0, fps: [], gpuMs: [] };
    track('flight_start', { map, mode: req.mode, course: flight.course, lesson: req.lesson, drone: droneId(req.drone.id), input: c.input.activeDevice.peek().source, online: !!req.online });
    if (sampler) clearInterval(sampler);
    sampler = setInterval(() => {
      if (!flight || document.hidden || route.peek().screen !== 'game') return;
      const s = c.engine.stats;
      if (s.fps > 0) flight.fps.push(s.fps);
      if (s.gpuMs > 0) flight.gpuMs.push(s.gpuMs);
    }, 1000);
  });
  bus.on('drone:crash', () => { if (flight) flight.crashes++; });
  bus.on('drone:reset', () => { if (flight) flight.resets++; });
  bus.on('trick', () => { if (flight) flight.tricks++; });
  bus.on('race:finish', (r) => {
    if (!flight) return;
    track('race_finish', { map: flight.map, course: flight.course, time: round(r.time, 0.1), medal: r.medal ?? 'none', personal_best: r.best, online: flight.online });
  });
  bus.on('lesson:done', (l) => { if (flight) track('lesson_done', { lesson: flight.lesson, stars: l.stars }); });
  bus.on('session:end', () => {
    if (sampler) { clearInterval(sampler); sampler = null; }
    if (!flight) return;
    const f = flight, g = settings.peek().graphics, s = c.engine.stats;
    flight = null;
    known.flight = { map: f.map, mode: f.mode, fps: round(median(f.fps)), fps_low: round(f.fps.length ? [...f.fps].sort((x, y) => x - y)[Math.floor(f.fps.length * 0.05)]! : 0) };
    track('flight_end', {
      map: f.map, mode: f.mode, course: f.course, online: f.online, seconds: round((performance.now() - f.t0) / 1000),
      crashes: f.crashes, resets: f.resets, tricks: f.tricks,
      fps: round(median(f.fps)), fps_low: round(f.fps.length ? [...f.fps].sort((x, y) => x - y)[Math.floor(f.fps.length * 0.05)]! : 0), gpu_ms: round(median(f.gpuMs), 0.1),
      quality: g.quality, resolution: round(s.scale || g.resolution_scale, 0.05), gpu: c.gpu ?? 'unknown',
    });
    flushStats();
  });

  // What goes wrong. Five different errors per visit are enough to see a pattern.
  const errors = new Set<string>();
  const report = (kind: string, e: unknown): void => {
    const msg = scrub(e instanceof Error ? `${e.name}: ${e.message}` : String(e ?? 'unknown'));
    if (errors.size >= 5 || errors.has(msg)) return;
    errors.add(msg);
    track('error', { kind, message: msg, where: route.peek().screen });
  };
  window.addEventListener('error', (e) => report('error', e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => report('promise', e.reason));

  // Leaving: what waits goes now.
  window.addEventListener('pagehide', flushStats);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushStats(); });
}
