// The monuments of Cascais: the Santa Marta lighthouse and its fort, the Casa de Santa Maria, the Castro Guimarães palace with its tower in the cove,
// the walls of the Cidadela, and the spray of the Boca do Inferno. Dimensions and sources: plan.ts.
import * as THREE from 'three';
import type { PrefabContext } from '../../core/types';
import { custom } from '../../world/prefabs/race/print';
import { num, type Build, type P2, type P3, type Surf } from '../../world/prefabs/urban/lib/build';
import { def, pNum, pSeed } from '../../world/prefabs/urban/lib/def';
import { extend, swap } from '../../world/vegetation/foliage';
import { noise3 } from '../../world/vegetation/rand';
import { CIT_Y, CITADEL, FORT, FORT_Y, PALACE, PALACE_Y, QUAY_Y, TOWER } from './plan';
import { bright, hipRoof, house, kit } from './town';

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Sheared box: the middle moves from (x0, z0) at y0 to (x1, z1) at y1. Sides and top. */
function prism(b: Build, s: Surf, x0: number, z0: number, x1: number, z1: number, hx: number, hz: number, y0: number, y1: number): void {
  const c = (x: number, z: number, y: number, sx: number, sz: number): P3 => [x + sx * hx, y, z + sz * hz], p = (sx: number, sz: number): [P3, P3] => [c(x0, z0, y0, sx, sz), c(x1, z1, y1, sx, sz)];
  const [a0, a1] = p(-1, -1), [b0, b1] = p(1, -1), [c0, c1] = p(1, 1), [d0, d1] = p(-1, 1);
  b.quad(s, b0, a0, a1, b1); b.quad(s, c0, b0, b1, c1); b.quad(s, d0, c0, c1, d1); b.quad(s, a0, d0, d1, a1); b.quad(s, a1, d1, c1, b1);
}
/** Square band of a tapered tower: half width h0 at y0, h1 at y1, sides only. */
function band(b: Build, s: Surf, y0: number, y1: number, h0: number, h1: number): void {
  for (let i = 0; i < 4; i++) b.at([0, 0, 0], () => b.quad(s, [-h0, y0, h0], [h0, y0, h0], [h1, y1, h1], [-h1, y1, h1]), [0, i * 90, 0]);
}
/** Railing around a square platform of half width h. */
function railing(b: Build, s: Surf, h: number, y: number, tall = 1.05): void {
  b.ghost(() => {
    for (let i = 0; i < 4; i++) b.at([0, 0, 0], () => {
      b.box(s, [2 * h, 0.05, 0.05], [0, y + tall, h]); b.box(s, [2 * h, 0.03, 0.03], [0, y + tall * 0.5, h]);
      const n = Math.max(2, Math.round((2 * h) / 0.95)); for (let k = 0; k < n; k++) b.box(s, [0.04, tall, 0.04], [-h + (k * 2 * h) / n, y + tall / 2, h]);
    }, [0, i * 90, 0]);
  });
  b.cbox('metal', [2 * h, tall, 0.1], [0, y + tall / 2, h]); b.cbox('metal', [2 * h, tall, 0.1], [0, y + tall / 2, -h]); b.cbox('metal', [0.1, tall, 2 * h], [h, y + tall / 2, 0]); b.cbox('metal', [0.1, tall, 2 * h], [-h, y + tall / 2, 0]);
}
/** Window with a round head: dark glass set back, a stone surround standing out. Front looks along +Z at z = 0. */
function arched(b: Build, stone: Surf, glass: Surf, w: number, h: number, pos: P3, rot: P3 = [0, 0, 0], frame = 0.16): void {
  const arch = (W: number, H: number): P2[] => { const o: P2[] = [[-W / 2, 0], [W / 2, 0]]; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; o.push([(Math.cos(a) * W) / 2, H - W / 2 + (Math.sin(a) * W) / 2]); } return o; };
  // The face of the wall is solid: the glass sits just in front of it and a deep surround makes the reveal
  b.at(pos, () => {
    b.extrude(glass, arch(w, h), 0.02, [0, 0, 0.012]);
    b.shadow(false, () => b.extrude(stone, arch(w + 2 * frame, h + frame), 0.24, [0, -frame * 0.5, 0.1], { holes: [arch(w, h).map(([x, y]) => [x, y + frame * 0.5] as P2)] }));
    b.box(stone, [w + 2 * frame + 0.1, 0.1, 0.3], [0, -frame * 0.5 - 0.05, 0.12]);
  }, rot);
}

/** A broken block of stone: a cube of 2 x 2 facets a side, the corners pulled in and every lattice point pushed about, so that it has flat faces
 *  and blunt edges like quarried armour stone or a rock fallen from the cliff. Centre c, full size sz, Euler rotation rot. 48 triangles, 12 when coarse. */
export function stone(b: Build, s: Surf, c: P3, sz: P3, rot: P3, rng: () => number, tone = 1, coarse = false): void {
  const V = new Map<string, P3>(), J = 0.16;
  const at = (i: number, j: number, k: number): P3 => {
    const key = `${i},${j},${k}`; let p = V.get(key);
    if (!p) {
      const l = Math.hypot(i, j, k), r = 0.62 + 0.38 / l + (l > 1.5 ? -0.1 : 0);
      p = [(i * r + (rng() - 0.5) * J) * sz[0] / 2, (j * r + (rng() - 0.5) * J) * sz[1] / 2, (k * r + (rng() - 0.5) * J) * sz[2] / 2]; V.set(key, p);
    }
    return p;
  };
  // Each face: normal axis a with sign g, tangents t1 x t2 = normal, quads counter-clockwise seen from outside
  const F: [number, number, number, number][] = [[0, 1, 1, 2], [0, -1, 2, 1], [1, 1, 2, 0], [1, -1, 0, 2], [2, 1, 0, 1], [2, -1, 1, 0]];
  b.at(c, () => {
    // coarse: one facet a side from the eight corners, 12 triangles
    const k = coarse ? 2 : 1, us = coarse ? [-1] : [-1, 0];
    for (const [a, g, t1, t2] of F) for (const u of us) for (const v of us) {
      const pt = (du: number, dv: number): P3 => { const q = [0, 0, 0]; q[a] = g; q[t1] = u + du * k; q[t2] = v + dv * k; return at(q[0]!, q[1]!, q[2]!); };
      b.quad(s, pt(0, 0), pt(1, 0), pt(1, 1), pt(0, 1), { tone });
    }
  }, rot);
}

// ───────── Farol de Santa Marta

/** Height of the bands on the tower: white, blue, white, blue, white. */
const BANDS = [0.8, 4.6, 7.4, 10.0, 12.8, 15.2];
const half = (y: number): number => lerp(3.1, 2.7, (y - 0.8) / 14.4);
function farol(b: Build): void {
  // Glazed tiles: seen from the air they read as smooth glossy colour, the tile texture only gave stripes and a pink cast
  const white = b.pal('#eef2f5', 0.28), blue = b.pal('#1f4ea6', 0.3);
  const stone = b.tex('concrete_wall_001', { tint: '#b9b3a5', scale: 1.4 }), plaster = b.tex('white_plaster_02', { tint: '#f3f1ea', scale: 2.5 }), red = b.pal('#b3231f', 0.35, 0.2), iron = b.pal('#e9e9e4', 0.4, 0.4), glass = b.pal('#1d2a2e', 0.05, 0.6), dark = b.pal('#1a1c1e', 0.8);
  b.grime = (_x, y) => 0.86 + 0.14 * Math.min(1, Math.max(0, y / 3));
  b.box(stone, [6.9, 0.8, 6.9], [0, 0.4, 0], { bevel: 0.03, c: 'concrete' });
  for (let i = 0; i + 1 < BANDS.length; i++) band(b, i % 2 ? blue : white, BANDS[i]!, BANDS[i + 1]!, half(BANDS[i]!), half(BANDS[i + 1]!));
  // The stone of the base, the quoins and the gallery: salt and grime at the foot, dark runs under the gallery
  b.wear = (_x, y) => [0.15 + 0.5 * Math.exp(-(y - 0.8) / 0.8) + 0.3 * Math.exp(-Math.abs(y - 14.8) / 0.5), 0];
  // Stone quoins at the corners and a strip down the middle of every face
  for (let i = 0; i < 4; i++) b.at([0, 0, 0], () => {
    for (const sx of [-1, 1]) prism(b, stone, sx * (half(0.8) - 0.18), half(0.8) - 0.18, sx * (half(15.2) - 0.18), half(15.2) - 0.18, 0.23, 0.23, 0.8, 15.2);
    prism(b, stone, 0, half(0.8) - 0.1, 0, half(15.2) - 0.1, 0.17, 0.13, 0.8, 15.2);
    // Small windows, one in the lower part of each band, set into a stone frame
    for (const y of [2.6, 8.2, 13.6]) { const z = half(y) + 0.005; b.at([-1.1, y, z], () => { b.shadow(false, () => b.frame(stone, 0.62, 0.95, 0.1, 0.05, [0, 0, 0], { outer: true, bottom: 0.1 })); b.quad(dark, [-0.21, -0.37, -0.02], [0.21, -0.37, -0.02], [0.21, 0.37, -0.02], [-0.21, 0.37, -0.02]); }, [0, 0, 0]); }
    // Corbels under the gallery
    for (const x of [-2.2, -0.75, 0.75, 2.2]) b.box(stone, [0.34, 0.5, 0.7], [x, 14.95, half(15.2) + 0.25], { bevel: 0.04 });
  }, [0, i * 90, 0]);
  b.cbox('concrete', [5.8, 14.4, 5.8], [0, 8, 0]);
  // Gallery, watch room, second gallery, lantern
  b.box(stone, [7.4, 0.3, 7.4], [0, 15.35, 0], { bevel: 0.04, c: 'concrete' });
  railing(b, iron, 3.6, 15.5);
  b.box(plaster, [4.3, 2.7, 4.3], [0, 16.85, 0], { c: 'concrete' });
  for (let i = 0; i < 4; i++) b.at([0, 0, 0], () => { b.box(stone, [0.3, 2.7, 0.3], [2.05, 16.85, 2.05]); b.shadow(false, () => b.frame(stone, 0.75, 1.15, 0.1, 0.04, [0, 16.95, 2.15], { outer: true, bottom: 0.1 })); b.quad(glass, [-0.27, 16.42, 2.16], [0.27, 16.42, 2.16], [0.27, 17.48, 2.16], [-0.27, 17.48, 2.16]); }, [0, i * 90, 0]);
  b.box(stone, [5.0, 0.26, 5.0], [0, 18.33, 0], { bevel: 0.03, c: 'concrete' });
  railing(b, iron, 2.42, 18.46, 0.95);
  b.cyl(red, 1.02, 0.55, [0, 18.74, 0], { seg: 16, c: 'metal' });
  b.cyl(glass, 0.96, 1.45, [0, 19.74, 0], { seg: 16, caps: 0 });
  b.ghost(() => { for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; b.box(red, [0.07, 1.45, 0.07], [Math.sin(a) * 0.98, 19.74, Math.cos(a) * 0.98]); } b.cyl(red, 1.0, 0.08, [0, 20.25, 0], { seg: 16, caps: 0 }); });
  b.ccyl('metal', 1.0, 1.5, [0, 19.74, 0]);
  b.lathe(red, [[1.12, 20.45], [1.1, 20.58], [0.98, 20.9], [0.7, 21.2], [0.32, 21.38], [0, 21.42]], [0, 0, 0], { seg: 16 });
  b.ccyl('metal', 1.0, 1.0, [0, 20.9, 0]);
  b.wear = undefined;
  b.ghost(() => { b.sphere(red, 0.16, [0, 21.6, 0], { seg: 10 }); b.cyl(b.pal('#2a2a2a', 0.5, 0.7), 0.025, 1.4, [0, 22.2, 0], { seg: 5 }); b.box(b.pal('#2a2a2a', 0.5, 0.7), [0.7, 0.025, 0.025], [0, 22.3, 0]); b.box(b.pal('#2a2a2a', 0.5, 0.7), [0.025, 0.025, 0.7], [0, 22.3, 0]); b.box(b.pal('#2a2a2a', 0.5, 0.7), [0.55, 0.2, 0.012], [0.2, 22.62, 0]); });
  b.grime = undefined;
}

/** The battery walls of the fort around the tower, the quarters with the pyramid roof, the sentry boxes. Origin: the foot of the tower on the terrace.
 *  The walls are old lime wash over rubble: green and black at the foot where the spray reaches, runs of dirt under every embrasure and drain,
 *  patches where the wash has gone and salt has bloomed. A stone cordon under the parapet, dressed quoins on the salients. */
function fort(b: Build): void {
  const wash = bright(b, 'white_plaster_02', { tint: '#ece5d6', scale: 2.5, variation: 0.6 }, 1.12), stone = b.tex('concrete_wall_001', { tint: '#b9ae98', scale: 1.6, variation: 0.5 }), k = kit(b, { paint: 'white', trim: 'stone', tiles: 'none', lit: 0 });
  const low = -FORT_Y - 1.2, iron = b.pal('#2a2b2a', 0.5, 0.6), wood = b.pal('#5e4b3a', 0.85);
  const cx = FORT.reduce((s, p) => s + p[0], 0) / FORT.length, cz = FORT.reduce((s, p) => s + p[1], 0) / FORT.length;
  // Wear along the walls: arc length around the middle of the fort picks the runs of dirt and the patches of salt
  b.wear = (x, y, z) => {
    // noise3 is value noise, mostly between 0.3 and 0.7
    const a = Math.atan2(z - cz, x - cx) * 22, run = noise3(a / 0.7, 0.3, 0.5, 41), blot = noise3(a / 4, y / 2.5, 0.5, 42);
    // the ground outside the sea walls lies about 6 m below the terrace: the spray darkens the lowest 2 to 4 m above it
    const streak = Math.min(1, Math.max(0, (run - 0.45) / 0.15)) * 0.8 * (0.3 + 0.7 * Math.min(1, Math.max(0, (y - low) / (-low)))), damp = Math.min(1, Math.max(0, (-3.2 + 2.4 * (blot - 0.5) - y) / 1.6));
    return [Math.min(1, 0.2 + streak + damp + Math.max(0, blot - 0.58) * 2.5), Math.max(0, 0.36 - blot) * 2 * Math.min(1, Math.max(0, (y + 5) / 3))];
  };
  b.grime = (_x, y) => 0.84 + 0.16 * Math.min(1, Math.max(0, (y - low) / 4.5));
  for (let i = 0; i < FORT.length; i++) {
    const p = FORT[i]!, q = FORT[(i + 1) % FORT.length]!, dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz), yaw = (Math.atan2(-dz, dx) * 180) / Math.PI;
    let nx = dz / L, nz = -dx / L; if (nx * (p[0] - cx) + nz * (p[1] - cz) < 0) { nx = -nx; nz = -nz; }
    const land = i < 2, mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, out = Math.round(((Math.atan2(nx, nz) * 180) / Math.PI - yaw) / 180) * 180;
    b.at([mx, 0, mz], () => {
      // Local z points outwards: retaining wall with its face in facets that carry the weathering, a talus at the foot, the parapet with embrasures
      b.box(wash, [L + 1, -low, 1.2], [0, low / 2, -0.6], { c: 'concrete', skip: 'Z' });
      const W = L + 1, nu = Math.max(4, Math.ceil(W / 0.6)), nv = 14;
      b.grid(wash, nu, nv, (u, v) => [-W / 2 + u * W, low + (-low) * v ** 1.3, 0.004 * Math.sin(u * 40)]);
      if (!land) b.box(wash, [L + 2.2, 3.2, 2.4], [0, low + 1.6, -0.3], { c: 'concrete' });
      // Dressed quoins at both ends of the face, long and short blocks in turn
      for (const g of [-1, 1]) for (let y = low + 0.3, t = 0; y < -0.7; y += 0.52, t++) { const l = (t + (g > 0 ? 1 : 0)) % 2 ? 0.48 : 0.86; b.box(stone, [l, 0.46, 0.1], [g * (L / 2 - l / 2), y + 0.23, 0.035]); }
      // Cordon and the stone sill of the parapet
      b.tube(stone, [[-L / 2 - 0.55, -0.32, 0.06], [L / 2 + 0.55, -0.32, 0.06]], 0.15, { seg: 7 });
      b.box(stone, [L + 1.1, 0.16, 1.3], [0, 0.02, -0.6]);
      const n = land ? 0 : Math.floor(L / 4.4), gap = 0.75;
      if (!n) b.box(wash, [L + 1, 1.1, 0.8], [0, 0.55, -0.4], { c: 'concrete' });
      else {
        const step = L / n;
        for (let j = 0; j <= n; j++) { const a0 = j === 0 ? -L / 2 - 0.5 : -L / 2 + j * step - step / 2 + gap / 2, e0 = j === n ? L / 2 + 0.5 : -L / 2 + j * step + step / 2 - gap / 2; if (e0 - a0 > 0.2) b.box(wash, [e0 - a0, 1.15, 0.8], [(a0 + e0) / 2, 0.575, -0.4], { c: 'concrete', bevel: 0.05 }); }
        for (let j = 0; j < n; j++) { const x = -L / 2 + (j + 0.5) * step; b.box(stone, [gap + 0.02, 0.45, 0.8], [x, 0.225, -0.4]); b.box(k.dark, [0.22, 0.2, 0.3], [x, -0.75, 0.02]); }
        // Two old guns on their carriages behind the embrasures of the battery that looks south
        if (i === 4) for (const j of [0, n - 1]) b.at([-L / 2 + (j + 0.5) * step, 0, -2.3], () => {
          b.lathe(iron, [[0.001, -1.35], [0.17, -1.35], [0.2, -1.2], [0.18, -1.05], [0.16, -0.2], [0.13, 0.9], [0.15, 0.95], [0.15, 1.05], [0.09, 1.08], [0.001, 1.08]], [0, 0.72, 0], { seg: 10, rot: [90, 0, 0] });
          for (const sx of [-1, 1]) { b.extrude(wood, [[-0.9, 0], [0.6, 0], [0.6, 0.55], [0.2, 0.7], [-0.9, 0.42]], 0.1, [sx * 0.26, 0.16, 0], { rot: [0, 90, 0] }); b.cyl(wood, 0.2, 0.08, [sx * 0.36, 0.2, 0.45], { seg: 10, rot: [0, 0, 90] }); b.cyl(wood, 0.18, 0.08, [sx * 0.36, 0.18, -0.7], { seg: 10, rot: [0, 0, 90] }); }
          b.box(wood, [0.62, 0.12, 0.25], [0, 0.22, 0.4]); b.box(wood, [0.62, 0.12, 0.25], [0, 0.22, -0.6]);
          b.cbox('metal', [0.8, 1, 2.4], [0, 0.5, 0]);
        });
      }
    }, [0, yaw + out, 0]);
  }
  // Sentry boxes on the two salients that look out to sea
  for (const [x, z] of [FORT[4]!, FORT[6]!]) b.at([x, 0, z], () => {
    b.lathe(wash, [[0.15, -1.4], [0.85, -0.2], [0.85, 0], [0.8, 1.9], [0.95, 2.0], [0.95, 2.15], [0.6, 2.55], [0.15, 2.8], [0, 2.85]], [0, 0, 0], { seg: 14 });
    b.box(k.dark, [0.3, 0.8, 1.8], [0, 1.2, 0]);
    b.ccyl('concrete', 0.9, 3.6, [0, 0.8, 0]);
  });
  b.wear = undefined;
  b.grime = (_x, y) => 0.86 + 0.14 * Math.min(1, Math.max(0, y / 2.5));
  // The keeper's quarters beside the tower: a square block with a hipped roof of tiles and blue dressings, a flat roofed house on the land side,
  // a low store with a gable on the battery, the ramp up to the gun platform on the west wall
  b.at([11, 0, -5], () => house(b, { w: 9, d: 9, floors: 1, paint: 'white', trim: 'blue', tiles: 'none', roof: 'hip', seed: 6, lit: 0, door: true, balconies: 0, fh: 5.0, age: 0.7, shutters: 2 }), [0, 180, 0]);
  b.at([-6, 0, -9], () => house(b, { w: 13, d: 7, floors: 1, paint: 'white', trim: 'blue', tiles: 'none', roof: 'flat', seed: 4, lit: 0, door: true, balconies: 0, fh: 3.4, age: 0.7, shutters: 0 }), [0, 180, 0]);
  b.at([18, 0, 8.5], () => house(b, { w: 8, d: 6, floors: 1, paint: 'cream', trim: 'stone', tiles: 'none', roof: 'gable', seed: 12, lit: 0, door: true, balconies: 0, fh: 2.8, age: 0.8, shutters: 0 }), [0, 90, 0]);
  b.wear = (_x, y) => [0.25 + 0.4 * Math.exp(-Math.max(0, y) / 0.6), 0.1];
  b.at([-14, 0, 10], () => { b.box(stone, [4, 1.6, 14], [0, 0.8, 0], { c: 'concrete' }); b.box(stone, [4.2, 0.12, 14.2], [0, 1.62, 0]); for (let s2 = 0; s2 < 6; s2++) b.box(stone, [3.6, 0.15, 0.5], [0, 1.62 + s2 * 0.15 + 0.075, 2.6 + s2 * 0.45]); b.box(stone, [4, 0.9, 2.2], [0, 2.07, 5.9], { c: 'concrete' }); });
  // Two raised beds with a stone kerb in the courtyard (their shrubs are objects of the map)
  for (const [x, z, w, d] of [[1, 12, 6, 2.6], [-8.5, 1, 2.6, 6]] as const) { b.box(stone, [w, 0.45, d], [x, 0.225, z], { c: 'concrete', bevel: 0.03 }); b.box(b.pal('#4d3a2a', 0.95), [w - 0.3, 0.02, d - 0.3], [x, 0.455, z]); }
  // Service things: a cabinet and a mast with aerials by the quarters, a lifebuoy on the sea wall, pots by the doors
  b.lod(0, 90, () => {
    const steel = b.pal('#b9bdbb', 0.45, 0.6);
    b.box(b.pal('#c9c6bc', 0.6), [0.9, 1.4, 0.45], [5.6, 0.7, -10.2]); b.box(b.pal('#9a9a92', 0.6), [0.96, 0.06, 0.5], [5.6, 1.43, -10.2]);
    b.cyl(steel, 0.05, 7, [15.8, 3.5, -9.8], { seg: 6 }); for (const y of [4.8, 6.2]) b.box(steel, [1.2, 0.03, 0.03], [15.8, y, -9.8]); b.cyl(steel, 0.02, 1.4, [15.8, 7.7, -9.8], { seg: 4 });
    b.ghost(() => { for (const [x, z] of [[2.5, -9.2], [3.4, -9.2], [-1.2, -5.0], [14.4, 0.2]] as const) { b.cyl(b.pal('#a65a3c', 0.85), [0.2, 0.26], 0.5, [x, 0.25, z], { seg: 8 }); b.sphere(b.pal('#4b6533', 0.8), [0.38, 0.32, 0.38], [x, 0.7, z], { seg: 6 }); b.sphere(b.pal('#b8334a', 0.7), [0.2, 0.12, 0.2], [x + 0.1, 0.92, z], { seg: 5 }); } });
  });
  b.wear = undefined;
  b.grime = undefined;
}

// ───────── Casa de Santa Maria

function casa(b: Build): void {
  const k = kit(b, { paint: 'white', trim: 'stone', tiles: 'blue', lit: 0 }), tiles = k.tile!;
  b.at([0, 0, 0], () => house(b, { w: 15, d: 11, floors: 2, paint: 'white', trim: 'stone', tiles: 'none', roof: 'hip', seed: 9, lit: 0, balconies: 0.4, fh: 3.4 }));
  // The tower over the garden and the tiled friezes under the eaves
  b.at([5.5, 0, -6], () => house(b, { w: 5, d: 5, floors: 3, paint: 'white', trim: 'stone', tiles: 'none', roof: 'hip', seed: 10, lit: 0, door: false, balconies: 0, fh: 3.3 }));
  for (const [x, z, w, r] of [[0, -5.52, 14.4, 0], [0, 5.52, 14.4, 180], [7.52, 0, 10.4, 90], [-7.52, 0, 10.4, -90]] as const) b.at([x, 6.2, z], () => b.box(tiles, [w, 0.55, 0.03], [0, 0, 0]), [0, r, 0]);
  b.at([5.5, 9.3, -8.52], () => b.box(tiles, [4.4, 0.5, 0.03], [0, 0, 0]));
  // A loggia of three round arches towards the sea
  b.at([-3, 0, 7.8], () => {
    for (const x of [-3.6, -1.2, 1.2, 3.6]) b.box(k.stone, [0.45, 3.2, 0.45], [x, 1.6, 2.2], { c: 'concrete' });
    b.box(k.wall, [7.8, 1.0, 0.5], [0, 3.6, 2.2], { c: 'concrete' }); b.box(k.roof, [8.4, 0.18, 3.2], [0, 4.2, 1.0], { rot: [-8, 0, 0] });
    for (const x of [-2.4, 0, 2.4]) b.extrude(k.wall, [[-1.2, 2.2], [1.2, 2.2], [1.2, 3.1], [-1.2, 3.1]], 0.44, [x, 0, 2.2], { holes: [[[-0.95, 2.2], [0.95, 2.2], [0.8, 2.75], [0.4, 2.98], [0, 3.02], [-0.4, 2.98], [-0.8, 2.75]]] });
  });
  b.grime = undefined;
}

// ───────── Castro Guimarães palace

const TW = 7.2, TOE = 0.6 - PALACE_Y;
function palace(b: Build): void {
  const ash = b.tex('concrete_wall_001', { tint: '#fff2dc', scale: 1.5, variation: 0.5 }), dress = b.tex('concrete_wall_001', { tint: '#b8b2a4', scale: 1.4 }), glass = b.pal('#1b2226', 0.1, 0.3), green = bright(b, 'square_tiled_wall', { tint: '#4c8a68', roughness: 0.25, scale: 0.7 }, 1.6), cream = bright(b, 'square_tiled_wall', { tint: '#eef0ea', roughness: 0.25, scale: 0.7 }, 2.2);
  const k = kit(b, { paint: 'ochre', trim: 'stone', tiles: 'none', lit: 0 });
  // The house: two floors of ochre on the lawn of its park
  b.at([2, 0, -2], () => house(b, { w: 22, d: 13, floors: 2, paint: 'ochre', trim: 'stone', tiles: 'none', roof: 'hip', seed: 21, lit: 0, balconies: 0.3, fh: 3.7 }));
  // Round corner turret with a cone and the little dome over the entrance
  b.at([13.5, 0, 4.6], () => { b.cyl(k.wall, 2.2, 9.6, [0, 4.8, 0], { seg: 20, c: 'concrete' }); b.cyl(k.stone, 2.4, 0.3, [0, 9.7, 0], { seg: 20 }); b.cyl(b.tex('white_plaster_02', { tint: '#ecebe4' }), [2.45, 0.12], 3.6, [0, 11.65, 0], { seg: 20 }); b.cyl(k.wall, [0.55, 0.45], 1.6, [0, 14.2, 0], { seg: 10 }); b.sphere(k.stone, 0.25, [0, 15.2, 0], { seg: 8 }); for (const a of [0, 90, 180]) arched(b, k.stone, glass, 0.8, 1.6, [Math.sin((a * Math.PI) / 180) * 2.2, 5.4, Math.cos((a * Math.PI) / 180) * 2.2], [0, a, 0], 0.12); });
  b.at([-2, 7.4, 4.7], () => { b.cyl(k.wall, 1.8, 1.4, [0, 0.7, 0], { seg: 16 }); b.sphere(b.tex('white_plaster_02', { tint: '#e3b955' }), [1.85, 1.3, 1.85], [0, 1.4, 0], { seg: 16, half: true }); });
  // Arched windows on the front to the cove
  for (const x of [-6, -2, 2, 6]) arched(b, k.stone, glass, 1.0, 2.0, [x + 2, 4.6, -8.6], [0, 180, 0], 0.14);
  // The tower: ashlar shaft from the rocks, machicolations, a parapet, an octagonal turret with a spire of green and white tiles
  const [tx, tz] = [TOWER[0] - PALACE[0], TOWER[1] - PALACE[1]], top = TOE + 21;
  b.at([tx, 0, tz], () => {
    b.grime = (_x, y) => 0.8 + 0.2 * Math.min(1, Math.max(0, (y - TOE) / 3.5));
    // Weed and spray at the foot, runs of dirt from the machicolations and the windows, a paler band of salt
    b.wear = (x, y, z) => { const a = (Math.abs(x) > Math.abs(z) ? z : x) * 1.6, run = noise3(a, 0.5, Math.sign(x + z) * 3, 51), damp = Math.min(1, Math.max(0, (TOE + 2.6 + 1.2 * (noise3(a / 2, 1, 2, 52) - 0.5) - y) / 1.4)); return [Math.min(1, 0.2 + damp + Math.min(1, Math.max(0, (run - 0.48) / 0.15)) * 0.7 * Math.min(1, Math.max(0.3, (y - TOE) / 21))), Math.max(0, 0.36 - run) * 1.5]; };
    b.box(ash, [TW + 0.8, 1.6, TW + 0.8], [0, TOE + 0.4, 0], { c: 'rock' });
    b.box(ash, [TW, top - TOE, TW], [0, (top + TOE) / 2, 0], { c: 'rock', skip: 'xXzZ' });
    for (const r of [0, 90, 180, 270]) b.at([0, 0, 0], () => b.grid(ash, 12, 18, (u, v) => [-TW / 2 + u * TW, TOE + (top - TOE) * v ** 1.2, TW / 2]), [0, r, 0]);
    for (const [y, w, h] of [[TOE + 5.5, 0.7, 1.4], [TOE + 11, 1.0, 2.0], [TOE + 16, 1.1, 2.2]] as const) for (const r of [0, 90, 180, 270]) b.at([0, 0, 0], () => arched(b, dress, glass, w, h, [0, y, TW / 2 + 0.002]), [0, r, 0]);
    // Balcony on corbels on the side of the beach
    b.at([0, 0, 0], () => { b.box(dress, [3, 0.2, 1.1], [0, TOE + 14.6, TW / 2 + 0.55]); for (const x of [-1.2, 0, 1.2]) b.box(dress, [0.3, 0.7, 0.9], [x, TOE + 14.15, TW / 2 + 0.45], { bevel: 0.04 }); b.box(dress, [3, 0.9, 0.15], [0, TOE + 15.15, TW / 2 + 1.05]); }, [0, -90, 0]);
    // Corbels and the parapet with merlons
    for (const r of [0, 90, 180, 270]) b.at([0, 0, 0], () => { for (let i = 0; i < 7; i++) b.box(dress, [0.34, 0.9, 0.5], [-TW / 2 + 0.5 + i * ((TW - 1) / 6), top - 0.2, TW / 2 + 0.25], { bevel: 0.04 }); for (let i = 0; i < 5; i++) b.box(ash, [0.9, 0.7, 0.5], [-TW / 2 + 0.15 + i * ((TW + 0.7) / 4.4), top + 1.7, TW / 2 + 0.3], { c: 'rock' }); }, [0, r, 0]);
    b.box(ash, [TW + 1, 1.3, TW + 1], [0, top + 0.85, 0], { c: 'rock', skip: 'y' });
    b.box(dress, [TW + 1.1, 0.14, TW + 1.1], [0, top + 1.5, 0]);
    b.box(b.tex('concrete_floor_worn_001', { tint: '#b7b0a2' }), [TW + 0.4, 0.1, TW + 0.4], [0, top + 0.2, 0]);
    b.cyl(ash, 1.75, 4.4, [0, top + 2.2, 0], { seg: 8, c: 'rock' });
    for (const r of [22.5, 112.5, 202.5, 292.5]) b.at([0, 0, 0], () => arched(b, dress, glass, 0.55, 1.3, [0, top + 1.4, 1.63]), [0, r, 0]);
    b.cyl(dress, 2.0, 0.3, [0, top + 4.5, 0], { seg: 8 });
    // Spire in rings of green and white tiles
    const rings = 6, sh = 5.2;
    for (let i = 0; i < rings; i++) { const y0 = top + 4.65 + (i * sh) / rings, r0 = lerp(1.95, 0.08, i / rings), r1 = lerp(1.95, 0.08, (i + 1) / rings); b.cyl(i % 2 ? cream : green, [r0, r1], sh / rings, [0, y0 + sh / rings / 2, 0], { seg: 8, caps: i ? 0 : 1 }); }
    b.ccyl('rock', 1.2, sh * 0.6, [0, top + 4.65 + sh * 0.3, 0]);
    b.ghost(() => { b.sphere(k.stone, 0.18, [0, top + 9.95, 0], { seg: 8 }); b.cyl(k.iron, 0.03, 1.5, [0, top + 10.7, 0], { seg: 5 }); });
    b.grime = undefined; b.wear = undefined;
  });
  // Flat roof terrace and a wing that joins the tower to the house
  b.box(k.wall, [6, 7.4, 6], [tx + 5.5, 3.7, tz - 1], { c: 'concrete' }); b.at([tx + 5.5, 7.4, tz - 1], () => hipRoof(b, k, 6, 6, { pitch: 26 }));
}

// ───────── Cidadela

function citadel(b: Build): void {
  const wall = b.tex('concrete_wall_001', { tint: '#dccfb2', scale: 2.4, variation: 0.6 }), cap = b.tex('concrete_wall_001', { tint: '#c4b89f', scale: 1.6 }), dark = b.pal('#141618', 0.9), base = QUAY_Y - 1.6, crest = CIT_Y + 0.3;
  b.grime = (_x, y) => 0.68 + 0.32 * Math.min(1, Math.max(0, (y - base) / 5));
  const P = CITADEL, n = P.length, cx = P.reduce((s, p) => s + p[0], 0) / n, cz = P.reduce((s, p) => s + p[1], 0) / n;
  for (let i = 0; i < n; i++) {
    const p = P[i]!, q = P[(i + 1) % n]!, dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz), mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
    let nx = dz / L, nz = -dx / L; if (nx * (mx - cx) + nz * (mz - cz) < 0) { nx = -nx; nz = -nz; }
    const yaw = (Math.atan2(nx, nz) * 180) / Math.PI, H = crest - base;
    b.at([mx, 0, mz], () => {
      // Battered wall: three courses each a little further out, a round cordon, the parapet with embrasures for the guns
      b.box(wall, [L + 1.4, H, 2.2], [0, base + H / 2, -1.1], { c: 'rock' });
      b.box(wall, [L + 2.2, H * 0.55, 1.2], [0, base + H * 0.275, 0.4]); b.box(wall, [L + 2.6, H * 0.25, 1.0], [0, base + H * 0.125, 1.2]);
      b.tube(cap, [[-L / 2 - 0.7, crest - 0.5, 0.05], [L / 2 + 0.7, crest - 0.5, 0.05]], 0.22, { seg: 8 });
      const m = Math.floor(L / 7.5), step = L / Math.max(1, m), gap = 1.1;
      for (let j = 0; j <= m; j++) { const a = j === 0 ? -L / 2 - 0.7 : -L / 2 + j * step - step / 2 + gap / 2, e = j === m ? L / 2 + 0.7 : -L / 2 + j * step + step / 2 - gap / 2; if (e - a > 0.3) b.box(wall, [e - a, 1.3, 1.6], [(a + e) / 2, crest + 0.65, -0.8], { c: 'rock', bevel: 0.08 }); }
      for (let j = 0; j < m; j++) b.box(cap, [gap + 0.05, 0.35, 1.6], [-L / 2 + (j + 0.5) * step, crest + 0.17, -0.8]);
      // Drain spouts and a postern door on the long faces
      for (let j = 1; j < m; j += 2) b.box(dark, [0.25, 0.25, 0.6], [-L / 2 + j * step, crest - 1.6, 0.1]);
      if (L > 80) b.extrude(dark, [[-1.2, base + 1.6], [1.2, base + 1.6], [1.2, base + 3.8], [0, base + 4.6], [-1.2, base + 3.8]], 0.2, [0, 0, 0.02]);
    }, [0, yaw, 0]);
    // Sentry box on every corner: corbel, round body, dome
    const prev = P[(i + n - 1) % n]!, ax = p[0] - prev[0], az = p[1] - prev[1], turn = ax * dz - az * dx;
    if (turn > 0 === ((P[1]![0] - P[0]![0]) * (P[2]![1] - P[1]![1]) - (P[1]![1] - P[0]![1]) * (P[2]![0] - P[1]![0]) > 0)) {
      const ox = p[0] - cx, oz = p[1] - cz, l = Math.hypot(ox, oz);
      b.at([p[0] + (ox / l) * 0.8, crest, p[1] + (oz / l) * 0.8], () => {
        b.lathe(cap, [[0.1, -2.2], [0.5, -1.6], [0.9, -0.3], [0.95, 0], [0.9, 0.1], [0.9, 2.0], [1.05, 2.1], [1.05, 2.25], [0.75, 2.6], [0.3, 2.9], [0.12, 3.1], [0, 3.2]], [0, 0, 0], { seg: 14 });
        b.box(dark, [0.22, 0.7, 2.0], [0, 1.2, 0], { rot: [0, (Math.atan2(ox, oz) * 180) / Math.PI + 90, 0] });
        b.ccyl('rock', 1.0, 4.4, [0, 0.4, 0]);
      });
    }
  }
  b.grime = undefined;
}

// ───────── spray of the Boca do Inferno

/** Lit like a cloud of drops, faded by noise and pulsed by the swell. */
const sprayMaterial = (ctx: PrefabContext, period: number): THREE.Material => custom(ctx, `cascais spray ${period}`, () => {
  const m = new THREE.MeshStandardMaterial({ color: '#e4ecef', roughness: 1, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.defines = { ...m.defines, USE_UV: '' };
  return extend(m, `cascais-spray-${period}`, (s) => {
    if (!s.fragmentShader.includes('#include <map_fragment>')) return;
    s.vertexShader = swap(s.vertexShader, 'void main() {', 'varying vec3 vSpray;\nvoid main() {'); s.vertexShader = swap(s.vertexShader, '#include <project_vertex>', '#include <project_vertex>\nvSpray = mvPosition.xyz;');
    s.fragmentShader = swap(s.fragmentShader, 'void main() {', 'varying vec3 vSpray;\nvoid main() {');
    s.fragmentShader = swap(s.fragmentShader, '#include <map_fragment>', /* glsl */ `{
      float t = amCam.w, d = length(vSpray); vec2 u = vUv; vec3 P = vAmPos;
      // A wave every few seconds: the plume shoots up, hangs and drifts down while it thins out
      float ph = fract(t / ${period.toFixed(1)} + fract(P.x * 0.013 + P.z * 0.007)), rise = smoothstep(0.0, 0.16, ph), fall = 1.0 - smoothstep(0.25, 0.95, ph), reach = mix(0.15, 1.0, rise) - 0.25 * smoothstep(0.3, 1.0, ph);
      vec2 q = vec2(u.x * 2.0 - 1.0, u.y / max(reach, 0.05));
      vec4 a = texture(amNoise, P.xz / 7.0 + vec2(u.y * 0.6 - t * 0.05, t * 0.03)), b = texture(amNoise, vec2(u.x * 1.7 + P.y * 0.02, u.y * 0.9 - t * 0.21));
      float shape = smoothstep(1.0, 0.2, abs(q.x) + 0.35 * q.y) * smoothstep(1.05, 0.55, q.y) * smoothstep(0.0, 0.08, u.y);
      vec3 n = normalize(cross(dFdx(vSpray), dFdy(vSpray))); float side = smoothstep(0.05, 0.45, abs(dot(n, normalize(vSpray))));
      diffuseColor.a = 0.55 * fall * shape * smoothstep(0.32, 0.7, a.r * 0.6 + b.g * 0.55) * side * smoothstep(0.5, 3.0, d);
    }`);
    s.fragmentShader = swap(s.fragmentShader, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, normalize((viewMatrix * vec4(amSun.xyz * 0.6 + vec3(0.0, 0.8, 0.0), 0.0)).xyz), 0.86));');
  });
});
function spray(b: Build, p: Record<string, number | string | boolean>): void {
  const W = num(p, 'width', 10), H = num(p, 'height', 16), s = b.custom(`spray ${num(p, 'period', 9)}`, b.dry ? new THREE.MeshStandardMaterial() : sprayMaterial(b.ctx, num(p, 'period', 9)), 'rect');
  b.shadow(false, () => b.ghost(() => { for (let i = 0; i < 4; i++) b.at([(b.rng() - 0.5) * W * 0.3, 0, (b.rng() - 0.5) * W * 0.3], () => b.quad({ ...s, rect: [0, 0, 1, 1] }, [-W / 2, 0, 0], [W / 2, 0, 0], [W / 2, H, 0], [-W / 2, H, 0]), [0, i * 45 + b.rng() * 20, 0]); }));
}

// ───────── Boca do Inferno

/** What is left of the roof of the sea cave at the mouth of the chasm: beds of the same limestone as the cliff (rock_wall_10 brought to the mean colour
 *  of the terrain layer), each a little out of line with the next, over an arch of about 13 by 10 m. Local x across the chasm, the sea along +z,
 *  y absolute; the terrain walls hold both ends. */
function boca(b: Build): void {
  const rock = bright(b, 'rock_wall_10', { tint: '#a8ccff', scale: 4, variation: 0.5 }, 7.86), r = b.rng, top = 18.8, west = 11, east = 16;
  const hole = (y: number): number => (y < 4 ? 6.5 : 6.5 * Math.sqrt(Math.max(0, 1 - ((y - 4) / 6.6) ** 2)));
  b.grime = (_x, y) => 0.72 + 0.28 * Math.min(1, Math.max(0, (y - 2) / 6));
  // Beds of uneven thickness, each broken into a few blocks that stand a little in or out of the face, as the cliffs beside it.
  // The coast runs at a slant here: the west abutment is shorter so that it ends in the cliff and not over the water.
  const piece = (x0: number, x1: number, y0: number, y1: number, d: number, z: number): void => {
    const n = Math.max(1, Math.round((x1 - x0) / 5.5));
    for (let i = 0; i < n; i++) {
      const a = x0 + ((x1 - x0) * i) / n, c = x0 + ((x1 - x0) * (i + 1)) / n, crown = y1 >= top - 0.01, lift = crown ? (r() - 0.35) * 1.3 : 0, dd = d + (r() - 0.5) * 0.9, tilt = crown ? 4 : 1;
      b.box(rock, [c - a + 0.25, y1 - y0 + 0.08 + lift, dd], [(a + c) / 2, (y0 + y1 + lift) / 2, z + (r() - 0.5) * 0.5], { bevel: 0.3, c: 'rock', rot: [(r() - 0.5) * 2 * tilt, (r() - 0.5) * 3, (r() - 0.5) * 2.5 * tilt] });
    }
  };
  for (let y0 = 3.2; y0 < top - 0.3;) {
    const y1 = Math.min(top, y0 + 1.0 + r() * 1.1), h = hole((y0 + y1) / 2 - 0.3), d = 7 + (r() - 0.5) * 1.2, z = (r() - 0.5) * 0.8;
    if (h > 0.3) { piece(-west, -h - r() * 0.6, y0, y1, d, z); piece(h + r() * 0.6, east, y0, y1, d, z); } else piece(-west + r(), east - r(), y0, y1, d, z);
    y0 = y1;
  }
  // Blocks that fell from the roof and lie in the surge at the foot of the walls
  for (const [x, zz, s] of [[-7.5, 3, 2.2], [7.8, -2, 1.8], [-7.6, -13, 2.6], [7.2, -17, 2.0]] as const) b.at([x, -0.6, zz], () => b.box(rock, [s * 1.3, s, s], [0, 0, 0], { bevel: 0.3, c: 'rock' }), [r() * 20, r() * 90, r() * 20]);
  b.grime = undefined;
  b.opening([0, 4, 0], [10, 7]);
}

// ───────── the marina: breakwater and quay

/** One straight piece of the breakwater, local x along it, +z towards the open sea: a parapet on the sea side of the promenade, then the armour of
 *  limestone blocks tipped on the slope down to the swell, the biggest at the toe, dark and green with weed below the tide line and pale with salt
 *  above it. A lighter apron of rubble on the side of the basin. The slope of the ground falls 0.62 m per metre from 5 m beside the crest line (plan.ts). */
function mole(b: Build, p: Record<string, number | string | boolean>): void {
  const L = num(p, 'length', 50), top = num(p, 'top', 5.2), r = b.rng, cap = b.tex('concrete_wall_001', { tint: '#d3cdbf', scale: 1.4, variation: 0.6 });
  // The photograph of rock_face_03 is brown (mean 0.233, 0.146, 0.084 linear): a gain per channel of 1.68, 2.41, 3.46 takes it to a pale grey limestone
  const rock = bright(b, 'rock_face_03', { tint: '#b9daff', scale: 2.2, variation: 0.6 }, 3.4);
  const slope = (z: number): number => top - Math.max(0, Math.abs(z) - 5) * 0.62;
  // Parapet: weathered concrete in cast lengths with dark joints, a darker foot
  b.wear = (_x, y) => [0.5 * Math.max(0, 1 - (y - top) / 0.6) + 0.15, 0.1];
  b.box(cap, [L + 0.8, 1.75, 0.75], [0, top + 0.8, 4.75], { c: 'concrete', bevel: 0.05 });
  b.box(cap, [L + 0.9, 0.12, 0.9], [0, top + 1.72, 4.75], { bevel: 0.03 });
  b.lod(0, 160, () => { for (let x = -L / 2 + 4 + r() * 3; x < L / 2 - 1; x += 7.5) for (const z of [4.37, 5.13]) b.box(b.pal('#5d5a52', 0.9), [0.05, 1.6, 0.02], [x, top + 0.85, z]); });
  // Armour: tide line about 0.6 m above the still water, weed and wet below it, salt crust just above, lichen dots near the top
  b.wear = (x, y, z) => { const n = Math.sin(x * 1.7 + z * 0.9) * 0.5 + 0.5, wet = Math.max(0, Math.min(1, (0.9 - y) / 1.1)); return [Math.min(1, wet * 0.95 + 0.12 + 0.15 * n * (y > 3 ? 1 : 0)), Math.max(0, 0.45 - Math.abs(y - 1.6) * 0.5) * n]; };
  type St = [P3, P3, P3, number, boolean];
  const list: St[] = [];
  const pile = (z0: number, z1: number, big: number, step: number, sea: boolean): void => {
    for (let z = z0, row = 0; sea ? z < z1 : z > z1; z += sea ? step * 0.78 : -step * 0.78, row++) {
      const t = Math.abs((z - z0) / (z1 - z0)), n = Math.max(1, Math.round(L / step));
      for (let i = 0; i < n; i++) {
        const s = big * (0.72 + 0.48 * r()) * (sea ? 0.8 + 0.4 * t : 1), x = -L / 2 + ((i + 0.5 + (row % 2) * 0.5 + (r() - 0.5) * 0.6) * L) / n, zz = z + (r() - 0.5) * step * 0.45;
        if (Math.abs(x) > L / 2 + 0.3) continue;
        const y = Math.max(-s * 0.35, slope(zz)) - s * (0.15 + r() * 0.12);
        list.push([[x, y, zz], [s * (1 + r() * 0.45), s * (0.72 + r() * 0.3), s * (0.85 + r() * 0.35)], [(r() - 0.5) * 44, r() * 180, (r() - 0.5) * 44], 0.78 + r() * 0.3, sea && (i + row) % 2 === 0]);
      }
    }
  };
  pile(5.7, 15.8, 2.7, 2.15, true); pile(-5.4, -13.2, 1.7, 2.0, false);
  // Near: every block with its facets. Far: the blocks of the sea face as plain broken boxes, half of them
  b.lod(0, 150, () => { const rr = b.ctx.rng(7); for (const [c, sz, rot, tone] of list) stone(b, rock, c, sz, rot, rr, tone); });
  b.lod(150, Infinity, () => { const rr = b.ctx.rng(7); for (const [c, sz, rot, tone, keep] of list) if (keep) stone(b, rock, c, [sz[0] * 1.15, sz[1] * 1.1, sz[2] * 1.15], rot, rr, tone, true); });
  b.wear = undefined;
  // One collider for the armour slope: a tilted slab under the blocks
  b.cbox('rock', [L, 1.5, 11], [0, slope(10.2) + 0.1, 10.2], [(Math.atan(0.62) * 180) / Math.PI, 0, 0]);
}

/** The wall of the quay, local x along it, +z towards the basin, top at y = 0: dressed stone with a granite coping, iron bollards, ladders, fenders. */
function quay(b: Build, p: Record<string, number | string | boolean>): void {
  const L = num(p, 'length', 60), D = num(p, 'drop', 8), wall = b.tex('concrete_wall_001', { tint: '#c4bba8', scale: 2, variation: 0.6 }), cope = b.tex('concrete_wall_001', { tint: '#d6d2c8', scale: 1.2 }), iron = b.pal('#25282a', 0.55, 0.5), tyre = b.pal('#191a1b', 0.85);
  b.grime = (_x, y) => 0.55 + 0.45 * Math.min(1, Math.max(0, (y + 2.4) / 1.6));
  b.box(wall, [L, D, 1.4], [0, -D / 2 - 0.05, -0.7], { c: 'concrete' });
  b.grime = undefined;
  b.box(cope, [L + 0.2, 0.22, 0.75], [0, 0.04, -0.3], { bevel: 0.03 });
  for (let x = -L / 2 + 4; x < L / 2 - 2; x += 9) b.at([x, 0.15, -0.45], () => { b.lathe(iron, [[0.17, 0], [0.17, 0.03], [0.11, 0.07], [0.09, 0.3], [0.16, 0.35], [0.17, 0.4], [0.12, 0.44], [0, 0.45]], [0, 0, 0], { seg: 12 }); b.ccyl('metal', 0.16, 0.45, [0, 0.22, 0]); });
  for (let x = -L / 2 + 8.5; x < L / 2 - 2; x += 18) b.at([x, 0, 0.02], () => { for (const g of [-0.22, 0.22]) b.box(iron, [0.04, 3.6, 0.04], [g, -1.7, 0.1]); for (let i = 0; i < 11; i++) b.box(iron, [0.44, 0.03, 0.03], [0, -3.3 + i * 0.32, 0.1]); });
  b.shadow(false, () => { for (let x = -L / 2 + 13; x < L / 2 - 2; x += 18) b.at([x, -0.9, 0.12], () => b.tube(tyre, Array.from({ length: 12 }, (_, i): P3 => [Math.cos((i / 12) * Math.PI * 2) * 0.42, Math.sin((i / 12) * Math.PI * 2) * 0.42, 0]), 0.13, { seg: 6, closed: true })); });
}

/** Floating pontoon of the marina: a concrete float with a light deck and timber edges, cleats, and a steel guide pile every 22 m. */
function pontoon(b: Build, p: Record<string, number | string | boolean>): void {
  const L = num(p, 'length', 44), W = num(p, 'width', 2.4), fb = 0.55, float = b.tex('concrete_wall_001', { tint: '#b9b2a4', scale: 2, variation: 0.5 }), deck = b.tex('concrete_floor_worn_001', { tint: '#d3cdc1' }), wood = b.tuv('weathered_planks', { tint: '#b59f80' }), rub = b.pal('#2a2c2d', 0.8), steel = b.pal('#8a8f92', 0.45, 0.8), cleat = b.pal('#c9ccce', 0.3, 0.9);
  b.grime = (_x, y) => 0.6 + 0.4 * Math.min(1, Math.max(0, (y + 0.1) / 0.4));
  b.box(float, [W, fb + 0.6, L], [0, (fb - 0.6) / 2, 0], { c: 'concrete' });
  b.grime = undefined;
  b.box(deck, [W - 0.3, 0.04, L - 0.1], [0, fb + 0.02, 0]);
  for (const g of [-1, 1]) { b.box(wood, [0.16, 0.06, L], [g * (W / 2 - 0.08), fb + 0.03, 0], { grain: 0 }); b.box(rub, [0.1, 0.16, L], [g * (W / 2 + 0.05), fb - 0.14, 0]); }
  b.lod(0, 60, () => { for (let z = -L / 2 + 2; z < L / 2 - 1; z += 4) for (const g of [-1, 1]) b.box(cleat, [0.07, 0.06, 0.3], [g * (W / 2 - 0.1), fb + 0.09, z]); });
  for (let z = -L / 2 + 11; z < L / 2; z += 22) { b.cyl(steel, 0.17, 6.4, [W / 2 + 0.32, -0.6, z], { seg: 10 }); b.box(steel, [0.62, 0.08, 0.5], [W / 2 + 0.16, fb + 0.06, z]); b.ccyl('metal', 0.17, 6.4, [W / 2 + 0.32, -0.6, z]); }
}

export const LANDMARK_PREFABS = [
  def('cs_farol', ['Santa Marta lighthouse', 'Santa Marta feneri'], 'structure', [], farol, ['cascais', 'landmark', 'lighthouse']),
  def('cs_fort', ['Santa Marta fort', 'Santa Marta kalesi'], 'structure', [], fort, ['cascais', 'landmark']),
  def('cs_casa', ['Casa de Santa Maria', 'Casa de Santa Maria'], 'structure', [], casa, ['cascais', 'landmark']),
  def('cs_palace', ['Castro Guimarães palace', 'Castro Guimarães sarayı'], 'structure', [], palace, ['cascais', 'landmark']),
  def('cs_citadel', ['Walls of the citadel', 'Hisar surları'], 'structure', [], citadel, ['cascais', 'landmark']),
  def('cs_boca', ['Rock bridge of the Boca do Inferno', 'Boca do Inferno kaya köprüsü'], 'structure', [], boca, ['cascais', 'landmark', 'gap']),
  def('cs_mole', ['Breakwater with rock armour', 'Kaya korumalı mendirek'], 'structure', [pNum('length', ['Length', 'Uzunluk'], 50, 6, 80, 0.5), pNum('top', ['Crest height', 'Tepe yüksekliği'], 5.2, 1, 10, 0.1), pSeed()], mole, ['cascais', 'sea']),
  def('cs_pontoon', ['Floating pontoon', 'Yüzer iskele'], 'structure', [pNum('length', ['Length', 'Uzunluk'], 44, 6, 80, 0.5), pNum('width', ['Width', 'Genişlik'], 2.4, 1.2, 5, 0.1)], pontoon, ['cascais', 'sea']),
  def('cs_quay', ['Quay wall', 'Rıhtım duvarı'], 'structure', [pNum('length', ['Length', 'Uzunluk'], 60, 6, 200, 0.5), pNum('drop', ['Depth', 'Derinlik'], 8, 1, 14, 0.1)], quay, ['cascais', 'sea']),
  def('cs_spray', ['Sea spray', 'Dalga serpintisi'], 'nature', [pNum('width', ['Width', 'Genişlik'], 10, 2, 30, 0.5), pNum('height', ['Height', 'Yükseklik'], 16, 3, 40, 0.5), pNum('period', ['Seconds between waves', 'Dalga aralığı (s)'], 9, 4, 20, 0.5), pSeed()], spray, ['cascais', 'sea']),
];
