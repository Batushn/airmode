// The tuff as a solid: rock(x, y, z) > 0 inside the stone, ground(x, z) is the height of the terrain. Used offline only.
import { CASTLE, CHIMNEYS, CHURCH, CLEAR, EAST, FAR, FIN, GULLIES, HOTEL, HOUSE, LANES, SPAWN, SPAWN_YAW, TUNNEL, TWIN, VALLEY, WEST, type Chimney, type Reach } from '../plan';
import { cells, clamp, fbm2, hash, lerp, n2, n3, smooth } from '../../red-canyon/bake/noise';
import { bed, hardness, strata } from '../strata';
export { strata };

// ───────── plan of the valleys

const HALF = 560, N = 2 * HALF + 1;
const curve = (p: Reach[], step = 2): Reach[] => {
  const out: Reach[] = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[Math.max(0, i - 1)]!, b = p[i]!, c = p[i + 1]!, d = p[Math.min(p.length - 1, i + 2)]!, n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k++) { const t = k / n, f = (q: 0 | 1 | 2): number => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t); out.push([f(0), f(1), f(2)]); }
  }
  out.push(p.at(-1)!); return out;
};
const MAINLINE = curve(VALLEY), SIDES = GULLIES.map((g) => curve(g));
export const LINES = [MAINLINE, ...SIDES, ...FAR.map((g) => curve(g))];
const SOFT = 1 + SIDES.length;
const valleyX = (z: number): number => { let i = 0; while (i < MAINLINE.length - 2 && MAINLINE[i + 1]![1] > z) i++; return MAINLINE[i]![0]; };
/** Signed distance to the foot of the walls, place along the valley (metres, offset per valley) and height of the floor. */
const gD = new Float32Array(N * N).fill(200), gS = new Float32Array(N * N), gF = new Float32Array(N * N), gSoft = new Uint8Array(N * N);
const floorOf = (l: number, i: number, line: Reach[]): number => {
  const [x, z] = line[i]!, t = i / (line.length - 1);
  if (l >= SOFT) return plateau(x, z) - 3 - 17 * Math.sin(Math.PI * t) ** 0.7;
  if (l === 0) return 15 * smooth(40, 250, z) ** 1.25 - 2.5 * smooth(-150, -420, z);
  const mouth = line[0]!, y0 = 15 * smooth(40, 250, mouth[1]) ** 1.25 - 2.5 * smooth(-150, -420, mouth[1]);
  return y0 + (l === 3 ? 9 : 17) * smooth(0.12, 1, t);
};
LINES.forEach((line, l) => {
  let s = l * 1000 + 500; const R = 75;
  line.forEach(([x, z, w], i) => {
    if (i) s += Math.hypot(x - line[i - 1]![0], z - line[i - 1]![1]);
    const f = floorOf(l, i, line), r = R + w, a = line[Math.max(0, i - 1)]!, b = line[Math.min(line.length - 1, i + 1)]!, tx = b[0] - a[0], tz = b[1] - a[1], tl = Math.hypot(tx, tz) || 1;
    for (let j = Math.max(0, Math.floor(z - r + HALF)); j <= Math.min(N - 1, z + r + HALF); j++) for (let k = Math.max(0, Math.floor(x - r + HALF)); k <= Math.min(N - 1, x + r + HALF); k++) {
      const dx = k - HALF - x, dz = j - HALF - z, d = Math.hypot(dx, dz) - w, q = j * N + k;
      if (d < gD[q]!) { gD[q] = d; gS[q] = s + (dx * tx + dz * tz) / tl; gF[q] = f; gSoft[q] = l >= SOFT ? 1 : 0; }
    }
  });
});
/** Smooths a grid a few times: no steps where one valley hands over to the next. */
const blur = (g: Float32Array, rounds: number): void => { for (let r = 0; r < rounds; r++) { const o = g.slice(); for (let j = 2; j < N - 2; j++) for (let i = 2; i < N - 2; i++) { const q = j * N + i; g[q] = (o[q]! * 2 + o[q - 2]! + o[q + 2]! + o[q - 2 * N]! + o[q + 2 * N]!) / 6; } } };
blur(gF, 12); blur(gD, 2);
const bilinear = (g: Float32Array, x: number, z: number): number => { const u = clamp(x + HALF, 0, N - 1.001), v = clamp(z + HALF, 0, N - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = j * N + i; return lerp(lerp(g[q]!, g[q + 1]!, a), lerp(g[q + N]!, g[q + N + 1]!, a), b); };
const nearest = (g: ArrayLike<number>, x: number, z: number): number => g[clamp(Math.round(z + HALF), 0, N - 1) * N + clamp(Math.round(x + HALF), 0, N - 1)]!;

/** Place along the valley without the steps of the raster, which would cut the ribs into slats; nearest where one valley hands over to the next. */
const placeOf = (x: number, z: number): number => {
  const u = clamp(x + HALF, 0, N - 1.001), v = clamp(z + HALF, 0, N - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = j * N + i, p = gS[q]!, r = gS[q + 1]!, s = gS[q + N]!, t = gS[q + N + 1]!;
  return Math.max(p, r, s, t) - Math.min(p, r, s, t) < 6 ? lerp(lerp(p, r, a), lerp(s, t, a), b) : nearest(gS, x, z);
};

/** Height of the plateau without the valleys. */
export function plateau(x: number, z: number): number {
  const side = x - valleyX(clamp(z, -470, 236)) + 26 * n2(x / 70, z / 70, 43) * smooth(200, 280, z), R = Math.hypot(x, z);
  let h = lerp(WEST, EAST + 8 * smooth(100, 260, z), smooth(-22, 26, side));
  h += 3.2 * fbm2(x / 150, z / 150, 3, 40) + 1 * n2(x / 37, z / 37, 45) + 5 * smooth(330, 520, R) * (0.4 + n2(x / 130, z / 130, 47));
  // Terraced fields
  const q = h / 2.2, f = Math.floor(q); h = lerp(h, (f + smooth(0.6, 1, q - f)) * 2.2, 0.35);
  // The hill of Uçhisar carries the castle and its village
  const d = Math.hypot(x - CASTLE.x, z - CASTLE.z), t = Math.hypot(x - TWIN.x, z - TWIN.z), hill = CASTLE.base + 1.4 * n2(x / 22, z / 22, 48);
  h = lerp(h, hill, smooth(118, 52, d) ** 0.85); h = lerp(h, TWIN.base + 1, smooth(34, 14, t));
  return h;
}

// ───────── folded walls: a height field at half a metre

const M = 2 * N - 1, relief = new Float32Array(M * M), stone = new Float32Array(M * M), gully = new Float32Array(M * M);
/** Ribs side by side: 1 on the round crest, 0 in the sharp gully. The width of the ribs varies. */
function ribs(s: number, w: number, seed: number): { r: number; id: number } {
  const u = s / w, i = Math.floor(u), b = (k: number): number => k + 0.32 * (hash(k, seed, 5) - 0.5) * 2; let a = i, lo = b(i), hi = b(i + 1);
  if (u < lo) { a = i - 1; hi = lo; lo = b(a); } else if (u > hi) { a = i + 1; lo = hi; hi = b(a + 1); }
  const v = Math.abs(((u - lo) / (hi - lo)) * 2 - 1); return { r: 1 - v ** 1.9, id: a };
}
const clearOf = (x: number, z: number): number => { let k = 1; for (const [a, b, r] of CLEAR) k = Math.min(k, smooth(r, r + 5, Math.hypot(x - a, z - b))); return k; };
/** Nothing may sprout in front of doors, in the tunnel mouths and at the hotel. */
const quiet = (x: number, z: number): boolean => Math.hypot(x - CHURCH.x, z - CHURCH.z) < 30 || Math.hypot(x - HOUSE.x, z - HOUSE.z) < 24 || Math.hypot(x - HOTEL.x, z - HOTEL.z) < 26 || Math.hypot(x - FIN.x, z - FIN.z) < 34 || Math.hypot(x - TUNNEL.a[0], z - TUNNEL.a[2]) < 16 || Math.hypot(x - TUNNEL.b[0], z - TUNNEL.b[2]) < 16 || clearOf(x, z) < 1 || CHIMNEYS.some((c) => Math.hypot(x - c.x, z - c.z) < c.r * 2.2 + 4) || Math.hypot(x - CASTLE.x, z - CASTLE.z) < 80 || Math.hypot(x - TWIN.x, z - TWIN.z) < 34;
/** A spire left standing on a wall or at its foot. Families: 0 cone with a rounded tip, 1 dome of soft ash, 2 ridge that broke into steps, 3 cone under a flat dark cap,
 *  4 cone that lost a flank. One side is always steeper: the wind and the water took more there. */
interface Tooth { x: number; z: number; y: number; k: number; seed: number; kind: number; foot: number; ca: number; sa: number; st: number; la: number; tip: number; p: number; rc: number; ct: number }
/** A block that came down, half sunk into the slope. */
export interface Lump { x: number; z: number; y: number; s: number; h: number; seed: number }
const lane = (x: number, z: number, r: number): boolean => LANES.some(([a, b]) => Math.hypot(x - a, z - b) < r);
/** Runnels down a flank: the rain cuts grooves 2 to 3 m apart with sharp crests between them, deepest half way down, none at the tip. */
function rill(t: Tooth, a: number, r: number): number {
  const R = Math.max(1, (t.y - t.foot) / t.k), n = Math.max(5, Math.round((6.283 * R) / 2.6)), q = r / R;
  return Math.min(0.85, 0.09 * r) * smooth(0.06, 0.3, q) * smooth(1.2, 0.75, q) * Math.abs(Math.sin((a + 0.22 * n2(r / 4, t.seed, 4)) * n * 0.5 + t.seed));
}
function toothAt(t: Tooth, x: number, z: number): number {
  const dx = x - t.x, dz = z - t.z, u = dx * t.ca + dz * t.sa, v = -dx * t.sa + dz * t.ca, a = Math.atan2(v, u), side = 1 + 0.32 * Math.cos(a - t.la), H = t.y - t.foot;
  if (t.kind === 1) { const r = Math.hypot(u / t.st, v) / (H * (0.6 + 0.3 * t.tip) + 1.5); return t.y - H * r ** t.p * side - 0.25 * Math.abs(Math.sin(a * 2.5 + t.seed)) * r - 0.5 * rill(t, a, r * (H * (0.6 + 0.3 * t.tip) + 1.5)); }
  if (t.kind === 2) {
    // The crest falls in steps where joints cut it, with notches between
    const L = Math.min(8, (H / t.k) * t.st), q = (Math.abs(u) / L) * 3 + t.tip, f = Math.floor(q), step = (f + smooth(0.72, 0.95, q - f)) / 3, notch = Math.max(0, Math.sin(u * 1.9 + t.seed) - 0.55) * 1.6;
    return t.y - H * 0.75 * step - notch - t.k * side * Math.max(Math.abs(v) - 0.5, 0) * (1 + 0.12 * Math.sin(u * 0.8 + t.seed)) - t.k * Math.max(0, Math.abs(u) - L);
  }
  const r = Math.hypot(u / t.st, v), cone = t.y - t.k * side * (Math.sqrt(r * r + t.tip * t.tip) - t.tip) * (1 + 0.14 * Math.abs(Math.sin(a * 3.5 + t.seed + 0.5 * n2(r / 3, t.seed, 3)))) - rill(t, a, r);
  if (t.kind === 3) { const body = t.y - t.ct - t.k * 1.15 * side * Math.max(0, r - t.rc * 0.82) - rill(t, a, r), cap = t.y + 0.3 * (1 - (r / t.rc) ** 2); return lerp(cap, Math.min(body, t.y - t.ct + 0.2), smooth(t.rc - 0.25, t.rc + 0.12, r)); }
  // A flank sheared off along a steep plane, facing +u
  if (t.kind === 4) return Math.min(cone, t.y - H * 0.28 - t.p * (u - H * 0.08 / t.k));
  return cone;
}
/** Inside the flat cap of a capped spire: dark resistant stone. */
const capOf = (t: Tooth, x: number, y: number, z: number): number => { if (t.kind !== 3) return 0; const dx = x - t.x, dz = z - t.z, u = dx * t.ca + dz * t.sa, v = -dx * t.sa + dz * t.ca; return smooth(t.rc + 0.45, t.rc + 0.1, Math.hypot(u / t.st, v)) * smooth(t.y - t.ct - 0.5, t.y - t.ct + 0.1, y); };
function base(x: number, z: number): { h: number; w: number; r: number; u: number } {
  const wob = 5.5 * n2(x / 56, z / 56, 1) + 2.4 * n2(x / 19, z / 19, 2), d = bilinear(gD, x, z) + wob, F = bilinear(gF, x, z) + 0.7 * fbm2(x / 40, z / 40, 3, 53), P = plateau(x, z), H = Math.max(3, P - F), W = H * 0.78 + 4, u = d / W;
  if (u < -0.4 || u > 1.7) return { h: u < 0 ? F : P, w: 0, r: 1, u };
  const s = placeOf(x, z) + 5 * n2(x / 26, z / 26, 6) + 1.2 * n2(x / 7, z / 7, 7), side = (x - valleyX(z) > 0 ? 3 : 0), big = ribs(s, 13.5, 60 + side), mid = ribs(s + 40 * hash(big.id, 1, 4), 5.2, 70 + side), fine = ribs(s, 2.1, 80 + side);
  const env = smooth(-0.32, 0.28, u) * (1 - smooth(0.85, 1.5, u)), push = 0.62 * (big.r - 0.55) * (0.75 + 0.5 * hash(big.id, 2, side)) + 0.21 * (mid.r - 0.6) + 0.045 * (fine.r - 0.6);
  const v = u + push * env, f = smooth(-0.04, 1, v), crest = 2.2 * (hash(big.id, 3, side) - 0.35) * big.r * smooth(0.45, 0.8, v) * (1 - smooth(1.05, 1.5, u));
  // Loose fans at the foot
  const fan = 0.06 * smooth(-0.35, 0.05, u);
  return { h: F + (P - F) * clamp(f * (1 - fan) + fan) + crest, w: nearest(gSoft, x, z) ? 0 : smooth(-0.3, -0.16, u) * (1 - smooth(1.12, 1.42, u)), r: Math.min(big.r, 0.35 + 0.65 * mid.r), u };
}
const TEETH: Tooth[] = [], LUMPS: Lump[] = [];
for (let j = -44; j < 44; j++) for (let i = -44; i < 44; i++) {
  const x = (i + 0.15 + 0.7 * hash(i, j, 1)) * 12, z = (j + 0.15 + 0.7 * hash(i, j, 2)) * 12, h = hash(i, j, 3); if (quiet(x, z)) continue;
  const b = base(x, z), wall = b.u > 0 && b.u < 0.62; if (!(wall ? h < 0.62 * (0.4 + b.r) : b.u > -0.42 && b.u <= 0 && h < 0.26)) continue;
  // Soft domes belong to the walls; out on the floor they read as eggs, there the same place gets a low cone
  const k = hash(i, j, 6), was = k < 0.27 ? 0 : k < 0.5 ? 1 : k < 0.68 ? 2 : k < 0.84 ? 3 : 4, kind = !wall && was === 1 ? 0 : was, top = b.h + (kind === 1 ? 3.5 + 6.5 * hash(i, j, 4) : was === 1 ? 3 + 4 * hash(i, j, 4) : wall ? 4 + 9 * hash(i, j, 4) : 5 + 8 * hash(i, j, 4));
  // Domes and ridges are broad: on the floor they would close the lines of the courses
  if (!wall && lane(x, z, was === 1 || was === 2 ? 22 : 15)) continue;
  // The long axis runs down the slope, like the spurs between the gullies
  const e = 1.5, gx = bilinear(gD, x + e, z) - bilinear(gD, x - e, z), gz = bilinear(gD, x, z + e) - bilinear(gD, x, z - e), ax = Math.atan2(gz, gx) + (hash(i, j, 7) - 0.5) * 0.9;
  const t: Tooth = { x, z, y: top, k: (kind === 1 ? 1.4 : 1.6) + 1.1 * hash(i, j, 5), seed: h * 999, kind, foot: b.h, ca: Math.cos(ax), sa: Math.sin(ax), st: kind === 2 ? 2 + 1.2 * hash(i, j, 8) : kind === 1 ? 1.1 + 0.3 * hash(i, j, 8) : 1 + 0.25 * hash(i, j, 8), la: hash(i, j, 9) * 6.283, tip: kind === 0 ? 0.8 + 1.6 * hash(i, j, 10) : hash(i, j, 10), p: kind === 1 ? (wall ? 1.7 : 1.4) + 0.9 * hash(i, j, 11) : 1.8 + 1.2 * hash(i, j, 11), rc: 1.3 + 1.3 * hash(i, j, 12), ct: 0.8 + 0.7 * hash(i, j, 13) };
  TEETH.push(t);
  // Blocks at the foot, more of them below a broken flank
  const n = kind === 4 ? 4 : kind === 3 ? 2 : Math.floor(hash(i, j, 14) * 3), reach = (top - b.h) / t.k;
  for (let q = 0; q < n; q++) {
    const a = kind === 4 ? ax + (hash(i, j, 20 + q) - 0.5) * 1.6 : hash(i, j, 20 + q) * 6.283, d = reach * (0.75 + 0.5 * hash(i, j, 30 + q)) + 1, lx = x + Math.cos(a) * d, lz = z + Math.sin(a) * d, sz = 0.6 + 1.5 * hash(i, j, 40 + q) ** 1.5;
    if (quiet(lx, lz) || lane(lx, lz, 9)) continue;
    LUMPS.push({ x: lx, z: lz, y: base(lx, lz).h - sz * 0.25, s: sz, h: sz * (0.55 + 0.35 * hash(i, j, 50 + q)), seed: hash(i, j, 60 + q) * 99 });
  }
}
const toothMap = new Map<number, Tooth[]>(); for (const t of TEETH) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = (Math.floor(t.z / 16) + b + 64) * 128 + Math.floor(t.x / 16) + a + 64; (toothMap.get(k) ?? toothMap.set(k, []).get(k)!).push(t); }
/** The blocks themselves are placed as rocks over their mound: x, z, size, seed. */
export const BLOCKS: readonly Lump[] = LUMPS;
const lumpMap = new Map<number, Lump[]>(); for (const l of LUMPS) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = (Math.floor(l.z / 16) + b + 64) * 128 + Math.floor(l.x / 16) + a + 64; (lumpMap.get(k) ?? lumpMap.set(k, []).get(k)!).push(l); }
const smax = (a: number, b: number, k: number): number => { const h = clamp(0.5 + (a - b) / (2 * k)); return lerp(b, a, h) + k * h * (1 - h); };
const lookout = base(SPAWN[0], SPAWN[1]).h;
{ for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
  const x = i / 2 - HALF, z = j / 2 - HALF, q = j * M + i, b = base(x, z); let h = b.h, w = b.w;
  if (b.u > -1 && b.u < 1.7) for (const t of toothMap.get((Math.floor(z / 16) + 64) * 128 + Math.floor(x / 16) + 64) ?? []) {
    const c = toothAt(t, x, z);
    if (c > h - 4) { h = smax(h, c, t.kind === 3 ? 0.5 : 0.9); w = Math.max(w, smooth(b.h - 1.5, b.h + 0.2, c)); }
  }
  for (const l of lumpMap.get((Math.floor(z / 16) + 64) * 128 + Math.floor(x / 16) + 64) ?? []) {
    // Only the low mound of debris: the block itself is a rock placed on it (BLOCKS)
    const ca = Math.cos(l.seed), sa = Math.sin(l.seed), u = ((x - l.x) * ca + (z - l.z) * sa) / (l.s * 1.15), v = (-(x - l.x) * sa + (z - l.z) * ca) / (l.s * 0.85), d = (u ** 4 + v ** 4) ** 0.25 * (1 + 0.12 * n2(x / 0.8 + l.seed, z / 0.8, 5)); if (d >= 1) continue;
    const c = l.y + 0.45 * l.h * (Math.min(1, 1.7 * (1 - d) ** 0.6) + 0.2 * u * Math.sin(l.seed * 3.1)); if (c > h - 0.6) { h = smax(h, c, 0.3); w = Math.max(w, smooth(b.h - 0.4, b.h + 0.1, c)); }
  }
  // Starts stay open: no flank of a spire and no mound of debris reaches onto a pad
  { const k = clearOf(x, z); if (k < 1) { h = lerp(b.h, h, k); w = lerp(b.w, w, k); } }
  const T = Math.hypot(x - CASTLE.x, z - CASTLE.z), e = 15 * n2(x / 17, z / 17, 49) + 6 * n2(x / 6, z / 6, 50); w = Math.max(w, smooth(68, 60, T + e), smooth(25, 20, Math.hypot(x - TWIN.x, z - TWIN.z) + 0.4 * e));
  // Over tunnel and hotel the rock itself is the surface, the terrain has to stay below the rooms
  { const a = TUNNEL.a, b = TUNNEL.b, k = clamp((z - a[2]) / (b[2] - a[2])), off = Math.abs(x - lerp(a[0], b[0], k)) + Math.max(0, Math.abs(z - (a[2] + b[2]) / 2) - 55); w = Math.max(w, smooth(15, 11, off + 0.35 * e), smooth(36, 30, Math.hypot(x - HOTEL.x, z - HOTEL.z) + 0.35 * e)); }
  // The rim in front of the start falls away: the pilot looks over the valley, not at a hump
  { const dx = x - SPAWN[0], dz = z - SPAWN[1], d = Math.hypot(dx, dz), a = (SPAWN_YAW * Math.PI) / 180, k = (-dx * Math.sin(a) - dz * Math.cos(a)) / (d || 1); if (d < 60 && k > 0) h = Math.min(h, lookout - 0.34 * Math.max(0, d - 5) + 26 * smooth(0.8, 0.35, k)); }
  relief[q] = h; stone[q] = w; gully[q] = b.r;
} }
/** Smooth interpolation (quadratic B-spline): no facets from the raster. */
function spline(g: Float32Array, x: number, z: number): number {
  const u = clamp((x + HALF) * 2, 1, M - 2.001), v = clamp((z + HALF) * 2, 1, M - 2.001), i = Math.round(u), j = Math.round(v), a = u - i, b = v - j, a0 = 0.5 * (0.5 - a) ** 2, a1 = 0.75 - a * a, a2 = 0.5 * (0.5 + a) ** 2, b0 = 0.5 * (0.5 - b) ** 2, b1 = 0.75 - b * b, b2 = 0.5 * (0.5 + b) ** 2, q = j * M + i;
  const row = (o: number): number => g[o - 1]! * a0 + g[o]! * a1 + g[o + 1]! * a2; return row(q - M) * b0 + row(q) * b1 + row(q + M) * b2;
}
const near2 = (g: Float32Array, x: number, z: number): number => g[clamp(Math.round((z + HALF) * 2), 0, M - 1) * M + clamp(Math.round((x + HALF) * 2), 0, M - 1)]!;
export const reliefAt = (x: number, z: number): number => spline(relief, x, z);
export const stoneAt = (x: number, z: number): number => near2(stone, x, z);
export const footDistance = (x: number, z: number): number => bilinear(gD, x, z);
export const placeAlong = (x: number, z: number): number => nearest(gS, x, z);

// ───────── free standing rock

// Beds of hard and soft tuff: see ../strata.ts, shared with the shader of the stone.

interface Prim { x: number; z: number; r: number; f(x: number, y: number, z: number): number; cap?(x: number, y: number, z: number): number }
const PRIMS: Prim[] = [];
const foot = new Map<string, number>();
export const footOf = (id: string): number => foot.get(id)!;
const wave = (a: number, n: number, s: number): number => 1 - Math.abs(Math.sin((a * n) / 2 + s)) ** 0.8;
for (const c of CHIMNEYS) {
  const y0 = reliefAt(c.x, c.z) - 0.6, s = c.seed * 1.7, [lx, lz] = c.lean ?? [(hash(c.seed, 1) - 0.5) * 0.06, (hash(c.seed, 2) - 0.5) * 0.06], oval = 1 + 0.22 * (hash(c.seed, 3) - 0.5), turn = hash(c.seed, 4) * 6; foot.set(c.id, y0);
  const kind = c.kind, n = Math.max(5, Math.round(c.r * (kind === 'pillar' ? 1.7 : 1.15))), neck = kind === 'column' ? 0.66 + 0.1 * hash(c.seed, 7) : kind === 'hat' ? 0.78 : kind === 'capped' ? 0.86 : 2;
  const prof = (t: number): number => {
    if (kind === 'cone' || kind === 'broken') return t < 0 ? 1.12 - 0.5 * t : t < 1 ? 1.12 * (1 - t) ** (0.72 + 0.35 * hash(c.seed, 6)) * (1 - 0.16 * Math.sin(t * 3.1)) + 0.05 : 0;
    if (kind === 'capped') return t < 0 ? 1.15 - 0.5 * t : t < neck ? 1.12 * (1 - 0.92 * t) ** 0.95 * (1 - 0.12 * Math.sin(t * 3.1)) + 0.03 : 0.26 + 0.04 * hash(c.seed, 6);
    if (kind === 'pillar') return t < 0 ? 1.18 - 0.5 * t : (1.04 - 0.24 * t) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.72) / 0.28) ** 2));
    if (kind === 'dome') return t < 0 ? 1.25 - 0.4 * t : 1.22 * Math.max(0, 1 - t ** (2 + hash(c.seed, 6))) ** 0.5;
    if (kind === 'hat') return t < 0 ? 1.5 - t : 1.5 - 1.08 * smooth(0, 0.8, t) ** 0.85 - 0.06 * t;
    const a = 1.2 - 0.3 * smooth(-0.08, 0.7, t) - 0.07 * smooth(neck - 0.05, neck, t), wide = 0.93 + 0.13 * hash(c.seed, 8); if (t < neck) return a;
    const u = clamp((t - neck) / (1 - neck)); return u < 0.2 ? lerp(a, wide, smooth(0, 0.2, u)) : wide * (1 - ((u - 0.2) / 0.8) ** (1.3 + 0.5 * hash(c.seed, 9))) ** 0.92;
  };
  // The wind cut a hollow into one side of the foot
  const ua = hash(c.seed, 10) * 6.283, under = kind === 'column' || kind === 'hat' ? 0.08 : 0.14 + 0.18 * hash(c.seed, 11);
  // A broken one lost the flank that faces `fall`: the break is a steep plane, its blocks lie below
  const fall = hash(c.seed, 12) * 6.283, fx = Math.cos(fall), fz = Math.sin(fall), slope = (0.5 * c.h) / (0.8 * c.r), sn = Math.sqrt(1 + slope * slope);
  const blocks: [number, number, number, number, number][] = [], nb = kind === 'column' ? 1 : kind === 'broken' ? 7 : 2 + Math.floor(hash(c.seed, 13) * 3);
  for (let i = 0; i < nb; i++) {
    const a = kind === 'broken' && i > 1 ? fall + (hash(c.seed, 20 + i) - 0.5) * 1.4 : hash(c.seed, 20 + i) * 6.283, b = c.r * (kind === 'broken' && i > 1 ? 0.2 + 0.16 * hash(c.seed, 30 + i) : 0.1 + 0.16 * hash(c.seed, 30 + i));
    const d = prof(0) * c.r * (1 + 0.3 * hash(c.seed, 40 + i)) + b * 0.6 + (kind === 'broken' && i > 1 ? c.r * 0.5 * hash(c.seed, 50 + i) : 0), bx = c.x + Math.cos(a) * d, bz = c.z + Math.sin(a) * d;
    if (lane(bx, bz, 7)) continue;
    blocks.push([bx, reliefAt(bx, bz) - b * 0.3, bz, b, hash(c.seed, 60 + i) * 99]);
  }
  const f = (x: number, y: number, z: number): number => {
    const t = (y - y0) / c.h, dx = x - c.x - lx * (y - y0), dz = (z - c.z - lz * (y - y0)) * oval, p = Math.hypot(dx, dz), a = Math.atan2(dz, dx); if (p > c.r * 2.6 + 6) return c.r * 2.4 - p;
    let rock = -1e3;
    for (const [bx, by, bz, b, bs] of blocks) {
      // A slab of the bed it came from: squarish, tilted as it landed, the edges broken, not an egg
      const px = x - bx, py = y - by, pz = z - bz; if (px * px + py * py + pz * pz > 6 * b * b) continue;
      const ca = Math.cos(bs), sa = Math.sin(bs), u = px * ca + pz * sa, w = -px * sa + pz * ca, v = py - 0.35 * Math.sin(bs * 2.3) * u - 0.2 * Math.sin(bs * 1.7) * w, e = b * 0.16;
      const qx = Math.abs(u) - b * 1.2 + e, qy = Math.abs(v) - b * 0.7 + e, qz = Math.abs(w) - b * 0.9 + e, box = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - e;
      rock = Math.max(rock, -box + 0.15 * b * n3(x / (b * 0.7) + bs, y / (b * 0.7), z / (b * 0.7), 37) + 0.05 * b * n3(x / (b * 0.22), y / (b * 0.22), z / (b * 0.22), 38));
    }
    let r = prof(kind === 'column' ? t + 0.016 * n2(a * 1.3 + s, s, 13) : t) * c.r;
    r *= 1 - under * smooth(-0.04, 0.05, t) * smooth(0.32, 0.1, t) * Math.max(0, Math.cos(a - ua)) ** 1.5;
    if ((kind === 'hat' || kind === 'capped') && t > neck) {
      // A block of the hard bed, tilted, with broken corners
      const u = dx * Math.cos(turn) + dz * Math.sin(turn), v = -dx * Math.sin(turn) + dz * Math.cos(turn), th = kind === 'capped' ? 0.06 : 0.105, w = y - y0 - c.h * (neck + th + 0.01) - 0.16 * u, k = c.r * (kind === 'capped' ? 0.44 : 0.62), q = (Math.abs(u / (k * 1.12)) ** 3.2 + Math.abs(v / k) ** 3.2 + Math.abs(w / (c.h * th)) ** 2.6) ** (1 / 2.9);
      return Math.max(rock, (1 - q) * Math.min(k, c.h * th) + 0.28 * n3(x / 1.7, y / 1.7, z / 1.7, c.seed), Math.min((prof(neck) * c.r - p), (neck + 0.06 - t) * c.h));
    }
    const flute = kind === 'column' ? 0.06 : kind === 'pillar' ? 0.24 : kind === 'dome' ? 0.07 : 0.17, w = wave(a + 0.22 * n2(t * 2.4, s, 9), n, s) * 0.7 + 0.3 * wave(a + 0.16 * n2(t * 4, s, 8), n * 2 + 1, s * 2);
    const deep = c.r * flute * (kind === 'column' ? smooth(neck, 0.1, t) : kind === 'pillar' ? smooth(-0.05, 0.12, t) * smooth(1, 0.75, t) : 0.4 + 0.9 * smooth(0.9, 0.15, t));
    r += (w - 0.45) * deep + c.r * 0.1 * n3(x / 5.5, y / 9, z / 5.5, c.seed) + bed(strata(x, y, z)) * (kind === 'column' ? 0.24 : kind === 'dome' ? 0.2 : 0.16) * (0.6 + n3(x / 7, y / 7, z / 7, 19));
    let side = (r - p) * 0.86; if (t > 0.985) side = Math.min(side, (1 - t) * c.h + 0.35);
    if (kind === 'broken') { const along = dx * fx + dz * fz, plane = y0 + c.h * 0.78 - slope * along; side = Math.min(side, ((plane - y) / sn) * 0.9 + 0.45 * n3(x / 1.6, y / 1.6, z / 1.6, 38) + 0.3 * (cells(x / 2.2 + 40, y / 2.6 + 40, 39).cell - 0.5)); }
    return Math.max(rock, side);
  };
  PRIMS.push({ x: c.x + lx * c.h * 0.5, z: c.z + lz * c.h * 0.5, r: c.r * 2.4 + 3, f, ...(kind === 'column' || kind === 'hat' || kind === 'capped' ? { cap: (_x: number, y: number) => smooth(neck - 0.025, neck + 0.03, (y - y0) / c.h) } : {}) });
}

const rot = (o: { x: number; z: number; yaw: number }): ((x: number, z: number) => [number, number]) => { const a = (o.yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return (x, z) => [(x - o.x) * c - (z - o.z) * s, (x - o.x) * s + (z - o.z) * c]; };
/** Periodic ribs around a rock. */
const ringRibs = (a: number, n: number, seed: number): { r: number; id: number } => { const u = ((a / (2 * Math.PI) + 1) % 1) * n, i = Math.floor(u), b = (k: number): number => k + 0.6 * (hash(((k % n) + n) % n, seed, 5) - 0.5); let q = i, lo = b(i), hi = b(i + 1); if (u < lo) { q = i - 1; hi = lo; lo = b(q); } else if (u > hi) { q = i + 1; lo = hi; hi = b(q + 1); } return { r: 1 - Math.abs(((u - lo) / (hi - lo)) * 2 - 1) ** 2.4, id: ((q % n) + n) % n }; };
const inCastle = rot(CASTLE);
/** Uçhisar: a massive block with buttresses, a broken crown, one deep cleft and a skirt of slumped rock. */
function castle(x: number, y: number, z: number): number {
  const [u, v] = inCastle(x, z), yb = y - CASTLE.base, q = (Math.abs(u / CASTLE.a) ** 2.7 + Math.abs(v / CASTLE.b) ** 2.7) ** (1 / 2.7) || 1e-3, p = Math.hypot(u, v), R = p / q, a = Math.atan2(v / CASTLE.b, u / CASTLE.a), t = clamp(yb / CASTLE.h);
  if (q > 2.2) return (1.6 - q) * R;
  const w = a + 0.16 * n2(y / 21, a * 2.2, 14) + 0.05 * n2(y / 6, a * 6, 15), big = ringRibs(w, 9, 90), mid = ringRibs(w, 26, 91), rough = clamp(0.5 + 1.1 * n3(x / 17, y / 20, z / 17, 20));
  let r = R * (1.04 + 0.3 * Math.exp(-Math.max(0, yb) / 6) - 0.15 * t ** 1.4 - 0.1 * smooth(0.72, 1, t) * hash(big.id, 4, 90)) + 5.6 * (big.r - 0.75) * (0.35 + 0.9 * hash(big.id, 1, 90)) + 1.9 * (mid.r - 0.75) * rough * smooth(1.05, 0.6, t);
  // Broad waves and overhangs of the harder beds
  r += 3.4 * n3(x / 19, y / 15, z / 19, 21) + 1.5 * n3(x / 7, y / 8, z / 7, 23) * (0.4 + t) + 0.2 * bed(strata(x, y, z)) * (1 - rough);
  // The cleft on the north side runs through the whole height
  const c = Math.atan2(Math.sin(a + 1.75 + 0.1 * n2(y / 17, 3, 5)), Math.cos(a + 1.75 + 0.1 * n2(y / 17, 3, 5))) * R; r -= 9 * Math.exp(-((c / 3.4) ** 2)) * smooth(-0.05, 0.3, t);
  const k = cells(u / 8.5 + 40, v / 8.5 + 40, 95), crown = CASTLE.h - 10 * smooth(0.3, 0.95, q) + 9 * (k.cell - 0.65) * smooth(0.12, 0.45, q) - 2.2 * (1 - smooth(0.02, 0.22, k.edge)) + 2.2 * n3(x / 4.5, y / 5, z / 4.5, 22);
  return Math.min((r - p) * 0.85, (crown - yb) * 0.9);
}
/** The slimmer rock north of it. */
function twin(x: number, y: number, z: number): number {
  const t = (y - TWIN.base) / TWIN.h, dx = x - TWIN.x + 2.6 * t * t, dz = (z - TWIN.z) * 1.16, p = Math.hypot(dx, dz), a = Math.atan2(dz, dx); if (p > 34) return 24 - p;
  const w = a + 0.22 * n2(y / 14, a * 2, 24), b = ringRibs(w, 8, 96), prof = t < 0 ? 1.35 : 0.36 * Math.exp(-t * 9) + 1.02 - 0.72 * t ** 1.5;
  const r = TWIN.r * prof + 2.2 * (b.r - 0.7) + 1.4 * n3(x / 8, y / 9, z / 8, 25) + 1.2 * n3(x / 4.5, y / 6, z / 4.5, 26) + 0.12 * bed(strata(x, y, z)), top = TWIN.h - 0.55 * Math.abs(dx - 1) - 5 * smooth(0.1, 0.4, hash(Math.floor((dx + 90) / 3.2), 1, 97)) * smooth(0, 4, p);
  return Math.min((r - p) * 0.85, (top - (y - TWIN.base)) * 0.8);
}
PRIMS.push({ x: CASTLE.x, z: CASTLE.z, r: 72, f: castle }, { x: TWIN.x, z: TWIN.z, r: 27, f: twin });
const inFin = rot(FIN), finFoot = reliefAt(FIN.x, FIN.z) - 0.5;
/** Window ridge: thick at the foot, thin crest with teeth, a round hole. */
PRIMS.push({ x: FIN.x, z: FIN.z, r: FIN.half + 9, f: (x, y, z) => {
  const [u, v0] = inFin(x, z), yb = y - finFoot, v = v0 + 2.2 * n2(u / 13, 2, 98), e = Math.abs(u) / FIN.half; if (e > 1.4) return (1.3 - e) * FIN.half;
  const top = FIN.h * (1 - 0.5 * e ** 2.4) - 3.4 * (1 - ribs(u + 60, 9, 99).r) - 1.3 * (1 - ribs(u, 3.6, 98).r), t = clamp(yb / FIN.h), half = FIN.thick * (1.9 * Math.exp(-Math.max(0, yb) / 4.5) + 1.06 - 0.62 * t) * (1 - 0.3 * e * e) + 0.75 * (ribs(u + 3 * n2(yb / 7, 1, 97), 5.4, 97).r - 0.6) + 0.5 * n3(x / 4, y / 5, z / 4, 31);
  let d = Math.min(half - Math.abs(v), (FIN.half * (1.12 - 0.2 * t) - Math.abs(u)) * 0.9, (top - yb) * 0.55) * 0.92;
  const o = FIN.hole, hu = (u - o.u) / (o.w / 2), hy = (yb - o.y) / (o.h / 2), q = Math.hypot(hu * (1 + 0.12 * hy), hy) + 0.09 * n2(Math.atan2(hy, hu) * 1.6, 4, 33); d = Math.min(d, (q - 1) * o.w * 0.47 + 0.05 * v * v * 0.6);
  return d;
} });

// ───────── what people have cut

/** Rounded box or barrel vault along local z: distance to the room, negative in its air. */
interface Room { x: number; y: number; z: number; yaw: number; w: number; h: number; l: number; /** Height of the vault over the springing. */ rise: number; /** Pitch of the axis, rise per metre. */ climb?: number; rough?: number; dark?: number }
const roomAt = (r: Room): ((x: number, y: number, z: number) => number) => {
  const inv = rot(r), hw = r.w / 2, spring = r.h - r.rise, rough = r.rough ?? 0.07, wave_ = 1.2 + rough * 7;
  return (x, y, z) => {
    const [u, v] = inv(x, z), yy = y - r.y - (r.climb ?? 0) * v, side = yy > spring && r.rise > 0.05 ? (Math.hypot(u / hw, (yy - spring) / r.rise) - 1) * Math.min(hw, r.rise) : Math.abs(u) - hw, a = Math.max(side, r.rise > 0.05 ? -1e3 : yy - r.h), b = Math.abs(v) - r.l / 2, c = -yy, m = Math.max(a, b, c);
    return (m > 0 ? Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) : m) - rough * (0.6 + n3(x / wave_, y / wave_, z / wave_, 44));
  };
};
interface Cut { x: number; z: number; r: number; y0: number; y1: number; f(x: number, y: number, z: number): number; /** Terrain has to stay under this floor. */ floor?: number; inside?: (x: number, z: number) => number }
const CUTS: Cut[] = [];
export interface Place { kind: 'dovecote' | 'window' | 'door'; x: number; y: number; z: number; yaw: number; w: number; h: number; seed: number }
export const PLACES: Place[] = [];
const room = (r: Room, floor = false): void => { const f = roomAt(r), R = Math.hypot(r.w, r.l) / 2 + (floor ? 3.7 : 1.6), lift = Math.abs(r.climb ?? 0) * r.l * 0.5; CUTS.push({ x: r.x, z: r.z, r: R, y0: r.y - lift - 1.5, y1: r.y + r.h + lift + 1.5, f, ...(floor ? { floor: r.y, inside: (x, z) => { const [u, v] = rot(r)(x, z); return Math.max(Math.abs(u) - r.w / 2, Math.abs(v) - r.l / 2); } } : {}) }); };
const dome = (x: number, y: number, z: number, r: number, flat = 1): void => { CUTS.push({ x, z, r: r + 1.5, y0: y - r - 1, y1: y + r + 1, f: (a, b, c) => Math.max(Math.hypot(a - x, (b - y) / flat, c - z) - r, y - 0.4 - b) }); };
/** Places relative to a chimney: metres to the right and to the back of its front, which looks along the heading `yaw`. */
const rel = (o: { x: number; z: number }, yaw: number, u: number, v: number): [number, number] => { const a = (yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [o.x + u * c + v * s, o.z - u * s + v * c]; };

/** The rock church: three aisles on four pillars, apse in the west, the front fell away long ago. Its front looks east into the morning. */
export const CHURCH_YAW = -90 + 12;
export const churchFloor = footOf('church') + 1.1;
const pillars: [number, number, number, number, number][] = [];
{ const y = churchFloor, at = (u: number, v: number): [number, number] => rel(CHURCH, CHURCH_YAW, u, v), [cx, cz] = at(0, 0), [fx, fz] = at(0, -14), [ax, az] = at(0, 12), [sx, sz] = at(12, 1);
  room({ x: cx, y, z: cz, yaw: CHURCH_YAW, w: 4.5, h: 8.4, l: 13, rise: 2.25 }, true);
  for (const s of [-1, 1]) { const [x, z] = at(s * 4.75, 0); room({ x, y, z, yaw: CHURCH_YAW, w: 3.6, h: 6.4, l: 12.4, rise: 1.8 }, true); }
  for (const v of [-3.7, 0, 3.7]) { const [x, z] = at(0, v); room({ x, y, z, yaw: CHURCH_YAW + 90, w: 2.9, h: 5.2, l: 12, rise: 1.45 }); }
  dome(cx, y + 7.6, cz, 2.6, 1.15);
  // Fallen front, back door, side window, light through the roof of the apse
  room({ x: fx, y, z: fz, yaw: CHURCH_YAW, w: 9.4, h: 7.8, l: 20, rise: 3.9, rough: 0.5 }, true);
  room({ x: ax, y: y + 0.4, z: az, yaw: CHURCH_YAW, w: 3.4, h: 4.6, l: 17, rise: 1.7 }, true);
  room({ x: sx, y: y + 0.2, z: sz, yaw: CHURCH_YAW + 90, w: 2.8, h: 3.6, l: 20, rise: 1.4 }, true);
  for (const s of [-1, 1]) for (const v of [-1.85, 1.85]) { const [x, z] = at(s * 2.6, v); pillars.push([x, z, 0.46, y - 1, y + 9]); }
  // Blind arches and small windows over the front
  for (const [u, h] of [[-3.2, 12.5], [0, 13.6], [3.2, 12.5]] as const) { const [x, z] = at(u, -9.2); room({ x, y: y + h, z, yaw: CHURCH_YAW, w: 1.3, h: 2.3, l: 5, rise: 0.65 }); }
}
/** House in a chimney: a room at the bottom open to both sides, one above it across, a stair hole between them. */
export const HOUSE_YAW = 14, houseFloor = footOf('house') + 0.8;
{ const y = houseFloor, at = (u: number, v: number): [number, number] => rel(HOUSE, HOUSE_YAW, u, v), [cx, cz] = at(0, 0);
  room({ x: cx, y, z: cz, yaw: HOUSE_YAW, w: 6.4, h: 4.6, l: 9, rise: 1.8 }, true); room({ x: cx, y, z: cz, yaw: HOUSE_YAW, w: 3.7, h: 3.9, l: 34, rise: 1.8 }, true);
  room({ x: cx, y: y + 7.6, z: cz, yaw: HOUSE_YAW + 90, w: 4.6, h: 3.9, l: 7, rise: 1.7 }); room({ x: cx, y: y + 7.9, z: cz, yaw: HOUSE_YAW + 90, w: 3, h: 3.1, l: 30, rise: 1.4 });
  { const [x, z] = at(1.4, 1.8); CUTS.push({ x, z, r: 3, y0: y + 3, y1: y + 9, f: (a, b, c) => Math.max(Math.hypot(a - x, c - z) - 1.05, Math.abs(b - y - 6) - 3) }); }
}
/** The tunnel, a little crooked, with a shaft of light. */
{ const { a, b, w, h, shaft } = TUNNEL, L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = 6;
  const P = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, s = Math.sin(t * Math.PI * 2) * 2.2 + Math.sin(t * Math.PI) * 1.5; return [lerp(a[0], b[0], t) + (s * (b[2] - a[2])) / L, lerp(a[1], b[1], t), lerp(a[2], b[2], t) - (s * (b[0] - a[0])) / L] as [number, number, number]; });
  for (let i = 0; i < n; i++) { const p = P[i]!, q = P[i + 1]!, l = Math.hypot(q[0] - p[0], q[2] - p[2]), yaw = (Math.atan2(q[0] - p[0], q[2] - p[2]) * 180) / Math.PI; room({ x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, z: (p[2] + q[2]) / 2, yaw, w: w + 0.4 * (hash(i, 3) - 0.5), h, l: l + 1.2, rise: w / 2, climb: (q[1] - p[1]) / l, rough: 0.16 }, true); }
  const [x, y, z] = [lerp(P[3]![0], P[4]![0], 0.3), lerp(a[1], b[1], shaft), lerp(P[3]![2], P[4]![2], 0.3)];
  room({ x, y, z, yaw: 10, w: 9.5, h: 7, l: 11, rise: 3.2, rough: 0.2 }, true);
  CUTS.push({ x, z, r: 6, y0: y + 4, y1: y + 60, f: (p, q, r) => Math.max(Math.hypot(p - x, r - z) - 2.3 - 0.035 * Math.max(0, q - y - 6) - 0.3 * n3(p / 3, q / 4, r / 3, 46), y + 4 - q) });
}
/** Hotel: two open terraces and arched rooms behind them. */
export const HOTEL_ROOMS: { x: number; y: number; z: number; w: number; h: number }[] = [];
{ const H = HOTEL, n01 = (a: number, b: number, k: number): number => 0.5 + 0.5 * n2(a, b, k);
  /** One shelf cut into the wall. Its sides break back unevenly; at the back a shallow porch of uneven height is hollowed over the doors, and between the doors
   *  pilasters of the rock are left standing, so that the front reads as carved and not as a wall with a slab on it. */
  const shelf = (y: number, u0: number, u1: number, v0: number, v1: number, lean: number, porch: number, piers: number[]): void => {
    const [x, z] = rel(H, H.yaw, (u0 + u1) / 2, (v0 + v1) / 2), inv = rot({ x, z, yaw: H.yaw }), hu = (u1 - u0) / 2, hv = (v1 - v0) / 2, um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
    const back = (u: number, b: number): number => { const top = y + 3.7 + 0.75 * n2(u / 5.3, y, 54); return lerp(porch * (0.55 + 0.45 * n01(u / 4.3, y, 52)), Math.min(0.45, -0.25 + 0.9 * n2(u / 6.1, y + b / 6, 53) + 0.3 * n2(u / 1.9, b / 2.5, 55)), smooth(top, top + 0.7, b)); };
    CUTS.push({ x, z, r: Math.hypot(hu, hv) + 4.7, y0: y - 1.5, y1: 70, f: (a, b, c) => {
      const [u, v] = inv(a, c), side = 0.9 * n2(v / 4.4 + y, b / 6, 48) + 0.35 * n2(v / 1.8, b / 2.4, 49), ua = u + um, va = v + vm;
      let f = Math.max(Math.abs(u) - hu - side - (lean ? 0.55 * Math.max(0, b - y) : 0.3 * Math.max(0, b - y - 3)), v - hv - back(ua, b) - lean * Math.max(0, b - y - 5), -v - hv, y - b);
      for (const p of piers) f = Math.max(f, -Math.max(Math.abs(ua - p) - 0.48 - 0.1 * n2(b / 1.3, p, 56), -0.55 - va, b - y - 7));
      return f - 0.08 * n3(a / 2, b / 2, c / 2, 47);
    }, floor: y, inside: (a, c) => { const [u, v] = inv(a, c); return Math.max(Math.abs(u) - hu, Math.abs(v) - hv); } });
  };
  shelf(H.y, -H.w / 2, H.w / 2, -H.d - 6, 0, 0, 0.75, [-6.3, -1.4, 4.8, 8.7]); shelf(H.y + 5.2, -H.w / 2 + 4, H.w / 2 - 9, -1, 8.5, 0.12, 0.6, [-7.9, -2.3, 3]);
  const arch = (u: number, v: number, y: number, w: number, h: number, l: number): void => { const [x, z] = rel(H, H.yaw, u, v + l / 2 - 0.6); room({ x, y, z, yaw: H.yaw, w, h, l, rise: w / 2 }, true); const [px, pz] = rel(H, H.yaw, u, v); HOTEL_ROOMS.push({ x: px, y, z: pz, w, h }); };
  // Rooms of different sizes, some set deeper into the rock than others
  for (const [u, w, h, l, v] of [[-13.6, 2, 2.6, 3, 0.3], [-9, 3.4, 3.5, 6, 0], [-3.9, 2.8, 3, 6, 0.6], [1.6, 3.8, 3.7, 6, 0.1], [7, 1.8, 2.4, 3, 0.45], [11.6, 4.2, 3.6, 5, 0]] as const) arch(u, v, H.y, w, h, l);
  for (const [u, w, h, l, v] of [[-10, 2.2, 2.8, 4, 0.4], [-5.2, 3.4, 3.5, 5, 0], [0.4, 2.8, 3.1, 5, 0.5], [5.2, 1.8, 2.5, 3, 0.2]] as const) arch(u, 8.5 + v, H.y + 5.2, w, h, l);
  // Small dark openings: windows of rooms behind, old niches and pigeon holes over the doors
  for (const [u, v, y, w, h] of [[-11.3, 0.2, 1.4, 0.8, 1.2], [14.6, 0.2, 1.2, 1.1, 1.8], [-6.3, -0.2, 2.6, 0.5, 0.8], [-8, 9, 7.4, 0.9, 1.3], [-2.4, 8.8, 8.6, 1.2, 1.6], [3.4, 8.8, 7.2, 0.8, 1.1], [-0.6, 8.6, 12.4, 1.4, 2.2], [-6.8, 8.6, 13.6, 0.7, 1]] as const) {
    const [x, z] = rel(H, H.yaw, u, v + 0.4); room({ x, y: H.y + y, z, yaw: H.yaw, w, h, l: 3.2, rise: w / 2 });
  }
}
/** Halls of the castle, broken open: one right through the eastern corner, one through the crown. Local u runs along the rock. */
export const HALLS: Room[] = [];
{ const at = (u: number, v: number): [number, number] => { const a = (CASTLE.yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [CASTLE.x + u * c + v * s, CASTLE.z - u * s + v * c]; }, B = CASTLE.base;
  const hall = (u: number, v: number, y: number, yaw: number, w: number, h: number, l: number, rise: number): void => { const [x, z] = at(u, v), r: Room = { x, y: B + y, z, yaw: CASTLE.yaw + yaw, w, h, l, rise, rough: 0.35 }; HALLS.push(r); room(r); };
  hall(24, 0, 20, 0, 6.8, 6.2, 100, 2.2); hall(24, 0, 20, 0, 12, 7.8, 24, 2.8); // north to south through the east end
  hall(-6, -24, 33, 0, 10, 5.8, 30, 1.8); hall(-16, -13, 33.4, 90, 6.4, 5.2, 80, 2); // the big mouth over the village and out in the west
  hall(5, -29, 9, 0, 9, 5.8, 24, 1.2); hall(-22, -26, 14, 0, 5.4, 4.8, 28, 1.6);
}

// ───────── dovecotes, doors and windows, set where a ray meets the bare rock

const solid = (x: number, y: number, z: number): number => { let d = (spline(relief, x, z) - 1.5 * (1 - near2(stone, x, z)) - y) * 0.45; for (const p of bucket(x, z)) d = Math.max(d, p.f(x, y, z)); return d; };
const BK = 16, prims = new Map<number, Prim[]>(), cuts = new Map<number, Cut[]>(), key = (x: number, z: number): number => (Math.floor(z / BK) + 64) * 128 + Math.floor(x / BK) + 64, NONE: never[] = [];
const spread = <T extends { x: number; z: number; r: number }>(m: Map<number, T[]>, p: T): void => { for (let j = Math.floor((p.z - p.r) / BK); j <= Math.floor((p.z + p.r) / BK); j++) for (let i = Math.floor((p.x - p.r) / BK); i <= Math.floor((p.x + p.r) / BK); i++) { const k = (j + 64) * 128 + i + 64; (m.get(k) ?? m.set(k, []).get(k)!).push(p); } };
for (const p of PRIMS) spread(prims, p);
function bucket(x: number, z: number): Prim[] { return prims.get(key(x, z)) ?? NONE; }
const inCut = (x: number, y: number, z: number): number => { let d = 1e3; for (const c of CUTS) if (Math.abs(x - c.x) < c.r + 6 && Math.abs(z - c.z) < c.r + 6) d = Math.min(d, c.f(x, y, z)); return d; };
/** Cuts an opening where the ray from (x, y, z) along the compass direction (dx, dz) enters the rock. */
function carve(x: number, y: number, z: number, dx: number, dz: number, w: number, h: number, deep: number, kind: Place['kind'] | null, n: number, reach = 60, rise = w * 0.42): boolean {
  const l = Math.hypot(dx, dz); dx /= l; dz /= l; let t = 0; while (t < reach && solid(x + dx * t, y, z + dz * t) < 0) t += 0.25; if (t < 0.5 || t >= reach) return false;
  const px = x + dx * t, pz = z + dz * t, e = 1.2, gx = solid(px + e, y, pz) - solid(px - e, y, pz), gz = solid(px, y, pz + e) - solid(px, y, pz - e), gy = solid(px, y + e, pz) - solid(px, y - e, pz), gl = Math.hypot(gx, gy, gz); if (Math.abs(gy) / gl > 0.62) return false;
  const nx = gx / Math.hypot(gx, gz), nz = gz / Math.hypot(gx, gz), yaw = (Math.atan2(nx, nz) * 180) / Math.PI; if (nx * dx + nz * dz < 0.55) return false;
  if (inCut(px + nx * 1.5, y + h / 2, pz + nz * 1.5) < Math.max(w, h) * 0.5 + 0.9) return false;
  // Local +z looks into the rock
  // A leaning wall runs away from an upright front: the niche is cut as deep as its upper edge needs
  const back = kind ? 0.35 + h * Math.max(0, -gy / Math.hypot(gx, gz)) : deep, cx = px + nx * (back / 2 - 1.5), cz = pz + nz * (back / 2 - 1.5);
  room({ x: cx, y, z: cz, yaw, w, h, l: back + 3, rise: kind === 'dovecote' ? 0 : rise, rough: kind ? 0.02 : 0.1 });
  if (kind) PLACES.push({ kind, x: px + nx * (back - 0.02), y, z: pz + nz * (back - 0.02), yaw, w, h, seed: n % 99 });
  return true;
}
{ let n = 0;
  // Pigeon valley: painted fronts high in the walls on both sides, fewer further north
  for (let i = 6; i < MAINLINE.length - 60; i += 4) { const p = MAINLINE[i]!, q = MAINLINE[i + 1]!, tx = q[0] - p[0], tz = q[1] - p[1]; for (const s of [-1, 1]) { n++; if (hash(n, 1, 7) > (p[1] > -40 ? 0.62 : 0.24)) continue; const y = bilinear(gF, p[0], p[1]) + 5.5 + 13 * hash(n, 2, 7), big = hash(n, 3, 7) < 0.6; if (Math.hypot(p[0] - TUNNEL.a[0], p[1] - TUNNEL.a[2]) < 9 || Math.hypot(p[0] - FIN.x, p[1] - FIN.z) < 40) continue; if (carve(p[0], y, p[1], -tz * s + tx * 0.3 * (hash(n, 5, 7) - 0.5), tx * s + tz * 0.3 * (hash(n, 5, 7) - 0.5), big ? 2.7 : 1.9, big ? 2.1 : 1.5, 0.55, 'dovecote', n) && hash(n, 6, 7) < 0.6) carve(p[0], y - 4.5, p[1], -tz * s, tx * s, 0.9, 1.3, 1.6, null, n); } }
  // Chimneys that were lived in
  for (const c of CHIMNEYS) { if (c.kind === 'column' && c.id !== 'l5' && c.id !== 'l9') continue; const y0 = footOf(c.id), k = c.id === 'house' || c.id === 'church' ? 9 : c.kind === 'hat' ? 2 : 4; for (let i = 0; i < k; i++) { n++; const a = hash(n, 1, 8) * 6.283, t = 0.12 + 0.5 * hash(n, 2, 8), door = i === 0 && k < 9, y = door ? y0 + 1 : y0 + c.h * t, w = door ? 1.25 : 0.8 + 0.7 * hash(n, 3, 8); carve(c.x + Math.cos(a) * 26, y, c.z + Math.sin(a) * 26, -Math.cos(a), -Math.sin(a), k >= 4 && i === 1 ? 1.8 : w, door ? 2.1 : k >= 4 && i === 1 ? 1.4 : w * 1.25, k >= 4 && i === 1 ? 0.5 : 1.8, k >= 4 && i === 1 ? 'dovecote' : null, n); } }
  // The honeycomb of the castle and of the tower beside it
  for (let i = 0; i < 470; i++) { n++; const a = hash(i, 1, 9) * 6.283, t = hash(i, 2, 9) ** 1.5, big = hash(i, 3, 9), y = CASTLE.base + 1.5 + t * 50, w = 1.2 + 3.4 * big ** 2.4; carve(CASTLE.x + Math.cos(a) * 82, y, CASTLE.z + Math.sin(a) * 82, -Math.cos(a) + 0.3 * (hash(i, 4, 9) - 0.5), -Math.sin(a) + 0.3 * (hash(i, 5, 9) - 0.5), w, w * (0.75 + 0.5 * hash(i, 6, 9)), 1.6 + 2.6 * big, hash(i, 7, 9) < 0.09 ? 'dovecote' : null, n, 90, w * (hash(i, 8, 9) < 0.5 ? 0.45 : 0.12)); }
  for (let i = 0; i < 46; i++) { n++; const a = hash(i, 1, 10) * 6.283, w = 0.9 + 1.5 * hash(i, 3, 10) ** 2; carve(TWIN.x + Math.cos(a) * 34, TWIN.base + 1.5 + 34 * hash(i, 2, 10) ** 1.2, TWIN.z + Math.sin(a) * 34, -Math.cos(a), -Math.sin(a), w, w * 1.15, 1.5 + w * 0.7, null, n); }
}
for (const c of CUTS) spread(cuts, c);

// ───────── the solid, the ground under it, its colours

export function rock(x: number, y: number, z: number, lite = false): number {
  const h = spline(relief, x, z), w = near2(stone, x, z); let d = (h - 1.5 * (1 - w) - y) * 0.45;
  for (const p of bucket(x, z)) d = d > 6 ? d : Math.max(d, p.f(x, y, z));
  if (d < -4) return d;
  if (!lite && Math.abs(d) < 2.5) d += 0.42 * n3(x / 6, y / 7, z / 6, 1) + 0.13 * n3(x / 1.7, y / 1.4, z / 1.7, 2) + 0.3 * bed(strata(x, y, z)) * smooth(1, 6, h - y + 3);
  for (const c of cuts.get(key(x, z)) ?? NONE) if (y > c.y0 && y < c.y1) { const e = c.f(x, y, z); if (e < d) d = e; }
  for (const [a, b, r, y0, y1] of pillars) if (y > y0 && y < y1 && Math.abs(x - a) < 3 && Math.abs(z - b) < 3) { const t = clamp((y - churchFloor) / 5), cap = 0.36 * smooth(0.72, 0.95, t) + 0.16 * smooth(0.1, 0.02, t), k = r + cap - Math.max(Math.abs(x - a), Math.abs(z - b), Math.hypot(x - a, z - b) * 0.8); d = Math.max(d, k); }
  return d;
}
/** Terrain: what the relief says on the floor and on the plateau, hidden below the rock elsewhere and below everything that was cut out. */
export function ground(x: number, z: number): number {
  const w = near2(stone, x, z); let g = spline(relief, x, z);
  // Narrow gullies fall between the posts of the terrain: below the rock it follows the lowest height around
  if (w > 0) { let low = g; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.8, 0.8], [-0.8, 0.8], [0.8, -0.8], [-0.8, -0.8]] as const) low = Math.min(low, spline(relief, x + a, z + b)); g = lerp(g, low, w) - 2.6 * w; }
  for (const p of bucket(x, z)) if (Math.hypot(x - p.x, z - p.z) < p.r) { const in_ = p.f(x, g + 1.5, z); if (in_ > 0) g -= 1.6 * smooth(0, 1.2, in_); }
  for (const p of PLACES) if (Math.abs(x - p.x) < 3.2 && Math.abs(z - p.z) < 3.2) g = Math.min(g, p.y - 0.8);
  for (const c of cuts.get(key(x, z)) ?? NONE) if (c.floor !== undefined && g > c.floor - 0.7) { const e = c.inside!(x, z); if (e < 3.6) g = Math.min(g, lerp(c.floor - 0.7, g, smooth(1.8, 3.6, e))); }
  return g;
}
export const bare = (x: number, z: number): boolean => stoneAt(x, z) <= 0 && bucket(x, z).every((p) => Math.hypot(x - p.x, z - p.z) > p.r + 1.5) && !(cuts.get(key(x, z)) ?? NONE).some((c) => c.floor !== undefined && Math.hypot(x - c.x, z - c.z) < c.r + 2);

const mix = (c: number[], t: readonly number[], k: number): void => { for (let i = 0; i < 3; i++) c[i] = lerp(c[i]!, t[i]!, k); };
const CREAM = [0.8, 0.7, 0.56], PINK = [0.78, 0.555, 0.45], OCHRE = [0.74, 0.56, 0.31], GREY = [0.5, 0.44, 0.34], DARK = [0.2, 0.165, 0.14], SOOT = [0.36, 0.31, 0.26], IRON = [0.52, 0.4, 0.28], SHELTER = [0.42, 0.36, 0.33];
/** Colour with the occlusion in it, dirt in the fourth channel. The beds are drawn on top of it by the shader of the stone (../strata.ts). */
export function shade(x: number, y: number, z: number, ny: number, ao: number, c: number[]): void {
  const s = strata(x, y, z), w = n2(x / 48, z / 48, 60), h = reliefAt(x, z), castleNear = smooth(84, 68, Math.hypot(x - CASTLE.x, z - CASTLE.z)), gl = near2(gully, x, z);
  c[0] = CREAM[0]!; c[1] = CREAM[1]!; c[2] = CREAM[2]!;
  // Rose valley leans pink as a whole, ochre is washed into the gullies, grey skin on top
  mix(c, PINK, (0.12 + 0.5 * smooth(150, 10, z + 50 * w) * smooth(-175, -110, z + 40 * w)) * smooth(-0.4, 0.5, w + 0.4 * n2(x / 19, z / 19, 68)) * (1 - 0.8 * castleNear));
  mix(c, OCHRE, 0.5 * smooth(0.45, 0.1, gl) * smooth(-0.15, 0.35, n2(x / 33, z / 33, 61)) * (1 - castleNear));
  const top = smooth(0.35, 0.85, ny); mix(c, GREY, 0.5 * top * smooth(-0.3, 0.3, n3(x / 5, y / 5, z / 5, 62)));
  // Hard beds keep a grey-brown skin
  mix(c, GREY, 0.3 * hardness(s) * (1 - top));
  for (const p of bucket(x, z)) if (p.cap && p.f(x, y, z) > -0.7) mix(c, DARK, 0.86 * p.cap(x, y, z) * (0.8 + 0.3 * n3(x / 2, y / 2, z / 2, 63)));
  for (const t of toothMap.get((Math.floor(z / 16) + 64) * 128 + Math.floor(x / 16) + 64) ?? []) { const k = capOf(t, x, y, z); if (k > 0) mix(c, DARK, 0.8 * k * (0.85 + 0.25 * n3(x / 1.5, y / 1.5, z / 1.5, 69))); }
  // Erosion channels: water runs in the gullies of the walls and leaves them darker, with iron in the stain
  mix(c, IRON, 0.32 * smooth(0.4, 0.05, gl) * (1 - top) * smooth(-0.2, 0.3, n3(x / 3, y / 12, z / 3, 70)));
  // Streaks that water draws from the top
  const st = smooth(0.02, 0.5, n3(x / 2.3, y / 26, z / 2.3, 64) + 0.25 * n2(x / 19, z / 19, 65)) * (1 - top); mix(c, GREY, st * (0.42 + 0.3 * castleNear));
  if (castleNear > 0) mix(c, GREY, castleNear * 0.35 * smooth(CASTLE.base + 25, CASTLE.base + 58, y + 9 * n3(x / 9, y / 9, z / 9, 66)));
  // Under overhangs and in hollows the stone stays in the shade and is darker
  mix(c, SHELTER, 0.45 * smooth(-0.05, -0.6, ny) * (1 - castleNear * 0.5));
  // Old smoke under the ceilings
  if (y < h - 2.5 && ao < 0.75) mix(c, SOOT, 0.5 * smooth(0.1, -0.7, ny));
  const v = (0.93 + 0.12 * n3(x / 3.1, y / 2.2, z / 3.1, 67)) * lerp(0.34, 1, ao ** 0.9), warm = 1 - ao;
  c[0] = clamp(c[0]! * v * (1 + 0.06 * warm)); c[1] = clamp(c[1]! * v); c[2] = clamp(c[2]! * v * (1 - 0.1 * warm)); c[3] = clamp((1 - ao) * 0.55 + 0.2 * (1 - gl) * smooth(0.6, 0, ny));
}
export const teethCount = TEETH.length;
