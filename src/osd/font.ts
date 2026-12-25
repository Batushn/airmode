// Builds a glyph atlas for one font at one cell size.
import type { OsdSettings } from '../core/types';
import { MICRO, MINI, PIXELS, STROKES, SYMBOLS, UNITS, type Stroke } from './glyphs';

export type FontName = OsdSettings['font'];
/** 0 white, 1 amber, 2 red. Only the digital font uses colours, analog video has none. */
export const TINTS = ['#ffffff', '#ffc02e', '#ff4a3d'] as const;

const NAMES = [' ', ...Object.keys(PIXELS), ...Object.keys(UNITS), ...Object.keys(SYMBOLS)];
/** Glyph number by name: characters, u_ units and s_ symbols. */
export const GLYPH: Record<string, number> = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const COLS = 16;

type Mask = { w: number; h: number; on: Uint8Array };
type Ctx = CanvasRenderingContext2D;
function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: w <= 48 })!];
}
const mask = (w: number, h: number): Mask => ({ w, h, on: new Uint8Array(w * h) });
const at = (m: Mask, x: number, y: number): number => (x < 0 || y < 0 || x >= m.w || y >= m.h ? 0 : m.on[y * m.w + x]);

/** Scale2x: doubles pixel art and rounds its diagonals. */
function double(m: Mask): Mask {
  const o = mask(m.w * 2, m.h * 2);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const e = at(m, x, y), b = at(m, x, y - 1), d = at(m, x - 1, y), f = at(m, x + 1, y), h = at(m, x, y + 1);
    const split = b !== h && d !== f;
    o.on[(y * 2) * o.w + x * 2] = split && d === b ? d : e;
    o.on[(y * 2) * o.w + x * 2 + 1] = split && b === f ? f : e;
    o.on[(y * 2 + 1) * o.w + x * 2] = split && d === h ? d : e;
    o.on[(y * 2 + 1) * o.w + x * 2 + 1] = split && h === f ? f : e;
  }
  return o;
}
/**
 * Pixel art at 2 or 4 times its size. Scale2x also rounds the corner between a stem and a bar, and then D reads as O:
 * those corners are found in the original and stay square.
 */
function enlarge(m: Mask, times: 1 | 2, square = true): Mask {
  let o = m;
  for (let i = 0; i < times; i++) o = double(o);
  if (!square) return o;
  const k = 2 ** times;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (at(m, x, y) && at(m, x - 1, y) !== at(m, x + 1, y) && at(m, x, y - 1) !== at(m, x, y + 1)) for (let j = 0; j < k; j++) o.on.fill(1, (y * k + j) * o.w + x * k, (y * k + j) * o.w + (x + 1) * k);
  }
  return o;
}
function bits(hex: string, digits: number, w: number): Mask {
  const m = mask(w, hex.length / digits);
  for (let y = 0; y < m.h; y++) { const v = parseInt(hex.slice(y * digits, (y + 1) * digits), 16); for (let x = 0; x < w; x++) m.on[y * w + x] = (v >> (w - 1 - x)) & 1; }
  return m;
}
function blit(to: Mask, from: Mask, x0: number, y0: number): void {
  for (let y = 0; y < from.h; y++) for (let x = 0; x < from.w; x++) {
    if (!at(from, x, y)) continue;
    const X = x0 + x, Y = y0 + y;
    if (X >= 0 && Y >= 0 && X < to.w && Y < to.h) to.on[Y * to.w + X] = 1;
  }
}
function grow(m: Mask, round: boolean): Mask {
  const o = mask(m.w, m.h);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    let v = 0;
    for (let j = -1; j <= 1 && !v; j++) for (let i = -1; i <= 1; i++) if ((!round || i === 0 || j === 0) && at(m, x + i, y + j)) { v = 1; break; }
    o.on[y * m.w + x] = v;
  }
  return o;
}

/** A glyph on the pixel grid of its font: 12 x 18 for the analog look, 24 x 36 for the bold one. */
function pixelGlyph(name: string, scale: 1 | 2): Mask {
  const m = mask(12 * scale, 18 * scale);
  if (PIXELS[name]) {
    const g = enlarge(bits(PIXELS[name], 2, 5), scale, !'.,:'.includes(name)), above = PIXELS[name].length > 14 && !'ÇŞ'.includes(name);
    blit(m, g, scale, above ? 0 : 2 * scale);
    return scale === 2 ? grow(m, true) : m;
  }
  if (UNITS[name]) {
    const rows = UNITS[name];
    if (rows.length === 1 && rows[0].length === 1) { blit(m, enlarge(bits(MINI[rows[0]], 2, 5), scale), scale, 6 * scale); return scale === 2 ? grow(m, true) : m; }
    rows.forEach((r, j) => {
      let x = 1;
      for (const c of r) {
        const wide = MICRO[c].length > 5, b = wide ? bits(MICRO[c], 2, 5) : bits(MICRO[c], 1, 3);
        blit(m, scale === 2 ? enlarge(b, 1) : b, x * scale, scale * (rows.length === 1 ? 11 : 5 + j * 6));
        x += b.w + 1;
      }
    });
    return m;
  }
  const draw = SYMBOLS[name];
  if (!draw) return m;
  const [c, g] = canvas(m.w, m.h);
  g.scale(m.w / 24, m.h / 36);
  g.fillStyle = g.strokeStyle = '#fff';
  draw(g);
  const px = g.getImageData(0, 0, c.width, c.height).data;
  for (let i = 0; i < m.on.length; i++) m.on[i] = px[i * 4 + 3] > 120 ? 1 : 0;
  return m;
}

function paint(g: Ctx, m: Mask, k: number): void { for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.on[y * m.w + x]) { let n = 1; while (x + n < m.w && m.on[y * m.w + x + n]) n++; g.fillRect(x * k, y * k, n * k, k); x += n; } }

function strokePath(g: Ctx, s: Stroke, u: number, v: number): void {
  const { p } = s;
  g.beginPath();
  g.moveTo(p[0] * u, p[1] * v);
  for (let i = 2; i < p.length; i += 2) {
    if (s.r && i + 2 < p.length) g.arcTo(p[i] * u, p[i + 1] * v, p[i + 2] * u, p[i + 3] * v, Math.min(u, v) * 1.15);
    else g.lineTo(p[i] * u, p[i + 1] * v);
  }
  g.stroke();
}

export class Font {
  readonly atlas: HTMLCanvasElement;
  readonly tinted: boolean;

  /** Cell size in device pixels, integers. */
  constructor(readonly name: FontName, readonly cw: number, readonly ch: number) {
    this.tinted = name === 'digital';
    const rows = Math.ceil(NAMES.length / COLS), tints = this.tinted ? TINTS.length : 1;
    const [c, g] = canvas(COLS * cw, rows * ch * tints);
    this.atlas = c;
    for (let t = 0; t < tints; t++) NAMES.forEach((n, i) => {
      g.save();
      g.translate((i % COLS) * cw, (Math.floor(i / COLS) + t * rows) * ch);
      g.beginPath(); g.rect(0, 0, cw, ch); g.clip();
      if (this.tinted) this.vector(g, n, TINTS[t]); else this.pixel(g, n);
      g.restore();
    });
  }

  /** Draws glyph `i` with its cell at x, y (device pixels). */
  draw(g: Ctx, i: number, x: number, y: number, tint = 0): void {
    if (i <= 0) return;
    const rows = Math.ceil(NAMES.length / COLS), { cw, ch } = this;
    g.drawImage(this.atlas, (i % COLS) * cw, (Math.floor(i / COLS) + (this.tinted ? tint : 0) * rows) * ch, cw, ch, x, y, cw, ch);
  }

  private pixel(g: Ctx, name: string): void {
    const scale = this.name === 'bold' ? 2 : 1, m = pixelGlyph(name, scale);
    if (!m.on.some(Boolean)) return;
    const { cw, ch } = this;
    // Whole pixels first, then an exact area resize: at 720p, 1080p, 1440p and 4K nothing has to be resized at all.
    const k = Math.max(1, Math.ceil(cw / m.w)), [c, b] = canvas(m.w * k, m.h * k);
    b.fillStyle = 'rgba(0,0,0,0.92)';
    paint(b, scale === 2 ? grow(grow(m, true), false) : grow(m, false), k);
    b.globalCompositeOperation = 'source-over';
    b.fillStyle = '#fff';
    paint(b, m, k);
    g.imageSmoothingEnabled = c.width !== cw || c.height !== ch;
    g.imageSmoothingQuality = 'high';
    g.drawImage(c, 0, 0, cw, ch);
  }

  private vector(g: Ctx, name: string, color: string): void {
    const { cw, ch } = this;
    const pass = (outline: boolean): void => {
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = g.fillStyle = outline ? 'rgba(0,0,0,0.8)' : color;
      const extra = outline ? cw * 0.125 : 0;
      if (STROKES[name]) {
        g.save();
        const u = (cw * 0.62) / 4, v = (ch * 0.55) / 6;
        g.translate(cw * 0.19, ch * 0.235);
        g.lineWidth = cw * 0.14 + extra;
        for (const s of STROKES[name]) strokePath(g, s, u, v);
        g.restore();
      } else if (UNITS[name]) {
        const rows = UNITS[name], single = rows.length === 1 && rows[0].length === 1;
        const h = ch * (single ? 0.34 : 0.215), w = cw * (single ? 0.42 : 0.3);
        rows.forEach((r, j) => [...r].forEach((c, i) => {
          g.save();
          const bottom = ch * 0.785;
          g.translate(cw * 0.14 + i * (w + cw * 0.15), rows.length === 1 ? bottom - h : bottom - h * 2 - ch * 0.12 + j * (h + ch * 0.12));
          g.lineWidth = cw * (single ? 0.12 : 0.085) + extra * 0.8;
          for (const s of STROKES[c] ?? []) strokePath(g, s, w / 4, h / 6);
          g.restore();
        }));
      } else if (SYMBOLS[name] && !outline) {
        // The outline of a symbol is the symbol itself, stamped around its place.
        const [c, b] = canvas(cw, ch);
        b.scale(cw / 24, ch / 36);
        b.lineCap = 'round'; b.lineJoin = 'round';
        b.translate(12, 18); b.scale(0.86, 0.86); b.translate(-12, -18);
        b.fillStyle = b.strokeStyle = color;
        SYMBOLS[name](b);
        const [d, e] = canvas(cw, ch);
        const o = cw * 0.06;
        for (let i = 0; i < 16; i++) e.drawImage(c, Math.cos((i * Math.PI) / 8) * o, Math.sin((i * Math.PI) / 8) * o);
        e.globalCompositeOperation = 'source-in';
        e.fillStyle = '#000';
        e.fillRect(0, 0, cw, ch);
        g.globalAlpha = 0.8;
        g.drawImage(d, 0, 0);
        g.globalAlpha = 1;
        g.drawImage(c, 0, 0);
      }
    };
    pass(true);
    pass(false);
  }
}
