// Not a test: `node tools/i18n.mjs keys` runs it to collect texts that only exist once the data is built
// (prefab parameters made by helpers, parts, lessons, maps, simulator parameters). Skipped in the normal test run.
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';

const out = process.env.I18N_HARVEST;

it.skipIf(!out)('collects bilingual texts from the built data', async () => {
  const found = new Map<string, string>();
  const seen = new WeakSet<object>();
  const walk = (v: unknown, depth: number): void => {
    if (!v || typeof v !== 'object' || depth > 14 || seen.has(v)) return;
    seen.add(v);
    const o = v as Record<string, unknown>;
    if (typeof o.en === 'string' && typeof o.tr === 'string') { if (!found.has(o.en)) found.set(o.en, o.tr); return; }
    for (const x of Array.isArray(v) ? v : Object.values(o)) walk(x, depth + 1);
  };
  const reg = await import('../src/world/prefabs/registry');
  await reg.loadPrefabModules();
  walk(reg.allPrefabs(), 0);
  const mods = await Promise.all([
    import('../src/drone/parts'), import('../src/drone/presets'), import('../src/game/lessons'), import('../src/game/tricks'), import('../src/maps/index'),
  ]);
  for (const m of mods) walk(m, 0);
  const gen = await import('../src/sim/gen');
  for (const d of gen.PARAM_DEFS) if (d.desc && !found.has(d.desc)) found.set(d.desc, '');
  writeFileSync(out!, JSON.stringify([...found].map(([en, tr]) => ({ en, tr }))));
}, 120000);
