import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import type { Exchange } from '../src/net/exchange';
import { signal } from '@preact/signals';
import type { Link } from '../src/net/link';
import { Browser, readListing } from '../src/net/meet';
import { cleanName, ranking, readGuest, readHost, readSample, readState, SAMPLE, writeSample, type Pilot, type Sample, type Setup } from '../src/net/protocol';
import { GuestRoom, HostRoom, LAST_CALL, LEAD } from '../src/net/room';
import { newCode, readCode, roomKeys, Sealer } from '../src/net/secret';
import { SharedClock, Track } from '../src/net/track';
import { Race } from '../src/game/race';
import type { CourseDef, ResolvedGate } from '../src/core/types';
import { Matrix4 } from 'three';

const sample = (o: Partial<Sample> = {}): Sample => ({ t: 0, px: 0, py: 0, pz: 0, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, throttle: 0, armed: true, crashed: false, ...o });

describe('codes', () => {
  it('makes codes that can be read back, alone, in lower case, spaced and inside a link', () => {
    for (let i = 0; i < 200; i++) {
      const c = newCode();
      expect(c).toMatch(/^[2-9A-HJKMNP-Z]{6}$/);
      expect(readCode(c.toLowerCase())).toBe(c);
      expect(readCode(` ${c.slice(0, 3)} ${c.slice(3)} `)).toBe(c);
      expect(readCode(`https://example.org/airmode/#room=${c}`)).toBe(c);
    }
    for (const bad of ['', 'ABC', 'ABCDEFG', 'ABC10O', '#room=', 'https://example.org/', 'ÄBCDEF']) expect(readCode(bad)).toBeNull();
  });
  it('locks what is said at a room for those who know its code', async () => {
    const [a, b, c] = await Promise.all([roomKeys('K7M2QX'), roomKeys('K7M2QX'), roomKeys('K7M2QY')]);
    expect(a.topic).toHaveLength(40); expect(a.topic).toBe(b.topic); expect(c.topic).not.toBe(a.topic);
    const box = await a.seal({ t: 'knock', id: 'x' });
    expect(box).not.toMatch(/knock|K7M2QX/);
    expect(await b.open(box)).toEqual({ t: 'knock', id: 'x' });
    for (const bad of [box.slice(1), 'x', '', null, 5, { t: 'offer' }]) expect(await b.open(bad)).toBeNull();
    expect(await c.open(box)).toBeNull();
  });
  it('seals for one reader only', async () => {
    const [a, b, c] = await Promise.all([Sealer.create(), Sealer.create(), Sealer.create()]);
    const box = await a.seal(b.publicKey, 'candidate 192.0.2.1');
    expect(box).not.toContain('192');
    expect(await b.open(a.publicKey, box)).toBe('candidate 192.0.2.1');
    await expect(c.open(a.publicKey, box)).rejects.toThrow();
    await expect(b.open(a.publicKey, `${box.slice(0, -6)}AAAA==`)).rejects.toThrow();
    await expect(b.open(a.publicKey, 'nonsense')).rejects.toThrow();
  });
});

describe('what strangers send', () => {
  it('names cannot break the page', () => {
    expect(cleanName('  Ali\n\tVeli  ')).toBe('AliVeli');
    expect(cleanName('‮evil​')).toBe('evil');
    expect(cleanName('ㅤ')).toBe('Pilot');
    expect(cleanName(42)).toBe('Pilot');
    expect([...cleanName('🚁'.repeat(80))].length).toBe(18);
    expect(cleanName('Şahin Ğöç')).toBe('Şahin Ğöç');
    expect(cleanName('Z̀́̂̃̄̅algo').length).toBeLessThan(8);
  });
  it('garbage is no message', () => {
    for (const x of [null, 1, 'x', [], {}, { t: 'nope' }, { t: 'state' }, { t: 'state', state: { phase: 'lobby' } }]) { expect(readGuest(x)).toBeNull(); expect(readHost(x)).toBeNull(); }
    expect(readGuest({ t: 'gate', round: 1, n: -5, at: NaN })).toEqual({ t: 'gate', round: 1, n: 0, at: 0 });
    expect(readGuest({ t: 'hello', v: 1, name: 'A', drone: 'B', code: '<script>' })).toMatchObject({ code: '' });
    expect(readGuest({ t: 'done', round: 1, time: 1e99, laps: ['x', 3] })).toEqual({ t: 'done', round: 1, time: 36000, laps: [0, 3] });
  });
  it('a state is copied field by field', () => {
    const s = readState({ phase: 'race', round: 2, max: 99, listed: 1, evil: true, setup: { mode: 'race', map: 'konak', course: 'main', title: { en: 'Konak' }, laps: 900 }, pilots: [{ slot: 1, state: 'flying', name: 'x', passed: 3, ghost: 1 }, { slot: 1, state: 'done' }, 7, { state: 'done' }] })!;
    expect(s.max).toBe(8); expect(s.listed).toBe(false); expect(s.setup.laps).toBe(50); expect(s.setup.title).toEqual({ en: 'Konak', tr: 'Konak' });
    expect(s.pilots).toHaveLength(1); expect(JSON.stringify(s)).not.toMatch(/evil|ghost/);
    expect(readState({ phase: 'race', setup: { mode: 'race', map: '../../x', course: 'main' }, pilots: [] })).toBeNull();
  });
  it('listings need a real code and real seats', () => {
    const ok = { t: 'room', v: 1, code: 'K7M2QX', name: 'Ali', mode: 'race', map: 'konak', course: 'main', title: { en: 'Konak', tr: 'Konak' }, n: 2, max: 4, busy: false };
    expect(readListing(ok, 5)).toMatchObject({ code: 'K7M2QX', pilots: 2, max: 4, seen: 5 });
    for (const bad of [{ code: 'k7m2qx' }, { code: 'K7M2Q' }, { n: 5 }, { n: 0 }, { max: 50 }, { mode: 'x' }, { map: 3 }]) expect(readListing({ ...ok, ...bad }, 0)).toBeNull();
  });
});

describe('flight data', () => {
  it('survives the packet', () => {
    const v = new DataView(new ArrayBuffer(SAMPLE * 2)), q = new Quaternion().setFromAxisAngle(new Vector3(1, 2, 3).normalize(), 2);
    const s = sample({ t: 123456.7, px: -412.5, py: 33.25, pz: 1020.125, qx: q.x, qy: q.y, qz: q.z, qw: q.w, vx: -31.4, vy: 5, vz: 60, throttle: 0.5, armed: true, crashed: true });
    writeSample(v, SAMPLE, 3, s);
    const r = readSample(v, SAMPLE)!;
    expect(r.slot).toBe(3); expect(r.sample.t).toBe(123456); expect(r.sample.px).toBe(-412.5); expect(r.sample.vx).toBeCloseTo(-31.4, 2); expect(r.sample.throttle).toBeCloseTo(0.5, 2);
    expect(Math.abs(new Quaternion(r.sample.qx, r.sample.qy, r.sample.qz, r.sample.qw).dot(q))).toBeGreaterThan(0.99999);
    expect(r.sample.armed && r.sample.crashed).toBe(true);
  });
  it('refuses numbers that are no drone', () => {
    const v = new DataView(new ArrayBuffer(SAMPLE));
    expect(readSample(v, 0)).toBeNull(); // no attitude
    writeSample(v, 0, 1, sample({ px: NaN })); expect(readSample(v, 0)).toBeNull();
    writeSample(v, 0, 1, sample({ py: 1e9 })); expect(readSample(v, 0)).toBeNull();
    writeSample(v, 0, 9, sample()); expect(readSample(v, 0)).toBeNull();
    writeSample(v, 0, 1, sample()); expect(readSample(v, 1)).toBeNull();
  });
});

describe('motion of the others', () => {
  /** A circle of 20 m at 20 m/s, 30 packets a second, each late by `late()`. */
  function fly(late: () => number, loss = 0): { worst: number; jerk: number; lag: number } {
    const at = (t: number): Vector3 => new Vector3(20 * Math.cos(t), 5, 20 * Math.sin(t)), track = new Track();
    const mail: { due: number; s: Sample }[] = [];
    let worst = 0, jerk = 0, next = 0, seed = 7;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const prev = new Vector3();
    for (let f = 0; f < 60 * 12; f++) {
      const now = (f * 1000) / 60;
      while (next <= now) {
        const t = next / 1000, p = at(t);
        if (rnd() >= loss) mail.push({ due: next + late(), s: sample({ t: next, px: p.x, py: p.y, pz: p.z, vx: -20 * Math.sin(t), vz: 20 * Math.cos(t) }) });
        next += 1000 / 30;
      }
      for (let i = mail.length - 1; i >= 0; i--) if (mail[i]!.due <= now) track.add(mail.splice(i, 1)[0]!.s, now);
      if (!track.update(1 / 60, now) || now < 4000) { prev.copy(track.pos); continue; }
      worst = Math.max(worst, track.pos.distanceTo(at(now / 1000 - track.delay)));
      jerk = Math.max(jerk, Math.abs(track.pos.distanceTo(prev) - 20 / 60));
      prev.copy(track.pos);
    }
    return { worst, jerk, lag: track.delay };
  }
  it('is smooth and close behind on a good line', () => { const r = fly(() => 20); expect(r.worst).toBeLessThan(0.15); expect(r.jerk).toBeLessThan(0.02); expect(r.lag).toBeLessThan(0.08); });
  it('stays smooth with uneven delay and lost packets', () => {
    let n = 0;
    const r = fly(() => 40 + ((n++ * 37) % 50), 0.08);
    expect(r.worst).toBeLessThan(0.5); expect(r.jerk).toBeLessThan(0.12); expect(r.lag).toBeLessThan(0.16);
  });
  it('does not fly through a wall on a reset', () => {
    const tr = new Track();
    for (let i = 0; i < 10; i++) tr.add(sample({ t: i * 33, px: i * 0.3, vx: 9 }), i * 33);
    for (let i = 10; i < 20; i++) tr.add(sample({ t: i * 33, px: 200 }), i * 33);
    let between = 0, jumps = 0;
    for (let now = 200; now < 700; now += 16) { tr.update(0.016, now); if (tr.pos.x > 10 && tr.pos.x < 190) between++; if (tr.jumped) jumps++; }
    expect(between).toBe(0); expect(jumps).toBe(1); expect(tr.pos.x).toBe(200);
  });
  it('stops soon when nothing comes any more, and ignores times from tomorrow', () => {
    const tr = new Track();
    for (let i = 0; i < 10; i++) tr.add(sample({ t: i * 33, px: i, vx: 30 }), i * 33);
    tr.add(sample({ t: 1e8, px: 5000 }), 330);
    for (let now = 330; now < 5000; now += 16) tr.update(0.016, now);
    expect(tr.pos.x).toBeLessThan(17); expect(tr.silence).toBeGreaterThan(4);
  });
  it('agrees on the time in spite of slow answers', () => {
    const c = new SharedClock(), offset = 91234;
    for (let i = 0; i < 30; i++) { const sent = i * 500, there = 20 + ((i * 17) % 90), back = 20 + ((i * 29) % 60); c.add(sent, sent + there + offset, sent + there + back); }
    expect(Math.abs(c.now(20000) - (20000 + offset))).toBeLessThan(12);
  });
});

/** Two ends that hear each other after a moment, like the real thing. */
function wire(delay = 5): [Link, Link] {
  const make = (): Link & { other: Link | null; open: boolean; early: unknown[] | null } => ({
    other: null, open: true, early: [], waiting: 0, onMessage: () => {}, onFast: () => {}, onClose: () => {},
    listen() { const e = this.early; this.early = null; for (const m of e ?? []) this.onMessage(m); },
    send(m: object) { const o = this.other as ReturnType<typeof make>, text = JSON.stringify(m); if (this.open) setTimeout(() => { if (!o.open) return; if (o.early) o.early.push(JSON.parse(text)); else o.onMessage(JSON.parse(text)); }, delay); },
    sendFast(d: Uint8Array<ArrayBuffer>) { const o = this.other as ReturnType<typeof make>, c = d.slice(); if (this.open) setTimeout(() => { if (o.open) o.onFast(c); }, delay); },
    close() { if (!this.open) return; this.open = false; const o = this.other as ReturnType<typeof make>; this.onClose(); setTimeout(() => o.close(), delay); },
  });
  const a = make(), b = make();
  a.other = b; b.other = a;
  return [a, b];
}
const RACE: Setup = { mode: 'race', map: 'konak', title: { en: 'Konak', tr: 'Konak' }, course: 'main', courseTitle: { en: 'Race', tr: 'Yarış' } };

describe('a room', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] }); });
  afterEach(() => { vi.useRealTimers(); });
  const clock = (): number => performance.now();
  const host = (o: Partial<ConstructorParameters<typeof HostRoom>[0]> = {}): HostRoom => new HostRoom({ code: 'K7M2QX', name: 'Ali', drone: 'Five', droneCode: 'AM1-host', setup: RACE, max: 4, listed: true, clock, ...o });
  async function join(h: HostRoom, name: string, drift = 0): Promise<{ room: GuestRoom; link: Link; far: Link }> {
    const [a, b] = wire();
    h.add(a);
    const p = GuestRoom.enter(h.code, b, { name, drone: 'Whoop', code: `AM1-${name}` }, () => clock() + drift);
    p.catch(() => {});
    await vi.advanceTimersByTimeAsync(400);
    return { room: await p, link: b, far: a };
  }
  const of = (r: { state: { value: { pilots: Pilot[] } } }, slot: number): Pilot => r.state.value.pilots.find((p) => p.slot === slot)!;

  it('seats guests, tells everybody, gives a double name a number', async () => {
    const h = host(), a = await join(h, 'Ali'), b = await join(h, 'Can', 5e6);
    await vi.advanceTimersByTimeAsync(3000);
    expect(a.room.me).toBe(1); expect(b.room.me).toBe(2);
    expect(a.room.state.value.pilots.map((p) => p.name)).toEqual(['Ali', 'Ali 2', 'Can']);
    expect([...b.room.drones.values()].sort()).toEqual(['AM1-Ali', 'AM1-Can', 'AM1-host']);
    expect(Math.abs(b.room.now() - h.now())).toBeLessThan(8);
    h.leave();
  });
  it('races: load, wait, common start, places, points, again', async () => {
    const h = host(), a = (await join(h, 'Bo')).room, b = (await join(h, 'Can')).room;
    h.start();
    await vi.advanceTimersByTimeAsync(200);
    expect(of(a, 1).state).toBe('loading');
    h.act({ t: 'loaded', round: 1 }); a.act({ t: 'loaded', round: 1 });
    await vi.advanceTimersByTimeAsync(300);
    expect(h.state.value.phase).toBe('loading');
    b.act({ t: 'loaded', round: 1 });
    await vi.advanceTimersByTimeAsync(300);
    expect(b.state.value.phase).toBe('race');
    expect(a.state.value.go! - a.now()).toBeGreaterThan((LEAD - 0.7) * 1000);
    a.act({ t: 'gate', round: 1, n: 2, at: 8 }); b.act({ t: 'gate', round: 1, n: 2, at: 7.5 }); b.act({ t: 'gate', round: 7, n: 9, at: 1 });
    await vi.advanceTimersByTimeAsync(300);
    expect(ranking(a.state.value.pilots).map((p) => p.slot)).toEqual([2, 1, 0]);
    b.act({ t: 'done', round: 1, time: 30, laps: [15, 15] });
    await vi.advanceTimersByTimeAsync(300);
    expect(a.state.value.end).toBeGreaterThan(a.now());
    a.act({ t: 'done', round: 1, time: 29.5, laps: [14, 15.5] });
    await vi.advanceTimersByTimeAsync(LAST_CALL * 1000 + 1000);
    expect(h.state.value.phase).toBe('results');
    expect(ranking(b.state.value.pilots).map((p) => [p.slot, p.points, p.state])).toEqual([[1, 10, 'done'], [2, 8, 'done'], [0, 0, 'out']]);
    h.start();
    await vi.advanceTimersByTimeAsync(200);
    expect(of(a, 1)).toMatchObject({ state: 'loading', passed: 0, points: 10 });
    expect(of(a, 1).time).toBeUndefined();
    h.leave();
  });
  it('does not wait forever for a slow map, and lets the slow one in late', async () => {
    const h = host(), a = (await join(h, 'Bo')).room;
    h.start(); h.act({ t: 'loaded', round: 1 });
    await vi.advanceTimersByTimeAsync(41_000);
    expect(h.state.value.phase).toBe('race'); expect(of(h, 1).state).toBe('loading');
    a.act({ t: 'loaded', round: 1 });
    await vi.advanceTimersByTimeAsync(300);
    expect(of(h, 1).state).toBe('flying');
    h.leave();
  });
  it('is full when it is full, and refuses other versions', async () => {
    const h = host({ max: 2 });
    await join(h, 'Bo');
    await expect(join(h, 'Can')).rejects.toThrow();
    const [a, b] = wire(), g = host();
    g.add(a);
    const heard: unknown[] = []; b.onMessage = (m) => heard.push(m); b.listen();
    b.send({ t: 'hello', v: 999, name: 'x', drone: 'y', code: 'AM1-z' });
    await vi.advanceTimersByTimeAsync(500);
    expect(heard).toEqual([{ t: 'closed' }]); expect(g.state.value.pilots).toHaveLength(1);
    h.leave(); g.leave();
  });
  it('hands flight data on, with the true seat, and not back to the sender', async () => {
    const h = host(), a = (await join(h, 'Bo')), b = (await join(h, 'Can')).room;
    const atHost: number[] = [], atA: number[] = [], atB: [number, number][] = [];
    h.onSample = (s) => atHost.push(s); a.room.onSample = (s) => atA.push(s); b.onSample = (s, x) => atB.push([s, x.px]);
    a.room.me = 0; // pretends to be the host
    a.room.fly(sample({ px: 7 }));
    await vi.advanceTimersByTimeAsync(100);
    expect(atHost).toEqual([1]); expect(atB).toEqual([[1, 7]]); expect(atA).toEqual([]);
    a.link.sendFast(new Uint8Array(5)); a.link.sendFast(new Uint8Array(SAMPLE * 2));
    await vi.advanceTimersByTimeAsync(100);
    expect(atHost).toEqual([1]);
    h.leave();
  });
  it('notices who is gone, removes who is not wanted, and says goodbye', async () => {
    const h = host(), a = await join(h, 'Bo'), b = await join(h, 'Can'), why: string[] = [];
    a.room.onEnd = (x) => why.push(`a ${x}`); b.room.onEnd = (x) => why.push(`b ${x}`);
    h.kick(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(why).toEqual(['a kicked']); expect(h.state.value.pilots.map((p) => p.slot)).toEqual([0, 2]);
    h.leave();
    await vi.advanceTimersByTimeAsync(500);
    expect(why).toEqual(['a kicked', 'b closed']);
  });
  it('ends the race when the last one flying leaves', async () => {
    const h = host(), a = await join(h, 'Bo');
    h.start(); h.act({ t: 'loaded', round: 1 }); a.room.act({ t: 'loaded', round: 1 });
    await vi.advanceTimersByTimeAsync(300);
    h.act({ t: 'done', round: 1, time: 20, laps: [] });
    a.room.leave();
    await vi.advanceTimersByTimeAsync(500);
    expect(h.state.value.phase).toBe('results'); expect(h.state.value.pilots).toHaveLength(1);
    h.leave();
  });
  it('sends a map of the host in pieces', async () => {
    const h = host(), a = (await join(h, 'Bo')).room, packed = `1.${'x'.repeat(50_000)}y`;
    h.choose({ ...RACE, map: 'user-1', own: 42 }, packed);
    await vi.advanceTimersByTimeAsync(300);
    const p = a.map(a.state.value.setup.own!);
    await vi.advanceTimersByTimeAsync(300);
    expect(await p).toBe(packed);
    h.leave();
  });
  it('sends away who does not say hello, and hands on a new drone only now and then', async () => {
    const h = host(), [a, b] = wire(), g = await join(h, 'Bo');
    h.add(a);
    let shut = false; b.onClose = () => { shut = true; };
    const chat = setInterval(() => b.send({ t: 'hm' }), 2000);
    await vi.advanceTimersByTimeAsync(12_000);
    clearInterval(chat);
    expect(shut).toBe(true); expect(h.state.value.pilots).toHaveLength(2);
    const before = h.fleet.value;
    for (let i = 0; i < 20; i++) g.room.act({ t: 'drone', name: `D${i}`, code: `AM1-${i}` });
    await vi.advanceTimersByTimeAsync(4000);
    expect(h.fleet.value - before).toBeLessThanOrEqual(2); expect(h.drones.get(1)).toBe('AM1-19'); expect(of(h, 1).drone).toBe('D19');
    h.leave();
  });
  it('is not confused by news from the round before', async () => {
    const h = host(), a = (await join(h, 'Bo')).room;
    h.start(); h.act({ t: 'loaded', round: 1 }); a.act({ t: 'loaded', round: 1 });
    await vi.advanceTimersByTimeAsync(300);
    h.choose({ ...RACE, map: 'galata' }); expect(h.state.value.setup.map).toBe('konak');
    h.finish(); h.choose({ ...RACE, map: 'galata' }); h.start();
    a.act({ t: 'out', round: 1 }); a.act({ t: 'loaded', round: 1 });
    await vi.advanceTimersByTimeAsync(300);
    expect(of(a, 1).state).toBe('loading'); expect(a.state.value.setup.map).toBe('galata');
    a.act({ t: 'out', round: 2 });
    await vi.advanceTimersByTimeAsync(300);
    expect(of(a, 1).state).toBe('out');
    h.leave();
  });
  it('gives no points for a race against nobody, and waits anew when the first ready one has left', async () => {
    const h = host();
    h.start(); h.act({ t: 'loaded', round: 1 });
    await vi.advanceTimersByTimeAsync(7000);
    const a = (await join(h, 'Bo')).room;
    h.act({ t: 'done', round: 1, time: 20, laps: [] });
    expect(h.state.value.phase).toBe('results'); expect(of(h, 0).points).toBe(0);
    h.start(); h.act({ t: 'loaded', round: 2 }); h.act({ t: 'out', round: 2 });
    const b = await join(h, 'Can');
    await vi.advanceTimersByTimeAsync(45_000);
    b.room.act({ t: 'enter' }); await vi.advanceTimersByTimeAsync(50);
    a.act({ t: 'loaded', round: 2 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(h.state.value.phase).toBe('loading');
    h.leave();
  });
  it('tells two long names apart', async () => {
    const long = 'Ahmet Can Yildirim', h = host({ name: long }), a = (await join(h, long)).room;
    await vi.advanceTimersByTimeAsync(300);
    expect(new Set(a.state.value.pilots.map((p) => p.name)).size).toBe(2);
    h.leave();
  });
  it('stops listening to somebody who floods it', async () => {
    const h = host(), a = await join(h, 'Bo');
    for (let i = 0; i < 500; i++) a.link.send({ t: 'name', name: `n${i}` });
    await vi.advanceTimersByTimeAsync(500);
    expect(h.state.value.pilots).toHaveLength(1);
    h.leave();
  });
});

describe('the list', () => {
  it('shows rooms, forgets closed ones, survives garbage, lets nobody speak for others', async () => {
    const open = signal(1), subs = new Map<string, (d: unknown, from: string) => void>(), sent: unknown[] = [];
    const x: Exchange = { open, publish: (_t, d) => sent.push(d), subscribe: (t, fn) => { subs.set(t, fn); return () => subs.delete(t); } };
    const b = new Browser(x), wait = (): Promise<void> => new Promise((r) => { setTimeout(r, 200); });
    await vi.waitFor(() => expect(subs.size).toBe(1));
    expect(sent).toContainEqual({ t: 'ask' });
    const say = [...subs.values()][0]!, r = { t: 'room', v: 1, code: 'K7M2QX', name: 'Ali', mode: 'free', map: 'konak', title: { en: 'Konak' }, n: 1, max: 4 };
    say(r, 'k1'); say({ ...r, code: 'AAAAAA', n: 3 }, 'k2'); say({ ...r, code: 'BBBBBB', n: 4 }, 'k3'); say(null, 'k4'); say({ t: 'room' }, 'k4'); say({ ...r, name: 'Ali B' }, 'k1');
    await wait();
    expect(b.rooms.value.map((l) => [l.code, l.name])).toEqual([['AAAAAA', 'Ali'], ['K7M2QX', 'Ali B'], ['BBBBBB', 'Ali']]);
    say({ t: 'gone', code: 'AAAAAA' }, 'k9'); say({ ...r, code: 'AAAAAA', n: 4, name: 'Evil' }, 'k9');
    await wait();
    expect(b.rooms.value.filter((l) => l.code === 'AAAAAA').map((l) => l.name).sort()).toEqual(['Ali', 'Evil']);
    say({ t: 'gone', code: 'AAAAAA' }, 'k2');
    for (let i = 0; i < 300; i++) say({ ...r, name: `f${i}` }, `flood${i}`);
    await wait();
    expect(b.rooms.value.length).toBeLessThanOrEqual(80); expect(b.rooms.value.some((l) => l.name === 'Ali' && l.code === 'AAAAAA')).toBe(false);
    b.stop();
    expect(subs.size).toBe(0);
  });
});

describe('a race on a common clock', () => {
  const course = { id: 'c', name: { en: '', tr: '' }, kind: 'sprint', laps: 1, gates: [{}, {}], medals: { bronze: 9, silver: 8, gold: 7, author: 6 } } as unknown as CourseDef;
  const gate = (z: number): ResolvedGate => { const matrix = new Matrix4().makeTranslation(0, 0, z); return { matrix, inverse: matrix.clone().invert(), size: [4, 4], kind: 'gate', both: false } as unknown as ResolvedGate; };
  it('starts for everybody at once, armed or not, and does not wait for a pause', () => {
    const said: string[] = [], r = new Race(course, [gate(-50), gate(-100)], ((t: string, e?: { n?: number }) => said.push(e?.n === undefined ? t : `${t} ${e.n}`)) as never);
    const still = new Vector3(), step = (dt: number): void => r.update(dt, still, still, { armed: false });
    r.follow(null); step(0.1); expect(r.state.phase).toBe('staging');
    r.follow(-5); step(0.1); expect(r.state.phase).toBe('staging');
    for (let t = -3; t < 0.02; t += 0.05) { r.follow(t); step(0.05); }
    expect(r.state.phase).toBe('running');
    expect(said.filter((x) => x.startsWith('race:countdown'))).toEqual(['race:countdown 3', 'race:countdown 2', 'race:countdown 1', 'race:countdown 0']);
    r.follow(20); step(0.016); expect(r.state.time).toBeCloseTo(20.016, 2);
    r.follow(undefined); r.restart(); step(1); expect(r.state.phase).toBe('staging');
  });
  it('comes late into a running race with the clock on', () => {
    const r = new Race(course, [gate(-50), gate(-100)], (() => {}) as never), p = new Vector3();
    for (let i = 0; i < 3; i++) { r.follow(12 + i * 0.016); r.update(0.016, p, p, { armed: true }); }
    expect(r.state.phase).toBe('running'); expect(r.state.time).toBeGreaterThan(11.9);
  });
});
