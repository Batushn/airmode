// Pieces that only the alps have: cable car (line, supports, stations), avalanche fences and gallery, footbridge, summit cross, frozen waterfall, snow groomer.
import * as THREE from 'three';
import type { PrefabDef, PrefabPart } from '../../core/types';
import { registerPrefabs } from '../../world/prefabs/registry';
import { bool, color, num, prefab, seed } from '../../world/prefabs/industrial/define';
import { clamp, DEG, lerp, rect, smooth, type Kit, type P2, type P3 } from '../../world/prefabs/industrial/kit';
import { capped, toned } from '../../world/vegetation/cap';
import { noise3, Rng } from '../../world/vegetation/rand';
import { addTube, StoneMesh } from '../../world/vegetation/rockform';
import { conc, concFloor, glazing, ladder, lattice, planeTruss, railing, steelStair, streaks } from '../../world/prefabs/industrial/parts';

const CONC = ['concrete_wall_008', 'damaged_concrete_floor'] as const;
const larch = (k: Kit, s = 1): Kit => k.tex('raw_plank_wall', { variation: 0.4 }, [0.78 * s, 0.68 * s, 0.6 * s]);
const boards = (k: Kit, s = 1): Kit => k.tex('weathered_planks', { variation: 0.4 }, [0.86 * s, 0.8 * s, 0.76 * s]);
/** The scan is grey; the terrain brings it up to the albedo of real snow, objects have to do the same or they look dirty next to it. */
const SNOW = { variation: 0.31, triplanar: false, vertexColors: true } as const;
function snow(k: Kit): Kit { k.ctx.material('snow_02', SNOW).color.setRGB(2, 2.08, 2.13); return k.tex('snow_02', SNOW); }

/** Snow lying on a rectangle: rounded rim, wind waves on top. `y` is the surface below it. */
function snowOn(k: Kit, x0: number, x1: number, z0: number, z1: number, y: (x: number, z: number) => number, thick: number, o: { over?: number; nx?: number; nz?: number } = {}): void {
  const nx = o.nx ?? clamp(Math.round((x1 - x0) / 0.7), 6, 26), nz = o.nz ?? clamp(Math.round((z1 - z0) / 0.7), 6, 26), a = k.r(0, 9), over = o.over ?? 0.06;
  // Vertices crowd at the rim, where the snow rolls over the edge
  const crowd = (t: number) => { const s = 2 * t - 1; return 0.5 + 0.5 * Math.sign(s) * (1 - (1 - Math.abs(s)) ** 1.7); };
  k.hit(null, () => {
    snow(k).grid(nx, nz, (u, v) => {
      const p = crowd(u), q = crowd(1 - v), e = Math.min(1, Math.min(p, 1 - p) * (x1 - x0) / 0.45), f = Math.min(1, Math.min(q, 1 - q) * (z1 - z0) / 0.45);
      const h = Math.sqrt(1 - (1 - Math.min(e, f)) ** 2), x = lerp(x0 - over, x1 + over, p), z = lerp(z0 - over, z1 + over, q);
      const wave = 0.82 + 0.12 * Math.sin(x * 0.9 + a) + 0.1 * Math.sin(z * 0.7 + x * 0.35 + a * 2);
      return [x, y(x, z) - 0.05 + (thick * wave + 0.05) * h, z];
    });
  });
}
/** Row of icicles along x. */
function icicles(k: Kit, x0: number, x1: number, y: number, z: number, density = 3): void {
  k.detail(70, () => {
    const m = ice(k);
    for (let i = 0; i < (x1 - x0) * density; i++) { const x = k.r(x0, x1), l = 0.12 + k.rnd() ** 3 * 0.9; k.use(m, [0.8, 0.93, 1]).cyl([x, y, z], [x + k.r(-0.02, 0.02), y - l, z], 0.014 + l * 0.035, 0.003, 5); }
  });
}
const iceCache = new WeakMap<object, THREE.Material>();
/** Bluish ice with a little light of its own, which stands in for what scatters inside. One per material library. */
function ice(k: Kit): THREE.Material {
  const key = k.ctx.plain({ color: '#ffffff', roughness: 1 });
  let m = iceCache.get(key);
  if (!m) {
    const raw = new THREE.MeshStandardMaterial({ color: '#dff2fb', roughness: 0.2, metalness: 0, vertexColors: true, emissive: '#16323f', emissiveIntensity: 0.35, side: THREE.DoubleSide });
    iceCache.set(key, (m = k.ctx.patch ? k.ctx.patch(raw, { triplanar: false, vertexColors: true }) : raw));
  }
  return m;
}
const glassDark = (k: Kit): Kit => k.use(k.ctx.plain({ color: '#10181d', roughness: 0.06, metalness: 0.1 }));

// ── cable car

/** Rope lanes left and right of the line. */
const LANE = 4.55;

const LINE_PARAMS = [
  num('length', 'Length', 'Uzunluk', 600, 60, 1500), num('drop', 'Drop', 'Düşüş', 250, -900, 900, 0.1),
  num('d1', '1st support at', '1. direk', 0, 0, 1500), num('y1', '1st support below top', '1. direk düşüşü', 0, -900, 900, 0.1),
  num('d2', '2nd support at', '2. direk', 0, 0, 1500), num('y2', '2nd support below top', '2. direk düşüşü', 0, -900, 900, 0.1),
  num('d3', '3rd support at', '3. direk', 0, 0, 1500), num('y3', '3rd support below top', '3. direk düşüşü', 0, -900, 900, 0.1),
  num('sag', 'Sag', 'Sarkma', 0.03, 0, 0.12, 0.005), num('speed', 'Speed in m/s', 'Hız (m/s)', 7, 0, 14, 0.5), num('phase', 'Start position', 'Başlangıç konumu', 0.25, 0, 1, 0.01), color('color', 'Cabins', 'Kabinler', '#b3221c'),
];

function cabin(k: Kit, css: string): void {
  const y0 = -5.75, W = 2.7, L = 4.7, body = (w: number, a: number, b: number, r: number): P2[] => [[-w / 2 + r, a], [w / 2 - r, a], [w / 2, a + r], [w / 2, b], [-w / 2, b], [-w / 2, a + r]];
  k.solid = null;
  k.steel(css, 0.04).poly(body(W, y0, y0 + 1.05, 0.28), [], L, { bevel: 0.07 });
  k.steel('#e9e7e1', 0.05).box(0, y0 + 1.08, 0, W + 0.02, 0.09, L + 0.02, { bevel: 0.02 });
  glassDark(k).box(0, y0 + 1.62, 0, W - 0.07, 1.0, L - 0.07, { skip: '+y-y' });
  k.steel('#23282b', 0.1);
  for (const x of [-1, 1]) for (const z of [-1, -0.34, 0.34, 1]) k.box(x * (W / 2 - 0.05), y0 + 1.62, z * (L / 2 - 0.06), 0.08, 1.0, 0.1);
  for (const z of [-1, 1]) k.box(0, y0 + 1.62, z * (L / 2 - 0.05), 0.09, 1.0, 0.08);
  k.steel(css, 0.04).poly([[-W / 2, y0 + 2.1], [W / 2, y0 + 2.1], [W / 2, y0 + 2.3], [W / 2 - 0.35, y0 + 2.55], [-W / 2 + 0.35, y0 + 2.55], [-W / 2, y0 + 2.3]], [], L, { bevel: 0.05 });
  snowOn(k, -W / 2 + 0.3, W / 2 - 0.3, -L / 2 + 0.05, L / 2 - 0.05, () => y0 + 2.55, 0.13, { over: 0, nx: 6, nz: 8 });
  k.detail(120, () => {
    k.steel('#c9ccca', 0.1); for (const z of [-0.75, 0.75]) for (const s of [-1, 1]) k.box(s * (W / 2 + 0.01), y0 + 1.1, z, 0.03, 1.9, 0.05);
    k.steel('#2b3033', 0.2).box(0, y0 - 0.1, 0, 1.6, 0.12, L - 1.2); for (const s of [-1, 1]) k.box(s * (W / 2 - 0.12), y0 - 0.06, 0, 0.1, 0.1, L - 0.4);
    k.use(k.s.lamp('#fff0d0', 3)).box(0, y0 + 0.75, -L / 2 - 0.02, 0.34, 0.1, 0.03); k.box(0, y0 + 0.75, L / 2 + 0.02, 0.34, 0.1, 0.03);
  }, true);
  // Hanger and the carriage with its eight wheels
  k.steel('#4d565b', 0.18);
  for (const z of [-0.45, 0.45]) { k.beam([0, y0 + 2.5, z * 1.5], [0, -0.5, z * 0.5], 0.13, 0.2); }
  k.box(0, -1.7, 0, 0.12, 0.12, 1.0); k.box(0, -0.42, 0, 0.3, 0.3, 0.9, { bevel: 0.04 });
  for (const s of [-1, 1]) {
    k.box(s * 0.26, -0.12, 0, 0.07, 0.24, 3.6, { bevel: 0.03 });
    k.detail(160, () => { for (let i = 0; i < 8; i++) k.steel('#1d2022', 0.1).cyl([s * 0.21, 0.13, -1.6 + i * 0.457], [s * 0.31, 0.13, -1.6 + i * 0.457], 0.16, 0.16, 10, { caps: true }); }, true);
    k.steel('#4d565b', 0.18);
  }
  k.solid = 'metal';
  k.cbox(0, y0 + 1.25, 0, W, 2.6, L); k.cbox(0, -1.7, 0, 0.3, 3.2, 1.2); k.cbox(0, 0, 0, 0.7, 0.5, 3.6);
  k.solid = null;
}

/** Track ropes with sag between the supports, two cabins that pass each other halfway. Origin: rope at the upper station, runs along -Z. */
const cableway = prefab({
  id: 'cableway', en: 'Cable car line', tr: 'Teleferik hattı', cat: 'structure', tags: ['mountain', 'moving'], params: LINE_PARAMS,
  build(k, p) {
    const len = p.n('length'), pts: P2[] = [[0, 0]];
    for (const i of [1, 2, 3]) { const d = p.n(`d${i}`); if (d > pts[pts.length - 1]![0] + 1 && d < len - 1) pts.push([d, -p.n(`y${i}`)]); }
    pts.push([len, -p.n('drop')]);
    const ropeY = (d: number): number => {
      const x = clamp(d, 0, len); let i = 0;
      while (i < pts.length - 2 && x > pts[i + 1]![0]) i++;
      const [a, ya] = pts[i]!, [b, yb] = pts[i + 1]!, t = (x - a) / (b - a);
      return lerp(ya, yb, t) - 4 * t * (1 - t) * p.n('sag') * (b - a) ** 2 / 400;
    };
    const n = Math.ceil(len / 11);
    // The supports carry the ropes: put a point exactly on every saddle
    const ds = [...new Set([...Array.from({ length: n + 1 }, (_, i) => len * i / n), ...pts.map((q) => q[0])])].sort((a, b) => a - b);
    const rope = (x: number, dy: number): P3[] => ds.map((d): P3 => [x, ropeY(d) + dy, -d]);
    k.solid = 'metal';
    for (const s of [-1, 1]) {
      k.steel('#3a3f42', 0.15); for (const o of [-0.26, 0.26]) k.tube(rope(s * LANE + o, 0), 0.042, 5);
      k.steel('#2c3032', 0.1).tube(rope(s * LANE, -0.28), 0.028, 4);
    }
    k.solid = null;
    const v = p.n('speed'), wait = 16, leg = v > 0 ? len / v : 1, T = 2 * (leg + wait);
    // Out, wait, back, wait. The ends ease in, like the real machine.
    const at = (t: number): number => {
      if (v <= 0) return p.n('phase');
      const u = (((t + p.n('phase') * leg) % T) + T) % T, half = u % (leg + wait), q = clamp(half / leg, 0, 1), e = q * q * (3 - 2 * q) * 0.35 + q * 0.65;
      return u < leg + wait ? e : 1 - e;
    };
    for (const [i, s] of [-1, 1].entries()) {
      k.nodes.push({ animate: (t, out) => { const f = at(t), d = clamp((i ? 1 - f : f) * len, 2.5, len - 2.5); out.makeTranslation(s * LANE, ropeY(d) + 0.02, -d); } });
      k.node = i; cabin(k, p.s('color')); k.node = undefined;
    }
  },
});

/** Support between two stations. The two lattice legs leave a tall portal, the ropes lie on saddles at `height`. Runs along Z. */
const pylonAlp = prefab({
  id: 'cable_support', en: 'Cable car support', tr: 'Teleferik direği', cat: 'structure', tags: ['mountain', 'gap'], tex: [...CONC, 'snow_02'],
  params: [num('height', 'Height', 'Yükseklik', 40, 16, 80), num('deep', 'Footing depth', 'Temel derinliği', 5, 1, 14, 0.5), color('color', 'Colour', 'Renk', '#55616a')],
  build(k, p) {
    const H = p.n('height'), b = 4.6 + H * 0.085, top = 2.7, y1 = H - 1.9, css = p.s('color'), xAt = (y: number) => lerp(b, top, y / y1);
    const big = Math.max(1, H / 40), w0 = 2.3 * big, d0 = 3.4 * big, w1 = 1.3, d1 = 1.9, wAt = (y: number) => lerp(w0, w1, y / y1);
    k.solid = 'metal'; k.steel(css, 0.16);
    k.mirror(() => lattice(k, [b, 0, 0], [top, y1, 0], { w0, w1, d0, d1, bays: Math.round(H / 3.6), chord: 0.2 * big, brace: 0.09 * big, style: 'x' }));
    const ties = H > 30 ? [H * 0.4, H * 0.7] : [H * 0.5];
    for (const y of ties) for (const z of [-1, 1]) planeTruss(k, [-xAt(y) + wAt(y) / 2, y, z * lerp(d0, d1, y / y1) / 2 * 0.92], [xAt(y) - wAt(y) / 2, y, z * lerp(d0, d1, y / y1) / 2 * 0.92], 1.7, 4, 0.13 * big, 0.08 * big, 'warren');
    // Head beam with the saddles
    const bx = LANE + 1.3;
    k.steel(css, 0.16).box(0, H - 1.3, 0, bx * 2, 0.9, 0.7, { bevel: 0.04 });
    for (const x of [-1, 1]) { k.beam([x * bx, H - 1.6, 0], [x * (top + 0.3), H - 4.4, 0], 0.18); }
    for (const s of [-1, 1]) {
      k.steel('#3c4448', 0.2).box(s * LANE, H - 0.6, 0, 0.9, 0.5, 2.6, { bevel: 0.05 });
      for (const o of [-0.26, 0.26]) k.steel('#7d8487', 0.12).grid(1, 10, (u, v) => { const a = (v - 0.5) * 0.7; return [s * LANE + o + (u - 0.5) * 0.16, H - 0.05 - 5.4 * (1 - Math.cos(a)), -Math.sin(a) * 5.4]; }, { back: true, solid: false });
    }
    // Catwalk and ladder
    k.detail(150, () => { k.use(k.s.grating); for (const z of [-0.85, 0.85]) k.quad([-bx, H - 0.95, z + 0.45], [bx, H - 0.95, z + 0.45], [bx, H - 0.95, z - 0.45], [-bx, H - 0.95, z - 0.45], { back: true }); });
    k.hit('metal', () => { k.cbox(0, H - 0.95, 0, bx * 2, 0.06, 2.6); });
    for (const z of [-1.3, 1.3]) railing(k, [[-bx, H - 0.95, z], [bx, H - 0.95, z]], { css: '#8c9599', wear: 0.2, toe: false });
    k.along([b, 0, d0 / 2 + 0.1], [top, y1, d1 / 2 + 0.1], () => ladder(k, 0, 0.4, y1 - 0.5, 0, { css: '#8c9599', wear: 0.2 }), [0, 0, 1]);
    k.steel('#c9331f', 0.05); k.solid = null; k.cyl([bx - 0.3, H - 0.85, 0], [bx - 0.3, H + 1.2, 0], 0.03, 0.03, 6); k.use(k.s.lamp('#ff2a12', 5)).cyl([bx - 0.3, H + 1.2, 0], [bx - 0.3, H + 1.42, 0], 0.09, 0.09, 8, { caps: true });
    k.solid = 'concrete';
    const deep = p.n('deep'), fw = w0 + 1.3, fd = d0 + 1.3;
    k.mirror(() => { conc(k, 0.95).box(b, -deep / 2 + 0.5, 0, fw, deep + 1, fd, { bevel: 0.06 }); });
    for (const s of [-1, 1]) snowOn(k, s * b - fw / 2, s * b + fw / 2, -fd / 2, fd / 2, () => 1.0, 0.3);
    snowOn(k, -bx, bx, -0.32, 0.32, () => H - 0.86, 0.1, { over: 0, nz: 4 });
    const h0 = ties[0]!;
    k.opening(0, h0 * 0.52, 0, 2 * xAt(h0 * 0.5) - wAt(h0 * 0.5) - 0.6, h0 * 0.9);
    if (ties[1]) { const y = (h0 + 1.7 + ties[1]) / 2; k.opening(0, y, 0, 2 * xAt(y) - wAt(y) - 0.4, ties[1] - h0 - 2.1); }
  },
});

/**
 * Station of the cable car. Ground floor of concrete, above it a dock hall that is open to the valley (-Z) and to the back, so one can fly through it.
 * Dock level 4 m, ropes 5.75 m above it. With `terrace` a sun deck on the +X side.
 */
const station = prefab({
  id: 'cable_station', en: 'Cable car station', tr: 'Teleferik istasyonu', cat: 'structure', tags: ['mountain', 'gap'],
  tex: [...CONC, 'garage_floor', 'raw_plank_wall', 'weathered_planks', 'snow_02', 'metal_plate'],
  params: [bool('terrace', 'Sun deck', 'Teras', true), num('deep', 'Footing depth', 'Temel derinliği', 6, 1, 14, 0.5), num('snow', 'Snow on the roof', 'Çatıdaki kar', 0.55, 0.05, 1.2, 0.05), bool('lights', 'Lamps on', 'Lambalar açık', true), seed()],
  build(k, p) {
    const X = 7.6, Z = 9.5, F = 4, deep = p.n('deep'), roofY = (z: number) => lerp(10.6, 13.0, (Z - z) / (2 * Z)), frame = '#3b4449';
    // Base: full height in the middle, sunk lanes for the cabins
    k.solid = 'concrete'; conc(k, 0.92);
    k.box(0, (F - 1.1 - deep) / 2, 0, X * 2, F - 1.1 + deep, Z * 2, { align: true });
    const slab = (x0: number, x1: number, z0: number, z1: number) => k.box((x0 + x1) / 2, F - 0.55, (z0 + z1) / 2, x1 - x0, 1.1, z1 - z0, { align: true, skip: '-y' });
    concFloor(k, 0.85); slab(-X, X, 3.6, Z); slab(-2.9, 2.9, -Z, 3.6); slab(-X, -6.25, -Z, 3.6); slab(6.25, X, -Z, 3.6);
    k.hit(null, () => { for (const s of [-1, 1]) { k.floor('hazard', s * 2.72, F, -3, 13, 0.24, 90); k.floor('hazard', s * LANE, F, 3.76, 3.2, 0.26, 0); } });
    // Snow drifted against the walls
    k.solid = null; for (const [a, b, c, d, h] of [[-X - 1.7, -X + 0.1, -Z + 0.5, Z - 0.5, 1.1], [-X + 0.5, X - 0.2, -Z - 1.9, -Z + 0.1, 0.8]] as const) snowOn(k, a, b, c, d, () => -0.15, h, { over: 0.3 });
    conc(k, 0.7); for (const y of [0.35, 1.6]) for (let i = 0; i < 6; i++) k.box(-6.3 + i * 2.52, y, -Z - 0.004, 2.46, 1.18, 0.05, { align: true, bevel: 0.02 });
    // Doors, windows and stains of the ground floor
    k.solid = null;
    k.at(0, 0, Z, () => {
      k.steel('#7a2a1f', 0.12); for (let i = 0; i < 9; i++) k.box(-4.4, 0.3 + i * 0.31, 0.04, 3.2, 0.29, 0.06, { bevel: 0.02 }); k.steel(frame, 0.2).box(-4.4, 3.0, 0.05, 3.5, 0.16, 0.16);
      k.steel('#5d6a6e', 0.12).box(3.9, 1.05, 0.03, 0.95, 2.1, 0.06, { bevel: 0.01 }); k.detail(50, () => { k.steel('#d6d3c8', 0.1).box(4.25, 1.05, 0.08, 0.04, 0.16, 0.04); });
      streaks(k, -7, 7, 2.9, 2.2, { z: 0.02 });
    });
    for (const s of [-1, 1]) k.at(s * X, 0, 0, () => { for (const x of [-5.5, -2.5, 3, 6]) glazing(k, x, 1.1, 1.5, 0.95, 2, 1, { broken: 0, css: frame, wear: 0.1, z: 0.03, collide: false }); streaks(k, -9, 9, 2.9, 2.6, { z: 0.02 }); }, s * 90);

    // Hall: steel frames, larch boards outside, a long window on each side
    for (const z of [-Z + 0.25, -3.2, 3.2, Z - 0.25]) {
      k.solid = 'metal'; k.steel(frame, 0.12);
      for (const s of [-1, 1]) k.beam([s * (X - 0.3), F, z], [s * (X - 0.3), roofY(z) - 0.1, z], 0.26, 0.34);
      k.ibeam([-X, roofY(z) - 0.32, z], [X, roofY(z) - 0.32, z], 0.56, 0.26);
    }
    k.solid = 'wood';
    for (const s of [-1, 1]) k.at(s * (X - 0.02), 0, 0, () => {
      // Local x runs along the wall, s decides which end looks to the valley
      const q = (z: number, y: number): P2 => [-s * z, y], wall: P2[] = [q(-Z, F), q(Z, F), q(Z, roofY(Z) - 0.05), q(-Z, roofY(-Z) - 0.05)];
      larch(k).poly(wall, [rect(-7.6, F + 1.5, 7.6, F + 4.1)], 0.16, { align: true });
      for (const x of [-7.6, -2.55, 2.5]) glazing(k, x + 0.02, F + 1.5, 5.02, 2.6, 3, 1, { broken: 0, css: frame, wear: 0.1, bar: 0.05 });
    }, s * 90);
    // Back wall with the wide gate standing open
    k.at(0, 0, Z - 0.08, () => {
      larch(k).poly(rect(-X, F, X, roofY(Z) - 0.05), [rect(-3.9, F + 0.02, 3.9, F + 4.9)], 0.16, { align: true });
      k.solid = 'metal'; k.steel(frame, 0.12); for (const s of [-1, 1]) k.box(s * 4.0, F + 2.5, 0, 0.2, 5, 0.3); k.box(0, F + 5.0, 0, 8.2, 0.2, 0.3);
      k.steel('#7a2a1f', 0.1); for (const s of [-1, 1]) { k.box(s * 5.75, F + 2.45, 0.2, 3.3, 4.8, 0.09); k.hit(null, () => { for (let i = -3; i < 4; i++) k.box(s * 5.75 + i * 0.46, F + 2.45, 0.27, 0.05, 4.7, 0.05); }); }
      k.box(0, F + 5.2, 0.22, 15, 0.09, 0.12);
    });
    // Roof
    k.solid = 'metal';
    const zf = -Z - 2.6, zb = Z + 1.2, ry = (z: number) => roofY(clamp(z, -99, 99));
    larch(k, 0.9); k.beam([0, ry(zb) + 0.02, zb], [0, ry(zf) + 0.02, zf], X * 2 + 2, 0.16, { up: [0, 1, 0], align: true });
    k.steel(frame, 0.1).beam([0, ry(zb) + 0.2, zb], [0, ry(zf) + 0.2, zf], X * 2 + 2.1, 0.2, { up: [0, 1, 0] });
    snowOn(k, -X - 1, X + 1, zf + 0.05, zb - 0.05, (_, z) => ry(z) + 0.29, p.n('snow'), { over: 0.12, nx: 22, nz: 26 });
    icicles(k, -X - 0.9, X + 0.9, ry(zb) + 0.1, zb, 2.5);
    // Rope gear: portal beam, sheaves, drive house
    k.steel('#59646a', 0.2);
    for (const s of [-1, 1]) {
      k.box(s * LANE, F + 6.05, 3.2, 0.9, 0.4, 1.4); k.beam([s * LANE, F + 6.2, 3.2], [s * LANE, roofY(3.2) - 0.5, 3.2], 0.3);
      k.hit(null, () => { k.steel('#8a2a1c', 0.12).cyl([s * LANE - 0.14, F + 4.9, 5.1], [s * LANE + 0.14, F + 4.9, 5.1], 1.05, 1.05, 24, { caps: true }); k.steel('#23282a', 0.1).cyl([s * LANE - 0.17, F + 4.9, 5.1], [s * LANE + 0.17, F + 4.9, 5.1], 0.3, 0.3, 12, { caps: true }); });
      k.cbox(s * LANE, F + 4.9, 5.1, 0.34, 2, 2); k.steel('#59646a', 0.2).beam([s * (LANE + 0.45), F, 5.1], [s * (LANE + 0.45), F + 5, 5.1], 0.24); k.box(s * (LANE + 0.2), F + 4.9, 5.1, 0.6, 0.18, 0.18);
    }
    // Operator booth, benches, ski rack
    k.at(-5.9, F, 7.4, () => { k.solid = 'glass'; k.steel('#e4e1d8', 0.06).box(0, 0.5, 0, 2.6, 1, 2.6); glassDark(k).box(0, 1.6, 0, 2.5, 1.2, 2.5, { skip: '+y-y' }); k.steel(frame, 0.1).box(0, 2.3, 0, 2.8, 0.18, 2.8); });
    k.detail(70, () => {
      for (const z of [-5.5, -1.5]) k.at(0, F, z, () => { boards(k).box(0, 0.45, 0, 0.5, 0.05, 2.2); k.steel(frame, 0.2); for (const q of [-0.8, 0.8]) k.box(0, 0.22, q, 0.4, 0.44, 0.06); });
      k.at(6.2, F, 7.6, () => { k.steel('#8c9599', 0.15); for (const q of [0.4, 1.1]) k.box(0, q, 0, 0.06, 0.06, 2.4); for (const q of [-1.1, 1.1]) k.box(0, 0.6, q, 0.06, 1.2, 0.06); for (let i = 0; i < 9; i++) { const c = k.pick(['#b8342a', '#2b4d7a', '#d9d4c6', '#2a2d30', '#c98a1e', '#3f7d6a']); k.steel(c, 0.02).beam([-0.08, 0.02, -1 + i * 0.24], [0.02, 1.72, -1 + i * 0.24], 0.075, 0.02); } });
      for (const s of [-1, 1]) for (const x of [-1, 1]) railing(k, [[s * 2.8, F, -8 + (x + 1) * 3.2], [s * 2.8, F, -5.4 + (x + 1) * 3.2]], { css: '#c9a227', wear: 0.15, toe: false });
    }, true, 'metal');
    // Lamps
    for (const z of [-6, 0, 6]) {
      k.solid = null; k.steel('#2b3033', 0.1).box(0, roofY(z) - 0.72, z, 3.4, 0.1, 0.24); k.use(p.b('lights') ? k.s.lamp('#ffdca8', 9) : k.s.galv).box(0, roofY(z) - 0.79, z, 3.2, 0.05, 0.16);
      if (p.b('lights')) k.light({ type: 'point', pos: [0, roofY(z) - 1.0, z], color: '#ffd9a0', intensity: 26, range: 14, bake: true });
    }
    k.opening(0, F + 2.6, -Z, 8.6, 5.0); k.opening(0, F + 2.45, Z, 7.6, 4.6);

    // Stairs at the back
    k.solid = 'metal'; k.steel(frame, 0.2);
    k.box(0, F - 0.12, Z + 1.1, 3.6, 0.2, 2.2); railing(k, [[-1.8, F, Z + 0.1], [-1.8, F, Z + 2.2], [0.7, F, Z + 2.2]], { css: '#8c9599', wear: 0.15 });
    steelStair(k, [1.25 + 6.4, 0, Z + 1.1], [1.8, F, Z + 1.1], 1.5, { css: frame, railCss: '#8c9599' });
    for (const x of [-1.6, 1.6]) k.post(x, 0, Z + 2, 0.16, F - 0.2, 0.16);

    if (p.b('terrace')) {
      const x0 = X, x1 = 20, z0 = -8.5, z1 = 7;
      k.solid = 'concrete'; conc(k, 0.9).box((x0 + x1) / 2, (F - 0.35 - deep) / 2, (z0 + z1) / 2, x1 - x0, F - 0.35 + deep, z1 - z0, { align: true });
      k.solid = 'wood'; boards(k).box((x0 + x1) / 2 + 0.15, F - 0.17, (z0 + z1) / 2, x1 - x0 + 0.3, 0.34, z1 - z0 + 0.5, { align: true });
      // The valley corner stays open: that is where one takes off
      for (const l of [[[x0 + 0.1, F, z0 - 0.1], [x1 - 5, F, z0 - 0.1]], [[x1, F, z0 + 5], [x1, F, z1 + 0.1], [x0 + 4.2, F, z1 + 0.1]]] as P3[][]) railing(k, l, { css: '#8c9599', wear: 0.12, toe: false, every: 1.9 });
      k.solid = null; snowOn(k, x0 - 0.2, x1 - 0.4, z0 - 1.8, z0 + 0.1, () => -0.15, 1.2, { over: 0.4 }); snowOn(k, x1 - 0.1, x1 + 2.1, z0 + 0.4, z1 - 0.4, () => -0.15, 1.5, { over: 0.4 }); k.solid = 'wood';
      // Swept snow along the rail, a drift in the corner
      snowOn(k, x1 - 1.1, x1 - 0.15, z0 + 5.4, z1, () => F, 0.34, { over: 0 }); snowOn(k, x0 + 5, x1 - 1, z1 - 0.95, z1 - 0.05, () => F, 0.4, { over: 0 });
      snowOn(k, x0 + 0.1, x0 + 1.4, 3.4, z1 - 0.05, () => F, 0.75, { over: 0 });
      steelStair(k, [x0 + 2.4, 0, z1 + 6.6], [x0 + 2.4, F, z1 + 0.2], 1.8, { css: frame, railCss: '#8c9599' });
      // Telescope and a panorama board at the edge
      k.detail(80, () => {
        k.at(x1 - 6.2, F, z0 + 0.9, () => { k.steel('#4a6a78', 0.1).cyl([0, 0, 0], [0, 1.25, 0], 0.07, 0.05, 10); k.along([0.05, 1.3, 0.1], [0.3, 1.42, -0.42], () => { k.cyl([0, 0, 0], [0, 0.6, 0], 0.09, 0.11, 12, { caps: true }); }); });
        k.at(x1 - 1.2, F, 0, () => { k.steel(frame, 0.1).post(0, 0, -0.7, 0.07, 1, 0.07); k.post(0, 0, 0.7, 0.07, 1, 0.07); k.beam([-0.25, 1.0, 0], [0.25, 1.2, 0], 1.9, 0.05, { up: [0, 1, 0] }); k.steel('#dfe8ea', 0.03).beam([-0.22, 1.045, 0], [0.22, 1.22, 0], 1.75, 0.03, { up: [0, 1, 0] }); });
      }, true, 'metal');
    }
  },
});

// ── against avalanches and for hikers

/** Rows of steel rakes that hold the snow on the slope. X follows the contour, +Z points down the slope. */
const snowFence = prefab({
  id: 'avalanche_fence', en: 'Avalanche fence', tr: 'Çığ bariyeri', cat: 'structure', tags: ['mountain', 'gap'], tex: ['snow_02', ...CONC],
  params: [num('length', 'Length', 'Uzunluk', 16, 4, 40), num('height', 'Height', 'Yükseklik', 3.4, 2, 5, 0.1), num('slope', 'Slope', 'Eğim', 35, 0, 50), seed()],
  build(k, p) {
    const n = Math.max(1, Math.round(p.n('length') / 4)), L = n * 4, H = p.n('height'), g = Math.tan(p.n('slope') * DEG), lean = 0.27, wood = 0.12;
    k.solid = 'metal';
    for (let i = 0; i <= n; i++) {
      const x = -L / 2 + i * 4 + (i === 0 ? 0.5 : i === n ? -0.5 : 0), top: P3 = [x, H, H * lean];
      k.steel('#5f5046', 0.55).ibeam([x, -1.4, -1.4 * lean], top, 0.2, 0.18, [0, 0, 1]);
      const z = H * 0.72 + 0.6; k.beam([x, H * 0.72, H * 0.72 * lean], [x, -z * g - 0.7, z], 0.13);
      k.hit(null, () => { conc(k, 0.9).box(x, -z * g - 0.55, z, 0.6, 0.7, 0.6, { bevel: 0.05 }); });
    }
    for (let j = 0; j < 7; j++) { const y = 0.35 + j * (H - 0.4) / 6; k.steel('#6a584a', 0.45 + 0.2 * k.rnd()).box(0, y, y * lean - 0.17, L, wood, 0.08); }
    // The snow it holds back, uphill
    k.hit('snow', () => { snow(k).grid(Math.round(L / 1.2), 5, (u, v) => { const x = (u - 0.5) * (L + 1.6), e = smooth(0, 0.12, u) * smooth(1, 0.88, u), q = 1 - v, z = -0.25 - v * H * 1.7, y = lerp(H * 0.55, 0.2, smooth(0, 1, v)) * e * (0.85 + 0.18 * Math.sin(x * 0.7 + p.n('seed'))) - z * g - 0.35 * (1 - e) - (q > 0.99 ? 0.5 : 0); return [x, y, z]; }); });
    k.detail(120, () => { for (let i = 0; i < n; i++) if (k.chance(0.7)) snowOn(k, -L / 2 + i * 4 + 0.4, -L / 2 + i * 4 + k.r(2, 3.8), (H - 0.05) * lean - 0.22, (H - 0.05) * lean - 0.1, () => H, 0.1, { over: 0, nx: 6, nz: 3 }); });
  },
});

/** Concrete roof over a mountain road. The road runs along Z, the mountain is on the -X side, open bays on the +X side. */
const gallery = prefab({
  id: 'avalanche_gallery', en: 'Avalanche gallery', tr: 'Çığ tüneli (galeri)', cat: 'structure', tags: ['mountain', 'gap'], tex: [...CONC, 'snow_02', 'asphalt_02'],
  params: [num('bays', 'Bays', 'Açıklık sayısı', 10, 2, 24), num('bay', 'Bay length', 'Açıklık boyu', 6, 4, 10, 0.5), num('snow', 'Snow', 'Kar', 0.9, 0.05, 2, 0.05), bool('lights', 'Lamps on', 'Lambalar açık', false), seed()],
  build(k, p) {
    const n = Math.round(p.n('bays')), B = p.n('bay'), L = n * B, W = 4.1, H = 5.1, roof = (x: number) => H + 0.35 - x * 0.09;
    k.solid = 'concrete';
    conc(k, 0.86);
    k.box(-W - 0.35, H / 2 - 1.2, 0, 0.7, H + 2.6, L, { align: true });
    for (let i = 0; i <= n; i++) {
      const z = -L / 2 + i * B + (i === 0 ? 0.3 : i === n ? -0.3 : 0);
      conc(k, 0.86).box(W + 0.25, H / 2 - 1.2, z, 0.62, H + 2.6, 0.62, { bevel: 0.06 }); k.beam([-W, roof(-W) - 0.5, z], [W + 0.6, roof(W) - 0.5, z], 0.42, 0.5, { up: [0, 1, 0] });
    }
    k.box(W + 0.25, 0.1, 0, 0.44, 1.3, L, { align: true, bevel: 0.05 });
    k.box(W + 0.35, roof(W) - 0.15, 0, 0.7, 0.8, L + 0.4, { align: true });
    k.beam([-W - 0.7, roof(-W - 0.7) + 0.02, 0], [W + 0.75, roof(W + 0.75) + 0.02, 0], L + 0.4, 0.36, { up: [0, 1, 0], align: true });
    k.tex('asphalt_02', { variation: 0.5, wetness: 0.4 }, 0.9).box(0, -0.2, 0, W * 2, 0.4, L + 0.4, { align: true });
    k.hit(null, () => {
      for (const s of [-1, 1]) { k.steel('#d9d8d0', 0.35).box(s * (W - 0.6), 0.005, 0, 0.12, 0.012, L); }
      // Snow blown in between the columns
      for (let i = 0; i < n; i++) if (k.chance(0.75)) { const z = -L / 2 + (i + 0.5) * B; snowOn(k, W - k.r(0.9, 2.2), W + 0.05, z - B * 0.44, z + B * 0.44, () => 0, k.r(0.2, 0.62), { over: 0 }); }
      k.at(-W, 0, 0, () => streaks(k, -L / 2 + 0.5, L / 2 - 0.5, H - 0.1, 3.2, { z: 0.02, density: 0.7 }), 90);
      k.at(W + 0.7, 0, 0, () => streaks(k, -L / 2 + 0.5, L / 2 - 0.5, roof(W) + 0.2, 0.75, { z: 0.02, density: 0.9 }), 90);
    });
    k.hit('snow', () => snowOn(k, -W - 2.4, W + 0.6, -L / 2, L / 2, (x) => roof(x) + 0.18 + smooth(-1, -W - 2, x) * 0.7, p.n('snow'), { nz: 26, nx: 10 }));
    k.at(W + 0.72, 0, 0, () => icicles(k, -L / 2 + 0.4, L / 2 - 0.4, roof(W) - 0.52, 0, 2.2), 90);
    for (let i = 0; i < n; i += 2) {
      const z = -L / 2 + (i + 0.5) * B; k.hit(null, () => { k.steel('#7c8488', 0.2).box(-1.5, roof(-1.5) - 0.36, z, 0.4, 0.14, 1.2); k.use(p.b('lights') ? k.s.lamp('#ffb765', 10) : k.s.galv).box(-1.5, roof(-1.5) - 0.44, z, 0.3, 0.04, 1.0); });
      if (p.b('lights')) k.light({ type: 'point', pos: [-1.5, roof(-1.5) - 0.7, z], color: '#ffb765', intensity: 22, range: 13, bake: true });
    }
    k.opening(0, 2.6, L / 2, W * 2 - 0.6, 4.2); k.opening(0, 2.6, -L / 2, W * 2 - 0.6, 4.2);
    for (let i = 0; i < n; i++) k.opening(W + 0.25, 2.75, -L / 2 + (i + 0.5) * B, B - 0.8, 3.6, 90);
  },
});

/** Swaying-looking footbridge on steel ropes. Walks along X, flown under along Z. */
const footbridge = prefab({
  id: 'rope_footbridge', en: 'Rope footbridge', tr: 'Asma yaya köprüsü', cat: 'structure', tags: ['mountain', 'gap'], tex: ['weathered_planks', 'snow_02', ...CONC],
  params: [num('span', 'Span', 'Açıklık', 44, 12, 120), num('sag', 'Sag', 'Sarkma', 2.6, 0.3, 10, 0.1), num('rise', 'Rise', 'Yükselme', 0, -20, 20, 0.1), num('clear', 'Room below', 'Alttaki boşluk', 14, 3, 60), seed()],
  build(k, p) {
    const S = p.n('span'), W = 1.25, y = (x: number) => (x / S + 0.5) * p.n('rise') - p.n('sag') * (1 - (2 * x / S) ** 2), yr = (x: number) => (x / S + 0.5) * p.n('rise') + 3.6 - (p.n('sag') + 2.45) * (1 - (2 * x / S) ** 2), m = Math.round(S / 0.5);
    const N = Math.round(S / 2), run = (f: (x: number) => number, z: number): P3[] => Array.from({ length: N + 1 }, (_, i) => { const x = (i / N - 0.5) * S; return [x, f(x), z]; });
    k.solid = 'metal'; k.steel('#474d50', 0.25);
    for (const s of [-1, 1]) { k.tube(run(yr, s * (W / 2 + 0.12)), 0.032, 5); k.tube(run((x) => y(x) - 0.06, s * W / 2), 0.024, 4); k.hit(null, () => k.tube(run((x) => (y(x) + yr(x)) / 2, s * (W / 2 + 0.08)), 0.01, 3)); }
    k.detail(140, () => { for (let i = 1; i < S / 1.5; i++) { const x = -S / 2 + i * 1.5; for (const s of [-1, 1]) { k.steel('#5a6266', 0.2).beam([x, y(x) - 0.06, s * (W / 2 + 0.02)], [x, yr(x), s * (W / 2 + 0.12)], 0.014, 0.014, { caps: false }); } k.box(x, y(x) - 0.1, 0, 0.07, 0.07, W + 0.2); } });
    k.detail(170, () => { for (let i = 0; i < m; i++) { const x = -S / 2 + (i + 0.5) * (S / m); boards(k, k.r(0.75, 1)).at(x, y(x), 0, () => k.box(0, 0, k.r(-0.02, 0.02), S / m - 0.05, 0.045, W, {}), 0, 0, k.r(-1, 1)); } }, true);
    k.range = [170, 1e5]; boards(k, 0.85); for (let i = 0; i < N; i++) { const a = -S / 2 + i * S / N, b = a + S / N; k.hit(null, () => k.beam([a, y(a), 0], [b, y(b), 0], W, 0.05, { up: [0, 1, 0], caps: false })); } k.range = undefined;
    k.detail(150, () => { for (let i = 0; i < S / 5; i++) { const x = -S / 2 + k.r(0.05, 0.95) * S, w = k.r(0.8, 2.4); snowOn(k, x - w / 2, x + w / 2, -W / 2 + k.r(0, 0.3), W / 2 - k.r(0, 0.3), (q) => y(q) + 0.02, 0.07, { over: 0, nx: 6, nz: 5 }); } });
    k.solid = 'wood'; for (let i = 0; i < N; i++) { const a = -S / 2 + i * S / N, b = a + S / N; k.collide([[a, y(a), -W / 2], [b, y(b), -W / 2], [b, y(b), W / 2], [a, y(a), W / 2]], [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]); }
    // Anchor blocks with timber portals
    for (const s of [-1, 1]) {
      const x = s * (S / 2 + 0.5), h = y(s * S / 2);
      k.solid = 'concrete'; conc(k, 0.9).box(x + s * 0.9, h - 2.2, 0, 3.2, 4.4, 3.0, { bevel: 0.08 });
      k.solid = 'wood'; boards(k, 0.7); for (const z of [-1, 1]) k.box(x, h + 1.85, z * (W / 2 + 0.16), 0.26, 3.9, 0.26, { bevel: 0.02 }); k.box(x, h + 3.75, 0, 0.24, 0.26, W + 1.1, { bevel: 0.02 });
      k.solid = 'metal'; k.steel('#474d50', 0.25); for (const z of [-1, 1]) k.beam([x, h + 3.6, z * (W / 2 + 0.12)], [x + s * 2.2, h + 0.1, z * (W / 2 + 0.3)], 0.05);
      snowOn(k, x + s * 0.9 - 1.6, x + s * 0.9 + 1.6, -1.5, 1.5, () => h, 0.12); snowOn(k, x - 0.12, x + 0.12, -W / 2 - 0.5, W / 2 + 0.5, () => h + 3.88, 0.12, { over: 0, nx: 4 });
    }
    const c = p.n('clear'); k.opening(0, y(0) - 1.2 - c / 2, 0, Math.min(S * 0.45, 24), c - 1.6);
  },
});

/** Cross on the summit: timber, steel guys, plaque and the box with the summit book. */
const cross = prefab({
  id: 'summit_cross', en: 'Summit cross', tr: 'Zirve haçı', cat: 'prop', tags: ['mountain', 'landmark'], tex: ['weathered_planks', 'rock_face_03', 'snow_02'],
  params: [num('height', 'Height', 'Yükseklik', 5, 2, 9, 0.5), seed()],
  build(k, p) {
    const H = p.n('height'), t = 0.045 * H;
    k.solid = 'wood'; boards(k, 0.75).box(0, H / 2 - 0.5, 0, t, H + 1, t, { bevel: 0.02 }); k.box(0, H * 0.72, 0, H * 0.5, t, t * 0.9, { bevel: 0.02 });
    k.solid = null; k.steel('#6b7276', 0.3);
    for (const s of [-1, 1]) { k.box(s * 0.1 * H, H * 0.72 + t, 0, 0.05, 0.05, 0.05); for (const z of [-1, 1]) k.beam([0, H * 0.6, 0], [s * H * 0.34, -0.5, z * H * 0.34], 0.018, 0.018, { caps: false }); }
    k.box(0, H * 0.72, 0, t * 1.35, t * 1.35, t * 1.06, { bevel: 0.01 }); k.box(0, 0.35, 0, t * 1.3, 0.12, t * 1.3);
    k.steel('#8a6a2c', 0.1).box(0, 1.35, t / 2 + 0.012, t * 0.9, 0.28, 0.02); k.steel('#b8342a', 0.1).box(0, 0.95, t / 2 + 0.05, t * 0.8, 0.2, 0.09, { bevel: 0.01 });
    k.hit('rock', () => { k.tex('rock_face_03', { variation: 0.4 }, [0.62, 0.62, 0.66]); for (let i = 0; i < 26; i++) { const a = k.r(0, 6.28), r = Math.sqrt(k.rnd()) * 0.95, s = k.r(0.22, 0.6); k.chunk(Math.cos(a) * r, 0.62 * (1 - r) + k.r(-0.15, 0.05), Math.sin(a) * r, s, s * 0.7, s, 0.3); } });
    // Rime grows into the wind
    snowOn(k, -H * 0.25, H * 0.25, -t * 0.45, t * 0.45, () => H * 0.72 + t / 2, 0.09, { over: 0, nz: 3 }); snowOn(k, -t / 2, t / 2, -t / 2, t / 2, () => H, 0.08, { over: 0, nx: 4, nz: 4 });
  },
});

/** Frozen waterfall that leans against a wall. Origin at its foot, the wall is behind (-Z). */
const icefall = prefab({
  id: 'icefall', en: 'Frozen waterfall', tr: 'Donmuş şelale', cat: 'nature', tags: ['mountain', 'ice'], tex: ['snow_02'],
  params: [num('width', 'Width', 'Genişlik', 14, 3, 50), num('height', 'Height', 'Yükseklik', 26, 4, 90), num('lean', 'Lean', 'Yatıklık', 20, 0, 55), num('bulge', 'Bulge', 'Göbek', 0, 0, 8, 0.1), num('deep', 'Reaches into the wall', 'Duvara giriş', 3, 0, 12, 0.5), seed()],
  build(k, p) {
    const bulge = p.n('bulge'), wall = (v: number) => -v * p.n('height') * Math.tan(p.n('lean') * DEG) + bulge * Math.sin(Math.PI * v * v);
    const W = p.n('width'), H = p.n('height'), deep = p.n('deep'), cols = Math.round(W * 1.5);
    const c = Array.from({ length: cols }, (_, i) => ({ x: (i + k.r(0.2, 0.8)) / cols, r: k.r(0.35, 1.25), a: k.rnd() < 0.55 ? 0 : k.r(0, 0.55), b: k.rnd() < 0.5 ? 1 : k.r(0.5, 1), q: k.r(0, 6.28) }));
    const ns = Math.max(2, Math.round(H / 7)), steps = Array.from({ length: ns }, (_, i) => (i + k.r(0.25, 0.75)) / ns);
    const nu = clamp(Math.round(W * 3.4), 24, 110), nv = clamp(Math.round(H * 1.1), 14, 70), half = (v: number) => 0.5 * (0.62 + 0.38 * (1 - v) ** 1.4 + 0.05 * Math.sin(v * 9 + 1));
    const depth = (u: number, v: number): number => {
      let d = 0; const x = u * W;
      for (const q of c) { const fade = smooth(q.a - 0.08, q.a + 0.05, 1 - v) * smooth(0, 0.1, q.b - (1 - v) + 0.1), r = q.r * (0.75 + 0.45 * (1 - v)) * fade, dx = x - q.x * W - 0.25 * Math.sin(v * 7 + q.q); if (r > 0.02 && Math.abs(dx) < r) d = Math.max(d, Math.sqrt(r * r - dx * dx) * 1.15); }
      // Bulges where the water hit a ledge, a skirt of frozen spray at the foot
      const inner = smooth(0.03, 0.3, Math.min(u, 1 - u)) * smooth(0.97, 0.8, v);
      for (const s of steps) d += 0.75 * inner * Math.exp(-(((v - s) * H) ** 2) / 1.4) * (0.6 + 0.4 * Math.sin(u * 11 + s * 30));
      return d + 2.2 * Math.max(0, 1 - v * H / 4.5) ** 2 * (0.7 + 0.3 * Math.sin(u * 9));
    };
    const edge = (u: number) => smooth(0, 0.09, u) * smooth(1, 0.91, u);
    k.use(ice(k), [0.86, 0.96, 1]);
    const pos = (u: number, v: number): P3 => { const e = edge(u), ragged = 1 + Math.abs(2 * u - 1) ** 1.5 * (0.13 * Math.sin(v * 15 + (u < 0.5 ? 0 : 2.4)) + 0.07 * Math.sin(v * 37 + (u < 0.5 ? 1 : 4))); return [(u - 0.5) * 2 * half(v) * W * ragged, v * H - (v === 0 ? 1.2 : 0), wall(v) + lerp(-deep, depth(u, v), e)]; };
    k.grid(nu, nv, pos, { shade: (u, v) => clamp(0.42 + 0.34 * depth(u, v) + 0.16 * Math.sin(u * 37 + v * 6) * Math.sin(v * 23), 0.3, 1.08), solid: false });
    // Coarse shape for the physics
    k.hit('concrete', () => { const mu = 14, mv = 12, pp: P3[] = [], tri: number[] = []; for (let j = 0; j <= mv; j++) for (let i = 0; i <= mu; i++) pp.push(pos(i / mu, j / mv)); for (let j = 0; j < mv; j++) for (let i = 0; i < mu; i++) { const a = j * (mu + 1) + i; tri.push(a, a + 1, a + mu + 2, a, a + mu + 2, a + mu + 1); } k.collide(pp, tri); });
    k.solid = null;
    k.detail(150, () => { for (let i = 0; i < cols * 3; i++) { const u = k.r(0.08, 0.92), v = k.pick(steps) - 0.2 / H, q = pos(u, v), l = 0.4 + k.rnd() ** 2 * 2.4; k.use(ice(k), [0.78, 0.94, 1]).cyl([q[0], q[1], q[2] + 0.1], [q[0] + k.r(-0.05, 0.05), q[1] - l, q[2] + 0.12], 0.05 + l * 0.05, 0.006, 6); } }, true);
  },
});

// ── small things

const trailSign = prefab({
  id: 'trail_sign', en: 'Trail signs', tr: 'Yürüyüş tabelası', cat: 'prop', tags: ['mountain'], tex: ['snow_02'], params: [seed()],
  build(k) {
    k.solid = 'metal'; k.steel('#8b9296', 0.15).cyl([0, -0.4, 0], [0, 2.6, 0], 0.035, 0.035, 8, { caps: true }); k.solid = null;
    for (const [i, yaw] of [20, 165, -50, 80].entries()) k.at(0, 2.42 - i * 0.2, 0, () => {
      k.steel('#e8b51c', 0.06).poly([[0.05, -0.075], [0.62, -0.075], [0.72, 0], [0.62, 0.075], [0.05, 0.075]], [], 0.02, { bevel: 0.004 });
      k.detail(22, () => { k.steel('#1b1b18', 0.05); for (const z of [-1, 1]) for (const [y, w] of [[0.028, 0.34], [-0.02, 0.26]] as const) k.box(0.14 + w / 2, y, z * 0.011, w, 0.022, 0.003); });
    }, yaw + k.r(-15, 15));
    snowOn(k, -0.06, 0.06, -0.06, 0.06, () => 2.6, 0.07, { over: 0.01, nx: 5, nz: 5 });
  },
});

const pistePole = prefab({
  id: 'piste_pole', en: 'Piste marker', tr: 'Pist işareti', cat: 'prop', tags: ['mountain'], params: [color('color', 'Colour', 'Renk', '#1f4fa8'), num('height', 'Height', 'Yükseklik', 2.1, 1, 4, 0.1)],
  build(k, p) {
    const H = p.n('height'); k.solid = 'plastic'; k.steel(p.s('color'), 0.03).cyl([0, -0.6, 0], [0, H, 0], 0.022, 0.018, 7, { caps: true }); k.solid = null;
    k.steel('#f07b1a', 0.03).cyl([0, H - 0.5, 0], [0, H - 0.05, 0], 0.03, 0.03, 7); k.steel(p.s('color'), 0.03).cyl([0, H * 0.72, -0.012], [0, H * 0.72, 0.012], 0.17, 0.17, 18, { caps: true });
  },
});

/** Weathered hay barn with both doors open, wide enough to fly through along X. */
const hayBarn = prefab({
  id: 'hay_barn', en: 'Hay barn in the snow', tr: 'Karlı samanlık', cat: 'structure', tags: ['mountain', 'gap', 'freestyle'], tex: ['weathered_planks', 'raw_plank_wall', 'snow_02', ...CONC],
  params: [num('length', 'Length', 'Uzunluk', 13, 8, 24, 0.5), num('snow', 'Snow on the roof', 'Çatıdaki kar', 0.45, 0.1, 1.2, 0.05), seed()],
  build(k, p) {
    const X = p.n('length') / 2, Z = 4.1, H = 3.9, R = 7.1, over = 0.75, run = Z + over, g = (R - H) / Z, dw = 1.9, dh = 3.45, n = Math.max(3, Math.round(X * 2 / 3.4));
    // Stones under the sill, trodden floor
    k.solid = 'concrete'; conc(k, 0.8); for (const s of [-1, 1]) k.box(0, 0.02, s * Z, X * 2 + 0.2, 0.5, 0.4, { align: true });
    k.solid = null; boards(k, 0.62).box(0, 0.05, 0, X * 2 - 0.1, 0.1, Z * 2 - 0.3, { align: true });
    k.solid = 'wood';
    // Frames: posts, tie beam, rafters, braces
    larch(k, 0.62);
    for (let i = 0; i <= n; i++) {
      const x = lerp(-X + 0.12, X - 0.12, i / n);
      for (const s of [-1, 1]) { k.beam([x, 0.25, s * (Z - 0.16)], [x, H, s * (Z - 0.16)], 0.2); k.beam([x, H - 0.05, s * (Z - 0.1)], [x, R - 0.08, 0], 0.16, 0.2); k.hit(null, () => k.beam([x, H - 1.1, s * (Z - 0.2)], [x, H - 0.05, s * (Z - 1.25)], 0.12)); }
      k.beam([x, H + 0.02, -Z + 0.1], [x, H + 0.02, Z - 0.1], 0.2, 0.22);
    }
    for (const s of [-1, 1]) { k.beam([-X, H, s * (Z - 0.12)], [X, H, s * (Z - 0.12)], 0.18, 0.2); k.beam([-X, 0.32, s * (Z - 0.1)], [X, 0.32, s * (Z - 0.1)], 0.22, 0.2); }
    // Walls of upright boards with a gap for air below the eave; every board has its own tone and a slightly different foot
    for (const s of [-1, 1]) {
      k.cbox(0, 1.85, s * Z, X * 2, 3.1, 0.06, 'wood');
      k.hit(null, () => { for (let x = -X; x < X - 0.05; x += 0.24) boards(k, 0.6 + 0.28 * k.rnd()).box(x + 0.12, 1.9 + k.r(-0.03, 0.03), s * Z, 0.225, 3.1, 0.03, { align: true }); });
    }
    for (const s of [-1, 1]) k.at(s * X, 0, 0, () => {
      const half: P2[] = [[dw, 0.1], [Z + 0.02, 0.1], [Z + 0.02, H], [dw, H]];
      k.hit(null, () => { for (let z = -Z; z < Z - 0.05; z += 0.24) { const m = z + 0.12, top = R - Math.abs(m) * g - 0.05, foot = Math.abs(m) < dw ? dh : 0.15 + k.r(0, 0.05); boards(k, 0.58 + 0.3 * k.rnd()).box(m, (top + foot) / 2, 0, 0.225, top - foot, 0.03, { align: true }); } });
      for (const e of [-1, 1]) k.cbox(e * (half[0]![0] + half[1]![0]) / 2, H / 2, 0, half[1]![0] - dw, H, 0.06, 'wood');
      k.cbox(0, (dh + H) / 2, 0, dw * 2, H - dh, 0.06, 'wood'); k.collide([[-Z, H, 0], [Z, H, 0], [0, R, 0]], [0, 1, 2, 0, 2, 1], 'wood');
      larch(k, 0.7); for (const e of [-1, 1]) k.beam([e * (dw + 0.06), 0.1, 0.03], [e * (dw + 0.06), dh + 0.1, 0.03], 0.14, 0.12); k.beam([-dw - 0.2, dh + 0.06, 0.03], [dw + 0.2, dh + 0.06, 0.03], 0.16, 0.14);
      // Leaves of the door, folded back against the wall
      for (const e of [-1, 1]) k.at(e * (dw + 0.05), 0, 0.1, () => { k.cbox(e * dw / 2, dh / 2 + 0.05, 0.03, dw, dh - 0.1, 0.06, 'wood'); k.hit(null, () => { for (let q = 0.02; q < dw - 0.1; q += 0.235) boards(k, 0.6 + 0.3 * k.rnd()).box(e * (q + 0.11), dh / 2 + 0.05, 0.02, 0.22, dh - 0.12, 0.028, { align: true }); larch(k, 0.65); k.beam([e * 0.06, 0.5, 0.05], [e * (dw - 0.08), dh - 0.4, 0.05], 0.13, 0.03); for (const y of [0.45, dh - 0.35]) k.beam([0, y, 0.05], [e * dw, y, 0.05], 0.13, 0.03); }); }, e * -7);
    }, s * 90);
    // Roof boards on both slopes, thick snow over the ridge
    const a = Math.atan(g) / DEG, sl = Math.hypot(run, run * g);
    for (const s of [-1, 1]) k.at(0, R + 0.09, 0, () => boards(k, 0.62).box(0, 0, s * sl / 2, X * 2 + 1.3, 0.06, sl, { align: true }), 0, s * a);
    k.solid = null;
    snowOn(k, -X - 0.6, X + 0.6, -run, run, (_x, z) => R + 0.12 - Math.max(0, Math.sqrt(z * z + 0.04) - 0.2) * g, p.n('snow'), { over: 0.1, nx: 26, nz: 32 });
    for (const s of [-1, 1]) icicles(k, -X - 0.4, X + 0.4, R + 0.05 - run * g, s * (run + 0.02), 2.4);
    // Hay on both sides of the lane
    k.solid = 'foliage'; for (const s of [-1, 1]) for (let i = 0; i < Math.floor(X * 1.5); i++) for (let y = 0; y < (i % 4 === 3 ? 1 : 2 + (i % 2)); y++) k.at(-X + 1 + i * 1.12 + k.r(-0.05, 0.05), 0.34 + y * 0.45, s * (Z - 0.95 + k.r(-0.06, 0.06)), () => k.matte(k.pick(['#a98f52', '#b79c5c', '#9c8449']), 0.5).box(0, 0, 0, 1.05, 0.44, 0.62, { bevel: 0.06 }), k.r(-5, 5));
    k.solid = null; for (const s of [-1, 1]) k.opening(s * X, dh / 2 + 0.1, 0, dw * 2 - 0.1, dh - 0.1, 90);
  },
});

/** Machine that packs the pistes at night. Front is -Z. */
const groomer = prefab({
  id: 'snow_groomer', en: 'Snow groomer', tr: 'Kar ezme aracı', cat: 'vehicle', tags: ['mountain'], tex: ['snow_02'], params: [color('color', 'Colour', 'Renk', '#b3221c'), seed()],
  build(k, p) {
    const css = p.s('color');
    k.solid = 'metal';
    // Tracks: rubber loops with aluminium cleats
    const loop: P2[] = []; for (let i = 0; i <= 8; i++) { const a = (90 + i * 22.5) * DEG; loop.push([-1.9 + Math.cos(a) * 0.48, 0.5 + Math.sin(a) * 0.48]); } for (let i = 0; i <= 8; i++) { const a = (-90 + i * 22.5) * DEG; loop.push([1.9 + Math.cos(a) * 0.44, 0.55 + Math.sin(a) * 0.44]); }
    for (const s of [-1, 1]) k.at(s * 1.55, 0, 0, () => {
      k.matte('#1a1b1c', 0.2).poly(loop, [], 1.25, {}); k.hit(null, () => { k.steel('#8f9698', 0.2); for (let i = 0; i < 22; i++) k.box(-1.95 + i * 0.186, 1.0, 0, 0.05, 0.07, 1.32); for (let i = 0; i < 6; i++) k.matte('#33363a', 0.1).cyl([-1.6 + i * 0.64, 0.42, -0.67], [-1.6 + i * 0.64, 0.42, 0.67], 0.3, 0.3, 14, { caps: true }); });
      k.hit(null, () => snowOn(k, -1.7, 1.9, -0.6, 0.6, () => 1.0, 0.05, { over: 0 }));
    }, 90);
    k.steel('#25292b', 0.2).box(0, 0.85, 0.1, 1.9, 0.6, 4.0, { bevel: 0.05 });
    k.steel(css, 0.06).box(0, 1.45, 1.1, 2.7, 0.75, 1.9, { bevel: 0.12 }); k.steel('#2b2f31', 0.1); k.hit(null, () => { for (let i = 0; i < 6; i++) k.box(0, 1.25 + i * 0.09, 2.06, 1.9, 0.035, 0.04); });
    // Cab leaning forward
    k.at(0, 0, 0, () => {
      const side: P2[] = [[-0.3, 1.1], [1.55, 1.1], [1.85, 1.75], [1.5, 2.75], [0, 2.85], [-0.3, 2.6]];
      k.steel(css, 0.05).poly([[-0.3, 1.1], [1.55, 1.1], [1.86, 1.72], [-0.3, 1.72]], [], 2.3, { bevel: 0.05 });
      glassDark(k).poly(side.map(([x, y]): P2 => [clamp(x, -0.24, 1.8), clamp(y, 1.7, 2.72)]), [], 2.16, {}); k.steel(css, 0.05).poly([[-0.34, 2.66], [1.62, 2.62], [1.56, 2.82], [0, 2.95], [-0.34, 2.9]], [], 2.36, { bevel: 0.05 });
      k.hit(null, () => { k.steel('#1f2325', 0.05); for (const s of [-1, 1]) { k.beam([1.84, 1.72, s * 1.1], [1.5, 2.65, s * 1.1], 0.09); k.box(0.65, 2.2, s * 1.1, 0.08, 1, 0.06); k.box(-0.28, 2.2, s * 1.1, 0.1, 1, 0.08); } });
      k.hit(null, () => { for (const s of [-0.8, -0.3, 0.3, 0.8]) { k.steel('#1f2325', 0.05).box(1.5, 2.98, s, 0.14, 0.16, 0.24, { bevel: 0.02 }); k.use(k.s.lamp('#fff3da', 6)).box(1.58, 2.98, s, 0.02, 0.12, 0.2); } k.use(k.s.lamp('#ffa21a', 7)).cyl([0, 2.95, 0.7], [0, 3.13, 0.7], 0.08, 0.07, 10, { caps: true }); });
    }, 90);
    // Blade in front, tiller behind
    k.steel('#c9a227', 0.18); k.grid(14, 6, (u, v) => { const x = (u - 0.5) * 4.9, w = Math.abs(u - 0.5) * 2, a = (v - 0.5) * 1.5; return [x, 0.62 + (v - 0.5) * 1.05, -3.35 + 0.34 * Math.cos(a) - 0.5 * smooth(0.72, 1, w)]; }, { back: true });
    k.steel('#25292b', 0.2); for (const s of [-0.7, 0.7]) k.beam([s, 0.75, -1.8], [s, 0.6, -3.1], 0.16); k.beam([0, 0.95, 2.0], [0, 0.7, 2.9], 0.2);
    k.steel(css, 0.1).box(0, 0.55, 3.2, 4.7, 0.42, 0.7, { bevel: 0.08 }); k.matte('#202223', 0.1).box(0, 0.22, 3.75, 4.8, 0.05, 0.9);
    k.hit(null, () => { snowOn(k, -1.2, 1.2, 0.3, 1.95, () => 1.82, 0.12, { over: 0 }); snowOn(k, -2.2, 2.2, -3.9, -3.25, () => 0.0, 0.5, { over: 0.1 }); });
  },
});

/** What the plough leaves along a road or around a car park. Lies along X, steep side to +Z. */
const snowBank = prefab({
  id: 'snow_bank', en: 'Ploughed snow bank', tr: 'Küreme kar yığını', cat: 'nature', tags: ['mountain'], tex: ['snow_02'],
  params: [num('length', 'Length', 'Uzunluk', 12, 2, 40), num('height', 'Height', 'Yükseklik', 1, 0.3, 4, 0.1), num('width', 'Width', 'Genişlik', 2.4, 0.8, 9, 0.1), seed()],
  build(k, p) {
    const L = p.n('length'), H = p.n('height'), W = p.n('width'), q = Array.from({ length: 12 }, () => k.r(0, 6.28)), nu = clamp(Math.round(L * 1.6), 10, 48);
    k.solid = 'snow';
    snow(k).grid(nu, 8, (u, v) => {
      const x = (u - 0.5) * L, e = Math.min(1, Math.min(u, 1 - u) * L / 1.6), end = Math.sqrt(1 - (1 - e) ** 2);
      const lump = 0.78 + 0.16 * Math.sin(x * 1.1 + q[0]!) + 0.12 * Math.sin(x * 2.7 + q[1]! + v * 3) + 0.08 * Math.sin(x * 5.3 + q[2]! + v * 7), z = (0.42 - v) * W * (0.8 + 0.2 * end);
      const s = v < 0.36 ? smooth(0, 0.36, v) : 1 - smooth(0.36, 1, v) ** 0.8;
      return [x, H * s * end * lump - 0.12, z + 0.12 * Math.sin(x * 1.9 + q[3]!)];
    });
    k.solid = null; k.detail(60, () => { for (let i = 0; i < L * 1.6; i++) { const s = k.r(0.12, 0.34); snow(k).chunk((k.rnd() - 0.5) * L * 0.95, 0.04, W * k.r(0.36, 0.6), s, s * 0.8, s, 0.35); } }, true);
  },
});

/** Aiguilles: two or three splintered spires grown together, snow on every ledge. Made like the generated rocks of the library. */
const needle: PrefabDef = {
  id: 'alpine_needle', name: { en: 'Rock needle', tr: 'Kaya iğnesi' }, category: 'rock', tags: ['mountain', 'slalom'],
  params: [num('height', 'Height', 'Yükseklik', 22, 4, 60), num('width', 'Width', 'Genişlik', 9, 2, 30, 0.5), num('deep', 'Below ground', 'Yer altı', 6, 0, 20), seed()],
  needs: () => ({ textures: ['rock_face_03'] }),
  build(ctx, p) {
    const H = Number(p.height ?? 22), W = Number(p.width ?? 9), deep = Number(p.deep ?? 6), rng = new Rng(Number(p.seed ?? 1) * 733 + 11), cell = clamp(W * 0.3, 0.8, 3.4), down = new THREE.Matrix4().makeTranslation(0, -deep, 0);
    // Same albedo as the rock of the terrain
    const material = capped(toned(ctx.material('rock_face_03', { variation: 0.5, scale: clamp(W * 0.7, 3, 8) }), [0.61, 1.0, 1.85]), 'snow');
    const turn = rng.range(0, 6.28), spires = [0, 1, 2].map((i) => {
      const a = turn + i * 2.3 + rng.spread(0.4), k = i ? rng.range(0.42, 0.72) - i * 0.08 : 1, out = i ? W * rng.range(0.24, 0.34) : 0;
      return { h: H * k, w: W * (i ? rng.range(0.5, 0.62) : 0.82), x: Math.cos(a) * out, z: Math.sin(a) * out, lx: rng.spread(0.1) - Math.cos(a) * out / H * 0.5, lz: rng.spread(0.1) - Math.sin(a) * out / H * 0.5, seed: 1 + rng.int(9999), flat: rng.range(0.6, 0.85), q: rng.range(0, 6.28) };
    });
    const make = (lod: number): StoneMesh => {
      const m = new StoneMesh(), [ku, kv] = ([[1, 1], [0.55, 0.5], [0.32, 0.26]] as const)[lod]!;
      for (const s of lod === 2 ? spires.slice(0, 2) : spires) {
        const L = s.h + deep, rows = Math.max(7, Math.round(clamp(L / (cell * 0.2), 18, 70) * kv)), around = Math.max(9, Math.round(clamp(s.w * 3.1 / (cell * 0.2), 22, 46) * ku));
        const line = Array.from({ length: rows + 1 }, (_, i): P3 => { const y = (i / rows) * L, u = Math.max(0, y - deep); return [s.x + s.lx * u + Math.sin(u * 0.21 + s.q) * s.w * 0.05, y, s.z + s.lz * u + Math.cos(u * 0.17 + s.q) * s.w * 0.05]; });
        // Broad foot, shoulders on the way up, a blade for a top
        const radius = (t: number, a: number): number => {
          const u = Math.max(0, (t * L - deep) / s.h), c = Math.cos(a - s.q), n = Math.sin(a - s.q), oval = s.flat / Math.sqrt((s.flat * c) ** 2 + n ** 2);
          const shoulder = 0.11 * (smooth(0.36, 0.3, u) + smooth(0.68, 0.61, u) - 1);
          return s.w / 2 * oval * clamp((0.95 - 0.66 * u ** 1.05 + shoulder) * Math.sqrt(clamp((1 - u) / 0.13, 0, 1)) + 0.3 * Math.exp(-t * L / (s.w * 0.5)) + 0.26 * (noise3(Math.cos(a) * 1.4 + 4, t * L / s.w * 0.9, Math.sin(a) * 1.4 + 4, s.seed) - 0.5) * 2 * (1 - u * 0.75), 0.03, 2) + 0.03;
        };
        addTube(m, line, radius, around, { seed: s.seed, rough: 0.95, cell, close: true, strata: 0.5 });
      }
      return m;
    };
    const range: [number, number][] = [[0, 26 + W * 2], [26 + W * 2, 70 + W * 7], [70 + W * 7, Infinity]], parts: PrefabPart[] = [], bounds = new THREE.Box3(); let far = new StoneMesh();
    for (let i = 0; i < 3; i++) { far = make(i); const geometry = far.geometry(); if (geometry.boundingBox) bounds.union(geometry.boundingBox); parts.push({ geometry, material, matrix: down, castShadow: true, receiveShadow: true, range: range[i]! }); }
    bounds.translate(new THREE.Vector3(0, -deep, 0)); bounds.min.y = 0;
    return { parts, colliders: [{ shape: 'mesh', geometry: make(1).collider(), matrix: down, material: 'rock' }], bounds };
  },
};

export const ALPINE: PrefabDef[] = [snowBank, needle, cableway, pylonAlp, station, snowFence, gallery, footbridge, cross, icefall, trailSign, pistePole, hayBarn, groomer];
registerPrefabs(ALPINE);
