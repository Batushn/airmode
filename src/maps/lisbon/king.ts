// King José I on his horse in the middle of Praça do Comércio (Machado de Castro, cast 1774). The king in armour under a plumed helmet holds the
// baton, the horse steps over snakes with the right foreleg raised. On the east side of the pedestal Triumph leads a horse over fallen enemies,
// on the west Fame with her trumpet walks beside an elephant; on the south face the bronze relief of the king's generosity under the medallion of
// Pombal, on the north the inscription and the arms. All bronze is drawn as lofted bodies with a green patina, lighter where rain washes it and
// darker underneath, run-off staining the limestone below. Horse walking south (+Z), hooves on y = 0 of the plinth.
import { prefab } from '../../world/prefabs/industrial/define';
import type { Kit, P3 } from '../../world/prefabs/industrial/kit';
import { loft, marble, pedestal, TEX, thrifty } from '../ephesus/stone';
import { LIOZ, LIOZ_DARK } from './monuments';

/** Weathered bronze: verdigris on top, nearly black in the folds. */
const PATINA = '#527a69';
type Sec = [x: number, y: number, z: number, ra: number, rb: number];
interface SweepOpts { nu?: number; per?: number; ref?: P3; fold?: (w: number, v: number) => number; s?: number }

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: P3): P3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const smooth = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Quality of the current level: 1 near, about a half far away. */
let Q = 1;

/**
 * Smooth body through a chain of elliptic sections (Catmull-Rom between them): `ra` across the reference axis, `rb` in the plane of the path.
 * The patina is baked into the vertex shade: lighter facing up, darker facing down and near the plinth.
 */
function sweep(k: Kit, secs: Sec[], o: SweepOpts = {}): void {
  const s = o.s ?? 1, per = Math.max(1, Math.round((o.per ?? 2) * Q)), n = secs.length, nv = (n - 1) * per, nu = Math.max(6, Math.round((o.nu ?? 12) * Q)), ref = o.ref ?? [1, 0, 0];
  const C: P3[] = [], R: [number, number][] = [];
  for (let j = 0; j <= nv; j++) {
    const t = j / per, i = Math.min(n - 2, Math.floor(t)), f = t - i, p0 = secs[Math.max(0, i - 1)]!, p1 = secs[i]!, p2 = secs[i + 1]!, p3 = secs[Math.min(n - 1, i + 2)]!;
    const cr = (q: number): number => { const a = p0[q]!, b = p1[q]!, c = p2[q]!, d = p3[q]!; return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); };
    C.push([cr(0) * s, cr(1) * s, cr(2) * s]); R.push([(p1[3] + (p2[3] - p1[3]) * f) * s, (p1[4] + (p2[4] - p1[4]) * f) * s]);
  }
  const N: P3[] = [], B: P3[] = [];
  for (let j = 0; j <= nv; j++) {
    const t = unit(sub(C[Math.min(nv, j + 1)]!, C[Math.max(0, j - 1)]!)); let m = sub(ref, t.map((x) => x * dot(ref, t)) as P3);
    if (Math.hypot(...m) < 1e-3) m = sub([0, 1, 0], t.map((x) => x * t[1]) as P3);
    m = unit(m); N.push(m); B.push(cross(t, m));
  }
  const at = (u: number, v: number): [P3, number] => {
    const j = Math.round(v * nv), w = u * Math.PI * 2, f = o.fold ? o.fold(w, v) : 1, [ra, rb] = R[j]!, c = Math.cos(w), sn = Math.sin(w), n = N[j]!, b = B[j]!, p = C[j]!;
    const ny = (n[1] * c * rb + b[1] * sn * ra) / (Math.hypot(c * rb, sn * ra) || 1);
    return [[p[0] + (n[0] * c * ra + b[0] * sn * rb) * f, p[1] + (n[1] * c * ra + b[1] * sn * rb) * f, p[2] + (n[2] * c * ra + b[2] * sn * rb) * f], ny];
  };
  k.grid(nu, nv, (u, v) => at(u, v)[0], { shade: (u, v) => { const [p, ny] = at(u, v); return (0.34 + 0.66 * (0.5 + 0.5 * ny) ** 1.4) * (0.7 + 0.3 * smooth(0, 0.6, p[1])) * (0.9 + 0.1 * Math.sin(p[0] * 9.1 + p[1] * 2.3 + p[2] * 7.7)); } });
}
const bronze = (k: Kit): Kit => k.matte(PATINA, 0);

/** Horse at `s` times life size (withers 1.6 m). `raise` lifts a foreleg, `turn` bends the head and neck sideways. */
function horse(k: Kit, s: number, o: { raise?: 1 | -1 | 0; turn?: number; step?: number } = {}): void {
  const raise = o.raise ?? 1, turn = o.turn ?? 0, step = o.step ?? 0.1;
  bronze(k);
  // Barrel from the buttocks to the chest
  sweep(k, [[0, 1.32, -0.87, 0.03, 0.05], [0, 1.31, -0.8, 0.16, 0.22], [0, 1.29, -0.66, 0.25, 0.33], [0, 1.25, -0.45, 0.28, 0.36], [0, 1.2, -0.15, 0.29, 0.35], [0, 1.2, 0.15, 0.3, 0.35], [0, 1.24, 0.42, 0.28, 0.37], [0, 1.27, 0.62, 0.24, 0.36], [0, 1.24, 0.78, 0.17, 0.27], [0, 1.22, 0.86, 0.03, 0.06]], { s, nu: 18, per: 3 });
  // Neck arched up, the head drawn in
  const tx = (y: number): number => turn * Math.max(0, y - 1.5) * 0.5;
  sweep(k, [[0, 1.4, 0.55, 0.19, 0.3], [tx(1.62), 1.62, 0.78, 0.15, 0.24], [tx(1.86), 1.86, 0.95, 0.12, 0.18], [tx(2), 2.0, 1.03, 0.1, 0.14], [tx(2.06), 2.06, 1.07, 0.06, 0.08]], { s, nu: 12, per: 3 });
  const hx = tx(2.06);
  sweep(k, [[hx, 2.07, 1.0, 0.04, 0.05], [hx, 2.02, 1.06, 0.1, 0.15], [hx, 1.87, 1.17, 0.095, 0.13], [hx, 1.71, 1.27, 0.075, 0.09], [hx, 1.59, 1.33, 0.065, 0.075], [hx, 1.53, 1.37, 0.03, 0.035]], { s, nu: 12, per: 2 });
  for (const e of [-1, 1]) k.cyl([(hx + e * 0.05) * s, 2.05 * s, 1.01 * s], [(hx + e * 0.075) * s, 2.2 * s, 1.04 * s], 0.032 * s, 0.006 * s, 5);
  // Mane along the crest and the forelock, the tail falling in strands
  sweep(k, [[0, 1.68, 0.5, 0.03, 0.04], [tx(1.86), 1.86, 0.69, 0.04, 0.08], [tx(2.02), 2.02, 0.86, 0.035, 0.08], [hx, 2.12, 0.98, 0.03, 0.06], [hx, 2.1, 1.06, 0.02, 0.05]], { s, nu: 6, per: 2, fold: (w, v) => 1 + 0.25 * Math.sin(w * 3 + v * 20) });
  sweep(k, [[0, 1.45, -0.8, 0.05, 0.05], [0, 1.42, -0.9, 0.07, 0.07], [0.02, 1.2, -0.98, 0.09, 0.08], [0.04, 0.92, -1.0, 0.1, 0.07], [0.03, 0.66, -0.97, 0.08, 0.05], [0.02, 0.52, -0.94, 0.02, 0.02]], { s, nu: 10, per: 2, fold: (w) => 1 + 0.18 * Math.sin(w * 7) });
  // Legs: forearm and gaskin, knee and hock, cannon, fetlock, pastern and hoof
  const fore = (x: number, up: boolean): Sec[] => up
    ? [[x, 1.1, 0.62, 0.11, 0.14], [x, 0.95, 0.66, 0.085, 0.11], [x, 0.8, 0.86, 0.06, 0.065], [x, 0.75, 0.94, 0.055, 0.06], [x, 0.58, 0.9, 0.042, 0.045], [x, 0.44, 0.86, 0.042, 0.05], [x, 0.38, 0.82, 0.035, 0.04], [x, 0.34, 0.78, 0.05, 0.055], [x, 0.3, 0.74, 0.06, 0.065], [x, 0.29, 0.73, 0.01, 0.01]]
    : [[x, 1.1, 0.62, 0.11, 0.14], [x, 0.92, 0.6, 0.085, 0.11], [x, 0.62, 0.62, 0.06, 0.065], [x, 0.5, 0.63, 0.055, 0.06], [x, 0.38, 0.63, 0.04, 0.045], [x, 0.2, 0.63, 0.042, 0.05], [x, 0.12, 0.66, 0.035, 0.04], [x, 0.07, 0.68, 0.05, 0.055], [x, 0.0, 0.7, 0.06, 0.065], [x, -0.005, 0.7, 0.01, 0.01]];
  const hind = (x: number, d: number): Sec[] => [[x, 1.15, -0.5, 0.16, 0.24], [x, 0.92, -0.42, 0.13, 0.17], [x, 0.72, -0.58 + d * 0.3, 0.075, 0.1], [x, 0.56, -0.7 + d * 0.5, 0.05, 0.07], [x, 0.4, -0.66 + d * 0.7, 0.042, 0.048], [x, 0.2, -0.62 + d * 0.9, 0.042, 0.05], [x, 0.12, -0.58 + d, 0.035, 0.04], [x, 0.07, -0.56 + d, 0.05, 0.055], [x, 0.0, -0.54 + d, 0.06, 0.065], [x, -0.005, -0.54 + d, 0.01, 0.01]];
  for (const e of [-1, 1]) { sweep(k, fore(e * 0.16, raise === e), { s, nu: 9, per: 2 }); sweep(k, hind(e * 0.17, e * step), { s, nu: 9, per: 2 }); }
}

/** Standing draped figure, `s` times 1.75 m, facing +Z. Fame has wings and a trumpet, Triumph holds the reins forward. */
function figure(k: Kit, s: number, o: { pose: 'trumpet' | 'reins' | 'stand' | 'seated'; seed?: number; wings?: boolean }): void {
  const p = (o.seed ?? 1) * 1.37, seated = o.pose === 'seated';
  bronze(k);
  if (seated) sweep(k, [[0, 0, 0.32, 0.2, 0.06], [0, 0.45, 0.3, 0.2, 0.08], [0, 0.55, 0.12, 0.21, 0.2], [0, 0.62, -0.05, 0.19, 0.15], [0, 0.95, -0.05, 0.16, 0.12], [0, 1.0, -0.05, 0.15, 0.11]], { s, nu: 12, per: 2, fold: (w, v) => 1 + 0.05 * Math.sin(w * 9 + p) * (1 - v) });
  else sweep(k, [[0, 0, 0.02, 0.27, 0.22], [0, 0.25, 0.01, 0.25, 0.2], [0, 0.6, 0, 0.21, 0.17], [0, 0.95, 0, 0.17, 0.13], [0, 1.05, 0, 0.15, 0.11]], { s, nu: 16, per: 2, fold: (w, v) => 1 + 0.07 * Math.sin(w * 11 + p + v * 2) * (1 - v * 0.8) });
  const y0 = seated ? -0.05 : 0;
  sweep(k, [[0, 1.05 + y0, 0, 0.15, 0.11], [0, 1.25 + y0, 0.01, 0.17, 0.12], [0, 1.4 + y0, 0, 0.2, 0.11], [0, 1.47 + y0, 0, 0.1, 0.07], [0, 1.52 + y0, 0, 0.05, 0.05]], { s, nu: 12, per: 2 });
  sweep(k, [[0, 1.52 + y0, 0.01, 0.05, 0.05], [0, 1.57 + y0, 0.02, 0.08, 0.09], [0, 1.66 + y0, 0.02, 0.09, 0.1], [0, 1.74 + y0, 0, 0.075, 0.085], [0, 1.78 + y0, -0.01, 0.02, 0.02]], { s, nu: 10, per: 2 });
  const arm = (pts: P3[]): void => sweep(k, pts.map((q, i): Sec => [q[0], q[1] + y0, q[2], [0.06, 0.05, 0.042, 0.035][i] ?? 0.03, [0.06, 0.05, 0.042, 0.035][i] ?? 0.03]), { s, nu: 7, per: 2, ref: [0, 0, 1] });
  if (o.pose === 'trumpet') { arm([[0.19, 1.4, 0], [0.25, 1.45, 0.22], [0.1, 1.6, 0.26], [0.06, 1.63, 0.2]]); k.cyl([0.03 * s, (1.66 + y0) * s, 0.14 * s], [0.06 * s, (1.86 + y0) * s, 0.95 * s], 0.014 * s, 0.065 * s, 8); }
  else if (o.pose === 'reins') arm([[0.19, 1.4, 0], [0.27, 1.16, 0.1], [0.3, 1.02, 0.36], [0.3, 1.0, 0.42]]);
  else arm([[0.19, 1.4, 0], [0.26, 1.12, 0.02], [0.24, 0.9, 0.12], [0.22, 0.86, 0.16]]);
  arm([[-0.19, 1.4, 0], [-0.26, 1.12, -0.02], [-0.24, 0.88, 0.06], [-0.22, 0.84, 0.1]]);
  if (o.wings) for (const e of [-1, 1]) k.grid(Math.max(3, Math.round(6 * Q)), 3, (u, v) => [e * (0.08 + u * 0.55 - v * 0.15 * u) * s, (1.38 + y0 + u * 0.55 - v * (0.75 - u * 0.4)) * s, (-0.12 - u * 0.35 + 0.04 * Math.sin(v * 6 + u * 4)) * s], { back: true, shade: (u, v) => 0.55 + 0.4 * (1 - v) * (0.7 + 0.3 * u) });
}

/** A fallen enemy on his back, raising a shield. */
function fallen(k: Kit, s: number): void {
  bronze(k);
  sweep(k, [[-0.92, 0.1, 0, 0.08, 0.1], [-0.5, 0.13, 0, 0.11, 0.15], [0, 0.17, 0, 0.13, 0.2], [0.4, 0.2, 0.05, 0.14, 0.22], [0.58, 0.22, 0.05, 0.07, 0.07], [0.72, 0.28, 0.08, 0.1, 0.1], [0.82, 0.3, 0.08, 0.02, 0.02]], { s, nu: 10, per: 2 });
  sweep(k, [[0.45, 0.3, 0.2, 0.05, 0.05], [0.5, 0.6, 0.35, 0.045, 0.045], [0.55, 0.82, 0.32, 0.04, 0.04]], { s, nu: 6, per: 2, ref: [0, 0, 1] });
  k.cyl([0.55 * s, 0.8 * s, 0.4 * s], [0.62 * s, 0.86 * s, 0.5 * s], 0.25 * s, 0.25 * s, Math.max(8, Math.round(14 * Q)), { caps: true });
}

/** Elephant of Fame, about 2.2 m at the shoulder at s = 1, walking +Z. */
function elephant(k: Kit, s: number): void {
  bronze(k);
  sweep(k, [[0, 1.55, -1.06, 0.1, 0.12], [0, 1.6, -0.98, 0.42, 0.52], [0, 1.65, -0.7, 0.58, 0.7], [0, 1.68, -0.2, 0.64, 0.74], [0, 1.72, 0.3, 0.62, 0.74], [0, 1.78, 0.65, 0.52, 0.66], [0, 1.8, 0.85, 0.3, 0.42], [0, 1.82, 0.92, 0.08, 0.1]], { s, nu: 16, per: 3 });
  sweep(k, [[0, 1.92, 0.7, 0.2, 0.24], [0, 1.98, 0.85, 0.32, 0.36], [0, 2.02, 1.0, 0.36, 0.4], [0, 1.9, 1.2, 0.3, 0.34], [0, 1.65, 1.32, 0.2, 0.22], [0, 1.5, 1.36, 0.14, 0.15]], { s, nu: 12, per: 2 });
  sweep(k, [[0, 1.5, 1.36, 0.14, 0.15], [0, 1.15, 1.45, 0.11, 0.12], [0, 0.8, 1.5, 0.09, 0.09], [0, 0.45, 1.55, 0.07, 0.07], [0, 0.25, 1.68, 0.06, 0.06], [0, 0.24, 1.82, 0.05, 0.05], [0, 0.32, 1.86, 0.02, 0.02]], { s, nu: 8, per: 2, fold: (w, v) => 1 + 0.06 * Math.sin(v * 60) });
  for (const e of [-1, 1]) {
    k.grid(Math.max(3, Math.round(5 * Q)), Math.max(3, Math.round(5 * Q)), (u, v) => [e * (0.3 + 0.36 * u * (1 - v * 0.3) + 0.12 * v) * s, (2.22 - v * 0.95 + 0.08 * Math.sin(u * 3)) * s, (0.98 - u * 0.5 + 0.05 * Math.sin(v * 3)) * s], { back: true, shade: (u, v) => 0.55 + 0.35 * (1 - v) });
    sweep(k, [[e * 0.18, 1.62, 1.24, 0.055, 0.055], [e * 0.22, 1.38, 1.55, 0.045, 0.045], [e * 0.2, 1.45, 1.82, 0.012, 0.012]], { s, nu: 6, per: 2 });
    for (const [z, up] of [[0.5, e > 0], [-0.62, false]] as const) sweep(k, up ? [[e * 0.36, 1.4, z, 0.25, 0.28], [e * 0.37, 0.95, z + 0.25, 0.21, 0.23], [e * 0.37, 0.55, z + 0.32, 0.21, 0.23], [e * 0.37, 0.4, z + 0.36, 0.24, 0.26], [e * 0.37, 0.39, z + 0.36, 0.02, 0.02]] : [[e * 0.36, 1.4, z, 0.25, 0.28], [e * 0.37, 0.8, z, 0.21, 0.23], [e * 0.37, 0.15, z + 0.02, 0.22, 0.24], [e * 0.37, 0.0, z + 0.02, 0.25, 0.27], [e * 0.37, -0.01, z + 0.02, 0.02, 0.02]], { s, nu: 10, per: 2 });
  }
  sweep(k, [[0, 1.75, -1.0, 0.04, 0.04], [0, 1.3, -1.12, 0.035, 0.035], [0, 0.95, -1.1, 0.03, 0.05], [0, 0.88, -1.08, 0.01, 0.01]], { s, nu: 5, per: 2 });
}

/** The king: armour, mantle, plumed helmet, the baton in the right hand and the reins in the left. Seat on the horse of `s` times life. */
function king(k: Kit, s: number): void {
  bronze(k);
  // Saddle cloth over the back, scalloped at the hem
  const bodyAt = (z: number): [number, number, number] => { const T: [number, number, number, number][] = [[-0.45, 1.25, 0.28, 0.36], [-0.15, 1.2, 0.29, 0.35], [0.15, 1.2, 0.3, 0.35], [0.42, 1.24, 0.28, 0.37], [0.62, 1.27, 0.24, 0.36]]; let i = 0; while (i < T.length - 2 && T[i + 1]![0] < z) i++; const a = T[i]!, b = T[i + 1]!, f = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0]))); return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f]; };
  k.grid(Math.max(6, Math.round(12 * Q)), Math.max(3, Math.round(6 * Q)), (u, v) => { const z = -0.32 + v * 0.74, [yc, ra, rb] = bodyAt(z), hem = 0.42 + 0.05 * Math.sin(v * Math.PI * 4), a = (0.5 - u) * Math.PI * 2 * hem; return [Math.sin(a) * (ra + 0.025) * s, (yc + Math.cos(a) * (rb + 0.025)) * s, z * s]; }, { shade: (u) => 0.6 + 0.4 * Math.cos((u - 0.5) * Math.PI) });
  // Hips and the cuirass, neck, head under the helmet
  sweep(k, [[0, 1.58, 0.1, 0.12, 0.1], [0, 1.62, 0.1, 0.17, 0.14], [0, 1.78, 0.08, 0.15, 0.11], [0, 1.98, 0.08, 0.19, 0.125], [0, 2.12, 0.07, 0.21, 0.11], [0, 2.2, 0.07, 0.1, 0.07], [0, 2.26, 0.08, 0.055, 0.055]], { s, nu: 14, per: 2 });
  sweep(k, [[0, 2.26, 0.09, 0.05, 0.05], [0, 2.31, 0.1, 0.08, 0.09], [0, 2.4, 0.1, 0.09, 0.1], [0, 2.48, 0.09, 0.07, 0.08], [0, 2.52, 0.09, 0.02, 0.02]], { s, nu: 12, per: 2 });
  sweep(k, [[0, 2.4, 0.08, 0.1, 0.11], [0, 2.47, 0.08, 0.1, 0.115], [0, 2.55, 0.07, 0.07, 0.08], [0, 2.58, 0.07, 0.015, 0.015]], { s, nu: 12, per: 2 });
  for (let i = 0; i < 5; i++) { const dx = (i - 2) * 0.035; sweep(k, [[dx, 2.56, 0.07, 0.03, 0.03], [dx * 1.5, 2.7, 0.0, 0.04, 0.035], [dx * 2.4, 2.8, -0.14, 0.035, 0.03], [dx * 3, 2.78, -0.3, 0.012, 0.012]], { s, nu: 5, per: 2, ref: [0, 0, 1] }); }
  // Legs along the horse's sides, boots in the stirrups
  for (const e of [-1, 1]) sweep(k, [[e * 0.12, 1.64, 0.08, 0.09, 0.09], [e * 0.3, 1.5, 0.26, 0.08, 0.075], [e * 0.35, 1.38, 0.3, 0.065, 0.065], [e * 0.36, 1.05, 0.22, 0.05, 0.055], [e * 0.36, 0.99, 0.3, 0.045, 0.05], [e * 0.36, 0.98, 0.4, 0.015, 0.02]], { s, nu: 8, per: 2 });
  // Right arm with the baton, left arm with the reins
  const arm = (pts: Sec[]): void => sweep(k, pts, { s, nu: 7, per: 2, ref: [0, 0, 1] });
  arm([[0.21, 2.12, 0.07, 0.07, 0.07], [0.3, 1.9, 0.14, 0.055, 0.055], [0.34, 1.9, 0.36, 0.045, 0.045], [0.35, 1.92, 0.42, 0.05, 0.05], [0.35, 1.93, 0.45, 0.01, 0.01]]);
  k.cyl([0.35 * s, 1.84 * s, 0.36 * s], [0.37 * s, 2.16 * s, 0.66 * s], 0.025 * s, 0.022 * s, 6);
  arm([[-0.21, 2.12, 0.07, 0.07, 0.07], [-0.3, 1.87, 0.12, 0.055, 0.055], [-0.16, 1.8, 0.34, 0.045, 0.045], [-0.12, 1.8, 0.4, 0.05, 0.05], [-0.1, 1.8, 0.43, 0.01, 0.01]]);
  for (const e of [-1, 1]) k.tube([[-0.12 * s, 1.8 * s, 0.42 * s], [e * 0.1 * s, 1.72 * s, 0.9 * s], [e * 0.07 * s, 1.62 * s, 1.3 * s]], 0.008 * s, 4, { solid: false });
  // Mantle from the shoulders over the croup, in folds
  k.grid(Math.max(6, Math.round(12 * Q)), Math.max(3, Math.round(6 * Q)), (u, v) => { const t = u * 2 - 1, w = 1 - t * t; return [t * (0.22 + 0.24 * v) * s, (2.15 - v * 0.62 - 0.05 * w * v) * s, (-0.03 - 0.05 * w - v * (0.42 + 0.06 * w) + 0.035 * Math.sin(u * Math.PI * 6) * v) * s]; }, { back: true, shade: (u, v) => (0.55 + 0.4 * (1 - v)) * (0.85 + 0.15 * Math.sin(u * Math.PI * 6)) });
}

/** Snakes under the raised hoof. */
function snakes(k: Kit, s: number): void {
  bronze(k);
  for (let i = 0; i < 3; i++) sweep(k, Array.from({ length: 7 }, (_, j): Sec => [-0.28 + j * 0.11, 0.035 + 0.025 * Math.sin(j + i), 0.6 + i * 0.12 + 0.08 * Math.sin(j * 1.7 + i), j === 6 ? 0.008 : 0.03, j === 6 ? 0.008 : 0.03]), { s, nu: 6, per: 2, ref: [0, 1, 0] });
}

const lx_king = thrifty(prefab({
  id: 'lx_king', en: 'Statue of King José I', tr: 'Kral I. José heykeli', cat: 'structure', tags: ['lisbon', 'landmark'], tex: TEX,
  build(k) {
    k.solid = 'concrete';
    // Platform of three steps, the pedestal, plinths for the groups on its east and west sides
    marble(k, 'paving', LIOZ_DARK); for (let i = 0; i < 3; i++) k.box(0, 0.2 + i * 0.4, 0, 19 - i * 1.6, 0.4, 15 - i * 1.6, { bevel: 0.03, skip: '-y' });
    const y0 = 1.2, top = y0 + 8.2;
    pedestal(k, 0, y0, 0, 8.6, 1.4, 11.6, LIOZ);
    for (const e of [-1, 1]) pedestal(k, e * 5.3, y0, 0, 2.8, 1.4, 6.8, LIOZ_DARK);
    marble(k, 'ashlar', LIOZ); k.box(0, y0 + 1.4 + 2.0, 0, 6.6, 4.0, 9.4, { bevel: 0.08 });
    marble(k, 'plain', LIOZ); loft(k, [-3.3, -4.7, 3.3, 4.7], y0 + 5.4, [[0, 0], [0.3, 0.25], [0.3, 0.45], [0.1, 0.6]], {});
    pedestal(k, 0, y0 + 6.0, 0, 5.4, 2.2, 7.6, LIOZ);
    k.hit(null, () => {
      // North face: the inscription and the arms over it
      k.at(0, 0, -4.72, () => { marble(k, 'letters', [0.93, 0.9, 0.83]); k.box(0, y0 + 3.0, 0, 4.2, 1.7, 0.08, { bevel: 0.02 }); marble(k, 'plain', [0.95, 0.92, 0.85]); k.at(0, y0 + 4.75, 0, () => k.poly([[-0.7, 0.6], [0.7, 0.6], [0.7, -0.15], [0, -0.75], [-0.7, -0.15]], [], 0.16, { bevel: 0.03 })); }, 180);
      // South face: the bronze relief in a frame, the medallion of Pombal above on the upper pedestal
      k.matte('#2c3f35', 0); k.box(0, y0 + 3.4, 4.74, 5.0, 2.6, 0.08);
      for (const [x, y, w, h] of [[0, y0 + 4.74, 5.3, 0.14], [0, y0 + 2.06, 5.3, 0.14], [-2.58, y0 + 3.4, 0.14, 2.6], [2.58, y0 + 3.4, 0.14, 2.6]] as const) k.box(x, y, 4.8, w, h, 0.12, { bevel: 0.03 });
      k.at(0, y0 + 6.9, 3.82, () => { k.matte('#2c3f35', 0); k.cyl([0, 0, 0], [0, 0, 0.12], 0.72, 0.72, 20, { caps: true }); k.tube(Array.from({ length: 17 }, (_, i): P3 => [Math.cos(i / 16 * Math.PI * 2) * 0.7, Math.sin(i / 16 * Math.PI * 2) * 0.7, 0.14]), 0.06, 5, { solid: false }); });
      // Pombal in profile, low relief
      k.at(0, y0 + 6.9, 3.97, () => { Q = 0.7; bronze(k); sweep(k, [[0, -0.5, 0, 0.02, 0.02], [0, -0.42, 0, 0.32, 0.05], [0, -0.28, 0, 0.26, 0.05], [0, -0.12, 0, 0.1, 0.05], [0.02, 0.02, 0, 0.13, 0.06], [0.02, 0.2, 0, 0.14, 0.06], [0.01, 0.33, 0, 0.1, 0.05], [0, 0.38, 0, 0.02, 0.02]], { nu: 10, per: 2 }); Q = 1; });
    });
    // Relief of the king's generosity: figures in low relief before columns and an arch, the king seated on the left
    k.detail(110, () => k.hit(null, () => {
      Q = 0.6;
      const base = y0 + 2.25;
      bronze(k); for (const x of [-1.2, 1.4]) k.box(x, base + 1.15, 4.82, 0.22, 2.2, 0.06); k.tube(Array.from({ length: 9 }, (_, i): P3 => [-1.2 + 2.6 * (i / 8), base + 2.2 + 0.45 * Math.sin((i / 8) * Math.PI), 4.82]), 0.08, 4, { solid: false });
      k.at(-1.9, base, 4.8, () => { bronze(k); k.box(0, 0.35, 0, 0.7, 0.7, 0.16); figure(k, 0.62, { pose: 'seated', seed: 2 }); }, 0, 0, 0, [1, 1, 0.3]);
      for (const [x, pose, seed, h] of [[-0.9, 'stand', 3, 0.95], [-0.3, 'reins', 4, 1.0], [0.35, 'stand', 5, 0.92], [0.95, 'trumpet', 6, 0.98], [1.6, 'stand', 7, 0.85], [2.1, 'reins', 8, 0.9]] as const) k.at(x, base, 4.79, () => figure(k, h, { pose, seed }), (seed % 2 ? -1 : 1) * 25, 0, 0, [1.15, 1, 0.4]);
      Q = 1;
    }), true);
    // Run-off from the bronze: green streaks down the limestone, darker stains where the hooves stand
    k.detail(160, () => {
      for (const [yaw, d, w] of [[0, 3.82, 5.4], [180, 3.82, 5.4], [90, 2.72, 7.6], [-90, 2.72, 7.6]] as const) k.at(0, 0, 0, () => { for (let i = 0; i < 4; i++) k.decal(i % 2 ? 'streak0' : 'streak1', -w * 0.36 + (w * 0.72 * i) / 3 + Math.sin(i * 7 + yaw) * 0.3, top - 0.9, 0.9, 1.9, { z: d + 0.015, tint: '#467a62', alpha: 1 }); }, yaw);
      for (const e of [-1, 1]) k.at(e * 5.3, 0, 0, () => { for (const [yaw, d, w] of [[0, 3.42, 2.8], [180, 3.42, 2.8], [e * 90, 1.42, 6.8]] as const) k.at(0, 0, 0, () => { for (let i = 0; i < 2; i++) k.decal(i ? 'streak0' : 'leak', -w * 0.25 + w * 0.5 * i, y0 + 0.75, 0.8, 1.3, { z: d + 0.015, tint: '#3d6b58', alpha: 0.8 }); }, yaw); });
      k.floor('stain0', 0, top + 0.005, 0, 2.6, 4.6, 0, 0.55, '#2f3a33');
      for (const [x, z] of [[-0.36, 1.57], [-0.38, -1.22], [0.38, -1.0]] as const) k.floor('soot', x, top + 0.01, z, 0.7, 0.8, 0, 0.6);
      for (const e of [-1, 1]) k.floor('stain0', e * 5.3, y0 + 1.405, 0, 2.2, 4.6, 0, 0.5, '#2f3a33');
    });
    // Horse and king, near and far
    const group = (): void => {
      k.at(0, top, 0, () => { horse(k, 2.25, { raise: 1 }); king(k, 2.25); snakes(k, 2.25); });
      k.at(5.3, y0 + 1.4, 0.4, () => { horse(k, 1.18, { raise: -1, turn: 0.4, step: -0.12 }); k.at(0.85, 0, -0.3, () => figure(k, 1.3, { pose: 'reins', seed: 3 }), -10); k.at(-0.1, 0, 1.6, () => fallen(k, 1.15), 180); }, 10);
      k.at(-5.3, y0 + 1.4, 0.2, () => { elephant(k, 1.0); k.at(-1.0, 0, 0.9, () => figure(k, 1.3, { pose: 'trumpet', seed: 5, wings: true }), 25); k.at(0.2, 0, 2.1, () => fallen(k, 1.1), 15); }, -10);
    };
    k.hit(null, () => { k.range = [0, 60]; Q = 0.8; group(); k.range = [60, 1e5]; Q = 0.45; group(); k.range = undefined; Q = 1; });
    k.cbox(0, top + 3.2, 0.2, 1.6, 6.4, 5.2);
    for (const e of [-1, 1]) k.cbox(e * 5.3, y0 + 1.4 + 1.3, 0.3, 1.8, 2.6, 4.4);
  },
}));

export const KING_PREFABS = [lx_king];
