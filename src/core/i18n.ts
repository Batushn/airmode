import { signal } from '@preact/signals';
import type { L10n } from './types';

export type Lang = 'en' | 'tr';
export const lang = signal<Lang>('en');

/** Text of a bilingual literal in the current language. Reading it inside a component subscribes to language changes. */
export function t(text: L10n, vars?: Record<string, string | number>): string {
  let s = text[lang.value] ?? text.en;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
/** Shorthand for bilingual literals. */
export const L = (en: string, tr: string): L10n => ({ en, tr });

export function detectLanguage(): Lang {
  return (typeof navigator !== 'undefined' ? navigator.language : 'en').toLowerCase().startsWith('tr') ? 'tr' : 'en';
}
