// People of the square: sixteen looks that stand, walk, look at a phone or sit. They face -Z. The same look is one shape for the renderer.
import { LANE } from './plan';
import type { Build, P2, P3, Surf } from '../../world/prefabs/urban/lib/build';

const TOPS = ['#d6d0c4', '#2f3d55', '#5a5f4a', '#6e4a40', '#7f8489', '#4e6880', '#24262a', '#b3a184', '#5c3a42', '#cfd4d6', '#3d504c', '#8f7450', '#8391a0', '#463a34', '#85655c', '#bdb3a4'] as const;
const LEGS = ['#2b3444', '#23252a', '#8c7c62', '#3f4a5c', '#4a4640', '#5a6a80'] as const;
const SKIN = ['#c99a78', '#b98663', '#d6ab8b', '#a87552'] as const, HAIR = ['#1d1814', '#2e211a', '#4a3526', '#8d8a86', '#15120f', '#6a4c30'] as const;
const oval = (rx: number, rz: number, n: number): P2[] => Array.from({ length: n }, (_, i): P2 => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * rx, Math.sin(a) * rz]; });
/** A soft limb or body along a line, the width given for every point. */
const limb = (b: Build, s: Surf, pts: P3[], w: number[], n: number, flat = 1, up: P3 = [0, 0, 1]): void => b.sweep(s, oval(1, flat, n), pts, { closedProfile: true, smooth: true, caps: true, up, scale: (t) => w[Math.round(t * (w.length - 1))]! });

export type Pose = 'stand' | 'walk' | 'phone' | 'sit';
export function person(b: Build, look: number, pose: Pose): void {
  const k = Math.round(look), h = (n: number): number => { const v = Math.sin(k * 91.7 + n * 47.3) * 9871.3; return v - Math.floor(v); };
  const woman = k % 2 === 1, scarf = woman && k % 6 === 1, dress = woman && k % 6 === 5, long = woman && !scarf, sleeves = dress || h(1) < 0.4;
  const top = b.pal(TOPS[k % 16]!, 0.92), low = b.pal(LEGS[Math.floor(h(2) * 6)]!, 0.95), skin = b.pal(SKIN[Math.floor(h(3) * 4)]!, 0.7), hair = b.pal(HAIR[Math.floor(h(4) * 6)]!, 0.75), shoe = b.pal(h(5) < 0.5 ? '#1c1a19' : '#d5d2cb', 0.7), bag = b.pal(['#5b3a24', '#1f1f22', '#8c2f2f'][k % 3]!, 0.8), veil = b.pal(['#7a3b4a', '#d9cdb8', '#3b4f6b'][Math.floor(h(6) * 3)]!, 0.9);
  const sit = pose === 'sit', size = (woman ? 0.94 : 1) + 0.05 * (h(7) - 0.5), drop = sit ? -0.39 : 0;
  // Three shapes: every finger's width counts close by, from forty metres on a head, a coat and two legs are enough
  const build = (level: 0 | 1 | 2): void => {
    const fine = level === 0, tiny = level === 2, n = fine ? 9 : tiny ? 4 : 5, q = (v: P3): P3 => [v[0] * size, v[1] * size, v[2] * size], line = (s: Surf, pts: P3[], w: number[], flat = 1, up?: P3, m = n): void => limb(b, s, pts.map(q), w.map((x) => x * size), m, flat, up), ball = (s: Surf, r: P3, at: P3, seg = fine ? 10 : tiny ? 4 : 6): void => b.sphere(s, q(r), q(at), { seg });
    // Legs
    for (const s of [-1, 1]) {
      const swing = pose === 'walk' ? s * 0.2 : 0, wide = dress ? 0.075 : 0.092, x = s * wide;
      const pts: P3[] = sit ? [[x, 0.5, 0], [x * 1.25, 0.5, -0.4], [x * 1.25, 0.44, -0.45], [x * 1.2, 0.08, -0.42]] : [[x, 0.9, 0], [x * 1.08, 0.5, -0.03 - swing * 0.65 - (swing < 0 ? 0.05 : 0)], [x * 1.12, 0.08 + (swing < 0 ? 0.05 : 0), 0.02 - swing * 1.15]];
      const end = pts[pts.length - 1]!; line(dress ? skin : low, pts, sit ? [0.082, 0.07, 0.062, 0.046] : dress ? [0.07, 0.05, 0.036] : [0.082, 0.066, 0.05], 1, sit ? [1, 0, 0] : undefined, fine ? 8 : 4);
      ball(shoe, [0.046, 0.045, 0.125], [end[0], end[1] - 0.035, end[2] - 0.055]);
    }
    if (dress && !sit) line(top, [[0, 1, 0], [0, 0.8, 0], [0, 0.42, 0]], [0.155, 0.19, 0.235], 0.75);
    // Body, a coat hangs a little lower
    const hem = 0.82 - (h(8) < 0.4 ? 0.07 : 0), bodyW = woman ? [0.19, 0.186, 0.138, 0.16, 0.165, 0.07] : [0.196, 0.188, 0.168, 0.19, 0.195, 0.075];
    line(top, [hem, 0.94, 1.12, 1.3, 1.42, 1.5].map((y): P3 => [0, y + drop, 0]), bodyW, 0.62);
    // Arms
    for (const s of [-1, 1]) {
      const sh: P3 = [s * (woman ? 0.17 : 0.2), 1.405 + drop, 0], swing = pose === 'walk' ? s * 0.16 : 0, up = pose === 'phone' && s > 0;
      const el: P3 = up ? [s * 0.25, 1.15, -0.03] : sit ? [s * 0.25, 1.15 + drop, -0.03] : [s * 0.25, 1.14, 0.02 + swing * 0.5], hand: P3 = up ? [s * 0.09, 1.24, -0.25] : sit ? [s * 0.13, 0.62, -0.27] : [s * 0.235, 0.89, -0.05 + swing * 1.5];
      line(top, [sh, el], [0.058, 0.045], 1, undefined, fine ? 7 : 4); line(sleeves ? skin : top, [el, hand], sleeves ? [0.037, 0.027] : [0.044, 0.035], 1, up || sit ? [1, 0, 0] : undefined, fine ? 7 : 4); if (!tiny) { ball(skin, [0.032, 0.05, 0.04], hand, fine ? 7 : 4); ball(top, [0.059, 0.059, 0.059], [sh[0], sh[1], sh[2]], fine ? 8 : 5); } if (fine) ball(top, [0.046, 0.046, 0.046], el, 8);
      if (up && fine) b.box(b.pal('#15171a', 0.2), [0.07, 0.14, 0.012], q([hand[0] - 0.01, hand[1] + 0.07, hand[2] - 0.02]), { rot: [-25, 0, 0] });
    }
    // Head
    const y = 1.635 + drop; line(skin, [[0, 1.46 + drop, 0.005], [0, 1.58 + drop, -0.005]], [0.055, 0.05]);
    ball(skin, [0.076, 0.112, 0.094], [0, y, -0.012], fine ? 14 : tiny ? 5 : 7); if (fine) ball(skin, [0.011, 0.02, 0.014], [0, y - 0.012, -0.102], 6);
    if (scarf) { ball(veil, [0.099, 0.128, 0.112], [0, y + 0.012, 0.022], fine ? 14 : 7); line(veil, [[0, y - 0.06, 0.012], [0, 1.44 + drop, 0.0]], [0.085, 0.15], 0.72); }
    else if (!woman && k % 8 === 2) { b.sphere(hair, q([0.083, 0.1, 0.1]), q([0, y + 0.01, 0.012]), { seg: n }); b.sphere(b.pal('#4a453c', 0.95), q([0.098, 0.044, 0.118]), q([0, y + 0.085, -0.018]), { seg: n + 2, rot: [-8, 0, 0] }); }
    else { ball(hair, [0.085, 0.094, 0.098], [0, y + 0.04, 0.02], fine ? 14 : tiny ? 5 : 7); if (long) ball(hair, [0.088, 0.17, 0.06], [0, y - 0.05, 0.062]); }
    // Something to carry
    if (h(9) < 0.45 && !sit) { const s = pose === 'phone' ? -1 : 1; b.box(bag, q([0.09, 0.24, 0.27]), q([s * 0.285, 0.86, 0.03]), { bevel: fine ? 0.02 : 0 }); if (fine && woman) b.tube(bag, ([[s * 0.28, 0.97, 0.1], [s * 0.2, 1.44, 0.02], [s * 0.28, 0.97, -0.06]] as P3[]).map(q), 0.008, { seg: 4 }); }
    else if (h(9) > 0.8 && !sit) b.box(bag, q([0.27, 0.4, 0.13]), q([0, 1.22, 0.17]), { bevel: fine ? 0.04 : 0 });
  };
  b.lod(0, 16, () => build(0)); b.lod(16, 40, () => build(1)); b.lod(40, 120, () => build(2));
}

/** Standing [x, z, looks to (degrees, 0 = -z)] and sitting people of the square, the lanes and the shore. */
export const STAND: [number, number, number][] = [
  [-19, 10.6, 60], [-18.2, 11.7, 60], [-10, -19, 150], [-11, -19.6, 150], [6, 20, 0], [33, 2, -80], [34, 3, -80], [44, -6, 130], [40, 15, 60], [28, 28, 40], [-14, 36, 20], [0, 34, 0], [16, -34, 200], [36, -34, 100], [62, 42, 60], [70, 44, 20], [-32, 48, 90], [2, 46, 170], [18, 7, -70], [19, 6, 120], [17.6, 5.6, 20], [27, -9, 60], [28, -8.2, 60], [30, 16, -40], [40, 6, 90], [41, 6.8, 90], [33, -12.6, 200], [46, -16.6, 160], [50, -13, 90], [69, 4, -90], [70, 4.8, -100], [10, 26, 10], [11.2, 26.6, 10], [-6, 28, -30], [-22, 32, 140], [-23, 31, -40], [8, -30, 180], [-8, -36, 170], [-9, -35.2, 170], [30, 36, -120], [48, 34, -90], [49, 35, -90], [67, 39, -40], [68, 35.6, 90],
  [-108, -20, 90], [-109, 4, 90], [-108.4, 5, 100], [-104, 30, 0], [-105, 31, 0], [-108, -50, 80], [-103, -90, 180], [-93.7, -2, 90], [-94.2, 4, 90], [-94, 8, 80], [-94, 16, 95], [-86.4, 0, -90], [-86.2, 9, -90], [-122, 72, 90], [-124, 59, 0], [-160, 73, 60], [-166, 60, 90], [-100, 62, 90], [-103, 66, 90],
  ...Array.from({ length: 30 }, (_, i): [number, number, number] => { const h = (k: number): number => { const v = Math.sin(i * 12.9 + k * 78.2) * 43758.5; return v - Math.floor(v); }; return [LANE.x0 + 19 + i * 1.75 + h(1) * 1.4, LANE.z + (i % 2 ? 1 : -1) * (2.35 + 0.3 * h(2)), i % 3 ? (i % 2 ? 180 : 0) + 30 * (h(3) - 0.5) : i % 2 ? 90 : -90]; }),
];
export const SIT: [number, number, number][] = [[-20.4, -19.5, -45], [-20.9, -19, -45], [20, -20, 45], [19.4, -20.6, 45], [20.2, 19.6, 135], [-30, 29.7, 90], [-30, 30.3, 90], [-27, -13, 90], [34, -28, 0], [44.4, 40, 180]];
