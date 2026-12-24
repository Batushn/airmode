// One-shot sounds, synthesised into sample buffers. Pure functions: same name and variant -> same samples, so they can be checked offline.
import type { SurfaceMaterial } from '../sim/gen';

export interface Rendered { left: Float32Array; right: Float32Array | null }

const TAU = Math.PI * 2;
type Rng = () => number;
const rng = (seed: number): Rng => {
  let a = (seed * 0x9e3779b1) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};
const buf = (fs: number, seconds: number): Float32Array => new Float32Array(Math.ceil(fs * seconds));

/** Adds a decaying partial. The first fraction of a millisecond is faded in, a real contact is never infinitely short. */
function ping(o: Float32Array, fs: number, at: number, f: number, amp: number, decay: number, bend = 0, attack = 0.0004): void {
  if (f > fs * 0.45) return;
  const s0 = Math.floor(at * fs), n = Math.min(o.length - s0, Math.floor(decay * 7 * fs));
  const rise = Math.max(1, attack * fs);
  if (bend === 0) {
    // Two-pole resonator: a decaying sine without any call per sample. The jingles need hundreds of partials.
    const w = (TAU * f) / fs, k = Math.exp(-1 / (decay * fs)), c = 2 * k * Math.cos(w), d = k * k;
    let y1 = 0, y2 = (-Math.sin(w) / k) * amp; // the two samples before the first one
    for (let i = 1; i < n; i++) { const y = c * y1 - d * y2; y2 = y1; y1 = y; o[s0 + i] += i < rise ? (y * i) / rise : y; }
    return;
  }
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / fs;
    ph += (f * (1 + bend * Math.exp(-t / (decay * 0.4)))) / fs;
    o[s0 + i] += Math.sin(ph * TAU) * amp * Math.exp(-t / decay) * Math.min(1, t / attack);
  }
}
/** Adds band-passed noise with an exponential envelope. */
function burst(o: Float32Array, fs: number, r: Rng, at: number, hz: number, q: number, amp: number, decay: number, attack = 0.0006, to = hz): void {
  const s0 = Math.floor(at * fs), n = Math.min(o.length - s0, Math.floor((attack + decay * 7) * fs));
  let a = 0, b = 0, g = 0, h = 0;
  const k = 1 / q;
  for (let i = 0; i < n; i++) {
    const t = i / fs;
    if (i % 32 === 0) { const f = hz + (to - hz) * Math.min(1, t / (decay * 3)); g = Math.tan((Math.PI * Math.min(f, fs * 0.45)) / fs); h = 1 / (1 + g * (g + k)); }
    const x = r() * 2 - 1, v3 = x - b, v1 = h * (a + g * v3), v2 = b + g * v1;
    a = 2 * v1 - a; b = 2 * v2 - b;
    o[s0 + i] += v1 * amp * (t < attack ? t / attack : Math.exp(-(t - attack) / decay));
  }
}
function normalize(o: Float32Array, peak: number): Float32Array {
  let m = 1e-9;
  for (const v of o) m = Math.max(m, Math.abs(v));
  const g = peak / m, tail = Math.floor(o.length * 0.25);
  for (let i = 0; i < o.length; i++) o[i] *= g;
  for (let i = 0; i < tail; i++) o[o.length - 1 - i] *= i / tail;
  return o;
}

// ───────────────────────── Impacts

/** How a surface answers to a hit. Materials that sound the same share a recipe. */
export type SurfaceSound = 'soil' | 'sand' | 'snow' | 'stone' | 'metal' | 'wood' | 'glass' | 'plastic' | 'cloth' | 'foliage';
export const SURFACE_SOUND: Record<SurfaceMaterial, SurfaceSound> = {
  default: 'stone', grass: 'soil', dirt: 'soil', sand: 'sand', snow: 'snow', rock: 'stone', concrete: 'stone', asphalt: 'stone', brick: 'stone', metal: 'metal', wood: 'wood', glass: 'glass',
  plastic: 'plastic', fabric: 'cloth', rubber: 'cloth', foliage: 'foliage', ice: 'glass', foam: 'cloth', white: 'stone', emissive: 'plastic',
};

/** The drone itself: carbon plates, screws, props and the battery. `heavy` is a crash with several contacts, otherwise one tick. */
function body(fs: number, seed: number, heavy: boolean): Rendered {
  const r = rng(seed), o = buf(fs, heavy ? 0.75 : 0.22);
  const clack = (at: number, a: number): void => {
    const f = 900 + r() * 500;
    for (const [m, g, d] of [[1, 0.8, 0.013], [1.83, 1, 0.009], [2.92, 0.8, 0.007], [4.6, 0.5, 0.004], [6.9, 0.3, 0.003]]) ping(o, fs, at, f * m * (0.95 + r() * 0.1), a * g * 0.5, d);
    burst(o, fs, r, at, 4200, 0.8, a * 0.7, 0.004);
  };
  if (!heavy) { clack(0, 1); clack(0.012 + r() * 0.03, 0.35); return { left: normalize(o, 0.8), right: null }; }
  // Battery and frame weight.
  ping(o, fs, 0, 118, 1.5, 0.035, 0.7, 0.002);
  burst(o, fs, r, 0, 260, 0.7, 2.2, 0.03);
  let t = 0, a = 1;
  while (t < 0.45 && a > 0.05) { clack(t, a); t += 0.014 + r() * 0.075; a *= 0.62 + r() * 0.3; }
  // Props slapping the ground while they stop.
  for (let i = 0; i < 9; i++) burst(o, fs, r, 0.01 + i * (0.011 + i * 0.0022), 2300 + r() * 1500, 2.5, 0.55 * Math.pow(0.8, i), 0.006);
  return { left: normalize(o, 0.9), right: null };
}

function surface(kind: SurfaceSound, fs: number, seed: number): Rendered {
  const r = rng(seed * 31 + 7), v = 0.93 + r() * 0.14;
  const long: Partial<Record<SurfaceSound, number>> = { metal: 1.5, glass: 1.0, foliage: 0.7, sand: 0.5, snow: 0.5, soil: 0.45 };
  const o = buf(fs, long[kind] ?? 0.4);
  const crumbs = (n: number, from: number, span: number, hz: number, amp: number): void => { for (let i = 0; i < n; i++) { const t = from + Math.pow(r(), 1.6) * span; burst(o, fs, r, t, hz * (0.6 + r() * 0.9), 1.6, amp * (1 - t / (from + span)) * r(), 0.002 + r() * 0.004); } };
  switch (kind) {
    case 'soil': ping(o, fs, 0, 82 * v, 1.6, 0.045, 0.8, 0.004); burst(o, fs, r, 0, 210, 0.7, 2.4, 0.035, 0.003); burst(o, fs, r, 0.004, 2600, 0.5, 0.35, 0.06, 0.008); crumbs(14, 0.02, 0.3, 2800, 0.22); break;
    case 'sand': ping(o, fs, 0, 74 * v, 1, 0.035, 0.6, 0.005); burst(o, fs, r, 0, 420, 0.5, 1.3, 0.045, 0.004); burst(o, fs, r, 0.006, 5200, 0.5, 0.6, 0.1, 0.02, 3000); break;
    case 'snow': burst(o, fs, r, 0, 190, 0.6, 1.8, 0.05, 0.006); burst(o, fs, r, 0, 1700, 0.5, 0.6, 0.07, 0.012, 700); crumbs(26, 0.01, 0.22, 3400, 0.12); break;
    case 'stone': burst(o, fs, r, 0, 3300, 0.6, 1.6, 0.007); ping(o, fs, 0, 340 * v, 0.7, 0.012); ping(o, fs, 0, 1180 * v, 0.4, 0.009); burst(o, fs, r, 0.001, 700, 0.8, 0.9, 0.018); crumbs(10, 0.02, 0.22, 5200, 0.3); break;
    case 'metal': {
      // Free plate modes: dense, inharmonic, the high ones die first.
      const f = 236 * v;
      [1, 1.59, 2.14, 2.92, 3.6, 4.41, 5.86, 7.32, 9.1, 11.7].forEach((m, i) => ping(o, fs, 0, f * m * (0.985 + r() * 0.03), 0.75 * Math.pow(0.86, i) * (0.6 + r() * 0.5), 0.34 / (1 + i * 0.42)));
      burst(o, fs, r, 0, 4300, 0.6, 1.3, 0.006); break;
    }
    case 'wood': [1, 2.57, 4.4, 6.3].forEach((m, i) => ping(o, fs, 0, 225 * v * m, 1.1 * Math.pow(0.6, i), 0.03 / (1 + i * 0.6), 0.05)); burst(o, fs, r, 0, 1500, 0.8, 1.1, 0.009); burst(o, fs, r, 0, 420, 1.2, 1, 0.022); break;
    case 'glass': [1, 2.32, 4.25, 6.63, 9.38].forEach((m, i) => ping(o, fs, 0, 1240 * v * m * 0.9, 0.7 * Math.pow(0.75, i), 0.19 / (1 + i * 0.7))); burst(o, fs, r, 0, 6500, 0.7, 1.1, 0.004); break;
    case 'plastic': [1, 1.72, 2.8, 4.3].forEach((m, i) => ping(o, fs, 0, 410 * v * m, 0.8 * Math.pow(0.7, i), 0.021 / (1 + i * 0.4))); burst(o, fs, r, 0, 2400, 0.8, 1, 0.008); break;
    case 'cloth': ping(o, fs, 0, 96 * v, 1.3, 0.04, 0.5, 0.005); burst(o, fs, r, 0, 330, 0.8, 1.5, 0.032, 0.004); burst(o, fs, r, 0.002, 1900, 0.6, 0.25, 0.03, 0.006); break;
    case 'foliage': for (let i = 0; i < 42; i++) { const t = Math.pow(r(), 1.5) * 0.5; burst(o, fs, r, t, 2400 + r() * 5200, 1.2, 0.6 * (1 - t / 0.55) * (0.3 + r()), 0.003 + r() * 0.012, 0.001 + r() * 0.004); } burst(o, fs, r, 0, 3400, 0.5, 0.4, 0.12, 0.02); ping(o, fs, 0.01, 180 * v, 0.35, 0.02); break;
  }
  return { left: normalize(o, 0.85), right: null };
}

/** Loop for sliding over a surface: grains whose density and colour come from the material. Seamless. */
function scrape(kind: SurfaceSound, fs: number): Rendered {
  const n = Math.floor(fs * 1.4), tail = Math.floor(fs * 0.25), o = new Float32Array(n + tail), r = rng(91 + kind.length * 13);
  const p = ({ soil: [1500, 0.5, 240, 0.006], sand: [3600, 0.5, 420, 0.004], snow: [1300, 0.45, 260, 0.009], stone: [3000, 0.8, 330, 0.003], metal: [3900, 2.6, 300, 0.006], wood: [1300, 1.1, 240, 0.006], glass: [4600, 3.5, 190, 0.006], plastic: [1900, 1.3, 260, 0.004], cloth: [900, 0.5, 210, 0.01], foliage: [4300, 0.6, 190, 0.011] } as const)[kind];
  for (let i = 0, count = Math.floor(p[2] * 1.4); i < count; i++) burst(o, fs, r, r() * 1.4, p[0] * (0.55 + r() * 0.9), p[1], 0.2 + r() * r(), p[3] * (0.5 + r()));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = o[i] + (i < tail ? o[n + i] : 0);
  let m = 0;
  for (const v of out) m = Math.max(m, Math.abs(v));
  for (let i = 0; i < n; i++) out[i] *= 0.7 / m;
  return { left: out, right: null };
}

function splash(fs: number): Rendered {
  const l = buf(fs, 1.8), q = buf(fs, 1.8), r = rng(5);
  for (const o of [l, q]) {
    ping(o, fs, 0, 95, 1.1, 0.07, 0.9, 0.004);
    burst(o, fs, r, 0, 900, 0.5, 1.5, 0.1, 0.004, 2600);
    burst(o, fs, r, 0.05, 3600, 0.5, 0.8, 0.28, 0.06, 2200);
    // Air bubbles rise in pitch as they shrink, drops fall back later.
    for (let i = 0; i < 26; i++) { const t = 0.06 + Math.pow(r(), 1.3) * 1.2, f = 420 + r() * 1300; ping(o, fs, t, f, 0.3 * (1.4 - t) * r(), 0.012 + r() * 0.03, -0.35, 0.002); }
  }
  return { left: normalize(l, 0.9), right: normalize(q, 0.9) };
}

// ───────────────────────── Tones

/** Mallet-like tone: soft attack, partials of a tuned bar, a little detuning between the channels. */
function mallet(l: Float32Array, q: Float32Array, fs: number, at: number, f: number, amp: number, decay: number, bright = 0.5): void {
  for (const [o, d] of [[l, 1], [q, 1.0018]] as const) {
    ping(o, fs, at, f * d, amp, decay, 0, 0.002);
    ping(o, fs, at, f * 2 * d, amp * 0.22 * bright, decay * 0.55, 0, 0.002);
    ping(o, fs, at, f * 3.98 * d, amp * 0.3 * bright, decay * 0.22, 0, 0.001);
    ping(o, fs, at, f * 9.1 * d, amp * 0.08 * bright, decay * 0.05, 0, 0.001);
  }
}
/** Sustained soft chord tone for the jingles. */
function pad(l: Float32Array, q: Float32Array, fs: number, at: number, f: number, amp: number, dur: number): void {
  const s0 = Math.floor(at * fs), n = Math.min(l.length - s0, Math.floor(dur * fs));
  for (const [o, detune, phase] of [[l, 0.9985, 0], [q, 1.0015, 0.4]] as const) for (let h = 1; h <= 5; h++) {
    const w = (TAU * f * h * detune) / fs, cw = Math.cos(w), sw = Math.sin(w), k = Math.exp((-h * 0.7) / fs);
    let x = Math.cos(phase), y = Math.sin(phase), a = amp / (h * h);
    for (let i = 0; i < n; i++) {
      const t = i / fs, e = (t < 0.06 ? t / 0.06 : 1) * Math.min(1, (dur - t) / (dur * 0.6));
      o[s0 + i] += y * a * e;
      a *= k;
      const nx = x * cw - y * sw; y = x * sw + y * cw; x = nx;
    }
  }
}
/** Early reflections and a short tail, so that the tones do not sound like a pocket calculator. */
function room(l: Float32Array, q: Float32Array, fs: number, wet: number): void {
  const taps: [number, number][] = [[0.031, 0.5], [0.047, 0.4], [0.071, 0.32], [0.103, 0.24], [0.149, 0.17], [0.211, 0.11]];
  const a = l.slice(), b = q.slice();
  taps.forEach(([t, g], k) => { const d = Math.floor(t * fs); for (let i = d; i < l.length; i++) { l[i] += (k % 2 ? a : b)[i - d] * g * wet; q[i] += (k % 2 ? b : a)[i - d] * g * wet; } });
}
const note = (semi: number, base = 440): number => base * Math.pow(2, semi / 12);
function tones(fs: number, seconds: number, wet: number, peak: number, fn: (l: Float32Array, r: Float32Array) => void): Rendered {
  const l = buf(fs, seconds), r = buf(fs, seconds);
  fn(l, r);
  room(l, r, fs, wet);
  let m = 1e-9;
  for (let i = 0; i < l.length; i++) m = Math.max(m, Math.abs(l[i]), Math.abs(r[i]));
  // Ring out instead of being cut.
  const g = peak / m, tail = l.length * 0.4;
  for (let i = 0; i < l.length; i++) { const f = Math.min(1, (l.length - i) / tail) ** 1.5; l[i] *= g * f; r[i] *= g * f; }
  return { left: l, right: r };
}

/** Piezo buzzer: square wave through the resonance of the disc. Segments are [frequency, seconds], 0 Hz is a pause. */
function piezo(fs: number, seq: [number, number][], motor = false): Rendered {
  const o = buf(fs, seq.reduce((s, [, d]) => s + d, 0) + 0.05);
  let at = 0;
  for (const [f, d] of seq) {
    const s0 = Math.floor(at * fs), n = Math.floor(d * fs);
    if (f > 0) for (let i = 0; i < n; i++) {
      const t = i / fs, e = Math.min(1, t / 0.003, (d - t) / 0.004);
      let v = 0;
      // Band-limited square. Beeping motors are softer and have a little of the winding hum below.
      for (let h = 1; h * f < fs * 0.42 && h < 16; h += 2) v += Math.sin(TAU * f * h * t) / (motor ? h * h : h / (1 + Math.pow((h * f) / 4200, 2) * 0.12));
      if (motor) v += 0.25 * Math.sin(TAU * f * 0.5 * t) + 0.3 * Math.sin(TAU * f * 2 * t);
      o[s0 + i] = v * e;
    }
    at += d;
  }
  let m = 1e-9;
  for (const v of o) m = Math.max(m, Math.abs(v));
  for (let i = 0; i < o.length; i++) o[i] *= 0.7 / m;
  return { left: o, right: null };
}

export const SOUNDS = [
  'click', 'hover', 'back', 'confirm', 'error', 'gate', 'gate_fast', 'gate_slow', 'countdown', 'go', 'lap', 'lap_best', 'miss', 'medal_none', 'medal_bronze', 'medal_silver', 'medal_gold', 'medal_author',
  'trick', 'step', 'lesson', 'fail', 'esc_start', 'arm', 'disarm', 'low_battery', 'land_now', 'lost_model', 'splash', 'prop_tick', 'prop_break', 'motor_burn', 'reset', 'shutter',
] as const;
export type SurfaceVariant = 0 | 1;
export type SoundName = (typeof SOUNDS)[number] | `body_light_${0 | 1 | 2}` | `body_heavy_${0 | 1 | 2}` | `hit_${SurfaceSound}_${SurfaceVariant}` | `scrape_${SurfaceSound}`;

/** Everything the game may need, most urgent first. */
export function allSounds(): SoundName[] {
  const kinds = [...new Set(Object.values(SURFACE_SOUND))];
  return [
    ...SOUNDS.slice(0, 10), ...([0, 1, 2] as const).flatMap((i): SoundName[] => [`body_light_${i}`, `body_heavy_${i}`]),
    ...kinds.flatMap((k): SoundName[] => [`hit_${k}_0`, `hit_${k}_1`]), ...SOUNDS.slice(10), ...kinds.map((k): SoundName => `scrape_${k}`),
  ];
}

const jingle = (fs: number, seconds: number, seq: [semi: number, at: number, amp: number][], chord: number[], at: number, bright: number): Rendered =>
  tones(fs, seconds, 0.7, 0.75, (l, r) => {
    for (const [s, t, a] of seq) mallet(l, r, fs, t, note(s, 523.25), a, 0.45, bright);
    for (const s of chord) { pad(l, r, fs, at, note(s, 261.63), 0.3, seconds - at - 0.1); mallet(l, r, fs, at + 0.012 * chord.indexOf(s), note(s, 523.25), 0.55, 0.9, bright); }
  });

export function renderSound(name: string, fs: number): Rendered | null {
  const m = /^(body_light|body_heavy|hit|scrape)_(?:([a-z]+)_?)?(\d)?$/.exec(name);
  if (m) {
    const seed = Number(m[3] ?? 0) + 1;
    if (m[1] === 'body_light' || m[1] === 'body_heavy') return body(fs, seed, m[1] === 'body_heavy');
    return m[1] === 'hit' ? surface(m[2] as SurfaceSound, fs, seed) : scrape(m[2] as SurfaceSound, fs);
  }
  switch (name as (typeof SOUNDS)[number]) {
    // The interface: short, dry, more touch than tone.
    case 'click': return tones(fs, 0.09, 0.15, 0.5, (l, r) => { for (const o of [l, r]) { ping(o, fs, 0, 1750, 0.6, 0.006, 0.25); ping(o, fs, 0, 620, 0.5, 0.012, 0.3); burst(o, fs, rng(2), 0, 5200, 1, 0.25, 0.002); } });
    case 'hover': return tones(fs, 0.05, 0, 0.22, (l, r) => { for (const o of [l, r]) { ping(o, fs, 0, 2400, 0.5, 0.005, 0.1); burst(o, fs, rng(3), 0, 7000, 1, 0.1, 0.0015); } });
    case 'back': return tones(fs, 0.14, 0.2, 0.45, (l, r) => { for (const o of [l, r]) { ping(o, fs, 0, 820, 0.6, 0.012, 0.2); ping(o, fs, 0.045, 560, 0.6, 0.018, 0.15); } });
    case 'confirm': return tones(fs, 0.4, 0.4, 0.5, (l, r) => { mallet(l, r, fs, 0, note(3), 0.6, 0.07, 0.7); mallet(l, r, fs, 0.07, note(10), 0.7, 0.13, 0.7); });
    case 'error': return tones(fs, 0.3, 0.2, 0.5, (l, r) => { for (const o of [l, r]) for (const t of [0, 0.1]) { ping(o, fs, t, 233, 0.8, 0.035, 0.05, 0.003); ping(o, fs, t, 247, 0.6, 0.035, 0.05, 0.003); ping(o, fs, t, 700, 0.2, 0.012); } });
    case 'gate': return tones(fs, 0.8, 0.45, 0.6, (l, r) => { mallet(l, r, fs, 0, 659.25, 0.9, 0.16, 0.8); });
    case 'gate_fast': return tones(fs, 0.9, 0.5, 0.6, (l, r) => { mallet(l, r, fs, 0, 659.25, 0.8, 0.13, 0.8); mallet(l, r, fs, 0.075, note(7, 659.25), 0.75, 0.2, 1); });
    case 'gate_slow': return tones(fs, 0.8, 0.4, 0.55, (l, r) => { mallet(l, r, fs, 0, 659.25, 0.8, 0.12, 0.5); mallet(l, r, fs, 0.085, note(-5, 659.25), 0.6, 0.16, 0.3); });
    case 'countdown': return tones(fs, 0.32, 0.25, 0.7, (l, r) => { for (const o of [l, r]) for (const h of [1, 2, 3]) ping(o, fs, 0, 587.3 * h, 0.8 / h / h, 0.05, 0, 0.003); });
    case 'go': return tones(fs, 0.9, 0.4, 0.8, (l, r) => { for (const o of [l, r]) for (const h of [1, 1.5, 2, 3, 4]) ping(o, fs, 0, 1174.7 * h * (o === l ? 1 : 1.002), 0.8 / h / h, 0.17, 0, 0.003); });
    case 'lap': return tones(fs, 1.1, 0.5, 0.65, (l, r) => { mallet(l, r, fs, 0, note(0, 783.99), 0.8, 0.2, 0.7); mallet(l, r, fs, 0.11, note(5, 783.99), 0.9, 0.3, 0.7); });
    case 'lap_best': return tones(fs, 1.5, 0.6, 0.7, (l, r) => { [0, 4, 7, 12, 16].forEach((s, i) => mallet(l, r, fs, i * 0.065, note(s, 783.99), 0.75, 0.26 + i * 0.05, 0.9)); });
    case 'miss': return tones(fs, 0.5, 0.2, 0.55, (l, r) => { for (const o of [l, r]) { for (const h of [1, 2, 3, 5]) { ping(o, fs, 0, 164.8 * h, 0.7 / h, 0.07, 0.02, 0.004); ping(o, fs, 0.14, 130.8 * h, 0.7 / h, 0.1, 0.02, 0.004); } } });
    case 'medal_none': return jingle(fs, 1.4, [[0, 0, 0.7], [-5, 0.16, 0.6]], [-12, -5], 0.32, 0.3);
    case 'medal_bronze': return jingle(fs, 1.9, [[0, 0, 0.7], [4, 0.13, 0.7]], [0, 4, 7], 0.28, 0.4);
    case 'medal_silver': return jingle(fs, 2.2, [[0, 0, 0.7], [4, 0.12, 0.7], [7, 0.24, 0.7]], [0, 4, 7, 12], 0.4, 0.6);
    case 'medal_gold': return jingle(fs, 2.8, [[0, 0, 0.7], [4, 0.11, 0.7], [7, 0.22, 0.75], [12, 0.33, 0.8], [7, 0.5, 0.6]], [0, 7, 12, 16], 0.62, 0.85);
    case 'medal_author': return jingle(fs, 3.4, [[0, 0, 0.7], [7, 0.1, 0.7], [12, 0.2, 0.75], [16, 0.3, 0.8], [14, 0.46, 0.65], [16, 0.56, 0.7], [19, 0.66, 0.85]], [-5, 7, 11, 14, 19], 0.86, 1);
    case 'trick': return tones(fs, 0.6, 0.5, 0.5, (l, r) => { [7, 12, 19].forEach((s, i) => mallet(l, r, fs, i * 0.035, note(s, 880), 0.5, 0.11, 1)); });
    case 'step': return tones(fs, 0.7, 0.4, 0.55, (l, r) => { mallet(l, r, fs, 0, note(0, 698.46), 0.7, 0.13, 0.5); mallet(l, r, fs, 0.09, note(7, 698.46), 0.8, 0.2, 0.5); });
    case 'lesson': return jingle(fs, 2.2, [[-5, 0, 0.6], [0, 0.12, 0.7], [4, 0.24, 0.7]], [-5, 4, 7, 12], 0.4, 0.7);
    case 'fail': return tones(fs, 0.8, 0.3, 0.5, (l, r) => { [0, -3, -7].forEach((s, i) => mallet(l, r, fs, i * 0.12, note(s, 392), 0.7, 0.14, 0.2)); });
    // Power-up of the speed controllers: three rising tones when the battery is plugged in, then two when the signal is there.
    case 'esc_start': return piezo(fs, [[1046, 0.13], [0, 0.03], [1318, 0.13], [0, 0.03], [1568, 0.17], [0, 0.45], [1046, 0.16], [0, 0.05], [1568, 0.32]], true);
    case 'arm': return piezo(fs, [[2730, 0.08], [0, 0.04], [2730, 0.16]]);
    case 'disarm': return piezo(fs, [[2730, 0.05], [0, 0.05], [2730, 0.05]]);
    case 'low_battery': return piezo(fs, [[2730, 0.1], [0, 0.1], [2730, 0.1], [0, 0.1], [2730, 0.1]]);
    case 'land_now': return piezo(fs, [[2730, 0.06], [0, 0.04], [2730, 0.06], [0, 0.04], [2730, 0.06], [0, 0.04], [2730, 0.06], [0, 0.04], [2730, 0.06]]);
    case 'lost_model': return piezo(fs, [[2730, 0.18], [0, 0.07], [2350, 0.18], [0, 0.07], [2730, 0.18]]);
    case 'splash': return splash(fs);
    case 'prop_tick': { const o = buf(fs, 0.09), r = rng(17); burst(o, fs, r, 0, 3800, 1.2, 1, 0.005); ping(o, fs, 0, 2100, 0.8, 0.006); ping(o, fs, 0, 880, 0.5, 0.01); burst(o, fs, r, 0.007, 5200, 1.2, 0.5, 0.004); return { left: normalize(o, 0.75), right: null }; }
    case 'prop_break': { const o = buf(fs, 0.4), r = rng(23); burst(o, fs, r, 0, 5200, 0.7, 1.4, 0.006); for (const f of [1450, 2320, 3710, 5100]) ping(o, fs, 0, f, 0.7, 0.012); for (let i = 0; i < 7; i++) burst(o, fs, r, 0.02 + r() * 0.24, 2600 + r() * 4000, 2, 0.5 * r(), 0.005); return { left: normalize(o, 0.85), right: null }; }
    case 'motor_burn': { const o = buf(fs, 1.5), r = rng(29); burst(o, fs, r, 0, 6200, 0.6, 0.6, 0.3, 0.08, 2600); for (let i = 0; i < 30; i++) burst(o, fs, r, r() * 1.0, 3000 + r() * 5000, 2, 0.8 * r(), 0.002); return { left: normalize(o, 0.6), right: null }; }
    case 'reset': return tones(fs, 0.45, 0.3, 0.35, (l, r) => { burst(l, fs, rng(41), 0, 500, 0.8, 1, 0.06, 0.1, 3800); burst(r, fs, rng(43), 0, 560, 0.8, 1, 0.06, 0.1, 4200); });
    case 'shutter': { const o = buf(fs, 0.2), r = rng(47); for (const t of [0, 0.07]) { burst(o, fs, r, t, 3400, 1, 1, 0.006); ping(o, fs, t, 950, 0.6, 0.008); burst(o, fs, r, t + 0.012, 1800, 1, 0.5, 0.01); } return { left: normalize(o, 0.5), right: null }; }
    default: return null;
  }
}
