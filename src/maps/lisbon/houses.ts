// Pombaline houses of the Baixa and the arcaded wings of Praça do Comércio. After 1755 the quarter was rebuilt to one pattern: a ground floor of
// shops in stone frames, three or four storeys of equal windows in limestone surrounds, iron balconies on the first floor, a cornice and a tiled
// mansard with dormers. Front at z = 0 looking along +Z, x from -length/2 to length/2, the row reaches to z = -depth.
import type { PrefabParams } from '../../core/types';
import { flag, num, str, type Build, type P3, type Surf } from '../../world/prefabs/urban/lib/build';
import { def, pBool, pNum, pSeed, pSel } from '../../world/prefabs/urban/lib/def';
import { railing, wall, windowUnit, type Hole, type WinStyle } from '../../world/prefabs/urban/lib/facade';
import { laundry } from '../galata/houses';
import { Windows } from '../../world/prefabs/urban/lib/glass';
import { awning, cafeTable, NEAR, pots, shopfront, tradeOf } from './shops';

/** Plaster of the Baixa: pale yellow, rose, sky grey, ochre, cream, sage, lime white, salmon. The square is one yellow. */
export const PAINT = ['#ead08c', '#e2b2a0', '#bccbd0', '#dcaa62', '#ece0c4', '#bcc6a2', '#e4ded2', '#e8a98a'];
/** The yellow of the square, a little less loud than fresh paint, and each stretch painted in another year. */
export const YELLOW = '#dcb560';
const WING_PAINT = ['#dcb560', '#d8b05c', '#dfba66', '#d6ad5a', '#e0bc6a', '#d3a957', '#dab45f', '#d5ac5c', '#ddb763'];
/** Azulejo fronts: blue and white, green, ochre. */
const TILES = ['#8fb0cf', '#93b79c', '#d7c08e'];
const STONE = '#e7dfcc';
type Lod = 0 | 1 | 2;
const LODS: [Lod, number, number][] = [[0, 0, 30], [1, 30, 75], [2, 75, 1e5]];

interface Look { tiled: boolean; wall: Surf; stone: Surf; iron: Surf; frame: string; frameSurf: Surf; glassTint: string }

/**
 * Arcade of the square: round arches with a moulded archivolt on limestone piers, behind them a gallery under groin vaults with transverse arches,
 * hanging lanterns, and at the back cafés, shops and the panelled doors of the ministries.
 */
function arcadeFloor(b: Build, lod: Lod, w: number, cols: number, pitch: number, gh: number, stone: Surf, W: Windows, seed: number, shops: boolean): void {
  const pier = 1.4, span = pitch - pier, rise = span / 2, depth = 5.2, s = gh - rise, hw = pitch / 2 - 0.3, hd = (depth - 1) / 2, zc = -1 - hd, R = Math.min(1.55, gh - s - 0.05);
  const bx = (i: number): number => -w / 2 + pitch * (i + 0.5);
  const h1 = (dx: number): number => s + R * Math.sqrt(Math.max(0, 1 - (dx / hw) ** 2)), h2 = (z: number): number => s + R * Math.sqrt(Math.max(0, 1 - ((z - zc) / hd) ** 2));
  if (lod === 2) {
    // Seen across the square: the piers in the sun, round arched openings into the shaded gallery, its vault lit by the paving, shops glowing at the back
    b.quad(stone, [-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, gh, 0], [-w / 2, gh, 0], { tone: 0.95 });
    const shade = b.pal('#3f382e', 0.9), vault = b.pal('#6a5e4c', 0.9);
    for (let c = 0; c < cols; c++) {
      const cx = bx(c), hs = span / 2, top = Array.from({ length: 5 }, (_, k): P3 => { const a = Math.PI - (k / 4) * Math.PI; return [cx + Math.cos(a) * hs, s + Math.sin(a) * rise * 0.92, 0.03]; });
      b.quad(shade, [cx - hs, 0, 0.03], [cx + hs, 0, 0.03], [cx + hs, s, 0.03], [cx - hs, s, 0.03]);
      b.quad(vault, top[0]!, top[4]!, top[3]!, top[1]!); b.mesh(vault, [...top[1]!, ...top[3]!, ...top[2]!], [0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2], [0, 0, 1, 0, 0.5, 1]);
      // The shop at the back of the gallery: a lit window with its room, two triangles like the flat stand-in it replaces
      const t = tradeOf(seed, c, shops);
      if (t !== 'office' && t !== 'shutter') W.add(2.3, 2.7, [cx, 0.4 + 1.35, 0.035], 0, { kind: 'shop', panes: [2, 1], frame: '#2c2925', lit: true, glow: 0.45, tint: '#d6c5ab', f0: 0.08, seed: (seed * 13 + c) % 97 / 97, room: { size: [3.2, 3.4, 2.6], at: [1.6, 1.75] } });
    }
    return;
  }
  // Piers with a plinth and an impost
  for (let c = 0; c <= cols; c++) { const x = -w / 2 + pitch * c, wd = c === 0 || c === cols ? pier / 2 + 0.3 : pier, cx = c === 0 ? x + wd / 2 : c === cols ? x - wd / 2 : x; b.box(stone, [wd, s, 1.0], [cx, s / 2, -0.5], { skip: 'y', bevel: lod === 0 ? 0.03 : 0 }); b.box(stone, [wd + 0.14, 0.5, 1.14], [cx, 0.25, -0.5], { skip: 'y' }); b.box(stone, [wd + 0.12, 0.22, 1.12], [cx, s - 0.11, -0.5], { skip: 'y' }); }
  const plaster = b.tex('white_plaster_02', { tint: '#e3d8c0', roughness: 0.95 }), seg = lod === 0 ? 8 : 4, n = lod === 0 ? 6 : 3;
  // Wall over the piers between the arches, on the square and inside
  for (let c = 0; c <= cols; c++) { const pl = -w / 2 + pitch * c, x0 = Math.max(-w / 2, pl - pier / 2), x1 = Math.min(w / 2, pl + pier / 2); b.quad(stone, [x0, s, 0], [x1, s, 0], [x1, gh, 0], [x0, gh, 0]); }
  for (let c = 0; c < cols; c++) {
    const cx = bx(c), pts = Array.from({ length: seg + 1 }, (_, k): [number, number] => { const a = Math.PI - (k / seg) * Math.PI; return [cx + Math.cos(a) * span / 2, s + Math.sin(a) * rise * 0.92]; });
    for (let k = 0; k < seg; k++) {
      const [ax, ay] = pts[k]!, [cx2, cy] = pts[k + 1]!;
      // Spandrel on the square, the soffit of the arch, the wall over it inside the gallery up to the vault
      b.quad(stone, [ax, ay, 0], [cx2, cy, 0], [cx2, gh, 0], [ax, gh, 0]);
      // (inside the gallery nothing needs to cast a shadow: the building over it does)
      b.shadow(false, () => { b.quad(stone, [ax, ay, 0], [ax, ay, -1], [cx2, cy, -1], [cx2, cy, 0], { tone: 0.8 }); b.quad(plaster, [cx2, cy, -1], [ax, ay, -1], [ax, h1(ax - cx), -1], [cx2, h1(cx2 - cx), -1], { tone: 0.66 }); });
    }
    // The haunches inside, between the arch and the transverse arches
    b.shadow(false, () => { for (const e of [-1, 1]) { const xa = cx + e * span / 2, xb = cx + e * hw, xm = (xa + xb) / 2; for (const [p, q] of [[xa, xm], [xm, xb]] as const) { const [l, r] = e < 0 ? [q, p] : [p, q]; b.quad(plaster, [r, s, -1], [l, s, -1], [l, h1(l - cx), -1], [r, h1(r - cx), -1], { tone: 0.66 }); } } });
    // Archivolt: a moulded band round the arch, a keystone
    b.shadow(false, () => {
      const band = 0.26, out = lod === 0 ? 0.07 : 0.02;
      for (let k = 0; k < seg; k++) {
        const a0 = Math.PI - (k / seg) * Math.PI, a1 = Math.PI - ((k + 1) / seg) * Math.PI, p = (a: number, d: number, z: number): P3 => [cx + Math.cos(a) * (span / 2 + d), s + Math.sin(a) * (rise * 0.92 + d), z];
        b.quad(stone, p(a0, 0, out), p(a1, 0, out), p(a1, band, out), p(a0, band, out), { tone: 1.04 });
        if (lod === 0) { b.quad(stone, p(a0, band, out), p(a1, band, out), p(a1, band, 0), p(a0, band, 0), { tone: 0.9 }); b.quad(stone, p(a1, 0, out), p(a0, 0, out), p(a0, 0, 0), p(a1, 0, 0), { tone: 0.75 }); }
      }
      if (lod === 0) b.box(stone, [0.5, 0.7, 0.16], [cx, s + rise * 0.92 + 0.22, 0.08], { skip: 'z' });
    });
    // Groin vault of the bay: two barrels crossing, lighter towards the arch where the sun on the paving reaches in
    b.shadow(false, () => b.grid(plaster, n, n, (u, v) => { const x = cx - hw * Math.cos(Math.PI * u), z = zc - hd * Math.cos(Math.PI * v); return [x, Math.max(h1(x - cx), h2(z)), z]; }, { tone: (_u, v) => 0.46 + 0.3 * v ** 1.6 }));
    // Hanging lantern from the crown
    if (lod === 0) b.shadow(false, () => {
      const y = s + R, glass = b.pal('#f4e2b8', 0.3, 0, { color: '#ffd9a0', k: 1.2 }), iron = b.pal('#1f2122', 0.5, 0.6);
      if (lod === 0) { b.box(iron, [0.02, 0.62, 0.02], [cx, y - 0.31, zc], { skip: 'yY' }); b.box(iron, [0.34, 0.06, 0.34], [cx, y - 0.65, zc]); b.cyl(iron, [0.2, 0.04], 0.16, [cx, y - 0.6, zc], { seg: 4 }); }
      b.box(glass, [0.26, 0.4, 0.26], [cx, y - 0.88, zc], {}); if (lod === 0) b.box(iron, [0.3, 0.04, 0.3], [cx, y - 1.1, zc]);
    });
  }
  // Transverse arches over the pier lines, standing a hand below the vault
  for (let c = 0; c <= cols; c++) {
    const pl = -w / 2 + pitch * c, x0 = Math.max(-w / 2, pl - 0.3), x1 = Math.min(w / 2, pl + 0.3), drop = lod === 0 ? 0.12 : 0;
    const zs = (v: number): number => zc - hd * Math.cos(Math.PI * v);
    b.shadow(false, () => {
      b.grid(plaster, 1, n, (u, v) => { const z = zs(v); return [x0 + (x1 - x0) * u, h2(z) - drop, z]; }, { tone: (_u, v) => 0.5 + 0.28 * v ** 1.6 });
      if (drop) { if (x0 > -w / 2) b.grid(plaster, 1, n, (u, v) => { const z = zs(v); return [x0, h2(z) - drop * u, z]; }, { tone: () => 0.5 }); if (x1 < w / 2) b.grid(plaster, 1, n, (u, v) => { const z = zs(v); return [x1, h2(z) - drop * (1 - u), z]; }, { tone: () => 0.5 }); }
    });
  }
  b.box(stone, [w, 0.26, 0.24], [0, gh + 0.13, 0.12], { skip: 'z' });
  // Back wall: the shops and offices, pilasters under the transverse arches, wall lamps, the lunettes over them
  const back = b.tex('white_plaster_02', { tint: '#d9caa8' }), trades = Array.from({ length: cols }, (_, c) => tradeOf(seed, c, shops));
  const holes = trades.map((t, c): Hole => (t === 'office' ? { x: bx(c), y: 0.25, w: 1.7, h: 3.7 } : t === 'shutter' ? { x: bx(c), y: 0.2, w: 2.5, h: 3.3 } : { x: bx(c), y: 0.2, w: 2.7, h: 3.6 }));
  b.shadow(false, () => b.at([0, 0, -depth], () => {
    wall(b, back, w, s, holes, { depth: lod === 0 ? 0.24 : 0 });
    for (let c = 0; c < cols; c++) {
      const cx = bx(c), xs = Array.from({ length: n + 1 }, (_, k) => cx - hw * Math.cos(Math.PI * (k / n)));
      for (let k = 0; k < n; k++) b.quad(back, [xs[k]!, s, 0], [xs[k + 1]!, s, 0], [xs[k + 1]!, h1(xs[k + 1]! - cx), 0], [xs[k]!, h1(xs[k]! - cx), 0], { tone: 0.62 });
      shopfront(b, holes[c]!, { lod: lod === 0 ? 0 : 2, depth: lod === 0 ? 0.24 : -0.02, seed, i: c, trade: trades[c]!, W, stone, glow: 0.6 });
      // Limestone surround of the opening
      if (lod === 0) { const q = holes[c]!, t = 0.2; b.box(stone, [q.w + 2 * t, t, 0.08], [q.x, q.y + q.h + t / 2, 0.04], { skip: 'z' }); for (const e of [-1, 1]) b.box(stone, [t, q.h, 0.08], [q.x + e * (q.w / 2 + t / 2), q.y + q.h / 2, 0.04], { skip: 'zyY' }); }
    }
    if (lod === 0) for (let c = 1; c < cols; c++) {
      const pl = -w / 2 + pitch * c;
      b.box(stone, [0.6, s - 0.22, 0.1], [pl, (s - 0.22) / 2, 0.05], { skip: 'zy' }); b.box(stone, [0.74, 0.22, 0.2], [pl, s - 0.11, 0.1], { skip: 'z' }); b.box(stone, [0.7, 0.4, 0.14], [pl, 0.2, 0.07], { skip: 'zy' });
      if (c % 2) { const iron = b.pal('#1f2122', 0.5, 0.6); b.box(iron, [0.04, 0.04, 0.32], [pl, 3.2, 0.26]); b.box(b.pal('#f4e2b8', 0.3, 0, { color: '#ffd9a0', k: 1.0 }), [0.2, 0.3, 0.2], [pl, 3.05, 0.44]); b.box(iron, [0.24, 0.04, 0.24], [pl, 3.22, 0.44]); }
    }
  }));
  b.box(b.tex('concrete_pavers', { tint: '#d8cfbb', roughness: 0.7 }), [w, 0.1, depth], [0, 0.05, -depth / 2], { skip: 'y' });
  // Café tables in the gallery in front of the cafés and restaurants
  if (lod === 0) b.lod(0, NEAR, () => b.ghost(() => { for (let c = 0; c < cols; c++) if (trades[c] === 'cafe' || trades[c] === 'restaurant') for (const dx of [-1.1, 1.1]) cafeTable(b, bx(c) + dx, -2.6 - (c % 2) * 0.5, seed * 97 + c * 3 + (dx > 0 ? 1 : 0)); }));
  if (lod === 0) {
    for (let c = 0; c <= cols; c++) { const x = Math.min(w / 2 - 0.4, Math.max(-w / 2 + 0.4, -w / 2 + pitch * c)); b.cbox('concrete', [c === 0 || c === cols ? 0.8 : pier, s, 1.0], [x, s / 2, -0.5]); }
    b.cbox('concrete', [w, rise, 1.0], [0, gh - rise / 2, -0.5]); b.cbox('concrete', [w, gh, 0.4], [0, gh / 2, -depth - 0.2]);
  }
}

/** One front of w metres: ground floor, n storeys, cornice. Painted per house of `bays` windows. */
function front(b: Build, lod: Lod, w: number, o: { n: number; gh: number; fh: number; pitch: number; arcade: boolean; looks: Look[]; houseBays: number[]; shops: boolean; W: Windows; seed: number }): void {
  const { n, gh, fh, arcade, looks, W } = o, cols = Math.max(1, Math.round(w / o.pitch)), pitch = w / cols, H = gh + n * fh, r = b.rng;
  const bx = (i: number): number => -w / 2 + pitch * (i + 0.5);
  // Which house every bay belongs to
  const owner: number[] = []; { let h = 0, k = 0; for (let i = 0; i < cols; i++) { owner.push(h); if (++k >= (o.houseBays[h % o.houseBays.length] ?? 5)) { h++; k = 0; } } }
  const look = (i: number): Look => looks[owner[i]! % looks.length]!;
  const stone = looks[0]!.stone, iron = looks[0]!.iron, reveal = b.pal('#3a3128', 0.9);
  // Upper wall, one piece per house so that every house has its own colour
  const ww = arcade ? 1.25 : 1.12, wh = arcade ? 2.35 : 2.05;
  for (let i = 0; i < cols;) {
    let j = i; while (j + 1 < cols && owner[j + 1] === owner[i]) j++;
    const x0 = -w / 2 + pitch * i, x1 = -w / 2 + pitch * (j + 1), holes: Hole[] = [];
    if (lod === 0) for (let c = i; c <= j; c++) for (let f = 0; f < n; f++) holes.push({ x: bx(c) - (x0 + x1) / 2, y: gh + f * fh + (f === 0 ? 0.15 : 0.8), w: ww, h: f === 0 ? wh + 0.55 : wh });
    b.at([(x0 + x1) / 2, 0, 0], () => wall(b, look(i).wall, x1 - x0, H - gh, holes, { y0: gh, depth: lod === 0 ? 0.24 : 0 }));
    // Stone pilasters between the houses
    if (lod < 2 && i > 0) b.box(stone, [0.5, H - gh, 0.1], [x0, gh + (H - gh) / 2, 0.05], { skip: 'zy' });
    i = j + 1;
  }
  if (lod < 2) for (const e of [-1, 1]) b.box(stone, [0.62, H, 0.14], [e * (w / 2 - 0.31), H / 2, 0.07], { skip: 'zy' });
  // Windows of the storeys
  for (let c = 0; c < cols; c++) for (let f = 0; f < n; f++) {
    const L = look(c), door = f === 0, q: Hole = { x: bx(c), y: gh + f * fh + (door ? 0.15 : 0.8), w: ww, h: door ? wh + 0.55 : wh };
    const st: WinStyle = { frame: L.frame, frameSurf: L.frameSurf, depth: 0.24, panes: door ? [2, 4] : [2, 3], tint: L.glassTint };
    const habit = { curtain: r() < 0.5 ? 0.2 + r() * 0.5 : 0, blind: r() < 0.2 ? 0.4 : 0, seed: r() };
    // Without holes in the wall the glass lies on it, far away on a limestone surround of two triangles
    // From the fourth floor up the frame is drawn on the glass deep in the hole: its relief is not seen from the street, its triangles were a fifth of the row
    if (lod === 0 && f < 3) windowUnit(b, W, q, st, 0, habit); else if (lod === 0) W.add(q.w, q.h, [q.x, q.y + q.h / 2, -st.depth + 0.03], 0, { frame: L.frame, panes: st.panes, tint: L.glassTint, ...habit }); else W.add(q.w, q.h, [q.x, q.y + q.h / 2, lod === 2 ? 0.05 : 0.025], 0, { frame: L.frame, panes: st.panes, tint: L.glassTint, ...habit });
    // Further away the reveal is a shadow painted into the glass: the lintel's along the top, a jamb's down one side
    if (lod === 1 || (lod === 2 && arcade)) b.shadow(false, () => { const zz = lod === 2 ? 0.055 : 0.03, y1 = q.y + q.h; b.quad(reveal, [q.x - q.w / 2, y1 - 0.2, zz], [q.x + q.w / 2, y1 - 0.2, zz], [q.x + q.w / 2, y1, zz], [q.x - q.w / 2, y1, zz]); b.quad(reveal, [q.x + q.w / 2 - 0.12, q.y, zz], [q.x + q.w / 2, q.y, zz], [q.x + q.w / 2, y1 - 0.2, zz], [q.x + q.w / 2 - 0.12, y1 - 0.2, zz]); });
    if (lod === 2) { b.shadow(false, () => b.quad(stone, [q.x - q.w / 2 - 0.2, q.y - 0.08, 0.025], [q.x + q.w / 2 + 0.2, q.y - 0.08, 0.025], [q.x + q.w / 2 + 0.2, q.y + q.h + 0.2, 0.025], [q.x - q.w / 2 - 0.2, q.y + q.h + 0.2, 0.025])); continue; }
    // Limestone surround with a straight hood over the first floor
    const t = 0.17, z = 0.05;
    b.shadow(false, () => {
      if (lod === 0) b.box(stone, [q.w + 2 * t, t, 0.1], [q.x, q.y + q.h + t / 2, z], { skip: 'z' });
      else b.quad(stone, [q.x - q.w / 2 - t, q.y + q.h, 0.02], [q.x + q.w / 2 + t, q.y + q.h, 0.02], [q.x + q.w / 2 + t, q.y + q.h + t, 0.02], [q.x - q.w / 2 - t, q.y + q.h + t, 0.02]);
      if (!door && lod === 0) b.box(stone, [q.w + 2 * t + 0.08, 0.1, 0.22], [q.x, q.y - 0.05, 0.08], { skip: 'z' });
      // Further away the jambs are a pixel wide: one frame in the wall plane instead
      if (lod === 0) for (const e of [-1, 1]) b.box(stone, [t, q.h, 0.1], [q.x + e * (q.w / 2 + t / 2), q.y + q.h / 2, z], { skip: 'zyY' });
      else for (const e of [-1, 1]) b.box(stone, [t, q.h, 0.02], [q.x + e * (q.w / 2 + t / 2), q.y + q.h / 2, 0.01], { skip: 'zyYxX' });
      if (door && lod === 0) b.box(stone, [q.w + 0.6, 0.12, 0.3], [q.x, q.y + q.h + 0.3, 0.12], { skip: 'z' });
    });
    // Iron balconies: all along the first floor, now and then above
    if (door || (f === 2 && c % 3 === 1 && !arcade)) {
      const by = q.y - (door ? 0.15 : 0.8) + (door ? 0 : 0.62), d = arcade ? 0.9 : 0.62, x0 = q.x - q.w / 2 - 0.32, x1 = q.x + q.w / 2 + 0.32;
      b.box(stone, [x1 - x0 + 0.1, 0.14, d], [q.x, by - 0.07, d / 2], { skip: 'z', c: lod === 0 ? 'concrete' : undefined });
      // Near: flat top rail, bottom rail and a bar every 0.2 m (the shared railing with its bevelled rail and posts was two thirds of a row's triangles)
      const simple = (): void => { b.box(iron, [x1 - x0, 0.05, 0.05], [q.x, by + 1.0, d - 0.04], { skip: 'xX' }); const m = Math.round((x1 - x0) / 0.3); for (let i = 0; i <= m; i++) { const x = x0 + ((x1 - x0) * i) / m; b.quad(iron, [x - 0.02, by, d - 0.04], [x + 0.02, by, d - 0.04], [x + 0.02, by + 1.0, d - 0.04], [x - 0.02, by + 1.0, d - 0.04]); } };
      if (lod === 0) { b.lod(0, NEAR, () => b.shadow(false, () => { const L = x1 - x0, m = Math.round(L / 0.2); b.box(iron, [L, 0.026, 0.042], [q.x, by + 1.0, d - 0.04], { skip: 'xX' }); b.box(iron, [L, 0.02, 0.02], [q.x, by + 0.09, d - 0.04], { skip: 'xX' }); for (let i = 1; i < m; i++) b.box(iron, [0.014, 0.9, 0.014], [x0 + (L * i) / m, by + 0.54, d - 0.04], { skip: 'yY' }); })); b.lod(NEAR, LODS[0]![2], simple); } else simple();
      if (lod === 0) for (const e of [x0, x1]) b.box(iron, [0.03, 1.0, 0.03], [e, by + 0.5, d / 2], {});
      // Pots of geraniums and herbs on some balconies of the Baixa
      if (lod === 0 && !arcade && (c * 5 + f * 3 + o.seed) % 7 < 2) b.lod(0, NEAR, () => b.ghost(() => pots(b, x0, x1, by, d, o.seed * 31 + c * 7 + f)));
    }
  }
  // Ground floor
  if (arcade) arcadeFloor(b, lod, w, cols, pitch, gh, stone, W, o.seed, o.shops);
  else {
    // Shops in stone frames, doors to the stairs between them. A shop often takes two bays; the trade is written on a board under the lintel.
    const holes: Hole[] = [], sw = Math.min(2.1, pitch - 0.75), sh = gh - 1.0;
    for (let c = 0; c < cols; c++) holes.push({ x: bx(c), y: 0.18, w: sw, h: sh });
    const base = looks[0]!.tiled ? stone : looks[0]!.wall;
    wall(b, lod === 2 ? stone : base, w, gh, lod === 0 ? holes : [], { depth: lod === 0 ? 0.3 : 0 });
    for (let c = 0; c < cols; c++) {
      const q = holes[c]!, shop = o.shops && (c + o.seed) % 4 !== 0;
      if (!o.shops) { W.add(q.w, q.h, [q.x, q.y + q.h / 2, lod === 0 ? -0.26 : 0.01], 0, { kind: 'home', panes: [2, 3], frame: '#5a3a22', seed: r(), tint: '#6a5a48' }); }
      else {
        const trade = shop ? tradeOf(o.seed, Math.floor((c + o.seed) / 2) + 40, true) : 'office';
        shopfront(b, q, { lod: lod === 0 ? 0 : 2, depth: lod === 0 ? 0.28 : -0.02, seed: o.seed * 7 + 1, i: Math.floor((c + o.seed) / 2), trade, W, stone });
        const eat = trade === 'cafe' || trade === 'restaurant' || trade === 'bakery';
        if (shop && trade !== 'shutter' && ((c * 7 + o.seed * 3) % 10 < (eat ? 7 : 3))) awning(b, q, lod, o.seed * 13 + Math.floor((c + o.seed) / 2), 1.05);
        if (lod === 0 && eat && (c + o.seed) % 2 === 0) b.lod(0, NEAR, () => b.ghost(() => cafeTable(b, q.x, 0.9, o.seed * 11 + c)));
      }
      if (lod === 2) continue;
      b.shadow(false, () => { const t = 0.22; b.box(stone, [q.w + 2 * t, t, 0.12], [q.x, q.y + q.h + t / 2, 0.06], { skip: 'z' }); for (const e of [-1, 1]) b.box(stone, [t, q.h + 0.18, 0.12], [q.x + e * (q.w / 2 + t / 2), (q.h + 0.18) / 2, 0.06], { skip: 'zyY' }); });
    }
    if (lod < 2) { b.box(stone, [w + 0.1, 0.3, 0.3], [0, gh + 0.0, 0.15], { skip: 'z' }); b.box(stone, [w, 0.4, 0.06], [0, 0.2, 0.03], { skip: 'zy' }); }
  }
  // Cornice
  b.box(stone, [w + 0.3, 0.32, 0.42], [0, H + 0.16, 0.2], { skip: 'z', bevel: lod === 0 ? 0.04 : 0 });
  b.box(stone, [w + 0.5, 0.16, 0.62], [0, H + 0.4, 0.3], { skip: 'z' });
}

/** Tiled mansard with dormers over the rectangle, eaves at y. */
function roof(b: Build, lod: Lod, L: number, D: number, y: number, hip: number, tiles: Surf, dormers: number, look: Look, cuts: number[], seed: number): void {
  const i = 0.6, a: P3 = [-L / 2 + i, y + 0.5, 0], c: P3 = [L / 2 - i, y + 0.5, 0], d: P3 = [L / 2 - i, y + 0.5, -D], e: P3 = [-L / 2 + i, y + 0.5, -D];
  const r0 = y + 0.5 + hip, inZ = Math.min(D / 2 - 0.5, hip * 1.2), inX = Math.min(L / 2 - 0.5, hip * 1.2);
  const ta: P3 = [-L / 2 + i + inX, r0, -inZ], tc: P3 = [L / 2 - i - inX, r0, -inZ], td: P3 = [L / 2 - i - inX, r0, -D + inZ], te: P3 = [-L / 2 + i + inX, r0, -D + inZ];
  // Every house re-tiled in its own year: the long slopes and the top in strips of a slightly different tone
  const xs = cuts.filter((x) => x > ta[0] + 0.4 && x < tc[0] - 0.4), tone = (k: number): number => 0.84 + 0.28 * (((Math.sin((k + 1) * 12.9898 + seed * 78.233) * 43758.5453) % 1 + 1) % 1);
  const bot = [a[0], ...xs, c[0]], top = [ta[0], ...xs, tc[0]];
  for (let k = 0; k + 1 < bot.length; k++) {
    const t = tone(k), y0 = a[1];
    b.quad(tiles, [bot[k]!, y0, 0], [bot[k + 1]!, y0, 0], [top[k + 1]!, r0, -inZ], [top[k]!, r0, -inZ], { tone: t });
    b.quad(tiles, [bot[k + 1]!, y0, -D], [bot[k]!, y0, -D], [top[k]!, r0, -D + inZ], [top[k + 1]!, r0, -D + inZ], { tone: t * 0.97 });
    // The top is tiled as well: from a drone the Baixa is a sea of tiles, not of grey slabs
    b.quad(tiles, [top[k]!, r0, -inZ], [top[k + 1]!, r0, -inZ], [top[k + 1]!, r0, -D + inZ], [top[k]!, r0, -D + inZ], { tone: t * 0.86 });
  }
  b.quad(tiles, c, d, td, tc); b.quad(tiles, e, a, ta, te);
  // Chimney stacks on the party walls, skylights in the back slope
  const stone = look.stone;
  for (const [k, x] of xs.entries()) {
    const z = -inZ - 0.7 - (k % 2) * (D - 2 * inZ - 1.6) * 0.5, h = 1.2 + ((k * 7 + seed) % 3) * 0.25;
    b.box(stone, [0.55, h, 1.5], [x, r0 + h / 2, z], { skip: 'y' });
    if (lod < 2) b.box(tiles, [0.75, 0.1, 1.7], [x, r0 + h + 0.05, z]); if (lod === 0) b.box(b.pal('#2b2622', 0.9), [0.3, 0.25, 0.3], [x, r0 + h + 0.22, z + 0.4]);
  }
  if (lod < 2) {
    const glass = b.pal('#28323a', 0.12, 0.3), n = [0, inZ, -hip].map((v) => v / Math.hypot(inZ, hip)) as P3;
    for (let k = 0; k + 1 < top.length; k++) if ((k + seed) % 3 !== 1) {
      const x = (top[k]! + top[k + 1]!) / 2 + ((k * 13 + seed) % 5 - 2) * 0.4, p = (f: number, dx: number): P3 => [x + dx, y + 0.5 + hip * f + n[1] * 0.04, -D + inZ * f + n[2] * 0.04];
      b.quad(glass, p(0.35, 0.42), p(0.35, -0.42), p(0.62, -0.42), p(0.62, 0.42));
    }
    // The long roofs of the arcades have no dormers: a pair of roof lights to the square in most houses
    if (dormers <= 0) {
      const f = [0, inZ, hip].map((v) => v / Math.hypot(inZ, hip)) as P3;
      for (let k = 0; k + 1 < top.length; k++) for (const [j, t] of [0.3, 0.7].entries()) if ((k * 5 + j + seed) % 4 !== 0) {
        const x = top[k]! + (top[k + 1]! - top[k]!) * t, p = (s: number, dx: number): P3 => [x + dx, y + 0.5 + hip * s + f[1] * 0.04, -inZ * s + f[2] * 0.04];
        b.quad(glass, p(0.3, -0.45), p(0.3, 0.45), p(0.52, 0.45), p(0.52, -0.45));
      }
    }
  }
  if (lod === 2 || dormers <= 0) return;
  // Dormers: little gabled windows in the slope
  const n = Math.floor((L - 4) / dormers), slope = hip / inZ;
  for (let k = 0; k < n; k++) {
    const x = -L / 2 + 2 + dormers * (k + 0.5), z = -inZ * 0.45, base = y + 0.5 - z * slope;
    b.box(look.wall, [1.3, 1.6, 1.1], [x, base + 0.8 - 0.3, z + 0.1], { skip: 'y' });
    if (lod === 0) b.box(look.frameSurf, [0.8, 1.0, 0.04], [x, base + 0.6, z + 0.67], {});
    b.at([x, base + 1.4, z + 0.1], () => { b.quad(tiles, [-0.8, 0, 0.65], [0, 0.6, 0.65], [0, 0.6, -0.9], [-0.8, 0, -0.9]); b.quad(tiles, [0, 0.6, 0.65], [0.8, 0, 0.65], [0.8, 0, -0.9], [0, 0.6, -0.9]); });
  }
}

function lookOf(b: Build, paint: string, tiles: boolean, seed: number): Look {
  const frames = ['#efece4', '#3e2b20', '#2f4a3e', '#efece4', '#6b2f2a'], f = frames[seed % frames.length]!;
  return {
    tiled: tiles, wall: tiles ? b.tex('square_tiled_wall', { tint: TILES[seed % TILES.length]!, roughness: 0.35, scale: 1.6 }) : b.tex(seed % 3 ? 'white_plaster_02' : 'beige_wall_001', { tint: paint }),
    stone: b.tex('white_plaster_02', { tint: STONE, roughness: 0.9 }), iron: b.pal('#1d2022', 0.55, 0.4), frame: f, frameSurf: b.pal(f, 0.5), glassTint: '#ffffff',
  };
}

function row(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 50), D = num(p, 'depth', 16), n = num(p, 'floors', 4), arcade = flag(p, 'arcade', false), seed = num(p, 'seed', 1), ends = str(p, 'ends', 'both'), backs = flag(p, 'back', false), shops = flag(p, 'shops', true);
  const gh = arcade ? 6.8 : 4.6, fh = arcade ? 4.1 : 3.45, H = gh + n * fh, pitch = arcade ? 4.6 : 2.95, r = b.rng;
  const looks: Look[] = arcade ? [lookOf(b, WING_PAINT[seed % WING_PAINT.length]!, false, 0)] : Array.from({ length: 6 }, (_, i) => { const k = (seed * 3 + i * 5) % 8; return lookOf(b, PAINT[k]!, (seed + i) % 5 === 2, seed + i); });
  const houseBays = arcade ? [99] : Array.from({ length: 8 }, () => 4 + Math.floor(r() * 4));
  // Party walls between the houses, where the roofs change and the chimneys stand; along the square a stack every few bays
  const cuts: number[] = []; if (arcade) { for (let x = -L / 2 + 8; x < L / 2 - 5; x += 13.8) cuts.push(x); } else { const cols = Math.max(1, Math.round(L / pitch)), pw = L / cols; let k = 0, h = 0; for (let c = 0; c < cols; c++) if (++k >= (houseBays[h % houseBays.length] ?? 5)) { if (c + 1 < cols) cuts.push(-L / 2 + pw * (c + 1)); h++; k = 0; } }
  // Each stretch of the square weathered since its own last coat
  const age = arcade ? [0.85, 1.2, 1.0, 1.35, 0.9, 1.15, 1.3, 0.8, 1.05][seed % 9]! : 1;
  b.wear = (x, y, z) => { const m = 0.5 + 0.5 * Math.sin(x * 1.3 + z * 0.9 + seed) * Math.sin(x * 0.41 - z * 0.67 + y * 0.25 + seed * 2); return [Math.min(1, age * (0.5 * Math.exp(-Math.max(0, y) / 0.8) + 0.4 * Math.exp(-Math.max(0, H - y) / 1.2) * m + 0.18 * m)), 0.12 * m * age]; };
  const tiles = b.tuv('clay_roof_tiles_02', { tint: arcade ? ['#e0906c', '#d98a68', '#e39a74'][seed % 3]! : ['#e8a07a', '#dc9a7c', '#e6ab88', '#d48c6c', '#e2a482'][seed % 5]! });
  for (const [lod, near, far] of LODS) b.lod(near, far, () => {
    const W = new Windows(b), common = { n, gh, fh, pitch, arcade, looks, houseBays, shops, W, seed };
    front(b, lod, L, common);
    if (ends !== 'none') for (const e of [-1, 1]) if (ends === 'both' || (ends === 'left' ? e < 0 : e > 0)) b.at([e * L / 2, 0, -D / 2], () => front(b, lod, D, { ...common, arcade: false, houseBays: [99] }), [0, e * 90, 0]);
    if (backs) b.at([0, 0, -D], () => front(b, lod, L, { ...common, arcade: false }), [0, 180, 0]);
    // Plain walls where nothing was drawn
    const side = b.tex('beige_wall_001', { tint: '#d7cbb6' });
    if (ends !== 'both') for (const e of [-1, 1]) if (!(ends === 'left' && e < 0) && !(ends === 'right' && e > 0)) b.at([e * L / 2, 0, -D / 2], () => b.quad(side, [-D / 2, 0, 0], [D / 2, 0, 0], [D / 2, H, 0], [-D / 2, H, 0]), [0, e * 90, 0]);
    if (!backs && lod < 2) b.at([0, 0, -D], () => b.quad(side, [-L / 2, 0, 0], [L / 2, 0, 0], [L / 2, H, 0], [-L / 2, H, 0]), [0, 180, 0]);
    // Parapet with balusters on the square
    if (arcade && lod === 0) { const st = looks[0]!.stone; b.box(st, [L, 0.2, 0.5], [0, H + 1.55, 0.05], {}); const k = Math.floor(L / 0.36); for (let i = 0; i < k; i++) b.box(st, [0.13, 0.95, 0.13], [-L / 2 + (i + 0.5) * (L / k), H + 1.0, 0.05], { skip: 'yY' }); }
    else if (arcade) b.box(looks[0]!.stone, [L, 1.15, 0.3], [0, H + 1.08, 0.05], { skip: 'y' });
    roof(b, lod, L, D, H + 0.4, arcade ? 4.2 : 4.6, tiles, arcade ? 0 : 5.9, looks[0]!, cuts, seed);
    W.flush();
  });
  // Ground floor shops of the Baixa sit flush, the arcade has its own colliders
  b.cbox('concrete', [L, H - (arcade ? gh : 0), D - (arcade ? 1 : 0)], [0, (arcade ? gh : 0) + (H - (arcade ? gh : 0)) / 2, -D / 2 - (arcade ? 0.5 : 0)]);
  b.cbox('concrete', [L - 1.4, 4.4, D - 2.4], [0, H + 2.4, -D / 2]);
}

/** Corner tower at the river end of a wing: the arcade, two storeys, an attic with a balustrade and a curved roof. Front +Z faces the river. */
function torreao(b: Build): void {
  const S = 26, gh = 6.8, fh = 4.1, n = 3, H = gh + n * fh, look = lookOf(b, YELLOW, false, 0), tiles = b.tuv('clay_roof_tiles_02', { tint: '#e7926a' }), lead = b.pal('#7d8a86', 0.45, 0.6);
  for (const [lod, near, far] of LODS) b.lod(near, far, () => {
    const W = new Windows(b);
    for (let k = 0; k < 4; k++) b.at([Math.sin(k * Math.PI / 2) * S / 2, 0, Math.cos(k * Math.PI / 2) * S / 2], () => front(b, lod, S, { n, gh, fh, pitch: 4.4, arcade: k === 0 || k === 1 || k === 3, looks: [look], houseBays: [99], shops: false, W, seed: 3 }), [0, k * 90, 0]);
    W.flush();
    const st = look.stone, y = H + 0.6;
    b.box(look.wall, [S - 1, 3.2, S - 1], [0, y + 1.6, 0], { skip: 'y' });
    b.box(st, [S + 0.2, 0.4, S + 0.2], [0, y + 3.3, 0], {});
    if (lod === 0) for (let k = 0; k < 4; k++) b.at([0, 0, 0], () => { const m = Math.floor(S / 0.36); for (let i = 0; i < m; i++) b.box(st, [0.13, 0.9, 0.13], [-S / 2 + (i + 0.5) * (S / m), y + 4.0, S / 2 - 0.2], { skip: 'yY' }); b.box(st, [S, 0.18, 0.4], [0, y + 4.5, S / 2 - 0.2], {}); }, [0, k * 90, 0]);
    // Lead roof: a square dome on a drum
    const seg = lod === 2 ? 4 : 8;
    for (let k = 0; k < 4; k++) b.at([0, y + 3.5, 0], () => { for (let i = 0; i < seg; i++) { const a0 = (i / seg) * Math.PI / 2, a1 = ((i + 1) / seg) * Math.PI / 2, R = S / 2 - 1.2, p = (a: number, s: number): P3 => [s * R * Math.cos(a), Math.sin(a) * 6.5, R * Math.cos(a)]; b.quad(lead, p(a0, -1), p(a0, 1), p(a1, 1), p(a1, -1)); } }, [0, k * 90, 0]);
    b.cyl(st, [0.25, 0.5], 1.6, [0, y + 10.8, 0], { seg: 8 });
    void tiles;
  });
  b.cbox('concrete', [S, H - gh, S], [0, gh + (H - gh) / 2, 0]); b.cbox('concrete', [S - 2, 12, S - 2], [0, H + 5, 0]);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.cbox('concrete', [1.6, gh, 1.6], [x * (S / 2 - 0.8), gh / 2, z * (S / 2 - 0.8)]);
}

// ───────── Houses of the hills: Alfama, the Sé and Chiado

/** Older and smaller than the Baixa: ochre, rose, sky blue, lime white, sage, terracotta, cream, salmon, lilac, lemon. */
const HILL_PAINT = ['#e3b25a', '#e6a7a0', '#a7c2d8', '#efe9dc', '#b0c8a2', '#cd7651', '#ecd5a6', '#e89a7c', '#c2b3d0', '#efcf74'];
/** Azulejo fronts: cobalt and white, green, ochre, pale blue, oxblood. */
const HILL_TILES = ['#7c9fd0', '#7fb096', '#d8bb79', '#a3c0dc', '#c4877a'];
const HG = 3.7, HF = 3.05, SOCLE = 7;
/** Near: modelled windows, balconies and washing; middle: flat frames; far: glass on a stone quad; farthest: the front windows only. */
const HOUSE_LODS: [0 | 1 | 2 | 3, number, number][] = [[0, 0, 30], [1, 30, 85], [2, 85, 240], [3, 240, 1e9]];

function hillHouse(b: Build, p: PrefabParams): void {
  const W = num(p, 'width', 10), D = num(p, 'depth', 10), n = num(p, 'floors', 4), look = num(p, 'look', 1), seed = num(p, 'seed', 1), flat = str(p, 'roof', 'tile') === 'terrace';
  const H = HG + (n - 1) * HF, tiled = look % 4 === 3, paint = HILL_PAINT[(look * 7 + seed) % HILL_PAINT.length]!;
  const face = tiled ? b.tex('square_tiled_wall', { tint: HILL_TILES[(look + seed) % HILL_TILES.length]!, roughness: 0.35, scale: 1.4 }) : b.tex(look % 3 ? 'white_plaster_02' : 'beige_wall_001', { tint: paint });
  const side = b.tex('white_plaster_02', { tint: tiled ? '#e4dccb' : paint }), stone = b.tex('white_plaster_02', { tint: '#ece4d2', roughness: 0.9 }), socle = b.tex('rock_wall_08', { tint: '#d3c9b4' });
  const frame = ['#2f4a3e', '#efece4', '#5a3a22', '#2c3f5a', '#7a2a24'][(look + seed * 2) % 5]!, wood = b.pal(frame, 0.5), iron = b.pal('#1d2022', 0.55, 0.4), door = b.pal(['#4a2a1c', '#23392f', '#2c3548', '#5b221d'][(look + seed) % 4]!, 0.5);
  const tiles = b.tuv('clay_roof_tiles_02', { tint: ['#e8a07a', '#dc9474', '#e6ab88', '#d08a6a', '#c98262', '#e2b090', '#b8775a'][(look * 3 + seed) % 7]! });
  b.wear = (x, y, z) => { const m = 0.5 + 0.5 * Math.sin(x * 1.5 + z * 1.1 + seed) * Math.sin(x * 0.47 - z * 0.6 + y * 0.3 + look); return [Math.min(1, 0.55 * Math.exp(-Math.max(0, y) / 0.8) + 0.45 * Math.exp(-Math.max(0, H - y) / 1.0) * m + 0.2 * m), 0.12 * m]; };
  const cols = Math.max(2, Math.round(W / 2.7)), pitch = W / cols, ww = 1.0, wh = 1.75, dc = seed % cols;
  const wx = (c: number): number => -W / 2 + pitch * (c + 0.5), wy = (f: number): number => HG + (f - 1) * HF + 0.7;
  const balcony = (c: number, f: number): boolean => (f === 1 && (cols === 2 || (c + seed) % 2 === 0)) || (f > 1 && (c + f + look) % 4 === 0);
  const washing = (f: number): boolean => (look + seed + f) % 3 === 0 && f < n - 1;
  const r = b.rng, habit = Array.from({ length: 40 }, () => ({ curtain: r() < 0.6 ? 0.2 + r() * 0.5 : 0, blind: r() < 0.25 ? 0.3 + r() * 0.4 : 0, seed: r() }));
  const roofY = H + 0.05, rise = Math.min(W, D) * 0.3;
  const build = (lod: 0 | 1 | 2 | 3): void => {
    const G = new Windows(b); let q = 0;
    // Further away the wall has no holes, so the glass lies on it
    const pane = (h: Hole, o: Parameters<Windows['add']>[4] = {}): void => { if (lod === 0) windowUnit(b, G, h, { frame, frameSurf: wood, depth: 0.2, panes: [2, 3], sill: stone }, 0, { ...habit[q++ % habit.length]!, ...o }); else G.add(h.w, h.h, [h.x, h.y + h.h / 2, 0.03], 0, { frame, panes: [2, 3], ...habit[q++ % habit.length]!, ...o }); };
    // Walls from the foundation, which goes down the slope, to the eaves
    const holes: Hole[] = [];
    if (lod === 0) { for (let c = 0; c < cols; c++) { holes.push(c === dc ? { x: wx(c), y: 0.05, w: 1.2, h: 2.5 } : { x: wx(c), y: 0.95, w: 0.9, h: 1.4 }); for (let f = 1; f < n; f++) holes.push({ x: wx(c), y: wy(f) - (balcony(c, f) ? 0.55 : 0), w: ww, h: wh + (balcony(c, f) ? 0.55 : 0) }); } }
    wall(b, face, W, H - 0.6, holes, { y0: 0.6, depth: lod === 0 ? 0.2 : 0 });
    const dx = wx(dc), plinth = (y1: number, z: number, x0: number, x1: number): void => b.quad(socle, [x0, -SOCLE, z], [x1, -SOCLE, z], [x1, y1, z], [x0, y1, z]);
    plinth(0.6, 0, -W / 2, dx - 0.6); plinth(0.6, 0, dx + 0.6, W / 2); plinth(0.05, 0, dx - 0.6, dx + 0.6);
    for (const [w, x, z, yaw, s] of [[D, W / 2, -D / 2, 90, side], [W, 0, -D, 180, side], [D, -W / 2, -D / 2, -90, side]] as const) b.at([x, 0, z], () => b.quad(s, [-w / 2, -SOCLE, 0], [w / 2, -SOCLE, 0], [w / 2, H, 0], [-w / 2, H, 0]), [0, yaw, 0]);
    // Front: the door, small windows beside it, then the storeys
    for (let c = 0; c < cols; c++) {
      if (c === dc) { if (lod < 2) b.box(door, [1.2, 2.5, 0.06], [wx(c), 1.3, lod === 0 ? -0.15 : 0.02], { skip: 'z' }); else b.quad(door, [wx(c) - 0.6, 0.05, 0.04], [wx(c) + 0.6, 0.05, 0.04], [wx(c) + 0.6, 2.55, 0.04], [wx(c) - 0.6, 2.55, 0.04]); if (lod < 2) b.box(stone, [1.6, 0.22, 0.14], [wx(c), 2.66, 0.07], { skip: 'z' }); }
      else if (lod < 3) pane({ x: wx(c), y: 0.95, w: 0.9, h: 1.4 }, { panes: [2, 2] });
      for (let f = 1; f < n; f++) {
        const bal = balcony(c, f), h: Hole = { x: wx(c), y: wy(f) - (bal ? 0.55 : 0), w: ww, h: wh + (bal ? 0.55 : 0) };
        if (lod >= 2) { G.add(h.w, h.h, [h.x, h.y + h.h / 2, 0.06], 0, { frame, panes: [2, 3], ...habit[q++ % habit.length]! }); if (lod === 2) b.quad(stone, [h.x - h.w / 2 - 0.2, h.y - 0.1, 0.03], [h.x + h.w / 2 + 0.2, h.y - 0.1, 0.03], [h.x + h.w / 2 + 0.2, h.y + h.h + 0.22, 0.03], [h.x - h.w / 2 - 0.2, h.y + h.h + 0.22, 0.03]); continue; }
        pane(h);
        // Limestone surround, the jambs flat further away
        b.shadow(false, () => {
          b.box(stone, [h.w + 0.36, 0.2, 0.1], [h.x, h.y + h.h + 0.1, 0.05], { skip: 'z' });
          for (const e of [-1, 1]) b.box(stone, [0.18, h.h, lod === 0 ? 0.08 : 0.02], [h.x + e * (h.w / 2 + 0.09), h.y + h.h / 2, lod === 0 ? 0.04 : 0.01], { skip: lod === 0 ? 'zyY' : 'zyYxX' });
        });
        if (bal) {
          const x0 = h.x - h.w / 2 - 0.25, x1 = h.x + h.w / 2 + 0.25, y = h.y, d = 0.55;
          b.box(stone, [x1 - x0, 0.12, d], [h.x, y - 0.06, d / 2], { skip: 'z' });
          railing(b, iron, [[x0, y, 0.02], [x0, y, d - 0.04], [x1, y, d - 0.04], [x1, y, 0.02]], 0.95, { lod: lod === 0 ? 0 : 1, collide: false, gap: 0.13 });
        } else if (lod === 0) b.box(stone, [h.w + 0.3, 0.08, 0.2], [h.x, h.y - 0.04, 0.08], { skip: 'z' });
      }
    }
    // Washing on a line in front of the windows, the way it hangs all over Alfama
    if (lod === 0) for (let f = 1; f < n; f++) if (washing(f)) laundry(b, [-W / 2 + 0.6, wy(f) - 0.25, 0.75], [W / 2 - 0.6, wy(f) - 0.25, 0.75], seed * 7 + f + look, 0.75);
    // Back and sides: windows only, they look up the hill
    if (lod < 2) b.at([0, 0, -D], () => { for (let c = 0; c < cols; c++) for (let f = 1; f < n; f++) if ((c + f + seed) % 3) G.add(ww, wh - 0.2, [-wx(c), wy(f) + wh / 2, -0.04], 180, { frame, panes: [2, 3], ...habit[q++ % habit.length]! }); });
    if (lod < 2) {
      // Quoins, the band over the ground floor, the cornice under the eaves
      for (const e of [-1, 1]) b.box(stone, [0.5, H - 0.6, 0.1], [e * (W / 2 - 0.25), H / 2 + 0.3, 0.05], { skip: 'zyY' });
      b.box(stone, [W, 0.22, 0.18], [0, HG - 0.25, 0.09], { skip: 'z' });
      b.box(stone, [W + 0.3, 0.28, 0.4], [0, H - 0.1, 0.12], { skip: 'z' });
      for (const [x0, x1] of [[-W / 2, dx - 0.6], [dx + 0.6, W / 2]] as const) if (x1 - x0 > 0.05) b.box(socle, [x1 - x0, 0.6, 0.12], [(x0 + x1) / 2, 0.3, 0.06], { skip: 'zy' });
    }
    // Roof: tiles on a low hip with eaves, or a terrace with a parapet and a little stair house
    if (flat) {
      b.quad(b.pal('#a89c88', 0.85), [-W / 2, roofY, 0], [W / 2, roofY, 0], [W / 2, roofY, -D], [-W / 2, roofY, -D]);
      if (lod < 3) for (const [w, x, z, yaw] of [[W, 0, 0, 0], [W, 0, -D, 180], [D, W / 2, -D / 2, 90], [D, -W / 2, -D / 2, -90]] as const) b.at([x, 0, z], () => b.box(side, [w, 0.9, 0.22], [0, roofY + 0.45, -0.11], { skip: lod < 2 ? 'y' : 'yz' }), [0, yaw, 0]);
      if (lod < 3) { b.box(side, [2.4, 2.4, 2.6], [W * (seed % 2 ? 0.25 : -0.25), roofY + 1.2, -D * 0.6], { skip: 'y' }); b.box(tiles, [2.7, 0.15, 2.9], [W * (seed % 2 ? 0.25 : -0.25), roofY + 2.45, -D * 0.6]); }
      if (lod === 0) laundry(b, [-W / 2 + 1, roofY + 1.7, -D * 0.25], [W / 2 - 1, roofY + 1.7, -D * 0.3], seed + look * 3, 0.9);
    } else {
      const o = 0.35, a: P3 = [-W / 2 - o, roofY, o], c: P3 = [W / 2 + o, roofY, o], d: P3 = [W / 2 + o, roofY, -D - o], e: P3 = [-W / 2 - o, roofY, -D - o];
      const along = W >= D, k = (along ? D : W) / 2 + o, t0: P3 = along ? [-W / 2 - o + k, roofY + rise, -D / 2] : [0, roofY + rise, o - k], t1: P3 = along ? [W / 2 + o - k, roofY + rise, -D / 2] : [0, roofY + rise, -D - o + k];
      if (along) { b.quad(tiles, a, c, t1, t0); b.quad(tiles, d, e, t0, t1); b.mesh(tiles, [...c, ...d, ...t1], [0.86, 0.51, 0, 0.86, 0.51, 0, 0.86, 0.51, 0], [0, 1, 2], [0, 0, D, 0, D / 2, rise]); b.mesh(tiles, [...e, ...a, ...t0], [-0.86, 0.51, 0, -0.86, 0.51, 0, -0.86, 0.51, 0], [0, 1, 2], [0, 0, D, 0, D / 2, rise]); }
      else { b.quad(tiles, c, d, t1, t0); b.quad(tiles, e, a, t0, t1); b.mesh(tiles, [...a, ...c, ...t0], [0, 0.51, 0.86, 0, 0.51, 0.86, 0, 0.51, 0.86], [0, 1, 2], [0, 0, W, 0, W / 2, rise]); b.mesh(tiles, [...d, ...e, ...t1], [0, 0.51, -0.86, 0, 0.51, -0.86, 0, 0.51, -0.86], [0, 1, 2], [0, 0, W, 0, W / 2, rise]); }
      if (lod < 2) b.quad(b.pal('#6d5a4a', 0.9), e, d, c, a, { tone: 0.6 });
      // Chimneys, Alfama has many
      if (lod < 2) for (let i = 0; i < 1 + (seed % 2); i++) { const x = (i ? -1 : 1) * W * 0.22, z = -D * (0.35 + 0.2 * i); b.box(side, [0.7, rise + 1.3, 0.6], [x, roofY + (rise + 1.3) / 2, z], { skip: 'y' }); b.box(tiles, [0.95, 0.12, 0.85], [x, roofY + rise + 1.36, z]); }
      else if (lod === 2 && seed % 2) b.box(side, [0.7, rise + 1.3, 0.6], [W * 0.22, roofY + (rise + 1.3) / 2, -D * 0.35], { skip: 'yY' });
      // A skylight in the slope now and then
      if (lod < 2 && (seed + look) % 3 === 0) { const f = 0.45, p: P3 = along ? [W * 0.12, roofY + rise * f + 0.03, o - k * f] : [W / 2 + o - k * f, roofY + rise * f + 0.03, -D * 0.4]; const sl = rise / k; b.at(p, () => b.quad(b.pal('#28323a', 0.12, 0.3), [-0.4, -0.35 * sl + 0.03, 0.35], [0.4, -0.35 * sl + 0.03, 0.35], [0.4, 0.35 * sl + 0.03, -0.35], [-0.4, 0.35 * sl + 0.03, -0.35]), along ? [0, 0, 0] : [0, 90, 0]); }
    }
    G.flush();
  };
  for (const [lod, near, far] of HOUSE_LODS) { if (lod) b.ghost(() => b.lod(near, far, () => build(lod))); else b.lod(near, far, () => build(0)); }
  b.cbox('concrete', [W, H + SOCLE, D], [0, (H - SOCLE) / 2, -D / 2]);
  if (!flat) b.cbox('concrete', [W - 1, rise, D - 1], [0, roofY + rise / 2, -D / 2]);
}

export const HOUSE_PREFABS = [
  def('lx_house', ['Lisbon hillside house', 'Lizbon yamaç evi'], 'urban', [
    pNum('width', ['Width', 'Genişlik'], 10, 6, 18, 0.5), pNum('depth', ['Depth', 'Derinlik'], 10, 6, 16, 0.5), pNum('floors', ['Storeys', 'Kat'], 4, 2, 6),
    pNum('look', ['Paint or tiles', 'Boya ya da çini'], 1, 1, 20), pSel('roof', ['Roof', 'Çatı'], 'tile', { tile: ['Tiles', 'Kiremit'], terrace: ['Terrace', 'Teras'] }), pSeed(),
  ], hillHouse, ['lisbon', 'old town']),
  def('lx_row', ['Pombaline houses', 'Pombal tarzı evler'], 'urban', [
    pNum('length', ['Length', 'Uzunluk'], 50, 8, 90, 0.5), pNum('depth', ['Depth', 'Derinlik'], 16, 8, 30, 0.5), pNum('floors', ['Storeys above the shops', 'Dükkân üstü kat'], 4, 2, 6),
    pBool('arcade', ['Arcade', 'Revaklı'], false), pSel('ends', ['Fronts at the ends', 'Uçlarda cephe'], 'both', { both: ['Both', 'İkisi'], left: ['Left', 'Sol'], right: ['Right', 'Sağ'], none: ['None', 'Yok'] }),
    pBool('back', ['Front at the back', 'Arkada cephe'], false), pBool('shops', ['Shops', 'Dükkânlar'], true), pSeed(),
  ], row, ['lisbon', 'city']),
  def('lx_torreao', ['Corner tower of the square', 'Meydanın köşe kulesi'], 'urban', [], torreao, ['lisbon']),
];
