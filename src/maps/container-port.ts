// Container Port: a terminal at sunset. The yard in the middle (container-port/yard.ts), the quay with three cranes and a ship in the north,
// the open sea in the west, where the sun stands at the end of both cross streets, gate, freight hall and railway in the south and east.
import { deflateSync } from 'fflate';
import { L } from '../core/i18n';
import type { GateDef, MapDef, ObjectDef, PrefabParams, Vec3 } from '../core/types';
import './container-port/prefabs';
import { BLOCKS, CROSS, LONG, PITCH, put, row, rowZ, STREET, TIER, yard } from './container-port/yard';

const RED = '#b8352a', BLUE = '#2a5f8c', YELLOW = '#d0a021', PALE = '#c9ccc6';
const QUAY = -70, WATER = -2.5, WEST = -106, EAST = 206;
/** Rails of the ship-to-shore cranes: the sea side one belongs to the quay. */
const CRANE_Z = QUAY + 2.6 + 13;
const CRANES = { idle: -62, hero: 0, ship1: 58, ship2: 98 } as const;
const HALL = { x: 82, z: 176, width: 32, length: 60 } as const;

// ───────── quay, cranes, ship

const quayN = (EAST - WEST) / 6, quayW = 62;
const quay: ObjectDef[] = [
  ...row(6, (i) => put(`quay${i}`, 'quay_wall', WEST + (i + 0.5) * quayN, QUAY, 0, { length: quayN, depth: 10, apron: 12, seed: 1 + (i % 2) }, 0.03)),
  ...row(4, (i) => put(`quay_w${i}`, 'quay_wall', WEST, QUAY + 12 + (i + 0.5) * quayW, 270, { length: quayW, depth: 10, apron: 7, rail: false, seed: 3 }, 0.03)),
  // The corner is paved by the north side already, only its western face is missing
  put('quay_corner', 'quay_wall', WEST, QUAY + 6, 270, { length: 12, depth: 10, apron: 1, rail: false, fenders: false, seed: 4 }, 0.01),
  ...row(3, (i) => put(`rail${i}`, 'port_rail', WEST + 5 + 100 * (i + 0.5), CRANE_Z + 13, 0, { length: 100, seed: 1 + (i % 2) })),
  put('crane_hero', 'sts_crane', CRANES.hero, CRANE_Z, 0, { height: 40, outreach: 50, trolley: 0.1, hoist: 13, color: RED, wear: 0.2, seed: 2 }),
  put('crane_idle', 'sts_crane', CRANES.idle, CRANE_Z, 0, { height: 38, outreach: 50, raise: 75, trolley: 0.6, hoist: 28, load: false, color: PALE, wear: 0.14, seed: 3 }),
  put('crane_ship1', 'sts_crane', CRANES.ship1, CRANE_Z, 0, { height: 40, outreach: 50, trolley: 0.75, hoist: 26, color: BLUE, wear: 0.12, seed: 4 }),
  put('crane_ship2', 'sts_crane', CRANES.ship2, CRANE_Z, 0, { height: 40, outreach: 50, trolley: 0.45, hoist: 9, color: BLUE, wear: 0.16, seed: 5 }),
  // Bow to the west. Half the beam of 24.75 m plus the fenders off the wall
  put('ship', 'cargo_ship', 97, QUAY - 14.2, 270, { length: 150, freeboard: 7, draft: 2, cargo: 0.9, tiers: 5, color: '#6e1f1c', wear: 0.14, seed: 7 }, WATER),
  ...([[6, 57, 21, 6.4], [13.4, 40, 16, 5.6], [185, 298, 18, 3.4], [193, 292, 24, 3.6]] as const).map(([x, heading, length, rise], i) => put(`rope${i}`, 'port_rope', x, QUAY + 0.75, heading, { length, rise, sag: 0.8 + (i % 2) * 0.5 }, 0.85)),
  put('tug', 'port_tug', -86, QUAY - 5.6, 90, { length: 25, seed: 3 }, WATER),
  put('tug_w0', 'port_tug', WEST - 5.4, 60, 0, { length: 24, color: '#7a221c', house: '#e2e1d9', seed: 5 }, WATER),
  put('tug_w1', 'port_tug', WEST - 4, 81, 180, { length: 15, color: '#2a5f8c', house: '#d0a021', seed: 8 }, WATER),
  ...[-50, -33].flatMap((z, i) => row(4, (j) => put(`apron_lane${i}${j}`, 'port_lane', -74 + j * 60, z, 90, { length: 60, width: 7, lanes: 2, wet: 0.4, seed: 1 + ((i + j) % 3) }, 0.031))),
];

/** The hauliers under the cranes and what was put down beside them. */
const apron: ObjectDef[] = [
  ...([[88, -48.3, 270, 'orange', 3], [112, -48.3, 270, 'none', 5], [1.5, -51.7, 90, 'none', 7], [140, -51.7, 90, 'mix', 2]] as const).map(([x, z, h, load, seed], i) => put(`haul${i}`, 'port_truck', x, z, h, { load, color: YELLOW, seed }, 0.03)),
  put('straddle_a', 'straddle_carrier', 33, -33, 270, { color: RED, lift: 4.6, height: 11, wear: 0.14, seed: 2 }),
  put('straddle_b', 'straddle_carrier', -84, -42, 200, { color: RED, load: false, lift: 5.5, height: 11, wear: 0.16, seed: 4 }),
  ...([[88, 'white'], [101.5, 'mix'], [115, 'mix']] as const).map(([x, color], i) => put(`landed${i}`, 'container', x, -27.4, 90, { color, wear: 0.16, seed: 11 + i })),
  put('landed3', 'container', 95, -27.4, 90, { color: 'blue', wear: 0.16, seed: 4 }, TIER),
  put('apron_drums', 'cable_drum', -47, -30, 30, { count: 3, seed: 2 }), put('apron_pallets', 'pallet_stack', -51, -26, 24, { type: 'empty', count: 3, layers: 9, seed: 3 }),
  put('apron_barrier', 'jersey_barrier', 14, -27.5, 0, { count: 3, type: 'striped', graffiti: 0, seed: 2 }), put('apron_barrier2', 'jersey_barrier', -14, -27.5, 0, { count: 3, type: 'striped', graffiti: 0, seed: 3 }),
];

// ───────── the yard and what happens in it

const RTG = { span: 33, height: 19.5, base: 9, wear: 0.14 } as const;
const cranesInYard: ObjectDef[] = [
  put('rtg_square', 'gantry_crane', STREET.laneEast, 71, 0, { ...RTG, trolley: 0.68, color: YELLOW, seed: 2 }),
  put('rtg_north', 'gantry_crane', STREET.laneEast, -6, 0, { ...RTG, trolley: 0.2, color: YELLOW, seed: 3 }),
  put('rtg_west', 'gantry_crane', STREET.laneWest, 18, 0, { ...RTG, trolley: 0.75, color: BLUE, seed: 4 }),
  // The one every flight starts under: trucks are loaded below it
  put('portal', 'gantry_crane', 0, 122, 0, { span: 24, height: 18, base: 9, trolley: 0.82, color: YELLOW, wear: 0.12, seed: 5 }),
];
/** A box slipped off the stack in the last storm. It leans across the street and nobody has dared to move it yet. */
const lean = Math.asin((2 * TIER - 0.02) / LONG) * 180 / Math.PI;
const fallen: ObjectDef[] = [
  { id: 'fallen_box', prefab: 'container', pos: [-47.9 + (LONG / 2) * Math.cos(lean * Math.PI / 180) - 0.12, TIER - 0.01, rowZ(1) - 0.4], rot: [-lean, -90, 0], params: { color: 'orange', wear: 0.22, seed: 6 } },
  { id: 'fallen_side', prefab: 'container', pos: [-39.6, 1.219, rowZ(1) + 9.4], rot: [0, -13, 90], params: { color: 'green', wear: 0.24, seed: 9 } },
  put('fallen_open', 'container', -40.5, -12.4, 160, { length: '6', doors: 'open', color: 'white', wear: 0.24, seed: 12 }),
  put('spill0', 'pallet_stack', -41.4, -17.4, 20, { type: 'boxes', count: 2, layers: 4, seed: 3 }), put('spill1', 'pallet_stack', -43.4, -18.8, 63, { type: 'boxes', count: 1, layers: 2, seed: 4 }), put('spill2', 'pallet_stack', -44.4, -15.2, 118, { type: 'empty', count: 1, layers: 2, seed: 5 }),
  put('rescue', 'reach_stacker', -27, 37, 4, { load: false, boom: 38, extend: 0.4, wear: 0.14, seed: 2 }),
  ...([[-47, -14], [-46.8, -13.2], [-46.8, 13.6], [-45, 15.4]] as const).map(([x, z], i) => put(`cone_f${i}`, 'cone', x, z, i * 40, { height: 0.75 })),
  put('fallen_light', 'work_light', -47, -18.4, 8, { height: 3, heads: 3, seed: 2 }),
];
const square: ObjectDef[] = [
  ...([['e1', 6, 1], ['e1', 7, 2], ['e2', 6, 3], ['e2', 7, 4], ['w1', 7, 5], ['w2', 7, 6]] as const).map(([b, r, number], i) => put(`slots${i}`, 'port_slots', BLOCKS.find((q) => q.id === b)!.x, rowZ(r), 0, { cols: 5, number, wet: 0.8, seed: 1 + i })),
  put('sq_truck', 'port_truck', STREET.laneEast + 0.4, 60.5, 0, { load: 'none', color: YELLOW, seed: 4 }),
  put('sq_box0', 'container', 35.4, rowZ(6), 0, { color: 'red', wear: 0.14, seed: 3 }), put('sq_box1', 'container', 35.4, rowZ(7), 180, { color: 'grey', wear: 0.14, seed: 8 }), put('sq_box2', 'container', 35.4, rowZ(7), 0, { color: 'ochre', wear: 0.14, seed: 9 }, TIER),
  put('sq_open', 'container', 11.4, rowZ(7) + 0.4, 4, { length: '6', doors: 'open', color: 'blue', wear: 0.2, graffiti: 1, seed: 5 }), put('sq_pallets', 'pallet_stack', 12.2, 79.2, 6, { type: 'boxes', count: 3, layers: 5, seed: 6 }),
  put('sq_forklift', 'forklift', 17.3, 77.6, 118, { lift: 0.3, load: true, seed: 2 }),
];
const streets: ObjectDef[] = [
  put('scanner', 'port_scanner', 4, 60, 0, { color: YELLOW }),
  ...([[4.3, 22, 0, 'mix', 9], [4.3, -4, 0, 'none', 4]] as const).map(([x, z, h, load, seed], i) => put(`street_truck${i}`, 'port_truck', x, z, h, { load, color: [YELLOW, PALE][i % 2], seed })),
  ...row(3, (i) => put(`broadway${i}`, 'port_lane', 0, [5.2, 68.2, 118.6][i], 0, { length: [50, 50, 25][i], width: 12.4, lanes: 2, wet: 0.9, number: 1 + i, seed: 1 + i })),
  ...([STREET.farWest, STREET.west, STREET.east, STREET.farEast] as const).flatMap((x, i) => [[5.2, 50], [68.2, 50], [118.6, 25]].map(([z, length], j) => put(`lane_${i}${j}`, 'port_lane', x, z, 0, { length, width: 8.6, lanes: 2, wet: 0.7, number: 1 + ((i + j) % 6), seed: 1 + ((i + 2 * j) % 4) }))),
  ...CROSS.flatMap((z, i) => [-62, 0, 62].map((x, j) => put(`cross${i}${j}`, 'port_lane', x, z, 90, { length: 58, width: 9, lanes: 2, wet: 0.9, arrows: j !== 1, seed: 2 + ((i + j) % 3) }))),
  put('straddle_c', 'straddle_carrier', STREET.farWest, 66, 180, { color: RED, lift: 4.8, height: 11, wear: 0.14, seed: 6 }),
  put('straddle_d', 'straddle_carrier', STREET.east - 1.9, 118, 0, { color: RED, load: false, lift: 6, height: 11, wear: 0.14, seed: 7 }),
  // Lamp masts stand at the corners of the cross streets
  ...([[-58.6, 41.4], [51, 41.4], [-34, 94.6], [86, 104.4], [-84, 94.6], [88, 32], [-24, -25], [28, -25.5], [122, -25], [-34, 150], [32, 150], [-92, 146], [118, 158]] as const).map(([x, z], i) => put(`mast${i}`, 'floodlight_mast', x, z, 0, { height: 30, head: 'ring', lamps: 8, wear: 0.1, seed: 1 })),
];

// ───────── south: gate, road, truck park, freight hall, railway

const cars: [number, number, number, PrefabParams][] = [[-63.5, 158, 90, { body: 'sedan', paint: 'silver', seed: 2 }], [-63.5, 161, 90, { body: 'suv', paint: 'black', seed: 5 }], [-63.5, 167, 270, { body: 'hatch', paint: 'red', seed: 3 }]];
const south: ObjectDef[] = [
  // The road from the town passes the gate and runs along the whole yard
  ...row(4, (i) => put(`road_w${i}`, 'port_lane', 86 - i * 58, 140, 90, { length: 58, width: 8, lanes: 2, color: '#d9d7cd', wet: 0.7, seed: 1 + i })), ...row(3, (i) => put(`road_e${i}`, 'port_lane', 159 + i * 48, 140, 90, { length: 48, width: 8, lanes: 2, color: '#d9d7cd', wet: 0.3, seed: 1 + i })),
  put('gate', 'port_gate', 124.5, 140, 90, { lanes: 4, color: BLUE }),
  put('gate_truck0', 'port_truck', 143, 142.8, 270, { load: 'mix', color: PALE, seed: 12 }), put('gate_truck1', 'port_truck', 160, 142.8, 270, { load: 'mix', color: YELLOW, seed: 15 }),
  // Parked trailers west of the start
  ...row(7, (i) => put(`trailer${i}`, 'port_truck', -26 - i * 4.4, 164 + (i % 3) * 0.4, 0, { load: ['mix', 'none', 'mix', 'mix', 'none', 'mix', 'mix'][i], tractor: i === 1 || i === 4, color: PALE, lights: false, seed: 20 + i })),
  put('start_truck', 'port_truck', 10.5, 150.5, 338, { load: 'white', color: YELLOW, seed: 31 }),
  put('tent', 'pilot_tent', 6.6, 163.6, 180, { width: 4, depth: 3 }), put('table', 'gear_table', 4, 161, 200, { width: 1.8, seed: 3 }), put('pad', 'pad_launch', 0, 158, 0, { diameter: 2.2 }),
  put('start_barrier', 'jersey_barrier', -8.4, 151.5, 90, { count: 4, type: 'striped', graffiti: 0, seed: 5 }), ...row(4, (i) => put(`start_cone${i}`, 'cone', -5.6, 147.6 - i * 2.2, i * 30, { height: 0.75 })),
  put('office', 'site_cabin', -80, 176, 180, { levels: 3, count: 4, color: '#d8dad4', seed: 4 }),
  put('cabins', 'site_cabin', -52, 188, 0, { levels: 2, count: 3, color: '#d8dad4', seed: 4 }),
  ...cars.map(([x, z, h, p], i) => put(`car${i}`, 'car', x, z, h, p)), put('van', 'van', 12.6, 164.6, 205, { paint: 'white', seed: 2 }),
  // Empties wait beside the siding, more trailers south of the start
  ...row(3, (i) => put(`empties${i}`, 'container_stack', -30 + i * 13, 190, 90, { cols: 3, tiers: 2 + (i % 2), gaps: 0.2, tunnels: 0, wear: 0.24, seed: 4 + (i % 2) })),
  put('park', 'port_slots', 32.4, 184, 0, { cols: 8, number: 3, hatch: true, wet: 0.3, seed: 3 }),
  ...row(4, (i) => put(`parked${i}`, 'port_truck', 24.9 + i * 5, 184 + (i % 2) * 0.5, 180, { load: ['none', 'mix', 'orange', 'none'][i], tractor: i !== 1, color: [YELLOW, PALE][i % 2], lights: false, seed: 40 + i })),
  put('yard_drums', 'cable_drum', 4.4, 180.4, 40, { count: 3, seed: 4 }), put('yard_pallets', 'pallet_stack', -47, 176, 8, { type: 'empty', count: 5, layers: 9, seed: 7 }),
  put('hall', 'hangar', HALL.x, HALL.z, 90, { width: HALL.width, length: HALL.length, open: 1, broken: 0, steel: '#8d979a', seed: 5 }),
  ...([[-60, 0], [60, 10], [-30, 5]] as const).map(([dx, dz], i) => put(`hall_puddle${i}`, 'port_slots', HALL.x + dx * 0.72, HALL.z + dz * 0.2, 90, { cols: 4, number: i + 1, wet: 0, seed: 7 + i })),
  // Freight along the walls of the hall, the middle is free to fly
  ...row(5, (i) => put(`rack${i}`, 'pallet_stack', HALL.x - 22 + i * 9, HALL.z - 11.4 + (i % 2) * 0.6, i * 7, { type: ['boxes', 'bags', 'boxes', 'empty', 'boxes'][i], count: 4 + (i % 3), layers: 4 + (i % 3), seed: 2 + i })),
  ...row(3, (i) => put(`hall_box${i}`, 'container', HALL.x - 18 + i * 14, HALL.z + 10.6, 90, { color: ['blue', 'grey', 'red'][i], doors: i === 1 ? 'open' : 'closed', wear: 0.14, seed: 3 + i })), put('hall_box3', 'container', HALL.x - 11, HALL.z + 10.6, 90, { color: 'green', wear: 0.14, seed: 6 }, TIER),
  put('hall_fork0', 'forklift', HALL.x + 9, HALL.z - 6.5, 340, { lift: 1.6, load: true, seed: 5 }), put('hall_fork1', 'forklift', HALL.x - 15, HALL.z + 5.2, 95, { load: false, seed: 6 }), put('hall_drums', 'cable_drum', HALL.x + 21, HALL.z - 10, 20, { count: 3, seed: 3 }),
  // Two tracks end at buffer stops, a train of flat wagons is being loaded
  put('track0', 'rail_track', 12, 203, 180, { length: 200, buffer: true, seed: 1 }), put('track1', 'rail_track', 12, 208.4, 180, { length: 200, buffer: true, seed: 2 }),
  put('track2', 'rail_track', 196, 203, 0, { length: 170, seed: 3 }), put('track3', 'rail_track', 196, 208.4, 0, { length: 170, seed: 1 }),
  put('wagons0', 'freight_wagon', -30, 203, 0, { type: 'flat', count: 6, load: false, track: false, color: '#4b5a5e', wear: 0.3, seed: 2 }, 0.61), put('wagons1', 'freight_wagon', 70, 208.4, 0, { type: 'flat', count: 4, load: true, track: false, color: '#7c3a2b', wear: 0.35, seed: 3 }, 0.61),
  ...[0, 1, 3, 4].map((i) => put(`on_rail${i}`, 'container', -30 + (i - 2.5) * 15.02, 203, 90, { color: ['blue', 'red', 'mix', 'white', 'green'][i], wear: 0.16, seed: 14 + i }, 1.9)),
  put('rail_stacker', 'reach_stacker', 14, 193.5, 212, { load: true, boom: 26, extend: 0.6, wear: 0.14, seed: 4 }),
  ...row(3, (i) => put(`fence_s${i}`, 'chainlink_fence', -36 + i * 72, 215, 0, { panels: 24, holes: 0, seed: 1 })),
];

// ───────── east: depot, tank terminal, silos; breakwater and roads out at sea

const TX = 164;
const east: ObjectDef[] = [
  put('silos', 'silo', 152, -36, 0, { count: 5, rows: 2, height: 32, radius: 4.2, wear: 0.2, seed: 3 }),
  put('tanks', 'tank_farm', TX, 34, 0, { cols: 2, rows: 2, radius: 11, height: 14, wear: 0.2, seed: 2 }),
  ...row(4, (i) => put(`depot${i}`, 'container_stack', 117, 68 + i * 12.6, i % 2 ? 180 : 0, { cols: 5, tiers: 5 + (i % 2), gaps: 0.1, tunnels: 0, wear: 0.24, seed: 4 + (i % 2) })),
  put('shed0', 'hangar', 168, 100, 90, { width: 30, length: 60, open: 0, broken: 0, lights: false, steel: '#7f8c92', seed: 4 }),
  put('fence_e0', 'chainlink_fence', 108, 22, 90, { panels: 30, holes: 0, seed: 2 }),
  ...row(2, (i) => put(`ring_lane${i}`, 'port_lane', 100, 0 + i * 60, 0, { length: 60, width: 8, lanes: 2, wet: 0.6, seed: 2 + i })),
];
const MOLE = -188;
const sea: ObjectDef[] = [
  ...row(12, (i) => put(`mole${i}`, 'port_breakwater', -214 + i * 20, MOLE, 0, { length: 20, head: i === 11, seed: i === 11 ? 1 : 1 + (i % 3) }, WATER)),
  put('light', 'port_light', 8, MOLE + 0.2, 180, { height: 16 }, WATER + 3.2),
  put('buoy0', 'buoy', 44, -168, 0, { kind: 'starboard', size: 1.4, seed: 1 }, WATER), put('buoy1', 'buoy', 96, -196, 0, { kind: 'port', size: 1.4, seed: 2 }, WATER), put('buoy2', 'buoy', -150, -60, 0, { kind: 'mooring', size: 1.6, seed: 3 }, WATER),
  put('roads', 'container_ship', 170, -400, 285, { length: 160, load: 0.7, color: 'navy', seed: 3 }, WATER),
  put('pilot', 'port_tug', -176, 4, 305, { length: 16, color: '#c8542a', house: '#1c2f3d', seed: 6 }, WATER),
  // Rock and concrete protect the banks where the quay ends
  ...row(4, (i) => put(`bank_n${i}`, 'port_breakwater', EAST + 10 + i * 20, QUAY + 5, 0, { length: 20, seed: 1 + (i % 3) }, WATER)), ...row(4, (i) => put(`bank_w${i}`, 'port_breakwater', WEST + 5, 202 + i * 20, 270, { length: 20, seed: 1 + (i % 3) }, WATER)),
];

// ───────── ground

const SIZE = 560, N = 512;
type Rect = [x0: number, z0: number, x1: number, z1: number];
function groundPaint(): string {
  const d = new Uint8Array(N * N * 4), px = SIZE / (N - 1);
  let s = 77;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const fill = (channel: number, [x0, z0, x1, z1]: Rect, value = 1, soft = 0.6) => {
    const i0 = Math.max(0, Math.floor((x0 - soft + SIZE / 2) / px)), i1 = Math.min(N - 1, Math.ceil((x1 + soft + SIZE / 2) / px)), j0 = Math.max(0, Math.floor((z0 - soft + SIZE / 2) / px)), j1 = Math.min(N - 1, Math.ceil((z1 + soft + SIZE / 2) / px));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = i * px - SIZE / 2, z = j * px - SIZE / 2, k = Math.min(1, Math.max(0, Math.min(x - x0, x1 - x, z - z0, z1 - z) / (2 * soft) + 0.5)), q = (j * N + i) * 4 + channel;
      d[q] = Math.max(d[q], 255 * value * k);
    }
  };
  // Concrete: apron, runways of the yard cranes, pads under the stacks, hall floor
  fill(0, [WEST, QUAY, EAST, -40]);
  for (const x of [6.6, 39.6, -6.6, -39.6]) fill(0, [x - 1.2, -22, x + 1.2, 132], 0.9);
  for (const b of BLOCKS) for (const [a, e] of [[-20, 30.4], [43, 93.4], [106, 131.2]]) fill(0, [b.x - b.cols * PITCH / 2 - 0.4, a, b.x + b.cols * PITCH / 2 + 0.4, e], 0.8);
  fill(0, [HALL.x - HALL.length / 2 - 3, HALL.z - HALL.width / 2, HALL.x + HALL.length / 2 + 3, HALL.z + HALL.width / 2]); fill(0, [130, -52, 176, -20], 0.9); fill(0, [-92, 164, -62, 194], 0.8);
  // Newer and older patches of asphalt
  for (let i = 0; i < 90; i++) { const x = -104 + rnd() * 230, z = -40 + rnd() * 230, long = rnd() < 0.5, a = 2 + rnd() * 4, b = 6 + rnd() * 16; fill(1, [x, z, x + (long ? a : b), z + (long ? b : a)], 0.55 + rnd() * 0.45, 0.5); }
  // Ballast and gravel, grass on the banks
  fill(2, [-96, 198, 280, 213], 1, 1.5); fill(2, [128, 0, 200, 68], 0.9, 2); fill(2, [186, 84, 206, 130], 0.8, 3);
  fill(3, [-102, 217, 280, 280], 1, 2); fill(3, [207, -68, 280, 128], 1, 2.5); fill(3, [130, 150, 280, 196], 1, 2); fill(3, [109.5, -18, 126, 62], 0.8, 1.5); fill(3, [-104, 150, -94, 200], 0.9, 1);
  const z = deflateSync(d, { level: 6 });
  let out = '';
  for (let i = 0; i < z.length; i += 8192) out += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(out);
}

// ───────── courses

/** A real opening used as a gate: middle, compass heading, width and height. */
const pass = (x: number, y: number, z: number, heading: number, w: number, h: number, more?: Partial<GateDef>): GateDef => ({ pos: [x, y, z], rot: [0, -heading, 0], size: [w, h], ...more });
const TUNNEL_X = BLOCKS[2].x + 1.5 * PITCH;
const COLORS = [['#f26a1b', '#14181d', 'airmode'], ['#12459c', '#f2f1ec', 'nordprop'], ['#f2c21a', '#14181d', 'kestrix'], ['#c8202f', '#14181d', 'signal9']] as const;
const race: [id: string, x: number, z: number, heading: number, y?: number][] = [
  ['r2', -1.6, 42, 0], ['r3', -1.6, -21, 0, TIER], ['r5', STREET.farEast - 0.6, -18, 180], ['r6', STREET.farEast + 2, 16, 180], ['r7', STREET.farEast - 1.6, 52, 180], ['r8', 42, CROSS[1] - 0.4, 270], ['r9', 8, CROSS[1] + 1, 270], ['r10', -24, CROSS[1] - 0.4, 270], ['r11', STREET.west, 117, 180], ['r12', -21, 147.5, 90],
];
const gates: ObjectDef[] = [
  put('start_arch', 'finish_arch', -1.6, 84, 0),
  // The one at the end of Broadway stands on a box: braking lifts the nose anyway, and from up there the quay opens
  put('race_box', 'container', -1.6, -21, 90, { length: '6', color: 'blue', wear: 0.14, seed: 7 }),
  ...race.map(([id, x, z, h, y], i) => put(id, 'gate_champ', x, z, h, { width: 3, height: 2.1, number: i + 2 + (i > 1 ? 1 : 0), color: COLORS[i % 4][0], accent: COLORS[i % 4][1], sponsor: COLORS[i % 4][2], design: i % 3 === 1 ? 'checker' : 'chevron' }, y)),
];
// All the free room under the portal crane, left of the container on its hook
const PORTAL = pass(-3, 7.5, 122, 0, 13, 14);
const circuit: GateDef[] = [
  { object: 'start_arch' }, { object: 'r2' }, { object: 'r3' }, pass(CRANES.ship1 - 7.6, 4.4, CRANE_Z, 90, 14, 5), { object: 'r5' }, { object: 'r6' }, { object: 'r7' }, { object: 'r8' }, { object: 'r9' }, { object: 'r10' }, { object: 'r11' }, { object: 'r12' }, pass(-2, 4.6, 122, 0, 15, 8),
];
const dive: GateDef[] = [
  PORTAL, { object: 'scanner' }, { object: 'crane_hero', opening: 3 },
  pass(-13, 14, -89, 0, 7, 7, { rot: [-90, 0, 0], kind: 'dive' }),
  pass(-45.6, 1.8, rowZ(1) - 0.4, 180, 3.4, 2.8), pass(TUNNEL_X, TIER * 1.5, rowZ(5) - 6.2, 180, 2.08, 2.19), pass(TUNNEL_X, TIER * 1.5, rowZ(6) + 6.3, 180, 2.08, 2.19),
  pass(0, 4, CROSS[1], 90, 9, 7), pass(STREET.east - 1.9, 3.2, 118, 180, 3.1, 5), pass(HALL.x - HALL.length / 2, 4, HALL.z, 90, 14, 6), pass(HALL.x + HALL.length / 2, 4, HALL.z, 90, 14, 6, { kind: 'finish' }),
];
// Points on the way where the shortest line would cut through a stack. The maps in the menus draw the same line, so the gates are part of it
const circuitLine: Vec3[] = [
  [-1.6, 1.5, 84], [-1.6, 1.4, 42], [-1.6, 3.7, -21], [16, 3.9, -42], [50.4, 4.4, CRANE_Z], [73, 3.5, -46.5], [75.7, 1.4, -18], [78.3, 1.4, 16], [74.7, 1.4, 52], [72, 2, 95.5], [42, 1.4, CROSS[1] - 0.4], [8, 1.4, CROSS[1] + 1], [-24, 1.4, CROSS[1] - 0.4],
  [-37.5, 1.7, 102.5], [-42.9, 1.4, 117], [-36.5, 1.9, 142.5], [-21, 1.4, 147.5], [-4.6, 3.2, 142], [-2, 4.6, 122], [-1.5, 2.6, 102],
];
const diveLine: Vec3[] = [
  [-3, 7.5, 122], [3.6, 3, 92], [4, 2.8, 60], [3, 4.6, 34], [2.4, 13.5, 14], [1.7, 29, -5], [1, 41.5, -18], [0.5, 48.6, -29], [0.2, 49.8, -39], [0, 48.6, -52], [0, 45, -67.4], [-5.6, 43.6, -80.5], [-13, 14, -89], [-22, 4.5, -80], [-35.2, 3.2, -48], [-44.9, 2.2, -19], [-45.6, 1.8, rowZ(1) - 0.4], [-45.6, 2.5, 14], [-46.6, 3.2, 29.5], [-48.9, 3.85, 38.5],
  [TUNNEL_X, 3.9, rowZ(5)], [TUNNEL_X, 3.9, rowZ(6) + 6.3], [-48.4, 4.1, 82], [-37, 4.2, 97.5], [0, 4, CROSS[1]], [27, 3.6, 99.9], [38.8, 3.4, 105.5], [STREET.east - 1.9, 3.2, 118], [40.6, 3.8, 145], [44, 4, 168], [HALL.x - 30, 4, HALL.z], [HALL.x + 30, 4, HALL.z],
];

const spot = (en: string, tr: string, pos: Vec3, heading: number, pitch = -8) => ({ name: L(en, tr), pos, yaw: -heading, pitch });

const map: MapDef = {
  version: 1, id: 'container-port', name: L('Container Port', 'Konteyner Limanı'), author: 'AIRMODE',
  blurb: L('Sunset over a terminal that never stops. Rip the canyons between the stacks, thread the open boxes and dive the big red crane down to the water.', 'Hiç durmayan bir terminalde gün batımı. İstiflerin arasındaki kanyonlarda gazla, açık konteynerlerin içinden geç, büyük kırmızı vinçten suya dal.'),
  category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['industrial', 'gaps', 'dive', 'sunset', 'race'],
  env: {
    // The sun stands almost due west, at the end of the cross streets
    sky: 'industrial_sunset', sky_rotation: -138, exposure: 0.1, sun_intensity: 3.8, ambient_intensity: 0.95,
    fog: { density: 0.0011, height_falloff: 0.02, base_y: -2 }, grade: { contrast: 1.12, saturation: 1.12, temperature: 0.16 }, bloom: 1.1, wetness: 0.34,
    wind: { x: 2.2, z: 1.2, turbulence: 0.22, gust: 0.3 }, temperature_c: 17, ambience: ['sea', 'industrial', 'wind'],
  },
  terrain: {
    size: SIZE, resolution: 1025, horizon: 'city', grass: { density: 0.6, height: 0.22, dry: 0.5 },
    ops: [
      { op: 'flat', height: 6 }, { op: 'fbm', amp: 3, freq: 0.012, octaves: 4, seed: 5, warp: 0.3, gain: 0.45 },
      // The port lies in a hollow of the bank; road and railway leave it through a cutting in the east
      { op: 'mask_rect', x: 40, z: 60, hx: 165, hz: 156, falloff: 34, target: 0 }, { op: 'mask_rect', x: 230, z: 173, hx: 90, hz: 41, falloff: 22, target: 0 },
      { op: 'mound', x: -40, z: 268, radius: 46, height: 5, noise: 0.3 }, { op: 'mound', x: 70, z: 272, radius: 52, height: 6, noise: 0.3 }, 
      { op: 'coast', angle: 0, offset: -QUAY - 4, width: 2, depth: 9, cliff: 0, noise: 0 }, { op: 'coast', angle: 270, offset: -WEST - 4, width: 2, depth: 9, cliff: 0, noise: 0 },
      // Every coast starts with its own beach. North of the quay the one of the west side would come out of the water
      { op: 'mask_rect', x: -103, z: -190, hx: 9, hz: 111, falloff: 3, target: -9 },
    ],
    layers: [
      { texture: 'clean_asphalt', material: 'asphalt' },
      { texture: 'garage_floor', mask: 'paint0', noise: 0.12, material: 'concrete', tint: '#c9c4ba' },
      { texture: 'clean_asphalt', mask: 'paint1', scale: 3.4, noise: 0.05, material: 'asphalt', tint: '#ffffff', roughness: 1.1 },
      { texture: 'gravel_floor', mask: 'paint2', noise: 0.4, material: 'dirt', tint: '#8fa0b4' },
      { texture: 'sparse_grass', mask: 'paint3', noise: 0.5, material: 'grass', grass: 0.8, cover: 'dry' },
    ],
    paint: groundPaint(),
  },
  water: { y: WATER, kind: 'sea', wave: 0.26, clarity: 1.6, color: '#1d3f45' },
  objects: [...quay, ...apron, ...yard(), ...cranesInYard, ...fallen, ...square, ...streets, ...south, ...east, ...sea, ...gates],
  scatter: [
    { items: [{ prefab: 'tree_linden', weight: 2 }, { prefab: 'tree_poplar', weight: 2 }, { prefab: 'tree_birch' }], count: 90, seed: 5, area: { shape: 'path', points: [[-90, 246], [0, 250], [110, 248], [200, 240]], width: 44 }, height: [2, 40], min_distance: 5, scale: [0.7, 1.1], cluster: 0.4 },
    { items: [{ prefab: 'tree_linden' }, { prefab: 'tree_birch' }], count: 45, seed: 8, area: { shape: 'path', points: [[246, -40], [250, 30], [246, 110]], width: 46 }, height: [2, 40], min_distance: 5, scale: [0.7, 1.1], cluster: 0.4 },
    { items: [{ prefab: 'bush_a' }, { prefab: 'bush_b' }], count: 120, seed: 9, area: { shape: 'path', points: [[-90, 224], [60, 223], [210, 214], [215, 100], [216, -40]], width: 14 }, height: [0.6, 40], scale: [0.5, 1.1], cluster: 0.6 },
  ],
  spawns: [
    { pos: [0, 0.06, 158], yaw: 0 },
    { pos: [-1.6, 0.05, 92], yaw: 0 },
    { pos: [-20, 0.1, -56], yaw: 90 },
    { pos: [40, 0.05, HALL.z], yaw: -90 },
  ],
  courses: [
    { id: 'terminal', name: L('Terminal circuit', 'Terminal turu'), kind: 'race', laps: 2, gates: circuit, line: circuitLine, medals: { bronze: 67.7, silver: 50.8, gold: 42.1, author: 37.6 }, drone: 'race-5' },
    { id: 'crane-dive', name: L('Crane dive', 'Vinç dalışı'), kind: 'freestyle_line', laps: 1, gates: dive, line: diveLine, medals: { bronze: 49.9, silver: 37.4, gold: 31, author: 27.7 }, drone: 'vanta-5-freestyle' },
  ],
  spots: [
    spot('Red crane', 'Kırmızı vinç', [-26, 44, -20], 35, -12),
    spot('Broadway', 'Broadway', [0, 4, 92], 0, 2),
    spot('Sunset street', 'Gün batımı sokağı', [84, 5, CROSS[0]], 270, 2),
    spot('Fallen box', 'Devrilen konteyner', [-43, 3.4, 24], 0, -4),
    spot('Sky tunnel', 'Gökyüzü tüneli', [24, 16.5, rowZ(2) - 1.25], 90, -4),
    spot('Loading square', 'Yükleme meydanı', [-4, 9, 71], 90, -8),
    spot('Ship deck', 'Gemi güvertesi', [8, 24, -96], 90, -12),
    spot('Freight hall', 'Yük ambarı', [40, 4, HALL.z], 90, 0),
  ],
  bounds: { radius: 245, ceiling: 120 },
  probe: { min: [-112, 0, -84], max: [116, 26, 196] },
  drone: 'vanta-5-freestyle',
  thumb: { pos: [-4.5, 9, 108], yaw: -2.3, pitch: 3.2, fov: 56 },
};
export default map;
