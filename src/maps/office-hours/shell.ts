// Structure of the floor: slabs, partitions, glass, the suspended ceiling with its void, the front of the tower and the city around it.
import type { SurfaceMaterial } from '../../sim/gen';
import { arcPts, type Build, type P2, type P3, type Surf } from '../../world/prefabs/urban/lib/build';
import { railing } from '../../world/prefabs/urban/lib/facade';
import { mulberry } from '../../world/prefabs/urban/lib/palette';
import { ceramic } from '../../world/prefabs/indoor/lib/ceramic';
import { painted } from '../../world/prefabs/indoor/lib/paint';
import { clearGlass, door, floorOf } from '../../world/prefabs/indoor/lib/room';
import { black, steel } from '../../world/prefabs/indoor/lib/small';
import { cableTray } from '../../world/prefabs/indoor/lib/work';
import { BEAM, BEAMS, BOX, BOX_MID, CEIL, GAP, OPEN_TILES, PRINT_TILES, SLAB, STREET, X, Z, type TileField } from './plan';

type Range = readonly [number, number];
interface Cut { a: Range; y: Range }
/** Runs fn in a frame whose x axis leads from a to c. The hidden side of z depends on the direction: walls are symmetric. */
export function along(b: Build, a: P2, c: P2, fn: (L: number) => void): void { b.at([a[0], 0, a[1]], () => fn(Math.hypot(c[0] - a[0], c[1] - a[1])), [0, (Math.atan2(-(c[1] - a[1]), c[0] - a[0]) * 180) / Math.PI, 0]); }
/** Local range of an opening that is given in world coordinates of the axis the wall runs along. */
const local = (g: Cut, from: number, to: number): Cut => { const s = Math.sign(to - from), p = (g.a[0] - from) * s, q = (g.a[1] - from) * s; return { a: [Math.min(p, q), Math.max(p, q)], y: g.y }; };

/** Plasterboard wall as boxes around its openings, so that what is seen and what is hit are the same thing. */
function wallRun(b: Build, s: Surf, a: P2, c: P2, t: number, y0: number, y1: number, cuts: Cut[] = [], o: { skirt?: boolean; c?: SurfaceMaterial; trim?: Surf } = {}): void {
  along(b, a, c, (L) => {
    const xs = [...new Set([0, L, ...cuts.flatMap((q) => [q.a[0], q.a[1]])])].sort((p, q) => p - q), skirt = b.pal('#2a2c30', 0.5);
    for (let i = 0; i + 1 < xs.length; i++) {
      const x0 = xs[i]!, x1 = xs[i + 1]!, cx = (x0 + x1) / 2; if (x1 - x0 < 1e-3) continue; let y = y0;
      for (const q of [...cuts.filter((k) => cx > k.a[0] && cx < k.a[1]).sort((p, k) => p.y[0] - k.y[0]), { a: [0, 0], y: [y1, y1] } as Cut]) { if (q.y[0] - y > 1e-3) b.box(s, [x1 - x0, q.y[0] - y, t], [cx, (y + q.y[0]) / 2, 0], { c: o.c ?? 'white' }); y = q.y[1]; }
      if (o.skirt !== false && y0 === 0 && !cuts.some((k) => cx > k.a[0] && cx < k.a[1] && k.y[0] < 0.05)) for (const g of [-1, 1]) b.box(skirt, [x1 - x0, 0.09, 0.012], [cx, 0.045, g * (t / 2 + 0.006)], { bevel: 0.003 });
    }
    const T = o.trim ?? b.pal('#33363b', 0.4, 0.4); for (const q of cuts) { const w = q.a[1] - q.a[0], cx = (q.a[0] + q.a[1]) / 2, h = q.y[1] - q.y[0]; for (const g of [-1, 1]) b.box(T, [0.035, h, t + 0.03], [cx + g * (w / 2 - 0.0175), (q.y[0] + q.y[1]) / 2, 0], { bevel: 0.004 }); b.box(T, [w, 0.035, t + 0.03], [cx, q.y[1] - 0.0175, 0], { bevel: 0.004 }); if (q.y[0] > 0.1) b.box(T, [w + 0.04, 0.035, t + 0.08], [cx, q.y[0] + 0.0175, 0], { bevel: 0.005 }); }
  });
}

/** Panes between slim posts. Doors are openings in it; the leaf of a door stands open against the next pane. */
export function glazed(b: Build, a: P2, c: P2, y0: number, y1: number, o: { doors?: (Cut & { leaf?: number })[]; step?: number; frame: Surf; depth?: number; transom?: number; frost?: boolean; t?: number }): void {
  const F = o.frame, gl = clearGlass(b), d = o.depth ?? 0.06, t = o.t ?? 0.045; along(b, a, c, (L) => {
    const doors = o.doors ?? [], xs: number[] = [0, L, ...doors.flatMap((q) => [q.a[0], q.a[1]])].sort((p, q) => p - q), posts: number[] = [];
    for (let i = 0; i + 1 < xs.length; i++) { const x0 = xs[i]!, x1 = xs[i + 1]!, isDoor = doors.some((q) => (x0 + x1) / 2 > q.a[0] && (x0 + x1) / 2 < q.a[1]), n = isDoor ? 1 : Math.max(1, Math.round((x1 - x0) / (o.step ?? 1.1))); for (let k = 0; k < n; k++) posts.push(x0 + ((x1 - x0) * k) / n); } posts.push(L);
    b.box(F, [L, 0.06, d], [L / 2, y1 - 0.03, 0], { bevel: 0.004, c: 'metal' });
    for (let i = 0; i < posts.length; i++) {
      const x = posts[i]!, e = posts[i + 1]; b.box(F, [t, y1 - y0, d], [Math.min(L - t / 2, Math.max(t / 2, x)), (y0 + y1) / 2, 0], { bevel: 0.004, c: 'metal', grain: 1 }); if (e === undefined) continue;
      const w = e - x, cx = (x + e) / 2, q = doors.find((k) => cx > k.a[0] && cx < k.a[1]), top = q ? q.y[1] : o.transom, pane = (h0: number, h1: number): void => { if (h1 - h0 < 0.08) return; b.shadow(false, () => b.plane({ ...gl }, w - t, h1 - h0, [cx, (h0 + h1) / 2, 0])); b.cbox('glass', [w, h1 - h0, 0.02], [cx, (h0 + h1) / 2, 0]); };
      if (top) b.box(F, [w, 0.05, d * 0.9], [cx, top + 0.025, 0], { bevel: 0.004, c: 'metal' }); if (top) pane(top + 0.05, y1 - 0.06); if (q) continue;
      b.box(F, [w, 0.05, d], [cx, y0 + 0.025, 0], { bevel: 0.004, c: 'metal' }); pane(y0 + 0.05, top ?? y1 - 0.06); if (o.frost) b.shadow(false, () => { for (let k = 0; k < 2; k++) b.box(b.pal('#d5dad8', 0.7), [w - t - 0.02, k ? 0.016 : 0.055, 0.002], [cx, k ? 1.14 : 1.08, 0.003], { skip: 'xXyY' }); });
    }
    for (const q of doors) if (q.leaf) { const w = q.a[1] - q.a[0] - 0.05, h = q.y[1] - 0.03; b.at([q.leaf > 0 ? q.a[0] : q.a[1], 0, d / 2], () => { const x = (q.leaf! > 0 ? 1 : -1) * w / 2; b.frame(F, w, h, 0.045, 0.034, [x, h / 2 + 0.01, 0], { outer: true, back: true }); b.shadow(false, () => b.plane(gl, w - 0.09, h - 0.09, [x, h / 2 + 0.01, 0.017])); b.cbox('glass', [w, h, 0.034], [x, h / 2, 0.017]); b.tube(steel(b), [[x * 1.82, 0.8, 0.075], [x * 1.82, 1.4, 0.075]], 0.011, { seg: 8 }); }, [0, (q.leaf > 0 ? -1 : 1) * 86, 0]); }
  });
}

/** Mineral fibre tiles in their grid. Missing tiles are real holes into the void. */
function tiles(b: Build, f: TileField): void {
  const sx = f.w / f.nx, sz = f.d / f.nz, m = b.pal('#d9d9d5', 0.45, 0.3), t = painted(b, '#e6e4dc'), r = mulberry(f.nx * 7), gone = (i: number, j: number): boolean => f.holes.some(([a, c, e, g]) => i >= a && i < c && j >= e && j < g), y = CEIL;
  for (let i = 0; i <= f.nx; i++) b.box(m, [0.024, 0.03, f.d], [f.x0 + i * sx, y + 0.015, f.z0 + f.d / 2]); for (let j = 0; j <= f.nz; j++) b.box(m, [f.w, 0.029, 0.024], [f.x0 + f.w / 2, y + 0.0155, f.z0 + j * sz]);
  for (let i = 0; i < f.nx; i++) {
    for (let j = 0; j < f.nz; j++) {
      if (gone(i, j)) continue; const x0 = f.x0 + i * sx, x1 = x0 + sx, z0 = f.z0 + j * sz, z1 = z0 + sz, lamp = f.lamps.find(([a, c]) => a === i && c === j), k = lamp?.[2] ?? 0, tone = 0.88 + r() * 0.12;
      b.quad(lamp ? b.pal('#f0f0ea', 0.35, 0, k ? { color: '#fff0da', k: 2.2 + k * 3.5 } : undefined) : t, [x0, y + 0.012, z0], [x1, y + 0.012, z0], [x1, y + 0.012, z1], [x0, y + 0.012, z1], { tone: lamp ? 1 : tone });
      b.quad(b.pal('#8b8a83', 0.95), [x0, y + 0.028, z1], [x1, y + 0.028, z1], [x1, y + 0.028, z0], [x0, y + 0.028, z0], { tone });
      if (k) b.light({ type: 'point', pos: [(x0 + x1) / 2, y - 0.22, (z0 + z1) / 2], color: '#ffe9cd', intensity: 4.4 * k, range: 9, bake: true });
    }
    let j0 = 0; for (let j = 0; j <= f.nz; j++) if (j === f.nz || gone(i, j)) { if (j > j0) b.cbox('white', [sx, 0.03, (j - j0) * sz], [f.x0 + (i + 0.5) * sx, y + 0.015, f.z0 + ((j0 + j) / 2) * sz]); j0 = j + 1; }
  }
}

/** Spiral duct along a line with a joint every 1.4 m. */
function duct(b: Build, a: P3, c: P3, r: number): void {
  const m = b.pal('#a9adb0', 0.34, 0.85), L = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), n = Math.max(1, Math.round(L / 1.4)), alongX = Math.abs(c[0] - a[0]) > Math.abs(c[2] - a[2]), rot: P3 = alongX ? [0, 0, 90] : [90, 0, 0], at = (t: number): P3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t];
  b.cyl(m, r, L, at(0.5), { rot, seg: 28, c: 'metal' }); for (let i = 0; i <= n; i++) b.cyl(m, r + 0.012, 0.05, at(i / n), { rot, seg: 28, bevel: 0.008 }); for (let i = 0; i < n; i++) { const p = at((i + 0.5) / n), top = SLAB - p[1] - r; b.cyl(m, 0.004, top, [p[0], p[1] + r + top / 2, p[2]], { seg: 5 }); }
}

export function structure(b: Build): void {
  const white = painted(b, '#e4e0d6'), ink = painted(b, '#3a4854'), clay = painted(b, '#b26a48'), slab = b.tex('concrete_slab_wall', { tint: '#c9ccd0' }), bronze = b.pal('#23262a', 0.38, 0.5), amber = b.pal('#e2a02a', 0.35, 0.2);
  const carpet = b.tuv('dirty_carpet', { tint: '#dfe6ee' }), lane = b.tuv('dirty_carpet', { tint: '#7f8894' }), poured = b.tex('concrete_floor_worn_001', { tint: '#f4f0e8', roughness: 0.6 }), t = 0.14, h = t / 2;
  // ── floors
  const flat = (s: Surf, x0: number, x1: number, z0: number, z1: number, y = 0): void => b.quad(s, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], { uv: [x0, z1, x1, z1, x1, z0, x0, z0] });
  flat(floorOf(b, 'terrazzo').floor, X.w, X.print, Z.n - 1.6, Z.rooms); flat(floorOf(b, 'rubber').floor, X.print, X.open, Z.n, Z.rooms); flat(poured, X.w, X.open, Z.rooms, Z.s); flat(carpet, X.open, X.server, Z.n, Z.server); flat(carpet, X.open, X.e, Z.server, Z.s); flat(ceramic(b, '#a7acb2', 'slab'), X.server, X.e, Z.n, Z.server);
  const line = b.pal('#e2a02a', 0.8); // lanes in the carpet: they lead through the office like a track
  const laneX = (x0: number, x1: number, z0: number, z1: number): void => { flat(lane, x0, x1, z0, z1, 0.003); for (const z of [z0, z1]) flat(line, x0, x1, z - 0.025, z + 0.025, 0.0045); };
  laneX(X.open, X.e, 2.72, 3.88); laneX(X.open, X.e, -2.2, -0.95); laneX(X.open, X.server, -8.85, -7.35);
  b.cbox('fabric', [X.e - X.open, 0.2, Z.s - Z.n], [(X.e + X.open) / 2, -0.1, 0]); b.cbox('concrete', [X.open - X.w, 0.2, Z.s - Z.n + 1.6], [(X.w + X.open) / 2, -0.1, -0.8]);
  b.box(b.pal('#8f9294', 0.3, 0.9), [0.05, 0.008, Z.s - Z.rooms], [X.open, 0.004, (Z.s + Z.rooms) / 2], { bevel: 0.002 });
  // ── slab and beams above
  b.quad(slab, [X.w, SLAB, Z.n], [X.e, SLAB, Z.n], [X.e, SLAB, Z.s], [X.w, SLAB, Z.s]); b.cbox('concrete', [X.e - X.w + 0.4, 0.2, Z.s - Z.n + 0.4], [0, SLAB + 0.1, 0]);
  for (const x of BEAMS) b.box(slab, [0.32, SLAB - BEAM, Z.s - Z.n], [x, (SLAB + BEAM) / 2, 0], { c: 'concrete', skip: 'Y' }); for (const z of [-5.75, 4.4]) b.box(slab, [X.e - X.w, 0.22, 0.26], [0, SLAB - 0.11, z], { c: 'concrete', skip: 'Y' });
  for (const [x, z] of [[-9.5, 4.4], [-4, 8.15]] as P2[]) { b.cyl(slab, 0.24, SLAB, [x, SLAB / 2, z], { seg: 32, c: 'concrete' }); b.cyl(amber, 0.243, 0.1, [x, 1.25, z], { seg: 32, caps: 0 }); b.cyl(b.pal('#2a2c30', 0.5), 0.25, 0.1, [x, 0.05, z], { seg: 32 }); }
  // ── outer walls: the core in the north, glass on the other sides
  const lift = local(GAP.lift, X.w, X.e); wallRun(b, white, [X.w, Z.n - 0.1], [X.e, Z.n - 0.1], 0.2, 0, SLAB, [lift], { c: 'concrete' });
  wallRun(b, clay, [X.w - 0.1, Z.n - 0.2], [X.w - 0.1, Z.rooms], 0.2, 0, SLAB, [], { c: 'concrete' }); wallRun(b, white, [X.e + 0.1, Z.n - 0.2], [X.e + 0.1, Z.server], 0.2, 0, SLAB, [], { c: 'concrete' });
  const tw = local(GAP.terraceWest, X.w, X.e), te = local(GAP.terraceEast, X.w, X.e), G = { frame: bronze, step: 1.5, depth: 0.14, t: 0.06, transom: 2.6 };
  glazed(b, [X.w, Z.s], [X.e, Z.s], 0, SLAB - 0.25, { ...G, doors: [tw, te] }); glazed(b, [X.w, Z.rooms], [X.w, Z.s], 0, SLAB - 0.25, G); glazed(b, [X.e, Z.server], [X.e, Z.s], 0, SLAB - 0.25, G);
  for (const [a, c] of [[[X.w, Z.s], [X.e, Z.s]], [[X.w, Z.rooms], [X.w, Z.s]], [[X.e, Z.server], [X.e, Z.s]]] as [P2, P2][]) along(b, a, c, (L) => b.box(slab, [L, 0.27, 0.3], [L / 2, SLAB - 0.12, 0], { c: 'concrete' }));
  // Sliding leaves behind their neighbours
  for (const q of [GAP.terraceWest, GAP.terraceEast]) { const w = q.a[1] - q.a[0], x = q.a[0] - w / 2 - 0.05; b.at([x, 0, Z.s - 0.13], () => { b.frame(bronze, w, 2.55, 0.07, 0.05, [0, 1.29, -0.025], { outer: true, back: true }); b.shadow(false, () => b.plane(clearGlass(b), w - 0.14, 2.4, [0, 1.29, 0])); b.cbox('glass', [w, 2.55, 0.04], [0, 1.29, 0]); b.box(steel(b), [0.02, 0.5, 0.05], [w / 2 - 0.035, 1.05, -0.05], { bevel: 0.004 }); }); b.box(b.pal('#7d8184', 0.35, 0.8), [w, 0.012, 0.16], [(q.a[0] + q.a[1]) / 2, 0.004, Z.s], { bevel: 0.003 }); }
  // ── partitions
  wallRun(b, white, [X.w, Z.rooms], [X.open, Z.rooms], t, 0, SLAB, [local(GAP.lobby, X.w, X.open)]); wallRun(b, white, [X.print, Z.n], [X.print, Z.rooms - h], t, 0, SLAB, [local(GAP.hatch, Z.n, Z.rooms)]); wallRun(b, ink, [X.open, Z.n], [X.open, Z.rooms + h], t, 0, CEIL, [local(GAP.print, Z.n, Z.rooms)]);
  wallRun(b, ink, [X.server, Z.n], [X.server, Z.server - h], t, 0, SLAB, [local(GAP.serverWest, Z.n, Z.server)]); wallRun(b, ink, [X.server - h, Z.server], [X.e, Z.server], t, 0, SLAB, [local(GAP.serverSouth, X.server - h, X.e), local(GAP.serverWindow, X.server - h, X.e), local(GAP.transit, X.server - h, X.e)]);
  glazed(b, [GAP.serverWindow.a[0] + 0.03, Z.server], [GAP.serverWindow.a[1] - 0.03, Z.server], GAP.serverWindow.y[0] + 0.035, GAP.serverWindow.y[1] - 0.03, { frame: bronze, step: 1.4 });
  for (const [at, yaw, x] of [[[X.open + h, 0, -8.2], 90, 0], [[X.server - h, 0, -8.2], -90, 0]] as [P3, number, number][]) b.at(at, () => door(b, { x, y: 0, w: 1.08, h: 2.12 }, t, { ajar: 97, leaf: b.pal('#cfae7a', 0.45), frame: b.pal('#33363b', 0.4, 0.4), leafOn: yaw > 0, glazed: true }), [0, yaw, 0]);
  // Lobby has a lower ceiling of its own
  b.quad(painted(b, '#2f3338'), [X.w, 2.7, Z.n], [X.print, 2.7, Z.n], [X.print, 2.7, Z.rooms], [X.w, 2.7, Z.rooms]); b.cbox('white', [X.print - X.w, 0.08, Z.rooms - Z.n], [(X.w + X.print) / 2, 2.74, (Z.n + Z.rooms) / 2]);
  // ── the glass box: amber frame, doors on all four sides
  const D = BOX.door / 2, dz = (z0: number): Cut & { leaf?: number } => ({ a: [Math.abs(BOX_MID.z - z0) - D, Math.abs(BOX_MID.z - z0) + D], y: [0, 2.12] }), dx: Cut = { a: [BOX_MID.x - BOX.x0 - D, BOX_MID.x - BOX.x0 + D], y: [0, 2.12] }, B = { frame: amber, step: 1.05, depth: 0.07, frost: true, t: 0.055 };
  glazed(b, [BOX.x0, BOX.z1], [BOX.x0, BOX.z0], 0, CEIL, { ...B, doors: [{ ...dz(BOX.z1), leaf: -1 }] }); glazed(b, [BOX.x1, BOX.z0], [BOX.x1, BOX.z1], 0, CEIL, { ...B, doors: [{ ...dz(BOX.z0), leaf: -1 }] });
  glazed(b, [BOX.x0, BOX.z0], [BOX.x1, BOX.z0], 0, CEIL, { ...B, doors: [dx] }); glazed(b, [BOX.x0, BOX.z1], [BOX.x1, BOX.z1], 0, CEIL, { ...B, doors: [dx] });
  // ── ceiling and what runs above it
  tiles(b, OPEN_TILES); tiles(b, PRINT_TILES); b.box(b.pal('#d9d9d5', 0.45, 0.3), [0.03, 0.06, Z.s - Z.rooms], [X.open - 0.015, CEIL + 0.01, (Z.s + Z.rooms) / 2], { bevel: 0.003, c: 'metal' });
  duct(b, [-13.8, 3.32, -1.7], [8.4, 3.32, -1.7], 0.2); duct(b, [4.7, 2.99, -1.5], [4.7, 2.99, 7.6], 0.13); duct(b, [-9.5 + 1.4, 3.32, -1.5], [-9.5 + 1.4, 3.32, 6.6], 0.13); b.cyl(b.pal('#a9adb0', 0.34, 0.85), 0.215, 0.03, [8.42, 3.32, -1.7], { rot: [0, 0, 90], seg: 28 });
  for (const x of [-12.4, -10.9, -6.6]) { b.box(b.pal('#c3c6c8', 0.4, 0.8), [0.5, 0.02, 0.16], [x, 3.12, -1.7], { bevel: 0.004 }); for (let i = 0; i < 4; i++) b.box(black(b), [0.44, 0.004, 0.014], [x, 3.108, -1.75 + i * 0.034]); }
  cableTray(b, 12.4, [2.2, 3.4, 2.1], 90); cableTray(b, 9.8, [-9.1, 3.38, 1.2], 90); cableTray(b, 4.4, [RACK_TRAY, 3.38, -6.3]);
  const red = b.pal('#a02a20', 0.4); b.tube(red, [[-14.6, 3.72, 2.8], [14.6, 3.72, 2.8]], 0.022, { seg: 8, c: 'metal' }); for (let x = -13; x < 15; x += 3.2) { b.cyl(red, 0.012, 0.14, [x, 3.64, 2.8], { seg: 6 }); b.cyl(b.pal('#c9b48a', 0.3, 0.9), 0.02, 0.03, [x, 3.56, 2.8], { seg: 8 }); }
  // Loose cables hang out of the holes where the tiles are gone
  const drop = (x: number, z: number, y: number, c: string): void => b.shadow(false, () => b.tube(b.pal(c, 0.5), arcPts(0, 0, 1, 180, 360, 10).map(([u, v]): P3 => [x + u * 0.16, 3.3 + v * (3.3 - y), z]), 0.005, { seg: 5 }));
  drop(2.2, 2.62, 2.45, '#2b6fb5'); drop(2.55, 2.5, 2.6, '#1c1d1f'); drop(13.05, 3.25, 2.5, '#e0b52c');
}
const RACK_TRAY = 8.3;

// ── outside
const COLS = 24, ROWS = 32;
/** Front of an office tower at night: 24 x 32 windows, whole floors dark or lit by the cleaners. */
const windows = (seed: number, warm: number) => (g: CanvasRenderingContext2D, w: number, h: number): void => {
  const r = mulberry(seed * 77 + 5), cw = w / COLS, ch = h / ROWS; g.fillStyle = '#0a0d14'; g.fillRect(0, 0, w, h);
  for (let j = 0; j < ROWS; j++) { const busy = r() < 0.16 ? 0.85 : r() * 0.42; for (let i = 0; i < COLS; i++) { const on = r() < busy, v = 0.35 + r() * 0.65; g.fillStyle = on ? (r() < warm ? `rgb(${220 * v | 0},${168 * v | 0},${96 * v | 0})` : `rgb(${176 * v | 0},${200 * v | 0},${214 * v | 0})`) : `rgb(${16 + r() * 8 | 0},${22 + r() * 9 | 0},${36 + r() * 12 | 0})`; g.fillRect(i * cw + cw * 0.12, j * ch + ch * 0.2, cw * 0.76, ch * 0.58); } }
};
const front = (b: Build, k: number): Surf => b.art(`office-windows-${k % 3}`, 480, 640, windows(k % 3, [0.75, 0.35, 0.9][k % 3]!), 'glow');
/** Block with windows of the same size whatever its own size is. */
function block(b: Build, k: number, x: number, z: number, w: number, d: number, y0: number, y1: number, yaw = 0): void {
  const s = front(b, k), H = y1 - y0, u = Math.min(1, w / 77), v = Math.min(1, H / 109), ud = Math.min(1, d / 77), roof = b.pal('#15181e', 0.9), du = (k * 5 % 9) / COLS * 0.9; b.at([x, y0, z], () => {
    for (const [q, yw, uu] of [[d, 0, u], [d, 180, u], [w, 90, ud], [w, -90, ud]] as [number, number, number][]) { const o = Math.min(du, 1 - uu), L = uu === u && (yw === 0 || yw === 180) ? w : d; b.plane(s, L, H, [Math.sin((yw * Math.PI) / 180) * q / 2, H / 2, Math.cos((yw * Math.PI) / 180) * q / 2], [0, yw, 0], [o, 1 - v, o + uu, 1 - v, o + uu, 1, o, 1]); }
    b.quad(roof, [-w / 2, H, d / 2], [w / 2, H, d / 2], [w / 2, H, -d / 2], [-w / 2, H, -d / 2]); b.box(roof, [w * 0.4, 3, d * 0.4], [0, H + 1.5, 0]); if (H > 75) b.sphere(b.pal('#ff3a2a', 0.4, 0, { color: '#ff2a1a', k: 9 }), 0.5, [w * 0.3, H + 3.4, 0], { seg: 8 });
  }, [0, yaw, 0]);
}
/** The tower around the floor and the city down to the horizon. Nothing here can be reached. */
export function city(b: Build): void {
  b.shadow(false, () => {
    const w = 15.25, conc = b.tex('concrete_slab_wall', { tint: '#b9bcc0' }), v = 24 / 109;
    b.at([0, 0, 1.6], () => { for (const [L, D, yaw] of [[30.5, 10.75, 0], [21.5, w, 90], [21.5, w, -90], [30.5, 10.75, 180]] as [number, number, number][]) b.plane(front(b, 1), L, -0.3 - STREET, [Math.sin((yaw * Math.PI) / 180) * D, (STREET - 0.3) / 2, Math.cos((yaw * Math.PI) / 180) * D], [0, yaw, 0], [0, 0.5 - v, L / 77, 0.5 - v, L / 77, 0.5, 0, 0.5]); });
    const up = 26; for (const [L, D, yaw] of [[30.5, 9.16, 0], [18.4, w, 90], [18.4, w, -90], [30.5, 9.24, 180]] as [number, number, number][]) b.plane(front(b, 0), L, up, [Math.sin((yaw * Math.PI) / 180) * D, SLAB + 0.15 + up / 2, Math.cos((yaw * Math.PI) / 180) * D], [0, yaw, 0], [0.1, 0.2, 0.1 + L / 77, 0.2, 0.1 + L / 77, 0.2 + up / 109, 0.1, 0.2 + up / 109]);
    for (let i = 1; i < 7; i++) b.box(conc, [30.9, 0.3, 18.9], [0, SLAB + 0.15 + i * 3.7, 0]);
    b.box(conc, [31, 0.34, 0.5], [0, SLAB + 0.05, 9.3], { c: 'concrete' });
    const g = b.pal('#1b1e25', 0.95); b.quad(g, [-420, STREET - 0.05, 420], [420, STREET - 0.05, 420], [420, STREET - 0.05, -420], [-420, STREET - 0.05, -420]);
    const r = mulberry(41); for (let i = 0; i < 74; i++) { const a = (i / 74) * Math.PI * 2 * 3.017, q = 92 + (i / 74) * 230 + r() * 24, x = Math.sin(a) * q, z = Math.cos(a) * q, W = 16 + r() * 26, tall = r() < 0.2; block(b, i, x, z, W, 14 + r() * 20, STREET, STREET + (tall ? 70 + r() * 45 : 18 + r() * 38 + q * 0.04), Math.round(r() * 3) * 30); }
    // Rows of street lamps between the blocks
    const lamp = b.pal('#ffffff', 0.4, 0, { color: '#ffb060', k: 7 }); for (let i = 0; i < 26; i++) for (const [x, z] of [[-130 + i * 10.4, 19.2], [-130 + i * 10.4, 30.4], [38, 34 + i * 9], [-38, 34 + i * 9]] as P2[]) b.box(lamp, [0.9, 0.12, 0.3], [x, STREET + 8, z]);
  });
}

/** Set-back in front of the glass: boards, balustrade, planters and a string of bulbs. */
export function terrace(b: Build): void {
  const deck = b.tuv('weathered_planks', { tint: '#b7a48e' }), dark = b.pal('#24272b', 0.45, 0.4), conc = b.tex('concrete_wall_008', { tint: '#d8d5cd' }), z0 = Z.s + 0.1, z1 = Z.rail, n = 21, dz = (z1 - z0) / n; b.shadow(false, () => {
    for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) b.box(deck, [5.02, 0.024, dz - 0.007], [X.w + 0.1 + 2.5 + k * 4.98, -0.014, z0 + (i + 0.5) * dz], { tone: 0.78 + b.rng() * 0.22, skip: 'y', grain: 0 });
    b.quad(dark, [X.w, -0.05, z1], [X.e, -0.05, z1], [X.e, -0.05, z0], [X.w, -0.05, z0]); b.cbox('wood', [30.4, 0.3, z1 - z0 + 0.3], [0, -0.152, (z0 + z1) / 2 + 0.05]);
    b.box(conc, [30.8, 0.4, 0.3], [0, -0.16, z1 + 0.1], { bevel: 0.01, c: 'concrete' });
    railing(b, dark, [[X.w + 0.05, 0, z0], [X.w + 0.05, 0, z1 - 0.06], [X.e - 0.05, 0, z1 - 0.06], [X.e - 0.05, 0, z0]], 1.12, { style: 'glass', glass: clearGlass(b), r: 0.022 });
  });
}
