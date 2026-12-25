// Fairground: ferris wheel and steel roller coaster.
import * as THREE from 'three';
import type { PrefabDef, PrefabParams } from '../../../core/types';
import { flag, num, rounded, str, type Build, type P2, type P3 } from './lib/build';
import { def, pBool, pColor, pLit, pNum, pSel } from './lib/def';
import { circle, railing } from './lib/facade';

const D = Math.PI / 180;

function ferris(b: Build, p: PrefabParams): void {
  const R = num(p, 'radius', 14), n = num(p, 'cabins', 16), rpm = num(p, 'speed', 1.2), on = num(p, 'lit', 0) > 0, H = R + 3.4, w = (rpm * Math.PI * 2) / 60, half = 1.15, white = b.pal('#d9dcdc', 0.4, 0.4), frame = b.pal(str(p, 'color', '#1f5f86'), 0.42, 0.3), dark = b.pal('#2c3033', 0.6, 0.3), cable = b.pal('#9a9fa1', 0.4, 0.8);
  const con = b.tex('concrete_wall_008'), cols = ['#b8372c', '#d99a20', '#2d6f9d', '#3f8050', '#7c4a86'].map((c) => b.pal(c, 0.3)), bulbs = ['#ffcf73', '#ff4d6d', '#4dc4ff'].map((c) => b.pal(on ? '#ffffff' : '#d8d5cc', 0.3, 0, on ? { color: c, k: 7 } : undefined));
  // legs and drum
  for (const z of [-1, 1]) {
    for (const x of [-1, 1]) { const foot: P3 = [x * R * 0.52, 0.3, z * (half + 1.9)], top: P3 = [x * 0.35, H, z * (half + 0.55)]; b.tube(frame, [foot, top], 0.24, { seg: 14, c: 'metal' }); b.box(con, [1.5, 0.7, 1.5], [foot[0], 0.2, foot[2]], { bevel: 0.05, c: 'concrete' }); b.cyl(dark, 0.4, 0.05, [foot[0], 0.57, foot[2]], { seg: 16 }); }
    for (const t of [0.35, 0.68]) { const y = 0.3 + (H - 0.3) * t, x = R * 0.52 + (0.35 - R * 0.52) * t, q = z * (half + 1.9 - 1.35 * t); b.tube(frame, [[-x, y, q], [x, y, q]], 0.12, { seg: 10, c: 'metal' }); if (t < 0.5) b.tube(frame, [[-R * 0.52, 0.5, z * (half + 1.88)], [x * 0.2, y, q], [R * 0.52, 0.5, z * (half + 1.88)]], 0.06, { seg: 8 }); }
  }
  b.cyl(dark, 0.42, 2 * half + 1.7, [0, H, 0], { rot: [90, 0, 0], seg: 20, bevel: 0.05, c: 'metal' });
  // boarding deck
  b.box(b.tuv('wood_floor_deck'), [7, 0.12, 5.4], [0, 1.0, 0], { bevel: 0.01, c: 'wood' }); for (const x of [-3.3, 0, 3.3]) for (const z of [-2.5, 2.5]) b.box(dark, [0.12, 1, 0.12], [x, 0.5, z]); railing(b, white, [[-3.4, 1.06, 2.6], [3.4, 1.06, 2.6]], 1, { style: 'rails' }); railing(b, white, [[3.4, 1.06, -2.6], [-3.4, 1.06, -2.6]], 1, { style: 'rails' });
  for (let i = 0; i < 6; i++) b.box(dark, [1, 0.04, 2.4], [3.5 + 0.28 * (i + 0.6), 0.9 - i * 0.165, 0]);
  // wheel
  b.node((t, out) => { out.makeRotationZ(-w * t); out.setPosition(0, H, 0); }, () => {
    for (let i = 0; i < n; i++) { const at = (r: number, a: number): P3 => [Math.cos(a) * r, Math.sin(a) * r, 0], a = (i / n) * Math.PI * 2, da = (Math.PI * 2) / n; b.cbar('metal', at(R - 0.5, a), at(R - 0.5, a + da), half * 0.95); b.cbar('metal', at(0.6, a), at(R - 1.2, a), 0.03); }
    const wheel = (far: boolean): void => {
    const s = (k: number): number => (far ? Math.max(3, Math.round(k / 2)) : k), m = n * 3, ring = (r: number, z: number): P3[] => circle([0, 0, z], r, m); for (const z of [-half, half]) { b.tube(white, ring(R, z), 0.085, { seg: s(8), closed: true }); b.tube(white, ring(R - 1.15, z), 0.055, { seg: s(7), closed: true }); }
    const at = (r: number, a: number, z: number): P3 => [Math.cos(a) * r, Math.sin(a) * r, z];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, da = (Math.PI * 2) / n; b.tube(white, [at(R, a, -half), at(R, a, half)], 0.05, { seg: s(7) }); b.tube(white, [at(R - 1.15, a + da / 2, -half), at(R - 1.15, a + da / 2, half)], 0.035, { seg: s(6) });
      for (const z of [-half, half]) { b.tube(white, [at(R - 1.15, a - da / 2, z), at(R, a, z), at(R - 1.15, a + da / 2, z)], 0.035, { seg: s(6) }); b.tube(cable, [at(0.6, a, z * 0.9), at(R - 1.1, a, z)], 0.018, { seg: s(5), caps: false }); b.tube(cable, [at(0.6, a + 0.5, z * 0.9), at(R - 1.1, a, z)], 0.012, { seg: s(4), caps: false }); }
      if (!far || on) b.shadow(false, () => { for (const z of [-half - 0.1, half + 0.1]) { const q = Math.max(4, Math.round((R - 2) / 1.1)); for (let k = 0; k < q; k++) b.sphere(bulbs[(i + k) % 3], 0.055, at(1.6 + (k * (R - 2.6)) / (q - 1), a, z), { seg: s(6) }); for (let k = 0; k < 4; k++) b.sphere(bulbs[k % 3], 0.05, at(R + 0.04, a + (k / 4) * da, z), { seg: s(6) }); } });
    }
    };
    b.lod(0, 80, () => wheel(false)); b.lod(80, 1e9, () => wheel(true));
    for (const z of [-half, half]) b.cyl(frame, [0.75, 0.75], 0.18, [0, 0, z * 0.9], { rot: [90, 0, 0], seg: 24, bevel: 0.03 });
  });
  // cabins keep upright
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, c = cols[i % cols.length], rr = R;
    b.node((t, out) => { const q = a - w * t; out.makeRotationZ(0.05 * Math.sin(t * 0.9 + i)); out.setPosition(Math.cos(q) * rr, H + Math.sin(q) * rr, 0); }, () => {
      const cab = (lod: 0 | 1): void => {
        b.lathe(c, [[0.12, -2.02], [0.55, -1.98], [0.82, -1.72], [0.86, -1.18], [0.89, -1.15], [0.89, -1.1], [0.8, -1.1], [0.77, -1.7], [0, -1.78]], [0, 0, 0], { seg: lod ? 8 : 18, sharp: 50 }); b.lathe(c, [[0.96, -0.3], [0.94, -0.22], [0.5, 0.0], [0, 0.08]], [0, 0, 0], { seg: lod ? 8 : 18, sharp: 60 }); b.lathe(white, [[0, -0.28], [0.95, -0.3]], [0, 0, 0], { seg: lod ? 8 : 18 });
        for (let k = 0; k < 6; k++) { const q = (k / 6) * Math.PI * 2 + 0.5; b.cyl(white, 0.018, 0.86, [Math.cos(q) * 0.84, -0.72, Math.sin(q) * 0.84], { seg: lod ? 4 : 7, caps: 0 }); }
        if (!lod) { b.lathe(dark, [[0.4, -1.42], [0.74, -1.42], [0.74, -1.36], [0.4, -1.36]], [0, 0, 0], { seg: 18 }); b.cyl(cable, 0.05, 1.5, [0, -1.0, 0], { seg: 8 }); }
        b.box(white, [0.09, 0.09, 1.9], [0, 0.06, 0], { bevel: 0.02 });
      };
      b.lod(0, 40, () => cab(0)); b.lod(40, 1e9, () => cab(1)); b.ccyl('plastic', 0.9, 2.1, [0, -0.98, 0]);
    });
  }
  if (on) { b.light({ type: 'point', pos: [0, H, 3], color: '#ffd9a0', intensity: 5, range: R * 2, bake: true, realtime: true }); b.light({ type: 'point', pos: [0, 3, 2], color: '#ffcf8a', intensity: 2, range: 14, bake: true, realtime: true }); }
  b.opening([0, H - R * 0.5, 0], [R * 0.6, R * 0.5]);
}

interface Knot { p: P3; up?: P3 }
/** Track from knots with optional up vectors. Everything is laid out along frames of equal distance. */
function track(b: Build, knots: Knot[], closed: boolean, color: string, o: { train?: boolean; speed?: number } = {}): void {
  const V = knots.map((k) => new THREE.Vector3(...k.p)), curve = new THREE.CatmullRomCurve3(V, closed, 'centripetal'), L = curve.getLength(), N = Math.max(12, Math.round(L / 1.0)), fr: { p: THREE.Vector3; t: THREE.Vector3; r: THREE.Vector3; u: THREE.Vector3 }[] = [];
  curve.arcLengthDivisions = 600; curve.updateArcLengths();
  const m = knots.length, ups = knots.map((k) => new THREE.Vector3(...(k.up ?? [0, 1, 0])).normalize());
  const frame = (s: number): (typeof fr)[number] => { // s 0..1 in distance
    const u = curve.getUtoTmapping(s, 0), x = u * (closed ? m : m - 1), i = Math.floor(x) % m, f = x - Math.floor(x), j = closed ? (i + 1) % m : Math.min(m - 1, i + 1), p = curve.getPoint(u), t = curve.getTangent(u).normalize(), up = ups[i].clone().lerp(ups[j], THREE.MathUtils.smoothstep(f, 0, 1));
    if (up.lengthSq() < 0.01) up.copy(ups[i]); const r = t.clone().cross(up).normalize(), v = r.clone().cross(t).normalize(); return { p, t, r, u: v };
  };
  for (let i = 0; i <= N; i++) fr.push(frame(Math.min(1, i / N)));
  const off = (f: (typeof fr)[number], x: number, y: number): P3 => [f.p.x + f.r.x * x + f.u.x * y, f.p.y + f.r.y * x + f.u.y * y, f.p.z + f.r.z * x + f.u.z * y];
  const paint = b.pal(color, 0.38, 0.2), rail = b.pal('#c9cccd', 0.35, 0.7), tie = b.pal(color, 0.45, 0.2), leg = b.pal('#d9dad6', 0.45, 0.2), con = b.tex('concrete_wall_008'), pts = closed ? fr.slice(0, N) : fr;
  const steelwork = (far: boolean): void => {
    const line = far ? pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1) : pts;
    b.tube(paint, line.map((f) => off(f, 0, -0.62)), 0.19, { seg: far ? 6 : 12, closed }); for (const x of [-0.55, 0.55]) b.tube(rail, line.map((f) => off(f, x, 0)), 0.06, { seg: far ? 4 : 8, closed });
    for (let i = 0; i < N; i++) { const f = fr[i], n = far ? 3 : 6; for (const x of [-0.55, 0.55]) b.tube(tie, [off(f, x, 0), off(f, x * 0.2, -0.5)], 0.045, { seg: n, caps: false }); if (i % 2 === 0) b.tube(tie, [off(f, -0.55, -0.02), off(f, 0.55, -0.02)], 0.035, { seg: n, caps: false }); }
  };
  b.lod(0, 90, () => steelwork(false)); b.lod(90, 1e9, () => steelwork(true));
  for (let i = 0; i < N; i += 2) { const a = fr[i], c = fr[Math.min(N, i + 2)], q = a.p.clone().add(c.p).multiplyScalar(0.5).addScaledVector(a.u, -0.35), M = new THREE.Matrix4().makeBasis(a.r, a.u, a.t.clone().negate()).setPosition(q); b.push(M); b.cbox('metal', [1.25, 0.85, a.p.distanceTo(c.p) + 0.05], [0, 0, 0]); b.pop(); }
  for (let i = 3, last = -9; i < N; i++) {
    const f = fr[i], a = off(f, 0, -0.8); if ((i - last) * (L / N) < 8 || f.u.y < 0.45 || a[1] < 1.3) continue;
    if (fr.some((g, k) => Math.abs(k - i) > 3 && g.p.y < f.p.y - 0.5 && Math.hypot(g.p.x - a[0], g.p.z - a[2]) < 1.7)) continue;
    last = i; const h = a[1]; b.tube(leg, [[a[0], 0.2, a[2]], a], h > 9 ? 0.24 : 0.17, { seg: 12, c: 'metal' }); b.box(con, [1, 0.6, 1], [a[0], 0.1, a[2]], { bevel: 0.04 }); b.cyl(leg, 0.34, 0.04, [a[0], 0.42, a[2]], { seg: 14 });
    if (h > 9) { const s = f.r.clone().setY(0).normalize(), e: P3 = [a[0] + s.x * h * 0.26, 0.2, a[2] + s.z * h * 0.26]; b.tube(leg, [e, [a[0], h * 0.72, a[2]]], 0.14, { seg: 10, c: 'metal' }); b.box(con, [0.9, 0.6, 0.9], [e[0], 0.1, e[2]], { bevel: 0.04 }); }
  }
  if (!o.train) return;
  // the train obeys energy conservation, with a constant chain speed on the lift
  const K = 900, top = Math.max(...fr.map((f) => f.p.y)), fine = Array.from({ length: K + 1 }, (_, i) => frame(i / K)), time = [0], v0 = o.speed ?? 2.6; for (let i = 1; i <= K; i++) { const y = fine[i].p.y, climb = i < K * 0.33 && fine[i].t.y > -0.02, v = climb ? v0 + (y < 4 ? 1.2 : 0) : Math.max(v0, Math.sqrt(Math.max(0, v0 * v0 + 2 * 9.81 * (top - y) * 0.8))); time.push(time[i - 1] + (fine[i].p.distanceTo(fine[i - 1].p) || 1e-3) / v); }
  const T = time[K], sAt = (t: number): number => { const q = ((t % T) + T) % T; let lo = 0, hi = K; while (hi - lo > 1) { const c = (lo + hi) >> 1; if (time[c] <= q) lo = c; else hi = c; } return (lo + (q - time[lo]) / (time[hi] - time[lo])) / K; };
  const body = b.pal('#b3261e', 0.22, 0.1), seat = b.pal('#1d1f22', 0.6), trim = b.pal('#e2b43a', 0.3, 0.4);
  for (let c = 0; c < 4; c++) b.node((t, out) => { const s = ((sAt(t) - (c * 2.35) / L) % 1 + 1) % 1, f = frame(s); out.makeBasis(f.r, f.u, f.t.clone().negate()); out.setPosition(f.p); }, () => {
    const prof: P2[] = [[-1.05, 0.12], [-1.05, 0.55], [-0.2, 0.62], [0.55, 0.62], c === 0 ? [1.35, 0.3] : [1.05, 0.55], [1.05, 0.1]]; b.at([0, 0, 0], () => b.extrude(body, prof, 1.16, [0, 0, 0], { bevel: 0.06, smooth: 25 }), [0, 90, 0]); b.box(trim, [1.2, 0.05, 2.0], [0, 0.32, 0.02], { bevel: 0.02 });
    for (const z of [-0.35, 0.62]) for (const x of [-0.29, 0.29]) { b.box(seat, [0.48, 0.75, 0.14], [x, 0.98, z + 0.16], { bevel: 0.05, rot: [8, 0, 0] }); b.box(seat, [0.48, 0.14, 0.42], [x, 0.62, z - 0.1], { bevel: 0.04 }); b.tube(trim, rounded([[x - 0.18, 1.3, z + 0.1], [x - 0.18, 1.18, z - 0.2], [x - 0.18, 0.78, z - 0.24], [x + 0.18, 0.78, z - 0.24], [x + 0.18, 1.18, z - 0.2], [x + 0.18, 1.3, z + 0.1]], 0.1, 3), 0.03, { seg: 7 }); }
    b.cbox('metal', [1.2, 1.2, 2.1], [0, 0.7, 0]);
  });
}
const loopKnots = (cx: number, cy: number, r: number, z0: number, z1: number, dir: number, n = 12): Knot[] => Array.from({ length: n + 1 }, (_, i): Knot => { const a = (i / n) * Math.PI * 2, e = r * (1 - 0.12 * (1 - Math.cos(a))); return { p: [cx + dir * e * Math.sin(a), cy - r * Math.cos(a), z0 + ((z1 - z0) * i) / n], up: [-dir * Math.sin(a), Math.cos(a), 0] }; });

function coasterTrack(b: Build, p: PrefabParams): void {
  const k = str(p, 'kind', 'loop'), h = num(p, 'height', 12), L = num(p, 'length', 36), c = str(p, 'color', '#2f6d9c'); let K: Knot[];
  if (k === 'loop') { const r = h / 2 - 0.6; K = [{ p: [-1.1, 1.4, L / 2] }, { p: [-1.1, 1.4, L / 4] }, ...loopKnots(0, 1.4 + r, r, -1.1, 1.1, 1).map((q): Knot => ({ p: [q.p[2], q.p[1], -q.p[0]], up: [0, q.up![1], -q.up![0]] })), { p: [1.1, 1.4, -L / 4] }, { p: [1.1, 1.4, -L / 2] }]; b.opening([0, 1.4 + r, 0], [r * 1.3, r * 1.3], [0, 90, 0]); }
  else if (k === 'hill') { K = []; for (let i = 0; i <= 12; i++) { const t = i / 12; K.push({ p: [0, 1.4 + (h - 1.4) * (0.5 - 0.5 * Math.cos(t * Math.PI * 2)), L / 2 - t * L] }); } b.opening([0, h * 0.4, 0], [6, h * 0.5], [0, 90, 0]); }
  else if (k === 'helix') { const r = Math.max(6, L / 4), n = 20; K = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 3.6; K.push({ p: [Math.cos(a) * r, 1.6 + (h - 1.6) * (1 - i / n), Math.sin(a) * r], up: [-Math.cos(a) * 0.95, 1, -Math.sin(a) * 0.95] }); } b.opening([0, h * 0.5, r], [r, h * 0.35]); }
  else K = [{ p: [0, h, L / 2] }, { p: [0, h, L / 6] }, { p: [0, h, -L / 6] }, { p: [0, h, -L / 2] }];
  track(b, K, false, c);
}
function coaster(b: Build, p: PrefabParams): void {
  const lift = num(p, 'height', 20), c = str(p, 'color', '#b8402c'), right = (a: number): P3 => [0, Math.cos(a * D), Math.sin(a * D)];
  const K: Knot[] = [
    { p: [-13, 2.6, 15] }, { p: [-3, 2.6, 15] }, { p: [5, 4.4, 15] }, { p: [14, 11, 15] }, { p: [22, lift - 2.4, 15] }, { p: [28, lift, 14.4], up: right(-18) }, { p: [32.6, lift, 9.6], up: [-0.5, 0.86, 0] }, { p: [29, lift - 0.6, 4.6], up: right(16) }, { p: [23, lift - 4, 3.4] }, { p: [15, 6.4, 3.2] }, { p: [9, 2.6, 3] },
    ...loopKnots(2, 9, 6.6, 2.8, -0.2, -1), { p: [-6, 3.6, -0.6] }, { p: [-12, 8.6, -1] }, { p: [-17, 9.8, -1.2] }, { p: [-22, 7, -0.8], up: right(18) }, { p: [-28, 3.9, 2.4], up: [0.62, 0.78, 0.3] }, { p: [-30, 3.2, 8], up: [0.75, 0.66, 0] }, { p: [-26, 2.8, 13.4], up: [0.4, 0.8, -0.45] }, { p: [-19.5, 2.6, 15] },
  ];
  track(b, K, true, c, { train: flag(p, 'train', true) });
  // station
  const deck = b.tuv('wood_floor_deck'), steel = b.pal('#e6e4dc', 0.45, 0.2), red = b.pal('#b8322a', 0.5), wh = b.pal('#e9e6dc', 0.5);
  for (const z of [12.6, 17.4]) { b.box(deck, [13, 0.14, 3], [-8, 2.5, z], { bevel: 0.01, c: 'wood' }); for (let i = 0; i < 5; i++) b.box(steel, [0.14, 2.5, 0.14], [-14 + i * 3, 1.25, z], { c: 'metal' }); }
  for (const x of [-14.2, -8, -1.8]) for (const z of [11.3, 18.7]) b.box(steel, [0.16, 6.3, 0.16], [x, 3.15, z], { bevel: 0.02, c: 'metal' });
  for (let i = 0; i < 14; i++) for (const s of [-1, 1]) b.at([-14.5 + (i + 0.5) * (13 / 14), 6.9, 15 + s * 1.95], () => b.box(i % 2 ? red : wh, [13 / 14, 0.05, 4.1], [0, 0, 0]), [s * 17, 0, 0]); for (const s of [-1, 1]) b.cbox('metal', [13, 0.06, 4.1], [-8, 6.9, 15 + s * 1.95], [s * 17, 0, 0]);
  railing(b, steel, [[-14.4, 2.57, 18.8], [-1.6, 2.57, 18.8]], 1, { style: 'rails' }); railing(b, steel, [[-14.4, 2.57, 11.2], [-1.6, 2.57, 11.2]], 1, { style: 'rails' });
  b.opening([2, 9, 1.3], [8, 8]);
}

export const rides: PrefabDef[] = [
  def('ferris_wheel', ['Ferris wheel', 'Dönme dolap'], 'structure', [pNum('radius', ['Radius', 'Yarıçap'], 14, 7, 32, 0.5), pNum('cabins', ['Cabins', 'Kabin'], 16, 8, 32), pNum('speed', ['Turns per minute', 'Dakikada tur'], 1.2, 0, 6, 0.1), pColor('color', ['Colour', 'Renk'], '#1f5f86'), pLit()], ferris, ['fair', 'landmark']),
  def('roller_coaster', ['Roller coaster', 'Hız treni'], 'structure', [pNum('height', ['Lift height', 'Tepe yüksekliği'], 20, 16, 30, 0.5), pColor('color', ['Colour', 'Renk'], '#b8402c'), pBool('train', ['Moving train', 'Hareketli tren'], true)], coaster, ['fair', 'landmark']),
  def('coaster_track', ['Coaster segment', 'Hız treni parçası'], 'structure', [pSel('kind', ['Kind', 'Tür'], 'loop', { loop: ['Loop', 'Takla'], hill: ['Hill', 'Tepe'], helix: ['Helix', 'Sarmal'], straight: ['Straight', 'Düz'] }), pNum('height', ['Height', 'Yükseklik'], 12, 4, 30, 0.5), pNum('length', ['Length', 'Uzunluk'], 36, 12, 80, 1), pColor('color', ['Colour', 'Renk'], '#2f6d9c')], coasterTrack, ['fair']),
];
