import { it, vi } from 'vitest';
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
vi.stubGlobal('fetch', () => new Promise(() => undefined));
import { getPrefab, loadPrefabModules, resolveParams } from '../src/world/prefabs/registry';
it('sizes', async () => {
  await loadPrefabModules();
  const { mapSource } = await import('./training.map');
  const list: [string, Record<string, number>][] = [];
  for (let v = 1; v <= 4; v++) for (const h of [18, 23]) list.push(['tree_pine', { variant: v, height: h }]);
  for (let v = 1; v <= 4; v++) for (const h of [16, 22]) list.push(['tree_spruce', { variant: v, height: h }]);
  list.push(['tree_birch', { variant: 1, height: 15 }], ['tree_snag', { variant: 1, height: 13 }], ['tree_snag', { variant: 2, height: 13 }], ['sapling_spruce', { variant: 1, height: 2.4 }], ['sapling_pine', { variant: 1, height: 3 }], ['bush_b', { variant: 1, height: 2.6 }], ['log_cabin', {}], ['pier', { length: 14 }]);
  const map = { objects: list.map(([prefab, params], i) => ({ id: `o${i}`, prefab, pos: [0, 0, 0], params })) } as never;
  const s = mapSource(map); const lines: string[] = [];
  list.forEach(([prefab, params], i) => {
    const r = s.object(`o${i}`)!.result, out: string[] = [];
    for (const p of r.parts) out.push(`${p.range?.map((q) => Math.round(q)).join('-')}:${Math.round((p.geometry.index?.count ?? p.geometry.getAttribute('position').count) / 3)}${p.castShadow ? 's' : ''}`);
    let low = 1e9, wide = 0; for (const c of r.colliders) if (c.shape === 'mesh') { const a = c.geometry.getAttribute('position'); for (let k = 0; k < a.count; k++) { const q = Math.hypot(a.getX(k), a.getZ(k)); if (q > 0.9) low = Math.min(low, a.getY(k)); if (a.getY(k) < 4) wide = Math.max(wide, q); } }
    const b = r.bounds; lines.push([prefab, JSON.stringify(params), out.join(' '), 'bounds', b.min.toArray().map((q) => q.toFixed(1)).join(','), b.max.toArray().map((q) => q.toFixed(1)).join(','), 'low branch', low.toFixed(1), 'wide<4m', wide.toFixed(2), 'col', r.colliders.length].join(' '));
  });
  writeFileSync('.cache/pine-sizes.txt', lines.join('\n'));
}, 120000);
