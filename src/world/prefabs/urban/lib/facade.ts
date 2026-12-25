// Walls with real openings, window units, balconies, railings and rooftop clutter shared by all buildings.
import type { Build, P2, P3, Surf } from './build';
import { pick } from './build';
import type { WindowOpts, Windows } from './glass';

/** Opening in a wall: centre x, bottom y, size. */
export interface Hole { x: number; y: number; w: number; h: number }
const uniq = (a: number[]): number[] => a.sort((p, q) => p - q).filter((v, i, l) => i === 0 || v - l[i - 1] > 1e-4);

/**
 * Wall in the xy plane facing +z, x in -w/2..w/2, y in y0..y0+h, cut on a grid through all openings (no T-junctions, and vertices where
 * dirt collects). `depth` > 0 adds the reveals.
 */
export function wall(b: Build, s: Surf, w: number, h: number, holes: Hole[], o: { depth?: number; reveal?: Surf; y0?: number; cuts?: number[]; cutsX?: number[]; tone?: number } = {}): void {
  const y0 = o.y0 ?? 0, xs = uniq([-w / 2, w / 2, ...(o.cutsX ?? []), ...holes.flatMap((q) => [q.x - q.w / 2, q.x + q.w / 2])].filter((x) => x >= -w / 2 - 1e-4 && x <= w / 2 + 1e-4));
  const ys = uniq([y0, y0 + h, ...(o.cuts ?? []), ...holes.flatMap((q) => [q.y, q.y + q.h])].filter((y) => y >= y0 - 1e-4 && y <= y0 + h + 1e-4));
  for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i + 1 < xs.length; i++) {
    const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2;
    if (holes.some((q) => Math.abs(cx - q.x) < q.w / 2 && cy > q.y && cy < q.y + q.h)) continue;
    b.quad(s, [xs[i], ys[j], 0], [xs[i + 1], ys[j], 0], [xs[i + 1], ys[j + 1], 0], [xs[i], ys[j + 1], 0], { uv: [xs[i], ys[j], xs[i + 1], ys[j], xs[i + 1], ys[j + 1], xs[i], ys[j + 1]], tone: o.tone });
  }
  const d = o.depth ?? 0, r = o.reveal ?? s;
  if (d > 0) for (const q of holes) {
    const x0 = q.x - q.w / 2, x1 = q.x + q.w / 2, a = q.y, c = q.y + q.h;
    if (a > y0 + 1e-3) b.quad(r, [x0, a, 0], [x1, a, 0], [x1, a, -d], [x0, a, -d]);
    b.quad(r, [x1, c, 0], [x0, c, 0], [x0, c, -d], [x1, c, -d], { tone: 0.82 }); b.quad(r, [x0, c, 0], [x0, a, 0], [x0, a, -d], [x0, c, -d], { tone: 0.92 }); b.quad(r, [x1, a, 0], [x1, c, 0], [x1, c, -d], [x1, a, -d], { tone: 0.92 });
  }
}

export interface WinStyle { frame: string; frameSurf: Surf; sill?: Surf; lintel?: Surf; depth: number; panes: [number, number]; kind?: WindowOpts['kind']; shutters?: Surf; tint?: string; f0?: number }
/** Window filling a hole. lod 0: modelled frame and sill, 1: painted frame flush with the wall. */
export function windowUnit(b: Build, W: Windows, q: Hole, st: WinStyle, lod: 0 | 1, o: WindowOpts = {}): void {
  const cy = q.y + q.h / 2, z = lod ? -0.01 : -st.depth + 0.03;
  W.add(q.w, q.h, [q.x, cy, z], 0, { frame: st.frame, panes: st.panes, kind: st.kind, tint: st.tint, f0: st.f0, ...o });
  if (lod) return;
  const F = st.frameSurf, t = 0.055, [nx, ny] = st.panes;
  // The frame sits deep in the wall right in front of its pane: its shadow is never seen, but every window of a street would cost triangles in every cascade.
  b.shadow(false, () => {
    b.frame(F, q.w, q.h, t, 0.045, [q.x, cy, z]);
    for (let i = 1; i < nx; i++) { const x = q.x - q.w / 2 + (q.w * i) / nx; b.box(F, [0.06, q.h - 2 * t, 0.04], [x, cy, z + 0.02], { skip: 'zyY' }); }
    for (let j = 1; j < ny; j++) { const y = q.y + (q.h * j) / ny; b.box(F, [q.w - 2 * t, 0.05, 0.036], [q.x, y, z + 0.018], { skip: 'zxX' }); }
  });
  if (st.sill && q.y > 0.3) b.box(st.sill, [q.w + 0.12, 0.05, st.depth + 0.07], [q.x, q.y - 0.02, -st.depth / 2 + 0.045], { skip: 'z' });
  if (st.lintel) b.box(st.lintel, [q.w + 0.24, 0.17, 0.05], [q.x, q.y + q.h + 0.085, 0.004], { skip: 'z' });
  if (st.shutters) for (const sg of [-1, 1]) { const w = q.w * 0.42, x = q.x + sg * (q.w / 2 + w / 2 + 0.03); b.frame(st.shutters, w, q.h, 0.06, 0.035, [x, cy, 0.005], { outer: true }); const n = Math.round(q.h / 0.09); for (let i = 0; i < n; i++) b.quad(st.shutters, [x - w / 2 + 0.06, q.y + 0.06 + ((q.h - 0.12) * i) / n, 0.032], [x + w / 2 - 0.06, q.y + 0.06 + ((q.h - 0.12) * i) / n, 0.032], [x + w / 2 - 0.06, q.y + 0.06 + ((q.h - 0.12) * (i + 0.9)) / n, 0.012], [x - w / 2 + 0.06, q.y + 0.06 + ((q.h - 0.12) * (i + 0.9)) / n, 0.012]); }
}

/** Railing along a poly line at floor level. */
export function railing(b: Build, s: Surf, pts: P3[], h: number, o: { style?: 'bars' | 'glass' | 'rails'; lod?: 0 | 1; glass?: Surf; gap?: number; collide?: boolean; r?: number } = {}): void {
  const r = o.r ?? 0.02;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], c = pts[i + 1], L = Math.hypot(c[0] - a[0], c[2] - a[2]), at = (t: number, y: number): P3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t + y, a[2] + (c[2] - a[2]) * t], yaw = (-Math.atan2(c[2] - a[2], c[0] - a[0]) * 180) / Math.PI, pitch = (Math.atan2(c[1] - a[1], L) * 180) / Math.PI, S = Math.hypot(L, c[1] - a[1]);
    b.box(s, [S + r * 2, r * 1.6, r * 2.6], at(0.5, h), { rot: [0, yaw, pitch], bevel: o.lod ? 0 : 0.006 });
    if (o.collide !== false) b.cbox('metal', [S, h, 0.04], at(0.5, h / 2), [0, yaw, pitch]);
    if (o.lod) { if (o.style === 'glass') b.box(o.glass ?? s, [S, h - 0.15, 0.012], at(0.5, h / 2), { rot: [0, yaw, pitch] }); else { b.box(s, [S, r * 1.4, r * 1.4], at(0.5, 0.1), { rot: [0, yaw, pitch] }); const n = Math.max(1, Math.round(L / 0.5)); for (let k = 0; k <= n; k++) b.box(s, [r * 1.3, h, r * 1.3], at(k / n, h / 2), { skip: 'yY' }); } continue; }
    const posts = Math.max(1, Math.round(L / 1.4)); for (let k = 0; k <= posts; k++) b.box(s, [r * 2, h, r * 2], at(k / posts, h / 2), { rot: [0, yaw, 0], skip: 'yY' });
    if (o.style === 'glass') b.box(o.glass ?? s, [S - 0.04, h - 0.16, 0.012], at(0.5, h / 2 - 0.02), { rot: [0, yaw, pitch] });
    else if (o.style === 'rails') for (const y of [0.35, 0.65]) b.box(s, [S, r * 1.4, r * 1.4], at(0.5, h * y), { rot: [0, yaw, pitch] });
    else { b.box(s, [S, r * 1.3, r * 1.3], at(0.5, 0.09), { rot: [0, yaw, pitch] }); const n = Math.max(2, Math.round(L / (o.gap ?? 0.12))); for (let k = 1; k < n; k++) b.box(s, [0.014, h - 0.1, 0.014], at(k / n, h / 2 + 0.04), { rot: [0, yaw, 0], skip: 'yY' }); }
  }
}

/** Outdoor unit of a split air conditioner, back at z = 0. */
export function acUnit(b: Build, pos: P3, rot: P3 = [0, 0, 0], lod: 0 | 1 = 0): void {
  // The scan ends in a drain pipe 0.37 m below the housing. Which ones are rusty depends on the place, not on the random sequence: that is shared by all LODs.
  const old = Math.abs(Math.sin(pos[0] * 12.9 + pos[1] * 4.1 + pos[2] * 7.7)) < 0.35 ? 'rusted' : 'clean'; let done = false;
  if (b.dry && !b.noScans) for (const k of ['rusted', 'clean']) b.prop(`exterior_aircon_unit/${k}`, pos);
  if (!b.noScans) b.at(pos, () => { done = b.prop(`exterior_aircon_unit/${old}`, [0, -0.37, 0.02], { back: true, cut: lod ? 3 : 1, cullAt: 1e9 }); }, rot); if (done) return;
  const w = b.pal('#cfcec8', 0.5), d = b.pal('#1d1e1f', 0.8);
  b.at(pos, () => {
    b.box(w, [0.82, 0.56, 0.3], [0, 0.28, 0.2], { bevel: lod ? 0 : 0.015 });
    if (lod) { b.plane(d, 0.42, 0.42, [-0.12, 0.28, 0.354]); return; }
    b.cyl(d, 0.225, 0.012, [-0.13, 0.28, 0.35], { rot: [90, 0, 0], seg: 20 }); for (const r of [0.05, 0.11, 0.17, 0.222]) b.tube(w, circle([-0.13, 0.28, 0.36], r, 16), 0.0045, { seg: 4, closed: true });
    for (let i = 0; i < 4; i++) b.box(w, [0.44, 0.009, 0.009], [-0.13, 0.28, 0.362], { rot: [0, 0, i * 45] });
    b.box(b.pal('#8a8c8b', 0.5), [0.14, 0.3, 0.02], [0.3, 0.25, 0.352]);
    for (const x of [-0.3, 0.3]) b.box(b.pal('#77797a', 0.5, 0.6), [0.04, 0.04, 0.4], [x, -0.02, 0.2]);
  }, rot);
}
export const circle = (c: P3, r: number, n: number, axis: 'y' | 'z' | 'x' = 'z'): P3[] => Array.from({ length: n }, (_, i): P3 => { const a = (i / n) * Math.PI * 2, u = Math.cos(a) * r, v = Math.sin(a) * r; return axis === 'z' ? [c[0] + u, c[1] + v, c[2]] : axis === 'y' ? [c[0] + u, c[1], c[2] + v] : [c[0], c[1] + u, c[2] + v]; });

export function dish(b: Build, pos: P3, yaw: number, r = 0.4): void {
  const w = b.pal('#c9c8c2', 0.55), g = b.pal('#6f7172', 0.5, 0.6);
  b.at(pos, () => {
    b.tube(g, [[0, 0, 0], [0, 0.55, 0]], 0.022, { seg: 6 });
    b.at([0, 0.6, 0.08], () => { const prof: P2[] = [0, 0.35, 0.7, 1].map((t) => [t * r, t * t * r * 0.28]); b.lathe(w, prof, [0, 0, 0], { seg: 18, sharp: 80 }); b.lathe(w, [...prof].reverse().map(([q, y]): P2 => [q, y + 0.006]), [0, 0, 0], { seg: 18, sharp: 80 }); b.tube(g, [[0, 0, -r], [0, r * 0.9, 0]], 0.01, { seg: 5 }); b.cyl(w, 0.035, 0.1, [0, r * 0.92, 0], { seg: 8 }); }, [60, 0, 0]);
  }, [0, yaw, 0]);
}
export function antenna(b: Build, pos: P3, h = 3): void {
  const g = b.pal('#8b8d8f', 0.45, 0.8), r = b.rng() * 180;
  b.at(pos, () => { b.cyl(g, 0.025, h, [0, h / 2, 0], { seg: 6 }); b.box(g, [0.02, 0.02, 1.1], [0, h - 0.2, 0.25]); for (let i = 0; i < 7; i++) b.box(g, [0.7 - i * 0.05, 0.01, 0.01], [0, h - 0.2, -0.25 + i * 0.16]); if (h > 2) { b.box(g, [0.02, 0.02, 0.6], [0, h - 0.8, 0.1]); for (let i = 0; i < 4; i++) b.box(g, [0.3, 0.01, 0.01], [0, h - 0.8, -0.12 + i * 0.14]); } }, [0, r, 0]);
  b.ccyl('metal', 0.03, h, [pos[0], pos[1] + h / 2, pos[2]]);
}
export function vent(b: Build, pos: P3, kind: 'pipe' | 'mushroom' | 'turbine' | 'box', lod: 0 | 1 = 0): void {
  const g = b.pal('#a3a6a7', 0.45, 0.75), d = b.pal('#3a3c3d', 0.7, 0.2);
  b.at(pos, () => {
    if (kind === 'pipe') { b.cyl(d, 0.06, 0.6, [0, 0.3, 0], { seg: 10 }); b.lathe(d, [[0.14, 0.62], [0.02, 0.72]], [0, 0, 0], { seg: 10 }); }
    else if (kind === 'mushroom') { b.cyl(g, 0.22, 0.45, [0, 0.22, 0], { seg: lod ? 8 : 16 }); b.lathe(g, [[0.2, 0.44], [0.42, 0.44], [0.42, 0.52], [0.3, 0.68], [0, 0.72]], [0, 0, 0], { seg: lod ? 8 : 18 }); }
    else if (kind === 'turbine') { b.cyl(g, 0.17, 0.3, [0, 0.15, 0], { seg: 12 }); b.lathe(g, [[0.17, 0.3], [0.28, 0.4], [0.31, 0.52], [0.26, 0.64], [0, 0.72]], [0, 0, 0], { seg: 14, flat: true }); }
    else { b.box(g, [0.9, 0.7, 0.9], [0, 0.35, 0], { bevel: 0.02 }); for (let i = 0; i < 5; i++) b.box(d, [0.76, 0.05, 0.92], [0, 0.18 + i * 0.1, 0]); b.box(g, [1.02, 0.05, 1.02], [0, 0.74, 0], { bevel: 0.015 }); }
  });
}

/** Clutter on a flat roof of w x d around the origin; `keep` leaves a free zone. */
export function roofClutter(b: Build, w: number, d: number, y: number, n: number, lod: 0 | 1, avoid: { x: number; z: number; r: number }[] = []): void {
  const r = b.rng, used = [...avoid]; if (b.dry) acUnit(b, [0, 0, 0]);
  for (let i = 0; i < n * 3 && used.length < n + avoid.length; i++) {
    const x = (r() - 0.5) * (w - 2.4), z = (r() - 0.5) * (d - 2.4), k = r();
    if (used.some((u) => Math.hypot(u.x - x, u.z - z) < u.r + 1.1)) continue;
    used.push({ x, z, r: 1 });
    if (k < 0.3) { const row = 1 + Math.floor(r() * 3); for (let j = 0; j < row; j++) acUnit(b, [x + j * 0.95, y + 0.06, z], [0, 0, 0], lod); b.cbox('metal', [row * 0.95, 0.65, 0.4], [x + ((row - 1) * 0.95) / 2, y + 0.33, z + 0.2]); }
    else if (k < 0.55) { const kd = pick(r, ['pipe', 'mushroom', 'turbine'] as const); vent(b, [x, y, z], kd, lod); b.ccyl('metal', 0.22, 0.7, [x, y + 0.35, z]); }
    else if (k < 0.7) { vent(b, [x, y, z], 'box', lod); b.cbox('metal', [0.95, 0.75, 0.95], [x, y + 0.38, z]); }
    else if (k < 0.85) dish(b, [x, y, z], r() * 360, 0.35 + r() * 0.2);
    else antenna(b, [x, y, z], 2 + r() * 1.6);
  }
}
