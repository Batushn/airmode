// Lisbon: the Baixa between its two hills on a clear Atlantic afternoon. Praça do Comércio opens to the Tagus, the arch leads into Rua Augusta,
// the iron lift climbs to the ruin of Carmo in the west, tram 28 climbs past the Sé to Alfama and the castle in the east.
// The drawing with its sources is in lisbon/plan.ts, everything built is in lisbon/monuments, houses, hills and river.
import { L } from '../core/i18n';
import type { CourseDef, GateDef, MapDef, ObjectDef, PrefabParams, Vec3 } from '../core/types';
import { paint, sculpt } from './lisbon/ground';
import { along, ARCH, CARMO, CARMO_Y, CASTLE, CASTLE_Y, EW, facing, G, ground, KING, lengthOf, LIFT, LUZIA, NS, open, over, QUAY, RES, ROAD, SE, seeded, SIZE, SQ, TRAM, tramY, WEST_X, WING } from './lisbon/plan';
import './lisbon/prefabs';
import './galata/prefabs';
import './konak/prefabs';

const fix = (id: string, prefab: string, pos: Vec3, yaw = 0, params?: PrefabParams): ObjectDef => ({ id, prefab, pos, rot: [0, yaw, 0], ...(params ? { params } : {}) });
const put = (id: string, prefab: string, x: number, z: number, yaw = 0, params?: PrefabParams, up = 0): ObjectDef => fix(id, prefab, over(x, z, up), yaw, params);
const r = seeded(1755);

// ───────── Praça do Comércio

const NW = SQ.z0, WX = SQ.x1, ARCH_HALF = 15.6;
const wingRow = (id: string, x: number, z: number, yaw: number, length: number, ends: string, seed: number): ObjectDef => fix(id, 'lx_row', [x, G, z], yaw, { length, depth: WING, floors: 2, arcade: true, ends, back: true, seed });
const square: ObjectDef[] = [
  fix('arch', 'lx_arch', [ARCH[0], G, ARCH[1]]),
  wingRow('n_w', -(ARCH_HALF + (79 - ARCH_HALF) / 2), NW, 0, 79 - ARCH_HALF, 'left', 1), wingRow('n_e', ARCH_HALF + (79 - ARCH_HALF) / 2, NW, 0, 79 - ARCH_HALF, 'right', 2),
  ...[0, 1, 2].map((i) => wingRow(`w${i}`, -WX, -34 + 27 + i * 54, 90, 54, i === 0 ? 'right' : 'none', 3 + i)),
  ...[0, 1, 2].map((i) => wingRow(`e${i}`, WX, -34 + 27 + i * 54, -90, 54, i === 0 ? 'left' : 'none', 6 + i)),
  fix('t_w', 'lx_torreao', [-WX - 13, G, 140]), fix('t_e', 'lx_torreao', [WX + 13, G, 140]),
  fix('king', 'lx_king', [KING[0], G, KING[1]]),
  fix('cais', 'lx_cais', [0, G, QUAY]),
  fix('praca', 'lx_praca', [0, 0, 0]), fix('stains', 'lx_stains', [0, 0, 0]),
  ...Array.from({ length: 21 }, (_, i) => { const x = -400 + i * 40; return fix(`shore${i}`, 'lx_shore', [x, 0, 0], 0, { length: 40, kind: x === 0 ? 'crossing' : Math.abs(x) <= 120 ? 'square' : 'plain' }); }),
  ...Array.from({ length: 16 }, (_, i) => fix(`quay${i}`, 'lx_quay', [-450 + i * 60, G, QUAY])),
  // Lamps along the arcades and the promenade, benches by the river
  ...[-70, -40, 40, 70].flatMap((x, i) => [put(`ln${i}`, 'gl_lantern', x, NW + 6, 0, { height: 5.2, arms: 3 }), put(`ls${i}`, 'gl_lantern', x, 172, 0, { height: 5.2, arms: 2 })]),
  ...[-60, -30, 30, 60].flatMap((z, i) => [put(`lw${i}`, 'gl_lantern', -WX + 6, z + 60, 0, { height: 5.2, arms: 3 }), put(`le${i}`, 'gl_lantern', WX - 6, z + 60, 0, { height: 5.2, arms: 3 })]),
  ...[-120, -90, -60, 60, 90, 120].map((x, i) => put(`qb${i}`, 'bench', x, 174, 0, { kind: 'park' })),
  // Traffic on the shore road
  // Driving on the right: westbound in the two lanes by the square, eastbound in the two by the river
  fix('flow1', 'lx_traffic', [400, G + 0.02, ROAD.z0 + 1.75], 90, { length: 800, count: 9, speed: 8.5, seed: 5, buses: 0.1 }), fix('flow2', 'lx_traffic', [400, G + 0.02, ROAD.z0 + 5.25], 90, { length: 800, count: 8, speed: 10, seed: 6, buses: 0.06 }),
  fix('flow3', 'lx_traffic', [-400, G + 0.02, ROAD.z1 - 5.25], -90, { length: 800, count: 8, speed: 10, seed: 7, buses: 0.06 }), fix('flow4', 'lx_traffic', [-400, G + 0.02, ROAD.z1 - 1.75], -90, { length: 800, count: 9, speed: 8.5, seed: 9, buses: 0.1 }),
];

// People on the square, in Rua Augusta and along the river
const people: ObjectDef[] = [
  ...Array.from({ length: 46 }, (_, i) => { const x = -80 + r() * 160, z = -4 + r() * 150; return Math.hypot(x - KING[0], z - KING[1]) < 12 ? null : put(`p${i}`, 'kk_person', x, z, r() * 360, { look: i % 32, pose: i % 4 === 0 ? 'stand' : i % 7 === 0 ? 'phone' : 'walk' }); }).filter((o): o is ObjectDef => !!o),
  ...Array.from({ length: 40 }, (_, i) => put(`a${i}`, 'kk_person', (r() - 0.5) * 9, -40 - r() * 330, r() < 0.5 ? 0 : 180, { look: (i * 7) % 32, pose: i % 5 === 0 ? 'stand' : 'walk' })),
  ...Array.from({ length: 16 }, (_, i) => put(`q${i}`, 'kk_person', -150 + r() * 300, 168 + r() * 8, r() * 360, { look: (i * 11) % 32, pose: i % 3 ? 'walk' : 'stand' })),
  ...Array.from({ length: 8 }, (_, i) => put(`c${i}`, 'gl_cafe', i % 2 ? 3.6 : -3.6, -70 - i * 44, i % 2 ? -90 : 90, { tables: 3, seed: 1 + i })),
];

// ───────── The Baixa: blocks between the streets, two rows each, back to back

const baixa: ObjectDef[] = [];
{
  const xs = NS.map((s) => [s.x - s.half, s.x + s.half] as const), zs = EW.map((s) => [s.z - s.half, s.z + s.half] as const);
  const cols: [number, number][] = [[WEST_X, xs[0]![0]], ...xs.slice(0, -1).map((a, i): [number, number] => [a[1], xs[i + 1]![0]])];
  const rows: [number, number][] = zs.slice(0, -1).map((a, i): [number, number] => [zs[i + 1]![1], a[0]]).concat([[zs.at(-1)![0] - 50, zs.at(-1)![0]]]);
  let k = 0;
  for (const [x0, x1] of cols) for (const [z0, z1] of rows) {
    const len = z1 - z0, half = (x1 - x0) / 2, zc = (z0 + z1) / 2, floors = (k * 7) % 5 === 1 ? 3 : 4, y = Math.min(ground(x0, zc), ground(x1, zc)) - 0.05;
    if (Math.hypot((x0 + x1) / 2, zc) > 520) continue;
    baixa.push(fix(`b${k}w`, 'lx_row', [x0, y, zc], -90, { length: Math.round(len * 2) / 2, depth: half, floors, seed: 1 + (k % 8) }));
    baixa.push(fix(`b${k}e`, 'lx_row', [x1, y, zc], 90, { length: Math.round(len * 2) / 2, depth: half, floors: floors === 3 ? 4 : (k % 3 ? 4 : 3), seed: 1 + ((k + 3) % 8) }));
    k++;
  }
  // Houses at the foot of the west hill, backed against it
  // Against the scarp of Carmo the rows stand a storey taller and shoulder to shoulder, so that no bare rock shows over them; the two under the
  // line from the lift bridge up to Carmo keep their height and the gap between them
  for (let i = 0; i < 9; i++) { const z = -444 + i * 48, tall = [0, 3, 4, 5, 6].includes(i); baixa.push(fix(`f${i}`, 'lx_row', [-150, ground(-150, z) - 0.05, z], 90, { length: tall ? 48 : 44, depth: 9, floors: tall ? 6 : 5, ends: 'none', seed: 1 + (i % 8) })); }
}

// ───────── Hills: Chiado and Carmo to the west, Alfama to the east

const hills: ObjectDef[] = [];
{
  const add = (x: number, z: number, i: number, west: boolean): void => {
    const e = 1.6, gx = ground(x + e, z) - ground(x - e, z), gz = ground(x, z + e) - ground(x, z - e), steep = Math.hypot(gx, gz);
    let yaw = steep > 0.12 ? Math.atan2(-gx, -gz) * 180 / Math.PI : west ? 90 : 0; yaw = Math.round(yaw / 15) * 15;
    const q = r(), w = west ? [12, 13.5, 15][i % 3]! : [9.5, 11, 12.5][i % 3]!, floors = west ? 4 + (q < 0.4 ? 1 : 0) : 3 + (q < 0.35 ? 1 : 0);
    hills.push(fix(`h${hills.length}`, 'lx_house', [x, ground(x, z) + 0.1, z], yaw, { width: w, depth: west ? 13 : 10, floors, look: 1 + Math.floor(((q * 7.31) % 1) * 12), roof: r() < 0.86 ? 'tile' : 'terrace', seed: 1 + (i % 2) }));
  };
  let i = 0;
  for (let z = -496; z < 160; z += 14) for (let x = 132 + ((z / 14) % 2 ? 7 : 0); x < 470; x += 15) {
    const px = x + (r() - 0.5) * 3, pz = z + (r() - 0.5) * 3;
    if (Math.hypot(px, pz + 60) > 500 || open(px, pz, 5) || (pz > -50 && px < 150) || (pz < -40 && px < 134)) continue;
    add(px, pz, i++, false);
  }
  // Closing the north end of the Baixa, up the slope towards Rossio
  for (let z = -497; z < -458; z += 13) for (let x = -146 + ((z / 13) % 2 ? 6 : 0); x < 128; x += 14) add(x + (r() - 0.5) * 2, z + (r() - 0.5) * 2, i++, false);
  for (let z = -496; z < 140; z += 17) for (let x = -470; x < -158; x += 17) {
    const px = x + (r() - 0.5) * 3, pz = z + (r() - 0.5) * 3;
    if (Math.hypot(px, pz + 60) > 500 || open(px, pz, 6) || (pz > -50 && px > -150)) continue;
    add(px, pz, i++, true);
  }
}

// Houses line the street of the tram where it is cut into the hill, so that it runs between fronts and not between banks of masonry.
// They stand back 6 m from the rails (the race gates of the tram course are 10 m wide) and keep clear of the gates themselves.
const tramStreet: ObjectDef[] = [];
{
  const L = lengthOf(TRAM), start = lengthOf(TRAM.slice(0, 5)), gates: [number, number][] = [[127, -205], [149.5, -190], [200, -149], [LUZIA.x, LUZIA.z]];
  const taken = hills.map((o) => [o.pos[0], o.pos[2]] as const);
  let k = 0;
  for (let s = start; s < L - 6; s += 12.5) for (const e of [-1, 1]) {
    const { p, dir } = along(TRAM, s), nx = -dir[1] * e, nz = dir[0] * e, y = tramY(s), x = p[0] + nx * 6, z = p[1] + nz * 6, cx = x + nx * 5, cz = z + nz * 5;
    // Not past the Sé on the way up to Santa Luzia: the quick line of the course cuts over the roofs there
    if (x < 126 || x > 190 || (cx > 132 && cx < SE.x + SE.len + 8 && cz > -222 && cz < -156) || Math.abs(cx - CASTLE[0]) < 66 && Math.abs(cz - CASTLE[1]) < 52 || Math.abs(cx - LUZIA.x) < 20 && Math.abs(cz - LUZIA.z) < 16) continue;
    if (gates.some(([gx, gz]) => Math.hypot(gx - x, gz - z) < 13) || taken.some(([hx, hz]) => Math.hypot(hx - cx, hz - cz) < 10)) continue;
    // The ground behind the front may fall away by no more than the foundation
    if (Math.min(ground(cx, cz), ground(x, z), ground(cx + nx * 4, cz + nz * 4)) < y - 6) continue;
    taken.push([cx, cz]);
    tramStreet.push(fix(`ts${k}`, 'lx_house', [x, y + 0.02, z], facing(nx, nz), { width: 11.5, depth: 9, floors: 3 + (k % 3 === 1 ? 1 : 0), look: 1 + ((k * 5) % 12), roof: k % 7 === 3 ? 'terrace' : 'tile', seed: 1 + (k % 2) }));
    k++;
  }
}

// Chiado and Carmo are built to the edge: a row of houses stands on the brink of the west hill, its foundations down the retaining wall, and
// houses close Largo do Carmo to the west and the yard south of the church. The course climbs from the lift to Carmo between z -405 and -335.
const carmoHill: ObjectDef[] = [];
{
  let k = 0;
  const house = (x: number, z: number, yaw: number, floors: number): void => { carmoHill.push(fix(`ch${k}`, 'lx_house', [x, ground(x, z) + 0.05, z], yaw, { width: 11.5, depth: 10, floors, look: 1 + ((k * 7 + 3) % 12), roof: k % 5 === 2 ? 'terrace' : 'tile', seed: 1 + (k % 2) })); k++; };
  for (let z = -478; z < -160; z += 12.5) if (z < -405 || z > -335) house(-156.5, z, 90, 3 + (k % 3 === 0 ? 1 : 0));
  for (const x of [-232, -219, -206, -193, -180]) house(x, -344, 180, 3);
  for (const z of [-404, -390, -376, -362, -348]) house(-287, z, 90, 3);
}
const keep = (o: ObjectDef): boolean => !carmoHill.some((c) => Math.hypot(c.pos[0] - o.pos[0], c.pos[2] - o.pos[2]) < 12);

// ───────── Landmarks on the hills, the tram, the river

const liftBase = ground(LIFT.x, LIFT.z), deck = CARMO_Y + 0.35 - liftBase;
const castleTrees: [number, number, number][] = [[-14, 10, 13], [6, -6, 12], [18, 12, 14], [-30, -4, 11], [30, -10, 12], [-2, 22, 10], [24, -24, 11]];
const sights: ObjectDef[] = [
  fix('lift', 'lx_lift', [LIFT.x, liftBase, LIFT.z], 0, { deck: Math.round(deck * 10) / 10, bridge: 26 }),
  fix('carmo', 'lx_carmo', [CARMO.x0, CARMO_Y, CARMO.z], -90),
  // Largo do Carmo: a small square of trees before the west front
  ...[[-252, -360], [-262, -384], [-270, -364], [-256, -392], [-276, -380]].map(([x, z], i) => fix(`largo${i}`, 'tree_redpine', [x!, CARMO_Y - 0.05, z!], i * 77, { variant: 1 + (i % 3), height: 8 + (i % 2) * 2 })),
  fix('se', 'lx_se', [SE.x, SE.y, SE.z], -90),
  fix('castle', 'lx_castle', [CASTLE[0], CASTLE_Y, CASTLE[1]]),
  ...castleTrees.map(([x, z, h], i) => fix(`pine${i}`, 'tree_redpine', [CASTLE[0] + x, CASTLE_Y - 0.1, CASTLE[1] + z], i * 61, { height: h, variant: 1 + (i % 3) })),
  fix('luzia', 'lx_luzia', over(LUZIA.x, LUZIA.z, 0.4), -17),
  fix('tram', 'lx_tram', [0, 0, 0], 0, { cars: 2, speed: 5.5 }),
  // The block in the loop of the tram between Rua da Madalena and the Sé, where Santo António stands
  ...[-178, -191, -204, -217].map((z, i) => fix(`loop${i}`, 'lx_house', [135.5, ground(135.5, z) + 0.1, z], -90, { width: 12, depth: 7.5, floors: 3 + (i % 2), look: 2 + i * 3, seed: 1 + (i % 2) })),
  fix('far', 'lx_far', [0, 0, 0]), fix('calcada', 'lx_calcada', [0, 0, 0]),
  // The bank north-west of the Sé, from the tram street up to the houses on the ridge: four terraces of gardens and a stair
  fix('bank', 'lx_terraces', [124.5, ground(124.5, -150) - 0.3, -150], -90, { length: 28, width: 20, rise: 15, steps: 4, stair: true }),
  fix('bank_low', 'lx_terraces', [126, ground(126, -168) - 0.3, -168], -90, { length: 7, width: 12, rise: 11.5, steps: 3, stair: false }),
  ...[[-161, 1, 'bush_flower'], [-157, 1, 'bush_a'], [-142, 1, 'bush_dry'], [-139, 1, 'bush_flower'], [-160, 2, 'tree_olive'], [-141, 2, 'bush_a'], [-145, 2, 'bush_flower'], [-158, 3, 'bush_dry'], [-155, 3, 'tree_cypress'], [-138, 3, 'tree_olive'], [-162, 4, 'bush_a'], [-144, 4, 'tree_olive']].map(([z, t, kind], i) => { const x = 124.5 + (t as number) * 5 - 2.2; return fix(`garden${i}`, kind as string, [x, ground(124.5, -150) - 0.3 + (t as number) * 3.75 - 0.05, z as number], i * 47, kind === 'tree_olive' ? { height: 4 + (i % 3), variant: 1 + (i % 4) } : kind === 'tree_cypress' ? { height: 7, variant: 1 } : { variant: 1 + (i % 3) }); }),
  fix('ferry1', 'lx_ferry', [140, 0, 640], 0, { circle: 360, seed: 1 }), fix('ferry2', 'lx_ferry', [-240, 0, 600], 0, { circle: 380, seed: 4 }), fix('ferry3', 'lx_ferry', [330, 0, 214], 90, { seed: 2 }),
  fix('sail1', 'sailing_boat', [-140, 0, 300], 60, { length: 11, sails: 'up' }), fix('sail2', 'sailing_boat', [90, 0, 420], 130, { length: 13, sails: 'up', color: 'navy' }), fix('sail3', 'sailing_boat', [-330, 0, 470], 20, { length: 9, sails: 'up' }),
  fix('gulls1', 'kk_flock', [0, 0, 200], 0, { count: 14, radius: 40, height: 14, speed: 8, gulls: true, seed: 6 }), fix('gulls2', 'kk_flock', [KING[0], G, KING[1]], 0, { count: 10, radius: 28, height: 22, speed: 7, gulls: true, seed: 7 }), fix('gulls3', 'kk_flock', [CASTLE[0], CASTLE_Y, CASTLE[1]], 0, { count: 8, radius: 50, height: 30, speed: 8, gulls: true, seed: 8 }),
  fix('pigeons', 'kk_pigeons', [-20, G, 60], 0, { count: 40, radius: 6, seed: 3 }),
];

// ───────── Courses: checkpoints in the air, no gear on the monuments

const gy = (x: number, z: number, up: number): number => ground(x, z) + up;
const cp = (x: number, y: number, z: number, dx: number, dz: number, w: number, h: number, more: Partial<GateDef> = {}): GateDef => ({ pos: [x, y, z], rot: [0, facing(dx, dz), 0], size: [w, h], kind: 'checkpoint', ...more });
const praca: CourseDef = {
  id: 'praca', name: L('Praça circuit', 'Praça turu'), kind: 'race', laps: 2, drone: 'race-5', medals: { bronze: 86.5, silver: 65, gold: 53.6, author: 47.8 },
  gates: [
    cp(0, G + 4, 34, 0, -1, 10, 6), { object: 'arch' }, cp(0, G + 3, -122, 0, -1, 9, 5), cp(28, G + 3.5, -160, 1, 0, 9, 5), cp(84, G + 3.5, -128, 0, 1, 8, 5), cp(84, G + 3.5, -24, 0, 1, 8, 5),
    cp(50, G + 4, 118, -1, 0.4, 12, 6), cp(0, G + 5, 170, -1, 0, 12, 6), cp(-52, G + 4, 112, 0.6, -1, 12, 6),
  ],
};
const elevado: CourseDef = {
  id: 'carmo', name: L('Up to Carmo', 'Carmo’ya tırmanış'), kind: 'sprint', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 62.5, silver: 47, gold: 38.9, author: 34.8 },
  gates: [
    cp(0, gy(0, 40, 4), 40, 0, -1, 10, 6), { object: 'arch' }, cp(0, gy(0, -100, 3.5), -100, 0, -1, 8, 5), cp(0, gy(0, -138, 3.8), -138, 0, -1, 8, 5), cp(-4, gy(-4, -160, 4), -160, -1, -0.7, 9, 6), cp(-40, gy(-40, -160, 3.6), -160, -1, 0, 8, 5), cp(-100, gy(-100, -160, 3.6), -160, -1, 0, 8, 5),
    cp(-137, gy(-137, -205, 5), -205, 0, -1, 10, 7), cp(-142, gy(-142, -290, 8), -290, 0, -1, 10, 8), cp(-143, liftBase + deck - 9, LIFT.z, 0, -1, 8, 9),
    cp(-170, CARMO_Y + 13, -396, -1, -0.15, 10, 8), cp(-266, CARMO_Y + 22, -392, -1, 0.6, 12, 9), cp(-272, CARMO_Y + 29, -368, 1, 0, 12, 9),
    cp(-218, CARMO_Y + 9, -372, 1, 0, 8, 7), cp(-202, CARMO_Y + 9, -372, 1, 0, 8, 7), cp(-182, CARMO_Y + 28, -372, 1, 0, 14, 10, { kind: 'finish' }),
  ],
};
const elec: CourseDef = {
  id: 'tram28', name: L('Tram 28 to the river', '28’le nehre'), kind: 'sprint', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 75, silver: 56.5, gold: 46.5, author: 41.6 },
  gates: [
    cp(-40, gy(-40, -160, 4.5), -160, 1, 0, 8, 5), cp(70, gy(70, -160, 4.5), -160, 1, 0, 8, 5), cp(127, 18, -205, 0, -1, 9, 7), cp(149.5, SE.y + 5, -190, 0, 1, 9, 7), cp(200, ground(200, -149) + 5, -149, 1, 0, 10, 7),
    cp(LUZIA.x, ground(LUZIA.x, LUZIA.z) + 9, LUZIA.z, 1, -0.3, 14, 8), cp(CASTLE[0], CASTLE_Y + 26, CASTLE[1] + 40, 0, -1, 16, 9), cp(CASTLE[0] - 62, CASTLE_Y + 22, CASTLE[1], -1, 0.3, 16, 9),
    cp(185, ground(185, -60) + 18, -60, 0, 1, 18, 10), cp(110, G + 5, 196, -1, 0, 14, 7), cp(40, G + 1.5, 198, -1, 0, 12, 5), { pos: [0, G - 1, QUAY + 9.6], rot: [0, 0, 0], size: [12, 4.5], kind: 'finish' },
  ],
};

const map: MapDef = {
  version: 1, id: 'lisbon', name: L('Lisbon', 'Lizbon'), author: 'AIRMODE',
  blurb: L('A clear Atlantic afternoon over the Baixa. Fly the arch into Rua Augusta, under the bridge of the iron lift to the roofless church of Carmo, chase tram 28 past the Sé up to the castle and dive back to the river between the columns. The whole quarter was rebuilt to one plan after the earthquake of 1755, the first in Europe with houses braced against the next one.', 'Baixa’nın üstünde berrak bir Atlantik öğleden sonrası. Kemerden Rua Augusta’ya gir, demir asansörün köprüsünün altından tavanı olmayan Carmo kilisesine geç, 28 numaralı tramvayı Sé’nin önünden kaleye kadar kovala, sütunların arasından nehre dal. 1755 depreminden sonra bütün semt tek bir planla yeniden kuruldu; evleri bir sonraki depreme karşı ahşap iskeletle güçlendirilen ilk semt Avrupa’da burasıydı.'),
  category: 'freestyle', scale: 'large', difficulty: 4, tags: ['world', 'city', 'landmark', 'river', 'gaps', 'dive', 'race'], drone: 'vanta-5-freestyle',
  env: {
    // Spring, about half past three: the sun in the south-west over the river, a light breeze up from the water
    sky: 'summer_field', sky_rotation: -104, exposure: -0.05, fog: { density: 0.00042, height_falloff: 0.004, max_opacity: 0.85 }, grade: { temperature: -0.06, saturation: 1.08, contrast: 1.1 },
    wind: { x: -0.8, z: -2.6, turbulence: 0.16, gust: 0.25 }, temperature_c: 22, ambience: ['city', 'sea', 'crowd'],
  },
  terrain: {
    size: SIZE, resolution: RES, horizon: 'city', old_town: true, skyline: false, dense_town: true, country: 'dry',
    ops: [{ op: 'flat', height: 40 }, { op: 'coast', angle: 180, offset: QUAY, width: 10, depth: 8, cliff: 0 }, { op: 'mask_rect', x: 0, z: 0, hx: SIZE / 2, hz: SIZE / 2, falloff: 0.01, target: 0 }],
    sculpt: sculpt(), paint: paint(),
    layers: [
      { texture: 'cobblestone_floor_04', material: 'rock', grass: 0, albedo: '#9d978b' },
      // Limestone of the square a little darker than new stone, worn and damp in places (the relaid patches are slabs of lx_praca)
      { texture: 'concrete_pavers', mask: 'paint0', noise: 0, material: 'concrete', grass: 0, albedo: '#ada594' },
      { texture: 'concrete_pavers', mask: 'paint2', noise: 0.3, material: 'concrete', grass: 0, albedo: '#958c7b', roughness: 0.85 },
      { texture: 'clean_asphalt', mask: 'paint1', noise: 0, material: 'asphalt', grass: 0 },
      // Banks of the hills: scrub and dry grass on the rock, the steepest faces walled in old masonry
      { texture: 'rock_wall_08', slope: [24, 32, 90, 91], noise: 0.35, scale: 4, albedo: '#857a69', material: 'rock', grass: 0.55, cover: 'heath' },
      { texture: 'castle_brick_07', slope: [40, 48, 90, 91], noise: 0.15, scale: 3, albedo: '#a29884', material: 'rock' },
    ],
  },
  water: { y: 0, kind: 'sea', wave: 0.3, clarity: 2.2, color: '#24525f' },
  objects: [...square, ...people, ...baixa, ...hills.filter(keep), ...tramStreet, ...carmoHill, ...sights],
  scatter: [],
  spawns: [
    { pos: [14, 0.05, 101], yaw: facing(-0.2, -1), snap: true },
    { pos: [0, G + 30.85, ARCH[1] - 9], yaw: facing(0, 1), snap: false },
    { pos: [-100, 0.05, -163.5], yaw: facing(1, 0), snap: true },
    { pos: [-200, 0.05, -338], yaw: facing(1, 0.1), snap: true },
  ],
  courses: [praca, elevado, elec],
  spots: [
    { name: L('Rua Augusta Arch', 'Rua Augusta Takı'), pos: [0, G + 14, 40], yaw: facing(0, -1), pitch: 8 },
    { name: L('King José I', 'Kral I. José'), pos: [16, G + 10, 100], yaw: facing(-16, -20), pitch: -6 },
    { name: L('Cais das Colunas', 'Cais das Colunas'), pos: [0, G + 1.5, QUAY + 26], yaw: facing(0, -1), pitch: 4 },
    { name: L('Rua Augusta', 'Rua Augusta'), pos: [0, G + 3, -60], yaw: facing(0, -1), pitch: 0 },
    { name: L('Under the lift bridge', 'Asansör köprüsünün altı'), pos: [-146, liftBase + 14, LIFT.z + 22], yaw: facing(0, -1), pitch: 18 },
    { name: L('Carmo nave', 'Carmo’nun nefi'), pos: [CARMO.x0 + 8, CARMO_Y + 7, CARMO.z], yaw: facing(1, 0), pitch: 10 },
    { name: L('Tram at the Sé', 'Sé önünde tramvay'), pos: [128, SE.y + 6, -176], yaw: facing(1, -0.4), pitch: 4 },
    { name: L('Castle walls', 'Kale surları'), pos: [CASTLE[0], CASTLE_Y + 22, CASTLE[1] + 70], yaw: facing(0, -1), pitch: -10 },
  ],
  bounds: { radius: 480, ceiling: 170 },
  probe: { min: [-122, 0, -420], max: [124, 36, 182], cell: 7 },
  thumb: { pos: [52, 38, 232], yaw: facing(-52, -250), pitch: -5, fov: 60 },
};
export default map;
