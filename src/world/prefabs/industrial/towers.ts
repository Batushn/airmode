// Tall things: silos, tanks, cooling tower, chimney, water tower, masts, pylon, wind turbine, floodlights; and the solar field.
import * as THREE from 'three';
import { clamp, DEG, lerp, rect, smooth, type Kit, type P2, type P3 } from './kit';
import { bool, color, num, prefab, seed, select, wear } from './define';
import { catwalk, conc, concFloor, concSlab, COOL, corr, dist, flood, footing, glazing, ladder, lattice, pipe, plan, railing, redBrick, slab, steelStair, streaks, TEX, valve, grit } from './parts';
import { platform, stackPipe } from './halls';

const TAU = Math.PI * 2;
/** Vertical stains for surfaces of revolution: darker towards the rim, broken up by angle. */
function runs(k: Kit, y0: number, y1: number, depth: number): (a: number, y: number) => number {
  const n = 96, v = Array.from({ length: n }, () => k.r(0, 1) ** 2);
  return (a, y) => { const i = ((Math.round((a / TAU) * n) % n) + n) % n, t = (y1 - y) / (y1 - y0); return 1 - depth * v[i] * (1 - smooth(0.15 + v[(i * 7) % n] * 0.7, 1, t)) - depth * 0.35 * Math.exp(-(y - y0) / 2.5); };
}

const silo = prefab({
  id: 'silo', en: 'Silos', tr: 'Silo', cat: 'industrial', tags: ['tower', 'agriculture'],
  params: [num('count', 'In a row', 'Yan yana', 4, 1, 8), num('rows', 'Rows', 'Sıra', 1, 1, 3), num('height', 'Height (m)', 'Yükseklik (m)', 24, 8, 50), num('radius', 'Radius (m)', 'Yarıçap (m)', 3.6, 2, 8, 0.1),
    select('type', 'Type', 'Tip', 'concrete', [['concrete', 'Concrete', 'Beton'], ['steel', 'Steel on legs', 'Ayaklı çelik']]), color('color', 'Colour', 'Renk', '#b9b7ae'), wear(0.35), seed(1)],
  tex: (p) => (p.s('type') === 'concrete' ? [...TEX.conc, ...TEX.slab, ...TEX.floor] : [...TEX.corr, ...TEX.conc, ...TEX.floor]),
  build(k, p) {
    const n = p.n('count'), m = p.n('rows'), H = p.n('height'), R = p.n('radius'), w = p.n('wear'), css = p.s('color'), D = R * 2;
    const X = (i: number) => (i - (n - 1) / 2) * D, Z = (j: number) => (j - (m - 1) / 2) * D;
    k.solid = 'concrete';
    slab(k, plan(-n * R - 1, -m * R - 1, n * R + 1, m * R + 1), [], 0.15, 0.4, (q) => concFloor(q, 0.8), (q) => conc(q, 0.85));
    if (p.s('type') === 'concrete') {
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) k.at(X(i), 0, Z(j), () => {
        concSlab(k, k.r(0.84, 0.94)).lathe([[R, 0], [R, H * 0.33], [R, H * 0.66], [R, H]], 40, { shade: runs(k, 0, H, 0.45), solidSeg: 16 });
        k.detail(260, () => { for (let q = 0; q < 7; q++) { const a = k.r(0, TAU), l = H * k.r(0.2, 0.55); k.wrap(k.pick(['streak0', 'streak1', 'leak']), () => R, a, H, k.r(1.6, 3), l, { alpha: 0.85, flipX: k.chance(0.5) }); } for (let q = 0; q < 6; q++) k.wrap(k.chance(0.5) ? 'moss' : 'grime', () => R, (q / 6) * TAU, 1.15, D * 0.52, 1.05, { alpha: 0.9 }); if (i === Math.floor(n / 2) && j === m - 1) k.wrap('logo3', () => R, Math.PI / 2, H * 0.86, R * 1.5, R * 0.42, { tint: '#3a4148', alpha: 0.75 }); });
      });
      // Gallery along the top with the head house at one end
      const gw = Math.min(D * 0.62, 4.6), gy = H + 0.3, L = n * D;
      conc(k, 0.9); for (let j = 0; j < m; j++) k.box(0, H + 0.12, Z(j), L, 0.24, D, { bevel: 0.03 });
      for (const s of [1, -1]) k.at(0, gy - 0.06, s * gw / 2, () => { const c = n * 2; corr(k); k.hit('metal', () => { k.poly(rect(-L / 2, 0, L / 2, 3), Array.from({ length: c }, (_, i) => rect(-L / 2 + (i + 0.3) * L / c, 1.1, -L / 2 + (i + 0.7) * L / c, 2.2)), 0.06); }); for (let i = 0; i < c; i++) glazing(k, -L / 2 + (i + 0.3) * L / c, 1.1, 0.4 * L / c, 1.1, 3, 2, { broken: w, far: 90 }); streaks(k, -L / 2, L / 2, 3, 1.8, { rust: true, z: 0.04, density: 0.5 }); }, s > 0 ? 0 : 180);
      k.hit('metal', () => { corr(k, 0.9); for (const s of [1, -1]) k.at(0, gy + 3.2, s * gw / 4, () => k.box(0, 0, 0, L + 0.4, 0.05, gw * 0.56), 0, s * 14); });
      k.opening(L / 2, gy + 1.5, 0, gw - 0.2, 2.8, 90);
      const hx = -L / 2 - 2.4, hh = H + 9;
      concSlab(k, 0.86).box(hx, hh / 2, 0, 4.8, hh, gw + 1.2, { bevel: 0.05 });
      k.at(hx, 0, (gw + 1.2) / 2, () => { streaks(k, -2.3, 2.3, hh, 5, { density: 1 }); for (let y = 5; y < hh - 3; y += 5) glazing(k, -0.8, y, 1.6, 1.8, 3, 3, { broken: w, z: 0.02, collide: false, far: 120 }); footing(k, -2.4, 2.4, 0.15, 0.9); });
      k.at(hx, 0, -(gw + 1.2) / 2, () => streaks(k, -2.3, 2.3, hh, 5, { density: 1 }), 180); k.at(hx - 2.4, 0, 0, () => streaks(k, -2.3, 2.3, hh, 6, { density: 1 }), -90);
      conc(k, 0.85).box(hx, hh + 0.12, 0, 5.2, 0.24, gw + 1.6, { bevel: 0.03 });
      k.at(hx, 0, gw / 2 + 0.75, () => ladder(k, 1.9, 0.2, hh, 0, { cage: true, far: 160 }));
    } else {
      const y0 = Math.max(3.2, R * 0.9), cone = R * 0.85;
      k.hit('metal', () => {
        for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) k.at(X(i), 0, Z(j), () => {
          corr(k, k.r(0.85, 1)).lathe([[R * 0.94, y0 + cone * 0.94], [R * 0.94, H]], 32, { shade: runs(k, y0 + cone, H, 0.3) });
          k.steel(css, w); k.lathe([[0.35, y0], [R * 0.94, y0 + cone]], 32); k.lathe([[R * 0.97, H], [R * 0.3, H + R * 0.42], [R * 0.28, H + R * 0.42 + 0.4], [0, H + R * 0.45 + 0.4]], 32); k.cyl([0, y0 - 0.6, 0], [0, y0 + 0.2, 0], 0.3, 0.35, 12);
          for (let q = 0; q < 3; q++) { const y = lerp(y0 + cone, H, (q + 0.5) / 3); k.lathe([[R * 0.94, y - 0.09], [R * 0.985, y - 0.09], [R * 0.985, y + 0.09], [R * 0.94, y + 0.09]], 32); }
          const legs = 8;
          for (let q = 0; q < legs; q++) { const a = ((q + 0.5) / legs) * TAU, b = ((q + 1.5) / legs) * TAU, r = R * 0.95; k.steel(css, w); k.beam([Math.cos(a) * r, 0.15, Math.sin(a) * r], [Math.cos(a) * r, H * 0.98, Math.sin(a) * r], 0.18, 0.18, { up: [Math.cos(a), 0, Math.sin(a)] }); if (q % 2) { k.beam([Math.cos(a) * r, 0.3, Math.sin(a) * r], [Math.cos(b) * r, y0 + cone - 0.2, Math.sin(b) * r], 0.08); k.beam([Math.cos(b) * r, 0.3, Math.sin(b) * r], [Math.cos(a) * r, y0 + cone - 0.2, Math.sin(a) * r], 0.08); } }
          k.detail(200, () => { for (let q = 0; q < 6; q++) k.wrap(k.pick(['rust0', 'rust1', 'streak1']), () => R * 0.94, k.r(0, TAU), H, k.r(1, 2.2), H * k.r(0.2, 0.5), { alpha: 0.8 }); });
        });
        for (let j = 0; j < m; j++) if (n > 1) catwalk(k, [X(0), H + R * 0.5 + 0.5, Z(j)], [X(n - 1), H + R * 0.5 + 0.5, Z(j)], 1, { wear: w });
      });
      k.at(X(0), 0, Z(m - 1) + R * 0.96, () => ladder(k, 0, 0.15, H, 0, { cage: true, far: 160 }));
      k.opening(0, y0 / 2 + 0.4, 0, Math.min(3, y0 - 0.8), Math.min(2.4, y0 - 0.8), 90);
    }
  },
});

const tank = prefab({
  id: 'tank_farm', en: 'Storage tanks', tr: 'Depolama tankları', cat: 'industrial', tags: ['oil', 'large'],
  params: [num('cols', 'Columns', 'Sütun', 2, 1, 5), num('rows', 'Rows', 'Sıra', 1, 1, 4), num('radius', 'Radius (m)', 'Yarıçap (m)', 9, 3, 25, 0.5), num('height', 'Height (m)', 'Yükseklik (m)', 12, 5, 22, 0.5), color('color', 'Colour', 'Renk', '#d6d5cd'), wear(0.35), bool('bund', 'Bund wall', 'Taşma duvarı', true), seed(1)],
  tex: [...TEX.conc, ...TEX.floor, ...TEX.gravel],
  build(k, p) {
    const n = p.n('cols'), m = p.n('rows'), R = p.n('radius'), H = p.n('height'), css = p.s('color'), w = p.n('wear'), S = R * 2 + 7;
    const X = (i: number) => (i - (n - 1) / 2) * S, Z = (j: number) => (j - (m - 1) / 2) * S, W = n * S / 2, D = m * S / 2;
    k.solid = 'concrete';
    grit(k, 0.9).box(0, 0.04, 0, W * 2, 0.08, D * 2, { align: true, skip: '-y' });
    if (p.b('bund')) for (const s of [-1, 1]) { conc(k, 0.92); k.box(0, 0.55, s * D, W * 2 + 0.3, 1.1, 0.3, { bevel: 0.03, align: true }); k.box(s * W, 0.55, 0, 0.3, 1.1, D * 2 - 0.3, { bevel: 0.03, align: true }); for (const q of [0, 180]) { k.at(0, 0, s * D, () => { streaks(k, -W, W, 1.1, 1, { z: 0.15, density: 0.8 }); footing(k, -W, W, 0.05, 0.5, { z: 0.15 }); }, q); k.at(s * W, 0, 0, () => { streaks(k, -D, D, 1.1, 1, { z: 0.15, density: 0.8 }); footing(k, -D, D, 0.05, 0.5, { z: 0.15 }); }, q + 90); } }
    k.hit('metal', () => {
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) k.at(X(i), 0, Z(j), () => {
        const c = Math.max(3, Math.round(H / 2.2)), seg = R > 12 ? 64 : 48;
        k.hit('concrete', () => conc(k, 0.85).cyl([0, 0, 0], [0, 0.35, 0], R + 0.5, R + 0.35, seg, { capB: true }));
        const run = runs(k, 0.3, H, 0.28);
        for (let q = 0; q < c; q++) { const a = lerp(0.35, H, q / c), b = lerp(0.35, H, (q + 1) / c), tone = k.r(0.93, 1); k.steel(css, w * k.r(0.6, 1.1)).lathe([[R, a + 0.012], [R, b]], seg, { shade: (g, y) => run(g, y) * tone, solidSeg: 20 }); k.hit(null, () => k.steel('#8d8a80', w + 0.25).lathe([[R + 0.012, b - 0.03], [R + 0.012, b + 0.012]], seg)); }
        // Wind girder, shallow cone roof with rails
        k.steel(css, w).lathe([[R, H - 0.9], [R + 0.35, H - 0.88], [R + 0.35, H - 0.8], [R, H - 0.78]], seg); k.lathe([[R + 0.03, H - 0.03], [R + 0.03, H + 0.05], [R * 0.5, H + R * 0.06], [0, H + R * 0.09]], seg, { solidSeg: 20 });
        railing(k, Array.from({ length: 25 }, (_, q): P3 => [Math.cos(q / 24 * TAU) * (R - 0.15), H + 0.05, Math.sin(q / 24 * TAU) * (R - 0.15)]), { css: '#c8b23a', wear: w, every: 1.9, toe: false, far: 190 });
        for (const [a, r] of [[0.6, R * 0.7], [2.2, R * 0.55], [4, R * 0.75]]) { k.steel('#8f9490', w).cyl([Math.cos(a) * r, H, Math.sin(a) * r], [Math.cos(a) * r, H + R * 0.06 + 0.9, Math.sin(a) * r], 0.16, 0.16, 10, { caps: true }); }
        // Stair winding up the shell
        const N = Math.round(H / 0.21), a0 = 0.4, da = 0.27 / (R + 0.5);
        k.detail(170, () => { k.steel('#7f8482', w); for (let q = 0; q < N; q++) { const a = a0 + q * da, y = 0.35 + (q + 1) * (H / N); k.at(Math.cos(a) * (R + 0.45), y, Math.sin(a) * (R + 0.45), () => k.box(0, -0.02, 0, 0.8, 0.035, 0.27), -a / DEG); } });
        const helix = (r: number, dy: number, s = 14) => Array.from({ length: s + 1 }, (_, q): P3 => { const t = q / s, a = a0 + t * N * da; return [Math.cos(a) * r, 0.35 + t * H + dy, Math.sin(a) * r]; });
        k.steel('#7f8482', w).hit(null, () => k.tube(helix(R + 0.85, -0.05), 0.05, 5)); railing(k, helix(R + 0.85, 0.1), { css: '#c8b23a', wear: w, toe: false, every: 1.4, far: 170 });
        k.detail(300, () => { k.wrap(`n${1 + ((i + j * n) % 6)}` as 'n1', () => R, Math.PI / 2, H * 0.78, 3, 3, { tint: '#2a3138' }); k.wrap('flame', () => R, Math.PI / 2 - 3.4 / R, H * 0.62, 1.1, 1.1); for (let q = 0; q < 10; q++) k.wrap(k.pick(['rust0', 'rust1', 'streak0', 'streak1']), () => R, k.r(0, TAU), H - 0.95, k.r(1.4, 3), H * k.r(0.3, 0.75), { alpha: 0.5 + w * 0.5, flipX: k.chance(0.5) }); for (let q = 0; q < 8; q++) k.wrap('grime', () => R, (q / 8) * TAU, 1.5, TAU * R / 8, 1.15, { alpha: 0.8 }); });
        // Manway and outlet
        k.steel('#8f9490', w + 0.1).cyl([0, 1.2, R - 0.1], [0, 1.2, R + 0.28], 0.42, 0.42, 16, { capB: true }); k.cyl([0, 1.2, R + 0.28], [0, 1.2, R + 0.34], 0.52, 0.52, 16, { caps: true });
        pipe(k, [[2, 0.8, R - 0.1], [2, 0.8, S / 2 - 0.6]], 0.22, { css: '#8b9490', wear: w, flange: 2 }); valve(k, 2, 0.95, R + 1.2, 0.2);
      });
      for (let j = 0; j < m; j++) for (const [o, r, c] of [[0.6, 0.22, '#8b9490'], [1.2, 0.16, '#a8882c'], [1.65, 0.11, '#8a4b34']] as const) { pipe(k, [[-W + 0.4, 0.8, Z(j) + S / 2 - o], [W - 0.4, 0.8, Z(j) + S / 2 - o]], r, { css: c, wear: w, flange: 5 }); }
      k.steel('#5c6264', w); for (let j = 0; j < m; j++) for (let x = -W + 2; x < W; x += 4) { k.box(x, 0.3, Z(j) + S / 2 - 1.1, 0.12, 0.6, 1.7); }
      if (n > 1) for (let j = 0; j < m; j++) for (let i = 0; i < n - 1; i++) catwalk(k, [X(i) + R - 0.2, H + 0.1, Z(j)], [X(i + 1) - R + 0.2, H + 0.1, Z(j)], 1, { wear: w, railCss: '#c8b23a' });
    });
  },
});

const cooling = prefab({
  id: 'cooling_tower', en: 'Cooling tower', tr: 'Soğutma kulesi', cat: 'industrial', tags: ['large', 'dive', 'concrete'],
  params: [num('height', 'Height (m)', 'Yükseklik (m)', 80, 30, 150, 5), num('legs', 'Leg ring height (m)', 'Ayak yüksekliği (m)', 7, 4, 14, 0.5), num('stains', 'Stains', 'Leke', 0.6, 0, 1, 0.1), bool('lights', 'Warning lights', 'Uyarı ışıkları', true), seed(1)],
  tex: [...TEX.conc, ...TEX.slab, ...TEX.floor],
  build(k, p) {
    const H = p.n('height'), h0 = p.n('legs'), st = p.n('stains'), rt = H * 0.235, yt = H * 0.74, rb = H * 0.4, c = (yt - h0) / Math.sqrt((rb / rt) ** 2 - 1);
    const r = (y: number) => rt * Math.sqrt(1 + ((y - yt) / c) ** 2), th = (y: number) => lerp(0.75, 0.28, smooth(h0, h0 + H * 0.15, y));
    const seg = 80, rows = 22, ys = Array.from({ length: rows + 1 }, (_, i) => lerp(h0, H, i / rows));
    k.solid = 'concrete';
    const run = runs(k, h0, H, 0.6 * st), run2 = runs(k, h0, H, 0.75 * st);
    concSlab(k, 0.92).lathe(ys.map((y): P2 => [r(y), y]), seg, { shade: run, solidSeg: 40 });
    k.lathe(ys.map((y): P2 => [r(y) - th(y), y]), seg, { inside: true, shade: (a, y) => 0.82 * run2(a, y), solidSeg: 40 });
    conc(k, 1.25).lathe([[r(h0) - th(h0) - 0.05, h0], [r(h0) + 0.12, h0], [r(h0) + 0.12, h0 + 0.9], [r(h0 + 0.9), h0 + 1]], seg, { crease: 10 }); k.lathe([[r(h0) + 0.12, h0], [r(h0) - th(h0) - 0.1, h0]], seg, { inside: true });
    // Rim with walkway
    k.lathe([[r(H) - 0.3, H - 0.5], [r(H) + 0.9, H - 0.35], [r(H) + 0.9, H], [r(H) - 0.35, H], [r(H) - 0.35, H - 0.6]], seg, { crease: 5, solidSeg: 40 });
    railing(k, Array.from({ length: 41 }, (_, i): P3 => [Math.cos(i / 40 * TAU) * (r(H) + 0.8), H, Math.sin(i / 40 * TAU) * (r(H) + 0.8)]), { every: 2.6, toe: false, css: '#9aa0a0', wear: 0.4, far: 120 });
    // Diagonal legs
    const n = Math.round(rb * TAU / 5.2);
    conc(k, 1.35);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const a = (i / n) * TAU, b = ((i + s * 0.5) / n) * TAU, R0 = r(0) * 1.0, R1 = r(h0) - 0.35;
      k.shade(k.r(1.2, 1.4)).cyl([Math.cos(a) * R0, 0.2, Math.sin(a) * R0], [Math.cos(b) * R1, h0 + 0.1, Math.sin(b) * R1], H * 0.0065 + 0.06, H * 0.0065 + 0.06, 10);
      if (s > 0) { k.at(Math.cos(a) * R0, 0, Math.sin(a) * R0, () => { k.box(0, 0.25, 0, 1.5, 0.9, 1.5, { bevel: 0.05 }); for (const q of [0, 180]) k.at(0, 0, 0, () => footing(k, -0.75, 0.75, 0, 0.6, { z: 0.75 }), q); }, -a / DEG); if (i % 3 === 0) { const g = ((i + 0.5) / n) * TAU; k.opening(Math.cos(g) * R0, h0 * 0.36, Math.sin(g) * R0, 3, Math.max(1.6, h0 * 0.5), 90 - g / DEG); } }
    }
    k.opening(0, H, 0, r(H) * 1.6, r(H) * 1.6, 0, -90);
    // Basin with a rim, dry since years
    concFloor(k, 0.62).cyl([0, -0.3, 0], [0, 0.08, 0], r(0) + 2.2, r(0) + 2.2, 48, { capB: true });
    conc(k, 1.15).lathe([[r(0) + 2.2, 0], [r(0) + 2.2, 0.9], [r(0) + 1.95, 0.9], [r(0) + 1.95, 0]], 64, { crease: 5, solidSeg: 40 });
    k.lathe([[2.2, 0], [2.2, h0 * 0.8], [1.9, h0 * 0.8], [1.9, 0]], 24, { crease: 5 });
    k.detail(500, () => {
      for (let i = 0; i < 26; i++) { const top = k.chance(0.7), y = top ? H - 0.6 : k.r(0.4, 0.9) * H, w = k.r(2.5, 6) * H / 80; k.wrap(k.pick(['streak0', 'streak1', 'streak0', 'leak']), (q) => r(q), k.r(0, TAU), y, w, H * k.r(0.12, 0.4), { alpha: top ? st : st * 0.7, rows: 5, seg: 4, flipX: k.chance(0.5), fade: !top }); }
      for (let i = 0; i < 14; i++) k.wrap('streak1', (q) => r(q), k.r(0, TAU), h0 + 9, k.r(3, 6), 8, { alpha: st * 0.8, rows: 3, fade: true });
    });
    k.detail(120, () => { for (let i = 0; i < 24; i++) { const a = k.r(0, TAU), q = Math.sqrt(k.rnd()) * rb; k.floor('stain0', Math.cos(a) * q, 0.09, Math.sin(a) * q, k.r(3, 7), k.r(3, 6), k.r(0, 360), 0.8); } });
    if (p.b('lights')) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.use(k.s.lamp('#ff2a1a', 6)).hit(null, () => k.box(Math.cos(a) * (r(H) + 0.9), H + 1.25, Math.sin(a) * (r(H) + 0.9), 0.3, 0.35, 0.3, { bevel: 0.05 })); }
    k.steel('#7e8583', 0.5); const ay = Array.from({ length: 13 }, (_, i) => lerp(h0 + 1, H - 0.6, i / 12)); for (let i = 0; i < 12; i++) { const a: P3 = [0, ay[i], r(ay[i]) + 0.2], b: P3 = [0, ay[i + 1], r(ay[i + 1]) + 0.2]; k.at(0, 0, 0, () => { for (const s of [-0.25, 0.25]) k.hit(null, () => k.beam([s, a[1], a[2]], [s, b[1], b[2]], 0.05, 0.05)); k.detail(120, () => { const d = dist(a, b); for (let q = 0; q < d / 0.35; q++) { const t = q * 0.35 / d; k.box(0, lerp(a[1], b[1], t), lerp(a[2], b[2], t), 0.5, 0.025, 0.025); } }); }, 0); }
  },
});

const chimney = prefab({
  id: 'chimney', en: 'Factory chimney', tr: 'Fabrika bacası', cat: 'industrial', tags: ['tower', 'dive'],
  params: [num('height', 'Height (m)', 'Yükseklik (m)', 45, 12, 150), num('radius', 'Base radius (m)', 'Taban yarıçapı (m)', 2.8, 1.2, 9, 0.1), select('type', 'Type', 'Tip', 'brick', [['brick', 'Brick', 'Tuğla'], ['concrete', 'Concrete, red and white', 'Beton, kırmızı beyaz'], ['steel', 'Steel', 'Çelik']]), bool('open', 'Open flue', 'Açık duman kanalı', true), wear(0.4), seed(1)],
  tex: (p) => (p.s('type') === 'brick' ? [...TEX.red, ...TEX.conc] : p.s('type') === 'concrete' ? [...TEX.slab, ...TEX.conc] : [...TEX.conc]),
  build(k, p) {
    const H = p.n('height'), R0 = p.n('radius'), R1 = Math.max(0.8, R0 * 0.56), type = p.s('type'), w = p.n('wear'), open = p.b('open') && R1 > 1.05 && type !== 'steel';
    const base = Math.max(3.4, H * 0.09), r = (y: number) => lerp(R0, R1, clamp((y - base) / (H - base), 0, 1)), t = 0.3 + R0 * 0.06;
    k.solid = 'concrete';
    conc(k, 0.85).box(0, 0.15, 0, R0 * 2 + 2.4, 0.5, R0 * 2 + 2.4, { bevel: 0.05 });
    if (type === 'steel') { conc(k, 0.9).cyl([0, 0.3, 0], [0, 1, 0], R0 + 0.5, R0 + 0.4, 24, { capB: true }); stackPipe(k, 1, H, R0 * 0.8, R1 * 0.8, true, w); return; }
    const wall = (s: number) => (type === 'brick' ? redBrick(k, s) : concSlab(k, s));
    k.hit(type === 'brick' ? 'brick' : 'concrete', () => {
      const run = runs(k, base, H, 0.4 * w + 0.15);
      // Octagonal plinth with the flue openings
      const s = (R0 + 0.55) * 2, dw = open ? Math.min(2.4, s * 0.38) : 1, dh = open ? Math.min(2.6, base - 0.8) : 1.9, a8 = s * Math.tan(Math.PI / 8);
      for (let i = 0; i < 8; i++) k.at(0, 0.4, 0, () => k.at(0, 0, s / 2 - 0.25, () => { wall(0.86).poly(rect(-a8 / 2, 0, a8 / 2, base - 0.4), i % 4 === 0 && (open || i === 0) && dw < a8 - 0.2 ? [[[-dw / 2, 0.02], [dw / 2, 0.02], [dw / 2, dh * 0.75], [dw * 0.32, dh * 0.94], [0, dh], [-dw * 0.32, dh * 0.94], [-dw / 2, dh * 0.75]]] : [], 0.5); footing(k, -a8 / 2, a8 / 2, 0, 0.8, { z: 0.25, moss: 0.6 }); streaks(k, -a8 / 2, a8 / 2, base - 0.4, 1.4, { z: 0.25, density: 0.8 }); if (open && i % 4 === 0 && dw < a8 - 0.2) k.opening(0, dh / 2, 0, dw, dh * 0.95); }), i * 45);
      conc(k, 0.9).lathe([[R0 + 0.75, base - 0.05], [R0 + 0.75, base + 0.2], [R0, base + 0.5]], 8, { crease: 5, a0: Math.PI / 8, a1: Math.PI / 8 + TAU }); 
      if (type === 'brick') {
        const n = Math.round(H / 3), ys = Array.from({ length: n + 1 }, (_, i) => lerp(base, H, i / n));
        wall(0.82).lathe(ys.map((y): P2 => [r(y), y]), 28, { shade: run, solidSeg: 14 });
        for (let i = 0; i < 4; i++) wall(0.7).lathe([[r(H), H - 2 + i * 0.36], [r(H) + 0.12 + i * 0.07, H - 2 + i * 0.36], [r(H) + 0.12 + i * 0.07, H - 1.68 + i * 0.36], [r(H), H - 1.66 + i * 0.36]], 28, { crease: 5, solidSeg: 14 });
        k.hit(null, () => { for (let y = base + 3; y < H - 2; y += H / 11) k.steel('#4b423c', 0.8).lathe([[r(y) + 0.005, y - 0.06], [r(y) + 0.035, y - 0.05], [r(y) + 0.035, y + 0.05], [r(y) + 0.005, y + 0.06]], 28); });
      } else {
        const n = Math.round(H / 5.5);
        for (let i = 0; i < n; i++) { const a = lerp(base, H, i / n), b = lerp(base, H, (i + 1) / n), red = i >= n * 0.45 && (n - i) % 2 === 1, white = i >= n * 0.45 && !red; if (red || white) k.steel(red ? '#a53a2c' : '#d9d6cc', w * 0.45); else wall(0.92); k.lathe([[r(a), a], [r(b), b]], 32, { shade: run, solidSeg: 14 }); }
        conc(k, 0.88).lathe([[r(H), H - 0.6], [r(H) + 0.2, H - 0.5], [r(H) + 0.2, H], [r(H) - 0.02, H]], 32, { crease: 5, solidSeg: 14 });
      }
      wall(0.42); k.lathe([[R1 - t, open ? 0.5 : H - 6], [R1 - t, H]], 20, { inside: true, solidSeg: 12, shade: (_a, y) => lerp(0.55, 1, smooth(H - 4, H, y)) });
      wall(0.6).lathe([[r(H), H + 0.002], [R1 - t, H + 0.002]], 28, { solidSeg: 14 });
      if (open) { k.lathe([[R1 - t, 0.5 + dh + 0.3], [R1 - t + 0.5, 0.5 + dh], [R0 + 0.1, 0.5 + dh]].reverse() as P2[], 20, { inside: true, solidSeg: 12 }); k.opening(0, H, 0, (R1 - t) * 1.9, (R1 - t) * 1.9, 0, -90); }
      else if (!open) k.matte('#12100f').cyl([0, H - 6, 0], [0, H - 5.99, 0], R1 - t, R1 - t, 20, { capB: true });
    });
    k.at(0, 0, 0, () => { const N = Math.max(1, Math.round((H - base) / 14)); for (let i = 0; i < N; i++) { const y0 = lerp(base + 1.2, H - 0.5, i / N), y1 = lerp(base + 1.2, H - 0.5, (i + 1) / N); k.at(0, y0, r(y0) + 0.12, () => ladder(k, 0, 0, dist([0, y0, r(y0)], [0, y1, r(y1)]) - 1, 0, { cage: true, far: 160 }), 0, -Math.atan2(r(y0) - r(y1), y1 - y0) / DEG); } });
    platform(k, H * 0.62, r(H * 0.62), w); platform(k, H - 3, r(H - 3) + 0.05, w);
    k.detail(350, () => { for (let i = 0; i < 14; i++) k.wrap(k.pick(['soot', 'streak0', 'streak1']), (y) => r(y) + (y > H - 2.2 ? 0.34 : 0), k.r(0, TAU), H - k.r(2.2, 3), R1 * k.r(0.8, 1.4), H * k.r(0.1, 0.35), { alpha: 0.8, rows: 3 }); });
    k.steel('#7f8482', 0.4).hit(null, () => { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.3; k.cyl([Math.cos(a) * (R1 + 0.1), H - 0.5, Math.sin(a) * (R1 + 0.1)], [Math.cos(a) * (R1 + 0.1), H + 1.8, Math.sin(a) * (R1 + 0.1)], 0.02, 0.008, 5); } });
  },
});

const water = prefab({
  id: 'water_tower', en: 'Water tower', tr: 'Su kulesi', cat: 'industrial', tags: ['tower'],
  params: [num('height', 'Height to the tank (m)', 'Tank alt kotu (m)', 20, 8, 45), num('radius', 'Tank radius (m)', 'Tank yarıçapı (m)', 4.2, 2, 10, 0.1), select('type', 'Type', 'Tip', 'steel', [['steel', 'Steel on legs', 'Ayaklı çelik'], ['concrete', 'Concrete mushroom', 'Beton mantar']]), color('color', 'Colour', 'Renk', '#a8b3b0'), wear(0.45), seed(1)],
  tex: [...TEX.conc, ...TEX.slab],
  build(k, p) {
    const H = p.n('height'), R = p.n('radius'), w = p.n('wear'), css = p.s('color');
    k.solid = 'concrete';
    if (p.s('type') === 'concrete') {
      const rs = Math.max(1.6, R * 0.34), top = H + R * 0.95;
      const run = runs(k, H, top, 0.4), outer: P2[] = [[rs + 0.9, 0], [rs + 0.5, 1.2], [rs, 3], [rs, H - 1.6], [rs + 0.5, H - 0.4], [R * 1.12, top - 1.6], [R * 1.18, top - 1.2], [R * 1.18, top]];
      concSlab(k, 0.92).lathe(outer, 40, { shade: run, solidSeg: 18 });
      conc(k, 0.85).lathe([[R * 1.18, top], [R * 1.0, top + 0.05], [0.9, top + 1.1], [0.9, top + 2.2], [0, top + 2.4]], 40, { solidSeg: 18 });
      k.hit(null, () => { conc(k, 0.78); for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; k.beam([Math.cos(a) * (rs + 0.52), H - 0.38, Math.sin(a) * (rs + 0.52)], [Math.cos(a) * R * 1.13, top - 1.6, Math.sin(a) * R * 1.13], 0.22, 0.16, { up: [Math.cos(a), 0, Math.sin(a)] }); } });
      railing(k, Array.from({ length: 25 }, (_, i): P3 => [Math.cos(i / 24 * TAU) * R * 1.13, top + 0.02, Math.sin(i / 24 * TAU) * R * 1.13]), { css: '#9aa19f', wear: w, every: 1.6 });
      k.at(0, 0, rs + 0.02, () => { k.steel('#5b6a63', w).box(0, 1.55, 0.35, 1, 2.1, 0.7, { bevel: 0.02 }); });
      k.at(0, 0, rs + 0.15, () => ladder(k, 0, 3, H - 1.5, 0, { cage: true }), 0);
      k.detail(300, () => { for (let i = 0; i < 14; i++) k.wrap(k.pick(['streak0', 'streak1', 'leak']), () => R * 1.18, k.r(0, TAU), top - 0.05, k.r(1.2, 2.4), 1.3, { alpha: 0.9 }); for (let i = 0; i < 5; i++) k.wrap('streak1', () => rs, k.r(0, TAU), H - 2, k.r(1, 1.8), H * 0.4, { alpha: 0.7, fade: true }); });
      return;
    }
    const n = R > 5 ? 8 : 6, spread = 1.32, top = H + R * 1.55;
    k.hit('metal', () => {
      const leg = (i: number, y: number): P3 => { const a = ((i + 0.5) / n) * TAU, q = R * 0.98 * lerp(spread, 1, y / H); return [Math.cos(a) * q, y, Math.sin(a) * q]; };
      const lv = Math.max(2, Math.round(H / 6));
      for (let i = 0; i < n; i++) {
        k.hit('concrete', () => conc(k, 0.88).box(...leg(i, 0.25), 1.1, 0.7, 1.1, { bevel: 0.05 }));
        k.steel(css, w).cyl(leg(i, 0.5), [leg(i, H)[0], H + R * 0.6, leg(i, H)[2]], 0.17, 0.17, 10);
        for (let l = 0; l < lv; l++) { const a = lerp(0.6, H, l / lv), b = lerp(0.6, H, (l + 1) / lv); k.steel(css, w + 0.05); if (l > 0) k.beam(leg(i, a), leg(i + 1, a), 0.13, 0.13, { caps: false }); k.hit(null, () => { k.beam(leg(i, a), leg(i + 1, b), 0.035, 0.035, { caps: false }); k.beam(leg(i + 1, a), leg(i, b), 0.035, 0.035, { caps: false }); }); k.ccyl(leg(i, a), leg(i + 1, b), 0.025, 0.025, 3); k.ccyl(leg(i + 1, a), leg(i, b), 0.025, 0.025, 3); }
        if (H / lv > 3.4 && i % 2 === 0) { const a = leg(i, H / lv * 1.5), b = leg(i + 1, H / lv * 1.5), g = Math.atan2((a[2] + b[2]) / 2, (a[0] + b[0]) / 2); k.opening((a[0] + b[0]) / 2, 0.6 + H / lv * 0.45, (a[2] + b[2]) / 2, dist(a, b) * 0.6, 2.2, 90 - g / DEG); }
      }
      // Riveted tank: hemispherical bottom, plate courses, conical roof with finial
      const bowl: P2[] = Array.from({ length: 8 }, (_, i): P2 => { const a = (i / 7) * Math.PI / 2; return [Math.sin(a) * R, H + R * 0.62 - Math.cos(a) * R * 0.62]; });
      const run = runs(k, H, top, 0.35);
      k.steel(css, w).lathe(bowl, 36, { solidSeg: 16 });
      for (let i = 0; i < 3; i++) { const a = lerp(H + R * 0.62, top, i / 3), b = lerp(H + R * 0.62, top, (i + 1) / 3); k.steel(css, w * k.r(0.8, 1.15)).lathe([[R + (i % 2) * 0.015, a], [R + (i % 2) * 0.015, b]], 36, { shade: run, solidSeg: 16 }); k.hit(null, () => k.steel(css, w + 0.25).lathe([[R + 0.03, b - 0.05], [R + 0.03, b + 0.05]], 36)); }
      k.steel(css, w + 0.08).lathe([[R + 0.35, top - 0.02], [R + 0.3, top + 0.06], [0.25, top + R * 0.62], [0.25, top + R * 0.62 + 0.4], [0, top + R * 0.62 + 0.9]], 36, { crease: 20, solidSeg: 16 });
      platform(k, H + R * 0.62, R, w, { width: 0.9, seg: 24, css });
      k.steel(css, w).cyl([0, 0.4, 0], [0, H + 0.1, 0], 0.55, 0.45, 14); k.hit('concrete', () => conc(k, 0.85).box(0, 0.3, 0, 2, 0.6, 2, { bevel: 0.04 }));
      const l0 = leg(0, 0.5), l1 = leg(0, H); k.at(l0[0], 0, l0[2], () => k.at(0, 0, 0.25, () => ladder(k, 0, 1, H + R * 0.6, 0, { cage: true }), 0, Math.atan2(Math.hypot(l0[0], l0[2]) - Math.hypot(l1[0], l1[2]), H) / -DEG), 90 - Math.atan2(l0[2], l0[0]) / DEG);
    });
    k.detail(320, () => { k.wrap('logo1', () => R + 0.02, Math.PI / 2, top - R * 0.12, R * 1.7, R * 0.46, { tint: '#1f3f56', alpha: 0.9 }); for (let i = 0; i < 12; i++) k.wrap(k.pick(['rust0', 'rust1', 'streak0']), () => R + 0.016, k.r(0, TAU), top - 0.03, k.r(1, 2.2), R * k.r(0.4, 0.9), { alpha: 0.5 + w * 0.6 }); });
  },
});

const mast = prefab({
  id: 'radio_mast', en: 'Guyed radio mast', tr: 'Gergili radyo direği', cat: 'industrial', tags: ['tower', 'lattice'],
  params: [num('height', 'Height (m)', 'Yükseklik (m)', 70, 20, 250, 5), num('width', 'Width (m)', 'Genişlik (m)', 1.3, 0.5, 3, 0.1), num('guys', 'Guy levels', 'Gergi katı', 3, 1, 6), wear(0.3), bool('lights', 'Warning lights', 'Uyarı ışıkları', true), seed(1)],
  tex: [...TEX.conc],
  build(k, p) {
    const H = p.n('height'), W = p.n('width'), g = p.n('guys'), w = p.n('wear');
    k.solid = 'metal';
    k.hit('concrete', () => conc(k, 0.88).box(0, 0.3, 0, W * 2.2, 0.8, W * 2.2, { bevel: 0.05 }));
    k.steel('#8a8f8c', w).cyl([0, 0.7, 0], [0, 1.6, 0], 0.12, W * 0.45, 10, { caps: true });
    // Narrow masts collide as one column, wide ones bar by bar
    const n = Math.max(3, Math.round(H / 10)), hs = (H - 1.6) / n, open = W >= 1;
    for (let i = 0; i < n; i++) { k.steel((n - i) % 2 ? '#b23c2c' : '#dcd9cf', w); lattice(k, [0, 1.6 + i * hs, 0], [0, 1.6 + (i + 1) * hs, 0], { w0: W, bays: Math.max(2, Math.round(hs / (W * 1.15))), chord: 0.05 + W * 0.03, brace: 0.03 + W * 0.012, faces: 3, style: 'z', up: [0, 0, 1], solidBrace: open }); }
    if (!open) k.ccyl([0, 1.6, 0], [0, H, 0], W * 0.55, W * 0.55, 3);
    const anchor = H * 0.55;
    for (let d = 0; d < 3; d++) {
      const a = (90 + d * 120) * DEG, c = Math.cos(a), s = Math.sin(a);
      for (const f of g > 3 ? [0.6, 1] : [1]) k.hit('concrete', () => { conc(k, 0.85).at(c * anchor * f, 0.35, s * anchor * f, () => k.box(0, 0, 0, 1.8, 1.3, 1.4, { bevel: 0.05 }), 90 - a / DEG); });
      for (let i = 1; i <= g; i++) {
        const y = 1.6 + (H - 4) * (i / g), f = g > 3 && i <= g / 2 ? 0.6 : 1, A: P3 = [c * W * 0.55, y, s * W * 0.55], B: P3 = [c * anchor * f, 1, s * anchor * f];
        const pts = Array.from({ length: 9 }, (_, q): P3 => { const t = q / 8, sag = -4 * t * (1 - t) * H * 0.018; return [lerp(A[0], B[0], t), lerp(A[1], B[1], t) + sag, lerp(A[2], B[2], t)]; });
        k.shadow = false; k.steel('#6f7476', 0.25).tube(pts, 0.022, 4); k.shadow = true;
        k.detail(120, () => { k.matte('#6b3d2a', 0.1); for (const t of [0.12, 0.5]) { const q = pts[Math.round(t * 8)]; k.at(q[0], q[1], q[2], () => { for (let z = -1; z <= 1; z++) k.cyl([0, z * 0.13 - 0.04, 0], [0, z * 0.13 + 0.04, 0], 0.09, 0.09, 8, { caps: true }); }, 0, 0, 0); } });
      }
    }
    // Antennas
    for (let i = 0; i < 3; i++) for (const y of [H - 2.5, H - 7]) { const a = (30 + i * 120) * DEG; k.steel('#d5d7d6', 0.05).at(Math.cos(a) * (W * 0.6 + 0.35), y, Math.sin(a) * (W * 0.6 + 0.35), () => { k.box(0, 0, 0, 0.28, 2, 0.12, { bevel: 0.03 }); k.hit(null, () => { k.metal(); k.box(0, 0.6, -0.25, 0.05, 0.05, 0.4); k.box(0, -0.6, -0.25, 0.05, 0.05, 0.4); }); }, 90 - a / DEG); }
    for (const [y, a, r] of [[H * 0.72, 40, 0.75], [H * 0.66, 200, 0.6], [H * 0.42, 290, 0.9]]) k.at(Math.cos(a * DEG) * (W * 0.5 + 0.35), y, Math.sin(a * DEG) * (W * 0.5 + 0.35), () => { k.steel('#dcdedb', 0.1); k.at(0, 0, 0, () => { k.lathe([[0, 0], [r * 0.5, 0.06], [r, 0.26]], 20, { solidSeg: 8, inside: false }); k.lathe([[0, 0.02], [r * 0.5, 0.08], [r, 0.27]], 20, { inside: true, solidSeg: 8 }); k.cyl([0, 0, 0], [0, 0.5, 0], 0.03, 0.03, 6); }, 0, 90); }, 90 - a);
    k.steel('#c9ccc9', 0.1).cyl([0, H, 0], [0, H + 5, 0], 0.05, 0.02, 8, { capB: true });
    if (p.b('lights')) for (const y of [H, H * 0.66, H * 0.33]) for (let i = 0; i < (y === H ? 1 : 3); i++) { const a = (90 + i * 120) * DEG, q = y === H ? 0 : W * 0.62; k.use(k.s.lamp('#ff2a1a', 7)).hit(null, () => k.box(Math.cos(a) * q, y + 0.2, Math.sin(a) * q, 0.16, 0.24, 0.16, { bevel: 0.04 })); }
    k.metal().hit(null, () => { const f = W * 0.28; k.detail(100, () => { k.metal(); for (const s of [-0.2, 0.2]) k.beam([s, 1.6, -f], [s, H, -f], 0.035, 0.035); for (let y = 1.9; y < H; y += 0.33) k.box(0, y, -f, 0.4, 0.02, 0.02, { skip: '-x+x' }); }); });
  },
});

const pylonDef = prefab({
  id: 'power_pylon', en: 'Power pylon', tr: 'Enerji nakil hattı direği', cat: 'industrial', tags: ['tower', 'lattice', 'cable'],
  params: [num('height', 'Height (m)', 'Yükseklik (m)', 38, 18, 70), num('span', 'Cable span (m, 0 = none)', 'Tel açıklığı (m, 0 = yok)', 160, 0, 400, 10), num('sag', 'Sag (m)', 'Sehim (m)', 6, 0, 20, 0.5), bool('end', 'End of the line (cables on one side)', 'Hat sonu (teller tek yanda)', false), wear(0.25), seed(1)],
  tex: [...TEX.conc],
  build(k, p) {
    const H = p.n('height'), S = p.n('span'), sag = p.n('sag'), w = p.n('wear'), B = H * 0.19, waist = H * 0.62, tw = H * 0.045 + 0.3;
    k.solid = 'metal';
    k.hit('concrete', () => { conc(k, 0.88); for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(x * B / 2, 0.2, z * B / 2, 1, 0.7, 1, { bevel: 0.05 }); });
    const paint = () => k.metal('#8f9698', w);
    paint(); const c = 0.09 + H * 0.0016;
    lattice(k, [0, 0.5, 0], [0, waist, 0], { w0: B, w1: tw, bays: 6, chord: c, brace: c * 0.55, up: [0, 0, 1] });
    lattice(k, [0, waist, 0], [0, H * 0.94, 0], { w0: tw, w1: tw * 0.8, bays: 7, chord: c * 0.85, brace: c * 0.5, up: [0, 0, 1] });
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.beam([x * tw * 0.4, H * 0.94, z * tw * 0.4], [0, H, 0], c * 0.8);
    k.opening(0, 0.5 + (waist * 0.19) * 0.42, B * 0.46, Math.max(1.4, B * 0.45), Math.max(1.4, waist * 0.1));
    const arms: [number, number][] = [[waist, H * 0.17], [lerp(waist, H * 0.94, 0.45), H * 0.22], [lerp(waist, H * 0.94, 0.9), H * 0.15]];
    const wires: P3[] = [[0, H, 0]];
    for (const [y, L] of arms) for (const s of [-1, 1]) {
      paint(); const a = tw * 0.45, tip: P3 = [s * L, y, 0], h = H * 0.035;
      for (const z of [-a, a]) { k.beam([s * a, y, z], tip, c * 0.75); k.beam([s * a, y + h, z], tip, c * 0.7); for (let q = 1; q < 4; q++) { const t = q / 4, u = (q - 0.5) / 4; k.beam([s * lerp(a, L, t), y, z * (1 - t)], [s * lerp(a, L, u), y + h * (1 - u), z * (1 - u)], c * 0.42, c * 0.42, { caps: false }); k.beam([s * lerp(a, L, t), y, z * (1 - t)], [s * lerp(a, L, t), y + h * (1 - t), z * (1 - t)], c * 0.42, c * 0.42, { caps: false }); } }
      for (let q = 0; q < 4; q++) { const t = q / 4, u = (q + 1) / 4; k.beam([s * lerp(a, L, t), y, -a * (1 - t)], [s * lerp(a, L, u), y, a * (1 - u)], c * 0.42, c * 0.42, { caps: false }); }
      // Insulator string
      const il = H * 0.05 + 0.6;
      k.detail(220, () => { k.matte('#5a3a2b', 0.05); for (let q = 0; q < 12; q++) k.at(s * L, y - 0.15 - (q + 0.5) * il / 12, 0, () => k.lathe([[0.03, -0.05], [0.13, -0.045], [0.05, 0.04]], 10)); }); k.hit(null, () => { k.metal('#6c7072', 0.2); k.cyl([s * L, y, 0], [s * L, y - il - 0.2, 0], 0.025, 0.025, 5); });
      wires.push([s * L, y - il - 0.2, 0]);
    }
    if (S > 0) { k.shadow = false; for (const [i, q] of wires.entries()) for (const d of p.b('end') ? [-1] : [-1, 1]) { const n = 12, half = S / 2, pts = Array.from({ length: n + 1 }, (_, j): P3 => { const t = j / n; return [q[0], q[1] - sag * (i ? 1 : 0.8) * (1 - (1 - t) ** 2), d * half * t]; }); k.steel('#3d4143', 0.1).tube(pts, i ? 0.028 : 0.018, 4); } k.shadow = true; }
    k.detail(70, () => { k.at(0, 0, B * 0.43, () => { k.metal().box(0, 3.2, 0, 0.5, 0.5, 0.01); k.decal('voltage', 0, 3.2, 0.48, 0.48, { z: 0.012 }); }); });
  },
});

const turbine = prefab({
  id: 'wind_turbine', en: 'Wind turbine', tr: 'Rüzgâr türbini', cat: 'industrial', tags: ['tower', 'animated', 'large'],
  params: [num('height', 'Hub height (m)', 'Göbek yüksekliği (m)', 80, 25, 140, 5), num('rotor', 'Rotor diameter (m)', 'Rotor çapı (m)', 86, 20, 160, 2), num('rpm', 'Speed (rpm)', 'Hız (dev/dk)', 9, 0, 30, 0.5), bool('stripes', 'Red tips', 'Kırmızı uçlar', true), seed(1)],
  tex: [...TEX.conc],
  build(k, p) {
    const H = p.n('height'), R = p.n('rotor') / 2, rpm = p.n('rpm'), r0 = H * 0.026 + 0.3, r1 = r0 * 0.6, white = '#dfe1df';
    k.solid = 'metal';
    k.hit('concrete', () => conc(k, 0.88).cyl([0, -0.3, 0], [0, 0.5, 0], r0 * 2.4, r0 * 2, 24, { capB: true }));
    const n = 5; for (let i = 0; i < n; i++) { const a = lerp(0.5, H - 1, i / n), b = lerp(0.5, H - 1, (i + 1) / n); k.steel(white, 0.01).lathe([[lerp(r0, r1, i / n), a], [lerp(r0, r1, (i + 1) / n), b]], 32, { solidSeg: 14, shade: (_g, y) => lerp(0.86, 1, smooth(0, 6, y)) }); k.steel('#c2c5c4', 0.08).lathe([[lerp(r0, r1, (i + 1) / n) + 0.02, b - 0.08], [lerp(r0, r1, (i + 1) / n) + 0.02, b + 0.08]], 32); }
    k.detail(300, () => { for (let i = 0; i < 6; i++) k.wrap('streak1', (y) => lerp(r0, r1, y / H), k.r(0, TAU), H - 1.5, r1 * 1.1, H * 0.14, { alpha: 0.5, fade: true }); k.wrap('grime', () => r0, 0, 2, r0 * 3, 1.4, { alpha: 0.5 }); k.wrap('grime', () => r0, Math.PI, 2, r0 * 3, 1.4, { alpha: 0.5 }); });
    k.at(0, 0.5, r0, () => { k.steel('#8d9492', 0.1).box(0, 1.3, 0.02, 0.95, 2.1, 0.12, { bevel: 0.02 }); }); steelStair(k, [0, 0.4, r0 + 1.6], [0, 0.95, r0 + 0.4], 1, { css: '#8d9492' });
    const u = R / 43, hub: P3 = [0, H + 1.4 * u, 4.1 * u];
    // Nacelle: rounded box lofted from sections
    const sec: [number, number, number, number][] = [[-7 * u, 1.35, 1.35, 0.15], [-6.6 * u, 1.7, 1.65, 0], [-1 * u, 1.9, 1.9, 0], [2.4 * u, 1.7, 1.7, 0], [3 * u, 1.35, 1.35, 0]];
    const loop = (q: [number, number, number, number], v: number): P3 => { const a = v * TAU, e = 0.42, cs = Math.cos(a), sn = Math.sin(a); return [Math.sign(cs) * Math.abs(cs) ** e * q[1] * u, hub[1] + q[3] * u + Math.sign(sn) * Math.abs(sn) ** e * q[2] * u, q[0]]; };
    k.matte(white, 0.02).grid(32, 4, (a, b) => loop(sec[Math.round(b * 4)], a)); k.at(0, 0, 0, () => { k.box(0, hub[1] + 0.15 * u, -7 * u, 2.5 * u, 2.5 * u, 0.05); });
    k.steel('#9ca3a3', 0.1).box(0, hub[1] + 2.15 * u, -5.4 * u, 1.2 * u, 0.6 * u, 1.6 * u, { bevel: 0.05 }); k.hit(null, () => { k.metal(); k.cyl([0.5 * u, hub[1] + 2 * u, -6.4 * u], [0.5 * u, hub[1] + 3.6 * u, -6.4 * u], 0.03, 0.03, 6); k.use(k.s.lamp('#ff2a1a', 7)); k.cyl([-0.5 * u, hub[1] + 2 * u, -6.4 * u], [-0.5 * u, hub[1] + 2.5 * u, -6.4 * u], 0.16, 0.16, 10, { caps: true }); });
    // Rotor, a moving node with its axis on local z
    const tilt = new THREE.Matrix4().makeRotationX(-5 * DEG).setPosition(...hub), spin = new THREE.Matrix4(), phase = k.r(0, TAU);
    k.nodes.push({ animate: (t, out) => { out.multiplyMatrices(tilt, spin.makeRotationZ(-(phase + t * rpm * TAU / 60))); } });
    k.node = 0;
    k.at(0, 0, 0, () => k.matte(white, 0.02).lathe([[1.5 * u, -1.2 * u], [1.6 * u, 0], [1.35 * u, 1.1 * u], [0.7 * u, 1.9 * u], [0, 2.1 * u]], 24, { solidSeg: 10 }), 0, 90);
    for (let b = 0; b < 3; b++) k.at(0, 0, 0, () => {
      // Aerofoil sections: round root, widest at a fifth, twisted to a thin tip
      const chord = (t: number) => (t < 0.2 ? lerp(1.9, 3.5, smooth(0.03, 0.2, t)) : lerp(3.5, 0.55, ((t - 0.2) / 0.8) ** 0.85)) * u, thick = (t: number) => lerp(1, 0.17, smooth(0.02, 0.3, t)), twist = (t: number) => lerp(18, -1, Math.sqrt(t)) * DEG;
      const nv = 22, nu = 14, sect = (a: number, t: number): P3 => { const c0 = chord(t), th = thick(t) * c0 * (t < 0.2 ? lerp(1, 1, t) : 1), g = a * TAU, x = Math.cos(g), y = Math.sin(g) * (t > 0.08 ? 0.62 + 0.38 * -x * smooth(0.05, 0.25, t) : 1), q = twist(t), px = (x * 0.5 - 0.18 * smooth(0.05, 0.25, t)) * c0, pz = y * 0.5 * th + t * t * 2.2 * u; return [px * Math.cos(q) - pz * Math.sin(q), t * R, px * Math.sin(q) + pz * Math.cos(q)]; };
      const seg = (t0: number, t1: number, rows: number, css: string) => k.hit(null, () => k.matte(css, 0.02).grid(nu, rows, (a, v) => sect(1 - a, lerp(t0, t1, v)), { solid: false }));
      if (p.b('stripes')) { seg(0.02, 0.8, nv, white); seg(0.8, 0.87, 2, '#a5281f'); seg(0.87, 0.93, 2, white); seg(0.93, 0.998, 3, '#a5281f'); } else seg(0.02, 0.998, nv + 6, white);
      for (let i = 0; i < 6; i++) { const a = sect(0, i / 6 + 0.02), c = sect(0.5, i / 6 + 0.02), d = sect(0, (i + 1) / 6), e = sect(0.5, (i + 1) / 6), o = 0.14 * u; const pts: P3[] = [[a[0], a[1], a[2] - o], [c[0], c[1], c[2] - o], [a[0], a[1], a[2] + o], [c[0], c[1], c[2] + o], [d[0], d[1], d[2] - o * 0.5], [e[0], e[1], e[2] - o * 0.5], [d[0], d[1], d[2] + o * 0.5], [e[0], e[1], e[2] + o * 0.5]]; k.collide(pts, [0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3, 0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5]); }
    }, 0, 0, b * 120);
    k.node = undefined;
  },
});

const solar = prefab({
  id: 'solar_field', en: 'Solar field', tr: 'Güneş paneli tarlası', cat: 'industrial', tags: ['energy', 'large'],
  params: [num('rows', 'Rows', 'Sıra', 5, 1, 20), num('tables', 'Tables per row', 'Sıradaki masa', 3, 1, 12), num('tilt', 'Tilt (deg)', 'Eğim (derece)', 26, 5, 45), num('pitch', 'Row spacing (m)', 'Sıra aralığı (m)', 7.5, 5, 14, 0.5), seed(1)],
  build(k, p) {
    const nr = p.n('rows'), nt = p.n('tables'), a = p.n('tilt'), P = p.n('pitch'), mw = 1.13, mh = 2.1, cols = 10, tw = cols * (mw + 0.02), th = 2 * mh + 0.03;
    k.solid = 'metal';
    for (let r = 0; r < nr; r++) for (let t = 0; t < nt; t++) {
      const x = (t - (nt - 1) / 2) * (tw + 0.6), z = (r - (nr - 1) / 2) * P, lo = 0.75, cy = lo + Math.sin(a * DEG) * th / 2;
      k.at(x, cy, z, () => {
        for (let i = 0; i < cols; i++) for (let j = 0; j < 2; j++) { const cx = -tw / 2 + (i + 0.5) * (mw + 0.02), y0 = -th / 2 + j * (mh + 0.03), d = k.r(-0.4, 0.4) * 0.01; k.use(k.s.solar, k.r(0.85, 1)).hit(null, () => k.quad([cx - mw / 2, y0, 0.02 + d], [cx + mw / 2, y0, 0.02 + d], [cx + mw / 2, y0 + mh, 0.02], [cx - mw / 2, y0 + mh, 0.02], { uv: [[0.004, 0.004], [0.996, 0.004], [0.996, 0.996], [0.004, 0.996]] })); }
        k.metal('#b4b8ba', 0.02).box(0, 0, -0.006, tw, th, 0.045, { skip: '+z' });
        k.detail(140, () => { k.metal('#9aa0a2', 0.1); for (const y of [-th * 0.36, -th * 0.12, th * 0.12, th * 0.36]) k.box(0, y, -0.07, tw, 0.05, 0.08, { skip: '-x+x+z' }); }, true);
      }, 0, a - 90);
      k.metal('#9aa0a2', 0.12);
      for (let i = 0; i < 4; i++) { const px = x - tw / 2 + (i + 0.5) * tw / 4, dz = Math.cos(a * DEG) * th * 0.3, dy = Math.sin(a * DEG) * th * 0.3; k.post(px, 0, z + dz, 0.1, cy - dy - 0.1, 0.06, { skip: '-y' }); k.post(px, 0, z - dz, 0.1, cy + dy - 0.1, 0.06, { skip: '-y' }); k.hit(null, () => k.beam([px, cy - dy - 0.12, z + dz * 1.4], [px, cy + dy - 0.05, z - dz * 1.4], 0.06, 0.09, { up: [0, 1, 0] })); }
    }
    k.at(((nt - 1) / 2) * (tw + 0.6) + tw / 2 + 2, 0, 0, () => { k.steel('#d3d5d1', 0.1).box(0, 0.95, 0, 0.8, 1.5, 1.6, { bevel: 0.03 }); k.box(0, 0.1, 0, 0.9, 0.2, 1.7); k.at(0.4, 0, 0, () => { k.decal('voltage', 0, 1.3, 0.3, 0.3); k.decal('vent', 0, 0.6, 1.2, 0.4); }, 90); });
  },
});

const floodmast = prefab({
  id: 'floodlight_mast', en: 'Floodlight mast', tr: 'Projektör direği', cat: 'light', tags: ['light', 'tower'],
  params: [num('height', 'Height (m)', 'Yükseklik (m)', 24, 8, 50), num('lamps', 'Lamps', 'Projektör sayısı', 8, 2, 18), select('head', 'Head', 'Başlık', 'panel', [['panel', 'One direction', 'Tek yön'], ['ring', 'All around', 'Çepeçevre']]), bool('lights', 'Lights', 'Işıklar', true), wear(0.15), seed(1)],
  tex: [...TEX.conc],
  build(k, p) {
    const H = p.n('height'), n = p.n('lamps'), on = p.b('lights'), w = p.n('wear'), r0 = 0.16 + H * 0.009;
    k.solid = 'concrete'; conc(k, 0.88).box(0, 0.15, 0, 1.5, 0.5, 1.5, { bevel: 0.04 }); k.solid = 'metal';
    k.metal('#a2a8aa', w).lathe([[r0, 0.4], [r0 * 0.4, H]], 12, { solidSeg: 8 }); k.lathe([[r0 + 0.22, 0.4], [r0 + 0.22, 0.46], [r0, 0.46]], 12, { crease: 5 });
    k.steel('#7c8482', w).box(0, 1.5, r0 + 0.02, 0.28, 0.8, 0.08, { bevel: 0.01 });
    k.detail(90, () => { k.at(0, 0, r0 + 0.065, () => k.decal('voltage', 0, 1.6, 0.2, 0.2)); k.metal('#a2a8aa', w); for (let y = 3; y < H - 1; y += 0.4) { const q = lerp(r0, r0 * 0.4, y / H); k.box((Math.round(y / 0.4) % 2 ? 1 : -1) * (q + 0.08), y, 0, 0.2, 0.02, 0.02); } });
    if (p.s('head') === 'ring') { k.metal('#a2a8aa', w).lathe([[0.9, H - 0.6], [0.98, H - 0.6], [0.98, H - 0.5], [0.9, H - 0.5], [0.9, H - 0.6]], 20, { crease: 5, solidSeg: 10 }); for (let i = 0; i < 4; i++) k.box(0, H - 0.55, 0, 0.06, 0.08, 1.9); k.at(0, 0, 0, () => k.box(0, H - 0.55, 0, 1.9, 0.08, 0.06)); for (let i = 0; i < n; i++) { const a = (i / n) * 360; k.at(0, 0, 0, () => flood(k, 0, H - 0.75, -1.05, 0, 40, on, 0.55, COOL, { light: i % Math.ceil(n / 4) === 0, power: Math.max(1, n / 4) * 44, range: H * 3.5, angle: 98 }), a); } }
    else { const c = Math.ceil(Math.sqrt(n * 2)), rows = Math.ceil(n / c), bw = c * 0.72; for (let j = 0; j < rows; j++) { k.metal('#a2a8aa', w).box(0, H - 0.2 - j * 0.78, 0, bw, 0.09, 0.09); for (let i = 0; i < c && j * c + i < n; i++) flood(k, -bw / 2 + (i + 0.5) * 0.72, H + 0.02 - j * 0.78, -0.16, 0, 34, on, 0.55, COOL, { light: i === Math.floor(c / 2) && j === 0, power: n * 40, range: H * 4.5, angle: 98, realtime: true }); } k.metal('#a2a8aa', w); for (const s of [-1, 1]) k.box(s * bw * 0.36, H - 0.2 - (rows - 1) * 0.39, 0.03, 0.07, rows * 0.78, 0.07); }
  },
});

export const towers = [silo, tank, cooling, chimney, water, mast, pylonDef, turbine, solar, floodmast];
