import { bus } from '../../../core/events';
import { defaultSettings } from '../../../core/defaults';
import { L, t } from '../../../core/i18n';
import { setSetting, settings } from '../../../core/store';
import type { AudioSettings } from '../../../core/types';
import { SegmentedControl, Slider, Toggle } from '../../kit';
import { parsePct, pct } from '../../lib/format';
import { Group, Page } from './index';

const D = defaultSettings().audio;
const LEVELS: [key: 'motors' | 'wind' | 'ambience' | 'crash' | 'ui', label: { en: string; tr: string }][] = [
  ['motors', L('Motors and props', 'Motor ve pervane')], ['wind', L('Wind', 'Rüzgâr')], ['ambience', L('Surroundings', 'Çevre sesleri')], ['crash', L('Crashes', 'Çarpışmalar')], ['ui', L('Menus and signals', 'Menü ve uyarılar')],
];
export function Sound() {
  const a = settings.value.audio, set = (p: Partial<AudioSettings>) => setSetting('audio', p);
  return (
    <Page>
      <Group title={t(L('Volume', 'Ses düzeyi'))}>
        <Slider label={t(L('Everything', 'Genel'))} value={a.master} default={D.master} min={0} max={1} step={.01} format={pct} parse={parsePct} onChange={(v) => set({ master: v })} onCommit={() => bus.emit('ui:confirm')} />
        {LEVELS.map(([k, label]) => <Slider key={k} label={t(label)} value={a[k]} default={D[k]} min={0} max={1} step={.01} format={pct} parse={parsePct} onChange={(v) => set({ [k]: v })} onCommit={k === 'ui' ? () => bus.emit('ui:confirm') : undefined} />)}
      </Group>
      <Group title={t(L('Listening position', 'Nereden duyuyorsun'))}>
        <SegmentedControl hideLabel label={t(L('Listening position', 'Nereden duyuyorsun'))} value={a.mode} onChange={(v) => set({ mode: v })} options={[
          { value: 'onboard', label: t(L('On the drone', 'Drone üzerinde')), hint: t(L('Like the audio channel of an analog video link: motors and wind up close.', 'Analog görüntünün ses kanalı gibi: motorlar ve rüzgâr yakından.')) },
          { value: 'pilot', label: t(L('At the pilot', 'Pilotun yanında')), hint: t(L('You stand at the launch spot and hear the drone pass by.', 'Kalkış yerinde durup drone’un geçişini duyarsın.')) }]} />
        <Toggle label={t(L('Speak lap times', 'Tur sürelerini sesli söyle'))} value={a.voice_laps} onChange={(v) => set({ voice_laps: v })} />
      </Group>
    </Page>
  );
}
