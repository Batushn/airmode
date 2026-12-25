// The ground of Lighthouse Cape. The sea has almost cut the cape off: a cleft runs through its neck, the lighthouse stands on the far side.
// Land in the north, sea in the south, a cove in the west, the fishing harbour in the east. x east, z south, metres, the sea lies at 0.
import { deflateSync } from 'fflate';
import type { TerrainOp, Vec3 } from '../../core/types';

export type XZ = [x: number, z: number];
export const SIZE = 900, N = 1025;
const DEG = Math.PI / 180;
/** Euler yaw that turns local -Z into the direction (dx, dz). */
export const facing = (dx: number, dz: number): number => Math.atan2(-dx, -dz) / DEG;

export const LIGHT: XZ = [22, 92], YARD = 37;
/** Middle of the stone bridge over the cleft and the height of its ends. */
export const BRIDGE: XZ = [22, -52], BRIDGE_Y = 33.4;
export const HARBOUR: XZ = [176, -160], QUAY = 2.6;
export const SPAWN: XZ = [-22, -82], SPAWN_YAW = facing(-0.12, 0.99);
export const HELIPAD: XZ = [40, 46];
export const TOWER: XZ = [-104, -262];
export const CARS: XZ = [48, -112];

/** Shoreline from west to east, land on the left hand side. */
const SHORE: XZ[] = [[-560, -122], [-440, -121], [-350, -122], [-308, -118], [-272, -98], [-242, -76], [-208, -82], [-180, -120], [-150, -152], [-108, -164], [-70, -146], [-48, -108], [-38, -78], [-44, -46], [-60, -14], [-70, 24], [-66, 62], [-46, 98], [-18, 128], [16, 146], [52, 140], [80, 114], [92, 78], [88, 40], [78, 8], [80, -20], [90, -48],
  [104, -82], [124, -114], [152, -132], [190, -138], [222, -122], [244, -86], [270, -62], [300, -72], [330, -100], [364, -110], [410, -109], [560, -110]];
export const CLEFT: XZ[] = [[-110, -58], [-72, -59], [-38, -61], [0, -48], [40, -56], [74, -48], [130, -46]];
const CLEFT_HALF = 7;
const HARBOUR_AXIS: XZ[] = [[168, -60], [166, -150], [172, -215], [150, -290]];
/** What the top of the land aims for. */
const TOPS: [x: number, z: number, h: number][] = [[22, 92, 37], [-20, 50, 35], [60, 30, 34], [30, -20, 33], [22, -90, 33], [-30, -100, 34.6], [0, -170, 37], [20, -205, 38], [-150, -230, 46], [-104, -262, 49], [-250, -110, 39], [-380, -200, 42], [130, -310, 52], [270, -100, 34], [380, -190, 40], [20, -300, 45], [-90, -350, 64], [-230, -260, 57], [250, -250, 50], [40, -400, 48], [200, -430, 48]];

/** Roads: x, z, height. */
type Bend = [x: number, z: number, y: number];
export const ROAD_N: Bend[] = [[66, -470, 42], [52, -400, 45], [30, -330, 46], [12, -262, 42], [20, -205, 38], [32, -150, 35.2], [27, -110, 33.7], [22, -71, BRIDGE_Y]];
export const ROAD_S: Bend[] = [[22, -33, BRIDGE_Y], [12, -4, 34], [2, 36, 35.4], [6, 62, 36.7], [18, 76, YARD]];
export const ROAD_H: Bend[] = [[20, -205, 38], [80, -238, 35.6], [125, -262, 30.8], [160, -260, 25.6], [182, -234, 19], [178, -206, 12], [166, -182, 6.2], [170, -164, QUAY]];
const ROADS = [ROAD_N, ROAD_S, ROAD_H];

/** Rocks in the sea; the shoal around them makes the surf break. Radius of the foot. */
export const EYE = { at: [-128, 34] as XZ, yaw: facing(-0.52, 0.86), width: 40, height: 44, thick: 15, hole_w: 15, hole_h: 19, hole_y: 4.5 };
export const ARCH = { at: [18, 163] as XZ, yaw: 90, width: 46, height: 29, thick: 13, hole_w: 19, hole_h: 17, hole_y: 1.5 };
export const STACKS: { at: XZ; yaw: number; width: number; thick: number; height: number; seed: number }[] = [
  { at: [-104, 112], yaw: 30, width: 15, thick: 12, height: 34, seed: 3 }, { at: [-58, 158], yaw: 70, width: 11, thick: 9, height: 19, seed: 5 }, { at: [-152, 86], yaw: 10, width: 9, thick: 7, height: 12, seed: 8 },
  { at: [128, 34], yaw: 100, width: 17, thick: 12, height: 27, seed: 11 }, { at: [146, 58], yaw: 40, width: 10, thick: 8, height: 13, seed: 14 }, { at: [-196, 14], yaw: 60, width: 13, thick: 10, height: 21, seed: 17 }, { at: [-262, -24], yaw: 20, width: 20, thick: 13, height: 33, seed: 21 },
  { at: [276, 6], yaw: 80, width: 16, thick: 11, height: 24, seed: 24 }, { at: [330, 12], yaw: 0, width: 10, thick: 8, height: 14, seed: 26 },
];
const SHOALS: [x: number, z: number, r: number, top: number][] = [
  ...[-11, 0, 11].map((s): [number, number, number, number] => [EYE.at[0] + Math.cos(EYE.yaw * DEG) * s, EYE.at[1] - Math.sin(EYE.yaw * DEG) * s, Math.abs(s) > 1 ? 10 : 6, Math.abs(s) > 1 ? 0.5 : -1.2]),
  [ARCH.at[0], ARCH.at[1] + 17, 8, 0.5],
  ...STACKS.map((s): [number, number, number, number] => [...s.at, (s.width + s.thick) * 0.27, 0.4]),
  [-146, 6, 4, 0.7], [-88, 142, 4, 0.5], [-30, 176, 5, 0.6], [60, 172, 4, 0.8], [112, 104, 4, 0.6], [104, 84, 3, 0.7], [-98, 60, 4, 0.5], [-226, 40, 5, 0.6], [-90, -20, 4, 0.5], [214, -70, 5, 0.7], [236, -40, 4, 0.5], [110, -20, 4, 0.6], [-176, -60, 5, 0.6],
];

/** The pilots stand on a knoll at the rim, in front of it the ground falls away so that the cleft, the bridge and the light are in view. */
const KNOLL = 36;
/** Level ground: x, z, radius, blend, height. */
const PADS: [number, number, number, number, number][] = [
  [26, 88, 19, 13, YARD], [22, -76, 5, 10, BRIDGE_Y], [22, -28, 5, 10, BRIDGE_Y], [SPAWN[0], SPAWN[1], 3, 6, KNOLL], [47, 115, 8, 13, 35.3], [HELIPAD[0], HELIPAD[1], 8, 10, 35.2], [CARS[0], CARS[1], 9, 12, 33.7], [HARBOUR[0], HARBOUR[1], 17, 12, QUAY], [208, -156, 9, 9, QUAY], [142, -160, 9, 9, QUAY], [TOWER[0], TOWER[1], 9, 16, 49],
];

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const TABLE = (() => { const t = new Float32Array(65536); let s = 77; for (let i = 0; i < t.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; t[i] = (s >>> 8) / 8388608 - 1; } return t; })();
/** Value noise, -1..1. */
function noise(x: number, z: number, seed: number): number {
  const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), r = (p: number, q: number): number => TABLE[(p * 73 + q * 9277 + seed * 4099) & 65535]!;
  return lerp(lerp(r(i, j), r(i + 1, j), u), lerp(r(i, j + 1), r(i + 1, j + 1), u), v);
}
/** Round curve through the points, about `step` metres between two samples. */
function curve(p: XZ[], step = 6): XZ[] {
  const out: XZ[] = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[Math.max(0, i - 1)]!, b = p[i]!, c = p[i + 1]!, d = p[Math.min(p.length - 1, i + 2)]!, n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k++) { const t = k / n, f = (q: 0 | 1): number => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t); out.push([f(0), f(1)]); }
  }
  out.push(p.at(-1)!);
  return out;
}
/** Distance to a line and where along it (segment index plus fraction). */
function near(p: readonly (readonly number[])[], x: number, z: number): [d: number, at: number, side: number] {
  let best = 1e18, at = 0, side = 1;
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i]!, b = p[i + 1]!, ex = b[0]! - a[0]!, ez = b[1]! - a[1]!, t = clamp(((x - a[0]!) * ex + (z - a[1]!) * ez) / (ex * ex + ez * ez)), dx = x - a[0]! - ex * t, dz = z - a[1]! - ez * t, d = dx * dx + dz * dz;
    if (d < best) { best = d; at = i + t; side = ex * dz - ez * dx > 0 ? -1 : 1; }
  }
  return [Math.sqrt(best), at, side];
}

// The wide shapes on a coarser grid, everything with detail on the full one
const M = 257, grid = (f: (x: number, z: number) => number): ((i: number, j: number) => number) => {
  const g = new Float32Array(M * M), k = (N - 1) / (M - 1);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) g[j * M + i] = f((i / (M - 1) - 0.5) * SIZE, (j / (M - 1) - 0.5) * SIZE);
  return (i, j) => { const u = Math.min(M - 1.001, i / k), v = Math.min(M - 1.001, j / k), a = Math.floor(u), b = Math.floor(v), s = u - a, t = v - b, o = b * M + a; return lerp(lerp(g[o]!, g[o + 1]!, s), lerp(g[o + M]!, g[o + M + 1]!, s), t); };
};

function build(): Float32Array {
  const h = new Float32Array(N * N), shoreLine = curve(SHORE), cleftLine = curve(CLEFT), axis = curve(HARBOUR_AXIS), roads = ROADS.map((r) => ({ r, line: curve(r.map(([x, z]): XZ => [x, z]), 4), n: 0 }));
  const shore = grid((x, z) => { const [d, , s] = near(shoreLine, x, z); return d * s; }), cleft = grid((x, z) => near(cleftLine, x, z)[0]), valley = grid((x, z) => near(axis, x, z)[0]);
  const top = grid((x, z) => { let a = 0, b = 0; for (const [px, pz, y] of TOPS) { const w = 1 / ((x - px) ** 2 + (z - pz) ** 2 + 500) ** 1.6; a += w * y; b += w; } return a / b; });
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i / (N - 1) - 0.5) * SIZE, z = (j / (N - 1) - 0.5) * SIZE;
    if (x * x + z * z > 432 * 432) continue;
    const dv = valley(i, j), inHarbour = 1 - smooth(34, 70, dv);
    // Buttresses, gullies and single blocks along the edge
    const rib = 1 - Math.abs(noise(x / 15 + 3, z / 15, 5)) * 2.4;
    const rough = (6.5 * noise(x / 44, z / 44, 1) + 4 * noise(x / 19, z / 19, 2) + 3.8 * rib + 1.1 * noise(x / 4.6, z / 4.6, 4)) * (1 - 0.85 * inHarbour);
    let d = shore(i, j) + rough;
    const open = d;
    d = Math.min(d, cleft(i, j) - CLEFT_HALF + rough * 0.3);
    const P = top(i, j) + 2.1 * noise(x / 46, z / 46, 7) + 0.3 * noise(x / 9, z / 9, 8);
    let y: number;
    if (d <= 0) y = Math.max(-11, -0.3 - 0.16 * -d) + 0.5 * noise(x / 12, z / 12, 9) * clamp(-d / 12);
    else {
      // Shingle in the west cove, everywhere else the cliff stands in the water
      const beach = 26 * Math.exp(-((x + 108) ** 2 + (z + 152) ** 2) / 3200), e = Math.max(0, d - beach), slump = Math.max(0, noise(x / 27, z / 27, 21) - 0.15), w = (3 + P * 0.2) * (1 + 1.1 * slump), t = clamp(e / w), foot = Math.min(2.4, 0.1 * Math.min(d, beach + 6));
      y = foot + (P - foot) * (1 - (1 - t) ** 1.8);
      // Layers of the rock: ledges every few metres
      const s = y / 6.4 + 0.7 * noise(x / 70, z / 70, 11) + 0.18 * noise(x / 7, z / 7, 12), f = s - Math.floor(s), step = (Math.floor(s) + smooth(0.1, 0.55, f) - s) * 6.4;
      y += step * (0.62 + 0.3 * noise(x / 33, z / 33, 22)) * smooth(0.03, 0.16, t) * (1 - smooth(0.55, 0.92, t));
      // the turf leans over the edge
      y -= 1.3 * Math.exp(-Math.max(0, e - w) / 9) * smooth(0.7, 1, t);
      const slope = 1.5 * (1 - Math.exp(-open / 8)) + 0.055 * open + 0.0011 * open * open + 0.0075 * Math.max(0, dv - 26) ** 2 + 0.2 * noise(x / 14, z / 14, 13);
      const k = clamp(0.5 + (slope - y) / 10);
      y = lerp(slope, y, k) - 5 * k * (1 - k);
    }
    for (const [sx, sz, r, t] of SHOALS) { const q = Math.hypot(x - sx, z - sz) + 3.4 * noise(x / 7, z / 7, 15) + 1.2 * noise(x / 2.6, z / 2.6, 16); if (q < r + 14) y = Math.max(y, t - Math.max(0, q - r) * 0.55 + 0.7 * noise(x / 3.4, z / 3.4, 17)); }
    { const dx = x - SPAWN[0], dz = z - SPAWN[1], q = Math.hypot(dx, dz), front = smooth(-0.35, 0.15, dz / (q + 0.01)) * (1 - smooth(26, 38, q)); if (front > 0) y = lerp(y, Math.min(y, KNOLL - 0.3 - 0.15 * q), front); }
    for (const [px, pz, r, f, level] of PADS) { const q = Math.hypot(x - px, z - pz); if (q < r + f) y = lerp(level, y, smooth(r, r + f, q)); }
    h[j * N + i] = y;
  }
  // Road beds: only the samples next to the line
  for (const { r, line } of roads) {
    const cum = line.map((p) => { const [, at] = near(r, p[0], p[1]), k = Math.min(r.length - 2, Math.floor(at)); return lerp(r[k]![2], r[k + 1]![2], at - k); }), reach = 12, seen = new Set<number>();
    for (const [lx, lz] of line) for (let j = Math.max(0, Math.floor(((lz - reach) / SIZE + 0.5) * (N - 1))); j <= Math.min(N - 1, ((lz + reach) / SIZE + 0.5) * (N - 1)); j++) for (let i = Math.max(0, Math.floor(((lx - reach) / SIZE + 0.5) * (N - 1))); i <= Math.min(N - 1, ((lx + reach) / SIZE + 0.5) * (N - 1)); i++) {
      const o = j * N + i;
      if (seen.has(o)) continue;
      seen.add(o);
      const x = (i / (N - 1) - 0.5) * SIZE, z = (j / (N - 1) - 0.5) * SIZE, [d, at] = near(line, x, z), k = Math.min(line.length - 2, Math.floor(at)), y = lerp(cum[k]!, cum[k + 1]!, at - k);
      // Never fill the cleft at the bridge heads
      if (d < reach && !(near(cleftLine, x, z)[0] < 17.5)) h[o] = lerp(y, h[o]!, smooth(2.3, reach, d));
    }
  }
  return h;
}
const heights = build();
/** The ground within 300 m of the origin, as the simulator has it. */
export function ground(x: number, z: number): number {
  const u = Math.min(N - 1.001, Math.max(0, (x / SIZE + 0.5) * (N - 1))), v = Math.min(N - 1.001, Math.max(0, (z / SIZE + 0.5) * (N - 1))), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * N + i;
  return lerp(lerp(heights[k]!, heights[k + 1]!, a), lerp(heights[k + N]!, heights[k + N + 1]!, a), b);
}
export const over = (x: number, z: number, y: number): Vec3 => [x, ground(x, z) + y, z];

const INNER = 300, OUTER = 430;
/** Outside the ring the coast of the generator goes on, inside it is flattened to 0 and the plan above is added. */
export const OPS: TerrainOp[] = [
  { op: 'flat', height: 8 }, { op: 'fbm', amp: 7, freq: 0.004, octaves: 5, seed: 6, warp: 0.3, gain: 0.45 },
  { op: 'coast', angle: 180, offset: -118, width: 70, depth: 11, cliff: 34, noise: 0.3 },
  { op: 'mask_radial', x: 0, z: 0, inner: INNER, outer: OUTER, target: 0 },
  ...ROADS.map((r): TerrainOp => ({ op: 'path', points: r.map(([x, z]): XZ => [x, z]), width: 3.6, falloff: 3, smooth: 60 })),
  // Trodden paths to the edge above the cleft, where the pilots stand, and around the light
  { op: 'path', points: [[27, -100], [8, -96], [-10, -90], SPAWN], width: 1.6, falloff: 1.5, smooth: 20 }, { op: 'path', points: [[SPAWN[0] - 2.4, SPAWN[1] - 1], [SPAWN[0] + 2.4, SPAWN[1] + 1]], width: 4.5, falloff: 1.5, smooth: 20 }, { op: 'path', points: [SPAWN, [SPAWN[0] + 1.5, SPAWN[1] + 7], [SPAWN[0] + 3, SPAWN[1] + 14]], width: 4, falloff: 3, smooth: 20 },
  { op: 'path', points: [[18, 78], [8, 84], [3, 100], [-6, 118]], width: 1.4, falloff: 1.5, smooth: 20 },
];
export function sculpt(): string {
  const cm = new Int16Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const r = Math.hypot((i / (N - 1) - 0.5) * SIZE, (j / (N - 1) - 0.5) * SIZE);
    if (r < OUTER) cm[j * N + i] = Math.round((1 - smooth(INNER, OUTER, r)) * heights[j * N + i]! * 100);
  }
  const z = deflateSync(new Uint8Array(cm.buffer), { level: 1 });
  let s = '';
  for (let i = 0; i < z.length; i += 0x8000) s += String.fromCharCode(...z.subarray(i, i + 0x8000));
  return btoa(s);
}
