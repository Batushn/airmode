// The square itself: paving with its cut-outs, beds and palm pits, fountain, footbridge, tram, promenade, ferry pier, carts, pigeons.
import * as THREE from 'three';
import type { AtlasDraw } from '../../world/prefabs/urban/lib/atlas';
import type { Build, P2, P3, Surf } from '../../world/prefabs/urban/lib/build';
import { railing } from '../../world/prefabs/urban/lib/facade';
import { BACK, BEDS, BRIDGE, LANE, MANSION, NORTH, PARTERRE, PITS, QUAY, SQUARE, WATER_Y } from './plan';
import { masonry } from './stone';

type Rect = readonly [number, number, number, number];
const rect = ([x0, z0, x1, z1]: Rect): P2[] => [[x0, -z0], [x1, -z0], [x1, -z1], [x0, -z1]];
/** One quarter of the lawn around the tower. */
export function bed(q: number, g = 0): P2[] {
  const { r0, r1, gap } = BEDS, a = (r: number): number => Math.asin((gap + g) / r), out: P2[] = [], R0 = r0 + g, R1 = r1 - g, n = 14;
  for (let i = 0; i <= n; i++) { const t = a(R1) + ((Math.PI / 2 - 2 * a(R1)) * i) / n + (q * Math.PI) / 2; out.push([Math.cos(t) * R1, Math.sin(t) * R1]); }
  for (let i = n; i >= 0; i--) { const t = a(R0) + ((Math.PI / 2 - 2 * a(R0)) * i) / n + (q * Math.PI) / 2; out.push([Math.cos(t) * R0, Math.sin(t) * R0]); }
  return out;
}
const pitRing = (x: number, z: number, r: number, n = 20): P2[] => Array.from({ length: n }, (_, i): P2 => [x + Math.cos((i / n) * Math.PI * 2) * r, -z + Math.sin((i / n) * Math.PI * 2) * r]);

export function square(b: Build): void {
  const pavers = masonry(b, 'plaza', '#c0b4a3'), slabs = masonry(b, 'slabs', '#b7ab98'), kerb = masonry(b, 'kerb', '#cfc8ba'), iron = b.pal('#1b2422', 0.5, 0.6), earth = b.pal('#5a4733', 0.98);
  const { x0, x1, z0, z1, top } = SQUARE, H = 0.4, y = top - H / 2, up: P3 = [-90, 0, 0];
  // Everything that is paved in one height; lanes, alley and promenade in larger slabs
  const plates = (g: Build, a: Surf, c: Surf, holes: P2[][]): void => {
    g.extrude(a, rect([x0, z0, x1, z1]), H, [0, y, 0], { rot: up, caps: 2, holes });
    const lane: Rect[] = [[x1, LANE.z - 9, LANE.x1 + 24, LANE.z + 9], [BACK.x - 6, NORTH.z + 5, BACK.x + 6, LANE.z - 9], [x1, NORTH.z - 7, BACK.x + 20, NORTH.z + 5], [160, LANE.z + 9, 190, 60], [QUAY, -256, -98.2, 256]];
    for (const r of lane) g.extrude(c, rect(r), H, [0, y, 0], { rot: up, caps: 2 });
  };
  const holes = [0, 1, 2, 3].map((q) => bed(q)).concat(PARTERRE.map(rect), PITS.map(([x, z]) => pitRing(x, z, 0.95)));
  b.shadow(false, () => plates(b, pavers, slabs, holes)); b.cmesh('concrete', (g) => { const p = g.pal('#fff'); plates(g, p, p, []); });
  // Cycle path in the blue of the city
  b.shadow(false, () => { b.quad(b.pal('#3f8fb8', 0.85), [-98.2, 0.03, 256], [-95.6, 0.03, 256], [-95.6, 0.03, -256], [-98.2, 0.03, -256]); for (let z = -250; z < 250; z += 6) b.quad(b.pal('#e6e9e8', 0.8), [-96.95, 0.034, z + 1.6], [-96.85, 0.034, z + 1.6], [-96.85, 0.034, z], [-96.95, 0.034, z]); });
  // Kerbs, low cast iron around the lawns
  for (let q = 0; q < 4; q++) {
    b.extrude(kerb, bed(q, -0.16), 0.5, [0, -0.05, 0], { rot: up, caps: 2, holes: [bed(q, 0.02)] });
    const line = bed(q, 0.35).map(([x, v]): P3 => [x, 0, -v]); line.push(line[0]!);
    for (const [lo, hi] of [[0, 45], [45, 160]] as const) b.lod(lo, hi, () => { for (const h of [0.2, 0.52]) b.tube(iron, line.map(([x, , z]): P3 => [x, h, z]), 0.014, { seg: lo ? 3 : 6 }); });
    // Bars of 14 mm are thinner than a texel of the shadow map: only the rails throw shadow
    b.lod(0, 45, () => b.shadow(false, () => { for (let i = 0; i + 1 < line.length; i++) { const a = line[i]!, c = line[i + 1]!, L = Math.hypot(c[0] - a[0], c[2] - a[2]), n = Math.max(1, Math.round(L / 0.2)); for (let k = 0; k < n; k++) { const t = k / n, x = a[0] + (c[0] - a[0]) * t, z = a[2] + (c[2] - a[2]) * t; b.box(iron, [0.014, k ? 0.34 : 0.62, 0.014], [x, k ? 0.36 : 0.31, z], { skip: 'yY' }); } } }));
  }
  for (const r of PARTERRE) b.extrude(kerb, rect([r[0] - 0.16, r[1] - 0.16, r[2] + 0.16, r[3] + 0.16]), 0.5, [0, -0.05, 0], { rot: up, caps: 2, holes: [rect(r)], bevel: 0.02 });
  // Kerbs around the palms and along the water are a hand high: their shadow is not worth a pass over all of them
  b.shadow(false, () => { for (const [x, z] of PITS) { b.extrude(kerb, pitRing(x, z, 1.12), 0.5, [0, -0.04, 0], { rot: up, caps: 2, holes: [pitRing(x, z, 0.94)], smooth: 60 }); b.extrude(earth, pitRing(x, z, 0.96), 0.1, [0, 0.05, 0], { rot: up, caps: 2 }); } });
  // Quay: a wall down to the water with its kerb stones, bollards, ladders
  const conc = b.tex('concrete_wall_008', { tint: '#a9a294' }), weed = b.tex('concrete_moss', { tint: '#5c6650' });
  b.quad(conc, [QUAY, WATER_Y + 0.35, -256], [QUAY, WATER_Y + 0.35, 256], [QUAY, 0, 256], [QUAY, 0, -256]); b.quad(weed, [QUAY - 0.02, -5, -256], [QUAY - 0.02, -5, 256], [QUAY - 0.02, WATER_Y + 0.4, 256], [QUAY - 0.02, WATER_Y + 0.4, -256]);
  b.cbox('concrete', [0.6, 5, 512], [QUAY + 0.3, -2.45, 0]);
  b.shadow(false, () => { for (let z = -255; z < 256; z += 3) b.box(kerb, [0.7, 0.3, 2.97], [QUAY + 0.3, 0.02, z + 1.5], { skip: 'yzZ', tone: 0.8 + 0.2 * b.rng() }); });
  for (let z = -240; z < 250; z += 15) { b.lathe(iron, [[0.17, 0.1], [0.14, 0.2], [0.12, 0.42], [0.2, 0.5], [0.2, 0.56], [0, 0.62]], [QUAY + 0.75, 0.06, z], { seg: 9 }); b.ccyl('metal', 0.17, 0.6, [QUAY + 0.75, 0.36, z]); }
  // A row of low jets between lawn and square
  const basin = b.pal('#3e4a4c', 0.2);
  b.box(kerb, [1.9, 0.18, 46], [-44.6, 0.1, 0], { bevel: 0.03, skip: 'y' }); b.quad(basin, [-45.2, 0.195, 22.6], [-44, 0.195, 22.6], [-44, 0.195, -22.6], [-45.2, 0.195, -22.6]);
}

/** Water of the fountain: every jet breathes a little. */
export function jets(b: Build): void {
  const w = b.plain({ color: '#dfeaf0', roughness: 0.25, transparent: true, opacity: 0.5 });
  for (let g = 0; g < 3; g++) b.node((t, m) => { const s = 0.86 + 0.12 * Math.sin(t * 1.7 + g * 2.1) + 0.04 * Math.sin(t * 7.3 + g); m.makeScale(1, s, 1); }, () => b.shadow(false, () => { for (let i = g; i < 15; i += 3) { const z = -21 + i * 3; b.lathe(w, [[0.018, 0], [0.026, 0.9], [0.045, 1.5], [0.07, 1.68], [0.04, 1.8], [0, 1.82]], [0, 0, z], { seg: 7, sharp: 90 }); for (let k = 0; k < 5; k++) { const a = k * 1.257 + i, r = 0.16 + 0.05 * (k % 3); b.tube(w, Array.from({ length: 6 }, (_, n): P3 => { const t = n / 5; return [Math.cos(a) * r * t, 1.75 - 0.25 * k * 0.4 - 1.5 * t * t, z + Math.sin(a) * r * t]; }), 0.012, { seg: 4 }); } b.lathe(w, [[0.5, 0.015], [0.1, 0.05]], [0, 0, z], { seg: 10 }); } }));
}

// ───────── footbridge

export const deckY = (x: number): number => 0.1 + BRIDGE.rise * (1 - ((2 * x) / BRIDGE.length) ** 2);
/** Along x, centred. Two yellow box arches carry a deck of planks; the ends are steps. */
export function footbridge(b: Build): void {
  const { length: L, width: W } = BRIDGE, yellow = b.pal('#d9a21f', 0.45, 0.1), steel = b.pal('#8c9296', 0.45, 0.7), dark = b.pal('#50565a', 0.5, 0.5), wood = b.tuv('wood_floor_deck', { tint: '#b89a78' }), conc = b.tex('concrete_wall_008', { tint: '#c2bbac' });
  const n = 44, X = (i: number): number => -L / 2 + (L * i) / n;
  const steps = (g: Build, s: Surf, fine: boolean): void => { const d = 0.36; for (let x = -L / 2; x < L / 2 - 0.01; x += fine ? d : 1.5) { const w = fine ? d : 1.5, y = deckY(x + w / 2); g.box(s, [w + 0.02, 0.12, W], [x + w / 2, y - 0.06, 0], fine ? { grain: 2 } : { rot: [0, 0, (Math.atan(((-8 * BRIDGE.rise) / L ** 2) * (x + w / 2)) * 180) / Math.PI] }); } };
  b.lod(0, 70, () => steps(b, wood, true)); b.lod(70, 1e9, () => steps(b, wood, false));
  for (const q of [-1, 1]) {
    const z = q * (W / 2 + 0.2), rib = (g: Build, s: Surf, m: number): void => { for (let i = 0; i < m; i++) { const a = -L / 2 + 1 + ((L - 2) * i) / m, c = -L / 2 + 1 + ((L - 2) * (i + 1)) / m, d = (x: number): number => 0.55 + 0.45 * (Math.abs(x) / (L / 2)) ** 2, y0 = deckY(a) + 0.12, y1 = deckY(c) + 0.12, u = 0.17;
      g.quad(s, [a, y0 - d(a), z + u], [c, y1 - d(c), z + u], [c, y1, z + u], [a, y0, z + u]); g.quad(s, [c, y1 - d(c), z - u], [a, y0 - d(a), z - u], [a, y0, z - u], [c, y1, z - u]); g.quad(s, [a, y0, z + u], [c, y1, z + u], [c, y1, z - u], [a, y0, z - u]); g.quad(s, [a, y0 - d(a), z - u], [c, y1 - d(c), z - u], [c, y1 - d(c), z + u], [a, y0 - d(a), z + u]); } };
    rib(b, yellow, 40); b.cmesh('metal', (g) => rib(g, g.pal('#fff'), 16));
    // Handrail with thin wires, leaning a little outwards
    const at = (i: number, h: number): P3 => [X(i), deckY(X(i)) + h, z + q * h * 0.12];
    const rail = (seg: number): void => { b.tube(steel, Array.from({ length: n + 1 }, (_, i) => at(i, 1.14)), 0.035, { seg }); };
    b.lod(0, 90, () => { rail(8); for (const h of [0.3, 0.5, 0.7, 0.9]) b.tube(steel, Array.from({ length: n + 1 }, (_, i) => at(i, h)), 0.007, { seg: 3 }); for (let i = 0; i <= n; i++) { const p = at(i, 0.6); b.box(dark, [0.05, 1.14, 0.03], p, { rot: [q * 6.8, 0, 0] }); } }); b.lod(90, 1e9, () => { rail(3); for (let i = 0; i <= n; i += 2) b.box(dark, [0.06, 1.14, 0.04], at(i, 0.6)); });
    for (let i = 0; i < n; i += 2) b.cbox('metal', [L / n * 2 + 0.05, 1.14, 0.05], [(X(i) + X(i + 2)) / 2, (deckY(X(i)) + deckY(X(i + 2))) / 2 + 0.6, z + q * 0.07], [0, 0, (Math.atan2(deckY(X(i + 2)) - deckY(X(i)), (2 * L) / n) * 180) / Math.PI]);
  }
  for (let x = -L / 2 + 3; x < L / 2 - 2; x += 3) b.box(dark, [0.14, 0.22, W + 0.2], [x, deckY(x) - 0.26, 0]);
  b.cmesh('wood', (g) => { const p = g.pal('#fff'); for (let i = 0; i < 24; i++) { const a = -L / 2 + (L * i) / 24, c = a + L / 24, h = W / 2; g.quad(p, [a, deckY(a), h], [c, deckY(c), h], [c, deckY(c), -h], [a, deckY(a), -h]); g.quad(p, [a, deckY(a) - 0.4, -h], [c, deckY(c) - 0.4, -h], [c, deckY(c) - 0.4, h], [a, deckY(a) - 0.4, h]); } });
  for (const q of [-1, 1]) b.box(conc, [3.4, 1.6, W + 1.6], [q * (L / 2 - 1.4), 0.1, 0], { bevel: 0.05, c: 'concrete' });
  b.opening([2, 3.1, 0], [15, 5.2]); b.opening([-12, 2.7, 0], [7.4, 4.4]);
}

// ───────── tram

const TRAM_HALF = 252;
export function tramLine(b: Build): void {
  const rail = b.pal('#8a8580', 0.35, 0.8), conc = b.tex('concrete_floor_worn_001', { tint: '#a8a197' }), dark = b.pal('#3a4146', 0.5, 0.5), wire = b.pal('#1b1c1d', 0.6, 0.4), kerb = b.tex('concrete_wall_008', { tint: '#c4bdb0' }), H = TRAM_HALF;
  b.shadow(false, () => { for (const x of [-1.7, 1.7]) for (const g of [-0.72, 0.72]) { b.box(conc, [0.34, 0.1, 2 * H], [x + g, 0.0, 0], { skip: 'yzZ' }); b.box(rail, [0.07, 0.1, 2 * H], [x + g, 0.035, 0], { skip: 'yzZ' }); } });
  for (const x of [-4.55, 4.55]) b.box(kerb, [0.2, 0.3, 2 * H], [x, 0, 0], { skip: 'y' });
  // Pink crossings like on the shore road
  for (const z of [-30, 30]) b.box(masonry(b, 'pavers', '#c79a88'), [8.9, 0.1, 6], [0, 0.002, z], { skip: 'y' });
  for (let z = -240; z <= 240; z += 30) {
    if (z !== 0) { b.cyl(dark, [0.13, 0.09], 7.4, [0, 3.7, z], { seg: 10, c: 'metal' }); for (const q of [-1, 1]) { b.tube(dark, [[0, 5.9, z], [q * 3.1, 5.9, z]], 0.035, { seg: 5 }); b.tube(dark, [[0, 6.9, z], [q * 3, 5.94, z]], 0.016, { seg: 4 }); b.tube(dark, [[q * 1.7, 5.9, z], [q * 1.7, 5.4, z]], 0.02, { seg: 4 }); } }
  }
  b.shadow(false, () => { for (const x of [-1.7, 1.7]) b.tube(wire, Array.from({ length: 35 }, (_, i): P3 => [x, 5.4 - (i % 2 ? 0.05 : 0), -H + (i * 2 * H) / 34]), 0.012, { seg: 3 }); });
  // Stop: a platform on both sides
  for (const q of [-1, 1]) {
    b.box(conc, [2.6, 0.34, 34], [q * 4.45, 0.14, 6], { skip: 'y', c: 'concrete', bevel: 0.02 }); b.box(b.pal('#d8b13a', 0.8), [0.3, 0.01, 34], [q * 3.45, 0.316, 6], { skip: 'yxXzZ' });
    if (q > 0) continue;
    for (const z of [-1, 13]) b.at([-4.9, 0.31, z], () => { const glass = b.pal('#7fa2a8', 0.06, 0.1), wood = b.pal('#8a6a48', 0.7); for (const u of [-2.9, 0, 2.9]) b.box(dark, [0.1, 2.5, 0.1], [-0.55, 1.25, u]); b.box(b.pal('#e8ebea', 0.4), [2.0, 0.12, 6.6], [0.15, 2.56, 0], { rot: [0, 0, 3], bevel: 0.03, c: 'metal' }); for (const u of [-1.45, 1.45]) b.frame(dark, 2.8, 2.1, 0.05, 0.03, [-0.56, 1.25, u], { rot: [0, 90, 0], outer: true, back: true }); b.box(glass, [0.02, 0.5, 5.6], [-0.55, 0.75, 0]); b.box(wood, [0.42, 0.06, 4.6], [-0.2, 0.46, 0]); for (const u of [-1.9, 0, 1.9]) b.box(dark, [0.3, 0.44, 0.05], [-0.2, 0.22, u]); b.cbox('glass', [0.08, 2.5, 6], [-0.55, 1.25, 0]); b.plane(b.art('kk_stop', 420, 60, (g, w, h) => { g.fillStyle = '#12777f'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = `600 ${h * 0.62}px Arial, sans-serif`; g.fillText('KONAK', w / 2, h * 0.52); }), 3, 0.42, [-0.49, 2.2, 0], [0, 90, 0]); });
  }
}
/** Low-floor tram of five parts, runs to and fro on its own track. */
export function tram(b: Build, phase: number): void {
  const white = b.pal('#eef0ee', 0.25, 0.05), turq = b.pal('#1a98a6', 0.28, 0.05), glass = b.pal('#10181c', 0.06, 0.4), grey = b.pal('#3a3f43', 0.6, 0.2), lamp = b.pal('#fff6dd', 0.3, 0, { color: '#fff0cc', k: 3 }), W = 1.32, len = 32.4, travel = 420;
  const v = 9, ride = travel / v, stop = 9, cyc = 2 * (ride + stop), ease = (u: number): number => { const e = 0.08; return u < e ? (u * u) / (2 * e) / (1 - e) : u > 1 - e ? 1 - ((1 - u) ** 2) / (2 * e) / (1 - e) : (u - e / 2) / (1 - e); };
  b.node((t, m) => { const q = (((t + phase * cyc) % cyc) + cyc) % cyc, z = q < ride ? ease(q / ride) : q < ride + stop ? 1 : q < 2 * ride + stop ? 1 - ease((q - ride - stop) / ride) : 0; m.makeTranslation(0, 0, (z - 0.5) * travel); }, () => {
    const prof: P2[] = [[-W + 0.06, 0.32], [W - 0.06, 0.32], [W, 0.9], [W, 2.5], [W - 0.14, 3.12], [W - 0.45, 3.3], [-W + 0.45, 3.3], [-W + 0.14, 3.12], [-W, 2.5], [-W, 0.9]];
    for (let i = 0; i < 5; i++) {
      const end = i === 0 || i === 4, L = 6.2, z = (i - 2) * 6.5;
      b.extrude(white, prof, L, [0, 0, z], { bevel: 0.05 }); b.box(grey, [2.3, 2.6, 0.34], [0, 1.8, z + 3.25]); b.box(grey, [1.9, 0.34, L - 0.8], [0, 3.42, z], { bevel: 0.06 });
      for (const q of [-1, 1]) { b.box(glass, [0.03, 1.12, L - 0.3], [q * (W + 0.005), 1.92, z]); b.box(turq, [0.03, 0.34, L - 0.1], [q * (W - 0.002), 0.62, z]); b.box(turq, [0.03, 0.1, L - 0.1], [q * (W + 0.002), 2.62, z]); if (i % 2) for (const u of [-1.4, 1.4]) { b.frame(turq, 1.34, 2.2, 0.06, 0.02, [q * (W + 0.015), 1.5, z + u], { rot: [0, q * 90, 0] }); b.box(glass, [0.03, 2, 1.2], [q * (W + 0.008), 1.5, z + u]); } }
      if (end) { const q = i ? 1 : -1, z1 = z + (q * L) / 2; b.at([0, 0, z1], () => { b.extrude(white, [[0, 0.32], [0.9, 0.4], [1.02, 0.95], [0.28, 3.1], [0, 3.3]], 2.4, [0, 0, 0], { rot: [0, -90, 0], bevel: 0.12 }); b.quad(glass, [-1.0, 1.25, 0.985], [1.0, 1.25, 0.985], [0.94, 2.95, 0.4], [-0.94, 2.95, 0.4]); for (const u of [-0.85, 0.85]) b.box(lamp, [0.28, 0.1, 0.04], [u, 0.88, 1.03]); b.box(turq, [2.3, 0.2, 0.03], [0, 0.6, 0.99]); }, [0, q > 0 ? 0 : 180, 0]); }
    }
    b.tube(grey, [[0, 3.5, 0.2], [0, 4.5, 1.1], [0, 5.36, 0.1]], 0.03, { seg: 5 }); b.box(grey, [1.5, 0.05, 0.12], [0, 5.38, 0.1]);
    b.cbox('metal', [2 * W, 3.3, len + 1.6], [0, 1.95, 0]);
  });
}

// ───────── ferry pier and ferries

export function pierHall(b: Build): void {
  const conc = b.tex('concrete_floor_worn_001', { tint: '#c0b8a8' }), wall = b.tex('concrete_wall_008', { tint: '#fffaf0', variation: 0.15 }), trim = b.pal('#e9e4d8', 0.8), side = b.tex('concrete_wall_008', { tint: '#989184' }), roof = b.tex('clay_roof_tiles_02', { tint: '#dd9c7c' }), blue = b.pal('#1d5f8c', 0.4, 0.1), glass = b.pal('#152026', 0.06, 0.4), iron = b.pal('#24292c', 0.5, 0.6), L = 72, D = 18;
  // Jetty on piles, x from 0 (quay) to -72
  b.box(conc, [L, 0.7, D], [-L / 2, -0.29, 0], { c: 'concrete', bevel: 0.04 }); for (let x = -4; x > -L; x -= 6) for (const z of [-7.6, -2.6, 2.6, 7.6]) b.cyl(side, 0.38, 5, [x, -2.9, z], { seg: 10, caps: 0, c: 'concrete' });
  for (const z of [-9.1, 9.1]) for (let x = -5; x > -L; x -= 5) { b.lathe(b.pal('#141414', 0.9), [[0.2, -0.3], [0.34, -0.2], [0.34, 0.2], [0.2, 0.3]], [x, -0.35, z], { seg: 12, rot: [90, 0, 0] }); }
  // Hall: an open passage with arches through the middle
  const x0 = -46, x1 = -12, h = 4.7, d = 11, arch = (x: number, w: number, y: number): P2[] => [[x - w / 2, 0.02], [x + w / 2, 0.02], ...Array.from({ length: 13 }, (_, i): P2 => { const a = (i / 12) * Math.PI; return [x + (Math.cos(a) * w) / 2, y - w / 2 + (Math.sin(a) * w) / 2]; })];
  const gates: P2[][] = [], cx = (x0 + x1) / 2; gates.push(arch(0, 4.2, 4.1)); const wins = [-14.6, -11.2, -7.8, -4.6, 4.6, 7.8, 11.2, 14.6].map((x) => arch(x, 1.9, 3.3));
  b.at([cx, 0.06, 0], () => {
    const W = x1 - x0, body = (g: Build, s: Surf, holes: P2[][]): void => { for (const q of [-1, 1]) g.extrude(s, [[-W / 2, 0], [W / 2, 0], [W / 2, h], [-W / 2, h]], 0.4, [0, 0, q * (d / 2 - 0.2)], { holes }); for (const x of [-W / 2 + 0.2, W / 2 - 0.2]) g.box(s, [0.4, h, d - 0.8], [x, h / 2, 0]); for (const x of [-2.6, 2.6]) g.box(s, [0.3, h, d - 0.8], [x, h / 2, 0]); };
    body(b, wall, [gates[0]!, ...wins]); b.cmesh('concrete', (g) => { const p = g.pal('#fff'); body(g, p, [gates[0]!]); });
    for (const q of [-1, 1]) for (const w of wins) { b.extrude(glass, w, 0.05, [0, 0, q * (d / 2 - 0.25)]); const x = (w[0]![0] + w[1]![0]) / 2; for (const u of [-0.32, 0.32]) b.box(blue, [0.06, 3.1, 0.08], [x + u, 1.6, q * (d / 2 - 0.2)]); b.box(blue, [1.9, 0.08, 0.08], [x, 2.35, q * (d / 2 - 0.2)]); }
    for (const q of [-1, 1]) { b.box(trim, [W + 0.1, 0.5, 0.1], [0, 0.25, q * (d / 2 + 0.03)], { skip: 'y' }); b.box(trim, [W + 0.2, 0.18, 0.2], [0, 3.62, q * (d / 2 + 0.05)]); for (const x of [-16.6, -12.9, -9.5, -6.2, -2.7, 2.7, 6.2, 9.5, 12.9, 16.6]) b.box(trim, [0.5, h, 0.16], [x, h / 2, q * (d / 2 + 0.06)]); }
    b.quad(b.pal('#d9d2c2', 0.9), [-2.5, h - 0.1, -d / 2], [2.5, h - 0.1, -d / 2], [2.5, h - 0.1, d / 2], [-2.5, h - 0.1, d / 2]);
    b.box(wall, [W + 0.5, 0.3, d + 0.5], [0, h + 0.1, 0]); const e = 1, X = W / 2 + e, Z = d / 2 + e, y = h + 0.2, r = 2.6; b.quad(roof, [-X, y, Z], [X, y, Z], [X - Z, y + r, 0], [-X + Z, y + r, 0]); b.quad(roof, [X, y, -Z], [-X, y, -Z], [-X + Z, y + r, 0], [X - Z, y + r, 0]);
    for (const q of [-1, 1]) { const n = Math.hypot(r, Z); b.mesh(roof, [q * X, y, q * Z, q * X, y, -q * Z, q * (X - Z), y + r, 0], [(q * r) / n, Z / n, 0, (q * r) / n, Z / n, 0, (q * r) / n, Z / n, 0], [0, 1, 2]); } b.quad(b.pal('#cfc8b8', 0.9), [-X, y, -Z], [X, y, -Z], [X, y, Z], [-X, y, Z]);
    b.cmesh('brick', (g) => { const p = g.pal('#fff'); g.quad(p, [-X, y, Z], [X, y, Z], [X - Z, y + r, 0], [-X + Z, y + r, 0]); g.quad(p, [X, y, -Z], [-X, y, -Z], [-X + Z, y + r, 0], [X - Z, y + r, 0]); g.box(p, [2 * X, 0.1, 2 * Z], [0, y - 0.05, 0]); });
    for (const q of [-1, 1]) b.plane(b.art('kk_pier', 620, 70, (g, w, k) => { g.fillStyle = '#1d5f8c'; g.fillRect(0, 0, w, k); g.fillStyle = '#fff'; g.font = `700 ${k * 0.62}px Georgia, serif`; g.fillText('KONAK İSKELESİ', w / 2, k * 0.53); }), 6.4, 0.72, [0, h - 0.3, q * (d / 2 + 0.03)], [0, q > 0 ? 0 : 180, 0]);
    b.opening([0, 2.1, 0], [4.1, 3.9]);
  });
  for (const z of [-8.7, 8.7]) for (const [a, c] of [[-0.5, -20], [-34, -71.5]] as const) railing(b, iron, [[a, 0.06, z], [c, 0.06, z]], 1.05, { style: 'rails' });
}

const hull = (b: Build, s: Surf, L: number, B: number, y0: number, y1: number, grow: number): void => {
  const half = (u: number): number => { const t = Math.abs(u); return (B / 2) * (u > 0 ? 1 - Math.max(0, (t - 0.45) / 0.55) ** 2.2 : 1 - 0.45 * Math.max(0, (t - 0.6) / 0.4) ** 2); };
  for (const q of [-1, 1]) b.grid(s, 28, 4, (u, v) => { const k = (u * 2 - 1) * q, w = half(k) * (1 - grow * (1 - v) * (0.3 + 0.7 * Math.abs(k))), sheer = 0.75 * k * k * (k > 0 ? 1 : 0.4); return [k * (L / 2), y0 + (y1 + sheer - y0) * v, q * w]; });
};
/** Crescent and star after the law of 1983, for flags that are seen from afar. */
export const crescent: AtlasDraw = (g, w, h) => { g.fillStyle = '#c8141d'; g.fillRect(0, 0, w, h); const c = (x: number, r: number, k: string): void => { g.fillStyle = k; g.beginPath(); g.arc(x * h, h / 2, r * h, 0, 7); g.fill(); }; c(0.5, 0.25, '#fff'); c(0.5625, 0.2, '#c8141d'); g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = Math.PI + (i * Math.PI) / 5, r = (i % 2 ? 0.048 : 0.125) * h; g.lineTo(0.8208 * h + Math.cos(a) * r, h / 2 + Math.sin(a) * r); } g.fill(); };
const windows: AtlasDraw = (g, w, h) => { g.fillStyle = '#eceae0'; g.fillRect(0, 0, w, h); for (let i = 0; i < 12; i++) { g.fillStyle = '#1a262c'; g.fillRect((i + 0.16) * (w / 12), h * 0.24, (w / 12) * 0.68, h * 0.42); g.fillStyle = 'rgba(180,205,215,0.25)'; g.fillRect((i + 0.16) * (w / 12), h * 0.24, (w / 12) * 0.68, h * 0.14); } g.fillStyle = '#8a4d26'; g.fillRect(0, h * 0.8, w, h * 0.05); };
/** Old city ferry: black hull, white decks, yellow funnel. Bow towards +x, water at y 0. `sail` lets it cross the gulf. */
export function ferry(b: Build, sail: number): void {
  const L = 38, B = 8.6, black = b.pal('#16191c', 0.45), red = b.pal('#7c2a20', 0.6), white = b.pal('#ece9df', 0.4), wood = b.pal('#8a5a34', 0.6), yellow = b.pal('#e0a51e', 0.4), glass = b.pal('#152026', 0.06, 0.4), iron = b.pal('#d9d8d2', 0.5, 0.3), win = b.art('kk_ferry', 480, 72, windows, 'gloss');
  const draw = (): void => {
    hull(b, red, L, B, -1.2, 0.35, 0.35); hull(b, black, L, B, 0.3, 1.5, 0.08); hull(b, white, L * 1.002, B * 1.01, 1.45, 1.95, 0);
    b.extrude(wood, [[-18, -3.6], [-14, -4.25], [8, -4.25], [14, -3.2], [18.6, -0.4], [18.6, 0.4], [14, 3.2], [8, 4.25], [-14, 4.25], [-18, 3.6]], 0.12, [0, 1.6, 0], { rot: [-90, 0, 0] });
    const cabin = (x0: number, x1: number, w: number, y: number, h: number): void => { const l = x1 - x0, x = (x0 + x1) / 2; for (const q of [-1, 1]) for (let k = 0, n = Math.round(l / 8); k < n; k++) b.plane(win, l / n, h, [x0 + (k + 0.5) * (l / n), y + h / 2, (q * w) / 2], [0, q > 0 ? 0 : 180, 0]); for (const q of [-1, 1]) b.plane(win, w, h, [x + (q * l) / 2, y + h / 2, 0], [0, q * 90, 0], [0, 0, 0.6, 0, 0.6, 1, 0, 1]); };
    cabin(-14, 11, 7.3, 1.66, 2.3); b.box(white, [31, 0.14, 8.5], [-2.5, 4.03, 0], { bevel: 0.03 }); cabin(-11.5, 6.5, 5.6, 4.1, 2.2); b.box(white, [24, 0.12, 7.6], [-2.6, 6.36, 0], { bevel: 0.03 });
    for (const q of [-1, 1]) { for (let x = -17; x <= 12.5; x += 2.95) b.cyl(iron, 0.04, 2.3, [x, 5.2, q * 3.95], { seg: 5 }); for (const h of [0.35, 0.7, 1.05]) b.tube(iron, [[-17.6, 4.1 + h, q * 4.1], [12.6, 4.1 + h, q * 4.1]], 0.02, { seg: 4 }); for (const x of [-12, -6, 2]) b.box(yellow, [2.2, 0.5, 0.7], [x, 6.8, q * 2.9], { bevel: 0.15 }); }
    b.box(white, [3.6, 2.1, 4.2], [7.6, 7.4, 0], { bevel: 0.05 }); b.box(glass, [3.66, 0.8, 4.26], [7.6, 7.75, 0]); b.box(white, [4.4, 0.1, 5], [7.7, 8.5, 0]);
    b.lathe(yellow, [[1.15, 6.4], [1.05, 9.3]], [-2.4, 0, 0], { seg: 20 }); b.lathe(black, [[1.08, 9.3], [1.04, 10.1], [0.8, 10.1], [0.8, 9.6]], [-2.4, 0, 0], { seg: 20 }); b.box(b.pal('#c4161c', 0.5), [0.02, 0.9, 0.9], [-2.4, 8, 1.13], { rot: [0, 90, 0] });
    b.cyl(iron, [0.09, 0.05], 5.4, [4.4, 9, 0], { seg: 6 }); for (const q of [0, 180]) b.plane(b.art('kk_tc', 240, 160, crescent), 1.4, 0.94, [-18.9, 4.7, q ? -0.01 : 0.01], [0, q, 0]); b.cyl(iron, 0.03, 2.6, [-18.2, 3.9, 0], { seg: 5 });
    b.cbox('metal', [32, 3.6, 8.2], [-2.5, 0.4, 0]); b.cbox('metal', [3.4, 3.2, 5], [15.1, 0.4, 0]); b.cbox('metal', [2, 3.2, 1.8], [17.6, 0.4, 0]); b.cbox('metal', [27, 2.1, 7.4], [-1.5, 3.05, 0]); b.cbox('metal', [24, 2.4, 6.6], [-2.6, 5.2, 0]); b.ccyl('metal', 1.15, 4, [-2.4, 8.2, 0]); b.cbox('metal', [3.8, 2.2, 4.4], [7.6, 7.45, 0]);
  };
  const up = new THREE.Matrix4(), rot = new THREE.Euler();
  if (!sail) { b.node((t, m) => { m.makeRotationFromEuler(rot.set(Math.sin(t * 0.6) * 0.008, 0, Math.sin(t * 0.43) * 0.004)); m.setPosition(0, Math.sin(t * 0.52) * 0.05, 0); }, draw); return; }
  // An ellipse between the two shores, 5 m/s
  const A = sail, C = sail * 0.42, w = 5 / ((A + C) * 0.75);
  b.node((t, m) => { const a = t * w + 2.2; up.makeTranslation(Math.cos(a) * C, Math.sin(t * 0.5) * 0.06, Math.sin(a) * A); m.makeRotationY(Math.atan2(-Math.cos(a) * A, -Math.sin(a) * C)); m.premultiply(up); }, () => { draw(); b.shadow(false, () => { const foam = b.plain({ color: '#dfe8e8', roughness: 0.8, transparent: true, opacity: 0.3 }); for (const q of [-1, 1]) b.quad(foam, [17, 0.1, q * 0.3], [17, 0.1, q * 0.9], [-46, 0.1, q * 13], [-46, 0.1, q * 8.5]); for (const q of [-1, 1]) b.quad(foam, [-46, 0.1, q * 8.5], [-46, 0.1, q * 13], [17, 0.1, q * 0.9], [17, 0.1, q * 0.3]); }); });
}

// ───────── small things

/** Lamp of the square: dark post, funnel of glass. */
export function lamp(b: Build): void {
  const iron = b.pal('#22282a', 0.5, 0.55), milk = b.pal('#e9e6da', 0.35);
  b.lod(0, 40, () => b.lathe(iron, [[0.2, 0], [0.2, 0.12], [0.13, 0.2], [0.1, 0.9], [0.12, 0.96], [0.06, 1.05], [0.05, 4.2], [0.09, 4.26], [0.05, 4.4], [0.1, 4.5]], [0, 0, 0], { seg: 12 })); b.lod(40, 1e9, () => b.lathe(iron, [[0.19, 0], [0.1, 0.9], [0.055, 1.05], [0.055, 4.4], [0.1, 4.5]], [0, 0, 0], { seg: 5, sharp: 80 })); b.lathe(milk, [[0.09, 4.5], [0.2, 4.95], [0.24, 5.05]], [0, 0, 0], { seg: 8, sharp: 80 }); b.lathe(iron, [[0.25, 5.04], [0.27, 5.08], [0.1, 5.2], [0.03, 5.26], [0, 5.36]], [0, 0, 0], { seg: 8, sharp: 60 }); b.ccyl('metal', 0.14, 5.3, [0, 2.65, 0]);
}
/** Seller of gevrek, the rings of bread with sesame that other towns call simit. */
export function cart(b: Build, word: string, color: string): void {
  const red = b.pal(color, 0.4), white = b.pal('#ece8dc', 0.5), glass = b.plain({ color: '#cfe0e4', roughness: 0.05, transparent: true, opacity: 0.25 }), iron = b.pal('#2b2f31', 0.4, 0.7), bread = b.pal('#a8652a', 0.85), chrome = b.pal('#c4c8ca', 0.2, 0.9);
  b.box(red, [1.7, 0.62, 0.86], [0, 0.72, 0], { bevel: 0.03, c: 'wood' }); b.box(white, [1.76, 0.05, 0.92], [0, 1.05, 0], { bevel: 0.01 }); for (const q of [-1, 1]) b.plane(b.art(`kk_cart_${word}`, 300, 96, (g, w, h) => { g.fillStyle = color; g.fillRect(0, 0, w, h); g.strokeStyle = '#f0d9a0'; g.lineWidth = 4; g.strokeRect(7, 7, w - 14, h - 14); g.fillStyle = '#fbf0d2'; g.font = `700 ${h * 0.5}px Georgia, serif`; g.fillText(word, w / 2, h * 0.53); }), 1.55, 0.5, [0, 0.72, q * 0.435], [0, q > 0 ? 0 : 180, 0]);
  for (const x of [-0.82, 0.82]) for (const z of [-0.4, 0.4]) b.box(chrome, [0.03, 0.75, 0.03], [x, 1.45, z]); b.shadow(false, () => { for (const z of [-0.4, 0.4]) b.plane(glass, 1.62, 0.72, [0, 1.44, z], [0, z > 0 ? 0 : 180, 0]); });
  b.box(red, [1.86, 0.08, 1.02], [0, 1.86, 0], { bevel: 0.02 }); b.cbox('glass', [1.7, 0.8, 0.86], [0, 1.45, 0]);
  b.lod(45, 1e9, () => b.box(bread, [1.45, 0.05, 0.5], [0, 1.1, -0.04])); b.lod(0, 45, () => b.shadow(false, () => { for (let i = 0; i < 26; i++) b.lathe(bread, [[0.055, 0], [0.075, 0.02], [0.1, 0.02], [0.115, 0], [0.1, -0.018], [0.075, -0.018], [0.055, 0]], [-0.66 + (i % 7) * 0.22, 1.11 + 0.035 * Math.floor(i / 14) + b.rng() * 0.01, -0.2 + (Math.floor(i / 7) % 2) * 0.32], { seg: 10, sharp: 90, tone: 0.8 + 0.35 * b.rng(), rot: [b.rng() * 10, 0, 0] }); }));
  for (const q of [-1, 1]) { b.at([-0.45, 0.3, q * 0.5], () => { b.lathe(iron, [[0.27, -0.02], [0.3, -0.02], [0.3, 0.02], [0.27, 0.02], [0.27, -0.02]], [0, 0, 0], { rot: [90, 0, 0], seg: 20 }); for (let i = 0; i < 4; i++) b.box(iron, [0.56, 0.015, 0.015], [0, 0, 0], { rot: [0, 0, i * 45] }); }); b.tube(iron, [[0.8, 0.85, q * 0.36], [1.25, 0.95, q * 0.34]], 0.018); } b.box(iron, [0.05, 0.42, 0.7], [0.7, 0.21, 0]);
}
/** Balloon seller: a bunch above a weighted pole. */
export function balloons(b: Build): void {
  const c = ['#d8232a', '#f2b90f', '#2a7fc9', '#e86aa6', '#3aa655', '#f07b1c', '#f3f1ea']; b.box(b.pal('#6a5238', 0.8), [0.4, 0.12, 0.4], [0, 0.06, 0]); b.cyl(b.pal('#777', 0.5, 0.5), 0.012, 1.5, [0, 0.8, 0], { seg: 5 });
  b.node((t, m) => { m.makeRotationFromEuler(new THREE.Euler(0.03 * Math.sin(t * 1.3), 0, -0.13 - 0.05 * Math.sin(t * 0.9))); m.setPosition(0, 1.5, 0); }, () => { for (let i = 0; i < 19; i++) { const a = i * 2.4, r = 0.5 * Math.sqrt(i / 19), y = 1.1 + 0.55 * Math.sqrt(1 - i / 19) + (i % 3) * 0.12, p: P3 = [Math.cos(a) * r, y, Math.sin(a) * r]; b.sphere(b.pal(c[i % 7]!, 0.22), [0.13, 0.16, 0.13], p, { seg: 10 }); b.tube(b.pal('#ddd', 0.8), [[0, 0, 0], p], 0.002, { seg: 3 }); } });
}

const bird = (b: Build, k: number, fly: boolean, fine: boolean): void => {
  const c = ['#6d747c', '#5a6068', '#8a8f94', '#7a6a60', '#d5d5d2'][k % 5]!, body = b.pal(c, 0.8), neck = b.pal(k % 5 === 4 ? '#c9c9c6' : '#3f4f52', 0.45, 0.2), wing = b.pal(k % 5 === 4 ? '#c0c0bd' : '#a3a8ac', 0.85), leg = b.pal('#b4553f', 0.8), dark = b.pal('#2a2d31', 0.8);
  if (fly) { b.sphere(body, [0.055, 0.05, 0.14], [0, 0, 0], { seg: 6 }); for (const q of [-1, 1]) { b.quad(wing, [0, 0.02, 0.07], [q * 0.17, 0.09, 0.09], [q * 0.17, 0.09, -0.05], [0, 0.02, -0.07]); b.quad(wing, [0, 0.02, -0.07], [q * 0.17, 0.09, -0.05], [q * 0.17, 0.09, 0.09], [0, 0.02, 0.07]); b.quad(dark, [q * 0.17, 0.09, 0.09], [q * 0.34, 0.12, -0.02], [q * 0.32, 0.12, -0.08], [q * 0.17, 0.09, -0.05]); b.quad(dark, [q * 0.17, 0.09, -0.05], [q * 0.32, 0.12, -0.08], [q * 0.34, 0.12, -0.02], [q * 0.17, 0.09, 0.09]); } return; }
  const peck = k % 3 === 0; b.sphere(body, [0.055, 0.06, 0.115], [0, 0.12, 0], { seg: fine ? 9 : 5, rot: [peck ? 14 : -14, 0, 0] });
  const hy = peck ? 0.09 : 0.215, hz = peck ? 0.15 : 0.1; b.tube(neck, [[0, 0.15, 0.06], [0, (0.15 + hy) / 2 + 0.01, (0.06 + hz) / 2 + 0.01], [0, hy, hz]], 0.028, { seg: fine ? 7 : 4 });
  if (fine) { b.sphere(neck, [0.026, 0.027, 0.032], [0, hy, hz], { seg: 7 }); b.box(dark, [0.008, 0.008, 0.026], [0, hy - (peck ? 0.02 : 0.003), hz + 0.036]); for (const q of [-1, 1]) { b.sphere(wing, [0.02, 0.045, 0.1], [q * 0.046, 0.13, -0.015], { seg: 7, rot: [-8, 0, 0] }); b.box(leg, [0.007, 0.07, 0.007], [q * 0.02, 0.035, 0.0]); b.box(leg, [0.02, 0.006, 0.04], [q * 0.02, 0.004, 0.012]); } }
  b.box(dark, [0.05, 0.012, 0.09], [0, peck ? 0.15 : 0.095, -0.13], { rot: [peck ? 14 : -14, 0, 0] });
};
/** Pigeons on the ground, denser towards the middle. */
export function pigeons(b: Build, n: number, r: number): void {
  const at = Array.from({ length: n }, (_, i) => ({ a: b.rng() * 6.283, d: r * b.rng() ** 0.8, yaw: b.rng() * 360, k: i, s: 0.92 + 0.2 * b.rng() }));
  for (const [lo, hi] of [[0, 7], [7, 70]] as const) b.lod(lo, hi, () => at.forEach((q) => b.at([Math.cos(q.a) * q.d, 0, Math.sin(q.a) * q.d], () => bird(b, q.k, false, !lo), [0, q.yaw, 0], q.s * 1.15)));
}
/** A flock that circles. */
export function flock(b: Build, n: number, r: number, h: number, speed: number, big: boolean): void {
  const at = Array.from({ length: n }, (): P3 => [r + (b.rng() - 0.5) * 6, h + (b.rng() - 0.5) * 3, (b.rng() - 0.5) * 9]), e = new THREE.Euler();
  for (let g = 0; g < 2; g++) b.node((t, m) => { m.makeRotationFromEuler(e.set(0.05 * Math.sin(t * 0.3), -(t * speed) / r + g * 0.12, 0.05 * Math.sin(t * 0.23))); m.setPosition(0, Math.sin(t * 0.5 + g) * 1.2, 0); }, () => b.ghost(() => at.forEach((p, i) => { if (i % 2 === g) b.at(p, () => { if (big) { const w = b.pal('#e9ebea', 0.7), t = b.pal('#8b9499', 0.7); b.sphere(w, [0.06, 0.06, 0.2], [0, 0, 0], { seg: 6 }); for (const q of [-1, 1]) for (const s of [1, -1]) { const f = (c: Surf, x: P3[]): void => (s > 0 ? b.quad(c, x[0]!, x[1]!, x[2]!, x[3]!) : b.quad(c, x[3]!, x[2]!, x[1]!, x[0]!)); f(t, [[0, 0.03, 0.08], [q * 0.28, 0.14, 0.1], [q * 0.28, 0.14, -0.04], [0, 0.03, -0.08]]); f(t, [[q * 0.28, 0.14, 0.1], [q * 0.62, 0.09, -0.08], [q * 0.6, 0.09, -0.12], [q * 0.28, 0.14, -0.04]]); } } else bird(b, i, true, false); }, [0, 0, (i % 5) * 4 - 26]); })));
}
export { MANSION };
