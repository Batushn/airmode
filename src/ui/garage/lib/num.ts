import { lang } from '../../../core/i18n';

/** Fixed digits with the decimal sign of the language. */
export const num = (v: number, digits = 1): string => { const s = v.toFixed(digits); return lang.value === 'tr' ? s.replace('.', ',') : s; };
/** Reads both signs back. */
export const parseNum = (s: string): number => parseFloat(s.replace(',', '.'));
