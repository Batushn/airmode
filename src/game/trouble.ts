// When the graphics driver or the tab gave up, the next start asks less of the machine.
//
// A lost graphics context is reported by the browser, the page reloads itself and finds the note. A phone that runs out of memory closes the
// tab without a word, so the start of every map leaves a note that its first picture removes again: one that is still there at the next start,
// shortly after, means that the map did not make it.
import { safeGraphics, stepDown } from '../core/defaults';
import type { GraphicsSettings } from '../core/types';

const LOST = 'airmode.gpu-lost', LOADING = 'airmode.loading';
/** Older notes belong to another day and say nothing about the settings of now. */
const FRESH = 10 * 60_000, CRASH = 3 * 60_000;

function get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
function set(k: string, v: string): void { try { localStorage.setItem(k, v); } catch { /* storage is blocked: nothing can be learned */ } }
function drop(k: string): void { try { localStorage.removeItem(k); } catch { /* as above */ } }

export function noteLost(now = Date.now()): void { set(LOST, String(now)); }
export function loadingStarts(map: string, now = Date.now()): void { set(LOADING, JSON.stringify({ map, at: now, step: 'start' })); }
/** How far the loading got: a tab that dies leaves the last step behind, and that names what took the memory. */
export function loadingStep(step: string): void {
  try {
    const raw = get(LOADING);
    if (!raw) return;
    const o = JSON.parse(raw) as { step?: string };
    if (o.step !== step) set(LOADING, JSON.stringify({ ...o, step }));
  } catch { /* a broken note is dropped at the next start */ }
}
export function loadingDone(): void { drop(LOADING); }

let crashStep: string | null = null;
/** The step of the loading that a crash interrupted, after lastTrouble() found one. */
export function crashedDuring(): string | null { return crashStep; }

export type Trouble = 'lost' | 'crashed';
/** What ended the last visit, null for an ordinary end. Reading forgets it. `mobile`: only there a closed tab is taken as a crash. */
export function lastTrouble(mobile: boolean, now = Date.now()): Trouble | null {
  const lost = Number(get(LOST) ?? 0);
  let loading: { at?: number; step?: string } | null = null;
  try { loading = JSON.parse(get(LOADING) ?? 'null') as { at?: number; step?: string } | null; } catch { loading = null; }
  drop(LOST); drop(LOADING);
  if (lost && now - lost < FRESH) return 'lost';
  if (mobile && typeof loading?.at === 'number' && now - loading.at < CRASH) { crashStep = loading.step ?? null; return 'crashed'; }
  return null;
}

/** Settings for the start after a crash: one step lower, at the end the safe ones. */
export function afterTrouble(g: GraphicsSettings, mobile: boolean): GraphicsSettings { return stepDown(g, mobile) ?? safeGraphics(mobile); }
