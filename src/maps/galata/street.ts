// Things in the lanes: strings of bulbs, washing across the street, café tables, a simit cart, cats, the wall fountain, gulls, the little mosque, the Kamondo stairs.
import type { PrefabParams } from '../../core/types';
import { arcPts, flag, num, pick, xform, type Build, type P2, type P3, type Surf } from '../../world/prefabs/urban/lib/build';
import { def, pBool, pLit, pNum, pSeed } from '../../world/prefabs/urban/lib/def';
import { Windows } from '../../world/prefabs/urban/lib/glass';
import { laundry } from './houses';

const bulb = (b: Build, k = 11): Surf => b.pal('#ffdba6', 0.4, 0, { color: '#ffc173', k });

/** String of bulbs along x between two walls. */
function bulbs(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 8), sag = num(p, 'sag', 0.5), w = b.pal('#15171a', 0.7), at = (t: number): P3 => [(t - 0.5) * L, -sag * 4 * t * (1 - t), 0], n = Math.max(4, Math.round(L / 0.55)), s = bulb(b);
  b.shadow(false, () => { b.tube(w, Array.from({ length: 11 }, (_, i) => at(i / 10)), 0.01, { seg: 4 }); for (let i = 1; i < n; i++) { const q = at(i / n); b.lod(0, 60, () => { b.cyl(w, 0.02, 0.06, [q[0], q[1] - 0.04, 0], { seg: 6 }); b.sphere(s, [0.042, 0.055, 0.042], [q[0], q[1] - 0.11, 0], { seg: 8 }); }); b.lod(60, 260, () => b.box(s, [0.1, 0.1, 0.1], [q[0], q[1] - 0.1, 0])); } });
  for (let i = 0; i < 4; i++) b.cbar('metal', at(i / 4), at((i + 1) / 4), 0.02);
  b.light({ type: 'point', pos: [0, -sag - 0.3, 0], color: '#ffb45e', intensity: 4, range: 11, bake: true });
}
function washing(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 8); b.lod(0, 170, () => laundry(b, [-L / 2, 0, 0], [L / 2, 0, 0], num(p, 'seed', 1), 1.05)); b.cbar('fabric', [-L / 2 + 0.3, -L * 0.03, 0], [L / 2 - 0.3, -L * 0.03, 0], 0.04);
}
/** Frame of iron with bulbs on posts: the gates of this map. */
function frame(b: Build, p: PrefabParams): void {
  const w = num(p, 'width', 5), h = num(p, 'height', 3.4), y = num(p, 'raise', 1), iron = b.pal('#1b1e20', 0.5, 0.6), s = bulb(b, 15), post = 0.09;
  for (const g of [-1, 1]) { b.box(iron, [post, h + y + 0.1, post], [g * (w / 2 + post / 2), (h + y) / 2, 0], { bevel: 0.01, c: 'metal' }); b.box(iron, [0.7, 0.05, 0.7], [g * (w / 2 + 0.05), 0.03, 0], { bevel: 0.01 }); for (const e of [-1, 1]) b.tube(iron, [[g * (w / 2 + 0.05), Math.min(0.9, h / 2 + y), 0], [g * (w / 2 + 0.05), 0.05, e * 0.42]], 0.016, { seg: 5 }); }
  b.box(iron, [w + post * 2, post, post], [0, h + y + post / 2, 0], { bevel: 0.01, c: 'metal' }); if (y > 0.3) b.box(iron, [w, post, post], [0, y - post / 2, 0], { bevel: 0.01, c: 'metal' });
  // Scrolls above the beam, like the light frames over the lanes
  b.lod(0, 90, () => { for (const g of [-1, 1]) { b.tube(iron, Array.from({ length: 22 }, (_, i): P3 => { const a = (i / 21) * Math.PI * 3.1, r = 0.34 * (1 - i / 26); return [g * (w * 0.27 + Math.cos(a) * r), h + y + 0.42 + Math.sin(a) * r, 0]; }), 0.014, { seg: 5 }); } b.tube(iron, arcPts(0, h + y + 0.08, w * 0.17, 0, 180, 12).map(([x, q]): P3 => [x, h + y + 0.08 + (q - h - y - 0.08) * 0.75, 0]), 0.016, { seg: 5 }); });
  const n = Math.round(w / 0.3), m = Math.round(h / 0.3), dot = (x: number, q: number): void => { for (const z of [-1, 1]) b.box(s, [0.05, 0.05, 0.03], [x, q, z * (post / 2 + 0.014)]); };
  for (let i = 0; i <= n; i++) { dot(-w / 2 + (w * i) / n, h + y + post / 2); if (y > 0.3) dot(-w / 2 + (w * i) / n, y - post / 2); } for (let i = 1; i < m; i++) for (const g of [-1, 1]) dot(g * (w / 2 + post / 2), y + (h * i) / m);
  b.opening([0, y + h / 2, 0], [w, h]); b.light({ type: 'point', pos: [0, y + h, 0.4], color: '#ffc173', intensity: 4, range: 11, bake: true });
}
/** Round tables with chairs, parasols and a lamp on every table. */
function cafe(b: Build, p: PrefabParams): void {
  const n = num(p, 'tables', 4), sun = flag(p, 'parasol', true), r = b.rng, seed = num(p, 'seed', 1), dark = b.pal('#2a2522', 0.5), wood = b.timber(['#8a5a34', '#5a3a26', '#a87a48'][seed % 3]!), mt = b.pal('#cfc8ba', 0.35), cl = ['#7a2420', '#e2d8c0', '#20463c'][seed % 3]!;
  for (let i = 0; i < n; i++) b.at([(i - (n - 1) / 2) * 2.05, 0, (i % 2) * 0.35], () => {
    b.lod(0, 70, () => {
      b.cyl(mt, 0.36, 0.03, [0, 0.74, 0], { seg: 18, bevel: 0.008 }); b.cyl(dark, 0.03, 0.72, [0, 0.37, 0], { seg: 8 }); b.cyl(dark, [0.24, 0.05], 0.05, [0, 0.03, 0], { seg: 12 }); b.cyl(bulb(b, 7), 0.028, 0.09, [0.08, 0.8, 0.02], { seg: 8 });
      // Tea in tulip glasses
      for (const g of [-1, 1]) { b.lathe(b.pal('#8c2f12', 0.15), [[0.018, 0], [0.014, 0.035], [0.022, 0.07]], [g * 0.17, 0.765, g * 0.1], { seg: 8 }); b.cyl(mt, 0.05, 0.008, [g * 0.17, 0.76, g * 0.1], { seg: 10 }); }
      for (let k = 0; k < 2 + (i % 2); k++) { const a = r() * 40 + k * (360 / (2 + (i % 2))); b.at([0, 0, 0], () => { b.at([0, 0, 0.72], () => { b.box(wood, [0.4, 0.035, 0.38], [0, 0.45, 0], { bevel: 0.01 }); for (const x of [-0.17, 0.17]) { b.box(wood, [0.035, 0.45, 0.035], [x, 0.22, -0.16], { skip: 'yY' }); b.box(wood, [0.035, 0.9, 0.035], [x, 0.45, 0.17], { skip: 'y' }); } b.box(wood, [0.36, 0.1, 0.025], [0, 0.83, 0.17], { bevel: 0.008 }); b.box(wood, [0.36, 0.06, 0.02], [0, 0.65, 0.17]); }); }, [0, a, 0]); }
    });
    if (sun && i % 2 === 0) { b.cyl(dark, 0.025, 2.5, [1.0, 1.25, 0], { seg: 7 }); const c = b.pal(cl, 0.9), R = 1.45; for (let k = 0; k < 8; k++) { const a0 = (k / 8) * Math.PI * 2, a1 = ((k + 1) / 8) * Math.PI * 2; b.grid(c, 2, 3, (u, v) => { const a = a0 + (a1 - a0) * u, q = R * (1 - v) * (1 - 0.06 * Math.sin(u * Math.PI)); return [1.0 + Math.cos(a) * q, 2.18 + 0.4 * v + 0.05 * Math.sin(v * 3), -Math.sin(a) * q]; }, { double: true }); } b.ccyl('fabric', 1.3, 0.34, [1.0, 2.38, 0]); b.ccyl('metal', 0.04, 2.2, [1.0, 1.1, 0]); }
    b.ccyl('wood', 0.36, 0.76, [0, 0.38, 0]);
  });
  b.light({ type: 'point', pos: [0, 1.6, 0.3], color: '#ffb866', intensity: 3.5, range: 9, bake: true });
}
/** Red cart with a glass box full of simit. */
function simit(b: Build): void {
  const red = b.pal('#a3201b', 0.4), gold = b.pal('#c99a3c', 0.3, 0.8), bread = b.pal('#a2602a', 0.75), dark = b.pal('#1d1d1d', 0.6);
  b.box(red, [1.5, 0.75, 0.75], [0, 0.72, 0], { bevel: 0.03, c: 'wood' }); b.box(gold, [1.54, 0.04, 0.79], [0, 1.11, 0], { bevel: 0.01 }); b.box(gold, [1.54, 0.04, 0.79], [0, 0.38, 0], { bevel: 0.01 });
  for (const x of [-0.72, 0.72]) for (const z of [-0.34, 0.34]) b.box(gold, [0.03, 0.72, 0.03], [x, 1.47, z]); b.box(red, [1.7, 0.08, 0.95], [0, 1.87, 0], { bevel: 0.02, c: 'wood' }); b.box(b.pal('#ffe2b0', 0.4, 0, { color: '#ffd08a', k: 5 }), [1.3, 0.02, 0.06], [0, 1.81, 0]);
  for (let s = 0; s < 3; s++) { b.box(gold, [1.42, 0.012, 0.66], [0, 1.17 + s * 0.21, 0]); for (let i = 0; i < 9; i++) for (const z of [-0.16, 0.16]) b.tube(bread, arcPts(0, 0, 0.055, 0, 360, 9).slice(0, 9).map(([x, y]): P3 => [-0.62 + i * 0.155 + x, 1.2 + s * 0.21 + (i % 3) * 0.014, z + y]), 0.016, { seg: 5, closed: true }); }
  for (const [x, z] of [[-0.55, 0.42], [-0.55, -0.42], [0.55, 0.42], [0.55, -0.42]] as const) b.tube(dark, arcPts(x, 0.24, 0.22, 0, 360, 16).slice(0, 16).map(([q, y]): P3 => [q, y, z]), 0.025, { seg: 6, closed: true });
  b.cbox('wood', [1.7, 0.8, 0.95], [0, 1.5, 0]); b.light({ type: 'point', pos: [0, 1.6, 0.6], color: '#ffc27a', intensity: 3, range: 7, bake: true });
}
function cat(b: Build, p: PrefabParams): void {
  const k = num(p, 'seed', 1), c = b.pal(['#c98a4a', '#2a2826', '#8a8680', '#e4ddd0'][k % 4]!, 0.95), c2 = b.pal(['#e8d8c0', '#2a2826', '#d8d4cc', '#b97a40'][k % 4]!, 0.95), eye = b.pal('#d8c24a', 0.2);
  b.lod(0, 40, () => {
    b.sphere(c, [0.085, 0.13, 0.1], [0, 0.13, -0.02], { seg: 14 }); b.sphere(c, [0.07, 0.11, 0.075], [0, 0.2, 0.05], { rot: [-14, 0, 0], seg: 12 }); b.sphere(c, [0.058, 0.052, 0.055], [0, 0.33, 0.085], { seg: 12 }); b.sphere(c2, [0.03, 0.024, 0.026], [0, 0.315, 0.128], { seg: 8 });
    for (const g of [-1, 1]) { b.cyl(c, [0.022, 0.002], 0.05, [g * 0.036, 0.385, 0.08], { seg: 4, rot: [0, 45, -g * 12] }); b.sphere(eye, 0.008, [g * 0.022, 0.34, 0.134], { seg: 6 }); b.cyl(c2, [0.02, 0.018], 0.16, [g * 0.036, 0.08, 0.09], { seg: 7 }); b.sphere(c, [0.045, 0.05, 0.075], [g * 0.065, 0.055, -0.01], { seg: 8 }); }
    b.tube(c, [[0.05, 0.03, -0.09], [0.13, 0.025, -0.06], [0.16, 0.025, 0.03], [0.12, 0.03, 0.1]], 0.017, { seg: 6 });
  });
}
/** Rococo fountain of white marble in the wall beside the square, after the Bereketzade fountain. */
function fountain(b: Build): void {
  const m = b.tex('concrete_wall_008', { tint: '#fff6ff', scale: 3 }), w = b.tex('rock_wall_08', { tint: '#cfc1a8' }), brass = b.pal('#b08a3c', 0.35, 0.9);
  b.box(w, [6.4, 5.4, 0.8], [0, 1.7, -0.42], { c: 'rock' }); b.box(m, [6.7, 0.24, 1.1], [0, 4.5, -0.38], { bevel: 0.05 }); b.box(m, [3.7, 4.0, 0.2], [0, 2.1, 0.02], { bevel: 0.04 });
  b.extrude(m, [[-2.1, 0], [2.1, 0], [2.1, 0.12], [1.5, 0.2], [0.9, 0.62], [0, 0.86], [-0.9, 0.62], [-1.5, 0.2], [-2.1, 0.12]], 0.4, [0, 4.12, 0.12], { bevel: 0.04 });
  for (const x of [-1.62, 1.62]) { b.lathe(m, [[0.2, 0.3], [0.2, 0.42], [0.13, 0.5], [0.13, 2.9], [0.16, 2.95], [0.24, 3.25], [0.24, 3.35]], [x, 0, 0.18], { seg: 16 }); b.box(m, [0.5, 0.3, 0.5], [x, 0.15, 0.18], { bevel: 0.03 }); }
  b.extrude(m, [...arcPts(0, 2.2, 1.05, 0, 180, 14), [-1.05, 0.8], [1.05, 0.8]], 0.12, [0, 0, 0.14], { bevel: 0.03, holes: [[...arcPts(0, 2.2, 0.82, 0, 180, 12), [-0.82, 1.0], [0.82, 1.0]]] });
  for (let i = 0; i < 9; i++) b.sphere(m, [0.1, 0.16, 0.05], [Math.cos((i / 8) * Math.PI) * 0.5, 2.25 + Math.sin((i / 8) * Math.PI) * 0.5, 0.13], { seg: 8 }); b.cyl(brass, 0.025, 0.2, [0, 1.35, 0.22], { rot: [90, 0, 0], seg: 8 });
  b.box(m, [2.3, 0.62, 0.8], [0, 0.31, 0.5], { bevel: 0.05, c: 'rock' }); b.box(b.pal('#1b2a2c', 0.08), [1.9, 0.02, 0.5], [0, 0.625, 0.5]);
  b.light({ type: 'point', pos: [0, 2.6, 1.6], color: '#ffc98a', intensity: 4, range: 9, bake: true });
}
/** Gulls on their rounds, wings spread; some beat them. */
function gulls(b: Build, p: PrefabParams): void {
  const n = num(p, 'count', 5), R = num(p, 'radius', 18), r = b.rng, w = b.pal('#e8eaec', 0.8), g = b.pal('#9aa3ab', 0.8), k = b.pal('#1b1c1e', 0.7), y = b.pal('#d79a2a', 0.5);
  b.ghost(() => { for (let i = 0; i < n; i++) {
    const rad = R * (0.5 + r() * 0.7), h = (r() - 0.5) * 9, sp = (6 + r() * 3) / rad, ph = r() * 6.3, cx = (r() - 0.5) * R * 0.5, cz = (r() - 0.5) * R * 0.5, dir = i % 3 ? 1 : -1, pose = (t: number): ReturnType<typeof xform> => { const a = ph + t * sp * dir; return xform([cx + Math.cos(a) * rad, h + Math.sin(t * 0.31 + ph) * 1.6, cz + Math.sin(a) * rad], [2, (-a * 180) / Math.PI + (dir > 0 ? 180 : 0), dir * 22]); };
    b.node((t, o) => { o.copy(pose(t)); }, () => { b.sphere(w, [0.075, 0.075, 0.24], [0, 0, 0], { seg: 10 }); b.sphere(w, [0.045, 0.045, 0.07], [0, 0.025, -0.25], { seg: 8 }); b.cyl(y, [0.014, 0.004], 0.07, [0, 0.015, -0.34], { rot: [-90, 0, 0], seg: 5 }); b.mesh(w, [-0.05, 0, 0.2, 0.05, 0, 0.2, 0.09, 0, 0.36, -0.09, 0, 0.36], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 2, 1, 0, 3, 2, 0, 1, 2, 0, 2, 3]); });
    for (const e of [-1, 1]) b.node((t, o) => { const beat = Math.max(0, Math.sin(t * 0.7 + ph * 3)) * Math.sin(t * 13 + ph) * 26; o.copy(pose(t)).multiply(xform([0, 0.03, 0], [0, 0, e * (9 + beat)])); }, () => { const q = (s: Surf, a: P3, c: P3, d: P3, f: P3): void => { b.quad(s, a, c, d, f); b.quad(w, f, d, c, a); }; q(g, [0, 0, -0.1], [0, 0, 0.09], [e * 0.36, 0.05, 0.03], [e * 0.36, 0.05, -0.13]); q(g, [e * 0.36, 0.05, -0.13], [e * 0.36, 0.05, 0.03], [e * 0.6, 0.02, 0.08], [e * 0.6, 0.02, -0.03]); q(k, [e * 0.6, 0.02, -0.03], [e * 0.6, 0.02, 0.08], [e * 0.72, 0, 0.12], [e * 0.72, 0, 0.09]); });
  } });
}
/** Minaret: shaft with flutes, balcony on stalactites, lead cone. Used by the mosque in the lane and by the great ones across the water. */
export function minaret(b: Build, at: P3, h: number, r0: number, balconies: number, stone: Surf, lead: Surf, glow: Surf | null, seg = 12): void {
  const cone = h * 0.17, top = h - cone, base = h * 0.16; b.at(at, () => {
    b.lathe(stone, [[r0 * 1.5, 0], [r0 * 1.5, base * 0.75], [r0, base], [r0 * 0.94, top]], [0, 0, 0], { seg, flat: true }); b.lathe(lead, [[r0 * 1.12, top], [r0 * 1.08, top + 0.15], [r0 * 0.07, h], [0, h]], [0, 0, 0], { seg }); b.lathe(b.pal('#c99a3c', 0.3, 0.9), [[r0 * 0.05, h - 0.1], [r0 * 0.16, h + r0 * 0.5], [r0 * 0.05, h + r0], [0, h + r0 * 2]], [0, 0, 0], { seg: 6 });
    for (let i = 0; i < balconies; i++) { const y = base + (top - base) * (balconies === 1 ? 0.72 : 0.5 + (0.38 * i) / Math.max(1, balconies - 1)); b.lathe(stone, [[r0 * 0.96, y - r0 * 1.0], [r0 * 1.2, y - r0 * 0.6], [r0 * 1.62, y], [r0 * 1.62, y + r0 * 0.85], [r0 * 1.5, y + r0 * 0.85], [r0 * 1.5, y + 0.05], [r0 * 0.94, y + 0.05]], [0, 0, 0], { seg }); if (glow) b.lathe(glow, [[r0 * 1.0, y + 0.1], [r0 * 0.985, y + r0 * 2.2]], [0, 0, 0], { seg }); }
  });
}
function mescit(b: Build, p: PrefabParams): void {
  const st = b.tex('rock_wall_08', { tint: '#d8cbb3' }), br = b.tex('brick_wall_10', { tint: '#c99a80' }), pl = b.tex('white_plaster_02', { tint: '#e2d8c4' }), tiles = b.tuv('clay_roof_tiles_02', { tint: '#c9947c' }), lead = b.pal('#77818a', 0.5, 0.4), W = 9.5, D = 9, H = 6.4, lit = num(p, 'lit', 0.8) > 0;
  for (let y = -5; y < H; y += y < 0 ? 5 : 1.6) b.box(st, [W, y < 0 ? 5 : 1.28, D], [0, y + (y < 0 ? 2.5 : 0.64), 0], { skip: 'yY' }); for (let y = 1.28; y < H; y += 1.6) b.box(br, [W + 0.02, 0.32, D + 0.02], [0, y + 0.16, 0], { skip: 'yY' }); b.cbox('rock', [W, H + 5, D], [0, (H - 5) / 2, 0]);
  const g = new Windows(b); for (const [a, dd, w] of [[0, D / 2, W], [90, W / 2, D], [180, D / 2, W], [-90, W / 2, D]] as const) b.at([0, 0, 0], () => b.at([0, 0, dd], () => { for (const x of [-w * 0.3, w * 0.3]) { b.box(pl, [1.5, 2.5, 0.1], [x, 2.6, 0.03], { bevel: 0.02 }); g.add(1.05, 2.0, [x, 2.6, 0.1], 0, { panes: [3, 5], frame: '#3a3d3f', lit, curtain: 0 }); b.extrude(pl, arcPts(0, 0, 0.62, 0, 180, 10), 0.1, [x, 4.65, 0.04], { bevel: 0.01 }); } if (a === 0) { b.box(b.pal('#3b2a1e', 0.5), [1.5, 2.6, 0.1], [0, 1.3, 0.02]); b.box(pl, [2.1, 0.3, 0.3], [0, 2.8, 0.1], { bevel: 0.03 }); } b.box(pl, [w + 0.3, 0.3, 0.34], [0, H - 0.05, 0.02], { bevel: 0.04 }); }), [0, a, 0]); g.flush();
  const e = 0.5, X = W / 2 + e, Z = D / 2 + e, y = H + 0.1, t = H + 2.9; for (const a of [0, 1, 2, 3]) { const [x0, z0, x1, z1] = ([[-X, Z, X, Z], [X, Z, X, -Z], [X, -Z, -X, -Z], [-X, -Z, -X, Z]] as const)[a]!; const l = Math.hypot(x1 - x0, z1 - z0); b.mesh(tiles, [x0, y, z0, x1, y, z1, 0, t, 0], (() => { const nx = z0 === z1 ? 0 : Math.sign(x0), nz = z0 === z1 ? Math.sign(z0) : 0; return [nx * 0.5, 0.85, nz * 0.5, nx * 0.5, 0.85, nz * 0.5, nx * 0.5, 0.85, nz * 0.5]; })(), [0, 1, 2], [0, 0, l, 0, l / 2, 6]); }
  b.cmesh('concrete', (q) => q.cyl(q.pal('#fff'), [6.4, 0.1], 2.8, [0, H + 1.5, 0], { seg: 4, rot: [0, 45, 0] }));
  if (lit) for (const [x, z] of [[-W / 2 - 0.5, D / 2 + 2.6], [W * 0.2, D / 2 + 3]] as const) b.light({ type: 'point', pos: [x, 1.4, z], color: '#ffb765', intensity: 14, range: 16, bake: true, realtime: true });
  minaret(b, [W / 2 + 1.1, 0, D / 2 - 1.2], 23, 0.95, 1, st, lead, lit ? b.pal('#ffe0ae', 0.5, 0, { color: '#ffc27a', k: 1.6 }) : null, 16); b.ccyl('rock', 1.05, 19, [W / 2 + 1.1, 9.5, D / 2 - 1.2]); b.ccyl('rock', 1.45, 4.6, [W / 2 + 1.1, 0.4, D / 2 - 1.2]); b.cbox('rock', [3, 1, 3], [W / 2 + 1.1, 15.5, D / 2 - 1.2]); b.ccyl('metal', 0.5, 4, [W / 2 + 1.1, 21, D / 2 - 1.2]);
}

/** The Kamondo stairs. Origin in the middle of the foot, they climb along -Z: two flights around the planter, a landing, two flights around an oval, the head. */
export const FLIGHT = { run: 14.2, rise: 6.93, steps: 40 } as const;
function kamondo(b: Build): void {
  const { run, rise, steps } = FLIGHT, tr = b.tex('concrete_wall_001', { tint: '#d2cabb', scale: 1.6 }), dark = b.tex('concrete_wall_001', { tint: '#a89f90', scale: 1.6 }), soil = b.pal('#2a3520', 0.95), hand = b.tex('concrete_wall_001', { tint: '#6f675b', scale: 1.6, roughness: 0.45 }), weed = [b.pal('#3f5a26', 0.8), b.pal('#56702f', 0.75), b.pal('#2e4420', 0.85)], ease = (a: number, c: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (c - a))); return t * t * (3 - 2 * t); };
  const half = (t: number): number => 1.18 - 0.2 * ease(0, 0.4, t), mid = (t: number): number => (t < 0.48 ? half(t) + 1.12 * ease(0.44, 0.02, t) : half(t) + 1.4 * Math.max(0, Math.sin(Math.PI * Math.min(1, (t - 0.48) / 0.52))) ** 1.35), Y = (t: number): number => rise * (t < 0.44 ? (t / 0.44) * 0.46 : t < 0.52 ? 0.46 : 0.46 + ((t - 0.52) / 0.48) * 0.54), zz = (t: number): number => -run * t;
  b.wear = (x, y, z) => [0.25 + 0.35 * (0.5 + 0.5 * Math.sin(x * 2.1 + z * 1.7)), 0.35 + 0.2 * Math.sin(y * 3)];
  for (const g of [-1, 1]) {
    let last = 0; for (let i = 0; i < steps; i++) {
      const t0 = i / steps, t1 = (i + 1) / steps, flat = t0 >= 0.44 && t1 <= 0.525, y = Y(Math.min(1, t1)), a = (t: number, s: number): number => g * (mid(t) + s * half(t)), P = (x: number, h: number, t: number): P3 => [x, h, zz(t)], l0 = a(t0, -g), r0 = a(t0, g), l1 = a(t1, -g), r1 = a(t1, g), nose = 0.03;
      if (!flat || y !== last) { b.quad(tr, P(l0, last - 0.02, t0), P(r0, last - 0.02, t0), P(r0, y, t0), P(l0, y, t0), { tone: 0.72 }); }
      // Treads: polished pale where people walk, dirt along the walls, a damp line at the back joint; now and then a newer stone
      const f = zz(t0) + nose, k = 0.92 + 0.12 * Math.sin(i * 12.9 + g * 4.1) * Math.sin(i * 3.7), fresh = (i * 7 + (g > 0 ? 3 : 0)) % 13 === 0 ? 1.1 : 1, W = [0, 0.16, 0.5, 0.84, 1], T = [0.8, 0.94, 1.14, 0.94, 0.8];
      for (let j = 0; j < 4; j++) { const xa = (l: number, r: number, w: number): number => l + (r - l) * w, a0 = xa(l0, r0, W[j]!), a1 = xa(l0, r0, W[j + 1]!), c0 = xa(l1, r1, W[j]!), c1 = xa(l1, r1, W[j + 1]!), q0 = T[j]! * k * fresh, q1 = T[j + 1]! * k * fresh; b.quad(tr, [a0, y, f], [a1, y, f], [c1, y, zz(t1)], [c0, y, zz(t1)], { tones: [1.1 * q0, 1.1 * q1, 0.74 * q1, 0.74 * q0] }); }
      b.quad(tr, [l0, y - 0.045, f], [r0, y - 0.045, f], [r0, y, f], [l0, y, f], { tone: 1.05 * k }); last = y;
      // Grass and a weed in the corner of a step against the wall
      if ((i * 11 + g * 5) % 7 === 0 && !flat) for (let m = 0; m < 5; m++) { const e = (i * 3 + m) % 2 ? l0 : r0, x = e + Math.sign(r0 - l0) * (e === l0 ? 1 : -1) * (0.05 + 0.05 * m), sz = 0.05 + 0.025 * (m % 3); b.box(weed[m % 3]!, [sz, 0.008, sz * 2.2], [x, y + 0.04 + 0.02 * m, zz(t1) + 0.06], { rot: [50 - m * 20, m * 70 + i * 13, 20], skip: 'xXzZ' }); }
    }
    // Parapets: sweeping walls with a round coping, outside all the way, inside around the planter and the oval
    const wallAlong = (off: (t: number) => number, t0: number, t1: number, n: number): void => {
      const pts = Array.from({ length: n + 1 }, (_, i): P3 => { const t = t0 + ((t1 - t0) * i) / n; return [g * off(t), Y(t), zz(t)]; });
      b.sweep(dark, [[-0.16, -1.6], [0.16, -1.6], [0.16, 0.78], [-0.16, 0.78]], pts, {}); b.sweep(tr, [[-0.23, 0.76], [0.23, 0.76], [0.25, 0.86], [0.2, 0.99], [0.08, 1.05], [-0.08, 1.05], [-0.2, 0.99], [-0.25, 0.86]], pts, { smooth: true, caps: true });
      // The top of the coping, dark and smooth from a century of hands
      b.sweep(hand, [[-0.11, 1.032], [0.11, 1.032], [0.085, 1.054], [-0.085, 1.054]], pts, {});
      for (let i = 0; i < n; i += 2) { const p = pts[i]!, q = pts[Math.min(n, i + 2)]!, L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), h = Math.hypot(q[0] - p[0], q[2] - p[2]); b.cbox('concrete', [0.44, 1.7, L], [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 0.2, (p[2] + q[2]) / 2], [(Math.atan2(q[1] - p[1], h) * 180) / Math.PI * (q[2] < p[2] ? 1 : -1), (Math.atan2(-(q[0] - p[0]), -(q[2] - p[2])) * 180) / Math.PI, 0]); }
    };
    wallAlong((t) => mid(t) + half(t) + 0.17, 0, 1, 34); wallAlong((t) => Math.max(0.17, mid(t) - half(t) - 0.17), 0, 0.36, 12); wallAlong((t) => Math.max(0.17, mid(t) - half(t) - 0.17), 0.55, 0.955, 16);
    // Banks between the outer wall and the houses
    b.grid(soil, 24, 3, (u, v) => { const t = g > 0 ? u : 1 - u, a = mid(t) + half(t) + 0.2, x = a + (4.72 - a) * v; const e = 1 - 0.95 * ease(0.8, 0.98, t); return [g * x, Y(t) + (0.25 + 0.7 * v + 0.12 * Math.sin(u * 31 + v * 5)) * e, zz(t)]; }, { double: true });
  }
  for (const [t0, t1] of [[0.012, 0.36], [0.55, 0.955]] as const) b.grid(soil, 6, 10, (u, v) => { const t = t0 + (t1 - t0) * v, w = Math.max(0.05, mid(t) - half(t) - 0.2); return [(u - 0.5) * 2 * w, Y(t) + 0.55 + 0.15 * Math.cos((u - 0.5) * 3), zz(t)]; });
  for (const [t, y] of [[0.004, 0], [0.548, 0.02]] as const) b.at([0, Y(t) + y, zz(t)], () => { const w = mid(t) - half(t); b.box(dark, [2 * w + 0.3, 2.2, 0.36], [0, -0.1, 0], { bevel: 0.06 }); b.extrude(tr, [[-w - 0.22, 0], [w + 0.22, 0], [w + 0.22, 0.12], [w * 0.6, 0.4], [-w * 0.6, 0.4], [-w - 0.22, 0.12]], 0.5, [0, 1.0, 0], { bevel: 0.04 }); });
  // Foot: three broad steps down to the pavement, newels, walls to the houses
  for (let i = 0; i < 4; i++) b.box(tr, [6.9 + i * 0.5, 1.4, 0.6 + i * 0.36], [0, -0.7 - i * 0.165, 0.28 + i * 0.16], { bevel: 0.02, c: 'concrete' }); b.box(dark, [8.6, 3, 1], [0, -1.6, -0.55]);
  for (const g of [-1, 1]) { for (const x of [mid(0) + half(0) + 0.17, mid(0) - half(0) - 0.12]) { b.lathe(tr, [[0.4, -1.2], [0.4, 0.1], [0.34, 0.17], [0.33, 1.02], [0.41, 1.08], [0.42, 1.18], [0.35, 1.26], [0.18, 1.37], [0, 1.41]], [g * x, 0, 0.26], { seg: 20 }); b.ccyl('concrete', 0.38, 2.0, [g * x, 0.35, 0.26]); } b.box(dark, [1.3, 3, 0.36], [g * 4.15, 0.05, -0.2], { bevel: 0.04, c: 'concrete' }); b.box(tr, [1.36, 0.14, 0.5], [g * 4.15, 1.6, -0.2], { bevel: 0.04 }); }
  // Head: the landing runs into the lane, walls close the beds
  b.box(tr, [9.5, 1.6, 1.8], [0, rise - 0.84, -run - 0.85], { bevel: 0.02, c: 'concrete' });
  for (const g of [-1, 1]) { const x0 = mid(1) + half(1); b.box(dark, [4.75 - x0, 2.6, 0.36], [g * (x0 + 4.75) / 2, rise - 0.3, -run + 0.1], { bevel: 0.04, c: 'concrete' }); b.box(tr, [4.8 - x0, 0.14, 0.5], [g * (x0 + 4.75) / 2, rise + 1.05, -run + 0.1], { bevel: 0.04 }); b.lathe(tr, [[0.36, -0.1], [0.3, 0.1], [0.3, 1.04], [0.38, 1.1], [0.38, 1.2], [0.18, 1.38], [0, 1.42]], [g * (x0 + 0.17), rise, -run - 0.05], { seg: 18 }); b.ccyl('concrete', 0.35, 1.4, [g * (x0 + 0.17), rise + 0.7, -run - 0.05]); }
  b.lathe(tr, [[0.42, -0.1], [0.36, 0.1], [0.36, 1.04], [0.44, 1.1], [0.44, 1.2], [0.2, 1.38], [0, 1.42]], [0, rise, -run + 0.35], { seg: 18 }); b.ccyl('concrete', 0.42, 1.4, [0, rise + 0.7, -run + 0.35]);
  // Ivy and shrubs in the beds
  const leaf = [b.pal('#33491f', 0.75), b.pal('#4b6430', 0.7), b.pal('#26381c', 0.8)], r = b.rng; for (let i = 0; i < 900; i++) { const up = i % 3 === 0, t = up ? 0.58 + r() * 0.34 : 0.03 + r() * 0.3, w = Math.max(0.1, mid(t) - half(t) - 0.1), h = Math.sqrt(r()) * (up ? 0.8 : 1.5), x = (r() - 0.5) * 2 * w * (1 - h * 0.2), s = 0.055 + r() * 0.06; b.box(leaf[i % 3]!, [s, 0.01, s * 1.5], [x, Y(t) + 0.6 + h, zz(t) + (r() - 0.5) * 0.4], { rot: [r() * 80 - 40, r() * 360, r() * 80 - 40], skip: 'xXzZ' }); }
  b.lod(0, 45, () => { for (let i = 0; i < 2600; i++) { const t = 0.02 + r() * 0.85, g = i % 2 ? 1 : -1, a = mid(t) + half(t) + 0.5, x = a + (4.65 - a) * r(), s = 0.05 + r() * 0.06; b.box(leaf[i % 3]!, [s, 0.008, s * 1.4], [g * x, Y(t) + 0.3 + 0.7 * ((x - a) / Math.max(0.2, 4.72 - a)) + r() * r() * 0.45, zz(t)], { rot: [r() * 80 - 40, r() * 360, r() * 80 - 40], skip: 'xXzZ' }); } });
  b.wear = undefined;
  b.cmesh('concrete', (q) => { const s = q.pal('#fff'), n = 26; for (let i = 0; i < n; i++) { const t = i / n, u = (i + 1) / n, a = mid(t) + half(t), c = mid(u) + half(u); q.quad(s, [-a, Y(t) + 0.08, zz(t)], [a, Y(t) + 0.08, zz(t)], [c, Y(u) + 0.08, zz(u)], [-c, Y(u) + 0.08, zz(u)]); for (const g of [-1, 1]) { const p: [P3, P3, P3, P3] = [[g * a, Y(t) + 0.5, zz(t)], [g * 4.7, Y(t) + 0.95, zz(t)], [g * 4.7, Y(u) + 0.95, zz(u)], [g * c, Y(u) + 0.5, zz(u)]]; if (g > 0) q.quad(s, ...p); else q.quad(s, p[1], p[0], p[3], p[2]); } } });
  for (const g of [-1, 1]) b.at([g * 4.1, Y(0.5) + 0.9, zz(0.5)], () => { const i = b.pal('#1b1e20', 0.5, 0.5); b.lathe(i, [[0.12, -0.6], [0.1, 0.1], [0.045, 0.3], [0.04, 2.9], [0.08, 3.0]], [0, 0, 0], { seg: 10 }); b.sphere(bulb(b, 12), 0.13, [0, 3.18, 0], { seg: 10 }); b.lathe(i, [[0.17, 3.3], [0.05, 3.42], [0, 3.5]], [0, 0, 0], { seg: 10 }); b.ccyl('metal', 0.07, 3.4, [0, 1.6, 0]); b.light({ type: 'point', pos: [0, 3.2, 0], color: '#ffb866', intensity: 12, range: 15, bake: true, realtime: true }); });
}
/** Lantern of cast iron, on a post or on a bracket at a wall (origin on the ground at the wall). */
function lantern(b: Build, p: PrefabParams): void {
  const wallLamp = flag(p, 'wall', false), h = num(p, 'height', 4.2), iron = b.pal('#1b2022', 0.5, 0.5), g = bulb(b, 9), L = (x: number, y: number, z: number, k: number): void => b.at([x, y, z], () => {
    b.shadow(false, () => b.cyl(g, [0.11 * k, 0.17 * k], 0.36 * k, [0, 0.18 * k, 0], { seg: 6, flat: true })); b.lod(0, 60, () => { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.tube(iron, [[Math.sin(a) * 0.115 * k, 0, Math.cos(a) * 0.115 * k], [Math.sin(a) * 0.18 * k, 0.36 * k, Math.cos(a) * 0.18 * k]], 0.011, { seg: 4 }); } });
    b.lod(60, 1e9, () => b.cyl(iron, [0.23 * k, 0.03 * k], 0.3 * k, [0, 0.5 * k, 0], { seg: 5 })); b.lod(0, 60, () => { b.lathe(iron, [[0.05 * k, -0.06 * k], [0.13 * k, -0.02 * k], [0.12 * k, 0.01 * k]], [0, 0, 0], { seg: 6 }); b.lathe(iron, [[0.23 * k, 0.35 * k], [0.21 * k, 0.4 * k], [0.09 * k, 0.52 * k], [0.05 * k, 0.6 * k], [0.02 * k, 0.72 * k], [0, 0.74 * k]], [0, 0, 0], { seg: 12 }); });
  });
  if (wallLamp) { L(0, h, 0.62, 1); b.box(iron, [0.14, 0.5, 0.04], [0, h - 0.1, 0.02], { bevel: 0.01 }); b.tube(iron, [[0, h - 0.2, 0.03], [0, h - 0.3, 0.3], [0, h - 0.2, 0.55], [0, h - 0.04, 0.62]], 0.022, { seg: 6 }); b.tube(iron, [[0, h + 0.05, 0.03], [0, h - 0.02, 0.2], [0, h - 0.16, 0.2]], 0.014, { seg: 5 }); b.cbox('metal', [0.4, 0.75, 0.8], [0, h + 0.2, 0.42]); b.light({ type: 'point', pos: [0, h + 0.1, 0.85], color: '#ffb25a', intensity: 13, range: 15, bake: true, realtime: true }); return; }
  b.lod(60, 1e9, () => b.cyl(iron, 0.06, h, [0, h / 2, 0], { seg: 5 })); b.lod(0, 60, () => b.lathe(iron, [[0.2, 0], [0.2, 0.14], [0.15, 0.2], [0.14, 0.62], [0.09, 0.74], [0.075, 0.9], [0.05, 1.05], [0.042, h - 0.5], [0.075, h - 0.42], [0.04, h - 0.3]], [0, 0, 0], { seg: 12 })); const n = num(p, 'arms', 1); b.ccyl('metal', 0.08, h, [0, h / 2, 0]);
  if (n < 2) { L(0, h - 0.25, 0, 1.2); b.cbox('metal', [0.44, 0.8, 0.44], [0, h + 0.1, 0]); } else { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; b.tube(iron, [[0, h - 0.6, 0], [Math.sin(a) * 0.3, h - 0.72, Math.cos(a) * 0.3], [Math.sin(a) * 0.55, h - 0.5, Math.cos(a) * 0.55], [Math.sin(a) * 0.56, h - 0.3, Math.cos(a) * 0.56]], 0.022, { seg: 5 }); L(Math.sin(a) * 0.56, h - 0.24, Math.cos(a) * 0.56, 1); } b.lathe(iron, [[0.04, h - 0.32], [0.07, h - 0.2], [0.02, h + 0.1], [0, h + 0.2]], [0, 0, 0], { seg: 8 }); b.cbox('metal', [1.3, 0.8, 1.3], [0, h + 0.05, 0]); }
  b.light({ type: 'point', pos: [0, h + 0.1, 0], color: '#ffb25a', intensity: n > 1 ? 30 : 18, range: n > 1 ? 24 : 18, bake: true, realtime: true });
}
/** Wooden stage with steps, the pilot stands above the parapet. Front towards -Z. */
function stage(b: Build): void {
  const w = b.timber('#8a6040'), d = b.timber('#5c4130'), H = 1; for (let i = 0; i < 22; i++) b.box(w, [0.137, 0.035, 3], [-1.5 + 0.0715 + i * 0.143, H - 0.018, 0], { bevel: 0.006, tone: 0.8 + b.rng() * 0.4 });
  for (const [x, z, r] of [[0, 1.47, 0], [0, -1.47, 0], [1.47, 0, 90], [-1.47, 0, 90]] as const) for (let i = 0; i < 6; i++) b.box(d, [2.98, 0.13, 0.03], [x, 0.09 + i * 0.158, z], { rot: [0, r, 0], bevel: 0.006, tone: 0.8 + b.rng() * 0.4 }); b.cbox('wood', [3, H, 3], [0, H / 2, 0]);
  for (let i = 0; i < 4; i++) { b.box(w, [1.1, 0.05, 0.3], [0.6, 0.2 + i * 0.2, 2.6 - i * 0.29], { bevel: 0.008, c: 'wood' }); } for (const x of [0.08, 1.12]) b.box(d, [0.05, 0.22, 1.5], [x, 0.46, 2.1], { rot: [34, 0, 0] });
  b.box(bulb(b, 6), [2.9, 0.025, 0.02], [0, 0.93, -1.495]); b.box(bulb(b, 6), [2.9, 0.025, 0.02], [0, 0.93, 1.495]);
}
export const STREET_PREFABS = [
  def('gl_lantern', ['Lantern', 'Fener'], 'light', [pNum('height', ['Height', 'Yükseklik'], 4.2, 2, 8, 0.1), pNum('arms', ['Arms', 'Kol'], 1, 1, 4), pBool('wall', ['On a wall', 'Duvarda'], false)], lantern, ['old town']), def('gl_stage', ['Wooden stage', 'Ahşap platform'], 'structure', [], stage, ['old town']),
  def('gl_bulbs', ['String of bulbs', 'Ampul dizisi'], 'light', [pNum('length', ['Length', 'Uzunluk'], 8, 2, 40, 0.1), pNum('sag', ['Sag', 'Sarkma'], 0.5, 0, 3, 0.1)], bulbs, ['old town']),
  def('gl_washing', ['Washing line', 'Çamaşır ipi'], 'urban', [pNum('length', ['Length', 'Uzunluk'], 8, 2, 20, 0.1), pSeed()], washing, ['old town']),
  def('gl_frame', ['Light frame', 'Işıklı çerçeve'], 'gate', [pNum('width', ['Width', 'Genişlik'], 5, 1.5, 12, 0.1), pNum('height', ['Height', 'Yükseklik'], 3.4, 1.2, 8, 0.1), pNum('raise', ['Raise', 'Yükselt'], 1, 0, 12, 0.1)], frame, ['old town']),
  def('gl_cafe', ['Café tables', 'Kafe masaları'], 'urban', [pNum('tables', ['Tables', 'Masa'], 4, 1, 10), pBool('parasol', ['Parasols', 'Şemsiye'], true), pSeed()], cafe, ['old town']),
  def('gl_simit', ['Simit cart', 'Simit arabası'], 'urban', [], simit, ['old town']), def('gl_cat', ['Cat', 'Kedi'], 'prop', [pSeed()], cat, ['old town']), def('gl_fountain', ['Wall fountain', 'Duvar çeşmesi'], 'urban', [], fountain, ['old town']),
  def('gl_gulls', ['Gulls', 'Martılar'], 'nature', [pNum('count', ['Count', 'Sayı'], 5, 1, 12), pNum('radius', ['Radius', 'Yarıçap'], 18, 4, 60), pSeed()], gulls, ['harbour']),
  def('gl_mescit', ['Small mosque', 'Mescit'], 'urban', [pLit(0.8)], mescit, ['old town']), def('gl_kamondo', ['Kamondo stairs', 'Kamondo Merdivenleri'], 'urban', [], kamondo, ['landmark']),
];
export { pick, type P2 };
