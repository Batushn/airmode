// The map designer as the application sees it: open a map, draw frames, lend the world to a test flight, close.
//
//   const designer = new Designer({ engine, sim, root });   // root: element above the 3D canvas and below the menus
//   await designer.open(map | null);                        // null shows the start page
//   if (designer.frame(dt)) return;                         // main loop: true when the designer drew this frame
//   designer.land();                                        // after a test flight: everything is as it was
// The application uses openEditor() at the end of this file.
import { effect, signal } from '@preact/signals';
import { render, h } from 'preact';
import { L, t } from '../core/i18n';
import { back, settings, userMaps } from '../core/store';
import type { CourseDef, DroneConfig, L10n, MapDef, SessionRequest } from '../core/types';
import type { Engine } from '../render/engine';
import type { ISim } from '../sim/api';
import { simModule } from '../sim/sim';
import { suggestMedals } from '../game/bot-flight';
import type { BotJob, BotReply } from '../game/bot-worker';
import { currentDrone, droneById, launch } from '../ui/content';
import { toast } from '../ui/kit';
import { loadPrefabModules } from '../world/prefabs/registry';
import { MapFormatError, parseMapText } from './codec';
import { patchCourse } from './course';
import { Editor, overview, type EditorMemory, type Notice } from './editor';
import { newMapId } from './ops';
import { installKeys } from './shortcuts';
import { Stage } from './stage';
import { Autosave, download, isUserMap, loadPrefs, loadVersions, openVersion, pushVersion, saveThumb, type MapVersion } from './storage';
import { duplicateMap, templateById, type TemplateId } from './templates';
import { Thumbs } from './thumbs';
import { EditorRoot } from './ui/root';

export { loadThumb, forgetMap } from './storage';
export { shareUrl, parseShareHash, parseMapText, formatMap, MapFormatError } from './codec';
export { TEMPLATES } from './templates';

export interface DesignerHost {
  engine: Engine;
  sim: ISim;
  /** Gets the viewport and the panels while the designer is open. */
  root: HTMLElement;
  /** Starts a flight and resolves when it runs. Default: the launcher of the menus, with its loading screen. */
  fly?(req: SessionRequest): Promise<void>;
  /** Leaves the designer. Default: one step back in the menus. */
  leave?(): void;
  /** Plays the ambience of the map while it is being edited. */
  ambience?(ids: MapDef['env']['ambience']): void;
  /** Drone for test flights. Default: the one of the course or map, else the drone of the pilot. */
  drone?(map: MapDef, course: CourseDef | null): DroneConfig | undefined;
}
export type DesignerView = 'closed' | 'start' | 'loading' | 'edit' | 'flying';
export type BotCheck = { state: 'idle' } | { state: 'busy' } | { state: 'failed'; why: L10n } | { state: 'done'; course: string; time: number; laps: number[]; topSpeed: number; hit: string | null };

/** Takes back the last small message: undoing ten steps must not pile up ten of them over the scene. */
let quiet: (() => void) | undefined;
const notify = (n: Notice): void => {
  const loud = n.kind === 'warn' || n.kind === 'error';
  quiet?.();
  const off = toast(n.text, { kind: n.kind ?? 'info', time: loud ? 5000 : 2200 });
  quiet = loud ? undefined : off;
};

export class Designer {
  readonly view = signal<DesignerView>('closed');
  readonly editor = signal<Editor | null>(null);
  readonly progress = signal<{ p: number; label: L10n }>({ p: 0, label: L('', '') });
  readonly bot = signal<BotCheck>({ state: 'idle' });
  readonly versions = signal<MapVersion[]>([]);
  thumbs: Thumbs | null = null;

  /** Viewport for the pointer and the overlay canvas, and the panels above it. */
  private readonly port = document.createElement('div');
  private readonly panels = document.createElement('div');
  private autosave: Autosave | null = null;
  private offs: (() => void)[] = [];
  private worker: Worker | null = null;
  private ticket = 0;
  private pictureDue = false;

  constructor(readonly host: DesignerHost) {
    this.port.className = 'ed-port';
    this.panels.className = 'ed-panels';
  }

  // ───────────────────────── open and close

  /** Opens a map. Built-in maps are copied first. Null shows the start page. */
  async open(map: MapDef | null): Promise<void> {
    this.unload();
    this.mount();
    if (!map) { this.view.value = 'start'; void loadPrefabModules(); return; }
    await this.load(isUserMap(map.id) ? map : duplicateMap(map, author()));
  }
  async create(id: TemplateId): Promise<void> {
    await loadPrefabModules();
    const map = templateById(id)!.make(author());
    await this.load(map);
  }
  /** Opens a map that came from a file, a link or the clipboard, as a new map of the user. */
  async receive(map: MapDef): Promise<void> {
    const own = userMaps.peek().some((m) => m.id === map.id) || !map.id.startsWith('user-') ? { ...map, id: newMapId() } : map;
    if (this.view.peek() === 'edit') await this.takePicture();
    await this.load(own, true);
  }

  /** Text of a file, a link or the clipboard. Says so when there is no map in it. */
  openText(text: string): void {
    try { void this.receive(parseMapText(text)); } catch (e) { notify({ text: e instanceof MapFormatError ? e.text : L('This is not an AIRMODE map.', 'Bu bir AIRMODE haritası değil.'), kind: 'error' }); }
  }

  private mount(): void {
    if (this.port.isConnected) return;
    this.host.root.append(this.port, this.panels);
    render(h(EditorRoot, { designer: this }), this.panels);
  }
  private unmount(): void { render(null, this.panels); this.port.remove(); this.panels.remove(); }

  private async load(map: MapDef, changed = false): Promise<void> {
    this.unload();
    this.mount();
    const ticket = ++this.ticket;
    this.view.value = 'loading';
    this.progress.value = { p: 0, label: L('Opening the map', 'Harita açılıyor') };
    const { engine, sim } = this.host;
    let stage: Stage | null = null;
    try {
      stage = await Stage.create(map, engine, sim, (p, label) => { if (ticket === this.ticket) this.progress.value = { p, label }; });
      const prefs = await loadPrefs();
      if (ticket !== this.ticket) { stage.dispose(); return; }
      const ed = new Editor({ engine, sim, view: this.port, notify, openFile: (f) => { void f.text().then((x) => this.openText(x)); } }, stage, map);
      ed.setPrefs(prefs);
      ed.remember({ camera: overview(map) });
      engine.setFeed({ style: 'clean', signal: 1, vignette: 0, grain: 0, sharpen: 0 });
      engine.cut();
      this.thumbs = new Thumbs(engine);
      const save = (this.autosave = new Autosave((s) => { ed.save.value = s; }));
      if (changed) save.touch(map);
      this.pictureDue = changed; // a map from a file has no picture yet, and nothing is owed from the map before
      let last = map;
      this.offs.push(
        installKeys(ed, { test: (from) => { void this.test(from); }, save: () => { void this.keepVersion(); } }, () => this.view.peek() === 'edit'),
        // A drag only ends up in `past`, its previews are not worth saving
        effect(() => { const m = ed.history.map.value; void ed.history.past.value; if (m !== last && !ed.history.dragging) { last = m; save.touch(m); this.pictureDue = true; } }),
        // Not while flying: then the flight decides what is heard
        effect(() => { const a = ed.history.map.value.env.ambience; if (this.view.value === 'edit') this.host.ambience?.(a); }),
        // Moved gates make the measured time worthless
        effect(() => { void ed.gateKey.value; if (this.bot.peek().state === 'done') this.bot.value = { state: 'idle' }; }),
      );
      const leaving = (): void => { if (ed.save.peek() !== 'saved') void save.flush(); };
      document.addEventListener('visibilitychange', leaving);
      window.addEventListener('pagehide', leaving);
      this.offs.push(() => { document.removeEventListener('visibilitychange', leaving); window.removeEventListener('pagehide', leaving); });
      this.editor.value = ed;
      this.view.value = 'edit';
      // Bounce light takes longer than everything else together. The hands can work already while it is calculated.
      if (engine.settings.probes) void stage.bake();
      if (!prefs.seenGuide) ed.dialog.value = 'guide';
    } catch (e) {
      stage?.dispose();
      if (ticket !== this.ticket) return;
      console.error('the map could not be opened', e);
      notify({ text: L('This map could not be opened.', 'Bu harita açılamadı.'), kind: 'error' });
      this.view.value = 'start';
    }
  }
  /** Saves and closes the document, keeps the panels. */
  private unload(): void {
    this.ticket++;
    for (const f of this.offs) f();
    this.offs = [];
    this.worker?.terminate(); this.worker = null;
    this.bot.value = { state: 'idle' };
    this.versions.value = [];
    this.autosave?.dispose(); this.autosave = null;
    const ed = this.editor.peek();
    this.editor.value = null;
    this.thumbs?.dispose(); this.thumbs = null;
    if (ed) this.host.ambience?.(undefined);
    ed?.dispose();
  }
  /** Back to the start page, or out of the designer. */
  async leave(all = false): Promise<void> {
    if (this.view.peek() === 'edit') await this.takePicture();
    this.unload();
    if (!all) { this.view.value = 'start'; return; }
    this.close();
    if (this.host.leave) this.host.leave(); else back();
  }
  /** Ends the designer at once, for example because the menus went somewhere else. */
  close(): void { this.unload(); this.unmount(); this.view.value = 'closed'; }

  // ───────────────────────── frames

  /** Draws one frame while a map is being edited. */
  frame(dt: number): boolean {
    const ed = this.editor.peek();
    if (this.view.peek() !== 'edit' || !ed) return false;
    ed.update(dt);
    if (this.thumbs) this.thumbs.paused = ed.busyHands;
    this.host.engine.render(dt);
    return true;
  }

  // ───────────────────────── saving

  private async keepVersion(): Promise<void> {
    const ed = this.editor.peek();
    if (!ed) return;
    await this.autosave!.flush('save', ed.map);
    await this.refreshVersions();
    await this.takePicture();
    notify({ text: L('Version saved.', 'Sürüm kaydedildi.'), kind: 'ok' });
  }
  async refreshVersions(): Promise<void> {
    const id = this.editor.peek()?.map.id;
    if (id) this.versions.value = await loadVersions(id);
  }
  async restore(v: MapVersion): Promise<void> {
    const ed = this.editor.peek();
    if (!ed) return;
    await pushVersion(ed.map, 'restore');
    const map = openVersion(v);
    ed.edit(L('Restore version', 'Sürüme dön'), () => ({ ...map, id: ed.map.id }), { sel: [] });
    await this.refreshVersions();
  }
  /** Picture for the map lists, from the camera of the map or from where the user is. */
  async takePicture(force = false): Promise<void> {
    const ed = this.editor.peek();
    if (!ed || (!this.pictureDue && !force)) return;
    this.pictureDue = false;
    try { await saveThumb(ed.map.id, await this.fromPictureView((e) => e.screenshot(640, 360))); } catch (e) { console.warn('no picture of the map', e); }
  }
  /** The two pictures a map of the game needs in public/assets/maps. */
  async exportPictures(name: string): Promise<void> {
    if (!this.editor.peek()) return;
    try {
      const [big, small] = await this.fromPictureView((e) => Promise.all([e.screenshot(1600, 900), e.screenshot(480, 270)]));
      download(`${name}.webp`, await toWebp(big));
      download(`${name}-s.webp`, await toWebp(small));
    } catch (e) {
      console.error('no pictures of the map', e);
      notify({ text: L('The pictures could not be taken.', 'Fotoğraflar çekilemedi.'), kind: 'error' });
    }
  }
  /** Draws from the camera of the map picture. The user's own view is back before the next frame. */
  private fromPictureView<T>(shoot: (e: Engine) => T): T {
    const ed = this.editor.peek()!, view = ed.memory().camera, own = ed.map.thumb;
    ed.stage.setGhost(null);
    if (own) ed.cam.load({ pos: own.pos, yaw: (own.yaw * Math.PI) / 180, pitch: (own.pitch * Math.PI) / 180, dist: view.dist, top: false, topHeight: view.topHeight });
    ed.update(0);
    try { return shoot(this.host.engine); } finally { ed.cam.load(view); }
  }

  // ───────────────────────── test flight

  private droneFor(map: MapDef, course: CourseDef | null): DroneConfig | undefined {
    return this.host.drone?.(map, course) ?? droneById(course?.drone ?? map.drone) ?? currentDrone.peek();
  }
  /** Flies at once in the world as it stands. From the camera: free flight. From the start: the active course with clock and gates. */
  async test(from: 'camera' | 'start'): Promise<void> {
    const ed = this.editor.peek();
    if (!ed || this.view.peek() !== 'edit') return;
    const course = from === 'start' && (ed.course.peek()?.gates.length ?? 0) > 0 ? ed.course.peek() : null;
    const map = ed.map, drone = this.droneFor(map, course);
    if (!drone) { notify({ text: L('Choose a drone in the garage first.', 'Önce garajdan bir drone seç.'), kind: 'warn' }); return; }
    const spawn = from === 'camera' ? ed.cameraSpawn() : undefined;
    void this.autosave!.flush('test', map);
    ed.suspend();
    this.view.value = 'flying';
    this.port.hidden = this.panels.hidden = true;
    try {
      const world = await ed.stage.lend(spawn);
      const req: SessionRequest = { map, drone, mode: 'editor_test', ...(course ? { course: course.id } : {}), world };
      await (this.host.fly?.(req) ?? launch(req));
    } catch (e) {
      console.error('test flight failed', e);
      notify({ text: L('The test flight could not start.', 'Deneme uçuşu başlatılamadı.'), kind: 'error' });
      this.land();
    }
  }
  /** Back from a test flight, everything as it was. */
  land(): void {
    if (this.view.peek() !== 'flying' || !this.editor.peek()) return;
    this.port.hidden = this.panels.hidden = false;
    this.editor.peek()!.resume();
    this.view.value = 'edit';
  }

  // ───────────────────────── autopilot

  /** The bot flies the active course in the background with the drone of the pilot. */
  async checkWithBot(): Promise<void> {
    const ed = this.editor.peek(), course = ed?.course.peek();
    if (!ed || !course || this.bot.peek().state === 'busy') return;
    const gates = ed.resolvedGates(), drone = this.droneFor(ed.map, course);
    if (gates.length < 2 || !drone) return;
    this.bot.value = { state: 'busy' };
    try {
      const [{ toSimParams }, module] = await Promise.all([import('../drone/index'), simModule()]);
      const spawn = ed.stage.world.spawns[0];
      const job: BotJob = {
        module, params: toSimParams(drone), course, drone, map: ed.map.id, levels: [0.8, 0.9, 0.65, 0.5, 0.35],
        gates: gates.map((g) => ({ matrix: g.matrix.toArray(), size: g.size, kind: g.kind, both: g.both })),
        spawn: { pos: spawn?.pos.toArray() ?? [0, 0.1, 0], quat: spawn?.quat.toArray() ?? [0, 0, 0, 1] },
      };
      const worker = (this.worker = new Worker(new URL('../game/bot-worker.ts', import.meta.url), { type: 'module' }));
      const reply = await new Promise<BotReply>((resolve) => {
        worker.onmessage = (e: MessageEvent<BotReply>) => resolve(e.data);
        worker.onerror = (e) => resolve({ ok: false, error: e.message });
        worker.postMessage(job);
      });
      worker.terminate();
      if (this.worker !== worker) return;
      this.worker = null;
      if (!reply.ok) { this.bot.value = { state: 'failed', why: L('The autopilot could not finish this course. Look for gates that face the wrong way or turns that are too tight.', 'Otopilot bu parkuru bitiremedi. Ters duran kapılara ya da çok keskin dönüşlere bak.') }; return; }
      const { run } = reply;
      this.bot.value = { state: 'done', course: course.id, time: run.time, laps: run.laps, topSpeed: run.topSpeed, hit: ed.lineObstacle(run.recording) };
    } catch (e) {
      console.error('autopilot check failed', e);
      this.bot.value = { state: 'failed', why: L('The autopilot could not start.', 'Otopilot başlatılamadı.') };
    }
  }
  /** Takes the time of the bot as author time and sets the medals around it. */
  adoptMedals(): void {
    const ed = this.editor.peek(), b = this.bot.peek();
    if (!ed || b.state !== 'done') return;
    const line = ed.line.peek()?.points;
    ed.edit(L('Set medal times', 'Madalya süreleri'), (m) => patchCourse(m, b.course, (c) => ({ ...c, medals: suggestMedals(b.time), ...(line ? { line } : {}) })));
  }
}

/** The engine gives PNG, the game ships WebP. */
async function toWebp(png: Blob): Promise<Blob> {
  const pic = await createImageBitmap(png), c = document.createElement('canvas');
  c.width = pic.width; c.height = pic.height;
  c.getContext('2d')!.drawImage(pic, 0, 0);
  pic.close();
  return new Promise((ok, no) => { c.toBlob((b) => { if (b) ok(b); else no(new Error('the canvas gave no picture')); }, 'image/webp', 0.84); });
}

const author = (): string => settings.peek().pilot_name.trim() || t(L('Pilot', 'Pilot'));

/** What the main loop of the application needs from a designer that has the screen. */
export interface OpenDesigner { readonly designer: Designer; frame(dt: number): void; resume(): void; dispose(): void }
/** Entry point for the application, see `editor` in src/game/boot.ts. Null opens the start page. */
export async function openEditor(app: { engine: Engine; sim: ISim; audio?: { setAmbience(ids: MapDef['env']['ambience']): void } }, map: MapDef | null): Promise<OpenDesigner> {
  const root = document.createElement('div');
  root.id = 'designer';
  // Above the picture, below the menus: their dialogs and toasts cover the panels
  const ui = document.getElementById('ui');
  if (ui) ui.before(root); else document.body.append(root);
  const designer = new Designer({ engine: app.engine, sim: app.sim, root, ambience: (ids) => app.audio?.setAmbience(ids) });
  await designer.open(map);
  return {
    designer,
    frame: (dt) => { designer.frame(dt); },
    resume: () => designer.land(),
    dispose: () => { designer.close(); root.remove(); },
  };
}
