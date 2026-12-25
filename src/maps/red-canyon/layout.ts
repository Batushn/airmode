// Survey of the canyon: one table of coordinates that the offline rock generator (bake/), the prefabs, the courses and the spots share.
// x east, z south, y up. The river lies at y = 0, the mesa at about 42.
import type { Vec3 } from '../../core/types';

export type P2 = readonly [x: number, z: number];
/** Centre line with half the width of the floor. */
export type Reach = readonly [x: number, z: number, half: number];

/** Main canyon, downstream (south west) to upstream (west). */
export const MAIN: readonly Reach[] = [
  [-380, 590, 44], [-320, 480, 40], [-222, 398, 34], [-120, 346, 32], [-32, 300, 36], [18, 236, 41], [24, 160, 41], [8, 92, 50], [-2, 26, 62], [30, -44, 48],
  [58, -104, 36], [56, -176, 33], [14, -244, 32], [-48, -286, 25], [-120, -316, 29], [-196, -338, 32], [-272, -322, 38], [-344, -276, 34], [-420, -236, 34], [-500, -262, 36], [-590, -330, 40],
];
/** Side bays that make the basin round. */
export const BAYS: readonly Reach[] = [[-34, 34, 58], [-58, 22, 40], [34, 10, 44], [-296, -334, 40], [44, 262, 30]];

/** Short side canyons that end in a dry fall: tapering, the floor climbs. */
export const GULLIES: readonly (readonly Reach[])[] = [
  [[-22, 186, 15], [-58, 170, 10], [-88, 146, 7], [-98, 118, 4.5]],
  [[84, -92, 13], [112, -84, 9], [134, -98, 6], [138, -122, 4]],
  [[-8, -282, 14], [4, -318, 10], [-8, -352, 7], [0, -382, 4]],
  [[-214, -308, 13], [-232, -276, 9], [-226, -244, 7], [-240, -218, 4]],
  [[66, 276, 14], [102, 292, 10], [120, 322, 6.5], [114, 346, 4]],
  [[-150, 330, 14], [-178, 298, 9], [-206, 290, 6], [-226, 268, 3.5]],
];
/** Slot canyon: leaves the basin in the west and meets the river again behind the island mesa. */
export const SLOT: readonly Reach[] = [
  [-88, 40, 7], [-112, 38, 4.4], [-136, 27, 3.7], [-157, 3, 3.5], [-168, -28, 3.8], [-176, -58, 9.5], [-192, -88, 3.6], [-198, -118, 3.4], [-186, -148, 3.7], [-168, -174, 4], [-162, -204, 3.4],
  [-170, -232, 3.6], [-160, -262, 4], [-138, -284, 5.5], [-126, -300, 9],
];
/** The river, half its width. */
export const RIVER: readonly Reach[] = [
  [-380, 590, 8], [-322, 486, 7], [-232, 402, 6.5], [-126, 338, 6], [-48, 290, 6.5], [-10, 238, 7], [4, 198, 6.5], [28, 166, 6], [37, 136, 6], [35, 104, 6.5], [36, 66, 6.5], [40, 18, 7.5], [36, -40, 7],
  [48, -100, 6], [66, -160, 6], [40, -224, 6], [-14, -262, 5.5], [-72, -302, 5], [-134, -326, 5.5], [-206, -334, 6], [-276, -346, 6.5], [-352, -286, 6.5], [-424, -234, 6.5], [-500, -258, 7], [-590, -326, 8],
];
/** Dirt track along the canyon floor from the south to the camp. */
export const ROAD: readonly P2[] = [[-330, 512], [-232, 420], [-196, 392], [-128, 366], [-70, 336], [-22, 318], [18, 288], [38, 258], [44, 226]];

/** Rim and rail level. */
export const MESA = 42;
/** The old line runs east-west, straight over the mesa. `y` is the formation, rails lie 0.61 higher. */
export const RAIL = { z: -176, y: 42.5, trestle: [18, 98] as const, slot: [-181, -153] as const, tunnel: [150, 214] as const, west: -316, east: 480 };

/** Timber trestle: bents as [x, height of the foot], x east on the map. Between 27 and 45 the river took three of them. */
export const TRESTLE = {
  x0: 11.5, x1: 101, deck: RAIL.y + 0.438, bents: [[17.2, 32.6], [22.6, 7.2], [27.2, 5.2], [45.4, 0.2], [50, 0.1], [76, 0.2], [80.6, 1.9], [87, 5.3], [95.4, 32]] as readonly P2[],
  stumps: [[31.8, 3.4], [36.4, 2.1], [40.9, 1.9]] as readonly P2[], gap: [30.6, 41.4] as const, truss: [50, 76] as const,
};
/** Freestanding tower in the basin with a window through it. The landmark of the map. */
export const NEEDLE = { x: -30, z: 6, yaw: -12, height: 93, eye: { y: 59, w: 9.5, h: 15.5 }, thumb: { x: -62, z: 24, height: 39, r: 5.6 } };
/** Fin on the east bank with the big opening; `yaw` turns the way through it. */
export const GATE = { x: 40, z: 138, yaw: -8, w: 29, h: 21, base: 1.5 };
/** Natural bridge over the river. */
export const SPAN = { x: -48, z: -286, yaw: 62, half: 27, under: 25, top: 35.5 };
/** Cave in the east wall of the basin, open to the sky through a shaft. */
export const HALL = { x: 104, z: 14, r: 23, h: 24, shaft: { x: 112, z: 10, r: 5.4 } };
/** Prospectors' drift between the basin and the chamber of the slot. */
export const DRIFT = { a: [-80, 2.9, -10] as Vec3, b: [-170, 5.4, -55] as Vec3, w: 4.3, h: 4.2 };
/** Clear height of the drift: behind the shaft the roof was stoped out, room to brake before the turn into the slot. */
export const driftHeight = (t: number): number => { const k = Math.min(1, Math.max(0, (t - 0.5) / 0.1)); return DRIFT.h + 2 * k * k * (3 - 2 * k); };
/** Shaft of the mine: from the mesa down into the hollow half way along the drift. */
export const MINE = { x: -127, z: -33, w: 4.6, room: 5.6 };
/** Two windows side by side in a fin of the north west bend. */
export const TWINS = { x: -262, z: -318, yaw: -70, windows: [[-7.6, 9.4, 9.6, 6.2], [6.6, 13.5, 12.6, 5]] as readonly (readonly [u: number, w: number, h: number, base: number])[] };
/** Hollow high in the north wall with the adobe huts of the miners. */
export const LEDGE = { x: -168, z: -372, yaw: 165, w: 46, y: 9.5, h: 13, depth: 13 };
/** Slickrock domes on the mesa: centre, half axes, height above the mesa. The first one holds the railway tunnel. */
export const DOMES: readonly (readonly [x: number, z: number, a: number, b: number, h: number])[] = [
  [182, -176, 44, 30, 20], [246, -118, 30, 26, 12], [214, -58, 24, 30, 10], [156, -84, 20, 17, 7], [150, 118, 26, 22, 12], [196, 156, 34, 28, 17], [236, 84, 28, 24, 10], [122, 196, 19, 22, 8],
  [-84, -108, 25, 20, 8], [-52, -66, 15, 13, 5], [-292, -66, 36, 30, 16], [-332, 22, 28, 34, 12], [-262, 96, 26, 22, 9], [60, -334, 34, 26, 15], [122, -286, 24, 22, 9], [-236, 190, 30, 24, 13], [-150, 250, 24, 18, 8],
  [300, 10, 40, 34, 18], [-60, -400, 40, 28, 16], [300, 250, 46, 40, 20], [-400, 120, 44, 40, 20], [150, 330, 38, 30, 14], [-338, -224, 26, 24, 9], [320, -250, 36, 30, 13],
];
export const CAMP: P2 = [48, 246];
export const SPAWN: Vec3 = [24, 0, 206];
/** Middle of the slot 3.6 m over its floor, printed by bake/slot.ts. */
export const SLOT_LINE: readonly Vec3[] = [[-103.2, 5.4, 40.5], [-120.5, 5.8, 36.5], [-136.4, 6.1, 27.6], [-146.4, 7.4, 15.5], [-157.5, 7.7, 3.3], [-163.1, 7.8, -12.2], [-168.6, 7.4, -27.8], [-172.1, 7.4, -43], [-176, 7.4, -58], [-183.7, 8.4, -73.3], [-192, 8.6, -88], [-195.7, 9.2, -103.2], [-198.2, 9.2, -118], [-194.5, 9, -133.7], [-186.5, 9.2, -148.3], [-177, 9.1, -161.3], [-167.5, 9.3, -173.7], [-163.4, 9.1, -188.9], [-162.6, 8.4, -204], [-165.9, 8, -218.2], [-170.1, 7.6, -232], [-166.4, 7.1, -247.2], [-160.4, 6.7, -262.2], [-148.4, 6.3, -273]];
export const LIMIT = { radius: 430, ceiling: 135 };

/** Smooth curve through the points (centripetal enough at this spacing), about one point per `step` metres. */
export function trace<T extends readonly number[]>(pts: readonly T[], step: number): number[][] {
  const out: number[][] = [], n = pts.length;
  for (let i = 0; i + 1 < n; i++) {
    const a = pts[Math.max(0, i - 1)]!, b = pts[i]!, c = pts[i + 1]!, d = pts[Math.min(n - 1, i + 2)]!;
    const k = Math.max(1, Math.round(Math.hypot(c[0]! - b[0]!, c[1]! - b[1]!) / step));
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t;
      out.push(b.map((v, q) => 0.5 * (2 * v + (c[q]! - a[q]!) * t + (2 * a[q]! - 5 * v + 4 * c[q]! - d[q]!) * t2 + (3 * v - a[q]! - 3 * c[q]! + d[q]!) * t3)));
    }
  }
  out.push([...pts[n - 1]!]);
  return out;
}
/** Local frame of something turned by yaw degrees: `u` across, `v` along the way through (towards -z for yaw 0). */
export function local(o: { x: number; z: number; yaw: number }, u: number, v: number): P2 {
  const a = (o.yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [o.x + c * u - s * v, o.z - s * u - c * v];
}
