// First start: language, controller, graphics. Every step has a working default, so all of it can be skipped.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { app } from '../../core/app';
import { GRAPHICS_PRESETS } from '../../core/defaults';
import { L, t } from '../../core/i18n';
import { go, setSetting, settings } from '../../core/store';
import { Button, Icon, SegmentedControl, Tag, TextField, type IconName } from '../kit';
import { guessGpu } from '../lib/gpu';
import { StickView } from '../lib/sticks';
import { Wordmark } from '../logo';
import { currentDrone } from '../content';
import { acceptInvite, invited, setName } from '../online';
import { CalibrationDialog } from './settings/calibration';
import { QUALITY } from './settings/graphics';

export function Setup() {
  const [step, setStep] = useState(0);
  const guest = !!invited.value, finish = (to: 'home' | 'train') => { setSetting('seen_intro', true); if (guest) acceptInvite(); else go(to); };
  useEffect(() => { app.showroom(currentDrone.value ?? null, 'home'); }, [currentDrone.value]);
  const steps = [Language, Controller, Graphics], View = steps[step]!;
  return (
    <main class="screen setup scrim-left">
      <h1 class="home-logo"><Wordmark /></h1>
      <section class="setup-card" data-hit aria-live="polite">
        {guest && <p class="setup-invited"><Icon name="user" size={1.25} />{t(L('A friend has invited you to fly together. Three short questions, then you are in the room.', 'Bir arkadaşın seni birlikte uçmaya davet etti. Üç kısa soru, sonra odadasın.'))}</p>}
        <ol class="setup-steps" aria-label={t(L('Step {n} of 3', 'Adım {n} / 3'), { n: step + 1 })}>{steps.map((_, i) => <li key={i} class={i === step ? 'on' : i < step ? 'done' : ''}>{i + 1}</li>)}</ol>
        <View key={step} />
        <footer class="row">
          {step < 2 ? <Button variant="primary" size="l" onClick={() => setStep(step + 1)} autoFocus>{t(L('Continue', 'Devam'))}</Button>
            : <Button variant="primary" size="l" icon={guest ? 'user' : 'train'} onClick={() => finish('train')} autoFocus>{t(guest ? L('Go to the room', 'Odaya gir') : L('Start training', 'Eğitime başla'))}</Button>}
          {step === 2 && !guest && <Button size="l" onClick={() => finish('home')}>{t(L('Look around first', 'Önce etrafa bakayım'))}</Button>}
          {step > 0 && <Button size="l" variant="ghost" sound="back" onClick={() => setStep(step - 1)}>{t(L('Back', 'Geri'))}</Button>}
          {step < 2 && <Button size="l" variant="ghost" onClick={() => finish('home')}>{t(L('Skip setup', 'Kurulumu atla'))}</Button>}
        </footer>
      </section>
    </main>
  );
}

function Language() {
  const v = settings.value.language;
  return <>
    <h2 class="t-title">{t(L('Your language', 'Dil'))}</h2>
    <div class="setup-langs" role="radiogroup" aria-label={t(L('Language', 'Dil'))}>{([['en', 'English'], ['tr', 'Türkçe']] as const).map(([id, name]) => <button key={id} type="button" role="radio" aria-checked={v === id} class="t-wide" lang={id} onClick={() => setSetting('language', id)}>{name}</button>)}</div>
    <SegmentedControl label={t(L('Units', 'Birimler'))} value={settings.value.osd.units} onChange={(u) => setSetting('osd', { units: u })} options={[{ value: 'metric', label: 'km/h, m, g' }, { value: 'imperial', label: 'mph, ft, oz' }]} />
    {invited.value && <TextField label={t(L('Your name, the others see it', 'Adın, diğerleri bunu görür'))} icon="user" value={settings.value.pilot_name} maxLength={18} onChange={setName} />}
  </>;
}

function Controller() {
  const pads = app.input.connected.value, pad = pads[0], [cal, setCal] = useState(false);
  const ways: { icon: IconName; name: string; text: string }[] = [
    { icon: 'controller', name: t(L('Radio', 'Kumanda')), text: t(L('Best choice. Connect it with USB, choose USB Joystick on its screen, then move a stick.', 'En iyisi. USB ile bağla, ekranında USB Joystick seç, sonra bir stick oynat.')) },
    { icon: 'gamepad', name: t(L('Gamepad', 'Gamepad')), text: t(L('Works well. Press any button to wake it up.', 'Gayet iyi çalışır. Uyandırmak için bir tuşa bas.')) },
    { icon: 'keyboard', name: t(L('Keyboard or touch', 'Klavye ya da dokunmatik')), text: t(L('Fine for a first look. W and S are throttle, the arrows steer.', 'İlk bakış için yeter. W ve S gaz, oklar yön.')) },
  ];
  return <>
    <h2 class="t-title">{t(L('What do you fly with?', 'Neyle uçuyorsun?'))}</h2>
    {pad ? (
      <div class="setup-pad">
        <StickView read={() => app.input.preview(pad.key)} mode={settings.value.osd.sticks_mode} label={t(L('Stick positions', 'Stick konumları'))} />
        <div><p><b>{pad.name}</b> <Tag color={pad.calibrated ? '--green' : '--yellow'}>{t(pad.calibrated ? L('Calibrated', 'Kalibre') : L('Found', 'Bulundu'))}</Tag></p>
          <p class="t-muted">{t(pad.type === 'radio' ? L('Move the sticks. If a dot does not reach the edge or goes the wrong way, calibrate. It takes a minute.', 'Stickleri oynat. Nokta kenara ulaşmıyor ya da ters gidiyorsa kalibre et, bir dakika sürer.') : L('Move the sticks. If the dots follow, you are ready.', 'Stickleri oynat. Noktalar takip ediyorsa hazırsın.'))}</p>
          <Button variant={pad.type === 'radio' && !pad.calibrated ? 'plate' : 'solid'} icon="controller" onClick={() => setCal(true)}>{t(L('Calibrate', 'Kalibre et'))}</Button></div>
      </div>
    ) : <ul class="setup-ways">{ways.map((w) => <li key={w.name}><Icon name={w.icon} size={1.75} /><div><b>{w.name}</b><p class="t-muted">{w.text}</p></div></li>)}</ul>}
    {cal && pad && <CalibrationDialog pad={pad} onClose={() => setCal(false)} />}
  </>;
}

/** The pilot chose a preset: going back a step must not undo it. */
let chosen = false;
function Graphics() {
  const gpu = useMemo(guessGpu, []);
  useEffect(() => { if (!chosen) setSetting('graphics', { ...GRAPHICS_PRESETS[gpu.quality] }); }, []);
  return <>
    <h2 class="t-title">{t(L('Picture quality', 'Görüntü kalitesi'))}</h2>
    <p>{gpu.software ? t(L('The browser is drawing without your graphics card. Turn on hardware acceleration in its settings, otherwise flying will stutter.', 'Tarayıcı ekran kartını kullanmıyor. Ayarlarından donanım hızlandırmayı aç, yoksa uçuş takılır.')) : gpu.name ? t(L('{g} found. This preset should run smoothly on it.', '{g} bulundu. Bu ayar onda akıcı çalışır.'), { g: gpu.name }) : t(L('This preset should run smoothly on your computer.', 'Bu ayar bilgisayarında akıcı çalışır.'))}</p>
    <SegmentedControl hideLabel label={t(L('Picture quality', 'Görüntü kalitesi'))} value={settings.value.graphics.quality} onChange={(q) => { chosen = true; setSetting('graphics', { ...GRAPHICS_PRESETS[q] }); }} options={QUALITY.map((q) => ({ value: q.value, label: t(q.label), hint: t(q.hint) }))} />
    <p class="t-small t-muted">{t(L('If the frame rate drops, AIRMODE lowers the resolution by itself. You can change everything later in the settings.', 'Kare hızı düşerse AIRMODE çözünürlüğü kendisi azaltır. Hepsini sonra ayarlardan değiştirebilirsin.'))}</p>
  </>;
}
