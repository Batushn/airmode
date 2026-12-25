import { L, lang, t } from '../../core/i18n';
import { units } from '../../core/store';
import type { L10n, MapDef } from '../../core/types';
import { decimal } from '../kit/units';

/** 27.342 -> "27.342", 67.342 -> "1:07.342" */
export function time(s: number | undefined | null, digits = 3): string {
  if (s === undefined || s === null || !Number.isFinite(s)) return '–';
  const neg = s < 0 ? '−' : '', f = 10 ** digits, v = Math.round(Math.abs(s) * f) / f, m = Math.floor(v / 60);
  const rest = (v - m * 60).toFixed(digits);
  return neg + (m ? `${m}:${rest.padStart(digits ? digits + 3 : 2, '0')}` : rest);
}
/** Signed difference with a real minus. */
export const delta = (s: number, digits = 3) => `${s < 0 ? '−' : '+'}${Math.abs(s).toFixed(digits)}`;
/** Grouped integer: 12 480 */
export const int = (n: number) => Math.round(n).toLocaleString(lang.value === 'tr' ? 'tr-TR' : 'en-GB');
/** 12% in English, %12 in Turkish */
export const percent = (n: number | string) => (lang.value === 'tr' ? `%${n}` : `${n}%`);
export const pct = (v: number) => percent(Math.round(v * 100));
export const parsePct = (s: string) => parseFloat(s.replace('%', '').replace(',', '.')) / 100;
export function date(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  const hm = d.toLocaleTimeString(lang.value === 'tr' ? 'tr-TR' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
  if (days === 0) return t(L('Today {t}', 'Bugün {t}'), { t: hm });
  if (days === 1) return t(L('Yesterday {t}', 'Dün {t}'), { t: hm });
  return d.toLocaleDateString(lang.value === 'tr' ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
}
export const speed = (kmh: number) => (units.value === 'imperial' ? `${Math.round(kmh / 1.609)} mph` : `${Math.round(kmh)} km/h`);
/** Lessons are written in km/h. With an imperial OSD every speed in the text becomes mph. */
export const inUnits = (x: L10n): L10n => (units.value === 'imperial' ? { en: mph(x.en), tr: mph(x.tr) } : x);
export const mph = (s: string): string => (units.value === 'imperial' ? s.replace(/(\d+)(?:(\D{1,5})(\d+))? km\/h/g, (_, a: string, to: string | undefined, b: string | undefined) => `${Math.round(+a / 1.609)}${b ? `${to}${Math.round(+b / 1.609)}` : ''} mph`) : s);
export const size = (m: number) => (units.value === 'imperial' ? `${Math.round(m * 3.281 / 10) * 10} ft` : m >= 1000 ? `${decimal((m / 1000).toFixed(1))} km` : `${Math.round(m)} m`);
/** Short distances in flight, where 3 280 ft would say nothing. */
export const height = (m: number) => (units.value === 'imperial' ? `${Math.round(m * 3.281)} ft` : `${Math.round(m)} m`);
export const weight = (g: number) => (units.value === 'imperial' ? `${decimal((g / 28.35).toFixed(1))} oz` : `${Math.round(g)} g`);
/** 1.42 M, for counts nobody reads to the last digit. */
export const millions = (n: number) => `${decimal((n / 1e6).toFixed(2))} M`;
export const bytes = (n: number) => (n > 1e6 ? `${decimal((n / 1e6).toFixed(1))} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

export const CATEGORY: Record<MapDef['category'], L10n> = {
  training: L('Training', 'Eğitim'), race: L('Race', 'Yarış'), freestyle: L('Freestyle', 'Freestyle'), cinematic: L('Cinematic', 'Sinematik'), indoor: L('Indoor', 'Kapalı alan'),
};
export const SCALE: Record<MapDef['scale'], L10n> = { whoop: L('Whoop', 'Whoop'), normal: L('5 inch', '5 inç'), large: L('Long range', 'Geniş alan') };
export const DIFFICULTY: L10n[] = [L('Easy', 'Kolay'), L('Relaxed', 'Rahat'), L('Medium', 'Orta'), L('Hard', 'Zor'), L('Expert', 'Uzman')];
export const MEDAL: Record<'author' | 'gold' | 'silver' | 'bronze', L10n> = { author: L('Author', 'Yapımcı'), gold: L('Gold', 'Altın'), silver: L('Silver', 'Gümüş'), bronze: L('Bronze', 'Bronz') };
export const MEDALS = ['author', 'gold', 'silver', 'bronze'] as const;
export type MedalId = (typeof MEDALS)[number];
export const medalFor = (s: number | undefined, m: Record<MedalId, number>): MedalId | undefined => (s === undefined ? undefined : MEDALS.find((k) => s <= m[k]));
