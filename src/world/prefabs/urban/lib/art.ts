// Invented brands and printed matter, drawn on the shared atlas.
import type { AtlasDraw, Ctx2D } from './atlas';
import { mulberry } from './palette';

export interface Brand { name: string; sub: string; bg: string; fg: string; accent: string; font: string }
export const BRANDS: Brand[] = [
  { name: 'NORDVIK', sub: 'coffee roasters', bg: '#12383d', fg: '#f2dfb8', accent: '#d98a3d', font: '700 1px Georgia, serif' },
  { name: 'pelto', sub: 'the slow lunch', bg: '#c33f28', fg: '#fff1df', accent: '#f6b63c', font: '800 1px Georgia, serif' },
  { name: 'HALDEN', sub: 'radio 96.4', bg: '#1b2745', fg: '#e9f0ff', accent: '#68b3ff', font: '900 1px "Arial Black", Arial, sans-serif' },
  { name: 'Vella', sub: 'bakery since 1961', bg: '#efe5d0', fg: '#5a2f1c', accent: '#b5793c', font: 'italic 700 1px Georgia, serif' },
  { name: 'KUMO', sub: 'mobility', bg: '#0f1012', fg: '#ffffff', accent: '#c8ff3e', font: '800 1px Arial, sans-serif' },
  { name: 'OSTRA', sub: 'fresh market', bg: '#1f6b3b', fg: '#ffffff', accent: '#ffd447', font: '900 1px Arial, sans-serif' },
  { name: 'Tinder & Rye', sub: 'books, records', bg: '#2c2420', fg: '#e7c9a0', accent: '#a34a34', font: '600 1px Georgia, serif' },
  { name: 'LUMEN 9', sub: 'cinema', bg: '#33114a', fg: '#ffd9f3', accent: '#ff4fa0', font: '900 1px "Arial Black", Arial, sans-serif' },
  { name: 'ARKA', sub: 'pharmacy', bg: '#f4f6f4', fg: '#0d6b46', accent: '#12a56b', font: '700 1px Arial, sans-serif' },
  { name: 'Bodrum 48', sub: 'barber', bg: '#1d2023', fg: '#f1efe9', accent: '#c23b36', font: '700 1px "Courier New", monospace' },
];
export const brand = (i: number): Brand => BRANDS[((Math.floor(i) % BRANDS.length) + BRANDS.length) % BRANDS.length];
export const fontPx = (f: string, px: number): string => f.replace('1px', `${px}px`);

/** Wear for printed surfaces: faded blotches, drips, small scratches. */
export function weather(g: Ctx2D, w: number, h: number, amount: number, seed = 1): void {
  const r = mulberry(seed * 977);
  g.save();
  for (let i = 0; i < 26 * amount; i++) { g.globalAlpha = 0.05 * amount; g.fillStyle = r() < 0.6 ? '#4a4132' : '#ffffff'; g.beginPath(); g.ellipse(r() * w, r() * h, w * (0.03 + r() * 0.12), h * (0.03 + r() * 0.2), r() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 30 * amount; i++) { g.globalAlpha = 0.1 * amount; g.fillStyle = '#3a3126'; g.fillRect(r() * w, r() * h * 0.6, 1 + r() * 2, h * (0.05 + r() * 0.3)); }
  g.restore();
}
/** Shop fascia: name and a small line. */
export const fascia = (b: Brand, seed = 1): AtlasDraw => (g, w, h) => {
  g.fillStyle = b.bg; g.fillRect(0, 0, w, h); g.fillStyle = b.fg; let px = h * 0.62; g.font = fontPx(b.font, px);
  while (g.measureText(b.name).width > w * 0.62) { px *= 0.9; g.font = fontPx(b.font, px); }
  g.textAlign = 'left'; g.fillText(b.name, w * 0.06, h * 0.53); const x = w * 0.06 + g.measureText(b.name).width + h * 0.3;
  g.fillStyle = b.accent; g.fillRect(x, h * 0.28, h * 0.05, h * 0.46); g.font = `400 ${h * 0.24}px Arial, sans-serif`; g.fillStyle = b.fg; g.globalAlpha = 0.85; g.fillText(b.sub, x + h * 0.18, h * 0.54, w - x - h * 0.3); g.globalAlpha = 1;
  weather(g, w, h, 0.5, seed);
};
/** Large poster for billboards and bus stops. */
export const poster = (k: number): AtlasDraw => (g, w, h) => {
  const b = brand(k), r = mulberry(k * 31 + 5), wide = w > h;
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, b.bg); sky.addColorStop(1, b.accent); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const kind = k % 4;
  g.save();
  if (kind === 0) { // steaming cup
    const cx = w * (wide ? 0.76 : 0.5), cy = h * (wide ? 0.56 : 0.36), s = Math.min(w, h) * 0.3; g.fillStyle = '#f7f1e6'; g.beginPath(); g.moveTo(cx - s, cy - s * 0.4); g.lineTo(cx + s, cy - s * 0.4); g.quadraticCurveTo(cx + s * 0.9, cy + s, cx, cy + s); g.quadraticCurveTo(cx - s * 0.9, cy + s, cx - s, cy - s * 0.4); g.fill();
    g.fillStyle = '#3d2012'; g.beginPath(); g.ellipse(cx, cy - s * 0.4, s, s * 0.2, 0, 0, 7); g.fill(); g.strokeStyle = '#f7f1e6'; g.lineWidth = s * 0.16; g.beginPath(); g.arc(cx + s, cy + s * 0.15, s * 0.36, -1.4, 1.6); g.stroke();
    g.strokeStyle = '#ffffff'; g.globalAlpha = 0.35; g.lineWidth = s * 0.08; for (const d of [-0.4, 0, 0.4]) { g.beginPath(); g.moveTo(cx + d * s, cy - s * 0.6); g.bezierCurveTo(cx + d * s + s * 0.3, cy - s, cx + d * s - s * 0.3, cy - s * 1.2, cx + d * s, cy - s * 1.6); g.stroke(); }
  } else if (kind === 1) { // sun over hills
    g.fillStyle = b.fg; g.globalAlpha = 0.9; g.beginPath(); g.arc(w * 0.72, h * 0.42, Math.min(w, h) * 0.22, 0, 7); g.fill(); g.globalAlpha = 1;
    for (let i = 0; i < 4; i++) { g.fillStyle = b.bg; g.globalAlpha = 0.35 + i * 0.2; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += w / 16) g.lineTo(x, h * (0.55 + i * 0.1) + Math.sin(x * 0.012 * (i + 1) + r() * 0.3 + i * 2) * h * 0.06); g.lineTo(w, h); g.fill(); } g.globalAlpha = 1;
  } else if (kind === 2) { // rings
    g.strokeStyle = b.accent; for (let i = 0; i < 9; i++) { g.globalAlpha = 0.9 - i * 0.09; g.lineWidth = Math.min(w, h) * 0.022; g.beginPath(); g.arc(w * 0.78, h * 0.5, Math.min(w, h) * (0.08 + i * 0.06), 0, 7); g.stroke(); } g.globalAlpha = 1;
  } else { // sliced blocks
    for (let i = 0; i < 12; i++) { g.fillStyle = i % 3 === 0 ? b.fg : i % 3 === 1 ? b.accent : b.bg; g.globalAlpha = 0.85; g.save(); g.translate(w * (0.55 + r() * 0.4), h * (0.15 + r() * 0.7)); g.rotate(-0.5); g.fillRect(-w * 0.12, -h * 0.03, w * (0.1 + r() * 0.16), h * 0.06); g.restore(); } g.globalAlpha = 1;
  }
  g.restore();
  let px = wide ? h * 0.3 : w * 0.22; g.textAlign = 'left'; g.fillStyle = b.fg; g.font = fontPx(b.font, px); while (g.measureText(b.name).width > w * (wide ? 0.56 : 0.86)) { px *= 0.92; g.font = fontPx(b.font, px); }
  g.fillText(b.name, w * 0.06, h * (wide ? 0.42 : 0.72)); g.font = `400 ${px * 0.36}px Arial, sans-serif`; g.fillText(b.sub, w * 0.065, h * (wide ? 0.68 : 0.82), w * 0.8);
  weather(g, w, h, 0.25, k);
};
