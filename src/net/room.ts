// A room of pilots. The host's browser keeps the room: it knows who is in, what is flown and who passed which gate when, and hands flight data
// from each guest to the others. Every pilot flies in the own browser, so nobody feels a delay at the sticks. Guests only talk to the host.
import { signal, type Signal } from '@preact/signals';
import type { L10n } from '../core/types';
import type { Link } from './link';
import {
  cleanName, MAX_PILOTS, PIECE, POINTS, PROTOCOL, ranking, readGuest, readHost, readSample, SAMPLE, writeSample,
  type GuestMessage, type HostMessage, type Pilot, type RoomState, type Sample, type Setup,
} from './protocol';
import { SharedClock } from './track';

export type EndReason = 'left' | 'closed' | 'kicked' | 'lost';
export interface Room {
  readonly code: string;
  readonly host: boolean;
  /** Own seat. */
  readonly me: number;
  readonly state: Signal<RoomState>;
  /** Share codes of the drones by seat. */
  readonly drones: ReadonlyMap<number, string>;
  /** Counts the changes of `drones`. */
  readonly fleet: Signal<number>;
  /** Clock of the host, ms. */
  now(): number;
  /** Tells the room something about the own pilot. */
  act(m: GuestMessage): void;
  /** Own flight data, about 30 times a second. */
  fly(s: Sample): void;
  /** Flight data of the others. */
  onSample: ((slot: number, s: Sample) => void) | null;
  /** Packed map of the host, see `Setup.own`. */
  map(own: number): Promise<string>;
  leave(): void;
  onEnd: (why: EndReason) => void;
}
export const mine = (r: Room): Pilot | undefined => r.state.value.pilots.find((p) => p.slot === r.me);

/** Seconds between the last pilot being ready and GO: enough to find the sticks and arm. */
export const LEAD = 6;
/** Longest wait for maps to load, counted from the first pilot who is ready. */
const PATIENCE = 40;
/** After the first pilot is through the finish the others have this long. */
export const LAST_CALL = 90;
/** Seconds without a sign of life. A phone in a pocket is gone, a slow map is not. */
const SILENCE = 30;
const GATHER_MS = 33;

export interface HostOptions { code: string; name: string; drone: string; droneCode: string; setup: Setup; max: number; listed: boolean; clock?: () => number }
/** Time to say hello after the connection is up, seconds. */
const HELLO = 10;
/** Shortest time between two drones of the same guest, seconds: everybody else has to build each of them. */
const REFIT = 1.5;
interface Guest {
  link: Link; slot: number; came: number; heard: number; /** Said hello, has a seat. */ in: boolean; /** Messages and packets it may still send. */ budget: number; packets: number;
  /** The map it was sent. */ own?: number; fitted: number; refit?: ReturnType<typeof setTimeout>;
}

export class HostRoom implements Room {
  readonly host = true;
  readonly me = 0;
  readonly code: string;
  readonly state: Signal<RoomState>;
  readonly drones = new Map<number, string>();
  readonly fleet = signal(0);
  onSample: ((slot: number, s: Sample) => void) | null = null;
  onEnd: (why: EndReason) => void = () => {};
  /** Packed form of the chosen map when it is one of the host's own. */
  packed: string | null = null;
  private readonly clock: () => number;
  private readonly guests = new Map<number, Guest>();
  private readonly waiting = new Set<Guest>();
  private readonly timer: ReturnType<typeof setInterval>;
  private spread: ReturnType<typeof setTimeout> | undefined;
  private lastSpread = -Infinity;
  private patience = Infinity;
  private closed = false;
  /** Newest sample of every seat that has not been handed on yet. */
  private readonly fresh = new Map<number, Uint8Array>();
  private lastFlush = -Infinity;
  private flushing: ReturnType<typeof setTimeout> | undefined;

  constructor(o: HostOptions) {
    this.code = o.code;
    this.clock = o.clock ?? (() => performance.now());
    this.drones.set(0, o.droneCode);
    this.state = signal<RoomState>({ phase: 'lobby', round: 0, setup: o.setup, max: Math.min(MAX_PILOTS, Math.max(2, o.max)), listed: o.listed, pilots: [seat(0, cleanName(o.name), o.drone)] });
    this.timer = setInterval(() => this.tick(), 500);
  }
  now(): number { return this.clock(); }

  // ───────── guests come and go

  add(link: Link): void {
    if (this.closed || this.waiting.size >= MAX_PILOTS) { link.close(); return; }
    const g: Guest = { link, slot: -1, came: this.now(), heard: this.now(), in: false, budget: 60, packets: 60, fitted: -Infinity };
    this.waiting.add(g);
    link.onClose = () => this.drop(g);
    link.onMessage = (m) => {
      if (this.closed) return;
      g.heard = this.now();
      if (g.budget-- <= 0) { if (g.budget < -300) { link.close(); this.drop(g); } return; }
      const msg = readGuest(m);
      if (!msg) return;
      if (!g.in) { if (msg.t === 'hello') this.welcome(g, msg); return; }
      this.take(g.slot, msg);
    };
    link.onFast = (d) => {
      if (!g.in || d.length !== SAMPLE || g.packets-- <= 0) return;
      g.heard = this.now();
      const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
      v.setUint8(0, g.slot); // nobody flies on another seat
      const r = readSample(v, 0);
      if (!r) return;
      this.onSample?.(g.slot, r.sample);
      this.fresh.set(g.slot, d);
      this.flush();
    };
    link.listen();
  }
  private welcome(g: Guest, m: Extract<GuestMessage, { t: 'hello' }>): void {
    this.waiting.delete(g);
    const s = this.state.peek(), used = new Set(s.pilots.map((p) => p.slot));
    let slot = 1;
    while (used.has(slot)) slot++;
    if (m.v !== PROTOCOL || s.pilots.length >= s.max || slot >= MAX_PILOTS) { this.tell(g, { t: 'closed' }); setTimeout(() => g.link.close(), 300); return; }
    g.slot = slot; g.in = true;
    this.guests.set(slot, g);
    this.tell(g, { t: 'welcome', slot });
    for (const [n, code] of this.drones) this.tell(g, { t: 'drone', slot: n, code });
    this.drones.set(slot, m.code); this.fleet.value++;
    this.change({ pilots: [...s.pilots, seat(slot, this.unique(m.name, slot), m.drone)] });
    this.tellAll({ t: 'drone', slot, code: m.code });
  }
  private unique(name: string, slot: number): string {
    const taken = new Set(this.state.peek().pilots.filter((p) => p.slot !== slot).map((p) => p.name));
    let n = name;
    for (let i = 2; taken.has(n); i++) n = `${[...name].slice(0, 16).join('').trim()} ${i}`;
    return n;
  }
  private drop(g: Guest): void {
    this.waiting.delete(g);
    clearTimeout(g.refit);
    if (!g.in) return;
    g.in = false;
    this.guests.delete(g.slot); this.drones.delete(g.slot); this.fresh.delete(g.slot);
    if (this.closed) return;
    this.change({ pilots: this.state.peek().pilots.filter((p) => p.slot !== g.slot) });
    this.check();
  }
  kick(slot: number): void {
    const g = this.guests.get(slot);
    if (!g) return;
    this.tell(g, { t: 'kicked' });
    setTimeout(() => g.link.close(), 300);
    this.drop(g);
  }

  // ───────── what the host decides

  /** Nobody is flying: the next flight can be chosen and started. */
  get between(): boolean { const { phase } = this.state.peek(); return phase === 'lobby' || phase === 'results'; }
  /** The next flight. Only between two of them. */
  choose(setup: Setup, packed: string | null = null): void { if (!this.between) return; this.packed = packed; this.change({ setup }); }
  open(o: { max?: number; listed?: boolean }): void { this.change({ ...o, ...(o.max !== undefined && { max: Math.min(MAX_PILOTS, Math.max(2, this.state.peek().pilots.length, o.max)) }) }); }
  start(): void {
    const s = this.state.peek();
    if (!this.between) return;
    this.patience = Infinity;
    this.change({
      phase: s.setup.mode === 'race' ? 'loading' : 'free', round: s.round + 1, go: undefined, end: undefined,
      pilots: s.pilots.map((p) => ({ ...p, state: 'loading', ready: false, passed: 0, at: 0, time: undefined, laps: undefined })),
    });
  }
  /** Everybody back to the room. */
  recall(): void {
    this.patience = Infinity;
    this.change({ phase: 'lobby', go: undefined, end: undefined, pilots: this.state.peek().pilots.map((p) => ({ ...p, state: 'lobby', ready: false })) });
  }
  /** The race is over for whoever is still flying. */
  finish(): void {
    const s = this.state.peek();
    if (s.phase !== 'race') return;
    const pilots = s.pilots.map((p): Pilot => (p.state === 'flying' || p.state === 'loading' || p.state === 'ready' ? { ...p, state: 'out' } : p));
    const order = ranking(pilots).filter((p) => p.time !== undefined);
    // Alone there is nobody to win points against
    if (ranking(pilots).length > 1) for (const [i, p] of order.entries()) { const x = pilots.find((y) => y.slot === p.slot)!; pilots[pilots.indexOf(x)] = { ...x, points: x.points + (POINTS[i] ?? 0) }; }
    this.change({ phase: 'results', end: undefined, pilots });
  }

  // ───────── what the pilots do

  act(m: GuestMessage): void { this.take(0, m); }
  private set(slot: number, patch: Partial<Pilot>): void { this.change({ pilots: this.state.peek().pilots.map((p) => (p.slot === slot ? { ...p, ...patch } : p)) }); }
  private take(slot: number, m: GuestMessage): void {
    const s = this.state.peek(), p = s.pilots.find((x) => x.slot === slot);
    if (!p) return;
    switch (m.t) {
      case 'name': this.set(slot, { name: this.unique(m.name, slot) }); break;
      case 'drone':
        this.refit(slot, m.name, m.code);
        break;
      case 'ready': if (p.state === 'lobby' || p.state === 'done' || p.state === 'out') this.set(slot, { ready: m.on }); break;
      case 'enter': if (p.state === 'lobby' && (s.phase === 'free' || s.phase === 'loading')) this.set(slot, { state: 'loading' }); break;
      case 'loaded':
        if (m.round !== s.round || p.state !== 'loading') break;
        // Who comes late to a race starts with the clock running
        this.set(slot, { state: s.phase === 'loading' ? 'ready' : 'flying' });
        if (s.phase === 'loading' && this.patience === Infinity) this.patience = this.now() + PATIENCE * 1000;
        this.check();
        break;
      case 'gate': if (s.phase === 'race' && m.round === s.round && p.state === 'flying' && m.n > p.passed) this.set(slot, { passed: m.n, at: m.at }); break;
      case 'done':
        if (s.phase !== 'race' || m.round !== s.round || p.state !== 'flying') break;
        if (s.end === undefined) this.change({ end: this.now() + LAST_CALL * 1000 });
        this.set(slot, { state: 'done', time: m.time, laps: m.laps, at: m.time });
        this.check();
        break;
      case 'out':
        // Said about a flight that is over while the next one began
        if (p.state === 'lobby' || m.round !== s.round) break;
        this.set(slot, { state: s.phase === 'free' || s.phase === 'lobby' ? 'lobby' : p.state === 'done' ? 'done' : 'out' });
        this.check();
        break;
      case 'ping': { const g = this.guests.get(slot); if (g) this.tell(g, { t: 'pong', at: m.at, now: this.now() }); if (Math.abs(m.rtt - p.ping) > 5 + p.ping * 0.15) this.set(slot, { ping: Math.round(m.rtt) }); break; }
      case 'map': this.sendMap(slot, m.own); break;
      case 'bye': { const g = this.guests.get(slot); if (g) { this.drop(g); g.link.close(); } break; }
    }
  }
  private refit(slot: number, drone: string, code: string): void {
    const g = this.guests.get(slot), wait = g ? g.fitted + REFIT * 1000 - this.now() : 0;
    clearTimeout(g?.refit);
    if (g && wait > 0) { g.refit = setTimeout(() => { if (g.in) this.refit(slot, drone, code); }, wait); return; }
    if (g) g.fitted = this.now();
    this.drones.set(slot, code); this.fleet.value++;
    this.set(slot, { drone });
    this.tellAll({ t: 'drone', slot, code });
  }
  private sendMap(slot: number, own: number): void {
    const g = this.guests.get(slot), { packed } = this;
    if (!g || !packed || this.state.peek().setup.own !== own || g.own === own) return;
    g.own = own;
    const n = Math.ceil(packed.length / PIECE);
    let i = 0;
    const more = (): void => {
      if (!g.in || this.closed || g.own !== own) return;
      // Not all at once: the results of a race should not wait behind a big map
      while (i < n && g.link.waiting < 200_000) { this.tell(g, { t: 'map', own, i, n, data: packed.slice(i * PIECE, (i + 1) * PIECE) }); i++; }
      if (i < n) setTimeout(more, 50);
    };
    more();
  }

  /** Has everybody loaded, is everybody through? */
  private check(): void {
    const s = this.state.peek();
    if (s.phase === 'loading') {
      const wait = s.pilots.filter((p) => p.state === 'loading'), ready = s.pilots.filter((p) => p.state === 'ready');
      if (!ready.length) this.patience = Infinity;
      if (ready.length && (!wait.length || this.now() > this.patience)) {
        this.patience = Infinity;
        this.change({ phase: 'race', go: this.now() + LEAD * 1000, pilots: s.pilots.map((p) => (p.state === 'ready' ? { ...p, state: 'flying' } : p)) });
      } else if (!ready.length && !wait.length) this.recall();
    } else if (s.phase === 'race') {
      if (!s.pilots.some((p) => p.state === 'flying' || p.state === 'loading')) this.finish();
      else if (s.end !== undefined && this.now() > s.end) this.finish();
    }
  }
  private tick(): void {
    const now = this.now();
    for (const g of [...this.guests.values(), ...this.waiting]) {
      g.budget = Math.min(60, Math.max(g.budget, 0) + 15);
      g.packets = Math.min(60, Math.max(g.packets, 0) + 30);
      if (now - g.heard > SILENCE * 1000 || (!g.in && now - g.came > HELLO * 1000)) { g.link.close(); this.drop(g); }
    }
    this.check();
  }

  // ───────── telling everybody

  private change(patch: Partial<RoomState>): void {
    this.state.value = { ...this.state.peek(), ...patch };
    if (this.spread !== undefined || this.closed) return;
    // Several changes at once are one message, but nobody waits long
    this.spread = setTimeout(() => { this.spread = undefined; this.lastSpread = this.now(); this.tellAll({ t: 'state', state: this.state.peek() }); }, Math.max(0, Math.min(120, this.lastSpread + 120 - this.now())));
  }
  private tell(g: Guest, m: HostMessage): void { g.link.send(m); }
  private tellAll(m: HostMessage): void { for (const g of this.guests.values()) g.link.send(m); }

  fly(s: Sample): void {
    const b = new Uint8Array(SAMPLE);
    writeSample(new DataView(b.buffer), 0, 0, s);
    this.fresh.set(0, b);
    this.flush();
  }
  /** Hands on what came in. Driven by the packets themselves: timers of a page in the background sleep. */
  private flush(): void {
    const wait = this.lastFlush + GATHER_MS * 0.6 - this.now();
    if (wait > 0) { this.flushing ??= setTimeout(() => { this.flushing = undefined; this.flush(); }, wait); return; }
    this.lastFlush = this.now();
    for (const g of this.guests.values()) {
      const parts = [...this.fresh].filter(([slot]) => slot !== g.slot);
      if (!parts.length) continue;
      const out = new Uint8Array(parts.length * SAMPLE);
      parts.forEach(([, d], i) => out.set(d, i * SAMPLE));
      g.link.sendFast(out);
    }
    this.fresh.clear();
  }

  map(): Promise<string> { return this.packed ? Promise.resolve(this.packed) : Promise.reject(new Error('no map')); }
  leave(): void {
    if (this.closed) return;
    this.tellAll({ t: 'closed' });
    this.closed = true;
    clearInterval(this.timer); clearTimeout(this.spread); clearTimeout(this.flushing);
    const links = [...this.guests.values(), ...this.waiting].map((g) => g.link);
    // The last message has to get out first
    setTimeout(() => { for (const l of links) l.close(); }, 200);
    this.guests.clear(); this.waiting.clear();
    this.onSample = null;
    this.onEnd('left');
  }
}
function seat(slot: number, name: string, drone: string): Pilot { return { slot, name, drone, ready: false, state: 'lobby', passed: 0, at: 0, points: 0, ping: 0 }; }

export class GuestRoom implements Room {
  readonly host = false;
  me = -1;
  readonly state: Signal<RoomState>;
  readonly drones = new Map<number, string>();
  readonly fleet = signal(0);
  onSample: ((slot: number, s: Sample) => void) | null = null;
  onEnd: (why: EndReason) => void = () => {};
  private readonly shared = new SharedClock();
  private readonly timer: ReturnType<typeof setInterval>;
  private beats = 0;
  private heard: number;
  private closed = false;
  private seated: ((ok: boolean) => void) | null = null;
  private loading: { own: number; heard: number; parts: string[]; got: number; done?: boolean; resolve: (s: string) => void; reject: (e: Error) => void; promise: Promise<string> } | null = null;

  private constructor(readonly code: string, private readonly link: Link, private readonly clock: () => number) {
    this.state = signal<RoomState>({ phase: 'lobby', round: 0, setup: { mode: 'free', map: '-', title: EMPTY }, max: MAX_PILOTS, listed: false, pilots: [] });
    this.heard = clock();
    link.onMessage = (m) => { this.heard = this.clock(); const msg = readHost(m); if (msg && !this.closed) this.take(msg); };
    link.onFast = (d) => {
      if (d.length % SAMPLE || this.closed) return;
      this.heard = this.clock();
      const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
      for (let o = 0; o < d.length; o += SAMPLE) { const r = readSample(v, o); if (r && r.slot !== this.me) this.onSample?.(r.slot, r.sample); }
    };
    link.onClose = () => this.end('lost');
    this.timer = setInterval(() => this.beat(), 400);
    link.listen();
  }
  /** Takes a seat. Rejects when the room is full, of another version, or gone. */
  static async enter(code: string, link: Link, me: { name: string; drone: string; code: string }, clock: () => number = () => performance.now(), patience = 12_000): Promise<GuestRoom> {
    const r = new GuestRoom(code, link, clock);
    const ok = await new Promise<boolean>((resolve) => {
      r.seated = resolve;
      setTimeout(() => resolve(false), patience);
      link.send({ t: 'hello', v: PROTOCOL, ...me } satisfies GuestMessage);
      r.beat();
    });
    r.seated = null;
    if (!ok) { r.end('closed'); throw new Error('no seat'); }
    return r;
  }
  now(): number { return this.shared.now(this.clock()); }
  get ping(): number { return this.shared.rtt; }

  private take(m: HostMessage): void {
    switch (m.t) {
      case 'welcome': this.me = m.slot; break;
      case 'state': this.state.value = m.state; if (this.me >= 0 && m.state.pilots.some((p) => p.slot === this.me)) this.seated?.(true); break;
      case 'drone': this.drones.set(m.slot, m.code); this.fleet.value++; break;
      case 'pong': this.shared.add(m.at, m.now, this.clock()); break;
      case 'map': this.piece(m); break;
      case 'kicked': this.end('kicked'); break;
      case 'closed': if (this.seated) this.seated(false); else this.end('closed'); break;
    }
  }
  private beat(): void {
    const n = this.beats++;
    // Quickly at first, the clocks have to agree before the first race
    if (n < 8 || n % 5 === 0) this.link.send({ t: 'ping', at: this.clock(), rtt: this.shared.rtt } satisfies GuestMessage);
    if (this.clock() - this.heard > SILENCE * 1000) this.end('lost');
    const l = this.loading;
    if (l && !l.done && this.clock() - l.heard > SILENCE * 1000) { this.loading = null; l.reject(new Error('the map does not come')); }
  }
  act(m: GuestMessage): void { if (!this.closed) this.link.send(m); }
  fly(s: Sample): void {
    const b = new Uint8Array(SAMPLE);
    writeSample(new DataView(b.buffer), 0, Math.max(0, this.me), s);
    this.link.sendFast(b);
  }

  map(own: number): Promise<string> {
    if (this.loading?.own === own) return this.loading.promise;
    this.loading?.reject(new Error('another map was chosen'));
    let resolve!: (s: string) => void, reject!: (e: Error) => void;
    const promise = new Promise<string>((a, b) => { resolve = a; reject = b; });
    promise.catch(() => {});
    this.loading = { own, heard: this.clock(), parts: [], got: 0, resolve, reject, promise };
    this.act({ t: 'map', own });
    return promise;
  }
  private piece(m: Extract<HostMessage, { t: 'map' }>): void {
    const l = this.loading;
    if (l) l.heard = this.clock();
    if (!l || l.own !== m.own || l.parts[m.i] !== undefined) return;
    l.parts[m.i] = m.data;
    if (++l.got === m.n) { l.done = true; l.resolve(l.parts.join('')); }
  }

  leave(): void { this.act({ t: 'bye' }); this.end('left'); }
  private end(why: EndReason): void {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    this.seated?.(false);
    this.loading?.reject(new Error('the room is gone'));
    this.onSample = null;
    setTimeout(() => this.link.close(), 200);
    this.onEnd(why);
  }
}
const EMPTY: L10n = { en: '', tr: '' };
