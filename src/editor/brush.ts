// Terrain brushes on plain arrays. The caller owns the arrays, a stroke returns the touched rectangle so that only this part is refreshed.
import { deflateSync } from 'fflate';
import { fromBase64, inflateCapped } from './codec';

export type SculptTool = 'raise' | 'lower' | 'smooth' | 'flatten' | 'ramp' | 'noise' | 'erode';
/** Inclusive sample range. */
export interface Rect { x0: number; z0: number; x1: number; z1: number }
export interface HeightGrid { n: number; size: number; heights: Float32Array }
export interface Brush { x: number; z: number; /** metres */ radius: number; /** 0..1 */ strength: number; /** 0 soft .. 1 hard edge */ hardness: number }

export const PAINT_N = 512;
/** Sculpted height stays within what the stored centimetres can hold. */
export const MAX_DELTA = 320;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
/** 1 inside, smooth to 0 at the rim. */
export function falloff(d: number, hardness: number): number {
  if (d >= 1) return 0;
  const h = clamp(hardness, 0, 0.98);
  if (d <= h) return 1;
  const t = 1 - (d - h) / (1 - h);
  return t * t * (3 - 2 * t);
}
export function unionRect(a: Rect | null, b: Rect | null): Rect | null {
  if (!a || !b) return a ?? b;
  return { x0: Math.min(a.x0, b.x0), z0: Math.min(a.z0, b.z0), x1: Math.max(a.x1, b.x1), z1: Math.max(a.z1, b.z1) };
}
const cell = (g: { n: number; size: number }): number => g.size / (g.n - 1);
export function rectAround(g: { n: number; size: number }, x: number, z: number, r: number): Rect | null {
  const c = cell(g), h = g.size / 2;
  const x0 = Math.max(0, Math.ceil((x - r + h) / c)), x1 = Math.min(g.n - 1, Math.floor((x + r + h) / c));
  const z0 = Math.max(0, Math.ceil((z - r + h) / c)), z1 = Math.min(g.n - 1, Math.floor((z + r + h) / c));
  return x0 > x1 || z0 > z1 ? null : { x0, z0, x1, z1 };
}
export function sampleHeight(g: HeightGrid, x: number, z: number): number {
  const c = cell(g), h = g.size / 2;
  const fx = clamp((x + h) / c, 0, g.n - 1.001), fz = clamp((z + h) / c, 0, g.n - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, a = j * g.n + i;
  const H = g.heights;
  return (H[a] * (1 - u) + H[a + 1] * u) * (1 - v) + (H[a + g.n] * (1 - u) + H[a + g.n + 1] * u) * v;
}

const hash = (x: number, z: number): number => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
function valueNoise(x: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(z);
  const u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}
const fbm = (x: number, z: number): number => valueNoise(x, z) + 0.5 * valueNoise(x * 2.1 + 17, z * 2.1) + 0.25 * valueNoise(x * 4.3, z * 4.3 + 31);

export class Sculptor {
  private tmp = new Float32Array(0);
  private seed = 1;
  constructor(readonly grid: HeightGrid) {}
  private rand(): number { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }

  /** One brush dab. `dt` in seconds makes the result independent of the frame rate. `level` is the target of flatten. */
  dab(tool: Exclude<SculptTool, 'ramp'>, b: Brush, dt: number, level = 0): Rect | null {
    const g = this.grid;
    const r = rectAround(g, b.x, b.z, b.radius);
    if (!r) return null;
    if (tool === 'erode') return this.erode(b, dt, r);
    const c = cell(g), half = g.size / 2, H = g.heights;
    // Big brushes work faster, so that a stroke feels the same at every size
    const rate = b.strength * dt * (1.5 + b.radius * 0.35);
    const blend = 1 - Math.exp(-dt * 10 * b.strength);
    if (tool === 'smooth') this.copy(r, 2);
    for (let j = r.z0; j <= r.z1; j++) for (let i = r.x0; i <= r.x1; i++) {
      const x = i * c - half, z = j * c - half;
      const w = falloff(Math.hypot(x - b.x, z - b.z) / b.radius, b.hardness);
      if (w <= 0) continue;
      const k = j * g.n + i;
      if (tool === 'raise') H[k] += rate * w;
      else if (tool === 'lower') H[k] -= rate * w;
      else if (tool === 'flatten') H[k] += (level - H[k]) * w * blend;
      else if (tool === 'noise') { const f = 2.2 / Math.max(b.radius, 2 * c); H[k] += fbm(x * f * 2, z * f * 2) * rate * w * 0.8; }
      else H[k] += (this.average(i, j) - H[k]) * w * blend;
    }
    return r;
  }
  // Smoothing reads a copy, otherwise the result leans in scan direction.
  private box: Rect = { x0: 0, z0: 0, x1: 0, z1: 0 };
  private copy(r: Rect, pad: number): void {
    const n = this.grid.n;
    this.box = { x0: Math.max(0, r.x0 - pad), z0: Math.max(0, r.z0 - pad), x1: Math.min(n - 1, r.x1 + pad), z1: Math.min(n - 1, r.z1 + pad) };
    const w = this.box.x1 - this.box.x0 + 1, h = this.box.z1 - this.box.z0 + 1;
    if (this.tmp.length < w * h) this.tmp = new Float32Array(w * h);
    for (let j = 0; j < h; j++) { const from = (this.box.z0 + j) * n + this.box.x0; this.tmp.set(this.grid.heights.subarray(from, from + w), j * w); }
  }
  private average(i: number, j: number): number {
    const b = this.box, w = b.x1 - b.x0 + 1;
    let s = 0, n = 0;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const x = clamp(i + di, b.x0, b.x1), z = clamp(j + dj, b.z0, b.z1);
      const k = di * di + dj * dj <= 2 ? 2 : 1;
      s += this.tmp[(z - b.z0) * w + x - b.x0] * k;
      n += k;
    }
    return s / n;
  }

  /** Water drops that start inside the brush, carry soil downhill and drop it where they slow down. */
  private erode(b: Brush, dt: number, r: Rect): Rect {
    const g = this.grid, n = g.n, H = g.heights, c = cell(g), half = g.size / 2;
    const drops = Math.min(4000, Math.ceil(dt * 60 * (8 + ((r.x1 - r.x0) * (r.z1 - r.z0)) / 20) * (0.3 + b.strength)));
    const out: Rect = { ...r };
    for (let d = 0; d < drops; d++) {
      const a = this.rand() * Math.PI * 2, q = Math.sqrt(this.rand()) * b.radius;
      let x = (b.x + Math.cos(a) * q + half) / c, z = (b.z + Math.sin(a) * q + half) / c;
      let dx = 0, dz = 0, water = 1, soil = 0, speed = 1;
      for (let s = 0; s < 28; s++) {
        const i = Math.floor(x), j = Math.floor(z);
        if (i < 1 || j < 1 || i >= n - 2 || j >= n - 2) break;
        const u = x - i, v = z - j, k = j * n + i;
        const h00 = H[k], h10 = H[k + 1], h01 = H[k + n], h11 = H[k + n + 1];
        const gx = ((h10 - h00) * (1 - v) + (h11 - h01) * v) / c, gz = ((h01 - h00) * (1 - u) + (h11 - h10) * u) / c;
        dx = dx * 0.35 - gx * 0.65; dz = dz * 0.35 - gz * 0.65;
        const l = Math.hypot(dx, dz);
        if (l < 1e-4) break;
        dx /= l; dz /= l;
        const h = (h00 * (1 - u) + h10 * u) * (1 - v) + (h01 * (1 - u) + h11 * u) * v;
        const nx = x + dx, nz = z + dz;
        const i2 = Math.floor(nx), j2 = Math.floor(nz);
        if (i2 < 1 || j2 < 1 || i2 >= n - 2 || j2 >= n - 2) break;
        const u2 = nx - i2, v2 = nz - j2, k2 = j2 * n + i2;
        const drop = (H[k2] * (1 - u2) + H[k2 + 1] * u2) * (1 - v2) + (H[k2 + n] * (1 - u2) + H[k2 + n + 1] * u2) * v2 - h;
        const cap = Math.max(-drop, 0.01 * c) * speed * water * 0.9;
        let take: number;
        if (soil > cap || drop > 0) take = -(drop > 0 ? Math.min(drop, soil) : (soil - cap) * 0.2);
        else take = Math.min((cap - soil) * 0.12, -drop);
        soil += take;
        H[k] -= take * (1 - u) * (1 - v); H[k + 1] -= take * u * (1 - v); H[k + n] -= take * (1 - u) * v; H[k + n + 1] -= take * u * v;
        if (i < out.x0) out.x0 = i; if (i + 1 > out.x1) out.x1 = i + 1; if (j < out.z0) out.z0 = j; if (j + 1 > out.z1) out.z1 = j + 1;
        speed = Math.sqrt(Math.max(0.05, speed * speed - drop / c)); if (speed > 3) speed = 3;
        water *= 0.94;
        x = nx; z = nz;
      }
      // What is left settles around the last position, wide enough not to leave a spike
      const i = Math.floor(x), j = Math.floor(z);
      if (soil > 0 && i > 0 && j > 0 && i < n - 1 && j < n - 1) for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) H[(j + q) * n + i + p] += soil * (p && q ? 0.0625 : p || q ? 0.125 : 0.25);
    }
    return out;
  }

  /** Straight road between two points: flat across, linear along, soft shoulders. */
  ramp(from: { x: number; z: number; y: number }, to: { x: number; z: number; y: number }, radius: number, hardness: number, base: Float32Array): Rect | null {
    const g = this.grid, c = cell(g), half = g.size / 2;
    const r = unionRect(rectAround(g, from.x, from.z, radius), rectAround(g, to.x, to.z, radius));
    if (!r) return null;
    const dx = to.x - from.x, dz = to.z - from.z, l2 = dx * dx + dz * dz || 1e-6;
    for (let j = r.z0; j <= r.z1; j++) for (let i = r.x0; i <= r.x1; i++) {
      const x = i * c - half, z = j * c - half, k = j * g.n + i;
      const t = clamp(((x - from.x) * dx + (z - from.z) * dz) / l2, 0, 1);
      const w = falloff(Math.hypot(x - from.x - dx * t, z - from.z - dz * t) / radius, Math.max(0.35, hardness));
      g.heights[k] = base[k] + (from.y + (to.y - from.y) * t - base[k]) * w;
    }
    return r;
  }
}

/** Paint channels 0..3 are masks of terrain layers. Painting one pushes the others back, erasing pushes all back. */
export function paintDab(data: Uint8Array, size: number, channel: number, b: Brush, dt: number): Rect | null {
  const g = { n: PAINT_N, size };
  const r = rectAround(g, b.x, b.z, Math.max(b.radius, cell(g)));
  if (!r) return null;
  const c = cell(g), half = size / 2, blend = 1 - Math.exp(-dt * 14 * b.strength);
  for (let j = r.z0; j <= r.z1; j++) for (let i = r.x0; i <= r.x1; i++) {
    const w = falloff(Math.hypot(i * c - half - b.x, j * c - half - b.z) / Math.max(b.radius, cell(g)), b.hardness) * blend;
    if (w <= 0) continue;
    const k = (j * PAINT_N + i) * 4;
    for (let q = 0; q < 4; q++) {
      const v = data[k + q], target = q === channel ? 255 : 0;
      if (v === target) continue;
      // At least one step, or 8 bits get stuck just before the end
      const d = (target - v) * w;
      data[k + q] = clamp(Math.round(v + (Math.abs(d) < 1 && w > 0.02 ? Math.sign(d) : d)), 0, 255);
    }
  }
  return r;
}

// ── Storage inside MapDef: deflated little endian data in base64
const b64 = (bytes: Uint8Array): string => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
/** Height deltas in metres -> Int16 centimetres. Undefined when nothing was sculpted. */
export function encodeSculpt(delta: Float32Array): string | undefined {
  const cm = new Int16Array(delta.length);
  let any = false;
  for (let i = 0; i < delta.length; i++) { cm[i] = Math.round(clamp(delta[i], -MAX_DELTA, MAX_DELTA) * 100); if (cm[i]) any = true; }
  return any ? b64(deflateSync(new Uint8Array(cm.buffer), { level: 6 })) : undefined;
}
export function decodeSculpt(s: string | undefined, n: number): Float32Array {
  const out = new Float32Array(n * n);
  if (!s) return out;
  try {
    const raw = inflateCapped(fromBase64(s), n * n * 2);
    const cm = new Int16Array(raw.buffer, 0, Math.min(n * n, raw.length >> 1));
    for (let i = 0; i < cm.length; i++) out[i] = cm[i] / 100;
  } catch { /* damaged sculpt data: the generated terrain stays */ }
  return out;
}
export function encodePaint(data: Uint8Array): string | undefined { return data.some((v) => v) ? b64(deflateSync(data, { level: 6 })) : undefined; }
export function decodePaint(s: string | undefined): Uint8Array {
  const out = new Uint8Array(PAINT_N * PAINT_N * 4);
  if (!s) return out;
  try { out.set(inflateCapped(fromBase64(s), out.length)); } catch { /* as above */ }
  return out;
}
/** Paint of a terrain whose size changes: it stays where it is on the ground. */
export function resamplePaint(paint: Uint8Array, from: number, to: number): Uint8Array {
  const out = new Uint8Array(paint.length), c = to / (PAINT_N - 1), k = (PAINT_N - 1) / from;
  for (let j = 0; j < PAINT_N; j++) for (let i = 0; i < PAINT_N; i++) {
    const fx = (i * c - to / 2 + from / 2) * k, fz = (j * c - to / 2 + from / 2) * k;
    if (fx < 0 || fz < 0 || fx > PAINT_N - 1 || fz > PAINT_N - 1) continue;
    const x = Math.min(PAINT_N - 2, Math.floor(fx)), z = Math.min(PAINT_N - 2, Math.floor(fz)), u = fx - x, v = fz - z, a = (z * PAINT_N + x) * 4, b = a + PAINT_N * 4;
    for (let q = 0; q < 4; q++) out[(j * PAINT_N + i) * 4 + q] = Math.round((paint[a + q] * (1 - u) + paint[a + 4 + q] * u) * (1 - v) + (paint[b + q] * (1 - u) + paint[b + 4 + q] * u) * v);
  }
  return out;
}
/** Bilinear resampling when the resolution or the size changes: sculpting stays where it is on the ground. */
export function resampleSculpt(delta: Float32Array, from: { n: number; size: number }, to: { n: number; size: number }): Float32Array {
  const g: HeightGrid = { ...from, heights: delta };
  const out = new Float32Array(to.n * to.n);
  const c = cell(to), half = to.size / 2, lim = from.size / 2;
  for (let j = 0; j < to.n; j++) for (let i = 0; i < to.n; i++) {
    const x = i * c - half, z = j * c - half;
    if (Math.abs(x) <= lim && Math.abs(z) <= lim) out[j * to.n + i] = sampleHeight(g, x, z);
  }
  return out;
}
