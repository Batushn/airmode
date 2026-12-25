// What is behind the glass and the lamp covers of a car, drawn on canvases: at 20 cm a drawn projector lens reads better than a few
// triangles, and the cabin seen through dark glass needs no geometry at all. Everything here is an invented design.
import type { AtlasDraw, Ctx2D } from './atlas';
import type { P2 } from './build';

type Box = [number, number, number, number];
/** Canvas coordinates of a point of the cut view. */
const mapper = (b: Box, w: number, h: number) => (p: P2): P2 => [((p[0] - b[0]) / (b[2] - b[0])) * w, h - ((p[1] - b[1]) / (b[3] - b[1])) * h];
const trace = (g: Ctx2D, p: P2[], close = true): void => { g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); if (close) g.closePath(); };
const fade = (g: Ctx2D, y0: number, y1: number, ...c: string[]): CanvasGradient => { const l = g.createLinearGradient(0, y0, 0, y1); c.forEach((q, i) => l.addColorStop(i / (c.length - 1), q)); return l; };
/** Lower edge of a lamp, drawn towards the middle by `k`. */
const inner = (poly: P2[], k: number): P2[] => { const c = poly.reduce<P2>((s, p) => [s[0] + p[0] / poly.length, s[1] + p[1] / poly.length], [0, 0]); return poly.map((p) => [p[0] + (c[0] - p[0]) * k * 0.35, p[1] + (c[1] - p[1]) * k]); };

function projector(g: Ctx2D, x: number, y: number, r: number, lit: boolean): void {
  if (lit) { const q = g.createRadialGradient(x, y, 0, x, y, r * 1.5); q.addColorStop(0, '#ffffff'); q.addColorStop(0.45, '#fff1d8'); q.addColorStop(0.75, '#8f7a58'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r * 1.5, y - r * 1.5, r * 3, r * 3); return; }
  const ring = g.createLinearGradient(x - r, y - r, x + r, y + r); ring.addColorStop(0, '#f1f4f6'); ring.addColorStop(0.4, '#6f767c'); ring.addColorStop(0.6, '#c9ced2'); ring.addColorStop(1, '#2a2e32');
  g.fillStyle = ring; g.beginPath(); g.arc(x, y, r * 1.16, 0, 7); g.fill(); g.fillStyle = '#060708'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  const l = g.createRadialGradient(x, y + r * 0.35, r * 0.05, x, y, r * 0.9); l.addColorStop(0, '#dfe8ee'); l.addColorStop(0.35, '#8d9aa4'); l.addColorStop(0.7, '#333c44'); l.addColorStop(1, '#0a0d10');
  g.fillStyle = l; g.beginPath(); g.arc(x, y, r * 0.9, 0, 7); g.fill();
  g.strokeStyle = 'rgba(8,10,12,.75)'; g.lineWidth = r * 0.07; g.beginPath(); g.moveTo(x - r * 0.86, y + r * 0.1); g.lineTo(x + r * 0.86, y + r * 0.1); g.stroke(); // cut-off shutter seen through the lens
  g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(x - r * 0.34, y - r * 0.42, r * 0.2, r * 0.11, -0.6, 0, 7); g.fill();
}
/** Head lamp around the corner of the nose. `lens` are the middles of the projectors along the view. */
export const headArt = (box: Box, poly: P2[], lens: number[], lit: boolean): AtlasDraw => (g, w, h) => {
  const m = mapper(box, w, h), y0 = Math.min(...poly.map((p) => p[1])), y1 = Math.max(...poly.map((p) => p[1])), H = y1 - y0, px = h / (box[3] - box[1]);
  g.fillStyle = lit ? '#000' : '#08090b'; g.fillRect(0, 0, w, h);
  if (!lit) {
    trace(g, inner(poly, 0.12).map(m)); g.fillStyle = fade(g, 0, h, '#5d646a', '#23282c', '#0c0e10'); g.fill();
    trace(g, inner(poly, 0.3).map(m)); g.fillStyle = fade(g, 0, h, '#0b0d0f', '#1b2024', '#33393e'); g.fill();
    g.save(); g.clip(); g.strokeStyle = 'rgba(190,200,208,.16)'; g.lineWidth = 1; for (let x = 0; x < w; x += 7) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x - 18, h); g.stroke(); } g.restore();
  }
  for (const k of lens) { const top = poly.length > 3 ? y0 + H * 0.52 : y0, c = m([k, top]); projector(g, c[0], c[1], H * 0.235 * px, lit); }
  // daytime running light along the lower edge, indicator at its outer end
  const low = inner(poly, 0.2).sort((a, b) => a[0] - b[0]), base = low.filter((p, i) => i === 0 || i === low.length - 1 || p[1] < y0 + H * 0.55).map(m);
  g.lineCap = g.lineJoin = 'round'; trace(g, base, false); g.strokeStyle = lit ? '#fff' : '#15191c'; g.lineWidth = h * 0.1; g.stroke(); g.strokeStyle = lit ? '#fff' : '#eef3f6'; g.lineWidth = h * 0.055; g.stroke();
  if (!lit) { const a = m([poly.reduce((s, p) => Math.max(s, p[0]), 0) - 0.13, y0 + H * 0.62]); g.fillStyle = '#a7560c'; g.beginPath(); g.ellipse(a[0], a[1], w * 0.035, h * 0.07, -0.5, 0, 7); g.fill(); g.fillStyle = 'rgba(255,220,170,.5)'; g.beginPath(); g.ellipse(a[0] - 3, a[1] - 3, w * 0.014, h * 0.02, -0.5, 0, 7); g.fill(); }
};
export const tailArt = (box: Box, poly: P2[], lit: boolean): AtlasDraw => (g, w, h) => {
  const m = mapper(box, w, h), xs = poly.map((p) => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs), ys = poly.map((p) => p[1]), y0 = Math.min(...ys), H = Math.max(...ys) - y0, at = (u: number, v: number): P2 => m([x0 + (x1 - x0) * u, y0 + H * v]);
  g.fillStyle = lit ? '#000' : fade(g, 0, h, '#5c0509', '#3c0306', '#210203'); g.fillRect(0, 0, w, h);
  const block = (u0: number, v0: number, u1: number, v1: number, c: string[]): void => { const a = at(u0, v1), b = at(u1, v0); g.fillStyle = fade(g, a[1], b[1], ...c); g.beginPath(); g.roundRect(a[0], a[1], b[0] - a[0], b[1] - a[1], 6); g.fill(); if (lit) return; g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1; for (let x = a[0] + 4; x < b[0]; x += 6) { g.beginPath(); g.moveTo(x, a[1]); g.lineTo(x, b[1]); g.stroke(); } g.strokeStyle = 'rgba(20,0,0,.8)'; g.lineWidth = 2; g.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); };
  if (!lit) { trace(g, inner(poly, 0.16).map(m)); g.fillStyle = fade(g, 0, h, '#8d0b10', '#6a070b', '#4a0407'); g.fill(); block(0.1, 0.16, 0.36, 0.38, ['#f3f5f6', '#aab2b8']); block(0.38, 0.16, 0.64, 0.38, ['#d98a2c', '#8d4a08']); }
  // light guide: a hook that runs around the corner
  const hook = [at(0.1, 0.5), at(0.1, 0.8), at(0.9, 0.84), at(0.93, 0.5), at(0.72, 0.46)]; g.lineCap = g.lineJoin = 'round'; trace(g, hook, false);
  if (!lit) { g.strokeStyle = '#2a0103'; g.lineWidth = h * 0.13; g.stroke(); } g.strokeStyle = lit ? '#ff1a10' : '#d4272a'; g.lineWidth = h * 0.085; g.stroke(); g.strokeStyle = lit ? '#ff6a58' : 'rgba(255,150,145,.65)'; g.lineWidth = h * 0.025; g.stroke();
};
/** Radiator grille: slats or a honeycomb, with a plain pill as badge. */
export const grilleArt = (style: number, badge: boolean): AtlasDraw => (g, w, h) => {
  g.fillStyle = '#040505'; g.fillRect(0, 0, w, h);
  if (style === 0) { const n = Math.max(3, Math.round(h / 24)); for (let i = 0; i < n; i++) { const y = ((i + 0.25) / n) * h, t = (h / n) * 0.5; g.fillStyle = fade(g, y, y + t, '#8b9196', '#2c3034', '#0b0c0d'); g.fillRect(0, y, w, t); } }
  else { const s = 15; for (let j = 0; j * s * 0.86 < h + s; j++) for (let i = 0; i * s < w + s; i++) { const x = i * s + (j % 2 ? s / 2 : 0), y = j * s * 0.86; g.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + Math.PI / 6; g.lineTo(x + Math.cos(a) * s * 0.56, y + Math.sin(a) * s * 0.56); } g.closePath(); g.strokeStyle = '#30353a'; g.lineWidth = 3; g.stroke(); g.strokeStyle = 'rgba(150,158,165,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - s * 0.4, y - s * 0.42); g.lineTo(x, y - s * 0.6); g.lineTo(x + s * 0.4, y - s * 0.42); g.stroke(); } }
  g.fillStyle = fade(g, 0, h, 'rgba(0,0,0,.75)', 'rgba(0,0,0,.05)', 'rgba(0,0,0,.35)'); g.fillRect(0, 0, w, h);
  if (!badge) return;
  const r = Math.min(h * 0.17, 15), x = w / 2, y = h / 2, l = g.createLinearGradient(x, y - r, x, y + r); l.addColorStop(0, '#f4f6f8'); l.addColorStop(0.5, '#7c848b'); l.addColorStop(0.55, '#dfe3e6'); l.addColorStop(1, '#545b61');
  g.fillStyle = '#08090a'; g.beginPath(); g.roundRect(x - r * 3.1, y - r * 1.15, r * 6.2, r * 2.3, r * 1.1); g.fill(); g.strokeStyle = l; g.lineWidth = r * 0.3; g.beginPath(); g.roundRect(x - r * 2.8, y - r * 0.85, r * 5.6, r * 1.7, r * 0.85); g.stroke();
  g.fillStyle = l; for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(x + k * r * 1.3 - r * 0.42, y + r * 0.38); g.lineTo(x + k * r * 1.3 + r * 0.1, y - r * 0.38); g.lineTo(x + k * r * 1.3 + r * 0.46, y - r * 0.38); g.lineTo(x + k * r * 1.3 - r * 0.06, y + r * 0.38); g.closePath(); g.fill(); }
};
/** Air duct at the bumper corner with a fog lamp in it. */
export const pocketArt: AtlasDraw = (g, w, h) => {
  g.fillStyle = fade(g, 0, h, '#050506', '#121415', '#1d2022'); g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.06)'; for (let y = 8; y < h; y += 14) g.fillRect(0, y, w, 2);
  projector(g, w * 0.42, h * 0.52, h * 0.27, false);
};

const seat = (g: Ctx2D, m: (p: P2) => P2, x: number, y: number, w: number, tilt = 0): void => { // backrest and headrest as dark shapes
  const q = (u: number, v: number): P2 => m([x + u * w + tilt * v, y + v]); g.lineJoin = 'round'; g.fillStyle = g.strokeStyle = 'rgba(4,5,6,.92)'; g.lineWidth = 8;
  trace(g, [q(-0.5, -0.4), q(-0.46, 0.06), q(-0.3, 0.14), q(0.3, 0.14), q(0.46, 0.06), q(0.5, -0.4)]); g.fill(); g.stroke(); trace(g, [q(-0.24, 0.2), q(-0.2, 0.33), q(0.2, 0.33), q(0.24, 0.2)]); g.fill(); g.stroke(); g.lineWidth = 3; for (const s of [-0.12, 0.12]) { trace(g, [q(s, 0.12), q(s, 0.22)], false); g.stroke(); }
};
/** Side windows: the windows of the other side shine through behind the seats. */
export const cabinArt = (box: Box, windows: P2[][], seats: number[], belt: number): AtlasDraw => (g, w, h) => {
  const m = mapper(box, w, h); g.fillStyle = fade(g, 0, h, '#0d1012', '#08090a', '#050606'); g.fillRect(0, 0, w, h);
  for (const p of windows) { const c = p.reduce<P2>((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]); trace(g, p.map((q) => m([c[0] + (q[0] - c[0]) * 0.86, c[1] + (q[1] - c[1]) * 0.8 - 0.01]))); g.fillStyle = fade(g, 0, h, '#39434a', '#2a3237', '#171c1f'); g.fill(); g.strokeStyle = 'rgba(10,12,13,.6)'; g.lineWidth = 6; g.stroke(); }
  for (const x of seats) seat(g, m, x, belt + 0.02, 0.3, 0.22);
  const s = m([seats[0] - 0.52, belt + 0.035]); g.strokeStyle = 'rgba(4,5,6,.95)'; g.lineWidth = 7; g.beginPath(); g.ellipse(s[0], s[1], w * 0.012, h * 0.17, -0.35, 0, 7); g.stroke();
};
/** Windscreen or rear window, seen from outside. */
export const screenArt = (box: Box, belt: number, rear: boolean): AtlasDraw => (g, w, h) => {
  const m = mapper(box, w, h); g.fillStyle = fade(g, 0, h, '#07090a', '#0d1012', '#0a0c0d'); g.fillRect(0, 0, w, h);
  const H = box[3] - box[1]; trace(g, ([[-0.42, belt + 0.1], [0.42, belt + 0.1], [0.36, belt + H * 0.72], [-0.36, belt + H * 0.72]] as P2[]).map(m)); g.fillStyle = fade(g, h * 0.2, h * 0.75, '#2f383e', '#20272b'); g.fill();
  for (const z of [-0.36, 0.36]) seat(g, m, z, belt + 0.02, 0.44);
  if (rear) { g.strokeStyle = 'rgba(150,110,70,.22)'; g.lineWidth = 1.5; for (let y = h * 0.16; y < h * 0.9; y += h * 0.075) { g.beginPath(); g.moveTo(w * 0.06, y); g.lineTo(w * 0.94, y); g.stroke(); } }
  else {
    const s = m([0.36, belt + 0.045]); g.strokeStyle = 'rgba(3,4,5,.95)'; g.lineWidth = 10; g.beginPath(); g.ellipse(s[0], s[1], w * 0.115, h * 0.2, 0, 0, 7); g.stroke();
    g.fillStyle = fade(g, h * 0.82, h, '#23282b', '#121517'); g.beginPath(); g.moveTo(0, h * 0.86); g.quadraticCurveTo(w / 2, h * 0.8, w, h * 0.86); g.lineTo(w, h); g.lineTo(0, h); g.fill(); // dashboard in the sun
    g.fillStyle = '#040506'; g.beginPath(); g.roundRect(w * 0.455, h * 0.06, w * 0.09, h * 0.12, 8); g.fill(); g.fillStyle = '#d9d6c4'; g.fillRect(w * 0.13, h * 0.8, w * 0.03, h * 0.075); g.fillStyle = '#2d6a4b'; g.fillRect(w * 0.13, h * 0.8, w * 0.03, h * 0.02);
  }
  g.strokeStyle = '#030303'; g.lineWidth = Math.max(14, w * 0.035); g.strokeRect(0, 0, w, h); g.fillStyle = '#030303'; for (let x = 4; x < w; x += 7) { g.beginPath(); g.arc(x, w * 0.022, 2, 0, 7); g.arc(x, h - w * 0.022, 2, 0, 7); g.fill(); } // printed border with its dots
};
