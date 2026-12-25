// Screens and panels of other modules, each in its own chunk, loaded on first use.
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { L, t } from '../../core/i18n';
import { back } from '../../core/store';
import { IconButton, Progress, toast } from '../kit';

type Any = ComponentType<Record<string, unknown>>;
type Mod = Record<string, unknown>;
const found = import.meta.glob<Mod>(['../garage/index.{ts,tsx}', '../blackbox/index.{ts,tsx}', '../replays/index.{ts,tsx}']);
const loader = (dir: string) => Object.entries(found).find(([k]) => k.startsWith(`../${dir}/`))?.[1];
/** An export of `src/ui/<dir>/index`, undefined when the module or the export does not exist. */
export const moduleExport = async (dir: string, name: string): Promise<Any | undefined> => (await loader(dir)?.())?.[name] as Any | undefined;

/** `screen`: covers the page while it loads and goes back when that fails. */
function lazy<P extends object = Record<string, never>>(dir: string, name: string, screen = false): ComponentType<P> {
  let got: ComponentType<P> | undefined;
  return function Lazy(p: P) {
    const [C, set] = useState<ComponentType<P> | undefined>(() => got);
    const [bad, setBad] = useState(false);
    useEffect(() => {
      if (C) return;
      moduleExport(dir, name).then((x) => { if (!x) throw new Error(`src/ui/${dir}/index does not export ${name}`); got = x as unknown as ComponentType<P>; set(() => got); })
        .catch((e) => { console.error('screen failed to load', e); setBad(true); toast(L('This part could not be loaded. Check the connection.', 'Bu bölüm yüklenemedi. Bağlantını kontrol et.'), { kind: 'error' }); if (screen) back(); });
    }, []);
    if (C) return <C {...p} />;
    const wait = !bad && <div class="screen-wait"><Progress label={t(L('Loading', 'Yükleniyor'))} /></div>;
    // On a slow line the way back has to be there before the screen is.
    return screen ? <main class="screen scrim-soft"><header class="screen-head"><IconButton icon="back" variant="solid" label={t(L('Back', 'Geri'))} sound="back" onClick={back} /></header>{wait}</main> : <>{wait}</>;
  };
}
export const Garage = lazy('garage', 'Garage', true), Tune = lazy('garage', 'Tune', true), Blackbox = lazy('blackbox', 'Blackbox', true);
export const BlackboxView = lazy('blackbox', 'BlackboxView'), BlackboxActions = lazy('blackbox', 'BlackboxActions');
export const ReplayAnalysis = lazy<{ recording: import('../../core/types').Recording }>('replays', 'ReplayAnalysis');
