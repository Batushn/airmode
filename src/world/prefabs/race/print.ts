// Printed graphics of the race equipment. Sponsors are invented. Lettering is drawn from strokes so that it looks the same on every computer.
import * as THREE from 'three';
import { device } from '../../../core/device';
import type { WorldPrefabContext } from '../context';
import type { PrefabContext } from '../../../core/types';

type C = CanvasRenderingContext2D;
type Stroke = readonly (readonly [number, number])[];

// ───────────────────────────── Lettering, 4 x 6 grid

const O: Stroke = [[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0]];
const GLYPHS: Record<string, { w: number; s: readonly Stroke[] }> = {
  A: { w: 4, s: [[[0, 6], [0, 1], [1, 0], [3, 0], [4, 1], [4, 6]], [[0, 3.7], [4, 3.7]]] },
  B: { w: 4, s: [[[0, 3], [3, 3], [4, 2.1], [4, 1], [3, 0], [0, 0], [0, 6], [3, 6], [4, 5], [4, 3.9], [3, 3]]] },
  C: { w: 4, s: [[[4, 1.4], [4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4.6]]] },
  D: { w: 4, s: [[[0, 6], [0, 0], [3, 0], [4, 1], [4, 5], [3, 6], [0, 6], [0, 0]]] },
  E: { w: 3.8, s: [[[3.8, 0], [0, 0], [0, 6], [3.8, 6]], [[0, 3], [3.3, 3]]] },
  F: { w: 3.8, s: [[[3.8, 0], [0, 0], [0, 6]], [[0, 3], [3.3, 3]]] },
  G: { w: 4, s: [[[4, 1.4], [4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 3.2], [2.2, 3.2]]] },
  H: { w: 4, s: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]] },
  I: { w: 0, s: [[[0, 0], [0, 6]]] },
  J: { w: 3.6, s: [[[3.6, 0], [3.6, 5], [2.6, 6], [1, 6], [0, 5], [0, 4.4]]] },
  K: { w: 4, s: [[[0, 0], [0, 6]], [[4, 0], [1.2, 3], [4, 6]], [[0, 3], [1.2, 3]]] },
  L: { w: 3.6, s: [[[0, 0], [0, 6], [3.6, 6]]] },
  M: { w: 5, s: [[[0, 6], [0, 0], [2.5, 3.4], [5, 0], [5, 6]]] },
  N: { w: 4, s: [[[0, 6], [0, 0], [4, 6], [4, 0]]] },
  O: { w: 4, s: [O] },
  P: { w: 4, s: [[[0, 6], [0, 0], [3, 0], [4, 1], [4, 2.6], [3, 3.6], [0, 3.6]]] },
  Q: { w: 4, s: [O, [[2.4, 4.2], [4.3, 6.3]]] },
  R: { w: 4, s: [[[0, 6], [0, 0], [3, 0], [4, 1], [4, 2.5], [3, 3.4], [0, 3.4]], [[2, 3.4], [4, 6]]] },
  S: { w: 4, s: [[[4, 1.3], [4, 1], [3, 0], [1, 0], [0, 1], [0, 2], [1, 3], [3, 3], [4, 4], [4, 5], [3, 6], [1, 6], [0, 5], [0, 4.7]]] },
  T: { w: 4, s: [[[0, 0], [4, 0]], [[2, 0], [2, 6]]] },
  U: { w: 4, s: [[[0, 0], [0, 5], [1, 6], [3, 6], [4, 5], [4, 0]]] },
  V: { w: 4.2, s: [[[0, 0], [2.1, 6], [4.2, 0]]] },
  W: { w: 5.8, s: [[[0, 0], [1.3, 6], [2.9, 1.6], [4.5, 6], [5.8, 0]]] },
  X: { w: 4, s: [[[0, 0], [4, 6]], [[4, 0], [0, 6]]] },
  Y: { w: 4, s: [[[0, 0], [2, 3.1], [4, 0]], [[2, 3.1], [2, 6]]] },
  Z: { w: 4, s: [[[0, 0], [4, 0], [0, 6], [4, 6]]] },
  0: { w: 4, s: [O] },
  1: { w: 1.4, s: [[[0, 1.2], [1.4, 0], [1.4, 6]]] },
  2: { w: 4, s: [[[0, 1.3], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2.4], [0, 6], [4, 6]]] },
  3: { w: 4, s: [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [3, 3], [4, 4], [4, 5], [3, 6], [1, 6], [0, 5]], [[1.4, 3], [3, 3]]] },
  4: { w: 4, s: [[[3, 6], [3, 0], [0, 4.2], [4, 4.2]]] },
  5: { w: 4, s: [[[4, 0], [0, 0], [0, 2.6], [3, 2.6], [4, 3.6], [4, 5], [3, 6], [1, 6], [0, 5]]] },
  6: { w: 4, s: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 3.7], [3, 2.7], [0, 2.7]]] },
  7: { w: 4, s: [[[0, 0], [4, 0], [1.4, 6]]] },
  8: { w: 4, s: [[[1, 3], [0, 2], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [3, 3], [1, 3], [0, 4], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3]]] },
  9: { w: 4, s: [[[0, 5], [1, 6], [3, 6], [4, 5], [4, 1], [3, 0], [1, 0], [0, 1], [0, 2.3], [1, 3.3], [4, 3.3]]] },
  '-': { w: 2, s: [[[0, 3], [2, 3]]] },
  '+': { w: 3, s: [[[0, 3], [3, 3]], [[1.5, 1.5], [1.5, 4.5]]] },
  '.': { w: 0.2, s: [[[0, 5.4], [0, 6.1]]] },
  ':': { w: 0.2, s: [[[0, 1.3], [0, 2.3]], [[0, 4], [0, 5]]] },
  '/': { w: 3, s: [[[0, 6.4], [3, -0.4]]] },
  '!': { w: 0.2, s: [[[0, 0], [0, 4]], [[0, 5.2], [0, 6.1]]] },
  '>': { w: 3, s: [[[0, 0.6], [2.6, 3], [0, 5.4]]] },
};
export const glyph = (c: string): { w: number; s: readonly Stroke[] } | undefined => GLYPHS[c.toUpperCase()];

const SPACE = 2.6;
const GAP = 1.75;
const KERN: Record<string, number> = { LT: 1.5, LY: 1.4, LV: 1.3, LW: 0.8, TA: 0.7, AT: 0.7, AV: 0.9, VA: 0.9, AY: 0.8, YA: 0.8, FA: 0.6, PA: 0.6, TJ: 0.7, VO: 0.3, OV: 0.3, YO: 0.4, OY: 0.4, '74': 0.6, '71': 0.4 };
/** Distance from the origin of a letter to the next one. */
export const advance = (ch: string, next: string | undefined): number => (ch === ' ' ? SPACE : (GLYPHS[ch]?.w ?? 3) + GAP - (KERN[ch + (next ?? '')] ?? 0));
/** Width of a text in units of its height. */
export function textWidth(s: string, weight = 1.1): number {
  let w = 0;
  const t = s.toUpperCase();
  for (let i = 0; i < t.length; i++) w += advance(t[i]!, t[i + 1]);
  return Math.max(0, w - GAP + weight) / (6 + weight);
}
/** Text with cap height `h`, x, y = left/centre/right of the vertical middle. */
export function text(c: C, s: string, x: number, y: number, h: number, o: { align?: 'left' | 'center' | 'right'; weight?: number; slant?: number; maxWidth?: number } = {}): void {
  const weight = o.weight ?? 1.15;
  let w = textWidth(s, weight) * h;
  if (o.maxWidth && w > o.maxWidth) { h *= o.maxWidth / w; w = o.maxWidth; }
  const k = h / (6 + weight);
  c.save();
  c.translate(x - (o.align === 'center' ? w / 2 : o.align === 'right' ? w : 0), y - h / 2);
  c.transform(1, 0, -(o.slant ?? 0), 1, ((o.slant ?? 0) * h) / 2, 0);
  c.scale(k, k);
  c.translate(weight / 2, weight / 2);
  c.lineWidth = weight;
  c.lineJoin = 'miter';
  c.miterLimit = 2.2;
  c.lineCap = 'butt';
  const letters = s.toUpperCase();
  for (let n = 0; n < letters.length; n++) {
    const ch = letters[n]!, step = advance(ch, letters[n + 1]);
    if (ch === ' ') { c.translate(step, 0); continue; }
    const g = GLYPHS[ch] ?? GLYPHS['-']!;
    c.beginPath();
    for (const st of g.s) st.forEach((p, i) => {
      // stroke ends reach the cap height and baseline
      const end = i === 0 || i === st.length - 1;
      const ext = end && st.length > 1 ? extension(st, i, weight) : [0, 0];
      if (i === 0) c.moveTo(p[0] + ext[0]!, p[1] + ext[1]!); else c.lineTo(p[0] + ext[0]!, p[1] + ext[1]!);
    });
    c.stroke();
    c.translate(step, 0);
  }
  c.restore();
}
function extension(st: Stroke, i: number, w: number): [number, number] {
  const p = st[i]!, q = i === 0 ? st[1]! : st[i - 1]!;
  const dx = p[0] - q[0], dy = p[1] - q[1], l = Math.hypot(dx, dy) || 1;
  // Only ends on the outline of the letter grow, inner ends would poke through other strokes
  const outer = p[1] <= 0 || p[1] >= 6 || Math.abs(dy) < 1e-6;
  return outer ? [(dx / l) * w * 0.5, (dy / l) * w * 0.5] : [0, 0];
}

// ───────────────────────────── Sponsors

export interface Brand { id: string; name: string; tag: string; color: string; ink: string; mark(c: C, s: number): void }
const poly = (c: C, pts: readonly (readonly [number, number])[]) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill(); };

/** Marks are drawn in a -0.5..0.5 box with the current fill style. */
export const BRANDS: Brand[] = [
  { id: 'airmode', name: 'AIRMODE', tag: 'FLY OPEN', color: '#f26a1b', ink: '#ffffff', mark(c) {
    // four discs around a rising wedge
    for (const [x, y] of [[-0.33, -0.33], [0.33, -0.33], [-0.33, 0.33], [0.33, 0.33]] as const) { c.beginPath(); c.arc(x, y, 0.17, 0, 7); c.arc(x, y, 0.09, 0, 7, true); c.fill('evenodd'); }
    poly(c, [[0, -0.3], [0.2, 0.26], [0, 0.12], [-0.2, 0.26]]);
  } },
  { id: 'kestrix', name: 'KESTRIX', tag: 'RACE MOTORS', color: '#101418', ink: '#ffd21f', mark(c) {
    poly(c, [[-0.5, -0.28], [0, 0.02], [0.5, -0.28], [0.18, 0.12], [0, 0.45], [-0.18, 0.12]]);
  } },
  { id: 'volterra', name: 'VOLTERRA', tag: 'POWER CELLS', color: '#0c5f4c', ink: '#eafff4', mark(c) {
    poly(c, [[0.14, -0.5], [-0.32, 0.08], [-0.04, 0.08], [-0.14, 0.5], [0.32, -0.1], [0.04, -0.1]]);
  } },
  { id: 'nordprop', name: 'NORDPROP', tag: 'PROPELLERS', color: '#12459c', ink: '#ffffff', mark(c) {
    for (let i = 0; i < 3; i++) { c.save(); c.rotate((i * Math.PI * 2) / 3); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(0.2, -0.12, 0.24, -0.42, 0.02, -0.5); c.bezierCurveTo(-0.08, -0.35, -0.06, -0.15, 0, 0); c.fill(); c.restore(); }
  } },
  { id: 'gyrello', name: 'GYRELLO', tag: 'FLIGHT CONTROL', color: '#7a1f6e', ink: '#fff1fb', mark(c) {
    c.lineWidth = 0.09; c.strokeStyle = c.fillStyle;
    c.beginPath(); c.ellipse(0, 0, 0.45, 0.17, 0.5, 0, 7); c.stroke();
    c.beginPath(); c.ellipse(0, 0, 0.45, 0.17, -0.5, 0, 7); c.stroke();
    c.beginPath(); c.arc(0, 0, 0.1, 0, 7); c.fill();
  } },
  { id: 'signal9', name: 'SIGNAL 9', tag: 'RADIO LINKS', color: '#c8202f', ink: '#ffffff', mark(c) {
    c.lineWidth = 0.11; c.strokeStyle = c.fillStyle;
    for (const r of [0.22, 0.42]) { c.beginPath(); c.arc(-0.2, 0.25, r * 1.3, -1.45, -0.1); c.stroke(); }
    c.beginPath(); c.arc(-0.2, 0.25, 0.1, 0, 7); c.fill();
  } },
  { id: 'poyraz', name: 'POYRAZ', tag: 'FPV GEAR', color: '#e9ecef', ink: '#16324f', mark(c) {
    c.lineWidth = 0.1; c.strokeStyle = c.fillStyle; c.lineCap = 'round';
    for (const [y, l] of [[-0.24, 0.3], [0, 0.42], [0.24, 0.2]] as const) { c.beginPath(); c.moveTo(-0.45, y); c.lineTo(l - 0.12, y); c.arc(l - 0.12, y - 0.11, 0.11, Math.PI / 2, -2.4, true); c.stroke(); }
  } },
  { id: 'halyard', name: 'HALYARD', tag: 'FRAMES', color: '#1c1f24', ink: '#8fe04b', mark(c) {
    poly(c, [[-0.45, -0.45], [-0.2, -0.45], [0, -0.12], [0.2, -0.45], [0.45, -0.45], [0.14, 0], [0.45, 0.45], [0.2, 0.45], [0, 0.12], [-0.2, 0.45], [-0.45, 0.45], [-0.14, 0]]);
  } },
];
export const brand = (id: string): Brand => BRANDS.find((b) => b.id === id) ?? BRANDS[0]!;

/** Mark and name in one line, centred, height `h`. */
export function logo(c: C, b: Brand, x: number, y: number, h: number, ink: string, o: { tag?: boolean; maxWidth?: number; mark?: boolean } = {}): void {
  const mark = o.mark ?? true;
  const slant = 0.16;
  let w = textWidth(b.name) * h + (mark ? h * 1.45 : 0);
  if (o.maxWidth && w > o.maxWidth) { h *= o.maxWidth / w; w = o.maxWidth; }
  c.save();
  c.fillStyle = c.strokeStyle = ink;
  const lift = o.tag ? h * 0.2 : 0;
  if (mark) { c.save(); c.translate(x - w / 2 + h * 0.55, y); c.scale(h * 1.15, h * 1.15); b.mark(c, 1); c.restore(); }
  text(c, b.name, x - w / 2 + (mark ? h * 1.45 : 0), y - lift, h * (o.tag ? 0.74 : 1), { slant });
  if (o.tag) text(c, b.tag, x - w / 2 + (mark ? h * 1.45 : 0), y + h * 0.42, h * 0.24, { slant, weight: 0.9 });
  c.restore();
}

// ───────────────────────────── Paint helpers

export const shade = (hex: string, k: number): string => { const c = new THREE.Color(hex); const h = { h: 0, s: 0, l: 0 }; c.getHSL(h); return `#${c.setHSL(h.h, h.s, Math.min(1, Math.max(0, h.l * k))).getHexString()}`; };
export const inkOn = (hex: string): string => { const c = new THREE.Color(hex); return c.r * 0.3 + c.g * 0.6 + c.b * 0.1 > 0.22 ? '#14171b' : '#f5f6f7'; };

export function checker(c: C, x: number, y: number, w: number, h: number, s: number, a = '#111417', b = '#f1f1ee'): void {
  c.fillStyle = b; c.fillRect(x, y, w, h);
  c.fillStyle = a;
  const nx = Math.max(1, Math.round(w / s)), ny = Math.max(1, Math.round(h / s));
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if ((i + j) % 2 === 0) c.fillRect(x + (i * w) / nx, y + (j * h) / ny, w / nx + 0.0005, h / ny + 0.0005);
}
export function hazard(c: C, x: number, y: number, w: number, h: number, s: number, a: string, b: string, lean = 1): void {
  c.save();
  c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.fillStyle = b; c.fillRect(x, y, w, h);
  c.fillStyle = a;
  for (let i = -Math.ceil(h / s) * 2; i * s < w + h; i += 2) { c.beginPath(); c.moveTo(x + i * s, y + h); c.lineTo(x + (i + 1) * s, y + h); c.lineTo(x + (i + 1) * s + h * lean, y); c.lineTo(x + i * s + h * lean, y); c.fill(); }
  c.restore();
}
/** Dust, splashes and faded patches over a finished print. Seeded, so the same print is always equally dirty. */
export function weather(c: C, w: number, h: number, amount: number, ground = true): void {
  let a = 7;
  const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  c.save();
  for (let i = 0; i < 26; i++) {
    const x = r() * w, y = r() * h, s = (0.1 + r() * 0.35) * Math.min(w, h);
    const g = c.createRadialGradient(x, y, 0, x, y, s);
    const light = r() > 0.5;
    g.addColorStop(0, light ? `rgba(255,250,240,${0.07 * amount})` : `rgba(52,44,34,${0.1 * amount})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x - s, y - s, s * 2, s * 2);
  }
  if (ground) {
    const g = c.createLinearGradient(0, h, 0, h * 0.72);
    g.addColorStop(0, `rgba(96,76,52,${0.42 * amount})`);
    g.addColorStop(0.4, `rgba(96,76,52,${0.14 * amount})`);
    g.addColorStop(1, 'rgba(96,76,52,0)');
    c.fillStyle = g;
    c.fillRect(0, h * 0.7, w, h * 0.3);
    c.fillStyle = `rgba(82,64,42,${0.5 * amount})`;
    for (let i = 0; i < 160; i++) { const k = r(); c.beginPath(); c.arc(r() * w, h - k * k * h * 0.3, (0.001 + r() * r() * 0.006) * Math.max(w, h), 0, 7); c.fill(); }
  }
  c.strokeStyle = `rgba(30,28,26,${0.12 * amount})`;
  c.lineWidth = Math.max(w, h) * 0.0012;
  for (let i = 0; i < 14; i++) { const x = r() * w, y = r() * h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 0.1 * w, y + r() * 0.12 * h); c.stroke(); }
  c.restore();
}
/** Folded hem with a line of stitches inside a rectangle. */
export function hem(c: C, x: number, y: number, w: number, h: number, inset: number, dark = 'rgba(0,0,0,0.28)', thread = 'rgba(255,255,255,0.32)'): void {
  c.save();
  c.lineWidth = inset * 0.22; c.strokeStyle = dark;
  c.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
  c.lineWidth = Math.min(inset * 0.12, 0.0026); c.strokeStyle = thread; c.setLineDash([0.007, 0.004]);
  c.strokeRect(x + inset * 0.72, y + inset * 0.72, w - inset * 1.44, h - inset * 1.44);
  c.restore();
}

// ───────────────────────────── Textures and materials

const textures = new Map<string, THREE.Texture>();
const shared = new Set<THREE.Texture>();
export interface CanvasOpts { data?: boolean; repeat?: boolean; mip?: boolean }
/** Canvas texture, drawn once per key. `draw` gets a context scaled so that the picture is w x h units large with y down. */
export function canvasTexture(key: string, pxW: number, pxH: number, w: number, h: number, draw: (c: C) => void, o: CanvasOpts = {}): THREE.Texture {
  let t = textures.get(key);
  if (t) return t;
  if (typeof document === 'undefined') t = new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1);
  else {
    const el = document.createElement('canvas');
    // A phone keeps every texture in the memory the system takes the tab away for. Half the side is a quarter of it, and on a small
    // screen the prints still have more pixels than they cover.
    if (device.mobile && pxW * pxH > 512 * 512) { pxW = Math.max(4, Math.round(pxW / 8) * 4); pxH = Math.max(4, Math.round(pxH / 8) * 4); }
    el.width = pxW; el.height = pxH;
    const c = el.getContext('2d')!;
    c.scale(pxW / w, pxH / h);
    draw(c);
    t = new THREE.CanvasTexture(el);
    // The canvas would stay in RAM for ever otherwise. Repeating ones are cloned and uploaded again, they are small.
    if (!o.repeat) t.onUpdate = () => { el.width = el.height = 0; t!.onUpdate = null as never; };
  }
  t.colorSpace = o.data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  t.needsUpdate = true;
  textures.set(key, t);
  shared.add(t);
  return t;
}

/** Tileable normal map from a height function on the unit square, slopes in units of `strength`. */
export function normalTexture(key: string, n: number, height: (x: number, y: number) => number, strength: number): THREE.Texture {
  let t = textures.get(key);
  if (t) return t;
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = height(x / n, y / n);
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (h[y * n + ((x + 1) % n)]! - h[y * n + ((x + n - 1) % n)]!) * strength * n * 0.5, dy = (h[((y + 1) % n) * n + x]! - h[((y + n - 1) % n) * n + x]!) * strength * n * 0.5;
    const l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    d[i] = 127.5 - (dx / l) * 127.5; d[i + 1] = 127.5 - (dy / l) * 127.5; d[i + 2] = 127.5 + 127.5 / l; d[i + 3] = 255;
  }
  t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  textures.set(key, t);
  shared.add(t);
  return t;
}

/** Normal map from the brightness of a picture that is painted like a print. */
export function reliefTexture(key: string, n: number, draw: (c: C) => void, strength: number): THREE.Texture {
  if (typeof document === 'undefined') return normalTexture(key, 4, () => 0, 0);
  const hit = textures.get(key);
  if (hit) return hit;
  const el = document.createElement('canvas');
  el.width = el.height = n;
  const c = el.getContext('2d', { willReadFrequently: true })!;
  c.scale(n, n);
  draw(c);
  const d = c.getImageData(0, 0, n, n).data;
  return normalTexture(key, n, (x, y) => d[(Math.round((1 - y) * n - 1 + n) % n * n + Math.round(x * n) % n) * 4]! / 255, strength);
}

/** Periodic value noise on the unit square with `f` cells per side. */
export function tileNoise(x: number, y: number, f: number, seed = 0, fy = f): number {
  const hash = (i: number, j: number) => { const a = Math.sin(((i % f) + f) % f * 127.1 + (((j % fy) + fy) % fy) * 311.7 + seed * 74.7) * 43758.5453; return a - Math.floor(a); };
  const X = x * f, Y = y * fy, i = Math.floor(X), j = Math.floor(Y), s = (t: number) => t * t * (3 - 2 * t), u = s(X - i), v = s(Y - j);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** Fabric pulled at its corners: long shallow folds along both diagonals over soft bulges. Sheared by whole tiles, so it still repeats. */
export const clothNormal = (): THREE.Texture => normalTexture('cloth', 256, (x, y) => {
  const w = 0.035 * tileNoise(x, y, 3, 3);
  const a = tileNoise(x + y + w, y, 7, 2, 2), b = tileNoise(x - y + w, y, 6, 5, 1), c = tileNoise(x + 2 * y, y - w, 13, 8, 3);
  const m = tileNoise(x, y, 3, 11), k = tileNoise(x, y, 4, 12); // folds come in patches
  return tileNoise(x, y, 3, 1) * 0.026 + a * a * 0.03 * m * m + b * b * 0.024 * k * k + c * 0.003;
}, 0.8);
export const foamNormal = (): THREE.Texture => normalTexture('foam', 128, (x, y) => tileNoise(x, y, 32, 4) * 0.5 + tileNoise(x, y, 64, 5) * 0.5, 0.012);

/** Contexts (one per world) with the materials made for them. Prints are shared by all worlds and freed with the last one. */
const perContext = new Map<PrefabContext, Map<string, THREE.Material>>();
function release(ctx: PrefabContext): void {
  const mats = perContext.get(ctx);
  perContext.delete(ctx);
  for (const m of mats?.values() ?? []) {
    // Clones of a print carry their own offset or repeat
    for (const v of Object.values(m)) if (v instanceof THREE.Texture && !shared.has(v)) v.dispose();
    m.dispose();
  }
  if (perContext.size) return;
  for (const t of textures.values()) t.dispose();
  textures.clear();
  shared.clear();
}
const texturesOf = (m: THREE.Material): THREE.Texture[] => Object.values(m).filter((v): v is THREE.Texture => v instanceof THREE.Texture);
/** Frees prints of colours and numbers that were tried in the editor and dropped again. Small tiling pictures stay. */
function trim(ctx: PrefabContext, used: ReadonlySet<THREE.Material>): void {
  const mats = perContext.get(ctx);
  if (!mats) return;
  for (const [key, m] of mats) {
    if (used.has(m)) continue;
    for (const t of texturesOf(m)) if (!shared.has(t)) t.dispose();
    m.dispose();
    mats.delete(key);
  }
  const live = new Set([...perContext.values()].flatMap((l) => [...l.values()].flatMap(texturesOf)));
  for (const [key, t] of textures) if (t.wrapS === THREE.ClampToEdgeWrapping && !live.has(t)) { t.dispose(); textures.delete(key); shared.delete(t); }
}
/** Materials a prefab makes itself, one per key and world. They run through the world patch like all others. */
export function custom<T extends THREE.Material>(ctx: PrefabContext, key: string, make: () => T, o: { wind?: boolean } = {}): T {
  let m = perContext.get(ctx);
  if (!m) {
    perContext.set(ctx, (m = new Map()));
    const w = ctx as Partial<WorldPrefabContext>;
    w.onDispose?.(() => release(ctx));
    w.onTrim?.((used) => trim(ctx, used));
  }
  const hit = m.get(key);
  if (hit) return hit as T;
  let mat = make();
  mat.name = `race ${key}`;
  if (ctx.patch) mat = ctx.patch(mat, o);
  mat.userData.sways = o.wind === true;
  m.set(key, mat);
  return mat;
}
/** Printed cloth. UV 0..1 covers the picture; `size` in metres keeps the folds at real scale. */
export function clothMaterial(ctx: PrefabContext, key: string, map: THREE.Texture, size: [number, number], o: { roughness?: number; normal?: number; doubleSide?: boolean; alphaTest?: number } = {}): THREE.MeshStandardMaterial {
  return custom(ctx, `cloth ${key}`, () => {
    const normal = clothNormal().clone();
    normal.repeat.set(size[0] / 0.9, size[1] / 0.9);
    return new THREE.MeshStandardMaterial({ map, normalMap: normal, normalScale: new THREE.Vector2(o.normal ?? 0.9, o.normal ?? 0.9), roughness: o.roughness ?? 0.72, metalness: 0, side: o.doubleSide ? THREE.DoubleSide : THREE.FrontSide, alphaTest: o.alphaTest ?? 0 });
  }, { wind: true });
}
