// Pieces that only this site needs: the storeys of the tower, climbing screens, core formwork, placing boom, concrete pump, hoist, pit walls.
import { bool, color, num, prefab, seed, select } from '../../world/prefabs/industrial/define';
import { DEG, lerp, rounded, type Kit, type P3 } from '../../world/prefabs/industrial/kit';
import { chassis } from '../../world/prefabs/industrial/machines';
import { batten, catwalk, conc, flood, ladder, lattice, ply, plank, puddle, railing, sign, WARM } from '../../world/prefabs/industrial/parts';
import { registerPrefabs } from '../../world/prefabs/registry';
import { FH, LEVEL } from './plan';
import { deck, guard, ORANGE, rc, storey, TIMBER, YELLOW } from './tower';

const CONCRETE = ['concrete_wall_008', 'concrete_slab_wall', 'damaged_concrete_floor'], BLUE = '#1c5c86';
const mid = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

const tower = prefab({
  id: 'tower_storey', en: 'Storey of the tower', tr: 'Gökdelen katı', cat: 'structure', tags: ['construction', 'building'],
  params: [num('level', 'Level', 'Kat', 0, 0, 14), bool('lamps', 'Site lamps', 'Şantiye lambaları', false), seed(1)],
  tex: [...CONCRETE, 'garage_floor', 'red_brick', 'plywood'],
  build(k, p) { storey(k, p.n('level'), p.b('lamps')); },
});

const screen = prefab({
  id: 'climbing_screen', en: 'Climbing screen', tr: 'Tırmanır cephe perdesi', cat: 'structure', tags: ['construction', 'wall'],
  params: [num('panels', 'Panels (2.5 m)', 'Panel (2,5 m)', 6, 2, 20), num('rows', 'Rows (4.2 m)', 'Sıra (4,2 m)', 3, 1, 4), color('color', 'Colour', 'Renk', BLUE), num('hatch', 'Open panel from', 'Açık panel başlangıcı', -1, -1, 19), num('hatch_row', 'Open row', 'Açık sıra', 1, 0, 3), num('logo', 'Logo on panel', 'Logolu panel', -1, -1, 19), seed(1)],
  build(k, p) {
    const n = p.n('panels'), rows = p.n('rows'), B = 2.5, H = 4.2, L = n * B, css = p.s('color'), g = Math.round(p.n('hatch')), gr = Math.round(p.n('hatch_row'));
    const open = (i: number, r: number): boolean => g >= 0 && r === gr && (i === g || i === g + 1);
    k.solid = 'metal';
    for (let i = 0; i < n; i++) for (let r = 0; r < rows; r++) {
      if (open(i, r)) continue;
      const x = -L / 2 + (i + 0.5) * B, y = r * H + (i % 2) * 0.12, z = k.r(-0.02, 0.02);
      k.at(x, y, z, () => {
        k.hit(null, () => {
          k.ribbed(css, k.r(0.1, 0.24)).quad([-B / 2 + 0.03, 0.03, 0], [B / 2 - 0.03, 0.03, 0], [B / 2 - 0.03, H - 0.03, 0], [-B / 2 + 0.03, H - 0.03, 0], { back: true });
          k.steel('#c7ccce', 0.25); for (const s of [-1, 1]) k.box(s * (B / 2 - 0.03), H / 2, -0.02, 0.05, H - 0.06, 0.07); for (const q of [0.03, H - 0.03]) k.box(0, q, -0.02, B - 0.1, 0.05, 0.07);
          // Rails and walers on the inside carry the panel up the building
          k.steel('#a9afb1', 0.35); for (const s of [-0.62, 0.62]) k.box(s, H / 2, -0.13, 0.09, H, 0.14);
          k.detail(120, () => { k.steel('#a33a25', 0.4); for (const q of [0.7, 2.1, 3.5]) k.box(0, q, -0.07, B - 0.1, 0.1, 0.05); }, true);
        });
        k.cbox(0, H / 2, -0.05, B, H, 0.14, 'metal');
      });
    }
    if (g >= 0) k.opening(-L / 2 + (g + 1) * B, (gr + 0.5) * H, 0, 2 * B - 0.2, H - 0.2);
    const l = Math.round(p.n('logo'));
    if (l >= 0) k.decal('logo2', -L / 2 + (l + 1) * B + B / 2, (rows - 0.5) * H, 7, 1.75, { z: 0.07, alpha: 0.95 });
  },
});

const coreForm = prefab({
  id: 'core_formwork', en: 'Core formwork', tr: 'Çekirdek kalıbı', cat: 'structure', tags: ['construction'],
  params: [num('size', 'Core (m)', 'Çekirdek (m)', 7.8, 4, 14, 0.1), seed(1)],
  tex: ['plywood', 'wood_planks_grey'],
  build(k, p) {
    const S = p.n('size'), H = 4.4, W = 1.35, o = S / 2;
    for (const a of [0, 90, 180, 270]) k.at(0, 0, 0, () => {
      // Panels with timber girders and steel walers, a working platform below and a second one along the top
      k.hit('wood', () => ply(k, 0.8).box(0, H / 2, o + 0.05, S + 0.2, H, 0.06, { align: true }));
      k.hit(null, () => {
        k.matte(TIMBER, 0.15); const n = Math.round(S / 0.34); for (let i = 0; i <= n; i++) k.box(-S / 2 + (i * S) / n, H / 2, o + 0.18, 0.08, H - 0.1, 0.2);
        k.steel('#a33a25', 0.35); for (const y of [0.6, 1.9, 3.2, 4]) for (const q of [-0.07, 0.07]) k.box(0, y + q, o + 0.34, S + 0.5, 0.05, 0.12);
        k.steel('#c7ccce', 0.2); for (const x of [-0.36, 0, 0.36]) k.beam([x * S, H - 0.4, o + 0.4], [x * S, 0.05, o + W + 0.2], 0.09);
      });
      k.cbox(0, H / 2, o + 0.22, S + 0.4, H, 0.42, 'wood');
      for (const [y, w] of [[-0.12, W + 0.45], [H + 0.05, 0.95]] as const) {
        k.hit('wood', () => { const m = Math.round(w / 0.24); for (let i = 0; i < m; i++) plank(k, k.r(0.75, 1)).box(0, y, o + 0.42 + (i + 0.5) * (w / m), S + 2 * (0.42 + w) - 0.02, 0.05, w / m - 0.012, { skip: '-x+x' }); });
        k.at(0, y + 0.02, o + 0.4 + w, () => guard(k, S + 2 * (0.4 + w), YELLOW));
        k.hit(null, () => { k.steel('#c7ccce', 0.25); for (const x of [-0.4, -0.13, 0.13, 0.4]) { k.beam([x * S, y - 0.09, o - 0.1], [x * S, y - 0.09, o + 0.42 + w], 0.08, 0.14, { up: [0, 1, 0] }); if (y < 0) k.beam([x * S, y - 1.7, o + 0.02], [x * S, y - 0.15, o + 0.3 + w], 0.07); } });
      }
    }, a);
    k.hit('wood', () => plank(k, 0.8).box(o / 2, H - 0.3, -o + 1.9, o - 0.2, 0.06, 3.4));
    k.at(o - 0.5, 0, o + 0.62, () => ladder(k, 0, -0.1, H, 0, { css: '#c7ccce', wear: 0.1 }));
    sign(k, 'helmet', 1.2, 1.4, 0.5, o + 0.42);
  },
});

/** Boom of box girders through the points, with the delivery line on its side and joints between the arms. */
function boom(k: Kit, pts: P3[], w0: number, w1: number, css: string, end: number): void {
  const n = pts.length - 1;
  for (let i = 0; i < n; i++) {
    const w = lerp(w0, w1, i / n), d = w * 1.5, side = i % 2 ? w * 0.5 : -w * 0.5;
    const a: P3 = [pts[i]![0], pts[i]![1], pts[i]![2] + side], b: P3 = [pts[i + 1]![0], pts[i + 1]![1], pts[i + 1]![2] + side];
    k.hit('metal', () => { k.steel(css, 0.12).beam(a, b, w * 0.85, d, { bevel: w * 0.06, up: [0, 1, 0] }); });
    k.hit(null, () => {
      const s = Math.sign(side) * w * 0.75, off = (p: P3): P3 => [p[0], p[1], p[2] + s];
      k.steel('#7d8588', 0.3).tube([off(mid(a, b, 0.01)), off(mid(a, b, 0.99))], 0.075, 8);
      k.detail(90, () => { k.steel('#3d4346', 0.3); for (const t of [0.12, 0.37, 0.63, 0.88]) k.cyl(mid(off(a), off(b), t), mid(off(a), off(b), t + 0.012), 0.11, 0.11, 8, { caps: true }); }, true);
      k.steel('#3d4346', 0.25).cyl([pts[i]![0], pts[i]![1], pts[i]![2] - w * 1.1], [pts[i]![0], pts[i]![1], pts[i]![2] + w * 1.1], w * 0.62, w * 0.62, 12, { caps: true });
      // Ram that opens the joint
      const p = mid(a, b, 0.28), q = i ? mid(a, pts[i - 1]!, 0.18) : [a[0] - 0.5, a[1] - 0.2, a[2]] as P3;
      k.metal('#d6dadc', 0).beam([q[0], q[1] - d * 0.7, q[2]], [p[0], p[1] - d * 0.7, p[2]], 0.09);
    });
  }
  const e = pts[n]!;
  k.hit('rubber', () => k.matte('#1c1d1f', 0.2).tube(rounded([e, [e[0] + 0.25, e[1] - 0.4, e[2]], [e[0] + 0.3, e[1] - end * 0.6, e[2]], [e[0] + 0.15, e[1] - end, e[2] + 0.1]], 0.4, 3), 0.09, 8));
}
/** Points of a boom that starts at (x, y) and leans with every arm: length, angle above the horizon. */
const reach = (x: number, y: number, arms: [len: number, deg: number][]): P3[] => { const out: P3[] = [[x, y, 0]]; for (const [l, a] of arms) { const [px, py] = out[out.length - 1]!; out.push([px + Math.cos(a * DEG) * l, py + Math.sin(a * DEG) * l, 0]); } return out; };

const placing = prefab({
  id: 'placing_boom', en: 'Placing boom', tr: 'Beton dağıtıcı bom', cat: 'structure', tags: ['construction', 'gap'],
  params: [num('height', 'Column (m)', 'Kolon (m)', 6, 3, 20, 0.5), color('color', 'Colour', 'Renk', '#c6352b')],
  build(k, p) {
    const H = p.n('height'), css = p.s('color');
    k.solid = 'metal';
    k.steel('#c7ccce', 0.2); lattice(k, [0, 0, 0], [0, H, 0], { w0: 1.1, bays: Math.max(2, Math.round(H / 1.3)), chord: 0.12, brace: 0.06, style: 'z', up: [0, 0, 1] });
    k.steel('#3d4346', 0.3); for (const a of [0, 90, 180, 270]) k.at(0, 0, 0, () => k.beam([0.55, 0.08, 0.55], [1.5, 0.08, 1.5], 0.2, 0.16, { up: [0, 1, 0] }), a);
    k.steel(css, 0.12).cyl([0, H, 0], [0, H + 0.7, 0], 0.62, 0.55, 18, { caps: true }); k.steel('#3d4346', 0.3).box(-0.9, H + 0.8, 0, 1.3, 0.9, 1.3, { bevel: 0.05 });
    const pts = reach(0, H + 0.9, [[8.5, 64], [8.5, 10], [8, -44], [6, -80]]);
    boom(k, pts, 0.46, 0.24, css, 3.2);
    k.hit(null, () => k.steel('#7d8588', 0.3).tube([[-0.42, 0, 0.42], [-0.42, H + 0.6, 0.42]], 0.075, 8));
    k.decal('logo2', 4.2, H + 1.2, 0.1, 0.1);
    k.opening(pts[1]![0] + 4, H + 2, 0, 9, 9);
  },
});

const pump = prefab({
  id: 'concrete_pump', en: 'Truck mounted concrete pump', tr: 'Beton pompası', cat: 'vehicle', tags: ['construction', 'gap'],
  params: [num('swing', 'Boom direction (deg)', 'Bom yönü (derece)', 90, -180, 180, 5), select('pose', 'Reach', 'Uzanma', 'down', [['down', 'Down into a pit', 'Çukura'], ['up', 'Up to a storey', 'Kata']]), color('color', 'Boom', 'Bom', '#c6352b'), color('cab', 'Cab', 'Kabin', '#e4e2da')],
  build(k, p) {
    const css = p.s('color');
    k.solid = 'metal';
    chassis(k, p.s('cab'), 0.2, [-2.6, 0.9, 2.3, 3.7], 9.6);
    k.steel(css, 0.2).box(0, 1.5, 0.2, 2.2, 0.35, 3.4, { bevel: 0.04 }); k.steel('#c7ccce', 0.2); for (const s of [-1, 1]) k.box(s * 1.08, 1.0, 1.9, 0.25, 0.6, 2.4, { bevel: 0.04 });
    k.steel('#6f777a', 0.3).cyl([-0.35, 1.35, 1.6], [-0.35, 1.2, 4.6], 0.2, 0.2, 12, { caps: true }).cyl([0.35, 1.35, 1.6], [0.35, 1.2, 4.6], 0.2, 0.2, 12, { caps: true });
    k.steel(css, 0.35).lathe([[0.45, 0.75], [0.9, 1.5], [0.92, 1.56]], 4, { crease: 5 }); k.at(0, 0, 5.1, () => { k.steel(css, 0.4); for (const a of [0, 90, 180, 270]) k.at(0, 0, 0, () => k.quad([-0.55, 0.7, 0.4], [0.55, 0.7, 0.4], [1.05, 1.5, 0.75], [-1.05, 1.5, 0.75], { back: true }), a); });
    // Outriggers on their mats
    for (const [x, z, dx, dz] of [[-1, -1.3, -2.6, -1.6], [1, -1.3, 2.6, -1.6], [-1, 2.8, -2.7, 1.2], [1, 2.8, 2.7, 1.2]] as const) {
      const e: P3 = [x + dx, 0.95, z + dz];
      k.steel(css, 0.2).beam([x * 0.6, 1.0, z], e, 0.24, 0.28, { up: [0, 1, 0] }); k.steel('#c7ccce', 0.1).cyl([e[0], 0.12, e[2]], [e[0], 1.1, e[2]], 0.08, 0.08, 8); k.hit('wood', () => plank(k, 0.8).box(e[0], 0.06, e[2], 0.9, 0.12, 0.9));
      k.detail(60, () => k.at(e[0], 0.95, e[2] + 0.15, () => k.decal('hazard', 0, 0, 0.5, 0.2)));
    }
    k.at(0, 0, -1.05, () => {
      k.steel(css, 0.15).cyl([0, 1.6, 0], [0, 2.9, 0], 0.55, 0.42, 16, { caps: true });
      boom(k, reach(0, 3, p.s('pose') === 'up' ? [[8.6, 80], [8.2, 42], [8, -14], [6.2, -66]] : [[8.6, 66], [8.2, 4], [8, -42], [6.2, -78]]), 0.44, 0.24, css, 3);
    }, p.n('swing'));
  },
});

const hoist = prefab({
  id: 'site_hoist', en: 'Material hoist', tr: 'Dış cephe asansörü', cat: 'structure', tags: ['construction', 'tower'],
  params: [num('levels', 'Landings', 'Durak', 13, 2, 14), num('cage', 'Cage at landing', 'Kabin durağı', 5, 0, 13), num('gap', 'Distance to the slab (m)', 'Döşemeye mesafe (m)', 1, 0.8, 3, 0.1)],
  build(k, p) {
    // Mast at the origin, the building stands towards -x
    const n = p.n('levels'), H = LEVEL(n) + 4, g = p.n('gap');
    k.solid = 'metal';
    k.steel('#c7ccce', 0.3); lattice(k, [0, 0.2, 0], [0, H, 0], { w0: 0.66, bays: Math.round(H / 1.5), chord: 0.08, brace: 0.04, style: 'z', up: [0, 0, 1], solidBrace: false, far: 170 });
    k.hit('concrete', () => conc(k, 0.9).box(0, 0.1, 1, 2.6, 0.5, 4.6, { bevel: 0.04 }));
    for (let f = 1; f <= n; f++) {
      const y = LEVEL(f);
      if (f % 2) k.steel('#c7ccce', 0.3).beam([0, y - 0.15, 0.2], [-g - 0.4, y - 0.15, 0.7], 0.07).beam([0, y - 0.15, -0.2], [-g - 0.4, y - 0.15, -0.7], 0.07);
      // Landing gate at the edge of the slab
      k.at(-g + 0.06, y, 2.1, () => { k.steel(YELLOW, 0.3); for (const s of [-1.5, 0, 1.5]) k.post(s, 0, 0, 0.06, 2.1, 0.06); for (const q of [0.05, 1.05, 2.05]) k.box(0, q, 0, 3, 0.05, 0.05); k.hit(null, () => k.detail(80, () => { k.use(k.s.mesh, [1, 0.8, 0.35]); k.quad([-1.5, 0, 0], [1.5, 0, 0], [1.5, 2.05, 0], [-1.5, 2.05, 0]); })); k.cbox(0, 1.05, 0, 3, 2.1, 0.05); }, 90);
    }
    k.at(0, LEVEL(p.n('cage')) + 0.05, 2.1, () => {
      k.steel('#c7ccce', 0.25); k.box(0, 0.06, 0, 1.5, 0.12, 3.2); k.box(0, 2.4, 0, 1.5, 0.08, 3.2); for (const x of [-0.72, 0.72]) for (const z of [-1.57, 0, 1.57]) k.post(x, 0.1, z, 0.06, 2.3, 0.06);
      k.hit(null, () => { k.steel(ORANGE, 0.2); for (const x of [-0.75, 0.75]) k.at(x, 0.65, 0, () => k.box(0, 0, 0, 3.2, 1.1, 0.03), 90); k.box(0, 0.65, 1.6, 1.5, 1.1, 0.03); k.use(k.s.mesh); for (const x of [-0.75, 0.75]) k.quad([x, 1.2, -1.6], [x, 1.2, 1.6], [x, 2.36, 1.6], [x, 2.36, -1.6]); });
      k.cbox(0, 1.25, 0, 1.54, 2.4, 3.24); k.steel('#3d4346', 0.3).box(0, 2.75, -0.9, 0.8, 0.6, 0.9, { bevel: 0.04 }); batten(k, 0, 2.32, 0.2, true, 1.1, WARM, 0.8, 90);
      k.at(0.77, 0.7, 0, () => k.decal('logo2', 0, 0, 2.6, 0.65, { z: 0.02 }), 90);
    });
    // Base enclosure
    for (const [x, z, yaw, l] of [[1.4, 1, 90, 5], [0, 3.5, 0, 2.8], [0, -1.5, 180, 2.8]] as const) k.at(x, 0.35, z, () => { k.steel('#c7ccce', 0.3); for (const s of [-1, 1]) k.post(s * l / 2, 0, 0, 0.05, 2, 0.05); for (const q of [0.04, 1.98]) k.box(0, q, 0, l, 0.04, 0.04); k.hit(null, () => k.use(k.s.mesh).quad([-l / 2, 0, 0], [l / 2, 0, 0], [l / 2, 2, 0], [-l / 2, 2, 0])); k.cbox(0, 1, 0, l, 2, 0.05); }, yaw);
  },
});

const platform = prefab({
  id: 'loading_platform', en: 'Loading platform', tr: 'Malzeme platformu', cat: 'structure', tags: ['construction'],
  params: [num('length', 'Reach (m)', 'Çıkma (m)', 4.6, 2, 7, 0.2), num('width', 'Width (m)', 'Genişlik (m)', 3.2, 2, 6, 0.2), num('clear', 'Storey height (m)', 'Kat yüksekliği (m)', 3.22, 2.5, 5, 0.01), color('color', 'Colour', 'Renk', ORANGE)],
  tex: ['wood_planks_grey'],
  build(k, p) {
    // Origin on the slab edge, the platform hangs out along +z, its beams are clamped inside
    const L = p.n('length'), W = p.n('width'), h = p.n('clear'), css = p.s('color');
    k.solid = 'metal';
    k.steel(css, 0.25); for (const s of [-1, 1]) { k.ibeam([s * (W / 2 - 0.1), 0.12, -3], [s * (W / 2 - 0.1), 0.12, L], 0.22, 0.12); k.steel('#b5462a', 0.5).post(s * (W / 2 - 0.1), 0.24, -2.6, 0.09, h - 0.26, 0.09); k.steel(css, 0.25); }
    for (let z = 0.2; z < L; z += 0.85) k.hit(null, () => k.box(0, 0.12, z, W - 0.2, 0.12, 0.08));
    k.hit('wood', () => { const n = Math.round(W / 0.24); for (let i = 0; i < n; i++) plank(k, k.r(0.7, 1)).box(-W / 2 + (i + 0.5) * (W / n), 0.26, L / 2, W / n - 0.012, 0.045, L); });
    for (const s of [-1, 1]) k.at(s * (W / 2 + 0.02), 0.28, L / 2, () => guard(k, L, css), 90); k.at(0, 0.28, L, () => guard(k, W, css));
    // Hanger rods to the slab above
    k.steel('#c7ccce', 0.3); for (const s of [-1, 1]) k.beam([s * W / 2, 1.3, L * 0.86], [s * W / 2, h + 0.02, -0.1], 0.045);
    k.at(0, 0.8, L + 0.05, () => k.decal('hazard', 0, 0, W * 0.9, 0.22));
  },
});

const bored = prefab({
  id: 'bored_wall', en: 'Bored pile wall', tr: 'Fore kazıklı iksa', cat: 'structure', tags: ['construction', 'wall'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 30, 2, 80, 0.5), num('depth', 'Depth (m)', 'Derinlik (m)', 6, 2, 14, 0.5), num('rows', 'Anchor rows', 'Ankraj sırası', 2, 0, 4), seed(1)],
  tex: [...CONCRETE],
  build(k, p) {
    // The pit lies towards +z, the ground behind the wall is at y = 0
    const L = p.n('length'), D = p.n('depth'), R = 0.42, n = Math.max(2, Math.round(L / 0.78)), s = L / n;
    k.hit(null, () => {
      for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * s, d = k.r(-0.05, 0.05); rc(k, k.r(0.62, 0.95)).cyl([x, -D - 0.2, d], [x, -0.4, d], R + k.r(0, 0.03), R, 9, { a0: 0.05, a1: Math.PI - 0.05 }); }
      conc(k, 0.55).quad([-L / 2, -D - 0.2, 0.02], [L / 2, -D - 0.2, 0.02], [L / 2, -0.4, 0.02], [-L / 2, -0.4, 0.02], { align: true });
    });
    k.cbox(0, -D / 2 - 0.2, 0, L, D, 0.84, 'concrete');
    k.hit('concrete', () => rc(k, 0.95).box(0, -0.12, -0.08, L, 0.78, 1.3, { bevel: 0.03 }));
    const rows = p.n('rows');
    for (let r = 0; r < rows; r++) {
      const y = -D * ((r + 0.75) / (rows + 0.6));
      k.hit('metal', () => { k.steel('#8a4432', 0.6); for (const q of [-0.16, 0.16]) k.beam([-L / 2, y + q, R + 0.16], [L / 2, y + q, R + 0.16], 0.12, 0.28); });
      k.hit(null, () => { const m = Math.max(1, Math.round(L / 2.4)); for (let i = 0; i < m; i++) { const x = -L / 2 + (i + 0.5) * (L / m); k.at(x, y, R + 0.32, () => { k.steel('#6b7073', 0.5).box(0, 0, 0.02, 0.36, 0.5, 0.05); k.cyl([0, 0, 0.03], [0, -0.05, 0.2], 0.08, 0.08, 8, { caps: true }); k.detail(60, () => { k.rust(0.8); for (let q = 0; q < 4; q++) k.beam([k.r(-0.03, 0.03), 0, 0.15], [k.r(-0.12, 0.12), k.r(-0.2, 0.02), k.r(0.4, 0.75)], 0.014); }); if (k.chance(0.6)) k.decal(k.pick(['rust0', 'rust1']), 0, -1, 0.7, 1.6, { z: 0.02, alpha: 0.8 }); }); } });
    }
    k.detail(150, () => { for (let x = -L / 2 + 1; x < L / 2 - 1; x += k.r(1.5, 4)) k.decal(k.pick(['streak0', 'streak1', 'leak']), x, -D * 0.45, k.r(1, 2), D * k.r(0.5, 0.9), { z: R + 0.05, alpha: 0.75 }); });
  },
});

const strut = prefab({
  id: 'pipe_strut', en: 'Steel pipe strut', tr: 'Çelik boru destek', cat: 'structure', tags: ['construction', 'gap'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 30, 3, 60, 0.05), num('radius', 'Radius (m)', 'Yarıçap (m)', 0.32, 0.1, 0.8, 0.01), color('color', 'Colour', 'Renk', YELLOW)],
  build(k, p) {
    const L = p.n('length'), R = p.n('radius');
    k.solid = 'metal';
    k.steel(p.s('color'), 0.5).cyl([-L / 2, 0, 0], [L / 2, 0, 0], R, R, 18);
    k.hit(null, () => {
      k.steel('#7a4636', 0.6); for (const s of [-1, 1]) { k.box(s * (L / 2 - 0.05), 0, 0, 0.1, R * 3, R * 3); k.box(s * (L / 2 - 0.35), -R * 1.35, 0, 0.6, 0.16, R * 2.4); }
      const m = Math.max(1, Math.round(L / 6)); k.steel('#4d5254', 0.4); for (let i = 1; i < m; i++) k.cyl([-L / 2 + (i * L) / m - 0.05, 0, 0], [-L / 2 + (i * L) / m + 0.05, 0, 0], R * 1.22, R * 1.22, 18, { caps: true });
      // Stripes on the middle bay warn the excavator, and show the pilot where to go below
      k.at(0, 0, 0, () => { for (let i = -4; i <= 4; i++) { k.steel(i % 2 ? '#1d1f21' : '#e9e6dc', 0.25); k.cyl([0, i * 0.5 - 0.25, 0], [0, i * 0.5 + 0.25, 0], R + 0.006, R + 0.006, 18); } }, 0, 0, 90);
    });
  },
});

const raft = prefab({
  id: 'raft_foundation', en: 'Raft foundation', tr: 'Radye temel', cat: 'structure', tags: ['construction'],
  params: [num('width', 'Width (m)', 'Genişlik (m)', 24, 6, 40), num('depth', 'Depth (m)', 'Derinlik (m)', 18, 6, 40), num('height', 'Height (m)', 'Yükseklik (m)', 0.9, 0.3, 2, 0.1), num('poured', 'Poured', 'Dökülen kısım', 0.5, 0, 1, 0.05), seed(1)],
  tex: [...CONCRETE, 'garage_floor', 'plywood'],
  build(k, p) {
    const W = p.n('width'), D = p.n('depth'), H = p.n('height'), x1 = -W / 2 + W * p.n('poured');
    k.hit('concrete', () => { if (x1 > -W / 2) { deck(k).box((x1 - W / 2) / 2, H / 2, 0, x1 + W / 2, H, D, { align: true, skip: '-y' }); } rc(k, 0.8).box((x1 + W / 2) / 2, 0.05, 0, W / 2 - x1, 0.1, D, { align: true, skip: '-y' }); });
    // Mats of the part that waits for concrete
    const w = W / 2 - x1;
    k.hit(null, () => { k.rust(0.85); for (const y of [0.18, H - 0.1]) k.detail(y > 0.3 ? 160 : 40, () => { for (let x = x1 - 0.6; x < W / 2 - 0.1; x += 0.3) k.beam([x, y, -D / 2 + 0.1], [x, y, D / 2 - 0.1], 0.022, 0.022, { caps: false }); for (let z = -D / 2 + 0.15; z < D / 2; z += 0.3) k.beam([x1 - 0.8, y + 0.022, z], [W / 2 - 0.1, y + 0.022, z], 0.022, 0.022, { caps: false }); }); });
    if (w > 0.2) k.cbox((x1 + W / 2) / 2, H - 0.2, 0, w, 0.3, D, 'metal');
    // Edge boards
    k.hit('wood', () => { for (const s of [-1, 1]) ply(k, 0.8).box((x1 + W / 2) / 2, H / 2 + 0.04, s * (D / 2 + 0.03), w, H + 0.08, 0.05); k.box(W / 2 + 0.03, H / 2 + 0.04, 0, 0.05, H + 0.08, D); });
    k.hit(null, () => { k.matte(TIMBER, 0.2); for (let z = -D / 2 + 0.6; z < D / 2; z += 1.2) { k.post(W / 2 + 0.1, 0, z, 0.08, H, 0.08); k.beam([W / 2 + 0.12, H * 0.85, z], [W / 2 + 1, 0.03, z], 0.07); } });
    // Column starters on a 6 m grid
    for (let x = -W / 2 + 3; x < W / 2; x += 6) for (let z = -D / 2 + 3; z < D / 2; z += 6) { const h = k.r(1.3, 1.8) + H; k.at(x, 0, z, () => { k.hit(null, () => { k.rust(0.9); for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * Math.PI, r = 0.34; k.beam([Math.cos(a) * r, 0.1, Math.sin(a) * r], [Math.cos(a) * r + k.r(-0.03, 0.03), h, Math.sin(a) * r], 0.026, 0.026, { caps: false }); } k.detail(70, () => { for (let y = H + 0.1; y < h - 0.2; y += 0.2) k.tube(Array.from({ length: 9 }, (_, i): P3 => [Math.cos((i / 8) * 6.283) * 0.36, y, Math.sin((i / 8) * 6.283) * 0.36]), 0.007, 3); }); }); k.cbox(0, h / 2, 0, 0.7, h * 0.94, 0.7, 'metal'); }); }
    for (let i = 0; i < 4 && x1 > -W / 2 + 4; i++) puddle(k, k.r(-W / 2 + 2, x1 - 2), H, k.r(-D / 2 + 2, D / 2 - 2), k.r(1.5, 3.5), k.r(1.2, 2.6));
  },
});

const stack = prefab({
  id: 'formwork_stack', en: 'Formwork material', tr: 'Kalıp malzemesi', cat: 'prop', tags: ['construction', 'yard'],
  params: [select('type', 'Type', 'Tip', 'girders', [['girders', 'Timber girders', 'Ahşap kiriş'], ['panels', 'Wall panels', 'Perde panosu'], ['props', 'Props in a cradle', 'Kasada dikme'], ['rebar', 'Reinforcing bars', 'Donatı demiri'], ['cages', 'Column cages', 'Kolon donatısı']]), num('count', 'Layers', 'Kat', 4, 1, 10), seed(1)],
  tex: (p) => (p.s('type') === 'panels' ? ['plywood', 'wood_planks_grey'] : ['wood_planks_grey']),
  build(k, p) {
    const t = p.s('type'), n = p.n('count');
    const sleepers = (l: number, w: number): void => { k.hit('wood', () => { for (const x of [-0.35, 0, 0.35]) plank(k, k.r(0.7, 0.9)).box(x * l, 0.05, 0, 0.1, 0.1, w); }); };
    if (t === 'girders') { sleepers(3.9, 1.1); k.hit('wood', () => { for (let l = 0; l < n; l++) for (let i = 0; i < 9; i++) { k.matte(TIMBER, k.r(0.1, 0.35)); k.box(k.r(-0.05, 0.05), 0.2 + l * 0.205, (i - 4) * 0.115, 3.9, 0.2, 0.08); } }); k.hit(null, () => { k.matte('#26282a', 0.1); for (const x of [-1, 1]) k.box(x, 0.1 + n * 0.1025, 0, 0.04, n * 0.205 + 0.01, 1.05); }); }
    if (t === 'panels') { sleepers(3, 2.4); for (let l = 0; l < n; l++) k.at(k.r(-0.06, 0.06), 0.1 + l * 0.22, k.r(-0.06, 0.06), () => { k.hit(null, () => { k.steel(BLUE, k.r(0.2, 0.4)); for (const s of [-1, 1]) { k.box(0, 0.09, s * 1.17, 3, 0.16, 0.06); k.box(s * 1.47, 0.09, 0, 0.06, 0.16, 2.28); } for (const x of [-0.75, 0, 0.75]) k.box(x, 0.08, 0, 0.06, 0.12, 2.28); ply(k, 0.7).box(0, 0.18, 0, 2.94, 0.02, 2.3); }); k.cbox(0, 0.1, 0, 3, 0.2, 2.4, 'metal'); }); }
    if (t === 'props') { k.hit('metal', () => { k.steel(BLUE, 0.4); for (const x of [-1, 1]) for (const z of [-0.55, 0.55]) k.post(x, 0, z, 0.06, 1.15, 0.06); for (const x of [-1, 1]) k.box(x, 0.2, 0, 0.06, 0.08, 1.1); }); k.hit(null, () => { for (let l = 0; l < n + 2; l++) for (let i = 0; i < 9; i++) { k.steel(k.chance(0.4) ? '#a8482c' : '#c3892a', k.r(0.3, 0.7)); const z = (i - 4) * 0.12, y = 0.3 + l * 0.115; k.cyl([-1.5 + k.r(-0.08, 0.08), y, z], [1.5, y, z], 0.045, 0.045, 6, { caps: true }); } }); k.cbox(0, 0.25 + (n + 2) * 0.057, 0, 3, (n + 2) * 0.115 + 0.1, 1.1, 'metal'); }
    if (t === 'rebar') { sleepers(9, 1.4); for (let b = 0; b < Math.min(4, n); b++) k.hit(null, () => { for (let i = 0; i < 26; i++) { const a = k.r(0, 6.283), r = Math.sqrt(k.rnd()) * 0.15, z = (b - (Math.min(4, n) - 1) / 2) * 0.36; k.rust(k.r(0.7, 1)); k.beam([-6 + k.r(-0.2, 0.2), 0.25 + Math.sin(a) * r, z + Math.cos(a) * r], [6 + k.r(-0.2, 0.2), 0.25 + Math.sin(a) * r + k.r(-0.03, 0.03), z + Math.cos(a) * r], 0.028, 0.028); } }); k.cbox(0, 0.2, 0, 12, 0.34, Math.min(4, n) * 0.36, 'metal'); }
    if (t === 'cages') { sleepers(5, 1.8); for (let l = 0; l < Math.min(3, n); l++) k.at(0, 0.4, (l - 1) * 0.78, () => { k.hit(null, () => { k.rust(0.9); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; k.beam([-3.2 + k.r(-0.2, 0.1), Math.sin(a) * 0.3, Math.cos(a) * 0.3], [3.2, Math.sin(a) * 0.3, Math.cos(a) * 0.3], 0.026, 0.026); } k.detail(70, () => { for (let x = -2.8; x < 3; x += 0.25) for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, b = ((i + 1) / 8) * 6.283; k.beam([x, Math.sin(a) * 0.32, Math.cos(a) * 0.32], [x, Math.sin(b) * 0.32, Math.cos(b) * 0.32], 0.01, 0.01, { caps: false }); } }); }); k.cbox(0, 0, 0, 6.3, 0.6, 0.6, 'metal'); }); }
  },
});

const fan = prefab({
  id: 'catch_fan', en: 'Catch net', tr: 'Emniyet ağı', cat: 'structure', tags: ['construction', 'net'],
  params: [num('bays', 'Bays (3.75 m)', 'Aks (3,75 m)', 4, 1, 12), num('reach', 'Reach (m)', 'Çıkma (m)', 3.4, 1.5, 6, 0.1), num('tilt', 'Tilt (deg)', 'Eğim (derece)', 18, 0, 45)],
  build(k, p) {
    const n = p.n('bays'), R = p.n('reach'), a = p.n('tilt') * DEG, B = 3.75, L = n * B, oy = Math.sin(a) * R, oz = Math.cos(a) * R;
    k.hit('metal', () => { k.metal('#a3a9ab', 0.25); for (let i = 0; i <= n; i++) { const x = -L / 2 + i * B; k.cyl([x, -0.1, 0], [x, oy, oz], 0.03, 0.03, 6).cyl([x, -1.5, 0.02], [x, oy * 0.6, oz * 0.6], 0.024, 0.024, 6); } k.cyl([-L / 2, oy, oz], [L / 2, oy, oz], 0.03, 0.03, 6); });
    k.hit(null, () => k.use(k.s.net, [0.55, 0.8, 1]).grid(n * 5, 4, (u, v) => [-L / 2 + u * L, lerp(-0.05, oy, v) - 0.32 * Math.sin(v * Math.PI) * (0.55 + 0.45 * Math.abs(Math.sin(u * n * Math.PI))), v * oz], { back: true }));
    k.collide([[-L / 2, -0.05, 0], [L / 2, -0.05, 0], [L / 2, oy, oz], [-L / 2, oy, oz]], [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2], 'fabric');
  },
});

const tie = prefab({
  id: 'crane_tie', en: 'Crane tie', tr: 'Vinç bağlantısı', cat: 'structure', tags: ['construction'],
  params: [num('length', 'Distance to the slab (m)', 'Döşemeye mesafe (m)', 6, 1, 12, 0.05), color('color', 'Colour', 'Renk', '#e0a21b')],
  build(k, p) {
    const L = p.n('length'), s = 1.15;
    k.solid = 'metal';
    k.steel(p.s('color'), 0.25); for (const q of [-1, 1]) { k.box(0, 0, q * s, s * 2 + 0.2, 0.22, 0.16); k.box(q * s, 0, 0, 0.16, 0.22, s * 2 - 0.16); }
    k.beam([s, 0, -s], [L + 0.4, 0, -2.6], 0.16).beam([s, 0, s], [L + 0.4, 0, 2.6], 0.16).beam([s, 0, s], [L + 0.4, 0, -2.4], 0.14);
    k.steel('#4d5254', 0.4); for (const z of [-2.6, 2.6]) k.box(L + 0.35, 0, z, 0.5, 0.3, 0.5);
  },
});

const mast = prefab({
  id: 'site_flood', en: 'Site flood lights', tr: 'Şantiye projektörü', cat: 'light', tags: ['construction', 'light'],
  params: [num('height', 'Height (m)', 'Yükseklik (m)', 7, 2, 20, 0.5), num('tilt', 'Tilt (deg)', 'Eğim (derece)', 38, 5, 80), num('power', 'Power', 'Güç', 1, 0.2, 4, 0.1), bool('warm', 'Warm light', 'Sıcak ışık', true)],
  build(k, p) {
    const H = p.n('height'), css = p.b('warm') ? '#ffcf8f' : '#e6eeff';
    k.solid = 'metal';
    k.hit('concrete', () => conc(k, 0.9).box(0, 0.3, 0, 1.1, 0.6, 1.1, { bevel: 0.05 }));
    k.metal('#a3a9ab', 0.25).cyl([0, 0.6, 0], [0, H, 0], 0.07, 0.05, 8); k.steel('#c7ccce', 0.25).box(0, H - 0.15, 0, 1.5, 0.08, 0.08);
    for (const s of [-1, 1]) flood(k, s * 0.5, H + 0.1, -0.1, s * -9, p.n('tilt'), true, 0.5, css, { light: s < 0, power: 9 * p.n('power'), range: 40 });
  },
});

const bridge = prefab({
  id: 'site_walkway', en: 'Site walkway', tr: 'Şantiye geçidi', cat: 'structure', tags: ['construction', 'gap'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 12, 3, 40, 0.5), num('width', 'Width (m)', 'Genişlik (m)', 1.2, 0.8, 3, 0.1)],
  build(k, p) { const L = p.n('length') / 2, w = p.n('width'); k.steel('#c7ccce', 0.3); k.hit('metal', () => { for (const s of [-1, 1]) k.beam([-L, -0.35, s * w / 2], [L, -0.35, s * w / 2], 0.12, 0.3); }); catwalk(k, [-L, 0, 0], [L, 0, 0], w, { css: '#c7ccce', railCss: YELLOW, wear: 0.3 }); railing(k, [[-L, 0, w / 2]], {}); },
});

const mat = prefab({
  id: 'rebar_mat', en: 'Reinforcement mat', tr: 'Hasır donatı', cat: 'structure', tags: ['construction'],
  params: [num('width', 'Width (m)', 'Genişlik (m)', 6.6, 2, 30, 0.1), num('depth', 'Depth (m)', 'Derinlik (m)', 6.6, 2, 30, 0.1), num('step', 'Spacing (m)', 'Aralık (m)', 0.25, 0.1, 0.6, 0.05), seed(1)],
  build(k, p) {
    const W = p.n('width'), D = p.n('depth'), s = p.n('step');
    k.hit(null, () => {
      k.rust(0.85);
      for (let x = -W / 2 + 0.1; x < W / 2; x += s) k.beam([x, 0.05, -D / 2 - k.r(0, 0.3)], [x + k.r(-0.03, 0.03), 0.05, D / 2 + k.r(0, 0.3)], 0.018, 0.018, { caps: false });
      for (let z = -D / 2 + 0.1; z < D / 2; z += s) k.beam([-W / 2 - k.r(0, 0.3), 0.07, z], [W / 2 + k.r(0, 0.3), 0.07, z + k.r(-0.03, 0.03)], 0.018, 0.018, { caps: false });
    });
    k.hit(null, () => k.detail(60, () => { k.matte('#5d6163', 0.1); for (let x = -W / 2 + 0.6; x < W / 2; x += 1.2) for (let z = -D / 2 + 0.6; z < D / 2; z += 1.2) k.box(x, 0.025, z, 0.07, 0.05, 0.07); }));
    k.cbox(0, 0.04, 0, W, 0.08, D, 'metal');
  },
});

const edge = prefab({
  id: 'site_guard', en: 'Mesh guard rail', tr: 'Tel örgülü korkuluk', cat: 'structure', tags: ['construction', 'fence'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 10, 1, 60, 0.5), color('color', 'Colour', 'Renk', YELLOW)],
  build(k, p) { guard(k, p.n('length'), p.s('color')); },
});

const drums = prefab({
  id: 'site_drums', en: 'Steel drums', tr: 'Çelik variller', cat: 'prop', tags: ['construction', 'yard'],
  params: [num('count', 'Count', 'Adet', 6, 1, 20), num('radius', 'Spread (m)', 'Yayılma (m)', 1.3, 0.4, 6, 0.1), num('fallen', 'Fallen', 'Devrilmiş', 0.15, 0, 1, 0.05), seed(1)],
  build(k, p) {
    const R = 0.29, H = 0.88, spots: [number, number, number][] = [], profile: [number, number][] = [[0, 0.02], [R - 0.012, 0.02], [R + 0.006, 0], [R + 0.006, 0.02], [R, 0.03], [R, 0.27], [R + 0.013, 0.285], [R + 0.013, 0.3], [R, 0.315], [R, 0.565], [R + 0.013, 0.58], [R + 0.013, 0.595], [R, 0.61], [R, H - 0.03], [R + 0.006, H - 0.02], [R + 0.006, H], [R - 0.012, H], [R - 0.016, H - 0.018], [0, H - 0.018]];
    for (let i = 0; i < p.n('count'); i++) {
      const down = k.chance(p.n('fallen')), r = down ? 0.55 : 0.34; let x = 0, z = 0;
      for (let t = 0; t < 40; t++) { const a = k.r(0, 6.283), q = Math.sqrt(k.rnd()) * p.n('radius') * (0.5 + t * 0.04); x = Math.cos(a) * q; z = Math.sin(a) * q; if (spots.every((s) => Math.hypot(s[0] - x, s[1] - z) > s[2] + r)) break; }
      spots.push([x, z, r]);
      const css = k.pick(['#1f4f74', '#1f4f74', '#8f2f22', '#3f5a3c', '#b8b4a6']), wear = k.r(0.35, 0.8), body = (): void => {
        k.hit(null, () => { k.near(22).steel(css, wear).lathe(profile, 20); k.far(22).lathe([[0, 0], [R, 0], [R, H], [0, H]], 9); k.all().detail(20, () => { k.steel('#5b5f60', 0.3).cyl([0.19, H - 0.02, 0], [0.19, H - 0.002, 0], 0.032, 0.032, 10, { capB: true }); k.cyl([-0.17, H - 0.02, 0.06], [-0.17, H - 0.006, 0.06], 0.018, 0.018, 8, { capB: true }); }); });
        k.ccyl([0, 0, 0], [0, H, 0], R, R, 8, 'metal');
      };
      if (down) k.at(x, R + 0.012, z, () => k.at(0, 0, -H / 2, body, 0, 90), k.r(0, 360)); else k.at(x, 0, z, body, k.r(0, 360));
    }
  },
});

export const SITE_PREFABS = [drums, edge, mat, tower, screen, coreForm, placing, pump, hoist, platform, bored, strut, raft, stack, fan, tie, mast, bridge];
registerPrefabs(SITE_PREFABS);
export { FH };
