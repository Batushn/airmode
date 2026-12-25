// Pieces only the proving ground has: the small control tower, the club house with its terrace, the club's light aeroplane, a glider trailer, the fuel stand
// and the wooden poles of the old power line.
import * as THREE from 'three';
import type { PrefabDef } from '../../core/types';
import { color, num, prefab, seed } from '../../world/prefabs/industrial/define';
import { lerp, rect, smooth, type Kit, type P2, type P3 } from '../../world/prefabs/industrial/kit';
import { conc, concFloor, corr, footing, glazing, ladder, pine, plan, railing, sides, slab, steelStair, streaks } from '../../world/prefabs/industrial/parts';
import { wheel } from '../../world/prefabs/industrial/vehicle';
import { brand, canvasTexture, custom, logo, text } from '../../world/prefabs/race/print';
import { registerPrefabs } from '../../world/prefabs/registry';

const TAU = Math.PI * 2, CREAM = '#f1ede1', ORANGE = '#e8641c', INK = '#1c2329', GLASS: P3 = [0.3, 0.37, 0.4], TRIM = '#e9e6dc';
const pane = (k: Kit, x: number, y: number, w: number, h: number, nx = 2, ny = 1): void => glazing(k, x, y, w, h, nx, ny, { broken: 0, glass: GLASS, css: TRIM, wear: 0.06, bar: 0.05, frame: 0.07 });

/** Painted board with a line of text, facing +z. */
function board(k: Kit, key: string, w: number, h: number, back: string, draw: (c: CanvasRenderingContext2D) => void): void {
  const m = custom(k.ctx, `field ${key}`, () => new THREE.MeshStandardMaterial({ map: canvasTexture(`field ${key}`, 1024, Math.round((1024 * h) / w / 64) * 64, w, h, (c) => { c.fillStyle = back; c.fillRect(0, 0, w, h); draw(c); }), roughness: 0.55, metalness: 0 }));
  k.steel(back, 0.05).box(0, 0, 0, w + 0.08, h + 0.08, 0.06, { bevel: 0.01 });
  k.hit(null, () => k.use(m).quad([-w / 2, -h / 2, 0.034], [w / 2, -h / 2, 0.034], [w / 2, h / 2, 0.034], [-w / 2, h / 2, 0.034], { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }));
}

// ───────── control tower: a white block of the fifties with a glass cab on top, balcony all around

const tower = prefab({
  id: 'airfield_tower', en: 'Airfield tower', tr: 'Meydan kulesi', cat: 'structure', tags: ['building', 'landmark', 'airfield'],
  params: [num('height', 'Floor of the cab (m)', 'Kabin zemini (m)', 7.2, 5, 14, 0.2), color('color', 'Band', 'Şerit', ORANGE), seed(1)],
  tex: ['concrete_wall_008', 'damaged_concrete_floor', 'garage_floor'],
  build(k, p) {
    const F = p.n('height'), S = 5, css = p.s('color'), C = 2.75;
    k.solid = 'concrete';
    conc(k, 0.8).box(0, 0.15, 0, S + 0.3, 0.7, S + 0.3, { bevel: 0.03, skip: '-y' });
    sides(k, S, S, (len, side) => {
      const holes: P2[][] = [];
      if (side === 0) holes.push(rect(-1.75, 0.5, -0.75, 2.7), rect(0.35, 1.3, 1.85, 2.6)); else if (side !== 2) holes.push(rect(-1.6, 1.3, -0.3, 2.6));
      if (F > 6.4) holes.push(side % 2 ? rect(0.4, 4.2, 1.5, 5.5) : rect(-0.75, 4.2, 0.75, 5.5));
      k.at(0, 0, -0.12, () => { k.matte('#e9e3d4', 0.1).poly(rect(-len / 2, 0.4, len / 2, F - 0.25), holes, 0.24); });
      for (const h of holes) { const [a, b] = [h[0]!, h[2]!], door = a[1] < 1; if (!door) { pane(k, a[0], a[1], b[0] - a[0], b[1] - a[1]); conc(k, 0.95).box((a[0] + b[0]) / 2, a[1] - 0.05, 0.03, b[0] - a[0] + 0.24, 0.09, 0.2, { bevel: 0.01 }); } }
      if (side === 0) { k.steel(css, 0.08).box(-1.25, 1.6, -0.1, 0.98, 2.18, 0.06, { bevel: 0.01 }); k.steel('#c9ccca', 0).box(-0.88, 1.55, -0.04, 0.04, 0.2, 0.05); conc(k, 0.9).box(-1.25, 0.2, 0.55, 1.7, 0.4, 0.9, { bevel: 0.02 }); k.steel('#5b6265', 0.1).box(-1.25, 2.95, 0.45, 1.6, 0.07, 0.95, { bevel: 0.01 }); }
      // band in the colour of the club with the letters of the field
      k.hit(null, () => { k.steel(css, 0.12).box(0, F - 0.72, 0.012, len + 0.06, 0.62, 0.03); streaks(k, -len / 2, len / 2, F - 1.05, 1.9, { density: 0.3, alpha: 0.4 }); footing(k, -len / 2, len / 2, 0.5, 0.5, { z: 0.015, moss: 0.3, alpha: 0.6 }); });
    });
    k.at(0, F - 0.72, S / 2 + 0.05, () => board(k, 'tower', 3.6, 0.46, css, (c) => { c.fillStyle = c.strokeStyle = '#ffffff'; text(c, 'AIRMODE FIELD', 1.8, 0.23, 0.27, { align: 'center', weight: 1.3, maxWidth: 3.3 }); }));
    const deck = 3.75, floor = plan(-deck, -deck, deck, deck);
    slab(k, floor, [], F, 0.24, (q) => concFloor(q, 0.95, 0), (q) => conc(q, 0.95));
    railing(k, [[-deck + 0.08, F, deck - 0.08], [deck - 0.08, F, deck - 0.08], [deck - 0.08, F, -deck + 0.08], [-deck + 0.08, F, -deck + 0.08], [-deck + 0.08, F, deck - 0.08]], { css: '#e4e6e3', wear: 0.08, r: 0.025, far: 260 });
    // cab: low wall, glass leaning outwards, flat roof with a wide edge
    sides(k, C * 2, C * 2, (len) => {
      k.steel(CREAM, 0.08).box(0, F + 0.45, -0.06, len, 0.9, 0.12);
      k.at(0, F + 0.9, 0, () => { glazing(k, -len / 2 + 0.06, 0, len - 0.12, 1.75, 4, 1, { broken: 0, glass: GLASS, css: INK, wear: 0.05, bar: 0.07, frame: 0.09, far: 400 }); }, 0, 11);
      k.steel(INK, 0.06).beam([len / 2, F + 0.85, 0], [len / 2 + 0.33, F + 2.66, 0.33], 0.12);
    });
    const R = C + 0.95; k.steel(CREAM, 0.06).box(0, F + 2.82, 0, R * 2, 0.34, R * 2, { bevel: 0.03 }); k.steel(css, 0.1).box(0, F + 2.82, 0, R * 2 + 0.03, 0.13, R * 2 + 0.03); k.steel('#5f6668', 0.2).box(0, F + 3.06, 0, R * 2 - 0.5, 0.16, R * 2 - 0.5);
    // the controller's desk, a lamp and a screen glow behind the glass
    k.hit(null, () => k.detail(90, () => { k.steel('#4c5558', 0.05).box(0, F + 0.8, C - 0.55, 4.4, 0.08, 0.8); for (const x of [-1.2, 0, 1.2]) { k.matte('#15181a').box(x, F + 1.08, C - 0.5, 0.62, 0.4, 0.05, { bevel: 0.01 }); k.use(k.s.lamp('#9fd0ff', 1.2)).box(x, F + 1.08, C - 0.54, 0.56, 0.34, 0.01); } }));
    // roof: aerials, siren, red light, dish
    k.hit('metal', () => { k.metal('#b9bec0', 0.1); k.cyl([1.6, F + 3.1, -1.4], [1.6, F + 7.4, -1.4], 0.045, 0.025, 8, { capB: true }); k.cyl([-1.7, F + 3.1, -1.6], [-1.7, F + 5.4, -1.6], 0.04, 0.03, 8, { capB: true }); });
    k.hit(null, () => { k.metal('#aab0b2', 0.1); for (const y of [4.6, 5, 5.4]) k.beam([-2.3, F + y, -1.6], [-1.1, F + y, -1.6], 0.025); for (const y of [5.4, 6.1]) for (const s of [-1, 1]) k.beam([1.6, F + y, -1.4], [1.6 + s * 0.6, F + y + 0.12, -1.4], 0.02);
      k.steel('#8b1f18', 0.05).cyl([0, F + 3.14, 0.4], [0, F + 3.5, 0.4], 0.16, 0.12, 14, { capB: true }); k.use(k.s.lamp('#ff4a2a', 3)).cyl([0, F + 3.5, 0.4], [0, F + 3.68, 0.4], 0.1, 0.07, 12, { capB: true });
      k.at(1.5, F + 3.2, 1.2, () => k.steel('#d8dbd8', 0.05).lathe([[0, 0], [0.28, 0.05], [0.5, 0.2], [0.52, 0.22]], 18, { crease: 40 }), 40, -50); });
    // stair up to the balcony along the north wall
    k.hit('metal', () => { steelStair(k, [-S / 2 - 4.2, 0, -S / 2 - 0.7], [-S / 2 + 0.6, F * 0.5, -S / 2 - 0.7], 0.95, { css: '#7f8b8c', wear: 0.12, railCss: '#e4e6e3' }); k.steel('#7f8b8c', 0.12).box(S / 2 - 1.05, F * 0.5 - 0.05, -S / 2 - 1.1, 5.6, 0.1, 2, { bevel: 0.01 }); for (const x of [-S / 2 + 0.7, S / 2 + 1.6]) k.box(x, F * 0.25, -S / 2 - 1.9, 0.12, F * 0.5, 0.12); steelStair(k, [S / 2 + 1.6, F * 0.5, -S / 2 - 1.55], [-S / 2 + 0.9, F, -S / 2 - 1.55], 0.95, { css: '#7f8b8c', wear: 0.12, railCss: '#e4e6e3' }); });
  },
});

// ───────── club house: a long timber house under a shallow metal roof, terrace towards the field (+z)

const club = prefab({
  id: 'flying_club', en: 'Flying club house', tr: 'Uçuş kulübü binası', cat: 'structure', tags: ['building', 'airfield'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 18, 10, 30), color('roof', 'Roof', 'Çatı', '#41585c'), color('door', 'Doors', 'Kapılar', ORANGE), seed(1)],
  tex: ['raw_plank_wall', 'corrugated_iron_02', 'concrete_wall_008', 'damaged_concrete_floor'],
  build(k, p) {
    const L = p.n('length'), D = 7, H = 2.9, T = 4.2, ridge = 1.7, n = Math.round(L / 3), u = L / n;
    const wood = (s = 1): Kit => pine(k, s), post = (): Kit => k.steel(TRIM, 0.06);
    k.solid = 'wood';
    k.hit('concrete', () => conc(k, 0.85).box(0, 0.05, 0, L + 0.3, 0.6, D + 0.3, { bevel: 0.03, skip: '-y' }));
    // terrace: boards on joists, two steps along the front
    for (let i = 0; i < 28; i++) wood(k.r(0.8, 1.05)).box(0, 0.33, D / 2 + 0.16 + (i + 0.5) * (T / 28), L, 0.045, T / 28 - 0.008);
    wood(0.6).box(0, 0.17, D / 2 + T - 0.05, L, 0.28, 0.08); wood(0.9).box(0, 0.09, D / 2 + T + 0.3, L * 0.5, 0.16, 0.55, { bevel: 0.01 });
    sides(k, L, D, (len, side) => {
      const holes: P2[][] = [], doors: number[] = [];
      if (side === 0) for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * u; if (i === 1 || i === n - 2) { doors.push(x); holes.push(rect(x - 0.95, 0.35, x + 0.95, 2.5)); } else holes.push(rect(x - 1.05, 1.15, x + 1.05, 2.45)); }
      else if (side === 2) for (let i = 0; i < n; i += 2) { const x = -L / 2 + (i + 0.5) * u; holes.push(rect(x - 0.6, 1.4, x + 0.6, 2.3)); }
      else holes.push(rect(-1, 1.2, 1, 2.4));
      const gable: P2[] = side % 2 ? [[-len / 2, 0.35], [len / 2, 0.35], [len / 2, H], [0, H + ridge], [-len / 2, H]] : rect(-len / 2, 0.35, len / 2, H);
      k.at(0, 0, -0.08, () => { k.turned = false; k.tex('raw_plank_wall', { variation: 0.3 }, [0.84, 0.83, 0.8]).poly(gable, holes, 0.16); });
      post(); for (const s of [-1, 1]) k.box(s * (len / 2 - 0.02), (H + 0.35) / 2, 0.02, 0.16, H - 0.35, 0.07);
      for (const h of holes) {
        const [a, b] = [h[0]!, h[2]!], w = b[0] - a[0], x = (a[0] + b[0]) / 2;
        if (a[1] > 0.6) { pane(k, a[0], a[1], w, b[1] - a[1], 2); post(); for (const [y, t] of [[a[1] - 0.05, 0.2], [b[1] + 0.05, 0.08]] as const) k.box(x, y, 0.03, w + 0.24, 0.09, t); }
        else { for (const s of [-1, 1]) { k.steel(p.s('door'), 0.06).box(x + s * w * 0.25, 0.75, -0.04, w * 0.5 - 0.02, 0.78, 0.06, { bevel: 0.01 }); pane(k, x + (s < 0 ? -w / 2 : 0.01), 1.15, w / 2 - 0.02, 1.3, 1); } post(); k.box(x, b[1] + 0.05, 0.03, w + 0.24, 0.1, 0.08); }
      }
      footing(k, -len / 2, len / 2, 0.35, 0.4, { z: 0.015, moss: 0.2, alpha: 0.5 });
    });
    // roof: over the house, then flatter over the terrace
    const roof = (z0: number, y0: number, z1: number, y1: number): void => {
      const len = Math.hypot(z1 - z0, y1 - y0), a = (Math.atan2(y0 - y1, z1 - z0) * 180) / Math.PI, m = Math.round((L + 1.2) / 1.05), w = (L + 1.2) / m, s = Math.sign(z1 - z0);
      k.at(0, (y0 + y1) / 2, (z0 + z1) / 2, () => {
        k.steel(p.s('roof'), 0.08).box(0, 0, 0, L + 1.2, 0.07, len, { bevel: 0.01 });
        k.hit(null, () => k.detail(120, () => { k.steel(p.s('roof'), 0.05); for (let i = 0; i <= m * 2; i++) k.box(-(L + 1.2) / 2 + (i * w) / 2, 0.05, 0, 0.045, 0.045, len, { skip: '-y' }); }));
      }, 0, s > 0 ? a : (Math.atan2(y1 - y0, z0 - z1) * 180) / Math.PI);
    };
    const e = 0.6, sl = ridge / (D / 2);
    roof(0, H + ridge + 0.06, -D / 2 - e, H - e * sl + 0.06); roof(0, H + ridge + 0.06, D / 2 + 0.2, H - 0.2 * sl + 0.06); roof(D / 2 + 0.1, H - 0.1 * sl + 0.02, D / 2 + T + 0.4, H - 0.62);
    k.hit(null, () => { k.steel(p.s('roof'), 0.05).box(0, H + ridge + 0.1, 0, L + 1.22, 0.1, 0.34, { bevel: 0.02 }); post().box(0, H - 0.68, D / 2 + T + 0.42, L + 1.2, 0.16, 0.05); });
    for (let i = 0; i <= n; i++) { const x = -L / 2 + 0.1 + (i * (L - 0.2)) / n; wood(0.85).box(x, 1.27, D / 2 + T - 0.1, 0.13, 1.9, 0.13, { bevel: 0.01 }); if (i < n && Math.abs(x + u / 2) > L * 0.25) { post(); for (const y of [0.85, 1.25]) k.box(x + u / 2, y, D / 2 + T - 0.1, u - 0.1, 0.07, 0.05); } }
    // chimney, aerial, sign on the edge of the roof
    k.hit('concrete', () => conc(k, 0.9).box(L * 0.3, H + ridge + 0.2, -1.2, 0.6, 1.5, 0.6, { bevel: 0.02 })); k.hit(null, () => k.metal('#aeb4b6', 0.1).cyl([-L * 0.38, H + ridge, 0], [-L * 0.38, H + ridge + 2.6, 0], 0.03, 0.02, 6, { capB: true }));
    k.at(0, H + 0.12, D / 2 + T + 0.3, () => { post(); for (const s of [-1, 1]) k.box(s * 2.4, -0.28, -0.05, 0.08, 1.1, 0.08); board(k, 'club', 6.4, 0.95, INK, (c) => { c.fillStyle = c.strokeStyle = CREAM; logo(c, brand('airmode'), 0.35, 0.475, 0.46, CREAM, { maxWidth: 2.7 }); c.fillStyle = ORANGE; c.fillRect(3.2, 0.2, 0.04, 0.55); c.fillStyle = c.strokeStyle = CREAM; text(c, 'FLYING CLUB', 3.5, 0.475, 0.34, { weight: 1.2, maxWidth: 2.6 }); }); });
    // terrace life: two long tables with benches, a crate, a wall clock
    k.detail(70, () => { for (const x of [-L * 0.3, L * 0.3]) k.at(x, 0.36, D / 2 + 2.3, () => { wood(1).box(0, 0.74, 0, 2.2, 0.05, 0.75, { bevel: 0.008 }); for (const s of [-1, 1]) { wood(0.95).box(0, 0.44, s * 0.68, 2.2, 0.045, 0.28); for (const q of [-0.85, 0.85]) wood(0.8).box(q, 0.22, s * 0.68, 0.06, 0.42, 0.24); } for (const q of [-0.85, 0.85]) wood(0.8).box(q, 0.36, 0, 0.07, 0.72, 0.6); }); }, true, 'wood');
  },
});

// ───────── light aeroplane, high wing, nose towards -z

/** Fuselage: z, half width, half height, middle. */
const HULL: [number, number, number, number][] = [[-2.28, 0.2, 0.2, 1.1], [-2.2, 0.38, 0.35, 1.1], [-1.9, 0.46, 0.43, 1.12], [-1.2, 0.53, 0.5, 1.14], [-0.5, 0.56, 0.55, 1.16], [0.6, 0.55, 0.53, 1.18], [1.5, 0.44, 0.43, 1.22], [2.8, 0.27, 0.28, 1.28], [4.2, 0.12, 0.18, 1.36], [4.75, 0.04, 0.13, 1.4]];
const plane = prefab({
  id: 'light_plane', en: 'Light aeroplane', tr: 'Hafif uçak', cat: 'vehicle', tags: ['airfield', 'landmark'],
  params: [color('color', 'Stripe', 'Şerit', ORANGE), color('base', 'Paint', 'Boya', CREAM), seed(1)],
  build(k, p) {
    const css = p.s('color'), base = p.s('base'), we = 0.03, nz = HULL.length - 1;
    const loop = (v: number, a: number): P3 => { const q = HULL[Math.round(v * nz)]!, c = Math.cos(a), s = Math.sin(a), e = 0.72; return [Math.sign(c) * Math.abs(c) ** e * q[1], q[3] + Math.sign(s) * Math.abs(s) ** e * q[2], q[0]]; };
    const skin = (a0: number, a1: number, c: string, seg: number): void => { k.steel(c, we).grid(seg, nz, (u, v) => loop(v, lerp(a0, a1, u) * TAU)); };
    k.hit(null, () => {
      skin(0.05, 0.45, base, 12); skin(-0.05, 0.05, css, 3); skin(0.45, 0.55, css, 3); skin(0.55, 0.95, base, 12);
      // cabin: dark glass with light frames
      const top: [number, number, number][] = [[-1.05, 1.6, 0.5], [-0.42, 2.02, 0.44], [0.75, 2.02, 0.43], [1.75, 1.6, 0.36]];
      const side = (i: number, s: number, up: boolean): P3 => { const q = top[i]!; return up ? [s * q[2] * (i % 3 ? 1 : 1), q[1], q[0]] : [s * 0.54 * (i === 3 ? 0.72 : 1), 1.45, q[0]]; };
      k.steel('#18242b', 0);
      for (const s of [-1, 1] as const) for (let i = 0; i < 3; i++) { const a = side(i, s, false), b = side(i + 1, s, false), c = side(i + 1, s, true), d = side(i, s, true); if (s > 0) k.quad(b, a, d, c); else k.quad(a, b, c, d); }
      const strip = (i: number): void => { const a = side(i, -1, true), b = side(i, 1, true), c = side(i + 1, 1, true), d = side(i + 1, -1, true); k.quad(b, a, d, c); };
      strip(0); strip(2); k.steel(base, we); strip(1);
      for (const s of [-1, 1] as const) { for (let i = 0; i < 4; i++) if (i % 3) k.beam(side(i, s, false), side(i, s, true), 0.06); k.beam(side(0, s, false), side(1, s, true), 0.05); k.beam(side(1, s, true), side(2, s, true), 0.06); k.beam(side(2, s, true), side(3, s, true), 0.05); k.beam([s * 0.53, 1.45, 0.2], [s * 0.45, 2.02, 0.2], 0.05); }
      // wing with a little dihedral, tips in the colour of the stripe
      const foil = (x: number, g: number): P3 => { const t = Math.abs(x) / 5.1, c = lerp(1.5, 1.12, smooth(0.35, 1, t)), th = lerp(0.2, 0.12, t); return [x, 2.06 + Math.abs(x) * 0.03 + Math.sin(g) * th * 0.5 * (0.72 + 0.45 * Math.cos(g)), 0.15 - Math.cos(g) * c * 0.5]; };
      const wing = (x0: number, x1: number, c: string): void => { k.steel(c, we).grid(16, 3, (u, v) => foil(lerp(x0, x1, v), u * TAU)); };
      wing(-4.35, 0, base); wing(0, 4.35, base); wing(-5.1, -4.35, css); wing(4.35, 5.1, css);
      for (const s of [-1, 1]) { k.steel(css, we).at(s * 5.1, 2.21, 0.15, () => k.box(0, 0, 0, 0.05, 0.1, 1.08, { bevel: 0.02 })); k.steel('#9ea5a6', 0.05); k.box(s * 2.9, 2.135, 0.86, 3, 0.012, 0.02); }
      // tail
      k.steel(base, we).box(0, 1.46, 4.3, 3.2, 0.06, 0.78, { bevel: 0.02 }); k.steel(css, we).box(0, 1.46, 4.72, 3.1, 0.045, 0.26, { bevel: 0.015 });
      k.at(0, 0, 0, () => { k.steel(css, we).poly([[-4.95, 1.42], [-3.45, 1.42], [-4.15, 2.45], [-4.4, 2.6], [-4.95, 2.6]], [], 0.07, { bevel: 0.02 }); }, 90);
      // spinner and propeller
      k.steel(css, we).at(0, 1.1, -2.26, () => k.lathe([[0.17, 0], [0.16, 0.1], [0.1, 0.24], [0, 0.32]], 16, { crease: 50 }), 0, -90);
      k.matte('#1b1d1f', 0).at(0, 1.1, -2.34, () => { for (const s of [0, 180]) k.at(0, 0, 0, () => k.box(0, 0.5, 0, 0.13, 0.86, 0.03, { bevel: 0.01 }), 0, 0, s + 24); });
      k.matte('#14181a').box(0, 0.98, -2.2, 0.5, 0.12, 0.05); k.metal('#8d9496', 0.1).cyl([0.2, 0.7, -1.6], [0.22, 0.52, -1.35], 0.035, 0.035, 8, { caps: true });
      // struts and undercarriage
      k.steel(base, we); for (const s of [-1, 1]) k.beam([s * 0.5, 0.86, -0.05], [s * 2.5, 2.1, 0.05], 0.05, 0.11);
      k.metal('#c4c9ca', 0.05); for (const s of [-1, 1]) k.beam([s * 0.38, 0.72, 0.45], [s * 1.12, 0.28, 0.5], 0.05, 0.13); k.beam([0, 0.8, -1.72], [0, 0.24, -1.82], 0.06);
    });
    for (const [x, z] of [[-1.18, 0.5], [1.18, 0.5], [0, -1.86]] as const) { k.at(x, 0.23, z, () => wheel(k, 0.23, 0.15, '#dfe2e0', { lugs: 0 })); k.hit(null, () => k.steel(base, we).at(x, 0.36, z + 0.05, () => k.lathe([[0, -0.36], [0.09, -0.26], [0.13, 0], [0.12, 0.2], [0, 0.34]], 10, { crease: 60 }), 0, 90)); }
    k.cbox(0, 1.2, 0, 1, 1, 4.4, 'metal'); k.cbox(0, 1.4, 3.4, 0.4, 0.4, 2.8, 'metal'); k.cbox(0, 2.1, 0.15, 10.2, 0.2, 1.4, 'metal'); k.cbox(0, 1.8, 4.5, 3.1, 0.5, 0.8, 'metal');
    // chocks and tie-downs
    k.detail(60, () => { k.steel('#d9b52a', 0.2); for (const x of [-1.18, 1.18]) for (const s of [-1, 1]) k.box(x, 0.05, 0.5 + s * 0.26, 0.3, 0.1, 0.1, { bevel: 0.02 }); });
  },
});

// ───────── glider trailer

const trailer = prefab({
  id: 'glider_trailer', en: 'Glider trailer', tr: 'Planör römorku', cat: 'vehicle', tags: ['airfield'],
  params: [color('color', 'Stripe', 'Şerit', '#1f5fa8'), seed(1)],
  build(k, p) {
    const sec: [number, number, number, number][] = [[-4.4, 0.3, 0.25, 0.95], [-4.2, 0.62, 0.5, 1.05], [-3.2, 0.82, 0.72, 1.2], [-0.5, 0.82, 0.74, 1.22], [3.4, 0.6, 0.6, 1.1], [4.2, 0.5, 0.52, 1.05], [4.3, 0.2, 0.2, 1.05]], n = sec.length - 1;
    const loop = (v: number, a: number): P3 => { const q = sec[Math.round(v * n)]!, c = Math.cos(a), s = Math.sin(a), e = 0.55; return [Math.sign(c) * Math.abs(c) ** e * q[1], q[3] + Math.sign(s) * Math.abs(s) ** e * q[2], q[0]]; };
    k.hit(null, () => { k.steel('#eceeea', 0.05); k.grid(18, n, (u, v) => loop(v, lerp(0.02, 0.48, u) * TAU)); k.grid(18, n, (u, v) => loop(v, lerp(0.52, 0.98, u) * TAU)); k.steel(p.s('color'), 0.05); k.grid(2, n, (u, v) => loop(v, lerp(-0.02, 0.02, u) * TAU)); k.grid(2, n, (u, v) => loop(v, lerp(0.48, 0.52, u) * TAU)); });
    k.cbox(0, 1.15, -0.2, 1.6, 1.3, 8.2, 'metal');
    for (const s of [-1, 1]) for (const z of [0.1, 0.85]) k.at(s * 0.92, 0.32, z, () => wheel(k, 0.32, 0.19, '#d5d8d5'));
    k.solid = 'metal'; k.metal('#8b9192', 0.15).box(0, 0.42, 0, 1.2, 0.1, 7.4); k.beam([0.35, 0.42, -3.8], [0, 0.45, -5.6], 0.08); k.beam([-0.35, 0.42, -3.8], [0, 0.45, -5.6], 0.08); k.cyl([0, 0.02, -5.2], [0, 0.6, -5.2], 0.03, 0.03, 8, { caps: true });
    k.hit(null, () => { for (const s of [-1, 1]) k.use(k.s.lamp('#c8241a', 0.4)).box(s * 0.4, 0.62, 4.2, 0.2, 0.09, 0.03); });
  },
});

// ───────── fuel stand: tank on saddles, pump, extinguisher, sign

const fuel = prefab({
  id: 'fuel_stand', en: 'Airfield fuel stand', tr: 'Meydan yakıt istasyonu', cat: 'structure', tags: ['airfield'],
  params: [color('color', 'Pump', 'Pompa', '#c8202f'), seed(1)], tex: ['concrete_wall_008', 'damaged_concrete_floor', 'garage_floor'],
  build(k, p) {
    k.solid = 'concrete'; slab(k, plan(-4, -2.2, 4, 2.4), [], 0.12, 0.3, (q) => concFloor(q, 0.95, 0), (q) => conc(q, 0.9));
    for (const x of [-2, 1.2]) conc(k, 0.9).box(x, 0.45, -0.6, 0.35, 0.7, 1.5, { bevel: 0.02 });
    k.solid = 'metal'; k.steel('#e7e8e3', 0.14);
    k.at(-0.4, 1.55, -0.6, () => k.lathe([[0, -2.75], [0.55, -2.68], [0.86, -2.45], [0.92, -2.2], [0.92, 2.2], [0.86, 2.45], [0.55, 2.68], [0, 2.75]], 28, { crease: 24, solidSeg: 12 }), 0, 0, 90);
    k.hit(null, () => { k.at(-0.4, 1.55, -0.6, () => { k.steel(p.s('color'), 0.1).lathe([[0.925, -0.16], [0.93, -0.16], [0.93, 0.16], [0.925, 0.16]], 28); }, 0, 0, 90); k.decal('flame', 0.9, 1.5, 0.5, 0.5, { z: 0.34 }); k.at(-0.4, 0, 0.33, () => streaks(k, -2, 2, 1.7, 0.9, { density: 0.3, rust: true, alpha: 0.4 })); });
    ladder(k, -2.4, 0.12, 2.4, 0.36, { css: '#8d9496' }); k.metal('#8d9496', 0.1).tube([[1.6, 0.9, -0.6], [2.9, 0.9, -0.6], [2.9, 0.5, 0.4], [2.9, 0.5, 0.9]], 0.045, 8);
    k.steel(p.s('color'), 0.1).box(2.9, 0.92, 1.1, 0.7, 1.6, 0.5, { bevel: 0.03 }); k.steel('#eceae2', 0.05).box(2.9, 1.42, 1.36, 0.52, 0.34, 0.02); k.hit(null, () => { k.matte('#16191b').tube([[3.28, 1.3, 1.1], [3.5, 0.9, 1.2], [3.42, 0.4, 1.3], [3.3, 0.7, 1.35], [3.27, 1.05, 1.25]], 0.025, 6); });
    k.steel('#c8202f', 0.05).cyl([-3.4, 0.12, 1.7], [-3.4, 0.7, 1.7], 0.1, 0.1, 12, { caps: true }); k.steel('#7e8688', 0.1).cyl([3.6, 0.1, -1.6], [3.6, 2.9, -1.6], 0.04, 0.04, 8);
    k.at(3.6, 2.5, -1.54, () => board(k, 'fuel', 1.5, 0.75, '#f2c21a', (c) => { c.fillStyle = c.strokeStyle = INK; text(c, 'AVGAS', 0.75, 0.27, 0.26, { align: 'center', weight: 1.3 }); text(c, 'NO SMOKING', 0.75, 0.57, 0.11, { align: 'center', weight: 1.2 }); }));
  },
});

// ───────── wooden pole of the power line; the wires run to the next pole along -z

const pole = prefab({
  id: 'field_pole', en: 'Wooden power pole', tr: 'Ahşap elektrik direği', cat: 'structure', tags: ['cable', 'road'],
  params: [num('span', 'Wire to the next pole (m, 0 = none)', 'Sonraki direğe tel (m, 0 = yok)', 40, 0, 80, 0.1), num('turn', 'Direction of the wire (deg)', 'Telin yönü (derece)', 0, -45, 45, 0.5), seed(1)],
  tex: ['raw_plank_wall'],
  build(k, p) {
    const H = 9, S = p.n('span'), a = (p.n('turn') * Math.PI) / 180;
    k.solid = 'wood'; k.at(0, 0, 0, () => { pine(k, 0.62).cyl([0, -0.8, 0], [0, H, 0], 0.16, 0.11, 10, { capB: true }); }, 0, k.r(-0.7, 0.7), k.r(-0.7, 0.7));
    pine(k, 0.55).box(0, H - 0.5, 0.13, 2, 0.13, 0.1);
    k.hit(null, () => {
      k.metal('#7d8284', 0.3); for (const s of [-1, 1]) k.beam([s * 0.6, H - 0.55, 0.13], [0, H - 1.15, 0.13], 0.03);
      for (const x of [-0.88, 0.35, 0.88]) { k.steel('#e2e5e0', 0).cyl([x, H - 0.44, 0.13], [x, H - 0.24, 0.13], 0.05, 0.035, 8, { capB: true }); if (S) k.metal('#33383b', 0).tube(Array.from({ length: 9 }, (_, i): P3 => { const t = i / 8; return [x + Math.sin(a) * S * t, H - 0.24 - 3 * t * (1 - t), 0.13 - Math.cos(a) * S * t]; }), 0.013, 3); }
    });
  },
});

export const DEFS: PrefabDef[] = [tower, club, plane, trailer, fuel, pole];
registerPrefabs(DEFS);
