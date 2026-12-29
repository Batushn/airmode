// Boats of the marina, light enough for a few hundred metres of pontoons: a cruising sloop, a motor cruiser with a flybridge, an open launch
// with an outboard and a rigid inflatable. Moored stern to the pontoon (+z), the bow on a line down to the mooring block, fenders on the
// quarters and the sides, two crossed lines to the cleats. Everything is drawn with the palette (one shared material) and has three levels.
// The waterline is y = 0.
import type { PrefabParams } from '../../core/types';
import { flag, num, str, type Build, type P2, type P3, type Surf } from '../../world/prefabs/urban/lib/build';
import { def, pBool, pNum, pSeed, pSel } from '../../world/prefabs/urban/lib/def';

const HULLS: Record<string, string> = { white: '#e3e2dc', cream: '#e2d9c3', navy: '#1f3049', green: '#2f4a3f', red: '#8a2f27', grey: '#9ea4a6', blue: '#3d6a8c', black: '#26292b' };
const COVERS: Record<string, string> = { navy: '#24385a', blue: '#3a6589', green: '#3d5a46', cream: '#cfc5ad', grey: '#6d7275', red: '#8e3a30' };
type Kind = 'sloop' | 'cruiser' | 'launch' | 'rib';
interface Hull { L: number; W: number; free: number; draft: number; sheer: number; stern: number; rake: number; full: number }
const HULL: Record<Kind, (L: number) => Hull> = {
  sloop: (L) => ({ L, W: 1.1 + L * 0.24, free: 0.55 + L * 0.05, draft: 0.45 + L * 0.03, sheer: 0.22, stern: 0.78, rake: 0.08 * L, full: 0.5 }),
  cruiser: (L) => ({ L, W: 1.2 + L * 0.26, free: 0.8 + L * 0.06, draft: 0.5 + L * 0.02, sheer: 0.3, stern: 0.92, rake: 0.1 * L, full: 0.8 }),
  launch: (L) => ({ L, W: 0.8 + L * 0.26, free: 0.55 + L * 0.03, draft: 0.25 + L * 0.02, sheer: 0.35, stern: 0.88, rake: 0.1 * L, full: 0.7 }),
  rib: (L) => ({ L, W: 1.0 + L * 0.27, free: 0.45, draft: 0.3, sheer: 0.15, stern: 0.95, rake: 0.07 * L, full: 0.75 }),
};
const beam = (h: Hull, u: number): number => (h.W / 2) * (u < 0.55 ? Math.sin(((u / 0.55) ** 0.8 * Math.PI) / 2) ** 0.9 : 1 - (1 - h.stern) * ((u - 0.55) / 0.45) ** 2);
const top = (h: Hull, u: number): number => h.free * (1 + h.sheer * (1 - u) ** 2.2);
const keel = (h: Hull, u: number): number => -h.draft * (0.3 + 0.7 * Math.min(1, u * 5) ** 0.6);
/** Point of the skin: u bow (0) to stern (1), q keel (0) to sheer (1), g side. */
function skin(h: Hull, u: number, q: number, g: number): P3 {
  const K = keel(h, u), T = top(h, u), e = 1.05 - 0.75 * h.full * Math.min(1, u * 2.4);
  return [g * beam(h, u) * q ** e, K + (T - K) * q, -h.L / 2 + u * h.L + h.rake * (1 - q) * Math.max(0, 1 - u * 3) ** 1.4];
}
/** q of the height y at u, for the bands of paint. */
const qAt = (h: Hull, u: number, y: number): number => Math.min(1, Math.max(0, (y - keel(h, u)) / (top(h, u) - keel(h, u))));

function hull(b: Build, h: Hull, paint: Surf, bottom: Surf, stripe: Surf, deck: Surf, nu: number, fine: boolean): void {
  const U = (u: number): number => u ** 1.25;
  const bands: [Surf, number, number, number][] = fine ? [[bottom, -9, 0, 2], [stripe, 0, 0.09, 1], [paint, 0.09, 9, 2]] : [[bottom, -9, 0.05, 1], [paint, 0.05, 9, 1]];
  for (const g of [-1, 1]) for (const [s, y0, y1, m] of bands) b.grid(s, nu, m, (uu, v) => { const u = U(g > 0 ? 1 - uu : uu), q0 = qAt(h, u, y0), q1 = qAt(h, u, y1); return skin(h, u, q0 + (q1 - q0) * v, g); });
  // Transom and deck
  const t: P2[] = []; for (let i = 0; i <= 8; i++) { const p = skin(h, 1, i / 8, -1); t.push([p[0], p[1]]); } for (let i = 8; i >= 0; i--) { const p = skin(h, 1, i / 8, 1); t.push([p[0], p[1]]); }
  b.extrude(paint, t, 0.03, [0, 0, h.L / 2 - 0.015]);
  b.grid(deck, 2, nu, (uu, v) => { const u = U(1 - v), p = skin(h, u, 1, 1); return [(uu * 2 - 1) * p[0] * 0.98, p[1] - 0.02 + 0.03 * h.W * (1 - (uu * 2 - 1) ** 2), p[2]]; });
}

function boat(b: Build, p: PrefabParams): void {
  const kind = str(p, 'kind', 'sloop') as Kind, L = num(p, 'length', 10), h = HULL[kind]?.(L) ?? HULL.sloop(L), r = b.rng;
  const col = HULLS[str(p, 'color', 'white')] ?? HULLS.white!, cov = COVERS[str(p, 'cover', 'navy')] ?? COVERS.navy!, lines = flag(p, 'lines', true);
  const gel = b.pal(col, 0.22), white = b.pal('#e6e5df', 0.3), bottom = b.pal(['#6e2a22', '#27313a', '#6b4a2a', '#3a3d34'][Math.floor(r() * 4)]!, 0.85), stripe = b.pal(col === HULLS.white || col === HULLS.cream ? cov : '#e3e2dc', 0.3);
  const teak = b.pal('#b59670', 0.8), dark = b.pal('#16191c', 0.1, 0.3), alu = b.pal('#c4c8ca', 0.3, 0.8), steel = b.pal('#d4d7d9', 0.2, 0.9), cover = b.pal(cov, 0.85), rope = b.pal('#d6d1c2', 0.85), black = b.pal('#1b1c1d', 0.6);
  const deck = kind === 'sloop' ? b.pal('#d3cec3', 0.75) : kind === 'rib' ? b.pal('#7c7f7c', 0.8) : white, T = top(h, 0.5), stern = skin(h, 1, 1, 1);
  const mz = -L * 0.08, mast = kind === 'sloop' ? L * 1.28 + 1 : 0;
  // Near: the whole boat
  b.lod(0, 70, () => {
    hull(b, h, gel, bottom, stripe, deck, 12, true);
    if (kind === 'sloop') {
      // coach roof with dark ports, cockpit coaming, the boom with its sail under a cover, rigging
      b.box(white, [h.W * 0.56, 0.42, L * 0.36], [0, T + 0.16, -L * 0.04], { bevel: 0.08 });
      for (const g of [-1, 1]) b.box(dark, [0.02, 0.12, L * 0.22], [g * h.W * 0.285, T + 0.24, -L * 0.04]);
      for (const g of [-1, 1]) b.box(white, [0.08, 0.28, L * 0.26], [g * h.W * 0.36, T + 0.12, L * 0.3]);
      b.box(teak, [h.W * 0.66, 0.03, L * 0.26], [0, top(h, 0.8) + 0.01, L * 0.3]);
      b.cyl(alu, 0.07, mast - T, [0, (mast + T) / 2, mz], { seg: 6 });
      b.box(alu, [h.W * 0.6, 0.04, 0.06], [0, T + mast * 0.42, mz]);
      b.cyl(cover, [0.17, 0.09], L * 0.38, [0, T + 0.95, mz + L * 0.19], { seg: 7, rot: [90, 0, 0] });
      b.ghost(() => b.shadow(false, () => {
        const stay = (a: P3, c: P3): void => b.tube(steel, [a, c], 0.008, { seg: 3, caps: false });
        stay([0, mast - 0.1, mz], [0, top(h, 0.02), -L / 2 + 0.05]); stay([0, mast, mz], [0, stern[1], L / 2 - 0.1]);
        for (const g of [-1, 1]) { stay([0, mast - 0.4, mz], [g * h.W * 0.3, T + mast * 0.42, mz]); stay([g * h.W * 0.3, T + mast * 0.42, mz], [g * beam(h, 0.45) * 0.95, top(h, 0.45), mz + 0.3]); }
        // furled genoa on the forestay
        b.tube(b.pal('#dedbd0', 0.8), [[0, top(h, 0.04) + 0.3, -L / 2 + 0.4], [0, mast * 0.86, mz - 0.25]], 0.05, { seg: 5 });
      }));
    } else if (kind === 'cruiser') {
      // saloon with its band of glass, the flybridge with a bimini, a radar arch
      const cz = -L * 0.02, cl = L * 0.5, ch = 1.05;
      b.box(white, [h.W * 0.82, ch, cl], [0, T + ch / 2, cz], { bevel: 0.08 });
      for (const g of [-1, 1]) b.box(dark, [0.02, 0.42, cl * 0.8], [g * h.W * 0.41, T + ch * 0.6, cz]);
      b.box(dark, [h.W * 0.7, 0.4, 0.02], [0, T + ch * 0.6, cz - cl / 2 - 0.005], { rot: [-25, 0, 0] });
      b.box(white, [h.W * 0.76, 0.12, cl * 0.75], [0, T + ch + 0.06, cz + cl * 0.08]);
      b.box(white, [h.W * 0.7, 0.45, 0.06], [0, T + ch + 0.34, cz - cl * 0.28]);
      for (const x of [-1, 1]) for (const z of [-0.15, 0.3]) b.cyl(steel, 0.02, 1.0, [x * h.W * 0.33, T + ch + 0.62, cz + cl * z], { seg: 4 });
      b.box(cover, [h.W * 0.72, 0.05, cl * 0.5], [0, T + ch + 1.13, cz + cl * 0.07]);
      b.box(white, [0.1, 0.9, 0.12], [-h.W * 0.3, T + ch + 0.5, cz + cl * 0.42]); b.box(white, [0.1, 0.9, 0.12], [h.W * 0.3, T + ch + 0.5, cz + cl * 0.42]); b.box(white, [h.W * 0.66, 0.1, 0.14], [0, T + ch + 0.95, cz + cl * 0.42]);
      b.cyl(white, [0.26, 0.24], 0.2, [0, T + ch + 1.1, cz + cl * 0.42], { seg: 8 });
      b.box(teak, [h.W * 0.8, 0.04, 0.5], [0, 0.32, L / 2 + 0.2]); // bathing platform
    } else if (kind === 'launch') {
      // open boat: console with a screen, a bench, the outboard on the transom
      b.box(white, [0.7, 0.85, 0.6], [0, T - 0.1, 0], { bevel: 0.05 }); b.box(dark, [0.66, 0.32, 0.02], [0, T + 0.48, -0.25], { rot: [-30, 0, 0] });
      b.box(cover, [h.W * 0.7, 0.4, 0.55], [0, T - 0.25, L * 0.22], { bevel: 0.06 });
      b.box(cover, [h.W * 0.6, 0.18, L * 0.28], [0, T - 0.05, -L * 0.26], { bevel: 0.05 });
      b.box(b.pal('#e5e4df', 0.35), [0.42, 0.62, 0.48], [0, top(h, 1) + 0.18, L / 2 + 0.25], { bevel: 0.08 }); b.box(black, [0.14, 0.75, 0.2], [0, top(h, 1) - 0.45, L / 2 + 0.3]);
    } else {
      // rigid inflatable: grey tubes along both sides and round the bow, console and seat
      const tubeS = b.pal(['#5c6266', '#3f4447', '#8a8f92'][Math.floor(r() * 3)]!, 0.75);
      const path: P3[] = []; for (let i = 0; i <= 10; i++) { const u = 1 - i / 10, s = skin(h, u, 1, -1); path.push([s[0] - 0.12, s[1] + 0.02, s[2]]); } for (let i = 1; i <= 10; i++) { const u = i / 10, s = skin(h, u, 1, 1); path.push([s[0] + 0.12, s[1] + 0.02, s[2]]); }
      b.tube(tubeS, path, 0.26, { seg: 8 });
      b.box(white, [0.6, 0.75, 0.5], [0, T + 0.25, 0], { bevel: 0.05 }); b.box(cover, [0.55, 0.45, 0.6], [0, T + 0.15, 0.75], { bevel: 0.08 });
      b.box(b.pal('#e5e4df', 0.35), [0.4, 0.6, 0.45], [0, top(h, 1) + 0.15, L / 2 + 0.25], { bevel: 0.08 });
    }
    // Fenders on the quarters and the sides, lines to the pontoon behind and down to the mooring block ahead
    b.ghost(() => b.shadow(false, () => {
      const fend = b.pal(['#e8e7e2', '#24385a', '#1d1e1f'][Math.floor(r() * 3)]!, 0.5);
      for (const g of [-1, 1]) for (const u of [0.88, 0.5]) { const s = skin(h, u, 0.75, g); b.cyl(fend, 0.11 + L * 0.006, 0.5 + L * 0.02, [s[0] + g * 0.13, s[1] - 0.2, s[2]], { seg: 7 }); b.tube(rope, [[s[0] + g * 0.13, s[1] + 0.07, s[2]], [s[0] * 0.95, top(h, u) + 0.02, s[2]]], 0.006, { seg: 3, caps: false }); }
      if (lines) {
        for (const g of [-1, 1]) b.tube(rope, [[g * stern[0] * 0.8, stern[1] + 0.05, L / 2 - 0.15], [-g * 0.9, 0.56, L / 2 + 0.5]], 0.012, { seg: 4, caps: false });
        b.tube(rope, [[0, top(h, 0.03), -L / 2 + 0.15], [0, top(h, 0.03) - 0.6, -L / 2 - 0.9], [0, -0.05, -L / 2 - 2.6]], 0.013, { seg: 4, caps: false });
      }
    }));
  });
  // Middle distance: the hull in a few strips, the house as boxes, the mast
  b.lod(70, 320, () => {
    hull(b, h, gel, bottom, stripe, deck, 6, false);
    if (kind === 'sloop') { b.box(white, [h.W * 0.56, 0.42, L * 0.36], [0, T + 0.16, -L * 0.04]); b.cyl(alu, 0.08, mast - T, [0, (mast + T) / 2, mz], { seg: 4 }); b.box(cover, [0.3, 0.26, L * 0.38], [0, T + 0.95, mz + L * 0.19]); }
    else if (kind === 'cruiser') { b.box(white, [h.W * 0.82, 1.05, L * 0.5], [0, T + 0.52, -L * 0.02]); b.box(dark, [h.W * 0.83, 0.4, L * 0.4], [0, T + 0.63, -L * 0.02]); b.box(cover, [h.W * 0.72, 0.6, L * 0.35], [0, T + 1.4, 0]); }
    else b.box(kind === 'rib' ? b.pal('#5c6266', 0.75) : cover, [h.W * 0.6, 0.4, L * 0.4], [0, T, 0]);
  });
  // Far: two boxes and the mast
  b.lod(320, Infinity, () => {
    b.box(gel, [h.W * 0.85, h.free + 0.2, L * 0.9], [0, h.free / 2 - 0.1, 0]);
    if (kind === 'sloop') b.cyl(alu, 0.09, mast, [0, mast / 2, mz], { seg: 3 });
    else if (kind === 'cruiser') b.box(white, [h.W * 0.8, 1.6, L * 0.5], [0, h.free + 0.7, 0]);
  });
  b.cbox('plastic', [h.W * 0.9, h.free + h.draft, L * 0.95], [0, (h.free - h.draft) / 2, 0]);
  if (kind === 'sloop') b.ccyl('metal', 0.12, mast - T, [0, (mast + T) / 2, mz]);
}

const sel = (o: Record<string, string>): Record<string, [string, string]> => Object.fromEntries(Object.keys(o).map((k) => [k, [k, k]]));
export const BOAT_PREFABS = [
  def('cs_boat', ['Moored boat', 'Bağlı tekne'], 'vehicle', [
    pSel('kind', ['Kind', 'Tür'], 'sloop', { sloop: ['Sailing yacht', 'Yelkenli'], cruiser: ['Motor cruiser', 'Motor yat'], launch: ['Open launch', 'Açık motorbot'], rib: ['Rigid inflatable', 'Şişme bot'] }),
    pNum('length', ['Length', 'Uzunluk'], 10, 4, 16, 0.5), pSel('color', ['Hull', 'Gövde'], 'white', sel(HULLS)), pSel('cover', ['Covers', 'Branda'], 'navy', sel(COVERS)), pBool('lines', ['Mooring lines', 'Halatlar'], true), pSeed(),
  ], boat, ['cascais', 'sea']),
];
