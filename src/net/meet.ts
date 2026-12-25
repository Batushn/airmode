// Finding each other: the public list of rooms, and the few messages after which two browsers are connected directly.
import { signal } from '@preact/signals';
import type { L10n } from '../core/types';
import type { Exchange } from './exchange';
import { RtcLink, type Link } from './link';
import { cleanName, MAX_PILOTS, PROTOCOL, readSetup } from './protocol';
import { CODE_LENGTH, listTopic, newId, readCode, roomKeys, Sealer, type RoomKeys } from './secret';

/** Seconds between two signs of life of a listed room, and until one without them leaves the list. */
const ANNOUNCE = 20, FORGET = 50;
/** Rooms answer a question no more often than this, however many people ask. */
const ANSWER = 4;
const MAX_LIST = 80;
/** Connections that are being made at the same time, and knocks a room looks at in a second. */
const MAX_PENDING = 6, KNOCKS = 2;

type Raw = Record<string, unknown>;
const raw = (v: unknown): Raw => (typeof v === 'object' && v !== null ? (v as Raw) : {});

export interface Listing { /** Who announced it. Two may claim the same code, only the real one opens. */ id: string; code: string; name: string; mode: 'race' | 'free'; map: string; title: L10n; courseTitle?: L10n; pilots: number; max: number; /** A race is under way. */ busy: boolean; version: number; /** Local time of the last sign of life, ms. */ seen: number }

export function readListing(v: unknown, now: number, id = ''): Listing | null {
  const r = raw(v), code = typeof r.code === 'string' ? readCode(r.code) : null, s = readSetup(r);
  if (!code || code !== r.code || code.length !== CODE_LENGTH || !s || typeof r.n !== 'number' || typeof r.max !== 'number' || !(r.max >= 2 && r.max <= MAX_PILOTS) || !(r.n >= 1 && r.n <= r.max)) return null;
  return { id, code, name: cleanName(r.name), mode: s.mode, map: s.map, title: s.title, courseTitle: s.courseTitle, pilots: Math.round(r.n), max: Math.round(r.max), busy: r.busy === true, version: typeof r.v === 'number' ? r.v : 0, seen: now };
}

/** The list of open rooms, as long as somebody looks at it. */
export class Browser {
  readonly rooms = signal<Listing[]>([]);
  private off: (() => void) | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;
  private asked = 0;
  private stopped = false;
  /** Rooms by the key that announced them: nobody can speak for the room of somebody else. */
  private readonly by = new Map<string, Listing>();
  private showing: ReturnType<typeof setTimeout> | undefined;
  private readonly unwatch: () => void;
  constructor(private readonly x: Exchange) {
    this.unwatch = x.open.subscribe((n) => { if (n > 0) this.ask(); });
    void listTopic().then((topic) => {
      if (this.stopped) return;
      this.topic = topic;
      this.off = x.subscribe(topic, (m, from) => this.hear(m, from));
      this.ask();
      this.timer = setInterval(() => { this.sweep(); if (Date.now() - this.asked > ANNOUNCE * 1000) this.ask(true); }, 5000);
    });
  }
  private topic = '';
  ask(force = false): void {
    if (!this.topic || (!force && Date.now() - this.asked < 2000)) return;
    this.asked = Date.now();
    this.x.publish(this.topic, { t: 'ask' });
  }
  private hear(m: unknown, from: string): void {
    const r = raw(m), { by } = this, old = by.get(from);
    if (r.t === 'gone') { if (old && old.code === r.code) { by.delete(from); this.show(); } return; }
    if (r.t !== 'room') return;
    const l = readListing(m, Date.now(), from);
    if (!l) return;
    // Full: somebody has to go, and nobody can choose who
    if (!old && by.size >= MAX_LIST) by.delete([...by.keys()][Math.floor(Math.random() * by.size)]!);
    by.set(from, l);
    this.show();
  }
  /** Many at once are one change of the list. */
  private show(): void { this.showing ??= setTimeout(() => { this.showing = undefined; if (!this.stopped) this.rooms.value = [...this.by.values()].sort(order); }, 150); }
  private sweep(): void { const t = Date.now() - FORGET * 1000; for (const [k, x] of this.by) if (x.seen < t) { this.by.delete(k); this.show(); } }
  stop(): void { this.stopped = true; this.unwatch(); this.off?.(); clearInterval(this.timer); clearTimeout(this.showing); }
}
/** Rooms one can enter first, the fuller ones on top. A fixed order after that, so that no row moves under the pointer. */
const order = (a: Listing, b: Listing): number => Number(a.pilots >= a.max) - Number(b.pilots >= b.max) || b.pilots - a.pilots || (a.code < b.code ? -1 : 1);

export interface Card { name: string; setup: { mode: 'race' | 'free'; map: string; title: L10n; course?: string; courseTitle?: L10n }; n: number; max: number; busy: boolean; listed: boolean }

/** The door of a room: puts it on the list and lets people in who know the code. */
export class Door {
  private keys!: RoomKeys;
  private list = '';
  private knocks = KNOCKS * 4;
  private knocked = 0;
  private readonly off: (() => void)[] = [];
  private readonly pending = new Map<string, { link: RtcLink; offer: Promise<void> | null; key: string }>();
  /** Everybody who has knocked: the same note again, by a relay or by somebody who has copied it, is nothing new. */
  private readonly known = new Set<string>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private answered = -Infinity;
  private later: ReturnType<typeof setTimeout> | undefined;
  private shown = '';
  private closed = false;

  private constructor(private readonly x: Exchange, private readonly code: string, private readonly sealer: Sealer, private readonly card: () => Card, private readonly onLink: (l: Link) => void) {}
  static async open(x: Exchange, code: string, card: () => Card, onLink: (l: Link) => void): Promise<Door> {
    const d = new Door(x, code, await Sealer.create(), card, onLink);
    [d.keys, d.list] = await Promise.all([roomKeys(code), listTopic()]);
    d.off.push(x.subscribe(d.keys.topic, (box) => { void d.keys.open(box).then((m) => d.hear(raw(m))).catch((e: unknown) => console.warn('a pilot could not be let in', e)); }));
    d.off.push(x.subscribe(d.list, (m) => { if (raw(m).t === 'ask') d.announce(); }));
    d.off.push(x.open.subscribe((n) => { if (n > 0) d.announce(); }));
    d.timer = setInterval(() => d.announce(), ANNOUNCE * 1000);
    d.announce();
    return d;
  }
  /** Something on the card has changed. */
  changed(): void { const { listed, ...c } = this.card(); if (JSON.stringify([listed, c]) !== this.shown) this.announce(); }

  private announce(): void {
    if (this.closed || this.later !== undefined) return;
    this.later = setTimeout(() => {
      this.later = undefined;
      if (this.closed) return;
      this.answered = performance.now();
      const { listed, ...c } = this.card(), was = this.shown;
      this.shown = JSON.stringify([listed, c]);
      if (listed) this.x.publish(this.list, { t: 'room', v: PROTOCOL, code: this.code, name: c.name, mode: c.setup.mode, map: c.setup.map, title: c.setup.title, course: c.setup.course, courseTitle: c.setup.courseTitle, n: c.n, max: c.max, busy: c.busy });
      else if (was.startsWith('[true')) this.x.publish(this.list, { t: 'gone', code: this.code });
    }, Math.max(150 + Math.random() * 250, this.answered + ANSWER * 1000 - performance.now()));
  }

  private say(data: object): void { void this.keys.seal(data).then((box) => { if (!this.closed) this.x.publish(this.keys.topic, box); }); }
  private async hear(m: Raw): Promise<void> {
    if (this.closed || typeof m.id !== 'string' || m.id.length > 40) return;
    const { id, key } = m;
    if (m.t === 'knock' && typeof key === 'string' && key.length < 200) {
      if (this.known.has(id)) return;
      const now = performance.now();
      this.knocks = Math.min(KNOCKS * 4, this.knocks + ((now - this.knocked) / 1000) * KNOCKS);
      this.knocked = now;
      // Too many: whoever means it knocks again in a moment
      if (this.knocks < 1) return;
      this.knocks--;
      if (m.v !== PROTOCOL) { this.say({ t: 'no', to: id, why: 'version' }); return; }
      const { n, max } = this.card();
      if (n >= max) { this.say({ t: 'no', to: id, why: 'full' }); return; }
      this.known.add(id);
      if (this.known.size > 2000) for (const k of this.known) { this.known.delete(k); if (this.known.size <= 1000) break; }
      if (this.pending.size >= MAX_PENDING) this.forget(this.pending.keys().next().value!);
      const link = new RtcLink();
      this.pending.set(id, { link, offer: null, key });
      const late = setTimeout(() => this.forget(id), 30_000);
      link.ready.then(() => { clearTimeout(late); this.pending.delete(id); if (this.closed) link.close(); else this.onLink(link); }, () => { clearTimeout(late); this.pending.delete(id); });
      try {
        const box = await this.sealer.seal(key, await link.offer());
        // Said twice: a relay may lose one, the second one is ignored
        const say = (): void => { if (this.pending.has(id)) this.say({ t: 'offer', to: id, key: this.sealer.publicKey, box }); };
        say();
        setTimeout(say, 3500);
      } catch (e) { this.forget(id); throw e; }
    } else if (m.t === 'answer' && typeof m.box === 'string') {
      const p = this.pending.get(id);
      if (!p || p.offer) return;
      p.offer = this.sealer.open(p.key, m.box).then((sdp) => p.link.accept(sdp));
      try { await p.offer; } catch (e) { p.offer = null; throw e; }
    } else if (m.t === 'drop') this.forget(id);
  }
  private forget(id: string): void { this.pending.get(id)?.link.close(); this.pending.delete(id); }
  close(): void {
    if (this.closed) return;
    if (this.shown.startsWith('[true')) this.x.publish(this.list, { t: 'gone', code: this.code });
    this.closed = true;
    clearInterval(this.timer); clearTimeout(this.later);
    for (const f of this.off) f();
    for (const p of this.pending.values()) p.link.close();
    this.pending.clear();
  }
}

export type KnockError = 'offline' | 'nobody' | 'full' | 'version' | 'unreachable' | 'cancelled';
export class KnockFailed extends Error { constructor(readonly why: KnockError) { super(why); } }
export type KnockStep = 'relays' | 'asking' | 'connecting';

/** Asks at the door of a room and comes back with a connection to its host. */
export function knock(x: Exchange, code: string, step: (s: KnockStep) => void, cancel?: AbortSignal): Promise<RtcLink> {
  return new Promise((resolve, reject) => {
    const off: (() => void)[] = [], id = newId();
    let link: RtcLink | null = null, over = false, keys: RoomKeys | null = null;
    const say = (data: object): void => { const k = keys; if (k) void k.seal(data).then((box) => x.publish(k.topic, box)); };
    const end = (e: KnockError | null): void => {
      if (over) return;
      over = true;
      for (const f of off) f();
      if (!e) return;
      // The host need not wait any longer
      say({ t: 'drop', id });
      link?.close();
      reject(new KnockFailed(e));
    };
    const timer = (ms: number, fn: () => void): void => { const t = setTimeout(fn, ms); off.push(() => clearTimeout(t)); };
    if (cancel?.aborted) { end('cancelled'); return; }
    const stop = (): void => end('cancelled');
    cancel?.addEventListener('abort', stop);
    off.push(() => cancel?.removeEventListener('abort', stop));
    step('relays');
    timer(12_000, () => { if (!x.open.peek()) end('offline'); });
    void (async () => {
      const [k, sealer] = await Promise.all([roomKeys(code), Sealer.create()]);
      if (over) return;
      keys = k;
      off.push(x.subscribe(k.topic, (sealed) => { void k.open(sealed).then((data) => {
        const m = raw(data);
        if (m.to !== id || over) return;
        if (m.t === 'no') { end(m.why === 'full' ? 'full' : 'version'); return; }
        if (m.t !== 'offer' || link || typeof m.key !== 'string' || typeof m.box !== 'string') return;
        const l = (link = new RtcLink()), { key, box } = m;
        step('connecting');
        void (async () => {
          const answer = await sealer.seal(key, await l.answer(await sealer.open(key, box)));
          say({ t: 'answer', id, box: answer });
          timer(3000, () => say({ t: 'answer', id, box: answer }));
        })().catch((e: unknown) => { console.warn('offer could not be used', e); link = null; l.close(); });
        l.ready.then(() => { if (!over) { end(null); resolve(l); } }, () => { if (link === l) end('unreachable'); });
        timer(25_000, () => end('unreachable'));
      }); }));
      const ask = (): void => { if (!link) say({ t: 'knock', id, key: sealer.publicKey, v: PROTOCOL }); };
      off.push(x.open.subscribe((n) => { if (n > 0 && !link) step('asking'); }));
      ask();
      const again = setInterval(ask, 3000);
      off.push(() => clearInterval(again));
      timer(20_000, () => { if (!link) end(x.open.peek() ? 'nobody' : 'offline'); });
    })().catch((e: unknown) => { console.error(e); end('unreachable'); });
  });
}
