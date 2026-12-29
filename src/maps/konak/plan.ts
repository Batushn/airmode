// Konak Square, İzmir: the drawing. +X points inland, -X out to sea, -Z up the coast to Alsancak. The grid of the square is turned 12.4 degrees against
// north (measured from the front of the Governor's Mansion), so that the buildings stand straight here.
//
// Measured and where from
// - Clock tower: 25 m, four storeys, a base of 81 m2, a cross-shaped platform of white marble with four steps, four fountains, four clocks of 75 cm, the
//   bell on twelve columns (tr.wikipedia.org/wiki/İzmir_Saat_Kulesi, en.wikipedia.org/wiki/İzmir_Clock_Tower, izmir.ktb.gov.tr/EN-239241/clock-tower.html).
//   All other widths and heights were read off photographs of the category "İzmir Clock Tower" on Wikimedia Commons, scaled to the 25 m.
// - Yalı Mosque: an octagon with walls of about 4 m, one lead dome, minaret beside the west door (kureansiklopedi.com/tr/detay/yali-camii-016f6), 8 m high
//   (OpenStreetMap). Minaret scaled from photographs.
// - Where things stand: OpenStreetMap, rounded to the metre. Mosque 56 m north-east of the tower, front of the mansion 80 m east and 42 m wide, Anafartalar
//   Street (the way into Kemeraltı) along its south side, the lanes 853 and 856 behind it, ferry pier in the south-west, Kadifekale east-south-east, 1.4 km.
//
// Changed for flying
// - The shore is 114 m from the tower, in reality about 190 m; park, road, tram and promenade are all there but narrower.
// - The coast road runs in a tunnel in front of the real square. Here it lies open. The two yellow and steel footbridges of Konak cross it 370 m north and
//   300 m south; one of them was brought next to the square.
// - The bazaar lanes are laid out as one circuit, shop fronts and houses are invented, no real names. Kadifekale stands at 700 m instead of 1400 m, lower to match.
// - The office blocks around the square, their shops, the two kiosks, the shelter, the bicycle stand and the seed seller are invented, with generic trade words
//   only. The paving is weathered by hand, not after the real stones.
import { deflateSync } from 'fflate';

export type XZ = [x: number, z: number];

export const SIZE = 512;
export const TOWER = { x: 0, z: 0 } as const;
export const MOSQUE = { x: 48, z: -27 } as const;
export const MANSION = { x: 80.5, z: 5, width: 42, depth: 13, eaves: 12.4 } as const;
/** The paved square and what is cut out of it. */
export const SQUARE = { x0: -46, x1: 80, z0: -56, z1: 58, top: 0.06 } as const;
/** Lawns around the tower: rings between two radii, left open on the axes. */
export const BEDS = { r0: 9.6, r1: 15.2, gap: 3.4 } as const;
export const ROAD_X = -76, TRAM_X = -90, QUAY = -114, WATER_Y = -1.35;
export const ALLEY = { x0: -60, x1: -50, step: 9.5 } as const;
export const BRIDGE = { x: -78, z: -74, length: 66, rise: 7.4, width: 4.2 } as const;
/** Bazaar: middle of the lane, half its width between the fronts. */
export const LANE = { z: 33.5, half: 3.6, x0: 76, x1: 182 } as const;
export const BACK = { x: 178, half: 3.4, z0: -46, z1: 37 } as const;
export const NORTH = { z: -52, half: 5 } as const;
export const PIER = { z: 66, x0: QUAY, x1: -186, half: 9 } as const;

/** Paved, asphalt, bare earth: the masks of the ground, 1 m wide pixels. */
type Rect = readonly [x0: number, z0: number, x1: number, z1: number];
const PAVED: Rect[] = [[-52, -62, 256, 256], [-64, -256, 256, -58], [-116, -256, -84, 256]];
/** Palms on the paving, each in a ring of stone. */
export const PITS: XZ[] = [[-34, -22], [-34, 24], [-34, -40], [-34, 42], [22, -44], [6, -47], [-12, -47], [20, 51], [6, 49], [-12, 49], [72, -45], [56, 48]];
/** Palms in the four lawns around the tower: two in each quarter. */
export const BED_PALMS: XZ[] = ([[-1, -1], [-1, 1], [1, -1], [1, 1]] as const).flatMap(([a, c]): XZ[] => [[a * 7.4, c * 10.2], a > 0 && c < 0 ? [10.6, -6.4] : [a * 4.9, c * 12.2]]);
/** Beds with flowers before the mansion. */
export const PARTERRE: Rect[] = [[56, -16, 64, -2.6], [56, 12.6, 64, 26]];
const LAWNS: Rect[] = [[-66, -52, -47, 56], [-66, 62, 28, 150], [-52, -150, 34, -66], [-68, -256, -56, -90], [-94.6, -256, -85.4, 256]];
/** Streets of asphalt behind the first houses, and the yards between the rows. */
const STREETS: Rect[] = [[30, -256, 256, -60], [84, 45, 256, 256], [30, 60, 256, 256], [187, -256, 256, 256]];
export const YARDS: Rect[] = [[78, -94, 192, -80], [84, -128, 190, -114], [70, 64, 157, 78.5], [58, 98, 180, 109], [58, 128, 180, 145], [212, -96, 223, 106], [66, 160, 250, 250], [246, -250, 256, 250], [66, -256, 250, -168]];
const hash = (x: number, z: number): number => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x: number, z: number): number => { const i = Math.floor(x), j = Math.floor(z), e = (t: number) => t * t * (3 - 2 * t), u = e(x - i), v = e(z - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
export { noise };
/** paint0 paving, paint1 trodden earth. */
export function paintBytes(): Uint8Array {
  const N = 512, d = new Uint8Array(N * N * 4), edge = (r: Rect, x: number, z: number): number => Math.min(x - r[0], r[2] - x, z - r[1], r[3] - z), clamp = (v: number): number => Math.min(1, Math.max(0, v));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i / (N - 1) - 0.5) * SIZE, z = (j / (N - 1) - 0.5) * SIZE, q = (j * N + i) * 4;
    let lawn = -9, paved = -9; for (const r of LAWNS) lawn = Math.max(lawn, edge(r, x, z)); for (const r of YARDS) lawn = Math.max(lawn, edge(r, x, z)); let street = -9; for (const r of STREETS) street = Math.max(street, edge(r, x, z)); for (const r of PAVED) paved = Math.max(paved, edge(r, x, z));
    // The paths through the southern park
    const path = Math.min(Math.abs(z - 104 - 8 * Math.sin(x * 0.05)), Math.abs(x + 20 + 10 * Math.sin(z * 0.04)), Math.abs(z + 108 + 6 * Math.sin(x * 0.07)));
    if (lawn > 0 && x > -66) lawn = Math.min(lawn, path - 1.7, x < -47 && z < 57 && z > -53 ? Math.min(Math.abs(x + 55), Math.abs(Math.abs(z) - 30)) - 1.5 : 99); if (x > -66 && x < -46) paved = Math.max(paved, z < 57 && z > -53 ? 1.5 - Math.min(Math.abs(x + 55), Math.abs(Math.abs(z) - 30)) : -9);
    const r = Math.hypot(x, z); lawn = Math.max(lawn, Math.min(r - BEDS.r0, BEDS.r1 - r, Math.min(Math.abs(x), Math.abs(z)) - BEDS.gap)); for (const q of PARTERRE) lawn = Math.max(lawn, edge(q, x, z));
    // Trodden earth: patches in the lawns, and in the beds by the tower a ring of bare soil at every palm and a worn strip along the kerb where people step over
    let earth = clamp((noise(x * 0.16, z * 0.16) - 0.62) * 4) * clamp(lawn / 2) * 0.7;
    if (r < BEDS.r1 + 1 && r > BEDS.r0 - 1) { for (const [px, pz] of BED_PALMS) earth = Math.max(earth, clamp(1.9 - Math.hypot(x - px, z - pz)) * 0.95); if (lawn > 0) earth = Math.max(earth, clamp(1 - lawn) * clamp((noise(x * 0.4 + 7, z * 0.4) - 0.45) * 3) * 0.6); }
    d[q] = 255 * clamp(Math.min(paved, -lawn, -street) + 0.5); d[q + 2] = 255 * clamp(Math.min(street, -lawn) + 0.5); d[q + 1] = 255 * earth;
  }
  return d;
}
export function paint(): string { const z = deflateSync(paintBytes(), { level: 6 }); let s = ''; for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192)); return btoa(s); }
