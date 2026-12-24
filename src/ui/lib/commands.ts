// Names of everything a switch, a button or a key can do.
import { L } from '../../core/i18n';
import type { ControllerProfile, L10n } from '../../core/types';

export type SwitchCommand = keyof ControllerProfile['switches'];
export const SWITCH_GROUPS: { title: L10n; items: [SwitchCommand, L10n][] }[] = [
  { title: L('Drone', 'Drone'), items: [
    ['arm', L('Arm', 'Arm')], ['mode_acro', L('Acro mode', 'Acro modu')], ['mode_angle', L('Angle mode', 'Angle modu')], ['mode_horizon', L('Horizon mode', 'Horizon modu')], ['turtle', L('Turtle mode', 'Turtle modu')], ['launch', L('Launch control', 'Launch control')]] },
  { title: L('Run', 'Uçuş'), items: [
    ['reset', L('Back to the start', 'Başa dön')], ['reset_checkpoint', L('Back to the last gate', 'Son kapıya dön')], ['restart_race', L('Restart the race', 'Yarışı baştan başlat')], ['rewind', L('Rewind', 'Geri sar')], ['pause', L('Pause', 'Duraklat')], ['slowmo', L('Slow time', 'Zamanı yavaşlat')]] },
  { title: L('View', 'Görüntü'), items: [
    ['camera', L('Change camera', 'Kamera değiştir')], ['look_back', L('Look back', 'Arkaya bak')], ['osd', L('OSD on or off', 'OSD aç kapat')], ['sticks', L('Stick overlay', 'Stick göstergesi')], ['ghost', L('Ghost on or off', 'Hayalet aç kapat')], ['photo', L('Photo mode', 'Fotoğraf modu')], ['screenshot', L('Take a picture', 'Ekran görüntüsü al')], ['help', L('Show the keys', 'Tuşları göster')]] },
];
export const KEY_GROUPS: { title: L10n; items: [string, L10n][] }[] = [
  { title: L('Sticks', 'Stickler'), items: [
    ['throttle_up', L('Throttle up', 'Gaz aç')], ['throttle_down', L('Throttle down', 'Gaz kıs')], ['yaw_left', L('Yaw left', 'Yaw sol')], ['yaw_right', L('Yaw right', 'Yaw sağ')],
    ['pitch_forward', L('Pitch forward', 'Pitch ileri')], ['pitch_back', L('Pitch back', 'Pitch geri')], ['roll_left', L('Roll left', 'Roll sol')], ['roll_right', L('Roll right', 'Roll sağ')]] },
  { title: L('Drone', 'Drone'), items: [['arm_toggle', L('Arm, disarm', 'Arm, disarm')], ['mode', L('Next flight mode', 'Sıradaki uçuş modu')], ['turtle', L('Turtle mode', 'Turtle modu')], ['launch', L('Launch control', 'Launch control')]] },
  SWITCH_GROUPS[1]!, SWITCH_GROUPS[2]!,
];

const KEY_NAMES: Record<string, L10n> = {
  Space: L('Space', 'Boşluk'), Escape: L('Esc', 'Esc'), Backspace: L('Backspace', 'Backspace'), Enter: L('Enter', 'Enter'), Tab: L('Tab', 'Tab'), ShiftLeft: L('Left Shift', 'Sol Shift'), ShiftRight: L('Right Shift', 'Sağ Shift'),
  ControlLeft: L('Left Ctrl', 'Sol Ctrl'), ControlRight: L('Right Ctrl', 'Sağ Ctrl'), AltLeft: L('Alt', 'Alt'), AltRight: L('Alt Gr', 'Alt Gr'), CapsLock: L('Caps Lock', 'Caps Lock'),
  ArrowUp: L('↑', '↑'), ArrowDown: L('↓', '↓'), ArrowLeft: L('←', '←'), ArrowRight: L('→', '→'),
};
const layout = new Map<string, string>();
// Chromium knows what is printed on the keys, so a Q keyboard and an F keyboard both show the right letter.
void (navigator as Navigator & { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } }).keyboard?.getLayoutMap?.().then((m) => { for (const [k, v] of m) layout.set(k, v.toLocaleUpperCase()); }).catch(() => undefined);
export function keyName(code: string): L10n {
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  const s = layout.get(code) ?? code.replace(/^Key|^Digit|^Numpad(?=\d)/, '').replace(/^Numpad/, 'Num ');
  return { en: s, tr: s };
}
