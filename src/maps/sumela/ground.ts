// Heights and paint of the terrain, packed for the map file. The plan knows the exact height of every place, the generator only makes the country around.
import { deflateSync } from 'fflate';
import type { TerrainOp } from '../../core/types';
import { BASE, clamp, DECK, face, face2, FRONT, ground, has2, heights, MEADOW, noise, SHOULDER, SIZE, smooth, sOf, stream, toBrook, toWay, wide } from './plan';

const PAINT = 512;
/** The wide map keeps the valley, the last op clears the square for the plan. */
export const OPS: TerrainOp[] = [
  { op: 'flat', height: BASE }, { op: 'fbm', amp: 26, freq: 0.004, octaves: 4, seed: 5 },
  { op: 'canyon', path: [[84, -512], [96, -250], [88, 0], [96, 250], [84, 512]], width: 760, depth: 151.5, wall: 0, floor_width: 26, noise: 0.4 },
  { op: 'mask_rect', x: 0, z: 0, hx: 700, hz: 700, falloff: 1, target: BASE },
];
function pack(bytes: Uint8Array): string {
  const z = deflateSync(bytes, { level: 1 }); let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
}
export function sculpt(): string {
  const h = heights(), d = new Int16Array(h.length);
  for (let i = 0; i < h.length; i++) d[i] = Math.round((h[i]! - BASE) * 100);
  return pack(new Uint8Array(d.buffer));
}
/** paint0 stones of the stream and the brook, paint1 trodden path and yard, paint2 grass and herbs, paint3 bare rock of the ledge. */
export function paint(): string {
  const d = new Uint8Array(PAINT * PAINT * 4);
  for (let j = 0; j < PAINT; j++) for (let i = 0; i < PAINT; i++) {
    const x = (i / (PAINT - 1) - 0.5) * SIZE, z = (j / (PAINT - 1) - 0.5) * SIZE, q = (j * PAINT + i) * 4, n = noise(x * 0.17, z * 0.17), m = noise(x * 0.45, z * 0.45), a = Math.abs(x - stream(z)) - wide(z);
    let stones = smooth(1.7, -0.5, a + (n - 0.5) * 4.5), path = 0, grass = smooth(14, 5, a) * smooth(0, 3, a) * (0.4 + n), rock = 0;
    if (x > -140 && x < 140 && z > -90 && z < 210) {
      stones = Math.max(stones, smooth(3.4, 1.2, toBrook(x, z)));
      path = smooth(2.6, 1.2, toWay(x, z) + (m - 0.5) * 0.9);
      const mead = Math.hypot((x - MEADOW.x) / 1.25, z - MEADOW.z); if (x < stream(z)) grass = Math.max(grass, smooth(MEADOW.r + 2, MEADOW.r - 6, mead) * (0.6 + 0.6 * n));
      path = Math.max(path, smooth(11, 7, Math.hypot(x - 54, z - 39) + (n - 0.5) * 5) * 0.9, smooth(9, 5, Math.hypot(x - DECK[0] + 6, z - DECK[1] - 5) + (n - 0.5) * 5) * 0.8);
      if (has2(z) > 0.2 && x < face2(z) && ground(x, z) < SHOULDER.y + 8) grass = Math.max(grass, 0.2 + 0.9 * n);
      const s = sOf(z); if (s > -56 && s < 92 && x < FRONT + 1 && x > FRONT - 46) rock = 1;
    }
    if (x < face(z) && x > face(z) - 34) grass = Math.max(grass, 0.75);
    d[q] = 255 * clamp(stones); d[q + 1] = 255 * clamp(path); d[q + 2] = 255 * clamp(grass * (1 - path) * (1 - stones)); d[q + 3] = 255 * clamp(rock);
  }
  // Sixteen steps are enough for a mask and pack in a fraction of the time
  for (let i = 0; i < d.length; i++) d[i] = Math.min(15, (d[i]! + 8) >> 4) * 17;
  return pack(d);
}
