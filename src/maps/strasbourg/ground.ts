// Heights and paint of the terrain as the packed fields of a TerrainDef.
import { deflateSync } from 'fflate';
import { CHATEAU, GUTENBERG, heights, inside, KLEBER, PARVIS, SIZE, street, wet } from './plan';

function pack(bytes: Uint8Array): string {
  const z = deflateSync(bytes, { level: 1 }); let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
}
export function sculpt(): string { const h = heights(), d = new Int16Array(h.length); for (let i = 0; i < h.length; i++) d[i] = Math.round(h[i]! * 100); return pack(new Uint8Array(d.buffer)); }
/** paint0 slabs of the squares and the quays, paint1 the cobbles of the lanes. */
export function paint(): string {
  const n = 512, d = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * SIZE, z = (j / (n - 1) - 0.5) * SIZE, q = (j * n + i) * 4, w = wet(x, z);
    const square = [PARVIS, CHATEAU, GUTENBERG, KLEBER].some((p) => inside(p, x, z)) || (w > 0 && w < 6);
    d[q] = square ? 255 : 0; d[q + 1] = !square && street(x, z) < 0.5 ? 255 : 0;
  }
  return pack(d);
}
