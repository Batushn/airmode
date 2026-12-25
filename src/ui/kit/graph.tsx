// Line graph on canvas in the style of a bench instrument: thin grid, crisp lines, values under the crosshair.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { decimal, unitFirst, withUnit } from './units';

export interface GraphAxis {
  min: number; max: number;
  /** Shown at the end of the scale, e.g. "Hz". */
  unit?: string;
  label?: string;
  format?: (v: number) => string;
  /** Wanted number of divisions (default from the size) or exact positions. */
  ticks?: number | number[];
  log?: boolean;
}
export interface GraphSeries {
  name: string;
  /** Token such as '--axis-roll', or any CSS colour. */
  color: string;
  /** A function of x, or samples. Samples without `x` are spread evenly over the axis. NaN breaks the line. */
  y: ((x: number) => number) | ArrayLike<number>;
  x?: ArrayLike<number>;
  width?: number;
  dash?: number[];
  /** Fills down to zero with a light wash. */
  fill?: boolean;
  /** Leaves the series out of the legend and the readout, e.g. a reference line. */
  quiet?: boolean;
}
/** A point or, without y, a vertical line. */
export interface GraphMarker { x: number; y?: number; color?: string; label?: string }
export interface GraphBand { from: number; to: number; axis?: 'x' | 'y'; color?: string; label?: string }
export interface GraphProps {
  series: GraphSeries[]; x: GraphAxis; y: GraphAxis;
  /** Read by screen readers: what the graph shows. */
  label: string;
  /** rem; without it the graph fills its container. */
  height?: number;
  markers?: GraphMarker[]; bands?: GraphBand[];
  legend?: boolean;
  /** Crosshair and values under the pointer, default on. */
  readout?: boolean;
  class?: string;
}

function niceTicks(a: GraphAxis, want: number): number[] {
  if (Array.isArray(a.ticks)) return a.ticks;
  if (a.log) { const out: number[] = []; for (let d = 10 ** Math.floor(Math.log10(a.min)); d <= a.max; d *= 10) for (const m of [1, 2, 5]) if (d * m >= a.min && d * m <= a.max) out.push(d * m); return out; }
  const raw = (a.max - a.min) / (typeof a.ticks === 'number' ? a.ticks : want), mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag;
  const step = (f <= 1.2 ? 1 : f <= 2.4 ? 2 : f <= 3.4 ? 2.5 : f <= 7 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let v = Math.ceil(a.min / step - 1e-9) * step; v <= a.max + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v);
  return out;
}
const fmt = (v: number) => (Math.abs(v) >= 1000 ? String(Math.round(v)) : decimal(String(Number(v.toFixed(Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2)))));

export function Graph({ series, x, y, label, height, markers, bands, legend = series.filter((s) => !s.quiet).length > 1, readout = true, class: cls }: GraphProps) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<[number, number]>([0, 0]);
  const [hover, setHover] = useState<number | null>(null);
  const plot = useRef({ l: 0, r: 1, t: 0, b: 1 });
  useLayoutEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setSize([el.clientWidth, el.clientHeight]));
    ro.observe(el); setSize([el.clientWidth, el.clientHeight]);
    void document.fonts?.ready.then(() => setSize((s) => [...s]));
    return () => ro.disconnect();
  }, []);

  const nx = (v: number) => (x.log ? Math.log(v / x.min) / Math.log(x.max / x.min) : (v - x.min) / (x.max - x.min));
  const ny = (v: number) => (y.log ? Math.log(v / y.min) / Math.log(y.max / y.min) : (v - y.min) / (y.max - y.min));
  const unx = (p: number) => (x.log ? x.min * (x.max / x.min) ** p : x.min + p * (x.max - x.min));
  const at = (s: GraphSeries, vx: number): number => {
    if (typeof s.y === 'function') return s.y(vx);
    const n = s.y.length;
    if (!n) return NaN;
    if (!s.x) return s.y[Math.round(Math.min(1, Math.max(0, nx(vx))) * (n - 1))]!;
    let a = 0, b = n - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (s.x[m]! <= vx) a = m; else b = m; }
    return s.y[vx - s.x[a]! < s.x[b]! - vx ? a : b]!;
  };

  useEffect(() => {
    const [w, h] = size, c = canvas.current;
    if (!c || w < 20 || h < 20) return;
    const css = getComputedStyle(c), rem = parseFloat(getComputedStyle(document.documentElement).fontSize), dpr = window.devicePixelRatio || 1;
    const col = (s: string) => (s.startsWith('--') ? css.getPropertyValue(s).trim() : s);
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr); g.clearRect(0, 0, w, h);
    const px = 1 / dpr, crisp = (v: number) => Math.round(v * dpr) / dpr + px / 2;
    const fs = Math.max(11, .75 * rem);
    g.font = `500 ${fs}px Archivo, sans-serif`; (g as { fontStretch?: string }).fontStretch = 'semi-condensed';
    const yt = niceTicks(y, Math.max(2, Math.round(h / (3.2 * rem)))), yf = y.format ?? fmt, xf = x.format ?? fmt;
    const left = Math.ceil(Math.max(0, ...yt.map((v) => g.measureText(yf(v)).width))) + 10, top = fs * .6 + (y.unit || y.label ? fs * 1.35 : 0), bottom = fs * 1.7, right = fs * .6;
    const L = left, R = w - right, T = top, B = h - bottom;
    plot.current = { l: L, r: R, t: T, b: B };
    const X = (v: number) => L + nx(v) * (R - L), Y = (v: number) => B - ny(v) * (B - T);

    for (const b of bands ?? []) {
      g.fillStyle = col(b.color ?? '--yellow'); g.globalAlpha = .12;
      if (b.axis === 'y') g.fillRect(L, Y(b.to), R - L, Y(b.from) - Y(b.to)); else g.fillRect(X(b.from), T, X(b.to) - X(b.from), B - T);
      g.globalAlpha = 1;
      if (b.label) { g.fillStyle = col('--g5'); g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(b.label, (b.axis === 'y' ? L : X(b.from)) + 5, (b.axis === 'y' ? Y(b.to) : T) + 4); }
    }
    // grid
    g.lineWidth = px;
    g.fillStyle = col('--g5'); g.textBaseline = 'middle'; g.textAlign = 'right';
    for (const v of yt) {
      const p = crisp(Y(v));
      g.strokeStyle = v === 0 && y.min < 0 ? 'rgb(255 255 255 / .42)' : 'rgb(255 255 255 / .11)';
      g.beginPath(); g.moveTo(L, p); g.lineTo(R, p); g.stroke();
      g.fillText(yf(v), L - 7, p);
    }
    const xt = niceTicks(x, Math.max(2, Math.round((R - L) / (5 * rem))));
    g.textBaseline = 'alphabetic';
    let lastEnd = -Infinity;
    const unitW = x.unit ? g.measureText(withUnit('', x.unit)).width * (unitFirst(x.unit) ? -1 : 1) : 0;
    xt.forEach((v, i) => {
      const p = crisp(X(v));
      g.strokeStyle = v === 0 && x.min < 0 ? 'rgb(255 255 255 / .42)' : 'rgb(255 255 255 / .11)';
      g.beginPath(); g.moveTo(p, T); g.lineTo(p, B); g.stroke();
      const s = i === xt.length - 1 ? withUnit(xf(v), x.unit) : xf(v), tw = g.measureText(s).width;
      const cx = Math.min(p + (i === xt.length - 1 ? unitW / 2 : 0), w - tw / 2 - 1), a = Math.max(0, cx - tw / 2);
      if (a < lastEnd + 6) return;
      lastEnd = a + tw; g.textAlign = 'left'; g.fillText(s, a, h - fs * .35);
    });
    if (y.unit || y.label) { g.textAlign = 'left'; g.fillText([y.label, y.unit].filter(Boolean).join(', '), 0, fs * .95); }

    g.save(); g.beginPath(); g.rect(L - 1, T - 1, R - L + 2, B - T + 2); g.clip();
    g.lineJoin = 'round';
    for (const s of series) {
      const path = new Path2D();
      let pen = false, firstX = 0, lastX = 0;
      const add = (vx: number, vy: number) => { if (!Number.isFinite(vy)) { pen = false; return; } const a = X(vx), b = Y(vy); if (pen) path.lineTo(a, b); else { path.moveTo(a, b); firstX ||= a; } lastX = a; pen = true; };
      if (typeof s.y === 'function') { const n = Math.max(2, Math.round((R - L) / 1.5)); for (let i = 0; i <= n; i++) { const vx = unx(i / n); add(vx, s.y(vx)); } }
      else {
        const n = s.y.length, W = Math.max(1, Math.round((R - L) * dpr));
        const xv = (i: number) => (s.x ? s.x[i]! : unx(n > 1 ? i / (n - 1) : 0));
        if (n <= W * 3) for (let i = 0; i < n; i++) add(xv(i), s.y[i]!);
        else for (let c0 = 0; c0 < W; c0++) { // min/max per column keeps the peaks of long logs
          const a = Math.floor(c0 / W * n), b = Math.floor((c0 + 1) / W * n); let lo = Infinity, hi = -Infinity;
          for (let i = a; i < b; i++) { const v = s.y[i]!; if (v < lo) lo = v; if (v > hi) hi = v; }
          if (lo <= hi) { add(xv(a), lo); add(xv(a), hi); }
        }
      }
      const colour = col(s.color);
      if (s.fill) { const area = new Path2D(path); const zero = Y(Math.min(y.max, Math.max(y.min, 0))); area.lineTo(lastX, zero); area.lineTo(firstX, zero); g.globalAlpha = .14; g.fillStyle = colour; g.fill(area); g.globalAlpha = 1; }
      g.strokeStyle = colour; g.lineWidth = s.width ?? 2; g.setLineDash(s.dash ?? []); g.stroke(path); g.setLineDash([]);
    }
    g.restore();
    for (const m of markers ?? []) {
      const a = X(m.x), colour = col(m.color ?? '--yellow');
      if (a < L - 1 || a > R + 1) continue;
      if (m.y === undefined) { g.strokeStyle = colour; g.lineWidth = 1.5; g.beginPath(); g.moveTo(a, T); g.lineTo(a, B); g.stroke(); }
      else { g.beginPath(); g.arc(a, Y(m.y), 5, 0, 7); g.fillStyle = colour; g.fill(); g.lineWidth = 2; g.strokeStyle = col('--g1'); g.stroke(); }
      if (m.label) { g.fillStyle = col('--white'); const tw = g.measureText(m.label).width, flip = a + tw + 12 > R; g.textAlign = flip ? 'right' : 'left'; g.textBaseline = 'middle'; g.fillText(m.label, a + (flip ? -9 : 9), m.y === undefined ? T + fs * .7 : Math.max(T + fs * .6, Y(m.y) - fs)); }
    }
    if (hover !== null) {
      const a = crisp(X(hover));
      g.strokeStyle = 'rgb(255 255 255 / .6)'; g.lineWidth = px; g.beginPath(); g.moveTo(a, T); g.lineTo(a, B); g.stroke();
      for (const s of series) { if (s.quiet) continue; const v = at(s, hover); if (!Number.isFinite(v) || v < y.min || v > y.max) continue; g.beginPath(); g.arc(a, Y(v), 4, 0, 7); g.fillStyle = col(s.color); g.fill(); g.lineWidth = 2; g.strokeStyle = col('--g1'); g.stroke(); }
    }
  }, [series, x, y, markers, bands, size, hover]);

  const shown = series.filter((s) => !s.quiet);
  const yf = y.format ?? fmt, xf = x.format ?? fmt;
  return (
    <figure class={`k-graph ${cls ?? ''}`} style={height ? { height: `${height}rem` } : undefined} data-hit>
      {legend && <figcaption class="k-legend">{shown.map((s) => <span key={s.name}><i style={{ background: s.color.startsWith('--') ? `var(${s.color})` : s.color }} class={s.dash ? 'dash' : ''} />{s.name}</span>)}</figcaption>}
      <div ref={box} class="k-graph-box"
        onPointerMove={readout ? (e) => { const r = e.currentTarget.getBoundingClientRect(), p = plot.current, f = (e.clientX - r.left - p.l) / (p.r - p.l); setHover(f < -.02 || f > 1.02 ? null : unx(Math.min(1, Math.max(0, f)))); } : undefined}
        onPointerLeave={() => setHover(null)}>
        <canvas ref={canvas} role="img" aria-label={label} />
        {hover !== null && (
          <div class="k-graph-tip" style={nx(hover) > .6 ? { right: `${size[0] - plot.current.l - nx(hover) * (plot.current.r - plot.current.l) + 10}px` } : { left: `${plot.current.l + nx(hover) * (plot.current.r - plot.current.l) + 10}px` }}>
            <b>{withUnit(xf(hover), x.unit)}</b>
            {shown.map((s) => { const v = at(s, hover); return <span key={s.name}><i style={{ background: s.color.startsWith('--') ? `var(${s.color})` : s.color }} />{s.name}<em>{Number.isFinite(v) ? withUnit(yf(v), y.unit) : '–'}</em></span>; })}
          </div>
        )}
      </div>
    </figure>
  );
}
