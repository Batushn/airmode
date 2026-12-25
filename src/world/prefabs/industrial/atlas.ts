// Hand made canvas textures of the industrial kit: one atlas with dirt, rust runs, cracks, graffiti, signs and line markings, so that all
// decals of a map are a single draw call. Nothing here comes from a photo or a brand: the tags are drawn from stroke skeletons.

/** Atlas is square with this many pixels per side. Cells are [x, y, w, h] in pixels from the top left. */
export const ATLAS = 2048;
export const CELLS = {
  streak0: [0, 0, 256, 512], streak1: [256, 0, 256, 512], rust0: [512, 0, 256, 512], rust1: [768, 0, 256, 512],
  spall0: [1024, 0, 256, 256], spall1: [1024, 256, 256, 256], crack0: [1280, 0, 256, 512], stain0: [1536, 0, 256, 256], soot: [1536, 256, 256, 256], leak: [1792, 0, 256, 512],
  moss: [0, 512, 1024, 256], grime: [1024, 512, 1024, 256],
  danger: [0, 768, 128, 128], voltage: [128, 768, 128, 128], helmet: [256, 768, 128, 128], noentry: [384, 768, 128, 128], fragile: [512, 768, 128, 128], exit: [640, 768, 128, 128], flame: [768, 768, 128, 128], speed: [896, 768, 128, 128],
  n1: [0, 896, 128, 128], n2: [128, 896, 128, 128], n3: [256, 896, 128, 128], n4: [384, 896, 128, 128], n5: [512, 896, 128, 128], n6: [640, 896, 128, 128], arrow: [768, 896, 128, 128], park: [896, 896, 128, 128],
  logo0: [1024, 768, 512, 128], logo1: [1536, 768, 512, 128], logo2: [1024, 896, 512, 128], logo3: [1536, 896, 512, 128],
  graf0: [0, 1024, 1024, 512], graf1: [1024, 1024, 1024, 512], graf2: [0, 1536, 1024, 512],
  tag0: [1024, 1536, 256, 256], tag1: [1280, 1536, 256, 256], tag2: [1536, 1536, 256, 256], tag3: [1024, 1792, 256, 256], tag4: [1280, 1792, 256, 256], tag5: [1536, 1792, 256, 256],
  hazard: [1792, 1536, 256, 64], line: [1792, 1600, 256, 32], tyre: [1792, 1632, 256, 64], code0: [1792, 1696, 256, 48], code1: [1792, 1744, 256, 48], code2: [1792, 1792, 256, 48], code3: [1792, 1840, 256, 48], plate: [1792, 1888, 256, 64], vent: [1792, 1952, 256, 96],
} satisfies Record<string, [number, number, number, number]>;
export type Cell = keyof typeof CELLS;

type G = CanvasRenderingContext2D;
type Rnd = () => number;

export function mulberry(seed: number): Rnd {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function cell(g: G, c: Cell, f: (w: number, h: number) => void): void {
  const [x, y, w, h] = CELLS[c];
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.translate(x, y);
  f(w, h);
  g.restore();
}

/** Multiplies the alpha of a cell with a function of the position; used to fade cell borders out. */
function shapeAlpha(g: G, c: Cell, f: (u: number, v: number, x: number, y: number) => number): void {
  const [x, y, w, h] = CELLS[c];
  const d = g.getImageData(x, y, w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d.data[(j * w + i) * 4 + 3] *= Math.min(1, Math.max(0, f((i + 0.5) / w, (j + 0.5) / h, i, j)));
  g.putImageData(d, x, y);
}

/** Small value noise field, bilinear, for breakup of the drawn shapes. */
export function field(seed: number, n: number): (u: number, v: number) => number {
  const r = mulberry(seed), a = Float32Array.from({ length: n * n }, () => r());
  return (u, v) => {
    // Millions of calls while the first map loads: no remainders of fractions, they take longer than all the rest.
    const x = (u - Math.floor(u)) * n, y = (v - Math.floor(v)) * n, i = Math.min(n - 1, Math.floor(x)), j = Math.min(n - 1, Math.floor(y));
    let fx = x - i, fy = y - j;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const i1 = i + 1 < n ? i + 1 : 0, p = j * n, q = j + 1 < n ? p + n : 0;
    return (a[p + i] * (1 - fx) + a[p + i1] * fx) * (1 - fy) + (a[q + i] * (1 - fx) + a[q + i1] * fx) * fy;
  };
}

function streaks(g: G, w: number, h: number, r: Rnd, col: string, n: number, maxLen: number, strong: number): void {
  for (let i = 0; i < n; i++) {
    const x = w * (0.08 + 0.84 * r()), wd = 1 + r() ** 3 * w * 0.1, len = h * maxLen * (0.15 + 0.85 * r() ** 1.6), a = strong * (0.05 + 0.2 * r());
    const gr = g.createLinearGradient(0, 0, 0, len);
    gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(0.25, `rgba(${col},${a * 0.8})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(x - wd, 0); g.lineTo(x + wd, 0);
    g.quadraticCurveTo(x + wd * 0.8 + (r() - 0.5) * 3, len * 0.5, x + wd * 0.15, len);
    g.lineTo(x - wd * 0.15, len);
    g.quadraticCurveTo(x - wd * 0.8 + (r() - 0.5) * 3, len * 0.5, x - wd, 0);
    g.fill();
  }
}

// Stroke skeletons on a 0..1 grid (y down). Curves are polylines smoothed while drawing.
const GLYPHS: Record<string, number[][][]> = {
  A: [[[0.05, 1], [0.3, 0.45], [0.5, 0], [0.7, 0.45], [0.95, 1]], [[0.25, 0.66], [0.78, 0.6]]],
  B: [[[0.15, 1], [0.12, 0.5], [0.15, 0]], [[0.15, 0.02], [0.75, 0.05], [0.8, 0.38], [0.2, 0.48]], [[0.2, 0.48], [0.95, 0.5], [0.92, 0.98], [0.15, 1]]],
  D: [[[0.15, 1], [0.12, 0]], [[0.12, 0.02], [0.8, 0.02], [1, 0.5], [0.8, 1], [0.15, 0.98]]],
  E: [[[0.9, 0.05], [0.2, 0.05], [0.12, 0.5], [0.2, 0.96], [0.95, 0.95]], [[0.15, 0.5], [0.75, 0.46]]],
  I: [[[0.5, 0], [0.45, 0.5], [0.5, 1]]],
  K: [[[0.12, 0], [0.15, 1]], [[0.9, 0], [0.2, 0.52], [0.95, 1]]],
  M: [[[0.05, 1], [0.15, 0], [0.5, 0.65], [0.85, 0], [0.95, 1]]],
  N: [[[0.08, 1], [0.12, 0], [0.88, 1], [0.92, 0]]],
  O: [[[0.5, 0], [0.06, 0.15], [0.04, 0.85], [0.5, 1], [0.96, 0.85], [0.94, 0.15], [0.5, 0]]],
  R: [[[0.15, 1], [0.12, 0.02], [0.8, 0.02], [0.85, 0.45], [0.2, 0.52], [0.95, 1]]],
  S: [[[0.92, 0.1], [0.5, 0], [0.08, 0.2], [0.5, 0.48], [0.94, 0.74], [0.5, 1], [0.06, 0.9]]],
  V: [[[0.05, 0], [0.48, 1], [0.95, 0]]],
  W: [[[0.02, 0], [0.25, 1], [0.5, 0.35], [0.75, 1], [0.98, 0]]],
  Y: [[[0.08, 0], [0.5, 0.5], [0.92, 0]], [[0.5, 0.5], [0.42, 1]]],
  Z: [[[0.06, 0.05], [0.92, 0.04], [0.1, 0.94], [0.96, 0.96]]],
};
function strokeGlyph(g: G, ch: string, x: number, y: number, w: number, h: number, skew: number, dx = 0, dy = 0): void {
  for (const s of GLYPHS[ch] ?? GLYPHS.O) {
    const p = s.map(([u, v]) => [x + u * w + (0.5 - v) * skew + dx, y + v * h + dy]);
    g.beginPath();
    g.moveTo(p[0][0], p[0][1]);
    if (p.length === 2) g.lineTo(p[1][0], p[1][1]);
    else {
      for (let i = 1; i < p.length - 1; i++) {
        const last = i === p.length - 2;
        g.quadraticCurveTo(p[i][0], p[i][1], last ? p[i + 1][0] : (p[i][0] + p[i + 1][0]) / 2, last ? p[i + 1][1] : (p[i][1] + p[i + 1][1]) / 2);
      }
    }
    g.stroke();
  }
}

/** A throw-up: bubble letters with shadow block, outline, gradient fill, shine and drips. */
function piece(g: G, c: Cell, word: string, seed: number, pal: { fill: [string, string, string]; line: string; block: string; halo: string }): void {
  const r = mulberry(seed);
  cell(g, c, (w, h) => {
    g.lineJoin = g.lineCap = 'round';
    const n = word.length, m = h * 0.2, lw = Math.min((w - m * 2) / n, h * 0.95), x0 = (w - lw * n) / 2;
    const pos = [...word].map((ch, i) => ({ ch, x: x0 + i * lw + lw * 0.08, y: m + (r() - 0.5) * h * 0.08, w: lw * (0.86 + r() * 0.16), h: h - m * 2.1 + (r() - 0.5) * h * 0.08, sk: (r() - 0.35) * h * 0.14 }));
    const T = Math.min(lw * 0.3, h * 0.17);
    const pass = (width: number, style: string | CanvasGradient, dx = 0, dy = 0) => { g.lineWidth = width; g.strokeStyle = style; for (const p of pos) strokeGlyph(g, p.ch, p.x, p.y, p.w, p.h, p.sk, dx, dy); };
    // Cloud behind the letters
    g.globalAlpha = 0.9;
    for (let i = 0; i < 26; i++) { const p = pos[Math.floor(r() * n)]; g.fillStyle = pal.halo; g.beginPath(); g.arc(p.x + r() * p.w, p.y + r() * p.h, h * (0.07 + r() * 0.1), 0, 7); g.fill(); }
    g.globalAlpha = 1;
    for (let i = 9; i > 0; i--) pass(T * 1.42, pal.block, i * 1.6, i * 1.5);
    // Letters one after the other so that each overlaps its neighbour like in a real piece
    for (const p of pos) {
      const gr = g.createLinearGradient(0, p.y, 0, p.y + p.h);
      gr.addColorStop(0, pal.fill[0]); gr.addColorStop(0.5, pal.fill[1]); gr.addColorStop(1, pal.fill[2]);
      for (const [wd, st] of [[T * 1.42, pal.line], [T, gr]] as const) { g.lineWidth = wd; g.strokeStyle = st; strokeGlyph(g, p.ch, p.x, p.y, p.w, p.h, p.sk); }
      g.save();
      g.globalAlpha = 0.28; g.lineWidth = T * 0.16; g.strokeStyle = '#fff'; strokeGlyph(g, p.ch, p.x, p.y, p.w, p.h, p.sk, -T * 0.22, -T * 0.24);
      g.restore();
    }
    // Paint runs
    for (let i = 0; i < 22; i++) {
      const p = pos[Math.floor(r() * n)], x = p.x + r() * p.w, y = p.y + p.h * (0.75 + r() * 0.25), l = h * (0.05 + r() * 0.16);
      g.strokeStyle = r() < 0.5 ? pal.line : pal.fill[2]; g.lineWidth = 1.5 + r() * 2.5; g.globalAlpha = 0.8;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 2, y + l); g.stroke();
    }
    g.globalAlpha = 1;
  });
  const f = field(seed + 5, 90), f2 = field(seed + 9, 14);
  shapeAlpha(g, c, (u, v) => { const e = Math.min(u, 1 - u) * 14, k = Math.min(v, 1 - v) * 12, wear = f(u, v * 0.5) * 0.55 + f2(u, v) * 0.45; return Math.min(1, e, k) * (0.94 - Math.max(0, wear - 0.56) * 4.5); });
}
/** One line hand style with a fat marker or can. */
function tag(g: G, c: Cell, word: string, color: string, seed: number): void {
  const r = mulberry(seed);
  cell(g, c, (w, h) => {
    g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = color;
    const n = word.length, lw = (w * 0.78) / n;
    g.save();
    g.translate(w / 2, h / 2); g.rotate(-0.12 + r() * 0.1); g.translate(-w / 2, -h / 2);
    for (const [k, a] of [[2.1, 0.16], [1, 0.95]] as const) {
      g.globalAlpha = a; g.lineWidth = 8.5 * k;
      const q = mulberry(seed + 1);
      [...word].forEach((ch, i) => strokeGlyph(g, ch, w * 0.1 + i * lw, h * (0.27 + q() * 0.08), lw * (1 + q() * 0.18), h * (0.36 + q() * 0.14), h * 0.08));
      g.beginPath(); g.moveTo(w * 0.08, h * 0.84); g.quadraticCurveTo(w * 0.5, h * 0.7, w * 0.94, h * 0.78); g.quadraticCurveTo(w * 0.6, h * 0.8, w * 0.32, h * 0.9); g.stroke();
    }
    g.globalAlpha = 0.85; g.lineWidth = 2.4;
    for (let i = 0; i < 7; i++) { const x = w * (0.12 + r() * 0.76), y = h * (0.6 + r() * 0.16); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + h * (0.05 + r() * 0.2)); g.stroke(); }
    g.restore();
  });
}

const FONT = '"Arial Narrow", "Liberation Sans Narrow", "Roboto Condensed", Arial, sans-serif';
function wear(g: G, c: Cell, seed: number, amount: number, fine = 60): void {
  const a = field(seed, fine), b = field(seed + 1, 12);
  shapeAlpha(g, c, (u, v) => 1 - Math.min(1, Math.max(0, a(u, v) * 0.6 + b(u, v) * 0.4 - (1 - amount)) * 7));
}
function sign(g: G, c: Cell, bg: string, draw: (w: number, h: number) => void): void {
  cell(g, c, (w, h) => {
    g.fillStyle = '#4a4744'; g.fillRect(1, 1, w - 2, h - 2);
    g.fillStyle = bg; g.fillRect(3, 3, w - 6, h - 6);
    draw(w, h);
  });
  const a = field(c.length * 31 + CELLS[c][0], 40), b = field(CELLS[c][0] + 3, 7);
  // Rust eats the enamel from the border inwards
  const [x, y, w, h] = CELLS[c], d = g.getImageData(x, y, w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const u = i / w, v = j / h, e = Math.min(u, 1 - u, v, 1 - v), k = (j * w + i) * 4, n = a(u, v) * 0.6 + b(u, v) * 0.4;
    const s = Math.min(1, Math.max(0, (n - 0.62 - e * 1.1 + 0.08) * 8)), dirt = 0.72 + 0.28 * b(v, u);
    d.data[k] = (d.data[k] * (1 - s) + 92 * s) * dirt; d.data[k + 1] = (d.data[k + 1] * (1 - s) + 50 * s) * dirt; d.data[k + 2] = (d.data[k + 2] * (1 - s) + 30 * s) * dirt;
  }
  g.putImageData(d, x, y);
}

export function drawAtlas(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = ATLAS;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  const r = mulberry(4711);

  // ── dirt
  for (const [c, col, n, len, k] of [['streak0', '26,23,19', 150, 0.98, 1.5], ['streak1', '34,30,24', 80, 0.8, 1.5], ['rust0', '74,38,17', 90, 0.95, 2.1], ['rust1', '98,50,21', 36, 0.9, 2.6], ['leak', '214,208,196', 46, 0.85, 1.5]] as const) {
    cell(g, c, (w, h) => streaks(g, w, h, r, col, n, len, k));
    const f = field(n, 30), s = c === 'rust1' ? 0.1 : 0.16;
    shapeAlpha(g, c, (u, v) => Math.min(1, Math.min(u, 1 - u) / s) * (0.62 + 0.6 * f(u, v * 0.25)) * Math.min(1, (1 - v) * 6));
  }
  for (const [c, col, seed] of [['moss', [58, 66, 30], 21], ['grime', [36, 31, 25], 33]] as const) {
    const [x, y, w, h] = CELLS[c], d = g.getImageData(x, y, w, h), a = field(seed, 24), b = field(seed + 1, 90), e = field(seed + 2, 7);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const u = i / w, v = j / h, k = (j * w + i) * 4, up = 1 - v;
      const n = a(u, v * 0.25) * 0.45 + b(u, v * 0.25) * 0.25 + e(u, v * 0.2) * 0.3;
      const al = Math.min(1, Math.max(0, (n * 1.25 - up * 1.05 + 0.12) * 2.6)) * Math.min(1, (1 - up) * 3 + 0.4) * Math.min(1, v * 14) * Math.min(1, Math.min(u, 1 - u) * (c === 'moss' ? 6 : 11));
      const s = 0.7 + 0.6 * b(u * 2.3, v);
      d.data[k] = col[0] * s; d.data[k + 1] = col[1] * s; d.data[k + 2] = col[2] * s; d.data[k + 3] = al * 225;
    }
    g.putImageData(d, x, y);
  }
  // Spalled cover: light rim, dark aggregate, two rusty bars
  for (const [c, seed] of [['spall0', 51], ['spall1', 52]] as const) {
    const [x, y, w, h] = CELLS[c], d = g.getImageData(x, y, w, h), a = field(seed, 7), b = field(seed + 7, 60), e = field(seed + 9, 26);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const u = i / w, v = j / h, k = (j * w + i) * 4, R = Math.hypot((u - 0.5) * (seed === 51 ? 1.0 : 1.5), (v - 0.5) * (seed === 51 ? 1.4 : 0.95));
      const s = 0.36 + (a(u, v) - 0.5) * 0.24 + (e(u, v) - 0.5) * 0.1 - R;
      const inside = Math.min(1, Math.max(0, s * 26)), rim = Math.max(0, 1 - Math.abs(s) * 24), agg = b(u, v);
      const bar = Math.min(Math.abs(u - 0.36 - (v - 0.5) * 0.03), Math.abs(u - 0.62 + (v - 0.5) * 0.02)) * w;
      const steel = bar < 4.5 && s > 0.05 ? 1 : 0, shade = bar < 9 && bar >= 4.5 && s > 0.05 ? 0.5 : 1;
      const lit = Math.min(1, 0.45 + s * 1.6 + (v < 0.5 ? -0.12 : 0.1));
      d.data[k] = steel ? 96 + agg * 40 : (118 * lit + agg * 58) * shade + rim * 70;
      d.data[k + 1] = steel ? 50 + agg * 24 : (108 * lit + agg * 54) * shade + rim * 66;
      d.data[k + 2] = steel ? 28 + agg * 12 : (94 * lit + agg * 48) * shade + rim * 58;
      d.data[k + 3] = Math.max(inside, rim * 0.75) * 255;
    }
    g.putImageData(d, x, y);
  }
  cell(g, 'crack0', (w, h) => {
    g.lineCap = 'round';
    const walk = (x: number, y: number, a: number, wd: number, n: number) => {
      for (let i = 0; i < n && wd > 0.4; i++) {
        a += (r() - 0.5) * 0.9; a = a * 0.86 + (Math.PI / 2) * 0.14;
        const nx = x + Math.cos(a) * 11, ny = y + Math.sin(a) * 11;
        g.strokeStyle = 'rgba(16,14,12,0.85)'; g.lineWidth = wd; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
        g.strokeStyle = 'rgba(206,198,184,0.22)'; g.lineWidth = wd * 0.6; g.beginPath(); g.moveTo(x + wd, y); g.lineTo(nx + wd, ny); g.stroke();
        x = nx; y = ny;
        if (r() < 0.12) walk(x, y, a + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.6), wd * 0.6, 14);
        wd *= 0.985;
      }
    };
    walk(w * 0.5, 4, Math.PI / 2, 3, 60); walk(w * 0.35, h * 0.3, 1.9, 1.8, 26);
  });
  for (const [c, col, seed] of [['stain0', [24, 21, 18], 71], ['soot', [14, 13, 12], 72]] as const) {
    const [x, y, w, h] = CELLS[c], d = g.getImageData(x, y, w, h), a = field(seed, 6), b = field(seed + 7, 22), e = field(seed + 8, 80);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const u = i / w, v = j / h, k = (j * w + i) * 4, R = c === 'soot' ? Math.hypot((u - 0.5) * 1.5, (v - 0.8) * (v < 0.8 ? 0.85 : 2.6)) : Math.hypot(u - 0.5, v - 0.5);
      const s = 0.4 + (a(u, v) - 0.5) * 0.3 + (b(u, v) - 0.5) * 0.12 - R;
      d.data[k] = col[0]; d.data[k + 1] = col[1]; d.data[k + 2] = col[2];
      d.data[k + 3] = Math.min(1, Math.max(0, s * (c === 'soot' ? 2.6 : 5))) * (0.55 + 0.45 * e(u, v)) * 200;
    }
    g.putImageData(d, x, y);
  }

  // ── signs
  const tri = (w: number, h: number, bg: string) => { g.lineJoin = 'round'; g.beginPath(); g.moveTo(w / 2, h * 0.12); g.lineTo(w * 0.88, h * 0.78); g.lineTo(w * 0.12, h * 0.78); g.closePath(); g.fillStyle = bg; g.fill(); g.lineWidth = 7; g.strokeStyle = '#151412'; g.stroke(); };
  const text = (s: string, x: number, y: number, size: number, col: string, weight = 700) => { g.fillStyle = col; g.font = `${weight} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  sign(g, 'danger', '#e9e5da', (w, h) => { tri(w, h, '#e3b21c'); text('!', w / 2, h * 0.53, 62, '#151412', 800); text('DANGER', w / 2, h * 0.89, 17, '#151412'); });
  sign(g, 'voltage', '#e9e5da', (w, h) => { tri(w, h, '#e3b21c'); g.fillStyle = '#151412'; g.beginPath(); for (const [i, p] of [[0.55, 0.26], [0.38, 0.52], [0.49, 0.52], [0.42, 0.74], [0.63, 0.45], [0.51, 0.45], [0.6, 0.26]].entries()) { if (i) g.lineTo(p[0] * w, p[1] * h); else g.moveTo(p[0] * w, p[1] * h); } g.fill(); text('HIGH VOLTAGE', w / 2, h * 0.89, 15, '#151412'); });
  sign(g, 'helmet', '#1d58a0', (w, h) => { g.fillStyle = '#eee'; g.beginPath(); g.arc(w / 2, h * 0.5, w * 0.26, Math.PI, 0); g.fill(); g.fillRect(w * 0.18, h * 0.5, w * 0.64, h * 0.07); g.beginPath(); g.arc(w / 2, h * 0.6, w * 0.17, 0, Math.PI); g.fill(); text('SITE HELMET', w / 2, h * 0.89, 15, '#eee'); });
  sign(g, 'noentry', '#e9e5da', (w, h) => { g.fillStyle = '#b51d1a'; g.beginPath(); g.arc(w / 2, h * 0.45, w * 0.34, 0, 7); g.fill(); g.fillStyle = '#eee'; g.fillRect(w * 0.26, h * 0.39, w * 0.48, h * 0.12); text('KEEP OUT', w / 2, h * 0.9, 17, '#151412'); });
  sign(g, 'fragile', '#cfa97a', (w, h) => { g.strokeStyle = '#2a221a'; g.lineWidth = 5; g.beginPath(); g.moveTo(w * 0.3, h * 0.2); g.lineTo(w * 0.36, h * 0.52); g.lineTo(w * 0.64, h * 0.52); g.lineTo(w * 0.7, h * 0.2); g.closePath(); g.moveTo(w * 0.5, h * 0.52); g.lineTo(w * 0.5, h * 0.78); g.moveTo(w * 0.34, h * 0.79); g.lineTo(w * 0.66, h * 0.79); g.stroke(); });
  sign(g, 'exit', '#15713c', (w, h) => { text('EXIT', w / 2, h * 0.36, 44, '#eee', 800); g.strokeStyle = '#eee'; g.lineWidth = 9; g.beginPath(); g.moveTo(w * 0.2, h * 0.72); g.lineTo(w * 0.76, h * 0.72); g.moveTo(w * 0.6, h * 0.58); g.lineTo(w * 0.78, h * 0.72); g.lineTo(w * 0.6, h * 0.86); g.stroke(); });
  sign(g, 'flame', '#b51d1a', (w, h) => { g.fillStyle = '#eee'; g.beginPath(); g.moveTo(w * 0.5, h * 0.12); g.bezierCurveTo(w * 0.8, h * 0.4, w * 0.76, h * 0.72, w * 0.5, h * 0.74); g.bezierCurveTo(w * 0.24, h * 0.72, w * 0.26, h * 0.48, w * 0.4, h * 0.36); g.bezierCurveTo(w * 0.42, h * 0.46, w * 0.5, h * 0.4, w * 0.5, h * 0.12); g.fill(); text('FLAMMABLE', w / 2, h * 0.88, 16, '#eee'); });
  cell(g, 'speed', (w, h) => { g.fillStyle = '#e9e5da'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.47, 0, 7); g.fill(); g.lineWidth = 13; g.strokeStyle = '#b51d1a'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.4, 0, 7); g.stroke(); text('10', w / 2, h * 0.53, 60, '#151412', 800); });
  // ── painted numbers and floor symbols, white so that they can be tinted
  ['1', '2', '3', '4', '5', '6'].forEach((s, i) => { cell(g, `n${i + 1}` as Cell, (w, h) => text(s, w / 2, h * 0.55, 128, '#fff', 800)); wear(g, `n${i + 1}` as Cell, 100 + i, 0.42); });
  cell(g, 'arrow', (w, h) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(w * 0.5, h * 0.03); g.lineTo(w * 0.74, h * 0.42); g.lineTo(w * 0.57, h * 0.42); g.lineTo(w * 0.57, h * 0.97); g.lineTo(w * 0.43, h * 0.97); g.lineTo(w * 0.43, h * 0.42); g.lineTo(w * 0.26, h * 0.42); g.fill(); });
  wear(g, 'arrow', 110, 0.45);
  cell(g, 'park', (w, h) => text('P', w / 2, h * 0.55, 128, '#fff', 800)); wear(g, 'park', 111, 0.42);
  cell(g, 'line', (w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 2, w, h - 4); }); wear(g, 'line', 112, 0.45, 46);
  cell(g, 'hazard', (w, h) => { g.fillStyle = '#d8a516'; g.fillRect(0, 0, w, h); g.fillStyle = '#191714'; for (let i = -2; i < 6; i++) { g.beginPath(); g.moveTo(i * 64, h); g.lineTo(i * 64 + 32, h); g.lineTo(i * 64 + 96, 0); g.lineTo(i * 64 + 64, 0); g.fill(); } }); wear(g, 'hazard', 113, 0.4);
  cell(g, 'tyre', (w, h) => { for (let i = 0; i < w; i += 2) { g.fillStyle = `rgba(14,13,12,${0.25 + 0.3 * r()})`; g.fillRect(i, h * 0.1 + r() * 4, 2, h * 0.8 - r() * 8); } });
  shapeAlpha(g, 'tyre', (u, v) => Math.min(1, Math.min(u, 1 - u) * 5, Math.min(v, 1 - v) * 8));
  // ── container lettering (invented carriers)
  const logo = (c: Cell, s: string, st: string, mark: (h: number) => void) => { cell(g, c, (w, h) => { g.fillStyle = '#fff'; g.strokeStyle = '#fff'; mark(h); g.font = st; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(s, h * 1.12, h * 0.54, w - h * 1.2); }); wear(g, c, c.charCodeAt(4) + 200, 0.36, 100); };
  logo('logo0', 'NORDHALT', `800 84px ${FONT}`, (h) => { g.beginPath(); g.moveTo(14, h * 0.8); g.lineTo(h * 0.5, h * 0.16); g.lineTo(h * 0.96, h * 0.8); g.lineTo(h * 0.5, h * 0.58); g.fill(); });
  logo('logo1', 'Halcyra', `italic 800 92px ${FONT}`, (h) => { g.lineWidth = 14; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(h * 0.5, h * (0.36 + i * 0.2), h * 0.3, 0.3, 2.84); g.stroke(); } });
  logo('logo2', 'TERRALIN', `700 86px ${FONT}`, (h) => { g.fillRect(16, h * 0.18, h * 0.7, h * 0.16); g.fillRect(h * 0.4, h * 0.18, h * 0.17, h * 0.66); g.fillRect(16, h * 0.5, h * 0.28, h * 0.14); });
  logo('logo3', 'OSTVEKT', `900 88px ${FONT}`, (h) => { g.lineWidth = 15; g.beginPath(); g.arc(h * 0.5, h * 0.5, h * 0.3, 0, 7); g.stroke(); g.fillRect(h * 0.42, h * 0.1, h * 0.16, h * 0.8); });
  ['NHLU 482 113 6', 'HCYU 907 455 1', 'TLNU 330 278 4', 'OSVU 615 092 8'].forEach((s, i) => cell(g, `code${i}` as Cell, (w, h) => { g.fillStyle = '#fff'; g.font = `700 34px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, w / 2, h * 0.55, w - 8); }));
  cell(g, 'plate', (w) => { g.fillStyle = '#fff'; g.font = `600 13px ${FONT}`; g.textAlign = 'left'; ['MAX GROSS  30,480 KG', 'TARE        2,230 KG', 'NET        28,250 KG', 'CU.CAP.  33.2 CU.M'].forEach((s, i) => g.fillText(s, 12, 14 + i * 15, w - 20)); });
  cell(g, 'vent', (w, h) => { g.fillStyle = '#1b1a18'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { const y = 4 + i * 10.2; g.fillStyle = '#5a5a58'; g.fillRect(4, y, w - 8, 4.5); g.fillStyle = '#8a8a86'; g.fillRect(4, y, w - 8, 1.4); } });

  // ── graffiti
  piece(g, 'graf0', 'BANDO', 11, { fill: ['#f4d24a', '#ef7a2a', '#c92f4a'], line: '#17141c', block: '#2b2350', halo: 'rgba(214,226,232,0.9)' });
  piece(g, 'graf1', 'KEROS', 23, { fill: ['#bff0ee', '#3fb4c8', '#2458a6'], line: '#10131c', block: '#c23a72', halo: 'rgba(30,34,46,0.85)' });
  piece(g, 'graf2', 'ZOVAN', 37, { fill: ['#e8e6df', '#c9c9cb', '#9aa0a8'], line: '#141414', block: '#141414', halo: 'rgba(92,150,72,0.9)' });
  tag(g, 'tag0', 'NERO', '#1a1a1e', 41); tag(g, 'tag1', 'SKY', '#b3202a', 43); tag(g, 'tag2', 'ROMI', '#e8e6e0', 47);
  tag(g, 'tag3', 'ZED', '#1f4f9e', 53); tag(g, 'tag4', 'AMOK', '#1a1a1e', 59); tag(g, 'tag5', 'VEYS', '#3c7a3a', 61);
  return cv;
}

/** Dusty pane: thin film, thicker towards the putty, with wiped spots and drops. Alpha is the amount of dirt. */
export function drawGlass(): HTMLCanvasElement {
  const n = 256, cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d')!, d = g.createImageData(n, n), a = field(81, 9), b = field(82, 60), c = field(83, 28);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = i / n, v = j / n, e = Math.min(u, 1 - u, v, 1 - v), k = (j * n + i) * 4;
    const dirt = Math.min(1, 0.32 + 0.45 * Math.exp(-e * 16) + (a(u, v) - 0.5) * 0.5 + (b(u, v * 0.3) - 0.5) * 0.22 + Math.max(0, c(u, v) - 0.72) * 0.8 + v * 0.12);
    d.data[k] = 150 + 24 * a(v, u); d.data[k + 1] = 148 + 22 * a(v, u); d.data[k + 2] = 134 + 16 * a(v, u); d.data[k + 3] = 255 * Math.max(0.14, dirt);
  }
  g.putImageData(d, 0, 0);
  return cv;
}

/** Chain link: two families of diagonal wires. One repeat is one diamond row of 4 x 4 meshes. */
export function drawMesh(): HTMLCanvasElement {
  const n = 256, cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d')!, s = n / 4;
  g.lineCap = 'round';
  for (const [w, col] of [[7, 'rgba(70,72,72,0.95)'], [3.4, 'rgba(186,190,190,1)']] as const) {
    g.lineWidth = w; g.strokeStyle = col;
    for (let i = -5; i < 9; i++) { g.beginPath(); g.moveTo(i * s, -4); g.lineTo(i * s + n + 8, n + 4); g.moveTo(i * s, n + 4); g.lineTo(i * s + n + 8, -4); g.stroke(); }
  }
  return cv;
}
/** Walkway grating: bearing bars every 34 mm, cross bars every 100 mm. One repeat is 0.4 x 0.4 m. */
export function drawGrating(): HTMLCanvasElement {
  const n = 256, cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d')!;
  for (let i = 0; i < 12; i++) { const x = (i + 0.5) * n / 12; g.fillStyle = 'rgba(64,60,56,1)'; g.fillRect(x - 3.2, 0, 6.4, n); g.fillStyle = 'rgba(168,166,160,1)'; g.fillRect(x - 1.8, 0, 2.6, n); }
  for (let i = 0; i < 4; i++) { const y = (i + 0.5) * n / 4; g.fillStyle = 'rgba(74,70,66,1)'; g.fillRect(0, y - 3.5, n, 7); g.fillStyle = 'rgba(178,176,170,1)'; g.fillRect(0, y - 1.6, n, 3.2); }
  return cv;
}
/** Six by ten cells of a photovoltaic module. */
export function drawSolar(): HTMLCanvasElement {
  const w = 384, h = 640, cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!, r = mulberry(5);
  g.fillStyle = '#b9bdc0'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#d5d8da'; g.fillRect(9, 9, w - 18, h - 18);
  const cw = (w - 28) / 6, ch = (h - 28) / 10;
  for (let j = 0; j < 10; j++) for (let i = 0; i < 6; i++) {
    const x = 14 + i * cw, y = 14 + j * ch, k = r() * 8;
    g.fillStyle = `rgb(${11 + k * 0.5},${18 + k * 0.7},${38 + k * 1.6})`;
    g.beginPath(); g.moveTo(x + 7, y + 1); g.lineTo(x + cw - 7, y + 1); g.lineTo(x + cw - 1, y + 7); g.lineTo(x + cw - 1, y + ch - 7); g.lineTo(x + cw - 7, y + ch - 1); g.lineTo(x + 7, y + ch - 1); g.lineTo(x + 1, y + ch - 7); g.lineTo(x + 1, y + 7); g.fill();
    g.fillStyle = 'rgba(176,184,192,0.55)';
    for (const f of [0.2, 0.4, 0.6, 0.8]) g.fillRect(x + cw * f - 0.6, y + 1, 1.2, ch - 2);
  }
  return cv;
}
/** Soft irregular blob for puddles, white with alpha. */
export function drawPuddle(): HTMLCanvasElement {
  const n = 256, cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d')!, d = g.createImageData(n, n), a = field(91, 5), b = field(92, 13), c = field(93, 40);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = i / n, v = j / n, k = (j * n + i) * 4, R = Math.hypot(u - 0.5, v - 0.5);
    const s = 0.37 + (a(u, v) - 0.5) * 0.36 + (b(u, v) - 0.5) * 0.12 + (c(u, v) - 0.5) * 0.03 - R;
    d.data[k] = d.data[k + 1] = d.data[k + 2] = 255; d.data[k + 3] = 255 * Math.min(1, Math.max(0, s * 16));
  }
  g.putImageData(d, 0, 0);
  return cv;
}
