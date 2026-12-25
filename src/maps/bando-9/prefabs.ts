// Pieces that only exist on Bando 9: the factory itself in six slices, its lift tower, the roof sign, the breached chimney, the settling basin,
// ivy and the precast fence. They are written with the industrial kit, so they share its materials and draw calls.
import * as THREE from 'three';
import type { PrefabContext, PrefabDef } from '../../core/types';
import { registerPrefabs } from '../../world/prefabs/registry';
import { bool, color, num, prefab, seed, select } from '../../world/prefabs/industrial/define';
import { DEG, lerp, rect, rounded, type Kit, type P2, type P3 } from '../../world/prefabs/industrial/kit';
import {
  batten, brokenEdge, catwalk, conc, concFloor, concSlab, concStair, footing, glazing, graffiti, grit, jagged, ladder, pipe, plan, puddle, railing, rebar, redBrick,
  roofing, rubble, slab, streaks, TEX,
} from '../../world/prefabs/industrial/parts';
import { BASIN, BAY, BEAM, CHIMNEY, chimneyRadius, COL, FACADE, hasSlab, HX, HZ, NX, NZ, PUNCHED, SIGN, SILL, SLAB, STAIR, TOWER, X, Y, Z, type Bay, type Side } from './plan';

const TAU = Math.PI * 2;
/** Oil paint on the lower part of walls and columns, the green of every old workshop. */
const DADO: P3 = [0.52, 0.93, 0.86];
/** Painted render. The wall scan at a calmer scale does for it, a set of its own would be two more megabytes. */
const plaster = (k: Kit, tone: number | P3 = 1): Kit => k.tex('concrete_wall_008', { variation: 0.8, scale: 4.3, normalScale: 0.5, overlay: { texture: 'damaged_concrete_floor', amount: 0.22, scale: 2.9 } }, typeof tone === 'number' ? [0.92 * tone, 0.95 * tone, tone] : tone);
/** Rain gets in through every window, but the middle of the hall dries. */
const oldFloor = (k: Kit, s = 0.85): Kit => k.tex('garage_floor', { variation: 0.7, wetness: 0.3, overlay: { texture: 'damaged_concrete_floor', amount: 0.32, scale: 3.7 } }, [0.86 * s, s, 1.15 * s]);
/** Bricks after a hundred years of coal smoke. */
const oldBrick = (k: Kit, s = 0.9): Kit => k.tex('red_brick', { variation: 0.75 }, [0.84 * s, 0.8 * s, 0.76 * s]);
const tar = (k: Kit, s = 1): Kit => k.tex('bitumen', { variation: 0.7, wetness: 0.36 }, s);
const OXIDE: P3 = [0.74, 0.17, 0.11];
const FRAME = ['#59665e', '#6b6f66', '#4f5a55'] as const;

// ───────────────────────────── The factory

/** Clear height below the edge beam. */
const clear = (f: number): number => Y[f + 1] - Y[f] - SLAB - BEAM;

function facadeBay(k: Kit, kind: Bay, f: number, side: Side): void {
  const w = BAY - COL, hw = w / 2, h = clear(f), t = 0.2, out = t / 2;
  if (kind === 'X') return;
  // Edge beam
  conc(k, k.r(0.86, 0.97)).box(0, h + BEAM / 2, 0, w, BEAM, 0.3, { bevel: 0.015, skip: '+y-x+x' });
  streaks(k, -hw, hw, h + BEAM, 0.5, { z: 0.15, density: 0.7 });
  if (kind === 'D') { k.opening(0, h / 2, 0, w, h); footing(k, -hw, hw, 0, 0.12, { z: -0.02 }); return; }
  if (kind === 'T') {
    const [dw, dh] = TOWER.door;
    concSlab(k, 0.86).poly(rect(-hw, 0, hw, h), [rect(-dw / 2, 0, dw / 2, dh)], t + 0.1);
    conc(k, 0.7).box(0, dh + 0.1, -0.02, dw + 0.4, 0.2, 0.36, { bevel: 0.015 });
    k.at(0, 0, 0, () => { k.detail(120, () => { k.decal('hazard', 0, dh + 0.1, 1.4, 0.16, { z: 0.21 }); k.decal((['n1', 'n2', 'n3'] as const)[f], -hw + 0.55, 1.75, 0.7, 0.7, { z: 0.17, tint: '#22456f' }); }); graffiti(k, hw - 0.6, 1.2, 0.8, { z: 0.16 }); }, 180);
    k.opening(0, dh / 2, 0, dw, dh);
    return;
  }

  k.hit('brick', () => {
    if (kind === 'W') {
      redBrick(k, k.r(0.6, 0.95)).poly(rect(-hw, 0, hw, h), [], t);
      streaks(k, -hw, hw, h, 1.6, { z: out, density: 0.85 }); footing(k, -hw, hw, 0, 0.7, { z: out });
      graffiti(k, k.r(-0.4, 0.4), 1.35, 4.2, { z: out, big: true });
      k.at(0, 0, 0, () => graffiti(k, 0.3, 1.3, 3.4, { z: out, big: true }), 180);
      return;
    }
    // Parapet below the window, brick with what is left of the render
    redBrick(k, k.r(0.84, 0.98));
    if (kind === 'L') k.poly([[-hw, 0], [hw, 0], [hw, k.r(0.5, 0.95)], ...brokenEdge(k, [hw, 1.15], [-hw, 1.15], 0.6, 0.24, 0.075), [-hw, k.r(0.5, 1.1)]], [], t);
    else {
      k.poly(rect(-hw, 0, hw, SILL - 0.06), [], t);
      k.hit('concrete', () => conc(k, 0.9).box(0, SILL - 0.03, 0.05, w, 0.07, t + 0.16, { bevel: 0.012 }));
      streaks(k, -hw, hw, SILL - 0.06, 0.8, { z: out, density: 0.95 });
      if (k.chance(0.6)) k.hit(null, () => {
        plaster(k, k.r(0.7, 0.95));
        const a = k.r(-hw, -hw * 0.3), b = k.r(hw * 0.2, hw);
        k.poly([[a, 0.02], ...brokenEdge(k, [a, 0.02], [b, 0.02], 0.12, 0.3), [b, 0.02], ...brokenEdge(k, [b, 0.02], [b, SILL - 0.1], 0.3, 0.2), [b, SILL - 0.1], [a, SILL - 0.1], ...brokenEdge(k, [a, SILL - 0.1], [a, 0.02], 0.3, 0.2)], [], 0.02, { z: out + 0.006, back: false });
      });
    }
    // The inside is painted, tags are everywhere where a hand reaches
    k.at(0, 0, 0, () => { k.hit(null, () => { plaster(k, DADO).poly(rect(-hw + 0.01, 0.02, hw - 0.01, kind === 'L' ? 0.42 : SILL - 0.08), [], 0.016, { z: out + 0.004, back: false }); }); if (k.chance(0.5)) graffiti(k, k.r(-1.8, 1.8), 0.45, 0.75, { z: out + 0.012, big: false }); }, 180);
    if (f === 0) { footing(k, -hw, hw, 0, 0.6, { z: out + 0.02, moss: 0.7 }); if (k.chance(0.45)) graffiti(k, k.r(-1.7, 1.7), 0.46, 0.8, { z: out + 0.02, big: false }); }
  });
  if (kind === 'L') return;

  const css = k.pick(FRAME), gh = h - SILL;
  if (kind === 'O') {
    k.opening(0, SILL + gh / 2, 0, w - 0.1, gh);
    // A last bit of the sash hangs in one corner, bent flat against the column
    k.hit(null, () => { k.steel(css, 0.75); for (const s of [-1, 1]) k.box(s * (hw - 0.025), SILL + gh / 2, 0, 0.05, gh, 0.06); k.box(0, h - 0.025, 0, w - 0.1, 0.05, 0.06); });
  } else if (kind === 'S') {
    for (const s of [-1, 1]) glazing(k, s < 0 ? -hw : hw - 1.45, SILL, 1.45, gh, 2, 4, { broken: 0.47, css, wear: 0.65, far: 170 });
    k.hit('metal', () => { k.steel(css, 0.7); k.box(0, h - 0.03, 0, w - 2.9, 0.06, 0.06); });
    k.opening(0, SILL + gh / 2, 0, w - 2.9, gh);
  } else if (kind === 'G') glazing(k, -hw, SILL, w, gh, 7, 4, { broken: 0.42, css, wear: 0.65, far: 170 });
  else if (kind === 'B') k.hit('metal', () => {
    for (let q = 0; q < 6; q++) { const x = -hw + (q + 0.5) * (w / 6); if (q % 3 === 1) k.steel('#6f7f86', 0.6); else { const c = k.r(0.8, 1.05); k.tex('corrugated_iron_02', { variation: 0.7 }, [c, c * 0.3, c * 0.17]); } k.at(x, SILL + gh / 2, 0.06, () => k.poly(rect(-w / 12 - 0.04, -gh / 2, w / 12 + 0.04, gh / 2 - k.r(0, 0.25)), [], 0.02), 0, 0, k.r(-1.2, 1.2)); }
    k.cbox(0, SILL + gh / 2, 0.06, w, gh, 0.06, 'metal');
  });
  if (kind !== 'O' && side !== 'N' && k.chance(0.3)) streaks(k, -hw, hw, h, 0.8, { z: out, density: 0.5, rust: true });
}

/** Mushroom column: octagonal shaft, flared head, drop panel. At holes in the floor above the head is small. */
function column(k: Kit, x: number, z: number, f: number, wide: boolean): void {
  const y0 = Y[f], y1 = Y[f + 1] - SLAB, r = f === 0 ? 0.33 : 0.29, head = wide ? 1.05 : 0.52, a = { crease: 5, a0: TAU / 16, a1: TAU / 16 + TAU } as const;
  k.at(x, 0, z, () => {
    conc(k, k.r(0.84, 0.98));
    k.lathe([[r, y0], [r, y1 - 1.05], [head, y1 - (wide ? 0.2 : 0.35)], [head, y1]], 8, a);
    if (wide) k.box(0, y1 - 0.07, 0, 2.7, 0.14, 2.7, { bevel: 0.02, skip: '+y' });
    k.hit(null, () => { plaster(k, DADO).lathe([[r + 0.012, y0], [r + 0.012, y0 + 1.45]], 8, a); });
    const face = r * Math.cos(Math.PI / 8) + 0.014, side = k.i(0, 3) * 90;
    k.at(0, 0, 0, () => { footing(k, -0.13, 0.13, y0, 0.4, { z: face, moss: 0.15 }); if (k.chance(0.22)) k.detail(90, () => k.decal(k.pick(['tag1', 'tag3', 'tag5', 'danger']), 0, y0 + 1.75, 0.27, 0.27, { z: face + 0.002 })); if (k.chance(0.3)) k.detail(60, () => k.decal('spall0', 0, y0 + k.r(0.4, 2.4), 0.3, 0.5, { z: face + 0.001 })); }, side);
  });
}

/** Torn edge of a slab from a to b (plan coordinates), reaching into the hole on its left, with the bars that held it. */
function tear(k: Kit, a: P2, b: P2, y: number, depth: number): void {
  const e = brokenEdge(k, a, b, depth, 0.45), ux = b[0] - a[0], uz = b[1] - a[1], l = Math.hypot(ux, uz), n: P3 = [-uz / l, 0, ux / l];
  slab(k, [a, ...e, b], [], y, SLAB * 0.92, (q) => concFloor(q, 0.7), (q) => conc(q, 0.86));
  for (let t = 0.05; t < 0.98; t += k.r(0.02, 0.075)) { const s = k.r(-0.45, 0.45); rebar(k, [a[0] + ux * t + n[0] * depth * 0.4, y - k.r(0.06, 0.18), a[1] + uz * t + n[2] * depth * 0.4], [n[0] + (ux / l) * s, k.r(-0.9, 0.1), n[2] + (uz / l) * s], k.r(0.45, 1.15), 1, [0, 0, 0], 0.5); }
}

const hall = prefab({
  id: 'b9_hall', en: 'Factory no. 9, slice', tr: '9 numaralı fabrika, dilim', cat: 'structure', tags: ['bando', 'building', 'ruin'],
  params: [num('part', 'Slice', 'Dilim', 0, 0, NX / 2 - 1), bool('debris', 'Debris', 'Döküntü', true)],
  tex: [...TEX.conc, ...TEX.floor, ...TEX.slab, ...TEX.red, ...TEX.corr, ...TEX.gravel, ...TEX.roofing], models: ['Barrel_01', 'old_tyre'],
  build(k, p) {
    const part = p.n('part'), i0 = part * 2, xa = X(i0) - (part === 0 ? 0.55 : 0), xb = X(i0 + 2) + (i0 + 2 === NX ? 0.55 : 0);
    const mine = (x: number) => x >= X(i0) && x < X(i0 + 2);
    for (let q = 0; q < part * 137; q++) k.rnd();
    k.solid = 'concrete';
    slab(k, plan(xa, -HZ - 0.55, xb, HZ + 0.55), [], Y[0], 0.4, (q) => oldFloor(q, 0.8), (q) => conc(q, 0.8));

    // ── floors and roof
    for (let f = 1; f <= 3; f++) for (let i = i0; i < i0 + 2; i++) for (let j = 0; j < NZ; j++) {
      if (!hasSlab(i, j)) continue;
      const e = 0.42, x0 = X(i) - (i === 0 ? e : 0), x1 = X(i + 1) + (i === NX - 1 ? e : 0), z0 = Z(j) - (j === 0 ? e : 0), z1 = Z(j + 1) + (j === NZ - 1 ? e : 0);
      const holes: P2[][] = [];
      if (i === STAIR.i && j === STAIR.j) holes.push(plan(18.7, -10.45, 23.25, -7.55));
      for (const h of PUNCHED) if (h.f === f && h.x > X(i) && h.x < X(i + 1) && h.z > Z(j) && h.z < Z(j + 1)) {
        const loop = jagged(k, h.x, h.z, h.r * 1.12, h.r * 1.12, 18, 0.2);
        holes.push(loop);
        k.opening(h.x, Y[f] - SLAB / 2, h.z, h.r * 1.8, h.r * 1.8, 0, -90);
        for (let q = 0; q < 6; q++) { const a = (q / 6) * TAU + k.r(0, 0.6); rebar(k, [h.x + Math.cos(a) * h.r * 0.98, Y[f] - 0.12, h.z + Math.sin(a) * h.r * 0.98], [-Math.cos(a), -0.5, -Math.sin(a)], 0.65, 3, [-Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5], 0.5); }
        rubble(k, h.x + 0.4, Y[f - 1], h.z - 0.3, 1.5, 0.42, { n: 24 });
      }
      slab(k, plan(x0, z0, x1, z1), holes, Y[f], SLAB, f === 3 ? (q) => tar(q, 0.85) : (q) => oldFloor(q, 0.82), (q) => conc(q, 0.94));
    }
    // Upstand around the light well
    for (const s of [-1, 1]) for (let f = 1; f <= 3; f++) {
      const h = f === 3 ? 0.55 : 0.16;
      for (const i of [5, 6]) if (mine(X(i))) conc(k, 0.9).box(X(i) + 3, Y[f] + h / 2, s * 6.1, BAY + 0.2, h, 0.2, { bevel: 0.015, skip: '-y' });
      if (mine(s * 6)) conc(k, 0.9).box(s * 6.1, Y[f] + h / 2, 0, 0.2, h, 12, { bevel: 0.015, skip: '-y-z+z' });
    }
    if (mine(-6)) railing(k, [[-6.1, Y[1] + 0.16, -6.1], [-0.1, Y[1] + 0.16, -6.1]], { css: '#b08a2c', wear: 0.7, toe: false });
    if (mine(6)) { railing(k, [[6.1, Y[1] + 0.16, -6.1], [6.1, Y[1] + 0.16, -0.4]], { css: '#b08a2c', wear: 0.7, toe: false }); railing(k, [[6.1, Y[2] + 0.16, 1], [6.1, Y[2] + 0.16, 6]], { css: '#b08a2c', wear: 0.75, toe: false }); }

    // ── frame
    for (let i = i0; i <= i0 + 2; i++) {
      if (i === i0 + 2 && i < NX) break;
      for (let j = 0; j <= NZ; j++) for (let f = 0; f < 3; f++) {
        const edge = i === 0 || i === NX || j === 0 || j === NZ;
        if (i === 6 && j === 2) continue;
        if (i === 2 && j >= 3) {
          // Torn off at knee height, the bars bent over
          if (f === 0) { const h = j === 3 ? 0.7 : 1.35; conc(k, 0.88).box(X(i), Y[0] + h / 2, Z(j), COL, h, COL, { bevel: 0.03 }); for (let q = 0; q < 2; q++) rebar(k, [X(i), Y[0] + h - 0.1, Z(j) + (q - 0.5) * 0.3], [0.3, 0.9, -0.2], 1.3, 4, [0.36, 0, 0], 0.6); }
          continue;
        }
        if (!edge) { column(k, X(i), Z(j), f, hasSlab(i, j) && hasSlab(i - 1, j) && hasSlab(i, j - 1) && hasSlab(i - 1, j - 1)); continue; }
        conc(k, k.r(0.86, 1)).post(X(i), Y[f], Z(j), COL, Y[f + 1] - Y[f] - SLAB, COL, { bevel: 0.02, skip: '+y-y' });
      }
    }

    // ── facades
    const draw = (side: Side, i: number, x: number, z: number, yaw: number) => { for (let f = 0; f < 3; f++) k.at(x, Y[f], z, () => facadeBay(k, FACADE[side][f][i] as Bay, f, side), yaw); };
    for (let i = i0; i < i0 + 2; i++) { draw('S', i, X(i) + 3, HZ + 0.1, 0); draw('N', i, X(i) + 3, -HZ - 0.1, 180); }
    if (part === 0) for (let j = 0; j < NZ; j++) draw('W', j, -HX - 0.1, Z(j) + 3, -90);
    if (i0 + 2 === NX) for (let j = 0; j < NZ; j++) draw('E', j, HX + 0.1, Z(j) + 3, 90);
    // Dirt that runs over the slab edges
    for (let f = 1; f <= 3; f++) for (const s of [1, -1]) for (let i = i0; i < i0 + 2; i++) {
      if (s > 0 && (i === 1 || i === 2 || i === 10)) continue;
      k.at(X(i) + 3, 0, s * HZ, () => streaks(k, -3, 3, Y[f], SLAB + 0.5, { z: 0.42, density: 1, alpha: 0.95 }), s > 0 ? 0 : 180);
    }

    // ── parapet on the roof, gone where the corner fell
    const wallTop = (a: P2, b: P2, gap: boolean) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = -Math.atan2(b[1] - a[1], b[0] - a[0]) / DEG;
      k.at((a[0] + b[0]) / 2, Y[3], (a[1] + b[1]) / 2, () => {
        conc(k, 0.9);
        if (gap) k.poly([[-l / 2, 0], [l / 2, 0], [l / 2, 0.75], ...brokenEdge(k, [l / 2, 0.75], [-l / 2, 0.75], 0.62, 0.3), [-l / 2, k.r(0.1, 0.6)]], [], 0.18);
        else { k.poly(rect(-l / 2, 0, l / 2, 0.75), [], 0.18, { bevel: 0.015 }); streaks(k, -l / 2, l / 2, 0.75, 0.7, { z: 0.09, density: 0.95 }); }
      }, yaw);
    };
    for (let i = i0; i < i0 + 2; i++) {
      if (i !== 1 && i !== 2 && i !== 10) wallTop([X(i), HZ + 0.3], [X(i + 1), HZ + 0.3], i === 0 || i === 3 || k.chance(0.15));
      wallTop([X(i + 1), -HZ - 0.3], [X(i), -HZ - 0.3], k.chance(0.25));
    }
    if (part === 0) { wallTop([-HX - 0.3, -HZ], [-HX - 0.3, 0], false); wallTop([-HX - 0.3, 0], [-HX - 0.3, HZ], true); }
    if (i0 + 2 === NX) wallTop([HX + 0.3, HZ], [HX + 0.3, -HZ], false);

    // ── the collapse: two floors fell like a book, the lower one is a ramp, the upper one hangs in its bars
    if (part === 0) {
      for (let f = 1; f <= 3; f++) { tear(k, [-30, 12], [-30, 0], Y[f], f === 3 ? 0.9 : 0.5); tear(k, [-30, 0], [-24, 0], Y[f], 0.9); }
      k.at(-30.05, Y[1] - 0.03, 6, () => {
        const L = 10.7, o: P2[] = [[0, -5.7], ...brokenEdge(k, [0, -5.7], [L, -5.3], 0.45, 0.5), [L, -5.3], ...brokenEdge(k, [L, -5.3], [L - 0.4, 5.2], 0.7, 0.5), [L - 0.4, 5.2], ...brokenEdge(k, [L - 0.4, 5.2], [0, 5.6], 0.6, 0.5), [0, 5.6]];
        slab(k, o, [], 0, 0.24, (q) => concFloor(q, 0.7), (q) => conc(q, 0.86));
        for (let q = 0; q < 5; q++) rebar(k, [k.r(2, 9), -0.1, 5.1], [0, 0.1, 1], 0.9, 5, [1.4, 0, 0], 0.7);
        k.detail(150, () => { for (let q = 0; q < 5; q++) k.floor(k.pick(['stain0', 'crack0', 'spall1']), k.r(1.5, 9), 0, k.r(-4, 4), k.r(1.5, 2.8), k.r(1.5, 2.8), k.r(0, 360), 0.75); });
      }, 0, 0, -23.6);
      rubble(k, -20.6, 0.05, 6.4, 2.6, 0.75, { n: 60 });
    }
    if (part === 1) {
      for (let f = 1; f <= 3; f++) { tear(k, [-18, 0], [-18, 12], Y[f], f === 2 ? 0.4 : 0.9); tear(k, [-24, 0], [-18, 0], Y[f], 0.9); }
      k.at(-17.95, Y[2] - 0.03, 6, () => {
        const L = -7, o: P2[] = [[0, 4.6], ...brokenEdge(k, [0, 4.6], [L + 0.8, 4.2], 0.4, 0.5), [L + 0.8, 4.2], ...brokenEdge(k, [L + 0.8, 4.2], [L, -4.9], 0.9, 0.5), [L, -4.9], ...brokenEdge(k, [L, -4.9], [0, -5.4], 0.5, 0.5), [0, -5.4]];
        slab(k, o, [], 0, 0.24, (q) => concFloor(q, 0.7), (q) => conc(q, 0.86));
        for (let q = 0; q < 4; q++) rebar(k, [L + 0.5, -0.1, k.r(-4, 3.5)], [-0.9, -0.35, 0], 1.4, 6, [0, 0, 1.5], 0.9);
      }, 0, 0, 30);
      rubble(k, -17.4, Y[0], 9.9, 1.1, 0.5, { n: 26 });
    }

    // ── light well: footbridge, what is left of the glass roof, and the rest of it on the ground
    if (part === 3) {
      catwalk(k, [3.4, Y[1] + 0.12, -6.1], [3.4, Y[1] + 0.12, 6.1], 1.3, { css: '#6d5a48', wear: 0.75, rails: 'left', railCss: '#b08a2c' });
      k.hit('metal', () => { k.steel('#6d5a48', 0.8); for (const s of [-0.5, 0.5]) k.ibeam([3.4 + s, Y[1] - 0.18, -6], [3.4 + s, Y[1] - 0.18, 6], 0.24, 0.12); });
      const y = Y[3] + 0.55, rib = (z: number) => { k.steel('#7a6a5c', 0.8); k.ibeam([-6.1, y, z], [0, y + 2.3, z], 0.2, 0.1); k.ibeam([0, y + 2.3, z], [6.1, y, z], 0.2, 0.1); k.beam([-3.05, y + 1.15, z], [3.05, y + 1.15, z], 0.06); };
      k.hit('metal', () => {
        for (const z of [-6, -4.1, -2.2]) rib(z);
        for (const s of [-1, 1]) for (let q = 0; q <= 4; q++) k.beam([s * 6.1 * (1 - q / 4), y + 2.3 * (q / 4) + 0.1, -6.2], [s * 6.1 * (1 - q / 4), y + 2.3 * (q / 4) + 0.1, q === 2 ? -1.2 : -2.1], 0.05, 0.07);
      });
      k.near(260);
      for (const s of [-1, 1]) for (let q = 0; q < 4; q++) for (let g = 0; g < 4; g++) {
        if (k.chance(0.42)) continue;
        const xq = (t: number) => s * 6.1 * (1 - t / 4), yq = (t: number) => y + 2.3 * (t / 4) + 0.15, z0 = -6.1 + g * 0.96, z1 = z0 + 0.9;
        k.use(k.s.glass); k.hit('glass', () => k.quad([xq(q), yq(q), z1], [xq(q + 1), yq(q + 1), z1], [xq(q + 1), yq(q + 1), z0], [xq(q), yq(q), z0], { uv: [[0, 0], [1, 0], [1, 1], [0, 1]], back: true }));
      }
      k.all();
      k.hit('metal', () => { k.steel('#7a6a5c', 0.9); k.ibeam([-4.7, 0.3, 3.6], [-0.7, 1.5, 5.2], 0.2, 0.1); k.ibeam([-4.8, 0.28, 5], [-0.6, 0.3, 1.4], 0.2, 0.1); });
    }
    if (part === 2) {
      rubble(k, -2.6, Y[0], 3.6, 1.9, 0.5, { n: 40 });
      puddle(k, -1.5, Y[0], -1.5, 6, 4.5);
    }

    // ── partitions with doorways
    const partition = (x: number, f: number, j: number, kind: 'full' | 'door' | 'broken' | 'hatch') => { if (mine(x)) k.at(x, Y[f], Z(j) + 3, () => k.hit('brick', () => {
      const hw = 2.72, h = Y[f + 1] - Y[f] - SLAB;
      plaster(k, k.r(0.74, 0.95));
      if (kind === 'broken') k.poly([[-hw, 0], [hw, 0], [hw, 0.35], ...brokenEdge(k, [hw, 0.35], [-hw + 1.2, h], 0.8, 0.24, 0.2), [-hw + 1.2, h], [-hw, h]], [], 0.16);
      else k.poly(rect(-hw, 0, hw, h), kind === 'door' ? [rect(-1.75, 0, 1.75, 3.05)] : kind === 'hatch' ? [rect(-1.5, 1.1, 1.5, 2.9)] : [], 0.16);
      for (const s of [0, 180]) k.at(0, 0, 0, () => {
        k.hit(null, () => { const d = plaster(k, DADO); if (kind === 'full') d.poly(rect(-hw, 0.02, hw, 1.4), [], 0.014, { z: 0.09, back: false }); else if (kind === 'door') for (const q of [-1, 1]) d.poly(rect(q < 0 ? -hw : 1.77, 0.02, q < 0 ? -1.77 : hw, 1.4), [], 0.014, { z: 0.09, back: false }); });
        if (kind === 'full') graffiti(k, k.r(-0.4, 0.4), 1.5, 4, { z: 0.1, big: true }); else if (kind === 'door') graffiti(k, -2.25, 1.3, 0.8, { z: 0.1 });
        footing(k, -hw, kind === 'door' ? -1.75 : hw, 0, 0.5, { z: 0.1, moss: 0.1 });
      }, s);
      if (kind === 'door') k.opening(0, 1.52, 0, 3.5, 3.05);
      if (kind === 'hatch') k.opening(0, 2, 0, 3, 1.8);
    }), 90); };
    partition(12, 0, 0, 'full'); partition(12, 0, 1, 'door'); partition(12, 0, 3, 'full');
    partition(18, 1, 0, 'hatch'); partition(18, 1, 1, 'full'); partition(18, 1, 3, 'broken');
    partition(-12, 2, 0, 'full'); partition(-12, 2, 1, 'door'); partition(-12, 2, 2, 'broken');
    partition(24, 2, 3, 'full'); partition(-18, 1, 0, 'full'); partition(-18, 1, 1, 'broken');

    // ── stairs
    if (mine(X(STAIR.i))) {
      const x0 = 18.8, run = 2.9, sz = -9;
      for (let f = 0; f < 3; f++) {
        const y = Y[f], h = (Y[f + 1] - Y[f]) / 2;
        conc(k, 0.9); concStair(k, x0, y, sz + 0.72, run, h, 1.32); concStair(k, x0 + run, y + h, sz - 0.72, run, h, 1.32, -1);
        k.box(x0 + run + 0.72, y + h - 0.09, sz, 1.46, 0.18, 2.86, { bevel: 0.01 });
        railing(k, [[x0 + 0.1, y + 0.1, sz + 0.1], [x0 + run, y + h, sz + 0.1]], { toe: false, css: '#5b6a66', wear: 0.7, h: 0.95 });
        if (f !== 1) railing(k, [[x0 + run, y + h, sz - 0.1], [x0 + 0.1, Y[f + 1], sz - 0.1]], { toe: false, css: '#5b6a66', wear: 0.7, h: 0.95 });
      }
      k.at(x0 + run / 2 + 0.7, Y[3], sz, () => {
        const w = 5.4, d = 3.5, h = 2.6;
        for (const [q, yaw, len] of [[d / 2, 0, w], [d / 2, 180, w], [w / 2, 90, d]] as const) k.at(0, 0, 0, () => { redBrick(k, 0.88).poly(rect(-len / 2, 0, len / 2, h), [], 0.2, { z: q - 0.1 }); streaks(k, -len / 2, len / 2, h, 1.2, { z: q, density: 0.8 }); graffiti(k, 0, 1.2, 2.6, { z: q, big: true }); }, yaw);
        slab(k, plan(-w / 2 - 0.25, -d / 2 - 0.25, w / 2 + 0.25, d / 2 + 0.25), [], h + 0.18, 0.18, (q) => roofing(q, 0.8), (q) => conc(q, 0.9));
      });
    }

    // ── services: a spiral duct below the first floor, pipes, tubes that lost their light, torn cables
    const duct = (x0: number, x1: number, y: number, z: number, y2 = y) => { k.hit('metal', () => { k.metal('#a4a8a6', 0.32).tube([[x0, y, z], [x1, y2, z]], 0.3, 14, { caps: true }); }); k.detail(90, () => { k.metal('#8f9492', 0.4); for (let x = x0 + 0.8; x < x1; x += 1.6) { const yy = lerp(y, y2, (x - x0) / (x1 - x0)); k.cyl([x - 0.02, yy, z], [x + 0.02, yy, z], 0.32, 0.32, 14, { caps: true }); } }); };
    const seg = (x0: number, x1: number): [number, number] | null => { const a = Math.max(x0, X(i0)), b = Math.min(x1, X(i0 + 2)); return b - a > 0.5 ? [a, b] : null; };
    const s0 = seg(-10, 22); if (s0) duct(s0[0], s0[1], Y[1] - SLAB - 0.62, -10.6);
    const s1 = seg(12, 30); if (s1) duct(s1[0], s1[1], Y[2] - SLAB - 0.6, 9.2);
    if (mine(6)) duct(6.6, 11.8, Y[2] - SLAB - 0.6, 9.2, Y[1] + 0.32);
    for (let f = 0; f < 3; f++) for (let i = i0; i < i0 + 2; i++) for (const j of [1, 3]) if (hasSlab(i, j) && k.chance(0.5)) batten(k, X(i) + 3, Y[f + 1] - SLAB - 0.02, Z(j) + 3, false, 1.5);
    k.detail(60, () => {
      k.matte('#26231f', 0.2);
      for (let q = 0; q < 12; q++) {
        const f = k.i(0, 2), i = k.i(i0, i0 + 1), j = k.i(0, 3);
        if (!hasSlab(i, j)) continue;
        const x = X(i) + k.r(1.2, 4.8), z = Z(j) + k.r(1.2, 4.8), y = Y[f + 1] - SLAB, l = k.r(0.35, 1.1), a = k.r(0, TAU), c = Math.cos(a), s = Math.sin(a);
        // Clipped to the ceiling, then a curl that hangs down from the last clip
        k.tube(rounded([[x + c * 1.6, y - 0.012, z + s * 1.6], [x, y - 0.012, z], [x - c * 0.06, y - l * 0.55, z - s * 0.06], [x - c * k.r(-0.1, 0.25), y - l, z + k.r(-0.12, 0.12)]], 0.22, 4), 0.006, 4);
      }
    });
    // Enamel shades over the machines
    k.hit(null, () => { k.near(130); for (let f = 0; f < 2; f++) for (const z of [-8.8, 8.8]) for (let i = i0; i < i0 + 2; i++) {
      if (!hasSlab(i, z < 0 ? 0 : 3) || (i === STAIR.i && z < 0) || k.chance(0.35)) continue;
      const y = Y[f + 1] - SLAB, l = 0.75;
      k.at(X(i) + 3, y, z, () => { k.matte('#1d1c1b', 0.2).cyl([0, 0, 0], [0, -l, 0], 0.008, 0.008, 4); k.steel('#2f5144', 0.45).lathe([[0.05, -l - 0.02], [0.09, -l - 0.1], [0.3, -l - 0.24], [0.31, -l - 0.27]], 14); k.matte('#cfcabb', 0.2).lathe([[0.3, -l - 0.262], [0.05, -l - 0.09]], 14); }, k.r(0, 360), k.r(-9, 9), k.r(-6, 6));
    } k.all(); });
    for (const s of [-1, 1]) if (part % 2 === (s > 0 ? 1 : 0)) k.hit(null, () => { const x = X(i0 + (s > 0 && part === 1 ? 2 : 0)) + 0.4, z = s * (HZ + 0.32); pipe(k, [[x, Y[3] - 0.4, z], [x, 0.4, z]], 0.055, { css: '#8b8f8a', wear: 0.6, flange: 4 }); });

    // ── roof: vents, stains, moss
    for (const [x, z] of [[-33, -8.5], [-15, -8], [-9.5, 8.6], [9, -8.6], [16, 8.8], [33.2, 3.4], [33.4, -7]] as const) if (mine(x)) { conc(k, 0.85).box(x, Y[3] + 0.4, z, 0.85, 0.8, 0.85, { bevel: 0.03 }); k.box(x, Y[3] + 0.92, z, 1.15, 0.08, 1.15, { bevel: 0.02 }); k.at(x, Y[3] + 0.4, z, () => { streaks(k, -0.42, 0.42, 0.4, 0.6, { z: 0.425, density: 1 }); }); }
    k.detail(160, () => { for (let q = 0; q < 12; q++) { const x = k.r(X(i0) + 0.8, X(i0 + 2) - 0.8), z = k.r(-10.5, 10.5); if (!hasSlab(Math.floor((x + HX) / BAY), Math.floor((z + HZ) / BAY))) continue; k.floor(k.chance(0.5) ? 'stain0' : 'moss', x, Y[3], z, k.r(2, 5), k.r(1, 2.4), k.r(0, 360), 0.85); } });

    if (!p.b('debris')) return;
    // ── what sixty years of work and twenty of vandals left on the floors
    k.hit(null, () => { for (let q = 0; q < 30; q++) {
      const f = k.i(0, 2), x = k.r(X(i0) + 0.6, X(i0 + 2) - 0.6), z = k.r(-HZ + 0.6, HZ - 0.6);
      if (f > 0 && !hasSlab(Math.floor((x + HX) / BAY), Math.floor((z + HZ) / BAY))) continue;
      k.near(65);
      if (k.chance(0.5)) { redBrick(k, 0.8); for (let n = 0; n < 5; n++) k.chunk(x + k.r(-0.6, 0.6), Y[f] + 0.035, z + k.r(-0.6, 0.6), 0.24, 0.07, 0.11, 0.15); }
      else { conc(k, 0.85); for (let n = 0; n < 5; n++) { const s = k.r(0.06, 0.28); k.chunk(x + k.r(-0.8, 0.8), Y[f] + s * 0.2, z + k.r(-0.8, 0.8), s, s * 0.5, s, 0.4); } }
      k.all();
    } });
    k.detail(120, () => { for (let q = 0; q < 14; q++) { const f = k.i(0, 2), x = k.r(X(i0) + 1, X(i0 + 2) - 1), z = k.r(-HZ + 1, HZ - 1); if (f > 0 && !hasSlab(Math.floor((x + HX) / BAY), Math.floor((z + HZ) / BAY))) continue; k.floor(k.pick(['stain0', 'stain0', 'soot', 'tyre']), x, Y[f], z, k.r(1, 3), k.r(1, 2.6), k.r(0, 360), 0.6); } });
    // Machine beds along the north side of the ground floor
    for (const [x, z, w] of [[-14.8, -8.8, 3], [-8.6, -8.8, 2.4], [8.8, -8.9, 2.6], [27.4, -8.9, 3.2], [33, 8.6, 2.2]] as const) if (mine(x)) {
      conc(k, 0.82).box(x, Y[0] + 0.24, z, w, 0.48, 1.3, { bevel: 0.03, skip: '-y' });
      k.detail(60, () => { k.rust(1); for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl([x + a * (w / 2 - 0.2), Y[0] + 0.48, z + b * 0.45], [x + a * (w / 2 - 0.2), Y[0] + 0.6, z + b * 0.45], 0.018, 0.018, 6, { capB: true }); });
      footing(k, x - w / 2, x + w / 2, Y[0], 0.4, { z: z + 0.65, moss: 0.3 });
    }
    for (let q = 0; q < 5; q++) { const f = k.i(0, 1), j = k.pick([0, 3]), i = k.i(i0, i0 + 1); if (f > 0 && !hasSlab(i, j) || (i === STAIR.i && j === 0) || i === 10 || (i > 0 && i < 4 && j === 3) || 'DT'.includes(FACADE[j ? 'S' : 'N'][f][i])) continue; k.model(k.pick(['Barrel_01', 'old_tyre', 'old_tyre']), X(i) + k.r(1.2, 4.8), Y[f], j ? HZ - k.r(0.8, 1.6) : -HZ + k.r(0.8, 1.6), k.r(0, 360), 1, { far: 90 }); }
  },
});

// ───────────────────────────── Lift tower

const tower = prefab({
  id: 'b9_tower', en: 'Lift tower with the nine', tr: 'Dokuz yazılı asansör kulesi', cat: 'structure', tags: ['bando', 'building', 'dive', 'landmark'], params: [seed(3)],
  tex: [...TEX.conc, ...TEX.slab, ...TEX.floor, ...TEX.gravel], 
  build(k) {
    const { x: cx, z0, z1, half: h, wall: t, top, door: [dw, dh] } = TOWER, cz = (z0 + z1) / 2, W = h * 2 + t * 2;
    k.solid = 'concrete';
    const slit = (y: number): P2[] => rect(-0.28, y, 0.28, y + 1.5);
    const wall = (s: number) => concSlab(k, s);
    slab(k, plan(cx - W / 2 - 0.2, z0 - 0.1, cx + W / 2 + 0.2, z1 + t + 0.2), [], Y[0], 0.4, (q) => concFloor(q, 0.65), (q) => conc(q, 0.8));
    // South: gate at the foot, the nine above
    k.at(cx, 0, z1 + t / 2, () => {
      wall(0.96).poly(rect(-W / 2, 0, W / 2, top), [rect(-dw / 2, 0.1, dw / 2, dh + 0.15)], t);
      conc(k, 0.72).box(0, dh + 0.3, 0.05, dw + 0.5, 0.26, t + 0.2, { bevel: 0.02 });
      nine(k, 0, 8.6, 4.1, 8.4, t / 2 + 0.02);
      streaks(k, -W / 2, W / 2, top, 5, { z: t / 2 + 0.03, density: 1 }); streaks(k, -W / 2, W / 2, top - 4, 6, { z: t / 2 + 0.032, density: 0.6 });
      streaks(k, -dw / 2, dw / 2, dh + 0.2, 0.3, { z: t / 2 + 0.12, rust: true }); footing(k, -W / 2, -dw / 2, 0, 1.1, { z: t / 2, moss: 0.9 }); footing(k, dw / 2, W / 2, 0, 1.1, { z: t / 2, moss: 0.9 });
      graffiti(k, -2.1, 1.35, 0.9, { z: t / 2 }); graffiti(k, 2.12, 1.55, 0.85, { z: t / 2 }); graffiti(k, 0.2, 5.6, 4.4, { z: t / 2, big: true });
      k.detail(220, () => { for (let i = 0; i < 6; i++) k.decal(k.pick(['spall0', 'spall1', 'crack0']), k.r(-2.2, 2.2), k.r(4, top - 1), k.r(0.6, 1.4), k.r(0.8, 1.8), { z: t / 2 + 0.028, rot: k.r(-20, 20) }); });
      k.opening(0, dh / 2 + 0.13, 0, dw, dh);
    });
    for (const s of [-1, 1]) k.at(cx + s * (h + t / 2), 0, cz, () => {
      const l = z1 - z0;
      wall(0.9).poly(rect(-l / 2, 0, l / 2, top), [slit(5.6), slit(9.8), slit(14)], t);
      streaks(k, -l / 2, l / 2, top, 5.5, { z: t / 2, density: 1 }); footing(k, -l / 2, l / 2, 0, 1.2, { z: t / 2, moss: 0.9 }); graffiti(k, 0.2, 1.7, 3.8, { z: t / 2, big: true });
      if (s > 0) { ladder(k, l / 2 - 0.7, 3.2, top, t / 2 + 0.2, { cage: true, wear: 0.7, far: 150 }); }
    }, s * 90);
    // North side: open to the floors below, a door to the roof above
    k.at(cx, 0, z0 + t / 2, () => { wall(0.88).poly(rect(-W / 2, Y[3] - 0.25, W / 2, top), [rect(-dw / 2, Y[3], dw / 2, Y[3] + 2.9)], t); k.at(0, 0, 0, () => { graffiti(k, 0, 17.6, 3.4, { z: t / 2, big: true }); streaks(k, -W / 2, W / 2, top, 2.6, { z: t / 2, density: 0.9 }); }, 180); k.opening(0, Y[3] + 1.45, 0, dw, 2.9); });
    // Coping, hoisting beam, guide rails
    conc(k, 0.86);
    for (const [x, z, a, b] of [[cx, z1 + t / 2, W + 0.24, t + 0.24], [cx, z0 + t / 2, W + 0.24, t + 0.24], [cx - h - t / 2, cz, t + 0.24, z1 - z0], [cx + h + t / 2, cz, t + 0.24, z1 - z0]] as const) k.box(x, top + 0.08, z, a, 0.16, b, { bevel: 0.02 });
    k.hit('metal', () => { k.steel('#6b5a4a', 0.85); k.ibeam([cx - h, top - 0.35, z1 - 0.45], [cx + h, top - 0.35, z1 - 0.45], 0.32, 0.18); for (const s of [-1, 1]) k.ibeam([cx + s * (h - 0.07), Y[0], cz + 1.6], [cx + s * (h - 0.07), top - 0.5, cz + 1.6], 0.12, 0.1, [1, 0, 0]); });
    k.hit(null, () => { k.matte('#2a2725', 0.4); k.tube([[cx - 1.7, top - 0.5, z1 - 0.45], [cx - 1.72, 9, z1 - 0.4], [cx - 1.5, 5.5, z1 - 0.3]], 0.014, 4); });
    k.opening(cx, top, cz, h * 1.9, h * 1.9, 0, -90);
    rubble(k, cx - 1.7, Y[0], z1 - 0.7, 0.75, 0.3, { n: 14 });
    puddle(k, cx + 0.4, Y[0], cz, 3, 3);
  },
});

/** Painted number, flaking. Ring and tail are one stroke of constant width. */
function nine(k: Kit, x: number, y: number, w: number, h: number, z: number): void {
  const b = w * 0.24, rx = w / 2, ry = h * 0.3, cy = y + h - ry, n = 28;
  k.hit(null, () => {
    k.tex('concrete_slab_wall', { variation: 0.9, overlay: { texture: 'damaged_concrete_floor', amount: 0.3, scale: 2.3 } }, OXIDE);
    const ring = (a: number, c: number) => Array.from({ length: n }, (_, i): P2 => [x + Math.cos((i / n) * TAU) * a, cy + Math.sin((i / n) * TAU) * c]);
    const o = { z, back: false, side: false } as const;
    k.poly(ring(rx, ry), [ring(rx - b, ry - b)], 0, o);
    // Tail: down from the right side of the ring, then around to the left
    const out: P2[] = [[x + rx, cy]], inn: P2[] = [[x + rx - b, cy]], by = y + ry * 0.8;
    for (let i = 0; i <= 12; i++) { const a = -(i / 12) * Math.PI * 0.86; out.push([x + Math.cos(a) * rx, by + Math.sin(a) * ry * 0.8]); inn.push([x + Math.cos(a) * (rx - b), by + Math.sin(a) * (ry * 0.8 - b)]); }
    k.poly([...out, ...inn.reverse()], [], 0, { ...o, z: z + 0.001 });
  });
}

// ───────────────────────────── Letters

/** Strokes on a 0..1 grid, y up. */
const GLYPH: Record<string, P2[][]> = {
  F: [[[0, 0], [0, 1]], [[0, 0.93], [1, 0.93]], [[0, 0.52], [0.8, 0.52]]],
  A: [[[0.02, 0], [0.5, 0.96]], [[0.98, 0], [0.5, 0.96]], [[0.22, 0.34], [0.78, 0.34]]],
  B: [[[0, 0], [0, 1]], [[0, 0.93], [0.68, 0.93], [0.9, 0.8], [0.9, 0.66], [0.68, 0.53], [0, 0.53]], [[0.68, 0.53], [1, 0.4], [1, 0.2], [0.75, 0.07], [0, 0.07]]],
  R: [[[0, 0], [0, 1]], [[0, 0.93], [0.7, 0.93], [0.95, 0.8], [0.95, 0.62], [0.7, 0.48], [0, 0.48]], [[0.45, 0.48], [0.98, 0]]],
  İ: [[[0.5, 0], [0.5, 0.82]], [[0.5, 0.98], [0.5, 1.12]]],
  K: [[[0, 0], [0, 1]], [[0.95, 1], [0.06, 0.42]], [[0.36, 0.6], [1, 0]]],
};
function letter(k: Kit, ch: string, w: number, h: number): void {
  const s = 0.4;
  k.steel('#8c2f27', 0.62);
  k.hit('metal', () => { for (const g of GLYPH[ch] ?? []) for (let i = 0; i + 1 < g.length; i++) { const p = (q: P2): P3 => [s / 2 + q[0] * (w - s), q[1] * h, 0]; k.beam(p(g[i]), p(g[i + 1]), s, 0.24, { up: [0, 0, 1], bevel: 0.012 }); } });
}
const roofSign = prefab({
  id: 'b9_sign', en: 'Roof letters', tr: 'Çatı harfleri', cat: 'structure', tags: ['bando', 'landmark', 'gap'], params: [seed(5)],
  build(k) {
    const { x: x0, z, y, w, h, step, word } = SIGN, roof = Y[3];
    k.solid = 'metal';
    const n = word.length, gap = word.indexOf('_'), xi = (i: number) => x0 + i * step;
    const rail = (a: number, b: number, yy: number) => k.steel('#5b5650', 0.8).ibeam([a, yy, z - 0.28], [b, yy, z - 0.28], 0.2, 0.12);
    rail(x0 - 0.3, xi(n - 1) + w + 0.3, y - 0.1);
    rail(x0 - 0.3, xi(gap - 1) + w + 0.15, y + h * 0.66); rail(xi(gap + 1) + 0.35, xi(n - 1) + w + 0.3, y + h * 0.66);
    for (let i = 0; i < n; i++) for (const s of [0.25, w - 0.25]) {
      if (i === gap) { if (s < 1) for (const q of [0.3, w - 0.3]) k.steel('#5b5650', 0.8).beam([xi(i) + q, roof, z - 0.28], [xi(i) + q, y, z - 0.28], 0.1, 0.1); continue; }
      k.steel('#5b5650', 0.8).beam([xi(i) + s, roof, z - 0.28], [xi(i) + s, y + h * 0.7, z - 0.28], 0.1, 0.1);
      k.beam([xi(i) + s, roof, z - 2.2], [xi(i) + s, y + h * 0.6, z - 0.3], 0.07, 0.07);
      k.hit('concrete', () => conc(k, 0.85).box(xi(i) + s, roof + 0.12, z - 2.2, 0.5, 0.24, 0.5, { bevel: 0.02 }));
    }
    [...word].forEach((ch, i) => { if (i !== gap) k.at(xi(i), y, z, () => letter(k, ch, w, h), 0, 0, ch === 'K' ? -4 : k.r(-0.6, 0.6)); });
    k.opening(xi(gap) + w / 2, y + h / 2 + 0.1, z, step + 0.5, h);
  },
});
const fallen = prefab({
  id: 'b9_letter', en: 'Fallen letter R', tr: 'Düşen R harfi', cat: 'prop', tags: ['bando'], params: [seed(2)],
  build(k) { k.solid = 'metal'; k.at(-SIGN.w / 2, 0, 0, () => letter(k, 'R', SIGN.w, SIGN.h)); },
});

// ───────────────────────────── Chimney

// ───────────────────────────── The extension that never got walls

const annex = prefab({
  id: 'b9_annex', en: 'Unfinished extension', tr: 'Yarım kalmış ek bina', cat: 'structure', tags: ['bando', 'building', 'ruin'], params: [seed(6)],
  tex: [...TEX.conc, ...TEX.floor, ...TEX.red, ...TEX.gravel],
  build(k) {
    const nx = 3, nz = 2, x = (i: number) => (i - nx / 2) * BAY, z = (j: number) => (j - nz / 2) * BAY, lv = [0.12, 3.9, 7.7], e = 0.35;
    k.solid = 'concrete';
    slab(k, plan(x(0) - 0.5, z(0) - 0.5, x(nx) + 0.5, z(nz) + 0.5), [], lv[0], 0.4, (q) => oldFloor(q, 0.76), (q) => conc(q, 0.8));
    for (let f = 1; f <= 2; f++) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      // The upper deck was poured on two bays only, one bay below stayed open for a crane
      if ((f === 1 && i === 1 && j === 0) || (f === 2 && i === 2)) continue;
      const open = f === 2 && i === 1, x1 = x(i + 1) + (i === nx - 1 ? e : 0), z0 = z(j) - (j === 0 ? e : 0), z1 = z(j + 1) + (j === nz - 1 ? e : 0);
      slab(k, plan(x(i) - (i === 0 ? e : 0), z0, x1, z1), [], lv[f], 0.22, (q) => oldFloor(q, 0.8), (q) => conc(q, 0.92));
      if (open) for (let q = 0; q < 14; q++) rebar(k, [x1 - 0.05, lv[f] - 0.11, z0 + 0.3 + q * 0.42], [1, k.r(-0.12, 0.06), k.r(-0.08, 0.08)], 1.1, 1, [0, 0, 0], 0.4);
      if (f === 1 || !open) k.at(0, 0, 0, () => streaks(k, x(i), x(i + 1), lv[f], 0.7, { z: z(nz) + e + 0.005, density: 0.8 }));
    }
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) for (let f = 0; f < 2; f++) {
      const y1 = f === 1 && i === nx ? lv[1] + 1.1 : lv[f + 1] - 0.22;
      conc(k, k.r(0.84, 1)).post(x(i), lv[f], z(j), 0.42, y1 - lv[f], 0.42, { bevel: 0.02, skip: '-y' });
      if (f === 1 && i === nx) for (let q = 0; q < 4; q++) rebar(k, [x(i) + (q % 2 ? 0.14 : -0.14), y1 - 0.05, z(j) + (q > 1 ? 0.14 : -0.14)], [k.r(-0.15, 0.15), 1, k.r(-0.15, 0.15)], 1.2, 1, [0, 0, 0], 0);
    }
    const infill = (px: number, y: number, pz: number, yaw: number, h: number, broken: boolean) => k.at(px, y, pz, () => k.hit('brick', () => {
      const hw = BAY / 2 - 0.21;
      redBrick(k, k.r(0.8, 0.95)).poly(broken ? [[-hw, 0], [hw, 0], [hw, h * 0.3], ...brokenEdge(k, [hw, h * 0.3], [-hw, h], 0.5, 0.24, 0.075), [-hw, h]] : rect(-hw, 0, hw, h), [], 0.2);
      for (const s of [0, 180]) k.at(0, 0, 0, () => { footing(k, -hw, hw, 0, 0.6, { z: 0.1, moss: 0.6 }); if (!broken || k.chance(0.4)) graffiti(k, broken ? -1.2 : 0, h > 2 ? 1.4 : 0.6, h > 2 ? 3.6 : 1.1, { z: 0.1, big: h > 2 }); }, s);
    }), yaw);
    const h = lv[1] - lv[0] - 0.22;
    infill(x(0), lv[0], z(0) + 3, 90, h, false); infill(x(0) + 3, lv[0], z(nz), 0, 1.1, false); infill(x(2) + 3, lv[0], z(nz), 0, h, true); infill(x(nx), lv[0], z(1) + 3, 90, h, true); infill(x(1) + 3, lv[0], z(0), 180, 1.1, true);
    infill(x(0), lv[1], z(1) + 3, 90, h, true); infill(x(0) + 3, lv[1], z(0), 180, 0.9, false); infill(x(1) + 3, lv[1], z(nz), 0, 0.9, true);
    rubble(k, x(1) + 3.4, lv[0], z(0) + 2.6, 1.9, 0.6, { n: 34 });
    k.opening(x(1) + 3, lv[0] + h / 2, z(nz), BAY - 0.5, h, 0); k.opening(x(nx), lv[0] + h / 2, z(0) + 3, BAY - 0.5, h, 90); k.opening(x(1) + 3, lv[1], z(0) + 3, BAY - 0.6, BAY - 0.6, 0, -90);
  },
});

const chimney = prefab({
  id: 'b9_chimney', en: 'Chimney with a hole', tr: 'Delik açılmış baca', cat: 'industrial', tags: ['tower', 'dive', 'landmark'], params: [seed(4)],
  tex: [...TEX.red, ...TEX.conc, ...TEX.gravel],
  build(k) {
    const { H, wall: t, yaw, gapH, gapW } = CHIMNEY, r = chimneyRadius, face = (90 - yaw) * DEG;
    k.solid = 'concrete';
    conc(k, 0.8).box(0, 0.02, 0, 12, 0.3, 12, { bevel: 0.06 });
    const soot = (_a: number, y: number) => 1 - 0.45 * Math.min(1, Math.max(0, (y - H + 9) / 9)), base = 0.15;
    // Light reaches the lower part of the flue through the hole, the soot sits higher up
    const inner = (_a: number, y: number) => 0.95 - 0.4 * Math.min(1, Math.max(0, (y - 9) / 16));
    const band = (y0: number, y1: number, left: number, right: number, seg: number) => {
      const o = { a0: face + left, a1: face + TAU - right, crease: 5, solidSeg: 18 };
      oldBrick(k, 0.92).lathe([[r(y0) - t, y0], [r(y0), y0], [r(y1), y1], [r(y1) - t, y1]], seg, { ...o, shade: soot });
      oldBrick(k, 0.62).lathe([[r(y1) - t, y1], [r(y0) - t, y0]], seg, { ...o, shade: inner });
      if (left > 0) for (const g of [o.a0, o.a1]) { const c = Math.cos(g), s = Math.sin(g), q = (R: number, y: number): P3 => [c * R, y, s * R]; oldBrick(k, 0.85).quad(q(r(y0) - t, y0), q(r(y0), y0), q(r(y1), y1), q(r(y1) - t, y1), { back: true }); }
    };
    k.hit('brick', () => {
      const rows = 30, ys = Array.from({ length: rows + 1 }, (_, i) => lerp(base, gapH + 0.5, i / rows)), walk = [0, 0];
      for (let i = 0; i < rows; i++) {
        const u = i / rows, half = (gapW / 2) * (u < 0.8 ? 1.1 - 0.42 * (u / 0.8) ** 2 : 0.68 * Math.sqrt(Math.max(0.03, 1 - ((u - 0.8) / 0.2) ** 2)));
        const w = walk.map((v, s) => { walk[s] = Math.max(-0.4, Math.min(0.4, v + k.pick([-0.24, -0.12, 0, 0.12, 0.24]))); return Math.max(0.12, half + walk[s]) / r(ys[i]); });
        band(ys[i], ys[i + 1], w[0], w[1], 26);
      }
      const up = 13;
      for (let i = 0; i < up; i++) band(lerp(ys[rows], H, i / up), lerp(ys[rows], H, (i + 1) / up), 0, 0, 30);
      for (let i = 0; i < 5; i++) oldBrick(k, 0.62).lathe([[r(H), H - 2.4 + i * 0.38], [r(H) + 0.12 + i * 0.07, H - 2.4 + i * 0.38], [r(H) + 0.12 + i * 0.07, H - 2.06 + i * 0.38], [r(H), H - 2.03 + i * 0.38]], 30, { crease: 5, solidSeg: 14 });
    });
    // A ring of white bricks below the crown, faded
    k.hit(null, () => { plaster(k, 0.95); for (const [a, b] of [[H - 9, H - 7.4], [H - 13, H - 11.4]]) k.lathe([[r(a) + 0.014, a], [r(b) + 0.014, b]], 30); });
    k.hit(null, () => { for (let y = 9.2; y < H - 3; y += 3.3) k.steel('#4b423c', 0.8).lathe([[r(y) + 0.005, y - 0.07], [r(y) + 0.04, y - 0.06], [r(y) + 0.04, y + 0.06], [r(y) + 0.005, y + 0.07]], 30); });
    // Ladder and gallery on the side away from the yard
    const back = yaw + 180, lean = Math.atan2(CHIMNEY.r0 - CHIMNEY.r1, H) / DEG;
    k.at(0, 0, 0, () => { for (let q = 0; q < 4; q++) { const y0 = 2.6 + q * 11; k.at(0, y0, r(y0) + 0.14, () => ladder(k, 0, 0, 10.4, 0, { cage: true, wear: 0.65, far: 200 }), 0, -lean); } }, back);
    const g = H - 4.2, R = r(g) + 1, ring = (q: number, y: number): P3[] => Array.from({ length: 25 }, (_, i): P3 => [Math.cos((i / 24) * TAU) * q, y, Math.sin((i / 24) * TAU) * q]);
    k.hit('metal', () => { k.use(k.s.grating); k.lathe([[r(g), g], [R, g + 0.001]], 24, { inside: true, solidSeg: 14 }); k.steel('#5b5650', 0.7); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, c = Math.cos(a), s = Math.sin(a); k.beam([c * r(g - 0.9), g - 0.9, s * r(g - 0.9)], [c * R, g - 0.05, s * R], 0.06); } });
    railing(k, ring(R - 0.04, g), { css: '#6b5f52', wear: 0.75, toe: false, far: 260 });
    k.detail(420, () => { for (let i = 0; i < 16; i++) k.wrap(k.pick(['soot', 'streak0', 'streak1']), (y) => r(y) + (y > H - 2.5 ? 0.4 : 0.02), k.r(0, TAU), H - k.r(2.6, 4), r(H) * k.r(0.8, 1.5), H * k.r(0.12, 0.4), { alpha: 0.85, rows: 4 }); for (let i = 0; i < 9; i++) k.wrap(k.pick(['crack0', 'streak1', 'leak']), (y) => r(y) + 0.006, face + Math.PI + k.r(-2, 2), k.r(9, 26), k.r(1, 2.6), k.r(3, 8), { alpha: 0.7, rows: 3 }); });
    k.at(0, 0, 0, () => { for (const s of [-1, 1]) k.at(0, 0, 0, () => footing(k, -1.4, 1.4, 0.15, 1.3, { z: r(0) + 0.01, moss: 0.9 }), s * 62); }, back);
    k.steel('#7f8482', 0.4).hit(null, () => { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.3; k.cyl([Math.cos(a) * r(H), H - 0.5, Math.sin(a) * r(H)], [Math.cos(a) * r(H), H + 1.8, Math.sin(a) * r(H)], 0.02, 0.008, 5); } });
    // Rubble inside and spilled out of the hole
    k.at(0, 0, 0, () => { rubble(k, 0, 0.12, -1.4, 1.9, 0.6, { n: 40 }); rubble(k, -2.4, 0.1, 5.4, 1.7, 0.75, { n: 46 }); rubble(k, 2.9, 0.1, 5.8, 1.4, 0.5, { n: 36 }); }, yaw);
    // Flue from the boiler house
    k.hit('metal', () => { pipe(k, [[0, 7.3, -r(7.3) + 0.2], [0, 7.3, -14.9]], 0.95, { css: '#7a6f64', wear: 0.6, flange: 2.6 }); });
    k.opening(0, H, 0, (r(H) - t) * 1.9, (r(H) - t) * 1.9, 0, -90);
    k.at(0, 0, 0, () => k.opening(0, gapH * 0.42, r(3) - t / 2, gapW * 0.82, gapH * 0.72, 180), yaw);
    k.opening(0, 3.3, -9.6, 8.6, 5.6, 90);
  },
});

// ───────────────────────────── Basin

const basin = prefab({
  id: 'b9_basin', en: 'Settling basin', tr: 'Çökeltme havuzu', cat: 'structure', tags: ['concrete', 'water'], params: [seed(2)],
  tex: [...TEX.conc, ...TEX.floor, ...TEX.gravel, ...TEX.red],
  build(k) {
    const { hx, hz } = BASIN, top = 0.24, w = 1.25, deep = -2.7;
    k.solid = 'concrete';
    const side = (len: number, broken: boolean) => {
      // Coping in slabs with open joints, wall below
      const n = Math.round(len / 2.6), l = len / n;
      for (let i = 0; i < n; i++) { if (broken && (i === 3 || i === 4)) continue; k.at(-len / 2 + (i + 0.5) * l, 0, 0, () => { concFloor(k, k.r(0.74, 0.92)).box(0, top - 0.17, w / 2, l - 0.03, 0.34, w, { bevel: 0.025 }); }, k.r(-0.4, 0.4), 0, k.r(-0.25, 0.25)); }
      conc(k, 0.8).box(0, deep / 2, 0.18, len + 0.4, -deep, 0.3, { bevel: 0.01 });
      k.at(0, 0, 0.03, () => { k.detail(140, () => { for (let x = -len / 2; x < len / 2 - 1; x += 2.2) k.decal(k.pick(['streak0', 'moss', 'grime', 'leak']), x + 1.1, -0.18, 2.4, 0.5, { z: 0.008, alpha: 0.95 }); }); }, 180);
      if (!broken) return;
      // The two missing slabs slid in: they stand on the floor and lean on the wall, so only their upper ends break the surface
      for (const [i, lean, turn] of [[3, 51, -5], [4, 57, 7]]) {
        const a = (lean * Math.PI) / 180, foot = -0.03 - Math.cos(a) * Math.min(l, -BASIN.floor / Math.sin(a));
        k.at(-len / 2 + (i + 0.5) * l, BASIN.floor, foot, () => concFloor(k, k.r(0.62, 0.75)).box(0, 0.17, l / 2, w, 0.34, l - 0.03, { bevel: 0.025 }), turn, -lean);
      }
      conc(k, 0.8);
      for (let i = 0; i < 7; i++) k.chunk(-len / 2 + k.r(3.1, 4.9) * l, 0.03, k.r(0.1, 0.26), k.r(0.12, 0.26), 0.09, k.r(0.1, 0.18), 0.35);
    };
    k.at(0, 0, hz, () => side(hx * 2 + w * 2, false)); k.at(0, 0, -hz, () => side(hx * 2 + w * 2, true), 180);
    k.at(hx, 0, 0, () => side(hz * 2, false), 90); k.at(-hx, 0, 0, () => side(hz * 2, false), -90);
    // Railing on the side of the road, half of it gone, ladder, sluice
    railing(k, [[-hx, top, hz + 1.05], [-hx + 9, top, hz + 1.05]], { css: '#8d8f8c', wear: 0.6, toe: false, every: 2 });
    k.at(hx - 1.6, 0, hz - 0.05, () => ladder(k, 0, -2, 0.1, 0, { css: '#7a6a5a', wear: 0.8 }), 180);
    k.at(-hx - 0.35, 0, -3.9, () => {
      k.hit('metal', () => { k.steel('#4f5f5a', 0.7); for (const s of [-0.7, 0.7]) k.post(0, 0.2, s, 0.12, 2, 0.12); k.box(0, 2.2, 0, 0.16, 0.16, 1.7); k.cyl([0, -0.6, 0], [0, 2.9, 0], 0.035, 0.035, 8); });
      k.detail(120, () => k.steel('#8c2f27', 0.5).lathe([[0.36, 2.55], [0.4, 2.58], [0.36, 2.61]], 16));
    });
    puddle(k, hx * 0.3, top, hz + 0.6, 2, 0.8);
  },
});

// ───────────────────────────── Fence

const fence = prefab({
  id: 'b9_fence', en: 'Precast concrete fence', tr: 'Prekast beton çit', cat: 'structure', tags: ['fence', 'concrete'],
  params: [num('panels', 'Panels (2.5 m)', 'Pano (2,5 m)', 8, 1, 30), num('missing', 'Missing', 'Eksik', 0.08, 0, 1, 0.01), num('graffiti', 'Graffiti', 'Grafiti', 0.35, 0, 1, 0.05), seed(1)],
  tex: [...TEX.conc, ...TEX.floor],
  build(k, p) {
    const n = p.n('panels'), B = 2.5, x0 = (-n * B) / 2;
    k.solid = 'concrete';
    for (let i = 0; i <= n; i++) conc(k, k.r(0.8, 0.95)).at(x0 + i * B, 0, 0, () => k.post(0, -0.3, 0, 0.17, 2.75, 0.2, { bevel: 0.02, skip: '-y' }), 0, k.r(-1.4, 1.4), k.r(-1, 1));
    for (let i = 0; i < n; i++) {
      const gone = k.chance(p.n('missing')), rows = gone ? k.i(0, 1) : k.chance(0.12) ? 3 : 4;
      k.at(x0 + (i + 0.5) * B, 0, 0, () => {
        for (let q = 0; q < rows; q++) { concFloor(k, k.r(0.68, 0.88)).box(0, 0.05 + q * 0.565 + 0.275, 0, B - 0.16, 0.55, 0.07, { bevel: 0.012 }); }
        if (rows > 2) for (const yaw of [0, 180]) k.at(0, 0, 0, () => { footing(k, -B / 2 + 0.1, B / 2 - 0.1, 0, 0.7, { z: 0.036, moss: 0.85 }); streaks(k, -B / 2 + 0.1, B / 2 - 0.1, rows * 0.565, 1.4, { z: 0.036, density: 0.75 }); if (k.chance(p.n('graffiti'))) graffiti(k, k.r(-0.3, 0.3), 1.2, k.r(1.2, 2.3), { z: 0.037 }); }, yaw);
        if (gone) { concFloor(k, 0.75); for (let q = 0; q < 2; q++) k.at(k.r(-0.3, 0.3), 0.06 + q * 0.07, 0.7 + q * 0.35, () => k.box(0, 0, 0, B - 0.2, 0.07, 0.55, { bevel: 0.012 }), k.r(-9, 9), k.r(-3, 3)); }
      }, 0, k.r(-0.8, 0.8));
    }
  },
});

// ───────────────────────────── Ivy

const leafMaterials = new WeakMap<object, THREE.Material>();
/** One material for all leaves of a map, freed with the material library that patched it. */
function leaves(ctx: PrefabContext): THREE.Material {
  const key = ctx.plain({ color: '#ffffff', roughness: 1 });
  let m = leafMaterials.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }); if (ctx.patch) m = ctx.patch(m, { triplanar: false, vertexColors: true }); leafMaterials.set(key, m); }
  return m;
}
const ivy = prefab({
  id: 'b9_ivy', en: 'Ivy', tr: 'Sarmaşık', cat: 'nature', tags: ['plant', 'wall'],
  params: [num('width', 'Width (m)', 'Genişlik (m)', 5, 1, 14, 0.5), num('height', 'Height (m)', 'Yükseklik (m)', 7, 1, 18, 0.5), num('density', 'Density', 'Yoğunluk', 1, 0.2, 2, 0.1), num('autumn', 'Autumn colour', 'Sonbahar rengi', 0.2, 0, 1, 0.05), seed(1)],
  build(k, p) {
    const W = p.n('width'), H = p.n('height'), dens = p.n('density'), aut = p.n('autumn'), m = leaves(k.ctx);
    // Stems wander up the wall and branch; leaves sit around them, dense below, thin at the tips
    const pts: { x: number; y: number; t: number }[] = [];
    const grow = (x: number, y: number, dir: number, len: number, w: number) => {
      const path: P3[] = [[x, y, 0.03]];
      let a = dir;
      for (let s = 0; s < len; s += 0.32) {
        a += k.r(-0.4, 0.4) - (a - Math.PI / 2) * 0.12;
        x += Math.cos(a) * 0.32; y += Math.sin(a) * 0.32;
        if (y > H || y < 0 || Math.abs(x) > W * 0.62) break;
        path.push([x, y, 0.03 + k.r(0, 0.03)]);
        pts.push({ x, y, t: s / len });
        if (w > 0.4 && k.chance(0.13)) grow(x, y, a + k.pick([-1, 1]) * k.r(0.5, 1.1), len * (1 - s / len) * k.r(0.35, 0.75), w * 0.55);
      }
      if (path.length > 2) k.detail(45, () => k.matte('#4a3c2e', 0.2).tube(path.filter((_, i) => i % 2 === 0), 0.012 * w + 0.004, 4));
    };
    const stems = Math.max(2, Math.round(W * 1.1));
    for (let i = 0; i < stems; i++) grow(((i + k.rnd()) / stems - 0.5) * W * 0.8, 0, Math.PI / 2 + k.r(-0.5, 0.5), H * k.r(0.5, 1.15), 1);
    const leaf = (s: number, spread: number) => {
      const q = pts[Math.min(pts.length - 1, Math.floor(k.rnd() * pts.length))];
      const f = spread * (1 - q.t * 0.6), a = k.r(0, TAU), d = Math.sqrt(k.rnd()) * f, x = q.x + Math.cos(a) * d, y = Math.max(0.03, q.y + Math.sin(a) * d * 0.8 - 0.05), bulge = 0.05 + 0.24 * (1 - d / (f + 0.01)) * k.rnd() * (1 - q.t * 0.5);
      const dry = k.chance(aut * (0.4 + 0.9 * q.t)), c = k.r(0.55, 1.1), lit = 0.6 + 2 * bulge, g: P3 = dry ? [0.15 * c * lit, 0.036 * c * lit, 0.012 * c * lit] : [0.05 * c * lit, 0.105 * c * lit, 0.021 * c * lit];
      k.use(m, g).at(x, y, bulge, () => {
        // Kite folded along the middle, tip down. The deeper a leaf sits, the darker it is: no shadow map resolves this.
        const l = s * k.r(0.7, 1.2), w = l * k.r(0.42, 0.56);
        k.quad([0, -l * 0.62, 0.02], [w, 0.02, -0.03], [0, l * 0.4, 0.015], [-w, 0.02, -0.03]);
      }, k.r(-38, 38), k.r(-42, 12), k.r(-32, 32));
    };
    const n = Math.round(W * H * 52 * dens);
    k.shadow = false;
    k.near(48); for (let i = 0; i < n * 1.5; i++) leaf(0.11, 0.56);
    k.range = [48, 420]; for (let i = 0; i < n * 0.4; i++) leaf(0.25, 0.56);
    k.all();
  },
});

// ───────────────────────────── What is left of the production

const GREEN = '#4c6a58', GREY = '#7c8580';
const machine = prefab({
  id: 'b9_machine', en: 'Old machine', tr: 'Eski makine', cat: 'industrial', tags: ['bando', 'indoor'],
  params: [select('type', 'Type', 'Tür', 'press', [['press', 'Eccentric press', 'Eksantrik pres'], ['lathe', 'Lathe', 'Torna'], ['drill', 'Radial drill', 'Radyal matkap'], ['cabinets', 'Switch cabinets', 'Pano dizisi'], ['lockers', 'Lockers', 'Soyunma dolapları'], ['tank', 'Pressure tank', 'Basınç tankı']]), seed(1)],
  build(k, p) {
    k.solid = 'metal';
    const paint = (css = GREEN) => k.steel(css, 0.62), dark = () => k.steel('#3b3a37', 0.8);
    switch (p.s('type')) {
      case 'press': {
        paint().box(0, 0.4, 0, 1.3, 0.8, 1.5, { bevel: 0.05 });
        for (const s of [-1, 1]) k.at(s * 0.42, 0, 0, () => k.poly([[-0.75, 0.8], [0.75, 0.8], [0.75, 1.0], [-0.12, 1.12], [-0.2, 1.75], [0.62, 1.95], [0.7, 2.75], [0.4, 3], [-0.62, 3], [-0.75, 2.6]], [], 0.22, { bevel: 0.02 }), 90);
        k.box(0, 2.55, -0.3, 0.62, 0.7, 0.8, { bevel: 0.03 });
        dark().box(0, 1.6, -0.42, 0.34, 0.75, 0.3, { bevel: 0.02 }); k.box(0, 0.88, -0.35, 1.02, 0.16, 0.86, { bevel: 0.02 });
        paint(GREY); for (const s of [-1, 1]) k.cyl([s * 0.72, 2.55, 0.1], [s * (s > 0 ? 0.92 : 0.8), 2.55, 0.1], s > 0 ? 0.62 : 0.22, s > 0 ? 0.62 : 0.22, 24, { caps: true });
        break;
      }
      case 'lathe': {
        paint(); for (const x of [-1.25, 1.2]) k.box(x, 0.38, 0, 0.62, 0.76, 0.66, { bevel: 0.03 });
        k.box(0.1, 0.84, 0, 3.1, 0.2, 0.42, { bevel: 0.02 }); k.box(-1.25, 1.22, 0, 0.76, 0.62, 0.56, { bevel: 0.05 }); k.box(1.25, 1.12, 0, 0.34, 0.4, 0.36, { bevel: 0.03 }); k.box(0.1, 1.02, -0.05, 0.5, 0.18, 0.72, { bevel: 0.02 });
        dark().cyl([-0.87, 1.24, 0], [-0.68, 1.24, 0], 0.21, 0.21, 18, { caps: true }); k.cyl([0.9, 1.24, 0], [1.1, 1.24, 0], 0.05, 0.03, 10, { caps: true }); k.cyl([-0.7, 0.68, -0.27], [1.5, 0.68, -0.27], 0.022, 0.022, 6);
        for (const x of [-1.4, -1.1]) k.cyl([x, 1.3, -0.28], [x, 1.3, -0.36], 0.09, 0.09, 10, { caps: true });
        break;
      }
      case 'drill': {
        paint().box(0, 0.12, 0, 1.1, 0.24, 1.9, { bevel: 0.03 }); k.cyl([0, 0.24, 0.6], [0, 2.7, 0.6], 0.2, 0.2, 18, { caps: true }); k.cyl([0, 1.7, 0.6], [0, 2.25, 0.6], 0.29, 0.29, 18, { caps: true });
        k.box(0, 1.98, -0.25, 0.26, 0.42, 1.9, { bevel: 0.03 }); k.box(0.02, 1.95, -0.75, 0.52, 0.72, 0.5, { bevel: 0.04 }); dark().cyl([0, 1.6, -0.75], [0, 1.12, -0.75], 0.08, 0.04, 12, { caps: true }); k.box(0, 0.42, -0.6, 0.7, 0.36, 0.6, { bevel: 0.02 });
        break;
      }
      case 'cabinets': for (let i = 0; i < 4; i++) k.at(-1.35 + i * 0.9, 0, 0, () => {
        paint(GREY); k.box(0, 1.05, 0.27, 0.88, 2.1, 0.03); for (const s of [-1, 1]) k.box(s * 0.43, 1.05, 0, 0.025, 2.1, 0.54); k.box(0, 2.09, 0, 0.88, 0.03, 0.56); k.box(0, 0.05, 0, 0.88, 0.1, 0.54);
        if (k.chance(0.65)) k.at(-0.42, 0, -0.27, () => { k.box(0.42, 1.08, -0.012, 0.84, 1.98, 0.022, { bevel: 0.004 }); k.detail(60, () => { k.decal('danger', 0.42, 1.65, 0.2, 0.2, { z: -0.03, rot: 0 }); }); }, k.chance(0.5) ? 0 : k.r(25, 110));
        k.detail(70, () => { k.matte('#5c564b', 0.2).box(0, 1.15, 0.22, 0.7, 1.5, 0.02); k.matte('#23211f'); for (let q = 0; q < 9; q++) k.box(-0.24 + (q % 3) * 0.24, 0.75 + Math.floor(q / 3) * 0.4, 0.17, 0.15, 0.2, 0.09); k.matte('#7c2f22'); for (let q = 0; q < 5; q++) { const x = k.r(-0.3, 0.3); k.tube(rounded([[x, 1.8, 0.16], [x + k.r(-0.1, 0.1), 1, 0.02], [x + k.r(-0.2, 0.2), 0.25, -0.05]], 0.2, 3), 0.007, 4); } });
      }); break;
      case 'lockers': for (let i = 0; i < 7; i++) k.at(-1.2 + i * 0.4, 0, 0, () => {
        paint(GREY); k.box(0, 0.95, 0.23, 0.39, 1.8, 0.015); for (const s of [-1, 1]) k.box(s * 0.193, 0.95, 0, 0.012, 1.8, 0.46); k.box(0, 1.85, 0, 0.39, 0.015, 0.47); k.box(0, 0.06, 0, 0.39, 0.02, 0.46); k.box(0, 1.55, 0.02, 0.37, 0.012, 0.42);
        if (k.chance(0.8)) k.at(-0.19, 0.95, -0.23, () => { k.steel(k.pick([GREY, '#5d7686', GREY]), 0.5).box(0.19, 0, -0.008, 0.375, 1.76, 0.014); k.detail(35, () => { k.matte('#1d1c1b'); for (let q = 0; q < 4; q++) k.box(0.19, 0.6 + q * 0.05, -0.016, 0.2, 0.012, 0.004); }); }, k.chance(0.45) ? 0 : k.r(20, 125));
      }); break;
      default: {
        k.hit('metal', () => { paint(GREY).lathe([[0, 0.55], [0.5, 0.6], [0.72, 0.78], [0.75, 0.95], [0.75, 2.5], [0.72, 2.67], [0.5, 2.85], [0, 2.9]], 24); });
        for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.4; dark().beam([Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62], [Math.cos(a) * 0.62, 0.8, Math.sin(a) * 0.62], 0.1); }
        pipe(k, [[0, 2.85, 0], [0, 3.25, 0], [1.3, 3.25, 0], [1.3, 0, 0]], 0.06, { css: GREY, wear: 0.7 }); dark().cyl([0, 1.6, -0.74], [0, 1.6, -0.82], 0.2, 0.2, 14, { caps: true });
      }
    }
    k.detail(50, () => { for (let i = 0; i < 3; i++) k.floor('stain0', k.r(-1, 1), 0, k.r(-1.2, 0.6), k.r(0.8, 1.6), k.r(0.6, 1.4), k.r(0, 360), 0.7); });
  },
});

/** The pilots hang these up along their line. Warm bulbs, they show the way through the dark part of the hall. */
const festoon = prefab({
  id: 'b9_festoon', en: 'String of bulbs', tr: 'Ampul dizisi', cat: 'light', tags: ['bando', 'light', 'line'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 12, 2, 40, 0.5), num('sag', 'Sag (m)', 'Sehim (m)', 0.25, 0, 3, 0.05), num('spacing', 'Spacing (m)', 'Aralık (m)', 1, 0.4, 4, 0.1), num('fix', 'Hooks', 'Kanca', 3, 1, 12), bool('upright', 'Hangs down', 'Aşağı sarkıtılmış', false), bool('live', 'Lights the room', 'Odayı aydınlatır', true), seed(1)],
  build(k, p) {
    const L = p.n('length'), n = Math.max(2, Math.round(L / p.n('spacing'))), hooks = p.n('fix'), sag = p.n('sag'), warm = '#ffb868';
    const at = (t: number): P3 => { if (p.b('upright')) return [Math.sin(t * 9) * 0.03, -t * L, Math.cos(t * 7) * 0.03]; const u = (t * hooks) % 1; return [(t - 0.5) * L, -sag * 4 * u * (1 - u), 0]; };
    k.shadow = false;
    k.matte('#1a1918', 0.1).tube(Array.from({ length: hooks * 8 + 1 }, (_, i) => at(i / (hooks * 8))), 0.007, 4);
    for (let i = 0; i < n; i++) {
      const [x, y, z] = at((i + 0.5) / n);
      k.near(60); k.matte('#1a1918', 0.1).cyl([x, y, z], [x, y - 0.06, z], 0.016, 0.018, 6); k.all();
      if (i % 9 === 5) continue;
      k.at(x, y, z, () => k.use(k.s.lamp(warm, 7)).lathe([[0, -0.15], [0.026, -0.138], [0.036, -0.108], [0.026, -0.075], [0.014, -0.055]], 8));
    }
    const m = Math.max(1, Math.round(L / 6));
    for (let i = 0; i < m; i++) { const [x, y, z] = at((i + 0.5) / m); k.light({ type: 'point', pos: [x, y - 0.2, z], color: warm, intensity: 5, range: 13, bake: true, realtime: p.b('live') }); }
  },
});

const arrow = prefab({
  id: 'b9_arrow', en: 'Sprayed arrow', tr: 'Sprey ok işareti', cat: 'prop', tags: ['bando', 'line'], params: [num('length', 'Length (m)', 'Uzunluk (m)', 2.4, 0.6, 6, 0.1), color('color', 'Colour', 'Renk', '#e3a51d')],
  build(k, p) { const l = p.n('length'); k.floor('arrow', 0, 0.004, 0, l * 0.8, l, 0, 0.92, p.s('color')); },
});

/** Loose grit along walls and in corners, breaks the straight line where buildings meet the yard. */
const drift = prefab({
  id: 'b9_drift', en: 'Drift of grit', tr: 'Moloz ve çakıl birikintisi', cat: 'prop', tags: ['bando', 'ruin'], params: [num('length', 'Length (m)', 'Uzunluk (m)', 6, 1, 20, 0.5), num('depth', 'Depth (m)', 'Derinlik (m)', 0.9, 0.3, 3, 0.1), seed(1)],
  tex: [...TEX.gravel, ...TEX.conc, ...TEX.red],
  build(k, p) {
    const L = p.n('length'), D = p.n('depth'), a = k.r(0, 6);
    grit(k, 0.62).grid(Math.round(L * 2), 4, (u, v) => { const e = Math.sin(u * Math.PI) ** 0.4, w = D * (0.6 + 0.3 * Math.sin(u * L * 1.7 + a) + 0.12 * Math.sin(u * L * 4.1 + a)) * e; return [(u - 0.5) * L, 0.16 * D * e * (1 - v) ** 1.6 - 0.015, v * w]; }, { solid: false });
    k.near(80); k.solid = null;
    for (let i = 0; i < L * 5; i++) { const s = k.r(0.05, 0.2), x = k.r(-L / 2, L / 2); (k.chance(0.4) ? redBrick(k, 0.8) : conc(k, 0.85)).chunk(x, 0.05, k.r(0.05, D * 1.3), s, s * 0.6, s * 0.8, 0.35); }
  },
});

export const BANDO9_PREFABS: PrefabDef[] = [hall, tower, roofSign, fallen, chimney, basin, annex, fence, ivy, machine, festoon, arrow, drift];
registerPrefabs(BANDO9_PREFABS);
