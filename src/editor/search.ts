// Finding pieces by name, kind and tag in both languages.
import { L, t } from '../core/i18n';
import type { L10n, PrefabCategory, PrefabDef } from '../core/types';

export const CATEGORY_NAME: Record<PrefabCategory, L10n> = {
  gate: L('Gates', 'Kapılar'), race: L('Race site', 'Pist çevresi'), training: L('Training', 'Eğitim'), structure: L('Structures', 'Yapılar'), industrial: L('Industry', 'Sanayi'), urban: L('City', 'Şehir'), tree: L('Trees', 'Ağaçlar'), nature: L('Plants', 'Bitkiler'),
  rock: L('Rocks', 'Kayalar'), prop: L('Props', 'Eşyalar'), indoor: L('Indoor', 'İç mekân'), vehicle: L('Vehicles', 'Araçlar'), light: L('Lights', 'Işıklar'),
};

/** Lower case without accents, so that "agac" finds "ağaç". */
export const fold = (s: string): string => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFKD').replace(/[̀-ͯ]/g, '');
const words = new WeakMap<PrefabDef, string>();
const hay = (d: PrefabDef): string => { let w = words.get(d); if (!w) { const c = CATEGORY_NAME[d.category]; words.set(d, (w = fold(`${d.name.en} ${d.name.tr} ${d.id} ${d.tags?.join(' ') ?? ''} ${c.en} ${c.tr}`))); } return w; };
export function searchPrefabs(q: string, list: readonly PrefabDef[]): PrefabDef[] {
  const parts = fold(q).split(/\s+/).filter(Boolean);
  if (!parts.length) return [...list];
  const score = (d: PrefabDef): number => { const n = fold(t(d.name)); return n.startsWith(parts[0]) ? 0 : n.includes(parts[0]) ? 1 : 2; };
  return list.filter((d) => parts.every((p) => hay(d).includes(p))).sort((a, b) => score(a) - score(b));
}
