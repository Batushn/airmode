// The valley floor of the power station. Heights are exact here, so that buildings, tests and courses can read them.
import { deflateSync } from 'fflate';
import { A, B, C, COAL, POND, RAIL_Z, ROADS, STATION, type XZ, YARD } from './plan';

export const SIZE = 768, RES = 513;
const CELL = SIZE / (RES - 1), PAINT = 512;

const hash = (x: number, z: number): number => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x: number, z: number): number => { const i = Math.floor(x), j = Math.floor(z), e = (t: number) => t * t * (3 - 2 * t), u = e(x - i), v = e(z - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const fbm = (x: number, z: number): number => noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1) * 0.3 + noise(x * 4.3, z * 4.3 + 3) * 0.15;
const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const inRect = (x: number, z: number, x0: number, z0: number, x1: number, z1: number): number => Math.min(x - x0, x1 - x, z - z0, z1 - z);
function toLine(p: XZ[], x: number, z: number): number {
  let d = 1e9;
  for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1]!, [bx, bz] = p[i]!, l = (bx - ax) ** 2 + (bz - az) ** 2, t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l); d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az))); }
  return d;
}
/** 1 on a ploughed road, 0 a metre beside it. */
const road = (x: number, z: number): number => { let k = 0; for (const [w, p] of ROADS) k = Math.max(k, clamp((w + 1.1 - toLine(p, x, z)) / 2.2)); return k; };
/** Slabs stand on level ground. */
const FLAT: [number, number, number, number][] = [[STATION.x - 38, STATION.z - 34, STATION.x + 38, STATION.z + 36], [122, RAIL_Z - 16, 178, RAIL_Z + 16], [168, 26, 184, 46]];

function shape(x: number, z: number): number {
  const out = Math.hypot(Math.max(YARD.x0 - x, x - YARD.x1, 0), Math.max(YARD.z0 - z, z - YARD.z1, 0));
  // Valley sides, cut open for the railway in the east and the road in the south
  const gap = Math.min(x > 0 ? Math.abs(z - RAIL_Z) : 1e9, z > 0 ? Math.abs(x - ROADS[0]![1][z > 300 ? 1 : 2]![0]) : 1e9);
  let h = out ? (30 + 26 * noise(x * 0.008 + 3, z * 0.008)) * smooth(0, 120, out) * (0.62 + 0.6 * fbm(x * 0.021, z * 0.021)) * (0.05 + 0.95 * smooth(9, 62, gap)) : 0;
  let level = clamp((gap - 5) / 5);
  for (const [x0, z0, x1, z1] of FLAT) level = Math.min(level, clamp(-inRect(x, z, x0, z0, x1, z1) / 4));
  for (const t of [A, B, C]) level = Math.min(level, clamp((Math.hypot(x - t.x, z - t.z) - 43) / 5));
  // Drifts, flat where the plough went
  const plough = road(x, z);
  h += level * (1 - plough) * ((fbm(x * 0.045, z * 0.045) - 0.42) * 1.1 + (fbm(x * 0.22, z * 0.22) - 0.5) * 0.35) + 0.1 * level * (1 - plough);
  for (const [cx, cz, rx, rz, top] of COAL) { const d = Math.hypot((x - cx) / rx, (z - cz) / rz) * (0.88 + 0.24 * fbm(x * 0.07, z * 0.07)); if (d < 1) h += top * Math.min(1, (1 - d) * 1.9) * (0.86 + 0.28 * fbm(x * 0.12 + 5, z * 0.12)); }
  // Cooling pond: slope of concrete slabs around a level bed
  const pond = inRect(x, z, POND.x - POND.hx, POND.z - POND.hz, POND.x + POND.hx, POND.z + POND.hz);
  if (pond > -7) h = h * smooth(0, -7, pond) + smooth(-1.5, 5, pond) * -3.4;
  return h;
}

let grid: Float32Array | undefined;
export const heights = (): Float32Array => {
  if (!grid) { grid = new Float32Array(RES * RES); for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) grid[j * RES + i] = Math.round(shape(i * CELL - SIZE / 2, j * CELL - SIZE / 2) * 100) / 100; }
  return grid;
};
/** Height of the ground, the same as in the terrain. */
export function ground(x: number, z: number): number {
  const h = heights(), u = Math.min(RES - 1.001, Math.max(0, (x + SIZE / 2) / CELL)), v = Math.min(RES - 1.001, Math.max(0, (z + SIZE / 2) / CELL)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * RES + i;
  return (h[k]! * (1 - a) + h[k + 1]! * a) * (1 - b) + (h[k + RES]! * (1 - a) + h[k + RES + 1]! * a) * b;
}

function pack(bytes: Uint8Array): string {
  const z = deflateSync(bytes, { level: 6 });
  let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
}
export function sculpt(): string {
  const h = heights(), d = new Int16Array(h.length);
  for (let i = 0; i < h.length; i++) d[i] = Math.round(h[i]! * 100);
  return pack(new Uint8Array(d.buffer));
}
/** paint0 coal, paint1 ploughed asphalt, paint2 dirty trodden snow, paint3 wild ground where stalks stick out of the snow. */
export function paint(): string {
  const d = new Uint8Array(PAINT * PAINT * 4);
  for (let j = 0; j < PAINT; j++) for (let i = 0; i < PAINT; i++) {
    const x = (i / (PAINT - 1) - 0.5) * SIZE, z = (j / (PAINT - 1) - 0.5) * SIZE, q = (j * PAINT + i) * 4, n = fbm(x * 0.12, z * 0.12), way = road(x, z);
    let coal = 0;
    for (const [cx, cz, rx, rz] of COAL) coal = Math.max(coal, clamp((1.12 - Math.hypot((x - cx) / rx, (z - cz) / rz)) * 5));
    // The wind has swept the western flanks of the heaps bare, snow stays in the lee
    d[q] = 255 * coal * clamp(0.25 + (ground(x + 2.5, z + 1) - ground(x - 2.5, z - 1)) * 0.55 + (n - 0.42) * 2.6);
    // Packed snow stays in patches between the wheel tracks
    d[q + 1] = 255 * way * clamp(0.42 + 0.95 * fbm(x * 0.17, z * 0.17));
    const beside = clamp(1 - Math.abs(way - 0.4) * 2.2), dust = clamp(1.35 - Math.hypot((x - 226) / 62, (z - 56) / 66)) * 1.4;
    d[q + 2] = 255 * clamp(Math.max(beside * 0.85, dust * n * 1.3, way * 0.8));
    const yard = inRect(x, z, YARD.x0, YARD.z0, YARD.x1, YARD.z1);
    d[q + 3] = 255 * clamp((yard > 0 ? smooth(0.55, 0.7, noise(x * 0.035 + 9, z * 0.035) * 0.8 + 0.2 * noise(x * 0.16, z * 0.16)) : 1) - way * 2 - coal);
  }
  return pack(d);
}
