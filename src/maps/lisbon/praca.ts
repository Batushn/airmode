// Praça do Comércio laid out on the ground: calçada borders in front of the arcades and along the road, bands of basalt that divide the
// limestone into panels, slot drains with their gratings, covers, the stains where water stands and people go. Then the shore road: kerbs,
// markings, crossings, gullies, bollards, signals. Everything in the coordinates of the plan, where the square is level at G.
import { prefab, num as kNum, select as kSel } from '../../world/prefabs/industrial/define';
import type { Kit } from '../../world/prefabs/industrial/kit';
import type { Build } from '../../world/prefabs/urban/lib/build';
import { def } from '../../world/prefabs/urban/lib/def';
import { marble, TEX } from '../ephesus/stone';
import { fbm, REPAIRS, ROUTES } from './ground';
import { G, KING, QUAY, ROAD, SQ } from './plan';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const rnd = (seed: number): (() => number) => { let a = seed; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; };

/** Setts of about 5.5 cm in rows, each one dark basalt or pale limestone by `dark(u, v)` in metres. */
function setts(g: Ctx, w: number, h: number, metres: number, dark: (u: number, v: number) => boolean, seed: number, o: { white?: number; black?: number } = {}): void {
  const r = rnd(seed), px = w / metres, cell = Math.max(4, Math.round(px * 0.056)), W = o.white ?? 1, B = o.black ?? 1;
  g.fillStyle = '#6d675c'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += cell) for (let x = -cell, off = (y / cell) % 2 ? cell / 2 : 0; x < w + cell; x += cell) {
    const cx = x + off + (r() - 0.5), cy = y + (r() - 0.5) * 0.6, d = dark((cx + cell / 2) / px, (cy + cell / 2) / px), v = r(), warm = r() * 10;
    g.fillStyle = d ? `rgb(${(70 + v * 22) * B},${(68 + v * 20) * B},${(64 + v * 18) * B})` : `rgb(${(176 + v * 24 + warm) * W},${(169 + v * 23 + warm * 0.7) * W},${(152 + v * 22) * W})`;
    g.fillRect(((cx % w) + w) % w, cy, cell - 1, cell - 1);
  }
}
/** Border of the square: a double line and a rope of black stone, 4.8 by 2.4 m. */
const borderArt = (g: Ctx, w: number, h: number): void => setts(g, w, h, 4.8, (u, v) => {
  if (v < 0.3 || v > 2.1) return false;
  if (v < 0.45 || v > 1.95) return true;
  const s = Math.sin((u / 1.6) * Math.PI * 2), a = 0.5, c = 1.2;
  if (Math.abs(v - (c + a * s)) < 0.09 || Math.abs(v - (c - a * s)) < 0.09) return true;
  // a black stone in every loop of the rope
  const k = Math.round((u - 0.4) / 0.8), du = u - (0.4 + k * 0.8); return Math.abs(du) + Math.abs(v - c) < 0.13;
}, 17);
/** Band of basalt between the panels, 5.6 by 0.7 m. */
const bandArt = (g: Ctx, w: number, h: number): void => setts(g, w, h, 5.6, (_, v) => v > 0.08 && v < 0.62, 29, { black: 1.08 });
/** Slot drain: granite edges, a cast iron grating with cross slots, 2 by 0.26 m. */
const drainArt = (g: Ctx, w: number, h: number): void => {
  const px = w / 2;
  g.fillStyle = '#8e8a80'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#2b2a27'; g.fillRect(0, 0.05 * px, w, h - 0.1 * px);
  for (let x = 0; x < w; x += 0.05 * px) { g.fillStyle = '#0c0c0b'; g.fillRect(x + 0.012 * px, 0.065 * px, 0.026 * px, h - 0.13 * px); }
  const r = rnd(5); g.fillStyle = 'rgba(120,72,40,0.25)'; for (let i = 0; i < 9; i++) g.fillRect(r() * w, 0.05 * px, 0.2 * px, h - 0.1 * px);
};
/** Square grating over a gully, granite frame, 0.7 m. */
const grateArt = (g: Ctx, w: number, h: number): void => {
  const px = w / 0.7;
  g.fillStyle = '#857f74'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#2a2825'; g.fillRect(0.09 * px, 0.09 * px, 0.52 * px, 0.52 * px);
  g.fillStyle = '#080807'; for (let i = 0; i < 7; i++) g.fillRect(0.12 * px, (0.12 + i * 0.068) * px, 0.46 * px, 0.035 * px);
  g.strokeStyle = '#5a554d'; g.lineWidth = 2; g.strokeRect(0.09 * px, 0.09 * px, 0.52 * px, 0.52 * px);
};
/** Round cast iron cover in a square granite frame, 0.9 m. */
const coverArt = (g: Ctx, w: number, h: number): void => {
  const c = w / 2, R = w * 0.4;
  g.fillStyle = '#8a857a'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#34322e'; g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#1a1917'; g.lineWidth = 2; for (const k of [0.92, 0.6, 0.3]) { g.beginPath(); g.arc(c, c, R * k, 0, Math.PI * 2); g.stroke(); }
  g.strokeStyle = '#4a4741'; g.lineWidth = 3; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.moveTo(c + Math.cos(a) * R * 0.32, c + Math.sin(a) * R * 0.32); g.lineTo(c + Math.cos(a) * R * 0.88, c + Math.sin(a) * R * 0.88); g.stroke(); }
  g.fillStyle = 'rgba(110,70,40,0.3)'; g.beginPath(); g.arc(c + R * 0.2, c - R * 0.1, R * 0.5, 0, Math.PI * 2); g.fill();
};

const X1 = SQ.x1, N0 = SQ.z0, S0 = ROAD.z0 - 3.2;
/** Where the borders run: inset from the arcade fronts. */
const IN = 1.6, OUT = 4.0;
export const GRID_X = [-66, -44, -22, 0, 22, 44, 66], GRID_Z = [14, 36, 58, 80, 102, 124];
export const COVERS: [number, number][] = [[-33, 25], [55, 47], [-60, 113], [30, 112], [-12, 136], [75, 8], [-77, 70], [10, 30], [-50, 50], [62, 140], [-70, 140], [40, 70]];

function square(b: Build): void {
  const border = b.art('lx-border', 512, 256, borderArt), band = b.art('lx-band', 512, 64, bandArt), drain = b.art('lx-drain', 256, 32, drainArt), grate = b.art('lx-grate', 128, 128, grateArt), cover = b.art('lx-cover', 128, 128, coverArt);
  // Patches where the paving was dug up and relaid: new limestone setts a shade whiter and cleaner, in straight rows, 2.8 m to a tile
  const relaid = [0, 1].map((i) => b.art(`lx-relaid-${i}`, 256, 256, (g, w, h) => setts(g, w, h, 2.8, () => false, 41 + i * 7, { white: 1.07 + i * 0.03 }))), T = 2.8, y = G + 0.012;
  b.shadow(false, () => { for (const [n, [x0, z0, x1, z1]] of REPAIRS.entries()) for (let a = x0; a < x1 - 1e-3; a += T) for (let c = z0; c < z1 - 1e-3; c += T) {
    const e = Math.min(x1, a + T), f = Math.min(z1, c + T), u = (e - a) / T, v = (f - c) / T;
    b.quad(relaid[n % 2]!, [a, y, f], [e, y, f], [e, y, c], [a, y, c], { uv: [0, 0, u, 0, u, v, 0, v] });
  } });
  /** Flat strip tiled along x or z, the last tile cut. */
  const strip = (s: typeof border, x0: number, z0: number, x1: number, z1: number, along: 'x' | 'z', tile: number, lift: number): void => {
    const y = G + lift, L = along === 'x' ? x1 - x0 : z1 - z0;
    for (let a = 0; a < L - 1e-3; a += tile) {
      const e = Math.min(L, a + tile), u = (e - a) / tile;
      if (along === 'x') b.quad(s, [x0 + a, y, z1], [x0 + e, y, z1], [x0 + e, y, z0], [x0 + a, y, z0], { uv: [0, 0, u, 0, u, 1, 0, 1] });
      else b.quad(s, [x0, y, z0 + a], [x0, y, z0 + e], [x1, y, z0 + e], [x1, y, z0 + a], { uv: [0, 0, u, 0, u, 1, 0, 1] });
    }
  };
  const tile = (s: typeof border, x: number, z: number, size: number, lift: number): void => { const h = size / 2, y = G + lift; b.quad(s, [x - h, y, z + h], [x + h, y, z + h], [x + h, y, z - h], [x - h, y, z - h]); };
  b.shadow(false, () => {
    // Calçada borders: along the three arcades and along the road
    strip(border, -X1 + IN, N0 + IN, X1 - IN, N0 + OUT, 'x', 4.8, 0.03);
    for (const e of [-1, 1]) strip(border, e < 0 ? -X1 + IN : X1 - OUT, N0 + OUT, e < 0 ? -X1 + OUT : X1 - IN, S0, 'z', 4.8, 0.03);
    strip(border, -X1 + IN, S0, X1 - IN, S0 + 2.4, 'x', 4.8, 0.03);
    // Bands of basalt that cut the limestone into panels; the axis is broken by the band round the king
    const kz0 = KING[1] - 12.7, kz1 = KING[1] + 12.7, kx = 14.7;
    for (const x of GRID_X) {
      const runs: [number, number][] = x === 0 ? [[N0 + OUT, kz0], [kz1, S0]] : [[N0 + OUT, S0]];
      for (const [z0, z1] of runs) strip(band, x - 0.35, z0, x + 0.35, z1, 'z', 5.6, 0.031);
    }
    for (const z of GRID_Z) {
      const runs: [number, number][] = z === KING[1] ? [[-X1 + OUT, -kx], [kx, X1 - OUT]] : [[-X1 + OUT, X1 - OUT]];
      for (const [x0, x1] of runs) strip(band, x0, z - 0.35, x1, z + 0.35, 'x', 5.6, 0.03);
    }
    // Slot drains just inside the borders, gratings where the bands meet them
    strip(drain, -X1 + OUT, N0 + OUT + 0.05, X1 - OUT, N0 + OUT + 0.31, 'x', 2, 0.032);
    strip(drain, -X1 + OUT, S0 - 0.31, X1 - OUT, S0 - 0.05, 'x', 2, 0.032);
    for (const e of [-1, 1]) strip(drain, e < 0 ? -X1 + OUT + 0.05 : X1 - OUT - 0.31, N0 + OUT + 0.31, e < 0 ? -X1 + OUT + 0.31 : X1 - OUT - 0.05, S0 - 0.31, 'z', 2, 0.032);
    for (const x of GRID_X) { tile(grate, x, N0 + OUT + 0.18, 0.7, 0.034); tile(grate, x, S0 - 0.18, 0.7, 0.034); }
    for (const z of GRID_Z) for (const e of [-1, 1]) tile(grate, e * (X1 - OUT - 0.18), z, 0.7, 0.034);
    for (const [x, z] of COVERS) tile(cover, x, z, 0.9, 0.033);
    // Gullies at the kerbs of the shore road
    for (let x = -132; x <= 132; x += 22) { tile(grate, x + 3, ROAD.z0 + 0.45, 0.6, 0.02); tile(grate, x - 3, ROAD.z1 - 0.45, 0.6, 0.02); }
  });
}

/** Stains where water stands, people sit and wait, the pigeons are fed; cracks in old slabs. A decal layer over the whole square. */
function stains(k: Kit): void {
  const y = G + 0.036, r = (a: number, b: number): number => k.r(a, b);
  k.solid = null; k.shadow = false;
  // Damp round every grating and along the low side of the drains
  for (const x of GRID_X) for (const z of [N0 + OUT + 0.18, S0 - 0.18]) k.floor('stain0', x + r(-0.3, 0.3), y, z + (z > 0 ? -0.5 : 0.5), r(1.6, 2.6), r(1.2, 2), r(0, 360), r(0.35, 0.55), '#3a352c');
  for (const z of GRID_Z) for (const e of [-1, 1]) k.floor('stain0', e * (X1 - OUT - 0.7), y, z + r(-0.3, 0.3), r(1.4, 2.4), r(1.2, 2), r(0, 360), r(0.3, 0.5), '#3a352c');
  for (const [x, z] of COVERS) k.floor('stain0', x + r(-0.4, 0.4), y, z + r(-0.4, 0.4), r(1.4, 2.2), r(1.2, 1.8), r(0, 360), r(0.2, 0.35), '#4a4236');
  // Along the routes: gum, spilt coffee, the grey of many feet
  for (const [ax, az, bx, bz, w] of ROUTES) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 9);
    for (let i = 0; i < n; i++) { const t = k.rnd(), x = ax + (bx - ax) * t + r(-w, w) * 0.5, z = az + (bz - az) * t + r(-w, w) * 0.5; k.floor(k.pick(['stain0', 'stain0', 'spall0']), x, y, z, r(0.6, 2.2), r(0.5, 1.8), r(0, 360), r(0.12, 0.3), '#5a5246'); }
  }
  // Cracked and chipped slabs, more of them in the older panels
  for (let i = 0; i < 70; i++) {
    const x = r(-X1 + 5, X1 - 5), z = r(N0 + 5, S0 - 2); if (Math.abs(x - KING[0]) < 16 && Math.abs(z - KING[1]) < 14) continue;
    const old = fbm(x, z, 34);
    if (k.rnd() > 0.35 + old) continue;
    k.floor(k.pick(['crack0', 'spall0', 'spall1']), x, y, z, r(0.6, 1.6), r(0.6, 2.4), r(0, 360), r(0.25, 0.5), '#3d382f');
  }
  // The edges of the repaired patches: new mortar, a line of dirt along the old stone
  for (const [x0, z0, x1, z1] of REPAIRS) for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]] as const) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 3));
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; k.floor('grime', ax + (bx - ax) * t, y, az + (bz - az) * t, L / n * 1.1, 0.35, Math.atan2(bz - az, bx - ax) * -180 / Math.PI, 0.35, '#6a6252'); }
  }
  // Round the king: where people sit on the steps and the pigeons are fed
  for (let i = 0; i < 22; i++) { const a = k.rnd() * Math.PI * 2, d = r(13, 17); k.floor('stain0', KING[0] + Math.cos(a) * d, y + 0.002, KING[1] + Math.sin(a) * d * 0.85, r(0.8, 2), r(0.6, 1.6), r(0, 360), r(0.15, 0.3), '#4c463c'); }
  // Damp along the quay edge, a puddle or two where the stone has sunk
  for (let x = -140; x < 140; x += 6) k.floor('grime', x + r(-1, 1), y, QUAY - 0.8, r(5, 7), r(1.2, 2.2), 180 + r(-4, 4), r(0.3, 0.5), '#3e3a30');
  // Weather on the fronts of the wings (laid out as wingRow in lisbon.ts: 6.8 m of arcade, two floors of 4.1 m, a window over every arch).
  // Rain runs down from the sills and the balcony slabs, soot and dust gather under the cornice; some wings were painted longer ago.
  const half = 15.6, nl = 79 - half, WINGS: [cx: number, cz: number, yaw: number, L: number][] = [
    [-(half + nl / 2), N0, 0, nl], [half + nl / 2, N0, 0, nl], ...[0, 1, 2].map((i): [number, number, number, number] => [-X1, -7 + i * 54, 90, 54]), ...[0, 1, 2].map((i): [number, number, number, number] => [X1, -7 + i * 54, -90, 54]),
  ];
  k.detail(420, () => {
    for (const [cx, cz, yaw, L] of WINGS) {
      const cols = Math.max(1, Math.round(L / 4.6)), pitch = L / cols, age = r(0.55, 1.1), H = 6.8 + 2 * 4.1;
      k.at(cx, G, cz, () => {
        for (let c = 0; c < cols; c++) {
          const lx = -L / 2 + pitch * (c + 0.5), wz = yaw === 90 ? cz - lx : yaw === -90 ? cz + lx : 0;
          if (yaw !== 0 && wz < N0 + 1) continue; // behind the north wing
          if (k.rnd() < 0.8) { const h = r(1.1, 2.9); k.decal(k.pick(['streak0', 'streak1', 'streak0', 'leak']), lx + r(-0.15, 0.15), 11.7 - h / 2 + 0.05, r(0.9, 1.5), h, { z: 0.035, alpha: r(0.3, 0.6) * age, flipX: k.chance(0.5) }); }
          if (k.rnd() < 0.7) { const h = r(0.7, 1.6); k.decal(k.pick(['streak0', 'streak1']), lx + r(-0.3, 0.3), 6.85 - h / 2, r(1.0, 1.8), h, { z: 0.035, alpha: r(0.3, 0.55) * age, flipX: k.chance(0.5) }); }
          k.decal('grime', lx, H - 0.75, pitch * 1.08, r(1.0, 1.6), { z: 0.03, alpha: r(0.25, 0.5) * age, flipX: k.chance(0.5) });
        }
      }, yaw);
    }
  });
  k.detail(140, () => { for (const [x, z, w, d] of [[-31, 147.6, 2.2, 1.1], [47, 147.9, 1.6, 0.9], [-66, -6.8, 1.4, 0.8]] as const) { k.use(k.s.puddle); k.at(x, y + 0.003, z, () => k.quad([-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0, -d / 2], [-w / 2, 0, -d / 2], { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }), k.r(0, 360)); } });
}

/** 40 m of the shore road: kerbs, markings, wear of the asphalt; on the square also crossings, bollards and signals. x along the road, z as in the plan. */
function shore(k: Kit, p: { n(key: string): number; s(key: string): string }): void {
  const L = p.n('length'), onSquare = p.s('kind') !== 'plain', cross = p.s('kind') === 'crossing', y = G + 0.012, z0 = ROAD.z0, z1 = ROAD.z1, zc = (z0 + z1) / 2, r = (a: number, b: number): number => k.r(a, b);
  k.solid = null; k.shadow = false;
  const crossing = (x: number): boolean => cross && Math.abs(x) < 4.2;
  // Kerbs of grey limestone with a chamfer on the road side, the gutter of darker setts below them
  k.hit('concrete', () => {
    for (const z of [z0, z1]) for (let x = -L / 2; x < L / 2 - 0.01; x += 5) {
      const xm = x + 2.5, lo = crossing(xm);
      marble(k, 'plain', [0.74 + r(-0.04, 0.04), 0.73 + r(-0.04, 0.03), 0.69 + r(-0.03, 0.03)]);
      k.box(xm, G + (lo ? 0.03 : 0.075), z, 4.97, lo ? 0.06 : 0.15, 0.3, { skip: '-y' });
    }
  });
  // Markings: double line in the middle, dashes between the lanes, edge lines; worn where the wheels run
  for (let x = -L / 2; x < L / 2 - 0.01; x += 6) {
    if (crossing(x + 3)) continue;
    for (const dz of [-0.12, 0.12]) k.floor('line', x + 3, y, zc + dz, 6.05, 0.12, 0, r(0.6, 0.85));
    for (const dz of [-3.5, 3.5]) if (Math.round((x + L / 2) / 6) % 2 === 0) k.floor('line', x + 3, y, zc + dz, 3, 0.13, 0, r(0.5, 0.8));
    for (const zz of [z0 + 0.55, z1 - 0.55]) k.floor('line', x + 3, y, zz, 6.05, 0.12, 0, r(0.45, 0.7));
  }
  // Asphalt: oil in the lanes, tyre marks, cracks, patches
  for (let i = 0; i < L / 4; i++) { const lane = k.pick([-5.25, -1.75, 1.75, 5.25]); k.floor(k.pick(['stain0', 'stain0', 'tyre', 'crack0']), r(-L / 2, L / 2), y + 0.001, zc + lane + r(-0.9, 0.9), r(1, 3), r(0.5, 1.6), r(-8, 8), r(0.3, 0.6), '#202020'); }
  k.tex('clean_asphalt', { variation: 0.5 }, 0.72);
  for (let i = 0; i < L / 30; i++) { const w = r(1.2, 4), d = r(1, 3.4), x = r(-L / 2 + w, L / 2 - w), z = zc + k.pick([-4, -1, 2, 4.5]); k.quad([x - w / 2, y + 0.002, z + d / 2], [x + w / 2, y + 0.002, z + d / 2], [x + w / 2, y + 0.002, z - d / 2], [x - w / 2, y + 0.002, z - d / 2]); }
  if (!onSquare) return;
  // Zebra crossing on the axis from the arch to the columns, stop lines
  if (cross) for (let x = -3.5; x <= 3.5; x += 1) k.floor('line', x, y + 0.002, zc, z1 - z0 - 1.2, 0.5, 90, r(0.7, 0.9));
  if (cross) for (const [x, a, b] of [[-6.2, z0 + 0.6, zc - 0.3], [6.2, zc + 0.3, z1 - 0.6]] as const) k.floor('line', x, y + 0.002, (a + b) / 2, b - a, 0.3, 90, 0.8);
  // Bollards of painted iron on both kerbs, a gap at the crossing; far away a post
  const posts = (f: (x: number, z: number) => void): void => { for (const z of [z0 - 0.55, z1 + 0.55]) for (let x = -L / 2 + 1.5; x < L / 2; x += 3) if (!cross || Math.abs(x) >= 5.5) f(x, z); };
  k.detail(110, () => k.hit('metal', () => posts((x, z) => { k.steel('#2a2c2b', 0.3); k.at(x, G, z, () => k.lathe([[0.1, 0], [0.11, 0.06], [0.085, 0.12], [0.075, 0.72], [0.09, 0.76], [0.09, 0.8], [0.06, 0.88], [0, 0.9]], 8)); })), true);
  k.range = [110, 1e5]; posts((x, z) => { k.steel('#2a2c2b', 0.3); k.box(x, G + 0.45, z, 0.16, 0.9, 0.16, { skip: '-y' }); }); k.range = undefined;
}

export const PRACA_PREFABS = [
  def('lx_praca', ['Paving of Praça do Comércio', 'Praça do Comércio döşemesi'], 'structure', [], square, ['lisbon']),
  prefab({ id: 'lx_stains', en: 'Stains on the square', tr: 'Meydandaki lekeler', cat: 'structure', tags: ['lisbon'], tex: [], build: stains }),
  prefab({
    id: 'lx_shore', en: 'Shore road', tr: 'Kıyı yolu', cat: 'structure', tags: ['lisbon', 'road'], tex: [...TEX, 'clean_asphalt'],
    params: [kNum('length', 'Length', 'Uzunluk', 40, 10, 80), kSel('kind', 'Where', 'Nerede', 'plain', [['plain', 'Along the river', 'Nehir boyunca'], ['square', 'At the square', 'Meydanda'], ['crossing', 'With a crossing', 'Yaya geçidiyle']])],
    build: shore,
  }),
];
