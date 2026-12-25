// Parametric room shell. Inside corners are at +-w/2 and +-d/2, the floor is y = 0. A wall is described in its own frame: x to the right
// for somebody who stands in the room and looks at it, y up, z towards the room.
import * as THREE from 'three';
import type { ParamSpec, PrefabContext, PrefabParams } from '../../../../core/types';
import type { SurfaceMaterial } from '../../../../sim/gen';
import { arcPts, num, str, type Build, type P2, type P3, type Surf } from '../../urban/lib/build';
import { pNum, pSel } from '../../urban/lib/def';
import { wall, type Hole } from '../../urban/lib/facade';
import { stone } from '../../urban/lib/stone';
import { ceramic } from './ceramic';
import { painted } from './paint';

export type Side = 'n' | 'e' | 's' | 'w';
export const SIDES: Side[] = ['n', 'e', 's', 'w'];
export type WallKind = 'solid' | 'door' | 'doorway' | 'window' | 'windows' | 'wide' | 'french' | 'hatch' | 'arch' | 'glass' | 'high' | 'none';
export interface WallOpt { kind: WallKind; /** Shift of the opening along the wall. */ at?: number }
export interface RoomOpt {
  w: number; d: number; h: number;
  walls: Record<Side, WallOpt>;
  paint: Surf; accent?: { side: Side; s: Surf };
  /** Lower part of the walls in another surface. */
  dado?: { s: Surf; h: number };
  floor: Surf; floorC?: SurfaceMaterial; ceiling?: 'plaster' | 'tiles' | 'beams' | 'none';
  skirt?: Surf | null; frame?: Surf;
  /** Door angle in degrees. */
  ajar?: number; doorS?: Surf;
  /** 0 night to 1 bright day behind the windows. */
  day?: number; curtains?: Surf | null; radiators?: boolean; blinds?: boolean;
  /** Stairwell: rectangle left out of the floor or the ceiling. */
  hole?: { in: 'floor' | 'ceiling'; x: number; z: number; w: number; d: number };
  t?: number;
}
interface Opening extends Hole { type: 'door' | 'gap' | 'window' | 'hatch' | 'arch' | 'glass' }

/** Openings of a wall kind; everything stays inside the wall when it is short. */
export function openings(o: WallOpt, L: number, H: number): Opening[] {
  const x = Math.max(-L / 2 + 0.6, Math.min(L / 2 - 0.6, o.at ?? 0)), fit = (w: number): number => Math.min(w, L - 0.3), clampX = (w: number): number => Math.max(-L / 2 + w / 2 + 0.12, Math.min(L / 2 - w / 2 - 0.12, x));
  switch (o.kind) {
    case 'door': return [{ type: 'door', x: clampX(0.9), y: 0, w: 0.9, h: 2.06 }];
    case 'doorway': return [{ type: 'gap', x: clampX(1.0), y: 0, w: 1.0, h: 2.1 }];
    case 'window': { const w = fit(1.35); return [{ type: 'window', x: clampX(w), y: 0.9, w, h: Math.min(1.3, H - 1.15) }]; }
    case 'windows': { const w = Math.min(1.2, (L - 0.9) / 2), g = Math.min(L * 0.25, 1.4); return [-g, g].map((q): Opening => ({ type: 'window', x: q, y: 0.9, w, h: Math.min(1.3, H - 1.15) })); }
    case 'wide': { const w = fit(2.7); return [{ type: 'window', x: clampX(w), y: 0.62, w, h: Math.min(1.62, H - 0.85) }]; }
    case 'french': { const w = fit(1.9); return [{ type: 'window', x: clampX(w), y: 0.03, w, h: 2.15 }]; }
    case 'high': { const n = Math.max(1, Math.floor(L / 3)), s = L / n; return Array.from({ length: n }, (_, i): Opening => ({ type: 'window', x: -L / 2 + (i + 0.5) * s, y: H - 1.75, w: s - 0.7, h: 1.25 })); }
    case 'hatch': { const w = fit(1.4); return [{ type: 'hatch', x: clampX(w), y: 1.05, w, h: 0.75 }]; }
    case 'arch': { const w = fit(1.7); return [{ type: 'arch', x: clampX(w), y: 0, w, h: Math.min(2.25, H - 0.2) }]; }
    case 'glass': return [{ type: 'glass', x: 0, y: 0, w: L - 0.02, h: H - 0.02 }];
    default: return [];
  }
}

/** Street side out of focus. Drawn small and scaled up, which is a lens blur that needs no canvas filters. */
function paintView(out: HTMLCanvasElement, r: () => number, night: boolean): void {
  const W = 512, H = 320, hz = 188, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  const fill = (st: [number, string][], y0: number, y1: number): void => { const q = g.createLinearGradient(0, y0, 0, y1); for (const [k, v] of st) q.addColorStop(k, v); g.fillStyle = q; g.fillRect(0, y0, W, y1 - y0); };
  fill(night ? [[0, '#060a16'], [0.8, '#141b2e'], [1, '#2a2a34']] : [[0, '#a9c3e0'], [0.55, '#d5e2ee'], [1, '#f0f1ee']], 0, hz + 12); fill(night ? [[0, '#0d1112'], [1, '#07090a']] : [[0, '#93a07c'], [1, '#77865c']], hz, H);
  const soft = (x: number, y: number, R: number, col: string, a: number): void => { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, col); q.addColorStop(1, `${col}00`); g.globalAlpha = a; g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2); g.globalAlpha = 1; };
  if (!night) for (let i = 0; i < 26; i++) soft(r() * W, 20 + r() * 90, 22 + r() * 46, '#ffffff', 0.24);
  // three rows of houses, the far ones drown in haze
  for (let row = 0; row < 3; row++) for (let x = -30 + r() * 20; x < W; ) {
    const w = 34 + row * 16 + r() * 34, h = 20 + row * 17 + r() * 26, y = hz + row * 7, k = 1 - row * 0.36, wall = night ? ['#10131c', '#0c0f17', '#141620'][row]! : ['#c9cbc8', '#cbbfae', '#c0ae98', '#d3cbbd', '#b9a998'][Math.floor(r() * 5)]!, roof = night ? '#090b11' : ['#8f8580', '#9a7466', '#7f7f84'][Math.floor(r() * 3)]!, flat = r() < 0.4;
    g.fillStyle = wall; g.fillRect(x, y - h, w, h + 4); g.fillStyle = roof; g.beginPath(); if (flat) g.rect(x - 1, y - h - 3, w + 2, 4); else { g.moveTo(x - 3, y - h); g.lineTo(x + w * 0.22, y - h - 13 - row * 3); g.lineTo(x + w * 0.78, y - h - 13 - row * 3); g.lineTo(x + w + 3, y - h); } g.fill();
    if (!night && k > 0.3) { g.globalAlpha = k * 0.62; g.fillStyle = '#e2e8ec'; g.fillRect(x - 4, y - h - 24, w + 8, h + 28); g.globalAlpha = 1; }
    for (let v = y - h + 7; v < y - 8; v += 13) for (let u = x + 6; u < x + w - 8; u += 12) { const lit = r() < 0.38; if (night && !lit) continue; g.globalAlpha = night ? 0.9 : 0.5 - k * 0.25; g.fillStyle = night ? (r() < 0.8 ? '#ffc47a' : '#cfe0ff') : '#6f7a84'; g.fillRect(u, v, 5, 7); g.globalAlpha = 1; }
    x += w + (r() < 0.3 ? 14 + r() * 24 : 2);
  }
  // trees and bushes in front: many small soft clumps, dark below and warm on top
  for (let i = 0; i < 15; i++) { const x = r() * W, R = 15 + r() * 25, y = hz + 32 + r() * 42 - R * 0.5; for (let k = 0; k < 46; k++) { const a = r() * 6.283, q = Math.sqrt(r()) * R, dy = Math.sin(a) * q * 0.85, up = 0.5 - dy / R / 1.7; soft(x + Math.cos(a) * q, y + dy, 6 + r() * 7, night ? '#060b08' : up > 0.62 ? '#8c9c62' : up > 0.35 ? '#637a48' : '#42573a', night ? 0.8 : 0.62); } }
  if (night) for (let i = 0; i < 9; i++) { const x = (i + r()) * (W / 9), y = hz + 6 + r() * 26; soft(x, y, 26, '#ffb45e', 0.35); soft(x, y, 6, '#ffe6bd', 1); }
  const s = document.createElement('canvas'); s.width = 192; s.height = 120; const q = s.getContext('2d')!; q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, s.width, s.height); const o = out.getContext('2d')!; o.imageSmoothingQuality = 'high'; o.drawImage(s, 0, 0, out.width, out.height);
}
const backdrops = new WeakMap<PrefabContext, Map<string, THREE.MeshStandardMaterial>>();
/** What one sees through a window from inside: bright and out of focus by day, a few street lights at night. */
function outside(b: Build, day: number): Surf {
  let m = backdrops.get(b.ctx); if (!m) backdrops.set(b.ctx, (m = new Map()));
  const night = day < 0.12, key = night ? 'night' : day.toFixed(2); let mat = m.get(key);
  if (!mat && !b.dry) {
    const c = document.createElement('canvas'); c.width = 768; c.height = 480; paintView(c, b.ctx.rng(11), night);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.MeshStandardMaterial({ color: 0, roughness: 1, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: night ? 0.55 : 0.6 + 2.6 * day }); mat.name = 'window-view'; if (b.ctx.patch) mat = b.ctx.patch(mat, { triplanar: false }); m.set(key, mat);
  }
  return { ...b.custom(`view-${key}`, mat ?? new THREE.MeshStandardMaterial(), 'rect'), rect: [0, 0, 1, 1] };
}
export const clearGlass = (b: Build): Surf => b.plain({ color: '#dfeae8', roughness: 0.04, transparent: true, opacity: 0.1 });

/** Casement window with sill, handle and what is behind it. */
function windowIn(b: Build, q: Hole, F: Surf, t: number, o: RoomOpt): void {
  const cy = q.y + q.h / 2, z = -t * 0.75, french = q.y < 0.2, n = Math.max(1, Math.round(q.w / (french ? 0.95 : 0.75))), sw = (q.w - 0.1) / n, day = o.day ?? 0.8, metal = b.pal('#b9bcbd', 0.3, 0.9), gl = clearGlass(b);
  b.frame(F, q.w, q.h, 0.055, 0.06, [q.x, cy, z], { back: true });
  for (let i = 0; i < n; i++) {
    const x = q.x - q.w / 2 + 0.05 + (i + 0.5) * sw; b.frame(F, sw - 0.004, q.h - 0.1, 0.055, 0.055, [x, cy, z + 0.022], { outer: true, bottom: french ? 0.22 : 0.06 });
    b.shadow(false, () => b.plane(gl, sw - 0.11, q.h - (french ? 0.38 : 0.21), [x, cy + (french ? 0.08 : 0), z + 0.04]));
    if (i % 2 === 0) { const hx = x + (i === n - 1 ? -1 : 1) * (sw / 2 - 0.03), hy = french ? 1.05 : cy; b.box(metal, [0.024, 0.07, 0.008], [hx, hy, z + 0.081], { bevel: 0.004 }); b.cyl(metal, 0.007, 0.03, [hx, hy, z + 0.097], { rot: [90, 0, 0], seg: 8 }); b.box(metal, [0.016, 0.115, 0.012], [hx, hy - 0.045, z + 0.113], { bevel: 0.005 }); }
  }
  b.cbox('glass', [q.w, q.h, 0.03], [q.x, cy, z + 0.03]);
  if (!french) { b.box(F, [q.w + 0.12, 0.028, t * 0.75 + 0.14], [q.x, q.y - 0.012, 0.075 - t * 0.375], { bevel: 0.008, c: 'white' }); }
  b.shadow(false, () => b.plane(outside(b, day), q.w + 2.6, q.h + 2, [q.x, cy + 0.15, -t - 1.3]));
  if (day > 0.02) { const nx = Math.max(1, Math.round(q.w / 1.2)), k = (q.w * q.h * 2.6 * day) / nx; for (let i = 0; i < nx; i++) b.light({ type: 'point', pos: [q.x - q.w / 2 + ((i + 0.5) * q.w) / nx, cy + 0.2, -t - 0.5], color: '#e4eeff', intensity: k, range: 12, bake: true }); }
  if (o.blinds) { const m = b.pal('#d8d9d6', 0.45, 0.2), k = Math.floor((q.h * 0.62) / 0.03); b.box(m, [q.w - 0.02, 0.04, 0.05], [q.x, q.y + q.h - 0.02, -0.01], { bevel: 0.004 }); for (let i = 0; i < k; i++) b.quad(m, [q.x - q.w / 2 + 0.02, q.y + q.h - 0.06 - i * 0.03, 0.006], [q.x + q.w / 2 - 0.02, q.y + q.h - 0.06 - i * 0.03, 0.006], [q.x + q.w / 2 - 0.02, q.y + q.h - 0.048 - i * 0.03, -0.018], [q.x - q.w / 2 + 0.02, q.y + q.h - 0.048 - i * 0.03, -0.018]); for (const x of [-q.w * 0.35, q.w * 0.35]) b.box(m, [0.004, q.h * 0.62, 0.002], [q.x + x, q.y + q.h * 0.69, -0.004], { skip: 'yY' }); b.box(m, [q.w - 0.03, 0.02, 0.03], [q.x, q.y + q.h * 0.375, -0.004], { bevel: 0.004 }); }
  if (o.curtains) { const y1 = Math.min(o.h - 0.08, q.y + q.h + 0.18); b.cyl(metal, 0.011, q.w + 0.9, [q.x, y1, 0.13], { rot: [0, 0, 90], seg: 10 }); for (const g of [-1, 1]) { b.sphere(metal, 0.024, [q.x + g * (q.w / 2 + 0.46), y1, 0.13], { seg: 12 }); b.cyl(metal, 0.007, 0.13, [q.x + g * (q.w / 2 + 0.3), y1, 0.065], { rot: [90, 0, 0], seg: 6 }); curtain(b, o.curtains, q.x + g * (q.w / 2 + 0.2), 0.46, french || o.h > 2.3 ? 0.02 : q.y - 0.2, y1 - 0.015, 0.13); } }
  if (o.radiators && !french && q.y > 0.55) radiator(b, [q.x, 0, 0.02], Math.min(1.4, q.w * 0.85), Math.min(0.6, q.y - 0.2));
}
export function curtain(b: Build, s: Surf, x: number, w: number, y0: number, y1: number, z: number): void {
  const n = Math.round(w / 0.075), k = b.rng() * 9; b.grid(s, n * 6, 6, (u, v) => { const a = u * n * Math.PI * 2, open = 1 + 0.12 * (1 - v) * Math.sin(k + u * 5), amp = 0.026 + 0.014 * (1 - v); return [x + (u - 0.5) * w * open + 0.012 * Math.sin(a * 2 + k) * (1 - v), y0 + (y1 - y0) * v, z + amp * Math.sin(a + 0.5 * Math.sin(v * 3 + k)) * (0.75 + 0.25 * Math.sin(u * 17 + k))]; }, { double: true, lean: [0, 0, 0.9], uv: (u, v) => [u * w * 2, v * (y1 - y0)] });
  b.cbox('fabric', [w, y1 - y0, 0.07], [x, (y0 + y1) / 2, z]);
}
export function radiator(b: Build, pos: P3, w: number, h: number): void {
  const s = b.pal('#ecebe6', 0.35), m = b.pal('#c3c6c7', 0.25, 0.9); b.at(pos, () => {
    const n = Math.round(w / 0.042), P: P2[] = []; for (let i = 0; i <= n; i++) { const x = -w / 2 + 0.02 + (i * (w - 0.04)) / n; P.push([x - 0.009, 0], [x - 0.004, 0.009], [x + 0.004, 0.009], [x + 0.009, 0]); }
    const y0 = 0.12, y1 = y0 + h; for (let i = 0; i + 1 < P.length; i++) { const [a, za] = P[i]!, [c, zc] = P[i + 1]!; b.quad(s, [a, y0 + 0.03, 0.09 + za], [c, y0 + 0.03, 0.09 + zc], [c, y1 - 0.03, 0.09 + zc], [a, y1 - 0.03, 0.09 + za]); }
    b.box(s, [w, h, 0.058], [0, y0 + h / 2, 0.06], { bevel: 0.008, c: 'metal' }); b.frame(s, w, h, 0.03, 0.012, [0, y0 + h / 2, 0.089]); for (let i = 0; i < Math.round(w / 0.03); i++) b.box(b.pal('#5a5b59', 0.8), [0.018, 0.002, 0.03], [-w / 2 + 0.04 + (i * (w - 0.08)) / Math.round(w / 0.03), y1 + 0.001, 0.06], { skip: 'yxXzZ' });
    b.cyl(m, 0.008, 0.16, [w / 2 + 0.03, 0.08, 0.06], { seg: 8 }); b.cyl(m, 0.012, 0.05, [w / 2 + 0.02, y0 + 0.04, 0.06], { rot: [0, 0, 90], seg: 10 }); b.cyl(s, 0.022, 0.075, [w / 2 + 0.03, y0 + 0.085, 0.06], { seg: 16, bevel: 0.005 });
  });
}
/** Panel in a door: flat rim, then a gentle slope up to the field. */
function field(b: Build, s: Surf, p: Hole, z0: number, z1: number): void {
  const at = (k: number, z: number): P3[] => { const x = p.w / 2 - k, y = p.h / 2 - k, c = p.y + p.h / 2; return [[p.x - x, c - y, z], [p.x + x, c - y, z], [p.x + x, c + y, z], [p.x - x, c + y, z]]; }, R = [at(0, z0), at(0.014, z0), at(0.046, z1)];
  for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; b.quad(s, R[j]![i]!, R[j]![k]!, R[j + 1]![k]!, R[j + 1]![i]!); } b.quad(s, ...(R[2] as [P3, P3, P3, P3]));
}
/** Panelled door leaf with casing and handles. Hinges on the left, opens into the room. */
export function door(b: Build, q: Hole, t: number, o: { ajar: number; leaf: Surf; frame: Surf; leafOn?: boolean; glazed?: boolean }): void {
  const F = o.frame, c = 0.07;
  for (const [z, sg] of [[0, 1], [-t, -1]] as P2[]) { for (const g of [-1, 1]) b.box(F, [c, q.h + c, 0.016], [q.x + g * (q.w / 2 + c / 2 - 0.012), (q.h + c) / 2, z + sg * 0.008], { bevel: 0.005, grain: 1 }); b.box(F, [q.w + 2 * c - 0.024, c, 0.017], [q.x, q.h + c / 2 - 0.012, z + sg * 0.0085], { bevel: 0.005 }); }
  for (const g of [-1, 1]) b.box(F, [0.018, q.h, t], [q.x + g * (q.w / 2 - 0.009), q.h / 2, -t / 2], { grain: 1 }); b.box(F, [q.w, 0.018, t], [q.x, q.h - 0.009, -t / 2]); for (const g of [-1, 1]) b.box(F, [0.012, q.h, 0.03], [q.x + g * (q.w / 2 - 0.024), q.h / 2, -0.06], { bevel: 0.003, grain: 1 });
  if (o.leafOn === false) return;
  const w = q.w - 0.044, h = q.h - 0.03, m = b.pal('#a9a49a', 0.28, 0.95);
  b.at([q.x - q.w / 2 + 0.022, 0.008, -0.022], () => b.at([w / 2, 0, 0], () => {
    const st = 0.1, pans: Hole[] = o.glazed ? [{ x: 0, y: 0.95, w: w - 2 * st, h: h - 0.95 - st }, { x: 0, y: 0.16, w: w - 2 * st, h: 0.68 }] : [{ x: -w / 4 + 0.02, y: 0.2, w: w / 2 - st * 1.25, h: 0.66 }, { x: w / 4 - 0.02, y: 0.2, w: w / 2 - st * 1.25, h: 0.66 }, { x: -w / 4 + 0.02, y: 1.0, w: w / 2 - st * 1.25, h: h - 1.0 - 0.13 }, { x: w / 4 - 0.02, y: 1.0, w: w / 2 - st * 1.25, h: h - 1.0 - 0.13 }];
    for (const g of [0, 180]) b.at([0, 0, 0], () => { b.at([0, 0, 0.02], () => wall(b, o.leaf, w, h, pans, { depth: 0.008 })); pans.forEach((p, i) => { if (o.glazed && i === 0) { if (g === 0) { b.shadow(false, () => b.plane(clearGlass(b), p.w, p.h, [p.x, p.y + p.h / 2, 0])); for (const k of [1, 2]) b.box(o.leaf, [p.w, 0.022, 0.03], [p.x, p.y + (p.h * k) / 3, 0]); } return; } field(b, o.leaf, p, 0.012, 0.016); }); }, [0, g, 0]);
    for (const g of [-1, 1]) b.quad(o.leaf, [g * w / 2, 0, g * 0.02], [g * w / 2, 0, -g * 0.02], [g * w / 2, h, -g * 0.02], [g * w / 2, h, g * 0.02]); b.quad(o.leaf, [-w / 2, h, 0.02], [w / 2, h, 0.02], [w / 2, h, -0.02], [-w / 2, h, -0.02]);
    for (const g of [-1, 1]) b.at([w / 2 - 0.055, 1.03, g * 0.02], () => { b.box(m, [0.038, 0.19, 0.007], [0, 0, 0.003], { bevel: 0.004 }); b.cyl(m, 0.009, 0.045, [0, 0.03, 0.026], { rot: [90, 0, 0], seg: 10 }); b.tube(m, [[0.0, 0.03, 0.047], [-g * 0.03, 0.03, 0.052], [-g * 0.12, 0.027, 0.05]], 0.008, { seg: 8 }); b.cyl(b.pal('#17181a', 0.7), 0.006, 0.002, [0, -0.045, 0.008], { rot: [90, 0, 0], seg: 8 }); }, [0, g > 0 ? 0 : 180, 0]);
    for (const y of [0.25, h - 0.25]) b.cyl(m, 0.008, 0.09, [-w / 2 - 0.002, y, 0.022], { seg: 8 }); b.cbox('wood', [w, h, 0.045], [0, h / 2, 0]);
  }), [0, -o.ajar, 0]);
  if (o.ajar > 25) b.opening([q.x + (q.w / 2) * (1 - Math.cos((Math.min(90, o.ajar) * Math.PI) / 180)) * 0.2, q.h / 2, -t / 2], [q.w - 0.12, q.h - 0.1]);
}
export function socket(b: Build, pos: P3, kind: 'socket' | 'switch' = 'socket'): void {
  const s = b.pal('#efeee9', 0.3), d = b.pal('#2a2a2a', 0.7); b.at(pos, () => { b.box(s, [0.082, 0.082, 0.009], [0, 0, 0.0045], { bevel: 0.003 }); if (kind === 'switch') b.box(s, [0.056, 0.056, 0.006], [0, 0, 0.0105], { bevel: 0.002, rot: [3, 0, 0] }); else { b.cyl(b.pal('#c9c8c2', 0.5), 0.02, 0.001, [0, 0, 0.0095], { rot: [90, 0, 0], seg: 20 }); b.tube(s, arcPts(0, 0, 0.021, 0, 360, 20).slice(0, 20).map(([x, y]): P3 => [x, y, 0.0095]), 0.0018, { seg: 5, closed: true }); for (const g of [-1, 1]) b.cyl(d, 0.0026, 0.0014, [g * 0.0095, 0, 0.0098], { rot: [90, 0, 0], seg: 8 }); } });
}

/** Boxes that fill a wall around its openings. */
function wallColliders(b: Build, m: SurfaceMaterial, L: number, H: number, t: number, holes: Hole[]): void {
  const xs = [...new Set([-L / 2 - t, L / 2 + t, ...holes.flatMap((q) => [q.x - q.w / 2, q.x + q.w / 2])])].sort((a, c) => a - c);
  for (let i = 0; i + 1 < xs.length; i++) { const x0 = xs[i]!, x1 = xs[i + 1]!, cx = (x0 + x1) / 2; if (x1 - x0 < 1e-3) continue; let y = 0; for (const q of [...holes.filter((k) => Math.abs(cx - k.x) < k.w / 2).sort((a, c) => a.y - c.y), { y: H, h: 0 }]) { if (q.y - y > 1e-3) b.cbox(m, [x1 - x0, q.y - y, t], [cx, (y + q.y) / 2, -t / 2]); y = q.y + q.h; } }
}
export const wallFrame = (o: { w: number; d: number }, s: Side): { pos: P3; yaw: number; L: number } => (s === 'n' ? { pos: [0, 0, -o.d / 2], yaw: 0, L: o.w } : s === 's' ? { pos: [0, 0, o.d / 2], yaw: 180, L: o.w } : s === 'e' ? { pos: [o.w / 2, 0, 0], yaw: -90, L: o.d } : { pos: [-o.w / 2, 0, 0], yaw: 90, L: o.d });
/** Runs fn in the frame of a wall. */
export function onWall(b: Build, o: { w: number; d: number }, s: Side, fn: (L: number) => void): void { const f = wallFrame(o, s); b.at(f.pos, () => fn(f.L), [0, f.yaw, 0]); }

/** One wall with everything that belongs to it, in its own frame. */
export function wallPiece(b: Build, o: RoomOpt, wo: WallOpt, L: number, S: Surf): void {
  const t = o.t ?? 0.12, F = o.frame ?? b.pal('#ecebe6', 0.35), leaf = o.doorS ?? F, skirt = o.skirt === undefined ? F : o.skirt, dark = b.pal('#1c1d1f', 0.8);
  const H = o.h, holes = openings(wo, L, H), low = o.dado;
  if (wo.kind === 'glass') { glassWall(b, L, H, o); return; }
  // both faces: the room can stand next to another one or be seen from outside
  if (low) { const cut = low.h, below = holes.filter((q) => q.y < cut).map((q) => ({ ...q, h: Math.min(q.h, cut - q.y) })), above = holes.filter((q) => q.y + q.h > cut).map((q) => ({ ...q, y: Math.max(q.y, cut), h: q.y + q.h - Math.max(q.y, cut) })); wall(b, low.s, L, cut, below, {}); wall(b, S, L, H - cut, above, { y0: cut }); b.box(F, [L, 0.025, 0.018], [0, cut, 0.007], { bevel: 0.005, skip: 'z' }); reveals(b, o.paint, holes, t); }
  else wall(b, S, L, H, holes, { depth: t, reveal: o.paint });
  b.at([0, 0, -t], () => wall(b, o.paint, L + 2 * t, H, holes.map((q) => ({ ...q, x: -q.x })), {}), [0, 180, 0]); b.quad(dark, [-L / 2 - t, H, 0], [L / 2 + t, H, 0], [L / 2 + t, H, -t], [-L / 2 - t, H, -t]);
  wallColliders(b, 'white', L, H, t, holes);
  if (skirt) { let x = -L / 2; for (const q of [...holes.filter((k) => k.y < 0.06).sort((a, c) => a.x - c.x), { type: 'gap', x: L / 2 + 1, w: 2 } as Opening]) { const e = Math.min(L / 2, q.x - q.w / 2 - (q.type === 'door' || q.type === 'gap' ? 0.058 : 0)); if (e - x > 0.02) b.box(skirt, [e - x, 0.085, 0.015], [(x + e) / 2, 0.0425, 0.0075], { bevel: 0.005 }); x = q.x + q.w / 2 + (q.type === 'door' || q.type === 'gap' ? 0.058 : 0); } }
  for (const q of holes) {
    if (q.type === 'window') windowIn(b, q, F, t, o);
    else if (q.type === 'door' || q.type === 'gap') { door(b, q, t, { ajar: o.ajar ?? 70, leaf, frame: F, leafOn: q.type === 'door', glazed: false }); if (q.type === 'gap') b.opening([q.x, q.h / 2, -t / 2], [q.w - 0.08, q.h - 0.08]); if (q.x + q.w / 2 + 0.25 < L / 2) socket(b, [q.x + q.w / 2 + 0.17, 1.08, 0], 'switch'); }
    else if (q.type === 'hatch') { b.frame(F, q.w + 0.1, q.h + 0.1, 0.06, 0.016, [q.x, q.y + q.h / 2, 0], { outer: true }); b.box(F, [q.w + 0.16, 0.03, t + 0.18], [q.x, q.y - 0.012, -t / 2], { bevel: 0.008, c: 'wood' }); b.opening([q.x, q.y + q.h / 2, -t / 2], [q.w - 0.06, q.h - 0.06]); }
    else if (q.type === 'arch') { const r = q.w / 2, y = q.h - r * 0.5, arc = (z: number): P3[] => arcPts(q.x, y, 1, 180, 0, 14).map(([x, v]): P3 => [q.x + (x - q.x) * r, y + (v - y) * r * 0.5, z]); const A = arc(0), B = arc(-t); for (let i = 0; i < 14; i++) { b.quad(o.paint, B[i]!, B[i + 1]!, A[i + 1]!, A[i]!, { tone: 0.85 }); for (const [P, g] of [[A, 1], [B, -1]] as [P3[], number][]) { const a = P[i]!, c = P[i + 1]!; if (g > 0) b.quad(S, a, c, [c[0], q.h, 0], [a[0], q.h, 0]); else b.quad(o.paint, c, a, [a[0], q.h, -t], [c[0], q.h, -t]); } } b.opening([q.x, q.h * 0.45, -t / 2], [q.w - 0.1, q.h * 0.85]); }
  }
  const taken = (x: number): boolean => holes.some((q) => q.y < 0.4 && Math.abs(x - q.x) < q.w / 2 + 0.2) || Math.abs(x) > L / 2 - 0.15; for (const x of [-L / 2 + 0.45, L / 2 - 0.45]) if (!taken(x) && L > 1.6) socket(b, [x, 0.3, 0]);
}

export function room(b: Build, o: RoomOpt): void {
  const t = o.t ?? 0.12;
  for (const s of SIDES) if (o.walls[s].kind !== 'none') onWall(b, o, s, (L) => wallPiece(b, o, o.walls[s], L, o.accent?.side === s ? o.accent.s : o.paint));
  // floor and ceiling, with a hole for stairs
  const slab = (s: Surf, y: number, up: boolean, cut: boolean, m: SurfaceMaterial): void => {
    const x0 = -o.w / 2, x1 = o.w / 2, z0 = -o.d / 2, z1 = o.d / 2, H = o.hole, rects: [number, number, number, number][] = cut && H ? [[x0, z0, x1, H.z - H.d / 2], [x0, H.z + H.d / 2, x1, z1], [x0, H.z - H.d / 2, H.x - H.w / 2, H.z + H.d / 2], [H.x + H.w / 2, H.z - H.d / 2, x1, H.z + H.d / 2]] : [[x0, z0, x1, z1]];
    for (const [a, c, e, f] of rects) { if (e - a < 0.01 || f - c < 0.01) continue; if (up) b.quad(s, [a, y, f], [e, y, f], [e, y, c], [a, y, c], { uv: [a, f, e, f, e, c, a, c] }); else b.quad(s, [a, y, c], [e, y, c], [e, y, f], [a, y, f]); b.cbox(m, [e - a + (cut ? 0 : 2 * t), 0.14, f - c + (cut ? 0 : 2 * t)], [(a + e) / 2, y + (up ? -0.07 : 0.07), (c + f) / 2]); }
    if (cut && H) { const e = 0.28, A: P3[] = [[H.x - H.w / 2, y, H.z - H.d / 2], [H.x + H.w / 2, y, H.z - H.d / 2], [H.x + H.w / 2, y, H.z + H.d / 2], [H.x - H.w / 2, y, H.z + H.d / 2]]; A.forEach((p, i) => { const q = A[(i + 1) % 4]!, dy = up ? -e : e, lo = Math.min(y, y + dy), hi = Math.max(y, y + dy); b.quad(o.paint, [p[0], lo, p[2]], [q[0], lo, q[2]], [q[0], hi, q[2]], [p[0], hi, p[2]]); }); }
  };
  slab(o.floor, 0, true, o.hole?.in === 'floor', o.floorC ?? 'wood');
  if (o.ceiling === 'none') return;
  const white = painted(b, '#f4f2ec'); slab(o.ceiling === 'tiles' ? b.pal('#6d6e6c', 0.9) : white, o.h, false, o.hole?.in === 'ceiling', 'white');
  if (o.ceiling === 'beams') { const n = Math.max(2, Math.round(o.w / 1.1)), s = b.tuv('weathered_planks', { tint: '#8a6a4a' }); for (let i = 0; i < n; i++) b.box(s, [0.14, 0.17, o.d], [-o.w / 2 + ((i + 0.5) * o.w) / n, o.h - 0.085, 0], { bevel: 0.012, c: 'wood', grain: 2 }); }
}
function reveals(b: Build, s: Surf, holes: Hole[], t: number): void { for (const q of holes) { const x0 = q.x - q.w / 2, x1 = q.x + q.w / 2, y0 = q.y, y1 = q.y + q.h; if (y0 > 0.01) b.quad(s, [x0, y0, 0], [x1, y0, 0], [x1, y0, -t], [x0, y0, -t]); b.quad(s, [x1, y1, 0], [x0, y1, 0], [x0, y1, -t], [x1, y1, -t]); b.quad(s, [x0, y1, 0], [x0, y0, 0], [x0, y0, -t], [x0, y1, -t]); b.quad(s, [x1, y0, 0], [x1, y1, 0], [x1, y1, -t], [x1, y0, -t]); } }
/** Office partition: glass panes in slim black profiles with a doorway. */
export function glassWall(b: Build, L: number, H: number, o: { ajar?: number }): void {
  const m = b.pal('#1b1c1e', 0.4, 0.6), gl = clearGlass(b), n = Math.max(2, Math.round(L / 1.05)), s = L / n, di = Math.floor(n / 2), g: Surf = b.pal('#cfd4d2', 0.6);
  b.box(m, [L, 0.05, 0.05], [0, 0.025, 0], { bevel: 0.004 }); b.box(m, [L, 0.05, 0.05], [0, H - 0.025, 0], { bevel: 0.004 }); for (let i = 0; i <= n; i++) b.box(m, [0.04, H, 0.05], [-L / 2 + i * s, H / 2, 0], { bevel: 0.004, c: 'metal' }); b.box(m, [L, 0.04, 0.045], [0, 2.12, 0], { c: 'metal' });
  for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * s; b.shadow(false, () => b.plane({ ...gl }, s - 0.04, H - 2.17, [x, (H + 2.12) / 2, 0])); if (i === di) continue; b.shadow(false, () => { b.plane(gl, s - 0.04, 2.05, [x, 1.075, 0]); for (let k = 0; k < 3; k++) b.box(g, [s - 0.06, 0.05, 0.002], [x, 1.25 + k * 0.09, 0.003], { skip: 'xXyY' }); }); b.cbox('glass', [s - 0.04, 2.05, 0.02], [x, 1.075, 0]); } b.cbox('glass', [L, H - 2.15, 0.02], [0, (H + 2.15) / 2, 0]);
  const x = -L / 2 + di * s + 0.03, w = s - 0.06; b.at([x, 0, 0], () => { b.frame(m, w, 2.04, 0.045, 0.036, [w / 2, 1.06, -0.018], { outer: true, back: true }); b.shadow(false, () => b.plane(gl, w - 0.09, 1.95, [w / 2, 1.06, 0])); b.tube(b.pal('#c5c8c9', 0.25, 0.9), [[w - 0.07, 0.75, 0.05], [w - 0.07, 1.4, 0.05]], 0.011, { seg: 8 }); b.cbox('glass', [w, 2.04, 0.04], [w / 2, 1.06, 0]); }, [0, -(o.ajar ?? 80), 0]); b.opening([x + w / 2, 1.05, 0], [w - 0.1, 1.95]);
}

// ── parameters shared by all rooms
const KINDS: Record<WallKind, [string, string]> = { solid: ['Wall', 'Duvar'], door: ['Door', 'Kapı'], doorway: ['Doorway', 'Kapı boşluğu'], arch: ['Arch', 'Kemer'], hatch: ['Serving hatch', 'Servis penceresi'], window: ['Window', 'Pencere'], windows: ['Two windows', 'İki pencere'], wide: ['Wide window', 'Geniş pencere'], french: ['Balcony door', 'Balkon kapısı'], high: ['High windows', 'Yüksek pencereler'], glass: ['Glass partition', 'Cam bölme'], none: ['Open', 'Açık'] };
const NAME: Record<Side, [string, string]> = { n: ['North wall', 'Kuzey duvarı'], e: ['East wall', 'Doğu duvarı'], s: ['South wall', 'Güney duvarı'], w: ['West wall', 'Batı duvarı'] };
export function shellParams(w: number, d: number, h: number, walls: Record<Side, WallKind>, o: { day?: number; max?: number; ajar?: number } = {}): ParamSpec[] {
  const m = o.max ?? 14; return [pNum('w', ['Width', 'Genişlik'], w, 1.4, m, 0.1), pNum('d', ['Depth', 'Derinlik'], d, 1.4, m, 0.1), pNum('h', ['Height', 'Yükseklik'], h, 2.2, 9, 0.05), ...SIDES.flatMap((s) => [pSel(`wall_${s}`, NAME[s], walls[s], KINDS), pNum(`wall_${s}_at`, [`${NAME[s][0]}: offset`, `${NAME[s][1]}: kayma`], 0, -6, 6, 0.1)]), pNum('ajar', ['Door angle', 'Kapı açısı'], o.ajar ?? 75, 0, 110, 5), pNum('day', ['Daylight', 'Gün ışığı'], o.day ?? 0.8, 0, 1, 0.05)];
}
/** Dimensions, walls and daylight from the parameters. */
export function shellOf(p: PrefabParams): Pick<RoomOpt, 'w' | 'd' | 'h' | 'walls' | 'ajar' | 'day'> {
  const wo = (s: Side): WallOpt => ({ kind: str(p, `wall_${s}`, 'solid') as WallKind, at: num(p, `wall_${s}_at`, 0) });
  return { w: num(p, 'w', 4), d: num(p, 'd', 4), h: num(p, 'h', 2.6), walls: { n: wo('n'), e: wo('e'), s: wo('s'), w: wo('w') }, ajar: num(p, 'ajar', 75), day: num(p, 'day', 0.8) };
}
/** Usual flat: painted plaster, wood or tile floor, white joinery. */
export const PAINT: Record<string, { en: string; tr: string; c: string }> = { white: { en: 'White', tr: 'Beyaz', c: '#f2efe8' }, sand: { en: 'Sand', tr: 'Kum', c: '#d8c7a8' }, sage: { en: 'Sage', tr: 'Adaçayı', c: '#a9b39a' }, clay: { en: 'Clay', tr: 'Kil', c: '#c08a6c' }, blue: { en: 'Dusty blue', tr: 'Puslu mavi', c: '#8fa3b4' }, ink: { en: 'Ink', tr: 'Mürekkep', c: '#33404d' }, plum: { en: 'Plum', tr: 'Mürdüm', c: '#6a4a5a' } };
export const paintOf = (b: Build, k: string): Surf => painted(b, (PAINT[k] ?? PAINT.white!).c);
export const pPaint = (key: string, label: [string, string], d: string): ParamSpec => pSel(key, label, d, Object.fromEntries(Object.entries(PAINT).map(([k, v]) => [k, [v.en, v.tr]])));
const FLOORS: Record<string, [string, string]> = { parquet: ['Herringbone parquet', 'Balıksırtı parke'], laminate: ['Boards', 'Laminat'], tiles: ['Tiles', 'Karo'], terrazzo: ['Terrazzo', 'Terrazzo'], marble: ['Marble mosaic', 'Mermer mozaik'], slate: ['Dark slabs', 'Koyu plaka'], carpet: ['Carpet', 'Halıfleks'], concrete: ['Concrete', 'Beton'], rubber: ['Rubber', 'Kauçuk'] };
export const pFloor = (d: string): ParamSpec => pSel('floor', ['Floor', 'Zemin'], d, FLOORS);
export function floorOf(b: Build, k: string): { floor: Surf; floorC: SurfaceMaterial } {
  switch (k) {
    case 'laminate': return { floor: b.tuv('laminate_floor_02'), floorC: 'wood' };
    case 'tiles': return { floor: b.tuv('interior_tiles'), floorC: 'concrete' };
    case 'terrazzo': return { floor: stone(b, '#cfc9bd', 'floor'), floorC: 'concrete' };
    case 'marble': return { floor: b.tuv('marble_tiles'), floorC: 'concrete' };
    case 'slate': return { floor: ceramic(b, '#54585b', 'slab'), floorC: 'concrete' };
    case 'carpet': return { floor: b.tuv('dirty_carpet', { tint: '#8d929a' }), floorC: 'fabric' };
    case 'concrete': return { floor: b.tex('concrete_floor_worn_001'), floorC: 'concrete' };
    case 'rubber': return { floor: b.tuv('rubber_tiles'), floorC: 'rubber' };
    default: return { floor: b.tuv('herringbone_parquet'), floorC: 'wood' };
  }
}
