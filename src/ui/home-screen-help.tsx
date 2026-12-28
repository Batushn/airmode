// The full screen button on an iPhone. Safari there gives the whole screen to videos only; a page started from an icon on the home screen
// opens without the bars of Safari, which is the same for a game. The button explains that instead of doing nothing.
import { L, t } from '../core/i18n';
import { Button, Dialog } from './kit';
import { homeHelp } from './lib/fullscreen';

/** Mounted once by the root of the interface. */
export function HomeScreenHelp() {
  if (!homeHelp.value) return null;
  const close = () => { homeHelp.value = false; };
  return (
    <Dialog open onClose={close} icon="fullscreen" title={t(L('Full screen from the home screen', 'Ana ekrandan tam ekran'))}
      actions={<Button variant="primary" autoFocus onClick={close}>{t(L('Got it', 'Anladım'))}</Button>}>
      <p>{t(L('On iPhone, Safari gives the whole screen only to videos. Added to the home screen, AIRMODE opens on its own, without the bars of the browser.', 'iPhone’da Safari tam ekranı sadece videolara veriyor. Ana ekrana eklersen AIRMODE tarayıcı çubukları olmadan, kendi başına açılır.'))}</p>
      <ol>
        <li>{t(L('Tap Share, the square with the arrow. On iOS 26 it is behind the ••• button.', 'Paylaş’a dokun: oklu kare. iOS 26’da ••• düğmesinin içinde.'))}</li>
        <li>{t(L('Choose Add to Home Screen, then Add.', 'Ana Ekrana Ekle’yi, sonra Ekle’yi seç.'))}</li>
        <li>{t(L('Start AIRMODE from its new icon.', 'AIRMODE’u yeni simgesinden aç.'))}</li>
      </ol>
      <p class="t-muted">{t(L('The icon keeps its own drones and settings, apart from Safari.', 'Simgeden açılan oyun drone’larını ve ayarlarını Safari’den ayrı tutar.'))}</p>
    </Dialog>
  );
}
