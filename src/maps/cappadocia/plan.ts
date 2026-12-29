// Cappadocia between Uçhisar and Göreme: where everything stands. x east, z south, metres, 0 = the dry stream bed in the middle of the valley.
//
// True to the place
// - Uçhisar castle: the highest point of the region, a rock full of rooms with a slimmer tower rock right north of it, houses of tuff around its foot.
//   Published heights of the rock go from 60 m (tripadvisor.com listing) to 95 m (castles.nl/uchisar-castle) above the village; it is 60 m here.
// - Pigeon valley leaves the foot of the castle and runs north-east to Göreme, narrow, with dovecotes in its walls (kureansiklopedi.com/detay/uchisar-castle-251cf,
//   barcelo.com guide to Uçhisar). Love valley lies north of Göreme: free standing columns with darker pointed heads, up to about 40 m.
// - The rock is the pale Kavak ignimbrite, a harder and darker layer on top becomes the hats (books.openedition.org/ifeagd/3212, mta.gov.tr/turkvolc/en/kapadokya).
// - Folded walls, colours, the honeycomb of the castle and the fronts of the dovecotes follow photographs on Wikimedia Commons ("Kapadokya Uçhisar",
//   "Aerial view of Uçhisar 01", "Aerial view of Love valley Cappadocia from hot air balloon", "1514 - Üçhisar - Peri bacaları", "Rose Valley ... 08"). For looking only.
// - 100 to 160 balloons rise at sunrise (dailysabah.com, "Cappadocia's balloon boom"); a good three dozen here. The first sun comes from the east.
// - Mount Erciyes (3917 m) stands in the east-south-east, the table mountain Aktepe with its pink flanks in the north-east.
// Moved or invented
// - The two valleys are one here and about eight times shorter: castle to Love valley is 5 km in reality. The valley walls are 20 to 35 m high.
// - The tunnel, the rock window and the plan of the hollow chimneys are invented after places like them; the rock church has no paintings and no gate.
// - The beds of the tuff (thickness, order, the pink and ochre ones) are drawn freely after photographs, not after a geological section.
// - The forms of the single spires (capped, fluted, domed, broken, fallen blocks at their feet) follow the families seen in the valleys, not single real rocks.
// - The village: forecourts, courtyard walls, steps and the terrace walls along the lanes are laid out freely; so are the rock pilasters, niches and ledges of the cave hotel.
// - The folds in front of the far ridges, the parcels on the plateau and the tree clumps in the far valleys only stand for the land around, they are not mapped.
export type XZ = [x: number, z: number];
/** x, z, half width of the floor. */
export type Reach = [x: number, z: number, w: number];
export const SIZE = 1024, LIMIT = { radius: 430, ceiling: 190 };
const DEG = Math.PI / 180;
/** Euler yaw that turns local -Z into the direction (dx, dz). */
export const facing = (dx: number, dz: number): number => Math.atan2(-dx, -dz) / DEG;
export const SUN = { azimuth: 86, elevation: 14 };

/** Pigeon valley from the castle to the bend, then Love valley to the north. */
export const VALLEY: Reach[] = [[-78, 238, 6], [-40, 204, 11], [8, 168, 15], [58, 130, 18], [92, 76, 23], [74, 14, 30], [24, -32, 36], [-8, -92, 46], [-18, -160, 60], [-12, -240, 68], [18, -320, 62], [48, -400, 56], [70, -480, 60], [86, -580, 64]];
/** Side valleys: narrow, for surfing. */
export const GULLIES: Reach[][] = [
  [[-30, -88, 20], [-84, -66, 11], [-138, -52, 8.5], [-196, -66, 8], [-250, -48, 6], [-300, -56, 3]],
  [[-60, -196, 22], [-128, -204, 12], [-186, -180, 9], [-246, -196, 8], [-312, -178, 5]],
  [[88, 70, 18], [148, 92, 9], [206, 84, 8], [262, 104, 6], [320, 96, 3]],
  [[30, -300, 26], [112, -296, 13], [176, -262, 9], [240, -270, 7], [300, -240, 3]],
];
/** Folds and hollows around the flying area: part of the terrain only, seen from above and from afar. */
export const FAR: Reach[][] = [
  [[-476, -430, 3], [-432, -336, 14], [-452, -236, 18], [-404, -146, 12], [-432, -56, 3]], [[-442, 60, 3], [-402, 140, 14], [-432, 232, 17], [-372, 312, 12], [-392, 408, 3]],
  [[-290, 446, 3], [-204, 384, 13], [-112, 424, 16], [-12, 372, 14], [92, 424, 13], [184, 388, 3]], [[284, 446, 3], [352, 372, 14], [332, 288, 16], [412, 222, 13], [396, 150, 3]],
  [[452, 42, 3], [402, -30, 13], [442, -112, 16], [392, -182, 12], [436, -252, 3]], [[412, -334, 3], [330, -402, 15], [250, -380, 14], [188, -446, 3]], [[-86, -446, 3], [-180, -396, 13], [-262, -440, 15], [-336, -396, 3]],
];
/** Edge of the plateau: lower in the east, so that the morning sun reaches the floor. */
export const EAST = 18, WEST = 33;

export const CASTLE = { x: -96, z: 118, yaw: 24, a: 41, b: 30, h: 60, base: 49 };
export const TWIN = { x: -74, z: 50, r: 13.5, h: 46, base: 43 };

/** Families of erosion. cone: tapering and fluted. column: straight with a dark pointed head. hat: wide foot, narrow neck, a block of the hard bed on top.
 *  capped: tall cone that still carries a small dark capstone. pillar: upright and deeply fluted. dome: soft and rounded. broken: a cone that lost one flank, rubble below. */
export type ChimneyKind = 'cone' | 'column' | 'hat' | 'capped' | 'pillar' | 'dome' | 'broken';
export interface Chimney { id: string; x: number; z: number; kind: ChimneyKind; r: number; h: number; seed: number; lean?: XZ }
export const CHURCH = { x: -44, z: -122, r: 17.5, h: 37 }, HOUSE = { x: 30, z: -66, r: 11.5, h: 29 };
export const CHIMNEYS: Chimney[] = [
  { id: 'church', kind: 'cone', ...CHURCH, seed: 3 }, { id: 'house', kind: 'cone', ...HOUSE, seed: 8 },
  // around them
  { id: 'n1', kind: 'pillar', x: 14, z: -84, r: 6.5, h: 17, seed: 4 }, { id: 'n2', kind: 'broken', x: -22, z: -146, r: 7.5, h: 20, seed: 5 }, { id: 'n3', kind: 'hat', x: -4, z: -120, r: 5.4, h: 17, seed: 6 }, { id: 'n4', kind: 'hat', x: 21, z: -129, r: 4.8, h: 14, seed: 7 },
  { id: 'n5', kind: 'capped', x: 46, z: -92, r: 7, h: 22, seed: 9 }, { id: 'n6', kind: 'dome', x: 66, z: -14, r: 6, h: 18, seed: 10 }, { id: 'n7', kind: 'hat', x: 74, z: 36, r: 4.6, h: 15, seed: 11 }, { id: 'n8', kind: 'broken', x: 100, z: 48, r: 5.5, h: 16, seed: 12 },
  // Love valley: the row with the tall ones, then the loose group behind it
  { id: 'l1', kind: 'column', x: -52, z: -204, r: 3.2, h: 21, seed: 21 }, { id: 'l2', kind: 'column', x: -38, z: -212, r: 3.44, h: 24, seed: 22 }, { id: 'l3', kind: 'column', x: -22, z: -216, r: 3.36, h: 27, seed: 23 }, { id: 'l4', kind: 'column', x: -13.5, z: -217, r: 2.4, h: 25, seed: 24 }, { id: 'l5', kind: 'column', x: -1, z: -214, r: 4.16, h: 33, seed: 25, lean: [-0.03, 0.01] },
  { id: 'l6', kind: 'column', x: 14, z: -222, r: 2.72, h: 20, seed: 26 }, { id: 'l7', kind: 'column', x: 29, z: -232, r: 3.52, h: 28, seed: 27 }, { id: 'l8', kind: 'column', x: 41, z: -246, r: 2.88, h: 22, seed: 28 },
  { id: 'l9', kind: 'column', x: -46, z: -252, r: 3.68, h: 29, seed: 29 }, { id: 'l10', kind: 'column', x: -30, z: -266, r: 2.88, h: 22, seed: 30 }, { id: 'l11', kind: 'column', x: -12, z: -262, r: 3.2, h: 25, seed: 31 }, { id: 'l12', kind: 'column', x: 6, z: -274, r: 3.84, h: 30, seed: 32 }, { id: 'l13', kind: 'column', x: 24, z: -276, r: 2.72, h: 19, seed: 33 },
  { id: 'l14', kind: 'column', x: -14, z: -300, r: 3.36, h: 24, seed: 34 }, { id: 'l15', kind: 'column', x: 12, z: -318, r: 3.68, h: 27, seed: 35 }, { id: 'l16', kind: 'column', x: 40, z: -306, r: 3.04, h: 21, seed: 36 }, { id: 'l17', kind: 'column', x: -26, z: -172, r: 2.88, h: 19, seed: 37 },
  // Hats at the end of the valley
  { id: 'p1', kind: 'hat', x: 30, z: -352, r: 5.6, h: 18, seed: 41 }, { id: 'p2', kind: 'hat', x: 48, z: -364, r: 4.8, h: 15, seed: 42 }, { id: 'p3', kind: 'hat', x: 22, z: -372, r: 5, h: 20, seed: 43 }, { id: 'p4', kind: 'hat', x: 62, z: -386, r: 5.8, h: 19, seed: 44 }, { id: 'p5', kind: 'pillar', x: 74, z: -346, r: 7, h: 21, seed: 45 }, { id: 'p6', kind: 'capped', x: 40, z: -410, r: 8, h: 24, seed: 46 }, { id: 'p7', kind: 'hat', x: 78, z: -430, r: 5.4, h: 17, seed: 47 },
  // Pigeon valley
  { id: 'g1', kind: 'capped', x: 34, z: 146, r: 6, h: 19, seed: 51 }, { id: 'g2', kind: 'capped', x: -14, z: 178, r: 5, h: 15, seed: 52 }, { id: 'g3', kind: 'broken', x: 104, z: 92, r: 6, h: 18, seed: 53 },
];

/** A thin ridge that is left between two gullies, with a hole that wind and rain have made. */
export const FIN = { x: 26, z: -166, yaw: 6, half: 23, thick: 4.2, h: 25, hole: { u: 1, y: 11.5, w: 10.5, h: 11.5 } };
/** Hand-cut way through the spur inside the bend: from the narrow valley straight into the wide one. */
export const TUNNEL = { a: [57, 7.2, 116] as [number, number, number], b: [44, 4.2, 6] as [number, number, number], w: 4.6, h: 5, shaft: 0.52 };
/** Two terraces cut into the west wall, facing the sunrise. */
export const HOTEL = { x: -33, z: -22, yaw: facing(0.93, -0.37), y: 11, w: 34, d: 13 };

export const SPAWN: XZ = [78, -67], SPAWN_YAW = facing(-0.72, 0.69);
/** Open ground that nothing may grow on or stand on: x, z, radius. */
export const CLEAR: [number, number, number][] = [[SPAWN[0], SPAWN[1], 6], [-104, 10, 9], [58, -262, 7], [-38, 201, 10]];
/** The lines of the courses through the stream bed: nothing grows or falls there. */
export const LANES: XZ[] = [[29, -150], [24, -190], [21, -227], [18, -250], [15, -275], [20, -295], [26, -312], [35, -340], [36, -368], [16, -382], [6, -355], [0, -330], [-1, -309], [-12, -285], [-21, -264], [-28, -240], [-30, -214], [-24, -196], [-14, -174], [-5, -150], [6, -132], [16, -112], [28, -110], [44, -24], [40, -40], [28, -90], [42, -280], [70, -293], [104, -297], [140, -282], [10, 168], [42, 154], [52, 138], [-16, -60], [-14, -90],
  // Between the points above, where the bot cuts a corner or drifts wide
  [17, -264], [33.5, -325], [-15, -278], [-23.5, -252], [-25.5, -204.5], [-11.5, -165], [31, -268], [-29, 194.5], [-6, -302], [-17.5, -181], [-9, -155],
  // Start of the sprint down Pigeon valley
  [-14, 185], [-1, 175.5], [26, 163], [57, 124]];
/** Dirt tracks. */
export const TRACKS: XZ[][] = [
  [[-60, 226], [-36, 200], [8, 166], [56, 132], [84, 84], [70, 20], [40, -16], [8, -52], [-14, -100], [-12, -140], [-2, -186], [4, -236], [-6, -286], [14, -340], [44, -396], [62, -470], [80, -560]],
  [[8, -52], [-10, -40], [-18, -30]], [[-14, -100], [-60, -78], [-120, -57], [-190, -64]], [[84, 84], [146, 92], [206, 84], [260, 104]],
  [[84, -72], [120, -60], [170, -20], [240, 10], [330, 0], [480, 20]], [[-120, 20], [-170, 0], [-240, 20], [-330, 40], [-480, 30]],
];
/** Vineyards and apricot orchards on the plateau: middle, half extents, turn, distance of the rows and in the row. */
export interface Field { kind: 'vine' | 'apricot'; x: number; z: number; hx: number; hz: number; yaw: number; row: number; step: number }
export const FIELDS: Field[] = [
  { kind: 'vine', x: 130, z: -104, hx: 27, hz: 14, yaw: 8, row: 3, step: 2.2 }, { kind: 'vine', x: 160, z: 26, hx: 15, hz: 11, yaw: -16, row: 3, step: 2.2 }, { kind: 'vine', x: 112, z: -162, hx: 21, hz: 14, yaw: -6, row: 3, step: 2.2 }, { kind: 'vine', x: -152, z: -125, hx: 25, hz: 13, yaw: 14, row: 3, step: 2.2 },
  { kind: 'apricot', x: 122, z: -34, hx: 16, hz: 11, yaw: 24, row: 6.5, step: 6 }, { kind: 'apricot', x: 164, z: -204, hx: 21, hz: 11, yaw: 4, row: 6.5, step: 6 }, { kind: 'apricot', x: 198, z: -96, hx: 13, hz: 10, yaw: -12, row: 6.5, step: 6 },
];
/** Kinds of house, used in turn. yard: depth of the paved forecourt in front of the door, walled: a courtyard wall with a gate instead of a low parapet. */
export interface HouseKind { width: number; depth: number; floors: number; roof?: 'flat' | 'tile'; lit?: boolean; seed: number; yard: number; walled?: boolean }
export const HOUSES: HouseKind[] = [
  { width: 9, depth: 8, floors: 2, seed: 1, yard: 4 }, { width: 11, depth: 8, floors: 2, roof: 'tile', seed: 2, yard: 5, walled: true }, { width: 7.5, depth: 8, floors: 1, seed: 3, yard: 3.5 }, { width: 10, depth: 9, floors: 2, lit: true, seed: 4, yard: 4.5, walled: true },
  { width: 8, depth: 7, floors: 2, roof: 'tile', lit: true, seed: 5, yard: 3.5 }, { width: 9, depth: 9, floors: 3, seed: 6, yard: 5, walled: true }, { width: 8.5, depth: 8, floors: 1, lit: true, seed: 7, yard: 4 }, { width: 10.5, depth: 7.5, floors: 1, roof: 'tile', seed: 8, yard: 4.5, walled: true },
  { width: 8, depth: 8.5, floors: 2, lit: true, seed: 9, yard: 3.5 },
];
export const houseKind = (i: number): HouseKind => HOUSES[(i * 5 + (i >> 3)) % HOUSES.length]!;
/** Turn of a house: a few degrees off the line of the street. */
export const houseYaw = (i: number): number => VILLAGE[i]![2] + ((i * 7) % 5) * 3 - 6;
/** Houses on the hill around the castle: x, z, yaw, height of the floor over the ground in the middle. */
export const VILLAGE: [x: number, z: number, yaw: number, y: number][] = [
  [-22.2, 123, -115, -0.1], [-87.8, 191.5, -170, 0.1], [-104.6, 191.5, -165, -1], [-131.6, 182.9, 160, -0.3], [-152.4, 165.9, 130, -0.2], [-160.5, 154.3, 120, -0.2], [-169.3, 128, 100, -1.2], [-169.6, 110.4, 90, -0.5], [-160.7, 82, 110, 0.7],
  [-153.7, 71.7, 45, -0.4], [-144.4, 62, 30, -0.3], [-131.4, 53, 45, -0.2], [-43.2, 66.1, -100, 0], [-33.4, 78.6, 30, -0.6], [-25.8, 94.5, -80, -0.2], [-107.2, 204.8, -160, -0.4], [-124.1, 200.9, 160, -0.2], [-139.3, 194, 150, -0.3],
  [-154.7, 182.9, 145, -0.2], [-171.4, 162.4, 110, -0.3], [-178.1, 148.2, 120, -0.3], [-182.5, 131.4, 90, -0.1], [-182.6, 105.7, 80, -0.1], [-174.6, 79.5, 65, -0.3], [-167.7, 67.9, 50, -0.1], [-156.3, 54.6, 40, 0], [-142.3, 43.7, 40, -0.1],
  [-131, 37.8, 30, -0.2], [-36.5, 53.8, -45, -0.4], [-27.6, 63.5, -45, -0.1], [-17.4, 79.5, -75, -0.2], [-11.7, 94.6, -65, -0.2], [-8.7, 111.9, -120, -0.4], [-108.1, 218.3, -170, 0], [-145.3, 206.1, 150, 0], [-167.8, 189, 135, -0.2],
  [-176.7, 178.8, 125, 0], [-186.2, 163.4, 110, -0.1], [-194.8, 138.8, 105, -0.1], [-196.5, 108.3, 75, -0.3], [-193.2, 90.6, 75, -0.2], [-172.3, 51.8, 50, -0.1], [-154.5, 35.6, 40, 0.1], [-139.6, 26.9, 25, -0.2], [-42.7, 32.2, -35, 0.1],
  [-31.3, 40.5, -30, 0.1], [-16.2, 56.1, -45, -0.1], [0.7, 88.9, -70, 0], [4.5, 108.5, -115, -0.5], [-123.7, 229.1, 145, 0.2], [-140.1, 223.7, 170, 0.3], [-156.2, 215.4, 150, 0.2], [-200.6, 164.5, 100, 0.3], [-209.4, 102.2, 70, 0.4],
  [-196.6, 63.4, 60, 0.3], [-155.6, 20.2, 35, 0.2], [-121.2, 6.3, 15, 0.3], [-34.3, 21.6, -40, -0.5], [-24.1, 28.9, -40, -0.7], [-0.3, 55.1, -45, 0.1], [-120.8, 243.6, 145, -0.2], [-173.1, 220.2, 145, -0.1], [-210.9, 174.3, 115, 0.1],
  [-222.5, 137.6, 100, 0], [-210.5, 60.8, -125, 0.1], [-174.6, 17, 40, 0], [-161.3, 7.9, 30, -0.1], [-149.4, 1.7, 25, -0.1], [-123.1, -7.1, 30, -0.9], [-93.3, -10, 5, -0.9], [22, 68.4, -65, -0.3], [26.8, 81.9, -130, -0.2],
  [-26.4, 241.2, -150, -0.1], [-127.3, 256, 165, 0], [-155.8, 246.3, 155, 0], [-201.4, 212.4, 130, -0.1], [-211.1, 200.4, 125, -0.1], [-224.2, 177.9, 115, 0.1], [-233.6, 151.1, 105, -0.1], [-237.5, 117.2, 90, 0], [-154.9, -10.7, -25, -1.1],
  [30.2, 54, -75, -0.7],
];
