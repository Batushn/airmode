// Walls, slabs, windows and the roof of the whoop house. A wall is one piece from the ground to the roof with a hole for every opening, so that
// both faces, the colliders and the reveals come from the same list.
import type { Build, P3, Surf } from '../../world/prefabs/urban/lib/build';
import { railing, wall, type Hole } from '../../world/prefabs/urban/lib/facade';
import { ceramic } from '../../world/prefabs/indoor/lib/ceramic';
import { painted } from '../../world/prefabs/indoor/lib/paint';
import { clearGlass, door, floorOf } from '../../world/prefabs/indoor/lib/room';
import { black, oak } from '../../world/prefabs/indoor/lib/small';
import { BALCONY, DECK, GAP, LAWN, LOW, OUTER, TOP, UP, WALL, WELL, X, Z, type Span } from './plan';

export type Face = 'n' | 'e' | 's' | 'w';
type Band = [y0: number, y1: number, s: Surf];
interface Cut { a: Span | readonly [number, number]; y: Span | readonly [number, number]; k?: 'open' | 'lined' | 'case' | 'door' | 'shut' | 'window'; ajar?: number; panes?: number; /** Pane that is slid away. */ gone?: number }
const YAW: Record<Face, number> = { s: 0, n: 180, e: 90, w: -90 }, SIGN: Record<Face, number> = { s: 1, n: -1, e: -1, w: 1 };

/** Runs fn in the frame of a wall whose room lies in direction `face`: x along the wall, z into the room. */
export function on(b: Build, face: Face, at: number, along: number, fn: () => void, y = 0): void { b.at(face === 's' || face === 'n' ? [along, y, at] : [at, y, along], fn, [0, YAW[face], 0]); }

interface Spec { face: Face; at: number; a: Span; t?: number; A: Band[]; B: Band[]; cuts?: Cut[]; skirtB?: boolean; /** How far the back runs past the ends (outer corners). */ ext?: Span }
function partition(b: Build, o: Spec): void {
  const t = o.t ?? WALL, mid = (o.a[0] + o.a[1]) / 2, L = o.a[1] - o.a[0], sg = SIGN[o.face], H = Math.max(...o.A.map((q) => q[1]), ...o.B.map((q) => q[1])), Y = Math.min(...o.A.map((q) => q[0]), ...o.B.map((q) => q[0])), white = b.pal('#ecebe6', 0.35);
  const cuts = (o.cuts ?? []).map((c) => ({ ...c, q: { x: sg * ((c.a[0] + c.a[1]) / 2 - mid), y: c.y[0], w: c.a[1] - c.a[0], h: c.y[1] - c.y[0] } as Hole })), holes = cuts.map((c) => c.q);
  const clip = (hs: Hole[], y0: number, y1: number): Hole[] => hs.filter((q) => q.y < y1 && q.y + q.h > y0).map((q) => ({ ...q, y: Math.max(q.y, y0), h: Math.min(q.y + q.h, y1) - Math.max(q.y, y0) }));
  on(b, o.face, o.at, mid, () => {
    for (const [y0, y1, s] of o.A) wall(b, s, L, y1 - y0, clip(holes, y0, y1), { y0 });
    const [e0, e1] = o.ext ?? [0, 0], l = sg > 0 ? e0 : e1, r = sg > 0 ? e1 : e0, w = L + l + r, shift = (r - l) / 2; // the back is wider at the corners
    b.at([shift, 0, -t], () => { for (const [y0, y1, s] of o.B) wall(b, s, w, y1 - y0, clip(holes.map((q) => ({ ...q, x: shift - q.x })), y0, y1), { y0 }); }, [0, 180, 0]);
    const xs = [...new Set([-L / 2 - l, L / 2 + r, ...holes.flatMap((q) => [q.x - q.w / 2, q.x + q.w / 2])])].sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i++) {
      const cx = (xs[i]! + xs[i + 1]!) / 2, dx = xs[i + 1]! - xs[i]!; if (dx < 1e-3) continue; let y = Y;
      for (const q of [...holes.filter((k) => Math.abs(cx - k.x) < k.w / 2).sort((p, k) => p.y - k.y), { y: H, h: 0 }]) { if (q.y - y > 1e-3) b.cbox('white', [dx, q.y - y, t], [cx, (y + q.y) / 2, -t / 2]); y = q.y + q.h; }
    }
    const skirts = (hs: Hole[], y: number): void => { let x = -L / 2; for (const q of [...hs.filter((k) => Math.abs(k.y - y) < 0.06).sort((p, k) => p.x - k.x), { x: L / 2 + 1, w: 2, y, h: 0 }]) { const e = Math.min(L / 2, q.x - q.w / 2 - 0.05); if (e - x > 0.03) b.box(white, [e - x, 0.085, 0.015], [(x + e) / 2, y + 0.0425, 0.0075], { bevel: 0.005 }); x = q.x + q.w / 2 + 0.05; } };
    const floors = (bands: Band[]): number[] => [0, UP].filter((y) => bands.some((q) => Math.abs(q[0] - y) < 0.01));
    for (const y of floors(o.A)) skirts(holes, y); if (o.skirtB) b.at([0, 0, -t], () => { for (const y of floors(o.B)) skirts(holes.map((q) => ({ ...q, x: -q.x })), y); }, [0, 180, 0]);
    for (const { q, k = 'open', ...c } of cuts) {
      const x0 = q.x - q.w / 2, x1 = q.x + q.w / 2, y0 = q.y, y1 = q.y + q.h, R = painted(b, '#f2efe8');
      if (k === 'lined') { for (const g of [-1, 1]) b.box(oak(b), [0.03, q.h, t + 0.05], [q.x + g * (q.w / 2 - 0.013), y0 + q.h / 2, -t / 2], { bevel: 0.004, grain: 1 }); b.box(oak(b), [q.w, 0.03, t + 0.05], [q.x, y1 - 0.013, -t / 2], { bevel: 0.004 }); if (y0 > 0.1 && Math.abs(y0 - UP) > 0.1) b.box(oak(b), [q.w + 0.06, 0.034, t + 0.09], [q.x, y0 + 0.01, -t / 2], { bevel: 0.007 }); }
      else { b.quad(R, [x1, y1, 0], [x0, y1, 0], [x0, y1, -t], [x1, y1, -t], { tone: 0.86 }); b.quad(R, [x0, y1, 0], [x0, y0, 0], [x0, y0, -t], [x0, y1, -t], { tone: 0.94 }); b.quad(R, [x1, y0, 0], [x1, y1, 0], [x1, y1, -t], [x1, y0, -t], { tone: 0.94 }); if (y0 > 0.1) b.quad(R, [x0, y0, 0], [x1, y0, 0], [x1, y0, -t], [x0, y0, -t]); }
      if (k === 'door' || k === 'case' || k === 'shut') { b.at([0, y0, 0], () => door(b, { ...q, y: 0 }, t, { ajar: c.ajar ?? (k === 'shut' ? 0 : 96), leaf: k === 'shut' ? b.pal('#35503f', 0.4) : white, frame: white, leafOn: k !== 'case' })); if (k === 'case') b.opening([q.x, y0 + q.h / 2, -t / 2], [q.w - 0.1, q.h - 0.1]); }
      else if (k === 'window') glazing(b, q, t, c.panes ?? 2, c.gone);
      else b.opening([q.x, y0 + q.h / 2, -t / 2], [q.w - 0.06, q.h - 0.06]);
    }
  });
}

/** Window or sliding door in slim dark frames; a pane that is slid away stands behind its neighbour. */
function glazing(b: Build, q: Hole, t: number, n: number, gone?: number): void {
  const F = b.pal('#2b2d2f', 0.42, 0.2), gl = clearGlass(b), z = -t * 0.62, low = Math.min(q.y, Math.abs(q.y - UP)) < 0.1, cy = q.y + q.h / 2, sw = (q.w - 0.08) / n, bar = 0.05;
  b.frame(F, q.w, q.h, 0.05, 0.08, [q.x, cy, z - 0.02], { back: true });
  for (const [dx, w] of [[-q.w / 2 + 0.025, 0.05], [q.w / 2 - 0.025, 0.05]] as Span[]) b.cbox('metal', [w, q.h, 0.08], [q.x + dx, cy, z + 0.02]); b.cbox('metal', [q.w, 0.05, 0.08], [q.x, q.y + q.h - 0.025, z + 0.02]);
  for (let i = 0; i < n; i++) {
    const away = i === gone, k = away ? (i + 1 < n ? i + 1 : i - 1) : i, x = q.x - q.w / 2 + 0.04 + (k + 0.5) * sw, zz = z + (away ? 0.05 : i % 2 ? 0.012 : 0);
    b.frame(F, sw - 0.004, q.h - 0.08, bar, 0.045, [x, cy, zz], { outer: true, back: true, bottom: low ? 0.09 : bar });
    b.shadow(false, () => { b.plane(gl, sw - 2 * bar, q.h - 0.08 - bar * 2, [x, cy, zz + 0.022]); b.plane(gl, sw - 2 * bar, q.h - 0.08 - bar * 2, [x, cy, zz + 0.02], [0, 180, 0]); });
    b.cbox('glass', [sw, q.h - 0.06, 0.03], [x, cy, zz + 0.02]);
    if (low) b.box(b.pal('#8c8f90', 0.3, 0.9), [0.018, 0.34, 0.028], [x + (i % 2 ? -1 : 1) * (sw / 2 - 0.03), q.y + 1.0, zz + 0.062], { bevel: 0.006 });
    if (away) b.opening([q.x - q.w / 2 + 0.04 + (i + 0.5) * sw, cy, z], [sw - 0.1, q.h - 0.16]);
  }
  if (low) b.box(b.pal('#6f7274', 0.35, 0.85), [q.w, 0.02, t], [q.x, q.y - 0.008, -t / 2], { bevel: 0.004, c: 'metal' });
  else { b.box(oak(b), [q.w + 0.1, 0.03, t * 0.62 + 0.1], [q.x, q.y - 0.012, 0.09 - t * 0.31], { bevel: 0.008, c: 'wood' }); b.box(F, [q.w + 0.06, 0.02, t * 0.38 + 0.04], [q.x, q.y - 0.008, -t * 0.81 - 0.02], { bevel: 0.004 }); }
}

const RAIL = { r: 0.016, gap: 0.105 } as const;
export function shell(b: Build): void {
  const P = (c: string): Surf => painted(b, c), white = P('#f1eee6'), warm = P('#e9e1d2'), clay = P('#b9785a'), ink = P('#33404d'), sage = P('#a3ae92'), honey = P('#e0bd78'), blue = P('#8199ad'), tile = ceramic(b, '#e9e6dc', 'metro'), green = ceramic(b, '#5f8a7b', 'square'), block = ceramic(b, '#d9d6cc', 'block');
  const render = b.tex('white_plaster_02', { tint: '#fbf7ee' }), larch = b.tuv('raw_plank_wall', { tint: '#c9a47c' }), base = LAWN - 0.4, split = 2.86, roof = 5.78;
  const G = (s: Surf): Band[] => [[0, LOW, s]], U = (s: Surf): Band[] => [[UP, TOP, s]], both = (g: Surf, u: Surf): Band[] => [...G(g), ...U(u)], out: Band[] = [[base, split, render], [split, roof, larch]], bath: Band[] = [[UP, UP + 1.2, green], [UP + 1.2, TOP, white]];
  // ── outer walls
  partition(b, { face: 'e', at: X.w, a: [Z.n, Z.mid], t: OUTER, A: both(ink, honey), B: out, ext: [OUTER, 0], cuts: [{ a: [-3.95, -2.75], y: [1.0, 2.15], k: 'window' }, { a: [-2.75, -1.45], y: [3.9, 5.15], k: 'window' }] });
  partition(b, { face: 'e', at: X.w, a: [Z.mid, Z.s], t: OUTER, A: [[0, TOP, clay]], B: out, ext: [0, OUTER] });
  partition(b, { face: 'n', at: Z.s, a: [X.w, X.mid], t: OUTER, A: [[0, TOP, warm]], B: out, ext: [OUTER, 0], cuts: [{ ...GAP.terrace, k: 'window', panes: 4, gone: 2 }, { a: GAP.terrace.a, y: [2.98, 5.42], k: 'window', panes: 4 }] });
  partition(b, { face: 'n', at: Z.s, a: [X.mid, X.e], t: OUTER, A: both(white, white), B: out, ext: [0, OUTER], cuts: [{ a: [0.55, 2.75], y: [0.72, 2.3], k: 'window', panes: 2 }, { ...GAP.kitchenSlide, k: 'window', gone: 0 }, { ...GAP.balcony, k: 'window', gone: 0 }, { a: [4.0, 5.8], y: [3.9, 5.12], k: 'window' }] });
  partition(b, { face: 'w', at: X.e, a: [Z.mid, Z.s], t: OUTER, A: [[0, 0.9, white], [0.9, 1.5, tile], [1.5, LOW, white], ...U(blue)], B: out, ext: [0, OUTER], cuts: [{ a: [0.5, 2.4], y: [1.22, 2.3], k: 'window' }] });
  partition(b, { face: 'w', at: X.e, a: [Z.n, Z.mid], t: OUTER, A: [...G(block), ...bath], B: out, ext: [OUTER, 0], cuts: [{ a: [-3.0, -1.9], y: [1.3, 2.2], k: 'window' }] });
  partition(b, { face: 's', at: Z.n, a: [X.w, X.den], t: OUTER, A: both(ink, honey), B: out, ext: [OUTER, 0] });
  partition(b, { face: 's', at: Z.n, a: [X.den, X.east], t: OUTER, A: both(white, white), B: out, cuts: [{ a: [1.82, 2.68], y: [0, 2.08], k: 'shut' }, { a: [-1.5, 0.5], y: [3.95, 5.2], k: 'window' }] });
  partition(b, { face: 's', at: Z.n, a: [X.east, X.e], t: OUTER, A: [...G(block), ...bath], B: out, ext: [0, OUTER], cuts: [{ a: [4.9, 6.0], y: [4.35, 5.25], k: 'window' }] });
  // ── inner walls
  const h = WALL / 2;
  partition(b, { face: 's', at: Z.mid + h, a: [X.w, X.den], A: [[0, TOP, warm]], B: both(ink, honey), skirtB: true, cuts: [{ ...GAP.hatch, k: 'lined' }, { ...GAP.kidsWindow, k: 'lined' }] });
  partition(b, { face: 's', at: Z.mid + h, a: [X.den, X.mid], A: [[0, TOP, warm]], B: both(white, white), skirtB: true, cuts: [{ ...GAP.arch, k: 'lined' }, GAP.gallery] });
  partition(b, { face: 's', at: Z.mid + h, a: [X.mid, X.east], A: both(white, white), B: both(white, white), skirtB: true, cuts: [{ ...GAP.hallKitchen, k: 'case' }, { ...GAP.bedroomDoor, k: 'door' }] });
  partition(b, { face: 's', at: Z.mid + h, a: [X.east, X.e], A: both(white, white), B: [...G(block), ...bath], cuts: [{ ...GAP.workshopKitchen, k: 'case' }, { ...GAP.bathBedroom, k: 'case' }] });
  partition(b, { face: 'w', at: X.den - h, a: [Z.n, Z.mid - h], A: both(ink, honey), B: both(white, white), skirtB: true, cuts: [{ ...GAP.denDoor, k: 'door' }, { ...GAP.kidsDoor, k: 'door' }] });
  partition(b, { face: 'e', at: X.east + h, a: [Z.n, Z.mid - h], A: [...G(block), ...bath], B: both(sage, white), skirtB: true, cuts: [{ ...GAP.workshopHall, k: 'case' }, { ...GAP.bathDoor, k: 'door', ajar: 100 }] });
  partition(b, { face: 'w', at: X.mid - h, a: [Z.mid + h, Z.s], A: [[0, TOP, warm]], B: both(sage, blue), skirtB: true, cuts: [{ ...GAP.kitchen, k: 'lined' }, { ...GAP.divider, k: 'lined' }, { ...GAP.bedroomWindow, k: 'lined' }] });
  // ── floors and ceilings: [x0, x1, z0, z1]
  type Rect = [number, number, number, number];
  const ceiling = P('#f5f3ed'), up = (k: string, r: Rect, y: number): void => { const { floor, floorC } = floorOf(b, k), [x0, x1, z0, z1] = r; b.quad(floor, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], { uv: [x0, z1, x1, z1, x1, z0, x0, z0] }); b.cbox(floorC ?? 'wood', [x1 - x0, 0.14, z1 - z0], [(x0 + x1) / 2, y - 0.07, (z0 + z1) / 2]); };
  const down = ([x0, x1, z0, z1]: Rect, y: number): void => { b.quad(ceiling, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]); b.cbox('white', [x1 - x0, 0.12, z1 - z0], [(x0 + x1) / 2, y + 0.06, (z0 + z1) / 2]); };
  const den: Rect = [X.w, X.den, Z.n, Z.mid], hall: Rect = [X.den, X.east, Z.n, Z.mid], shop: Rect = [X.east, X.e, Z.n, Z.mid], living: Rect = [X.w, X.mid, Z.mid, Z.s], kitchen: Rect = [X.mid, X.e, Z.mid, Z.s];
  up('laminate', den, 0); up('parquet', hall, 0); up('concrete', shop, 0); up('parquet', living, 0); up('tiles', kitchen, 0);
  const landing: Rect[] = [[X.den, X.east, WELL.z1, Z.mid], [X.den, WELL.x0, Z.n, WELL.z1], [WELL.x1, X.east, Z.n, WELL.z1]];
  for (const r of [den, kitchen, ...landing]) up('laminate', r, UP); up('terrazzo', shop, UP);
  for (const r of [den, shop, kitchen, ...landing]) down(r, LOW); for (const r of [den, hall, shop, living, kitchen]) down(r, TOP);
  const edge: [P3, P3][] = [[[WELL.x0, 0, WELL.z1], [WELL.x1, 0, WELL.z1]], [[WELL.x0, 0, Z.n], [WELL.x0, 0, WELL.z1]], [[WELL.x1, 0, WELL.z1], [WELL.x1, 0, Z.n]]]; // sides of the stairwell
  for (const [p, q] of edge) for (const [y0, y1, s] of [[LOW, UP - 0.03, white], [UP - 0.03, UP, oak(b)]] as [number, number, Surf][]) b.quad(s, [q[0], y0, q[2]], [p[0], y0, p[2]], [p[0], y1, p[2]], [q[0], y1, q[2]]);
  // ── railings
  const steel = b.pal('#1e2022', 0.45, 0.3), rail = (pts: P3[]): void => { railing(b, steel, pts, 0.93, RAIL); for (let i = 0; i + 1 < pts.length; i++) { const p = pts[i]!, q = pts[i + 1]!; b.box(oak(b), [Math.abs(q[0] - p[0]) + 0.05, 0.035, Math.abs(q[2] - p[2]) + 0.05], [(p[0] + q[0]) / 2, p[1] + 0.955, (p[2] + q[2]) / 2], { bevel: 0.008, c: 'wood' }); } };
  rail([[GAP.gallery.a[0], UP, Z.mid], [GAP.gallery.a[1], UP, Z.mid]]);
  rail([[WELL.x0 - 0.03, UP, Z.n + 0.03], [WELL.x0 - 0.03, UP, WELL.z1 + 0.03], [WELL.x1 - 0.1, UP, WELL.z1 + 0.03]]);
  // ── balcony, roof, deck
  const { x0, x1, z } = BALCONY, front = Z.s + OUTER, deckS = b.tuv('weathered_planks', { tint: '#e8d8c4' }), dark = b.pal('#2b2d2f', 0.5, 0.2);
  b.box(render, [x1 - x0, 0.2, z - front], [(x0 + x1) / 2, UP - 0.12, (z + front) / 2], { c: 'concrete' }); boards(b, deckS, x0 + 0.02, x1 - 0.02, front, z - 0.02, UP);
  rail([[x0 + 0.04, UP, front + 0.02], [x0 + 0.04, UP, z - 0.05], [x1 - 0.04, UP, z - 0.05], [x1 - 0.04, UP, front + 0.02]]); for (const x of [x0 + 0.1, x1 - 0.1]) b.box(dark, [0.09, UP - 0.22, 0.09], [x, (UP - 0.22) / 2, z - 0.12], { bevel: 0.006, c: 'metal' });
  b.box(dark, [14.0, 0.24, 11.1], [0, roof + 0.12, 0.35], { bevel: 0.01, c: 'metal' }); b.box(larch, [13.9, 0.02, 11.0], [0, roof - 0.012, 0.35], { grain: 2 }); b.box(b.pal('#4a4c4e', 0.95), [13.6, 0.02, 10.7], [0, roof + 0.245, 0.35]);
  b.box(render, [0.7, 1.0, 0.7], [-5.6, roof + 0.7, -3.2], { c: 'concrete' }); b.box(dark, [0.82, 0.05, 0.82], [-5.6, roof + 1.22, -3.2], { bevel: 0.01, c: 'metal' });
  const D = DECK; b.box(dark, [D.x1 - D.x0, 0.12, D.z - front], [(D.x0 + D.x1) / 2, LAWN + 0.03, (D.z + front) / 2]); boards(b, deckS, D.x0, D.x1, front, D.z, -0.02);
  b.cbox('wood', [D.x1 - D.x0, 0.4, D.z - front], [(D.x0 + D.x1) / 2, -0.22, (D.z + front) / 2]);
  const slab = b.tex('concrete_wall_008'); for (let i = 0; i < 6; i++) b.box(slab, [1.5, 0.1, 0.76], [2.25, LAWN - 0.01, Z.n - OUTER - 1.32 - i * 0.82], { bevel: 0.008, c: 'concrete' }); b.box(slab, [1.5, 0.15, 0.9], [2.25, -0.09, Z.n - OUTER - 0.45], { bevel: 0.01, c: 'concrete' }); b.box(dark, [1.5, 0.06, 1.0], [2.25, 2.42, Z.n - OUTER - 0.5], { bevel: 0.006, c: 'metal' });
}
/** Boards along x with open joints. */
function boards(b: Build, s: Surf, x0: number, x1: number, z0: number, z1: number, y: number): void {
  const n = Math.round((z1 - z0) / 0.145), w = (z1 - z0) / n; for (let i = 0; i < n; i++) b.box(s, [x1 - x0, 0.022, w - 0.006], [(x0 + x1) / 2, y - 0.011, z0 + (i + 0.5) * w], { grain: 0, tone: 0.82 + b.rng() * 0.18, skip: 'y' });
}
