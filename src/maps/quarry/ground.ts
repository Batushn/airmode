// The ground of the quarry, computed from the plan. Heights are exact here, so that machines, tests and courses can read them.
import { deflateSync } from 'fflate';
import { ACCESS, AROUND, batter, clamp, climb, crest, fbm, FLOOR, lerp, MUCK, noise, PILES, POOL, pool, RIM, SILO, smooth, SPOIL, START_TURN, toLine, TRANSFER, where } from './plan';

export const SIZE = 512, RES = 513, BASE = 52;
const CELL = SIZE / (RES - 1), PAINT = 512;

/** Untouched land around the pit. `out` = metres outside of the rim. */
function land(x: number, z: number, out: number): number {
  const way = x < 90 ? 99 : Math.min(toLine(ACCESS, x, z) - 6, Math.hypot(x - SILO[0], z - SILO[1]) - 27, Math.hypot(x - TRANSFER[0], z - TRANSFER[1]) - 12), wild = smooth(0, 26, way) * smooth(7, 40, out), edge = smooth(1, 0.84, Math.max(Math.abs(x), Math.abs(z)) / 256);
  let h = RIM + smooth(8, 90, out) * (BASE - RIM) + wild * edge * ((noise(x * 0.011 + 3, z * 0.011) - 0.35) * 9 + (fbm(x * 0.05, z * 0.05) - 0.5) * 2.4);
  for (const [cx, cz, rx, rz, top] of SPOIL) { const far = Math.hypot((x - cx) / rx, (z - cz) / rz); if (far > 1.45) continue; const q = far * (0.7 + 0.6 * fbm(x * 0.03, z * 0.03)); if (q < 1) h += edge * (1 - q) ** 0.8 * 1.3 * top * (0.75 + 0.5 * fbm(x * 0.05 + 4, z * 0.05)) * smooth(4, 18, out); }
  return h;
}
/** How much further a high face hides the ground behind it. The caps of the rock reach over it, see `ribbon`. */
export const BEHIND = 1.5;
/** How much of a place belongs to the pit: height, distance from the open edge of the road, distance to the wall behind it. Overwritten by the next call. */
const spot = { h: 0, edge: 0, wall: 0, tall: 0, turn: 0, out: 0 };
export function bench(x: number, z: number): { h: number; edge: number; wall: number; /** Height of the wall. */ tall: number; turn: number; out: number } {
  const { s, d } = where(x, z), out = d - crest(4 + s);
  let h = FLOOR, edge = 99, wall = 99, tall = 0, turn = -1;
  for (let k = 0; k < 5; k++) {
    const q = crest(k + s), top = k === 4 ? land(x, z, out) : FLOOR + climb(k + s), b = batter(top - h);
    // Two turns at the same height make one wide terrace
    if (k < 4 && top - h < 0.5) { if (d > q) { h = top; turn = k + s; } continue; }
    // The ground climbs well behind the faces of rock, below their cap: from afar it is drawn with cells of four metres, and those must not show either
    const foot = q - b + 1.3 + BEHIND * smooth(2, 7, top - h), head = Math.max(foot + 0.5, q + 1.3 + BEHIND * smooth(2, 7, top - h));
    if (d >= head) { h = top; edge = d - q; turn = k + s; continue; }
    wall = Math.max(0, q - b - d); tall = top - h;
    if (d > foot) h = lerp(h, top, (d - foot) / (head - foot));
    break;
  }
  spot.h = h; spot.edge = edge; spot.wall = wall; spot.tall = tall; spot.turn = turn; spot.out = out;
  return spot;
}
function shape(x: number, z: number): number {
  const b = bench(x, z);
  let h = b.h;
  const inside = b.out < 0;
  if (inside && b.wall > 0) {
    // Stones that rolled to the foot of the wall, and the bank of earth along the open side of the road
    h += smooth(3.4, 0, b.wall) * 1.5 * clamp(b.tall / 5) * noise(x * 0.16, z * 0.16);
    if (b.turn >= 0) {
      const gap = smooth(0.028, 0.02, Math.abs(b.turn - START_TURN)), rise = climb(b.turn) > 1.2 ? 1 : 0;
      h += rise * (1 - gap) * 1.1 * smooth(1.9, 0, Math.abs(b.edge - 3.1)) * smooth(0.22, 0.4, noise(b.turn * AROUND * 0.06, 8)) * (0.75 + 0.5 * noise(x * 0.4, z * 0.4));
    }
    h += (fbm(x * 0.09, z * 0.09) - 0.5) * (b.turn < 0 ? 0.7 : 0.35);
  }
  if (b.turn < 0 && b.wall > 0) {
    const w = pool(x, z);
    // Beach, a drowned bench, then the sump
    if (w < 1.12) h = Math.min(h, lerp(h, -1.1, smooth(1.12, 0.93, w)) + smooth(0.9, 0.8, w) * -2.2 + smooth(0.72, 0.6, w) * (POOL.bed + 3.3));
    for (const [cx, cz, r, top] of PILES) h += Math.max(0, top * (1 - Math.hypot(x - cx, z - cz) / r) - 0.12) * (0.96 + 0.08 * noise(x * 0.5, z * 0.5));
  }
  if (b.turn < 0) for (const [cx, cz, rx, rz, top] of MUCK) { if (Math.abs(x - cx) > rx * 1.2 || Math.abs(z - cz) > rz * 1.2) continue; const q = Math.hypot((x - cx) / rx, (z - cz) / rz) * (0.85 + 0.3 * fbm(x * 0.12, z * 0.12)); if (q < 1) h += Math.min(1, (1 - q) * 1.7) * top * (0.8 + 0.4 * fbm(x * 0.2 + 5, z * 0.2)); }
  return h;
}

let grid: Float32Array | undefined;
/** edge, wall, turn, out of every sample, for the paint. */
let places: Float32Array | undefined;
export const heights = (): Float32Array => {
  if (grid) return grid;
  grid = new Float32Array(RES * RES); places = new Float32Array(RES * RES * 4);
  for (let j = 0, k = 0; j < RES; j++) for (let i = 0; i < RES; i++, k++) { grid[k] = Math.round(shape(i * CELL - SIZE / 2, j * CELL - SIZE / 2) * 100) / 100; places[k * 4] = spot.edge; places[k * 4 + 1] = spot.wall; places[k * 4 + 2] = spot.turn; places[k * 4 + 3] = spot.out; }
  return grid;
};
/** Height of the ground, the same as in the terrain. */
export function ground(x: number, z: number): number {
  const h = heights(), u = Math.min(RES - 1.001, Math.max(0, (x + SIZE / 2) / CELL)), v = Math.min(RES - 1.001, Math.max(0, (z + SIZE / 2) / CELL)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * RES + i;
  return (h[k]! * (1 - a) + h[k + 1]! * a) * (1 - b) + (h[k + RES]! * (1 - a) + h[k + RES + 1]! * a) * b;
}

function pack(bytes: Uint8Array): string {
  const z = deflateSync(bytes, { level: 1 });
  let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
}
export function sculpt(): string {
  const h = heights(), d = new Int16Array(h.length);
  for (let i = 0; i < h.length; i++) d[i] = Math.round((h[i]! - BASE) * 100);
  return pack(new Uint8Array(d.buffer));
}
/** paint0 broken limestone, paint1 roads of packed dust, paint2 damp ground and fine grey sludge, paint3 soil that was stripped off. */
export function paint(): string {
  heights();
  const d = new Uint8Array(PAINT * PAINT * 4), P = places!, b = { edge: 0, wall: 0, turn: 0, out: 0 };
  for (let j = 0; j < PAINT; j++) for (let i = 0; i < PAINT; i++) {
    const x = (i / (PAINT - 1) - 0.5) * SIZE, z = (j / (PAINT - 1) - 0.5) * SIZE, q = (j * PAINT + i) * 4, k = (Math.round((j / (PAINT - 1)) * (RES - 1)) * RES + Math.round((i / (PAINT - 1)) * (RES - 1))) * 4;
    b.edge = P[k]!; b.wall = P[k + 1]!; b.turn = P[k + 2]!; b.out = P[k + 3]!;
    const n = fbm(x * 0.1, z * 0.1), m = noise(x * 0.31, z * 0.31), inside = b.out < 0;
    const access = x < 140 ? 0 : clamp((6.2 - toLine(ACCESS, x, z)) / 2), pad = clamp((25 - Math.hypot(x - SILO[0], z - SILO[1])) / 4), pad2 = clamp((12 - Math.hypot(x - TRANSFER[0], z - TRANSFER[1])) / 4);
    let road = Math.max(access, 0), damp = 0, soil = 0;
    if (inside && b.turn >= 0) road = Math.max(road, smooth(3.6, 5, b.edge) * smooth(0.6, 2.2, b.wall) * (0.72 + 0.5 * n));
    if (inside && b.turn < 0) {
      const w = pool(x, z), beside = Math.min(b.wall, 14);
      road = Math.max(road, smooth(0.42, 0.62, noise(x * 0.028 + 2, z * 0.028)) * smooth(2, 6, beside) * smooth(1.1, 1.3, w) * 0.9);
      damp = Math.max(smooth(1.24, 1.02, w) * (0.5 + n), smooth(0.56, 0.68, noise(x * 0.05 + 21, z * 0.05)) * 0.7);
      for (const [cx, cz, r] of PILES) { const e = clamp((r + 1.5 - Math.hypot(x - cx, z - cz)) / 2); road *= 1 - e; damp *= 1 - e; }
    }
    // Strip along the rim where the soil was taken off, and the heaps it went to
    if (!inside) soil = Math.max(soil, smooth(13, 5, b.out + (n - 0.5) * 9));
    if (!inside) for (const [cx, cz, rx, rz] of SPOIL) { const far = Math.hypot((x - cx) / rx, (z - cz) / rz); if (far < 1.5) soil = Math.max(soil, clamp((1.02 - far * (0.7 + 0.6 * fbm(x * 0.03, z * 0.03))) * 6) * smooth(0.72, 0.5, noise(x * 0.04, z * 0.04 + 7))); }
    d[q] = 255 * clamp(inside ? 1 : Math.max(pad, pad2, access * 0.6, smooth(3.4, 0.6, b.out) * 0.6));
    d[q + 1] = 255 * clamp(Math.max(road, pad * 0.5) * (0.62 + 0.6 * m));
    d[q + 2] = 255 * clamp(damp * (0.6 + 0.6 * m));
    d[q + 3] = 255 * clamp(soil * (1 - access) * (1 - pad) * (1 - pad2) * (inside ? 0 : 1));
  }
  // Sixteen steps are enough for a mask and pack in a fraction of the time
  for (let i = 0; i < d.length; i++) d[i] = Math.min(15, (d[i]! + 8) >> 4) * 17;
  return pack(d);
}
