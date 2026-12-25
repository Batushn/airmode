// Survey of factory no. 9: one table that the building prefab draws, and that courses and spots aim at.
// Local frame: x along the building (-36 west .. 36 east), z across it (-12 north .. 12 south), y up from the yard.
import type { GateDef, Vec3 } from '../../core/types';

export const BAY = 6, NX = 12, NZ = 4;
export const HX = (NX * BAY) / 2, HZ = (NZ * BAY) / 2;
/** Walking level of ground floor, first floor, second floor and roof. */
export const Y = [0.15, 4.65, 8.85, 13.05] as const;
export const SLAB = 0.24, SILL = 0.9, BEAM = 0.32, COL = 0.5;
export const X = (i: number): number => -HX + i * BAY;
export const Z = (j: number): number => -HZ + j * BAY;
/** Where the building stands on the map. */
export const AT: Vec3 = [4, 0, -26];

/**
 * Facades, one letter per bay. South and north from west to east, gables from north to south.
 *   O window without glass and frame, S steel sash with the middle gone, G glazed, B boarded up, W bricked up,
 *   L broken parapet and nothing above, D open down to the floor, X torn away by the collapse, T door to the lift tower
 */
export type Bay = 'O' | 'S' | 'G' | 'B' | 'W' | 'L' | 'D' | 'X' | 'T';
export const FACADE: Record<'S' | 'N' | 'W' | 'E', readonly [string, string, string]> = {
  S: ['LXXDSLDOGDTO', 'OXXSOGWOOSTG', 'GXXOSOOBSGTO'],
  N: ['GDOSLDGSDGLD', 'GSOGOOBGSGOS', 'OGSOWGOSGGOG'],
  W: ['GDSL', 'SGOO', 'GDGO'],
  E: ['LDWG', 'GOOS', 'OSOB'],
};
export type Side = keyof typeof FACADE;

/** Bays of the light well and of the collapse: no slab on any level above the ground. */
const inWell = (i: number, j: number): boolean => (i === 5 || i === 6) && (j === 1 || j === 2);
const inCollapse = (i: number, j: number): boolean => (i === 1 || i === 2) && j >= 2;
export const STAIR = { i: 9, j: 0 };
/** Is there a floor above bay (i, j)? Level 1 and 2 are floors, 3 is the roof. */
export const hasSlab = (i: number, j: number): boolean => i >= 0 && i < NX && j >= 0 && j < NZ && !inWell(i, j) && !inCollapse(i, j);
export const WELL = { x0: -6, x1: 6, z0: -6, z1: 6 };
export const COLLAPSE = { x0: -30, x1: -18, z0: 0, z1: 12 };
/** Holes knocked through single slabs: level, centre, radius. */
export const PUNCHED: { f: 1 | 2 | 3; x: number; z: number; r: number }[] = [
  { f: 1, x: 15.2, z: 3.2, r: 2.05 }, { f: 2, x: -13, z: -3, r: 1.9 }, { f: 3, x: 13.4, z: 3, r: 2.2 },
];

/** Lift tower in front of bay 10. The shaft is open at the top, at every floor and at the foot. */
export const TOWER = { x: 27, z0: 12.35, z1: 17.35, half: 2.35, wall: 0.3, top: 19.6, door: [3.2, 3.3] as [number, number] };
/** Letters on the roof edge; the R lies in the yard and leaves a hole. */
export const SIGN = { x: -2.6, z: 10.6, y: Y[3] + 1.35, w: 2.5, h: 3.1, step: 3.05, word: 'FAB_İKA' };

export const CHIMNEY = { at: [-58, 0, 0] as Vec3, H: 48, r0: 4.5, r1: 3.05, wall: 0.5, /** Heading of the hole, degrees around y from +z */ yaw: 78, gapH: 7.4, gapW: 5 };
export const chimneyRadius = (y: number): number => CHIMNEY.r0 + (CHIMNEY.r1 - CHIMNEY.r0) * Math.min(1, Math.max(0, y / CHIMNEY.H));

export const BASIN = { x: -25, z: 10.5, hx: 13, hz: 5.6, water: -0.42, floor: -2.1 };

const add = (p: Vec3): Vec3 => [p[0] + AT[0], p[1] + AT[1], p[2] + AT[2]];
/** Local point of the building on the map. */
export const at = (x: number, y: number, z: number): Vec3 => add([x, y, z]);
/** Clear height of a window or a door that reaches up to the edge beam. */
const top = (f: number): number => Y[f + 1] - SLAB - BEAM;

/** Gate in a facade bay. `out` flies from the inside to the outside. Only for letters that leave a way through. */
export function bayGate(side: Side, i: number, f: 0 | 1 | 2, out: boolean, more: Partial<GateDef> = {}): GateDef {
  const kind = FACADE[side][f][i] as Bay;
  if (!'OSLDXT'.includes(kind)) throw new Error(`bay ${side}${i} on floor ${f} is ${kind}, nothing flies through that`);
  const y0 = kind === 'O' || kind === 'S' || kind === 'L' ? Y[f] + SILL + (kind === 'L' ? 0.3 : 0) : Y[f], y1 = kind === 'T' ? Y[f] + TOWER.door[1] : top(f);
  const c = side === 'S' || side === 'N' ? X(i) + BAY / 2 : Z(i) + BAY / 2;
  const w = kind === 'S' ? 2.4 : kind === 'T' ? TOWER.door[0] : BAY - COL - 0.1;
  const p: Vec3 = side === 'S' ? [c, 0, HZ] : side === 'N' ? [c, 0, -HZ] : side === 'W' ? [-HX, 0, c] : [HX, 0, c];
  p[1] = (y0 + y1) / 2;
  // Flight goes along -Z of the gate: yaw 180 = towards +Z
  const outwards = { S: 180, N: 0, W: 90, E: -90 }[side];
  return { pos: add(p), rot: [0, out ? outwards : outwards + 180, 0], size: [w, y1 - y0], ...more };
}
