// Start of the application: interface first, then simulator and engine side by side, then the menu or whatever the address asks for.
//
//   ?map=<id> &drone=<id> &mode=free|race|freestyle|training &course=<id> &lesson=<id>
//   &autopilot=1 or 0..1 (aggressiveness)   the bot flies
//   &t=<seconds>                            simulated before the first picture
//   &freeze=1                               time stands still after that, for screenshots
//   &cam=fpv|chase|los|free  &quality=low|medium|high|ultra  &probes=0  &lang=en|tr  &hud=0  &screen=<menu>
//   &safe=1                                 the lowest graphics, kept (offered after a crash of the graphics driver)
//   &device=mobile|desktop                  overrides the guess of src/core/device.ts
//   #map=1.<data>                           shared map, see src/editor/codec.ts
//   #room=<code>                            invitation to a room, see src/ui/online.ts
import { installApp } from '../core/app';
import { GRAPHICS_PRESETS, presetFor, safeGraphics } from '../core/defaults';
import { device } from '../core/device';
import { isLang, L, X, type Lang } from '../core/i18n';
import { go, loadStore, paused, route, settings, userMaps, saveMap, type Screen } from '../core/store';
import type { DroneConfig, GameMode, L10n, MapDef, QualityLevel, SessionRequest } from '../core/types';
import '../core/analysis/markers';
import { GameAudio } from '../audio/index';
import { checkCompatibility, droneStats, PRESETS, toSimParams } from '../drone/index';
import { Input } from '../input/index';
import { Osd } from '../osd/index';
import { Engine, GraphicsError } from '../render/engine';
import { loadSim } from '../sim/sim';
import { allMaps, currentDrone, droneById, launch, loadContent, mapInfo, infoOf, type MapInfo } from '../ui/content';
import { presentable } from '../ui/garage/lib/fix';
import { hud } from '../ui/hud-state';
import { bootError, bootProgress, mountUi, type BootError } from '../ui/index';
import { toast } from '../ui/kit';
import { homeOnly } from '../ui/lib/fullscreen';
import { gpuOf, guessGpu, isSoftwareGpu } from '../ui/lib/gpu';
import { startStats } from './stats';
import { App } from './app-impl';
import { Attract } from './attract';
import type { CameraMode } from './cameras';
import type { ExtensionFactory } from './session';
import { followInvite, room } from '../ui/online';
import { afterTrouble, crashedDuring, lastTrouble } from './trouble';

export interface BootOptions {
  /** Maps besides the built-in ones, for dev pages. */
  maps?: MapDef[];
  /** Takes the place of the address line. */
  query?: string;
}
/** Hooks for scripted checks. */
const expose = window as unknown as { __app?: App; __ready: boolean };

const el = <T extends HTMLElement>(id: string): T => {
  const e = document.getElementById(id);
  if (!e) throw new Error(`#${id} is missing in the page`);
  return e as T;
};

export async function boot(o: BootOptions = {}): Promise<App | null> {
  const canvas = el<HTMLCanvasElement>('scene'), osdCanvas = el<HTMLCanvasElement>('osd');
  const query = new URLSearchParams(o.query ?? location.search);
  // The game listens to keys before the interface does: Escape in flight belongs to the pilot.
  // Over the result, in a replay and in photo mode keys and buttons work the interface.
  const input = new Input(settings.value.controls, { flying: () => route.peek().screen === 'game' && !paused.peek() && !hud.photo.peek() && !hud.result.peek() && !expose.__app?.replayer });
  mountUi(el('ui'));
  try {
    bootProgress(0.1, L('Loading physics and graphics', 'Fizik ve grafikler yükleniyor'));
    let done = 0;
    const step = <T>(p: Promise<T>): Promise<T> => p.then((v) => { bootProgress(0.1 + 0.4 * ++done); return v; });
    const [engine, sim] = await Promise.all([step(Engine.create(canvas, settings.value.graphics, { mobile: device.mobile })), step(loadSim())]);
    const audio = new GameAudio(settings.value.audio);
    const osd = new Osd(osdCanvas, settings.value.osd);
    const app = new App({ engine, sim, input, audio, osd, osdCanvas, view: canvas, hooks: { extension, mapOf, editor } });
    installApp(app);
    expose.__app = app;
    const content = loadContent({ maps: () => maps(o.maps ?? []), drones: async () => ({ presets: PRESETS, stats: (d) => { const p = presentable(d), s = droneStats(p, sim.performance(toSimParams(p))); return p === d ? s : { ...s, issues: checkCompatibility(d) }; } }), lessons });
    bootProgress(0.95, L('Opening the hangar', 'Hangar açılıyor'));
    await content;
    // From here on the first screen is up: loadStore() sets `booted`.
    const known = await loadStore();
    const quality = query.get('quality') as QualityLevel | null, trouble = lastTrouble(device.mobile), safe = query.get('safe') === '1';
    let told: L10n | null = null;
    if (quality && quality in GRAPHICS_PRESETS) settings.value = { ...settings.value, graphics: { ...presetFor(quality), ...(query.get('probes') === '0' && { probes: false }) } };
    else if (safe) {
      settings.value = { ...settings.value, graphics: safeGraphics() };
      // Kept in the settings: a reload should not ask the driver for more again.
      query.delete('safe');
      history.replaceState(history.state, '', location.pathname + (query.toString() ? `?${query}` : '') + location.hash);
      told = L('Safe mode: the lowest graphics. When flights run smoothly, raise them under Settings, Graphics.', 'Güvenli mod: grafikler en düşükte. Uçuşlar akıcıysa Ayarlar, Grafik bölümünden yükseltebilirsin.');
    } else if (!known) {
      // A shared link opens a map before the first steps, where the preset is chosen otherwise.
      const gpu = guessGpu();
      settings.value = { ...settings.value, graphics: gpu.software ? safeGraphics() : presetFor(gpu.quality) };
    } else if (trouble) {
      const g = afterTrouble(settings.value.graphics, device.mobile), name = QUALITY_NAME[g.quality];
      settings.value = { ...settings.value, graphics: g };
      told = trouble === 'lost'
        ? { en: `Graphics are one step lower now: ${name.en}.`, tr: `Grafik bir kademe düşürüldü, artık ${name.tr}.` }
        : { en: `The browser closed the game while a map was loading, most likely for lack of memory. Graphics are one step lower now: ${name.en}.`, tr: `Harita yüklenirken tarayıcı oyunu kapattı, büyük ihtimalle bellek yetmedi. Grafik bir kademe düşürüldü, artık ${name.tr}.` };
    }
    if (query.get('lang')) settings.value = { ...settings.value, language: isLang(query.get('lang')) ? query.get('lang') as Lang : 'en' };
    input.applySettings(settings.value.controls);
    engine.applySettings(settings.value.graphics);
    audio.applySettings(settings.value.audio);
    osd.applySettings(settings.value.osd);
    const gpu = gpuOf(engine.renderer.getContext());
    startStats({ engine, input, gpu, returning: known, trouble, step: crashedDuring() });
    await follow(app, query, told, trouble === 'lost');
    hintHomeScreen();
    warnSoftware(gpu);
    const attract = new Attract(app);
    app.watcher = (dt, input) => attract.update(dt, input);
    expose.__ready = true;
    return app;
  } catch (e) {
    console.error('AIRMODE could not start', e);
    bootError(explain(e));
    expose.__ready = true;
    return null;
  }
}

const QUALITY_NAME: Record<QualityLevel, L10n> = { low: L('Low', 'Düşük'), medium: L('Medium', 'Orta'), high: L('High', 'Yüksek'), ultra: L('Ultra', 'Ultra') };

/** iPhones have no full screen for pages: an icon on the home screen opens the game without the bars of Safari. Said once. */
function hintHomeScreen(): void {
  if (!homeOnly) return;
  try { if (localStorage.getItem('airmode.home-hint')) return; localStorage.setItem('airmode.home-hint', '1'); } catch { return; }
  toast(L('For the whole screen: Share, then Add to Home Screen, and start AIRMODE from there.', 'Tam ekran için: Paylaş, sonra Ana Ekrana Ekle, ve AIRMODE\'u oradan aç.'), { time: 9000 });
}

/** Without the graphics card every picture is drawn by the processor, and no setting of the game makes that fast. Said once, in a menu. */
function warnSoftware(gpu: string | null): void {
  if (!isSoftwareGpu(gpu)) return;
  try { if (localStorage.getItem('airmode.software-hint')) return; } catch { return; }
  let told = false;
  // A link straight into a flight: the notice waits for the first menu.
  const off = route.subscribe((r) => {
    if (told || r.screen === 'game') return;
    told = true;
    queueMicrotask(() => off());
    try { localStorage.setItem('airmode.software-hint', '1'); } catch { /* private window: said again next time */ }
    toast(L('Your browser is drawing without the graphics card, so the game will be slow. Turn on hardware acceleration in the settings of the browser and start it again.', 'Tarayıcın ekran kartını kullanmadan çiziyor, bu yüzden oyun yavaş çalışacak. Tarayıcı ayarlarından donanım hızlandırmayı aç ve tarayıcıyı yeniden başlat.'),
      { kind: 'warn', time: 0, action: { label: L('Got it', 'Anladım'), run: () => {} } });
  });
}

function explain(e: unknown): BootError {
  const detail = e instanceof Error ? e.message : String(e);
  if (e instanceof GraphicsError) return { kind: e.reason === 'old' ? 'webgl-old' : e.reason === 'features' ? 'webgl-features' : 'webgl', detail };
  if (/webgl/i.test(detail)) return { kind: 'webgl', detail };
  if (e instanceof WebAssembly.CompileError || e instanceof WebAssembly.LinkError || e instanceof WebAssembly.RuntimeError || typeof WebAssembly === 'undefined' || /wasm|webassembly/i.test(detail)) return { kind: 'wasm', detail };
  if (e instanceof TypeError && /fetch|network|load failed/i.test(detail) || /could not load/i.test(detail)) return { kind: 'network', detail };
  return { kind: 'other', detail };
}

// ───────────────────────────── Content

type Modules = Record<string, () => Promise<Record<string, unknown>>>;
const mapModules = import.meta.glob(['../maps/index.ts']) as Modules;
async function maps(extra: MapDef[]): Promise<MapInfo[]> {
  const load = Object.values(mapModules)[0];
  const built = load ? ((await load()).MAPS as MapInfo[]) : [];
  return [...built, ...extra.map((m) => infoOf(m))];
}
async function lessons() {
  const m = await import('./lessons/index');
  return { lessons: m.LESSONS, chapters: m.CHAPTERS };
}
async function mapOf(id: string): Promise<MapDef> {
  const m = mapInfo(id);
  if (!m) throw new Error(`map ${id} is not installed`);
  return m.load();
}
async function extension(req: SessionRequest): Promise<ExtensionFactory | undefined> {
  if (req.online) { const r = room.peek(); if (r) return (await import('./online')).online(r); }
  if (req.mode === 'training' && req.lesson) return (await import('./training')).training(req.lesson);
  if (req.mode === 'freestyle') return (await import('./freestyle')).freestyle();
  return undefined;
}
const editorModules = import.meta.glob(['../editor/index.ts', '../editor/index.tsx']) as Modules;
async function editor(app: App, map: MapDef | null) {
  const load = Object.values(editorModules)[0];
  if (!load) throw new Error('the map designer is not part of this build');
  return ((await load()).openEditor as (a: App, m: MapDef | null) => Promise<import('./app-impl').Takeover>)(app, map);
}

// ───────────────────────────── Address

async function follow(app: App, query: URLSearchParams, told: L10n | null, lost: boolean): Promise<void> {
  const interrupted = App.interrupted();
  if (interrupted?.flight) { await launch(interrupted.flight); toast(join(L('The graphics driver restarted, your flight starts again.', 'Ekran kartı sürücüsü yeniden başladı, uçuşun baştan başlıyor.'), told), { kind: 'warn', time: 9000 }); return; }
  if (interrupted) toast(join(L('The graphics card gave up and AIRMODE started again.', 'Ekran kartı pes etti, AIRMODE yeniden başladı.'), told ?? L('A lower quality under Settings, Graphics helps when this comes back.', 'Tekrarlarsa Ayarlar, Grafik bölümünden kaliteyi düşür.')), { kind: 'warn', time: 9000 });
  else if (told) toast(lost ? join(L('The graphics card gave up last time.', 'Ekran kartı geçen sefer pes etti.'), told) : told, { kind: lost ? 'warn' : 'info', time: 9000 });
  if (followInvite()) { await app.stage.settled(); return; }
  if (location.hash.includes('map=')) { if (await openShared()) return; }

  const id = query.get('map');
  if (!id) {
    const screen = query.get('screen') as Screen | null;
    if (screen) go(screen, query.get('arg') ?? undefined);
    await app.stage.settled();
    return;
  }
  const info = mapInfo(id);
  if (!info) { toast(L('This map does not exist here.', 'Böyle bir harita burada yok.'), { kind: 'error' }); return; }
  const auto = query.get('autopilot');
  const mode = (query.get('mode') ?? (query.has('course') ? 'race' : 'free')) as GameMode;
  const course = info.courses.find((c) => c.id === query.get('course')) ?? (mode === 'race' ? info.courses[0] : undefined);
  const drone = droneById(query.get('drone') ?? course?.drone ?? info.drone) ?? currentDrone.value;
  if (!drone) throw new Error('no drones are installed');
  await fly(app, { map: info, drone, mode, course: query.get('course') ?? undefined, lesson: query.get('lesson') ?? undefined, autopilot: auto === null || auto === '0' ? undefined : auto === '1' ? 0.6 : Number(auto) });
  const s = app.session;
  if (!s) return;
  const cam = query.get('cam');
  if (cam) { if (cam === 'free') s.setPhoto(true); else s.setCamera(cam as CameraMode, true); }
  if (query.get('hud') === '0') hud.visible.value = false;
  const t = Number(query.get('t') ?? 0);
  if (t > 0) s.skip(t);
  if (query.get('freeze') === '1') s.frozen = true;
  await app.engine.materials.settled();
  await frames(app, 4);
}
const join = (a: L10n, b: L10n | null): L10n => (b ? X('{a} {b}', { a, b }, `${a.en} ${b.en}`, `${a.tr} ${b.tr}`) : a);

/** Waits until this many new pictures were drawn. */
export async function frames(app: App, n: number): Promise<void> {
  const end = app.frames + n;
  while (app.frames < end) await new Promise((r) => { setTimeout(r, 4); });
}
async function fly(app: App, req: Omit<SessionRequest, 'map'> & { map: MapInfo }): Promise<void> {
  await launch(req);
  if (!app.session) throw new Error('the session did not start');
}

async function openShared(): Promise<boolean> {
  const { parseShareHash, MapFormatError } = await import('../editor/codec');
  try {
    const map = parseShareHash(location.hash);
    if (!map) return false;
    // The link is used up: a reload should open the menu, and the address stays short.
    history.replaceState(null, '', location.pathname + location.search);
    const known = allMaps.value.find((m) => m.id === map.id);
    if (known) {
      const same = known.user && JSON.stringify(await known.load()) === JSON.stringify(map);
      if (!same) map.id = `${map.id}-${Date.now().toString(36)}`;
    }
    if (!userMaps.value.some((m) => m.id === map.id)) await saveMap(map);
    const drone: DroneConfig | undefined = droneById(map.drone) ?? currentDrone.value;
    if (!drone) return false;
    const info = infoOf(map, true), course = info.courses[0]; // a course without gates is not in there
    await launch({ map: info, drone, mode: course ? 'race' : 'free', course: course?.id });
    const text: L10n = { en: `“${map.name.en}” by ${map.author} is now in your maps.`, tr: `“${map.name.tr}” (${map.author}) haritalarına eklendi.` };
    toast(text, { kind: 'ok', time: 6000 });
    return route.value.screen === 'game';
  } catch (e) {
    toast(e instanceof MapFormatError ? e.text : L('The shared map could not be opened.', 'Paylaşılan harita açılamadı.'), { kind: 'error', time: 8000 });
    return false;
  }
}
