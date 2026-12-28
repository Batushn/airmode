// Bug reports and ideas from inside the game. Two ways out: straight to the project's statistics server without an account,
// or a prefilled GitHub issue for those who want an answer and to follow it.
import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { app } from '../core/app';
import { L, t } from '../core/i18n';
import { route, settings } from '../core/store';
import { known, sendFeedback, statsBuilt, VERSION } from '../game/stats';
import { lastSession } from './content';
import { Button, Dialog, SegmentedControl, toast, Toggle } from './kit';

type Kind = 'bug' | 'idea';
const open = signal<Kind | null>(null);
/** Opens the feedback window. */
export function openFeedback(kind: Kind = 'bug'): void { open.value = kind; }

const REPO = 'https://github.com/Batushn/airmode';
const MAX = 1500;
let lastSent = 0;

/** What helps to find a bug, all of it shown to the pilot before it goes. */
function details(): [string, string][] {
  const g = settings.peek().graphics, a = app?.input.activeDevice.peek(), last = lastSession.peek(), f = known.flight;
  const rows: [string, string | undefined][] = [
    ['Version', VERSION],
    ['Browser', navigator.userAgent.replace(/\s+/g, ' ').slice(0, 200)],
    ['Graphics chip', known.gpu ?? 'unknown'],
    ['Graphics', `${g.quality}, resolution ${Math.round(g.resolution_scale * 100)} %, ${g.upscaler}`],
    ['Screen', `${screen.width}x${screen.height} @${devicePixelRatio}`],
    ['Controls', a ? `${a.source}${a.device ? `: ${a.device.name}` : ''}` : undefined],
    ['Last flight', f ? `${f.map ?? '?'}, ${f.mode}, ${f.fps} fps (low ${f.fps_low})` : last ? `${last.map}, ${last.mode}` : undefined],
    ['Opened from', route.peek().screen],
    ['Language', settings.peek().language],
  ];
  return rows.filter((r): r is [string, string] => !!r[1]);
}

export function FeedbackHost() {
  const kind = open.value;
  const [k, setK] = useState<Kind>('bug');
  const [text, setText] = useState('');
  const [attach, setAttach] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (kind) setK(kind); }, [kind]);
  if (!kind) return null;
  const info = details(), infoText = info.map(([a, b]) => `${a}: ${b}`).join('\n');
  const close = () => { open.value = null; };
  const ready = text.trim().length >= 5;
  const send = async () => {
    if (!ready || busy) return;
    if (Date.now() - lastSent < 20_000) { toast(L('One moment, the last one just went out.', 'Biraz bekle, sonuncusu az önce gitti.'), { kind: 'warn' }); return; }
    setBusy(true);
    const ok = await sendFeedback({ kind: k, message: text.trim(), details: attach ? infoText : undefined });
    setBusy(false);
    if (ok) { lastSent = Date.now(); setText(''); close(); toast(L('Thank you, it arrived.', 'Teşekkürler, ulaştı.'), { kind: 'ok' }); }
    else toast(L('It could not be sent. Try again, or open it on GitHub.', 'Gönderilemedi. Tekrar dene ya da GitHub’da aç.'), { kind: 'error' });
  };
  const github = () => {
    const body = text.trim(), first = body.split('\n')[0]!.slice(0, 80);
    const q = new URLSearchParams(k === 'bug'
      ? { template: 'bug.yml', title: `Bug: ${first}`, what: body, details: attach ? infoText : '' }
      : { template: 'idea.yml', title: `Idea: ${first}`, idea: body });
    window.open(`${REPO}/issues/new?${q}`, '_blank', 'noopener');
  };
  return (
    <Dialog open onClose={close} size="m" icon="chat" title={t(L('Feedback', 'Geri bildirim'))}
      actions={<>
        {statsBuilt && <Button variant="primary" icon="check" disabled={!ready || busy} onClick={() => void send()}>{t(busy ? L('Sending…', 'Gönderiliyor…') : L('Send', 'Gönder'))}</Button>}
        <Button variant={statsBuilt ? 'solid' : 'primary'} icon="link" disabled={!ready} onClick={github}>{t(L('Open on GitHub', 'GitHub’da aç'))}</Button>
      </>}>
      <div class="fb">
        <SegmentedControl hideLabel label={t(L('Kind', 'Tür'))} value={k} onChange={setK} options={[{ value: 'bug', label: t(L('Something is wrong', 'Bir sorun var')) }, { value: 'idea', label: t(L('I have an idea', 'Bir fikrim var')) }]} />
        <textarea class="fb-text" rows={6} maxLength={MAX} value={text} onInput={(e) => setText(e.currentTarget.value)} data-autofocus
          aria-label={t(L('Your message', 'Mesajın'))}
          placeholder={t(k === 'bug'
            ? L('What happened, and what did you expect? Where was it (map, menu)? Can you make it happen again?', 'Ne oldu, ne bekliyordun? Nerede oldu (harita, menü)? Tekrar yaşatabiliyor musun?')
            : L('What would make AIRMODE better for you?', 'AIRMODE’u senin için ne daha iyi yapardı?'))} />
        <span class="t-small t-muted fb-count">{text.length} / {MAX}</span>
        {k === 'bug' && <>
          <Toggle label={t(L('Add technical details', 'Teknik bilgileri ekle'))} value={attach} onChange={setAttach} />
          {attach && <pre class="fb-info">{infoText}</pre>}
        </>}
        <p class="t-small t-muted">{statsBuilt
          ? t(L('Send goes to the developer without an account and without your name; nobody can answer you then. Open on GitHub needs an account, is public, and you get answers there.', 'Gönder, hesap gerektirmeden ve adın olmadan geliştiriciye ulaşır; o zaman sana cevap verilemez. GitHub’da aç bir hesap ister, herkese açıktır ve cevapları orada alırsın.'))
          : t(L('Opens a public issue on GitHub, you need an account there.', 'GitHub’da herkese açık bir kayıt açar, orada bir hesabın olmalı.'))}</p>
      </div>
    </Dialog>
  );
}
