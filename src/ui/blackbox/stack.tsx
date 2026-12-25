// Stacked traces over one shared x axis: names and live values on the left, one canvas on the right. Zoom with the wheel or two
// fingers, pan by dragging, the cursor reads every trace at once. Used by the blackbox and by the replay analysis.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useComputed, type Signal } from '@preact/signals';
import { t } from '../../core/i18n';
import type { MarkerKind } from '../../core/analysis/log';
import type { L10n } from '../../core/types';
import './blackbox.css';
import { begin, COLOR, extent, niceCeil, number, ticks, trace, valueAt, type Samples } from './plot';

export interface Trace extends Samples { id: string; label: string; color: string; /** thinner and behind the others */ dim?: boolean; /** behind the others */ back?: boolean; width?: number; /** fills between the line and zero with loss and gain colours */ sign?: boolean }
export interface Pane {
  id: string; title: string; unit: string;
  traces: Trace[];
  /** auto: follows the data. zero: from zero up. sym: same reach on both sides. signed: from zero as far as the data goes on each side. fixed: `range`. */
  scale: 'auto' | 'zero' | 'sym' | 'signed' | 'fixed';
  range?: [number, number];
  /** Smallest reach of the scale, so that rounding errors do not fill the chart */
  reach?: number;
  digits?: number;
  /** Display units per data unit, e.g. 100 for percent */
  gain?: number;
  /** Share of the height, 1 is normal */
  weight?: number;
}
export interface StackMarker { x: number; kind: MarkerKind; label?: L10n }

export interface StackProps {
  panes: Pane[];
  domain: [number, number];
  view: Signal<[number, number]>;
  cursor: Signal<number | null>;
  markers?: StackMarker[];
  /** Names of traces that are switched off, `pane.trace` */
  hidden: Signal<ReadonlySet<string>>;
  formatX: (v: number, span: number) => string;
  label: string;
  /** Smallest window */
  minSpan?: number;
  head?: ComponentChildren;
  onPick?: (x: number) => void;
}

const MARK: Record<MarkerKind, string> = { crash: COLOR.loss, gate: '#f1f3f0', lap: '#f1f3f0', trick: '#ff8b3d', prop: COLOR.loss, reset: COLOR.text, chop: COLOR.text, arm: COLOR.text };
const rank = (k: MarkerKind): number => (k === 'crash' || k === 'prop' ? 0 : k === 'lap' ? 1 : k === 'trick' ? 2 : k === 'gate' ? 3 : 4);

export function clampView([a, b]: [number, number], [d0, d1]: [number, number], min: number): [number, number] {
  const span = Math.min(d1 - d0, Math.max(min, b - a));
  const s = Math.max(d0, Math.min(d1 - span, a));
  return [s, s + span];
}

export function Stack({ panes, domain, view, cursor, markers = [], hidden, formatX, label, minSpan = 0.02, head, onPick }: StackProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const plot = useRef({ l: 0, r: 1 });
  const [size, setSize] = useState(0);
  const [focus, setFocus] = useState<string | null>(null);
  const pointers = useRef(new Map<number, number>());
  const moved = useRef(false);
  const live = useRef({ domain, minSpan });
  live.current = { domain, minSpan };

  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => setSize((s) => s + 1));
    ro.observe(canvas.current!);
    void document.fonts?.ready.then(() => setSize((s) => s + 1));
    return () => ro.disconnect();
  }, []);

  const [x0, x1] = view.value;
  const off = hidden.value;
  const cur = cursor.value;

  useEffect(() => {
    const c = canvas.current!;
    const s = begin(c);
    if (!s) return;
    const { g, w, h, dpr, fs, rem, crisp } = s;
    const rows = [...side.current!.children].filter((e) => (e as HTMLElement).dataset.pane) as HTMLElement[];
    const top0 = c.offsetTop;
    const L = Math.round(3.1 * rem);
    const R = w - Math.round(0.6 * rem);
    const axisH = fs * 1.9;
    plot.current = { l: L, r: R };
    const X = (v: number): number => L + ((v - x0) / (x1 - x0)) * (R - L);
    const lane = fs * 1.7;
    const bottom = h - axisH;

    g.lineWidth = 1 / dpr;
    const xt = ticks(x0, x1, (R - L) / (6 * rem));
    g.strokeStyle = COLOR.grid;
    g.beginPath();
    for (const v of xt) { const p = crisp(X(v)); g.moveTo(p, lane); g.lineTo(p, bottom); }
    g.stroke();
    g.fillStyle = COLOR.text;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    for (const v of xt) { const p = X(v); const tx = formatX(v, x1 - x0); const half = g.measureText(tx).width / 2; if (p - half > L - 20 && p + half < w) g.fillText(tx, p, h - fs * 0.5); }

    panes.forEach((pane, i) => {
      const row = rows[i];
      if (!row) return;
      const y0 = row.offsetTop - top0 + fs * 0.5;
      const y1 = Math.min(bottom, row.offsetTop - top0 + row.offsetHeight - fs * 0.5);
      const shown = pane.traces.filter((k) => !off.has(`${pane.id}.${k.id}`));
      let lo = Infinity;
      let hi = -Infinity;
      if (pane.scale === 'fixed' && pane.range) [lo, hi] = pane.range;
      else {
        for (const k of shown) { const e = extent(k, x0, x1); if (e) { lo = Math.min(lo, e[0]); hi = Math.max(hi, e[1]); } }
        if (!(hi >= lo)) { lo = 0; hi = 1; }
        const reach = pane.reach ?? 1e-3;
        if (pane.scale === 'sym') { hi = niceCeil(Math.max(Math.abs(lo), Math.abs(hi), reach)); lo = -hi; }
        else if (pane.scale === 'signed') {
          const small = Math.max(hi, -lo, reach) * 0.08;
          [lo, hi] = [lo < -small ? -niceCeil(-lo) : 0, hi > small ? niceCeil(Math.max(hi, reach)) : 0];
          if (hi === lo) hi = reach;
        } else if (pane.scale === 'zero') { hi = niceCeil(Math.max(hi, reach)); lo = 0; }
        else { const pad = Math.max((hi - lo) * 0.12, Math.abs(hi) * 0.01, 1e-3); lo -= pad; hi += pad; }
      }
      const Y = (v: number): number => y1 - ((v - lo) / (hi - lo)) * (y1 - y0);
      const gain = pane.gain ?? 1;
      const yt = pane.scale === 'sym' ? (y1 - y0 > 7 * fs ? [-hi, -hi / 2, 0, hi / 2, hi] : [-hi, 0, hi]) : ticks(lo * gain, hi * gain, Math.max(1, (y1 - y0) / (2.6 * fs))).map((v) => v / gain);
      g.lineWidth = 1 / dpr;
      g.textAlign = 'right';
      g.textBaseline = 'middle';
      for (const v of yt) {
        const p = crisp(Y(v));
        g.strokeStyle = v === 0 && lo < 0 ? COLOR.axis : COLOR.grid;
        g.beginPath(); g.moveTo(L, p); g.lineTo(R, p); g.stroke();
        g.fillStyle = COLOR.text;
        g.fillText(number(Number((v * gain).toPrecision(6))), L - 6, p);
      }
      if (i > 0) { g.strokeStyle = 'rgb(255 255 255 / .2)'; const p = crisp(row.offsetTop - top0); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
      g.save();
      g.beginPath(); g.rect(L, y0 - 1, R - L, y1 - y0 + 2); g.clip();
      g.lineJoin = 'round';
      const depth = (k: Trace): number => (k.dim ? 0 : k.back ? 1 : 2);
      const ordered = [...shown].sort((a, b) => depth(a) - depth(b));
      const emphasis = focus?.startsWith(`${pane.id}.`) ? focus : null;
      if (emphasis) ordered.sort((a, b) => Number(`${pane.id}.${a.id}` === emphasis) - Number(`${pane.id}.${b.id}` === emphasis));
      const perPx = shown[0] ? ((x1 - x0) * shown[0].rate) / (R - L) : 0;
      for (const k of ordered) {
        g.globalAlpha = emphasis && emphasis !== `${pane.id}.${k.id}` ? 0.18 : 1;
        if (k.sign) signFill(g, k, x0, x1, L, R, Y);
        g.strokeStyle = k.color;
        g.lineWidth = k.width ?? (perPx > 6 || k.dim ? 1 : 1.75);
        trace(g, k, x0, x1, L, R, dpr, Y);
      }
      g.restore();
      if (cur !== null && cur >= x0 && cur <= x1) {
        for (const k of shown) {
          const v = valueAt(k, cur);
          if (!Number.isFinite(v) || v < lo || v > hi || perPx > 40) continue;
          g.beginPath(); g.arc(X(cur), Y(v), 3.5, 0, 7);
          g.fillStyle = k.color; g.fill();
          g.lineWidth = 1.5; g.strokeStyle = COLOR.surface; g.stroke();
        }
      }
    });

    // Markers: the important ones get their name first, the rest keeps the line only.
    const taken: [number, number][] = [];
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    for (const m of [...markers].sort((a, b) => rank(a.kind) - rank(b.kind) || a.x - b.x)) {
      if (m.x < x0 || m.x > x1) continue;
      const p = crisp(X(m.x));
      const quiet = m.kind === 'chop' || m.kind === 'arm';
      g.strokeStyle = MARK[m.kind];
      g.globalAlpha = quiet ? 0.4 : 0.75;
      g.lineWidth = 1;
      g.setLineDash(quiet ? [2, 4] : []);
      g.beginPath(); g.moveTo(p, lane); g.lineTo(p, bottom); g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;
      g.fillStyle = MARK[m.kind];
      g.beginPath(); g.moveTo(p - 4, lane - 6); g.lineTo(p + 4, lane - 6); g.lineTo(p, lane); g.fill();
      // Small marks say what they are when the cursor is on them.
      if (!m.label || (quiet && !(cur !== null && Math.abs(X(cur) - p) < 8))) continue;
      const tx = t(m.label);
      const tw = g.measureText(tx).width;
      // At the right edge the name changes to the other side of its mark.
      const a = p + 7 + tw <= R ? p + 7 : p - 7 - tw;
      if (taken.some(([q0, q1]) => a < q1 + 8 && a + tw > q0 - 8)) continue;
      taken.push([a, a + tw]);
      g.fillStyle = '#dfe5e6';
      g.fillText(tx, a, lane - fs * 0.85);
    }
    if (cur !== null && cur >= x0 && cur <= x1) {
      const p = crisp(X(cur));
      g.strokeStyle = 'rgb(255 255 255 / .65)';
      g.lineWidth = 1 / dpr;
      g.beginPath(); g.moveTo(p, lane); g.lineTo(p, bottom); g.stroke();
      const tx = formatX(cur, Math.min(x1 - x0, 1));
      const tw = g.measureText(tx).width + 10;
      const a = Math.max(L, Math.min(R - tw, p - tw / 2));
      g.fillStyle = '#f1f3f0';
      g.beginPath(); g.roundRect(a, bottom + 2, tw, fs * 1.5, 3); g.fill();
      g.fillStyle = '#11171a';
      g.textAlign = 'center';
      g.fillText(tx, a + tw / 2, bottom + 2 + fs * 0.8);
    }
  }, [panes, x0, x1, off, cur, markers, size, focus, label]);

  const toX = (clientX: number): number => {
    const r = canvas.current!.getBoundingClientRect();
    const { l, r: rr } = plot.current;
    const [a, b] = view.peek();
    return a + ((clientX - r.left - l) / (rr - l)) * (b - a);
  };
  const zoom = (at: number, k: number): void => {
    const [a, b] = view.peek();
    view.value = clampView([at - (at - a) * k, at + (b - at) * k], live.current.domain, live.current.minSpan);
  };
  useEffect(() => {
    const c = canvas.current!;
    const wheel = (e: WheelEvent): void => {
      e.preventDefault();
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        const [a, b] = view.peek();
        const d = ((e.deltaX || e.deltaY) / 900) * (b - a);
        view.value = clampView([a + d, b + d], live.current.domain, live.current.minSpan);
      } else zoom(toX(e.clientX), Math.exp(Math.max(-120, Math.min(120, e.deltaY)) / 340));
    };
    c.addEventListener('wheel', wheel, { passive: false });
    return () => c.removeEventListener('wheel', wheel);
  }, []);

  const down = (e: PointerEvent): void => { (e.currentTarget as Element).setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, e.clientX); moved.current = false; };
  const move = (e: PointerEvent): void => {
    const map = pointers.current;
    const inside = toX(e.clientX);
    if (!map.has(e.pointerId)) { cursor.value = inside >= view.peek()[0] && inside <= view.peek()[1] ? inside : null; return; }
    const last = map.get(e.pointerId)!;
    const [a, b] = view.peek();
    const per = (b - a) / (plot.current.r - plot.current.l);
    if (map.size === 1) {
      const d = (last - e.clientX) * per;
      if (Math.abs(last - e.clientX) > 2 || moved.current) { moved.current = true; view.value = clampView([a + d, b + d], domain, minSpan); map.set(e.pointerId, e.clientX); }
      cursor.value = inside;
    } else {
      const other = [...map].find(([id]) => id !== e.pointerId)![1];
      const before = Math.abs(last - other);
      const now = Math.abs(e.clientX - other);
      moved.current = true;
      if (before > 8 && now > 8) zoom(toX((e.clientX + other) / 2), before / now);
      map.set(e.pointerId, e.clientX);
    }
  };
  const up = (e: PointerEvent): void => { pointers.current.delete(e.pointerId); if (!moved.current) { cursor.value = toX(e.clientX); onPick?.(toX(e.clientX)); } };
  const key = (e: KeyboardEvent): void => {
    const [a, b] = view.peek();
    const mid = cursor.peek() ?? (a + b) / 2;
    const shift = (k: number): void => {
      const c = Math.max(domain[0], Math.min(domain[1], mid + k * (b - a)));
      cursor.value = c;
      if (c < a || c > b) view.value = clampView([c - (b - a) / 2, c + (b - a) / 2], domain, minSpan);
    };
    if (e.key === 'ArrowLeft') shift(e.shiftKey ? -0.1 : -0.01);
    else if (e.key === 'ArrowRight') shift(e.shiftKey ? 0.1 : 0.01);
    else if (e.key === '+' || e.key === '=') zoom(mid, 0.7);
    else if (e.key === '-') zoom(mid, 1 / 0.7);
    else if (e.key === '0') view.value = [...domain];
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  const toggle = (id: string): void => { const n = new Set(hidden.peek()); if (n.has(id)) n.delete(id); else n.add(id); hidden.value = n; };
  return (
    <div class="bb-stack">
      <div class="bb-stack-side" ref={side}>
        <div class="bb-stack-head">{head}</div>
        {panes.map((p) => (
          <div key={p.id} class="bb-pane" data-pane={p.id} style={{ flexGrow: p.weight ?? 1 }}>
            <h3>{p.title}<small>{p.unit}</small></h3>
            <ul class={p.traces.length > 2 && p.traces.every((k) => k.label.length < 4) ? 'two' : ''}>
              {p.traces.map((k) => {
                const id = `${p.id}.${k.id}`;
                return (
                  <li key={k.id}>
                    <button type="button" aria-pressed={!off.has(id)} class={off.has(id) ? 'off' : ''} onClick={() => toggle(id)} onPointerEnter={() => setFocus(id)} onPointerLeave={() => setFocus(null)}>
                      <i style={{ background: k.color }} /><span>{k.label}</span><Value trace={k} cursor={cursor} digits={p.digits} gain={p.gain ?? 1} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        <div class="bb-stack-foot" />
      </div>
      <canvas ref={canvas} tabIndex={0} role="img" aria-label={label} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onPointerLeave={() => { if (!pointers.current.size) cursor.value = null; }} onDblClick={() => { view.value = [...domain]; }} onKeyDown={key} />
    </div>
  );
}

function Value({ trace: k, cursor, digits, gain }: { trace: Trace; cursor: Signal<number | null>; digits?: number; gain: number }) {
  const ref = useRef(k);
  ref.current = k;
  const s = useComputed(() => (cursor.value === null ? '' : number(valueAt(ref.current, cursor.value) * gain, digits)));
  return <em>{s}</em>;
}

/** Area between a line and zero: red above (time lost), green below (time won). */
function signFill(g: CanvasRenderingContext2D, k: Trace, x0: number, x1: number, L: number, R: number, Y: (v: number) => number): void {
  const zero = Y(0);
  const step = (x1 - x0) / (R - L);
  for (const [color, keep] of [[COLOR.loss, (v: number) => Math.max(0, v)], [COLOR.gain, (v: number) => Math.min(0, v)]] as const) {
    g.beginPath();
    g.moveTo(L, zero);
    for (let p = L; p <= R; p += 2) { const v = valueAt(k, x0 + (p - L) * step); g.lineTo(p, Y(keep(Number.isFinite(v) ? v : 0))); }
    g.lineTo(R, zero);
    g.fillStyle = color;
    const a = g.globalAlpha;
    g.globalAlpha = a * 0.3;
    g.fill();
    g.globalAlpha = a;
  }
}

/** The whole recording as one line with a window that can be dragged and stretched. */
export function Overview({ trace: k, domain, view, markers = [], minSpan, label }: { trace: Samples | null; domain: [number, number]; view: Signal<[number, number]>; markers?: StackMarker[]; minSpan: number; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState(0);
  const drag = useRef<{ mode: 'move' | 'a' | 'b'; x: number; v: [number, number] } | null>(null);
  useLayoutEffect(() => { const ro = new ResizeObserver(() => setSize((s) => s + 1)); ro.observe(canvas.current!); return () => ro.disconnect(); }, []);
  const [a, b] = view.value;
  const [d0, d1] = domain;
  useEffect(() => {
    const s = begin(canvas.current!);
    if (!s) return;
    const { g, w, h, dpr } = s;
    const X = (v: number): number => ((v - d0) / (d1 - d0)) * w;
    if (k) {
      const e = extent(k, d0, d1) ?? [0, 1];
      const hi = Math.max(e[1], 1e-6);
      g.strokeStyle = COLOR.raw;
      g.lineWidth = 1;
      trace(g, k, d0, d1, 0, w, dpr, (v) => h - 3 - (Math.max(0, v) / hi) * (h - 8));
    }
    for (const m of markers) {
      if (m.kind === 'chop' || m.kind === 'arm') continue;
      g.fillStyle = MARK[m.kind];
      // A race has dozens of gates: small ticks, so that crashes and tricks stand out and the throttle stays readable.
      if (m.kind === 'gate' || m.kind === 'lap') g.fillRect(X(m.x) - 0.5, 0, m.kind === 'lap' ? 1.5 : 1, m.kind === 'lap' ? h : h * 0.28); else g.fillRect(X(m.x) - 0.75, 0, 1.5, h);
    }
    g.fillStyle = 'rgb(17 23 26 / .62)';
    g.fillRect(0, 0, X(a), h);
    g.fillRect(X(b), 0, w - X(b), h);
    g.strokeStyle = '#f1f3f0';
    g.lineWidth = 1.5;
    g.strokeRect(X(a) + 0.75, 0.75, Math.max(4, X(b) - X(a) - 1.5), h - 1.5);
    g.fillStyle = '#f1f3f0';
    for (const p of [X(a), X(b)]) { g.beginPath(); g.roundRect(Math.max(0, Math.min(w - 5, p - 2.5)), h / 2 - 8, 5, 16, 2); g.fill(); }
  }, [k, d0, d1, a, b, markers, size]);
  const at = (e: PointerEvent): number => { const r = canvas.current!.getBoundingClientRect(); return d0 + ((e.clientX - r.left) / r.width) * (d1 - d0); };
  return (
    <canvas ref={canvas} class="bb-overview" role="slider" tabIndex={0} aria-label={label} aria-valuemin={d0} aria-valuemax={d1} aria-valuenow={a} aria-valuetext={`${number(a, 1)} – ${number(b, 1)} s`}
      onPointerDown={(e) => {
        const x = at(e);
        const grip = ((d1 - d0) / canvas.current!.clientWidth) * 9;
        const mode = Math.abs(x - a) < grip ? 'a' : Math.abs(x - b) < grip ? 'b' : 'move';
        let v: [number, number] = [a, b];
        if (mode === 'move' && (x < a || x > b)) { v = clampView([x - (b - a) / 2, x + (b - a) / 2], domain, minSpan); view.value = v; }
        drag.current = { mode, x, v };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const q = drag.current;
        if (!q) return;
        const d = at(e) - q.x;
        if (q.mode === 'move') view.value = clampView([q.v[0] + d, q.v[1] + d], domain, minSpan);
        else if (q.mode === 'a') view.value = [Math.max(d0, Math.min(q.v[1] - minSpan, q.v[0] + d)), q.v[1]];
        else view.value = [q.v[0], Math.min(d1, Math.max(q.v[0] + minSpan, q.v[1] + d))];
      }}
      onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onDblClick={() => { view.value = [...domain]; }}
      onKeyDown={(e) => { const s = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (!s) return; e.preventDefault(); e.stopPropagation(); const d = s * (b - a) * 0.1; view.value = clampView([a + d, b + d], domain, minSpan); }} />
  );
}
