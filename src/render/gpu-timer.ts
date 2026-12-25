// GPU time per pass through EXT_disjoint_timer_query_webgl2. Results arrive some frames later; medians over a window are reported.
const WINDOW = 45;

interface Ext { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }

export class GpuTimer {
  enabled = true;
  private ext: Ext | null = null;
  private free: WebGLQuery[] = [];
  private pending: { name: string; frame: number; q: WebGLQuery }[] = [];
  private samples = new Map<string, number[]>();
  private frameSums = new Map<number, { sum: number; open: number; closed: boolean }>();
  private totals: number[] = [];
  private current = false;
  private frame = 0;
  private median = 0;

  constructor(private gl: WebGL2RenderingContext) { this.restore(); }
  get available(): boolean { return !!this.ext; }
  /** Starts again on a new context. */
  restore(): void {
    this.pending = []; this.free = []; this.frameSums.clear(); this.current = false;
    this.reset();
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2') as Ext | null;
  }

  /** Ends the running pass and starts the next one. */
  begin(name: string): void {
    if (!this.ext || !this.enabled) return;
    this.end();
    const q = this.free.pop() ?? this.gl.createQuery();
    if (!q) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.pending.push({ name, frame: this.frame, q });
    const f = this.frameSums.get(this.frame) ?? { sum: 0, open: 0, closed: false };
    f.open++;
    this.frameSums.set(this.frame, f);
    this.current = true;
  }
  end(): void {
    if (this.ext && this.current) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.current = false; }
  }
  endFrame(): void {
    if (!this.ext) return;
    this.end();
    const f = this.frameSums.get(this.frame);
    if (f) f.closed = true;
    this.frame++;
    const gl = this.gl, disjoint = gl.getParameter(this.ext.GPU_DISJOINT_EXT) as boolean;
    let n = 0;
    for (const p of this.pending) {
      if (!gl.getQueryParameter(p.q, gl.QUERY_RESULT_AVAILABLE)) break;
      n++;
      const ms = (gl.getQueryParameter(p.q, gl.QUERY_RESULT) as number) / 1e6;
      this.free.push(p.q);
      const sum = this.frameSums.get(p.frame);
      if (sum) {
        sum.open--; sum.sum += ms;
        if (sum.closed && sum.open === 0) { if (!disjoint) push(this.totals, sum.sum); this.frameSums.delete(p.frame); }
      }
      if (disjoint) continue;
      let s = this.samples.get(p.name);
      if (!s) this.samples.set(p.name, (s = []));
      push(s, ms);
    }
    if (n) this.pending.splice(0, n);
    if (this.frame % 12 === 0 || !this.median) this.median = median(this.totals);
  }

  /** Median time of a whole frame in ms, 0 while unknown. */
  get total(): number { return this.median; }
  /** Medians of the passes in ms. */
  get passes(): Record<string, number> {
    const o: Record<string, number> = {};
    for (const [k, v] of this.samples) o[k] = Math.round(median(v) * 1000) / 1000;
    return o;
  }
  reset(): void { this.samples.clear(); this.totals.length = 0; this.median = 0; }
  dispose(): void { this.end(); for (const p of this.pending) this.gl.deleteQuery(p.q); for (const q of this.free) this.gl.deleteQuery(q); this.pending = []; this.free = []; }
}

function push(a: number[], v: number): void { a.push(v); if (a.length > WINDOW) a.shift(); }
function median(a: number[]): number { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]!; }
