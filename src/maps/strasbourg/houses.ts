// Houses of the old town, in the families that stand side by side on the Grande Île:
// - timber: a ground floor of stone or plaster, jettied timber-framed storeys with crosses, lozenges or braces in the panels
// - studs: the tanners' houses of Petite France, narrow and high, close studs, bands of small windows, open drying lofts
// - plaster: the townhouses of the 18th century, smooth render, sandstone surrounds, louvred shutters, mansards of slate
// - oriel: a timber house with a bay window over two storeys
// - stepped: a Renaissance house of sandstone with a stepped gable and mullioned windows
// - stone and kammerzell: the museum and the Maison Kammerzell
// Roofs of flat brown tiles (gable, eaves or half-hipped) with dormers and a dusting of snow. Front at z = 0 looking along +Z, the house reaches to
// z = -depth. `water` sinks a stone foot into the canal. December: garlands, baubles, wreaths, stars in the windows, wares before the shops.
import type { PrefabDef, PrefabParams } from '../../core/types';
import { flag, num, str, type Build, type P2, type P3, type Surf } from '../../world/prefabs/urban/lib/build';
import { def, pBool, pLit, pNum, pSeed, pSel } from '../../world/prefabs/urban/lib/def';
import { Windows, type WindowOpts } from '../../world/prefabs/urban/lib/glass';
import { castLods } from './pieces';
import { G, seeded } from './plan';

const RAD = Math.PI / 180, TAU = Math.PI * 2;
export const GF = 3.6, FH = 2.75, JET = 0.22;
export const eave = (floors: number, fh = FH): number => GF + (floors - 1) * fh;
/** Ochre, rose, ox-blood, sage, pale blue, cream, salmon, white, mustard, lilac, grey stone, taupe: none of them loud. */
const PAINT = ['#cfa66c', '#d2a59c', '#985349', '#a8b293', '#a8b5bf', '#e2d7c0', '#d6a98c', '#e8e3d9', '#d4bd78', '#b2a6b1', '#c7beae', '#b8a58f'];
const BEAM = ['#4a3324', '#64302a', '#55524e', '#3b3f36', '#2c241e', '#6a5038'];
const SHUT = ['#2f4a3a', '#6a2a22', '#33465e', '#4f5b3e', '#7c837f', '#cfc8b8', '#5a3a2a', '#3d4f45'];
const FRAMES = ['#efe9dc', '#e6dfcf', '#f4f2ee', '#5a3a2a', '#3d4a3f', '#8a8f8c'];
const TILES = ['#d39c88', '#c39484', '#dcaa92', '#b58a7e', '#a38070', '#8d776c'];
const SHOPC = ['#23352b', '#5a1f1c', '#1f2b3a', '#2b2622', '#d6ccb4', '#4a3a2a', '#6b5a3a', '#34484a'];
const SIGNS = ['BOULANGERIE', 'LIBRAIRIE', 'WINSTUB', 'FROMAGES', 'BRETZELS', 'CHOCOLAT', 'ÉPICERIE', 'PÂTISSERIE', 'HORLOGER', 'CAFÉ', 'TISSUS', 'VINS D’ALSACE', 'BIJOUTERIE', 'JOUETS', 'PHARMACIE', 'FLEURS', 'CHAPELIER', 'SALON DE THÉ', 'POTERIE', 'BOUCHERIE'];
/** What hangs from the iron brackets: a pretzel, a key, a glass, a boot, a book, a cup. */
const EMBLEMS = 6;

type Style = 'timber' | 'studs' | 'plaster' | 'oriel' | 'stepped' | 'stone' | 'kammerzell';
type Roof = 'gable' | 'eaves' | 'hip' | 'mansard';
interface Hole { x: number; y: number; w: number; h: number }

const roofOf = (b: Build, k: number): Surf => b.tuv('clay_roof_tiles_02', { tint: TILES[k % TILES.length] });
const slateOf = (b: Build): Surf => b.tuv('roof_slates_02', { tint: '#a3a3aa' });
const snowOf = (b: Build): Surf => b.tex('snow_02', { tint: '#f2f5ff', scale: 1.5 });
const sandOf = (b: Build, tint = '#e6cfc4'): Surf => b.tex('red_sandstone_wall', { tint, scale: 1.4 });

/** Painted shutters: louvres for the townhouses, planks with a Z and the cut-out heart for the timber houses. */
function shutterArt(b: Build, color: string, louvre: boolean): Surf {
  return b.art(`sx-shut-${louvre ? 'l' : 'p'}${color}`, 64, 128, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    if (louvre) { for (let y = 9; y < h - 8; y += 6) { g.fillStyle = 'rgba(0,0,0,0.32)'; g.fillRect(6, y, w - 12, 2); g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(6, y + 2, w - 12, 1); } g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(6, h * 0.48, w - 12, 4); }
    else {
      for (let x = 15; x < w; x += 16) { g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x, 0, 2, h); }
      g.strokeStyle = 'rgba(0,0,0,0.33)'; g.lineWidth = 7; g.beginPath(); g.moveTo(4, h * 0.16); g.lineTo(w - 4, h * 0.16); g.lineTo(4, h * 0.84); g.lineTo(w - 4, h * 0.84); g.stroke();
      g.fillStyle = '#16110d'; g.beginPath(); const cx = w / 2, cy = h * 0.36, s = 7; g.moveTo(cx, cy + s * 1.3); g.bezierCurveTo(cx - s * 2, cy - s * 0.2, cx - s * 0.8, cy - s * 1.6, cx, cy - s * 0.5); g.bezierCurveTo(cx + s * 0.8, cy - s * 1.6, cx + s * 2, cy - s * 0.2, cx, cy + s * 1.3); g.fill();
    }
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
    // paint worn at the edges and flaking low down
    for (let i = 0; i < 90; i++) { const x = (Math.sin(i * 91.3) * 0.5 + 0.5) * w, y = (Math.sin(i * 37.7 + 3) * 0.5 + 0.5) ** 0.6 * h; g.fillStyle = `rgba(${i % 3 ? '255,250,240' : '20,16,12'},${0.05 + 0.08 * ((i * 7) % 5) / 5})`; g.fillRect(x, y, 2 + (i % 4), 1 + (i % 3)); }
  }, 'print');
}
/** Sign over a shop: painted letters on the fascia. */
function signArt(b: Build, k: number, bg: string): Surf {
  const light = bg === '#d6ccb4';
  return b.art(`sx-sign${k}-${bg}`, 512, 80, (g, x, y) => { g.fillStyle = bg; g.fillRect(0, 0, x, y); g.fillStyle = light ? '#5a2418' : '#e9cf98'; g.font = `600 ${Math.round(y * 0.56)}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(SIGNS[k % SIGNS.length]!, x / 2, y / 2 + 2, x * 0.9); g.strokeStyle = light ? 'rgba(90,36,24,0.6)' : 'rgba(233,207,152,0.55)'; g.lineWidth = 3; g.strokeRect(6, 6, x - 12, y - 12); }, 'print');
}
/** Emblem of a hanging sign, gilt on a dark plate. */
function emblemArt(b: Build, k: number): Surf {
  return b.art(`sx-emblem${k}`, 128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#1c1a18'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.46, 0, TAU); g.fill(); g.strokeStyle = '#b8913e'; g.lineWidth = 5; g.stroke();
    g.strokeStyle = '#d9b25a'; g.fillStyle = '#d9b25a'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath();
    const c = w / 2;
    if (k === 0) { g.arc(c - 16, c + 4, 20, 0, TAU); g.moveTo(c + 36, c + 4); g.arc(c + 16, c + 4, 20, 0, TAU); g.moveTo(c - 30, c + 22); g.lineTo(c + 30, c + 22); }
    else if (k === 1) { g.arc(c - 22, c, 14, 0, TAU); g.moveTo(c - 8, c); g.lineTo(c + 34, c); g.lineTo(c + 34, c + 14); g.moveTo(c + 22, c); g.lineTo(c + 22, c + 12); }
    else if (k === 2) { g.moveTo(c - 18, c - 26); g.lineTo(c + 18, c - 26); g.quadraticCurveTo(c + 14, c + 2, c, c + 4); g.quadraticCurveTo(c - 14, c + 2, c - 18, c - 26); g.moveTo(c, c + 4); g.lineTo(c, c + 26); g.moveTo(c - 14, c + 28); g.lineTo(c + 14, c + 28); }
    else if (k === 3) { g.moveTo(c - 10, c - 30); g.lineTo(c - 10, c + 14); g.lineTo(c + 28, c + 14); g.lineTo(c + 28, c + 2); g.lineTo(c + 6, c - 4); g.lineTo(c + 6, c - 30); }
    else if (k === 4) { g.moveTo(c - 30, c - 20); g.lineTo(c, c - 12); g.lineTo(c + 30, c - 20); g.lineTo(c + 30, c + 22); g.lineTo(c, c + 30); g.lineTo(c - 30, c + 22); g.closePath(); g.moveTo(c, c - 12); g.lineTo(c, c + 30); }
    else { g.moveTo(c - 26, c - 14); g.lineTo(c + 18, c - 14); g.lineTo(c + 14, c + 22); g.lineTo(c - 22, c + 22); g.closePath(); g.moveTo(c + 18, c - 6); g.arc(c + 22, c + 2, 9, -Math.PI / 2, Math.PI / 2); }
    g.stroke();
  }, 'print');
}

/** Quads of a wall from x0 to x1 and y0 to y1 at z = 0 with rectangular holes. */
function holed(b: Build, s: Surf, x0: number, x1: number, y0: number, y1: number, holes: Hole[], tone = 1, solid = false): void {
  // From the middle distance on the wall is one face and the glass lies on it: a reveal of 8 cm is less than a pixel there
  if (solid) { b.quad(s, [x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0], { tone }); return; }
  const xs = [...new Set([x0, x1, ...holes.flatMap((h) => [h.x - h.w / 2, h.x + h.w / 2])])].filter((v) => v >= x0 && v <= x1).sort((a, c) => a - c);
  const ys = [...new Set([y0, y1, ...holes.flatMap((h) => [h.y, h.y + h.h])])].filter((v) => v >= y0 && v <= y1).sort((a, c) => a - c);
  for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i + 1 < xs.length; i++) {
    const mx = (xs[i]! + xs[i + 1]!) / 2, my = (ys[j]! + ys[j + 1]!) / 2;
    if (holes.some((h) => Math.abs(mx - h.x) < h.w / 2 && my > h.y && my < h.y + h.h)) continue;
    b.quad(s, [xs[i]!, ys[j]!, 0], [xs[i + 1]!, ys[j]!, 0], [xs[i + 1]!, ys[j + 1]!, 0], [xs[i]!, ys[j + 1]!, 0], { tone });
  }
}

/** A planar convex polygon of a roof slope with UVs in metres: u along the eave, v down the slope. */
function slope(b: Build, s: Surf, pts: P3[], n: P3, along: 'x' | 'z', ridge: number, sinA: number): void {
  if (b.dry) return;
  const P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [];
  for (const p of pts) { P.push(...p); N.push(...n); U.push(along === 'z' ? p[2] : p[0], (ridge - p[1]) / sinA); }
  for (let i = 1; i + 1 < pts.length; i++) I.push(0, i, i + 1);
  // The winding must look along the normal
  const a = pts[0]!, c = pts[1]!, d = pts[2]!, cx = (c[1] - a[1]) * (d[2] - a[2]) - (c[2] - a[2]) * (d[1] - a[1]), cy = (c[2] - a[2]) * (d[0] - a[0]) - (c[0] - a[0]) * (d[2] - a[2]), cz = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]);
  if (cx * n[0] + cy * n[1] + cz * n[2] < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]!; I[i + 1] = I[i + 2]!; I[i + 2] = t; }
  b.mesh(s, P, N, I, U);
}

interface RoofO { pitch: number; /** Share of the rise cut off by a half hip at z1 and at z0. */ hip1?: number; hip0?: number; /** Length of the strips of the snow edge: true 1 m, a number in metres, else 3.5 m. */ courses?: boolean | number }
/** Pitched roof over x in -w/2..w/2 with the ridge along z from z0 to z1, snow on both slopes. Returns the ridge height. */
function roofX(b: Build, tiles: Surf, snow: Surf | null, w: number, y: number, z0: number, z1: number, over: number, snowy: number, o: RoofO): number {
  const P = o.pitch, rise = (w / 2) * P, X = w / 2 + over, Y = y - over * P, R = y + rise, sinA = P / Math.hypot(1, P);
  const h1 = (o.hip1 ?? 0) * rise, h0 = (o.hip0 ?? 0) * rise, c1 = h1 / P, c0 = h0 / P, r1 = z1 - c1, r0 = z0 + c0, nl = Math.hypot(1, P);
  for (const g of [-1, 1]) {
    const pts: P3[] = [[g * X, Y, z0], [g * X, Y, z1]];
    if (h1 > 0) pts.push([g * c1, R - h1, z1]);
    pts.push([0, R, r1], [0, R, r0]);
    if (h0 > 0) pts.push([g * c0, R - h0, z0]);
    slope(b, tiles, pts, [(g * P) / nl, 1 / nl, 0], 'z', R, sinA);
    b.quad(tiles, ...((g > 0 ? [[X, Y, z0], [X, Y, z1], [X, Y - 0.12, z1], [X, Y - 0.12, z0]] : [[-X, Y, z1], [-X, Y, z0], [-X, Y - 0.12, z0], [-X, Y - 0.12, z1]]) as [P3, P3, P3, P3]));
  }
  if (h1 > 0) slope(b, tiles, [[-c1, R - h1, z1], [c1, R - h1, z1], [0, R, r1]], [0, 1 / nl, P / nl], 'x', R, sinA);
  if (h0 > 0) slope(b, tiles, [[c0, R - h0, z0], [-c0, R - h0, z0], [0, R, r0]], [0, 1 / nl, -P / nl], 'x', R, sinA);
  if (snow && snowy > 0) {
    // Snow lies thicker on the side away from the sun and stops above the eaves, where the warmth of the attic melts it: a cap from the ridge down, its lower
    // edge ragged in strips where it has slid or melted, finer close by
    const zs = (t: number, end: 0 | 1): number => { const x = t * X; return end ? z1 - (h1 > 0 ? c1 * Math.max(0, 1 - x / c1) : 0) : z0 + (h0 > 0 ? c0 * Math.max(0, 1 - x / c0) : 0); };
    const cz = (t: number, z: number): number => Math.min(zs(t, 1), Math.max(zs(t, 0), z));
    for (const g of [-1, 1]) {
      const k = g > 0 ? snowy : snowy * 0.6, end = 1 - (0.45 + (1 - k) * 0.4), lift = 0.07;
      // ta: upper edge; tb at za and tc at zb: the lower edge, so that neighbouring strips meet in a ragged line instead of steps
      const strip = (ta: number, tb: number, tc: number, za: number, zb: number, tone: number): void => {
        const y = (t: number): number => R - X * t * P + lift, x = (t: number): number => g * X * t;
        if (cz(ta, zb) - cz(ta, za) < 0.05 && cz(Math.max(tb, tc), zb) - cz(Math.max(tb, tc), za) < 0.05) return;
        const A: P3 = [x(ta), y(ta), cz(ta, za)], B: P3 = [x(ta), y(ta), cz(ta, zb)], C: P3 = [x(tc), y(tc), cz(tc, zb)], D: P3 = [x(tb), y(tb), cz(tb, za)];
        b.quad(snow, ...((g > 0 ? [A, B, C, D] : [B, A, D, C]) as [P3, P3, P3, P3]), { tones: [tone, tone, tone * 0.94, tone * 0.94] });
      };
      const top = end * 0.6, len = z1 - z0, m = Math.max(2, Math.round(len / (typeof o.courses === 'number' ? o.courses : o.courses ? 1.0 : 3.5)));
      // the edge wanders smoothly over a few metres, with a little roughness of its own
      const rnd = (i: number): number => { const hh = Math.sin(i * 12.9898 + w * 78.233 + z0 * 3.1 + g * 1.7) * 43758.5453; return hh - Math.floor(hh); };
      const edge = Array.from({ length: m + 1 }, (_, i) => { const zz = (len * i) / m / 2.6, j = Math.floor(zz), f = zz - j, s = f * f * (3 - 2 * f), v = rnd(j) * (1 - s) + rnd(j + 1) * s; return Math.min(1, end * (0.8 + 0.34 * v + 0.07 * rnd(i + 101))); });
      strip(0, top, top, z0, z1, 1);
      b.shadow(false, () => { for (let i = 0; i < m; i++) strip(top - 0.005, edge[i]!, edge[i + 1]!, z0 + (len * i) / m, z0 + (len * (i + 1)) / m, 0.96 + 0.04 * ((i * 7) % 3) / 2); });
    }
    if (h1 > 0) b.quad(snow, [-c1 * 0.7, R - h1 * 0.7 + 0.07, z1 - c1 * 0.3], [c1 * 0.7, R - h1 * 0.7 + 0.07, z1 - c1 * 0.3], [0, R + 0.07, r1], [0, R + 0.07, r1]);
  }
  return R;
}

/** Mansard across x in -w/2..w/2, ridge along z: a steep lower slope of slate with its dormers and a flat upper one. Returns heights of the break and the ridge. */
const mansardDims = (w: number): { brk: number; inset: number; R: number } => { const hm = Math.min(2.7, w * 0.24), xb = w / 2 - hm / Math.tan(74 * RAD); return { brk: hm, inset: w / 2 - xb, R: hm + xb * Math.tan(24 * RAD) }; };
function mansardX(b: Build, slate: Surf, snow: Surf | null, w: number, z0: number, z1: number, over: number, snowy: number): { brk: number; inset: number; R: number } {
  const Pl = Math.tan(74 * RAD), Pu = Math.tan(24 * RAD), hm = Math.min(2.7, w * 0.24), X = w / 2 + over, Y = -over * Pl, xb = w / 2 - hm / Pl, R = hm + xb * Pu;
  for (const g of [-1, 1]) {
    const nl = Math.hypot(1, Pl), nu = Math.hypot(1, Pu);
    slope(b, slate, [[g * X, Y, z0], [g * X, Y, z1], [g * xb, hm, z1], [g * xb, hm, z0]], [(g * Pl) / nl, 1 / nl, 0], 'z', hm, Pl / nl);
    slope(b, slate, [[g * xb, hm, z0], [g * xb, hm, z1], [0, R, z1], [0, R, z0]], [(g * Pu) / nu, 1 / nu, 0], 'z', R, Pu / nu);
    if (snow && snowy > 0) b.quad(snow, ...((g > 0 ? [[0, R + 0.06, z0], [0, R + 0.06, z1], [xb * 0.97, hm + 0.06, z1], [xb * 0.97, hm + 0.06, z0]] : [[0, R + 0.06, z1], [0, R + 0.06, z0], [-xb * 0.97, hm + 0.06, z0], [-xb * 0.97, hm + 0.06, z1]]) as [P3, P3, P3, P3]), { tones: [1, 1, 0.95, 0.95] });
    // copper ridge of the break
    b.box(b.pal('#5d6b66', 0.5, 0.4), [0.12, 0.1, z1 - z0], [g * xb, hm + 0.03, (z0 + z1) / 2]);
  }
  return { brk: hm, inset: w / 2 - xb, R };
}

// ───────── timber

/** Timber of a gable in the plane x = 0 seen from +x: rafters along both slopes, a king post, studs and collar beams. Half width hw, height h, middle at z. */
function gableTimber(b: Build, beam: Surf, x: number, z: number, hw: number, h: number, g: number, fine: boolean, fh: number): void {
  const t = 0.16, len = Math.hypot(hw, h), a = (Math.atan2(h, hw) * 180) / Math.PI, o: { skip: string } = { skip: g > 0 ? 'x' : 'X' };
  b.box(beam, [0.1, t, len], [x, h / 2, z - hw / 2], { rot: [-a, 0, 0], ...o }); b.box(beam, [0.1, t, len], [x, h / 2, z + hw / 2], { rot: [a, 0, 0], ...o });
  b.box(beam, [0.1, h, t], [x, h / 2, z], o);
  if (!fine) { for (const y of [fh * 0.95, fh * 1.9]) if (y < h - 0.8) b.box(beam, [0.1, t, 2 * hw * (1 - y / h)], [x, y, z], o); return; }
  const k = Math.max(2, Math.round(hw / 1.5)); for (let i = 1; i < k; i++) for (const s of [-1, 1]) { const u = (i / k) * hw, top = h * (1 - u / hw); b.box(beam, [0.1, top, t * 0.85], [x, top / 2, z + s * u], o); }
  for (const y of [fh * 0.95, fh * 1.9, fh * 2.85]) if (y < h - 0.8) b.box(beam, [0.1, t, 2 * hw * (1 - y / h)], [x, y, z], o);
  for (const [y, m] of [[0.75, 2], [0.75 + fh * 0.95, 1]] as const) if (y + 1.4 < h * 0.8) for (let i = 0; i < m; i++) { const u = m === 1 ? 0.75 : (i ? 1 : -1) * hw * 0.32; b.box(b.pal('#2a2622', 0.3, 0.1), [0.04, 0.9, 0.6], [x + 0.05 * Math.sign(x), y + 0.45, z + u], {}); b.box(b.pal('#e9e1d2', 0.6), [0.06, 0.08, 0.8], [x + 0.06 * Math.sign(x), y - 0.02, z + u], {}); }
  for (const s of [-1, 1]) { const L2 = Math.hypot(hw / 2, Math.min(fh * 0.95, h / 2)), a2 = (Math.atan2(Math.min(fh * 0.95, h / 2), hw / 2) * 180) / Math.PI; b.box(beam, [0.1, t * 0.8, L2], [x, Math.min(fh * 0.95, h / 2) / 2, z + s * hw * 0.75], { rot: [s * a2, 0, 0], ...o }); }
}
/** Diagonal piece of timber in the wall plane from (x0, y0) to (x1, y1). */
function strut(b: Build, beam: Surf, x0: number, y0: number, x1: number, y1: number, t: number, d: number, skip = 'z'): void {
  const L = Math.hypot(x1 - x0, y1 - y0), a = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
  b.box(beam, [L, t, d * 2], [(x0 + x1) / 2, (y0 + y1) / 2, d], { rot: [0, 0, a], skip });
}
/**
 * Wall of one timber-framed storey, x in -w/2..w/2, at z = 0. Patterns: 1 St Andrew's crosses under the windows, 2 lozenges, 3 braces that make the figure
 * of a man between the windows, 4 close studs, 5 plain posts and rails.
 */
function frameWall(b: Build, plaster: Surf, beam: Surf, w: number, y0: number, h: number, holes: Hole[], fine: boolean, pattern: number, sill: number): void {
  const t = 0.2, d = 0.07;
  holed(b, plaster, -w / 2, w / 2, y0, y0 + h, holes, 1, !fine);
  // From the middle distance on a timber is its front face only and throws no shadow: it stands 14 cm proud of the wall. The pattern stays, it is what
  // makes the house Alsatian from across the square.
  const flat = fine ? null : 'xXyYz';
  if (fine) timbers(); else b.shadow(false, timbers);
  function timbers(): void {
    // Sill beam, head plate, corner posts, posts beside every window
    b.box(beam, [w + 0.06, t, d * 2], [0, y0 + t / 2, d], { skip: flat ?? 'z' }); b.box(beam, [w + 0.06, t * 0.9, d * 2], [0, y0 + h - t * 0.45, d], { skip: flat ?? 'z' });
    for (const x of [-w / 2 + t / 2, w / 2 - t / 2]) b.box(beam, [t, h, d * 2], [x, y0 + h / 2, d], { skip: flat ?? 'z' });
    const posts = [...new Set(holes.flatMap((q) => [q.x - q.w / 2 - t * 0.4, q.x + q.w / 2 + t * 0.4]).map((v) => Math.round(v * 50) / 50))];
    for (const x of posts) b.box(beam, [t * 0.8, h - t * 1.6, d * 1.6], [x, y0 + h / 2, d * 0.8], { skip: flat ?? 'zyY' });
    // the rail under the windows runs through
    if (pattern !== 1 && pattern !== 2) b.box(beam, [w, t * 0.7, d * 1.6], [0, y0 + sill - t * 0.35, d * 0.8], { skip: flat ?? 'z' });
    for (const q of holes) { b.box(beam, [q.w + t * 1.6, t * 0.7, d * 1.6], [q.x, q.y - t * 0.35, d * 0.8], { skip: flat ?? 'z' }); b.box(beam, [q.w + t * 1.6, t * 0.6, d * 1.6], [q.x, q.y + q.h + t * 0.3, d * 0.8], { skip: flat ?? 'z' }); }
    // Spans of wall between the windows and beside the outer posts
    const edges = [-w / 2 + t, ...[...holes].sort((a, c) => a.x - c.x).flatMap((q) => [q.x - q.w / 2 - t * 0.8, q.x + q.w / 2 + t * 0.8]), w / 2 - t], spans: [number, number][] = [];
    for (let i = 0; i + 1 < edges.length; i += 2) if (edges[i + 1]! - edges[i]! > 0.35) spans.push([edges[i]!, edges[i + 1]!]);
    if (pattern === 1 || pattern === 2) for (const q of holes) {
      // Under the window a St Andrew's cross or a lozenge, the signs of the Alsatian carpenter
      const py = y0 + t, ph = sill - t * 1.35, pw = q.w;
      if (ph < 0.3) continue;
      if (pattern === 1) { strut(b, beam, q.x - pw / 2, py, q.x + pw / 2, py + ph, t * 0.55, d * 0.7, flat ?? 'z'); strut(b, beam, q.x - pw / 2, py + ph, q.x + pw / 2, py, t * 0.55, d * 0.7, flat ?? 'z'); }
      else { strut(b, beam, q.x - pw / 2, py + ph / 2, q.x, py, t * 0.5, d * 0.7, flat ?? 'z'); strut(b, beam, q.x, py, q.x + pw / 2, py + ph / 2, t * 0.5, d * 0.7, flat ?? 'z'); strut(b, beam, q.x + pw / 2, py + ph / 2, q.x, py + ph, t * 0.5, d * 0.7, flat ?? 'z'); strut(b, beam, q.x, py + ph, q.x - pw / 2, py + ph / 2, t * 0.5, d * 0.7, flat ?? 'z'); }
    }
    for (const [a, c] of spans) {
      const m = (a + c) / 2, sw = c - a;
      if (pattern === 4) { const k = Math.max(1, Math.round(sw / 0.55)); for (let i = 1; i < k; i++) b.box(beam, [t * 0.6, h - t * 1.6, d * 1.4], [a + (sw * i) / k, y0 + h / 2, d * 0.7], { skip: flat ?? 'zyY' }); continue; }
      if (pattern === 3 && sw > 0.6) {
        // the man: a post in the middle with braces to both sides, the head and the feet
        b.box(beam, [t * 0.7, h - t * 1.6, d * 1.4], [m, y0 + h / 2, d * 0.7], { skip: flat ?? 'zyY' });
        for (const s of [-1, 1]) { strut(b, beam, m + s * sw * 0.45, y0 + t, m, y0 + h * 0.55, t * 0.6, d * 0.7, flat ?? 'z'); strut(b, beam, m, y0 + h * 0.62, m + s * sw * 0.42, y0 + h - t, t * 0.55, d * 0.7, flat ?? 'z'); }
        continue;
      }
      if ((pattern === 1 || pattern === 2) && sw > 0.8 && (a < -w / 2 + t * 2 || c > w / 2 - t * 2)) { const g = a < -w / 2 + t * 2 ? 1 : -1, x = g > 0 ? a : c; strut(b, beam, x, y0 + t, x + g * Math.min(0.9, sw * 0.8), y0 + h * 0.7, t * 0.7, d * 0.7, flat ?? 'z'); }
      if (pattern === 5 && sw > 1.2) b.box(beam, [t * 0.7, h - t * 1.6, d * 1.4], [m, y0 + h / 2, d * 0.7], { skip: flat ?? 'zyY' });
    }
  }
}

// ───────── Christmas

/** Brick chimney standing on the roof at x, z: from below the roof surface y to above the ridge, with a cap. */
function chimney(b: Build, x: number, y: number, ridge: number, z: number, s = 0.6, lite = false): void {
  const y0 = y - 0.3, y1 = Math.max(y0 + 1.1, ridge + 0.55);
  b.box(b.tex('red_brick', { tint: '#c8a090' }), [s, y1 - y0, s], [x, (y0 + y1) / 2, z], { skip: 'y' }); if (!lite) { b.box(b.pal('#5a524c', 0.8), [s + 0.12, 0.08, s + 0.12], [x, y1 + 0.04, z]); b.box(b.pal('#1a1714', 0.9), [s - 0.16, 0.02, s - 0.16], [x, y1 + 0.09, z]); }
}
function bulbOf(b: Build, k = 9): Surf { return b.pal('#ffe0b0', 0.4, 0, { color: '#ffb35a', k }); }
/** Wreath of fir with a red bow, hung on a door. */
function wreath(b: Build, x: number, y: number, z: number, r = 0.27): void {
  b.tube(b.pal('#1f3320', 0.9), Array.from({ length: 11 }, (_, i): P3 => [x + Math.cos((i / 10) * TAU) * r, y + Math.sin((i / 10) * TAU) * r, z]), 0.075, { seg: 4, closed: true });
  const red = b.pal('#a01818', 0.45); b.box(red, [0.16, 0.12, 0.06], [x, y - r, z + 0.05]); for (const s of [-1, 1]) b.box(red, [0.05, 0.22, 0.03], [x + s * 0.05, y - r - 0.13, z + 0.05], { rot: [0, 0, s * 12] });
  for (let i = 0; i < 4; i++) b.sphere(i % 2 ? red : b.pal('#c9a13a', 0.3, 0.8), 0.035, [x + Math.cos(i * 1.7 + 0.4) * r, y + Math.sin(i * 1.7 + 0.4) * r, z + 0.06], { seg: 4 });
}
/** A star of light hung in a window. */
function windowStar(b: Build, x: number, y: number, z: number, s: number): void {
  const pts: P2[] = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU, r = i % 2 ? s * 0.42 : s; return [x + Math.sin(a) * r, y + Math.cos(a) * r]; });
  b.extrude(b.pal('#ffe6b8', 0.4, 0, { color: '#ffc477', k: 7 }), pts, 0.03, [0, 0, z], { caps: 2 });
}

// ───────── the house

interface Habit { lit: boolean; curtain: number; blind: number; glow: number; seed: number; closed: boolean; deco: number }

function house(b: Build, p: PrefabParams): void {
  const W = num(p, 'width', 8), D = num(p, 'depth', 12), n = num(p, 'floors', 4), seed = num(p, 'seed', 1), lit = num(p, 'lit', 0.4), snowy = num(p, 'snow', 0.8);
  const water = flag(p, 'water', false), loft = flag(p, 'loft', false), shop = flag(p, 'shop', true), xmas = flag(p, 'xmas', true), display = flag(p, 'display', false);
  const style = str(p, 'style', 'timber') as Style, kammer = style === 'kammerzell', masonry = style === 'stone', plasterF = style === 'plaster', studs = style === 'studs', oriel = style === 'oriel', stepped = style === 'stepped';
  const timbered = !masonry && !plasterF && !stepped;
  const open = str(p, 'open', 'none');
  let roof = str(p, 'roof', 'gable') as Roof; if (roof === 'mansard' && !plasterF) roof = 'eaves'; if (stepped) roof = 'gable';
  // Choices of the builder that the parameters leave open; never from b.rng, so that the list of assets does not depend on chance
  const q = seeded(seed * 977 + Math.round(W * 10) * 31 + n * 7 + Math.round(D));
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(q() * a.length)]!;
  const r = b.rng, paintK = (num(p, 'paint', 1) - 1) % PAINT.length, paint = PAINT[paintK]!;
  const fh = plasterF ? 3.05 : studs ? 2.55 : stepped ? 2.95 : kammer ? FH : FH - 0.1 + q() * 0.2, H = GF + (n - 1) * fh;
  const pitchP = num(p, 'pitch', 0), pitch = Math.tan((pitchP > 0 ? pitchP : plasterF ? 50 : studs ? 60 : stepped ? 52 : 52 + q() * 9) * RAD);
  const jetP = num(p, 'jetty', -1), jetBase = jetP >= 0 ? jetP : kammer ? 0.35 : studs ? 0.12 : timbered ? pick([0, 0.16, 0.22, 0.3]) : 0, jetAll = kammer || q() < 0.6;
  const zs: number[] = [0]; for (let f = 1; f < n; f++) zs.push(zs[f - 1]! + (f === 1 || jetAll ? jetBase : 0));
  const zf = (f: number): number => zs[Math.min(Math.max(f, 0), n - 1)]!, top = n - 1, zt = zf(top);
  const beamC = kammer ? '#3a2618' : BEAM[(seed + paintK) % BEAM.length]!, beam = b.timber(beamC), tilesK = Math.floor(q() * TILES.length);
  const plaster = b.tex('white_plaster_02', { tint: masonry ? '#e7d6c6' : paint }), sand = sandOf(b), sand2 = sandOf(b, '#d8b8ac');
  const stoneGF = flag(p, 'stone', seed % 3 !== 0) || kammer || stepped || masonry;
  const low = stoneGF ? (plasterF ? sandOf(b, '#e9d9cc') : sand) : plaster, tiles = roof === 'mansard' ? slateOf(b) : roofOf(b, tilesK), snow = snowOf(b);
  const facade = stepped ? sandOf(b, ['#e8cbbf', '#dcc3b2', '#e4d2c0'][seed % 3]!) : masonry ? b.tex('white_plaster_02', { tint: '#e7d6c6' }) : plaster;
  const side = b.tex('white_plaster_02', { tint: ['#e2d5c2', '#d8c6b4', '#e6d2b4', '#d0c8bc'][seed % 4]! });
  const back = b.tex('white_plaster_02', { tint: ['#ddd2c0', '#d3c7b6', '#e0d4bf'][seed % 3]! });
  b.wear = (x, y) => { const m = 0.5 + 0.5 * Math.sin(x * 1.9 + y * 0.7 + seed) * Math.sin(x * 0.6 - y * 0.4 + seed * 3); return [Math.min(1, 0.55 * Math.exp(-Math.max(0, y) / 0.8) + 0.3 * m + (y > H - 1.2 ? 0.2 : 0)), 0.12 * m]; };

  // Windows: size, rhythm and frames by family; paired or banded windows in the timber houses
  const ww = kammer ? 0.95 : plasterF ? 1.1 : stepped ? 1.35 : studs ? 0.78 : 0.88 + q() * 0.22, wh = kammer ? 1.25 : plasterF ? 1.75 : stepped ? 1.45 : studs ? 1.1 : 1.22 + q() * 0.18;
  const bay = kammer ? 1.25 : plasterF ? 2.05 : stepped ? 2.4 : studs ? 1.5 : 1.75 + q() * 0.45, cols = Math.max(kammer ? 2 : 1, Math.min(9, Math.round((W - 0.8) / bay)));
  const rhythm = timbered && !kammer && cols >= 2 ? pick(['even', 'even', 'pair', 'band'] as const) : 'even';
  const xs: number[] = (() => {
    const pitchX = (W - 0.8) / cols;
    if (rhythm === 'pair' && cols >= 2) { const m = Math.floor(cols / 2), sp = (W - 0.8) / (m + (cols % 2)), out: number[] = []; for (let i = 0; i < m; i++) { const c = -W / 2 + 0.4 + sp * (i + 0.5); out.push(c - ww / 2 - 0.14, c + ww / 2 + 0.14); } if (cols % 2) out.push(-W / 2 + 0.4 + sp * (m + 0.5)); return out.filter((x) => Math.abs(x) < W / 2 - ww / 2 - 0.3); }
    if (rhythm === 'band') { const k = Math.min(cols + 1, Math.floor((W - 1.2) / (ww + 0.3))), off = (q() - 0.5) * Math.max(0, W - 1.2 - k * (ww + 0.3)); return Array.from({ length: k }, (_, i) => off + (i - (k - 1) / 2) * (ww + 0.3)); }
    return Array.from({ length: cols }, (_, i) => -W / 2 + 0.4 + pitchX * (i + 0.5));
  })().filter((x, _i, a) => a.length > 0 && Math.abs(x) <= W / 2);
  if (!xs.length) xs.push(0);
  const sill = kammer ? 1.0 : plasterF ? 0.85 : studs ? 0.8 : 0.72 + q() * 0.12;
  const frameC = plasterF || stepped ? pick([FRAMES[0]!, FRAMES[1]!, FRAMES[2]!, FRAMES[5]!]) : pick(FRAMES), panes: [number, number] = plasterF ? pick([[2, 4], [2, 3]] as [number, number][]) : stepped ? [2, 2] : pick([[2, 3], [2, 3], [2, 2], [1, 2]] as [number, number][]);
  const shutK = (plasterF ? q() < 0.85 : timbered && !kammer ? q() < (studs ? 0.25 : 0.6) : false) ? 1 + Math.floor(q() * SHUT.length) : 0;
  const shutter = shutK ? shutterArt(b, SHUT[shutK - 1]!, plasterF || q() < 0.25) : null, shutEdge = shutK ? b.pal(SHUT[shutK - 1]!, 0.7) : null;
  // How the people inside live: some houses mostly dark, some with every lamp on; curtains, nets and blinds of their own
  const litK = lit * (0.25 + 1.5 * q()), warm = 0.4 + 0.6 * q(), net = q() < 0.3;
  const habit: Habit[] = Array.from({ length: 64 }, () => { const u = r(); return { lit: r() < litK, curtain: u < 0.55 ? 0 : u < 0.84 ? 0.1 + 0.18 * r() : u < 0.95 ? 0.3 + 0.4 * r() : net ? 0.6 : 0.95, blind: r() < 0.12 ? 0.25 + 0.6 * r() : 0, glow: warm * (0.45 + r() ** 1.5), seed: r(), closed: r() < 0.12, deco: r() }; });
  const signK = Math.floor(q() * SIGNS.length), shopC = pick(SHOPC), gfKind = shop ? (kammer ? 'stone' : plasterF || q() < 0.55 ? 'wood' : stepped || masonry ? 'arch' : 'stone') : plasterF && W >= 9 && q() < 0.45 ? 'gate' : 'plain';
  const decoK = Math.floor(q() * 4), enseigne = shop && q() < 0.5, emblem = Math.floor(q() * EMBLEMS), oc = (q() < 0.5 ? -1 : 1) * Math.max(0, W / 2 - 1.8 - q() * 0.8), chimneys = 1 + (q() < 0.35 ? 1 : 0), dormerRows = q() < 0.25 ? 1 : q() < 0.7 ? 2 : 3, lucarne = timbered && !kammer && W >= 7.5 && q() < 0.4;
  const shopPanes: [number, number] = [pick([2, 3, 1]), pick([1, 2])], shopGlow = 0.45 + 0.35 * q(), dispK = Math.floor(q() * 3), washing = q() < 0.6, hip = roof === 'hip' ? 0.28 + q() * 0.1 : 0, lx = q() - 0.5, roofWin = q() < 0.5, wreathOn = xmas && q() < 0.65;
  const patterns = Array.from({ length: n }, (_, f) => (studs ? 4 : kammer ? 1 : f > 1 && q() < 0.3 ? 1 + Math.floor(q() * 5) : 1 + ((seed + paintK) % 5)));
  const xsE = Array.from({ length: Math.max(1, cols) }, (_, i) => -W / 2 + 0.4 + ((W - 0.8) / Math.max(1, cols)) * (i + 0.5));
  // Splash and soot low on the walls, shade under the jetties and the eaves: the contact shading the light alone does not give
  b.grime = (x, y, _z, _nx, ny) => (y > H + 0.05 ? 1 : (0.74 + 0.26 * Math.min(1, Math.max(0, y) / 0.9)) * (ny < -0.5 ? 0.72 : 1) * (y > H - 0.9 && ny < 0.5 ? 0.9 : 1) * (0.95 + 0.05 * Math.sin(x * 0.9 + seed)));

  const build = (lod: 0 | 1 | 2): void => {
    const fine = lod === 0, mid = lod < 2, glass = new Windows(b); let hk = 0;
    const pane = (x: number, y: number, w: number, h: number, z: number, o: WindowOpts = {}): Habit => { const hb = habit[hk++ % habit.length]!; glass.add(w, h, [x, y + h / 2, z], 0, { panes, frame: frameC, tint: '#c4bcb0', f0: 0.055 + 0.04 * hb.seed, wobble: 1.1, lit: hb.lit, curtain: hb.curtain, blind: hb.blind, glow: hb.glow, seed: hb.seed, ...o }); return hb; };
    /** A window of an upper storey: glass, shutters open or shut, a stone sill, and in December now and then a star or a candle arch behind the glass. */
    const surround3 = (fn: () => void): void => { if (fine) fn(); else b.shadow(false, fn); };
    const win = (x: number, y: number, w: number, h: number, z: number, surround: 'none' | 'stone' | 'mullion'): void => {
      const hb = habit[hk % habit.length]!, shut = shutter && hb.closed && !hb.lit && mid;
      if (!shut) pane(x, y, w, h, fine ? z - (surround === 'none' ? 0.08 : 0.16) : z + 0.012); else hk++;
      if (shutter && mid) {
        if (shut) for (const g of [-1, 1]) b.plane(shutter, w / 2, h, [x + g * (w / 4), y + h / 2, z + 0.03]);
        else for (const g of [-1, 1]) { b.plane(shutter, w * 0.5, h * 0.97, [x + g * (w * 0.78), y + h / 2, z + 0.05]); if (fine) b.box(shutEdge!, [w * 0.5, h * 0.97, 0.03], [x + g * (w * 0.78), y + h / 2, z + 0.03], { skip: 'zZ' }); }
      }
      // From the middle distance on the stone of a window shows its front and the top of the sill only, and throws no shadow
      const face = fine ? 'z' : 'xXyYz', sillO = { skip: fine ? 'z' : 'xXyz' };
      if (surround === 'stone' && mid) surround3(() => { b.box(sand, [w + 0.34, 0.14, 0.16], [x, y - 0.07, z + 0.06], sillO); for (const g of [-1, 1]) b.box(sand, [0.16, h, 0.1], [x + g * (w / 2 + 0.08), y + h / 2, z + 0.04], { skip: face }); b.box(sand, [w + 0.32, 0.2, 0.12], [x, y + h + 0.1, z + 0.05], { skip: face }); if (fine) b.box(sand2, [0.24, 0.3, 0.16], [x, y + h + 0.12, z + 0.07], { skip: 'z' }); });
      else if (surround === 'mullion' && mid) surround3(() => { b.box(sand, [0.14, h, 0.14], [x, y + h / 2, z - 0.05], fine ? {} : { skip: face }); b.box(sand, [w, 0.14, 0.14], [x, y + h * 0.62, z - 0.05], fine ? {} : { skip: face }); b.box(sand, [w + 0.3, 0.16, 0.2], [x, y - 0.08, z + 0.05], sillO); b.box(sand, [w + 0.36, 0.18, 0.14], [x, y + h + 0.09, z + 0.04], fine ? {} : { skip: face }); });
      else if (fine) b.box(b.pal('#d9d2c4', 0.7), [w + 0.12, 0.06, 0.12], [x, y - 0.03, z + 0.04], { skip: 'z' });
      if (xmas && fine && !shut) { if (hb.deco < 0.12) windowStar(b, x, y + h * 0.62, z - 0.1, 0.2); else if (hb.deco < 0.2) { const k = bulbOf(b, 7); for (let i = 0; i < 7; i++) { const a = Math.PI * (i / 6); b.box(k, [0.035, 0.08, 0.035], [x - Math.cos(a) * w * 0.32, y + 0.12 + Math.sin(a) * 0.32, z - 0.12]); } b.tube(b.timber('#6a4a2c'), Array.from({ length: 7 }, (_, i): P3 => [x - Math.cos((Math.PI * i) / 6) * w * 0.32, y + 0.05 + Math.sin((Math.PI * i) / 6) * 0.3, z - 0.12]), 0.02, { seg: 3 }); } else if (hb.deco < 0.27) b.tube(b.pal('#22361f', 0.9), [[x - w / 2, y + 0.06, z + 0.1], [x, y + 0.1, z + 0.12], [x + w / 2, y + 0.06, z + 0.1]], 0.07, { seg: 4 }); }
    };

    // ── ground floor
    b.at([0, 0, 0], () => {
      const xsG = xsE, door = (seed * 3) % xsG.length;
      const holes: (Hole & { k: 'door' | 'shop' | 'win' | 'gate' })[] = gfKind === 'gate' ? [{ x: 0, y: 0, w: 2.8, h: 3.0, k: 'gate' }, ...xs.filter((x) => Math.abs(x) > 2.4).map((x) => ({ x, y: 1.0, w: ww, h: wh, k: 'win' as const }))]
        : xsG.map((x, i) => (i === door % xsG.length ? { x, y: 0, w: 1.15, h: 2.4, k: 'door' as const } : shop ? { x, y: 0.5, w: Math.min(2.3, Math.max(1.1, (W - 0.8) / xsG.length - 0.4)), h: 2.3, k: 'shop' as const } : { x, y: 1.0, w: ww, h: wh, k: 'win' as const }));
      // The shop front: all the openings of a narrow house, or a door and two windows of a wide one
      if (lod === 2) b.quad(low, [-W / 2, 0, 0], [W / 2, 0, 0], [W / 2, GF, 0], [-W / 2, GF, 0]);
      else if (gfKind === 'arch' || gfKind === 'gate') {
        const arch = (h: Hole): P2[] => { const hw = h.w / 2, sp = h.y + h.h - hw * 0.9; return [[h.x - hw, h.y], [h.x + hw, h.y], ...Array.from({ length: 9 }, (_, i): P2 => { const a = (i / 8) * Math.PI; return [h.x + Math.cos(a) * hw, sp + Math.sin(a) * hw * 0.9]; })]; };
        b.extrude(low, [[-W / 2, 0], [W / 2, 0], [W / 2, GF], [-W / 2, GF]], 0.3, [0, 0, -0.15], { holes: holes.map((h) => (h.k === 'win' ? [[h.x - h.w / 2, h.y], [h.x + h.w / 2, h.y], [h.x + h.w / 2, h.y + h.h], [h.x - h.w / 2, h.y + h.h]] : arch(h))), caps: 2 });
        if (fine) for (const h of holes) if (h.k !== 'win') b.tube(sand2, arch(h).slice(2).map(([x, y]): P3 => [x, y, 0.04]), 0.07, { seg: 4 });
      } else holed(b, low, -W / 2, W / 2, 0, GF, holes);
      for (const h of holes) {
        if (fine && gfKind !== 'arch' && gfKind !== 'gate') { for (const g of [-1, 1]) b.box(low, [0.06, h.h, 0.28], [h.x + g * (h.w / 2 - 0.03), h.y + h.h / 2, -0.14], { skip: g > 0 ? 'X' : 'x' }); b.box(low, [h.w, 0.06, 0.28], [h.x, h.y + h.h - 0.03, -0.14], { skip: 'Y' }); }
        if (h.k === 'door' || h.k === 'gate') {
          const dc = b.pal(['#5b2a1e', '#2c3b33', '#3d2c20', '#2a3346', '#6b4a2a'][seed % 5]!, 0.5), dz = fine ? -0.26 : 0.01;
          b.box(dc, [h.w, h.h, 0.06], [h.x, h.h / 2, dz], { skip: 'z' });
          if (fine) { for (const g of h.k === 'gate' ? [-0.7, 0.7] : [0]) for (const y of [0.55, 1.55]) b.box(b.pal(['#4a2218', '#23302a', '#33251b', '#222a38', '#5a3d22'][seed % 5]!, 0.6), [h.k === 'gate' ? 1.0 : h.w * 0.66, 0.75, 0.04], [h.x + g, y, dz + 0.04]); b.box(b.pal('#c9a45c', 0.35, 0.8), [0.06, 0.06, 0.12], [h.x + (h.k === 'gate' ? 0.15 : 0.4), 1.1, dz + 0.06]); }
          if (wreathOn && fine) wreath(b, h.x, h.k === 'gate' ? 2.1 : 1.75, dz + 0.08);
          if (h.k === 'door' && h.h < GF - 0.7 && mid) pane(h.x, h.h + 0.1, h.w - 0.1, 0.5, fine ? -0.24 : 0.02, { panes: [3, 1], curtain: 0, blind: 0 });
        } else if (h.k === 'shop') pane(h.x, h.y, h.w, h.h, fine ? -0.24 : 0.02, { kind: 'shop', lit: lit > 0.05, glow: shopGlow, curtain: 0, blind: 0, tint: '#d6bc98', panes: shopPanes, room: { size: [h.w + 1, 3.2, 4], at: [(h.w + 1) / 2, h.y + h.h / 2] } });
        else pane(h.x, h.y, h.w, h.h, fine ? -0.22 : 0.02);
      }
      if (mid) {
        if (gfKind === 'wood') {
          // A wooden shop front in its own colour: pilasters, panels under the windows, the fascia with the painted name and a cornice
          const sc = b.pal(shopC, 0.55), sc2 = b.pal(shopC, 0.4, 0.05);
          for (const x of [-W / 2 + 0.15, W / 2 - 0.15, ...holes.slice(0, -1).map((h, i) => (h.x + h.w / 2 + holes[i + 1]!.x - holes[i + 1]!.w / 2) / 2)]) b.box(sc, [0.28, 2.95, 0.16], [x, 1.48, 0.08], { skip: 'z' });
          b.box(sc2, [W - 0.1, 0.62, 0.18], [0, 3.2, 0.09], { skip: 'z' }); b.box(sc, [W + 0.06, 0.12, 0.3], [0, 3.56, 0.12], { bevel: 0.02 });
          b.plane(signArt(b, signK, shopC), Math.min(W - 1.0, 4.2), 0.48, [0, 3.2, 0.185]);
          for (const h of holes) if (h.k === 'shop') b.box(sc, [h.w, 0.5, 0.1], [h.x, 0.25, 0.05], { skip: 'z' });
        } else if (shop) {
          const sh = holes.find((h) => h.k === 'shop') ?? holes[0]!;
          b.plane(signArt(b, signK, ['#2a2018', '#1f2a24', '#3a1612', '#d6ccb4'][seed % 4]!), Math.min(sh.w + 0.6, 3.4), 0.5, [sh.x, GF - 0.45, 0.04]);
        }
        if (!plasterF && !stepped && !masonry) b.box(beam, [W + 0.1, 0.24, 0.3], [0, GF - 0.12, 0.08], { skip: 'z' });
        else b.box(sand, [W + 0.08, 0.22, 0.22], [0, GF - 0.1, 0.08], { skip: 'z', bevel: 0.02 });
      }
      // Hanging sign on an iron bracket
      if (enseigne && mid) { const iron = b.pal('#1d1d1e', 0.5, 0.6), x = oc, y = GF + 0.55; b.box(iron, [0.05, 0.05, 1.0], [x, y, 0.5]); b.tube(iron, Array.from({ length: 7 }, (_, i): P3 => [x, y - 0.05 - Math.sin((i / 6) * Math.PI) * 0.25, 0.1 + (i / 6) * 0.7]), 0.02, { seg: 3 }); b.box(iron, [0.1, 0.25, 0.06], [x, y, 0.03]); b.at([x, y - 0.5, 0.75], () => { b.plane(emblemArt(b, emblem), 0.72, 0.72, [0, 0, 0.012], [0, 90, 0]); b.plane(emblemArt(b, emblem), 0.72, 0.72, [0, 0, -0.012], [0, -90, 0]); b.box(b.pal('#b8913e', 0.3, 0.8), [0.02, 0.06, 0.7], [0, 0.4, 0]); }, [0, 0, 0]); }
      // December on the shop fronts
      if (xmas && mid && shop) {
        const fir = b.pal('#22351f', 0.95), red = b.pal('#9e1a1a', 0.4), gold = b.pal('#d4ad48', 0.25, 0.85), k = bulbOf(b);
        if (decoK === 0 || decoK === 3) {
          b.tube(fir, Array.from({ length: 11 }, (_, i): P3 => { const t = i / 10; return [(t - 0.5) * (W - 0.6), GF - 0.55 - 0.28 * Math.sin(t * Math.PI * Math.max(1, xs.length - 1)) ** 2, 0.2]; }), 0.13, { seg: 5 });
          if (fine) { const m = Math.round(W * 2.2); for (let i = 0; i < m; i++) b.box(k, [0.05, 0.05, 0.05], [-W / 2 + 0.4 + (i / m) * (W - 0.8), GF - 0.6 - 0.2 * (i % 2), 0.33]); }
          for (let i = 0; i < Math.round(W / 1.3); i++) { const x = -W / 2 + 0.6 + i * 1.3; b.sphere(i % 3 === 1 ? gold : red, 0.09, [x, GF - 0.8 - 0.1 * (i % 2), 0.3], { seg: 6 }); }
          if (decoK === 3) for (const x of xs.slice(0, 3)) { b.extrude(red, [[0, -0.2], [0.17, 0.02], [0.13, 0.13], [0.05, 0.15], [0, 0.08], [-0.05, 0.15], [-0.13, 0.13], [-0.17, 0.02]].map(([u, v]) => [x + u!, GF - 1.15 + v!] as P2), 0.04, [0, 0, 0.25]); b.box(b.pal('#e8d8b0', 0.6), [0.01, 0.32, 0.01], [x, GF - 0.88, 0.25]); }
        } else if (decoK === 1) {
          // Strasbourg dresses its shop fronts to excess: a bank of fir over the fascia, baubles bigger than a head, parcels, a bear
          b.tube(fir, [[-W / 2 + 0.2, GF + 0.05, 0.3], [W / 2 - 0.2, GF + 0.05, 0.3]], 0.26, { seg: 6 });
          for (let i = 0; i < Math.round(W / 0.9); i++) { const x = -W / 2 + 0.5 + i * 0.9 + 0.2 * Math.sin(i * 3.1); b.sphere([red, gold, b.pal('#e8e6e0', 0.2, 0.7), red][i % 4]!, 0.14 + 0.1 * ((i * 7) % 3) / 2, [x, GF + 0.08 + 0.18 * Math.sin(i * 1.7), 0.5], { seg: fine ? 8 : 5 }); }
          for (const [x, s, c] of [[-W * 0.3, 0.42, '#8f1c1c'], [W * 0.18, 0.34, '#d8cfb6'], [W * 0.34, 0.28, '#1f4030']] as const) { b.box(b.pal(c, 0.6), [s, s, s], [x, GF + 0.3 + s / 2, 0.45]); b.box(gold, [s + 0.01, s + 0.01, 0.06], [x, GF + 0.3 + s / 2, 0.45]); }
          if (W >= 7 && fine) { const bear = b.pal('#8a5a34', 0.95), x = -W * 0.05, y = GF + 0.45; b.sphere(bear, 0.32, [x, y + 0.3, 0.55], { seg: 8 }); b.sphere(bear, 0.22, [x, y + 0.78, 0.6], { seg: 8 }); for (const s of [-1, 1]) { b.sphere(bear, 0.08, [x + s * 0.16, y + 0.96, 0.58], { seg: 5 }); b.sphere(bear, 0.1, [x + s * 0.3, y + 0.38, 0.68], { seg: 5 }); } b.sphere(b.pal('#c49a6a', 0.9), 0.08, [x, y + 0.74, 0.8], { seg: 5 }); b.box(red, [0.3, 0.06, 0.06], [x, y + 0.58, 0.74]); }
          if (fine) for (let i = 0; i < 18; i++) b.box(k, [0.05, 0.05, 0.05], [-W / 2 + 0.3 + (i / 17) * (W - 0.6), GF + 0.3 + 0.15 * Math.sin(i * 2.3), 0.58]);
        } else {
          // Lights round the windows, a little fir by the door
          for (const h of holes) if (h.k === 'shop' && fine) { const m = Math.round((h.w + h.h) * 2.5); for (let i = 0; i < m; i++) { const t = i / m, per = 2 * (h.w + h.h), d = t * per; const [x, y] = d < h.w ? [h.x - h.w / 2 + d, h.y + h.h + 0.08] : d < h.w + h.h ? [h.x + h.w / 2 + 0.08, h.y + h.h - (d - h.w)] : d < 2 * h.w + h.h ? [h.x + h.w / 2 - (d - h.w - h.h), h.y - 0.08] : [h.x - h.w / 2 - 0.08, h.y + (d - 2 * h.w - h.h)]; b.box(k, [0.05, 0.05, 0.05], [x, y, 0.05]); } }
          const dh = holes.find((h) => h.k === 'door');
          if (dh) for (const g of [-1, 1]) { const x = dh.x + g * (dh.w / 2 + 0.35); if (Math.abs(x) > W / 2 - 0.2) continue; b.cyl(b.pal('#5a4636', 0.8), [0.17, 0.14], 0.35, [x, 0.17, 0.3], { seg: 6 }); b.cyl(fir, [0.3, 0.02], 1.2, [x, 0.95, 0.3], { seg: 6, caps: 1 }); if (fine) for (let i = 0; i < 9; i++) b.box(k, [0.04, 0.04, 0.04], [x + Math.sin(i * 2.4) * 0.25 * (1 - i / 10), 0.5 + i * 0.1, 0.3 + Math.cos(i * 2.4) * 0.25 * (1 - i / 10)]); }
          b.tube(fir, Array.from({ length: 9 }, (_, i): P3 => { const t = i / 8; return [(t - 0.5) * (W - 0.6), GF - 0.5 - 0.22 * Math.sin(t * Math.PI), 0.2]; }), 0.11, { seg: 5 });
        }
      }
      // Wares out on the pavement: crates of apples and oranges, a slate, a barrel for a standing table, a bucket of fir
      if (display && fine) {
        const crate = b.timber('#9a7650'), apple = b.pal('#a3261e', 0.5), orange = b.pal('#d9822a', 0.6), x0 = holes.find((h) => h.k === 'shop')?.x ?? -W / 4;
        const kind = dispK;
        if (kind === 0) { for (const [dx, f] of [[-0.45, apple], [0.45, orange]] as const) { b.box(crate, [0.8, 0.3, 0.5], [x0 + dx, 0.55, 0.45]); b.box(crate, [0.06, 0.5, 0.06], [x0 + dx - 0.37, 0.25, 0.25]); b.box(crate, [0.06, 0.5, 0.06], [x0 + dx + 0.37, 0.25, 0.65]); for (let i = 0; i < 10; i++) b.sphere(f, 0.055, [x0 + dx - 0.3 + (i % 5) * 0.15, 0.73, 0.35 + Math.floor(i / 5) * 0.18], { seg: 4 }); } }
        else if (kind === 1) { const bar = b.timber('#5b3d24'); b.cyl(bar, [0.3, 0.3], 0.95, [x0, 0.48, 0.55], { seg: 10 }); for (const y of [0.2, 0.76]) b.cyl(b.pal('#2b2b2b', 0.5, 0.6), 0.315, 0.05, [x0, y, 0.55], { seg: 10 }); b.cyl(bar, 0.45, 0.05, [x0, 0.98, 0.55], { seg: 10 }); for (const s of [-1, 1]) { b.cyl(b.pal('#8a1c22', 0.2), [0.035, 0.04], 0.1, [x0 + s * 0.15, 1.06, 0.5], { seg: 6 }); } }
        else { b.cyl(b.pal('#6a6460', 0.5, 0.5), [0.2, 0.16], 0.4, [x0, 0.2, 0.4], { seg: 8 }); for (let i = 0; i < 6; i++) b.cyl(b.pal('#20331e', 0.9), [0.1, 0.02], 0.9, [x0 + Math.sin(i * 1.1) * 0.12, 0.75, 0.4 + Math.cos(i * 1.1) * 0.12], { seg: 4, rot: [Math.sin(i) * 15, 0, Math.cos(i) * 15] }); b.box(b.pal('#1d211f', 0.95), [0.5, 0.75, 0.04], [x0 + 1.0, 0.6, 0.45], { rot: [-12, 0, 0] }); b.box(b.pal('#1d211f', 0.95), [0.5, 0.75, 0.04], [x0 + 1.0, 0.6, 0.75], { rot: [12, 0, 0] }); }
      }
    });

    // ── upper storeys, each jettied a little further out
    for (let f = 1; f < n; f++) {
      const y0 = GF + (f - 1) * fh, z = zf(f), isLoft = loft && f === top, pattern = patterns[f]!;
      b.at([0, 0, z], () => {
        if (isLoft) { b.quad(b.pal('#1d1814', 0.9), [-W / 2, y0, -0.6], [W / 2, y0, -0.6], [W / 2, y0 + fh, -0.6], [-W / 2, y0 + fh, -0.6]); b.box(beam, [W, 0.18, 0.2], [0, y0 + 1.0, 0], {}); b.box(beam, [W, 0.2, 0.25], [0, y0 + fh - 0.1, 0]); const k = Math.max(2, Math.round(W / 0.9)); for (let i = 0; i <= k; i++) b.box(beam, [0.12, fh, 0.14], [-W / 2 + 0.06 + (i * (W - 0.12)) / k, y0 + fh / 2, 0], {}); if (fine) for (let i = 0; i < W * 3; i++) b.box(beam, [0.05, 0.85, 0.05], [-W / 2 + 0.2 + i / 3, y0 + 0.55, 0], {}); if (mid && washing) b.tube(b.pal('#d8d2c6', 0.9), [[-W / 2 + 0.4, y0 + 1.9, -0.3], [0, y0 + 1.7, -0.3], [W / 2 - 0.4, y0 + 1.9, -0.3]], 0.02, { seg: 3 }); b.cbox('wood', [W, fh, 0.25], [0, y0 + fh / 2, 0]); return; }
        const holes: Hole[] = xs.map((x) => ({ x, y: y0 + sill, w: ww, h: wh }));
        if (lod === 2) { b.quad(facade, [-W / 2, y0, 0], [W / 2, y0, 0], [W / 2, y0 + fh, 0], [-W / 2, y0 + fh, 0]); for (const x of xs) pane(x, y0 + sill, ww, wh, 0.01); return; }
        if (timbered) { frameWall(b, plaster, beam, W, y0, fh, holes, fine, pattern, sill); for (const x of xs) win(x, y0 + sill, ww, wh, 0, 'none'); if (kammer && fine) for (const x of xs) b.box(beam, [0.14, 0.75, 0.16], [x - (W - 0.8) / cols / 2, y0 + 0.4, 0.12]); return; }
        holed(b, facade, -W / 2, W / 2, y0, y0 + fh, holes, 1, !fine);
        for (const x of xs) win(x, y0 + sill, ww, wh, 0, stepped ? 'mullion' : 'stone');
        // String course between the storeys
        b.box(sand, [W + 0.04, 0.16, 0.12], [0, y0 + 0.08, 0.06], { skip: 'z' });
      });
      // Underside of the jetty, with the ends of the joists
      if (z - zf(f - 1) > 0.01) { b.box(beam, [W, 0.12, z - zf(f - 1)], [0, y0 - 0.06, (z + zf(f - 1)) / 2], { skip: 'Y' }); if (fine) for (let i = 0; i <= Math.round(W / 0.55); i++) b.box(beam, [0.12, 0.16, 0.08], [-W / 2 + 0.1 + (i * (W - 0.2)) / Math.round(W / 0.55), y0 - 0.17, z - 0.02]); }
    }
    // Quoins and cornice of the townhouses
    if (plasterF && mid) surround3(() => { for (const g of [-1, 1]) for (let i = 0; GF + i * 0.6 < H - 0.2; i++) b.box(sand, [0.5 + (i % 2 ? 0.25 : 0), 0.28, 0.08], [g * (W / 2 - 0.25 - (i % 2 ? 0.125 : 0)), GF + i * 0.6 + 0.15, 0.04], { skip: fine ? 'z' : 'xXyYz' }); });
    if ((plasterF || stepped || masonry) && mid) { b.box(sand, [W + 0.1, 0.22, 0.34], [0, H - 0.3, zt + 0.14], fine ? { bevel: 0.03 } : { skip: 'z' }); b.box(sand, [W + 0.2, 0.16, 0.5], [0, H - 0.1, zt + 0.22], fine ? { bevel: 0.03 } : { skip: 'z' }); }
    // Oriel over the first two storeys, on stone brackets, with its own little roof
    if (oriel && n >= 3 && mid) {
      const ow = Math.min(2.8, W * 0.38), op = 0.7, f0 = GF, f1 = GF + Math.min(2, n - 1) * fh - 0.1, x = Math.max(-W / 2 + ow / 2 + 0.3, Math.min(W / 2 - ow / 2 - 0.3, oc)), z0 = zf(1);
      b.at([x, 0, z0], () => {
        b.box(plaster, [ow, f1 - f0, op], [0, (f0 + f1) / 2, op / 2], { skip: 'z' });
        for (let f = 0; f < Math.min(2, n - 1); f++) { const y = f0 + f * fh + 0.75; pane(0, y, ow - 0.6, 1.25, op + 0.02, { panes: [3, 2] }); for (const g of [-1, 1]) b.at([g * (ow / 2 + 0.01), 0, op / 2], () => { pane(0, y, op - 0.25, 1.25, 0, { panes: [1, 2] }); }, [0, g * 90, 0]); b.box(beam, [ow + 0.04, 0.16, op + 0.04], [0, f0 + f * fh + 0.08, op / 2]); }
        for (const g of [-1, 1]) b.box(beam, [0.16, f1 - f0, 0.16], [g * (ow / 2 - 0.08), (f0 + f1) / 2, op - 0.06]);
        b.extrude(sand, [[-ow / 2, f0], [ow / 2, f0], [ow * 0.15, f0 - 0.9], [-ow * 0.15, f0 - 0.9]], op, [0, 0, op / 2]);
        b.at([0, 0, 0], () => { roofX(b, tiles, snow, op * 2 + 0.2, f1, -ow / 2 - 0.15, ow / 2 + 0.15, 0.1, snowy, { pitch: 0.9 }); }, [0, 90, 0]);
      });
    }
    // On the water the back is a second front, framed and windowed like the street side, over a stone storey with a door down to the boats
    if (water && mid && n > 1) b.at([0, 0, -D], () => {
      const gh: Hole[] = xsE.filter((_, i) => i % 2 === seed % 2).map((x) => ({ x, y: 1.0, w: ww, h: wh }));
      if (!gh.length) gh.push({ x: 0, y: 1.0, w: ww, h: wh });
      holed(b, sand, -W / 2, W / 2, 0, GF, gh, 0.9);
      for (const h of gh) win(h.x, h.y, h.w, h.h, 0, 'stone');
      if (!plasterF && !stepped && !masonry) b.box(beam, [W + 0.1, 0.24, 0.3], [0, GF - 0.12, 0.08], { skip: 'z' }); else b.box(sand, [W + 0.08, 0.22, 0.22], [0, GF - 0.1, 0.08], { skip: 'z', bevel: 0.02 });
      for (let f = 1; f < n; f++) {
        const y0 = GF + (f - 1) * fh, holes: Hole[] = xs.map((x) => ({ x, y: y0 + sill, w: ww, h: wh }));
        if (timbered) { frameWall(b, plaster, beam, W, y0, fh, holes, fine, patterns[f]!, sill); for (const x of xs) win(x, y0 + sill, ww, wh, 0, 'none'); }
        else { holed(b, facade, -W / 2, W / 2, y0, y0 + fh, holes, 1, !fine); for (const x of xs) win(x, y0 + sill, ww, wh, 0, stepped ? 'mullion' : 'stone'); }
      }
    }, [0, 180, 0]);
    // Back: plaster, a few windows of the kitchens and stairs, timber on the upper storeys of some
    else b.at([0, 0, -D], () => {
      const bx = xs.length > 2 ? [xs[0]!, xs[xs.length - 1]!] : xs, holes: Hole[] = [];
      for (let f = 0; f < n - (loft ? 1 : 0); f++) for (const x of bx) holes.push({ x, y: (f ? GF + (f - 1) * fh : 0) + 1.0, w: Math.min(ww, 0.95), h: wh * 0.85 });
      if (!fine) b.quad(back, [W / 2, 0, 0], [-W / 2, 0, 0], [-W / 2, H, 0], [W / 2, H, 0], { tone: 0.9 });
      else b.at([0, 0, 0], () => holed(b, back, -W / 2, W / 2, 0, H, holes.map((h) => ({ ...h, x: -h.x })), 0.9), [0, 180, 0]);
      b.at([0, 0, 0], () => { for (const h of holes) pane(-h.x, h.y, h.w, h.h, -0.06, { panes: [2, 2] }); if (timbered && mid && seed % 3 === 0) for (let f = 1; f < n; f++) { const y0 = GF + (f - 1) * fh; b.box(beam, [W, 0.16, 0.1], [0, y0 + 0.08, 0.05], { skip: 'z' }); for (const x of [-W / 2 + 0.1, W / 2 - 0.1, 0]) b.box(beam, [0.16, fh, 0.1], [x, y0 + fh / 2, 0.05], { skip: 'z' }); } }, [0, 180, 0]);
    });
    // Party walls
    for (const g of [-1, 1]) b.quad(side, ...((g > 0 ? [[W / 2, 0, 0], [W / 2, 0, -D], [W / 2, H, -D], [W / 2, H, zt]] : [[-W / 2, 0, -D], [-W / 2, 0, 0], [-W / 2, H, zt], [-W / 2, H, -D]]) as [P3, P3, P3, P3]), { tone: 0.88 });
    // A house on a corner or beside a gap has windows on its side as well, a row of them up every storey
    for (const g of [-1, 1]) if (mid && (open === 'both' || open === (g > 0 ? 'right' : 'left'))) b.at([g * W / 2, 0, 0], () => {
      const m = Math.max(1, Math.floor((D - 1.6) / 2.8)), framed = plasterF || masonry || stepped;
      b.shadow(false, () => { for (let f = 0; f < n - (loft ? 1 : 0); f++) for (let k = 0; k < m; k++) { if (f === 0 && (k + seed) % 2) continue; const zc = 0.8 + ((D - 1.6) * (k + 0.5)) / m; win(g * zc, f ? GF + (f - 1) * fh + sill : 1.0, ww, wh, framed ? 0.175 : 0.095, framed ? 'stone' : 'none'); } });
    }, [0, g * 90, 0]);
    if (water) { const foot = num(p, 'foot', G); b.wear = (x, y) => [Math.min(1, 0.9 * Math.exp(-Math.max(0, y + foot - 0.1) / 0.5) + 0.2 * (0.5 + 0.5 * Math.sin(x * 2.1 + y))), 0.15]; b.box(sandOf(b, '#d8bcb0'), [W, 6.2, D + 0.4], [0, -3.1, -D / 2 + 0.2], { skip: 'Y' }); b.wear = undefined; }

    // ── roof
    b.at([0, H, 0], () => {
      const courses = lod === 0 ? true : lod === 1 ? 2 : false;
      if (roof === 'gable' || roof === 'hip') {
        const front = stepped ? zt - 0.25 : zt + 0.5;
        const R = roofX(b, tiles, snowy > 0 ? snow : null, W, 0, -D, front, stepped ? 0.12 : 0.35, snowy, { pitch, hip1: hip, hip0: hip ? hip : 0, courses });
        const hh = hip * R, xc = hh / pitch;
        // Gable face with its attic windows and the beam of the hoist
        const face: P2[] = hip ? [[-W / 2, 0], [W / 2, 0], [xc, R - hh], [-xc, R - hh]] : [[-W / 2, 0], [W / 2, 0], [0, R]];
        if (stepped) {
          const m = Math.max(3, Math.round(R / 1.3)), sx = W / 2 / m, ry = R / m, right: P2[] = [[W / 2, 0]];
          for (let i = 0; i < m; i++) right.push([W / 2 - i * sx, (i + 1) * ry + 0.35], [W / 2 - (i + 1) * sx, (i + 1) * ry + 0.35]);
          const pts = [...right, ...right.slice(0, -1).reverse().map(([x, y]): P2 => [-x, y])].filter((pt, i, a) => i === 0 || Math.hypot(pt[0] - a[i - 1]![0], pt[1] - a[i - 1]![1]) > 1e-3);
          b.extrude(facade, pts, 0.4, [0, 0, zt - 0.2], { caps: 3 });
          if (mid) for (let i = 0; i < m; i++) for (const g of [-1, 1]) b.box(sand2, [sx + 0.12, 0.12, 0.5], [g * (W / 2 - (i + 0.5) * sx), (i + 1) * ry + 0.41, zt - 0.2], { bevel: 0.02 });
          if (mid) { b.box(sand2, [0.3, 0.9, 0.3], [0, R + 0.8, zt - 0.2]); b.sphere(sand2, 0.18, [0, R + 1.35, zt - 0.2], { seg: 6 }); }
          for (let k = 0; k < 2; k++) { const y = 0.6 + k * fh * 0.95, half = (W / 2) * (1 - (y + 1.5) / R); if (half < 0.8) break; const m2 = Math.max(1, Math.floor((half * 2) / 1.8)); for (let i = 0; i < m2; i++) win(-half + (half * 2 * (i + 0.5)) / m2, y, 0.9, 1.1, zt, 'mullion'); }
        } else {
          b.extrude(plaster, face, 0.12, [0, 0, zt - 0.06], { caps: 2 });
          if (lod < 2 && timbered) {
            const t = 0.18;
            for (const u of [-W / 2 + 0.1, 0, W / 2 - 0.1]) { const hgt = Math.min(R - (hip ? hh : 0), R * (1 - Math.abs(u) / (W / 2))) + 0.01; b.box(beam, [t, hgt, 0.12], [u, hgt / 2, zt + 0.06], { skip: 'z' }); }
            for (const y of [fh * 0.95, fh * 1.9]) if (y < R - 0.8 - (hip ? hh : 0)) { const half = (W / 2) * (1 - y / R); b.box(beam, [half * 2, t, 0.12], [0, y, zt + 0.06], { skip: 'z' }); }
            if (studs && fine) for (let i = 1; i < Math.round(W / 0.6); i++) { const u = -W / 2 + (i * W) / Math.round(W / 0.6), hgt = Math.min(fh * 0.95, R * (1 - Math.abs(u) / (W / 2))); if (hgt > 0.3) b.box(beam, [0.12, hgt, 0.1], [u, hgt / 2, zt + 0.05], { skip: 'z' }); }
            for (let k = 0; k < 3; k++) { const y = 0.6 + k * fh * 0.95, half = (W / 2) * (1 - (y + 1.3) / R); if (half < 0.8 || y + 1.3 > R - (hip ? hh : 0)) break; const m = Math.max(1, Math.floor((half * 2) / 1.6)); for (let i = 0; i < m; i++) pane(-half + (half * 2 * (i + 0.5)) / m, y, 0.7, 1.0, zt + 0.07, { panes: [2, 2] }); }
            if (fine && !hip) b.box(beam, [0.2, 0.2, 1.2], [0, R - 1.0, zt + 0.5]);
          } else if (lod < 2) for (let k = 0; k < 2; k++) { const y = 0.7 + k * 2.6, half = (W / 2) * (1 - (y + 1.4) / R); if (half < 0.7) break; pane(0, y, 0.85, 1.15, zt + 0.07, { panes: [2, 2] }); }
        }
        b.extrude(masonry ? side : water ? plaster : back, face, 0.12, [0, 0, -D + 0.06], { caps: 1, tone: 0.9 });
        for (let c = 0; c < chimneys; c++) chimney(b, W * (c ? -0.2 : 0.18), R - W * (c ? 0.2 : 0.18) * pitch, R, -D * (0.3 + ((seed + c) % 3) * 0.15), 0.6, lod === 2);
      } else {
        const span = D + zt, zr = (zt - D) / 2;
        let ridgeH: number, brk = 0, inset = 0;
        if (roof === 'mansard') { const m = mansardDims(span); ridgeH = m.R; brk = m.brk; inset = m.inset; }
        else ridgeH = (span / 2) * pitch;
        b.at([0, 0, zr], () => { if (roof !== 'mansard') roofX(b, tiles, snowy > 0 ? snow : null, span, 0, -W / 2 - 0.3, W / 2 + 0.3, 0.35, snowy, { pitch, courses }); else mansardX(b, tiles, snowy > 0 ? snow : null, span, -W / 2 - 0.05, W / 2 + 0.05, 0.25, snowy); }, [0, 90, 0]);
        // The gables between the roofs rise above the neighbours: plaster in the colour of the house, timbered like the front
        const prof: P2[] = roof === 'mansard' ? [[-span / 2, 0], [span / 2, 0], [span / 2 - inset, brk], [0, ridgeH], [-span / 2 + inset, brk]] : [[-span / 2, 0], [span / 2, 0], [0, ridgeH]];
        for (const g of [-1, 1]) { b.extrude(masonry || plasterF ? side : plaster, prof, 0.1, [g * (W / 2 - 0.05), 0, zr], { rot: [0, 90, 0], caps: g > 0 ? 2 : 1, tone: 0.92 }); if (lod < 2 && timbered) b.shadow(false, () => gableTimber(b, beam, g * (W / 2 + 0.05), zr, span / 2, ridgeH, g, fine, fh)); }
        if (lod < 2) {
          if (roof === 'mansard') {
            // Dormers in the steep slate over every window
            for (const x of xs) { const zz = zt + 0.25 - inset * 0.55, y = 0.5; b.box(plaster, [ww + 0.35, 1.7, 0.9], [x, y + 0.85, zz - 0.35], { skip: 'yz' }); pane(x, y + 0.2, ww * 0.85, 1.2, zz + 0.11, { panes: [2, 3] }); b.box(sand, [ww + 0.5, 0.14, 0.2], [x, y + 1.6, zz + 0.05], { bevel: 0.02 }); b.cyl(tiles, (ww + 0.45) / 2, 1.0, [x, y + 1.7, zz - 0.35], { rot: [90, 0, 0], arc: [-90, 90], seg: 8, caps: 0 }); if (fine && snowy > 0) b.box(snow, [ww * 0.6, 0.05, 0.9], [x, y + 1.7 + (ww + 0.45) / 2, zz - 0.35]); }
          } else {
            // Dormers in rows up the front slope, or one great gabled dormer with the hoist of the loft
            const dz = (v: number): number => zt - ((D + zt) / 2) * v + 0.15;
            if (lucarne) {
              const lw = Math.min(3.4, W * 0.42), lh = Math.min(ridgeH * 0.55, 3.2), lxx = lx * (W - lw - 1.0), zz = zt + 0.02, deep = lh / pitch + 0.6;
              b.box(plaster, [lw, lh, deep], [lxx, lh / 2, zz - deep / 2], { skip: 'y' });
              b.at([lxx, lh, zz - deep / 2], () => { roofX(b, tiles, snowy > 0 ? snow : null, lw, 0, -deep / 2, deep / 2 + 0.3, 0.25, snowy, { pitch: Math.tan(55 * RAD) }); }, [0, 0, 0]);
              b.extrude(plaster, [[-lw / 2, 0], [lw / 2, 0], [0, (lw / 2) * Math.tan(55 * RAD)]], 0.1, [lxx, lh, zz - 0.05], { caps: 2 });
              b.box(beam, [0.16, lh, 0.1], [lxx - lw / 2 + 0.08, lh / 2, zz + 0.04]); b.box(beam, [0.16, lh, 0.1], [lxx + lw / 2 - 0.08, lh / 2, zz + 0.04]); b.box(beam, [lw, 0.16, 0.1], [lxx, 0.08, zz + 0.04]);
              pane(lxx, 0.55, 1.0, 1.6, zz + 0.03, { panes: [2, 3] }); if (fine) b.box(beam, [0.2, 0.2, 1.2], [lxx, lh + 0.4, zz + 0.4]);
            }
            for (let row = 0; row < dormerRows; row++) {
              const v = 0.12 + row * 0.27, y = ridgeH * v + 0.05, zz = dz(v), m = Math.max(1, Math.floor((W - 1.2) / (row === 0 ? 2.2 : row === 1 ? 2.9 : 4))), dw = row === 2 ? 0.6 : 0.85;
              if (row === 2 && D < 10) break;
              for (let i = 0; i < m; i++) { const x = -W / 2 + 0.6 + ((W - 1.2) * (i + 0.5)) / m; if (lucarne && row === 0) continue; b.box(plaster, [dw + 0.2, 0.95, 0.8], [x, y + 0.45, zz - 0.25], { skip: 'yz' }); pane(x, y + 0.08, dw, 0.7, zz + 0.16, { panes: [2, 1] }); b.box(tiles, [dw + 0.5, 0.1, 1.2], [x, y + 1.0, zz - 0.2], { rot: [14, 0, 0] }); if (fine && snowy > 0) b.box(snow, [dw + 0.45, 0.06, 1.0], [x, y + 1.07, zz - 0.25], { rot: [14, 0, 0] }); }
            }
            // A roof window or two on the back slope
            if (roofWin) b.plane(b.pal('#2a3036', 0.1, 0.3), 0.8, 1.0, [W * 0.2, ridgeH * 0.45 + 0.03, zr - (span / 2) * 0.55 - 0.02], [-(90 + Math.atan(pitch) / RAD), 0, 0]);
          }
        }
        for (let c = 0; c < chimneys; c++) chimney(b, W * (c ? -0.28 : seed % 2 ? 0.25 : -0.2), ridgeH - (0.4 + c * 1.2) * (roof === 'mansard' ? Math.tan(24 * RAD) : pitch), ridgeH, zr - 0.4 - c * 1.2, 0.6, lod === 2);
      }
    });
    glass.flush();
  };
  b.lod(0, 22, () => build(0)); b.ghost(() => { b.lod(22, 85, () => build(1)); b.lod(85, 1e9, () => build(2)); });
  b.wear = undefined; b.grime = undefined;
  const fz = Math.max(0, zt), ridge = roof === 'gable' || roof === 'hip' ? (W / 2) * pitch : roof === 'mansard' ? 3.6 : ((D + zt) / 2) * pitch;
  b.cbox('concrete', [W, H + (water ? 6.2 : 0.5), D + fz], [0, (H - (water ? 6.2 : 0.5)) / 2, (fz - D) / 2]);
  if (roof === 'gable' || roof === 'hip') b.cmesh('concrete', (c) => { const s = c.pal('#fff'); c.quad(s, [0, H + ridge, -D], [0, H + ridge, zt + 0.5], [-W / 2 - 0.3, H - 0.2, zt + 0.5], [-W / 2 - 0.3, H - 0.2, -D]); c.quad(s, [0, H + ridge, zt + 0.5], [0, H + ridge, -D], [W / 2 + 0.3, H - 0.2, -D], [W / 2 + 0.3, H - 0.2, zt + 0.5]); });
  else { const zr = (zt - D) / 2; b.cmesh('concrete', (c) => { const s = c.pal('#fff'); c.quad(s, [-W / 2, H + ridge, zr], [W / 2, H + ridge, zr], [W / 2, H - 0.2, zt + 0.35], [-W / 2, H - 0.2, zt + 0.35]); c.quad(s, [W / 2, H + ridge, zr], [-W / 2, H + ridge, zr], [-W / 2, H - 0.2, -D - 0.35], [W / 2, H - 0.2, -D - 0.35]); }); }
}

/** A row of houses as one piece, for the blocks that are seen from above and from afar. */
function row(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 24), D = num(p, 'depth', 12), seed = num(p, 'seed', 1), q = seeded(seed * 613 + Math.round(L * 10) + Math.round(D) * 7), snow = snowOf(b);
  const parts: { x: number; w: number; n: number; roof: 'gable' | 'eaves' | 'hip' | 'mansard'; k: number; fh: number; pitch: number; timber: boolean; back: number; dorm: number }[] = [];
  for (let x = -L / 2; x < L / 2 - 0.5;) {
    let w = Math.min(L / 2 - x, 5.5 + Math.floor(q() * 5) * 1.2); if (L / 2 - x - w < 4) w = L / 2 - x;
    const u = q(), plaster = q() < 0.35;
    parts.push({ x: x + w / 2, w, n: 2 + Math.floor(q() * 3.6), roof: plaster && u < 0.3 ? 'mansard' : u < 0.4 ? 'gable' : u < 0.52 ? 'hip' : 'eaves', k: Math.floor(q() * 120), fh: plaster ? 3.0 : 2.6 + q() * 0.25, pitch: Math.tan((48 + q() * 12) * RAD), timber: !plaster && q() < 0.75, back: q(), dorm: Math.floor(q() * 3) });
    x += w;
  }
  // Three levels: close by every timber is a beam, from 30 m on its front face, from 65 m the frame is gone
  const build = (level: 0 | 1 | 2): void => {
    const fine = level < 2, flat = level === 1, glass = new Windows(b);
    for (const h of parts) {
      const H = GF + (h.n - 1) * h.fh, wall = b.tex('white_plaster_02', { tint: PAINT[h.k % PAINT.length]! }), beam = b.timber(BEAM[h.k % BEAM.length]!), tiles = h.roof === 'mansard' ? slateOf(b) : roofOf(b, h.k), back = b.tex('white_plaster_02', { tint: ['#ddd0bc', '#d4c8b8', '#e2d6c2', '#cfc6b8'][h.k % 4]! }), cols = Math.max(1, Math.round((h.w - 0.8) / 1.9)), litK = 0.1 + 0.5 * ((h.k * 37) % 10) / 10;
      const wr = seeded(h.k * 131 + seed * 7), add = (x: number, y: number, ww: number, wh: number, z: number, rot = 0): void => { const u = wr(); glass.add(ww, wh, [x, y, z], rot, { panes: [2, 3], lit: wr() < litK, glow: 0.45 + 0.8 * wr(), tint: '#c4bcb0', frame: FRAMES[h.k % FRAMES.length]!, curtain: u < 0.45 ? 0 : u < 0.75 ? 0.15 + 0.2 * wr() : 0.55, f0: 0.055 + 0.04 * wr(), wobble: 1.1, seed: wr() }); };
      b.at([h.x, 0, 0], () => {
        b.quad(wall, [-h.w / 2, 0, 0], [h.w / 2, 0, 0], [h.w / 2, H, 0], [-h.w / 2, H, 0]);
        b.box(back, [h.w, H, D], [0, H / 2, -D / 2], { skip: 'Zyz' });
        for (let f = 0; f < h.n; f++) for (let i = 0; i < cols; i++) add(-h.w / 2 + 0.4 + ((h.w - 0.8) * (i + 0.5)) / cols, f ? GF + (f - 1) * h.fh + 1.4 : 1.6, 0.95, f ? 1.3 : 1.8, 0.02);
        // The back of the row looks into the courtyards: windows of kitchens and stairs, galleries of wood on some
        for (let f = 0; f < h.n; f++) for (const u of h.back < 0.5 && fine ? [-h.w * 0.25, h.w * 0.25] : [0]) add(u, (f ? GF + (f - 1) * h.fh : 0) + 1.5, 0.9, 1.2, -D - 0.02, 180);
        if (fine && h.timber) { const fl = flat ? 'xXyYz' : null, go = (): void => { for (let f = 1; f < h.n; f++) { const y = GF + (f - 1) * h.fh; b.box(beam, [h.w, 0.2, 0.1], [0, y + 0.1, 0.05], { skip: fl ?? 'z' }); for (let i = 0; i <= cols; i++) b.box(beam, [0.18, h.fh, 0.1], [-h.w / 2 + 0.1 + ((h.w - 0.2) * i) / cols, y + h.fh / 2, 0.05], { skip: fl ?? 'zyY' }); if ((h.k + f) % 2) for (let i = 0; i < cols; i++) { const c = -h.w / 2 + 0.1 + ((h.w - 0.2) * (i + 0.5)) / cols; strut(b, beam, c - 0.45, y + 0.2, c + 0.45, y + 1.0, 0.12, 0.05, fl ?? 'z'); strut(b, beam, c + 0.45, y + 0.2, c - 0.45, y + 1.0, 0.12, 0.05, fl ?? 'z'); } } }; if (flat) b.shadow(false, go); else go(); }
        if (fine && h.back > 0.75 && h.n >= 3) { const wood = b.timber('#6a5038'); for (let f = 1; f < h.n; f++) { const y = GF + (f - 1) * h.fh; b.box(wood, [h.w - 0.4, 0.12, 1.2], [0, y, -D - 0.6]); b.box(wood, [h.w - 0.4, 0.08, 0.06], [0, y + 1.0, -D - 1.15]); const m = Math.max(1, Math.round(h.w / 2)); for (let i = 0; i <= m && !flat; i++) b.box(wood, [0.12, h.fh, 0.12], [-h.w / 2 + 0.3 + (i * (h.w - 0.6)) / m, y + h.fh / 2 - 0.5, -D - 1.15]); } }
        b.at([0, H, 0], () => {
          if (h.roof === 'gable' || h.roof === 'hip') {
            const R = roofX(b, tiles, snow, h.w, 0, -D, 0.35, 0.3, 0.8, { pitch: h.pitch, hip1: h.roof === 'hip' ? 0.3 : 0, hip0: h.roof === 'hip' ? 0.3 : 0, courses: flat ? 2 : fine || 6 });
            const hh = h.roof === 'hip' ? 0.3 * R : 0, xc = hh / h.pitch, face: P2[] = hh ? [[-h.w / 2, 0], [h.w / 2, 0], [xc, R - hh], [-xc, R - hh]] : [[-h.w / 2, 0], [h.w / 2, 0], [0, R]];
            b.extrude(wall, face, 0.1, [0, 0, -0.05], { caps: 2 }); b.extrude(back, face, 0.1, [0, 0, -D + 0.05], { caps: 1 });
            if (R > 3) add(0, 1.2, 0.8, 1.0, 0.03);
            chimney(b, h.w * 0.2, R - h.w * 0.2 * h.pitch, R, -D * 0.4, 0.55, !fine);
          } else {
            let R: number;
            if (h.roof === 'mansard') { R = mansardDims(D).R; b.at([0, 0, -D / 2], () => { mansardX(b, tiles, snow, D, -h.w / 2, h.w / 2, 0.2, 0.8); }, [0, 90, 0]); }
            else { R = (D / 2) * h.pitch; b.at([0, 0, -D / 2], () => roofX(b, tiles, snow, D, 0, -h.w / 2, h.w / 2, 0.3, 0.8, { pitch: h.pitch, courses: flat ? 2 : fine || 6 }), [0, 90, 0]); }
            // little dormers as dark boxes, chimneys on the ridge
            for (let i = 0; i < h.dorm && fine; i++) { const x = -h.w / 2 + ((i + 0.5) * h.w) / h.dorm, y = Math.min(R * 0.25, 1.6); b.box(wall, [0.9, 0.9, 0.9], [x, y + 0.45, -(y / (h.roof === 'mansard' ? 3.5 : h.pitch)) - 0.2]); add(x, y + 0.42, 0.6, 0.55, -(y / (h.roof === 'mansard' ? 3.5 : h.pitch)) + 0.26); }
            chimney(b, h.w * ((h.k % 3) * 0.3 - 0.3), R - 0.4 * (h.roof === 'mansard' ? Math.tan(24 * RAD) : h.pitch), R, -D / 2 - 0.4, 0.55, !fine);
          }
        });
      });
      b.cbox('concrete', [h.w, H + (h.roof === 'gable' || h.roof === 'hip' ? h.w * 0.6 : D * 0.6), D], [h.x, (H + (h.roof === 'gable' || h.roof === 'hip' ? h.w * 0.6 : D * 0.6)) / 2, -D / 2]);
    }
    glass.flush();
  };
  b.lod(0, 30, () => build(0)); b.ghost(() => { b.lod(30, 65, () => build(1)); b.lod(65, 1e9, () => build(2)); });
}

/**
 * A building of the courtyards: a wing behind a house, a workshop, a back house or a shed, so that a block seen from above is full of roofs and yards and
 * no longer a ring of fronts around an empty square. Front at z = 0 (towards the yard), along x.
 */
function backHouse(b: Build, p: PrefabParams): void {
  const W = num(p, 'width', 6), D = num(p, 'depth', 8), n = num(p, 'floors', 2), seed = num(p, 'seed', 1), kind = str(p, 'kind', 'wing'), q = seeded(seed * 389 + Math.round(W * 10) + n), snow = snowOf(b);
  const shed = kind === 'shed', fh = 2.7, H = shed ? 2.6 + q() * 0.6 : GF - 0.4 + (n - 1) * fh, wall = shed ? b.tuv('weathered_planks', { tint: ['#9a7a5c', '#7d6650', '#8a8478'][seed % 3]! }) : b.tex('white_plaster_02', { tint: PAINT[(seed * 7) % PAINT.length]! }), tiles = roofOf(b, seed);
  const beam = b.timber(BEAM[seed % BEAM.length]!), mono = shed || (kind === 'wing' && q() < 0.45), pitch = Math.tan((mono ? 22 + q() * 10 : 48 + q() * 10) * RAD), timber = !shed && q() < 0.45, gallery = kind === 'wing' && n >= 2 && q() < 0.4, litK = 0.05 + 0.4 * q(), sideWin = q() < 0.5, chim = q() < 0.6;
  // Close by the timbers are beams, from 25 m their front faces; they never throw a shadow, a back house is seen from above or across a yard
  const build = (level: 0 | 1 | 2): void => {
    const fine = level < 2, fl = level === 1 ? 'xXyYz' : null, glass = new Windows(b), r = seeded(seed * 17 + 5);
    b.box(wall, [W, H, D], [0, H / 2, -D / 2], { skip: 'y', tone: 0.95 });
    if (!shed) for (const [face, len] of [[0, W], [180, W], [90, D], [-90, D]] as const) {
      const k = Math.max(1, Math.round((len - 1) / 2.6)), main = face === 0 || (kind === 'wing' && Math.abs(face) === 90 && sideWin);
      if (!main && face !== 180) continue;
      b.at(face === 0 ? [0, 0, 0] : face === 180 ? [0, 0, -D] : [face > 0 ? W / 2 : -W / 2, 0, -D / 2], () => { for (let f = 0; f < n; f++) for (let i = 0; i < k; i++) { if (face === 180 && i % 2) continue; const u = r(); glass.add(0.9, f ? 1.25 : 1.4, [-len / 2 + ((i + 0.5) * len) / k, (f ? GF - 0.4 + (f - 1) * fh : 0) + (f ? 1.45 : 1.3), 0.02], 0, { panes: [2, 2], lit: r() < litK, glow: 0.45 + 0.7 * r(), tint: '#c4bcb0', frame: FRAMES[(seed + i) % FRAMES.length]!, curtain: u < 0.5 ? 0 : 0.2 + 0.3 * r(), f0: 0.07, wobble: 1.2 }); } }, [0, face, 0]);
    }
    else if (fine) { b.box(b.pal('#2a221c', 0.8), [2.2, 2.1, 0.05], [W * 0.15, 1.05, 0.01]); }
    if (fine && timber) b.shadow(false, () => { for (let f = 1; f < n; f++) { const y = GF - 0.4 + (f - 1) * fh; b.box(beam, [W, 0.18, 0.1], [0, y, 0.05], { skip: fl ?? 'z' }); for (let i = 0; i <= Math.round(W / 1.3); i++) b.box(beam, [0.16, fh, 0.1], [-W / 2 + 0.08 + (i * (W - 0.16)) / Math.round(W / 1.3), y + fh / 2, 0.05], { skip: fl ?? 'z' }); } });
    if (gallery && fine) { const wood = b.timber('#6a5038'); for (let f = 1; f < n; f++) { const y = GF - 0.4 + (f - 1) * fh; b.box(wood, [W, 0.12, 1.1], [0, y, 0.55]); b.box(wood, [W, 0.08, 0.06], [0, y + 1.0, 1.05]); for (let i = 0; level === 0 && i <= Math.round(W / 0.3) && i < 40; i++) b.box(wood, [0.05, 0.9, 0.05], [-W / 2 + i * 0.3, y + 0.5, 1.05], { skip: 'yY' }); for (let i = 0; i <= Math.round(W / 2.2); i++) b.box(wood, [0.14, fh, 0.14], [-W / 2 + 0.1 + (i * (W - 0.2)) / Math.round(W / 2.2), y + fh / 2 - 0.1, 1.05]); } }
    b.at([0, H, 0], () => {
      if (mono) {
        // A lean-to: high at the back, low over the yard
        const rise = D * pitch * 0.5, y0 = 0, y1 = rise;
        b.quad(tiles, [-W / 2 - 0.2, y0 - 0.1, 0.4], [W / 2 + 0.2, y0 - 0.1, 0.4], [W / 2 + 0.2, y1, -D - 0.1], [-W / 2 - 0.2, y1, -D - 0.1]);
        b.quad(snow, [-W / 2 - 0.1, y0 + 0.03, 0.2], [W / 2 + 0.1, y0 + 0.03, 0.2], [W / 2 + 0.1, y1 + 0.06, -D * 0.85], [-W / 2 - 0.1, y1 + 0.06, -D * 0.85], { tones: [0.92, 0.92, 1, 1] });
        for (const g of [-1, 1]) b.extrude(wall, [[0, 0], [D, 0], [D, y1]], 0.1, [g * (W / 2 - 0.05), 0, 0], { rot: [0, 90, 0], caps: 3, tone: 0.9 });
        b.box(wall, [W, y1, 0.1], [0, y1 / 2, -D + 0.05], { tone: 0.9 });
      } else {
        const ridgeAlong = W >= D, R = ridgeAlong ? (D / 2) * pitch : (W / 2) * pitch;
        if (ridgeAlong) { b.at([0, 0, -D / 2], () => roofX(b, tiles, snow, D, 0, -W / 2 - 0.2, W / 2 + 0.2, 0.3, 0.8, { pitch, courses: fl ? 2 : fine || 6 }), [0, 90, 0]); for (const g of [-1, 1]) b.extrude(wall, [[-D / 2, 0], [D / 2, 0], [0, R]], 0.1, [g * (W / 2 - 0.05), 0, -D / 2], { rot: [0, 90, 0], caps: 3, tone: 0.92 }); }
        else { roofX(b, tiles, snow, W, 0, -D - 0.2, 0.2, 0.3, 0.8, { pitch, courses: fl ? 2 : fine || 6 }); for (const z of [-0.05, -D + 0.05]) b.extrude(wall, [[-W / 2, 0], [W / 2, 0], [0, R]], 0.1, [0, 0, z], { caps: 3, tone: 0.92 }); }
        if (chim) chimney(b, ridgeAlong ? W * 0.25 : 0, ridgeAlong ? R - D * 0.1 * pitch : R, R, -D * 0.6, 0.5, !fine);
      }
    });
    glass.flush();
  };
  b.lod(0, 25, () => build(0)); b.ghost(() => { b.lod(25, 55, () => build(1)); b.lod(55, 1e9, () => build(2)); });
  b.cbox('concrete', [W, H + (mono ? D * pitch * 0.5 : Math.min(W, D) * pitch * 0.5), D], [0, (H + (mono ? D * pitch * 0.5 : Math.min(W, D) * pitch * 0.5)) / 2, -D / 2]);
}

/**
 * Glass lies in the plane of its wall or behind it and the snow on the roofs, sills and ledges lies on them: neither throws a shadow. From the middle
 * distance on the small coloured parts (doors, shutters, signs, caps) do not either, and far off the chimneys neither: in the coarse shadow cascades they
 * are specks.
 */
const calm = (d: PrefabDef, mid: number, far: number): PrefabDef => ({
  ...d,
  build: (ctx, p) => {
    const r = d.build(ctx, p);
    return { ...r, parts: r.parts.map((q) => { const n = (q.material as { name?: string }).name ?? '', at = q.range?.[0] ?? 0; return !q.shadowOnly && (n === 'window' || n.startsWith('snow') || (n === 'palette' && at >= mid) || (n.startsWith('red_brick') && at >= far)) ? { ...q, castShadow: false } : q; }) };
  },
});

export const HOUSE_PREFABS = [
  castLods(calm(def('sx_house', ['Alsatian house', 'Alsas evi'], 'urban', [
    pNum('width', ['Width', 'Genişlik'], 8, 4, 18, 0.5), pNum('depth', ['Depth', 'Derinlik'], 12, 6, 18, 0.5), pNum('floors', ['Storeys', 'Kat'], 4, 2, 6), pNum('paint', ['Colour', 'Renk'], 1, 1, 12),
    pSel('roof', ['Roof', 'Çatı'], 'gable', { gable: ['Gable to the street', 'Alnı sokağa'], eaves: ['Eaves to the street', 'Saçağı sokağa'], hip: ['Half-hipped gable', 'Kırma alınlı'], mansard: ['Mansard', 'Mansart'] }),
    pSel('style', ['Style', 'Tarz'], 'timber', { timber: ['Timber frame', 'Ahşap iskelet'], studs: ['Close studs', 'Sık dikmeli'], plaster: ['Plastered townhouse', 'Sıvalı konak'], oriel: ['Timber with an oriel', 'Cumbalı ahşap'], stepped: ['Stepped gable', 'Basamaklı alın'], stone: ['Stone', 'Taş'], kammerzell: ['Carved timber', 'Oymalı ahşap'] }),
    pNum('jetty', ['Jetty', 'Çıkma'], -1, -1, 0.5, 0.01), pNum('pitch', ['Roof pitch', 'Çatı eğimi'], 0, 0, 64, 1),
    pBool('shop', ['Shop', 'Dükkân'], true), pBool('stone', ['Stone ground floor', 'Taş zemin kat'], true), pBool('loft', ['Open loft', 'Açık çatı katı'], false), pBool('water', ['On the water', 'Su kenarında'], false), pNum('foot', ['Floor over the water', 'Su üstü zemin'], 3, 0.5, 4, 0.01), pBool('xmas', ['Christmas', 'Noel süsü'], true), pSel('open', ['Open side', 'Açık yan'], 'none', { none: ['None', 'Yok'], left: ['Left', 'Sol'], right: ['Right', 'Sağ'], both: ['Both', 'İki yan'] }), pBool('display', ['Wares outside', 'Kapı önü tezgâhı'], false),
    pNum('snow', ['Snow', 'Kar'], 0.8, 0, 1, 0.05), pLit(0.4), pSeed(),
  ], house, ['old town', 'strasbourg']), 22, 85), { starts: [0, 22, 85], coarser: [1], cap: 500 }),
  castLods(calm(def('sx_row', ['Row of Alsatian houses', 'Alsas evi sırası'], 'urban', [pNum('length', ['Length', 'Uzunluk'], 24, 6, 40, 0.5), pNum('depth', ['Depth', 'Derinlik'], 12, 6, 16, 0.5), pSeed()], row, ['old town', 'strasbourg']), 30, 65), { starts: [0, 30, 65], coarser: [1], cap: 450 }),
  castLods(calm(def('sx_back', ['Courtyard building', 'Avlu binası'], 'urban', [pNum('width', ['Width', 'Genişlik'], 6, 2.5, 20, 0.5), pNum('depth', ['Depth', 'Derinlik'], 8, 2.5, 20, 0.5), pNum('floors', ['Storeys', 'Kat'], 2, 1, 4), pSel('kind', ['Kind', 'Tür'], 'wing', { wing: ['Wing', 'Kanat'], house: ['Back house', 'Arka ev'], shed: ['Shed', 'Baraka'] }), pSeed()], backHouse, ['old town', 'strasbourg']), 55, 55), { starts: [0, 25, 55], coarser: [1], cap: 380 }),
];
