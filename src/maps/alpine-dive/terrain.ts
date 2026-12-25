// The ground of Alpine Dive: a cirque that opens to the south. Horn in the north west, two arms, a hanging bowl above a cliff band, three couloirs, a tarn.
import type { TerrainDef, TerrainOp } from '../../core/types';

type XZ = [number, number];
const mound = (shape: 'cone' | 'smooth' | 'plateau', x: number, z: number, radius: number, height: number, noise = 0.5): TerrainOp => ({ op: 'mound', x, z, radius, height, shape, noise });
const cone = (x: number, z: number, radius: number, height: number, noise = 0.5): TerrainOp => mound('cone', x, z, radius, height, noise);
/** Pulls the ground to one level, fading out between the two radii. */
const level = (x: number, z: number, y: number, inner: number, outer: number): TerrainOp => ({ op: 'mask_radial', x, z, inner, outer, target: y });
const couloir = (path: XZ[], width: number, depth: number, wall: number, floor: number): TerrainOp => ({ op: 'canyon', path, width, depth, wall, floor_width: floor, noise: 0.5 });

/** Mountain road from the south border past the car park and through the gallery. */
export const ROAD: XZ[] = [[-34, 800], [-52, 745], [-84, 692], [-128, 655], [-172, 622], [-198, 572], [-198, 500], [-184, 430], [-178, 385], [-178, 300], [-166, 262], [-138, 236]];

/** Level of the ice on the tarn. */
export const ICE = 200;

export const terrain: TerrainDef = {
  size: 1600, resolution: 1025, horizon: 'mountains',
  ops: [
    { op: 'flat', height: -80 },
    { op: 'fbm', amp: 40, freq: 0.0012, octaves: 4, seed: 4, warp: 0.3 },
    mound('plateau', 0, -40, 1350, 320, 0.3),
    // The horn, then the east and the west arm
    cone(-200, -470, 560, 215, 0.35), cone(-215, -465, 270, 185, 0.2), cone(-218, -462, 90, 70, 0.1),
    cone(90, -540, 380, 70, 0.4), cone(410, -240, 480, 215, 0.35), cone(620, 60, 440, 165), cone(720, 380, 420, 130),
    cone(-530, -270, 470, 200), cone(-670, 40, 450, 175), cone(-750, 370, 420, 130),
    { op: 'ridged', amp: 62, freq: 0.0042, octaves: 9, gain: 0.46, sharpness: 1.3, seed: 7, warp: 0.4 },
    // The valley leaves the map to the south, this is where the low sun comes in
    { op: 'canyon', path: [[-5, 640], [-12, 720], [-34, 800]], width: 1000, depth: 260, wall: 0, floor_width: 420, noise: 0.35 },
    level(-30, 800, 130, 110, 420), level(-10, 640, 160, 130, 400), level(-20, 480, 192, 150, 360), level(-20, 350, 206, 160, 300),
    // Hanging bowl
    level(-150, -220, 520, 10, 210), level(-60, -140, 470, 20, 210), level(50, -70, 430, 40, 180),
    { op: 'ridged', amp: 20, freq: 0.011, octaves: 7, gain: 0.5, sharpness: 1.2, seed: 21, warp: 0.4 },
    // Ribs and ledges on the faces. The couloirs are cut later, so that their beds stay smooth.
    { op: 'ridged', amp: 8, freq: 0.045, octaves: 4, gain: 0.55, sharpness: 1.2, seed: 51, warp: 0.5 },
    couloir([[262, -410], [240, -300], [190, -205], [120, -125], [60, -70]], 80, 24, 0.5, 22),
    couloir([[62, -50], [92, 10], [74, 80], [40, 140], [10, 220]], 74, 40, 0.8, 18),
    couloir([[-60, -90], [-96, 10], [-84, 100], [-40, 200]], 62, 34, 0.8, 14),
    { op: 'erode', iterations: 45, strength: 0.45, seed: 3 },
    { op: 'thermal', iterations: 3, angle: 50 },
    // Crags on the faces, the valley floor stays smooth
    { op: 'ridged', amp: 17, freq: 0.014, octaves: 7, gain: 0.52, sharpness: 1.1, seed: 33, warp: 0.5 },
    level(-30, 800, 126, 110, 270), level(-20, 690, 146, 110, 250), level(-15, 580, 170, 120, 250), level(-20, 470, 193, 130, 250), level(-20, 345, 204, 150, 235),
    { op: 'fbm', amp: 3.2, freq: 0.018, octaves: 4, seed: 11, warp: 0.3 },
    // A step in the hut couloir: the bed ends on a ledge, the frozen waterfall hangs over the edge
    level(51, 119, 277, 8, 23), level(24, 160, 212, 13, 29),
    // Tarn basin
    level(-30, 335, 194, 62, 104), level(48, 292, 194, 34, 84), level(-86, 372, 194, 26, 72), level(20, 380, 194, 20, 66),
    // Road from the car park to the avalanche gallery and on to the closed end below the headwall
    { op: 'path', points: ROAD, width: 7.5, falloff: 16, smooth: 90 },
    // Building ground: mountain station, hut, valley station, car park, gallery; a trodden step on the summit, the hay barn
    level(392, -198, 596, 19, 58), level(140, -20, 440, 15, 52), level(-150, 565, 187, 27, 80), level(-141, 634, 178, 21, 60),
    { op: 'mask_rect', x: -178, z: 345, hx: 7, hz: 36, falloff: 15, target: 205 },
    level(-209, -467, 854, 5, 17), level(-20, 585, 194.2, 12, 26),
    // Benches for the supports of the cable car
    level(338.5, -112.9, 559, 9, 26), level(207, 69.7, 432.5, 10, 28),
  ],
  layers: [
    { texture: 'snow_02' },
    { texture: 'asphalt_02', mask: 'path', noise: 0.75, albedo: '#46484b', height: [-1000, -999, 240, 260], material: 'asphalt' },
    { texture: 'rock_face_03', slope: [52, 57, 90, 91], noise: 0.5, scale: 3, albedo: '#5a5c60' },
    { texture: 'rock_face_03', slope: [54, 60, 90, 91], noise: 0.4, scale: 8, albedo: '#696b6e' },
    // Gullies and ledges hold the snow, ribs are blown bare
    { texture: 'snow_02', mask: 'flow', slope: [-2, -1, 60, 70], noise: 0.5 },
  ],
};
