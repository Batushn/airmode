import { defaultSettings } from '../../../core/defaults';
import { L, t } from '../../../core/i18n';
import { setSetting, settings } from '../../../core/store';
import type { GameplaySettings } from '../../../core/types';
import { SegmentedControl, Slider, Toggle } from '../../kit';
import { parsePct, pct } from '../../lib/format';
import { Group, Page } from './index';

const D = defaultSettings().gameplay;
/** Bundles of the settings below. Which one is active is read from the values, so hand made mixes are allowed. */
const SETS: Record<'learning' | 'normal' | 'real', Partial<GameplaySettings>> = {
  learning: { damage: 0, battery: 0, motor_heat: false, propwash: .5, ground_effect: 1, wind: 0, auto_reset: true, radio_failsafe: false },
  normal: { damage: 1, battery: 1, motor_heat: false, propwash: 1, ground_effect: 1, wind: 1, auto_reset: true, radio_failsafe: false },
  real: { damage: 2, battery: 2, motor_heat: true, propwash: 1, ground_effect: 1, wind: 1, auto_reset: false, radio_failsafe: true },
};
export function Flying() {
  const g = settings.value.gameplay, set = (p: Partial<GameplaySettings>) => setSetting('gameplay', p);
  const active = (Object.keys(SETS) as (keyof typeof SETS)[]).find((k) => Object.entries(SETS[k]).every(([f, v]) => (g[f as keyof GameplaySettings] ?? false) === v)) ?? 'own';
  return (
    <Page>
      <Group title={t(L('How real', 'Ne kadar gerçek'))}>
        <SegmentedControl<'learning' | 'normal' | 'real' | 'own'> hideLabel label={t(L('How real', 'Ne kadar gerçek'))} value={active} onChange={(v) => { if (v !== 'own') set(SETS[v]); }} options={[
          { value: 'learning', label: t(L('Learning', 'Öğrenme')), hint: t(L('Nothing breaks, the pack never sags, no wind.', 'Hiçbir şey kırılmaz, pil düşmez, rüzgâr yok.')) },
          { value: 'normal', label: t(L('Normal', 'Normal')), hint: t(L('Props can break, the pack sags under load but stays full.', 'Pervane kırılabilir, pil yükte düşer ama bitmez.')) },
          { value: 'real', label: t(L('Like outside', 'Sahadaki gibi')), hint: t(L('Full damage, real battery, hot motors, failsafe.', 'Tam hasar, gerçek pil, ısınan motorlar, failsafe.')) },
          { value: 'own', label: t(L('Own mix', 'Kendi karışımın')), disabled: active !== 'own' }]} />
      </Group>
      <Group title={t(L('Drone', 'Drone'))}>
        <SegmentedControl label={t(L('Damage', 'Hasar'))} value={g.damage} onChange={(v) => set({ damage: v })} options={[{ value: 0, label: t(L('Off', 'Kapalı')) }, { value: 1, label: t(L('Props', 'Pervaneler')) }, { value: 2, label: t(L('Everything', 'Her şey')) }]} />
        <SegmentedControl label={t(L('Battery', 'Pil'))} value={g.battery} onChange={(v) => set({ battery: v })} options={[{ value: 0, label: t(L('Always full', 'Hep dolu')) }, { value: 1, label: t(L('Sags, never empty', 'Düşer, bitmez')) }, { value: 2, label: t(L('Real', 'Gerçek')) }]} />
        <Toggle label={t(L('Motors can overheat', 'Motorlar aşırı ısınabilir'))} value={g.motor_heat} onChange={(v) => set({ motor_heat: v })} />
        <Toggle label={t(L('Radio failsafe', 'Kumanda failsafe'))} value={g.radio_failsafe ?? false} onChange={(v) => set({ radio_failsafe: v })} hint={t(L('Out of radio range the drone disarms and falls.', 'Kumanda menzilinden çıkınca drone disarm olup düşer.'))} />
      </Group>
      <Group title={t(L('Air', 'Hava'))}>
        <Slider label={t(L('Wind', 'Rüzgâr'))} value={g.wind} default={D.wind} min={0} max={2} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ wind: v })} hint={t(L('Every map has its own wind, this scales it.', 'Her haritanın kendi rüzgârı var, bu onu ölçekler.'))} />
        <Slider label={t(L('Propwash', 'Propwash'))} value={g.propwash} default={D.propwash} min={0} max={2} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ propwash: v })} hint={t(L('Shaking when the drone drops into its own air.', 'Drone kendi havasına düşünce gelen titreme.'))} />
        <Slider label={t(L('Ground effect', 'Yer etkisi'))} value={g.ground_effect} default={D.ground_effect} min={0} max={2} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ ground_effect: v })} />
      </Group>
      <Group title={t(L('Help', 'Yardım'))}>
        <Toggle label={t(L('Reset after a crash', 'Düşünce otomatik reset'))} value={g.auto_reset} onChange={(v) => set({ auto_reset: v })} />
        <Slider label={t(L('Wait before the reset', 'Resetten önce bekle'))} value={g.reset_delay_s} default={D.reset_delay_s} min={0} max={5} step={.1} unit="s" disabled={!g.auto_reset} onChange={(v) => set({ reset_delay_s: v })} />
        <Slider label={t(L('Speed of time', 'Zaman hızı'))} value={g.slowmo} default={D.slowmo} min={.25} max={1} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ slowmo: v })} hint={t(L('Slow time for practice. Lap times only count at 100 %.', 'Antrenman için zamanı yavaşlat. Tur süreleri sadece %100 hızda sayılır.'))} />
        <Toggle label={t(L('Racing line', 'Yarış çizgisi'))} value={g.guide_line} onChange={(v) => set({ guide_line: v })} />
        <Toggle label={t(L('Wider gates', 'Daha geniş kapılar'))} value={g.gate_assist} onChange={(v) => set({ gate_assist: v })} hint={t(L('A near miss still counts as a pass.', 'Kıl payı kaçırmak da geçiş sayılır.'))} />
      </Group>
    </Page>
  );
}
