// The town as streets, terraces and yards. Along every street the houses stand in short terraces with a pavement in front; behind each house
// a walled yard, behind the yards a back lane, and across the lane a second row that faces it. Alleys between the terraces join the street to
// the lane. In the west the villas stand alone in walled gardens. The terrain paint (paint1 pavement, paint2 yards) comes from the same plan.
import { BEACHES, BOCA, BRIDGE, CASA, CITADEL, facing, FORT, ground, HALL, land, LH, MOLE, near, onRoad, PALACE, polyDist, ROADS, SIZE, smooth, TOWER, type XZ } from './plan';
import { deflateSync } from 'fflate';

export interface Lot {
  id: string; x: number; z: number; yaw: number; y: number; w: number; d: number; floors: number; paint: string; trim: string; tiles: string; roof: 'hip' | 'gable' | 'flat' | 'parapet';
  balcony: boolean; seed: number; party: number; yard: number; wing: number; tower: boolean; g0: number; gx: number; gz: number; age: number; shutters: number; villa: boolean;
}
/** A painted strip: lane, alley, pavement. */
export interface Strip { a: XZ; b: XZ; w: number }

const seeded = (seed: number): (() => number) => { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** Kept free of houses: the monuments, the park of the palace, the Boca terraces, the square of the town hall, the beach of Ribeira, the quarter of the lighthouse (drawn by hand). */
export const ZONES: [number, number, number][] = [[LH[0], LH[1], 36], [CASA[0], CASA[1], 18], [PALACE[0] - 6, PALACE[1] + 2, 28], [84, 10, 34], [BOCA.x + 6, BOCA.z - 18, 48], [HALL[0] + 10, HALL[1], 30], [172, -262, 40], [TOWER[0], TOWER[1], 12], [BRIDGE.x, BRIDGE.z, 24], [82, 128, 22]];
type Box = { x: number; z: number; yaw: number; w: number; d: number };
const corners = (b: Box, m = 0): XZ[] => { const a = (b.yaw * Math.PI) / 180, fx = -Math.sin(a), fz = -Math.cos(a), rx = Math.cos(a), rz = -Math.sin(a); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [b.x + rx * u * (b.w / 2 + m) + fx * v * (b.d / 2 + m), b.z + rz * u * (b.w / 2 + m) + fz * v * (b.d / 2 + m)] as XZ); };
const apart = (A: XZ[], B: XZ[]): boolean => { for (const P of [A, B]) for (let i = 0; i < 4; i++) { const a = P[i]!, c = P[(i + 1) % 4]!, nx = c[1] - a[1], nz = a[0] - c[0], pa = A.map((p) => p[0] * nx + p[1] * nz), pb = B.map((p) => p[0] * nx + p[1] * nz); if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa)) return true; } return false; };

/** Paints of the walls: mostly lime white and cream, faded ochre and yellow, a few pinks, greys and blues. */
const PAINTS = ['white', 'white', 'white', 'cream', 'white', 'ochre', 'white', 'pink', 'cream', 'white', 'yellow', 'grey', 'white', 'blue', 'white', 'rose', 'cream', 'white', 'ochre', 'cream'];
const TRIMS = ['stone', 'stone', 'ochre', 'grey', 'blue', 'stone', 'green', 'white'];
const TILES = ['none', 'none', 'none', 'none', 'blue', 'none', 'none', 'none', 'none', 'yellow', 'none', 'none', 'none', 'none', 'green', 'none', 'none', 'none', 'white', 'none'];

let memo: { lots: Lot[]; strips: Strip[]; yards: XZ[][] } | undefined;
export function town(): { lots: Lot[]; strips: Strip[]; yards: XZ[][] } {
  if (memo) return memo;
  const r = seeded(1867), lots: Lot[] = [], strips: Strip[] = [], yards: XZ[][] = [], boxes: Box[] = [];
  const free = (box: Box, m: number): boolean => boxes.every((o) => apart(corners(o, m), corners(box, m)));
  const fits = (box: Box, keep: number): boolean => { const cs = corners(box); return [...cs, [box.x, box.z] as XZ].every(([x, z]) => land(x, z, keep) && !onRoad(x, z, 0.4) && polyDist(CITADEL, x, z) > 8 && !ZONES.some(([zx, zz, zr]) => Math.hypot(x - zx, z - zz) < zr)) && Math.hypot(box.x, box.z) < 372; };
  /** Places a house whose front middle is at p, facing (fx, fz); the plot reaches `back` metres behind the front. */
  const place = (p: XZ, ux: number, uz: number, nx: number, nz: number, w: number, d: number, back: number, villa: boolean, row: number, party: number, wide = 0): Lot | null => {
    const plot: Box = { x: p[0] + nx * (back / 2), z: p[1] + nz * (back / 2), yaw: facing(-nx, -nz), w: w + wide * 2, d: back };
    const house: Box = { x: p[0] + nx * (d / 2), z: p[1] + nz * (d / 2), yaw: plot.yaw, w, d };
    if (!fits(plot, villa ? 2.5 : 1.5) || !free(plot, villa ? 1.5 : -0.05)) return null;
    const cs = corners(house), hs = cs.map(([x, z]) => ground(x, z)), lo = Math.min(...hs), hi = Math.max(...hs);
    if (hi - lo > 1.7) return null;
    // The yard too stays on fairly level ground: no plot hangs over the edge of a cliff or the cove
    { const pc = corners(plot), ps = [...pc, ...pc.map((q, i): XZ => [(q[0] + pc[(i + 1) % 4]![0]) / 2, (q[1] + pc[(i + 1) % 4]![1]) / 2]), [plot.x, plot.z] as XZ].map(([x, z]) => ground(x, z)); if (Math.max(...ps) - Math.min(...ps) > 2.4) return null; }
    boxes.push(plot);
    // Floor level: never more than 0.6 m buried on the high side; the ground as a plane in the frame of the house
    const y = Math.max(lo + 0.15, hi - 0.6), a = (plot.yaw * Math.PI) / 180, rx = Math.cos(a), rz = -Math.sin(a), fx = -Math.sin(a), fz = -Math.cos(a);
    const gc = ground(house.x, house.z), sx = (ground(house.x + rx * 2, house.z + rz * 2) - ground(house.x - rx * 2, house.z - rz * 2)) / 4, sz = (ground(house.x - fx * 2, house.z - fz * 2) - ground(house.x + fx * 2, house.z + fz * 2)) / 4;
    const k = lots.length, floors = villa ? 2 : row === 1 ? 2 + Math.floor(r() * 1.6) : 2 + Math.floor(r() * 2.3), roofs = villa ? ['hip', 'hip', 'hip', 'flat'] : party ? ['gable', 'gable', 'hip', 'parapet', 'gable', 'flat', 'parapet'] : ['hip', 'hip', 'gable', 'flat', 'parapet'];
    const lot: Lot = {
      id: `h${k}`, x: house.x, z: house.z, yaw: house.yaw, y, w, d, floors, paint: PAINTS[Math.floor(r() * PAINTS.length)]!, trim: TRIMS[Math.floor(r() * TRIMS.length)]!, tiles: villa ? 'none' : TILES[Math.floor(r() * TILES.length)]!,
      roof: roofs[Math.floor(r() * roofs.length)] as Lot['roof'], balcony: r() < 0.6, seed: 1 + (k % 97), party, yard: Math.max(0, back - d), wing: !villa && back - d > 6.5 && r() < 0.35 ? 1 + Math.floor(r() * 2) : 0, tower: villa && r() < 0.4,
      g0: +(gc - y).toFixed(2), gx: +sx.toFixed(3), gz: +sz.toFixed(3), age: +(0.35 + r() * 0.55).toFixed(2), shutters: villa ? 0 : -1, villa,
    };
    // A wing shares no wall: keep it on the side without a neighbour
    if (lot.wing && party & lot.wing) lot.wing = party & 1 ? 2 : 1;
    if (lot.wing && party === 3) lot.wing = 0;
    lots.push(lot);
    if (back - d > 0.5) yards.push([0, 1, 2, 3].map((i) => { const u = i === 1 || i === 2 ? 1 : -1, v = i >= 2 ? back : d; return [p[0] + ux * u * (w / 2) + nx * v, p[1] + uz * u * (w / 2) + nz * v] as XZ; }));
    return lot;
  };
  for (const road of ROADS) for (const side of [1, -1]) {
    const pts = road.pts, e0 = road.w / 2;
    for (let s = 0; s + 1 < pts.length; s++) {
      const a = pts[s]!, b = pts[s + 1]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, nx = -uz * side, nz = ux * side, villa = (a[0] + b[0]) / 2 < -150 && (a[1] + b[1]) / 2 > -100;
      const at = (t: number, off: number): XZ => [a[0] + ux * t + nx * off, a[1] + uz * t + nz * off];
      if (villa) {
        // Villas: a house in a garden, set back from the road, the walls of the plot along the road
        for (let t = 4; t < len - 6;) {
          const w = 10 + Math.floor(r() * 3) * 2, d = 10 + Math.floor(r() * 2) * 2, set = 5 + r() * 5, back = d + 6 + r() * 4, lot = place(at(t + w / 2 + 4, e0 + 1.8 + set), ux, uz, nx, nz, w, d, back, true, 0, 0, 4);
          if (!lot) { t += 2; continue; }
          strips.push({ a: at(t + w / 2 + 4, e0), b: at(t + w / 2 + 4, e0 + 1.8 + set), w: 2.2 });
          t += w + 8 + 6 + r() * 10;
        }
        continue;
      }
      // Two rows: the first on the street, the second across the back lane
      for (const row of [0, 1]) {
        const front = row ? e0 + 1.8 + 16 + 3.4 + 0.4 : e0 + 1.8, depth = row ? 15 : 16;
        let t = 2, prev = false, groupStart = 0, inGroup = 0, groupSize = 2 + Math.floor(r() * 4), lastLot: Lot | null = null;
        while (t < len - 3) {
          const w = [6, 7, 7.5, 8, 9, 10][Math.floor(r() * 6)]!, d = row ? 8 + Math.floor(r() * 3) : [8, 9, 10, 11][Math.floor(r() * 4)]!;
          const lot = t + w < len - 1 ? place(at(t + w / 2, front), ux, uz, nx, nz, w, d, depth, false, row, prev ? (side > 0 ? 1 : 2) : 0) : null;
          if (!lot) {
            if (prev && lastLot) { strips.push({ a: at(groupStart, e0 + 17.8 + 1.7), b: at(t, e0 + 17.8 + 1.7), w: 3.4 }); }
            prev = false; inGroup = 0; t += 1.5; continue;
          }
          // The side towards the previous house of the terrace is shared, so is the previous house's side towards this one
          if (prev && lastLot) lastLot.party |= side > 0 ? 2 : 1;
          if (!prev) groupStart = t;
          prev = true; lastLot = lot; inGroup++; t += w;
          if (inGroup >= groupSize) {
            // End of the terrace: an alley from the street to the lane
            const gap = 2.6 + r() * 2;
            strips.push({ a: at(groupStart, e0 + 17.8 + 1.7), b: at(t, e0 + 17.8 + 1.7), w: 3.4 });
            if (row === 0) strips.push({ a: at(t + gap / 2, e0), b: at(t + gap / 2, e0 + 21.6), w: gap });
            t += gap; prev = false; inGroup = 0; groupSize = 2 + Math.floor(r() * 4);
          }
        }
        if (prev) strips.push({ a: at(groupStart, e0 + 17.8 + 1.7), b: at(t, e0 + 17.8 + 1.7), w: 3.4 });
      }
    }
  }
  return (memo = { lots, strips, yards });
}

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const DEG = Math.PI / 180;
function pack(bytes: Uint8Array): string {
  const z = deflateSync(bytes, { level: 1 }); let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
}
const inQuad = (q: XZ[], x: number, z: number): boolean => { let c = false; for (let i = 0, j = 3; i < 4; j = i++) { const [a, b] = q[i]!, [d, e] = q[j]!; if (b > z !== e > z && x < ((d - a) * (z - b)) / (e - b) + a) c = !c; } return c; };

/** Extra paved places drawn by hand: [x, z, radius]. The square by the lighthouse, the forecourt of the Casa. */
export const PLAZAS: [number, number, number][] = [[78, 128, 15], [66, 124, 9]];

/** Signed distance to a box of half sizes hx, hz around the origin. */
const rectDist = (x: number, z: number, hx: number, hz: number): number => { const qx = Math.abs(x) - hx, qz = Math.abs(z) - hz; return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0); };
/** The gravel walks of the palace park, beyond the one around the house. */
const PARK_WALKS: XZ[][] = [[[58, 27.3], [66, 12], [78, -12]], [[73.2, 40], [93, 46]], [[42.8, 45], [37.5, 48]]];

/** paint0 sand and the gravel of the park, paint1 the pavement of streets, lanes and squares, paint2 the paved yards, the worn flags in the fort and the rubble core under the armour of the breakwater. */
export function paint(): string {
  const FORTW: XZ[] = FORT.map(([x, z]) => [x + LH[0], z + LH[1]]);
  const n = 512, d = new Uint8Array(n * n * 4), { strips, yards } = town(), cell = SIZE / (n - 1);
  const px = (x: number): number => (x / SIZE + 0.5) * (n - 1);
  // Strips and yards are stamped into their own buffers first, only where they lie
  const lane = new Float32Array(n * n), yard = new Float32Array(n * n);
  for (const s of strips) {
    const x0 = Math.max(0, Math.floor(px(Math.min(s.a[0], s.b[0]) - s.w))), x1 = Math.min(n - 1, Math.ceil(px(Math.max(s.a[0], s.b[0]) + s.w))), z0 = Math.max(0, Math.floor(px(Math.min(s.a[1], s.b[1]) - s.w))), z1 = Math.min(n - 1, Math.ceil(px(Math.max(s.a[1], s.b[1]) + s.w)));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const x = (i / (n - 1) - 0.5) * SIZE, z = (j / (n - 1) - 0.5) * SIZE, q = near([s.a, s.b], x, z)[0]; lane[j * n + i] = Math.max(lane[j * n + i]!, smooth(s.w / 2 + cell * 0.6, s.w / 2 - cell * 0.4, q)); }
  }
  for (const q of yards) {
    const xs = q.map((p) => p[0]), zs = q.map((p) => p[1]);
    for (let j = Math.max(0, Math.floor(px(Math.min(...zs)))); j <= Math.min(n - 1, Math.ceil(px(Math.max(...zs)))); j++) for (let i = Math.max(0, Math.floor(px(Math.min(...xs)))); i <= Math.min(n - 1, Math.ceil(px(Math.max(...xs)))); i++) {
      const x = (i / (n - 1) - 0.5) * SIZE, z = (j / (n - 1) - 0.5) * SIZE; if (inQuad(q, x, z)) yard[j * n + i] = 1;
    }
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * SIZE, z = (j / (n - 1) - 0.5) * SIZE, q = (j * n + i) * 4, y = ground(x, z);
    const nm = near(MOLE, x, z), core = nm[0] >= 4.6 && nm[0] < 16 && nm[1] > 0.2 && nm[1] < MOLE.length - 1.02 ? 1 : 0;
    const sand = BEACHES.some((b) => { const a = b.yaw * DEG, u = (x - b.x) * Math.cos(a) - (z - b.z) * Math.sin(a), v = (x - b.x) * Math.sin(a) + (z - b.z) * Math.cos(a); return Math.hypot(u / (b.a + 4), v / (b.b + 3)) < 1; }) && y < 3.6;
    // Streets with their pavements
    let road = 0; for (const r of ROADS) road = Math.max(road, smooth(r.w / 2 + 2.2, r.w / 2 + 1.0, near(r.pts, x, z)[0]));
    const square = Math.max(
      smooth(30, 24, Math.hypot(x - HALL[0] - 10, z - HALL[1])), smooth(0.4, -1.4, polyDist(FORTW, x, z)),
      smooth(27, 24, Math.abs(x - BOCA.x)) * smooth(10.5, 12.5, Math.abs(x - BOCA.x)) * smooth(-15, -12, z - BOCA.z) * smooth(7, 4, z - BOCA.z),
      polyDist(CITADEL, x, z) < -6 && Math.abs(x - 205) < 62 && Math.abs(z + 90) < 36 ? 1 : 0, (nm[0] < 4.6 ? 1 : 0), x > 112 && z < 2 && z > -34 && y < 4 ? 1 : 0,
      ...PLAZAS.map(([px_, pz, pr]) => smooth(pr + 1.5, pr - 1, Math.hypot(x - px_, z - pz))) , lane[j * n + i]! * (y > 2.4 ? 1 : 0),
    );
    const paved = clamp(Math.max(road, square)) * (sand ? 0 : 1);
    // In the fort a band of worn flags along the foot of the walls and two flagged walks: from the gate to the tower, from the tower to the battery
    const pd = polyDist(FORTW, x, z), rx = x - LH[0], rz = z - LH[1];
    const flags = pd < 0.4 ? Math.max(smooth(-4.6, -3.3, pd), smooth(1.9, 1.0, near([[3, -19], [0, -2]], rx, rz)[0]), smooth(1.7, 0.9, near([[1, 3], [14, 24.5]], rx, rz)[0])) * paved : 0;
    const yd = Math.max(Math.max(yard[j * n + i]! * (y > 2 ? 1 : 0), core) * (1 - paved), flags);
    // Gravel walks in the palace park: around the house, north under the pines, east to the road, west to the tower
    const pr = rectDist(x - PALACE[0] - 2, z - PALACE[1] + 2, 11, 6.5), walk = y > 4 ? Math.max(smooth(1.6, 0.8, Math.abs(pr - 4.2)), ...PARK_WALKS.map((w) => smooth(1.5, 0.7, near(w, x, z)[0]))) * (1 - paved) : 0;
    d[q] = sand ? 255 : 255 * walk; d[q + 1] = 255 * paved; d[q + 2] = 255 * clamp(yd);
  }
  return pack(d);
}
