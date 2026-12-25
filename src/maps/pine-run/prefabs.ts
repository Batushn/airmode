// Pieces of the pine valley: log gates of the trail builders, the fire lookout, a covered bridge, fallen trunks, log decks, a trail map.
import * as THREE from 'three';
import type { PrefabContext } from '../../core/types';
import { bool, color, num, prefab, seed, select } from '../../world/prefabs/industrial/define';
import { clamp, DEG, lerp, type Kit, type P2, type P3 } from '../../world/prefabs/industrial/kit';
import { canvasTexture, checker, custom, text } from '../../world/prefabs/race/print';
import { registerPrefabs } from '../../world/prefabs/registry';
import { ARCH, BROOK_IN, BROOK_OUT, CABIN, curve, LAKE, ROADS, SUN, TOWER, TRAIL_EAST, TRAIL_SOUTH, TRAIL_WEST, type XZ, YARD } from './plan';

const TIMBER = ['raw_plank_wall', 'weathered_planks', 'pine_bark'] as const;
const sawn = (k: Kit, s = 1): Kit => k.tex('raw_plank_wall', { variation: 0.4 }, [0.8 * s, 0.7 * s, 0.62 * s]);
const boards = (k: Kit, s = 1): Kit => k.tex('weathered_planks', { variation: 0.4 }, [s, 0.94 * s, 0.88 * s]);
/** The boards of the sawn texture lie, those of the weathered one stand: turned for posts and beams, or for planks of a floor. */
const turned = (k: Kit): Kit => { k.turned = true; return k; };
const bark = (k: Kit, s = 1): Kit => k.tex('pine_bark', { variation: 0.35 }, s);
/** Freshly cut end of a trunk. */
const cut = (k: Kit, s = 1): Kit => k.tex('raw_plank_wall', { variation: 0.2 }, [s, 0.82 * s, 0.6 * s]);

/** Debarked pole with bark left at the foot, light ends. */
function pole(k: Kit, a: P3, b: P3, r: number, seg = 10): void { turned(sawn(k, 0.92)).cyl(a, b, r, r * 0.92, seg); cut(k, 0.95); k.hit(null, () => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize().multiplyScalar(0.004); k.cyl([b[0], b[1], b[2]], [b[0] + d.x, b[1] + d.y, b[2] + d.z], r * 0.92, r * 0.9, seg, { caps: true }); }); }

/** Painted board: a picture on both sides of a plank. */
function board(k: Kit, key: string, w: number, h: number, draw: Parameters<typeof canvasTexture>[5], t = 0.035): void {
  const m = custom(k.ctx as PrefabContext, `pine ${key}`, () => new THREE.MeshStandardMaterial({ map: canvasTexture(`pine ${key}`, Math.min(1024, Math.round(w * 420)), Math.round((Math.min(1024, w * 420) * h) / w), w, h, draw), roughness: 0.62 }));
  boards(k, 0.85).box(0, 0, 0, w + 0.03, h + 0.03, t, { bevel: 0.008 });
  k.hit(null, () => { for (const s of [1, -1]) k.at(0, 0, 0, () => { k.use(m).quad([-w / 2, -h / 2, t / 2 + 0.004], [w / 2, -h / 2, t / 2 + 0.004], [w / 2, h / 2, t / 2 + 0.004], [-w / 2, h / 2, t / 2 + 0.004], { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }); }, s > 0 ? 0 : 180); });
}

const trailGate = prefab({
  id: 'trail_gate', en: 'Log gate', tr: 'Kütük kapı', cat: 'gate', tags: ['forest', 'wood'], tex: [...TIMBER],
  params: [num('width', 'Width', 'Genişlik', 2.4, 1.4, 9, 0.1), num('height', 'Height', 'Yükseklik', 2.2, 1.4, 5, 0.1), num('number', 'Number', 'Numara', 0, 0, 99), color('color', 'Paint', 'Boya', '#f26a1b'), bool('finish', 'Start and finish', 'Start ve bitiş', false), num('deep', 'Post depth', 'Kazık derinliği', 0.6, 0.2, 4, 0.1), seed()],
  build(k, p) {
    const W = p.n('width'), H = p.n('height'), fin = p.b('finish'), r = clamp(0.085 + W * 0.012, 0.1, 0.17), x = W / 2 + r, ink = '#14181d', css = p.s('color'), n = p.n('number');
    k.solid = 'wood';
    for (const s of [-1, 1]) {
      pole(k, [s * x, -p.n('deep'), 0], [s * (x + 0.02), H + r * 2.6 + k.r(0.12, 0.4), 0], r);
      // Reflecting tape makes the opening readable in the dark of the wood
      k.hit(null, () => { for (let i = 0; i < 5; i++) { const y0 = H * (0.3 + i * 0.13); k.matte(i % 2 ? '#f4f1e8' : css, 0.05).cyl([s * x, y0, 0], [s * x, y0 + H * 0.13, 0], r + 0.006, r + 0.005, 12); } });
      // Braces stand outside of the opening
      pole(k, [s * (x + H * 0.34), -0.25, 0], [s * (x + r), H * 0.62, 0], r * 0.55, 7);
    }
    pole(k, [-x - 0.45, H + r, 0], [x + 0.5, H + r + k.r(-0.02, 0.02), 0], r * 0.95);
    k.hit(null, () => { k.matte('#8d7c5c', 0.1); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.cyl([s * x - 0.05, H + r - 0.075 + i * 0.045, 0], [s * x + 0.05, H + r - 0.035 + i * 0.045, 0], r * 1.45, r * 1.45, 9); });
    if (fin) {
      const bw = Math.min(W * 0.72, 4.4), bh = 0.72;
      for (const s of [-1, 1]) k.steel('#3a3f42', 0.3).beam([s * bw * 0.4, H + r * 2, 0], [s * bw * 0.4, H + r * 2 + 0.25, 0], 0.03);
      k.at(0, H + r * 2 + 0.12 + bh / 2, 0, () => board(k, `finish ${bw.toFixed(1)}`, bw, bh, (c) => { c.fillStyle = '#efe9da'; c.fillRect(0, 0, bw, bh); checker(c, 0, 0, bw, 0.14, 0.07); checker(c, 0, bh - 0.14, bw, 0.14, 0.07); c.strokeStyle = c.fillStyle = '#1d3a26'; text(c, 'PINE RUN', bw / 2, bh / 2, 0.29, { align: 'center', maxWidth: bw * 0.8 }); }));
    } else {
      k.at(0, H + r * 2 + 0.24, 0, () => board(k, `no ${n} ${css}`, 0.78, 0.46, (c) => { c.fillStyle = css; c.fillRect(0, 0, 0.78, 0.46); c.fillStyle = '#f4f1e8'; c.fillRect(0.035, 0.035, 0.71, 0.39); c.strokeStyle = c.fillStyle = ink; if (n) text(c, String(n), 0.39, 0.23, 0.27, { align: 'center' }); else { c.lineWidth = 0.07; c.beginPath(); c.moveTo(0.2, 0.33); c.lineTo(0.39, 0.13); c.lineTo(0.58, 0.33); c.stroke(); } }));
    }
    k.opening(0, H / 2, 0, W, H);
  },
});

const trailArrow = prefab({
  id: 'trail_arrow', en: 'Trail arrow', tr: 'Patika oku', cat: 'race', tags: ['forest', 'wood', 'sign'], tex: [...TIMBER], params: [color('color', 'Paint', 'Boya', '#f26a1b'), select('side', 'Points', 'Yön', 'right', [['right', 'Right', 'Sağ'], ['left', 'Left', 'Sol']]), seed()],
  build(k, p) {
    const m = p.s('side') === 'left' ? -1 : 1, css = p.s('color');
    k.solid = 'wood'; pole(k, [0, -0.5, 0], [0, 1.75, 0], 0.055, 8);
    k.at(0, 1.35, 0.075, () => {
      const q: P2[] = [[-0.55, -0.17], [0.42, -0.17], [0.68, 0], [0.42, 0.17], [-0.55, 0.17]], pts = m > 0 ? q : q.map(([x, y]): P2 => [-x, y]).reverse();
      k.matte(css, 0.05).poly(pts, [], 0.03, { bevel: 0.006 });
      k.hit(null, () => { k.matte('#f4f1e8', 0.03); for (const x of [-0.3, 0.02, 0.34]) for (const s of [-1, 1]) k.at(m * x, s * 0.05, 0, () => k.box(0, 0, 0, 0.17, 0.045, 0.036), 0, 0, -m * s * 40); });
    }, 0, 0, k.r(-3, 3));
  },
});

/** Trunk along X, the thick end with its roots at -X. Lies over a gully, the room below is a gate. */
const fallenPine = prefab({
  id: 'fallen_pine', en: 'Fallen pine', tr: 'Devrik çam', cat: 'nature', tags: ['forest', 'gap', 'wood'], tex: [...TIMBER, 'dirt_floor'],
  params: [num('length', 'Length', 'Uzunluk', 19, 6, 30, 0.5), num('radius', 'Radius', 'Yarıçap', 0.48, 0.2, 0.9, 0.02), num('gap', 'Room below', 'Alttaki boşluk', 2.4, 0.5, 8, 0.1), bool('roots', 'Root plate', 'Kök tablası', true), seed()],
  build(k, p) {
    const L = p.n('length'), R = p.n('radius'), n = 10, bend = k.r(-0.25, 0.25), at = (t: number): P3 => [(t - 0.5) * L, Math.sin(t * 5 + 1) * 0.06, bend * Math.sin(t * Math.PI)], rad = (t: number): number => R * lerp(1.08, 0.5, t ** 0.9) * (1 + 0.16 * Math.max(0, 1 - t * 9));
    k.solid = null;
    const skin = (nu: number, nv: number): void => { bark(k).grid(nu, nv, (u, v) => { const a = -u * Math.PI * 2, c = at(v), r = rad(v) * (1 + 0.035 * Math.sin(a * 5 + v * 17) + 0.03 * Math.sin(a * 3 - v * 31)); return [c[0], c[1] + Math.cos(a) * r, c[2] + Math.sin(a) * r]; }, { uv: (u, v) => [u * 2, v * L] }); };
    k.near(45); skin(16, 22); k.far(45); skin(8, 8); k.all();
    k.hit('wood', () => { for (let i = 0; i < n; i++) k.ccyl(at(i / n), at((i + 1) / n), rad(i / n), rad((i + 1) / n), 9); });
    { const e = at(1), r = rad(1); cut(k, 0.8).cyl([e[0] - 0.02, e[1], e[2]], [e[0] + 0.02, e[1], e[2]], r * 0.98, r * 0.9, 12, { caps: true }); }
    // Dead branches, none of them hangs into the gap
    k.solid = 'wood';
    for (let i = 0; i < 15; i++) {
      const t = k.r(0.3, 0.98), a = k.r(-1.35, 1.35), c = at(t), r = rad(t), l = k.r(0.25, 1.5) * (i % 3 ? 0.7 : 1), d: P3 = [0.45, Math.cos(a), Math.sin(a)], q = Math.hypot(...d), e: P3 = [c[0] + (d[0] / q) * (r + l), c[1] + (d[1] / q) * (r + l), c[2] + (d[2] / q) * (r + l)];
      bark(k, 0.75).cyl([c[0], c[1], c[2]], e, 0.045 + l * 0.012, 0.014, 6);
    }
    if (p.b('roots')) {
      const x = -L / 2; k.solid = null;
      k.tex('dirt_floor', { variation: 0.5 }, [0.5, 0.46, 0.44]);
      for (let i = 0; i < 26; i++) { const a = k.r(0, 6.28), q = Math.sqrt(k.rnd()) * 1.15, s = k.r(0.35, 0.75); k.chunk(x - 0.1 + k.r(-0.18, 0.12), Math.cos(a) * q, Math.sin(a) * q, s * 0.6, s, s, 0.35); }
      k.solid = 'wood'; bark(k, 0.62);
      for (let i = 0; i < 15; i++) { const a = (i / 15) * 6.28 + k.r(-0.2, 0.2), l = k.r(1.1, 2.0), m: P3 = [x + k.r(-0.05, 0.25), Math.cos(a) * l * 0.62, Math.sin(a) * l * 0.62], e: P3 = [x + k.r(-0.35, 0.3), Math.cos(a + 0.18) * l, Math.sin(a + 0.18) * l]; k.cyl([x + 0.3, 0, 0], m, 0.12, 0.075, 7); k.cyl(m, e, 0.075, 0.02, 6); }
      k.solid = null; k.cbox(x - 0.05, 0, 0, 0.5, 2.1, 2.1, 'dirt');
    }
    const g = p.n('gap'); k.opening(0, -R - g / 2, 0, 5, g);
  },
});

/** Cut trunks between stakes, along X. */
const logDeck = prefab({
  id: 'log_deck', en: 'Log deck', tr: 'Tomruk istifi', cat: 'prop', tags: ['forest', 'wood'], tex: [...TIMBER],
  params: [num('length', 'Length', 'Uzunluk', 6, 2, 12, 0.5), num('cols', 'Logs at the bottom', 'Alt sıra', 9, 2, 20), num('layers', 'Layers', 'Kat', 5, 1, 9), num('radius', 'Radius', 'Yarıçap', 0.2, 0.08, 0.5, 0.01), seed()],
  build(k, p) {
    const L = p.n('length'), C = Math.round(p.n('cols')), n = Math.min(C, Math.round(p.n('layers'))), R = p.n('radius'), w = C * R, y0 = 0.16;
    k.solid = null;
    for (let j = 0; j < n; j++) for (let i = 0; i < C - j; i++) {
      const r = R * k.r(0.82, 1), y = y0 + R + j * R * 1.74, z = (i - (C - j - 1) / 2) * R * 2.02, dx = k.r(-0.16, 0.16), s = k.r(0.8, 1.1), a: P3 = [-L / 2 + dx, y, z], b: P3 = [L / 2 + dx, y, z];
      k.near(38); bark(k, s).cyl(a, b, r, r * 0.95, 10); k.range = [38, 1e5]; bark(k, s).cyl(a, b, r, r * 0.95, 6); k.all();
      for (const e of [-1, 1]) cut(k, k.r(0.75, 1.05)).cyl(e > 0 ? [b[0] - 0.01, y, z] : [a[0] + 0.01, y, z], e > 0 ? [b[0] + 0.004, y, z] : [a[0] - 0.004, y, z], r * 0.99, r * 0.97, 10, { caps: true });
    }
    k.solid = 'wood';
    for (const x of [-L * 0.32, L * 0.32]) { sawn(k, 0.8).box(x, 0.02, 0, 0.2, 0.28, w * 2 + 0.7); for (const s of [-1, 1]) pole(k, [x, -0.4, s * (w + 0.09)], [x, Math.min(1.7, n * R * 1.5), s * (w + 0.14)], 0.05, 6); }
    // One prism carries the drone, single logs would only cost time
    const top = y0 + R * 2 + (n - 1) * R * 1.74, half = Math.max(R, (C - n) * R + R * 0.8), o: P3[] = [];
    for (const x of [-L / 2, L / 2]) o.push([x, 0, -w], [x, y0 + R * 1.6, -w], [x, top, -half], [x, top, half], [x, y0 + R * 1.6, w], [x, 0, w]);
    const tri: number[] = []; for (let i = 0; i < 6; i++) { const q = (i + 1) % 6; tri.push(i, q, q + 6, i, q + 6, i + 6); } for (let i = 1; i < 5; i++) tri.push(0, i + 1, i, 6, 6 + i, 7 + i);
    k.collide(o, tri, 'wood');
  },
});

/** Two trunks with planks over them, along Z. Origin on the walking surface. */
const footBridge = prefab({
  id: 'log_footbridge', en: 'Log footbridge', tr: 'Kütük yaya köprüsü', cat: 'structure', tags: ['forest', 'gap', 'wood'], tex: [...TIMBER], params: [num('length', 'Length', 'Uzunluk', 14, 4, 24, 0.5), num('clear', 'Room below', 'Alttaki boşluk', 2.4, 0.5, 6, 0.1), seed()],
  build(k, p) {
    const L = p.n('length'), W = 1.35, n = Math.round(L / 0.24), c = p.n('clear'), sag = (z: number): number => -0.12 * (1 - (2 * z / L) ** 2);
    k.solid = 'wood';
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = -L / 2 - 0.4 + (i * (L + 0.8)) / 4, b = a + (L + 0.8) / 4; bark(k, 0.95).cyl([s * 0.42, -0.27 + sag(a), a], [s * 0.42, -0.27 + sag(b), b], 0.21, 0.2, 10, { caps: true }); }
    k.solid = null;
    for (let i = 0; i < n; i++) { const z = (i + 0.5) * (L / n) - L / 2; turned(boards(k, k.r(0.85, 1.25))).at(k.r(-0.04, 0.04), sag(z) - 0.03, z, () => k.box(0, 0, 0, W + k.r(-0.06, 0.1), 0.05, L / n - 0.022, { bevel: 0.006 }), k.r(-1.5, 1.5)); }
    k.cbox(0, -0.1, 0, W, 0.16, L, 'wood');
    k.solid = 'wood';
    const m = Math.round(L / 2.6);
    for (let i = 0; i <= m; i++) { const z = -L / 2 + 0.2 + (i * (L - 0.4)) / m; pole(k, [W / 2 + 0.02, sag(z) - 0.25, z], [W / 2 + 0.1, sag(z) + 1.02, z], 0.045, 7); }
    for (const y of [0.95, 0.5]) for (let i = 0; i < m; i++) { const a = -L / 2 + 0.2 + (i * (L - 0.4)) / m, b = a + (L - 0.4) / m; turned(sawn(k, 0.85)).cyl([W / 2 + 0.05 + y * 0.05, y + sag(a), a], [W / 2 + 0.05 + y * 0.05, y + sag(b) + k.r(-0.03, 0.03), b], 0.036, 0.034, 6); }
    k.opening(0, -0.5 - c / 2, 0, 5, c, 90);
  },
});

/** Covered timber bridge along Z. Origin on the deck. Openings: 0 through the bridge, 1 the brook below it. */
const coveredBridge = prefab({
  id: 'covered_bridge', en: 'Covered bridge', tr: 'Çatılı ahşap köprü', cat: 'structure', tags: ['forest', 'gap', 'landmark', 'wood'], tex: [...TIMBER, 'rock_wall_08', 'wood_planks_grey'],
  params: [num('length', 'Length', 'Uzunluk', 16, 8, 30, 0.5), num('width', 'Width inside', 'İç genişlik', 3.4, 2.4, 6, 0.1), num('height', 'Height inside', 'İç yükseklik', 2.9, 2.2, 5, 0.1), num('clear', 'Room below', 'Alttaki boşluk', 2.3, 0.5, 6, 0.1), bool('lamps', 'Lamps', 'Lambalar', true), seed()],
  build(k, p) {
    const L = p.n('length'), W = p.n('width'), H = p.n('height'), c = p.n('clear'), w = W / 2 + 0.12, n = Math.round(L / 2.6), run = w + 0.75, rise = run * 0.82, eave = H - 0.05 - 0.75 * 0.82;
    // Abutments of field stone reach into the banks
    k.solid = 'rock'; k.tex('rock_wall_08', { variation: 0.4 }, [0.8, 0.82, 0.86]); for (const s of [-1, 1]) k.box(0, -2.3, s * (L / 2 - 0.5), W + 1.1, 4.0, 1.7, { bevel: 0.1 });
    k.solid = 'wood';
    for (const x of [-w, w]) { sawn(k, 0.62).box(x, -0.36, 0, 0.3, 0.44, L); sawn(k, 0.66).box(x, H + 0.08, 0, 0.22, 0.24, L + 0.6); }
    sawn(k, 0.55); for (let i = 0; i <= n; i++) k.box(0, -0.34, -L / 2 + 0.15 + (i * (L - 0.3)) / n, W + 0.2, 0.3, 0.2);
    k.solid = null; { const m = Math.round(L / 0.2); k.near(60); for (let i = 0; i < m; i++) turned(boards(k, k.r(0.9, 1.35))).box(k.r(-0.02, 0.02), -0.04, -L / 2 + (i + 0.5) * (L / m), W + 0.1, 0.07, L / m - 0.014); k.range = [60, 1e5]; boards(k, 1.1).box(0, -0.04, 0, W + 0.1, 0.07, L); k.all(); }
    // Wheel boards
    for (const x of [-0.75, 0.75]) boards(k, 1.4).box(x, 0.015, 0, 0.55, 0.05, L - 0.1); k.cbox(0, -0.1, 0, W + 0.3, 0.24, L, 'wood');
    k.solid = 'wood';
    for (const s of [-1, 1]) {
      const x = s * w; turned(sawn(k, 0.7)); for (let i = 0; i <= n; i++) k.box(x, H / 2, -L / 2 + 0.1 + (i * (L - 0.2)) / n, 0.18, H, 0.18);
      for (let i = 0; i < n; i++) { const a = -L / 2 + 0.1 + (i * (L - 0.2)) / n, b = a + (L - 0.2) / n; k.hit(null, () => { turned(sawn(k, 0.75)).beam([x, 0.1, a], [x, H, b], 0.07, 0.16); k.beam([x + s * 0.075, 0.1, b], [x + s * 0.075, H, a], 0.07, 0.16); }); }
      // Boarding up to the hip, open lattice above lets the light in
      k.solid = null; { const m = Math.round(L / 0.19); for (let i = 0; i < m; i++) if (k.rnd() > 0.03) boards(k, k.r(0.85, 1.3)).box(x + s * 0.14, 0.42, -L / 2 + (i + 0.5) * (L / m), 0.026, 1.5 + k.r(-0.03, 0.03), L / m - 0.012); }
      k.cbox(x, H / 2, 0, 0.26, H, L, 'wood'); k.solid = 'wood';
    }
    // Roof: rafters, boards, ridge
    const slope = Math.atan2(rise, run) / DEG, len = Math.hypot(run, rise), top = eave + rise;
    k.solid = null; { const m = n * 2; for (let i = 0; i <= m; i++) { const z = -L / 2 + 0.1 + (i * (L - 0.2)) / m; turned(sawn(k, 0.6)); for (const s of [-1, 1]) k.beam([s * run, eave - 0.1, z], [0, top - 0.1, z], 0.08, 0.14); if (i % 2 === 0) sawn(k, 0.6).box(0, H + 0.12, z, W + 0.2, 0.18, 0.14); } }
    for (const s of [-1, 1]) k.at(s * run / 2, (eave + top) / 2 + 0.04, 0, () => {
      const rows = 9; for (let i = 0; i < rows; i++) k.tex('wood_planks_grey', { variation: 0.5 }, [0.5 * k.r(0.85, 1.1), 0.56, 0.44]).at((i + 0.5) * (len / rows) - len / 2, 0.02, 0, () => k.box(0, 0, 0, len / rows + 0.07, 0.035, L + 1.1), 0, 0, s * 2.4);
      k.cbox(0, 0, 0, len, 0.1, L + 1.1, 'wood');
    }, 0, 0, -s * slope);
    sawn(k, 0.6).box(0, top + 0.06, 0, 0.3, 0.07, L + 1.2);
    // Portal gables
    for (const s of [-1, 1]) k.at(0, 0, s * (L / 2 + 0.42), () => { const m = 17; for (let i = 0; i < m; i++) { const x = ((i + 0.5) / m - 0.5) * (2 * run - 0.2), y1 = top - (Math.abs(x) / run) * rise - 0.06, y0 = Math.max(H - 0.06, eave - 0.3); if (y1 > y0) boards(k, k.r(0.9, 1.3)).post(x, y0 - 0.12 * (1 - Math.abs(x) / run), 0, (2 * run) / m - 0.012, y1 - y0 + 0.1, 0.03); } for (const g of [-1, 1]) sawn(k, 0.8).beam([g * run, eave, s * 0.03], [0, top, s * 0.03], 0.05, 0.2); });
    if (p.b('lamps')) for (const z of [-L * 0.28, L * 0.28]) { k.steel('#23282b', 0.3).cyl([0, H - 0.02, z], [0, H - 0.16, z], 0.012, 0.012, 5); k.cyl([0, H - 0.28, z], [0, H - 0.16, z], 0.11, 0.03, 10); k.use(k.s.lamp('#ffc27a', 5)).cyl([0, H - 0.33, z], [0, H - 0.27, z], 0.035, 0.05, 8, { caps: true }); k.light({ type: 'point', pos: [0, H - 0.4, z], color: '#ffb45e', intensity: 0.7, range: 9, bake: true, realtime: true }); }
    k.opening(0, H / 2, 0, W, H); k.opening(0, -0.62 - c / 2, 0, 5, c, 90);
  },
});

/** Timber lookout for the fire watch. Openings: 0 and 1 between the legs, 2 where two braces are gone, 3 and 4 through the cab. */
const fireTower = prefab({
  id: 'fire_tower', en: 'Fire lookout', tr: 'Yangın gözetleme kulesi', cat: 'structure', tags: ['forest', 'landmark', 'dive', 'gap', 'wood'], tex: [...TIMBER, 'concrete_wall_008', 'rusty_corrugated_iron'],
  params: [num('height', 'Floor of the cab', 'Kabin tabanı', 30, 14, 45), num('deep', 'Footing depth', 'Temel derinliği', 1.6, 0.3, 6, 0.1), color('color', 'Shutters', 'Kepenkler', '#a3271c'), seed()],
  build(k, p) {
    const H = p.n('height'), b0 = 2.95, b1 = 1.75, n = Math.max(3, Math.round(H / 5)), h = H / n, w = (y: number): number => lerp(b0, b1, y / H), gap = n - 3, C = 2.05, G = 3.05, corners: P2[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const wood = (s = 1): Kit => sawn(k, 0.62 * s);
    k.solid = 'concrete'; k.tex('concrete_wall_008', { variation: 0.3 }, 0.8); for (const [x, z] of corners) k.box(x * b0, 0.05 - p.n('deep') / 2, z * b0, 0.95, p.n('deep') + 0.5, 0.95, { bevel: 0.05 });
    k.solid = 'wood';
    for (const [x, z] of corners) { turned(wood(k.r(0.9, 1.05))).beam([x * b0, 0.25, z * b0], [x * w(H), H - 0.1, z * w(H)], 0.32, 0.32); k.hit(null, () => k.steel('#4d4540', 0.7).box(x * b0, 0.42, z * b0, 0.42, 0.3, 0.42)); }
    for (let i = 0; i < n; i++) {
      const y0 = i * h, y1 = y0 + h, wa = w(y0), wb = w(y1);
      for (let f = 0; f < 4; f++) k.at(0, 0, 0, () => {
        const zb = wb, za = wa; wood(k.r(0.85, 1.1));
        if (i < n - 1) k.box(0, y1, zb, wb * 2 + 0.3, 0.24, 0.16);
        turned(k); if (i === 0) { for (const s of [-1, 1]) k.beam([s * w(h * 0.72), h * 0.72, w(h * 0.72)], [s * (wb - 1.25), y1 - 0.1, zb], 0.14, 0.14); return; }
        // Two faces of one storey have lost their braces, one piece still hangs on its bolt
        if (i === gap && f % 2 === 0) { if (f === 0) k.beam([-wa + 0.1, y0 + 0.2, za + 0.1], [-wa + 0.45, y0 + 1.5, za + 0.12], 0.14, 0.14); return; }
        k.beam([-wa, y0 + 0.12, za], [wb, y1 - 0.12, zb], 0.15, 0.15); k.beam([wa, y0 + 0.12, za - 0.13], [-wb, y1 - 0.12, zb - 0.13], 0.15, 0.15);
      }, f * 90);
    }
    // Ladder with cage on the back
    k.at(0, 0, 0, () => {
      const x = 0.7, zAt = (y: number): number => w(y) + 0.22; k.steel('#6d7476', 0.45);
      for (const s of [-1, 1]) k.hit(null, () => k.beam([x + s * 0.22, 0.1, zAt(0)], [x + s * 0.22, H + 0.1, zAt(H)], 0.035, 0.06));
      k.detail(70, () => { for (let y = 0.4; y < H; y += 0.32) k.cyl([x - 0.22, y, zAt(y)], [x + 0.22, y, zAt(y)], 0.014, 0.014, 5); for (let y = 3; y < H; y += 1.1) k.tube([[-0.24, 0], [-0.36, 0.3], [-0.2, 0.62], [0.2, 0.62], [0.36, 0.3], [0.24, 0]].map(([a, b]): P3 => [x + a!, y, zAt(y) + b!]), 0.012, 4); });
      for (let i = 0; i < 6; i++) { const y0 = (i * H) / 6, y1 = y0 + H / 6; k.solid = null; k.at(x, (y0 + y1) / 2, zAt((y0 + y1) / 2) + (i ? 0.3 : 0.02), () => k.cbox(0, 0, 0, i ? 0.72 : 0.5, H / 6, i ? 0.66 : 0.1, 'metal')); }
      k.solid = 'wood';
    }, 90);
    // Gallery
    wood(0.95); for (let i = 0; i < 7; i++) k.box(-G + 0.15 + (i * (2 * G - 0.3)) / 6, H - 0.18, 0, 0.12, 0.24, 2 * G);
    for (const s of [-1, 1]) k.box(0, H - 0.4, s * w(H), 2 * G - 0.4, 0.22, 0.2);
    k.solid = null; for (let i = 0; i < 30; i++) turned(boards(k, k.r(0.9, 1.3))).box(0, H - 0.03, -G + (i + 0.5) * (G / 15), 2 * G, 0.055, G / 15 - 0.012); k.cbox(0, H - 0.05, 0, 2 * G, 0.12, 2 * G, 'wood'); k.solid = 'wood';
    for (let f = 0; f < 4; f++) k.at(0, H, 0, () => {
      turned(wood(1.05)); for (let i = 0; i < 4; i++) k.box(-G + 0.08 + (i * (2 * G - 0.16)) / 4, 0.52, G - 0.06, 0.09, 1.04, 0.09); wood(1.05);
      for (const y of [1.04, 0.56]) k.box(0, y, G - 0.06, 2 * G, 0.07, 0.06);
      // Cab: boards up to the sill, open windows, shutters hinged at the top
      k.solid = null; for (let i = 0; i < 22; i++) boards(k, k.r(0.95, 1.35)).box(-C + (i + 0.5) * (C / 11), 0.5, C, C / 11 - 0.01, 1.0, 0.045); k.cbox(0, 0.5, C, 2 * C, 1.0, 0.1, 'wood'); k.solid = 'wood';
      turned(wood(1.1)).box(C, 1.3, C, 0.17, 2.6, 0.17); wood(1.1).box(0, 1.03, C + 0.03, 2 * C, 0.07, 0.2); k.box(0, 2.62, C, 2 * C + 0.2, 0.18, 0.17);
      k.at(0, 2.58, C + 0.1, () => { k.matte(p.s('color'), 0.25); for (const s of [-1, 1]) k.box(s * C * 0.49, -0.02, 0.62, C * 0.94, 0.04, 1.2, { bevel: 0.01 }); }, 0, 12);
      k.hit(null, () => { for (const s of [-1, 1]) k.steel('#4d4540', 0.4).beam([s * (C - 0.12), 1.7, C + 0.08], [s * (C - 0.12), 2.42, C + 1.1], 0.02); });
    }, f * 90);
    // Roof of old iron with a lightning rod and a pennant
    const e = C + 1.0, y = H + 2.72, top = y + 1.5; k.solid = 'metal'; k.tex('rusty_corrugated_iron', { variation: 0.4 }, [0.62, 0.66, 0.66]);
    for (let f = 0; f < 4; f++) k.at(0, 0, 0, () => { k.quad([-e, y, e], [e, y, e], [0.001, top, 0], [-0.001, top, 0], { align: true, back: true }); }, f * 90);
    k.solid = 'wood'; for (let f = 0; f < 4; f++) k.at(0, 0, 0, () => wood(0.9).box(0, y - 0.03, e - 0.03, 2 * e, 0.14, 0.05), f * 90);
    k.solid = 'metal'; k.steel('#6d7476', 0.3).cyl([0, top - 0.1, 0], [0, top + 3.4, 0], 0.035, 0.02, 7); k.solid = null; k.steel('#6d7476', 0.3).cyl([1.2, y + 0.5, -1.2], [1.2, y + 3.2, -1.2], 0.018, 0.01, 5);
    k.matte('#c8202f', 0.05); { const f = (u: number, v: number): P3 => [0.04 + u * 1.5, top + 3.25 - v * 0.62 * (1 - u * 0.75) - u * 0.28, Math.sin(u * 5) * 0.1 * u]; k.grid(8, 2, (u, v) => f(u, 1 - v), { back: true }); }
    const mid = (gap + 0.5) * h; k.opening(0, (h - 0.4) / 2 + 0.1, 0, 4.6, h - 0.6); k.opening(0, (h - 0.4) / 2 + 0.1, 0, 4.6, h - 0.6, 90); k.opening(0, mid, 0, w(mid) * 2 - 0.5, h - 0.5); k.opening(0, H + 1.8, 0, 2 * C - 0.3, 1.45); k.opening(0, H + 1.8, 0, 2 * C - 0.3, 1.45, 90);
  },
});

/** Roofed board with a painted map of the real trails. */
const trailMap = prefab({
  id: 'trail_map', en: 'Trail map', tr: 'Patika haritası', cat: 'prop', tags: ['forest', 'wood', 'sign'], tex: [...TIMBER, 'wood_planks_grey'], params: [seed()],
  build(k) {
    k.solid = 'wood'; for (const s of [-1, 1]) pole(k, [s * 0.95, -0.5, 0], [s * 0.95, 2.35, 0], 0.075, 9);
    k.at(0, 1.45, 0, () => board(k, 'map', 1.7, 1.15, (c) => {
      const P = (p: XZ): [number, number] => [0.62 + p[0] * 0.0036, 0.575 + p[1] * 0.0036], line = (pts: readonly XZ[], w: number, css: string): void => { c.strokeStyle = css; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); curve(pts, 3).forEach((p, i) => { const [x, y] = P(p); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.stroke(); };
      c.fillStyle = '#e8e0c6'; c.fillRect(0, 0, 1.7, 1.15); c.fillStyle = '#bccda4'; c.fillRect(0.03, 0.03, 1.18, 1.09); c.save(); c.beginPath(); c.rect(0.03, 0.03, 1.18, 1.09); c.clip();
      for (let i = 0; i < 90; i++) { const x = 0.05 + ((i * 0.618) % 1) * 1.14, y = 0.05 + ((i * 0.377 + 0.13) % 1) * 1.04; c.fillStyle = '#8fae7c'; c.beginPath(); c.moveTo(x, y - 0.03); c.lineTo(x + 0.013, y); c.lineTo(x - 0.013, y); c.fill(); }
      line(BROOK_IN, 0.012, '#5d9ac0'); line(BROOK_OUT, 0.012, '#5d9ac0'); { const [x, y] = P([LAKE.x, LAKE.z]); c.fillStyle = '#5d9ac0'; c.beginPath(); c.ellipse(x, y, LAKE.rx * 0.0036, LAKE.rz * 0.0036, 0, 0, 7); c.fill(); }
      for (const r of ROADS) line(r, 0.011, '#ffffff'); line(TRAIL_WEST, 0.009, '#1f4fa8'); line(TRAIL_SOUTH, 0.009, '#7a5a1e'); line(TRAIL_EAST, 0.012, '#d2461a'); c.restore();
      c.fillStyle = '#8c2018'; for (const p of [CABIN, [TOWER.x, TOWER.z] as XZ, [YARD.x, YARD.z] as XZ]) { const [x, y] = P(p); c.fillRect(x - 0.012, y - 0.012, 0.024, 0.024); } { const [x, y] = P(ARCH); c.fillStyle = '#14181d'; c.beginPath(); c.arc(x, y, 0.012, 0, 7); c.fill(); }
      c.strokeStyle = c.fillStyle = '#1d3a26'; text(c, 'PINE', 1.45, 0.14, 0.09, { align: 'center' }); text(c, 'RUN', 1.45, 0.26, 0.09, { align: 'center' });
      for (const [i, css] of ['#d2461a', '#1f4fa8', '#7a5a1e', '#5d9ac0'].entries()) { c.fillStyle = css; c.fillRect(1.27, 0.44 + i * 0.13, 0.08, 0.025); c.fillStyle = '#6d6a5c'; c.fillRect(1.38, 0.44 + i * 0.13, 0.12 + (i % 3) * 0.05, 0.018); }
    }));
    for (const s of [-1, 1]) k.tex('wood_planks_grey', { variation: 0.4 }, [0.5, 0.55, 0.45]).at(0, 2.3, s * 0.21, () => k.box(0, 0, 0, 2.4, 0.04, 0.52), 0, s * 32);
  },
});

/** Light that falls through a gap of the canopy into the mist. Three soft sheets around one axis; what is seen edge-on, far away or right in front of the lens fades out. */
const shaftMaterial = (ctx: PrefabContext, tint: string, power: number): THREE.MeshBasicMaterial => custom(ctx, `pine shaft ${tint} ${power}`, () => {
  const map = canvasTexture('pine-shaft', 128, 128, 128, 128, (c) => {
    const streak = [0.2, 0.36, 0.5, 0.57, 0.74], wide = [0.05, 0.03, 0.11, 0.04, 0.06], strong = [0.35, 0.5, 0.7, 0.45, 0.4];
    for (let i = 0; i < 128; i += 2) for (let j = 0; j < 128; j += 2) {
      const u = (i + 1) / 128, v = (j + 1) / 128, across = Math.min(1, streak.reduce((s, q, n) => s + strong[n]! * Math.exp(-(((u - q) / wide[n]!) ** 2)), 0) * 0.8 + 0.25) * Math.sin(Math.PI * u) ** 1.5, q = Math.round(255 * Math.sqrt(across * Math.min(1, v * 2.6) * Math.min(1, (1 - v) * 4)));
      c.fillStyle = `rgb(${q} ${q} ${q})`; c.fillRect(i, j, 2, 2);
    }
  });
  const m = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(tint).multiplyScalar(power), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  m.onBeforeCompile = (s) => {
    s.vertexShader = `varying vec3 vShaft;\n${s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvShaft = mvPosition.xyz;')}`;
    s.fragmentShader = `varying vec3 vShaft;\n${s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { float d = length(vShaft); vec3 n = cross(dFdx(vShaft), dFdy(vShaft)); float e = abs(dot(n, vShaft)) / max(length(n) * d, 1e-9);
        diffuseColor.rgb *= smoothstep(0.04, 0.7, e) * smoothstep(1.0, 7.0, d) * smoothstep(95.0, 30.0, d); }`)}`;
  };
  m.customProgramCacheKey = () => 'pine-shaft';
  return m;
});
const sunShaft = prefab({
  id: 'sun_shaft', en: 'Shaft of light', tr: 'Işık huzmesi', cat: 'nature', tags: ['light', 'forest', 'mist'],
  params: [num('height', 'Height', 'Yükseklik', 14, 3, 40, 0.5), num('width', 'Width', 'Genişlik', 2.4, 0.4, 10, 0.1), num('elevation', 'Height of the sun', 'Güneşin yüksekliği', SUN.elevation, 10, 90, 1), color('color', 'Colour', 'Renk', '#ffe6bd'), num('power', 'Strength', 'Güç', 0.12, 0.01, 1, 0.01)],
  build(k, p) {
    const H = p.n('height'), w = p.n('width') / 2, a = p.n('elevation') * DEG, L = H / Math.sin(a), up: P3 = [0, Math.sin(a), -Math.cos(a)], over: P3 = [0, Math.cos(a), Math.sin(a)];
    k.shadow = false;
    k.hit(null, () => { k.use(shaftMaterial(k.ctx as PrefabContext, p.s('color'), p.n('power'))); for (const t of [0, 60, 120]) {
      const c = Math.cos(t * DEG) * w, s = Math.sin(t * DEG) * w, at = (q: number, l: number): P3 => [c * q, up[1] * l + over[1] * s * q, up[2] * l + over[2] * s * q];
      k.quad(at(-1, 0), at(1, 0), at(1, L), at(-1, L), { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] });
    } });
  },
});

export const PINE_PREFABS = [sunShaft, trailGate, trailArrow, fallenPine, logDeck, footBridge, coveredBridge, fireTower, trailMap];
registerPrefabs(PINE_PREFABS);
