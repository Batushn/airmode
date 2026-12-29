// Heights and paint of the terrain as the packed fields of a TerrainDef.
import { deflateSync } from 'fflate';
import { EW, G, heights, KING, NS, QUAY, ROAD, SIZE, SQ, WEST_X, WING } from './plan';

function pack(bytes: Uint8Array): string {
  const z = deflateSync(bytes, { level: 1 }); let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
}
export function sculpt(): string { const h = heights(), d = new Int16Array(h.length); for (let i = 0; i < h.length; i++) d[i] = Math.round(h[i]! * 100); return pack(new Uint8Array(d.buffer)); }

// ───────── noise for the wear of the square

const hash = (i: number, j: number): number => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const value = (x: number, z: number): number => {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - s) + hash(i + 1, j) * s) * (1 - t) + (hash(i, j + 1) * (1 - s) + hash(i + 1, j + 1) * s) * t;
};
/** Value noise in three octaves, 0..1, features of about `size` metres. */
export const fbm = (x: number, z: number, size: number): number => 0.55 * value(x / size, z / size) + 0.3 * value(x / size * 2.1 + 5.3, z / size * 2.1 - 1.7) + 0.15 * value(x / size * 4.3 - 9.1, z / size * 4.3 + 3.3);
const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const seg = (x: number, z: number, ax: number, az: number, bx: number, bz: number): number => { const ux = bx - ax, uz = bz - az, t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz)); return Math.hypot(x - ax - ux * t, z - az - uz * t); };

/** Where people walk across the square: the axis from the arch to the river, from the arch to the corners where the trams stop, along the road. */
export const ROUTES: [ax: number, az: number, bx: number, bz: number, width: number][] = [
  [0, -10, 0, 66, 7], [0, 94, 0, 176, 8], [-6, -10, -84, 146, 5], [6, -10, 84, 146, 5], [-86, 147, 86, 147, 6], [-16, 80, -86, 60, 4], [16, 80, 86, 92, 4],
];
/** Patches laid again after works in the paving: x0, z0, x1, z1. */
export const REPAIRS: [number, number, number, number][] = [
  [-62, 18, -50, 26], [34, 4, 46, 10], [52, 102, 58, 118], [-32, 126, -18, 132], [-74, 88, -68, 104], [18, 40, 26, 46], [-42, 30, -38, 64], [62, 30, 70, 36], [-8, 134, 6, 140], [70, 128, 80, 134],
];
/** The fronts of the arcades round the square, for the dirt at their feet. */
const front = (x: number, z: number): number => Math.min(z > -14 && z < 129 ? Math.abs(Math.abs(x) - SQ.x1) : 99, Math.abs(x) < SQ.x1 + 1 ? Math.abs(z - SQ.z0) : 99);

/** Worn, dirtier and damper limestone, 0..1. */
export function aged(x: number, z: number): number {
  if (x < SQ.x0 - WING - 30 || x > SQ.x1 + WING + 30 || z < SQ.z0 - 2 || z > QUAY + 1) return 0;
  const breakup = 0.75 + 0.5 * (fbm(x + 300, z - 120, 7) - 0.5);
  // Broad stains of older stone and grime
  const blot = 1 - (1 - smooth(0.56, 0.66, fbm(x, z, 15)) * 0.5) * (1 - smooth(0.42, 0.78, fbm(x + 90, z - 40, 46)) * 0.32);
  // Routes: polished and greyer where feet go
  let route = 0; for (const [ax, az, bx, bz, w] of ROUTES) route = Math.max(route, 1 - smooth(w * 0.35, w, seg(x, z, ax, az, bx, bz)));
  // Around the king, where people stand and sit on the steps
  const kx = Math.abs(x - KING[0]) - 15, kz = Math.abs(z - KING[1]) - 13, ring = 1 - smooth(0, 7, Math.max(kx, kz));
  // Dirt at the feet of the arcades, the gutter along the road, spray and damp along the quay
  const foot = Math.exp(-front(x, z) / 2.2) * 0.7, gutter = z > 143 && z < ROAD.z0 ? 0.45 * smooth(143, 151, z) : 0, quay = z > ROAD.z1 ? 0.55 * smooth(QUAY - 7, QUAY - 0.5, z) + 0.25 * smooth(ROAD.z1, ROAD.z1 + 3, z) * (1 - smooth(ROAD.z1 + 3, ROAD.z1 + 6, z)) : 0;
  const wet = 1 - (1 - blot) * (1 - route * 0.55 * breakup) * (1 - ring * 0.42) * (1 - foot) * (1 - gutter) * (1 - quay);
  return clamp(wet * (0.8 + 0.4 * fbm(x - 77, z + 51, 3.5)));
}
/** Newer slabs where the paving was opened, straight edged. */
export function repaired(x: number, z: number): number {
  for (const [x0, z0, x1, z1] of REPAIRS) if (x > x0 && x < x1 && z > z0 && z < z1) return 1;
  return 0;
}

/** paint0 limestone of the square and the promenade, paint1 asphalt of the shore road and the streets with traffic, paint2 worn and damp stone, paint3 repairs. */
export function paint(): string {
  const n = 512, d = new Uint8Array(n * n * 4);
  const asphalt = new Set(['conceicao', 'comercio', 'aurea', 'prata']);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * SIZE, z = (j / (n - 1) - 0.5) * SIZE, q = (j * n + i) * 4;
    const square = x > SQ.x0 - WING - 30 && x < SQ.x1 + WING + 30 && z > SQ.z0 - 2 && z < QUAY + 1 && !(z > ROAD.z0 && z < ROAD.z1);
    const road = (z > ROAD.z0 + 0.3 && z < ROAD.z1 - 0.3) || (x > WEST_X - 2 && x < 130 && z < -30 && (EW.some((s) => asphalt.has(s.id) && Math.abs(z - s.z) < s.half - 1.6) || NS.some((s) => asphalt.has(s.id) && Math.abs(x - s.x) < s.half - 1.6)));
    // Rua Augusta: the pale calçada of the pedestrian street
    const augusta = Math.abs(x) < NS.find((s) => s.id === 'augusta')!.half - 0.4 && z < -30 && z > -458;
    d[q] = square || augusta ? 255 : 0; d[q + 1] = road ? 255 : 0;
    if (square) { d[q + 2] = Math.round(aged(x, z) * 255); d[q + 3] = repaired(x, z) * 255; }
  }
  void G;
  return pack(d);
}
