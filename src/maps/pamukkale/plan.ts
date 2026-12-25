// The ground and the plan of Pamukkale and Hierapolis. x runs east, z south, metres; the lake below the travertine has its surface at 0.
//
// Where the numbers come from:
// - Outline of the travertine, path with its pools, lake with the island, antique pool, museum in the baths, theatre, Frontinus Gate, North Byzantine Gate, necropolis, village: OpenStreetMap
//   (openstreetmap.org, 29.105..29.140 E, 37.905..37.940 N).
// - Drop: lake 270 m, edge of the plateau 363 m above the sea, theatre 380 to 405 m (SRTM through api.opentopodata.org): 80 m of the real 90 m here. Steps 1 to 6 m high with half round
//   basins behind them, springs of 35 degrees with 250 litres a second (UNESCO datasheet, yichuans.github.io/datasheet/output/site/hierapolis-pamukkale).
// - Theatre: cavea 103 m wide, 23 and 27 rows with a walkway of 2.65 m between them, orchestra 21.65 m, stage 40 m long, front of the stage 3.25 m high, five doors, the middle three between
//   curved podia (ancienttheatrearchive.com/theatre/hieropolis-modern-pamukkale-turkey). State of today: lower order of columns set up again.
// - Frontinus Gate: three arches, 14 m wide, a round tower on each side, 84 or 86 AD; street 13.5 to 14 m wide (en.wikipedia.org/wiki/Hierapolis). Heights from photographs with people in them.
// - Necropolis: about 1200 tombs over 2 km, sarcophagi, house tombs, tumuli (same source).
// Moved or simplified: the distances on the plateau shrink to between a third and a half (gate 900 m north of the pools in reality, theatre 600 m east), directions stay. The length and the direction
// of the street between the two gates are real. The bowl of the slope is smaller than the real one and has more full basins than the rationed water allows today. Temple of Apollo, Plutonium, agora,
// cathedral and the martyrium of Philip are walls and fallen blocks only. The arrangement of the single basins is invented.
import { deflateSync } from 'fflate';
import type { TerrainOp, Vec3 } from '../../core/types';

export type XZ = [x: number, z: number];
export const SIZE = 1000, N = 1025, DEG = Math.PI / 180;
export const facing = (dx: number, dz: number): number => Math.atan2(-dx, -dz) / DEG;

export const LAKE = { x: -150, z: 222, rx: 60, rz: 49 } as const;
/** Middle of the bowl: the steps run around it. */
export const BOWL: XZ = [-150, 215];
export const TOP = 80;
export const THEATRE: XZ = [250, -100], THEATRE_Y = 91;
export const GATE: XZ = [-150, -250], SOUTH_GATE: XZ = [-55, -107], STREET_Y = 85;
/** The street runs from the southern gate to the Frontinus Gate. */
export const STREET_LEN = Math.hypot(GATE[0] - SOUTH_GATE[0], GATE[1] - SOUTH_GATE[1]);
export const NORTH: XZ = [(GATE[0] - SOUTH_GATE[0]) / STREET_LEN, (GATE[1] - SOUTH_GATE[1]) / STREET_LEN];
/** Yaw that turns local -Z up the street, towards the Frontinus Gate. */
export const STREET_YAW = facing(...NORTH);
/** `s` metres up the street from the southern gate, `off` metres to the right (east). */
export const street = (s: number, off = 0): XZ => [SOUTH_GATE[0] + NORTH[0] * s - NORTH[1] * off, SOUTH_GATE[1] + NORTH[1] * s + NORTH[0] * off];
export const POOL: XZ = [128, -48], POOL_Y = 84.6;
export const BATHS: XZ = [58, 4];

const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const TABLE = (() => { const t = new Float32Array(65536); let s = 77; for (let i = 0; i < t.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; t[i] = (s >>> 8) / 8388608 - 1; } return t; })();
/** Value noise, -1..1. */
export function noise(x: number, z: number, seed: number): number {
  const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), o = seed * 4099;
  const p = i * 73 + j * 9277 + o, r0 = TABLE[p & 65535]!, r1 = TABLE[(p + 73) & 65535]!, r2 = TABLE[(p + 9277) & 65535]!, r3 = TABLE[(p + 9350) & 65535]!;
  return (r0 + (r1 - r0) * u) * (1 - v) + (r2 + (r3 - r2) * u) * v;
}
/** Dice for a pair of numbers, 0..1. */
export const dice = (a: number, b: number, c = 0): number => TABLE[(a * 7919 + b * 104729 + c * 1299709 + 13) & 65535]! * 0.5 + 0.5;

// ───────── the travertine: steps around the bowl

/** Range of the angle around the bowl, 0 = east, 90 degrees = north. */
export const PHI0 = -27 * DEG, PHI1 = 147 * DEG;
const RIM: [deg: number, r: number][] = [[-60, 214], [-27, 214], [0, 226], [30, 240], [60, 246], [90, 236], [118, 224], [147, 206], [180, 200]];
const spline = (t: [number, number][], q: number): number => { let i = 0; while (i < t.length - 2 && t[i + 1]![0] < q) i++; const a = t[i]!, b = t[i + 1]!, f = clamp((q - a[0]) / (b[0] - a[0])); return lerp(a[1], b[1], f * f * (3 - 2 * f) * 0.6 + f * 0.4); };
export const rimR = (phi: number): number => spline(RIM, phi / DEG) + 8 * noise(phi * 4.1, 3, 1) + 3 * noise(phi * 13, 5, 2);
export const footR = (phi: number): number => 77 + 5 * noise(phi * 3.3, 9, 3);

const TOPS = [0.7, 0.95, 0.6, 1.15, 0.8, 1.3, 1], MIDS = [2.2, 1.4, 3.8, 1.2, 2.6, 4.9, 1.5, 2, 3.3, 1.3, 5.4, 1.8, 2.4, 1.2, 3.9, 2.8, 1.5, 4.5, 2, 3.2, 1.6, 3.4], FEET = [1.2, 0.8, 1.5, 0.9, 1.1, 0.8];
/** Height of the step below band k. The last one ends under the ground at the shore. */
const DROPS = [...TOPS, ...MIDS, ...FEET];
export const BANDS = DROPS.length;
const total = DROPS.reduce((a, b) => a + b, 0);
/** Mean level of each band, and where its rim lies between edge (0) and shore (1). */
const LEVEL = DROPS.map((_, k) => TOP - (DROPS.slice(0, k).reduce((a, b) => a + b, 0) / total) * (TOP - 1.2));
const AT = DROPS.map((_, k) => (k < TOPS.length ? 0.008 + (0.235 * k) / TOPS.length : k < TOPS.length + MIDS.length ? 0.235 + 0.03 + 0.595 * ((k - TOPS.length) / MIDS.length * 0.35 + 0.65 * (DROPS.slice(TOPS.length, k).reduce((a, b) => a + b, 0) / MIDS.reduce((a, b) => a + b, 0))) : 0.865 + (0.125 * (k - TOPS.length - MIDS.length)) / FEET.length));

const COLS = 1501;
/** Basin: from one cusp of the rim to the next. */
export interface Basin { p0: number; p1: number; full: boolean; lift: number; bulge: number; hue: number; hollow: boolean; dry: number }
/** Distance from the edge of the plateau downhill: foot of the step above (a) and rim (e) of every band, level of the water, all per column. */
interface Steps { a: Float32Array[]; e: Float32Array[]; y: Float32Array[]; basins: Basin[][]; of: Uint16Array[] }
export const colPhi = (c: number): number => PHI0 + ((PHI1 - PHI0) * c) / (COLS - 1);
/** Share of water that comes down here: full in the middle, dying out towards both ends and in some tongues. */
export const flow = (phi: number, k: number): number => clamp(0.62 + 0.75 * noise(phi * 5.5 + 2, k * 0.11, 4) + 0.2 * noise(phi * 17, k * 0.3, 5)) * smooth(PHI0 + 0.02, PHI0 + 0.36, phi) * smooth(PHI1 - 0.02, PHI1 - 0.4, phi);

/** Outline of the face below a rim: how far it stands out at the share f of its height, metres. u runs along the rim. */
export function face(u: number, k: number, h: number, f: number, hollow: number): number {
  const w = 1.25 + 0.9 * dice(k, 3), q = u / w + 0.7 * noise(u * 0.45, k * 5.1, 6), i = Math.floor(q), s = (q - i) * 2 - 1, amp = Math.min(0.5, 0.05 + 0.105 * h) * (0.45 + 0.8 * dice(i, k, 1));
  const drape = Math.sqrt(Math.max(0, 1 - s * s)) * amp * smooth(0.02, 0.42, f), flare = (0.1 + 0.24 * h) * f ** 1.7 * (0.75 + 0.5 * noise(u * 0.16, k * 3.7, 7));
  return 0.05 + drape + flare + 0.07 * Math.exp(-((f - 0.07) ** 2) / 0.004) - hollow * Math.min(1.5, 0.42 * h) * smooth(0.1, 0.22, f) * smooth(0.96, 0.66, f);
}
function steps(): Steps {
  const s: Steps = { a: [], e: [], y: [], basins: [], of: [] }, R = Float32Array.from({ length: COLS }, (_, c) => rimR(colPhi(c))), W = Float32Array.from({ length: COLS }, (_, c) => R[c]! - footR(colPhi(c)));
  let above = new Float32Array(COLS).fill(-13);
  for (let k = 0; k < BANDS; k++) {
    const r = 236 - 160 * AT[k]!, wide = k < TOPS.length || k >= TOPS.length + MIDS.length, list: Basin[] = [], gap = ((AT[k + 1] ?? 1.01) - AT[k]!) * 160;
    for (let p = PHI0 - 0.03 * dice(k, 1), i = 0; p < PHI1; i++) {
      const len = wide ? 9 + 15 * dice(i, k, 2) ** 1.5 : 4.5 + 10 * dice(i, k, 2) ** 1.4, p1 = p + len / r, m = (p + p1) / 2, wet = Math.max(flow(m, k), k < TOPS.length ? 0.86 * smooth(48 * DEG, 62 * DEG, m) * smooth(128 * DEG, 112 * DEG, m) : 0);
      list.push({ p0: p, p1, full: dice(i, k, 3) < wet * (wide ? 1.25 : 0.95) + 0.06, lift: (dice(i, k, 4) - 0.5) * Math.min(0.5, 0.36 * DROPS[k]!), bulge: Math.min(0.34 * len, 0.62 * gap + 0.7) * (0.6 + 0.5 * dice(i, k, 5)), hue: dice(i, k, 6), hollow: DROPS[k]! > 2.3 && dice(i, k, 7) < 0.2, dry: 1 - wet });
      p = p1;
    }
    const e = new Float32Array(COLS), a = new Float32Array(COLS), y = new Float32Array(COLS), of = new Uint16Array(COLS);
    for (let c = 0, i = 0; c < COLS; c++) {
      const phi = colPhi(c), u = phi * r; while (i < list.length - 1 && list[i]!.p1 < phi) i++;
      const b = list[i]!, s0 = clamp((phi - b.p0) / (b.p1 - b.p0)), round = Math.sin(Math.PI * s0), arch = 0.62 * round + 0.38 * round * round, mid = smooth(0.02, 0.2, AT[k]!) * smooth(1.02, 0.85, AT[k]!);
      e[c] = AT[k]! * W[c]! + mid * (9 * noise(phi * 4.6, k * 0.13, 8) + 3 * noise(phi * 11, k * 0.31, 9)) + Math.min(3, 0.42 * gap) * noise(u / 11, k * 7.3, 10) + b.bulge * arch - 0.62 * lerp(b.bulge, ((s0 < 0.5 ? list[i - 1] : list[i + 1]) ?? b).bulge, 0.5 * Math.abs(2 * s0 - 1) ** 2) + 0.22 * noise(u / 1.3, k * 3.1, 11);
      a[c] = above[c]!; e[c] = Math.max(e[c]!, a[c]! + 0.3); of[c] = i;
      // Neighbouring basins lie a little higher or lower, the level changes on the dam between them
      const next = list[i + 1] ?? b, prev = list[i - 1] ?? b, half = 0.35 / r, up = phi > b.p1 - half ? lerp(0, 0.5, (phi - b.p1 + half) / half) : 0, dn = phi < b.p0 + half ? lerp(0, 0.5, (b.p0 + half - phi) / half) : 0;
      y[c] = LEVEL[k]! + lerp(lerp(b.lift, next.lift, up), prev.lift, dn);
    }
    s.a.push(a); s.e.push(e); s.y.push(y); s.basins.push(list); s.of.push(of);
    const foot = new Float32Array(COLS); for (let c = 0; c < COLS; c++) foot[c] = e[c]! + face(colPhi(c) * 170, k, DROPS[k]!, 1, 0); above = foot;
  }
  return s;
}
export const STEPS = steps();
const sample = (t: Float32Array, c: number): number => { const i = Math.min(COLS - 2, Math.max(0, Math.floor(c))), f = clamp(c - i); return t[i]! + (t[i + 1]! - t[i]!) * f; };
export const colOf = (phi: number): number => ((phi - PHI0) / (PHI1 - PHI0)) * (COLS - 1);
/** Band k at the angle phi: foot of the step above, rim, level, level of the next band. */
export function band(k: number, phi: number): { a: number; e: number; y: number; next: number; basin: Basin; s: number } {
  const c = colOf(phi), b = STEPS.basins[k]![STEPS.of[k]![Math.min(COLS - 1, Math.max(0, Math.round(c)))]!]!;
  return { a: sample(STEPS.a[k]!, c), e: sample(STEPS.e[k]!, c), y: sample(STEPS.y[k]!, c), next: k + 1 < BANDS ? sample(STEPS.y[k + 1]!, c) : -1.6, basin: b, s: clamp((phi - b.p0) / (b.p1 - b.p0)) };
}
/** The slope sinks into the soil at both ends. */
export const fade = (phi: number): number => 4.4 * (1 - smooth(PHI0 + 0.004, PHI0 + 0.1, phi)) + 4.4 * (1 - smooth(PHI1 - 0.004, PHI1 - 0.1, phi));
export const polar = (x: number, z: number): [phi: number, r: number] => { const a = Math.atan2(BOWL[1] - z, x - BOWL[0]); return [a < -2 ? a + Math.PI * 2 : a, Math.hypot(x - BOWL[0], z - BOWL[1])]; };
/** Point `d` metres below the edge at the angle phi. */
export const onSlope = (phi: number, d: number): XZ => { const r = rimR(phi) - d; return [BOWL[0] + Math.cos(phi) * r, BOWL[1] - Math.sin(phi) * r]; };
function stone(phi: number, d: number): number {
  const c = colOf(phi); if (d < sample(STEPS.a[0]!, c)) return TOP;
  let lo = 0, hi = BANDS - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (sample(STEPS.a[m]!, c) <= d) lo = m; else hi = m - 1; }
  const e = sample(STEPS.e[lo]!, c), y = sample(STEPS.y[lo]!, c); if (d <= e) return y;
  const a1 = lo + 1 < BANDS ? sample(STEPS.a[lo + 1]!, c) : e + 1.2, y1 = lo + 1 < BANDS ? sample(STEPS.y[lo + 1]!, c) : -1.6;
  return lerp(y, y1, clamp((d - e) / Math.max(0.05, a1 - e)));
}
/** Slope without steps, the mean of the stone. */
const bare = (d: number, w: number): number => { const t = d / w; if (t <= 0) return TOP; let i = 0; while (i < BANDS - 1 && AT[i + 1]! < t) i++; const t1 = AT[i + 1] ?? 1, y1 = LEVEL[i + 1] ?? 1; return lerp(LEVEL[i]!, y1, clamp((t - AT[i]!) / (t1 - AT[i]!))); };

// ───────── the land around it

/** Edge of the plateau beyond the bowl: the fault goes on to the north-west and the south-east. */
const EDGE: XZ[] = [[-900, -190], [-560, 10], [-420, 62], ...Array.from({ length: 30 }, (_, i): XZ => { const p = lerp(PHI1, PHI0, i / 29), r = rimR(p); return [BOWL[0] + Math.cos(p) * r, BOWL[1] - Math.sin(p) * r]; }), [96, 372], [190, 430], [400, 520], [900, 760]];
/** Foot of the hill in the east. */
const HILL: XZ[] = [[40, -700], [88, -420], [150, -260], [214, -176], [246, -100], [262, -30], [300, 70], [380, 190], [560, 330], [900, 500]];
/** Distance to a line and side (+1 = right hand side of the direction). */
export function near(p: readonly XZ[], x: number, z: number): [d: number, side: number] {
  let best = 1e18, side = 1;
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i]!, b = p[i + 1]!, ex = b[0] - a[0], ez = b[1] - a[1], t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez)), dx = x - a[0] - ex * t, dz = z - a[1] - ez * t, d = dx * dx + dz * dz;
    if (d < best) { best = d; side = ex * dz - ez * dx > 0 ? 1 : -1; }
  }
  return [Math.sqrt(best), side];
}
/** Theatre: radius of the first seat and of the rim, half the angle of the cavea, height of the last row above the orchestra. */
export const CAVEA = { r0: 11.6, r1: 51.5, half: 101, top: 21.6 } as const;
/** Level ground: x0, z0, x1, z1, turn, blend, height. */
const PADS: { x: number; z: number; hx: number; hz: number; yaw: number; f: number; y: number }[] = [
  { x: (GATE[0] + SOUTH_GATE[0]) / 2, z: (GATE[1] + SOUTH_GATE[1]) / 2, hx: 15, hz: STREET_LEN / 2 + 12, yaw: STREET_YAW, f: 9, y: STREET_Y - 0.12 },
  { x: BATHS[0], z: BATHS[1], hx: 17, hz: 15, yaw: 35, f: 7, y: 82.2 }, { x: POOL[0], z: POOL[1], hx: 24, hz: 26, yaw: 0, f: 8, y: POOL_Y + 0.35 },
  { x: THEATRE[0] - 18, z: THEATRE[1], hx: 20, hz: 32, yaw: 0, f: 8, y: THEATRE_Y - 0.4 },
];
const WAY: XZ[] = [street(160), [-172, -290], [-203, -336]];
export const ROAD: XZ[] = [[-345, 300], [-240, 312], [-150, 310], [-70, 322], [-10, 356], [40, 420]];
/** Trodden ways on the plateau. */
export const PATHS: XZ[][] = [[street(-6), [-30, -72], [8, -34], [36, -14], [92, -30], [106, -44]], [[150, -60], [186, -82], [212, -96]], WAY, [[36, -14], [30, 30], [74, 90], [96, 160], [90, 240], [70, 330]]];

function build(): Float32Array {
  const h = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i / (N - 1) - 0.5) * SIZE, z = (j / (N - 1) - 0.5) * SIZE;
    if (x * x + z * z > 498 * 498) continue;
    const [phi, r] = polar(x, z), wob = noise(x / 34, z / 34, 20), [de, se] = near(EDGE, x, z), below = se > 0 ? -de : de; // the line runs west to east, downhill lies on its right
    const down = -below + 7 * wob + 3 * noise(x / 13, z / 13, 21);
    // Plain, plateau, hill
    const plain = 1.4 + 0.5 * noise(x / 60, z / 60, 22) + 0.16 * noise(x / 9, z / 9, 23) + 0.012 * Math.max(0, z - 300);
    const inland = Math.max(0, below), flat = TOP + 0.35 + 0.032 * Math.max(0, inland - 14) + smooth(4, 40, inland) * (0.55 * noise(x / 26, z / 26, 24) + 0.24 * noise(x / 8, z / 8, 25)) + 0.06 * noise(x / 2.6, z / 2.6, 26);
    let y = below > 3 ? flat : Math.max(plain, lerp(plain, TOP, clamp((bare(Math.max(0, down), 132) - 1.2) / (TOP - 1.2))) + smooth(6, 30, -below) * smooth(144, 104, -below) * (2.6 * noise(x / 19, z / 19, 27) + 1.1 * noise(x / 7, z / 7, 28) + 2.4 * smooth(0.2, 0.6, noise(x / 23, z / 23, 29))));
    // Towards the ends of the bowl the natural slope takes over the profile of the steps
    if (r > 66) { const south = phi < (PHI0 + PHI1) / 2, over = south ? PHI0 - phi : phi - PHI1, end = south ? PHI0 + 0.07 : PHI1 - 0.07, d = rimR(end) - r, w = smooth(50, 6, over * r); if (d > 0 && over > -0.09 && w > 0) { let q = 0; for (let i = -3; i <= 3; i++) q += stone(end, Math.max(0, d + i * 1.8)) / 7; y = lerp(y, Math.max(plain, q) + 0.1 + 0.6 * noise(x / 6, z / 6, 28) * smooth(0, 8, over * r), w); } }
    const [dh, sh] = near(HILL, x, z);
    if (sh < 0 || dh < 3) { const d = Math.max(0, (sh < 0 ? dh : -dh) + 9 * noise(x / 40, z / 40, 30)), rough = smooth(8, 60, d); y += 118 * (1 - Math.exp(-d / 190)) * smooth(0, 14, d) + rough * (3 * noise(x / 52, z / 52, 31) + 1.6 * noise(x / 17, z / 17, 32) + 2.2 * smooth(0.25, 0.6, noise(x / 27, z / 22, 33))); }
    // The travertine is a mesh of its own, the soil stays hidden below it
    if (phi > PHI0 && phi < PHI1) {
      const R = rimR(phi), d = R - r;
      if (d > -11 && r > 70) {
        const s = Math.min(stone(phi, d), stone(phi, d + 1.1), stone(phi, d - 1)) - 1, side = Math.min(1, fade(phi) / 1.6), foot = smooth(R - 76, R - 82, d);
        const own = lerp(plain, s, foot), top = smooth(-11, -8, d + 1.5 * noise(phi * 26, 1, 37) + 0.7 * noise(phi * 75, 2, 38)); y = lerp(lerp(y, Math.min(own, y + 6), top), y, side);
      }
    }
    // Lake with its island
    { const q = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) + 0.07 * noise(x / 17, z / 17, 34), isle = Math.hypot((x + 146) / 17, (z - 230) / 9); if (q < 1.25) y = lerp(-2.2, y, smooth(0.8, 1.2, q)); if (isle < 1.6) y = lerp(0.9, y, smooth(0.7, 1.6, isle)); }
    // Bowl of the theatre
    { const dx = x - THEATRE[0], dz = z - THEATRE[1], q = Math.hypot(dx, dz), ang = Math.abs(Math.atan2(dz, dx)) / DEG;
      if (q < CAVEA.r1 + 38) {
        const seat = THEATRE_Y - 0.4 + (q < CAVEA.r0 ? 0 : clamp((q - CAVEA.r0) / (CAVEA.r1 - CAVEA.r0)) * (CAVEA.top - 1.6)), inside = smooth(CAVEA.half + 2, CAVEA.half - 5, ang), rim = lerp(THEATRE_Y + CAVEA.top - 1.4, y, smooth(CAVEA.r1 + 3, CAVEA.r1 + 38, q));
        if (q < CAVEA.r1 + 3) y = lerp(y, seat, inside); else y = lerp(y, Math.max(rim, Math.min(y, rim)), inside);
      } }
    for (const p of PADS) { const c = Math.cos(p.yaw * DEG), s = Math.sin(p.yaw * DEG), dx = x - p.x, dz = z - p.z, u = Math.abs(dx * c - dz * s) - p.hx, v = Math.abs(dx * s + dz * c) - p.hz, q = Math.hypot(Math.max(0, u), Math.max(0, v)); if (q < p.f) y = lerp(p.y, y, smooth(0, p.f, q)); }
    { const q = Math.hypot(x - POOL[0], z - POOL[1]) + 3.4 * noise(x / 9, z / 9, 35); if (q < 19) y = lerp(POOL_Y - 1.75 + 0.25 * noise(x / 3, z / 3, 36), y, smooth(13.5, 19, q)); }
    h[j * N + i] = y;
  }
  return h;
}
const heights = build();
/** The soil, as the simulator has it. */
export function ground(x: number, z: number): number {
  const u = Math.min(N - 1.001, Math.max(0, (x / SIZE + 0.5) * (N - 1))), v = Math.min(N - 1.001, Math.max(0, (z / SIZE + 0.5) * (N - 1))), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * N + i;
  return lerp(lerp(heights[k]!, heights[k + 1]!, a), lerp(heights[k + N]!, heights[k + N + 1]!, a), b);
}
/** What a visitor stands on: soil or travertine. */
export function surface(x: number, z: number): number {
  const [phi, r] = polar(x, z), g = ground(x, z); if (phi <= PHI0 || phi >= PHI1) return g;
  const d = rimR(phi) - r; return d > -12 && r > 70 ? Math.max(g, stone(phi, d) - fade(phi)) : g;
}
export const over = (x: number, z: number, y: number): Vec3 => [x, surface(x, z) + y, z];

const INNER = 425, OUTER = 492;
/** Outside the ring the generator makes the country: the step of the fault goes on, plain in the south-west, high land in the north-east. Inside the plan above is added to 0. */
export const OPS: TerrainOp[] = [
  { op: 'flat', height: 4 }, { op: 'coast', angle: 209, offset: 292, width: 60, depth: 0, cliff: 78, noise: 0.1 },
  { op: 'mask_radial', x: 0, z: 0, inner: INNER, outer: OUTER, target: 0 },
  ...PATHS.map((points): TerrainOp => ({ op: 'path', points, width: 3.2, falloff: 2.4, smooth: 24 })), { op: 'path', points: ROAD, width: 5, falloff: 2.5, smooth: 40 },
];
function pack(bytes: Uint8Array, level: 1 | 6): string { const z = deflateSync(bytes, { level }); let s = ''; for (let i = 0; i < z.length; i += 0x8000) s += String.fromCharCode(...z.subarray(i, i + 0x8000)); return btoa(s); }
export function sculpt(): string {
  const cm = new Int16Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const r = Math.hypot((i / (N - 1) - 0.5) * SIZE, (j / (N - 1) - 0.5) * SIZE); if (r < OUTER) cm[j * N + i] = Math.round((1 - smooth(INNER, OUTER, r)) * heights[j * N + i]! * 100); }
  return pack(new Uint8Array(cm.buffer), 1);
}
/** paint0 travertine crust, paint1 watered green of park and village, paint2 bare trodden earth. */
export function paint(): string {
  const n = 512, d = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * SIZE, z = (j / (n - 1) - 0.5) * SIZE, q = (j * n + i) * 4, [phi, r] = polar(x, z), w = noise(x / 14, z / 14, 40) + 0.5 * noise(x / 5, z / 5, 41);
    const R = rimR(clamp(phi, PHI0, PHI1)), side = Math.max(PHI0 - phi, phi - PHI1) * r, inBowl = Math.min(smooth(R + 17 + 7 * w, R + 9 + 7 * w, r), smooth(75, 78, r), smooth(9 + 9 * w, -4, side));
    const lawn = Math.max(smooth(1.72, 1.5, Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) + 0.12 * w) * smooth(83, 78, r), smooth(118, 104, Math.hypot((x - LAKE.x) * 0.9, z - LAKE.z - 34) + 8 * w) * smooth(250, 262, z + 5 * w + (x > -60 ? 12 : 0)), smooth(33, 26, Math.hypot(x - POOL[0], z - POOL[1]) + 4 * w));
    const bath = smooth(20.5, 18, Math.hypot(x - POOL[0], z - POOL[1]) + 3.4 * noise(x / 9, z / 9, 35));
    d[q] = 255 * clamp(inBowl + bath); d[q + 1] = 255 * clamp(lawn - inBowl - bath); d[q + 2] = 255 * clamp(smooth(CAVEA.r1 + 12, CAVEA.r1 + 2, Math.hypot(x - THEATRE[0], z - THEATRE[1]) + 3 * w) + smooth(16, 11, Math.hypot(x - BATHS[0], z - BATHS[1]) + 3 * w));
  }
  return pack(d, 6);
}
