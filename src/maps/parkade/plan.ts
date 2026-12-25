// Drawing of the parkade: the building, its spiral ramp, the streets around it and the neon signs. The prefabs, the courses and the reflections on the
// wet ground all read their numbers here.
import type { Vec3 } from '../../core/types';

/** Deck of the building, x runs along the street. Seven bays of 8 m, open strip with two light wells in the middle. */
export const X0 = -32, X1 = 24, Z0 = -17, Z1 = 17, BAY = 8, SPINE = 4.9;
/** Storey height, slab thickness and top of the ground slab. Storey 5 is the roof. */
export const FH = 4, T = 0.26, BASE = 0.15, ROOF = 5;
export const Y = (f: number): number => BASE + f * FH;
export const CX = (i: number): number => X0 + i * BAY;
/** Middle of the driving aisles. */
export const AISLE = 8.4;

export interface Well { x0: number; x1: number; z0: number; z1: number }
export const ATRIUM: Well = { x0: -23.6, x1: -8.4, z0: -4.45, z1: 4.45 };
export const SHAFT: Well = { x0: 8.4, x1: 15.6, z0: -4.45, z1: 4.45 };
export const WELLS = [ATRIUM, SHAFT];
export const inWell = (x: number, z: number, m = 0): boolean => WELLS.some((w) => x > w.x0 - m && x < w.x1 + m && z > w.z0 - m && z < w.z1 + m);

/** Spiral ramp: one turn per storey, clockwise from above, angles in degrees from the west where it meets the decks. */
export const HX = 34.5, HZ = 0, RI = 4.5, RO = 10, FLAT = 32, MOUTH = 33;
export const rampY = (deg: number): number => FH * Math.min(1, Math.max(0, (deg - FLAT) / (360 - 2 * FLAT)));
export const ring = (deg: number, r: number, y: number): Vec3 => { const a = (deg * Math.PI) / 180; return [HX - r * Math.cos(a), y, HZ - r * Math.sin(a)]; };
/** Point `h` metres above the lane of the ramp that starts on storey f. */
export const lane = (f: number, deg: number, h = 1.6, r = 7.3): Vec3 => ring(deg, r, Y(f) + rampY(deg) + h);
/** The columns of the spiral carry a crown above the roof. */
export const POSTS = [45, 90, 135, 180, 225, 270, 315], CROWN = 26.6, R_POST = 10.35;

/** Every storey has a colour, so that drivers and pilots know where they are. */
export const LEVELS = ['#d8452e', '#e8932a', '#3f9d63', '#2b7fb8', '#7a4fae'];

/** Middle of the carriageways. */
export const ST = { main: 29, west: -45, east: 62 }, J = 13.6, SHOPS = 37.5, ALLEY = { z0: -28, z1: -17.4 };

export const PINK = '#ff2f86', CYAN = '#2fdcff', AMBER = '#ffab24', RED = '#ff3f2c', VIOLET = '#a05cff', GREEN = '#3dff92';

/** Neon signs. Flat ones are 4 : 1, upright blades 1 : 4 and lit on both sides. `yaw` is the side they face, 0 = south. */
export interface Neon { text: string; tint: string; tint2?: string; upright?: boolean; w: number; pos: Vec3; yaw: number }
export const SIGNS: Neon[] = [
  { text: 'RAMEN 46', tint: RED, tint2: AMBER, w: 7.2, pos: [-31.5, 5.2, SHOPS - 0.35], yaw: 180 },
  { text: 'LUMEN 9', tint: VIOLET, tint2: PINK, w: 9.6, pos: [-7, 6.1, SHOPS - 0.4], yaw: 180 },
  { text: 'KUMO BAR', tint: GREEN, tint2: CYAN, w: 6.4, pos: [11.5, 5.1, SHOPS - 0.35], yaw: 180 },
  { text: 'ARCADE', tint: CYAN, tint2: PINK, w: 8, pos: [33.8, 5.4, SHOPS - 0.35], yaw: 180 },
  { text: 'VINYL', tint: AMBER, tint2: RED, w: 5.6, pos: [22.2, 5, SHOPS - 0.35], yaw: 180 },
  { text: 'PARK 24H', tint: CYAN, w: 8, pos: [CX(5) + 4, 5.25, Z1 + 0.75], yaw: 0 },
  { text: 'HOTEL', tint: PINK, upright: true, w: 1.9, pos: [-15.1, 11.2, SHOPS - 1.4], yaw: 90 },
  { text: 'KARAOKE', tint: VIOLET, upright: true, w: 1.7, pos: [6.2, 10.2, SHOPS - 1.3], yaw: 90 },
  { text: 'TAXI', tint: AMBER, upright: true, w: 1.3, pos: [40.9, 8.4, SHOPS - 1.1], yaw: 90 },
  { text: 'PARK', tint: PINK, tint2: CYAN, upright: true, w: 3, pos: [HX, 16.4, HZ + R_POST + 2], yaw: 90 },
  { text: 'NORD 88', tint: AMBER, w: 6, pos: [-52.8, 5.4, 10], yaw: 90 },
  { text: 'OPEN 24H', tint: RED, w: 5, pos: [-5, 5.6, -27.5], yaw: 0 },
  // The way through to the backyards
  { text: 'JAZZ', tint: PINK, tint2: AMBER, upright: true, w: 1, pos: [2.05, 7, 45.5], yaw: 0 },
];
export const signHeight = (s: Neon): number => (s.upright ? s.w * 4 : s.w / 4);
