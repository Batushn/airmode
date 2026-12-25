import { signal } from '@preact/signals';
import type { L10n } from './types';

export type Lang = 'en' | 'tr';
/** The start screen speaks the language of the browser, the stored choice arrives a moment later. */
export const lang = signal<Lang>(typeof document === 'undefined' ? 'en' : detectLanguage());

/** Text of a bilingual literal in the current language. Reading it inside a component subscribes to language changes. */
export function t(text: L10n, vars?: Record<string, string | number>): string {
  let s = neat(text[lang.value] ?? text.en);
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
/** Apostrophes inside words are set as in print, whatever the source uses. Also in t(): the texts of parts and drones are plain data. */
const neat = (s: string): string => (s.includes("'") ? s.replace(/([\p{L}\d])'(?=\p{L})/gu, '$1’') : s);
/** Shorthand for bilingual literals. */
export const L = (en: string, tr: string): L10n => ({ en: neat(en), tr: neat(tr) });

export function detectLanguage(): Lang {
  return (typeof navigator !== 'undefined' ? navigator.language : 'en').toLowerCase().startsWith('tr') ? 'tr' : 'en';
}
