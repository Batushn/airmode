import { useState } from 'preact/hooks';
import { presetFor } from '../../../core/defaults';
import { device } from '../../../core/device';
import { L, t } from '../../../core/i18n';
import { setSetting, settings } from '../../../core/store';
import type { GraphicsSettings, QualityLevel } from '../../../core/types';
import { hud } from '../../hud-state';
import { Button, decimal, Select, SegmentedControl, Slider, Specs, Toggle, toast } from '../../kit';
import { millions, parsePct, pct } from '../../lib/format';
import { filled, offerFull, toggleFull } from '../../lib/fullscreen';
import { guessGpu } from '../../lib/gpu';
import { Group, Page } from './index';

export const QUALITY = [
  { value: 'low', label: L('Low', 'Düşük'), hint: L('Laptops with built-in graphics.', 'Dahili ekran kartlı laptoplar.'), phone: L('Most phones, and every phone that gets warm.', 'Çoğu telefon, ve ısınan her telefon.') },
  { value: 'medium', label: L('Medium', 'Orta'), hint: L('Older gaming cards, newer laptops.', 'Eski oyun kartları, yeni laptoplar.'), phone: L('Phones and tablets of the last two years.', 'Son iki yılın telefon ve tabletleri.') },
  { value: 'high', label: L('High', 'Yüksek'), hint: L('Recent graphics cards.', 'Güncel ekran kartları.'), phone: L('The strongest tablets, plugged in.', 'En güçlü tabletler, şarjdayken.') },
  { value: 'ultra', label: L('Ultra', 'Ultra'), hint: L('Everything on, for strong cards.', 'Her şey açık, güçlü kartlar için.'), phone: L('More than any phone manages for long.', 'Hiçbir telefonun uzun süre kaldıramayacağı kadar.') },
] as const satisfies { value: QualityLevel; label: { en: string; tr: string }; hint: { en: string; tr: string }; phone: { en: string; tr: string } }[];
/** The hint of a preset for this kind of device. */
export const qualityHint = (q: (typeof QUALITY)[number]): string => t(device.mobile ? q.phone : q.hint);
const steps = (...l: { en: string; tr: string }[]) => l.map((x, i) => ({ value: i, label: t(x) }));

export function Graphics() {
  const g = settings.value.graphics, base = presetFor(g.quality);
  const set = (p: Partial<GraphicsSettings>) => setSetting('graphics', p);
  const changed = (Object.keys(base) as (keyof GraphicsSettings)[]).filter((k) => g[k] !== base[k] && k !== 'target_fps' && k !== 'fps_limit').length;
  const [gpu, setGpu] = useState<string | null>(null);
  const detect = () => { const r = guessGpu(); setGpu(r.name); set(presetFor(r.quality)); toast(t(L('Set to {q}', '{q} seçildi'), { q: t(QUALITY.find((q) => q.value === r.quality)!.label) }) + (r.name ? `: ${r.name}` : ''), { kind: 'ok' }); };
  return (
    <Page side={<Stats gpu={gpu} />}>
      <Group title={t(L('Preset', 'Hazır ayar'))} action={<Button size="s" variant="ghost" icon="search" onClick={detect}>{t(L('Detect', 'Algıla'))}</Button>}>
        <SegmentedControl hideLabel label={t(L('Preset', 'Hazır ayar'))} value={g.quality} onChange={(q) => set({ ...presetFor(q), target_fps: g.target_fps, fps_limit: g.fps_limit })} options={QUALITY.map((q) => ({ value: q.value, label: t(q.label), hint: qualityHint(q) }))} />
        {changed > 0 && <p class="group-note"><span>{t(L('{n} settings differ from the preset.', '{n} ayar hazır ayardan farklı.'), { n: changed })}</span><Button size="s" variant="ghost" icon="reset" onClick={() => set({ ...base, target_fps: g.target_fps, fps_limit: g.fps_limit })}>{t(L('Undo changes', 'Değişiklikleri geri al'))}</Button></p>}
      </Group>
      {offerFull && <Group title={t(L('Window', 'Pencere'))}><Toggle label={t(L('Full screen', 'Tam ekran'))} value={filled.value} onChange={toggleFull} /></Group>}
      <Group title={t(L('Frame rate', 'Kare hızı'))}>
        <Select side label={t(L('Target', 'Hedef'))} value={g.target_fps} onChange={(v) => set({ target_fps: v })} options={([30, 60, 90, 120, 144, 240] as const).map((v) => ({ value: v, label: `${v} fps` }))} />
        <Toggle label={t(L('Adjust resolution automatically', 'Çözünürlüğü otomatik ayarla'))} value={g.auto_resolution} onChange={(v) => set({ auto_resolution: v })} hint={t(L('Lowers the resolution for a moment when the target is missed.', 'Hedefin altında kalınca çözünürlüğü kısa süre düşürür.'))} />
        <Slider label={t(L('Resolution', 'Çözünürlük'))} value={g.resolution_scale} default={base.resolution_scale} min={.4} max={1.5} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ resolution_scale: v })} />
        <SegmentedControl label={t(L('Enlarging', 'Büyütme'))} value={g.upscaler} onChange={(v) => set({ upscaler: v })} options={[{ value: 'fsr', label: 'FSR 1', hint: t(L('Keeps edges sharp when the picture is drawn below 100 %.', 'Resim %100\'ün altında çizilince kenarları keskin tutar.')) }, { value: 'smooth', label: t(L('Smooth', 'Yumuşak')), hint: t(L('Plain stretch, a little softer.', 'Düz germe, biraz daha yumuşak.')) }]} />
        <Select side label={t(L('Frame limit', 'Kare sınırı'))} value={g.fps_limit} onChange={(v) => set({ fps_limit: v })} options={[0, 60, 90, 120, 144, 165, 240].map((v) => ({ value: v, label: v ? `${v} fps` : t(L('None', 'Yok')) }))} />
      </Group>
      <Group title={t(L('Picture', 'Görüntü'))}>
        <SegmentedControl label={t(L('Shadows', 'Gölgeler'))} value={g.shadows} onChange={(v) => set({ shadows: v as 0 })} options={steps(L('Off', 'Kapalı'), L('Low', 'Düşük'), L('Medium', 'Orta'), L('High', 'Yüksek'))} />
        <SegmentedControl label={t(L('Contact shadows in corners', 'Köşe gölgeleri (AO)'))} value={g.ao} onChange={(v) => set({ ao: v as 0 })} options={steps(L('Off', 'Kapalı'), L('Normal', 'Normal'), L('Fine', 'İnce'))} />
        <SegmentedControl label={t(L('Edge smoothing', 'Kenar yumuşatma'))} value={g.antialias} onChange={(v) => set({ antialias: v })} options={[{ value: 'off', label: t(L('Off', 'Kapalı')) }, { value: 'fxaa', label: 'FXAA' }, { value: 'smaa', label: 'SMAA' }, { value: 'msaa', label: 'MSAA' }]} />
        <Toggle label={t(L('Bounced light', 'Yansıyan ışık'))} value={g.probes} onChange={(v) => set({ probes: v })} hint={t(L('Light that comes back from walls and ground. Costs loading time, not frame rate.', 'Duvardan ve yerden seken ışık. Kare hızını değil, yükleme süresini etkiler.'))} />
        <Slider label={t(L('Plants', 'Bitki örtüsü'))} value={g.foliage} default={base.foliage} min={0} max={1.5} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ foliage: v })} />
        <Slider label={t(L('View distance', 'Görüş mesafesi'))} value={g.view_distance} default={base.view_distance} min={.5} max={2} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ view_distance: v })} />
        <Slider label={t(L('Motion blur', 'Hareket bulanıklığı'))} value={g.motion_blur} default={base.motion_blur} min={0} max={1} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ motion_blur: v })} />
        <Slider label={t(L('Glow of bright lights', 'Parlak ışık haresi'))} value={g.bloom} default={base.bloom} min={0} max={1} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ bloom: v })} />
      </Group>
    </Page>
  );
}

/** The scene behind the menu is the preview, these are its numbers. */
function Stats({ gpu }: { gpu: string | null }) {
  const s = hud.stats.value;
  if (!s) return null;
  return (
    <div class="stats-plate" data-hit>
      <Specs rows={[[t(L('Frame rate', 'Kare hızı')), `${Math.round(s.fps)} fps`], [t(L('Graphics card', 'Ekran kartı')), `${decimal(s.gpuMs.toFixed(1))} ms`], [t(L('Resolution', 'Çözünürlük')), pct(s.scale)], [t(L('Triangles', 'Üçgen')), millions(s.triangles)]]} />
      {gpu && <p class="t-small t-muted">{gpu}</p>}
      <p class="t-small t-muted">{t(L('Changes show in the scene right away.', 'Değişiklikler sahnede hemen görünür.'))}</p>
    </div>
  );
}
