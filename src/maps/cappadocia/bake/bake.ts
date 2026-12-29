// Offline steps, run through build.mjs:
//   plan <png>                      map of heights and rock seen from above
//   tiles <dir> <part> <parts>      rock as tiles with three levels of detail
//   pack <dir>                      writes data/rock.txt
//   terrain                         writes data/sculpt.txt, data/paint.txt and data/places.json
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { encode, decode, toText, type Source } from '../../red-canyon/codec';
import { load, store, tidy } from '../../red-canyon/bake/files';
import { coarser, contour, levels, TILE } from '../../red-canyon/bake/mesh';
import { clamp, fbm2, hash, lerp, n2, smooth } from '../../red-canyon/bake/noise';
import { png } from '../../red-canyon/bake/png';
import { CASTLE, CHIMNEYS, CHURCH, FAR, FIELDS, FIN, HOTEL, HOUSE, houseKind, houseYaw, SPAWN, TRACKS, TUNNEL, TWIN, VILLAGE, type XZ } from '../plan';
import { BLOCKS, bare, churchFloor, CHURCH_YAW, footDistance, footOf, ground, HALLS, HOTEL_ROOMS, HOUSE_YAW, houseFloor, PLACES, reliefAt, rock, shade, stoneAt, teethCount } from './field';

const DATA = 'src/maps/cappadocia/data', [step, ...arg] = process.argv.slice(2) as [string, ...string[]];
const Y0 = -8, Y1 = 113, REACH = 512;
/** Finer lattice where people have cut the stone and where one flies at arm's length: distance of a tile to the things that need it. */
const span = (x: number, z: number, cx: number, cz: number): number => Math.hypot(Math.max(0, Math.abs(x - cx) - TILE / 2), Math.max(0, Math.abs(z - cz) - TILE / 2));
const near = (cx: number, cz: number): boolean => ([[CHURCH, 21], [HOUSE, 15], [HOTEL, 24], [FIN, 25], [{ x: TUNNEL.a[0], z: TUNNEL.a[2] }, 8], [{ x: TUNNEL.b[0], z: TUNNEL.b[2] + 14 }, 8], [{ x: 50, z: 62 }, 8]] as const).some(([o, r]) => span(o.x, o.z, cx, cz) < r);

if (step === 'plan') {
  const W = 1024, img = new Uint8Array(W * W * 3);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const x = i - 512, z = j - 512, h = reliefAt(x, z), l = 0.75 + (h - reliefAt(x + 1, z)) * 0.28 + (h - reliefAt(x, z + 1)) * 0.1, w = stoneAt(x, z), q = (j * W + i) * 3, v = clamp(l * (0.45 + h / 75), 0, 1) * 255; let k = 0; for (const c of [...CHIMNEYS, { ...CASTLE, r: 30 }, TWIN]) if (Math.hypot(c.x - x, c.z - z) < c.r) k = 1; img[q] = k ? 230 : v; img[q + 1] = v * (w > 0 ? 0.85 : 1); img[q + 2] = v * (w > 0 ? 0.7 : 0.55); if (x % 100 === 0 || z % 100 === 0) img[q + 2] = 200; if (Math.abs(Math.hypot(x, z) - 430) < 1) img[q] = 255; }
  for (const t of TRACKS) for (const [x, z] of t) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = ((z + 512 + a) * W + x + 512 + b) * 3; if (q > 0 && q < img.length) img.set([255, 255, 0], q); }
  for (const p of PLACES) { const q = (Math.round(p.z + 512) * W + Math.round(p.x + 512)) * 3; img.set([255, 0, 255], q); }
  writeFileSync(arg[0]!, png(W, W, img)); console.log('teeth', teethCount, 'places', PLACES.length);
}
if (step === 'tiles') {
  const [dir, part, parts, box] = arg as [string, string, string, string | undefined], [x0, z0, x1, z1] = (box ?? '-528,-528,528,528').split(',').map(Number) as [number, number, number, number]; mkdirSync(dir, { recursive: true });
  let k = 0; const sum = [0, 0, 0], t0 = Date.now();
  for (let j = Math.floor(z0 / TILE); j < z1 / TILE; j++) for (let i = Math.floor(x0 / TILE); i < x1 / TILE; i++) {
    if (k++ % Number(parts) !== Number(part)) continue;
    const cx = (i + 0.5) * TILE, cz = (j + 0.5) * TILE, R = Math.hypot(cx, cz), far = R > 400, fine = near(cx, cz), fort = span(CASTLE.x, CASTLE.z, cx, cz) < 52 || span(TWIN.x, TWIN.z, cx, cz) < 18, slim = CHIMNEYS.some((c) => c.kind !== 'cone' && span(c.x, c.z, cx, cz) < c.r * 1.3), h = far ? 1 : fine ? 0.3 : fort || slim ? 0.4 : 0.5, file = `${dir}/${i}_${j}.bin`;
    if (Math.abs(cx) > REACH || Math.abs(cz) > REACH) continue;
    const raw = contour(i * TILE, j * TILE, h, TILE, rock, ground, bare, Y1, Y0); if (!raw.idx.length) { writeFileSync(file, store([])); continue; }
    const l = await levels(raw, [{ ratio: slim ? 0.1 : 0.05, error: far ? 0.25 : fine ? 0.045 : slim ? 0.04 : 0.075, colour: 0.1 }], rock, shade);
    const r = (await coarser(l[0]!, i * TILE, j * TILE, TILE, [{ ratio: 0.05, error: far ? 0.6 : fine ? 0.11 : fort || slim ? 0.15 : R > 300 ? 0.32 : 0.2, colour: 0.1, grain: 0.16, lock: true }, { ratio: 0.05, error: 0.55, colour: 0.2, grain: 0.32, soft: 2 }, { ratio: 0.01, error: 1.4, colour: 0.6, grain: 0.8, soft: 8 }], rock)).filter((q) => q.index.length);
    r.forEach((q, n) => { sum[n]! += q.index.length / 3; }); writeFileSync(file, store(r));
    if (box) console.log(i, j, raw.idx.length / 3, r.map((q) => q.index.length / 3).join(' '), `${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  console.log('part', part, sum.join(' '), `${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
if (step === 'pack') {
  const dir = arg[0]!, tiles: Source[] = [], sum = [0, 0, 0];
  for (const f of readdirSync(dir).sort()) { const l = load(`${dir}/${f}`); if (!l.length) continue; const [i, j] = f.replace('.bin', '').split('_').map(Number) as [number, number], v = (Math.hypot((i + 0.5) * TILE, (j + 0.5) * TILE) > 470 ? l.slice(1) : l).map(tidy); v.forEach((q, n) => { sum[n + 3 - v.length]! += q.index.length / 3; }); tiles.push({ key: `${i}_${j}`, x: i * TILE, z: j * TILE, y: -8, levels: v }); }
  const text = encode(tiles); writeFileSync(`${DATA}/rock.txt`, text); const t0 = Date.now(); decode(text); console.log(tiles.length, 'tiles', sum, 'text MB', (text.length / 1e6).toFixed(2), 'deflated', ((text.length * 0.75) / 1e6).toFixed(2), 'decode ms', Date.now() - t0);
}
if (step === 'terrain') {
  const R = 1025, h = new Int16Array(R * R); for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) h[j * R + i] = Math.round(ground(i - 512, j - 512) * 50) * 2;
  const s = toText(deflateRawSync(Buffer.from(h.buffer), { level: 9 })); writeFileSync(`${DATA}/sculpt.txt`, s);
  const P = 512, m = new Uint8Array(P * P * 4), put = (q: number, k: number, v: number): void => { m[q * 4 + k] = Math.round(clamp(v) * 31) * 8.2; };
  const track = new Float32Array(P * P).fill(99); for (const t of TRACKS) for (let k = 0; k + 1 < t.length; k++) { const a = t[k]!, b = t[k + 1]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) { const x = (i / (P - 1) - 0.5) * 1024 + 4 * n2(i / 13, j / 13, 210), z = (j / (P - 1) - 0.5) * 1024 + 4 * n2(i / 13, j / 13, 211), u = clamp(((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / (L * L)), d = Math.hypot(x - a[0] - u * (b[0] - a[0]), z - a[1] - u * (b[1] - a[1])); if (d < track[j * P + i]!) track[j * P + i] = d; } }
  /** Distance to a set of segments, worked out only near each of them. */
  const near = (out: Float32Array, a: XZ, b: XZ, reach: number): void => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, px = (v: number): number => Math.round((v / 1024 + 0.5) * (P - 1)); for (let j = Math.max(0, px(Math.min(a[1], b[1]) - reach)); j <= Math.min(P - 1, px(Math.max(a[1], b[1]) + reach)); j++) for (let i = Math.max(0, px(Math.min(a[0], b[0]) - reach)); i <= Math.min(P - 1, px(Math.max(a[0], b[0]) + reach)); i++) { const x = (i / (P - 1) - 0.5) * 1024, z = (j / (P - 1) - 0.5) * 1024, u = clamp(((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / (L * L)), d = Math.hypot(x - a[0] - u * (b[0] - a[0]), z - a[1] - u * (b[1] - a[1])); if (d < out[j * P + i]!) out[j * P + i] = d; } };
  // Lanes of the village: from the forecourt of every house to its nearest neighbours, a tree of short paths over the hill
  const edges: [XZ, XZ][] = [], walls: number[][] = [], lane = new Float32Array(P * P).fill(99), gates = VILLAGE.map(([x, z], i): XZ => { const h = houseKind(i), a = (houseYaw(i) * Math.PI) / 180, v = -(h.depth / 2 + h.yard + 1.6); return [x + v * Math.sin(a), z + v * Math.cos(a)]; });
  { const up = gates.map((_, i) => i), root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i]!))), pairs: [number, number, number][] = [];
    gates.forEach((a, i) => gates.forEach((b, j) => { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (j > i && d < 34) pairs.push([d, i, j]); }));
    pairs.sort((a, b) => a[0] - b[0]); for (const [d, i, j] of pairs) { const ri = root(i), rj = root(j); if (ri !== rj || d < 14) { up[ri] = rj; near(lane, gates[i]!, gates[j]!, 4); edges.push([gates[i]!, gates[j]!]); } } }
  // Where a lane runs across the slope, a dry wall holds it on the low side; none through the houses and their forecourts
  const inHouse = (x: number, z: number): boolean => VILLAGE.some(([hx, hz], i) => { const h = houseKind(i), a = (houseYaw(i) * Math.PI) / 180, dx = x - hx, dz = z - hz, u = dx * Math.cos(a) - dz * Math.sin(a), v = dx * Math.sin(a) + dz * Math.cos(a); return Math.abs(u) < h.width / 2 + 1.4 && v > -(h.depth / 2 + h.yard + 2.4) && v < h.depth / 2 + 1; });
  for (const [a, b] of edges) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, n = Math.max(1, Math.round(L / 3.2)), yaw = Math.round((Math.atan2(-(b[1] - a[1]), b[0] - a[0]) * 1800) / Math.PI) / 10;
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t), g = ground(x, z), l = ground(x + nx * 3, z + nz * 3), r = ground(x - nx * 3, z - nz * 3), side = l < r ? 1 : -1, low = Math.min(l, r); if (g - low < 0.55) continue;
      const wx = x + nx * side * 1.8, wz = z + nz * side * 1.8; if (inHouse(wx, wz) || stoneAt(wx, wz) > 0.3) continue; walls.push([wx, wz, yaw, L / n + 0.25, g + 0.45, low - 0.7]); } }
  // Hollows of the plateau: darker soil and scrub along their beds
  const hollow = new Float32Array(P * P).fill(99); for (const f of FAR) for (let k = 0; k + 1 < f.length; k++) near(hollow, [f[k]![0], f[k]![1]], [f[k + 1]![0], f[k + 1]![1]], 24);
  for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) {
    const x = (i / (P - 1) - 0.5) * 1024, z = (j / (P - 1) - 0.5) * 1024, q = j * P + i, d = footDistance(x, z), w = fbm2(x / 37, z / 37, 3, 201), n = n2(x / 8, z / 8, 200), st = stoneAt(x, z), town = smooth(104, 84, Math.hypot(x - CASTLE.x, z - CASTLE.z)), high = d > 12, field = Math.max(0, ...FIELDS.map((f) => { const c = Math.cos((f.yaw * Math.PI) / 180), g = Math.sin((f.yaw * Math.PI) / 180), u = (x - f.x) * c - (z - f.z) * g, v = (x - f.x) * g + (z - f.z) * c; return smooth(2.5, 0.5, Math.max(Math.abs(u) - f.hx, Math.abs(v) - f.hz)); }));
    put(q, 0, Math.max(smooth(2.6, 1.4, track[q]!), smooth(5.5, 1.5, Math.hypot(x - SPAWN[0], z - SPAWN[1])), 0.85 * smooth(2.1, 1, lane[q]! + 0.6 * n)));                            // dirt road, pale and dusty
    // Parcels on the plateau: strips of uneven width in a grid that turns slowly, tilled, stubble, green or left dry, with a bank of dry grass between them
    const pa = 0.32 + 0.3 * n2(x / 420, z / 420, 215), cu = x * Math.cos(pa) + z * Math.sin(pa), cv = -x * Math.sin(pa) + z * Math.cos(pa), row = Math.floor(cv / 52), wid = 26 + 22 * hash(row, 7, 216), cu2 = cu + row * 17.3, col = Math.floor(cu2 / wid);
    const kind = hash(col, row, 217), edge = Math.min(cu2 - col * wid, (col + 1) * wid - cu2, cv - row * 52, (row + 1) * 52 - cv), farm = high ? (1 - town) * smooth(14, 40, d) * (1 - Math.min(1, st * 2)) * (1 - field) * smooth(0.8, 2.6, edge + 0.8 * n) : 0, dip = high ? smooth(22, 5, hollow[q]! + 6 * n) : 0;
    put(q, 1, (1 - field) * Math.max(st * 1.4, high ? 0.9 * smooth(22, 9, d + 6 * n) + 0.8 * town : smooth(-9, 1, d + 5 * n) * 0.8, 0.7 * smooth(0.12, 0.36, w) * (1 - dip), kind > 0.5 && kind < 0.64 ? 0.6 * farm : 0));   // washed-out tuff, pale stubble
    put(q, 2, high ? Math.max(field, smooth(0.0, 0.3, fbm2(x / 90, z / 90, 2, 203)) * (1 - town) * 0.5 * (1 - farm), kind < 0.34 ? 0.9 * farm : kind < 0.5 ? 0.5 * farm : 0, 0.8 * dip) : smooth(-14, -24, d + 4 * n) * smooth(0.25, -0.15, w));     // tilled soil of the gardens, dark beds of the hollows
    put(q, 3, high ? Math.max(kind > 0.82 ? 0.5 * farm : 0, 0.45 * dip * smooth(-0.1, 0.3, n2(x / 30, z / 30, 218))) : smooth(-10, -20, d) * smooth(-0.05, 0.3, n2(x / 45, z / 45, 207)));          // green patches along the stream bed, green crops
  }
  const t = toText(deflateRawSync(Buffer.from(m.buffer), { level: 9 })); writeFileSync(`${DATA}/paint.txt`, t);
  const r2 = (v: number): number => Math.round(v * 100) / 100;
  writeFileSync(`${DATA}/places.json`, JSON.stringify({ places: PLACES.map((p) => [p.kind, r2(p.x), r2(p.y), r2(p.z), Math.round(p.yaw * 10) / 10, r2(p.w), r2(p.h), p.seed]), foot: Object.fromEntries(CHIMNEYS.map((c) => [c.id, r2(footOf(c.id))])), churchFloor: r2(churchFloor), churchYaw: CHURCH_YAW, houseFloor: r2(houseFloor), houseYaw: HOUSE_YAW, rooms: HOTEL_ROOMS.map((a) => [a.x, a.y, a.z, a.w, a.h].map(r2)), halls: HALLS.map((a) => [a.x, a.y, a.z, a.yaw, a.w, a.h, a.l].map(r2)), walls: walls.map((w) => w.map(r2)), blocks: BLOCKS.map((l) => [r2(l.x), r2(reliefAt(l.x, l.z)), r2(l.z), r2(l.s), Math.round(l.seed)]) }));
  console.log('sculpt', (s.length / 1e6).toFixed(2), 'paint', (t.length / 1e6).toFixed(2), 'places', PLACES.length, 'walls', walls.length, 'blocks', BLOCKS.length);
}
