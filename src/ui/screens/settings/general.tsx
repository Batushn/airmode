import { L, t } from '../../../core/i18n';
import { setSetting, settings } from '../../../core/store';
import type { InterfaceSettings } from '../../../core/types';
import { SegmentedControl, Slider, TextField, Toggle } from '../../kit';
import { parsePct, pct } from '../../lib/format';
import { Group, Page } from './index';

export function General() {
  const s = settings.value, set = (p: Partial<InterfaceSettings>) => setSetting('interface', p);
  return (
    <Page>
      <Group title={t(L('Pilot', 'Pilot'))}>
        <TextField label={t(L('Pilot name', 'Pilot adı'))} value={s.pilot_name} maxLength={18} icon="user" onChange={(v) => setSetting('pilot_name', v)} hint={t(L('Shown in the OSD and on the maps you build.', 'OSD’de ve yaptığın haritalarda görünür.'))} />
        <SegmentedControl label={t(L('Language', 'Dil'))} value={s.language} onChange={(v) => setSetting('language', v)} options={[{ value: 'en', label: 'English' }, { value: 'tr', label: 'Türkçe' }]} />
        <SegmentedControl label={t(L('Units', 'Birimler'))} value={s.osd.units} onChange={(v) => setSetting('osd', { units: v })} options={[{ value: 'metric', label: t(L('Metric', 'Metrik')), hint: 'km/h, m, g' }, { value: 'imperial', label: t(L('Imperial', 'İngiliz')), hint: 'mph, ft, oz' }]} />
      </Group>
      <Group title={t(L('Interface', 'Arayüz'))}>
        <Slider label={t(L('Size of text and buttons', 'Yazı ve düğme boyutu'))} value={s.interface.scale} default={1} min={.8} max={1.4} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ scale: v })} />
        <SegmentedControl label={t(L('Motion', 'Hareket'))} value={s.interface.motion} onChange={(v) => set({ motion: v })} options={[{ value: 'auto', label: t(L('As the system', 'Sistem gibi')) }, { value: 'full', label: t(L('On', 'Açık')) }, { value: 'reduced', label: t(L('Reduced', 'Azaltılmış')) }]} />
        <Toggle label={t(L('Race clock and hints while flying', 'Uçarken yarış saati ve ipuçları'))} value={s.interface.hud} onChange={(v) => set({ hud: v })} />
        <Toggle label={t(L('Tips on the loading screen', 'Yükleme ekranında ipuçları'))} value={s.interface.tips} onChange={(v) => set({ tips: v })} />
      </Group>
    </Page>
  );
}
