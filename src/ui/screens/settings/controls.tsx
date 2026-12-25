import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { CSSProperties } from 'preact';
import { app } from '../../../core/app';
import { CONTROLS_DEFAULT } from '../../../core/defaults';
import { L, t } from '../../../core/i18n';
import { setSetting, settings } from '../../../core/store';
import type { AxisBinding, ControlSettings, SwitchBinding } from '../../../core/types';
import { BUTTON_AXIS, STICK_MODES, withThrottleOn, type DeviceInfo } from '../../../input/index';
import { Button, clickSound, EmptyState, Icon, IconButton, navEnabled, SegmentedControl, Slider, Tabs, Tag, Toggle } from '../../kit';
import { parsePct, pct } from '../../lib/format';
import { touchScreen } from '../../hud-state';
import { keyName, KEY_GROUPS, SWITCH_GROUPS, type SwitchCommand } from '../../lib/commands';
import { StickView } from '../../lib/sticks';
import { CalibrationDialog } from './calibration';
import { Group, Page } from './index';

const AXES = { roll: L('Roll', 'Roll'), pitch: L('Pitch', 'Pitch'), yaw: L('Yaw', 'Yaw'), throttle: L('Throttle', 'Gaz') };
type Sub = 'device' | 'switches' | 'keyboard' | 'touch';
/** null: the pilot did not choose yet, the device decides. */
const sub = signal<Sub | null>(null);
const set = (p: Partial<ControlSettings>) => setSetting('controls', p);

export function Controls() {
  const pads = app.input.connected.value, [key, setKey] = useState<string | null>(null);
  const pad = pads.find((p) => p.key === key) ?? pads.find((p) => p.key === app.input.activeDevice.value.device?.key) ?? pads[0];
  const [cal, setCal] = useState(false), tab = sub.value ?? (!pads.length && touchScreen.value ? 'touch' : 'device');
  return (
    <>
      <Page side={pad ? <Monitor pad={pad} /> : undefined}>
        <Tabs size="s" label={t(L('Controls', 'Kontroller'))} value={tab} onChange={(v) => { sub.value = v; }} tabs={[
          { id: 'device', label: t(L('Controller', 'Kumanda')) }, { id: 'switches', label: t(L('Switches', 'Anahtarlar')) }, { id: 'keyboard', label: t(L('Keyboard and mouse', 'Klavye ve fare')) }, { id: 'touch', label: t(L('Touch', 'Dokunmatik')) }]} />
        {tab === 'device' && <Device pad={pad} pads={pads} onPick={setKey} calibrate={() => setCal(true)} />}
        {tab === 'switches' && (pad ? <Switches pad={pad} /> : <NoPad />)}
        {tab === 'keyboard' && <Keyboard />}
        {tab === 'touch' && <Touch />}
      </Page>
      {cal && pad && <CalibrationDialog pad={pad} onClose={() => setCal(false)} />}
    </>
  );
}

function NoPad() {
  return <EmptyState icon="controller" title={t(L('No controller found', 'Kumanda bulunamadı'))} text={t(L('Connect your radio with USB and choose “USB Joystick” on it, or plug in a gamepad. Then move a stick: the browser only shows a controller after it was touched.', 'Kumandayı USB ile bağla, ekranında “USB Joystick” seç ya da gamepad tak. Sonra bir stick oynat: tarayıcı kumandayı ancak hareket görünce gösterir.'))} />;
}

// ───────────────────────── controller

function Device({ pad, pads, onPick, calibrate }: { pad?: DeviceInfo; pads: DeviceInfo[]; onPick: (k: string) => void; calibrate: () => void }) {
  const c = settings.value.controls;
  return (
    <>
      {!pad ? <NoPad /> : (
        <Group title={pad.name} action={<Tag color={pad.calibrated ? '--green' : '--yellow'}>{t(pad.calibrated ? L('Calibrated', 'Kalibre') : L('Guessed layout', 'Tahmini dizilim'))}</Tag>}
          note={pad.calibrated ? undefined : t(L('The layout is a guess. Calibrate once so that every stick reaches its full range.', 'Dizilim tahmini. Her stick tam aralığına ulaşsın diye bir kez kalibre et.'))}>
          {pads.length > 1 && <SegmentedControl hideLabel label={t(L('Controller', 'Kumanda'))} value={pad.key} onChange={onPick} options={pads.map((p) => ({ value: p.key, label: p.name }))} />}
          <div class="row">
            <Button variant={pad.calibrated ? 'solid' : 'primary'} icon="controller" onClick={calibrate}>{t(pad.calibrated ? L('Calibrate again', 'Yeniden kalibre et') : L('Calibrate', 'Kalibre et'))}</Button>
            {pad.calibrated && <Button icon="reset" onClick={() => app.input.resetProfile(pad.id)}>{t(L('Forget calibration', 'Kalibrasyonu unut'))}</Button>}
            <RateTest pad={pad} />
          </div>
        </Group>
      )}
      <Group title={t(L('Arming and mode', 'Arm ve mod'))}>
        <SegmentedControl label={t(L('Flight mode at the start', 'Başlangıç uçuş modu'))} value={c.default_mode} onChange={(v) => set({ default_mode: v })} options={[
          { value: 0, label: 'Acro', hint: t(L('The drone keeps its angle until you change it. How FPV is flown.', 'Drone sen değiştirene kadar açısını korur. FPV böyle uçulur.')) }, { value: 1, label: 'Angle', hint: t(L('Levels itself when you let go. Good for the first flights.', 'Bırakınca kendini düzeltir. İlk uçuşlar için iyi.')) }, { value: 2, label: 'Horizon', hint: t(L('Levels itself, but full stick still flips.', 'Kendini düzeltir ama tam stickte takla atar.')) }]} />
        <Toggle label={t(L('Arm by itself when the throttle is down', 'Gaz kapalıyken kendi arm olsun'))} value={c.auto_arm} onChange={(v) => set({ auto_arm: v })} hint={t(L('Ignored as soon as an arm switch is assigned.', 'Arm anahtarı atanınca devre dışı kalır.'))} />
        <SegmentedControl label={t(L('Stick layout shown', 'Gösterilen stick düzeni'))} value={settings.value.osd.sticks_mode} onChange={(v) => setSetting('osd', { sticks_mode: v })} options={([1, 2, 3, 4] as const).map((m) => ({ value: m, label: t(L('Mode {n}', 'Mod {n}'), { n: m }), hint: m === 2 ? t(L('Throttle and yaw on the left. Most pilots fly this.', 'Gaz ve yaw solda. Çoğu pilot böyle uçar.')) : m === 1 ? t(L('Throttle on the right, pitch on the left.', 'Gaz sağda, pitch solda.')) : m === 3 ? t(L('Throttle and yaw on the right.', 'Gaz ve yaw sağda.')) : t(L('Throttle left, yaw right.', 'Gaz solda, yaw sağda.')) }))} />
      </Group>
      {pad && <Axes pad={pad} />}
    </>
  );
}

function RateTest({ pad }: { pad: DeviceInfo }) {
  const [hz, setHz] = useState<number | 'run' | null>(null);
  return <Button icon="timer" disabled={hz === 'run'} onClick={() => { setHz('run'); void app.input.measureRate(pad.key, 1500).then((v) => setHz(Math.round(v)), () => setHz(null)); }}>{hz === 'run' ? t(L('Move a stick', 'Stick oynat')) : hz === null ? t(L('Measure speed', 'Hızını ölç')) : `${hz} Hz`}</Button>;
}

function Axes({ pad }: { pad: DeviceInfo }) {
  const p = pad.profile, save = (axis: 'roll' | 'pitch' | 'yaw' | 'throttle', patch: Partial<AxisBinding & { mode: 'full' | 'center_zero' | 'center_hover' }>) => app.input.saveProfile({ ...p, axes: { ...p.axes, [axis]: { ...p.axes[axis], ...patch } } });
  const onTrigger = p.axes.throttle.index >= BUTTON_AXIS;
  return (
    <Group title={t(L('Sticks', 'Stickler'))} note={pad.type === 'radio' ? t(L('Rates and expo for flying belong to the drone and are set in the garage. Leave these at zero on a radio.', 'Uçuş rate ve expo ayarı drone’a aittir, garajda yapılır. Kumandada bunları sıfırda bırak.')) : undefined}>
      {pad.type === 'gamepad' && <SegmentedControl label={t(L('Throttle on', 'Gaz nerede'))} value={onTrigger ? 'right_trigger' : 'left_stick'} onChange={(v) => app.input.saveProfile(withThrottleOn(p, v))} options={[{ value: 'left_stick', label: t(L('Left stick', 'Sol stick')) }, { value: 'right_trigger', label: t(L('Right trigger', 'Sağ tetik')) }]} />}
      {!onTrigger && <SegmentedControl label={t(L('Throttle stick', 'Gaz sticki'))} value={p.axes.throttle.mode} onChange={(v) => save('throttle', { mode: v })} options={[
        { value: 'full', label: t(L('Stays put', 'Olduğu yerde kalır')), hint: t(L('Radio gimbal: bottom is zero, top is full.', 'Kumanda gimbali: alt sıfır, üst tam gaz.')) }, { value: 'center_zero', label: t(L('Centre is zero', 'Orta sıfır')), hint: t(L('Only the upper half of the stick gives throttle.', 'Sadece stickin üst yarısı gaz verir.')) }, { value: 'center_hover', label: t(L('Centre hovers', 'Orta hover')), hint: t(L('Let go and the drone roughly keeps its height.', 'Bırakınca drone yüksekliğini aşağı yukarı korur.')) }]} />}
      <div class="axes">
        {(['roll', 'pitch', 'yaw', 'throttle'] as const).map((k) => {
          const a = p.axes[k];
          return (
            <div key={k} class="axis" style={{ '--c': `var(--axis-${k})` } as CSSProperties}>
              <b>{t(AXES[k])}</b>
              <Slider compact label={t(L('Deadband', 'Ölü bölge'))} value={a.deadband ?? 0} default={pad.type === 'radio' ? 0 : .07} min={0} max={.3} step={.01} format={pct} parse={parsePct} onChange={(v) => save(k, { deadband: v })} />
              <Slider compact label="Expo" value={a.expo ?? 0} default={0} min={0} max={1} step={.05} format={pct} parse={parsePct} onChange={(v) => save(k, { expo: v })} />
              <Toggle label={t(L('Reversed', 'Ters'))} value={a.invert} onChange={(v) => save(k, { invert: v })} />
            </div>
          );
        })}
      </div>
    </Group>
  );
}

/** Raw channels, buttons and the resulting sticks. Written straight to the DOM, 60 times a second. */
function Monitor({ pad }: { pad: DeviceInfo }) {
  const root = useRef<HTMLDivElement>(null), info = useRef(pad); info.current = pad;
  const raw = app.input.raw(pad.key), axes = raw?.axes.length ?? pad.axes, buttons = raw?.buttons.length ?? pad.buttons;
  useEffect(() => {
    let id = 0;
    const bars = [...root.current!.querySelectorAll<HTMLElement>('[data-ax]')], outs = [...root.current!.querySelectorAll<HTMLElement>('[data-val]')], lamps = [...root.current!.querySelectorAll<HTMLElement>('[data-bt]')];
    const loop = () => {
      id = requestAnimationFrame(loop);
      const r = app.input.raw(info.current.key);
      if (!r) return;
      bars.forEach((b, i) => { b.style.setProperty('--p', String(((r.axes[i] ?? 0) + 1) / 2)); });
      outs.forEach((o, i) => { const s = String(Math.round(1500 + (r.axes[i] ?? 0) * 500)); if (o.textContent !== s) o.textContent = s; });
      lamps.forEach((l, i) => l.classList.toggle('on', (r.buttons[i] ?? 0) > .5));
    };
    loop();
    return () => cancelAnimationFrame(id);
  }, [pad.key, axes, buttons]);
  const role = (i: number) => (['roll', 'pitch', 'yaw', 'throttle'] as const).find((k) => pad.profile.axes[k].index === i);
  const sw = (i: number) => (Object.entries(pad.profile.switches) as [SwitchCommand, SwitchBinding][]).find(([, b]) => b.kind === 'axis' && b.index === i)?.[0];
  const swName = (c?: SwitchCommand) => (c ? t(SWITCH_GROUPS.flatMap((g) => g.items).find(([k]) => k === c)?.[1] ?? L('Switch', 'Anahtar')) : '');
  return (
    <div class="monitor" ref={root} data-hit>
      <StickView read={() => app.input.preview(pad.key)} mode={settings.value.osd.sticks_mode} label={t(L('Stick positions', 'Stick konumları'))} />
      <ul class="channels" aria-label={t(L('Channels', 'Kanallar'))}>
        {Array.from({ length: axes }, (_, i) => { const r = role(i); return <li key={i} style={r ? { '--c': `var(--axis-${r})` } as CSSProperties : undefined}><span>CH{i + 1}</span><div class="channel-bar"><i data-ax={i} /></div><span class="t-num" data-val={i}>1500</span><em>{r ? t(AXES[r]) : swName(sw(i))}</em></li>; })}
      </ul>
      {buttons > 0 && <div class="lamps" aria-label={t(L('Buttons', 'Düğmeler'))}>{Array.from({ length: buttons }, (_, i) => <span key={i} data-bt={i}>{i + 1}</span>)}</div>}
    </div>
  );
}

// ───────────────────────── switches

const describeSwitch = (b: SwitchBinding) => (b.kind === 'button' ? t(L('Button {n}', 'Düğme {n}'), { n: b.index + 1 }) : `CH${b.index + 1}${b.range ? `, ${Math.round(1500 + b.range[0] * 500)}-${Math.round(1500 + b.range[1] * 500)}` : ''}`);
function Switches({ pad }: { pad: DeviceInfo }) {
  const [learning, setLearning] = useState<SwitchCommand | null>(null);
  const cancel = useRef<() => void>(undefined);
  useEffect(() => () => cancel.current?.(), []);
  const learn = (c: SwitchCommand) => {
    cancel.current?.();
    if (learning === c) { setLearning(null); return; }
    const l = app.input.learnSwitch(c, pad.key);
    cancel.current = l.cancel; setLearning(c); navEnabled.value = false;
    void l.result.then((b) => { setTimeout(() => { navEnabled.value = true; }, 300); setLearning((x) => (x === c ? null : x)); if (b) clickSound('confirm'); });
  };
  const clear = (c: SwitchCommand) => { const s = { ...pad.profile.switches }; delete s[c]; app.input.saveProfile({ ...pad.profile, switches: s }); };
  const toggle = (c: SwitchCommand, b: SwitchBinding) => app.input.saveProfile({ ...pad.profile, switches: { ...pad.profile.switches, [c]: { ...b, toggle: !b.toggle } } });
  return (
    <>
      <p class="k-hint page-note">{t(L('Press Assign, then move the switch or press the button on your controller.', 'Ata’ya bas, sonra kumandandaki anahtarı oynat ya da düğmeye bas.'))}</p>
      {SWITCH_GROUPS.map((g) => (
        <Group key={g.title.en} title={t(g.title)}>
          <ul class="binds">
            {g.items.map(([c, name]) => {
              const b = pad.profile.switches[c], on = learning === c;
              return (
                <li key={c} class={on ? 'learning' : ''}>
                  <span>{t(name)}</span>
                  <span class="bind-value">{on ? t(L('Move the switch now', 'Şimdi anahtarı oynat')) : b ? describeSwitch(b) : <span class="t-muted">{t(L('Not assigned', 'Atanmamış'))}</span>}</span>
                  {b?.kind === 'button' && !on && ['arm', 'turtle', 'launch', 'mode_acro', 'mode_angle', 'mode_horizon'].includes(c) && <Button size="s" variant="ghost" onClick={() => toggle(c, b)}>{t(b.toggle ? L('Press toggles', 'Basınca değişir') : L('While held', 'Basılıyken'))}</Button>}
                  <Button size="s" variant={on ? 'plate' : 'solid'} onClick={() => learn(c)}>{t(on ? L('Cancel', 'Vazgeç') : L('Assign', 'Ata'))}</Button>
                  <IconButton size="s" icon="close" label={`${t(L('Remove', 'Kaldır'))}: ${t(name)}`} disabled={!b} onClick={() => clear(c)} />
                </li>
              );
            })}
          </ul>
        </Group>
      ))}
    </>
  );
}

// ───────────────────────── keyboard, mouse, touch

function Keyboard() {
  const c = settings.value.controls, [learning, setLearning] = useState<string | null>(null);
  const cancel = useRef<() => void>(undefined);
  useEffect(() => () => cancel.current?.(), []);
  const keysOf = (cmd: string) => Object.keys(c.keyboard).filter((k) => c.keyboard[k] === cmd);
  const learn = (cmd: string) => {
    cancel.current?.();
    if (learning === cmd) { setLearning(null); return; }
    const l = app.input.learnKey();
    cancel.current = l.cancel; setLearning(cmd); navEnabled.value = false;
    void l.result.then((code) => {
      setTimeout(() => { navEnabled.value = true; }, 200); setLearning((x) => (x === cmd ? null : x));
      if (!code) return;
      const map = Object.fromEntries(Object.entries(settings.value.controls.keyboard).filter(([k, v]) => v !== cmd && k !== code));
      set({ keyboard: { ...map, [code]: cmd } });
    });
  };
  return (
    <>
      <Group title={t(L('Feel', 'His'))}>
        <Slider label={t(L('Keyboard stick speed', 'Klavye stick hızı'))} value={c.keyboard_rate} default={1} min={.3} max={2} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ keyboard_rate: v })} hint={t(L('Hold Shift for full stick, that is how flips work.', 'Tam stick için Shift’e basılı tut, flip böyle atılır.'))} />
        <Toggle label={t(L('Fly with the mouse', 'Fareyle uç'))} value={c.mouse_enabled} onChange={(v) => set({ mouse_enabled: v })} hint={t(L('The mouse moves roll and pitch, the wheel the throttle. Click into the picture to begin.', 'Fare roll ve pitch’i, tekerlek gazı oynatır. Başlamak için görüntüye tıkla.'))} />
        <Slider label={t(L('Mouse sensitivity', 'Fare hassasiyeti'))} value={c.mouse_sensitivity} default={1} min={.2} max={3} step={.05} format={pct} parse={parsePct} disabled={!c.mouse_enabled} onChange={(v) => set({ mouse_sensitivity: v })} />
      </Group>
      {KEY_GROUPS.map((g) => (
        <Group key={g.title.en} title={t(g.title)}>
          <ul class="keys">
            {g.items.map(([cmd, name]) => { const keys = keysOf(cmd), on = learning === cmd; return (
              <li key={cmd}><button type="button" class={on ? 'learning' : ''} onClick={() => learn(cmd)}><span>{t(name)}</span>{on ? <em>{t(L('Press a key', 'Bir tuşa bas'))}</em> : keys.length ? keys.map((k) => <kbd key={k}>{t(keyName(k))}</kbd>) : <em class="t-muted">{t(L('None', 'Yok'))}</em>}</button></li>); })}
          </ul>
        </Group>
      ))}
      <div class="row"><Button icon="reset" onClick={() => set({ keyboard: { ...CONTROLS_DEFAULT.keyboard } })}>{t(L('Default keys', 'Varsayılan tuşlar'))}</Button></div>
    </>
  );
}

function Touch() {
  const c = settings.value.controls;
  return (
    <Group title={t(L('Touch sticks', 'Dokunmatik stickler'))} note={t(L('Put your thumbs anywhere on the left and right half of the screen, the sticks come to them. Good for a look around; for real training use a radio.', 'Başparmaklarını ekranın sol ve sağ yarısında istediğin yere koy, stickler oraya gelir. Göz atmak için iyi, ciddi antrenman için kumanda kullan.'))}>
      <SegmentedControl label={t(L('Layout', 'Düzen'))} value={c.touch_mode} onChange={(v) => set({ touch_mode: v })} options={([1, 2, 3, 4] as const).map((m) => ({ value: m, label: t(L('Mode {n}', 'Mod {n}'), { n: m }) }))} hint={t(L('Mode 2 has throttle and yaw on the left.', 'Mod 2’de gaz ve yaw solda.'))} />
      <div class="thumbs">{[0, 2].map((i) => { const [x, y] = [STICK_MODES[c.touch_mode][i]!, STICK_MODES[c.touch_mode][i + 1]!]; return (
        <dl key={i}><dt>{t(i ? L('Right thumb', 'Sağ başparmak') : L('Left thumb', 'Sol başparmak'))}</dt>
          <dd style={{ '--c': `var(--axis-${y})` } as CSSProperties}><i class="up" />{t(AXES[y])}</dd><dd style={{ '--c': `var(--axis-${x})` } as CSSProperties}><i />{t(AXES[x])}</dd></dl>); })}</div>
    </Group>
  );
}
