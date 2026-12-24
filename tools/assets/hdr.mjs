// Radiance .hdr reader and small helpers for equirect float pictures (top row first, interleaved RGB).
import { readFileSync } from 'node:fs';

export function readHdr(file) {
  const b = readFileSync(file);
  let p = 0;
  const line = () => { const e = b.indexOf(10, p); const s = b.toString('latin1', p, e); p = e + 1; return s; };
  if (!line().startsWith('#?')) throw new Error(`${file}: not a Radiance file`);
  let l;
  while ((l = line()) !== '') if (l.startsWith('FORMAT=') && !l.includes('32-bit_rle_rgbe')) throw new Error(`${file}: ${l}`);
  const m = /-Y (\d+) \+X (\d+)/.exec(line());
  const h = +m[1], w = +m[2];
  const data = new Float32Array(w * h * 3);
  const row = new Uint8Array(w * 4);
  for (let y = 0; y < h; y++) {
    if (b[p] === 2 && b[p + 1] === 2 && (b[p + 2] << 8 | b[p + 3]) === w) {
      p += 4;
      for (let k = 0; k < 4; k++) for (let x = 0; x < w;) {
        let n = b[p++];
        if (n > 128) { n -= 128; row.fill(b[p++], k * w + x, k * w + x + n); } else { row.set(b.subarray(p, p + n), k * w + x); p += n; }
        x += n;
      }
      for (let x = 0; x < w; x++) put(data, (y * w + x) * 3, row[x], row[w + x], row[2 * w + x], row[3 * w + x]);
    } else for (let x = 0; x < w; x++, p += 4) put(data, (y * w + x) * 3, b[p], b[p + 1], b[p + 2], b[p + 3]);
  }
  return { w, h, data };
}
function put(d, i, r, g, b, e) {
  const s = e ? 2 ** (e - 136) : 0;
  d[i] = r * s; d[i + 1] = g * s; d[i + 2] = b * s;
}

export const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Direction of a pixel, in the convention of `equirectUv` of three.js for a picture whose first row is up. */
export function direction(x, y, w, h) {
  const phi = ((x + 0.5) / w - 0.5) * 2 * Math.PI, el = (0.5 - (y + 0.5) / h) * Math.PI;
  return [Math.cos(el) * Math.cos(phi), Math.sin(el), Math.cos(el) * Math.sin(phi)];
}
/** Pixel coordinates of a direction. */
export function pixelOf([x, y, z], w, h) {
  return [(Math.atan2(z, x) / (2 * Math.PI) + 0.5) * w - 0.5, (0.5 - Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI) * h - 0.5];
}
/** Solid angle of the pixels of a row. */
export const rowSolidAngle = (y, w, h) => (2 * Math.PI / w) * (Math.sin((0.5 - y / h) * Math.PI) - Math.sin((0.5 - (y + 1) / h) * Math.PI));

/** ACES like curve for previews. */
export const filmic = (x) => { const v = Math.max(0, x) * 0.8; return Math.min(1, (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14)); };
