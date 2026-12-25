// Site plan of the quarry. The pit is one road that winds up in a spiral: `turn` counts the turns, 0 on the floor and 4 at the rim, so that every bench runs into the
// next one like in a real pit. Heights, rock faces, courses and machines all read the same few functions here. x = east, z = south, metres.
export type XZ = [x: number, z: number];

export const FLOOR = 2, RIM = 50, WATER = 0;
export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const hash = (x: number, z: number): number => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const noise = (x: number, z: number): number => { const i = Math.floor(x), j = Math.floor(z), e = (t: number) => t * t * (3 - 2 * t), u = e(x - i), v = e(z - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
export const fbm = (x: number, z: number): number => noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1) * 0.3 + noise(x * 4.3, z * 4.3 + 3) * 0.15;

// ───────── outline: a convex polygon with corners of radius R, walked clockwise from the middle of the east side

const CORNERS: XZ[] = [[88, -10], [74, 38], [0, 48], [-66, 30], [-78, -34], [-20, -52], [52, -44]], R = 24;
interface Piece { line: boolean; a: XZ; b: XZ; n: XZ; a0: number; a1: number; s: number; len: number }
const pieces: Piece[] = [];
{
  const n = CORNERS.length, normal = (i: number): XZ => { const a = CORNERS[i % n]!, b = CORNERS[(i + 1) % n]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
  const mid: XZ = [81, 14];
  let s = 0;
  const line = (a: XZ, b: XZ, k: number): void => { const len = Math.hypot(b[0] - a[0], b[1] - a[1]); pieces.push({ line: true, a, b, n: normal(k), a0: 0, a1: 0, s, len }); s += len; };
  const arc = (c: XZ, k: number): void => { const p = normal(k), q = normal(k + 1), a0 = Math.atan2(p[1], p[0]); let a1 = Math.atan2(q[1], q[0]); while (a1 < a0) a1 += Math.PI * 2; pieces.push({ line: false, a: c, b: c, n: p, a0, a1, s, len: (a1 - a0) * R }); s += (a1 - a0) * R; };
  line(mid, CORNERS[1]!, 0);
  for (let i = 1; i < n; i++) { arc(CORNERS[i]!, i - 1); line(CORNERS[i]!, CORNERS[(i + 1) % n]!, i); }
  arc(CORNERS[0]!, n - 1); line(CORNERS[0]!, mid, 0);
}
/** Length of the outline at the foot of the pit. */
export const AROUND = pieces.at(-1)!.s + pieces.at(-1)!.len;
/** Point beside the outline: s = 0..1 around the pit, d metres outside of the floor. */
export function at(s: number, d: number): XZ {
  const m = (((s % 1) + 1) % 1) * AROUND, p = pieces.find((q) => m <= q.s + q.len) ?? pieces.at(-1)!, t = clamp((m - p.s) / p.len);
  if (p.line) return [lerp(p.a[0], p.b[0], t) + p.n[0] * (R + d), lerp(p.a[1], p.b[1], t) + p.n[1] * (R + d)];
  const a = lerp(p.a0, p.a1, t); return [p.a[0] + Math.cos(a) * (R + d), p.a[1] + Math.sin(a) * (R + d)];
}
const found = { s: 0, d: 0 };
/** The other way round. The result is overwritten by the next call: half a million of them shape the ground. */
export function where(x: number, z: number): { readonly s: number; readonly d: number } {
  let best = 1e9, s = 0, inner = -1e9, si = 0;
  for (const p of pieces) {
    if (p.line) {
      const dx = p.b[0] - p.a[0], dz = p.b[1] - p.a[1], t = ((x - p.a[0]) * dx + (z - p.a[1]) * dz) / (p.len * p.len), q = (x - p.a[0]) * p.n[0] + (z - p.a[1]) * p.n[1];
      if (q > inner) { inner = q; si = p.s + clamp(t) * p.len; }
      if (q > 0 && t >= 0 && t <= 1 && q < best) { best = q; s = p.s + t * p.len; }
    } else {
      const q = Math.sqrt((x - p.a[0]) ** 2 + (z - p.a[1]) ** 2); if (q >= best) continue; let a = Math.atan2(z - p.a[1], x - p.a[0]); while (a < p.a0 - 1e-6) a += Math.PI * 2;
      if (a <= p.a1 + 1e-6) { best = q; s = p.s + (a - p.a0) * R; }
    }
  }
  const inside = inner <= 0 || best > 1e8;
  found.s = (inside ? si : s) / AROUND; found.d = (inside ? inner : best) - R;
  return found;
}

// ───────── the spiral

const ramp = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t < 0.08 ? (t * t) / 0.16 / 0.92 : t > 0.92 ? 1 - ((1 - t) * (1 - t)) / 0.16 / 0.92 : (t - 0.04) / 0.92; };
const rise = (turn: number): number => 12 * (ramp(0.02, 0.24, turn) + ramp(0.93, 1.16, turn) + ramp(2.42, 2.64, turn) + ramp(3.8, 3.99, turn));
const bump = (s: number, c: number, w: number): number => { let q = Math.abs(((s % 1) + 1) % 1 - c); q = Math.min(q, 1 - q) / w; return q >= 1 ? 0 : (0.5 + 0.5 * Math.cos(q * Math.PI)) ** 0.8; };
function edge(turn: number): number {
  const m = turn * AROUND, panel = Math.floor(m / 19);
  // A nose of better rock was left standing in the north, a bay was dug into the south-east
  return 12 * turn + smooth(0.02, 0.2, turn) * ((noise(m / 26, 3) - 0.5) * 4 + (hash(panel, 5) - 0.5) * 1.5) - 15 * bump(turn, 0.7, 0.08) + 7 * bump(turn, 0.985, 0.05) * smooth(0.2, 0.9, turn);
}
/** Read off tables, two per metre of road. */
const STEPS = 1200, table = (f: (turn: number) => number): ((turn: number) => number) => { const t = Float64Array.from({ length: STEPS * 5 + 2 }, (_, i) => f(i / STEPS)); return (turn) => { const q = clamp(turn, 0, 5) * STEPS, i = Math.floor(q); return t[i]! + (t[i + 1]! - t[i]!) * (q - i); }; };
/** Height of the road above the floor after so many turns. */
export const climb = table(rise);
/** Where the edge of the road is, metres outside of the floor. */
export const crest = table(edge);
/** Horizontal depth of a rock face of this height. */
export const batter = (h: number): number => 0.3 + 0.16 * Math.max(0, h);
export const roadY = (turn: number): number => FLOOR + climb(Math.min(4, turn));
/** Point on the road: `off` metres from its open edge. */
export const onRoad = (turn: number, off: number): XZ => at(turn, crest(turn) + off);

// ───────── what stands where

export const POOL = { x: -58, z: -1, rx: 45, rz: 35, bed: -8 };
/** Radius of the pool relative to its ellipse, below 1 is water or beach. */
export const pool = (x: number, z: number): number => { const a = Math.atan2((z - POOL.z) / POOL.rz, (x - POOL.x) / POOL.rx); return Math.hypot((x - POOL.x) / POOL.rx, (z - POOL.z) / POOL.rz) / (0.96 + 0.2 * (noise(Math.cos(a) * 1.3 + 9.4, Math.sin(a) * 1.3 + 4.6) - 0.5) + 0.1 * (noise(x * 0.11, z * 0.11) - 0.5)); };
/** The wall of rock between pool and plant. Tunnel and window as [z along the wall, height, half width, half height]. */
export const RIB = { x: 6, z: -28, yaw: -10, half: 7.5, length: 25, height: 23, tunnel: [-4, 0, 5, 7.6], window: [11.5, 13.6, 3.1, 3.1] } as const;
/** Screening tower; the belt to the silos leaves it on its north-east side. */
export const HOUSE = { x: 44, z: -15, heading: 43.4 };
/** Point beside the screening tower, seen along the belt. */
const along = (o: XZ, heading: number, d: number): XZ => [o[0] + Math.sin((heading * Math.PI) / 180) * d, o[1] - Math.cos((heading * Math.PI) / 180) * d];
export const BELT = { mid: along([HOUSE.x, HOUSE.z], HOUSE.heading, 63), length: 118, rise: 40, start: 15 };
/** Stockpiles below the three stackers: x, z, radius, height. */
export const PILES: [number, number, number, number][] = [[88, 5, 14, 9], [70, 39, 13, 8.5], [30, 44, 12, 8]];
/** Blasted rock below the north wall and on the upper terrace. */
export const MUCK: [number, number, number, number, number][] = [[-42, -57, 17, 11, 6.5], [58, -56, 14, 9, 5]];
export const TRANSFER: XZ = along([HOUSE.x, HOUSE.z], HOUSE.heading, 127), SILO: XZ = along(TRANSFER, 133, 72), BELT2: XZ = along(TRANSFER, 133, 28);
/** Road to the outside world. */
export const ACCESS: XZ[] = [[166, 16], [184, 20], [204, 14], [228, 2], [262, -6]];
/** Overburden: heaps of soil outside of the rim, x, z, radius x, radius z, height. */
export const SPOIL: [number, number, number, number, number][] = [[-120, 178, 62, 36, 15], [-206, -40, 34, 66, 17], [-40, -196, 70, 34, 13], [120, 178, 60, 34, 14], [80, -190, 38, 30, 11]];
export function toLine(p: XZ[], x: number, z: number): number {
  let d = 1e9;
  for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1]!, [bx, bz] = p[i]!, l = (bx - ax) ** 2 + (bz - az) ** 2, t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l); d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az))); }
  return d;
}
/** The terrace the pilots start from, half way up the south wall. */
export const START_TURN = 1.29;
