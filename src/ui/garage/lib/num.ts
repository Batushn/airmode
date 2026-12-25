import { lang } from '../../../core/i18n';

/** Fixed digits with the decimal sign of the language. */
export const num = (v: number, digits = 1): string => { const s = v.toFixed(digits); return lang.value === 'tr' ? s.replace('.', ',') : s; };
/** Text of a data sheet with decimal commas where the language wants them. Type names such as 2207.5 stay as they are. */
export const sheet = (s: string): string => (lang.value === 'tr' ? s.replace(/(^|[^\d.])(\d{1,3})\.(\d+)(?![\d.])/g, '$1$2,$3') : s);
/** Reads both signs back, also behind a percent sign. */
export const parseNum = (s: string): number => parseFloat(s.replace(',', '.').replace('−', '-').replace(/^[^\d.-]+/, ''));
