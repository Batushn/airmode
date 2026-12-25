// Ground plan of Iron Bridge: x = east along the deck, z = south, water at y = 0. Headings are compass degrees, 0 = north = -Z.
import type { Vec3 } from '../../core/types';

export type XZ = readonly [x: number, z: number];

/** The suspension bridge stands at the origin and runs from west to east. */
export const BRIDGE = { span: 400, side: 110, deck: 38, width: 12, sag: 0.11, truss: 6 } as const;
export const TOWER_X = BRIDGE.span / 2;
export const TOWER_TOP = BRIDGE.deck + BRIDGE.span * BRIDGE.sag + 4;
/** Planes of the main cables and hangers. */
export const CABLE_Z = BRIDGE.width / 2 + 2.2;
/** Middle of the main cable, the same curve as in the prefab. */
export function cableY(x: number): number {
  const a = Math.abs(x), low = BRIDGE.deck + 3.2;
  if (a <= TOWER_X) return low + (TOWER_TOP - low) * (a / TOWER_X) ** 2;
  const t = (a - TOWER_X) / BRIDGE.side;
  return TOWER_TOP + (BRIDGE.deck - 1.5 - TOWER_TOP) * t - 4 * t * (1 - t) * BRIDGE.side * 0.035;
}
/** Lowest edge of the stiffening truss. */
export const TRUSS_Y = BRIDGE.deck - 0.9 - BRIDGE.truss - 0.2;

/** Low sun over the south-east shore. */
export const SUN = { azimuth: 116, elevation: 8 };

/** The railway bridge that was here first: deck height, line and the stone piers that are left. */
export const OLD = { z: 150, deck: 15, pitch: 44, piers: [-93, -49, -5, 39, 83] } as const;
export const FERRY = { x: -58, z: 70, heading: 330, length: 64 } as const;
export const QUAY = { x: 226, z0: 88, z1: 208, y: 2.4, apron: 34 } as const;
export const ISLET = { x: 34, z: -186, r: 17, y: 2.6 } as const;
export const VIEW = { x: -284, z: 124, r: 17, y: 54.8 } as const;
export const BATTERY = { x: -262, z: -84, r: 19, y: 33 } as const;
/** Houses above the quay: x, z, height of their terrace. */
export const TERRACES = [[283, 137, 5], [299, 143, 6.4], [284, 154, 5.4], [288, 97, 5.4]] as const;
export const MAST: XZ = [-392, 118];

/** Roads with the height of their surface; `half` is half the carriageway. */
export interface Road { pts: Vec3[]; half: number; paved: boolean }
export const ROADS: Record<'west' | 'spur' | 'east' | 'down' | 'track' | 'fort', Road> = {
  west: { half: 5, paved: true, pts: [[-328, 37.9, 0], [-352, 37.9, 0], [-392, 39.5, -12], [-432, 43, -48], [-466, 47, -100], [-500, 50, -140], [-540, 52, -180]] },
  spur: { half: 3.4, paved: true, pts: [[-352, 37.9, 2], [-359, 40, 26], [-346, 45.5, 62], [-324, 51, 94], [-300, 54.6, 116], [-286, 54.8, 124]] },
  east: { half: 5, paved: true, pts: [[328, 37.9, 0], [352, 37.9, 0], [396, 39, -10], [440, 42, -44], [480, 46, -90], [540, 48, -130]] },
  down: { half: 3.4, paved: true, pts: [[352, 37.9, 2], [384, 36.4, 16], [402, 32, 52], [398, 26, 96], [376, 19.5, 138], [340, 12, 166], [300, 5.6, 176], [258, 2.45, 172]] },
  track: { half: 2.3, paved: false, pts: [[-222, 14.7, 150], [-246, 16.8, 152], [-272, 22.5, 162], [-298, 31, 180], [-324, 40, 180], [-340, 47, 152], [-326, 52, 124], [-302, 54.6, 118]] },
  fort: { half: 2, paved: false, pts: [[-392, 39.5, -14], [-372, 40, -46], [-338, 38.5, -78], [-300, 35, -92], [-272, 33, -86]] },
};

/** Smooth open curve through points in space, about `step` metres apart. */
export function curve(pts: readonly Vec3[], step = 1): Vec3[] {
  const out: Vec3[] = [], at = (i: number): Vec3 => pts[Math.min(pts.length - 1, Math.max(0, i))]!;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[2] - b[2]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push([0, 1, 2].map((q) => 0.5 * (2 * b[q]! + (c[q]! - a[q]!) * t + (2 * a[q]! - 5 * b[q]! + 4 * c[q]! - d[q]!) * t * t + (3 * b[q]! - a[q]! - 3 * c[q]! + d[q]!) * t * t * t)) as Vec3);
    }
  }
  out.push([...at(pts.length - 1)]);
  return out;
}
/** Small deterministic generator, so that the map looks the same every time. */
export function seeded(seed: number): () => number {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
