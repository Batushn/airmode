// The whole interface over a photograph, without engine and game.
//   ?screen=home|maps|race|train|replays|settings|credits|garage|tune|blackbox  &arg=<settings tab, map or lesson id>
//   ?overlay=<name from ui.overlays.ts>    ?boot | ?booterror | ?setup    ?kit
//   &lang=en|tr  &bg=<photo in dev/ui>  &pad=radio|gamepad|none  &new (a pilot without times and stars)  &motion=reduced  &scale=1.2
// `ui` in the console: ui.go('maps'), ui.overlay('race'), ui.lang('tr'), ui.bg('bright'), several pictures from one load with tools/shot.mjs --shots.
import { render } from 'preact';
import { bestTimes, booted, go, progress, route, setSetting, settings } from '../src/core/store';
import type { InputFrame } from '../src/core/types';
import type { Screen } from '../src/core/store';
import { lang } from '../src/core/i18n';

type Lang = typeof lang.value;

const q = new URLSearchParams(location.search), root = document.getElementById('ui')!, scene = document.getElementById('scene') as HTMLImageElement;
const bg = (name: string) => { scene.src = `./ui/${name}.jpg`; return scene.decode(); };
await bg(q.get('bg') ?? (q.has('overlay') ? 'track' : 'workshop'));
if (q.has('kit')) { const { KitPage } = await import('./ui.kit'); render(<KitPage />, root); } else {
  const [{ mountUi, bootError, bootProgress, loadContent }, { fakeApp, withSim }, { MAPS, PICTURE, times, flight }, { pictures, lastSession, contentReady }, { resetHud, hud }] = await Promise.all([import('../src/ui'), import('./ui.app'), import('./ui.fixtures'), import('../src/ui/content'), import('../src/ui/hud-state')]);
  const pad = q.get('pad') ?? 'radio', src: InputFrame['source'] = pad === 'none' ? 'keyboard' : pad as InputFrame['source'];
  const setLang = (l: Lang) => { settings.value = { ...settings.value, language: l }; lang.value = l; document.documentElement.lang = l; };
  const old = !q.has('new') && !q.has('setup');
  settings.value = { ...settings.value, seen_intro: !q.has('setup'), drone_id: 'vanta-5-freestyle' };
  setLang((q.get('lang') ?? 'en') as Lang);
  if (q.has('motion')) setSetting('interface', { motion: 'reduced' });
  if (q.has('scale')) setSetting('interface', { scale: Number(q.get('scale')) });
  if (old) { bestTimes.value = times(); lastSession.value = { map: 'meadow-gp', course: 'c1', mode: 'race' }; } else lastSession.value = null;
  pictures.url = (id) => `./ui/${PICTURE.get(id) ?? 'field'}.jpg`;
  const fake = fakeApp(pad), sim = withSim();
  mountUi(root);
  void loadContent({
    maps: async () => MAPS,
    async drones() { const { PRESETS, droneStats, toSimParams } = await import('../src/drone/index'); const s = await sim; return { presets: PRESETS, stats: (d) => droneStats(d, s.performance(toSimParams(d))) }; },
    async lessons() { const { LESSONS, CHAPTERS } = await import('../src/game/lessons/index'); return { lessons: LESSONS, chapters: CHAPTERS }; },
  });
  // The real OSD over the photograph, to see that nothing collides.
  const osd = document.getElementById('osd') as HTMLCanvasElement;
  const overlay = async (name: string, map?: string) => {
    const [{ showOverlay }, { drawPreview }] = await Promise.all([import('./ui.overlays'), import('../src/osd/index')]);
    await showOverlay(name, fake, src, map);
    osd.hidden = /^(loading|replay|photo|result)/.test(name);
    if (!osd.hidden) { drawPreview(osd, { ...settings.value.osd, sticks: false }); }
  };
  const page = (screen: Screen, arg?: string) => { resetHud(); osd.hidden = true; hud.loading.value = null; hud.showStats.value = false; go(screen, arg); };
  (window as unknown as { ui: unknown }).ui = { go: page, overlay, lang: setLang, bg, route, settings, set: setSetting, hud, pad: fake.pad };
  if (q.has('boot')) bootProgress(.62, { en: 'Compiling shaders', tr: 'Shader’lar derleniyor' });
  else if (q.has('booterror')) bootError({ kind: (q.get('booterror') || 'webgl') as 'webgl', detail: 'WebGL2RenderingContext is null' });
  else {
    booted.value = true;
    await new Promise<void>((done) => { const stop = contentReady.subscribe((v) => { if (v) { done(); queueMicrotask(() => stop()); } }); });
    if (old) { const { LESSONS } = await import('../src/game/lessons'); progress.value = Object.fromEntries(LESSONS.slice(0, 9).map((l, i) => [l.id, { stars: [3, 3, 2, 3, 2, 3, 1, 2, 1][i]!, score: 0, date: '2026-11-12T18:24:00.000Z' }])); }
    if (old) {
      const [{ saveRecording }, { PRESETS }] = await Promise.all([import('../src/game/recording'), import('../src/drone/index')]), T = times();
      for (const [i, key] of [[1, 'best/meadow-gp/c1'], [4, 'best/night-circuit/c1'], [3, 'run/port']] as const) { const b = T[i]!; await saveRecording(await flight(b.map, b.course, b.time, b.date, PRESETS.find((d) => d.id === b.drone) ?? PRESETS[0]!), key); }
      await saveRecording(await flight('meadow-gp', 'c1', 81.34, '2026-11-20T19:02:00.000Z', PRESETS[0]!), 'run/meadow');
    }
    if (q.has('screen')) go(q.get('screen') as Screen, q.get('arg') ?? undefined);
    if (q.has('overlay')) await overlay(q.get('overlay')!, q.get('arg') ?? undefined);
  }
}
await document.fonts.ready;
await new Promise((r) => setTimeout(r, 300));
(window as unknown as { __ready: boolean }).__ready = true;
