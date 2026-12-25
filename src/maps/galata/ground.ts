// Heights and paint of the terrain as the packed fields of a TerrainDef.
import { deflateSync } from 'fflate';
import { heights, inside, SIZE, smooth, SQUARE, street, TOWER } from './plan';

function pack(bytes: Uint8Array): string {
  const z = deflateSync(bytes, { level: 1 }); let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
}
export function sculpt(): string { const h = heights(), d = new Int16Array(h.length); for (let i = 0; i < h.length; i++) d[i] = Math.round(h[i]! * 100); return pack(new Uint8Array(d.buffer)); }
/** paint0 slabs of the square and the quay, paint1 asphalt. */
export function paint(): string {
  const n = 512, d = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * SIZE, z = (j / (n - 1) - 0.5) * SIZE, zl = z - TOWER[1], q = (j * n + i) * 4, s = street(x, z);
    const tar = s.bit?.street.asphalt ? smooth(0.6, -0.6, s.d + 1.9) : 0;
    d[q] = 255 * (inside(SQUARE, x, z) || zl > 218 || (s.bit?.street.asphalt && s.d < 1.5) ? 1 : 0) * (1 - tar); d[q + 1] = 255 * tar;
  }
  return pack(d);
}
