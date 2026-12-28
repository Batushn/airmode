// Houses of the old town: a ground floor of stone or plaster, jettied timber-framed storeys in every colour of the town, steep roofs of flat brown tiles with
// rows of small dormers, the gables of Petite France with their open drying lofts. A dusting of snow on every roof. Front at z = 0 looking along +Z, the house
// reaches to z = -depth. `water` sinks a stone foot into the canal.
import type { PrefabParams } from '../../core/types';
import { flag, num, str, type Build, type P3, type Surf } from '../../world/prefabs/urban/lib/build';
import { def, pBool, pLit, pNum, pSeed, pSel } from '../../world/prefabs/urban/lib/def';
import { Windows } from '../../world/prefabs/urban/lib/glass';

export const GF = 3.6, FH = 2.75, JET = 0.22;
export const eave = (floors: number): number => GF + (floors - 1) * FH;
/** Ochre, rose, ox-blood, sage, pale blue, cream, salmon, white, mustard, lilac. */
const PAINT = ['#d8a65c', '#d99c90', '#a8493d', '#a7b78e', '#a3b6c6', '#e6d9bd', '#e0a27e', '#ece6da', '#e1bf62', '#bba3b8'];
const BEAM = ['#4a3324', '#6b2c22', '#55524e', '#3b3f36'];
const SIGNS = ['BOULANGERIE', 'LIBRAIRIE', 'WINSTUB', 'FROMAGES', 'BRETZELS', 'CHOCOLAT', 'ÉPICERIE', 'PÂTISSERIE', 'HORLOGER', 'CAFÉ', 'TISSUS', 'VINS D’ALSACE'];
const PITCH = Math.tan((56 * Math.PI) / 180);

function roofOf(b: Build, seed: number): Surf { return b.tuv('clay_roof_tiles_02', { tint: ['#d9a08a', '#c99582', '#e0ae94', '#b98a7e'][seed % 4]! }); }
function snowOf(b: Build): Surf { return b.tex('snow_02', { tint: '#f2f5ff', scale: 1.5 }); }
/** Pitched roof over x in -w/2..w/2 (ridge along z from z0 to z1) with snow on both slopes. */
function roofX(b: Build, tiles: Surf, snow: Surf | null, w: number, y: number, z0: number, z1: number, over: number, snowy: number, courses = false): number {
  const rise = (w / 2) * PITCH, X = w / 2 + over, Y = y - over * PITCH, R = y + rise;
  b.quad(tiles, [0, R, z1], [0, R, z0], [-X, Y, z0], [-X, Y, z1]); b.quad(tiles, [0, R, z0], [0, R, z1], [X, Y, z1], [X, Y, z0]);
  b.quad(tiles, [-X, Y, z1], [-X, Y, z0], [-X, Y - 0.12, z0], [-X, Y - 0.12, z1]); b.quad(tiles, [X, Y, z0], [X, Y, z1], [X, Y - 0.12, z1], [X, Y - 0.12, z0]);
  if (snow && snowy > 0) for (const g of [-1, 1]) {
    // Snow lies thicker on the side away from the sun and stops above the eaves, where the warmth of the attic melts it. Close by it is a dusting that
    // fills the courses of the tiles: white lines with the red of the tiles between them, a full cap only along the ridge
    const k = g > 0 ? snowy : snowy * 0.6, end = 1 - (0.45 + (1 - k) * 0.4), n = 0.07;
    const band = (ta: number, tb: number, tone: number): void => { const ya = R - X * ta * PITCH + n, yb = R - X * tb * PITCH + n, xa = g * X * ta, xb = g * X * tb; b.quad(snow, ...((g > 0 ? [[xa, ya, z0], [xa, ya, z1], [xb, yb, z1], [xb, yb, z0]] : [[xa, ya, z1], [xa, ya, z0], [xb, yb, z0], [xb, yb, z1]]) as [P3, P3, P3, P3]), { tones: [tone, tone, tone * 0.94, tone * 0.94] }); };
    if (!courses) { band(0, end, 1); continue; }
    const cap = 0.12 + 0.1 * k, m = Math.max(3, Math.round((X * (end - cap) * 1.8) / 0.62)), dt = (end - cap) / m;
    band(0, cap, 1);
    // Seven centimetres of snow throw no shadow worth drawing
    b.shadow(false, () => { for (let i = 0; i < m; i++) { const h = Math.sin(i * 12.9898 + w * 78.233 + z0 * 3.1) * 43758.5453, q = h - Math.floor(h), t = cap + i * dt; band(t + dt * 0.15, t + dt * (0.15 + (0.3 + 0.45 * q) * (1 - (i / m) * 0.5)), 0.96 + 0.04 * q); } });
  }
  return R;
}
/** Timber of a gable in the plane x = 0 seen from +x: rafters along both slopes, a king post, studs and collar beams. Half width hw, height h, middle at z. */
function gableTimber(b: Build, beam: Surf, x: number, z: number, hw: number, h: number, g: number, fine: boolean): void {
  const t = 0.16, len = Math.hypot(hw, h), a = (Math.atan2(h, hw) * 180) / Math.PI, o: { skip: string } = { skip: g > 0 ? 'x' : 'X' };
  b.box(beam, [0.1, t, len], [x, h / 2, z - hw / 2], { rot: [-a, 0, 0], ...o }); b.box(beam, [0.1, t, len], [x, h / 2, z + hw / 2], { rot: [a, 0, 0], ...o });
  b.box(beam, [0.1, h, t], [x, h / 2, z], o);
  if (!fine) { for (const y of [FH * 0.95, FH * 1.9]) if (y < h - 0.8) b.box(beam, [0.1, t, 2 * hw * (1 - y / h)], [x, y, z], o); return; }
  // Studs every metre and a half up to the rafters, collar beams at the attic floors, small attic windows between them
  const k = Math.max(2, Math.round(hw / 1.5)); for (let i = 1; i < k; i++) for (const s of [-1, 1]) { const u = (i / k) * hw, top = h * (1 - u / hw); b.box(beam, [0.1, top, t * 0.85], [x, top / 2, z + s * u], o); }
  for (const y of [FH * 0.95, FH * 1.9, FH * 2.85]) if (y < h - 0.8) b.box(beam, [0.1, t, 2 * hw * (1 - y / h)], [x, y, z], o);
  for (const [y, m] of [[0.75, 2], [0.75 + FH * 0.95, 1]] as const) if (y + 1.4 < h * 0.8) for (let i = 0; i < m; i++) { const u = m === 1 ? 0.75 : (i ? 1 : -1) * hw * 0.32; b.box(b.pal('#2a2622', 0.3, 0.1), [0.04, 0.9, 0.6], [x + 0.05 * Math.sign(x), y + 0.45, z + u], {}); b.box(b.pal('#e9e1d2', 0.6), [0.06, 0.08, 0.8], [x + 0.06 * Math.sign(x), y - 0.02, z + u], {}); }
  for (const s of [-1, 1]) { const L2 = Math.hypot(hw / 2, Math.min(FH * 0.95, h / 2)), a2 = (Math.atan2(Math.min(FH * 0.95, h / 2), hw / 2) * 180) / Math.PI; b.box(beam, [0.1, t * 0.8, L2], [x, Math.min(FH * 0.95, h / 2) / 2, z + s * hw * 0.75], { rot: [s * a2, 0, 0], ...o }); }
}
/** Wall of one timber-framed storey, x in -w/2..w/2, at z = 0, windows given by their middles. */
function frameWall(b: Build, plaster: Surf, beam: Surf, w: number, y0: number, h: number, xs: number[], ww: number, wh: number, sill: number, fine: boolean, cross: number): void {
  const t = 0.2, d = 0.07;
  const hole = xs.map((x) => ({ x, y: y0 + sill, w: ww, h: wh }));
  const cutsX = [...new Set([-w / 2, w / 2, ...hole.flatMap((q) => [q.x - q.w / 2, q.x + q.w / 2])])].sort((p, q) => p - q), ys = [y0, y0 + sill, y0 + sill + wh, y0 + h];
  for (let j = 0; j < 3; j++) for (let i = 0; i + 1 < cutsX.length; i++) { const cx = (cutsX[i]! + cutsX[i + 1]!) / 2; if (j === 1 && hole.some((q) => Math.abs(cx - q.x) < q.w / 2)) continue; b.quad(plaster, [cutsX[i]!, ys[j]!, 0], [cutsX[i + 1]!, ys[j]!, 0], [cutsX[i + 1]!, ys[j + 1]!, 0], [cutsX[i]!, ys[j + 1]!, 0]); }
  // Sill beam, head plate, corner posts, posts beside every window
  b.box(beam, [w + 0.06, t, d * 2], [0, y0 + t / 2, d], { skip: 'z' }); b.box(beam, [w + 0.06, t * 0.9, d * 2], [0, y0 + h - t * 0.45, d], { skip: 'z' });
  for (const x of [-w / 2 + t / 2, w / 2 - t / 2]) b.box(beam, [t, h, d * 2], [x, y0 + h / 2, d], { skip: 'z' });
  for (const q of hole) for (const g of [-1, 1]) b.box(beam, [t * 0.8, h - t * 1.6, d * 1.6], [q.x + g * (q.w / 2 + t * 0.4), y0 + h / 2, d * 0.8], { skip: 'zyY' });
  if (!fine) return;
  for (const q of hole) {
    b.box(beam, [q.w + t * 1.6, t * 0.7, d * 1.6], [q.x, q.y - t * 0.35, d * 0.8], { skip: 'z' }); b.box(beam, [q.w + t * 1.6, t * 0.6, d * 1.6], [q.x, q.y + q.h + t * 0.3, d * 0.8], { skip: 'z' });
    // Under the window: a St Andrew's cross or a lozenge, the signs of the Alsatian carpenter
    const py = y0 + t, ph = sill - t * 1.35, pw = q.w;
    if (ph > 0.3) { const L = Math.hypot(pw, ph), a = (Math.atan2(ph, pw) * 180) / Math.PI; if (cross % 2) for (const g of [-1, 1]) b.box(beam, [L, t * 0.55, d * 1.4], [q.x, py + ph / 2, d * 0.7], { rot: [0, 0, g * a], skip: 'z' }); else { for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) b.box(beam, [Math.hypot(pw, ph) / 2, t * 0.5, d * 1.4], [q.x + (sx * pw) / 4, py + ph / 2 + (sy * ph) / 4, d * 0.7], { rot: [0, 0, sx * sy * -a], skip: 'z' }); } }
  }
  // Braces between the windows: the figure of a man that holds the corner posts
  if (cross % 3 !== 2) for (const x of [-w / 2 + t, w / 2 - t]) { const g = x < 0 ? 1 : -1, L = Math.hypot(0.9, h * 0.6); b.box(beam, [t * 0.7, L, d * 1.4], [x + g * 0.45, y0 + h * 0.5, d * 0.7], { rot: [0, 0, g * -(Math.atan2(0.9, h * 0.6) * 180) / Math.PI], skip: 'z' }); }
}

function house(b: Build, p: PrefabParams): void {
  const W = num(p, 'width', 8), D = num(p, 'depth', 12), n = num(p, 'floors', 4), seed = num(p, 'seed', 1), lit = num(p, 'lit', 0.4), snowy = num(p, 'snow', 0.8), gableRoof = str(p, 'roof', 'gable') === 'gable', water = flag(p, 'water', false), loft = flag(p, 'loft', false), shop = flag(p, 'shop', true), xmas = flag(p, 'xmas', true), kammer = str(p, 'style', 'timber') === 'kammerzell', masonry = str(p, 'style', 'timber') === 'stone';
  const r = b.rng, H = eave(n), paint = PAINT[(num(p, 'paint', 1) - 1) % PAINT.length]!, beamC = kammer ? '#3a2618' : BEAM[(seed + num(p, 'paint', 1)) % BEAM.length]!;
  const plaster = b.tex('white_plaster_02', { tint: masonry ? '#e7d6c6' : paint }), low = flag(p, 'stone', seed % 3 !== 0) || kammer ? b.tex('red_sandstone_wall', { tint: '#f6d2c8', scale: 1.4 }) : plaster, beam = b.timber(beamC), tiles = roofOf(b, seed), snow = snowOf(b);
  const side = b.tex('white_plaster_02', { tint: ['#e2d5c2', '#d8c6b4', '#e6d2b4'][seed % 3]! }), jet = kammer ? 0.35 : masonry ? 0 : JET;
  b.wear = (x, y) => { const m = 0.5 + 0.5 * Math.sin(x * 1.9 + y * 0.7 + seed) * Math.sin(x * 0.6 - y * 0.4 + seed * 3); return [Math.min(1, 0.5 * Math.exp(-Math.max(0, y) / 0.8) + 0.3 * m), 0.12 * m]; };
  const cols = Math.max(2, Math.round((W - 0.8) / (kammer ? 1.25 : 1.9))), pitch = (W - 0.8) / cols, xs = Array.from({ length: cols }, (_, i) => -W / 2 + 0.4 + pitch * (i + 0.5)), ww = kammer ? Math.min(0.95, pitch - 0.3) : Math.min(1.0, pitch - 0.75), wh = kammer ? 1.25 : 1.35;
  const habit = Array.from({ length: 64 }, () => ({ lit: r() < lit, curtain: r() < 0.7 ? 0.2 + r() * 0.5 : 0, glow: 0.4 + 0.4 * r(), seed: r() }));
  const top = n - 1, zf = (f: number): number => (f ? jet * f : 0), ridgeH = (gableRoof ? W / 2 : (D + jet * top) / 2) * PITCH, zr = (jet * top - D) / 2, signK = Math.floor(seed * 7 + W * 3) % SIGNS.length;
  const build = (lod: 0 | 1 | 2): void => {
    const fine = lod === 0, glass = new Windows(b); let q = 0;
    const pane = (x: number, y: number, w: number, h: number, z: number, o: Parameters<Windows['add']>[4] = {}): void => { const hb = habit[q++ % habit.length]!; glass.add(w, h, [x, y + h / 2, z], 0, { panes: [2, 3], frame: '#efe9dc', tint: '#ffd6a0', ...hb, ...o }); };
    // Ground floor: door, shop window under a sign, or plain windows
    b.at([0, 0, 0], () => {
      const door = (seed * 3) % cols, holes = xs.map((x, i) => (i === door ? { x, y: 0, w: 1.15, h: 2.4 } : shop ? { x, y: 0.45, w: Math.min(2.2, pitch - 0.35), h: 2.35 } : { x, y: 1.0, w: ww, h: wh }));
      if (lod === 2) b.quad(low, [-W / 2, 0, 0], [W / 2, 0, 0], [W / 2, GF, 0], [-W / 2, GF, 0]);
      else { const cx = [...new Set([-W / 2, W / 2, ...holes.flatMap((h) => [h.x - h.w / 2, h.x + h.w / 2])])].sort((a, c) => a - c), ys = [...new Set([0, GF, ...holes.flatMap((h) => [h.y, h.y + h.h])])].sort((a, c) => a - c); for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i + 1 < cx.length; i++) { const mx = (cx[i]! + cx[i + 1]!) / 2, my = (ys[j]! + ys[j + 1]!) / 2; if (holes.some((h) => Math.abs(mx - h.x) < h.w / 2 && my > h.y && my < h.y + h.h)) continue; b.quad(low, [cx[i]!, ys[j]!, 0], [cx[i + 1]!, ys[j]!, 0], [cx[i + 1]!, ys[j + 1]!, 0], [cx[i]!, ys[j + 1]!, 0]); } }
      holes.forEach((h, i) => {
        if (fine) { for (const g of [-1, 1]) b.box(low, [0.06, h.h, 0.28], [h.x + g * (h.w / 2 - 0.03), h.y + h.h / 2, -0.14], { skip: g > 0 ? 'X' : 'x' }); b.box(low, [h.w, 0.06, 0.28], [h.x, h.y + h.h - 0.03, -0.14], { skip: 'Y' }); }
        if (i === door) { b.box(b.pal(['#5b2a1e', '#2c3b33', '#3d2c20', '#2a3346'][seed % 4]!, 0.5), [h.w, h.h, 0.06], [h.x, h.h / 2, fine ? -0.26 : 0.01], { skip: 'z' }); if (fine) b.box(b.pal('#c9a45c', 0.35, 0.8), [0.06, 0.06, 0.12], [h.x + 0.4, 1.1, -0.2]); }
        else if (shop) { pane(h.x, h.y, h.w, h.h, fine ? -0.24 : 0.02, { kind: 'shop', lit: lit > 0.05, glow: 0.8, curtain: 0, tint: '#ffcf96', panes: [2, 1], room: { size: [h.w + 1, 3.2, 4], at: [(h.w + 1) / 2, h.y + h.h / 2] } }); if (lod < 2 && i === (door + 1) % cols) b.plane(b.art(`sx-sign${signK}`, 512, 80, (g, x, y) => { g.fillStyle = ['#2a2018', '#1f2a24', '#3a1612', '#e8dcc4'][seed % 4]!; g.fillRect(0, 0, x, y); g.fillStyle = seed % 4 === 3 ? '#5a2418' : '#f2d7a0'; g.font = `600 ${Math.round(y * 0.56)}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(SIGNS[signK]!, x / 2, y / 2 + 2, x * 0.92); }, 'print'), Math.min(h.w + 0.6, 3.4), 0.5, [h.x, GF - 0.45, 0.04]); }
        else pane(h.x, h.y, h.w, h.h, fine ? -0.22 : 0.02);
      });
      if (lod < 2) b.box(beam, [W + 0.1, 0.24, 0.3], [0, GF - 0.12, 0.08], { skip: 'z' });
      // Christmas: a fir garland with warm bulbs over the shop fronts
      if (xmas && fine) { const fir = b.pal('#24361f', 0.9), bulb = b.pal('#ffe0b0', 0.4, 0, { color: '#ffb35a', k: 9 }); b.tube(fir, Array.from({ length: 9 }, (_, i): P3 => { const t = i / 8; return [(t - 0.5) * (W - 0.6), GF - 0.5 - 0.25 * Math.sin(t * Math.PI * Math.max(1, cols - 1)) ** 2, 0.18]; }), 0.11, { seg: 5 }); if (fine) for (let i = 0; i < Math.round(W * 2.2); i++) b.box(bulb, [0.05, 0.05, 0.05], [-W / 2 + 0.4 + (i / Math.round(W * 2.2)) * (W - 0.8), GF - 0.58 - 0.18 * (i % 2), 0.3]); if (fine && seed % 2) { const red = b.pal('#9c1a1a', 0.5); b.box(red, [0.28, 0.2, 0.06], [xs[0]!, GF - 0.45, 0.3]); b.box(red, [0.28, 0.2, 0.06], [xs[cols - 1]!, GF - 0.45, 0.3]); } }
    });
    // Upper storeys, each jettied a little further out
    for (let f = 1; f < n; f++) {
      const y0 = GF + (f - 1) * FH, z = zf(f), isLoft = loft && f === top;
      b.at([0, 0, z], () => {
        if (masonry) { b.quad(plaster, [-W / 2, y0, 0], [W / 2, y0, 0], [W / 2, y0 + FH, 0], [-W / 2, y0 + FH, 0]); for (const x of xs) { pane(x, y0 + 0.7, ww, wh, 0.02); if (lod < 2) b.box(b.tex('red_sandstone_wall', { tint: '#f6d2c8', scale: 1.4 }), [ww + 0.3, 0.16, 0.18], [x, y0 + 0.62, 0.09], { skip: 'z' }); } return; }
        if (isLoft) { b.quad(b.pal('#1d1814', 0.9), [-W / 2, y0, -0.6], [W / 2, y0, -0.6], [W / 2, y0 + FH, -0.6], [-W / 2, y0 + FH, -0.6]); b.box(beam, [W, 0.18, 0.2], [0, y0 + 1.0, 0], {}); b.box(beam, [W, 0.2, 0.25], [0, y0 + FH - 0.1, 0]); for (let i = 0; i <= cols * 2; i++) b.box(beam, [0.12, FH, 0.14], [-W / 2 + 0.06 + (i * (W - 0.12)) / (cols * 2), y0 + FH / 2, 0], {}); if (fine) for (let i = 0; i < W * 3; i++) b.box(beam, [0.05, 0.85, 0.05], [-W / 2 + 0.2 + i / 3, y0 + 0.55, 0], {}); b.cbox('wood', [W, FH, 0.25], [0, y0 + FH / 2, 0]); return; }
        if (lod === 2) { b.quad(plaster, [-W / 2, y0, 0], [W / 2, y0, 0], [W / 2, y0 + FH, 0], [-W / 2, y0 + FH, 0]); for (const x of xs) pane(x, y0 + 0.7, ww, wh, 0.01); return; }
        frameWall(b, plaster, beam, W, y0, FH, xs, ww, wh, kammer ? 1.0 : 0.75, fine, seed + f);
        for (const x of xs) { pane(x, y0 + (kammer ? 1.0 : 0.75), ww, wh, -0.08); if (fine && !kammer && (seed + f) % 3 !== 0) for (const g of [-1, 1]) b.box(b.pal(['#2f4a3a', '#6a2a22', '#3d4f45', '#33465e', '#4f5b3e'][(seed + f) % 5]!, 0.6), [ww * 0.42, wh * 0.96, 0.04], [x + g * (ww * 0.73), y0 + 0.75 + wh / 2, 0.1], { skip: 'z' }); }
        if (kammer && fine) for (const x of xs) b.box(beam, [0.14, 0.75, 0.16], [x - pitch / 2, y0 + 0.4, 0.12]);
      });
      // Underside of the jetty
      if (jet > 0) b.box(beam, [W, 0.12, jet], [0, y0 - 0.06, z - jet / 2], { skip: 'Y' });
    }
    // Sides and back: plain plaster, a few windows on the back
    const zt = zf(top);
    b.box(masonry ? side : plaster, [W - 0.02, H, D], [0, H / 2, -D / 2], { skip: 'Zy', tone: 0.92 }); if (jet > 0) for (let f = 1; f < n; f++) b.box(side, [W, FH, zf(f)], [0, GF + (f - 0.5) * FH, zf(f) / 2], { skip: 'zZyY' });
    if (water) { b.wear = (x, y) => [Math.min(1, 0.9 * Math.exp(-Math.max(0, y + 2.9) / 0.5) + 0.2 * (0.5 + 0.5 * Math.sin(x * 2.1 + y))), 0.15]; b.box(b.tex('red_sandstone_wall', { tint: '#d8bcb0', scale: 1.4 }), [W, 6.2, D + 0.4], [0, -3.1, -D / 2 + 0.2], { skip: 'Y' }); b.wear = undefined; }
    // Roof: gable to the street with the attic storeys in timber, or eaves to the street with rows of little dormers
    b.at([0, H, 0], () => {
      if (gableRoof) {
        b.at([0, 0, 0], () => {
          const R = roofX(b, tiles, snowy > 0 ? snow : null, W, 0, -D, zt + 0.5, 0.35, snowy, lod < 2);
          // Gable face with its attic windows and the beam of the hoist
          b.extrude(plaster, [[-W / 2, 0], [W / 2, 0], [0, R]], 0.12, [0, 0, zt - 0.06], { caps: 2 });
          b.extrude(masonry ? side : plaster, [[-W / 2, 0], [W / 2, 0], [0, R]], 0.12, [0, 0, -D + 0.06], { caps: 1, tone: 0.9 });
          if (lod < 2 && !masonry) { const t = 0.18; for (const u of [-W / 2 + 0.1, 0, W / 2 - 0.1]) b.box(beam, [t, R * (1 - Math.abs(u) / (W / 2)) + 0.01, 0.12], [u, (R * (1 - Math.abs(u) / (W / 2))) / 2, zt + 0.06], { skip: 'z' }); for (const y of [FH * 0.95, FH * 1.9]) if (y < R - 0.8) { const half = (W / 2) * (1 - y / R); b.box(beam, [half * 2, t, 0.12], [0, y, zt + 0.06], { skip: 'z' }); } for (let k = 0; k < 3; k++) { const y = 0.6 + k * FH * 0.95, half = (W / 2) * (1 - (y + 1.3) / R); if (half < 0.8) break; const m = Math.max(1, Math.floor((half * 2) / 1.6)); for (let i = 0; i < m; i++) pane(-half + (half * 2 * (i + 0.5)) / m, y, 0.7, 1.0, zt + 0.07, { panes: [2, 2] }); } if (fine) b.box(beam, [0.2, 0.2, 1.2], [0, R - 1.0, zt + 0.5]); }
          b.box(b.tex('red_brick', { tint: '#c8a090' }), [0.6, 1.6, 0.6], [W * 0.18, R + 0.2, -D * (0.3 + (seed % 3) * 0.15)]);
        });
      } else {
        b.at([0, 0, zr], () => roofX(b, tiles, snowy > 0 ? snow : null, D + zt, 0, -W / 2 - 0.3, W / 2 + 0.3, 0.35, snowy, lod < 2), [0, 90, 0]);
        // The gables between the roofs rise above the neighbours: plaster in the colour of the house, timbered like the front
        for (const g of [-1, 1]) { b.extrude(masonry ? side : plaster, [[-(D + zt) / 2, 0], [(D + zt) / 2, 0], [0, ridgeH]], 0.1, [g * (W / 2 - 0.05), 0, zr], { rot: [0, 90, 0], caps: g > 0 ? 2 : 1, tone: 0.92 }); if (lod < 2 && !masonry) b.shadow(false, () => gableTimber(b, beam, g * (W / 2 + 0.05), zr, (D + zt) / 2, ridgeH, g, fine)); }
        // Dormers in rows up the front slope
        if (lod < 2) for (let row = 0; row < 3; row++) {
          const v = 0.12 + row * 0.27, y = ridgeH * v + 0.05, zz = zt - ((D + zt) / 2) * v + 0.15, m = Math.max(1, Math.floor((W - 1.2) / (row === 0 ? 2.2 : row === 1 ? 2.9 : 4))), dw = row === 2 ? 0.6 : 0.85;
          if (row === 2 && D < 10) break;
          for (let i = 0; i < m; i++) { const x = -W / 2 + 0.6 + ((W - 1.2) * (i + 0.5)) / m; b.box(plaster, [dw + 0.2, 0.95, 0.8], [x, y + 0.45, zz - 0.25], { skip: 'yz' }); b.plane(b.pal('#211c18', 0.8), dw, 0.7, [x, y + 0.42, zz + 0.16]); b.box(tiles, [dw + 0.5, 0.1, 1.2], [x, y + 1.0, zz - 0.2], { rot: [14, 0, 0] }); if (fine && snowy > 0) b.box(snow, [dw + 0.45, 0.06, 1.0], [x, y + 1.07, zz - 0.25], { rot: [14, 0, 0] }); }
        }
        b.box(b.tex('red_brick', { tint: '#c8a090' }), [0.6, 1.6, 0.6], [W * (seed % 2 ? 0.25 : -0.2), ridgeH + 0.2, zr - 0.4]);
      }
    });
    glass.flush();
  };
  b.lod(0, 28, () => build(0)); b.ghost(() => { b.lod(28, 120, () => build(1)); b.lod(120, 1e9, () => build(2)); });
  b.wear = undefined;
  const zt = zf(top), fz = Math.max(0, zt);
  b.cbox('concrete', [W, H + (water ? 6.2 : 0.5), D + fz], [0, (H - (water ? 6.2 : 0.5)) / 2, (fz - D) / 2]);
  if (gableRoof) b.cmesh('concrete', (c) => { const s = c.pal('#fff'), R = ridgeH; c.quad(s, [0, H + R, -D], [0, H + R, zt + 0.5], [-W / 2 - 0.3, H - 0.2, zt + 0.5], [-W / 2 - 0.3, H - 0.2, -D]); c.quad(s, [0, H + R, zt + 0.5], [0, H + R, -D], [W / 2 + 0.3, H - 0.2, -D], [W / 2 + 0.3, H - 0.2, zt + 0.5]); });
  else b.cmesh('concrete', (c) => { const s = c.pal('#fff'), R = ridgeH; c.quad(s, [-W / 2, H + R, zr], [W / 2, H + R, zr], [W / 2, H - 0.2, zt + 0.35], [-W / 2, H - 0.2, zt + 0.35]); c.quad(s, [W / 2, H + R, zr], [-W / 2, H + R, zr], [-W / 2, H - 0.2, -D - 0.35], [W / 2, H - 0.2, -D - 0.35]); });
}

/** A row of houses as one piece, for the blocks that are seen from above and from afar. */
function row(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 24), D = num(p, 'depth', 12), seed = num(p, 'seed', 1), r = b.rng, snow = snowOf(b), back = b.tex('white_plaster_02', { tint: '#ddd0bc' });
  const parts: { x: number; w: number; n: number; gable: boolean; k: number }[] = [];
  for (let x = -L / 2; x < L / 2 - 0.5;) { const w = Math.min(L / 2 - x, 6 + Math.floor(r() * 4) * 1.5); parts.push({ x: x + w / 2, w, n: 3 + Math.floor(r() * 3), gable: r() < 0.45, k: Math.floor(r() * 40) }); x += w; }
  const build = (fine: boolean): void => {
    const glass = new Windows(b);
    for (const h of parts) {
      const H = eave(h.n), wall = b.tex('white_plaster_02', { tint: PAINT[h.k % PAINT.length]! }), beam = b.timber(BEAM[h.k % BEAM.length]!), tiles = roofOf(b, h.k), cols = Math.max(2, Math.round((h.w - 0.8) / 1.9));
      b.at([h.x, 0, 0], () => {
        b.quad(wall, [-h.w / 2, 0, 0], [h.w / 2, 0, 0], [h.w / 2, H, 0], [-h.w / 2, H, 0]); b.box(back, [h.w, H, D], [0, H / 2, -D / 2], { skip: 'Zy' });
        for (let f = 0; f < h.n; f++) for (let i = 0; i < cols; i++) glass.add(0.95, f ? 1.3 : 1.8, [-h.w / 2 + 0.4 + ((h.w - 0.8) * (i + 0.5)) / cols, f ? GF + (f - 1) * FH + 1.4 : 1.6, 0.02], 0, { panes: [2, 3], lit: r() < 0.35, glow: 0.5, tint: '#ffd6a0', frame: '#efe9dc', curtain: 0.4 });
        if (fine && h.k % 4 !== 3) for (let f = 1; f < h.n; f++) { const y = GF + (f - 1) * FH; b.box(beam, [h.w, 0.2, 0.1], [0, y + 0.1, 0.05], { skip: 'z' }); for (let i = 0; i <= cols; i++) b.box(beam, [0.18, FH, 0.1], [-h.w / 2 + 0.1 + ((h.w - 0.2) * i) / cols, y + FH / 2, 0.05], { skip: 'zyY' }); }
        b.at([0, H, 0], () => { if (h.gable) { const R = roofX(b, tiles, snow, h.w, 0, -D, 0.35, 0.3, 0.8, fine); b.extrude(wall, [[-h.w / 2, 0], [h.w / 2, 0], [0, R]], 0.1, [0, 0, -0.05], { caps: 2 }); b.extrude(back, [[-h.w / 2, 0], [h.w / 2, 0], [0, R]], 0.1, [0, 0, -D + 0.05], { caps: 1 }); } else { b.at([0, 0, -D / 2], () => roofX(b, tiles, snow, D, 0, h.w / 2, -h.w / 2, 0.3, 0.8, fine), [0, 90, 0]); } });
      });
      b.cbox('concrete', [h.w, H + (h.gable ? h.w * 0.6 : D * 0.6), D], [h.x, (H + (h.gable ? h.w * 0.6 : D * 0.6)) / 2, -D / 2]);
    }
    glass.flush();
  };
  b.lod(0, 90, () => build(true)); b.ghost(() => b.lod(90, 1e9, () => build(false)));
}

export const HOUSE_PREFABS = [
  def('sx_house', ['Alsatian house', 'Alsas evi'], 'urban', [
    pNum('width', ['Width', 'Genişlik'], 8, 4, 18, 0.5), pNum('depth', ['Depth', 'Derinlik'], 12, 6, 18, 0.5), pNum('floors', ['Storeys', 'Kat'], 4, 2, 6), pNum('paint', ['Colour', 'Renk'], 1, 1, 10),
    pSel('roof', ['Roof', 'Çatı'], 'gable', { gable: ['Gable to the street', 'Alnı sokağa'], eaves: ['Eaves to the street', 'Saçağı sokağa'] }), pSel('style', ['Style', 'Tarz'], 'timber', { timber: ['Timber frame', 'Ahşap iskelet'], stone: ['Stone', 'Taş'], kammerzell: ['Carved timber', 'Oymalı ahşap'] }),
    pBool('shop', ['Shop', 'Dükkân'], true), pBool('stone', ['Stone ground floor', 'Taş zemin kat'], true), pBool('loft', ['Open loft', 'Açık çatı katı'], false), pBool('water', ['On the water', 'Su kenarında'], false), pBool('xmas', ['Christmas', 'Noel süsü'], true),
    pNum('snow', ['Snow', 'Kar'], 0.8, 0, 1, 0.05), pLit(0.4), pSeed(),
  ], house, ['old town', 'strasbourg']),
  def('sx_row', ['Row of Alsatian houses', 'Alsas evi sırası'], 'urban', [pNum('length', ['Length', 'Uzunluk'], 24, 6, 40, 0.5), pNum('depth', ['Depth', 'Derinlik'], 12, 6, 16, 0.5), pSeed()], row, ['old town', 'strasbourg']),
];
