// Asks once per controller for the calibration when its layout can only be guessed: radios, flight sticks and pads the browser does not know.
// Not one of the controllers in the statistics had been calibrated. The button sits in the settings, and nobody goes there before something feels wrong.
import { useState } from 'preact/hooks';
import { app } from '../core/app';
import { L, t } from '../core/i18n';
import { booted, paused, route, settings } from '../core/store';
import { needsSetup, type DeviceInfo } from '../input/index';
import { hud } from './hud-state';
import { Button, Dialog } from './kit';
import { CalibrationDialog } from './screens/settings/calibration';

const KEY = 'airmode.setup-asked';
/** One answer per model: browsers write the name of the same controller differently, its USB ids stay. */
const idOf = (d: DeviceInfo): string => (d.vendor && d.product ? `${d.vendor}:${d.product}` : d.id);
function stored(): string[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown; return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; }
}
/** Kept in memory as well: with storage blocked the question must still come only once per visit. */
const answered = new Set(stored());
function remember(d: DeviceInfo): void {
  answered.add(idOf(d));
  try { localStorage.setItem(KEY, JSON.stringify([...answered].slice(-40))); } catch { /* private window: asked again on the next visit */ }
}

/** Mounted once by the root of the interface. Waits for a menu or the pause menu: during a flight the sticks belong to the drone. */
export function ControllerSetup() {
  const [cal, setCal] = useState<DeviceInfo | null>(null), [, answer] = useState(0);
  if (!booted.value || !app) return null;
  const pads = app.input.connected.value;
  if (cal) return <CalibrationDialog pad={pads.find((p) => p.key === cal.key) ?? cal} onClose={() => setCal(null)} />;
  const r = route.value, s = settings.value;
  // The first steps and the controls page offer the calibration themselves.
  const free = s.seen_intro && r.screen !== 'settings' && (r.screen !== 'game' || paused.value) && !hud.loading.value && !hud.lostController.value;
  const pad = free ? pads.find((d) => needsSetup(d) && !answered.has(idOf(d))) : undefined;
  if (!pad) return null;
  const done = (setup: boolean) => { remember(pad); if (setup) setCal(pad); else answer((n) => n + 1); };
  return (
    <Dialog open onClose={() => done(false)} icon="controller" title={t(L('{name} needs a quick setup', '{name} için kısa bir ayar gerekiyor'), { name: pad.name })} actions={<>
      <Button variant="primary" icon="controller" autoFocus onClick={() => done(true)}>{t(L('Set it up', 'Ayarla'))}</Button>
      <Button sound="back" onClick={() => done(false)}>{t(L('Not now', 'Şimdi değil'))}</Button></>}>
      <p>{t(pad.type === 'radio'
        ? L('AIRMODE can only guess which stick and switch of this controller does what, so it may not fly right yet. The setup takes a minute: you move each stick once and flip the arm switch.', 'AIRMODE bu kumandada hangi stick ve anahtarın ne yaptığını ancak tahmin edebiliyor, bu yüzden henüz düzgün uçmayabilir. Ayar bir dakika sürer: her stick’i bir kez oynatır, arm anahtarını çevirirsin.')
        : L('Your browser does not know the layout of this controller, so AIRMODE can only guess which stick does what. The setup takes a minute: you move each stick once.', 'Tarayıcın bu kumandanın dizilimini tanımıyor, bu yüzden AIRMODE hangi stick’in ne yaptığını ancak tahmin edebiliyor. Ayar bir dakika sürer: her stick’i bir kez oynatırsın.'))}</p>
      <p class="t-muted">{t(L('You find it later under Settings, Controls.', 'Sonra da Ayarlar, Kontroller bölümünde bulursun.'))}</p>
    </Dialog>
  );
}
