// Open steel: pipe racks and bridges, conveyor gallery, trusses, scaffolding, tower crane, mezzanine.
import { clamp, DEG, lerp, rect, type Kit, type P2, type P3 } from './kit';
import { bool, color, num, prefab, seed, select, wear } from './define';
import { catwalk, chequer, conc, corr, flood, footing, glazing, gusset, highbay, ladder, lattice, pipe, planeTruss, plank, railing, sign, steelStair, streaks, TEX, valve, WARM, COOL, grit, pine } from './parts';

/** Column foot: concrete pad, base plate and four bolts. */
export function foot(k: Kit, x: number, z: number, s = 0.42, y = 0): void {
  k.hit('concrete', () => conc(k, 0.86).box(x, y + 0.06, z, s * 1.9, 0.3, s * 1.9, { bevel: 0.03 }));
  k.steel('#5a5f60', 0.55).box(x, y + 0.225, z, s, 0.03, s);
  k.detail(40, () => { k.steel('#4a4d4e', 0.7); for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl([x + a * s * 0.38, y + 0.24, z + b * s * 0.38], [x + a * s * 0.38, y + 0.3, z + b * s * 0.38], 0.02, 0.02, 6, { capB: true }); });
}
const PIPES = ['#8d9492', '#a9adae', '#b8892a', '#8b4634', '#3f6b7f', '#5d7a52', '#b9b7ad'];

/** Bundle of pipes along x between x0 and x1, resting on y, spread over the width. Returns nothing, uses the seed. */
function pipeBed(k: Kit, x0: number, x1: number, y: number, z0: number, z1: number, w: number, o: { max?: number; far?: number; loop?: boolean } = {}): void {
  let z = z0;
  while (z < z1 - 0.12) {
    const r = Math.min(k.pick([0.06, 0.09, 0.13, 0.18, 0.24, 0.3]), o.max ?? 0.3, (z1 - z) / 2), css = k.pick(PIPES), clad = k.chance(0.3);
    const c = z + r;
    if (o.loop && r < 0.2 && k.chance(0.25)) { const m = lerp(x0, x1, k.r(0.35, 0.65)); pipe(k, [[x0, y + r, c], [m - 0.9, y + r, c], [m - 0.9, y + r + 1.3, c], [m + 0.9, y + r + 1.3, c], [m + 0.9, y + r, c], [x1, y + r, c]], r, { css, wear: w, flange: 6, clad, far: o.far, bend: r * 2.5 }); }
    else pipe(k, [[x0, y + r, c], [x1, y + r, c]], r, { css, wear: w * k.r(0.6, 1.3), flange: 6, clad, far: o.far });
    z += r * 2 + k.r(0.08, 0.3);
  }
}

const rack = prefab({
  id: 'pipe_rack', en: 'Pipe rack', tr: 'Boru köprüsü (rack)', cat: 'industrial', tags: ['pipes', 'gap'],
  params: [num('bays', 'Bays (6 m)', 'Aks sayısı (6 m)', 4, 1, 16), num('width', 'Width (m)', 'Genişlik (m)', 5, 2.5, 12, 0.5), num('height', 'Clear height (m)', 'Net yükseklik (m)', 4.5, 2.5, 10, 0.5), num('levels', 'Levels', 'Kat', 2, 1, 4), num('fill', 'Pipes', 'Boru yoğunluğu', 0.8, 0, 1, 0.1), bool('walkway', 'Walkway', 'Yürüme yolu', true), color('color', 'Steel colour', 'Çelik rengi', '#6d7a78'), wear(0.4), seed(1)],
  tex: [...TEX.conc],
  build(k, p) {
    const n = p.n('bays'), W = p.n('width'), H = p.n('height'), lv = p.n('levels'), css = p.s('color'), w = p.n('wear'), B = 6, L = n * B, S = 1.9, walk = p.b('walkway') && W > 3.4;
    const X = (i: number) => i * B - L / 2, top = H + (lv - 1) * S;
    k.solid = 'metal';
    for (let i = 0; i <= n; i++) {
      for (const s of [-1, 1]) { foot(k, X(i), s * W / 2); k.steel(css, w); k.ibeam([X(i), 0.24, s * W / 2], [X(i), top + 0.25, s * W / 2], 0.3, 0.28, [0, 0, 1]); k.detail(110, () => { k.at(X(i), 0, s * W / 2, () => k.decal('hazard', 0, 0.9, 0.28, 0.6, { z: 0.16, rot: 0 }), s > 0 ? 0 : 180); }); }
      for (let l = 0; l < lv; l++) { k.steel(css, w).ibeam([X(i), H + l * S, -W / 2], [X(i), H + l * S, W / 2], 0.32, 0.18); k.detail(80, () => { k.steel(css, w + 0.1); for (const s of [-1, 1]) gusset(k, [X(i), H + l * S - 0.28, s * (W / 2 - 0.28)], 0.3, 'x'); }); }
      if (i % 3 === 0 || i === n) k.steel(css, w).beam([X(i), 0.4, -W / 2], [X(i), H - 0.2, -W / 2 + (H - 0.6) * 0.32], 0.09);
    }
    for (let l = 0; l < lv; l++) for (const s of [-1, 1]) k.steel(css, w).ibeam([X(0), H + l * S - 0.02, s * W / 2], [X(n), H + l * S - 0.02, s * W / 2], 0.24, 0.14);
    // Wind bracing in every third bay
    for (let i = 0; i < n; i += 3) for (const s of [-1, 1]) for (let l = 0; l < lv - 1; l++) { k.steel(css, w); k.beam([X(i), H + l * S, s * W / 2], [X(i + 1), H + (l + 1) * S, s * W / 2], 0.07); k.beam([X(i + 1), H + l * S, s * W / 2], [X(i), H + (l + 1) * S, s * W / 2], 0.07); }
    for (let l = 0; l < lv; l++) {
      const wide = l === lv - 1 && walk ? 1.1 : 0;
      if (k.chance(0.5 + p.n('fill') * 0.5)) pipeBed(k, X(0) - 0.5, X(n) + 0.5, H + l * S + 0.16, -W / 2 + 0.3, -W / 2 + 0.3 + (W - 0.6 - wide) * p.n('fill'), w, { loop: l === lv - 1 });
      // Cable tray on brackets
      if (l % 2 === 0) { k.metal('#9aa0a2', w * 0.5); for (const q of [-0.17, 0.17]) k.beam([X(0), H + l * S + 0.55, W / 2 + 0.32 + q], [X(n), H + l * S + 0.55, W / 2 + 0.32 + q], 0.02, 0.1); k.detail(90, () => { k.matte('#1b1c1e'); for (let q = 0; q < 4; q++) k.hit(null, () => k.tube([[X(0), H + l * S + 0.53, W / 2 + 0.2 + q * 0.08], [X(n), H + l * S + 0.53, W / 2 + 0.2 + q * 0.08]], 0.022, 5)); k.metal('#9aa0a2', w * 0.5); for (let x = X(0); x <= X(n); x += 0.6) k.box(x, H + l * S + 0.5, W / 2 + 0.32, 0.04, 0.02, 0.34); }); for (let i = 0; i <= n; i++) k.steel(css, w).box(X(i), H + l * S + 0.46, W / 2 + 0.28, 0.06, 0.06, 0.5); }
    }
    if (walk) { const y = top + 0.5; catwalk(k, [X(0), y, W / 2 - 0.65], [X(n), y, W / 2 - 0.65], 0.9, { wear: w }); k.at(X(n) + 0.12, 0, W / 2 - 0.65, () => ladder(k, 0, 0.1, y, 0, { cage: true, wear: w }), 90); }
    k.detail(120, () => { for (let i = 0; i < n; i++) if (k.chance(0.35)) { const x = X(i) + k.r(1.5, 4.5), z = k.r(-W * 0.3, W * 0.2); pipe(k, [[x, H + 0.2, z], [x, 0.9, z], [x, 0.9, W / 2 + 1.1]], 0.07, { css: k.pick(PIPES), wear: w }); valve(k, x, 0.95, W / 2 + 0.6, 0.08); } });
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) if (i % 2 === 0) k.opening(X(i) + B / 2, H * 0.48, s * W / 2, B - 0.8, H * 0.84);
    k.opening(X(0), H * 0.48, 0, W - 1, H * 0.84, 90);
    if (lv > 1 && p.n('fill') < 0.25) k.opening(X(0) + B / 2, H + S / 2 + 0.1, W / 2, B - 1.2, S - 0.5);
  },
});

const pipeBridge = prefab({
  id: 'pipe_bridge', en: 'Pipe bridge', tr: 'Boru köprüsü', cat: 'structure', tags: ['pipes', 'lattice'],
  params: [num('span', 'Span (m)', 'Açıklık (m)', 28, 10, 80), num('height', 'Clear height (m)', 'Net yükseklik (m)', 7, 3, 20, 0.5), num('size', 'Truss size (m)', 'Kafes ölçüsü (m)', 2.8, 2, 5, 0.1), num('fill', 'Pipes', 'Boru yoğunluğu', 0.5, 0, 1, 0.1), color('color', 'Steel colour', 'Çelik rengi', '#5b7484'), wear(0.35), seed(1)],
  tex: [...TEX.conc],
  build(k, p) {
    const L = p.n('span'), H = p.n('height'), S = p.n('size'), css = p.s('color'), w = p.n('wear'), n = Math.max(3, Math.round(L / S));
    k.solid = 'metal';
    for (const s of [-1, 1]) {
      const x = s * (L / 2 - 0.4), b = S / 2 + 0.7;
      for (const z of [-1, 1]) for (const q of [-1, 1]) { foot(k, x + q * 0.55, z * b, 0.4); k.steel(css, w).beam([x + q * 0.55, 0.24, z * b], [x + q * 0.4, H, z * (S / 2 - 0.05)], 0.2, 0.2); }
      const m = Math.max(2, Math.round(H / 2.6)); k.steel(css, w);
      for (let i = 0; i < m; i++) { const f = (t: number, q: number, z: number): P3 => [x + q * lerp(0.55, 0.4, t), lerp(0.24, H, t), z * lerp(b, S / 2 - 0.05, t)], a = i / m, c = (i + 1) / m; for (const z of [-1, 1]) { k.beam(f(a, -1, z), f(c, 1, z), 0.07); k.beam(f(c, -1, z), f(c, 1, z), 0.08); } for (const q of [-1, 1]) if (i > 0) { k.beam(f(a, q, -1), f(c, q, 1), 0.08); k.beam(f(c, q, -1), f(c, q, 1), 0.09); } else k.beam(f(c, q, -1), f(c, q, 1), 0.09); }
    }
    k.steel(css, w);
    for (const z of [-1, 1]) planeTruss(k, [-L / 2, H + 0.1, z * S / 2], [L / 2, H + 0.1, z * S / 2], S, n, 0.17, 0.1, 'pratt');
    for (let i = 0; i <= n; i++) { const x = -L / 2 + (i / n) * L; k.steel(css, w).beam([x, H + 0.1, -S / 2], [x, H + 0.1, S / 2], 0.12, 0.2, { caps: false }); k.beam([x, H + 0.1 + S, -S / 2], [x, H + 0.1 + S, S / 2], 0.1, 0.12, { caps: false }); if (i < n) { const x2 = x + L / n, s = i % 2 ? 1 : -1; k.beam([x, H + 0.1 + S, -S / 2 * s], [x2, H + 0.1 + S, S / 2 * s], 0.06, 0.06, { caps: false }); } }
    k.detail(120, () => { k.steel(css, w + 0.1); for (const z of [-1, 1]) for (let i = 0; i <= n; i++) for (const y of [0.1, S + 0.1]) gusset(k, [-L / 2 + (i / n) * L, H + y, z * (S / 2 + 0.09)], 0.4); });
    const pw = (S - 1.35) * p.n('fill');
    if (pw > 0.2) { pipeBed(k, -L / 2 - 1.2, L / 2 + 1.2, H + 0.22, -S / 2 + 0.15, -S / 2 + 0.15 + pw, w, { max: 0.26 }); if (S > 2.6) { k.steel(css, w); for (let i = 0; i <= n; i += 2) k.box(-L / 2 + (i / n) * L, H + S * 0.62, -S / 2 + pw / 2 + 0.05, 0.08, 0.1, pw + 0.1); pipeBed(k, -L / 2 - 1.2, L / 2 + 1.2, H + S * 0.62 + 0.05, -S / 2 + 0.15, -S / 2 + 0.15 + pw, w, { max: 0.14 }); } }
    catwalk(k, [-L / 2, H + 0.27, S / 2 - 0.62], [L / 2, H + 0.27, S / 2 - 0.62], 0.95, { wear: w, rails: 'none' });
    k.opening(-L / 2, H + 0.3 + (S - 0.4) / 2, S / 2 - 0.68 - (pw < 0.2 ? (S - 1.4) / 2 : 0), Math.max(1.2, S - pw - 0.4), S - 0.5, 90);
    k.opening(0, H * 0.5, 0, L * 0.7, H * 0.85);
  },
});

const conveyor = prefab({
  id: 'conveyor', en: 'Inclined conveyor', tr: 'Eğimli konveyör', cat: 'industrial', tags: ['quarry', 'coal', 'large'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 40, 10, 120), num('rise', 'Rise (m)', 'Yükselme (m)', 12, 0, 40, 0.5), num('start', 'Start height (m)', 'Başlangıç yüksekliği (m)', 1.6, 0.8, 15, 0.1), num('belt', 'Belt width (m)', 'Bant genişliği (m)', 1.2, 0.6, 2.4, 0.1), select('cover', 'Cover', 'Kaplama', 'open', [['open', 'Open', 'Açık'], ['hood', 'Hood', 'Üst kapak'], ['gallery', 'Closed gallery', 'Kapalı galeri']]), bool('load', 'Material on the belt', 'Bantta malzeme', true), color('color', 'Steel colour', 'Çelik rengi', '#c08a2c'), wear(0.4), seed(1)],
  tex: (p) => [...TEX.conc, ...TEX.gravel, ...(p.s('cover') === 'open' ? [] : TEX.corr)],
  build(k, p) {
    const L = p.n('length'), R = p.n('rise'), y0 = p.n('start'), bw = p.n('belt'), css = p.s('color'), w = p.n('wear'), cover = p.s('cover'), len = Math.hypot(L, R), a = Math.atan2(R, L) / DEG, W = bw + 0.5, walk = 0.85, tot = W + walk, h = 1.3, n = Math.max(4, Math.round(len / 1.8));
    k.solid = 'metal';
    k.at(-L / 2, y0, 0, () => {
      // Two trusses carry the belt and the walkway; local x runs up the slope
      k.steel(css, w);
      for (const z of [-tot / 2, tot / 2]) planeTruss(k, [0, -h, z], [len, -h, z], h, n, 0.12, 0.07, 'pratt');
      for (let i = 0; i <= n; i++) { const x = (i / n) * len; k.steel(css, w); k.beam([x, -h, -tot / 2], [x, -h, tot / 2], 0.08, 0.1, { caps: false }); k.beam([x, 0, -tot / 2], [x, 0, tot / 2], 0.08, 0.12, { caps: false }); if (i < n) k.beam([x, -h, (i % 2 ? 1 : -1) * tot / 2], [x + len / n, -h, (i % 2 ? -1 : 1) * tot / 2], 0.05, 0.05, { caps: false }); }
      const bz = -walk / 2;
      // Troughed carrying belt, idlers and return strand
      const by = 0.34, tr = bw * 0.14, prof: P2[] = [[-bw / 2, by + tr], [-bw * 0.2, by], [bw * 0.2, by], [bw / 2, by + tr]];
      k.hit(null, () => { k.matte('#1d1d1e', 0.25); for (let i = 0; i < 3; i++) { const p0 = prof[i], p1 = prof[i + 1]; k.quad([0, p0[1], bz + p0[0]], [0, p1[1], bz + p1[0]], [len, p1[1], bz + p1[0]], [len, p0[1], bz + p0[0]], { back: true }); } k.quad([0, -0.18, bz + bw / 2], [len, -0.18, bz + bw / 2], [len, -0.18, bz - bw / 2], [0, -0.18, bz - bw / 2], { back: true }); });
      k.along([0, by, bz], [len, by, bz], (l) => k.cbox(0, l / 2, tr / 2, bw, l, tr + 0.1, 'rubber'), [0, 1, 0]);
      const m = Math.round(len / 1.2);
      k.detail(80, () => { for (let i = 0; i <= m; i++) { const x = clamp((i / m) * len, 0.3, len - 0.3); k.metal('#7d8384', w * 0.6); for (let q = 0; q < 3; q++) { const p0 = prof[q], p1 = prof[q + 1]; k.cyl([x, p0[1] - 0.075, bz + p0[0] * 0.98], [x, p1[1] - 0.075, bz + p1[0] * 0.98], 0.055, 0.055, 7); } k.steel(css, w); for (const s of [-1, 1]) k.box(x, by / 2 + 0.03, bz + s * (bw / 2 + 0.05), 0.05, by + tr, 0.03); k.box(x, 0.1, bz, 0.05, 0.05, bw + 0.1); } }, true);
      k.steel(css, w); for (const s of [-1, 1]) k.beam([0, 0.1, bz + s * (bw / 2 + 0.08)], [len, 0.1, bz + s * (bw / 2 + 0.08)], 0.05, 0.12);
      if (p.b('load')) { k.hit(null, () => grit(k, 0.85).grid(Math.round(len / 0.6), 4, (u, v) => { const e = Math.sin(v * Math.PI), q = 0.8 + 0.4 * Math.sin(u * len * 1.7) * Math.sin(u * len * 0.61); return [len * (0.01 + 0.98 * u), by + 0.02 + tr * 0.75 * Math.abs(v * 2 - 1) + e * bw * 0.17 * q, bz + (0.5 - v) * bw * 0.86]; })); }
      // Head and tail drums, drive
      for (const x of [0, len]) { k.metal('#6d7274', w).cyl([x, 0.08, bz - bw / 2], [x, 0.08, bz + bw / 2], 0.27, 0.27, 18, { caps: true }); k.steel('#34393c', w).box(x, 0.08, bz - bw / 2 - 0.12, 0.34, 0.34, 0.14, { bevel: 0.03 }); k.box(x, 0.08, bz + bw / 2 + 0.12, 0.34, 0.34, 0.14, { bevel: 0.03 }); }
      k.steel('#35607a', w * 0.7).cyl([len - 0.2, 0.1, bz - bw / 2 - 1.35], [len - 0.2, 0.1, bz - bw / 2 - 0.65], 0.24, 0.24, 14, { caps: true }); k.box(len - 0.1, 0.08, bz - bw / 2 - 0.4, 0.5, 0.6, 0.45, { bevel: 0.03 }); k.steel(css, w).box(len - 0.2, -0.22, bz - bw / 2 - 0.8, 1, 0.08, 1.3);
      const wz = tot / 2 - walk / 2;
      catwalk(k, [0, 0.09, wz], [len, 0.09, wz], walk - 0.05, { rails: cover === 'gallery' ? 'none' : 'right', wear: w });
      if (cover === 'hood') { k.hit('metal', () => corr(k, 0.95).grid(1, 8, (u, v) => { const g = v * Math.PI; return [u * len * 0.96 + len * 0.02, by + tr + Math.sin(g) * bw * 0.52, bz + Math.cos(g) * (bw / 2 + 0.06)]; }, { back: true })); k.steel(css, w); }
      if (cover === 'gallery') { const gh = 2.5; k.hit('metal', () => { const c = Math.max(2, Math.round(len / 4)), cw = len / c; for (const s of [-1, 1]) k.at(0, 0.02, s * (tot / 2 + 0.05), () => { corr(k, 0.92); k.poly(rect(0, 0, len, gh), Array.from({ length: c }, (_, i) => rect((i + 0.3) * cw, 1.1, (i + 0.7) * cw, 1.9)), 0.04); for (let i = 0; i < c; i++) glazing(k, (i + 0.3) * cw, 1.1, cw * 0.4, 0.8, 3, 1, { broken: w * 0.8, far: 80 }); streaks(k, 0, len, gh, 1.6, { rust: true, z: 0.03, density: 0.5 }); }, 0); corr(k, 0.86); for (const s of [-1, 1]) k.quad([0, gh, s * (tot / 2 + 0.2)], [len, gh, s * (tot / 2 + 0.2)], [len, gh + 0.55, 0], [0, gh + 0.55, 0], { back: true }); k.steel(css, w); for (let i = 0; i <= c; i++) { const x = i * cw; for (const s of [-1, 1]) k.beam([x, 0, s * tot / 2], [x, gh, s * tot / 2], 0.1); k.beam([x, gh, -tot / 2], [x, gh + 0.5, 0], 0.08); k.beam([x, gh, tot / 2], [x, gh + 0.5, 0], 0.08); } }); k.opening(0.2, 1.65, wz - 0.15, 1.2, 1.4, 90); }
    }, 0, 0, a);
    // Trestles every ~12 m
    const t = Math.max(2, Math.round(L / 12));
    for (let i = 0; i < t; i++) {
      const f = (i + 0.5) / t, x = -L / 2 + f * L, y = y0 + f * R - h / Math.cos(a * DEG) - 0.05;
      if (y < 0.8) continue;
      const b = tot / 2 + y * 0.12, d = y > 8 ? 0.8 : 0;
      for (const s of [-1, 1]) for (const q of d ? [-1, 1] : [0]) { foot(k, x + q * d, s * b, 0.36); k.steel(css, w).beam([x + q * d, 0.24, s * b], [x + q * d * 0.4, y, s * tot / 2], 0.18, 0.18); }
      const m = Math.max(1, Math.round(y / 3.2)); k.steel(css, w);
      for (let j = 0; j < m; j++) { const e = (u: number, s: number, q: number): P3 => [x + q * d * lerp(1, 0.4, u), lerp(0.24, y, u), s * lerp(b, tot / 2, u)]; for (const q of d ? [-1, 1] : [0]) { if (y > 2.6) { k.beam(e(j / m, -1, q), e((j + 1) / m, 1, q), 0.08); k.beam(e(j / m, 1, q), e((j + 1) / m, -1, q), 0.08); } k.beam(e((j + 1) / m, -1, q), e((j + 1) / m, 1, q), 0.1); } if (d) for (const s of [-1, 1]) { k.beam(e(j / m, s, -1), e((j + 1) / m, s, 1), 0.07); k.beam(e((j + 1) / m, s, -1), e((j + 1) / m, s, 1), 0.08); } }
      if (i > 0 || t === 2) { const g = (f - 0.5 / t) , yy = y0 + g * R - h - 0.3; if (yy > 1.8 && i > 0) k.opening(-L / 2 + g * L, yy * 0.52, 0, L / t - 1.6, yy * 0.85); }
    }
    // Feed hopper at the bottom, chute at the top
    k.at(-L / 2 + 0.6, y0, -walk / 2, () => { k.steel(css, w).lathe([[bw * 0.45, 0.65], [bw * 1.05, 1.7], [bw * 1.05, 2.1]], 4, { a0: Math.PI / 4, a1: Math.PI / 4 + Math.PI * 2, crease: 5 }); k.steel('#4d4a45', w + 0.2).lathe([[bw * 0.42, 0.66], [bw * 1.02, 1.71], [bw * 1.02, 2.1]], 4, { a0: Math.PI / 4, a1: Math.PI / 4 + Math.PI * 2, crease: 5, inside: true }); for (const s of [-1, 1]) for (const q of [-1, 1]) k.beam([q * bw * 0.72, -y0 + 0.02, s * (bw * 0.72)], [q * bw * 0.72, 1.8, s * (bw * 0.72)], 0.12); });
  },
});

const truss = prefab({
  id: 'steel_truss', en: 'Steel truss', tr: 'Çelik kafes kiriş', cat: 'structure', tags: ['lattice', 'gap'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 14, 3, 60), num('size', 'Section (m)', 'Kesit (m)', 1.8, 0.4, 5, 0.1), num('height', 'Height above ground (m, 0 = lying)', 'Yerden yükseklik (m, 0 = yerde)', 4, 0, 30, 0.5), select('style', 'Bracing', 'Çapraz tipi', 'z', [['z', 'Zigzag', 'Zikzak'], ['x', 'Crossed', 'Çapraz'], ['k', 'K', 'K']]), color('color', 'Colour', 'Renk', '#a63a2a'), wear(0.35), seed(1)],
  tex: [...TEX.conc],
  build(k, p) {
    const L = p.n('length'), S = p.n('size'), H = p.n('height'), css = p.s('color'), w = p.n('wear'), c = 0.05 + S * 0.05, y = H + S / 2 + (H ? 0 : c / 2), st = p.s('style') as 'x' | 'z' | 'k';
    k.solid = 'metal';
    k.steel(css, w); lattice(k, [-L / 2, y, 0], [L / 2, y, 0], { w0: S, bays: Math.max(2, Math.round(L / S / 1.1)), chord: c, brace: c * 0.62, style: st, up: [0, 1, 0] });
    for (const s of [-1, 1]) { k.steel(css, w); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const a2 = -b, b2 = a; k.beam([s * L / 2, y + a * S / 2, b * S / 2], [s * L / 2, y + a2 * S / 2, b2 * S / 2], c); } }
    k.detail(90, () => { k.steel(css, w + 0.15); const n = Math.max(2, Math.round(L / S / 1.1)); for (let i = 0; i <= n; i++) for (const s of [-1, 1]) for (const q of [-1, 1]) gusset(k, [-L / 2 + (i / n) * L, y + q * (S / 2 - c), s * (S / 2 + c / 2)], c * 3.4); });
    if (H > 0) for (const s of [-1, 1]) { const x = s * (L / 2 - S * 0.5); for (const z of [-1, 1]) { foot(k, x, z * (S / 2 + H * 0.1), 0.34); k.steel(css, w).beam([x, 0.24, z * (S / 2 + H * 0.1)], [x, H, z * S / 2 * 0.95], c * 1.7); } const m = Math.max(1, Math.round(H / 3)); k.steel(css, w); for (let i = 0; i < m; i++) { const e = (t: number, z: number): P3 => [x, lerp(0.24, H, t), z * (S / 2 + H * 0.1 * (1 - t))]; k.beam(e(i / m, -1), e((i + 1) / m, 1), c * 0.8); if (i) k.beam(e(i / m, -1), e(i / m, 1), c * 0.8); } }
    if (S >= 1.6) for (const s of [-1, 1]) k.opening(s * L / 2, y, 0, S - c * 3, S - c * 3, 90);
    if (H > 1.8 && L - S * 1.6 > 1.6) k.opening(0, H * 0.5, 0, L - S * 1.6, H * 0.88);
  },
});

const scaffold = prefab({
  id: 'scaffolding', en: 'Scaffolding', tr: 'İskele', cat: 'industrial', tags: ['construction', 'gap'],
  params: [num('bays', 'Bays (2.5 m)', 'Aks sayısı (2,5 m)', 5, 1, 20), num('levels', 'Levels (2 m)', 'Kat (2 m)', 4, 1, 16), num('rows', 'Rows deep', 'Derinlik sırası', 1, 1, 4), num('planks', 'Planks', 'Kalas oranı', 0.85, 0, 1, 0.05), num('net', 'Netting', 'File', 0.3, 0, 1, 0.1), bool('ties', 'Toe boards and rails', 'Korkuluk ve eteklik', true), wear(0.3), seed(1)],
  tex: [...TEX.plank, ...TEX.pine],
  build(k, p) {
    const n = p.n('bays'), lv = p.n('levels'), nr = p.n('rows'), pl = p.n('planks'), net = p.n('net'), w = p.n('wear'), B = 2.5, H = 2, D = nr > 1 ? 2 : 1.1, L = n * B, X = (i: number) => i * B - L / 2, Z = (j: number) => (j - nr / 2) * D, top = lv * H;
    const tube = (a: P3, b: P3, far = 0) => { const f = () => k.cyl(a, b, 0.024, 0.024, 6); if (far) k.detail(far, f, true, 'metal'); else f(); };
    k.solid = 'metal';
    for (let i = 0; i <= n; i++) for (let j = 0; j <= nr; j++) {
      const over = j === nr || i === 0 || i === n ? 1.1 : 0.15, x = X(i) + k.r(-0.01, 0.01), z = Z(j) + k.r(-0.01, 0.01);
      k.hit('wood', () => plank(k, 0.75).box(x, 0.025, z, 0.45, 0.05, 0.24)); k.steel('#7a7f80', w).box(x, 0.056, z, 0.15, 0.012, 0.15); k.metal('#8f9698', w).cyl([x, 0.06, z], [x, 0.3, z], 0.018, 0.018, 6);
      k.metal('#a3a9ab', w); tube([x, 0.22, z], [x, top + over, z]);
      // Couplers on the standards
      k.detail(35, () => { k.metal('#777d7f', w + 0.15); for (let l = 0; l <= lv; l++) k.cyl([x, l * H + (l ? -0.06 : 0.29), z], [x, l * H + (l ? 0.04 : 0.37), z], 0.042, 0.042, 6, { caps: true }); });
    }
    const ladders = Math.floor(k.r(0, n));
    for (let l = 0; l <= lv; l++) {
      const y = l * H + (l ? 0 : 0.33);
      k.metal('#a3a9ab', w);
      for (let j = 0; j <= nr; j++) tube([X(0) - 0.12, y, Z(j) + 0.03], [X(n) + 0.12, y, Z(j) + 0.03]);
      for (let i = 0; i <= n; i++) tube([X(i) + 0.05, y - 0.05, Z(0) - 0.1], [X(i) + 0.05, y - 0.05, Z(nr) + 0.1]);
      if (!l) continue;
      for (let i = 0; i < n; i++) for (let j = 0; j < nr; j++) {
        const m = Math.round((D - 0.06) / 0.235), hatch = i === ladders && j === 0;
        for (let q = 0; q < m; q++) {
          if (!k.chance(pl) || (hatch && l <= lv && q > 0 && q < m - 1 && pl > 0)) { if (!hatch) continue; k.hit('wood', () => pine(k, k.r(0.72, 1)).box(X(i) + 0.6 + (l % 2 ? 0 : 1.3), y + 0.045, Z(j) + 0.03 + (q + 0.5) * (D - 0.06) / m, 1.1, 0.04, 0.225, { skip: '' })); continue; }
          k.hit('wood', () => pine(k, k.r(0.72, 1.02)).box(X(i) + B / 2 + k.r(-0.06, 0.06), y + 0.045 + k.r(0, 0.008), Z(j) + 0.03 + (q + 0.5) * (D - 0.06) / m, B + k.r(0, 0.26), 0.038, 0.225));
        }
        if (hatch) k.at(X(i) + (l % 2 ? 1.85 : 0.65), 0, Z(j) + D / 2, () => k.at(0, y - H + 0.08, 0.3, () => ladder(k, 0, 0, H * 1.02, 0, { css: '#b9a37a', wear: 0.05 }), 0, -13), 0);
      }
      if (p.b('ties')) for (const [s, z] of [[1, Z(nr)], [-1, Z(0)]] as const) { if (s < 0 && nr === 1) continue; k.metal('#a3a9ab', w); tube([X(0), y + 1.05, z - s * 0.03], [X(n), y + 1.05, z - s * 0.03]); tube([X(0), y + 0.55, z - s * 0.03], [X(n), y + 0.55, z - s * 0.03], 130); k.detail(110, () => k.hit('wood', () => { for (let i = 0; i < n; i++) if (k.chance(0.8)) plank(k, 0.85).box(X(i) + B / 2, y + 0.14, z - s * 0.06, B, 0.16, 0.022); })); }
    }
    // Facade braces, alternating
    k.metal('#a3a9ab', w); for (let l = 0; l < lv; l++) for (let i = l % 2; i < n; i += 4) tube([X(i), l * H + 0.35, Z(nr) + 0.06], [X(i + 1), (l + 1) * H - 0.05, Z(nr) + 0.06]);
    // Dust netting hangs in full strips from the top lift; some strips end early or were never tied on
    k.hit(null, () => {
      for (let i = 0; i < n; i++) {
        if (!k.chance(Math.min(1, net * 1.35))) continue;
        const from = net >= 0.95 || k.chance(0.45 + net * 0.4) ? 0 : k.i(1, Math.max(1, lv - 1)), tear = from > 0 || k.chance(0.25) ? k.r(0.3, 1.3) : 0, ph = k.r(0, 9), tone = k.r(0.78, 1.02), fade: P3 = [tone * 1.04, tone, tone * 0.98];
        const surf = (u: number, v: number): P3 => {
          const y = lerp(from * H + 1 + (from ? 0 : -0.75) + tear * (0.5 + 0.32 * Math.sin(u * 5 + ph) + 0.18 * Math.sin(u * 13 + ph * 2)), top + 1, v), bay = Math.abs(Math.sin((y - 1) / H * Math.PI)), loose = tear ? Math.max(0, 1 - v * 3) : 0;
          // Pulled tight at the ties, blown outwards between them; tension folds run away from every tie
          const belly = Math.sin(u * Math.PI) ** 0.7 * (0.05 + 0.13 * bay) * (0.7 + 0.5 * Math.sin(ph + y * 0.8)), fold = 0.022 * Math.sin(u * 21 + y * 5.5 + ph) * (1 - Math.abs(u * 2 - 1)) + 0.016 * Math.sin(u * 34 - y * 4.1 + ph * 3);
          return [X(i) + u * B + 0.05 * loose * Math.sin(y * 3 + ph), y, Z(nr) + 0.12 + belly + fold + loose * (0.12 + 0.22 * Math.sin(u * 4 + ph))];
        };
        const tall = lv - from, old = k.range;
        if (!old) k.near(70); k.use(k.s.net, fade).grid(18, tall * 7, surf);
        if (!old) { k.far(70); k.use(k.s.net, fade).grid(4, tall * 2, surf); k.range = old; }
        k.cbox(X(i) + B / 2, (from * H + tear + top) / 2 + 0.6, Z(nr) + 0.12, B, top - from * H - tear + 0.6, 0.05, 'fabric');
      }
    });
    for (let i = 0; i < n; i++) for (let l = 0; l < Math.min(lv, 4); l++) if ((i + l) % 3 === 0 && net < 0.5) k.opening(X(i) + B / 2, l * H + (l ? 1.0 : 1.12), 0, B - 0.4, l ? 1.6 : 1.5);
    k.opening(X(0), 1.1, 0, nr > 1 ? D * 0.8 : 1.2, 1.5, 90);
  },
});

const towerCrane = prefab({
  id: 'tower_crane', en: 'Tower crane', tr: 'Kule vinç', cat: 'industrial', tags: ['construction', 'landmark', 'large'],
  params: [num('height', 'Mast height (m)', 'Kule yüksekliği (m)', 42, 12, 120), num('jib', 'Jib length (m)', 'Bom uzunluğu (m)', 45, 15, 75), num('angle', 'Jib direction (deg)', 'Bom yönü (derece)', 25, -180, 180, 5), num('trolley', 'Trolley position', 'Araba konumu', 0.6, 0.1, 1, 0.05), num('hook', 'Hook drop (m)', 'Kanca iniş (m)', 14, 2, 100), select('load', 'Load', 'Yük', 'beams', [['none', 'None', 'Yok'], ['beams', 'Steel beams', 'Çelik kiriş'], ['bucket', 'Concrete bucket', 'Beton kovası']]), color('color', 'Colour', 'Renk', '#e0a21b'), wear(0.2), bool('lights', 'Lights', 'Işıklar', true), seed(1)],
  tex: [...TEX.conc, ...TEX.slab],
  build(k, p) {
    const H = p.n('height'), J = p.n('jib'), css = p.s('color'), w = p.n('wear'), S = 1.9, cj = Math.max(9, J * 0.28), c = 0.16;
    k.solid = 'metal';
    k.hit('concrete', () => { conc(k, 0.9).box(0, 0.15, 0, 7, 0.9, 7, { bevel: 0.06 }); for (const r of [0, 90, 180, 270]) k.at(0, 0, 0, () => footing(k, -3.5, 3.5, 0, 0.5, { z: 3.5 }), r); });
    const secs = Math.max(3, Math.round(H / 5.8)), sh = (H - 0.6) / secs;
    for (let i = 0; i < secs; i++) { k.steel(css, w * k.r(0.7, 1.3)); lattice(k, [0, 0.6 + i * sh, 0], [0, 0.6 + (i + 1) * sh, 0], { w0: S, bays: Math.max(2, Math.round(sh / 1.45)), chord: c, brace: 0.075, style: 'z', up: [0, 0, 1] }); k.detail(150, () => { k.steel(css, w + 0.1); for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(x * S / 2, 0.6 + (i + 1) * sh, z * S / 2, c * 1.5, 0.4, c * 1.5); }); }
    // Ladder inside the mast with rest platforms
    k.at(0, 0, -0.35, () => ladder(k, 0.45, 0.6, H - 1, 0, { far: 90 })); k.detail(110, () => { k.use(k.s.grating); for (let i = 1; i < secs; i++) k.quad([-S / 2, 0.6 + i * sh, S / 2], [0.1, 0.6 + i * sh, S / 2], [0.1, 0.6 + i * sh, -S / 2], [-S / 2, 0.6 + i * sh, -S / 2], { align: true }); });
    k.at(0, H, 0, () => {
      k.steel('#4a5054', 0.3).cyl([0, 0, 0], [0, 0.55, 0], 1.25, 1.25, 20, { caps: true }); k.steel(css, w).box(0, 0.75, 0, 2.3, 0.4, 2.3, { bevel: 0.03 });
      // Tower head, jib along -z, counter jib along +z
      const th = 6.6, jy = 1.1; k.steel(css, w); lattice(k, [0, 0.95, 0], [0, th, 0], { w0: 1.9, w1: 0.5, bays: 4, chord: 0.15, brace: 0.08, style: 'x', up: [0, 0, 1] });
      const js = 1.35, bays = Math.round(J / 1.5), P = (i: number, q: 0 | 1 | 2): P3 => { const z = -1 - (i / bays) * J, t = i / bays; return q === 2 ? [0, jy + 1.25 * lerp(1, 0.75, t), z] : [(q ? 1 : -1) * js / 2, jy, z]; };
      k.steel(css, w); for (const q of [0, 1, 2] as const) for (let s = 0; s < 4; s++) k.beam(P(bays * s / 4, q), P(bays * (s + 1) / 4, q), 0.12, 0.12, { caps: false });
      for (let i = 0; i < bays; i++) { k.steel(css, w); for (const q of [0, 1] as const) { k.beam(P(i, q), P(i + 0.5, 2), 0.055, 0.055, { caps: false }); k.beam(P(i + 0.5, 2), P(i + 1, q), 0.055, 0.055, { caps: false }); } k.beam(P(i, 0), P(i, 1), 0.06, 0.06, { caps: false }); if (i % 2) k.beam(P(i, 0), P(i + 1, 1), 0.045, 0.045, { caps: false }); else k.beam(P(i, 1), P(i + 1, 0), 0.045, 0.045, { caps: false }); }
      // Counter jib with slabs, winch and railings
      k.steel(css, w); for (const x of [-0.75, 0.75]) k.ibeam([x, jy, 0.9], [x, jy, cj], 0.36, 0.18); for (let z = 1.5; z < cj; z += 1.5) k.box(0, jy, z, 1.4, 0.12, 0.1); catwalk(k, [0, jy + 0.22, 1], [0, jy + 0.22, cj], 1.3, { css, railCss: css, wear: w });
      k.hit('concrete', () => { conc(k, 0.9); for (let i = 0; i < 5; i++) k.box(0, jy - 0.75, cj - 0.35 - i * 0.42, 1.25, 2.6, 0.38, { bevel: 0.03 }); });
      k.steel('#3b4043', 0.3).cyl([-0.55, jy + 0.75, cj - 4.4], [0.55, jy + 0.75, cj - 4.4], 0.42, 0.42, 16, { caps: true }); k.steel('#365f78', 0.2).box(0, jy + 0.65, cj - 3.4, 1.1, 0.8, 0.8, { bevel: 0.04 });
      k.hit(null, () => { k.steel('#3f4446', 0.2); for (const x of [-0.16, 0.16]) { k.tube([[x, th - 0.1, -0.2], [x * 0.6, P(bays * 0.42, 2)[1], P(bays * 0.42, 2)[2]]], 0.035, 5); k.tube([[x, th - 0.05, -0.2], [x * 0.6, P(bays * 0.8, 2)[1], P(bays * 0.8, 2)[2]]], 0.035, 5); k.tube([[x * 3, th - 0.1, 0.2], [x * 4.4, jy + 0.2, cj - 1.2]], 0.045, 5); } });
      for (const f of [0.42, 0.8]) k.ccyl([0, th, 0], P(bays * f, 2), 0.05, 0.05, 3); k.ccyl([0, th, 0], [0, jy + 0.3, cj - 1.2], 0.1, 0.1, 3);
      // Cab under the jib
      k.at(1.65, 0.35, -0.9, () => { k.steel('#e7e6e0', w * 0.5); k.box(0, -0.95, 0, 1.25, 0.18, 1.7, { bevel: 0.03 }); k.box(0, 1.08, 0, 1.3, 0.12, 1.8, { bevel: 0.03 }); k.box(0, 0, 0.82, 1.25, 1.95, 0.07); for (const x of [-0.6, 0.6]) for (const z of [-0.82, 0.8]) k.box(x, 0.05, z, 0.06, 2, 0.06); for (const x of [-0.6, 0.6]) k.box(x, -0.55, 0, 0.05, 0.75, 1.6); k.box(0, -0.6, -0.83, 1.2, 0.5, 0.05); k.hit('glass', () => { k.use(k.s.glass); const uv: [P2, P2, P2, P2] = [[0, 0], [1, 0], [1, 1], [0, 1]]; k.quad([-0.58, -0.36, -0.84], [-0.58, 1.02, -0.84], [0.58, 1.02, -0.84], [0.58, -0.36, -0.84], { uv }); for (const x of [-0.6, 0.6]) k.quad([x, -0.18, -0.8], [x, 1.02, -0.8], [x, 1.02, 0.78], [x, -0.18, 0.78], { uv }); }); k.matte('#1c1d20').box(0, -0.25, 0.25, 0.5, 0.9, 0.5, { bevel: 0.08 }); });
      // Trolley, ropes, hook block and load
      const tz = -1 - J * p.n('trolley'), drop = Math.min(p.n('hook'), H - 3);
      k.at(0, jy - 0.12, tz, () => {
        k.steel('#454b4f', 0.35).box(0, 0, 0, 1.5, 0.16, 1.3, { bevel: 0.02 });
        k.hit(null, () => { k.steel('#2b2d2f', 0.2); for (const [a, b] of [[-0.3, 0.25], [0.3, 0.25], [-0.3, -0.25], [0.3, -0.25]]) k.cyl([a, 0, b], [a * 0.7, -drop, b * 0.6], 0.014, 0.014, 4); }); k.ccyl([0, 0, 0], [0, -drop, 0], 0.12, 0.12, 4);
        k.steel(css, w).box(0, -drop - 0.3, 0, 0.66, 0.65, 0.34, { bevel: 0.05 }); k.detail(60, () => { for (const s of [1, -1]) k.at(0, -drop - 0.3, 0, () => k.decal('hazard', 0, 0, 0.6, 0.3, { z: 0.18 }), s > 0 ? 0 : 180); }); k.steel('#3a3d3f', 0.5).tube([[0, -drop - 0.6, 0], [0, -drop - 0.85, 0], [0.16, -drop - 1.02, 0], [0.02, -drop - 1.2, 0], [-0.17, -drop - 1.08, 0]], 0.05, 8, { caps: true });
        const kind = p.s('load'), hy = -drop - 1.15;
        if (kind === 'beams') { const y = hy - 2.6; k.hit(null, () => { k.steel('#2b2d2f', 0.2); for (const x of [-1.6, 1.6]) for (const z of [-0.24, 0.24]) k.cyl([0, hy, 0], [x, y + 0.2, z], 0.01, 0.01, 4); }); k.at(0, y, 0, () => { for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) k.steel('#8b4a36', 0.45).ibeam([-3, j * 0.26, (i - 1) * 0.2], [3, j * 0.26, (i - 1) * 0.2], 0.24, 0.18); }, k.r(-20, 20)); }
        if (kind === 'bucket') k.at(0, hy - 2, 0, () => { k.steel('#3f6276', 0.35).lathe([[0.16, 0], [0.62, 0.8], [0.62, 1.4], [0.58, 1.4], [0.58, 0.85]], 18); for (const s of [-1, 1]) k.beam([s * 0.6, 1.35, 0], [0, 2, 0], 0.05); });
      });
      if (p.b('lights')) { k.use(k.s.lamp('#ff2a1a', 7)).hit(null, () => { k.box(0, th + 0.25, 0, 0.18, 0.26, 0.18, { bevel: 0.04 }); k.box(0, P(bays, 2)[1] + 0.2, P(bays, 2)[2], 0.16, 0.22, 0.16, { bevel: 0.04 }); k.box(0, jy + 0.7, cj, 0.16, 0.22, 0.16, { bevel: 0.04 }); }); flood(k, 1, 0.2, -1.3, 0, 60, true, 0.5, COOL, { power: 120, range: H * 1.6 + 20 }); }
      // Name board on the counter jib
      k.at(0.98, jy + 0.75, cj * 0.55, () => { k.steel('#27343f', 0.1).box(0, 0, 0, 4.6, 1.15, 0.05); k.decal('logo2', 0, 0, 4.2, 0.95, { z: 0.035 }); }, 90); k.at(-0.98, jy + 0.75, cj * 0.55, () => { k.steel('#27343f', 0.1).box(0, 0, 0, 4.6, 1.15, 0.05); k.decal('logo2', 0, 0, 4.2, 0.95, { z: 0.035 }); }, -90);
    }, p.n('angle'));
  },
});

const mezz = prefab({
  id: 'mezzanine', en: 'Steel mezzanine', tr: 'Çelik asma kat', cat: 'industrial', tags: ['indoor', 'warehouse'],
  params: [num('bays_x', 'Bays along x (4 m)', 'X yönü aks (4 m)', 3, 1, 10), num('bays_z', 'Bays along z (4 m)', 'Z yönü aks (4 m)', 2, 1, 8), num('height', 'Height (m)', 'Yükseklik (m)', 3.4, 2.4, 7, 0.1), select('floor', 'Floor', 'Zemin', 'grating', [['grating', 'Grating', 'Izgara'], ['plate', 'Chequer plate', 'Baklavalı sac'], ['plank', 'Timber', 'Ahşap']]), bool('stair', 'Stair', 'Merdiven', true), bool('lights', 'Lights', 'Işıklar', true), color('color', 'Steel colour', 'Çelik rengi', '#2f5f86'), wear(0.15), seed(1)],
  tex: (p) => (p.s('floor') === 'plate' ? [...TEX.plate, ...TEX.conc] : p.s('floor') === 'plank' ? [...TEX.plank, ...TEX.conc] : [...TEX.conc]),
  build(k, p) {
    const nx = p.n('bays_x'), nz = p.n('bays_z'), H = p.n('height'), css = p.s('color'), w = p.n('wear'), B = 4, L = nx * B, D = nz * B, X = (i: number) => i * B - L / 2, Z = (j: number) => j * B - D / 2;
    k.solid = 'metal';
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { k.steel(css, w).box(X(i), H / 2 - 0.1, Z(j), 0.16, H - 0.4, 0.16, { bevel: 0.012 }); k.box(X(i), 0.012, Z(j), 0.34, 0.024, 0.34); k.detail(60, () => { for (const a of [0, 90, 180, 270]) k.at(X(i), 0, Z(j), () => k.decal('hazard', 0, 0.55, 0.15, 0.9, { z: 0.083 }), a); }); }
    for (let i = 0; i <= nx; i++) k.steel(css, w).ibeam([X(i), H - 0.2, Z(0) - 0.08], [X(i), H - 0.2, Z(nz) + 0.08], 0.3, 0.15);
    for (let j = 0; j <= nz * 4; j++) { const z = Z(0) + j; k.metal('#a4aaac', w * 0.5); k.hit(null, () => k.channel([X(0), H - 0.13, z], [X(nx), H - 0.13, z], 0.18, 0.06, [0, 1, 0], 0.006)); }
    for (const j of [0, nz]) k.steel(css, w).ibeam([X(0) - 0.08, H - 0.2, Z(j)], [X(nx) + 0.08, H - 0.2, Z(j)], 0.3, 0.15);
    for (let i = 0; i < nx; i += 2) k.hit(null, () => { k.steel(css, w); k.beam([X(i), 0.3, Z(0)], [X(i + 1), H - 0.5, Z(0)], 0.05); k.beam([X(i + 1), 0.3, Z(0)], [X(i), H - 0.5, Z(0)], 0.05); });
    const f = p.s('floor');
    if (f === 'plank') k.hit('wood', () => { for (let i = 0; i < Math.round(D / 0.24); i++) plank(k, k.r(0.8, 1)).box(0, H + 0.0, Z(0) + (i + 0.5) * 0.24, L, 0.045, 0.232); });
    else { if (f === 'plate') chequer(k); else k.use(k.s.grating); k.hit(null, () => k.quad([X(0), H + 0.01, Z(nz)], [X(nx), H + 0.01, Z(nz)], [X(nx), H + 0.01, Z(0)], [X(0), H + 0.01, Z(0)], { align: true, back: f === 'plate' })); k.cbox(0, H - 0.02, 0, L, 0.06, D); }
    const gate = p.b('stair') ? X(nx) - 1.3 : X(nx) + 0.05, y = H + 0.02, e = 0.05;
    railing(k, [[gate, y, Z(nz) - e], [X(0) + e, y, Z(nz) - e], [X(0) + e, y, Z(0) + e], [X(nx) - e, y, Z(0) + e], [X(nx) - e, y, Z(nz) - e]], { css: '#d8b021', wear: w });
    if (p.b('stair')) steelStair(k, [X(nx) - 0.7, 0, Z(nz) + 0.1 + H * 1.15], [X(nx) - 0.7, y, Z(nz)], 1, { css, wear: w });
    if (p.b('lights')) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) highbay(k, X(i) + 2, H - 0.3, Z(j) + 2, 0.05, true, WARM, 0.7);
    k.at(X(0) + 0.1, 0, Z(nz) + 0.09, () => sign(k, 'n1', 0, H * 0.62, 0.3));
    for (let i = 0; i < nx; i++) k.opening(X(i) + B / 2, H * 0.44, Z(nz), B - 0.5, H * 0.76); k.opening(X(0), H * 0.44, Z(0) + B / 2, B - 0.5, H * 0.76, 90);
  },
});

export const steelwork = [rack, pipeBridge, conveyor, truss, scaffold, towerCrane, mezz];
