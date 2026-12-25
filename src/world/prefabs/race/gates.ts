// Race gates with the usual league dimensions: 5 ft square, 7 x 6 ft, championship size, stacks, dive towers, hurdles, hoops.
import type { ParamSpec, PrefabDef, PrefabParams, Vec3 } from '../../../core/types';
import { bend, Kit, smooth, type Mat } from './kit';
import { BRANDS, brand, canvasTexture, checker, clothMaterial, hazard, hem, inkOn, logo, shade, text, weather, type Brand } from './print';
import { alu, canvasCloth, coat, foam, pvc, rubber, steel } from './mats';

export const FT = 0.3048;

// ───────────────────────────── Parameters

export const num = (key: string, en: string, tr: string, def: number, min: number, max: number, step = 0.1): ParamSpec => ({ key, label: { en, tr }, type: 'number', default: def, min, max, step });
export const bool = (key: string, en: string, tr: string, def: boolean): ParamSpec => ({ key, label: { en, tr }, type: 'bool', default: def });
export const color = (key: string, en: string, tr: string, def: string): ParamSpec => ({ key, label: { en, tr }, type: 'color', default: def });
export const select = (key: string, en: string, tr: string, def: string, options: [string, string, string][]): ParamSpec => ({ key, label: { en, tr }, type: 'select', default: def, options: options.map(([value, e, t]) => ({ value, label: { en: e, tr: t } })) });
export const sponsor = (def = 'airmode'): ParamSpec => ({ key: 'sponsor', label: { en: 'Print', tr: 'Baskı' }, type: 'select', default: def, options: BRANDS.map((b) => ({ value: b.id, label: { en: b.name, tr: b.name } })) });
export const N = (p: PrefabParams, k: string): number => Number(p[k]);
export const S = (p: PrefabParams, k: string): string => String(p[k]);
export const B = (p: PrefabParams, k: string): boolean => p[k] === true;

const DESIGN = select('design', 'Design', 'Tasarım', 'chevron', [['chevron', 'Chevrons', 'Ok deseni'], ['checker', 'Checkers', 'Damalı'], ['blocks', 'Colour blocks', 'Renk blokları'], ['plain', 'Plain', 'Sade']]);
const printParams = (primary = '#f26a1b', accent = '#14181d', sponsorId = 'airmode'): ParamSpec[] => [
  color('color', 'Colour', 'Renk', primary), color('accent', 'Second colour', 'İkinci renk', accent), sponsor(sponsorId), DESIGN, num('number', 'Gate number (0 = none)', 'Kapı numarası (0 = yok)', 0, 0, 99, 1),
];

// ───────────────────────────── Printed frames

interface Rect { x0: number; y0: number; x1: number; y1: number }
interface Print { color: string; accent: string; sponsor: string; design: string; number: number }
const printOf = (p: PrefabParams): Print => ({ color: S(p, 'color'), accent: S(p, 'accent'), sponsor: S(p, 'sponsor'), design: S(p, 'design'), number: N(p, 'number') });

/** Paints the face of a gate in metres, y down, origin at the top left of `outer`. */
function paintFace(c: CanvasRenderingContext2D, outer: Rect, holes: Rect[], pr: Print): void {
  const W = outer.x1 - outer.x0, H = outer.y1 - outer.y0;
  const X = (x: number) => x - outer.x0, Y = (y: number) => outer.y1 - y;
  const b = brand(pr.sponsor);
  const ink = inkOn(pr.color), ink2 = inkOn(pr.accent);
  c.fillStyle = pr.color; c.fillRect(0, 0, W, H);
  const top = holes.reduce((m, h) => Math.max(m, h.y1), -1e9), left = holes.reduce((m, h) => Math.min(m, h.x0), 1e9), right = holes.reduce((m, h) => Math.max(m, h.x1), -1e9), low = holes.reduce((m, h) => Math.min(m, h.y0), 1e9);
  const sideW = left - outer.x0, topH = outer.y1 - top;
  if (pr.design === 'chevron') {
    // arrows on both sides point into the gate
    for (const s of [0, 1]) {
      c.save();
      if (s) { c.translate(W, 0); c.scale(-1, 1); }
      const step = sideW * 0.9;
      c.fillStyle = pr.accent;
      for (let y = topH + step * 0.7; y < H + step; y += step * 1.15) { c.beginPath(); c.moveTo(0, y - step * 0.5); c.lineTo(sideW * 0.98, y); c.lineTo(0, y + step * 0.5); c.lineTo(0, y + step * 0.16); c.lineTo(sideW * 0.45, y); c.lineTo(0, y - step * 0.16); c.fill(); }
      c.restore();
    }
    c.fillStyle = pr.accent; c.fillRect(0, 0, W, topH);
    c.fillStyle = pr.color; c.fillRect(0, topH * 0.93, W, topH * 0.07);
  } else if (pr.design === 'checker') {
    const s = sideW / 2;
    checker(c, 0, topH, sideW, H - topH, s, pr.accent, pr.color);
    checker(c, W - sideW, topH, sideW, H - topH, s, pr.accent, pr.color);
    c.fillStyle = pr.color; c.fillRect(0, 0, W, topH);
  } else if (pr.design === 'blocks') {
    c.fillStyle = pr.accent;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(W * 0.32, 0); c.lineTo(W * 0.22, topH); c.lineTo(sideW, topH); c.lineTo(sideW, H * 0.62); c.lineTo(0, H * 0.72); c.fill();
    c.beginPath(); c.moveTo(W, H); c.lineTo(W - sideW, H); c.lineTo(W - sideW, H * 0.44); c.lineTo(W, H * 0.34); c.fill();
    c.fillStyle = shade(pr.color, 1.35);
    c.beginPath(); c.moveTo(W * 0.34, 0); c.lineTo(W * 0.39, 0); c.lineTo(W * 0.29, topH); c.lineTo(W * 0.24, topH); c.fill();
  } else {
    c.fillStyle = pr.accent;
    c.fillRect(0, topH * 0.9, W, topH * 0.1);
  }
  // Top banner: name in the middle, number on the right, small names around
  const topInk = pr.design === 'chevron' ? ink2 : ink;
  const midH = Math.min(topH * 0.44, W * 0.12);
  if (topH > 0.12) {
    logo(c, b, W / 2, topH * 0.48, midH, topInk, { tag: topH > 0.3, maxWidth: W * (pr.number ? 0.5 : 0.66) });
    if (pr.number) {
      c.fillStyle = '#f4f3ee'; c.fillRect(W - topH * 1.05, topH * 0.1, topH * 0.92, topH * 0.74);
      c.fillStyle = c.strokeStyle = '#14171b';
      text(c, String(pr.number), W - topH * 0.59, topH * 0.47, topH * 0.5, { align: 'center', weight: 1.35, maxWidth: topH * 0.78 });
    }
  }
  const others = BRANDS.filter((x) => x.id !== b.id);
  if (sideW > 0.16 && pr.design !== 'checker') for (const s of [0, 1]) {
    const x = s ? W - sideW / 2 : sideW / 2;
    const o: Brand = others[(s + b.name.length) % others.length]!;
    c.save();
    c.translate(x, (Y(top) + Y(low)) / 2);
    c.rotate(s ? Math.PI / 2 : -Math.PI / 2);
    const plate = pr.design === 'chevron';
    const lh = sideW * 0.3, lw = Math.min((top - low) * 0.62, 1.15);
    if (plate) { c.fillStyle = '#f3f2ec'; c.fillRect(-lw / 2 - lh * 0.4, -lh * 0.95, lw + lh * 0.8, lh * 1.9); }
    logo(c, o, 0, 0, lh, plate ? '#15181c' : ink, { maxWidth: lw });
    c.restore();
  }
  // Cross panels of stacks
  const sorted = [...holes].sort((p, q) => q.y1 - p.y1);
  for (let i = 0; i + 1 < sorted.length; i++) {
    const y0 = Y(sorted[i]!.y0), y1 = Y(sorted[i + 1]!.y1), h = y1 - y0;
    c.fillStyle = pr.accent; c.fillRect(0, y0, W, h);
    logo(c, others[(i + 3) % others.length]!, W / 2, y0 + h / 2, h * 0.46, ink2, { maxWidth: W * 0.5 });
  }
  weather(c, W, H, 0.55, outer.y0 < 0.4);
  // Welded seams and stitched hems
  for (const h of holes) hem(c, X(h.x0) - 0.045, Y(h.y1) - 0.045, h.x1 - h.x0 + 0.09, h.y1 - h.y0 + 0.09, 0.014);
  hem(c, 0, 0, W, H, 0.05);
  c.fillStyle = 'rgba(0,0,0,0.22)';
  for (const x of [X(left), X(right)]) c.fillRect(x - 0.002, 0, 0.004, H);
  // Eyelets
  for (const x of [0.03, W - 0.03]) for (let y = 0.03; y < H; y += 0.42) { c.fillStyle = '#b9bcbf'; c.beginPath(); c.arc(x, y, 0.011, 0, 7); c.fill(); c.fillStyle = '#222'; c.beginPath(); c.arc(x, y, 0.005, 0, 7); c.fill(); }
}

function faceMaterial(k: Kit, id: string, outer: Rect, holes: Rect[], pr: Print): Mat {
  const W = outer.x1 - outer.x0, H = outer.y1 - outer.y0;
  const key = `${id} ${JSON.stringify([outer, holes, pr])}`;
  const map = canvasTexture(key, W >= H ? 1024 : Math.round((1024 * W) / H / 4) * 4, W >= H ? Math.round((1024 * H) / W / 4) * 4 : 1024, W, H, (c) => paintFace(c, outer, holes, pr));
  return clothMaterial(k.ctx, key, map, [W, H]);
}

/** Pillow of fabric over a pipe frame: rounded sleeves on the edges, tensioned folds between them. */
export function panel(k: Kit, mat: Mat, r: Rect, outer: Rect, o: { tube?: number; folds?: number; solid?: boolean } = {}): void {
  const R = o.tube ?? 0.021;
  const w = r.x1 - r.x0, h = r.y1 - r.y0;
  const fold = (o.folds ?? 1) * 0.0075;
  const seed = r.x0 * 3.1 + r.y0 * 1.7;
  const axis = (len: number, inner: number): number[] => {
    if (k.detail === 2) return [0, len];
    const e = k.detail === 0 ? [0, 0.25, 0.75, 1.5, 3] : [0, 0.8];
    const a = e.map((x) => x * R).filter((x) => x < len / 2);
    const m: number[] = [];
    const n = k.detail === 0 ? inner : 0;
    for (let i = 1; i <= n; i++) m.push(3 * R + ((len - 6 * R) * i) / (n + 1));
    return [...a, ...m.filter((x) => x > a[a.length - 1]! && x < len - a[a.length - 1]!), ...a.map((x) => len - x).reverse()];
  };
  const xs = axis(w, Math.max(2, Math.round(w / 0.13))), ys = axis(h, Math.max(2, Math.round(h / 0.14)));
  const edge = (d: number): number => (d < R ? Math.sqrt(Math.max(0, R * R - (R - d) * (R - d))) : 0.005 + (R - 0.005) * (1 - smooth(R, 3.2 * R, d)));
  const z = (x: number, y: number, s: number): number => {
    const d = Math.min(x, w - x, y, h - y);
    if (k.detail === 2) return s * 0.012;
    const inside = smooth(R, 0.12, d);
    const f = fold * inside * (Math.sin(x * 11 + y * 4.3 + seed) + 0.7 * Math.sin(y * 13.7 - x * 6.1 + seed * 2) + 0.5 * Math.sin((x + y) * 23 + seed));
    return s * edge(d) + f;
  };
  const W = outer.x1 - outer.x0, H = outer.y1 - outer.y0;
  for (const s of [1, -1]) {
    // The back side is printed as well, mirrored so that it reads correctly
    k.grid(mat, xs, ys, (x, y) => [r.x0 + x, r.y0 + y, z(x, y, s)], (x, y) => { const u = (r.x0 + x - outer.x0) / W; return [s > 0 ? u : 1 - u, (r.y0 + y - outer.y0) / H]; }, s < 0,
      (x, y) => [0, 0.45 * smooth(R, 0.15, Math.min(x, w - x, y, h - y))], seed);
  }
  if (k.detail === 0 && o.solid !== false) k.solidBox('fabric', [w, h, R * 2], [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0]);
}

/** Sand bag lying over a pipe foot. */
export function sandbag(k: Kit, pos: Vec3, yaw: number, size = 1): void {
  k.at(pos, yaw, () => {
    const m = canvasCloth(k.ctx, '#4d4a3c');
    const hx = 0.21 * size, hz = 0.12 * size, hy = 0.055 * size;
    for (const s of [1, -1]) k.cloth(m, 12, 9, (u, v) => {
      const a = u * 2 - 1, b = v * 2 - 1;
      const e = Math.pow(Math.max(0, (1 - Math.pow(Math.abs(a), 3.2)) * (1 - Math.pow(Math.abs(b), 3.2))), 0.45);
      const lump = 1 + 0.16 * Math.sin(a * 5 + b * 3) + 0.09 * Math.sin(a * 11 - b * 8);
      // sags over the pipe
      const y = hy + s * hy * e * (s > 0 ? lump : 0.95) + 0.02 * size * Math.exp(-((a * 4) ** 2));
      return [a * hx * (1 + 0.05 * Math.sin(b * 6)), y, -b * hz * (1 + 0.05 * Math.cos(a * 5))];
    }, { flip: s < 0, uv: [0, 0, 0.5, 0.3] });
    if (k.detail === 0) { k.box(coat(k.ctx, '#2b2a26', { rough: 0.9 }), [0.07, 0.012, 0.03], [hx + 0.02, hy, 0], 0.004); k.solidBox('fabric', [hx * 2, hy * 2, hz * 2], [0, hy, 0]); }
  });
}

/** Foot of an upright: tee, pipe along the direction of flight, end caps, bag. */
function foot(k: Kit, x: number, r: number, bag: number): void {
  const m = pvc(k.ctx);
  const fit = coat(k.ctx, '#dcdad2', { rough: 0.35 });
  const L = 0.46;
  k.rod(m, [x, r, -L], [x, r, L], r, 12);
  if (k.detail < 2) {
    k.rod(fit, [x, r, -0.045], [x, r, 0.045], r * 1.28, 14);
    k.rod(fit, [x, r, 0], [x, r + 0.055, 0], r * 1.28, 14);
    for (const s of [-1, 1]) k.rod(fit, [x, r, s * (L - 0.035)], [x, r, s * (L + 0.006)], r * 1.22, 14);
  }
  if (k.detail === 0) k.solidRod('plastic', [x, r, -L], [x, r, L], r);
  if (bag) sandbag(k, [x, r * 1.2, bag * 0.27], 90 + bag * 9);
}

interface Stack { w: number; heights: number[]; side: number; top: number; cross: number; raise: number; pr: Print; id: string }
/** Fabric gate with one or more openings on top of each other. */
function fabricGate(k: Kit, g: Stack): void {
  const R = 0.021;
  const holes: Rect[] = [];
  let y = g.raise;
  g.heights.forEach((h, i) => { holes.push({ x0: -g.w / 2, x1: g.w / 2, y0: y, y1: y + h }); y += h + (i + 1 < g.heights.length ? g.cross : 0); });
  const bottom = g.raise > 0.3 ? g.raise - 0.14 : g.raise + 0.07;
  const outer: Rect = { x0: -g.w / 2 - g.side, x1: g.w / 2 + g.side, y0: bottom, y1: y + g.top };
  const face = faceMaterial(k, g.id, outer, holes, g.pr);
  k.lods(() => {
    const topY = holes[holes.length - 1]!.y1;
    panel(k, face, { x0: outer.x0, x1: -g.w / 2, y0: bottom, y1: topY }, outer);
    panel(k, face, { x0: g.w / 2, x1: outer.x1, y0: bottom, y1: topY }, outer);
    panel(k, face, { x0: outer.x0, x1: outer.x1, y0: topY, y1: outer.y1 }, outer);
    for (let i = 0; i + 1 < holes.length; i++) panel(k, face, { x0: -g.w / 2, x1: g.w / 2, y0: holes[i]!.y1, y1: holes[i + 1]!.y0 }, outer);
    if (g.raise > 0.3) panel(k, face, { x0: -g.w / 2, x1: g.w / 2, y0: bottom, y1: g.raise }, outer, { folds: 0 });
    const xs = [outer.x0 + R, -g.w / 2 - R, g.w / 2 + R, outer.x1 - R];
    if (g.raise > 0.3) legs(k, outer, bottom);
    else {
      const m = pvc(k.ctx);
      for (const x of xs) k.rod(m, [x, R, 0], [x, bottom + 0.05, 0], 0.0167, 12);
      foot(k, xs[0]!, 0.0167, 1);
      foot(k, xs[3]!, 0.0167, -1);
      if (k.detail < 2) {
        // bottom rails between the uprights keep the frame square, taped to the ground
        for (const s of [0, 2]) k.rod(m, [xs[s]!, 0.0167, 0], [xs[s + 1]!, 0.0167, 0], 0.0167, 10);
        k.rod(m, [xs[1]!, 0.0167, 0], [xs[2]!, 0.0167, 0], 0.0167, 10);
        if (k.detail === 0) k.solidRod('plastic', [xs[1]!, 0.0167, 0], [xs[2]!, 0.0167, 0], 0.0167);
      }
    }
    if (outer.y1 > 2.6) guys(k, outer);
  }, 18, 60);
  for (const h of holes) k.opening([0, (h.y0 + h.y1) / 2, 0], [g.w, h.y1 - h.y0]);
}
/** Steel legs under raised gates. */
function legs(k: Kit, outer: Rect, bottom: number): void {
  const m = steel(k.ctx);
  for (const s of [-1, 1]) {
    const x = s * (outer.x1 - 0.024), xi = s * (outer.x1 - 0.3);
    for (const q of [x, xi]) { k.rod(m, [q, 0.01, 0], [q, bottom + 0.06, 0], 0.024, 12); if (k.detail === 0) k.solidRod('metal', [q, 0, 0], [q, bottom, 0], 0.024); }
    for (let y = 0.35; y + 0.5 < bottom; y += 0.7) { k.rod(m, [x, y, 0], [xi, y + 0.45, 0], 0.013, 8); k.rod(m, [x, y, 0], [xi, y, 0], 0.013, 8); }
    k.box(m, [0.46, 0.012, 0.6], [(x + xi) / 2, 0.006, 0], 0.003);
    for (const z of [-1, 1]) { k.rod(m, [x, Math.min(1.1, bottom * 0.7), 0], [x, 0.02, z * 0.55], 0.014, 8); if (k.detail === 0) k.solidRod('metal', [x, Math.min(1.1, bottom * 0.7), 0], [x, 0.02, z * 0.55], 0.014); }
    sandbag(k, [(x + xi) / 2, 0.012, 0.2], 90, 1.05);
    sandbag(k, [(x + xi) / 2, 0.012, -0.2], 84, 1.05);
  }
}
/** Guy ropes with pegs for tall gates. */
function guys(k: Kit, outer: Rect): void {
  if (k.detail === 2) return;
  const rope = coat(k.ctx, '#d9d44b', { rough: 0.85 });
  const peg = steel(k.ctx);
  for (const s of [-1, 1]) for (const z of [-1, 1]) {
    const x = s * (outer.x1 - 0.03), h = outer.y1 - 0.05;
    const e: Vec3 = [x + s * h * 0.22, 0.03, z * h * 0.42];
    k.noShadow(() => k.rod(rope, [x, h, 0], e, 0.0028, 5, { caps: false }));
    k.rod(peg, [e[0] - s * 0.01, 0.07, e[2] - z * 0.02], [e[0] + s * 0.02, -0.05, e[2] + z * 0.04], 0.005, 6);
  }
}

// ───────────────────────────── Pipe gates

function tape(k: Kit, a: Vec3, dir: Vec3, len: number, r: number, m: Mat): void {
  if (k.detail < 2) k.rod(m, a, [a[0] + dir[0] * len, a[1] + dir[1] * len, a[2] + dir[2] * len], r * 1.05, 12, { caps: false });
}
/** Bare PVC frame with fittings and coloured tape. */
function pipeGate(k: Kit, w: number, heights: number[], raise: number, colorTape: string, accent: string, pr: Print): void {
  const r = 0.0167;
  const m = pvc(k.ctx);
  const total = raise + heights.reduce((a, h) => a + h + 2 * r, 0);
  const x = w / 2 + r;
  const sign = pr.number > 0 || pr.sponsor !== 'airmode' || pr.design !== 'plain';
  const label = sign ? stripMaterial(k, w * 0.86, 0.2, pr) : null;
  k.lods(() => {
    const fit = coat(k.ctx, '#d8d6ce', { rough: 0.33 });
    const t1 = coat(k.ctx, colorTape, { rough: 0.38 }), t2 = coat(k.ctx, accent, { rough: 0.38 });
    const top = total - r;
    k.tube(m, k.detail < 2 ? bend([[-x, 0.02, 0], [-x, top, 0], [x, top, 0], [x, 0.02, 0]], 0.035, 3) : [[-x, 0, 0], [-x, top, 0], [x, top, 0], [x, 0, 0]], r, { radial: 12 });
    let y = raise;
    const bars = [raise > 0.05 ? raise - r : r];
    for (const h of heights) { y += h + 2 * r; bars.push(y - r); }
    for (const b of bars.slice(0, -1)) k.rod(m, [-x, b, 0], [x, b, 0], r, 12);
    if (k.detail < 2) for (const s of [-1, 1]) {
      // elbows and tees
      k.tube(fit, bend([[s * x, top - 0.075, 0], [s * x, top, 0], [s * (x - 0.075), top, 0]], 0.034, 3), r * 1.27, { radial: 14 });
      for (const b of bars.slice(0, -1)) { k.rod(fit, [s * x, b - 0.045, 0], [s * x, b + 0.045, 0], r * 1.27, 14); k.rod(fit, [s * x, b, 0], [s * (x - 0.05), b, 0], r * 1.27, 14); }
      tape(k, [s * x, top - 0.36, 0], [0, 1, 0], 0.26, r, t1);
      tape(k, [s * (x - 0.36), top, 0], [s, 0, 0], 0.26, r, t1);
      for (let q = raise + 0.3; q < top - 0.55; q += 0.42) tape(k, [s * x, q, 0], [0, 1, 0], 0.16, r, q % 0.84 < 0.42 ? t2 : t1);
      if (k.detail === 0) k.rod(fit, [s * x, total * 0.52 - 0.03, 0], [s * x, total * 0.52 + 0.03, 0], r * 1.2, 14);
    }
    for (const s of [-1, 1]) { foot(k, s * x, r, 0); k.rod(m, [s * x, raise * 0.3 + 0.3, 0], [s * x, r, 0.34], r * 0.85, 10); }
    if (label) {
      const yy = top - r - 0.02;
      for (const s of [1, -1]) k.at([0, yy, s * (r + 0.004)], s > 0 ? 0 : 180, () => k.cloth(label, 10, 3, (u, v) => [(u - 0.5) * w * 0.86, (v - 1) * 0.2 + r, 0.006 * Math.sin(u * 9) * (1 - v)], { wind: (_u, v) => [0, 0.5 * (1 - v)] }));
      if (k.detail === 0) for (const s of [-0.38, 0, 0.38]) k.box(coat(k.ctx, '#17181a', { rough: 0.5 }), [0.012, 0.05, r * 2 + 0.014], [s * w, yy + 0.002, 0], 0.002);
    }
    if (k.detail === 0) {
      k.solidRod('plastic', [-x, 0, 0], [-x, total, 0], r);
      k.solidRod('plastic', [x, 0, 0], [x, total, 0], r);
      for (const b of bars) k.solidRod('plastic', [-x, b, 0], [x, b, 0], r);
    }
  }, 16, 50);
  let y = raise;
  for (const h of heights) { k.opening([0, y + h / 2, 0], [w, h]); y += h + 2 * r; }
}
function stripMaterial(k: Kit, w: number, h: number, pr: Print): Mat {
  const key = `strip ${w.toFixed(2)} ${JSON.stringify(pr)}`;
  return clothMaterial(k.ctx, key, canvasTexture(key, 1024, 160, w, h, (c) => {
    c.fillStyle = pr.color; c.fillRect(0, 0, w, h);
    if (pr.design === 'checker') { checker(c, 0, 0, h, h, h / 4, pr.accent, '#f2f1ec'); checker(c, w - h, 0, h, h, h / 4, pr.accent, '#f2f1ec'); }
    else if (pr.design !== 'plain') { hazard(c, 0, 0, h, h, h * 0.25, pr.accent, pr.color); hazard(c, w - h, 0, h, h, h * 0.25, pr.accent, pr.color, -1); }
    logo(c, brand(pr.sponsor), w / 2, h / 2, h * 0.44, inkOn(pr.color), { maxWidth: w * 0.6 });
    if (pr.number) { c.fillStyle = '#f4f3ee'; c.fillRect(w - h * 1.05, h * 0.08, h * 0.97, h * 0.84); c.strokeStyle = '#14171b'; text(c, String(pr.number), w - h * 0.56, h / 2, h * 0.56, { align: 'center', maxWidth: h * 0.8 }); }
    weather(c, w, h, 0.4, false);
    hem(c, 0, 0, w, h, 0.012);
  }), [w, h]);
}

const RAISE = num('raise', 'Height above ground (m)', 'Yerden yükseklik (m)', 0, 0, 12, 0.05);

export const GATES: PrefabDef[] = [
  {
    id: 'gate_5ft', name: { en: 'Square gate 5 ft', tr: 'Kare kapı 1,5 m' }, category: 'gate', tags: ['gate', 'race', 'pvc'],
    params: [select('style', 'Construction', 'Yapı', 'fabric', [['fabric', 'Printed fabric', 'Baskılı kumaş'], ['pvc', 'Bare PVC pipe', 'Çıplak PVC boru']]), ...printParams(), RAISE],
    build(ctx, p) {
      const k = new Kit(ctx);
      const w = 5 * FT;
      if (S(p, 'style') === 'pvc') pipeGate(k, w, [w], N(p, 'raise'), S(p, 'color'), S(p, 'accent'), printOf(p));
      else fabricGate(k, { id: '5ft', w, heights: [w], side: 0.3, top: 0.38, cross: 0.2, raise: N(p, 'raise'), pr: printOf(p) });
      return k.finish();
    },
  },
  {
    id: 'gate_7x6', name: { en: 'Gate 7 x 6 ft', tr: 'Kapı 2,1 x 1,8 m' }, category: 'gate', tags: ['gate', 'race'],
    params: [...printParams('#12459c', '#f2f1ec', 'nordprop'), RAISE],
    build(ctx, p) { const k = new Kit(ctx); fabricGate(k, { id: '7x6', w: 7 * FT, heights: [6 * FT], side: 0.36, top: 0.46, cross: 0.2, raise: N(p, 'raise'), pr: printOf(p) }); return k.finish(); },
  },
  {
    id: 'gate_champ', name: { en: 'Championship gate', tr: 'Şampiyona kapısı' }, category: 'gate', tags: ['gate', 'race', 'large'],
    params: [...printParams('#c8202f', '#101418', 'signal9'), num('width', 'Opening width (m)', 'Açıklık genişliği (m)', 3.05, 2, 5, 0.05), num('height', 'Opening height (m)', 'Açıklık yüksekliği (m)', 2.13, 1.5, 4, 0.05), RAISE],
    build(ctx, p) { const k = new Kit(ctx); fabricGate(k, { id: 'champ', w: N(p, 'width'), heights: [N(p, 'height')], side: 0.62, top: 0.78, cross: 0.3, raise: N(p, 'raise'), pr: printOf(p) }); return k.finish(); },
  },
  {
    id: 'gate_double', name: { en: 'Double stack', tr: 'Çift katlı kapı' }, category: 'gate', tags: ['gate', 'race', 'stack'],
    params: [select('style', 'Construction', 'Yapı', 'fabric', [['fabric', 'Printed fabric', 'Baskılı kumaş'], ['pvc', 'Bare PVC pipe', 'Çıplak PVC boru']]), ...printParams('#0c5f4c', '#f2f1ec', 'volterra')],
    build(ctx, p) {
      const k = new Kit(ctx);
      const w = 5 * FT;
      if (S(p, 'style') === 'pvc') pipeGate(k, w, [w, w], 0, S(p, 'color'), S(p, 'accent'), printOf(p));
      else fabricGate(k, { id: 'double', w, heights: [w, w], side: 0.3, top: 0.36, cross: 0.22, raise: 0, pr: printOf(p) });
      return k.finish();
    },
  },
  {
    id: 'gate_ladder', name: { en: 'Ladder', tr: 'Merdiven kapı' }, category: 'gate', tags: ['gate', 'race', 'stack'],
    params: [num('levels', 'Levels', 'Kat sayısı', 3, 2, 5, 1), select('style', 'Construction', 'Yapı', 'fabric', [['fabric', 'Printed fabric', 'Baskılı kumaş'], ['pvc', 'Bare PVC pipe', 'Çıplak PVC boru']]), ...printParams('#7a1f6e', '#f2f1ec', 'gyrello')],
    build(ctx, p) {
      const k = new Kit(ctx);
      const w = 5 * FT, h = Array.from({ length: Math.round(N(p, 'levels')) }, () => w);
      if (S(p, 'style') === 'pvc') pipeGate(k, w, h, 0, S(p, 'color'), S(p, 'accent'), printOf(p));
      else fabricGate(k, { id: 'ladder', w, heights: h, side: 0.3, top: 0.36, cross: 0.22, raise: 0, pr: printOf(p) });
      return k.finish();
    },
  },
  {
    id: 'gate_dive', name: { en: 'Dive / launch gate', tr: 'Dalış / fırlama kapısı' }, category: 'gate', tags: ['gate', 'race', 'dive'],
    params: [num('height', 'Height of the top opening (m)', 'Üst açıklığın yüksekliği (m)', 2.2, 1.9, 4, 0.1), ...printParams('#ffd21f', '#101418', 'kestrix')],
    build(ctx, p) { return tower(new Kit(ctx), N(p, 'height'), printOf(p)); },
  },
  {
    id: 'gate_tower_dive', name: { en: 'Dive tower', tr: 'Dalış kulesi' }, category: 'gate', tags: ['gate', 'race', 'dive', 'tall'],
    params: [num('height', 'Height (m)', 'Yükseklik (m)', 6.1, 4, 14, 0.1), ...printParams('#f26a1b', '#101418', 'halyard')],
    build(ctx, p) { return tower(new Kit(ctx), N(p, 'height'), printOf(p)); },
  },
  {
    id: 'gate_hurdle', name: { en: 'Hurdle', tr: 'Engel (üstten geçiş)' }, category: 'gate', tags: ['gate', 'race'],
    params: [num('height', 'Bar height (m)', 'Bar yüksekliği (m)', 0.76, 0.3, 3, 0.02), num('width', 'Width (m)', 'Genişlik (m)', 2.44, 1.2, 6, 0.02), color('color', 'Colour', 'Renk', '#e9ecef'), color('accent', 'Second colour', 'İkinci renk', '#c8202f'), sponsor('poyraz')],
    build(ctx, p) {
      const k = new Kit(ctx);
      const h = N(p, 'height'), w = N(p, 'width'), x = w / 2;
      const pr: Print = { color: S(p, 'color'), accent: S(p, 'accent'), sponsor: S(p, 'sponsor'), design: 'hurdle', number: 0 };
      const outer: Rect = { x0: -x, x1: x, y0: Math.max(0.06, h - 0.62), y1: h };
      const H = outer.y1 - outer.y0;
      const key = `hurdle ${JSON.stringify([w, h, pr])}`;
      const mat = clothMaterial(ctx, key, canvasTexture(key, 1024, Math.max(64, Math.round((1024 * H) / w / 4) * 4), w, H, (c) => {
        c.fillStyle = pr.color; c.fillRect(0, 0, w, H);
        hazard(c, 0, 0, w, 0.11, 0.12, pr.accent, '#f3f2ec');
        hazard(c, 0, 0, 0.36, H, 0.12, pr.accent, '#f3f2ec'); hazard(c, w - 0.36, 0, 0.36, H, 0.12, pr.accent, '#f3f2ec', -1);
        logo(c, brand(pr.sponsor), w / 2, 0.11 + (H - 0.11) / 2, Math.min(H * 0.36, 0.2), inkOn(pr.color), { tag: H > 0.4, maxWidth: w - 0.9 });
        weather(c, w, H, 0.6, outer.y0 < 0.3);
        hem(c, 0, 0, w, H, 0.03);
      }), [w, H]);
      k.lods(() => {
        const m = pvc(ctx);
        panel(k, mat, outer, outer, { tube: 0.02 });
        for (const s of [-1, 1]) { k.rod(m, [s * (x - 0.02), 0.02, 0], [s * (x - 0.02), outer.y0 + 0.05, 0], 0.0167); foot(k, s * (x - 0.02), 0.0167, s); }
      }, 18, 60);
      k.opening([0, h + 0.9, 0], [w, 1.8]);
      return k.finish();
    },
  },
  {
    id: 'gate_hoop', name: { en: 'Hoop', tr: 'Çember' }, category: 'gate', tags: ['gate', 'race', 'freestyle'],
    params: [num('diameter', 'Inner diameter (m)', 'İç çap (m)', 1.6, 0.8, 6, 0.1), num('height', 'Centre height (m)', 'Merkez yüksekliği (m)', 1.5, 0.6, 15, 0.1), color('color', 'Colour', 'Renk', '#f2c21a'), color('accent', 'Second colour', 'İkinci renk', '#1a1c1f')],
    build(ctx, p) {
      const k = new Kit(ctx);
      const d = N(p, 'diameter'), cy = Math.max(N(p, 'height'), d / 2 + 0.12);
      hoop(k, d / 2, cy, S(p, 'color'), S(p, 'accent'), Math.min(0.05, 0.03 + d * 0.006));
      return k.finish();
    },
  },
  {
    id: 'gate_whoop_hoop', name: { en: 'Whoop hoop 60 cm', tr: 'Whoop çemberi 60 cm' }, category: 'gate', tags: ['gate', 'whoop', 'indoor'],
    params: [num('diameter', 'Inner diameter (m)', 'İç çap (m)', 0.6, 0.35, 1, 0.05), num('height', 'Centre height (m)', 'Merkez yüksekliği (m)', 0.5, 0.25, 2.2, 0.05), color('color', 'Colour', 'Renk', '#e8443a'), color('accent', 'Second colour', 'İkinci renk', '#f4f2ea')],
    build(ctx, p) {
      const k = new Kit(ctx);
      const R = N(p, 'diameter') / 2, cy = Math.max(N(p, 'height'), R + 0.05);
      const r = 0.012;
      k.lods(() => {
        const a = foam(ctx, S(p, 'color')), b = foam(ctx, S(p, 'accent'));
        k.at([0, cy, 0], null, () => {
          const n = 12, rr = R + r;
          for (let i = 0; i < n; i++) k.torus(i % 2 ? a : b, rr, r, k.detail ? 24 / n + 2 : 48 / n + 1, 10, (Math.PI * 2) / n, (i / n) * Math.PI * 2);
        });
        const st = coat(ctx, '#1c1e21', { rough: 0.45 });
        const yb = cy - R - r * 2;
        if (yb > 0.02) k.rod(st, [0, 0.01, 0], [0, yb + 0.004, 0], 0.006, 10);
        k.box(st, [0.03, 0.03, 0.03], [0, Math.max(0.03, yb), 0], 0.004);
        k.lathe(st, [[0, 0], [0.095, 0], [0.1, 0.004], [0.098, 0.009], [0.03, 0.016], [0.012, 0.03], [0, 0.03]], 24);
      }, 5, 15);
      const pts = ring(R + r, cy, 16);
      k.solidPath('foam', pts, r, true);
      k.solidRod('plastic', [0, 0, 0], [0, cy - R - r, 0], 0.006);
      k.solidRod('plastic', [0, 0, 0], [0, 0.012, 0], 0.1);
      k.opening([0, cy, 0], [R * 1.82, R * 1.82]);
      return k.finish();
    },
  },
  {
    id: 'gate_whoop_arch', name: { en: 'Whoop arch', tr: 'Whoop kemeri' }, category: 'gate', tags: ['gate', 'whoop', 'indoor'],
    params: [num('width', 'Width (m)', 'Genişlik (m)', 0.65, 0.4, 1.5, 0.05), num('height', 'Height (m)', 'Yükseklik (m)', 0.6, 0.4, 1.5, 0.05), color('color', 'Colour', 'Renk', '#2f8fe0'), color('accent', 'Second colour', 'İkinci renk', '#f4f2ea')],
    build(ctx, p) {
      const k = new Kit(ctx);
      const w = N(p, 'width'), h = N(p, 'height'), r = 0.03; // a pool noodle
      const R = w / 2 + r, side = Math.max(0.02, h + r - R);
      const pts: Vec3[] = [];
      const n = 32;
      if (side > 0.05) pts.push([-R, 0, 0]);
      for (let i = 0; i <= n; i++) { const a = Math.PI - (i / n) * Math.PI; pts.push([Math.cos(a) * R, side + Math.sin(a) * Math.min(R, h + r), 0]); }
      if (side > 0.05) pts.push([R, 0, 0]);
      k.lods(() => {
        const a = foam(ctx, S(p, 'color')), b = coat(ctx, S(p, 'accent'), { rough: 0.35 });
        k.tube(a, k.detail === 0 ? pts : pts.filter((_, i) => i % (k.detail * 2) === 0 || i === pts.length - 1), r, { radial: 14, uv: 0.3 });
        if (k.detail < 2) for (let i = 3; i < pts.length - 3; i += 7) k.tube(b, [pts[i]!, mid(pts[i]!, pts[i + 1]!, 0.9)], r * 1.02, { radial: 14, caps: false });
        for (const s of [-1, 1]) k.box(coat(ctx, '#3a3d41', { rough: 0.8 }), [0.16, 0.022, 0.2], [s * R, 0.011, 0], 0.006);
      }, 5, 15);
      k.solidPath('foam', pts.filter((_, i) => i % 4 === 0 || i === pts.length - 1), r);
      for (const s of [-1, 1]) k.solidBox('wood', [0.16, 0.022, 0.2], [s * R, 0.011, 0]);
      k.opening([0, h / 2, 0], [w, h]);
      return k.finish();
    },
  },
];

const mid = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const ring = (R: number, cy: number, n: number): Vec3[] => Array.from({ length: n }, (_, i): Vec3 => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * R, cy + Math.sin(a) * R, 0]; });

function hoop(k: Kit, R: number, cy: number, c1: string, c2: string, r: number): void {
  k.lods(() => {
    const a = foam(k.ctx, c1), b = foam(k.ctx, c2);
    const n = Math.max(8, Math.round((R * 2 * Math.PI) / 0.5 / 2) * 2);
    k.at([0, cy, 0], null, () => {
      for (let i = 0; i < n; i++) k.torus(i % 2 ? a : b, R + r, r, Math.max(2, Math.round(72 / n)) * [1, 1, 1][k.detail]!, 14, (Math.PI * 2) / n - 0.006, (i / n) * Math.PI * 2);
      if (k.detail === 0) k.torus(rubber(k.ctx), R + r, r * 0.9, 48, 8);
    });
    const m = steel(k.ctx);
    // forked stand
    const y0 = cy - (R + r) * 0.82, x0 = (R + r) * 0.57;
    for (const s of [-1, 1]) k.rod(m, [s * x0, y0, 0], [s * Math.min(x0, 0.35), 0.03, 0], 0.017, 10);
    for (const s of [-1, 1]) { k.rod(m, [s * Math.min(x0, 0.35), 0.02, -0.5], [s * Math.min(x0, 0.35), 0.02, 0.5], 0.017, 10); }
    k.rod(m, [-Math.min(x0, 0.35), 0.02, 0], [Math.min(x0, 0.35), 0.02, 0], 0.017, 10);
    sandbag(k, [0, 0.03, 0.3], 4, 1);
    if (cy > 2.4) for (const s of [-1, 1]) k.rod(m, [0, y0 * 0.6, 0], [0, 0.02, s * 0.5], 0.012, 8);
  }, 18, 60);
  k.solidPath('foam', ring(R + r, cy, 20), r, true);
  const y0 = cy - (R + r) * 0.82, x0 = (R + r) * 0.57;
  for (const s of [-1, 1]) k.solidRod('metal', [s * x0, y0, 0], [s * Math.min(x0, 0.35), 0.03, 0], 0.017);
  k.opening([0, cy, 0], [R * 1.85, R * 1.85]);
}

/** Square shaft: open on top, way out at the bottom of the front. Openings: 0 dive in, 1 leave at the front, 2 enter at the front, 3 launch out of the top. */
function tower(k: Kit, H: number, pr: Print) {
  const w = 5 * FT, side = 0.26, x = w / 2;
  const exit = Math.min(w, H - 0.35);
  const outer: Rect = { x0: -x - side, x1: x + side, y0: 0.07, y1: H };
  const hole: Rect = { x0: -x, x1: x, y0: 0.05, y1: exit };
  const front = faceMaterial(k, 'dive-front', outer, [hole], pr);
  const lid: Rect = { x0: -x - side, x1: x + side, y0: -x - side, y1: x + side };
  const top = faceMaterial(k, 'dive-top', lid, [{ x0: -x, x1: x, y0: -x, y1: x }], { ...pr, number: 0, design: pr.design === 'chevron' ? 'blocks' : pr.design });
  const wall: Rect = { x0: -x, x1: x, y0: 0.07, y1: H - 0.02 };
  const walls = wallMaterial(k, wall, pr);
  k.lods(() => {
    const m = H > 3 ? steel(k.ctx) : pvc(k.ctx);
    const r = H > 3 ? 0.024 : 0.0167;
    // front with the exit
    k.at([0, 0, x], null, () => {
      panel(k, front, { x0: outer.x0, x1: -x, y0: outer.y0, y1: exit }, outer);
      panel(k, front, { x0: x, x1: outer.x1, y0: outer.y0, y1: exit }, outer);
      panel(k, front, { x0: outer.x0, x1: outer.x1, y0: exit, y1: H }, outer);
      foot(k, outer.x0 + r, 0.0167, 1);
      foot(k, outer.x1 - r, 0.0167, 1);
    });
    // the other three walls: mesh fabric
    for (const [px, pz, yaw] of [[0, -x, 180], [-x, 0, -90], [x, 0, 90]] as const) k.at([px, 0, pz], yaw, () => panel(k, walls, wall, wall, { folds: 0.8 }));
    // frame around the top opening
    k.at([0, H, 0], [-90, 0, 0], () => {
      panel(k, top, { x0: lid.x0, x1: lid.x1, y0: x, y1: lid.y1 }, lid);
      panel(k, top, { x0: lid.x0, x1: lid.x1, y0: lid.y0, y1: -x }, lid);
      panel(k, top, { x0: lid.x0, x1: -x, y0: -x, y1: x }, lid);
      panel(k, top, { x0: x, x1: lid.x1, y0: -x, y1: x }, lid);
    });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      k.rod(m, [sx * (x + 0.035), 0, sz * (x + 0.035)], [sx * (x + 0.035), H, sz * (x + 0.035)], r, 10);
      if (k.detail === 0) k.solidRod(H > 3 ? 'metal' : 'plastic', [sx * (x + 0.035), 0, sz * (x + 0.035)], [sx * (x + 0.035), H, sz * (x + 0.035)], r);
      k.rod(m, [sx * (x + side - 0.03), H, sz * (x + side - 0.03)], [sx * (x + 0.035), H - 0.5, sz * (x + 0.035)], r * 0.7, 8);
      if (H > 3) { k.rod(m, [sx * (x + 0.035), H * 0.45, sz * (x + 0.035)], [sx * (x + H * 0.16), 0.02, sz * (x + H * 0.16)], r * 0.8, 8); if (k.detail < 2) { k.box(m, [0.18, 0.01, 0.18], [sx * (x + H * 0.16), 0.005, sz * (x + H * 0.16)], 0.002); sandbag(k, [sx * (x + H * 0.16), 0.01, sz * (x + H * 0.16)], sx * sz * 45); } }
    }
    // the rungs sit between the printed chevrons and below the logo, see wallMaterial
    for (let y = H - 1.37; y > exit + 0.1; y -= 1.4) for (const s of [-1, 1]) { k.rod(m, [-x - 0.035, y, s * (x + 0.035)], [x + 0.035, y, s * (x + 0.035)], r * 0.8, 8); k.rod(m, [s * (x + 0.035), y, -x - 0.035], [s * (x + 0.035), y, x + 0.035], r * 0.8, 8); }
  }, 20, 70);
  k.opening([0, H, 0], [w, w], [-90, 0, 0]);
  k.opening([0, exit / 2, x], [w, exit], [0, 180, 0]);
  k.opening([0, exit / 2, x], [w, exit]);
  k.opening([0, H, 0], [w, w], [90, 0, 0]);
  return k.finish();
}
function wallMaterial(k: Kit, r: Rect, pr: Print): Mat {
  const w = r.x1 - r.x0, h = r.y1 - r.y0;
  const key = `wall ${JSON.stringify([r, pr.color, pr.accent, pr.sponsor])}`;
  return clothMaterial(k.ctx, key, canvasTexture(key, w > h ? 512 : Math.max(64, Math.round((1024 * w) / h / 4) * 4), w > h ? Math.max(64, Math.round((512 * h) / w / 4) * 4) : 1024, w, h, (c) => {
    c.fillStyle = pr.accent; c.fillRect(0, 0, w, h);
    c.fillStyle = pr.color;
    for (let y = 0.2; y < h; y += 1.4) { c.beginPath(); c.moveTo(0.12, y + 0.5); c.lineTo(w / 2, y); c.lineTo(w - 0.12, y + 0.5); c.lineTo(w - 0.12, y + 0.78); c.lineTo(w / 2, y + 0.28); c.lineTo(0.12, y + 0.78); c.fill(); }
    logo(c, brand(pr.sponsor), w / 2, Math.min(h - 0.4, 1.15), 0.17, inkOn(pr.accent), { maxWidth: w * 0.8 });
    weather(c, w, h, 0.6);
    hem(c, 0, 0, w, h, 0.03);
  }), [w, h]);
}
export { alu, foot, tape, type Print, type Rect };
