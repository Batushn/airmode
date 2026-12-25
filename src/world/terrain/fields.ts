// CPU side of the terrain: slopes, sun and sky visibility, layer weights. Works on rectangles so that the editor can refresh a brush dab only.
import type { TerrainDef, TerrainLayer } from '../../core/types';
import { fbmNoise, patchNoise } from './noise';
import { curvePoints } from './spec';

/** Inclusive sample range. */
export interface Rect { x0: number; z0: number; x1: number; z1: number }
export const PAINT_N = 512;
export const MAX_LAYERS = 6;

/** A square grid of samples centred at the origin with everything derived from it. */
export class Field {
  /** dh/dx, dh/dz per sample. */
  readonly slope: Float32Array;
  /** 1 lit .. 0 in the shadow of the terrain itself. */
  readonly sun: Float32Array;
  readonly cell: number;
  constructor(readonly n: number, readonly size: number, readonly heights: Float32Array, /** rock, flow, sediment, sky view per sample */ readonly masks: Float32Array) {
    this.cell = size / (n - 1);
    this.slope = new Float32Array(n * n * 2);
    this.sun = new Float32Array(n * n).fill(1);
    this.updateSlopes();
  }

  updateSlopes(r: Rect = { x0: 0, z0: 0, x1: this.n - 1, z1: this.n - 1 }): void {
    const { n, heights: h, slope, cell } = this, m = n - 1;
    for (let z = r.z0; z <= r.z1; z++) {
      const up = z > 0 ? n : 0, down = z < m ? n : 0, iz = 1 / ((up + down) / n * cell);
      for (let x = r.x0; x <= r.x1; x++) {
        const i = z * n + x, l = x > 0 ? 1 : 0, q = x < m ? 1 : 0;
        slope[i * 2] = (h[i + q] - h[i - l]) / ((l + q) * cell);
        slope[i * 2 + 1] = (h[i + down] - h[i - up]) * iz;
      }
    }
  }

  /** Bilinear value of one of the interleaved arrays. */
  sample(a: Float32Array, stride: number, k: number, x: number, z: number): number {
    const m = this.n - 1;
    const fx = Math.min(m - 1e-4, Math.max(0, (x / this.size + 0.5) * m)), fz = Math.min(m - 1e-4, Math.max(0, (z / this.size + 0.5) * m));
    const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, i = iz * this.n + ix;
    const p = a[i * stride + k], q = a[(i + 1) * stride + k], r = a[(i + this.n) * stride + k], s = a[(i + this.n + 1) * stride + k];
    return p + (q - p) * u + (r - p) * v + (p - q - r + s) * u * v;
  }
  height(x: number, z: number): number { return this.sample(this.heights, 1, 0, x, z); }

  /**
   * Which parts lie in the shadow of a hill. Walks over the grid away from the sun and carries the height of the shadow along.
   * `outside(x, z)` returns that height at the border, e.g. from the mountains of the wide map.
   */
  castSun(dir: { x: number; y: number; z: number }, softness: number, outside?: (x: number, z: number) => number): Float32Array {
    const { n, heights: h, sun, cell, size } = this;
    const flat = Math.hypot(dir.x, dir.z);
    if (dir.y <= 0.01) { sun.fill(dir.y > -0.05 ? 1 : 0); return sun; }
    if (flat < 1e-3) { sun.fill(1); return sun; }
    const shade = new Float32Array(n * n);
    const alongX = Math.abs(dir.x) >= Math.abs(dir.z);
    const major = alongX ? dir.x : dir.z, minor = alongX ? dir.z : dir.x;
    const step = major > 0 ? -1 : 1; // direction of the walk: away from the sun
    const shift = minor / Math.abs(major); // side step towards the sun per row
    const drop = (dir.y / Math.abs(major)) * cell; // the shadow line falls this much per row
    const at = (a: number, b: number) => (alongX ? b * n + a : a * n + b);
    const border = (a: number, b: number): number => {
      if (!outside) return -1e9;
      const u = a * cell - size / 2, v = b * cell - size / 2;
      return alongX ? outside(u, v) : outside(v, u);
    };
    for (let k = 0; k < n; k++) {
      const a = step > 0 ? k : n - 1 - k;
      for (let b = 0; b < n; b++) {
        const i = at(a, b);
        let s: number;
        const f = b + shift;
        if (k === 0 || f < 0 || f > n - 1) s = border(a, b);
        else {
          const j = Math.min(n - 2, Math.floor(f)), t = f - j;
          const p = at(a - step, j), q = at(a - step, j + 1);
          const s0 = Math.max(shade[p], h[p]), s1 = Math.max(shade[q], h[q]);
          s = s0 + (s1 - s0) * t - drop;
        }
        shade[i] = s;
        const t = Math.min(1, Math.max(0, (s - h[i]) / softness));
        sun[i] = 1 - t * t * (3 - 2 * t);
      }
    }
    return shade;
  }
}

// ─── Layer weights

const smooth = (a: number, b: number, x: number): number => {
  if (a >= b) return x >= a ? 1 : 0;
  const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a);
  return t * t * (3 - 2 * t);
};
const range = (r: readonly number[], x: number): number => smooth(r[0], r[1], x) * (1 - (r[2] >= r[3] ? (x > r[3] ? 1 : 0) : smooth(r[2], r[3], x)));

/** Roads per texel. */
export interface Paths { /** metres outside the road bed, negative inside */ edge: Float32Array; /** 0..1 where grass grows between the wheels of a narrow track */ crown: Float32Array }
export function pathField(def: TerrainDef, res: number): Paths | null {
  const paths = def.ops.filter((o) => o.op === 'path');
  if (!paths.length) return null;
  const out = new Float32Array(res * res).fill(99), crown = new Float32Array(res * res);
  const c = def.size / res, half = def.size / 2;
  for (const o of paths) {
    const pts = curvePoints(o.points, Math.max(1.5, c * 2));
    const reach = o.width / 2 + 4;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-6;
      const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach + half) / c)), x1 = Math.min(res - 1, Math.ceil((Math.max(ax, bx) + reach + half) / c));
      const z0 = Math.max(0, Math.floor((Math.min(az, bz) - reach + half) / c)), z1 = Math.min(res - 1, Math.ceil((Math.max(az, bz) + reach + half) / c));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const px = (x + 0.5) * c - half - ax, pz = (z + 0.5) * c - half - az;
        const t = Math.min(1, Math.max(0, (px * ex + pz * ez) / l2));
        const d = Math.hypot(px - ex * t, pz - ez * t) - o.width / 2;
        const k = z * res + x;
        if (d < out[k]) {
          out[k] = d;
          crown[k] = o.width > 2.4 && o.width < 4.6 ? Math.max(0, 1 - (d + o.width / 2) / 0.55) : 0;
        }
      }
    }
  }
  return { edge: out, crown };
}

export interface SplatSource {
  field: Field;
  layers: TerrainLayer[];
  /** Texels per side. */
  res: number;
  paint?: Uint8Array | null;
  paths?: Paths | null;
}

/** Masks of a layer that are no painted channel, by their number in the loop below. */
const MASKS = ['', 'flow', 'sediment', 'rock', 'noise', 'path'], PAINTED = 6;

/**
 * Evaluates the layer rules. Two RGBA8 slices: weights 0..3, then weights 4..5, flow, roads: 128 + 20 per metre from the edge inwards.
 * Later layers cover earlier ones.
 */
export function splat(src: SplatSource, out: Uint8Array, r: Rect = { x0: 0, z0: 0, x1: src.res - 1, z1: src.res - 1 }): void {
  const { field: f, res, paint, paths } = src;
  const layers = src.layers.slice(0, MAX_LAYERS), count = layers.length;
  const { n, size, heights: H, slope: S, masks: M } = f;
  const m = n - 1, slice = res * res * 4;
  const w = new Float32Array(MAX_LAYERS);
  const deg = 180 / Math.PI;
  // One shape of object for all rules: this loop runs two million times while a map loads.
  const rules = layers.map((l) => {
    const mask = l.mask ?? (!l.slope && !l.height ? 'noise' : undefined), known = MASKS.indexOf(mask ?? '');
    return {
      slope: l.slope ?? null, height: l.height ?? null, kind: !mask ? 0 : known < 0 ? PAINTED : known, channel: mask && known < 0 ? mask.charCodeAt(5) - 48 : 0,
      amount: l.noise ?? 0.35, fade: l.height ? Math.max(6, Math.min(60, Math.max(l.height[1] - l.height[0], l.height[3] - l.height[2]))) : 0,
    };
  });
  for (let tz = r.z0; tz <= r.z1; tz++) {
    const z = ((tz + 0.5) / res - 0.5) * size;
    const fz = Math.min(m - 1e-3, ((tz + 0.5) / res) * m), iz = Math.floor(fz), v = fz - iz;
    for (let tx = r.x0; tx <= r.x1; tx++) {
      const x = ((tx + 0.5) / res - 0.5) * size;
      const fx = Math.min(m - 1e-3, ((tx + 0.5) / res) * m), ix = Math.floor(fx), u = fx - ix;
      const i = iz * n + ix;
      const a = (1 - u) * (1 - v), b = u * (1 - v), c = (1 - u) * v, d = u * v;
      const h = H[i] * a + H[i + 1] * b + H[i + n] * c + H[i + n + 1] * d;
      const gx = S[i * 2] * a + S[i * 2 + 2] * b + S[(i + n) * 2] * c + S[(i + n) * 2 + 2] * d;
      const gz = S[i * 2 + 1] * a + S[i * 2 + 3] * b + S[(i + n) * 2 + 1] * c + S[(i + n) * 2 + 3] * d;
      const slope = Math.atan(Math.sqrt(gx * gx + gz * gz)) * deg;
      const m0 = i * 4, m1 = m0 + 4, m2 = (i + n) * 4, m3 = m2 + 4;
      const flow = M[m0 + 1] * a + M[m1 + 1] * b + M[m2 + 1] * c + M[m3 + 1] * d;
      const n1 = patchNoise(x, z, 17) - 0.5, n2 = patchNoise(z + 400, x - 700, 4.3) - 0.5;
      const wobble = n1 * 1.3 + n2 * 0.9;
      const road = paths ? paths.edge[tz * res + tx] : 99, crown = paths ? paths.crown[tz * res + tx] : 0;
      let left = 1;
      for (let k = count - 1; k >= 0; k--) {
        let t = 1;
        if (k > 0) {
          const l = rules[k], e = wobble * l.amount;
          if (l.slope) t *= range(l.slope, slope + e * 22);
          if (t > 0 && l.height) t *= range(l.height, h + e * l.fade * 1.6);
          if (t > 0) switch (l.kind) {
            case 0: break;
            case 1: t *= smooth(0.32, 0.62, flow + e * 0.5); break;
            case 2: t *= smooth(0.25, 0.6, M[m0 + 2] * a + M[m1 + 2] * b + M[m2 + 2] * c + M[m3 + 2] * d + e * 0.6); break;
            case 3: t *= smooth(0.3, 0.7, M[m0] * a + M[m1] * b + M[m2] * c + M[m3] * d + e * 0.6); break;
            case 4: t *= smooth(0.40, 0.72, fbmNoise(x + k * 517, z - k * 231, 58) + (l.amount - 0.5) * 0.36 + n1 * 0.10 + n2 * 0.07); break;
            case 5: t *= (1 - smooth(-0.55, 0.6, road + (n1 * 0.7 + n2 * 0.5) * l.amount)) * (1 - crown * smooth(0.3, 0.75, 0.55 + n1 * 0.8 + n2 * 0.5)); break;
            default: {
              if (!paint) { t = 0; break; }
              const px = Math.min(PAINT_N - 1.001, Math.max(0, (x / size + 0.5) * (PAINT_N - 1))), pz = Math.min(PAINT_N - 1.001, Math.max(0, (z / size + 0.5) * (PAINT_N - 1)));
              const jx = Math.floor(px), jz = Math.floor(pz), pu = px - jx, pv = pz - jz, q = (jz * PAINT_N + jx) * 4 + l.channel;
              const p = ((paint[q] * (1 - pu) + paint[q + 4] * pu) * (1 - pv) + (paint[q + PAINT_N * 4] * (1 - pu) + paint[q + PAINT_N * 4 + 4] * pu) * pv) / 255;
              t *= p <= 0 ? 0 : smooth(0.12, 0.88, p + e * 0.7 * Math.min(1, p * 4) * Math.min(1, (1 - p) * 4));
            }
          }
        }
        w[k] = left * t;
        left *= 1 - t;
        if (left < 0.004) { for (let j = k - 1; j >= 0; j--) w[j] = 0; break; }
      }
      const o = (tz * res + tx) * 4;
      for (let k = 0; k < 4; k++) out[o + k] = k < count ? w[k] * 255 + 0.5 : 0;
      const q = slice + o;
      out[q] = count > 4 ? w[4] * 255 + 0.5 : 0;
      out[q + 1] = count > 5 ? w[5] * 255 + 0.5 : 0;
      out[q + 2] = flow * 255 + 0.5;
      out[q + 3] = Math.min(255, Math.max(0, 128 - road * 20));
    }
  }
}
