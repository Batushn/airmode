// The rest of the town: towers of the Ponts Couverts, the Barrage Vauban, low stone bridges, the lock and the swing bridge of Petite France, Palais Rohan,
// tour boats, and Christmas: the lights of the great tree, garlands with stars across the lanes.
import * as THREE from 'three';
import type { PrefabParams } from '../../core/types';
import { num, type Build, type P2, type P3, type Surf } from '../../world/prefabs/urban/lib/build';
import { def, pNum, pSeed } from '../../world/prefabs/urban/lib/def';
import { Windows } from '../../world/prefabs/urban/lib/glass';
import { arch } from './cathedral';

const TAU = Math.PI * 2;
const sand = (b: Build, tint = '#f0c8bc'): Surf => b.tex('red_sandstone_wall', { tint, scale: 1.5 });
const snowOf = (b: Build): Surf => b.tex('snow_02', { tint: '#f2f5ff', scale: 1.5 });
const bulb = (b: Build, k = 10): Surf => b.pal('#ffe2b8', 0.4, 0, { color: '#ffbe6a', k });
/** Round or segmental arch over the water: from the left springing over the crown to the right one. */
const segment = (hw: number, y: number, rise: number, n = 10): P2[] => { const R = (hw * hw + rise * rise) / (2 * rise), c = y + rise - R, a0 = Math.asin(hw / R); return Array.from({ length: n + 1 }, (_, i): P2 => { const a = -a0 + (2 * a0 * i) / n; return [Math.sin(a) * R, c + Math.cos(a) * R]; }); };

/** Tower of the Ponts Couverts: rubble walls with dressed corners, slits and a few windows, a steep tiled pyramid. Origin at the foot on the water. */
function tower(b: Build, p: PrefabParams): void {
  const S = 8.5, H = num(p, 'height', 19.5), seed = num(p, 'seed', 1), wall = b.tex('rock_wall_08', { tint: '#f4e2d8', scale: 1.2 }), quoin = sand(b), roof = b.tuv('clay_roof_tiles_02', { tint: '#c88c78' }), snow = snowOf(b), dark = b.pal('#1a1714', 0.8);
  b.wear = (x, y) => { const m = 0.5 + 0.5 * Math.sin(x * 2.1 + y * 0.9 + seed); return [Math.min(1, 0.6 * Math.exp(-Math.max(0, y) / 2.5) + 0.3 * m), 0.2 * m]; };
  b.box(wall, [S, H, S], [0, H / 2, 0], { skip: 'y' });
  // Quoins: bevelled close by, plain blocks from 60 m (they are stacked, so their tops and bottoms are hidden)
  const quoins = (fine: boolean): void => { for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) for (let y = 0; y < H - 0.4; y += 0.9) { const l = (Math.floor(y / 0.9) % 2 ? 0.9 : 0.55); b.box(quoin, [0.5 + (x * z > 0 ? l : 0), 0.42, 0.5 + (x * z > 0 ? 0 : l)], [x * (S / 2 - 0.2), y + 0.21, z * (S / 2 - 0.2)], fine ? { bevel: 0.03 } : { skip: 'yY' }); } };
  b.lod(0, 60, () => quoins(true)); b.ghost(() => b.lod(60, 1e9, () => quoins(false)));
  for (let f = 0; f < 4; f++) for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + (f % 2) * 0.3, y = 4 + f * 3.8, wide = f === 3 || (f === 2 && i % 2 === seed % 2); b.at([Math.sin((i / 4) * TAU) * (S / 2 + 0.01), 0, Math.cos((i / 4) * TAU) * (S / 2 + 0.01)], () => { b.plane(dark, wide ? 0.9 : 0.22, wide ? 1.3 : 1.4, [Math.sin(a) * 0.8, y, 0]); if (wide) b.box(quoin, [1.2, 0.2, 0.15], [Math.sin(a) * 0.8, y + 0.75, 0.05]); }, [0, (i / 4) * 360, 0]); }
  b.box(quoin, [S + 0.4, 0.4, S + 0.4], [0, H - 0.2, 0], { bevel: 0.05 });
  const R = 8.5, o = S / 2 + 0.45;
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU, c = ((i + 1) / 4) * TAU, P = (q: number, r: number, y: number): P3 => [Math.sin(q + TAU / 8) * r, y, Math.cos(q + TAU / 8) * r]; b.quad(roof, P(a, o * Math.SQRT2, H - 0.3), P(c, o * Math.SQRT2, H - 0.3), [0, H + R, 0], [0, H + R, 0]); b.quad(snow, P(a, o * 0.42 * Math.SQRT2, H + R * 0.58 + 0.02), P(c, o * 0.42 * Math.SQRT2, H + R * 0.58 + 0.02), [0, H + R + 0.05, 0], [0, H + R + 0.05, 0], { tones: [0.9, 0.9, 1, 1] }); }
  b.cyl(b.pal('#4a4440', 0.5, 0.6), 0.04, 1.6, [0, H + R + 0.7, 0], { seg: 4 }); b.sphere(b.pal('#6a5a40', 0.4, 0.7), 0.15, [0, H + R + 1.5, 0], { seg: 5 });
  b.wear = undefined;
  b.cbox('rock', [S, H, S], [0, H / 2, 0]); b.cmesh('rock', (q) => { const w = q.pal('#fff'); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + TAU / 8, c = ((i + 1) / 4) * TAU + TAU / 8, r = o * Math.SQRT2; q.quad(w, [Math.sin(a) * r, H - 0.3, Math.cos(a) * r], [Math.sin(c) * r, H - 0.3, Math.cos(c) * r], [0, H + R, 0], [0, H + R, 0]); } });
}

/** Low stone bridge across the water along x, arches of equal span. Origin at the water in the middle; the deck lies at 3.3 m. */
function bridge(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 42), W = num(p, 'width', 10), n = num(p, 'arches', 3), head = num(p, 'headroom', 2.9), pier = 1.8, span = (L - pier * (n - 1)) / n, deck = 3.3, st = sand(b, '#e8c8bc'), dark = b.tex('rock_wall_08', { tint: '#c9b8b0' }), snow = snowOf(b), iron = b.pal('#25272a', 0.5, 0.5);
  b.wear = (_x, y) => [Math.min(1, 0.7 * Math.exp(-Math.max(0, y + 0.5) / 1.2)), 0.1];
  const holes = Array.from({ length: n }, (_, i) => { const cx = -L / 2 + span / 2 + i * (span + pier); return segment(span / 2, 0.4, head - 0.4).map(([x, y]): P2 => [x + cx, y]).reverse(); });
  for (const g of [-1, 1]) b.extrude(st, [[-L / 2 - 2, -2.6], [L / 2 + 2, -2.6], [L / 2 + 2, deck], [-L / 2 - 2, deck]], 0.8, [0, 0, g * (W / 2 - 0.4)], { holes: holes.map((h) => [...h, [h[h.length - 1]![0], -1.5], [h[0]![0], -1.5]] as P2[]).map((h) => h.map(([x, y]): P2 => [x, Math.max(y, -1.4)])) });
  for (let i = 0; i < n; i++) { const cx = -L / 2 + span / 2 + i * (span + pier), seg = segment(span / 2, 0.4, head - 0.4, 12); for (let k = 0; k < seg.length - 1; k++) { const [x0, y0] = seg[k]!, [x1, y1] = seg[k + 1]!; b.quad(dark, [cx + x1, y1, -W / 2 + 0.8], [cx + x0, y0, -W / 2 + 0.8], [cx + x0, y0, W / 2 - 0.8], [cx + x1, y1, W / 2 - 0.8]); } b.opening([cx, head * 0.5, 0], [span - 2.5, head * 0.8]); }
  for (let i = 1; i < n; i++) { const x = -L / 2 + i * (span + pier) - pier / 2; b.box(dark, [pier, 3, W - 1.6], [x, -1.1, 0], { skip: 'y' }); for (const g of [-1, 1]) b.cyl(st, [pier / 2, 0.2], 1.6, [x, 0.3, g * (W / 2 + 0.3)], { seg: 4, rot: [0, 45, 0] }); }
  b.box(b.tex('cobblestone_floor_04', { tint: '#c8c0b8' }), [L + 4, 0.1, W - 1.4], [0, deck + 0.05, 0]);
  for (const g of [-1, 1]) { b.box(st, [L + 4, 0.95, 0.45], [0, deck + 0.47, g * (W / 2 - 0.25)], { bevel: 0.04 }); b.box(st, [L + 4.2, 0.14, 0.6], [0, deck + 1.0, g * (W / 2 - 0.25)], { bevel: 0.03 }); b.box(snow, [L + 4, 0.05, 0.5], [0, deck + 1.1, g * (W / 2 - 0.25)]); }
  for (const x of [-L / 2 + 2, L / 2 - 2]) for (const g of [-1, 1]) { b.cyl(iron, [0.08, 0.05], 3.6, [x, deck + 2.8, g * (W / 2 - 0.25)], { seg: 6 }); b.cyl(bulb(b), [0.12, 0.17], 0.35, [x, deck + 4.75, g * (W / 2 - 0.25)], { seg: 6 }); b.light({ type: 'point', pos: [x, deck + 4.6, g * (W / 2 - 0.25)], color: '#ffb866', intensity: 6, range: 14, bake: true }); }
  b.wear = undefined;
  b.cbox('rock', [L + 4, deck - head + 0.1, W], [0, (deck + head) / 2 + 0.05, 0]); for (const g of [-1, 1]) b.cbox('rock', [L + 4, 1.1, 0.5], [0, deck + 0.55, g * (W / 2 - 0.25)]);
  for (let i = 1; i < n; i++) b.cbox('rock', [pier + 0.4, head + 2.6, W + 0.4], [-L / 2 + i * (span + pier) - pier / 2, head / 2 - 1.3, 0]);
  for (let i = 0; i < n; i++) { const cx = -L / 2 + span / 2 + i * (span + pier); for (const g of [-1, 1]) b.cbox('rock', [span * 0.2, head * 0.5, W], [cx + g * span * 0.42, head * 0.75, 0]); }
}

/** Barrage Vauban: 120 m of sandstone across the Ill, thirteen arches at the water, a gallery with windows and the terrace on the roof. Along x, water flows along z. */
function barrage(b: Build): void {
  const L = 120, D = 12, n = 13, pierW = (L - n * 5.4) / (n + 1), aw = 5.4, ah = 3.7, H = 9.2, st = sand(b, '#f2cfc2'), st2 = sand(b, '#dcb4a8'), dark = b.pal('#1a1715', 0.9), snow = snowOf(b), iron = b.pal('#23262a', 0.5, 0.5);
  b.wear = (_x, y) => [Math.min(1, 0.8 * Math.exp(-Math.max(0, y + 0.4) / 1.5)), 0.12];
  const xs = Array.from({ length: n }, (_, i) => -L / 2 + pierW + aw / 2 + i * (aw + pierW)), glass = new Windows(b);
  for (const g of [-1, 1]) {
    const holes = xs.map((x) => [[x - aw / 2, -1.5], [x + aw / 2, -1.5], ...segment(aw / 2, 1.4, ah - 1.4, 8).map(([u, v]): P2 => [x + u, v])].reverse() as P2[]);
    b.extrude(st, [[-L / 2, -2.6], [L / 2, -2.6], [L / 2, H], [-L / 2, H]], 0.9, [0, 0, g * (D / 2 - 0.45)], { holes: holes.map((h) => h.map(([x, y]): P2 => [x, Math.max(-2.5, y)])) });
    b.at([0, 0, g * D / 2], () => { for (let i = 0; i < n; i++) { const x = xs[i]!; glass.add(1.3, 1.7, [x, 6.4, 0.02], 0, { panes: [2, 3], frame: '#e5ddd0', lit: i % 3 === 1, glow: 0.4 }); b.lod(0, 120, () => { b.box(st2, [1.9, 0.22, 0.25], [x, 5.4, 0.1], { bevel: 0.03 }); b.box(st2, [aw + 0.6, 0.45, 0.4], [x, ah + 0.05, 0.15], { bevel: 0.05 }); }); b.ghost(() => b.lod(120, 1e9, () => { b.box(st2, [1.9, 0.22, 0.25], [x, 5.4, 0.1], { skip: 'z' }); b.box(st2, [aw + 0.6, 0.45, 0.4], [x, ah + 0.05, 0.15], { skip: 'z' }); })); } b.box(st2, [L, 0.45, 0.5], [0, H - 0.2, 0.2], { bevel: 0.06 }); b.box(st2, [L, 0.3, 0.35], [0, 4.6, 0.15]); }, [0, g > 0 ? 0 : 180, 0]);
  }
  for (const x of xs) { const seg = segment(aw / 2, 1.4, ah - 1.4, 10); for (let k = 0; k < seg.length - 1; k++) { const [x0, y0] = seg[k]!, [x1, y1] = seg[k + 1]!; b.quad(st2, [x + x1, y1, -D / 2 + 0.9], [x + x0, y0, -D / 2 + 0.9], [x + x0, y0, D / 2 - 0.9], [x + x1, y1, D / 2 - 0.9]); } for (const g of [-1, 1]) b.box(st2, [0.05, 3.4, D - 1.8], [x + g * (aw / 2), -0.3, 0]); b.opening([x, ah / 2 - 0.1, 0], [aw - 0.6, ah - 0.6], [0, 0, 0]); }
  // The gallery floor and the roof terrace with its railing and a little snow
  b.box(st2, [L, 0.4, D - 1.8], [0, ah + 0.6, 0]); b.plane(dark, L - 2, 2.4, [0, 6.5, -D / 2 + 0.95], [0, 0, 0]);
  b.box(b.tex('concrete_pavers', { tint: '#b8aca2' }), [L, 0.2, D], [0, H + 0.1, 0]); b.box(snow, [L - 1, 0.04, D - 1], [0, H + 0.22, 0]);
  for (const g of [-1, 1]) { b.box(iron, [L, 0.06, 0.06], [0, H + 1.25, g * (D / 2 - 0.2)]); for (let i = 0; i <= 60; i++) b.box(iron, [0.04, 1.1, 0.04], [-L / 2 + i * 2, H + 0.75, g * (D / 2 - 0.2)]); }
  for (const x of [-30, 0, 30]) { b.box(st, [6, 3, 5], [x, H + 1.5, 0]); b.box(b.tuv('roof_slates_02', { tint: '#a8a6aa' }), [6.6, 0.3, 5.6], [x, H + 3.15, 0]); b.box(snow, [6.4, 0.06, 5.4], [x, H + 3.33, 0]); b.plane(dark, 1.2, 2.1, [x, H + 1.05, 2.51]); }
  glass.flush(); b.wear = undefined;
  for (let i = 0; i <= n; i++) { const x = -L / 2 + pierW / 2 + i * (aw + pierW); b.cbox('rock', [pierW, H + 2.6, D], [x, H / 2 - 1.3, 0]); }
  b.cbox('rock', [L, H - ah - 0.1, D], [0, (H + ah + 0.1) / 2, 0]); for (const x of xs) for (const g of [-1, 1]) b.cbox('rock', [0.8, 1.3, D], [x + g * (aw / 2 - 0.4), ah - 0.6, 0]);
  for (const g of [-1, 1]) b.cbox('metal', [L, 1.2, 0.1], [0, H + 0.8, g * (D / 2 - 0.2)]); for (const x of [-30, 0, 30]) b.cbox('rock', [6.6, 3.4, 5.6], [x, H + 1.7, 0]);
}

/** Palais Rohan: a palace of pale sandstone between Place du Château and the Ill. Origin at the middle of the river front, the river is at +z. */
function rohan(b: Build): void {
  const L = 80, D = 17, H = 15.5, st = sand(b, '#fbe6d6'), st2 = sand(b, '#f0d2c0'), slate = b.tuv('roof_slates_02', { tint: '#a9a8b0' }), snow = snowOf(b), glass = new Windows(b), dark = b.pal('#1c1b1c', 0.6);
  const wing = (len: number, depth: number): void => {
    b.box(st, [len, H, depth], [0, H / 2, -depth / 2], { skip: 'y' });
    const n = Math.round(len / 3.6);
    for (const g of [1, -1]) b.at([0, 0, g > 0 ? 0 : -depth], () => {
      for (let i = 0; i < n; i++) { const x = -len / 2 + (len * (i + 0.5)) / n; glass.add(1.6, 3.6, [x, 3.6, 0.03], 0, { panes: [2, 4], frame: '#eee8dc', lit: i % 4 === 1, glow: 0.5 }); glass.add(1.6, 3.4, [x, 10.2, 0.03], 0, { panes: [2, 4], frame: '#eee8dc', lit: i % 5 === 2, glow: 0.5 }); b.box(st2, [2.2, 0.3, 0.3], [x, 8.3, 0.15], { bevel: 0.04 }); b.box(st2, [2.3, 0.5, 0.35], [x, 12.4, 0.18], { bevel: 0.04 }); if (i % 2 === 0) b.box(st2, [0.7, H - 2, 0.25], [x - len / n / 2, H / 2, 0.12]); }
      b.box(st2, [len, 0.6, 0.7], [0, H - 0.3, 0.3], { bevel: 0.1 }); b.box(st2, [len, 0.5, 0.5], [0, 1.0, 0.2]); b.box(st2, [len, 0.3, 0.45], [0, 7.4, 0.2]);
    }, [0, g > 0 ? 0 : 180, 0]);
    // Mansard roof of slate
    b.quad(slate, [-len / 2, H, 0.3], [len / 2, H, 0.3], [len / 2 - 2, H + 4.6, -depth / 2 + 2.2], [-len / 2 + 2, H + 4.6, -depth / 2 + 2.2]); b.quad(slate, [len / 2, H, -depth - 0.3], [-len / 2, H, -depth - 0.3], [-len / 2 + 2, H + 4.6, -depth / 2 - 2.2], [len / 2 - 2, H + 4.6, -depth / 2 - 2.2]);
    b.quad(slate, [-len / 2 + 2, H + 4.6, -depth / 2 + 2.2], [len / 2 - 2, H + 4.6, -depth / 2 + 2.2], [len / 2 - 2, H + 4.6, -depth / 2 - 2.2], [-len / 2 + 2, H + 4.6, -depth / 2 - 2.2]);
    b.quad(snow, [-len / 2 + 2, H + 4.65, -depth / 2 + 2.2], [len / 2 - 2, H + 4.65, -depth / 2 + 2.2], [len / 2 - 2, H + 4.65, -depth / 2 - 2.2], [-len / 2 + 2, H + 4.65, -depth / 2 - 2.2]);
    for (const g of [-1, 1]) b.quad(slate, [g * len / 2, H, g > 0 ? 0.3 : -depth - 0.3], [g * len / 2, H, g > 0 ? -depth - 0.3 : 0.3], [g * (len / 2 - 2), H + 4.6, g > 0 ? -depth / 2 - 2.2 : -depth / 2 + 2.2], [g * (len / 2 - 2), H + 4.6, g > 0 ? -depth / 2 + 2.2 : -depth / 2 - 2.2]);
    for (let i = 0; i < Math.round(len / 7); i++) { const x = -len / 2 + 3.5 + i * 7; b.box(st, [1.4, 2, 1], [x, H + 1.6, -0.4]); b.plane(dark, 0.8, 1.2, [x, H + 1.5, 0.11]); }
    b.cbox('rock', [len, H + 4.6, depth], [0, (H + 4.6) / 2, -depth / 2]);
  };
  wing(L, D);
  // Central pavilion on the river with columns and a pediment
  b.box(st2, [16, H + 1.2, 1.6], [0, (H + 1.2) / 2, 0.8], { skip: 'y' });
  for (let i = 0; i < 4; i++) b.cyl(st, 0.45, 11.5, [-4.5 + i * 3, 7.6, 2.0], { seg: 12 });
  b.extrude(st, [[-8.4, 0], [8.4, 0], [0, 3.2]], 1.8, [0, H + 1.2, 0.9]);
  b.at([-L / 2 + 8, 0, -D], () => wing(16, 26), [0, 0, 0]); b.at([L / 2 - 8, 0, -D], () => wing(16, 26), [0, 0, 0]);
  // Screen wall and portal towards Place du Château
  b.box(st, [L - 32, 7, 1.2], [0, 3.5, -D - 26 + 0.6], { c: 'rock' }); b.box(st2, [8, 10, 2], [0, 5, -D - 26 + 0.6], { c: 'rock' }); b.extrude(dark, [[-2, 0], [2, 0], [2, 4.5], ...segment(2, 4.5, 1.2, 6).reverse().slice(1, -1), [-2, 4.5]], 0.1, [0, 0, -D - 26 - 0.45]);
  // Terrace on the river with its balustrade
  b.box(b.tex('concrete_pavers', { tint: '#c4b8ac' }), [L, 0.15, 6], [0, 0.08, 3]); for (let i = 0; i < 100; i++) b.cyl(st, [0.12, 0.09], 0.8, [-L / 2 + 0.4 + i * 0.8, 0.55, 5.8], { seg: 6 }); b.box(st2, [L, 0.2, 0.4], [0, 1.05, 5.8]); b.cbox('rock', [L, 1.1, 0.4], [0, 0.55, 5.8]);
  glass.flush();
}

/** Lights of the great Christmas tree: chains in a spiral, a star on the top, a fence around the foot. Put it over a spruce of the same height. */
function treeLights(b: Build, p: PrefabParams): void {
  const H = num(p, 'height', 28), k = bulb(b, 14), gold = b.pal('#f3d27a', 0.3, 0.8, { color: '#ffd27a', k: 6 }), red = b.pal('#a81c1c', 0.4, 0.2);
  b.shadow(false, () => {
    // Past 70 m every other bulb, a little larger: the chains read the same, at half the cost
    for (let c = 0; c < 3; c++) for (let i = 0; i < 260; i++) { const t = i / 260, y = 2 + t * (H - 4), r = (1 - t) * H * 0.22 + 0.3, a = t * TAU * 7 + (c * TAU) / 3; b.lod(0, 70, () => b.box(k, [0.14, 0.14, 0.14], [Math.sin(a) * r, y, Math.cos(a) * r])); if (i % 2) b.lod(70, 260, () => b.box(k, [0.18, 0.18, 0.18], [Math.sin(a) * r, y, Math.cos(a) * r])); }
    for (let i = 0; i < 60; i++) { const t = (i * 0.618) % 1, y = 3 + t * (H - 6), r = (1 - t) * H * 0.2, a = i * 2.4; b.lod(0, 70, () => b.sphere(i % 3 ? red : gold, 0.22, [Math.sin(a) * r, y, Math.cos(a) * r], { seg: 6 })); b.lod(70, 1e9, () => b.sphere(i % 3 ? red : gold, 0.22, [Math.sin(a) * r, y, Math.cos(a) * r], { seg: 4 })); }
  });
  b.at([0, H + 0.6, 0], () => { for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; b.box(gold, [0.25, 1.4, 0.15], [Math.sin(a) * 0.6, Math.cos(a) * 0.6, 0], { rot: [0, 0, (-a * 180) / Math.PI] }); } b.sphere(gold, 0.35, [0, 0, 0], { seg: 8 }); });
  // A low fence round the foot of the tree: posts, two rails and pickets between them, and the presents piled inside it under the branches
  const wood = b.timber('#6f4e32'), R = 7.2, N = 32, step = TAU / N;
  for (const y of [0.4, 0.92]) b.tube(wood, Array.from({ length: 64 }, (_, i): P3 => { const a = (i / 64) * TAU; return [Math.sin(a) * R, y, Math.cos(a) * R]; }), 0.045, { seg: 4, closed: true });
  for (let i = 0; i < N; i++) { const a = i * step, deg = (a * 180) / Math.PI; b.box(wood, [0.13, 1.08, 0.13], [Math.sin(a) * R, 0.54, Math.cos(a) * R], { rot: [0, deg, 0] }); b.box(wood, [0.19, 0.05, 0.19], [Math.sin(a) * R, 1.1, Math.cos(a) * R], { rot: [0, deg, 0], bevel: 0.015 }); }
  b.lod(0, 90, () => { for (let i = 0; i < N; i++) for (let j = 1; j < 4; j++) { const a = (i + j / 4) * step; b.box(wood, [0.075, 0.78, 0.025], [Math.sin(a) * R, 0.58, Math.cos(a) * R], { rot: [0, (a * 180) / Math.PI + 90, 0], skip: 'yY' }); } });
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; b.cbox('wood', [2.9, 1.1, 0.14], [Math.sin(a) * R, 0.55, Math.cos(a) * R], [0, (a * 180) / Math.PI + 90, 0]); }
  const WRAP = ['#9c1f24', '#1f4a7a', '#e8e0cc', '#2f5a34', '#b8862c', '#7a1830'], RIB = ['#e2c06a', '#e8e4da', '#b51f26'];
  for (let i = 0; i < 11; i++) {
    const a = i * 2.18 + 0.4, r = 4.5 + ((i * 37) % 10) / 8, w = 0.55 + ((i * 53) % 7) / 10, h = 0.4 + ((i * 29) % 6) / 9, d = w * (0.75 + ((i * 17) % 5) / 10), x = Math.sin(a) * r, z = Math.cos(a) * r, rot: P3 = [0, (a * 180) / Math.PI + i * 23, 0];
    const paper = b.pal(WRAP[i % WRAP.length]!, 0.55), rib = b.pal(RIB[i % RIB.length]!, 0.35, RIB[i % RIB.length] === '#e2c06a' ? 0.7 : 0);
    b.at([x, 0, z], () => { b.box(paper, [w, h, d], [0, h / 2, 0], { bevel: 0.02 }); b.box(rib, [w + 0.02, h + 0.02, 0.09], [0, h / 2 + 0.005, 0], { skip: 'y' }); b.box(rib, [0.09, h + 0.02, d + 0.02], [0, h / 2 + 0.005, 0], { skip: 'y' }); b.box(rib, [w + 0.02, 0.015, 0.09], [0, h + 0.012, 0]); b.box(rib, [0.09, 0.015, d + 0.02], [0, h + 0.012, 0]); for (const g of [-1, 1]) b.box(rib, [0.2, 0.09, 0.05], [g * 0.09, h + 0.06, 0], { rot: [0, 0, g * 30] }); }, rot);
  }
  b.light({ type: 'point', pos: [0, H * 0.4, 0], color: '#ffbb66', intensity: 40, range: 40, bake: true, realtime: true });
  b.ccyl('foliage', H * 0.2, H * 0.8, [0, H * 0.45, 0]);
}

/** Garland across a lane: a wire with warm bulbs and hanging stars. */
function garland(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 11), sag = num(p, 'sag', 0.6), stars = num(p, 'stars', 3), w = b.pal('#15171a', 0.7), k = bulb(b, 12), at = (t: number): P3 => [(t - 0.5) * L, -sag * 4 * t * (1 - t), 0], n = Math.round(L / 0.35);
  b.shadow(false, () => {
    b.tube(w, Array.from({ length: 13 }, (_, i) => at(i / 12)), 0.012, { seg: 4 });
    for (let i = 1; i < n; i++) { const q = at(i / n); b.lod(0, 16, () => b.sphere(k, 0.045, [q[0], q[1] - 0.06, 0], { seg: 4 })); if (i % 2) b.lod(16, 45, () => b.box(k, [0.11, 0.11, 0.11], [q[0], q[1] - 0.06, 0])); }
    // Far off the bulbs run together into a glowing thread
    b.lod(45, 300, () => b.tube(k, Array.from({ length: 13 }, (_, i): P3 => { const q = at(i / 12); return [q[0], q[1] - 0.06, 0]; }), 0.035, { seg: 3 }));
    for (let s = 0; s < stars; s++) { const t = (s + 0.5) / stars, q = at(t), R = 0.55, cy = q[1] - 1.0; b.tube(w, [q, [q[0], cy + R, 0]], 0.01, { seg: 3 }); const pts: P3[] = Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * TAU, r = i % 2 ? R * 0.45 : R; return [q[0] + Math.sin(a) * r, cy + Math.cos(a) * r, 0]; }); b.tube(k, pts, 0.035, { seg: 4 }); b.lod(0, 20, () => { for (const pt of pts) b.sphere(k, 0.05, pt, { seg: 4 }); }); }
  });
  for (let i = 0; i < 4; i++) b.cbar('metal', at(i / 4), at((i + 1) / 4), 0.02);
  b.light({ type: 'point', pos: [0, -sag - 0.6, 0], color: '#ffb45e', intensity: 4, range: 12, bake: true });
}

/** Tour boat with a long glass roof, moored or under way. Along x. */
function boat(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 24), W = 4.6, hull = b.pal(['#e8e6e0', '#2d3e52'][num(p, 'seed', 1) % 2]!, 0.4, 0.1), deck = b.pal('#3b3d40', 0.7), glass = b.pal('#2a3238', 0.05, 0.4), frame = b.pal('#c9ccce', 0.35, 0.7), seat = b.pal('#6a2a26', 0.7);
  b.extrude(hull, [[-L / 2, -0.6], [L / 2 - 1.4, -0.6], [L / 2, 0.2], [L / 2, 0.9], [-L / 2 + 0.3, 0.9], [-L / 2, 0.5]], W, [0, 0, 0], { rot: [0, 0, 0], bevel: 0.08, c: 'plastic' });
  b.box(deck, [L - 1, 0.1, W - 0.4], [-0.3, 0.95, 0]);
  b.grid(glass, 12, 6, (u, v) => { const x = -L / 2 + 1 + u * (L - 3.4), a = (v - 0.5) * Math.PI; return [x, 1.0 + Math.cos(a) * 1.15, Math.sin(a) * (W / 2 - 0.15)]; });
  for (let i = 0; i <= 8; i++) { const x = -L / 2 + 1 + (i * (L - 3.4)) / 8; b.tube(frame, Array.from({ length: 9 }, (_, k): P3 => { const a = (k / 8 - 0.5) * Math.PI; return [x, 1.0 + Math.cos(a) * 1.17, Math.sin(a) * (W / 2 - 0.13)]; }), 0.04, { seg: 4 }); }
  for (let i = 0; i < 8; i++) for (const g of [-1, 1]) b.box(seat, [0.5, 0.5, 1.4], [-L / 2 + 2 + i * ((L - 5) / 8), 1.25, g * 0.9]);
  b.cbox('plastic', [L, 2.4, W], [0, 1.0, 0]);
}

/** Lock of Petite France: two chamber walls along x with the gates open against them. Origin in the middle of the chamber at the water. */
function lock(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 30), W = num(p, 'width', 14), top = num(p, 'top', QUAY.top), st = b.tex('rock_wall_08', { tint: '#ecd8cc', scale: 1.2 }), wood = b.timber('#4a3a2e'), iron = b.pal('#202326', 0.5, 0.5), snow = snowOf(b), F = W / 2 - QUAY.face, T = QUAY.depth, gh = Math.min(3.6, top + 0.5);
  for (const g of [-1, 1]) {
    // Chamber walls of dressed stone straight down into the water, the gates folded flat against them
    b.wear = (x, y) => [Math.min(1, 0.8 * Math.exp(-Math.max(0, y - 0.1) / 0.35) + 0.12 * (0.5 + 0.5 * Math.sin(x * 1.7 + y * 2.3))), 0.12];
    b.box(st, [L, top + 3, T], [0, (top - 3) / 2, g * (F + T / 2)], { skip: g > 0 ? 'Zy' : 'zy' }); b.wear = undefined;
    b.box(st, [L, 0.25, 0.6], [0, top + 0.05, g * (F + 0.2)], { bevel: 0.05 }); b.box(snow, [L - 0.2, 0.03, 0.4], [0, top + 0.19, g * (F + 0.3)]);
    for (const e of [-1, 1]) { b.box(wood, [W / 2 - 1.2, gh, 0.35], [e * (L / 2 - 0.4) - e * (W / 4), gh / 2 - 0.7, g * (F - 0.2)], {}); b.box(wood, [0.24, 0.24, 4.6], [e * (L / 2 - 0.4) - e * (W / 2 - 1.2) + e * 0.9, top + 0.95, g * (F + 1.9)], { rot: [0, g * e * 30, 0], bevel: 0.03 }); b.box(wood, [0.2, 0.95, 0.2], [e * (L / 2 - 0.4) - e * (W / 2 - 1.2), top + 0.47, g * (F + 0.5)]); b.cyl(iron, 0.35, 0.7, [e * (L / 2 - 1.5), top + 0.4, g * (F + 1.4)], { seg: 8 }); }
    for (let i = 0; i <= Math.round(L / 2); i++) b.box(iron, [0.05, 1.0, 0.05], [-L / 2 + i * 2, top + 0.5, g * (W / 2 + 0.2)]); b.box(iron, [L, 0.06, 0.06], [0, top + 1.0, g * (W / 2 + 0.2)]);
    b.cbox('rock', [L, top + 3, T], [0, (top - 3) / 2, g * (F + T / 2)]); for (const e of [-1, 1]) b.cbox('wood', [W / 2 - 1.2, gh, 0.4], [e * (L / 2 - 0.4) - e * (W / 4), gh / 2 - 0.7, g * (F - 0.2)]); b.cbox('metal', [L, 1, 0.1], [0, top + 0.5, g * (W / 2 + 0.2)]);
  }
}

/** Quay wall: dressed sandstone blocks from below the bed to a coping at street level, the water line dark and green. Along x, the face looks along +Z with its
 *  foot at the water surface, the wall reaches DEPTH back into the bank and hides the slope of the ground. */
export const QUAY = { depth: 2.1, top: 3.12, face: 1.9 } as const;
function quay(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 20), T = QUAY.depth, top = num(p, 'top', QUAY.top), st = b.tex('rock_wall_08', { tint: ['#f0dcd0', '#e8d4cc', '#f4e2d6'][num(p, 'seed', 1) % 3]!, scale: 1.2 }), cap = sand(b, '#ecd6ca'), snow = snowOf(b), iron = b.pal('#23262a', 0.5, 0.5);
  b.wear = (x, y) => { const m = 0.5 + 0.5 * Math.sin(x * 1.7 + y * 2.3); return [Math.min(1, 0.8 * Math.exp(-Math.max(0, y - 0.1) / 0.35) + 0.12 * m), 0.12]; };
  b.box(st, [L, top + 3.0, T], [0, (top - 3.0) / 2, -T / 2], { skip: 'zy' });
  b.wear = undefined;
  b.lod(0, 60, () => b.box(cap, [L, 0.22, 0.5], [0, top + 0.03, -0.17], { bevel: 0.04 })); b.ghost(() => b.lod(60, 1e9, () => b.box(cap, [L, 0.22, 0.5], [0, top + 0.03, -0.17], { skip: 'zy' }))); b.box(snow, [L - 0.2, 0.03, 0.3], [0, top + 0.155, -0.25]);
  // Mooring rings and a ladder now and then
  b.shadow(false, () => b.lod(0, 60, () => { for (let x = -L / 2 + 4; x < L / 2 - 2; x += 9) { b.tube(iron, Array.from({ length: 9 }, (_, i): P3 => [x + Math.cos((i / 8) * TAU) * 0.14, top - 1.2 + Math.sin((i / 8) * TAU) * 0.14, 0.04]), 0.02, { seg: 3, closed: true }); } if (L > 14) for (let i = 0; 0.2 + i * 0.32 < top - 0.1; i++) b.box(iron, [0.5, 0.04, 0.04], [L / 2 - 3, 0.2 + i * 0.32, 0.18]); }));
  b.cbox('rock', [L, top + 3.0, T], [0, (top - 3.0) / 2, -T / 2]);
}

/** Swing bridge of Petite France: a steel deck on a pivot at one bank. Along z across the channel. */
function swing(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 18), W = 3.2, y = num(p, 'deck', 3.3), steel = b.pal('#3f4c58', 0.45, 0.6), plank = b.timber('#8a7058'), snow = snowOf(b);
  b.box(steel, [W, 0.5, L], [0, y - 0.3, 0], { bevel: 0.04 }); b.box(plank, [W - 0.2, 0.08, L], [0, y, 0]); b.box(snow, [W - 0.4, 0.03, L - 1], [0, y + 0.06, 0]);
  for (const g of [-1, 1]) { b.box(steel, [0.08, 0.08, L], [g * (W / 2 - 0.05), y + 1.1, 0]); for (let i = 0; i <= L; i += 1) b.box(steel, [0.05, 1.1, 0.05], [g * (W / 2 - 0.05), y + 0.55, -L / 2 + i]); for (let i = 0; i < L; i += 2) b.box(steel, [0.06, 1.4, 0.06], [g * (W / 2 - 0.05), y + 0.55, -L / 2 + i + 1], { rot: [45, 0, 0] }); }
  b.cyl(steel, 1.0, y - 0.7, [0, (y - 0.7) / 2, L / 2 - 1.2], { seg: 12 });
  b.cbox('metal', [W, 0.6, L], [0, y - 0.25, 0]); for (const g of [-1, 1]) b.cbox('metal', [0.1, 1.2, L], [g * (W / 2 - 0.05), y + 0.6, 0]);
}

export const TOWN_PREFABS = [
  def('sx_pctower', ['Tower of the Ponts Couverts', 'Ponts Couverts kulesi'], 'structure', [pNum('height', ['Height', 'Yükseklik'], 19.5, 12, 26, 0.5), pSeed()], tower, ['strasbourg']),
  def('sx_bridge', ['Low stone bridge', 'Alçak taş köprü'], 'structure', [pNum('length', ['Length', 'Uzunluk'], 42, 10, 80, 0.5), pNum('width', ['Width', 'Genişlik'], 10, 4, 20, 0.5), pNum('arches', ['Arches', 'Kemer'], 3, 1, 5), pNum('headroom', ['Headroom', 'Kemer yüksekliği'], 2.9, 2, 4, 0.1)], bridge, ['strasbourg']),
  def('sx_barrage', ['Barrage Vauban', 'Vauban Barajı'], 'structure', [], (b: Build) => barrage(b), ['landmark', 'strasbourg']),
  def('sx_rohan', ['Palais Rohan', 'Rohan Sarayı'], 'structure', [], (b: Build) => rohan(b), ['strasbourg']),
  def('sx_treelights', ['Lights of a Christmas tree', 'Noel ağacı ışıkları'], 'light', [pNum('height', ['Height', 'Yükseklik'], 28, 6, 32, 0.5)], treeLights, ['strasbourg', 'christmas']),
  def('sx_garland', ['Garland with stars', 'Yıldızlı ışık zinciri'], 'light', [pNum('length', ['Length', 'Uzunluk'], 11, 3, 30, 0.1), pNum('sag', ['Sag', 'Sarkma'], 0.6, 0, 3, 0.1), pNum('stars', ['Stars', 'Yıldız'], 3, 0, 8)], garland, ['strasbourg', 'christmas']),
  def('sx_boat', ['Tour boat', 'Gezi teknesi'], 'vehicle', [pNum('length', ['Length', 'Uzunluk'], 24, 10, 30, 0.5), pSeed()], boat, ['strasbourg']),
  def('sx_lock', ['Canal lock', 'Kanal havuzu'], 'structure', [pNum('length', ['Length', 'Uzunluk'], 30, 10, 50, 0.5), pNum('width', ['Width', 'Genişlik'], 14, 6, 20, 0.5), pNum('top', ['Top over the water', 'Su üstü yükseklik'], 3.12, 1, 4, 0.01)], lock, ['strasbourg']),
  def('sx_swing', ['Swing bridge', 'Döner köprü'], 'structure', [pNum('length', ['Length', 'Uzunluk'], 18, 8, 30, 0.5), pNum('deck', ['Deck over the water', 'Su üstü güverte'], 3.3, 1.5, 4, 0.01)], swing, ['strasbourg']),
  def('sx_quay', ['Quay wall', 'Rıhtım duvarı'], 'structure', [pNum('length', ['Length', 'Uzunluk'], 20, 2, 40, 0.5), pNum('top', ['Top over the water', 'Su üstü yükseklik'], 3.12, 1, 4, 0.01), pSeed()], quay, ['strasbourg']),
];

/** Hut of the Christmas market: planks, a counter with warm light, a fir garland and snow on the roof. Front at +Z. */
function chalet(b: Build, p: PrefabParams): void {
  const W = 3.2, D = 2.4, H = 2.5, seed = num(p, 'seed', 1), wood = b.tuv('weathered_planks', { tint: ['#a8835e', '#8f6c4c', '#b8946a'][seed % 3]! }), roof = b.tuv('wood_planks_grey', { tint: '#7a6a5a' }), snow = snowOf(b), fir = b.pal('#22351e', 0.9), glow = b.pal('#ffd9a8', 0.5, 0, { color: '#ffb766', k: 3.5 }), k = bulb(b, 10);
  b.box(wood, [W, H, D], [0, H / 2, -D / 2], { skip: 'Z' }); b.box(wood, [W, 1.0, 0.1], [0, 0.5, -0.05]); b.box(glow, [W - 0.3, 1.2, 0.05], [0, 1.6, -0.9]); b.box(wood, [W + 0.2, 0.08, 0.6], [0, 1.02, 0.2]);
  for (const g of [-1, 1]) b.quad(roof, g > 0 ? [W / 2 + 0.3, H, 0.6] : [-W / 2 - 0.3, H + 1.1, -D / 2], g > 0 ? [W / 2 + 0.3, H + 1.1, -D / 2] : [-W / 2 - 0.3, H, 0.6], g > 0 ? [-W / 2 - 0.3, H + 1.1, -D / 2] : [W / 2 + 0.3, H, 0.6], g > 0 ? [-W / 2 - 0.3, H, 0.6] : [W / 2 + 0.3, H + 1.1, -D / 2]);
  b.quad(snow, [-W / 2 - 0.3, H + 0.05, 0.6], [W / 2 + 0.3, H + 0.05, 0.6], [W / 2 + 0.3, H + 1.15, -D / 2], [-W / 2 - 0.3, H + 1.15, -D / 2]); b.quad(roof, [W / 2 + 0.3, H, -D - 0.6], [-W / 2 - 0.3, H, -D - 0.6], [-W / 2 - 0.3, H + 1.1, -D / 2], [W / 2 + 0.3, H + 1.1, -D / 2]);
  b.extrude(wood, [[-D / 2 - 0.6, 0], [D / 2 + 0.6, 0], [0, 1.1]], 0.05, [0, H, -D / 2], { rot: [0, 90, 0], caps: 3 }); b.at([W, 0, 0], () => b.extrude(wood, [[-D / 2 - 0.6, 0], [D / 2 + 0.6, 0], [0, 1.1]], 0.05, [-W, H, -D / 2], { rot: [0, 90, 0] }));
  b.tube(fir, [[-W / 2 - 0.2, H - 0.1, 0.62], [0, H - 0.35, 0.65], [W / 2 + 0.2, H - 0.1, 0.62]], 0.1, { seg: 5 }); for (let i = 0; i < 14; i++) b.box(k, [0.05, 0.05, 0.05], [-W / 2 + (i / 13) * W, H - 0.2 - 0.18 * Math.sin((i / 13) * Math.PI), 0.72]);
  b.light({ type: 'point', pos: [0, 1.8, 0.8], color: '#ffb766', intensity: 2.5, range: 7, bake: true });
  b.cbox('wood', [W + 0.6, H + 1.1, D + 1.2], [0, (H + 1.1) / 2, -D / 2]);
}
/** The Vosges in the west and the Black Forest in the east, 20 to 50 km away, as a ring of hazy ridges just under 4 km out, a twelfth of the ring per part so
 *  that a view leaves out the rest. Heights give the angles one sees from the city: 1 to 2 degrees, the Rhine plain to the north and south stays flat. */
const ranges = new WeakMap<object, THREE.MeshStandardMaterial>();
function far(b: Build, part: number): void {
  let m = ranges.get(b.ctx); if (!m) { m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1 }); m.name = 'sx-ranges'; if (!b.dry && b.ctx.patch) m = b.ctx.patch(m, { triplanar: false }); ranges.set(b.ctx, m); }
  const s = { ...b.custom('sx-ranges', m, 'none'), vc: true }, R0 = 3150, R1 = 3850, nA = 24, nR = 5;
  const n1 = (x: number): number => { const v = Math.sin(x * 12.9898) * 43758.5453; return v - Math.floor(v); }, smooth = (x: number): number => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return n1(i) * (1 - u) + n1(i + 1) * u; };
  const bump = (a: number, c: number, w: number): number => { let d = Math.abs(a - c) % 360; d = Math.min(d, 360 - d); return Math.exp(-((d / w) ** 2)); };
  // Degrees above the horizon by true bearing: the long wall of the Vosges with Champ du Feu and the Donon, the Black Forest with the Hornisgrinde
  const angle = (a: number): number => 0.12 + 1.05 * bump(a, 262, 52) + 0.45 * bump(a, 238, 14) + 0.3 * bump(a, 268, 9) + 1.25 * bump(a, 112, 40) + 0.45 * bump(a, 100, 10) + 0.3 * bump(a, 150, 12) + 0.25 * (smooth(a / 4) - 0.5) * (bump(a, 262, 60) + bump(a, 112, 50)) + 0.12 * (smooth(a / 1.3 + 50) - 0.5);
  const P: number[] = [], C: number[] = [], N: number[] = [], I: number[] = [], W = nA + 1;
  const at = (i: number, j: number): [number, number, number] => { const a = (part * 30 + (i / nA) * 30), r = (a * Math.PI) / 180, t = j / nR, d = R0 + (R1 - R0) * t, top = Math.tan((angle(a - 15) * Math.PI) / 180) * R1 + 20, y = -45 + (top + 45) * (t < 1 ? 0.55 * t + 0.45 * t ** 3 : 1) * (0.92 + 0.16 * smooth(a / 2 + j * 3)); return [Math.sin(r) * d, y, -Math.cos(r) * d]; };
  for (let j = 0; j <= nR; j++) for (let i = 0; i <= nA; i++) { const p = at(i, j); P.push(...p); const k = j / nR, hi = Math.max(0, p[1] - 70) / 120; C.push(0.2 + 0.05 * k + 0.25 * hi, 0.22 + 0.05 * k + 0.25 * hi, 0.27 + 0.04 * k + 0.25 * hi); }
  const v = (i: number, j: number): THREE.Vector3 => new THREE.Vector3(...at(Math.min(nA, Math.max(0, i)), Math.min(nR, Math.max(0, j))));
  for (let j = 0; j <= nR; j++) for (let i = 0; i <= nA; i++) { const n = v(i, j + 1).sub(v(i, j - 1)).cross(v(i + 1, j).sub(v(i - 1, j))).normalize(); if (n.y < 0) n.negate(); N.push(n.x, n.y, n.z); }
  for (let j = 0; j < nR; j++) for (let i = 0; i < nA; i++) { const a = j * W + i; I.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  b.shadow(false, () => b.mesh(s, P, N, I, undefined, 1, C));
}
TOWN_PREFABS.push(def('sx_far', ['Vosges and Black Forest', 'Vosges Dağları ve Kara Orman'], 'structure', [pNum('part', ['Part', 'Parça'], 0, 0, 11)], (b, p) => far(b, num(p, 'part', 0)), ['strasbourg']));
TOWN_PREFABS.push(def('sx_chalet', ['Christmas market hut', 'Noel pazarı kulübesi'], 'urban', [pSeed()], chalet, ['strasbourg', 'christmas']));
