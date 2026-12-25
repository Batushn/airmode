import { it, vi } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
const surface = (): unknown => new Proxy({ measureText: (s: string) => ({ width: String(s).length * 10 }) } as Record<string | symbol, unknown>, { get: (t, k) => (k in t ? t[k] : () => (String(k).startsWith('create') || k === 'getImageData' ? { addColorStop: () => undefined, data: new Uint8ClampedArray(4) } : undefined)), set: (t, k, v) => { t[k] = v; return true; } });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, getContext: surface }) });
const { mapSource } = await import('./training.map');
await import('../src/world/prefabs/indoor/index');
const { getPrefab, resolveParams } = await import('../src/world/prefabs/registry');
const id = process.env.MAP ?? 'highrise-site';
const map = (await import(`../src/maps/${id}.ts`)).default;
it('tex', () => {
  const man = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')), T = man.textures, src = mapSource(map), by: Record<string, Set<string>> = {}, models: Record<string, Set<string>> = {};
  const extra = (map.scatter ?? []).flatMap((s: any, i: number) => s.items.map((it: any, j: number) => ({ id: `sc${i}_${j}`, prefab: it.prefab, pos: [0, 0, 0], params: it.params })));
  const src2 = mapSource({ ...map, objects: extra as any });
  for (const o of [...map.objects, ...extra] as any[]) {
    const d = getPrefab(o.prefab); if (!d) continue;
    const need = d.needs?.(resolveParams(d, o.params)); for (const m of need?.models ?? []) (models[m] ??= new Set()).add(o.prefab); for (const t of need?.textures ?? []) (by[t] ??= new Set()).add(o.prefab + '*');
    const b = src.object(o.id) ?? src2.object(o.id); if (!b) continue;
    for (const p of b.result.parts) for (const m of [p.material].flat() as any[]) for (const t of Object.keys(T)) if (m.name.startsWith(t + '{') || m.name.includes(`"texture":"${t}"`)) (by[t] ??= new Set()).add(o.prefab);
  }
  for (const l of map.terrain?.layers ?? []) (by[l.texture] ??= new Set()).add('TERRAIN');
  const rows = Object.entries(by).filter(([t]) => T[t]).map(([t, s]) => [T[t].bytes / 1024, t, [...s].join(',')] as const).sort((a, b) => b[0] - a[0]);
  const mrows = Object.entries(models).map(([t, s]) => { const base = t.split('/')[0]!, M = man.models[t] ?? man.models[base]; return [(M?.bytes ?? 0) / 1024, t, [...s].join(',')] as const; }).sort((a, b) => b[0] - a[0]);
  const sum = (r: readonly (readonly [number, string, string])[]) => Math.round(r.reduce((n, x) => n + x[0], 0)), sky = man.skies[map.env.sky]?.bytes / 1024;
  writeFileSync(process.env.SP + `/tex-${id}.txt`, rows.map((r) => `${Math.round(r[0])} ${r[1]}: ${r[2].slice(0, 200)}`).join('\n') + `\nsum ${sum(rows)}\n\nMODELS\n` + mrows.map((r) => `${Math.round(r[0])} ${r[1]}: ${r[2]}`).join('\n') + `\nsum ${sum(mrows)}\nsky ${Math.round(sky)}\nTOTAL MB ${((sum(rows) + sum(mrows) + sky) * 1024 / 1e6).toFixed(1)}\n`);
}, 110000);
