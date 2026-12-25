// Analysis of a flight recording: the path from above and from the side, sticks, speed, height and load over time, and the comparison
// of two laps along the course.   <ReplayAnalysis recording={r} /> fills its container; it finds laps, gates and other runs by itself.
import { signal, useSignal, type Signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { findLaps, indexAt, lapDelta, lapsByGate, lapsByTimes, lossZones, stats, track, crossings, type GatePlane, type Lap, type LapDelta, type LossZone, type Track } from '../../core/analysis/flight';
import { L, lang, t } from '../../core/i18n';
import { bestTimes, units } from '../../core/store';
import type { CourseDef, MapDef, Recording, Vec3 } from '../../core/types';
import { listRecordings, type StoredRecording } from '../../game/recording';
import { begin, COLOR, lineRamp, number, valueAt } from '../blackbox/plot';
import { Overview, Stack, clampView, type Pane } from '../blackbox/stack';
import { clock } from '../blackbox/traces';
import { percent } from '../blackbox/words';
import { mapInfo } from '../content';
import { Button, SegmentedControl, Select } from '../kit';
import { gatePoints } from '../lib/course';
import { date, delta, time } from '../lib/format';
import './replays.css';

const imperial = (): boolean => units.value === 'imperial';
const speedUnit = (): [number, string] => (imperial() ? [2.23694, 'mph'] : [3.6, 'km/h']);
const lengthUnit = (): [number, string] => (imperial() ? [3.28084, 'ft'] : [1, 'm']);
const AXIS = ['#f0503c', '#35b39f', '#5f9dff'] as const;

/** The columns of a track on an even time grid from zero, as the charts need them. Every respawn shifts the grid of the file a little. */
function even(k: Track): Record<'speed' | 'y' | 'g' | 'throttle' | 'roll' | 'pitch' | 'yaw', Float32Array> & { n: number } {
  const n = Math.max(2, Math.floor((k.t[k.n - 1] - k.t[0]) * k.hz) + 1);
  const src = { speed: k.speed, y: k.y, g: k.g, throttle: k.throttle, roll: k.roll, pitch: k.pitch, yaw: k.yaw };
  const out = Object.fromEntries(Object.keys(src).map((c) => [c, new Float32Array(n)])) as Record<keyof typeof src, Float32Array>;
  const names = Object.keys(src) as (keyof typeof src)[];
  for (let i = 0, j = 0; i < n; i++) {
    const at = k.t[0] + i / k.hz;
    while (j < k.n - 2 && k.t[j + 1] <= at) j++;
    const f = k.cut[j + 1] ? 0 : Math.max(0, Math.min(1, (at - k.t[j]) / (k.t[j + 1] - k.t[j] || 1)));
    for (const c of names) out[c][i] = src[c][j] + (src[c][j + 1] - src[c][j]) * f;
  }
  return { ...out, n };
}

/** Laps of a run: through the start gate when the course is known, else the lap times of the race, else from the shape of the path. */
export function lapsOf(k: Track, rec: Recording, course: CourseDef | undefined, gates: Vec3[], times?: number[]): Lap[] {
  if (course && gates.length > 1) {
    const plane = (i: number): GatePlane => {
      const n = gates.length;
      const closed = course.kind === 'race' || course.kind === 'whoop';
      const a = gates[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = gates[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      const size = course.gates[i]?.size;
      return { pos: gates[i], dir: [b[0] - a[0], b[1] - a[1], b[2] - a[2]], reach: size ? Math.max(...size) * 0.75 : course.kind === 'whoop' ? 1.2 : 4 };
    };
    if (course.kind === 'sprint' || course.kind === 'freestyle_line') {
      const start = crossings(k, plane(0))[0];
      const end = start === undefined ? undefined : crossings(k, plane(gates.length - 1)).find((x) => x > start);
      if (start !== undefined && end !== undefined) return [{ start, end, time: end - start }];
    } else {
      const laps = lapsByGate(k, plane(0));
      if (laps.length) return laps;
    }
  }
  if (times?.length) return lapsByTimes(k, times, rec.time !== undefined ? k.t[0] + rec.time : undefined);
  return findLaps(k);
}

interface Run { key: string; name: string; rec: Recording; k: Track; laps: Lap[] }
interface Pick2 { run: Run; lap: Lap; no: number }

export interface ReplayAnalysisProps {
  recording: Recording;
  /** Lap times of this run when they are known, e.g. from BestTime */
  laps?: number[];
  /** Runs to compare with. Without it the stored runs of the same course are offered. */
  others?: StoredRecording[];
  /** Definition of the map when the caller has it, otherwise it is loaded for the gates. */
  map?: MapDef;
  /** Which view opens first. */
  start?: 'flight' | 'laps';
}

export function ReplayAnalysis({ recording, laps: known, others, map: given, start }: ReplayAnalysisProps) {
  const [map, setMap] = useState<MapDef | null>(given ?? null);
  const [stored, setStored] = useState<StoredRecording[]>(others ?? []);
  useEffect(() => { let on = true; if (!given) mapInfo(recording.map)?.load().then((m) => { if (on) setMap(m); }, (e) => console.warn('replay analysis: no map', e)); return () => { on = false; }; }, [recording.map, given]);
  useEffect(() => { let on = true; if (!others) listRecordings().then((l) => { if (on) setStored(l); }, () => undefined); else setStored(others); return () => { on = false; }; }, [others, recording]);
  const course = map?.courses.find((c) => c.id === recording.course);
  const gates = useMemo(() => (map && course ? gatePoints(map, course) : []), [map, course]);
  const l = lang.value;
  const runs = useMemo<Run[]>(() => {
    const own = track(recording);
    const best = bestTimes.peek().find((b) => b.map === recording.map && b.course === recording.course && b.date === recording.date)?.laps;
    const list: Run[] = [{ key: 'this', name: t(L('This run', 'Bu uçuş')), rec: recording, k: own, laps: lapsOf(own, recording, course, gates, known ?? best) }];
    for (const s of stored) {
      const r = s.recording;
      if (r.map !== recording.map || r.course !== recording.course || r.date === recording.date) continue;
      const k = track(r);
      const found = lapsOf(k, r, course, gates);
      if (found.length) list.push({ key: s.key, name: s.key.startsWith('best/') ? t(L('Best run', 'En iyi uçuş')) : date(r.date), rec: r, k, laps: found });
    }
    return list;
  }, [recording, stored, course, gates, known, l]);
  const all = useMemo<Pick2[]>(() => runs.flatMap((run) => run.laps.map((lap, i) => ({ run, lap, no: i + 1 }))), [runs]);
  const id = (p: Pick2): string => `${p.run.key}:${p.no}`;
  const own = all.filter((p) => p.run === runs[0]);
  const [mode, setMode] = useState<'flight' | 'laps'>(start ?? 'flight');
  const [a, setA] = useState<string | null>(null);
  const [b, setB] = useState<string | null>(null);
  // Against the fastest lap there is; if that is a lap of this run, the lap after it is judged first.
  const fastest = all.reduce<Pick2 | null>((m, p) => (!m || p.lap.time < m.lap.time ? p : m), null);
  const ref = all.find((p) => id(p) === b) ?? fastest;
  const mine = own.find((p) => id(p) === a) ?? [...own].filter((p) => p !== ref).sort((p, q) => p.lap.time - q.lap.time)[0] ?? null;
  const laps = mode === 'laps' && mine && ref ? { mine, ref } : null;
  const cmp = useMemo(() => {
    if (!laps) return null;
    const length = laps.ref.run.k.dist[indexAt(laps.ref.run.k, laps.ref.lap.end)] - laps.ref.run.k.dist[indexAt(laps.ref.run.k, laps.ref.lap.start)];
    const d = lapDelta(laps.ref.run.k, laps.ref.lap, laps.mine.run.k, laps.mine.lap, Math.max(240, Math.min(2400, Math.round(length * 2))));
    return { d, zones: lossZones(d, 3, 0.04) };
  }, [laps?.mine, laps?.ref]);
  const canCompare = own.length > 0 && all.length > 1;

  const cursor = useSignal<number | null>(null);
  const whole: [number, number] = cmp ? [0, cmp.d.dist[cmp.d.dist.length - 1]] : [0, runs[0].k.t[runs[0].k.n - 1] - runs[0].k.t[0]];
  const view = useSignal<[number, number]>(whole);
  const wholeKey = whole.join();
  useLayoutEffect(() => { view.value = whole; cursor.value = null; }, [wholeKey, laps?.mine, laps?.ref]);

  return (
    <div class="ra">
      <div class="ra-bar" data-hit>
        <SegmentedControl hideLabel size="s" label={t(L('View', 'Görünüm'))} value={laps ? 'laps' : 'flight'} onChange={setMode} options={[{ value: 'flight', label: t(L('Whole flight', 'Tüm uçuş')) }, { value: 'laps', label: t(L('Compare laps', 'Turları karşılaştır')), disabled: !canCompare }]} />
        {laps ? <>
          <label class="bb-log bb-log-a"><i /><Select hideLabel label={t(L('Lap', 'Tur'))} value={id(laps.mine)} onChange={setA} options={own.map((p) => ({ value: id(p), label: `${t(L('Lap {n}', 'Tur {n}'), { n: p.no })}, ${time(p.lap.time)}` }))} /></label>
          <label class="bb-log bb-log-b"><i /><Select hideLabel label={t(L('Reference lap', 'Referans tur'))} value={id(laps.ref)} onChange={setB} options={all.map((p) => ({ value: id(p), label: `${p.run === runs[0] ? '' : `${p.run.name}, `}${t(L('Lap {n}', 'Tur {n}'), { n: p.no })}, ${time(p.lap.time)}` }))} /></label>
        </> : <Totals k={runs[0].k} />}
      </div>
      <section class="k-card ra-map" data-hit>
        <PathMap run={runs[0].k} laps={laps} cmp={cmp} gates={gates} closed={course ? course.kind === 'race' || course.kind === 'whoop' : false} cursor={cursor} view={view} />
      </section>
      <section class="k-card ra-graphs" data-hit>
        {cmp && laps ? <LapGraphs laps={laps} cmp={cmp} view={view} cursor={cursor} whole={whole} /> : <FlightGraphs k={runs[0].k} laps={own} view={view} cursor={cursor} whole={whole} />}
      </section>
      {cmp && laps ? <Zones laps={laps} cmp={cmp} view={view} cursor={cursor} whole={whole} /> : own.length > 0 && <LapTable own={own} onCompare={canCompare ? (p) => { setA(id(p)); setMode('laps'); } : undefined} view={view} whole={whole} t0={runs[0].k.t[0]} />}
    </div>
  );
}

function Totals({ k }: { k: Track }) {
  const s = useMemo(() => stats(k), [k]);
  const [vs, vu] = speedUnit();
  const [ls, lu] = lengthUnit();
  const far = s.distance * ls;
  const items: [string, string][] = [
    [t(L('Flown', 'Uçulan')), imperial() ? `${number(far / 5280, 2)} mi` : far >= 1000 ? `${number(far / 1000, 2)} km` : `${number(far, 0)} m`],
    [t(L('Top speed', 'En yüksek hız')), `${number(s.maxSpeed * vs, 0)} ${vu}`], [t(L('Average', 'Ortalama')), `${number(s.meanSpeed * vs, 0)} ${vu}`],
    [t(L('Height gained', 'Yükseklik farkı')), `${number(s.maxHeight * ls, 0)} ${lu}`], [t(L('Hardest pull', 'En sert dönüş')), `${number(s.maxG, 1)} g`],
  ];
  return <dl class="ra-totals">{items.map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{v}</dd></div>)}</dl>;
}

// ───────────────────────── map

interface Geo { X(x: number): number; Z(z: number): number; Y(y: number): number; k: number; stretch: number; split: number; w: number; h: number }

/** Path from above, and below it the same path from the side with the same left and right. */
function PathMap({ run, laps, cmp, gates, closed, cursor, view }: { run: Track; laps: { mine: Pick2; ref: Pick2 } | null; cmp: { d: LapDelta; zones: LossZone[] } | null; gates: Vec3[]; closed: boolean; cursor: Signal<number | null>; view: Signal<[number, number]> }) {
  const base = useRef<HTMLCanvasElement>(null);
  const top = useRef<HTMLCanvasElement>(null);
  const geo = useRef<Geo | null>(null);
  const [size, setSize] = useState(0);
  useLayoutEffect(() => { const ro = new ResizeObserver(() => setSize((s) => s + 1)); ro.observe(base.current!); void document.fonts?.ready.then(() => setSize((s) => s + 1)); return () => ro.disconnect(); }, []);
  const [v0, v1] = view.value;
  // The colours cover the speeds that were flown, without the crawl after the start.
  const [slowest, fastest] = useMemo(() => {
    const k = speedUnit()[0];
    const v = Array.from(run.speed).sort((p, q) => p - q);
    const hi = Math.ceil((v[v.length - 1] * k) / 10) * 10;
    return [Math.min(hi - 10, Math.floor((v[Math.floor(v.length * 0.05)] * k) / 10) * 10), hi];
  }, [run, units.value]);

  useEffect(() => {
    const s = begin(base.current!);
    if (!s) return;
    const { g, w, h, fs, rem, crisp } = s;
    // What has to fit: the laps in comparison, or the whole flight, always with the gates.
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const take = (x: number, y: number, z: number): void => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; if (y < y0) y0 = y; if (y > y1) y1 = y; };
    const part = (p: Pick2): [number, number] => [indexAt(p.run.k, p.lap.start), Math.min(p.run.k.n - 1, indexAt(p.run.k, p.lap.end) + 1)];
    const scan = (k: Track, i0: number, i1: number): void => { for (let i = i0; i <= i1; i++) take(k.x[i], k.y[i], k.z[i]); };
    if (laps) { scan(laps.mine.run.k, ...part(laps.mine)); scan(laps.ref.run.k, ...part(laps.ref)); } else scan(run, 0, run.n - 1);
    for (const p of gates) take(p[0], y0, p[2]);
    const pad = 1.1 * rem;
    const head = 2.2 * rem;
    const sideH = Math.max(4.5 * rem, h * 0.2);
    const split = h - sideH - 1.6 * rem;
    const spanX = Math.max(4, x1 - x0), spanZ = Math.max(4, z1 - z0), spanY = Math.max(1, y1 - y0);
    const k = Math.min((w - 2 * pad) / spanX, (split - head - pad) / spanZ);
    const ox = (w - spanX * k) / 2, oz = head + (split - head - pad - spanZ * k) / 2;
    const room = (sideH - 0.5 * rem) / (spanY * k);
    const stretch = [10, 5, 3, 2, 1].find((q) => q <= room) ?? room;
    const G: Geo = { X: (x) => ox + (x - x0) * k, Z: (z) => oz + (z - z0) * k, Y: (y) => h - 1.1 * rem - (y - y0) * k * stretch, k, stretch, split, w, h };
    geo.current = G;

    g.textBaseline = 'middle';
    g.fillStyle = COLOR.text;
    g.textAlign = 'left';
    g.fillText(t(L('From above', 'Yukarıdan')), 0.75 * rem, 1.1 * rem);
    g.fillText(stretch === 1 ? t(L('From the side', 'Yandan')) : t(L('From the side, heights × {n}', 'Yandan, yükseklik × {n}'), { n: number(stretch, stretch < 1 ? 2 : 0) }), 0.75 * rem, split + 0.8 * rem);
    g.strokeStyle = 'rgb(255 255 255 / .2)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, crisp(split)); g.lineTo(w, crisp(split)); g.stroke();
    g.strokeStyle = COLOR.grid;
    g.beginPath(); g.moveTo(0.75 * rem, crisp(G.Y(y0))); g.lineTo(w - 0.75 * rem, crisp(G.Y(y0))); g.stroke();
    // length scale
    const [ls, lu] = lengthUnit();
    const want = (7 * rem) / k * ls;
    const bar = [1000, 500, 200, 100, 50, 20, 10, 5, 2, 1].find((q) => q <= want) ?? 1;
    const bw = (bar / ls) * k;
    g.strokeStyle = COLOR.text;
    g.beginPath(); g.moveTo(w - 0.75 * rem - bw, split - 0.6 * rem); g.lineTo(w - 0.75 * rem - bw, split - 0.35 * rem); g.lineTo(w - 0.75 * rem, split - 0.35 * rem); g.lineTo(w - 0.75 * rem, split - 0.6 * rem); g.stroke();
    g.textAlign = 'right';
    g.fillText(`${bar} ${lu}`, w - 0.75 * rem - bw - 0.4 * rem, split - 0.5 * rem);

    const line = (tr: Track, i0: number, i1: number, V: (i: number) => number, color: (i: number) => string, width: number): void => {
      g.lineWidth = width;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      let px = G.X(tr.x[i0]), py = V(i0), c = color(i0);
      g.strokeStyle = c;
      g.beginPath(); g.moveTo(px, py);
      for (let i = i0 + 1; i <= i1; i++) {
        const qx = G.X(tr.x[i]), qy = V(i);
        if (tr.cut[i]) { g.moveTo(qx, qy); px = qx; py = qy; continue; }
        if (Math.abs(qx - px) + Math.abs(qy - py) < 1.6 && i < i1) continue;
        const c2 = color(i);
        if (c2 !== c) { g.stroke(); c = c2; g.strokeStyle = c; g.beginPath(); g.moveTo(px, py); }
        g.lineTo(qx, qy);
        px = qx; py = qy;
      }
      g.stroke();
    };
    const both = (tr: Track, i0: number, i1: number, color: (i: number) => string, width: number): void => { line(tr, i0, i1, (i) => G.Z(tr.z[i]), color, width); line(tr, i0, i1, (i) => G.Y(tr.y[i]), color, width); };

    // gates: short bars across the course
    g.lineCap = 'butt';
    gates.forEach((p, i) => {
      const n = gates.length;
      const a = gates[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = gates[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      const d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      const nx = -(b[2] - a[2]) / d, nz = (b[0] - a[0]) / d;
      const r = Math.max(0.42 * rem, 1.4 * k);
      g.strokeStyle = i === 0 ? '#f1f3f0' : '#8d9aa0';
      g.lineWidth = i === 0 ? 5 : 3;
      g.beginPath(); g.moveTo(G.X(p[0]) - nx * r, G.Z(p[2]) - nz * r); g.lineTo(G.X(p[0]) + nx * r, G.Z(p[2]) + nz * r); g.stroke();
    });

    if (laps && cmp) {
      const R = laps.ref.run.k;
      // Stretches that cost the most lie under the lines as a broad red band.
      cmp.zones.forEach((z, n) => {
        const m = cmp.d.dist.length - 1;
        const total = cmp.d.dist[m];
        const at = (s: number): number => indexAt(R, laps.ref.lap.start + cmp.d.refTime[Math.round((s / total) * m)]);
        const i0 = at(z.from), i1 = at(z.to);
        g.globalAlpha = 0.5;
        line(R, i0, i1, (i) => G.Z(R.z[i]), () => COLOR.loss, 0.8 * rem);
        g.globalAlpha = 1;
        const im = at((z.from + z.to) / 2);
        const x = G.X(R.x[im]), y = G.Z(R.z[im]);
        const cx = G.X((x0 + x1) / 2), cy = G.Z((z0 + z1) / 2);
        const len = Math.hypot(x - cx, y - cy) || 1;
        const lx = Math.max(rem, Math.min(w - rem, x + ((x - cx) / len) * 1.5 * rem)), ly = Math.max(head, Math.min(split - rem, y + ((y - cy) / len) * 1.5 * rem));
        g.fillStyle = COLOR.loss;
        g.beginPath(); g.arc(lx, ly, 0.62 * rem, 0, 7); g.fill();
        g.fillStyle = '#11171a';
        g.textAlign = 'center';
        const f = g.font;
        g.font = f.replace('500', '750');
        g.fillText(String(n + 1), lx, ly + 0.5);
        g.font = f;
      });
      both(R, ...part(laps.ref), () => COLOR.b, 2);
      both(laps.mine.run.k, ...part(laps.mine), () => COLOR.a, 2);
    } else {
      const [scale] = speedUnit();
      const shade = (i: number): string => lineRamp(Math.round(((run.speed[i] * scale - slowest) / (fastest - slowest)) * 20) / 20);
      const t0 = run.t[0];
      const i0 = indexAt(run, t0 + v0), i1 = Math.min(run.n - 1, indexAt(run, t0 + v1) + 1);
      if (i0 > 0 || i1 < run.n - 1) both(run, 0, run.n - 1, () => '#3c484f', 1.5);
      both(run, i0, i1, shade, 2.5);
      // colour key
      const sw = 7 * rem;
      const lx = w - 0.75 * rem;
      const right = `${number(fastest, 0)} ${speedUnit()[1]}`;
      g.textAlign = 'right';
      g.fillStyle = COLOR.text;
      g.fillText(right, lx, 1.1 * rem);
      const x = lx - g.measureText(right).width - 0.4 * rem;
      for (let i = 0; i < sw; i++) { g.fillStyle = lineRamp(i / sw); g.fillRect(x - sw + i, 0.95 * rem, 1.3, 0.3 * rem); }
      g.fillStyle = COLOR.text;
      g.fillText(number(slowest, 0), x - sw - 0.4 * rem, 1.1 * rem);
    }
  }, [run, laps?.mine, laps?.ref, cmp, gates, closed, size, slowest, fastest, laps ? 0 : v0, laps ? 0 : v1, lang.value]);

  // The needle: one dot per run at the place of the cursor.
  const cur = cursor.value;
  useEffect(() => {
    const s = begin(top.current!);
    const G = geo.current;
    if (!s || !G || cur === null) return;
    const { g } = s;
    const dot = (k: Track, at: number, color: string): void => {
      const i = Math.min(k.n - 2, indexAt(k, at));
      const f = Math.max(0, Math.min(1, (at - k.t[i]) / (k.t[i + 1] - k.t[i] || 1)));
      const x = G.X(k.x[i] + (k.x[i + 1] - k.x[i]) * f);
      for (const y of [G.Z(k.z[i] + (k.z[i + 1] - k.z[i]) * f), G.Y(k.y[i] + (k.y[i + 1] - k.y[i]) * f)]) { g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = 2; g.strokeStyle = '#11171a'; g.stroke(); }
    };
    if (laps && cmp) {
      const { d } = cmp;
      const m = d.dist.length - 1;
      const rate = m / d.dist[m];
      const at = (x: Float32Array): number => valueAt({ data: x, rate }, Math.min(cur, d.dist[m] * 0.9999));
      dot(laps.ref.run.k, laps.ref.lap.start + at(d.refTime), COLOR.b);
      dot(laps.mine.run.k, laps.mine.lap.start + at(d.time), COLOR.a);
    } else dot(run, run.t[0] + cur, COLOR.a);
  }, [cur, run, laps?.mine, laps?.ref, cmp, size, v0, v1]);

  const find = (e: PointerEvent): void => {
    const G = geo.current;
    if (!G) return;
    const r = top.current!.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const side = my > G.split;
    const k = laps ? laps.ref.run.k : run;
    const i0 = laps ? indexAt(k, laps.ref.lap.start) : indexAt(k, k.t[0] + view.peek()[0]), i1 = laps ? indexAt(k, laps.ref.lap.end) : indexAt(k, k.t[0] + view.peek()[1]);
    let best = 24 ** 2;
    let at = -1;
    for (let i = i0; i <= i1; i++) { const d = (G.X(k.x[i]) - mx) ** 2 + ((side ? G.Y(k.y[i]) : G.Z(k.z[i])) - my) ** 2; if (d < best) { best = d; at = i; } }
    if (at < 0) { cursor.value = null; return; }
    cursor.value = laps ? Math.max(0, k.dist[at] - k.dist[i0]) : k.t[at] - k.t[0];
  };
  return (
    <>
      <canvas ref={base} role="img" aria-label={t(L('Flight path from above and from the side', 'Yukarıdan ve yandan uçuş yolu'))} />
      <canvas ref={top} class="ra-needle" onPointerMove={find} onPointerDown={find} onPointerLeave={() => { cursor.value = null; }} />
    </>
  );
}

// ───────────────────────── graphs

const hiddenFlight: Signal<ReadonlySet<string>> = signal(new Set());

function FlightGraphs({ k, laps, view, cursor, whole }: { k: Track; laps: Pick2[]; view: Signal<[number, number]>; cursor: Signal<number | null>; whole: [number, number] }) {
  const e = useMemo(() => even(k), [k]);
  const [vs, vu] = speedUnit();
  const [ls, lu] = lengthUnit();
  const panes = useMemo<Pane[]>(() => {
    const low = Math.min(...e.y);
    const height = e.y.map((v) => v - low);
    const one = (id: string, data: Float32Array) => [{ id, label: t(L('This run', 'Bu uçuş')), color: COLOR.a, data, rate: k.hz }];
    return [
      { id: 'speed', title: t(L('Speed', 'Hız')), unit: vu, scale: 'zero', digits: 0, gain: vs, weight: 1.3, traces: one('v', e.speed) },
      { id: 'height', title: t(L('Height', 'Yükseklik')), unit: lu, scale: 'zero', digits: 1, gain: ls, traces: one('y', height) },
      { id: 'g', title: t(L('Load', 'G yükü')), unit: 'g', scale: 'zero', digits: 1, traces: one('g', e.g) },
      { id: 'throttle', title: t(L('Throttle', 'Gaz')), unit: '%', scale: 'fixed', range: [0, 1], gain: 100, digits: 0, weight: 0.8, traces: one('t', e.throttle) },
      { id: 'sticks', title: t(L('Sticks', 'Stickler')), unit: '%', scale: 'fixed', range: [-1, 1], gain: 100, digits: 0, weight: 1.2, traces: [
        { id: 'roll', label: 'Roll', color: AXIS[0], data: e.roll, rate: k.hz }, { id: 'pitch', label: 'Pitch', color: AXIS[1], data: e.pitch, rate: k.hz }, { id: 'yaw', label: 'Yaw', color: AXIS[2], data: e.yaw, rate: k.hz },
      ] },
    ];
  }, [e, vs, ls, lang.value]);
  const markers = useMemo(() => {
    const m = laps.map((p) => ({ x: p.lap.start - k.t[0], kind: 'lap' as const, label: L(`Lap ${p.no}`, `Tur ${p.no}`) }));
    const last = laps[laps.length - 1];
    const cuts: { x: number; kind: 'reset' | 'lap'; label: { en: string; tr: string } }[] = [];
    for (let i = 1; i < k.n; i++) if (k.cut[i]) cuts.push({ x: k.t[i] - k.t[0], kind: 'reset', label: L('Respawn', 'Yeniden doğma') });
    return [...m, ...(last ? [{ x: last.lap.end - k.t[0], kind: 'lap' as const, label: L('Finish', 'Bitiş') }] : []), ...cuts];
  }, [laps, k]);
  return <><Stack panes={panes} domain={whole} view={view} cursor={cursor} hidden={hiddenFlight} markers={markers} formatX={clock} minSpan={0.4} label={t(L('Speed, height, load and sticks over time', 'Zamana göre hız, yükseklik, yük ve stickler'))} />
    <Overview trace={{ data: e.speed, rate: k.hz }} domain={whole} view={view} markers={markers} minSpan={0.4} label={t(L('Visible part of the flight', 'Uçuşun görünen bölümü'))} /></>;
}

const hiddenLaps: Signal<ReadonlySet<string>> = signal(new Set());

function LapGraphs({ laps, cmp, view, cursor, whole }: { laps: { mine: Pick2; ref: Pick2 }; cmp: { d: LapDelta; zones: LossZone[] }; view: Signal<[number, number]>; cursor: Signal<number | null>; whole: [number, number] }) {
  const [vs, vu] = speedUnit();
  const [ls, lu] = lengthUnit();
  const { d } = cmp;
  const panes = useMemo<Pane[]>(() => {
    const n = d.dist.length;
    const rate = (n - 1) / d.dist[n - 1];
    const along = (p: Pick2, v: Float32Array, times: Float32Array): Float32Array => {
      const k = p.run.k;
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) { const at = p.lap.start + times[i]; const j = Math.min(k.n - 2, indexAt(k, at)); const f = Math.max(0, Math.min(1, (at - k.t[j]) / (k.t[j + 1] - k.t[j]))); out[i] = v[j] + (v[j + 1] - v[j]) * f; }
      return out;
    };
    const A = laps.mine, B = laps.ref;
    const na = t(L('Lap {n}', 'Tur {n}'), { n: A.no });
    const nb = B.run === A.run ? t(L('Lap {n}', 'Tur {n}'), { n: B.no }) : B.run.name;
    const ya = along(A, A.run.k.y, d.time), yb = along(B, B.run.k.y, d.refTime);
    const low = Math.min(...ya, ...yb);
    const pair = (a: Float32Array, b: Float32Array) => [{ id: 'b', label: nb, color: COLOR.b, data: b, rate }, { id: 'a', label: na, color: COLOR.a, data: a, rate }];
    return [
      { id: 'delta', title: t(L('Time gap', 'Zaman farkı')), unit: 's', scale: 'signed', reach: 0.1, digits: 3, weight: 1.4, traces: [{ id: 'd', label: t(L('behind', 'geride')), color: COLOR.target, data: d.delta, rate, sign: true }] },
      { id: 'speed', title: t(L('Speed', 'Hız')), unit: vu, scale: 'zero', digits: 0, gain: vs, weight: 1.4, traces: pair(d.speed, d.refSpeed) },
      { id: 'height', title: t(L('Height', 'Yükseklik')), unit: lu, scale: 'zero', digits: 1, gain: ls, traces: pair(ya.map((v) => v - low), yb.map((v) => v - low)) },
      { id: 'throttle', title: t(L('Throttle', 'Gaz')), unit: '%', scale: 'fixed', range: [0, 1], gain: 100, digits: 0, weight: 0.8, traces: pair(along(A, A.run.k.throttle, d.time), along(B, B.run.k.throttle, d.refTime)) },
      { id: 'apart', title: t(L('Lines apart', 'Çizgi farkı')), unit: lu, scale: 'zero', reach: 1, digits: 1, gain: ls, weight: 0.7, traces: [{ id: 'w', label: t(L('distance', 'mesafe')), color: COLOR.target, data: d.apart, rate }] },
    ];
  }, [cmp, laps, vs, ls, lang.value]);
  const [lk, lu2] = lengthUnit();
  return <><Stack panes={panes} domain={whole} view={view} cursor={cursor} hidden={hiddenLaps} formatX={(v) => `${number(v * lk, 0)} ${lu2}`} minSpan={4} label={t(L('Time gap and speed along the course', 'Parkur boyunca zaman farkı ve hız'))} />
    <Overview trace={{ data: d.refSpeed, rate: (d.dist.length - 1) / whole[1] }} domain={whole} view={view} minSpan={4} label={t(L('Visible part of the lap', 'Turun görünen bölümü'))} /></>;
}

function Zones({ laps, cmp, view, cursor, whole }: { laps: { mine: Pick2; ref: Pick2 }; cmp: { d: LapDelta; zones: LossZone[] }; view: Signal<[number, number]>; cursor: Signal<number | null>; whole: [number, number] }) {
  const gap = laps.mine.lap.time - laps.ref.lap.time;
  const [vs, vu] = speedUnit();
  const [ls, lu] = lengthUnit();
  const { d, zones } = cmp;
  const m = d.dist.length - 1;
  const why = (z: LossZone): string => {
    const i0 = Math.round((z.from / d.dist[m]) * m), i1 = Math.round((z.to / d.dist[m]) * m);
    let slow = 0, at = i0, wide = 0, bySpeed = 0;
    for (let i = i0; i <= i1; i++) {
      const q = d.refSpeed[i] - d.speed[i];
      if (q > slow) { slow = q; at = i; }
      if (d.apart[i] > wide) wide = d.apart[i];
      bySpeed += (d.dist[m] / m) * (1 / Math.max(1, d.speed[i]) - 1 / Math.max(1, d.refSpeed[i]));
    }
    // Time is lost by flying slower or by flying further. The larger share names the reason.
    if (bySpeed > z.loss * 0.5 || wide < 0.5) return t(L('{a} instead of {b} {u} at {m} {l}', '{m} {l} noktasında {b} yerine {a} {u}'), { a: Math.round(d.speed[at] * vs), b: Math.round(d.refSpeed[at] * vs), u: vu, m: Math.round(d.dist[at] * ls), l: lu });
    return t(L('Longer way, up to {w} {l} beside the reference', 'Daha uzun yol, referanstan {w} {l} kadar uzakta'), { w: number(wide * ls, 1), l: lu });
  };
  return (
    <section class="k-card ra-zones" data-hit>
      <div class="ra-gap"><b class="t-wide t-num">{delta(gap)}</b><span class="t-small t-muted">{gap > 0 ? t(L('seconds slower than the reference', 'saniye referansın gerisinde')) : gap < 0 ? t(L('seconds faster than the reference', 'saniye referansın önünde')) : t(L('exactly the same time', 'tam olarak aynı süre'))}</span></div>
      <ol>{zones.map((z, i) => (
        <li key={i}><button type="button" onClick={() => { const pad = (z.to - z.from) * 0.8; view.value = clampView([z.from - pad, z.to + pad], whole, 4); cursor.value = (z.from + z.to) / 2; }}>
          <i>{i + 1}</i><b class="t-num">{delta(z.loss, 2)} s</b><span>{why(z)}</span></button></li>))}
        {!zones.length && <li class="t-muted">{t(L('No place stands out: the time is won and lost evenly.', 'Öne çıkan bir yer yok: zaman her yerde eşit kazanılıp kaybedilmiş.'))}</li>}
      </ol>
      <Button size="s" variant="ghost" onClick={() => { view.value = whole; }}>{t(L('Whole lap', 'Tüm tur'))}</Button>
    </section>
  );
}

function LapTable({ own, onCompare, view, whole, t0 }: { own: Pick2[]; onCompare?: (p: Pick2) => void; view: Signal<[number, number]>; whole: [number, number]; t0: number }) {
  const best = Math.min(...own.map((p) => p.lap.time));
  const [vs, vu] = speedUnit();
  const rows = useMemo(() => own.map((p) => ({ p, s: stats(p.run.k, indexAt(p.run.k, p.lap.start), indexAt(p.run.k, p.lap.end) + 1), full: fullThrottle(p) })), [own]);
  return (
    <section class="k-card ra-laps" data-hit>
      <table class="bb-table">
        <thead><tr><th scope="col">{t(L('Lap', 'Tur'))}</th><th scope="col">{t(L('Time', 'Süre'))}</th><th scope="col">{t(L('Gap', 'Fark'))}</th><th scope="col">{t(L('Average', 'Ortalama'))}</th><th scope="col">{t(L('Top speed', 'En yüksek hız'))}</th><th scope="col">{t(L('Full throttle', 'Tam gaz'))}</th><th /></tr></thead>
        <tbody>{rows.map(({ p, s, full }) => (
          <tr key={p.no}>
            <th scope="row">{p.no}</th><td>{time(p.lap.time)}</td><td>{p.lap.time === best ? t(L('best', 'en iyi')) : delta(p.lap.time - best)}</td><td>{number(s.meanSpeed * vs, 0)} {vu}</td><td>{number(s.maxSpeed * vs, 0)} {vu}</td><td>{percent(full * 100)}</td>
            <td><Button size="s" variant="ghost" onClick={() => { view.value = clampView([p.lap.start - t0, p.lap.end - t0], whole, 0.4); }}>{t(L('Show', 'Göster'))}</Button>{onCompare && <Button size="s" variant="ghost" onClick={() => onCompare(p)}>{t(L('Compare', 'Karşılaştır'))}</Button>}</td>
          </tr>))}</tbody>
      </table>
    </section>
  );
}
function fullThrottle(p: Pick2): number {
  const k = p.run.k;
  const a = indexAt(k, p.lap.start), b = indexAt(k, p.lap.end);
  let n = 0;
  for (let i = a; i < b; i++) if (k.throttle[i] > 0.95) n++;
  return b > a ? n / (b - a) : 0;
}
