// The map designer inside the real application, plus a robot hand for scripted checks.
//   ?template=field|hall|canyon|forest|city|stadium|whoop   ?map=<id of a built-in map>   nothing: start page
//   &lang=en|tr  &quality=low|medium|high|ultra  &guide (shows the first steps)
// `play` in the console: play.click(...play.at(0, -20)), play.drag, play.key('KeyG'), play.course(), several pictures with tools/shot.mjs --shots.
import * as THREE from 'three';
import type { OpenDesigner } from '../src/editor/index';
import type { TemplateId } from '../src/editor/templates';
import { boot } from '../src/game/boot';
import { go, setSetting, settings } from '../src/core/store';
import { PREFS, savePrefs } from '../src/editor/storage';

const q = new URLSearchParams(location.search);
const sleep = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });
const until = async (what: string, ok: () => boolean, s = 60): Promise<void> => { const end = performance.now() + s * 1000; while (!ok()) { if (performance.now() > end) throw new Error(`timeout: ${what}`); await sleep(30); } };

const booted = await boot({ query: `lang=${q.get('lang') ?? 'en'}&quality=${q.get('quality') ?? 'high'}` });
(window as unknown as { __ready: boolean }).__ready = false;
if (!booted) throw new Error('the application did not start');
const app = booted;
settings.value = { ...settings.value, seen_intro: true };
setSetting('interface', {});
await savePrefs({ ...PREFS, seenGuide: !q.has('guide') });

const open = (): OpenDesigner => (app as unknown as { takeover: OpenDesigner }).takeover;
const ed = () => open().designer.editor.value!;
const _v = new THREE.Vector3();

/** Moves like a person: the pointer events of a mouse, one frame apart. */
const play = {
  port: (): HTMLElement => document.querySelector<HTMLElement>('.ed-port')!,
  fire(type: string, x: number, y: number, o: PointerEventInit = {}): void {
    const t = play.port();
    t.setPointerCapture = () => undefined;
    t.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y, ...o }));
  },
  async frames(n = 2): Promise<void> { const end = app.frames + n; await until('frames', () => app.frames >= end); },
  async move(x: number, y: number, o: PointerEventInit = {}): Promise<void> { play.fire('pointermove', x, y, o); await play.frames(2); },
  async click(x: number, y: number, o: PointerEventInit = {}): Promise<void> { await play.move(x, y, o); play.fire('pointerdown', x, y, { button: 0, buttons: 1, ...o }); await play.frames(1); play.fire('pointerup', x, y, { button: 0, ...o }); await play.frames(2); },
  async drag(x0: number, y0: number, x1: number, y1: number, steps = 10, o: PointerEventInit = {}): Promise<void> {
    await play.move(x0, y0, o);
    play.fire('pointerdown', x0, y0, { button: 0, buttons: 1, ...o });
    for (let i = 1; i <= steps; i++) { const k = i / steps; play.fire('pointermove', x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, { buttons: 1, movementX: (x1 - x0) / steps, movementY: (y1 - y0) / steps, ...o }); await play.frames(1); }
    play.fire('pointerup', x1, y1, { button: 0, ...o });
    await play.frames(3);
  },
  async key(code: string, o: KeyboardEventInit = {}): Promise<void> {
    const key = o.key ?? (/^Key(.)$/.exec(code)?.[1]?.toLowerCase() ?? code);
    window.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true, ...o }));
    await play.frames(2);
    window.dispatchEvent(new KeyboardEvent('keyup', { code, key, bubbles: true, ...o }));
  },
  /** Presses a button of the panels by its text or label. */
  async press(text: string, root: ParentNode = document): Promise<void> {
    const all = [...root.querySelectorAll<HTMLElement>('button, [role=tab]')].filter((b) => b.offsetParent !== null);
    const b = all.find((e) => e.textContent?.trim() === text || e.getAttribute('aria-label') === text) ?? all.find((e) => e.textContent?.includes(text) || e.title?.includes(text));
    if (!b) throw new Error(`no button "${text}"`);
    b.click();
    await sleep(60);
  },
  /** Where a place on the ground is on the screen. */
  at(x: number, z: number, up = 0): [number, number] {
    const c = app.engine.camera, e = ed();
    c.updateMatrixWorld();
    _v.set(x, e.ground(x, z) + up, z).project(c);
    return [((_v.x + 1) / 2) * innerWidth, ((1 - _v.y) / 2) * innerHeight];
  },
  /** Stands the camera somewhere, looking at a point. */
  async look(from: [number, number, number], to: [number, number, number]): Promise<void> {
    const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], h = Math.hypot(d[0], d[2]);
    ed().cam.load({ pos: from, yaw: Math.atan2(-d[0], -d[2]), pitch: Math.atan2(d[1], h), dist: Math.hypot(h, d[1]), top: false, topHeight: 100 });
    app.engine.cut();
    await play.frames(4);
  },
  async settled(): Promise<void> { await ed().stage.settle(); await until('thumbnails', () => [...document.querySelectorAll('.ed-shelf .ed-pic, .ed-gates .ed-pic')].filter((p) => p.getBoundingClientRect().top < innerHeight).every((p) => p.querySelector('img')), 20).catch(() => undefined); await app.engine.materials.settled(); await play.frames(3); },
  /** What a new user does: six clicks for a course, one to close the lap. Returns what came out and how much work it was. */
  async course(points: [number, number][] = [[0, -18], [22, -38], [42, -16], [30, 14], [4, 26], [-20, 4]]) {
    const t0 = performance.now();
    await play.key('KeyG');
    for (const [x, z] of points) await play.click(...play.at(x, z));
    await play.click(...play.at(...points[0], 1));
    await sleep(400);
    const e = ed(), c = e.course.value;
    return { actions: points.length + 2, robot_s: (performance.now() - t0) / 1000, tool: e.tool.value, kind: c?.kind, gates: c?.gates.length, laps: c?.laps, spawns: e.map.spawns, line: e.line.value && { ...e.line.value, points: e.line.value.points.length }, problems: e.problems.value.map((p) => `${p.level}: ${p.text.en}`) };
  },
};
Object.assign(window, { play, app, designer: open, ed, sleep, until, THREE });

go('designer', q.get('map') ?? undefined);
await until('designer', () => !!open() && open().designer.view.value !== 'loading', 90);
const template = q.get('template');
if (template) await open().designer.create(template as TemplateId);
if (open().designer.view.value === 'edit') await play.settled();
(window as unknown as { __ready: boolean }).__ready = true;
