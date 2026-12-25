// What players tell each other. Everything that arrives was written by a stranger's browser: each reader copies known fields and clamps them.
import type { L10n } from '../core/types';

/** Raise it when old and new pages could not play together. */
export const PROTOCOL = 1;
export const MAX_PILOTS = 8;
/** Points of a race by place. */
export const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
/** One colour per seat, told apart at a glance also in the air. */
export const COLORS = ['#ffc629', '#3fa9ff', '#ff5a47', '#4fd67f', '#ff7ad1', '#ff9a3d', '#b28bff', '#4fe3e0'];

export interface Setup {
  mode: 'race' | 'free';
  map: string;
  /** Shown before the map itself has arrived. */
  title: L10n;
  course?: string;
  courseTitle?: L10n;
  /** Set when it is not the number of the course. */
  laps?: number;
  /** The map was made by the host: guests get it from there. The number changes with every choice. */
  own?: number;
}
/** lobby: in the room; loading: the map is on its way; ready: waits for the start; flying; done: through the finish; out: left the race or did not finish. */
export type PilotState = 'lobby' | 'loading' | 'ready' | 'flying' | 'done' | 'out';
export interface Pilot {
  slot: number;
  name: string;
  drone: string;
  ready: boolean;
  state: PilotState;
  /** Gates so far, all laps, and the race time at the last one. */
  passed: number;
  at: number;
  time?: number;
  laps?: number[];
  points: number;
  /** Round trip to the host, ms. */
  ping: number;
}
export type Phase = 'lobby' | 'loading' | 'race' | 'results' | 'free';
export interface RoomState {
  phase: Phase;
  round: number;
  setup: Setup;
  max: number;
  /** In the public list. */
  listed: boolean;
  pilots: Pilot[];
  /** Clock of the host at GO, ms. */
  go?: number;
  /** Clock of the host when the race is over for whoever is still flying, ms. */
  end?: number;
}

export type GuestMessage =
  | { t: 'hello'; v: number; name: string; drone: string; code: string }
  | { t: 'drone'; name: string; code: string }
  | { t: 'name'; name: string }
  | { t: 'ready'; on: boolean }
  /** Wants to fly in a flight that is under way. */
  | { t: 'enter' }
  | { t: 'loaded'; round: number }
  | { t: 'gate'; round: number; n: number; at: number }
  | { t: 'done'; round: number; time: number; laps: number[] }
  | { t: 'out'; round: number }
  | { t: 'ping'; at: number; rtt: number }
  | { t: 'map'; own: number }
  | { t: 'bye' };
export type HostMessage =
  | { t: 'welcome'; slot: number }
  | { t: 'state'; state: RoomState }
  | { t: 'drone'; slot: number; code: string }
  | { t: 'pong'; at: number; now: number }
  | { t: 'map'; own: number; i: number; n: number; data: string }
  | { t: 'kicked' }
  | { t: 'closed' };

type Raw = Record<string, unknown>;
const raw = (v: unknown): Raw | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Raw) : null);
const num = (v: unknown, a: number, b: number, def = a): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : def);
const int = (v: unknown, a: number, b: number, def = a): number => Math.round(num(v, a, b, def));
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
const one = <T extends string>(v: unknown, of: readonly T[]): T | undefined => (of.includes(v as T) ? (v as T) : undefined);

/** A name that cannot break a line, hide itself or turn the text around. */
export function cleanName(v: unknown, def = 'Pilot', max = 18): string {
  if (typeof v !== 'string') return def;
  const s = v.slice(0, 200).normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}ᅟᅠㅤﾠ]/gu, '').replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim();
  return [...s].slice(0, max).join('').trim() || def;
}
const title = (v: unknown): L10n => { const r = raw(v), en = cleanName(r?.en, '?', 60); return { en, tr: cleanName(r?.tr, en, 60) }; };
/** Ids of maps, courses and share codes contain nothing else. */
const ident = (v: unknown, max = 80): string | undefined => (typeof v === 'string' && v.length > 0 && v.length <= max && /^[\w-]+$/.test(v) ? v : undefined);
const CODE = 6000;
const laps = (v: unknown): number[] => (Array.isArray(v) ? v.slice(0, 50).map((x) => num(x, 0, 36_000)) : []);

export function readSetup(v: unknown): Setup | null {
  const r = raw(v), map = ident(r?.map), mode = one(r?.mode, ['race', 'free'] as const);
  if (!r || !map || !mode) return null;
  const course = ident(r.course);
  if (mode === 'race' && !course) return null;
  return {
    mode, map, title: title(r.title), ...(course && { course, courseTitle: title(r.courseTitle) }),
    ...(typeof r.laps === 'number' && { laps: int(r.laps, 1, 50) }), ...(typeof r.own === 'number' && { own: int(r.own, 1, 1e9) }),
  };
}
function readPilot(v: unknown): Pilot | null {
  const r = raw(v), state = one(r?.state, ['lobby', 'loading', 'ready', 'flying', 'done', 'out'] as const);
  if (!r || !state || typeof r.slot !== 'number') return null;
  return {
    slot: int(r.slot, 0, MAX_PILOTS - 1), name: cleanName(r.name), drone: cleanName(r.drone, '?', 32), ready: r.ready === true, state, passed: int(r.passed, 0, 1e5), at: num(r.at, 0, 36_000),
    ...(typeof r.time === 'number' && { time: num(r.time, 0, 36_000) }), ...(Array.isArray(r.laps) && { laps: laps(r.laps) }), points: int(r.points, 0, 1e6), ping: int(r.ping, 0, 9999),
  };
}
export function readState(v: unknown): RoomState | null {
  const r = raw(v), phase = one(r?.phase, ['lobby', 'loading', 'race', 'results', 'free'] as const), setup = readSetup(r?.setup);
  if (!r || !phase || !setup || !Array.isArray(r.pilots)) return null;
  const pilots = new Map(r.pilots.slice(0, MAX_PILOTS).map(readPilot).filter((p) => p !== null).map((p) => [p.slot, p]));
  return {
    phase, setup, round: int(r.round, 0, 1e6), max: int(r.max, 2, MAX_PILOTS), listed: r.listed === true, pilots: [...pilots.values()],
    ...(typeof r.go === 'number' && { go: num(r.go, 0, 1e13) }), ...(typeof r.end === 'number' && { end: num(r.end, 0, 1e13) }),
  };
}

export function readGuest(v: unknown): GuestMessage | null {
  const r = raw(v);
  switch (r?.t) {
    case 'hello': return { t: 'hello', v: int(r.v, 0, 1e6), name: cleanName(r.name), drone: cleanName(r.drone, '?', 32), code: ident(r.code, CODE) ?? '' };
    case 'drone': return { t: 'drone', name: cleanName(r.name, '?', 32), code: ident(r.code, CODE) ?? '' };
    case 'name': return { t: 'name', name: cleanName(r.name) };
    case 'ready': return { t: 'ready', on: r.on === true };
    case 'loaded': return { t: 'loaded', round: int(r.round, 0, 1e6) };
    case 'gate': return { t: 'gate', round: int(r.round, 0, 1e6), n: int(r.n, 0, 1e5), at: num(r.at, 0, 36_000) };
    case 'done': return { t: 'done', round: int(r.round, 0, 1e6), time: num(r.time, 0, 36_000), laps: laps(r.laps) };
    case 'ping': return { t: 'ping', at: num(r.at, 0, 1e13), rtt: num(r.rtt, 0, 9999) };
    case 'map': return { t: 'map', own: int(r.own, 1, 1e9) };
    case 'out': return { t: 'out', round: int(r.round, 0, 1e6) };
    case 'enter': case 'bye': return { t: r.t };
  }
  return null;
}
/** Pieces a map is sent in, and the most there can be. */
export const PIECE = 16_000;
const PIECES = 160;
export function readHost(v: unknown): HostMessage | null {
  const r = raw(v);
  switch (r?.t) {
    case 'welcome': return { t: 'welcome', slot: int(r.slot, 1, MAX_PILOTS - 1) };
    case 'state': { const state = readState(r.state); return state && { t: 'state', state }; }
    case 'drone': return { t: 'drone', slot: int(r.slot, 0, MAX_PILOTS - 1), code: ident(r.code, CODE) ?? '' };
    case 'pong': return { t: 'pong', at: num(r.at, 0, 1e13), now: num(r.now, 0, 1e13) };
    case 'map': { const n = int(r.n, 1, PIECES), data = text(r.data, PIECE); return { t: 'map', own: int(r.own, 1, 1e9), n, i: int(r.i, 0, n - 1), data }; }
    case 'kicked': case 'closed': return { t: r.t };
  }
  return null;
}

// ───────────────────────── flight data

/** Where a drone was at one moment. `t` is the clock of the host in ms. */
export interface Sample { t: number; px: number; py: number; pz: number; qx: number; qy: number; qz: number; qw: number; vx: number; vy: number; vz: number; throttle: number; armed: boolean; crashed: boolean }
/** Bytes of one sample: seat, time, place in floats, attitude and speed in 16 bits, throttle, flags. */
export const SAMPLE = 33;
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

export function writeSample(out: DataView, o: number, slot: number, s: Sample): void {
  out.setUint8(o, slot);
  out.setUint32(o + 1, s.t >>> 0, true);
  out.setFloat32(o + 5, s.px, true); out.setFloat32(o + 9, s.py, true); out.setFloat32(o + 13, s.pz, true);
  out.setInt16(o + 17, s.qx * 32767, true); out.setInt16(o + 19, s.qy * 32767, true); out.setInt16(o + 21, s.qz * 32767, true); out.setInt16(o + 23, s.qw * 32767, true);
  // 1 cm/s steps reach to 327 m/s
  out.setInt16(o + 25, clamp(s.vx * 100, -32767, 32767), true); out.setInt16(o + 27, clamp(s.vy * 100, -32767, 32767), true); out.setInt16(o + 29, clamp(s.vz * 100, -32767, 32767), true);
  out.setUint8(o + 31, clamp(s.throttle, 0, 1) * 255);
  out.setUint8(o + 32, (s.armed ? 1 : 0) | (s.crashed ? 2 : 0));
}
/** Null when the numbers cannot be a drone. */
export function readSample(v: DataView, o: number): { slot: number; sample: Sample } | null {
  if (o + SAMPLE > v.byteLength) return null;
  const slot = v.getUint8(o), px = v.getFloat32(o + 5, true), py = v.getFloat32(o + 9, true), pz = v.getFloat32(o + 13, true);
  let qx = v.getInt16(o + 17, true), qy = v.getInt16(o + 19, true), qz = v.getInt16(o + 21, true), qw = v.getInt16(o + 23, true);
  const n = Math.hypot(qx, qy, qz, qw);
  if (slot >= MAX_PILOTS || !(Math.abs(px) < 1e5 && Math.abs(py) < 1e5 && Math.abs(pz) < 1e5) || n < 1000) return null;
  qx /= n; qy /= n; qz /= n; qw /= n;
  const flags = v.getUint8(o + 32);
  return { slot, sample: {
    t: v.getUint32(o + 1, true), px, py, pz, qx, qy, qz, qw, vx: v.getInt16(o + 25, true) / 100, vy: v.getInt16(o + 27, true) / 100, vz: v.getInt16(o + 29, true) / 100,
    throttle: v.getUint8(o + 31) / 255, armed: (flags & 1) > 0, crashed: (flags & 2) > 0,
  } };
}

// ───────────────────────── places

/** Pilots of the running or last race in their order: through the finish by time, then by gates, those who gave up last. */
export function ranking(pilots: readonly Pilot[]): Pilot[] {
  const group = (p: Pilot): number => (p.time !== undefined ? 0 : p.state === 'out' ? 2 : 1);
  return pilots.filter((p) => p.state !== 'lobby').sort((a, b) => group(a) - group(b) || (a.time !== undefined && b.time !== undefined ? a.time - b.time : b.passed - a.passed || a.at - b.at) || a.slot - b.slot);
}
