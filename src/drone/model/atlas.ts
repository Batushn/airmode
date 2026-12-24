// Printed things: shrink wraps, circuit boards, laser marks. Drawn once per build into one canvas so that the airframe stays a single draw call.
import * as THREE from 'three';
import type { UvRect } from './geo';
import type { Layout } from '../layout';
import type { BatterySpec } from '../parts/index';

type Ctx2 = CanvasRenderingContext2D;
const FONT = '"Barlow Condensed", "Roboto Condensed", "Arial Narrow", "DejaVu Sans Condensed", "Liberation Sans Narrow", sans-serif';

export function rng(seed: number): () => number { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function hash(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

const mix = (a: string, b: string, k: number): string => { const x = new THREE.Color(a), y = new THREE.Color(b); return `#${x.lerp(y, k).getHexString()}`; };

export class Atlas {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  private c: Ctx2;
  private x = 2; private y = 2; private row = 0;
  private cache = new Map<string, UvRect>();

  constructor(readonly size: number, private readonly scale: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = size;
    this.c = this.canvas.getContext('2d')!;
    this.c.fillStyle = '#808080'; this.c.fillRect(0, 0, size, size);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.premultiplyAlpha = false;
    this.texture.anisotropy = 8;
  }

  /** Reserves an area of w x h nominal pixels and draws into it. The rect has v pointing up, like three.js textures. */
  add(key: string, w: number, h: number, draw: (c: Ctx2, w: number, h: number) => void): UvRect {
    const old = this.cache.get(key);
    if (old) return old;
    const W = Math.ceil(w * this.scale), H = Math.ceil(h * this.scale), pad = 3;
    if (this.x + W + pad > this.size) { this.x = 2; this.y += this.row + pad * 2; this.row = 0; }
    const c = this.c, x = this.x, y = Math.min(this.y, this.size - H - 2);
    c.save(); c.translate(x, y); c.beginPath(); c.rect(-2, -2, W + 4, H + 4); c.clip(); c.scale(W / w, H / h);
    draw(c, w, h);
    c.restore();
    this.x += W + pad * 2; this.row = Math.max(this.row, H);
    const S = this.size, r: UvRect = [x / S, 1 - (y + H) / S, (x + W) / S, 1 - y / S];
    this.cache.set(key, r);
    return r;
  }
  dispose(): void { this.texture.dispose(); this.canvas.width = this.canvas.height = 1; }
}

function text(c: Ctx2, s: string, x: number, y: number, size: number, color: string, o: { weight?: number; align?: CanvasTextAlign; max?: number; italic?: boolean; space?: number } = {}): void {
  c.font = `${o.italic ? 'italic ' : ''}${o.weight ?? 700} ${size}px ${FONT}`;
  c.fillStyle = color; c.textAlign = o.align ?? 'left'; c.textBaseline = 'alphabetic';
  if (o.space && 'letterSpacing' in c) (c as unknown as { letterSpacing: string }).letterSpacing = `${o.space}px`;
  c.fillText(s, x, y, o.max);
  if (o.space && 'letterSpacing' in c) (c as unknown as { letterSpacing: string }).letterSpacing = '0px';
}
/** Metal shows through: alpha one half tells the shader to treat the pixel as gold or tin. */
function bare(c: Ctx2, color: string, path: () => void): void {
  c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.beginPath(); path(); c.fill();
  c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.5; c.fillStyle = color; c.beginPath(); path(); c.fill(); c.restore();
}

// ── Batteries
function art(c: Ctx2, w: number, h: number, b: BatterySpec, seed: number): void {
  const d = b.design, r = rng(seed);
  c.fillStyle = d.base; c.fillRect(-2, -2, w + 4, h + 4);
  c.save(); c.beginPath(); c.rect(-2, -2, w + 4, h + 4); c.clip();
  if (d.art === 'bolt') {
    c.fillStyle = d.accent; c.beginPath(); c.moveTo(w * 0.62, -4); c.lineTo(w * 1.02, -4); c.lineTo(w * 1.02, h + 4); c.lineTo(w * 0.76, h + 4); c.lineTo(w * 0.80, h * 0.56); c.lineTo(w * 0.60, h * 0.60); c.closePath(); c.fill();
    c.globalAlpha = 0.25; c.fillStyle = '#000'; for (let i = 0; i < 9; i++) c.fillRect(w * 0.62 + i * w * 0.045, -2, w * 0.012, h + 4);
  } else if (d.art === 'grid') {
    c.strokeStyle = d.accent; c.lineWidth = 1.5; c.globalAlpha = 0.5;
    const s = h / 7; for (let x = w * 0.42; x < w + s; x += s) for (let y = -s; y < h + s; y += s) if (r() > 0.25) { c.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; c.lineTo(x + Math.cos(a) * s * 0.52, y + (Math.round(x / s) % 2) * s * 0.5 + Math.sin(a) * s * 0.52); } c.closePath(); c.stroke(); if (r() > 0.75) { c.fillStyle = d.accent; c.fill(); } }
  } else if (d.art === 'wave') {
    for (let i = 0; i < 16; i++) { c.strokeStyle = mix(d.accent, d.base, i / 18); c.lineWidth = h * 0.035; c.beginPath(); for (let x = -5; x <= w + 5; x += 6) c.lineTo(x, h * (0.25 + i * 0.062) + Math.sin(x / w * 7 + i * 0.35) * h * 0.16); c.stroke(); }
    c.globalAlpha = 0.85; c.fillStyle = d.base; c.fillRect(0, 0, w * 0.52, h);
  } else if (d.art === 'topo') {
    c.strokeStyle = d.accent; c.lineWidth = 1.6; c.globalAlpha = 0.55;
    const f = (x: number, y: number) => Math.sin(x * 0.021 + 1.2) * 1.3 + Math.sin(y * 0.034 + x * 0.008) + Math.sin((x + y) * 0.013 + 2.1) * 1.4;
    for (let y = 0; y < h; y += 2.2) for (let x = 0; x < w; x += 2.2) { const v = f(x + seed % 97, y) * 3.2, e = Math.abs(v - Math.round(v)); if (e < 0.09) { c.fillStyle = d.accent; c.fillRect(x, y, 2.2, 2.2); } }
  } else if (d.art === 'stripe') {
    c.fillStyle = d.accent; for (let i = 0; i < 3; i++) { c.save(); c.translate(w * (0.7 + i * 0.09), h / 2); c.transform(1, 0, -0.45, 1, 0, 0); c.fillRect(0, -h, w * 0.05, h * 2); c.restore(); }
  } else { c.fillStyle = d.accent; c.fillRect(0, h * 0.86, w, h * 0.05); }
  c.restore();
}
/** Faces of a shrink wrapped pack: wide side, narrow side and front end. */
export function batteryFaces(a: Atlas, b: BatterySpec): { wide: UvRect; side: UvRect; end: UvRect } {
  const [w, h, l] = b.size_mm, k = b.cells <= 2 ? 11 : l > 120 ? 5 : 7.5, d = b.design, seed = hash(b.id);
  const wh = (b.capacity_mah * b.cells * (b.chem === 'liion' ? 3.6 : b.chem === 'lihv' ? 3.8 : 3.7) / 1000).toFixed(1), volt = ((b.chem === 'liion' ? 3.6 : b.chem === 'lihv' ? 3.8 : 3.7) * b.cells).toFixed(1);
  const big = `${b.capacity_mah}`;
  const face = (key: string, W: number, H: number, small: boolean) => a.add(`${b.id}-${key}`, W, H, (c) => {
    art(c, W, H, b, seed + (small ? 1 : 0));
    const u = H;
    text(c, b.brand.toUpperCase(), W * 0.05, u * 0.32, u * 0.27, d.ink, { weight: 900, italic: true, max: W * 0.5, space: u * 0.012 });
    text(c, big, W * 0.05, u * 0.68, u * 0.34, d.ink, { weight: 800, max: W * 0.4 });
    text(c, 'mAh', W * 0.05 + Math.min(W * 0.4, u * 0.17 * big.length) + u * 0.04, u * 0.68, u * 0.15, d.accent, { weight: 700 });
    text(c, `${b.cells}S${d.parallel > 1 ? `${d.parallel}P` : ''}  ${volt}V  ${b.c_rating}C  ${wh}Wh`, W * 0.05, u * 0.88, u * 0.13, d.ink, { weight: 600, max: W * 0.55 });
    text(c, b.name, W * 0.96, u * 0.3, u * 0.12, d.ink, { weight: 700, align: 'right', max: W * 0.34 });
    if (!small) {
      c.strokeStyle = d.ink; c.lineWidth = u * 0.009; c.globalAlpha = 0.85;
      for (let i = 0; i < 4; i++) { const x = W * 0.96 - (4 - i) * u * 0.16, y = u * 0.78, s = u * 0.1; c.strokeRect(x, y, s, s); c.beginPath(); c.moveTo(x + s * 0.2, y + s * 0.8); c.lineTo(x + s * 0.5, y + s * 0.2); c.lineTo(x + s * 0.8, y + s * 0.8); c.stroke(); }
      c.globalAlpha = 1; c.fillStyle = d.ink; const r = rng(seed); let x = W * 0.96 - u * 0.62; while (x < W * 0.96) { const q = u * 0.006 * (1 + Math.floor(r() * 3)); c.fillRect(x, u * 0.44, q, u * 0.2); x += q + u * 0.006 * (1 + Math.floor(r() * 2)); }
    }
    // Shrink wrap creases near the ends.
    const r = rng(seed + 5); c.globalAlpha = 0.07; for (let i = 0; i < 26; i++) { c.fillStyle = r() > 0.5 ? '#fff' : '#000'; const x = r() < 0.5 ? r() * W * 0.05 : W - r() * W * 0.05; c.fillRect(x, r() * H, 1 + r() * 3, H * r() * 0.5); }
    c.globalAlpha = 1;
  });
  return {
    wide: face('wide', l * k, w * k, false), side: face('side', l * k, h * k, true),
    end: a.add(`${b.id}-end`, w * k, h * k, (c, W, H) => { c.fillStyle = d.base; c.fillRect(-2, -2, W + 4, H + 4); c.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 1; i < b.cells; i++) c.fillRect(0, (H * i) / b.cells - 1.5, W, 3); text(c, `${b.cells}S`, W / 2, H * 0.62, H * 0.3, d.ink, { align: 'center', weight: 900 }); }),
  };
}

// ── Circuit boards
export interface PcbArt { key: string; mask: string; title: string; sub: string; pads: 'fc' | 'esc' | 'dense' | 'rf'; silk?: string }
/** `mm` is the board size; the drawing is 14 pixels per millimetre before the atlas scale. */
export function pcb(a: Atlas, p: PcbArt, w: number, l: number): UvRect {
  const k = Math.min(14, 520 / Math.max(w, l));
  return a.add(`pcb-${p.key}`, w * k, l * k, (c, W, H) => {
    const r = rng(hash(p.key)), mask = p.mask, trace = mix(mask, '#8fb0c0', 0.13), silk = p.silk ?? '#e6e8ea', gold = '#e2b45a', tin = '#c9cdd2';
    c.fillStyle = mask; c.fillRect(-2, -2, W + 4, H + 4);
    c.strokeStyle = trace; c.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
      c.lineWidth = k * (0.12 + r() * 0.22); let x = r() * W, y = r() * H; c.beginPath(); c.moveTo(x, y);
      for (let j = 0; j < 4; j++) { const d = Math.floor(r() * 8) * Math.PI / 4, s = k * (1 + r() * 5); x += Math.cos(d) * s; y += Math.sin(d) * s; c.lineTo(x, y); } c.stroke();
    }
    c.fillStyle = trace; for (let i = 0; i < 7; i++) c.fillRect(r() * W * 0.8, r() * H * 0.8, k * (3 + r() * 7), k * (2 + r() * 5));
    for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * H; bare(c, gold, () => c.arc(x, y, k * 0.14, 0, 7)); }
    const pad = (x: number, y: number, pw: number, ph: number, m = gold) => bare(c, m, () => c.roundRect(x - pw / 2, y - ph / 2, pw, ph, Math.min(pw, ph) * 0.25));
    if (p.pads === 'fc' || p.pads === 'dense') {
      const n = Math.floor(W / (k * 2.1));
      for (let i = 1; i < n; i++) if (Math.abs(i / n - 0.5) > 0.13) { pad((W * i) / n, H - k * 1.1, k * 1.25, k * 1.5); pad((W * i) / n, k * 1.1, k * 1.25, k * 1.5); text(c, ['5V', 'G', 'T1', 'R1', '9V', 'LED', 'T2', 'R2', 'BZ', 'SDA'][i % 10], (W * i) / n, H - k * 2.2, k * 0.95, silk, { align: 'center', weight: 600 }); }
      for (let i = 1; i < 9; i++) if (Math.abs(i / 9 - 0.5) > 0.2) { pad(k * 1.1, (H * i) / 9, k * 1.4, k * 1.2); pad(W - k * 1.1, (H * i) / 9, k * 1.4, k * 1.2); }
    } else if (p.pads === 'esc') {
      for (const sx of [0, 1]) for (const sy of [0, 1]) for (let i = 0; i < 3; i++) pad(sx ? W - k * 1.6 : k * 1.6, (sy ? H * 0.66 : H * 0.12) + i * k * 2.9 + k, k * 2.6, k * 2.2, tin);
      pad(W * 0.38, H - k * 1.9, k * 5, k * 3.2, tin); pad(W * 0.62, H - k * 1.9, k * 5, k * 3.2, tin);
      text(c, 'BAT+', W * 0.38, H - k * 4, k * 1.3, silk, { align: 'center' }); text(c, 'GND', W * 0.62, H - k * 4, k * 1.3, silk, { align: 'center' });
    } else for (let i = 1; i < 8; i++) pad((W * i) / 8, H - k * 0.9, k * 1, k * 1.2);
    c.strokeStyle = silk; c.lineWidth = k * 0.12; c.globalAlpha = 0.8;
    for (let i = 0; i < 12; i++) { const x = W * (0.12 + 0.7 * r()), y = H * (0.12 + 0.7 * r()), s = k * (0.8 + r() * 1.4); c.strokeRect(x, y, s * 1.6, s); text(c, `${'CRUL'[Math.floor(r() * 4)]}${Math.floor(r() * 90)}`, x, y - k * 0.2, k * 0.7, silk, { weight: 400 }); }
    c.globalAlpha = 1;
    text(c, p.title, W / 2, H * 0.60, Math.min(k * 2.6, W / p.title.length * 1.5), silk, { align: 'center', weight: 900, italic: true, max: W * 0.7 });
    text(c, p.sub, W / 2, H * 0.60 + k * 1.9, k * 1.35, silk, { align: 'center', weight: 600, max: W * 0.7 });
  });
}
/** Lid of an integrated circuit with laser marking. */
export function chip(a: Atlas, name: string, code: string, base = '#17181b'): UvRect {
  return a.add(`chip-${name}-${code}`, 110, 110, (c, W, H) => {
    c.fillStyle = base; c.fillRect(-2, -2, W + 4, H + 4); c.fillStyle = 'rgba(255,255,255,.05)'; const r = rng(hash(name + code)); for (let i = 0; i < 260; i++) c.fillRect(r() * W, r() * H, 1, 1);
    text(c, name, W / 2, H * 0.44, 22, '#8d9298', { align: 'center', weight: 600, max: W * 0.8 }); text(c, code, W / 2, H * 0.66, 17, '#767b82', { align: 'center', weight: 400, max: W * 0.8 });
    c.fillStyle = '#5c6067'; c.beginPath(); c.arc(W * 0.14, H * 0.86, 4, 0, 7); c.fill();
  });
}
/** Flat label: brand mark plus one line. */
export function plaque(a: Atlas, key: string, w: number, h: number, o: { base: string; ink: string; accent?: string; big: string; small?: string; border?: boolean }): UvRect {
  const k = Math.min(14, 420 / Math.max(w, h));
  return a.add(`plaque-${key}`, w * k, h * k, (c, W, H) => {
    c.fillStyle = o.base; c.fillRect(-2, -2, W + 4, H + 4);
    if (o.accent) { c.fillStyle = o.accent; c.fillRect(0, H * 0.9, W, H * 0.1); }
    if (o.border) { c.strokeStyle = o.ink; c.globalAlpha = 0.5; c.lineWidth = 2; c.strokeRect(5, 5, W - 10, H - 10); c.globalAlpha = 1; }
    const s = Math.min(H * (o.small ? 0.42 : 0.6), (W * 1.6) / o.big.length);
    text(c, o.big, W / 2, o.small ? H * 0.52 : H * 0.5 + s * 0.35, s, o.ink, { align: 'center', weight: 900, italic: true, max: W * 0.9 });
    if (o.small) text(c, o.small, W / 2, H * 0.8, Math.min(H * 0.2, (W * 1.7) / o.small.length), o.ink, { align: 'center', weight: 500, max: W * 0.88 });
  });
}
/** Band around a motor bell. */
export function bellBand(a: Atlas, l: Layout, base: string): UvRect {
  const m = l.motor;
  return a.add(`bell-${m.id}-${base}`, 1000, 64, (c, W, H) => {
    c.fillStyle = base; c.fillRect(-2, -2, W + 4, H + 4);
    const ink = new THREE.Color(base).getHSL({ h: 0, s: 0, l: 0 }).l > 0.55 ? '#2a2c30' : '#b9bdc4';
    for (let i = 0; i < 2; i++) { text(c, m.brand.toUpperCase(), 40 + i * 500, 44, 38, ink, { weight: 900, italic: true, space: 3 }); text(c, `${m.stator}  ${m.kv}KV`, 235 + i * 500, 43, 32, ink, { weight: 600, space: 1 }); }
  });
}
/** Screen and front of an action camera. */
export function actionCamFaces(a: Atlas): { front: UvRect; back: UvRect; side: UvRect } {
  return {
    front: a.add('ac-front', 420, 300, (c, W, H) => {
      c.fillStyle = '#25272b'; c.fillRect(-2, -2, W + 4, H + 4); c.fillStyle = '#0b0c0e'; c.beginPath(); c.roundRect(28, 84, 170, 178, 16); c.fill();
      c.fillStyle = '#15303a'; c.fillRect(42, 98, 142, 118); text(c, '00:12', 113, 172, 42, '#dff4ff', { align: 'center', weight: 600 }); text(c, 'ACTIO', 40, 58, 40, '#d7dade', { weight: 900, italic: true }); text(c, '4K120', 113, 246, 20, '#8a9096', { align: 'center' });
    }),
    back: a.add('ac-back', 420, 300, (c, W, H) => {
      c.fillStyle = '#25272b'; c.fillRect(-2, -2, W + 4, H + 4); c.fillStyle = '#050607'; c.beginPath(); c.roundRect(18, 22, W - 36, H - 60, 12); c.fill();
      const g = c.createLinearGradient(0, 30, 0, 230); g.addColorStop(0, '#1c3a55'); g.addColorStop(0.55, '#5b7280'); g.addColorStop(0.56, '#2d3a2a'); g.addColorStop(1, '#141a12'); c.fillStyle = g; c.fillRect(30, 34, W - 60, H - 84);
      c.fillStyle = '#e03b30'; c.beginPath(); c.arc(54, 60, 9, 0, 7); c.fill(); text(c, '2:41', 72, 68, 26, '#fff', { weight: 600 }); text(c, '87%', W - 44, 68, 24, '#fff', { weight: 600, align: 'right' });
    }),
    side: a.add('ac-side', 200, 300, (c, W, H) => { c.fillStyle = '#25272b'; c.fillRect(-2, -2, W + 4, H + 4); c.fillStyle = '#1b1c20'; for (let i = 0; i < 9; i++) c.fillRect(40, 60 + i * 20, 120, 9); }),
  };
}
