// Garage and tuning without the game.
//   ?screen=garage|tune  &arg=build|<drone id>  &id=<drone on the bench>  &lang=en|tr  &3d=1 (the real workshop, otherwise a photograph)  &quality=low|medium|high
//   &pad=radio|gamepad|none  &panel (the tuning panel of the pause menu)
// `garage` in the console, for several pictures from one load with tools/shot.mjs --shots:
//   garage.go(screen, arg)  .lang('tr')  .row('motor')  .fit('motor', id)  .tune('expert', 'filters')  .text('Import') clicks the control with that text  .busy() resolves when no number is missing.
import { render } from 'preact';
import type { AppApi } from '../src/core/app';
import { app } from '../src/core/app';
import { lang } from '../src/core/i18n';
import { booted, go, settings, userDrones, type Screen } from '../src/core/store';
import type { DroneConfig } from '../src/core/types';
import { PRESETS } from '../src/drone/index';
import { mountUi, loadContent } from '../src/ui';
import { contentReady } from '../src/ui/content';
import { complete, presentable } from '../src/ui/garage/lib/fix';
import { fakeApp, withSim } from './ui.app';

const q = new URLSearchParams(location.search), root = document.getElementById('ui')!;
const setLang = (l: 'en' | 'tr') => { settings.value = { ...settings.value, language: l }; lang.value = l; document.documentElement.lang = l; };
settings.value = { ...settings.value, seen_intro: true, drone_id: q.get('id') ?? 'vanta-5-freestyle' };
setLang((q.get('lang') ?? 'en') as 'en' | 'tr');
const fake = fakeApp(q.get('pad') ?? 'none');
const sim = withSim();

if (q.has('3d')) {
  const canvas = document.getElementById('view') as HTMLCanvasElement; canvas.hidden = false;
  const [{ Engine }, { GRAPHICS_PRESETS }, { Showroom }] = await Promise.all([import('../src/render/engine'), import('../src/core/defaults'), import('../src/drone/index')]);
  const engine = await Engine.create(canvas, { ...GRAPHICS_PRESETS[(q.get('quality') ?? 'medium') as 'medium'], auto_resolution: false, shadows: 0 }), room = new Showroom(engine);
  await room.enter();
  (app as { showroom: AppApi['showroom'] }).showroom = (d, view = 'home', explode = 0) => { room.setView(view, explode); if (d) void room.setDrone(presentable(d)); };
  let last = performance.now();
  const frame = (now: number) => { requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); if (dt < 1 / 40) return; last = now; room.update(dt); engine.render(dt); };
  requestAnimationFrame(frame);
} else { const img = document.getElementById('photo') as HTMLImageElement; img.hidden = false; img.src = './ui/workshop.jpg'; await img.decode(); }

const own = (id: string, name: string, from: string, change: (d: DroneConfig) => void): DroneConfig => { const { preset: _p, blurb: _b, ...d } = structuredClone(PRESETS.find((p) => p.id === from) ?? PRESETS[0]!); const c = { ...d, id, name }; change(c); return c; };
const mine = [
  own('own-a', 'Bando 5', 'vanta-5-freestyle', (d) => { d.appearance = { ...d.appearance, prop_color: '#ff4f9a', frame_color: '#29c4ff' }; d.tune = { ...d.tune, 'fc.d_roll': 38, 'fc.d_pitch': 44 }; d.profiles = [{ name: 'Before the crash', tune: { ...d.tune, 'fc.p_roll': 52, 'fc.f_roll': 90 } }]; }),
  own('own-b', 'Wrong pack', 'vanta-5-freestyle', (d) => { const small = PRESETS.find((p) => p.id.startsWith('whoop')) ?? PRESETS[0]!; d.parts = { ...d.parts, battery: small.parts.battery }; }),
  // Saved by an older version with a motor that is not sold any more.
  own('own-c', 'From last year', 'vanta-5-freestyle', (d) => { d.parts = { ...d.parts, motor: 'retired-2207' }; }),
];
mountUi(root);
void loadContent({
  maps: async () => [],
  async drones() { const { droneStats, toSimParams } = await import('../src/drone/index'); const s = await sim; return { presets: PRESETS, stats: (d) => (complete(d) ? droneStats(d, s.performance(toSimParams(d))) : null) }; },
  lessons: async () => ({ lessons: [], chapters: [] }),
});
await new Promise<void>((done) => { const stop = contentReady.subscribe((v) => { if (v) { done(); queueMicrotask(() => stop()); } }); });
userDrones.value = [...userDrones.value.filter((d) => !d.id.startsWith('own-')), ...mine];
booted.value = true;
const [state, builder, tune, parts] = await Promise.all([import('../src/ui/garage/state'), import('../src/ui/garage/views/builder'), import('../src/ui/garage/views/tune'), import('../src/ui/garage/views/parts')]);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Until the thrust stand and the test flights have answered. */
async function busy(max = 15000): Promise<void> { const t0 = performance.now(); await wait(350); while (performance.now() - t0 < max && document.querySelector('.busy, .g-dots, .g-wait')) await wait(80); await wait(250); }
const text = (s: string) => { const e = [...document.querySelectorAll<HTMLElement>('.am button, .am summary, .am [role="tab"]')].find((x) => x.textContent?.trim() === s || x.getAttribute('aria-label') === s || x.title === s) ?? ['.am button, .am summary', '.am li'].map((q) => [...document.querySelectorAll<HTMLElement>(q)].find((x) => x.textContent?.includes(s))).find(Boolean); if (!e) throw new Error(`nothing says "${s}"`); e.click(); };
const type = (sel: string, v: string) => { const e = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(sel); if (!e) throw new Error(`no ${sel}`); e.value = v; e.dispatchEvent(new InputEvent('input', { bubbles: true })); };
Object.assign(window, { garage: {
  go: (s: Screen, arg?: string) => go(s, arg), lang: setLang, state, busy, text, type, fake, app, settings,
  open: (id: string) => state.open(id), row: (r: string) => { builder.row.value = r as never; },
  fit: (kind: string, id: string) => state.edit((d) => parts.swap(d, kind as never, id)), tune: tune.showTune,
} });
if (q.has('panel')) {
  // Through the front door like the pause menu, which also brings the style sheet.
  const { TunePanel } = await import('../src/ui/garage/index'), box = document.createElement('div');
  box.className = 'over pause pause-wide'; box.innerHTML = '<header class="screen-head"><h2 class="t-title">Tune the drone</h2></header><div class="pause-tune"></div>';
  root.querySelector('.am')!.append(box); box.style.zIndex = '1'; render(<TunePanel />, box.querySelector('.pause-tune')!);
} else go((q.get('screen') ?? 'garage') as Screen, q.get('arg') ?? undefined);
await document.fonts.ready;
await busy(9000);
(window as unknown as { __ready: boolean }).__ready = true;
