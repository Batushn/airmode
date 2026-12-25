// Walls, fences, hedges, garden furniture and the stone bridge.
import type { PrefabDef, PrefabParams } from '../../../core/types';
import { arcPts, flag, num, pick, str, type Build, type P2, type P3, type Surf } from './lib/build';
import { def, pBool, pLit, pNum, pSeed, pSel } from './lib/def';
import { leafUv, nature } from './lib/nature';

/** Smooth pseudo noise -1..1 from a few sines, different per phase. */
const wave = (x: number, k: number): number => Math.sin(x * 1.7 + k * 2.3) * 0.5 + Math.sin(x * 3.9 + k * 5.1) * 0.3 + Math.sin(x * 8.3 + k) * 0.2;

function stoneWall(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 6), H = num(p, 'height', 1.1), rise = num(p, 'rise', 0), T = 0.46, dry = str(p, 'kind', 'dry') === 'dry', s = b.tex(dry ? 'rock_wall_08' : 'castle_brick_07', { variation: 0.5 }), cap = b.tex('rock_wall_08', { tint: '#cfcac0' }), r = b.rng, k = num(p, 'seed', 1), y = (x: number): number => rise * (x / L + 0.5);
  b.wear = (_x, Y) => [Math.max(0, 0.55 - Y * 0.7), 0.15]; const n = Math.max(2, Math.round(L / 0.35)), m = 6;
  const face = (n: number, m: number): void => { for (const g of [1, -1]) b.grid(s, n, m, (u, v) => { const x = (u - 0.5) * L * g, e = v === 0 ? -0.5 : 0; return [x, y(x) + H * v + e, g * (T / 2 + 0.07 * (1 - v) + (dry ? 0.028 * wave(x * 3 + v * 7, k + g) : 0.008 * wave(x, k)))]; }); };
  // Fields full of walls: beyond a street's width the single stones of the coping are smaller than a pixel
  b.lod(0, 55, () => face(n, m)); b.lod(55, 1e9, () => face(Math.max(2, Math.round(L / 2.5)), 1));
  for (const g of [1, -1]) b.quad(s, [g * L / 2, y(g * L / 2) - 0.5, g * (T / 2 + 0.07)], [g * L / 2, y(g * L / 2) - 0.5, -g * (T / 2 + 0.07)], [g * L / 2, y(g * L / 2) + H, -g * T / 2], [g * L / 2, y(g * L / 2) + H, g * T / 2]);
  if (dry) { b.lod(0, 55, () => { for (let x = -L / 2 + 0.02; x < L / 2 - 0.06;) { const w = 0.09 + r() * 0.13, h = 0.17 + r() * 0.12; b.box(cap, [w, h, T + 0.02 + r() * 0.08], [Math.min(L / 2 - w / 2, x + w / 2), y(x) + H + h / 2 - 0.035, (r() - 0.5) * 0.03], { bevel: 0.03, rot: [(r() - 0.5) * 9, (r() - 0.5) * 8, (r() - 0.5) * 14], tone: 0.78 + r() * 0.22 }); x += w + 0.008; } }); b.lod(55, 1e9, () => b.box(cap, [Math.hypot(L, rise), 0.21, T + 0.06], [0, y(0) + H + 0.07, 0], { rot: [0, 0, (Math.atan2(rise, L) * 180) / Math.PI], tone: 0.88 })); }
  else for (let i = 0, q = Math.max(1, Math.round(L / 0.9)); i < q; i++) { const x = -L / 2 + ((i + 0.5) * L) / q; b.box(cap, [L / q - 0.012, 0.1, T + 0.14], [x, y(x) + H + 0.05, 0], { bevel: 0.018, rot: [0, 0, (Math.atan2(rise, L) * 180) / Math.PI], tone: 0.88 + r() * 0.12 }); }
  b.wear = undefined; const a = (Math.atan2(rise, L) * 180) / Math.PI; b.cbox('rock', [Math.hypot(L, rise), H + 0.6, T + 0.08], [0, rise / 2 + H / 2 - 0.2, 0], [0, 0, a]);
}

function fence(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 6), kind = str(p, 'kind', 'rail'), H = num(p, 'height', 1.15), rise = num(p, 'rise', 0), col = str(p, 'color', 'natural'), tint = { natural: '#ffffff', white: '#f2efe6', brown: '#8a6a48', dark: '#4b4036' }[col] ?? '#ffffff', s = b.tuv(col === 'white' ? 'white_plaster_02' : 'weathered_planks', { tint }), r = b.rng, y = (x: number): number => rise * (x / L + 0.5), a = (Math.atan2(rise, L) * 180) / Math.PI;
  const n = Math.max(1, Math.round(L / 2)), sag = (x: number): number => 0.012 * wave(x, 3);
  for (let i = 0; i <= n; i++) { const x = -L / 2 + (i * L) / n; if (kind === 'rail') b.cyl(s, [0.06, 0.055], H + 0.6, [x, y(x) + H / 2 - 0.2, 0], { seg: 9, rot: [(r() - 0.5) * 3, r() * 90, (r() - 0.5) * 3], bevel: 0.012 }); else b.box(s, [0.09, H + 0.55, 0.09], [x, y(x) + H / 2 - 0.2, -0.05], { bevel: 0.01, rot: [0, 0, (r() - 0.5) * 1.5] }); }
  if (kind === 'rail') for (const h of [0.42, 0.88]) for (let i = 0; i < n; i++) { const x = -L / 2 + ((i + 0.5) * L) / n; b.box(s, [L / n + 0.16, 0.115, 0.045], [x, y(x) + H * h + sag(x + h * 9), 0.075 * (i % 2 ? 1 : 0.6)], { bevel: 0.012, rot: [0, (r() - 0.5) * 1.6, a + (r() - 0.5) * 1.6], tone: 0.8 + r() * 0.2 }); }
  else {
    for (const h of [0.18, 0.8]) b.box(s, [Math.hypot(L, rise), 0.08, 0.04], [0, y(0) + H * h, 0.0], { rot: [0, 0, a], bevel: 0.006 });
    const w = kind === 'picket' ? 0.09 : 0.145, gap = kind === 'picket' ? 0.065 : 0.006, q = Math.round(L / (w + gap)), st = L / q;
    for (let i = 0; i < q; i++) { const x = -L / 2 + (i + 0.5) * st, h = H + (r() - 0.5) * 0.02, t = 0.8 + r() * 0.2, R: P3 = [0, 0, (r() - 0.5) * 1.4]; if (kind === 'picket') b.at([x, y(x) + 0.05, 0.035], () => b.extrude(s, [[-w / 2, 0], [w / 2, 0], [w / 2, h - 0.09], [0, h], [-w / 2, h - 0.09]], 0.02, [0, 0, 0], { bevel: 0.004, grain: 1, tone: t }), R); else b.box(s, [w, h, 0.022], [x, y(x) + h / 2 + 0.04, 0.034 + (i % 2) * 0.012], { bevel: 0.005, rot: R, tone: t }); }
    if (kind === 'panel') b.box(s, [Math.hypot(L, rise), 0.03, 0.11], [0, y(0) + H + 0.06, 0.03], { rot: [0, 0, a], bevel: 0.008 });
  }
  b.cbox('wood', [Math.hypot(L, rise), kind === 'rail' ? 0.6 : H, 0.07], [0, rise / 2 + (kind === 'rail' ? H * 0.65 : H / 2), 0.02], [0, 0, a]);
}

/** Dense leaves as small quads on a rounded box, their outline cut by the shader: no alpha textures, crisp from any distance. */
function hedge(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 4), H = num(p, 'height', 1.4), T = num(p, 'depth', 0.8), rise = num(p, 'rise', 0), r = b.rng, wild = num(p, 'wild', 0.35), k = num(p, 'seed', 1), y = (x: number): number => rise * (x / L + 0.5);
  const greens = str(p, 'kind', 'box') === 'beech' ? ['#5d3f22', '#6e4a26', '#4c5a24', '#7a5a2c'] : ['#2f4d1f', '#3b5c25', '#48692c', '#587a35', '#27401a'], G = greens.map((c) => nature(b, c, 'leaf')), core = nature(b, greens[2], 'foliage');
  // superelliptic section in polar form, u along, v around from ground to ground: rounded shoulders, and points spread evenly down to the soil
  const E = 4.6, at = (u: number, v: number, o: number): { p: P3; n: P3 } => {
    const x = (u - 0.5) * L, a = v * Math.PI, c = Math.cos(a), s = Math.sin(a), q = (Math.abs(c) ** E + s ** E) ** (-1 / E), cx = c * q, sy = s * q, lump = 1 + wild * 0.13 * (wave(x * 1.3 + v * 4, k) + 0.5 * wave(x * 4 - v * 9, k + 3)), z = cx * (T / 2 + o) * lump, h = sy * (H + o) * (1 + wild * 0.06 * wave(x * 2.2, k + 7));
    const nz = (Math.sign(c) * Math.abs(cx) ** (E - 1)) / T, ny = sy ** (E - 1) / H, l = Math.hypot(nz, ny) || 1; return { p: [x, y(x) + h, z], n: [0, ny / l, nz / l] };
  };
  // table by arc length for the leaves; the rows of the core stand closer together on the shoulders
  const arc: number[] = [0]; for (let i = 1; i <= 64; i++) { const a = at(0.5, (i - 1) / 64, 0).p, c = at(0.5, i / 64, 0).p; arc.push(arc[i - 1] + Math.hypot(c[1] - a[1], c[2] - a[2])); }
  const even = (t: number): number => { const g = t * arc[64]; let i = 1; while (i < 64 && arc[i] < g) i++; return (i - 1 + (g - arc[i - 1]) / Math.max(1e-6, arc[i] - arc[i - 1])) / 64; };
  const half = [0, 0.11, 0.185, 0.225, 0.25, 0.275, 0.315, 0.38], rows = [...half, 0.5, ...half.map((v) => 1 - v).reverse()], nv = rows.length - 1;
  const shell = (s: Surf, o: number, nu: number): void => { b.grid(s, nu, nv, (u, v) => at(u, rows[Math.round(v * nv)], o).p, { tone: (u, v) => 0.78 + 0.14 * Math.sin(v * Math.PI) + 0.08 * wave(u * L * 3 + v * 11, k) }); for (const g of [0, 1]) { const poly: P2[] = rows.map((v): P2 => { const q = at(g, v, o).p; return [-q[2], q[1]]; }); b.at([(g - 0.5) * L, 0, 0], () => b.extrude(s, poly, 0.01), [0, 90, 0]); } };
  const leaves = (n: number, size: number): void => {
    const area = L * (2 * H + T), all = Math.round(n * (area + 3.4 * H * T)), P: number[][] = G.map(() => []), C: number[][] = G.map(() => []), N: number[][] = G.map(() => []), I: number[][] = G.map(() => []), U: number[][] = G.map(() => []), uv = leafUv('ovate');
    for (let i = 0; i < all; i++) {
      const end = r() < (3.8 * H * T) / (area + 3.8 * H * T); let q: { p: P3; n: P3 };
      if (end) { const g = r() < 0.5 ? 0 : 1, e = at(g, 0.5, 0), z = (r() - 0.5) * T * 0.96, h = r() ** 0.8 * H * 0.97; q = { p: [e.p[0] + (g ? -0.012 : 0.012), y((g - 0.5) * L) + h, z], n: [g ? 1 : -1, 0, 0] }; } else q = at(r(), even(r()), 0.005 + r() * 0.035);
      const c = Math.floor(r() * G.length), j = P[c].length / 3, s = size * (0.7 + r() * 0.6), a = r() * 6.283, tilt = 0.2 + r() * 0.9, [nx, ny, nz] = q.n;
      const t: P3 = Math.abs(ny) > 0.9 ? [1, 0, 0] : [nz, 0, -nx], tl = Math.hypot(...t) || 1, T1: P3 = [t[0] / tl, 0, t[2] / tl], T2: P3 = [ny * T1[2] - nz * T1[1], nz * T1[0] - nx * T1[2], nx * T1[1] - ny * T1[0]], d: P3 = [0, 1, 2].map((m) => (T1[m] * Math.cos(a) + T2[m] * Math.sin(a)) * Math.cos(tilt) + q.n[m] * Math.sin(tilt)) as P3, w: P3 = [d[1] * nz - d[2] * ny, d[2] * nx - d[0] * nz, d[0] * ny - d[1] * nx], wl = Math.hypot(...w) || 1;
      const base = q.p, W = s * 0.33; for (const [l, m] of [[0, -1], [0, 1], [1, 1], [1, -1]]) { P[c].push(base[0] + d[0] * s * l + (w[0] / wl) * W * m, base[1] + d[1] * s * l + (w[1] / wl) * W * m, base[2] + d[2] * s * l + (w[2] / wl) * W * m); N[c].push(nx + d[0] * 0.35 + (w[0] / wl) * 0.25 * m, ny + 0.25 + d[1] * 0.35 + (w[1] / wl) * 0.25 * m, nz + d[2] * 0.35 + (w[2] / wl) * 0.25 * m); }
      const lit = 0.75 + 0.25 * r(); C[c].push(...[0.42, 0.42, 1, 1].flatMap((f) => [f * lit, f * lit, f * lit])); U[c].push(...uv); I[c].push(j, j + 1, j + 2, j, j + 2, j + 3); // the foot of a leaf lies in the shade of the others
    }
    G.forEach((g, c) => b.mesh(g, P[c], N[c], I[c], U[c], 1, C[c]));
  };
  b.lod(0, 14, () => { shell(core, -0.012, Math.round(L * 3)); b.shadow(false, () => leaves(430, 0.066)); });
  b.lod(14, 45, () => { shell(core, -0.005, Math.round(L * 2)); b.shadow(false, () => leaves(120, 0.118)); });
  b.lod(45, 1e9, () => shell(core, 0.02, Math.round(L * 1.2)));
  b.cbox('foliage', [Math.hypot(L, rise), H, T], [0, rise / 2 + H / 2, 0], [0, 0, (Math.atan2(rise, L) * 180) / Math.PI]);
}

function gazebo(b: Build, p: PrefabParams): void {
  const R = num(p, 'radius', 2.4), h = 2.5, n = 8, wh = str(p, 'color', 'white') === 'white', s = wh ? b.pal('#dcdad2', 0.55) : b.timber('#b58f66'), deck = b.tuv('weathered_planks', { tint: '#d8b994' }), sh = b.tex('roof_slates_02'), on = num(p, 'lit', 0) > 0, a0 = 22.5, P = (r: number, i: number): P2 => { const a = ((a0 + (i * 360) / n) * Math.PI) / 180; return [Math.sin(a) * r, Math.cos(a) * r]; };
  const oct = Array.from({ length: n }, (_, i): P2 => { const q = P(R + 0.15, i); return [q[0], -q[1]]; }); b.extrude(deck, oct, 0.14, [0, 0.33, 0], { rot: [-90, 0, 0], edge: s }); b.extrude(b.tex('rock_wall_08'), oct.map(([x, y]): P2 => [x * 0.96, y * 0.96]), 0.9, [0, -0.18, 0], { rot: [-90, 0, 0], caps: 0 }); b.cmesh('wood', (m) => m.extrude(m.pal('#fff'), oct, 0.9, [0, -0.05, 0], { rot: [-90, 0, 0] }));
  for (let i = 0; i < n; i++) {
    const c = P(R, i), d = P(R, i + 1), mid: P3 = [(c[0] + d[0]) / 2, 0.4, (c[1] + d[1]) / 2], w = Math.hypot(c[0] - d[0], c[1] - d[1]), yaw = ((a0 + ((i + 0.5) * 360) / n));
    b.lathe(s, [[0.075, 0.4], [0.075, 0.95], [0.05, 0.99], [0.07, 1.05], [0.055, 1.4], [0.05, h - 0.1], [0.075, h], [0.075, h + 0.4]], [c[0], 0, c[1]], { seg: 12 }); b.ccyl('wood', 0.075, h, [c[0], h / 2 + 0.4, c[1]]);
    b.at(mid, () => {
      b.box(s, [w, 0.16, 0.1], [0, h + 0.05, 0], { bevel: 0.01 }); b.box(s, [w - 0.1, 0.045, 0.05], [0, h - 0.27, 0], { bevel: 0.006 }); const f = Math.round((w - 0.2) / 0.085); b.lod(45, 1e9, () => b.box(s, [w - 0.2, 0.22, 0.012], [0, h - 0.14, 0])); b.lod(0, 45, () => { for (let k = 0; k < f; k++) b.lathe(s, [[0.011, 0], [0.011, 0.05], [0.02, 0.07], [0.02, 0.1], [0.011, 0.12], [0.011, 0.22]], [-w / 2 + 0.1 + ((k + 0.5) * (w - 0.2)) / f, h - 0.25, 0], { seg: 6 }); });
      for (const g of [-1, 1]) b.extrude(s, [[g * (w / 2 - 0.05), h - 0.29], [g * (w / 2 - 0.05), h - 0.72], ...arcPts(g * (w / 2 - 0.44), h - 0.68, 0.36, g > 0 ? 0 : 180, 90, 6), [g * (w / 2 - 0.44), h - 0.29]].map(([x, y]): P2 => [x, y]), 0.035, [0, 0, 0], { bevel: 0.004 }); // frieze
      if (i === 0) { for (let k = 0; k < 2; k++) { const y = -0.15 - k * 0.15; b.box(s, [w, 0.04, 0.3], [0, y, 0.3 + k * 0.28], { bevel: 0.01, c: 'wood' }); b.box(s, [w - 0.04, 0.45 + y, 0.26], [0, (y - 0.45) / 2, 0.29 + k * 0.28], { tone: 0.7 }); } b.opening([0, 1.15, 0], [w - 0.2, 2.1]); return; }
      b.box(s, [w - 0.1, 0.06, 0.09], [0, 0.88, 0], { bevel: 0.015 }); b.box(s, [w - 0.1, 0.05, 0.06], [0, 0.12, 0], { bevel: 0.01 }); const q = Math.round((w - 0.2) / 0.13); for (let k = 0; k < q; k++) b.box(s, [0.03, 0.72, 0.03], [-w / 2 + 0.1 + ((k + 0.5) * (w - 0.2)) / q, 0.5, 0], { skip: 'yY' }); b.cbox('wood', [w, 0.9, 0.08], [0, 0.45, 0]);
      b.box(deck, [w - 0.35, 0.04, 0.38], [0, 0.42, -0.24], { bevel: 0.01 }); b.opening([0, 1.6, 0], [w - 0.2, 1.3]);
    }, [0, yaw, 0]);
    const e0 = P(R + 0.5, i), e1 = P(R + 0.5, i + 1), f0 = P(0.42, i), f1 = P(0.42, i + 1), y0 = h + 0.42, y1 = h + 1.75; b.quad(sh, [e0[0], y0, e0[1]], [e1[0], y0, e1[1]], [f1[0], y1, f1[1]], [f0[0], y1, f0[1]]); b.quad(s, [e1[0], y0 - 0.02, e1[1]], [e0[0], y0 - 0.02, e0[1]], [0, y0 + 0.35, 0], [0, y0 + 0.35, 0], { tone: 0.8 }); b.quad(s, [e0[0], y0 - 0.1, e0[1]], [e1[0], y0 - 0.1, e1[1]], [e1[0], y0 + 0.02, e1[1]], [e0[0], y0 + 0.02, e0[1]]); b.tube(b.pal('#5d6163', 0.6, 0.3), [[e0[0], y0 + 0.01, e0[1]], [f0[0], y1 + 0.01, f0[1]]], 0.028, { seg: 6 });
  }
  b.cmesh('wood', (m) => { const f = m.pal('#fff'); m.lathe(f, [[R + 0.45, h + 0.42], [0.4, h + 1.75], [0, h + 2.3]], [0, 0, 0], { seg: 8 }); });
  b.lathe(s, [[0.44, h + 1.7], [0.44, h + 1.95], [0.55, h + 1.98], [0.3, h + 2.3], [0.06, h + 2.5], [0.09, h + 2.6], [0, h + 2.95]], [0, 0, 0], { seg: 16 });
  b.cyl(b.pal('#2a2c2d', 0.5, 0.4), 0.02, 0.5, [0, h + 0.5, 0], { seg: 6 }); b.sphere(b.pal(on ? '#ffffff' : '#e6e0cf', 0.3, 0, on ? { color: '#ffd096', k: 5 } : undefined), 0.13, [0, h + 0.2, 0], { seg: 14 }); if (on) b.light({ type: 'point', pos: [0, h + 0.1, 0], color: '#ffd096', intensity: 1.2, range: 9, bake: true, realtime: true });
}

function picnic(b: Build, p: PrefabParams): void {
  if (str(p, 'kind', 'new') === 'old' && b.prop('wooden_picnic_table', [0, 0, 0], { rot: [0, 90, 0], c: 'wood', cullAt: 160 })) return;
  const L = num(p, 'length', 1.8), s = b.tuv('weathered_planks', { tint: '#e8d9bf' }), bolt = b.pal('#6d7072', 0.5, 0.8), r = b.rng;
  for (let i = 0; i < 5; i++) b.box(s, [L, 0.04, 0.14], [0, 0.74, (i - 2) * 0.148], { bevel: 0.007, tone: 0.85 + r() * 0.15 }); for (const z of [-0.72, 0.72]) for (const q of [-0.075, 0.075]) b.box(s, [L, 0.04, 0.14], [0, 0.45, z + q], { bevel: 0.007, tone: 0.85 + r() * 0.15 });
  for (const x of [-L / 2 + 0.28, L / 2 - 0.28]) { for (const g of [-1, 1]) { b.box(s, [0.045, 0.98, 0.1], [x + 0.035, 0.36, g * 0.43], { rot: [-g * 34, 0, 0], bevel: 0.006 }); b.cyl(bolt, 0.012, 0.13, [x, 0.41, g * 0.47], { rot: [0, 0, 90], seg: 6 }); } b.box(s, [0.045, 0.1, 1.74], [x - 0.012, 0.38, 0], { bevel: 0.006 }); b.box(s, [0.045, 0.1, 0.72], [x - 0.012, 0.67, 0], { bevel: 0.006 }); }
  b.cbox('wood', [L, 0.05, 0.76], [0, 0.74, 0]); for (const z of [-0.72, 0.72]) b.cbox('wood', [L, 0.05, 0.3], [0, 0.45, z]); for (const x of [-L / 2 + 0.28, L / 2 - 0.28]) b.cbox('wood', [0.08, 0.7, 1], [x, 0.36, 0]);
  if (!flag(p, 'set', true)) return; // something left on the table
  const mug = b.pal(pick(r, ['#c0432f', '#2d5f86', '#e4dfd2']), 0.3), th = b.pal('#3c5e4a', 0.3, 0.4), steel = b.pal('#b9bcbd', 0.25, 0.9), y = 0.76;
  b.lathe(th, [[0.045, 0], [0.047, 0.02], [0.047, 0.2], [0.036, 0.225]], [0.35, y, 0.1], { seg: 16 }); b.cyl(steel, [0.038, 0.034], 0.06, [0.35, y + 0.255, 0.1], { seg: 14, bevel: 0.006 }); for (const [x, z] of [[0.12, -0.14], [-0.3, 0.16]] as P2[]) { b.lathe(mug, [[0.032, 0], [0.04, 0.01], [0.041, 0.088], [0.036, 0.088], [0.034, 0.015], [0, 0.012]], [x, y, z], { seg: 16 }); b.tube(mug, arcPts(0, 0, 0.026, -90, 90, 8).map(([a, c]): P3 => [x + 0.038 + a, y + 0.045 + c, z]), 0.005, { seg: 5 }); }
  b.at([-0.05, y, -0.02], () => { b.box(b.timber('#d9b98c'), [0.34, 0.018, 0.2], [0, 0.009, 0], { bevel: 0.006 }); for (let i = 0; i < 3; i++) b.lathe(b.pal(['#a3281e', '#b7421f', '#7d9a34'][i], 0.25), [[0, 0.012], [0.02, 0.006], [0.037, 0.028], [0.036, 0.05], [0.018, 0.066], [0, 0.058]], [-0.08 + i * 0.08, 0.018, (i % 2) * 0.05 - 0.02], { seg: 14, sharp: 80 }); }, [0, 24, 0]);
}

function statue(b: Build, p: PrefabParams): void {
  const h = num(p, 'height', 1.5), k = str(p, 'figure', 'orb'), st = b.tex('beige_wall_001', { tint: '#cbc5b8' }), br = b.pal('#4c5a48', 0.42, 0.75), dark = b.pal('#6b5638', 0.35, 0.85), w = 1.1; b.wear = (_x, y) => [Math.max(0, 0.6 - y * 0.8), 0.1];
  for (const [ww, y, t] of [[w + 0.9, 0.09, 0.18], [w + 0.45, 0.27, 0.18]]) b.box(st, [ww, t, ww], [0, y, 0], { bevel: 0.02, c: 'concrete' }); b.box(st, [w, h - 0.36, w], [0, 0.36 + (h - 0.36) / 2, 0], { bevel: 0.02, c: 'concrete' }); b.box(st, [w + 0.18, 0.12, w + 0.18], [0, 0.42, 0], { bevel: 0.04 }); b.box(st, [w + 0.2, 0.14, w + 0.2], [0, h - 0.06, 0], { bevel: 0.05 }); b.wear = undefined;
  b.shadow(false, () => b.plane(b.art('plaque', 300, 170, (g, W, H) => { g.fillStyle = '#4a3b22'; g.fillRect(0, 0, W, H); g.strokeStyle = '#b99b5c'; g.lineWidth = 5; g.strokeRect(10, 10, W - 20, H - 20); g.fillStyle = '#d9bd7c'; g.font = '600 26px Georgia, serif'; g.fillText('TO THE FIRST', W / 2, 55); g.fillText('WHO LOOKED UP', W / 2, 88); g.font = 'italic 20px Georgia, serif'; g.fillText('1911', W / 2, 128); }), 0.52, 0.3, [0, h * 0.62, w / 2 + 0.004]));
  if (k === 'obelisk') { b.at([0, h, 0], () => { b.extrude(st, [[-0.32, 0], [0.32, 0], [0.2, 3.6], [0, 3.95], [-0.2, 3.6]], 0.4, [0, 0, 0], { bevel: 0.1 }); b.cbox('concrete', [0.55, 3.8, 0.4], [0, 1.9, 0]); }); }
  else if (k === 'orb') { b.at([0, h + 0.95, 0], () => { for (let i = 0; i < 4; i++) b.at([0, 0, 0], () => b.tube(i % 2 ? dark : br, arcPts(0, 0, 0.78 - i * 0.05, 0, 360, 40).slice(0, 40).map(([x, y]): P3 => [x, y, 0]), 0.035 - i * 0.004, { seg: 8, closed: true, c: 'metal' }), [i * 38, i * 47, 0]); b.sphere(dark, 0.26, [0, 0, 0], { seg: 24 }); b.ccyl('metal', 0.26, 0.4, [0, 0, 0]); b.tube(br, [[0, 0.26, 0], [0, 0.95, 0]], 0.02, { seg: 6 }); b.cyl(br, [0.2, 0.07], 0.22, [0, -0.86, 0], { seg: 16 }); }); }
  else if (k === 'wings') b.at([0, h, 0], () => { // two swept blades that nearly touch at the foot
    b.cyl(br, [0.42, 0.36], 0.1, [0, 0.05, 0], { seg: 32, bevel: 0.02 });
    for (const g of [-1, 1]) for (let q = 0; q < 3; q++) { const L = 3.3 - q * 0.75, lean = 0.3 + q * 0.34, blade = (v: number): { c: P3; w: number; a: number } => { const t = v ** 0.9; return { c: [g * (0.1 + q * 0.03 + lean * t ** 1.7 * 1.25), 0.08 + L * t * (1 - 0.08 * t), -0.16 * q - 0.3 * t * t], w: (0.36 - q * 0.05) * (0.55 + 0.75 * Math.sin(Math.min(1, t * 1.05) * Math.PI * 0.62)) * (1 - t ** 5), a: 0.5 + 0.5 * t }; }; const ring: P2[] = arcPts(0, 0, 1, 0, 360, 14).slice(0, 14).map(([x, y]) => [x, y * 0.16 * (1 - 0.3 * x)]);
      b.grid(q === 1 ? dark : br, 14, 26, (u, v) => { const { c, w, a } = blade(v), [x, y] = ring[Math.round(u * 14) % 14], X = x * w * 0.5, Y = y * w; return [c[0] + g * (X * Math.sin(a) + Y * Math.cos(a)), c[1], c[2] + X * Math.cos(a) - Y * Math.sin(a)]; }, { closedU: true, double: true }); }
    for (const g of [-1, 1]) { b.cbox('metal', [0.35, 1.7, 0.4], [g * 0.2, 0.9, -0.1], [0, 0, -g * 8]); b.cbox('metal', [0.35, 1.7, 0.4], [g * 0.75, 2.35, -0.35], [0, 0, -g * 28]); }
  });
}

function stoneBridge(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 16), W = num(p, 'width', 4), spans = num(p, 'arches', 1), rise = num(p, 'hump', 0.9), clear = num(p, 'clearance', 3), st = b.tex('rock_wall_08', { variation: 0.5, tint: '#d2cdc2' }), ring = b.tex('rock_wall_08', { variation: 0.5, tint: '#fff3dc' }), cob = b.tex('cobblestone_floor_04'), r = b.rng, y = (x: number): number => clear + 0.75 + rise * (1 - (2 * x / L) ** 2), pier = 1.3, sw = (L - 2.4 - (spans - 1) * pier) / spans, base = -1.2;
  b.wear = (_x, Y) => [Math.max(0, 0.5 - Y * 0.25), 0.1]; const arches = Array.from({ length: spans }, (_, i) => -L / 2 + 1.2 + sw / 2 + i * (sw + pier)), rad = (sw * sw * 0.25 + clear * clear) / (2 * clear), flat = sw / 2 > clear;
  const arch = (cx: number, o = 0, n = 22): P2[] => (flat ? (() => { const a = (Math.asin(Math.min(1, sw / 2 / rad)) * 180) / Math.PI; return arcPts(cx, clear - rad, rad + o, 90 + a, 90 - a, n); })() : [...arcPts(cx, clear - sw / 2, sw / 2 + o, 180, 0, n)]);
  const prof = (n: number): P2[] => { const bottom: P2[] = []; for (const cx of [...arches].reverse()) { const a = arch(cx, 0, n).reverse(); bottom.push([cx + sw / 2, base], ...a, [cx - sw / 2, base]); } const top: P2[] = Array.from({ length: 17 }, (_, i): P2 => { const x = -L / 2 + (i * L) / 16; return [x, y(x)]; }); return [...top, [L / 2, base], ...bottom, [-L / 2, base]]; };
  b.extrude(st, prof(22), W, [0, 0, 0], { smooth: 40 }); b.cmesh('rock', (m) => m.extrude(m.pal('#fff'), prof(9), W));
  for (const cx of arches) { const nv = Math.max(9, Math.round((sw * 1.6) / 0.42)) | 1, a = arch(cx, 0, nv), o = arch(cx, 0.42, nv); for (let i = 0; i < nv; i++) for (const g of [-1, 1]) b.at([0, 0, (g * W) / 2], () => b.extrude(ring, [a[i], a[i + 1], o[i + 1], o[i]], 0.12 + r() * 0.03, [0, 0, 0], { bevel: 0.015, tone: 0.82 + r() * 0.18 })); b.opening([cx, clear * 0.52, 0], [sw * 0.8, clear * 0.85]); }
  for (let i = 1; i < spans; i++) { const x = (arches[i - 1] + arches[i]) / 2; for (const g of [-1, 1]) b.at([x, 0, (g * W) / 2], () => b.extrude(st, [[-pier / 2, 0], [pier / 2, 0], [0, 0.85]], 2.2 - base, [0, base + (2.2 - base) / 2, 0], { rot: [-90, 0, g > 0 ? 180 : 0], c: undefined }), [0, 0, 0]); }
  const n = 16, X = (i: number): number => -L / 2 + (i * L) / n; for (let i = 0; i < n; i++) b.quad(cob, [X(i), y(X(i)) + 0.02, W / 2 - 0.35], [X(i + 1), y(X(i + 1)) + 0.02, W / 2 - 0.35], [X(i + 1), y(X(i + 1)) + 0.02, -W / 2 + 0.35], [X(i), y(X(i)) + 0.02, -W / 2 + 0.35]);
  for (const g of [-1, 1]) { const z = g * (W / 2 - 0.18), pr: P2[] = [...Array.from({ length: 17 }, (_, i): P2 => [X(i), y(X(i)) - 0.05]), ...Array.from({ length: 17 }, (_, i): P2 => [X(16 - i), y(X(16 - i)) + 0.85])]; b.extrude(st, pr, 0.36, [0, 0, z]); b.cmesh('rock', (m) => m.extrude(m.pal('#fff'), pr, 0.36, [0, 0, z])); for (let i = 0; i < n; i++) { const a = X(i), c = X(i + 1), xm = (a + c) / 2; b.box(ring, [Math.hypot(c - a, y(c) - y(a)) - 0.01, 0.16, 0.46], [xm, (y(a) + y(c)) / 2 + 0.92, z], { bevel: 0.025, rot: [0, 0, (Math.atan2(y(c) - y(a), c - a) * 180) / Math.PI], tone: 0.85 + r() * 0.15 }); } for (const e of [-1, 1]) { { const top = y(L / 2) + 1.22; b.box(st, [0.62, top - base, 0.62], [e * (L / 2 - 0.2), (top + base) / 2, z], { bevel: 0.02, c: 'rock' }); } b.box(ring, [0.76, 0.18, 0.76], [e * (L / 2 - 0.2), y(L / 2) + 1.3, z], { bevel: 0.05 }); } }
  b.wear = undefined;
}

const G = ['garden', 'village'];
const rise = () => pNum('rise', ['Rise', 'Eğim'], 0, -3, 3, 0.05);
export const garden: PrefabDef[] = [
  def('stone_wall', ['Stone wall', 'Taş duvar'], 'structure', [pSel('kind', ['Kind', 'Tür'], 'dry', { dry: ['Dry stone', 'Kuru taş'], ashlar: ['Cut stone', 'Kesme taş'] }), pNum('length', ['Length', 'Uzunluk'], 6, 1, 20, 0.5), pNum('height', ['Height', 'Yükseklik'], 1.1, 0.4, 3, 0.1), rise(), pSeed()], stoneWall, G),
  def('wooden_fence', ['Wooden fence', 'Ahşap çit'], 'structure', [pSel('kind', ['Kind', 'Tür'], 'rail', { rail: ['Post and rail', 'Kirişli'], picket: ['Picket', 'Sivri tahtalı'], panel: ['Boards', 'Kapalı tahta'] }), pNum('length', ['Length', 'Uzunluk'], 6, 1, 20, 0.5), pNum('height', ['Height', 'Yükseklik'], 1.15, 0.6, 2.4, 0.05), rise(), pSel('color', ['Colour', 'Renk'], 'natural', { natural: ['Weathered', 'Eskimiş'], white: ['White', 'Beyaz'], brown: ['Brown', 'Kahverengi'], dark: ['Dark', 'Koyu'] }), pSeed()], fence, G),
  def('hedge', ['Hedge', 'Çalı çit'], 'nature', [pSel('kind', ['Kind', 'Tür'], 'box', { box: ['Boxwood', 'Şimşir'], beech: ['Beech', 'Kayın'] }), pNum('length', ['Length', 'Uzunluk'], 4, 1, 10, 0.5), pNum('height', ['Height', 'Yükseklik'], 1.4, 0.4, 3, 0.1), pNum('depth', ['Depth', 'Kalınlık'], 0.8, 0.4, 2, 0.1), rise(), pNum('wild', ['Overgrown', 'Bakımsızlık'], 0.35, 0, 1, 0.05), pSeed()], hedge, G),
  def('gazebo', ['Gazebo', 'Kameriye'], 'structure', [pNum('radius', ['Radius', 'Yarıçap'], 2.4, 1.8, 4, 0.1), pSel('color', ['Colour', 'Renk'], 'white', { white: ['White', 'Beyaz'], wood: ['Wood', 'Ahşap'] }), pLit()], gazebo, G),
  def('picnic_table', ['Picnic table', 'Piknik masası'], 'prop', [pSel('kind', ['Kind', 'Tür'], 'new', { new: ['New', 'Yeni'], old: ['Weathered', 'Yıpranmış'] }), pNum('length', ['Length', 'Uzunluk'], 1.8, 1.4, 3, 0.1), pBool('set', ['Things on it', 'Üzerinde eşya'], true), pSeed()], picnic, G),
  def('statue', ['Statue', 'Heykel'], 'prop', [pSel('figure', ['Figure', 'Figür'], 'orb', { orb: ['Armillary sphere', 'Halkalı küre'], wings: ['Wings', 'Kanatlar'], obelisk: ['Obelisk', 'Dikilitaş'], none: ['Plinth only', 'Yalnızca kaide'] }), pNum('height', ['Plinth height', 'Kaide yüksekliği'], 1.5, 0.8, 3, 0.1)], statue, G),
  def('stone_bridge', ['Stone bridge', 'Taş köprü'], 'structure', [pNum('length', ['Length', 'Uzunluk'], 16, 8, 60, 0.5), pNum('width', ['Width', 'Genişlik'], 4, 2.5, 9, 0.5), pNum('arches', ['Arches', 'Kemer'], 1, 1, 5), pNum('clearance', ['Arch height', 'Kemer yüksekliği'], 3, 1.5, 10, 0.1), pNum('hump', ['Hump', 'Kambur'], 0.9, 0, 3, 0.1), pSeed()], stoneBridge, ['landmark', ...G]),
];
