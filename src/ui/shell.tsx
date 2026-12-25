// Frame of every menu screen: the 3D scene stays visible, a title that is also the navigation between the sections, content, key hints.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { L, t } from '../core/i18n';
import { back, go, type Screen as ScreenId } from '../core/store';
import type { L10n } from '../core/types';
import { IconButton, inputDevice, KeyHint, clickSound, hoverSound, onBack, goBack } from './kit';

export const SECTIONS: { id: ScreenId; label: L10n }[] = [
  { id: 'maps', label: L('Maps', 'Haritalar') },
  { id: 'train', label: L('Training', 'Eğitim') },
  { id: 'race', label: L('Races', 'Yarışlar') },
  { id: 'online', label: L('Online', 'Çevrimiçi') },
  { id: 'garage', label: L('Garage', 'Garaj') },
  { id: 'replays', label: L('Replays', 'Tekrarlar') },
  { id: 'settings', label: L('Settings', 'Ayarlar') },
];

export interface ScreenProps {
  /** Section of the title; the others stand beside it. Without it only `title` is shown. */
  section?: ScreenId;
  title?: L10n | string;
  /** Right end of the header. */
  actions?: ComponentChildren;
  children: ComponentChildren;
  /** How much of the scene is darkened for the text. */
  scrim?: 'left' | 'full' | 'soft' | 'none';
  onBack?: () => void;
  /** Extra hints for controller users. */
  hints?: ComponentChildren;
  class?: string;
}
export function Screen({ section, title, actions, children, scrim = 'full', onBack: leave, hints, class: cls }: ScreenProps) {
  const cb = useRef(leave); cb.current = leave;
  useEffect(() => onBack(() => { (cb.current ?? back)(); }), []);
  const text = title ?? SECTIONS.find((s) => s.id === section)?.label ?? '';
  return (
    <main class={`screen scrim-${scrim} ${cls ?? ''}`}>
      <header class="screen-head">
        <IconButton icon="back" label={t(L('Back', 'Geri'))} size="m" variant="solid" sound="none" onClick={goBack} />
        <h1 class="t-title">{typeof text === 'string' ? text : t(text)}</h1>
        {section && <nav class="screen-nav" aria-label={t(L('Sections', 'Bölümler'))}>
          {SECTIONS.filter((s) => s.id !== section).map((s) => <button key={s.id} type="button" onPointerEnter={hoverSound} onClick={() => { clickSound(); go(s.id); }}>{t(s.label)}</button>)}
        </nav>}
        {actions && <div class="screen-actions">{actions}</div>}
      </header>
      <div class="screen-body">{children}</div>
      <Hints>{hints}</Hints>
    </main>
  );
}

/** Only for people who steer with a controller or the keyboard; mouse and touch users do not need it. */
export function Hints({ children }: { children?: ComponentChildren }) {
  const d = inputDevice.value;
  if (d === 'mouse' || d === 'touch') return null;
  return <footer class="screen-hints" aria-hidden="true"><KeyHint k="move">{t(L('Move', 'Gezin'))}</KeyHint><KeyHint k="select">{t(L('Select', 'Seç'))}</KeyHint><KeyHint k="back">{t(L('Back', 'Geri'))}</KeyHint>{children}</footer>;
}
