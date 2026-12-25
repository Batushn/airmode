// Shows what to press for an action, with the pilot's own key map or switch assignment.
import type { ComponentChildren } from 'preact';
import { app } from '../../core/app';
import { L, t } from '../../core/i18n';
import { settings } from '../../core/store';
import type { InputAction, L10n } from '../../core/types';
import { hud } from '../hud-state';
import { KeyHint } from '../kit';
import { keyName, type SwitchCommand } from '../lib/commands';

/** Name of the button or switch when the action has one on the controller in use, otherwise the key of the keyboard. */
function actionKey(action: InputAction | 'turtle' | 'launch'): { name: string; pad: boolean } | null {
  const src = hud.source.value, dev = app.input.activeDevice.value.device;
  if ((src === 'radio' || src === 'gamepad') && dev) {
    // Radios arm with a switch that stays, pads with a button that toggles.
    const all = dev.profile.switches, b = (action === 'arm_toggle' ? all.arm : undefined) ?? all[action as SwitchCommand];
    if (b) return { name: b.kind === 'button' ? padButton(b.index, src === 'gamepad') : `CH${b.index + 1}`, pad: true };
  }
  const code = Object.entries(settings.value.controls.keyboard).find(([, c]) => c === action)?.[0];
  return code ? { name: t(keyName(code)), pad: false } : null;
}
const STANDARD = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', '↑', '↓', '←', '→'];
const padButton = (i: number, pad: boolean) => (pad && STANDARD[i]) || t(L('Button {n}', 'Düğme {n}'), { n: i + 1 });

const hasKey = (action: InputAction | 'turtle' | 'launch') => actionKey(action) !== null;
export function ActionHint({ action, children }: { action: InputAction | 'turtle' | 'launch'; children?: ComponentChildren }) {
  const k = actionKey(action);
  return k && hud.source.value !== 'touch' ? <KeyHint keys={[k.name]} pad={k.pad}>{children}</KeyHint> : null;
}

/** What the pilot can press besides the sticks. */
const KEYS: [InputAction | 'turtle', L10n][] = [
  ['arm_toggle', L('Arm, disarm', 'Arm, disarm')], ['reset', L('Start over', 'Baştan başla')], ['reset_checkpoint', L('Last gate', 'Son kapı')], ['mode', L('Flight mode', 'Uçuş modu')], ['turtle', L('Turtle mode', 'Turtle modu')],
  ['camera', L('Camera', 'Kamera')], ['slowmo', L('Slow time', 'Yavaş zaman')], ['osd', L('OSD', 'OSD')], ['ghost', L('Ghost', 'Hayalet')], ['photo', L('Photo mode', 'Fotoğraf modu')], ['rewind', L('Five seconds back', 'Beş saniye geri')], ['help', L('This list', 'Bu liste')], ['pause', L('Pause', 'Duraklat')],
];
const STICK_KEYS: [string, string, L10n][] = [['throttle_up', 'throttle_down', L('Throttle', 'Gaz')], ['yaw_left', 'yaw_right', L('Yaw', 'Yaw')], ['pitch_forward', 'pitch_back', L('Pitch', 'Pitch')], ['roll_left', 'roll_right', L('Roll', 'Roll')]];
export function KeyList({ class: cls, children }: { class?: string; children?: ComponentChildren }) {
  const src = hud.source.value, keyboard = src === 'keyboard' || src === 'mouse' || src === 'none';
  const code = (command: string) => { const k = Object.entries(settings.value.controls.keyboard).find(([, c]) => c === command)?.[0]; return k ? t(keyName(k)) : null; };
  return (
    <aside class={cls} aria-label={t(L('Keys', 'Tuşlar'))}>
      {keyboard && STICK_KEYS.map(([a, b, name]) => { const keys = [code(a), code(b)].filter((k) => k !== null); return keys.length ? <div key={a}><span>{t(name)}</span><KeyHint keys={keys} /></div> : null; })}
      {keyboard && <div><span>{t(L('Full stick, for flips', 'Tam stick, takla için'))}</span><KeyHint keys={['Shift']} /></div>}
      {KEYS.map(([a, name]) => hasKey(a) ? <div key={a}><span>{t(name)}</span><ActionHint action={a} /></div> : null)}
      {children}
    </aside>
  );
}
