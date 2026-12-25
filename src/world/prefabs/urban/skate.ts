// Skate park pieces. Every transition is a true circle arc with steel coping, so surfing them with a quad feels like the real thing.
import type { PrefabDef, PrefabParams } from '../../../core/types';
import type { SurfaceMaterial } from '../../../sim/gen';
import { arcPts, flag, num, str, type Build, type P2, type P3, type Surf } from './lib/build';
import { def, pBool, pNum, pSeed, pSel } from './lib/def';
import { railing } from './lib/facade';
import { stone } from './lib/stone';
import { ceramic } from '../indoor/lib/ceramic';
import type { AtlasDraw } from './lib/atlas';

interface Skin { ride: Surf; body: Surf; steel: Surf; mat: SurfaceMaterial; wood: boolean; frame: Surf }
const skin = (b: Build, p: PrefabParams): Skin => {
  const wood = str(p, 'surface', 'concrete') === 'wood';
  return { wood, ride: wood ? b.tuv('plywood', { tint: '#d9c3a0' }) : b.tex('concrete_wall_001', { variation: 0.6, tint: '#e9e7e2' }), body: wood ? b.tuv('plywood', { tint: '#a88f6d' }) : b.tex('concrete_wall_008', { tint: '#d9d6cf' }), steel: b.pal('#8f9395', 0.52, 0.7), frame: b.timber('#d8c096'), mat: wood ? 'wood' : 'concrete' };
};
/** Transition from the flat (0, 0) up to (x, h) with radius R. */
export const transition = (h: number, R: number, n: number): P2[] => { const a1 = Math.acos(Math.max(-1, 1 - h / R)); return Array.from({ length: n + 1 }, (_, i): P2 => { const a = (a1 * i) / n; return [R * Math.sin(a), R - R * Math.cos(a)]; }); };

/** Straight ramp across x (width w), riding from z = 0 towards -z. Returns the depth of the curved part. */
function quarter(b: Build, s: Skin, h: number, R: number, w: number, deck: number, o: { coping?: boolean; plate?: boolean; back?: boolean; sides?: boolean; n?: number } = {}): number {
  const n = o.n ?? 12, T = transition(h, R, n), X = T[n][0];
  b.grid(s.ride, Math.max(1, Math.round(w / 2)), n, (u, v) => { const t = T[Math.round(v * n)]; return [(u - 0.5) * w, t[1], -t[0]]; }, { uv: (u, v) => [u * w, (v * n * R * Math.acos(1 - h / R)) / n] });
  if (o.plate !== false) b.grid(s.steel, 1, 2, (u, v) => { const t = transition(Math.min(h, 0.05), R, 2)[Math.round(v * 2)]; return [(u - 0.5) * w, t[1] + 0.004, -t[0] + 0.12 * (1 - v)]; });
  if (o.coping !== false) b.tube(s.steel, [[-w / 2, h + 0.004, -X], [w / 2, h + 0.004, -X]], 0.03, { seg: 12, c: 'metal' });
  if (deck > 0) b.quad(s.ride, [-w / 2, h, -X], [w / 2, h, -X], [w / 2, h, -X - deck], [-w / 2, h, -X - deck]);
  if (o.sides !== false) {
    const poly: P2[] = [...T.map(([x, y]): P2 => [x, y]), ...(deck > 0 ? [[X + deck, h] as P2] : []), [X + deck, 0]];
    for (const sg of [-1, 1]) b.at([(sg * w) / 2, 0, 0], () => b.extrude(s.body, poly, 0.024, [0, 0, 0], { caps: 3 }), [0, 90, 0]);
  }
  if (o.back !== false) {
    if (s.wood) { // open frame: studs, rails and the underside of the deck
      const zb = -X - deck, m = Math.max(1, Math.round(w / 0.6)); for (let i = 0; i <= m; i++) b.box(s.frame, [0.045, h - 0.02, 0.095], [-w / 2 + 0.03 + ((w - 0.06) * i) / m, h / 2 - 0.01, zb + 0.05]);
      for (const y of [0.05, h * 0.5, h - 0.05]) b.box(s.frame, [w, 0.095, 0.045], [0, y, zb + 0.12]); b.quad(s.body, [-w / 2, h - 0.02, -X - deck], [w / 2, h - 0.02, -X - deck], [w / 2, h - 0.02, -X], [-w / 2, h - 0.02, -X]);
    } else b.quad(s.body, [w / 2, 0, -X - deck], [-w / 2, 0, -X - deck], [-w / 2, h, -X - deck], [w / 2, h, -X - deck]);
  }
  b.cmesh(s.mat, (m) => {
    const f = m.pal('#fff'), t = transition(h, R, 8);
    for (let i = 0; i < 8; i++) m.quad(f, [-w / 2, t[i][1], -t[i][0]], [w / 2, t[i][1], -t[i][0]], [w / 2, t[i + 1][1], -t[i + 1][0]], [-w / 2, t[i + 1][1], -t[i + 1][0]]);
    if (deck > 0) m.quad(f, [-w / 2, h, -X], [w / 2, h, -X], [w / 2, h, -X - deck], [-w / 2, h, -X - deck]);
    m.quad(f, [w / 2, 0, -X - deck], [-w / 2, 0, -X - deck], [-w / 2, h, -X - deck], [w / 2, h, -X - deck]);
    const side: P2[] = [...t, [X + deck, h], [X + deck, 0]]; for (const sg of [-1, 1]) m.at([(sg * w) / 2, 0, 0], () => m.extrude(f, side, 0.02), [0, 90, 0]);
  });
  return X;
}
const guard = (b: Build, w: number, y: number, z: number): void => railing(b, b.pal('#4a5054', 0.5, 0.6), [[-w / 2 + 0.05, y, z], [w / 2 - 0.05, y, z]], 1.05, { style: 'rails', r: 0.022 });

function quarterPipe(b: Build, p: PrefabParams): void {
  const h = num(p, 'height', 1.8), w = num(p, 'width', 5), s = skin(b, p), d = 1.5, X = Math.sqrt(Math.max(0.01, 2 * num(p, 'radius', 2.4) * h - h * h));
  b.at([0, 0, (X + d) / 2], () => { const x = quarter(b, s, h, Math.max(h, num(p, 'radius', 2.4)), w, d); if (flag(p, 'rail', true)) guard(b, w, h, -x - d + 0.08); });
}
function halfPipe(b: Build, p: PrefabParams): void {
  const h = num(p, 'height', 2.6), w = num(p, 'width', 8), flat = num(p, 'flat', 3), s = skin(b, p), R = Math.max(h, num(p, 'radius', 2.6));
  for (const r of [0, 180]) b.at([0, 0, 0], () => b.at([0, 0, -flat / 2], () => { const x = quarter(b, s, h, R, w, 1.6, { plate: false, n: 16 }); if (flag(p, 'rail', true)) guard(b, w, h, -x - 1.52); }), [0, r, 0]);
  b.box(s.ride, [w, 0.03, flat], [0, 0, 0], { skip: 'y' }); b.cbox(s.mat, [w, 0.1, flat], [0, -0.035, 0]);
}
function spine(b: Build, p: PrefabParams): void {
  const h = num(p, 'height', 1.6), w = num(p, 'width', 5), s = skin(b, p), R = Math.max(h, 2.3), X = Math.sqrt(2 * R * h - h * h);
  for (const r of [0, 180]) b.at([0, 0, 0], () => b.at([0, 0, X + 0.1], () => quarter(b, s, h, R, w, 0.1, { back: false })), [0, r, 0]);
}
function bank(b: Build, s: Surf, w: number, d: number, h: number, run: number): void { // flat topped pyramid
  const a = w / 2, c = d / 2, A = a - run, C = c - run, q = (x0: P3, x1: P3, x2: P3, x3: P3): void => b.quad(s, x0, x1, x2, x3);
  q([-a, 0, c], [a, 0, c], [A, h, C], [-A, h, C]); q([a, 0, -c], [-a, 0, -c], [-A, h, -C], [A, h, -C]); q([a, 0, c], [a, 0, -c], [A, h, -C], [A, h, C]); q([-a, 0, -c], [-a, 0, c], [-A, h, C], [-A, h, -C]); q([-A, h, C], [A, h, C], [A, h, -C], [-A, h, -C]);
}
function ledge(b: Build, s: Skin, l: number, h: number, d: number, granite = false): void {
  b.box(granite ? stone(b, '#8b8884', 'granite') : s.body, [d, h, l], [0, h / 2, 0], { bevel: 0.012, c: 'concrete' });
  for (const sg of [-1, 1]) { b.box(s.steel, [0.045, 0.006, l + 0.004], [sg * (d / 2 - 0.021), h + 0.001, 0]); b.box(s.steel, [0.006, 0.045, l + 0.004], [sg * (d / 2 + 0.001), h - 0.02, 0]); }
}
function funbox(b: Build, p: PrefabParams): void {
  const w = num(p, 'width', 5), l = num(p, 'length', 8), h = num(p, 'height', 0.75), s = skin(b, p), run = h * 2.6;
  bank(b, s.ride, w, l, h, run); b.cmesh(s.mat, (m) => bank(m, m.pal('#fff'), w, l, h, run));
  b.at([w / 2 - run - 0.45, h, 0], () => ledge(b, s, l - 2 * run - 0.1, 0.35, 0.5));
  rail(b, s.steel, [[-w / 2 + run + 0.5, 0, l / 2 - 0.4], [-w / 2 + run + 0.5, h, l / 2 - run], [-w / 2 + run + 0.5, h, -l / 2 + run], [-w / 2 + run + 0.5, 0, -l / 2 + 0.4]], 0.42, true);
}
const SQUARE: P2[] = [[-0.03, -0.03], [0.03, -0.03], [0.03, 0.03], [-0.03, 0.03]];
/** Round or square handrail along ground points, with posts. */
function rail(b: Build, s: Surf, ground: P3[], h: number, square: boolean): void {
  const top = ground.map(([x, y, z]): P3 => [x, y + h, z]);
  if (square) { b.sweep(s, SQUARE, top, { caps: true }); for (let i = 0; i + 1 < top.length; i++) b.cbar('metal', top[i], top[i + 1], 0.03); }
  else b.tube(s, top, 0.028, { seg: 12, c: 'metal' });
  for (let i = 0; i < top.length; i++) { const g = ground[i]; const post = (q: P3): void => { b.cyl(s, 0.022, h, [q[0], q[1] + h / 2, q[2]], { seg: 10, c: 'metal' }); b.box(s, [0.14, 0.008, 0.14], [q[0], q[1] + 0.004, q[2]]); }; post(g); const c = ground[i + 1]; if (c && Math.hypot(c[0] - g[0], c[2] - g[2]) > 3) post([(g[0] + c[0]) / 2, (g[1] + c[1]) / 2, (g[2] + c[2]) / 2]); }
}
function railPrefab(b: Build, p: PrefabParams): void {
  const l = num(p, 'length', 4), h = num(p, 'height', 0.4), k = str(p, 'kind', 'flat'), sq = flag(p, 'square', false), s = str(p, 'color', 'steel') === 'steel' ? b.pal('#9ba0a3', 0.26, 0.95) : b.pal('#b3352b', 0.4, 0.2);
  if (k === 'rainbow') { const pts = arcPts(0, 0, 1, 0, 180, 24).map(([x, y]): P3 => [0, 0.05 + y * h * 2.4, (x * l) / 2]); b.tube(s, pts, 0.03, { seg: 12, c: 'metal' }); for (const z of [-l / 2, l / 2]) b.box(s, [0.3, 0.01, 0.3], [0, 0.005, z]); b.opening([0, h * 1.1, 0], [l * 0.7, h * 1.8], [0, 90, 0]); return; }
  const hi = h + (k === 'flat' ? 0 : 0.7), posts = (z: number, y: number): void => { b.cyl(s, 0.024, y, [0, y / 2, z], { seg: 10, c: 'metal' }); b.box(s, [0.16, 0.008, 0.16], [0, 0.004, z]); };
  const top: P3[] = k === 'flat' ? [[0, h, l / 2], [0, h, -l / 2]] : k === 'down' ? [[0, hi, l / 2], [0, h, -l / 2]] : [[0, hi, l / 2], [0, hi, l / 6], [0, h, -l / 6], [0, h, -l / 2]];
  const y = (z: number): number => { for (let i = 0; i + 1 < top.length; i++) if (z <= top[i][2] + 1e-6 && z >= top[i + 1][2] - 1e-6) return top[i][1] + ((top[i + 1][1] - top[i][1]) * (top[i][2] - z)) / (top[i][2] - top[i + 1][2]); return h; };
  const d: P3[] = [[0, y(l / 2) - 0.25, l / 2], ...top, [0, h - 0.25, -l / 2]];
  if (sq) b.sweep(s, SQUARE, top, { caps: true }); else b.tube(s, d, 0.03, { seg: 12 });
  for (let i = 0; i + 1 < top.length; i++) b.cbar('metal', top[i], top[i + 1], 0.03);
  const n = Math.max(2, Math.round(l / 2) + 1); for (let i = 0; i < n; i++) { const z = l / 2 - 0.25 - ((l - 0.5) * i) / (n - 1); posts(z, y(z) - 0.02); }
}
function ledgePrefab(b: Build, p: PrefabParams): void { ledge(b, skin(b, p), num(p, 'length', 3), num(p, 'height', 0.45), num(p, 'depth', 0.7), str(p, 'surface', 'concrete') === 'granite'); }
function stairs(b: Build, p: PrefabParams): void {
  const n = num(p, 'steps', 6), w = num(p, 'width', 5), s = skin(b, p), rise = 0.16, run = 0.34, H = n * rise, L = n * run, top = 2.4, x = w / 2;
  b.at([0, 0, -L / 2 - 0.2], () => {
    for (let i = 0; i < n; i++) {
      const y1 = H - i * rise, y0 = y1 - rise, z = i * run;
      b.quad(s.ride, [-x, y0, z], [x, y0, z], [x, y1, z], [-x, y1, z], { tone: 0.94 }); if (i < n - 1) { b.quad(s.ride, [-x, y0, z + run], [x, y0, z + run], [x, y0, z], [-x, y0, z]); b.cbox('concrete', [w, y0, run], [0, y0 / 2, z + run / 2]); }
      b.box(b.pal('#c9a227', 0.7), [w, 0.012, 0.03], [0, y1 - 0.004, z - 0.012]);
    }
    b.cbox('concrete', [w + 1, H, top], [0, H / 2, -top / 2]);
  });
  b.at([0, 0, -L / 2 - 0.2], () => {
    b.box(s.ride, [w + 1, H, top], [0, H / 2, -top / 2], { skip: 'yZ' });
    for (const sg of [-1, 1]) { const poly: P2[] = [[0, 0], [L + 0.35, 0], [L + 0.35, 0.34], [0, H + 0.34], [-0.6, H + 0.34], [-0.6, 0]]; b.at([sg * (w / 2 + 0.25), 0, 0], () => { b.extrude(s.body, poly, 0.5, [0, 0, 0], { bevel: 0.012 }); b.cmesh('concrete', (m) => m.extrude(m.pal('#fff'), poly, 0.5)); for (const e of [-0.23, 0.23]) b.tube(s.steel, [[-0.6, H + 0.342, e], [0, H + 0.342, e], [L + 0.35, 0.342, e]], 0.012, { seg: 6 }); }, [0, -90, 0]); }
    rail(b, s.steel, [[0, H, -0.45], [0, H, 0], [0, 0.02, L], [0, 0, L + 0.5]], 0.78, false);
  });
}

function bowl(b: Build, p: PrefabParams): void {
  const W = num(p, 'width', 12), D = num(p, 'length', 9), h = num(p, 'depth', 1.8), s = skin(b, p), R = Math.max(h, 2.1), n = 12, T = transition(h, R, n), X = T[n][0], rc = Math.max(X + 0.4, Math.min(num(p, 'corner', 3), Math.min(W, D) / 2 - 0.05)), deck = 1.7;
  // outline of the lip, counter-clockwise from above, with the inward direction
  const out: { p: P2; n: P2 }[] = [], seg = 9, ax = W / 2 - rc, az = D / 2 - rc;
  for (const [cx, cz, a0] of [[ax, az, 0], [-ax, az, 90], [-ax, -az, 180], [ax, -az, 270]]) for (let i = 0; i <= seg; i++) { const a = ((a0 + (90 * i) / seg) * Math.PI) / 180; out.push({ p: [cx + Math.cos(a) * rc, cz + Math.sin(a) * rc], n: [-Math.cos(a), -Math.sin(a)] }); }
  const ring = [...out, out[0]], m = ring.length - 1, len = ring.map((_, i) => (i ? Math.hypot(ring[i].p[0] - ring[i - 1].p[0], ring[i].p[1] - ring[i - 1].p[1]) : 0)); for (let i = 1; i <= m; i++) len[i] += len[i - 1];
  const at = (i: number, j: number, N: number, t: P2[]): P3 => { const q = ring[i], [x, y] = t[N - j]; return [q.p[0] + q.n[0] * (X - x), y, q.p[1] + q.n[1] * (X - x)]; };
  const basin = (g: Build, f: Surf, N: number, t: P2[]): void => {
    g.grid(f, m, N, (u, v) => at(m - Math.round(u * m), Math.round(v * N), N, t), { closedU: true, uv: (u, v) => [len[m - Math.round(u * m)], v * N * 0.3] });
    const fl = ring.slice(0, m).map((q): P2 => [q.p[0] + q.n[0] * X, -(q.p[1] + q.n[1] * X)]); g.extrude(f, fl, 0.02, [0, -0.01 + 0.012, 0], { rot: [-90, 0, 0], caps: 2 });
  };
  basin(b, s.ride, n, T); b.cmesh('concrete', (g) => basin(g, g.pal('#fff'), 6, transition(h, R, 6)));
  b.tube(s.steel, ring.slice(0, m).filter((_, i) => i === 0 || len[i] - len[i - 1] > 1e-3).map((q): P3 => [q.p[0], h + 0.004, q.p[1]]), 0.03, { seg: 10, closed: true, c: 'metal' });
  // tiles under the coping, like a pool
  b.grid(ceramic(b, '#5f9fb8', 'mosaic'), m, 1, (u, v) => { const q = ring[m - Math.round(u * m)], y = h - 0.03 - v * 0.17, x = Math.sqrt(Math.max(0, 2 * R * y - y * y)); return [q.p[0] + q.n[0] * (X - x + 0.004), y, q.p[1] + q.n[1] * (X - x + 0.004)]; }, { closedU: true });
  const o2: P2[] = [[-W / 2 - deck, -D / 2 - deck], [W / 2 + deck, -D / 2 - deck], [W / 2 + deck, D / 2 + deck], [-W / 2 - deck, D / 2 + deck]], hole = ring.slice(0, m).map((q): P2 => [q.p[0], -q.p[1]]);
  b.extrude(s.ride, o2, h, [0, h / 2, 0], { rot: [-90, 0, 0], holes: [hole], caps: 2, edge: s.body }); b.cmesh('concrete', (g) => g.extrude(g.pal('#fff'), o2, h, [0, h / 2, 0], { rot: [-90, 0, 0], holes: [hole], caps: 2 }));
  // steps and guard rail on the outside
  const st = Math.round(h / 0.18); for (let i = 0; i < st; i++) b.box(s.body, [1.6, h - (i * h) / st - 0.01, 0.3], [W / 2 - 1, (h - (i * h) / st) / 2 - 0.005 - h / st / 2, D / 2 + deck + 0.15 + i * 0.3], { c: 'concrete' });
  const g = b.pal('#4a5054', 0.5, 0.6), e = [W / 2 + deck - 0.08, D / 2 + deck - 0.08]; railing(b, g, [[W / 2 - 1.9, h, e[1]], [-e[0], h, e[1]], [-e[0], h, -e[1]], [e[0], h, -e[1]], [e[0], h, e[1]], [W / 2 - 0.1, h, e[1]]], 1.05, { style: 'rails', r: 0.022 });
}

const TAGS: { bg: string; ink: string[]; word: string }[] = [
  { bg: '#1d6f8a', ink: ['#f4e04d', '#ef5b9c', '#101418'], word: 'LOOP' }, { bg: '#cf4a2e', ink: ['#fff3dc', '#24224a', '#14110f'], word: 'GRAVITY' }, { bg: '#3b2a63', ink: ['#64e0c3', '#f28f3b', '#0f0c18'], word: 'AIRTIME' }, { bg: '#e2a92b', ink: ['#1b6b57', '#f6f1e4', '#211b10'], word: 'KESTREL' }, { bg: '#247a4d', ink: ['#f7d6e3', '#2d2f86', '#0d1a12'], word: 'FLOW' }, { bg: '#c9c4ba', ink: ['#d8342f', '#1f1f24', '#1f1f24'], word: 'SEND IT' },
];
/** Spray painted mural: fat outlined letters over soft shapes, drips, small tags. */
export const graffiti = (k: number): AtlasDraw => (g, w, h) => {
  const t = TAGS[k % TAGS.length]; let s = 17 + k * 91; const r = (): number => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  g.fillStyle = '#a9a59c'; g.fillRect(0, 0, w, h); g.fillStyle = t.bg; g.globalAlpha = 0.93; g.beginPath(); g.moveTo(0, h * 0.12); for (let i = 0; i <= 12; i++) g.lineTo((w * i) / 12, h * (0.06 + 0.07 * r())); g.lineTo(w, h * 0.94); for (let i = 12; i >= 0; i--) g.lineTo((w * i) / 12, h * (0.93 + 0.05 * r())); g.fill();
  for (let i = 0; i < 9; i++) { g.globalAlpha = 0.22 + r() * 0.3; g.fillStyle = t.ink[i % 2]; g.beginPath(); g.ellipse(r() * w, r() * h, h * (0.1 + r() * 0.3), h * (0.08 + r() * 0.2), r() * 3, 0, 7); g.fill(); }
  g.globalAlpha = 1; const px = Math.min(h * 0.62, (w * 1.35) / t.word.length); g.font = `900 ${px}px Impact, "Arial Black", sans-serif`; g.lineJoin = 'round';
  const L = [...t.word], adv = L.map((c) => g.measureText(c).width * 1.02), x = (w - adv.reduce((a, c) => a + c, 0)) / 2;
  const letters = (f: (c: string) => void): void => { let q = x; s = 5 + k; L.forEach((c, i) => { g.save(); g.translate(q + adv[i] / 2, h * 0.52 + (r() - 0.5) * h * 0.08); g.rotate((r() - 0.5) * 0.22); g.transform(1, 0, -0.12, 1.12, 0, 0); f(c); g.restore(); q += adv[i]; }); };
  letters((c) => { g.strokeStyle = t.ink[2]; g.lineWidth = px * 0.24; g.strokeText(c, px * 0.05, px * 0.06); }); letters((c) => { g.strokeStyle = '#f5f2ea'; g.lineWidth = px * 0.15; g.strokeText(c, 0, 0); g.strokeStyle = t.ink[2]; g.lineWidth = px * 0.07; g.strokeText(c, 0, 0); });
  letters((c) => { const gr = g.createLinearGradient(0, -px * 0.45, 0, px * 0.45); gr.addColorStop(0, t.ink[0]); gr.addColorStop(1, t.ink[1]); g.fillStyle = gr; g.fillText(c, 0, 0); g.globalAlpha = 0.6; g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(-px * 0.14, -px * 0.27, px * 0.07, px * 0.03, -0.5, 0, 7); g.fill(); g.globalAlpha = 1; });
  for (let i = 0; i < 16; i++) { const dx = r() * w, dl = h * (0.05 + r() * 0.2), y = h * (0.62 + r() * 0.15); g.globalAlpha = 0.75; g.fillStyle = t.ink[i % 3]; g.fillRect(dx, y, 3, dl); g.beginPath(); g.arc(dx + 1.5, y + dl, 3, 0, 7); g.fill(); } g.globalAlpha = 0.8;
  g.font = `italic 700 ${h * 0.09}px "Comic Sans MS", cursive`; g.fillStyle = t.ink[2]; for (const [wd, X, Y] of [['quad crew', 0.1, 0.9], ['06', 0.93, 0.15], ['never land', 0.82, 0.91]] as [string, number, number][]) { g.save(); g.translate(w * X, h * Y); g.rotate(-0.08); g.fillText(wd, 0, 0); g.restore(); }
  g.globalAlpha = 0.16; g.fillStyle = '#6d675c'; for (let i = 0; i < 500; i++) g.fillRect(r() * w, r() * h, 1 + r() * 5, 1 + r() * 4); g.globalAlpha = 1;
};
function graffitiWall(b: Build, p: PrefabParams): void {
  const l = num(p, 'length', 8), h = num(p, 'height', 2.8), k = num(p, 'art', 0), c = b.tex('concrete_wall_008', { tint: '#d3cfc6' }), n = Math.max(1, Math.round(l / 8)), art = (i: number): Surf => b.art(`graf${(k + i) % 6}`, 960, 330, graffiti((k + i) % 6));
  b.box(c, [l, h, 0.24], [0, h / 2, 0], { bevel: 0.015, c: 'concrete' }); b.box(c, [l + 0.1, 0.07, 0.34], [0, h + 0.03, 0], { bevel: 0.015 });
  b.shadow(false, () => { for (const r of flag(p, 'both', true) ? [0, 180] : [0]) b.at([0, 0, 0], () => { for (let i = 0; i < n; i++) b.plane(art(i + (r ? 3 : 0)), l / n, h - 0.02, [-l / 2 + ((i + 0.5) * l) / n, h / 2, 0.1225]); }, [0, r, 0]); });
}

function plaza(b: Build, p: PrefabParams): void {
  const s = skin(b, p), W = 34, D = 22, slab = b.tex('concrete_wall_001', { variation: 0.6, tint: '#d5d3ce' }), j = b.pal('#5f5d58', 0.9);
  b.grid(slab, 8, 6, (u, v) => [(u - 0.5) * W, 0.06, (0.5 - v) * D]); b.box(s.body, [W, 0.9, D], [0, -0.391, 0], { skip: 'yY', bevel: 0 }); b.cbox('concrete', [W, 0.8, D], [0, -0.34, 0]);
  b.shadow(false, () => { for (let x = -W / 2 + 4.25; x < W / 2; x += 4.25) b.box(j, [0.012, 0.004, D], [x, 0.0605, 0]); for (let z = -D / 2 + 3.67; z < D / 2; z += 3.67) b.box(j, [W, 0.004, 0.012], [0, 0.0605, z]); });
  b.at([0, 0.06, 0], () => {
    b.at([-9, 0, -D / 2 + 3.4], () => quarterPipe(b, { ...p, height: 2.2, width: 12, radius: 2.6, rail: true }));
    b.at([6.5, 0, -D / 2 + 2.6], () => quarterPipe(b, { ...p, height: 1.5, width: 9, radius: 2.4, rail: true }));
    b.at([W / 2 - 3, 0, 1], () => quarterPipe(b, { ...p, height: 1.8, width: 11, radius: 2.4, rail: true }), [0, -90, 0]);
    b.at([-1, 0, 0.6], () => funbox(b, { ...p, width: 5.4, length: 9, height: 0.8 }), [0, 90, 0]);
    b.at([-W / 2 + 4.2, 0, 1.5], () => stairs(b, { ...p, steps: 6, width: 4 }), [0, 90, 0]);
    b.at([7.5, 0, 5.8], () => ledge(b, s, 4, 0.45, 0.7), [0, 70, 0]); b.at([1.5, 0, 7.4], () => railPrefab(b, { length: 5, height: 0.38, kind: 'flat' }), [0, 90, 0]); b.at([-6, 0, 7.6], () => ledge(b, s, 3, 0.3, 1.4), [0, 90, 0]);
    b.at([0, 0, D / 2 - 0.4], () => graffitiWall(b, { length: 16, height: 2.6, art: num(p, 'seed', 1), both: true }));
  });
}

const surface = () => pSel('surface', ['Surface', 'Yüzey'], 'concrete', { concrete: ['Concrete', 'Beton'], wood: ['Plywood', 'Kontrplak'] }), P = ['skate', 'park', 'leisure'];
export const skate: PrefabDef[] = [
  def('skate_quarter', ['Quarter pipe', 'Çeyrek rampa'], 'structure', [pNum('height', ['Height', 'Yükseklik'], 1.8, 0.5, 4, 0.1), pNum('radius', ['Radius', 'Yarıçap'], 2.4, 1, 5, 0.1), pNum('width', ['Width', 'Genişlik'], 5, 1.5, 16, 0.5), surface(), pBool('rail', ['Guard rail', 'Korkuluk'], true)], quarterPipe, P),
  def('skate_halfpipe', ['Half pipe', 'Yarım boru'], 'structure', [pNum('height', ['Height', 'Yükseklik'], 2.6, 1, 5, 0.1), pNum('radius', ['Radius', 'Yarıçap'], 2.6, 1, 6, 0.1), pNum('flat', ['Flat bottom', 'Düz taban'], 3, 0, 8, 0.5), pNum('width', ['Width', 'Genişlik'], 8, 2, 20, 0.5), surface(), pBool('rail', ['Guard rail', 'Korkuluk'], true)], halfPipe, P),
  def('skate_spine', ['Spine', 'Sırt rampa'], 'structure', [pNum('height', ['Height', 'Yükseklik'], 1.6, 0.6, 3, 0.1), pNum('width', ['Width', 'Genişlik'], 5, 1.5, 12, 0.5), surface()], spine, P),
  def('skate_funbox', ['Funbox', 'Funbox'], 'structure', [pNum('height', ['Height', 'Yükseklik'], 0.75, 0.3, 1.2, 0.05), pNum('width', ['Width', 'Genişlik'], 5, 5, 10, 0.5), pNum('length', ['Length', 'Uzunluk'], 8, 7, 16, 0.5), surface()], funbox, P),
  def('skate_bowl', ['Bowl', 'Havuz rampa'], 'structure', [pNum('width', ['Width', 'Genişlik'], 12, 7, 24, 0.5), pNum('length', ['Length', 'Uzunluk'], 9, 7, 24, 0.5), pNum('depth', ['Depth', 'Derinlik'], 1.8, 1, 3, 0.1), pNum('corner', ['Corner radius', 'Köşe yarıçapı'], 3, 2.4, 8, 0.1)], bowl, P),
  def('skate_rail', ['Grind rail', 'Kaykay rayı'], 'structure', [pSel('kind', ['Kind', 'Tür'], 'flat', { flat: ['Flat', 'Düz'], down: ['Down', 'İnişli'], kinked: ['Kinked', 'Kırıklı'], rainbow: ['Rainbow', 'Gökkuşağı'] }), pNum('length', ['Length', 'Uzunluk'], 4, 1.5, 10, 0.5), pNum('height', ['Height', 'Yükseklik'], 0.4, 0.2, 1, 0.05), pBool('square', ['Square tube', 'Kare profil'], false), pSel('color', ['Colour', 'Renk'], 'steel', { steel: ['Bare steel', 'Çelik'], red: ['Red', 'Kırmızı'] })], railPrefab, P),
  def('skate_ledge', ['Ledge', 'Kenar bloğu'], 'structure', [pNum('length', ['Length', 'Uzunluk'], 3, 1, 10, 0.5), pNum('height', ['Height', 'Yükseklik'], 0.45, 0.2, 1, 0.05), pNum('depth', ['Depth', 'Derinlik'], 0.7, 0.3, 3, 0.1), pSel('surface', ['Surface', 'Yüzey'], 'concrete', { concrete: ['Concrete', 'Beton'], granite: ['Terrazzo', 'Terrazzo'] })], ledgePrefab, P),
  def('skate_stairs', ['Stair set', 'Kaykay merdiveni'], 'structure', [pNum('steps', ['Steps', 'Basamak'], 6, 2, 16), pNum('width', ['Width', 'Genişlik'], 5, 2, 10, 0.5), surface()], stairs, P),
  def('skate_plaza', ['Skate plaza', 'Kaykay meydanı'], 'structure', [surface(), pSeed()], plaza, P),
  def('graffiti_wall', ['Graffiti wall', 'Grafiti duvarı'], 'structure', [pNum('length', ['Length', 'Uzunluk'], 8, 2, 32, 1), pNum('height', ['Height', 'Yükseklik'], 2.8, 1, 5, 0.1), pNum('art', ['Artwork', 'Resim'], 0, 0, 5), pBool('both', ['Both sides', 'İki yüz'], true)], graffitiWall, P),
];
