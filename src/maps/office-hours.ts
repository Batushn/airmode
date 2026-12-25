// After Hours: the seventh floor of an office tower after everybody has gone home, built at real scale for whoops. Plan and openings in
// office-hours/plan.ts, walls, ceiling and city in shell.ts, what stands on the floor in rooms.ts.
import { L } from '../core/i18n';
import type { GateDef, MapDef, ObjectDef, PrefabParams, Vec3 } from '../core/types';
import { BENCH, BOX, BOX_MID, CLUSTERS, GAP, holeAt, OPEN_TILES, STREET, X, Z } from './office-hours/plan';
import './office-hours/prefabs';
import { PAD, ZONES, type ZoneId } from './office-hours/rooms';

/** Compass heading instead of yaw: 0 = north = -Z, 90 = east = +X. */
const put = (id: string, prefab: string, pos: Vec3, heading = 0, params?: PrefabParams): ObjectDef => ({ id, prefab, pos, rot: [0, -heading, 0], ...(params ? { params } : {}) });
const AMBER = '#f0a92b', PINK = '#ff3d7a', BLUE = '#2b9fe0';

const floor: ObjectDef[] = [
  put('structure', 'office_structure', [0, 0, 0]), ...(Object.keys(ZONES) as ZoneId[]).map((zone) => put(`zone-${zone}`, 'office_zone', [...ZONES[zone].at], 0, { zone })),
  ...CLUSTERS.map(([x, z, variant], i) => put(`desks-${i}`, 'office_desks', [x, 0, z], 0, { variant })),
];
const gates: ObjectDef[] = [ // the first hoop is large and high: everybody still climbs there from the ottoman
  put('hoop-start', 'gate_whoop_hoop', [-7.0, 0, 1.6], 90, { diameter: 0.95, height: 1.4, color: AMBER }), put('arch-aisle', 'gate_whoop_arch', [2.35, 0, 3.3], 90, { width: 1.1, height: 1.05, color: AMBER }),
  put('hoop-corner', 'gate_whoop_hoop', [12.0, 0, 0.9], 25, { diameter: 0.75, height: 1.3, color: AMBER }), put('hoop-main', 'gate_whoop_hoop', [7.05, 0, -1.58], 270, { diameter: 0.75, height: 1.25, color: PINK }),
  put('arch-main', 'gate_whoop_arch', [-2.5, 0, -1.55], 270, { width: 1.0, height: 1.1, color: BLUE }), put('hoop-terrace', 'gate_whoop_hoop', [0.4, 0, 10.7], 90, { diameter: 0.8, height: 1.35, color: PINK }),
];
/** The city across the street. The towers further away are part of the structure outside. */
const blocks: [prefab: string, x: number, z: number, heading: number, params: PrefabParams][] = [
  ['office_block', -26, 46, 0, { floors: 7, bays: 9, lit: 0.45, scans: false, seed: 3 }], ['glass_tower', 16, 66, 0, { floors: 19, width: 27, depth: 24, lit: 0.55, seed: 2 }], ['office_block', 5, 43, 0, { floors: 6, bays: 8, style: 'brick', sign: false, lit: 0.4, scans: false, seed: 5 }],
  ['glass_tower', -52, 78, 0, { floors: 27, shape: 'box', glass: 'bronze', lit: 0.4, seed: 6 }], ['apartment_block', 38, 42, 0, { floors: 8, bays: 6, style: 'plaster', color: '#cbbfae', lit: 0.5, scans: false, seed: 8 }],
  ['apartment_block', 47, 8, 270, { floors: 9, bays: 7, style: 'brick', lit: 0.45, scans: false, seed: 9 }], ['office_block', 50, -26, 270, { floors: 8, bays: 8, lit: 0.35, scans: false, seed: 11 }], ['office_block', -48, 6, 90, { floors: 8, bays: 9, style: 'brick', lit: 0.5, scans: false, seed: 12 }],
];
const city: ObjectDef[] = [put('city', 'office_city', [0, 0, 0]), ...blocks.map(([prefab, x, z, heading, params], i) => put(`block-${i}`, prefab, [x, STREET, z], heading, params)), put('billboard', 'billboard', [-26, STREET + 24.4, 40], 0, { width: 11, mount: 'roof', poster: 3, lit: 1, clearance: 1 })];

/** Opening as a gate, flown towards `heading`. */
const gap = (pos: Vec3, heading: number, size: [number, number]): GateDef => ({ pos, rot: [0, -heading, 0], size });
const mid = (a: readonly [number, number]): number => (a[0] + a[1]) / 2;
const door = (a: readonly [number, number], at: number, heading: number, y = 1.06): GateDef => { const s: [number, number] = [a[1] - a[0] - 0.12, 2.0]; return gap(heading % 180 ? [at, y, mid(a)] : [mid(a), y, at], heading, s); };
const box = (side: 'n' | 'e' | 's' | 'w', heading: number): GateDef => gap(side === 'n' ? [BOX_MID.x, 1.06, BOX.z0] : side === 's' ? [BOX_MID.x, 1.06, BOX.z1] : [side === 'e' ? BOX.x1 : BOX.x0, 1.06, BOX_MID.z], heading, [0.94, 2.0]);
const [diveX, diveZ] = holeAt(OPEN_TILES, 0), HATCH: Vec3 = [X.print, 1.51, mid(GAP.hatch.a)], LOBBY: Vec3 = [mid(GAP.lobby.a), 1.2, Z.rooms];

const map: MapDef = {
  version: 1, id: 'office-hours', name: L('After Hours', 'Mesai Sonrası'), author: 'AIRMODE',
  blurb: L('Everybody went home, the seventh floor is yours. Race between the desks, slip into the ceiling void, dive into the server room and take the terrace at full throttle.', 'Herkes evine gitti, yedinci kat senin. Masaların arasında yarış, asma tavanın içine gir, sunucu odasına dal, terası gaz kesmeden geç.'),
  category: 'indoor', scale: 'whoop', difficulty: 3, tags: ['whoop', 'indoor', 'office', 'night', 'gaps', 'race'],
  env: {
    sky: 'dusk', sky_rotation: -25, exposure: 0, fog: { density: 0.0022, height_falloff: 0.004, base_y: STREET }, grade: { contrast: 1.05, saturation: 1.08, temperature: 0.02 }, bloom: 0.55,
    wind: { x: 0.4, z: -0.2, turbulence: 0.06, gust: 0.15 }, ambience: ['indoor', 'city'],
  },
  objects: [...floor, ...gates, ...city], scatter: [],
  spawns: [{ pos: [PAD[0], 0.445, PAD[1]], yaw: -82 }, { pos: [mid(GAP.lift.a), 0.02, -7.4], yaw: 180 }, { pos: [BOX_MID.x, 0.76, BOX_MID.z], yaw: 90 }, { pos: [9.2, 0.02, 10.8], yaw: 90 }],
  courses: [
    {
      id: 'shift', name: L('Late Shift GP', 'Fazla Mesai GP'), kind: 'whoop', laps: 3, drone: 'whoop-65', medals: { bronze: 68.5, silver: 51.5, gold: 42.6, author: 38 },
      gates: [{ object: 'hoop-start' }, { object: 'arch-aisle' }, { object: 'hoop-corner' }, door(GAP.serverSouth.a, Z.server, 0), door(GAP.serverWest.a, X.server, 270), door(GAP.print.a, X.open, 270), gap(HATCH, 270, [1.38, 0.86]), gap(LOBBY, 180, [1.86, 2.3])],
      line: [[7.0, 1.0, 3.3], [11.8, 1.15, 2.75], [13.7, 1.25, -6.4], [12.6, 1.3, -8.0], [-11.4, 1.5, -7.0], [-11.4, 1.3, -1.2]],
    },
    {
      id: 'void', name: L('Ceiling job', 'Tavan arası'), kind: 'whoop', laps: 3, drone: 'whoop-65', medals: { bronze: 69, silver: 51.5, gold: 42.7, author: 38.2 },
      gates: [gap([X.open, 3.2, 0.5], 90, [1.6, 0.68]), gap([mid(GAP.transit.a), 3.22, Z.server], 0, [1.1, 0.64]), { pos: [diveX, 2.8, diveZ], rot: [-90, 0, 0], size: [1.12, 1.12], kind: 'dive' }, door(GAP.serverWest.a, X.server, 270), box('n', 180), box('s', 180), { object: 'arch-main' }],
      line: [[4.7, 3.36, 0.5], [8.8, 3.25, 0.4], [10.25, 1.3, -7.2], [8.6, 1.3, -8.2], [-6.6, 1.5, -0.9], [-9.2, 2.2, 0.6], [-7.4, 2.8, 2.3], [-5.4, 3.12, 0.9]],
    },
    {
      id: 'floor', name: L('Round the floor', 'Kat turu'), kind: 'sprint', laps: 1, drone: 'whoop-75', medals: { bronze: 32.5, silver: 24.5, gold: 20.1, author: 17.9 },
      gates: [{ object: 'hoop-start' }, gap([mid(GAP.terraceWest.a), 1.3, Z.s], 180, [2.6, 2.4]), { object: 'hoop-terrace' }, gap([mid(GAP.terraceEast.a), 1.25, Z.s], 0, [2.0, 2.3]), gap([BENCH.x, 0.36, BENCH.z1], 0, [BENCH.w - 0.16, 0.62]), { object: 'hoop-main' }, box('e', 270), box('w', 270), gap(LOBBY, 0, [1.86, 2.3]), gap(HATCH, 90, [1.38, 0.86]), door(GAP.print.a, X.open, 90), door(GAP.serverWest.a, X.server, 90)],
      line: [[-5.7, 1.35, 3.6], [-6.4, 1.3, 10.4], [12.6, 1.35, 10.5], [BENCH.x, 0.36, 2.4], [12.4, 1.1, -0.9], [5.1, 1.35, -3.7], [0.2, 1.4, -4.8], [-6.5, 1.5, -4.0], [-11.0, 1.4, -3.7], [-11.6, 1.45, -7.0]],
    },
  ],
  spots: [
    { name: L('Glass box', 'Cam kutu'), pos: [-5.2, 1.6, -3.4], yaw: -76, pitch: -2 }, { name: L('Coffee bar', 'Kahve barı'), pos: [-11.2, 1.7, -0.4], yaw: -48, pitch: -8 }, { name: L('Server aisle', 'Sunucu koridoru'), pos: [10.25, 1.5, -8.3], yaw: 180, pitch: -2 },
    { name: L('Ceiling void', 'Asma tavan'), pos: [-2.6, 3.25, 0.5], yaw: -90, pitch: 0 }, { name: L('Workshop table', 'Atölye masası'), pos: [2.6, 1.7, 3.5], yaw: -140, pitch: -14 }, { name: L('Hot desks', 'Ortak masa'), pos: [12.0, 1.7, 8.2], yaw: -10, pitch: -10 },
    { name: L('Terrace', 'Teras'), pos: [-13.6, 1.7, 10.2], yaw: -96, pitch: -2 }, { name: L('Lift lobby', 'Asansör holü'), pos: [-13.6, 1.6, -6.2], yaw: -52, pitch: -2 },
  ],
  bounds: { radius: 20, ceiling: 6.5 }, probe: { min: [-15.1, -0.1, -9.1], max: [15.1, 3.95, 12.3], cell: 0.45 }, drone: 'whoop-65',
  thumb: { pos: [-6.3, 1.5, 0.1], yaw: -64, pitch: -1, fov: 82 },
};
export default map;
