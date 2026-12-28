// Strasbourg: the Grande Île on a late afternoon in December. The cathedral with its single spire of 142 m, Rue Mercière under the garlands, the Ill
// with its low bridges, Petite France, the Ponts Couverts and the Barrage Vauban. The drawing with its sources is in strasbourg/plan.ts.
import { L } from '../core/i18n';
import type { CourseDef, GateDef, MapDef, ObjectDef, PrefabParams, Vec3 } from '../core/types';
import { OCTAGON } from './strasbourg/cathedral';
import { paint, sculpt } from './strasbourg/ground';
import { BARRAGE, BASIN, BRIDGES, facing, FX, G, ground, KAMMERZELL, layout, LOCK, onPlot, over, RES, ROHAN, seeded, SIZE, SWING, TOWERS, TREE, WATER, WATERFRONT, wet, type XZ } from './strasbourg/plan';
import './strasbourg/prefabs';
import './galata/prefabs';
import './konak/prefabs';

const fix = (id: string, prefab: string, pos: Vec3, yaw = 0, params?: PrefabParams): ObjectDef => ({ id, prefab, pos, rot: [0, yaw, 0], ...(params ? { params } : {}) });
const put = (id: string, prefab: string, x: number, z: number, yaw = 0, params?: PrefabParams, up = 0): ObjectDef => fix(id, prefab, over([x, z], up), yaw, params);
const round = (v: number, s: number): number => Math.round(v / s) * s;
/** Middle line of the Ill at x. */
const ill = (x: number): number => { const p = WATER.find((w) => w.id === 'ill')!.pts; for (let i = 0; i + 1 < p.length; i++) { const [a, b] = [p[i]!, p[i + 1]!]; if (x >= a[0] && x <= b[0]) return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); } return 150; };

// ───────── houses

const { lots, rows } = layout(), r = seeded(1439);
const SHOPS = new Set(['merciere', 'grandrue', 'arcades', 'hallebardes', 'parvis-w', 'parvis-w2', 'parvis-s', 'gutenberg', 'kleber', 'north', 'maroquin']);
const houses: ObjectDef[] = lots.map((l, i) => {
  const pf = l.water || ['bain', 'pf-s', 'c1', 'c2', 'c3'].includes(l.street), main = ['merciere', 'parvis-w', 'parvis-w2', 'parvis-s', 'parvis-n'].includes(l.street), k = Math.floor(r() * 10), q = r();
  const floors = main ? 4 + Math.round(q) : pf ? 3 + Math.round(q) : 3 + Math.floor(q * 2.4);
  return fix(`h${i}`, 'sx_house', [l.x, G, l.z], l.yaw, {
    width: round(l.w, 0.5), depth: l.d, floors, paint: 1 + k, roof: (pf ? q < 0.7 : q < 0.42) ? 'gable' : 'eaves', shop: !l.water && (SHOPS.has(l.street) ? i % 5 !== 3 : i % 4 === 0), stone: k % 3 !== 0,
    loft: pf && l.water && q > 0.45, water: l.water, xmas: !l.water && (SHOPS.has(l.street) || pf), lit: 0.35, snow: k % 2 ? 0.8 : 0.5, seed: 1 + (i % 3),
  });
});
const town: ObjectDef[] = rows.map((l, i) => fix(`r${i}`, 'sx_row', [l.x, G, l.z], l.yaw, { length: round(l.w, 0.5), depth: l.d, seed: 1 + (i % 6) }));

// ───────── the cathedral and its squares

const [ox, oy, oz] = OCTAGON;
const landmark: ObjectDef[] = [
  fix('front', 'sx_front', [FX, G, 0]), fix('spire', 'sx_spire', [FX + ox, G + oy, oz]), fix('church', 'sx_church', [FX, G, 0]),
  fix('kammerzell', 'sx_house', [KAMMERZELL.x, G, KAMMERZELL.z], 0, { width: KAMMERZELL.w, depth: KAMMERZELL.d, floors: 4, paint: 6, roof: 'eaves', style: 'kammerzell', shop: true, stone: true, lit: 0.6, seed: 2 }),
  fix('musee1', 'sx_house', [118.5, G, 46], 90, { width: 10, depth: 13, floors: 3, paint: 6, roof: 'gable', style: 'stone', shop: false, lit: 0.3, seed: 1 }), fix('musee2', 'sx_house', [118.5, G, 56], 90, { width: 9.5, depth: 13, floors: 3, paint: 6, roof: 'gable', style: 'stone', shop: false, lit: 0.3, seed: 3 }),
  fix('rohan', 'sx_rohan', [(ROHAN.x0 + ROHAN.x1) / 2, G, ROHAN.z1]),
  // Christmas market on the square: huts along the north side and the south side, the front stays free
  ...Array.from({ length: 7 }, (_, i) => fix(`hut_n${i}`, 'sx_chalet', [60 + i * 4.6, G, -32], 0, { seed: 1 + (i % 3) })), ...Array.from({ length: 6 }, (_, i) => fix(`hut_s${i}`, 'sx_chalet', [62 + i * 4.6, G, 33], 180, { seed: 2 + (i % 3) })),
  ...Array.from({ length: 6 }, (_, i) => fix(`hut_c${i}`, 'sx_chalet', [126 + i * 9, G, 52], 180, { seed: 1 + (i % 3) })),
  ...([[58, -22], [58, 22], [96, -38], [96, 38], [118, 36], [160, 36], [200, 36]] as const).map(([x, z], i) => put(`lamp${i}`, 'gl_lantern', x, z, 0, { height: 4.6, arms: 2 })),
  // Place Kléber: the great tree with its lights, huts around it
  put('xtree', 'tree_spruce', TREE[0], TREE[1], 20, { height: 28, snow: true }), put('xlights', 'sx_treelights', TREE[0], TREE[1], 0, { height: 28 }),
  ...Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return put(`hut_k${i}`, 'sx_chalet', TREE[0] + Math.sin(a) * 26, TREE[1] + Math.cos(a) * 20, (a * 180) / Math.PI, { seed: 1 + (i % 3) }); }),
  put('gutenberg', 'statue', -43, -2, 90, { figure: 'obelisk', height: 2.4 }),
];

// ───────── garlands over the lanes

const across = (id: string, x: number, z: number, yaw: number, length: number, up: number, stars = 3): ObjectDef => fix(id, 'sx_garland', over([x, z], up), yaw, { length, sag: 0.5, stars });
const lights: ObjectDef[] = [
  ...Array.from({ length: 8 }, (_, i) => across(`gm${i}`, -14 + i * 9.4, 0, 90, 11.6, 8.6 + (i % 2) * 0.5, 3)),
  ...Array.from({ length: 6 }, (_, i) => { const t = (i + 0.5) / 6, x = -64 + t * (-150 + 64), z = 10 + t * (99 - 10); return across(`gg${i}`, x, z, facing(-86, 89), 9.6, 8.2, 2); }),
  ...Array.from({ length: 7 }, (_, i) => across(`ga${i}`, -40, -36 - i * 11, 0, 10.6, 8.4, 2)),
  ...Array.from({ length: 6 }, (_, i) => across(`gh${i}`, 40 - i * 13, -43, 90, 8.6, 8.2, 2)),
  ...Array.from({ length: 5 }, (_, i) => across(`gb${i}`, -230 + i * 22, 104.5, 90, 8.6, 7.6, 2)), 
];

// ───────── the Ill, Petite France, Ponts Couverts, Barrage Vauban

const water: ObjectDef[] = [
  ...BRIDGES.map((x, i) => fix(`br${i}`, 'sx_bridge', [x, 0, ill(x)], 90, { length: 44, width: 11, arches: 3, headroom: 3 })),
  ...TOWERS.map(([x, z], i) => fix(`pct${i}`, 'sx_pctower', [x, G, z], i * 7, { height: [21, 19.5, 20.5][i]!, seed: i + 1 })),
  ...([[-250, 116, 'c1'], [-250, 148, 'c2'], [-250, 180, 'c3']] as const).map(([x, z, c], i) => fix(`pcb${i}`, 'sx_bridge', [x, 0, z], 90, { length: c === 'c2' ? 16 : 15, width: 6, arches: 1, headroom: 3.2 })),
  fix('barrage', 'sx_barrage', [BARRAGE.x, 0, (BARRAGE.z0 + BARRAGE.z1) / 2], 90),
  fix('lock', 'sx_lock', [(LOCK.x0 + LOCK.x1) / 2, 0, LOCK.z], 0, { length: LOCK.x1 - LOCK.x0, width: LOCK.half * 2 }), fix('swing', 'sx_swing', [SWING[0], 0, SWING[1]], 0, { length: 17 }),
  fix('boat1', 'sx_boat', [162, 0, ill(162) - 12], 0, { length: 24, seed: 1 }), fix('boat2', 'sx_boat', [-40, 0, ill(-40) + 10], 180, { length: 22, seed: 2 }), fix('boat3', 'sx_boat', [-286, 0, 196], 90, { length: 24, seed: 1 }),
  // Bare lindens along the quays
  ...Array.from({ length: 34 }, (_, i) => { const x = -96 + i * 14.5; return { x, z: x < 214 ? 119.5 : ill(x) - 24 }; }).filter(({ x }) => BRIDGES.every((b) => Math.abs(x - b) > 9) && (x < ROHAN.x0 - 4 || x > ROHAN.x1 + 4) && Math.abs(x - 226) > 5 /* room for the quay start */).map(({ x, z }, i) => put(`qt${i}`, 'tree_linden', x, z, i * 47, { height: 11 + (i % 3), season: 'winter', variant: 1 + (i % 3) })),
  ...Array.from({ length: 30 }, (_, i) => { const x = -96 + i * 15; return { x, z: ill(x) + 26 }; }).filter(({ x }) => BRIDGES.every((b) => Math.abs(x - b) > 9)).map(({ x, z }, i) => put(`qs${i}`, 'tree_linden', x, z, i * 31, { height: 10 + (i % 3), season: 'winter', variant: 1 + ((i + 1) % 3) })),
  ...Array.from({ length: 9 }, (_, i) => put(`qw${i}`, 'tree_linden', -360 + (i % 3) * 22, 96 - Math.floor(i / 3) * 14, i * 53, { height: 13, season: 'winter', variant: 1 + (i % 3) })),
  ...[-60, -20, 60, 140].map((x, i) => put(`ql${i}`, 'gl_lantern', x, 121.5, 0, { height: 4.4, arms: 1 })),
];

// ───────── quay walls: wherever the edge of the ground meets the water and no house stands in it, a vertical wall of stone

const waterLots = lots.filter((l) => l.water);
const quays: ObjectDef[] = (() => {
  const out: ObjectDef[] = [], edges: { pts: XZ[]; half: number }[] = [...WATER, { pts: [[BASIN.x0, BASIN.z0], [BASIN.x1, BASIN.z0], [BASIN.x1, BASIN.z1], [BASIN.x0, BASIN.z1]], half: 0 }];
  const skip = (x: number, z: number): boolean => BRIDGES.some((b) => Math.abs(x - b) < 6.5 && Math.abs(z - ill(b)) < 30) || (Math.abs(x + 250) < 3.6 && z > 100 && z < 200) || (Math.abs(x - BARRAGE.x) < 7.5 && z > BARRAGE.z0 - 4 && z < BARRAGE.z1 + 4)
    || (x > LOCK.x0 - 0.5 && x < LOCK.x1 + 0.5 && Math.abs(z - LOCK.z) < 12) || Math.abs(x) > SIZE / 2 - 3 || Math.abs(z) > SIZE / 2 - 3 || waterLots.some((l) => onPlot(l, x, z, 0.4));
  for (const e of edges) for (const side of [1, -1]) for (let i = 0; i + 1 < e.pts.length; i++) {
    const a = e.pts[i]!, c = e.pts[i + 1]!, len = Math.hypot(c[0] - a[0], c[1] - a[1]), ux = (c[0] - a[0]) / len, uz = (c[1] - a[1]) / len, nx = -uz * side, nz = ux * side;
    // A step belongs to the wall when the ground begins right there: half a metre further out is dry land, half a metre in is this water
    const ok = (t: number): boolean => { const x = a[0] + ux * t + nx * e.half, z = a[1] + uz * t + nz * e.half, w = wet(x + nx * 0.5, z + nz * 0.5); return Math.abs(w - 0.5) < 0.12 && wet(x - nx * 0.5, z - nz * 0.5) < 0 && !skip(x + nx * 0.3, z + nz * 0.3) && !skip(x - nx * WATERFRONT, z - nz * WATERFRONT); };
    let run = -1;
    const close = (t0: number, t1: number): void => {
      const n = Math.ceil((t1 - t0) / 24), l = (t1 - t0) / n;
      for (let k = 0; k < n; k++) { const m = t0 + l * (k + 0.5), off = e.half - WATERFRONT; out.push(fix(`qy${out.length}`, 'sx_quay', [a[0] + ux * m + nx * off, 0, a[1] + uz * m + nz * off], facing(nx, nz), { length: round(Math.min(40, l + 0.6), 0.5), seed: 1 + (out.length % 3) })); }
    };
    for (let t = 0; t <= len + 0.01; t += 1) { if (ok(t)) { if (run < 0) run = t; } else if (run >= 0) { if (t - 1 - run >= 1.5) close(run - 0.3, t - 1 + 0.3); run = -1; } }
    if (run >= 0 && len - run >= 1.5) close(run - 0.3, len + 0.3);
  }
  return out;
})();
// Willows lean over the canals of Petite France where no house stands
const willows: ObjectDef[] = WATER.filter((w) => ['c1', 'c2', 'c3'].includes(w.id)).flatMap((w) => [1, -1].flatMap((side) => w.pts.slice(0, -1).flatMap((a, i) => {
  const c = w.pts[i + 1]!, len = Math.hypot(c[0] - a[0], c[1] - a[1]), ux = (c[0] - a[0]) / len, uz = (c[1] - a[1]) / len;
  return Array.from({ length: Math.floor(len / 11) }, (_, k): XZ => [a[0] + ux * (k * 11 + 5) - uz * side * (w.half + 2.6), a[1] + uz * (k * 11 + 5) + ux * side * (w.half + 2.6)]);
}))).filter(([x, z]) => wet(x, z) > 2 && wet(x, z) < 3.5 && !lots.some((l) => onPlot(l, x, z, 2.5)) && Math.abs(x - SWING[0]) > 8 && (x < LOCK.x0 - 4 || x > LOCK.x1 + 4) && Math.abs(x + 250) > 9)
  .filter((_, i) => i % 2 === 0).slice(0, 12).map(([x, z], i) => put(`wl${i}`, 'tree_willow', x, z, i * 67, { height: 9 + (i % 3) * 1.5, season: 'winter', variant: 1 + (i % 3) }));

// ───────── people of the market, in coats: looks of the passers-by with long sleeves and no summer dress

const COATS = Array.from({ length: 32 }, (_, k) => k).filter((k) => { const h = Math.sin(k * 91.7 + 47.3) * 9871.3; return !(k % 6 === 5) && h - Math.floor(h) >= 0.4; });
const rp = seeded(1647);
const crowd = (id: string, n: number, x0: number, x1: number, z0: number, z1: number, avoid: (x: number, z: number) => boolean = () => false): ObjectDef[] => Array.from({ length: n }, (_, i) => { const x = x0 + rp() * (x1 - x0), z = z0 + rp() * (z1 - z0), q = rp(); return avoid(x, z) || wet(x, z) < 0.6 || lots.some((l) => onPlot(l, x, z, 0.4)) ? null : put(`${id}${i}`, 'kk_person', x, z, rp() * 360, { look: COATS[Math.floor(rp() * COATS.length)]!, pose: q < 0.55 ? 'walk' : q < 0.85 ? 'stand' : 'phone' }); }).filter((o): o is ObjectDef => !!o);
const market: ObjectDef[] = [
  // Two more rows of huts make lanes of eight metres along both sides of the square; the middle stays open in front of the portals
  ...Array.from({ length: 7 }, (_, i) => fix(`hut_ni${i}`, 'sx_chalet', [60 + i * 4.6, G, -24], 180, { seed: 3 + (i % 3) })), ...Array.from({ length: 6 }, (_, i) => fix(`hut_si${i}`, 'sx_chalet', [62 + i * 4.6, G, 25], 0, { seed: 1 + (i % 3) })),
  ...crowd('pn', 18, 58, 92, -31, -25.5), ...crowd('ps', 16, 58, 90, 26, 32), ...crowd('pc', 16, 56, 96, -19, 20, (x, z) => Math.abs(z) < 4 && x < 80),
  ...crowd('pm', 12, -18, 54, -4.6, 4.6, (_x, z) => Math.abs(z) < 2.2), ...crowd('pg', 24, -64, -22, -26, 22, (x, z) => Math.hypot(x + 43, z + 2) < 3 || Math.abs(z) < 3),
  ...crowd('pk', 26, -124, -48, -170, -114, (x, z) => Math.hypot(x - TREE[0], z - TREE[1]) < 9), ...crowd('pq', 16, -100, 120, 119.5, 127),
  ...crowd('pf', 18, -240, -110, 102, 107), ...crowd('pr', 12, 104, 200, 30, 50, (x, z) => x < 120 && z > 40),
  // Café tables under the heaters in front of the old houses, lamp posts, bicycles at the corners
  put('cafe1', 'gl_cafe', 47, -4.1, 0, { tables: 3, parasol: false, seed: 1 }), put('cafe3', 'gl_cafe', -58, 19, 180, { tables: 5, parasol: false, seed: 3 }),
  put('cafe4', 'gl_cafe', 66, -36.5, 0, { tables: 4, parasol: false, seed: 1 }), put('cafe5', 'gl_cafe', -200, 106.2, 180, { tables: 4, parasol: false, seed: 2 }),
  put('bikes1', 'bike_rack', 40, 125.5, 0, { hoops: 4, bikes: 0.8, seed: 1 }), put('bikes3', 'bike_rack', -190, 105.5, 180, { hoops: 3, bikes: 0.8, seed: 4 }),
  ...([[-16, -4.4], [16, 4.4], [40, -4.4], [-30, 14], [-56, -14], [-160, 105.5], [-214, 105.5], [-120, 188]] as const).map(([x, z], i) => put(`ln${i}`, 'gl_lantern', x, z, 0, { height: 4.2, arms: 1 })),
];

// ───────── courses

const W0 = facing(-1, 0), E0 = facing(1, 0), N0 = facing(0, -1), S0 = facing(0, 1);
const frame = (id: string, x: number, z: number, yaw: number, p: PrefabParams = {}): ObjectDef => put(id, 'gl_frame', x, z, yaw, { width: 6.4, height: 4, raise: 1.2, ...p });
const gates: ObjectDef[] = [frame('g_parvis', 70, 0, W0), frame('g_gutenberg', -34, -6, facing(-1, -1), { width: 7 }), frame('g_kleber', -60, -126, E0, { width: 7.5 }), frame('g_dome', 150, -37, E0, { width: 7 }), frame('g_chateau', 150, 44, W0, { width: 7 })];
const free = (x: number, y: number, z: number, yaw: number, w: number, h: number, more: Partial<GateDef> = {}): GateDef => ({ pos: [x, y, z], rot: [0, yaw, 0], size: [w, h], kind: 'checkpoint', ...more });
const tour: CourseDef = {
  id: 'tour', name: L('Around the cathedral', 'Katedral turu'), kind: 'race', laps: 2, drone: 'race-5', medals: { bronze: 123, silver: 92.5, gold: 76.4, author: 68.2 },
  gates: [{ object: 'g_parvis' }, free(10, G + 4, 0, W0, 8, 4.5), { object: 'g_gutenberg' }, free(-40, G + 4.5, -70, N0, 8, 5), { object: 'g_kleber' }, free(-10, G + 4.5, -43, E0, 6.5, 4.5), { object: 'g_dome' }, free(220, G + 4.5, -37, facing(1, 1), 8, 5), free(220, G + 4.5, 2, S0, 7, 5), free(203, G + 5, 31, facing(-1, 0.5), 7, 5), { object: 'g_chateau' }, free(110, G + 5, 34, W0, 7, 5)],
};
const ill1: CourseDef = {
  id: 'ill', name: L('Down the Ill', 'Ill boyunca'), kind: 'sprint', laps: 1, drone: 'race-5', medals: { bronze: 27, silver: 20.5, gold: 16.8, author: 15 },
  gates: [free(196, 2.4, ill(196), W0, 12, 4), { object: 'br2', opening: 1 }, { object: 'br1', opening: 1 }, { object: 'br0', opening: 1 }, free(-112, 2.2, 148, W0, 10, 3.6), free(SWING[0] + 4, 1.6, SWING[1], W0, 8, 2.2), free((LOCK.x0 + LOCK.x1) / 2, 2.2, LOCK.z, W0, 9, 3.4), { object: 'pcb1', opening: 0 }, free(-280, 2.4, 149, W0, 12, 4), { object: 'barrage', opening: 6 }, free(-345, 4, 150, W0, 20, 8, { kind: 'finish' })],
};
const fleche: CourseDef = {
  id: 'fleche', name: L('The spire dive', 'Sivri kule dalışı'), kind: 'freestyle_line', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 23.5, silver: 17.5, gold: 14.4, author: 12.9 },
  gates: [free(FX + 40, G + 115, oz, W0, 16, 12), free(FX + ox, G + 150, oz, W0, 18, 16), { pos: [FX - 10, G + 98, oz], rot: [-90, 0, 0], size: [15, 15], kind: 'dive' }, free(FX - 26, G + 12, -6, W0, 14, 8), free(24, G + 3.6, 0, W0, 8, 4), free(-42, G + 4, 0, W0, 12, 6, { kind: 'finish' })],
};

const START: Vec3 = [-14, G, 0], PLATFORM: Vec3 = [FX + 9, G + 66, 9], QUAY: Vec3 = [226, G, 122];
const map: MapDef = {
  version: 1, id: 'strasbourg', name: L('Strasbourg', 'Strazburg'), author: 'Airmode',
  blurb: L('December on the Grande Île. Dive the single spire of the cathedral down its west front, run Rue Mercière under the garlands and follow the Ill under the low bridges to Petite France and the Barrage Vauban. From 1647 to 1874 this spire of 142 m was the tallest building in the world.', 'Aralıkta Grande Île. Katedralin tek sivri kulesinden batı cephesi boyunca dal, ışık zincirlerinin altından Rue Mercière’de gazla, alçak köprülerin altından Ill’i takip edip Petite France’a ve Vauban Barajı’na in. 142 metrelik bu kule 1647’den 1874’e kadar dünyanın en yüksek yapısıydı.'),
  category: 'freestyle', scale: 'normal', difficulty: 4, tags: ['world', 'city', 'old town', 'dive', 'gaps', 'water', 'winter'], drone: 'vanta-5-freestyle',
  env: {
    // Sun low in the south-west (243 degrees in the turned map), 7 degrees high: the west front glows, the lanes lie in blue shade
    // Clear and still: the snow fell in the night, the haze of a cold afternoon lies over the plain and lets the Vosges and the Black Forest show as shapes
    sky: 'golden_hour', sky_rotation: -106, exposure: -0.15, sun_intensity: 1.45, ambient_intensity: 0.72, fog: { density: 0.0006, height_falloff: 0.006, color: '#b3b0c2' }, grade: { temperature: -0.03, tint: 0.02, saturation: 1.1, contrast: 1.12 }, bloom: 1.25,
    wetness: 0.3, wind: { x: 1.4, z: 0.6, turbulence: 0.25, gust: 0.3 }, temperature_c: 1, ambience: ['city', 'river', 'wind'],
  },
  terrain: {
    size: SIZE, resolution: RES, horizon: 'city', old_town: true, skyline: false, country: 'snow',
    ops: [{ op: 'flat', height: 0 }], sculpt: sculpt(), paint: paint(),
    layers: [
      { texture: 'cobblestone_floor_04', material: 'rock', grass: 0, albedo: '#5e5650' }, { texture: 'concrete_pavers', mask: 'paint0', noise: 0, material: 'concrete', grass: 0, albedo: '#8a7e76' },
      { texture: 'cobblestone_floor_04', mask: 'paint1', noise: 0, material: 'rock', grass: 0, albedo: '#544c48', scale: 1.2 }, { texture: 'red_sandstone_wall', slope: [38, 50, 90, 91], material: 'rock', grass: 0, albedo: '#7c5e56' },
    ],
  },
  water: { y: 0, kind: 'river', wave: 0.06, clarity: 1.4, color: '#22352f', flow: [0.25, 0] },
  objects: [...landmark, ...houses, ...town, ...lights, ...water, ...quays, ...willows, ...market, ...Array.from({ length: 12 }, (_, i) => fix(`far${i}`, 'sx_far', [0, 0, 0], 0, { part: i })), ...gates],
  scatter: [],
  spawns: [
    { pos: START, yaw: E0 },
    { pos: PLATFORM, yaw: E0 },
    { pos: QUAY, yaw: W0 },
    { pos: over([-121, -126] as XZ, 0), yaw: facing(1, -0.4) },
  ],
  courses: [fleche, ill1, tour],
  spots: [
    { name: L('Above the cross', 'Haçın üstü'), pos: [FX + ox - 30, G + 150, oz + 10], yaw: facing(30, -10), pitch: -18 },
    { name: L('The platform', 'Seyir platformu'), pos: [FX - 16, G + 72, 14], yaw: facing(1, -0.3), pitch: -4 },
    { name: L('Stair turrets', 'Döner merdiven kuleleri'), pos: [FX + ox - 18, G + 88, oz - 14], yaw: facing(1, 0.8), pitch: 4 },
    { name: L('Rue Mercière', 'Rue Mercière'), pos: [10, G + 5, 0], yaw: E0, pitch: 18 },
    { name: L('Maison Kammerzell', 'Kammerzell Evi'), pos: [76, G + 6, -20], yaw: facing(-0.6, -1), pitch: 6 },
    { name: L('Petite France', 'Petite France'), pos: [-150, 2.4, 148], yaw: W0, pitch: 2 },
    { name: L('Ponts Couverts', 'Ponts Couverts'), pos: [-226, 6, 196], yaw: facing(-1, -1.3), pitch: 6 },
    { name: L('Barrage Vauban', 'Vauban Barajı'), pos: [-272, 5, 210], yaw: facing(-1, -1.6), pitch: 4 },
  ],
  bounds: { radius: 392, ceiling: 190 },
  probe: { min: [-320, -3, -140], max: [260, 80, 220], cell: 8 },
  // Rue Mercière under its stars, the front glowing at the end of it and the spire above
  thumb: { pos: [-25, 8.6, 1.6], yaw: facing(125, -9.6), pitch: 22.7, fov: 56 },
};
export default map;
