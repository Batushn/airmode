// Where things stand on Alpine Dive. x east, z south, metres; heights are absolute because the valley floor lies at 200.
import type { Vec3 } from '../../core/types';

export type XZ = [number, number];
const DEG = Math.PI / 180;
/** Euler yaw that turns local -Z into the direction (dx, dz). */
export const facing = (dx: number, dz: number): number => Math.atan2(-dx, -dz) / DEG;

export const TOP: XZ = [397, -194];
export const VALLEY: XZ = [-150, 565];
/** Ground floor of the two stations. The dock is 4 m higher, the ropes 5.75 m above it. */
export const TOP_Y = 596, VALLEY_Y = 187, DOCK = 4, ROPE = DOCK + 5.75;

const run: XZ = [VALLEY[0] - TOP[0], VALLEY[1] - TOP[1]];
export const LINE = Math.hypot(...run);
const dir: XZ = [run[0] / LINE, run[1] / LINE];
/** Yaw of everything that looks down the cable car line. */
export const LINE_YAW = facing(...dir);
/** Place on the line, `d` metres from the mountain station. */
export const onLine = (d: number, side = 0): XZ => [TOP[0] + dir[0] * d - dir[1] * side, TOP[1] + dir[1] * d + dir[0] * side];

/** Local frame of the mountain station: x to the sun deck, -z down the valley. */
export function atTop(x: number, y: number, z: number): Vec3 {
  const c = Math.cos(LINE_YAW * DEG), s = Math.sin(LINE_YAW * DEG);
  return [TOP[0] + x * c + z * s, TOP_Y + y, TOP[1] - x * s + z * c];
}

/** Supports: distance along the line, ground there and height of the saddle above it. */
export const SUPPORTS = [{ d: 100, ground: 558, height: 38 }, { d: 325, ground: 432, height: 52 }, { d: 800, ground: 202.5, height: 34 }] as const;

export const SUMMIT: XZ = [-213, -473];
export const HUT: XZ = [140, -20];
/** Footbridge over the hut couloir: west end, east end. */
export const BRIDGE: [XZ, XZ] = [[50.5, 21], [122.5, 12]];
export const BRIDGE_Y = [427, 422.5] as const;
