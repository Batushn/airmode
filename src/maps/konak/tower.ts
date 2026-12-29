// The clock tower of Konak Square (1901, Raymond Charles Péré). One description of the stonework builds the picture and the collision mesh, so the arches
// of the fountains, the gallery and the belfry are as open as they look.
import * as THREE from 'three';
import type { PrefabResult } from '../../core/types';
import type { AtlasDraw } from '../../world/prefabs/urban/lib/atlas';
import type { Build, P2, P3, Surf } from '../../world/prefabs/urban/lib/build';
import { masonry } from './stone';

// The marble and the pale stone stand 10 to 15 % darker than they look in fresh photographs: a century of sea air and traffic sits on them, and the carving has to read
const R2 = Math.SQRT2, STONE = '#c6baa3', PALE = '#cdc4b2', MARBLE = '#d6d2ca', ROSE = '#d3b0a2', ONYX = '#ab9068', BRONZE = '#3d4a42', DARK = '#15120e';

/** Heights above the paving. */
export const Y = { top: 0.6, wall: 5.3, cornice: 5.75, plinth: 6.95, caps: 8.35, arcade: 9.2, roof: 9.75, shaft: 17.6, clock: 18.5, clockTop: 20.55, belfry: 21.0, belfryTop: 23.05, dome: 23.35, tip: 25 } as const;
/** Core of the base: half extent, half width of the diagonal faces, how far the fountain pavilions reach from the axis. */
export const BASE = { H: 3.36, hw: 1.03, D: 5.72, d0: 3.74 } as const;
const PODIUM = 1.76, SPRING = 3.5;
/** Head of the doors: feet of the horseshoe and its height. Nearly round, with only a hint of a point. */
const HEAD = { y: 3.2, h: 1.35 } as const;

/** Outline of the base with its four pavilions, grown outwards by `g`. */
function star(g: number): P2[] {
  const H = BASE.H + g, h = BASE.hw + g, D = BASE.D + g, c = H - R2 * h, out: P2[] = [];
  for (let q = 0; q < 4; q++) {
    const s = Math.round(Math.sin((q * Math.PI) / 2)), k = Math.round(Math.cos((q * Math.PI) / 2));
    for (const [x, z] of [[-c, H], [c, H], [(D - h) / R2, (D + h) / R2], [(D + h) / R2, (D - h) / R2]] as P2[]) out.push([x * k + z * s, -x * s + z * k]);
  }
  return out;
}
/** Octagon with cardinal faces of width `a` and a total width `W`. */
export function oct(W: number, a: number, g = 0): P2[] {
  const H = W / 2 + g, c = a / 2 + g * 0.4142, out: P2[] = [];
  for (let q = 0; q < 4; q++) { const s = Math.round(Math.sin((q * Math.PI) / 2)), k = Math.round(Math.cos((q * Math.PI) / 2)); for (const [x, z] of [[-c, H], [c, H]] as P2[]) out.push([x * k + z * s, -x * s + z * k]); }
  return out;
}
/** Walls between rings [outline, height], bottom to top. */
function loft(b: Build, s: Surf, rings: [P2[], number][], tone = 1): void {
  for (let i = 0; i + 1 < rings.length; i++) {
    const [p, y0] = rings[i]!, [q, y1] = rings[i + 1]!, n = p.length;
    for (let k = 0; k < n; k++) { const l = (k + 1) % n; b.quad(s, [p[k]![0], y0, p[k]![1]], [p[l]![0], y0, p[l]![1]], [q[l]![0], y1, q[l]![1]], [q[k]![0], y1, q[k]![1]], { tone }); }
  }
}
export function cap(b: Build, s: Surf, ring: P2[], y: number, up = true, hole?: P2[]): void {
  const v = (r: P2[]): THREE.Vector2[] => r.map((p) => new THREE.Vector2(p[0], p[1])), tri = THREE.ShapeUtils.triangulateShape(v(ring), hole ? [v(hole)] : []), all = hole ? [...ring, ...hole] : ring;
  // x, z seen from above runs clockwise in the plane of the shape
  const idx = tri.flatMap(([i, j, k]) => { const [A, B, C] = [all[i!]!, all[j!]!, all[k!]!], ccw = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0; return ccw === up ? [i!, k!, j!] : [i!, j!, k!]; });
  b.mesh(s, all.flatMap((p) => [p[0], y, p[1]]), all.flatMap(() => [0, up ? 1 : -1, 0]), idx, all.flatMap((p) => [p[0], p[1]]));
}
/** Runs `fn` in front of every side of an outline: x along the side, z outwards. */
export function sides(b: Build, ring: P2[], fn: (width: number, i: number) => void): void {
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]!, w = Math.hypot(q[0] - p[0], q[1] - p[1]); b.at([(p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2], () => fn(w, i), [0, (Math.atan2(-(q[1] - p[1]), q[0] - p[0]) * 180) / Math.PI, 0]); });
}

// ───────── arches

type Arch = 'horseshoe' | 'lobed' | 'pointed';
/** Left foot over the crown to the right foot of an opening of half width `n` at height 0; the horseshoe is wider above its feet. */
function archPts(kind: Arch, n: number, h: number, seg: number): P2[] {
  const out: P2[] = [];
  if (kind === 'pointed') { for (let i = 0; i <= seg; i++) { const t = i / seg, u = 1 - Math.abs(2 * t - 1); out.push([(t < 0.5 ? -1 : 1) * n * Math.cos((u * Math.PI) / 2) ** 0.8, h * Math.sin((u * Math.PI) / 2) ** 0.9]); } return out; }
  const r = n * 1.13, a0 = Math.acos(n / r), cy = r * Math.sin(a0);
  if (kind === 'horseshoe') {
    // Two centres a little apart make the slight point
    const k = Math.max(0.0, (h - cy - r) / r);
    for (let i = 0; i <= seg; i++) { const a = Math.PI + a0 - ((Math.PI + 2 * a0) * i) / seg, s = Math.sin(a), c = Math.cos(a); out.push([r * c, cy + r * s * (1 + k * Math.max(0, s) ** 3)]); }
    return out;
  }
  // Round shoulders, a cusp, a small round head
  const r1 = n * 0.62, y1 = h - r1, m = Math.max(3, seg >> 1), a1 = 0.95;
  for (let i = 0; i <= m; i++) { const a = Math.PI + a0 - ((Math.PI + a0 - (Math.PI - a1)) * i) / m; out.push([r * Math.cos(a), cy + r * Math.sin(a) * Math.min(1, (y1 - cy) / (r * Math.sin(a1)))]); }
  for (let i = 0; i <= m; i++) { const a = Math.PI + 0.35 - ((Math.PI + 0.7) * i) / m; out.push([r1 * Math.cos(a), y1 + r1 * Math.sin(a)]); }
  for (let i = m; i >= 0; i--) { const p = out[i]!; out.push([-p[0], p[1]]); }
  return out;
}
/** Panel of `w` x (y1 - y0) with arches cut in from below, front at z = 0. */
function arcade(b: Build, s: Surf, w: number, y0: number, y1: number, t: number, arches: { x: number; n: number; h: number; kind: Arch }[], seg: number, back = true): void {
  const poly: P2[] = [[-w / 2, y0]];
  for (const a of arches) for (const [x, y] of archPts(a.kind, a.n, a.h, seg)) poly.push([a.x + x, y0 + y]);
  poly.push([w / 2, y0], [w / 2, y1], [-w / 2, y1]);
  b.extrude(s, poly, t, [0, 0, -t / 2], { smooth: 40, caps: back ? 3 : 2 });
}

/** From some metres away leaves have no soft edges and the small stars of the carving are flat lozenges. Set while the middle shape is built. */
let plain = false;
/** Column with base, slightly swollen shaft and a leafy capital, `r` at the foot. */
function column(b: Build, shaft: Surf, white: Surf, x: number, z: number, y0: number, y1: number, r: number, fine: boolean): void {
  const h = y1 - y0, c = Math.min(0.34, h * 0.2), f = Math.min(0.14, h * 0.09), seg = fine ? (plain ? 8 : 14) : 7;
  b.box(white, [r * 2.7, f * 0.45, r * 2.7], [x, y0 + f * 0.22, z], { skip: 'y' }); b.box(white, [r * 3, c * 0.24, r * 3], [x, y1 - c * 0.12, z]);
  if (!fine) { b.cyl(shaft, [r, r * 0.88], h - c - f * 0.4, [x, y0 + f * 0.4 + (h - c - f * 0.4) / 2, z], { seg, caps: 0 }); b.cyl(white, [r * 0.95, r * 1.45], c * 0.8, [x, y1 - c * 0.6, z], { seg, caps: 0 }); return; }
  if (plain) {
    b.lathe(white, [[r * 1.34, y0 + f * 0.4], [r * 1.2, y0 + f * 0.8], [r, y0 + f * 1.1]], [x, 0, z], { seg }); b.lathe(shaft, [[r, y0 + f * 1.1], [r * 0.88, y1 - c]], [x, 0, z], { seg }); b.lathe(white, [[r * 1.02, y1 - c], [r * 1.02, y1 - c * 0.6], [r * 1.5, y1 - c * 0.24]], [x, 0, z], { seg });
    for (let i = 0; i < 8; i++) { const a = i * 45 + 22.5, q = (a * Math.PI) / 180, up = i % 2, k = r * (up ? 1.36 : 1.16); b.box(white, [r * 0.5, c * 0.34, r * 0.24], [x + Math.sin(q) * k, y1 - c * (up ? 0.42 : 0.7), z + Math.cos(q) * k], { rot: [22, a, 0], skip: 'zyYxX' }); }
    return;
  }
  b.lathe(white, [[r * 1.32, y0 + f * 0.4], [r * 1.36, y0 + f * 0.6], [r * 1.12, y0 + f * 0.75], [r * 1.18, y0 + f * 0.92], [r, y0 + f * 1.1]], [x, 0, z], { seg });
  b.lathe(shaft, [[r, y0 + f * 1.1], [r * 1.03, y0 + h * 0.35], [r * 0.88, y1 - c]], [x, 0, z], { seg });
  b.lathe(white, [[r * 0.9, y1 - c], [r * 1.12, y1 - c * 0.95], [r * 0.95, y1 - c * 0.88], [r * 1.05, y1 - c * 0.6], [r * 1.5, y1 - c * 0.24]], [x, 0, z], { seg });
  // Two rows of leaves
  for (let i = 0; i < 8; i++) { const a = i * 45 + 22.5, q = (a * Math.PI) / 180, up = i % 2; b.box(white, [r * 0.5, c * 0.34, r * 0.24], [x + Math.sin(q) * r * (up ? 1.36 : 1.16), y1 - c * (up ? 0.42 : 0.7), z + Math.cos(q) * r * (up ? 1.36 : 1.16)], { rot: [22, a, 0], bevel: r * 0.08 }); }
}

// ───────── carving

/** Bar of the lattice from a to c, trapezoid section, on the plane z = 0. */
function bar(b: Build, s: Surf, a: P2, c: P2, w: number, d: number): void {
  const l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 0.02) return;
  const u = -(c[1] - a[1]) / l, v = (c[0] - a[0]) / l, W = w / 2, T = W * 0.62, P = (p: P2, k: number, z: number): P3 => [p[0] + u * k, p[1] + v * k, z];
  if (plain) { b.quad(s, P(a, -W, d), P(c, -W, d), P(c, W, d), P(a, W, d)); return; }
  b.quad(s, P(a, -T, d), P(c, -T, d), P(c, T, d), P(a, T, d)); b.quad(s, P(a, -W, 0), P(c, -W, 0), P(c, -T, d), P(a, -T, d), { tone: 0.8 }); b.quad(s, P(a, T, d), P(c, T, d), P(c, W, 0), P(a, W, 0), { tone: 0.8 });
}
interface Hole2 { x0: number; x1: number; y0: number; y1: number }
/** Net of lozenges with a four-pointed star in each, the skin of the shaft. */
function lattice(b: Build, s: Surf, w: number, y0: number, y1: number, holes: Hole2[] = [], sx = 0.25, sy = 0.34): void {
  const x0 = -w / 2, n = Math.max(1, Math.round(w / sx)), dx = w / n, m = Math.max(1, Math.round((y1 - y0) / sy)), dy = (y1 - y0) / m, inside = (x: number, y: number): boolean => holes.some((h) => x > h.x0 && x < h.x1 && y > h.y0 && y < h.y1);
  for (const sg of [1, -1]) for (let k = sg > 0 ? -m : 0; k < (sg > 0 ? n : n + m); k++) {
    // Steps of half a cell along the line, joined as long as they are on the panel
    let from: P2 | null = null, last: P2 | null = null;
    for (let i = 0; i <= m * 2; i++) {
      const y = y0 + (i * dy) / 2, x = x0 + (k + (sg * i) / 2) * dx, ok = x >= x0 - 1e-6 && x <= -x0 + 1e-6 && !inside(x, y);
      if (ok) { from ??= [x, y]; last = [x, y]; }
      if ((!ok || i === m * 2) && from && last) { bar(b, s, from, last, 0.05, 0.034); from = null; }
    }
  }
  for (let j = 0; j <= m * 2; j++) for (let i = 0; i < n; i++) {
    if (j % 2 === 0) continue;
    const x = x0 + (i + 0.5) * dx, y = y0 + (j * dy) / 2; if (inside(x, y)) continue; star4(b, s, x, y, dx * 0.27, dy * 0.27);
  }
  for (let j = 1; j < m; j++) for (let i = 1; i < n; i++) { const x = x0 + i * dx, y = y0 + j * dy; if (!inside(x, y)) star4(b, s, x, y, dx * 0.27, dy * 0.27); }
}
function star4(b: Build, s: Surf, x: number, y: number, rx: number, ry: number): void {
  if (plain) { const k = 0.8; b.quad(s, [x, y - ry * k, 0.02], [x + rx * k, y, 0.02], [x, y + ry * k, 0.02], [x - rx * k, y, 0.02]); return; }
  const P: number[] = [x, y, 0.03], N: number[] = [0, 0, 1], I: number[] = [];
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, k = i % 2 ? 0.45 : 1, u = Math.sin(a), v = Math.cos(a); P.push(x + u * rx * k, y + v * ry * k, 0); N.push(u * 0.6, v * 0.6, 0.55); I.push(0, 1 + ((i + 1) % 8), 1 + i); }
  b.mesh(s, P, N, I);
}
/** Raised moulding around a rectangle, without its foot (`open`) where it stands around an arch. */
function mould(b: Build, s: Surf, x: number, y: number, w: number, h: number, t = 0.05, d = 0.035, open = false): void {
  if (!open) b.box(s, [w + t, t, d], [x, y - h / 2, d / 2], { skip: 'z', bevel: 0 }); b.box(s, [w + t, t, d], [x, y + h / 2, d / 2], { skip: 'z' });
  for (const q of [-1, 1]) b.box(s, [t, h - t, d], [x + (q * w) / 2, y, d / 2], { skip: 'zyY' });
}
/** The ground of a carved panel: dust and shadow collect between the relief, so it is darker than the face of the wall. */
function recess(b: Build, s: Surf, x: number, y: number, w: number, h: number, tone = 0.7): void { b.quad(s, [x - w / 2, y - h / 2, 0.004], [x + w / 2, y - h / 2, 0.004], [x + w / 2, y + h / 2, 0.004], [x - w / 2, y + h / 2, 0.004], { tone }); }
/** Arabesque: a stem of scrolls with leaves inside w x h. */
function vine(b: Build, s: Surf, x: number, y: number, w: number, h: number, seed = 0): void {
  const up = h > w, L = up ? h : w, S = up ? w : h, n = Math.max(1, Math.round(L / (S * 0.95))), cell = L / n, r = Math.min(S, cell) * 0.42, put = (p: P2): P2 => (up ? [x + p[1], y + p[0]] : [x + p[0], y + p[1]]);
  for (let i = 0; i < n; i++) {
    const c = -L / 2 + (i + 0.5) * cell, f = (i + seed) % 2 ? 1 : -1; let last: P2 | null = null;
    for (let k = 0, m = plain ? 7 : 15; k <= m; k++) { const t = k / m, a = f * (Math.PI * (0.5 + 2.6 * t)), q = r * (1 - 0.82 * t), p = put([c + Math.cos(a) * q * 1.05, Math.sin(a) * q]); if (last) bar(b, s, last, p, S * 0.09, 0.022); last = p; }
    for (const [u, v] of [[-0.46, 0.34], [0.46, 0.34], [-0.46, -0.34], [0.46, -0.34], [0, 0]] as P2[]) { const p = put([c + u * cell, v * S]); star4(b, s, p[0], p[1], S * 0.13, S * 0.13); }
  }
}
/** Crescent and star, both raised, 'r' the outer radius. */
function crescent(b: Build, s: Surf, x: number, y: number, r: number): void {
  const pts: P2[] = [], n = 22, r1 = r * 0.8, dy = r * 0.27; // open at the top
  const a0 = 1.18; for (let i = 0; i <= n; i++) { const a = Math.PI / 2 + a0 * 0.52 + ((2 * Math.PI - a0 * 1.04) * i) / n; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  for (let i = n; i >= 0; i--) { const a = Math.PI / 2 + a0 * 0.62 + ((2 * Math.PI - a0 * 1.24) * i) / n; pts.push([Math.cos(a) * r1, dy * 0.7 + Math.sin(a) * r1]); }
  b.extrude(s, pts, 0.05, [x, y, 0.025], { caps: 2, smooth: 40 });
  const st: P2[] = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / 5, q = (i % 2 ? 0.4 : 1) * r * 0.34; return [Math.cos(a) * q, Math.sin(a) * q]; });
  b.extrude(s, st, 0.05, [x, y + r * 0.92, 0.025], { caps: 2 });
}
/** Battlement of lilies along a side: every unit has a stem, two arms and a head, with a drop-shaped hole between them. */
function crest(b: Build, s: Surf, w: number, y: number, unit: number, h: number, fine: boolean): void {
  const n = Math.max(1, Math.round(w / unit)), u = w / n;
  if (!fine) { for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * u; b.extrude(s, [[x - u * 0.5, y], [x + u * 0.5, y], [x + u * 0.42, y + h * 0.45], [x, y + h * 1.02], [x - u * 0.42, y + h * 0.45]], 0.1, [0, 0, -0.05]); } return; }
  const half: P2[] = plain ? [[0.5, 0], [0.5, 0.21], [0.34, 0.34], [0.47, 0.57], [0.21, 0.76], [0.08, 1]] : [[0.5, 0], [0.5, 0.2], [0.36, 0.26], [0.33, 0.4], [0.47, 0.48], [0.46, 0.66], [0.33, 0.72], [0.2, 0.7], [0.22, 0.86], [0.1, 1]];
  const poly: P2[] = [...half.map(([a, c]): P2 => [a * u, y + c * h]), ...[...half].reverse().map(([a, c]): P2 => [-a * u, y + c * h])];
  for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * u; b.extrude(s, poly.map(([a, c]): P2 => [a + x, c]), 0.1, [0, 0, -0.05]); }
}

// ───────── the building, used for the picture (fine and far) and for collisions

interface Set { stone: Surf; pale: Surf; marble: Surf; rose: Surf; onyx: Surf; dark: Surf; bronze: Surf }
const looks = (b: Build): Set => ({ stone: masonry(b, 'aged', STONE), pale: masonry(b, 'aged', PALE), marble: masonry(b, 'worn', MARBLE), rose: masonry(b, 'marble', ROSE), onyx: masonry(b, 'marble', ONYX), dark: b.pal(DARK, 0.9), bronze: b.pal(BRONZE, 0.5, 0.55) });

const SHAFT: [number, number] = [2.5, 1.55], CLOCK: [number, number] = [3.0, 1.74], HALL: [number, number] = [5.8, 3.74], BELL: [number, number] = [2.1, 1.16];

function structure(b: Build, s: Set, fine: boolean): void {
  const seg = fine ? (plain ? 12 : 18) : 8;
  // Four steps
  for (let i = 0; i < 4; i++) { const g = 1.4 - i * 0.35, y = 0.15 * i, ring = star(g); loft(b, s.marble, [[ring, i ? y : -0.25], [ring, y + 0.15]], 0.93); cap(b, s.marble, ring, y + 0.15, true, i < 3 ? star(g - 0.36) : undefined); }
  // Core of the base: door in the west, windows with the same grille on the other sides
  const core = oct(BASE.H * 2, 2 * (BASE.H - R2 * BASE.hw));
  sides(b, core, (w, i) => {
    if (i % 2) { b.quad(s.stone, [-w / 2, Y.top, 0], [w / 2, Y.top, 0], [w / 2, Y.wall, 0], [-w / 2, Y.wall, 0]); return; }
    const t = 0.42, y0 = HEAD.y; // jambs up to the feet of the arch
    for (const q of [-1, 1]) b.box(s.stone, [(w - 1.5) / 2, y0 - Y.top, t], [q * (0.75 + (w - 1.5) / 4), (y0 + Y.top) / 2, -t / 2], { skip: 'yYz' });
    arcade(b, s.stone, w, y0, Y.wall, t, [{ x: 0, n: 0.75, h: HEAD.h, kind: 'horseshoe' }], seg, false);
    b.quad(s.dark, [-1, Y.top, -0.5], [1, Y.top, -0.5], [1, 4.8, -0.5], [-1, 4.8, -0.5]);
  });
  // Fountain pavilions on the diagonals
  for (let q = 0; q < 4; q++) b.at([0, 0, 0], () => {
    const w = BASE.hw * 2, z0 = BASE.d0, z1 = BASE.D, m = z1 - z0;
    b.box(s.stone, [w - 0.06, PODIUM - Y.top - 0.1, m], [0, (PODIUM + Y.top - 0.1) / 2, (z0 + z1) / 2 - 0.03], { skip: 'yYz' }); b.box(s.marble, [w + 0.1, 0.1, m + 0.06], [0, PODIUM - 0.05, (z0 + z1) / 2 + 0.02], { skip: 'z', bevel: fine ? 0.02 : 0 });
    for (const x of [-1, 1]) { column(b, s.rose, s.marble, x * (w / 2 - 0.14), z1 - 0.14, PODIUM, SPRING, 0.105, fine); column(b, s.rose, s.marble, x * (w / 2 - 0.14), z0 + 0.13, PODIUM, SPRING, 0.105, fine); }
    const T = 0.27; b.at([0, 0, z1], () => arcade(b, s.stone, w, SPRING, Y.wall, T, [{ x: 0, n: 0.68, h: 1.36, kind: 'horseshoe' }], seg));
    for (const x of [-1, 1]) b.at([(x * w) / 2, 0, z0 + (m - T) / 2], () => arcade(b, s.stone, m - T, SPRING, Y.wall, T, [{ x: x * 0.02, n: 0.62, h: 1.3, kind: 'horseshoe' }], seg), [0, x * 90, 0]);
    b.quad(s.stone, [w / 2, Y.wall - 0.05, z0], [w / 2, Y.wall - 0.05, z1], [-w / 2, Y.wall - 0.05, z1], [-w / 2, Y.wall - 0.05, z0], { tone: 0.8 });
    // Bowl on its stem
    b.lathe(s.marble, fine ? [[0.17, PODIUM], [0.1, PODIUM + 0.09], [0.085, PODIUM + 0.6], [0.14, PODIUM + 0.68], [0.3, PODIUM + 0.76], [0.44, PODIUM + 0.9], [0.45, PODIUM + 0.95], [0.4, PODIUM + 0.95], [0.26, PODIUM + 0.82], [0, PODIUM + 0.79]] : [[0.12, PODIUM], [0.12, PODIUM + 0.68], [0.45, PODIUM + 0.95], [0, PODIUM + 0.82]], [0, 0, (z0 + z1) / 2 + 0.05], { seg: fine ? 24 : 9 });
    // Troughs on the three open sides
    const tub = (): void => { b.lathe(s.marble, [[0.5, 0], [0.52, 0.06], [0.46, 0.1], [0.56, 0.42], [0.62, 0.52], [0.62, 0.58], [0.52, 0.58], [0.5, 0.4], [0, 0.4]], [0, 0, 0], { seg: 4, flat: true, rot: [0, 45, 0] }); };
    b.at([0, Y.top, z1 + 0.3], tub, undefined, [1.25, 1, 0.62]); for (const x of [-1, 1]) b.at([x * (w / 2 + 0.3), Y.top, (z0 + z1) / 2 + 0.12], tub, [0, 90, 0], [1.15, 1, 0.62]);
    // Dome of scales with a bronze finial
    const dome: P2[] = fine ? [[0.86, 0], [0.88, 0.1], [0.84, 0.32], [0.7, 0.56], [0.48, 0.75], [0.22, 0.87], [0, 0.93]] : [[0.86, 0], [0.8, 0.4], [0.45, 0.76], [0, 0.93]];
    b.at([0, Y.cornice, (z0 + z1) / 2 - 0.05], () => { b.lathe(s.stone, dome, [0, 0, 0], { seg: fine ? (plain ? 18 : 32) : 10, sharp: 60, tone: 0.86 }); b.lathe(s.bronze, [[0.1, 0.9], [0.06, 1.02], [0.17, 1.12], [0.16, 1.2], [0.05, 1.28], [0.09, 1.36], [0.035, 1.46], [0, 1.72]], [0, 0, 0], { seg: fine ? 12 : 6, sharp: 70 }); });
  }, [0, 45 + q * 90, 0]);
  // Architrave and cornice run around core and pavilions
  loft(b, s.pale, [[star(0), Y.wall - 0.001], [star(0.05), Y.wall + 0.02], [star(0.05), Y.wall + 0.16], [star(0.11), Y.wall + 0.2], [star(0.15), Y.wall + 0.28], [star(0.27), Y.wall + 0.36], [star(0.27), Y.cornice]]); cap(b, s.stone, star(0.27), Y.cornice);
  // Gallery: plinth, twelve bays of open arches, floor and ceiling
  const hall = oct(...HALL), white = (g: number): P2[] => oct(HALL[0], HALL[1], g);
  loft(b, s.stone, [[white(-0.06), Y.cornice], [white(-0.06), Y.plinth - 0.42]]); loft(b, s.marble, [[white(0.12), Y.plinth - 0.42], [white(0.12), Y.plinth - 0.06], [white(0.06), Y.plinth]]); cap(b, s.marble, white(0.06), Y.plinth); cap(b, s.marble, white(0.12), Y.plinth - 0.42, false, white(-0.06));
  sides(b, hall, (w, i) => {
    const card = i % 2 === 0, n = card ? 4 : 2, span = card ? 0.74 : 0.55, half = card ? 0.27 : 0.2, xs = Array.from({ length: n - 1 }, (_, k) => (k - (n - 2) / 2) * span), end = (n / 2) * span;
    arcade(b, s.stone, w, Y.caps, Y.arcade, 0.3, Array.from({ length: n }, (_, k) => ({ x: (k - (n - 1) / 2) * span, n: half, h: 0.64, kind: 'lobed' as const })), fine ? 12 : 6);
    for (const [k, x] of xs.entries()) column(b, k % 2 ? s.rose : s.onyx, s.marble, x, -0.15, Y.plinth, Y.caps, 0.085, fine);
    if (card) for (const q of [-1, 1]) { column(b, s.rose, s.marble, q * (end + 0.03), -0.15, Y.plinth, Y.caps, 0.085, fine); column(b, s.onyx, s.marble, q * (end + 0.27), -0.15, Y.plinth, Y.caps, 0.085, fine); }
    else for (const q of [-1, 1]) column(b, s.rose, s.marble, q * (end - 0.06), -0.15, Y.plinth, Y.caps, 0.08, fine);
  });
  cap(b, s.stone, oct(HALL[0], HALL[1], -0.02), Y.arcade, false);
  loft(b, s.pale, [[white(0), Y.arcade - 0.001], [white(0.04), Y.arcade + 0.03], [white(0.04), Y.arcade + 0.22], [white(0.14), Y.arcade + 0.32], [white(0.24), Y.arcade + 0.38], [white(0.24), Y.roof]]); cap(b, s.stone, white(0.24), Y.roof);
  // Shaft, standing inside the gallery
  const shaft = oct(...SHAFT);
  sides(b, shaft, (w, i) => {
    const card = i % 2 === 0, win: [number, number] = [13.2, 14.05];
    // Behind the lattice the wall lies in shadow and dust: darker close by, where the lattice stands in front of it, a mean tone far away
    const deep = fine ? 0.74 : 0.88;
    if (!card) { b.quad(s.stone, [-w / 2, Y.plinth, 0], [w / 2, Y.plinth, 0], [w / 2, Y.shaft, 0], [-w / 2, Y.shaft, 0], { tone: deep }); return; }
    // Doors to the gallery and the windows behind the small balconies
    b.box(s.stone, [w, win[0] - Y.arcade, 0.3], [0, (win[0] + Y.arcade) / 2, -0.15], { skip: 'yYz', tone: deep });
    for (const [y0, y1, arch, n] of [[Y.plinth, 8.35, Y.arcade, 0.4], [win[0], win[1], 14.9, 0.29]] as [number, number, number, number][]) {
      for (const q of [-1, 1]) b.box(s.stone, [w / 2 - n, y1 - y0, 0.3], [q * (n + (w / 2 - n) / 2), (y0 + y1) / 2, -0.15], { skip: 'yYz', tone: y0 > 10 ? deep : 1 });
      arcade(b, s.stone, w, y1, arch, 0.3, [{ x: 0, n, h: 0.62, kind: 'lobed' }], fine ? 12 : 6, false); b.quad(s.dark, [-0.6, y0, -0.32], [0.6, y0, -0.32], [0.6, arch, -0.32], [-0.6, arch, -0.32]);
    }
    b.box(s.stone, [w, Y.shaft - 14.9, 0.3], [0, (Y.shaft + 14.9) / 2, -0.15], { skip: 'yYz', tone: deep });
    b.box(s.marble, [0.86, 0.5, 0.34], [0, 12.92, 0.17], { skip: 'z', bevel: fine ? 0.02 : 0 }); b.box(s.marble, [0.94, 0.07, 0.38], [0, 13.18, 0.19], { skip: 'z' }); b.box(s.marble, [0.7, 0.1, 0.26], [0, 12.62, 0.13], { skip: 'z' }); b.box(s.marble, [0.5, 0.1, 0.16], [0, 12.53, 0.08], { skip: 'z' });
  });
  // The head grows out over two rows of niches
  const grow = (t: number): P2[] => oct(SHAFT[0] + (CLOCK[0] - SHAFT[0]) * t, SHAFT[1] + (CLOCK[1] - SHAFT[1]) * t);
  loft(b, s.stone, [[grow(0), Y.shaft], [grow(0.2), Y.shaft + 0.4], [grow(0.2), Y.shaft + 0.42], [grow(0.62), Y.shaft + 0.78], [grow(1), Y.clock]], 0.82);
  if (fine) for (const [t, y, h] of [[0.42, Y.shaft + 0.02, 0.42], [0.92, Y.shaft + 0.44, 0.46]] as const) sides(b, grow(t), (w) => { const n = Math.max(2, Math.round(w / 0.29)), u = w / n; arcade(b, s.pale, w, y, y + h, 0.12, Array.from({ length: n }, (_, k) => ({ x: (k - (n - 1) / 2) * u, n: u * 0.37, h: h * 0.72, kind: 'pointed' as const })), 6); });
  // Clock storey and its wide cornice
  const head = (g: number): P2[] => oct(CLOCK[0], CLOCK[1], g);
  loft(b, s.stone, [[head(0.05), Y.clock - 0.02], [head(0.05), Y.clock + 0.12], [head(0), Y.clock + 0.16], [head(0), Y.clockTop - 0.25], [head(0.05), Y.clockTop - 0.2], [head(0.05), Y.clockTop], [head(0.3), Y.clockTop + 0.22]]);
  loft(b, s.pale, [[head(0.3), Y.clockTop + 0.22], [head(0.33), Y.clockTop + 0.26], [head(0.33), Y.belfry]]); cap(b, s.stone, head(0.33), Y.belfry);
  // Belfry: piers on the diagonals, twelve columns, open to all sides
  const bell = oct(...BELL), over = (g: number): P2[] => oct(BELL[0], BELL[1], g);
  sides(b, bell, (w, i) => {
    if (i % 2) { b.box(s.stone, [w, Y.belfryTop - Y.belfry, 0.2], [0, (Y.belfryTop + Y.belfry) / 2, -0.1], { skip: 'yY' }); return; }
    b.box(s.stone, [w, 0.16, 0.24], [0, Y.belfry + 0.08, -0.12], { skip: 'y' });
    arcade(b, s.stone, w, 22.3, Y.belfryTop, 0.22, [{ x: -0.27, n: 0.2, h: 0.55, kind: 'pointed' }, { x: 0.27, n: 0.2, h: 0.55, kind: 'pointed' }], fine ? 10 : 6);
    for (const x of [-0.52, 0, 0.52]) column(b, s.pale, s.marble, x, -0.11, Y.belfry + 0.16, 22.3, 0.062, fine);
  });
  loft(b, s.pale, [[over(0), Y.belfryTop], [over(0.05), Y.belfryTop + 0.04], [over(0.18), Y.belfryTop + 0.2], [over(0.2), Y.belfryTop + 0.22], [over(0.2), Y.dome]]); cap(b, s.stone, over(0.2), Y.dome); cap(b, s.stone, over(-0.02), Y.belfryTop, false);
  b.lathe(s.bronze, [[0.84, Y.dome], [0.84, Y.dome + 0.3], [0.9, Y.dome + 0.34], [0.88, Y.dome + 0.44], [0.76, Y.dome + 0.66], [0.5, Y.dome + 0.86], [0.2, Y.dome + 0.96], [0.08, Y.dome + 1.0], [0.07, Y.dome + 1.06], [0.15, Y.dome + 1.12], [0.12, Y.dome + 1.2], [0.05, Y.dome + 1.26], [0.09, Y.dome + 1.32], [0.03, Y.dome + 1.38], [0.02, Y.dome + 1.5]], [0, 0, 0], { seg: fine ? 28 : 10, sharp: 60 });
}

const dial: AtlasDraw = (g, w, h) => {
  const r = w / 2; g.fillStyle = '#efeee6'; g.fillRect(0, 0, w, h); g.translate(r, h / 2);
  const sh = g.createRadialGradient(0, 0, r * 0.2, 0, 0, r); sh.addColorStop(0, 'rgba(120,120,95,0)'); sh.addColorStop(1, 'rgba(110,100,70,0.35)'); g.fillStyle = sh; g.fillRect(-r, -r, w, h);
  g.fillStyle = '#16181a'; g.font = `700 ${r * 0.24}px Arial, sans-serif`;
  for (let i = 1; i <= 12; i++) { const a = (i * Math.PI) / 6; g.fillText(String(i), Math.sin(a) * r * 0.7, -Math.cos(a) * r * 0.7 + 2); }
  for (let i = 0; i < 60; i++) { g.save(); g.rotate((i * Math.PI) / 30); g.fillRect(-r * (i % 5 ? 0.006 : 0.014), -r * 0.93, r * (i % 5 ? 0.012 : 0.028), r * (i % 5 ? 0.05 : 0.09)); g.restore(); }
};

function detail(b: Build, s: Set): void {
  const iron = b.pal('#1c1a18', 0.55, 0.6);
  const core = oct(BASE.H * 2, 2 * (BASE.H - R2 * BASE.hw));
  sides(b, core, (w, i) => {
    if (i % 2) return;
    // Archivolt, medallions, ornament in the corners, bands of lozenges beside them
    const pts = archPts('horseshoe', 0.89, HEAD.h + 0.2, 22).map(([x, y]): P3 => [x, y + HEAD.y, 0.02]); b.sweep(s.pale, [[-0.07, -0.02], [0.07, -0.02], [0.07, 0.035], [-0.07, 0.035]], pts, { up: [0, 0, 1], caps: true });
    mould(b, s.pale, 0, 4.1, 2.7, 1.8, 0.045, 0.035, true);
    for (const q of [-1, 1]) {
      b.lathe(s.pale, [[0.31, 0], [0.31, 0.035], [0.27, 0.035], [0.25, 0.012]], [q * 1.06, 4.52, 0], { rot: [90, 0, 0], seg: 28 }); crescent(b, s.pale, q * 1.06, 4.49, 0.15);
      recess(b, s.stone, q * 1.13, 3.7, 0.4, 1.02); vine(b, s.pale, q * 1.13, 3.7, 0.34, 0.96, i + q); star4(b, s.pale, q * 0.72, 4.8, 0.09, 0.09);
      recess(b, s.stone, q * 1.63, 4.1, 0.26, 1.8, 0.74); mould(b, s.pale, q * 1.63, 4.1, 0.26, 1.8, 0.035); for (let k = 0; k < 5; k++) star4(b, s.pale, q * 1.63, 3.4 + k * 0.35, 0.08, 0.14);
    }
    // Wrought iron
    for (let k = -4; k <= 4; k++) { const x = k * 0.165, r = 0.84, top = HEAD.y + 0.39 + Math.sqrt(Math.max(0, r * r - x * x)) * 1.05; b.box(iron, [0.022, top - Y.top, 0.022], [x, (top + Y.top) / 2, -0.2], { skip: 'yY' }); if (k % 2 === 0) for (const y of [0.85, 1.7, 2.9, 3.7]) star4(b, b.pal('#a9a69c', 0.4, 0.7), x, y, 0.035, 0.035); }
    for (let y = 0.8; y < 3.3; y += 0.3) b.box(iron, [1.5, 0.02, 0.02], [0, y, -0.2], { skip: 'xX' });
    for (const r of [0.28, 0.55]) b.tube(iron, archPts('horseshoe', r, r * 1.8, 16).map(([x, y]): P3 => [x, y + HEAD.y + 0.1, -0.2]), 0.012, { seg: 4 });
  });
  for (let q = 0; q < 4; q++) b.at([0, 0, 0], () => {
    const w = BASE.hw * 2, z0 = BASE.d0, z1 = BASE.D, zm = (z0 + z1) / 2;
    b.at([0, 0, z1], () => { mould(b, s.pale, 0, 4.36, w - 0.24, 1.56, 0.035, 0.025, true); for (const x of [-1, 1]) { recess(b, s.stone, x * 0.62, 4.98, 0.54, 0.26); vine(b, s.pale, x * 0.62, 4.98, 0.5, 0.22, q); } recess(b, s.stone, 0, 5.08, 0.64, 0.17); vine(b, s.pale, 0, 5.08, 0.6, 0.14, 1); star4(b, s.pale, -0.86, 4.5, 0.06, 0.16); star4(b, s.pale, 0.86, 4.5, 0.06, 0.16); });
    for (const x of [-1, 1]) b.at([(x * w) / 2, 0, zm - 0.13], () => { mould(b, s.pale, 0, 4.36, 1.5, 1.56, 0.035, 0.025, true); for (const u of [-1, 1]) { recess(b, s.stone, u * 0.5, 4.98, 0.46, 0.26); vine(b, s.pale, u * 0.5, 4.98, 0.42, 0.22, q); } }, [0, x * 90, 0]);
    // Scales of the dome
    b.at([0, Y.cornice, zm - 0.05], () => { for (let j = 0; j < 6; j++) { const a = 0.12 + j * 0.235, r = 0.885 * Math.cos(a), y = 0.08 + 0.85 * Math.sin(a) ** 1.05, n = Math.max(6, Math.round((r * 6.3) / 0.24)); for (let i = 0; i < n; i++) { const t = ((i + (j % 2) / 2) / n) * 360; b.at([0, 0, 0], () => b.box(s.stone, [0.17, 0.2, 0.05], [0, y, r - 0.01], { rot: [(-a * 180) / Math.PI, 0, 0], ...(plain ? { skip: 'zyY' } : { bevel: 0.024 }) }), [0, t, 0]); } } });
    // Backsplash and taps
    const tap = b.pal('#9a7433', 0.35, 0.8); b.at([0, PODIUM, z1 - 0.05], () => { b.extrude(s.marble, [[-0.2, 0], [0.2, 0], [0.18, 0.14], [0.07, 0.17], [0, 0.27], [-0.07, 0.17], [-0.18, 0.14]], 0.06, [0, 0, 0], { bevel: 0.012 }); });
    b.tube(tap, [[0, PODIUM - 0.22, z1 - 0.02], [0, PODIUM - 0.22, z1 + 0.13], [0, PODIUM - 0.29, z1 + 0.15]], 0.018, { seg: 6 }); for (const x of [-1, 1]) b.tube(tap, [[x * (w / 2 - 0.03), PODIUM - 0.22, zm + 0.12], [x * (w / 2 + 0.12), PODIUM - 0.22, zm + 0.12], [x * (w / 2 + 0.14), PODIUM - 0.29, zm + 0.12]], 0.018, { seg: 6 });
    // Gadroons on the troughs
    b.at([0, Y.top, z1 + 0.3], () => { for (let i = 0; i < 9; i++) b.box(s.marble, [0.07, 0.2, 0.04], [-0.44 + i * 0.11, 0.24, 0.255], { rot: [12, 0, 0], ...(plain ? { skip: 'zyY' } : { bevel: 0.018 }) }); });
  }, [0, 45 + q * 90, 0]);
  // Gallery: carved band above the arches
  sides(b, oct(...HALL, 0.005), (w, i) => { if (i % 2 === 0) for (const q of [-1, 1]) { recess(b, s.stone, q * (w / 2 - 0.16), 8.82, 0.28, 0.66); vine(b, s.pale, q * (w / 2 - 0.16), 8.82, 0.24, 0.62, i); } for (let k = 0; k < Math.round(w / 0.16); k++) star4(b, s.pale, -w / 2 + 0.08 + k * 0.16, Y.arcade - 0.07, 0.055, 0.035); });
  // Skin of the shaft
  sides(b, oct(...SHAFT), (w, i) => {
    const card = i % 2 === 0, m = 0.1; for (const q of [-1, 1]) b.box(s.pale, [m, Y.shaft - Y.plinth, 0.05], [q * (w / 2 - m / 2), (Y.shaft + Y.plinth) / 2, 0.025], { skip: 'zyY' });
    if (!card) { lattice(b, s.pale, w - 2 * m, Y.roof, Y.shaft - 0.05, [], 0.25); return; }
    lattice(b, s.pale, w - 2 * m, Y.roof, 16.05, [{ x0: -0.46, x1: 0.46, y0: 12.4, y1: 15.1 }]);
    b.sweep(s.pale, [[-0.05, -0.02], [0.05, -0.02], [0.05, 0.05], [-0.05, 0.05]], archPts('lobed', 0.35, 0.74, 14).map(([x, y]): P3 => [x, y + 14.05, 0.02]), { up: [0, 0, 1], caps: true });
    for (const q of [-1, 1]) column(b, s.rose, s.marble, q * 0.35, 0.05, 13.22, 14.05, 0.045, true);
    mould(b, s.pale, 0, 12.92, 0.6, 0.3, 0.03, 0.36); b.at([0, 0, 0.34], () => star4(b, s.marble, 0, 12.92, 0.12, 0.12));
    // Shield with crescent and star, where the arms and the signature of the sultan were until the republic
    recess(b, s.stone, 0, 16.78, 1.14, 1.32, 0.86); mould(b, s.pale, 0, 16.78, 1.14, 1.32, 0.06, 0.05); for (const q of [-1, 1]) for (const v of [-1, 1]) b.box(s.pale, [0.2, 0.2, 0.04], [q * 0.5, 16.78 + v * 0.6, 0.02], { skip: 'z', rot: [0, 0, 45] });
    crescent(b, s.pale, 0, 16.68, 0.31);
  });
  // Clock faces in a star of two squares
  sides(b, oct(...CLOCK, 0.002), (w, i) => {
    const y = 19.5; if (i % 2) { recess(b, s.stone, 0, y, w - 0.2, 1.38); mould(b, s.pale, 0, y, w - 0.18, 1.4, 0.04); vine(b, s.pale, 0, y, w - 0.32, 1.2, i); return; }
    mould(b, s.pale, 0, y, 1.5, 1.5, 0.05); for (const a of [0, 45]) for (let k = 0; k < 4; k++) b.box(s.pale, [1.02, 0.045, 0.04], [Math.sin(((a + k * 90) * Math.PI) / 180) * 0.56, y + Math.cos(((a + k * 90) * Math.PI) / 180) * 0.56, 0.02], { rot: [0, 0, -(a + k * 90)], skip: 'z' });
    for (const [u, v] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as P2[]) { recess(b, s.stone, u * 0.6, y + v * 0.6, 0.27, 0.27); vine(b, s.pale, u * 0.6, y + v * 0.6, 0.24, 0.24, i); }
  });
  sides(b, oct(...BELL), (w, i) => { if (i % 2) { recess(b, s.stone, 0, 21.95, w - 0.16, 1.48); mould(b, s.pale, 0, 21.95, w - 0.14, 1.5, 0.03); lattice(b, s.pale, w - 0.2, 21.25, 22.65, [], 0.2, 0.26); } else vine(b, s.pale, 0, 22.93, 0.8, 0.12, i); });
  // Bell on its yoke, the arms with lamps on the finial
  b.lathe(s.bronze, [[0.27, 21.55], [0.24, 21.62], [0.17, 21.85], [0.14, 22.05], [0.06, 22.12], [0, 22.13]], [0, 0, 0], { seg: 18 }); for (const a of [0, 90]) b.box(iron, [1.5, 0.06, 0.06], [0, 22.2, 0], { rot: [0, a, 0] });
}

/** Clocks, bell and the moon on the top are seen from everywhere. */
function signs(b: Build, s: Set): void {
  const rim = b.pal('#20302c', 0.4, 0.6), hand = b.pal('#101112', 0.5);
  sides(b, oct(...CLOCK), (_w, i) => { if (i % 2) return; b.at([0, 19.5, 0], () => {
    b.lathe(rim, [[0.47, 0], [0.47, 0.09], [0.45, 0.115], [0.42, 0.1], [0.41, 0.05]], [0, 0, 0], { rot: [90, 0, 0], seg: 32 }); b.lathe(b.art('kk_dial', 360, 360, dial, 'gloss'), [[0.415, 0.05], [0, 0.05]], [0, 0, 0], { rot: [90, 0, 0], seg: 32 });
    // Ten past seven
    for (const [a, l, w] of [[215, 0.22, 0.034], [60, 0.34, 0.024]] as const) b.box(hand, [w, l + 0.05, 0.01], [Math.sin((a * Math.PI) / 180) * (l / 2 - 0.02), Math.cos((a * Math.PI) / 180) * (l / 2 - 0.02), 0.07], { rot: [0, 0, -a] });
  }); });
  const arc: P2[] = []; for (let i = 0; i <= 14; i++) { const a = ((-230 + (280 * i) / 14) * Math.PI) / 180; arc.push([Math.cos(a) * 0.1, Math.sin(a) * 0.1]); } for (let i = 14; i >= 0; i--) { const a = ((-222 + (264 * i) / 14) * Math.PI) / 180; arc.push([Math.cos(a) * 0.075, 0.02 + Math.sin(a) * 0.075]); }
  b.extrude(s.bronze, arc, 0.025, [0, Y.tip - 0.12, 0], { smooth: 40 });
  for (const a of [20, 110, 200, 290]) b.at([0, 0, 0], () => { b.tube(s.bronze, [[0.05, 24.05, 0], [0.24, 23.98, 0], [0.33, 24.1, 0]], 0.012, { seg: 5 }); b.sphere(s.bronze, 0.05, [0.33, 24.14, 0], { seg: 8 }); }, [0, a, 0]);
}

const CREST = (b: Build, s: Surf, fine: boolean): void => {
  sides(b, star(0.2), (w) => crest(b, s, w, Y.cornice, 0.42, 0.46, fine)); sides(b, oct(HALL[0], HALL[1], 0.17), (w) => crest(b, s, w, Y.roof, 0.42, 0.5, fine));
  sides(b, oct(CLOCK[0], CLOCK[1], 0.27), (w) => crest(b, s, w, Y.belfry, 0.3, 0.34, fine)); sides(b, oct(BELL[0], BELL[1], 0.15), (w) => crest(b, s, w, Y.dome, 0.3, 0.3, fine));
};

/** Distances at which the middle and the far shape take over. */
const CLOSE = 5, NEAR = 26;
/** The closer shapes throw the shadow of the far one: the difference is smaller than what a shadow map can show at that distance. */
export function slimShadow(r: PrefabResult): PrefabResult {
  const none = new THREE.BufferGeometry(); none.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)); none.setIndex([]);
  const middle = r.parts.filter((p) => p.range !== undefined && p.range[1] <= NEAR && p.castShadow !== false), far = r.parts.filter((p) => p.range?.[0] === NEAR && p.castShadow !== false);
  middle.forEach((p) => { const f = far.find((q) => q.material === p.material); p.caster = f ? f.geometry : none; });
  return r;
}
export function clockTower(b: Build): void {
  const s = looks(b), full = (): void => { structure(b, s, true); b.shadow(false, () => detail(b, s)); CREST(b, s.stone, true); };
  b.lod(0, CLOSE, full); b.lod(CLOSE, NEAR, () => { plain = true; full(); plain = false; });
  b.lod(NEAR, 1e9, () => { structure(b, s, false); CREST(b, s.stone, false); });
  signs(b, s);
  b.cmesh('concrete', (g) => { const p = g.pal('#fff'), q: Set = { stone: p, pale: p, marble: p, rose: p, onyx: p, dark: p, bronze: p }; structure(g, q, false); });
  b.ccyl('metal', 0.3, 0.7, [0, 21.85, 0]);
  // The arches of the fountains, one way round the tower, then the bays of the gallery
  for (let q = 0; q < 4; q++) b.at([0, 0, 0], () => b.opening([0, 4.08, (BASE.d0 + BASE.D) / 2 - 0.13], [0.95, 1.1], [0, 90, 0]), [0, 45 + q * 90, 0]);
}
