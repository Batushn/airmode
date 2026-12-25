// Bounce light of the house, baked with more rays and closer probes than a browser could while loading. From the project folder, after every change of
// what stands in the house (the map falls back to the live baker until then):
//   npx esbuild src/maps/whoop-house/bake/light.ts --bundle --platform=node --format=esm --packages=external --loader:.txt=text --loader:.webp=empty
//     --define:import.meta.glob=globalThis.__glob "--banner:js=globalThis.__glob=()=>({});" --outfile=.cache/whoop/light.mjs
//   node .cache/whoop/light.mjs bake <tmp dir> <part> <parts>   in as many processes as there are parts
//   node .cache/whoop/light.mjs pack <tmp dir> src/maps/whoop-house/data/light.txt [gain]
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import type { BakeRequest } from '../../../sim/api';
import type { Vec3 } from '../../../core/types';

// The prefabs draw labels and pictures, which nobody looks at here
const surface = (): unknown => new Proxy({ measureText: (s: string) => ({ width: String(s).length * 10 }) } as Record<string | symbol, unknown>, {
  get: (t, k) => (k in t ? t[k] : () => (String(k).startsWith('create') || k === 'getImageData' ? { addColorStop: () => undefined, data: new Uint8ClampedArray(4) } : undefined)),
  set: (t, k, v) => { t[k] = v; return true; },
});
Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, style: {}, getContext: surface }) }, fetch: () => new Promise(() => undefined) });
const { mapMeshes, mapSource } = await import('../../../../tests/training.map');
await import('../../../world/prefabs/indoor/index');
const { default: map } = await import('../../whoop-house');
const { LAWN, LOW, OUTER, TOP, UP, WELL, X, Z } = await import('../plan');
const { rotateSh } = await import('../../../render/sky');
const { MATERIAL_ID } = await import('../../../sim/gen');
const { instantiate } = await import('../../../sim/wasm');
const { packProbes, probeStamp } = await import('../../../world/baked');

const CELL = map.probe!.cell!, RAYS = 320, BOUNCES = 5;
const [what, dir, a3, a4] = process.argv.slice(2) as [string, string, string, string];
const lo = map.probe!.min, hi = map.probe!.max, dims = [0, 1, 2].map((k) => Math.ceil((hi[k]! - lo[k]!) / CELL - 1e-6) + 1) as Vec3, cell = dims.map((n, k) => (hi[k]! - lo[k]!) / (n - 1)) as Vec3, layer = dims[0] * dims[1];
const sim = await instantiate(await WebAssembly.compile(readFileSync('public/airmode_sim.wasm'))), n = 33;
sim.setWorld({ meshes: mapMeshes(map), dynamics: [], heightfield: { heights: new Float32Array(n * n).fill(LAWN), materials: new Uint8Array(n * n).fill(MATERIAL_ID.grass), nx: n, nz: n, x0: -40, z0: -40, sx: 80, sz: 80 } });

if (what === 'bake') {
  const info = (JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')) as { skies: Record<string, { sun: { dir: Vec3; color: Vec3; intensity: number }; sh: number[][]; lux: number }> }).skies[map.env.sky]!, turn = THREE.MathUtils.degToRad(map.env.sky_rotation ?? 0);
  const sun = new THREE.Vector3(...info.sun.dir).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), turn), lamp = (90 * Math.PI) / info.lux, src = mapSource(map, () => LAWN), points: BakeRequest['points'] = [];
  for (const o of map.objects) for (const l of src.object(o.id)!.result.lights ?? []) {
    if (l.bake === false || l.range <= 0 || l.intensity <= 0 || l.type !== 'point') continue;
    const p = new THREE.Vector3(...l.pos).applyMatrix4(src.object(o.id)!.matrix), c = new THREE.Color(l.color).multiplyScalar(l.intensity * lamp); points.push({ pos: p.toArray(), color: [c.r, c.g, c.b], range: l.realtime ? -l.range : l.range });
  }
  const request: BakeRequest = { min: lo, cell, dims, rays: RAYS, bounces: BOUNCES, sunDir: sun.toArray(), sunColor: info.sun.color.map((c) => c * info.sun.intensity * (map.env.sun_intensity ?? 1)) as Vec3, skySh: rotateSh(info.sh, turn, map.env.ambient_intensity ?? 1), points };
  const part = Number(a3), parts = Number(a4), t0 = Date.now(); console.log('grid', dims.join('x'), 'lamps', points.length);
  for (let k = part; k < dims[2]; k += parts) {
    const file = `${dir}/z_${k}.f32`; if (existsSync(file)) continue;
    writeFileSync(file, Buffer.from(sim.bake(request, k * layer, layer).slice().buffer)); console.log(k, '/', dims[2], ((Date.now() - t0) / 1e3).toFixed(0), 's');
  }
}

if (what === 'pack') {
  let data = new Float32Array(layer * dims[2] * 12), have = 0, dark = 0;
  for (const f of readdirSync(dir)) if (/^z_\d+\.f32$/.test(f)) { const b = readFileSync(`${dir}/${f}`); data.set(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), Number(f.slice(2, -4)) * layer * 12); have++; }
  if (have !== dims[2]) throw new Error(`${have} of ${dims[2]} layers are baked`);
  // Hollows inside of cupboards, walls and steps are pitch dark and would stain what stands around them: they count as solid, and so do floors and roof
  const at = (q: number): Vec3 => [lo[0] + (q % dims[0]) * cell[0], lo[1] + (Math.floor(q / dims[0]) % dims[1]) * cell[1], lo[2] + Math.floor(q / layer) * cell[2]];
  const inHouse = ([x, , z]: Vec3, wall = OUTER - 0.02): boolean => Math.abs(x) < X.e + wall && Math.abs(z) < Z.s + wall, slab = ([x, y, z]: Vec3): boolean => y > TOP || y < 0 || (y > LOW && y < UP && !(x < X.mid && z > Z.mid) && !(x > WELL.x0 && x < WELL.x1 && z < WELL.z1));
  for (let q = 0; q < layer * dims[2]; q++) if ((inHouse(at(q)) && slab(at(q))) || 0.2126 * data[q * 12]! + 0.7152 * data[q * 12 + 4]! + 0.0722 * data[q * 12 + 8]! < 0.004) { data[q * 12] = data[q * 12 + 4] = data[q * 12 + 8] = -1; dark++; }
  // Grain of the rays: every probe takes a share of the neighbours it can see, so nothing creeps through a wall
  const sees: number[][] = Array.from({ length: layer * dims[2] }, () => []);
  for (let q = 0; q < sees.length; q++) for (const [k, step] of [[0, 1], [1, dims[0]], [2, layer]] as const) {
    const p = at(q), r = q + step; if (p[k] + cell[k] > hi[k] + 1e-6 || data[q * 12]! < 0 || data[r * 12]! < 0) continue;
    const d: Vec3 = [0, 0, 0]; d[k] = 1; if (sim.raycast(p, d, cell[k])) continue; const e = at(r); d[k] = -1; if (!sim.raycast(e, d, cell[k])) { sees[q]!.push(r); sees[r]!.push(q); }
  }
  for (let round = 0; round < 3; round++) { const next = data.slice(); sees.forEach((list, q) => { if (list.length) for (let s = 0; s < 12; s++) next[q * 12 + s] = (data[q * 12 + s]! * 2 + list.reduce((t, r) => t + data[r * 12 + s]!, 0)) / (2 + list.length); }); data = next; }
  // Walls and slabs take over the light of the room at their side. Otherwise the garden would shine through the corners.
  for (let round = 0; round < 3; round++) {
    const next: [number, number[]][] = [];
    for (let q = 0; q < sees.length; q++) {
      const p = at(q); if (data[q * 12]! >= 0 || !inHouse(p)) continue; const from: number[] = [];
      for (let c = 0; c < 27; c++) { const v = [(c % 3) - 1, (Math.floor(c / 3) % 3) - 1, Math.floor(c / 9) - 1], r = q + v[0]! + v[1]! * dims[0] + v[2]! * layer; if (r >= 0 && r < sees.length && data[r * 12]! >= 0 && inHouse(at(r)) && Math.abs(at(r)[0] - p[0]) < 1) from.push(r); }
      if (from.length) next.push([q, Array.from({ length: 12 }, (_, s) => from.reduce((t, r) => t + data[r * 12 + s]!, 0) / from.length)]);
    }
    for (const [q, v] of next) data.set(v, q * 12);
  }
  // The eye opens inside of a house, one exposure for garden and rooms does not: what the rooms get is lifted, less where it is bright already, most in the upstairs corners
  const gain = Number(a4 ?? 1), LIFT = 0.022, out = sim.fixInvalid(dims, data).slice(), lum = (q: number): number => 0.2126 * out[q * 12]! + 0.7152 * out[q * 12 + 4]! + 0.0722 * out[q * 12 + 8]!, all: number[] = [];
  for (let q = 0; q < layer * dims[2]; q++) {
    const x = lo[0] + (q % dims[0]) * cell[0], z = lo[2] + Math.floor(q / layer) * cell[2], l = lum(q); if (Math.abs(x) > 6.6 || Math.abs(z) > 4.6) continue;
    all.push(l); const m = l > 1e-5 ? (1 + (gain - 1) / (1 + l / 0.6)) * (1 + (LIFT * Math.exp(-l / (1.4 * LIFT))) / Math.max(l, 0.006)) : 1; for (let s = 0; s < 12; s++) out[q * 12 + s]! *= m;
  }
  all.sort((a, b) => a - b); const text = packProbes(lo, hi, dims, out, probeStamp(map)); writeFileSync(a3, text);
  console.log('grid', dims.join('x'), 'light', [0.05, 0.25, 0.5, 0.75, 0.95].map((k) => all[Math.floor(k * all.length)]!.toFixed(3)).join(' '), 'text', (text.length / 1e6).toFixed(2), 'MB, solid', dark);
}
