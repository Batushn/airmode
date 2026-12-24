// Shows what to press for an action, with the pilot's own key map or switch assignment.
import type { ComponentChildren } from 'preact';
import { app } from '../../core/app';
import { L, t } from '../../core/i18n';
import { settings } from '../../core/store';
import type { InputAction } from '../../core/types';
import { hud } from '../hud-state';
import { KeyHint } from '../kit';
import { keyName, type SwitchCommand } from '../lib/commands';

export function actionKeys(action: InputAction | 'turtle' | 'launch'): string[] {
  const src = hud.source.value, dev = app.input.activeDevice.value.device;
  if ((src === 'radio' || src === 'gamepad') && dev) {
    const b = dev.profile.switches[(action === 'arm_toggle' ? 'arm' : action) as SwitchCommand];
    if (b) return [b.kind === 'button' ? padButton(b.index, src === 'gamepad') : `CH${b.index + 1}`];
  }
  const code = Object.entries(settings.value.controls.keyboard).find(([, c]) => c === action)?.[0];
  return code ? [t(keyName(code))] : [];
}
const STANDARD = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', '↑', '↓', '←', '→'];
const padButton = (i: number, pad: boolean) => (pad && STANDARD[i]) || t(L('Button {n}', 'Düğme {n}'), { n: i + 1 });

export function ActionHint({ action, children }: { action: InputAction | 'turtle' | 'launch'; children?: ComponentChildren }) {
  const keys = actionKeys(action);
  return keys.length && hud.source.value !== 'touch' ? <KeyHint keys={keys}>{children}</KeyHint> : null;
}
