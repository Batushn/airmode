// Joins the playable square to the wide map. At the border both differ by some metres; this difference is carried outwards, blurred along the
// border more and more and faded out, so the land goes on naturally: no step, no mirror image, no ribs.
import * as THREE from 'three';

const ROWS = 14;

export class Edge {
  /** Samples of the border clockwise from the corner (-x, -z), one row per distance. */
  readonly texture: THREE.DataTexture;
  private readonly data: Float32Array;
  private readonly m: number;

  constructor(private readonly n: number, private readonly size: number, readonly blend: number) {
    this.m = n - 1;
    this.data = new Float32Array(4 * this.m * ROWS);
    this.texture = new THREE.DataTexture(this.data, 4 * this.m, ROWS, THREE.RedFormat, THREE.FloatType);
  }

  build(heights: Float32Array, wide: (x: number, z: number) => number): void {
    const { m, n, data } = this, len = 4 * m, cell = this.size / m, half = this.size / 2;
    for (let s = 0; s < len; s++) {
      const side = Math.floor(s / m), k = s % m, x = side === 0 ? k : side === 1 ? m : side === 2 ? m - k : 0, z = side === 0 ? 0 : side === 1 ? k : side === 2 ? m : m - k;
      data[s] = heights[z * n + x] - wide(x * cell - half, z * cell - half);
    }
    const sum = new Float64Array(len * 3 + 1);
    const blur = (from: Float32Array, to: Float32Array, r: number) => {
      for (let i = 0; i < len * 3; i++) sum[i + 1] = sum[i] + from[i % len];
      for (let i = 0; i < len; i++) to[i] = (sum[i + len + r + 1] - sum[i + len - r]) / (2 * r + 1);
    };
    const first = data.slice(0, len), tmp = new Float32Array(len);
    for (let k = 1; k < ROWS; k++) {
      const row = data.subarray(k * len, (k + 1) * len), r = Math.min(len >> 2, Math.round(((this.blend * (k / (ROWS - 1)) ** 2) / cell) * 0.55));
      blur(first, tmp, r); blur(tmp, row, r);
    }
    this.texture.needsUpdate = true;
  }

  /** What to add to the wide map at a point outside the square. Same maths as EDGE_GLSL. */
  offset(x: number, z: number): number {
    const { m, data } = this, len = 4 * m, lx = (x / this.size + 0.5) * m, lz = (z / this.size + 0.5) * m;
    const cx = Math.min(m, Math.max(0, lx)), cz = Math.min(m, Math.max(0, lz)), od = Math.hypot(lx - cx, lz - cz) * (this.size / m);
    if (od >= this.blend) return 0;
    const s = lz < 0 ? cx : lx > m ? m + cz : lz > m ? 3 * m - cx : 4 * m - cz, k = Math.sqrt(od / this.blend) * (ROWS - 1);
    const s0 = Math.floor(s), k0 = Math.min(ROWS - 2, Math.floor(k)), fs = s - s0, fk = k - k0, a = s0 % len, b = (s0 + 1) % len;
    const p = data[k0 * len + a] * (1 - fs) + data[k0 * len + b] * fs, q = data[(k0 + 1) * len + a] * (1 - fs) + data[(k0 + 1) * len + b] * fs, t = od / this.blend;
    return (p + (q - p) * fk) * (1 - t * t * (3 - 2 * t));
  }
  dispose(): void { this.texture.dispose(); }
}

/** float terEdgeOffset(lattice position): what the border adds to the wide map outside the square. Needs terGeo and terWide. */
export const EDGE_GLSL = /* glsl */ `
uniform highp sampler2D terEdge;
float terEdgeOffset(vec2 lat) {
  float m = terGeo.z - 1.0;
  vec2 c = clamp(lat, 0.0, m);
  float t = length(lat - c) * terGeo.x / terWide.z;
  if (t >= 1.0) return 0.0;
  float s = lat.y < 0.0 ? c.x : lat.x > m ? m + c.y : lat.y > m ? 3.0 * m - c.x : 4.0 * m - c.y;
  float k = sqrt(t) * ${(ROWS - 1).toFixed(1)}, s0 = floor(s), k0 = min(floor(k), ${(ROWS - 2).toFixed(1)});
  int len = int(4.0 * m + 0.5), a = int(s0) % len, b = (int(s0) + 1) % len, r = int(k0);
  float p = mix(texelFetch(terEdge, ivec2(a, r), 0).r, texelFetch(terEdge, ivec2(b, r), 0).r, s - s0);
  float q = mix(texelFetch(terEdge, ivec2(a, r + 1), 0).r, texelFetch(terEdge, ivec2(b, r + 1), 0).r, s - s0);
  return mix(p, q, k - k0) * (1.0 - t * t * (3.0 - 2.0 * t));
}
`;
