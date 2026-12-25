// Floor plan of the office in metres. +x east, +z south to the terrace, the carpet is y = 0. The suspended ceiling covers everything but the lounge;
// above it lies a void that drones can use.
//
//   north   lift lobby | print room | corridor ------------ | server room |
//           -- lounge --------------+   [ glass box ]       +-------------+
//           (bare ceiling)          |  main aisle                         |
//                                   |  desks     desks     desks  | hot desks
//                                   |  desks     workshop  desks  |
//   south   glass front ============================================== terrace
export const X = { w: -15, print: -9, open: -4, server: 6.2, e: 15 } as const;
export const Z = { n: -9, rooms: -5.6, server: -3.9, s: 9, rail: 12.2 } as const;
/** Suspended ceiling, slab above it, lower edge of the beams, street level. */
export const CEIL = 2.8, SLAB = 3.95, BEAM = 3.6, STREET = -24;
export const BEAMS = [-9.5, -4, 1.5, 7, 12.5] as const;
export const BOX = { x0: -3, x1: 3.4, z0: -7.2, z1: -2.4, door: 1.04 } as const;
export const BOX_MID = { x: 0.2, z: -4.8 } as const;
/** Racks of the server room: x of both rows, first and last z, middle of the cold aisle. */
export const RACKS = { west: 8.55, east: 11.95, z0: -7.4, n: 5, aisle: 10.25 } as const;
/** Openings: range along the wall and range of heights. */
export const GAP = {
  lobby: { a: [-13, -11], y: [0, 2.45] }, lift: { a: [-11.75, -10.65], y: [0, 2.12] }, hatch: { a: [-7.9, -6.4], y: [1.02, 2.0] }, print: { a: [-8.74, -7.66], y: [0, 2.12] }, serverWest: { a: [-8.74, -7.66], y: [0, 2.12] },
  serverSouth: { a: [13.14, 14.22], y: [0, 2.12] }, serverWindow: { a: [8.9, 11.6], y: [0.5, 2.35] }, transit: { a: [9.65, 10.85], y: [2.86, 3.58] }, terraceWest: { a: [-8.6, -5.8], y: [0, 2.6] }, terraceEast: { a: [12.15, 14.35], y: [0, 2.6] },
} as const satisfies Record<string, { a: readonly [number, number]; y: readonly [number, number] }>;
export const CLUSTERS: [x: number, z: number, seed: number][] = [[0, 0.9, 1], [4.7, 0.9, 2], [9.4, 0.9, 3], [0, 5.7, 4], [9.4, 5.7, 5]];
export const BENCH = { x: 13.25, z0: 2.4, z1: 6.8, w: 1.3 } as const;

/** Ceiling tiles east of the lounge: 32 x 30, over the print room 8 x 6. Holes are ranges of tiles. */
export interface TileField { x0: number; z0: number; w: number; d: number; nx: number; nz: number; holes: [i0: number, i1: number, j0: number, j1: number][]; lamps: [i: number, j: number, k: number][] }
export const OPEN_TILES: TileField = {
  x0: X.open, z0: Z.n, w: X.e - X.open, d: Z.s - Z.n, nx: 32, nz: 30,
  holes: [[23, 25, 4, 6], [10, 12, 19, 21], [28, 30, 20, 22], [19, 20, 11, 12], [2, 3, 25, 26]],
  lamps: [[5, 1, 0.75], [14, 1, 0.75], [4, 11, 0.55], [14, 11, 1], [24, 11, 0.55], [18, 20, 0.7], [5, 20, 0], [24, 20, 0.35], [8, 27, 0], [18, 27, 0.4], [27, 13, 0.4]],
};
export const PRINT_TILES: TileField = { x0: X.print, z0: Z.n, w: X.open - X.print, d: Z.rooms - Z.n, nx: 8, nz: 6, holes: [[2, 4, 3, 5]], lamps: [[5, 2, 1]] };
/** Middle of a hole in world coordinates. */
export function holeAt(f: TileField, k: number): [x: number, z: number] { const [i0, i1, j0, j1] = f.holes[k]!; return [f.x0 + ((i0 + i1) / 2) * (f.w / f.nx), f.z0 + ((j0 + j1) / 2) * (f.d / f.nz)]; }
