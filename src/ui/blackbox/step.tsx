// Step response of the three axes side by side: what the quad does after the stick asked for a new rate.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { FLICK_MS, flickShape, type StepNumbers, type StepResponse } from '../../core/analysis/step';
import { L, t } from '../../core/i18n';
import type { L10n } from '../../core/types';
import { SegmentedControl } from '../kit';
import { job } from './jobs';
import { begin, COLOR, number, ticks } from './plot';
import { part, useJob, type Entry } from './state';
import { AXIS_NAME } from './traces';
import { percent } from './words';

type Moves = 'all' | 'small' | 'large';
const RATES: Record<Moves, [number, number]> = { all: [20, Infinity], small: [20, 250], large: [250, Infinity] };
/** The stick of a thumb needs 40 ms for a move; the ideal step is what tuning tools draw and what no stick can do. */
type Move = 'flick' | 'step';
const SHOW_MS = 300;

export function Step({ a, b, rangeB }: { a: Entry; b: Entry | null; rangeB: [number, number] }) {
  const [moves, setMoves] = useState<Moves>('all');
  const [kind, setKind] = useState<Move>('flick');
  const [lo, hi] = RATES[moves];
  const key = (e: Entry, r: [number, number]): string => `${e.log.id}/${r[0].toFixed(2)}/${r[1].toFixed(2)}/${moves}`;
  const pa = part.value;
  const A = useJob(key(a, pa), () => job('steps', { id: a.log.id, t0: pa[0], t1: pa[1], lo, hi }));
  const B = useJob(b ? key(b, rangeB) : null, () => job('steps', { id: b!.log.id, t0: rangeB[0], t1: rangeB[1], lo, hi }));
  const [at, setAt] = useState<number | null>(null);
  // One scale for all axes, and a wild tune still shows how far it swings.
  const peaks = [...(A.data ?? []), ...((b && B.data) || [])].map((s) => { const c = pick(s, kind); return c ? c.curve.subarray(0, Math.ceil(SHOW_MS / c.dt)).reduce((m, v) => Math.max(m, v), 0) : 0; });
  const top = Math.max(1.5, Math.min(3, Math.ceil(Math.max(0, ...peaks) * 2 + 0.1) / 2));
  return (
    <div class={`bb-steps ${A.stale || (b && B.stale) ? 'stale' : ''}`}>
      <div class="bb-tools" data-hit>
        <SegmentedControl hideLabel size="s" label={t(L('Stick moves', 'Stick hareketleri'))} value={moves} onChange={setMoves} options={[
          { value: 'all', label: t(L('All moves', 'Tüm hareketler')) }, { value: 'small', label: t(L('Small, under 250 deg/s', 'Küçük, 250 derece/sn altı')) }, { value: 'large', label: t(L('Large, over 250 deg/s', 'Büyük, 250 derece/sn üstü')) },
        ]} />
        <SegmentedControl hideLabel size="s" label={t(L('Test move', 'Deneme hareketi'))} value={kind} onChange={setKind} options={[
          { value: 'flick', label: t(L('Quick flick', 'Hızlı stick')) }, { value: 'step', label: t(L('Ideal step', 'İdeal adım')) },
        ]} />
        <span class="bb-grow" />
        <ul class="k-legend bb-legend">
          <li><i style={{ background: COLOR.target }} />{t(L('Stick asks', 'Stickin istediği'))}</li>
          <li><i style={{ background: COLOR.a }} />{b ? a.log.name : t(L('Quad answers', 'Drone’un cevabı'))}</li>
          {b && <li><i style={{ background: COLOR.b }} />{b.log.name}</li>}
        </ul>
      </div>
      <div class="bb-triple">
        {AXIS_NAME.map((n, i) => <AxisStep key={i} name={n} a={A.data?.[i] ?? null} b={(b && B.data?.[i]) || null} ready={A.data !== null} kind={kind} compare={!!b} at={at} onAt={setAt} scale={top} />)}
      </div>
    </div>
  );
}

/** Always about the flick: this is what the pilot feels, whichever curve is on screen. */
function verdict(s: StepResponse): L10n {
  const f = s.flick;
  if (s.confidence < 0.5 || s.segments < 4) return L('Too few clear stick moves for a sure answer', 'Kesin bir sonuç için net stick hareketi az');
  if (f.overshoot > 14 && f.latencyMs < 5) return L('Feedforward pushes it past the target', 'Feedforward hedefin ötesine itiyor');
  if (f.overshoot > 12) return L('Swings past the target and comes back', 'Hedefi geçip geri sallanıyor');
  if (f.steady < 0.93) return L('Stops short of the target', 'Hedefin altında kalıyor');
  if (f.latencyMs > 30) return L('Follows softly and late', 'Yumuşak ve geç takip ediyor');
  return L('Quick and without a bounce', 'Hızlı ve sekmesiz');
}

interface Shown { curve: Float32Array; sigma: Float32Array; dt: number; n: StepNumbers; s: StepResponse }
const pick = (s: StepResponse | null, kind: Move): Shown | null => s && (kind === 'flick' ? { curve: s.flick.curve, sigma: s.flick.sigma, dt: s.dt, n: s.flick, s } : { curve: s.curve, sigma: s.sigma, dt: s.dt, n: s, s });
/** Stick of the test move, one value per millisecond. */
const FLICK = (() => { let sum = 0; return Array.from(flickShape(1000), (v) => (sum += v)); })();

function AxisStep({ name, a: ra, b: rb, ready, kind, compare, at, onAt, scale }: { name: L10n; a: StepResponse | null; b: StepResponse | null; ready: boolean; kind: Move; compare: boolean; at: number | null; onAt: (v: number | null) => void; /** value at the upper edge */ scale: number }) {
  const a = useMemo(() => pick(ra, kind), [ra, kind]);
  const b = useMemo(() => pick(rb, kind), [rb, kind]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const geo = useRef([0, 1]);
  const [size, setSize] = useState(0);
  useLayoutEffect(() => { const ro = new ResizeObserver(() => setSize((s) => s + 1)); ro.observe(canvas.current!); void document.fonts?.ready.then(() => setSize((s) => s + 1)); return () => ro.disconnect(); }, []);
  useEffect(() => {
    const s = begin(canvas.current!);
    if (!s) return;
    const { g, w, h, dpr, fs, rem, crisp } = s;
    const l = Math.round(2.4 * rem);
    const r = w - Math.round(0.5 * rem);
    const top = fs * 0.6;
    const bottom = h - fs * 1.9;
    geo.current = [l, r];
    const X = (ms: number): number => l + (ms / SHOW_MS) * (r - l);
    const Y = (v: number): number => bottom - ((v + 0.1) / (scale + 0.1)) * (bottom - top);
    g.lineWidth = 1 / dpr;
    g.textBaseline = 'middle';
    g.textAlign = 'right';
    for (let v = 0; v <= scale; v += 0.5) {
      const p = crisp(Y(v));
      g.strokeStyle = v === 0 ? COLOR.axis : COLOR.grid;
      g.beginPath(); g.moveTo(l, p); g.lineTo(r, p); g.stroke();
      g.fillStyle = COLOR.text;
      g.fillText(number(v, 1), l - 6, Math.max(fs * 0.6, p));
    }
    g.textBaseline = 'alphabetic';
    g.textAlign = 'center';
    const xt = ticks(0, SHOW_MS, (r - l) / (4.5 * rem));
    xt.forEach((v, i) => { const p = crisp(X(v)); g.beginPath(); g.strokeStyle = COLOR.grid; g.moveTo(p, top); g.lineTo(p, bottom); g.stroke(); const tx = number(v, 0) + (i === xt.length - 1 ? ' ms' : ''); const half = g.measureText(tx).width / 2; g.fillText(tx, Math.min(w - half, X(v)), h - fs * 0.5); });
    // within 5% counts as settled
    g.fillStyle = 'rgb(255 255 255 / .07)';
    g.fillRect(l, Y(1.05), r - l, Y(0.95) - Y(1.05));
    g.strokeStyle = COLOR.target;
    g.lineWidth = 1.5;
    g.lineJoin = 'miter';
    g.beginPath(); g.moveTo(l, Y(0));
    if (kind === 'step') { g.lineTo(l + 0.75, Y(0)); g.lineTo(l + 0.75, Y(1)); } else FLICK.forEach((v, ms) => g.lineTo(X(ms), Y(v)));
    g.lineTo(r, Y(1)); g.stroke();
    g.save();
    g.beginPath(); g.rect(l, top, r - l, bottom - top); g.clip();
    g.lineJoin = 'round';
    for (const [c, color] of [[b, COLOR.b], [a, COLOR.a]] as const) {
      if (!c) continue;
      const n = Math.min(c.curve.length, Math.ceil(SHOW_MS / c.dt) + 1);
      g.fillStyle = color;
      g.globalAlpha = 0.16;
      g.beginPath();
      for (let i = 0; i < n; i++) g.lineTo(X(i * c.dt), Y(c.curve[i] + 2 * c.sigma[i]));
      for (let i = n - 1; i >= 0; i--) g.lineTo(X(i * c.dt), Y(c.curve[i] - 2 * c.sigma[i]));
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = color;
      g.lineWidth = 2;
      g.beginPath();
      for (let i = 0; i < n; i++) g.lineTo(X(i * c.dt), Y(c.curve[i]));
      g.stroke();
    }
    g.restore();
    if (at !== null) {
      const p = crisp(X(at));
      g.strokeStyle = 'rgb(255 255 255 / .6)'; g.lineWidth = 1 / dpr;
      g.beginPath(); g.moveTo(p, top); g.lineTo(p, bottom); g.stroke();
      for (const [c, color] of [[b, COLOR.b], [a, COLOR.a]] as const) {
        const v = c?.curve[Math.round(at / c.dt)];
        if (v === undefined) continue;
        g.beginPath(); g.arc(X(at), Y(v), 4, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = 2; g.strokeStyle = COLOR.surface; g.stroke();
      }
    }
  }, [a, b, kind, at, size, scale]);
  const val = (c: Shown | null): string => { const v = c && at !== null ? c.curve[Math.round(at / c.dt)] : undefined; return v === undefined ? '–' : percent(v * 100); };
  const flick = kind === 'flick';
  const rows: [L10n, (s: Shown) => string][] = [
    [flick ? L('Behind the stick', 'Stickin gerisinde') : L('Delay to half the step', 'Adımın yarısına gecikme'), ({ n }) => `${number(n.latencyMs, 1)} ms`],
    [L('Rise time', 'Yükselme süresi'), ({ n }) => `${number(n.riseMs, 1)} ms`],
    [L('Overshoot', 'Aşım'), ({ n }) => percent(n.overshoot)],
    [L('Settled after', 'Oturma süresi'), ({ n }) => (n.settleMs >= 470 ? '> 470 ms' : `${number(n.settleMs, 0)} ms`)],
    [L('Certainty', 'Kesinlik'), ({ s }) => percent(s.confidence * 100)],
  ];
  return (
    <section class="k-card bb-axis" data-hit>
      <header><h2 class="t-head">{t(name)}</h2><p class="t-small t-muted">{ra ? t(verdict(ra)) : ready ? t(L('No stick moves on this axis', 'Bu eksende stick hareketi yok')) : t(L('Calculating', 'Hesaplanıyor'))}</p></header>
      <div class="bb-canvas">
        <canvas ref={canvas} role="img" aria-label={t(L('Step response {x}', '{x} adım cevabı'), { x: t(name) })}
          onPointerMove={(e) => { const q = e.currentTarget.getBoundingClientRect(); const [l, r] = geo.current; const ms = ((e.clientX - q.left - l) / (r - l)) * SHOW_MS; onAt(ms >= 0 && ms <= SHOW_MS ? ms : null); }} onPointerLeave={() => onAt(null)} />
        {at !== null && (a || b) && <div class="bb-tip bb-tip-low"><span><b>{number(at, 0)} ms</b></span>{a && <span><i style={{ background: COLOR.a }} /><b>{val(a)}</b></span>}{b && <span><i style={{ background: COLOR.b }} /><b>{val(b)}</b></span>}</div>}
      </div>
      {(a || b) && <table class="bb-table">
        {compare && <thead><tr><th /><th scope="col"><i style={{ background: COLOR.a }} />A</th><th scope="col"><i style={{ background: COLOR.b }} />B</th></tr></thead>}
        <tbody>{rows.map(([k, f]) => <tr key={k.en}><th scope="row">{t(k)}</th><td>{a ? f(a) : '–'}</td>{compare && <td>{b ? f(b) : '–'}</td>}</tr>)}</tbody>
      </table>}
    </section>
  );
}
