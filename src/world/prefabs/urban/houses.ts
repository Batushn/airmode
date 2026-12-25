// Small buildings: town houses, corner shop, harbour houses, farm, barn, cabins, greenhouse, old tower, lighthouse.
import * as THREE from 'three';
import type { PrefabDef, PrefabParams } from '../../../core/types';
import { downpipe, facadeWear, flatRoof, shopFront } from './buildings';
import { arcPts, flag, num, pick, rounded, str, type Build, type P2, type P3, type Surf } from './lib/build';
import { def, pBool, pColor, pLit, pNum, pSeed, pSel } from './lib/def';
import { antenna, circle, dish, railing, wall, windowUnit, type Hole, type WinStyle } from './lib/facade';
import { Windows } from './lib/glass';
import { nature } from './lib/nature';

type Lod = 0 | 1;
/** Solid stretches of a wall row between openings. */
function spans(w: number, holes: Hole[], y0: number, y1: number): P2[] {
  let s: P2[] = [[-w / 2, w / 2]];
  for (const q of holes) if (q.y < y1 - 0.01 && q.y + q.h > y0 + 0.01) s = s.flatMap(([a, e]): P2[] => { const l = q.x - q.w / 2, r = q.x + q.w / 2; if (r <= a || l >= e) return [[a, e]]; const o: P2[] = []; if (l > a + 0.01) o.push([a, l]); if (r < e - 0.01) o.push([r, e]); return o; });
  return s;
}
/** Lapped weather boards. `top(x)` limits the height for gables. */
export function clapboard(b: Build, s: Surf, w: number, h: number, holes: Hole[], o: { y0?: number; pitch?: number; lod?: Lod; gable?: (y: number) => number } = {}): void {
  const p = o.pitch ?? 0.15, y0 = o.y0 ?? 0, n = Math.ceil((h - 1e-3) / p);
  for (let i = 0; i < n; i++) {
    const a = y0 + i * p, e = Math.min(y0 + h, a + p), hw = o.gable ? o.gable(a + p * 0.3) : w / 2; if (hw <= 0.02) break;
    for (const [l, r] of spans(hw * 2, holes, a, e)) { const t = 0.9 + b.rng() * 0.14; b.quad(s, [l, a, 0.026], [r, a, 0.026], [r, e, 0.004], [l, e, 0.004], { tone: t }); if (!o.lod) b.quad(s, [l, a, 0], [r, a, 0], [r, a, 0.026], [l, a, 0.026], { tone: 0.55 }); }
  }
}
/** Vertical boards with cover strips. */
export function boardWall(b: Build, s: Surf, w: number, h: number, holes: Hole[], o: { y0?: number; bw?: number; lod?: Lod; topAt?: (x: number) => number; strips?: boolean; back?: boolean } = {}): void {
  const bw = o.bw ?? 0.2, n = Math.max(1, Math.round(w / bw)), y0 = o.y0 ?? 0;
  for (let i = 0; i < n; i++) {
    const l = -w / 2 + (w * i) / n, r = l + w / n, m = (l + r) / 2, tp = (x: number): number => (o.topAt ? o.topAt(x) : y0 + h);
    let ys: P2[] = [[y0, 1e3]];
    for (const q of holes) if (m > q.x - q.w / 2 && m < q.x + q.w / 2) ys = ys.flatMap(([a, e]): P2[] => { const out: P2[] = []; if (q.y > a + 0.01) out.push([a, Math.min(e, q.y)]); if (q.y + q.h < e - 0.01) out.push([Math.max(a, q.y + q.h), e]); return out; });
    const t = 0.82 + b.rng() * 0.3, z = b.rng() * 0.006;
    for (const [a, e] of ys) { const tl = Math.min(e, tp(l)), tr = Math.min(e, tp(r)); if (tl <= a && tr <= a) continue; b.quad(s, [l, a, z], [r, a, z], [r, Math.max(a, tr), z], [l, Math.max(a, tl), z], { tone: t, uv: s.uv === 'm' ? (s.grainV ? [0, a, r - l, a, r - l, tr, 0, tl] : [a, 0, a, r - l, tr, r - l, tl, 0]) : undefined }); if (o.back) b.quad(s, [r, a, z - 0.025], [l, a, z - 0.025], [l, Math.max(a, tl), z - 0.025], [r, Math.max(a, tr), z - 0.025], { tone: t * 0.9, uv: s.uv === 'm' ? (s.grainV ? [r - l, a, 0, a, 0, tl, r - l, tr] : [a, r - l, a, 0, tl, 0, tr, r - l]) : undefined });
      if (o.strips && !o.lod) b.box(s, [0.045, Math.min(tl, e) - a, 0.02], [l, (a + Math.min(tl, e)) / 2, 0.012], { skip: 'zyY', tone: t * 0.96 }); }
  }
}

interface HouseSpec {
  /** Along the ridge (x), across (z), eave height, ridge height. */
  L: number; D: number; H: number; R: number;
  roof: Surf; overhang?: number; gableOverhang?: number; thick?: number; trim: Surf; roofEdge?: Surf;
  face: (lod: Lod, f: { w: number; side: number; gable: boolean }, holes: Hole[]) => void;
  holes: (side: number) => { q: Hole; st?: WinStyle; door?: Surf; opt?: Parameters<typeof windowUnit>[5] }[];
  win: WinStyle; lit: number; chimney?: Surf; gutter?: Surf; ridge?: Surf; dormers?: number; solid?: 'brick' | 'wood' | 'concrete' | 'rock'; foundation?: Surf; curtains?: number; corner?: Surf;
}
const doorLeaf = (b: Build, q: Hole, s: Surf, trim: Surf, lod: Lod, z = -0.1): void => {
  b.box(s, [q.w - 0.06, q.h - 0.04, 0.05], [q.x, q.y + q.h / 2, z], { skip: 'z' }); if (lod) return;
  b.frame(trim, q.w + 0.2, q.h + 0.1, 0.12, 0.05, [q.x, q.y + q.h / 2 + 0.05, 0.0], { outer: true, bottom: 0 }); const pw = (q.w - 0.4) / 2;
  for (const sx of [-1, 1]) for (const [y, h] of [[0.55, 0.7], [1.45, 0.85]]) b.frame(s, pw, h, 0.05, 0.022, [q.x + sx * (pw / 2 + 0.05), q.y + y, z + 0.025], { outer: true });
  const br = b.pal('#b99a55', 0.3, 0.9); b.sphere(br, 0.03, [q.x + q.w / 2 - 0.13, q.y + 1.0, z + 0.06], { seg: 10 }); b.box(br, [0.24, 0.05, 0.012], [q.x, q.y + 1.02, z + 0.03], { bevel: 0.004 });
};
const HOUSE_FACES = (L: number, D: number): { w: number; at: P3; rot: number; gable: boolean }[] => [{ w: L, at: [0, 0, D / 2], rot: 0, gable: false }, { w: D, at: [L / 2, 0, 0], rot: 90, gable: true }, { w: L, at: [0, 0, -D / 2], rot: 180, gable: false }, { w: D, at: [-L / 2, 0, 0], rot: -90, gable: true }];

export function house(b: Build, h: HouseSpec, switchAt = 60): void {
  const { L, D, H, R } = h, oh = h.overhang ?? 0.45, gh = h.gableOverhang ?? 0.3, th = h.thick ?? 0.14, run = D / 2, rise = R - H, sl = Math.hypot(run, rise), sy = rise / run, r = b.rng;
  const habits = Array.from({ length: 60 }, () => ({ lit: r() < h.lit, curtain: r() < (h.curtains ?? 0.7) ? 0.2 + r() * 0.5 : 0, blind: 0, seed: r() }));
  const build = (lod: Lod): void => {
    const W = new Windows(b); let hi = 0;
    HOUSE_FACES(L, D).forEach((f, side) => b.at(f.at, () => {
      const hs = h.holes(side), holes = hs.map((x) => x.q);
      h.face(lod, { w: f.w, side, gable: f.gable }, holes);
      for (const x of hs) { if (x.door) doorLeaf(b, x.q, x.door, h.trim, lod); else windowUnit(b, W, x.q, x.st ?? h.win, lod, { ...habits[hi++ % habits.length], ...x.opt }); if (!lod && !x.door && !h.win.lintel) b.frame(h.trim, x.q.w + 0.2, x.q.h + 0.2, 0.1, 0.03, [x.q.x, x.q.y + x.q.h / 2, 0], { outer: true }); }
      if (h.corner && !lod) for (const s of [-1, 1]) b.box(h.corner, [0.13, H, 0.05], [s * (f.w / 2 - 0.05), H / 2, 0.02], { skip: 'z' });
      if (h.foundation) b.box(h.foundation, [f.w + 0.1, 0.4, 0.06], [0, 0.1, 0.03], { skip: 'zy' });
    }, [0, f.rot, 0]));
    W.flush();
    // roof slopes: u along the ridge, v up the slope
    for (const s of [1, -1]) {
      const X = L / 2 + gh, ez = run + oh, ey = H - sy * oh, len = Math.hypot(ez, R - ey), n: P3 = [0, run / sl, (s * rise) / sl], up = (p: P3, k: number): P3 => [p[0], p[1] + n[1] * k, p[2] + n[2] * k];
      const a: P3 = [-X * s, ey, s * ez], c: P3 = [X * s, ey, s * ez], d: P3 = [X * s, R, 0], e: P3 = [-X * s, R, 0], uv = [0, 0, 2 * X, 0, 2 * X, len, 0, len];
      b.quad(h.roof, up(a, th), up(c, th), up(d, th), up(e, th), { uv }); b.quad(h.trim, c, a, e, d); // tiles, soffit
      const E = h.roofEdge ?? h.trim; b.quad(E, a, c, up(c, th), up(a, th)); b.quad(E, c, d, up(d, th), up(c, th)); b.quad(E, e, a, up(a, th), up(e, th));
      if (h.gutter && !lod) { const g = h.gutter; b.sweep(g, arcPts(0, 0, 0.065, 180, 360, 6), [[-X, ey + 0.02, s * (ez + 0.05)], [X, ey + 0.02, s * (ez + 0.05)]], { closedProfile: false, smooth: true }); b.sweep(g, arcPts(0, 0, 0.055, 180, 360, 5), [[X, ey + 0.02, s * (ez + 0.05)], [-X, ey + 0.02, s * (ez + 0.05)]], { closedProfile: false, smooth: true }); b.tube(g, rounded([[X - 0.15, ey - 0.04, s * (ez + 0.05)], [X - 0.15, ey - 0.35, s * (ez - 0.1)], [L / 2 - 0.12, ey - 0.7, s * (run + 0.08)], [L / 2 - 0.12, 0.2, s * (run + 0.08)], [L / 2 - 0.12, 0.08, s * (run + 0.25)]], 0.12, 2), 0.04, { seg: 7 }); }
      if (!lod) b.box(h.trim, [2 * X - 0.02, 0.16, 0.025], [0, ey + 0.02, s * (ez + 0.002)]);
    }
    if (h.ridge) { const n = lod ? 1 : Math.round((L + 2 * gh) / 0.38), w = (L + 2 * gh) / n; for (let i = 0; i < n; i++) b.lathe(h.ridge, [[0.12, -w / 2], [0.135, w / 2]], [-L / 2 - gh + (i + 0.5) * w, R + th * 0.72, 0], { rot: [0, 0, -90], arc: [0, 180], seg: lod ? 4 : 8, tone: 0.85 + r() * 0.25 }); }
    if (h.chimney) { const cx = L * 0.28, cz = -D * 0.12, top = R + 0.85; b.box(h.chimney, [0.72, top - H, 0.5], [cx, H + (top - H) / 2, cz], { c: 'brick' }); b.box(b.pal('#a29c90', 0.85), [0.84, 0.09, 0.62], [cx, top + 0.04, cz], { bevel: lod ? 0 : 0.015 }); if (!lod) for (const x of [-0.17, 0.17]) b.lathe(b.pal('#a45f3f', 0.8), [[0.1, 0], [0.085, 0.3], [0.1, 0.32], [0.075, 0.34], [0.07, 0.05]], [cx + x, top + 0.08, cz], { seg: 12 }); }
    for (let i = 0; i < (h.dormers ?? 0); i++) { // dormers on the front slope
      const x = (i - ((h.dormers ?? 1) - 1) / 2) * 3.2, dw = 1.5, z = run * 0.62, y = R - z * sy + 0.1, hh = 1.35, db = hh / sy; b.at([x, y, z], () => {
        const st = { ...h.win, shutters: undefined }, q: Hole = { x: 0, y: 0.12, w: 0.95, h: 1.05 }; const W2 = new Windows(b); wall(b, b.pal('#d9d4c8', 0.8), dw, hh, [q], { depth: lod ? 0 : 0.1 }); windowUnit(b, W2, q, st, lod, habits[40 + i]); W2.flush();
        for (const s of [-1, 1]) { const p: P3[] = [[s * dw / 2, 0, 0], [s * dw / 2, hh, 0], [s * dw / 2, hh, -db]]; b.mesh(b.pal('#8b8a86', 0.6, 0.3), p.flat(), [s, 0, 0, s, 0, 0, s, 0, 0], s > 0 ? [0, 2, 1] : [0, 1, 2]); }
        const g = 0.55, o2 = 0.16, X = dw / 2 + o2; b.quad(b.pal('#d9d4c8', 0.8), [-dw / 2, hh, 0.001], [dw / 2, hh, 0.001], [0, hh + g * (1 - o2 / X), 0.001], [0, hh + g * (1 - o2 / X), 0.001]);
        for (const s of [1, -1]) { const e0: P3 = [s * X, hh - 0.08, o2], r0: P3 = [0, hh + g, o2], r1: P3 = [0, hh + g, -db - g / sy], e1: P3 = [s * X, hh - 0.08, -db]; const l1 = Math.hypot(X, g + 0.08); if (s > 0) b.quad(h.roof, e0, e1, r1, r0, { uv: [0, 0, db + o2, 0, db + o2 + 0.6, l1, 0, l1] }); else b.quad(h.roof, e1, e0, r0, r1, { uv: [0, 0, db + o2, 0, db + o2, l1, -0.6, l1] }); b.sweep(h.trim, [[-0.02, -0.12], [0.02, -0.12], [0.02, 0.01], [-0.02, 0.01]], [e0, r0], {}); }
      });
    }
  };
  b.lod(0, switchAt, () => build(0)); b.ghost(() => b.lod(switchAt, 1e9, () => build(1)));
  const m = h.solid ?? 'brick'; b.cbox(m, [L, H, D], [0, H / 2, 0]);
  b.cmesh(m === 'wood' ? 'wood' : 'concrete', (t) => { const X = L / 2 + gh, ez = run + oh, ey = H - sy * oh, s = t.pal('#fff'); t.quad(s, [-X, ey, ez], [X, ey, ez], [X, R + th, 0], [-X, R + th, 0]); t.quad(s, [X, ey, -ez], [-X, ey, -ez], [-X, R + th, 0], [X, R + th, 0]); t.quad(s, [X, ey, ez], [-X, ey, ez], [-X, ey, -ez], [X, ey, -ez]); for (const q of [X, -X]) t.quad(s, [q, ey, ez], [q, ey, -ez], [q, R + th, 0], [q, R + th, 0]); });
}
const gableTri = (b: Build, s: Surf, w: number, H: number, R: number): void => { b.mesh(s, [-w / 2, H, 0, w / 2, H, 0, 0, R, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2], [-w / 2, H, w / 2, H, 0, R]); };
const rowHoles = (n: number, w: number, y: number, ww: number, hh: number, margin = 0.9): Hole[] => Array.from({ length: n }, (_, i) => ({ x: n === 1 ? 0 : -w / 2 + margin + ww / 2 + ((w - 2 * margin - ww) * i) / (n - 1), y, w: ww, h: hh }));

// ───────────────────────────── The houses

function townhouse(b: Build, p: PrefabParams): void {
  const n = num(p, 'floors', 3), W = num(p, 'width', 7), D = 10, seed = num(p, 'seed', 1), lit = num(p, 'lit', 0), st = str(p, 'style', 'plaster'), top = str(p, 'roof', 'gable'), H = 3.5 + (n - 1) * 3.1, r = b.rng;
  const tint = str(p, 'color', '#d9a877'), brick = st === 'brick', ws = b.tex(brick ? 'brick_wall_10' : 'white_plaster_02', { tint: tint === '#ffffff' ? undefined : brick ? undefined : tint }), base = b.tex('rock_wall_08'), trim = b.pal('#e5dfd0', 0.75), frame = b.pal('#f0ede6', 0.42);
  facadeWear(b, H, 0.9);
  const win: WinStyle = { frame: '#f0ede6', frameSurf: frame, sill: trim, depth: 0.18, panes: [2, 2], shutters: seed % 2 ? b.pal(['#3f5d50', '#6e2f2a', '#39506b'][seed % 3], 0.65) : undefined };
  const front = (side: number): Hole[] => Array.from({ length: n }, (_, f) => f === 0 && side === 0 ? [{ x: -W / 2 + 2.9, y: 0.95, w: 1.15, h: 1.6 }, { x: W / 2 - 1.2, y: 0.95, w: 1.15, h: 1.6 }].slice(W < 6 ? 1 : 0) : rowHoles(Math.max(2, Math.round(W / 2.4)), W, 3.5 + (f - 1) * 3.1 + 0.85 - (f === 0 ? 0.4 : 0), 1.1, 1.65, 0.75)).flat();
  const door = { x: -W / 2 + 1.15, y: 0.36, w: 1.05, h: 2.3 }, doorS = b.pal(['#6b2a22', '#20443f', '#2d3a55', '#4d3b2a'][seed % 4], 0.35);
  house(b, {
    L: W, D, H, R: H + (top === 'gable' ? 3.4 : 2.2), roof: b.tuv('clay_roof_tiles_02', { tint: ['#ffffff', '#c9b8a8', '#a8a4a0'][seed % 3] }), trim, overhang: 0.35, gableOverhang: 0.02, win, lit, chimney: b.tex('red_brick'), gutter: b.pal('#77797a', 0.45, 0.7), ridge: b.pal('#96543a', 0.8), dormers: top === 'gable' ? Math.max(1, Math.round(W / 4)) : 0, solid: brick ? 'brick' : 'concrete',
    holes: (side) => (side % 2 ? [] : [...front(side).map((q) => ({ q })), ...(side === 0 ? [{ q: door, door: doorS }] : [])]),
    face: (lod, f, holes) => {
      if (f.gable) { wall(b, ws, f.w, H, [], { cuts: [0.6] }); gableTri(b, ws, f.w, H, H + (top === 'gable' ? 3.4 : 2.2)); return; }
      wall(b, ws, f.w, H, holes, { depth: lod ? 0 : 0.18, cuts: [0.55, 3.4] });
      b.box(base, [f.w + 0.02, 0.55, 0.05], [0, 0.27, 0.02], { skip: 'z' }); b.box(trim, [f.w, 0.16, 0.1], [0, 3.42, 0.03], { bevel: lod ? 0 : 0.02, skip: 'z' }); b.box(trim, [f.w, 0.26, 0.2], [0, H - 0.13, 0.06], { bevel: lod ? 0 : 0.03, skip: 'z' });
      if (f.side === 0) { b.box(base, [1.5, 0.18, 0.8], [door.x, 0.09, 0.4], { c: 'rock', bevel: 0.015 }); b.box(base, [1.3, 0.18, 0.45], [door.x, 0.27, 0.22], { c: 'rock', bevel: 0.015 }); if (!lod) { b.box(trim, [1.4, 0.12, 0.3], [door.x, 2.86, 0.12], { bevel: 0.02 }); if (r() < 0.6) for (const q of holes.filter((q) => q.y > 4).slice(0, 3)) flowerBox(b, q); downpipe(b, W / 2 - 0.12, 0, H, b.pal('#77797a', 0.45, 0.7)); } }
      else if (!lod) for (const s of [-1, 1]) b.box(trim, [0.2, H - 0.3, 0.04], [s * (f.w / 2 - 0.1), H / 2, 0.01], { skip: 'z' });
    },
  });
  if (seed % 3 === 0) b.lod(0, 80, () => dish(b, [W * 0.2, H + 2.2, D * 0.18], 160)); b.wear = undefined;
}
/** Geraniums that fill an area of w x d metres, roots at y = 0. */
export function bloom(b: Build, w: number, d: number, count: number, color?: string): void {
  const r = b.rng, g = [nature(b, '#4a6d33', 'leaf'), nature(b, '#64863f', 'leaf'), nature(b, '#3a572a', 'leaf')], fl = nature(b, color ?? pick(r, ['#c0242f', '#d9527f', '#dba033', '#e4dfec']), 'leaf'), D = 180 / Math.PI;
  for (let i = 0; i < count; i++) b.at([(r() - 0.5) * w, 0, (r() - 0.5) * d], () => {
    const h = 0.09 + r() * 0.12, a0 = r() * 360;
    for (let k = 0; k < 5; k++) { // round leaves on short stalks, cupped along the middle
      const q = 0.03 + r() * 0.016, y = h * (0.35 + 0.16 * k) - 0.02, o = 0.03 + (5 - k) * 0.011;
      b.at([0, y, 0], () => { const s = g[(i + k) % 3], c: P3 = [0, 0, o - q * 0.3], t: P3 = [0, -0.006, o + q * 1.7]; b.quad(s, t, [q * 0.72, 0.009, o + q * 1.35], [q * 0.95, 0.012, o + q * 0.3], c); b.quad(s, c, [-q * 0.95, 0.012, o + q * 0.3], [-q * 0.72, 0.009, o + q * 1.35], t, { tone: 0.88 }); }, [-16 - r() * 24, a0 + k * 137.5, 0]);
    }
    if (i % 5 < 3) { // a ball of florets on a stem
      const y = h + 0.05 + r() * 0.05, R = 0.02 + r() * 0.01, n = 26; b.tube(g[1], [[0, 0, 0], [0.006, y, 0]], 0.002, { seg: 3 });
      for (let k = 0; k < n; k++) { const v = 1 - (2 * (k + 0.5)) / n, f = 0.0065 + r() * 0.003, lift = R * (0.86 + r() * 0.3), tone = 0.62 + r() * 0.38; b.at([0.006, y, 0], () => b.quad(fl, [0, -f * 1.25, lift - f * 0.5], [f * 1.1, 0, lift], [0, f * 1.25, lift + f * 0.3], [-f * 1.1, 0, lift], { tone }), [-Math.asin(v) * D, k * 137.5, 0]); }
    }
  }, [r() * 10 - 5, r() * 360, r() * 10 - 5]);
}
export function flowerBox(b: Build, q: Hole): void {
  b.box(b.pal('#7a4a32', 0.8), [q.w, 0.16, 0.2], [q.x, q.y - 0.02, 0.14], { bevel: 0.012 }); b.at([q.x, q.y + 0.05, 0.15], () => bloom(b, q.w * 0.92, 0.17, Math.max(6, Math.round(q.w * 14))));
}
function cornerShop(b: Build, p: PrefabParams): void {
  const seed = num(p, 'seed', 1), lit = num(p, 'lit', 0), W = 11, D = 9, g = 3.7, H = 7.0, ws = b.tex('painted_worn_brick'), up = b.tex('beige_wall_001', { tint: str(p, 'color', '#e6d8bd') }), trim = b.pal('#dcd5c4', 0.8), frame = b.pal('#ece9e1', 0.42), r = b.rng;
  const st: WinStyle = { frame: '#ece9e1', frameSurf: frame, sill: trim, depth: 0.18, panes: [2, 1] }, hab = Array.from({ length: 30 }, () => ({ lit: r() < lit, curtain: r() < 0.7 ? 0.2 + r() * 0.6 : 0, seed: r() }));
  facadeWear(b, H + 0.7); const faces: { w: number; at: P3; rot: number }[] = [{ w: W, at: [0, 0, D / 2], rot: 0 }, { w: D, at: [W / 2, 0, 0], rot: 90 }, { w: W, at: [0, 0, -D / 2], rot: 180 }, { w: D, at: [-W / 2, 0, 0], rot: -90 }];
  const build = (lod: Lod): void => { const win = new Windows(b); let k = 0; faces.forEach((f, side) => b.at(f.at, () => {
    const low: Hole[] = side === 0 ? [{ x: 0, y: 0, w: W - 1, h: 3.3 }] : side === 1 ? [{ x: 1.4, y: 0, w: D - 3.8, h: 3.3 }] : side === 2 ? [{ x: 2.5, y: 0.02, w: 1.0, h: 2.1 }] : [], hi = rowHoles(side % 2 ? 3 : 4, f.w, g + 0.9, 1.15, 1.45, 1.0);
    wall(b, ws, f.w, g, low, { depth: lod ? 0 : 0.18, cuts: [0.6] }); wall(b, up, f.w, H + 0.7 - g, hi, { depth: lod ? 0 : 0.18, y0: g, cuts: [H] });
    for (const q of hi) windowUnit(b, win, q, st, lod, hab[k++ % 30]); if (side < 2) shopFront(b, win, low[0].x, low[0].w, 3.3, seed + 3, lit > 0, lod, { awning: true, door: side === 0 ? 'right' : 'none' }); if (side === 2) doorLeaf(b, low[0], b.pal('#48535a', 0.5, 0.3), trim, lod);
    b.box(trim, [f.w + 0.16, 0.2, 0.14], [0, g, 0.03], { bevel: lod ? 0 : 0.02, skip: 'z' }); b.box(trim, [f.w + 0.3, 0.24, 0.24], [0, H + 0.1, 0.06], { bevel: lod ? 0 : 0.03, skip: 'z' });
  }, [0, f.rot, 0])); win.flush(); flatRoof(b, W, D, H, up, { parapet: 0.7, lod }); };
  b.lod(0, 65, () => build(0)); b.ghost(() => b.lod(65, 1e9, () => build(1)));
  b.lod(0, 60, () => { // stock on the pavement
    for (let i = 0; i < 6; i++) { const x = -W / 2 + 1.4 + i * 0.72; b.at([x, 0, D / 2 + 0.55], () => { const c = b.timber('#cfae80'); b.box(c, [0.62, 0.02, 0.42], [0, 0.62, 0], { rot: [18, 0, 0] }); for (const s of [-1, 1]) { b.box(c, [0.62, 0.12, 0.015], [0, 0.66 - s * 0.06, s * 0.21], { rot: [18, 0, 0], grain: 0 }); b.box(c, [0.015, 0.12, 0.42], [s * 0.31, 0.66, 0], { rot: [18, 0, 0], grain: 2 }); } b.box(b.pal('#4a4d4f', 0.5, 0.6), [0.56, 0.58, 0.03], [0, 0.29, -0.16]); b.box(b.pal('#4a4d4f', 0.5, 0.6), [0.56, 0.5, 0.03], [0, 0.25, 0.14]); const f = b.pal(['#c5461e', '#7f9b2c', '#b71f2a', '#d9a51f', '#5f2a4a', '#c97b2a'][i], 0.5); for (let k = 0; k < 28; k++) b.sphere(f, 0.036 + r() * 0.008, [((k % 7) - 3) * 0.082 + r() * 0.01, 0.69 - (Math.floor(k / 7) - 1.5) * 0.03 + r() * 0.01, (Math.floor(k / 7) - 1.5) * 0.09], { seg: 6 }); }); } b.cbox('wood', [4.4, 0.8, 0.5], [-W / 2 + 3.2, 0.4, D / 2 + 0.55]);
  });
  antenna(b, [3, H, -2], 2.6); b.wear = undefined; b.cbox('brick', [W, H, D], [0, H / 2, 0]);
  if (lit > 0) b.light({ type: 'point', pos: [0, 2.8, D / 2 + 1], color: '#ffe0b0', intensity: 1.2, range: 10, bake: true });
}
const PAINT: Record<string, string> = { red: '#8a2a20', yellow: '#c9973c', white: '#dcd9cf', blue: '#4a6a80', green: '#4d6350', ochre: '#b06a2c' };
function harbourHouse(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 8), D = 6, H = num(p, 'floors', 2) * 2.7, R = H + 3.2, seed = num(p, 'seed', 1), wd = b.pal(PAINT[str(p, 'paint', 'red')] ?? PAINT.red, 0.78), trim = b.pal('#e6e3d9', 0.6), lit = num(p, 'lit', 0), fl = num(p, 'floors', 2);
  b.grime = (x, y, z) => 0.8 + 0.2 * Math.min(1, y / 0.8) - 0.06 * Math.sin(x * 3 + z * 2 + y);
  house(b, {
    L, D, H, R, roof: b.tuv('roof_slates_02'), trim, win: { frame: '#e6e3d9', frameSurf: trim, depth: 0.08, panes: [2, 2], sill: trim }, lit, chimney: b.tex('red_brick'), gutter: b.pal('#8a8c8b', 0.45, 0.6), ridge: b.pal('#55595d', 0.7), solid: 'wood', foundation: b.tex('rock_wall_08'), corner: trim,
    holes: (s) => { const out: ReturnType<HouseSpec['holes']> = []; for (let f = 0; f < fl; f++) { if (s === 0) { for (const q of rowHoles(3, L, f * 2.7 + 0.95, 0.95, 1.2, 0.9)) if (!(f === 0 && q.x === 0)) out.push({ q }); if (f === 0) out.push({ q: { x: 0, y: 0.3, w: 0.95, h: 2.1 }, door: b.pal(['#2d4a52', '#e0dccf', '#7a2a1f'][seed % 3], 0.45) }); } else if (s === 2) for (const q of rowHoles(2, L, f * 2.7 + 0.95, 0.95, 1.2, 1.4)) out.push({ q }); else if (f > 0 || s === 1) for (const q of rowHoles(2, D, f * 2.7 + 0.95, 0.85, 1.2, 1.0)) out.push({ q }); } if (s % 2) out.push({ q: { x: 0, y: H + 0.5, w: 0.8, h: 1.0 } }); return out; },
    face: (lod, f, holes) => { clapboard(b, wd, f.w, H, holes, { lod, pitch: lod ? 0.6 : 0.16 }); if (f.gable) clapboard(b, wd, f.w, R - H, holes, { y0: H, lod, pitch: lod ? 0.4 : 0.16, gable: (y) => (D / 2) * (1 - (y - H) / (R - H)) }); if (f.side === 0) { b.box(b.tuv('wood_planks_grey'), [1.8, 0.1, 1.2], [0, 0.26, 0.6], { c: 'wood', grain: 0 }); b.box(b.tuv('wood_planks_grey'), [1.8, 0.1, 0.35], [0, 0.12, 1.35], { c: 'wood', grain: 0 }); } if (!lod && f.side === 1) { b.tube(b.pal('#c8542a', 0.7), circle([1.2, 1.6, 0.1], 0.3, 14), 0.055, { seg: 7, closed: true }); } },
  }, 55);
  b.grime = undefined;
}
function farmhouse(b: Build, p: PrefabParams): void {
  const L = 13, D = 8, H = 5.4, R = 9, lit = num(p, 'lit', 0), ws = b.tex('worn_cracked_plaster', { tint: str(p, 'color', '#f0e8d8') }), stone = b.tex('rock_wall_08'), trim = b.pal('#6b5038', 0.75), oak = b.tuv('weathered_planks');
  facadeWear(b, H, 1.1); const sh = b.pal('#4b6350', 0.72);
  house(b, {
    L, D, H, R, roof: b.tuv('clay_roof_tiles_02'), trim, overhang: 0.6, gableOverhang: 0.45, win: { frame: '#e9e2d0', frameSurf: b.pal('#e9e2d0', 0.55), sill: stone, depth: 0.26, panes: [2, 2], shutters: sh, lintel: b.timber('#8a6a48') }, lit, chimney: stone, gutter: b.pal('#8a6a4c', 0.5, 0.7), ridge: b.pal('#9a563a', 0.85), solid: 'rock',
    holes: (s) => (s === 0 ? [...rowHoles(5, L, 1.0, 1.05, 1.3, 1.1).filter((_, i) => i !== 2), ...rowHoles(5, L, 3.6, 1.0, 1.15, 1.1)].map((q) => ({ q })).concat([] as never) : s === 2 ? [...rowHoles(3, L, 1.0, 1.05, 1.3, 1.8), ...rowHoles(3, L, 3.6, 1, 1.15, 1.8)].map((q) => ({ q })) : [{ q: { x: 0, y: 3.6, w: 1, h: 1.15 } }, { q: { x: 0, y: 6.4, w: 0.7, h: 0.8 }, st: undefined }]),
    face: (lod, f, holes) => {
      const low = holes.filter((q) => q.y < H), hs = f.side === 0 ? [...low, { x: 0, y: 0.15, w: 1.2, h: 2.25 }] : low; wall(b, ws, f.w, H, hs, { depth: lod ? 0 : 0.26, cuts: [0.7] }); b.box(stone, [f.w + 0.06, 0.7, 0.06], [0, 0.35, 0.02], { skip: 'z' });
      if (f.gable) gableTri(b, ws, f.w, H, R); if (!lod) for (const s of [-1, 1]) for (let i = 0; i < 9; i++) b.box(stone, [i % 2 ? 0.55 : 0.36, 0.5, 0.05], [s * (f.w / 2 - (i % 2 ? 0.27 : 0.17)), 0.95 + i * 0.52, 0.01], { skip: 'z', bevel: 0 });
      if (f.side === 0) { doorLeaf(b, { x: 0, y: 0.15, w: 1.2, h: 2.25 }, oak, trim, lod, -0.2); // porch
        b.box(stone, [3, 0.16, 1.9], [0, 0.08, 0.95], { c: 'rock' }); for (const s of [-1, 1]) b.box(oak, [0.15, 2.5, 0.15], [s * 1.3, 1.4, 1.7], { c: 'wood', bevel: 0.01 }); b.box(oak, [3, 0.16, 0.15], [0, 2.68, 1.7], { bevel: 0.01 }); const rf = b.tuv('clay_roof_tiles_02'); b.quad(rf, [-1.7, 2.7, 2.1], [1.7, 2.7, 2.1], [1.7, 3.35, 0], [-1.7, 3.35, 0]); b.quad(trim, [1.7, 2.62, 2.1], [-1.7, 2.62, 2.1], [-1.7, 3.27, 0], [1.7, 3.27, 0]); b.quad(trim, [-1.7, 2.62, 2.1], [1.7, 2.62, 2.1], [1.7, 2.7, 2.1], [-1.7, 2.7, 2.1]); b.cbox('wood', [3.4, 0.1, 2.2], [0, 3.0, 1.05], [-17, 0, 0]);
        if (!lod) { for (const x of [-4.4, 4.1]) b.at([x, 0, 0.5], () => { b.cyl(b.pal('#a0593a', 0.85), [0.2, 0.28], 0.42, [0, 0.21, 0], { seg: 14 }); flowerBox(b, { x: 0, y: 0.42, w: 0.4, h: 0.1 }); }); b.box(oak, [1.8, 0.06, 0.4], [3.0, 0.5, 0.35], { c: 'wood' }); for (const x of [2.3, 3.7]) b.box(oak, [0.08, 0.5, 0.36], [x, 0.25, 0.35]); } }
    },
  });
  b.wear = undefined;
}

function hayBale(b: Build, pos: P3, rot: P3, round = false): void {
  const h = nature(b, '#e2c98c', 'straw'), h2 = nature(b, '#c9ad6c', 'straw'), r = b.rng;
  b.at(pos, () => {
    if (round) { b.lathe(h, [[0, -0.6], [0.6, -0.6], [0.66, -0.52], [0.67, 0], [0.66, 0.52], [0.6, 0.6], [0, 0.6]], [0, 0, 0], { rot: [90, 0, 0], seg: 24, sharp: 60 }); for (const e of [-1, 1]) for (let i = 0; i < 5; i++) b.tube(h2, circle([0, 0, 0], 0.12 + i * 0.11, 20).map(([x, y]): P3 => [x, y, e * 0.603]), 0.012, { seg: 4, closed: true }); }
    else { b.cushion(h, [1.0, 0.42, 0.5], [0, 0, 0], { n: 4, round: 0.2, puff: 0.06 }); for (const x of [-0.24, 0.24]) b.box(b.pal('#6f4a2a', 0.8), [0.012, 0.43, 0.51], [x, 0, 0]); }
    for (let i = 0; i < 26; i++) { const s = round ? 0.62 : 0.5, x = (r() - 0.5) * 2 * s, z = (r() - 0.5) * (round ? 1.2 : 0.5), y = round ? Math.sqrt(Math.max(0, 0.45 - x * x)) : 0.2; b.box(i % 2 ? h : h2, [0.16, 0.004, 0.006], [x, y, z], { rot: [(r() - 0.5) * 40, r() * 180, (r() - 0.5) * 50] }); }
  }, rot);
  b.cbox('fabric', round ? [1.2, 1.2, 1.2] : [1, 0.42, 0.5], pos, rot);
}
function barn(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 16), D = 10, H = 4.6, R = 8.6, red = str(p, 'paint', 'red'), bw = red === 'grey' ? b.tuv('weathered_planks') : b.tuv('weathered_planks', { tint: red === 'red' ? '#c2543c' : '#8a8f82' }), beam = b.timber('#a08466'), roof = b.tuv('rusty_corrugated_iron'), trim = b.pal(red === 'red' ? '#d9d4c6' : '#7a746a', 0.8), dw = 3.8, dh = 3.9, run = D / 2, rise = R - H, topAt = (x: number): number => R - (Math.abs(x) / run) * rise, r = b.rng;
  b.wear = undefined; const stone = b.tex('rock_wall_08');
  const build = (lod: Lod): void => {
    for (const s of [1, -1]) { b.at([0, 0, s * run], () => { const hs: Hole[] = [{ x: -L / 2 + 2.6, y: 1.7, w: 0.9, h: 0.9 }, { x: L / 2 - 2.6, y: 1.7, w: 0.9, h: 0.9 }]; boardWall(b, bw, L, H - 0.5, hs, { y0: 0.5, lod, bw: 0.22, back: true, strips: true }); b.box(stone, [L, 0.55, 0.3], [0, 0.27, -0.1]); for (const q of hs) { b.frame(trim, 1.1, 1.1, 0.1, 0.05, [q.x, 2.15, 0], { outer: true, back: true }); b.box(trim, [0.05, 0.9, 0.03], [q.x, 2.15, -0.01]); b.box(trim, [0.9, 0.05, 0.03], [q.x, 2.15, -0.01]); } }, [0, s > 0 ? 0 : 180, 0]);
      b.at([s * L / 2, 0, 0], () => { // gable with a drive-through door and a loft hatch
        const hs: Hole[] = [{ x: 0, y: 0, w: dw, h: dh }, { x: 0, y: 5.4, w: 1.6, h: 1.4 }]; boardWall(b, bw, D, R, hs, { y0: 0, lod, bw: 0.21, back: true, strips: true, topAt }); b.frame(trim, dw + 0.36, dh + 0.18, 0.18, 0.05, [0, dh / 2 + 0.09, 0], { outer: true, back: true, bottom: 0 }); b.frame(trim, 1.9, 1.7, 0.15, 0.05, [0, 6.1, 0], { outer: true, back: true });
        for (const k of [1, -1]) b.at([k * dw / 2, 0, 0.06], () => b.at([k * dw / 4, dh / 2, 0.03], () => { boardWall(b, bw, dw / 2, dh - 0.1, [], { y0: -dh / 2 + 0.05, lod, bw: 0.2, back: true }); if (!lod) { b.frame(trim, dw / 2, dh - 0.1, 0.14, 0.03, [0, 0, 0.004], { outer: true }); b.box(trim, [0.13, Math.hypot(dw / 2, dh) - 0.5, 0.028], [0, 0, 0.016], { rot: [0, 0, k * 27] }); b.box(trim, [dw / 2 - 0.2, 0.14, 0.03], [0, 0, 0.016]); } b.cbox('wood', [dw / 2, dh, 0.06], [0, 0, 0]); }), [0, k * -62, 0]); // open leaves
        b.at([0.8, 6.1, 0.06], () => { boardWall(b, bw, 0.8, 1.4, [], { y0: -0.7, lod, back: true }); }, [0, -70, 0]);
        if (!lod) { b.box(beam, [0.16, 0.16, 1.4], [0, 7.5, 0.6], { grain: 2 }); b.cyl(b.pal('#3a3633', 0.6, 0.6), 0.13, 0.08, [0, 7.3, 1.15], { rot: [0, 0, 90], seg: 14 }); b.tube(b.pal('#8c7a5a', 0.95), [[0, 7.2, 1.15], [0.03, 5.6, 1.15], [0, 4.2, 1.16]], 0.014, { seg: 5 }); }
      }, [0, s > 0 ? 90 : -90, 0]);
      const X = L / 2 + 0.4, oz = 0.5, ey = H - (rise / run) * oz, a: P3 = [-X * s, ey, s * (run + oz)], c: P3 = [X * s, ey, s * (run + oz)], d: P3 = [X * s, R + 0.04, 0], e: P3 = [-X * s, R + 0.04, 0], sl = Math.hypot(run + oz, R - ey); const lift = 0.05; const u = (q: P3): P3 => [q[0], q[1] + lift, q[2]];
      b.quad(roof, u(a), u(c), u(d), u(e), { uv: [0, 0, 2 * X, 0, 2 * X, sl, 0, sl] }); b.quad(roof, c, a, e, d, { uv: [2 * X, 0, 0, 0, 0, sl, 2 * X, sl], tone: 0.8 }); b.quad(trim, a, c, u(c), u(a)); b.sweep(trim, [[-0.02, -0.14], [0.02, -0.14], [0.02, 0.05], [-0.02, 0.05]], [a, e], {}); b.sweep(trim, [[-0.02, -0.14], [0.02, -0.14], [0.02, 0.05], [-0.02, 0.05]], [c, d], {});
    }
    b.box(b.pal('#6d5a50', 0.7, 0.5), [L + 0.9, 0.06, 0.4], [0, R + 0.09, 0]);
    // frame: posts, tie beams, rafters, braces
    const nf = Math.round(L / 4); for (let i = 0; i <= nf; i++) { const x = -L / 2 + 0.15 + ((L - 0.3) * i) / nf; for (const s of [-1, 1]) { b.box(beam, [0.2, H, 0.2], [x, H / 2, s * (run - 0.18)], { grain: 1 }); const sl = Math.hypot(run, rise); b.box(beam, [0.12, 0.18, sl], [x, (H + R) / 2 - 0.13, (s * run) / 2], { rot: [(s * Math.atan2(rise, run) * 180) / Math.PI, 0, 0], grain: 2 }); if (!lod && i > 0 && i < nf) { b.box(beam, [0.2, H, 0.2], [x, H / 2, s * 2.3], { grain: 1, c: 'wood' }); b.box(beam, [0.1, 0.12, 1.4], [x, H - 0.55, s * 2.78], { rot: [-s * 45, 0, 0], grain: 2 }); } } if (i > 0 && i < nf) b.box(beam, [0.2, 0.24, D - 0.3], [x, H, 0], { grain: 2, c: 'wood' }); }
    for (let k = 1; k < 5; k++) for (const s of [-1, 1]) { const t = k / 5; b.box(beam, [L, 0.1, 0.1], [0, H + rise * t - 0.02, s * run * (1 - t)], { grain: 0 }); }
    b.box(b.tex('dirt_floor'), [L, 0.06, D], [0, 0.0, 0]);
  };
  b.lod(0, 70, () => build(0)); b.ghost(() => b.lod(70, 1e9, () => build(1)));
  // loft on one side, bales, ladder
  const lx = -L / 2 + L / 4 + 0.2; b.box(b.tuv('wood_planks_grey'), [L / 2 - 0.5, 0.06, 2.6], [lx, 2.9, -run + 1.6], { grain: 0, c: 'wood' }); b.lod(0, 60, () => {
    for (let i = 0; i < 4; i++) b.box(beam, [0.12, 0.16, 2.6], [lx - L / 4 + 0.6 + i * 2.1, 2.79, -run + 1.6], { grain: 2 }); for (let i = 0; i < 9; i++) hayBale(b, [lx - 2 + (i % 5) * 1.05, 3.14 + Math.floor(i / 5) * 0.43, -run + 1.0 + r() * 0.1], [0, (r() - 0.5) * 10, 0]);
    for (let i = 0; i < 3; i++) hayBale(b, [L / 2 - 2.2 - i * 1.4, 0.66, run - 1.3], [0, 0, 0], true); hayBale(b, [L / 2 - 2.9, 1.8, run - 1.3], [0, 0, 0], true); for (let i = 0; i < 5; i++) hayBale(b, [L / 2 - 1.6 - (i % 3) * 1.06, 0.22 + Math.floor(i / 3) * 0.43, -run + 1.2], [0, (r() - 0.5) * 14, 0]);
    b.at([lx + L / 4 - 0.6, 0, -run + 3.0], () => { for (const s of [-1, 1]) b.box(beam, [0.05, 3.5, 0.08], [s * 0.24, 1.72, 0], { grain: 1 }); for (let i = 0; i < 10; i++) b.cyl(beam, 0.018, 0.48, [0, 0.3 + i * 0.32, 0], { rot: [0, 0, 90], seg: 6 }); b.cbox('wood', [0.5, 3.4, 0.1], [0, 1.7, 0]); }, [-12, 0, 0]);
  });
  for (const s of [1, -1]) { b.cbox('wood', [L, H, 0.12], [0, H / 2, s * run]); for (const k of [-1, 1]) b.cbox('wood', [0.12, H, (D - dw) / 2], [s * L / 2, H / 2, k * (dw / 2 + (D - dw) / 4)]); b.cbox('wood', [0.12, 5.4 - dh, dw], [s * L / 2, (5.4 + dh) / 2, 0]); for (const k of [-1, 1]) b.cbox('wood', [0.12, R - H - 1, run * 0.5], [s * L / 2, H + (R - H) / 2 - 0.5, k * 2.0]); b.cbox('wood', [0.12, R - 6.8, 1.6], [s * L / 2, (R + 6.8) / 2, 0]); b.cbox('metal', [L + 0.8, 0.1, Math.hypot(run, rise) + 0.6], [0, (H + R) / 2 - 0.1, (s * run) / 2 + s * 0.2], [(s * Math.atan2(rise, run) * 180) / Math.PI, 0, 0]); b.opening([s * L / 2, dh / 2, 0], [dw, dh], [0, s * 90, 0]); b.opening([s * L / 2, 6.1, 0], [1.5, 1.3], [0, s * 90, 0]); }
  if (num(p, 'lit', 0) > 0) for (const x of [-L / 4, L / 4]) { b.lathe(b.pal('#2a3b34', 0.5), [[0.05, 0.16], [0.2, 0]], [x, H - 0.5, 0], { seg: 14 }); b.sphere(b.pal('#fff', 0.3, 0, { color: '#ffd59a', k: 14 }), 0.06, [x, H - 0.5, 0], { seg: 10 }); b.light({ type: 'point', pos: [x, H - 0.6, 0], color: '#ffd59a', intensity: 1.4, range: 11, bake: true, realtime: true }); }
}
function logWalls(b: Build, s: Surf, L: number, D: number, H: number, holes: (side: number) => Hole[], lod: Lod): void {
  const rr = 0.13, step = 0.225, n = Math.round(H / step), end = b.pal('#c79d64', 0.8), end2 = b.pal('#9a7242', 0.85);
  HOUSE_FACES(L, D).forEach((f, side) => b.at(f.at, () => {
    const off = side % 2 ? step / 2 : 0, w = f.w + 0.5;
    for (let i = 0; i < n; i++) { const y = off + rr * 0.8 + i * step; if (y > H) break; for (const [l, r] of spans(w, holes(side), y - rr * 0.6, y + rr * 0.6)) { b.lathe(s, [[rr, -(r - l) / 2], [rr * 0.97, (r - l) / 2]], [(l + r) / 2, y, -rr * 0.6], { rot: [0, 0, 90], seg: lod ? 4 : 10, arc: lod ? [-90, 90] : [0, 360], tone: 0.82 + b.rng() * 0.3 }); if (!lod) for (const [e, sg] of [[l, -1], [r, 1]]) if (Math.abs(Math.abs(e) - w / 2) < 0.02) { b.cyl(end, rr * 0.98, 0.012, [e, y, -rr * 0.6], { rot: [0, 0, 90], seg: 14 }); b.cyl(end2, rr * 0.5, 0.016, [e + sg * 0.001, y, -rr * 0.6], { rot: [0, 0, 90], seg: 8 }); } } }
  }, [0, f.rot, 0]));
}
const snowSurf = (b: Build): Surf => nature(b, '#e6ecf4', 'snow');
/**
 * Settled snow on a slope that falls towards +z (s = 1) or -z. One skin from the eave over the top, so the rounded edges have no seam: the
 * first and last rows roll around the rim, the rest is the uneven top.
 */
function snowSlope(b: Build, o: { hx: number; y: number; z: number; run: number; sy: number; base: number; t: number; s?: 1 | -1; top?: boolean }): void {
  const { hx, run, sy } = o, s = o.s ?? 1, N = Math.hypot(1, sy), k = b.rng() * 9, R = 5, nu = Math.round(hx * 3.2), nv = 12, snow = snowSurf(b);
  const lip = (i: number, n: number): [number, number] => (i < R ? [0, 1 - i / R] : [Math.min(1, (i - R) / n), 0]);
  b.grid(snow, nu + 2 * R, nv + R, (U, V) => {
    const i = Math.round(U * (nu + 2 * R)), [v, pv] = lip(Math.round(V * (nv + R)), nv), right = i > nu + R, [u0, pu] = right ? [1, (i - nu - R) / R] : lip(i, nu);
    const x = (u0 - 0.5) * 2 * hx, z = run * (1 - v), e = Math.min(1, v / 0.12, Math.min(u0, 1 - u0) / 0.05), th = (o.base + o.t * (0.62 + 0.38 * Math.sqrt(e * (2 - e))) * (0.87 + 0.15 * Math.sin(x * 1.1 + k) * Math.sin(z * 1.7 + k) + 0.06 * Math.sin(x * 3.1 + z * 2.3))) * N;
    const a = Math.max(pu, pv) * Math.PI, bulge = th * 0.36, side = Math.sin(pu * Math.PI) * bulge * (0.8 + 0.2 * Math.sin(z * 4 + k)), front = Math.sin(pv * Math.PI) * bulge * (0.85 + 0.25 * Math.sin(x * 2.3 + k));
    return [(x + (u0 < 0.5 ? -side : side)) * s, o.y - sy * z + th - (th * (1 - Math.cos(a))) / 2, s * (o.z + z + front)];
  });
}
function snowRoof(b: Build, L: number, D: number, H: number, R: number, oh: number, gh: number, t: number, base: number): void { for (const s of [1, -1] as const) snowSlope(b, { hx: L / 2 + gh + 0.03, y: R, z: 0, run: D / 2 + oh + 0.04, sy: (R - H) / (D / 2), base, t, s }); }
/** Snow blown against a wall: a heap that runs out flat into the ground, with an uneven border. */
function drift(b: Build, x: number, z: number, w: number, d: number, h: number): void {
  const k = b.rng() * 9, n = 36; b.grid(snowSurf(b), n, 9, (u, v) => { const a = u * Math.PI * 2, q = 1 + 0.13 * Math.sin(a * 3 + k) + 0.08 * Math.sin(a * 5 - k), f = 0.5 + 0.5 * Math.cos(v * Math.PI), X = Math.cos(a) * v * q, Z = Math.sin(a) * v * q; return [x + X * w, h * f * (0.88 + 0.12 * Math.sin(X * 5 + k) * Math.cos(Z * 3)) - 0.03 * v ** 4, z + Z * d]; }, { closedU: true });
}
function icicles(b: Build, x0: number, x1: number, y: number, z: number): void { const ice = b.pal('#c9dbe4', 0.06), r = b.rng; for (let x = x0; x < x1; x += 0.05 + r() * 0.35) { const h = 0.08 + r() * r() * 0.55; b.lathe(ice, [[0, -h], [0.006, -h * 0.7], [0.012 + h * 0.012, 0]], [x, y, z + (r() - 0.5) * 0.02], { seg: 5, sharp: 80 }); } }
function cabin(b: Build, p: PrefabParams, snowy: boolean): void {
  const L = snowy ? 9 : 7.5, D = 6.5, H = 2.9, R = H + 2.6, lit = num(p, 'lit', snowy ? 0.6 : 0), snow = snowy ? num(p, 'snow', 0.5) : 0, logs = b.tuv('bark_willow', { tint: snowy ? '#a8886a' : '#c4a27c', scale: 1 }), trim = b.timber('#86694c'), frame = b.pal(snowy ? '#7a2e24' : '#51402f', 0.6), planks = b.tuv('weathered_planks', { tint: '#b99872' });
  const front: Hole[] = [{ x: -L / 2 + 1.7, y: 0.95, w: 1.2, h: 1.1 }, { x: L / 2 - 1.7, y: 0.95, w: 1.2, h: 1.1 }], doorQ: Hole = { x: 0, y: 0.2, w: 1.0, h: 2.05 }; const holes = (s: number): Hole[] => (s === 0 ? [...front, doorQ] : s === 2 ? [{ x: 0, y: 1.05, w: 1.4, h: 0.95 }] : [{ x: 0.8, y: 1.05, w: 0.95, h: 0.95 }]);
  house(b, {
    L, D, H, R, roof: snowy ? b.tuv('wood_planks_grey') : b.tuv('roof_slates_02', { tint: '#ffe9cf' }), trim, overhang: 0.75, gableOverhang: 0.7, thick: 0.1, win: { frame: snowy ? '#7a2e24' : '#51402f', frameSurf: frame, depth: 0.05, panes: [2, 2] }, lit, chimney: b.tex('rock_wall_08'), solid: 'wood', curtains: 0.95, ridge: snowy ? undefined : b.pal('#5d5148', 0.8),
    holes: (s) => holes(s).filter((q) => q !== doorQ).map((q) => ({ q })).concat(s === 0 ? [{ q: doorQ, door: planks } as never] : []),
    face: (lod, f) => { if (f.side === 0) logWalls2(lod); if (f.gable) boardWall(b, planks, f.w, R - H, f.side === 1 ? [] : [], { y0: H - 0.02, lod, topAt: (x) => R - (Math.abs(x) / (D / 2)) * (R - H), strips: true }); },
  }, 55);
  function logWalls2(lod: Lod): void { b.at([0, 0, -D / 2], () => logWalls(b, logs, L, D, H, holes, lod)); }
  // porch deck with railing, bench, firewood
  const pz = D / 2 + 0.85; b.box(planks, [L + 0.4, 0.12, 1.6], [0, 0.16, pz], { grain: 0, c: 'wood' }); for (const x of [-L / 2, -1.0, 1.0, L / 2]) b.box(trim, [0.16, 2.24, 0.16], [x, 1.3, pz + 0.65], { grain: 1, c: 'wood', bevel: 0.015 });
  // porch roof: starts on the main slope, ends in front of the posts
  const pr = snowy ? b.tuv('wood_planks_grey') : b.tuv('roof_slates_02', { tint: '#ffe9cf' }), pw = L / 2 + 0.3, zt = D / 2 - 0.3, yt = H + 0.32, ze = pz + 1.0, ps = 0.27, ye = yt - (ze - zt) * ps;
  b.quad(pr, [-pw, ye, ze], [pw, ye, ze], [pw, yt, zt], [-pw, yt, zt]); b.quad(trim, [pw, ye - 0.09, ze], [-pw, ye - 0.09, ze], [-pw, yt - 0.09, zt], [pw, yt - 0.09, zt]); b.box(trim, [2 * pw + 0.04, 0.15, 0.035], [0, ye - 0.05, ze], { bevel: 0.006, grain: 0 });
  b.box(trim, [L + 0.5, 0.17, 0.15], [0, 2.5, pz + 0.65], { bevel: 0.012, grain: 0, c: 'wood' }); b.cbox('wood', [2 * pw, 0.1, Math.hypot(ze - zt, yt - ye)], [0, (yt + ye) / 2 - 0.05, (zt + ze) / 2], [(Math.atan(ps) * 180) / Math.PI, 0, 0]);
  for (const g of [-1, 1]) { const q: P3[] = [[g * pw, ye - 0.09, ze], [g * pw, ye + 0.005, ze], [g * pw, yt + 0.005, zt], [g * pw, yt - 0.8, D / 2 + 0.7]]; if (g > 0) b.quad(planks, q[0], q[3], q[2], q[1]); else b.quad(planks, q[0], q[1], q[2], q[3]); }
  b.lod(0, 55, () => { const m = Math.round(L / 0.75); for (let i = 0; i <= m; i++) b.box(trim, [0.07, 0.12, ze - D / 2 - 0.1], [-L / 2 - 0.1 + ((L + 0.2) * i) / m, (ye + yt - (D / 2 - zt) * ps) / 2 - 0.15, (ze + D / 2) / 2], { rot: [(Math.atan(ps) * 180) / Math.PI, 0, 0], grain: 2 }); });
  b.lod(0, 55, () => {
    for (const s of [-1, 1]) for (const y of [0.45, 0.72, 1.0]) b.box(trim, [L / 2 - 1.1, 0.07, 0.05], [s * (L / 4 + 0.5), y + 0.1, pz + 0.65], { grain: 0 }); for (const s of [-1, 1]) b.cbox('wood', [L / 2 - 1, 0.9, 0.08], [s * (L / 4 + 0.5), 0.65, pz + 0.65]);
    const r = b.rng, cut = b.pal('#d0a56a', 0.85); for (let i = 0; i < 42; i++) { const row = Math.floor(i / 7), x = L / 2 - 2.6 + (i % 7) * 0.155 + (row % 2) * 0.07, q = 0.06 + r() * 0.02; b.cyl(logs, q, 0.42, [x, 0.3 + row * 0.13, D / 2 + 0.35], { rot: [90, 0, 0], seg: 10, tone: 0.8 + r() * 0.3, caps: 0 }); b.cyl(cut, q * 0.96, 0.01, [x, 0.3 + row * 0.13, D / 2 + 0.56], { rot: [90, 0, 0], seg: 10, tone: 0.75 + r() * 0.25 }); }
    b.box(planks, [1.5, 0.05, 0.34], [-L / 2 + 1.9, 0.66, D / 2 + 0.4], { grain: 0 }); for (const x of [-0.6, 0.6]) b.box(planks, [0.06, 0.45, 0.32], [-L / 2 + 1.9 + x, 0.42, D / 2 + 0.4]);
    if (snowy) { for (const s of [-1, 1]) b.box(b.pal(s > 0 ? '#b8342a' : '#2b4d7a', 0.3), [0.07, 1.75, 0.02], [-0.85 - s * 0.07, 1.1, D / 2 + 0.12], { rot: [-6, 0, s * 3], bevel: 0.006 }); b.lathe(b.pal('#33393d', 0.5, 0.5), [[0.09, 0.2], [0.11, 0.02], [0.0, -0.02]], [0.85, 2.2, D / 2 + 0.2], { seg: 6 }); b.sphere(b.pal('#fff', 0.4, 0, { color: '#ffb765', k: 9 }), 0.05, [0.85, 2.27, D / 2 + 0.2], { seg: 8 }); }
  });
  if (snowy) {
    snowRoof(b, L, D, H, R, 0.75, 0.7, snow, 0.1); snowSlope(b, { hx: pw + 0.02, y: yt, z: zt, run: ze - zt + 0.03, sy: ps, base: 0.08, t: snow * 0.7 });
    b.lod(0, 60, () => { icicles(b, -pw + 0.1, pw - 0.1, ye - 0.1, ze + 0.02); icicles(b, -L / 2 - 0.5, L / 2 + 0.5, H - ((R - H) / (D / 2)) * 0.75 + 0.02, -D / 2 - 0.75); });
    drift(b, 0, -D / 2 - 0.7, L / 2 + 1.2, 1.9, 0.8 * snow + 0.3); for (const g of [-1, 1]) drift(b, g * (L / 2 + 0.7), -0.4, 1.8, D / 2 + 1, 0.7 * snow + 0.25);
    b.light({ type: 'point', pos: [0, 2.2, D / 2 + 1], color: '#ffb765', intensity: 0.9, range: 8, bake: true, realtime: lit > 0 });
  }
}
function greenhouse(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 12), D = 6, H = 2.4, R = 4.0, n = Math.round(L / 0.75), run = D / 2, fr = b.pal('#d9dcd9', 0.45, 0.3), gl = b.plain({ color: '#9fb0a9', roughness: 0.05, transparent: true, opacity: 0.07, doubleSide: true }), base = b.tex('red_brick'), r = b.rng, dw = 1.5, broken = num(p, 'broken', 0.06), dirt = b.tex('brown_mud_leaves_01');
  const pane = (a: P3, c: P3, d: P3, e: P3): void => { if (r() > broken) b.shadow(false, () => b.quad(gl, a, c, d, e)); };
  for (let i = 0; i <= n; i++) { const x = -L / 2 + (L * i) / n, t = i % 4 === 0 ? 0.06 : 0.03; for (const s of [-1, 1]) { b.box(fr, [t, H - 0.5, t], [x, 0.5 + (H - 0.5) / 2, s * run]); b.box(fr, [t, t, Math.hypot(run, R - H)], [x, (H + R) / 2, (s * run) / 2], { rot: [(s * Math.atan2(R - H, run) * 180) / Math.PI, 0, 0] }); if (i < n) { const x1 = -L / 2 + (L * (i + 1)) / n; pane([x, 0.5, s * run], [x1, 0.5, s * run], [x1, H, s * run], [x, H, s * run]); const m: P3 = [x, (H + R) / 2, (s * run) / 2]; pane([x, H, s * run], [x1, H, s * run], [x1, m[1], m[2]], [x, m[1], m[2]]); pane([x, m[1], m[2]], [x1, m[1], m[2]], [x1, R, 0], [x, R, 0]); } } }
  for (const s of [-1, 1]) { b.box(base, [L + 0.1, 0.5, 0.24], [0, 0.25, s * run], { c: 'brick' }); b.box(fr, [L, 0.07, 0.07], [0, H, s * run]); b.box(fr, [L, 0.04, 0.04], [0, 0.52, s * run]); b.box(fr, [L, 0.04, 0.04], [0, 1.4, s * run]); b.box(fr, [L, 0.04, 0.04], [0, (H + R) / 2, (s * run) / 2]); b.cbox('glass', [L, H - 0.5, 0.03], [0, 0.5 + (H - 0.5) / 2, s * run]); b.cbox('glass', [L, 0.03, Math.hypot(run, R - H)], [0, (H + R) / 2, (s * run) / 2], [(s * Math.atan2(R - H, run) * 180) / Math.PI, 0, 0]);
    b.at([s * L / 2, 0, 0], () => { for (const k of [-1, 1]) { const w = (D - dw) / 2, c = k * (dw / 2 + w / 2); b.box(base, [w, 0.5, 0.24], [c, 0.25, 0], { c: 'brick' }); for (let i = 0; i < 3; i++) { const xa = k * (dw / 2 + (w * i) / 3), xb = k * (dw / 2 + (w * (i + 1)) / 3), ty = (x: number): number => R - (Math.abs(x) / run) * (R - H); pane([Math.min(xa, xb), 0.5, 0], [Math.max(xa, xb), 0.5, 0], [Math.max(xa, xb), ty(Math.max(xa, xb)), 0], [Math.min(xa, xb), ty(Math.min(xa, xb)), 0]); b.box(fr, [0.04, ty(xa) - 0.5, 0.04], [xa, 0.5 + (ty(xa) - 0.5) / 2, 0]); } b.cbox('glass', [w, H - 0.2, 0.03], [c, 0.5 + H / 2 - 0.1, 0]); b.box(fr, [w, 0.04, 0.04], [c, 1.4, 0]); } b.frame(fr, dw, 2.2, 0.06, 0.06, [0, 1.1, -0.03], { outer: true, back: true, bottom: 0 }); pane([-dw / 2, 2.2, 0], [dw / 2, 2.2, 0], [dw / 2, R - 0.4, 0], [-dw / 2, R - 0.4, 0]); b.at([s * dw / 2, 1.1, 0.03], () => { b.frame(fr, 0.74, 2.15, 0.05, 0.03, [-s * 0.37 * 1, 0, 0], { outer: true, back: true }); b.shadow(false, () => b.plane(gl, 0.64, 2.05, [-s * 0.37, 0, 0.015])); }, [0, s * 80, 0]); }, [0, s > 0 ? 90 : -90, 0]); b.opening([s * L / 2, 1.1, 0], [dw - 0.1, 2.1], [0, s * 90, 0]); }
  b.box(fr, [L + 0.1, 0.09, 0.09], [0, R, 0]); b.box(b.tex('brick_pavement_02'), [L, 0.05, 1.3], [0, 0.02, 0]);
  for (const s of [-1, 1]) { b.box(b.tuv('weathered_planks'), [L - 0.6, 0.3, 0.05], [0, 0.35, s * 0.75], { grain: 0 }); b.box(dirt, [L - 0.6, 0.06, run - 0.95], [0, 0.45, s * (0.75 + (run - 0.95) / 2)]); b.cbox('dirt', [L - 0.6, 0.5, run - 0.8], [0, 0.25, s * (0.75 + (run - 0.95) / 2)]);
    b.lod(0, 45, () => { for (let i = 0; i < L * 3; i++) plant(b, [(-0.5 + (i + 0.5) / (L * 3)) * (L - 1), 0.47, s * (1.05 + r() * (run - 1.6))], i % 5 === 0 ? 1.4 : 0.35 + r() * 0.4, i % 5 === 0); }); }
  b.lod(0, 45, () => { for (let i = 0; i < 5; i++) { const x = -L / 2 + 1.5 + (i * (L - 3)) / 4; b.tube(b.pal('#5b5f60', 0.5, 0.6), [[x, R - 0.05, 0], [x, R - 0.8, 0]], 0.006, { seg: 4 }); b.at([x, R - 1.0, 0], () => { b.lathe(b.pal('#8a5a3c', 0.85), [[0.0, -0.1], [0.12, -0.08], [0.17, 0.1]], [0, 0, 0], { seg: 12 }); plant(b, [0, 0.05, 0], 0.35, false); }); } });
}
/** Leafy garden plant from crossed, bent blades. */
export function plant(b: Build, pos: P3, h: number, stake: boolean): void {
  const r = b.rng, g = [nature(b, '#4f7032', 'leaf'), nature(b, '#69893d', 'leaf'), nature(b, '#3c5a2f', 'leaf')], fruit = b.pal(r() < 0.6 ? '#b8231c' : '#d9a21f', 0.3), n = Math.round(10 + h * 16);
  b.at(pos, () => {
    if (stake) b.cyl(b.pal('#a58a5c', 0.9), 0.01, h + 0.2, [0, (h + 0.2) / 2, 0], { seg: 5 }); b.cyl(g[2], 0.008, h * 0.9, [0, h * 0.45, 0], { seg: 5 });
    for (let i = 0; i < n; i++) { const y = h * (0.12 + 0.85 * (i / n)), a = i * 2.4 + r(), l = (stake ? 0.2 : 0.16 + h * 0.2) * (1.1 - 0.6 * (i / n)), w = l * 0.42; b.at([0, y, 0], () => { const s = g[i % 3], m: P3 = [0, l * 0.18, l * 0.5], t: P3 = [0, -l * 0.05, l]; for (const q of [-1, 1]) { const e: P3 = [(q * w) / 2, m[1] - 0.01, m[2]]; if (q > 0) b.quad(s, [0, 0, 0], m, t, e); else b.quad(s, [0, 0, 0], e, t, m, { tone: 0.86 }); } if (stake && i % 4 === 0) b.sphere(fruit, 0.03, [0.03, -0.05, 0.05], { seg: 7 }); }, [0, (a * 180) / Math.PI, 0]); }
  });
}

/** Wall slab with an arched opening, extruded through its thickness, centred on z = 0. */
export function archWall(b: Build, s: Surf, w: number, h: number, t: number, holes: { x: number; y: number; w: number; h: number }[], o: { y0?: number; collide?: boolean; edge?: Surf } = {}): void {
  const y0 = o.y0 ?? 0, outer: P2[] = [[-w / 2, y0], [w / 2, y0], [w / 2, y0 + h], [-w / 2, y0 + h]], hs = holes.map((q) => { const r = q.w / 2, sy = q.y + q.h - r; return [[q.x - r, q.y], ...arcPts(q.x, sy, r, 180, 0, 10), [q.x + r, q.y]] as P2[]; });
  // openings that touch the ground become part of the outline
  const ground = hs.filter((_, i) => holes[i].y <= y0 + 1e-3), inner = hs.filter((_, i) => holes[i].y > y0 + 1e-3); let ring = outer;
  if (ground.length) { ring = [[-w / 2, y0], ...ground.sort((a, c) => a[0][0] - c[0][0]).flat(), [w / 2, y0], [w / 2, y0 + h], [-w / 2, y0 + h]]; }
  b.extrude(s, ring, t, [0, 0, 0], { holes: inner, smooth: 30, edge: o.edge });
  if (o.collide !== false) b.cmesh('rock', (m) => m.extrude(m.pal('#fff'), ring, t, [0, 0, 0], { holes: inner }));
}
function oldTower(b: Build, p: PrefabParams): void {
  const H = num(p, 'height', 24), w = 6.4, t = 0.9, s = b.tex('castle_brick_07'), quoin = b.tex('rock_wall_08'), wood = b.tuv('weathered_planks'), top = str(p, 'roof', 'pyramid'), lit = num(p, 'lit', 0) > 0;
  b.wear = (x, y, z) => [0.35 * Math.exp(-y / 1.2) + 0.3 * Math.exp(-Math.max(0, H - y) / 1.5) + 0.12 * (0.5 + 0.5 * Math.sin(x * 2 + y * 0.6 + z * 1.4)), 0];
  const by = H - 5.2, faces = [0, 90, 180, 270];
  for (const a of faces) b.at([0, 0, 0], () => b.at([0, 0, w / 2 - t / 2], () => {
    const W = a % 180 === 0 ? w : w - 2 * t; const gate = a % 180 === 0 ? [{ x: 0, y: 0, w: 2.5, h: 3.7 }] : [];
    archWall(b, s, W, 5, t, gate); for (let y = 5; y < by - 0.01; y += Math.min(6, by - 5)) { const h = Math.min(6, by - y); archWall(b, s, W, h, t, [{ x: 0, y: y + h / 2 - 0.7, w: 0.32, h: 1.4 }], { y0: y }); }
    archWall(b, s, W, 5.2, t, [{ x: a % 180 ? -1.02 : -1.25, y: by + 1.1, w: 1.55, h: 2.9 }, { x: a % 180 ? 1.02 : 1.25, y: by + 1.1, w: 1.55, h: 2.9 }], { y0: by });
    for (const y of [5, by, H - 0.35]) b.box(quoin, [w + 0.36, 0.28, t + 0.1], [0, y + 0.1, 0.13], { bevel: 0.05, c: 'rock' });
    if (gate.length) b.opening([0, 1.8, 0], [2.4, 3.5]); for (const x of [-1, 1]) b.opening([x * (a % 180 ? 1.02 : 1.25), by + 2.5, 0], [1.45, 2.7]);
    if (a === 0) { b.at([0, by - 1.9, t / 2 + 0.02], () => { b.cyl(b.pal('#e8e2d2', 0.6), 1.05, 0.08, [0, 0, 0], { rot: [90, 0, 0], seg: 40, bevel: 0.02 }); b.tube(b.pal('#4a3a22', 0.4, 0.7), circle([0, 0, 0.04], 1.08, 40), 0.05, { closed: true, seg: 7 }); for (let i = 0; i < 12; i++) b.at([0, 0, 0.045], () => b.box(b.pal('#1d1b18', 0.5), [i % 3 ? 0.05 : 0.09, i % 3 ? 0.16 : 0.24, 0.012], [0, 0.84, 0]), [0, 0, i * 30]); b.at([0, 0, 0.06], () => b.box(b.pal('#1d1b18', 0.5), [0.07, 0.55, 0.012], [0, 0.22, 0]), [0, 0, -52]); b.at([0, 0, 0.07], () => b.box(b.pal('#1d1b18', 0.5), [0.045, 0.85, 0.012], [0, 0.34, 0]), [0, 0, 96]); }); }
  }), [0, a, 0]);
  b.box(wood, [w - 2 * t + 0.1, 0.14, w - 2 * t + 0.1], [0, by + 0.35, 0], { c: 'wood', grain: 0 }); b.box(wood, [w - 2 * t + 0.1, 0.14, w - 2 * t + 0.1], [0, 4.7, 0], { c: 'wood', grain: 0 });
  // a bell in the open belfry
  const bronze = b.pal('#6b5a33', 0.42, 0.85); b.lathe(bronze, [[0.62, 0], [0.55, 0.12], [0.42, 0.45], [0.36, 0.78], [0.2, 0.95], [0, 0.98]], [0, by + 2.0, 0], { seg: 24, sharp: 60 }); b.lathe(bronze, [[0.33, 0.76], [0.38, 0.45], [0.5, 0.12], [0.58, 0.0]], [0, by + 2.0, 0], { seg: 24, sharp: 60 }); b.box(wood, [w - 2 * t, 0.26, 0.26], [0, by + 3.2, 0], { grain: 0, c: 'wood' }); b.ccyl('metal', 0.5, 0.95, [0, by + 2.5, 0]);
  if (top === 'pyramid') { const rf = b.tuv('roof_slates_02'), e = w / 2 + 0.45, rh = 5.2; for (const a of faces) b.at([0, H, 0], () => { const n = Math.hypot(rh, e); b.quad(rf, [-e, 0, e], [e, 0, e], [0, rh, 0], [0, rh, 0], { uv: [-e, 0, e, 0, 0, n, 0, n] }); b.quad(wood, [e, 0, e], [-e, 0, e], [-w / 2 + 0.4, 0, w / 2 - 0.4], [w / 2 - 0.4, 0, w / 2 - 0.4]); }, [0, a, 0]); b.cmesh('rock', (m) => { for (const a of faces) m.at([0, H, 0], () => m.quad(m.pal('#fff'), [-e, 0, e], [e, 0, e], [0, rh, 0], [0, rh, 0]), [0, a, 0]); }); b.cyl(b.pal('#3b3a38', 0.4, 0.8), [0.05, 0.015], 1.5, [0, H + rh + 0.6, 0], { seg: 8 }); b.sphere(b.pal('#a88a3a', 0.25, 1), 0.14, [0, H + rh + 0.1, 0], { seg: 12 }); b.at([0, H + rh + 1.0, 0], () => { b.extrude(b.pal('#2c2b2a', 0.5, 0.6), [[-0.5, -0.05], [0.25, -0.05], [0.25, -0.13], [0.55, 0.02], [0.25, 0.17], [0.25, 0.08], [-0.35, 0.08], [-0.55, 0.2]], 0.015); }, [0, 35, 0]); }
  else { b.box(s, [w - 0.4, 0.3, w - 0.4], [0, H - 0.1, 0], { c: 'rock' }); for (const a of faces) b.at([0, H, 0], () => { for (let i = 0; i < 4; i++) b.box(s, [0.95, 1.1, 0.5], [(i - 1.5) * 1.72, 0.85, w / 2 - 0.1], { c: 'rock' }); b.box(s, [w + 0.3, 0.45, 0.5], [0, 0.15, w / 2 - 0.1], { c: 'rock' }); }, [0, a, 0]); }
  b.wear = undefined; if (lit) { b.light({ type: 'point', pos: [0, by + 1.4, 0], color: '#ffc27a', intensity: 1.6, range: 14, bake: true, realtime: true }); for (const a of faces) b.at([0, 0, 0], () => b.box(b.pal('#333', 0.6, 0.4, { color: '#ffd9a2', k: 6 }), [0.4, 0.08, 0.2], [0, by + 0.5, w / 2 - t - 0.3]), [0, a, 0]); }
}
function lighthouse(b: Build, p: PrefabParams): void {
  const H = num(p, 'height', 22), r0 = 3.2, r1 = 2.0, c = str(p, 'band', '#a8281e'), wh = b.tex('white_plaster_02', { tint: '#f4f1ea' }), rd = b.tex('white_plaster_02', { tint: c }), bands = 5, st = b.tex('rock_wall_08'), iron = b.pal('#2f3336', 0.5, 0.5), on = flag(p, 'on', true), rad = (y: number): number => r1 + (r0 - r1) * (1 - y / H) ** 1.35;
  facadeWear(b, H, 0.9);
  const shaft = (seg: number): void => { for (let i = 0; i < bands; i++) { const a = (H * i) / bands, e = (H * (i + 1)) / bands, prof: P2[] = []; for (let k = 0; k <= 4; k++) { const y = a + ((e - a) * k) / 4; prof.push([rad(y), y]); } b.lathe(i % 2 ? wh : rd, prof, [0, 0, 0], { seg, sharp: 80 }); } };
  b.lod(0, 120, () => shaft(48)); b.lod(120, 1e9, () => shaft(20)); b.lathe(st, [[r0 + 0.9, 0], [r0 + 0.8, 0.8], [r0 + 0.1, 0.95], [r0 - 0.4, 0.95]], [0, 0, 0], { seg: 40 }); b.ccyl('concrete', r0 + 0.8, 0.95, [0, 0.47, 0]); for (let i = 0; i < 4; i++) { const y = 1 + ((H - 1) * (i + 0.5)) / 4; b.ccyl('concrete', rad(y), (H - 1) / 4, [0, y, 0]); }
  b.wear = undefined; const W = new Windows(b);
  for (let i = 0; i < 4; i++) { const y = 3.5 + i * (H - 6) / 4, a = 75 + i * 95; b.at([0, y, 0], () => { const z = rad(y) - 0.06; b.frame(b.pal('#e8e4d8', 0.6), 0.95, 1.35, 0.14, 0.14, [0, 0.6, z], { outer: true }); W.add(0.7, 1.1, [0, 0.6, z + 0.06], 0, { panes: [2, 2], frame: '#3a4548', lit: on, wobble: 0.3 }); }, [0, a, 0]); }
  W.flush(); b.at([0, 0.95, 0], () => { const z = rad(1.5) - 0.05; b.box(b.pal('#e8e4d8', 0.6), [1.5, 2.5, 0.3], [0, 1.2, z], { bevel: 0.03 }); b.at([0, 0, z + 0.16], () => doorLeaf(b, { x: 0, y: 0, w: 1.0, h: 2.15 }, b.pal('#27454f', 0.45), b.pal('#e8e4d8', 0.6), 0, 0)); for (let i = 0; i < 5; i++) b.box(st, [2, 0.19, 0.32], [0, -0.1 - i * 0.19, z + 0.75 + i * 0.3], { c: 'rock' }); }, [0, 0, 0]);
  // gallery and lantern room
  const gr = r1 + 1.0; b.lathe(st, [[r1 - 0.1, H - 0.9], [r1 + 0.25, H - 0.5], [gr, H - 0.1], [gr, H + 0.12], [0, H + 0.12]], [0, 0, 0], { seg: 40 }); b.ccyl('concrete', gr, 0.3, [0, H, 0]); railing(b, iron, [...circle([0, H + 0.12, 0], gr - 0.1, 20, 'y'), [gr - 0.1, H + 0.12, 0]], 1.05, { style: 'bars', gap: 0.16 });
  const ly = H + 0.12, lr = 1.45; b.cyl(b.pal('#e6e2d6', 0.6), lr, 0.9, [0, ly + 0.45, 0], { seg: 24 }); const gl = b.plain({ color: '#9fb0a9', roughness: 0.05, transparent: true, opacity: 0.07, doubleSide: true }); b.shadow(false, () => b.cyl(gl, lr - 0.02, 1.9, [0, ly + 1.85, 0], { seg: 12, caps: 0, flat: true })); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; b.box(iron, [0.05, 1.9, 0.05], [Math.sin(a) * lr, ly + 1.85, Math.cos(a) * lr]); } for (const y of [0.9, 1.85, 2.8]) b.tube(iron, circle([0, ly + y, 0], lr, 24, 'y'), 0.03, { closed: true, seg: 6 }); b.ccyl('glass', lr, 2.9, [0, ly + 1.4, 0]);
  b.lathe(b.pal(c, 0.45, 0.2), [[lr + 0.2, ly + 2.8], [lr + 0.2, ly + 2.9], [lr * 0.8, ly + 3.45], [lr * 0.35, ly + 3.85], [0.12, ly + 3.98], [0.12, ly + 4.2], [0, ly + 4.25]], [0, 0, 0], { seg: 24, sharp: 25 }); b.ccyl('metal', lr, 1.2, [0, ly + 3.4, 0]); b.cyl(iron, 0.02, 1.6, [0, ly + 5, 0], { seg: 6 });
  // rotating lens; the beam itself is only drawn when the lamp is on
  b.node((t, m) => m.makeRotationY(t * 0.9).setPosition(0, ly + 1.75, 0), () => { const brass = b.pal('#a98b46', 0.3, 0.9), lens = b.pal('#cfe0da', 0.05, 0, on ? { color: '#fff0c8', k: 10 } : undefined); b.cyl(brass, 0.4, 0.1, [0, -0.65, 0], { seg: 20 }); b.cyl(brass, 0.35, 0.08, [0, 0.62, 0], { seg: 20 }); for (const s of [0, 180]) b.at([0, 0, 0], () => { for (let i = 0; i < 6; i++) b.tube(b.pal('#cfe0da', 0.05), circle([0, 0, 0.36 - i * 0.01], 0.12 + i * 0.08, 20), 0.03, { closed: true, seg: 6 }); b.sphere(lens, [0.2, 0.2, 0.08], [0, 0, 0.36], { seg: 14 }); }, [0, s, 0]); for (const s of [90, 270]) b.at([0, 0, 0], () => b.box(brass, [0.5, 1.2, 0.03], [0, 0, 0.36]), [0, s, 0]);
    if (on) { const beam = beamMaterial(b); b.shadow(false, () => { for (const s of [1, -1]) b.part({ geometry: beamGeometry(s), material: beam, castShadow: false, receiveShadow: false }); }); } });
  if (on) b.light({ type: 'point', pos: [0, ly + 1.75, 0], color: '#fff0c8', intensity: 3, range: 30, bake: true });
}
let beamMat: THREE.MeshBasicMaterial | undefined;
/** Light in the air: vertex colours fade the cone out, additive so that it vanishes in daylight. */
function beamMaterial(b: Build): THREE.Material { if (!beamMat) { beamMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); beamMat.name = 'light-beam'; beamMat = b.ctx.patch ? b.ctx.patch(beamMat, { triplanar: false }) : beamMat; } return beamMat; }
function beamGeometry(s: number): THREE.BufferGeometry {
  // cones inside each other: every shell adds a little, so the beam is bright in the middle and has no visible border
  const P: number[] = [], C: number[] = [], I: number[] = [], n = 10, len = 70, rings = [0, 0.05, 0.15, 0.35, 0.65, 1], shells = 8;
  for (let h = 1; h <= shells; h++) { const at = P.length / 3; rings.forEach((t, j) => { for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, r = ((0.25 + t * 3.4) * h) / shells, k = (0.03 / shells) * (1 - t) ** 2; P.push(Math.cos(a) * r, Math.sin(a) * r, s * (0.4 + t * len)); C.push(k, k * 0.95, k * 0.8); if (j < rings.length - 1 && i < n) { const q = at + j * (n + 1) + i; I.push(q, q + 1, q + n + 2, q, q + n + 2, q + n + 1); } } }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

const paintSel = (d: string) => pSel('paint', ['Paint', 'Boya'], d, { red: ['Falun red', 'Kırmızı'], yellow: ['Yellow', 'Sarı'], white: ['White', 'Beyaz'], blue: ['Blue', 'Mavi'], green: ['Green', 'Yeşil'], ochre: ['Ochre', 'Toprak'] });
export const houses: PrefabDef[] = [
  def('townhouse', ['Town house', 'Sıra ev'], 'urban', [pNum('floors', ['Floors', 'Kat'], 3, 2, 5), pNum('width', ['Width', 'Genişlik'], 7, 5, 12, 0.5), pSel('style', ['Walls', 'Duvar'], 'plaster', { plaster: ['Plaster', 'Sıva'], brick: ['Brick', 'Tuğla'] }), pColor('color', ['Colour', 'Renk'], '#d9a877'), pSel('roof', ['Roof', 'Çatı'], 'gable', { gable: ['With dormers', 'Çatı pencereli'], low: ['Low', 'Alçak'] }), pLit(), pSeed()], townhouse, ['city']),
  def('corner_shop', ['Corner shop', 'Köşe bakkal'], 'urban', [pColor('color', ['Colour', 'Renk'], '#e6d8bd'), pLit(), pSeed()], cornerShop, ['city']),
  def('harbour_house', ['Harbour house', 'Liman evi'], 'urban', [paintSel('red'), pNum('length', ['Length', 'Uzunluk'], 8, 6, 14, 0.5), pNum('floors', ['Floors', 'Kat'], 2, 1, 3), pLit(), pSeed()], harbourHouse, ['harbour']),
  def('farmhouse', ['Farmhouse', 'Çiftlik evi'], 'urban', [pColor('color', ['Colour', 'Renk'], '#f0e8d8'), pLit(), pSeed()], farmhouse, ['farm']),
  def('barn', ['Barn with open doors', 'Kapıları açık ahır'], 'urban', [pNum('length', ['Length', 'Uzunluk'], 16, 10, 30), pSel('paint', ['Paint', 'Boya'], 'red', { red: ['Red', 'Kırmızı'], grey: ['Weathered', 'Eskimiş'], green: ['Green', 'Yeşil'] }), pLit(), pSeed()], barn, ['farm', 'freestyle']),
  def('log_cabin', ['Log cabin', 'Kütük kulübe'], 'urban', [pLit(), pSeed()], (b, p) => cabin(b, p, false), ['forest']),
  def('alpine_hut', ['Alpine hut in snow', 'Karlı dağ evi'], 'urban', [pNum('snow', ['Snow depth', 'Kar kalınlığı'], 0.5, 0.1, 1, 0.05), pLit(0.6), pSeed()], (b, p) => cabin(b, p, true), ['snow', 'mountain']),
  def('greenhouse', ['Greenhouse', 'Sera'], 'urban', [pNum('length', ['Length', 'Uzunluk'], 12, 6, 36, 1.5), pNum('broken', ['Broken panes', 'Kırık cam'], 0.06, 0, 1, 0.02), pSeed()], greenhouse, ['farm', 'freestyle']),
  def('old_tower', ['Old stone tower', 'Eski taş kule'], 'urban', [pNum('height', ['Height', 'Yükseklik'], 24, 16, 45), pSel('roof', ['Top', 'Tepe'], 'pyramid', { pyramid: ['Slate roof', 'Arduvaz çatı'], battlement: ['Battlements', 'Mazgal'] }), pLit(), pSeed()], oldTower, ['old town', 'freestyle']),
  def('lighthouse', ['Lighthouse', 'Deniz feneri'], 'urban', [pNum('height', ['Height', 'Yükseklik'], 22, 12, 45), pColor('band', ['Bands', 'Şeritler'], '#a8281e'), pBool('on', ['Lamp on', 'Fener yanık'], true), pSeed()], lighthouse, ['harbour', 'freestyle']),
];
