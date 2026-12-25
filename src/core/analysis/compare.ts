// Two logs side by side: time offset between recordings of the same flying, and which one has the better tune.
import type { L10n } from '../types';
import { AXES, type Axis, type Channel, type FlightLog } from './log';
import { nextPow2, plan } from './fft';
import type { Report } from './report';

const COMMON_HZ = 200;

function resampled(log: FlightLog, axis: Axis): Float32Array | null {
  const x = log.ch[`sp_${AXES[axis]}` as Channel];
  if (!x) return null;
  const step = log.hz / COMMON_HZ;
  const out = new Float32Array(Math.floor(log.n / step));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * step);
    const b = Math.max(a + 1, Math.floor((i + 1) * step));
    let s = 0;
    for (let k = a; k < b; k++) s += x[k];
    out[i] = s / (b - a);
  }
  return out;
}

/** Seconds to add to the time of `b` to lay it over `a`, from the setpoints of all axes. `r` is the correlation there, 1 for the same flight. */
export function align(a: FlightLog, b: FlightLog): { offset: number; r: number } {
  const xs: [Float32Array, Float32Array][] = [];
  for (const k of [0, 1, 2] as const) { const x = resampled(a, k); const y = resampled(b, k); if (x && y) xs.push([x, y]); }
  if (!xs.length) return { offset: 0, r: 0 };
  const na = xs[0][0].length;
  const nb = xs[0][1].length;
  const size = nextPow2(na + nb);
  const fft = plan(size);
  const cr = new Float64Array(size);
  const ci = new Float64Array(size);
  let ea = 0;
  let eb = 0;
  const pa = new Float64Array(na + 1);
  const pb = new Float64Array(nb + 1);
  for (const [x, y] of xs) {
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    re.set(x); im.set(y);
    for (let i = 0; i < na; i++) { ea += x[i] ** 2; pa[i + 1] += x[i] ** 2; }
    for (let i = 0; i < nb; i++) { eb += y[i] ** 2; pb[i + 1] += y[i] ** 2; }
    fft.forward(re, im);
    for (let k = 0; k < size; k++) {
      const m = (size - k) % size;
      const xr = (re[k] + re[m]) / 2, xi = (im[k] - im[m]) / 2, yr = (im[k] + im[m]) / 2, yi = (re[m] - re[k]) / 2;
      cr[k] += xr * yr + xi * yi;
      ci[k] += xr * yi - xi * yr;
    }
  }
  if (!(ea > 0) || !(eb > 0)) return { offset: 0, r: 0 };
  for (let i = 0; i < na; i++) pa[i + 1] += pa[i];
  for (let i = 0; i < nb; i++) pb[i + 1] += pb[i];
  fft.inverse(cr, ci);
  // Correlation inside the overlap only, so that a short cut out of a long flight still scores 1. Tiny overlaps do not count.
  const need = Math.min(na, nb) * 0.35;
  let best = 0;
  let r = -1;
  for (let l = -(na - 1); l < nb; l++) {
    const a0 = Math.max(0, -l);
    const a1 = Math.min(na, nb - l);
    if (a1 - a0 < need) continue;
    const e = Math.sqrt((pa[a1] - pa[a0]) * (pb[a1 + l] - pb[a0 + l]));
    if (e < 0.1 * Math.sqrt(ea * eb)) continue;
    const v = cr[(l + size) % size] / e;
    if (v > r) { r = v; best = l; }
  }
  const at = (l: number): number => cr[(l + size) % size];
  const [p, q, s] = [at(best - 1), at(best), at(best + 1)];
  const d = p - 2 * q + s;
  const off = d < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (p - s)) / d)) : 0;
  return { offset: r > 0 ? -(best + off) / COMMON_HZ : 0, r: Math.max(0, r) };
}

export interface Row {
  id: string; label: L10n; unit: string; digits: number;
  a: number | null; b: number | null;
  /** Which log is better in this line, 0 for no real difference */
  winner: 'a' | 'b' | null;
}
/** The numbers of two reports line by line. For most of them smaller is better. */
export function compareReports(a: Report, b: Report | null, axis: Axis): Row[] {
  const rows: Row[] = [];
  const add = (id: string, label: L10n, unit: string, digits: number, get: (r: Report) => number | null | undefined, better: 'low' | 'high' | 'none', dead = 0.06): void => {
    const va = get(a) ?? null;
    const vb = b ? get(b) ?? null : null;
    if (va === null && vb === null) return;
    let winner: Row['winner'] = null;
    if (va !== null && vb !== null && better !== 'none' && Math.abs(va - vb) > dead * Math.max(Math.abs(va), Math.abs(vb)) + 0.5 * 10 ** -digits) winner = va < vb === (better === 'low') ? 'a' : 'b';
    rows.push({ id, label, unit, digits, a: va, b: vb, winner });
  };
  const ax = (r: Report) => r.axes[axis];
  add('latency', { en: 'Behind the stick', tr: 'Stickin gerisinde' }, 'ms', 1, (r) => ax(r).step?.flick.latencyMs, 'low');
  add('rise', { en: 'Rise time', tr: 'Yükselme süresi' }, 'ms', 1, (r) => ax(r).step?.flick.riseMs, 'low');
  add('overshoot', { en: 'Overshoot', tr: 'Aşım' }, '%', 1, (r) => ax(r).step?.flick.overshoot, 'low', 0.1);
  add('settle', { en: 'Settling time', tr: 'Oturma süresi' }, 'ms', 0, (r) => ax(r).step?.flick.settleMs, 'low', 0.1);
  add('tracking', { en: 'Tracking error', tr: 'Takip hatası' }, 'deg/s', 1, (r) => ax(r).tracking, 'low', 0.1);
  add('wash', { en: 'Shaking in propwash', tr: 'Propwash sallantısı' }, 'deg/s', 1, (r) => (r.propwash === null ? null : ax(r).propwash.rms), 'low', 0.1);
  add('noise', { en: 'Noise after the filters', tr: 'Filtre sonrası gürültü' }, 'deg/s', 1, (r) => ax(r).noiseFiltered, 'low', 0.1);
  add('dnoise', { en: 'D term noise', tr: 'D terimi gürültüsü' }, '%', 1, (r) => (axis === 2 ? null : ax(r).dNoise), 'low', 0.1);
  add('delay', { en: 'Filter delay', tr: 'Filtre gecikmesi' }, 'ms', 2, (r) => ax(r).filterDelayMs, 'low');
  add('sat', { en: 'Motors at the limit', tr: 'Sınırda motor' }, '%', 1, (r) => (r.motors ? r.motors.high * 100 : null), 'low', 0.1);
  return rows;
}
