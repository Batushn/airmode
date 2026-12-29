// The drawing of Cascais: +x is east, +z south, metres, the sea lies at 0. The Atlantic is in the south, the bay of Cascais in the east.
//
// True to the place
// - Positions from OpenStreetMap (nominatim, looked at for directions and distances), measured from the Santa Marta lighthouse: Casa de Santa Maria 80 m north,
//   Santa Marta beach 170 m north-north-west at the head of a narrow cove, the Castro Guimarães palace beside the beach on its east side, the Cidadela 190 m east
//   and 270-460 m north, the marina east of the lighthouse below the citadel, Praia da Ribeira 700 m north with the town hall right behind it, Boca do Inferno
//   820 m west and 80 m north.
// - Farol de Santa Marta, https://en.wikipedia.org/wiki/Santa_Marta_Lighthouse: square masonry tower of 1867, raised by 8 m in 1936 to 20 m, focal height 25 m, white
//   tiles with blue bands, red lantern. From photographs: two blue bands, grey stone quoins and a stone strip down the middle of every face, a corbelled gallery
//   with a railing, a watch room with one window a side, a second gallery, the red lantern with its dome and vane. The fort of the 1640s around it: whitewashed
//   battery walls on the rocks, the old quarters with a pyramid roof, palms.
// - Palácio dos Condes de Castro Guimarães (Torre de São Sebastião, 1900, Francisco Vilaça): ochre house of two to four floors with grey stone dressings, a square
//   ashlar tower whose foot stands on the rocks of the cove, machicolations, an octagonal turret with a spire of green and white tiles
//   (https://en.wikipedia.org/wiki/Pal%C3%A1cio_dos_Condes_de_Castro_Guimar%C3%A3es and photographs on Wikimedia Commons).
// - Boca do Inferno: a sea cave in limestone whose roof fell in; the sea runs into the chasm and throws spray (https://pt.wikipedia.org/wiki/Boca_do_Inferno_(Cascais)).
//   The chasm reaches about 24 m back from the cliff line, a bridge of the cave roof spans its mouth, terraces with railings look down from both sides.
//   Cliffs of pale and ochre limestone in thin layers, viewing terraces above, the coast road behind.
// - Cidadela: walls of grey-beige stone with a batter, a round cordon, a parapet with embrasures and round sentry boxes with domes at the salients, stone pines
//   behind (photographs, https://en.wikipedia.org/wiki/Citadel_of_Cascais).
// - The sun of a clear morning stands in the east-south-east over the bay: the lighthouse, the citadel and the town show their lit side to the marina.
// Changed
// - Boca do Inferno lies 330 m west of the lighthouse (820 m in reality), the beach of Ribeira 410 m north (700 m), the cove is 170 m long, a little straighter
//   than the real one. The marina is smaller, its breakwater simpler. The citadel is drawn as one bastioned trace, the buildings inside are summarised.
// - The stone road bridge crosses the cove just seaward of the beach, with an arch a drone fits through. Houses and villas are free inventions in the manner of
//   the town: lime-washed walls a little off white or in faded ochre, pink and grey, stone or painted dressings, shutters and blinds, terracotta roofs with
//   eave tiles and chimneys, some fronts with tiles. The street plan is invented (cascais/lots.ts): short terraces along the streets, walled yards behind
//   them, back lanes and alleys between, villas in walled gardens in the west. No shop or hotel names.
// - The fort's walls, the lighthouse's stone and the palace tower are weathered by hand (damp and weed at the foot, runs of dirt, salt), the courtyard of
//   the fort is furnished with invented things: two old guns, benches, lanterns, raised beds, a cabinet and an aerial mast. The keeper's quarters have a
//   roof of tiles (the real one is lead grey), the courtyard has a band of worn flags along the walls and two flagged walks. The palace's stair arch to
//   the sand is left out; the gravel walks of its park and the trees and shrubs on its lawn are placed by eye.
// - The tiles of the lighthouse are drawn as smooth glazed white and blue, without the joints (a tile texture only gave stripes at a distance).
// - Beyond the square: the low limestone coast runs on to the west, the built-up Estoril shore across the bay (the town of the horizon, whitewashed), the
//   Serra de Sintra in the north at a third of its distance and a little more than half its height, so that it stands at its real angle. The coast
//   beyond the map is one straight line: it bends to the south-west where the real one turns north at Cabo Raso.
// - The marina's breakwater carries a parapet and an armour of limestone blocks on the side of the sea, a lighter apron of rubble on the side of the basin;
//   the quay under the citadel is a wall with bollards and ladders; the citadel holds a paved parade ground between wings that summarise the barracks, the
//   pousada and the palace. The boats of the marina are invented (cascais/boats.ts): sloops, motor cruisers, launches and inflatables moored stern to.
// - The open coast has wave-cut shelves of limestone at the foot of the cliffs and fallen blocks, in the manner of the real coast but not measured.
import { deflateSync } from 'fflate';
import type { TerrainOp, Vec3 } from '../../core/types';

export type XZ = [x: number, z: number];
export const SIZE = 900, N = 1025;
const DEG = Math.PI / 180;
/** Euler yaw that turns local -Z into the direction (dx, dz). */
export const facing = (dx: number, dz: number): number => Math.atan2(-dx, -dz) / DEG;

export const LH: XZ = [60, 152], FORT_Y = 7.2;
export const CASA: XZ = [66, 110], CASA_Y = 8.6;
/** The battery of the fort around the tower, from the tower. */
export const FORT: XZ[] = [[-14, -14], [4, -19], [20, -13], [27, 3], [22, 20], [6, 29], [-10, 25], [-18, 9]];
const FORTW: XZ[] = FORT.map(([x, z]) => [x + LH[0], z + LH[1]]);
export const BRIDGE = { x: 25, z: 66, y: 10.2, span: 18, len: 36 } as const;
export const PALACE: XZ = [56, 40], PALACE_Y = 9.4, TOWER: XZ = [33, 49];
export const BOCA = { x: -268, z: 64, top: 19 } as const;
export const CITADEL: XZ[] = [[112, -32], [200, -34], [286, -30], [300, -70], [292, -112], [276, -150], [205, -152], [128, -142], [104, -96]];
export const CIT_Y = 12.4, QUAY_Y = 2.6;
/** The quay along the foot of the citadel; its wall stands at z1 + 1 with the basin in front. */
export const QUAY = { x0: 117, x1: 287, z0: -31, z1: -4 } as const;
export const RIBEIRA: XZ = [174, -262], HALL: XZ = [118, -262], SQUARE_Y = 4.2;
export const SPAWN: XZ = [168, 181], SPAWN_YAW = facing(-104, -32);

/** Shoreline from west to east, land on the left hand side. The cove and the marina basin are cut separately. */
const SHORE: XZ[] = [[-560, 28], [-470, 22], [-400, 34], [-336, 56], [-296, 74], [-280, 84], [-256, 86], [-232, 88], [-200, 98], [-160, 108], [-118, 118], [-76, 130], [-40, 146], [-8, 162], [18, 180], [44, 194], [64, 192], [82, 182], [94, 168],
  [100, 140], [106, 100], [110, 50], [114, 6], [118, -26], [200, -28], [284, -26], [298, -64], [292, -110], [278, -150], [240, -172], [204, -204], [188, -232], [184, -262], [192, -294], [222, -322], [262, -346], [314, -382], [376, -428], [452, -480], [560, -548]];
/** The cove of Santa Marta from its mouth to the beach, with its half width. */
export const COVE: [x: number, z: number, half: number][] = [[34, 214, 20], [33, 186, 13.5], [31, 150, 12], [30, 112, 11], [25, 84, 10], [21, 62, 10.5], [18, 46, 12], [16, 30, 10]];
/** Breakwater of the marina, crest of the promenade. */
export const MOLE: XZ[] = [[90, 172], [140, 184], [200, 186], [252, 176], [300, 152], [334, 116], [350, 80]], MOLE_Y = 5.2;
/** Beaches: centre, radius along and across, rotation, sand level at the back. */
export const BEACHES = [{ x: 172, z: -262, a: 44, b: 18, yaw: 8, back: 3.2 }, { x: 18, z: 42, a: 16, b: 10, yaw: 0, back: 1.6 }] as const;

/** Roads of the town and the coast: x, z. */
export const ROADS: { pts: XZ[]; w: number }[] = [
  { w: 7, pts: [[-470, -10], [-380, 10], [-310, 26], [-262, 32], [-200, 44], [-140, 52], [-80, 58], [-30, 64], [6, 66], [44, 66], [78, 64], [100, 40], [108, 0], [100, -60], [96, -120], [106, -180], [112, -230], [128, -290], [160, -330], [220, -360], [300, -400], [380, -450], [460, -500]] },
  { w: 6, pts: [[44, 66], [66, 92], [82, 122], [86, 150]] },
  { w: 5.5, pts: [[100, -60], [40, -70], [-30, -84], [-110, -90], [-200, -70], [-262, -30]] },
  { w: 5, pts: [[96, -120], [30, -150], [-50, -170], [-140, -190]] },
  { w: 5, pts: [[106, -180], [40, -220], [-30, -260], [-110, -300]] },
  { w: 5, pts: [[112, -230], [60, -300], [20, -360], [-20, -430]] },
  { w: 5, pts: [[128, -290], [110, -360], [96, -440]] },
  { w: 4.5, pts: [[-30, -84], [-40, -170], [-50, -250], [-60, -330]] },
  { w: 4.5, pts: [[40, -70], [44, -150], [40, -220]] },
  // Streets of the upper town towards Birre and the Rosário
  { w: 5, pts: [[-110, -90], [-170, -150], [-240, -205], [-300, -250]] },
  { w: 5, pts: [[-200, -70], [-250, -130], [-310, -180], [-360, -215]] },
  { w: 4.5, pts: [[-262, -30], [-320, -70], [-380, -100]] },
  { w: 4.5, pts: [[-50, -170], [-110, -230], [-170, -290], [-215, -320]] },
];

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const TABLE = (() => { const t = new Float32Array(65536); let s = 1867; for (let i = 0; i < t.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; t[i] = (s >>> 8) / 8388608 - 1; } return t; })();
/** Value noise, -1..1. */
export function noise(x: number, z: number, seed: number): number {
  const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), r = (p: number, q: number): number => TABLE[(p * 73 + q * 9277 + seed * 4099) & 65535]!;
  return lerp(lerp(r(i, j), r(i + 1, j), u), lerp(r(i, j + 1), r(i + 1, j + 1), u), v);
}
/** Distance to a line, where along it and on which side (1 left). */
export function near(p: readonly (readonly number[])[], x: number, z: number): [d: number, at: number, side: number] {
  let best = 1e18, at = 0, side = 1;
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i]!, b = p[i + 1]!, ex = b[0]! - a[0]!, ez = b[1]! - a[1]!, t = clamp(((x - a[0]!) * ex + (z - a[1]!) * ez) / (ex * ex + ez * ez)), dx = x - a[0]! - ex * t, dz = z - a[1]! - ez * t, d = dx * dx + dz * dz;
    if (d < best) { best = d; at = i + t; side = ex * dz - ez * dx > 0 ? -1 : 1; }
  }
  return [Math.sqrt(best), at, side];
}
export const inside = (p: readonly XZ[], x: number, z: number): boolean => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i]!, [d, e] = p[j]!; if (b > z !== e > z && x < ((d - a) * (z - b)) / (e - b) + a) c = !c; } return c; };
/** Signed distance to a closed polygon, negative inside. */
export const polyDist = (p: readonly XZ[], x: number, z: number): number => near([...p, p[0]!], x, z)[0] * (inside(p, x, z) ? -1 : 1);

/** Half width of the cove and the distance from its middle line. */
function cove(x: number, z: number): { d: number; half: number; at: number } {
  const [d, at] = near(COVE, x, z), k = Math.min(COVE.length - 2, Math.floor(at)), half = lerp(COVE[k]![2], COVE[k + 1]![2], at - k);
  return { d, half, at };
}
/** What the land aims for away from the edge. */
function top(x: number, z: number): number {
  let y = 9.5 + 0.06 * Math.max(0, -z - 60) + 1.6 * noise(x / 60, z / 60, 3) + 0.6 * noise(x / 17, z / 17, 4);
  // Higher ground around the Boca, lower on the way to the cove
  y += 8 * Math.exp(-((x - BOCA.x) ** 2 + (z - BOCA.z + 10) ** 2) / 6000) + 2.5 * smooth(-120, -300, x);
  return y;
}
/** Level ground: x, z, radius, blend, height. */
const PADS: [number, number, number, number, number][] = [
  [CASA[0], CASA[1], 12, 8, CASA_Y], [PALACE[0], PALACE[1], 16, 10, PALACE_Y], [HALL[0] + 8, HALL[1], 26, 14, SQUARE_Y + 0.2],
  [BOCA.x + 19, BOCA.z - 3, 7, 3, BOCA.top], [BOCA.x - 19, BOCA.z - 3, 7, 3, BOCA.top], [BOCA.x - 4, BOCA.z - 38, 18, 12, BOCA.top - 2.5], [SPAWN[0], SPAWN[1], 4, 1, MOLE_Y],
];

let grid: Float32Array | undefined;
function build(): Float32Array {
  const h = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i / (N - 1) - 0.5) * SIZE, z = (j / (N - 1) - 0.5) * SIZE;
    h[j * N + i] = shape(x, z);
  }
  return h;
}
function shape(x: number, z: number): number {
  const [ds, , side] = near(SHORE, x, z), rough = 3.2 * noise(x / 23, z / 23, 1) + 1.6 * noise(x / 9, z / 9, 2) + 0.6 * noise(x / 3.7, z / 3.7, 5);
  // Marina and quays have straight edges, the open coast is ragged
  const harbour = smooth(60, 30, near(MOLE, x, z)[0]) * (x > 100 ? 1 : 0) + (x > 110 && z < 20 && z > -160 ? 1 : 0), d = ds * side + rough * (1 - Math.min(1, harbour));
  const c = cove(x, z), inCove = c.at < COVE.length - 1.05 ? c.d - c.half + rough * 0.35 : 1e3;
  let P = top(x, z);
  const cit = polyDist(CITADEL, x, z);
  if (cit < 0) P = CIT_Y; else P = lerp(CIT_Y - 1.5, P, smooth(0, 30, cit));
  let y: number;
  const beach = BEACHES.reduce((m, b) => { const a = (b.yaw * DEG), u = (x - b.x) * Math.cos(a) - (z - b.z) * Math.sin(a), v = (x - b.x) * Math.sin(a) + (z - b.z) * Math.cos(a); return Math.max(m, 1 - Math.hypot(u / b.a, v / b.b)); }, 0);
  const edge = Math.min(d, inCove);
  if (edge <= 0) {
    // Sea floor: rocky shelves close to the cliffs, harbour basins dredged
    const deep = harbour > 0.5 ? -5.5 : -0.4 - 0.2 * -edge;
    y = Math.max(-14, deep) + 0.9 * noise(x / 8, z / 8, 9) * clamp(-edge / 10) * (1 - Math.min(1, harbour));
    if (c.d < c.half + 4 && c.at > 4.6) y = Math.max(y, lerp(-2.2, -0.3, smooth(4.6, 6.3, c.at)));
  } else {
    const w = 2.6 + 0.12 * P + 2.5 * Math.max(0, noise(x / 31, z / 31, 21)), t = clamp(edge / w), foot = Math.min(1.8, 0.15 * edge);
    y = foot + (P - foot) * (1 - (1 - t) ** 1.7);
    // Limestone in thin beds: ledges every metre and a half
    const s = y / 1.55 + 0.6 * noise(x / 50, z / 50, 11) + 0.15 * noise(x / 6, z / 6, 12), f = s - Math.floor(s), step = (Math.floor(s) + smooth(0.15, 0.6, f) - s) * 1.55;
    y += step * 0.8 * smooth(0.04, 0.2, t) * (1 - smooth(0.6, 0.95, t));
    if (harbour > 0.5 && inCove > 50) y = Math.max(y, Math.min(P, QUAY_Y + Math.max(0, edge - 14) * 0.16));
  }
  // Wave-cut shelves at the foot of the open cliffs: tables of the limestone just above the still water, broken up, the swell washing over them
  if (harbour < 0.2 && inCove > 8 && edge > -12 && edge < 3 && Math.abs(x - BOCA.x) > 28) {
    const m = smooth(0.42, 0.56, noise(x / 16, z / 16, 41)) * smooth(-12, -6.5, edge) * smooth(3, 0.4, edge), sy = 0.1 + 0.6 * noise(x / 5, z / 5, 42) + 0.025 * Math.min(0, edge) - 0.35 * smooth(0.55, 0.7, noise(x / 2.5, z / 2.5, 43));
    if (m > 0) y = lerp(y, Math.max(y, sy), m);
  }
  // Beaches: sand from the water up to a low wall at the back
  if (beach > 0) { const s = lerp(-1.6, BEACHES[0]!.back, smooth(0, 0.85, beach)); y = lerp(y, Math.min(y, s), smooth(0, 0.3, beach)); }
  { const b = BEACHES[1]!, q = Math.hypot((x - b.x) / b.a, (z - b.z) / b.b); if (q < 1.1) y = lerp(lerp(1.6, -0.8, smooth(-8, 14, z - b.z)) + 0.15 * noise(x / 4, z / 4, 33), y, smooth(0.75, 1.1, q)); }
  // The breakwater: a crest with a parapet line, armour stone on the slopes
  { const [dm, at] = near(MOLE, x, z); if (dm < 22 && at < MOLE.length - 1.02) y = Math.max(y, MOLE_Y - Math.max(0, dm - 5) * 0.62 + (dm > 5 ? 0.6 * noise(x / 2.2, z / 2.2, 14) : 0)); }
  // The Boca do Inferno: a chasm where the roof of a sea cave fell in, open to the sea in the south
  { const u = x - BOCA.x, v = z - BOCA.z; const half = 6.5 + 2.5 * smooth(-26, 8, v) + 1.2 * noise(v / 5, 3, 15), q = Math.abs(u + 2 * noise(v / 9, 1, 16)) - half;
    if (v > -11 && v < 36 && q < 4) y = lerp(y, Math.min(y, lerp(-6 + 3 * smooth(10, -26, v), y, smooth(-1.5, 4, q))), smooth(-10.5, -4, v)); }
  // The quay of the marina below the citadel: level ground behind a wall into the basin (cs_quay)
  if (x > QUAY.x0 && x < QUAY.x1 && z > QUAY.z0 - 6 && z < QUAY.z1 && cit > -1.8) y = QUAY_Y;
  for (const [px, pz, r, f, level] of PADS) { const q = Math.hypot(x - px, z - pz); if (q < r + f) y = lerp(level, y, smooth(r, r + f, q)); }
  if (cit < 6 && cit > -1 && y > 0) y = Math.min(y, lerp(QUAY_Y, y, smooth(-1, 6, cit)));
  // The fort: a level battery inside its walls, rocks falling to the sea outside them
  { const f = polyDist(FORTW, x, z), sea = z > LH[1] - 10; if (f < (sea ? -1.6 : 0.6)) y = FORT_Y - 0.05; else if (f < 14 && sea) y = Math.min(y, 0.6 + Math.max(0, f) * 0.45 + 1.2 * noise(x / 3, z / 3, 31)); else if (f < 10) y = lerp(FORT_Y - 0.05, y, smooth(0.6, 10, f)); }
  return y;
}
export function heights(): Float32Array { return (grid ??= build()); }
/** The ground as the simulator has it. */
export function ground(x: number, z: number): number {
  const h = heights(), u = Math.min(N - 1.001, Math.max(0, (x / SIZE + 0.5) * (N - 1))), v = Math.min(N - 1.001, Math.max(0, (z / SIZE + 0.5) * (N - 1))), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * N + i;
  return lerp(lerp(h[k]!, h[k + 1]!, a), lerp(h[k + N]!, h[k + N + 1]!, a), b);
}
export const over = (x: number, z: number, y: number): Vec3 => [x, ground(x, z) + y, z];
/** Is the point free land, at least `m` metres from the shore, the cove and the citadel? */
export function land(x: number, z: number, m = 4): boolean {
  if (ground(x, z) < 2.4) return false;
  const [d, , s] = near(SHORE, x, z); if (d * s < m) return false;
  const c = cove(x, z); if (c.at < COVE.length - 1.05 && c.d < c.half + m) return false;
  return polyDist(CITADEL, x, z) > m;
}
export const onRoad = (x: number, z: number, m = 0): boolean => ROADS.some((r) => near(r.pts, x, z)[0] < r.w / 2 + m);

const INNER = 380, OUTER = 445;
/** The Serra de Sintra, seen from the lighthouse: Cabo da Roca low in the west-north-west, the Peninha, the long crest, the Cruz Alta and the Pena
 *  in the north-north-east, the end above Sintra. Bearings are kept, the distance is about a third (8.6-11 km in reality), the heights a little more
 *  than half (486-529 m): the ridge stands at the angle it has from the bay. Two broad rises carry the town up towards its foot. */
const SINTRA: [x: number, z: number, radius: number, height: number, shape: 'smooth' | 'cone'][] = [
  [-1950, -2900, 650, 85, 'smooth'], [-1250, -3250, 800, 190, 'cone'], [-600, -3450, 850, 160, 'smooth'], [50, -3620, 850, 175, 'smooth'], [800, -3640, 780, 205, 'cone'],
  [1250, -3480, 620, 170, 'cone'], [1900, -3330, 850, 85, 'smooth'], [-700, -2550, 1300, 40, 'smooth'], [600, -2650, 1300, 45, 'smooth'],
];
/**
 * Outside the ring the generator goes on: a low coast of grey limestone to the west, the bay with the built-up Estoril shore to the east-north-east (the
 * town of the horizon has its middle there: that depends on the number of ops, 13), the Serra de Sintra inland. Inside the ring the plan is added.
 */
export const OPS: TerrainOp[] = [
  { op: 'flat', height: 7 }, { op: 'fbm', amp: 8, freq: 0.003, octaves: 5, seed: 7, warp: 0.3, gain: 0.45 },
  ...SINTRA.map(([x, z, radius, height, shape]): TerrainOp => ({ op: 'mound', x, z, radius, height, shape, noise: 0.6 })),
  { op: 'coast', angle: 150, offset: -214, width: 60, depth: 12, cliff: 3, noise: 0.35 },
  { op: 'mask_radial', x: 0, z: 0, inner: INNER, outer: OUTER, target: 0 },
];
function pack(bytes: Uint8Array): string {
  const z = deflateSync(bytes, { level: 1 }); let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
}
export function sculpt(): string {
  const h = heights(), cm = new Int16Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const r = Math.hypot((i / (N - 1) - 0.5) * SIZE, (j / (N - 1) - 0.5) * SIZE); if (r < OUTER) cm[j * N + i] = Math.round((1 - smooth(INNER, OUTER, r)) * h[j * N + i]! * 100); }
  return pack(new Uint8Array(cm.buffer));
}
