// The drawing of Lisbon: +x is east, +z south, the Tagus lies to the south. The statue of King José I stands at KING, the map is centred
// between the river and the two hills of the Baixa.
//
// True to the place
// - Praça do Comércio, https://en.wikipedia.org/wiki/Praça_do_Comércio: about 175 x 175 m, a U of arcaded Pombaline buildings open to the
//   Tagus, galleries on the ground floor, the two corner towers (torreões) at the river, the east one finished in the 19th century. Here the
//   square is 176 m wide between the wings and 162 m from the north front to the shore road, the wings are 22 m deep.
// - Arco da Rua Augusta, https://en.wikipedia.org/wiki/Rua_Augusta_Arch: six columns of about 11 m, the top cornice at about 30 m, Glory 7 m
//   high crowning Valour and Genius (Célestin Anatole Calmels), Viriato, Vasco da Gama, Pombal and Nuno Álvares over the columns (Victor
//   Bastos), the reclining Tagus and Douro at the ends, the arms of Portugal in the attic, the inscription VIRTVTIBVS MAIORVM VT SIT OMNIBVS
//   DOCVMENTO P P D, a clock on the side of Rua Augusta and a terrace on the top. Proportions measured in a frontal photograph against the 7 m
//   of Glory (https://commons.wikimedia.org, Arco Triunfal da Rua Augusta - Lisbon - Portugal - 02.jpg): opening 11 m wide and 19.5 m high.
// - King José I, https://pt.wikipedia.org/wiki/Estátua_equestre_de_D._José_I: bronze by Machado de Castro, 1775, 14 m with its pedestal,
//   the royal arms and the medallion of Pombal on the front (south) face.
// - Elevador de Santa Justa, https://en.wikipedia.org/wiki/Santa_Justa_Lift: neo-Gothic iron by Raoul Mesnier du Ponsard, 45 m and seven
//   storeys, four corner columns of two pillars each, two cabins, the bridge to Largo do Carmo opened in 1901, a lookout on the top reached by
//   spiral stairs.
// - Convento do Carmo, https://en.wikipedia.org/wiki/Carmo_Convent_(Lisbon): Gothic church of three aisles whose stone roof fell in 1755 and was
//   never rebuilt, only the pointed arches between the pillars stand, five flying buttresses on the south side, the apse still roofed (museum).
// - Sé, https://en.wikipedia.org/wiki/Lisbon_Cathedral: west front like a fortress, two crenellated towers beside the portal, rose window, 40 m
//   wide and 90 m long in all. Tram 28 passes in front of it.
// - Castelo de São Jorge on the top of the east hill above Alfama, square towers and walls with merlons, pines inside. Miradouro de Santa
//   Luzia with its pergola and azulejo panels lies between the Sé and the castle. Tram 28 runs through the Baixa on Rua da Conceição and up
//   past the Sé to Santa Luzia.
// - The sun of a spring afternoon at about half past three stands in the south-west over the river, where the bridge and the statue on the
//   south bank stand against the light (Cristo Rei bearing about 222 degrees from the square, the 25 de Abril bridge about 240).
// Changed
// - The square keeps its true size, the rest is pulled together by about 0.65: arch to Santa Justa 300 m (450 m), square to Sé 250 m (380 m),
//   Sé to castle 170 m (about 400 m), and the hills are lower: Carmo 32 m above the Baixa (about 40 m), the castle hill 64 m (about 90 m).
// - The Baixa has six streets north to south and seven across in place of more; corner streets Rua Áurea and Rua da Prata open beside the
//   north wing. Every house is a free invention in the Pombaline manner, shop fronts carry no names.
// - The far shore with Cristo Rei and the bridge is a hazy silhouette 1.3 to 2.4 km away (2 to 3.6 km in reality); Cristo Rei is drawn a third
//   larger than its 110 m so that it still reads at that distance, Almada is high in the south-west and the bank falls low to the east.
// - Rua Augusta and a band round the platform of the king are laid in black and white calçada of waves (a pattern of the Rossio kind;
//   the real square is pale limestone). Alfama and Chiado are free inventions: pastel plaster, a quarter of the fronts in azulejos,
//   limestone surrounds, iron balconies, washing, chimneys. Beyond the map the city goes on in every direction without fields.
// - The lift stands at the foot of the hill in a wide street of its own instead of at the end of Rua de Santa Justa, so that one can fly
//   under its bridge; the bridge passes over the roofs of the houses below Carmo as the real one does. Largo do Carmo has pines in place of
//   jacarandas, and the steep sides of the hills are retaining walls of masonry. A row of invented houses stands on the brink of the
//   Carmo hill with its foundations down the wall, left open only where the course climbs from the lift; houses close the largo to the
//   west and the yard south of the church. The spiral stair from the upper landing to the top deck is drawn as on the real lift.
// - At the edges of the map the ground climbs to the hills around (Graça, Estrela, the Avenida) so that no valley ends in a wall.
// - The square is laid in pale limestone setts with a grid of darker basalt bands, borders, drains, worn routes and relaid patches, all
//   invented in their detail, as are the flat roof lights in the long roofs of the wings and the weathering of their fronts.
//   The gallery shops carry only generic Portuguese trade words (Café, Pastelaria, Farmácia...), and the canvas
//   awnings, café tables and flower pots of the Baixa are placed freely.
// - The statue is a simplified bronze: the horse, the king, the plumes and the snakes under the hooves are lofted shapes, and the groups
//   at the sides of the pedestal (Triumph leading a horse on the east, Fame with an elephant on the west) are reduced to a few figures.
//   The relief on the south face is an invented composition of the same subject; the patina and its streaks down the stone are drawn.
// - The cars on the shore road are generic shapes (no makes), driven on the right in two lanes each way, with yellow buses and taxis.
// - Below Carmo the rows of the slope are taller (six storeys) and closer together so that the wall of the hill hardly shows. North of
//   the Sé the bank under the walls is invented terraced gardens of lime-washed walls with a stair; the steepest slopes are rubble
//   masonry with heath.
import type { Vec3 } from '../../core/types';

export type XZ = [x: number, z: number];
export const SIZE = 1000, RES = 513;
/** Paving of the square and the Baixa, height of the quay above the river. */
export const G = 2.6;
export const KING: XZ = [0, 80];
/** Inside of the U, quay edge, shore road. */
export const SQ = { x0: -88, x1: 88, z0: -12, z1: 150 } as const;
export const QUAY = 178, ROAD = { z0: 152, z1: 166 } as const, WING = 22;
/** The arch in the north wing. */
export const ARCH: XZ = [0, -12];

// Baixa grid: streets north to south (centre, half width) and across
export const NS: { id: string; x: number; half: number }[] = [
  { id: 'aurea', x: -84, half: 5 }, { id: 'sapateiros', x: -43, half: 4 }, { id: 'augusta', x: 0, half: 6 }, { id: 'correeiros', x: 43, half: 4 }, { id: 'prata', x: 84, half: 5 }, { id: 'douradores', x: 125, half: 4 },
];
export const EW: { id: string; z: number; half: number }[] = [
  { id: 'comercio', z: -39, half: 5 }, { id: 'juliao', z: -99, half: 5 }, { id: 'conceicao', z: -160, half: 6 }, { id: 'nicolau', z: -221, half: 5 }, { id: 'vitoria', z: -281, half: 5 }, { id: 'justa', z: -341, half: 5 }, { id: 'assuncao', z: -401, half: 5 },
];
/** West edge of the Baixa (Rua do Crucifixo) and the foot of the west hill. */
export const WEST_X = -121, FOOT_W = -150;

// Landmarks on the hills
export const LIFT = { x: -133, z: -341, base: 0, deck: 0, top: 0 };
export const CARMO_Y = 34.6;
/** Church of Carmo: east end (apse) and west front, axis along x. */
export const CARMO = { x0: -238, x1: -172, z: -372, w: 30 } as const;
export const SE = { x: 160, z: -190, y: 17, len: 58, w: 30 } as const;
export const CASTLE: XZ = [262, -332];
export const CASTLE_Y = 64;
export const LUZIA = { x: 298, z: -196, y: 0 };

// ───────── ground

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const RIVER_BED = -7;

/** Tram 28: Rua da Conceição, up Rua da Madalena, past the front of the Sé, along its south side and on to Santa Luzia. */
export const TRAM: XZ[] = [[-150, -160], [-60, -160], [60, -160], [106, -160], [118, -166], [124, -184], [128, -214], [136, -236], [148, -240], [150, -226], [150, -200], [150, -174], [156, -156], [172, -150], [200, -149], [226, -152], [252, -162], [276, -178], [298, -186], [330, -190], [372, -206]];

/** Distance from a point to a polyline, with the parameter along it. */
function toLine(x: number, z: number, pts: readonly XZ[]): { d: number; s: number } {
  let best = 1e9, at = 0, run = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i]!, [bx, bz] = pts[i + 1]!, ux = bx - ax, uz = bz - az, L = Math.hypot(ux, uz), t = clamp(((x - ax) * ux + (z - az) * uz) / (L * L)), d = Math.hypot(x - ax - ux * t, z - az - uz * t);
    if (d < best) { best = d; at = run + t * L; } run += L;
  }
  return { d: best, s: at };
}
export const lengthOf = (pts: readonly XZ[]): number => pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - pts[i]![0], p[1] - pts[i]![1]), 0);
/** Point and direction at distance s along a polyline. */
export function along(pts: readonly XZ[], s: number): { p: XZ; dir: XZ } {
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i]!, b = pts[i + 1]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= L || i + 2 === pts.length) { const t = Math.min(1, Math.max(0, s / L)); return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], dir: [(b[0] - a[0]) / L, (b[1] - a[1]) / L] }; }
    s -= L;
  }
  return { p: pts[0]!, dir: [1, 0] };
}

/** Hills without the cuts for streets and terraces. */
function hills(x: number, z: number): number {
  // Baixa: a flat valley that rises a little to the north
  let h = G + 0.006 * Math.max(0, -z - 30);
  // West hill: Chiado and Carmo, a steep edge above Rua do Carmo, lower towards the river
  const foot = z < -150 ? FOOT_W : lerp(FOOT_W, -235, smooth(-150, 120, z)), top = lerp(CARMO_Y, 16, smooth(-170, 110, z)) * (1 - smooth(110, 175, z));
  h = Math.max(h, lerp(h, top, smooth(foot, foot - 9, x)));
  // East hill: the castle on its top, the Sé on a shelf, Alfama falling to the river
  const d = Math.hypot(x - CASTLE[0], (z - CASTLE[1]) * 0.92), cone = 70 * Math.max(0, 1 - d / 330) ** 1.2, toe = z < -60 ? 118 : lerp(118, 196, smooth(-60, 150, z));
  h = Math.max(h, G + (cone - 1) * smooth(toe, toe + 34, x) * (1 - smooth(140, 176, z)));
  // The edges climb to the hills of the city around (Graça, Estrela, Avenida), so no valley ends in a wall
  const land = 1 - smooth(40, 140, z), rim = Math.max(smooth(442, 500, -z), smooth(430, 500, x) * land, smooth(430, 500, -x) * land);
  return lerp(h, Math.max(h, 40), rim);
}
/** Level patch: blends towards y inside a rectangle with a soft rim. */
const patch = (h: number, x: number, z: number, x0: number, z0: number, x1: number, z1: number, y: number, rim: number): number => {
  const e = Math.min(x - x0, x1 - x, z - z0, z1 - z); return e <= -rim ? h : lerp(h, y, smooth(-rim, 0, e));
};
function shape(x: number, z: number): number {
  if (z > QUAY + 0.6) return RIVER_BED + Math.min(0, (QUAY + 30 - z) * 0.1);
  let h = hills(x, z);
  // The square, the Baixa and its streets stay level with the paving
  if (x > WEST_X - 4 && x < 124 && z > -440) h = Math.min(h, lerp(G + 0.006 * Math.max(0, -z - 30), h, smooth(116, 128, x)));
  // Largo do Carmo and the terrace where the bridge of the lift lands
  h = patch(h, x, z, -250, -420, -158, -300, CARMO_Y, 10);
  // Largo da Sé and the church
  h = patch(h, x, z, 138, -214, SE.x + SE.len + 4, -164, SE.y, 9);
  // Castle hill: the plateau inside the walls
  h = patch(h, x, z, CASTLE[0] - 50, CASTLE[1] - 38, CASTLE[0] + 50, CASTLE[1] + 36, CASTLE_Y, 14);
  // Terrace of Santa Luzia
  h = patch(h, x, z, LUZIA.x - 14, LUZIA.z - 8, LUZIA.x + 14, LUZIA.z + 10, LUZIA.y || hills(LUZIA.x, LUZIA.z), 6);
  // The tram's street, graded along its line
  const t = toLine(x, z, TRAM); if (t.d < 14 && x > 100) h = lerp(tramY(t.s), h, smooth(4, 13, t.d));
  // The shore: quay level along the whole river front
  if (z > SQ.z1) h = lerp(h, G, smooth(SQ.z1, QUAY - 10, z));
  return h;
}
let anchors: number[] | undefined;
/** Height of the tram's street at distance s along its line: level in the Baixa, about 14 % up Rua da Madalena, level past the Sé, then up to Santa Luzia. */
export function tramY(s: number): number {
  const [a, b, c, d] = anchors ??= [toLine(106, -160, TRAM).s, toLine(148, -240, TRAM).s, toLine(156, -156, TRAM).s, toLine(LUZIA.x, LUZIA.z, TRAM).s];
  const { p } = along(TRAM, s), base = G + 0.006 * Math.max(0, -p[1] - 30), top = hills(LUZIA.x, LUZIA.z) - 0.4;
  if (s < a) return base;
  if (s < b) return lerp(base, SE.y, smooth(a - 6, b + 6, s));
  if (s < c) return SE.y;
  return lerp(SE.y, top, smooth(c - 8, d + 4, s));
}
let grid: Float32Array | undefined;
const CELL = SIZE / (RES - 1);
export function heights(): Float32Array {
  if (grid) return grid;
  const g = new Float32Array(RES * RES); for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) g[j * RES + i] = Math.round(shape(i * CELL - SIZE / 2, j * CELL - SIZE / 2) * 100) / 100;
  return (grid = g);
}
/** Height of the ground, the same as in the terrain. */
export function ground(x: number, z: number): number {
  const h = heights(), u = Math.min(RES - 1.001, Math.max(0, (x + SIZE / 2) / CELL)), v = Math.min(RES - 1.001, Math.max(0, (z + SIZE / 2) / CELL)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * RES + i;
  return (h[k]! * (1 - a) + h[k + 1]! * a) * (1 - b) + (h[k + RES]! * (1 - a) + h[k + RES + 1]! * a) * b;
}
export const RAD = Math.PI / 180;
/** Yaw of an object whose -Z has to look along a direction. */
export const facing = (dx: number, dz: number): number => Math.atan2(-dx, -dz) / RAD;
export const over = (x: number, z: number, up: number): Vec3 => [x, ground(x, z) + up, z];
export const seeded = (seed: number): (() => number) => { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** Where nothing may be built: streets, the square and the landmarks with their yards. */
export function open(x: number, z: number, m = 0): boolean {
  if (x > SQ.x0 - WING - 2 - m && x < SQ.x1 + WING + 2 + m && z > -36 - m) return true;
  if (z > SQ.z1 - m) return true;
  if (toLine(x, z, TRAM).d < 7 + m) return true;
  if (x > 132 - m && x < SE.x + SE.len + 8 + m && z > -220 - m && z < -158 + m) return true;
  if (Math.abs(x - CASTLE[0]) < 64 + m && Math.abs(z - CASTLE[1]) < 50 + m) return true;
  if (Math.abs(x - LUZIA.x) < 18 + m && Math.abs(z - LUZIA.z) < 14 + m) return true;
  if (x > -290 - m && x < -150 + m && z > -410 - m && z < -330 + m) return true;
  if (Math.abs(x - LIFT.x) < 9 + m && Math.abs(z - LIFT.z) < 9 + m) return true;
  return false;
}
