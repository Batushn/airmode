// Sport and play: court, goal, grandstand, playground, swings, climbing dome.
import * as THREE from 'three';
import type { PrefabDef, PrefabParams } from '../../../core/types';
import { flag, num, rounded, str, type Build, type P2, type P3, type Surf } from './lib/build';
import { def, pBool, pColor, pLit, pNum, pSeed, pSel } from './lib/def';
import { circle, railing } from './lib/facade';
import { netSurf } from './lib/net';

/** Painted line on the ground: straight, or an arc in degrees (0 = +x, 90 = -z). */
const paintLine = (b: Build, s: Surf, x0: number, z0: number, x1: number, z1: number, y: number, w = 0.05): void => { const X0 = Math.min(x0, x1), X1 = Math.max(x0, x1), Z0 = Math.min(z0, z1), Z1 = Math.max(z0, z1), a = X1 - X0 > Z1 - Z0 ? 0 : w / 2, c = X1 - X0 > Z1 - Z0 ? w / 2 : 0; b.quad(s, [X0 - a, y, Z1 + c], [X1 + a, y, Z1 + c], [X1 + a, y, Z0 - c], [X0 - a, y, Z0 - c]); };
const paintArc = (b: Build, s: Surf, cx: number, cz: number, r: number, a0: number, a1: number, y: number, w = 0.05): void => {
  const n = Math.max(6, Math.round(Math.abs(a1 - a0) / 6)), p = (rr: number, i: number): P3 => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [cx + Math.cos(a) * rr, y, cz - Math.sin(a) * rr]; };
  for (let i = 0; i < n; i++) b.quad(s, p(r - w / 2, i), p(r + w / 2, i), p(r + w / 2, i + 1), p(r - w / 2, i + 1));
};

/** Basketball hoop, the board faces +z, its front at z = 0; the post stands behind it. */
function hoop(b: Build): void {
  const g = b.pal('#2f3a41', 0.5, 0.5), o = b.pal('#c8481c', 0.45, 0.3), w = b.pal('#e6e5df', 0.4), k = b.pal('#1c1d1f', 0.5), H = 3.05;
  b.box(g, [0.2, 3.1, 0.2], [0, 1.55, -1.55], { bevel: 0.02, c: 'metal' }); b.cbar('metal', [0, 3, -1.55], [0, 3.35, -0.1], 0.07);
  b.sweep(g, [[-0.07, -0.07], [0.07, -0.07], [0.07, 0.07], [-0.07, 0.07]], [[0, 2.95, -1.6], [0, 3.35, -0.12]], { caps: true }); b.tube(g, [[0, 2.3, -1.5], [0, 3.05, -0.3]], 0.035, { seg: 8 });
  b.box(b.pal('#27506f', 0.8), [0.34, 1.8, 0.34], [0, 0.95, -1.55], { bevel: 0.05 }); // padding
  b.box(w, [1.8, 1.05, 0.03], [0, 3.42, -0.02], { bevel: 0.006, c: 'plastic' }); b.shadow(false, () => { b.frame(k, 1.8, 1.05, 0.05, 0.004, [0, 3.42, -0.004]); b.frame(k, 0.59, 0.45, 0.05, 0.004, [0, 3.35, -0.004]); });
  b.box(o, [0.18, 0.14, 0.14], [0, H - 0.03, 0.06], { bevel: 0.01 }); const c: P3 = [0, H, 0.38]; b.tube(o, circle(c, 0.2286, 24, 'y'), 0.009, { seg: 6, closed: true });
  const ring = circle(c, 0.2286, 10, 'y'); ring.forEach((q, i) => b.cbar('metal', q, ring[(i + 1) % 10], 0.012));
  b.opening([0, H, 0.38], [0.45, 0.45], [-90, 0, 0]);
  const cord = b.pal('#e8e8e2', 0.8), rr = [0.225, 0.17, 0.135, 0.13]; b.shadow(false, () => { for (let i = 0; i < 12; i++) for (const s of [-1, 1]) b.tube(cord, rr.map((r, j): P3 => { const a = ((i + s * j * 0.5) / 12) * Math.PI * 2; return [Math.cos(a) * r, H - 0.02 - j * 0.13, 0.38 + Math.sin(a) * r]; }), 0.0028, { seg: 3, caps: false }); });
}
function court(b: Build, p: PrefabParams): void {
  const full = str(p, 'size', 'full') === 'full', L = full ? 28 : 14, W = 15, m = 2, base = (c: string): Surf => b.tex('concrete_wall_001', { variation: 0.5, tint: c }), [ca, cb, cc] = ({ blue: ['#3f6f91', '#3a5a47', '#8a4632'], red: ['#9a5038', '#4b5b63', '#2f5a72'], green: ['#4a7a58', '#5a5f61', '#a56a30'] } as Record<string, string[]>)[str(p, 'color', 'blue')], y = 0.06, s = b.pal('#dddcd4', 0.7);
  const xs = [-W / 2 - m, -W / 2, -2.45, 2.45, W / 2, W / 2 + m], z0 = -L / 2, zs = full ? [z0 - m, z0, z0 + 5.8, -z0 - 5.8, -z0, -z0 + m] : [z0 - m, z0, z0 + 5.8, L / 2, L / 2 + m];
  b.wear = (x, _y, z) => [0.18 + 0.14 * Math.sin(x * 0.9 + z * 0.6) + (Math.hypot(x, Math.abs(z) - 9) < 4 ? 0.12 : 0), 0];
  for (let i = 0; i < 5; i++) for (let j = 0; j + 1 < zs.length; j++) { const x = (xs[i] + xs[i + 1]) / 2, z = (zs[j] + zs[j + 1]) / 2, out = Math.abs(x) > W / 2 || Math.abs(z) > L / 2, key = !out && Math.abs(x) < 2.45 && (j === 1 || (full && j === zs.length - 3)); b.quad(base(out ? cb : key ? cc : ca), [xs[i], y, zs[j + 1]], [xs[i + 1], y, zs[j + 1]], [xs[i + 1], y, zs[j]], [xs[i], y, zs[j]]); }
  b.box(base('#8f8d87'), [W + 2 * m, 0.8, L + 2 * m], [0, y - 0.402, 0], { skip: 'yY' }); b.wear = undefined; b.cbox('concrete', [W + 2 * m, 0.8, L + 2 * m], [0, y - 0.4, 0]);
  b.shadow(false, () => {
    const Y = y + 0.003; for (const z of [z0, L / 2]) paintLine(b, s, -W / 2, z, W / 2, z, Y); for (const x of [-W / 2, W / 2]) paintLine(b, s, x, z0, x, L / 2, Y); if (full) { paintLine(b, s, -W / 2, 0, W / 2, 0, Y); paintArc(b, s, 0, 0, 1.8, 0, 360, Y); }
    for (const r of full ? [0, 180] : [0]) b.at([0, 0, 0], () => {
      const e = z0 + 1.575, a = (Math.acos(6.6 / 6.75) * 180) / Math.PI; for (const x of [-2.45, 2.45]) paintLine(b, s, x, z0, x, z0 + 5.8, Y); paintLine(b, s, -2.45, z0 + 5.8, 2.45, z0 + 5.8, Y); paintArc(b, s, 0, z0 + 5.8, 1.8, 180, 360, Y);
      for (const x of [-6.6, 6.6]) paintLine(b, s, x, z0, x, e + 1.42, Y); paintArc(b, s, 0, e, 6.75, 360 - a - 0.2, 180 + a + 0.2, Y); paintArc(b, s, 0, e, 1.25, 180, 360, Y);
    }, [0, r, 0]);
  });
  for (const r of full ? [0, 180] : [0]) b.at([0, 0, 0], () => b.at([0, y, z0 + 1.2], () => hoop(b)), [0, r, 0]);
  if (flag(p, 'fence', true)) { // mesh fence with a gap on both long sides
    const h = 3.6, gp = b.pal('#38463d', 0.5, 0.4), net = netSurf(b, 'chain'), X = W / 2 + m - 0.1, Z = L / 2 + m - 0.1, runs: [P2, P2][] = [[[-X, -Z], [X, -Z]], [[X, Z], [-X, Z]], [[X, -Z], [X, -1.6]], [[X, 1.6], [X, Z]], [[-X, Z], [-X, 1.6]], [[-X, -1.6], [-X, -Z]]];
    for (const [a, c] of runs) { const l = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.round(l / 2.8)), yaw = (-Math.atan2(c[1] - a[1], c[0] - a[0]) * 180) / Math.PI, mid: P3 = [(a[0] + c[0]) / 2, 0, (a[1] + c[1]) / 2];
      for (let i = 0; i <= n; i++) b.cyl(gp, 0.034, h, [a[0] + ((c[0] - a[0]) * i) / n, y + h / 2, a[1] + ((c[1] - a[1]) * i) / n], { seg: 8, c: 'metal' }); b.at(mid, () => { for (const q of [0.12, h * 0.5, h - 0.03]) b.box(gp, [l, 0.036, 0.036], [0, y + q, 0]); b.shadow(false, () => b.plane(net, l, h - 0.15, [0, y + h / 2 + 0.04, 0.02])); b.cbox('metal', [l, h, 0.05], [0, y + h / 2, 0]); }, [0, yaw, 0]); }
    for (const x of [-X, X]) b.opening([x, y + 1.7, 0], [3, 3.2], [0, 90, 0]);
  }
}

function goal(b: Build, p: PrefabParams): void {
  const k = str(p, 'size', 'full'), [w, h, t, d] = k === 'full' ? [7.32, 2.44, 0.9, 2] : k === 'futsal' ? [3, 2, 0.8, 1] : [1.8, 1.2, 0.35, 0.75], s = b.pal('#e9e9e4', 0.35), n = b.pal('#8d9396', 0.45, 0.6), r = k === 'full' ? 0.06 : 0.04, x = w / 2 + r, H = h + r;
  b.tube(s, [[-x, 0, 0], [-x, H, 0], [x, H, 0], [x, 0, 0]], r, { seg: 14, c: 'metal' });
  for (const sg of [-1, 1]) b.tube(n, rounded([[sg * x, H, -r], [sg * x, H - 0.04, -t], [sg * x, 0.03, -d], [sg * x, 0.03, -r]], 0.12, 4), 0.022, { seg: 7 }); b.tube(n, [[-x, 0.03, -d], [x, 0.03, -d]], 0.022, { seg: 7 }); b.tube(n, [[-x, H - 0.04, -t], [x, H - 0.04, -t]], 0.014, { seg: 6 });
  const net = netSurf(b, 'square'), sag = (u: number, v: number): number => Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
  b.shadow(false, () => {
    b.grid(net, 14, 8, (u, v) => { const y = (1 - v) * (H - 0.05), z = -t - (d - t) * v; return [(u - 0.5) * 2 * x, y - 0.04 * sag(u, v), z + 0.16 * sag(u, v) * (0.6 + 0.4 * Math.sin(u * 19))]; }); b.grid(net, 14, 3, (u, v) => [(u - 0.5) * 2 * x, H - 0.03 - 0.1 * sag(u, v), -t * v]);
    for (const sg of [-1, 1]) b.grid(net, 6, 6, (u, v) => { const y = (1 - v) * (H - 0.04), zb = -t - (d - t) * v; return [sg * (x - 0.05 * sag(u, v)), y, zb * u]; });
  });
  b.cbox('fabric', [w, Math.hypot(H, d - t), 0.05], [0, H / 2, -(t + d) / 2], [(Math.atan2(d - t, H) * 180) / Math.PI, 0, 0]); b.cbox('fabric', [w, 0.05, t], [0, H, -t / 2]); for (const sg of [-1, 1]) b.cbox('fabric', [0.05, H, (d + t) / 2], [sg * x, H / 2, -(d + t) / 4]);
  b.opening([0, h / 2, 0], [w, h]);
}

function grandstand(b: Build, p: PrefabParams): void {
  const secs = num(p, 'sections', 3), rows = num(p, 'rows', 14), roof = flag(p, 'roof', true), lights = flag(p, 'lights', true), on = num(p, 'lit', 0) > 0, SW = 10, AW = 1.3, W = secs * SW + (secs + 1) * AW, dr = 0.82, rr = 0.43, y0 = 1.3, D = rows * dr, H = y0 + rows * rr, r = b.rng;
  const con = b.tex('concrete_wall_008', { tint: '#dcd9d1' }), steel = b.pal('#d3d5d3', 0.4, 0.4), seatC = str(p, 'color', '#1f4f8a'), seat = b.pal(seatC, 0.38), alt = b.pal('#d9d8d2', 0.38), dark = b.pal('#22262a', 0.6), sheet = b.tuv('box_profile_metal_sheet', { tint: '#dfe1df' });
  b.wear = (x, y, z) => [0.2 + 0.25 * Math.max(0, Math.sin(x * 1.3 + y * 3 + z)) * 0.6, 0];
  b.at([0, 0, D / 2], () => {
    for (let i = 0; i < rows; i++) { const y = y0 + i * rr, z = -i * dr; if (i) b.quad(con, [-W / 2, y - rr, z], [W / 2, y - rr, z], [W / 2, y, z], [-W / 2, y, z], { tone: 0.9 }); b.quad(con, [-W / 2, y, z], [W / 2, y, z], [W / 2, y, z - dr], [-W / 2, y, z - dr]); }
    b.box(con, [W, y0 + 1, 0.2], [0, (y0 + 1) / 2, 1.5], { bevel: 0.01, c: 'concrete' }); b.quad(con, [-W / 2, y0, 1.4], [W / 2, y0, 1.4], [W / 2, y0, 0], [-W / 2, y0, 0]);
    const prof: P2[] = []; for (let i = 0; i < rows; i++) prof.push([-i * dr, y0 + i * rr], [-(i + 1) * dr, y0 + i * rr]); const under: P2[] = [[-D, H - rr - 0.5], [0, y0 - 0.5], [1.4, y0 - 0.5], [1.4, y0]];
    const side: P2[] = [...prof, ...under]; const cols = secs + 1;
    for (let i = 0; i < cols; i++) { const x = -W / 2 + 0.25 + (i * (W - 0.5)) / (cols - 1); b.at([x, 0, 0], () => b.extrude(con, side.map(([a, c]): P2 => [-a, c]), 0.4, [0, 0, 0], { bevel: 0.01 }), [0, 90, 0]); for (const z of [-D * 0.45, -D + 0.3]) b.box(con, [0.4, y0 - z * (rr / dr) - 0.2, 0.5], [x, (y0 - z * (rr / dr) - 0.2) / 2, z], { bevel: 0.02, c: 'concrete' }); b.box(con, [0.4, y0 - 0.3, 0.4], [x, (y0 - 0.3) / 2, 1.1], { c: 'concrete' }); }
    b.quad(con, [-W / 2, H - rr - 0.5, -D], [W / 2, H - rr - 0.5, -D], [W / 2, y0 - 0.5, 0], [-W / 2, y0 - 0.5, 0], { tone: 0.62 }); // soffit
    b.cmesh('concrete', (m) => { const f = m.pal('#fff'); m.quad(f, [-W / 2, y0, 0.2], [W / 2, y0, 0.2], [W / 2, H, -D], [-W / 2, H, -D]); m.quad(f, [-W / 2, H - rr - 0.5, -D], [W / 2, H - rr - 0.5, -D], [W / 2, y0 - 0.5, 0], [-W / 2, y0 - 0.5, 0]); m.quad(f, [-W / 2, y0, 1.4], [W / 2, y0, 1.4], [W / 2, y0, 0], [-W / 2, y0, 0]); });
    b.box(con, [W, 1.2, 0.18], [0, H + 0.2, -D - 0.09], { bevel: 0.01, c: 'concrete' });
    railing(b, steel, [[-W / 2 + 0.05, y0 + 1, 1.5], [W / 2 - 0.05, y0 + 1, 1.5]], 0.35, { style: 'rails', collide: false });
    // seats: single shells near the camera, continuous rows far away
    const secX = (s: number): number => -W / 2 + AW + s * (SW + AW), ns = Math.floor(SW / 0.52);
    b.lod(0, 38, () => { for (let s = 0; s < secs; s++) for (let i = 0; i < rows; i++) for (let q = 0; q < ns; q++) { const x = secX(s) + 0.26 + (q * (SW - 0.52)) / (ns - 1), y = y0 + i * rr, z = -i * dr - 0.36, m = r() < 0.04 ? alt : seat, up = r() < 0.12; b.box(m, [0.44, 0.045, 0.38], up ? [x, y + 0.56, z - 0.13] : [x, y + 0.42, z + 0.04], { rot: up ? [82, 0, 0] : [-4, 0, 0] }); b.box(m, [0.44, 0.36, 0.04], [x, y + 0.62, z - 0.18], { rot: [-9, 0, 0] }); if (q % 2 === 0) b.box(dark, [0.05, 0.4, 0.05], [x, y + 0.2, z - 0.08], { skip: 'yY' }); } });
    b.lod(38, 1e9, () => { for (let s = 0; s < secs; s++) for (let i = 0; i < rows; i++) { const x = secX(s) + SW / 2, y = y0 + i * rr, z = -i * dr - 0.36; b.quad(seat, [x - SW / 2, y + 0.43, z + 0.22], [x + SW / 2, y + 0.43, z + 0.22], [x + SW / 2, y + 0.43, z - 0.16], [x - SW / 2, y + 0.43, z - 0.16]); b.quad(seat, [x - SW / 2, y + 0.45, z - 0.16], [x + SW / 2, y + 0.45, z - 0.16], [x + SW / 2, y + 0.8, z - 0.21], [x - SW / 2, y + 0.8, z - 0.21], { tone: 0.9 }); } });
    // aisle steps with yellow edges
    const yel = b.pal('#c9a227', 0.6); for (let s = 0; s <= secs; s++) { const x = -W / 2 + s * (SW + AW) + AW / 2; for (let i = 0; i < rows - 1; i++) { const y = y0 + i * rr, z = -i * dr; b.box(con, [AW - 0.2, rr / 2, 0.4], [x, y + rr / 4, z - dr + 0.2], { skip: 'yz' }); b.lod(0, 60, () => { b.box(yel, [AW - 0.2, 0.006, 0.05], [x, y + rr / 2 + 0.002, z - dr + 0.375]); b.box(yel, [AW - 0.2, 0.006, 0.05], [x, y + rr + 0.002, z - dr - 0.03]); }); } }
    if (!roof) return;
    const n = Math.max(2, Math.round(W / 7)), top = H + 5.2, reach = D + 2.6, front: P3 = [0, top + 1.1, 2.2];
    for (let i = 0; i <= n; i++) { // cantilever trusses tied back to the ground
      const x = -W / 2 + 0.3 + (i * (W - 0.6)) / n, zb = -D - 0.7; b.box(steel, [0.32, top, 0.42], [x, top / 2, zb], { bevel: 0.02, c: 'metal' });
      const lo = (t: number): P3 => [x, top + (front[1] - top) * t, zb + (front[2] - zb) * t], hi = (t: number): P3 => [x, top + 1.9 + (front[1] + 0.25 - top - 1.9) * t, zb + (front[2] - zb) * t]; b.tube(steel, [lo(0), lo(1)], 0.09, { seg: 8 }); b.tube(steel, [hi(0), hi(1)], 0.09, { seg: 8, c: 'metal' }); const m = 9; for (let k = 0; k < m; k++) { b.tube(steel, [lo(k / m), hi((k + 0.5) / m), lo((k + 1) / m)], 0.045, { seg: 6 }); } b.tube(steel, [[x, top + 1.8, zb], [x, 0.1, zb - 2.4]], 0.07, { seg: 8, c: 'metal' }); b.box(con, [0.7, 0.5, 0.7], [x, 0.15, zb - 2.4], { bevel: 0.02 });
    }
    const zb = -D - 1.2, a = (Math.atan2(front[1] + 0.25 - top - 1.9, front[2] - zb) * 180) / Math.PI, len = Math.hypot(reach, 1.5) + 1.4; b.at([0, top + 1.42 + 0.1, (front[2] + zb) / 2 + 0.2], () => { b.box(sheet, [W + 0.6, 0.06, len], [0, 0.32, 0], { grain: 2 }); b.box(steel, [W + 0.7, 0.42, 0.14], [0, 0.22, len / 2], { bevel: 0.02 }); for (let k = 0; k < 6; k++) b.box(steel, [W, 0.12, 0.07], [0, 0.22, -len / 2 + ((k + 0.5) * len) / 6]); b.cbox('metal', [W + 0.6, 0.12, len], [0, 0.3, 0]); }, [-a, 0, 0]);
    if (lights) for (let i = 0; i < secs * 3; i++) { const x = -W / 2 + ((i + 0.5) * W) / (secs * 3), glow = b.pal(on ? '#ffffff' : '#cfd6da', 0.15, 0, on ? { color: '#eef4ff', k: 22 } : undefined); b.at([x, front[1] + 0.62, front[2] + 0.55], () => { b.box(dark, [1.1, 0.42, 0.14], [0, 0.1, 0], { bevel: 0.02 }); for (const q of [-0.36, 0, 0.36]) b.box(glow, [0.3, 0.3, 0.02], [q, 0.1, 0.075]); b.box(steel, [0.06, 0.4, 0.4], [0, -0.1, -0.18]); if (on) b.light({ type: 'spot', pos: [0, 0.1, 0.2], dir: [0, -0.45, 1], color: '#eef4ff', intensity: 9, range: 90, angle: 95, bake: true, realtime: i % 3 === 1 }); }, [32, 0, 0]); }
    b.opening([0, (H + top) / 2 + 1, -D * 0.55], [W * 0.7, 3.5]);
  });
}

function slide(b: Build, from: P3, len: number, c: Surf): void { // open chute running towards +z
  const [x, h, z] = from, pts: P3[] = Array.from({ length: 13 }, (_, i): P3 => { const t = i / 12, y = 0.22 + (h - 0.22) * (t < 0.12 ? 1 : 1 - THREE.MathUtils.smoothstep((t - 0.12) / 0.88, 0, 1) * 1); return [x, y, z + len * t]; });
  const u: P2[] = [[-0.25, 0.16], [-0.25, 0.03], [-0.2, 0], [0.2, 0], [0.25, 0.03], [0.25, 0.16], [0.28, 0.16], [0.28, 0.01], [0.21, -0.03], [-0.21, -0.03], [-0.28, 0.01], [-0.28, 0.16]];
  b.sweep(c, u, pts, { caps: true }); for (let i = 0; i < 12; i += 2) { const a = pts[i], e = pts[Math.min(12, i + 2)]; b.cbox('plastic', [0.56, 0.14, Math.hypot(e[1] - a[1], e[2] - a[2])], [x, (a[1] + e[1]) / 2 + 0.03, (a[2] + e[2]) / 2], [(Math.atan2(a[1] - e[1], e[2] - a[2]) * 180) / Math.PI, 0, 0]); }
}
function playground(b: Build, p: PrefabParams): void {
  const wood = b.tuv('raw_plank_wall', { tint: '#dcc49c' }), post = b.tuv('raw_plank_wall', { tint: '#c0a378' }), red = b.pal('#b7352a', 0.4), blue = b.pal('#22649a', 0.4), yel = b.pal('#d9a51f', 0.4), green = b.pal('#3f7f3a', 0.45), g = b.pal('#8b9092', 0.45, 0.75), rope = netSurf(b, 'rope'), r = b.rng;
  if (flag(p, 'floor', true)) { const m = b.tex('rubberized_track', { variation: 0.5 }); b.grid(m, 5, 4, (u, v) => [(u - 0.5) * 11, 0.05, (0.5 - v) * 8]); for (const [l, x, z, a] of [[11, 0, 4, 0], [11, 0, -4, 0], [8, 5.5, 0, 90], [8, -5.5, 0, 90]]) b.box(post, [l + 0.12, 0.3, 0.12], [x, 0, z], { rot: [0, a, 0], bevel: 0.02, c: 'wood' }); b.cbox('rubber', [11, 0.3, 8], [0, -0.1, 0]); }
  const tower = (x: number, z: number, s: number, y: number, roof: Surf | null, open: string): void => b.at([x, 0, z], () => {
    const top = roof ? y + 1.9 : y + 1, e = s / 2; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.box(post, [0.11, top, 0.11], [sx * e, top / 2, sz * e], { bevel: 0.015, c: 'wood' }); if (!roof) b.sphere(yel, 0.075, [sx * e, top + 0.04, sz * e], { seg: 10 }); }
    const n = Math.round((s + 0.1) / 0.145); for (let i = 0; i < n; i++) b.box(wood, [s + 0.1, 0.035, 0.135], [0, y - 0.018, -e - 0.05 + ((i + 0.5) * (s + 0.1)) / n], { bevel: 0.006, tone: 0.86 + r() * 0.14 }); for (const q of [-e, e]) b.box(post, [s, 0.12, 0.05], [0, y - 0.1, q]); b.cbox('wood', [s + 0.1, 0.08, s + 0.1], [0, y - 0.03, 0]);
    for (const [k, rot] of [['s', 0], ['e', 90], ['n', 180], ['w', 270]] as [string, number][]) if (!open.includes(k)) b.at([0, y, 0], () => b.at([0, 0, e], () => { const m = Math.round((s - 0.15) / 0.13); for (let i = 0; i < m; i++) b.box(i % 3 === 1 ? blue : wood, [0.1, 0.72, 0.022], [-s / 2 + 0.075 + ((i + 0.5) * (s - 0.15)) / m, 0.45, 0], { bevel: 0.008, tone: 0.9 + r() * 0.1 }); for (const q of [0.2, 0.7]) b.box(post, [s - 0.1, 0.07, 0.035], [0, q, -0.028]); b.cbox('wood', [s, 0.75, 0.06], [0, 0.45, 0]); }), [0, rot, 0]);
    if (roof) { const rh = 0.75, w = e + 0.28; for (const sg of [-1, 1]) { b.at([sg * w * 0.5, top + rh / 2 - 0.02, 0], () => { const m = 6, L = Math.hypot(w, rh) + 0.1; for (let i = 0; i < m; i++) b.box(roof, [L / m + 0.03, 0.024, 2 * w], [-L / 2 + ((i + 0.5) * L) / m, 0.012 * (i % 2), 0], { bevel: 0.006 }); b.cbox('wood', [L, 0.05, 2 * w], [0, 0, 0]); }, [0, 0, (-sg * Math.atan2(rh, w) * 180) / Math.PI]); } for (const z1 of [-e, e]) b.extrude(wood, [[-e - 0.05, top - 0.02], [e + 0.05, top - 0.02], [0, top + rh * 0.86]], 0.03, [0, 0, z1]); }
  });
  tower(-2.6, 0, 1.6, 1.5, red, 'sew'); tower(1.5, 0, 1.3, 1.2, null, 'wne');
  // plank bridge with chains
  const x0 = -1.8, x1 = 0.85, B = (t: number): number => 1.48 - 0.29 * t - 0.16 * Math.sin(Math.PI * t); for (let i = 0; i < 13; i++) { const t = (i + 0.5) / 13; b.box(wood, [0.16, 0.035, 0.85], [x0 + (x1 - x0) * t, B(t), 0], { bevel: 0.006, tone: 0.85 + r() * 0.15, c: 'wood' }); }
  for (const z of [-0.45, 0.45]) { const top: P3[] = Array.from({ length: 11 }, (_, i): P3 => [x0 + ((x1 - x0) * i) / 10, B(i / 10) + 0.78, z]); b.tube(g, top, 0.012, { seg: 5, c: 'metal' }); b.shadow(false, () => b.grid(rope, 10, 3, (u, v) => [x0 + (x1 - x0) * u, B(u) + 0.02 + 0.76 * v, z])); }
  slide(b, [-2.6, 1.5, 0.85], 3, yel); for (const sg of [-1, 1]) b.tube(red, rounded([[-2.6 + sg * 0.31, 1.5, 0.82], [-2.6 + sg * 0.31, 2.2, 0.82], [-2.6 + sg * 0.31, 2.2, 1.0], [-2.6 + sg * 0.31, 1.62, 1.35]], 0.1), 0.016, { seg: 7 });
  // climbing net, ladder, pole
  b.shadow(false, () => b.grid(rope, 6, 8, (u, v) => [-3.45 - 1.1 * (1 - v), 1.5 * v, (u - 0.5) * 1.5])); b.tube(post, [[-4.55, 0.05, -0.75], [-3.42, 1.55, -0.75]], 0.045, { seg: 8, c: 'wood' }); b.tube(post, [[-4.55, 0.05, 0.75], [-3.42, 1.55, 0.75]], 0.045, { seg: 8, c: 'wood' });
  for (const z of [-0.28, 0.28]) b.tube(g, [[2.7, 0.03, z], [2.17, 1.95, z]], 0.02, { seg: 7 }); for (let i = 1; i < 6; i++) b.tube(green, [[2.7 - 0.53 * (i / 6.4), (1.92 * i) / 6.4, -0.28], [2.7 - 0.53 * (i / 6.4), (1.92 * i) / 6.4, 0.28]], 0.018, { seg: 6 }); b.cbox('metal', [0.05, 2, 0.6], [2.43, 0.98, 0], [0, 0, 15.4]);
  b.tube(red, rounded([[1.5, 0, -1.25], [1.5, 2.15, -1.25], [1.5, 2.15, -0.7]], 0.15), 0.024, { seg: 8, c: 'metal' });
  // spring riders
  for (const [x, z, c, a] of [[4.3, 2.2, green, 30], [4.4, -2.2, red, -50]] as [number, number, Surf, number][]) b.at([x, 0.05, z], () => { b.tube(b.pal('#2b2d2f', 0.4, 0.8), Array.from({ length: 50 }, (_, i): P3 => { const q = (i / 49) * Math.PI * 9; return [Math.cos(q) * 0.09, 0.03 + (i / 49) * 0.36, Math.sin(q) * 0.09]; }), 0.012, { seg: 5 }); const body: P2[] = [[-0.45, 0.45], [-0.5, 0.8], [-0.38, 0.92], [-0.22, 0.78], [-0.05, 0.62], [0.2, 0.62], [0.42, 0.8], [0.5, 0.62], [0.4, 0.42], [0, 0.36]]; for (const q of [-0.1, 0.1]) b.extrude(c, body, 0.025, [0, 0, q], { bevel: 0.006, smooth: 50 }); b.box(yel, [0.3, 0.03, 0.26], [0.05, 0.62, 0], { bevel: 0.012 }); b.tube(g, [[-0.22, 0.8, -0.28], [-0.22, 0.8, 0.28]], 0.014, { seg: 6 }); b.cbox('plastic', [0.9, 0.6, 0.3], [0, 0.55, 0]); }, [0, a, 0]);
  b.opening([-0.5, 0.75, 0], [2.4, 1.2]);
}
function swings(b: Build, p: PrefabParams): void {
  const n = num(p, 'seats', 2), H = 2.4, bay = 1.5, W = n * bay + 0.6, c = b.pal(str(p, 'color', '#22649a'), 0.4, 0.2), g = b.pal('#8b9092', 0.4, 0.8), rub = b.pal('#17181a', 0.7), sway = flag(p, 'moving', true);
  b.tube(c, [[-W / 2, H, 0], [W / 2, H, 0]], 0.045, { seg: 12, c: 'metal' }); for (const x of [-W / 2, W / 2]) { for (const z of [-1, 1]) b.tube(c, [[x, H, 0], [x + Math.sign(x) * 0.12, 0, z * 1.05]], 0.038, { seg: 10, c: 'metal' }); b.tube(c, [[x + Math.sign(x) * 0.07, 1, -0.6], [x + Math.sign(x) * 0.07, 1, 0.6]], 0.025, { seg: 8 }); }
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * bay, ph = i * 2.1, amp = sway ? 0.5 - 0.16 * i : 0; b.node((t, out) => { out.makeRotationX(amp * Math.sin(t * 2.15 + ph)); out.setPosition(x, H - 0.05, 0); }, () => { for (const s of [-1, 1]) b.shadow(false, () => b.tube(g, [[s * 0.24, 0, 0], [s * 0.24, -H + 0.55, 0]], 0.006, { seg: 4 })); b.box(rub, [0.5, 0.035, 0.2], [0, -H + 0.54, 0], { bevel: 0.012, c: 'rubber' }); b.cbox('metal', [0.5, H - 0.6, 0.02], [0, -H / 2 + 0.3, 0]); }); }
  b.opening([0, H / 2, 0], [W, H]);
}
function dome(b: Build, p: PrefabParams): void { // climbing dome from triangles between rings
  const R = num(p, 'radius', 2.2), rings = 3, m = 10, cs = ['#b7352a', '#d9a51f', '#22649a'].map((c) => b.pal(c, 0.4, 0.2)), P = (j: number, i: number): P3 => { const e = (j / rings) * 78 * (Math.PI / 180), a = ((i + (j % 2) / 2) / m) * Math.PI * 2; return [Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R]; }, bar = (a: P3, c: P3, k: number): void => b.tube(cs[k % 3], [a, c], 0.021, { seg: 7, caps: false, c: 'metal' });
  for (let j = 0; j <= rings; j++) for (let i = 0; i < m; i++) { if (j > 0) bar(P(j, i), P(j, i + 1), j); if (j < rings) { bar(P(j, i), P(j + 1, i), j + 1); bar(P(j, i + 1), P(j + 1, i + (j % 2 ? 1 : 0)), j + 2); } b.sphere(cs[(j + 1) % 3], 0.045, P(j, i), { seg: 8 }); }
  b.opening([0, R * 0.36, R * 0.93], [1, 1], [-20, 0, 0]);
}

const T = ['park', 'leisure', 'sport'];
export const park: PrefabDef[] = [
  def('basketball_court', ['Basketball court', 'Basketbol sahası'], 'urban', [pSel('size', ['Size', 'Boyut'], 'full', { full: ['Full court', 'Tam saha'], half: ['Half court', 'Yarım saha'] }), pSel('color', ['Colours', 'Renkler'], 'blue', { blue: ['Blue', 'Mavi'], red: ['Terracotta', 'Kiremit'], green: ['Green', 'Yeşil'] }), pBool('fence', ['Fence', 'Tel örgü'], true)], court, T),
  def('football_goal', ['Football goal', 'Futbol kalesi'], 'prop', [pSel('size', ['Size', 'Boyut'], 'full', { full: ['Full size', 'Tam boy'], futsal: ['Futsal', 'Futsal'], mini: ['Mini', 'Mini'] })], goal, T),
  def('grandstand', ['Grandstand', 'Tribün'], 'structure', [pNum('sections', ['Sections', 'Blok'], 3, 1, 8), pNum('rows', ['Rows', 'Sıra'], 14, 5, 30), pColor('color', ['Seats', 'Koltuk rengi'], '#1f4f8a'), pBool('roof', ['Roof', 'Çatı'], true), pBool('lights', ['Floodlights', 'Projektörler'], true), pLit(), pSeed()], grandstand, ['stadium', ...T]),
  def('playground', ['Playground', 'Oyun parkı'], 'urban', [pBool('floor', ['Rubber floor', 'Kauçuk zemin'], true), pSeed()], playground, T),
  def('swing_set', ['Swings', 'Salıncak'], 'urban', [pNum('seats', ['Seats', 'Salıncak sayısı'], 2, 1, 4), pColor('color', ['Colour', 'Renk'], '#22649a'), pBool('moving', ['Moving', 'Hareketli'], true)], swings, T),
  def('climbing_dome', ['Climbing dome', 'Tırmanma kubbesi'], 'urban', [pNum('radius', ['Radius', 'Yarıçap'], 2.2, 1.2, 6, 0.1)], dome, T),
];
