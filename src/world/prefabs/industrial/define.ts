// Compact way to declare a prefab: parameters, assets it needs, and a build function that writes into a Kit.
import type { L10n, ModelId, ParamSpec, PrefabCategory, PrefabDef, PrefabParams, TextureId } from '../../../core/types';
import { Kit } from './kit';

export interface Params { n(key: string): number; s(key: string): string; b(key: string): boolean }

export const num = (key: string, en: string, tr: string, def: number, min: number, max: number, step = 1): ParamSpec => ({ key, label: { en, tr }, type: 'number', default: def, min, max, step });
export const bool = (key: string, en: string, tr: string, def: boolean): ParamSpec => ({ key, label: { en, tr }, type: 'bool', default: def });
export const color = (key: string, en: string, tr: string, def: string): ParamSpec => ({ key, label: { en, tr }, type: 'color', default: def });
export const select = (key: string, en: string, tr: string, def: string, options: [string, string, string][]): ParamSpec =>
  ({ key, label: { en, tr }, type: 'select', default: def, options: options.map(([value, e, t]) => ({ value, label: { en: e, tr: t } })) });
export const seed = (def = 1): ParamSpec => num('seed', 'Variation', 'Varyasyon', def, 1, 99);
export const wear = (def = 0.3): ParamSpec => num('wear', 'Rust and wear', 'Pas ve yıpranma', def, 0, 1, 0.05);
export const broken = (def = 0.4): ParamSpec => num('broken', 'Damage', 'Hasar', def, 0, 1, 0.05);

interface Spec {
  id: string; en: string; tr: string; cat: PrefabCategory; tags?: string[]; params?: ParamSpec[];
  tex?: TextureId[] | ((p: Params) => TextureId[]); models?: ModelId[] | ((p: Params) => ModelId[]);
  build(k: Kit, p: Params): void;
}

export function prefab(d: Spec): PrefabDef {
  const name: L10n = { en: d.en, tr: d.tr };
  const specs = new Map((d.params ?? []).map((s) => [s.key, s]));
  const read = (raw: PrefabParams): Params => {
    const get = (key: string) => { const s = specs.get(key); if (!s) throw new Error(`${d.id}: unknown parameter ${key}`); return raw[key] ?? s.default; };
    return {
      n: (key) => { const s = specs.get(key), v = Number(get(key)); return Math.min(s?.max ?? 1e4, Math.max(s?.min ?? -1e4, Number.isFinite(v) ? v : Number(s?.default ?? 0))); },
      s: (key) => String(get(key)),
      b: (key) => get(key) === true || get(key) === 'true',
    };
  };
  return {
    id: d.id, name, category: d.cat, tags: d.tags, params: d.params,
    needs: (raw) => { const p = read(raw); return { textures: typeof d.tex === 'function' ? d.tex(p) : d.tex ?? [], models: typeof d.models === 'function' ? d.models(p) : d.models ?? [] }; },
    build(ctx, raw) {
      const p = read(raw);
      const k = new Kit(ctx, specs.has('seed') ? p.n('seed') : d.id.length);
      d.build(k, p);
      return k.finish();
    },
  };
}
