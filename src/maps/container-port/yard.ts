// The container yard: ten blocks of stacks side by side, twelve rows from the quay (north) to the gate (south), two cross streets that point into the
// setting sun. The stacks climb from two tiers in the west to seven in the east, so that every street has one wall in the light.
import type { ObjectDef, PrefabParams } from '../../core/types';

/** Compass heading instead of yaw, 0 = north = -Z. The yard is flat at 0, so nothing has to be put on the terrain. */
export const put = (id: string, prefab: string, x: number, z: number, heading = 0, params?: PrefabParams, y = 0, more?: Partial<ObjectDef>): ObjectDef =>
  ({ id, prefab, pos: [x, y, z], rot: [0, -heading, 0], ...(params ? { params } : {}), ...more });
export const row = (n: number, f: (i: number) => ObjectDef): ObjectDef[] => Array.from({ length: n }, (_, i) => f(i));

/** Side by side, height and length of the boxes in a stack; must match container_stack. */
export const PITCH = 2.498, TIER = 2.591, LONG = 12.192;
export const rowZ = (i: number): number => -13.7 + 12.6 * i;
/** Rows that stay open: the cross streets. */
export const CROSS = [rowZ(4), rowZ(9)] as const;

interface Block { id: string; x: number; cols: number; tiers: number }
export const BLOCKS: Block[] = [
  { id: 'w5', x: -86.2, cols: 4, tiers: 2 }, { id: 'w4', x: -66.4, cols: 4, tiers: 2 }, { id: 'w3', x: -52.9, cols: 4, tiers: 3 }, { id: 'w2', x: -31.7, cols: 5, tiers: 3 }, { id: 'w1', x: -14.5, cols: 5, tiers: 4 },
  { id: 'e1', x: 14.5, cols: 5, tiers: 5 }, { id: 'e2', x: 31.7, cols: 5, tiers: 4 }, { id: 'e3', x: 52.9, cols: 4, tiers: 4 }, { id: 'e4', x: 66.4, cols: 4, tiers: 3 }, { id: 'e5', x: 86.2, cols: 4, tiers: 7 },
];
/** Middle of the streets between the blocks. */
export const STREET = { broadway: 0, laneWest: -23.1, west: -42.9, farWest: -76.3, laneEast: 23.1, east: 42.9, farEast: 76.3 } as const;

/**
 * One slot of a block built by hand. A string per column from the ground up: x is a closed box, o one that can be flown through.
 * With heading 90 the boxes lie across the block, their ends to the streets.
 */
export function pile(id: string, x: number, z: number, cols: string[], heading = 0, seed = 1): ObjectDef[] {
  const a = heading * Math.PI / 180;
  return cols.flatMap((s, c) => {
    const d = (c - (cols.length - 1) / 2) * PITCH, px = x + d * Math.cos(a), pz = z + d * Math.sin(a), out: ObjectDef[] = [];
    for (let t = 0; t < s.length;) {
      const n = s[t] === 'o' ? 1 : s.slice(t).search(/o|$/);
      out.push(s[t] === 'o' ? put(`${id}_${c}t${t}`, 'container', px, pz, heading, { doors: 'through', color: ['ochre', 'red', 'blue'][(seed + c) % 3], wear: 0.16, seed: seed + c }, t * TIER)
        : put(`${id}_${c}s${t}`, 'container_stack', px, pz, heading, { cols: 1, tiers: n, gaps: 0, tunnels: 0, wear: 0.15, seed: 1 + ((seed + c * 3) % 4) }, t * TIER));
      t += n;
    }
    return out;
  });
}

/** Slots with a story of their own, everything else is filled by the generator below. null stays empty. */
const SPECIAL: Record<string, string[] | null> = {
  // the square
  e1_6: null, e1_7: null, e2_6: null, e2_7: null, w1_7: null,
  // sky bridge over the east street and the low bridge further south
  e2_2: ['xxxx', 'xxxxx', 'xxxx', 'xxxx', 'xxxxx'], e3_2: ['xxxxx', 'xxxx', 'xxxxx', 'xxx'],
  e2_8: ['xxxx', 'xxxxx', 'xxxx', 'xxx', 'xxx'], e3_8: ['xxx', 'xxxx', 'xxxx', 'xxx'],
  // the long tunnel, one tier up
  w3_5: ['xxx', 'xxxx', 'xxx', 'xoxx'], w3_6: ['xxx', 'xx', 'xxx', 'xoxx'], w3_7: ['xx', 'x', 'x', ''], w3_8: ['xxx', 'xx', 'x', 'x'], w2_7: null,
  // the fallen box leans on the last column of w3
  w3_1: ['xxx', 'xxx', 'xx', 'xx'], w2_1: ['', 'xxx', 'xx', 'xxx', 'xxxx'],
  w5_3: null, w5_8: null, w4_7: null,
};

export function yard(): ObjectDef[] {
  let s = 20260;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const out: ObjectDef[] = [];
  BLOCKS.forEach((b, bi) => {
    for (let r = 0; r < 12; r++) {
      if (r === 4 || r === 9) continue;
      const id = `${b.id}_${r}`, z = rowZ(r);
      if (id in SPECIAL) { const cols = SPECIAL[id]; if (cols) out.push(...pile(id, b.x, z, cols, 0, bi + r)); continue; }
      // Boxes across the block: a tunnel from Broadway to the east street, right through e1 and e2
      if (id === 'e1_3') { out.push(...pile(id, b.x, z, ['xxxxx', 'xxxx', 'oxxxx', 'xxoxx', 'xxxxx'], 90, 2)); continue; }
      if (id === 'e2_3') { out.push(...pile(id, b.x, z, ['xxxx', 'xxx', 'oxxx', 'xx', 'xxx'], 90, 5)); continue; }
      const south = r > 9 && (b.id === 'w1' || b.id === 'e1');
      const tiers = Math.max(1, Math.min(7, b.tiers + (rnd() < 0.3 ? 1 : rnd() < 0.35 ? -1 : 0) - (b.x < -60 && (r === 3 || r === 5 || r === 8 || r === 10) ? 1 : 0)));
      // The yard widens towards the gate, where trucks are loaded under the crane
      out.push(put(id, 'container_stack', south ? Math.sign(b.x) * 19 : b.x, z, rnd() < 0.5 ? 180 : 0, { cols: south ? 3 : b.cols, tiers, gaps: b.id === 'e5' ? 0.05 : 0.15, tunnels: 0, wear: 0.15, seed: 1 + Math.floor(rnd() * 3) }));
    }
  });
  const across = (id: string, z: number, y: number, params: PrefabParams): ObjectDef => put(id, 'container', STREET.east, z, 90, { wear: 0.15, ...params }, y);
  out.push(
    across('sky_tunnel', rowZ(2) - 1.25, 5 * TIER, { doors: 'through', color: 'ochre', seed: 3 }), across('sky_bridge', rowZ(2) + 1.25, 5 * TIER, { color: 'blue', seed: 5 }),
    across('low_bridge0', rowZ(8) - 1.25, 3 * TIER, { color: 'red', seed: 2 }), across('low_bridge1', rowZ(8) + 1.25, 3 * TIER, { color: 'white', seed: 8 }), across('low_bridge2', rowZ(8), 4 * TIER, { color: 'green', seed: 4 }),
  );
  return out;
}
