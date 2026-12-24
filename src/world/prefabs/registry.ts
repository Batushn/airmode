// Registry of everything that can be placed on a map. Modules call registerPrefabs() at import time, loadPrefabModules() imports them all.
import type { ParamSpec, PrefabDef, PrefabParams } from '../../core/types';

const prefabs = new Map<string, PrefabDef>();

export function registerPrefabs(defs: PrefabDef[]): void {
  for (const d of defs) {
    if (prefabs.has(d.id) && prefabs.get(d.id) !== d) console.warn(`prefab ${d.id} is registered twice, the last one wins`);
    prefabs.set(d.id, d);
  }
}
export function getPrefab(id: string): PrefabDef | undefined { return prefabs.get(id); }
export const allPrefabs = (): PrefabDef[] => [...prefabs.values()];

function cleanParam(spec: ParamSpec, v: unknown): number | string | boolean {
  switch (spec.type) {
    case 'number': {
      const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
      if (!Number.isFinite(n)) return spec.default;
      return Math.min(spec.max ?? 1e4, Math.max(spec.min ?? -1e4, n));
    }
    case 'bool': return typeof v === 'boolean' ? v : v === 'true' ? true : v === 'false' ? false : spec.default;
    case 'color': return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : spec.default;
    case 'select': return spec.options?.some((o) => o.value === String(v)) ? String(v) : spec.default;
  }
}

/** Full, clamped parameter set: defaults filled in, unknown keys dropped. Prefab builders may trust it. */
export function resolveParams(def: PrefabDef, params?: PrefabParams): PrefabParams {
  const out: PrefabParams = {};
  for (const s of def.params ?? []) out[s.key] = params && s.key in params ? cleanParam(s, params[s.key]) : s.default;
  return out;
}

/** Objects with the same key share one build result. */
export const protoKey = (id: string, params: PrefabParams): string => `${id}|${Object.keys(params).sort().map((k) => `${k}=${String(params[k])}`).join('|')}`;

// Lazy so that menus do not pay for them. Vegetation registers trees, bushes and rocks.
const modules = import.meta.glob(['./*/index.ts', '../vegetation/index.ts']);
let loading: Promise<void> | undefined;
export function loadPrefabModules(): Promise<void> {
  return (loading ??= Promise.all(Object.entries(modules).map(([path, load]) =>
    load().catch((e: unknown) => { console.error(`prefab module ${path} failed to load`, e); }))).then(() => undefined));
}
