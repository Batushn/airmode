import { signal } from '@preact/signals';
import { L, t } from '../../core/i18n';
import type { L10n } from '../../core/types';
import { Button, Progress } from '../kit';
import { Wordmark } from '../logo';

export interface BootError { kind: 'webgl' | 'driver' | 'wasm' | 'network' | 'other'; detail?: string }
const state = signal<{ progress: number; label: L10n; error: BootError | null }>({ progress: .05, label: L('Starting', 'Başlıyor'), error: null });

/** Progress of the start, 0..1. The first screen appears when `booted` is set in the store. */
export function bootProgress(progress: number, label?: L10n): void { state.value = { ...state.value, progress, label: label ?? state.value.label }; }
export function bootError(e: BootError): void { state.value = { ...state.value, error: e }; }
export const bootFailed = () => !!state.value.error;

const WHY: Record<BootError['kind'], { title: L10n; text: L10n }> = {
  webgl: { title: L('Your browser cannot draw the scene', 'Tarayıcın sahneyi çizemiyor'), text: L('AIRMODE needs WebGL 2. Turn on hardware acceleration in the browser settings and update the graphics driver, or try Chrome, Edge or Firefox.', 'AIRMODE için WebGL 2 gerekiyor. Tarayıcı ayarlarından donanım hızlandırmayı aç, ekran kartı sürücüsünü güncelle ya da Chrome, Edge veya Firefox dene.') },
  driver: { title: L('The graphics driver stopped', 'Ekran kartı sürücüsü durdu'), text: L('Load the page again. If it keeps happening, choose a lower quality under Settings, Graphics, and close other programs that use the graphics card.', 'Sayfayı yenile. Devam ederse Ayarlar, Grafik bölümünden kaliteyi düşür ve ekran kartını kullanan diğer programları kapat.') },
  wasm: { title: L('The flight physics did not start', 'Uçuş fiziği başlamadı'), text: L('WebAssembly seems to be blocked. Company networks and strict browser settings do that. Another browser usually helps.', 'WebAssembly engellenmiş görünüyor. Şirket ağları ve sıkı tarayıcı ayarları bunu yapar. Başka bir tarayıcı genelde çözer.') },
  network: { title: L('Some files did not arrive', 'Bazı dosyalar inmedi'), text: L('Check the connection and load the page again. What was downloaded already is kept.', 'Bağlantıyı kontrol edip sayfayı yenile. İnen dosyalar saklandı.') },
  other: { title: L('AIRMODE could not start', 'AIRMODE başlayamadı'), text: L('Load the page again. If it keeps happening, please report it with the text below.', 'Sayfayı yenile. Devam ederse aşağıdaki yazıyla birlikte bildir.') },
};

export function Boot() {
  const s = state.value;
  if (s.error) {
    const w = WHY[s.error.kind];
    return <main class="screen boot boot-error"><Wordmark class="boot-logo" /><section data-hit role="alert"><h1 class="t-title">{t(w.title)}</h1><p>{t(w.text)}</p>{s.error.detail && <pre data-hit>{s.error.detail}</pre>}<Button variant="primary" size="l" icon="reset" onClick={() => location.reload()} autoFocus>{t(L('Load again', 'Yeniden yükle'))}</Button></section></main>;
  }
  return <main class="screen boot"><Wordmark class="boot-logo" /><div class="boot-state"><Progress value={s.progress} label={t(s.label)} /><p>{t(s.label)}</p></div></main>;
}
