// Ground plan of the wind farm: a long ridge in the north, the farm in the valley, the old mill on its knoll in the west and the building site in the east.
// x = east, z = south, in metres. Headings are compass degrees, 0 = north = -Z.
import { deflateSync } from 'fflate';
import type { TerrainOp } from '../../core/types';

export type XZ = readonly [x: number, z: number];

export const SIZE = 1280;
/** Water level of the farm pond. */
export const WATER_Y = 10.35;
export const POND = { x: -92, z: 108, hx: 44, hz: 42 };

/** Turbines on the ridge from west to east; the last one is the hero on the spur above the farm. */
export const RIDGE: XZ[] = [[-420, -285], [-265, -338], [-105, -347], [55, -347], [215, -342], [375, -290]];
export const HERO: XZ = [215, -12];
/** The one that is still being built, and what lies around it. */
export const SITE: XZ = [400, 20];
export const MILL: XZ = [-195, 50];
export const LOOKOUT: XZ = [-6, 318];
/** Single turbines in the south, so that the skyline is never empty when one turns around. */
export const SOUTH: XZ[] = [[-385, 395], [345, 452]];

export const MAIN: XZ[] = [[640, 366], [560, 330], [430, 292], [310, 240], [205, 190], [120, 165], [40, 158], [-60, 166], [-170, 190], [-300, 225], [-430, 250], [-560, 262], [-640, 256]];
const CREST: XZ[] = [[-470, -218], [-400, -258], [-300, -304], [-190, -322], [-80, -322], [-20, -312], [60, -320], [170, -320], [280, -302], [380, -262], [450, -210]];
const CLIMB: XZ[] = [[140, 172], [160, 112], [150, 40], [112, -34], [62, -96], [30, -164], [4, -232], [-20, -312]];
const HERO_WAY: XZ[] = [[150, 40], [178, 22], [206, 10]];
const SITE_WAY: XZ[] = [[438, 294], [452, 210], [436, 130], [414, 70], [398, 44]];
const MILL_WAY: XZ[] = [[-170, 190], [-206, 150], [-216, 104], [-197, 68]];
const LOOKOUT_WAY: XZ[] = [[44, 158], [66, 206], [52, 266], [22, 308], [-4, 319]];
const SOUTH_WAY: XZ[] = [[-300, 225], [-344, 300], [-380, 376]];
const YARD_WAY: XZ[] = [[44, 158], [46, 128], [44, 106]];

interface Road { points: XZ[]; width: number; falloff: number; smooth: number; lower?: number }
const pad = (a: XZ, b: XZ, width: number, falloff = 12): Road => ({ points: [a, b], width, falloff, smooth: 90 });
export const ROADS: Road[] = [
  { points: CREST, width: 4.2, falloff: 7, smooth: 40, lower: 0.05 }, { points: CLIMB, width: 4.2, falloff: 6, smooth: 34, lower: 0.05 },
  { points: SITE_WAY, width: 5, falloff: 7, smooth: 34 }, { points: SOUTH_WAY, width: 3.6, falloff: 5, smooth: 30 },
  { points: MILL_WAY, width: 3, falloff: 4, smooth: 20, lower: 0.05 }, { points: LOOKOUT_WAY, width: 3, falloff: 4, smooth: 20, lower: 0.05 },
  // crane pads next to the feet of the towers
  ...RIDGE.map(([x, z]) => pad([x - 9, z + 9], [x + 11, z + 9], 20)), ...SOUTH.map(([x, z]) => pad([x - 8, z + 7], [x + 10, z + 7], 18)),
  pad([HERO[0] - 10, HERO[1] + 8], [HERO[0] + 10, HERO[1] + 7], 20), { points: HERO_WAY, width: 4.2, falloff: 5, smooth: 20 },
  // the building site: assembly area in the south, tower sections in the north
  pad([388, 34], [452, 40], 40, 18), pad([384, -54], [384, 4], 17, 14),
  // farm yard, lay-by with the view
  pad([-8, 107], [92, 107], 19, 10), pad([44, 84], [56, 84], 13, 6), { points: YARD_WAY, width: 5, falloff: 4, smooth: 12 }, pad([-11, 319.5], [7, 320.5], 5.6, 4),
  { points: MAIN, width: 6.2, falloff: 8, smooth: 40, lower: 0.05 },
];

const hill = (x: number, z: number, radius: number, height: number, noise = 0.28): TerrainOp => ({ op: 'mound', x, z, radius, height, noise });
export const OPS: TerrainOp[] = [
  { op: 'flat', height: 12 }, { op: 'fbm', amp: 7, freq: 0.0026, octaves: 4, seed: 11, warp: 0.3, gain: 0.4 },
  hill(-450, -235, 290, 34), hill(-250, -320, 300, 36), hill(-40, -345, 300, 34), hill(170, -340, 300, 36), hill(380, -265, 290, 36),
  hill(225, -20, 190, 20, 0.2), hill(425, 30, 230, 26, 0.2), hill(MILL[0], MILL[1], 150, 22, 0.15),
  hill(0, 450, 260, 31, 0.15), hill(-385, 395, 250, 24), hill(350, 455, 230, 22), hill(-540, 40, 240, 22),
  { op: 'mask_rect', x: 30, z: 98, hx: 66, hz: 36, falloff: 46, target: 12.6 },
  { op: 'mask_radial', x: POND.x, z: POND.z, inner: 60, outer: 118, target: 11.5 },
  { op: 'mound', x: POND.x, z: POND.z, radius: 38, height: -4.2, noise: 0.4 },
  { op: 'fbm', amp: 0.28, freq: 0.03, octaves: 2, seed: 5 },
  ...ROADS.map((r): TerrainOp => ({ op: 'path', points: r.points as [number, number][], width: r.width, falloff: r.falloff, smooth: r.smooth, lower: r.lower ?? 0 })),
];

// ───────── fields

type Crop = 'wheat' | 'stubble' | 'sun' | 'soil';
/** Convex corners in order. */
const FIELDS: [Crop, XZ[]][] = [
  // cut open in front of the lookout, so that a drone on its pad sees the valley
  ['stubble', [[-40, 291], [22, 291], [22, 321], [-40, 321]]], ['stubble', [[-40, 292], [-18, 292], [-36, 262], [-58, 262]]],
  // around the lookout: wheat down the slope, the race runs over the stubble at its foot
  ['wheat', [[-150, 276], [128, 268], [150, 428], [-176, 430]]], ['stubble', [[-90, 178], [30, 170], [128, 178], [122, 260], [-88, 266]]],
  ['sun', [[-196, 208], [-98, 186], [-98, 268], [-168, 270], [-206, 262]]], ['wheat', [[140, 184], [298, 250], [270, 330], [142, 262]]],
  ['wheat', [[166, 276], [262, 340], [240, 440], [164, 428]]], ['soil', [[-300, 240], [-216, 226], [-190, 282], [-196, 400], [-290, 392]]],
  ['stubble', [[-560, 280], [-440, 268], [-420, 440], [-560, 470]]], ['wheat', [[-190, 444], [260, 446], [230, 610], [-210, 610]]], ['wheat', [[-330, 410], [-210, 410], [-230, 600], [-400, 600]]],
  // the valley behind the farm, half of it already harvested
  ['stubble', [[-54, -51], [16, -45.5], [20, 58], [-30, 56]]], ['stubble', [[16, -53.5], [92, -48], [128, 60], [18, 58]]], ['wheat', [[-70, -112], [16, -103], [16, -45.5], [-54, -51]]], ['wheat', [[14, -103], [52, -100], [92, -48], [14, -53.6]]],
  ['wheat', [[-152, -96], [-78, -112], [-60, -34], [-68, 40], [-110, 44], [-150, -10]]], ['sun', [[-300, -60], [-160, -100], [-158, -24], [-250, 6], [-310, 0]]],
  // the south side of the ridge
  ['wheat', [[-440, -232], [-300, -290], [-280, -120], [-440, -84]]], ['wheat', [[-292, -290], [-190, -310], [-86, -310], [-84, -122], [-270, -120]]],
  ['soil', [[-76, -306], [-30, -298], [16, -170], [44, -108], [-76, -122]]], ['wheat', [[24, -304], [160, -308], [150, -120], [76, -104], [40, -170]]],
  ['stubble', [[170, -308], [276, -290], [270, -140], [160, -122]]], ['wheat', [[286, -288], [372, -252], [440, -200], [420, -80], [280, -130]]],
  // behind the crest
  ['wheat', [[-560, -262], [-440, -300], [-250, -372], [-240, -560], [-560, -560]]], ['wheat', [[-236, -374], [60, -376], [80, -560], [-228, -560]]], ['stubble', [[90, -376], [240, -370], [260, -560], [100, -560]]], ['wheat', [[250, -366], [380, -318], [560, -210], [560, -560], [270, -560]]],
  // the spur and the eastern hill
  ['wheat', [[166, -114], [272, -130], [330, -60], [326, 70], [214, 92], [172, 40], [138, -30]]], ['sun', [[176, 100], [330, 80], [340, 190], [300, 226], [172, 168]]],
  ['wheat', [[348, 80], [396, 74], [428, 150], [436, 276], [348, 236]]], ['wheat', [[460, 70], [600, 40], [600, 300], [452, 280]]], ['wheat', [[340, -70], [372, -72], [372, 60], [340, 64]]], ['soil', [[408, -110], [560, -130], [590, 10], [470, 14], [400, -10]]],
  // west
  ['wheat', [[-600, -60], [-450, -50], [-330, 20], [-330, 190], [-590, 230]]], ['stubble', [[-318, 30], [-262, 24], [-250, 120], [-236, 190], [-318, 206]]],
];

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const toLine = (p: readonly XZ[], x: number, z: number): number => {
  let d = 1e9;
  for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1]!, [bx, bz] = p[i]!, t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)); d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az))); }
  return d;
};
/** Distance to the edge of a convex field, positive inside. */
function inside(p: readonly XZ[], x: number, z: number): number {
  let d = 1e9, turn = 0;
  for (let i = 0; i < p.length; i++) { const [ax, az] = p[i]!, [bx, bz] = p[(i + 1) % p.length]!, [cx, cz] = p[(i + 2) % p.length]!; turn += (bx - ax) * (cz - bz) - (bz - az) * (cx - bx); }
  for (let i = 0; i < p.length; i++) { const [ax, az] = p[i]!, [bx, bz] = p[(i + 1) % p.length]!; d = Math.min(d, (Math.sign(turn) * ((bx - ax) * (z - az) - (bz - az) * (x - ax))) / Math.hypot(bx - ax, bz - az)); }
  return d;
}
/** Four masks for the terrain layers: wheat, stubble, sunflowers, bare soil. */
export function groundPaint(): string {
  const N = 512, d = new Uint8Array(N * N * 4), channel: Record<Crop, number> = { wheat: 0, stubble: 1, sun: 2, soil: 3 };
  const roads = ROADS.map((r) => ({ ...r, x0: Math.min(...r.points.map((p) => p[0])) - 30, x1: Math.max(...r.points.map((p) => p[0])) + 30, z0: Math.min(...r.points.map((p) => p[1])) - 30, z1: Math.max(...r.points.map((p) => p[1])) + 30 }));
  const boxes = FIELDS.map(([crop, p]) => ({ crop, p, x0: Math.min(...p.map((q) => q[0])) - 6, x1: Math.max(...p.map((q) => q[0])) + 6, z0: Math.min(...p.map((q) => q[1])) - 6, z1: Math.max(...p.map((q) => q[1])) + 6 }));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const wx = (i / (N - 1) - 0.5) * SIZE, wz = (j / (N - 1) - 0.5) * SIZE;
    // Nobody ploughs along a ruler
    const x = wx + 3 * Math.sin(wz / 37) + 2 * Math.sin(wz / 15 + 1), z = wz + 3 * Math.sin(wx / 41 + 2) + 2 * Math.sin(wx / 17);
    let verge = 1e9;
    for (const r of roads) if (wx > r.x0 && wx < r.x1 && wz > r.z0 && wz < r.z1) verge = Math.min(verge, toLine(r.points, wx, wz) - r.width / 2);
    const shore = Math.hypot((wx - POND.x) / 56, (wz - POND.z) / 52);
    const free = Math.min(clamp((verge - 1.6) / 1.8), clamp((shore - 1) * 12));
    if (free <= 0) continue;
    for (const f of boxes) if (wx > f.x0 && wx < f.x1 && wz > f.z0 && wz < f.z1) {
      const v = clamp(inside(f.p, x, z) / 2.6) * free * 255, q = (j * N + i) * 4 + channel[f.crop];
      if (v > d[q]!) d[q] = v;
    }
  }
  const z = deflateSync(d, { level: 6 });
  let s = '';
  for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192));
  return btoa(s);
}

/** Small deterministic generator, so that the farm looks the same every time. */
export function seeded(seed: number): () => number {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Telephone poles along the southern verge of the main road, and how high the ground is there. */
export const POLES: XZ[] = (() => {
  const out: XZ[] = [], step = 46;
  let left = 24;
  for (let i = 1; i < MAIN.length; i++) {
    const [ax, az] = MAIN[i - 1]!, [bx, bz] = MAIN[i]!, d = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / d, uz = (bz - az) / d;
    for (; left < d; left += step) out.push([Math.round((ax + ux * left + uz * 7.2 * Math.sign(-ux)) * 10) / 10, Math.round((az + uz * left - ux * 7.2) * 10) / 10]);
    left -= d;
  }
  return out;
})();
export const POLE_Y = [13.4, 13.7, 13.3, 13.2, 14.7, 16, 15.4, 13.2, 12, 12.3, 12.9, 13.1, 12.6, 12.2, 11.3, 11.3, 11.3, 11.3, 12.7, 15.4, 18.9, 22.2, 23.8, 24.2, 23.1, 20.2, 14.9, 10.2, 9.7];
