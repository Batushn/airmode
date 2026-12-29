// Shopfronts of the Baixa and of the arcades: the trade written over the door in plain words (no names, no brands), a painted wooden front with a
// stall riser and a door, a lit window with goods, canvas awnings over the street and café tables. Front at z = 0 looking along +Z.
import type { Build, P3, Surf } from '../../world/prefabs/urban/lib/build';
import type { Hole } from '../../world/prefabs/urban/lib/facade';
import type { Windows } from '../../world/prefabs/urban/lib/glass';

export type Trade = 'cafe' | 'bakery' | 'restaurant' | 'books' | 'shoes' | 'pharmacy' | 'grocer' | 'shop' | 'office' | 'shutter';
/** What is written over the door. Generic Portuguese trade words only. */
const WORDS: Record<Trade, string[]> = {
  cafe: ['CAFÉ', 'CAFETARIA', 'PASTELARIA', 'CAFÉ · BAR'], bakery: ['PADARIA', 'PASTELARIA', 'CONFEITARIA'], restaurant: ['RESTAURANTE', 'CERVEJARIA', 'TASCA', 'MARISQUEIRA'],
  books: ['LIVRARIA', 'ALFARRABISTA'], shoes: ['SAPATARIA'], pharmacy: ['FARMÁCIA'], grocer: ['MERCEARIA', 'CONSERVAS', 'GARRAFEIRA', 'CHÁ E CAFÉ'],
  shop: ['RETROSARIA', 'CHAPELARIA', 'RELOJOARIA', 'TABACARIA', 'PAPELARIA', 'LUVARIA', 'OURIVESARIA', 'MODAS', 'DROGARIA', 'LOUÇAS'], office: [], shutter: [],
};
/** Fascia: ground, letters, font. */
const STYLES: [string, string, string][] = [
  ['#1f2c25', '#d6b25c', 'serif'], ['#2b1e19', '#e3c47c', 'serif'], ['#5b1f20', '#f1e7cf', 'serif'], ['#1c2a3d', '#f2efe6', 'sans-serif'],
  ['#efe8d6', '#2a2622', 'serif'], ['#121415', '#e8e2d0', 'sans-serif'], ['#2f4a3e', '#f3eddc', 'sans-serif'], ['#7a5a2a', '#f6eedb', 'serif'],
];
/** Painted wooden fronts. */
const WOOD = ['#2f4a3e', '#3e2b20', '#5b221d', '#1f2f45', '#232628', '#6d5434', '#e9e3d4'];
const CANVAS = ['#7a2a28', '#2f4a3e', '#e7dcc4', '#1f3550', '#b5562f', '#5a4632', '#8c7a3c'];
/** Small parts (door panels, frames, struts) are drawn only this close; the rows use the same distance for tables, pots and balcony bars. */
export const NEAR = 18;
const MIX: Trade[] = ['cafe', 'shop', 'shoes', 'grocer', 'shop', 'books', 'bakery', 'restaurant', 'shop', 'pharmacy', 'cafe', 'shop', 'restaurant', 'grocer', 'shutter', 'shop'];

const hash = (a: number, b: number): number => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const tradeOf = (seed: number, i: number, shops: boolean): Trade => !shops ? (hash(seed, i) < 0.3 ? 'shutter' : 'office') : MIX[Math.floor(hash(seed, i * 7 + 3) * MIX.length)]!;

/** The trade's board, drawn once per word and style into the atlas. */
export function sign(b: Build, word: string, style: number, kind: 'print' | 'glow' = 'print'): Surf {
  const [ground, ink, font] = STYLES[style % STYLES.length]!;
  return b.art(`lx-sign-${word}-${style % STYLES.length}-${kind}`, 512, 80, (g, w, h) => {
    g.fillStyle = ground; g.fillRect(0, 0, w, h);
    g.strokeStyle = ink; g.globalAlpha = 0.7; g.lineWidth = 3; g.strokeRect(7, 7, w - 14, h - 14); g.globalAlpha = 1;
    let size = h * 0.56; g.font = `700 ${size}px ${font}`; const m = g.measureText(word).width; if (m > w * 0.84) size *= (w * 0.84) / m;
    g.font = `700 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink; g.fillText(word, w / 2, h / 2 + 2);
  }, kind);
}

/** Green cross of a pharmacy on a bracket. */
function pharmacyCross(b: Build): Surf {
  return b.art('lx-pharmacy', 96, 96, (g, w) => { g.fillStyle = '#efefe8'; g.fillRect(0, 0, w, w); g.fillStyle = '#1f8a4a'; const t = w * 0.28; g.fillRect((w - t) / 2, 8, t, w - 16); g.fillRect(8, (w - t) / 2, w - 16, t); }, 'glow');
}

export interface FrontOpts { lod: 0 | 1 | 2; depth: number; seed: number; i: number; trade: Trade; W: Windows; wood?: Surf; stone: Surf; /** Daylight in the shop: brighter in the shade of the arcades. */ glow?: number }

/**
 * Fills a hole of the ground floor (q in the wall plane, glass `depth` behind it): a sign board under the lintel, the stall riser, a door and a lit
 * window. Offices get panelled doors under a fanlight, closed shops a painted roller shutter.
 */
export function shopfront(b: Build, q: Hole, o: FrontOpts): void {
  const { lod, W, trade, seed, i } = o, r = (k: number): number => hash(seed * 31 + i, k), z = -o.depth, cx = q.x;
  const woodColor = WOOD[Math.floor(r(1) * WOOD.length)]!, wood = o.wood ?? b.pal(woodColor, 0.55), frame = woodColor;
  if (trade === 'office') {
    // Panelled double door of a public office, a fanlight over it
    const fan = Math.min(1.0, q.h * 0.3), dh = q.h - fan;
    W.add(q.w, fan - 0.08, [cx, q.y + dh + fan / 2, z + 0.02], 0, { frame, panes: [4, 1], kind: 'home', seed: r(2), tint: '#7b6a54' });
    if (lod === 2) { b.quad(wood, [cx - q.w / 2, q.y, z + 0.03], [cx + q.w / 2, q.y, z + 0.03], [cx + q.w / 2, q.y + dh, z + 0.03], [cx - q.w / 2, q.y + dh, z + 0.03]); return; }
    b.box(wood, [q.w, dh, 0.08], [cx, q.y + dh / 2, z], { skip: 'z' });
    b.box(wood, [q.w, 0.1, 0.12], [cx, q.y + dh, z + 0.02], { skip: 'z' });
    if (lod === 0) b.lod(0, NEAR, () => b.shadow(false, () => {
      const dark = b.pal(woodColor === '#e9e3d4' ? '#c9c2b2' : '#1a1513', 0.6);
      for (const e of [-1, 1]) for (const [y0, y1] of [[0.25, 0.9], [1.1, dh - 0.25]] as const) { const x = cx + e * q.w / 4, hw = q.w / 4 - 0.14; b.box(wood, [hw * 2, y1 - y0, 0.04], [x, q.y + (y0 + y1) / 2, z + 0.05], { skip: 'z' }); }
      b.box(dark, [0.03, dh - 0.1, 0.02], [cx, q.y + dh / 2, z + 0.05], { skip: 'z' });
      for (const e of [-1, 1]) b.box(b.pal('#b8963e', 0.35, 1), [0.04, 0.22, 0.05], [cx + e * 0.12, q.y + 1.05, z + 0.08]);
    }));
    return;
  }
  if (trade === 'shutter') {
    // Painted roller shutter pulled down, its box under the lintel
    const sh = b.tex('painted_metal_shutter', { tint: CANVAS[Math.floor(r(3) * CANVAS.length)]!, roughness: 0.6 });
    b.quad(sh, [cx - q.w / 2, q.y, z + 0.04], [cx + q.w / 2, q.y, z + 0.04], [cx + q.w / 2, q.y + q.h - 0.3, z + 0.04], [cx - q.w / 2, q.y + q.h - 0.3, z + 0.04]);
    if (lod < 2) b.box(b.pal('#5b5d58', 0.5, 0.4), [q.w, 0.3, 0.22], [cx, q.y + q.h - 0.15, z + 0.1], { skip: 'z' });
    return;
  }
  const words = WORDS[trade], word = words[Math.floor(r(4) * words.length)]!, style = Math.floor(r(5) * STYLES.length), board = Math.min(0.55, q.h * 0.16);
  const riser = lod < 2 ? 0.45 : 0, top = q.y + q.h - board, door = q.w > 1.7 ? Math.min(1.0, q.w * 0.42) : 0, side = r(6) < 0.5 ? -1 : 1;
  const warm = { lit: true, glow: o.glow ?? 0.36, tint: '#dccbb2', f0: 0.12 };
  // A shallow shop behind the glass, so that the shelves of goods on its back wall show from the street and not an empty side wall
  const room = (w: number, y0: number, h: number): { size: P3; at: [number, number] } => ({ size: [w + 0.9, top - q.y + 0.4, 2.1 + r(10) * 0.8], at: [(w + 0.9) / 2, y0 + h / 2] });
  // Board with the trade under the lintel, lit from behind in some shops
  b.shadow(false, () => b.quad(sign(b, word, style, r(7) < 0.25 ? 'glow' : 'print'), [cx - q.w / 2, top, z + 0.06], [cx + q.w / 2, top, z + 0.06], [cx + q.w / 2, top + board, z + 0.06], [cx - q.w / 2, top + board, z + 0.06]));
  if (lod === 2) { W.add(q.w, top - q.y, [cx, (q.y + top) / 2, z + 0.02], 0, { kind: 'shop', panes: [2, 1], frame, seed: r(8), room: room(q.w, 0, top - q.y), ...warm }); return; }
  // Window: goods on shelves behind the glass, a lit room
  const wx0 = door && side < 0 ? cx - q.w / 2 + door : cx - q.w / 2, wx1 = door && side > 0 ? cx + q.w / 2 - door : cx + q.w / 2, ww = wx1 - wx0;
  W.add(ww, top - q.y - riser, [(wx0 + wx1) / 2, (q.y + riser + top) / 2, z], 0, { kind: 'shop', panes: [ww > 1.6 ? 2 : 1, 1], frame, seed: r(8), room: room(ww, riser, top - q.y - riser), ...warm });
  b.box(wood, [ww, riser, 0.1], [(wx0 + wx1) / 2, q.y + riser / 2, z + 0.03], { skip: 'z' });
  if (door) {
    const dx = side < 0 ? cx - q.w / 2 + door / 2 : cx + q.w / 2 - door / 2;
    W.add(door - 0.12, top - q.y - 0.75, [dx, q.y + 0.55 + (top - q.y - 0.75) / 2, z - 0.25], 0, { kind: 'shop', panes: [1, 2], frame, seed: r(9), ...warm });
    if (lod === 0) b.lod(0, NEAR, () => b.shadow(false, () => { b.box(wood, [door, 0.55, 0.06], [dx, q.y + 0.275, z - 0.22], { skip: 'z' }); for (const e of [-1, 1]) b.box(wood, [0.07, top - q.y, 0.06], [dx + e * (door / 2 - 0.035), (q.y + top) / 2, z - 0.22], { skip: 'z' }); b.box(wood, [door, 0.07, 0.06], [dx, top - 0.035, z - 0.22], { skip: 'z' }); }));
    // The reveal of the recessed door
    if (lod === 0) for (const e of [-1, 1]) { const x = dx + e * door / 2, a: P3 = [x, q.y, z + 0.02], c: P3 = [x, q.y, z - 0.25], d: P3 = [x, top, z - 0.25], f: P3 = [x, top, z + 0.02]; if (e < 0) b.quad(wood, a, c, d, f, { tone: 0.7 }); else b.quad(wood, c, a, f, d, { tone: 0.7 }); }
  }
  if (lod === 0) {
    // Mullion and the transom bar of the painted front
    b.box(wood, [q.w, 0.08, 0.1], [cx, top - 0.04, z + 0.04], { skip: 'z' });
    if (door) b.box(wood, [0.09, top - q.y, 0.1], [side < 0 ? wx0 : wx1, (q.y + top) / 2, z + 0.04], { skip: 'z' });
    if (trade === 'pharmacy') b.at([cx + side * (q.w / 2 + 0.45), q.y + q.h + 0.3, 0.45], () => { b.box(b.pal('#2a2c2a', 0.5, 0.5), [0.05, 0.05, 0.45], [0, 0.35, -0.22]); b.box(pharmacyCross(b), [0.06, 0.6, 0.6], [0, 0, 0]); });
  }
}

/** Canvas awning over a shop window: a sloping cloth with a valance, plain or striped. */
export function awning(b: Build, q: Hole, lod: 0 | 1 | 2, seed: number, out = 1.25): void {
  const c = CANVAS[Math.floor(hash(seed, 11) * CANVAS.length)]!, cloth = b.pal(c, 0.95), under = b.pal(c, 0.95), y0 = q.y + q.h + 0.18, y1 = y0 - 0.62, x0 = q.x - q.w / 2 - 0.1, x1 = q.x + q.w / 2 + 0.1, v = 0.24;
  b.quad(cloth, [x0, y1, out], [x1, y1, out], [x1, y0, 0.06], [x0, y0, 0.06]);
  if (lod === 2) return;
  b.quad(under, [x0, y0, 0.06], [x1, y0, 0.06], [x1, y1, out], [x0, y1, out], { tone: 0.55 });
  b.quad(cloth, [x0, y1 - v, out], [x1, y1 - v, out], [x1, y1, out], [x0, y1, out], { tone: 0.92 });
  b.quad(cloth, [x1, y1 - v, out], [x0, y1 - v, out], [x0, y1, out], [x1, y1, out], { tone: 0.5 });
  if (lod === 0) {
    for (const x of [x0, x1]) b.mesh(cloth, [x, y0, 0.06, x, y1, out, x, y1, 0.06], x === x0 ? [-1, 0, 0, -1, 0, 0, -1, 0, 0] : [1, 0, 0, 1, 0, 0, 1, 0, 0], x === x0 ? [0, 2, 1] : [0, 1, 2], [0, 1, 1, 0, 1, 1]);
    b.lod(0, NEAR, () => b.shadow(false, () => { const iron = b.pal('#26282a', 0.5, 0.5); for (const x of [x0 + 0.05, x1 - 0.05]) b.box(iron, [0.025, 0.025, Math.hypot(out, y0 - y1)], [x, (y0 + y1) / 2 - 0.02, out / 2 + 0.03], { rot: [Math.atan2(y0 - y1, out) * 180 / Math.PI, 0, 0] }); }));
  }
}

/** Café table with two chairs, in front of z = 0 at x. */
export function cafeTable(b: Build, x: number, z: number, seed: number): void {
  const top = b.pal(hash(seed, 1) < 0.5 ? '#e6e1d6' : '#3b3f3c', 0.4, hash(seed, 1) < 0.5 ? 0 : 0.6), iron = b.pal('#2a2c2c', 0.5, 0.6), seat = b.pal(['#7a2a28', '#2f4a3e', '#c8b48a', '#3a3d40'][Math.floor(hash(seed, 2) * 4)]!, 0.6);
  b.shadow(false, () => b.cyl(iron, [0.03, 0.03], 0.72, [x, 0.36, z], { seg: 5 }));
  b.cyl(top, [0.34, 0.34], 0.03, [x, 0.735, z], { seg: 10 });
  for (const e of [-1, 1]) {
    const cx = x + e * 0.55, a = (hash(seed, 3 + e) - 0.5) * 30;
    b.at([cx, 0, z + (hash(seed, 5 + e) - 0.5) * 0.2], () => {
      b.box(seat, [0.42, 0.04, 0.42], [0, 0.45, 0]); b.box(seat, [0.04, 0.45, 0.4], [e * 0.2, 0.7, 0]);
      b.shadow(false, () => { for (const [dx, dz] of [[-0.18, -0.18], [-0.18, 0.18], [0.18, -0.18], [0.18, 0.18]] as const) b.box(iron, [0.025, 0.44, 0.025], [dx, 0.22, dz], { skip: 'yY' }); });
    }, [0, a, 0]);
  }
}

/** Flower pots on a balcony slab at height y, from x0 to x1, depth d. */
export function pots(b: Build, x0: number, x1: number, y: number, d: number, seed: number): void {
  const clay = b.pal('#b05a38', 0.85), leaf = b.pal(['#4e6b34', '#3f5e30', '#5d7a3a'][Math.floor(hash(seed, 1) * 3)]!, 0.9), bloom = b.pal(['#c8324a', '#e8e2d8', '#d6589a', '#e09a30'][Math.floor(hash(seed, 2) * 4)]!, 0.8);
  const n = 1 + Math.floor(hash(seed, 3) * 3);
  for (let k = 0; k < n; k++) {
    const x = x0 + 0.25 + ((x1 - x0 - 0.5) * (k + 0.5)) / n + (hash(seed, 4 + k) - 0.5) * 0.2, s = 0.75 + hash(seed, 9 + k) * 0.5, z = d * 0.5;
    b.cyl(clay, [0.1 * s, 0.13 * s], 0.22 * s, [x, y + 0.11 * s, z], { seg: 6 });
    b.box(leaf, [0.34 * s, 0.26 * s, 0.3 * s], [x, y + 0.33 * s, z], { rot: [0, hash(seed, k) * 90, 0] });
    if (hash(seed, 20 + k) < 0.6) b.box(bloom, [0.22 * s, 0.1 * s, 0.2 * s], [x + 0.04, y + 0.48 * s, z + 0.03], { rot: [0, hash(seed, 30 + k) * 90, 0] });
  }
}
