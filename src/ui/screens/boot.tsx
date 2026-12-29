import { signal } from '@preact/signals';
import { L, t } from '../../core/i18n';
import type { L10n } from '../../core/types';
import { Button, Progress } from '../kit';
import { Wordmark } from '../logo';
import { webglHelp, type HelpStep } from '../lib/webgl-help';

export interface BootError { kind: 'webgl' | 'webgl-old' | 'webgl-features' | 'driver' | 'wasm' | 'network' | 'other'; detail?: string }
const copied = signal(false);
const state = signal<{ progress: number; label: L10n; error: BootError | null }>({ progress: .05, label: L('Starting', 'Başlıyor'), error: null });

/** Progress of the start, 0..1. The first screen appears when `booted` is set in the store. */
export function bootProgress(progress: number, label?: L10n): void { state.value = { ...state.value, progress, label: label ?? state.value.label }; }
export function bootError(e: BootError): void { state.value = { ...state.value, error: e }; }
export const bootFailed = () => !!state.value.error;

const WHY: Record<BootError['kind'], { title: L10n; text: L10n }> = {
  webgl: {
    title: L('The browser has no access to the graphics card', 'Tarayıcı ekran kartına erişemiyor'),
    text: L('Either WebGL is switched off, or the graphics driver crashed once and the browser has blocked it for this page since. Try these in order:', 'Ya WebGL kapalı, ya da ekran kartı sürücüsü bir kere çöktü ve tarayıcı o zamandan beri bu sayfaya erişimi kesti. Sırayla dene:'),
  },
  'webgl-old': { title: L('This browser is too old for AIRMODE', 'Bu tarayıcı AIRMODE için fazla eski'), text: L('AIRMODE needs WebGL 2: a current Chrome, Edge or Firefox, or Safari 15 or later (iPhone and iPad: iOS 15 or later).', 'AIRMODE için WebGL 2 gerekiyor: güncel bir Chrome, Edge ya da Firefox, veya Safari 15 ve üstü (iPhone ve iPad\'de iOS 15 ve üstü).') },
  'webgl-features': { title: L('The graphics card lacks a feature AIRMODE needs', 'Ekran kartında AIRMODE\'un ihtiyaç duyduğu bir özellik yok'), text: L('It cannot draw into half float pictures (name below). A current graphics driver or another browser usually has it.', 'Yarım hassasiyetli resimlere çizemiyor (adı aşağıda). Güncel bir ekran kartı sürücüsü ya da başka bir tarayıcıda genelde var.') },
  driver: { title: L('The graphics driver stopped twice', 'Ekran kartı sürücüsü iki kere durdu'), text: L('Safe mode starts with the lowest graphics, which most cards manage. Close other programs that use the graphics card, games and video editors above all.', 'Güvenli mod en düşük grafiklerle başlar, çoğu kart bunu kaldırır. Ekran kartını kullanan diğer programları kapat, özellikle oyunları ve video düzenleyicileri.') },
  wasm: { title: L('The flight physics did not start', 'Uçuş fiziği başlamadı'), text: L('WebAssembly seems to be blocked. Company networks and strict browser settings do that. Another browser usually helps.', 'WebAssembly engellenmiş görünüyor. Şirket ağları ve sıkı tarayıcı ayarları bunu yapar. Başka bir tarayıcı genelde çözer.') },
  network: { title: L('Some files did not arrive', 'Bazı dosyalar inmedi'), text: L('Check the connection and load the page again. What was downloaded already is kept.', 'Bağlantıyı kontrol edip sayfayı yenile. İnen dosyalar saklandı.') },
  other: { title: L('AIRMODE could not start', 'AIRMODE başlayamadı'), text: L('Load the page again. If it keeps happening, please report it with the text below.', 'Sayfayı yenile. Devam ederse aşağıdaki yazıyla birlikte bildir.') },
};

/** The start with the lowest graphics, see src/game/boot.ts. */
function safeStart(): void {
  const q = new URLSearchParams(location.search);
  q.set('safe', '1');
  location.replace(`${location.pathname}?${q}${location.hash}`);
}

/** What helps to understand a report: browser, device and graphics chip. Nothing that names the pilot. */
function report(e: BootError): string {
  const n = navigator as Navigator & { deviceMemory?: number };
  let gl2 = false, gl1 = false, chip = '';
  try {
    const c = document.createElement('canvas'), g = c.getContext('webgl2') ?? c.getContext('webgl');
    gl2 = g instanceof WebGL2RenderingContext; gl1 = !!g;
    const info = g?.getExtension('WEBGL_debug_renderer_info');
    chip = g ? String(g.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : g.RENDERER)) : '';
    g?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* the probe itself may fail */ }
  return [
    `AIRMODE: ${e.kind}${e.detail ? ` (${e.detail})` : ''}`,
    `Browser: ${n.userAgent}`,
    `Screen: ${screen.width}x${screen.height} @${devicePixelRatio}, touch ${n.maxTouchPoints}, cores ${n.hardwareConcurrency ?? '?'}, memory ${n.deviceMemory ?? '?'} GB`,
    `WebGL 2: ${gl2 ? 'yes' : 'no'}, WebGL 1: ${gl1 ? 'yes' : 'no'}${chip ? `, ${chip}` : ''}`,
  ].join('\n');
}

const copiedCode = signal('');
/** The steps for this system and browser; addresses and commands can be copied with one press. */
function Steps({ steps }: { steps: HelpStep[] }) {
  const copy = (code: string) => { navigator.clipboard?.writeText(code).then(() => { copiedCode.value = code; }, () => undefined); };
  return (
    <ol class="boot-steps" data-hit>
      {steps.map((s) => (
        <li>{t(s.text)}{s.code && <div class="boot-code"><code>{s.code}</code>
          <Button variant="ghost" size="s" icon={copiedCode.value === s.code ? 'check' : 'copy'} onClick={() => copy(s.code!)}>{t(copiedCode.value === s.code ? L('Copied', 'Kopyalandı') : L('Copy', 'Kopyala'))}</Button></div>}</li>
      ))}
    </ol>
  );
}

export function Boot() {
  const s = state.value;
  if (s.error) {
    const e = s.error, w = WHY[e.kind], safe = e.kind === 'webgl' || e.kind === 'driver' || e.kind === 'other';
    const copy = () => { navigator.clipboard?.writeText(report(e)).then(() => { copied.value = true; }, () => undefined); };
    return (
      <main class="screen boot boot-error"><Wordmark class="boot-logo" /><section data-hit role="alert">
        <h1 class="t-title">{t(w.title)}</h1><p>{t(w.text)}</p>
        {e.kind === 'webgl' && <Steps steps={webglHelp({ ua: navigator.userAgent, detail: e.detail ?? '', touchPoints: navigator.maxTouchPoints })} />}
        {e.detail && <pre data-hit>{e.detail}</pre>}
        <div class="boot-actions">
          {safe && <Button variant="primary" size="l" icon="screen" onClick={safeStart} autoFocus>{t(L('Open in safe mode', 'Güvenli modda aç'))}</Button>}
          <Button variant={safe ? 'solid' : 'primary'} size="l" icon="reset" onClick={() => location.reload()} autoFocus={!safe}>{t(L('Load again', 'Yeniden yükle'))}</Button>
          <Button variant="ghost" size="l" icon={copied.value ? 'check' : 'copy'} onClick={copy}>{t(copied.value ? L('Copied', 'Kopyalandı') : L('Copy details for a report', 'Hata bilgisini kopyala'))}</Button>
        </div>
      </section></main>
    );
  }
  return <main class="screen boot"><Wordmark class="boot-logo" /><div class="boot-state"><Progress value={s.progress} label={t(s.label)} /><p>{t(s.label)}</p></div></main>;
}
