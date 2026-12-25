// The whole screen for the flight. Escape pauses the game there, so it is kept from the browser where that is possible.
import { signal } from '@preact/signals';

type Keys = Navigator & { keyboard?: { lock?(codes: string[]): Promise<void>; unlock?(): void } };
/** Phones without it (iPhone) get the same from an icon on the home screen. */
export const canFill = typeof document !== 'undefined' && !!document.fullscreenEnabled;
export const filled = signal(false);
if (canFill) document.addEventListener('fullscreenchange', () => { filled.value = !!document.fullscreenElement; });

export function toggleFull(): void {
  const { keyboard } = navigator as Keys;
  if (document.fullscreenElement) { keyboard?.unlock?.(); void document.exitFullscreen(); return; }
  document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => keyboard?.lock?.(['Escape'])).catch(() => undefined);
}
