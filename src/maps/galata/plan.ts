// The drawing of Galata: +x is east, +z south, the origin lies on the slope between the tower and the Golden Horn.
//
// True to the place
// - Tower, https://en.wikipedia.org/wiki/Galata_Tower: outer diameter 16.45 m, wall 3.75 m, tip of the roof 62.59 m, finial of about 7 m on top of it, floor of the
//   gallery at 40.04 m, floor of the arcade storey at 32.60 m, 14 arches there and 14 openings in the drum behind the gallery, terrace 1.2 m wide with a railing of
//   1.1 m between posts that carry stone balls of 35 cm, bricks in bands at 13.20 and 17.17 m, 7 windows with pointed arches at 24.35 m and 14 smaller ones at
//   27.90 m, dormers to the four sides below 50.29 m, lead on the cone, ground at 35 m above the sea. The profile of cornices and cone was measured in photographs
//   against the known diameter: eaves 15 m wide at 44.3 m, on them a flat ledge and a straight cone 12.6 m wide at its foot.
// - Streets: the net around the tower follows the real one (https://www.openstreetmap.org, looked at for directions and distances): Büyük Hendek comes down from
//   the north-west, Galip Dede and Serdar-ı Ekrem meet in the east, Yüksek Kaldırım and Camekan go down to Bankalar Caddesi, the square opens to the north and east.
// - Kamondo stairs: two flights around a planter, one landing, two flights around an oval, one head (photographs in https://commons.wikimedia.org, Camondo Stairs).
// - Galata Bridge, https://en.wikipedia.org/wiki/Galata_Bridge: 42 m wide, bascule span of 80 m, tram in the middle, restaurants below the deck.
// - The old city stands in its true directions as seen from the tower: Süleymaniye 219 degrees, Yeni Cami 194, Blue Mosque 175, Hagia Sophia 165, Topkapı 154. The sun
//   has just gone down in the west-south-west, as in spring and autumn.
// Changed
// - From the tower to the water it is 243 m here and about 410 m in reality, the bridge is 330 m long in place of 490 m, the old city stands 0.7 times as far away.
// - Camekan runs a little straighter and all lanes are up to two metres wider, so that a drone fits between the bay windows. Houses are free inventions in the
//   styles of the quarter; shop signs are plain words. The museum in the tower is closed: its windows are glazed, as in reality.
// - Café tables, stalls, scooters and people on Camekan and the square are invented and kept off the course lines. Below the Kamondo stairs the lane is lowered
//   gently to the three bottom steps.
import type { Vec3 } from '../../core/types';

export type XZ = [x: number, z: number];
export const SIZE = 600, RES = 513, BASE = 40;
export const TOWER: XZ = [0, -140];
/** From places measured from the tower to places in the map. */
export const loc = (x: number, z: number): XZ => [x + TOWER[0], z + TOWER[1]];

// ───────── ground

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const table = (t: readonly XZ[], v: number): number => { let i = 0; while (i + 2 < t.length && v > t[i + 1]![0]) i++; const [a, p] = t[i]!, [b, q] = t[i + 1]!; return p + (q - p) * clamp((v - a) / (b - a)); };
/** Height over the distance south of the tower: once with the drop at the Kamondo stairs, once with the even slope beside it. */
const FALL: XZ[] = [[-160, 45], [-36, 35.6], [18, 34.6], [50, 31], [85, 26.2], [120, 21.6], [146, 17.9], [152, 17.6], [167, 10.6], [180, 10], [200, 4.4], [208, 2.4], [243, 1.9]];
const EVEN: XZ[] = [...FALL.slice(0, 6), [168, 10.6], ...FALL.slice(9)];
/** Bottom step of the stairs and the end of the upper landing, from the tower. */
export const STAIRS = { x: 14, top: 152.4, foot: 166.6, y0: 10.62, y1: 17.55, width: 9.2 } as const;
export const SHORE = 243, QUAY_Y = 1.9;
const deep = -7;
function base(x: number, zl: number): number {
  if (zl > SHORE - 0.8) return deep;
  const s = smooth(34, 14, Math.abs(x - STAIRS.x)), h = lerp(table(EVEN, zl), table(FALL, zl), s);
  return QUAY_Y + (h - QUAY_Y) * (1 - 0.3 * smooth(80, 280, Math.abs(x)));
}

// ───────── streets

export interface Street { id: string; half: number; pts: XZ[]; asphalt?: boolean; /** Sides without houses: -1 left, 1 right of the direction. */ bare?: number[] }
const L = (pts: XZ[]): XZ[] => pts.map(([x, z]) => loc(x, z));
export const STREETS: Street[] = [
  { id: 'camekan', half: 3.3, pts: L([[8, 14], [19, 27], [24, 42], [19, 62], [8, 84], [1, 108], [4, 130], [14, 147], [14, 170]]) },
  { id: 'hendek', half: 3.6, pts: L([[-8, 4], [-17, -10], [-28, -27], [-54, -59], [-91, -100], [-118, -132], [-140, -158]]) },
  { id: 'galipdede', half: 3.2, pts: L([[20, -158], [26, -128], [35, -100], [50, -68], [57, -46], [64, -9], [64, 20]]) },
  { id: 'sahkapisi', half: 3, pts: L([[-22, -34], [-6, -37], [12, -35], [32, -34], [57, -46]]) },
  { id: 'bankalar', half: 6, asphalt: true, pts: L([[-290, 58], [-186, 100], [-152, 122], [-94, 148], [-37, 166], [10, 173], [62, 170], [88, 176]]) },
  { id: 'yuksek', half: 3.8, pts: L([[64, 20], [62, 48], [63, 82], [63, 108], [69, 130], [78, 152], [88, 176], [98, 206]]) },
  { id: 'serdar', half: 3.1, pts: L([[50, -68], [80, -98], [105, -129], [126, -158]]) },
  { id: 'luleci', half: 3.4, pts: L([[64, 20], [98, 26], [121, 28], [150, 26], [185, 2], [235, -40], [290, -76]]) },
  { id: 'kucukhendek', half: 2.8, pts: L([[-22, -34], [-40, -66], [-60, -96], [-78, -122], [-91, -158]]) },
  { id: 'camii', half: 2.8, pts: L([[-54, -14], [-58, 14], [-48, 44], [-24, 66], [-2, 80], [8, 84]]) },
  { id: 'lalelicesme', half: 2.8, pts: L([[-28, -27], [-54, -14], [-81, 8], [-108, 14], [-138, -3]]) },
  { id: 'sairziya', half: 3.3, pts: L([[-91, -100], [-110, -62], [-138, -3], [-160, 40], [-186, 100]]) },
  { id: 'kartcinar', half: 2.8, pts: L([[4, 130], [-28, 128], [-76, 112], [-121, 96], [-152, 122]]) },
  { id: 'tatarbeyi', half: 2.8, pts: L([[98, 26], [102, -14], [116, -60], [138, -100], [160, -158]]) },
  { id: 'felek', half: 2.6, pts: L([[4, 130], [34, 128], [69, 130]]) },
  { id: 'kuledibi', half: 2.8, pts: L([[24, 42], [40, 46], [62, 48]]) },
  { id: 'billur', half: 3.4, pts: L([[14, 170], [6, 186], [-4, 207]]) },
  { id: 'persembe', half: 3, pts: L([[-94, 148], [-104, 176], [-112, 207]]) },
  { id: 'karakoy', half: 6.5, asphalt: true, bare: [1], pts: L([[-290, 200], [-150, 208], [0, 213], [98, 210], [180, 200], [290, 180]]) },
  { id: 'mumhane', half: 3, pts: L([[88, 176], [130, 150], [180, 128], [240, 118], [290, 116]]) },
  { id: 'kemeralti', half: 3.4, pts: L([[121, 28], [134, 70], [130, 110], [130, 150], [140, 204]]) },
];
/** The open square around the tower, from the tower. */
export const SQUARE: XZ[] = L([[-14, -30], [44, -30], [50, -22], [55, 8], [30, 15], [14, 20], [-6, 16], [-12, 2]]);
export const inside = (p: readonly XZ[], x: number, z: number): boolean => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i]!, [d, e] = p[j]!; if (b > z !== e > z && x < ((d - a) * (z - b)) / (e - b) + a) c = !c; } return c; };
const near = (x: number, z: number, a: XZ, b: XZ): { d: number; t: number } => { const ux = b[0] - a[0], uz = b[1] - a[1], t = clamp(((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz)); return { d: Math.hypot(x - a[0] - ux * t, z - a[1] - uz * t), t }; };
/** Every street as short pieces with the height of its middle line. */
interface Bit { a: XZ; b: XZ; ya: number; yb: number; half: number; street: Street }
const BITS: Bit[] = STREETS.flatMap((street) => street.pts.slice(1).flatMap((b, i) => {
  const a = street.pts[i]!, n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6)), at = (t: number): XZ => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  return Array.from({ length: n }, (_, k): Bit => { const p = at(k / n), q = at((k + 1) / n); return { a: p, b: q, ya: base(p[0], p[1] - TOWER[1]), yb: base(q[0], q[1] - TOWER[1]), half: street.half, street }; });
}));
/** Pieces within reach of every square of 16 m. */
const REACH = 9, TILE = 16, near16 = new Map<number, Bit[]>(), tile = (x: number, z: number): number => Math.floor(x / TILE) * 1000 + Math.floor(z / TILE);
for (const s of BITS) { const m = REACH + s.half; for (let i = Math.floor((Math.min(s.a[0], s.b[0]) - m) / TILE); i <= Math.floor((Math.max(s.a[0], s.b[0]) + m) / TILE); i++) for (let j = Math.floor((Math.min(s.a[1], s.b[1]) - m) / TILE); j <= Math.floor((Math.max(s.a[1], s.b[1]) + m) / TILE); j++) { const k = i * 1000 + j, l = near16.get(k); if (l) l.push(s); else near16.set(k, [s]); } }
/** Metres from the nearest edge of a street, negative on it, 1000 when there is none within nine metres. */
export function street(x: number, z: number): { d: number; y: number; bit: Bit | null } {
  let d = 1e3, y = 0, bit: Bit | null = null;
  for (const s of near16.get(tile(x, z)) ?? []) { const q = near(x, z, s.a, s.b), e = q.d - s.half; if (e < d) { d = e; y = lerp(s.ya, s.yb, q.t); bit = s; } }
  return { d, y, bit };
}
function shape(x: number, z: number): number {
  const zl = z - TOWER[1], h0 = base(x, zl); if (h0 === deep) return deep;
  const s = street(x, z), open = inside(SQUARE, x, z) ? 0 : 1; let h = lerp(s.y, h0, s.d > 6 ? 1 : lerp(1, smooth(0.2, 6, s.d), open));
  if (Math.abs(x - STAIRS.x) < STAIRS.width / 2 + 0.6 && zl > STAIRS.top - 0.4 && zl < STAIRS.foot + 0.4) h = Math.min(h, table(FALL, zl) - 1.3);
  // Room for the three steps below the stairs, eased into the lane over two metres on every side instead of cut, so that the paving does not tilt at the corners
  const cut = smooth(8.5, 5.6, Math.abs(x - STAIRS.x)) * smooth(STAIRS.foot - 1.2, STAIRS.foot - 0.2, zl) * smooth(STAIRS.foot + 7.5, STAIRS.foot + 5, zl);
  if (cut > 0) h = Math.min(h, lerp(h, 10.12, cut));
  return h;
}
let grid: Float32Array | undefined, shut: Uint8Array | undefined;
const CELL = SIZE / (RES - 1);
export function heights(): Float32Array {
  if (grid) return grid;
  const g = new Float32Array(RES * RES); for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) g[j * RES + i] = Math.round(shape(i * CELL - SIZE / 2, j * CELL - SIZE / 2) * 100) / 100;
  return (grid = g);
}
/** Where no house may stand: streets, the square, the tower and the stairs. */
function closed(x: number, z: number): boolean {
  if (!shut) { shut = new Uint8Array(601 * 601); for (let j = 0; j <= 600; j++) for (let i = 0; i <= 600; i++) { const px = i - 300, pz = j - 300; shut[j * 601 + i] = street(px, pz).d < -0.1 || inside(SQUARE, px, pz) || Math.hypot(px - TOWER[0], pz - TOWER[1]) < 13 || (Math.abs(px - STAIRS.x) < STAIRS.width / 2 && pz > loc(0, STAIRS.top - 3)[1] && pz < loc(0, 172)[1]) ? 1 : 0; } }
  return shut[Math.round(z + 300) * 601 + Math.round(x + 300)] === 1;
}
/** Height of the ground, the same as in the terrain. */
export function ground(x: number, z: number): number {
  const h = heights(), u = Math.min(RES - 1.001, Math.max(0, (x + SIZE / 2) / CELL)), v = Math.min(RES - 1.001, Math.max(0, (z + SIZE / 2) / CELL)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * RES + i;
  return (h[k]! * (1 - a) + h[k + 1]! * a) * (1 - b) + (h[k + RES]! * (1 - a) + h[k + RES + 1]! * a) * b;
}

// ───────── houses

export const seeded = (seed: number): (() => number) => { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** A plot: middle of the front, the direction the front looks (yaw in degrees), width and depth. */
export interface Lot { x: number; z: number; yaw: number; w: number; d: number; street: string; run: boolean; fixed?: string }
const RAD = Math.PI / 180;
const dirOf = (yaw: number): { f: XZ; r: XZ } => ({ f: [Math.sin(yaw * RAD), Math.cos(yaw * RAD)], r: [Math.cos(yaw * RAD), -Math.sin(yaw * RAD)] });
/** Point of a plot: u to the right of the front, v from the front to the back. */
export const onLot = (l: Lot, u: number, v: number): XZ => { const { f, r } = dirOf(l.yaw); return [l.x + r[0] * u - f[0] * v, l.z + r[1] * u - f[1] * v]; };
const corners = (l: Lot, m: number): XZ[] => [onLot(l, -l.w / 2 + m, m), onLot(l, l.w / 2 - m, m), onLot(l, l.w / 2 - m, l.d - m), onLot(l, -l.w / 2 + m, l.d - m)];
const apart = (A: XZ[], B: XZ[]): boolean => { for (const P of [A, B]) for (let i = 0; i < 4; i++) { const a = P[i]!, b = P[(i + 1) % 4]!, nx = b[1] - a[1], nz = a[0] - b[0], pa = A.map((p) => p[0] * nx + p[1] * nz), pb = B.map((p) => p[0] * nx + p[1] * nz); if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa)) return true; } return false; };

/** Terrace with the start, the little mosque, the two banks beside the stairs, the corner house at the gallery. */
export const START_LOT: Lot = { ...at(27, -59, 0), w: 15, d: 14, street: 'sahkapisi', run: false, fixed: 'start' };
function at(x: number, z: number, yaw: number): { x: number; z: number; yaw: number } { const p = loc(x, z); return { x: p[0], z: p[1], yaw }; }
export const MOSQUE: XZ = loc(-13, 47);
const FIXED: Lot[] = [
  START_LOT,
  { ...at(STAIRS.x - STAIRS.width / 2 - 8.6, 165.6, -7), w: 17, d: 14, street: 'bankalar', run: true, fixed: 'bank' }, { ...at(STAIRS.x + STAIRS.width / 2 + 8.6, 166, 2), w: 17, d: 14, street: 'bankalar', run: true, fixed: 'bank2' },
];
export function layout(): { lots: Lot[]; rows: Lot[] } {
  const lots: Lot[] = [...FIXED], r = seeded(1348);
  // Placed houses by squares of 40 m, longer than any of them
  const cells = new Map<number, XZ[][]>(), cell = (v: number): number => Math.floor(v / 40), add = (q: XZ[]): void => { const k = cell((q[0]![0] + q[2]![0]) / 2) * 1000 + cell((q[0]![1] + q[2]![1]) / 2), l = cells.get(k); if (l) l.push(q); else cells.set(k, [q]); };
  for (const l of FIXED) add(corners(l, 0.35));
  // The mosque with its yard keeps its place
  add([[MOSQUE[0] - 9, MOSQUE[1] - 10], [MOSQUE[0] + 9, MOSQUE[1] - 10], [MOSQUE[0] + 9, MOSQUE[1] + 9], [MOSQUE[0] - 9, MOSQUE[1] + 9]]);
  const free = (l: Lot, m = 0.35): boolean => {
    const mid = onLot(l, 0, l.d / 2); if (Math.abs(mid[0]) > 299 || mid[1] < -299 || mid[1] > 80 || closed(mid[0], mid[1])) return false;
    const c = corners(l, m), e = corners(l, 0);
    if (e.some(([x, z]) => Math.abs(x) > SIZE / 2 - 3 || z < -SIZE / 2 + 3 || z > loc(0, 206)[1])) return false;
    const nu = Math.ceil(l.w / 1.4), nv = Math.ceil(l.d / 1.8);
    for (let u = 0; u <= nu; u++) for (let v = 0; v <= nv; v++) { const p = onLot(l, (u / nu - 0.5) * (l.w - 0.9), 0.5 + (v / nv) * (l.d - 0.9)); if (closed(p[0], p[1])) return false; }
    const i = cell(mid[0]), j = cell(mid[1]); for (let p = i - 1; p <= i + 1; p++) for (let q = j - 1; q <= j + 1; q++) if (!(cells.get(p * 1000 + q) ?? []).every((o) => apart(o, c))) return false;
    return true;
  };
  const core = (l: Lot): boolean => Math.hypot(l.x, (l.z + 40) * 0.8) < 128;
  const walk = (s: Street, pts: XZ[], widths: number[], depths: number[], out: Lot[], want: (l: Lot) => boolean, half: number): void => {
    for (const side of [1, -1]) {
      if (s.bare?.includes(side)) continue;
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i]!, b = pts[i + 1]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, nx = -uz * side, nz = ux * side, yaw = Math.atan2(-nx, -nz) / RAD;
        for (let t = -3; t < len + 1;) {
          let hit: Lot | null = null; const first = Math.floor(r() * widths.length);
          for (let k = 0; k < widths.length && !hit; k++) for (const d of depths) {
            const w = widths[(first + k) % widths.length]!, m = t + w / 2, l: Lot = { x: a[0] + ux * m + nx * half, z: a[1] + uz * m + nz * half, yaw, w, d, street: s.id, run: s.id === 'camekan' || s.id === 'billur' };
            if (want(l) && free(l)) { hit = l; break; }
          }
          if (hit) { out.push(hit); add(corners(hit, 0.35)); t += hit.w; } else t += 1;
        }
      }
    }
  };
  for (const s of STREETS) walk(s, s.pts, [6, 7, 8, 9.5, 11], [13, 11, 9], lots, core, s.half);
  // Around the square the houses look at the tower
  walk({ id: 'square', half: 0, pts: [] }, L([[-13, 3], [-15, -31]]), [7, 8, 9.5], [11, 9], lots, core, 0.4);
  const rows: Lot[] = [];
  for (const s of STREETS) walk(s, s.pts, [34, 26, 18], [14, 11], rows, (l) => !core(l), s.half);
  // Lanes nobody named, so that the hill is closed when it is seen from above
  for (let z = -286; z < 60; z += 31) for (const sg of [-1, 1]) walk({ id: `lane${z}`, half: 2.4, pts: [] }, [[sg * 14, z + 6 * sg], [sg * 294, z - 14 * sg]], [34, 26, 18, 9.5], [13, 11, 9], rows, () => true, 2.4);
  return { lots, rows };
}

// ───────── light on the ground, water front and what lies across

export const BRIDGE = { from: loc(36, SHORE - 1), yaw: -28.6, length: 330, deck: 6.6, width: 42 } as const;
/** Direction of the bridge towards the old city. */
export const ALONG: XZ = [Math.sin(BRIDGE.yaw * RAD), Math.cos(BRIDGE.yaw * RAD)];
export const onBridge = (t: number, side = 0): XZ => [BRIDGE.from[0] + ALONG[0] * t + ALONG[1] * side, BRIDGE.from[1] + ALONG[1] * t - ALONG[0] * side];
/** Yaw of an object whose -Z has to look along a direction. */
export const facing = (dx: number, dz: number): number => Math.atan2(-dx, -dz) / RAD;
export const over = (p: XZ, up: number): Vec3 => [p[0], ground(...p) + up, p[1]];
