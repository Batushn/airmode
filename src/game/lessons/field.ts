// Survey of the proving ground: one set of coordinates for the map (what is built) and for the lessons (what is checked).
// Metres, +X east, +Z south, flat ground at y = 0. The runway runs north-south through the middle, the pilots stand at the south end.
import type { Vec3 } from '../../core/types';
import type { GateSpec } from './types';

/** Main launch pad in front of the pits, nose to the north. */
export const LAUNCH: Vec3 = [0, 0, 92];
/** Painted hover box and the four pads around it. */
export const HOVER: Vec3 = [0, 0, 66];
export const PADS: Record<'west' | 'east' | 'north' | 'south', Vec3> = { west: [-14, 0, 66], east: [14, 0, 66], north: [0, 0, 52], south: [0, 0, 80] };
/** Where the pilot stands in the line-of-sight lessons. */
export const PILOT: Vec3 = [0, 1.75, 98];

/** Asphalt strip with a measured 100 m from the start line to the finish line. */
export const RUNWAY = { x: 0, width: 8, south: 40, north: -92, start: 30, finish: -70 };
/** Open air above the runway for flips and rolls. */
export const ACRO_BOX: Vec3 = [0, 20, -20];

/** Cone circle around a pole. */
export const CIRCLE = { at: [-56, 0, 62] as Vec3, r: 12, cones: 12 };
/** Slalom poles, flown from south to north. */
export const SLALOM = { x: -28, from: 30, gap: 15, count: 6 };
export const slalomPoles = (y: number): Vec3[] => Array.from({ length: SLALOM.count }, (_, i) => [SLALOM.x, y, SLALOM.from - i * SLALOM.gap]);
/** Two pylons for the figure eight. */
export const EIGHT = { a: [-92, 0, 8] as Vec3, b: [-56, 0, 8] as Vec3, r: 9 };
/** Row of mounds along the west edge for terrain following, south to north. */
export const MOUNDS: { x: number; z: number; h: number; r: number }[] = [
  { x: -124, z: 62, h: 3.2, r: 13 }, { x: -120, z: 34, h: 4.6, r: 14 }, { x: -126, z: 4, h: 3.6, r: 13 }, { x: -121, z: -26, h: 5.4, r: 15 }, { x: -125, z: -56, h: 4, r: 13 },
];
/** Dive tower: the old water tower of the airfield, visible from everywhere. `half` is the reach of its legs at the ground. */
export const TOWER = { at: [-62, 0, -104] as Vec3, h: 36, half: 5.2 };

/** Gate lane: five gates one behind the other, every one a little smaller. */
export const LANE: { x: number; z: number; size: number }[] = [
  { x: 32, z: 38, size: 3 }, { x: 32, z: 18, size: 2.6 }, { x: 34, z: -2, size: 2.4 }, { x: 31, z: -22, size: 2.1 }, { x: 33, z: -42, size: 2.1 },
];
/** Height of the lower edge of the opening above the ground. */
export const GATE_SILL = 0.35;
export const laneGates = (): GateSpec[] => LANE.map((g) => ({ at: [g.x, GATE_SILL + g.size / 2, g.z], heading: 0, size: [g.size, g.size] }));

/** Ring garden: hoops on poles at different heights, flown clockwise. Headings follow the circle. */
export const RINGS: { at: Vec3; heading: number; d: number }[] = Array.from({ length: 6 }, (_, i) => {
  const a = (i * 60 * Math.PI) / 180, r = 17;
  return { at: [84 + Math.sin(a) * r, [2.2, 3.6, 5, 3.2, 4.4, 2.6][i], 46 - Math.cos(a) * r] as Vec3, heading: (i * 60 + 90) % 360, d: 2.4 };
});
export const ringGates = (): GateSpec[] => RINGS.map((r) => ({ at: r.at, heading: r.heading, size: [r.d, r.d], shape: 'round' }));

/** Slot between two containers, flown north. */
export const SLOT = { at: [64, 0, 0] as Vec3, width: 1.6, height: 2.6, depth: 2.44 };
/** Ladder: three openings above each other, flown north then south. A race ladder of 5 ft openings, enlarged for training. */
export const LADDER = { at: [66, 0, -30] as Vec3, size: 2.1, pitch: 2.407, scale: 1.38, levels: 3 };
export const ladderGate = (level: number, heading: number): GateSpec => ({ at: [LADDER.at[0], LADDER.size / 2 + level * LADDER.pitch, LADDER.at[2]], heading, size: [LADDER.size, LADDER.size] });
/** Horizontal opening on legs, flown from above. */
export const DIVE = { at: [92, 6, -8] as Vec3, size: 2.6 };
/** Platforms to land on: centre of the top face and side length. A concrete block and the roof of a container. */
export const BOXES: { at: Vec3; side: number }[] = [{ at: [108, 1.2, 12], side: 2.4 }, { at: [112, 2.6, 1], side: 2.2 }];

/** Bar for power loops at the end of the runway: 10 m wide, flown under to the north. */
export const BAR = { at: [0, 5, -106] as Vec3, width: 10 };
/** Long wall for wall rides, runs north-south, ridden on its west face. */
export const WALL = { x: 98, from: -43, to: -93, h: 7.77, thick: 2.44 };

/** Club circuit, counter clockwise: north through the lane, around the back and home between the runway and the slalom. */
export const CIRCUIT: GateSpec[] = [
  { at: [32, GATE_SILL + 1.5, 38], heading: 0, size: [3, 3] },
  { at: [32, GATE_SILL + 1.3, 18], heading: 0, size: [2.6, 2.6] },
  { at: [34, GATE_SILL + 1.2, -2], heading: 0, size: [2.4, 2.4] },
  { at: [31, GATE_SILL + 1.05, -22], heading: 0, size: [2.1, 2.1] },
  { at: [33, GATE_SILL + 1.05, -42], heading: 0, size: [2.1, 2.1] },
  { at: [35, GATE_SILL + 1.05, -88], heading: 340, size: [2.1, 2.1] },
  { at: [6, GATE_SILL + 1.05, -126], heading: 262, size: [2.1, 2.1] },
  { at: [-22, GATE_SILL + 1.05, -92], heading: 180, size: [2.1, 2.1] },
  { at: [-15, GATE_SILL + 1.05, -52], heading: 174, size: [2.1, 2.1] },
  { at: [-15, GATE_SILL + 1.05, -4], heading: 180, size: [2.1, 2.1] },
  { at: [-8, GATE_SILL + 1.05, 40], heading: 150, size: [2.1, 2.1] },
];
/** Start block of the circuit. */
export const GRID: Vec3 = [32, 0, 58];
/** Flag on the inside of the hairpin at the north end of the circuit. */
export const HAIRPIN = { flag: [17, 0, -107] as Vec3 };
export const FIELD_RADIUS = 175;
/** Height of the ground as the terrain generator builds it: flat, with the row of mounds. */
export function fieldHeight(x: number, z: number): number {
  let h = 0;
  for (const m of MOUNDS) { const q = 1 - ((x - m.x) ** 2 + (z - m.z) ** 2) / (m.r * m.r); if (q > 0) h += m.h * q * q; }
  return h;
}
