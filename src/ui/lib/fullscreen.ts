// The whole screen for the flight. Escape pauses the game there, so it is kept from the browser where that is possible.
import { signal } from '@preact/signals';
import { device } from '../../core/device';

type Keys = Navigator & { keyboard?: { lock?(codes: string[]): Promise<void>; unlock?(): void } };
/** Safari before 16.4 (macOS 13.2 and older, iPads before iPadOS 16.4) knows the API only under its old names. */
type OldDoc = Document & { webkitFullscreenEnabled?: boolean; webkitFullscreenElement?: Element | null; webkitExitFullscreen?(): void };
type OldEl = HTMLElement & { webkitRequestFullscreen?(): void };

const doc = typeof document === 'undefined' ? null : document as OldDoc;
const modern = !!doc?.fullscreenEnabled, old = !modern && !!doc?.webkitFullscreenEnabled;
export const canFill = modern || old;
/** iPhones: Safari gives the whole screen to videos only. Started from an icon on the home screen the game has no bars of Safari, so the button explains how. */
export const homeOnly = !canFill && device.ios && !device.installed;
/** The button for the whole screen is shown: it takes it, or tells the way to it. */
export const offerFull = canFill || homeOnly;
/** The steps for the home screen are open. */
export const homeHelp = signal(false);

export const fullElement = (): Element | null => doc?.fullscreenElement ?? doc?.webkitFullscreenElement ?? null;
export const filled = signal(false);

/** Calls `fn` whenever the page takes or leaves the whole screen. Returns the way to stop. */
export function onFullChange(fn: () => void): () => void {
  if (!doc || !canFill) return () => {};
  const type = modern ? 'fullscreenchange' : 'webkitfullscreenchange';
  doc.addEventListener(type, fn);
  return () => doc.removeEventListener(type, fn);
}
onFullChange(() => { filled.value = !!fullElement(); });

/** Asks for the whole screen. Only works inside a click or a touch. `then` runs once it is there, `refused` when the browser says no. */
export function enterFull(then?: () => unknown, refused?: () => void): void {
  const el = document.documentElement as OldEl;
  if (modern) { el.requestFullscreen({ navigationUI: 'hide' }).then(() => then?.()).catch(() => { if (!fullElement()) refused?.(); }); return; }
  if (!old || !el.webkitRequestFullscreen) { refused?.(); return; }
  // The old call returns nothing: a refusal arrives as an event.
  if (refused) document.addEventListener('webkitfullscreenerror', () => refused(), { once: true });
  el.webkitRequestFullscreen();
}

function leaveFull(): void {
  if (modern) void document.exitFullscreen().catch(() => undefined);
  else doc?.webkitExitFullscreen?.();
}

export function toggleFull(): void {
  const { keyboard } = navigator as Keys;
  if (fullElement()) { keyboard?.unlock?.(); leaveFull(); return; }
  // An iPhone that one day says yes still gets the steps when the page itself is refused.
  const explain = device.ios && !device.installed ? () => { homeHelp.value = true; } : undefined;
  if (!canFill) { explain?.(); return; }
  enterFull(() => keyboard?.lock?.(['Escape']), explain);
}
