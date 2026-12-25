import * as THREE from 'three';
import { it, vi } from 'vitest';
const surface = (): unknown => new Proxy({ measureText: (s: string) => ({ width: String(s).length * 10 }) } as Record<string | symbol, unknown>, {
  get: (t, k) => (k in t ? t[k] : () => (String(k).startsWith('create') || k === 'getImageData' ? { addColorStop: () => undefined, data: new Uint8ClampedArray(4) } : undefined)),
  set: (t, k, v) => { t[k] = v; return true; },
});
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, getContext: surface }) });
vi.stubGlobal('fetch', () => new Promise(() => undefined));
const { mapSource } = await import('./training.map');
await import('../src/world/prefabs/indoor/index');
const { getPrefab, resolveParams } = await import('../src/world/prefabs/registry');
const list: [string, any][] = [
  ['apartment_block', { floors: 8, bays: 8, side_bays: 4, lit: .3, scans: false }], ['apartment_block', { floors: 14, bays: 8, side_bays: 5, lit: .3, balconies: false, scans: false }], ['office_block', { floors: 10, bays: 8, side_bays: 6, lit: .3, scans: false }], ['office_block', { floors: 20, bays: 8, side_bays: 8, lit: .3, scans: false }],
  ['glass_tower', { floors: 30, width: 27, depth: 24, shape: 'box', lit: .3 }], ['glass_tower', { floors: 45, lit: .3 }], ['helipad', {}], ['billboard', { width: 12, mount: 'roof', lit: 1 }], ['water_tank', {}], ['solar_array', {}], ['rooftop', { width: 24, depth: 20, height: 40 }], ['roof_ac', {}], ['roof_duct', {}], ['roof_stairhead', {}], ['antenna_mast', {}],
  ['road', { length: 60 }], ['road_junction', {}], ['car', {}], ['bus', {}], ['street_lamp', { on: true }], ['traffic_light', {}], ['tower_crane', {}], ['paving', {}], ['gate_led_rect', { width: 4, height: 3 }], ['gate_led_ring', {}],
  ['highrise_site', { floors: 12, scaffold: false }], ['bench', {}], ['planter', {}], ['tree_linden', {}],
];
it('cost', async () => {
  const out: string[] = [];
  for (const [id, params] of list) {
    const d = getPrefab(id); if (!d) { out.push(`${id} UNKNOWN`); continue; }
    const map = { objects: [{ id: 'a', prefab: id, pos: [0, 0, 0], params }] } as any;
    const o = mapSource(map, () => 0).object('a')!, r = o.result;
    const tri = (dist: number, sh = false): number => r.parts.filter((p) => !p.range || (dist >= p.range[0] && dist < p.range[1])).reduce((s, p) => s + ((p.caster && sh ? p.caster : p.geometry).index?.count ?? p.geometry.getAttribute('position').count) / 3, 0);
    const parts = (dist: number) => r.parts.filter((p) => !p.range || (dist >= p.range[0] && dist < p.range[1])).length;
    const b = r.bounds, n = d.needs?.(resolveParams(d, params));
    out.push(`${id.padEnd(17)} ${JSON.stringify(params).slice(0, 70).padEnd(70)} tri@5 ${tri(5)} @50 ${tri(50)} @100 ${tri(100)} @200 ${tri(200)} @400 ${tri(400)} parts ${parts(5)}/${parts(200)}  size ${b.min.toArray().map((v) => v.toFixed(1))} .. ${b.max.toArray().map((v) => v.toFixed(1))} col ${r.colliders.length} lights ${r.lights?.length ?? 0} tex ${n?.textures?.join(',')} mod ${n?.models?.join(',')}`);
  }
  (await import('node:fs')).writeFileSync('.cache/rooftops-cost.txt', out.join('\n'));
}, 60000);
