// Bridges. All of them run along x with the deck level given above y = 0.
import { clamp, lerp, type Kit, type P2, type P3 } from './kit';
import { bool, color, num, prefab, seed, select, wear } from './define';
import { asphalt, brick, conc, concSlab, footing, ladder, pipe, plank, railing, redBrick, SODIUM, streaks, TEX } from './parts';
import { rails } from './rail';

/** Road surface with markings, kerbs and expansion joints from x0 to x1 at level y. */
function road(k: Kit, x0: number, x1: number, y: number, w: number, o: { lanes?: number; joint?: number } = {}): void {
  const L = x1 - x0, c = (x0 + x1) / 2, n = Math.max(1, Math.round(L / 60));
  k.hit(null, () => { asphalt(k, 0.92); for (let i = 0; i < n; i++) k.quad([x0 + i * L / n, y, w / 2], [x0 + (i + 1) * L / n, y, w / 2], [x0 + (i + 1) * L / n, y, -w / 2], [x0 + i * L / n, y, -w / 2], { align: true }); });
  k.hit('concrete', () => { conc(k, 0.88); for (const s of [-1, 1]) k.box(c, y + 0.09, s * (w / 2 + 0.15), L, 0.22, 0.3, { bevel: 0.03, align: true }); });
  k.detail(260, () => {
    const lanes = o.lanes ?? Math.max(2, Math.round(w / 3.6)), lw = w / lanes;
    for (let i = 1; i < lanes; i++) for (let x = x0 + 2; x < x1 - 4; x += 9) k.floor('line', x + 1.5, y, -w / 2 + i * lw, 3, 0.15, 0, 0.8);
    for (const s of [-1, 1]) for (let x = x0; x < x1 - 1; x += 12) k.floor('line', Math.min(x + 6, x1 - 6), y, s * (w / 2 - 0.3), 12, 0.15, 0, 0.75);
  });
  if (o.joint) k.detail(140, () => { k.steel('#3d3f40', 0.5); for (let x = x0 + o.joint!; x < x1 - 1; x += o.joint!) k.box(x, y + 0.004, 0, 0.3, 0.012, w); });
}
function lampPost(k: Kit, x: number, y: number, z: number, h: number, on: boolean, side: number, light: boolean): void {
  k.at(x, y, z, () => { k.hit('metal', () => { k.metal('#7f8688', 0.1).cyl([0, 0, 0], [0, h, 0], 0.09, 0.055, 8); k.tube([[0, h - 0.1, 0], [0, h + 0.25, -side * 0.5], [0, h + 0.35, -side * 1.6]], 0.04, 6); }); k.hit(null, () => { k.steel('#4e5558', 0.1).box(0, h + 0.36, -side * 1.95, 0.24, 0.1, 0.8, { bevel: 0.03 }); if (on) k.use(k.s.lamp(SODIUM, 8)); else k.metal('#cfd3d3', 0); k.box(0, h + 0.305, -side * 2, 0.17, 0.015, 0.55); }); if (on && light) k.light({ type: 'spot', pos: [0, h + 0.25, -side * 2], dir: [0, -1, 0], color: SODIUM, intensity: 16, range: h * 3, angle: 110, bake: true }); });
}

const suspension = prefab({
  id: 'suspension_bridge', en: 'Suspension bridge', tr: 'Asma köprü', cat: 'structure', tags: ['bridge', 'landmark', 'large', 'dive'],
  params: [num('span', 'Main span (m)', 'Ana açıklık (m)', 320, 80, 900, 10), num('side', 'Side spans (m)', 'Yan açıklık (m)', 100, 20, 300, 10), num('deck', 'Deck height (m)', 'Tabliye yüksekliği (m)', 38, 8, 90), num('width', 'Roadway (m)', 'Yol genişliği (m)', 15, 7, 32, 0.5), num('sag', 'Cable sag', 'Kablo sehimi', 0.105, 0.06, 0.16, 0.005), num('truss', 'Truss depth (m)', 'Kafes yüksekliği (m)', 6, 3, 10, 0.5), num('water', 'Towers go down (m)', 'Kule aşağı uzanma (m)', 6, 0, 60), color('color', 'Colour', 'Renk', '#a4392b'), wear(0.16), bool('lights', 'Lights', 'Işıklar', true), seed(1)],
  tex: [...TEX.asphalt, ...TEX.conc, ...TEX.slab],
  build(k, p) {
    const S = p.n('span'), E = p.n('side'), Y = p.n('deck'), W = p.n('width'), css = p.s('color'), w = p.n('wear'), on = p.b('lights'), D = p.n('truss'), dep = p.n('water'), X = S / 2, sag = S * p.n('sag'), top = Y + sag + 4, zc = W / 2 + 2.2, tot = X + E;
    k.solid = 'metal';
    // Towers: two hollow legs tapering up, portal braces stepped like Deco setbacks, X bracing below the deck
    for (const s of [-1, 1]) {
      const x = s * X, base = 5, tw = clamp(S * 0.012, 2.4, 7);
      k.hit('concrete', () => { concSlab(k, 0.86).box(x, 4 - (dep + 4) / 2, 0, tw * 3.4, dep + 4, zc * 2 + tw * 3.2, { bevel: 0.35, align: true }); conc(k, 0.8).box(x, 4.35, 0, tw * 2.6, 0.9, zc * 2 + tw * 2.4, { bevel: 0.1 }); for (const q of [0, 180]) k.at(x, 0, 0, () => { streaks(k, -zc, zc, 4, 3.4, { z: tw * 1.7, density: 0.9 }); }, q + 90); });
      const steps = 4; for (const z of [-1, 1]) for (let i = 0; i < steps; i++) { const a = lerp(base, top, i / steps), b = lerp(base, top, (i + 1) / steps), q = 1 - i * 0.09; k.steel(css, w).box(x, (a + b) / 2, z * zc, tw * q, b - a, tw * 0.72 * q, { bevel: tw * 0.05 }); k.box(x, (a + b) / 2, z * zc, tw * q * 1.06, b - a - tw * 0.4, tw * 0.44 * q, { bevel: tw * 0.02 }); k.box(x, (a + b) / 2, z * zc, tw * q * 0.62, b - a - tw * 0.4, tw * 0.78 * q, { bevel: tw * 0.02 }); k.box(x, b - 0.1, z * zc, tw * q * 1.12, 0.7, tw * 0.84 * q, { bevel: 0.08 }); }
      const brs = Math.max(2, Math.round((top - Y - 9) / 16)); for (let i = 0; i < brs; i++) { const y = lerp(Y + 9, top - 2, (i + 1) / brs), h = tw * (i === brs - 1 ? 1.5 : 1.1); k.steel(css, w).box(x, y - h / 2, 0, tw * 0.62, h, zc * 2 - tw * 0.6, { bevel: 0.08 }); k.detail(300, () => { k.steel(css, w + 0.05); for (let q = -3; q <= 3; q++) k.box(x, y - h / 2, q * zc * 0.24, tw * 0.68, h * 0.72, 0.16); }); for (const z of [-1, 1]) k.at(x, y - h, z * (zc - tw * 0.36), () => k.poly([[0, 0], [z * -tw * 0.9, 0], [0, -tw * 0.9]], [], tw * 0.5), -90); }
      // Bracing under the deck
      const lo = base, hi = Y - D - 0.6; if (hi - lo > 7) { const m = Math.max(1, Math.round((hi - lo) / (zc * 1.7))); k.steel(css, w); for (let i = 0; i < m; i++) { const a = lerp(lo, hi, i / m), b = lerp(lo, hi, (i + 1) / m); k.beam([x, a, -zc], [x, b, zc], tw * 0.34, tw * 0.34); k.beam([x, a, zc], [x, b, -zc], tw * 0.34, tw * 0.34); k.box(x, b, 0, tw * 0.42, tw * 0.42, zc * 2); } }
      k.steel(css, w); for (const z of [-1, 1]) { k.box(x, top + 0.5, z * zc, tw * 1.2, 1, tw * 0.9, { bevel: 0.2 }); if (on) k.use(k.s.lamp('#ff2a1a', 7)).hit(null, () => k.box(x, top + 1.5, z * zc, 0.5, 0.7, 0.5, { bevel: 0.1 })); }
      k.at(x + s * tw * 0.56, 0, zc, () => ladder(k, 0, base, top, 0, { cage: true, css, wear: w, far: 60 }), s * 90);
      k.opening(x, Y + 1 + (Math.min(top - Y - 4, 14)) * 0.5, 0, W - 1, Math.min(top - Y - 6, 13), 90); if (brs > 1) { const a = lerp(Y + 9, top - 2, (brs - 1) / brs), b = top - 2 - tw * 1.5; k.opening(x, (a + b) / 2, 0, zc * 2 - tw * 1.6, Math.max(1.4, b - a - 1), 90); }
    }
    // Main cables: parabola in the main span, straight-ish back stays to the anchorage
    const low = Y + 3.2, cr = clamp(S * 0.0011, 0.16, 0.5), cable = (x: number): number => { const a = Math.abs(x); if (a <= X) return low + (top - low) * (a / X) ** 2; const t = (a - X) / E; return lerp(top, Y - 1.5, t) - 4 * t * (1 - t) * E * 0.035; };
    const nc = Math.round(clamp(S / 9, 16, 60)), ns = Math.max(6, Math.round(E / 14));
    for (const z of [-zc, zc]) {
      k.steel(css, w * 0.6); const pts: P3[] = []; for (let i = 0; i <= ns; i++) { const x = -tot + (i / ns) * E; pts.push([x, cable(x), z]); } for (let i = 1; i < nc; i++) { const x = -X + (i / nc) * S; pts.push([x, cable(x), z]); } for (let i = 0; i <= ns; i++) { const x = X + (i / ns) * E; pts.push([x, cable(x), z]); } k.tube(pts, cr, 10);
      k.hit(null, () => { k.metal('#a8adad', 0.1); for (const s of [-0.55, 0.55]) k.tube(pts.map((q): P3 => [q[0], q[1] + 1.1, q[2] + s]), 0.016, 3); });
      k.detail(170, () => { k.metal('#a8adad', 0.1); for (let i = 0; i < pts.length; i += 1) for (const s of [-0.55, 0.55]) k.beam([pts[i][0], pts[i][1], pts[i][2]], [pts[i][0], pts[i][1] + 1.12, pts[i][2] + s], 0.02, 0.02, { caps: false }); });
    }
    // Hangers in pairs with cable bands
    const step = clamp(S / 34, 6, 14), nh = Math.floor(S / 2 / step), hang = (x: number, z: number): void => { const y = cable(x), y0 = Y + 0.6; if (y - y0 < 0.6) return; k.steel(css, w * 0.6); k.hit(null, () => { for (const q of [-0.22, 0.22]) k.cyl([x + q, y0, z], [x + q, y, z], 0.035, 0.035, 4); k.cyl([x - 0.45, cable(x - 0.45), z], [x + 0.45, cable(x + 0.45), z], cr * 1.25, cr * 1.25, 10, { caps: true }); }); k.cbox(x, (y + y0) / 2, z, 0.5, y - y0, 0.08); };
    for (const z of [-zc, zc]) { for (let i = -nh; i <= nh; i++) if (Math.abs(i * step) < X - 3) hang(i * step, z); for (let i = 1; i * step < E - 4; i++) for (const s of [-1, 1]) hang(s * (X + i * step), z); }
    // Stiffening truss and floor beams
    const nb = Math.round((tot * 2) / Math.max(D * 1.15, 6)), bl = (tot * 2) / nb, yb = Y - 0.9 - D, yt = Y - 0.55;
    k.steel(css, w); for (const z of [-zc, zc]) { k.hit('metal', () => { const c = clamp(D * 0.085, 0.3, 0.7); for (const y of [yb, yt]) for (let i = 0; i < nb; i += 6) { const a = -tot + i * bl, b = Math.min(tot, a + 6 * bl); k.box((a + b) / 2, y, z, b - a, c, c * 0.9, { bevel: 0.03, skip: '-x+x' }); } for (let i = 0; i <= nb; i++) { const x = -tot + i * bl; k.box(x, (yb + yt) / 2, z, 0.26, D - 0.3, 0.3, { skip: '-y+y' }); if (i < nb) k.beam([x, i % 2 ? yt : yb, z], [x + bl, i % 2 ? yb : yt, z], 0.3, 0.34, { caps: false }); } }); }
    for (let i = 0; i <= nb; i++) { const x = -tot + i * bl; k.steel(css, w).box(x, yt - 0.15, 0, 0.34, 0.9, zc * 2, { skip: '-z+z' }); k.box(x, yb, 0, 0.3, 0.36, zc * 2, { skip: '-z+z' }); if (i < nb) { k.beam([x, yb, i % 2 ? -zc : zc], [x + bl, yb, i % 2 ? zc : -zc], 0.2, 0.2, { caps: false }); } if (i % 2 === 0) { k.beam([x, yb, -zc], [x, yt - 0.5, 0], 0.2, 0.2, { caps: false }); k.beam([x, yb, zc], [x, yt - 0.5, 0], 0.2, 0.2, { caps: false }); } }
    if (D > 3.6) for (const x of [-X * 0.5, 0, X * 0.5]) for (const z of [-1, 1]) k.opening(x + bl * 0.5, (yb + yt) / 2, z * zc * 0.5, zc * 0.7, D * 0.42, 90);
    k.hit('concrete', () => { conc(k, 0.7); const n = Math.round(tot / 20); for (let i = 0; i < n; i++) k.box(-tot + (i + 0.5) * tot * 2 / n, Y - 0.14, 0, tot * 2 / n, 0.26, W + 1, { align: true, skip: '+y' }); });
    road(k, -tot, tot, Y, W, { joint: X }); 
    k.hit('metal', () => { for (const s of [-1, 1]) { k.metal('#8f9698', w); for (const y of [0.45, 0.8]) k.box(0, Y + y, s * (W / 2 + 0.12), tot * 2, 0.16, 0.06, { skip: '-x+x' }); k.steel(css, w); k.box(0, Y + 1.25, s * (zc - 0.35), tot * 2, 0.08, 0.08, { skip: '-x+x' }); k.box(0, Y - 0.05, s * ((W / 2 + zc) / 2 + 0.1), tot * 2, 0.1, zc - W / 2, { skip: '-x+x' }); } });
    k.detail(200, () => { for (const s of [-1, 1]) { k.metal('#8f9698', w); for (let x = -tot + 1; x < tot; x += 4) k.box(x, Y + 0.5, s * (W / 2 + 0.17), 0.08, 0.8, 0.06, { skip: '-y' }); k.steel(css, w); for (let x = -tot + 1; x < tot; x += 2.4) k.box(x, Y + 0.65, s * (zc - 0.35), 0.06, 1.2, 0.06, { skip: '-y+y' }); } }); k.detail(70, () => { k.steel(css, w); for (const s of [-1, 1]) for (const y of [0.4, 0.8]) k.box(0, Y + y, s * (zc - 0.35), tot * 2, 0.03, 0.03, { skip: '-x+x' }); });
    { const n = Math.round(tot * 2 / 36); for (let i = 0; i < n; i++) for (const s of [-1, 1]) lampPost(k, -tot + (i + 0.5) * tot * 2 / n, Y, s * (zc - 0.7), 9, on, s, (i + (s > 0 ? 1 : 0)) % 2 === 0); }
    // Anchor blocks
    k.hit('concrete', () => { for (const s of [-1, 1]) { concSlab(k, 0.88); const yy = Y - 0.3; k.at(s * (tot + 7), 0, 0, () => { k.poly(s > 0 ? [[-8, -dep], [12, -dep], [12, yy], [-5, yy], [-8, yy * 0.62]] : [[-12, -dep], [8, -dep], [8, yy * 0.62], [5, yy], [-12, yy]], [], zc * 2 + 3.4, { bevel: 0.2 }); for (const q of [1, -1]) k.at(0, 0, 0, () => { streaks(k, -7, 9, yy, yy * 0.5, { z: zc + 1.7, density: 0.9 }); footing(k, -7, 11, 0, 1.6, { z: zc + 1.7 }); }, q > 0 ? 0 : 180); }); road(k, s > 0 ? tot : -tot - 19, s > 0 ? tot + 19 : -tot, Y, W); } });
  },
});

const arch = prefab({
  id: 'arch_bridge', en: 'Steel arch bridge', tr: 'Çelik kemer köprü', cat: 'structure', tags: ['bridge', 'landmark', 'dive'],
  params: [num('span', 'Span (m)', 'Açıklık (m)', 90, 30, 260, 5), num('rise', 'Rise (m)', 'Kemer yüksekliği (m)', 22, 6, 70), num('deck', 'Deck height (m)', 'Tabliye yüksekliği (m)', 14, 3, 60), num('through', 'Deck position (0 top, 1 bottom)', 'Tabliye konumu (0 üst, 1 alt)', 0.7, 0, 1, 0.1), num('width', 'Roadway (m)', 'Yol genişliği (m)', 8, 4, 20, 0.5), select('use', 'Carries', 'Taşıdığı', 'road', [['road', 'Road', 'Yol'], ['rail', 'Railway', 'Demiryolu']]), color('color', 'Colour', 'Renk', '#4c6a62'), wear(0.35), seed(1)],
  tex: (p) => [...TEX.conc, ...TEX.slab, ...(p.s('use') === 'rail' ? [...TEX.plank] : TEX.asphalt)],
  build(k, p) {
    const S = p.n('span'), R = Math.min(p.n('rise'), S * 0.5), Y = p.n('deck'), W = p.n('width'), css = p.s('color'), w = p.n('wear'), y0 = Y - R * (1 - p.n('through')), zc = W / 2 + 0.9, n = Math.max(8, Math.round(S / 6)), h0 = 1 + S * 0.014, X = S / 2;
    const yc = (x: number, up: 0 | 1): number => { const t = 1 - (x / X) ** 2; return Math.max(0.2, y0) + R * t + (up ? h0 * (1.35 - 0.35 * t) * 1.6 : 0); };
    k.solid = 'metal';
    const xs = Array.from({ length: n + 1 }, (_, i) => -X + (i / n) * S), c = 0.28 + S * 0.0022;
    for (const z of [-zc, zc]) for (let i = 0; i < n; i++) { const a = xs[i], b = xs[i + 1]; k.steel(css, w); k.beam([a, yc(a, 0), z], [b, yc(b, 0), z], c, c); k.beam([a, yc(a, 1), z], [b, yc(b, 1), z], c, c); k.beam([a, yc(a, 0), z], [a, yc(a, 1), z], c * 0.6, c * 0.6, { caps: false }); if (a < 0) k.beam([a, yc(a, 1), z], [b, yc(b, 0), z], c * 0.55, c * 0.55, { caps: false }); else k.beam([a, yc(a, 0), z], [b, yc(b, 1), z], c * 0.55, c * 0.55, { caps: false }); }
    // Cross bracing between the ribs wherever it does not block the deck
    for (let i = 0; i <= n; i++) for (const up of [0, 1] as const) { const x = xs[i], y = yc(x, up); if (y > Y - 1.6 && y < Y + 5.2) continue; k.steel(css, w).beam([x, y, -zc], [x, y, zc], c * 0.62, c * 0.62, { caps: false }); if (i < n) { const x2 = xs[i + 1], y2 = yc(x2, up); if (y2 > Y - 1.6 && y2 < Y + 5.2) continue; k.beam([x, y, -zc], [x2, y2, zc], c * 0.4, c * 0.4, { caps: false }); k.beam([x, y, zc], [x2, y2, -zc], c * 0.4, c * 0.4, { caps: false }); } }
    // Hangers above the deck, spandrel columns below
    for (let i = 1; i < n; i++) for (const z of [-zc, zc]) { const x = xs[i], lo = yc(x, 0), hi = yc(x, 1); k.steel(css, w); if (lo > Y + 0.8) k.beam([x, Y - 0.4, z], [x, lo, z], 0.14, 0.14, { caps: false }); else if (hi < Y - 1) { k.box(x, (hi + Y - 0.6) / 2, z, c * 0.8, Y - 0.6 - hi, c * 0.8, { skip: '-y+y' }); if (z > 0 && Y - hi > 4) { k.beam([x, hi, -zc], [x, Y - 0.9, zc], 0.12, 0.12, { caps: false }); k.beam([x, hi, zc], [x, Y - 0.9, -zc], 0.12, 0.12, { caps: false }); } } }
    // Deck grid
    const over = 8, dx = X + over, m = Math.round(dx * 2 / 3); for (let i = 0; i <= m; i++) k.steel(css, w).box(-dx + i * dx * 2 / m, Y - 0.62, 0, 0.24, 0.7, zc * 2 + 0.5, { skip: '-z+z' }); for (const z of [-zc, -zc * 0.4, zc * 0.4, zc]) k.steel(css, w).box(0, Y - 0.5, z, dx * 2, 0.6, 0.28, { skip: '-x+x' });
    if (p.s('use') === 'road') { k.hit('concrete', () => conc(k, 0.72).box(0, Y - 0.12, 0, dx * 2, 0.22, W + 0.8, { align: true, skip: '+y' })); road(k, -dx, dx, Y, W); for (const s of [-1, 1]) railing(k, [[-dx, Y, s * (zc - 0.35)], [dx, Y, s * (zc - 0.35)]], { css, wear: w, every: 2, toe: false, far: 160 }); }
    else { k.hit('wood', () => { for (let x = -dx + 0.3; x < dx; x += 0.62) plank(k, k.r(0.5, 0.7)).box(x, Y - 0.08, 0, 0.24, 0.2, Math.min(W, 3.2)); }); k.at(0, Y + 0.02, 0, () => rails(k, -dx, dx, 0)); for (const s of [-1, 1]) { k.hit(null, () => { k.use(k.s.grating); k.quad([-dx, Y, s * W / 2 * 0.72 + 0.45], [dx, Y, s * W / 2 * 0.72 + 0.45], [dx, Y, s * W / 2 * 0.72 - 0.45], [-dx, Y, s * W / 2 * 0.72 - 0.45], { align: true }); }); railing(k, [[-dx, Y, s * (zc - 0.35)], [dx, Y, s * (zc - 0.35)]], { css, wear: w, every: 2, toe: false, far: 160 }); } }
    // Skewbacks, abutments
    k.hit('concrete', () => { for (const s of [-1, 1]) { concSlab(k, 0.88); const b = Math.max(0.2, y0); k.box(s * (X + 1.4), b * 0.5 - 0.6, 0, 5, b + 2.4, zc * 2 + 2.6, { bevel: 0.15, align: true }); if (Y > b + 2.5) k.box(s * (X + over - 0.6), Y / 2 - 0.6, 0, 2.6, Y + 0.4, zc * 2 + 1.4, { bevel: 0.12, align: true }); for (const q of [1, -1]) k.at(s * (X + 1.4), 0, 0, () => { streaks(k, -2.4, 2.4, b + 0.6, Math.min(4, b + 0.6), { z: zc + 1.3, density: 1 }); footing(k, -2.5, 2.5, 0, 1, { z: zc + 1.3 }); }, q > 0 ? 0 : 180); } });
    k.detail(120, () => { k.steel(css, w + 0.1); for (const z of [-1, 1]) for (let i = 0; i <= n; i++) for (const up of [0, 1] as const) k.box(xs[i], yc(xs[i], up), z * (zc + c * 0.52), c * 2.8, c * 1.9, 0.03); });
    const mid = yc(0, 0); if (mid - Y > 6) { k.opening(-X * 0.35, Y + 3, 0, W - 0.6, 5, 90); k.opening(0, (mid + Y) / 2, zc, S / n - 0.7, Math.min(9, mid - Y - 2)); } if (Y - Math.max(0.2, y0) > 4) k.opening(0, Y * 0.42, 0, S * 0.45, Math.max(1.5, Math.min(Y * 0.7, Y - 2)));
    if (h0 * 1.6 > 1.9) k.opening(xs[1], (yc(xs[1], 0) + yc(xs[1], 1)) / 2, 0, zc * 1.5, Math.max(1.2, h0 * 1.1), 90);
  },
});

const trussBridge = prefab({
  id: 'truss_bridge', en: 'Truss bridge', tr: 'Kafes köprü', cat: 'structure', tags: ['bridge', 'railway', 'gap'],
  params: [num('spans', 'Spans', 'Açıklık sayısı', 3, 1, 10), num('span', 'Span (m)', 'Açıklık (m)', 32, 12, 90), num('height', 'Deck height (m)', 'Tabliye yüksekliği (m)', 16, 3, 70), num('truss', 'Truss height (m)', 'Kafes yüksekliği (m)', 6.5, 3, 14, 0.5), num('width', 'Width (m)', 'Genişlik (m)', 5.4, 3.6, 14, 0.2), select('position', 'Truss', 'Kafes', 'through', [['through', 'Above the deck', 'Tabliye üstünde'], ['deck', 'Below the deck', 'Tabliye altında']]), select('use', 'Carries', 'Taşıdığı', 'rail', [['rail', 'Railway', 'Demiryolu'], ['road', 'Road', 'Yol'], ['open', 'Nothing left', 'Sökülmüş']]), select('piers', 'Piers', 'Ayaklar', 'trestle', [['trestle', 'Steel trestle', 'Çelik kule ayak'], ['stone', 'Stone', 'Taş'], ['concrete', 'Concrete', 'Beton'], ['none', 'None', 'Yok']]), color('color', 'Colour', 'Renk', '#6e4a3c'), wear(0.6), seed(1)],
  tex: (p) => [...TEX.conc, ...TEX.slab, ...TEX.plank, ...(p.s('use') === 'road' ? TEX.asphalt : []), ...(p.s('piers') === 'stone' ? TEX.brick : [])],
  build(k, p) {
    const n = p.n('spans'), S = p.n('span'), Y = p.n('height'), T = p.n('truss'), W = p.n('width'), css = p.s('color'), w = p.n('wear'), thr = p.s('position') === 'through', use = p.s('use'), pier = p.s('piers'), L = n * S, zc = W / 2, c = 0.22 + S * 0.0035, bays = Math.max(4, Math.round(S / (T * 0.9) / 2) * 2), y0 = thr ? Y - 0.5 : Y - 0.7 - T, y1 = y0 + T, bl = S / bays;
    k.solid = 'metal';
    for (let i = 0; i < n; i++) {
      const x0 = -L / 2 + i * S + 0.15, len = S - 0.3, X = (j: number) => x0 + (j / bays) * len;
      for (const z of [-zc, zc]) {
        k.steel(css, w * k.r(0.8, 1.2));
        k.box(x0 + len / 2, y0, z, len, c * 1.2, c, { bevel: 0.02 }); k.box(x0 + len / 2, y1, z, len - (thr ? bl * 2 : 0) + c, c * 1.2, c * 1.1, { bevel: 0.02 });
        if (thr) { k.beam([X(0), y0, z], [X(1), y1, z], c * 1.1, c * 1.2); k.beam([X(bays), y0, z], [X(bays - 1), y1, z], c * 1.1, c * 1.2); }
        for (let j = thr ? 1 : 0; j <= bays - (thr ? 1 : 0); j++) k.box(X(j), (y0 + y1) / 2, z, c * 0.7, T, c * 0.62, { skip: '-y+y' });
        for (let j = thr ? 1 : 0; j < bays - (thr ? 1 : 0); j++) { const up = j < bays / 2; k.beam([X(j), up ? y1 : y0, z], [X(j + 1), up ? y0 : y1, z], c * 0.55, c * 0.5, { caps: false }); }
      }
      for (let j = 0; j <= bays; j++) { k.steel(css, w).box(X(j), y0 + 0.02, 0, c * 0.8, c * 2, W, { skip: '-z+z' }); if (!thr || (j > 0 && j < bays)) { k.box(X(j), y1, 0, c * 0.6, c * 0.9, W, { skip: '-z+z' }); if (thr) { for (const z of [-1, 1]) k.beam([X(j), y1 - 0.1, z * (zc - 1)], [X(j), y1 - 1.0, z * zc], c * 0.4, c * 0.4, { caps: false }); } } if (j < bays) { k.beam([X(j), y0, -zc], [X(j + 1), y0, zc], c * 0.35, c * 0.35, { caps: false }); k.beam([X(j), y0, zc], [X(j + 1), y0, -zc], c * 0.35, c * 0.35, { caps: false }); if (!thr || (j > 0 && j < bays - 1)) { k.beam([X(j), y1, -zc], [X(j + 1), y1, zc], c * 0.35, c * 0.35, { caps: false }); k.beam([X(j), y1, zc], [X(j + 1), y1, -zc], c * 0.35, c * 0.35, { caps: false }); } } }
      k.detail(100, () => { k.steel(css, clamp(w + 0.12, 0, 1)); for (const z of [-1, 1]) for (let j = 0; j <= bays; j++) for (const y of [y0, y1]) if (y === y0 || !thr || (j > 0 && j < bays)) k.box(X(j), y + (y === y0 ? 1 : -1) * c * 0.4, z * (zc + c * 0.53), c * 3.4, c * 2.4, 0.025); });
      // Deck
      const yd = thr ? y0 + 0.3 : y1 + 0.3; for (const z of [-0.75, 0.75]) k.steel(css, w).box(x0 + len / 2, yd - 0.15, z, len, 0.4, 0.2, { skip: '-x+x' });
      if (use === 'rail') k.hit('wood', () => { for (let x = x0 + 0.3; x < x0 + len; x += 0.62) if (!k.chance(0.03)) plank(k, k.r(0.42, 0.68)).box(x, yd + 0.14, k.r(-0.05, 0.05), 0.24, 0.2, Math.min(W - 0.5, 2.9)); });
      else if (use === 'open') k.hit('wood', () => { for (let x = x0 + 0.3; x < x0 + len; x += 0.62) if (k.chance(0.35)) k.at(x, yd + 0.14, 0, () => plank(k, k.r(0.42, 0.68)).box(0, 0, 0, 0.24, 0.2, Math.min(W - 0.5, 2.9)), k.r(-9, 9)); });
      if (thr) { k.opening(x0 + S / 2, yd + (T - 1.4) / 2 + 0.2, 0, W - 0.9, Math.max(1.5, T - 2), 90); if (T * 0.4 > 1.25 && bl * 0.42 > 1.25) k.opening(X(Math.floor(bays / 2)) + bl * 0.36, y0 + T * 0.36, zc, bl * 0.42, T * 0.4); }
      else if (T > 3.4) k.opening(X(1), y0 + T * 0.3, 0, W * 0.5, T * 0.4, 90);
    }
    const yd = thr ? y0 + 0.3 : y1 + 0.3; if (use === 'rail') k.at(0, yd + 0.24, 0, () => rails(k, -L / 2 - 4, L / 2 + 4, 0)); if (use === 'road') { k.hit('concrete', () => conc(k, 0.75).box(0, yd + 0.15, 0, L, 0.24, W - 0.4, { align: true, skip: '+y' })); road(k, -L / 2, L / 2, yd + 0.28, W - 1.2); }
    // Piers
    const bot = y0 - 0.25;
    if (pier !== 'none') for (let i = 0; i <= n; i++) {
      const x = -L / 2 + i * S, end = i === 0 || i === n;
      if (end && pier !== 'trestle') { k.hit('concrete', () => { (pier === 'stone' ? brick(k, 0.62) : concSlab(k, 0.86)).box(x + (i ? 2.2 : -2.2), bot / 2, 0, 4.4, bot, W + 2.4, { bevel: 0.08, align: true }); }); continue; }
      if (pier === 'trestle') {
        const s0 = W / 2 + bot * 0.16, d0 = 1.4 + bot * 0.06, m = Math.max(1, Math.round(bot / 5)), f = (t: number, a: number, b: number): P3 => [x + a * lerp(d0, 1, t), lerp(0.6, bot, t), b * lerp(s0, W / 2, t)];
        k.hit('concrete', () => { conc(k, 0.86); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(x + a * d0, 0.2, b * s0, 1.3, 1, 1.3, { bevel: 0.05 }); });
        k.steel(css, w); for (const a of [-1, 1]) for (const b of [-1, 1]) k.beam(f(0, a, b), f(1, a, b), c * 1.2, c * 1.2); k.box(x, bot - 0.1, 0, 3, 0.4, W + 0.5, { bevel: 0.03 });
        for (let q = 0; q < m; q++) { const t = q / m, u = (q + 1) / m; for (const a of [-1, 1]) { k.beam(f(t, a, -1), f(u, a, 1), c * 0.45, c * 0.45, { caps: false }); k.beam(f(t, a, 1), f(u, a, -1), c * 0.45, c * 0.45, { caps: false }); if (q) k.beam(f(t, a, -1), f(t, a, 1), c * 0.55, c * 0.55, { caps: false }); } for (const b of [-1, 1]) { k.beam(f(t, -1, b), f(u, 1, b), c * 0.4, c * 0.4, { caps: false }); if (q) k.beam(f(t, -1, b), f(t, 1, b), c * 0.5, c * 0.5, { caps: false }); } }
      } else {
        const sx = 1.2 + bot * 0.02; k.hit('concrete', () => { const st = pier === 'stone'; for (let q = 0; q < 3; q++) { const a = (q / 3) * bot, b = ((q + 1) / 3) * bot, g = 1 + (2 - q) * 0.16; (st ? brick(k, 0.62) : concSlab(k, 0.88)).box(x, (a + b) / 2, 0, sx * 2 * g, b - a, (W + 1.2) * (1 + (2 - q) * 0.05), { bevel: 0.08, align: true }); } conc(k, 0.85).box(x, bot + 0.02, 0, sx * 2 + 0.5, 0.4, W + 1.8, { bevel: 0.06 }); }); for (const a of [0, 180]) k.at(x, 0, 0, () => { streaks(k, -sx, sx, bot, bot * 0.5, { z: (W + 1.2) / 2 + 0.02, density: 1 }); }, a);
        k.at(x, 0, 0, () => footing(k, -W * 0.5, W * 0.5, 0, 1.2, { z: sx * 1.32 }), 90);
      }
      if (i < n && Y > 5) k.opening(x + S / 2, bot * 0.55, 0, S - 6, Math.max(2, bot * 0.7));
    }
  },
});

const viaduct = prefab({
  id: 'viaduct', en: 'Viaduct', tr: 'Viyadük', cat: 'structure', tags: ['bridge', 'concrete', 'arch'],
  params: [num('spans', 'Spans', 'Açıklık sayısı', 4, 1, 14), num('span', 'Span (m)', 'Açıklık (m)', 18, 6, 60), num('height', 'Deck height (m)', 'Tabliye yüksekliği (m)', 12, 4, 60), num('width', 'Width (m)', 'Genişlik (m)', 9, 4, 30, 0.5), select('type', 'Type', 'Tip', 'girder', [['girder', 'Concrete girders', 'Beton kiriş'], ['arch', 'Brick arches', 'Tuğla kemer'], ['carch', 'Concrete arches', 'Beton kemer']]), num('graffiti', 'Graffiti', 'Grafiti', 0.5, 0, 1, 0.1), bool('lights', 'Lights', 'Işıklar', false), seed(1)],
  tex: (p) => [...TEX.conc, ...TEX.slab, ...TEX.asphalt, ...(p.s('type') === 'arch' ? [...TEX.red] : [])],
  build(k, p) {
    const n = p.n('spans'), S = p.n('span'), Y = p.n('height'), W = p.n('width'), t = p.s('type'), L = n * S, gr = p.n('graffiti');
    k.solid = 'concrete';
    const tagAt = (x: number, z: number, yaw: number, w: number) => { if (k.chance(gr)) k.at(x, 0, 0, () => k.detail(220, () => { if (k.chance(0.55) && w > 2.4) k.decal(k.pick(['graf0', 'graf1', 'graf2']), 0, 1.1, Math.min(w * 0.9, 3.6), Math.min(w * 0.45, 1.8), { z: z + 0.012 }); else k.decal(k.pick(['tag0', 'tag1', 'tag2', 'tag3', 'tag4', 'tag5']), k.r(-0.2, 0.2) * w, k.r(1.1, 1.9), 1, 1, { z: z + 0.012 }); }), yaw); };
    if (t === 'girder') {
      const gd = clamp(S * 0.055, 0.8, 2.6), cap = 1.1, yb = Y - 0.3 - gd, ng = Math.max(3, Math.round(W / 2.4));
      concSlab(k, 0.9); for (let i = 0; i < n; i++) k.shade(k.r(0.82, 0.92)).box(-L / 2 + (i + 0.5) * S, Y - 0.17, 0, S - 0.05, 0.28, W, { align: true, skip: '+y' });
      for (let i = 0; i < n; i++) for (let j = 0; j < ng; j++) { const z = ((j + 0.5) / ng - 0.5) * (W - 1), x = -L / 2 + (i + 0.5) * S, a = 0.3, b = 0.42; k.hit('concrete', () => conc(k, k.r(0.78, 0.9)).profile([x - S / 2 + 0.06, yb + gd / 2, z], [x + S / 2 - 0.06, yb + gd / 2, z], [[-a, -gd / 2], [a, -gd / 2], [a, -gd / 2 + 0.24], [0.1, -gd / 2 + 0.45], [0.1, gd / 2 - 0.3], [b, gd / 2 - 0.12], [b, gd / 2], [-b, gd / 2], [-b, gd / 2 - 0.12], [-0.1, gd / 2 - 0.3], [-0.1, -gd / 2 + 0.45], [-a, -gd / 2 + 0.24]])); }
      for (let i = 0; i <= n; i++) {
        const x = -L / 2 + i * S, cols = W > 12 ? 3 : 2, r = clamp(0.45 + Y * 0.014, 0.5, 1.3);
        if (i === 0 || i === n) { concSlab(k, 0.86).box(x + (i ? 1.2 : -1.2), (Y - 0.3) / 2, 0, 2.6, Y - 0.3, W + 0.6, { bevel: 0.06, align: true }); k.at(x + (i ? -0.1 : 0.1), 0, 0, () => { streaks(k, -W / 2, W / 2, Y - 0.4, Y * 0.5, { density: 1 }); footing(k, -W / 2, W / 2, 0, 0.9); tagAt(0, 0, 0, W); }, i ? -90 : 90); continue; }
        conc(k, 0.88).box(x, yb - cap / 2, 0, r * 2 + 0.5, cap, W - 0.6, { bevel: 0.08 });
        for (let j = 0; j < cols; j++) { const z = cols === 2 ? (j ? 1 : -1) * W * 0.28 : (j - 1) * W * 0.34; concSlab(k, k.r(0.82, 0.95)).cyl([x, 0, z], [x, yb - cap, z], r, r, 24); k.detail(160, () => { k.wrap('grime', () => r + 0.001, k.r(0, 6), 1.1, r * 5, 1.1, { alpha: 0.9 }); for (let q = 0; q < 3; q++) k.wrap(k.pick(['streak0', 'streak1', 'leak']), () => r, k.r(0, 6.28), yb - cap, k.r(0.7, 1.4), Y * k.r(0.2, 0.55), { alpha: 0.8 }); if (k.chance(gr)) k.wrap(k.pick(['tag0', 'tag1', 'tag2', 'tag3', 'tag4', 'tag5']), () => r + 0.002, k.pick([0, Math.PI]) + Math.PI / 2, 2.1, 1.1, 1.1, {}); }); }
        for (const a of [90, -90]) k.at(x, yb - cap, 0, () => streaks(k, -W * 0.4, W * 0.4, cap, cap, { z: r + 0.25, density: 1 }), a);
        k.steel('#2e3032', 0.5); for (let j = 0; j < ng; j++) for (const s of [-0.3, 0.3]) k.hit(null, () => k.box(x + s, yb, ((j + 0.5) / ng - 0.5) * (W - 1), 0.35, 0.09, 0.45));
      }
      for (let i = 0; i < n; i++) k.opening(-L / 2 + (i + 0.5) * S, (yb - cap) * 0.5, 0, S - 3.4, Math.max(1.6, (yb - cap) * 0.86));
      if (W > 7) k.opening(-L / 2 + S, (yb - cap) * 0.46, 0, W * 0.56 - 2.6 > 1.2 ? W * 0.56 - 2.6 : 1.2, Math.max(1.4, (yb - cap) * 0.7), 90);
    } else {
      const pierW = Math.max(1.2, S * 0.13), r = (S - pierW) / 2, spring = Math.max(0.6, Y - 1.1 - r), rise = Math.min(r, Y - 1.1 - spring), seg = 20, wall = (s: number) => (t === 'arch' ? redBrick(k, s) : concSlab(k, s));
      const prof: P2[] = [[-S / 2, 0], [-r, 0], [-r, spring], ...Array.from({ length: seg - 1 }, (_, i): P2 => { const a = Math.PI - ((i + 1) / seg) * Math.PI; return [Math.cos(a) * r, spring + Math.sin(a) * rise]; }), [r, spring], [r, 0], [S / 2, 0], [S / 2, Y - 0.35], [-S / 2, Y - 0.35]];
      for (let i = 0; i < n; i++) k.at(-L / 2 + (i + 0.5) * S, 0, 0, () => {
        const sh = k.r(0.8, 0.92); wall(t === 'arch' ? sh * 0.82 : sh).poly(prof, [], W);
        // Ring of voussoirs, impost band, pilasters
        for (const s of [1, -1]) k.at(0, 0, s * W / 2, () => {
          k.hit(null, () => { const m = t === 'arch' ? 44 : 22; for (let q = 0; q < m; q++) { const a = ((q + 0.5) / m) * Math.PI, d = t === 'arch' ? 0.62 : 0.5; (t === 'arch' ? redBrick(k, k.r(0.6, 0.78)) : conc(k, k.r(0.8, 0.95))).at(Math.cos(a) * (r + d / 2), spring + Math.sin(a) * (rise + d / 2), 0.03, () => k.box(0, 0, 0, d, (Math.PI * r / m) * 0.94, 0.1), 0, 0, Math.atan2(Math.sin(a) * r, Math.cos(a) * rise) * 180 / Math.PI); } });
          conc(k, 0.82); for (const q of [-1, 1]) k.box(q * (S / 2 - pierW / 4), spring, 0.05, pierW / 2 + 0.12, 0.24, 0.24, { bevel: 0.03 });
          streaks(k, -S / 2, S / 2, Y - 0.6, 3, { z: 0.02, density: 0.85 }); for (const q of [-1, 1]) footing(k, q > 0 ? r : -S / 2, q > 0 ? S / 2 : -r, 0, 1, { z: 0.01 });
        }, s > 0 ? 0 : 180);
        for (const s of [1, -1]) k.at(s * r, 0, 0, () => { streaks(k, -W / 2 + 0.3, W / 2 - 0.3, spring, Math.min(3.5, spring), { density: 0.7, z: 0.01 }); footing(k, -W / 2, W / 2, 0, 0.9, { z: 0.01 }); tagAt(0, 0.01, 0, W * 0.7); }, s * -90);
        k.opening(0, (spring + rise * 0.72) / 2, 0, r * 2 - 0.4, spring + rise * 0.66);
      });
      conc(k, 0.86); for (const s of [-1, 1]) k.box(0, Y - 0.28, s * (W / 2 + 0.08), L, 0.3, 0.42, { bevel: 0.05, align: true });
    }
    // Parapet and roadway
    road(k, -L / 2, L / 2, Y, W - 1.4); conc(k, 0.88); for (const s of [-1, 1]) { k.box(0, Y + 0.5, s * (W / 2 - 0.15), L, 1.1, 0.3, { bevel: 0.03, align: true }); k.box(0, Y + 0.02, s * (W / 2 - 0.5), L, 0.18, 0.5, { align: true, skip: '-x+x' }); k.at(0, 0, 0, () => streaks(k, -L / 2, L / 2, Y + 1.04, 1.3, { z: W / 2 + 0.002, density: 0.8 }), s > 0 ? 0 : 180); }
    if (p.b('lights')) for (let i = 0; i < n; i++) lampPost(k, -L / 2 + (i + 0.5) * S, Y + 1, (W / 2 - 0.15) * (i % 2 ? 1 : -1), 7, true, i % 2 ? 1 : -1, true);
    k.detail(120, () => { for (let i = 1; i < n; i++) { pipe(k, [[-L / 2 + i * S + 0.4, Y - 0.6, W / 2 - 0.1], [-L / 2 + i * S + 0.4, 0.3, W / 2 - 0.1]], 0.07, { css: '#5d6163', wear: 0.4, flange: 3 }); } });
  },
});

export const bridges = [suspension, arch, trussBridge, viaduct];
