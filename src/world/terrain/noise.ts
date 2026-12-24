// Tiling smooth noise on the CPU for layer borders and land cover. World anchored, so the inner and the wide map agree at the border.
import { rng } from '../../render/noise';

const N = 256;
let table: Float32Array | undefined;

/** Two octave value noise, uniform distribution is not needed here, only a mean of 0.5. */
function build(): Float32Array {
  const random = rng(40127);
  const out = new Float32Array(N * N);
  for (const [cells, amp] of [[32, 0.62], [64, 0.38]] as const) {
    const g = Float32Array.from({ length: cells * cells }, random);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = (x / N) * cells, fy = (y / N) * cells, ix = Math.floor(fx), iy = Math.floor(fy);
      const u = fx - ix, v = fy - iy, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
      const x1 = (ix + 1) % cells, y1 = (iy + 1) % cells;
      out[y * N + x] += amp * ((g[iy * cells + ix] * (1 - a) + g[iy * cells + x1] * a) * (1 - b) + (g[y1 * cells + ix] * (1 - a) + g[y1 * cells + x1] * a) * b);
    }
  }
  return out;
}

/** 0..1 with features of about `size` metres. */
export function patchNoise(x: number, z: number, size: number): number {
  const t = (table ??= build());
  const k = 8 / size;
  const fx = x * k, fz = z * k;
  const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz;
  const x0 = ix & 255, x1 = (ix + 1) & 255, z0 = (iz & 255) << 8, z1 = ((iz + 1) & 255) << 8;
  const a = t[z0 | x0], b = t[z0 | x1], c = t[z1 | x0], d = t[z1 | x1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** Fractal version with three octaves. */
export const fbmNoise = (x: number, z: number, size: number): number =>
  patchNoise(x, z, size) * 0.55 + patchNoise(x * 0.8 + z * 0.6 + 311, z * 0.8 - x * 0.6 + 97, size * 0.43) * 0.29 + patchNoise(z + 53, x + 719, size * 0.17) * 0.16;
