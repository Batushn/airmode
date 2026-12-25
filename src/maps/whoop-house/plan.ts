// Floor plan of the whoop house in metres. +x east, +z south to the garden, the ground floor is y = 0, the upper floor y = UP.
//
//   north   den    | hall with stairs   | workshop        kids  | gallery            | bathroom
//           -------+----arch-----+--door-+---door--       ------+--open--+---door----+---door--
//   south   living room (5.6 m high)    | kitchen         void                       | bedroom, balcony
export const WALL = 0.12, OUTER = 0.3;
export const X = { w: -6.5, den: -3, mid: 0, east: 2.8, e: 6.5 } as const;
export const Z = { n: -4.5, mid: -1, s: 4.5 } as const;
/** Upper floor, ceilings of both floors, lawn. */
export const UP = 3, LOW = 2.7, TOP = 5.6, LAWN = -0.16;
/** Stairwell and the flight in it: it climbs east from `foot`. */
export const WELL = { x0: -1.95, x1: 1.78, z1: -3.44 } as const;
export const STAIRS = { x: -1.9, z: -3.97, going: 0.23, w: 0.92 } as const;

export type Span = [number, number];
/** Openings between the rooms and to the garden: range along the wall, range of heights. The shell cuts them, the courses fly them. */
export const GAP = {
  arch: { a: [-2.4, -0.9], y: [0, 2.3] }, hatch: { a: [-5.95, -4.5], y: [1.02, 1.86] }, kidsWindow: { a: [-5.75, -4.15], y: [3.55, 4.85] }, gallery: { a: [-2.93, -0.07], y: [3, 5.35] },
  hallKitchen: { a: [1.05, 2.05], y: [0, 2.12] }, workshopKitchen: { a: [4.95, 5.9], y: [0, 2.12] }, bedroomDoor: { a: [1.0, 1.95], y: [3, 5.08] }, bathBedroom: { a: [4.1, 5.05], y: [3, 5.08] },
  denDoor: { a: [-2.65, -1.7], y: [0, 2.1] }, kidsDoor: { a: [-2.95, -2.0], y: [3, 5.08] }, workshopHall: { a: [-2.75, -1.8], y: [0, 2.1] }, bathDoor: { a: [-2.7, -1.75], y: [3, 5.08] },
  kitchen: { a: [0.15, 2.4], y: [0, 2.4] }, divider: { a: [2.62, 4.2], y: [0, 2.05] }, bedroomWindow: { a: [1.0, 3.0], y: [3.92, 5.2] },
  terrace: { a: [-5.9, -0.7], y: [0.02, 2.56] }, kitchenSlide: { a: [3.6, 6.0], y: [0.02, 2.3] }, balcony: { a: [1.3, 3.1], y: [3.02, 5.12] },
} as const satisfies Record<string, { a: readonly [number, number]; y: readonly [number, number] }>;
export const BALCONY = { x0: 0.5, x1: 6.3, z: 6.05 } as const;
export const DECK = { x0: -6.3, x1: 6.8, z: 8.2 } as const;
/** Paper lamps in the double height of the living room: [x, y of the centre, z, radius]. They are the landmark of the house. */
export const LAMPS: [number, number, number, number][] = [[-3.75, 3.7, 2.35, 0.52], [-2.35, 4.35, 1.15, 0.36], [-4.85, 4.5, 1.2, 0.29]];
