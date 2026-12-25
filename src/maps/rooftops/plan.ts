// Drawing of the town: street grid, the ten houses the lines run over, and the blocks around them filled from a small catalogue.
// Axes: x east, z south, the avenue runs along x = 0. Every street is 13.7 m of tarmac plus 4 m of pavement on both sides.
import type { ObjectDef, PrefabParams } from '../../core/types';

export type Side = 'n' | 'e' | 's' | 'w';
export interface Lot { id: string; prefab: string; x: number; z: number; side: Side; params: PrefabParams; /** Size along x and z, height of the roof. */ w: number; d: number; h: number }

export const AVENUES = [-104, 0, 104], CROSS = [-78, 78], SIZE = 512, RES = 257;
/** Middle of the street to the house fronts. */
export const FRONT = 11.3;
/** Middle of a junction to the end of its arms. */
export const ARM = 16.85;

export function rng(seed: number): () => number {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const LIT = 0.35, BRIGHT = 0.6;
/** Roof height, width of the front and depth, the same sums as in the prefabs. */
export function measure(prefab: string, p: PrefabParams): { front: number; depth: number; h: number } {
  const n = Number(p.floors), b = Number(p.bays), s = Number(p.side_bays);
  if (prefab === 'office_block') return { front: b * 3 + 0.6, depth: s * 3 + 0.6, h: 4.6 + (n - 1) * 3.6 };
  if (prefab === 'apartment_block') return { front: b * 3.3 + 0.8, depth: s * 3.3 + 0.8, h: (p.shops === false ? 3.3 : 3.9) + (n - 1) * 3 };
  return { front: Number(p.width), depth: Number(p.depth), h: n * 3.9 + 1.2 };
}
export function lot(id: string, prefab: string, x: number, z: number, side: Side, params: PrefabParams): Lot {
  const m = measure(prefab, params), across = side === 'e' || side === 'w';
  return { id, prefab, x, z, side, params, w: across ? m.depth : m.front, d: across ? m.front : m.depth, h: m.h };
}
const office = (floors: number, bays: number, side_bays: number, style: 'ribbon' | 'brick', color: string, seed: number, sign = true): PrefabParams => ({ floors, bays, side_bays, style, color, sign, scans: false, lit: LIT, seed });
const glass = (floors: number, width: number, depth: number, shape: 'box' | 'stepped', tone: string, seed: number, mast = false): PrefabParams => ({ floors, width, depth, shape, glass: tone, mast, lit: LIT, seed });
const flats = (floors: number, bays: number, side_bays: number, style: string, color: string, seed: number): PrefabParams => ({ floors, bays, side_bays, style, color, balconies: false, scans: false, lit: LIT, seed });

export const TWIN = { x: 25, z: -108, w: 27, floors: 44 };
/** The houses that carry the courses. */
export const CORE = {
  /** Helipad and start. */
  pad: lot('pad', 'office_block', -25.1, 46.5, 'e', office(24, 12, 9, 'ribbon', '#e8ecf0', 6)),
  pool: lot('pool', 'office_block', -25.1, 3, 'e', office(20, 11, 9, 'brick', '#ffffff', 2, false)),
  tanks: lot('tanks', 'office_block', -25.1, -43, 'e', office(17, 14, 9, 'ribbon', '#dccdb8', 3, false)),
  glass: lot('glass', 'glass_tower', 24.8, 48, 'w', glass(26, 36, 27, 'box', 'bronze', 4)),
  brick: lot('brick', 'office_block', 25.1, 3, 'w', office(19, 11, 9, 'brick', '#e9d8cc', 5, false)),
  north: lot('north', 'office_block', 25.1, -43, 'w', office(23, 14, 9, 'ribbon', '#cfd8de', 8, false)),
  twinW: lot('twinW', 'glass_tower', -TWIN.x, TWIN.z, 's', { ...glass(TWIN.floors, TWIN.w, TWIN.w, 'stepped', 'blue', 11), lit: BRIGHT }),
  twinE: lot('twinE', 'glass_tower', TWIN.x, TWIN.z, 's', { ...glass(TWIN.floors, TWIN.w, TWIN.w, 'stepped', 'blue', 12), lit: BRIGHT }),
  east: lot('east', 'office_block', 60, -106, 's', office(17, 9, 10, 'ribbon', '#e4dccb', 9, false)),
  west: lot('west', 'office_block', -62, -106, 's', office(14, 10, 10, 'brick', '#ffffff', 10)),
};

/** Houses of the other blocks. Few kinds, turned and mixed: they share their meshes. */
const KINDS: [prefab: string, params: PrefabParams][] = [
  ['office_block', office(12, 9, 6, 'ribbon', '#d8dfe4', 21)], ['office_block', office(9, 11, 6, 'brick', '#ffffff', 22)], ['office_block', office(16, 8, 8, 'ribbon', '#e2d5c0', 23)], ['office_block', office(7, 10, 6, 'ribbon', '#dfe3da', 24)],
  ['office_block', office(20, 10, 7, 'ribbon', '#c4ccd4', 25)], ['apartment_block', flats(8, 9, 5, 'brick', '#ffffff', 26)], ['apartment_block', flats(11, 8, 6, 'panel', '#e6d6ba', 27)], ['apartment_block', flats(6, 10, 5, 'plaster', '#ffffff', 28)],
  ['apartment_block', flats(14, 7, 6, 'panel', '#c9d2ce', 29)], ['apartment_block', flats(9, 10, 5, 'brick', '#c8e2f0', 30)], ['glass_tower', glass(22, 30, 27, 'box', 'blue', 31)], ['glass_tower', glass(29, 27, 27, 'box', 'green', 32, true)],
  ['glass_tower', glass(35, 30, 30, 'stepped', 'bronze', 33, true)], ['glass_tower', glass(16, 36, 24, 'box', 'clear', 34)],
];
const SIZES = KINDS.map(([p, q]) => measure(p, q));

/** A row of houses from `a` to `b` behind the building line `line`, which runs along z for fronts to the east or west and along x otherwise. */
function row(id: string, side: Side, line: number, a: number, b: number, low: number, high: number, seed: number, maxDepth = 29): Lot[] {
  const r = rng(seed), out: Lot[] = [], across = side === 'e' || side === 'w', back = side === 'e' || side === 's' ? -1 : 1;
  let at = a, last = -1;
  for (let i = 0; i < 12; i++) {
    const fit = KINDS.map((_, k) => k).filter((k) => k !== last && SIZES[k]!.front <= b - at && SIZES[k]!.depth <= maxDepth && SIZES[k]!.h >= low && SIZES[k]!.h <= high);
    if (!fit.length) break;
    const k = fit[Math.floor(r() * fit.length)]!, m = SIZES[k]!, mid = at + m.front / 2, deep = line + back * (m.depth / 2);
    out.push(lot(`${id}${i}`, KINDS[k]![0], across ? deep : mid, across ? mid : deep, side, KINDS[k]![1]));
    at += m.front + 2.5 + r() * 3.5; last = k;
  }
  return out;
}
const E = 104 - FRONT, F = 104 + FRONT, G = 78 + FRONT, OUT = 222, C = 66;
export const TOWN: Lot[] = [
  // Behind the houses of the avenue
  ...row('wo', 'w', -E, -C, C, 24, 58, 3, 27.5), ...row('eo', 'e', E, -C, C, 24, 60, 14, 27.5),
  // Beyond the outer avenues
  ...row('wa', 'e', -F, -C, C, 28, 92, 35), ...row('wb', 'w', -197, -C, C, 20, 64, 4), ...row('ea', 'w', F, -C, C, 28, 116, 45), ...row('eb', 'e', 197, -C, C, 20, 64, 46),
  // North, with the garden of the towers in the middle
  ...row('na', 's', -170, -E, E, 30, 64, 57), ...row('nb', 'n', -OUT, -E, E, 24, 140, 8, 31),
  ...row('nw', 'e', -F, -OUT, -G, 28, 90, 9), ...row('nv', 'w', -197, -OUT, -G, 20, 60, 10), ...row('ne', 'w', F, -OUT, -G, 30, 140, 11, 31), ...row('nf', 'e', 197, -OUT, -G, 20, 60, 12),
  // South
  ...row('sa', 'e', -FRONT, G, OUT, 34, 76, 13), ...row('sb', 'w', FRONT, G, OUT, 34, 76, 24), ...row('sc', 'w', -E, G, OUT, 20, 50, 15, 27.5), ...row('sd', 'e', E, G, OUT, 20, 64, 16, 27.5),
  ...row('sw', 'e', -F, G, OUT, 24, 90, 17), ...row('sv', 'w', -197, G, OUT, 20, 50, 18), ...row('se', 'w', F, G, OUT, 24, 120, 19), ...row('sf', 'e', 197, G, OUT, 20, 50, 20),
];
export const HOUSES: Lot[] = [...Object.values(CORE), ...TOWN];

const YAW: Record<Side, number> = { s: 0, e: 90, n: 180, w: -90 };
export const house = (l: Lot): ObjectDef => ({ id: `house_${l.id}`, prefab: l.prefab, pos: [l.x, 0.1, l.z], rot: [0, YAW[l.side], 0], params: l.params });

/** Blocks between the streets as [x, z, half x, half z]; the ground lies level with the pavements there and under the tarmac elsewhere. */
export const BLOCKS: [number, number, number, number][] = [-1, 0, 1].flatMap((j) => [-2, -1, 1, 2].map((i): [number, number, number, number] => {
  const far = Math.abs(i) > 1, x = far ? Math.sign(i) * 182 : i * 52, hx = far ? 68 : 42, z = j * 168, hz = j ? 80 : 68;
  return [x, z, hx, hz];
})).concat([[0, -168, 20, 80]]);
export const LOW = -0.6, YARD = 0.1;
/** Height of the ground, for tests and for things that stand on it. */
export function ground(x: number, z: number): number {
  return BLOCKS.some(([bx, bz, hx, hz]) => Math.abs(x - bx) <= hx && Math.abs(z - bz) <= hz) ? YARD : LOW;
}
