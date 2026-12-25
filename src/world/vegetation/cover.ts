// Ground plants: every kind is one picture of an atlas, put together from photographed blades, leaves and flowers. Which kinds grow where is
// described by tables that the grass shader reads.
import * as THREE from 'three';
import type { GroundCover, TerrainLayer } from '../../core/types';
import type { GroundSprite } from './atlas/sprites';
import { Rng, clamp, lerp } from './rand';
import { type V3, add, norm } from './skeleton';
import { type Rgb, type TwigAtlas, TwigSheet, bakeSheet } from './twigs';

export const COLS = 8, ROWS = 4;

interface PlantKind {
  /** Size of the picture in metres. */
  w: number;
  h: number;
  /** How far the colour follows the ground, 0..1. */
  match: number;
  /** How easily the wind bends it. */
  bend: number;
  /** 1: height follows the grass height of the map, 0: always its own. */
  scale: number;
  /** Share of single blades that grow between the tufts right in front of the lens. */
  blades?: number;
  /** Picture that lies flat under the tuft and hides the soil: 0 none, 1 green, 2 straw. */
  floor?: 0 | 1 | 2;
  /** Pictures lean out from the middle by this angle, like the fronds of a fern. */
  crown?: number;
  draw: (s: TwigSheet, cell: number, rng: Rng, w: number, h: number) => void;
}

// ───────────────────────────── Pictures

/** Line that starts steep and leans over. `over` is the sideways reach relative to the length. */
function arc(from: V3, length: number, lean: number, over: number, n: number, rng: Rng): V3[] {
  const pts: V3[] = [from];
  let a = lean;
  for (let i = 1; i <= n; i++) {
    pts.push(add(pts[i - 1]!, [Math.sin(a), Math.cos(a), rng.spread(0.06)], length / n));
    a += (over / n) * (0.5 + i / n) + rng.spread(0.05);
  }
  return pts;
}
const GREEN: Rgb = [0.62, 0.72, 0.5];
const vary = (c: Rgb, rng: Rng, k = 0.18): Rgb => { const v = rng.range(1 - k, 1 + k), h = rng.spread(k * 0.45); return [c[0] * v * (1 + h), c[1] * v, c[2] * v * (1 - h)]; };
const BLADES: GroundSprite[] = ['blade_a', 'blade_b', 'blade_c', 'blade_d', 'blade_e'];
const DRY: GroundSprite[] = ['dry_a', 'dry_b', 'dry_c'];

function blades(s: TwigSheet, rng: Rng, w: number, h: number, n: number, tint: Rgb, o: { dry?: number; width?: number; over?: number; low?: number; dryTint?: Rgb; z?: number } = {}): void {
  for (let i = 0; i < n; i++) {
    const q = (i + rng.next()) / n * 2 - 1;
    const x = q * w * 0.36 + rng.spread(w * 0.03);
    const l = h * rng.range(o.low ?? 0.45, 1.02) * (1 - 0.25 * q * q);
    const lean = q * 0.32 + rng.spread(0.2), over = (q * 0.8 + rng.spread(0.7)) * (o.over ?? 1);
    const dry = rng.chance(o.dry ?? 0.08);
    const z = rng.spread(0.3) + (o.z ?? 0);
    const r = Math.max(0.0032, h * rng.range(0.012, 0.021)) * (o.width ?? 1);
    const pts = arc([x, -0.01, z], l, lean, over, 7, rng);
    s.blade(rng.pick(dry && rng.chance(0.4) ? DRY : BLADES), pts, dry ? r * 0.8 : r, vary(dry ? (o.dryTint ?? [0.8, 0.72, 0.5]) : tint, rng, 0.24), { trans: dry ? 0.4 : 0.85 });
  }
}
function clumps(s: TwigSheet, rng: Rng, w: number, size: number, n: number, tint: Rgb, ids: GroundSprite[] = ['clump_a', 'clump_b', 'clump_c', 'clump_d', 'clump_e']): void {
  for (let i = 0; i < n; i++) {
    const q = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
    const flip = rng.chance(0.5) ? 1 : -1;
    s.leaf(rng.pick(ids), [q * w * 0.24 + rng.spread(w * 0.03), -size * 0.03, -0.15 + i * 0.03], [rng.spread(0.08), 1, 0], [flip, 0, rng.spread(0.2)], size * rng.range(0.85, 1.15), vary(tint, rng), { fold: 0, curl: 0, trans: 0.8 });
  }
}
function stalk(s: TwigSheet, from: V3, to: V3, r: number, c: Rgb, bow = 0): V3[] {
  const pts: V3[] = [0, 0.25, 0.5, 0.75, 1].map((t): V3 => [lerp(from[0], to[0], t) + bow * t * (1 - t), lerp(from[1], to[1], t), lerp(from[2], to[2], t)]);
  s.stem(pts, r, r * 0.6, c, 0.3);
  return pts;
}
const STEM: Rgb = [0.1, 0.15, 0.045];

function bouquet(s: TwigSheet, rng: Rng, w: number, h: number, n: number, head: (p: V3, i: number) => void): void {
  for (let i = 0; i < n; i++) {
    const q = n > 1 ? ((i + 0.5 + rng.spread(0.3)) / n) * 2 - 1 : rng.spread(0.2);
    const top: V3 = [q * w * 0.36, h * rng.range(0.55, 0.9), 0.1 + rng.spread(0.12)];
    stalk(s, [q * w * 0.12, 0, 0], top, h * 0.0055, vary(STEM, rng), rng.spread(w * 0.2));
    head(top, i);
  }
}

function meadow(tint: Rgb, dry: number) {
  return (s: TwigSheet, c: number, rng: Rng, w: number, h: number): void => {
    s.cell(c, w, h);
    clumps(s, rng, w, h * 0.62, 3, [tint[0] * 1.12, tint[1] * 1.12, tint[2] * 1.1]);
    blades(s, rng, w, h * 0.97, 58, tint, { dry, low: 0.4 });
  };
}
const lawn = (s: TwigSheet, c: number, rng: Rng, w: number, h: number): void => {
  s.cell(c, w, h);
  clumps(s, rng, w, h * 1.05, 4, [0.72, 0.8, 0.6]);
  blades(s, rng, w, h * 0.9, 30, GREEN, { dry: 0.06, width: 1.2, low: 0.5 });
};
const straw = (seeds: number) => (s: TwigSheet, c: number, rng: Rng, w: number, h: number): void => {
  s.cell(c, w, h);
  blades(s, rng, w, h * 0.8, 34, [0.98, 0.86, 0.6], { dry: 0.55, width: 0.9, over: 1.2, dryTint: [0.85, 0.76, 0.56] });
  clumps(s, rng, w, h * 0.4, 2, [1.25, 1.02, 0.7]);
  for (let i = 0; i < seeds; i++) {
    const x = rng.spread(w * 0.3), top: V3 = [x * 1.25, h * rng.range(0.72, 0.8), 0.2];
    stalk(s, [x * 0.5, 0, 0.1], top, h * 0.0032, vary([0.42, 0.33, 0.17], rng), rng.spread(w * 0.15));
    s.leaf(rng.pick(['seed_a', 'seed_b', 'seed_c'] as const), add(top, [0, -h * 0.04, 0]), norm([x * 1.2 + rng.spread(0.15), 1, 0]), [1, 0, 0.1], h * rng.range(0.18, 0.25), vary([0.95, 0.85, 0.66], rng), { fold: 0, curl: 0 });
  }
};
/** Seen from above: blades that lean out from a crown, thinning towards the rim. */
const thatch = (tint: Rgb, dry: number) => (s: TwigSheet, c: number, rng: Rng, w: number, h: number): void => {
  s.cell(c, w, h);
  for (let i = 0; i < 330; i++) {
    const a = rng.range(0, 6.283), q = Math.sqrt(rng.next()) * 0.3, b = a + rng.spread(1.1), z = rng.spread(0.55);
    const l = rng.range(0.12, 0.2), x = Math.cos(a) * q, y = 0.5 + Math.sin(a) * q, bow = rng.spread(0.7);
    const pts: V3[] = [0, 1, 2, 3, 4].map((k): V3 => { const t = k / 4, d = b + bow * t; return [x + Math.cos(d) * l * t, y + Math.sin(d) * l * t, z]; });
    const old = rng.chance(dry), k = 0.62 + 0.4 * (z + 0.55) / 1.1;
    s.blade(rng.pick(old && rng.chance(0.4) ? DRY : BLADES), pts, rng.range(0.005, 0.009), vary(old ? [0.92 * k, 0.8 * k, 0.52 * k] : [tint[0] * k, tint[1] * k, tint[2] * k], rng), { trans: 0.5, dark: 0.55 });
  }
};
const DAISY: Rgb = [0.78, 0.77, 0.72], YOLK: Rgb = [0.72, 0.42, 0.02];

function nettle(s: TwigSheet, c: number, rng: Rng, w: number, h: number): void {
  s.cell(c, w, h);
  for (let k = 0; k < 4; k++) {
    const q = (k / 3) * 2 - 1, top = h * rng.range(0.72, 0.94), x0 = q * w * 0.12, x1 = q * w * 0.24 + rng.spread(0.02), z = rng.spread(0.2);
    stalk(s, [x0, 0, z], [x1, top, z], h * 0.006, [0.12, 0.13, 0.05]);
    for (let i = 0; i < 7; i++) {
      const t = 0.16 + (i / 6) * 0.84, size = lerp(w * 0.26, w * 0.12, t * t), y = top * t;
      for (const side of [-1, 1]) {
        const a = side * rng.range(0.95, 1.5) * (i === 6 ? 0.4 : 1);
        s.leaf(rng.chance(0.6) ? 'nettle_a' : 'nettle_b', [lerp(x0, x1, t), y, z + 0.02 * i + rng.spread(0.05)], [Math.sin(a), Math.cos(a), rng.spread(0.7)], [Math.cos(a), -Math.sin(a), rng.spread(0.7)], size * rng.range(0.85, 1.15), vary([0.7, 0.8, 0.72], rng), { fold: 0.2, curl: 0.35 });
      }
    }
  }
}
/** Half a crown of fronds, thin and of different age. */
const fern = (n: number, spread: number) => (s: TwigSheet, c: number, rng: Rng, w: number, h: number): void => {
  s.cell(c, w, h);
  for (let i = 0; i < n; i++) {
    const q = ((i + 0.5) / n) * 2 - 1, a = q * spread + rng.spread(0.1), old = rng.chance(0.12), k = rng.range(0.72, 1.1);
    const l = Math.min((h * 0.95) / Math.max(Math.cos(a), 0.3), (w * 0.47) / Math.max(Math.abs(Math.sin(a)), 0.3)) * rng.range(0.72, 1);
    s.leaf(rng.chance(0.5) ? 'fern_a' : 'fern_b', [q * 0.02, 0, rng.spread(0.25)], [Math.sin(a), Math.cos(a), rng.spread(0.3)], [Math.cos(a), -Math.sin(a), rng.spread(0.5)], l, old ? [1.15 * k, 0.8 * k, 0.5 * k] : [0.66 * k, 0.74 * k, 0.52 * k], { fold: 0.16, curl: 0.3, width: 0.95 });
  }
};
function rosette(ids: GroundSprite[], n: number, tint: Rgb, spread: number, size: number) {
  return (s: TwigSheet, rng: Rng, w: number, h: number): void => {
    for (let i = 0; i < n; i++) {
      const q = ((i + 0.5) / n) * 2 - 1, a = q * spread + rng.spread(0.12);
      const l = Math.min(h * 0.92 / Math.max(Math.cos(a), 0.25), (w * 0.47) / Math.max(Math.abs(Math.sin(a)), 0.2)) * rng.range(0.75, 1) * size;
      s.leaf(rng.pick(ids), [q * w * 0.03, 0, rng.spread(0.3)], [Math.sin(a), Math.cos(a), rng.spread(0.25)], [Math.cos(a), -Math.sin(a), rng.spread(0.5)], l, vary(tint, rng), { fold: 0.25, curl: 0.2 });
    }
  };
}
function wheat(s: TwigSheet, c: number, rng: Rng, w: number, h: number): void {
  s.cell(c, w, h);
  blades(s, rng, w, h * 0.62, 16, [1.3, 1.02, 0.55], { dry: 0.35, over: 1.5, width: 0.8, z: -0.2 });
  for (let i = 0; i < 17; i++) {
    const q = ((i + rng.next()) / 17) * 2 - 1, z = rng.spread(0.3);
    const col = vary([0.44, 0.31, 0.115], rng, 0.16);
    const top: V3 = [q * w * 0.42, h * rng.range(0.72, 0.84), z];
    const pts = stalk(s, [q * w * 0.36, 0, z], top, 0.0021, vary([0.4, 0.3, 0.12], rng), rng.spread(0.03));
    // the ear: overlapping grains in two rows, then awns
    const lean = rng.spread(0.35) + q * 0.1, d: V3 = norm([Math.sin(lean), Math.cos(lean), 0]), e: V3 = [d[1], -d[0], 0];
    const l = rng.range(0.075, 0.095);
    for (let k = 0; k < 11; k++) {
      const t = k / 10, p = add(pts[4]!, d, l * t), side = k % 2 ? 1 : -1;
      const g = add(add(p, e, side * 0.0042), [0, 0, 0.005], 1);
      s.stem([p, add(g, d, 0.007), add(add(p, e, side * 0.0024), d, 0.015)], 0.0042 * (1 - 0.45 * t), 0.0012, vary(col, rng, 0.14), 0.25);
      const tip = add(add(p, d, rng.range(0.035, 0.06)), e, side * rng.range(0.008, 0.018));
      s.stem([p, tip], 0.0011, 0.0005, vary([0.5, 0.37, 0.16], rng), 0.5);
    }
  }
}
function reeds(s: TwigSheet, c: number, rng: Rng, w: number, h: number): void {
  s.cell(c, w, h);
  for (let i = 0; i < 34; i++) {
    const q = rng.spread(1), z = rng.spread(0.3), old = rng.chance(0.28);
    s.blade(rng.pick(['blade_a', 'blade_c', 'blade_d'] as const), arc([q * w * 0.26, -0.01, z], h * rng.range(0.55, 0.98), q * 0.16 + rng.spread(0.08), (q * 0.5 + rng.spread(0.5)) * 0.9, 8, rng), rng.range(0.011, 0.019), vary(old ? [1.1, 0.88, 0.58] : [0.62, 0.72, 0.42], rng), { trans: 0.6, dark: 0.5 });
  }
  for (let i = 0; i < 4; i++) {
    const x = rng.spread(w * 0.24), y = h * rng.range(0.7, 0.86), z = 0.25 + i * 0.02;
    stalk(s, [x * 0.6, 0, z], [x, y, z], 0.0042, vary([0.2, 0.2, 0.08], rng), rng.spread(0.06));
    if (i === 1) for (const [a, b, r, k] of [[0.2, 0.183, 0.006, 0.8], [0.19, 0.03, 0.0098, 1], [0.04, 0.022, 0.0065, 0.85], [0.026, -0.05, 0.0024, 1.9]] as const) s.stem([[x, y - a, z + 0.02], [x, y - (a + b) / 2, z + 0.02], [x, y - b, z + 0.02]], r, r * 0.92, [0.125 * k, 0.072 * k, 0.036 * k]);
    else s.leaf('seed_a', [x, y - 0.06, z], [rng.spread(0.35), 1, 0], [1, 0, 0], 0.3, [0.85, 0.66, 0.5], { fold: 0, curl: 0 });
  }
}
/** Views: 0 front, 1 side, 2 back. */
const sunflower = (view: 0 | 1 | 2) => (s: TwigSheet, c: number, rng: Rng, w: number, h: number): void => {
  s.cell(c, w, h);
  const y = h * 0.845, bow = view === 1 ? 0.06 : 0;
  stalk(s, [0, 0, 0], [view === 1 ? 0.03 : 0, y, 0], 0.0145, [0.13, 0.17, 0.055], bow);
  for (let i = 0; i < 9; i++) {
    const t = 0.16 + (i / 8) * 0.72, side = i % 2 ? 1 : -1, a = side * rng.range(1.05, 1.55), size = lerp(0.3, 0.17, t);
    const p: V3 = [0, h * 0.84 * t, view === 2 ? 0.05 : rng.spread(0.2)];
    const mid: V3 = add(p, [Math.sin(a) * 0.1, Math.cos(a) * 0.1 + 0.035, 0]);
    s.stem([p, mid], 0.006, 0.005, [0.12, 0.17, 0.06]);
    // the petiole in the photograph starts inside ours
    const drop = a + side * rng.range(0.15, 0.55), dx = Math.sin(drop), dy = Math.cos(drop), back = size * 0.42;
    s.leaf('nettle_a', [mid[0] - dx * back, mid[1] - dy * back, mid[2]], [dx, dy, rng.spread(0.4)], [dy, -dx, rng.spread(0.5)], size * 1.5, vary([0.62, 0.66, 0.46], rng, 0.26), { fold: 0.2, curl: 0.3 });
  }
  const petal: Rgb = [0.66, 0.34, 0.016];
  if (view === 0) {
    s.flower([0, y, 0.45], 0.135, 26, 1.7, petal, [0.055, 0.03, 0.014], 0.52, 0.95, 0, rng, 2);
    for (let i = 0; i < 90; i++) { const a = i * 2.39996, q = Math.sqrt(i / 90) * 0.066; s.stem([[Math.cos(a) * q, y + Math.sin(a) * q * 0.95, 0.5], [Math.cos(a) * (q + 0.004), y + Math.sin(a) * (q + 0.004), 0.5]], 0.0022, 0.0018, i > 58 ? [0.3, 0.17, 0.03] : [0.075, 0.045, 0.02]); }
  } else if (view === 1) {
    s.flower([0.055, y, 0.35], 0.135, 22, 1.8, petal, [0.05, 0.03, 0.015], 0.5, 0.2, Math.PI / 2 - 0.12, rng, 2);
    // the back of the head: a flat bowl of overlapping green tips
    for (const [a, b, r, q] of [[-0.012, 0.012, 0.012, 0.03], [0.012, 0.03, 0.03, 0.05], [0.03, 0.046, 0.05, 0.058]] as const) s.stem([[a, y, 0.4], [(a + b) / 2, y, 0.4], [b, y, 0.4]], r, q, [0.085, 0.115, 0.04]);
    for (let i = 0; i < 16; i++) { const v = rng.spread(1); s.stem([[0.02 + rng.spread(0.012), y + v * 0.03, 0.46], [0.045, y + v * 0.058, 0.47], [0.062 + rng.range(0, 0.02), y + v * 0.075, 0.47]], 0.009, 0.0015, vary([0.08, 0.115, 0.036], rng, 0.3)); }
  } else {
    s.flower([0, y, 0.2], 0.135, 26, 1.7, [0.62, 0.36, 0.02], [0.13, 0.18, 0.06], 0.5, 0.95, 0, rng, 2);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; s.stem([[Math.cos(a) * 0.03, y + Math.sin(a) * 0.03, 0.4], [Math.cos(a) * 0.095, y + Math.sin(a) * 0.09, 0.4]], 0.011, 0.002, vary([0.13, 0.19, 0.06], rng)); }
  }
};

const FLOWER = { match: 0.3, bend: 0.8, scale: 0.35, blades: 0.7, floor: 1 as const };
/** Order defines the cell of the atlas. */
const KINDS = {
  grass_a: { w: 0.44, h: 0.34, match: 0.85, bend: 1, scale: 1, blades: 1, floor: 1, draw: meadow(GREEN, 0.07) },
  grass_b: { w: 0.44, h: 0.36, match: 0.85, bend: 1, scale: 1, blades: 1, floor: 1, draw: meadow([0.7, 0.74, 0.46], 0.13) },
  grass_c: { w: 0.46, h: 0.3, match: 0.8, bend: 1, scale: 1, blades: 1, floor: 1, draw: meadow([0.54, 0.66, 0.5], 0.05) },
  grass_d: { w: 0.42, h: 0.38, match: 0.8, bend: 1, scale: 1, blades: 1, floor: 1, draw: meadow([0.78, 0.76, 0.48], 0.24) },
  lawn_a: { w: 0.42, h: 0.17, match: 0.9, bend: 0.5, scale: 1, blades: 1, floor: 1, draw: lawn },
  lawn_b: { w: 0.4, h: 0.15, match: 0.9, bend: 0.5, scale: 1, blades: 1, floor: 1, draw: lawn },
  dry_a: { w: 0.46, h: 0.42, match: 0.5, bend: 1, scale: 1, blades: 0.7, floor: 2, draw: straw(2) },
  dry_b: { w: 0.44, h: 0.48, match: 0.5, bend: 1, scale: 1, blades: 0.7, floor: 2, draw: straw(5) },
  seeds: {
    w: 0.42, h: 0.62, match: 0.4, bend: 1.3, scale: 0.8, blades: 0.8, floor: 1, draw: (s, c, rng, w, h) => {
      s.cell(c, w, h);
      blades(s, rng, w, h * 0.5, 34, [0.76, 0.78, 0.5], { dry: 0.25, width: 0.62 });
      bouquet(s, rng, w, h * 0.92, 7, (p) => s.leaf(rng.pick(['seed_a', 'seed_b', 'seed_c'] as const), add(p, [0, -0.02, 0]), norm([p[0] * 1.4, 1, 0]), [rng.chance(0.5) ? 1 : -1, 0, 0], h * rng.range(0.13, 0.2), vary([0.86, 0.76, 0.62], rng), { fold: 0, curl: 0 }));
    },
  },
  dandelion: {
    w: 0.34, h: 0.26, ...FLOWER, draw: (s, c, rng, w, h) => {
      s.cell(c, w, h);
      rosette(['dleaf_a', 'dleaf_b'], 11, [0.72, 0.82, 0.62], 1.35, 0.85)(s, rng, w, h);
      bouquet(s, rng, w, h * 0.98, 4, (p) => { const l = 0.036; s.leaf(rng.chance(0.5) ? 'dandelion' : 'dandelion_b', add(p, [0, -l * 0.5, 0.1]), [rng.spread(0.1), 1, 0.5], [1, 0, 0], l * rng.range(0.85, 1.2), [1, 0.98, 0.9], { fold: 0, curl: 0 }); });
    },
  },
  celandine: {
    w: 0.32, h: 0.17, ...FLOWER, draw: (s, c, rng, w, h) => {
      s.cell(c, w, h);
      for (let i = 0; i < 26; i++) { const a = rng.spread(1.5), x = rng.spread(w * 0.36), l = rng.range(0.03, 0.055); s.leaf(rng.chance(0.5) ? 'clover_a' : 'clover_b', [x, rng.range(0.01, h * 0.45), rng.spread(0.25)], [Math.sin(a), Math.cos(a), rng.range(0.2, 1)], [Math.cos(a), -Math.sin(a), 0], l, vary([0.62, 0.72, 0.6], rng), { fold: 0.1, curl: 0 }); }
      bouquet(s, rng, w, h * 0.95, 7, (p) => s.leaf('celandine', add(p, [0, -0.013, 0.1]), [rng.spread(0.3), 1, 0.6], [1, 0, 0], rng.range(0.024, 0.034), [1, 1, 1], { fold: 0, curl: 0 }));
    },
  },
  daisies: {
    w: 0.34, h: 0.3, ...FLOWER, draw: (s, c, rng, w, h) => {
      s.cell(c, w, h);
      blades(s, rng, w, h * 0.62, 34, GREEN, { width: 0.8 });
      bouquet(s, rng, w, h * 0.95, 8, (p) => s.flower(add(p, [0, 0, 0.15]), rng.range(0.017, 0.024), 15, 1.15, DAISY, YOLK, 0.36, rng.range(0.35, 0.9), rng.spread(0.4), rng));
    },
  },
  poppies: {
    w: 0.36, h: 0.52, ...FLOWER, bend: 1.2, draw: (s, c, rng, w, h) => {
      s.cell(c, w, h);
      blades(s, rng, w, h * 0.46, 32, [0.6, 0.72, 0.52], { width: 0.7 });
      rosette(['nettle_b'], 7, [0.72, 0.88, 0.8], 1.3, 0.5)(s, rng, w, h * 0.7);
      bouquet(s, rng, w, h * 0.96, 6, (p) => s.flower(add(p, [0, 0, 0.15]), rng.range(0.018, 0.03), 4, 2.3, rng.pick([[0.36, 0.022, 0.01], [0.42, 0.034, 0.012], [0.3, 0.014, 0.008]] as Rgb[]), [0.03, 0.03, 0.022], 0.13, rng.range(0.25, 0.65), rng.spread(0.5), rng, 2));
    },
  },
  clover: {
    w: 0.36, h: 0.14, match: 0.45, bend: 0.4, scale: 0.4, blades: 0.4, floor: 1, draw: (s, c, rng, w, h) => {
      s.cell(c, w, h);
      for (let i = 0; i < 54; i++) {
        const x = rng.spread(w * 0.42), y = h * rng.range(0.15, 0.86) * (1 - 0.5 * (x / (w * 0.42)) ** 2), z = rng.spread(0.4), a = rng.spread(3.1), l = rng.range(0.022, 0.036);
        s.stem([[x * 0.8, 0, z], [x, y, z]], 0.0009, 0.0007, STEM);
        s.leaf(rng.chance(0.6) ? 'clover_a' : 'clover_b', [x, y, z], [Math.sin(a), Math.cos(a), rng.range(0.3, 1.4)], [Math.cos(a), -Math.sin(a), 0], l, vary([0.72, 0.82, 0.66], rng), { fold: 0.05, curl: 0 });
      }
      for (let i = 0; i < 4; i++) { const p: V3 = [rng.spread(w * 0.34), h * rng.range(0.75, 0.9), 0.4]; stalk(s, [p[0] * 0.7, 0, 0.3], p, 0.001, STEM); s.flower(p, 0.011, 12, 1.6, [0.62, 0.52, 0.55], [0.6, 0.48, 0.5], 0.5, 0.8, 0, rng, 2); }
    },
  },
  nettle: { w: 0.36, h: 0.56, floor: 1, match: 0.3, bend: 0.6, scale: 0.25, draw: nettle },
  dock: {
    w: 0.42, h: 0.27, match: 0.4, bend: 0.5, scale: 0.3, floor: 1, draw: (s, c, rng, w, h) => {
      s.cell(c, w, h);
      rosette(['dock_a', 'dock_a', 'dock_b', 'dock_y'], 9, [0.74, 0.82, 0.66], 1.2, 1)(s, rng, w, h);
    },
  },
  fern: { w: 0.56, h: 0.36, match: 0.25, bend: 0.7, scale: 0.15, crown: 0.85, floor: 2, draw: fern(6, 1.0) },
  fern_b: { w: 0.92, h: 0.6, match: 0.25, bend: 0.7, scale: 0.15, crown: 0.7, floor: 2, draw: fern(8, 1.15) },
  reeds: { w: 0.62, h: 1.75, match: 0.2, bend: 1.1, scale: 0, draw: reeds },
  weeds: {
    w: 0.32, h: 0.3, match: 0.5, bend: 0.8, scale: 0.6, blades: 0.5, floor: 1, draw: (s, c, rng, w, h) => {
      s.cell(c, w, h);
      for (let i = 0; i < 6; i++) s.leaf(rng.pick(['tuft_a', 'tuft_b', 'tuft_c', 'tuft_d', 'tuft_e', 'tuft_f'] as const), [rng.spread(w * 0.22), 0, i * 0.05], [rng.spread(0.3), 1, 0], [rng.chance(0.5) ? 1 : -1, 0, rng.spread(0.3)], h * rng.range(0.55, 0.92), vary([0.72, 0.84, 0.66], rng), { fold: 0.05, curl: 0 });
    },
  },
  wheat_a: { w: 0.4, h: 0.88, match: 0, bend: 1.2, scale: 0, floor: 2, draw: wheat },
  wheat_b: { w: 0.4, h: 0.84, match: 0, bend: 1.2, scale: 0, floor: 2, draw: wheat },
  sun_front: { w: 0.66, h: 1.72, match: 0, bend: 0.5, scale: 0, draw: sunflower(0) },
  sun_side: { w: 0.66, h: 1.72, match: 0, bend: 0.5, scale: 0, draw: sunflower(1) },
  sun_back: { w: 0.66, h: 1.72, match: 0, bend: 0.5, scale: 0, draw: sunflower(2) },
  dune: {
    w: 0.6, h: 0.62, match: 0.35, bend: 1.3, scale: 0.5, draw: (s, c, rng, w, h) => {
      s.cell(c, w, h);
      blades(s, rng, w * 0.4, h * 0.98, 48, [0.82, 0.88, 0.62], { dry: 0.35, width: 0.55, over: 1.6, low: 0.5, dryTint: [0.95, 0.85, 0.62] });
    },
  },
  frost: {
    w: 0.46, h: 0.4, match: 0, bend: 0.5, scale: 0.7, draw: (s, c, rng, w, h) => {
      s.cell(c, w, h);
      // what sticks out of the snow: bleached stalks that come out of one place, some broken, a few seed heads
      blades(s, rng, w * 0.34, h * 0.9, 22, [1.1, 0.86, 0.6], { dry: 0.85, width: 0.62, over: 1.9, low: 0.25, dryTint: [0.95, 0.8, 0.6] });
      for (let i = 0; i < 9; i++) {
        const x = rng.spread(w * 0.07), q = rng.spread(1), top: V3 = [x + q * w * 0.3, h * rng.range(0.5, 0.92), 0.1];
        stalk(s, [x, 0, 0], top, h * 0.0042, vary([0.36, 0.25, 0.14], rng), rng.spread(w * 0.12));
        if (i % 3 === 0) s.leaf(rng.pick(['seed_a', 'seed_b', 'seed_c'] as const), add(top, [0, -h * 0.05, 0]), norm([q * 0.8, 1, 0]), [1, 0, 0], h * 0.2, vary([0.92, 0.78, 0.6], rng), { fold: 0, curl: 0 });
      }
    },
  },
  floor_a: { w: 1, h: 1, match: 0.85, bend: 0, scale: 0, draw: thatch([0.62, 0.7, 0.46], 0.2) },
  floor_b: { w: 1, h: 1, match: 0.5, bend: 0, scale: 0, draw: thatch([0.9, 0.8, 0.54], 0.6) },
  sprouts: {
    w: 0.26, h: 0.2, match: 0.45, bend: 0.6, scale: 0.4, floor: 1, draw: (s, c, rng, w, h) => {
      s.cell(c, w, h);
      rosette(['dleaf_a', 'dock_a', 'nettle_b'], 6, [0.62, 0.72, 0.54], 0.95, 0.74)(s, rng, w, h);
      blades(s, rng, w * 0.7, h * 0.95, 13, GREEN, { width: 0.8, over: 1.4 });
    },
  },
} satisfies Record<string, PlantKind>;
type KindId = keyof typeof KINDS;
const IDS = Object.keys(KINDS) as KindId[];
const LIST = Object.values(KINDS) as PlantKind[];
export const SUN_BACK = IDS.indexOf('sun_back');
export const FLOOR = IDS.indexOf('floor_a');

/** w, h, colour match, bend | scale with the map. Two vec4 per cell for the shader. */
export function kindTable(): { a: THREE.Vector4[]; b: THREE.Vector4[] } {
  return { a: LIST.map((k) => new THREE.Vector4(k.w, k.h, k.match, k.bend)), b: LIST.map((k) => new THREE.Vector4(k.scale, k.blades ?? 0, k.floor ?? 0, k.crown ?? 0)) };
}
export const KIND_COUNT = LIST.length;

let atlas: { size: number; value: TwigAtlas } | null = null;
/** The atlas of all ground plants. Lives as long as the page, one per quality. */
export function coverAtlas(cell: number): THREE.WebGLRenderTarget {
  if (atlas?.size === cell) return atlas.value.target;
  atlas?.value.target.dispose();
  const sheet = new TwigSheet('ground', COLS, ROWS);
  LIST.forEach((k, i) => k.draw(sheet, i, new Rng(i * 97 + 5), k.w, k.h));
  atlas = { size: cell, value: bakeSheet(sheet, [cell * COLS, cell * ROWS], (i) => (LIST[i] ? LIST[i].w / LIST[i].h : 1), 0) };
  return atlas.value.target;
}

// ───────────────────────────── What grows where

type Mix = Partial<Record<KindId, number>>;
interface Cover {
  /** Shares of the kinds, and of the kinds inside the patches where flowers gather. */
  common: Mix;
  patch: Mix;
  /** Tufts relative to a meadow. */
  density: number;
  /** Height relative to the map setting. */
  height: number;
  /** Row distance in metres, 0 = scattered evenly, -1 .. 0 = gathered in patches with bare ground between them. */
  rows: number;
}
const GRASS: Mix = { grass_a: 30, grass_b: 26, grass_c: 24, grass_d: 14 };
export const COVERS: Record<GroundCover, Cover> = {
  meadow: { common: { ...GRASS, seeds: 5, weeds: 2, clover: 2, dandelion: 0.6 }, patch: { ...GRASS, grass_b: 34, seeds: 13, daisies: 5, poppies: 1.4, dandelion: 3, clover: 8, weeds: 5, dock: 1.4, nettle: 1.4 }, density: 1, height: 1, rows: 0 },
  lawn: { common: { lawn_a: 52, lawn_b: 46, clover: 1.5 }, patch: { lawn_a: 40, lawn_b: 40, clover: 12, celandine: 2, dandelion: 1.5 }, density: 1.25, height: 0.5, rows: 0 },
  dry: { common: { dry_a: 44, dry_b: 26, seeds: 14, grass_d: 10 }, patch: { dry_a: 30, dry_b: 40, seeds: 22, weeds: 5 }, density: 0.8, height: 1.1, rows: -0.3 },
  forest: { common: { grass_c: 26, grass_a: 8, dry_b: 7, sprouts: 34, fern: 3, clover: 14, weeds: 5 }, patch: { fern: 15, fern_b: 9, nettle: 7, grass_c: 22, sprouts: 28, celandine: 6, clover: 10 }, density: 0.55, height: 0.75, rows: -0.7 },
  heath: { common: { dry_a: 22, grass_d: 26, weeds: 16, seeds: 16, grass_b: 20 }, patch: { weeds: 24, dock: 5, nettle: 14, seeds: 20, dry_b: 20, poppies: 5 }, density: 0.6, height: 1, rows: -0.35 },
  dune: { common: { dune: 80, dry_a: 14, weeds: 6 }, patch: { dune: 90, dry_b: 10 }, density: 0.3, height: 1, rows: -0.9 },
  wheat: { common: { wheat_a: 50, wheat_b: 50 }, patch: { wheat_a: 49, wheat_b: 49, poppies: 2 }, density: 1.1, height: 1, rows: 0 },
  sunflowers: { common: { sun_front: 100 }, patch: { sun_front: 100 }, density: 0.5, height: 1, rows: 0.7 },
  reeds: { common: { reeds: 100 }, patch: { reeds: 92, seeds: 8 }, density: 0.5, height: 1, rows: 0 },
  snow: { common: { frost: 100 }, patch: { frost: 100 }, density: 0.26, height: 0.8, rows: -1 },
  none: { common: {}, patch: {}, density: 0, height: 1, rows: 0 },
};
const COVER_IDS = Object.keys(COVERS) as GroundCover[];
export const coverRow = (c: GroundCover): number => COVER_IDS.indexOf(c);
export const COVER_ROWS = COVER_IDS.length * 2;
export const MIX_SLOTS = 64;

/** One row per cover and one for its patches: a random column gives the kind with the right probability. */
export function mixTexture(): THREE.DataTexture {
  const data = new Uint8Array(MIX_SLOTS * COVER_ROWS);
  COVER_IDS.forEach((id, i) => [COVERS[id].common, COVERS[id].patch].forEach((mix, j) => {
    const list = Object.entries(mix) as [KindId, number][];
    const sum = list.reduce((s, [, v]) => s + v, 0) || 1;
    let at = 0, acc = 0;
    for (const [k, v] of list) {
      acc += v;
      const to = Math.max(at + 1, Math.round((acc / sum) * MIX_SLOTS));
      for (; at < Math.min(to, MIX_SLOTS); at++) data[(i * 2 + j) * MIX_SLOTS + at] = IDS.indexOf(k);
    }
  }));
  const t = new THREE.DataTexture(data, MIX_SLOTS, COVER_ROWS, THREE.RedFormat, THREE.UnsignedByteType);
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/** Cover of a layer that does not name one. */
export function guessCover(l: TerrainLayer): GroundCover {
  if (l.cover) return l.cover;
  const t = l.texture;
  if (/snow|ice/.test(t)) return 'snow';
  if (/sand|beach|dune|coast/.test(t)) return 'dune';
  if (/leaves|forr?est|moss|wood_chip|pine|needle/.test(t)) return 'forest';
  if (/wither|dry|dead|arid|savanna/.test(t)) return 'dry';
  if (/lawn|golf|mowed|park/.test(t)) return 'lawn';
  if (/gravel|rock|dirt|soil|mud|ground/.test(t)) return 'heath';
  return 'meadow';
}
export const clampDensity = (v: number): number => clamp(v, 0, 2);
