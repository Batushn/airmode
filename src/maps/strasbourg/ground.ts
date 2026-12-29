// Heights and paint of the terrain as the packed fields of a TerrainDef.
import { deflateSync } from 'fflate';
import { CHATEAU, GUTENBERG, heights, inside, KLEBER, PARVIS, SIZE, street, wet } from './plan';

function pack(bytes: Uint8Array): string {
  const z = deflateSync(bytes, { level: 1 }); let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
}
export function sculpt(): string { const h = heights(), d = new Int16Array(h.length); for (let i = 0; i < h.length; i++) d[i] = Math.round(h[i]! * 100); return pack(new Uint8Array(d.buffer)); }
/** paint0 slabs of the squares and the quays, paint1 the cobbles of the lanes, paint2 snow: lying in the yards, grey slush in patches along the house fronts. */
export function paint(): string {
  const n = 512, d = new Uint8Array(n * n * 4);
  const patch = (x: number, z: number): number => 0.5 + 0.25 * Math.sin(x * 0.53 + z * 0.21) * Math.sin(z * 0.47 - x * 0.17) + 0.25 * Math.sin(x * 1.9 + z * 2.3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * SIZE, z = (j / (n - 1) - 0.5) * SIZE, q = (j * n + i) * 4, w = wet(x, z), st = street(x, z);
    const square = [PARVIS, CHATEAU, GUTENBERG, KLEBER].some((p) => inside(p, x, z)) || (w > 0 && w < 6);
    d[q] = square ? 255 : 0; d[q + 1] = !square && st < 0.5 ? 255 : 0;
    const yard = !square && st >= 0.5 && w > 0, kerb = !square && st > -1.3 && st < 0.5 && w > 0;
    d[q + 2] = yard ? Math.round(200 + 55 * patch(x, z)) : kerb ? Math.round(255 * Math.max(0, Math.min(1, patch(x, z) * 1.6 - 0.45)) * Math.min(1, (st + 1.3) / 0.8)) : 0;
  }
  return pack(d);
}
