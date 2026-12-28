// Heights and paint of the terrain as the packed fields of a TerrainDef.
import { deflateSync } from 'fflate';
import { EW, G, heights, NS, QUAY, ROAD, SIZE, SQ, WEST_X, WING } from './plan';

function pack(bytes: Uint8Array): string {
  const z = deflateSync(bytes, { level: 1 }); let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
}
export function sculpt(): string { const h = heights(), d = new Int16Array(h.length); for (let i = 0; i < h.length; i++) d[i] = Math.round(h[i]! * 100); return pack(new Uint8Array(d.buffer)); }
/** paint0 limestone slabs of the square and the promenade, paint1 asphalt of the shore road and the streets with traffic. */
export function paint(): string {
  const n = 512, d = new Uint8Array(n * n * 4);
  const asphalt = new Set(['conceicao', 'comercio', 'aurea', 'prata']);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * SIZE, z = (j / (n - 1) - 0.5) * SIZE, q = (j * n + i) * 4;
    const square = x > SQ.x0 - WING - 30 && x < SQ.x1 + WING + 30 && z > SQ.z0 - 2 && z < QUAY + 1 && !(z > ROAD.z0 && z < ROAD.z1);
    const road = (z > ROAD.z0 + 0.3 && z < ROAD.z1 - 0.3) || (x > WEST_X - 2 && x < 130 && z < -30 && (EW.some((s) => asphalt.has(s.id) && Math.abs(z - s.z) < s.half - 1.6) || NS.some((s) => asphalt.has(s.id) && Math.abs(x - s.x) < s.half - 1.6)));
    // Rua Augusta: the pale calçada of the pedestrian street
    const augusta = Math.abs(x) < NS.find((s) => s.id === 'augusta')!.half - 0.4 && z < -30 && z > -458;
    d[q] = square || augusta ? 255 : 0; d[q + 1] = road ? 255 : 0;
  }
  void G;
  return pack(d);
}
