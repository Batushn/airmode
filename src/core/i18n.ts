import { effect, signal } from '@preact/signals';
import type { L10n } from './types';

// The game is written in English and Turkish side by side: L('…', '…') everywhere. Every other language is a catalog in src/locales,
// keyed by the English text and loaded only when it is chosen. A text the catalog does not have stays English.
//
// English made at run time from parts (`Prop ${n} broken`) is found by patterns: the catalog has `Prop {0} broken`, and the parts are
// translated on their own when the catalog knows them. `node tools/i18n.mjs` collects the keys and checks the catalogs.

export type Lang = 'en' | 'tr' | 'de' | 'fr' | 'es' | 'it' | 'pt' | 'pl' | 'ru' | 'ja' | 'zh' | 'ko';
export interface LangInfo { id: Lang; /** Its own name for itself */ name: string; /** For numbers, dates and voices */ locale: string }
export const LANGS: LangInfo[] = [
  { id: 'en', name: 'English', locale: 'en-GB' }, { id: 'de', name: 'Deutsch', locale: 'de-DE' }, { id: 'es', name: 'Español', locale: 'es-ES' },
  { id: 'fr', name: 'Français', locale: 'fr-FR' }, { id: 'it', name: 'Italiano', locale: 'it-IT' }, { id: 'pl', name: 'Polski', locale: 'pl-PL' },
  { id: 'pt', name: 'Português', locale: 'pt-BR' }, { id: 'tr', name: 'Türkçe', locale: 'tr-TR' }, { id: 'ru', name: 'Русский', locale: 'ru-RU' },
  { id: 'ja', name: '日本語', locale: 'ja-JP' }, { id: 'ko', name: '한국어', locale: 'ko-KR' }, { id: 'zh', name: '简体中文', locale: 'zh-CN' },
];
const IDS = new Set<string>(LANGS.map((l) => l.id));
export const isLang = (v: unknown): v is Lang => typeof v === 'string' && IDS.has(v);
export const localeOf = (l: Lang): string => LANGS.find((x) => x.id === l)?.locale ?? 'en-GB';

/** The start screen speaks the language of the browser, the stored choice arrives a moment later. */
export const lang = signal<Lang>(typeof document === 'undefined' ? 'en' : detectLanguage());
/** Changes when a catalog has arrived, so that texts read through t() draw again. */
const loaded = signal(0);

/** Text of a bilingual literal in the current language. Reading it inside a component subscribes to language changes. */
export function t(text: L10n, vars?: Record<string, string | number>): string {
  const l = lang.value;
  let s: string;
  if (l === 'tr') s = neat(text.tr ?? text.en);
  else if (l === 'en') s = neat(text.en);
  else { void loaded.value; s = other(text, l); }
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
/** Apostrophes inside words are set as in print, whatever the source uses. Also in t(): the texts of parts and drones are plain data. */
export const neat = (s: string): string => (s.includes("'") ? s.replace(/([\p{L}\d])'(?=\p{L})/gu, '$1’') : s);
/** English and Turkish put together from parts, with a catalog key for the other languages: X('Twice: {task}', { task }, `Twice: ${task.en}`, `İki kez: ${task.tr}`). */
export const X = (key: string, v: Record<string, L10n | string | number>, en: string, tr: string): L10n => ({ en: neat(en), tr: neat(tr), k: key, v });
/** The same text, starting with a capital letter in every language. */
export const capitalized = (x: L10n): L10n => ({ ...x, en: upFirst(x.en, 'en'), tr: upFirst(x.tr, 'tr'), up: true });
const upFirst = (s: string, l: string): string => s.slice(0, 1).toLocaleUpperCase(l) + s.slice(1);
/** Shorthand for bilingual literals. */
export const L = (en: string, tr: string): L10n => ({ en: neat(en), tr: neat(tr) });

export function detectLanguage(): Lang {
  const wanted = typeof navigator !== 'undefined' ? (navigator.languages?.length ? navigator.languages : [navigator.language]) : ['en'];
  for (const w of wanted) { const id = (w ?? '').toLowerCase().slice(0, 2); if (IDS.has(id)) return id as Lang; }
  return 'en';
}

// ───────────────────────────── Catalogs

type Catalog = Record<string, string>;
interface Pattern { re: RegExp; to: string; size: number }
const files = import.meta.glob<Catalog>('../locales/*.json', { import: 'default' });
let have: { lang: Lang; words: Catalog; patterns: Pattern[]; memo: Map<string, string> } | null = null;
let pending: Promise<void> | null = null, pendingLang: Lang | null = null;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Keys with {0}, {1}… are patterns. Ones with little fixed text would match nearly anything and are left out. */
export function patternsOf(words: Catalog): Pattern[] {
  const out: Pattern[] = [];
  for (const [k, to] of Object.entries(words)) {
    if (!/\{\d\}/.test(k)) continue;
    const fixed = k.replace(/\{\d\}/g, '');
    if ((fixed.match(/\p{L}/gu)?.length ?? 0) < 3) continue;
    const order: number[] = [];
    const body = k.split(/(\{\d\})/).map((p) => { const m = /^\{(\d)\}$/.exec(p); if (!m) return escape(p); order.push(+m[1]); return '(.+?)'; }).join('');
    // The captured parts are numbered by place; the catalog may use them in another order.
    out.push({ re: new RegExp(`^${body}$`, 's'), to: to.replace(/\{(\d)\}/g, (_, i) => `\u0000${order.indexOf(+i)}\u0000`), size: fixed.length });
  }
  return out.sort((a, b) => b.size - a.size);
}

/** A number written the English way, in the way of the language. */
function number(s: string, l: Lang): string {
  if (!/^-?[\d,]*\d(\.\d+)?$/.test(s)) return s;
  const n = Number(s.replace(/,/g, ''));
  if (!Number.isFinite(n)) return s;
  const digits = s.includes('.') ? s.split('.')[1].length : 0;
  return n.toLocaleString(localeOf(l), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: s.includes(',') || Math.abs(n) >= 10000 });
}

export function translateWith(words: Catalog, patterns: Pattern[], l: Lang, en: string, depth = 0): string {
  const hit = words[en];
  if (hit !== undefined) return hit;
  if (depth > 3 || !en.trim()) return en;
  for (const p of patterns) {
    const m = p.re.exec(en);
    if (!m) continue;
    const parts = m.slice(1).map((x) => { const n = number(x, l); return n !== x ? n : translateWith(words, patterns, l, x, depth + 1); });
    return p.to.replace(/\u0000(\d+)\u0000/g, (_, i) => parts[+i] ?? '');
  }
  return en;
}

function other(text: L10n, l: Lang): string {
  let s: string;
  if (text.k) {
    s = translate(text.k);
    for (const [name, v] of Object.entries(text.v ?? {})) s = s.replaceAll(`{${name}}`, typeof v === 'object' ? other(v, l) : typeof v === 'number' ? v.toLocaleString(localeOf(l)) : v);
  } else s = translate(neat(text.en));
  return text.up ? upFirst(s, localeOf(l)) : s;
}

function translate(en: string): string {
  if (!have || have.lang !== lang.peek()) return en;
  let s = have.memo.get(en);
  if (s === undefined) { s = translateWith(have.words, have.patterns, have.lang, en); if (have.memo.size < 20000) have.memo.set(en, s); }
  return s;
}

/** Loads the catalog of a language; done when it is there (or when there is none). */
export function loadLanguage(l: Lang): Promise<void> {
  if (l === 'en' || l === 'tr' || have?.lang === l) return Promise.resolve();
  if (pending && pendingLang === l) return pending;
  const file = files[`../locales/${l}.json`];
  if (!file) return Promise.resolve();
  pendingLang = l;
  pending = file().then((words) => {
    if (lang.peek() === l) { have = { lang: l, words, patterns: patternsOf(words), memo: new Map() }; loaded.value++; }
  }, () => undefined).finally(() => { pending = null; pendingLang = null; });
  return pending;
}
/** Done when the texts of the chosen language can be shown. */
export const languageReady = (): Promise<void> => loadLanguage(lang.peek());
if (typeof document !== 'undefined') effect(() => { void loadLanguage(lang.value); });

/** Texts the OSD can draw: its pixel letters know English and Turkish only, and real goggles speak English anyway. */
export function tOsd(text: L10n): string { return lang.value === 'tr' ? neat(text.tr) : neat(text.en); }

// ───────────────────────────── Numbers

/** Languages that write 1,5 where English writes 1.5. */
export const decimalComma = (l: Lang = lang.value): boolean => !(l === 'en' || l === 'ja' || l === 'zh' || l === 'ko');
/** 12% in English, %12 in Turkish, 12 % in German, French, Spanish and Russian. */
export const percentText = (s: string | number, l: Lang = lang.value): string =>
  l === 'tr' ? `%${s}` : l === 'de' || l === 'fr' || l === 'es' || l === 'ru' ? `${s} %` : `${s}%`;
/** Locale of the interface for toLocaleString and Intl. */
export const uiLocale = (): string => localeOf(lang.value);
