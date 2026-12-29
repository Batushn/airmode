// What time does to ancient stone, for the ruins of Ephesus and Hierapolis: walls that broke along their joints and lost blocks, chipped blocks, rain streaks,
// dirt and moss at the foot, darker lower courses, grass on top of the walls. stone.ts draws the stones; this file only ages them, so its look stays as it is.
import * as THREE from 'three';
import { settings } from '../../core/store';
import type { PrefabDef, PrefabPart } from '../../core/types';
import { lerp, smooth, type Kit, type P2 } from '../../world/prefabs/industrial/kit';
import { group, type Sort } from '../pamukkale/plants';

/** A distance or a share for the present quality preset: the first value on high and ultra, the second on medium, the third on low. */
export const byQuality = (high: number, medium: number, low = medium): number => { const q = settings.value.graphics.quality; return q === 'low' ? low : q === 'medium' ? medium : high; };

/** Outline of a wall whose top broke along its courses: whole blocks are missing, some broke across, the rubble core shows between the faces.
 * x from a to b, the height by top(x); `course` is the height of a course of blocks, `block` their length. `min` keeps the stone above an opening. */
export function fractured(k: Kit, a: number, b: number, y0: number, top: (x: number) => number, o: { course?: number; block?: number; rough?: number; min?: (x: number) => number; soft?: boolean } = {}): P2[] {
  // Rubble and brick have no big blocks to break along: their top crumbles in slopes and notches rather than steps
  const soft = o.soft ?? (o.block ?? 1.1) < 1, course = o.course ?? (soft ? 0.18 : 0.52), block = o.block ?? 1.1, rough = o.rough ?? 0.5, p: P2[] = [[a, y0], [b, y0]], min = o.min ?? (() => -1e9);
  if (soft) {
    // Worn down unevenly, with notches where single stones fell out. Random knots, not waves, so that no hump repeats the one beside it
    const broad = knots(k, a, b, 2.6), fine = knots(k, a, b, 0.8), n = Math.max(2, Math.ceil((b - a) / byQuality(0.26, 0.38))); let gap = 0, left = 0;
    for (let i = 0; i <= n; i++) {
      const x = lerp(b, a, i / n), wear = rough * (0.62 * broad(x) ** 1.3 + 0.22 * fine(x));
      if (left-- <= 0) { gap = k.chance(0.1 * rough) ? k.r(0.12, 0.45) : 0; left = gap ? k.i(1, 3) : 0; }
      p.push([x, Math.max(min(x), y0 + 0.25, top(x) - wear - gap + k.r(-0.05, 0.05))]);
    }
    return p;
  }
  let x = b, last = Infinity;
  while (x > a + 1e-3) {
    let to = x - block * k.r(0.45, 1.5); if (to - a < block * 0.35) to = a;
    const m = (x + to) / 2, want = top(m), lost = k.chance(0.2 * rough) ? course * k.i(1, 2) : 0;
    // Most blocks stop at a joint; some broke across, and where the facing is gone the core crumbles in a slope
    let h = Math.round((want - lost) / course) * course + k.r(-0.04, 0.04); h = Math.max(h, min(m), y0 + 0.25);
    const kind = k.rnd();
    if (kind < 0.18 * rough + 0.08) {
      // Rubble core: a jagged slope over the whole stretch
      const h1 = Math.max(min(to), y0 + 0.2, h - k.r(0.2, 0.9)), n = Math.max(2, Math.round((x - to) / 0.22));
      for (let i = 0; i <= n; i++) { const t = i / n, q = lerp(x, to, t); if (q >= last - 1e-3) continue; p.push([q, Math.max(min(q), lerp(h, h1, t) + k.r(-0.09, 0.09))]); last = q; }
    } else if (kind < 0.45) {
      // A block broken across: a slanting edge with a nick in it
      const lo = Math.max(min(to), y0 + 0.2, h - k.r(0.15, 0.45)), mid = lerp(x, to, k.r(0.3, 0.7));
      for (const [q, y] of [[x - (x === b ? 0 : 0.01), h], [mid, lerp(h, lo, 0.5) + k.r(-0.07, 0.05)], [to + (to === a ? 0 : 0.01), lo]] as P2[]) if (q < last - 1e-3) { p.push([q, Math.max(min(q), y)]); last = q; }
    } else {
      // A whole block with worn edges
      for (const [q, y] of [[x - (x === b ? 0 : 0.01), h - k.r(0.02, 0.09)], [x - Math.min(0.12, (x - to) * 0.2), h], [to + Math.min(0.12, (x - to) * 0.2), h + k.r(-0.03, 0.02)], [to + (to === a ? 0 : 0.01), h - k.r(0.03, 0.1)]] as P2[]) if (q < last - 1e-3) { p.push([q, Math.max(min(q), y)]); last = q; }
    }
    x = to;
  }
  return p;
}

/** Smooth random line from 0 to 1 between a and b, with knots about `cell` metres apart at uneven spacing. */
function knots(k: Kit, a: number, b: number, cell: number): (x: number) => number {
  const xs: number[] = [a - cell], ys: number[] = [k.rnd()]; while (xs.at(-1)! < b + cell) { xs.push(xs.at(-1)! + cell * k.r(0.55, 1.5)); ys.push(k.rnd()); }
  return (x) => { let i = 0; while (i < xs.length - 2 && xs[i + 1]! < x) i++; const t = Math.min(1, Math.max(0, (x - xs[i]!) / (xs[i + 1]! - xs[i]!))); return lerp(ys[i]!, ys[i + 1]!, t * t * (3 - 2 * t)); };
}

/** fractured() with the arguments of broken() in stone.ts: `step` is the block length, `rough` the depth of the breaks in metres. */
export const ragged = (k: Kit, a: number, b: number, y0: number, top: (x: number) => number, step = 0.7, rough = 0.35, min?: (x: number) => number): P2[] =>
  fractured(k, a, b, y0, top, { block: step, course: step >= 1 ? 0.5 : 0.36, rough: Math.min(1, Math.max(0.2, rough * 1.5)), min });

/** Block with knocked off corners and sometimes one broken end, lying in the local frame: sx along x, sy up, sz deep. */
export function chipped(k: Kit, x: number, y: number, z: number, sx: number, sy: number, sz: number, o: { yaw?: number; pitch?: number; roll?: number; bevel?: number; /** Share of corners knocked off. */ chip?: number; /** Size of the chips, 1 = up to a third of the block. */ size?: number; /** Share of blocks with a ragged end. */ end?: number } = {}): void {
  const X = sx / 2, Y = sy / 2, m = Math.min(sx, sy), p: P2[] = [], chip = o.chip ?? 0.55, size = o.size ?? 1;
  // Corners counter clockwise from the lower left, each one whole or knocked off
  const corner = (cx: number, cy: number, dx: number, dy: number, first: boolean): void => {
    if (!k.chance(chip)) { p.push([cx, cy]); return; }
    const c = k.r(0.08, 0.3) * m * size, d = c * k.r(0.6, 1.4); if (first) p.push([cx + dx * d, cy], [cx, cy + dy * c]); else p.push([cx, cy + dy * c], [cx + dx * d, cy]);
  };
  corner(-X, -Y, 1, 1, false); corner(X, -Y, -1, 1, true);
  // The right end broke off unevenly
  if (k.chance(o.end ?? 0.35)) for (let i = 1; i < 4; i++) p.push([X - k.r(0.03, 0.16) * sx * size, lerp(-Y, Y, i / 4)]);
  corner(X, Y, -1, -1, false); corner(-X, Y, 1, -1, true);
  k.at(x, y, z, () => k.poly(p, [], sz, { bevel: o.bevel ?? Math.min(0.04, sz * 0.08, m * 0.06) }), o.yaw ?? 0, o.pitch ?? 0, o.roll ?? 0);
}

/** Height of the top of an outline from fractured() at x. */
export function topOf(p: readonly P2[]): (x: number) => number {
  const t = p.slice(2);
  return (x) => { for (let i = 0; i < t.length - 1; i++) { const [x0, y0] = t[i]!, [x1, y1] = t[i + 1]!; if (x <= x0 && x >= x1) return x0 - x1 < 1e-6 ? Math.min(y0, y1) : lerp(y1, y0, (x - x1) / (x0 - x1)); } return t.length ? t[x > t[0]![0] ? 0 : t.length - 1]![1] : 0; };
}
/** Keeps the stone over openings: [from x, to x, lowest top] for each arch or door. */
export const keep = (spans: readonly (readonly [number, number, number])[]) => (x: number): number => { let y = -1e9; for (const [a, b, h] of spans) if (x > a && x < b) y = Math.max(y, h); return y; };

/** Dirt and moss along the foot of both faces of a wall (local XY plane, faces at z = ±half) and rain streaks that run down from its top. */
export function weather(k: Kit, x0: number, x1: number, y0: number, top: number | ((x: number) => number), half: number, o: { moss?: number; streaks?: number; alpha?: number; far?: number; foot?: number } = {}): void {
  const L = x1 - x0; if (L < 0.4) return; const T = typeof top === 'number' ? () => top : top;
  k.detail((o.far ?? 90) * byQuality(1, 0.65), () => {
    for (const f of [1, -1]) k.at(0, 0, 0, () => {
      // Seen from the back the wall runs the other way
      const X = (x: number): number => f * x, a = o.alpha ?? 1, n = Math.max(1, Math.round(L / 3.2)), w = L / n;
      for (let i = 0; i < n; i++) {
        const cx = x0 + (i + 0.5) * w, h = Math.min(o.foot ?? 1.1, (T(cx) - y0) * 0.5); if (h < 0.15) continue;
        k.decal('grime', X(cx), y0 + h * 0.5, w * 1.15, h * k.r(0.8, 1.15), { z: half + 0.008, alpha: a * k.r(0.6, 1), flipX: k.chance(0.5) });
        if (k.chance(o.moss ?? 0.35)) k.decal('moss', X(x0 + (i + k.r(0.3, 0.7)) * w), y0 + h * 0.3, w * k.r(0.4, 0.8), h * k.r(0.5, 0.8), { z: half + 0.01, alpha: a * 0.8, flipX: k.chance(0.5) });
      }
      const s = Math.round(L * (o.streaks ?? 0.35) * k.r(0.6, 1.3));
      for (let i = 0; i < s; i++) { const sw = k.r(0.35, 0.9), x = k.r(x0 + sw / 2, x1 - sw / 2), t = Math.min(T(x - sw / 2), T(x), T(x + sw / 2)), sh = Math.min(t - y0 - 0.1, k.r(0.8, 2.6)); if (sh < 0.3) continue; k.decal(k.chance(0.5) ? 'streak0' : 'streak1', X(x), t - sh / 2 - 0.04, sw, sh, { z: half + 0.009, alpha: a * k.r(0.55, 0.95), tint: '#8a7e6c' }); }
    }, f > 0 ? 0 : 180);
  });
}

// ───────── ageing after the build

const done = new WeakSet<THREE.BufferGeometry>();
/** Darkens the lower courses where rain splashes dirt on the stone, and everything that looks down, in the frame of the prefab (its ground is y = 0).
 * Faces that look up stay light: dust lies on them, but the sun bleaches them. `foot`: height of the dark band, `low`: brightness at the ground. */
function darken(g: THREE.BufferGeometry, foot: number, low: number, under: number): void {
  if (done.has(g)) return; done.add(g);
  const pos = g.getAttribute('position'), col = g.getAttribute('color'), nor = g.getAttribute('normal'); if (!pos || !col || !nor || col.itemSize < 3) return;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), ny = nor.getY(i), side = 1 - smooth(0.45, 0.85, ny), wob = 0.22 * Math.sin(x * 1.7 + z * 0.9) + 0.12 * Math.sin(x * 4.1 - z * 3.3);
    // What lies under the ground stays as it is, or the long faces of buried walls would fan out in shades
    const f = (y < -0.3 ? 1 : lerp(1, lerp(low, 1, smooth(-0.05, foot, y + wob)), side)) * (ny < -0.4 ? under : 1);
    if (f > 0.995) continue;
    // A breath of green brown in the dirt at the ground
    const g0 = y < -0.3 ? 0 : side * (1 - smooth(0, foot * 0.6, y + wob));
    col.setXYZ(i, col.getX(i) * f * (1 - 0.05 * g0), col.getY(i) * f, col.getZ(i) * f * (1 - 0.14 * g0));
  }
  col.needsUpdate = true;
}
/** Tufts of dry grass and small shrubs on the tops of walls and in the joints of what lies around: every upward face above `from` metres may carry one. */
function tufts(ctx: Parameters<PrefabDef['build']>[0], parts: PrefabPart[], o: { from: number; every: number; sort: Sort; size: number; far: number }): PrefabPart | null {
  const list: number[] = []; let n = 0;
  for (const p of parts) {
    if (p.matrix || p.shadowOnly || (p.range && p.range[0] > 0)) continue;
    const pos = p.geometry.getAttribute('position'), nor = p.geometry.getAttribute('normal'), index = p.geometry.index; if (!pos || !nor || !index) continue;
    for (let t = 0; t < index.count; t += 3) {
      const a = index.getX(t); if (nor.getY(a) < 0.85 || pos.getY(a) < o.from) continue;
      // Dice from the place, so the same wall always grows the same grass
      const x = pos.getX(a), y = pos.getY(a), z = pos.getZ(a), h = Math.abs(Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453) % 1;
      if (h > 1 / (o.every * byQuality(1, 2.2, 1e9))) continue;
      list.push(x, y - 0.02, z, o.size * (0.55 + 0.9 * ((h * o.every * 7.3) % 1))); if (++n > 400) break;
    }
  }
  const g = list.length ? group(ctx, o.sort, list) : null;
  return g ? { ...g, castShadow: false, receiveShadow: true, range: [0, o.far * byQuality(1, 0.65)] } : null;
}
/** Wraps a prefab of ancient stone: darker lower courses and undersides, and grass on its tops. */
export function aged(d: PrefabDef, o: { foot?: number; low?: number; under?: number; grass?: { from?: number; every?: number; sort?: Sort; size?: number; far?: number } | false } = {}): PrefabDef {
  const build = d.build.bind(d);
  return { ...d, build(ctx, params) {
    const r = build(ctx, params);
    for (const p of r.parts) if (!p.matrix && p.geometry.getAttribute('color')) darken(p.geometry, o.foot ?? 1.5, o.low ?? 0.58, o.under ?? 0.74);
    if (o.grass !== false) { const g = o.grass ?? {}, t = tufts(ctx, r.parts, { from: g.from ?? 0.7, every: g.every ?? 9, sort: g.sort ?? 'scrub', size: g.size ?? 0.42, far: g.far ?? 110 }); if (t) r.parts.push(t); }
    return r;
  } };
}
