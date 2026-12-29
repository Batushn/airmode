// Site plan of Sümela, the monastery of the Virgin on the Karadağ above the Altındere valley near Maçka, Trabzon (40°41'24"N 39°39'30"E).
// x = east, z = south, metres, y = 0 is the stream. The facade looks east like the real one, the stream runs north to the Black Sea.
//
// Measures and where they come from:
// - Guest and monks' building: 40 m long, 14 m deep, 17 m high up to the eaves without the substructure (blog.otelz.com/tr/sumela-manastiri, gezi-yorum.net), dated 1840
//   (en.wikipedia.org/wiki/Sumela_Monastery). With that scale the photograph "Sumela From Across Valley.JPG" (Wikimedia Commons) gives the whole front: 85 m in seven blocks, the
//   gallery of nine arches on the top floor, the stack of open loggias beside it, 2.6 m from window to window, 29 m from the eaves to the foot of the substructure.
// - Order of the blocks, hipped tile roofs, chimneys, timber bays: "Sümela Manastır.jpg" (after the restoration). Courtyard, stacked terraces, inner stair, chapels and the church in the
//   cave: "Courtyard of the Sümela Monastery.jpg", "Monastero di sumela, veduta 01 / 05,1.jpg", "Sumela - Kloster und Felsenkirche.JPG".
// - Aqueduct with wide arches against the rock and the long narrow stair beside it: "Aqueduct of Sumela.JPG", "Sumela aquaduct.jpg"; ten arches on old photographs (Wikipedia); 88 to 100 steps in
//   Turkish travel texts, a hundred here.
// - 300 m above the stream, about 1150 to 1200 m above the sea (tr.wikipedia.org, en.wikipedia.org).
// What is not true to the place: the ledge lies 170 m above the stream and not 300, the slope below is shorter. The aqueduct has eight arches and not ten, and the
// rock behind it is hollowed out so that a drone fits between.
// The shoulder with the viewing deck is nearer than the real viewpoints, both waterfalls, the stream meadow and the tea house beside the bridge are arranged freely.
// Weathering and the meeting with the rock are drawn freely after the photographs: stepped footings, corner buttresses, quoins, coursed stone in the substructures, shutters, streaks
// and damp patches, the rock that climbs over the foot of the walls. Their places are not measured.
export type XZ = [x: number, z: number];

export const SIZE = 1024, RES = 1025, BASE = 150;
export const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const hash = (x: number, z: number): number => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const noise = (x: number, z: number): number => { const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
export const fbm = (x: number, z: number): number => noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1) * 0.3 + noise(x * 4.3, z * 4.3 + 3) * 0.15;
/** Yaw that turns local -Z into the direction (dx, dz). */
export const facing = (dx: number, dz: number): number => (Math.atan2(-dx, -dz) * 180) / Math.PI;

/** Curve through [position, value] pairs, read off a table: half a million samples of the ground ask for it. */
function track(keys: [number, number][]): (v: number) => number {
  const lo = keys[0]![0], hi = keys[keys.length - 1]![0], n = Math.ceil(hi - lo) * 2, t = new Float64Array(n + 2);
  for (let i = 0; i <= n + 1; i++) {
    const v = Math.min(hi, lo + (i / n) * (hi - lo)); let k = 0; while (k + 2 < keys.length && keys[k + 1]![0] < v) k++;
    const p = (q: number): [number, number] => keys[clamp(q, 0, keys.length - 1)]!, [x0, y0] = p(k), [x1, y1] = p(k + 1), h = x1 - x0;
    const m = (q: number): number => { if (q <= 0 || q >= keys.length - 1) return (p(q + 1)[1] - p(q - 1)[1]) / (p(q + 1)[0] - p(q - 1)[0] || 1); const a = (p(q)[1] - p(q - 1)[1]) / (p(q)[0] - p(q - 1)[0]), b = (p(q + 1)[1] - p(q)[1]) / (p(q + 1)[0] - p(q)[0]); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
    const u = (v - x0) / h, m0 = m(k) * h, m1 = m(k + 1) * h;
    t[i] = (2 * u ** 3 - 3 * u * u + 1) * y0 + (u ** 3 - 2 * u * u + u) * m0 + (-2 * u ** 3 + 3 * u * u) * y1 + (u ** 3 - u * u) * m1;
  }
  return (v) => { const q = clamp((v - lo) / (hi - lo)) * n, i = Math.min(n - 1, Math.floor(q)); return t[i]! + (t[i + 1]! - t[i]!) * (q - i); };
}

// ───────── the rock

/** Line of the great cliff, its foot, its rim. */
export const face = track([[-300, 0], [-240, -24], [-190, -50], [-140, -72], [-90, -86], [-46, -92], [20, -92], [100, -92], [116, -96], [150, -103], [190, -108], [230, -112], [300, -116]]);
export const foot = track([[-300, 58], [-240, 56], [-190, 62], [-140, 76], [-90, 98], [-45, 124], [20, 137], [60, 149], [105, 158], [150, 161], [190, 163], [230, 165], [300, 166]]);
export const rim = track([[-300, 62], [-240, 74], [-190, 146], [-140, 206], [-90, 258], [-45, 294], [-10, 301], [30, 294], [70, 274], [105, 246], [150, 212], [190, 184], [226, 167], [300, 168]]);
export const CLIFF = { south: 224, north: -238 } as const;

/** Courtyard level, line of the facade, and s = 0 of the facade, which runs north from there. */
export const LEDGE = 170, FRONT = -92, ORIGIN = 45;
export const sOf = (z: number): number => ORIGIN - z;
/** Point on the ledge: s metres along the facade, d metres into the mountain. */
export const onLedge = (s: number, d: number): XZ => [FRONT - d, ORIGIN - s];
/** How deep the overhang reaches at z. */
const deep = track([[-60, 0], [-46, 0], [-36, 16], [-26, 33], [-8, 36], [8, 34], [22, 29], [40, 25], [50, 15], [60, 13.4], [92, 13.4], [101, 6], [108, 0], [120, 0]]);
export const recess = (z: number): number => (z < -46 || z > 108 ? 0 : deep(z));
export const LEDGE_NORTH = -46, LEDGE_SOUTH = 108;
/** Level of the ledge along the facade: the bench of the stair in the south, the rock below the upper houses, the courtyard. */
const levelOf = track([[-64, 159], [-50, 162.6], [-12, 171.5], [-3, 173.4], [9, 173.4], [17, 170], [100, 170]]);
export const ledge = (z: number): number => levelOf(sOf(z));
/** The rock below the arches of the aqueduct lies higher than the stair in front of it. */
export const sill = (z: number): number => { const s = sOf(z); return s > -3 || s < -56 ? ledge(z) : lerp(ledge(z), lerp(180.4, 176.2, clamp((-3 - s) / 40)), smooth(-56, -51, s) * smooth(-3, -5, s)); };
/** Foot of the masonry below each block of the facade. */
const base = track([[-60, 158], [-3, 172], [0, 172.6], [9, 172.6], [16, 170], [17.5, 163], [27, 161], [30, 156.5], [44, 155], [47, 151], [58, 150], [61, 148], [79, 147.6], [82, 151.5], [88, 154]]);
export const footing = (z: number): number => base(sOf(z));

/** Rib of the mountain in front of the monastery: a second cliff with a waterfall, level ground on top. */
export const SHOULDER = { x: 20, north: 52, south: 184, y: 106 } as const;
export const face2 = (z: number): number => 19 + 5 * Math.sin(z / 21 + 1.1) + 3 * Math.sin(z / 9.3);
export const has2 = (z: number): number => smooth(36, 70, z) * smooth(212, 160, z);

/** Hollow behind the waterfall. */
export const cave = (z: number): number => 9 * smooth(19, 12, Math.abs(z - 126));
/** Third one on the other side of the stream. */
export const face3 = (z: number): number => 172 + 7 * Math.sin(z / 26) + 3 * Math.sin(z / 11 + 2);
export const has3 = (z: number): number => smooth(-150, -128, z) * smooth(-26, -46, z);

// ───────── water

export const stream = track(Array.from({ length: 53 }, (_, i): [number, number] => { const z = -520 + i * 20, q = 90 + 17 * Math.sin(z / 71 + 0.9) + 8 * Math.sin(z / 33); return [z, z > -10 && z < 60 ? lerp(q, 92, 0.6) : q]; }));
export const wide = (z: number): number => 5 + 1.9 * Math.sin(z / 17) * Math.sin(z / 41 + 1);
export const BRIDGE: XZ = [stream(22), 22];
/** The waterfall of the brook, and the veil on the great cliff in the north. */
export const FALL = { z: 126, x: 24.4, top: 107.4, foot: 48 }, VEIL = { z: -150, x: -66.5, top: 196, foot: 72 };
/** Brook on the shoulder that feeds the fall, and what runs on from its pool to the stream. */
export const BROOK: XZ[] = [[-96, 168], [-70, 152], [-40, 140], [-12, 128], [14, 126], [30, 126]], RUN: XZ[] = [[31, 126], [44, 120], [58, 126], [72, 119], [86, 121], [96, 118]];
export const MEADOW = { x: 62, z: 44, r: 27 } as const;
export const HOUSE: XZ = [55, 40];

// ───────── the path: tea house, two hairpins, viewing deck, foot of the stair. It climbs no steeper than the ground lets it

export const PATH: [x: number, z: number, y: number][] = [[87, 22, 4.7], [80, 22.6, 4.4], [73, 20, 4.1], [65, 12, 5.4], [59, 2, 8.2], [58, -11, 13.5], [55, -25, 19.5], [46, -40, 25.5], [34, -55, 31.5], [20, -70, 38], [9, -80, 42], [1, -84, 45.5], [-3, -77, 49.5], [-4, -64, 54.5], [-6, -49, 60.5], [-7, -33, 66.5], [-11, -17, 72.5], [-17, -2, 78.5], [-23, 14, 84.5], [-25, 28, 89], [-20, 40, 93], [-11, 50, 97], [-5, 61, 101], [-9, 73, 104.5], [-21, 82, 109.5], [-34, 92, 115.5], [-44, 106, 122], [-56, 119, 129], [-68, 126, 137], [-79, 126, 146], [-86, 119, 153], [-91, 110, 159], [-93, 102, 161.5], [-94.6, 96, 162.4]];
/** The track beyond the bridge, lost in the wood. */
const BEYOND: [number, number, number][] = [[113, 22, 4.7], [119, 24, 5], [124, 33, 5.6], [124, 48, 6.4], [128, 62, 8]];
export const DECK: XZ = [11, 72];
/** Start on the rim of the great cliff. */
export const LOOKOUT: XZ = [-97.5, -8];
/** Start on the gravel bank up the valley. */
export const CAMP: XZ = [83, 305];
export function curve3(p: readonly [number, number, number][], step = 1): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[Math.max(0, i - 1)]!, b = p[i]!, c = p[i + 1]!, d = p[Math.min(p.length - 1, i + 2)]!, n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k++) { const t = k / n, f = (q: 0 | 1 | 2): number => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3); out.push([f(0), f(1), f(2)]); }
  }
  out.push([...p[p.length - 1]!]); return out;
}
export const WAY = curve3(PATH);
const flat = (p: readonly XZ[], y: (t: number) => number): [number, number, number][] => p.map(([x, z], i) => [x, z, y(i / (p.length - 1))]);
export const BROOKS = [curve3(flat(BROOK, () => 0)), curve3(flat(RUN, () => 0))] as const;

/** Distances to a line, painted into a grid once: metres, and the value carried along the line. */
interface Trail { d: Float32Array; v: Float32Array }
const G = SIZE + 1;
function trail(line: readonly [number, number, number][], reach: number, onto?: Trail): Trail {
  const d = onto?.d ?? new Float32Array(G * G).fill(99), v = onto?.v ?? new Float32Array(G * G);
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az, ay] = line[i]!, [bx, bz, by] = line[i + 1]!, l = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
    for (let j = Math.max(0, Math.floor(Math.min(az, bz) - reach + 512)); j <= Math.min(G - 1, Math.ceil(Math.max(az, bz) + reach + 512)); j++) for (let k = Math.max(0, Math.floor(Math.min(ax, bx) - reach + 512)); k <= Math.min(G - 1, Math.ceil(Math.max(ax, bx) + reach + 512)); k++) {
      const x = k - 512, z = j - 512, t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l), q = Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)), o = j * G + k;
      if (q < d[o]!) { d[o] = q; v[o] = lerp(ay, by, t); }
    }
  }
  return { d, v };
}

// ───────── the ground

/** The mountain above the rim. */
export function upland(x: number, z: number): number {
  const d = Math.max(0, face(z) - x);
  // Away from the rim the spur turns to the north-west, and nothing runs straight
  z += (d * 0.3 + (fbm(x / 120 + 4, z / 120) - 0.5) * 130) * smooth(14, 120, d);
  const r = rim(z), top = 372 - 70 * smooth(-120, -330, z) - 25 * smooth(150, 330, z), k = lerp(0.42, 0.7, smooth(40, 200, Math.abs(z - 5)));
  return r + Math.max(20, top - r) * (1 - Math.exp((-k * d) / Math.max(20, top - r))) + smooth(16, 70, d) * (fbm(x / 46, z / 46) - 0.5) * 30;
}
function west(x: number, z: number, xs: number): number {
  const X = face(z), F = foot(z), bank = xs - wide(z) - 2, m = 3 + 24 * smooth(-14, 14, z) * smooth(88, 62, z) + 7 * smooth(-90, -130, z), q = clamp((bank - m - x) / (bank - m - X)), rough = (fbm(x / 31, z / 31) - 0.5);
  let s = 1.5 + (bank - x) * 0.035 + (F - 2) * (q * 0.86 + 0.14 * smooth(0.1, 0.95, q)) + rough * 17 * smooth(0, 0.12, q) * smooth(1, 0.86, q);
  // Gullies down the fall line
  const g = noise(z / 27 + rough * 0.8, 3.3); s -= 7 * smooth(0.62, 0.85, g) * smooth(0.05, 0.3, q) * smooth(0.98, 0.8, q);
  const w = has2(z + rough * 34 * smooth(24, 8, x));
  if (w > 0) { const x2 = face2(z), u = clamp((x2 - x) / (x2 - X)); if (x < x2) { const h = lerp(SHOULDER.y, F, u ** 1.9) + rough * 7 * smooth(0, 0.2, u) * smooth(1, 0.8, u); s = lerp(s, Math.max(s, h), w * smooth(3, 7.5, x2 - x - cave(z))); } }
  return s;
}
function east(x: number, z: number, xs: number): number {
  const a = x - xs - wide(z) - 2, n = fbm(x / 58 + 9, z / 58), d = Math.max(0, a - 5 - 9 * noise(z / 40, 6));
  let s = 1.4 + Math.min(a, 12) * 0.05 + 420 * (1 - Math.exp((-0.95 * d) / 420)) + (n - 0.5) * 42 * smooth(10, 90, d) + (fbm(x / 17, z / 17) - 0.5) * 5 * smooth(4, 20, d);
  // The first slope is broken by steps of rock
  const k = s / 34 + noise(z / 50, x / 80) * 1.2, f = k - Math.floor(k); s += 13 * (smooth(0.35, 0.65, f) - f) * smooth(20, 60, d) * smooth(0.45, 0.75, noise(x / 95 + 3, z / 95));
  const w = has3(z);
  if (w > 0) { const u = x - face3(z); s += w * (24 * smooth(3.5, 8, u) * smooth(120, 30, u) - 7 * smooth(-26, 0, u) * smooth(2, 0, u)); }
  return s;
}
/** Height the ground has without paths, brooks and building ground. */
export function wild(x: number, z: number): number {
  const xs = stream(z), a = Math.abs(x - xs), half = wide(z);
  if (a < half + 2) { const riffle = noise(z / 9, 5), bed = -0.22 - 0.75 * riffle - 0.45 * noise(x / 3, z / 3); return lerp(bed, 1.5, smooth(half * 0.55, half + 2, a)) + (noise(x / 1.7, z / 1.7) - 0.5) * (0.35 + 0.9 * smooth(half * 0.6, half + 1, a)); }
  if (x > xs) return east(x, z, xs);
  const X = face(z), d = X - x;
  if (d <= 0) return west(x, z, xs);
  const F = foot(z), top = upland(x, z), W = recess(z);
  // Beyond the ends of the wall the slope runs on without a crease
  if (z > CLIFF.south || z < CLIFF.north) return lerp(west(X, z, xs), top, 1 - (1 - clamp(d / (24 + 60 * smooth(0, 90, Math.max(z - CLIFF.south, CLIFF.north - z))))) ** 2);
  // The slope runs on under the rock, which steps back in places: no ditch behind its foot
  const under = Math.max(F - 1, Math.min(west(X, z, xs) + 0.1, F + 9));
  if (W <= 0) return d < 11 ? under + d * 0.1 : lerp(under + 1.1, top, smooth(11, 16, d));
  if (d < 8) return lerp(under + d * 0.1, ledge(z), smooth(3.4, 6.5, d));
  if (d < W + 5) return ledge(z);
  return lerp(ledge(z), top, smooth(W + 5, W + 10, d));
}

let grid: Float32Array | undefined, trails: { way: Trail; brook: Trail; run: Trail } | undefined;
const lines = (): { way: Trail; brook: Trail; run: Trail } => (trails ??= { way: trail(WAY, 12, trail(curve3(BEYOND), 12)), brook: trail(BROOKS[0], 7), run: trail(BROOKS[1], 7) });
export function heights(): Float32Array {
  if (grid) return grid;
  grid = new Float32Array(RES * RES);
  const { way, brook, run } = lines();
  for (let j = 0, k = 0; j < RES; j++) for (let i = 0; i < RES; i++, k++) {
    const x = i - 512, z = j - 512; let h = wild(x, z);
    if (x > -130 && x < 140 && z > -80 && z < 200) {
      const s = sOf(z), d = FRONT - x;
      // Higher rock below the arches of the aqueduct; the bench of the stair in front of it is the top of the rock face, see rock.ts
      if (s > -58 && s < 0 && d > 3.2 && d < recess(z) + 5) h = lerp(ledge(z), sill(z), smooth(3.2, 4.2, d));
      const m = Math.hypot((x - MEADOW.x) / 1.25, z - MEADOW.z); if (m < MEADOW.r && x < stream(z) - wide(z) - 1) h = lerp(2.4 + (noise(x / 6, z / 6) - 0.5) * 0.4, h, smooth(MEADOW.r - 9, MEADOW.r, m));
      if (has2(z) > 0 && x < face2(z) - 5) { const q = Math.hypot(x - DECK[0] + 8, z - DECK[1] - 6); if (q < 18) h = lerp(SHOULDER.y + 0.3, h, smooth(10, 18, q)); }
      if (brook.d[k]! < 6 && x < face2(z) - 2) h -= 1.5 * smooth(5.5, 0.8, brook.d[k]!);
      if (run.d[k]! < 7) h = Math.min(h, lerp(-0.4 + Math.max(0, h) * 0.86, h, smooth(1.2, 6.5, run.d[k]!)));
      const w = way.d[k]!; if (w < 11) h = lerp(way.v[k]!, h, smooth(1.7, clamp(1.7 + Math.abs(h - way.v[k]!) * 1.15, h > way.v[k]! ? 4.2 : 5.5, 11), w));
    }
    grid[k] = Math.round(h * 100) / 100;
  }
  return grid;
}
/** Height of the ground, the same as in the terrain. */
export function ground(x: number, z: number): number {
  const h = heights(), u = clamp(x + 512, 0, RES - 1.001), v = clamp(z + 512, 0, RES - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * RES + i;
  return (h[k]! * (1 - a) + h[k + 1]! * a) * (1 - b) + (h[k + RES]! * (1 - a) + h[k + RES + 1]! * a) * b;
}
export const toWay = (x: number, z: number): number => { const i = Math.round(x + 512), j = Math.round(z + 512); return i < 0 || j < 0 || i >= G || j >= G ? 99 : lines().way.d[j * G + i]!; };
export const toBrook = (x: number, z: number): number => { const i = Math.round(x + 512), j = Math.round(z + 512); return i < 0 || j < 0 || i >= G || j >= G ? 99 : Math.min(lines().brook.d[j * G + i]!, lines().run.d[j * G + i]!); };
/** Surface of the brook: over its bed, over the rock where it reaches the lip. */
export const brookLevel = (x: number, z: number): number => { const back = face2(z) - 8.5 - cave(z); return x < face2(z) + 1 && has2(z) > 0.5 && x > back - 3 ? ground(back, z) + 0.62 : ground(x, z) + 0.32; };
