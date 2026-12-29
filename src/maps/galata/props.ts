// What stands in the lanes of Galata in the evening: chalk boards of the cafés, a stall of fruit, books or blue glass beads, scooters parked against the walls.
// Fronts look along +Z. Words name the thing, never a firm.
import type { PrefabParams } from '../../core/types';
import { num, type Build, type P3 } from '../../world/prefabs/urban/lib/build';
import { def, pNum, pSeed } from '../../world/prefabs/urban/lib/def';
import { circle } from '../../world/prefabs/urban/lib/facade';

const MENUS = [['MENÜ', 'Çorba', 'Mantı', 'Köfte', 'Çay · Kahve'], ['KAHVALTI', 'Menemen', 'Simit', 'Peynir', 'Çay'], ['MEZE', 'Balık', 'Rakı', 'Salata', 'Tatlı'], ['KAHVE', 'Türk kahvesi', 'Filtre', 'Kek', 'Sahlep']];

/** A folding board of chalk on the pavement. */
function menu(b: Build, p: PrefabParams): void {
  const k = num(p, 'seed', 1), wood = b.pal(['#4a3324', '#2a2420', '#5b3d26'][k % 3]!, 0.7), lines = MENUS[k % MENUS.length]!;
  const board = b.art(`gl-menu${k % MENUS.length}`, 128, 192, (g, w, h) => { g.fillStyle = '#1d2321'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2eee2'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${h * 0.11}px Georgia, serif`; g.fillText(lines[0]!, w / 2, h * 0.12, w * 0.9); g.font = `${h * 0.075}px Georgia, serif`; for (let i = 1; i < lines.length; i++) g.fillText(lines[i]!, w / 2, h * (0.12 + i * 0.17), w * 0.86); g.strokeStyle = '#c9a94a'; g.lineWidth = 2; g.strokeRect(5, 5, w - 10, h - 10); }, 'print');
  for (const s of [-1, 1]) b.at([0, 0, s * 0.18], () => { b.frame(wood, 0.56, 0.86, 0.04, 0.03, [0, 0.5, 0]); b.plane(board, 0.48, 0.78, [0, 0.5, s * 0.016], s > 0 ? undefined : [0, 180, 0]); for (const x of [-0.26, 0.26]) b.box(wood, [0.035, 0.12, 0.035], [x, 0.05, 0]); }, [s * 12, 0, 0]);
  b.cbox('wood', [0.6, 0.95, 0.42], [0, 0.47, 0]);
}

/** A stall in front of a shop: a trestle with crates and an awning of cloth. `kind` 0 fruit, 1 books, 2 glass beads. */
function stall(b: Build, p: PrefabParams): void {
  const k = num(p, 'kind', 0), w = 1.8, d = 0.8, wood = b.pal('#7a5a3c', 0.75), cloth = b.pal(['#6b1f1d', '#1f4a3c', '#23364f'][k % 3]!, 0.85), leg = b.pal('#2c2f31', 0.5, 0.5);
  b.box(wood, [w, 0.05, d], [0, 0.8, 0], { bevel: 0.01 }); for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) b.box(leg, [0.04, 0.8, 0.04], [x, 0.4, z], { skip: 'yY' });
  b.box(cloth, [w + 0.02, 0.5, 0.01], [0, 0.56, d / 2 + 0.005]);
  b.lod(0, 40, () => {
    if (k === 0) { const c = ['#c8402c', '#e3a33a', '#9cb44a', '#f0d04a', '#7a2a5a']; for (let i = 0; i < 6; i++) { const x = -w / 2 + 0.17 + i * 0.29; b.box(wood, [0.27, 0.12, d - 0.12], [x, 0.89, 0], { skip: 'y' }); for (let j = 0; j < 9; j++) b.sphere(b.pal(c[(i + Math.floor(j / 4)) % 5]!, 0.55), 0.045, [x - 0.08 + (j % 3) * 0.08, 0.96, -0.2 + Math.floor(j / 3) * 0.17], { seg: 6 }); } }
    else if (k === 1) { const c = ['#8c2a24', '#24405e', '#d9cfb4', '#3a5a3a', '#b88a3a', '#2a2a2a']; for (let i = 0; i < 22; i++) b.box(b.pal(c[(i * 5) % 6]!, 0.7), [0.13 + (i % 3) * 0.02, 0.03 + (i % 2) * 0.01, 0.19], [-w / 2 + 0.12 + (i % 11) * 0.155, 0.84 + Math.floor(i / 11) * 0.035, -0.18 + Math.floor(i / 11) * 0.34], { rot: [0, (i * 37) % 14 - 7, 0] }); }
    else { const blue = b.pal('#1f4fb0', 0.15), white = b.pal('#f2f2ee', 0.2), dark = b.pal('#14213d', 0.2); for (let i = 0; i < 16; i++) { const x = -w / 2 + 0.15 + (i % 8) * 0.215, z = i < 8 ? -0.18 : 0.18; b.cyl(blue, 0.07, 0.015, [x, 0.84, z], { seg: 10 }); b.cyl(white, 0.042, 0.017, [x, 0.84, z], { seg: 8 }); b.cyl(dark, 0.02, 0.019, [x, 0.84, z], { seg: 6 }); } }
  });
  // An awning on two poles, low enough to keep the lane free above
  for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) b.box(leg, [0.03, 1.95, 0.03], [x, 0.98, -d / 2 + 0.03], { skip: 'yY' });
  b.quad(cloth, [-w / 2 - 0.1, 1.95, -d / 2 - 0.05], [w / 2 + 0.1, 1.95, -d / 2 - 0.05], [w / 2 + 0.1, 1.75, d / 2 + 0.15], [-w / 2 - 0.1, 1.75, d / 2 + 0.15]);
  b.quad(cloth, [w / 2 + 0.1, 1.75, d / 2 + 0.15], [-w / 2 - 0.1, 1.75, d / 2 + 0.15], [-w / 2 - 0.1, 1.95, -d / 2 - 0.05], [w / 2 + 0.1, 1.95, -d / 2 - 0.05]);
  b.cbox('wood', [w, 0.95, d], [0, 0.47, 0]);
}

/** A scooter on its stand, nose to +Z. */
function scooter(b: Build, p: PrefabParams): void {
  const k = num(p, 'seed', 1), paint = b.pal(['#a8231f', '#e6e2d6', '#2f5f7a', '#3b4a3a', '#d6a83a', '#1d1f22'][k % 6]!, 0.35, 0.2), dark = b.pal('#151617', 0.8), chrome = b.pal('#b9bdbf', 0.25, 0.9), seat = b.pal('#2a2421', 0.6);
  for (const z of [-0.6, 0.62]) b.tube(dark, circle([0, 0.26, z], 0.22, 14, 'x'), 0.06, { seg: 6, closed: true });
  b.lod(0, 30, () => { for (const z of [-0.6, 0.62]) b.cyl(chrome, 0.11, 0.1, [0, 0.26, z], { rot: [0, 0, 90], seg: 10 }); });
  // Body: the rear shell, the floor, the leg shield, the steering column
  b.sphere(paint, [0.24, 0.26, 0.42], [0, 0.52, -0.48], { seg: 12 }); b.box(paint, [0.34, 0.06, 0.6], [0, 0.32, 0.05], { bevel: 0.02 });
  b.box(paint, [0.4, 0.62, 0.06], [0, 0.62, 0.38], { bevel: 0.03, rot: [-12, 0, 0] }); b.tube(paint, [[0, 0.5, 0.58], [0, 0.96, 0.48]], 0.04, { seg: 8 });
  b.box(seat, [0.28, 0.1, 0.62], [0, 0.8, -0.38], { bevel: 0.04 }); b.box(paint, [0.5, 0.08, 0.1], [0, 1.02, 0.46], { bevel: 0.03 }); b.sphere(chrome, 0.075, [0, 0.98, 0.54], { seg: 10 });
  for (const s of [-1, 1]) b.box(dark, [0.06, 0.06, 0.12], [s * 0.3, 1.02, 0.46]);
  b.box(b.pal('#2d2f31', 0.5, 0.5), [0.36, 0.03, 0.3], [0, 0.95, -0.78], { bevel: 0.01 });
  b.cbox('metal', [0.6, 1.1, 1.75], [0, 0.55, 0]);
}

export const PROP_PREFABS = [
  def('gl_menu', ['Menu board', 'Menü tahtası'], 'urban', [pSeed()], menu, ['old town']),
  def('gl_stall', ['Stall (0 fruit, 1 books, 2 glass beads)', 'Tezgâh (0 meyve, 1 kitap, 2 nazar boncuğu)'], 'urban', [pNum('kind', ['Goods', 'Mal'], 0, 0, 2)], stall, ['old town']),
  def('gl_scooter', ['Scooter', 'Motosiklet'], 'vehicle', [pSeed()], scooter, ['old town']),
];
