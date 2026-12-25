// Parked vehicles: four car shapes, panel van, bus, truck, caravan.
import type { PrefabDef } from '../../../core/types';
import { arcPts, flag, num, rounded, str, type Build, type P2, type P3, type Surf } from './lib/build';
import { ARCH, CarBody, hull, inflate, strokes, type CarSpec, type Cut } from './lib/carbody';
import { def, pBool, pColor, pSeed, pSel } from './lib/def';

const PAINTS: Record<string, { c: string; m: number; r: number; n: [string, string] }> = {
  white: { c: '#dfe1e0', m: 0, r: 0.42, n: ['White', 'Beyaz'] }, silver: { c: '#9ea3a8', m: 0.55, r: 0.34, n: ['Silver', 'Gümüş'] }, graphite: { c: '#3b4046', m: 0.5, r: 0.34, n: ['Graphite', 'Füme'] },
  black: { c: '#0d0e10', m: 0.2, r: 0.3, n: ['Black', 'Siyah'] }, red: { c: '#8f1016', m: 0.25, r: 0.32, n: ['Red', 'Kırmızı'] }, blue: { c: '#143a72', m: 0.4, r: 0.32, n: ['Blue', 'Mavi'] }, green: { c: '#27483a', m: 0.4, r: 0.34, n: ['Green', 'Yeşil'] }, sand: { c: '#a4917a', m: 0.45, r: 0.36, n: ['Sand', 'Kum'] },
};
const paintParam = (d: string) => pSel('paint', ['Paint', 'Boya'], d, Object.fromEntries(Object.entries(PAINTS).map(([k, v]) => [k, v.n])));
const paint = (b: Build, k: string): Surf => { const p = PAINTS[k] ?? PAINTS.white; return b.plain({ color: p.c, roughness: p.r, metalness: p.m, clearcoat: 1 }); };

const COMMON = (b: Build) => ({
  glass: b.pal('#07090a', 0.04), seal: b.pal('#0b0b0c', 0.55), black: b.pal('#161718', 0.62), cavity: b.pal('#050505', 0.95), tyre: b.pal('#141414', 0.88), rim: b.pal('#9aa0a6', 0.34, 0.75), rimDark: b.pal('#26282b', 0.4, 0.6),
  disc: b.pal('#6d6d6c', 0.38, 0.9), chrome: b.pal('#c9ccd0', 0.12, 1), lamp: b.pal('#191d21', 0.05), lens: b.pal('#cfd6da', 0.06, 0.25), reflector: b.pal('#eef2f4', 0.1, 0.9), red: b.pal('#6d0508', 0.1), amber: b.pal('#a8480a', 0.12), plate: b.pal('#e3e4df', 0.45), ink: b.pal('#1b1c1e', 0.6), leather: b.pal('#2a2826', 0.7),
});
type Mats = ReturnType<typeof COMMON>;

/** Wheel in the xy plane, outer face towards +z. */
export function wheel(b: Build, m: Mats, r: number, w: number, style: number, lod: 0 | 1): void {
  const seg = lod ? 14 : 28, rr = r * 0.66, h = w / 2;
  const tyre: P2[] = lod ? [[rr, -h], [r, -h], [r, h], [rr, h]] : [[rr, -h * 0.86], [rr + 0.012, -h * 0.95], [r * 0.9, -h], [r * 0.97, -h * 0.84], [r, -h * 0.55], [r, h * 0.55], [r * 0.97, h * 0.84], [r * 0.9, h], [rr + 0.012, h * 0.95], [rr, h * 0.86]];
  b.lathe(m.tyre, tyre, [0, 0, 0], { rot: [90, 0, 0], seg, sharp: 50 });
  if (lod) { b.lathe(m.rim, [[rr, h * 0.8], [rr * 0.3, h * 0.62], [0, h * 0.7]], [0, 0, 0], { rot: [90, 0, 0], seg }); return; }
  b.lathe(m.rim, [[rr, h * 0.78], [rr * 0.97, h * 0.9], [rr * 0.93, h * 0.86], [rr * 0.9, h * 0.3], [rr * 0.88, -h * 0.7]], [0, 0, 0], { rot: [90, 0, 0], seg });
  b.lathe(m.cavity, [[rr * 0.9, -h * 0.3], [0, -h * 0.3]], [0, 0, 0], { rot: [90, 0, 0], seg: 16 });
  b.cyl(m.disc, rr * 0.7, 0.02, [0, 0, h * 0.05], { rot: [90, 0, 0], seg: 20 });
  const spokes = [5, 7, 10, 6][style % 4], wide = [0.36, 0.22, 0.13, 0.3][style % 4] * rr;
  for (let i = 0; i < spokes; i++) b.at([0, 0, 0], () => {
    b.extrude(m.rim, [[-wide * 0.42, rr * 0.16], [wide * 0.42, rr * 0.16], [wide * 0.5, rr * 0.92], [-wide * 0.5, rr * 0.92]], 0.03, [0, 0, h * 0.6], { bevel: 0.007, rot: [6, 0, 0] });
  }, [0, 0, (i * 360) / spokes]);
  b.cyl(m.rim, [rr * 0.24, rr * 0.2], 0.05, [0, 0, h * 0.62], { rot: [90, 0, 0], seg: 16, bevel: 0.008 });
  b.cyl(m.black, rr * 0.12, 0.012, [0, 0, h * 0.62 + 0.03], { rot: [90, 0, 0], seg: 12 });
}
const steelWheel = (b: Build, m: Mats, r: number, w: number, lod: 0 | 1): void => {
  const seg = lod ? 14 : 28, rr = r * 0.62, h = w / 2;
  b.lathe(m.tyre, lod ? [[rr, -h], [r, -h], [r, h], [rr, h]] : [[rr, -h * 0.86], [r * 0.9, -h], [r * 0.98, -h * 0.8], [r, -h * 0.5], [r, h * 0.5], [r * 0.98, h * 0.8], [r * 0.9, h], [rr, h * 0.86]], [0, 0, 0], { rot: [90, 0, 0], seg, sharp: 50 });
  b.lathe(m.rim, [[rr, h * 0.8], [rr * 0.94, h * 0.86], [rr * 0.86, h * 0.2], [rr * 0.45, h * 0.1], [rr * 0.4, h * 0.62], [rr * 0.2, h * 0.7], [0, h * 0.7]], [0, 0, 0], { rot: [90, 0, 0], seg, sharp: 30 });
  if (!lod) for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.cyl(m.chrome, 0.014, 0.03, [Math.cos(a) * rr * 0.56, Math.sin(a) * rr * 0.56, h * 0.16], { rot: [90, 0, 0], seg: 6 }); b.cyl(m.cavity, 0.034, 0.01, [Math.cos(a + 0.39) * rr * 0.72, Math.sin(a + 0.39) * rr * 0.72, h * 0.17], { rot: [90, 0, 0], seg: 8 }); }
};

function plate(b: Build, key: number, pos: P3, rot: P3): void {
  const letters = 'ABCDEFGHJKLMNPRSTVYZ', q = (n: number): string => letters[(key * n * 7 + n * 13) % 20];
  b.plane(b.art(`plate${key % 6}`, 260, 58, (g, w, h) => {
    g.fillStyle = '#e8e8e2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#222'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6); g.fillStyle = '#1f4fa0'; g.fillRect(5, 5, 22, h - 10);
    g.fillStyle = '#17181a'; g.font = '700 42px "Arial Narrow", Arial, sans-serif'; g.fillText(`${10 + (key % 6) * 13} ${q(1)}${q(2)}${q(3)} ${100 + (key % 6) * 137}`, w / 2 + 10, h / 2 + 2);
  }), 0.52, 0.115, pos, rot);
}

interface CarLook { spec: CarSpec; windows: { lo: P2[]; hi: P2[] }[]; doors: P2[][]; shield: { y: [number, number]; z: [number, number] }; rear: { y: [number, number]; z: [number, number] }; hood: number; light: [number, number]; tail: { y: [number, number]; z: [number, number] }; bumperY: number; van?: boolean; seatX: number }
const CARS: Record<string, CarLook> = {
  hatch: {
    spec: { L: 4.06, W: 1.77, H: 1.46, xf: 0.82, xr: 3.38, R: 0.318, tyre: 0.21, round: 0.075, roundG: 0.06, nose: 0.2, tail: 0.09, belt: 0.98, gw: [0.79, 0.565], gy: [0.96, 1.4],
      body: [[0.09, 0.2], [0.0, 0.36], [0.0, 0.56], [0.1, 0.72], [0.52, 0.87], [1.02, 0.965], [2.3, 0.99], [3.55, 1.03], [3.92, 1.03], [4.04, 0.8], [4.06, 0.45], [3.96, 0.24]],
      green: [[0.86, 0.9], [1.62, 1.385], [2.05, 1.465], [2.8, 1.455], [3.55, 1.385], [3.74, 1.33], [3.98, 0.93], [3.9, 0.7], [1.0, 0.7]] },
    windows: [{ lo: [[1.24, 1.015], [2.24, 1.03]], hi: [[1.74, 1.345], [2.24, 1.375]] }, { lo: [[2.33, 1.03], [3.12, 1.055]], hi: [[2.33, 1.377], [3.0, 1.355]] }, { lo: [[3.2, 1.075], [3.46, 1.12]], hi: [[3.1, 1.345], [3.38, 1.31]] }],
    doors: [[[1.18, 0.98], [1.2, 0.5], [1.3, 0.3], [2.28, 0.3], [2.28, 1.0]], [[2.28, 0.3], [2.95, 0.3], [3.02, 0.5], [3.16, 0.72], [3.18, 1.02]]],
    shield: { y: [0.985, 1.375], z: [0.7, 0.52] }, rear: { y: [1.04, 1.33], z: [0.6, 0.5] }, hood: 0.96, light: [0.59, 0.72], tail: { y: [0.8, 1.02], z: [0.5, 0.86] }, bumperY: 0.4, seatX: 2.0,
  },
  sedan: {
    spec: { L: 4.68, W: 1.83, H: 1.44, xf: 0.9, xr: 3.74, R: 0.33, tyre: 0.225, round: 0.075, roundG: 0.06, nose: 0.22, tail: 0.13, belt: 0.98, gw: [0.81, 0.565], gy: [0.96, 1.38],
      body: [[0.1, 0.19], [0.0, 0.34], [0.0, 0.54], [0.12, 0.69], [0.6, 0.83], [1.28, 0.945], [2.6, 0.98], [3.7, 1.02], [4.5, 1.06], [4.66, 0.98], [4.68, 0.5], [4.56, 0.24]],
      green: [[1.1, 0.88], [1.98, 1.355], [2.45, 1.445], [3.0, 1.435], [3.5, 1.34], [4.24, 1.0], [4.0, 0.7], [1.2, 0.7]] },
    windows: [{ lo: [[1.5, 0.995], [2.56, 1.01]], hi: [[2.08, 1.325], [2.56, 1.36]] }, { lo: [[2.65, 1.01], [3.42, 1.035]], hi: [[2.65, 1.36], [3.25, 1.31]] }, { lo: [[3.5, 1.05], [3.8, 1.075]], hi: [[3.34, 1.29], [3.52, 1.23]] }],
    doors: [[[1.44, 0.96], [1.44, 0.5], [1.52, 0.29], [2.6, 0.29], [2.6, 0.98]], [[2.6, 0.29], [3.28, 0.29], [3.36, 0.5], [3.5, 0.72], [3.52, 1.01]]],
    shield: { y: [0.965, 1.35], z: [0.71, 0.52] }, rear: { y: [1.07, 1.31], z: [0.62, 0.5] }, hood: 1.2, light: [0.56, 0.69], tail: { y: [0.8, 0.96], z: [0.45, 0.88] }, bumperY: 0.4, seatX: 2.35,
  },
  suv: {
    spec: { L: 4.52, W: 1.87, H: 1.67, xf: 0.9, xr: 3.58, R: 0.365, tyre: 0.24, round: 0.08, roundG: 0.07, nose: 0.17, tail: 0.08, belt: 1.12, gw: [0.835, 0.63], gy: [1.1, 1.6],
      body: [[0.1, 0.27], [0.0, 0.42], [0.0, 0.72], [0.09, 0.9], [0.5, 1.0], [1.12, 1.09], [2.4, 1.12], [3.8, 1.16], [4.36, 1.16], [4.5, 0.95], [4.52, 0.5], [4.42, 0.32]],
      green: [[1.0, 1.02], [1.72, 1.57], [2.15, 1.675], [3.1, 1.67], [4.0, 1.6], [4.18, 1.54], [4.46, 1.08], [4.3, 0.8], [1.1, 0.8]] },
    windows: [{ lo: [[1.4, 1.15], [2.42, 1.165]], hi: [[1.86, 1.54], [2.42, 1.585]] }, { lo: [[2.52, 1.165], [3.36, 1.185]], hi: [[2.52, 1.585], [3.28, 1.565]] }, { lo: [[3.45, 1.195], [4.02, 1.23]], hi: [[3.37, 1.56], [3.86, 1.52]] }],
    doors: [[[1.34, 1.1], [1.34, 0.6], [1.42, 0.4], [2.47, 0.4], [2.47, 1.13]], [[2.47, 0.4], [3.12, 0.4], [3.22, 0.62], [3.38, 0.86], [3.4, 1.15]]],
    shield: { y: [1.12, 1.56], z: [0.74, 0.58] }, rear: { y: [1.2, 1.53], z: [0.68, 0.57] }, hood: 1.05, light: [0.78, 0.9], tail: { y: [0.86, 1.14], z: [0.62, 0.92] }, bumperY: 0.55, seatX: 2.2,
  },
  coupe: {
    spec: { L: 4.42, W: 1.85, H: 1.31, xf: 0.88, xr: 3.5, R: 0.335, tyre: 0.25, round: 0.07, roundG: 0.055, nose: 0.24, tail: 0.1, belt: 0.9, gw: [0.79, 0.52], gy: [0.88, 1.25],
      body: [[0.12, 0.16], [0.0, 0.3], [0.0, 0.46], [0.14, 0.61], [0.65, 0.76], [1.42, 0.88], [2.6, 0.9], [3.5, 0.96], [4.2, 0.98], [4.4, 0.9], [4.42, 0.45], [4.28, 0.21]],
      green: [[1.22, 0.82], [2.02, 1.23], [2.45, 1.315], [2.9, 1.3], [3.4, 1.2], [4.16, 0.92], [3.9, 0.6], [1.4, 0.6]] },
    windows: [{ lo: [[1.66, 0.925], [2.86, 0.945]], hi: [[2.18, 1.205], [2.86, 1.225]] }, { lo: [[2.95, 0.955], [3.5, 1.0]], hi: [[2.95, 1.215], [3.2, 1.17]] }],
    doors: [[[1.6, 0.89], [1.6, 0.45], [1.7, 0.26], [2.88, 0.26], [2.92, 0.92]]],
    shield: { y: [0.895, 1.225], z: [0.69, 0.48] }, rear: { y: [1.0, 1.2], z: [0.62, 0.46] }, hood: 1.34, light: [0.5, 0.6], tail: { y: [0.74, 0.86], z: [0.35, 0.86] }, bumperY: 0.36, seatX: 2.5,
  },
  van: {
    spec: { L: 5.15, W: 1.95, H: 1.98, xf: 0.93, xr: 4.02, R: 0.335, tyre: 0.22, round: 0.075, roundG: 0.07, nose: 0.16, tail: 0.03, belt: 1.12, gw: [0.93, 0.79], gy: [1.1, 1.92], curve: 0.5,
      body: [[0.1, 0.24], [0.0, 0.4], [0.0, 0.74], [0.1, 0.92], [0.5, 1.05], [0.95, 1.14], [2.4, 1.18], [5.08, 1.2], [5.15, 0.8], [5.14, 0.4], [5.06, 0.28]],
      green: [[0.72, 1.0], [1.62, 1.82], [2.0, 1.965], [3.5, 1.985], [4.92, 1.965], [5.07, 1.86], [5.13, 1.0], [4.9, 0.8], [0.9, 0.8]] },
    windows: [{ lo: [[1.26, 1.2], [2.12, 1.21]], hi: [[1.76, 1.68], [2.12, 1.73]] }],
    doors: [[[1.2, 1.14], [1.24, 0.6], [1.34, 0.36], [2.2, 0.36], [2.2, 1.82]], [[2.26, 0.4], [3.42, 0.4], [3.42, 1.8], [2.26, 1.8]]],
    shield: { y: [1.17, 1.8], z: [0.8, 0.7] }, rear: { y: [1.26, 1.72], z: [0.72, 0.66] }, hood: 0.88, light: [0.78, 0.98], tail: { y: [0.8, 1.2], z: [0.82, 0.96] }, bumperY: 0.5, van: true, seatX: 1.9,
  },
};

const skins = new Map<string, ReturnType<CarBody['parts']>>();
/** Everything that is cut into the sheet metal of a car, small features only close up. */
function carCuts(kind: string, c: CarLook, lod: 0 | 1): Cut[] {
  const s = c.spec, aR = s.R * ARCH, y0 = s.body[0][1], y1 = s.body[s.body.length - 1][1], [l0, l1] = c.light, [t0, t1] = c.tail.y, cuts: Cut[] = [], add = (view: Cut['view'], to: string, poly: P2[]): void => void cuts.push({ view, to, poly }), line = (view: Cut['view'], p: P2[], w = 0.007, to = 'cavity'): void => void cuts.push(...strokes(view, p, w, to));
  const disc = (x: number, y: number, r: number): P2[] => arcPts(x, y, r, 0, 360, lod ? 6 : 12).slice(1), clad = kind === 'suv' || kind === 'van' ? 0.055 : 0, quad = (z: [number, number], y: [number, number]): P2[] => [[-z[0], y[0]], [z[0], y[0]], [z[1], y[1]], [-z[1], y[1]]];
  add('side', '', [[-1, -1], [s.L + 1, -1], [s.L + 1, y1], [-1, y0]]); add('front', '', [[-2, -1], [2, -1], [2, y0], [-2, y0]]); add('rear', '', [[-2, -1], [2, -1], [2, y1], [-2, y1]]);
  for (const x of [s.xf, s.xr]) add('side', '', arcPts(x, s.R, aR, 0, 360, lod ? 16 : 40).slice(1)); if (clad) for (const x of [s.xf, s.xr]) add('side', 'black', arcPts(x, s.R, aR + clad, 0, 360, lod ? 16 : 40).slice(1));
  add('side', 'black', [[s.xf, -1], [s.xr, -1], [s.xr, y1 + (clad ? 0.13 : 0.075)], [s.xf, y0 + (clad ? 0.15 : 0.095)]]);
  // glass, one black frame around all side windows
  const glass = c.windows.map((w): P2[] => [...w.lo, ...[...w.hi].reverse()]); for (const g of glass) add('side', 'glass', g); add('side', 'seal', inflate(hull(glass.flat()), 0.02));
  add('front', 'glass', quad(c.shield.z, c.shield.y)); add('front', 'seal', inflate(quad(c.shield.z, c.shield.y), 0.022)); add('rear', 'glass', quad(c.rear.z, c.rear.y)); add('rear', 'seal', inflate(quad(c.rear.z, c.rear.y), 0.022));
  // lamps run around the corners
  const H = l1 - l0, lampF: P2[] = [[0.44, l0], [0.86, l0 + H * 0.05], [1.12, l0 + H * 0.55], [1.16, l1 + H * 0.1], [0.5, l1 - H * 0.18]];
  if (!lod) { for (const [k, r] of [[0.62, 0.25], [0.75, 0.25], [0.87, 0.2]] as P2[]) { add('noseCorner', 'bulb', disc(k, l0 + H * 0.56, H * r)); add('noseCorner', 'chrome', disc(k, l0 + H * 0.56, H * r + 0.007)); } }
  add('noseCorner', 'head', [[0.47, l0 + H * 0.08], [0.88, l0 + H * 0.12], [0.89, l0 + H * 0.22], [0.475, l0 + H * 0.18]]); add('noseCorner', 'head', [[0.88, l0 + H * 0.12], [1.08, l0 + H * 0.56], [1.07, l0 + H * 0.66], [0.875, l0 + H * 0.22]]);
  add('noseCorner', 'lamp', lampF); if (!lod) line('noseCorner', [...lampF, lampF[0]], 0.006);
  const T = t1 - t0, z0 = c.tail.z[0], lampT: P2[] = [[z0, t0 + T * 0.1], [0.9, t0], [1.1, t0 + T * 0.35], [1.14, t1], [z0 + 0.04, t1 - T * 0.08]];
  if (!lod) { add('tailCorner', 'lens', [[z0 + 0.07, t0 + T * 0.2], [z0 + 0.21, t0 + T * 0.17], [z0 + 0.215, t0 + T * 0.36], [z0 + 0.08, t0 + T * 0.38]]); add('tailCorner', 'amber', [[z0 + 0.23, t0 + T * 0.165], [0.92, t0 + T * 0.13], [0.94, t0 + T * 0.34], [z0 + 0.235, t0 + T * 0.36]]); }
  add('tailCorner', 'tail', [[z0 + 0.06, t0 + T * 0.55], [1.09, t0 + T * 0.62], [1.1, t0 + T * 0.8], [z0 + 0.07, t0 + T * 0.78]]); add('tailCorner', 'red', lampT); if (!lod) line('tailCorner', [...lampT, lampT[0]], 0.006);
  // face: grille with slats, intake with a splitter, number plate recess
  const g0 = l0 - 0.05, g1 = l1 - 0.045, b1 = c.bumperY - 0.035; if (!lod) for (let i = 1; i < 4; i++) line('front', [[-1, g0 + ((g1 - g0) * i) / 4], [0.4 - i * 0.012, g0 + ((g1 - g0) * i) / 4]], 0.006, i === 2 ? 'chrome' : 'rim');
  add('front', 'black', [[-0.42, g0], [0.42, g0], [0.38, g1], [-0.38, g1]]); if (!lod) { add('front', 'lens', disc(0.66, b1 - 0.035, 0.032)); add('front', 'black', [[0.57, y0 + 0.05], [0.78, y0 + 0.09], [0.78, b1 + 0.03], [0.6, b1 + 0.02]]); line('front', [[-1, y0 + 0.105], [0.5, y0 + 0.105]], 0.01, 'rim'); }
  add('front', 'black', [[-0.52, y0 + 0.045], [0.52, y0 + 0.045], [0.47, b1], [-0.47, b1]]); add('rear', 'black', [[-1, y1 - 0.2], [1, y1 - 0.2], [1, y1 + 0.06], [0.72, y1 + 0.15], [-0.72, y1 + 0.15], [-1, y1 + 0.06]]);
  if (lod) return cuts;
  for (const d of c.doors) line('side', d); const k0 = s.xf - aR, k1 = s.xr + aR; line('side', [[0.1, l0 - 0.025], [k0 + 0.035, l0 - 0.045]]); line('side', [[k1 - 0.03, t0 - 0.045], [s.L, t0 - 0.02]]);
  line('top', [[0.05, 0.6], [c.hood * 0.5, 0.7], [c.hood - 0.02, 0.735]]); line('front', [[-1, l1 + 0.02], [0.62, l1 + 0.02]]);
  const p0 = t0 - 0.1, zg = Math.min(0.66, z0 + 0.12); if (c.van) { line('rear', [[0, 0.5], [0, 1.85]]); line('rear', [[zg, 0.5], [zg, 1.85]]); } else line('rear', [[-1, p0 - 0.09], [zg, p0 - 0.09], [zg, t0]]); add('rear', 'seal', [[-0.31, p0 - 0.03], [0.31, p0 - 0.03], [0.29, p0 + 0.115], [-0.29, p0 + 0.115]]);
  return cuts;
}
export function car(b: Build, kind: string, color: string, seed: number, lit: boolean): void {
  const c = CARS[kind] ?? CARS.hatch, s = c.spec, m = COMMON(b), P = paint(b, color), body = new CarBody(s), hw = s.W / 2, aR = s.R * ARCH;
  const head = lit ? b.pal('#ffffff', 0.1, 0, { color: '#fff1d6', k: 9 }) : m.lens, tail = lit ? b.pal('#5a0305', 0.12, 0, { color: '#ff1408', k: 2.2 }) : b.pal('#a30b10', 0.08);
  const to: Record<string, Surf> = { ...m, paint: P, head, tail, bulb: lit ? head : m.reflector };
  b.at([0, 0, -s.L / 2], () => {
    const skin = (lod: 0 | 1): void => { if (b.dry) return; const k = `${kind}${lod}`; let parts = skins.get(k); if (!parts) skins.set(k, (parts = body.parts(lod ? 2.1 : 1, carCuts(kind, c, lod)))); for (const [name, g] of parts) b.mesh(to[name], g.P, g.N, g.I); };
    const detail = (lod: 0 | 1): void => {
      skin(lod);
      for (const sg of [1, -1]) {
        if (!lod) b.shadow(false, () => {
          for (let i = 0; i < (c.van ? 2 : c.doors.length); i++) { // door handles
            const x = c.doors[i][c.doors[i].length - 1][0] - 0.17, y = s.belt - 0.1, p = body.side(c.van && i === 1 ? 2.42 : x, y, sg);
            b.box(P, [0.18, 0.024, 0.022], [p[0], y, p[2] + sg * 0.02], { bevel: 0.009 }); b.box(m.cavity, [0.1, 0.04, 0.006], [p[0], y - 0.004, p[2] + sg * 0.0005], { bevel: 0.002 });
          }
        });
        // mirror on a foot at the corner of the front window
        const mx = c.windows[0].lo[0][0] + 0.13, my = c.windows[0].lo[0][1] + 0.05, mp = body.side(mx, my, sg), mz = mp[2] + sg * 0.135;
        b.cushion(P, [0.1, 0.115, 0.2], [mx - 0.02, my + 0.035, mz], { puff: 0.12, round: 0.46, n: lod ? 2 : 5, rot: [0, sg * -8, 0] });
        if (!lod) { b.box(m.glass, [0.006, 0.09, 0.165], [mx + 0.032, my + 0.035, mz + sg * 0.004], { bevel: 0.002, rot: [0, sg * -8, 0] }); b.box(m.black, [0.055, 0.022, 0.15], [mx - 0.01, my - 0.018, mz - sg * 0.09], { bevel: 0.008, rot: [sg * 12, 0, 0] }); }
        // wheels; the arch turns inwards, then the liner starts, else sun shines through the gap
        for (const xw of [s.xf, s.xr]) {
          const q = arcPts(xw, s.R, aR, -12, 192, lod ? 14 : 34), edge = q.map(([x, y]) => Math.abs(body.side(x, y, sg)[2])), ring = (S: Surf, z0: (i: number) => number, z1: (i: number) => number): void => b.grid(S, q.length - 1, 1, (u, v) => { const i = Math.round(u * (q.length - 1)); return [q[i][0], q[i][1], sg * (v ? z1(i) : z0(i))]; }, { double: true });
          if (!lod) ring(kind === 'suv' || kind === 'van' ? m.black : P, (i) => edge[i] + 0.0015, (i) => edge[i] - 0.022); ring(m.cavity, (i) => edge[i] - (lod ? 0.002 : 0.02), () => hw - 0.37);
          b.extrude(m.cavity, arcPts(xw, s.R, aR, -4, 184, 12), 0.02, [0, 0, sg * (hw - 0.37)]);
          b.at([xw, s.R, sg * (hw - s.tyre / 2 - 0.03)], () => (c.van && seed % 2 ? steelWheel(b, m, s.R, s.tyre, lod) : wheel(b, m, s.R, s.tyre, seed, lod)), sg > 0 ? [0, 0, 0] : [0, 180, 0]);
        }
      }
      if (lod) return;
      b.shadow(false, () => {
        const t0 = c.tail.y[0], pf = body.front(0, c.bumperY + 0.05), pr = body.rear(0, t0 - 0.06), lean = (n: P3): number => (Math.asin(n[1]) * 180) / Math.PI; plate(b, seed, [pf[0] - 0.012, c.bumperY + 0.05, 0], [lean(body.normal(...pf)) * -0.5, -90, 0]); plate(b, seed, [pr[0] + 0.012, t0 - 0.06, 0], [lean(body.normal(...pr)) * -0.5, 90, 0]);
        const ws = (z: number, h: number): P3 => { const p = body.front(z, c.shield.y[0] + h), n = body.normal(...p); return [p[0] + n[0] * 0.012, p[1] + n[1] * 0.012, p[2]]; }; for (const z of [-0.52, 0.06]) { b.tube(m.black, [ws(z, 0.0), ws(z + 0.24, 0.028), ws(z + 0.5, 0.05)], 0.0055, { seg: 5 }); b.tube(m.black, [ws(z, -0.02), ws(z, 0.0)], 0.011, { seg: 6 }); }
        if (!c.van) { const a = body.top(s.xr - 0.35, 0); b.cushion(m.black, [0.13, 0.04, 0.045], [a[0], a[1] + 0.01, 0], { n: 3, round: 0.45, puff: 0.1 }); }
        b.cyl(m.chrome, 0.028, 0.1, [s.L - 0.09, s.body[s.body.length - 1][1] + 0.02, -0.5], { rot: [0, 0, 90], seg: 14 });
        // roof rails
        if (kind === 'suv') for (const z of [-0.52, 0.52]) { const a = body.top(2.1, z), e = body.top(3.7, z); b.tube(m.black, rounded([[a[0], a[1], z], [a[0] + 0.08, a[1] + 0.055, z], [e[0] - 0.08, e[1] + 0.055, z], [e[0], e[1], z]], 0.05), 0.013, { seg: 6 }); }
      });
    };
    b.lod(0, 24, () => detail(0));
    b.lod(24, 1e9, () => detail(1));
    const fy = Math.min(...s.body.map((q) => q[1])) + 0.03; // underbody: narrow between the wheels, full width between the axles
    b.box(m.cavity, [s.L - 0.3, 0.04, s.W - 2 * s.tyre - 0.16], [s.L / 2, fy, 0]);
    b.box(m.cavity, [s.xr - s.xf - s.R * 2.4, 0.04, s.W - 0.16], [(s.xf + s.xr) / 2, fy + 0.005, 0]);
    b.box(m.cavity, [s.xf - s.R * 1.2 - 0.2, 0.04, s.W - 2 * s.nose - 0.25], [(0.2 + s.xf - s.R * 1.2) / 2, fy + 0.005, 0]); b.box(m.cavity, [s.L - 0.2 - s.xr - s.R * 1.2, 0.04, s.W - 2 * s.tail - 0.2], [(s.xr + s.R * 1.2 + s.L - 0.2) / 2, fy + 0.005, 0]);
    b.box(m.cavity, [s.L - s.xf - 0.5, s.belt - fy - 0.26, s.W - 2 * s.tyre - 0.5], [(s.L + s.xf - 0.3) / 2, (s.belt + fy) / 2 - 0.13, 0]); // engine, seats and boot: no sunlight through the wheel arches
    b.cbox('metal', [s.L, s.belt - 0.2, s.W], [s.L / 2, (s.belt - 0.2) / 2 + 0.2, 0]);
    const gx = s.green.map((p) => p[0]), a = Math.min(...gx) + (s.gy[1] - s.gy[0]), e = Math.max(...gx) - (c.van ? 0.05 : 0.4);
    b.cbox('metal', [e - a, s.H - s.belt, s.W - 0.34], [(a + e) / 2, (s.H + s.belt) / 2, 0]);
  }, [0, -90, 0]);
}

/** Rounded rectangle section, counter-clockwise. */
const rrect = (w: number, h: number, r: number, n = 4, y0 = 0): P2[] => [...arcPts(w / 2 - r, y0 + r, r, -90, 0, n), ...arcPts(w / 2 - r, y0 + h - r, r, 0, 90, n), ...arcPts(-w / 2 + r, y0 + h - r, r, 90, 180, n), ...arcPts(-w / 2 + r, y0 + r, r, 180, 270, n)];

function bus(b: Build, color: string, seed: number, lit: boolean): void {
  const m = COMMON(b), P = paint(b, color), W = 2.55, H = 2.75, L = 11.9, y0 = 0.34, zf = -L / 2, base = b.pal('#d9dad6', 0.4), inner = lit ? b.pal('#6b6a62', 0.8, 0, { color: '#ffe9c4', k: 0.55 }) : b.pal('#101214', 0.9);
  const head = lit ? b.pal('#ffffff', 0.1, 0, { color: '#fff1d6', k: 9 }) : m.lens;
  const gy0 = 1.18, gy1 = 2.46, doorZ = [zf + 0.75, zf + 6.0], doorW = 1.3, ax = [zf + 2.75, zf + 8.6];
  const lodPart = (lod: 0 | 1): void => {
    const n = lod ? 2 : 5;
    b.extrude(base, rrect(W, H, 0.16, n, y0), L, [0, 0, 0], { bevel: 0.07, smooth: 50 });
    b.shadow(false, () => {
      for (const sg of [1, -1]) {
        const x = sg * (W / 2 + 0.004), ry: P3 = [0, sg * 90, 0];
        b.plane(P, L - 0.2, 0.52, [x, 0.68, 0], ry); // lower livery band
        b.plane(m.seal, L - 0.5, gy1 - gy0 + 0.1, [x + sg * 0.002, (gy0 + gy1) / 2, 0.05], ry);
        const n1 = 7, w1 = (L - 0.7) / n1;
        for (let i = 0; i < n1; i++) { const z = zf + 0.4 + w1 * (i + 0.5); b.plane(lit ? inner : m.glass, w1 - 0.07, gy1 - gy0, [x + sg * 0.005, (gy0 + gy1) / 2, z], ry); if (!lod && i % 2) b.plane(m.black, w1 - 0.1, 0.03, [x + sg * 0.007, gy1 - 0.34, z], ry); }
        if (!lod) for (let i = 1; i < 10; i++) b.plane(m.cavity, 0.008, 0.78, [x + sg * 0.002, 0.8, zf + i * 1.19], ry);
        if (sg > 0) for (const z of doorZ) { // kerb side doors
          b.plane(m.black, doorW + 0.12, 2.12, [x + 0.006, 1.42, z + doorW / 2], ry);
          for (const k of [0.25, 0.75]) { b.plane(lit ? inner : m.glass, doorW / 2 - 0.1, 1.82, [x + 0.009, 1.46, z + doorW * k], ry); if (!lod) b.box(b.pal('#d8a21c', 0.4), [0.03, 1.1, 0.03], [x + 0.03, 1.3, z + doorW * (k < 0.5 ? 0.42 : 0.58)], { bevel: 0.012 }); }
        } else if (!lod) b.plane(b.art(`busad${seed % 3}`, 620, 130, (g, w, h) => {
          const c = [['#0f5d63', '#f3d9a4', 'NORDVIK COFFEE', 'roasted at sea level'], ['#d8432b', '#fff4e2', 'pelto', 'the slow lunch'], ['#20304f', '#9fd0ff', 'HALDEN RADIO', '96.4 all night']][seed % 3];
          g.fillStyle = c[0]; g.fillRect(0, 0, w, h); g.fillStyle = c[1]; g.globalAlpha = 0.16; g.beginPath(); g.arc(w * 0.88, h * 0.5, h * 0.9, 0, 7); g.fill(); g.globalAlpha = 1; g.textAlign = 'left'; g.font = '800 58px Georgia, serif'; g.fillText(c[2], 28, h * 0.42); g.font = '400 26px Arial, sans-serif'; g.fillText(c[3], 30, h * 0.78);
        }), 3.7, 0.52, [x - 0.004, 0.82, zf + 6.1], ry);
        for (const z of ax) { b.extrude(m.cavity, arcPts(0, 0, 0.57, -13, 193, lod ? 8 : 16), 0.012, [x + sg * 0.001, 0.48, z], { rot: [0, 90, 0] }); }
      }
      // front: one curved pane, destination display above it
      b.plane(m.seal, W - 0.22, 1.92, [0, 2.0, zf - 0.006], [0, 180, 0]); b.plane(m.glass, W - 0.32, 1.42, [0, 1.8, zf - 0.01], [0, 180, 0]);
      b.plane(b.art(`busdest${seed % 4}`, 420, 64, (g, w, h) => { g.fillStyle = '#050505'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffb52e'; g.font = '700 46px "Courier New", monospace'; g.fillText(`${[14, 27, 3, 61][seed % 4]} ${['HARBOUR', 'NORTH PARK', 'OLD TOWN', 'STADIUM'][seed % 4]}`, w / 2, h / 2 + 3); }, 'glow'), 1.7, 0.26, [0, 2.68, zf - 0.012], [0, 180, 0]);
      b.plane(P, W - 0.3, 0.5, [0, 0.68, zf - 0.008], [0, 180, 0]);
      for (const sg of [1, -1]) { b.box(m.black, [0.46, 0.2, 0.03], [sg * 0.92, 0.72, zf - 0.012], { bevel: 0.01 }); b.box(head, [0.17, 0.14, 0.03], [sg * 1.0, 0.72, zf - 0.022], { bevel: 0.012 }); b.box(m.lens, [0.17, 0.12, 0.03], [sg * 0.8, 0.72, zf - 0.02], { bevel: 0.012 }); b.box(m.red, [0.13, 0.42, 0.03], [sg * 1.08, 1.0, -zf + 0.008], { bevel: 0.01 }); b.box(m.amber, [0.13, 0.12, 0.03], [sg * 1.08, 1.32, -zf + 0.008], { bevel: 0.01 }); }
      b.plane(m.glass, 1.9, 0.8, [0, 2.1, -zf + 0.006], [0, 0, 0]);
      if (!lod) for (let i = 0; i < 9; i++) b.box(m.black, [1.7, 0.03, 0.025], [0, 0.72 + i * 0.075, -zf + 0.006]);
    });
    for (const sg of [1, -1]) { const mir: P3 = [sg * 1.36, 2.05, zf - 0.28]; b.tube(m.black, rounded([[sg * 1.12, 2.86, zf + 0.05], [sg * 1.3, 2.86, zf - 0.28], [mir[0], 2.3, mir[2]]], 0.14), 0.018, { seg: lod ? 4 : 7 }); b.box(m.black, [0.2, 0.42, 0.1], mir, { bevel: 0.035 }); }
    b.box(base, [1.7, 0.22, 2.2], [0, y0 + H + 0.1, 1.8], { bevel: 0.07 }); if (!lod) for (const z of [-3.2, -0.6, 4.2]) b.box(m.plate, [0.75, 0.05, 0.6], [0, y0 + H + 0.02, z], { bevel: 0.02 });
    for (const z of ax) for (const sg of [1, -1]) b.at([sg * (W / 2 - 0.13), 0.48, z], () => steelWheel(b, m, 0.48, 0.3, lod), [0, sg * 90, 0]);
    b.box(m.cavity, [W - 0.3, 0.12, L - 0.4], [0, 0.34, 0]);
  };
  b.lod(0, 45, () => lodPart(0)); b.lod(45, 1e9, () => lodPart(1));
  b.cbox('metal', [W, H, L], [0, y0 + H / 2, 0]);
}

function truck(b: Build, color: string, seed: number, kind: string): void {
  const m = COMMON(b), P = paint(b, color), W = 2.4, L = 7.6, zf = -L / 2, body = b.pal('#d6d7d4', 0.5), steel = b.pal('#5d6164', 0.5, 0.7), wr = 0.42;
  const cab: P2[] = [[0.1, 0.52], [0.02, 0.62], [0, 1.18], [0.05, 1.32], [0.42, 2.34], [0.56, 2.46], [1.72, 2.5], [1.8, 2.42], [1.82, 0.6], [1.7, 0.52]];
  const part = (lod: 0 | 1): void => {
    b.at([0, 0, zf], () => {
      b.extrude(P, cab, W - 0.1, [0, 0, 0], { rot: [0, -90, 0], bevel: 0.07, smooth: 35 });
      b.shadow(false, () => {
        for (const sg of [1, -1]) {
          const x = sg * ((W - 0.1) / 2 + 0.004);
          b.quad(m.glass, ...(sg > 0 ? [[x, 1.42, 1.3], [x, 1.42, 0.24], [x, 2.18, 0.52], [x, 2.18, 1.3]] : [[x, 1.42, 0.24], [x, 1.42, 1.3], [x, 2.18, 1.3], [x, 2.18, 0.52]]) as [P3, P3, P3, P3]);
          if (!lod) { b.tube(m.cavity, [[x, 0.62, 0.95], [x, 1.34, 0.2], [x, 1.42, 0.17], [x, 2.24, 0.48], [x, 2.24, 1.36], [x, 0.62, 1.36]], 0.007, { seg: 4 }); b.box(m.black, [0.03, 0.04, 0.2], [x + sg * 0.012, 1.24, 1.18], { bevel: 0.01 }); }
          b.box(m.black, [0.1, 0.38, 0.2], [sg * 1.36, 1.86, 0.18], { bevel: 0.03 }); b.tube(m.black, [[sg * 1.14, 2.16, 0.5], [sg * 1.33, 2.14, 0.24], [sg * 1.36, 1.9, 0.2]], 0.014, { seg: 5 });
          b.box(m.lens, [0.34, 0.16, 0.05], [sg * 0.9, 0.86, 0.0], { bevel: 0.015 }); b.box(m.amber, [0.1, 0.16, 0.06], [sg * 1.1, 0.86, 0.02], { bevel: 0.015 });
          b.extrude(m.cavity, arcPts(0, 0, 0.52, 11, 169, lod ? 8 : 14), 0.012, [x + sg * 0.001, wr, 1.12], { rot: [0, 90, 0] });
        }
        const s = Math.atan2(1.02, 0.37), cy = 1.83, cz = 0.232; b.at([0, cy, cz], () => { b.plane(m.seal, 2.16, 1.04, [0, 0, 0.006]); b.plane(m.glass, 2.04, 0.92, [0, 0, 0.01]); }, [(-(Math.PI / 2 - s) * 180) / Math.PI, 180, 0]);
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
    b.cyl(steel, 0.28, 0.85, [0.86, 0.68, -0.62], { rot: [90, 0, 0], seg: lod ? 10 : 18, bevel: 0.03 }); b.box(m.black, [0.4, 0.4, 0.6], [-0.86, 0.7, -0.6], { bevel: 0.03 });
  };
  b.lod(0, 40, () => part(0)); b.lod(40, 1e9, () => part(1));
  b.cbox('metal', [W, 2.0, 1.8], [0, 1.5, zf + 0.92]); b.cbox('metal', [W, kind === 'flatbed' ? 0.5 : 2.6, L - 1.9], [0, kind === 'flatbed' ? 1.1 : 2.12, 0.95]); b.cbox('metal', [2.2, 0.7, L - 0.6], [0, 0.6, 0]);
}

function caravan(b: Build, color: string): void {
  const m = COMMON(b), shell = b.pal('#e6e3da', 0.38), stripe = b.pal(color, 0.4), L = 4.6, W = 2.05, y0 = 0.42, alu = b.pal('#b9bcbe', 0.35, 0.85);
  const prof: P2[] = [...arcPts(0.34, y0 + 0.3, 0.3, 270, 180, 5), ...arcPts(0.62, 2.0, 0.62, 176, 98, 7), ...arcPts(L - 0.5, 2.1, 0.5, 82, 4, 7), ...arcPts(L - 0.28, y0 + 0.28, 0.28, 0, -90, 5)];
  const part = (lod: 0 | 1): void => b.at([0, 0, -L / 2], () => {
    b.extrude(shell, lod ? prof.filter((_, i) => i % 2 === 0) : prof, W, [0, 0, 0], { rot: [0, -90, 0], bevel: 0.045, smooth: 40 });
    b.shadow(false, () => {
      for (const sg of [1, -1]) {
        const x = sg * (W / 2 + 0.003), ry: P3 = [0, sg * 90, 0];
        b.plane(stripe, L - 0.3, 0.2, [x, 0.98, L / 2], ry); b.plane(b.pal('#8c8a82', 0.4), L - 0.24, 0.045, [x, 1.13, L / 2], ry);
        for (const [z, w] of sg > 0 ? [[0.95, 0.8], [3.6, 1.0]] : [[1.1, 1.0], [2.45, 0.7], [3.7, 0.9]]) { b.box(m.black, [0.03, 0.62, w + 0.06], [x, 1.62, z], { bevel: 0.012 }); b.box(m.glass, [0.034, 0.55, w], [x + sg * 0.004, 1.62, z], { bevel: 0.015 }); if (!lod) b.box(alu, [0.04, 0.012, w + 0.1], [x + sg * 0.01, 1.945, z]); }
        if (sg > 0) { b.box(alu, [0.02, 1.86, 0.72], [x, 1.42, 2.3], { bevel: 0.006 }); b.box(shell, [0.03, 1.8, 0.66], [x + 0.002, 1.42, 2.3], { bevel: 0.012 }); b.box(m.glass, [0.036, 0.42, 0.42], [x + 0.004, 1.85, 2.3], { bevel: 0.012 }); b.box(m.black, [0.03, 0.05, 0.12], [x + 0.03, 1.3, 2.54], { bevel: 0.01 }); if (!lod) b.box(b.pal('#5a5d60', 0.7, 0.5), [0.4, 0.05, 0.5], [x + 0.22, 0.24, 2.3], { bevel: 0.01 }); }
        b.extrude(m.cavity, arcPts(0, 0, 0.4, 13, 167, lod ? 8 : 14), 0.012, [x, 0.34, L * 0.54], { rot: [0, 90, 0] }); b.box(m.red, [0.1, 0.3, 0.05], [sg * 0.86, 0.92, L - 0.02], { bevel: 0.012 });
        if (!lod) b.tube(alu, prof.map(([q, y]): P3 => [x, y, q]), 0.012, { seg: 5 });
      }
      b.at([0, 1.7, 0.02], () => { b.box(m.black, [1.62, 0.62, 0.04], [0, 0, 0], { bevel: 0.015 }); b.box(m.glass, [1.52, 0.54, 0.05], [0, 0, 0], { bevel: 0.02 }); }, [2, 0, 0]); b.box(m.glass, [1.3, 0.5, 0.05], [0, 1.72, L - 0.015], { bevel: 0.02 });
    });
    for (const sg of [1, -1]) { b.at([sg * (W / 2 - 0.08), 0.33, L * 0.54], () => steelWheel(b, m, 0.33, 0.19, lod), [0, sg * 90, 0]); b.tube(m.disc, [[sg * 0.62, 0.42, 0.2], [0, 0.42, -0.95]], 0.03, { seg: 6 }); for (const z of [0.35, L - 0.35]) b.box(m.disc, [0.05, 0.42, 0.05], [sg * 0.75, 0.21, z]); }
    b.box(shell, [0.9, 0.5, 0.42], [0, 0.72, -0.28], { bevel: 0.05 }); b.cyl(m.disc, 0.035, 0.6, [0.12, 0.42, -0.72], { seg: 8 }); b.cyl(m.tyre, 0.1, 0.06, [0.12, 0.1, -0.72], { rot: [0, 0, 90], seg: 12 }); b.sphere(m.disc, 0.06, [0, 0.45, -1.0], { seg: 8 });
    b.box(b.pal('#cfcfca', 0.5), [0.5, 0.08, 0.5], [0, 2.63, 1.6], { bevel: 0.03 }); b.box(b.pal('#cfcfca', 0.5), [0.6, 0.18, 0.8], [0, 2.66, 3.1], { bevel: 0.06 }); b.box(m.cavity, [W - 0.2, 0.08, L - 0.5], [0, 0.42, L / 2]);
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
