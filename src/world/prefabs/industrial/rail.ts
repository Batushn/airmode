// Railway: track, freight wagons, catenary; tunnels for road and rail.
import type { Cell } from './surfaces';
import { archRect, clamp, lerp, type Kit, type P2, type P3 } from './kit';
import { bool, color, num, prefab, seed, select, wear } from './define';
import { asphalt, ballast, conc, concFloor, concSlab, COOL, footing, ladder, pipe, plank, puddle, railing, SODIUM, streaks, TEX, grit } from './parts';

/** Two rails along x at gauge 1435 mm, foot on y = 0, centred at z. */
export function rails(k: Kit, x0: number, x1: number, z: number, wearAmount = 0.75): void {
  const L = x1 - x0, c = (x0 + x1) / 2;
  k.hit(null, () => { for (const s of [-0.754, 0.754]) { k.steel('#5d4638', wearAmount).profile([x0, 0, z + s], [x1, 0, z + s], [[-0.075, 0], [0.075, 0], [0.075, 0.012], [0.01, 0.032], [0.01, 0.125], [0.036, 0.135], [0.036, 0.168], [-0.036, 0.168], [-0.036, 0.135], [-0.01, 0.125], [-0.01, 0.032], [-0.075, 0.012]]); k.metal('#c4c6c6', 0.02).box(c, 0.1705, z + s, L, 0.005, 0.05, { skip: '-x+x-y' }); } });
  for (const s of [-0.754, 0.754]) k.cbox(c, 0.085, z + s, L, 0.17, 0.09, 'metal');
}
function trackBed(k: Kit, L: number, z: number, kind: string): void {
  // Trapezoid of ballast
  k.hit('rock', () => ballast(k, 0.92).profile([-L / 2, 0, z], [L / 2, 0, z], [[-2.3, -0.05], [2.3, -0.05], [1.66, 0.405], [-1.66, 0.405]]));
  const n = Math.round(L / 0.62);
  for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * L / n; if (kind === 'wood') k.hit(null, () => plank(k, k.r(0.38, 0.62)).box(x + k.r(-0.015, 0.015), 0.36, z + k.r(-0.03, 0.03), 0.25, 0.15, 2.5, { skip: '-y' })); else k.hit(null, () => conc(k, k.r(0.78, 0.95)).profile([x, 0.35, z - 1.27], [x, 0.35, z + 1.27], [[-0.14, -0.08], [0.14, -0.08], [0.1, 0.085], [-0.1, 0.085]])); }
  k.cbox(0, 0.39, z, L, 0.1, 2.5, 'concrete');
  k.at(0, 0.438, 0, () => rails(k, -L / 2, L / 2, z));
  k.detail(26, () => { k.steel('#4a4340', 0.7); for (let i = 0; i < n; i++) for (const s of [-0.754, 0.754]) for (const q of [-0.1, 0.1]) k.box(-L / 2 + (i + 0.5) * L / n, 0.455, z + s + q, 0.12, 0.035, 0.07); });
}
export const RAIL_TOP = 0.438 + 0.172;

const track = prefab({
  id: 'rail_track', en: 'Railway track', tr: 'Demiryolu hattı', cat: 'structure', tags: ['railway', 'modular'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 40, 5, 200, 5), num('tracks', 'Tracks', 'Hat sayısı', 1, 1, 6), select('sleepers', 'Sleepers', 'Traversler', 'concrete', [['concrete', 'Concrete', 'Beton'], ['wood', 'Wood', 'Ahşap']]), bool('buffer', 'Buffer stop', 'Tampon', false), seed(1)],
  tex: (p) => [...TEX.ballast, ...(p.s('sleepers') === 'wood' ? TEX.plank : TEX.conc)],
  build(k, p) {
    const L = p.n('length'), n = p.n('tracks');
    for (let i = 0; i < n; i++) {
      const z = (i - (n - 1) / 2) * 4.2; trackBed(k, L, z, p.s('sleepers'));
      if (p.b('buffer')) k.at(L / 2 - 0.6, RAIL_TOP, z, () => { k.solid = 'metal'; k.steel('#a5342a', 0.45); for (const s of [-0.754, 0.754]) { k.beam([-1.9, 0, s], [0, 1.0, s], 0.12, 0.12); k.beam([0.35, 0, s], [0, 1.05, s], 0.12, 0.12); } k.box(-0.02, 1.02, 0, 0.16, 0.36, 2.5, { bevel: 0.02 }); k.steel('#33383a', 0.4); for (const s of [-0.88, 0.88]) { k.cyl([-0.1, 1.02, s], [-0.42, 1.02, s], 0.1, 0.1, 10); k.cyl([-0.42, 1.02, s], [-0.47, 1.02, s], 0.23, 0.23, 16, { caps: true }); } k.at(-0.105, 0, 0, () => k.detail(120, () => k.decal('hazard', 0, 1.02, 1.3, 0.3)), -90); });
    }
  },
});

/** Two-axle bogie, wheels on the rail at y = 0, frame along x. */
function railBogie(k: Kit, x: number, w: number): void {
  k.at(x, 0, 0, () => {
    k.hit(null, () => {
      for (const q of [-0.9, 0.9]) { k.steel('#4b413b', 0.7).cyl([q, 0.46, -0.72], [q, 0.46, 0.72], 0.08, 0.08, 10); for (const s of [-0.75, 0.75]) { k.steel('#54463e', 0.6).cyl([q, 0.46, s - 0.065], [q, 0.46, s + 0.065], 0.46, 0.46, 24, { caps: true }); k.cyl([q, 0.46, s - Math.sign(s) * 0.09], [q, 0.46, s - Math.sign(s) * 0.055], 0.49, 0.49, 24, { caps: true }); k.metal('#a9acac', 0.05).cyl([q, 0.46, s - 0.05], [q, 0.46, s + 0.05], 0.463, 0.463, 24); } }
      for (const s of [-1, 1]) { k.steel('#2f3133', w); k.at(0, 0, s * 0.98, () => { k.poly([[-1.25, 0.36], [-1.25, 0.6], [-0.5, 0.68], [-0.42, 0.88], [0.42, 0.88], [0.5, 0.68], [1.25, 0.6], [1.25, 0.36], [0.62, 0.4], [0.42, 0.28], [-0.42, 0.28], [-0.62, 0.4]], [], 0.13, { bevel: 0.02 }); for (const c of [-0.9, 0.9]) k.box(c, 0.46, 0.04, 0.32, 0.28, 0.16, { bevel: 0.04 }); for (const c of [-0.2, 0, 0.2]) k.cyl([c, 0.36, 0], [c, 0.76, 0], 0.085, 0.085, 10); }); }
      k.steel('#2f3133', w).box(0, 0.72, 0, 0.5, 0.3, 1.9, { bevel: 0.03 });
    });
    k.cbox(0, 0.48, 0, 2.7, 0.9, 2.1, 'metal');
  });
}
function wagonEnds(k: Kit, L: number, y: number): void {
  for (const s of [-1, 1]) { k.steel('#2f3133', 0.4); for (const z of [-0.87, 0.87]) { k.cyl([s * L / 2, y, z], [s * (L / 2 + 0.42), y, z], 0.1, 0.08, 10); k.cyl([s * (L / 2 + 0.42), y, z], [s * (L / 2 + 0.48), y, z], 0.24, 0.24, 18, { caps: true }); } k.hit(null, () => { k.beam([s * L / 2, y - 0.04, 0], [s * (L / 2 + 0.3), y - 0.1, 0], 0.08); k.tube([[s * (L / 2 + 0.3), y - 0.1, 0.05], [s * (L / 2 + 0.33), y - 0.42, 0.05], [s * (L / 2 + 0.33), y - 0.42, -0.05], [s * (L / 2 + 0.3), y - 0.1, -0.05]], 0.02, 5); k.matte('#17181a').tube([[s * L / 2, y - 0.1, 0.4], [s * (L / 2 + 0.2), y - 0.4, 0.45], [s * (L / 2 + 0.3), y - 0.55, 0.42]], 0.025, 5); }); }
}

const wagon = prefab({
  id: 'freight_wagon', en: 'Freight wagon', tr: 'Yük vagonu', cat: 'vehicle', tags: ['railway'],
  params: [select('type', 'Type', 'Tip', 'box', [['box', 'Box car', 'Kapalı'], ['tank', 'Tank car', 'Sarnıç'], ['hopper', 'Hopper', 'Huni'], ['gondola', 'Open', 'Açık'], ['flat', 'Flat', 'Platform']]), num('count', 'Count', 'Adet', 1, 1, 8), bool('open', 'Doors open', 'Kapılar açık', true), bool('load', 'Loaded', 'Yüklü', true), bool('track', 'Stands on a track', 'Ray üstünde', true), color('color', 'Colour', 'Renk', '#7c3a2b'), num('graffiti', 'Graffiti', 'Grafiti', 0.6, 0, 1, 0.1), wear(0.45), seed(1)],
  tex: (p) => [...TEX.plank, ...TEX.gravel, ...(p.b('track') ? [...TEX.ballast, ...TEX.conc] : [])],
  build(k, p) {
    const n = p.n('count'), t = p.s('type'), css = p.s('color'), w = p.n('wear'), L = t === 'tank' ? 12.4 : t === 'hopper' ? 11.6 : 14, step = L + 1.02, gr = p.n('graffiti');
    if (p.b('track')) trackBed(k, n * step + 4, 0, 'concrete');
    for (let i = 0; i < n; i++) k.at((i - (n - 1) / 2) * step, p.b('track') ? RAIL_TOP : 0, 0, () => {
      k.solid = 'metal'; for (const s of [-1, 1]) railBogie(k, s * (L / 2 - 2.3), w); wagonEnds(k, L, 1.05);
      const paint = (d = 0) => k.steel(css, clamp(w + d, 0, 1)), fy = 1.24;
      paint(0.1); for (const z of [-1.3, 1.3]) k.channel([-L / 2, 1.08, z], [L / 2, 1.08, z], 0.3, 0.1 * Math.sign(z), [0, 1, 0], 0.014); for (const s of [-1, 1]) k.box(s * (L / 2 - 0.08), 1.08, 0, 0.16, 0.32, 2.6, { bevel: 0.02 }); k.box(0, 1.02, 0, L - 0.3, 0.3, 0.4); for (let x = -L / 2 + 1.2; x < L / 2 - 0.6; x += 1.4) k.hit(null, () => k.box(x, 1.08, 0, 0.1, 0.2, 2.5));
      const side = (h0: number, h1: number, zz: number, logo: Cell) => { for (const s of [1, -1]) k.at(0, 0, 0, () => k.detail(220, () => { streaks(k, -L / 2 + 0.2, L / 2 - 0.2, h1, (h1 - h0) * 0.7, { rust: true, z: zz + 0.012, density: 0.7 }); k.decal(logo, -L * 0.27, h1 - 0.62, 2.8, 0.7, { z: zz + 0.016, tint: '#e4e1d6', alpha: 0.85 }); k.decal(`code${k.i(0, 3)}` as Cell, L * 0.34, h0 + 0.35, 1.5, 0.28, { z: zz + 0.016, tint: '#e4e1d6', alpha: 0.85 }); if (k.chance(gr)) k.decal(k.pick(['graf0', 'graf1', 'graf2']), k.pick([-1, 1]) * k.r(0.24, 0.33) * L, h0 + 0.95, 3.6, 1.8, { z: zz + 0.02, alpha: 0.95 }); }), s > 0 ? 0 : 180); };
      if (t === 'box') {
        const H = 2.75, D = 2.75, dw = 2.5, open = p.b('open'); plank(k, 0.6).hit('wood', () => k.box(0, fy, 0, L - 0.1, 0.06, D - 0.1, { align: true }));
        for (const s of [1, -1]) k.at(0, fy, s * D / 2, () => { for (const q of [-1, 1]) { const x0 = q < 0 ? -L / 2 : dw / 2, x1 = q < 0 ? -dw / 2 : L / 2; paint(); k.box((x0 + x1) / 2, H / 2, 0, x1 - x0, H, 0.05); k.detail(120, () => { paint(0.08); const m = Math.round((x1 - x0) / 0.95); for (let j = 0; j <= m; j++) k.box(x0 + 0.05 + (j / m) * (x1 - x0 - 0.1), H / 2, 0.05, 0.09, H, 0.06, { bevel: 0.012 }); }, true); } paint(0.05); k.box(0, H + 0.02, 0, L, 0.14, 0.12, { bevel: 0.015 }); k.box(0, H - 0.05, 0.1, dw * 2.1, 0.07, 0.08); k.at(open ? dw * 1.02 : 0, 0, 0.12, () => { k.steel(css, clamp(w + 0.06, 0, 1)).box(0, H / 2 - 0.04, 0, dw + 0.1, H - 0.14, 0.05, { bevel: 0.01 }); for (const x of [-1, 0, 1]) k.box(x * (dw / 2 - 0.05), H / 2 - 0.04, 0.04, 0.1, H - 0.2, 0.05); for (const y of [0.3, H / 2, H - 0.4]) k.box(0, y, 0.045, dw, 0.09, 0.04); }); }, s > 0 ? 0 : 180);
        for (const s of [-1, 1]) { paint(); k.box(s * (L / 2 - 0.03), fy + H / 2, 0, 0.05, H, D); paint(0.08); for (const z of [-0.8, 0, 0.8]) k.box(s * (L / 2 + 0.03), fy + H / 2, z, 0.07, H, 0.09); k.at(s * (L / 2 + 0.07), fy, 1.1, () => ladder(k, 0, -0.3, H - 0.8, 0, { css, wear: w, far: 60 }), s * 90); }
        k.steel('#6b6f70', w + 0.1); k.grid(1, 8, (u, v) => { const a = (v - 0.5) * 2; return [(u - 0.5) * (L + 0.1), fy + H + 0.08 + (1 - a * a) * 0.42, -a * (D / 2 + 0.08)]; }, { back: true });
        side(fy, fy + H, D / 2 + 0.085, 'logo3'); if (open) k.opening(0, fy + H / 2 + 0.02, 0, dw - 0.15, H - 0.2);
      } else if (t === 'tank') {
        const R = 1.38, cy = fy + R + 0.1; k.at(0, cy, 0, () => k.at(0, 0, 0, () => { const hl = L / 2 - 0.25, pr: P2[] = [[0, -hl], [R * 0.55, -hl + 0.06], [R * 0.86, -hl + 0.22], [R, -hl + 0.5], [R, 0], [R, hl - 0.5], [R * 0.86, hl - 0.22], [R * 0.55, hl - 0.06], [0, hl]]; paint(); k.lathe(pr, 32, { crease: 60, solidSeg: 14 }); paint(0.12); for (const y of [-hl * 0.72, -hl * 0.36, 0, hl * 0.36, hl * 0.72]) k.hit(null, () => k.lathe([[R + 0.004, y - 0.05], [R + 0.018, y - 0.04], [R + 0.018, y + 0.04], [R + 0.004, y + 0.05]], 32)); for (let q = 0; q < 8; q++) k.wrap(k.pick(['rust0', 'streak0', 'leak']), () => R, k.r(-0.5, 0.5) + (q % 2 ? 0 : Math.PI), k.r(-0.2, 0.9) * hl, 1.6, 1.2, { alpha: 0.6 }); }, 0, 0, 90));
        for (const x of [-1, 1]) { k.steel('#2f3133', w).box(x * (L / 2 - 2.2), fy + 0.12, 0, 0.5, 0.5, 2.3, { bevel: 0.03 }); }
        for (const s of [1, -1]) k.at(0, 0, 0, () => k.detail(220, () => { k.at(0, cy, R + 0.012, () => { k.decal('logo1', -L * 0.22, 0, 3, 0.75, { tint: '#e4e1d6' }); k.decal('flame', L * 0.3, -0.05, 0.42, 0.42); }); if (k.chance(gr)) k.at(0, cy - 0.35, 0, () => k.at(L * 0.08, 0, R + 0.06, () => k.decal(k.pick(['graf0', 'graf1', 'graf2']), 0, 0, 2.6, 0.9, {}), 0, 0)); }), s > 0 ? 0 : 180);
        k.steel('#6b7072', w).cyl([0, cy + R - 0.05, 0], [0, cy + R + 0.24, 0], 0.4, 0.4, 16, { capB: true }); k.hit(null, () => { k.use(k.s.grating); k.quad([-2.2, cy + R + 0.08, 0.45], [2.2, cy + R + 0.08, 0.45], [2.2, cy + R + 0.08, -0.45], [-2.2, cy + R + 0.08, -0.45], { align: true }); }); railing(k, [[-2.2, cy + R + 0.08, 0.45], [2.2, cy + R + 0.08, 0.45]], { h: 0.9, css, wear: w, toe: false }); k.at(2.35, 0, R + 0.12, () => ladder(k, 0, 0.7, cy + R - 0.6, 0, { css: '#7b7f80', wear: w }));
        k.steel('#54595b', 0.5).cyl([0, fy + 0.16, 0], [0, 0.55, 0], 0.13, 0.1, 10, { capB: true });
      } else if (t === 'hopper') {
        const y1 = fy + 2.5, m = 3; paint(); for (const s of [1, -1]) k.at(0, 0, s * 1.36, () => { k.poly([[-L / 2 + 0.25, y1], [-L / 2 + 0.25, fy + 1.2], [-L / 2 + 1.7, fy + 0.02], [L / 2 - 1.7, fy + 0.02], [L / 2 - 0.25, fy + 1.2], [L / 2 - 0.25, y1]], [], 0.05); paint(0.08); for (let x = -L / 2 + 0.4; x < L / 2; x += 1.05) k.box(x, (y1 + fy + (Math.abs(x) > L / 2 - 1.7 ? 1.1 : 0.1)) / 2, s * 0.06, 0.1, y1 - fy - (Math.abs(x) > L / 2 - 1.7 ? 1.1 : 0.1), 0.09, { bevel: 0.012 }); k.box(0, y1, s * 0.03, L - 0.3, 0.13, 0.15, { bevel: 0.015 }); paint(); });
        for (const s of [-1, 1]) { k.quad([s * (L / 2 - 0.25), y1, s * 1.34], [s * (L / 2 - 0.25), y1, -s * 1.34], [s * (L / 2 - 2.6), fy + 0.05, -s * 1.34], [s * (L / 2 - 2.6), fy + 0.05, s * 1.34], { back: true }); k.box(s * (L / 2 - 0.3), y1, 0, 0.12, 0.13, 2.8); }
        for (let j = 0; j < m; j++) { k.at((j - 1) * 2.4, 0, 0, () => k.steel('#5a5f60', w).lathe([[0.42, 0.42], [1.5, fy + 0.15]], 4, { a0: Math.PI / 4, a1: Math.PI / 4 + Math.PI * 2, crease: 5 })); }
        if (p.b('load')) k.hit('rock', () => grit(k, 0.5).grid(30, 6, (u, v) => [(u - 0.5) * (L - 0.6), y1 - 0.35 + Math.sin(v * Math.PI) * (0.35 + 0.25 * Math.abs(Math.sin(u * Math.PI * 3))) , (0.5 - v) * 2.66])); side(fy + 0.5, y1, 1.36 + 0.03, 'logo2');
      } else if (t === 'gondola') {
        const H = 1.7; plank(k, 0.5).hit('wood', () => k.box(0, fy, 0, L - 0.1, 0.06, 2.7, { align: true })); for (const s of [1, -1]) k.at(0, fy, s * 1.36, () => { paint().box(0, H / 2, 0, L, H, 0.05); paint(0.08); for (let j = 0; j <= 12; j++) k.box(-L / 2 + 0.06 + (j / 12) * (L - 0.12), H / 2, s * 0.05, 0.1, H, 0.08, { bevel: 0.012 }); k.box(0, H, s * 0.02, L, 0.12, 0.14, { bevel: 0.015 }); }); for (const s of [-1, 1]) { paint().box(s * (L / 2 - 0.03), fy + H / 2, 0, 0.05, H, 2.7); paint(0.08).box(s * (L / 2), fy + H, 0, 0.14, 0.12, 2.8, { bevel: 0.015 }); }
        if (p.b('load')) k.hit('rock', () => grit(k, 0.72).grid(32, 7, (u, v) => [(u - 0.5) * (L - 0.15), fy + 1.0 + Math.sin(v * Math.PI) * (0.5 + 0.18 * Math.sin(u * 19)) * Math.min(1, u * 8, (1 - u) * 8), (0.5 - v) * 2.66])); side(fy, fy + H, 1.36 + 0.095, 'logo0');
      } else {
        plank(k, 0.6).hit('wood', () => k.box(0, fy, 0, L - 0.05, 0.08, 2.7, { align: true })); paint(0.05); for (const s of [-1, 1]) for (let j = 0; j < 8; j++) k.box(-L / 2 + 0.9 + j * (L - 1.8) / 7, fy + 0.3, s * 1.4, 0.1, 0.85, 0.09, { bevel: 0.01 });
        if (p.b('load')) for (const x of [-L * 0.24, L * 0.24]) { k.steel('#747b7d', w * 0.6); for (let a = 0; a < 2; a++) for (let b = 0; b < 3 - a; b++) { const z = (b - (2 - a) / 2) * 0.82, y = fy + 0.46 + a * 0.71; k.cyl([x - L * 0.21, y, z], [x + L * 0.21, y, z], 0.4, 0.4, 20); k.hit(null, () => { k.steel('#3c3632', 0.7).cyl([x - L * 0.21, y, z], [x + L * 0.21, y, z], 0.38, 0.38, 20, { inside: true }); k.steel('#747b7d', w * 0.6); }); } }
      }
    });
  },
});

const catenary = prefab({
  id: 'catenary', en: 'Overhead line', tr: 'Katener hattı', cat: 'structure', tags: ['railway', 'cable'],
  params: [num('masts', 'Masts', 'Direk sayısı', 3, 1, 12), num('spacing', 'Spacing (m)', 'Aralık (m)', 45, 20, 70), select('type', 'Type', 'Tip', 'single', [['single', 'Cantilever', 'Konsol'], ['portal', 'Portal over the tracks', 'Hatların üstünde portal']]), num('tracks', 'Tracks under the portal', 'Portal altındaki hat', 2, 1, 6), wear(0.2), seed(1)],
  tex: [...TEX.conc],
  build(k, p) {
    const n = p.n('masts'), S = p.n('spacing'), w = p.n('wear'), por = p.s('type') === 'portal', nt = p.n('tracks'), tr = por ? Array.from({ length: nt }, (_, j) => (j - (nt - 1) / 2) * 4.2) : [0], zm = por ? nt * 2.1 + 1.2 : 3.2, nd = Math.max(6, Math.round(nt * 3) * 2), H = 8.2, X = (i: number) => (i - (n - 1) / 2) * S;
    k.solid = 'metal';
    const contact = 5.6 + RAIL_TOP, carrier = 7.0 + RAIL_TOP;
    for (let i = 0; i < n; i++) k.at(X(i), 0, 0, () => {
      for (const s of por ? [-1, 1] : [1]) { k.hit('concrete', () => conc(k, 0.86).box(0, 0.1, s * zm, 0.8, 0.6, 0.8, { bevel: 0.04 })); k.metal('#949b9d', w).ibeam([0, 0.4, s * zm], [0, por ? H + 0.4 : H, s * zm], 0.3, 0.26, [0, 0, 1]); k.detail(60, () => k.at(0, 0, s * (zm - 0.16), () => k.decal('voltage', 0, 1.8, 0.22, 0.22), s > 0 ? 180 : 0)); }
      if (por) { for (const y of [H, H + 0.8]) k.metal('#949b9d', w).beam([0, y, -zm - 0.4], [0, y, zm + 0.4], 0.1); for (let q = 0; q < nd; q++) { const a = -zm + q * zm * 2 / nd; k.beam([0, H + (q % 2) * 0.8, a], [0, H + ((q + 1) % 2) * 0.8, a + zm * 2 / nd], 0.05, 0.05, { caps: false }); } }
      for (const z of tr) { const zz = i % 2 ? 0.2 : -0.2, rz = por ? z : zm - 0.15; k.metal('#a3a9ab', w); if (por) { k.beam([0, H, z], [0, carrier + 0.35, z], 0.05); } else { k.cyl([0, carrier - 1.5, rz], [0, carrier + 0.3, z + zz], 0.03, 0.03, 8); k.cyl([0, carrier + 0.5, rz], [0, carrier + 0.3, z + zz], 0.025, 0.025, 8); } k.matte('#5a3a2b'); k.at(0, por ? carrier + 0.25 : carrier + 0.5, por ? z : rz - 0.35, () => { for (let q = 0; q < 5; q++) k.hit(null, () => k.lathe([[0.03, -0.04 + q * 0.07], [0.08, -0.03 + q * 0.07], [0.035, 0.02 + q * 0.07]], 8)); }, 0, por ? 0 : 90); k.metal('#a3a9ab', w).cyl([0, contact + 0.28, por ? z + 1.1 : lerp(rz, z, 0.35)], [0, contact + 0.02, z + zz], 0.018, 0.018, 6); if (por) k.cyl([0, H, z + 1.1], [0, contact + 0.28, z + 1.1], 0.03, 0.03, 6); }
    });
    // Wires: carrier with sag, contact wire level, droppers
    k.shadow = false; for (const z of tr) for (let i = 0; i < Math.max(1, n - 1); i++) { if (n < 2) break; const a = X(i), b = X(i + 1), za = z + (i % 2 ? 0.2 : -0.2), zb = z + (i % 2 ? -0.2 : 0.2), at = (t: number): P3 => [lerp(a, b, t), carrier + 0.3 - 4 * t * (1 - t) * 1.05, lerp(za, zb, t)]; k.steel('#3c3f40', 0.2); k.tube(Array.from({ length: 11 }, (_, q) => at(q / 10)), 0.011, 4); k.steel('#6b4a34', 0.15).tube([[a, contact, za], [b, contact, zb]], 0.009, 4); k.hit(null, () => { k.steel('#3c3f40', 0.2); for (let q = 1; q < 8; q++) { const t = q / 8, c = at(t); k.cyl([c[0], contact, c[2]], c, 0.004, 0.004, 3); } }); } k.shadow = true;
  },
});

/** Cross-section of a tunnel above road level: vertical sides then a flattened arch. */
const crown = (w: number, h: number): number => Math.min(h * 0.55, w / 2);
const bore = (w: number, h: number, t = 0): P2[] => archRect(-w / 2 - t, 0, w / 2 + t, h - crown(w, h), crown(w, h) + t, 16);
/** Half width of the bore at height y. */
function halfAt(w: number, h: number, y: number): number { const r = crown(w, h), R = (w * w / 4 + r * r) / (2 * r); return y <= h - r ? w / 2 : Math.sqrt(Math.max(0, R * R - (y - h + R) ** 2)); }

const portal = prefab({
  id: 'tunnel_portal', en: 'Tunnel portal', tr: 'Tünel girişi', cat: 'structure', tags: ['tunnel', 'gap'],
  params: [num('width', 'Bore width (m)', 'Tünel genişliği (m)', 9, 3, 16, 0.5), num('height', 'Bore height (m)', 'Tünel yüksekliği (m)', 6.5, 3, 11, 0.5), num('depth', 'Depth (m)', 'Derinlik (m)', 6, 1, 40), num('wings', 'Wing walls (m)', 'Kanat duvarlar (m)', 7, 0, 20), select('type', 'Material', 'Malzeme', 'concrete', [['concrete', 'Concrete', 'Beton'], ['stone', 'Stone', 'Taş']]), num('graffiti', 'Graffiti', 'Grafiti', 0.4, 0, 1, 0.1), seed(1)],
  tex: (p) => [...TEX.conc, ...TEX.slab, ...(p.s('type') === 'stone' ? TEX.brick : [])],
  build(k, p) {
    const W = p.n('width'), H = p.n('height'), D = p.n('depth'), wg = p.n('wings'), stone = p.s('type') === 'stone', T = H + 2.4, B = W + 5; k.solid = 'concrete';
    // Entrance at z = 0, the bore runs towards -z
    const wall = (s: number) => (stone ? k.tex('worn_brick_wall', { variation: 0.4 }, s * 0.62) : concSlab(k, s));
    k.at(0, 0, -0.45, () => { wall(0.92).poly([[-B / 2, 0], [B / 2, 0], [B / 2, T - 0.8], [B / 4, T], [-B / 4, T], [-B / 2, T - 0.8]], [bore(W, H).map((q): P2 => [q[0], Math.max(0.001, q[1])])], 0.9, { bevel: 0 }); });
    // Ring of voussoirs around the arch, ashlar down the jambs
    const rise = crown(W, H), R = (W * W / 4 + rise * rise) / (2 * rise), am = Math.asin(clamp(W / 2 / R, -1, 1)), end = rise > W / 2 - 0.001 ? Math.PI / 2 : am;
    k.hit(null, () => { const m = Math.round(2 * end * R / 0.6); for (let i = 0; i < m; i++) { const a = lerp(-end, end, (i + 0.5) / m); conc(k, stone ? k.r(0.7, 0.9) : k.r(0.86, 0.95)).at(Math.sin(a) * (R + 0.3), H - R + Math.cos(a) * (R + 0.3), 0.04, () => k.box(0, 0, 0, (2 * end * R / m) * 1.03, 0.62, 0.2, { bevel: 0.02 }), 0, 0, -a * 180 / Math.PI); } });
    for (const s of [-1, 1]) for (let y = 0; y < H - rise - 0.3; y += 0.62) k.hit(null, () => (stone ? conc(k, k.r(0.7, 0.9)) : conc(k, k.r(0.86, 0.95))).box(s * (W / 2 + 0.3), y + 0.3, 0.04, 0.62, 0.6, 0.2, { bevel: 0.02 }));
    conc(k, 0.9); for (const s of [-1, 1]) k.beam([s * B / 2 * 1.02, T - 0.76, -0.4], [s * B / 4, T + 0.05, -0.4], 1.2, 0.32, { up: [0, 1, 0], bevel: 0.03 }); k.box(0, T + 0.07, -0.4, B / 2 + 0.2, 0.32, 1.2, { bevel: 0.04 });
    lining(k, W, H, -0.9, -D, 0.86);
    for (const s of [-1, 1]) if (wg > 0.5) k.at(s * B / 2, 0, -0.5, () => { k.at(0, 0, 0, () => { const pts: P2[] = [[0, 0], [wg, 0], [wg, 1], [0, T - 0.8]]; wall(0.86).poly(s > 0 ? pts : pts.map((q): P2 => [-q[0], q[1]]), [], 0.6); k.at(0, 0, 0.31, () => { streaks(k, s > 0 ? 0 : -wg * 0.6, s > 0 ? wg * 0.6 : 0, (T - 0.8) * 0.62, 2, { density: 0.8 }); footing(k, s > 0 ? 0 : -wg, s > 0 ? wg : 0, 0, 0.9); if (k.chance(p.n('graffiti'))) k.detail(200, () => k.decal(k.pick(['graf0', 'graf1', 'graf2']), s * Math.min(2.4, wg * 0.4), 1.2, 3, 1.5, { z: 0.012 })); }); }, s * -38); });
    k.at(0, 0, 0.002, () => { streaks(k, -B / 2, B / 2, T - 0.9, 2.6, { density: 0.8 }); for (const s of [-1, 1]) footing(k, s > 0 ? W / 2 + 0.6 : -B / 2, s > 0 ? B / 2 : -W / 2 - 0.6, 0, 1); });
    k.opening(0, H * 0.46, 0, W - 0.8, H * 0.84);
  },
});
/** Inner skin of a bore between two z values, facing the axis. */
function lining(k: Kit, W: number, H: number, z0: number, z1: number, shade: number): void {
  // Walk the profile from the right foot over the crown to the left foot
  const pr = bore(W, H), at = [...pr.slice(1), pr[0]], rings = Math.max(1, Math.round(Math.abs(z1 - z0) / 2));
  for (let i = 0; i < rings; i++) { const a = lerp(z0, z1, i / rings), b = lerp(z0, z1, (i + 1) / rings), s = shade * k.r(0.88, 1.04); concSlab(k, s); let run = 0; for (let j = 0; j < at.length - 1; j++) { const p = at[j], q = at[j + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]); k.quad([p[0], p[1], a - 0.02], [q[0], q[1], a - 0.02], [q[0], q[1], b], [p[0], p[1], b], { uv: [[run, a], [run + l, a], [run + l, b], [run, b]] }); run += l; } conc(k, s * 0.7); k.hit(null, () => { for (let j = 0; j < at.length - 1; j++) { const p = at[j], q = at[j + 1]; k.quad([p[0], p[1], a + 0.012], [q[0], q[1], a + 0.012], [q[0], q[1], a - 0.022], [p[0], p[1], a - 0.022]); } }); }
}

const tunnel = prefab({
  id: 'tunnel', en: 'Tunnel', tr: 'Tünel', cat: 'structure', tags: ['tunnel', 'gap', 'dark'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 40, 6, 200, 2), num('width', 'Width (m)', 'Genişlik (m)', 9, 3, 16, 0.5), num('height', 'Height (m)', 'Yükseklik (m)', 6.5, 3, 11, 0.5), select('use', 'Carries', 'Zemin', 'road', [['road', 'Road', 'Yol'], ['rail', 'Railway', 'Demiryolu'], ['empty', 'Bare floor', 'Boş']]), select('lamps', 'Lamps', 'Lambalar', 'sodium', [['none', 'None', 'Yok'], ['sodium', 'Sodium', 'Sodyum'], ['white', 'White', 'Beyaz']]), bool('fans', 'Jet fans', 'Jet fanlar', true), bool('shell', 'Outer shell', 'Dış kabuk', true), seed(1)],
  tex: (p) => [...TEX.slab, ...TEX.conc, ...TEX.floor, ...(p.s('use') === 'road' ? TEX.asphalt : p.s('use') === 'rail' ? [...TEX.ballast] : [])],
  build(k, p) {
    const L = p.n('length'), W = p.n('width'), H = p.n('height'), use = p.s('use'), css = p.s('lamps') === 'sodium' ? SODIUM : COOL, on = p.s('lamps') !== 'none'; k.solid = 'concrete';
    lining(k, W, H, L / 2, -L / 2, 0.84);
    if (p.b('shell')) { const o = bore(W, H, 0.6), i = bore(W, H); conc(k, 0.85); k.hit('concrete', () => { for (const s of [1, -1]) k.at(0, 0, s * (L / 2 + 0.01), () => k.poly(o, [i.map((q): P2 => [q[0], Math.max(0.001, q[1])])], 0.02), s > 0 ? 0 : 180); for (let j = 0; j < o.length; j++) { const a = o[j], b = o[(j + 1) % o.length]; if (Math.abs(a[1]) < 0.02 && Math.abs(b[1]) < 0.02) continue; k.quad([a[0], a[1], L / 2], [a[0], a[1], -L / 2], [b[0], b[1], -L / 2], [b[0], b[1], L / 2]); k.quad([b[0], b[1], L / 2], [b[0], b[1], -L / 2], [a[0], a[1], -L / 2], [a[0], a[1], L / 2]); } }); }
    if (use === 'road') { asphalt(k, 0.72).hit('asphalt', () => k.box(0, -0.08, 0, W, 0.2, L, { align: true })); k.detail(200, () => { for (let z = -L / 2 + 2; z < L / 2 - 2; z += 7) k.floor('line', 0, 0.02, z + 1.5, 3, 0.15, 90, 0.8); for (const s of [-1, 1]) for (let z = -L / 2; z < L / 2 - 1; z += 12) k.floor('line', s * (W / 2 - 1.15), 0.02, Math.min(z + 6, L / 2 - 6 > 0 ? L / 2 - 6 : 0), Math.min(12, L), 0.15, 90, 0.7); }); for (const s of [-1, 1]) conc(k, 0.72).box(s * (W / 2 - 0.45), 0.08, 0, 0.9, 0.24, L, { bevel: 0.03, align: true }); }
    else { concFloor(k, 0.62).box(0, -0.1, 0, W, 0.2, L, { align: true }); if (use === 'rail') k.at(0, -0.3, 0, () => trackBed(k, L, 0, 'concrete'), 90); else for (let i = 0; i < L / 14; i++) puddle(k, k.r(-W * 0.3, W * 0.3), 0, k.r(-L / 2 + 2, L / 2 - 2), k.r(1.5, 3.5), k.r(1, 2.4)); }
    // Water stains, cable trays, hydrant pipe
    const side = (s: number, y: number): number => s * halfAt(W, H, y), foot = Math.max(1.2, H - crown(W, H));
    for (const s of [-1, 1]) k.at(s * (W / 2 - 0.012), 0, 0, () => { streaks(k, -L / 2, L / 2, foot, foot, { density: 0.75 }); footing(k, -L / 2, L / 2, 0.2, 0.9); }, -s * 90);
    const ty = H * 0.62; k.solid = 'metal'; for (const [s, y] of [[-1, ty], [-1, ty + 0.35], [1, ty]] as const) { const x = side(s, y) - s * 0.28; k.metal('#7f8688', 0.3).box(x, y, 0, 0.3, 0.05, L, { skip: '-z+z' }); k.hit(null, () => { k.matte('#161718'); for (const q of [-0.08, 0, 0.07]) k.tube([[x + q, y + 0.05, L / 2], [x + q, y + 0.05, -L / 2]], 0.022, 5); }); k.detail(60, () => { k.metal('#7f8688', 0.3); for (let z = -L / 2 + 1; z < L / 2; z += 2) k.box(x + s * 0.12, y - 0.05, z, 0.42, 0.05, 0.05); }); }
    pipe(k, [[side(1, ty - 0.5) - 0.18, ty - 0.5, L / 2 - 0.05], [side(1, ty - 0.5) - 0.18, ty - 0.5, -L / 2 + 0.05]], 0.08, { css: '#a5342a', wear: 0.3, flange: 5 });
    // Lamp rows and fans
    const n = Math.max(1, Math.round(L / 6)), ly = H * 0.86; for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const z = -L / 2 + (i + 0.5) * L / n, x = side(s, ly) - s * 0.3; k.at(x, ly, z, () => { k.hit(null, () => { k.steel('#6b7173', 0.35).box(0, 0, 0, 0.32, 0.12, 1.1, { bevel: 0.02 }); const works = on && !k.chance(0.08); if (works) k.use(k.s.lamp(css, 9)); else k.metal('#b9bdb9', 0.1); k.box(0, -0.066, 0, 0.24, 0.012, 1.0); }); if (on && (i + (s > 0 ? 1 : 0)) % 2 === 0) k.light({ type: 'point', pos: [-s * 0.25, -0.35, 0], color: css, intensity: 3.6, range: W * 1.9, bake: true, realtime: i === Math.floor(n / 2) }); }, 0, 0, s * 38); }
    if (p.b('fans') && H > 5) for (let i = 0; i < Math.max(1, Math.round(L / 40)); i++) { const z = -L / 2 + (i + 0.5) * L / Math.max(1, Math.round(L / 40)); k.at(0, H - 0.75, z, () => { k.at(0, 0, 0, () => { k.metal('#8f9698', 0.25).lathe([[0.36, -1.5], [0.45, -1.4], [0.45, 1.4], [0.36, 1.5]], 20, { solidSeg: 8 }); k.steel('#2b2d2f', 0.3).lathe([[0.36, -1.5], [0.35, 1.5]], 20, { inside: true }); k.hit(null, () => { for (const q of [-1.2, 1.2]) for (let b = 0; b < 8; b++) k.at(0, q, 0, () => k.box(0.17, 0, 0, 0.32, 0.02, 0.08), b * 45, 20); }); }, 0, 90); k.steel('#6b7173', 0.3); for (const q of [-1, 1]) for (const s of [-0.3, 0.3]) k.beam([s, 0.3, q], [s, 0.74, q], 0.05); }); }
    k.opening(0, H * 0.45, L / 2, W - 1.2, H * 0.78); k.opening(0, H * 0.45, -L / 2, W - 1.2, H * 0.78);
  },
});

export const rail = [track, wagon, catenary, portal, tunnel];
