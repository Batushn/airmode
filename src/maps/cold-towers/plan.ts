// Site plan of the power station: x east, z south, metres. Angles of the towers run from east (0) to south (90), like atan2(z, x).
export type XZ = [x: number, z: number];

export interface TowerPlan { x: number; z: number; height: number; portals: [number, number]; holes?: [number, number]; notch?: number }
/** A is whole, B has been opened on two sides, half of the rim of C is down. */
export const A: TowerPlan = { x: -62, z: -70, height: 95, portals: [115, 37] };
export const B: TowerPlan = { x: -172, z: -46, height: 95, portals: [-13, 120], holes: [84, 262] };
export const C: TowerPlan = { x: -118, z: 54, height: 95, portals: [19, 295], notch: 130 };
/** Point of a tower at an angle and a distance from its axis. */
export const onTower = (t: TowerPlan, deg: number, r: number): XZ => [t.x + Math.cos((deg * Math.PI) / 180) * r, t.z + Math.sin((deg * Math.PI) / 180) * r];

/** Middle of the boiler house; the turbine hall lies south of it. */
export const STATION = { x: 70, z: -20, length: 72, boiler: 48 } as const;
export const HALL_Z = STATION.z + 21.5;
/** Middle of the three tracks. */
export const RAIL_Z = 150;
export const TIPPLER = { x: 150, z: RAIL_Z, length: 42, width: 26 } as const;
export const TRANSFER: XZ = [176, 36];
export const POND = { x: -216, z: 152, hx: 62, hz: 40, ice: -1.1 } as const;
export const COAL: [x: number, z: number, rx: number, rz: number, h: number][] = [[222, 38, 24, 34, 10.5], [252, 62, 20, 26, 8], [226, 92, 17, 14, 6]];
/** Ploughed by the demolition crew: half width and points. */
export const ROADS: [w: number, p: XZ[]][] = [
  [4, [[-6, 384], [-4, 300], [-8, 240], [-6, 205], [-4, 166], [-2, 118], [6, 84], [8, 20], [10, -40], [6, -96], [16, -128]]],
  [3.4, [[-2, 118], [-34, 106], [-58, 92], [-62, 66], [-54, 18], [-40, -14]]],
  [3.4, [[6, 84], [50, 62], [96, 52], [140, 58], [158, 66], [196, 76], [204, 110], [200, 128], [120, 124], [60, 122], [-2, 118]]],
  [3, [[10, -40], [24, -72], [80, -92], [140, -84]]],
];
/** What the hills leave free: the works, then the railway and the road out of the valley. */
export const YARD = { x0: -292, x1: 292, z0: -176, z1: 208 } as const;

// Boxes with a roof, [min, max] in world space: no snow lies in there
export const INDOORS: [min: [number, number, number], max: [number, number, number]][] = [
  [[STATION.x - 35.6, -1, STATION.z - 9.9], [STATION.x + 35.6, STATION.boiler - 0.2, STATION.z + 9.9]],
  [[STATION.x - 35.6, -1, STATION.z + 9.8], [STATION.x + 35.6, 22, STATION.z + 32.35]],
  [[TIPPLER.x - 20.6, -1, RAIL_Z - 12.7], [TIPPLER.x + 20.6, 9.6, RAIL_Z + 12.7]],
  [[TRANSFER[0] - 4.3, -1, TRANSFER[1] - 4.3], [TRANSFER[0] + 4.3, 23.4, TRANSFER[1] + 4.3]],
];
