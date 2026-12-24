import { useEffect } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { app } from '../../../core/app';
import { L, t } from '../../../core/i18n';
import { route } from '../../../core/store';
import type { L10n } from '../../../core/types';
import { currentDrone } from '../../content';
import { Tabs, type IconName } from '../../kit';
import { Screen } from '../../shell';
import { Controls } from './controls';
import { Data } from './data';
import { Flying } from './flying';
import { Goggles } from './goggles';
import { Graphics } from './graphics';
import { General } from './general';
import { OsdEditor } from './osd';
import { Sound } from './sound';

const TABS: { id: string; label: L10n; icon: IconName; view: () => ComponentChildren }[] = [
  { id: 'controls', label: L('Controls', 'Kontroller'), icon: 'controller', view: Controls },
  { id: 'graphics', label: L('Graphics', 'Grafik'), icon: 'screen', view: Graphics },
  { id: 'goggles', label: L('Goggles', 'Gözlük'), icon: 'goggles', view: Goggles },
  { id: 'osd', label: L('OSD', 'OSD'), icon: 'osd', view: OsdEditor },
  { id: 'flying', label: L('Realism', 'Gerçekçilik'), icon: 'drone', view: Flying },
  { id: 'sound', label: L('Sound', 'Ses'), icon: 'sound', view: Sound },
  { id: 'general', label: L('Language and display', 'Dil ve görünüm'), icon: 'language', view: General },
  { id: 'data', label: L('Your data', 'Verilerin'), icon: 'data', view: Data },
];

/** `embedded` shows the same settings inside the pause menu. */
export function SettingsPanel({ tab, onTab }: { tab: string; onTab: (id: string) => void }) {
  const View = (TABS.find((x) => x.id === tab) ?? TABS[0]!).view;
  return (
    <div class="settings">
      <Tabs vertical shoulder class="settings-tabs" label={t(L('Settings', 'Ayarlar'))} value={tab} onChange={onTab} tabs={TABS.map((x) => ({ id: x.id, label: t(x.label), icon: x.icon }))} />
      <div class="settings-view" role="tabpanel" key={tab}><View /></div>
    </div>
  );
}

export function Settings() {
  const tab = TABS.some((x) => x.id === route.value.arg) ? route.value.arg! : 'controls';
  useEffect(() => { app.showroom(currentDrone.peek() ?? null, 'home'); }, []);
  return <Screen section="settings" class="settings-screen" scrim="soft"><SettingsPanel tab={tab} onTab={(id) => { route.value = { ...route.value, arg: id }; }} /></Screen>;
}

/** Block of related settings with a heading. */
export function Group({ title, note, children, action }: { title: string; note?: string; children: ComponentChildren; action?: ComponentChildren }) {
  return <section class="group"><header><h2 class="t-head">{title}</h2>{action}{note && <p class="k-hint">{note}</p>}</header><div class="group-body">{children}</div></section>;
}
/** Column of settings; `side` stays beside it. */
export function Page({ children, side }: { children: ComponentChildren; side?: ComponentChildren }) {
  return <><div class="settings-page" data-hit>{children}</div>{side && <aside class="settings-side">{side}</aside>}</>;
}
