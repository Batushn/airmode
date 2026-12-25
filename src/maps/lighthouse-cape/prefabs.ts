// Sea stacks, arches and natural bridges: a solid described by its distance field, meshed at three resolutions and broken up like the other rocks of the library.
import * as THREE from 'three';
import type { L10n, ParamSpec, PrefabDef, PrefabPart } from '../../core/types';
import { registerPrefabs } from '../../world/prefabs/registry';
import { capped, toned } from '../../world/vegetation/cap';
import { Rng, clamp, lerp, noise3, smooth } from '../../world/vegetation/rand';
import { StoneMesh, facets } from '../../world/vegetation/rockform';

type P3 = [number, number, number];
/** The cliffs of the terrain get this colour from their layer; the photograph is brought to the same mean here. */
export const ROCK = '#8f7f6b';
const AVG = [0.2334, 0.1462, 0.0843];
const L = (en: string, tr: string): L10n => ({ en, tr });
const num = (key: string, en: string, tr: string, def: number, min: number, max: number, step = 0.5): ParamSpec => ({ key, label: L(en, tr), type: 'number', default: def, min, max, step });

/** Surface nets: one vertex per cell that the surface crosses. */
function net(f: (x: number, y: number, z: number) => number, lo: P3, hi: P3, cell: number): { pos: P3[]; quads: [number, number, number, number][] } {
  const n = lo.map((v, i) => Math.ceil((hi[i]! - v) / cell) + 1) as P3, [nx, ny, nz] = n, v = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), at = (i: number, j: number, k: number): number => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[at(i, j, k)] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const pos: P3[] = [], quads: [number, number, number, number][] = [];
  for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    let sx = 0, sy = 0, sz = 0, c = 0;
    const edge = (a: P3, b: P3): void => { const p = v[at(i + a[0], j + a[1], k + a[2])]!, q = v[at(i + b[0], j + b[1], k + b[2])]!; if (p < 0 === q < 0) return; const t = p / (p - q); sx += lerp(a[0], b[0], t); sy += lerp(a[1], b[1], t); sz += lerp(a[2], b[2], t); c++; };
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { edge([0, a, b], [1, a, b]); edge([a, 0, b], [a, 1, b]); edge([a, b, 0], [a, b, 1]); }
    if (!c) continue;
    id[at(i, j, k)] = pos.length; pos.push([lo[0] + (i + sx / c) * cell, lo[1] + (j + sy / c) * cell, lo[2] + (k + sz / c) * cell]);
  }
  for (let k = 1; k + 1 < nz; k++) for (let j = 1; j + 1 < ny; j++) for (let i = 1; i + 1 < nx; i++) {
    const p = v[at(i, j, k)]! < 0, face = (o: number, a: number, b: number, c: number, d: number): void => { if (p === v[o]! < 0) return; quads.push(p ? [id[a]!, id[b]!, id[c]!, id[d]!] : [id[d]!, id[c]!, id[b]!, id[a]!]); };
    face(at(i + 1, j, k), at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k));
    face(at(i, j + 1, k), at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1));
    face(at(i, j, k + 1), at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k));
  }
  return { pos, quads };
}

const seaStack: PrefabDef = {
  id: 'sea_stack', name: L('Sea stack', 'Deniz kayası'), category: 'rock', tags: ['coast', 'landmark', 'gap'],
  params: [num('width', 'Width (m)', 'Genişlik (m)', 14, 4, 80), num('thick', 'Thickness (m)', 'Kalınlık (m)', 10, 3, 40), num('height', 'Height (m)', 'Yükseklik (m)', 26, 4, 80), num('hole_w', 'Hole width (m)', 'Delik genişliği (m)', 0, 0, 50), num('hole_h', 'Hole height (m)', 'Delik yüksekliği (m)', 0, 0, 40), num('hole_y', 'Hole above water (m)', 'Deliğin sudan yüksekliği (m)', 4, -10, 40), num('taper', 'Taper', 'İncelme', 0.3, 0, 0.7, 0.05), num('seed', 'Seed', 'Tohum', 1, 1, 99, 1)],
  needs: () => ({ textures: ['rock_face_03'] }),
  build(ctx, p) {
    const W = Number(p.width ?? 14), T = Number(p.thick ?? 10), H = Number(p.height ?? 26), hw = Number(p.hole_w ?? 0), hh = Number(p.hole_h ?? 0), hy = Number(p.hole_y ?? 4), taper = Number(p.taper ?? 0.3), rng = new Rng(Number(p.seed ?? 1) * 577 + 9), seed = 1 + rng.int(9999);
    const waist = rng.range(0.3, 0.6), tilt = rng.spread(0.16), leanX = rng.spread(0.05), leanZ = rng.spread(0.04), grain = clamp(Math.min(W, T) * 0.24, 1.4, 3.4), deep = 7;
    const solid = (x0: number, y: number, z0: number): number => {
      const u = clamp(y / H, 0, 1), x = x0 - leanX * Math.max(0, y), z = z0 - leanZ * Math.max(0, y);
      // Broad foot, a notch where the waves work, slimmer towards the top
      const k = 1 + 0.16 * Math.exp(-Math.max(0, y + 1) / 4) - 0.05 * Math.exp(-(((y - 2.2) / 1.6) ** 2)) - 0.08 * Math.exp(-(((u - waist) / 0.16) ** 2)) - taper * u ** 1.6;
      const rx = (W / 2) * k, rz = (T / 2) * k, q = (Math.abs(x / rx) ** 2.7 + Math.abs(z / rz) ** 2.7) ** (1 / 2.7), wide = Math.min(rx, rz);
      let d = (q - 1) * wide + 2 * (noise3(x / 9 + 5, y / 13, z / 9, seed) - 0.5) * wide * 0.27;
      const crown = H + tilt * x0 + 2 * (noise3(x / 7, 3, z / 7, seed + 3) - 0.5) * Math.min(5, H * 0.13) - 0.09 * (x * x) / W;
      d = Math.max(d, (y - crown) * 0.85);
      if (hw > 0) {
        // Upright oval that is open at the foot when it reaches the water
        const cy = hy + hh / 2, bend = 2 * (noise3(3, y / 6, z / 9, seed + 7) - 0.5) * 1.3, e = Math.hypot((x0 - bend) / (hw / 2), Math.max(0, y - cy) / (hh / 2) + Math.min(0, y - cy) / (hh * (hy < 3 ? 1.6 : 0.5))), hole = (1 - e) * Math.min(hw, hh) * 0.5;
        d = Math.max(d, hole);
      }
      return d;
    };
    const probe = { v: 0, edge: 1 }, make = (cell: number, slim = 0): StoneMesh => {
      const m = new StoneMesh(), { pos, quads } = net(slim ? (x, y, z) => solid(x, y, z) + slim : solid, [-W * 0.75, -deep, -T * 0.85], [W * 0.75, H + 7, T * 0.85], cell);
      for (const [x, y, z] of pos) {
        const e = 0.4, g: P3 = [solid(x + e, y, z) - solid(x - e, y, z), solid(x, y + e, z) - solid(x, y - e, z), solid(x, y, z + e) - solid(x, y, z - e)], l = Math.hypot(...g) || 1, k = 1 / grain;
        facets([x * k + 11, y * k * 0.8 + 11, z * k + 11], seed, probe);
        let v = probe.v * 0.36, crack = 1 - probe.edge;
        facets([x * k * 2.7 + 5, y * k * 2.3 + 5, z * k * 2.7 + 5], seed + 30, probe);
        v += probe.v * 0.13; crack = Math.max(crack, (1 - probe.edge) * 0.4);
        // Same layers as in the cliffs behind
        v += (noise3(0.5, y * 0.46 + noise3(x * 0.1, y * 0.1, z * 0.1, seed) * 1.5, 0.5, 9) - 0.5) * 1.15;
        const side = 1 - smooth(0.6, 0.95, g[1] / l), out = (v * grain * 0.6 - crack * grain * 0.05) * (0.25 + 0.75 * side);
        m.vertex([x + (g[0] / l) * out, y + (g[1] / l) * out, z + (g[2] / l) * out], 0.85 * Math.exp(-Math.max(0, y - 0.6) / 1.5) + crack * 0.32 + (g[1] / l < -0.3 ? 0.2 : 0), smooth(0.08, 0.3, v) * 0.4 * (1 - crack));
      }
      for (const [a, b, c, d] of quads) { m.tri(a, b, c, -deep + 1.5); m.tri(a, c, d, -deep + 1.5); }
      return m;
    };
    const c = new THREE.Color(ROCK), material = capped(toned(ctx.material('rock_face_03', { variation: 0.5, scale: 5 }), [c.r / AVG[0]!, c.g / AVG[1]!, c.b / AVG[2]!]), 'moss');
    const fine = clamp(Math.min(W, T) / 13, 0.55, 1), reach = Math.max(W, H), parts: PrefabPart[] = [], bounds = new THREE.Box3(), range: [number, number][] = [[0, 30 + reach], [30 + reach, 110 + reach * 3], [110 + reach * 3, Infinity]], meshes = [fine, fine * 1.9, fine * 3.6].map((c) => make(c)), caster = make(fine * 2.4, 1.1).geometry();
    meshes.forEach((m, i) => { const geometry = m.geometry(); if (geometry.boundingBox) bounds.union(geometry.boundingBox); parts.push({ geometry, caster, material, castShadow: true, receiveShadow: true, range: range[i]! }); });
    return { parts, colliders: [{ shape: 'mesh', geometry: meshes[1]!.collider(), material: 'rock' }], bounds, openings: hw > 0 ? [{ pos: [0, Math.max(1.5, hy) + (hh - Math.max(0, 1.5 - hy)) * 0.5, 0], size: [hw * 0.74, hh * 0.72] }] : [] };
  },
};
export const CAPE: PrefabDef[] = [seaStack];
registerPrefabs(CAPE);
