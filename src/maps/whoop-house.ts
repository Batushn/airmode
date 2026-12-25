// Whoop House: a family home on an autumn afternoon, built at real scale for drones that fit into a hand. Plan and openings in whoop-house/plan.ts,
// walls in shell.ts, what stands in the rooms in rooms.ts. The garden around it is real, so the windows look at something.
import { L } from '../core/i18n';
import type { GateDef, MapDef, ObjectDef, PrefabParams, Vec3 } from '../core/types';
import light from './whoop-house/data/light.txt?raw';
import { GAP, LAWN, STAIRS, UP } from './whoop-house/plan';
import './whoop-house/prefabs';
import { ROOMS, type RoomId } from './whoop-house/rooms';

/** Compass heading instead of yaw: 0 = north = -Z, 90 = east = +X. */
const put = (id: string, prefab: string, pos: Vec3, heading = 0, params?: PrefabParams): ObjectDef => ({ id, prefab, pos, rot: [0, -heading, 0], ...(params ? { params } : {}) });
const lawn = (id: string, prefab: string, x: number, z: number, heading = 0, params?: PrefabParams): ObjectDef => put(id, prefab, [x, LAWN, z], heading, params);
const row = (n: number, f: (i: number) => ObjectDef): ObjectDef[] => Array.from({ length: n }, (_, i) => f(i));

const house: ObjectDef[] = [
  put('house', 'whoop_house', [0, 0, 0]), ...(Object.keys(ROOMS) as RoomId[]).map((room) => put(`room-${room}`, 'whoop_room', ROOMS[room].at, 0, { room })),
  put('stairs', 'stairs', [STAIRS.x, 0, STAIRS.z], 90, { rise: UP, w: STAIRS.w, going: STAIRS.going, rail: 'right', open: true }),
  put('solar', 'solar_array', [2.6, 6.03, 0.6], 180, { columns: 5, rows: 3 }), put('vent-1', 'roof_vent', [-2.2, 6.03, -2.6], 0, { kind: 'mushroom' }), put('vent-2', 'roof_vent', [5.2, 6.03, -3.4], 0, { kind: 'pipe' }),
];

const BLUE = '#2b8fd6', RED = '#e8443a', YELLOW = '#f0b429';
const gates: ObjectDef[] = [
  put('hoop-living', 'gate_whoop_hoop', [-3.9, 0, 2.75], 262, { diameter: 0.7, height: 1.35, color: RED }),
  put('hoop-window', 'gate_whoop_hoop', [-2.3, 0, 3.5], 90, { diameter: 0.7, height: 1.55, color: YELLOW }),
  put('box-hall', 'box_tunnel', [0.2, 0, -2.6], 90, { w: 0.8, h: 0.66, d: 0.8 }),
  lawn('hoop-garden', 'gate_whoop_hoop', 3.95, 9.9, 90, { diameter: 0.8, height: 1.3, color: RED }),
  put('arch-deck', 'gate_whoop_arch', [-1.9, -0.02, 7.15], 270, { width: 0.9, height: 0.8, color: BLUE }),
];

const garden: ObjectDef[] = [
  ...[-12, 12].flatMap((x, s) => row(4, (i) => lawn(`boards-${s}${i}`, 'wooden_fence', x, -7 + i * 6, 90, { kind: 'panel', length: 6, height: 1.8, color: s ? 'brown' : 'natural', seed: 3 + s * 3 + i }))),
  ...row(3, (i) => lawn(`hedge-s${i}`, 'hedge', -8 + i * 8, 14.2, 0, { kind: 'beech', length: 8, height: 1.7, depth: 0.9, seed: 11 + i })),
  ...[[-6.4, 11], [8, 9]].map(([x, l], i) => lawn(`fence-${i}`, 'wooden_fence', x!, -10, 0, { kind: 'picket', length: l!, height: 1, color: 'white', seed: 4 + i })),
  lawn('birch', 'tree_birch', 0.9, 12.3, 40, { season: 'autumn', height: 8.5, variant: 2 }), lawn('oak-east', 'tree_oak', 9.0, 11.4, 200, { season: 'autumn', height: 7.5 }), lawn('oak', 'tree_oak', -10.2, -6.6, 90, { season: 'autumn', height: 8 }),
  lawn('hazel-1', 'tree_birch', 9.8, -7.4, 10, { season: 'autumn', height: 7, variant: 1 }),
  lawn('swings', 'swing_set', -8.2, 10.6, 28, { seats: 2, color: '#b4482f' }), lawn('picnic', 'picnic_table', 9.0, 7.0, 8, { kind: 'new', length: 1.8 }),
  lawn('car', 'car', 7.4, -13.2, 90, { body: 'hatch', paint: 'blue' }),
  lawn('house-north', 'whoop_neighbour', -5, -24.5, 180, { w: 11 }), lawn('house-north-2', 'whoop_neighbour', 11.5, -25, 186, { w: 9.5, wall: '#b9c4b6' }), lawn('house-west', 'whoop_neighbour', -26, 4, 90, { w: 10, wall: '#d9b48f' }),
  lawn('house-south', 'whoop_neighbour', 15.5, 22.5, 24, { w: 10.5, wall: '#e6d9c2' }),
];

/** Opening of the house as a gate, flown towards `heading`. */
const gap = (pos: Vec3, heading: number, size: [number, number]): GateDef => ({ pos, rot: [0, -heading, 0], size });
const mid = (a: readonly [number, number]): number => (a[0] + a[1]) / 2;
const door = (g: { a: readonly [number, number]; y: readonly [number, number] }, at: number, heading: number, y = 1.05): GateDef => {
  const size: [number, number] = [g.a[1] - g.a[0] - 0.12, 2], up = g.y[0] >= UP ? UP : 0;
  return gap(heading % 180 ? [at, up + y, mid(g.a)] : [mid(g.a), up + y, at], heading, size);
};
const TUNNEL = gap([3.5, 0.45, 1.45], 270, [0.9, 0.7]), KITCHEN = gap([0, 1.2, mid(GAP.kitchen.a)], 270, [2.1, 2.2]), HATCH = gap([mid(GAP.hatch.a), 1.44, -1], 0, [1.36, 0.76]);

const map: MapDef = {
  version: 1, id: 'whoop-house', name: L('Whoop House', 'Whoop Evi'), author: 'AIRMODE',
  blurb: L('Nobody is home and the batteries are full. Two floors, eight rooms and a garden door left open: through the bookshelf, up the stairs, out of the bedroom window.', 'Evde kimse yok, piller dolu. İki kat, sekiz oda ve açık kalmış bir bahçe kapısı: kitaplığın içinden geç, merdivenden tırman, yatak odasının penceresinden salona dal.'),
  category: 'indoor', scale: 'whoop', difficulty: 2, tags: ['whoop', 'indoor', 'house', 'gaps', 'autumn'],
  env: {
    sky: 'autumn', sky_rotation: -89, exposure: 1.35, fog: { density: 0.0012, height_falloff: 0.02 }, grade: { saturation: 1.05, contrast: 1.03, temperature: 0.04 }, bloom: 0.35,
    wind: { x: 0.5, z: 0.3, turbulence: 0.05, gust: 0.1 }, ambience: ['indoor', 'meadow'],
  },
  terrain: {
    size: 160, resolution: 257, horizon: 'forest', grass: { density: 0.5, height: 0.06 },
    ops: [{ op: 'flat', height: LAWN }, { op: 'path', points: [[-80, -13.6], [-30, -13.6], [30, -13.6], [80, -13.6]], width: 5, falloff: 1.2, smooth: 4, lower: 0.03 }],
    layers: [{ texture: 'leafy_grass', grass: 1, cover: 'lawn' }, { texture: 'leafy_grass', mask: 'noise', noise: 0.5, grass: 1, cover: 'lawn', tint: '#d8c98a' }, { texture: 'clean_asphalt', mask: 'path', noise: 0.1 }],
  },
  objects: [...house, ...gates, ...garden],
  scatter: [
    { items: [{ prefab: 'tree_birch', weight: 2, params: { season: 'autumn' } }, { prefab: 'tree_oak', weight: 2, params: { season: 'autumn' } }, { prefab: 'tree_spruce', weight: 2 }], count: 66, seed: 7, area: { shape: 'circle', x: 0, z: 0, r: 76 }, exclude: [{ x: 0, z: 2, r: 19 }, { x: -5, z: -23, r: 11 }, { x: 11, z: -24, r: 10 }, { x: -26, z: 4, r: 9 }, { x: 15, z: 23, r: 9 }, ...[-60, -45, -30, 30, 45, 60].map((x) => ({ x, z: -13.6, r: 9 }))], cluster: 0.35, scale: [0.8, 1.15], min_distance: 4 },
  ],
  spawns: [
    { pos: [-1.15, 0.45, 3.72], yaw: 52 }, { pos: [2.9, 0.03, -0.35], yaw: 200 }, { pos: [-0.6, UP + 0.03, -2.2], yaw: 90 }, { pos: [0.6, 0, 6.6], yaw: 0 },
  ],
  courses: [
    {
      id: 'ground', name: L('Ground Floor GP', 'Zemin Kat GP'), kind: 'whoop', laps: 3, drone: 'whoop-65', medals: { bronze: 52.5, silver: 39.5, gold: 32.7, author: 29.2 },
      gates: [HATCH, door(GAP.denDoor, -3, 90), { object: 'box-hall' }, door(GAP.workshopHall, 2.8, 90), door(GAP.workshopKitchen, -1, 180), gap([5.38, 1.15, 4.45], 180, [1, 2.1]), { object: 'arch-deck' }, gap([-3.94, 1.3, 4.45], 0, [1.1, 2.3])],
      line: [[-4.6, 1.3, -2.1], [4.7, 1.1, -2.1], [4.7, 0.9, 6.3], [-3.6, 0.8, 6.6], [-4.6, 1.5, 1.5]],
    },
    {
      id: 'stairs', name: L('Up the stairs', 'Merdiven turu'), kind: 'whoop', laps: 3, drone: 'whoop-65', medals: { bronze: 53, silver: 39.5, gold: 32.8, author: 29.3 },
      gates: [door(GAP.arch, -1, 0), gap([0, 2.35, STAIRS.z], 90, [0.84, 1.1]), door(GAP.bedroomDoor, -1, 180), gap([0, 4.56, mid(GAP.bedroomWindow.a)], 270, [1.9, 1.2]), { object: 'hoop-window' }],
      line: [[-2.35, 1.1, -3.1], [2.15, 3.95, -3.1], [1.3, 4.3, 1.4], [-2.9, 3.9, 1.5], [-4.6, 3.2, 1.6], [-5.0, 2.4, 2.7], [-4.1, 1.8, 3.6], [-1.0, 1.3, 2.4]],
    },
    {
      id: 'house', name: L('Round the house', 'Bütün ev'), kind: 'sprint', laps: 1, drone: 'whoop-75', medals: { bronze: 26, silver: 19.5, gold: 16.1, author: 14.4 },
      gates: [
        gap([mid(GAP.kidsWindow.a), 4.2, -1], 0, [1.5, 1.2]), door(GAP.kidsDoor, -3, 90), door(GAP.bathDoor, 2.8, 90), door(GAP.bathBedroom, -1, 180), gap([2.63, 4.12, 4.45], 180, [0.68, 1.8]), { object: 'hoop-garden' },
        gap([5.38, 1.15, 4.45], 0, [1, 2.1]), TUNNEL, KITCHEN, { object: 'hoop-living' }, HATCH, door(GAP.denDoor, -3, 90), { object: 'box-hall' },
      ],
      line: [[-3.2, 1.8, 2.7], [-5.0, 3.2, 1.6], [-4.6, 4.1, -2.3], [4.2, 4.1, -2.1], [3.6, 4.1, 2.2], [2.63, 4.3, 6.1], [2.75, 2.5, 8.2], [5.3, 1.1, 8.0], [5.1, 0.9, 2.6], [-1.6, 1.4, 1.5], [-5.45, 1.5, 1.2], [-4.6, 1.3, -2.1]],
    },
  ],
  spots: [
    { name: L('Paper lamps', 'Kâğıt lambalar'), pos: [-1.2, 2.6, 3.0], yaw: 58, pitch: 4 }, { name: L('Kitchen island', 'Mutfak adası'), pos: [1.7, 1.5, 0.2], yaw: 236, pitch: -14 },
    { name: L('Stairs', 'Merdiven'), pos: [-2.3, 1.3, -1.9], yaw: -42, pitch: 8 }, { name: L('Pilot den', 'Pilot odası'), pos: [-3.7, 1.5, -1.6], yaw: 34, pitch: -6 },
    { name: L('Children’s window', 'Çocuk odası penceresi'), pos: [-4.4, 4.35, -2.6], yaw: 168, pitch: -14 }, { name: L('Gallery', 'Galeri'), pos: [1.7, 4.4, -2.1], yaw: 104, pitch: -8 },
    { name: L('Balcony', 'Balkon'), pos: [3.4, 4.5, 5.5], yaw: 196, pitch: -16 }, { name: L('Swings', 'Salıncak'), pos: [-4.2, 1.4, 9.2], yaw: 120, pitch: -2 },
  ],
  bounds: { radius: 18, ceiling: 9.5 }, probe: { min: [-6.9, -0.3, -4.9], max: [6.9, 5.9, 4.9], cell: 0.25, baked: light }, drone: 'whoop-65',
  thumb: { pos: [-6.05, 2.3, -0.6], yaw: 223, pitch: 1.7, fov: 80 },
};
export default map;
