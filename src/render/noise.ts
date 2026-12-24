import * as THREE from 'three';

/** Small deterministic generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function valueNoise(size: number, cells: number, random: () => number, out: Float32Array, amp: number): void {
  const g = Float32Array.from({ length: cells * cells }, random);
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * cells, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * tx * (tx * (tx * 6 - 15) + 10);
      const x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
      const a = g[y0 * cells + x0]!, b = g[y0 * cells + x1]!, c = g[y1 * cells + x0]!, d = g[y1 * cells + x1]!;
      out[y * size + x]! += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
    }
  }
}

/** Values are replaced by their rank, so a threshold t always selects the share 1 - t of the area. */
function equalize(v: Float32Array): Uint8Array {
  const order = Uint32Array.from(v, (_, i) => i).sort((a, b) => v[a]! - v[b]!);
  const o = new Uint8Array(v.length);
  for (let i = 0; i < order.length; i++) o[order[i]!] = Math.min(255, Math.floor((i / order.length) * 256));
  return o;
}

/**
 * Tiling 256x256 noise used by all world materials: r and g are independent fractal noises, b is smooth single octave noise,
 * a is white noise. All channels are uniformly distributed.
 */
export function noiseTexture(): THREE.DataTexture {
  const n = 256, random = rng(7919);
  const layers = [[4, 8, 16, 32, 64], [5, 10, 20, 40, 80], [12]].map((octaves) => {
    const f = new Float32Array(n * n);
    octaves.forEach((c, i) => valueNoise(n, c, random, f, 0.55 ** i));
    return equalize(f);
  });
  const d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { d[i * 4] = layers[0]![i]!; d[i * 4 + 1] = layers[1]![i]!; d[i * 4 + 2] = layers[2]![i]!; d[i * 4 + 3] = Math.floor(random() * 256); }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
