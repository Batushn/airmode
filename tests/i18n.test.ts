import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { capitalized, decimalComma, isLang, L, LANGS, lang, loadLanguage, patternsOf, percentText, t, translateWith, X } from '../src/core/i18n';

const dir = join(import.meta.dirname, '../src/locales');
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

describe('catalogs', () => {
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
  it('there is one for every language beyond English and Turkish', () => {
    expect(files.map((f) => f.replace('.json', '')).sort()).toEqual(LANGS.map((l) => l.id).filter((l) => l !== 'en' && l !== 'tr').sort());
  });
  for (const f of files) it(`${f}: every text keeps its placeholders and says something`, () => {
    const c = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Record<string, string>;
    const bad = Object.entries(c).filter(([k, v]) => typeof v !== 'string' || !v.trim() || holes(k) !== holes(v));
    expect(bad.slice(0, 5)).toEqual([]);
    expect(Object.keys(c).length).toBeGreaterThan(5000);
  });
});

describe('patterns for English put together at run time', () => {
  const words = { 'Prop {0} broken': 'Propeller {0} gebrochen', 'The {0} motors work harder': 'Die {0} Motoren arbeiten mehr', rear: 'hinteren', 'Gate {0} of {1}': '{1}: Gate {0}', Lap: 'Runde', 'At {0} m': 'Auf {0} m' };
  const p = patternsOf(words);
  it('fills the parts, translating the ones the catalog knows', () => {
    expect(translateWith(words, p, 'de', 'Prop 3 broken')).toBe('Propeller 3 gebrochen');
    expect(translateWith(words, p, 'de', 'The rear motors work harder')).toBe('Die hinteren Motoren arbeiten mehr');
  });
  it('keeps the order the translation wants', () => {
    expect(translateWith(words, p, 'de', 'Gate 2 of 7')).toBe('7: Gate 2');
  });
  it('writes numbers the way of the language', () => {
    expect(translateWith(words, p, 'de', 'At 2.5 m')).toBe('Auf 2,5 m');
  });
  it('leaves unknown text English', () => {
    expect(translateWith(words, p, 'de', 'Something new')).toBe('Something new');
  });
});

describe('the interface in another language', () => {
  afterAll(() => { lang.value = 'en'; });
  it('reads the catalog once it is loaded, English and Turkish stay as written', async () => {
    lang.value = 'de';
    await loadLanguage('de');
    const de = JSON.parse(readFileSync(join(dir, 'de.json'), 'utf8')) as Record<string, string>;
    expect(t(L('Settings', 'Ayarlar'))).toBe(de.Settings);
    lang.value = 'tr';
    expect(t(L('Settings', 'Ayarlar'))).toBe('Ayarlar');
    lang.value = 'en';
    expect(t(L('Settings', 'Ayarlar'))).toBe('Settings');
  });
  it('fills keyed texts from their parts', async () => {
    lang.value = 'de';
    await loadLanguage('de');
    const de = JSON.parse(readFileSync(join(dir, 'de.json'), 'utf8')) as Record<string, string>;
    const task = X('Twice: {task}', { task: L('do a flat spin', 'düz bir yaw spin at') }, 'Twice: do a flat spin', 'İki kez: düz bir yaw spin at');
    expect(t(task)).toBe(de['Twice: {task}'].replace('{task}', de['do a flat spin']));
    const first = t(capitalized(L('do a flat spin', 'düz bir yaw spin at')));
    expect(first[0]).toBe(first[0].toLocaleUpperCase('de'));
  });
  it('knows the languages and their numbers', () => {
    expect(isLang('ja')).toBe(true);
    expect(isLang('xx')).toBe(false);
    expect(decimalComma('de')).toBe(true);
    expect(decimalComma('ja')).toBe(false);
    expect(percentText(12, 'tr')).toBe('%12');
    expect(percentText(12, 'fr')).toBe('12 %');
    expect(percentText(12, 'ja')).toBe('12%');
  });
});
