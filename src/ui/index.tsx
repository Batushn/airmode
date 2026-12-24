// Root of the interface. `mountUi(root)` draws every menu and the in-game layer over the engine canvas.
//
//   import { mountUi, bootProgress, bootError } from './ui';
//   mountUi(document.getElementById('ui')!);      // right away: shows the start screen
//   bootProgress(0.4, L('Loading textures', ...)) // while the engine starts
//   await loadStore(); installApp(...);           // `booted` in the store opens the first screen
import { effect } from '@preact/signals';
import { render, type ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { app } from '../core/app';
import { L, t } from '../core/i18n';
import { back, booted, route, settings, userMaps } from '../core/store';
import { loadContent, mapInfo, type ContentSource } from './content';
import { GameLayer } from './hud';
import { inputDevice, installNav, KitHost, Progress, toast } from './kit';
import { Boot, bootFailed } from './screens/boot';
import { Credits } from './screens/credits';
import { Home } from './screens/home';
import { Maps } from './screens/maps';
import { Races } from './screens/race';
import { Replays } from './screens/replays';
import { Settings } from './screens/settings/index';
import { Setup } from './screens/setup';
import { Training } from './screens/train';
import { source } from './source';
import './screens/screens.css';
import './hud/hud.css';

export { bootError, bootProgress, type BootError } from './screens/boot';
export { hud, sticks, flying, resetHud, showLap, showSplit, pushTrick, note } from './hud-state';
export { launch, loadContent, type ContentSource } from './content';

/** Loads a screen of another module on first use. */
function lazy(load: () => Promise<ComponentType>): ComponentType {
  let got: ComponentType | undefined;
  return function Lazy() {
    const [C, set] = useState<ComponentType | undefined>(() => got);
    useEffect(() => { if (!C) load().then((x) => { got = x; set(() => x); }, (e) => { console.error('screen failed to load', e); toast(L('This screen could not be loaded. Check the connection.', 'Bu ekran yüklenemedi. Bağlantını kontrol et.'), { kind: 'error' }); back(); }); }, []);
    return C ? <C /> : <main class="screen scrim-soft"><div class="screen-wait"><Progress label={t(L('Loading', 'Yükleniyor'))} /></div></main>;
  };
}

type Mod = Record<string, unknown>;
const screenModules = import.meta.glob<Mod>(['./garage/index.{ts,tsx}', './blackbox/index.{ts,tsx}', './replays/index.{ts,tsx}']);
/** Screens of other modules, by export name. */
const from = (dir: string, name: string) => async (): Promise<ComponentType> => {
  const load = Object.entries(screenModules).find(([k]) => k.startsWith(`./${dir}/`))?.[1];
  const C = load && (await load())[name];
  if (!C) throw new Error(`${dir} has no ${name}`);
  return C as ComponentType;
};
const Garage = lazy(from('garage', 'Garage')), Tune = lazy(from('garage', 'Tune')), Blackbox = lazy(from('blackbox', 'Blackbox'));

/** The designer brings its own interface over the scene. */
function Designer() {
  const id = route.value.arg;
  useEffect(() => {
    const own = userMaps.peek().find((m) => m.id === id), start = async () => app.edit(own ?? (id ? (await mapInfo(id)?.load()) ?? null : null));
    start().catch((e) => { console.error('designer failed', e); toast(L('The map designer could not start.', 'Harita tasarımı açılamadı.'), { kind: 'error' }); back(); });
  }, [id]);
  return null;
}

function Root() {
  const s = settings.value, r = route.value, i = s.interface;
  useEffect(() => { const e = document.documentElement; e.style.setProperty('--ui-scale', String(i.scale)); if (i.motion === 'auto') delete e.dataset.motion; else e.dataset.motion = i.motion; }, [i.scale, i.motion]);
  const d = inputDevice.value;
  return (
    <div class="am" data-nav={d === 'mouse' || d === 'touch' ? 'pointer' : 'pad'} data-screen={r.screen}>
      {!booted.value || bootFailed() ? <Boot /> : !s.seen_intro && r.screen !== 'game' ? <Setup /> : <View key={r.screen} screen={r.screen} />}
      <KitHost />
    </div>
  );
}
function View({ screen }: { screen: typeof route.value.screen }) {
  switch (screen) {
    case 'maps': return <Maps />;
    case 'race': return <Races />;
    case 'train': return <Training />;
    case 'garage': return <Garage />;
    case 'tune': return <Tune />;
    case 'blackbox': return <Blackbox />;
    case 'designer': return <Designer />;
    case 'replays': return <Replays />;
    case 'settings': return <Settings />;
    case 'credits': return <Credits />;
    case 'game': return <GameLayer />;
    default: return <Home />;
  }
}

/** Mounts the interface. It shows the start screen until the store is ready, then loads what the menus list. */
export function mountUi(root: HTMLElement, content: ContentSource = source): () => void {
  const off = installNav();
  const stop = effect(() => { if (booted.value) void loadContent(content); });
  render(<Root />, root);
  return () => { off(); stop(); render(null, root); };
}
