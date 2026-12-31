// How a number and its unit are written in the language of the interface.
import { decimalComma, lang, percentText } from '../../core/i18n';

/** A number that is already text, with the decimal sign of the language. */
export const decimal = (s: string): string => (decimalComma() ? s.replace('.', ',') : s);
/** Percent goes in front in Turkish: 12% and %12. */
export const unitFirst = (unit?: string): boolean => unit === '%' && lang.value === 'tr';
export const withUnit = (text: string, unit?: string): string => (!unit ? text : unit === '%' ? percentText(text) : unit[0] === '°' ? text + unit : `${text} ${unit}`);
