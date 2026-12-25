// Pieces that only the container port needs: ground markings, crane rail, yard truck, breakwater, gate canopy, scanner portal, mooring ropes, tug, harbour light.
import { registerPrefabs } from '../../world/prefabs/registry';
import { bool, color, num, prefab, seed, select, wear } from '../../world/prefabs/industrial/define';
import type { Kit, P3 } from '../../world/prefabs/industrial/kit';
import { conc, concFloor, COOL, flood, footing, plan, puddle, slab, streaks, TEX, WARM } from '../../world/prefabs/industrial/parts';
import { isoBox, LINERS } from '../../world/prefabs/industrial/port';
import type { Cell } from '../../world/prefabs/industrial/surfaces';
import { lamp, wheel, windscreen } from '../../world/prefabs/industrial/vehicle';

const YELLOW = '#d9b23a', WHITE = '#d9d7cd';
const LIVERIES: [string, string, string][] = [['mix', 'Random', 'Rastgele'], ...Object.keys(LINERS).map((c): [string, string, string] => [c, c, c])];

/** Painted line on the ground in pieces of about four metres, so that the worn pattern of the atlas is not stretched. */
function stripe(k: Kit, a: [number, number], b: [number, number], w: number, tint: string, alpha = 0.85): void {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 4)), rot = -Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; k.floor('line', a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t, L / n, w, rot, alpha * k.r(0.75, 1), tint); }
}
const digits = (k: Kit, n: number, x: number, z: number, s: number, tint: string, rot = 0) => k.floor(`n${Math.min(6, Math.max(1, n))}` as Cell, x, 0.002, z, s, s, rot, 0.85, tint);

const lane = prefab({
  id: 'port_lane', en: 'Yard lane markings', tr: 'Saha şerit çizgileri', cat: 'industrial', tags: ['port', 'ground'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 25, 4, 120, 0.1), num('width', 'Width (m)', 'Genişlik (m)', 7, 2, 30, 0.1), num('lanes', 'Lanes', 'Şerit', 2, 1, 4), bool('arrows', 'Arrows', 'Oklar', true), num('number', 'Block number', 'Blok numarası', 0, 0, 6), num('wet', 'Puddles', 'Su birikintisi', 0.5, 0, 1, 0.1), color('color', 'Colour', 'Renk', YELLOW), seed(1)],
  build(k, p) {
    // Runs along z, traffic on the right hand side
    const L = p.n('length'), W = p.n('width'), n = p.n('lanes'), css = p.s('color');
    k.detail(260, () => {
      for (const s of [-1, 1]) stripe(k, [s * W / 2, -L / 2], [s * W / 2, L / 2], 0.16, css);
      for (let i = 1; i < n; i++) { const x = -W / 2 + (i / n) * W; for (let z = -L / 2 + 1.5; z < L / 2 - 2; z += 6) k.floor('line', x, 0, z + 1.5, 3, 0.14, 90, k.r(0.5, 0.85), WHITE); }
      if (p.b('arrows')) for (let i = 0; i < n; i++) k.floor('arrow', -W / 2 + ((i + 0.5) / n) * W, 0.002, k.r(-1, 1), 1.9, 3.8, n > 1 && i < n / 2 ? 180 : 0, 0.75, WHITE);
      if (p.n('number')) for (const s of [-1, 1]) digits(k, p.n('number'), s * (W / 2 - 1.6), s * (L / 2 - 2.4), 2.2, css, s > 0 ? 0 : 180);
    });
    k.detail(170, () => {
      for (let i = 0; i < L / 5; i++) k.floor(k.pick(['tyre', 'tyre', 'stain0', 'crack0', 'stain0']), k.r(-W / 2, W / 2), 0.004, k.r(-L / 2, L / 2), k.r(2, 6), k.r(0.6, 1.8), k.r(75, 105), k.r(0.35, 0.7));
    });
    for (let i = 0; i < p.n('wet') * L / 12; i++) puddle(k, k.r(-W / 2, W / 2), 0.004, k.r(-L / 2, L / 2), k.r(1.6, 5), k.r(1.2, 3.2));
  },
});

const slots = prefab({
  id: 'port_slots', en: 'Container slots on the ground', tr: 'Yerdeki konteyner yerleri', cat: 'industrial', tags: ['port', 'ground'],
  params: [num('cols', 'Side by side', 'Yan yana', 5, 1, 12), num('number', 'Number', 'Numara', 1, 1, 6), bool('hatch', 'No parking hatch', 'Tarama', false), num('wet', 'Puddles', 'Su birikintisi', 0.5, 0, 1, 0.1), seed(1)],
  build(k, p) {
    const n = p.n('cols'), W = n * 2.498, L = 12.2;
    k.detail(260, () => {
      for (let i = 0; i <= n; i++) stripe(k, [-W / 2 + i * 2.498, -L / 2], [-W / 2 + i * 2.498, L / 2], 0.1, WHITE, 0.7);
      for (const s of [-1, 1]) stripe(k, [-W / 2, s * L / 2], [W / 2, s * L / 2], 0.1, WHITE, 0.7);
      if (p.b('hatch')) for (let i = 0; i < W / 2.5; i++) k.floor('hazard', -W / 2 + 1.25 + i * 2.5, 0.002, 0, 2.4, 0.6, 0, 0.8);
      digits(k, p.n('number'), -W / 2 + 1.25, L / 2 - 1.6, 1.9, YELLOW); digits(k, p.n('number'), W / 2 - 1.25, -L / 2 + 1.6, 1.9, YELLOW, 180);
    });
    k.detail(150, () => { for (let i = 0; i < n * 2; i++) k.floor(k.pick(['stain0', 'tyre', 'crack0', 'rust1']), k.r(-W / 2, W / 2), 0.004, k.r(-L / 2, L / 2), k.r(1, 3.4), k.r(0.6, 2), k.r(0, 360), k.r(0.3, 0.7)); });
    for (let i = 0; i < p.n('wet') * n * 0.5; i++) puddle(k, k.r(-W / 2, W / 2), 0.004, k.r(-L / 2, L / 2), k.r(1.4, 4.2), k.r(1.2, 3));
  },
});

const rail = prefab({
  id: 'port_rail', en: 'Crane rail', tr: 'Vinç rayı', cat: 'industrial', tags: ['port', 'ground'], tex: [...TEX.floor],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 60, 6, 200), seed(1)],
  build(k, p) {
    const L = p.n('length'), n = Math.round(L / 6);
    // Ground beam a finger above the asphalt, rail in a groove, runs along x
    concFloor(k, 0.72); for (let i = 0; i < n; i++) k.shade(k.r(0.64, 0.8)).box(-L / 2 + (i + 0.5) * L / n, -0.14, 0, L / n - 0.02, 0.34, 1.3, { bevel: 0.02, align: true });
    k.steel('#8e8f8d', 0.3).box(0, 0.055, 0, L, 0.05, 0.1); k.hit(null, () => k.matte('#121110').box(0, 0.031, 0, L, 0.006, 0.26));
    k.detail(220, () => { for (const s of [-1, 1]) stripe(k, [-L / 2, s * 1.1], [L / 2, s * 1.1], 0.16, YELLOW); });
    k.detail(120, () => { for (let i = 0; i < L / 4; i++) k.floor(k.pick(['rust1', 'stain0', 'tyre']), k.r(-L / 2 + 1, L / 2 - 1), 0.03, k.r(-0.4, 0.4), k.r(0.8, 2.4), k.r(0.4, 0.9), 0, 0.6); });
  },
});

/** Tractors and trailers stand all over the yard, so their wheels are plain discs from some way off. */
function tyre(k: Kit, r: number, w: number): void {
  k.near(55); wheel(k, r, w);
  k.far(55).hit(null, () => { for (const [q, h, css] of [[r, w / 2, '#1b1b1c'], [r * 0.55, w / 2 + 0.012, '#c9c7bd']] as const) k.matte(css, 0.3).cyl([-h, 0, 0], [h, 0, 0], q, q, 10, { caps: true }); });
  k.all();
}
const truck = prefab({
  id: 'port_truck', en: 'Terminal tractor with trailer', tr: 'Terminal çekicisi ve dorse', cat: 'vehicle', tags: ['port'],
  params: [select('load', 'Load', 'Yük', 'mix', [['none', 'Empty', 'Boş'], ...LIVERIES]), color('color', 'Colour', 'Renk', '#d9a31c'), bool('lights', 'Lights', 'Işıklar', true), bool('tractor', 'Tractor', 'Çekici', true), wear(0.18), seed(1)],
  build(k, p) {
    const css = p.s('color'), w = p.n('wear'), load = p.s('load'), on = p.b('lights');
    k.solid = 'metal';
    // Skeletal trailer, long axis z, drives towards -z
    k.steel('#8d2f24', w + 0.12); for (const x of [-0.48, 0.48]) k.ibeam([x, 1.0, -5.6], [x, 1.0, 6.5], 0.34, 0.16);
    for (const z of [-5.9, -2, 2, 6.0]) k.box(0, 1.14, z, 2.4, 0.16, 0.22, { bevel: 0.02 }); for (const z of [-4, 0, 4]) k.box(0, 1.0, z, 1, 0.2, 0.12);
    for (const z of [4.1, 5.5]) { for (const s of [-1, 1]) k.at(s * 0.92, 0.51, z, () => tyre(k, 0.51, 0.52)); k.steel('#2d2f31', 0.4).cyl([-0.8, 0.51, z], [0.8, 0.51, z], 0.09, 0.09, 8); }
    k.steel('#2d2f31', 0.3).box(0, 0.78, 6.4, 2.3, 0.14, 0.12, { bevel: 0.02 });
    for (const s of [-1, 1]) { lamp(k, s * 0.95, 0.8, 6.5, 0.34, 0.12, '#ff2418', on ? 3 : 0, 180); if (!p.b('tractor')) k.steel('#5c6164', 0.4).box(s * 0.7, 0.45, -4.2, 0.14, 0.9, 0.14); }
    k.detail(90, () => { k.at(0, 0.78, 6.47, () => k.decal('hazard', 0, 0, 1.4, 0.12)); });
    if (load !== 'none') { const names = Object.keys(LINERS) as (keyof typeof LINERS)[], i = k.i(0, 3); k.at(0, 1.22, 0.1, () => isoBox(k, { len: 12.192, css: LINERS[load in LINERS ? (load as keyof typeof LINERS) : k.pick(names)], wear: k.r(0.08, 0.3), logo: `logo${i}` as Cell, code: i, far: 120 })); }
    if (!p.b('tractor')) return;
    // Tractor: narrow cab on the left, engine to the right of it
    k.steel('#26282a', 0.3).box(0, 0.86, -6.7, 0.95, 0.3, 5.2, { bevel: 0.03 }); k.cyl([0, 1.02, -5.4], [0, 1.12, -5.4], 0.5, 0.5, 16, { caps: true });
    for (const s of [-1, 1]) { k.at(s * 0.98, 0.52, -8.2, () => tyre(k, 0.52, 0.34)); k.at(s * 0.9, 0.52, -5.3, () => tyre(k, 0.52, 0.56)); k.steel(css, w).box(s * 0.98, 1.16, -8.2, 0.42, 0.08, 1.2, { bevel: 0.03 }); }
    k.steel(css, w).box(0, 0.72, -9.15, 2.4, 0.42, 0.34, { bevel: 0.06 }); k.box(0.62, 1.42, -8.25, 1.05, 0.92, 1.9, { bevel: 0.1 }); k.steel('#26282a', 0.2).box(-0.56, 1.0, -7.9, 1.25, 0.2, 1.8);
    k.at(-0.56, 1.1, -7.95, () => windscreen(k, 1.3, 1.95, 1.75, css, w, { rake: 0.22 }));
    k.metal('#a9adae', 0.2).cyl([1.02, 1.8, -7.2], [1.02, 3.3, -7.2], 0.07, 0.07, 10); k.detail(90, () => { k.at(1.155, 1.45, -8.3, () => k.decal('vent', 0, 0, 1.2, 0.6), 90); k.at(0, 0.72, -9.33, () => k.decal('hazard', 0, 0, 2.2, 0.3), 180); });
    for (const s of [-1, 1]) lamp(k, s * 0.92, 0.78, -9.34, 0.3, 0.16, '#fff1d6', on ? 14 : 0);
    k.use(k.s.lamp('#ff9a1a', on ? 6 : 0.5)).hit(null, () => k.cyl([-0.2, 3.12, -7.6], [-0.2, 3.3, -7.6], 0.08, 0.08, 10, { capB: true }));
    if (on) k.light({ type: 'spot', pos: [0, 0.8, -9.5], dir: [0, -0.12, -1], color: WARM, intensity: 3, range: 22, angle: 44, bake: true });
  },
});

/** Four legged concrete block as it lies on every modern breakwater. */
function tetrapod(k: Kit, s: number): void {
  const h = s * 0.82, r0 = s * 0.33, r1 = s * 0.2;
  for (const [x, y, z] of [[0, 1, 0], [0.943, -0.333, 0], [-0.471, -0.333, 0.816], [-0.471, -0.333, -0.816]] as P3[]) {
    k.near(110).cyl([0, 0, 0], [x * h, y * h, z * h], r0, r1, 7, { capB: true });
    k.far(110).hit(null, () => k.cyl([0, 0, 0], [x * h, y * h, z * h], r0, r1, 4, { capB: true }));
  }
  k.all();
}
const breakwater = prefab({
  id: 'port_breakwater', en: 'Breakwater', tr: 'Dalgakıran', cat: 'structure', tags: ['port', 'modular', 'water'], tex: [...TEX.conc, ...TEX.floor],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 20, 8, 60), num('height', 'Crest height (m)', 'Üst kot (m)', 3.2, 1.5, 7, 0.1), bool('head', 'Round end', 'Yuvarlak uç', false), seed(1)],
  build(k, p) {
    // Sea side -z, the water line is y = 0
    const L = p.n('length'), H = p.n('height');
    k.solid = 'concrete';
    slab(k, plan(-L / 2, -2.2, L / 2, 2.6), [], H, 1.4, (q) => concFloor(q, 0.72), (q) => conc(q, 0.7));
    conc(k, 0.74).box(0, H + 0.55, -1.85, L, 1.1, 0.7, { bevel: 0.05, align: true });
    k.at(0, 0, 2.6, () => { streaks(k, -L / 2, L / 2, H, 1.4, { density: 0.8, z: 0.004 }); footing(k, -L / 2, L / 2, H - 1.4, 0.9, { moss: 0.9 }); });
    conc(k, 0.62).box(0, -0.9, 0.2, L, 2 * (H - 1.2) + 0.6, 9, { skip: '-y' });
    for (const side of [-1, 1]) for (let row = 0; row < (side < 0 ? 4 : 3); row++) {
      const n = Math.round(L / 1.95);
      for (let i = 0; i < n; i++) k.at(-L / 2 + (i + 0.5 + (row % 2) * 0.35) * (L / n) + k.r(-0.25, 0.25), H - 0.5 - row * 1.25 + k.r(-0.2, 0.2), side * (3.6 + row * 1.7) + (side > 0 ? 0.6 : 0), () => { conc(k, k.r(0.5, 0.82) * (row > 1 ? 0.72 : 1)); tetrapod(k, k.r(1.35, 1.6)); }, k.r(0, 360), k.r(-40, 40), k.r(-40, 40));
    }
    if (p.b('head')) for (let i = 0; i < 26; i++) { const a = -Math.PI / 2 + (i % 9) / 8 * Math.PI, r = 4 + Math.floor(i / 9) * 1.8; k.at(L / 2 + Math.cos(a) * r - 1.5, H - 0.6 - Math.floor(i / 9) * 1.25, Math.sin(a) * r, () => { conc(k, k.r(0.5, 0.8)); tetrapod(k, 1.5); }, k.r(0, 360), k.r(-40, 40), k.r(-40, 40)); }
  },
});

const gate = prefab({
  id: 'port_gate', en: 'Terminal gate', tr: 'Liman giriş kapısı', cat: 'structure', tags: ['port', 'gap', 'landmark'], tex: [...TEX.conc, ...TEX.floor],
  params: [num('lanes', 'Lanes', 'Şerit', 4, 2, 6), num('height', 'Clear height (m)', 'Geçiş yüksekliği (m)', 5.6, 4, 8, 0.1), color('color', 'Colour', 'Renk', '#1f4a78'), bool('lights', 'Lights', 'Işıklar', true), seed(1)],
  build(k, p) {
    // Trucks pass along z
    const n = p.n('lanes'), H = p.n('height'), css = p.s('color'), on = p.b('lights'), lw = 3.8, iw = 1.7, step = lw + iw, W = n * step + iw, D = 11;
    k.solid = 'concrete';
    for (let i = 0; i <= n; i++) {
      const x = (i - n / 2) * step;
      concFloor(k, 0.85).box(x, 0.09, 0, iw, 0.22, D + 3, { bevel: 0.05, align: true });
      k.hit('metal', () => { for (const z of [-D / 2 + 1, D / 2 - 1]) k.steel('#c9ccca', 0.12).cyl([x, 0.2, z], [x, H, z], 0.17, 0.17, 12); for (const z of [-1, 1]) k.steel(YELLOW, 0.25).cyl([x, 0.2, z * (D / 2 + 1)], [x, 1.25, z * (D / 2 + 1)], 0.13, 0.13, 10, { capB: true }); });
      k.detail(110, () => { for (const z of [-1, 1]) k.at(x, 0.1, z * (D / 2 + 1.51), () => k.decal('hazard', 0, 0, iw, 0.2), z > 0 ? 0 : 180); });
      if (i < n) {
        k.at(x, 0.2, 0.4, () => { windscreen(k, 1.3, 2.45, 2.6, '#dcdcd4', 0.08, { rake: 0 }); if (on) { k.use(k.s.lamp(COOL, 7)).hit(null, () => k.box(0, 2.3, 0, 0.9, 0.03, 1.4)); k.light({ type: 'point', pos: [0, 2.1, 0], color: COOL, intensity: 0.8, range: 8, bake: true }); } });
        // Barrier arm, every other one is open
        const up = i % 2 === 0, bz = -2.4; k.hit('metal', () => { k.steel('#d8d6cc', 0.1).box(x + 0.5, 0.75, bz, 0.34, 1.1, 0.34, { bevel: 0.03 }); k.steel('#c8322a', 0.08).beam([x + 0.5, 1.15, bz], up ? [x + 0.62, 1.15 + lw - 0.4, bz] : [x + lw + 0.3, 1.2, bz], 0.09, 0.12); });
        k.opening(x + step / 2, H / 2, 0, lw - 0.6, H - 0.8);
        // Lane signal in the front edge of the roof
        k.at(x + step / 2, H + 0.6, D / 2 + 0.33, () => { k.matte('#0e0f11').box(0, 0, 0, 1.1, 0.8, 0.08); k.use(k.s.lamp(up ? '#27e06a' : '#ff3424', on ? 9 : 0.6)).hit(null, () => { if (up) { k.box(0, 0.05, 0.05, 0.09, 0.5, 0.02); for (const s of [-1, 1]) k.at(s * 0.11, -0.12, 0.05, () => k.box(0, 0, 0, 0.09, 0.34, 0.02), 0, 0, -s * 45); } else for (const s of [-1, 1]) k.at(0, 0, 0.05, () => k.box(0, 0, 0, 0.09, 0.66, 0.02), 0, 0, s * 45); }); });
      }
    }
    k.hit('metal', () => {
      k.steel('#cfd2cf', 0.1).box(0, H + 0.6, 0, W + 1.2, 0.9, D, { bevel: 0.06 }); k.steel(css, 0.14); for (const z of [-1, 1]) k.box(0, H + 0.62, z * (D / 2 + 0.12), W + 1.6, 1.25, 0.32, { bevel: 0.05 }); for (const s of [-1, 1]) k.box(s * (W / 2 + 0.72), H + 0.62, 0, 0.3, 1.25, D + 0.4, { bevel: 0.05 });
      k.steel('#8d9395', 0.3); for (const x of [-W * 0.22, W * 0.25]) k.box(x, H + 1.45, 1, 2.2, 0.9, 1.6, { bevel: 0.05 });
    });
    k.detail(260, () => { for (const z of [-1, 1]) k.at(0, H + 0.62, z * (D / 2 + 0.285), () => { k.decal('logo0', -W * 0.36, 0, 4.4, 1.1, { tint: '#f1efe8' }); k.decal('logo2', W * 0.36, 0, 4.4, 1.1, { tint: '#f1efe8' }); }, z > 0 ? 0 : 180); });
    if (on) for (let i = 0; i < n; i++) flood(k, (i - n / 2 + 0.5) * step, H + 0.1, 1.5, 0, 88, true, 0.45, COOL, { power: 4, range: 12 });
  },
});

const scanner = prefab({
  id: 'port_scanner', en: 'Truck scanner portal', tr: 'Tır tarama kapısı', cat: 'structure', tags: ['port', 'gap'], tex: [...TEX.conc, ...TEX.floor],
  params: [num('width', 'Clear width (m)', 'Geçiş genişliği (m)', 4.6, 3, 8, 0.1), num('height', 'Clear height (m)', 'Geçiş yüksekliği (m)', 5, 3, 8, 0.1), color('color', 'Colour', 'Renk', '#d9a31c'), bool('lights', 'Lights', 'Işıklar', true), seed(1)],
  build(k, p) {
    const W = p.n('width'), H = p.n('height'), css = p.s('color'), on = p.b('lights');
    for (const s of [-1, 1]) {
      const x = s * (W / 2 + 0.55);
      k.solid = 'concrete'; concFloor(k, 0.8).box(x, 0.12, 0, 1.5, 0.26, 5, { bevel: 0.05, align: true });
      k.solid = 'metal'; k.steel('#d4d6d1', 0.1).box(x, 0.25 + H / 2, 0, 0.9, H, 2, { bevel: 0.07 }); k.steel(css, 0.18); for (const z of [-1.12, 1.12]) k.box(x, 0.25 + H / 2, z, 1, H + 0.1, 0.24, { bevel: 0.04 });
      for (const z of [-2.1, 2.1]) k.steel(YELLOW, 0.3).cyl([x, 0.2, z], [x, 1.3, z], 0.12, 0.12, 10, { capB: true });
      k.detail(120, () => { for (const z of [-1, 1]) k.at(x, 1.1, z * 1.245, () => k.decal('hazard', 0, 0, 0.95, 1.4, { rot: 0 }), z > 0 ? 0 : 180); k.at(x - s * 0.455, 1.6, 0, () => { k.decal('danger', -0.4, 0.4, 0.4, 0.4); k.decal('vent', 0.35, 0.4, 0.8, 0.5); }, -s * 90); });
    }
    k.steel('#d4d6d1', 0.1).box(0, H + 0.72, 0, W + 2, 0.9, 2, { bevel: 0.07 }); k.steel(css, 0.18); for (const z of [-1.12, 1.12]) k.box(0, H + 0.72, z, W + 2.1, 1, 0.24, { bevel: 0.04 });
    if (on) {
      k.use(k.s.lamp('#ffb021', 6)).hit(null, () => { for (const s of [-1, 1]) k.cyl([s * (W / 2 + 0.5), H + 1.22, 0], [s * (W / 2 + 0.5), H + 1.44, 0], 0.1, 0.1, 10, { capB: true }); });
      k.use(k.s.lamp('#8fd0ff', 9)).hit(null, () => { for (const s of [-1, 1]) k.box(s * (W / 2 + 0.085), H / 2 + 0.3, 0, 0.03, H * 0.8, 0.07); k.box(0, H + 0.255, 0, W * 0.8, 0.03, 0.07); });
      k.light({ type: 'point', pos: [0, H * 0.6, 0], color: '#8fd0ff', intensity: 2.2, range: 14, bake: true, realtime: true });
    }
    k.opening(0, 0.15 + H / 2, 0, W - 0.3, H - 0.4);
  },
});

const rope = prefab({
  id: 'port_rope', en: 'Mooring line', tr: 'Bağlama halatı', cat: 'prop', tags: ['port'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 20, 2, 80, 0.1), num('rise', 'Rise (m)', 'Yükselme (m)', 6, -20, 20, 0.1), num('sag', 'Sag (m)', 'Sarkma (m)', 1.2, 0, 8, 0.1), color('color', 'Colour', 'Renk', '#8c7d55')],
  build(k, p) {
    // From the bollard at the origin towards -z
    const L = p.n('length'), R = p.n('rise'), sag = p.n('sag'), n = 9;
    k.solid = 'rubber';
    for (const x of [-0.12, 0.12]) k.steel(p.s('color'), 0.1).tube(Array.from({ length: n }, (_, i): P3 => { const t = i / (n - 1); return [x * (1 - t * 0.6), t * R - 4 * sag * t * (1 - t), -t * L]; }), 0.045, 5);
  },
});

/** Harbour tug, 25 m. The urban fishing boat would bring two plank textures of its own; this one is painted steel and rubber. */
const tug = prefab({
  id: 'port_tug', en: 'Harbour tug', tr: 'Liman römorkörü', cat: 'vehicle', tags: ['port', 'water'],
  params: [num('length', 'Length (m)', 'Boy (m)', 25, 12, 34), color('color', 'Hull', 'Gövde', '#1c2f3d'), color('house', 'Funnel', 'Baca', '#c8542a'), bool('lights', 'Lights', 'Işıklar', true), wear(0.2), seed(1)],
  build(k, p) {
    // Waterline y = 0, bow at -z
    const L = p.n('length'), B = L * 0.36, css = p.s('color'), w = p.n('wear'), on = p.b('lights'), f = L / 25;
    const half = (t: number, h: number) => (B / 2) * (t > 0.55 ? Math.sqrt(Math.max(0.0004, 1 - ((t - 0.55) / 0.45) ** 2.4)) : t < 0.14 ? 0.8 + 0.2 * Math.sin(t / 0.14 * Math.PI / 2) : 1) * (0.86 + 0.14 * h);
    const deck = (t: number) => f * (1.35 + (t > 0.45 ? ((t - 0.45) / 0.55) ** 2 * 1.9 : 0)), z = (t: number) => L / 2 - t * L;
    k.solid = 'metal';
    for (const s of [1, -1]) {
      const side = (y0: (t: number) => number, y1: (t: number) => number, col: string, nv: number) => k.steel(col, w).grid(30, nv, (u, v) => { const t = s > 0 ? 1 - u : u, y = y0(t) + (y1(t) - y0(t)) * v, h = Math.min(1, Math.max(0, (y + 1.6) / (deck(t) + 1.6))); return [s * half(t, h), y, z(t)]; });
      side(() => -1.6, () => 0.35, '#6e2a22', 1); side(() => 0.35, (t) => deck(t) + 0.75 * f, css, 2);
      side((t) => deck(t) + 0.55 * f, (t) => deck(t) + 0.78 * f, '#d8d5c8', 1);
      // Rubber all around the deck edge, tyres on the shoulders
      k.hit('rubber', () => { for (let i = 0; i < 22; i++) { const a = 0.02 + i / 22 * 0.97, b = 0.02 + (i + 1) / 22 * 0.97; k.matte('#151517', 0.2).cyl([s * (half(a, 0.9) + 0.12), deck(a) - 0.1, z(a)], [s * (half(b, 0.9) + 0.12), deck(b) - 0.1, z(b)], 0.22 * f, 0.22 * f, 8); } });
      k.detail(160, () => { k.matte('#1b1b1d', 0.4); for (let i = 0; i < 5; i++) { const t = 0.24 + i * 0.09; k.at(s * (half(t, 0.8) + 0.28), 0.55 * f, z(t), () => k.lathe([[0.26, -0.12], [0.5, -0.13], [0.56, 0], [0.5, 0.13], [0.26, 0.12], [0.26, -0.12]], 14), 0, 0, 90); } }, true);
    }
    k.steel(css, w).quad([-half(0, 0), -1.6, z(0)], [half(0, 0), -1.6, z(0)], [half(0, 1), deck(0) + 0.75 * f, z(0)], [-half(0, 1), deck(0) + 0.75 * f, z(0)], { back: true });
    k.steel('#7a3a2c', w + 0.1); for (let i = 0; i < 20; i++) { const a = i / 20, b = (i + 1) / 20; k.quad([-half(a, 1), deck(a), z(a)], [half(a, 1), deck(a), z(a)], [half(b, 1), deck(b), z(b)], [-half(b, 1), deck(b), z(b)]); }
    // Deck house, wheelhouse, funnels
    const d = deck(0.5), wh = '#e2e1d9', hz = z(0.58);
    k.steel(wh, w * 0.6).box(0, d + 1.25 * f, hz + 0.8 * f, B * 0.56, 2.5 * f, 8.6 * f, { bevel: 0.08 }); k.box(0, d + 3.6 * f, hz - 0.6 * f, B * 0.44, 2.2 * f, 4.6 * f, { bevel: 0.08 }); k.steel('#8d9395', w).box(0, d + 2.52 * f, hz + 0.6 * f, B * 0.62, 0.1, 9.2 * f);
    k.at(0, d + 4.72 * f, hz - 0.8 * f, () => windscreen(k, B * 0.42, 2.5 * f, 3.6 * f, wh, w * 0.5, { rake: 0.3 }));
    for (const s of [-1, 1]) { k.steel(p.s('house'), w).box(s * B * 0.17, d + 3.7 * f, hz + 3.6 * f, 1.1 * f, 2.6 * f, 1.5 * f, { bevel: 0.12 }); k.matte('#17181a').cyl([s * B * 0.17, d + 4.9 * f, hz + 3.6 * f], [s * B * 0.17, d + 5.6 * f, hz + 3.75 * f], 0.22 * f, 0.22 * f, 10, { capB: true });
      k.detail(170, () => k.at(s * (B * 0.28 + 0.005), d + 1.45 * f, hz + 0.6 * f, () => { k.use(on ? k.s.lamp(WARM, 1.8) : k.s.glass); for (let i = -2; i <= 2; i++) k.at(i * 1.5 * f, 0, 0.01, () => k.poly(Array.from({ length: 12 }, (_, q): [number, number] => [Math.cos(q / 12 * 6.283) * 0.24, Math.sin(q / 12 * 6.283) * 0.24]), [], 0.01)); streaks(k, -4 * f, 4 * f, 1 * f, 1.8, { rust: true, density: w * 1.6 }); }, s * 90)); }
    k.steel(wh, w).cyl([0, d + 7.2 * f, hz + 0.4 * f], [0, d + 11.4 * f, hz + 0.7 * f], 0.12, 0.07, 8); k.box(0, d + 8.6 * f, hz + 0.3 * f, 2.2 * f, 0.14, 0.24, { bevel: 0.03 }); k.box(0, d + 10 * f, hz + 0.6 * f, 1.4 * f, 0.08, 0.08);
    // Towing winch and bitts
    k.steel('#3c474e', 0.4).cyl([-0.9 * f, d + 0.2, z(0.2)], [0.9 * f, d + 0.2, z(0.2)], 0.6 * f, 0.6 * f, 14, { caps: true }); for (const s of [-1, 1]) { k.box(s * 1.05 * f, d, z(0.2), 0.16, 1.5 * f, 1.4 * f); k.steel('#2c3a44', 0.4).cyl([s * 1.6 * f, deck(0.9), z(0.86)], [s * 1.6 * f, deck(0.9) + 0.7, z(0.86)], 0.2, 0.2, 10, { capB: true }); }
    if (on) { k.use(k.s.lamp('#fff2d8', 10)).hit(null, () => { k.box(0, d + 9.2 * f, hz + 0.18 * f, 0.18, 0.22, 0.18); k.box(0, d + 10.6 * f, hz + 0.4 * f, 0.18, 0.22, 0.18); }); k.light({ type: 'point', pos: [0, d + 4 * f, hz + 6 * f], color: WARM, intensity: 1.4, range: 14, bake: true }); }
  },
});

const beacon = prefab({
  id: 'port_light', en: 'Harbour light', tr: 'Mendirek feneri', cat: 'structure', tags: ['port', 'landmark'], tex: [...TEX.conc, ...TEX.floor],
  params: [num('height', 'Height (m)', 'Yükseklik (m)', 15, 6, 30), color('band', 'Bands', 'Kuşaklar', '#b3261e'), color('light', 'Light', 'Işık', '#ff3a22'), seed(1)],
  build(k, p) {
    const H = p.n('height'), n = 5, r = (y: number) => 1.9 - 0.75 * (y / H), h0 = 1.2;
    k.solid = 'concrete'; concFloor(k, 0.8).cyl([0, 0, 0], [0, h0, 0], 2.7, 2.6, 20, { capB: true });
    k.solid = 'metal';
    for (let i = 0; i < n; i++) { const a = h0 + (i / n) * (H - h0), b = h0 + ((i + 1) / n) * (H - h0); k.steel(i % 2 ? '#e6e3d8' : p.s('band'), 0.16).cyl([0, a, 0], [0, b, 0], r(a), r(b), 22); }
    k.steel('#e6e3d8', 0.14).cyl([0, H, 0], [0, H + 0.22, 0], 2.05, 2.05, 22, { caps: true });
    k.hit(null, () => { k.steel(p.s('band'), 0.12); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283, c = Math.cos(a) * 1.95, d = Math.sin(a) * 1.95; k.cyl([c, H + 0.2, d], [c, H + 1.25, d], 0.025, 0.025, 5); } for (const y of [0.7, 1.25]) for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283, b = (i + 1) / 14 * 6.283; k.beam([Math.cos(a) * 1.95, H + y, Math.sin(a) * 1.95], [Math.cos(b) * 1.95, H + y, Math.sin(b) * 1.95], 0.04); } });
    k.ccyl([0, H + 0.2, 0], [0, H + 1.25, 0], 1.95, 1.95, 12); k.steel('#e6e3d8', 0.1).cyl([0, H + 0.2, 0], [0, H + 1, 0], 0.8, 0.8, 16);
    k.use(k.s.lamp(p.s('light'), 16)).hit(null, () => k.cyl([0, H + 1.1, 0], [0, H + 2.1, 0], 0.42, 0.42, 14)); k.use(k.s.glass, [0.2, 0.25, 0.26]).cyl([0, H + 1, 0], [0, H + 2.3, 0], 0.8, 0.8, 16); k.steel(p.s('band'), 0.12).cyl([0, H + 2.3, 0], [0, H + 3.1, 0], 0.98, 0.1, 16, { capA: true });
    k.at(0, h0, 1.88, () => { k.steel('#3d4a50', 0.3).box(0, 1.05, 0, 0.95, 2.1, 0.12, { bevel: 0.02 }); });
    k.light({ type: 'point', pos: [0, H + 1.6, 0], color: p.s('light'), intensity: 5, range: 30, bake: true });
  },
});

registerPrefabs([lane, slots, rail, truck, breakwater, gate, scanner, rope, tug, beacon]);
