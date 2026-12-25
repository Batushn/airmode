// Garden and pot plants from single leaf quads: the shader cuts the outlines, so a tomato plant costs a few hundred triangles.
import type { Build, P3 } from './build';
import { pick } from './build';
import { blade, nature, type LeafShape } from './nature';
import { mulberry } from './palette';

const GOLDEN = 137.5;

/** Geraniums that fill an area of w x d metres, roots at y = 0. */
export function bloom(b: Build, w: number, d: number, count: number, color?: string): void {
  const r = b.rng, g = ['#4a6d33', '#64863f', '#3a572a'].map((c) => nature(b, c, 'leaf')), stalk = b.pal('#64803f', 0.6), fl = nature(b, color ?? pick(r, ['#c0242f', '#d9527f', '#dba033', '#e4dfec']), 'leaf'), D = 180 / Math.PI;
  for (let i = 0; i < count; i++) b.at([(r() - 0.5) * w, 0, (r() - 0.5) * d], () => {
    const h = 0.09 + r() * 0.12, a0 = r() * 360;
    for (let k = 0; k < 7; k++) { const q = 0.055 + r() * 0.03; b.at([0, h * (0.3 + 0.12 * k) - 0.02, 0], () => b.at([0, 0, 0.018 + (7 - k) * 0.008], () => blade(b, g[(i + k) % 3], 'round', q * 1.08, q, { tone: 0.7 + 0.05 * k + r() * 0.1 })), [-8 - r() * 30, a0 + k * GOLDEN, 0]); }
    if (i % 5 < 3) { // a ball of florets on a stem
      const y = h + 0.05 + r() * 0.05, R = 0.02 + r() * 0.01, n = 22; b.tube(stalk, [[0, 0, 0], [0.006, y, 0]], 0.002, { seg: 3 });
      for (let k = 0; k < n; k++) { const v = 1 - (2 * (k + 0.5)) / n, f = 0.021 + r() * 0.007, lift = R * (0.86 + r() * 0.3), tone = 0.66 + r() * 0.34; b.at([0.006, y, 0], () => b.at([0, -f / 2, lift], () => blade(b, fl, 'floret', f, f, { tone }), [-90, 0, 0]), [-Math.asin(v) * D, k * GOLDEN + r() * 30, 0]); }
    }
  }, [r() * 10 - 5, r() * 360, r() * 10 - 5]);
}

/** Tomatoes tied to a stake: compound leaves around the stem, trusses that ripen from the bottom. `fine` false: for a look from the other end of the house. */
export function tomato(b: Build, pos: P3, h: number, seed: number, fine: boolean): void {
  const r = mulberry(seed * 7919 + 3), g = ['#4d6e30', '#5f8238', '#3f5f2b'].map((c) => nature(b, c, 'leaf')), stem = b.pal('#5d7a3c', 0.7), yellow = seed % 4 === 0, n = 21, top = h * 0.97;
  b.at(pos, () => {
    b.cyl(b.pal('#a58a5c', 0.9), 0.008, h + 0.25, [0.012, (h + 0.25) / 2, 0], { seg: 5 }); if (fine) b.tube(stem, [[0, 0, 0], [0.012, h * 0.35, 0.014], [-0.006, h * 0.7, -0.01], [0.006, top, 0]], 0.006, { seg: 5 });
    for (let i = 0; i < n; i++) { const t = i / (n - 1), l = (0.21 + 0.13 * Math.sin(Math.min(1, t * 1.4 + 0.25) * Math.PI)) * (0.85 + r() * 0.3), a = i * GOLDEN + r() * 25; b.at([0, h * 0.12 + t * (top - h * 0.12), 0], () => blade(b, g[i % 3], 'pinnate', l * 0.92, l, { bend: 1.15 + r() * 0.6 - t * 0.6, seg: fine ? 3 : 1, tone: 0.72 + 0.28 * t }), [-34 - t * 30 + r() * 12, a, 0]); }
    for (let k = 0; k < 3; k++) { const y = h * (0.2 + 0.23 * k), a = k * 150 + r() * 60, ripe = b.pal(k === 2 ? '#7f9436' : yellow ? (k ? '#d59b25' : '#dda61f') : k ? '#c4461e' : '#b3211a', 0.28); b.at([0, y, 0], () => { if (fine) b.tube(stem, [[0, 0.05, 0], [0, 0.045, 0.05], [0, -0.05, 0.075]], 0.0025, { seg: 3 }); for (let j = 0; j < (fine ? 4 : 2); j++) b.sphere(ripe, (0.031 - 0.003 * j) * (k === 2 ? 0.8 : 1), [(j % 2 ? 0.026 : -0.022), 0.012 - j * 0.03, 0.072 + 0.012 * (j % 3)], { seg: fine ? 11 : 5 }); }, [0, a, 0]); }
  });
}
/** A head of lettuce: whorls of frilled leaves, the inner ones upright. */
export function lettuce(b: Build, pos: P3, seed: number): void {
  const r = mulberry(seed * 977 + 11), red = seed % 3 === 0, g = (red ? ['#5b3a34', '#6d5a3a', '#7c8a45'] : ['#5f8a35', '#7ea544', '#9dbd59']).map((c) => nature(b, c, 'leaf'));
  b.at(pos, () => { for (let i = 0; i < 15; i++) { const t = i / 14, q = 0.17 - 0.07 * t; b.at([0, 0.004 + 0.015 * t, 0], () => blade(b, g[Math.min(2, Math.floor(t * 3))], 'round', q * 1.1, q, { bend: 0.7 - 1.3 * t, seg: 2, tone: 0.75 + 0.25 * t }), [-12 - t * 58 + r() * 8, i * GOLDEN + r() * 20, 0]); } });
}
/** Low bushy herbs and young plants. */
export function herb(b: Build, pos: P3, h: number, seed: number, shape: LeafShape = 'ovate'): void {
  const r = mulberry(seed * 541 + 5), g = ['#46672c', '#5c8038', '#76984a'].map((c) => nature(b, c, 'leaf')), stem = b.pal('#5d7a3c', 0.7), n = Math.round(14 + h * 75);
  b.at(pos, () => {
    for (let k = 0; k < 3; k++) b.tube(stem, [[0, 0, 0], [Math.sin(k * 2.1) * h * 0.22, h * 0.75, Math.cos(k * 2.1) * h * 0.22]], 0.003, { seg: 3 });
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, R = h * 0.34 * Math.sin(Math.min(1, 0.25 + t * 0.85) * Math.PI) * (0.4 + 0.6 * r()), a = i * GOLDEN, l = (0.07 + h * 0.1) * (0.8 + r() * 0.5) * (1.1 - 0.4 * t); b.at([Math.sin(a / 57.3) * R, h * (0.12 + 0.85 * t), Math.cos(a / 57.3) * R], () => blade(b, g[(i * 2 + (t > 0.7 ? 1 : 0)) % 3], shape, l * 0.62, l, { bend: 0.5, seg: 1, tone: 0.6 + 0.4 * t }), [-10 - t * 45 + r() * 20, a, 0]); }
  });
}
/** Runners that hang over the rim of a pot of radius `rim`, foot at y = 0. */
export function trailer(b: Build, rim: number, drop: number, n: number, k = 1): void {
  const r = b.rng, g = ['#4c7a3a', '#6a9450', '#3c6431'].map((c) => nature(b, c, 'leaf')), stem = b.pal('#5e7d42', 0.6);
  for (let i = 0; i < n; i++) b.at([0, 0, 0], () => {
    const L = drop * (0.45 + r() * 0.65), m = Math.round(L / (0.042 * k)); b.tube(stem, [[0, 0, 0], [0, 0.045 * k, rim * 0.75], [0, 0.01, rim * 1.12], [0, -L, rim * 1.22]], 0.0016 * k, { seg: 3 });
    for (let j = 0; j < 3; j++) b.at([0, 0.03 * k + j * 0.012 * k, rim * (0.25 + 0.3 * j)], () => blade(b, g[(i + j) % 3], 'heart', 0.05 * k, 0.058 * k, { bend: 0.5 }), [-20 - r() * 20, r() * 120 - 60, 0]);
    for (let j = 0; j < m; j++) b.at([0, -0.01 - ((j + 0.3) / m) * L, rim * (1.13 + (0.09 * j) / m)], () => blade(b, g[(j + i) % 3], 'heart', 0.043 * k, (0.052 + r() * 0.012) * k, { bend: 0.4, tone: 0.8 + r() * 0.2 }), [52 + r() * 22, (j % 2 ? 52 : -52) + r() * 24, 0]);
  }, [0, (i * 360) / n + r() * 25, 0]);
}
