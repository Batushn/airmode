// A flight together with others: draws them, tells them where the own drone is, and follows the clock of the room.
import { Vector2, Vector3 } from 'three';
import { bus } from '../core/events';
import { L } from '../core/i18n';
import { COLORS, type Pilot, type RoomState, type Sample } from '../net/protocol';
import type { Room } from '../net/room';
import { S } from '../sim/gen';
import { readShared } from '../ui/garage/lib/share';
import { hud, note, pilotTags } from '../ui/hud-state';
import { smoothstep } from './maths';
import { RemotePilot } from './pilot';
import type { ExtensionFactory, Session, SessionExtension } from './session';

/** Seconds between two packets. */
const SEND = 1 / 30;
/** Nobody waits longer for the models of the others, seconds. */
const MODELS = 12;
/** Shortest time between two drones of the same pilot, seconds. Building one costs a picture or two. */
const REFIT = 1;
const up = new Vector3();
const uv = new Vector2();
const inAir = (p: Pilot): boolean => p.state === 'flying' || p.state === 'done' || p.state === 'ready';

class Online implements SessionExtension {
  readonly ownsReset = false;
  private readonly pilots = new Map<number, RemotePilot>();
  private readonly building = new Set<number>();
  /** Codes that did not become a drone: they do not on the next try either. */
  private readonly broken = new Set<string>();
  private readonly off: (() => void)[] = [];
  round: number;
  /** The flight has begun, before that the session still sets itself up. */
  private here = false;
  private sent = 0;
  private last = 0;
  private stepped = false;
  private gone = false;
  private watching = -1;
  private readonly out: Sample = { t: 0, px: 0, py: 0, pz: 0, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, throttle: 0, armed: false, crashed: false };

  constructor(private readonly s: Session, private readonly room: Room) {
    this.round = s.req.online!.round;
    room.onSample = this.hear;
    this.off.push(
      room.state.subscribe((r) => this.changed(r)),
      room.fleet.subscribe(() => this.fleet(room.state.peek())),
      bus.on('race:gate', () => { const { race } = s; if (race) room.act({ t: 'gate', round: this.round, n: race.passed, at: race.state.splits.at(-1) ?? 0 }); }),
      bus.on('race:finish', (e) => { if (s.race && !s.replay) room.act({ t: 'done', round: this.round, time: e.time, laps: e.laps }); }),
    );
    const start = bus.on('session:start', () => { start(); void this.arrived(); });
    this.off.push(start);
  }
  private readonly hear = (slot: number, x: Sample): void => { this.pilots.get(slot)?.add(x, this.room.now()); };
  /** The map stands. The others wait until this browser can also show everybody. */
  private async arrived(): Promise<void> {
    this.here = true;
    const end = performance.now() + MODELS * 1000;
    while (this.building.size && performance.now() < end && !this.gone) await new Promise((r) => setTimeout(r, 50));
    if (this.gone) return;
    try { await this.s.deps.engine.precompile(); } catch (e) { console.warn('shaders come later', e); }
    if (!this.gone) this.room.act({ t: 'loaded', round: this.round });
  }
  /** The same people race here again. */
  again(): void {
    this.round = this.room.state.peek().round;
    this.watching = -1;
    this.s.nextRound();
    void this.arrived();
  }

  clock(): number | null | undefined {
    if (this.gone || !this.s.race) return undefined;
    const { go, round, phase } = this.room.state.peek();
    return round !== this.round || go === undefined || phase !== 'race' ? null : (this.room.now() - go) / 1000;
  }
  /** The room is closed. The flight goes on alone. */
  release(): void { if (this.gone) return; this.gone = true; hud.together.value = false; this.clear(); pilotTags.length = 0; if (this.watching >= 0) { this.watching = -1; this.s.setGuest(null); } }

  private changed(r: RoomState): void {
    this.fleet(r);
    // Time is up for whoever is still on the way
    const me = r.pilots.find((p) => p.slot === this.room.me), { s } = this;
    if (this.here && r.phase === 'results' && r.round === this.round && me?.state === 'out' && s.race && s.race.state.phase !== 'finished' && !hud.result.peek() && s.course) {
      note(L('The race is over', 'Yarış bitti'));
      s.finish({ kind: 'race', online: true, map: s.req.map, drone: s.drone.name, course: s.course });
    }
  }
  private fleet(r: RoomState): void {
    if (this.gone) return;
    const wanted = new Map(r.pilots.filter((p) => p.slot !== this.room.me && p.state !== 'lobby').map((p) => [p.slot, this.room.drones.get(p.slot) ?? '']));
    for (const [slot, p] of this.pilots) if (wanted.get(slot) !== p.code) { p.dispose(); this.pilots.delete(slot); }
    for (const [slot, code] of wanted) if (code && !this.pilots.has(slot) && !this.building.has(slot) && !this.broken.has(code)) void this.build(slot, code);
  }
  /** One at a time for each seat, however fast somebody changes the drone. */
  private async build(slot: number, code: string): Promise<void> {
    this.building.add(slot);
    try {
      const { drone } = readShared(code), p = await RemotePilot.create(slot, code, drone, COLORS[slot]!, this.s.deps.engine);
      if (this.gone || this.room.drones.get(slot) !== code || !this.room.state.peek().pilots.some((x) => x.slot === slot)) p.dispose();
      else { this.pilots.set(slot, p); this.building.delete(slot); return; }
    } catch (e) { console.warn('drone of another pilot cannot be shown', e); this.broken.add(code); }
    // It has changed meanwhile
    setTimeout(() => { this.building.delete(slot); this.fleet(this.room.state.peek()); }, REFIT * 1000);
  }

  private step(dt: number): void {
    const now = this.room.now();
    for (const p of this.pilots.values()) p.step(dt, now);
    this.stepped = true;
  }
  update(_dt: number, _input: unknown, real: number): void { if (!this.gone) { this.step(real); this.watch(); } }

  draw(dt: number, _camera: Vector3): void {
    if (this.gone) return;
    const { s, room } = this, t = performance.now(), real = this.last ? Math.min(0.25, (t - this.last) / 1000) : 0;
    this.last = t;
    // In a pause the own flight stands still, the others do not
    if (!this.stepped) this.step(real);
    this.stepped = false;
    const { engine } = s.deps, { camera } = engine, state = room.state.peek();
    const guest = this.watching >= 0 ? this.pilots.get(this.watching) : undefined;
    // The camera follows another drone: the own model stands where that one flies
    if (guest) s.model.root.visible = false;
    let n = 0;
    for (const p of this.pilots.values()) {
      const who = state.pilots.find((x) => x.slot === p.slot);
      p.draw(dt || real, camera, !!who && inAir(who) && !s.replay);
      if (!p.visible || !who || p === guest) continue;
      up.copy(p.subject.pos).y += p.subject.radius + 0.12 + p.distance * 0.012;
      if (!engine.project(up, uv) || uv.x < -0.05 || uv.x > 1.05 || uv.y < -0.05 || uv.y > 1.05) continue;
      const tag = (pilotTags[n] ??= { slot: 0, name: '', color: '', x: 0, y: 0, on: 0, distance: 0 });
      n++;
      tag.slot = p.slot; tag.name = who.name; tag.color = p.color; tag.x = uv.x; tag.y = uv.y; tag.distance = p.distance;
      tag.on = smoothstep(0.8, 2.5, p.distance) * (1 - 0.6 * smoothstep(60, 220, p.distance));
    }
    pilotTags.length = n;
    this.send(t / 1000);
  }
  private send(t: number): void {
    if (t - this.sent < SEND - 0.002 || this.s.replay) return;
    this.sent = Math.max(this.sent + SEND, t - SEND);
    const st = this.s.deps.sim.state, o = this.out;
    o.t = this.room.now();
    // Held at the start, in a pause or a rewind the simulator still has a speed, but the drone does not move
    const still = this.s.race?.frozen || (o.px === st[S.px] && o.py === st[S.py] && o.pz === st[S.pz]);
    o.px = st[S.px]!; o.py = st[S.py]!; o.pz = st[S.pz]!; o.qx = st[S.qx]!; o.qy = st[S.qy]!; o.qz = st[S.qz]!; o.qw = st[S.qw]!;
    o.vx = still ? 0 : st[S.vx]!; o.vy = still ? 0 : st[S.vy]!; o.vz = still ? 0 : st[S.vz]!;
    o.throttle = st[S.fc_throttle]!; o.armed = st[S.armed]! > 0.5; o.crashed = !!this.s.crashed;
    this.room.fly(o);
  }

  /** Behind the finish the camera follows those who are still racing, the first of them. */
  private watch(): void {
    const { s } = this, r = this.room.state.peek();
    const best = hud.result.peek()?.online && r.phase === 'race' && !s.replay ? r.pilots.filter((p) => p.slot !== this.room.me && p.state === 'flying' && this.pilots.get(p.slot)?.track.known).sort((x, y) => y.passed - x.passed || x.at - y.at) : [];
    const keep = best.find((p) => p.slot === this.watching), next = keep ?? best[0], slot = next?.slot ?? -1;
    if (slot === this.watching) { const p = this.pilots.get(slot), g = this.guest; if (p && g) { g.throttle = p.track.throttle; if (p.track.jumped) s.setGuest(g); } return; }
    this.watching = slot;
    const p = this.pilots.get(slot);
    if (p) s.setGuest((this.guest = { subject: p.subject, throttle: 0, camera: 'chase' })); else { this.guest = null; s.setGuest(null); }
  }
  private guest: { subject: RemotePilot['subject']; throttle: number; camera: 'chase' } | null = null;

  reset(): void { /* the session puts the drone back */ }
  private clear(): void { for (const p of this.pilots.values()) p.dispose(); this.pilots.clear(); }
  dispose(): void {
    // Whatever way the flight ended, the others do not wait for this pilot. When the next round is on its way already it is not meant.
    if (!this.gone) this.room.act({ t: 'out', round: this.round });
    if (this.room.onSample === this.hear) this.room.onSample = null;
    for (const f of this.off) f();
    this.off.length = 0;
    this.gone = true;
    this.clear();
    pilotTags.length = 0;
  }
}

/** The flight that is running together with a room, for the interface. */
let running: Online | null = null;
export const together = (): { readonly round: number; again(): void; release(): void } | null => running;
export function online(room: Room): ExtensionFactory {
  return (s) => {
    const x = new Online(s, room), end = x.dispose.bind(x);
    x.dispose = () => { end(); if (running === x) { running = null; hud.together.value = false; } };
    hud.together.value = true;
    return (running = x);
  };
}
