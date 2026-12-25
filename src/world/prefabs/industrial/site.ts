// Construction site and yard clutter: hoarding, fence, drums, stacks, pipes, piles, barriers, skip.
import type { ModelId } from '../../../core/types';
import { field } from './atlas';
import { clamp, DEG, type P2, type P3 } from './kit';
import { bool, color, num, prefab, seed, select, wear } from './define';
import { conc, corr, flood, footing, graffiti, osb, plank, ply, rebar, redBrick, rubble, sheets, sign, streaks, TEX, COOL, grit, pine } from './parts';
import { pallet, cartons } from './machines';

const hoarding = prefab({
  id: 'hoarding', en: 'Site hoarding', tr: 'Şantiye perdesi', cat: 'industrial', tags: ['construction', 'fence'],
  params: [num('panels', 'Panels (2.4 m)', 'Panel (2,4 m)', 6, 1, 40), num('height', 'Height (m)', 'Yükseklik (m)', 2.4, 1.6, 4, 0.1), select('type', 'Type', 'Tip', 'sheet', [['sheet', 'Steel sheet', 'Sac'], ['ply', 'Plywood', 'Kontrplak'], ['osb', 'OSB board', 'OSB levha'], ['painted', 'Painted board', 'Boyalı levha']]), color('color', 'Paint', 'Boya', '#2f6f8f'), num('missing', 'Missing panels', 'Eksik panel', 0, 0, 0.8, 0.1), num('graffiti', 'Graffiti', 'Grafiti', 0.4, 0, 1, 0.1), wear(0.3), seed(1)],
  tex: (p) => [...TEX.conc, ...TEX.plank, ...(p.s('type') === 'sheet' ? TEX.corr : p.s('type') === 'osb' ? TEX.osb : TEX.ply)],
  build(k, p) {
    const n = p.n('panels'), H = p.n('height'), t = p.s('type'), w = p.n('wear'), B = 2.4, L = n * B, X = (i: number) => i * B - L / 2;
    for (let i = 0; i <= n; i++) k.at(X(i), 0, 0, () => {
      k.hit('wood', () => { plank(k, k.r(0.75, 0.95)); k.box(0, H / 2, -0.08, 0.09, H, 0.09); k.beam([0, H * 0.72, -0.12], [0, 0.12, -1.05], 0.07, 0.07); k.box(0, 0.06, -0.58, 0.09, 0.09, 1.1); });
      k.hit('concrete', () => conc(k, k.r(0.75, 0.9)).box(k.r(-0.05, 0.05), 0.24, -0.95, 0.6, 0.3, 0.42, { bevel: 0.025 }));
    }, 0, k.r(-1.2, 1.2), k.r(-0.7, 0.7));
    for (let i = 0; i < n; i++) {
      if (k.chance(p.n('missing'))) { if (H >= 1.5) k.opening(X(i) + B / 2, H / 2, 0, B - 0.3, H - 0.1); continue; }
      k.at(X(i) + B / 2, 0, 0, () => {
        k.hit('wood', () => { plank(k, 0.8); for (const y of [0.35, H - 0.35]) k.box(0, y, -0.055, B, 0.09, 0.045); });
        if (t === 'sheet') sheets(k, -B / 2, 0.06, B, H - 0.08, { sw: 1.2, sh: 9, loose: 0.08, z: -0.005, surface: (q) => corr(q, q.r(0.86, 1)) });
        else for (const s of [-0.6, 0.6]) { if (t === 'painted') k.matte(p.s('color'), 0.25); else (t === 'osb' ? osb : ply)(k, k.r(0.82, 1)); k.hit('wood', () => k.box(s + k.r(-0.01, 0.01), H / 2 + k.r(-0.01, 0.02), -0.012 + k.r(0, 0.006), 1.19, H - 0.06, 0.02)); }
        k.detail(40, () => { k.steel('#5b5d5e', 0.5); if (t !== 'sheet') for (const x of [-1.1, -0.1, 0.1, 1.1]) for (const y of [0.35, H - 0.35]) k.cyl([x, y, 0], [x, y, 0.006], 0.012, 0.012, 6, { capB: true }); });
      }, k.r(-0.5, 0.5), k.r(-0.6, 0.6));
    }
    k.at(0, 0, 0.012, () => { streaks(k, -L / 2, L / 2, H, 1.3, { rust: t === 'sheet', density: 0.25 + w * 0.5, z: 0.012 }); footing(k, -L / 2, L / 2, 0, 0.5, { z: 0.012, moss: 0.3 }); for (let i = 0; i < n; i++) if (k.chance(p.n('graffiti') * 0.6)) graffiti(k, X(i) + B / 2, Math.min(H * 0.5, 1.3), k.chance(0.4) ? Math.min(3.4, H * 1.7) : 1.3, { z: 0.014 }); for (let i = 1; i < n; i += 4) sign(k, k.pick(['helmet', 'noentry', 'danger']), X(i) + B / 2, H * 0.68, 0.5, 0.02); });
  },
});

const fence = prefab({
  id: 'chainlink_fence', en: 'Chain-link fence', tr: 'Tel örgü çit', cat: 'industrial', tags: ['fence', 'gap'],
  params: [num('panels', 'Bays (3 m)', 'Aks (3 m)', 6, 1, 40), num('height', 'Height (m)', 'Yükseklik (m)', 2.4, 1.2, 4, 0.1), bool('barbed', 'Barbed wire', 'Dikenli tel', true), num('holes', 'Holes', 'Delik', 0.15, 0, 1, 0.05), wear(0.35), seed(1)],
  tex: [...TEX.conc],
  build(k, p) {
    const n = p.n('panels'), H = p.n('height'), w = p.n('wear'), B = 3, L = n * B, X = (i: number) => i * B - L / 2;
    for (let i = 0; i <= n; i++) k.at(X(i), 0, 0, () => {
      k.hit('concrete', () => conc(k, 0.85).box(0, 0.02, 0, 0.34, 0.12, 0.34, { bevel: 0.02 }));
      k.hit('metal', () => { k.metal('#969da0', w).cyl([0, 0, 0], [0, H + 0.05, 0], 0.032, 0.032, 8, { capB: true }); if (p.b('barbed')) k.beam([0, H, 0], [0, H + 0.42, 0.32], 0.03, 0.03); if (i % 5 === 0 || i === n) k.cyl([0, H * 0.7, 0], [0, 0, -H * 0.5], 0.024, 0.024, 6); });
    }, 0, k.r(-1.2, 1.2), k.r(-0.8, 0.8));
    k.hit('metal', () => { k.metal('#969da0', w); k.cyl([X(0), H, 0], [X(n), H, 0], 0.02, 0.02, 6); });
    k.hit(null, () => { k.metal('#8a9194', w); for (const y of [0.1, H * 0.52]) k.cyl([X(0), y, 0.01], [X(n), y, 0.01], 0.003, 0.003, 3); if (p.b('barbed')) for (let q = 0; q < 3; q++) { const f = (q + 0.7) / 3.1, y = H + 0.42 * f, z = 0.32 * f; k.tube(Array.from({ length: n * 2 + 1 }, (_, i): P3 => [X(0) + i * B / 2, y - (i % 2) * 0.02, z]), 0.004, 3); k.detail(28, () => { for (let x = X(0) + 0.1; x < X(n); x += 0.22) { k.beam([x - 0.02, y - 0.025, z - 0.02], [x + 0.02, y + 0.025, z + 0.02], 0.005); k.beam([x + 0.02, y - 0.025, z - 0.02], [x - 0.02, y + 0.025, z + 0.02], 0.005); } }); } });
    for (let i = 0; i < n; i++) {
      const cut = k.chance(p.n('holes'));
      k.use(k.s.mesh, k.r(0.75, 0.95)).hit(null, () => {
        if (!cut) { const a = k.r(-0.05, 0.05); k.grid(4, 2, (u, v) => [X(i) + u * B, 0.03 + v * (H - 0.03), 0.034 + a * Math.sin(u * Math.PI) * Math.sin(v * Math.PI)], { uv: (u, v) => [u * B, v * (H - 0.03)] }); return; }
        // A cut mesh curls back on one side and leaves room for a quad
        const x0 = X(i), y1 = Math.min(1.75, H - 0.35), a = x0 + 0.55, b = x0 + B - 0.65;
        const q = (xa: number, ya: number, xb: number, yb: number) => k.quad([xa, ya, 0.034], [xb, ya, 0.034], [xb, yb, 0.034], [xa, yb, 0.034], { uv: [[xa, ya], [xb, ya], [xb, yb], [xa, yb]] });
        q(x0, 0.03, a, H); q(b, 0.03, x0 + B, H); q(a, y1, b, H); k.grid(4, 3, (u, v) => [a - u * 0.75 * Math.cos(u * 1.6), 0.03 + v * (y1 - 0.2 * u), 0.05 + Math.sin(u * 1.8) * 0.55], { uv: (u, v) => [a + u, v * y1] });
      });
      if (!cut) k.cbox(X(i) + B / 2, H / 2, 0.034, B, H, 0.03, 'metal'); else if (H >= 1.6) k.opening(X(i) + B / 2 - 0.05, Math.min(1.75, H - 0.35) / 2, 0, B - 1.2, Math.max(0.85, Math.min(1.75, H - 0.35)));
    }
    k.at(X(Math.floor(n / 2)) + B / 2, 0, 0.05, () => sign(k, 'danger', 0, H * 0.6, 0.5));
  },
});

const drum = prefab({
  id: 'cable_drum', en: 'Cable drum', tr: 'Kablo makarası', cat: 'prop', tags: ['construction', 'yard'],
  params: [num('radius', 'Radius (m)', 'Yarıçap (m)', 1, 0.4, 2, 0.05), num('count', 'Count', 'Adet', 1, 1, 6), bool('lying', 'Lying flat', 'Yatık', false), bool('cable', 'Cable', 'Kablo', true), color('color', 'Cable colour', 'Kablo rengi', '#1b1c1f'), seed(1)],
  tex: [...TEX.pine],
  build(k, p) {
    const R = p.n('radius'), n = p.n('count'), W = R * 1.05, lying = p.b('lying');
    const one = () => {
      // Flanges are boards nailed crosswise, so each side shows straight planks cut round
      for (const s of [-1, 1]) k.at(0, s * W / 2, 0, () => { const m = Math.round(R * 2 / 0.17), bw = R * 2 / m; k.hit(null, () => { for (let i = 0; i < m; i++) { const x0 = -R + i * bw, x1 = x0 + bw - 0.006, c = (x: number) => Math.sqrt(Math.max(0.0004, R * R - x * x)); plank(k, k.r(0.75, 1)); k.at(0, 0, 0, () => k.poly([[x0, -c(x0)], [x1, -c(x1)], [x1, c(x1)], [x0, c(x0)]], [], 0.05, { align: false }), 0, 90); } }); k.at(0, s * 0.045, 0, () => { plank(k, 0.8); for (let i = -1; i <= 1; i++) k.box(0, 0, i * R * 0.5, R * 1.6, 0.035, 0.16); }); k.steel('#5a5552', 0.7).cyl([0, -0.05 + s * 0.02, 0], [0, 0.05 + s * 0.02, 0], R * 0.14, R * 0.14, 12, { caps: true }); k.detail(30, () => { for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; k.cyl([Math.cos(a) * R * 0.45, s * 0.02, Math.sin(a) * R * 0.45], [Math.cos(a) * R * 0.45, s * 0.075, Math.sin(a) * R * 0.45], 0.03, 0.03, 6, { caps: true }); } }); k.ccyl([0, -0.03, 0], [0, 0.03, 0], R, R, 14, 'wood'); });
      if (p.b('cable')) { const rows = Math.max(6, Math.round(W / 0.075)), pr: P2[] = []; for (let i = 0; i <= rows * 2; i++) pr.push([R * 0.78 - (i % 2 ? 0 : 0.022), -W / 2 + 0.03 + (i / (rows * 2)) * (W - 0.06)]); k.matte(p.s('color'), 0.15).hit('rubber', () => k.lathe(pr, 26, { crease: 60, solidSeg: 10 })); }
      else k.hit('wood', () => pine(k, 0.9).cyl([0, -W / 2, 0], [0, W / 2, 0], R * 0.42, R * 0.42, 14));
    };
    for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * (lying ? R * 2.15 : W + 0.35); if (lying) k.at(x, W / 2 + 0.025, k.r(-0.2, 0.2), one, k.r(0, 360)); else k.at(x, R, k.r(-0.15, 0.15), () => k.at(0, 0, 0, one, 0, 0, -90), k.r(-6, 6), k.r(0, 0)); }
  },
});

const beams = prefab({
  id: 'ibeam_stack', en: 'Stack of steel beams', tr: 'Çelik kiriş istifi', cat: 'prop', tags: ['construction', 'steel'],
  params: [num('length', 'Length (m)', 'Boy (m)', 8, 3, 14, 0.5), num('cols', 'Per layer', 'Sıradaki adet', 5, 1, 12), num('layers', 'Layers', 'Kat', 3, 1, 6), num('size', 'Section (m)', 'Kesit (m)', 0.3, 0.14, 0.7, 0.02), wear(0.65), seed(1)],
  tex: [...TEX.plank],
  build(k, p) {
    const L = p.n('length'), n = p.n('cols'), m = p.n('layers'), h = p.n('size'), bw = h * 0.62, w = p.n('wear'), W = n * (bw + 0.03);
    for (let l = 0; l < m; l++) {
      const y = l * (h + 0.09);
      k.hit('wood', () => { for (const x of [-0.36, 0, 0.36]) plank(k, k.r(0.7, 0.9)).box(x * L, y + 0.045, 0, 0.1, 0.09, W + 0.2); });
      k.hit('metal', () => { const c = l === m - 1 && m > 1 ? Math.max(1, n - k.i(0, 2)) : n; for (let i = 0; i < c; i++) { const z = (i - (n - 1) / 2) * (bw + 0.03) + k.r(-0.006, 0.006), dx = k.r(-0.25, 0.25), len = L * k.r(0.94, 1); k.steel('#7b4636', clamp(w * k.r(0.7, 1.3), 0, 1)).ibeam([-len / 2 + dx, y + 0.09 + h / 2, z], [len / 2 + dx, y + 0.09 + h / 2, z], h, bw); } });
    }
    k.detail(60, () => { for (let i = 0; i < 3; i++) k.at(k.r(-0.3, 0.3) * L, (h + 0.09) * k.i(0, m - 1) + 0.09 + h / 2, W / 2 - bw * 0.42, () => k.decal(k.pick(['n1', 'n4', 'n6', 'code0', 'code2']), 0, 0, h * 0.7, h * 0.4, { tint: '#e8e4d6', z: 0.0 })); });
  },
});

const pipes = prefab({
  id: 'pipe_stack', en: 'Stack of pipes', tr: 'Boru istifi', cat: 'prop', tags: ['construction', 'gap'],
  params: [select('type', 'Type', 'Tip', 'concrete', [['concrete', 'Concrete rings', 'Beton büz'], ['steel', 'Steel', 'Çelik'], ['plastic', 'Plastic', 'Plastik']]), num('radius', 'Inner radius (m)', 'İç yarıçap (m)', 0.9, 0.05, 1.8, 0.05), num('length', 'Length (m)', 'Boy (m)', 2.5, 1, 14, 0.5), num('cols', 'Bottom row', 'Alt sıra', 3, 1, 10), num('layers', 'Layers', 'Kat', 2, 1, 5), wear(0.4), seed(1)],
  tex: [...TEX.conc, ...TEX.plank],
  build(k, p) {
    const r = p.n('radius'), kind = p.s('type'), t = kind === 'concrete' ? 0.06 + r * 0.1 : 0.008 + r * 0.02, R = r + t, L = p.n('length'), n = p.n('cols'), m = Math.min(p.n('layers'), n), bell = kind === 'concrete' ? 0.05 : 0, S = (R + bell) * 2 + 0.01, w = p.n('wear'), seg = r > 0.5 ? 32 : r > 0.2 ? 18 : 10;
    const css = kind === 'steel' ? '#6f7577' : k.pick(['#c25a1e', '#2a2c2e', '#2f6c94']);
    const skin = (s: number) => (kind === 'concrete' ? conc(k, s) : kind === 'steel' ? k.steel(css, clamp(w * s, 0, 1)) : k.matte(css, 0.15));
    k.solid = kind === 'concrete' ? 'concrete' : kind === 'steel' ? 'metal' : 'plastic';
    for (let l = 0; l < m; l++) for (let i = 0; i < n - l; i++) k.at((i - (n - l - 1) / 2) * S, R + bell + l * S * 0.866, k.r(-0.12, 0.12) * Math.min(1, L * 0.2), () => {
      const s = k.r(0.82, 1);
      k.at(0, 0, 0, () => {
        if (kind === 'concrete') { const b = 0.14 + r * 0.06; skin(s); k.lathe([[R, -L / 2], [R, L / 2 - b - 0.09], [R + bell, L / 2 - b], [R + bell, L / 2]], seg, { crease: 35, solidSeg: 14 }); skin(s * 0.82); k.lathe([[r, -L / 2], [r, L / 2 - 0.1], [r + 0.05, L / 2 - 0.1], [r + 0.05, L / 2]], seg, { inside: true, crease: 20, solidSeg: 14 }); skin(s * 0.95); k.hit(null, () => { k.lathe([[R + bell, L / 2], [r + 0.05, L / 2]], seg); k.lathe([[r, -L / 2], [R, -L / 2]], seg); }); }
        else { skin(s); k.lathe([[R, -L / 2], [R, L / 2]], seg, { solidSeg: 10 }); if (kind === 'steel') k.steel('#4d4540', clamp(w + 0.25, 0, 1)); k.lathe([[r, -L / 2], [r, L / 2]], seg, { inside: true, solidSeg: r > 0.3 ? 10 : 4 }); skin(s); k.hit(null, () => { k.lathe([[R, L / 2], [r, L / 2]], seg); k.lathe([[r, -L / 2], [R, -L / 2]], seg); }); }
      }, 0, 90);
      if (r >= 0.62) k.opening(0, 0, 0, r * 1.95, r * 1.95);
      if (kind === 'concrete') k.detail(80, () => { k.at(0, 0, 0, () => k.wrap('streak0', () => R, Math.PI * 1.5, L * 0.3, R, L * 0.5, { alpha: 0.4 }), 0, 90); k.at(0, 0, 0, () => k.wrap('grime', () => R, Math.PI / 2, L * 0.4, R * 1.6, L * 0.7, { alpha: 0.7 }), 0, 90); });
    }, k.r(-0.8, 0.8));
    // Wedges
    k.hit('wood', () => { for (const s of [-1, 1]) for (const z of [-0.3, 0.3]) k.at(s * ((n - 1) / 2 * S + R * 0.62), 0, z * L, () => plank(k, 0.8).poly([[-R * 0.3, 0], [R * 0.5, 0], [R * 0.5, R * 0.34]], [], 0.12), s < 0 ? 180 : 0); });
  },
});

const pile = prefab({
  id: 'material_pile', en: 'Material pile', tr: 'Malzeme yığını', cat: 'prop', tags: ['quarry', 'construction'],
  params: [select('type', 'Material', 'Malzeme', 'gravel', [['gravel', 'Gravel', 'Çakıl'], ['sand', 'Sand', 'Kum'], ['earth', 'Earth', 'Toprak'], ['coal', 'Coal', 'Kömür']]), num('radius', 'Radius (m)', 'Yarıçap (m)', 4, 0.8, 25, 0.1), num('height', 'Height (m)', 'Yükseklik (m)', 2.4, 0.3, 14, 0.1), num('stretch', 'Stretch', 'Uzama', 1.3, 1, 4, 0.1), seed(1)],
  tex: (p) => [p.s('type') === 'sand' ? 'sand_01' : p.s('type') === 'earth' ? 'dirt_floor' : 'gravel_floor'],
  build(k, p) {
    const R = p.n('radius'), H = Math.min(p.n('height'), R * 0.85), st = p.n('stretch'), t = p.s('type'), id = t === 'sand' ? 'sand_01' : t === 'earth' ? 'dirt_floor' : 'gravel_floor';
    const tone = (m: number): P3 => (t === 'coal' ? [0.10 * m, 0.13 * m, 0.2 * m] : t === 'gravel' ? [0.44 * m, 0.62 * m, m] : t === 'sand' ? [m, 0.84 * m, 0.77 * m] : [m, m, m]);
    // Several tipped loads next to each other; the first one reaches the full height
    const n = 1 + Math.round((st - 1) * 2.4) + (R > 2 ? 1 : 0), loads = Array.from({ length: n }, (_, i) => { const q = i === 0 ? 1 : k.r(0.62, 0.9); return { x: n > 1 ? (st - q) * R * ((i / (n - 1)) * 2 - 1) : 0, z: i === 0 ? 0 : k.r(-1, 1) * R * (1 - q) * 0.9, r: R * q, h: H * q }; });
    const nz = field(Math.floor(k.r(1, 9999)), 32), wave = (x: number, z: number, w: number): number => nz(x / w / 32, z / w / 32) * 2 - 1;
    const soft = Math.min(1, R * 0.25), rough = (x: number, z: number): number => soft * (0.11 * wave(x, z, 1.7) + 0.055 * wave(x + 5, z, 0.62) + 0.03 * wave(x, z + 9, 0.3));
    const heap = (x: number, z: number): number => {
      let sum = 0;
      for (const l of loads) { const dx = x - l.x, dz = z - l.z, a = Math.atan2(dz, dx), q = Math.hypot(dx, dz) / l.r * (1 + 0.05 * Math.sin(a * 3 + l.r * 40) + 0.035 * Math.sin(a * 7 + l.r * 90)); if (q < 1) sum += (l.h * heapProfile(q)) ** 5; }
      return sum ** 0.2;
    };
    const rim = (a: number): number => { const c = Math.cos(a), s = Math.sin(a), far = R * st * 1.25; let r = far; while (r > R * 0.2 && heap(c * r, s * r) <= 0) r -= R * 0.03; return r + R * 0.03; };
    k.clean = true;
    const skin = (nu: number, nv: number): void => {
      // The skin reaches a little further than the heap and dips below the ground there, so the outline is the real foot line
      const raw = Array.from({ length: nu }, (_, i) => rim(-i / nu * Math.PI * 2)), edge = Array.from({ length: nu + 1 }, (_, i) => { let m = 0; for (let d = -2; d <= 2; d++) m += raw[(i + d + nu) % nu] * (d === 0 ? 0.36 : Math.abs(d) === 1 ? 0.22 : 0.1); return Math.max(m, raw[i % nu]) * 1.03; });
      const at = (u: number, v: number): P2 => { const a = -u * Math.PI * 2, r = edge[Math.round(u * nu)] * Math.max(0.003, 1 - v ** 0.92); return [Math.cos(a) * r, Math.sin(a) * r]; };
      k.tex(id, { variation: 0.5 }, tone(1)).grid(nu, nv, (u, v) => { const [x, z] = at(u, v), h = heap(x, z); return [x, v === 0 || h <= 0 ? -0.06 : h - 0.02 + rough(x, z) * clamp(h / 0.35, 0, 1), z]; }, {
        uv: (u, v) => at(u, v),
        // Damp and fine at the foot, sorted by size: pale streaks where the last load ran down
        shade: (u, v) => { const [x, z] = at(u, v); return clamp(0.8 + 0.24 * Math.min(1, heap(x, z) / (H * 0.4)) + 0.13 * wave(x, z, 0.9) + 0.1 * wave(Math.atan2(z, x) * 9, 3, 1), 0.6, 1.2); },
      });
    };
    const big = R > 6;
    k.hit(null, () => { k.near(55); skin(big ? 120 : 88, big ? 40 : 28); k.far(55); skin(big ? 60 : 40, big ? 16 : 10); k.all(); });
    k.hit(t === 'sand' ? 'sand' : t === 'earth' ? 'dirt' : 'rock', () => { const nu = 28, nv = 8, pts: P3[] = [], tri: number[] = []; for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) { const a = (i / nu) * Math.PI * 2, r = rim(a) * Math.max(0.003, 1 - j / nv), x = Math.cos(a) * r, z = Math.sin(a) * r; pts.push([x, j ? heap(x, z) : -0.05, z]); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * nu + i, b = j * nu + (i + 1) % nu; tri.push(a, b + nu, b, a, a + nu, b + nu); } k.collide(pts, tri); });
    // The coarse pieces roll to the foot and a little beyond
    k.hit(null, () => k.detail(45, () => { for (let i = 0; i < (90 + R * 22) * (t === 'sand' ? 0.35 : 1); i++) { const a = k.r(0, 6.283), e = rim(a), q = 0.96 + (k.rnd() ** 2) * (k.chance(0.5) ? 0.22 : -0.5), r = e * q, s = k.r(0.025, 0.075) * (1 + R * 0.05) * (t === 'sand' ? 0.8 : 1), x = Math.cos(a) * r, z = Math.sin(a) * r; k.tex(id, { variation: 0.5 }, tone(k.r(0.7, 1.05))).chunk(x, heap(x, z) + s * 0.12, z, s, s * 0.65, s * 0.85, 0.45); } }));
    k.clean = false;
  },
});
/** Height profile of a tipped heap: straight flank at the angle of repose, round top, thin run-out at the foot. */
function heapProfile(q: number): number { const s = 1 - q; return clamp(s < 0.12 ? s * s * 3.2 : s * 1.02 - 0.076, 0, 1) * (1 - 0.13 * Math.max(0, s - 0.72) / 0.28); }

const jersey = prefab({
  id: 'jersey_barrier', en: 'Concrete barrier', tr: 'Beton bariyer', cat: 'prop', tags: ['road', 'construction'],
  params: [num('count', 'Count', 'Adet', 4, 1, 40), select('type', 'Type', 'Tip', 'concrete', [['concrete', 'Concrete', 'Beton'], ['striped', 'Concrete, striped', 'Beton, şeritli'], ['plastic', 'Plastic, red and white', 'Plastik, kırmızı beyaz']]), num('bend', 'Bend per piece (deg)', 'Parça başına dönüş (derece)', 0, -20, 20), num('graffiti', 'Graffiti', 'Grafiti', 0.2, 0, 1, 0.1), seed(1)],
  tex: [...TEX.conc],
  build(k, p) {
    const n = p.n('count'), t = p.s('type'), L = 2, prof: P2[] = [[-0.3, 0], [0.3, 0], [0.3, 0.08], [0.17, 0.33], [0.08, 0.84], [-0.08, 0.84], [-0.17, 0.33], [-0.3, 0.08]];
    const place: { x: number; z: number; a: number }[] = []; let x = 0, z = 0, a = 0;
    for (let i = 0; i < n; i++) { const c = Math.cos(a * DEG), s = Math.sin(a * DEG); place.push({ x: x + c * L / 2, z: z - s * L / 2, a }); x += c * (L + 0.02); z -= s * (L + 0.02); a += p.n('bend'); }
    const cx = place.reduce((q, e) => q + e.x, 0) / n, cz = place.reduce((q, e) => q + e.z, 0) / n;
    place.forEach((e, i) => k.at(e.x - cx, 0, e.z - cz, () => {
      if (t === 'plastic') k.matte(i % 2 ? '#d9d6cc' : '#b8352a', 0.2).hit('plastic', () => k.profile([-L / 2, 0, 0], [L / 2, 0, 0], prof));
      else k.hit('concrete', () => conc(k, k.r(0.78, 1)).profile([-L / 2 + 0.01, 0, 0], [L / 2 - 0.01, 0, 0], prof));
      k.detail(50, () => { if (t !== 'plastic') { k.matte('#171614').box(0, 0.035, 0.301, 0.4, 0.07, 0.004); k.box(0, 0.035, -0.301, 0.4, 0.07, 0.004); k.steel('#5c5550', 0.8); for (const s of [-0.55, 0.55]) k.tube([[s - 0.08, 0.83, 0], [s - 0.06, 0.9, 0], [s + 0.06, 0.9, 0], [s + 0.08, 0.83, 0]], 0.009, 4); } });
      for (const s of [1, -1]) k.at(0, 0, 0, () => {
        const face = (f: () => void) => k.at(0, 0.585, 0.125, f, 0, -10);
        if (t === 'striped') k.detail(140, () => face(() => { for (let q = 0; q < 2; q++) k.decal('hazard', -0.5 + q, 0.05, 0.98, 0.32, { z: 0.004 }); }));
        if (t !== 'plastic') { face(() => { if (k.chance(0.8)) streaks(k, -1, 1, 0.25, 0.5, { z: 0.002, density: 0.8 }); if (k.chance(p.n('graffiti') * 0.7)) k.detail(120, () => k.decal(k.pick(['tag0', 'tag1', 'tag3', 'tag4']), k.r(-0.4, 0.4), 0, 0.5, 0.5, { z: 0.008 })); }); k.detail(100, () => k.at(0, 0.205, 0.235, () => k.decal('grime', 0, 0, L, 0.28, { z: 0.003, alpha: 0.9 }), 0, -27.5)); }
      }, s > 0 ? 0 : 180);
    }, e.a + k.r(-0.6, 0.6)));
  },
});

const heap = prefab({
  id: 'rubble_pile', en: 'Rubble', tr: 'Moloz yığını', cat: 'prop', tags: ['ruin'],
  params: [num('radius', 'Radius (m)', 'Yarıçap (m)', 2.6, 0.6, 9, 0.1), num('height', 'Height (m)', 'Yükseklik (m)', 1, 0.2, 4, 0.1), num('slabs', 'Broken slabs', 'Kırık döşeme', 3, 0, 12), bool('bricks', 'Bricks', 'Tuğla', true), seed(1)],
  tex: [...TEX.conc, ...TEX.gravel, ...TEX.red],
  build(k, p) {
    const R = p.n('radius'), H = p.n('height'); k.solid = 'concrete';
    rubble(k, 0, 0, 0, R, H, { bricks: p.b('bricks'), n: Math.round(20 + R * R * 6) });
    for (let i = 0; i < p.n('slabs'); i++) { const a = k.r(0, 360), d = R * k.r(0.25, 0.8), sx = k.r(0.9, 2.2), sz = k.r(0.7, 1.6); k.at(Math.cos(a * DEG) * d, H * k.r(0.25, 0.6) + 0.1, Math.sin(a * DEG) * d, () => { conc(k, k.r(0.8, 0.98)); const e = Array.from({ length: 8 }, (_, q): P2 => { const g = (q + k.r(-0.25, 0.25)) / 8 * 6.283; return [Math.cos(g) * sx * k.r(0.6, 0.75), Math.sin(g) * sz * k.r(0.6, 0.75)]; }); k.poly(e, [], 0.18); rebar(k, [sx * 0.55, 0, 0], [1, 0, 0], 0.7, 4, [0, sz * 0.8, 0], 0.5); }, k.r(0, 360), -90 + k.r(-38, 38), k.r(-25, 25)); }
  },
});

const skip = prefab({
  id: 'skip', en: 'Skip container', tr: 'Moloz konteyneri', cat: 'prop', tags: ['construction'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 3.6, 2, 6.5, 0.1), num('height', 'Height (m)', 'Yükseklik (m)', 1.4, 0.8, 2.6, 0.1), bool('full', 'Full', 'Dolu', true), color('color', 'Colour', 'Renk', '#c08a1f'), wear(0.45), seed(1)],
  tex: [...TEX.gravel, ...TEX.conc, ...TEX.red, ...TEX.plank],
  build(k, p) {
    const L = p.n('length'), H = p.n('height'), W = 1.75, css = p.s('color'), w = p.n('wear'), b = L * 0.29, prof: P2[] = [[-b, 0.1], [b, 0.1], [L / 2, H], [-L / 2, H]];
    k.solid = 'metal'; k.steel(css, w);
    for (const s of [-1, 1]) k.at(0, 0, s * W / 2, () => k.poly(prof, [], 0.03));
    for (const s of [-1, 1]) k.quad([s * b, 0.1, -s * W / 2], [s * b, 0.1, s * W / 2], [s * L / 2, H, s * W / 2], [s * L / 2, H, -s * W / 2], { back: true }); k.box(0, 0.09, 0, b * 2, 0.04, W);
    k.steel(css, w + 0.08); for (const s of [-1, 1]) { k.box(0, H, s * W / 2, L, 0.08, 0.08, { bevel: 0.01 }); k.box(s * L / 2, H, 0, 0.08, 0.08, W, { bevel: 0.01 }); for (const x of [-0.6, 0, 0.6]) k.at(0, 0, s * (W / 2 + 0.03), () => k.box(x * b * 1.5, H * 0.54, 0, 0.07, H * 0.84, 0.05)); for (const x of [-1, 1]) k.cyl([x * L * 0.36, H * 0.68, s * W / 2], [x * L * 0.36, H * 0.68, s * (W / 2 + 0.14)], 0.05, 0.05, 10, { caps: true }); k.box(0, 0.04, s * W * 0.32, b * 2, 0.08, 0.1); }
    k.detail(90, () => { for (const s of [1, -1]) k.at(0, 0, s * (W / 2 + 0.016), () => { streaks(k, -L * 0.45, L * 0.45, H - 0.05, H * 0.6, { rust: true, density: 0.6 }); k.decal('hazard', -L * 0.33, H * 0.84, 0.6, 0.13); k.decal('hazard', L * 0.33, H * 0.84, 0.6, 0.13); }, s > 0 ? 0 : 180); });
    if (p.b('full')) k.at(0, H * 0.7, 0, () => { k.hit('dirt', () => grit(k, 0.8).grid(16, 8, (u, v) => [(u - 0.5) * L * 0.86, 0.1 + Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.45 + Math.sin(u * 17 + v * 11) * 0.04, (0.5 - v) * (W - 0.04)])); k.hit(null, () => { for (let i = 0; i < 26; i++) { const x = k.r(-0.4, 0.4) * L, z = k.r(-0.42, 0.42) * W, y = 0.1 + Math.cos(x / L * Math.PI) * Math.cos(z / W * Math.PI) * 0.45, s = k.r(0.12, 0.42); if (i % 3 === 0) redBrick(k, 0.85); else conc(k, 0.9); k.chunk(x, y + s * 0.1, z, s, s * 0.5, s * 0.7, 0.35); } plank(k, 0.85); for (let i = 0; i < 4; i++) k.at(k.r(-0.3, 0.3) * L, 0.55, k.r(-0.3, 0.3), () => k.box(0, 0, 0, k.r(1, 2.2), 0.03, 0.12), k.r(0, 360), k.r(-20, 20), k.r(-25, 25)); }); });
  },
});

const pallets = prefab({
  id: 'pallet_stack', en: 'Pallets', tr: 'Paletler', cat: 'prop', tags: ['warehouse', 'yard'],
  params: [select('type', 'Load', 'Yük', 'empty', [['empty', 'Empty pallets', 'Boş palet'], ['boxes', 'Cartons', 'Koli'], ['bricks', 'Bricks', 'Tuğla'], ['bags', 'Cement bags', 'Çimento torbası']]), num('count', 'Stacks', 'İstif', 2, 1, 8), num('layers', 'Height (layers)', 'Yükseklik (kat)', 7, 1, 14), seed(1)],
  tex: [...TEX.pine, ...TEX.red],
  build(k, p) {
    const n = p.n('count'), m = p.n('layers'), t = p.s('type');
    for (let i = 0; i < n; i++) k.at((i - (n - 1) / 2) * 1.45, 0, k.r(-0.12, 0.12), () => {
      if (t === 'empty') { const c = Math.max(1, m - k.i(0, Math.min(3, m - 1))); for (let q = 0; q < c; q++) k.at(k.r(-0.03, 0.03), q * 0.144, k.r(-0.03, 0.03), () => pallet(k), k.r(-2.5, 2.5)); return; }
      pallet(k);
      if (t === 'boxes') cartons(k, 0.144, 1.14, 0.78, clamp(Math.round(m * 0.6), 1, 6), { wrap: true });
      else if (t === 'bricks') { const h = clamp(m, 1, 12) * 0.075; k.hit('brick', () => k.tex('red_brick', { variation: 0.4 }, k.r(0.7, 0.85)).box(0, 0.144 + h / 2, 0, 1.0, h, 0.74, { align: true })); k.hit(null, () => { k.matte('#16181a'); for (const x of [-0.3, 0.3]) { k.box(x, 0.146 + h, 0, 0.018, 0.004, 0.75); for (const z of [-1, 1]) k.box(x, 0.144 + h / 2, z * 0.372, 0.018, h, 0.004); } }); }
      else { const c = clamp(m, 1, 10); k.hit('sand', () => { for (let l = 0; l < c; l++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) k.at((a - 0.5) * 0.56, 0.144 + (l + 0.5) * 0.115, (b - 0.5) * 0.39, () => { k.matte(k.pick(['#b7b0a0', '#aaa598', '#c1bbab']), 0.3); k.box(0, 0, 0, 0.55, 0.12, 0.38, { bevel: 0.05 }); k.detail(30, () => { for (const s of [1, -1]) k.at(0, 0, 0, () => k.decal('logo3', 0, 0, 0.32, 0.05, { z: 0.192, tint: '#8c2f22' }), s > 0 ? 0 : 180); }); }, k.r(-1.5, 1.5), 0, 0); }); }
    }, k.r(-4, 4));
  },
});

const clutter = prefab({
  id: 'yard_clutter', en: 'Yard clutter', tr: 'Saha döküntüsü', cat: 'prop', tags: ['yard', 'bando'],
  params: [select('type', 'Things', 'Nesneler', 'barrels', [['barrels', 'Barrels', 'Variller'], ['crates', 'Crates', 'Sandıklar'], ['tyres', 'Tyres', 'Lastikler'], ['gas', 'Gas bottles', 'Gaz tüpleri'], ['mixed', 'Mixed', 'Karışık']]), num('count', 'Count', 'Adet', 8, 1, 30), num('radius', 'Spread (m)', 'Yayılma (m)', 2, 0.5, 8, 0.1), num('fallen', 'Fallen', 'Devrilmiş', 0.2, 0, 1, 0.1), seed(1)],
  models: (p) => {
    const only: Record<string, ModelId[]> = { barrels: ['Barrel_01', 'Barrel_02', 'barrel_03'], crates: ['wooden_crate_01', 'wooden_crate_02', 'old_military_crate'], tyres: ['old_tyre'], gas: ['propane_tank'] };
    return only[p.s('type')] ?? [...Object.values(only).flat(), 'cement_bag', 'portable_generator', 'metal_jerrycan'];
  },
  build(k, p) {
    const sets: Record<string, [string, number, number][]> = { barrels: [['Barrel_01', 0.3, 1], ['barrel_03', 0.3, 1], ['Barrel_02', 0.3, 1]], crates: [['wooden_crate_01', 0.5, 0], ['wooden_crate_02', 0.5, 0], ['old_military_crate', 0.48, 0]], tyres: [['old_tyre', 0.36, 0]], gas: [['propane_tank', 0.2, 1]] };
    const all = p.s('type') === 'mixed' ? [...sets.barrels, ...sets.crates, ...sets.tyres, ...([['cement_bag', 0.35, 0], ['portable_generator', 0.46, 0], ['metal_jerrycan', 0.2, 0]] as [string, number, number][])] : sets[p.s('type')], spots: P3[] = [], R = p.n('radius');
    for (let i = 0; i < p.n('count'); i++) {
      const [id, r, tip] = k.pick(all); let x = 0, z = 0;
      for (let t = 0; t < 30; t++) { const a = k.r(0, 6.283), q = Math.sqrt(k.rnd()) * R * 0.62 * (1 + t * 0.03); x = Math.cos(a) * q; z = Math.sin(a) * q; if (spots.every((s) => Math.hypot(s[0] - x, s[2] - z) > (s[1] + r) * 1.05)) break; }
      const down = tip > 0 && k.chance(p.n('fallen')); spots.push([x, down ? r * 2 : r, z]);
      const collide = tip > 0 || id === 'old_tyre' ? 'cyl' : 'box'; if (down) k.model(id as never, x, r, z, k.r(0, 360), 1, { roll: 90, ground: false, collide }); else k.model(id as never, x, 0, z, k.r(0, 360), 1, { collide });
    }
  },
});

const toilet = prefab({
  id: 'site_toilet', en: 'Portable toilet', tr: 'Seyyar tuvalet', cat: 'prop', tags: ['construction'],
  params: [num('count', 'Count', 'Adet', 2, 1, 10), color('color', 'Colour', 'Renk', '#2f6f9a'), wear(0.2), seed(1)],
  build(k, p) {
    const n = p.n('count'), css = p.s('color'), w = p.n('wear');
    for (let i = 0; i < n; i++) k.at((i - (n - 1) / 2) * 1.3, 0, 0, () => k.hit('plastic', () => {
      k.matte('#3a3d40', w).box(0, 0.08, 0, 1.14, 0.16, 1.2, { bevel: 0.03 }); k.matte(css, w); k.box(0, 1.16, 0, 1.06, 2.02, 1.1, { bevel: 0.05 }); k.matte('#dfe2e0', w); k.hit(null, () => { k.grid(8, 1, (u, v) => { const g = (u - 0.5) * 2; return [g * 0.57, 2.16 + 0.17 * (1 - g * g), 0.6 - v * 1.2]; }, { back: true }); }); k.cbox(0, 2.24, 0, 1.14, 0.16, 1.2);
      k.detail(60, () => { k.matte(css, w); for (const a of [90, 180, 270]) k.at(0, 0, 0, () => { for (const x of [-0.28, 0.28]) k.box(x, 1.05, a === 180 ? 0.555 : 0.535, 0.36, 1.55, 0.03, { bevel: 0.012 }); k.decal('vent', 0, 1.96, 0.8, 0.14, { z: a === 180 ? 0.556 : 0.536 }); }, a); k.box(0, 1.12, 0.565, 0.82, 1.8, 0.035, { bevel: 0.014 }); k.matte('#1c1e20').box(0.32, 1.1, 0.6, 0.05, 0.14, 0.04); k.at(0, 0, 0.584, () => { k.decal('logo1', 0, 1.62, 0.44, 0.11, { tint: '#eef2f2' }); k.decal('grime', 0, 0.38, 0.82, 0.3, { alpha: 0.7 }); }); });
    }), k.r(-3, 3));
  },
});

const beamLamp = prefab({
  id: 'work_light', en: 'Work light on a tripod', tr: 'Ayaklı şantiye projektörü', cat: 'light', tags: ['construction', 'light'],
  params: [num('height', 'Height (m)', 'Yükseklik (m)', 2.2, 1, 5, 0.1), num('heads', 'Heads', 'Başlık', 2, 1, 4), num('tilt', 'Tilt (deg)', 'Eğim (derece)', 15, -30, 80), bool('lights', 'On', 'Açık', true), seed(1)],
  build(k, p) {
    const H = p.n('height'), n = p.n('heads');
    k.solid = 'metal'; k.steel('#c9a227', 0.2); for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283 + 0.5; k.cyl([Math.cos(a) * H * 0.3, 0, Math.sin(a) * H * 0.3], [0, H * 0.55, 0], 0.016, 0.016, 6); } k.steel('#8f9698', 0.1).cyl([0, H * 0.35, 0], [0, H, 0], 0.02, 0.02, 8); k.box(0, H, 0, n * 0.42, 0.035, 0.035);
    for (let i = 0; i < n; i++) flood(k, (i - (n - 1) / 2) * 0.42, H + 0.14, -0.05, 0, p.n('tilt'), p.b('lights'), 0.3, COOL, { power: 8 * n, range: 28, angle: 100, light: i === 0, realtime: true });
    k.hit(null, () => k.matte('#d8841e').tube([[0, H * 0.9, 0.03], [0.1, H * 0.4, 0.1], [0.25, 0.02, 0.2], [0.7, 0.012, 0.4], [1.3, 0.012, 0.2]], 0.008, 5));
  },
});

export const site = [hoarding, fence, drum, beams, pipes, pile, jersey, heap, skip, pallets, clutter, toilet, beamLamp];
