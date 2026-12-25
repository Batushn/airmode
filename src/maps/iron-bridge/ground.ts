// The shores of the strait. Heights are exact here, so that roads, courses and tests can read them; the terrain gets them as sculpting.
import { deflateSync } from 'fflate';
import { BATTERY, curve, ISLET, OLD, QUAY, ROADS, TERRACES, VIEW, type Road } from './plan';

export const SIZE = 1024, RES = 1025;
const PAINT = 512, REACH = 24;

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x: number, z: number): number => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const noise = (x: number, z: number): number => { const i = Math.floor(x), j = Math.floor(z), e = (t: number) => t * t * (3 - 2 * t), u = e(x - i), v = e(z - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const fbm = (x: number, z: number): number => noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1) * 0.3 + noise(x * 4.3, z * 4.3 + 3) * 0.15;

/** Distance to the next road and the height of its bed, for every sample within reach. */
interface Beds { d: Float32Array; y: Float32Array; half: Float32Array; paved: Uint8Array }
let beds: Beds | undefined;
function roadBeds(): Beds {
  if (beds) return beds;
  const d = new Float32Array(RES * RES).fill(1e3), y = new Float32Array(RES * RES), half = new Float32Array(RES * RES), paved = new Uint8Array(RES * RES);
  for (const r of Object.values(ROADS) as Road[]) for (const [px, py, pz] of curve(r.pts)) {
    const i0 = Math.max(0, Math.ceil(px + SIZE / 2 - REACH)), i1 = Math.min(RES - 1, Math.floor(px + SIZE / 2 + REACH)), j0 = Math.max(0, Math.ceil(pz + SIZE / 2 - REACH)), j1 = Math.min(RES - 1, Math.floor(pz + SIZE / 2 + REACH));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * RES + i, q = Math.hypot(i - SIZE / 2 - px, j - SIZE / 2 - pz) - r.half;
      if (q < d[k]!) { d[k] = q; y[k] = py; half[k] = r.half; paved[k] = r.paved ? 1 : 0; }
    }
  }
  return (beds = { d, y, half, paved });
}
const inVillage = (z: number): number => smooth(QUAY.z0 - 26, QUAY.z0 - 2, z) * smooth(QUAY.z1 + 30, QUAY.z1 + 2, z);

/** The strait bends away on both ends, so that nobody looks along a canal. */
const bend = (z: number): number => (z < 0 ? 105 : -95) * smooth(120, 520, Math.abs(z));
/** Where the water ends on one side of the strait, as |x|. */
export function shoreX(side: -1 | 1, z: number): number {
  const calm = smooth(24, 90, Math.abs(z));
  const s = 215 + side * bend(z) + calm * (16 * Math.sin(z * 0.0145 + side * 1.4) + (noise(z * 0.032 + side * 40, 3) - 0.5) * 34 + (noise(z * 0.11, side * 9) - 0.5) * 9);
  return side > 0 ? lerp(s, QUAY.x, inVillage(z)) : s;
}

function base(x: number, z: number): number {
  const side = x < 0 ? -1 : 1, d = Math.abs(x) - shoreX(side, z), n = fbm(x * 0.013 + 5, z * 0.013), f = fbm(x * 0.075, z * 0.075) - 0.5, v = side > 0 ? inVillage(z) : 0;
  let h: number;
  if (d <= 0) h = lerp(-0.4, -14, smooth(0, -64, d)) - 5.6 * v * smooth(1, 0.2, d + 1) * smooth(-60, -20, d);
  else {
    // Cliffs of uneven height on the headland in the west, a gentler shore in the east
    const cliff = side < 0 ? 17 + 13 * noise(z * 0.021 + 9, 4) : lerp(9 + 8 * noise(z * 0.024, 8), 0, v), foot = 3 + 6 * noise(z * 0.05, 11);
    h = 0.3 + 1.5 * smooth(0, foot, d) + cliff * smooth(foot * 0.6, foot + 13 + 12 * noise(z * 0.04, 2), d) + f * 1.6 * smooth(4, 30, d);
    // Behind the edge the hills take over, whatever the cliff was
    const hill = side < 0 ? 22 + 62 * n * smooth(20, 260, d) : lerp(9, 4, v * smooth(140, 60, d)) + 78 * n * smooth(20, 260, d - 20 * v);
    h = lerp(h, hill + f * 1.6, smooth(14, 90, d));
  }
  // Under the side spans the ground climbs towards the anchorages
  const a = Math.abs(x);
  if (a > 212) {
    const up = a < 262 ? lerp(0.3, 13, smooth(209, 262, a)) : a < 300 ? lerp(13, 25, (a - 262) / 38) : lerp(25, 37.8, smooth(299, 316, a));
    h = lerp(h, up + f * 1.2 * smooth(330, 300, a), smooth(48, 15, Math.abs(z)) * smooth(400, 345, a));
  }
  const level = (cx: number, cz: number, r: number, fall: number, y: number): void => { h = lerp(h, y, smooth(r + fall, r, Math.hypot(x - cx, z - cz))); };
  level(VIEW.x, VIEW.z, VIEW.r, 26, VIEW.y); level(BATTERY.x, BATTERY.z, BATTERY.r, 22, BATTERY.y);
  if (side > 0) for (const [tx, tz, ty] of TERRACES) level(tx, tz, 7, 8, ty);
  // The rock with the old tower
  const isle = Math.hypot(x - ISLET.x, z - ISLET.z) * (0.82 + 0.36 * noise(x * 0.09, z * 0.09));
  if (isle < ISLET.r + 20) h = Math.max(h, lerp(ISLET.y + f * 0.5, -14, smooth(ISLET.r - 3, ISLET.r + 19, isle)));
  if (side > 0 && a >= QUAY.x + 1 && z > QUAY.z0 - 14 && z < QUAY.z1 + 14) h = lerp(h, QUAY.y - 0.06, smooth(QUAY.x + QUAY.apron + 13, QUAY.x + QUAY.apron, a) * smooth(QUAY.z0 - 14, QUAY.z0, z) * smooth(QUAY.z1 + 14, QUAY.z1, z));
  return h;
}

let grid: Float32Array | undefined;
export function heights(): Float32Array {
  if (grid) return grid;
  const b = roadBeds(), h = new Float32Array(RES * RES);
  for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) {
    const k = j * RES + i, y = base(i - SIZE / 2, j - SIZE / 2);
    h[k] = Math.round((b.d[k]! < 17 ? lerp(b.y[k]!, y, smooth(1.2, 17, b.d[k]!)) : y) * 100) / 100;
  }
  return (grid = h);
}
/** Height of the ground, the same as in the terrain. */
export function ground(x: number, z: number): number {
  const h = heights(), u = Math.min(RES - 1.001, Math.max(0, x + SIZE / 2)), v = Math.min(RES - 1.001, Math.max(0, z + SIZE / 2)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * RES + i;
  return (h[k]! * (1 - a) + h[k + 1]! * a) * (1 - b) + (h[k + RES]! * (1 - a) + h[k + RES + 1]! * a) * b;
}

function pack(bytes: Uint8Array): string {
  const z = deflateSync(bytes, { level: 4 });
  let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
}
export function sculpt(): string {
  const h = heights(), d = new Int16Array(h.length);
  for (let i = 0; i < h.length; i++) d[i] = Math.round(h[i]! * 100);
  return pack(new Uint8Array(d.buffer));
}
/** paint0 gravel of tracks, verges and the viewpoint, paint1 shingle along the water, paint2 floor of the woods, paint3 bare rock. */
export function paint(): string {
  const d = new Uint8Array(PAINT * PAINT * 4), b = roadBeds();
  for (let j = 0; j < PAINT; j++) for (let i = 0; i < PAINT; i++) {
    const x = (i / (PAINT - 1) - 0.5) * SIZE, z = (j / (PAINT - 1) - 0.5) * SIZE, q = (j * PAINT + i) * 4, n = fbm(x * 0.11, z * 0.11), h = ground(x, z), k = Math.round(z + SIZE / 2) * RES + Math.round(x + SIZE / 2), near = b.d[k]!;
    const verge = b.paved[k] ? smooth(2.4, 0.4, near) : smooth(1.4, -0.4, near) * (0.75 + 0.5 * n);
    const place = Math.max(smooth(VIEW.r + 2, VIEW.r - 3, Math.hypot(x - VIEW.x, z - VIEW.z) + (n - 0.5) * 8), 0.8 * smooth(BATTERY.r, 4, Math.hypot(x - BATTERY.x, z - BATTERY.z) + (n - 0.5) * 12));
    const village = x > QUAY.x && x < QUAY.x + QUAY.apron + 14 && z > QUAY.z0 - 6 && z < QUAY.z1 + 6 ? 1 : 0, slope = Math.hypot(ground(x + 2, z) - ground(x - 2, z), ground(x, z + 2) - ground(x, z - 2)) / 4;
    d[q] = 255 * clamp(Math.max(verge, place, village));
    d[q + 1] = 255 * smooth(3.2, 1.1, h + (n - 0.45) * 2.4);
    d[q + 2] = 255 * clamp(woods(x, z) * 1.3) * smooth(5, 9, h);
    d[q + 3] = 255 * smooth(0.62, 0.95, slope + (n - 0.5) * 0.5);
  }
  return pack(d);
}
/** Density of the forest, 0..1. */
export function woods(x: number, z: number): number {
  const a = Math.abs(x), d = a - shoreX(x < 0 ? -1 : 1, z);
  return clamp((fbm(x * 0.012 + 20, z * 0.012) - 0.36) * 5) * smooth(22, 46, d) * smooth(26, 44, Math.abs(z) + (a > 345 ? 30 : 0)) * smooth(VIEW.r + 6, VIEW.r + 26, Math.hypot(x - VIEW.x, z - VIEW.z));
}
/** Metres to the next road, 1000 when none is near. */
export const besideRoad = (x: number, z: number): number => roadBeds().d[Math.round(z + SIZE / 2) * RES + Math.round(x + SIZE / 2)] ?? 1e3;
export { OLD };
