/** Range minimum and maximum over a sample array in O(log n), so that a trace of any length costs the same per pixel column. */
const FACTOR = 16;

export class MinMax {
  private readonly lo: Float32Array[] = [];
  private readonly hi: Float32Array[] = [];
  /** Result of the last query. */
  min = 0;
  max = 0;
  constructor(readonly data: Float32Array) {
    let lo = data;
    let hi = data;
    while (lo.length > FACTOR) {
      const m = Math.ceil(lo.length / FACTOR);
      const a = new Float32Array(m);
      const b = new Float32Array(m);
      for (let i = 0; i < m; i++) {
        let mn = Infinity;
        let mx = -Infinity;
        for (let k = i * FACTOR, e = Math.min(lo.length, k + FACTOR); k < e; k++) { if (lo[k] < mn) mn = lo[k]; if (hi[k] > mx) mx = hi[k]; }
        a[i] = mn; b[i] = mx;
      }
      this.lo.push(a); this.hi.push(b);
      lo = a; hi = b;
    }
  }

  /** Samples i0 .. i1-1. Returns false for an empty range. */
  query(i0: number, i1: number): boolean {
    let a = Math.max(0, i0);
    let b = Math.min(this.data.length, i1);
    if (a >= b) return false;
    let mn = Infinity;
    let mx = -Infinity;
    let lo = this.data;
    let hi = this.data;
    for (let level = 0; ; level++) {
      const up = level < this.lo.length;
      // The ragged ends are read on this level, the whole blocks in the middle one level up.
      while (a < b && (!up || a % FACTOR !== 0 || b - a < FACTOR)) { if (lo[a] < mn) mn = lo[a]; if (hi[a] > mx) mx = hi[a]; a++; }
      while (a < b && up && b % FACTOR !== 0) { b--; if (lo[b] < mn) mn = lo[b]; if (hi[b] > mx) mx = hi[b]; }
      if (a >= b || !up) break;
      a /= FACTOR; b /= FACTOR;
      lo = this.lo[level]; hi = this.hi[level];
    }
    this.min = mn;
    this.max = mx;
    return true;
  }
}
