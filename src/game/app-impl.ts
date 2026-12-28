// The running application behind src/core/app.ts: one engine, one simulator, one frame loop, and whatever stands on the stage right now:
// the drone behind the menus, a flight, or the map designer.
import type { AppApi, ReplayControls, ShowroomView } from '../core/app';
import { bus } from '../core/events';
import { L } from '../core/i18n';
import { back, paused, route, settings } from '../core/store';
import type { DroneConfig, InputFrame, MapDef, Recording, SessionRequest } from '../core/types';
import type { GameAudio } from '../audio/index';
import type { Input } from '../input/index';
import type { Osd } from '../osd/index';
import type { Engine } from '../render/engine';
import type { ISim } from '../sim/api';
import { goBack } from '../ui/kit/nav';
import { bootError } from '../ui/screens/boot';
import { presentable } from '../ui/garage/lib/fix';
import { flying, hud, note } from '../ui/hud-state';
import { download } from '../ui/lib/backup';
import { FrameClock, FramePace } from './clock';
import { device } from '../core/device';
import { stepDown } from '../core/defaults';
import { canFill } from '../ui/lib/fullscreen';
import { toast } from '../ui/kit';
import { loadingDone, loadingStarts, loadingStep, noteLost } from './trouble';
import { Session, type ExtensionFactory } from './session';
import { Stage } from './showroom';
import { cutFlight, flushStats, track } from './stats';

/** Whoever wants the whole picture for itself, e.g. the map designer. It draws with `engine.render(dt)` on its own. */
export interface Takeover {
  frame(dt: number): void;
  /** Around a test flight that borrows its world (`SessionRequest.world`). */
  suspend?(): void;
  resume?(): void | Promise<void>;
  dispose(): void;
}
export interface AppHooks {
  /** Session extras by game mode: lessons, freestyle. */
  extension(req: SessionRequest): Promise<ExtensionFactory | undefined>;
  /** Map of a recording. */
  mapOf(id: string): Promise<MapDef>;
  editor(app: App, map: MapDef | null): Promise<Takeover>;
}
export interface AppParts { engine: Engine; sim: ISim; input: Input; audio: GameAudio; osd: Osd; osdCanvas: HTMLCanvasElement; view: HTMLElement; hooks: AppHooks }

const LOST = 'airmode.resume';

export class App implements AppApi {
  readonly engine: Engine;
  readonly sim: ISim;
  readonly input: Input;
  readonly audio: GameAudio;
  readonly osd: Osd;
  readonly osdCanvas: HTMLCanvasElement;
  readonly view: HTMLElement;
  session: Session | null = null;
  readonly stage: Stage;
  /** Frames drawn since the start, for scripted checks. */
  frames = 0;
  private readonly hooks: AppHooks;
  private readonly clock = new FrameClock();
  private takeover: Takeover | null = null;
  /** The last flight was a test flight of the designer. */
  private tested = false;
  private ticket = 0;
  private loading = false;
  private raf = 0;
  private readonly pace = new FramePace();
  private failures = 0;
  /** Seconds since the settings were lowered because the frame rate stayed too low. */
  private sinceLowered = 1e9;
  /** When the current flight began, for the report of a lost context. */
  private startedAt = 0;
  private wake: { release(): Promise<void> } | null = null;
  /** The pilot left the full screen on a phone: it is not forced on them again. */
  private ownScreen = false;
  /** Sees every frame, with the pilot's input while a session runs. Used by the attract mode. */
  watcher: ((dt: number, input: InputFrame | null) => void) | null = null;
  private readonly off: (() => void)[] = [];

  constructor(p: AppParts) {
    this.engine = p.engine; this.sim = p.sim; this.input = p.input; this.audio = p.audio; this.osd = p.osd; this.osdCanvas = p.osdCanvas; this.view = p.view; this.hooks = p.hooks;
    this.stage = new Stage(p.engine, p.view);
    const on = (t: EventTarget, type: string, fn: (e: Event) => void, o?: AddEventListenerOptions): void => { t.addEventListener(type, fn, o); this.off.push(() => t.removeEventListener(type, fn, o)); };
    on(document, 'visibilitychange', () => { this.clock.reset(); if (document.hidden) this.interrupt(); this.keepAwake(); });
    on(window, 'pagehide', () => this.interrupt());
    // The drone would fly blind while another window has the keyboard, a radio keeps working.
    on(window, 'blur', () => { if (this.input.activeDevice.peek().source === 'keyboard') this.interrupt(); });
    // Escape that ends the full screen never reaches the page.
    on(document, 'fullscreenchange', () => { if (!document.fullscreenElement) { this.interrupt(); this.ownScreen = true; } });
    // Phones: the first touch of a flight takes the whole screen, turned sideways. Only a touch may ask for that.
    if (device.mobile && canFill) on(window, 'pointerup', () => this.fill(), { passive: true });
    on(window, 'resize', () => this.resize());
    const awake = (): void => this.audio.resume();
    on(window, 'pointerdown', awake, { passive: true });
    on(window, 'keydown', awake);
    const canvas = p.engine.renderer.domElement;
    on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); this.contextLost(); });
    this.off.push(bus.on('settings', (s) => { this.engine.applySettings(s.graphics); this.audio.applySettings(s.audio); }));
    this.resize();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  // ───────────────────────────── Loop

  private loop(now: number): void {
    this.raf = requestAnimationFrame(this.loop);
    // Menus and the pause need no more than this; a phone saves battery and stays cooler with half of it.
    const limit = this.session && !paused.peek() ? settings.peek().graphics.fps_limit : device.mobile ? 30 : 60;
    if (!this.pace.due(now, limit)) return;
    const dt = this.clock.tick(now);
    try {
      this.frame(dt);
      this.failures = 0;
    } catch (e) {
      if (this.failures++ < 3) console.error('frame failed', e);
      // Nothing works any more: better back to the menu than a frozen picture.
      if (this.failures === 60 && this.session) { this.quit(); back(); }
    }
  }
  private frame(dt: number): void {
    if (this.takeover && !this.session) { this.takeover.frame(dt); this.frames++; return; }
    if (this.session) {
      const input = this.input.poll(dt);
      for (const a of input.actions) {
        if (a === 'pause') this.togglePause();
        else if (a === 'screenshot') void this.snapshot();
        else if (a === 'help') hud.keys.value = !hud.keys.value;
      }
      this.session?.frame(dt, input);
      this.relieve(dt);
      this.fitOsd();
      this.frames++;
      this.watcher?.(dt, input);
      return;
    }
    if (this.loading) return;
    this.stage.frame(dt);
    this.frames++;
    this.watcher?.(dt, null);
  }
  private readonly picture = { w: 0, h: 0 };
  /** The display lies exactly over the picture of the goggles, which is narrower than the window when the camera is 4:3. */
  private fitOsd(): void {
    const { size, renderer: { domElement: c } } = this.engine;
    if (size.x === this.picture.w && size.y === this.picture.h) return;
    this.picture.w = size.x; this.picture.h = size.y;
    const st = this.osdCanvas.style;
    const w = (size.x / c.width) * 100, h = (size.y / c.height) * 100;
    st.width = `${w}%`; st.height = `${h}%`; st.left = `${(100 - w) / 2}%`; st.top = `${(100 - h) / 2}%`;
    this.osd.resize();
  }
  private togglePause(): void {
    if (this.loading || route.peek().screen !== 'game') return;
    // The controller that flew is gone: its dialog is on the way, the drone must not fly on behind it.
    if (hud.lostController.peek() && !this.replayer) { paused.value = true; return; }
    if (!paused.peek() && !this.replayer && flying.peek()) paused.value = true;
    else goBack();
  }
  private async snapshot(): Promise<void> {
    try { download(`airmode-${this.session?.req.map.id ?? 'picture'}-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.png`, await this.screenshot()); note(L('Picture saved to your downloads', 'Fotoğraf indirilenlere kaydedildi')); } catch (e) { console.error('the picture could not be taken', e); }
  }
  /**
   * Eight seconds below 20 frames per second although the resolution adapts: the preset asks too much of this machine. One step
   * down, at most every half minute, and the pilot is told what changed.
   */
  private relieve(dt: number): void {
    this.sinceLowered += dt;
    const e = this.engine;
    if (paused.peek() || this.replayer || e.strained < 8 || this.sinceLowered < 30) return;
    e.relax();
    const g = settings.peek().graphics, lower = stepDown(g);
    if (!lower) return;
    this.sinceLowered = 0;
    track('graphics_lowered', { from: g.quality, to: lower.quality, resolution: Math.round(lower.resolution_scale * 20) / 20, fps: Math.round(e.stats.fps) });
    settings.value = { ...settings.peek(), graphics: lower };
    const q = { low: L('Low', 'Düşük'), medium: L('Medium', 'Orta'), high: L('High', 'Yüksek'), ultra: L('Ultra', 'Ultra') }[lower.quality];
    toast(lower.quality !== g.quality
      ? { en: `The frame rate stayed too low: graphics set to ${q.en}. Settings, Graphics brings it back.`, tr: `Kare hızı çok düşük kaldı: grafik ${q.tr} seviyesine alındı. Ayarlar, Grafik'ten geri alabilirsin.` }
      : L('The frame rate stayed too low: shadows and effects are off now. Settings, Graphics brings them back.', 'Kare hızı çok düşük kaldı: gölgeler ve efektler kapatıldı. Ayarlar, Grafik\'ten geri açabilirsin.'), { kind: 'warn', time: 8000 });
  }
  private fill(): void {
    if (this.ownScreen || document.fullscreenElement || route.peek().screen !== 'game' || !this.session) return;
    type Turn = ScreenOrientation & { lock?(o: string): Promise<void> };
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => (screen.orientation as Turn | undefined)?.lock?.('landscape')).catch(() => undefined);
  }
  /** The screen stays on while a flight runs: sticks on glass are not touches the system counts. */
  private keepAwake(): void {
    type Lock = Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } };
    const want = !!this.session && !document.hidden, lock = (navigator as Lock).wakeLock;
    if (!want) { void this.wake?.release().catch(() => undefined); this.wake = null; return; }
    if (this.wake || !lock) return;
    lock.request('screen').then((w) => { if (this.session) this.wake = w; else void w.release(); }, () => undefined);
  }
  private interrupt(): void {
    if (this.session && !this.session.demo && !this.replayer && flying.peek() && !paused.peek()) paused.value = true;
    if (this.replayer) this.replayer.playing.value = false;
  }
  private resize(): void { this.engine.resize(); this.picture.w = 0; this.stage.dirty(); }

  /** Textures, light probes and shaders are gone with the context. A fresh page is quicker and safer than building everything twice. */
  private contextLost(): void {
    cancelAnimationFrame(this.raf);
    // A driver that keeps crashing must not reload forever. Without storage nobody can count, then the pilot decides.
    let times = Infinity;
    try { times = Number(sessionStorage.getItem('airmode.lost') ?? 0); sessionStorage.setItem('airmode.lost', String(times + 1)); } catch { times = Infinity; }
    noteLost();
    // When it happens says the most about why: while loading (programs being built), right after it, or in the middle of a flight.
    const w = this.engine.warmup;
    track('graphics_lost', { quality: settings.peek().graphics.quality, during: this.loading ? 'loading' : this.session ? 'flight' : 'menu', seconds: this.session ? Math.round((performance.now() - this.startedAt) / 1000) : undefined, warm_steps: w.steps, warm_ms: w.ms, warm_slowest: w.slowest });
    cutFlight('lost');
    flushStats();
    if (!(times < 2)) { bootError({ kind: 'driver' }); return; }
    const s = this.session, flown = s && !this.replayer && !s.demo ? { ...s.req, world: undefined, online: undefined } : null;
    try { sessionStorage.setItem(LOST, 'null'); if (flown) sessionStorage.setItem(LOST, JSON.stringify(flown)); } catch { /* the map is too large to keep: the start screen comes back instead */ }
    setTimeout(() => location.reload(), 400);
  }
  /** Set after the graphics context was lost, with the flight that was running. A map that was still loading is not tried again: it may be what the graphics card could not hold. */
  static interrupted(): { flight: SessionRequest | null } | null {
    try {
      const raw = sessionStorage.getItem(LOST);
      sessionStorage.removeItem(LOST);
      return raw ? { flight: JSON.parse(raw) as SessionRequest | null } : null;
    } catch { return null; }
  }

  // ───────────────────────────── Commands of the interface

  async start(req: SessionRequest): Promise<void> {
    const ticket = ++this.ticket;
    this.closeSession();
    // Already now: when the test flight cannot start, the way back leads to the designer that lent its world
    this.tested = !!req.world;
    if (req.world) this.takeover?.suspend?.(); else this.closeEditor();
    this.loading = true;
    this.stage.hide();
    this.audio.resume();
    paused.value = false;
    loadingStarts(req.map.id);
    try {
      const factory = await this.hooks.extension(req);
      const session = await Session.create({ engine: this.engine, sim: this.sim, input: this.input, audio: this.audio, osd: this.osd, osdCanvas: this.osdCanvas, view: this.view }, req, (p, label) => {
        const l = hud.loading.peek();
        if (l && ticket === this.ticket) hud.loading.value = { ...l, req, map: req.map, progress: p, label };
        loadingStep(`${Math.round(p * 100)}% ${label.en}`);
      }, factory);
      if (ticket !== this.ticket) { session.dispose(); return; }
      this.session = session;
      this.audio.setAmbience(req.map.env.ambience);
      bus.emit('session:start', req);
      this.clock.reset();
      this.keepAwake();
      this.startedAt = performance.now();
      loadingStep('first pictures');
      // The loading itself was slow: that must not count as a machine too weak for the preset. A few seconds of flight first.
      this.engine.relax();
      this.sinceLowered = Math.min(this.sinceLowered, 20);
      // The first pictures of a map upload most of its textures: a phone that is short of memory closes the tab here.
      setTimeout(() => { if (this.session === session) loadingDone(); }, 5000);
      // Only a flight that lasts shows that the graphics driver is well again. Forgotten any earlier, a map that kills it would reload forever.
      setTimeout(() => { try { sessionStorage.removeItem('airmode.lost'); } catch { /* storage is blocked: nothing to forget */ } }, 60_000);
    } catch (e) { loadingDone(); throw e; } finally { if (ticket === this.ticket) this.loading = false; }
  }
  resume(): void { paused.value = false; this.audio.resume(); this.clock.reset(); this.session?.ease(); }
  restart(): void { this.session?.restart(); }
  quit(): void {
    this.ticket++;
    this.loading = false;
    loadingDone();
    this.closeSession();
    paused.value = false;
  }
  private closeSession(): void {
    if (!this.session) return;
    this.tested = !!this.session.req.world;
    this.session.dispose();
    this.session = null;
    this.engine.materials.trim(this.engine.scene);
    this.audio.setPilot(null);
    this.audio.setAmbience(undefined);
    this.keepAwake();
    bus.emit('session:end');
  }
  applyDrone(d: DroneConfig): void { void this.session?.applyDrone(d).catch((e: unknown) => console.error('drone could not be changed', e)); }
  showroom(d: DroneConfig | null, view: ShowroomView, explode = 0): void { this.closeEditor(); if (!this.session && !this.loading) void this.stage.show(d && presentable(d), view, explode); }

  async edit(map: MapDef | null): Promise<void> {
    const ticket = ++this.ticket;
    this.closeSession();
    // Back from a test flight: the designer still stands there with everything that is not saved yet.
    const testing = this.tested;
    this.tested = false;
    if (testing && this.takeover) { this.stage.hide(); await this.takeover.resume?.(); this.clock.reset(); return; }
    this.closeEditor();
    this.stage.hide();
    this.loading = true;
    try {
      const t = await this.hooks.editor(this, map);
      if (ticket !== this.ticket) { t.dispose(); return; }
      this.takeover = t;
      this.clock.reset();
    } finally { if (ticket === this.ticket) this.loading = false; }
  }
  closeEditor(): void { this.takeover?.dispose(); this.takeover = null; }

  async replay(rec: Recording): Promise<void> {
    const map = this.session?.req.map.id === rec.map ? this.session.req.map : await this.hooks.mapOf(rec.map);
    if (!hud.loading.peek()) hud.loading.value = { req: null, map, progress: 0, label: L('Opening the map', 'Harita açılıyor') };
    try {
      await this.start({ map, drone: rec.drone, mode: 'free', course: rec.course });
      this.session?.startReplay(rec);
    } finally { hud.loading.value = null; }
  }
  get replayer(): ReplayControls | null { return this.session?.replay ?? null; }
  closeReplay(): boolean { return this.session?.closeReview() ?? false; }
  photo(on: boolean): void { this.session?.setPhoto(on); this.clock.reset(); }
  screenshot(w?: number, h?: number): Promise<Blob> { return this.engine.screenshot(w, h); }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.quit();
    this.closeEditor();
    this.stage.dispose();
    for (const f of this.off) f();
    this.off.length = 0;
    this.osd.dispose();
    this.input.dispose();
    this.audio.dispose();
  }
}
