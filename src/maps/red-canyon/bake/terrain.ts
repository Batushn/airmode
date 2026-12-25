// Heights and paint of the terrain: node terrain.mjs <data dir>. Writes sculpt.txt (centimetres, 1025²) and paint.txt (4 masks, 512²).
import { writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { CAMP, DRIFT, NEEDLE, RAIL, SPAWN } from '../layout';
import { ground, open, river, road, mesa, seg } from './field';
import { clamp, fbm2, n2, smooth } from './noise';
import { toText } from '../codec';
import { png } from './png';
const dir = process.argv[2]!, R = 1025, P = 512, SIZE = 1024;
const h = new Int16Array(R * R); let lo = 1e9, hi = -1e9;
// delta along the rows would compress better, but the format is fixed: smooth hidden slopes keep it small enough
for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) { const y = ground(i - 512, j - 512); lo = Math.min(lo, y); hi = Math.max(hi, y); h[j * R + i] = Math.round(y * 50) * 2; }
const s = toText(deflateRawSync(Buffer.from(h.buffer), { level: 9 })); writeFileSync(`${dir}/sculpt.txt`, s);
const m = new Uint8Array(P * P * 4), put = (q: number, k: number, v: number): void => { m[q * 4 + k] = Math.round(clamp(v) * 31) * 8.2; };
for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) {
  const x = (i / (P - 1) - 0.5) * SIZE, z = (j / (P - 1) - 0.5) * SIZE, q = j * P + i, o = open(x, z), d = o.all, rd = river(x, z), n = n2(x / 9, z / 9, 200), w = fbm2(x / 37, z / 37, 3, 201);
  const rim = smooth(40, 14, d + 30 * w + 7 * n), far = smooth(505, 400, Math.hypot(x, z)), lie = fbm2((x + 0.45 * z) / 95 + 0.7 * w, (z - 0.45 * x) / 34, 3, 205), low = d < 6, rail = Math.abs(z - RAIL.z) < 3.2 && x > RAIL.west - 4, camp = Math.min(Math.hypot(x - CAMP[0], z - CAMP[1]) - 8, Math.hypot(x - SPAWN[0], z - SPAWN[2]) - 4);
  // 0: cobbles and gravel along the water, in the slot and in fans under the walls, broken stone on the floor of the drift (nothing grows there)
  const adit = o.slot > 0 && o.main > 0 ? smooth(4.6, 3, seg(x, z, DRIFT.a, DRIFT.b).d) : 0;
  put(q, 0, low ? Math.max(adit, smooth(5.5, 1, rd + 3 * n) * smooth(-0.55, 0.1, w + 0.35), o.slot < 3 && o.main > 0 ? 0.55 + 0.8 * n : 0, smooth(-9, -1, o.main) * smooth(-0.1, 0.35, w) * 0.8) * smooth(-2, 2, camp) : 0);
  // 1: bare slickrock on the mesa, more of it near the rims
  put(q, 1, low ? 0 : Math.max(rim, smooth(0.02, 0.3, w + 0.15 * n) * (0.35 + 0.65 * far)) * (rail ? 0 : 1));
  // 2: dark red soil: hollows of the mesa, foot slopes, the track
  const track = smooth(3.2, 1.2, Math.abs(road(x, z))) * (low ? 0.85 : 0);
  put(q, 2, Math.max(track, rail && !low ? 0.9 : 0, low ? smooth(-13, -3, o.main) * smooth(0, -0.4, w) * 0.75 : smooth(-0.02, -0.42, lie) * 0.8 * far * (1 - rim)));
  // 3: dried mud on the low banks
  put(q, 3, low && o.slot > 3 ? smooth(1.5, 3.5, rd) * smooth(12, 7, rd + 2 * n) * smooth(0.05, 0.3, n2(x / 28, z / 28, 203)) * smooth(-1, 3, camp) : 0);
}
void NEEDLE; void mesa;
const t = toText(deflateRawSync(Buffer.from(m.buffer), { level: 9 })); writeFileSync(`${dir}/paint.txt`, t);
console.log('heights', lo.toFixed(1), hi.toFixed(1), 'sculpt', (s.length / 1e6).toFixed(2), 'MB, paint', (t.length / 1e6).toFixed(2), 'MB');
if (process.argv[3]) { const img = new Uint8Array(P * P * 3); for (let q = 0; q < P * P; q++) { img[q * 3] = m[q * 4]! * 0.6 + m[q * 4 + 2]!; img[q * 3 + 1] = m[q * 4 + 1]!; img[q * 3 + 2] = m[q * 4 + 3]! + m[q * 4]! * 0.6; } writeFileSync(process.argv[3], png(P, P, img)); }
