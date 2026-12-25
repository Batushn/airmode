// Canvas helpers shared by the charts of the analyser. The categorical colours are checked for colour blind separation on the
// graphite panel; this log is always the yellow needle, the log it is compared with always the blue ghost.
import { MinMax } from '../../core/analysis/minmax';
import { decimal } from '../kit/units';

export const COLOR = {
  a: '#ffc629', b: '#58a6f5', target: '#f1f3f0', raw: '#6f7e86',
  /** P I D F and motors 1 to 4 */
  four: ['#4f97ea', '#d9661f', '#1fae95', '#bd9420'],
  text: '#a3b0b6', grid: 'rgb(255 255 255 / .1)', axis: 'rgb(255 255 255 / .36)', surface: '#1c2327', loss: '#f0503c', gain: '#43c07c',
} as const;

const RAMP: [number, number, number][] = [[17, 23, 26], [14, 50, 98], [23, 87, 172], [51, 140, 237], [132, 185, 243], [214, 232, 252]];
/** One hue from the panel colour to near white: more light is more. */
export function ramp(t: number, from = 0): [number, number, number] {
  const p = Math.max(0, Math.min(1, from + t * (1 - from))) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(p));
  const f = p - i;
  return [0, 1, 2].map((k) => Math.round(RAMP[i][k] + (RAMP[i + 1][k] - RAMP[i][k]) * f)) as [number, number, number];
}
/** Ramp for lines: starts where a thin line is still visible on the panel. */
export const lineRamp = (t: number): string => `rgb(${ramp(t, 0.36).join(' ')})`;

export interface Surface { g: CanvasRenderingContext2D; w: number; h: number; dpr: number; rem: number; fs: number; /** half pixel aligned position for hairlines */ crisp(v: number): number }
/** Sizes the backing store to the element and returns a cleared context in CSS pixels, or null while the element has no size. */
export function begin(c: HTMLCanvasElement): Surface | null {
  const w = c.clientWidth;
  const h = c.clientHeight;
  if (w < 24 || h < 16) return null;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const W = Math.round(w * dpr);
  const H = Math.round(h * dpr);
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const g = c.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.globalAlpha = 1;
  g.setLineDash([]);
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const fs = Math.max(10.5, 0.75 * rem);
  g.font = `500 ${fs}px Archivo, sans-serif`;
  (g as { fontStretch?: string }).fontStretch = 'semi-condensed';
  return { g, w, h, dpr, rem, fs, crisp: (v) => Math.round(v * dpr) / dpr + 0.5 / dpr };
}

export function ticks(min: number, max: number, want: number): number[] {
  const raw = (max - min) / Math.max(1, want);
  if (!(raw > 0) || !Number.isFinite(raw)) return [min];
  const mag = 10 ** Math.floor(Math.log10(raw));
  const f = raw / mag;
  const step = (f <= 1.2 ? 1 : f <= 2.4 ? 2 : f <= 6 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v);
  return out;
}
/** Smallest 1, 2, 2.5 or 5 times a power of ten that is not under v. */
export function niceCeil(v: number): number {
  if (!(v > 0)) return 1;
  const mag = 10 ** Math.floor(Math.log10(v) + 1e-9);
  for (const k of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (k * mag >= v * 0.9999) return k * mag;
  return 10 * mag;
}
export function number(v: number, digits?: number): string {
  if (!Number.isFinite(v)) return '–';
  const a = Math.abs(v);
  const s = a.toFixed(digits ?? (a >= 100 || Number.isInteger(v) ? 0 : a >= 10 ? 1 : 2));
  return decimal(v < 0 && Number(s) !== 0 ? `−${s}` : s);
}

const pyramids = new WeakMap<Float32Array, MinMax>();
export function minmax(data: Float32Array): MinMax {
  let m = pyramids.get(data);
  if (!m) pyramids.set(data, (m = new MinMax(data)));
  return m;
}

export interface Samples { data: Float32Array; /** samples per unit of x */ rate: number; /** x of the first sample */ x0?: number }

export const valueAt = (s: Samples, x: number): number => {
  const p = (x - (s.x0 ?? 0)) * s.rate;
  const i = Math.floor(p);
  if (i < 0 || i >= s.data.length) return NaN;
  return i + 1 < s.data.length ? s.data[i] + (s.data[i + 1] - s.data[i]) * (p - i) : s.data[i];
};

/** Draws samples between two x values. Dense data becomes one vertical stroke per pixel column from minimum to maximum, so no spike is lost. */
export function trace(g: CanvasRenderingContext2D, s: Samples, x0: number, x1: number, left: number, right: number, dpr: number, y: (v: number) => number): void {
  const n = s.data.length;
  const start = s.x0 ?? 0;
  const perPx = ((x1 - x0) * s.rate) / Math.max(1, right - left);
  const X = (i: number): number => left + ((start + i / s.rate - x0) / (x1 - x0)) * (right - left);
  g.beginPath();
  if (perPx < 1.5) {
    const a = Math.max(0, Math.floor((x0 - start) * s.rate) - 1);
    const b = Math.min(n - 1, Math.ceil((x1 - start) * s.rate) + 1);
    for (let i = a; i <= b; i++) { if (i === a) g.moveTo(X(i), y(s.data[i])); else g.lineTo(X(i), y(s.data[i])); }
  } else {
    const mm = minmax(s.data);
    const cols = Math.round((right - left) * dpr);
    let pen = false;
    let last = 0;
    for (let c = 0; c < cols; c++) {
      const i0 = Math.floor((x0 + (c / cols) * (x1 - x0) - start) * s.rate);
      const i1 = Math.max(i0 + 1, Math.floor((x0 + ((c + 1) / cols) * (x1 - x0) - start) * s.rate));
      if (!mm.query(i0, i1)) { pen = false; continue; }
      const px = left + (c + 0.5) / dpr;
      const lo = y(mm.min);
      const hi = y(mm.max);
      // Enter each column at the end that is closer to where the line comes from.
      const [first, second] = Math.abs(lo - last) < Math.abs(hi - last) ? [lo, hi] : [hi, lo];
      if (pen) g.lineTo(px, first); else g.moveTo(px, first);
      if (second !== first) g.lineTo(px, second);
      last = second;
      pen = true;
    }
  }
  g.stroke();
}

/** Lowest and highest value of samples between two x values, or null. */
export function extent(s: Samples, x0: number, x1: number): [number, number] | null {
  const mm = minmax(s.data);
  const start = s.x0 ?? 0;
  return mm.query(Math.floor((x0 - start) * s.rate), Math.ceil((x1 - start) * s.rate) + 1) ? [mm.min, mm.max] : null;
}
