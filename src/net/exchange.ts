// Where browsers find each other. A static site has no server of its own, so the first few messages between two players go through public
// Nostr relays: open message boards that pass on short signed notes to everybody who listens to the same topic. The notes are of the kind
// that is not kept (some relays do for a few minutes, so only new ones are asked for). Several relays carry every message, so one that is down or slow does not matter. Once two browsers are connected
// (link.ts) the relays are not needed any more, no flight data ever goes there.
import { signal, type ReadonlySignal } from '@preact/signals';
import { schnorr } from '@noble/secp256k1';

export interface Exchange {
  publish(topic: string, data: unknown): void;
  /** @param fn `from` is the key that signed the message, one for each visit of a page */
  subscribe(topic: string, fn: (data: unknown, from: string) => void): () => void;
  /** Number of relays that are connected right now. */
  readonly open: ReadonlySignal<number>;
}

/** All players talk to the same ones, they were picked for low delay and for letting short bursts through. */
export const RELAYS = ['wss://relay.snort.social', 'wss://relay.primal.net', 'wss://nostr.sathoarder.com', 'wss://nostrelay.circum.space', 'wss://relay.angor.io', 'wss://relay.nostr.net'];
/** Kinds from 20000 to 29999 are meant to be passed on and forgotten. */
const KIND = 24517;
/** Sockets that open late still get what was said this long ago, ms. */
const FRESH = 8000;
const MAX_CONTENT = 24_000;

const hex = (b: Uint8Array): string => { let s = ''; for (const x of b) s += x.toString(16).padStart(2, '0'); return s; };
export async function sha256(text: string): Promise<string> { return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))); }

interface Note { id: string; pubkey: string; created_at: number; kind: number; tags: string[][]; content: string; sig: string }

class Relay {
  private ws: WebSocket | null = null;
  private tries = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private closed = false;
  private since = 0;
  up = false;
  constructor(private readonly url: string, private readonly owner: Relays) { this.connect(); }

  private connect(): void {
    if (this.closed) return;
    let ws: WebSocket;
    try { ws = new WebSocket(this.url); } catch { return; }
    this.ws = ws;
    ws.onopen = () => { this.up = true; this.since = Date.now(); this.owner.opened(this); };
    ws.onmessage = (e) => { if (typeof e.data === 'string' && e.data.length < MAX_CONTENT * 2) this.owner.heard(e.data, this); };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      // One that opens and hangs up at once does not want us now
      if (this.up && Date.now() - this.since > 30_000) this.tries = 0;
      this.up = false;
      this.owner.count();
      if (!this.closed) this.timer = setTimeout(() => this.connect(), Math.min(60_000, 1500 * 2 ** this.tries++) * (0.8 + Math.random() * 0.4));
    };
  }
  send(text: string): void { if (this.up && this.ws?.readyState === 1) this.ws.send(text); }
  /** Hangs up and comes back after a while. */
  again(): void { this.ws?.close(); }
  close(): void { this.closed = true; this.up = false; clearTimeout(this.timer); const { ws } = this; this.ws = null; ws?.close(); }
}

/** Connection to all relays. It stays up while somebody holds it: the list of rooms, a room that takes new pilots. */
export class Relays implements Exchange {
  readonly open = signal(0);
  private relays: Relay[] = [];
  private readonly keys = schnorr.keygen();
  private readonly topics = new Map<string, { id: string; fns: Set<(data: unknown, from: string) => void> }>();
  private readonly seen = new Set<string>();
  private recent: { at: number; text: string }[] = [];
  private holders = 0;
  private serial = 0;
  constructor(private readonly urls: readonly string[] = RELAYS) {}

  /** Connects. Returns the function that lets go again. */
  hold(): () => void {
    if (this.holders++ === 0 && !this.relays.length) this.relays = this.urls.map((u) => new Relay(u, this));
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      if (--this.holders > 0) return;
      // The last words, e.g. that a room is closed, are signed a moment later
      setTimeout(() => { if (this.holders > 0) return; for (const r of this.relays) r.close(); this.relays = []; this.recent = []; this.count(); }, 400);
    };
  }
  opened(r: Relay): void {
    this.count();
    for (const [topic, t] of this.topics) r.send(this.request(topic, t.id));
    const now = Date.now();
    this.recent = this.recent.filter((x) => now - x.at < FRESH);
    for (const x of this.recent) r.send(x.text);
  }
  count(): void { this.open.value = this.relays.filter((r) => r.up).length; }
  private request(topic: string, id: string): string { return JSON.stringify(['REQ', id, { kinds: [KIND], '#x': [topic], limit: 0 }]); }

  heard(text: string, r: Relay): void {
    let m: unknown;
    try { m = JSON.parse(text); } catch { return; }
    if (!Array.isArray(m)) return;
    // The relay has ended a subscription, mostly because there were many at once
    if (m[0] === 'CLOSED') { if ([...this.topics.values()].some((t) => t.id === m[1])) r.again(); return; }
    if (m[0] !== 'EVENT') return;
    const n = m[2] as Partial<Note> | null;
    if (!n || typeof n.pubkey !== 'string' || typeof n.id !== 'string' || typeof n.content !== 'string' || n.content.length > MAX_CONTENT || !Array.isArray(n.tags) || this.seen.has(n.id)) return;
    this.seen.add(n.id);
    if (this.seen.size > 2000) for (const id of this.seen) { this.seen.delete(id); if (this.seen.size <= 1000) break; }
    const topic = n.tags.find((x) => Array.isArray(x) && x[0] === 'x')?.[1], t = topic === undefined ? undefined : this.topics.get(topic);
    if (!t) return;
    let data: unknown;
    try { data = JSON.parse(n.content); } catch { return; }
    for (const fn of [...t.fns]) fn(data, n.pubkey);
  }

  subscribe(topic: string, fn: (data: unknown, from: string) => void): () => void {
    let t = this.topics.get(topic);
    if (!t) {
      this.topics.set(topic, (t = { id: `a${++this.serial}`, fns: new Set() }));
      for (const r of this.relays) r.send(this.request(topic, t.id));
    }
    t.fns.add(fn);
    const { id, fns } = t;
    return () => {
      if (!fns.delete(fn) || fns.size) return;
      this.topics.delete(topic);
      for (const r of this.relays) r.send(JSON.stringify(['CLOSE', id]));
    };
  }

  publish(topic: string, data: unknown): void { void this.post(topic, JSON.stringify(data)).catch((e: unknown) => console.warn('message could not be sent', e)); }
  private async post(topic: string, content: string): Promise<void> {
    const pubkey = hex(this.keys.publicKey), created_at = Math.floor(Date.now() / 1000), tags = [['x', topic]];
    const id = await sha256(JSON.stringify([0, pubkey, created_at, KIND, tags, content]));
    const bytes = Uint8Array.from(id.match(/../g)!, (h) => parseInt(h, 16));
    const note: Note = { id, pubkey, created_at, kind: KIND, tags, content, sig: hex(await schnorr.signAsync(bytes, this.keys.secretKey)) };
    this.seen.add(id); // the own message comes back from every relay
    const text = JSON.stringify(['EVENT', note]);
    this.recent.push({ at: Date.now(), text });
    if (this.recent.length > 12) this.recent.shift();
    for (const r of this.relays) r.send(text);
  }
}

let shared: Relays | undefined;
/** One set of connections for the whole page. */
export const relays = (): Relays => (shared ??= new Relays());
