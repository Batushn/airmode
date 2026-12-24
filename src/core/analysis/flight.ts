// Analysis of flight recordings: speed, load, laps and where on the course time is won or lost.
import type { Recording } from '../types';

const G = 9.80665;

/** A recording in columns with everything derived from the path. Speeds in m/s. */
export interface Track {
  n: number; hz: number;
  t: Float64Array;
  x: Float32Array; y: Float32Array; z: Float32Array;
  speed: Float32Array;
  climb: Float32Array;
  /** Load in g, 1 in level flight */
  g: Float32Array;
  /** Distance flown since the start, m */
  dist: Float32Array;
  throttle: Float32Array; roll: Float32Array; pitch: Float32Array; yaw: Float32Array;
  /** 1 on the first sample after a reset or respawn */
  cut: Uint8Array;
}

export function track(rec: Pick<Recording, 'data' | 'hz' | 'stride'>): Track {
  const { data, stride } = rec;
  const n = Math.floor(data.length / stride);
  const col = (c: number): Float32Array => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = data[i * stride + c]; return o; };
  const t = new Float64Array(n);
  for (let i = 0; i < n; i++) t[i] = data[i * stride];
  const x = col(1), y = col(2), z = col(3);
  const cut = new Uint8Array(n);
  for (let i = 1; i < n; i++) {
    const dt = t[i] - t[i - 1];
    if (dt > 0.5 || dt <= 0 || Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1], z[i] - z[i - 1]) > 1 + 120 * dt) cut[i] = 1;
  }
  const speed = new Float32Array(n), climb = new Float32Array(n), g = new Float32Array(n), dist = new Float32Array(n);
  const h = 1 / rec.hz;
  // Local quadratic fits (Savitzky-Golay): files store millimetres, plain differences would turn that into noise.
  const piece = new Uint32Array(n);
  for (let i = 1; i < n; i++) piece[i] = piece[i - 1] + cut[i];
  const slope = (v: Float32Array, i: number, m: number): number => { let a = 0; let b = 0; for (let k = -m; k <= m; k++) { a += k * v[i + k]; b += k * k; } return a / b / h; };
  const bend = (v: Float32Array, i: number, m: number): number => {
    const mean = (m * (m + 1)) / 3;
    let a = 0; let b = 0;
    for (let k = -m; k <= m; k++) { const q = k * k - mean; a += q * v[i + k]; b += q * q; }
    return (2 * a) / b / (h * h);
  };
  const room = (i: number, want: number): number => { let m = 0; while (m < want && i - m - 1 >= 0 && i + m + 1 < n && piece[i - m - 1] === piece[i] && piece[i + m + 1] === piece[i]) m++; return m; };
  for (let i = 0; i < n; i++) {
    const m = room(i, 3);
    if (m > 0) {
      climb[i] = slope(y, i, m);
      speed[i] = Math.hypot(slope(x, i, m), climb[i], slope(z, i, m));
    }
    const m2 = room(i, 4);
    g[i] = m2 >= 2 ? Math.hypot(bend(x, i, m2), bend(y, i, m2) + G, bend(z, i, m2)) / G : NaN;
    if (i > 0) dist[i] = dist[i - 1] + (cut[i] ? 0 : Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1], z[i] - z[i - 1]));
  }
  // The ends of a piece take the value of the nearest sample with enough neighbours.
  for (let i = 0; i < n; i++) if (!room(i, 1)) { const j = i + 1 < n && piece[i + 1] === piece[i] ? i + 1 : i - 1; if (j >= 0 && j < n && piece[j] === piece[i]) { speed[i] = speed[j]; climb[i] = climb[j]; } }
  for (let i = 1; i < n; i++) if (Number.isNaN(g[i])) g[i] = piece[i] === piece[i - 1] ? g[i - 1] : NaN;
  for (let i = n - 2; i >= 0; i--) if (Number.isNaN(g[i])) g[i] = g[i + 1];
  for (let i = 0; i < n; i++) if (Number.isNaN(g[i])) g[i] = 1;
  return { n, hz: rec.hz, t, x, y, z, speed, climb, g, dist, throttle: col(8), roll: col(9), pitch: col(10), yaw: col(11), cut };
}

export interface TrackStats { duration: number; distance: number; maxSpeed: number; meanSpeed: number; maxHeight: number; maxG: number }
export function stats(k: Track, from = 0, to = k.n): TrackStats {
  let maxSpeed = 0, maxHeight = -Infinity, low = Infinity, maxG = 0;
  for (let i = from; i < to; i++) {
    if (k.speed[i] > maxSpeed) maxSpeed = k.speed[i];
    if (k.y[i] > maxHeight) maxHeight = k.y[i];
    if (k.y[i] < low) low = k.y[i];
    if (k.g[i] > maxG) maxG = k.g[i];
  }
  const duration = to > from ? k.t[to - 1] - k.t[from] : 0;
  const distance = to > from ? k.dist[to - 1] - k.dist[from] : 0;
  return { duration, distance, maxSpeed, meanSpeed: duration > 0 ? distance / duration : 0, maxHeight: maxHeight - low, maxG };
}

/** Index of the last sample at or before `time`. */
export function indexAt(k: Track, time: number): number {
  let a = 0;
  let b = k.n - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (k.t[m] <= time) a = m; else b = m; }
  return k.t[b] <= time ? b : a;
}

export interface Lap { start: number; end: number; time: number }
export interface GatePlane { pos: [number, number, number]; /** direction of flight */ dir: [number, number, number]; /** half of the larger side of the opening, m */ reach: number }

/** Times at which the path flies through a plane in its direction, close to its centre. */
export function crossings(k: Track, gate: GatePlane): number[] {
  const [px, py, pz] = gate.pos;
  const len = Math.hypot(...gate.dir) || 1;
  const [dx, dy, dz] = gate.dir.map((v) => v / len);
  const out: number[] = [];
  let prev = NaN;
  for (let i = 0; i < k.n; i++) {
    const ox = k.x[i] - px, oy = k.y[i] - py, oz = k.z[i] - pz;
    const d = ox * dx + oy * dy + oz * dz;
    if (i > 0 && !k.cut[i] && prev < 0 && d >= 0) {
      const f = prev / (prev - d);
      const cx = k.x[i - 1] + (k.x[i] - k.x[i - 1]) * f - px, cy = k.y[i - 1] + (k.y[i] - k.y[i - 1]) * f - py, cz = k.z[i - 1] + (k.z[i] - k.z[i - 1]) * f - pz;
      if (Math.hypot(cx, cy, cz) <= gate.reach) out.push(k.t[i - 1] + (k.t[i] - k.t[i - 1]) * f);
    }
    prev = d;
  }
  return out;
}

const toLaps = (times: number[], min: number): Lap[] => {
  const clean: number[] = [];
  for (const t of times) if (!clean.length || t - clean[clean.length - 1] >= min) clean.push(t);
  return clean.slice(1).map((end, i) => ({ start: clean[i], end, time: end - clean[i] }));
};

/** Laps through a known start gate. */
export const lapsByGate = (k: Track, gate: GatePlane, min = 3): Lap[] => toLaps(crossings(k, gate), min);

/** Laps from their durations, counted back from the end of the race. */
export function lapsByTimes(k: Track, laps: number[], end = k.t[k.n - 1]): Lap[] {
  const out: Lap[] = [];
  for (let i = laps.length - 1; i >= 0; i--) { out.unshift({ start: Math.max(k.t[0], end - laps[i]), end, time: laps[i] }); end -= laps[i]; }
  return out;
}

/** Finds laps without knowing the course: the place the path returns to most regularly in the same direction. */
export function findLaps(k: Track, min = 4): Lap[] {
  let best: Lap[] = [];
  let bestScore = 0;
  const step = Math.max(1, Math.round(k.hz * 0.25));
  const until = k.t[0] + (k.t[k.n - 1] - k.t[0]) * 0.5;
  for (let i = step; i < k.n - 1 && k.t[i] < until; i += step) {
    if (k.speed[i] < 2) continue;
    const dir: [number, number, number] = [k.x[i + 1] - k.x[i - 1], k.y[i + 1] - k.y[i - 1], k.z[i + 1] - k.z[i - 1]];
    const laps = toLaps(crossings(k, { pos: [k.x[i], k.y[i], k.z[i]], dir, reach: Math.max(2, Math.min(8, k.speed[i] * 0.3)) }), min);
    if (laps.length < 2) continue;
    const len = laps.map((l) => k.dist[indexAt(k, l.end)] - k.dist[indexAt(k, l.start)]);
    const mean = len.reduce((a, b) => a + b, 0) / len.length;
    const spread = Math.sqrt(len.reduce((a, b) => a + (b - mean) ** 2, 0) / len.length) / mean;
    if (spread > 0.12 || mean < 15) continue;
    // Longer explained distance first, then the anchor with the steadiest lap length
    const score = (mean * laps.length) / (k.dist[k.n - 1] || 1) - spread;
    if (score > bestScore + 0.01) { bestScore = score; best = laps; }
  }
  return best;
}

export interface LapDelta {
  /** Distance along the reference lap, m */
  dist: Float32Array;
  /** Seconds behind the reference at that place, negative is faster */
  delta: Float32Array;
  /** Speed of both at that place, m/s */
  refSpeed: Float32Array; speed: Float32Array;
  /** Time inside each lap at that place, s */
  refTime: Float32Array; time: Float32Array;
  /** Distance between both lines, m */
  apart: Float32Array;
}

/** Compares two laps place by place: for points along the reference lap the nearest moment of the other lap is looked up. */
export function lapDelta(ref: Track, a: Lap, other: Track, b: Lap, points = 240): LapDelta {
  const i0 = indexAt(ref, a.start);
  const i1 = Math.min(ref.n - 1, indexAt(ref, a.end) + 1);
  const j1 = Math.min(other.n - 1, indexAt(other, b.end) + 1);
  const at = (k: Track, v: ArrayLike<number>, time: number): number => { const i = Math.min(k.n - 2, indexAt(k, time)); const f = Math.max(0, Math.min(1, (time - k.t[i]) / (k.t[i + 1] - k.t[i]))); return v[i] + (v[i + 1] - v[i]) * f; };
  const d0 = at(ref, ref.dist, a.start);
  const total = at(ref, ref.dist, a.end) - d0;
  const mk = (): Float32Array => new Float32Array(points + 1);
  const out: LapDelta = { dist: mk(), delta: mk(), refSpeed: mk(), speed: mk(), refTime: mk(), time: mk(), apart: mk() };
  let i = i0;
  let j = indexAt(other, b.start);
  let tb = b.start;
  for (let p = 0; p <= points; p++) {
    const s = (total * p) / points;
    while (i < i1 - 1 && ref.dist[i + 1] - d0 < s) i++;
    const seg = ref.dist[i + 1] - ref.dist[i];
    const f = seg > 0 ? Math.max(0, Math.min(1, (s + d0 - ref.dist[i]) / seg)) : 0;
    const ta = p === 0 ? a.start : p === points ? a.end : ref.t[i] + (ref.t[i + 1] - ref.t[i]) * f;
    const x = at(ref, ref.x, ta), y = at(ref, ref.y, ta), z = at(ref, ref.z, ta);
    let gap = 0;
    if (p === points) { tb = b.end; gap = Math.hypot(at(other, other.x, tb) - x, at(other, other.y, tb) - y, at(other, other.z, tb) - z); } else if (p > 0) {
      // Only a stretch ahead is searched, so that a course may cross itself.
      const reach = (total / points) * 3 + 14;
      const from = other.dist[j];
      let best = Infinity;
      let bt = tb;
      let bj = j;
      for (let q = j; q < j1 && other.dist[q] - from < reach; q++) {
        const ux = other.x[q + 1] - other.x[q], uy = other.y[q + 1] - other.y[q], uz = other.z[q + 1] - other.z[q];
        const uu = ux * ux + uy * uy + uz * uz;
        const g = uu > 0 ? Math.max(0, Math.min(1, ((x - other.x[q]) * ux + (y - other.y[q]) * uy + (z - other.z[q]) * uz) / uu)) : 0;
        const time = other.t[q] + (other.t[q + 1] - other.t[q]) * g;
        if (time < tb) continue;
        const d = Math.hypot(other.x[q] + ux * g - x, other.y[q] + uy * g - y, other.z[q] + uz * g - z);
        if (d < best) { best = d; bt = time; bj = q; }
      }
      if (best < Infinity) { tb = Math.min(bt, b.end); j = bj; gap = best; }
    } else gap = Math.hypot(at(other, other.x, tb) - x, at(other, other.y, tb) - y, at(other, other.z, tb) - z);
    out.dist[p] = s;
    out.refTime[p] = ta - a.start;
    out.time[p] = tb - b.start;
    out.delta[p] = out.time[p] - out.refTime[p];
    out.refSpeed[p] = at(ref, ref.speed, ta);
    out.speed[p] = at(other, other.speed, tb);
    out.apart[p] = gap;
  }
  return out;
}

export interface LossZone { from: number; to: number; /** seconds lost, negative for won */ loss: number }
/** The stretches where most time was lost, at least `min` seconds each, largest first. */
export function lossZones(d: LapDelta, max = 3, min = 0.05): LossZone[] {
  const n = d.delta.length;
  const width = Math.max(4, Math.round(n / 12));
  const taken = new Uint8Array(n);
  const out: LossZone[] = [];
  while (out.length < max) {
    let best = min;
    let at = -1;
    for (let i = 0; i + width < n; i++) {
      if (taken[i] || taken[i + width]) continue;
      const loss = d.delta[i + width] - d.delta[i];
      if (loss > best) { best = loss; at = i; }
    }
    if (at < 0) break;
    taken.fill(1, Math.max(0, at - 1), at + width + 1);
    out.push({ from: d.dist[at], to: d.dist[at + width], loss: best });
  }
  return out;
}
