// Bounce light of the canyon, baked finer than a browser could while loading. Three steps, all from the project folder:
//   node light.mjs bake <tmp dir> <part> <parts>   dense probes (3 m) in canyon, slot and caves, and the plain grid of the map around them
//   node light.mjs pack <tmp dir> data/light.txt   fits the grid to what the surfaces around every probe need
//   node light.mjs stamp data/light.txt            after a change of the map that does not matter for the light
// It imports the map itself, so bundle it with: esbuild --bundle --platform=node --format=esm --packages=external --loader:.txt=text --loader:.webp=empty
// --define:import.meta.glob=globalThis.__glob "--banner:js=globalThis.__glob=()=>({});"
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'fflate';
import * as THREE from 'three';
import type { BakeRequest, CollisionMesh } from '../../../sim/api';
import type { PrefabDef, Vec3 } from '../../../core/types';
import { rotateSh } from '../../../render/sky';
import { MATERIAL_ID } from '../../../sim/gen';
import { toHalf } from '../../../sim/tools';
import { instantiate } from '../../../sim/wasm';
import { packProbes, probeStamp, unpackProbes } from '../../../world/baked';
import { registerPrefabs } from '../../../world/prefabs/registry';
import * as rocks from '../../../world/vegetation/rocks';
import { mapMeshes, mapSource } from '../../../../tests/training.map';
import map from '../../red-canyon';
import { fromText } from '../codec';
import { DRIFT, HALL, NEEDLE, SLOT_LINE, SPAWN } from '../layout';
import { ground, open, rock } from './field';

const [what, dir, a3, a4] = process.argv.slice(2) as [string, string, string, string];
const lo = map.probe!.min, hi = map.probe!.max, CELL = map.probe!.cell!, grid = (cell: number): Vec3 => [0, 1, 2].map((k) => Math.ceil((hi[k]! - lo[k]!) / cell - 1e-6) + 1) as Vec3;
const step = (d: Vec3): Vec3 => d.map((n, k) => (hi[k]! - lo[k]!) / (n - 1)) as Vec3;
const wide = grid(CELL), fine = grid(3), wideStep = step(wide), fineStep = step(fine);
/** Columns with dense probes: whatever is hollow, with a margin on the rim. */
const inside = (x: number, z: number): boolean => open(x, z).all < 10;

if (what === 'bake') {
  for (const v of Object.values(rocks)) if (Array.isArray(v) && (v[0] as PrefabDef | undefined)?.build) registerPrefabs(v as PrefabDef[]);
  const raw = inflateSync(fromText(map.terrain!.sculpt!)), cm = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)), n = 1025, heights = Float32Array.from(cm, (v) => v / 100);
  const height = (x: number, z: number): number => heights[Math.max(0, Math.min(n - 1, Math.round(z + 512))) * n + Math.max(0, Math.min(n - 1, Math.round(x + 512)))]!;
  const src = mapSource(map, height), placed = map.objects.map((o) => (o.snap ? { ...o, snap: false, pos: [o.pos[0], o.pos[1] + height(o.pos[0], o.pos[2]), o.pos[2]] as Vec3 } : o));
  const skip = (p: string): boolean => /^(canyon_horizon|car|van|caravan|gate_|pilot_tent|gear_table|race_gen|wind_sock|pad_)/.test(p), meshes: CollisionMesh[] = [];
  // The stone throws back more and redder light than the general rock of the simulator: half red, half sand
  for (const m of mapMeshes({ ...map, objects: placed }, skip)) {
    if (m.material !== MATERIAL_ID.rock || m.indices.length < 3000) { meshes.push(m); continue; }
    const t = m.indices.length / 3, half = [new Uint32Array(Math.ceil(t / 2) * 3), new Uint32Array(Math.floor(t / 2) * 3)] as const;
    for (let i = 0; i < t; i++) half[(i & 1) as 0 | 1].set(m.indices.subarray(i * 3, i * 3 + 3), (i >> 1) * 3);
    meshes.push({ ...m, indices: half[0], material: MATERIAL_ID.foam }, { ...m, indices: half[1], material: MATERIAL_ID.sand });
  }
  const info = (JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')) as { skies: Record<string, { sun: { dir: Vec3; color: Vec3; intensity: number }; sh: number[][]; lux: number }> }).skies[map.env.sky]!, turn = THREE.MathUtils.degToRad(map.env.sky_rotation ?? 0);
  const sun = new THREE.Vector3(...info.sun.dir).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), turn), lamp = (90 * Math.PI) / info.lux, points: BakeRequest['points'] = [];
  for (const o of map.objects) for (const l of /^canyon_(mine|huts)/.test(o.prefab) ? src.object(o.id)!.result.lights ?? [] : []) {
    const p = new THREE.Vector3(...l.pos).applyMatrix4(src.object(o.id)!.matrix), c = new THREE.Color(l.color).multiplyScalar(l.intensity * lamp); points.push({ pos: p.toArray(), color: [c.r, c.g, c.b], range: l.realtime ? -l.range : l.range });
  }
  const base = { bounces: 6, sunDir: sun.toArray(), sunColor: info.sun.color.map((c) => c * info.sun.intensity * (map.env.sun_intensity ?? 1)) as Vec3, skySh: rotateSh(info.sh, turn, map.env.ambient_intensity ?? 1), points, min: lo };
  const sim = await instantiate(await WebAssembly.compile(readFileSync('public/airmode_sim.wasm')));
  sim.setWorld({ meshes, dynamics: [], heightfield: { heights, materials: new Uint8Array(n * n).fill(MATERIAL_ID.sand), nx: n, nz: n, x0: -512, z0: -512, sx: 1024, sz: 1024 } });
  console.log('meshes', meshes.length, 'lamps', points.length, 'grids', wide.join('x'), fine.join('x'));
  const part = Number(a3), parts = Number(a4), t0 = Date.now(); let rays = 0;
  for (const [name, dims, cell, count] of [['fine', fine, fineStep, 128], ['wide', wide, wideStep, 192]] as const) for (let k = part; k < dims[2]; k += parts) {
    const file = `${dir}/${name}_${k}.f32`; if (existsSync(file)) continue;
    const [nx, ny] = dims, out = new Float32Array(nx * ny * 12).fill(-1), z = lo[2] + k * cell[2], use = Array.from({ length: nx }, (_, i) => name === 'wide' || inside(lo[0] + i * cell[0], z));
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (!use[i]) continue; let e = i; while (e < nx && use[e]) e++;
      out.set(sim.bake({ ...base, cell, dims, rays: count }, k * nx * ny + j * nx + i, e - i), (j * nx + i) * 12); rays += (e - i) * count; i = e;
    }
    writeFileSync(file, Buffer.from(out.buffer)); if (k % 12 === part) console.log(name, k, '/', dims[2], 'rays', (rays / 1e6).toFixed(1), 'M', ((Date.now() - t0) / 1e3).toFixed(0), 's');
  }
}

if (what === 'pack') {
  const read = (name: string, dims: Vec3): Float32Array => { const v = new Float32Array(dims[0] * dims[1] * dims[2] * 12).fill(-1); for (const f of readdirSync(dir)) if (f.startsWith(name)) { const b = readFileSync(`${dir}/${f}`); v.set(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), Number(f.split(/[_.]/)[1]) * dims[0] * dims[1] * 12); } return v; };
  const F = read('fine', fine), W = read('wide', wide), n = wide[0] * wide[1] * wide[2], out = new Float32Array(n * 12), sum = new Float32Array(n);
  // Every dense probe in the open gives its light to the eight grid points around it
  for (let k = 0, q = 0; k < fine[2]; k++) for (let j = 0; j < fine[1]; j++) for (let i = 0; i < fine[0]; i++, q++) {
    if (F[q * 12]! < 0) continue;
    const g = [i, j, k].map((v, c) => (v * fineStep[c]!) / wideStep[c]!) as Vec3, f = g.map(Math.floor) as Vec3;
    for (let c = 0; c < 8; c++) {
      const p = [f[0] + (c & 1), f[1] + ((c >> 1) & 1), f[2] + (c >> 2)] as Vec3; if (p.some((v, s) => v >= wide[s]!)) continue;
      const w = (1 - Math.abs(g[0] - p[0])) * (1 - Math.abs(g[1] - p[1])) * (1 - Math.abs(g[2] - p[2])), at = (p[2] * wide[1] + p[1]) * wide[0] + p[0];
      if (w <= 0.02) continue; sum[at]! += w; for (let s = 0; s < 12; s++) out[at * 12 + s]! += w * F[q * 12 + s]!;
    }
  }
  let dense = 0, plain = 0; const known = new Uint8Array(n);
  for (let q = 0; q < n; q++) {
    if (sum[q]! > 0.12) { for (let s = 0; s < 12; s++) out[q * 12 + s]! /= sum[q]!; known[q] = 1; dense++; }
    else if (W[q * 12]! >= 0) { for (let s = 0; s < 12; s++) out[q * 12 + s] = W[q * 12 + s]!; known[q] = 1; plain++; }
  }
  // Open air over the mesa looks the same everywhere: rows of the plain grid that were not baked take the mean of their height
  const mean = Array.from({ length: wide[1] }, () => new Float32Array(13));
  for (let q = 0; q < n; q++) if (W[q * 12]! >= 0) { const m = mean[Math.floor(q / wide[0]) % wide[1]]!; m[12]!++; for (let s = 0; s < 12; s++) m[s]! += W[q * 12 + s]!; }
  for (let q = 0; q < n; q++) {
    if (known[q]) continue; const i = q % wide[0], j = Math.floor(q / wide[0]) % wide[1], x = lo[0] + i * wideStep[0], y = lo[1] + j * wideStep[1], z = lo[2] + Math.floor(q / wide[0] / wide[1]) * wideStep[2], m = mean[j]!;
    if (y < 38 || !m[12] || y < ground(x, z) || rock(x, y, z) > 0) continue; for (let s = 0; s < 12; s++) out[q * 12 + s] = m[s]! / m[12]; known[q] = 1; plain++;
  }
  // The rest is deep in the stone: it takes over from its neighbours, first from those at the same height
  for (let round = 0, left = n - dense - plain; left && round < 200; round++) {
    const next: number[] = [];
    for (let q = 0; q < n; q++) {
      if (known[q]) continue; const i = q % wide[0], j = Math.floor(q / wide[0]) % wide[1], k = Math.floor(q / wide[0] / wide[1]), t = new Float32Array(12); let w = 0;
      for (const [a, b, c, u] of [[1, 0, 0, 4], [-1, 0, 0, 4], [0, 0, 1, 4], [0, 0, -1, 4], [0, -1, 0, 1], [0, 1, 0, 0.2]] as const) { const x = i + a, y = j + b, z = k + c, r = (z * wide[1] + y) * wide[0] + x; if (x < 0 || y < 0 || z < 0 || x >= wide[0] || y >= wide[1] || z >= wide[2] || known[r] !== 1) continue; w += u; for (let s = 0; s < 12; s++) t[s]! += u * out[r * 12 + s]!; }
      if (w) { for (let s = 0; s < 12; s++) out[q * 12 + s] = t[s]! / w; known[q] = 2; next.push(q); }
    }
    for (const q of next) known[q] = 1; left -= next.length;
  }
  // The eye opens in a dark place, the camera less so: lift the deepest shade and keep its colour, like a film with a soft toe. More in the slot, where
  // photographs always show the glow of the walls, less in the drift with its lamps.
  const LIFT = Number(a4 ?? 0.046), lum = (q: number, k: number): number => 0.2126 * out[q * 12 + k]! + 0.7152 * out[q * 12 + 4 + k]! + 0.0722 * out[q * 12 + 8 + k]!, GLOW = [1.75, 0.82, 0.5];
  const nearDrift = (x: number, y: number, z: number): boolean => { const dx = DRIFT.b[0] - DRIFT.a[0], dz = DRIFT.b[2] - DRIFT.a[2], t = ((x - DRIFT.a[0]) * dx + (z - DRIFT.a[2]) * dz) / (dx * dx + dz * dz); return y < 12 && t > 0.06 && t < 0.86 && Math.hypot(x - DRIFT.a[0] - t * dx, z - DRIFT.a[2] - t * dz) < 7; };
  const show = (name: string, p: readonly number[]): void => { const i = p.map((v, c) => Math.round((v - lo[c]!) / wideStep[c]!)) as Vec3, q = (i[2] * wide[1] + i[1]) * wide[0] + i[0]; console.log(name.padEnd(12), [0, 4, 8].map((k) => out[q * 12 + k]!.toFixed(3)).join(' ')); };
  const places = (): void => { SLOT_LINE.forEach((p, i) => { if (i % 3 === 0) show(`slot ${i}`, p); }); show('hall', [HALL.x, 8, HALL.z]); show('drift', [(DRIFT.a[0] + DRIFT.b[0]) / 2, 6, (DRIFT.a[2] + DRIFT.b[2]) / 2]); show('basin', [0, 6, 40]); show('needle', [NEEDLE.x + 20, 30, NEEDLE.z]); show('spawn', [SPAWN[0], 4, SPAWN[2]]); show('mesa', [120, 46, -90]); show('trestle', [60, 8, -176]); };
  places();
  for (let q = 0; q < n; q++) {
    const x = lo[0] + (q % wide[0]) * wideStep[0], y = lo[1] + (Math.floor(q / wide[0]) % wide[1]) * wideStep[1], z = lo[2] + Math.floor(q / wide[0] / wide[1]) * wideStep[2], o = open(x, z);
    const lift = nearDrift(x, y, z) ? LIFT * 0.6 : o.slot < 8 && o.main > 0 ? LIFT * 1.25 : Math.hypot(x - HALL.x, z - HALL.z) < HALL.r + 8 ? LIFT * 0.6 : LIFT;
    const l = lum(q, 0), want = l + lift * Math.exp(-l / (1.4 * lift)), m = Math.min(want / Math.max(l, 1e-6), 7), warm = Math.min(1, (m - 1) * 0.4), rest = Math.max(0, want - l * m);
    for (let c = 0; c < 3; c++) { for (let k = 0; k < 4; k++) out[q * 12 + c * 4 + k]! *= m * (1 + warm * [0.12, -0.02, -0.18][c]!); out[q * 12 + c * 4]! += rest * GLOW[c]!; }
  }
  console.log('after the lift'); places();
  const text = packProbes(lo, hi, wide, out, probeStamp(map)); writeFileSync(a3, text);
  console.log('grid', wide.join('x'), n, 'dense', dense, 'plain', plain, 'text', (text.length / 1e6).toFixed(2), 'MB');
}

if (what === 'stamp') {
  // only the header changes
  const was = unpackProbes(readFileSync(dir, 'utf8'), (v) => v); void was; void toHalf;
  const b = inflateSync(fromText(readFileSync(dir, 'utf8'))), hl = new DataView(b.buffer, b.byteOffset).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + hl))) as { stamp: string };
  console.log(h.stamp, '->', probeStamp(map)); h.stamp = probeStamp(map);
  const { deflateSync } = await import('fflate'), { toText } = await import('../codec'), H = new TextEncoder().encode(JSON.stringify(h)), o = new Uint8Array(4 + H.length + b.length - 4 - hl);
  new DataView(o.buffer).setUint32(0, H.length, true); o.set(H, 4); o.set(b.subarray(4 + hl), 4 + H.length); writeFileSync(dir, toText(deflateSync(o, { level: 9 })));
}
