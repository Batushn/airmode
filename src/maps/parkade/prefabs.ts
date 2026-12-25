// Pieces that only this map needs: the storeys of the car park, its spiral ramp with the neon crown, the stair tower, neon signs, the alley, and the
// mirror images of signs and lamps on wet ground.
import * as THREE from 'three';
import type { PrefabContext } from '../../core/types';
import { color, num, prefab, seed, select } from '../../world/prefabs/industrial/define';
import { DEG, type Kit, type P2, type P3 } from '../../world/prefabs/industrial/kit';
import { batten, catwalk, flood, footing, graffiti, plan, puddle, railing, slab, streaks } from '../../world/prefabs/industrial/parts';
import { canvasTexture, custom, text, textWidth } from '../../world/prefabs/race/print';
import { registerPrefabs } from '../../world/prefabs/registry';
import { AISLE, BASE, BAY, CROWN, CX, CYAN, FH, HX, HZ, inWell, LEVELS, MOUTH, PINK, POSTS, rampY, ring, RI, RO, ROOF, R_POST, SHOPS, signHeight, SIGNS, SPINE, ST, T, WELLS, X0, X1, Y, Z0, Z1, type Neon } from './plan';

const CONCRETE = ['garage_floor', 'damaged_concrete_floor', 'concrete_wall_008'];
const WHITE = '#e6f0ff', LAMP = '#ffcf8a', RAIL = '#aeb6ba';

// Indoors the concrete is only damp, outside the rain has been on it
const over = { texture: 'damaged_concrete_floor', amount: 0.24, scale: 3.4 };
const deck = (k: Kit, s = 0.95): Kit => k.tex('garage_floor', { variation: 0.6, wetness: 0.14, overlay: { ...over, amount: 0.14 } }, [0.96 * s, 1.24 * s, 2 * s]);
const open = (k: Kit, s = 0.95): Kit => k.tex('garage_floor', { variation: 0.6, wetness: 1, overlay: { ...over, amount: 0.14 } }, [0.94 * s, 1.18 * s, 1.72 * s]);
/** Lamps of the decks: tubes in a tray, one strong baked light each. */
function strip(k: Kit, x: number, y: number, z: number, len: number, power: number, yaw = 0): void {
  k.at(x, y, z, () => {
    k.hit('metal', () => k.steel('#c9ccc8', 0.12).box(0, -0.04, 0, len, 0.07, 0.2, { bevel: 0.012 }));
    k.hit(null, () => { k.use(k.s.lamp(WHITE, 15)); for (const s of [-0.05, 0.05]) k.cyl([-len / 2 + 0.04, -0.095, s], [len / 2 - 0.04, -0.095, s], 0.018, 0.018, 6); });
    k.light({ type: 'point', pos: [0, -0.25, 0], color: WHITE, intensity: power, range: 17 });
  }, yaw);
}
/** Ceilings and beams were painted white once. */
const white = (k: Kit, s = 1): Kit => k.tex('concrete_wall_008', { variation: 0.6, wetness: 0.05, overlay: { ...over, amount: 0.12 } }, [1.2 * s, 1.36 * s, 2.45 * s]);
const cast = (k: Kit, s = 1): Kit => k.tex('concrete_wall_008', { variation: 0.6, wetness: 0.25, overlay: over }, [0.88 * s, 0.98 * s, 1.6 * s]);

/** Bulbs on a slack cable, with a baked light at every place of `lit` along it. */
function bulbs(k: Kit, a: P3, b: P3, sag: number, n: number, lit: number[]): void {
  const at = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  k.hit(null, () => {
    k.matte('#111315').tube(Array.from({ length: 15 }, (_, i) => at(i / 14)), 0.012, 4);
    k.use(k.s.lamp('#ffc67a', 12)); for (let i = 1; i < n; i++) { const q = at(i / n); k.cyl([q[0], q[1] - 0.13, q[2]], [q[0], q[1] - 0.04, q[2]], 0.035, 0.02, 7, { capA: true }); }
  });
  for (const t of lit) { const q = at(t); k.light({ type: 'point', pos: [q[0], q[1] - 0.3, q[2]], color: '#ffc67a', intensity: 1.8, range: 11 }); }
}

// ───────── the storeys

/** Bays of the long sides that carry upright fins in place of an opening. */
const FINS = [0, 6];
const GROUND_WALLS = [0, 2, 5];

/** Upstand with a rail, along local x. */
function parapet(k: Kit, len: number, y: number, dirt = true): void {
  k.hit('concrete', () => cast(k, 0.98).box(0, y + 0.46, 0, len, 0.92, 0.16, { bevel: 0.018 }));
  railing(k, [[-len / 2 + 0.05, y + 0.9, 0], [len / 2 - 0.05, y + 0.9, 0]], { h: 0.26, every: 2.6, toe: false, css: RAIL, wear: 0.15 });
  if (dirt) { streaks(k, -len / 2, len / 2, y + 0.9, 1.1, { z: 0.086, density: 0.8, alpha: 0.85 }); k.at(0, 0, 0, () => streaks(k, -len / 2, len / 2, y + 0.9, 0.8, { z: 0.086, density: 0.35, alpha: 0.5 }), 180); }
}
/** Runs `f` in the frame of a wall: x along it, z outwards. */
const wall = (k: Kit, x: number, z: number, yaw: number, f: () => void): void => { k.at(x, 0, z, f, yaw); };

function platform(): P2[] {
  const arc: P2[] = []; for (let i = 0; i <= 8; i++) { const p = ring(MOUTH - (i / 8) * 2 * MOUTH, RO, 0); arc.push([p[0], p[2]]); }
  return [[X1 + 0.3, arc[0]![1] - 0.35], ...arc.map((p, i): P2 => (i === 0 ? [p[0], p[1] - 0.35] : i === arc.length - 1 ? [p[0], p[1] + 0.35] : p)), [X1 + 0.3, arc[arc.length - 1]![1] + 0.35]];
}

function storey(k: Kit, f: number): void {
  const y = Y(f), top = y + FH - T, roof = f === ROOF, css = LEVELS[Math.min(f, 4)]!, floor = roof ? open : deck;
  k.solid = 'concrete';
  if (f === 0) {
    slab(k, plan(X0 - 0.4, Z0 - 0.4, X1 + 0.3, Z1 + 0.4), [], y, 0.6, (q) => floor(q), (q) => cast(q, 0.9));
    slab(k, plan(X1 + 0.3, -11.6, HX + 11.6, 17.4), [], y, 0.6, (q) => open(q, 0.9), (q) => cast(q, 0.9));
  } else {
    slab(k, plan(X0 - 0.3, Z0 - 0.3, X1 + 0.3, Z1 + 0.3), WELLS.map((w) => plan(w.x0, w.z0, w.x1, w.z1)), y, T, (q) => floor(q), (q) => white(q));
    slab(k, platform(), [], y, T, (q) => floor(q), (q) => white(q));
    for (const s of [-1, 1]) wall(k, X1 + 1.1, s * 5.72, s > 0 ? 0 : 180, () => parapet(k, 2.2, y, false));
    for (const w of WELLS) {
      const cx = (w.x0 + w.x1) / 2, lx = w.x1 - w.x0, lz = w.z1 - w.z0;
      for (const [x, z, yaw, l] of [[cx, w.z1 + 0.08, 180, lx + 0.32], [cx, w.z0 - 0.08, 0, lx + 0.32], [w.x0 - 0.08, 0, 90, lz], [w.x1 + 0.08, 0, -90, lz]] as const) wall(k, x, z, yaw, () => parapet(k, l, y));
      k.opening(cx, y + 0.4, 0, lx - 0.4, lz - 0.4, 0, -90);
    }
  }
  // Columns with a painted foot in the colour of the storey
  if (!roof) for (let i = 0; i <= 7; i++) for (const z0 of [Z0, -SPINE, SPINE, Z1]) {
    const x = CX(i), z = i === 7 && Math.abs(z0) === SPINE ? Math.sign(z0) * 7 : z0;
    k.at(x, y, z, () => {
      white(k, k.r(0.88, 0.96)).post(0, 0, 0, 0.5, top - y, 0.62, { bevel: 0.03, skip: '+y-y' });
      k.hit(null, () => { k.matte(css, 0.25).post(0, 0.02, 0, 0.514, 1.15, 0.634, { bevel: 0.03, skip: '+y-y' }); });
      k.detail(100, () => { for (const yaw of [0, 180]) k.at(0, 0, 0, () => { k.decal(`n${f + 1}` as 'n1', 0, 1.75, 0.42, 0.42, { z: 0.318, tint: css }); footing(k, -0.24, 0.24, 0, 0.35, { z: 0.324, moss: 0 }); }, yaw); for (const yaw of [90, -90]) k.at(0, 0, 0, () => k.decal('hazard', 0, 0.62, 0.6, 0.18, { z: 0.264 }), yaw); });
    });
  }
  if (!roof) {
    for (let i = 0; i <= 7; i++) {
      const cut = CX(i) > WELLS[0]!.x0 && CX(i) < WELLS[0]!.x1;
      for (const [a, b] of cut ? [[Z0, -SPINE], [SPINE, Z1]] : [[Z0, Z1]]) white(k, 0.95).box(CX(i), top - 0.24, (a! + b!) / 2, 0.42, 0.48, b! - a!, { bevel: 0.025, skip: '+y' });
    }
    for (const z of [Z0, Z1]) cast(k, 1).box((X0 + X1) / 2, top - 0.13, z, X1 - X0, 0.26, 0.3, { bevel: 0.02, skip: '+y' });
    // Light along the aisles, pipes above the parked cars
    for (let i = 0; i < 7; i++) for (const z of [-AISLE, AISLE]) strip(k, CX(i) + BAY / 2, top - 0.01, z, 2.4, 20);
    for (const i of [0, 3]) strip(k, CX(i) + BAY / 2, top - 0.01, 0, 1.5, 13);
    k.detail(90, () => {
      k.steel('#a5342a', 0.15); for (const s of [-1, 1]) k.tube([[X0 + 0.2, top - 0.56, s * 11.9], [X1 - 0.2, top - 0.56, s * 11.9]], 0.05, 7);
      k.metal('#a9b0b3', 0.1); for (const s of [-1, 1]) { k.box((X0 + X1) / 2, top - 0.56, s * 13.2, X1 - X0 - 0.6, 0.07, 0.3); k.tube([[X0 + 0.2, top - 0.55, s * 5.8], [X1 - 0.2, top - 0.55, s * 5.8]], 0.03, 6); }
    }, false, 'metal');
    for (const [x, z, yaw] of [[CX(1) + 0.4, 11.2, -90], [CX(6) - 0.4, 11.2, 90], [CX(2) + 0.4, -11.2, -90], [CX(6) - 0.4, -11.2, 90]] as const) k.at(x, top - 0.72, z, () => {
      k.hit('metal', () => k.steel('#20262a', 0.05).box(0, 0, -0.02, 1.7, 0.42, 0.1)); k.hit(null, () => { k.use(k.s.lamp('#2fe07f', 2.4)).box(-0.55, 0, 0.034, 0.42, 0.3, 0.02); k.use(k.s.lamp('#bfe4ff', 2)).box(0.28, 0, 0.034, 1, 0.3, 0.02); }); k.decal('arrow', 0.5, 0, 0.26, 0.26, { z: 0.048, rot: 90, tint: '#0c1a26' }); k.decal(`n${f + 1}` as 'n1', 0.1, 0, 0.28, 0.28, { z: 0.048, tint: '#0c1a26' });
    }, yaw);
  }
  // Walkway in the colour of the storey, painted over the same concrete
  k.hit(null, () => { const c = new THREE.Color(roof ? '#c9a03a' : css); for (const s of [-1, 1]) { k.tex('garage_floor', { variation: 0.6, wetness: 0.14, overlay: { ...over, amount: 0.14 } }, [0.12 + c.r * 1.5, 0.12 + c.g * 1.5, 0.12 + c.b * 1.5]); k.at(0, y + 0.007, s * 11.45, () => k.quad([X0 + 0.4, 0, 0.5], [X1 - 0.4, 0, 0.5], [X1 - 0.4, 0, -0.5], [X0 + 0.4, 0, -0.5], { align: true })); } });
  // Pink edge of the roof towards the street, it leads the eye to the crown
  if (roof) k.hit(null, () => k.use(k.s.lamp(PINK, 8)).box((X0 + X1) / 2, y - 0.06, Z1 + 0.34, X1 - X0 + 0.5, 0.06, 0.05));
  // Wheel stops, hose cabinets and gullies
  k.detail(75, () => {
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) for (let q = 0; q < 3; q++) if (f > 0 || (i !== 3 && (s < 0 || ![2, 4, 5].includes(i)))) { cast(k, k.r(0.9, 1.15)).box(CX(i) + 1.53 + q * 2.466 + k.r(-0.05, 0.05), y + 0.055, s * 16.35, 1.75, 0.11, 0.16, { bevel: 0.025, skip: '-y' }); k.floor('vent', CX(i) + BAY / 2, y, s * 5.2, 0.5, 0.3, 0, 0.8); }
  });
  if (!roof) for (const [i, s] of [[1, 1], [5, 1], [3, -1], [6, -1]] as const) k.at(CX(i), y, s * (Z1 - 0.31), () => { k.hit('metal', () => k.steel('#b3281f', 0.12).box(0, 1.35, 0.12, 0.44, 0.74, 0.22, { bevel: 0.015 })); k.decal('flame', 0, 1.4, 0.3, 0.3, { z: 0.236 }); }, s > 0 ? 180 : 0);
  // Ticket posts and raised barriers in the entrance
  if (f === 0) for (const s of [-1, 1]) k.at(CX(5) + 4 + s * 3.15, y, Z1 + 1.1, () => {
    k.solid = 'metal'; k.steel('#e0a21b', 0.12).box(0, 0.55, 0, 0.36, 1.1, 0.36, { bevel: 0.03 }); k.steel('#2a3035', 0.1).box(0, 1.14, 0, 0.4, 0.08, 0.4, { bevel: 0.02 });
    for (let q = 0; q < 6; q++) k.steel(q % 2 ? '#c8382a' : '#eceae4', 0.08).beam([s * (0.05 + q * 0.09), 1 + q * 0.42, 0.22], [s * (0.05 + (q + 1) * 0.09), 1 + (q + 1) * 0.42, 0.22], 0.05, 0.1);
    k.hit(null, () => k.use(k.s.lamp('#2fdcff', 4)).box(0, 0.86, -0.185, 0.2, 0.14, 0.01)); k.solid = 'concrete';
  });
  // Long sides
  for (const s of [1, -1]) for (let i = 0; i < 7; i++) {
    const c = CX(i) + BAY / 2;
    wall(k, c, s * Z1, s > 0 ? 0 : 180, () => {
      if (!roof && FINS.includes(i) && s > 0) {
        k.hit('metal', () => { for (let q = 0; q < 8; q++) { k.steel(q % 3 === (f + i) % 3 ? css : '#c9ced0', 0.05); k.box(-3.5 + q, y + FH / 2 - T, 0.62, 0.07, FH - 0.06, 0.42); } k.steel('#3a4146', 0.1); for (const h of [0.35, 3.3]) k.box(0, y + h, 0.36, 8, 0.1, 0.1); });
      }
      if (f > 0) parapet(k, BAY + 0.02, y);
      else if (s < 0 && GROUND_WALLS.includes(i)) { k.hit('concrete', () => cast(k, 0.86).box(0, y + (FH - T) / 2, 0, BAY - 0.5, FH - T, 0.18)); k.at(0, 0, 0.1, () => { graffiti(k, k.r(-1.2, 1.2), y + 0.4, 3.4, { big: true }); streaks(k, -3.6, 3.6, y + FH - T, 1.8, { density: 0.9 }); footing(k, -3.7, 3.7, y, 0.7); }); }
      else if (s < 0 ? i !== 3 : [0, 1, 6].includes(i)) { k.hit('concrete', () => cast(k, 0.95).box(0, y + 0.3, 0, BAY - 0.6, 0.6, 0.3, { bevel: 0.03 })); footing(k, -3.6, 3.6, y, 0.5, { z: 0.156 }); }
      if (!roof) k.opening(0, y + (f ? 1.18 : 0.6) + (FH - T - 0.26 - (f ? 1.18 : 0.6)) / 2, 0, BAY - 0.6, FH - T - 0.26 - (f ? 1.18 : 0.6));
    });
  }
  // Short sides
  if (f > 0) {
    for (const [z, l] of [[-10.95, 11.8], [0, 9.6], [10.95, 11.8]] as const) wall(k, X0, z, -90, () => parapet(k, l, y));
    for (const s of [-1, 1]) wall(k, X1, s * 11.6, 90, () => parapet(k, 10.7, y));
  }
  // Bays, arrows, oil and rubber
  k.detail(150, () => {
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) {
      for (let q = 0; q < 4; q++) k.floor('line', CX(i) + 0.3 + q * 2.466, y, s * 14.35, 4.7, 0.11, 90, 0.95);
      const mid = CX(i) + BAY / 2; if ((f === 0 ? i === 0 || i === 3 || i === 4 : !inWell(mid, 0, 0.5)) && i !== 6) for (let q = 0; q < 4; q++) k.floor('line', CX(i) + 0.3 + q * 2.466, y, s * 2.35, 4.5, 0.11, 90, 0.9);
    }
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { if (i % 2 === 0) k.floor('arrow', CX(i) + 5.6, y, s * AISLE, 1.5, 3, s > 0 ? -90 : 90, 0.9); }
    for (let i = 0; i < 22; i++) { const x = k.r(X0 + 2, X1 - 2), z = k.r(-15, 15); if (f && inWell(x, z, 1.5)) continue; k.floor(k.chance(0.55) ? 'stain0' : k.chance(0.5) ? 'tyre' : 'crack0', x, y, z, k.r(0.8, 2.4), k.r(0.6, 1.8), k.r(-25, 25), 0.55); }
  });
  if (roof || f === 0) for (let i = 0; i < 9; i++) { const x = f ? k.r(X0 + 3, X1 - 3) : k.r(WELLS[0]!.x0, WELLS[0]!.x1), z = f ? k.r(-14, 14) : k.r(-3, 3); if (roof && inWell(x, z, 2.2)) continue; puddle(k, x, y, z, k.r(2, 4.6), k.r(1.6, 3.4)); }
  if (roof) for (const x of [CX(1), CX(3), CX(5)]) for (const s of [-1, 1]) k.at(x, y, s * (Z1 - 0.1), () => {
    k.hit('metal', () => k.steel('#4a5256', 0.15).cyl([0, 0.9, 0], [0, 6.2, 0], 0.075, 0.055, 9)); flood(k, 0, 6.2, -0.2 * s, s > 0 ? 0 : 180, 52, true, 0.5, LAMP, { power: 9, range: 26, angle: 96, realtime: true });
  });
  // Strings of bulbs between the masts, the club meets up here
  if (roof) for (const x of [CX(1), CX(3), CX(5)]) bulbs(k, [x, y + 6.1, Z0 + 0.1], [x, y + 6.1, Z1 - 0.1], 1.3, 26, [0.3, 0.7]);
}
const level = prefab({
  id: 'parkade_storey', en: 'Car park storey', tr: 'Otopark katı', cat: 'structure', tags: ['building', 'concrete'],
  params: [num('level', 'Storey', 'Kat', 0, 0, ROOF), seed(1)], tex: CONCRETE,
  build(k, p) { storey(k, p.n('level')); },
});

// ───────── the spiral

type At = (deg: number, r: number, dy: number) => P3;
/** Strip of the ramp between two radii and heights; `a`, `b` are [radius, height above the lane]. */
function sweep(k: Kit, at: At, d0: number, d1: number, a: P2, b: P2, flat = false): void {
  const n = Math.max(1, Math.ceil((d1 - d0) / 7.5));
  const f = (u: number, v: number): P3 => at(d0 + (d1 - d0) * u, a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v);
  k.grid(n, flat ? 3 : 1, f, flat ? { uv: (u, v) => { const q = f(u, v); return [q[0], -q[2]]; } } : {});
}
const turn = prefab({
  id: 'parkade_ramp', en: 'Spiral ramp, one turn', tr: 'Spiral rampa, bir tur', cat: 'structure', tags: ['building', 'concrete', 'gap'],
  params: [num('level', 'From storey', 'Başlangıç katı', 0, 0, ROOF - 1)], tex: CONCRETE,
  build(k, p) {
    const f = p.n('level'), base = Y(f), at: At = (d, r, dy) => ring(d, r, base + rampY(d) + dy), H = 0.95, W = 0.16;
    const from = f ? 0 : 34, inner = f ? 0 : 72, R1 = RO - 0.02, R0 = RI + 0.02;
    k.solid = 'concrete';
    open(k, 0.9); sweep(k, at, from, 360, [R0, 0], [R1, 0], true);
    white(k); sweep(k, at, from, 360, [R1, -T], [R0, -T], true);
    // Outer upstand between the two mouths, inner one all around except where one drives in at street level
    cast(k, 1);
    sweep(k, at, MOUTH, 360 - MOUTH, [RO, H], [RO, -T - 0.12]); sweep(k, at, MOUTH, 360 - MOUTH, [RO - W, H], [RO, H]); sweep(k, at, MOUTH, 360 - MOUTH, [RO - W, 0], [RO - W, H]);
    sweep(k, at, inner, 360, [RI, -T - 0.12], [RI, H]); sweep(k, at, inner, 360, [RI, H], [RI + W, H]); sweep(k, at, inner, 360, [RI + W, H], [RI + W, 0]);
    for (const [d, r] of [[MOUTH, RO - W / 2], [360 - MOUTH, RO - W / 2], ...(f ? [] : [[inner, RI + W / 2]])] as P2[]) { const q = at(d, r, 0); k.at(q[0], q[1], q[2], () => cast(k, 0.95).box(0, H / 2 - 0.14, 0, W + 0.02, H + 0.3, 0.12), -(d - 90)); }
    // Lines of light that climb with the ramp: cyan in the eye, pink on the outside
    const line = (r: number, a: number, b: number, dy: number): P3[] => { const n = Math.ceil((b - a) / 7.5); return Array.from({ length: n + 1 }, (_, i) => at(a + ((b - a) * i) / n, r, dy)); };
    k.hit(null, () => {
      k.use(k.s.lamp(CYAN, 7)).tube(line(RI - 0.05, inner, 360, -0.16), 0.034, 5); k.use(k.s.lamp(PINK, 7)).tube(line(RO + 0.05, MOUTH, 360 - MOUTH, -0.16), 0.034, 5);
      k.detail(120, () => { for (let d = 60; d < 330; d += 27) { const q = at(d, 7.25, 0); k.at(q[0], q[1], q[2], () => k.decal('tyre', 0, 0, 2.6, 0.9, { z: 0.014, rot: 0, alpha: 0.4 }), -d, -90); } });
    });
    k.light({ type: 'point', pos: [HX, base + 2.4, HZ], color: CYAN, intensity: 6, range: 10 });
    for (const d of [110, 250]) k.light({ type: 'point', pos: ring(d, RO + 1.4, base + rampY(d)), color: PINK, intensity: 5, range: 11 });
    // Lamps under the turn above
    if (f < ROOF - 1) for (const d of [80, 150, 220, 290]) { const q = at(d, 7.25, FH - T - 0.01); strip(k, q[0], q[1], q[2], 1.6, 12, 90 - d); }
    else for (const d of [90, 180, 270]) { const q = at(d, RI + W + 0.06, 0.6); k.hit(null, () => k.at(q[0], q[1], q[2], () => k.use(k.s.lamp(LAMP, 6)).box(0, 0, 0, 0.5, 0.12, 0.1), 90 - d)); const l = at(d, RI + 0.8, 1); k.light({ type: 'point', pos: l, color: LAMP, intensity: 1.6, range: 9 }); }
    for (const d of [90, 180, 270]) { const q = at(d, 7.25, 1.95); k.opening(q[0], q[1], q[2], 4.6, 3.1, -d); }
  },
});

const crown = prefab({
  id: 'parkade_crown', en: 'Neon crown', tr: 'Neon taç', cat: 'structure', tags: ['building', 'neon', 'dive'], tex: CONCRETE,
  build(k) {
    const loop = (r: number, y: number, n = 48): P3[] => Array.from({ length: n + 1 }, (_, i) => ring((i / n) * 360, r, y));
    for (const d of POSTS) {
      const q = ring(d, R_POST, 0);
      k.hit('concrete', () => cast(k, 1).cyl([q[0], BASE - 0.3, q[2]], [q[0], Y(ROOF) + 1, q[2]], 0.3, 0.3, 16));
      k.hit('metal', () => { k.steel('#2a3035', 0.1).cyl([q[0], Y(ROOF) + 1, q[2]], [q[0], CROWN + 0.2, q[2]], 0.13, 0.11, 10, { caps: true }); k.beam(ring(d, R_POST, CROWN), ring(d, RI + 0.3, CROWN), 0.1, 0.16, { up: [0, 1, 0] }); });
    }
    k.hit('metal', () => {
      k.steel('#2a3035', 0.1); k.tube(loop(R_POST, CROWN), 0.15, 8); k.tube(loop(RI + 0.25, CROWN), 0.12, 8); k.tube(loop(R_POST, CROWN - 2.6), 0.09, 7);
    });
    k.hit(null, () => {
      k.use(k.s.lamp(PINK, 9)).tube(loop(R_POST + 0.19, CROWN), 0.05, 6).tube(loop(R_POST + 0.13, CROWN - 2.6), 0.045, 6);
      k.use(k.s.lamp(CYAN, 9)).tube(loop(RI + 0.09, CROWN), 0.05, 6);
    });
    for (let i = 0; i < 4; i++) k.light({ type: 'point', pos: ring(45 + i * 90, R_POST - 1.4, CROWN - 1.4), color: PINK, intensity: 8, range: 17, realtime: i === 3 });
    k.light({ type: 'point', pos: [HX, CROWN - 0.6, HZ], color: CYAN, intensity: 6, range: 14 });
    k.opening(HX, CROWN, HZ, 8.6, 8.6, 0, -90);
    // Target at the bottom of the eye
    k.hit(null, () => { k.use(k.s.lamp(CYAN, 5)).tube(loop(2.6, Y(0) + 0.03, 40), 0.03, 5); }); puddle(k, HX - 0.6, Y(0), HZ + 0.4, 5.4, 4.4);
  },
});

// ───────── stair tower

const core = prefab({
  id: 'parkade_core', en: 'Stair and lift tower', tr: 'Merdiven ve asansör kulesi', cat: 'structure', tags: ['building', 'tower'],
  params: [num('height', 'Height (m)', 'Yükseklik (m)', 24.6, 8, 40, 0.1)], tex: CONCRETE,
  build(k, p) {
    // Origin at the foot, the decks lie towards +x
    const H = p.n('height'), W = 4.4, D = 7;
    k.solid = 'concrete';
    cast(k, 0.8).box(0, H / 2 - 0.3, 0, W, H + 0.6, D, { align: true }); cast(k, 1).box(0, H + 0.12, 0, W + 0.36, 0.24, D + 0.36, { bevel: 0.03 });
    for (const [x, z, yaw, w] of [[-W / 2, -0.6, -90, 3], [0.2, D / 2, 0, 2.4]] as const) k.at(x, 0, z, () => {
      // Glass from the pavement to the roof with the lit flights behind it
      k.hit(null, () => {
        k.use(k.s.lamp('#ffc987', 1.5)).quad([-w / 2, 0.4, 0.03], [w / 2, 0.4, 0.03], [w / 2, H - 0.6, 0.03], [-w / 2, H - 0.6, 0.03]);
        k.matte('#6d5a48', 0.1); for (let f = 0; f < 6; f++) for (const s of [0, 1]) { const y0 = Y(f) + s * 2, a = s ? 1 : -1; if (y0 + 2 > H - 0.6) continue; k.beam([-a * w * 0.42, y0, 0.05], [a * w * 0.42, y0 + 2, 0.05], 0.03, 0.26, { up: [0, 0, 1] }); }
        k.steel('#252b30', 0.08); for (let i = 0; i <= 3; i++) k.box(-w / 2 + (i * w) / 3, H / 2 - 0.1, 0.09, 0.07, H - 1, 0.12); for (let y = 0.4; y < H - 0.5; y += 1.333) k.box(0, y, 0.09, w, 0.06, 0.1);
      });
      k.cbox(0, H / 2, 0.06, w + 0.08, H - 0.9, 0.18, 'glass');
      for (let f = 0; f < 6; f += 1) k.light({ type: 'point', pos: [0, Y(f) + 1.8, 1.1], color: '#ffc987', intensity: 1.5, range: 9 });
    }, yaw);
    // Lift doors on every deck
    for (let f = 0; f <= ROOF; f++) k.at(W / 2, Y(f), 0, () => {
      k.hit(null, () => { k.metal('#b9c0c4', 0.03).box(-0.8, 1.1, 0.03, 1.5, 2.2, 0.05); k.steel('#23282c', 0.05).box(-0.8, 1.1, 0.062, 0.02, 2.2, 0.02); k.steel('#8c2f24', 0.15).box(1.5, 1.08, 0.03, 1, 2.16, 0.05); k.use(k.s.lamp('#ff8a5c', 3)).box(-0.8, 2.36, 0.04, 0.5, 0.12, 0.04); k.matte(LEVELS[Math.min(4, f)]!, 0.1).box(0.2, 3.02, 0.02, 4.6, 0.9, 0.03); });
      k.decal(`n${f + 1}` as 'n1', 0.2, 3.02, 0.7, 0.7, { z: 0.045 }); k.decal('exit', 1.5, 2.36, 0.3, 0.3, { z: 0.04 });
    }, 90);
    for (const [x, z, yaw, w] of [[-W / 2, 0, -90, D], [0, D / 2, 0, W], [0, -D / 2, 180, W]] as const) k.at(x, 0, z, () => { streaks(k, -w / 2, w / 2, H, 3.4, { density: 0.9 }); footing(k, -w / 2, w / 2, 0.1, 0.8); }, yaw);
    k.at(0, H + 0.24, 0, () => { k.solid = 'metal'; k.metal('#b7bec2', 0.1).box(-0.6, 0.5, -1.6, 1.4, 1, 1.8, { bevel: 0.03 }); k.steel('#30363a', 0.1).cyl([0.9, 0, 1.6], [0.9, 4.6, 1.6], 0.05, 0.03, 8); k.hit(null, () => k.use(k.s.lamp('#ff2a1c', 8)).cyl([0.9, 4.6, 1.6], [0.9, 4.78, 1.6], 0.08, 0.08, 8, { caps: true })); });
  },
});

const bridge = prefab({
  id: 'parkade_bridge', en: 'Steel footbridge', tr: 'Çelik yaya köprüsü', cat: 'structure', tags: ['gap'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 10.5, 3, 30, 0.1)],
  build(k, p) {
    const L = p.n('length');
    k.solid = 'metal'; catwalk(k, [0, 0, 0], [0, 0, -L], 1.7, { css: '#39434a', railCss: '#c7a02c', wear: 0.35 });
    k.steel('#39434a', 0.3); for (const s of [-1, 1]) k.ibeam([s * 0.8, -0.24, 0], [s * 0.8, -0.24, -L], 0.3, 0.14);
    batten(k, 0, -0.42, -L / 2, true, 1.2, LAMP, 2, 90);
  },
});

// ───────── neon

const CELL_W = 512, CELL_H = 256;
/** All signs share one picture: flat ones two cells wide, upright ones one cell wide and four high. */
const slot = (i: number): { u: number; v: number; w: number; h: number } => {
  const s = SIGNS[i]!; let flat = 0, tall = 0; for (let q = 0; q < i; q++) if (SIGNS[q]!.upright) tall++; else flat++;
  return s.upright ? { u: tall * 0.125, v: 0.5, w: 0.125, h: 0.5 } : { u: (flat % 2) * 0.5, v: Math.floor(flat / 2) * 0.125, w: 0.5, h: 0.125 };
};
type C2 = CanvasRenderingContext2D;
function tubes(c: C2, css: string, draw: (weight: number) => void): void {
  c.lineJoin = c.lineCap = 'round';
  for (const [w, a, col] of [[3.4, 0.05, css], [2.4, 0.08, css], [1.6, 0.16, css], [0.9, 1, css], [0.42, 0.85, '#ffffff']] as const) { c.globalAlpha = a; c.strokeStyle = col; draw(w); }
  c.globalAlpha = 1;
}
/** Cell heights are 1; a flat sign is 4 x 1, an upright one 1 x 4. */
function paintSign(c: C2, s: Neon): void {
  const b = s.tint2 ?? s.tint, frame = (x: number, y: number, w: number, h: number): void => tubes(c, b, (q) => { c.lineWidth = q * 0.028; c.beginPath(); c.roundRect(x, y, w, h, 0.12); c.stroke(); });
  if (!s.upright) {
    c.fillStyle = '#050607'; c.fillRect(0, 0, 4, 1); frame(0.07, 0.07, 3.86, 0.86);
    const h = Math.min(0.56, 3.4 / textWidth(s.text, 1)); tubes(c, s.tint, (q) => text(c, s.text, 2, 0.5, h, { align: 'center', weight: q * 0.85, maxWidth: 3.5 }));
    return;
  }
  c.fillStyle = '#050607'; c.fillRect(0, 0, 1, 4); frame(0.06, 0.06, 0.88, 3.88);
  const head = s.text === 'PARK' ? 0.95 : 0.2, n = s.text.length, step = (3.75 - head) / n, h = Math.min(0.56, step * 0.74);
  if (s.text === 'PARK') { tubes(c, b, (q) => { c.lineWidth = q * 0.04; c.beginPath(); c.arc(0.5, 0.56, 0.32, 0, Math.PI * 2); c.stroke(); }); tubes(c, '#ffffff', (q) => text(c, 'P', 0.51, 0.56, 0.36, { align: 'center', weight: q * 0.85 })); }
  for (let i = 0; i < n; i++) tubes(c, s.tint, (q) => text(c, s.text[i]!, 0.5, head + 0.03 + (i + 0.5) * step, h, { align: 'center', weight: q * 0.8 }));
}
const neonMaterial = (ctx: PrefabContext): THREE.Material => custom(ctx, 'parkade neon', () => {
  const map = canvasTexture('parkade-neon', CELL_W * 4, CELL_H * 8, 8, 8, (c) => {
    SIGNS.forEach((s, i) => { const q = slot(i); c.save(); c.translate(q.u * 8, q.v * 8); c.beginPath(); c.rect(0, 0, q.w * 8, q.h * 8); c.clip(); paintSign(c, s); c.restore(); });
  });
  return new THREE.MeshStandardMaterial({ color: '#0b0c0e', roughness: 0.35, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 8 });
});
const neon = prefab({
  id: 'parkade_neon', en: 'Neon sign', tr: 'Neon tabela', cat: 'light', tags: ['neon', 'city'],
  params: [num('sign', 'Sign', 'Tabela', 0, 0, SIGNS.length - 1)],
  build(k, p) {
    const i = p.n('sign'), s = SIGNS[i]!, w = s.w, h = signHeight(s), q = slot(i), m = neonMaterial(k.ctx), u0 = q.u + 0.002, u1 = q.u + q.w - 0.002, v0 = 1 - q.v - q.h + 0.002, v1 = 1 - q.v - 0.002;
    k.hit('metal', () => k.steel('#15191c', 0.12).box(0, 0, 0, w + 0.1, h + 0.1, 0.22, { bevel: 0.02 }));
    for (const yaw of s.upright ? [0, 180] : [0]) k.at(0, 0, 0, () => k.hit(null, () => k.use(m).quad([-w / 2, -h / 2, 0.116], [w / 2, -h / 2, 0.116], [w / 2, h / 2, 0.116], [-w / 2, h / 2, 0.116], { uv: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] })), yaw);
    // Brackets back to the wall: behind a flat sign, beside an upright one (the wall lies towards local -x, or +x for the blade on the spiral)
    k.steel('#2b3135', 0.2); if (s.upright) { const d = s.text === 'PARK' ? 1 : -1; for (const y of [-0.38, 0.38]) k.hit('metal', () => k.beam([d * (w / 2), y * h, 0], [d * (w / 2 + (d > 0 ? 0.5 : 0.7)), y * h, 0], 0.09)); } else for (const x of [-0.4, 0.4]) k.hit(null, () => k.box(x * w, 0, -0.26, 0.08, h * 0.8, 0.34));
    const power = 3.2 + Math.sqrt(w * h) * 1.1;
    for (const z of s.upright ? [1.3, -1.3] : [1.5]) k.light({ type: 'point', pos: [0, -h * 0.12, z], color: s.tint, intensity: power * (s.upright ? 0.8 : 1), range: 17, realtime: z > 0 });
  },
});

// ───────── wet ground

const N_SIGNS = SIGNS.length + 5;
const NOISE = /* glsl */ `
varying vec3 vShineP;
float shH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float shN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(shH(i), shH(i + vec2(1.0, 0.0)), f.x), mix(shH(i + vec2(0.0, 1.0)), shH(i + vec2(1.0, 1.0)), f.x), f.y); }
`;
/** Mirror images of the signs on the street: every sign is a rectangle, smeared downwards by the rough tarmac. */
const STREET = /* glsl */ `
uniform vec4 shA[${N_SIGNS}]; uniform vec4 shB[${N_SIGNS}]; uniform vec3 shC[${N_SIGNS}];
vec3 shine(vec3 wp) {
  vec3 V = normalize(wp - cameraPosition);
  float dist = length(wp - cameraPosition), calm = 1.0 / (1.0 + dist * 0.07);
  float pool = smoothstep(0.42, 0.62, shN(wp.xz * 0.31 + 3.7) * 0.65 + shN(wp.xz * 1.1) * 0.35);
  vec3 N = normalize(vec3((shN(wp.xz * 9.0) - 0.5) * 0.11 * calm * (1.15 - pool), 1.0, (shN(wp.xz * 9.0 + 31.0) - 0.5) * 0.11 * calm * (1.15 - pool)));
  vec3 R = reflect(V, N); R.y = abs(R.y);
  float F = 0.035 + 0.965 * pow(1.0 - clamp(-dot(V, N), 0.0, 1.0), 5.0);
  float rough = mix(1.0, 0.25, pool);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${N_SIGNS}; i++) {
    vec3 n = vec3(shB[i].x, 0.0, shB[i].y), to = shA[i].xyz - wp;
    float d = dot(R, n), s = dot(to, n);
    if (shB[i].w > 0.5) { if (abs(d) < 1e-4) continue; } else if (d > -1e-4 || s > 0.0) continue;
    float t = s / d; if (t < 0.0) continue;
    vec3 h = R * t - to;
    float wx = 0.05 + 0.028 * t * rough + 0.11 * max(shA[i].w - 2.0, 0.0), wy = 0.1 + 0.2 * t * rough;
    float x = max(abs(h.x * n.z - h.z * n.x) - shA[i].w, 0.0) / wx, y = max(abs(h.y) - shB[i].z, 0.0) / wy;
    sum += shC[i] * (shA[i].w / (shA[i].w + wx)) * (shB[i].z / (shB[i].z + wy)) * exp(-x * x - y * y);
  }
  return sum * F * mix(0.55, 1.0, pool);
}`;
/** Ceiling lamps in a polished floor. They hang in a regular grid, so the nearest one is found without a loop. */
const DECK = /* glsl */ `
vec3 shine(vec3 wp) {
  vec3 V = normalize(wp - cameraPosition);
  float damp = smoothstep(0.3, 0.7, shN(wp.xz * 0.45 + 11.0) * 0.6 + shN(wp.xz * 2.3) * 0.4);
  float calm = 0.03 / (1.0 + length(wp - cameraPosition) * 0.12);
  vec3 N = normalize(vec3((shN(wp.xz * 13.0) - 0.5) * calm, 1.0, (shN(wp.xz * 13.0 + 17.0) - 0.5) * calm));
  vec3 R = reflect(V, N); R.y = max(abs(R.y), 0.004);
  float F = 0.035 + 0.965 * pow(1.0 - clamp(-dot(V, N), 0.0, 1.0), 5.0);
  float t = ${(FH - T - 0.11).toFixed(3)} / R.y, rough = mix(1.0, 0.45, damp);
  vec2 h = wp.xz + R.xz * t;
  if (h.x < ${X0.toFixed(1)} || h.x > ${X1.toFixed(1)}) return vec3(0.0);
  float a = mod(h.x - ${X0.toFixed(1)}, ${BAY.toFixed(1)}) - ${(BAY / 2).toFixed(1)};
  vec2 q = vec2(a - clamp(a, -1.15, 1.15), h.y - sign(h.y) * ${AISLE.toFixed(2)}), dir = normalize(R.xz + 1e-5);
  float wl = 0.1 + 0.16 * t * rough, ws = 0.05 + 0.035 * t * rough;
  float l = dot(q, dir) / wl, s = dot(q, vec2(-dir.y, dir.x)) / ws;
  return vec3(0.82, 0.9, 1.0) * 13.0 * F * (0.06 / (0.06 + ws)) * exp(-l * l - s * s) * mix(0.35, 1.0, damp);
}`;
function emitters(): Record<string, THREE.IUniform> {
  const A: THREE.Vector4[] = [], B: THREE.Vector4[] = [], C: THREE.Vector3[] = [], c = new THREE.Color();
  const add = (pos: P3, hw: number, hh: number, yaw: number, both: boolean, css: string, k: number): void => { c.set(css); A.push(new THREE.Vector4(...pos, hw)); B.push(new THREE.Vector4(Math.sin(yaw * DEG), Math.cos(yaw * DEG), hh, both ? 1 : 0)); C.push(new THREE.Vector3(c.r * k, c.g * k, c.b * k)); };
  for (const s of SIGNS) add(s.pos, s.w * 0.46, signHeight(s) * 0.44, s.yaw, !!s.upright, s.tint, 2.6);
  // Shop windows, and the lit decks of the car park seen from the street
  add([-27, 1.7, SHOPS], 11, 1.1, 180, false, '#ffd6a0', 0.55); add([16.3, 1.7, SHOPS], 9.6, 1.1, 180, false, '#ffd6a0', 0.55); add([33.8, 1.7, SHOPS], 6.4, 1.1, 180, false, '#ffe2bd', 0.5);
  add([-4, 1.9, Z1], 27, 1.3, 0, false, '#e4f4ea', 0.6); add([-4, 6.6, Z1], 19, 1.1, 0, false, '#e4f4ea', 0.6);
  return { shA: { value: A }, shB: { value: B }, shC: { value: C } };
}
const shineMaterial = (ctx: PrefabContext, kind: 'street' | 'deck'): THREE.Material => custom(ctx, `parkade shine ${kind}`, () => {
  const m = new THREE.MeshStandardMaterial({ color: '#000000', roughness: 1, metalness: 1, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const uniforms = kind === 'street' ? emitters() : {};
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = `varying vec3 vShineP;\n${sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 shP = vec4(transformed, 1.0);
      #ifdef USE_BATCHING
        shP = batchingMatrix * shP;
      #endif
      vShineP = (modelMatrix * shP).xyz; }`)}`;
    sh.fragmentShader = `${NOISE}${kind === 'street' ? STREET : DECK}\n${sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += shine(vShineP);\n#include <emissivemap_fragment>')}`;
  };
  m.customProgramCacheKey = () => `parkade-shine-${kind}`;
  return m;
});
const shine = prefab({
  id: 'parkade_shine', en: 'Wet reflections', tr: 'Islak zemin yansımaları', cat: 'light', tags: ['neon', 'water'],
  params: [select('kind', 'Where', 'Yer', 'street', [['street', 'Street', 'Sokak'], ['deck', 'Deck', 'Kat'], ['roof', 'Roof', 'Çatı']])],
  build(k, p) {
    const kind = p.s('kind'); k.shadow = false;
    k.hit(null, () => {
      k.use(shineMaterial(k.ctx, kind === 'deck' ? 'deck' : 'street'));
      const flat = (x0: number, x1: number, z0: number, z1: number, y: number): void => { k.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]); };
      if (kind === 'street') {
        const m = ST.main; flat(-75, 80, m - 3.58, m, 0.074); flat(-75, 80, m, m + 3.58, 0.074); flat(ST.west + 3.7, ST.east - 3.7, m + 3.64, SHOPS - 0.05, 0.165); flat(ST.west + 3.7, ST.east - 3.7, 17.45, m - 3.64, 0.165);
      } else {
        // Everything but the wells
        const [a, b] = WELLS as [typeof WELLS[0], typeof WELLS[0]], y = 0.012; flat(X0, X1, Z0, a.z0 - 0.17, y); flat(X0, X1, a.z1 + 0.17, Z1, y); flat(X0, a.x0 - 0.17, a.z0 - 0.17, a.z1 + 0.17, y); flat(a.x1 + 0.17, b.x0 - 0.17, a.z0 - 0.17, a.z1 + 0.17, y); flat(b.x1 + 0.17, X1, a.z0 - 0.17, a.z1 + 0.17, y);
      }
    });
  },
});

// ───────── places to meet

const string = prefab({
  id: 'parkade_bulbs', en: 'String of bulbs', tr: 'Ampul dizisi', cat: 'light', tags: ['city'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 8, 2, 40, 0.1), num('sag', 'Sag (m)', 'Sarkma (m)', 0.7, 0, 4, 0.1)],
  build(k, p) { const L = p.n('length'); bulbs(k, [-L / 2, 0, 0], [L / 2, 0, 0], p.n('sag'), Math.round(L * 1.2), [0.5]); },
});

/** A container with both long sides cut open: a bar for the people, a gap of 5.6 x 1.5 m for the pilots. */
const bar = prefab({
  id: 'parkade_bar', en: 'Container bar', tr: 'Konteyner bar', cat: 'structure', tags: ['gap', 'neon'],
  build(k) {
    const L = 6.06, W = 2.44, H = 2.9, SILL = 1.02, HEAD = 2.52, TEAL = '#17606b';
    k.solid = 'metal';
    k.steel(TEAL, 0.3).box(0, 0.09, 0, L, 0.18, W, { bevel: 0.02 }); k.box(0, H - 0.05, 0, L, 0.1, W, { bevel: 0.02 });
    for (const s of [-1, 1]) {
      k.steel(TEAL, 0.35).box(s * (L / 2 - 0.05), H / 2, 0, 0.04, H - 0.2, W - 0.2);
      k.hit(null, () => { for (let i = 0; i < 9; i++) k.box(s * (L / 2 - 0.02), H / 2, -1 + i * 0.25, 0.05, H - 0.3, 0.12, { bevel: 0.012 }); });
      for (const t of [-1, 1]) k.steel('#124c55', 0.35).box(s * (L / 2 - 0.08), H / 2, t * (W / 2 - 0.08), 0.16, H, 0.16, { bevel: 0.015 });
      k.steel(TEAL, 0.3).box(0, (0.18 + SILL) / 2, s * (W / 2 - 0.04), L - 0.32, SILL - 0.18, 0.05); k.box(0, (HEAD + H - 0.1) / 2, s * (W / 2 - 0.04), L - 0.32, H - 0.1 - HEAD, 0.05);
      k.hit('wood', () => k.matte('#7a4c28', 0.25).box(0, SILL + 0.025, s * (W / 2 + 0.06), L - 0.34, 0.05, 0.5, { bevel: 0.012 }));
      // The cut out sides are the awnings
      k.at(0, H - 0.06, s * W / 2, () => { k.box(0, 0, 0.62, L - 0.34, 0.05, 1.24, { bevel: 0.012 }); k.hit(null, () => k.use(k.s.lamp(s > 0 ? PINK : CYAN, 9)).box(0, 0, 1.27, L - 0.4, 0.05, 0.04)); }, s > 0 ? 0 : 180, -9);
      // Shelves with bottles in front of the ends
      k.detail(45, () => { for (const y of [1.35, 1.8, 2.25]) { k.matte('#7a4c28', 0.2).box(s * (L / 2 - 0.2), y, 0, 0.22, 0.03, 1.9); for (let i = 0; i < 11; i++) if (k.chance(0.8)) { const h = k.r(0.2, 0.31), z = -0.85 + i * 0.17, x = s * (L / 2 - 0.2); k.matte(['#2c5a2f', '#7d3b12', '#c9a55a', '#3a6d86', '#8c1f2b'][k.i(0, 4)]!).cyl([x, y + 0.015, z], [x, y + h * 0.7, z], 0.038, 0.036, 7).cyl([x, y + h * 0.7, z], [x, y + h, z], 0.03, 0.014, 6, { caps: true }); } } });
      for (let i = 0; i < 4; i++) { const x = -1.95 + i * 1.3 + k.r(-0.15, 0.15), z = s * (W / 2 + 0.85 + k.r(-0.1, 0.1)); k.metal('#8f979b', 0.1).cyl([x, 0, z], [x, 0.7, z], 0.025, 0.025, 7); k.cyl([x, 0, z], [x, 0.03, z], 0.2, 0.17, 12, { caps: true }); k.matte('#a8342c', 0.15).cyl([x, 0.7, z], [x, 0.76, z], 0.17, 0.17, 12, { caps: true }); }
    }
    k.hit(null, () => { for (const x of [-1.8, 0, 1.8]) k.use(k.s.lamp('#ffb45e', 9)).box(x, H - 0.125, 0, 1.2, 0.04, 0.07); });
    k.light({ type: 'point', pos: [0, H - 0.5, 0], color: '#ffb45e', intensity: 9, range: 14, realtime: true });
    k.light({ type: 'point', pos: [0, H - 0.35, W / 2 + 1.6], color: PINK, intensity: 3, range: 9 });
    k.opening(0, (SILL + HEAD) / 2 + 0.02, 0, L - 0.5, HEAD - SILL - 0.05);
  },
});

// ───────── back alley

const alley = prefab({
  id: 'parkade_alley', en: 'Back alley', tr: 'Arka sokak', cat: 'urban', tags: ['road', 'city'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 88, 10, 120), num('width', 'Width (m)', 'Genişlik (m)', 10.6, 3, 20, 0.1), color('tone', 'Tone', 'Ton', '#8f959c'), seed(1)], tex: ['clean_asphalt', 'concrete_wall_008', 'damaged_concrete_floor'],
  build(k, p) {
    const L = p.n('length'), W = p.n('width'), c = new THREE.Color(p.s('tone')), g = 0.9;
    // Two falls towards a gutter in the middle
    k.solid = 'asphalt'; const n = Math.ceil(L / 8);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const x0 = -L / 2 + (i * L) / n, x1 = x0 + L / n, a = s * W / 2, b = s * g / 2; k.tex('clean_asphalt', { variation: 0.7, wetness: 0.75 }, [c.r * 1.6, c.g * 1.6, c.b * 1.6]); if (s > 0) k.quad([x0, 0.12, a], [x1, 0.12, a], [x1, 0.05, b], [x0, 0.05, b]); else k.quad([x0, 0.05, b], [x1, 0.05, b], [x1, 0.12, a], [x0, 0.12, a]); }
    k.solid = 'concrete'; cast(k, 0.7).quad([-L / 2, 0.05, g / 2], [L / 2, 0.05, g / 2], [L / 2, 0.05, -g / 2], [-L / 2, 0.05, -g / 2]);
    for (let i = 0; i < L / 5; i++) puddle(k, k.r(-L / 2 + 2, L / 2 - 2), 0.055, k.r(-0.8, 0.8), k.r(3, 6), k.r(0.9, 1.8));
    k.detail(110, () => { for (let i = 0; i < L / 3; i++) k.floor(k.chance(0.6) ? 'stain0' : 'crack0', k.r(-L / 2 + 1, L / 2 - 1), 0.1, k.r(-W / 2 + 1, W / 2 - 1), k.r(0.8, 2.6), k.r(0.7, 2), k.r(0, 360), 0.6); });
  },
});

export const PARKADE = [level, turn, crown, core, bridge, neon, shine, string, bar, alley];
registerPrefabs(PARKADE);
