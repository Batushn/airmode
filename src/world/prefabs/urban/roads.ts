// Roads as one continuous surface: markings are cut into the tessellation instead of floating above it, so nothing flickers from the air.
// Every piece has skirts below ground and can climb, so chains of pieces follow gentle terrain.
import type { ObjectDef, PrefabDef, PrefabParams, Vec3 } from '../../../core/types';
import { flag, num, str, type Build, type P2, type P3, type Surf } from './lib/build';
import { def, pBool, pNum, pSeed, pSel } from './lib/def';

const KERB = 0.13, SKIRT = 0.9;
interface RoadSurfs { road: Surf; paint: Surf; yellow: Surf; kerb: Surf; walk: Surf; gutter: Surf; dirt: Surf }
const surfs = (b: Build, kind: string): RoadSurfs => ({ road: b.tex(kind === 'old' ? 'worn_asphalt' : kind === 'cobble' ? 'cobblestone_floor_04' : 'asphalt_02', { variation: 0.6 }), paint: b.pal('#c4c3bb', 0.72), yellow: b.pal('#c79a2a', 0.72), kerb: b.tex('concrete_wall_001', { tint: '#d8d5cd' }), walk: b.tex('concrete_pavers'), gutter: b.tex('concrete_wall_008', { tint: '#b9b6af' }), dirt: b.tex('dirt_floor') });

/** Path frame: arc of `bend` degrees over the length, rising linearly with a sag in the middle. Starts at the origin along -Z. */
function pathOf(L: number, bend: number, rise: number, sag: number): (s: number, x: number, y: number) => P3 {
  const a = (bend * Math.PI) / 180, R = Math.abs(a) > 1e-3 ? L / a : 0;
  return (s, x, y) => { const t = s / L, h = rise * t + sag * 4 * t * (1 - t) + y; if (!R) return [x, h, -s]; const th = s / R; return [R - (R - x) * Math.cos(th), h, -(R - x) * Math.sin(th)]; };
}
/** Longitudinal strip between two offsets; colour changes along the way (dashes) split the quads. */
function strip(b: Build, at: (s: number, x: number, y: number) => P3, ss: number[], x0: number, x1: number, y0: number, y1: number, pick: (s: number) => Surf, tone = 1): void {
  for (let i = 0; i + 1 < ss.length; i++) b.quad(pick((ss[i] + ss[i + 1]) / 2), at(ss[i], x0, y0), at(ss[i], x1, y1), at(ss[i + 1], x1, y1), at(ss[i + 1], x0, y0), { tone });
}
const sorted = (a: number[], L: number): number[] => [...new Set(a.map((v) => Math.round(v * 1000) / 1000))].filter((v) => v >= 0 && v <= L).sort((p, q) => p - q);

function road(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 20), lanes = num(p, 'lanes', 2), lw = 3.25, W = lanes * lw + 0.7, bend = num(p, 'bend', 0), rise = num(p, 'rise', 0), sag = num(p, 'sag', 0), S = surfs(b, str(p, 'surface', 'asphalt')), wl = flag(p, 'sidewalk_left', true), wr = flag(p, 'sidewalk_right', true), ww = num(p, 'sidewalk_width', 2.2), marks = str(p, 'marking', 'dashed'), cross = str(p, 'crossing', 'none');
  const at = pathOf(L, bend, rise, sag), n = Math.max(1, Math.ceil(Math.max(L / 3, Math.abs(bend) / 6))), cam = (x: number): number => 0.018 * (W / 2 - Math.abs(x)), r = b.rng;
  const dash = marks === 'dashed' || marks === 'double', per = 9, on = 3, ss: number[] = Array.from({ length: n + 1 }, (_, i) => (L * i) / n); if (dash) for (let s = 0; s < L; s += per) ss.push(s + 3, s + 3 + on);
  const zebra: P2[] = cross === 'start' ? [[0.8, 4.2]] : cross === 'middle' ? [[L / 2 - 1.7, L / 2 + 1.7]] : []; for (const z of zebra) ss.push(z[0] - 1.1, z[0] - 0.7, ...z, z[1] + 0.7, z[1] + 1.1);
  const S0 = sorted(ss, L), inZ = (s: number): boolean => zebra.some((z) => s > z[0] && s < z[1]), stop = (s: number): boolean => zebra.some((z) => (s > z[0] - 1.1 && s < z[0] - 0.7) || (s > z[1] + 0.7 && s < z[1] + 1.1)), near = (s: number): boolean => zebra.some((z) => s > z[0] - 1.1 && s < z[1] + 1.1);
  b.wear = (x, y, z) => [0.18 * (0.5 + 0.5 * Math.sin(x * 0.7 + z * 0.31 + y)), 0]; b.grime = () => 0.86 + 0.14 * r();
  const build = (fine: boolean): void => {
    // cross-section: gutter, edge line, lanes with centre marks
    const ew = 0.12, e0 = W / 2 - 0.32, cuts = new Set<number>([-W / 2, -e0, -e0 + ew, e0 - ew, e0, W / 2]), lines: { x0: number; x1: number; s: Surf; dash: boolean }[] = [];
    if (marks !== 'none') { lines.push({ x0: -e0, x1: -e0 + ew, s: S.paint, dash: false }, { x0: e0 - ew, x1: e0, s: S.paint, dash: false }); for (let i = 1; i < lanes; i++) { const x = -W / 2 + 0.35 + i * lw, mid = i * 2 === lanes; if (mid && marks !== 'dashed') { lines.push({ x0: x - 0.19, x1: x - 0.07, s: S.paint, dash: false }, { x0: x + 0.07, x1: x + 0.19, s: S.paint, dash: false }); } else lines.push({ x0: x - 0.07, x1: x + 0.07, s: S.paint, dash: true }); } }
    for (const l of lines) { cuts.add(l.x0); cuts.add(l.x1); } if (zebra.length) for (let x = -W / 2 + 0.5; x < W / 2 - 0.3; x += 0.5) cuts.add(x); cuts.add(0);
    const xs = [...cuts].sort((a, c) => a - c).filter((v, i, a) => i === 0 || v - a[i - 1] > 0.005);
    for (let i = 0; i + 1 < xs.length; i++) { const m = (xs[i] + xs[i + 1]) / 2, l = lines.find((q) => m > q.x0 && m < q.x1), z = Math.floor((m + W / 2) / 0.5) % 2 === 1 && Math.abs(m) < W / 2 - 0.45; strip(b, at, S0, xs[i], xs[i + 1], cam(xs[i]), cam(xs[i + 1]), (s) => (inZ(s) ? (z ? S.paint : S.road) : stop(s) ? (Math.abs(m) < e0 ? S.paint : S.road) : l && !near(s) && (!l.dash || (s % per > 3 && s % per < 3 + on)) ? l.s : S.road)); }
    const kl = fine ? S0 : Array.from({ length: n + 1 }, (_, i) => (L * i) / n);
    for (const [sg, walk] of [[-1, wl], [1, wr]] as [number, boolean][]) {
      const k = (x0: number, x1: number, y0: number, y1: number, s: Surf, t = 1): void => { if (sg > 0) strip(b, at, kl, x0, x1, y0, y1, () => s, t); else strip(b, at, kl, -x1, -x0, y1, y0, () => s, t); }, w = W / 2, low = (s: number): boolean => inZ(s); void low;
      if (walk) { k(w, w + 0.015, 0, KERB - 0.02, S.kerb, 0.85); k(w + 0.015, w + 0.035, KERB - 0.02, KERB, S.kerb); k(w + 0.035, w + 0.16, KERB, KERB, S.kerb); k(w + 0.16, w + ww, KERB, KERB + 0.02, S.walk); k(w + ww, w + ww + 0.08, KERB + 0.02, KERB + 0.02, S.kerb); k(w + ww + 0.08, w + ww + 0.1, KERB + 0.02, -SKIRT, S.kerb, 0.8); }
      else { k(w, w + 0.7, 0, -0.06, S.dirt); k(w + 0.7, w + 1.0, -0.06, -SKIRT, S.dirt); }
    }
    for (const [s, f] of [[0, 1], [L, -1]] as [number, number][]) { const w = W / 2, q: [P3, P3, P3, P3] = [at(s, -w, -SKIRT), at(s, w, -SKIRT), at(s, w, 0), at(s, -w, 0)]; if (f > 0) b.quad(S.dirt, ...q); else b.quad(S.dirt, q[1], q[0], q[3], q[2]); }
  };
  build(true);
  // covers, drains and repairs only near the camera
  b.lod(0, 60, () => { const iron = b.pal('#4a4744', 0.6, 0.6); for (let i = 0; i < L / 18; i++) { const s = r() * L, x = (r() - 0.5) * lw * 0.7 + lw / 2, q = at(s, x, cam(x) + 0.004); b.cyl(iron, 0.33, 0.012, q, { seg: 24 }); b.tube(iron, Array.from({ length: 20 }, (_, k): P3 => [q[0] + Math.cos(k * 0.314) * 0.27, q[1] + 0.006, q[2] + Math.sin(k * 0.314) * 0.27]), 0.008, { closed: true, seg: 4 }); } for (let s = 6; s < L; s += 14) { const x = W / 2 - 0.17, q = at(s, x, 0.004); b.box(iron, [0.3, 0.012, 0.44], q); for (let k = 0; k < 6; k++) b.box(b.pal('#0b0b0b', 0.9), [0.24, 0.004, 0.03], [q[0], q[1] + 0.008, q[2] - 0.17 + k * 0.068]); } });
  b.wear = b.grime = undefined;
  const cn = Math.max(1, Math.ceil(Math.max(L / 6, Math.abs(bend) / 8))), cs = Array.from({ length: cn + 1 }, (_, i) => (L * i) / cn);
  b.cmesh('asphalt', (m) => { const f = m.pal('#fff'); strip(m, at, cs, -W / 2, 0, 0, cam(0), () => f); strip(m, at, cs, 0, W / 2, cam(0), 0, () => f); });
  for (const [sg, walk] of [[-1, wl], [1, wr]] as [number, boolean][]) if (walk) b.cmesh('concrete', (m) => { const f = m.pal('#fff'), w = W / 2; if (sg > 0) { strip(m, at, cs, w, w + 0.02, 0, KERB, () => f); strip(m, at, cs, w + 0.02, w + ww + 0.1, KERB, KERB, () => f); } else { strip(m, at, cs, -w - 0.02, -w, KERB, 0, () => f); strip(m, at, cs, -w - ww - 0.1, -w - 0.02, KERB, KERB, () => f); } });
}

function junction(b: Build, p: PrefabParams): void {
  const lanes = num(p, 'lanes', 2), W = lanes * 3.25 + 0.7, arm = 10, R = 5, S = surfs(b, str(p, 'surface', 'asphalt')), ww = num(p, 'sidewalk_width', 2.2), tee = str(p, 'kind', 'cross') === 't', sx = num(p, 'slope_x', 0) / 100, sz = num(p, 'slope_z', 0) / 100, h = W / 2, ext = h + arm, zebra = flag(p, 'crossings', true), r = b.rng;
  const y = (x: number, z: number, k = 0): number => x * sx + z * sz + k; b.wear = (x, _y, z) => [0.2 * (0.5 + 0.5 * Math.sin(x * 0.7 + z * 0.41)), 0]; b.grime = () => 0.86 + 0.14 * r();
  const q = (s: Surf, x0: number, z0: number, x1: number, z1: number, m: Build = b): void => m.quad(s, [x0, y(x0, z1), z1], [x1, y(x1, z1), z1], [x1, y(x1, z0), z0], [x0, y(x0, z0), z0]);
  q(S.road, -h, -h, h, h);
  const arms = [0, 90, 180, 270].filter((a) => !(tee && a === 270));
  const rot = (a: number) => (x: number, z: number): P2 => { const c = Math.round(Math.cos((a * Math.PI) / 180)), s = Math.round(Math.sin((a * Math.PI) / 180)); return [x * c + z * s, -x * s + z * c]; };
  const quadR = (m: Build, s: Surf, a: number, pts: [number, number, number][]): void => { const f = rot(a), g = pts.map(([x, z, k]): P3 => { const [X, Z] = f(x, z); return [X, y(X, Z, k), Z]; }); m.quad(s, g[0], g[1], g[2], g[3]); };
  for (const a of arms) { // arm towards +z in its own frame
    const xs = [-h, ...Array.from({ length: Math.floor((W - 1) / 0.5) + 1 }, (_, i) => -h + 0.5 + i * 0.5), h].filter((v, i, l) => i === 0 || v > l[i - 1] + 0.01), z0 = h, zc0 = h + R + 0.3, zc1 = zc0 + 3, zs0 = zc1 + 0.6, zs1 = zs0 + 0.45;
    for (const [za, zb, k] of [[z0, zc0, 0], [zc0, zc1, zebra ? 1 : 0], [zc1, zs0, 0], [zs0, zs1, 2], [zs1, ext, 3]]) for (let i = 0; i + 1 < xs.length; i++) { const m = (xs[i] + xs[i + 1]) / 2, st = k === 1 ? i % 2 === 1 && Math.abs(m) < h - 0.4 : k === 2 ? m > 0 && Math.abs(m) < h - 0.35 : k === 3 && Math.abs(m) < 0.26 && i === Math.floor(xs.length / 2) - 1; quadR(b, st && k !== 3 ? S.paint : S.road, a, [[xs[i], zb, 0], [xs[i + 1], zb, 0], [xs[i + 1], za, 0], [xs[i], za, 0]]); }
    if (Math.floor(ext - zs1) > 0) for (const x of [-0.13, 0.13]) quadR(b, S.paint, a, [[x - 0.06, ext, 0.004], [x + 0.06, ext, 0.004], [x + 0.06, zs1, 0.004], [x - 0.06, zs1, 0.004]]);
  }
  const corner = (m: Build, a: number, fine: boolean): void => { // rounded corner between +z and +x
    const n = fine ? 10 : 5, c = h + R, arc = (rr: number): P2[] => Array.from({ length: n + 1 }, (_, i): P2 => { const t = (i / n) * Math.PI * 0.5; return [c - rr * Math.sin(t), c - rr * Math.cos(t)]; }); const A = arc(R), K = arc(R - 0.16), O = h + ww, f = m === b ? S : { ...S, road: m.pal('#fff'), kerb: m.pal('#fff'), walk: m.pal('#fff') };
    for (let i = 0; i < n; i++) { quadR(m, f.road, a, [[h, h, 0], [A[i][0], A[i][1], 0], [A[i + 1][0], A[i + 1][1], 0], [h, h, 0]]); if (!fine) continue; quadR(m, f.kerb, a, [[A[i + 1][0], A[i + 1][1], 0], [A[i][0], A[i][1], 0], [A[i][0], A[i][1], KERB], [A[i + 1][0], A[i + 1][1], KERB]].reverse() as [number, number, number][]); }
    // pavement: ring between the kerb arc and the outer L shape
    const pts = [...K]; for (let i = 0; i < n; i++) { quadR(m, f.kerb, a, [[A[i][0], A[i][1], KERB], [K[i][0], K[i][1], KERB], [K[i + 1][0], K[i + 1][1], KERB], [A[i + 1][0], A[i + 1][1], KERB]]); const out = (q: P2): P2 => [Math.max(q[0], Math.min(ext, q[0] + 0)), q[1]]; void out; quadR(m, f.walk, a, [[pts[i][0], pts[i][1], KERB], [c, c, KERB], [c, c, KERB], [pts[i + 1][0], pts[i + 1][1], KERB]]); }
    for (const flip of [false, true]) { const t = (x: number, z: number): [number, number] => (flip ? [z, x] : [x, z]), Q = (s: Surf, l: [number, number, number][]): void => { const g = l.map(([x, z, k]): [number, number, number] => [...t(x, z), k]); quadR(m, s, a, flip ? [g[1], g[0], g[3], g[2]] : g); };
      Q(f.kerb, [[h, ext, 0], [h, c, 0], [h, c, KERB], [h, ext, KERB]]); Q(f.kerb, [[h, ext, KERB], [h + 0.16, ext, KERB], [h + 0.16, c, KERB], [h, c, KERB]]); Q(f.walk, [[h + 0.16, ext, KERB], [O, ext, KERB], [O, c, KERB], [h + 0.16, c, KERB]]); Q(f.kerb, [[O, ext, KERB], [O, ext, -SKIRT], [O, c, -SKIRT], [O, c, KERB]].reverse() as [number, number, number][]); }
    if (O < c) { quadR(m, f.walk, a, [[O, c, KERB], [c, c, KERB], [c, c, KERB], [c, O, KERB]]); quadR(m, f.kerb, a, [[O, c, KERB], [O, c, -SKIRT], [c, O, -SKIRT], [c, O, KERB]]); }
  };
  const corners = tee ? [0, 180, 270, 90].filter((a) => a === 0 || a === 90) : [0, 90, 180, 270]; for (const a of corners) corner(b, a, true);
  if (tee) { for (const [x0, z] of [[-ext, 0]]) { void x0; void z; } const wall = (m: Build, f: RoadSurfs | { kerb: Surf; walk: Surf }): void => { quadR(m, f.kerb, 270, [[ext, h, 0], [-ext, h, 0], [-ext, h, KERB], [ext, h, KERB]]); quadR(m, f.kerb, 270, [[-ext, h + 0.16, KERB], [ext, h + 0.16, KERB], [ext, h, KERB], [-ext, h, KERB]]); quadR(m, f.walk, 270, [[-ext, h + ww, KERB], [ext, h + ww, KERB], [ext, h + 0.16, KERB], [-ext, h + 0.16, KERB]]); quadR(m, f.kerb, 270, [[-ext, h + ww, -SKIRT], [ext, h + ww, -SKIRT], [ext, h + ww, KERB], [-ext, h + ww, KERB]]); }; wall(b, S); b.cmesh('concrete', (m) => wall(m, { kerb: m.pal('#fff'), walk: m.pal('#fff') })); }
  b.wear = b.grime = undefined; b.cmesh('asphalt', (m) => { const f = m.pal('#fff'); q(f, -h, -h, h, h, m); for (const a of arms) quadR(m, f, a, [[-h, ext, 0], [h, ext, 0], [h, h, 0], [-h, h, 0]]); }); b.cmesh('concrete', (m) => { for (const a of corners) corner(m, a, true); });
}

function parking(b: Build, p: PrefabParams): void {
  const n = num(p, 'bays', 8), rows = num(p, 'rows', 2), bw = 2.6, bl = 5, aisle = 6.2, W = n * bw + 1, S = surfs(b, 'old'), D = rows > 1 ? bl * 2 + aisle : bl + aisle; const r = b.rng; b.wear = (x, _y, z) => [0.25 * (0.5 + 0.5 * Math.sin(x * 0.9 + z * 0.5)), 0];
  const lw = 0.1, xs: number[] = [-W / 2]; for (let i = 0; i <= n; i++) xs.push(-W / 2 + 0.5 + i * bw - lw / 2, -W / 2 + 0.5 + i * bw + lw / 2); xs.push(W / 2);
  const z = [-D / 2, -D / 2 + bl, ...(rows > 1 ? [D / 2 - bl, D / 2] : [D / 2])]; b.grime = () => 0.85 + r() * 0.15;
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < z.length; j++) b.quad(i % 2 && (j !== 1) ? S.paint : S.road, [xs[i], 0, z[j + 1]], [xs[i + 1], 0, z[j + 1]], [xs[i + 1], 0, z[j]], [xs[i], 0, z[j]]);
  for (let i = 0; i < n; i++) for (const s of rows > 1 ? [-1, 1] : [-1]) b.box(S.kerb, [1.7, 0.1, 0.14], [-W / 2 + 0.5 + (i + 0.5) * bw, 0.05, s * (D / 2 - 0.55)], { bevel: 0.02, c: 'concrete' });
  for (const [w, x, zz, rot] of [[W, 0, D / 2, 0], [W, 0, -D / 2, 180], [D, W / 2, 0, 90], [D, -W / 2, 0, -90]]) b.at([x, 0, zz], () => b.quad(S.dirt, [-w / 2, -SKIRT, 0], [w / 2, -SKIRT, 0], [w / 2, 0, 0], [-w / 2, 0, 0]), [0, rot, 0]); b.wear = b.grime = undefined; b.cbox('asphalt', [W, 0.4, D], [0, -0.2, 0]);
}
const GROUNDS: Record<string, { t: string; m: 'concrete' | 'asphalt' | 'dirt' | 'wood'; n: [string, string] }> = { pavers: { t: 'concrete_pavers', m: 'concrete', n: ['Pavers', 'Kaldırım taşı'] }, brick: { t: 'brick_pavement_02', m: 'concrete', n: ['Brick', 'Tuğla döşeme'] }, cobble: { t: 'cobblestone_floor_04', m: 'concrete', n: ['Cobblestone', 'Arnavut kaldırımı'] }, asphalt: { t: 'asphalt_02', m: 'asphalt', n: ['Asphalt', 'Asfalt'] }, concrete: { t: 'concrete_floor_worn_001', m: 'concrete', n: ['Concrete', 'Beton'] }, gravel: { t: 'gravel_floor', m: 'dirt', n: ['Gravel', 'Çakıl'] }, deck: { t: 'wood_floor_deck', m: 'wood', n: ['Wood deck', 'Ahşap'] } };
function paving(b: Build, p: PrefabParams): void {
  const w = num(p, 'width', 10), d = num(p, 'depth', 10), h = num(p, 'height', 0.12), g = GROUNDS[str(p, 'surface', 'pavers')] ?? GROUNDS.pavers, s = b.tex(g.t, { variation: 0.5 }), e = b.tex('concrete_wall_001'); b.wear = (x, _y, z) => [0.2 * (0.5 + 0.5 * Math.sin(x * 0.8 + z * 0.6)), 0];
  b.grid(s, Math.max(1, Math.round(w / 6)), Math.max(1, Math.round(d / 6)), (u, v) => [(u - 0.5) * w, h, (0.5 - v) * d]); if (flag(p, 'kerb', true)) for (const [l, x, z, r] of [[w, 0, d / 2, 0], [w, 0, -d / 2, 180], [d, w / 2, 0, 90], [d, -w / 2, 0, -90]]) b.at([x, 0, z], () => b.box(e, [l + 0.14, SKIRT + h, 0.14], [0, (h - SKIRT) / 2 + 0.012, 0], { bevel: 0.015 }), [0, r, 0]); b.wear = undefined; b.cbox(g.m, [w, 0.6, d], [0, h - 0.3, 0]);
}

export const roads: PrefabDef[] = [
  def('road', ['Road', 'Yol'], 'urban', [pNum('length', ['Length', 'Uzunluk'], 20, 0.5, 60, 0.5), pNum('lanes', ['Lanes', 'Şerit'], 2, 1, 4), pNum('bend', ['Bend', 'Viraj'], 0, -120, 120, 1), pNum('rise', ['Rise', 'Yükselme'], 0, -8, 8, 0.05), pNum('sag', ['Crown or dip', 'Tümsek / çukur'], 0, -2, 2, 0.05), pSel('surface', ['Surface', 'Yüzey'], 'asphalt', { asphalt: ['Asphalt', 'Asfalt'], old: ['Worn asphalt', 'Eski asfalt'], cobble: ['Cobblestone', 'Arnavut kaldırımı'] }), pSel('marking', ['Markings', 'Çizgiler'], 'dashed', { dashed: ['Dashed centre', 'Kesikli orta'], double: ['Double centre', 'Çift orta'], none: ['None', 'Yok'] }), pSel('crossing', ['Crossing', 'Yaya geçidi'], 'none', { none: ['None', 'Yok'], start: ['At the start', 'Başta'], middle: ['In the middle', 'Ortada'] }), pBool('sidewalk_left', ['Left pavement', 'Sol kaldırım'], true), pBool('sidewalk_right', ['Right pavement', 'Sağ kaldırım'], true), pNum('sidewalk_width', ['Pavement width', 'Kaldırım genişliği'], 2.2, 1, 6, 0.1), pSeed()], road, ['city', 'road']),
  def('road-junction', ['Road junction', 'Kavşak'], 'urban', [pSel('kind', ['Kind', 'Tür'], 'cross', { cross: ['Crossroads', 'Dört yol'], t: ['T-junction', 'T kavşak'] }), pNum('lanes', ['Lanes', 'Şerit'], 2, 1, 4), pNum('slope_x', ['Slope along X %', 'X eğimi %'], 0, -10, 10, 0.5), pNum('slope_z', ['Slope along Z %', 'Z eğimi %'], 0, -10, 10, 0.5), pSel('surface', ['Surface', 'Yüzey'], 'asphalt', { asphalt: ['Asphalt', 'Asfalt'], old: ['Worn asphalt', 'Eski asfalt'], cobble: ['Cobblestone', 'Arnavut kaldırımı'] }), pBool('crossings', ['Zebra crossings', 'Yaya geçitleri'], true), pNum('sidewalk_width', ['Pavement width', 'Kaldırım genişliği'], 2.2, 1, 5, 0.1), pSeed()], junction, ['city', 'road']),
  def('parking-lot', ['Parking lot', 'Otopark'], 'urban', [pNum('bays', ['Bays', 'Park yeri'], 8, 2, 24), pNum('rows', ['Rows', 'Sıra'], 2, 1, 2), pSeed()], parking, ['city', 'road']),
  def('paving', ['Paved area', 'Döşeme alan'], 'urban', [pNum('width', ['Width', 'Genişlik'], 10, 1, 80, 0.5), pNum('depth', ['Depth', 'Derinlik'], 10, 1, 80, 0.5), pNum('height', ['Height', 'Yükseklik'], 0.12, 0, 1.5, 0.02), pSel('surface', ['Surface', 'Yüzey'], 'pavers', Object.fromEntries(Object.entries(GROUNDS).map(([k, v]) => [k, v.n]))), pBool('kerb', ['Kerb', 'Bordür'], true)], paving, ['city', 'road']),
];

/**
 * Chain of `road` objects through a poly line, for map files. Heights are relative to each point (`y` optional): the pieces climb between
 * the points and meet edge to edge; corners become arcs with the given radius.
 */
export function roadChain(id: string, points: { x: number; z: number; y?: number }[], params: PrefabParams = {}, radius = 14): ObjectDef[] {
  const out: ObjectDef[] = [], piece = (x: number, z: number, y: number, yaw: number, length: number, bend: number, rise: number): void => { if (length > 0.05) out.push({ id: `${id}-${out.length}`, prefab: 'road', pos: [x, y, z] as Vec3, rot: [0, yaw, 0], params: { ...params, length, bend, rise } }); };
  const P = points.map((p) => ({ ...p, y: p.y ?? 0 })); let cur = { ...P[0] };
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], c = P[i], d = P[i + 1], l0 = Math.hypot(c.x - a.x, c.z - a.z), ux = (c.x - a.x) / l0, uz = (c.z - a.z) / l0, yaw = (Math.atan2(-ux, -uz) * 180) / Math.PI; let cut = 0, bend = 0, vx = ux, vz = uz;
    if (d) { const l1 = Math.hypot(d.x - c.x, d.z - c.z); vx = (d.x - c.x) / l1; vz = (d.z - c.z) / l1; bend = (Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz) * 180) / Math.PI; cut = Math.min(radius * Math.tan((Math.abs(bend) * Math.PI) / 360), l0 * 0.48, l1 * 0.48); }
    const full = l0, ya = (t: number): number => a.y + (c.y - a.y) * t, ex = c.x - ux * cut, ez = c.z - uz * cut, len = Math.hypot(ex - cur.x, ez - cur.z), y1 = ya(1 - cut / full), m = Math.max(1, Math.ceil(len / 50));
    for (let k = 0; k < m; k++) piece(cur.x + ((ex - cur.x) * k) / m, cur.z + ((ez - cur.z) * k) / m, cur.y + ((y1 - cur.y) * k) / m, yaw, len / m, 0, (y1 - cur.y) / m);
    cur = { x: ex, z: ez, y: y1 };
    if (d && Math.abs(bend) > 0.5) { const R = cut / Math.tan((Math.abs(bend) * Math.PI) / 360), l1 = Math.hypot(d.x - c.x, d.z - c.z), y2 = c.y + ((d.y - c.y) * cut) / l1; piece(cur.x, cur.z, cur.y, yaw, R * ((Math.abs(bend) * Math.PI) / 180), bend, y2 - cur.y); cur = { x: c.x + vx * cut, z: c.z + vz * cut, y: y2 }; }
  }
  return out;
}
