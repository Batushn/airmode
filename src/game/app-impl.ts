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
import { Session, type ExtensionFactory } from './session';
import { Stage } from './showroom';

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
  /** Sees every frame, with the pilot's input while a session runs. Used by the attract mode. */
  watcher: ((dt: number, input: InputFrame | null) => void) | null = null;
  private readonly off: (() => void)[] = [];

  constructor(p: AppParts) {
    this.engine = p.engine; this.sim = p.sim; this.input = p.input; this.audio = p.audio; this.osd = p.osd; this.osdCanvas = p.osdCanvas; this.view = p.view; this.hooks = p.hooks;
    this.stage = new Stage(p.engine, p.view);
    const on = (t: EventTarget, type: string, fn: (e: Event) => void, o?: AddEventListenerOptions): void => { t.addEventListener(type, fn, o); this.off.push(() => t.removeEventListener(type, fn, o)); };
    on(document, 'visibilitychange', () => { this.clock.reset(); if (document.hidden) this.interrupt(); });
    on(window, 'pagehide', () => this.interrupt());
    // The drone would fly blind while another window has the keyboard, a radio keeps working.
    on(window, 'blur', () => { if (this.input.activeDevice.peek().source === 'keyboard') this.interrupt(); });
    // Escape that ends the full screen never reaches the page.
    on(document, 'fullscreenchange', () => { if (!document.fullscreenElement) this.interrupt(); });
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
    const limit = this.session && !paused.peek() ? settings.peek().graphics.fps_limit : 60;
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
    try {
      const factory = await this.hooks.extension(req);
      const session = await Session.create({ engine: this.engine, sim: this.sim, input: this.input, audio: this.audio, osd: this.osd, osdCanvas: this.osdCanvas, view: this.view }, req, (p, label) => {
        const l = hud.loading.peek();
        if (l && ticket === this.ticket) hud.loading.value = { ...l, req, map: req.map, progress: p, label };
      }, factory);
      if (ticket !== this.ticket) { session.dispose(); return; }
      this.session = session;
      this.audio.setAmbience(req.map.env.ambience);
      bus.emit('session:start', req);
      this.clock.reset();
      // Only a flight that lasts shows that the graphics driver is well again. Forgotten any earlier, a map that kills it would reload forever.
      setTimeout(() => { try { sessionStorage.removeItem('airmode.lost'); } catch { /* storage is blocked: nothing to forget */ } }, 60_000);
    } finally { if (ticket === this.ticket) this.loading = false; }
  }
  resume(): void { paused.value = false; this.audio.resume(); this.clock.reset(); this.session?.ease(); }
  restart(): void { this.session?.restart(); }
  quit(): void {
    this.ticket++;
    this.loading = false;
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
