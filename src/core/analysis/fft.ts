// Radix-2 complex FFT with cached tables, and the window functions the estimators need.

export class FFT {
  private readonly cos: Float64Array;
  private readonly sin: Float64Array;
  private readonly rev: Uint32Array;
  constructor(readonly n: number) {
    if (n < 2 || (n & (n - 1)) !== 0) throw new Error(`FFT size ${n} is not a power of two`);
    this.cos = new Float64Array(n / 2);
    this.sin = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) {
      this.cos[i] = Math.cos((2 * Math.PI * i) / n);
      this.sin[i] = Math.sin((2 * Math.PI * i) / n);
    }
    const bits = Math.log2(n);
    this.rev = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) r |= ((i >>> b) & 1) << (bits - 1 - b);
      this.rev[i] = r >>> 0;
    }
  }

  /** In place, unnormalised, e^(-i w t). */
  forward(re: Float64Array, im: Float64Array): void { this.run(re, im, -1); }
  /** In place, normalised by 1/n. */
  inverse(re: Float64Array, im: Float64Array): void {
    this.run(re, im, 1);
    const k = 1 / this.n;
    for (let i = 0; i < this.n; i++) { re[i] *= k; im[i] *= k; }
  }

  private run(re: Float64Array, im: Float64Array, dir: 1 | -1): void {
    const { n, rev, cos, sin } = this;
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        const a = re[i]; re[i] = re[j]; re[j] = a;
        const b = im[i]; im[i] = im[j]; im[j] = b;
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1;
      const stride = n / size;
      for (let k = 0, tw = 0; k < half; k++, tw += stride) {
        const wr = cos[tw];
        const wi = dir * sin[tw];
        for (let a = k; a < n; a += size) {
          const b = a + half;
          const xr = re[b] * wr - im[b] * wi;
          const xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr; im[b] = im[a] - xi;
          re[a] += xr; im[a] += xi;
        }
      }
    }
  }
}

const plans = new Map<number, FFT>();
export function plan(n: number): FFT {
  let p = plans.get(n);
  if (!p) plans.set(n, (p = new FFT(n)));
  return p;
}

const windows = new Map<number, { w: Float64Array; power: number }>();
/** Periodic Hann window and the sum of its squares. */
export function hann(n: number): { w: Float64Array; power: number } {
  let h = windows.get(n);
  if (!h) {
    const w = new Float64Array(n);
    let power = 0;
    for (let i = 0; i < n; i++) { w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n); power += w[i] * w[i]; }
    windows.set(n, (h = { w, power }));
  }
  return h;
}

export const nextPow2 = (x: number): number => 2 ** Math.ceil(Math.log2(Math.max(2, x)));
/** The power of two closest to x on a logarithmic scale. */
export const nearPow2 = (x: number): number => 2 ** Math.round(Math.log2(Math.max(2, x)));
