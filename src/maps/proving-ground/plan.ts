// Ground plan around the lessons: what is mown, where the old concrete lies and where people have worn a track. The survey of the lessons themselves is game/lessons/field.ts.
import { deflateSync } from 'fflate';
import { BAR, BOXES, CIRCLE, CIRCUIT, EIGHT, GRID, HOVER, LADDER, LAUNCH, PADS, RINGS, RUNWAY, SLALOM, SLOT, TOWER, WALL } from '../../game/lessons/field';

export type XZ = readonly [x: number, z: number];
export const SIZE = 420;

export const CONTROL: XZ = [-87, 42];
export const CLUB = { at: [-98, 88] as XZ, length: 18 };
export const HANGAR: XZ = [-52, 128];
export const OLD_HANGAR = { at: [-122, -112] as XZ, heading: 122 };
export const PLANE = { at: [-40.5, 107.5] as XZ, heading: 108 };
export const FUEL: XZ = [-27.5, 121];
/** The road from the village passes behind the pits and leaves towards the hills. */
export const ROAD: XZ[] = [[-210, 160], [-120, 140], [-34, 137.5], [2, 134], [24, 129], [58, 130], [84, 150], [96, 210]];
export const DRIVE: XZ[] = [[-116, 139.5], [-113, 122], [-112, 108], [-113, 84], [-110, 62], [-98, 46]];
export const POWER: XZ[] = Array.from({ length: 9 }, (_, i): XZ => [-160 + i * 42, -152 - 20 * Math.sin((i / 8) * Math.PI)]);

type Box = readonly [x: number, z: number, hx: number, hz: number, heading?: number];
/** Distance to the inside of a turned rectangle, positive inside. */
function within([bx, bz, hx, hz, h = 0]: Box, x: number, z: number): number {
  const a = (h * Math.PI) / 180, dx = x - bx, dz = z - bz;
  return Math.min(hx - Math.abs(dx * Math.cos(a) + dz * Math.sin(a)), hz - Math.abs(dz * Math.cos(a) - dx * Math.sin(a)));
}
function along(pts: readonly XZ[], x: number, z: number): number {
  let m = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i]!, [bx, bz] = pts[i + 1]!, ux = bx - ax, uz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz)));
    m = Math.min(m, Math.hypot(ax + ux * t - x, az + uz * t - z));
  }
  return m;
}

const MOWN: Box[] = [[0, -8, 45, 124], [EIGHT.a[0] / 2 + EIGHT.b[0] / 2, EIGHT.a[2], 34, 15], [CIRCLE.at[0], CIRCLE.at[2], 19, 19], [84, 46, 25, 25], [82, -10, 34, 36], [WALL.x - 5, -68, 9, 34], [-90, 72, 22, 42], [-40, 108, 40, 14], [40, 104, 34, 14]];
/** Strips the mower leaves standing: they frame the pads and the runway with high grass and flowers. */
const LONG: Box[] = [[25.5, 68, 4, 13], [-29, 74, 4, 11], [21, -26, 5, 56], [-37, -14, 3.2, 52], [52, 30, 6, 13], [56, -74, 12, 26]];
/** Slabs of old concrete: under the pads, in front of the hangars, around the tower. */
const SLABS: Box[] = [
  [LAUNCH[0], LAUNCH[2], 2.5, 2.5], ...Object.values(PADS).map((p): Box => [p[0], p[2], 2.4, 2.4]), [HOVER[0], HOVER[2], 3.8, 3.8],
  [RUNWAY.x, (RUNWAY.south + RUNWAY.north) / 2, 5.3, 67.4], [HANGAR[0], 107.5, 19, 7.5], [FUEL[0], 117, 6, 4], [CONTROL[0], CONTROL[1], 6.4, 6.4], [OLD_HANGAR.at[0] + 17, OLD_HANGAR.at[1] + 11, 15, 13, OLD_HANGAR.heading],
  [GRID[0], GRID[2] + 2.4, 4.6, 2.8], [-11, 111, 8, 2.6], [9.4, 111, 5.6, 2.6],
];
const WORN: readonly (readonly [x: number, z: number, r: number])[] = [
  [SLOT.at[0], SLOT.at[2] + 3, 2.4], [LADDER.at[0], LADDER.at[2], 2.6], [BAR.at[0], BAR.at[2], 3], [WALL.x - 3, -68, 3], [CIRCLE.at[0], CIRCLE.at[2], 2.2], [TOWER.at[0], TOWER.at[2], 5], [BOXES[0]!.at[0], BOXES[0]!.at[2], 2.6], [47, 60, 4], [50, 99, 3],
  ...CIRCUIT.map((g): [number, number, number] => [g.at[0], g.at[2], 2.6]), ...RINGS.map((r): [number, number, number] => [r.at[0], r.at[2], 1.5]),
];
/** Foot and wheel tracks: points, half width, strength. */
const TRACKS: readonly (readonly [XZ[], number, number])[] = [
  [[[-88, 96], [-72, 100], [-46, 100], [-20, 98.6], [0, 98.4], [20, 98.8], [44, 98]], 1.1, 0.8], [[[-87, 48], [-86, 70], [-88, 80]], 0.8, 0.7], [[[0, 88], [0, 71]], 0.55, 0.5], [[[14, 97], [30, 80], [32, 63]], 0.6, 0.5],
  [[[-34, 116], [-36, 137]], 1.4, 0.8], [[[2, 116], [3, 134]], 1.6, 0.8], [[[-104, -101], [-60, -92], [-6, -90]], 1.3, 0.45], [[[SLALOM.x - 5, 92], [-52, 77]], 0.5, 0.4],
];

const sat = (v: number): number => Math.min(1, Math.max(0, v));
/** Four masks for the terrain layers: mown grass, worn earth, the darker lanes of the mower, concrete. */
export function groundPaint(): string {
  const N = 512, d = new Uint8Array(N * N * 4), at = (i: number): number => (i / (N - 1) - 0.5) * SIZE;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = at(i), z = at(j), q = (j * N + i) * 4;
    let mown = -Infinity, slab = -Infinity, worn = 0;
    for (const b of MOWN) mown = Math.max(mown, within(b, x, z));
    mown = Math.max(mown, 15 - Math.hypot(x - TOWER.at[0], z - TOWER.at[2]), 3.2 - along(ROAD, x, z) - 0.5, 4 - along(DRIVE, x, z));
    for (const b of LONG) mown = Math.min(mown, -within(b, x, z));
    for (const b of SLABS) slab = Math.max(slab, within(b, x, z));
    for (const [cx, cz, r] of WORN) worn = Math.max(worn, (1 - Math.hypot(x - cx, z - cz) / r) * 1.5);
    for (const [pts, w, s] of TRACKS) worn = Math.max(worn, s * sat(1.4 * (w + 0.5 - along(pts, x, z))));
    // The mower goes up and down the runway, on the west side across it
    const lane = x < -46 ? z : x + 3, stripe = sat((Math.abs((((lane / 12) % 1) + 1) % 1 - 0.5) * 2 - 0.5) * 7 + 0.5);
    d[q] = 255 * sat(mown / 1.4); d[q + 1] = 255 * sat(worn); d[q + 2] = 255 * sat(mown / 1.4) * stripe; d[q + 3] = 255 * sat(slab / 0.85 + 0.5);
  }
  const z = deflateSync(d, { level: 6 });
  let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
}
