// Drawing of Warehouse 12, shared by the prefabs and the map. Metres, x east, z south, floor at y = 0.
/** Half the length and half the width of the hall. */
export const X = 50, Z = 28;
export const EAVE = 12, RIDGE = 14.6;
/** The yard lies lower, so that trailers stand level with the floor. */
export const YARD = -1.2;
export const SLOPE = Math.atan2(RIDGE - EAVE, Z);
export const roofY = (z: number): number => RIDGE - (RIDGE - EAVE) * Math.abs(z) / Z;
/** Bottom chord of the roof trusses. */
export const CHORD = 10.9;
export const TRUSSES = Array.from({ length: 10 }, (_, i) => -45 + i * 10);
/** Inner columns carry two girders, everything between them is open. */
export const COLUMNS = { x: [-35, -15, 15, 35], z: [-9, 9] };
/** Rooflights: one per bay and slope, plus the open hatch in the ridge above the spiral. Distances along the slope from the ridge. */
export const LIGHTS = { x: [-40, -30, -20, -10, 0, 10, 20, 30, 40], half: 1.7, from: 6, to: 14.4 };
export const HATCH = 2.7;
/** Sun through a gap in the clouds: elevation and compass direction. */
export const SUN = { elevation: 56, azimuth: 152 };

// ── storage block in the west
export const RACK = { x0: -44.5, bay: 2.7, bays: 4, modules: 3, level: 1.8, levels: 4, depth: 1.1, flue: 0.5 };
/** Centre lines of the double rows; aisles lie halfway between them. */
export const ROWS = [-21, -15, -9, -3, 3, 9];
export const AISLES = [-18, -12, -6, 0, 6];
export const RACK_L = RACK.bay * RACK.bays;
/** All rows leave out the two lower levels here: a cross cut through the whole block. */
export const CUT = { module: 1, bay: 1, x: RACK.x0 + RACK_L + 1.5 * RACK.bay, h: RACK.level * 2 - 0.2 };

// ── the spiral in the middle
export const SPIRAL = { ri: 1.95, ro: 3.25, top: 9.8, low: 3.5, turns: 4, leg: 3.55 };

// ── mezzanine in the east
export const MEZZ = { x0: 16, x1: 44, z0: -26, z1: 4, y: 4.6, nx: 4, nz: 6 };
/** Hoist opening, as cells of the grid of columns. */
export const WELL = { i: 1, j: 4 };
export const cell = (i: number, j: number): { x: number; z: number; w: number; d: number } => {
  const w = (MEZZ.x1 - MEZZ.x0) / MEZZ.nx, d = (MEZZ.z1 - MEZZ.z0) / MEZZ.nz;
  return { x: MEZZ.x0 + (i + 0.5) * w, z: MEZZ.z0 + (j + 0.5) * d, w, d };
};

// ── south wall: twenty bays of 5 m
export type Dock = 'wall' | 'shut' | 'open' | 'gate';
export const DOCKS: Dock[] = ['wall', 'shut', 'open', 'shut', 'open', 'shut', 'shut', 'open', 'wall', 'shut', 'gate', 'shut', 'open', 'shut', 'wall', 'open', 'shut', 'shut', 'open', 'wall'];
export const dockX = (i: number): number => -X + 2.5 + i * 5;
/** Race line along the docks. */
export const STREET = 19;
/** Roller door in the east wall at the end of the street. */
export const EAST = { z: 19.2, w: 5.4, h: 5 };
