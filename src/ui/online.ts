// Flying together, from the side of the interface: the room this browser is in, how one gets in and out, and what happens when the host starts.
import { batch, computed, effect, signal } from '@preact/signals';
import { app } from '../core/app';
import { L } from '../core/i18n';
import { back, go, paused, route, setSetting, settings, userMaps } from '../core/store';
import type { DroneConfig, L10n, MapDef } from '../core/types';
import { relays, sha256 } from '../net/exchange';
import { Door, knock, KnockFailed, type KnockError, type KnockStep } from '../net/meet';
import { cleanName, type Setup } from '../net/protocol';
import { GuestRoom, HostRoom, mine, type EndReason, type Room } from '../net/room';
import { newCode, readCode } from '../net/secret';
import { together } from '../game/online';
import { allMaps, currentDrone, infoOf, launch, mapInfo, type MapInfo } from './content';
import { shareCode } from './garage/lib/share';
import { hud, resetHud } from './hud-state';
import { confirm, toast } from './kit';
import { track } from '../game/stats';

export const room = signal<Room | null>(null);
export const me = computed(() => (room.value ? mine(room.value) : undefined));
export const hostName = computed(() => room.value?.state.value.pilots.find((p) => p.slot === 0)?.name ?? '');
/** On the way into a room. */
export const entering = signal<{ code: string; step: KnockStep | 'seat' } | null>(null);
export const failed = signal<{ code: string; why: KnockError } | null>(null);
/** A browser without these cannot play together, e.g. a page that was opened without https. */
export const possible = typeof RTCPeerConnection === 'function' && typeof WebSocket === 'function' && !!globalThis.crypto?.subtle;

let door: Door | null = null;
let let_go: (() => void) | null = null;
let ticket: AbortController | null = null;
let quiet: (() => void)[] = [];

/** Only what can be seen: how it is tuned is nobody's business, and every change of a slider would build the drone anew for everybody. */
const look = (d: DroneConfig): string => shareCode({ ...d, tune: {}, overrides: undefined, sliders: undefined, profiles: undefined });
const pilot = (): string => cleanName(settings.peek().pilot_name);
function rename(): void { const r = room.peek(); if (r) r.act({ t: 'name', name: pilot() }); }
export function setName(name: string): void { setSetting('pilot_name', name); }

// ───────────────────────── what is flown

export interface Choice { mode: 'race' | 'free'; map: string; course?: string; laps?: number }
/** The last choice stays for the next room. */
export const choice = signal<Choice>({ mode: 'race', map: '' });
let serial = Math.floor(Math.random() * 1e8) + 1;
/** Fills in what is missing and what no longer exists. */
export function settle(c: Choice): Choice {
  const maps = allMaps.peek(), map = maps.find((m) => m.id === c.map) ?? maps.find((m) => m.courses.length > 0) ?? maps[0];
  if (!map) return c;
  const course = map.courses.find((x) => x.id === c.course) ?? map.courses[0];
  if (c.mode === 'free' || !course) return { mode: 'free', map: map.id };
  return { mode: 'race', map: map.id, course: course.id, ...(c.laps !== undefined && course.laps > 1 && c.laps !== course.laps && { laps: c.laps }) };
}
/** The own map as it was when it was packed: the designer puts a new object in its place with every change. */
let packedFrom: MapDef | undefined;
async function prepare(c: Choice): Promise<{ setup: Setup; packed: string | null; from?: MapDef }> {
  const x = settle(c), map = mapInfo(x.map)!, course = map.courses.find((k) => k.id === x.course);
  const setup: Setup = { mode: x.mode, map: map.id, title: map.name, ...(course && { course: course.id, courseTitle: course.name }), ...(x.laps && { laps: x.laps }) };
  if (!map.user) return { setup, packed: null };
  const { packMap } = await import('../editor/codec'), from = await map.load();
  return { setup: { ...setup, own: serial++ }, packed: packMap(from), from };
}
/** The host picks another flight. */
let choosing: Promise<void> = Promise.resolve();
export function choose(c: Choice): Promise<void> { return (choosing = pick(c)); }
async function pick(c: Choice): Promise<void> {
  const r = room.peek();
  const next = settle(c);
  choice.value = next;
  if (!(r instanceof HostRoom)) return;
  try { const p = await prepare(next); if (room.peek() === r && choice.peek() === next && r.between) { r.choose(p.setup, p.packed); packedFrom = p.from; } }
  catch (e) { console.error(e); toast(L('This map cannot be flown together.', 'Bu harita birlikte uçulamıyor.'), { kind: 'error' }); }
}
/** The host starts what is chosen, with an own map as it is now. */
export async function begin(): Promise<void> {
  const r = room.peek();
  if (!(r instanceof HostRoom)) return;
  await choosing;
  const { setup } = r.state.peek();
  if (setup.own) {
    const now = userMaps.peek().find((m) => m.id === setup.map);
    if (!now?.courses.some((k) => k.id === setup.course) && !(now && setup.mode === 'free')) { await choose(choice.peek()); toast(L('This map or its course is gone. Another one is chosen, look at it first.', 'Bu harita ya da parkuru artık yok. Başkası seçildi, önce ona bak.'), { kind: 'warn', time: 7000 }); return; }
    if (now !== packedFrom) await choose(choice.peek());
  }
  if (room.peek() === r) r.start();
}

// ───────────────────────── in and out

/** Address that leads into the room. */
export const inviteLink = (code: string): string => { const u = new URL(location.href); u.search = ''; u.hash = `room=${code}`; return u.href; };

export async function openRoom(o: { max: number; listed: boolean }): Promise<void> {
  const drone = currentDrone.peek();
  if (!drone || room.peek() || entering.peek()) return;
  failed.value = null;
  const p = await prepare(choice.peek()), code = newCode();
  const r = new HostRoom({ code, name: pilot(), drone: drone.name, droneCode: look(drone), setup: p.setup, max: o.max, listed: o.listed });
  r.packed = p.packed; packedFrom = p.from;
  let_go = relays().hold();
  attach(r);
  try {
    const d = await Door.open(relays(), code, () => { const s = r.state.peek(); return { name: s.pilots[0]?.name ?? 'Pilot', setup: s.setup, n: s.pilots.length, max: s.max, busy: s.phase === 'race' || s.phase === 'loading', listed: s.listed }; }, (l) => r.add(l));
    if (room.peek() !== r) { d.close(); return; }
    door = d;
    quiet.push(r.state.subscribe(() => d.changed()));
    track('online_room', { action: 'open', listed: o.listed, max: o.max });
  } catch (e) { console.error(e); track('online_room', { action: 'open_failed' }); r.leave(); toast(L('The room could not be opened.', 'Oda açılamadı.'), { kind: 'error' }); }
}

export async function enterRoom(code: string): Promise<void> {
  const drone = currentDrone.peek();
  if (!drone || entering.peek() || room.peek()?.code === code) return;
  if (!possible) { failed.value = { code, why: 'unreachable' }; return; }
  const own = room.peek();
  if (own?.host && own.state.peek().pilots.length > 1 && !(await confirm({ title: L('Close your room?', 'Odan kapatılsın mı?'), text: L('You are on the way into another one. Everybody in yours is sent out.', 'Başka bir odaya giriyorsun. Senin odandaki herkes çıkarılır.'), yes: L('Close it', 'Kapat'), danger: true }))) return;
  room.peek()?.leave();
  const stop = (ticket = new AbortController()), hold = relays().hold();
  batch(() => { failed.value = null; entering.value = { code, step: 'relays' }; });
  try {
    const link = await knock(relays(), code, (step) => { if (ticket === stop) entering.value = { code, step }; }, stop.signal);
    if (ticket !== stop) { link.close(); return; }
    entering.value = { code, step: 'seat' };
    const r = await GuestRoom.enter(code, link, { name: pilot(), drone: drone.name, code: look(drone) }).catch(() => { throw new KnockFailed('full'); });
    if (ticket !== stop) { r.leave(); return; }
    entering.value = null;
    attach(r);
    track('online_room', { action: 'join' });
  } catch (e) {
    if (ticket !== stop) return;
    const why = e instanceof KnockFailed ? e.why : 'unreachable';
    if (why !== 'cancelled') track('online_room', { action: 'join_failed', why });
    batch(() => { entering.value = null; if (why !== 'cancelled') failed.value = { code, why }; });
  } finally { hold(); if (ticket === stop) ticket = null; }
}
export function cancelEnter(): void { const x = ticket; ticket = null; entering.value = null; x?.abort(); }

/** Came through an invitation on the very first visit: the setup is done first, so that nobody is thrown into a race out of it. */
export const invited = signal<string | null>(null);
export function acceptInvite(): void { const code = invited.peek(); if (!code) return; invited.value = null; go('online'); void enterRoom(code); }

/** `#room=CODE` in the address. True when it was one: the room screen is open and on its way in. */
export function followInvite(): boolean {
  const code = readCode(location.hash);
  if (!/[#&]room=/.test(location.hash)) return false;
  history.replaceState(null, '', location.pathname + location.search);
  if (!code) { toast(L('This invitation is damaged. Ask for the code of the room.', 'Bu davet bozuk. Odanın kodunu iste.'), { kind: 'error', time: 7000 }); return false; }
  if (!settings.peek().seen_intro) { invited.value = code; return true; }
  if (route.peek().screen !== 'online') go('online');
  void enterRoom(code);
  return true;
}
if (typeof addEventListener === 'function') {
  // The link was pasted into a page where the game is open already
  addEventListener('hashchange', () => {
    if (!/[#&]room=/.test(location.hash) || !app) return;
    const here = room.peek();
    // The host tries the own link
    if (here && readCode(location.hash) === here.code) { history.replaceState(null, '', location.pathname + location.search); if (!['game', 'online'].includes(route.peek().screen)) go('online'); return; }
    if (route.peek().screen === 'game') { paused.value = false; app.quit(); resetHud(); back(); }
    followInvite();
  });
  // A room must not hang on the list after its page is gone
  addEventListener('pagehide', () => { door?.close(); room.peek()?.leave(); });
  addEventListener('beforeunload', (e) => { const r = room.peek(); if (r?.host && r.state.peek().pilots.length > 1) e.preventDefault(); });
}

const GOODBYE: Record<Exclude<EndReason, 'left'>, L10n> = {
  closed: L('The host has closed the room.', 'Oda sahibi odayı kapattı.'), kicked: L('The host has removed you from the room.', 'Oda sahibi seni odadan çıkardı.'), lost: L('The connection to the host is gone.', 'Oda sahibiyle bağlantı koptu.'),
};
function attach(r: Room): void {
  let flown = 0;
  r.onEnd = (why) => {
    if (room.peek() !== r) return;
    for (const f of quiet) f();
    quiet = [];
    door?.close(); door = null;
    let_go?.(); let_go = null;
    together()?.release();
    room.value = null;
    if (why === 'left') return;
    const flying = route.peek().screen === 'game';
    toast(flying ? { en: `${GOODBYE[why].en} You fly on alone.`, tr: `${GOODBYE[why].tr} Tek başına uçuyorsun.` } : GOODBYE[why], { kind: 'warn', time: 8000 });
    if (hud.result.peek()?.online) toRoom();
  };
  room.value = r;
  quiet.push(
    effect(() => {
      const s = r.state.value, p = s.pilots.find((x) => x.slot === r.me);
      if (p?.state === 'loading' && s.round !== flown) { flown = s.round; queueMicrotask(() => { void fly(r); }); }
      // The host has called everybody back
      else if (s.phase === 'lobby' && p?.state === 'lobby' && route.peek().screen === 'game' && together()) queueMicrotask(toRoom);
      if (p?.state === 'lobby') flown = 0;
    }),
    // Another drone from the garage, another name
    effect(() => { const d = currentDrone.value; if (d) { const code = look(d); if (r.drones.get(r.me) !== code) queueMicrotask(() => { if (room.peek() === r) r.act({ t: 'drone', name: d.name, code }); }); } }),
  );
  let timer: ReturnType<typeof setTimeout> | undefined, last = pilot();
  quiet.push(settings.subscribe(() => { if (pilot() === last) return; last = pilot(); clearTimeout(timer); timer = setTimeout(rename, 500); }), () => clearTimeout(timer));
}

/** The host has started: the map opens, or the drone goes back to the start when it is the same again. */
async function fly(r: Room): Promise<void> {
  // The host was quicker than the last map
  while (hud.loading.peek()) await new Promise((ok) => setTimeout(ok, 100));
  const { setup, round } = r.state.peek(), drone = currentDrone.peek();
  /** Nobody waits for this flight any more: called back, or on to the next one. */
  const stale = (): boolean => room.peek() !== r || r.state.peek().round !== round || r.state.peek().pilots.find((p) => p.slot === r.me)?.state !== 'loading';
  if (stale() || !drone) return;
  const here = (app as unknown as { session?: { readonly drone: { id: string } } | null }).session;
  const key = JSON.stringify([setup.map, setup.own, setup.mode, setup.course, setup.laps]);
  if (route.peek().screen === 'game' && together() && here && key === flying && here.drone.id === drone.id) { paused.value = false; together()!.again(); return; }
  const out = (): void => { if (room.peek() === r) r.act({ t: 'out', round }); };
  try {
    let map: MapInfo | undefined = mapInfo(setup.map);
    if (setup.own) {
      const { unpackMap } = await import('../editor/codec'), packed = await r.map(setup.own), def = unpackMap(packed);
      // For the guests it is nobody's map: under the name of one they have it would take over its times
      map = infoOf(r.host ? def : { ...def, id: `room-${(await sha256(packed)).slice(0, 16)}` }, true);
    }
    if (stale()) return;
    if (!map) { toast(L('This map does not exist here. Reload the page to update the game.', 'Bu harita burada yok. Oyunu güncellemek için sayfayı yenile.'), { kind: 'error', time: 9000 }); out(); return; }
    flying = key;
    const started = await launch({ map, drone, mode: setup.mode, course: setup.course, laps: setup.laps, online: { lane: r.me, round } });
    // The reason is on the screen already. Another flight that ran before is over, too
    if (!started) { flying = ''; app.quit(); out(); return; }
    if (room.peek() !== r || !together()) return;
    const now = r.state.peek().pilots.find((p) => p.slot === r.me)?.state;
    if (now !== 'lobby' && now !== 'out') return;
    // Called back, or the race was over before the map stood
    if (now === 'out') toast(L('The race was over before your map was loaded.', 'Haritan yüklenmeden yarış bitti.'), { kind: 'warn', time: 7000 });
    toRoom();
  } catch (e) { console.error('flight together failed', e); if (!stale()) { toast(L('The map of the host did not arrive.', 'Oda sahibinin haritası gelmedi.'), { kind: 'error', time: 9000 }); out(); } }
}
let flying = '';

/** Out of the flight, back to the room. */
export function toRoom(): void {
  if (route.peek().screen !== 'game') return;
  const r = room.peek();
  r?.act({ t: 'out', round: r.state.peek().round });
  paused.value = false;
  app.quit();
  resetHud();
  back();
  if (route.peek().screen !== 'online') go('online');
}
export function leaveRoom(): void { room.peek()?.leave(); }
/** What went wrong at the door, and what helps. */
export const WHY: Record<Exclude<KnockError, 'cancelled'>, { title: L10n; text: L10n }> = {
  offline: { title: L('No connection to the relays', 'Aracılara bağlanılamadı'), text: L('Check the internet connection. Some company and school networks block them.', 'İnternet bağlantısını kontrol et. Bazı iş yeri ve okul ağları bunları engeller.') },
  nobody: { title: L('Nobody answers', 'Cevap yok'), text: L('The room is closed or the code is wrong.', 'Oda kapanmış ya da kod yanlış.') },
  full: { title: L('The room is full', 'Oda dolu'), text: L('Try again when somebody leaves.', 'Biri çıkınca tekrar dene.') },
  version: { title: L('Different versions', 'Sürümler farklı'), text: L('You and the host have different versions of the game. Both reload the page.', 'Sende ve oda sahibinde oyunun farklı sürümleri var. İkiniz de sayfayı yenileyin.') },
  unreachable: { title: L('No direct connection', 'Doğrudan bağlantı kurulamadı'), text: L('Your network and the network of the host do not let the two browsers reach each other. Mobile data and strict firewalls often do that. Another network, or another host, usually helps.', 'Senin ağın ile oda sahibinin ağı iki tarayıcıyı birbirine ulaştırmıyor. Mobil veri ve sıkı güvenlik duvarları bunu sık yapar. Başka bir ağ ya da odayı başkasının kurması çoğu zaman çözer.') },
};
