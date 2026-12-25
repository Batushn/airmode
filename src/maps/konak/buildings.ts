// The two neighbours of the tower: the Yalı Mosque (1755) and the Governor's Mansion (1872).
import type { AtlasDraw } from '../../world/prefabs/urban/lib/atlas';
import type { Build, P2, P3, Surf } from '../../world/prefabs/urban/lib/build';
import { railing } from '../../world/prefabs/urban/lib/facade';
import { ceramic } from '../../world/prefabs/indoor/lib/ceramic';
import { MANSION } from './plan';
import { masonry } from './stone';
import { cap, oct, sides } from './tower';

// ───────── Yalı Mosque

const SIDE = 4.36, WIDE = SIDE * (1 + Math.SQRT2), EAVES = 5.35;
/** Tile panel around a window: tulips, carnations and rosettes on white, blue border. */
const iznik: AtlasDraw = (g, w, h) => {
  const b = w * 0.13, BLUE = '#1c3f94', TURQ = '#2a9fb0', RED = '#a8402c', GREEN = '#3d7f5c';
  g.fillStyle = '#e9ecea'; g.fillRect(0, 0, w, h);
  const flower = (x: number, y: number, r: number, k: number): void => {
    g.save(); g.translate(x, y); const n = k % 2 ? 8 : 6;
    for (let i = 0; i < n; i++) { g.save(); g.rotate((i / n) * Math.PI * 2); g.fillStyle = k % 3 === 0 ? RED : BLUE; g.beginPath(); g.ellipse(0, -r * 0.62, r * 0.26, r * 0.4, 0, 0, 7); g.fill(); g.fillStyle = TURQ; g.beginPath(); g.ellipse(0, -r * 0.6, r * 0.11, r * 0.22, 0, 0, 7); g.fill(); g.restore(); }
    g.fillStyle = k % 2 ? '#d9a53a' : RED; g.beginPath(); g.arc(0, 0, r * 0.26, 0, 7); g.fill(); g.restore();
  };
  const leaf = (x: number, y: number, a: number, l: number, c: string): void => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -l * 0.3, l, 0); g.quadraticCurveTo(l * 0.5, l * 0.12, 0, 0); g.fill(); g.restore(); };
  // Border: a wave of leaves with a flower in every bend
  const run = (x0: number, y0: number, x1: number, y1: number, n: number): void => { const L = Math.hypot(x1 - x0, y1 - y0), u = (x1 - x0) / L, v = (y1 - y0) / L; g.strokeStyle = BLUE; g.lineWidth = b * 0.07; g.beginPath(); for (let i = 0; i <= n * 8; i++) { const s = (i / (n * 8)) * L, q = Math.sin((i / 8) * Math.PI) * b * 0.24; g.lineTo(x0 + u * s - v * q, y0 + v * s + u * q); } g.stroke(); for (let i = 0; i < n; i++) { const s = ((i + 0.5) / n) * L, q = (i % 2 ? 1 : -1) * b * -0.05, x = x0 + u * s - v * q, y = y0 + v * s + u * q; flower(x, y, b * 0.31, i); leaf(x + u * b * 0.34, y + v * b * 0.34, Math.atan2(v, u) + 0.6, b * 0.42, TURQ); leaf(x - u * b * 0.34, y - v * b * 0.34, Math.atan2(v, u) + 3.7, b * 0.42, GREEN); } };
  run(b * 0.55, b, b * 0.55, h - b, 13); run(w - b * 0.55, b, w - b * 0.55, h - b, 13); run(b, h - b * 0.55, w - b, h - b * 0.55, 7);
  // Broad blue leaves between the flowers, so that the panel reads as blue from the square
  for (let i = 0; i < 26; i++) for (const s of [0, 1]) { const y = b + ((h - 2 * b) * (i + 0.5)) / 26; leaf(s ? w - b * 0.5 : b * 0.5, y, (i % 2 ? 1 : -1) * 0.7 + (i % 4 > 1 ? Math.PI : 0), b * 0.62, i % 3 ? BLUE : TURQ); }
  for (let i = 0; i < 14; i++) leaf(b + ((w - 2 * b) * (i + 0.5)) / 14, h - b * 0.55, (i % 2 ? 1 : -1) * 0.8 + (i % 4 > 1 ? Math.PI : 0), b * 0.6, i % 3 ? BLUE : TURQ);
  // Spandrels above the arch
  for (const s of [-1, 1]) { g.save(); g.translate(w / 2, 0); g.scale(s, 1); for (let i = 0; i < 34; i++) { const u = ((i * 0.618) % 1), v = ((i * 0.382 + 0.2) % 1), x = w * (0.04 + 0.32 * u), y = h * (0.03 + (0.02 + 0.22 * u) * v); leaf(x, y, i * 2.4, w * (0.07 + 0.05 * ((i * 0.27) % 1)), i % 4 === 3 ? TURQ : BLUE); } g.restore(); }
  for (const s of [-1, 1]) { g.save(); g.translate(w / 2, 0); g.scale(s, 1); flower(w * 0.27, h * 0.09, w * 0.075, 1); flower(w * 0.1, h * 0.045, w * 0.045, 0); flower(w * 0.36, h * 0.2, w * 0.05, 3); for (let i = 0; i < 11; i++) { const t = i / 10, x = w * (0.05 + 0.34 * t), y = h * (0.03 + 0.2 * t * t); leaf(x, y, 0.5 + 2 * Math.sin(i * 2.1), w * 0.075, [TURQ, BLUE, GREEN][i % 3]!); } g.restore(); }
  g.strokeStyle = BLUE; g.lineWidth = w * 0.014; g.strokeRect(w * 0.008, w * 0.008, w * 0.984, h - w * 0.016); g.lineWidth = w * 0.006; g.strokeRect(b * 1.06, b * 0.2, w - b * 2.12, h - b * 1.26);
  // Glaze joints
  g.strokeStyle = 'rgba(60,70,80,0.28)'; g.lineWidth = 1; for (let x = 0; x < w; x += w / 10) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += w / 10) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
};
const lunette: AtlasDraw = (g, w, h) => {
  g.fillStyle = '#3b9fb4'; g.fillRect(0, 0, w, h); g.lineWidth = w * 0.02;
  for (const [c, k] of [['#1d3f8f', 1.15], ['#e6ecea', 0.8]] as const) { g.strokeStyle = c; for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { g.beginPath(); for (let t = 0; t <= 1.001; t += 0.05) { const a = t * 5.2 + i, r = w * 0.1 * k * (1 - t * 0.85); g.lineTo(w / 2 + s * (w * (0.06 + i * 0.09) + Math.cos(a) * r), h * (0.84 - 0.09 * ((i * 2) % 5)) - Math.sin(a) * r * 0.9); } g.stroke(); } }
};
const PTS = (n: number, h: number, seg = 12): P2[] => Array.from({ length: seg + 1 }, (_, i) => { const t = i / seg, u = 1 - Math.abs(2 * t - 1); return [(t < 0.5 ? -1 : 1) * n * Math.cos((u * Math.PI) / 2) ** 0.75, h * Math.sin((u * Math.PI) / 2) ** 0.95]; });

export function mosque(b: Build): void {
  const wall = masonry(b, 'courses', '#cbbda4'), basalt = b.pal('#4a4542', 0.85), marble = masonry(b, 'marble', '#ebe7de'), stone = masonry(b, 'ashlar', '#9c8c76'), lead = b.pal('#77757a', 0.55, 0.35), seam = b.pal('#66646a', 0.5, 0.4), brick = b.pal('#83604f', 0.9), iron = b.pal('#17191b', 0.5, 0.6), wood = b.pal('#7a4526', 0.6), dark = b.pal('#0e0d0c', 0.6), gold = b.pal('#8a7a4a', 0.4, 0.8);
  const ring = oct(WIDE, SIDE), far = 45;
  const body = (g: Build, w: Surf): void => { sides(g, ring, (n) => g.quad(w, [-n / 2, -0.2, 0], [n / 2, -0.2, 0], [n / 2, EAVES - 0.35, 0], [-n / 2, EAVES - 0.35, 0])); };
  body(b, wall);
  sides(b, oct(WIDE, SIDE, 0.07), (n) => b.quad(basalt, [-n / 2, -0.2, 0], [n / 2, -0.2, 0], [n / 2, 0.42, -0.02], [-n / 2, 0.42, -0.02]));
  // Eaves: three rows of brick, one of them set on its corners
  for (const [g0, y] of [[0.05, EAVES - 0.35], [0.12, EAVES - 0.22], [0.2, EAVES - 0.1]] as const) { const r = oct(WIDE, SIDE, g0); sides(b, r, (n) => { b.quad(brick, [-n / 2, y, 0], [n / 2, y, 0], [n / 2, y + 0.12, 0], [-n / 2, y + 0.12, 0], { tone: 0.9 + g0 }); b.quad(brick, [-n / 2, y, -0.12], [n / 2, y, -0.12], [n / 2, y, 0], [-n / 2, y, 0], { tone: 0.6 }); }); }
  b.lod(0, far, () => sides(b, oct(WIDE, SIDE, 0.05), (n) => { const k = Math.round(n / 0.17); for (let i = 0; i < k; i++) b.box(brick, [0.09, 0.09, 0.09], [-n / 2 + (i + 0.5) * (n / k), EAVES - 0.28, 0.02], { rot: [0, 45, 0], skip: 'zyY' }); }));
  // Lead roof: a skirt and the dome with standing seams
  const R = WIDE / 2 - 0.35, dome: P2[] = Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * (Math.PI / 2); return [R * Math.cos(a) ** 0.94, EAVES + 0.12 + 2.95 * Math.sin(a)]; });
  { const r = oct(WIDE, SIDE, 0.3), q = oct(WIDE, SIDE, -0.5); r.forEach((p, i) => { const j = (i + 1) % 8; b.quad(lead, [p[0], EAVES + 0.02, p[1]], [r[j]![0], EAVES + 0.02, r[j]![1]], [q[j]![0], EAVES + 0.2, q[j]![1]], [q[i]![0], EAVES + 0.2, q[i]![1]]); }); cap(b, brick, r, EAVES + 0.02, false); }
  b.lathe(lead, dome, [0, 0, 0], { seg: 40, sharp: 80 });
  b.lod(0, far, () => b.shadow(false, () => { for (let i = 0; i < 40; i++) b.at([0, 0, 0], () => { for (let j = 0; j < 9; j++) { const [r0, y0] = dome[j]!, [r1, y1] = dome[j + 1]!; b.box(seam, [0.045, 0.06, Math.hypot(r1 - r0, y1 - y0) + 0.02], [0, (y0 + y1) / 2, (r0 + r1) / 2], { rot: [(Math.atan2(y1 - y0, r0 - r1) * 180) / Math.PI, 0, 0], skip: 'zZy' }); } }, [0, i * 9, 0]); }));
  b.lathe(gold, [[0.12, 0], [0.05, 0.12], [0.13, 0.24], [0.05, 0.36], [0.1, 0.46], [0.03, 0.56], [0.02, 0.8]], [0, EAVES + 3.05, 0], { seg: 12, sharp: 70 }); b.lathe(gold, [[0.13, -0.02], [0.16, 0], [0.13, 0.02]], [0, EAVES + 4, 0], { rot: [90, 0, 0], seg: 18 });
  // Sides: door in the west, prayer niche to the south-east, windows in tile frames
  sides(b, ring, (_n, i) => {
    if (i === 3) { // niche
      const p: P2[] = Array.from({ length: 7 }, (_, k) => { const a = (k / 6) * Math.PI; return [Math.cos(a) * 1.15, Math.sin(a) * 1.0]; });
      for (let k = 0; k < 6; k++) b.quad(wall, [p[k + 1]![0], 0, p[k + 1]![1]], [p[k]![0], 0, p[k]![1]], [p[k]![0], 3.5, p[k]![1]], [p[k + 1]![0], 3.5, p[k + 1]![1]].map(Number) as P3);
      b.lathe(lead, [[1.28, 3.45], [1.24, 3.56], [0.8, 4.15], [0.3, 4.5], [0, 4.56]], [0, 0, 0], { seg: 18, arc: [-90, 90], sharp: 60 }); return;
    }
    if (i === 6) { // door
      b.quad(ceramic(b, '#2b8a88', 'square'), [-1.55, 0.75, 0.012], [1.55, 0.75, 0.012], [1.55, 4.75, 0.012], [-1.55, 4.75, 0.012]); b.frame(b.pal('#1c2f7a', 0.3), 3.16, 4.06, 0.05, 0.03, [0, 2.75, 0]);
      for (const q of [-1, 1]) { b.box(marble, [0.42, 3.1, 0.22], [q * 0.92, 1.55, 0.1], { bevel: 0.03, skip: 'z' }); b.box(marble, [0.24, 0.34, 0.27], [q * 0.92, 0.17, 0.12], { bevel: 0.02 }); }
      b.box(marble, [2.4, 0.42, 0.24], [0, 3.3, 0.11], { bevel: 0.03, skip: 'z' }); b.box(marble, [2.66, 0.14, 0.38], [0, 3.58, 0.16], { bevel: 0.03 });
      b.extrude(marble, [[-1.33, 3.64], [1.33, 3.64], [1.33, 4.1], [1.12, 3.86], [0.7, 3.98], [0.44, 4.2], [0.26, 4.42], [0, 4.72], [-0.26, 4.42], [-0.44, 4.2], [-0.7, 3.98], [-1.12, 3.86], [-1.33, 4.1]], 0.1, [0, 0, 0.12], { bevel: 0.015 });
      b.extrude(marble, [[-0.72, 2.25], ...PTS(0.62, 0.42).map(([x, y]): P2 => [x, y + 2.25]), [0.72, 2.25], [0.72, 3.12], [-0.72, 3.12]], 0.14, [0, 0, 0.07]); b.quad(dark, [-0.72, 0, 0.055], [0.72, 0, 0.055], [0.72, 2.7, 0.055], [-0.72, 2.7, 0.055]);
      b.box(b.pal('#1d2624', 0.5), [0.66, 2.5, 0.06], [-0.36, 1.25, 0.075]); for (let k = 0; k < 3; k++) b.box(marble, [2.3 - k * 0.25, 0.14, 1.1 - k * 0.3], [0, 0.07 + k * 0.14 - 0.0, 0.55 - k * 0.15]); return;
    }
    const W = 2.42, H = 4.1, y0 = 0.72; b.quad(b.art('kk_iznik', 460, 780, iznik, 'gloss'), [-W / 2, y0, 0.02], [W / 2, y0, 0.02], [W / 2, y0 + H, 0.02], [-W / 2, y0 + H, 0.02]);
    // Marble frame with a pointed head
    const out: P2[] = [[-0.86, 1.05], ...PTS(0.86, 0.95).map(([x, y]): P2 => [x, y + 3.35]), [0.86, 1.05]], win: P2[] = [[-0.6, 1.33], [0.6, 1.33], [0.6, 3.02], [-0.6, 3.02]], head: P2[] = PTS(0.6, 0.66).map(([x, y]): P2 => [x, y + 3.24]);
    b.extrude(marble, out, 0.12, [0, 0, 0.07], { holes: [win, head], caps: 2, bevel: 0.012 }); b.plane(b.art('kk_lunette', 300, 170, lunette, 'gloss'), 1.22, 0.68, [0, 3.57, 0.03]);
    b.quad(dark, [-0.6, 1.33, 0.024], [0.6, 1.33, 0.024], [0.6, 3.02, 0.024], [-0.6, 3.02, 0.024]);
    b.lod(0, far, () => { for (const x of [-0.3, 0, 0.3]) b.box(wood, [0.06, 1.69, 0.03], [x, 2.175, 0.045], { skip: 'zyY' }); for (let k = 0; k < 8; k++) b.box(iron, [0.016, 1.69, 0.016], [-0.52 + k * 0.149, 2.175, 0.09]); for (let k = 0; k < 11; k++) b.box(iron, [1.2, 0.016, 0.016], [0, 1.4 + k * 0.155, 0.09]); });
  });
  // Minaret left of the door
  const mx = -WIDE / 2 + 0.55, mz = -4.05;
  b.at([mx, 0, mz], () => {
    b.lathe(stone, [[1.36, -0.2], [1.36, 3.2], [1.18, 4.1], [1.16, 4.7], [0.98, 5.6]], [0, 0, 0], { seg: 8, flat: true, rot: [0, 22.5, 0] });
    b.lathe(stone, [[0.92, 5.6], [0.86, 12.4]], [0, 0, 0], { seg: 20, flat: true }); b.lathe(marble, [[1.0, 5.5], [1.02, 5.6], [1.0, 5.72], [0.92, 5.74]], [0, 0, 0], { seg: 20 });
    // Balcony on rows of niches
    b.lathe(stone, [[0.86, 12.4], [1.0, 12.75], [1.02, 12.8], [1.2, 13.2], [1.22, 13.26], [1.46, 13.62], [1.5, 13.7], [1.5, 13.82], [0.7, 13.82]], [0, 0, 0], { seg: 20, flat: true, tone: 0.86 });
    b.lod(0, far, () => { for (const [r, y, n] of [[1.02, 12.72, 16], [1.2, 13.12, 20], [1.42, 13.5, 24]] as const) for (let i = 0; i < n; i++) b.at([0, 0, 0], () => b.box(stone, [0.13, 0.3, 0.16], [0, y, r - 0.02], { rot: [28, 0, 0], bevel: 0.03 }), [0, (i * 360) / n, 0]); });
    for (let i = 0; i < 12; i++) b.at([0, 0, 0], () => { b.box(stone, [0.74, 0.82, 0.07], [0, 14.23, 1.38], { tone: 0.95 }); b.box(stone, [0.1, 0.94, 0.12], [0.38, 14.28, 1.37]); b.lod(0, far, () => { for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) b.box(dark, [0.09, 0.1, 0.01], [u * 0.19, 14.2 + v * 0.2, 1.418], { rot: [0, 0, 45], skip: 'zxXyY' }); }); }, [0, i * 30, 0]);
    b.lathe(stone, [[0.78, 13.8], [0.76, 17.5]], [0, 0, 0], { seg: 20, flat: true }); b.lathe(stone, [[0.76, 17.5], [0.92, 17.72], [0.92, 17.86]], [0, 0, 0], { seg: 20 }); for (let i = 0; i < 10; i++) b.at([0, 0, 0], () => b.box(b.pal('#1e8f97', 0.3), [0.16, 0.22, 0.02], [0, 17.3, 0.77]), [0, i * 36, 0]);
    b.lathe(lead, [[0.96, 17.84], [0.9, 17.95], [0.08, 21.3], [0.04, 21.4]], [0, 0, 0], { seg: 16, flat: true }); b.lathe(gold, [[0.05, 21.3], [0.14, 21.45], [0.05, 21.62], [0.11, 21.76], [0.04, 21.9], [0.02, 22.3]], [0, 0, 0], { seg: 10, sharp: 70 }); b.lathe(gold, [[0.11, -0.02], [0.14, 0], [0.11, 0.02]], [0, 22.4, 0], { rot: [90, 0, 0], seg: 14 });
    b.box(dark, [0.55, 1.5, 0.08], [0, 14.6, -0.76]);
    b.ccyl('concrete', 1.36, 5.7, [0, 2.8, 0]); b.ccyl('concrete', 0.93, 12.6, [0, 11.8, 0]); b.ccyl('concrete', 1.5, 0.95, [0, 14.1, 0]); b.ccyl('metal', 0.5, 3.6, [0, 19.6, 0]);
  });
  b.cmesh('concrete', (g) => { const p = g.pal('#fff'); body(g, p); cap(g, p, oct(WIDE, SIDE, 0.3), EAVES, true); g.lathe(p, dome.filter((_, i) => i % 2 === 0), [0, 0, 0], { seg: 16 }); sides(g, ring, (_n, i) => { if (i === 3) g.cyl(p, 1.15, 4.2, [0, 2.1, -0.1], { seg: 10 }); }); });
}

// ───────── Governor's Mansion: front looks along +z here

const WALL = '#eed9a8', TRIM = '#e9e4d6';
interface Mans { wall: Surf; trim: Surf; roof: Surf; glass: Surf; wood: Surf; iron: Surf; dark: Surf }
const mans = (b: Build): Mans => ({ wall: b.tex('white_plaster_02', { tint: WALL, variation: 0.25 }), trim: b.tex('white_plaster_02', { tint: TRIM, variation: 0.3 }), roof: b.tex('clay_roof_tiles_02', { tint: '#e0a184' }), glass: b.pal('#1a2429', 0.08, 0.3), wood: b.pal('#7b4a2c', 0.6), iron: b.pal('#1d2022', 0.5, 0.6), dark: b.pal('#2b241c', 0.9) });

/** Window with its white surround; round heads for the bays in the middle. */
function window(b: Build, s: Mans, x: number, y: number, w: number, h: number, round: boolean, fine: boolean): void {
  const arc: P2[] = round ? Array.from({ length: 11 }, (_, i): P2 => { const a = Math.PI - (i / 10) * Math.PI; return [x + (Math.cos(a) * w) / 2, y + h - w / 2 + (Math.sin(a) * w) / 2]; }) : [[x - w / 2, y + h], [x + w / 2, y + h]], hole: P2[] = [[x - w / 2, y], ...arc, [x + w / 2, y]];
  const o = 0.17, ring: P2[] = round ? [[x - w / 2 - o, y - 0.02], ...Array.from({ length: 11 }, (_, i): P2 => { const a = Math.PI - (i / 10) * Math.PI; return [x + Math.cos(a) * (w / 2 + o), y + h - w / 2 + Math.sin(a) * (w / 2 + o)]; }), [x + w / 2 + o, y - 0.02]] : [[x - w / 2 - o, y - 0.02], [x - w / 2 - o, y + h + o], [x + w / 2 + o, y + h + o], [x + w / 2 + o, y - 0.02]];
  b.extrude(s.glass, hole, 0.02, [0, 0, 0.02], { caps: 2 }); b.extrude(s.trim, ring, 0.13, [0, 0, 0.065], { holes: [hole.map((p): P2 => [p[0], Math.max(y + 0.0, p[1])])], caps: 2 });
  b.box(s.trim, [w + 0.62, 0.1, 0.26], [x, y - 0.07, 0.12]); if (!round) b.box(s.trim, [w + 0.7, 0.12, 0.28], [x, y + h + o + 0.1, 0.13]);
  if (fine) { for (const u of [-0.25, 0.25]) for (const q of [-1, 1]) b.box(s.wood, [0.05, h - (round ? w * 0.25 : 0), 0.05], [x + u * w + q * w * 0.23, y + h / 2 - (round ? w * 0.12 : 0), 0.05], { skip: 'zyY' }); b.box(s.wood, [0.08, h - 0.04, 0.05], [x, y + h / 2, 0.055], { skip: 'zyY' }); for (const v of [0.02, 0.34, 0.68]) b.box(s.wood, [w, 0.06, 0.05], [x, y + v * h + 0.02, 0.05], { skip: 'zxX' }); }
}
/** Hipped roof over w x d with ridge along x. */
function hip(b: Build, s: Surf, w: number, d: number, y: number, rise: number, o = 0.75): void {
  const x = w / 2 + o, z = d / 2 + o, r = Math.max(0, x - z);
  b.quad(s, [-x, y, z], [x, y, z], [r, y + rise, 0], [-r, y + rise, 0]); b.quad(s, [x, y, -z], [-x, y, -z], [-r, y + rise, 0], [r, y + rise, 0]);
  for (const q of [1, -1]) { const a: P3 = [q * x, y, q * z], c: P3 = [q * x, y, -q * z], t: P3 = [q * r, y + rise, 0], m: P3 = [q * (x + r) / 2, y + rise / 2, (-q * z) / 2], k: P3 = [(q * (x + r)) / 2, y + rise / 2, (q * z) / 2]; b.quad(s, a, c, m, k); const l = Math.hypot(rise, x - r) || 1; b.mesh(s, [...k, ...m, ...t], [...Array.from({ length: 3 }, () => [(q * rise) / l, (x - r) / l, 0]).flat()], [0, 1, 2]); }
}

const LOGGIA = { half: 13.6, deep: 3.1, y1: 5.55 } as const;
export function mansion(b: Build): void {
  const s = mans(b), { width: W, depth: Dp, eaves: E } = MANSION, near = 60, F = Dp / 2, base = 0.95, mid = 6.35, stairs = masonry(b, 'marble', '#ddd8cc');
  const bays: P2[] = [[-19.1, 0], [-15.6, 0], [15.6, 0], [19.1, 0]], up = [-19.1, -15.6, 15.6, 19.1], arcs = [-11.9, -9.55, -7.2, 7.2, 9.55, 11.9], porch = [-3.3, 0, 3.3], L = LOGGIA;
  const shell = (g: Build, wall: Surf, trim: Surf, seg: number): void => {
    // Ends, back and first floor as closed walls, the ground floor of the middle is a loggia behind nine arches
    const h0 = -0.3; g.quad(wall, [W / 2, h0, F], [W / 2, h0, -F], [W / 2, E, -F], [W / 2, E, F]); g.quad(wall, [-W / 2, h0, -F], [-W / 2, h0, F], [-W / 2, E, F], [-W / 2, E, -F]); g.quad(wall, [W / 2, h0, -F], [-W / 2, h0, -F], [-W / 2, E, -F], [W / 2, E, -F]);
    for (const q of [-1, 1]) g.quad(wall, [q > 0 ? L.half : -W / 2, h0, F], [q > 0 ? W / 2 : -L.half, h0, F], [q > 0 ? W / 2 : -L.half, L.y1, F], [q > 0 ? L.half : -W / 2, L.y1, F]);
    const f1 = F + 0.35; g.quad(wall, [-W / 2, L.y1, F], [W / 2, L.y1, F], [W / 2, E, F], [-W / 2, E, F]); g.box(wall, [10.6, E - L.y1, 0.35], [0, (E + L.y1) / 2, F + 0.175], { skip: 'zY' });
    // Arches: horseshoe free, plain round heads
    const piece = (x0: number, x1: number, xs: number[], r: number, spring: number, z: number): void => { const poly: P2[] = [[x0, spring]]; for (const x of xs) for (let i = 0; i <= seg; i++) { const a = Math.PI - (i / seg) * Math.PI; poly.push([x + Math.cos(a) * r, spring + Math.sin(a) * r]); } poly.push([x1, spring], [x1, L.y1 + 0.02], [x0, L.y1 + 0.02]); g.extrude(wall, poly, 0.5, [0, 0, z - 0.25], { smooth: 40 }); };
    piece(-L.half, -5.3, arcs.slice(0, 3), 0.98, 4.05, F); piece(5.3, L.half, arcs.slice(3), 0.98, 4.05, F); piece(-5.3, 5.3, porch, 1.3, 4.05, f1);
    // Room of the loggia
    const z0 = F - L.deep; g.box(stairs, [L.half * 2, 0.3, L.deep + 0.5], [0, base - 0.15, F - L.deep / 2 + 0.05], { skip: 'z' }); g.quad(wall, [-L.half, base, z0], [L.half, base, z0], [L.half, L.y1, z0], [-L.half, L.y1, z0], { tone: 0.9 }); g.quad(trim, [-L.half, L.y1, z0], [L.half, L.y1, z0], [L.half, L.y1, F - 0.4], [-L.half, L.y1, F - 0.4], { tone: 0.75 });
    g.quad(wall, [-L.half, base, F], [-L.half, base, z0], [-L.half, L.y1, z0], [-L.half, L.y1, F]); g.quad(wall, [L.half, base, z0], [L.half, base, F], [L.half, L.y1, F], [L.half, L.y1, z0]);
    g.quad(wall, [-L.half, h0, F - 0.05], [L.half, h0, F - 0.05], [L.half, base, F - 0.05], [-L.half, base, F - 0.05]);
    // Steps to the porch
    for (let i = 0; i < 6; i++) g.box(stairs, [10.4 - i * 0.2, base / 6, 2.4 - i * 0.34], [0, (base / 6) * (i + 0.5), F + 0.35 + (2.4 - i * 0.34) / 2 - 0.2], { skip: 'zy' });
    // Balcony slabs and the pediment
    for (const [x, w] of [[-9.55, 7.4], [9.55, 7.4], [0, 10.4]] as P2[]) g.box(trim, [w, 0.22, 1.15], [x, mid - 0.36, F + 0.5 + (x ? 0 : 0.35)]);
    g.extrude(wall, [[-5.6, E + 0.35], [5.6, E + 0.35], [0, E + 2.75]], 1.2, [0, 0, F - 0.2]); g.box(trim, [W + 1.1, 0.4, Dp + 1.1], [0, E + 0.05, 0]);
  };
  shell(b, s.wall, s.trim, 14);
  hip(b, s.roof, W, Dp, E + 0.25, 3.3); b.box(s.trim, [W + 0.7, 0.28, Dp + 0.7], [0, E - 0.35, 0], { skip: 'yY' });
  for (const q of [-1, 1]) { b.extrude(s.trim, [[q * 6.1, E + 0.25], [q * 6.1, E + 0.6], [0, E + 3.15], [0, E + 2.8]], 1.7, [0, 0, F - 0.2]); b.quad(s.roof, ...(q > 0 ? [[6.1, E + 0.62, F + 0.6], [6.1, E + 0.62, 0], [0, E + 3.18, 0], [0, E + 3.18, F + 0.6]] : [[-6.1, E + 0.62, 0], [-6.1, E + 0.62, F + 0.6], [0, E + 3.18, F + 0.6], [0, E + 3.18, 0]]) as [P3, P3, P3, P3]); }
  // Columns of loggia and porch
  const col = (x: number, z: number, r: number): void => { b.box(s.trim, [r * 2.8, 0.3, r * 2.8], [x, base + 0.15, z]); b.lathe(s.trim, [[r * 1.2, base + 0.3], [r * 1.25, base + 0.38], [r, base + 0.46], [r * 1.02, base + 1.4], [r * 0.84, 3.74], [r * 1.1, 3.8], [r * 1.25, 3.92]], [x, 0, z], { seg: 16 }); b.box(s.trim, [r * 2.7, 0.14, r * 2.7], [x, 3.99, z]); b.ccyl('concrete', r, 4.05 - base, [x, (4.05 + base) / 2, z]); };
  for (const q of [-1, 1]) { for (const x of [5.75, 8.37, 10.73, 13.3]) col(q * x, F - 0.25, 0.22); for (const x of [1.65, 4.95]) col(q * x, F + 0.1, 0.27); }
  // Quoins, strings, base
  const plinth = b.tex('concrete_wall_008', { tint: '#c8bfae' });
  b.box(plinth, [W + 0.16, 1.1, Dp - 0.1], [0, 0.25, -0.12], { skip: 'yY' }); for (const q of [-1, 1]) b.box(plinth, [W / 2 - L.half + 0.1, 1.1, 0.12], [q * (L.half + (W / 2 - L.half) / 2), 0.25, F + 0.03], { skip: 'z' });
  for (const x of [-W / 2 + 0.35, -L.half - 0.1, -5.7, 5.7, L.half + 0.1, W / 2 - 0.35]) { b.box(s.trim, [0.72, E - 0.7, 0.14], [x, E / 2 + 0.1, F + 0.06], { skip: 'z' }); b.lod(0, near, () => { for (let y = 0.95; y < E - 0.8; y += 0.62) b.box(s.trim, [x === -5.7 || x === 5.7 ? 0.5 : 0.78, 0.5, 0.2], [x, y + 0.25, F + 0.07], { skip: 'z', bevel: 0.02 }); }); }
  for (const [y, h, d] of [[mid - 0.55, 0.3, 0.2], [E - 0.95, 0.12, 0.14]] as const) { for (const q of [-1, 1]) b.box(s.trim, [W / 2 - 5.3, h, d], [q * (5.3 + (W / 2 - 5.3) / 2), y, F + d / 2], { skip: 'z' }); b.box(s.trim, [10.7, h, d], [0, y, F + 0.35 + d / 2], { skip: 'z' }); }
  b.lod(0, near, () => { for (let x = -W / 2 - 0.2; x <= W / 2 + 0.2; x += 0.42) b.box(s.trim, [0.16, 0.18, 0.34], [x, E - 0.22, F + 0.36], { skip: 'zY' }); });
  // Windows on both floors, front, ends and back
  for (const [lo, hi, fine] of [[0, near, true], [near, 1e9, false]] as const) b.lod(lo, hi, () => {
    b.at([0, 0, F], () => { for (const [x] of bays) { window(b, s, x, 1.75, 1.35, 2.5, false, fine); window(b, s, x, 7.1, 1.35, 2.7, false, fine); } for (const x of arcs) window(b, s, x, mid - 0.1, 1.2, 3.2, true, fine); });
    b.at([0, 0, F + 0.35], () => { for (const x of porch) window(b, s, x, mid - 0.1, 1.4, 3.3, x === 0, fine); });
    b.at([0, 0, F - L.deep], () => { for (const x of [...arcs, ...porch]) window(b, s, x, base + 0.02, x === 0 ? 1.9 : 1.3, 3.2, true, fine); });
    for (const q of [-1, 1]) b.at([(q * W) / 2, 0, 0], () => { for (const x of [-3.9, 0, 3.9]) { window(b, s, x, 1.75, 1.35, 2.5, false, fine); window(b, s, x, 7.1, 1.35, 2.7, false, fine); } }, [0, q * 90, 0]);
    b.at([0, 0, -F], () => { for (let x = -18.4; x < 19; x += 4.08) { window(b, s, x, 1.75, 1.35, 2.5, false, false); window(b, s, x, 7.1, 1.35, 2.7, false, false); } }, [0, 180, 0]);
  });
  for (const [x, w, z] of [[-9.55, 7.3, F + 1], [9.55, 7.3, F + 1], [0, 10.3, F + 1.35]] as const) for (const [lo, hi, l] of [[0, near, 0], [near, 1e9, 1]] as const) b.lod(lo, hi, () => railing(b, s.iron, [[x - w / 2, mid - 0.25, z - 0.95], [x - w / 2, mid - 0.25, z], [x + w / 2, mid - 0.25, z], [x + w / 2, mid - 0.25, z - 0.95]], 0.95, { lod: l, collide: l === 1, gap: 0.14 }));
  // Name on the gable, like on the house itself
  b.plane(b.art('kk_konak', 640, 200, (g, w, h) => { g.fillStyle = '#e4dfd0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#a89c80'; g.lineWidth = 5; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#4a3a22'; g.font = `700 ${h * 0.25}px Georgia, serif`; g.fillText('T.C.', w / 2, h * 0.21); g.fillText('İZMİR', w / 2, h * 0.49); g.fillText('HÜKÛMET KONAĞI', w / 2, h * 0.78); }), 4.4, 1.35, [0, E + 1.15, F + 0.415]);
  // Chimneys
  for (const [x, z] of [[-13, 1.6], [6, -2], [15.5, -1.4]] as P2[]) { b.box(s.wall, [0.8, 1.9, 0.6], [x, E + 3.1, z]); b.box(s.trim, [1, 0.14, 0.8], [x, E + 4.05, z]); b.cbox('brick', [0.8, 1.9, 0.6], [x, E + 3.1, z]); }
  b.cmesh('concrete', (g) => { const p = g.pal('#fff'); shell(g, p, p, 6); hip(g, p, W, Dp, E + 0.25, 3.3); });
  for (const x of [...porch, ...arcs]) b.opening([x, 3.05, x && Math.abs(x) > 4 ? F - 0.25 : F + 0.1], [Math.abs(x) > 4 ? 1.8 : 2.4, 3.6]);
}
/** The long wing behind, `length` metres, two plain floors in the same dress. Front along +z. */
export function wing(b: Build, W: number, D: number): void {
  const s = mans(b), E = 11.2, n = Math.round(W / 3.6), near = 50;
  b.box(s.wall, [W, E + 0.3, D], [0, E / 2 - 0.15, 0], { skip: 'yY', c: 'concrete' }); b.box(s.trim, [W + 0.9, 0.35, D + 0.9], [0, E + 0.05, 0]); hip(b, s.roof, W, D, E + 0.2, 3); b.cmesh('brick', (g) => hip(g, g.pal('#fff'), W, D, E + 0.2, 3));
  b.box(b.tex('concrete_wall_008', { tint: '#c8bfae' }), [W + 0.14, 1.1, D + 0.14], [0, 0.25, 0], { skip: 'yY' }); b.box(s.trim, [W + 0.24, 0.24, D + 0.24], [0, 5.75, 0], { skip: 'yY' });
  for (const [lo, hi, fine] of [[0, near, true], [near, 1e9, false]] as const) b.lod(lo, hi, () => { for (const a of [0, 180]) b.at([0, 0, 0], () => b.at([0, 0, D / 2], () => { for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * W; window(b, s, x, 1.75, 1.3, 2.4, false, fine); window(b, s, x, 6.8, 1.3, 2.5, false, fine); } }), [0, a, 0]); });
}
