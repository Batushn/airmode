// Gyro noise: spectrum on top, throttle versus frequency below, both on the same frequency axis.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { AXES, type Channel } from '../../core/analysis/log';
import type { AxisReport, Report } from '../../core/analysis/report';
import { toDb, type Spectrum, type ThrottleMap } from '../../core/analysis/spectrum';
import { L, t } from '../../core/i18n';
import type { L10n } from '../../core/types';
import { SegmentedControl } from '../kit';
import { job } from './jobs';
import { begin, COLOR, number, ramp, ticks } from './plot';
import { axis, part, useJob, type Entry } from './state';
import { percent } from './words';

type Source = 'raw' | 'filtered' | 'd';
export function Frequency({ a, b, ra, rb, stale }: { a: Entry; b: Entry | null; ra: Report; rb: Report | null; stale: boolean }) {
  const ax = axis.value;
  const name = AXES[ax];
  const x = ra.axes[ax];
  const [want, setWant] = useState<Source>('raw');
  const source: Source = want === 'raw' && !x.raw ? 'filtered' : want === 'd' && !x.dterm ? 'filtered' : want;
  const channel = (source === 'raw' ? `gyro_raw_${name}` : source === 'd' ? `d_${name}` : `gyro_${name}`) as Channel;
  const [t0, t1] = part.value;
  const map = useJob<ThrottleMap | null>(a.log.ch.throttle ? `${a.log.id}/${channel}/${t0.toFixed(2)}/${t1.toFixed(2)}` : null, () => job('map', { id: a.log.id, t0, t1, channel }));
  return (
    <div class={`bb-split ${stale || map.stale ? 'stale' : ''}`}>
      <section class="k-card bb-freq" data-hit>
        <div class="bb-tools">
          <SegmentedControl hideLabel size="s" label={t(L('Signal of the map', 'Haritanın sinyali'))} value={source} onChange={setWant} options={[
            { value: 'raw', label: t(L('Raw gyro', 'Ham gyro')), disabled: !x.raw }, { value: 'filtered', label: t(L('Filtered gyro', 'Filtreli gyro')) }, { value: 'd', label: t(L('D term', 'D terimi')), disabled: !x.dterm },
          ]} />
          <span class="bb-grow" />
          <ul class="k-legend">
            {x.raw && <li><i style={{ background: COLOR.text }} />{t(L('Raw gyro', 'Ham gyro'))}</li>}
            <li><i style={{ background: COLOR.a }} />{t(L('Filtered gyro', 'Filtreli gyro'))}</li>
            {rb && b && <li><i style={{ background: COLOR.b }} />{b.log.name}</li>}
          </ul>
        </div>
        <FrequencyPlot x={x} other={rb?.axes[ax] ?? null} map={map.data} hz={a.log.hz} d={source === 'd'} />
      </section>
      <NoisePanel r={ra} rb={rb} ax={ax} />
    </div>
  );
}

const HARMONIC: L10n[] = [L('motor speed', 'motor devri'), L('2nd harmonic', '2. harmonik'), L('3rd harmonic', '3. harmonik')];

function FrequencyPlot({ x, other, map, hz, d }: { x: AxisReport; other: AxisReport | null; map: ThrottleMap | null; hz: number; d: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState(0);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const geo = useRef({ l: 0, r: 1, t: 0, m: 0, n: 0, b: 0, top: 500 });
  useLayoutEffect(() => { const ro = new ResizeObserver(() => setSize((s) => s + 1)); ro.observe(canvas.current!); void document.fonts?.ready.then(() => setSize((s) => s + 1)); return () => ro.disconnect(); }, []);
  const range = x.orders?.range;
  const top = Math.min(hz / 2, Math.max(400, range ? Math.ceil((range[1] * 3.25) / 50) * 50 : 500));

  useEffect(() => {
    const s = begin(canvas.current!);
    if (!s) return;
    const { g, w, h, dpr, fs, rem, crisp } = s;
    const l = Math.round(3.1 * rem);
    const r = w - Math.round(0.6 * rem);
    const t0 = fs * 1.7;
    const axisH = fs * 1.9;
    const mid = Math.round((h - axisH - t0) * 0.42 + t0);
    const n0 = mid + fs * 2.7;
    const b0 = h - axisH;
    geo.current = { l, r, t: t0, m: mid, n: n0, b: b0, top };
    const X = (f: number): number => l + (f / top) * (r - l);
    // spectrum in dB
    const curves: [Spectrum, string, number][] = [];
    if (x.raw) curves.push([x.raw, COLOR.text, 1.5]);
    if (other) curves.push([other.filtered, COLOR.b, 1.75]);
    curves.push([x.filtered, COLOR.a, 1.75]);
    let hi = -Infinity;
    let lo = Infinity;
    for (const [sp] of curves) for (let k = Math.ceil(2 / sp.df); k * sp.df < top && k < sp.psd.length; k++) { const v = toDb(sp.psd[k]); if (v > hi) hi = v; if (v < lo) lo = v; }
    hi = Math.ceil((hi + 3) / 10) * 10;
    lo = Math.max(hi - 90, Math.floor(lo / 10) * 10);
    const Y = (v: number): number => mid - ((Math.max(lo, v) - lo) / (hi - lo)) * (mid - t0);
    if (range) {
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      let end = 0;
      for (let o = 1; o <= 3; o++) {
        const [p, q] = [X(range[0] * o), Math.min(r, X(range[1] * o))];
        if (p >= r) break;
        // Speeds the motors ran at during the flight, and their multiples
        g.fillStyle = COLOR.a;
        g.globalAlpha = 0.75;
        g.fillRect(p, t0 + 3 + (o - 1) * 5, q - p, 2);
        g.globalAlpha = 1;
        g.fillStyle = COLOR.text;
        const label = o === 1 ? t(HARMONIC[0]) : `${o}×`;
        const at = Math.max(p, end);
        if (at + g.measureText(label).width < r) { g.fillText(label, at, t0 - fs * 0.75); end = at + g.measureText(label).width + 8; }
      }
    }
    g.lineWidth = 1 / dpr;
    g.textBaseline = 'middle';
    for (const v of ticks(lo, hi, (mid - t0) / (2.6 * fs))) {
      const p = crisp(Y(v));
      g.strokeStyle = COLOR.grid; g.beginPath(); g.moveTo(l, p); g.lineTo(r, p); g.stroke();
      g.fillStyle = COLOR.text; g.textAlign = 'right'; g.fillText(number(v, 0), l - 6, p);
    }
    const xt = ticks(0, top, (r - l) / (5 * rem));
    g.strokeStyle = COLOR.grid;
    for (const v of xt) { const p = crisp(X(v)); g.beginPath(); g.moveTo(p, t0); g.lineTo(p, mid); g.stroke(); }
    g.textAlign = 'left';
    g.fillStyle = COLOR.text;
    g.fillText('dB', 0, t0 - fs * 0.75);
    g.save();
    g.beginPath(); g.rect(l, t0, r - l, mid - t0); g.clip();
    g.lineJoin = 'round';
    for (const [sp, color, width] of curves) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      for (let k = 1; k * sp.df <= top + sp.df && k < sp.psd.length; k++) g.lineTo(X(k * sp.df), Y(toDb(sp.psd[k])));
      g.stroke();
    }
    g.restore();
    for (const p of x.resonances.slice(0, 1)) {
      if (p.hz > top || !x.raw) continue;
      const px = X(p.hz);
      const py = Y(p.db) - 6;
      g.fillStyle = '#ff8b3d';
      g.beginPath(); g.moveTo(px - 5, py - 6); g.lineTo(px + 5, py - 6); g.lineTo(px, py); g.fill();
      g.fillStyle = '#dfe5e6'; g.textAlign = 'center';
      const label = t(L('frame {f} Hz', 'gövde {f} Hz'), { f: Math.round(p.hz) });
      const half = g.measureText(label).width / 2;
      g.fillText(label, Math.max(l + half, Math.min(r - half, px)), Math.max(t0 + fs * 0.6, py - fs));
    }

    // heat map
    if (map) {
      const cols = Math.min(map.nf, Math.ceil(top / map.df) + 1);
      const sorted: number[] = [];
      for (let bin = 0; bin < map.bins; bin++) if (map.count[bin]) for (let k = 2; k < cols; k += 2) sorted.push(toDb(map.psd[bin * map.nf + k]));
      sorted.sort((p, q) => p - q);
      const c0 = sorted[Math.floor(sorted.length * 0.2)] ?? 0;
      const c1 = Math.max(c0 + 12, sorted[Math.floor(sorted.length * 0.992)] ?? 1);
      const img = new ImageData(cols, map.bins);
      for (let bin = 0; bin < map.bins; bin++) for (let k = 0; k < cols; k++) {
        const at = ((map.bins - 1 - bin) * cols + k) * 4;
        if (!map.count[bin]) continue;
        const [cr, cg, cb] = ramp((toDb(map.psd[bin * map.nf + k]) - c0) / (c1 - c0), 0.06);
        img.data[at] = cr; img.data[at + 1] = cg; img.data[at + 2] = cb; img.data[at + 3] = 255;
      }
      const tmp = document.createElement('canvas');
      tmp.width = cols; tmp.height = map.bins;
      tmp.getContext('2d')!.putImageData(img, 0, 0);
      g.save();
      g.beginPath(); g.rect(l, n0, r - l, b0 - n0); g.clip();
      g.fillStyle = '#161c1f';
      g.fillRect(l, n0, r - l, b0 - n0);
      g.imageSmoothingEnabled = true;
      // Smooth along frequency, but keep the throttle rows: they are separate measurements.
      const rowH = (b0 - n0) / map.bins;
      for (let bin = 0; bin < map.bins; bin++) if (map.count[bin]) g.drawImage(tmp, 0, map.bins - 1 - bin, cols, 1, X(-map.df / 2), b0 - (bin + 1) * rowH, X(cols * map.df) - X(0), rowH + 0.6);
      if (!d) {
        // Rows with few windows scatter: the line is an average over the neighbours, weighted by how long they were flown.
        const speed = [...map.motorHz].map((f, bin) => {
          if (!f) return 0;
          let sum = 0;
          let weight = 0;
          for (let j = Math.max(0, bin - 3); j <= Math.min(map.bins - 1, bin + 3); j++) { const c = map.motorHz[j] ? map.count[j] / (1 + Math.abs(j - bin)) : 0; sum += c * map.motorHz[j]; weight += c; }
          return sum / weight;
        });
        for (let o = 1; o <= 3; o++) {
          g.beginPath();
          let pen = false;
          for (let bin = 0; bin < map.bins; bin++) {
            const f = speed[bin] * o;
            if (!map.count[bin] || !f) { pen = false; continue; }
            const py = b0 - (bin + 0.5) * rowH;
            if (pen) g.lineTo(X(f), py); else g.moveTo(X(f), py);
            pen = true;
          }
          g.strokeStyle = 'rgb(17 23 26 / .55)'; g.lineWidth = 3.5; g.setLineDash([]); g.stroke();
          g.strokeStyle = COLOR.a; g.lineWidth = 1.5; g.setLineDash([6, 4]); g.stroke();
          g.setLineDash([]);
        }
      }
      g.restore();
      g.textAlign = 'right';
      g.fillStyle = COLOR.text;
      for (const v of [0, 25, 50, 75, 100]) g.fillText(String(v), l - 6, Math.min(b0 - fs * 0.3, b0 - (v / 100) * (b0 - n0) + (v === 100 ? fs * 0.4 : 0)));
      g.textAlign = 'left';
      g.fillText(t(L('Throttle %', 'Gaz %')), 0, n0 - fs * 0.8);
      // colour scale
      const sw = Math.min(8 * rem, (r - l) * 0.25);
      const right = [t(L('quiet', 'sessiz')), t(L('loud', 'gürültülü'))];
      const tw = g.measureText(right[1]).width;
      for (let i = 0; i < sw; i++) { g.fillStyle = `rgb(${ramp(i / sw, 0.06).join(' ')})`; g.fillRect(r - tw - 6 - sw + i, n0 - fs * 1.1, 1.2, fs * 0.55); }
      g.fillStyle = COLOR.text;
      g.fillText(right[1], r - tw, n0 - fs * 0.8);
      g.textAlign = 'right';
      g.fillText(right[0], r - tw - 12 - sw, n0 - fs * 0.8);
    }
    g.textBaseline = 'alphabetic';
    g.textAlign = 'center';
    g.fillStyle = COLOR.text;
    xt.forEach((v, i) => { const s1 = number(v, 0) + (i === xt.length - 1 ? ' Hz' : ''); const half = g.measureText(s1).width / 2; g.fillText(s1, Math.min(w - half, X(v)), h - fs * 0.5); });
    if (hover) {
      const [px, py] = hover;
      const p = crisp(px);
      g.strokeStyle = 'rgb(255 255 255 / .6)'; g.lineWidth = 1 / dpr;
      g.beginPath(); g.moveTo(p, t0); g.lineTo(p, mid); g.moveTo(p, n0); g.lineTo(p, b0); g.stroke();
      if (py > n0 && py < b0) { g.beginPath(); g.moveTo(l, crisp(py)); g.lineTo(r, crisp(py)); g.stroke(); }
    }
  }, [x, other, map, top, size, hover, d, t(L('en', 'tr'))]);

  const tip = ((): { rows: [string, string, string?][]; left: number; top: number } | null => {
    if (!hover) return null;
    const { l, r, m, n, b } = geo.current;
    const f = ((hover[0] - l) / (r - l)) * top;
    const rows: [string, string, string?][] = [[`${number(f, 0)} Hz`, t(L('{n} rpm', '{n} devir/dk'), { n: Math.round((f * 60) / 100) * 100 })]];
    const at = (s: Spectrum): string => `${number(toDb(s.psd[Math.min(s.psd.length - 1, Math.round(f / s.df))]), 0)} dB`;
    if (hover[1] <= m + 4) {
      if (x.raw) rows.push([at(x.raw), t(L('Raw gyro', 'Ham gyro')), COLOR.text]);
      rows.push([at(x.filtered), t(L('Filtered gyro', 'Filtreli gyro')), COLOR.a]);
      if (other) rows.push([at(other.filtered), 'B', COLOR.b]);
    } else if (map && hover[1] >= n && hover[1] <= b) {
      const bin = Math.max(0, Math.min(map.bins - 1, Math.floor(((b - hover[1]) / (b - n)) * map.bins)));
      rows.push([percent(((bin + 0.5) / map.bins) * 100), t(L('throttle', 'gaz'))]);
      rows.push([map.count[bin] ? `${number(toDb(map.psd[bin * map.nf + Math.min(map.nf - 1, Math.round(f / map.df))]), 0)} dB` : t(L('not flown', 'uçulmadı')), t(L('level', 'seviye'))]);
      if (map.motorHz[bin]) rows.push([`${number(map.motorHz[bin], 0)} Hz`, t(L('motor speed here', 'burada motor devri'))]);
    }
    return { rows, left: hover[0], top: hover[1] };
  })();
  return (
    <div class="bb-canvas">
      <canvas ref={canvas} role="img" aria-label={t(L('Noise spectrum and throttle map', 'Gürültü spektrumu ve gaz haritası'))}
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const px = e.clientX - r.left; setHover(px >= geo.current.l && px <= geo.current.r ? [px, e.clientY - r.top] : null); }} onPointerLeave={() => setHover(null)} />
      {tip && <div class="bb-tip" style={{ top: `${Math.max(4, tip.top - 20)}px`, ...(tip.left > (canvas.current?.clientWidth ?? 0) * 0.62 ? { right: `${(canvas.current?.clientWidth ?? 0) - tip.left + 14}px` } : { left: `${tip.left + 14}px` }) }}>{tip.rows.map(([v, k, c]) => <span key={k}>{c && <i style={{ background: c }} />}<b>{v}</b>{k}</span>)}</div>}
    </div>
  );
}

function NoisePanel({ r, rb, ax }: { r: Report; rb: Report | null; ax: 0 | 1 | 2 }) {
  const x = r.axes[ax];
  const o = rb?.axes[ax];
  const fixed = x.resonances.filter((p) => p.rms > 0.1 && p.rms > Math.max(...x.resonances.map((q) => q.rms)) * 0.15).slice(0, 4);
  const dps = t(L('deg/s', 'derece/sn'));
  const rows: [L10n, string | null, string | null, L10n?][] = [
    [L('Raw noise', 'Ham gürültü'), x.raw ? `${number(x.noiseRaw, 1)} ${dps}` : null, o?.raw ? number(o.noiseRaw, 1) : null, L('RMS above 80 Hz, straight from the sensor', '80 Hz üstü RMS, doğrudan sensörden')],
    [L('After the filters', 'Filtrelerden sonra'), `${number(x.noiseFiltered, 1)} ${dps}`, o ? number(o.noiseFiltered, 1) : null],
    [L('Filters remove', 'Filtrelerin aldığı'), x.raw ? `${number(x.attenuation, 0)} dB` : null, o?.raw ? number(o.attenuation, 0) : null],
    [L('Filter delay', 'Filtre gecikmesi'), x.filterDelayMs !== null ? `${number(x.filterDelayMs, 2)} ms` : null, o && o.filterDelayMs !== null ? number(o.filterDelayMs, 2) : null, L('Less delay means less propwash and fewer oscillations', 'Az gecikme, az propwash ve az salınım demek')],
    [L('D term noise', 'D terimi gürültüsü'), ax === 2 || !x.dterm ? null : percent(x.dNoise, 1), o?.dterm ? percent(o.dNoise, 1) : null, L('Share of the motor range the D term rattles through. Over 3 % the motors get warm.', 'D teriminin motor aralığında titreştirdiği pay. %3 üstünde motorlar ısınır.')],
    [L('From the motors', 'Motorlardan gelen'), x.orders ? percent(x.orders.motorShare * 100) : null, o?.orders ? percent(o.orders.motorShare * 100) : null, L('Share of the raw noise that follows the motor speed', 'Ham gürültünün motor devrini takip eden payı')],
  ];
  return (
    <section class="k-card k-card-pad bb-side" data-hit>
      <h2 class="t-head">{t(L('Noise', 'Gürültü'))}</h2>
      <table class="bb-table">
        {rb && <thead><tr><th /><th scope="col"><i style={{ background: COLOR.a }} />A</th><th scope="col"><i style={{ background: COLOR.b }} />B</th></tr></thead>}
        <tbody>{rows.filter((q) => q[1] !== null).map(([k, v, w, hint]) => <tr key={k.en}><th scope="row">{t(k)}{hint && <small>{t(hint)}</small>}</th><td>{v}</td>{rb && <td>{w ?? '–'}</td>}</tr>)}</tbody>
      </table>
      {fixed.length > 0 && <>
        <h3 class="t-small t-muted">{t(L('Peaks that do not move with the motors', 'Motorla hareket etmeyen tepeler'))}</h3>
        <ul class="bb-peaks">{fixed.map((p) => <li key={p.hz}><b class="t-num">{Math.round(p.hz)} Hz</b><span class="t-num">{number(p.rms, 2)} {dps}</span></li>)}</ul>
      </>}
      {!x.orders && <p class="t-small t-muted">{t(L('Without rpm data the motor lines cannot be drawn. Turn on bidirectional DShot.', 'Devir verisi olmadan motor çizgileri çizilemez. Bidirectional DShot’u aç.'))}</p>}
    </section>
  );
}
