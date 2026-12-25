// The canyon as a solid: rock(x, y, z) > 0 inside the stone, ground(x, z) is the height of the terrain. Used offline only.
import { BAYS, CAMP, DOMES, DRIFT, driftHeight, GATE, GULLIES, HALL, LEDGE, MAIN, MESA, MINE, NEEDLE, RAIL, RIVER, ROAD, SLOT, SPAN, SPAWN, TWINS, local, trace, type Reach } from '../layout';
import { cells, clamp, fbm2, hash, lerp, n2, n3, smooth } from './noise';

// ───────── plan: distances to centre lines on a grid

const HALF = 604, STEP = 1, N = (2 * HALF) / STEP + 1;
type Grid = Float32Array;
function chain(pts: readonly Reach[], loose = 0): number[][] { const t = trace(pts, 3); return loose ? t.map((p) => [p[0]!, p[1]!, p[2]! + loose]) : t; }
/** Signed distance to a tube of varying width: negative inside. */
function tube(list: number[][], reach = 90): Grid {
  const g = new Float32Array(N * N).fill(reach);
  for (const [x, z, w] of list as [number, number, number][]) {
    const R = reach + w, i0 = Math.max(0, Math.floor((x - R + HALF) / STEP)), i1 = Math.min(N - 1, Math.ceil((x + R + HALF) / STEP)), j0 = Math.max(0, Math.floor((z - R + HALF) / STEP)), j1 = Math.min(N - 1, Math.ceil((z + R + HALF) / STEP));
    for (let j = j0; j <= j1; j++) { const dz = j * STEP - HALF - z; for (let i = i0; i <= i1; i++) { const dx = i * STEP - HALF - x, d = Math.sqrt(dx * dx + dz * dz) - w, q = j * N + i; if (d < g[q]!) g[q] = d; } }
  }
  return g;
}
function sample(g: Grid, x: number, z: number): number {
  const fx = clamp((x + HALF) / STEP, 0, N - 1.001), fz = clamp((z + HALF) / STEP, 0, N - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, q = j * N + i;
  return lerp(lerp(g[q]!, g[q + 1]!, u), lerp(g[q + N]!, g[q + N + 1]!, u), v);
}
const slotLine = chain(SLOT), mainLine = chain(MAIN);
const gullies = GULLIES.map((g) => chain(g));
const gMain = tube([...mainLine, ...BAYS.map((b) => [...b]), ...gullies.flat()]), gSlot = tube(slotLine, 40), gRiver = tube(chain(RIVER), 60), gRoad = tube(trace(ROAD, 3).map((p) => [p[0]!, p[1]!, 0]), 30);
/** How far along the slot, 0..1, for the points of its centre line. */
const slotS = slotLine.map((_, i) => i / (slotLine.length - 1));
function along(x: number, z: number): number { let b = 1e9, s = 0; for (let i = 0; i < slotLine.length; i++) { const p = slotLine[i]!, d = (p[0]! - x) ** 2 + (p[1]! - z) ** 2; if (d < b) { b = d; s = slotS[i]!; } } return s; }

/** Climb of the floor in the side canyons: 0 at the river, 1 at the head. */
const gClimb = ((): Grid => {
  const g = new Float32Array(N * N), near = new Float32Array(N * N).fill(14);
  for (const line of gullies) line.forEach(([x, z, w], i) => {
    const R = 14 + w!, s = i / (line.length - 1), i0 = Math.ceil(x! - R + HALF), i1 = Math.floor(x! + R + HALF), j0 = Math.ceil(z! - R + HALF), j1 = Math.floor(z! + R + HALF);
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) { const d = Math.hypot(k - HALF - x!, j - HALF - z!) - w!, q = j * N + k; if (d < near[q]!) { near[q] = d; g[q] = s * smooth(14, 4, d); } }
  });
  return g;
})();

/** Places where the walls keep to the drawing: the fins, the cave mouth, the ends of the bridges. */
const KEEP: [number, number, number][] = [[GATE.x + 26, GATE.z, 26], [SPAN.x, SPAN.z, 40], [80, 14, 26], [DRIFT.a[0], DRIFT.a[2], 14], [RAIL.trestle[0], RAIL.z, 22], [RAIL.trestle[1], RAIL.z, 22]];
const keep = (x: number, z: number): number => { let k = 1; for (const [a, b, r] of KEEP) { const dx = x - a, dz = z - b, q = dx * dx + dz * dz; if (q < r * r) k = Math.min(k, smooth(r * 0.45, r, Math.sqrt(q))); } return k; };
const mainAt = (x: number, z: number): number => sample(gMain, x, z) + keep(x, z) * (6.5 * n2(x / 52, z / 52, 1) + 3 * n2(x / 21, z / 21, 2)) + 0.8 * n2(x / 8, z / 8, 3);

// ───────── beds of sandstone

interface Bed { y0: number; y1: number; set: number; off: number; round: number; soft: number }
export const BEDS: Bed[] = [];
{ let y = -14, i = 0, cap = 0;
  const add = (h: number, set: number, off: number, round: number, soft = 0): void => { BEDS.push({ y0: y, y1: y + h, set, off, round, soft }); y += h; i++; };
  const r = (a: number, b: number): number => a + (b - a) * hash(i, 5, 77);
  while (y < 7) add(r(1.1, 2.4), -(8 - y) * 0.44, r(-0.35, 0.35), 0.3);
  add(9.2, 0, 0.1, 0.55); add(0.7, 0.55, 0.5, 0.1, 1); add(7.6, 0.05, -0.1, 0.5);
  for (const h of [0.5, 0.7, 0.45, 0.9]) add(h, 1.5 + r(-0.3, 0.5), 0.75 + r(-0.25, 0.25), 0.14, 1);
  while (y < 45) { cap += r(0.25, 1.5); add(r(1.2, 3.4), cap, r(-0.3, 0.2), 0.32, hash(i, 9, 3) < 0.25 ? 0.7 : 0); }
  const last = cap;
  while (y < 62) add(r(2.6, 6.5), last, r(-0.25, 0.25), 0.45);
  for (const h of [0.5, 0.8, 0.6]) add(h, last, 0.7, 0.12, 1);
  while (y < 110) add(r(1.6, 4), last, r(-0.35, 0.35), 0.4);
}
const bedIndex = new Uint8Array(1300);
for (let k = 0; k < bedIndex.length; k++) { const y = -14 + k * 0.1; let i = 0; while (i < BEDS.length - 1 && BEDS[i]!.y1 <= y) i++; bedIndex[k] = i; }
export const bedAt = (y: number): number => { let i = bedIndex[clamp(Math.floor((y + 14) * 10), 0, 1299)]!; while (i < BEDS.length - 1 && BEDS[i]!.y1 <= y) i++; return i; };
/** Beds are not quite level. */
export const strata = (x: number, y: number, z: number): number => y - 2.1 * n2(x / 170, z / 170, 11) - 0.7 * n2(x / 45, z / 45, 12) + 0.004 * x;

// ───────── hollows that peeled off the big wall

interface Hollow { x: number; y: number; z: number; nx: number; nz: number; w: number; h: number; d: number }
const HOLLOWS: Hollow[] = [];
{ let k = 0;
  for (let i = 8; i < mainLine.length - 8; i += 7) for (const s of [-1, 1]) {
    k++;
    if (hash(k, 1, 3) < 0.36) continue;
    const a = mainLine[i - 2]!, b = mainLine[i + 2]!, p = mainLine[i]!, L = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!), nx = (-(b[1]! - a[1]!) / L) * s, nz = ((b[0]! - a[0]!) / L) * s;
    let t = p[2]! * 0.4; while (t < 130 && mainAt(p[0]! + nx * t, p[1]! + nz * t) < 0) t += 0.5;
    if (t >= 130) continue;
    const big = hash(k, 2, 3), x = p[0]! + nx * t, z = p[1]! + nz * t;
    if (keep(x, z) < 0.9 || Math.hypot(x - LEDGE.x, z - LEDGE.z) < 42) continue;
    HOLLOWS.push({ x, z, y: 5 + 9 * hash(k, 4, 3), nx, nz, w: 4.5 + 9 * big, h: 7 + 9 * hash(k, 5, 3), d: 1.2 + 2.6 * big });
  }
}

// ───────── mesa and river bed

const domeField = (x: number, z: number, i: number): number => { const d = DOMES[i]!, wx = x + 2.5 * n2(x / 16, z / 16, 30 + i), wz = z + 2.5 * n2(x / 16, z / 16, 60 + i); return Math.hypot((wx - d[0]) / d[2], (wz - d[1]) / d[3]); };
const railDist = (x: number, z: number): number => { const e = x < RAIL.west - 6 ? RAIL.west - 6 - x : 0, yard = z > RAIL.z ? 6 * smooth(-132, -120, x) * smooth(-6, -20, x) : 0; return Math.hypot(Math.max(0, Math.abs(z - RAIL.z) - yard), e); };
/** Relief of the plateau without domes. */
export function mesa(x: number, z: number): number {
  const R = Math.hypot(x, z);
  let h = MESA + 1.2 + 3.4 * fbm2(x / 150, z / 150, 4, 40) + 1.1 * n2(x / 34, z / 34, 45) + 7 * smooth(330, 520, R) * (0.55 + 0.6 * n2(x / 120, z / 120, 47));
  // flat steps of slickrock
  const q = h / 1.7, f = Math.floor(q); h = lerp(h, (f + smooth(0.55, 1, q - f)) * 1.7, 0.55);
  h = lerp(RAIL.y, h, smooth(4.5, 17, railDist(x, z)));
  const m = Math.hypot(x - MINE.x, z - MINE.z); h = lerp(MESA + 0.8, h, smooth(8, 18, m));
  return h;
}
/** Distance to everything that is open at the level of the river: walls, slot and caves. */
export const seg = (x: number, z: number, a: readonly number[], b: readonly number[]): { d: number; t: number } => { const ux = b[0]! - a[0]!, uz = b[2]! - a[2]!, t = clamp(((x - a[0]!) * ux + (z - a[2]!) * uz) / (ux * ux + uz * uz)); return { d: Math.hypot(x - a[0]! - ux * t, z - a[2]! - uz * t), t }; };
const inv = (o: { x: number; z: number; yaw: number }): ((x: number, z: number) => [number, number]) => { const a = (o.yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return (x, z) => [(x - o.x) * c - (z - o.z) * s, -(x - o.x) * s - (z - o.z) * c]; };
const inGate = inv(GATE), inSpan = inv(SPAN), inNeedle = inv(NEEDLE), inTwins = inv(TWINS), inLedge = inv(LEDGE);
interface Open { main: number; slot: number; cave: number; all: number }
const O: Open = { main: 0, slot: 0, cave: 0, all: 0 };
export function open(x: number, z: number): Open {
  O.main = mainAt(x, z); O.slot = sample(gSlot, x, z);
  let c = 60;
  c = Math.min(c, Math.hypot(x - HALL.x, z - HALL.z) - HALL.r, Math.max(Math.abs(z - HALL.z) - 13, Math.abs(x - 88) - 14));
  c = Math.min(c, seg(x, z, DRIFT.a, DRIFT.b).d - DRIFT.w / 2 - 0.45, Math.hypot(x - MINE.x, z - MINE.z) - MINE.room);
  const [u, v] = inLedge(x, z); c = Math.min(c, Math.max(Math.abs(u) - LEDGE.w / 2, Math.abs(v) - LEDGE.depth));
  O.cave = c; O.all = Math.min(O.main, O.slot, c);
  return O;
}
export const river = (x: number, z: number): number => sample(gRiver, x, z);
export const road = (x: number, z: number): number => sample(gRoad, x, z);
/** The floor of canyon, slot and caves. */
export function floor(x: number, z: number, o: Open): number {
  const rd = river(x, z) + 1.6 * n2(x / 14, z / 14, 50) + 0.7 * n2(x / 5, z / 5, 51);
  let y = rd < 0 ? -0.12 - 1.25 * smooth(0, -5.5, rd) : lerp(-0.12, 0.95, smooth(0, 7, rd)) + 1.35 * smooth(11, 15, rd + 5 * n2(x / 40, z / 40, 52)) + 0.8 * smooth(20, 30, rd);
  y += 0.35 * fbm2(x / 26, z / 26, 3, 53) * smooth(1, 6, rd);
  if (o.main < 34) { const c = sample(gClimb, x, z); if (c > 0) y += 9 * smooth(0.15, 1, c) + 1.6 * smooth(0.42, 0.45, c) + 2.4 * smooth(0.72, 0.75, c); }
  // Fallen stone at the foot of the walls
  const foot = clamp((o.main + 15) / 15) * smooth(-1, 5, rd), heap = 0.25 + 0.75 * smooth(-0.35, 0.55, n2(x / 31, z / 31, 54));
  y += 6.2 * foot ** 1.8 * heap;
  for (const f of [inGate, inTwins]) { const [u, v] = f(x, z), isGate = f === inGate, d = Math.max(isGate ? Math.abs(u + 19.5) - 5 : Math.max(-u - 17, u - 60), Math.abs(v) - 3); y += 2.6 * clamp(1 - d / 8) ** 1.6 * smooth(-1, 4, rd); }
  { const [u, v] = inNeedle(x, z), d = Math.hypot(u / 1.25, v) - 12.5; y += 8.5 * clamp(1 - d / 23) ** 1.9; const t = NEEDLE.thumb, e = Math.hypot(x - t.x, z - t.z) - t.r; y += 3.2 * clamp(1 - e / 11) ** 1.8; }
  // Track, camp and take-off are flat
  const flat = Math.min(road(x, z) - 2.4, Math.hypot(x - CAMP[0], z - CAMP[1]) - 11, Math.hypot(x - SPAWN[0], z - SPAWN[2]) - 5);
  if (flat < 9 && rd > -1) y = lerp(1.75 + 0.012 * (z - 240) * 0.4, y, smooth(0, 9, flat) * 0.9 + 0.1 * smooth(0, 2, flat));
  // Slot: a sandy floor that climbs and falls again
  if (o.slot < 15) {
    const s = along(x, z), step = (at: number, h: number): number => h * smooth(at - 0.006, at + 0.006, s), up = 1.7 + 1.4 * smooth(0, 0.2, s) + step(0.155, 0.8) + step(0.36, 0.9) + 0.7 * smooth(0.36, 0.5, s) - step(0.7, 0.9) - 2 * smooth(0.72, 0.95, s);
    const f = up + 0.25 * n2(x / 5, z / 5, 57) + 1.1 * clamp((o.slot + 2.2) / 2.2) ** 2;
    y = lerp(f, y, smooth(-4, 5, o.slot - Math.min(0, o.main + 6) * 1.0 - (o.main < 0 ? 6 : 0)));
  }
  if (o.cave < 17 && o.main > -14) {
    const hd = Math.hypot(x - HALL.x, z - HALL.z);
    if (hd < 48) { const s = HALL.shaft, f = 2.3 + 4.2 * smooth(6, 24, x - HALL.x + 6) + 2.4 * clamp(1 - Math.hypot(x - s.x, z - s.z) / 8) ** 1.4 + 0.3 * n2(x / 6, z / 6, 58); y = lerp(f, y, smooth(-10, 10, 82 - x)); }
    const g = seg(x, z, DRIFT.a, DRIFT.b), md = Math.hypot(x - MINE.x, z - MINE.z);
    if (g.d < 27) { const f = lerp(DRIFT.a[1], DRIFT.b[1], g.t); y = lerp(f, y, Math.max(smooth(13, 24, g.d), smooth(-6, 0, Math.min(-o.main, 99) - 4), smooth(1.5, -2.5, o.slot))); if (md < 12) y += 0; }
  }
  return y;
}
/** Height of the terrain: floor, then hidden inside the stone up to the plateau. */
export function ground(x: number, z: number): number {
  const o = column(x, z), d = o.all;
  if (d > 20) return mesa(x, z);
  const [u, v] = inLedge(x, z);
  if (Math.abs(u) < LEDGE.w / 2 + 6 && Math.abs(v) < LEDGE.depth + 6 && o.main > 1) { const f = floor(x, z, o), m = mesa(x, z); return lerp(Math.min(f, LEDGE.y - 2), m, smooth(8, 20, d)); }
  const f = floor(x, z, o);
  if (d < 9.4) return f;
  const m = mesa(x, z), t = d < 11.6 ? 0.62 * ((d - 9.4) / 2.2) : d < 14.6 ? 0.62 + 0.24 * ((d - 11.6) / 3) : 0.86 + 0.14 * ((d - 14.6) / 5.4);
  return lerp(f, m, t);
}

// ───────── stone

const smin = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);
const curve = (t: readonly (readonly number[])[], y: number, c: number): number => { let i = 0; while (i < t.length - 2 && t[i + 1]![0]! < y) i++; const a = t[i]!, b = t[i + 1]!, k = clamp((y - a[0]!) / (b[0]! - a[0]!)), s = k * k * (3 - 2 * k); return lerp(a[c]!, b[c]!, lerp(k, s, 0.6)); };
const NEEDLE_FORM = [[-3, 23, 19], [6, 18.5, 15.5], [13, 15.4, 12], [18, 13, 9.6], [34, 11.6, 8], [46, 10.9, 6.8], [54, 11.4, 6.2], [66, 10.8, 5.6], [73, 8.6, 5], [77, 7.4, 4.6], [79.5, 9.6, 6.4], [86, 8.4, 5.4], [90.5, 5.4, 3.6], [93, 0.7, 0.6]] as const;
const THUMB_FORM = [[-3, 9, 9], [6, 6.6, 6.6], [16, 5, 5], [28, 4.3, 4.3], [31, 3.4, 3.4], [33, 4.9, 4.9], [37, 4.2, 4.2], [39.5, 0.6, 0.6]] as const;
const tower = (u: number, v: number, a: number, b: number): number => (1 - Math.pow(Math.pow(Math.abs(u) / a, 2.8) + Math.pow(Math.abs(v) / b, 2.8), 1 / 2.8)) * Math.min(a, b) * 0.9;
/** Opening with vertical legs and a round top: > 0 outside. */
const arch = (u: number, y: number, w: number, h: number): number => { const q = Math.max(0, y) / h; return (Math.pow(Math.pow(Math.abs(u) / (w / 2), 2.3) + Math.pow(q, 2.3), 1 / 2.3) - 1) * Math.min(w / 2, h) * 0.85; };

/** Everything that depends on x and z only, for the last few columns. */
interface Column extends Open { x: number; z: number; warp: number; top: number; cellBig: number; cell: number; edge: number; crack: number; domes: number[]; hollows: Hollow[] }
const ring: Column[] = Array.from({ length: 1024 }, () => ({ x: 1e9, z: 1e9, main: 0, slot: 0, cave: 0, all: 0, warp: 0, top: 0, cellBig: 0, cell: 0, edge: 0, crack: 0, domes: [], hollows: [] }));
function column(x: number, z: number): Column {
  const c = ring[(Math.floor(x * 16.01) * 37 + Math.floor(z * 16.01) * 5) & 1023]!;
  if (c.x === x && c.z === z) return c;
  const o = open(x, z);
  c.x = x; c.z = z; c.main = o.main; c.slot = o.slot; c.cave = o.cave; c.all = o.all;
  c.warp = -strata(x, 0, z); c.top = 1e9;
  if (o.main < 14) c.cellBig = 3.4 * (1 - smooth(0.02, 0.09, cells(x / 37, z / 37, 90).edge));
  const jx = x + 4.5 * n2(x / 26, z / 26, 81), jz = z + 4.5 * n2(x / 26, z / 26, 82), j = cells(jx / 13.5, jz / 13.5, 80); c.cell = j.cell; c.edge = j.edge; c.crack = 1.3 * smooth(-0.1, 0.5, n2(x / 23, z / 23, 84)) * (1 - smooth(0, 0.08, j.edge));
  c.domes.length = 0; c.hollows.length = 0;
  if (o.main < 9) for (const h of HOLLOWS) if ((x - h.x) ** 2 + (z - h.z) ** 2 < 260) c.hollows.push(h);
  for (let k = 0; k < DOMES.length; k++) { const d = DOMES[k]!; if (Math.abs(x - d[0]) <= d[2] + 5 && Math.abs(z - d[1]) <= d[3] + 5) c.domes.push(k, domeField(x, z, k)); }
  return c;
}
/** Is there no stone above the terrain in this column? */
export const bare = (x: number, z: number): boolean => { const c = column(x, z); return c.all > 24 && c.domes.length === 0; };
const nearFin = (x: number, z: number): boolean => Math.hypot(x - GATE.x, z - GATE.z) < 46 || Math.hypot(x - SPAN.x, z - SPAN.z) < 46 || Math.hypot(x - TWINS.x, z - TWINS.z) < 46 || Math.hypot(x - NEEDLE.x, z - NEEDLE.z) < 48;
/** Signed "distance" to the surface, positive inside. `lite` leaves out small detail (ambient occlusion). */
export function rock(x: number, y: number, z: number, lite = false): number {
  const o = column(x, z), main = o.main, slot = o.slot, cave = o.cave, all = o.all;
  if (all < 6 && all > -200 && main < -9 && slot > 16 && cave > 14 && !nearFin(x, z)) return main;
  const yb = y - o.warp, i = bedAt(yb), B = BEDS[i]!, t = (yb - B.y0) / (B.y1 - B.y0);
  const vary = 0.45 + 0.75 * (n2(x / 24, z / 24 + i * 5.7, 70) * 0.5 + 0.5);
  let detail = B.off * vary + B.round * Math.pow(Math.abs(2 * t - 1), 6);
  if (!lite) {
    // Tall joints run through the big wall and faintly through the beds above, each of those also breaks into slabs of its own
    const massive = yb > 7 && yb < 25, tall = (o.cell - 0.5) * 2.6 * smooth(0, 0.16, o.edge) + o.crack + 0.9 * n3(x / 9, y / 15, z / 9, 4);
    let j = tall * (massive ? 1 : 0.55);
    if (!massive) { const size = 6 + (B.y1 - B.y0) * 3.2, c = cells(x / size + i * 0.37, z / size, 83 + i * 3), loud = hash(i, 8, 5) < 0.45 ? 0.3 : 1; j += ((c.cell - 0.5) * 1.5 * loud + 0.35 * loud * (1 - smooth(0, 0.05, c.edge))) * (1 - 0.5 * B.soft); }
    detail += j + 0.26 * n3(x / 2.7, y / 2.2, z / 2.7, 1) + 0.13 * n3(x / 1.3, y / 0.55, z / 1.3, 2) + 0.35 * n3(x / 7, y / 9, z / 7, 3);
  }
  // Plateau with canyon and slot cut into it
  let f = 99;
  if (main < 40) {
    f = main - B.set * (0.55 + 0.7 * vary) - detail;
    if (!lite && main < 14) f -= o.cellBig * smooth(3, 10, yb);
    for (const h of o.hollows) { const dx = x - h.x, dz = z - h.z, dn = dx * h.nx + dz * h.nz, ds = -dx * h.nz + dz * h.nx, q = y < h.y ? (h.y - y) / (h.h * 0.45) : (y - h.y) / h.h, r = Math.sqrt((dn / (h.d + 2.2)) ** 2 + (ds / h.w) ** 2 + q * q); f = Math.min(f, (r - 1) * 3.2 + 0.25 * detail); }
  }
  if (slot < 16) {
    const wx = 2.9 * n3(x / 14, y / 10, z / 14, 20) + 1.25 * n3(x / 5.5, y / 5, z / 5.5, 21), wz = 2.9 * n3(x / 14, y / 10, z / 14, 23) + 1.25 * n3(x / 5.5, y / 5, z / 5.5, 24);
    const k = smooth(-2, 6, main), ws = sample(gSlot, x + wx * k, z + wz * k);
    f = Math.min(f, ws - 0.2 - 0.9 * smooth(8, 26, y) - 3.2 * smooth(27, 44, y) ** 1.5 - (lite ? 0 : lerp(0.12, 0.5, smooth(20, 34, y)) * detail + 0.035 * Math.sin(yb * 4.4 + 2 * n2(x / 9, z / 9, 26))));
  }
  // Caves
  if (cave < 14 && y < 60) {
    const rough = lite ? 0 : 0.55 * detail;
    const hx = x - HALL.x, hz = z - HALL.z, hr = Math.hypot(hx, hz);
    if (hr < 46) {
      const q = Math.max(0, y - 2) / HALL.h, dome = (Math.pow(Math.pow(hr / HALL.r, 2.4) + Math.pow(q, 2.2), 1 / 2.3) - 1) * HALL.r * 0.9;
      const mouth = Math.max(arch(hz + 0.12 * (x - 80), y - 2, 31, 18.5), x - HALL.x);
      const s = HALL.shaft, sr = Math.hypot(x - s.x - 1.6 * n3(x / 14, y / 10, z / 14, 27), z - s.z - 1.6 * n3(x / 14, y / 10, z / 14, 28)) - s.r - 2.6 * smooth(36, 44, y) - 2 * smooth(26, 20, y);
      f = Math.min(f, smin(smin(dome, mouth, 4), Math.max(sr, 18 - y), 3) - rough * 0.8);
    }
    const g = seg(x, z, DRIFT.a, DRIFT.b);
    if (g.d < 12) {
      const base = lerp(DRIFT.a[1], DRIFT.b[1], g.t), w = DRIFT.w / 2, h = driftHeight(g.t), q = Math.max(g.d - w, y - base - h, 0) || Math.max(g.d - w, y - base - h);
      const md = Math.max(Math.abs(x - MINE.x), Math.abs(z - MINE.z)), room = Math.max(Math.hypot(x - MINE.x, z - MINE.z) - MINE.room - 0.8 * n2(x / 4, z / 4, 29), y - base - 6.4 - 0.7 * n2(x / 3, z / 3, 31)), shaft = Math.max(md - MINE.w / 2, base - y);
      f = Math.min(f, Math.min(smin(q, room, 1.2), shaft) - 0.35 * rough + 0.15);
    }
    const [u, v] = inLedge(x, z);
    if (Math.abs(u) < 34 && Math.abs(v) < 24) {
      const q = y < LEDGE.y ? 9 : (y - LEDGE.y) / LEDGE.h, r = Math.pow(Math.pow(Math.abs(u) / (LEDGE.w / 2), 2.6) + Math.pow(Math.max(0, -v + 2) / LEDGE.depth, 2.4) + Math.pow(q, 2), 1 / 2.4);
      f = Math.min(f, Math.max((r - 1) * 9 - rough * 0.5, LEDGE.y - y));
    }
  }
  // Top of the plateau, a little above the terrain near the edge and below it further back
  if (y > 30 && all <= 27 && o.top === 1e9) o.top = mesa(x, z) + lerp(0.5, -1.9, smooth(16, 23, all)) + 0.5 * n2(x / 7, z / 7, 33) * smooth(20, 13, all) * smooth(5, 9, railDist(x, z));
  const top = y > 30 ? o.top : 99;
  f = all > 27 ? 41 - y : smin(f, top - y, 1.4);
  // Domes
  if (y > 36) for (let q = 0; q < o.domes.length; q += 2) {
    const k = o.domes[q]!, d = DOMES[k]!;
    const h = (y - MESA) / d[4], rr = h >= 1 ? -(h - 1) : Math.pow(1 - Math.pow(Math.max(0, h), 1.8), 0.5), m = Math.min(d[2], d[3]);
    let s = Math.min((rr - o.domes[q + 1]!) * m * 0.8 - 0.9 * detail, MESA + d[4] - y);
    if (k === 0) { const a = arch(z - RAIL.z, y - RAIL.y + 0.6, 6.4, 7.4) + (lite ? 0 : 0.18 * n3(x / 2, y / 2, z / 2, 34)); s = Math.min(s, a); if (y > RAIL.y - 0.2) f = Math.min(f, a); }
    f = smax(f, s, 1.2);
  }
  // Fins, bridge and towers stand in the open
  if (all < 6) {
    { const [u, v] = inGate(x, z);
      if (u > -34 && u < 44 && Math.abs(v) < 15) {
        const crest = 31 + 0.055 * u + 2.2 * n2(u / 13, 3.3, 35) - 0.012 * v * v, th = 3.4 + 2.6 * smooth(26, 0, y) + 1.4 * n2(u / 11, y / 12, 36) + 2.6 * smooth(18, 34, u), tip = 25.5 - 1.6 * smooth(0, 26, y) + (y < 9 ? (9 - y) * 0.35 : 0);
        let s = smin(smin(th - Math.abs(v + 1.3 * n2(u / 17, y / 20, 37)), u + tip, 2.5), crest - y, 2.2) - 0.75 * detail;
        s = Math.min(s, arch(u + 0.8 * n2(y / 9, 1, 38), y - GATE.base, GATE.w * (1 + 0.004 * v * v), GATE.h * (1 + 0.003 * v * v)) - 0.4 * detail);
        f = smax(f, s, 1.5);
      } }
    { const [u, v] = inSpan(x, z);
      if (Math.abs(u) < SPAN.half + 16 && Math.abs(v) < 16) {
        const q = Math.abs(u) / SPAN.half, low = SPAN.under - (SPAN.under - 4) * Math.pow(q, 2.9), up = SPAN.top + 5 * q * q, th = 3.3 + 3.4 * q * q + 0.7 * n2(u / 9, y / 9, 39);
        const s = smin(smin(th - Math.abs(v + 1.2 * n2(u / 15, 0.5, 41)), up - y, 2), (y - low) * 0.8, 2.4) - 0.6 * detail;
        f = smax(f, s, 3);
      } }
    { const [u, v] = inTwins(x, z);
      if (u > -30 && u < 44 && Math.abs(v) < 13) {
        const crest = 23.5 + 0.12 * u + 1.6 * n2(u / 9, 8, 42), th = 2.7 + 2.4 * smooth(20, 2, y) + 0.8 * n2(u / 8, y / 8, 43);
        let s = smin(smin(th - Math.abs(v + n2(u / 12, 2, 44)), u + 17.5 + (y < 8 ? (8 - y) * 0.4 : 0), 2), crest - y, 2) - 0.7 * detail;
        for (const [c, w, h, b] of TWINS.windows) { const du = u - c + 0.9 * n2(y / 6, c, 45), dy = y - b; s = Math.min(s, Math.max(arch(du, dy, w * (1 + 0.006 * v * v), h) , b - y - 0.12 * v * v + 0.5 * n2(u / 3, c, 47)) - 0.35 * detail); }
        f = smax(f, s, 1.5);
      } }
    { const [u, v] = inNeedle(x, z);
      if (Math.abs(u) < 29 && Math.abs(v) < 26) {
        const a = curve(NEEDLE_FORM, y, 1), b = curve(NEEDLE_FORM, y, 2), k = clamp(a / 9) * (y > 76 ? 0.8 : 0.5), lean = 1.3 * n2(y / 30, 4, 46), flute = 0.8 * n2(Math.atan2(v * 1.7, u) * 2.2, y / 60, 49);
        let s = Math.min(tower(u + lean, v + 0.6 * n2(y / 19, 9, 46), a, b) - k * detail - flute, 93 - y);
        const e = NEEDLE.eye, dy = (y - e.y) / (e.h / 2), g = Math.pow(Math.pow(Math.abs(u + 0.3 + 0.5 * dy) / (e.w / 2), 2.2) + Math.pow(Math.abs(dy), dy < 0 ? 2.6 : 2), 1 / 2.2) - 1;
        s = Math.min(s, g * e.w * 0.45 - 0.35 * detail);
        f = smax(f, s, 1);
      }
      const h = NEEDLE.thumb, tx = x - h.x, tz = z - h.z;
      if (Math.abs(tx) < 13 && Math.abs(tz) < 13) { const a = curve(THUMB_FORM, y, 1); f = smax(f, Math.min(tower(tx + 0.6 * n2(y / 11, 6, 48), tz, a, a) - 0.45 * clamp(a / 5) * detail, 39.5 - y), 1); }
    }
  }
  return f;
}

/** Colour of the stone (linear, multiplies the texture) and how weathered it is: [r, g, b, dirt, edge]. */
export function shade(x: number, y: number, z: number, ny: number, ao: number, out: number[]): void {
  const yb = strata(x, y, z) + 0.35 * n2(x / 6, z / 6, 100), i = bedAt(yb), B = BEDS[i]!, h = hash(i, 3, 101), big = n2(x / 60, z / 60, 102) * 0.5 + 0.5;
  // orange body, brick red and cream beds
  let r = 0.62 + 0.1 * h, g = 0.6 + 0.12 * h, b = 0.56 + 0.12 * hash(i, 4, 101);
  const cream = smooth(0.72, 0.8, hash(i, 6, 101)) * (yb > 24 ? 1 : 0.35) * (0.5 + 0.5 * big), dark = Math.max(B.soft * 0.7, smooth(0.24, 0.16, hash(i, 7, 101)) * 0.55);
  r = lerp(r, 0.86, cream); g = lerp(g, 0.98, cream); b = lerp(b, 1, cream);
  r *= 1 - 0.34 * dark; g *= 1 - 0.46 * dark; b *= 1 - 0.36 * dark;
  // Thick members of the formation, brick red and orange, that can be followed around the whole canyon
  const member = smooth(-0.22, 0.26, n2(yb / 8.5, 3.3, 110) + 0.25 * n2(x / 80, z / 80, 111)); r *= lerp(0.86, 1.07, member); g *= lerp(0.7, 1.08, member); b *= lerp(0.72, 1.06, member);
  const lam = 0.5 + 0.5 * Math.sin(yb * 3.1 + 3 * n2(x / 20, z / 20, 103)) * Math.cos(yb * 7.3); r *= 0.94 + 0.09 * lam; g *= 0.92 + 0.12 * lam; b *= 0.92 + 0.12 * lam;
  // Varnish runs down the big faces from the ledges above
  const steep = smooth(0.45, 0.1, Math.abs(ny)), run = n2((x + z * 0.6) / 3.1, (z - x * 0.6) / 3.1 + y / 80, 104) + 0.5 * n2((x + z * 0.6) / 1.3, (z - x * 0.6) / 1.3 + y / 50, 105), field = smooth(-0.3, 0.32, n2(x / 34, z / 34 + y / 60, 106));
  const varnish = steep * field * smooth(0.02, 0.5, run) * smooth(3, 13, yb) * (0.55 + 0.45 * smooth(6, 25, yb)) * 0.78;
  r = lerp(r, 0.17, varnish); g = lerp(g, 0.21, varnish); b = lerp(b, 0.32, varnish);
  // Sand and dust lie on everything flat
  const flat = smooth(0.66, 0.93, ny), dust = flat * 0.55, drift = flat * clamp(0.62 + 0.9 * n2(x / 11, z / 11, 112) + 0.5 * n2(x / 37, z / 37, 113)); r = lerp(r, 0.86, dust); g = lerp(g, 0.8, dust); b = lerp(b, 0.76, dust);
  // damp foot at the river
  const wet = smooth(1.3, 0.1, y); r *= 1 - 0.45 * wet; g *= 1 - 0.42 * wet; b *= 1 - 0.36 * wet;
  const occ = lerp(1, ao, 0.55); out[0] = r * occ; out[1] = g * occ; out[2] = b * occ; out[3] = clamp(Math.max((1 - ao) * 0.42, drift)); out[4] = 0;
}
