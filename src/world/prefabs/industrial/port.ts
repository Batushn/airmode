// Container terminal: boxes with real corrugation, stacks, ship-to-shore crane, gantry crane, straddle carrier, reach stacker, ship, quay.
import type { Cell } from './surfaces';
import { clamp, DEG, lerp, type Kit, type P2, type P3 } from './kit';
import { bool, color, num, prefab, seed, select, wear } from './define';
import { catwalk, conc, concFloor, COOL, dist, flood, ladder, lattice, plan, ply, railing, slab, steelStair, streaks, TEX, WARM } from './parts';
import { cylinder, wheel, windscreen } from './vehicle';

export const LINERS = { red: '#8a2b22', blue: '#1f4a78', green: '#2c6349', orange: '#c26a26', grey: '#878c8c', white: '#d6d4ca', dark: '#363c42', ochre: '#b2923a' } as const;
const NAMES = Object.keys(LINERS) as (keyof typeof LINERS)[];
const W = 2.438, POST = 0.16;

/** Trapezoid sheet in the local XY plane facing +Z, folds along Y. */
export function corrugated(k: Kit, x0: number, x1: number, y0: number, y1: number, o: { pitch?: number; depth?: number; z?: number; back?: boolean } = {}): void {
  const n = Math.max(1, Math.round((x1 - x0) / (o.pitch ?? 0.278))), p = (x1 - x0) / n, d = o.depth ?? 0.036, z = o.z ?? 0, u0 = k.r(0, 7), h = y1 - y0, v0 = k.r(0, 7);
  const f: P2[] = [[0, 0], [0.26, 0], [0.5, -d], [0.76, -d], [1, 0]];
  let run = u0;
  k.hit(null, () => { for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const a = f[j], b = f[j + 1], xa = x0 + (i + a[0]) * p, xb = x0 + (i + b[0]) * p, l = Math.hypot(xb - xa, b[1] - a[1]); k.quad([xa, y0, z + a[1]], [xb, y0, z + b[1]], [xb, y1, z + b[1]], [xa, y1, z + a[1]], { uv: [[run, v0], [run + l, v0], [run + l, v0 + h], [run, v0 + h]], back: o.back }); run += l; } });
}

export interface BoxStyle { len: number; h?: number; css: string; wear: number; doors?: 'closed' | 'open' | 'through'; /** Faces nobody can see. */ hide?: { l?: boolean; r?: boolean; t?: boolean; b?: boolean; f?: boolean; e?: boolean }; logo?: Cell | null; code?: number; near?: number; /** Doors are always drawn plain, for ships and distant stacks. */ plain?: boolean; /** A closed box is one plain block beyond this distance: its posts of 16 cm are less than a pixel there. */ far?: number }
/** ISO container, long axis z, doors at +z, standing on y = 0. */
export function isoBox(k: Kit, o: BoxStyle): void {
  const L = o.len, H = o.h ?? 2.591, hide = o.hide ?? {}, css = o.css, w = o.wear, doors = o.doors ?? 'closed', near = o.near ?? 45, open = doors !== 'closed', inside = open;
  const light = parseInt(css.slice(1, 3), 16) * 0.3 + parseInt(css.slice(3, 5), 16) * 0.6 + parseInt(css.slice(5, 7), 16) * 0.1 > 120, ink = light ? '#1d2a35' : '#e9e7e0';
  const range = k.range, far = open || range ? undefined : o.far, base = far ? [0, far] as [number, number] : range;
  k.range = base;
  k.hit(null, () => {
    // Frame: posts, rails and castings
    k.steel(css, w + 0.06);
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(x * (W / 2 - POST / 2), H / 2, z * (L / 2 - POST / 2), POST, H - 0.23, POST, { skip: '-y+y' });
    for (const x of [-1, 1]) { k.box(x * (W / 2 - 0.03), 0.12, 0, 0.06, 0.16, L - POST * 2, { skip: '-z+z' }); k.box(x * (W / 2 - 0.03), H - 0.06, 0, 0.06, 0.06, L - POST * 2, { skip: '-z+z' }); }
    for (const z of [-1, 1]) { k.box(0, 0.11, z * (L / 2 - 0.06), W - POST * 2, 0.17, 0.12, { skip: '-x+x' }); k.box(0, H - 0.08, z * (L / 2 - 0.06), W - POST * 2, 0.13, 0.12, { skip: '-x+x' }); }
    k.steel(css, clamp(w + 0.2, 0, 0.8));
    for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0.059, H - 0.059]) k.box(x * (W / 2 - 0.081), y, z * (L / 2 - 0.089), 0.166, 0.118, 0.182, { bevel: near ? 0.008 : 0 });
  });
  if (near) k.detail(28, () => { k.matte('#0c0b0a'); for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0.059, H - 0.059]) { k.at(x * (W / 2 + 0.0035), y, z * (L / 2 - 0.089), () => k.poly(Array.from({ length: 8 }, (_, i): P2 => [Math.cos(i / 8 * 6.283) * 0.04, Math.sin(i / 8 * 6.283) * 0.03]), [], 0.002), 90); k.at(x * (W / 2 - 0.081), y, z * (L / 2 + 0.0035), () => k.poly(Array.from({ length: 8 }, (_, i): P2 => [Math.cos(i / 8 * 6.283) * 0.032, Math.sin(i / 8 * 6.283) * 0.03]), [], 0.002), 0); } });
  const y0 = 0.19, y1 = H - 0.085;
  const panel = (len: number, x0: number, depth: number, pitch: number, z: number, ya = y0, yb = y1, back = inside) => {
    k.steel(css, w);
    if (near && !range) { k.near(near); corrugated(k, x0, x0 + len, ya, yb, { depth, pitch, z, back }); k.range = [near, far ?? 1e5]; }
    k.ribbed(css, w).hit(null, () => k.quad([x0, ya, z - depth * 0.3], [x0 + len, ya, z - depth * 0.3], [x0 + len, yb, z - depth * 0.3], [x0, yb, z - depth * 0.3], { back }));
    k.range = base;
  };
  const sl = L - POST * 2;
  for (const s of [1, -1] as const) {
    if (s > 0 ? hide.r : hide.l) continue;
    k.at(s * (W / 2 - 0.012), 0, 0, () => {
      k.steel(css, w); panel(sl, -sl / 2, 0.036, 0.278, 0);
      k.detail(220, () => {
        if (o.logo) { const lw = Math.min(L * 0.62, 6.6); k.decal(o.logo, L > 8 ? -L * 0.05 * s : 0, H * 0.6, lw, lw * 0.26, { z: 0.006, tint: ink, alpha: 0.92 }); }
        if (o.code !== undefined) k.decal(`code${o.code % 4}` as Cell, sl / 2 - 0.95, H - 0.42, 1.55, 0.29, { z: 0.006, tint: ink });
        if (w > 0.12) { streaks(k, -sl / 2, sl / 2, y1, 1.7, { rust: true, z: 0.004, density: clamp(w * 1.1, 0, 0.9), alpha: 0.75 }); for (let i = 0; i < w * 5; i++) k.decal('rust1', k.r(-sl / 2 + 0.4, sl / 2 - 0.4), k.r(0.8, H - 0.6), k.r(0.3, 0.8), k.r(0.5, 1.2), { z: 0.012, alpha: 0.7, flipX: k.chance(0.5) }); }
        k.decal('grime', 0, y0 + 0.3, sl, 0.6, { z: 0.01, alpha: 0.6 });
      });
    }, s * 90);
  }
  // Blind end
  if (!hide.e && doors !== 'through') k.at(0, 0, -L / 2 + 0.03, () => { k.steel(css, w); panel(W - POST * 2, -W / 2 + POST, 0.045, 0.25, 0); k.detail(200, () => { if (w > 0.12) streaks(k, -1, 1, y1, 1.6, { rust: true, z: 0.004, density: w, alpha: 0.7 }); if (o.code !== undefined) k.decal(`code${o.code % 4}` as Cell, 0.3, H - 0.4, 1.3, 0.25, { z: 0.006, tint: ink }); }); }, 180);
  // Doors
  if (!hide.f || open) {
    const dw = W / 2 - POST + 0.01, dh = H - 0.36;
    const leaf = (side: 1 | -1) => {
      // Local x runs from the hinge to the middle, outside is +z
      k.steel(css, w).box(dw / 2, dh / 2, 0, dw - 0.012, dh, 0.045, { skip: near ? '' : '-z' });
      if (near) k.detail(Math.max(near * 0.8, 24), () => {
        k.steel(css, w + 0.03); for (const f of [0.17, 0.39, 0.61, 0.83]) k.box(dw / 2, dh * f, 0.032, dw - 0.24, dh * 0.13, 0.03, { bevel: 0.014 });
        k.matte('#151515'); k.box(dw - 0.006, dh / 2, 0.012, 0.02, dh, 0.04); 
        k.metal('#9ba0a1', w * 0.8);
        for (const x of [dw * 0.36, dw * 0.76]) { k.cyl([x, -0.05, 0.078], [x, dh + 0.05, 0.078], 0.017, 0.017, 6); for (const y of [0.02, 0.62, dh - 0.55, dh - 0.02]) k.box(x, y, 0.06, 0.09, 0.06, 0.05); for (const y of [-0.06, dh + 0.06]) k.box(x, y, 0.075, 0.1, 0.06, 0.05); k.box(x + 0.16, 0.98, 0.09, 0.4, 0.035, 0.014); }
        k.steel(css, w + 0.2); for (const f of [0.06, 0.35, 0.65, 0.94]) k.box(0, dh * f, 0.025, 0.09, 0.11, 0.05);
        if (side < 0 && o.code !== undefined) { k.decal('plate', dw * 0.55, dh * 0.4, 0.44, 0.3, { z: 0.05, tint: ink, flipX: false }); }
      }, true);
      k.cbox(dw / 2, dh / 2, 0.01, dw, dh, 0.08, 'metal');
    };
    k.hit(null, () => {
      // Open leaves are latched back along the sides, now and then one stands half open. The right one is drawn mirrored
      const swing = () => (k.chance(0.75) ? -k.r(264, 268) : -k.r(120, 172)), a = open ? swing() : 0, b = open ? swing() : 0, zf = L / 2 - 0.05 + (open ? 0.06 : 0), hx = open ? W / 2 + 0.05 : W / 2 - POST + 0.02;
      k.at(-hx, 0.19, zf, () => leaf(-1), a);
      k.at(hx, 0.19, zf, () => k.at(0, 0, 0, () => leaf(1), 0, 0, 0, [-1, 1, 1]), -b);
      if (!open) k.detail(120, () => k.at(0, 0, L / 2, () => { if (o.code !== undefined) k.decal(`code${o.code % 4}` as Cell, 0.55, H - 0.52, 0.95, 0.19, { z: 0.03, tint: ink }); if (w > 0.15) streaks(k, -1, 1, H - 0.2, 1.5, { rust: true, z: 0.02, density: w * 1.2, alpha: 0.7 }); }));
    });
  }
  if (doors === 'through') k.hit(null, () => { for (const s of [-1, 1]) k.at(s * (W / 2 + 0.05), 0.19, -L / 2 - 0.01, () => { k.steel(css, w).box(0, (H - 0.36) / 2, 0.52, 0.045, H - 0.36, 1.04); k.detail(40, () => { k.metal('#9ba0a1', w * 0.8); for (const z of [0.38, 0.8]) k.cyl([s * 0.06, -0.05, z], [s * 0.06, H - 0.3, z], 0.017, 0.017, 6); }, true); k.cbox(0, (H - 0.36) / 2, 0.52, 0.07, H - 0.36, 1.04, 'metal'); }, s * 1.5); });
  // Roof, floor and what carries it
  k.hit(null, () => {
    if (!hide.t || open) k.at(0, H - 0.045, 0, () => { k.steel(css, clamp(w + 0.12, 0, 0.85)); if (near && !range) { k.near(near); corrugated(k, -sl / 2, sl / 2, -W / 2 + 0.05, W / 2 - 0.05, { pitch: 0.21, depth: 0.02, back: inside }); k.range = [near, far ?? 1e5]; } k.ribbed(css, clamp(w + 0.12, 0, 0.85)).quad([-sl / 2, -W / 2 + 0.05, -0.01], [sl / 2, -W / 2 + 0.05, -0.01], [sl / 2, W / 2 - 0.05, -0.01], [-sl / 2, W / 2 - 0.05, -0.01], { back: inside }); k.range = base; }, 90, -90);
    if (!hide.b) { k.steel('#23211f', 0.45); k.quad([-W / 2 + 0.06, 0.15, -L / 2 + 0.1], [W / 2 - 0.06, 0.15, -L / 2 + 0.1], [W / 2 - 0.06, 0.15, L / 2 - 0.1], [-W / 2 + 0.06, 0.15, L / 2 - 0.1]); }
    if (open) { ply(k, 0.62, 0); k.quad([-W / 2 + 0.05, 0.18, L / 2 - 0.06], [W / 2 - 0.05, 0.18, L / 2 - 0.06], [W / 2 - 0.05, 0.18, -L / 2 + 0.06], [-W / 2 + 0.05, 0.18, -L / 2 + 0.06]); k.detail(60, () => { for (let i = 0; i < 4; i++) k.floor(k.pick(['stain0', 'tyre']), k.r(-0.5, 0.5), 0.18, k.r(-L / 2 + 1, L / 2 - 1), k.r(0.8, 1.6), k.r(0.6, 1.2), k.r(0, 360), 0.6); }); }
  });
  if (far) {
    // The faces stand behind the sheets they replace, so that lettering and stains stay in front of them
    const x = W / 2 - 0.02, z = L / 2 - 0.03;
    k.far(far).ribbed(css, w).hit(null, () => {
      if (!hide.r) k.quad([x, 0, z], [x, 0, -z], [x, H, -z], [x, H, z]);
      if (!hide.l) k.quad([-x, 0, -z], [-x, 0, z], [-x, H, z], [-x, H, -z]);
      if (!hide.f) k.quad([-x, 0, z], [x, 0, z], [x, H, z], [-x, H, z]);
      if (!hide.e) k.quad([x, 0, -z], [-x, 0, -z], [-x, H, -z], [x, H, -z]);
      if (!hide.t) k.at(0, H - 0.05, 0, () => k.quad([-z, -x, 0], [z, -x, 0], [z, x, 0], [-z, x, 0]), 90, -90);
    });
  }
  k.range = range;
  // Collision: a closed box, or walls when it can be entered
  if (!open) k.cbox(0, H / 2, 0, W, H, L, 'metal');
  else { for (const s of [-1, 1]) k.cbox(s * (W / 2 - 0.03), H / 2, 0, 0.06, H, L, 'metal'); k.cbox(0, H - 0.05, 0, W, 0.1, L, 'metal'); k.cbox(0, 0.09, 0, W, 0.18, L, 'metal'); if (doors === 'open') k.cbox(0, H / 2, -L / 2 + 0.03, W, H, 0.08, 'metal'); }
  if (open) { k.opening(0, H / 2, L / 2, W - 0.36, H - 0.4); if (doors === 'through') k.opening(0, H / 2, -L / 2, W - 0.36, H - 0.4); }
}
/** 40 ft boxes have both ends built like the door end only on one side; a see-through box shows its second frame. */
const lengthOf = (s: string): number => (s === '6' ? 6.058 : 12.192);
const COLOURS: [string, string, string][] = [['mix', 'Random', 'Rastgele'], ['red', 'Oxide red', 'Kırmızı'], ['blue', 'Blue', 'Mavi'], ['green', 'Green', 'Yeşil'], ['orange', 'Orange', 'Turuncu'], ['grey', 'Grey', 'Gri'], ['white', 'White', 'Beyaz'], ['dark', 'Anthracite', 'Antrasit'], ['ochre', 'Ochre', 'Hardal']];
const paint = (k: Kit, c: string): string => LINERS[(c in LINERS ? c : k.pick(NAMES)) as keyof typeof LINERS];

const container = prefab({
  id: 'container', en: 'Shipping container', tr: 'Yük konteyneri', cat: 'industrial', tags: ['port', 'gap', 'metal'],
  params: [select('length', 'Length', 'Uzunluk', '12', [['6', '6 m (20 ft)', '6 m (20 ft)'], ['12', '12 m (40 ft)', '12 m (40 ft)']]), bool('high', 'High cube', 'Yüksek tip', false), select('color', 'Colour', 'Renk', 'mix', COLOURS),
    select('doors', 'Doors', 'Kapılar', 'closed', [['closed', 'Closed', 'Kapalı'], ['open', 'Open', 'Açık'], ['through', 'See-through', 'İki ucu açık']]), bool('logo', 'Lettering', 'Yazı', true), num('graffiti', 'Graffiti', 'Grafiti', 0, 0, 1, 0.1), wear(0.28), seed(1)],
  tex: [...TEX.ply],
  build(k, p) {
    const L = lengthOf(p.s('length')), H = p.b('high') ? 2.896 : 2.591, css = paint(k, p.s('color')), i = k.i(0, 3);
    isoBox(k, { len: L, h: H, css, wear: p.n('wear'), doors: p.s('doors') as 'closed', logo: p.b('logo') ? (`logo${i}` as Cell) : null, code: i });
    for (const s of [-1, 1]) if (k.chance(p.n('graffiti'))) k.at(s * (W / 2 - 0.01), 0, 0, () => k.detail(200, () => k.decal(k.pick(['graf0', 'graf1', 'graf2']), k.r(-L * 0.2, L * 0.2), 1.05, 3.4, 1.7, { z: 0.014, alpha: 0.95 })), s * 90);
  },
});

const stack = prefab({
  id: 'container_stack', en: 'Container stack', tr: 'Konteyner istifi', cat: 'industrial', tags: ['port', 'canyon', 'large'],
  params: [num('cols', 'Side by side', 'Yan yana', 5, 1, 12), num('rows', 'End to end', 'Uç uca', 1, 1, 5), num('tiers', 'Tiers', 'Kat', 4, 1, 7), select('length', 'Length', 'Uzunluk', '12', [['6', '6 m', '6 m'], ['12', '12 m', '12 m'], ['mix', 'Mixed', 'Karışık']]), num('gaps', 'Missing boxes', 'Eksik kutu', 0.25, 0, 0.8, 0.05), num('tunnels', 'See-through boxes', 'İçinden geçilen kutu', 1, 0, 6), select('color', 'Colour', 'Renk', 'mix', COLOURS), wear(0.28), seed(1)],
  tex: [...TEX.ply],
  build(k, p) {
    const nc = p.n('cols'), nr = p.n('rows'), nt = p.n('tiers'), g = p.n('gaps'), L = 12.192, H = 2.591, gx = 0.06, gz = 0.4, w = p.n('wear'), kind = p.s('length');
    const pitch = kind === '6' ? 6.058 + gz : L + gz, ln = kind === '6' ? 6.058 : L;
    // Heights first, so hidden faces can be left out: gaps only ever appear at the top
    const hs: number[][] = Array.from({ length: nc }, () => Array.from({ length: nr }, () => { let t = nt; while (t > 0 && k.chance(g)) t--; return Math.max(t, nt > 1 && !k.chance(g * 0.4) ? 1 : 0); }));
    if (!hs.some((c) => c.some((t) => t > 0))) hs[0][0] = nt;
    const total = hs.flat().reduce((a, b) => a + b, 0);
    const tunnels = new Set<number>(); for (let i = 0; i < p.n('tunnels') * nr * 3 && tunnels.size < Math.min(p.n('tunnels'), total); i++) tunnels.add(k.i(0, total - 1));
    const near = 10;
    let id = 0;
    for (let c = 0; c < nc; c++) for (let r = 0; r < nr; r++) for (let t = 0; t < hs[c][r]; t++) {
      const thru = tunnels.has(id++), x = (c - (nc - 1) / 2) * (W + gx) + k.r(-0.015, 0.015), z = (r - (nr - 1) / 2) * pitch + k.r(-0.03, 0.03), flip = k.chance(0.45);
      const tall = (dc: number) => (hs[c + dc]?.[r] ?? 0) > t, li = k.i(0, 3), split = kind === 'mix' && !thru && k.chance(0.35);
      const hide = { l: tall(-1), r: tall(1), t: t < hs[c][r] - 1, b: t > 0 };
      k.at(x, t * H, z, () => {
        const one = (len: number, off: number, f: boolean): unknown => k.at(0, 0, off, () => isoBox(k, { len, css: paint(k, p.s('color')), wear: w * k.r(0.4, 1.5), doors: thru ? 'through' : 'closed', hide: f ? { ...hide, l: hide.r, r: hide.l } : hide, logo: k.chance(0.7) ? (`logo${li}` as Cell) : null, code: li, near, far: 48 }), f ? 180 : 0);
        if (split) { one(6.058, -3.067, true); one(6.058, 3.067, false); } else one(ln, 0, flip);
        // Hidden roofs and floors are left out, so without this the sky would shine through the gap between two tiers
        if (hide.t) k.near(48).hit(null, () => k.matte('#101113').box(0, H + 0.04, 0, W - 0.14, 0.26, ln - 0.14, { skip: '+y-y' })).all();
      });
    }
  },
});

/** Box girder made of welded plates with stiffener seams. */
function girder(k: Kit, a: P3, b: P3, w: number, h: number, css: string, we: number, up?: P3): void {
  k.steel(css, we).beam(a, b, w, h, { up, bevel: 0.03 });
  k.detail(140, () => { const L = dist(a, b), n = Math.floor(L / 3); k.steel(css, we + 0.12); for (let i = 1; i < n; i++) k.along(a, b, (l) => k.box(0, (i / n) * l, 0, w + 0.02, 0.05, h + 0.02), up); });
}
function bogie(k: Kit, x: number, z: number, css: string, w: number, n = 2): void {
  for (let i = 0; i < n; i++) { const bx = x + (i - (n - 1) / 2) * 2.2; k.steel(css, w).box(bx, 0.95, z, 1.9, 0.5, 0.7, { bevel: 0.05 }); for (const q of [-0.55, 0.55]) { k.steel('#4c5052', 0.5).cyl([bx + q, 0.42, z - 0.12], [bx + q, 0.42, z + 0.12], 0.36, 0.36, 18, { caps: true }); k.box(bx + q, 0.62, z - 0.25, 0.3, 0.7, 0.1, { bevel: 0.03 }); k.box(bx + q, 0.62, z + 0.25, 0.3, 0.7, 0.1, { bevel: 0.03 }); k.steel('#4c5052', 0.5); } k.steel('#2f5a78', 0.25).box(bx + 0.55, 0.62, z + 0.55, 0.34, 0.34, 0.5, { bevel: 0.05 }); }
  k.steel(css, w).box(x, 1.4, z, n * 2.2, 0.5, 0.8, { bevel: 0.05 });
  for (const s of [-1, 1]) k.at(x + s * (n * 1.1 + 0.15), 0.85, z, () => { k.steel('#d8a516', 0.3).box(0, 0, 0, 0.12, 0.5, 0.5); k.matte('#1a1a1a').cyl([0, 0, 0], [s * 0.25, 0, 0], 0.13, 0.13, 10, { capB: true }); });
}
/** Container spreader with twistlocks, ropes up to y. */
function spreader(k: Kit, y: number, z: number, top: number, len: number): void {
  k.at(0, y, z, () => {
    k.steel('#d3a019', 0.35).box(0, 0.35, 0, 0.9, 0.45, len * 0.55, { bevel: 0.04 }); for (const s of [-1, 1]) { k.box(0, 0.3, s * len * 0.38, 0.5, 0.3, len * 0.24, { bevel: 0.03 }); k.box(0, 0.24, s * (len / 2 - 0.12), 2.4, 0.3, 0.26, { bevel: 0.03 }); for (const x of [-1, 1]) { k.steel('#3c3f41', 0.6).box(x * 1.12, 0.04, s * (len / 2 - 0.09), 0.18, 0.16, 0.2); k.beam([x * 1.2, 0.2, s * (len / 2 - 0.1)], [x * 1.42, -0.28, s * (len / 2 + 0.05)], 0.16, 0.03); k.steel('#d3a019', 0.35); } }
    k.steel('#3f4a52', 0.3).box(0, 1.05, 0, 1.6, 0.5, 2.6, { bevel: 0.05 }); for (const x of [-0.6, 0.6]) for (const q of [-1, 1]) k.cyl([x - 0.06, 1.45, q], [x + 0.06, 1.45, q], 0.34, 0.34, 14, { caps: true });
    k.hit(null, () => { k.steel('#2a2c2e', 0.15); for (const x of [-0.6, 0.6]) for (const q of [-1.3, -0.7, 0.7, 1.3]) k.cyl([x, 1.45, q], [x * 1.3, top - y, q * 1.25], 0.018, 0.018, 4, {}); });
    k.ccyl([-0.7, 1.5, 0], [-0.8, top - y, 0], 0.08, 0.08, 3); k.ccyl([0.7, 1.5, 0], [0.8, top - y, 0], 0.08, 0.08, 3);
  });
}

const sts = prefab({
  id: 'sts_crane', en: 'Ship-to-shore crane', tr: 'Rıhtım vinci', cat: 'industrial', tags: ['port', 'landmark', 'dive', 'large'],
  params: [num('height', 'Boom height (m)', 'Bom yüksekliği (m)', 34, 18, 55), num('gauge', 'Rail gauge (m)', 'Ray açıklığı (m)', 26, 12, 40), num('width', 'Width (m)', 'Genişlik (m)', 18, 12, 30), num('outreach', 'Outreach (m)', 'Deniz tarafı uzanım (m)', 44, 15, 75), num('raise', 'Boom raised (deg)', 'Bom açısı (derece)', 0, 0, 80, 5), num('trolley', 'Trolley position', 'Araba konumu', 0.7, 0, 1, 0.05), num('hoist', 'Spreader height (m)', 'Spreader yüksekliği (m)', 14, 3, 40), bool('load', 'Carries a container', 'Konteyner taşır', true), color('color', 'Colour', 'Renk', '#2f6a94'), wear(0.2), bool('lights', 'Lights', 'Işıklar', true), seed(1)],
  build(k, p) {
    const H = p.n('height'), G = p.n('gauge'), B = p.n('width'), O = p.n('outreach'), css = p.s('color'), w = p.n('wear'), on = p.b('lights'), bx = B / 2 - 1.4, zs = -G / 2, zl = G / 2, apex = H + Math.max(14, O * 0.42), portal = Math.min(12, H * 0.42), raise = p.n('raise');
    k.solid = 'metal';
    for (const z of [zs, zl]) for (const x of [-1, 1]) bogie(k, x * (bx - 1.2), z, css, w, 2);
    // Legs with sill, portal and top beams
    for (const z of [zs, zl]) { girder(k, [-bx - 1.5, 2.2, z], [bx + 1.5, 2.2, z], 1.1, 1.3, css, w); girder(k, [-bx, H + 1.2, z], [bx, H + 1.2, z], 1.2, 1.5, css, w); for (const x of [-bx, bx]) girder(k, [x, 2.6, z], [x, H + 1.2, z], 1.15, 1.35, css, w, [0, 0, 1]); }
    for (const x of [-bx, bx]) { girder(k, [x, portal, zs], [x, portal, zl], 1.0, 1.5, css, w); girder(k, [x, H + 0.9, zs], [x, H + 0.9, zl], 0.9, 1.0, css, w); k.steel(css, w).cyl([x, portal + 0.6, zl - 0.6], [x, H + 0.4, zs + 0.6], 0.42, 0.42, 14); }
    k.opening(0, 2.9 + (portal - 3.8) / 2, zs, B - 5, portal - 4.2); k.opening(-bx, 2.9 + (portal - 3.8) / 2, 0, G - 3, portal - 4.2, 90); k.opening(0, portal + 0.8 + (H - portal) * 0.45, zs, B - 5, (H - portal) * 0.75);
    // Apex frame above the seaside legs and back ties
    for (const x of [-1, 1]) { girder(k, [x * bx, H + 1.8, zs], [x * 2.4, apex, zs + 1], 0.8, 0.9, css, w, [0, 0, 1]); k.steel(css, w).cyl([x * 2.4, apex, zs + 1], [x * bx, H + 1.8, zl], 0.3, 0.3, 12); }
    girder(k, [-2.9, apex, zs + 1], [2.9, apex, zs + 1], 0.9, 0.9, css, w); k.steel(css, w).beam([-bx * 0.62, lerp(H, apex, 0.45), zs + 0.45], [bx * 0.62, lerp(H, apex, 0.45), zs + 0.45], 0.4);
    k.opening(0, lerp(H, apex, 0.24), zs, B * 0.45, (apex - H) * 0.26);
    // Twin girder: fixed part on land side, hinged boom over the water. Local z = 0 at the hinge
    const back = 16, gy = H - 0.4, gx = 2.6, hinge: P3 = [0, gy, zs - 1.2];
    for (const x of [-gx, gx]) { girder(k, [x, gy, zs - 1], [x, gy, zl + back], 0.9, 1.7, css, w); for (const z of [zs, zl]) k.steel(css, w).box(x, gy + 1.1, z, 0.7, 0.9, 0.9, { bevel: 0.03 }); k.steel('#5a5e60', 0.5).box(x * 0.78, gy + 0.9, (zs + zl + back) / 2, 0.12, 0.14, zl + back - zs, { skip: '-z+z' }); }
    girder(k, [-gx, gy, zl + back], [gx, gy, zl + back], 0.8, 1.4, css, w);
    k.at(...hinge, () => {
      const l = O;
      for (const x of [-gx, gx]) { girder(k, [x, 0, 0], [x, 0, -l], 0.85, 1.6, css, w); k.steel('#5a5e60', 0.5).box(x * 0.78, 0.88, -l / 2, 0.12, 0.14, l, { skip: '-z+z' }); }
      for (let z = -l; z <= -4; z += Math.max(6, l / 5)) girder(k, [-gx, z === -l ? 0 : 0.5, z], [gx, z === -l ? 0 : 0.5, z], 0.6, 0.7, css, w);
      for (const s of [-1, 1]) catwalk(k, [s * (gx + 1), 0.7, 0], [s * (gx + 1), 0.7, -l], 0.9, { rails: 'both', wear: w, railCss: '#d8b63a' });
      if (on) { for (const x of [-gx, gx]) k.use(k.s.lamp('#ff2a1a', 7)).hit(null, () => k.box(x, 1.05, -l, 0.25, 0.35, 0.25, { bevel: 0.05 })); for (const f of [0.35, 0.75]) flood(k, gx + 0.7, -0.9, -l * f, 0, 90, true, 0.7, COOL, { power: 50, range: H * 2.2, light: raise < 10 }); }
    }, 0, raise);
    // Forestays, slack when the boom is up
    for (const x of [-1, 1]) for (const f of [0.45, 0.9]) { const e: P3 = [x * gx, gy + 0.8 + Math.sin(raise * DEG) * O * f, zs - 1.2 - Math.cos(raise * DEG) * O * f]; k.steel(css, w).beam([x * 2.4, apex - 0.3, zs + 0.8], e, 0.16, 0.34); }
    for (const x of [-1, 1]) k.steel(css, w).beam([x * 2.4, apex - 0.3, zs + 1], [x * gx, gy + 0.9, zl + back - 2], 0.16, 0.34);
    // Machinery house
    const mh = zl + back * 0.45; k.steel('#dcdcd4', w * 0.8).box(0, gy + 3.4, mh, 6.6, 4, 9, { bevel: 0.06 }); k.steel('#8b9092', w).box(0, gy + 5.5, mh, 7, 0.2, 9.4); k.steel(css, w).box(0, gy + 1.25, mh, 7.2, 0.3, 9.6);
    for (const s of [-1, 1]) k.at(s * 3.32, gy + 1.4, mh, () => { k.detail(180, () => { for (let i = 0; i < 3; i++) k.decal('vent', -2.8 + i * 2.8, 2.6, 1.6, 0.9); }); streaks(k, -4.4, 4.4, 4, 2.4, { rust: true, density: 0.6 }); k.decal('logo0', 0, 1.2, 5.6, 1.45, { tint: '#24445c' }); }, s * 90);
    // Stairs up one leg, access walkways
    k.at(bx + 0.9, 0, zl + 0.6, () => { const n = Math.max(2, Math.round((H - 2) / 3.2)), h = (H - 2) / n; for (let i = 0; i < n; i++) steelStair(k, [i % 2 ? 0.1 : 1.6, 2 + i * h, -(i % 2 ? 0.2 : 4)], [i % 2 ? 0.1 : 1.6, 2 + (i + 1) * h, -(i % 2 ? 4 : 0.2)], 0.8, { css, railCss: '#d8b63a', wear: w }); 
      k.steel(css, w); for (const x of [-0.46, 2.16]) for (const z of [0.52, -4.82]) k.box(x, H / 2 + 1, z, 0.13, H - 2, 0.13);
      for (let i = 0; i <= n; i++) {
        const y = 2 + i * h, z0 = i % 2 ? -4.8 : -0.35, z1 = i % 2 ? -3.85 : 0.5;
        k.steel(css, w); for (const x of [-0.46, 2.16]) k.box(x, y - 0.08, -2.15, 0.07, 0.16, 5.3); for (const z of [z0, z1]) k.box(0.85, y - 0.08, z, 2.6, 0.16, 0.06);
        k.detail(200, () => { k.use(k.s.grating); k.quad([-0.42, y, z1], [2.12, y, z1], [2.12, y, z0], [-0.42, y, z0], { align: true }); });
        k.cbox(0.85, y - 0.03, (z0 + z1) / 2, 2.6, 0.06, z1 - z0, 'metal');
        const zo = i % 2 ? z0 : z1; railing(k, [[-0.42, y, i % 2 ? z1 : z0], [-0.42, y, zo], [2.12, y, zo], [2.12, y, i % 2 ? z1 : z0]], { css: '#d8b63a', wear: w, toe: false });
      }
    });
    // Trolley with cab and spreader
    const run = raise > 5 ? G - 4 : G + O - 6, tz = zl - 3 - p.n('trolley') * run, ty = gy - 1.2, hy = Math.min(p.n('hoist'), H - 8);
    k.steel('#d3a019', w).box(0, gy + 0.7, tz, gx * 2 - 0.7, 0.6, 4.6, { bevel: 0.05 }); k.steel('#41474b', w).box(0.4, gy + 1.3, tz, 2.4, 0.7, 2.2, { bevel: 0.05 });
    k.at(-gx + 0.5, ty - 1.3, tz + 3.2, () => windscreen(k, 1.9, 2.3, 2.1, '#dedfd8', w));
    // Boxes hang parallel to the quay, as they lie on the ship
    k.at(0, 0, tz, () => { spreader(k, hy + 2.6, 0, gy + 0.4, 12.19); if (p.b('load')) k.at(0, hy, 0, () => isoBox(k, { len: 12.192, css: LINERS.orange, wear: 0.25, logo: 'logo1', code: 1 })); }, 90);
    if (on) { for (const x of [-bx, bx]) for (const z of [zs, zl]) flood(k, x * 0.96, portal - 1, z * 0.94, x > 0 ? 90 : -90, 62, true, 0.7, COOL, { power: 60, range: 60, angle: 96, realtime: x > 0 && z < 0 }); k.use(k.s.lamp('#ff2a1a', 7)).hit(null, () => k.box(0, apex + 0.8, zs + 1, 0.3, 0.45, 0.3, { bevel: 0.06 })); }
    k.detail(200, () => { for (const s of [1, -1]) k.at(0, 2.2, s > 0 ? zl : zs, () => { for (const x of [-1, 1]) k.decal('hazard', x * (bx - 0.8), 0, 3, 0.9, { z: 0.57 }); k.decal('n2', 0, 0, 0.9, 0.9, { z: 0.57 }); }, s > 0 ? 0 : 180); });
  },
});

const gantry = prefab({
  id: 'gantry_crane', en: 'Gantry crane', tr: 'Portal vinç', cat: 'industrial', tags: ['port', 'yard', 'gap'],
  params: [num('span', 'Span (m)', 'Açıklık (m)', 24, 8, 50), num('height', 'Height (m)', 'Yükseklik (m)', 14, 5, 30), num('base', 'Leg base (m)', 'Ayak genişliği (m)', 8, 4, 16), select('type', 'Type', 'Tip', 'container', [['container', 'Container yard, rubber tyred', 'Konteyner sahası, lastikli'], ['goliath', 'Goliath, lattice', 'Kafes portal']]), num('trolley', 'Trolley position', 'Araba konumu', 0.4, 0, 1, 0.05), color('color', 'Colour', 'Renk', '#c9a21f'), wear(0.25), bool('lights', 'Lights', 'Işıklar', true), seed(1)],
  build(k, p) {
    const S = p.n('span'), H = p.n('height'), B = p.n('base'), css = p.s('color'), w = p.n('wear'), lat = p.s('type') === 'goliath', tx = (p.n('trolley') - 0.5) * (S - 5), rub = !lat;
    k.solid = 'metal';
    for (const s of [-1, 1]) {
      const x = s * S / 2;
      if (rub) for (const z of [-B / 2, B / 2]) for (const q of [-0.75, 0.75]) k.at(x, 0.75, z + q, () => wheel(k, 0.75, 0.5, '#d8d6cc')); else for (const z of [-1, 1]) k.at(x, 0, z * (B / 2 - 0.9), () => bogie(k, 0, 0, css, w, 1), 90);
      girder(k, [x, 1.75, -B / 2 - 0.6], [x, 1.75, B / 2 + 0.6], 0.6, 0.7, css, w);
      if (lat) { k.steel(css, w); for (const z of [-1, 1]) lattice(k, [x, 2, z * (B / 2 - 0.4)], [x * 0.98, H, z * 1.3], { w0: 0.9, bays: Math.max(3, Math.round(H / 1.6)), chord: 0.11, brace: 0.06, style: 'z' }); }
      else for (const z of [-1, 1]) girder(k, [x, 2, z * (B / 2 - 0.5)], [x, H, z * (B / 2 - 0.5)], 0.7, 0.8, css, w, [0, 0, 1]);
      k.opening(x, 2.3 + (H - 3.4) / 2, 0, Math.max(1.3, B - 2.4) * (lat ? 0.7 : 1), H - 3.6, 90);
      if (lat) k.at(x + s * 0.62, 2, 0.4 - B / 2, () => k.at(0, 0, 0, () => ladder(k, 0, -0.6, H - 2, 0, { cage: true, wear: w }), s * 90), 0, Math.atan2(B / 2 - 1.7, H - 2) / DEG);
      else k.at(x + s * 0.55, 0, -B / 2 + 0.5, () => ladder(k, 0, 1.2, H, 0, { cage: true, wear: w }), s * 90);
    }
    if (lat) { k.steel(css, w); for (const z of [-1.3, 1.3]) lattice(k, [-S / 2 - 2, H + 0.9, z], [S / 2 + 2, H + 0.9, z], { w0: 1.8, d0: 0.9, bays: Math.round((S + 4) / 1.8), chord: 0.13, brace: 0.075, style: 'z', up: [0, 1, 0] }); for (const x of [-S / 2, S / 2]) k.steel(css, w).box(x, H, 0, 0.5, 0.4, 3.6, { bevel: 0.03 }); }
    else for (const z of [-1, 1]) { girder(k, [-S / 2 - 0.4, H + 0.55, z * (B / 2 - 0.5)], [S / 2 + 0.4, H + 0.55, z * (B / 2 - 0.5)], 0.7, 1.3, css, w); catwalk(k, [-S / 2, H + 1.2, z * (B / 2 + 0.3)], [S / 2, H + 1.2, z * (B / 2 + 0.3)], 0.8, { wear: w }); }
    k.opening(0, 1.2 + H * 0.42, 0, S - 3, H * 0.7);
    const zz = lat ? 1.3 : B / 2 - 0.5;
    k.at(tx, H + (lat ? 1.95 : 1.35), 0, () => { k.steel('#3f4a52', w); for (const x of [-1.1, 1.1]) k.box(x, 0, 0, 0.3, 0.35, zz * 2 + 0.6, { bevel: 0.03 }); k.steel(css, w).box(0, 0.4, 0, 2.2, 0.5, 2, { bevel: 0.04 }); k.steel('#35607a', 0.3).cyl([-0.8, 0.9, 0], [0.8, 0.9, 0], 0.36, 0.36, 14, { caps: true }); });
    if (rub) { k.at(tx, 0, 0, () => spreader(k, H * 0.45 + 2.6, 0, H + 1.5, 6.06)); k.at(tx, H * 0.45, 0, () => isoBox(k, { len: 6.058, css: LINERS.blue, wear: 0.3, logo: 'logo2', code: 2 })); k.at(tx + 1.9, H - 1.9, -zz + 1.4, () => windscreen(k, 1.6, 2, 1.8, '#dedfd8', w), 0); k.steel('#31586f', w).box(-S / 2, 3, 0, 1.2, 1.6, 2.6, { bevel: 0.05 }); }
    else { k.hit(null, () => { k.steel('#26282a', 0.2); for (const [a, b] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) k.cyl([tx + a, H * 0.45 + 0.7, b], [tx + a, H + 2.2, b], 0.014, 0.014, 4); }); k.ccyl([tx, H * 0.45, 0], [tx, H + 1.8, 0], 0.2, 0.2, 4); k.steel(css, w).box(tx, H * 0.45 + 0.4, 0, 0.6, 0.7, 0.4, { bevel: 0.05 }); k.steel('#3a3d3f', 0.5).tube([[tx, H * 0.45 + 0.1, 0], [tx, H * 0.45 - 0.15, 0], [tx + 0.17, H * 0.45 - 0.34, 0], [tx, H * 0.45 - 0.52, 0], [tx - 0.18, H * 0.45 - 0.4, 0]], 0.05, 8, { caps: true }); k.at(S / 2 - 1.6, H - 1.5, -1.6, () => windscreen(k, 1.5, 1.9, 1.7, css, w)); }
    if (p.b('lights')) for (const x of [-1, 1]) flood(k, x * S * 0.3, H + (lat ? -0.15 : -0.35), x * zz, x > 0 ? 90 : -90, 72, true, 0.6, COOL, { power: 28, range: H * 3 });
  },
});

const straddle = prefab({
  id: 'straddle_carrier', en: 'Straddle carrier', tr: 'Straddle taşıyıcı', cat: 'vehicle', tags: ['port', 'gap'],
  params: [num('height', 'Height (m)', 'Yükseklik (m)', 11, 8, 15, 0.5), bool('load', 'Carries a container', 'Konteyner taşır', true), num('lift', 'Lift height (m)', 'Kaldırma yüksekliği (m)', 4.5, 0.4, 9, 0.1), color('color', 'Colour', 'Renk', '#b5342a'), wear(0.2), bool('lights', 'Lights', 'Işıklar', true), seed(1)],
  build(k, p) {
    const H = p.n('height'), css = p.s('color'), w = p.n('wear'), x0 = 2.05, L = 9.4, lift = Math.min(p.n('lift'), H - 4.6);
    k.solid = 'metal';
    for (const s of [-1, 1]) {
      for (const z of [-3.6, -1.2, 1.2, 3.6]) k.at(s * x0, 0.7, z, () => { wheel(k, 0.7, 0.42, '#cfcdc4'); }, 0, 0, 0);
      for (const z of [-3.6, -1.2, 1.2, 3.6]) { k.steel('#3a3f43', w).box(s * (x0 + 0.33), 1.1, z, 0.12, 1.1, 0.3, { bevel: 0.02 }); k.box(s * (x0 - 0.33), 1.1, z, 0.12, 1.1, 0.3, { bevel: 0.02 }); }
      k.steel(css, w).box(s * x0, 1.85, 0, 0.8, 0.7, L, { bevel: 0.05 });
      for (const z of [-3.9, 3.9]) girder(k, [s * x0, 2.1, z], [s * x0, H - 0.5, z], 0.5, 0.7, css, w, [0, 0, 1]);
      k.steel(css, w).box(s * x0, H - 0.35, 0, 0.6, 0.7, L - 0.6, { bevel: 0.05 }); k.steel(css, w).box(s * (x0 + 0.35), 2.8, 0, 0.7, 1.2, 3.4, { bevel: 0.06 }); k.detail(90, () => k.at(s * (x0 + 0.705), 0, 0, () => { k.decal('vent', -0.8, 2.8, 1.2, 0.7); k.decal('vent', 0.8, 2.8, 1.2, 0.7); k.decal('hazard', 0, 1.85, 6, 0.5, { z: -0.28 }); }, s * 90));
    }
    for (const z of [-3.9, 0, 3.9]) k.steel(css, w).box(0, H - 0.3, z, x0 * 2 - 0.4, 0.55, 0.6, { bevel: 0.04 }); k.steel('#8d9395', w).box(0, H + 0.4, 1.8, 2.6, 0.9, 2.6, { bevel: 0.05 });
    railing(k, [[-x0 - 0.2, H, -4.2], [x0 + 0.2, H, -4.2], [x0 + 0.2, H, 4.2], [-x0 - 0.2, H, 4.2], [-x0 - 0.2, H, -4.2]], { css: '#d8b63a', wear: w, toe: false });
    k.at(-x0 + 0.1, H - 2.3, -4.8, () => windscreen(k, 1.5, 2, 1.7, '#e0e0d8', w)); k.at(x0 + 0.42, 0, 3.4, () => ladder(k, 0, 2.2, H, 0, { cage: true }), 90);
    spreader(k, lift + 2.6, 0, H - 0.4, 12.19);
    if (p.b('load')) k.at(0, lift, 0, () => isoBox(k, { len: 12.192, css: LINERS.green, wear: 0.3, logo: 'logo3', code: 3 })); else k.opening(0, 1 + (lift + 1.4) / 2, -4.6, 3.1, Math.max(1.4, lift + 1));
    if (p.b('load') && lift > 2) k.opening(0, lift / 2 + 0.1, -6.2, 3.1, lift - 0.3);
    if (p.b('lights')) for (const s of [-1, 1]) flood(k, s * x0, H - 0.9, -4.4, 0, 50, true, 0.4, COOL, { power: 16, range: 34 });
    k.use(k.s.lamp('#ff9a1a', 6)).hit(null, () => k.cyl([0, H + 0.85, 1.2], [0, H + 1.08, 1.2], 0.09, 0.09, 10, { capB: true }));
  },
});

const reach = prefab({
  id: 'reach_stacker', en: 'Reach stacker', tr: 'Reach stacker (konteyner forklifti)', cat: 'vehicle', tags: ['port'],
  params: [num('boom', 'Boom angle (deg)', 'Bom açısı (derece)', 32, 5, 55), num('extend', 'Extension', 'Uzatma', 0.3, 0, 1, 0.1), bool('load', 'Carries a container', 'Konteyner taşır', true), color('color', 'Colour', 'Renk', '#d06a1e'), wear(0.25), seed(1)],
  build(k, p) {
    const a = p.n('boom'), css = p.s('color'), w = p.n('wear'), L = 9.2 + p.n('extend') * 4, py = 3.1, pz = 3.4;
    k.solid = 'metal';
    for (const s of [-1, 1]) { for (const q of [1.05, 1.78]) k.at(s * q, 0.9, -2.6, () => wheel(k, 0.9, 0.62, '#d8d6cc')); k.at(s * 1.5, 0.85, 3, () => wheel(k, 0.85, 0.6, '#d8d6cc')); }
    k.steel(css, w).box(0, 1.35, 0.2, 1.5, 0.9, 8, { bevel: 0.08 }); k.box(0, 1.9, 3.6, 3.1, 1.2, 2, { bevel: 0.14 }); k.box(0, 1.55, 0.5, 3.4, 0.5, 3.2, { bevel: 0.06 }); k.steel('#2c3033', w).box(0, 1.1, -2.6, 3.0, 0.5, 0.6, { bevel: 0.05 });
    k.detail(80, () => { k.at(0, 0, 4.61, () => { k.decal('vent', 0, 1.95, 1.8, 0.7); k.decal('hazard', 0, 1.42, 2.8, 0.22); }); for (const s of [-1, 1]) k.at(s * 1.71, 0, 0, () => k.decal('hazard', 0, 1.55, 3, 0.34), s * 90); });
    k.at(0, 1.8, 0.2, () => windscreen(k, 1.55, 1.75, 1.9, '#e3e3db', w * 0.6));
    for (const s of [-1, 1]) k.beam([s * 0.75, 2.3, pz + 0.2], [s * 0.75, py + 0.3, pz], 0.2, 0.7);
    // Telescopic boom from the rear pivot over the cab
    k.at(0, py, pz, () => {
      k.steel(css, w).box(0, 0, -3.6, 0.95, 1.05, 7.6, { bevel: 0.05 }); k.steel('#c9c7bd', w).box(0, 0, -4.4 - (L - 7.6) / 2, 0.74, 0.82, L - 1.2, { bevel: 0.04 }); k.steel(css, w).box(0, -0.2, -L, 0.95, 1.1, 0.9, { bevel: 0.08 });
      k.detail(120, () => { for (const s of [-1, 1]) k.at(s * 0.48, 0, -3.6, () => k.decal('logo1', 0, 0, 3.4, 0.85, { tint: '#ffffff' }), s * 90); });
    }, 0, a);
    const at = (d: number, o = 0): P3 => [0, py + Math.sin(a * DEG) * d + Math.cos(a * DEG) * o, pz - Math.cos(a * DEG) * d + Math.sin(a * DEG) * o];
    for (const s of [-1, 1]) { const e = at(5.2, -0.45); cylinder(k, [s * 0.95, 1.7, -1.5], [s * 0.6, e[1], e[2]], 0.15); }
    const tip = at(L, -0.3);
    k.steel('#3d4246', w).cyl([0, tip[1] - 0.9, tip[2]], [0, tip[1], tip[2]], 0.42, 0.42, 16, { caps: true });
    const y = tip[1] - 1.35;
    k.at(0, y, tip[2], () => k.at(0, 0, 0, () => { k.steel('#d3a019', 0.3).box(0, 0.25, 0, 0.95, 0.5, 6.6, { bevel: 0.05 }); for (const s of [-1, 1]) { k.box(0, 0.2, s * 4.6, 0.5, 0.32, 3, { bevel: 0.03 }); k.box(0, 0.15, s * 5.96, 2.4, 0.3, 0.26, { bevel: 0.03 }); } if (p.b('load')) k.at(0, -2.6, 0, () => isoBox(k, { len: 12.192, css: LINERS.white, wear: 0.25, logo: 'logo0', code: 0 })); }, 90));
    k.use(k.s.lamp('#ff9a1a', 6)).hit(null, () => k.cyl([0.5, 3.62, 0.6], [0.5, 3.82, 0.6], 0.08, 0.08, 10, { capB: true }));
  },
});

const quay = prefab({
  id: 'quay_wall', en: 'Quay edge', tr: 'Rıhtım kenarı', cat: 'industrial', tags: ['port', 'modular'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 40, 6, 200), num('depth', 'Wall depth (m)', 'Duvar derinliği (m)', 6, 1, 14, 0.5), num('apron', 'Apron (m)', 'Apron genişliği (m)', 6, 1, 40), bool('fenders', 'Fenders', 'Usturmaçalar', true), bool('rail', 'Crane rail', 'Vinç rayı', true), seed(1)],
  tex: [...TEX.conc, ...TEX.floor],
  build(k, p) {
    const L = p.n('length'), D = p.n('depth'), A = p.n('apron');
    // Water side is -z, the top of the quay is y = 0
    k.solid = 'concrete';
    slab(k, plan(-L / 2, 0, L / 2, A), [], 0, 0.6, (q) => concFloor(q, 0.78), (q) => conc(q, 0.8));
    conc(k, 0.78); for (let i = 0, n = Math.max(1, Math.round(L / 10)); i < n; i++) k.shade(k.r(0.7, 0.84)).box(-L / 2 + (i + 0.5) * L / n, -D / 2 - 0.1, 0.6, L / n - 0.04, D - 0.2, 1.2, { bevel: 0.03, align: true });
    conc(k, 0.9).box(0, 0.08, 0.28, L, 0.4, 0.62, { bevel: 0.05, align: true });
    k.at(0, 0, 0, () => { streaks(k, -L / 2, L / 2, -0.12, 1.8, { density: 0.9, z: 0.03 }); k.detail(200, () => { const n = Math.max(1, Math.round(L / 6)); for (let i = 0; i < n; i++) { k.decal('moss', L / 2 - (i + 0.5) * L / n, -D * 0.62, L / n * 1.05, D * 0.75, { z: 0.02, alpha: 0.95, flipX: i % 2 > 0 }); k.decal('grime', L / 2 - (i + 0.5) * L / n, -D * 0.45, L / n * 1.05, D * 0.7, { z: 0.012, alpha: 0.8 }); } }); }, 180);
    const n = Math.max(1, Math.round(L / 8));
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + (i + 0.5) * L / n;
      if (p.b('fenders')) { k.matte('#17171a', 0.25); for (const s of [-1.1, 1.1]) k.cyl([x + s, -0.9, 0], [x + s, -0.9, -0.75], 0.45, 0.4, 14); k.steel('#33383b', 0.5).box(x, -1.1, -0.85, 3.2, 2.2, 0.2, { bevel: 0.06 }); k.matte('#d8d5c8', 0.3).box(x, -1.1, -0.98, 3, 2, 0.07, { bevel: 0.02 }); k.hit(null, () => { k.steel('#4a4d4f', 0.75); for (const s of [-1, 1]) k.tube([[x + s * 1.4, -0.2, -0.8], [x + s * 1.7, -0.12, 0]], 0.035, 5); }); }
      const bx = x + L / n / 2 - 0.02; if (i < n - 1) { k.at(bx, 0.28, 0.75, () => { k.steel('#2c3a44', 0.45).lathe([[0.34, 0], [0.32, 0.06], [0.2, 0.12], [0.18, 0.42], [0.33, 0.52], [0.33, 0.64], [0.2, 0.72], [0, 0.73]], 16); }); }
    }
    k.at(-L / 2 + 2.4, 0, -0.06, () => ladder(k, 0, -D, 0.2, 0, { css: '#c9a227', wear: 0.6 }), 180);
    if (p.b('rail') && A > 3) { k.steel('#6b5a4c', 0.6).box(0, 0.05, 2.6, L, 0.12, 0.1); k.steel('#8e8f8d', 0.25).box(0, 0.115, 2.6, L, 0.02, 0.09); k.detail(160, () => k.floor('line', 0, 0, 3.6, L, 0.18, 0, 0.8, '#d9b23a')); }
    k.detail(140, () => { for (let i = 0; i < L / 3; i++) k.floor(k.pick(['stain0', 'tyre', 'crack0', 'stain0']), k.r(-L / 2 + 2, L / 2 - 2), 0, k.r(1.6, Math.max(1.7, A - 1)), k.r(1.5, 4), k.r(1, 2.4), k.r(-30, 30), 0.6); });
  },
});

const ship = prefab({
  id: 'cargo_ship', en: 'Container ship', tr: 'Konteyner gemisi', cat: 'vehicle', tags: ['port', 'landmark', 'large'],
  params: [num('length', 'Length (m)', 'Boy (m)', 120, 60, 220, 5), num('freeboard', 'Freeboard (m)', 'Borda yüksekliği (m)', 7, 3, 14, 0.5), num('draft', 'Draft shown (m)', 'Su altı (m)', 2, 0, 8, 0.5), num('cargo', 'Cargo', 'Yük', 0.7, 0, 1, 0.1), num('tiers', 'Tiers on deck', 'Güvertede kat', 4, 1, 7), color('color', 'Hull colour', 'Gövde rengi', '#1f3a52'), wear(0.3), bool('lights', 'Lights', 'Işıklar', true), seed(1)],
  build(k, p) {
    const L = p.n('length'), F = p.n('freeboard'), Dr = p.n('draft'), css = p.s('color'), w = p.n('wear'), B = clamp(L * 0.165, 12, 32), on = p.b('lights');
    k.solid = 'metal';
    // Waterline is y = 0, bow at -z. Half breadth of the hull at station t (0 stern, 1 bow) and height h (0 keel, 1 deck)
    const half = (t: number, h: number): number => { const bow = t > 0.72 ? 1 - ((t - 0.72) / 0.28) ** (1.35 + h * 1.5) : 1, st = t < 0.12 ? lerp(0.72 + 0.2 * h, 1, Math.sin(t / 0.12 * Math.PI / 2)) : 1; return Math.max(0.02, (B / 2) * bow * st * (h < 0.12 ? 0.93 : 1)); };
    const sheer = (t: number) => F + (t > 0.8 ? ((t - 0.8) / 0.2) ** 1.6 * 2.6 : 0), zAt = (t: number, y: number) => L / 2 - t * L - (t > 0.75 ? ((t - 0.75) / 0.25) * (y - F) * 0.32 : 0);
    const plate = (y0: (t: number) => number, y1: (t: number) => number, col: string, we: number, nv: number) => { for (const s of [1, -1]) k.steel(col, we).grid(44, nv, (u, v) => { const t = s > 0 ? 1 - u : u, y = lerp(y0(t), y1(t), v), h = (y + Dr + 1) / (F + Dr + 1); return [s * half(t, clamp(h, 0, 1)), y, zAt(t, y)]; }); };
    plate(() => -Dr - 0.02, () => 0.5, '#7a2a20', w + 0.12, 2); plate(() => 0.5, (t) => sheer(t), css, w * 0.8, 5);
    k.steel('#d8d6cc', w); for (const s of [-1, 1]) for (let i = 0; i < 43; i++) { const t0 = i / 43, t1 = (i + 1) / 43, y0 = sheer(t0) + 0.04, y1 = sheer(t1) + 0.04; k.hit(null, () => k.beam([s * half(t0, 1), y0, zAt(t0, y0)], [s * half(t1, 1), y1, zAt(t1, y1)], 0.22, 0.12)); }
    k.steel(css, w).quad([-half(0, 0.8), 0.5, L / 2], [half(0, 0.8), 0.5, L / 2], [half(0, 1), sheer(0), L / 2], [-half(0, 1), sheer(0), L / 2]);
    // Deck follows the hull outline
    k.steel('#6b3a2e', w + 0.1); { const n = 24; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, ya = sheer(a) - 0.05, yb = sheer(b) - 0.05; k.quad([-half(a, 1), ya, zAt(a, ya)], [half(a, 1), ya, zAt(a, ya)], [half(b, 1), yb, zAt(b, yb)], [-half(b, 1), yb, zAt(b, yb)]); } }
    for (const s of [-1, 1]) railing(k, Array.from({ length: 21 }, (_, i): P3 => { const t = 0.02 + i / 20 * 0.96, y = sheer(t); return [s * (half(t, 1) - 0.15), y, zAt(t, y)]; }), { css: '#d8d6cc', wear: w, toe: false, every: 2.4, far: 130 });
    k.detail(500, () => { for (const s of [-1, 1]) k.at(s * (B / 2 + 0.02), 0, 0, () => { const lw = Math.min(L * 0.36, 44); k.decal('logo0', 0, F * 0.58, lw, Math.min(lw * 0.23, F * 0.6), { tint: '#e6e4dc', z: 0.03 }); streaks(k, -L * 0.33, L * 0.18, F, F * 0.8, { rust: true, density: w * 1.4, z: 0.02 }); }, s * 90); }, false);
    // Superstructure aft
    const sz = L / 2 - L * 0.12, sw = B * 0.86, lv = Math.max(4, p.n('tiers') + 1), sh = 2.7, sd = Math.max(8, L * 0.075); 
    k.steel('#dad9d1', w * 0.7); for (let i = 0; i < lv; i++) { const q = i === lv - 1 ? 1.06 : 1 - i * 0.02, d = sd * (i < 2 ? 1 : 0.8); k.steel('#dad9d1', w * 0.7).box(0, F + (i + 0.5) * sh, sz + (sd - d) / 2, sw * q, sh - 0.12, d, { bevel: 0.05 }); k.steel('#8c9190', w).box(0, F + (i + 1) * sh - 0.05, sz + (sd - d) / 2, sw * q + 1.4, 0.12, d + 1.2); for (const s of [-1, 1]) k.at(0, F + i * sh, sz + (sd - d) / 2 + s * d / 2, () => { k.detail(260, () => { if (i === lv - 1) { k.use(on ? k.s.lamp(WARM, 1.2) : k.s.glass); k.hit(null, () => k.quad([-sw * 0.48, 1.0, 0.03], [sw * 0.48, 1.0, 0.03], [sw * 0.48, 2.0, 0.03], [-sw * 0.48, 2.0, 0.03], { uv: [[0, 0], [6, 0], [6, 0.6], [0, 0.6]] })); k.steel('#dad9d1', 0.1); for (let x = -5; x <= 5; x++) k.box(x * sw * 0.09, 1.5, 0.04, 0.08, 1, 0.05); } else for (let x = -3; x <= 3; x++) { k.use(on && k.chance(0.5) ? k.s.lamp(WARM, 1.5) : k.s.glass); k.hit(null, () => k.quad([x * sw * 0.125 - 0.3, 1.1, 0.03], [x * sw * 0.125 + 0.3, 1.1, 0.03], [x * sw * 0.125 + 0.3, 1.75, 0.03], [x * sw * 0.125 - 0.3, 1.75, 0.03], { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] })); } }); streaks(k, -sw / 2, sw / 2, sh - 0.2, 1.4, { rust: true, z: 0.01, density: 0.4, alpha: 0.6 }); }, s > 0 ? 0 : 180); railing(k, [[-sw * q / 2 - 0.6, F + (i + 1) * sh, sz + sd / 2 + 0.5], [-sw * q / 2 - 0.6, F + (i + 1) * sh, sz + sd / 2 - d - 0.5], [sw * q / 2 + 0.6, F + (i + 1) * sh, sz + sd / 2 - d - 0.5], [sw * q / 2 + 0.6, F + (i + 1) * sh, sz + sd / 2 + 0.5]], { css: '#d8d6cc', wear: w, toe: false, every: 2.2, far: 90 }); }
    const ty = F + lv * sh; k.steel(css, w).box(0, ty + 1.8, sz + sd * 0.28, 3.4, 3.6, 2.8, { bevel: 0.3 }); k.steel('#232527', 0.4).cyl([-0.5, ty + 3.4, sz + sd * 0.28], [-0.5, ty + 4.6, sz + sd * 0.28], 0.35, 0.35, 12, { capB: true }); k.cyl([0.6, ty + 3.4, sz + sd * 0.28], [0.6, ty + 4.3, sz + sd * 0.28], 0.25, 0.25, 12, { capB: true });
    k.steel('#dad9d1', w); lattice(k, [0, ty, sz - sd * 0.2], [0, ty + 7, sz - sd * 0.2], { w0: 1.1, w1: 0.4, bays: 6, chord: 0.09, brace: 0.05, faces: 3, style: 'z' }); k.steel('#e4e3dc', 0.05).box(0, ty + 5.2, sz - sd * 0.2 - 0.5, 3.4, 0.22, 0.3, { bevel: 0.05 }); k.cyl([0, ty + 7, sz - sd * 0.2], [0, ty + 7.6, sz - sd * 0.2], 0.3, 0.3, 12, { caps: true });
    // Forecastle: windlass and foremast; hatch covers with cargo between
    const fz = -L * 0.38, fy = sheer(0.9); k.steel('#d8d6cc', w).cyl([0, fy, fz], [0, fy + 9, fz], 0.32, 0.16, 12); k.box(0, fy + 7, fz, 2.4, 0.15, 0.3); k.steel('#47525a', w); for (const s of [-1, 1]) { k.cyl([s * 1.2 - 0.6, sheer(0.93) + 0.7, -L * 0.42], [s * 1.2 + 0.6, sheer(0.93) + 0.7, -L * 0.42], 0.5, 0.5, 14, { caps: true }); k.box(s * 1.2, sheer(0.93) + 0.3, -L * 0.42, 1.5, 0.6, 1.4, { bevel: 0.05 }); }
    const z0 = sz - sd / 2 - 3.4, z1 = -L * 0.335, bays = Math.max(1, Math.floor((z0 - z1) / 13.4)), nc = Math.floor((B - 1) / 2.5);
    for (let b = 0; b < bays; b++) {
      const z = z0 - (b + 0.5) * 13.4; k.steel('#7c8487', w).box(0, F + 0.65, z, B - 1.6, 1.2, 12.6, { bevel: 0.05 });
      const hs = Array.from({ length: nc }, () => (k.chance(p.n('cargo') * 1.15) ? Math.max(1, Math.round(p.n('tiers') * k.r(0.55, 1.05))) : 0));
      for (let c = 0; c < nc; c++) for (let t = 0; t < Math.min(hs[c], p.n('tiers')); t++) k.at((c - (nc - 1) / 2) * 2.5, F + 1.26 + t * 2.6, z, () => isoBox(k, { len: 12.19, css: LINERS[k.pick(NAMES)], wear: w * k.r(0.4, 1.4), hide: { l: (hs[c - 1] ?? 0) > t, r: (hs[c + 1] ?? 0) > t, t: t < hs[c] - 1, b: true }, logo: k.chance(0.6) ? (`logo${k.i(0, 3)}` as Cell) : null, near: 0, far: 120 }));
      if (b < bays - 1) { k.steel('#8b9294', w); for (const x of [-B / 2 + 0.7, B / 2 - 0.7]) k.box(x, F + 3.4, z - 6.7, 0.3, 6.8, 0.5); for (const y of [2.6, 5.2]) k.box(0, F + 1.2 + y, z - 6.7, B - 1.4, 0.18, 0.6); }
    }
    if (on) { flood(k, 0, ty + 3.2, sz - sd * 0.2 - 0.6, 0, 34, true, 0.6, COOL, { power: 70, range: L * 0.9 }); for (const [x, c] of [[-1, '#ff2a1a'], [1, '#23ff66']] as const) k.use(k.s.lamp(c, 5)).hit(null, () => k.box(x * (sw * 0.53), F + (lv - 0.4) * sh, sz - sd * 0.42, 0.25, 0.3, 0.3)); }
  },
});

export const port = [container, stack, sts, gantry, straddle, reach, quay, ship];
