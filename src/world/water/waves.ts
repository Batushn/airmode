// Tileable pictures the water is made of: a patch of wind waves (slopes plus their variance) and foam.
import * as THREE from 'three';
import { rng } from '../../render/noise';

const N = 256;
let ripples: THREE.DataTexture | null = null;
let lace: THREE.DataTexture | null = null;

/**
 * A sum of tileable waves that mostly run along +x with the spectrum of a wind sea. rg: slope with rms 1, b: slope squared, a: height.
 * The mip chain averages slope and square separately, so the shader knows how much roughness minification has hidden.
 */
export function rippleTexture(): THREE.DataTexture {
  if (ripples) return ripples;
  const r = rng(77), sx = new Float32Array(N * N), sz = new Float32Array(N * N), h = new Float32Array(N * N);
  const waves: [number, number, number, number][] = [];
  while (waves.length < 90) {
    const kx = Math.round((r() * 2 - 1) * 26), kz = Math.round((r() * 2 - 1) * 26), k = Math.hypot(kx, kz);
    if (k < 2 || k > 27) continue;
    const along = Math.abs(kx) / k;
    // steep long waves, a tail of small ones, few across the wind
    if (r() > (0.08 + 0.92 * along ** 2.4) * Math.min(1, (6.5 / k) ** 1.1)) continue;
    waves.push([kx, kz, r() * Math.PI * 2, (0.75 + 0.5 * r()) / k ** 1.25]);
  }
  const cos = new Float32Array(N), sin = new Float32Array(N);
  for (let i = 0; i < N; i++) { cos[i] = Math.cos((i / N) * Math.PI * 2); sin[i] = Math.sin((i / N) * Math.PI * 2); }
  for (const [kx, kz, ph, a] of waves) {
    const c0 = Math.cos(ph), s0 = Math.sin(ph);
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const p = (((kx * x + kz * z) % N) + N) % N, c = cos[p] * c0 - sin[p] * s0, s = sin[p] * c0 + cos[p] * s0, i = z * N + x;
      h[i] += a * c; sx[i] -= a * kx * s; sz[i] -= a * kz * s;
    }
  }
  let ms = 0, mh = 0;
  for (let i = 0; i < N * N; i++) { ms += sx[i] ** 2 + sz[i] ** 2; mh += h[i] ** 2; }
  const ks = 1 / Math.sqrt(ms / (N * N)), kh = 1 / Math.sqrt(mh / (N * N)), out = new Uint16Array(N * N * 4), half = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < N * N; i++) {
    const a = sx[i] * ks, b = sz[i] * ks;
    out[i * 4] = half(a); out[i * 4 + 1] = half(b); out[i * 4 + 2] = half(a * a + b * b); out[i * 4 + 3] = half(h[i] * kh);
  }
  ripples = new THREE.DataTexture(out, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  return finish(ripples);
}

/** Foam: bubbles and torn strings between cells of several sizes. r: lace, g: fine bubbles. */
export function foamTexture(): THREE.DataTexture {
  if (lace) return lace;
  const out = new Uint8Array(N * N * 4), r = rng(5);
  const layer = (cells: number) => {
    const px = new Float32Array(cells * cells * 2);
    for (let i = 0; i < px.length; i++) px[i] = r();
    return (x: number, z: number): number => {
      const u = (x / N) * cells, v = (z / N) * cells, cu = Math.floor(u), cv = Math.floor(v);
      let a = 9, b = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const k = ((cv + j + cells) % cells) * cells + ((cu + i + cells) % cells);
        const d = Math.hypot(cu + i + px[k * 2] - u, cv + j + px[k * 2 + 1] - v);
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
      return b - a;
    };
  };
  const big = layer(9), mid = layer(23), small = layer(61);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const wx = x + 5 * Math.sin((z / N) * Math.PI * 6) + 3 * Math.sin((x + z) / N * Math.PI * 10), wz = z + 5 * Math.sin((x / N) * Math.PI * 4);
    const line = (v: number, w: number) => Math.max(0, 1 - v / w);
    const s = line(big(wx, wz), 0.32) ** 1.4 * 0.75 + line(mid(wx, wz), 0.4) * 0.45 + line(small(x, z), 0.5) * 0.22;
    const i = (z * N + x) * 4;
    out[i] = 255 * Math.min(1, s); out[i + 1] = 255 * Math.min(1, line(small(x, z), 0.6) * 0.7 + line(mid(x, z), 0.35) * 0.4); out[i + 3] = 255;
  }
  lace = new THREE.DataTexture(out, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  return finish(lace);
}

function finish(t: THREE.DataTexture): THREE.DataTexture {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
