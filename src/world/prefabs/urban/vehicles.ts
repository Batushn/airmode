// Parked vehicles: four car shapes, panel van, bus, truck, caravan.
import type { PrefabDef } from '../../../core/types';
import { arcPts, flag, num, rounded, str, type Build, type P2, type P3, type Surf } from './lib/build';
import { cabinArt, grilleArt, headArt, pocketArt, screenArt, tailArt } from './lib/carart';
import { ARCH, bend, CarBody, hull, inflate, soft, strokes, type CarSpec, type Cut } from './lib/carbody';
import { def, pBool, pColor, pSeed, pSel } from './lib/def';
import { Windows } from './lib/glass';

const PAINTS: Record<string, { c: string; m: number; r: number; n: [string, string] }> = {
  white: { c: '#dfe1e0', m: 0, r: 0.42, n: ['White', 'Beyaz'] }, silver: { c: '#9ea3a8', m: 0.55, r: 0.34, n: ['Silver', 'Gümüş'] }, graphite: { c: '#3b4046', m: 0.5, r: 0.34, n: ['Graphite', 'Füme'] },
  black: { c: '#0d0e10', m: 0.2, r: 0.3, n: ['Black', 'Siyah'] }, red: { c: '#8f1016', m: 0.25, r: 0.32, n: ['Red', 'Kırmızı'] }, blue: { c: '#143a72', m: 0.4, r: 0.32, n: ['Blue', 'Mavi'] }, green: { c: '#27483a', m: 0.4, r: 0.34, n: ['Green', 'Yeşil'] }, sand: { c: '#a4917a', m: 0.45, r: 0.36, n: ['Sand', 'Kum'] },
};
const paintParam = (d: string) => pSel('paint', ['Paint', 'Boya'], d, Object.fromEntries(Object.entries(PAINTS).map(([k, v]) => [k, v.n])));
const paint = (b: Build, k: string): Surf => { const p = PAINTS[k] ?? PAINTS.white; return b.plain({ color: p.c, roughness: p.r, metalness: p.m, clearcoat: 1 }); };

const COMMON = (b: Build) => ({
  glass: b.pal('#07090a', 0.04), seal: b.pal('#060607', 0.1), black: b.pal('#161718', 0.62), cavity: b.pal('#050505', 0.95), tyre: b.pal('#141414', 0.88), rim: b.pal('#9aa0a6', 0.34, 0.75), rimDark: b.pal('#26282b', 0.4, 0.6),
  disc: b.pal('#6d6d6c', 0.38, 0.9), chrome: b.pal('#c9ccd0', 0.12, 1), lamp: b.pal('#191d21', 0.05), lens: b.pal('#cfd6da', 0.06, 0.25), reflector: b.pal('#eef2f4', 0.1, 0.9), red: b.pal('#6d0508', 0.1), amber: b.pal('#a8480a', 0.12), plate: b.pal('#e3e4df', 0.45), ink: b.pal('#1b1c1e', 0.6), leather: b.pal('#2a2826', 0.7),
});
type Mats = ReturnType<typeof COMMON>;

/** Wheel in the xy plane, outer face towards +z. */
export function wheel(b: Build, m: Mats, r: number, w: number, style: number, lod: 0 | 1): void {
  const seg = lod ? 14 : 32, rr = r * 0.7, h = w / 2, k = style % 4, face = k === 1 || k === 3 ? m.rimDark : m.rim;
  const tyre: P2[] = lod ? [[rr, -h], [r, -h], [r, h], [rr, h]] : [[rr, -h * 0.86], [rr + 0.01, -h * 0.94], [r * 0.9, -h], [r * 0.975, -h * 0.86], [r, -h * 0.6], [r, h * 0.6], [r * 0.975, h * 0.86], [r * 0.935, h * 0.97], [r * 0.915, h * 1.0], [r * 0.905, h * 0.985], [r * 0.83, h * 1.0], [rr + 0.01, h * 0.95], [rr, h * 0.86]];
  b.lathe(m.tyre, tyre, [0, 0, 0], { rot: [90, 0, 0], seg, sharp: 32 });
  if (lod) { b.lathe(face, [[rr, h * 0.8], [rr * 0.3, h * 0.62], [0, h * 0.7]], [0, 0, 0], { rot: [90, 0, 0], seg }); return; }
  for (const z of [-0.36, 0, 0.36]) b.cyl(m.cavity, r + 0.0012, 0.011, [0, 0, z * h], { rot: [90, 0, 0], seg, caps: 0 }); // tread grooves
  // lip, then the barrel in its own shade
  b.lathe(m.rim, [[rr, h * 0.8], [rr * 0.985, h * 0.93], [rr * 0.955, h * 0.93], [rr * 0.93, h * 0.8]], [0, 0, 0], { rot: [90, 0, 0], seg, sharp: 30 });
  b.lathe(m.rimDark, [[rr * 0.93, h * 0.8], [rr * 0.9, h * 0.2], [rr * 0.88, -h * 0.7]], [0, 0, 0], { rot: [90, 0, 0], seg });
  b.lathe(m.cavity, [[rr * 0.9, -h * 0.3], [0, -h * 0.3]], [0, 0, 0], { rot: [90, 0, 0], seg: 16 });
  b.cyl(m.disc, rr * 0.72, 0.022, [0, 0, h * 0.02], { rot: [90, 0, 0], seg: 24 }); b.cyl(m.black, rr * 0.34, 0.03, [0, 0, h * 0.04], { rot: [90, 0, 0], seg: 16 });
  b.extrude(m.reflector, [...arcPts(0, 0, rr * 0.76, 18, 72, 5), ...arcPts(0, 0, rr * 0.5, 72, 18, 5)], 0.06, [0, 0, -h * 0.1], { bevel: 0.006 });
  // spokes dish inwards to the hub: five pairs, ten blades, five wide ones, seven forks
  const n = [5, 10, 5, 7][k], fork = [0.24, 0, 0.3, 0.2][k], wide = [0.12, 0.13, 0.15, 0.085][k] * rr, x1 = rr * 0.945;
  for (let i = 0; i < n; i++) b.at([0, 0, 0], () => {
    for (const s of fork ? [-1, 1] : [0]) { const o = s * fork * rr * 0.55, q = s * wide * (k === 2 ? 0.75 : 0.9); b.extrude(face, [[q - wide * 0.55, rr * 0.13], [q + wide * 0.55, rr * 0.13], [o + wide * 0.42, x1], [o - wide * 0.42, x1]], 0.026, [0, 0, h * 0.52], { bevel: 0.008, rot: [7, 0, 0] }); }
  }, [0, 0, (i * 360) / n]);
  b.lathe(face, [[rr * 0.26, h * 0.5], [rr * 0.24, h * 0.66], [rr * 0.15, h * 0.7], [rr * 0.13, h * 0.66], [0, h * 0.68]], [0, 0, 0], { rot: [90, 0, 0], seg: 20, sharp: 40 });
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.31; b.cyl(m.cavity, 0.0095, 0.012, [Math.cos(a) * rr * 0.195, Math.sin(a) * rr * 0.195, h * 0.66], { rot: [90, 0, 0], seg: 6 }); }
}
/** `flush`: how far out the disc has to stay so that a body without wheel wells does not cover it. */
const steelWheel = (b: Build, m: Mats, r: number, w: number, lod: 0 | 1, flush = 0): void => {
  const seg = lod ? 14 : 28, rr = r * 0.62, h = w / 2, q = (v: number): number => Math.max(flush, v);
  b.lathe(m.tyre, lod ? [[rr, -h], [r, -h], [r, h], [rr, h]] : [[rr, -h * 0.86], [r * 0.9, -h], [r * 0.98, -h * 0.8], [r, -h * 0.5], [r, h * 0.5], [r * 0.98, h * 0.8], [r * 0.9, h], [rr, h * 0.86]], [0, 0, 0], { rot: [90, 0, 0], seg, sharp: 50 });
  b.lathe(m.rim, [[rr, h * 0.8], [rr * 0.94, h * 0.86], [rr * 0.86, q(h * 0.2)], [rr * 0.45, q(h * 0.1)], [rr * 0.4, q(h * 0.62) + flush * 0.3], [rr * 0.2, q(h * 0.7) + flush * 0.3], [0, q(h * 0.7) + flush * 0.3]], [0, 0, 0], { rot: [90, 0, 0], seg, sharp: 30 });
  if (!lod) for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.cyl(m.chrome, 0.014, 0.03, [Math.cos(a) * rr * 0.56, Math.sin(a) * rr * 0.56, q(h * 0.16)], { rot: [90, 0, 0], seg: 6 }); b.cyl(m.cavity, 0.034, 0.01, [Math.cos(a + 0.39) * rr * 0.72, Math.sin(a + 0.39) * rr * 0.72, q(h * 0.17)], { rot: [90, 0, 0], seg: 8 }); }
};

function plate(b: Build, key: number, pos: P3, rot: P3): void {
  const letters = 'ABCDEFGHJKLMNPRSTVYZ', q = (n: number): string => letters[(key * n * 7 + n * 13) % 20];
  b.plane(b.art(`plate${key % 6}`, 260, 58, (g, w, h) => {
    g.fillStyle = '#e8e8e2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#222'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6); g.fillStyle = '#1f4fa0'; g.fillRect(5, 5, 22, h - 10);
    g.fillStyle = '#17181a'; g.font = '700 38px "Arial Narrow", Arial, sans-serif'; g.fillText(`${10 + (key % 6) * 13} ${q(1)}${q(2)}${q(3)} ${100 + (key % 6) * 137}`, w / 2 + 11, h / 2 + 2, w - 44);
  }), 0.52, 0.115, pos, rot);
}

/** Rectangular lamp of buses and trucks: `n` reflectors side by side behind fluted glass. */
const lampArt = (b: Build, n: number, on: boolean): Surf => b.art(`lamp${n}${on ? 'on' : ''}`, 128 * n, 112, (g, w, h) => {
  g.fillStyle = '#1b1d20'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const x = 128 * (i + 0.5), y = h / 2, v = g.createRadialGradient(x, y, 4, x, y, 50);
    for (const [k, c] of (on ? [[0, '#ffffff'], [0.45, '#fff6e2'], [1, '#d8c7a0']] : [[0, '#f2f4f5'], [0.16, '#8d959c'], [0.3, '#e3e7ea'], [0.62, '#9aa2a9'], [0.8, '#d5dade'], [1, '#6d747b']]) as [number, string][]) v.addColorStop(k, c);
    g.fillStyle = v; g.beginPath(); g.roundRect(x - 56, y - 48, 112, 96, 14); g.fill();
    if (!on) { g.fillStyle = 'rgba(30,36,42,0.35)'; g.fillRect(x - 56, y + 6, 112, 4); g.strokeStyle = 'rgba(40,46,52,0.8)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 12, 0, 7); g.stroke(); }
    g.strokeStyle = on ? 'rgba(160,130,80,0.25)' : 'rgba(50,56,62,0.28)'; g.lineWidth = 1.5; for (let q = -48; q <= 48; q += 8) { g.beginPath(); g.moveTo(x + q, y - 47); g.lineTo(x + q, y + 47); g.stroke(); }
  }
}, on ? 'glow' : 'lens');

interface CarLook { spec: CarSpec; windows: { lo: P2[]; hi: P2[] }[]; doors: P2[][]; shield: { y: [number, number]; z: [number, number] }; rear: { y: [number, number]; z: [number, number] }; hood: number; light: [number, number]; tail: { y: [number, number]; z: [number, number] }; bumperY: number; van?: boolean; seatX: number; /** Lamp outlines: along the corner view, height within `light` or `tail.y`; middles of the projectors; grille style. */ lampF: P2[]; lens: number[]; lampT: P2[]; grille: number }
const CARS: Record<string, CarLook> = {
  hatch: {
    spec: { L: 4.06, W: 1.77, H: 1.46, xf: 0.82, xr: 3.38, R: 0.318, tyre: 0.21, nose: 0.2, tail: 0.09, belt: 0.98, gw: [0.79, 0.565], gy: [0.96, 1.4],
      body: [[0.09, 0.2], [0.0, 0.36], [0.0, 0.56], [0.1, 0.72], [0.52, 0.87], [1.02, 0.965], [2.3, 0.99], [3.55, 1.03], [3.92, 1.03], [4.04, 0.8], [4.06, 0.45], [3.96, 0.24]],
      green: [[0.86, 0.9], [1.62, 1.385], [2.05, 1.465], [2.8, 1.455], [3.55, 1.385], [3.74, 1.33], [3.98, 0.93], [3.9, 0.7], [1.0, 0.7]] },
    windows: [{ lo: [[1.24, 1.015], [2.24, 1.03]], hi: [[1.74, 1.345], [2.24, 1.375]] }, { lo: [[2.33, 1.03], [3.12, 1.055]], hi: [[2.33, 1.377], [3.0, 1.355]] }, { lo: [[3.2, 1.075], [3.46, 1.12]], hi: [[3.1, 1.345], [3.38, 1.31]] }],
    doors: [[[1.18, 0.98], [1.2, 0.5], [1.3, 0.3], [2.28, 0.3], [2.28, 1.0]], [[2.28, 0.3], [2.95, 0.3], [3.02, 0.5], [3.16, 0.72], [3.18, 1.02]]],
    shield: { y: [0.985, 1.375], z: [0.7, 0.52] }, rear: { y: [1.04, 1.33], z: [0.6, 0.5] }, hood: 0.96, light: [0.575, 0.745], tail: { y: [0.72, 0.95], z: [0.52, 0.86] }, bumperY: 0.4, seatX: 2.0, grille: 1,
    lampF: [[0.45, 0.2], [0.78, 0], [0.98, 0.14], [1.16, 0.9], [1.08, 1], [0.52, 0.76]], lens: [0.62, 0.79], lampT: [[0.56, 0.12], [0.88, 0], [1.04, 0.1], [1.16, 0.75], [1.12, 1], [0.6, 0.92]],
  },
  sedan: {
    spec: { L: 4.68, W: 1.83, H: 1.44, xf: 0.9, xr: 3.74, R: 0.33, tyre: 0.225, nose: 0.22, tail: 0.13, belt: 0.98, gw: [0.81, 0.565], gy: [0.96, 1.38],
      body: [[0.1, 0.19], [0.0, 0.34], [0.0, 0.54], [0.12, 0.69], [0.6, 0.83], [1.28, 0.945], [2.6, 0.98], [3.7, 1.02], [4.5, 1.06], [4.66, 0.98], [4.68, 0.5], [4.56, 0.24]],
      green: [[1.1, 0.88], [1.98, 1.355], [2.45, 1.445], [3.0, 1.435], [3.5, 1.34], [4.24, 1.0], [4.0, 0.7], [1.2, 0.7]] },
    windows: [{ lo: [[1.5, 0.995], [2.56, 1.01]], hi: [[2.08, 1.325], [2.56, 1.36]] }, { lo: [[2.65, 1.01], [3.42, 1.035]], hi: [[2.65, 1.36], [3.25, 1.31]] }, { lo: [[3.5, 1.05], [3.8, 1.075]], hi: [[3.34, 1.29], [3.52, 1.23]] }],
    doors: [[[1.44, 0.96], [1.44, 0.5], [1.52, 0.29], [2.6, 0.29], [2.6, 0.98]], [[2.6, 0.29], [3.28, 0.29], [3.36, 0.5], [3.5, 0.72], [3.52, 1.01]]],
    shield: { y: [0.965, 1.35], z: [0.71, 0.52] }, rear: { y: [1.115, 1.315], z: [0.61, 0.5] }, hood: 1.2, light: [0.555, 0.7], tail: { y: [0.76, 0.93], z: [0.45, 0.88] }, bumperY: 0.4, seatX: 2.35, grille: 0,
    lampF: [[0.46, 0.24], [0.84, 0], [1.04, 0.24], [1.22, 1], [0.56, 0.74]], lens: [0.64, 0.8], lampT: [[0.44, 0.16], [0.88, 0], [1.02, 0.12], [1.24, 0.9], [1.16, 1], [0.46, 0.9]],
  },
  suv: {
    spec: { L: 4.52, W: 1.87, H: 1.67, xf: 0.9, xr: 3.58, R: 0.365, tyre: 0.24, nose: 0.17, tail: 0.08, belt: 1.12, gw: [0.835, 0.63], gy: [1.1, 1.6],
      body: [[0.1, 0.27], [0.0, 0.42], [0.0, 0.72], [0.09, 0.9], [0.5, 1.0], [1.12, 1.09], [2.4, 1.12], [3.8, 1.16], [4.36, 1.16], [4.5, 0.95], [4.52, 0.5], [4.42, 0.32]],
      green: [[1.0, 1.02], [1.72, 1.57], [2.15, 1.675], [3.1, 1.67], [4.0, 1.6], [4.18, 1.54], [4.46, 1.08], [4.3, 0.8], [1.1, 0.8]] },
    windows: [{ lo: [[1.4, 1.15], [2.42, 1.165]], hi: [[1.86, 1.54], [2.42, 1.585]] }, { lo: [[2.52, 1.165], [3.36, 1.185]], hi: [[2.52, 1.585], [3.28, 1.565]] }, { lo: [[3.45, 1.195], [4.02, 1.23]], hi: [[3.37, 1.56], [3.86, 1.52]] }],
    doors: [[[1.34, 1.1], [1.34, 0.6], [1.42, 0.4], [2.47, 0.4], [2.47, 1.13]], [[2.47, 0.4], [3.12, 0.4], [3.22, 0.62], [3.38, 0.86], [3.4, 1.15]]],
    shield: { y: [1.12, 1.56], z: [0.74, 0.58] }, rear: { y: [1.2, 1.53], z: [0.68, 0.57] }, hood: 1.05, light: [0.755, 0.905], tail: { y: [0.8, 1.06], z: [0.62, 0.92] }, bumperY: 0.55, seatX: 2.2, grille: 1,
    lampF: [[0.45, 0.08], [0.9, 0], [1.08, 0.2], [1.12, 0.95], [0.48, 0.88]], lens: [0.6, 0.78], lampT: [[0.64, 0.05], [0.94, 0], [1.1, 0.1], [1.16, 0.9], [1.1, 1], [0.68, 0.95]],
  },
  coupe: {
    spec: { L: 4.42, W: 1.85, H: 1.31, xf: 0.88, xr: 3.5, R: 0.335, tyre: 0.25, nose: 0.24, tail: 0.1, belt: 0.9, gw: [0.79, 0.52], gy: [0.88, 1.25],
      body: [[0.12, 0.16], [0.0, 0.3], [0.0, 0.46], [0.14, 0.61], [0.65, 0.76], [1.42, 0.88], [2.6, 0.9], [3.5, 0.96], [4.2, 0.98], [4.4, 0.9], [4.42, 0.45], [4.28, 0.21]],
      green: [[1.22, 0.82], [2.02, 1.23], [2.45, 1.315], [2.9, 1.3], [3.4, 1.2], [4.16, 0.92], [3.9, 0.6], [1.4, 0.6]] },
    windows: [{ lo: [[1.66, 0.925], [2.86, 0.945]], hi: [[2.18, 1.205], [2.86, 1.225]] }, { lo: [[2.95, 0.955], [3.5, 1.0]], hi: [[2.95, 1.215], [3.2, 1.17]] }],
    doors: [[[1.6, 0.89], [1.6, 0.45], [1.7, 0.26], [2.88, 0.26], [2.92, 0.92]]],
    shield: { y: [0.895, 1.225], z: [0.69, 0.48] }, rear: { y: [1.0, 1.2], z: [0.62, 0.46] }, hood: 1.34, light: [0.475, 0.605], tail: { y: [0.7, 0.835], z: [0.35, 0.86] }, bumperY: 0.36, seatX: 2.5, grille: 1,
    lampF: [[0.52, 0.34], [0.84, 0], [1.02, 0.2], [1.3, 1], [0.62, 0.74]], lens: [0.7, 0.85], lampT: [[0.34, 0.2], [0.86, 0], [1.0, 0.1], [1.26, 0.85], [1.18, 1], [0.36, 0.86]],
  },
  van: {
    spec: { L: 5.15, W: 1.95, H: 1.98, xf: 0.93, xr: 4.02, R: 0.335, tyre: 0.22, nose: 0.16, tail: 0.03, belt: 1.12, gw: [0.93, 0.79], gy: [1.1, 1.92], curve: 0.5,
      body: [[0.1, 0.24], [0.0, 0.4], [0.0, 0.74], [0.1, 0.92], [0.5, 1.05], [0.95, 1.14], [2.4, 1.18], [5.08, 1.2], [5.15, 0.8], [5.14, 0.4], [5.06, 0.28]],
      green: [[0.72, 1.0], [1.58, 1.79], [1.82, 1.915], [2.1, 1.965], [2.6, 1.98], [3.4, 1.985], [4.3, 1.982], [4.88, 1.965], [5.05, 1.87], [5.13, 1.0], [4.9, 0.8], [0.9, 0.8]] },
    windows: [{ lo: [[1.26, 1.2], [2.12, 1.21]], hi: [[1.76, 1.68], [2.12, 1.73]] }],
    doors: [[[1.2, 1.14], [1.24, 0.6], [1.34, 0.36], [2.2, 0.36], [2.2, 1.82]], [[2.26, 0.4], [3.42, 0.4], [3.42, 1.8], [2.26, 1.8]]],
    shield: { y: [1.17, 1.8], z: [0.8, 0.7] }, rear: { y: [1.26, 1.72], z: [0.72, 0.66] }, hood: 0.88, light: [0.7, 0.93], tail: { y: [0.72, 1.12], z: [0.82, 0.96] }, bumperY: 0.5, van: true, seatX: 1.9, grille: 0,
    lampF: [[0.52, 0.06], [0.9, 0], [1.06, 0.14], [1.22, 1], [0.6, 0.84]], lens: [0.71, 0.88], lampT: [[0.84, 0.02], [0.97, 0], [1.08, 0.05], [1.1, 0.95], [1.0, 1], [0.86, 0.97]],
  },
};

const skins = new Map<string, ReturnType<CarBody['parts']>>();
const lampOutline = (p: P2[], [y0, y1]: [number, number]): P2[] => p.map((q) => [q[0], y0 + (y1 - y0) * q[1]]);
type Box = [number, number, number, number];
const boxOf = (p: P2[], m: number): Box => [Math.min(...p.map((q) => q[0])) - m, Math.min(...p.map((q) => q[1])) - m, Math.max(...p.map((q) => q[0])) + m, Math.max(...p.map((q) => q[1])) + m];
/** Outlines that both the cuts and the drawings on them need. */
function carShapes(c: CarLook) {
  const quad = (z: [number, number], y: [number, number]): P2[] => [[-z[0], y[0]], [z[0], y[0]], [z[1], y[1]], [-z[1], y[1]]], head = lampOutline(c.lampF, c.light), tail = lampOutline(c.lampT, c.tail.y), y0 = c.spec.body[0][1], g0 = c.light[0] - 0.045, g1 = c.light[1] - 0.05, b1 = c.bumperY - 0.035;
  const windows = c.windows.map((w): P2[] => [...w.lo, ...[...w.hi].reverse()]), screen = quad(c.shield.z, c.shield.y), back = quad(c.rear.z, c.rear.y), grille: P2[] = [[-0.4, g0], [0.4, g0], [0.43, g1], [-0.43, g1]], intake: P2[] = [[-0.55, y0 + 0.045], [0.55, y0 + 0.045], [0.47, b1], [-0.47, b1]], pocket: P2[] = [[0.62, y0 + 0.05], [0.94, y0 + 0.085], [0.98, b1 + 0.045], [0.65, b1 + 0.01]];
  return { head, tail, windows, screen, back, grille, intake, pocket, box: { head: boxOf(head, 0.012), tail: boxOf(tail, 0.012), cabin: boxOf(windows.flat(), 0.01), screen: boxOf(screen, 0.004), back: boxOf(back, 0.004), grille: boxOf(grille, 0.004), intake: boxOf(intake, 0.004), pocket: boxOf(pocket, 0.004) } };
}
/** Everything that is cut into the sheet metal of a car, small features only close up. */
function carCuts(kind: string, c: CarLook, body: CarBody, lod: 0 | 1): Cut[] {
  const s = c.spec, aR = s.R * ARCH, y0 = s.body[0][1], y1 = s.body[s.body.length - 1][1], [l0, l1] = c.light, [t0] = c.tail.y, cuts: Cut[] = [], q = carShapes(c), near = !lod;
  const add = (view: Cut['view'], to: string, poly: P2[], uv?: Box): void => void cuts.push({ view, to, poly, ...(uv ? { uv } : {}) }), line = (view: Cut['view'], p: P2[], w = 0.007, to = 'cavity'): void => void cuts.push(...strokes(view, p, w, to)), round = (p: P2[], r: number): P2[] => (near ? soft(p, r) : p);
  const clad = kind === 'suv' || kind === 'van' ? 0.055 : 0;
  add('side', '', [[-1, -1], [s.L + 1, -1], [s.L + 1, y1], [-1, y0]]); add('front', '', [[-2, -1], [2, -1], [2, y0], [-2, y0]]); add('rear', '', [[-2, -1], [2, -1], [2, y1], [-2, y1]]);
  for (const x of [s.xf, s.xr]) add('side', '', arcPts(x, s.R, aR, 0, 360, lod ? 16 : 40).slice(1)); if (clad) for (const x of [s.xf, s.xr]) add('side', 'black', arcPts(x, s.R, aR + clad, 0, 360, lod ? 16 : 40).slice(1));
  add('side', 'black', [[s.xf, -1], [s.xr, -1], [s.xr, y1 + (clad ? 0.13 : 0.05)], [s.xf, y0 + (clad ? 0.15 : 0.07)]]);
  // glass, one gloss black frame around all side windows
  for (const g of q.windows) add('side', 'cabin', round(g, 0.03), q.box.cabin); add('side', 'seal', inflate(round(hull(q.windows.flat()), 0.06), 0.02));
  add('front', 'screen', round(q.screen, 0.06), q.box.screen); add('front', 'seal', inflate(round(q.screen, 0.06), 0.014)); add('rear', 'back', round(q.back, 0.07), q.box.back); add('rear', 'seal', inflate(round(q.back, 0.07), 0.014));
  // lamps run around the corners
  add('noseCorner', 'head', round(q.head, 0.04), q.box.head); add('tailCorner', 'tail', round(q.tail, 0.05), q.box.tail);
  if (near) { add('noseCorner', 'cavity', inflate(round(q.head, 0.04), 0.004)); add('tailCorner', 'cavity', inflate(round(q.tail, 0.05), 0.004)); }
  add('front', 'grille', round(q.grille, 0.05), q.box.grille); if (near) { add('front', 'chrome', inflate(round(q.grille, 0.05), 0.011)); add('noseCorner', 'pocket', round(q.pocket, 0.05), q.box.pocket); }
  add('front', 'intake', round(q.intake, 0.05), q.box.intake); add('tailCorner', 'black', [[-0.1, y1 - 0.2], [1.2, y1 - 0.2], [1.12, y1 + 0.06], [0.8, y1 + 0.13], [-0.1, y1 + 0.13]]);
  if (lod) return cuts;
  // shut lines
  for (const d of c.doors) line('side', bend(d, 0.09)); const k0 = s.xf - aR, k1 = s.xr + aR; line('side', [[0.1, l0 - 0.03], [k0 + 0.035, l0 - 0.045]], 0.006); line('side', [[k1 - 0.03, t0 - 0.05], [s.L, t0 - 0.03]], 0.006);
  const x0 = body.front(0, l1 + 0.03)[0]; line('top', bend([[x0, -0.05], [x0 + 0.004, 0.36], [x0 + 0.05, 0.6], [x0 + 0.3, s.W / 2 - 0.215], [c.hood, s.W / 2 - 0.165]], 0.2), 0.008);
  const p0 = t0 + 0.02, zg = Math.min(0.68, c.tail.z[0] + 0.12); if (c.van) { line('rear', [[0, 0.5], [0, 1.85]]); line('rear', [[zg, 0.5], [zg, 1.85]]); } else line('rear', bend([[-1, p0 - 0.13], [zg - 0.02, p0 - 0.13], [zg, t0]], 0.06)); add('rear', 'seal', soft([[-0.3, p0 - 0.075], [0.3, p0 - 0.075], [0.28, p0 + 0.075], [-0.28, p0 + 0.075]], 0.04));
  return cuts;
}
export function car(b: Build, kind: string, color: string, seed: number, lit: boolean): void {
  const c = CARS[kind] ?? CARS.hatch, s = c.spec, m = COMMON(b), P = paint(b, color), body = new CarBody(s), hw = s.W / 2, aR = s.R * ARCH;
  const q = b.dry ? null : carShapes(c), size = (x: Box, w: number): P2 => [w, Math.round((w * (x[3] - x[1])) / (x[2] - x[0]))], tall = (x: Box, w: number, k: number): P2 => [w, Math.round((w * k * (x[3] - x[1])) / (x[2] - x[0]))];
  const to: Record<string, Surf> = { ...m, paint: P, ...(q ? {
    head: b.art(`head-${kind}-${lit}`, ...tall(q.box.head, 420, 1.3), headArt(q.box.head, q.head, c.lens, lit), lit ? 'glow' : 'lens'), tail: b.art(`tail-${kind}-${lit}`, ...tall(q.box.tail, 320, 1), tailArt(q.box.tail, q.tail, lit), lit ? 'glow' : 'lens'),
    cabin: b.art(`cabin-${kind}`, ...size(q.box.cabin, 620), cabinArt(q.box.cabin, q.windows, [c.seatX, c.seatX + 0.95], s.belt), 'lens'), screen: b.art(`screen-${kind}`, ...tall(q.box.screen, 520, 1.6), screenArt(q.box.screen, s.belt, false), 'lens'), back: b.art(`back-${kind}`, ...tall(q.box.back, 440, 1.3), screenArt(q.box.back, s.belt, true), 'lens'),
    grille: b.art(`grille-${kind}`, ...size(q.box.grille, 520), grilleArt(c.grille, true), 'gloss'), intake: b.art('intake', 520, 70, grilleArt(1, false), 'gloss'), pocket: b.art('pocket', 150, 90, pocketArt, 'gloss') } : {}) };
  b.at([0, 0, -s.L / 2], () => {
    const skin = (lod: 0 | 1 | 2): void => { if (b.dry) return; const k = `${kind}${lod}`; let parts = skins.get(k); if (!parts) skins.set(k, (parts = body.parts([1, 2.1, 7][lod], carCuts(kind, c, body, lod ? 1 : 0)))); for (const [name, g] of parts) b.mesh(to[name], g.P, g.N, g.I, g.UV); };
    const detail = (lod: 0 | 1): void => {
      skin(lod);
      for (const sg of [1, -1]) {
        if (!lod) b.shadow(false, () => {
          for (let i = 0; i < (c.van ? 2 : c.doors.length); i++) { // door handles
            const x = c.doors[i][c.doors[i].length - 1][0] - 0.17, y = s.belt - 0.075, p = body.side(c.van && i === 1 ? 2.42 : x, y, sg);
            b.box(P, [0.18, 0.024, 0.022], [p[0], y, p[2] + sg * 0.02], { bevel: 0.009 }); b.box(m.cavity, [0.1, 0.04, 0.006], [p[0], y - 0.004, p[2] + sg * 0.0005], { bevel: 0.002 });
          }
        });
        // mirror on a foot at the corner of the front window
        const mx = c.windows[0].lo[0][0] + 0.13, my = c.windows[0].lo[0][1] + 0.05, mp = body.side(mx, my, sg), mz = mp[2] + sg * 0.135;
        b.at([mx - 0.01, my + 0.04, mz], () => {
          b.extrude(P, soft([[-0.11, -0.056], [0.095, -0.062], [0.105, 0.05], [-0.095, 0.062]], 0.05, 3), 0.1, [0, 0, 0], { bevel: lod ? 0 : 0.02, smooth: 50, rot: [0, 90, 0] });
          if (!lod) { b.box(m.black, [0.003, 0.068, 0.15], [0.051, 0, 0], { bevel: 0.001 }); b.box(m.glass, [0.003, 0.06, 0.14], [0.0522, 0, 0], { bevel: 0.001 }); }
        }, [0, sg * -8, 0]);
        if (!lod) b.box(m.black, [0.05, 0.02, 0.13], [mx - 0.01, my - 0.012, mz - sg * 0.085], { bevel: 0.007, rot: [sg * 10, 0, 0] });
        // wheels; the arch turns inwards, then the liner starts, else sun shines through the gap
        for (const xw of [s.xf, s.xr]) {
          const q = arcPts(xw, s.R, aR, -12, 192, lod ? 14 : 34), edge = q.map(([x, y]) => Math.abs(body.side(x, y, sg)[2])), ring = (S: Surf, z0: (i: number) => number, z1: (i: number) => number): void => b.grid(S, q.length - 1, 1, (u, v) => { const i = Math.round(u * (q.length - 1)); return [q[i][0], q[i][1], sg * (v ? z1(i) : z0(i))]; }, { double: true });
          if (!lod) ring(kind === 'suv' || kind === 'van' ? m.black : P, (i) => edge[i] + 0.0015, (i) => edge[i] - 0.022); ring(m.cavity, (i) => edge[i] - (lod ? 0.002 : 0.02), () => hw - 0.37);
          b.extrude(m.cavity, [...arcPts(xw, s.R, aR, 0, 180, 12), [xw - aR, s.body[0][1]], [xw + aR, s.body[0][1]]], 0.02, [0, 0, sg * (hw - 0.37)]);
          b.at([xw, s.R, sg * (hw - s.tyre / 2 - 0.03)], () => (c.van && seed % 2 ? steelWheel(b, m, s.R, s.tyre, lod) : wheel(b, m, s.R, s.tyre, seed, lod)), sg > 0 ? [0, 0, 0] : [0, 180, 0]);
        }
      }
      if (lod) return;
      b.shadow(false, () => {
        const t0 = c.tail.y[0] + 0.02, pf = body.front(0, c.bumperY + 0.05), pr = body.rear(0, t0), lean = (n: P3): number => (Math.asin(n[1]) * 180) / Math.PI; plate(b, seed, [pf[0] - 0.008, c.bumperY + 0.05, 0], [lean(body.normal(...pf)) * -0.5, -90, 0]); plate(b, seed, [pr[0] + 0.006, t0, 0], [lean(body.normal(...pr)) * -0.5, 90, 0]);
        const ws = (z: number, h: number): P3 => { const p = body.front(z, c.shield.y[0] + h), n = body.normal(...p); return [p[0] + n[0] * 0.012, p[1] + n[1] * 0.012, p[2]]; }; for (const z of [-0.52, 0.06]) { b.tube(m.black, [ws(z, 0.0), ws(z + 0.24, 0.028), ws(z + 0.5, 0.05)], 0.0055, { seg: 5 }); b.tube(m.black, [ws(z, -0.02), ws(z, 0.0)], 0.011, { seg: 6 }); }
        if (!c.van) { const a = body.top(s.xr - 0.35, 0); b.cushion(P, [0.13, 0.04, 0.045], [a[0], a[1] + 0.01, 0], { n: 3, round: 0.45, puff: 0.1 }); }
        { const ey = s.body[s.body.length - 1][1] + 0.025, ex = body.rear(-0.5, ey)[0]; b.lathe(m.chrome, [[0.024, 0.07], [0.028, 0.076], [0.028, -0.05]], [ex - 0.055, ey, -0.5], { rot: [0, 0, -90], seg: 16, sharp: 40 }); b.cyl(m.cavity, 0.024, 0.01, [ex - 0.01, ey, -0.5], { rot: [0, 0, 90], seg: 14 }); }
        // roof rails
        if (kind === 'suv') for (const z of [-0.52, 0.52]) { const a = body.top(2.1, z), e = body.top(3.7, z); b.tube(m.black, rounded([[a[0], a[1], z], [a[0] + 0.08, a[1] + 0.055, z], [e[0] - 0.08, e[1] + 0.055, z], [e[0], e[1], z]], 0.05), 0.013, { seg: 6 }); }
      });
    };
    b.lod(0, 24, () => detail(0));
    b.lod(24, 60, () => detail(1));
    // A car park in the distance: the same outline and windows with a tenth of the triangles.
    b.lod(60, 1e9, () => {
      skin(2);
      for (const sg of [1, -1]) for (const xw of [s.xf, s.xr]) {
        b.extrude(m.cavity, [...arcPts(xw, s.R, aR, 0, 180, 5), [xw - aR, s.body[0][1]], [xw + aR, s.body[0][1]]], 0.02, [0, 0, sg * (hw - 0.37)]);
        b.cyl(m.tyre, s.R, s.tyre, [xw, s.R, sg * (hw - s.tyre / 2 - 0.03)], { rot: [90, 0, 0], seg: 10 });
        b.cyl(m.rim, s.R * 0.66, 0.01, [xw, s.R, sg * (hw - 0.027)], { rot: [90, 0, 0], seg: 10 });
      }
    });
    // Pan that closes the shell from below, following the outline and the wheel houses: without it the sun shines in through the
    // bonnet and out again next to the wheels.
    if (!b.dry) {
      const y0 = s.body[0][1], y1 = s.body[s.body.length - 1][1], py = (x: number): number => y0 + ((y1 - y0) * x) / s.L + 0.014, xs = [body.front(0, y0 + 0.03)[0] + 0.004, body.rear(0, y1 + 0.03)[0] - 0.004], at: P2[] = [];
      for (let i = 0; i <= 22; i++) { const x = xs[0] + (xs[1] - xs[0]) * (0.5 - 0.5 * Math.cos((Math.PI * i) / 22)); if (Math.min(Math.abs(x - s.xf), Math.abs(x - s.xr)) > aR + 0.02) at.push([x, Math.abs(body.side(x, py(x) + 0.012)[2]) - 0.004]); }
      for (const x of [s.xf, s.xr]) for (const g of [-1, 1]) { const q = x + g * aR, z = Math.abs(body.side(q, py(q) + 0.012)[2]) - 0.004; at.push([q + g * 0.002, z], [q, hw - 0.37]); }
      at.sort((p, q) => p[0] - q[0]); for (let i = 0; i + 1 < at.length; i++) { const [a, za] = at[i], [e, ze] = at[i + 1]; if (e - a > 1e-4) b.quad(m.cavity, [a, py(a), -za], [e, py(e), -ze], [e, py(e), ze], [a, py(a), za]); }
    }
    const fy = Math.min(...s.body.map((q) => q[1])) + 0.03;
    b.box(m.cavity, [s.L - s.xf - 0.5, s.belt - fy - 0.26, s.W - 2 * s.tyre - 0.5], [(s.L + s.xf - 0.3) / 2, (s.belt + fy) / 2 - 0.13, 0]); // engine, seats and boot: no sunlight through the wheel arches
    b.cbox('metal', [s.L, s.belt - 0.2, s.W], [s.L / 2, (s.belt - 0.2) / 2 + 0.2, 0]);
    const gx = s.green.map((p) => p[0]), a = Math.min(...gx) + (s.gy[1] - s.gy[0]), e = Math.max(...gx) - (c.van ? 0.05 : 0.4);
    b.cbox('metal', [e - a, s.H - s.belt, s.W - 0.34], [(a + e) / 2, (s.H + s.belt) / 2, 0]);
  }, [0, -90, 0]);
}

/** Rounded rectangle section, counter-clockwise. */
const rrect = (w: number, h: number, r: number, n = 4, y0 = 0): P2[] => [...arcPts(w / 2 - r, y0 + r, r, -90, 0, n), ...arcPts(w / 2 - r, y0 + h - r, r, 0, 90, n), ...arcPts(-w / 2 + r, y0 + h - r, r, 90, 180, n), ...arcPts(-w / 2 + r, y0 + r, r, 180, 270, n)];

function bus(b: Build, color: string, seed: number, lit: boolean): void {
  const m = COMMON(b), P = paint(b, color), W = 2.55, H = 2.75, L = 11.9, y0 = 0.34, zf = -L / 2, base = b.pal('#d9dad6', 0.4), saloon: P3 = [L - 0.2, 2.2, W - 0.1], glazed = { frame: '#0c0d0e', lit, tint: '#8f9a98', f0: 0.07, wobble: 0.12 };
  const gy0 = 1.18, gy1 = 2.46, doorZ = [zf + 0.75, zf + 6.0], doorW = 1.3, ax = [zf + 2.75, zf + 8.6];
  const lodPart = (lod: 0 | 1): void => {
    const n = lod ? 2 : 5, win = new Windows(b), pane = (w: number, h: number, sg: number, x: number, y: number, z: number, panes: [number, number]): void => win.add(w, h, [x, y, z], sg * 90, { ...glazed, kind: 'cabin', panes, room: { size: saloon, at: [saloon[0] / 2 - sg * z, y - 0.4] } });
    b.extrude(base, rrect(W, H, 0.16, n, y0), L, [0, 0, 0], { bevel: 0.07, smooth: 50 });
    b.shadow(false, () => {
      for (const sg of [1, -1]) {
        const x = sg * (W / 2 + 0.004), ry: P3 = [0, sg * 90, 0];
        b.plane(P, L - 0.2, 0.52, [x, 0.68, 0], ry); // lower livery band
        b.plane(m.seal, L - 0.5, gy1 - gy0 + 0.1, [x + sg * 0.002, (gy0 + gy1) / 2, 0.05], ry); pane(L - 0.6, gy1 - gy0, sg, x + sg * 0.005, (gy0 + gy1) / 2, 0.05, [7, 1]);
        if (!lod) for (let i = 1; i < 7; i += 2) b.plane(m.black, (L - 0.7) / 7 - 0.1, 0.03, [x + sg * 0.007, gy1 - 0.34, zf + 0.4 + ((L - 0.7) / 7) * (i + 0.5)], ry);
        if (!lod) for (let i = 1; i < 10; i++) b.plane(m.cavity, 0.008, 0.78, [x + sg * 0.002, 0.8, zf + i * 1.19], ry);
        if (sg > 0) for (const z of doorZ) { // kerb side doors
          b.plane(m.black, doorW + 0.12, 2.12, [x + 0.006, 1.42, z + doorW / 2], ry);
          pane(doorW - 0.06, 1.88, sg, x + 0.01, 1.46, z + doorW / 2, [2, 1]);
          if (!lod) for (const k of [0.42, 0.58]) b.box(b.pal('#d8a21c', 0.4), [0.03, 1.1, 0.03], [x + 0.03, 1.3, z + doorW * k], { bevel: 0.012 });
        } else if (!lod) b.plane(b.art(`busad${seed % 3}`, 620, 130, (g, w, h) => {
          const c = [['#0f5d63', '#f3d9a4', 'NORDVIK COFFEE', 'roasted at sea level'], ['#d8432b', '#fff4e2', 'pelto', 'the slow lunch'], ['#20304f', '#9fd0ff', 'HALDEN RADIO', '96.4 all night']][seed % 3];
          g.fillStyle = c[0]; g.fillRect(0, 0, w, h); g.fillStyle = c[1]; g.globalAlpha = 0.16; g.beginPath(); g.arc(w * 0.88, h * 0.5, h * 0.9, 0, 7); g.fill(); g.globalAlpha = 1; g.textAlign = 'left'; g.font = '800 58px Georgia, serif'; g.fillText(c[2], 28, h * 0.42); g.font = '400 26px Arial, sans-serif'; g.fillText(c[3], 30, h * 0.78);
        }), 3.7, 0.52, [x - 0.004, 0.82, zf + 6.1], ry);
        for (const z of ax) { b.extrude(m.cavity, arcPts(0, 0, 0.57, -13, 193, lod ? 8 : 16), 0.012, [x + sg * 0.001, 0.48, z], { rot: [0, 90, 0] }); b.tube(m.black, arcPts(0, 0, 0.565, -13, 193, lod ? 8 : 16).map(([u, v]): P3 => [x + sg * 0.012, 0.48 + v, z + u]), 0.028, { seg: lod ? 4 : 6 }); }
      }
      // front: one curved pane, destination display above it
      b.plane(m.seal, W - 0.22, 1.92, [0, 2.0, zf - 0.006], [0, 180, 0]); win.add(W - 0.3, 1.5, [0, 1.78, zf - 0.01], 180, { ...glazed, tint: '#c4ccca', kind: 'cockpit', room: { size: [W - 0.1, 2.2, L - 0.3], at: [(W - 0.1) / 2, 1.38] } });
      b.plane(b.art(`busdest${seed % 4}`, 420, 64, (g, w, h) => { g.fillStyle = '#050505'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffb52e'; g.font = '700 46px "Courier New", monospace'; g.fillText(`${[14, 27, 3, 61][seed % 4]} ${['HARBOUR', 'NORTH PARK', 'OLD TOWN', 'STADIUM'][seed % 4]}`, w / 2, h / 2 + 3); }, 'glow'), 1.7, 0.26, [0, 2.68, zf - 0.012], [0, 180, 0]);
      b.plane(P, W - 0.3, 0.5, [0, 0.68, zf - 0.008], [0, 180, 0]);
      for (const sg of [1, -1]) { b.box(m.black, [0.46, 0.2, 0.03], [sg * 0.92, 0.72, zf - 0.012], { bevel: 0.01 }); b.plane(lampArt(b, 1, lit), 0.18, 0.15, [sg * 1.02, 0.72, zf - 0.0285], [0, 180, 0]); b.plane(lampArt(b, 1, false), 0.18, 0.15, [sg * 0.82, 0.72, zf - 0.0285], [0, 180, 0]); b.box(m.red, [0.13, 0.42, 0.03], [sg * 1.08, 1.0, -zf + 0.008], { bevel: 0.01 }); b.box(m.amber, [0.13, 0.12, 0.03], [sg * 1.08, 1.32, -zf + 0.008], { bevel: 0.01 }); }
      win.add(1.9, 0.8, [0, 2.1, -zf + 0.006], 0, { ...glazed, kind: 'cabin', room: { size: [W - 0.1, 2.2, L - 0.3], at: [(W - 0.1) / 2, 1.7] } });
      if (!lod) for (let i = 0; i < 9; i++) b.box(m.black, [1.7, 0.03, 0.025], [0, 0.72 + i * 0.075, -zf + 0.006]);
    });
    for (const sg of [1, -1]) { const mir: P3 = [sg * 1.36, 2.05, zf - 0.28]; b.tube(m.black, rounded([[sg * 1.12, 2.86, zf + 0.05], [sg * 1.3, 2.86, zf - 0.28], [mir[0], 2.3, mir[2]]], 0.14), 0.018, { seg: lod ? 4 : 7 }); b.box(m.black, [0.2, 0.42, 0.1], mir, { bevel: 0.035 }); }
    b.box(base, [1.7, 0.22, 2.2], [0, y0 + H + 0.1, 1.8], { bevel: 0.07 }); if (!lod) for (const z of [-3.2, -0.6, 4.2]) b.box(m.plate, [0.75, 0.05, 0.6], [0, y0 + H + 0.02, z], { bevel: 0.02 });
    for (const z of ax) for (const sg of [1, -1]) b.at([sg * (W / 2 - 0.095), 0.48, z], () => steelWheel(b, m, 0.48, 0.3, lod, 0.105), [0, sg * 90, 0]);
    b.box(m.cavity, [W - 0.3, 0.12, L - 0.4], [0, 0.34, 0]); win.flush();
  };
  b.lod(0, 45, () => lodPart(0)); b.lod(45, 1e9, () => lodPart(1));
  b.cbox('metal', [W, H, L], [0, y0 + H / 2, 0]);
}

function truck(b: Build, color: string, seed: number, kind: string): void {
  const m = COMMON(b), P = paint(b, color), W = 2.4, L = 7.6, zf = -L / 2, body = b.pal('#d6d7d4', 0.5), steel = b.pal('#5d6164', 0.5, 0.7), wr = 0.42;
  const cab: P2[] = [[0.1, 0.52], [0.02, 0.62], [0, 1.18], [0.05, 1.32], [0.42, 2.34], [0.56, 2.46], [1.72, 2.5], [1.8, 2.42], [1.82, 0.6], [1.7, 0.52]];
  const part = (lod: 0 | 1): void => {
    const win = new Windows(b);
    b.at([0, 0, zf], () => {
      b.extrude(P, cab, W - 0.1, [0, 0, 0], { rot: [0, -90, 0], bevel: 0.07, smooth: 35 });
      b.shadow(false, () => {
        for (const sg of [1, -1]) {
          const x = sg * ((W - 0.1) / 2 + 0.004);
          b.quad(m.glass, ...(sg > 0 ? [[x, 1.42, 1.3], [x, 1.42, 0.24], [x, 2.18, 0.52], [x, 2.18, 1.3]] : [[x, 1.42, 0.24], [x, 1.42, 1.3], [x, 2.18, 1.3], [x, 2.18, 0.52]]) as [P3, P3, P3, P3]);
          if (!lod) { b.tube(m.cavity, [[x, 0.62, 0.95], [x, 1.34, 0.2], [x, 1.42, 0.17], [x, 2.24, 0.48], [x, 2.24, 1.36], [x, 0.62, 1.36]], 0.007, { seg: 4 }); b.box(m.black, [0.03, 0.04, 0.2], [x + sg * 0.012, 1.24, 1.18], { bevel: 0.01 }); }
          b.box(m.black, [0.1, 0.38, 0.2], [sg * 1.36, 1.86, 0.18], { bevel: 0.03 }); b.tube(m.black, [[sg * 1.14, 2.16, 0.5], [sg * 1.33, 2.14, 0.24], [sg * 1.36, 1.9, 0.2]], 0.014, { seg: 5 });
          b.box(m.black, [0.36, 0.18, 0.05], [sg * 0.9, 0.86, 0.0], { bevel: 0.012 }); b.plane(lampArt(b, 2, false), 0.33, 0.15, [sg * 0.9, 0.86, -0.0265], [0, 180, 0]); b.box(m.amber, [0.1, 0.16, 0.06], [sg * 1.1, 0.86, 0.02], { bevel: 0.015 });
          b.extrude(m.cavity, arcPts(0, 0, 0.52, 11, 169, lod ? 8 : 14), 0.012, [x + sg * 0.001, wr, 1.12], { rot: [0, 90, 0] });
        }
        const s = Math.atan2(1.02, 0.37), cy = 1.83, cz = 0.232; b.at([0, cy, cz], () => { b.plane(m.seal, 2.16, 1.04, [0, 0, 0.006]); win.add(2.06, 0.94, [0, 0, 0.01], 0, { frame: '#0c0d0e', tint: '#c4ccca', f0: 0.07, wobble: 0.1, kind: 'cockpit', room: { size: [2.2, 1.7, 1.75], at: [1.1, 1.15] } }); }, [(-(Math.PI / 2 - s) * 180) / Math.PI, 180, 0]);
        b.box(m.black, [1.5, 0.26, 0.03], [0, 1.02, -0.005], { bevel: 0.01 }); for (let i = 0; i < 3; i++) b.box(m.chrome, [1.42, 0.02, 0.03], [0, 0.95 + i * 0.07, -0.014]);
        b.box(steel, [W - 0.12, 0.24, 0.16], [0, 0.6, 0.02], { bevel: 0.05 }); if (!lod) plate(b, seed + 1, [0, 0.62, -0.066], [0, 180, 0]);
      });
    });
    const bz = zf + 1.98, bl = L - 2.0, bh = kind === 'flatbed' ? 0.1 : 2.42, by = 0.98;
    b.box(steel, [0.9, 0.2, L - 1.0], [0, 0.78, 0.5]);
    if (kind === 'flatbed') {
      const deck = b.tuv('wood_planks_grey'); b.box(deck, [W, 0.09, bl], [0, by + 0.02, bz + bl / 2], { grain: 2 });
      for (const sg of [1, -1]) for (let i = 0; i < 3; i++) b.box(P, [0.05, 0.42, bl / 3 - 0.05], [sg * (W / 2 - 0.02), by + 0.27, bz + (bl / 3) * (i + 0.5)], { bevel: 0.012 });
      b.box(P, [W, 0.42, 0.05], [0, by + 0.27, bz + bl - 0.02], { bevel: 0.012 }); b.box(steel, [W, 1.15, 0.07], [0, by + 0.6, bz + 0.03], { bevel: 0.02 });
    } else {
      b.box(body, [W, bh, bl], [0, by + bh / 2, bz + bl / 2], { bevel: 0.025 });
      for (const sg of [1, -1]) { for (const y of [by, by + bh]) b.box(steel, [0.05, 0.09, bl + 0.02], [sg * (W / 2), y, bz + bl / 2], { bevel: 0.012 }); for (const z of [bz, bz + bl]) b.box(steel, [0.07, bh, 0.07], [sg * (W / 2 - 0.01), by + bh / 2, z], { bevel: 0.012 }); }
      if (!lod) b.shadow(false, () => {
        for (const sg of [1, -1]) b.plane(b.art(`truck${seed % 3}`, 720, 300, (g, w, h) => {
          const t = [['#d6d7d4', '#b3261e', 'BORÅN', 'FREIGHT & MOVING'], ['#d6d7d4', '#18506e', 'KESTREL', 'COLD CHAIN'], ['#d6d7d4', '#2d6a3e', 'grønt', 'farm to market']][seed % 3];
          g.fillStyle = t[0]; g.fillRect(0, 0, w, h); g.fillStyle = t[1]; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.72); g.quadraticCurveTo(w * 0.5, h * 1.06, w, h * 0.42); g.lineTo(w, h); g.fill(); g.font = 'italic 900 120px "Arial Black", Arial, sans-serif'; g.fillText(t[2], w * 0.42, h * 0.36); g.font = '600 34px Arial, sans-serif'; g.fillText(t[3], w * 0.42, h * 0.62);
        }), 4.2, 1.75, [sg * (W / 2 + 0.004), by + bh * 0.52, bz + bl / 2], [0, sg * 90, 0]);
        b.plane(m.cavity, 0.012, bh - 0.14, [0, by + bh / 2, bz + bl + 0.004]);
        for (const x of [-0.75, -0.28, 0.28, 0.75]) { b.tube(m.chrome, [[x, by + 0.08, bz + bl + 0.035], [x, by + bh - 0.08, bz + bl + 0.035]], 0.013, { seg: 6 }); b.box(m.chrome, [0.05, 0.06, 0.24], [x, by + 0.8, bz + bl + 0.03], { bevel: 0.008, rot: [0, 90, 0] }); }
      });
    }
    for (const sg of [1, -1]) {
      b.box(m.red, [0.32, 0.12, 0.05], [sg * 0.9, 0.72, -zf - 0.02], { bevel: 0.012 }); b.box(m.black, [0.03, 0.4, 0.42], [sg * 0.98, 0.55, 2.55]);
      if (!lod) { b.box(steel, [0.03, 0.09, 2.2], [sg * 1.1, 0.72, -0.1]); b.box(steel, [0.03, 0.09, 2.2], [sg * 1.1, 0.48, -0.1]); }
      b.at([sg * (W / 2 - 0.16), wr, zf + 1.12], () => steelWheel(b, m, wr, 0.26, lod), [0, sg * 90, 0]); b.at([sg * (W / 2 - 0.16), wr, 1.85], () => steelWheel(b, m, wr, 0.26, lod), [0, sg * 90, 0]); b.at([sg * (W / 2 - 0.46), wr, 1.85], () => steelWheel(b, m, wr, 0.26, 1), [0, sg * 90, 0]);
    }
    b.cyl(steel, 0.28, 0.85, [0.86, 0.68, -0.62], { rot: [90, 0, 0], seg: lod ? 10 : 18, bevel: 0.03 }); b.box(m.black, [0.4, 0.4, 0.6], [-0.86, 0.7, -0.6], { bevel: 0.03 }); win.flush();
  };
  b.lod(0, 40, () => part(0)); b.lod(40, 1e9, () => part(1));
  b.cbox('metal', [W, 2.0, 1.8], [0, 1.5, zf + 0.92]); b.cbox('metal', [W, kind === 'flatbed' ? 0.5 : 2.6, L - 1.9], [0, kind === 'flatbed' ? 1.1 : 2.12, 0.95]); b.cbox('metal', [2.2, 0.7, L - 0.6], [0, 0.6, 0]);
}

function caravan(b: Build, color: string): void {
  const m = COMMON(b), shell = b.pal('#e6e3da', 0.38), stripe = b.pal(color, 0.4), L = 4.6, W = 2.05, y0 = 0.42, alu = b.pal('#b9bcbe', 0.35, 0.85);
  const prof: P2[] = [...arcPts(0.34, y0 + 0.3, 0.3, 270, 180, 5), ...arcPts(0.62, 2.0, 0.62, 176, 98, 7), ...arcPts(L - 0.5, 2.1, 0.5, 82, 4, 7), ...arcPts(L - 0.28, y0 + 0.28, 0.28, 0, -90, 5)];
  const glazed = { frame: '#0c0d0e', tint: '#b9c0bd', f0: 0.07, wobble: 0.2 };
  const part = (lod: 0 | 1): void => b.at([0, 0, -L / 2], () => { const win = new Windows(b);
    b.extrude(shell, lod ? prof.filter((_, i) => i % 2 === 0) : prof, W, [0, 0, 0], { rot: [0, -90, 0], bevel: 0.045, smooth: 40 });
    b.shadow(false, () => {
      for (const sg of [1, -1]) {
        const x = sg * (W / 2 + 0.003), ry: P3 = [0, sg * 90, 0];
        b.plane(stripe, L - 0.3, 0.2, [x, 0.98, L / 2], ry); b.plane(b.pal('#8c8a82', 0.4), L - 0.24, 0.045, [x, 1.13, L / 2], ry);
        for (const [z, w] of sg > 0 ? [[0.95, 0.8], [3.6, 1.0]] : [[1.1, 1.0], [2.45, 0.7], [3.7, 0.9]]) { b.box(m.black, [0.03, 0.62, w + 0.06], [x, 1.62, z], { bevel: 0.012 }); win.add(w, 0.55, [x + sg * 0.017, 1.62, z], sg * 90, { ...glazed, room: { size: [L - 0.2, 1.95, W - 0.1], at: [L / 2 - 0.1 - sg * (z - L / 2), 1.12] }, curtain: 0.35 + 0.3 * ((z * 7) % 1) }); if (!lod) b.box(alu, [0.04, 0.012, w + 0.1], [x + sg * 0.01, 1.945, z]); }
        if (sg > 0) { b.box(alu, [0.02, 1.86, 0.72], [x, 1.42, 2.3], { bevel: 0.006 }); b.box(shell, [0.03, 1.8, 0.66], [x + 0.002, 1.42, 2.3], { bevel: 0.012 }); b.box(m.glass, [0.036, 0.42, 0.42], [x + 0.004, 1.85, 2.3], { bevel: 0.012 }); b.box(m.black, [0.03, 0.05, 0.12], [x + 0.03, 1.3, 2.54], { bevel: 0.01 }); if (!lod) b.box(b.pal('#5a5d60', 0.7, 0.5), [0.4, 0.05, 0.5], [x + 0.22, 0.24, 2.3], { bevel: 0.01 }); }
        b.extrude(m.cavity, arcPts(0, 0, 0.4, 13, 167, lod ? 8 : 14), 0.012, [x, 0.34, L * 0.54], { rot: [0, 90, 0] }); b.box(m.red, [0.1, 0.3, 0.05], [sg * 0.86, 0.92, L - 0.02], { bevel: 0.012 });
        if (!lod) b.tube(alu, prof.map(([q, y]): P3 => [x, y, q]), 0.012, { seg: 5 });
      }
      b.at([0, 1.7, 0.02], () => { b.box(m.black, [1.62, 0.62, 0.04], [0, 0, 0], { bevel: 0.015 }); win.add(1.52, 0.54, [0, 0, -0.021], 180, { ...glazed, room: { size: [W - 0.1, 1.95, L - 0.2], at: [(W - 0.1) / 2, 1.2] }, curtain: 0.4 }); }, [-1.7, 0, 0]); b.box(m.black, [1.36, 0.56, 0.04], [0, 1.72, L - 0.012], { bevel: 0.015 }); win.add(1.3, 0.5, [0, 1.72, L + 0.01], 0, { ...glazed, room: { size: [W - 0.1, 1.95, L - 0.2], at: [(W - 0.1) / 2, 1.22] }, curtain: 0.7 });
    });
    for (const sg of [1, -1]) { b.at([sg * (W / 2 - 0.08), 0.33, L * 0.54], () => steelWheel(b, m, 0.33, 0.19, lod), [0, sg * 90, 0]); b.tube(m.disc, [[sg * 0.62, 0.42, 0.2], [0, 0.42, -0.95]], 0.03, { seg: 6 }); for (const z of [0.35, L - 0.35]) b.box(m.disc, [0.05, 0.42, 0.05], [sg * 0.75, 0.21, z]); }
    b.box(shell, [0.9, 0.5, 0.42], [0, 0.72, -0.28], { bevel: 0.05 }); b.cyl(m.disc, 0.035, 0.6, [0.12, 0.42, -0.72], { seg: 8 }); b.cyl(m.tyre, 0.1, 0.06, [0.12, 0.1, -0.72], { rot: [0, 0, 90], seg: 12 }); b.sphere(m.disc, 0.06, [0, 0.45, -1.0], { seg: 8 });
    b.box(b.pal('#cfcfca', 0.5), [0.5, 0.08, 0.5], [0, 2.63, 1.6], { bevel: 0.03 }); b.box(b.pal('#cfcfca', 0.5), [0.6, 0.18, 0.8], [0, 2.66, 3.1], { bevel: 0.06 }); b.box(m.cavity, [W - 0.2, 0.08, L - 0.5], [0, 0.42, L / 2]); win.flush();
  });
  b.lod(0, 35, () => part(0)); b.lod(35, 1e9, () => part(1));
  b.cbox('metal', [W, 2.2, L - 0.3], [0, 1.5, 0]); b.cbar('metal', [0, 0.45, -L / 2 - 1], [0, 0.45, -L / 2], 0.05);
}

export const vehicles: PrefabDef[] = [
  def('car', ['Parked car', 'Park halinde araba'], 'vehicle', [pSel('body', ['Body', 'Gövde'], 'hatch', { hatch: ['Hatchback', 'Hatchback'], sedan: ['Sedan', 'Sedan'], suv: ['SUV', 'SUV'], coupe: ['Coupe', 'Spor'], covered: ['Under a cover', 'Branda altında'] }), paintParam('silver'), pBool('lights', ['Lights on', 'Farlar açık'], false), pSeed()],
    (b, p) => { if (str(p, 'body', 'hatch') !== 'covered' || !b.prop('covered_car', [0, 0, 0], { rot: [0, 180, 0], c: 'fabric', cullAt: 400 })) car(b, str(p, 'body', 'hatch'), str(p, 'paint', 'silver'), num(p, 'seed', 1), flag(p, 'lights', false)); }, ['street']),
  def('van', ['Panel van', 'Panelvan'], 'vehicle', [paintParam('white'), pBool('lights', ['Lights on', 'Farlar açık'], false), pSeed()], (b, p) => car(b, 'van', str(p, 'paint', 'white'), num(p, 'seed', 1), flag(p, 'lights', false)), ['street']),
  def('bus', ['City bus', 'Belediye otobüsü'], 'vehicle', [paintParam('blue'), pBool('lights', ['Lights on', 'Işıklar açık'], false), pSeed()], (b, p) => bus(b, str(p, 'paint', 'blue'), num(p, 'seed', 1), flag(p, 'lights', false)), ['street']),
  def('truck', ['Truck', 'Kamyon'], 'vehicle', [pSel('kind', ['Body', 'Kasa'], 'box', { box: ['Box body', 'Kapalı kasa'], flatbed: ['Flatbed', 'Açık kasa'] }), paintParam('white'), pSeed()], (b, p) => truck(b, str(p, 'paint', 'white'), num(p, 'seed', 1), str(p, 'kind', 'box')), ['street', 'industrial']),
  def('caravan', ['Caravan', 'Karavan'], 'vehicle', [pColor('stripe', ['Stripe', 'Şerit'], '#b8542c')], (b, p) => caravan(b, str(p, 'stripe', '#b8542c')), ['camping']),
];
