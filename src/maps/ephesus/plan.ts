// The ground and the plan of Ephesus. x runs along the harbour street away from the sea, z towards the Library, metres; the axes of the excavation grid are turned by
// 14.5 degrees against north, so that +x is about east (76 degrees) and the front of the Library looks along +x.
//
// Where the numbers come from:
// - Positions, outlines and directions of streets, Library, agora, gate, Temple of Hadrian, fountain, Terrace Houses, theatre, baths, harbour: OpenStreetMap (openstreetmap.org,
//   27.334..27.347 E, 37.936..37.944 N, buildings after the plans of ephesos.at), turned and shifted, distances kept 1:1.
// - Library of Celsus: facade 21 m long and over 16 m high, nine steps, vestibule 2.4 m deep, three pairs of columns around the doors (people.duke.edu/~wj25/uc_web_site/libraries/celsus.html);
//   21.05 x 17 m (structurae.net/en/structures/library-of-celsus); room 17 x 11 m, niches 2.55 x 1.1 x 0.58 m, statues Sophia, Episteme, Ennoia, Arete (en.wikipedia.org/wiki/Library_of_Celsus).
//   Doors, windows, aediculae measured from a frontal photograph.
// - Great Theatre: cavea 142 to 154 m wide, 66 rows in three tiers with walkways, orchestra 25.8 m wide, about 30 m high (ancienttheatrearchive.com/theatre/ephesus-modern-selcuk-turkey).
// - Harbour street: 530 m long, 11 m wide (turkisharchaeonews.net/object/arcadiane-harbour-street-ephesus). Curetes Street 210 m. Fountain of Trajan: basin 12 x 5.5 m, once 12 m high, half height today.
// - Gate of Mazaeus and Mithridates: central passage set back 1.5 m (turkisharchaeonews.net/node/983), 16 m width taken from the court it closes; heights from photographs.
// Simplified or moved: the harbour street ends after 270 m at a reed bed that lies 250 m closer than the real harbour. State Agora, Odeon, Temple of Domitian, the big baths in the north
// and the Church of Mary are left out or stand for themselves as a few vaults. Heights of the streets are rounded, hills are lower and closer. How far the
// upper tier of the theatre is worn down towards its ends, and which of its rows are left, is estimated from photographs.
// Invented: the broken outlines of the walls and which blocks fell from them, the patches of seats robbed for their stone, which paving slabs are lifted or sunk,
// where stains, dust and weeds lie, and the plan on the information board, which only shows the main places roughly.
import { deflateSync } from 'fflate';
import type { TerrainOp, Vec3 } from '../../core/types';

export type XZ = [x: number, z: number];
/** A point of a street: x, z, height of the paving. */
export type Bend = [x: number, z: number, y: number];
export const SIZE = 1000, N = 1025;
const DEG = Math.PI / 180;
/** Euler yaw that turns local -Z into the direction (dx, dz). */
export const facing = (dx: number, dz: number): number => Math.atan2(-dx, -dz) / DEG;

/** Floor of the court in front of the Library; its wall plane stands at LIB[0] and looks along +x. */
export const COURT = 8, LIB: XZ = [-17, 66.4], GATE: XZ = [-4.4, 51.4];
export const AGORA = { x0: -133, x1: 9, z0: -86, z1: 46, y: 6.4 } as const;
export const THEATRE: XZ = [57, -168], THEATRE_Y = 6;
export const CURETES: Bend[] = [[23, 84.5, 10.3], [32, 92.5, 10.8], [70, 118, 14.2], [98, 133.5, 16.9], [119, 145.5, 19], [150, 164, 22.2], [177, 180, 25.2], [218, 206, 30], [240, 236, 32.5], [250, 262, 33.4]];
export const MARBLE: Bend[] = [[23.5, 86, 10.3], [24, 40, 9.7], [24, -40, 8.3], [22.5, -130, 6.6], [21, -214, 5.3]];
export const HARBOUR: Bend[] = [[27, -208, 5.3], [-60, -209.5, 4.4], [-160, -211, 3.2], [-252, -213, 2.1]];
export const WIDTH = { curetes: 8.4, marble: 7, harbour: 11.4 } as const;
export const HADRIAN: XZ = [93.4, 120.6], FOUNTAIN: XZ = [151.5, 154], HERCULES: XZ = [211, 201.6], MEMMIUS: XZ = [246, 219];
/** Yaw of whatever stands north of Curetes Street and looks at it (local +Z towards the street). */
export const STREET_YAW = -30;
/** Protective roof over Terrace House 2: middle, turned like the insula. */
export const ROOF = { at: [44, 173] as XZ, yaw: 0, w: 54, d: 78 };
export const SPAWN: XZ = [57, 109.3];
export const RIDGE: XZ = [148, -196];

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const TABLE = (() => { const t = new Float32Array(65536); let s = 41; for (let i = 0; i < t.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; t[i] = (s >>> 8) / 8388608 - 1; } return t; })();
/** Value noise, -1..1. */
export function noise(x: number, z: number, seed: number): number {
  const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), r = (p: number, q: number): number => TABLE[(p * 73 + q * 9277 + seed * 4099) & 65535]!;
  return lerp(lerp(r(i, j), r(i + 1, j), u), lerp(r(i, j + 1), r(i + 1, j + 1), u), v);
}
/** Distance to a line, where along it (segment index plus fraction), and the side (+1 = right hand side of the direction). */
export function near(p: readonly (readonly number[])[], x: number, z: number): [d: number, at: number, side: number] {
  let best = 1e18, at = 0, side = 1;
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i]!, b = p[i + 1]!, ex = b[0]! - a[0]!, ez = b[1]! - a[1]!, t = clamp(((x - a[0]!) * ex + (z - a[1]!) * ez) / (ex * ex + ez * ez)), dx = x - a[0]! - ex * t, dz = z - a[1]! - ez * t, d = dx * dx + dz * dz;
    if (d < best) { best = d; at = i + t; side = ex * dz - ez * dx > 0 ? 1 : -1; }
  }
  return [Math.sqrt(best), at, side];
}
const heightAt = (r: Bend[], at: number): number => { const k = Math.min(r.length - 2, Math.floor(at)); return lerp(r[k]![2], r[k + 1]![2], at - k); };
/** Point `s` metres along a street, `off` metres to its right, with the height of the paving and the direction of travel. */
export function along(r: Bend[], s: number, off = 0): { x: number; z: number; y: number; dx: number; dz: number } {
  for (let i = 0; ; i++) {
    const a = r[i]!, b = r[i + 1]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= l || i + 2 >= r.length) { const t = s / l, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l; return { x: lerp(a[0], b[0], t) - dz * off, z: lerp(a[1], b[1], t) + dx * off, y: lerp(a[2], b[2], t), dx, dz }; }
    s -= l;
  }
}
export const length = (r: Bend[]): number => r.slice(1).reduce((n, b, i) => n + Math.hypot(b[0] - r[i]![0], b[1] - r[i]![1]), 0);

/** Foot of Mount Pion (Panayır Dağı) in the east and of Mount Koressos (Bülbül Dağı) in the south. The hill lies on the right hand side of the first, on the left of the second. */
const PION: XZ[] = [[30, -560], [34, -330], [40, -262], [33, -200], [44, -168], [34, -120], [40, -84], [72, -38], [112, 22], [128, 82], [142, 128], [176, 158], [226, 192], [300, 208], [420, 214], [620, 220]];
const KORESSOS: XZ[] = [[-620, 26], [-420, 60], [-300, 92], [-180, 112], [-70, 112], [-24, 101], [10, 103], [30, 112], [66, 128], [100, 145], [148, 173], [206, 212], [226, 246], [236, 300], [300, 420], [330, 620]];
/** What the level ground between them aims for. */
const LEVELS: [x: number, z: number, h: number][] = [[-400, -200, 0.5], [-420, 0, 1.4], [-255, -213, 1.4], [-190, -160, 2.6], [-190, -260, 2.6], [-60, -250, 4.2], [-60, -140, 5], [0, -330, 4.6], [-150, -380, 2.6], [20, -210, 5.2], [-133, -20, 5.6], [-60, -20, 6.4], [0, -60, 7.4], [10, 30, 8], [24, -40, 8.2], [-200, 40, 4.6], [-120, 90, 7.4], [-30, 78, 8.6], [24, 86, 10.3], [48, 60, 11.6], [90, 70, 14.5], [70, 118, 14.2], [119, 145, 19], [177, 180, 25.2], [218, 206, 30], [262, 260, 33.4], [360, 260, 35], [420, 330, 37], [270, 400, 38]];

/** Level ground: x0, z0, x1, z1, blend, height. */
const PADS: [number, number, number, number, number, number][] = [
  [-38, 50, 4.6, 80, 4, COURT - 0.12], [AGORA.x0, AGORA.z0, AGORA.x1, AGORA.z1, 7, AGORA.y], [9.4, 67, 22, 90, 5, 9.4],
  [96 - 9, 112, 101, 125, 5, 15.7], [58, 84, 70, 100, 6, 12.4], [92, 66, 122, 108, 6, 16.2], [38, 40, 62, 78, 7, 11], [222, 212, 262, 262, 9, 33.1], [-30, -205, 28, -150, 10, 5.1],
  [-262, -226, -246, -200, 8, 2], [-20, -330, 26, -226, 8, 4.9], [54.8, 105, 59.5, 111.5, 1.5, 13],
];

/** Theatre: radius of the seats, how far they reach around, height of the rim. */
export const CAVEA = { r0: 12.9, r1: 73, half: 107, top: 30 } as const;
/** Height of the seats above the orchestra at radius r: three tiers with a walkway above each. */
/** The upper tier is worn down towards both ends of the bowl: metres it lies lower at angle `ang` (degrees) and radius r. */
export const worn = (ang: number, r: number): number => 6 * smooth(CAVEA.half - 26, CAVEA.half, ang) * smooth(54, CAVEA.r1, r);
export const seats = (r: number): number => { const t = clamp((r - CAVEA.r0) / (CAVEA.r1 - CAVEA.r0)); return 1.6 + (CAVEA.top - 1.6) * (0.86 * t + 0.14 * t * t); };

function build(): Float32Array {
  const h = new Float32Array(N * N), roads = [{ r: CURETES, w: WIDTH.curetes }, { r: MARBLE, w: WIDTH.marble }, { r: HARBOUR, w: WIDTH.harbour }];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i / (N - 1) - 0.5) * SIZE, z = (j / (N - 1) - 0.5) * SIZE;
    if (x * x + z * z > 498 * 498) continue;
    let a = 0, b = 0;
    for (const [px, pz, y] of LEVELS) { const w = 1 / ((x - px) ** 2 + (z - pz) ** 2 + 260) ** 1.7; a += w * y; b += w; }
    let y = a / b, rough = 0;
    const [dp, , sp] = near(PION, x, z), [dk, , sk] = near(KORESSOS, x, z), wob = 10 * noise(x / 60, z / 60, 3) + 4 * noise(x / 22, z / 22, 4);
    if (sp < 0) { const d = Math.max(0, dp + wob * smooth(6, 40, dp)); y += 128 * (1 - Math.exp(-d / 262)) * smooth(0, 9, d); rough = smooth(20, 90, dp); }
    if (sk > 0) { const d = Math.max(0, dk + wob * smooth(6, 40, dk)); y += 250 * (1 - Math.exp(-d / 680)) * smooth(0, 9, d); rough = Math.max(rough, smooth(20, 90, dk)); }
    // Gullies and limestone ribs on the slopes, hummocks of rubble and old trenches on the plain
    const rib = 1 - Math.abs(noise(x / 46 + 9, z / 46, 5)) * 2;
    y += rough * (3 * rib + 5 * noise(x / 95, z / 95, 6) + 1.3 * noise(x / 17, z / 17, 7) + 0.5 * noise(x / 6, z / 6, 14) + 2.1 * smooth(0.3, 0.72, noise(x / 31, z / 24, 8) + 0.25 * noise(x / 7, z / 7, 15)));
    y += (1 - rough) * (0.75 * noise(x / 24, z / 24, 9) + 0.32 * noise(x / 8, z / 8, 10)) + 0.09 * noise(x / 2.6, z / 2.6, 11);
    // The silted harbour
    { const q = Math.hypot((x + 372) / 104, (z + 196) / 118) + 0.12 * noise(x / 30, z / 30, 12); if (q < 1.25) y = lerp(-0.7 + 0.55 * noise(x / 13, z / 13, 13), y, smooth(0.86, 1.25, q)); }
    // The bowl of the theatre is cut into the hill, the seats stand a metre above the ground
    { const dx = x - THEATRE[0], dz = z - THEATRE[1], r = Math.hypot(dx, dz), ang = Math.abs(Math.atan2(dz, dx)) / DEG;
      if (r < CAVEA.r1 + 26) {
        const s = THEATRE_Y + (r < CAVEA.r0 ? -0.35 : Math.max(-0.35, seats(Math.min(r, CAVEA.r1)) - 1.7 - 1.3 * smooth(60, 73, r) - worn(ang, r))), inside = smooth(CAVEA.half + 3, CAVEA.half - 3, ang);
        const rim = lerp(s, y, smooth(CAVEA.r1 + 2.5, CAVEA.r1 + 26, r));
        if (r < CAVEA.r1 + 2.5) y = lerp(y, s, inside); else y = lerp(y, rim, inside * 0.9);
        if (r < 16 || (dx < 0 && dx > -30 && Math.abs(dz) < 24)) y = Math.min(y, THEATRE_Y - 0.35);
      } }
    for (const [x0, z0, x1, z1, f, level] of PADS) { const q = Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, z0 - z, z - z1)); if (q < f) y = lerp(level, y, smooth(0, f, q)); }
    // Beds of the streets a hand below the paving
    for (const { r, w } of roads) { const [d, at] = near(r, x, z); if (d < w / 2 + 9) y = lerp(heightAt(r, at) - 0.13, y, smooth(w / 2 + 0.9, w / 2 + 9, d)); }
    // Three pavings meet above the Library: the beds of the streets would come up through the level one between them
    { const q = Math.hypot(Math.max(0, 9.2 - x, x - 25.6), Math.max(0, 68.3 - z, z - 87.7)); if (q < 1.2) y = Math.min(y, lerp(9.8, y, smooth(0, 1.2, q))); }
    h[j * N + i] = y;
  }
  return h;
}
const heights = build();
/** The ground within 400 m of the origin, as the simulator has it. */
export function ground(x: number, z: number): number {
  const u = Math.min(N - 1.001, Math.max(0, (x / SIZE + 0.5) * (N - 1))), v = Math.min(N - 1.001, Math.max(0, (z / SIZE + 0.5) * (N - 1))), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * N + i;
  return lerp(lerp(heights[k]!, heights[k + 1]!, a), lerp(heights[k + N]!, heights[k + N + 1]!, a), b);
}
export const over = (x: number, z: number, y: number): Vec3 => [x, ground(x, z) + y, z];

const INNER = 400, OUTER = 490, flat = (r: Bend[]): XZ[] => r.map(([x, z]): XZ => [x, z]);
/** Outside the ring the hills of the generator go on, inside it is flattened to 0 and the plan above is added. */
export const OPS: TerrainOp[] = [
  { op: 'flat', height: 6 }, { op: 'fbm', amp: 16, freq: 0.004, octaves: 5, seed: 12, warp: 0.3, gain: 0.45 }, { op: 'mask_radial', x: 0, z: 0, inner: INNER, outer: OUTER, target: 0 },
  ...[CURETES, MARBLE, HARBOUR].map((r): TerrainOp => ({ op: 'path', points: flat(r), width: 11, falloff: 4, smooth: 60 })),
  // Trodden ways: around the agora, up to the rim of the theatre and on to the ridge, along the foot of the southern hill
  { op: 'path', points: [[-4.6, 48], [-6, 20], [-6, -78], [-22, -88], [-4, -170], [0, -205]], width: 3, falloff: 2.5, smooth: 20 }, { op: 'path', points: [[-124, 40], [-126, -76], [-22, -80]], width: 2.4, falloff: 2, smooth: 20 },
  { op: 'path', points: [[34, -100], [60, -86], [96, -90], [126, -112], [140, -150], RIDGE, [190, -230], [240, -240]], width: 2, falloff: 2, smooth: 20 }, { op: 'path', points: [[-219, 83], [-172, 99], [-110, 104], [-60, 100]], width: 2.6, falloff: 2, smooth: 20 },
  { op: 'path', points: [[-78, -209], [-79, -280], [-84, -360]], width: 5, falloff: 2.5, smooth: 20 },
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
