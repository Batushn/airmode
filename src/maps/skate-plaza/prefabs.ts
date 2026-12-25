// Pieces that only this park needs: the dug slab with pool and snake run, full pipe, hump bridge, tram, sails, seating steps, the mural on the gable.
import * as THREE from 'three';
import type { PrefabDef, PrefabParams } from '../../core/types';
import { ceramic } from '../../world/prefabs/indoor/lib/ceramic';
import type { AtlasDraw } from '../../world/prefabs/urban/lib/atlas';
import { flag, num, str, type Build, type P2, type P3, type Surf } from '../../world/prefabs/urban/lib/build';
import { def, pBool, pColor, pNum } from '../../world/prefabs/urban/lib/def';
import { railing } from '../../world/prefabs/urban/lib/facade';
import { transition } from '../../world/prefabs/urban/skate';
import { Kit } from '../../world/prefabs/race/kit';
import { registerPrefabs } from '../../world/prefabs/registry';
import { crowd, type Person } from '../night-circuit/crowd';
import { ISLES, isleRing, PARK, poolDepth, poolRing, SLAB, SNAKE, snakeRing, toRing } from './plan';

export const CORAL = '#e8553a', TEAL = '#1b8f8f', MUSTARD = '#f2b32c', CREAM = '#f5ecd8', NAVY = '#16324a', YELLOW = '#f0b81e';
/** Trowelled concrete with the scratches of a real park. The scan is far darker than the place, so it gets a copy of the material that is `k` times brighter. */
const bright = new WeakMap<object, Map<string, THREE.Material>>();
function smooth(b: Build, k: number, css: string, variation = 0.45): Surf {
  const id = 'concrete_floor_worn_001', base = b.tex(id, { tint: css, variation });
  if (b.dry) return base;
  let all = bright.get(b.ctx); if (!all) bright.set(b.ctx, (all = new Map()));
  const key = `${k}|${variation}`; let m = all.get(key);
  if (!m) { const c = b.ctx.material(id, { variation, vertexColors: true }).clone(); c.color.multiplyScalar(k); all.set(key, (m = c)); }
  return { ...base, id: `t:sp|${key}`, material: m };
}
const paintOn = (b: Build, css: string): Surf => smooth(b, 6, css);

// ───────── slab, pool, snake run

/** Inward normal of each point of a ring. */
const inward = (ring: P2[]): P2[] => ring.map((_, i) => { const a = ring[(i + ring.length - 1) % ring.length]!, c = ring[(i + 1) % ring.length]!, l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [(c[1] - a[1]) / l, -(c[0] - a[0]) / l]; });

/** Transition from the lip down to a floor `depth` below, like a swimming pool. */
function basin(b: Build, s: Surf, floor: Surf, ring: P2[], depth: (x: number, z: number) => number, N: number): void {
  const m = ring.length, n = inward(ring), T = ring.map(([x, z]) => { const h = depth(x, z); return transition(h, Math.max(h, 2.2), N); });
  const at = (i: number, j: number): P3 => { const k = i % m, t = T[k]!, [x, y] = t[N - j]!, X = t[N]![0]; return [ring[k]![0] + n[k]![0] * (X - x), SLAB + y - t[N]![1], ring[k]![1] + n[k]![1] * (X - x)]; };
  const len = [0]; for (let i = 1; i <= m; i++) len.push(len[i - 1]! + Math.hypot(ring[i % m]![0] - ring[i - 1]![0], ring[i % m]![1] - ring[i - 1]![1]));
  b.grid(s, m, N, (u, v) => at(Math.round(u * m), Math.round(v * N)), { closedU: true, uv: (u, v) => [len[Math.round(u * m)]!, v * 3], tone: (_u, v) => 1 - 0.14 * v * v });
  const f = ring.map((_, i) => at(i, N)), tri = THREE.ShapeUtils.triangulateShape(f.map((p) => new THREE.Vector2(p[0], -p[2])), []);
  b.mesh(floor, f.flat(), f.flatMap(() => [0, 1, 0]), tri.flat(), f.flatMap((p) => [p[0], p[2]]), 0.88);
}
/** Flat band around a ring, from `a` to `c` metres outside of the lip. */
function band(b: Build, s: Surf, ring: P2[], a: number, c: number, y: number): void {
  const n = inward(ring), m = ring.length, at = (i: number, d: number): P3 => { const p = ring[i % m]!, q = n[i % m]!; return [p[0] - q[0] * d, y, p[1] - q[1] * d]; };
  for (let i = 0; i < m; i++) b.quad(s, at(i, c), at(i + 1, c), at(i + 1, a), at(i, a));
}
function disc(b: Build, s: Surf, x: number, z: number, r0: number, r1: number, y: number, a0 = 0, a1 = 360): void {
  const n = Math.max(8, Math.round((a1 - a0) / 7)), at = (i: number, r: number): P3 => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; };
  for (let i = 0; i < n; i++) b.quad(s, at(i + 1, r1), at(i, r1), at(i, r0), at(i + 1, r0));
}

function park(b: Build): void {
  const concrete = smooth(b, 3.6, '#fbf4e8', 0.6), ride = smooth(b, 4.2, '#fbf5ec', 0.6), side = b.tex('concrete_wall_008', { tint: '#cfccc5' }), steel = b.pal('#8f9395', 0.4, 0.8), joint = b.pal('#57554f', 0.9);
  const { x0, x1, z0, z1, chamfer: c } = PARK, T = 0.6;
  const outline: P2[] = ([[x0 + c, z0], [x1 - c, z0], [x1, z0 + c], [x1, z1 - c], [x1 - c, z1], [x0 + c, z1], [x0, z1 - c], [x0, z0 + c]] as P2[]).map(([x, z]) => [x, -z]);
  const rings = [poolRing, snakeRing, ...ISLES.map((i) => isleRing(i))], holes = rings.map((r) => r.map(([x, z]): P2 => [x, -z]));
  b.wear = (x, _y, z) => [0.12 + 0.13 * (1 + Math.sin(x * 0.31 + Math.sin(z * 0.23) * 2.1)) * (0.6 + 0.4 * Math.sin(z * 0.41 + x * 0.17)), 0.05];
  b.extrude(concrete, outline, T, [0, SLAB - T / 2, 0], { rot: [-90, 0, 0], holes, caps: 2, edge: side });
  b.wear = undefined;
  b.cmesh('concrete', (g) => g.extrude(g.pal('#fff'), outline, T, [0, SLAB - T / 2, 0], { rot: [-90, 0, 0], holes, caps: 2 }));
  // The pool is painted, faded where the water used to stand
  const blue = smooth(b, 6, '#bfe2e6', 0.5), snake = (_x: number, _z: number): number => SNAKE.depth, pool = (x: number): number => poolDepth(x);
  basin(b, blue, blue, poolRing, pool, 12); basin(b, ride, ride, snakeRing, snake, 10);
  b.cmesh('concrete', (g) => { const f = g.pal('#fff'); basin(g, f, f, poolRing, pool, 7); basin(g, f, f, snakeRing, snake, 6); });
  // Coping: precast blocks at the pool, a steel tube at the run
  const np = inward(poolRing), block = smooth(b, 6, '#fffaf0', 0.3);
  b.sweep(block, [[-0.05, -0.06], [0.34, -0.06], [0.34, 0.035], [-0.02, 0.045], [-0.05, 0.02]], poolRing.map(([x, z]): P3 => [x, SLAB, z]), { closedPath: true });
  b.tube(steel, snakeRing.map(([x, z]): P3 => [x, SLAB + 0.004, z]), 0.032, { seg: 8, closed: true, c: 'metal' });
  // Band of tiles below the coping
  b.grid(ceramic(b, '#2f7f95', 'mosaic'), poolRing.length, 1, (u, v) => {
    const k = Math.round(u * poolRing.length) % poolRing.length, [x, z] = poolRing[k]!, h = poolDepth(x), R = Math.max(h, 2.2), y = h - 0.07 - v * 0.2, X = Math.sqrt(2 * R * h - h * h), q = Math.sqrt(Math.max(0, 2 * R * y - y * y)), d = X - q + 0.006;
    return [x + np[k]![0] * d, SLAB + y - h, z + np[k]![1] * d];
  }, { closedU: true });
  b.shadow(false, () => {
    const inHole = (x: number, z: number): boolean => rings.some((r) => toRing(r, x, z) < 0.35) || Math.min(x - x0, x1 - x, z - z0, z1 - z) < 0.1 || Math.min(x - x0, x1 - x) + Math.min(z - z0, z1 - z) < c + 0.1;
    const line = (a: P2, d: P2, l: number): void => { let from = -1; const n = Math.round(l / 0.25); for (let i = 0; i <= n + 1; i++) { const s = i * 0.25, ok = i <= n && !inHole(a[0] + d[0] * s, a[1] + d[1] * s); if (ok && from < 0) from = s; if (!ok && from >= 0) { const m = (from + s - 0.25) / 2, w = s - 0.25 - from; if (w > 0.5) b.box(joint, d[0] ? [w, 0.004, 0.014] : [0.014, 0.004, w], [a[0] + d[0] * m, SLAB + 0.0005, a[1] + d[1] * m]); from = -1; } } };
    if (!b.dry) { for (let x = x0 + 4.75; x < x1; x += 4.75) line([x, z0], [0, 1], z1 - z0); for (let z = z0 + 4.3; z < z1; z += 4.3) line([x0, z], [1, 0], x1 - x0); }
    // Rings of colour run away from the pool like waves, the run has one line of its own
    const y = SLAB + 0.005;
    for (const [a, d, css] of [[0.75, 1.55, CORAL], [1.95, 2.35, CREAM], [2.75, 3.95, TEAL], [4.35, 4.6, MUSTARD]] as const) band(b, paintOn(b, css), poolRing, a, d, y);
    for (const [a, d, css] of [[0.45, 0.95, MUSTARD], [1.25, 1.42, CREAM]] as const) band(b, paintOn(b, css), snakeRing, a, d, y);
    for (const [r0, r1, css] of [[0, 1.5, CORAL], [2, 3.1, CREAM], [3.6, 4.9, TEAL], [5.3, 5.6, MUSTARD]] as const) disc(b, paintOn(b, css), 34.6, 30.4, r0, r1, y);
    for (const [r0, r1, css] of [[7.2, 8.6, TEAL], [9.4, 9.9, CREAM], [10.6, 13, CORAL]] as const) disc(b, paintOn(b, css), 45.6, -26.2, r0, r1, y, 97, 173);
  });
  for (const i of ISLES) {
    const r = isleRing(i, 0.02).map(([x, z]): P3 => [x, SLAB, z]);
    b.sweep(side, [[-0.16, -0.3], [0.16, -0.3], [0.16, 0.3], [-0.16, 0.3]], r, { closedPath: true });
    b.cmesh('concrete', (g) => g.sweep(g.pal('#fff'), [[-0.16, -0.3], [0.16, -0.3], [0.16, 0.3], [-0.16, 0.3]], r, { closedPath: true }));
  }
}

// ───────── full pipe

const PIPE = { r: 2.6, wall: 0.3, length: 13 } as const;
function fullPipe(b: Build): void {
  const { r, wall, length: L } = PIPE, R = r + wall, con = b.tex('concrete_wall_008', { variation: 0.6, tint: '#dedbd3' }), steel = b.pal('#8f9395', 0.4, 0.8), y = r + 0.01;
  // Axis along z. Lathes stand upright, so they are laid down once
  b.at([0, y, 0], () => {
    b.lathe(con, [[r, -L / 2], [R, -L / 2], [R, L / 2], [r, L / 2]], [0, 0, 0], { seg: 48 });
    const cols = [CORAL, MUSTARD, CREAM, TEAL, NAVY, TEAL, CREAM, MUSTARD, CORAL], n = cols.length;
    cols.forEach((css, i) => b.lathe(paintOn(b, css), [[r, L / 2 - (i * L) / n], [r, L / 2 - ((i + 1) * L) / n]], [0, 0, 0], { seg: 48 }));
    for (const q of [-L / 2 + 0.5, 0, L / 2 - 0.5]) b.lathe(con, [[R, q - 0.3], [R + 0.16, q - 0.26], [R + 0.16, q + 0.26], [R, q + 0.3]], [0, 0, 0], { seg: 48, sharp: 20 });
    for (const q of [-1, 1]) b.lathe(steel, [[r + 0.02, (q * L) / 2 - 0.03], [r - 0.012, (q * L) / 2], [r + 0.02, (q * L) / 2 + 0.03]], [0, 0, 0], { seg: 48 });
    b.cmesh('concrete', (g) => g.lathe(g.pal('#fff'), [[r, -L / 2], [R, -L / 2], [R, L / 2], [r, L / 2], [r, -L / 2]], [0, 0, 0], { seg: 24 }));
  }, [90, 0, 0]);
  for (const q of [-1, 1]) { // saddle
    const poly: P2[] = [[1.3, -0.1], [3.5, -0.1], [3.05, 1.05], [2.42, 1.05]].map(([x, h]): P2 => [x! * q, h!]);
    b.extrude(con, poly, L - 1.6, [0, 0, 0], { bevel: 0.03 }); b.cmesh('concrete', (g) => g.extrude(g.pal('#fff'), poly, L - 1.6));
  }
  b.opening([0, y, L / 2], [3.7, 3.7]); b.opening([0, y, -L / 2], [3.7, 3.7], [0, 180, 0]);
}

// ───────── hump bridge over the run

export const humpY = (x: number, H: number, L: number): number => H * (0.5 + 0.5 * Math.cos((Math.PI * 2 * x) / L));
function hump(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 26), H = num(p, 'height', 3.3), W = 3.4, n = 36, t = 0.22, ride = smooth(b, 3.6, '#fbf4e8'), body = paintOn(b, CORAL), rail = b.pal('#2a3338', 0.45, 0.6);
  const top: P2[] = Array.from({ length: n + 1 }, (_, i) => { const x = -L / 2 + (L * i) / n; return [x, humpY(x, H, L) + 0.01]; }), poly: P2[] = [...top, ...[...top].reverse().map(([x, y]): P2 => [x, Math.max(-0.3, y - t - 0.1 * (y / H))])];
  b.extrude(body, poly, W, [0, 0, 0], { smooth: 40 }); b.cmesh('concrete', (g) => g.extrude(g.pal('#fff'), poly, W));
  b.grid(ride, 1, n, (u, v) => { const q = top[Math.round(v * n)]!; return [q[0], q[1] + 0.004, (0.5 - u) * (W - 0.24)]; });
  // Fins carry it on both sides of the run
  for (const s of [-1, 1]) for (const z of [-1.15, 1.15]) { const a = 5.1, d = 7.4, fin: P2[] = [[s * a, 0], [s * d, 0], [s * (d + 0.6), humpY(d + 0.6, H, L) - 0.12], [s * (a - 0.7), humpY(a - 0.7, H, L) - 0.12]]; b.extrude(body, fin, 0.3, [0, 0, z], { bevel: 0.02 }); b.cmesh('concrete', (g) => g.extrude(g.pal('#fff'), fin, 0.3, [0, 0, z])); }
  const mid = top.filter(([x]) => Math.abs(x) < L * 0.36);
  for (const s of [-1, 1]) railing(b, rail, mid.filter((_, i) => i % 3 === 0 || i === mid.length - 1).map(([x, y]): P3 => [x, y, s * (W / 2 - 0.08)]), 0.95, { style: 'rails', r: 0.024 });
  b.opening([0, (H - t) / 2, 0], [8.6, H - t - 0.2]);
}

// ───────── tram

function tramBody(b: Build, css: string): void {
  const paint = b.pal(css, 0.28, 0.1), cream = b.pal('#efe9da', 0.35), glass = b.pal('#0d1316', 0.06, 0.2), dark = b.pal('#22262a', 0.6, 0.3), grey = b.pal('#9ba1a3', 0.5, 0.3), trim = b.pal('#c9cdce', 0.3, 0.7), W = 2.4, S = 10.2;
  for (const s of [-1, 1]) b.at([s * (S / 2 + 0.28), 0, 0], () => {
    const h = S / 2, body: P2[] = [[-h, 0.42], [h - 0.1, 0.42], [h, 0.75], [h - 0.05, 1.35], [h - 0.75, 3.02], [h - 1.05, 3.12], [-h, 3.12]];
    b.extrude(paint, body, W, [0, 0, 0], { bevel: 0.09, smooth: 20 }); b.extrude(cream, [[-h, 2.72], [h - 0.74, 2.72], [h - 0.86, 3.0], [-h, 3.0]], W + 0.012, [0, 0, 0]);
    b.extrude(glass, [[-h + 0.25, 1.38], [h - 0.55, 1.38], [h - 1.02, 2.62], [-h + 0.25, 2.62]], W + 0.02, [0, 0, 0]); // window band
    b.extrude(glass, [[h - 0.5, 1.42], [h + 0.0, 1.42], [h - 0.55, 2.74], [h - 1.02, 2.74]], W - 0.26, [0, 0, 0]); // windscreen
    for (const x of [-3.1, -1.1, 1.25, 3.2]) b.box(paint, [0.12, 1.26, W + 0.036], [x, 2.0, 0]);
    for (const x of [-2.1, 2.2]) for (const z of [-1, 1]) { b.box(dark, [1.36, 2.2, 0.02], [x, 1.62, z * (W / 2 + 0.012)]); for (const q of [-0.33, 0.33]) b.box(glass, [0.56, 1.7, 0.02], [x + q, 1.72, z * (W / 2 + 0.02)]); b.box(trim, [1.36, 0.05, 0.05], [x, 0.5, z * (W / 2 + 0.02)]); }
    b.box(dark, [S - 1.2, 0.34, W - 0.3], [-0.2, 0.34, 0]); for (const x of [-2.9, 2.7]) { b.box(dark, [2, 0.3, W - 0.24], [x, 0.24, 0]); for (const q of [-0.62, 0.62]) for (const z of [-0.72, 0.72]) b.cyl(grey, 0.3, 0.12, [x + q, 0.3, z], { rot: [90, 0, 0], seg: 16 }); }
    b.box(grey, [2.9, 0.34, 1.7], [-1.9, 3.27, 0], { bevel: 0.06 }); b.box(grey, [1.6, 0.26, 1.5], [1.6, 3.23, 0], { bevel: 0.05 });
    for (const z of [-0.82, 0.82]) { b.box(b.pal('#ffffff', 0.1, 0, { color: '#fff3d6', k: 5 }), [0.05, 0.14, 0.32], [h - 0.02, 0.98, z]); b.box(b.pal('#5a0c0a', 0.2), [0.05, 0.1, 0.24], [h + 0.0, 0.8, z]); }
    b.plane(b.art('sp_tram_dest', 420, 64, (g, w, q) => { g.fillStyle = '#050505'; g.fillRect(0, 0, w, q); g.fillStyle = '#ffb52e'; g.font = '700 46px "Courier New", monospace'; g.fillText('7 MEYDAN', w / 2, q / 2 + 3); }, 'glow'), 1.5, 0.23, [h - 0.7, 2.88, 0], [-23, 90, 0]);
  }, [0, s > 0 ? 0 : 180, 0]);
  for (let i = 0; i < 5; i++) b.box(dark, [0.09, 2.5, W - 0.24 - (i % 2) * 0.1], [-0.22 + i * 0.11, 1.75, 0]);
  b.tube(dark, [[-3.4, 3.44, 0], [-2.2, 4.3, 0], [-3.0, 5.12, 0]], 0.03, { seg: 6 }); b.box(dark, [0.12, 0.05, 1.5], [-3.0, 5.14, 0]);
  b.cbox('metal', [20.9, 3.1, W], [0, 1.72, 0]);
}
/** Track, wires and masts of a double line of `2 * half` metres, with one tram that shuttles on the northern track. */
function tramway(b: Build, p: PrefabParams): void {
  const half = num(p, 'half', 132), rail = b.pal('#a4a09a', 0.3, 0.9), bed = b.tex('concrete_wall_008', { tint: '#b9b5ac' }), mast = b.pal('#39474b', 0.5, 0.5), wire = b.pal('#1f2224', 0.6, 0.3), H = 5.25;
  b.shadow(false, () => { for (const z of [-2.1, 2.1]) { b.box(bed, [half * 2, 0.012, 2.1], [0, 0.004, z], { skip: 'y' }); for (const q of [-0.72, 0.72]) b.box(rail, [half * 2, 0.012, 0.07], [0, 0.012, z + q], { skip: 'y' }); } });
  for (let x = -half + 11; x < half; x += 22) {
    b.cyl(mast, [0.11, 0.08], H + 0.9, [x, (H + 0.9) / 2, 0], { seg: 12, c: 'metal' }); b.cyl(mast, 0.2, 0.3, [x, 0.15, 0], { seg: 12 });
    for (const s of [-1, 1]) { b.tube(mast, [[x, H + 0.35, 0], [x, H + 0.25, s * 2.3]], 0.035, { seg: 6 }); b.tube(mast, [[x, H + 0.85, 0], [x, H + 0.3, s * 1.7]], 0.014, { seg: 5 }); b.cbar('metal', [x, H + 0.3, 0], [x, H + 0.3, s * 2.3], 0.04); }
  }
  b.lod(0, 95, () => b.shadow(false, () => { for (const z of [-2.1, 2.1]) b.tube(wire, [[-half, H, z], [half, H, z]], 0.012, { seg: 4 }); }));
  for (const z of [-2.1, 2.1]) b.cbar('metal', [-half, H, z], [half, H, z], 0.015);
  const run = half - 14, go = 32, stop = 14;
  b.node((t, out) => { const q = t % (2 * (go + stop)), back = q >= go + stop, s = Math.min(1, (back ? q - go - stop : q) / go), e = 0.5 - 0.5 * Math.cos(Math.PI * s); out.makeTranslation((back ? 1 - 2 * e : 2 * e - 1) * run, 0.02, -2.1); }, () => tramBody(b, YELLOW));
}

// ───────── shade, seating, mural

function sail(b: Build, p: PrefabParams): void {
  const S = num(p, 'size', 8), hi = num(p, 'height', 5.4), lo = hi - 1.9, cloth = b.pal(str(p, 'color', CORAL), 0.85), steel = b.pal('#e6e3da', 0.4, 0.3), cable = b.pal('#7f8587', 0.4, 0.8), a = S / 2;
  const C: P3[] = [[-a, hi, -a], [a, lo, -a], [a, hi, a], [-a, lo, a]], n = 10;
  const at = (u: number, v: number): P3 => {
    const q = [0, 1, 2].map((k) => (C[0]![k]! * (1 - u) + C[1]![k]! * u) * (1 - v) + (C[3]![k]! * (1 - u) + C[2]![k]! * u) * v) as P3, k = 1 - 0.15 * (4 * u * (1 - u) * Math.abs(2 * v - 1) + 4 * v * (1 - v) * Math.abs(2 * u - 1));
    return [q[0] * k * 0.92, q[1] - 0.12 * (1 - Math.abs(2 * u - 1)) * (1 - Math.abs(2 * v - 1)), q[2] * k * 0.92];
  };
  b.grid(cloth, n, n, (u, v) => at(u, 1 - v), { double: true }); b.cmesh('fabric', (g) => g.grid(g.pal('#fff'), 6, 6, (u, v) => at(u, 1 - v)));
  C.forEach(([x, y, z]) => { const s = Math.sign(x), t = Math.sign(z), foot: P3 = [x + s * 0.85, 0, z + t * 0.85], top: P3 = [x + s * 0.25, y + 0.35, z + t * 0.25]; b.tube(steel, [foot, top], 0.075, { seg: 12, c: 'metal' }); b.cyl(cable, 0.17, 0.03, [foot[0], 0.015, foot[2]], { seg: 14 }); b.tube(cable, [[x * 0.92, y, z * 0.92], [x + s * 0.27, y + 0.2, z + t * 0.27]], 0.014, { seg: 5 }); });
}
/** Seating steps that look towards +z. */
function steps(b: Build, p: PrefabParams): void {
  const w = num(p, 'width', 16), n = num(p, 'rows', 4), h = 0.43, d = 0.95, con = b.tex('concrete_wall_008', { variation: 0.5, tint: '#dcd8cf' }), wood = b.tuv('wood_floor_deck'), D = n * d + 0.5, r = b.rng;
  for (let i = 0; i < n; i++) {
    const z = D / 2 - i * d, deep = D - i * d;
    b.box(con, [w - i * 0.02, h, deep], [0, h * (i + 0.5), z - deep / 2], { bevel: 0.02, c: 'concrete' });
    for (let x = -w / 2 + 1.2; x < w / 2 - 1.2; x += 3.1) if (r() < 0.62) for (let q = 0; q < 3; q++) b.box(wood, [2.7, 0.035, 0.15], [x + 1.35, h * (i + 1) + 0.02, z - 0.14 - q * 0.17], { bevel: 0.006 });
  }
  railing(b, b.pal('#4a5054', 0.5, 0.6), [[-w / 2 + 0.1, n * h, -D / 2 + 0.1], [w / 2 - 0.1, n * h, -D / 2 + 0.1]], 1.05, { style: 'rails', r: 0.022 });
}

/** A paper plane loops around a setting sun. */
const mural: AtlasDraw = (g, w, h) => {
  let s = 71; const r = (): number => { s = (s * 16807) % 2147483647; return s / 2147483647; }, U = w / 100, V = h / 100;
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#0f3d52'); sky.addColorStop(0.45, '#1b7f86'); sky.addColorStop(0.75, '#e9a24a'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  // Clouds in flat colours
  for (const [x, y, k, c] of [[14, 13, 1, '#2f9398'], [80, 9, 1.3, '#2f9398'], [90, 47, 1.1, '#f5cf8e'], [6, 52, 1.2, '#f5cf8e']] as [number, number, number, string][]) { g.fillStyle = c; g.beginPath(); for (const [dx, dy, q] of [[-7, 0, 4], [0, -2.4, 5.6], [7, 0, 4.4], [0, 1.6, 4]] as const) { g.moveTo((x + dx * k) * U, (y + dy * k) * U); g.arc((x + dx * k) * U, (y + dy * k) * U, q * k * U, 0, 7); } g.fill(); }
  // Sun with stripes that open towards the horizon
  const cx = 55 * U, cy = 47 * V, R = 27 * U, sun = g.createLinearGradient(0, cy - R, 0, cy + R); sun.addColorStop(0, '#ffd45c'); sun.addColorStop(0.55, '#f2673a'); sun.addColorStop(1, '#d3364a');
  g.save(); g.beginPath(); for (let y = cy - R, i = 0; y < cy + R; i++) { const t = (y - cy + R) / (2 * R), band = R * 0.15, gap = t < 0.42 ? 0 : (t - 0.42) * R * 0.17; g.rect(cx - R, y, 2 * R, band - gap); y += band; } g.clip(); g.fillStyle = sun; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.restore();
  // Ridges and waves
  const wave = (y: number, a: number, f: number, ph: number, c: string): void => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= 100; x++) g.lineTo(x * U, (y + a * Math.sin(x * f + ph) + a * 0.45 * Math.sin(x * f * 2.3 + ph * 2)) * V); g.lineTo(w, h); g.fill(); };
  wave(70, 3.4, 0.085, 1, '#d3503f'); wave(76, 2.8, 0.1, 3.2, '#8e2f4c'); wave(82, 2.2, 0.12, 0.6, '#1b6f78'); wave(83.4, 2.2, 0.12, 0.6, '#f5ecd8'); wave(84.3, 2.2, 0.12, 0.6, '#14505c'); wave(91, 1.8, 0.15, 2, '#0f3547');
  // The line it has flown
  const path = (): void => { g.beginPath(); g.moveTo(-3 * U, 88 * V); g.bezierCurveTo(30 * U, 92 * V, 86 * U, 80 * V, 88 * U, 52 * V); g.bezierCurveTo(90 * U, 22 * V, 26 * U, 16 * V, 24 * U, 46 * V); g.bezierCurveTo(22 * U, 70 * V, 58 * U, 66 * V, 71 * U, 30 * V); };
  g.lineCap = 'butt'; path(); g.strokeStyle = '#0f2f40'; g.lineWidth = 5.6 * U; g.stroke(); path(); g.strokeStyle = '#f7efdc'; g.lineWidth = 4 * U; g.stroke(); path(); g.strokeStyle = '#ee5a3c'; g.lineWidth = 1 * U; g.stroke();
  // Plane: four folds
  g.save(); g.translate(74 * U, 20 * V); g.rotate(-0.42); const k = 1.45 * U, poly = (c: string, p: number[]): void => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](p[i]! * k, p[i + 1]! * k); g.closePath(); g.fill(); };
  poly('#0f2f40', [13.4, -1.2, -12.6, -10.4, -6.6, 1, -13, 10.6]); poly('#fffaf0', [12, -1, -11, -9, -5.4, 0.4]); poly('#c9d6d2', [12, -1, -5.4, 0.4, -6.6, 5.6]); poly('#8fb0b0', [12, -1, -6.6, 5.6, -3, 1.9]); poly('#ffffff', [12, -1, -3, 2.4, -11.4, 8.8, -4.4, 1.2]); g.restore();
  // Render shows through, runs of paint, name of the crew
  for (let i = 0; i < 1400; i++) { g.globalAlpha = 0.05 + r() * 0.16; g.fillStyle = r() < 0.5 ? '#d9d2c2' : '#20343a'; const q = 1 + r() * r() * 7; g.fillRect(r() * w, r() * h, q, q * (0.5 + r())); }
  for (let i = 0; i < 26; i++) { g.globalAlpha = 0.1; g.fillStyle = '#0c2630'; g.fillRect(r() * w, 0, 2 + r() * 5, h * (0.04 + r() * 0.16)); }
  g.globalAlpha = 0.9; g.fillStyle = '#f5ecd8'; g.font = `italic 700 ${3.4 * U}px "Comic Sans MS", cursive`; g.fillText('quad crew', 84 * U, 96 * V); g.globalAlpha = 1;
};
function gable(b: Build, p: PrefabParams): void {
  const w = num(p, 'width', 17.7), h = num(p, 'height', 23), con = b.tex('white_plaster_02', { variation: 0.6, tint: '#cfc6b4' }), tin = b.pal('#54595b', 0.5, 0.5);
  b.box(con, [w, h, 0.4], [0, h / 2, 0], { skip: 'z', c: 'concrete' }); b.box(tin, [w + 0.12, 0.09, 0.62], [0, h + 0.04, 0]);
  b.box(b.tex('concrete_wall_008', { tint: '#9d978b' }), [w + 0.04, 0.9, 0.46], [0, 0.45, 0], { skip: 'yz' });
  b.shadow(false, () => b.plane(b.art('sp_mural', 1500, 1840, mural), w - 0.3, h - 1.2, [0, 0.95 + (h - 1.2) / 2 - 0.02, 0.206]));
}

/** Boards that somebody left lying around. */
function board(b: Build, p: PrefabParams): void {
  const deck = b.pal(str(p, 'color', TEAL), 0.5), grip = b.pal('#17181a', 0.95), wheel = b.pal('#efe6d2', 0.4), truck = b.pal('#a9adaf', 0.3, 0.9), flip = flag(p, 'flipped', false), y = flip ? 0.1 : 0;
  b.at([0, y, 0], () => {
    b.box(deck, [0.2, 0.012, 0.56], [0, 0.095, 0]); b.box(grip, [0.196, 0.003, 0.56], [0, 0.103, 0]); for (const s of [-1, 1]) { b.at([0, 0.112, s * 0.34], () => { b.box(deck, [0.19, 0.012, 0.15], [0, 0, 0], { bevel: 0.005 }); b.box(grip, [0.18, 0.003, 0.14], [0, 0.008, 0]); }, [s * -14, 0, 0]); b.box(truck, [0.13, 0.03, 0.05], [0, 0.066, s * 0.21]); for (const x of [-0.082, 0.082]) b.cyl(wheel, 0.027, 0.034, [x, 0.03, s * 0.21], { rot: [0, 0, 90], seg: 12 }); }
  }, flip ? [180, 0, 0] : [0, 0, 0]);
}

// ───────── people: the ones on the steps, around the pool, on the ramp, at the court and at the coffee

const seated = (n: number): [number, number, number, number][] => Array.from({ length: n }, (_, i) => { const row = [0, 1, 3, 2, 1, 0, 2, 3, 1, 2, 0][i % 11]!, f = Math.sin(i * 91.7) * 43758.5; return [-21.4 + i * 1.42 + (f - Math.floor(f)) * 0.5, SLAB + 0.43 * row, -17.75 - row * 0.95, 0]; });
/** x, y, z, heading of the face in degrees, 0 = south. */
const STANDING: [number, number, number, number][] = [
  [-9.2, SLAB, -5.4, 10], [-8.3, SLAB, -5.7, -40], [3.8, SLAB, -5.3, -20], [-20.3, SLAB, 7.6, 80], [-20.9, SLAB, 6.7, 60], [-2.2, SLAB, 14.6, 170], [4.6, SLAB, 13.4, 200],
  [36.9, SLAB + 3.9, 11, -90], [37, SLAB + 3.9, 12.1, -80], [36.8, SLAB + 3.9, 18.2, -100], [-26.4, SLAB, -6.4, -90], [-43.2, SLAB, 13, 90], [-24.6, SLAB, 17.4, 100], [13, SLAB, 24.2, -40], [22.6, SLAB, 28.2, 200], [43.4, SLAB, 6.6, -90],
  [-30.4, 0.08, -60.6, 40], [-27.8, 0.08, -63.8, -60], [-26.2, 0.08, -58.6, 200], [-33, 0.08, -62.6, 90], [-16.6, 0.08, -65.2, -90],
  [71, 0, -49.8, 150], [72.1, 0, -50.4, 180], [75.6, 0, -49.6, 200], [29.4, 0, 49.4, 180], [31.6, 0, 49.8, 160], [-23.4, 0.14, 59.6, 0], [-21.6, 0.14, 59.2, 20], [12.6, 0, -57, 40], [9.6, 0, -69.4, 160], [10.8, 0, -69, 190],
];
const people: PrefabDef = {
  id: 'sp_people', name: { en: 'People in the park', tr: 'Parktaki insanlar' }, category: 'urban', tags: ['people'],
  build(ctx) {
    const k = new Kit(ctx), list: Person[] = [
      ...seated(11).map(([x, y, z, a], i): Person => ({ x, y, z, yaw: (a * Math.PI) / 180, pose: 'sit', arms: i % 5 === 2 ? 1 : 0, seed: i * 3 + 5 })),
      ...STANDING.map(([x, y, z, a], i): Person => ({ x, y, z, yaw: (a * Math.PI) / 180, pose: 'stand', arms: i % 9 === 4 ? 2 : i % 6 === 1 ? 1 : 0, seed: i * 3 + 101 })),
    ];
    crowd(k, list, 26, 70);
    const r = k.finish();
    for (const p of r.parts) p.castShadow = true;
    return { ...r, colliders: [] };
  },
};

registerPrefabs([
  people,
  def('sp_park', ['Slab of the skate park', 'Kaykay parkının betonu'], 'structure', [], park, ['skate']),
  def('sp_fullpipe', ['Full pipe', 'Tam boru'], 'structure', [], fullPipe, ['skate', 'gap']),
  def('sp_hump', ['Hump bridge', 'Kambur köprü'], 'structure', [pNum('length', ['Length', 'Uzunluk'], 26, 14, 40), pNum('height', ['Height', 'Yükseklik'], 3.3, 2, 6, 0.1)], hump, ['skate', 'gap']),
  def('sp_tramway', ['Tramway with a running tram', 'Tramvay hattı ve tramvay'], 'structure', [pNum('half', ['Half length', 'Yarı uzunluk'], 132, 30, 200)], tramway, ['tram']),
  def('sp_tram', ['Tram', 'Tramvay'], 'vehicle', [pColor('color', ['Colour', 'Renk'], YELLOW)], (b, p) => tramBody(b, str(p, 'color', YELLOW)), ['tram']),
  def('sp_sail', ['Shade sail', 'Gölgelik'], 'structure', [pNum('size', ['Size', 'Boyut'], 8, 4, 14, 0.5), pNum('height', ['Height', 'Yükseklik'], 5.4, 3, 9, 0.1), pColor('color', ['Colour', 'Renk'], CORAL)], sail, ['gap']),
  def('sp_steps', ['Seating steps', 'Oturma basamakları'], 'structure', [pNum('width', ['Width', 'Genişlik'], 16, 3, 40, 0.5), pNum('rows', ['Rows', 'Sıra'], 4, 1, 8)], steps, ['skate']),
  def('sp_gable', ['Gable with a mural', 'Duvar resimli kalkan duvar'], 'urban', [pNum('width', ['Width', 'Genişlik'], 17.7, 6, 30, 0.1), pNum('height', ['Height', 'Yükseklik'], 23, 6, 40, 0.1)], gable, ['graffiti']),
  def('sp_board', ['Skateboard', 'Kaykay'], 'prop', [pColor('color', ['Colour', 'Renk'], TEAL), pBool('flipped', ['Upside down', 'Ters'], false)], board, ['skate']),
]);
