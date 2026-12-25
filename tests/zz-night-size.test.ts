import { it, vi } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => null }) });
await import('./training.map'); await import('../src/world/prefabs/indoor/index');
const map = (await import('../src/maps/night-circuit')).default;
const { getPrefab, resolveParams } = await import('../src/world/prefabs/registry');
it('size', () => {
  const list = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')), by = new Map<string, { b: number; who: Set<string> }>();
  const add = (kind: string, id: string, who: string): void => { const a = list[kind][id], k = `${kind} ${kind === 'models' ? id.split('/')[0] : id}`; const e = by.get(k) ?? { b: a.bytes, who: new Set() }; e.who.add(who); by.set(k, e); };
  for (const o of map.objects) { const d = getPrefab(o.prefab)!, n = d.needs?.(resolveParams(d, o.params)); n?.textures?.forEach((t) => add('textures', t, o.prefab)); n?.models?.forEach((m) => add('models', m, o.prefab)); }
  for (const l of map.terrain!.layers) add('textures', l.texture, 'terrain'); add('skies', map.env.sky, 'sky');
  const v = [...by].sort((a, b) => b[1].b - a[1].b);
  writeFileSync(process.env.SP + '/size.txt', `${v.reduce((a, b) => a + b[1].b, 0) / 1e6}\n` + v.map(([k, e]) => `${(e.b / 1e6).toFixed(2)} ${k} <- ${[...e.who].join(',')}`).join('\n'));
});
