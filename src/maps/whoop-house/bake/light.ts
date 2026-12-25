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
const { LAWN } = await import('../plan');
const { rotateSh } = await import('../../../render/sky');
const { MATERIAL_ID } = await import('../../../sim/gen');
const { instantiate } = await import('../../../sim/wasm');
const { packProbes, probeStamp } = await import('../../../world/baked');

const CELL = map.probe!.cell!, RAYS = 320, BOUNCES = 5;
const [what, dir, a3, a4] = process.argv.slice(2) as [string, string, string, string];
const lo = map.probe!.min, hi = map.probe!.max, dims = [0, 1, 2].map((k) => Math.ceil((hi[k]! - lo[k]!) / CELL - 1e-6) + 1) as Vec3, cell = dims.map((n, k) => (hi[k]! - lo[k]!) / (n - 1)) as Vec3, layer = dims[0] * dims[1];
const sim = await instantiate(await WebAssembly.compile(readFileSync('public/airmode_sim.wasm')));

if (what === 'bake') {
  const info = (JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')) as { skies: Record<string, { sun: { dir: Vec3; color: Vec3; intensity: number }; sh: number[][]; lux: number }> }).skies[map.env.sky]!, turn = THREE.MathUtils.degToRad(map.env.sky_rotation ?? 0);
  const sun = new THREE.Vector3(...info.sun.dir).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), turn), lamp = (90 * Math.PI) / info.lux, src = mapSource(map, () => LAWN), points: BakeRequest['points'] = [];
  for (const o of map.objects) for (const l of src.object(o.id)!.result.lights ?? []) {
    if (l.bake === false || l.range <= 0 || l.intensity <= 0 || l.type !== 'point') continue;
    const p = new THREE.Vector3(...l.pos).applyMatrix4(src.object(o.id)!.matrix), c = new THREE.Color(l.color).multiplyScalar(l.intensity * lamp); points.push({ pos: p.toArray(), color: [c.r, c.g, c.b], range: l.realtime ? -l.range : l.range });
  }
  const request: BakeRequest = { min: lo, cell, dims, rays: RAYS, bounces: BOUNCES, sunDir: sun.toArray(), sunColor: info.sun.color.map((c) => c * info.sun.intensity * (map.env.sun_intensity ?? 1)) as Vec3, skySh: rotateSh(info.sh, turn, map.env.ambient_intensity ?? 1), points };
  const n = 33; sim.setWorld({ meshes: mapMeshes(map), dynamics: [], heightfield: { heights: new Float32Array(n * n).fill(LAWN), materials: new Uint8Array(n * n).fill(MATERIAL_ID.grass), nx: n, nz: n, x0: -40, z0: -40, sx: 80, sz: 80 } });
  const part = Number(a3), parts = Number(a4), t0 = Date.now(); console.log('grid', dims.join('x'), 'lamps', points.length);
  for (let k = part; k < dims[2]; k += parts) {
    const file = `${dir}/z_${k}.f32`; if (existsSync(file)) continue;
    writeFileSync(file, Buffer.from(sim.bake(request, k * layer, layer).slice().buffer)); console.log(k, '/', dims[2], ((Date.now() - t0) / 1e3).toFixed(0), 's');
  }
}

if (what === 'pack') {
  const data = new Float32Array(layer * dims[2] * 12); let have = 0;
  for (const f of readdirSync(dir)) if (/^z_\d+\.f32$/.test(f)) { const b = readFileSync(`${dir}/${f}`); data.set(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), Number(f.slice(2, -4)) * layer * 12); have++; }
  if (have !== dims[2]) throw new Error(`${have} of ${dims[2]} layers are baked`);
  // The eye opens inside of a house, one exposure for garden and rooms does not: what the rooms get is lifted, less where it is bright already
  const gain = Number(a4 ?? 1), out = sim.fixInvalid(dims, data).slice(), lum = (q: number): number => 0.2126 * out[q * 12]! + 0.7152 * out[q * 12 + 4]! + 0.0722 * out[q * 12 + 8]!, all: number[] = [];
  for (let q = 0; q < layer * dims[2]; q++) {
    const x = lo[0] + (q % dims[0]) * cell[0], z = lo[2] + Math.floor(q / layer) * cell[2], l = lum(q); if (Math.abs(x) > 6.6 || Math.abs(z) > 4.6) continue;
    all.push(l); const m = 1 + (gain - 1) / (1 + l / 0.6); for (let s = 0; s < 12; s++) out[q * 12 + s]! *= m;
  }
  all.sort((a, b) => a - b); const text = packProbes(lo, hi, dims, out, probeStamp(map)); writeFileSync(a3, text);
  console.log('grid', dims.join('x'), 'light', [0.05, 0.25, 0.5, 0.75, 0.95].map((k) => all[Math.floor(k * all.length)]!.toFixed(3)).join(' '), 'text', (text.length / 1e6).toFixed(2), 'MB');
}
