// Root of the interface. `mountUi(root)` draws every menu and the in-game layer over the engine canvas.
//
//   import { mountUi, bootProgress, bootError } from './ui';
//   mountUi(document.getElementById('ui')!);      // right away: shows the start screen
//   bootProgress(0.4, L('Loading textures', ...)) // while the engine starts
//   installApp(...); await loadContent(...);       // maps, drones and lessons for the menus
//   await loadStore();                            // `booted` in the store opens the first screen
import { render } from 'preact';
import { useEffect } from 'preact/hooks';
import { app } from '../core/app';
import { L, t } from '../core/i18n';
import { back, booted, route, settings, userMaps } from '../core/store';
import { mapInfo } from './content';
import { GameLayer } from './hud';
import { inputDevice, installNav, KitHost, toast } from './kit';
import { FeedbackHost } from './feedback';
import { ControllerSetup } from './controller-setup';
import { HomeScreenHelp } from './home-screen-help';
import { Blackbox, Garage, Tune } from './lib/modules';
import { Boot, bootFailed } from './screens/boot';
import { Credits } from './screens/credits';
import { Home } from './screens/home';
import { Maps } from './screens/maps';
import { Races } from './screens/race';
import { Online } from './screens/online';
import { Replays } from './screens/replays';
import { Settings } from './screens/settings/index';
import { Setup } from './screens/setup';
import { Training } from './screens/train';
import './screens/screens.css';
import './hud/hud.css';

export { bootError, bootProgress, type BootError } from './screens/boot';
export { hud, sticks, flying, resetHud, showLap, showSplit, pushTrick, note } from './hud-state';
export { launch, loadContent, type ContentSource } from './content';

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
      <FeedbackHost />
      <ControllerSetup />
      <HomeScreenHelp />
      <KitHost />
    </div>
  );
}
function View({ screen }: { screen: typeof route.value.screen }) {
  switch (screen) {
    case 'maps': return <Maps />;
    case 'race': return <Races />;
    case 'online': return <Online />;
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

/** Mounts the interface. It shows the start screen until `booted` is set, menus list what loadContent() brings. */
export function mountUi(root: HTMLElement): () => void {
  const off = installNav();
  render(<Root />, root);
  return () => { off(); render(null, root); };
}
