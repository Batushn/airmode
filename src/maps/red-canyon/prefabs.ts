// Pieces that exist only in this canyon: the stone itself (generated offline, see bake/), the timber trestle, the mine and the masonry huts under the ledge.
import * as THREE from 'three';
import type { PrefabContext, PrefabDef, PrefabPart } from '../../core/types';
import { num, prefab, seed } from '../../world/prefabs/industrial/define';
import { lerp, type Kit, type P3 } from '../../world/prefabs/industrial/kit';
import { rails } from '../../world/prefabs/industrial/rail';
import { registerPrefabs } from '../../world/prefabs/registry';
import { decode, type Chunk, type Tile } from './codec';
import rockText from './data/rock.txt?raw';
import farText from './data/far.txt?raw';
import { DRIFT, LEDGE, MESA, MINE, RAIL, TRESTLE } from './layout';

// ───────── stone

let tiles: Tile[] | undefined, far: Tile[] | undefined;
export const rockTiles = (): Tile[] => (tiles ??= decode(rockText));
export const farRocks = (): Tile[] => (far ??= decode(farText));
/** Tiles stand this much below zero, so that nothing of them counts as a floor that keeps the grass away. */
export const SINK = 60;

function geometry(c: Chunk): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), n = c.position.length / 3, p = new Float32Array(c.position), wear = new Uint8Array(n * 4), color = new Uint8Array(c.color);
  for (let i = 0; i < n; i++) { p[i * 3 + 1]! += SINK; wear[i * 4] = c.color[i * 4 + 3]! * 0.45; wear[i * 4 + 2] = 128; wear[i * 4 + 3] = 255; color[i * 4 + 3] = 255; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(c.normal, 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(color, 4, true)); g.setAttribute('aWear', new THREE.BufferAttribute(wear, 4, true));
  g.setIndex(new THREE.BufferAttribute(c.index, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
/** The scan is a dark, saturated cliff. The colour in the vertices is at most one, so the brightness comes from here. */
function stone(ctx: PrefabContext): THREE.Material {
  const m = ctx.material('cliff_side', { scale: 8, vertexColors: true, variation: 0.4, normalScale: 1.25 }) as THREE.MeshStandardMaterial;
  m.color.setRGB(2.05, 2.2, 2.45);
  return m;
}
const rocks = (id: string, en: string, tr: string, list: () => Tile[], ranges: number[]): PrefabDef => ({
  id, name: { en, tr }, category: 'nature', tags: ['rock', 'canyon'], params: [num('tile', 'Tile', 'Parça', 0, 0, 999)],
  needs: () => ({ textures: ['cliff_side'] }),
  build(ctx, p) {
    const t = list()[Number(p.tile)] ?? list()[0]!, material = stone(ctx), geo = t.levels.map(geometry), n = geo.length;
    const parts: PrefabPart[] = geo.map((g, i) => ({ geometry: g, material, castShadow: true, receiveShadow: true, ...(n > 1 ? { range: [i ? ranges[i - 1]! : 0, i === n - 1 ? 1e5 : ranges[i]!] as [number, number] } : {}) }));
    return { parts, colliders: ranges.length ? [{ shape: 'mesh', geometry: geo[0]!, material: 'rock' }] : [], bounds: geo[0]!.boundingBox!.clone() };
  },
});

// ───────── timber

/** Old pitch-dark bridge timber and sun-bleached planks. */
const timber = (k: Kit, s = 1): Kit => k.tex('wood_planks_grey', { variation: 0.5 }, [1.05 * s, 0.84 * s, 0.7 * s]);

const trestle = prefab({
  id: 'canyon_trestle', en: 'Timber trestle', tr: 'Ahşap demiryolu köprüsü', cat: 'structure', tags: ['bridge', 'railway', 'canyon'], params: [seed(7)], tex: ['wood_planks_grey'],
  build(k) {
    const T = TRESTLE, X0 = 56, D = T.deck, top = D - 0.2 - 0.52 - 0.4, x = (v: number): number => v - X0;
    k.solid = 'wood';
    const outer = (y: number): number => 1.45 + (top - y) / 5.6, inner = (y: number): number => 0.5 + (top - y) / 17;
    const bent = (bx: number, foot: number, cut = 99): void => {
      const tall = top - foot, n = Math.max(1, Math.round(tall / 6.8)), lv = Array.from({ length: n + 1 }, (_, i) => foot + (i / n) * tall), X = x(bx);
      for (const s of [-1, 1]) for (const f of [outer, inner]) {
        const e = Math.min(top, foot + cut * k.r(0.55, 1));
        timber(k, k.r(0.72, 1)).beam([X, foot - 1.2, s * f(foot - 1.2)], [X + (cut < 90 ? k.r(-0.5, 0.5) : 0), e, s * f(e)], 0.34, 0.34, { bevel: 0.02 });
      }
      if (cut > 90) timber(k, 0.95).box(X, top + 0.2, 0, 0.42, 0.4, 3.9, { bevel: 0.02 });
      for (let i = 0; i < n; i++) {
        const a = lv[i]!, b = lv[i + 1]!; if (a > foot + cut - 2) break;
        if (i) for (const o of [-0.24, 0.24]) timber(k, k.r(0.7, 0.95)).box(X + o, a, 0, 0.14, 0.32, outer(a) * 2 + 0.9);
        if (b > foot + cut) break;
        for (const s of [-1, 1]) if (!k.chance(0.07)) timber(k, k.r(0.66, 0.95)).beam([X + s * 0.22, a + 0.15, s * outer(a)], [X + s * 0.22, b - 0.15, -s * outer(b)], 0.09, 0.26, { up: [1, 0, 0], caps: false });
      }
      // sill on stone blocks
      if (foot < 20) k.hit('rock', () => k.tex('cliff_side', { scale: 2.5 }, 1.5).box(X, foot - 0.25, 0, 0.9, 0.8, outer(foot) * 2 + 1.6, { bevel: 0.08 }));
    };
    for (const [bx, f] of T.bents) bent(bx, f);
    T.stumps.forEach(([bx, f], i) => bent(bx, f, [4.6, 2.6, 6.2][i]));
    // Girts and braces that tie two bents together; every second storey stays open to fly through
    const tie = (a: number, b: number, foot: number, levels: number[], brace: number[]): void => {
      for (const y of levels) for (const s of [-1, 1]) timber(k, k.r(0.7, 0.95)).beam([x(a) - 0.5, y, s * outer(y)], [x(b) + 0.5, y, s * outer(y)], 0.2, 0.3, { up: [0, 1, 0] });
      for (const y of brace) for (const s of [-1, 1]) { const y1 = y + 6.4; timber(k, k.r(0.66, 0.9)).beam([x(a), y, s * (outer(y) + 0.16)], [x(b), y1, s * (outer(y1) + 0.16)], 0.09, 0.26, { up: [0, 0, 1], caps: false }); timber(k, k.r(0.66, 0.9)).beam([x(b), y, s * (outer(y) + 0.3)], [x(a), y1, s * (outer(y1) + 0.3)], 0.09, 0.26, { up: [0, 0, 1], caps: false }); }
      void foot;
    };
    tie(22.6, 27.2, 7, [15.5, 29, 35.4], [29]); tie(45.4, 50, 1, [14, 27.6, 34], [27.6]); tie(76, 80.6, 2, [14, 27.6, 34], [27.6]); tie(80.6, 87, 4, [14, 34], []); tie(17.2, 22.6, 33, [36], []); tie(87, 95.4, 33, [36.5], []);
    // Deck in two pieces
    const deck = (a: number, b: number): void => {
      for (const z of [-0.98, -0.55, 0.55, 0.98]) timber(k, k.r(0.7, 0.9)).box(x((a + b) / 2), D - 0.2 - 0.26, z, b - a, 0.5, 0.28);
      for (let q = a + 0.2; q < b; q += 0.56) if (!k.chance(0.05)) k.hit(null, () => timber(k, k.r(0.6, 1.05)).box(x(q), D - 0.1, k.r(-0.08, 0.08), 0.25, 0.2, k.chance(0.12) ? 3.5 : 2.8));
      k.cbox(x((a + b) / 2), D - 0.1, 0, b - a, 0.2, 2.8, 'wood');
    };
    deck(T.x0, T.gap[0]); deck(T.gap[1], T.x1);
    for (const [q, dir] of [[T.gap[0], 1], [T.gap[1], -1]] as const) for (const z of [-0.98, 0.55, 0.98]) { const l = k.r(0.6, 2.2); timber(k, 0.75).beam([x(q), D - 0.46, z], [x(q + dir * l), D - 0.5 - l * 0.12, z + k.r(-0.1, 0.1)], 0.26, 0.46); }
    k.at(0, D, 0, () => { rails(k, x(T.x0), x(T.gap[0]), 0, 0.9); rails(k, x(T.gap[1]), x(T.x1), 0, 0.9); });
    // The rails still hang across the hole with a few sleepers
    k.steel('#5d4638', 0.9);
    const sag = (t: number, s: number): P3 => [x(lerp(T.gap[0], T.gap[1], t)), D + 0.09 - (s > 0 ? 2.6 : 2.1) * 4 * t * (1 - t), s * (0.754 + 0.35 * Math.sin(t * Math.PI) * s)];
    for (const s of [-1, 1]) for (let i = 0; i < 12; i++) k.steel('#5d4638', 0.9).beam(sag(i / 12, s), sag((i + 1) / 12, s), 0.075, 0.16, { up: [0, 1, 0], caps: false });
    for (const t of [0.14, 0.31, 0.37, 0.7, 0.88]) { const a = sag(t, -1), b = sag(t, 1); timber(k, 0.7).beam([a[0], a[1] - 0.18, a[2] - 0.6], [b[0] + k.r(-0.4, 0.4), b[1] - 0.18, b[2] + 0.6], 0.25, 0.2); }
    // Howe truss over the river: open between the two sides
    const [ta, tb] = T.truss, n = 6, h = 6.2, yt = top + 0.1, yb = yt - h, xx = (i: number): number => x(ta + ((tb - ta) * i) / n);
    for (const s of [-1.75, 1.75]) {
      timber(k, 0.9).box(x((ta + tb) / 2), yt, s, tb - ta + 1.2, 0.42, 0.36); timber(k, 0.85).box(x((ta + tb) / 2), yb, s, tb - ta + 0.4, 0.42, 0.36);
      for (let i = 0; i <= n; i++) k.steel('#4b3a30', 0.85).box(xx(i), (yt + yb) / 2, s, 0.09, h, 0.09, { skip: '-y+y' });
      for (let i = 0; i < n; i++) { const up = i < n / 2; timber(k, k.r(0.75, 0.95)).beam([xx(up ? i : i + 1), yb + 0.2, s], [xx(up ? i + 1 : i), yt - 0.2, s], 0.24, 0.26, { caps: false }); if (i === 2 || i === 3) timber(k, 0.8).beam([xx(up ? i + 1 : i), yb + 0.2, s], [xx(up ? i : i + 1), yt - 0.2, s], 0.16, 0.2, { caps: false }); }
    }
    for (let i = 0; i <= n; i++) { timber(k, 0.8).box(xx(i), yb - 0.3, 0, 0.26, 0.26, 4.2); if (i < n) timber(k, 0.75).beam([xx(i), yb - 0.1, i % 2 ? -1.7 : 1.7], [xx(i + 1), yb - 0.1, i % 2 ? 1.7 : -1.7], 0.12, 0.16, { caps: false }); }
    // Fire barrels on small stages, every railwayman's trestle had them
    for (const q of [25, 63, 84]) k.at(x(q), D, 2.15, () => { timber(k, 0.9).box(0, -0.12, 0, 1.7, 0.09, 1.5); timber(k, 0.7).beam([0, -0.9, -0.7], [0, -0.15, 0.5], 0.12, 0.14); k.steel('#6a4a38', 0.8).cyl([0.2, -0.07, 0.15], [0.2, 0.83, 0.15], 0.31, 0.31, 14, { capB: true }); });
    k.opening(x(78.3), 7.6, 0, 3.9, 11, 0); k.opening(x(47.7), 7.2, 0, 3.9, 11.5, 0); k.opening(x(24.9), 11.6, 0, 3.9, 6.8, 0); k.opening(x(63), 18, 0, 24, 28, 0); k.opening(x(36), 20, 0, 16, 28, 0); k.opening(x(63), yb + h / 2, 0, 2.9, 5, 90);
  },
});

// ───────── mine

const mine = prefab({
  id: 'canyon_mine', en: 'Old mine', tr: 'Eski maden', cat: 'structure', tags: ['mine', 'tunnel', 'canyon'], params: [seed(3)], tex: ['wood_planks_grey', 'rusty_corrugated_iron'],
  build(k) {
    const ox = MINE.x, oz = MINE.z, [ax, ay, az] = DRIFT.a, [bx, by, bz] = DRIFT.b, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, yaw = (Math.atan2(-ux, -uz) * 180) / Math.PI;
    const at = (s: number): P3 => [ax + ux * s - ox, lerp(ay, by, s / L), az + uz * s - oz], hub = (ox - ax) * ux + (oz - az) * uz;
    k.solid = 'wood';
    // Sets of posts and caps along the drift
    for (let s = 4; s < L - 8; s += 5.2) {
      if (Math.abs(s - hub) < MINE.room + 0.6) continue;
      const p = at(s);
      k.at(p[0], p[1], p[2], () => {
        const w = 1.62, h = 3.08;
        for (const q of [-1, 1]) timber(k, k.r(0.65, 0.95)).beam([q * (w + 0.12), -0.4, 0], [q * w, h, 0], 0.24, 0.24, { bevel: 0.02 });
        timber(k, k.r(0.7, 0.95)).box(0, h + 0.12, 0, w * 2 + 0.6, 0.26, 0.26, { bevel: 0.02 });
        k.hit(null, () => { for (let j = 0; j < 5; j++) if (k.chance(0.7)) timber(k, k.r(0.6, 1)).box(-1.4 + j * 0.7, h + 0.28, -0.8, 0.3, 0.05, k.r(1.2, 2.2)); });
      }, yaw);
      if (Math.round((s - 4) / 5.2) % 2 === 0) k.at(p[0], p[1], p[2], () => {
        k.hit(null, () => { k.steel('#3a3a38', 0.6).cyl([1.18, 2.62, 0], [1.18, 2.95, 0], 0.02, 0.02, 6); k.use(k.s.glow, [1, 0.62, 0.26]).cyl([1.18, 2.42, 0], [1.18, 2.6, 0], 0.055, 0.055, 10, { caps: true }); k.steel('#3a3a38', 0.6).cyl([1.18, 2.6, 0], [1.18, 2.64, 0], 0.1, 0.06, 10, { caps: true }); });
        k.light({ type: 'point', pos: [1.0, 2.45, 0], color: '#ffb066', intensity: 0.7, range: 13, bake: true, realtime: true });
      }, yaw);
    }
    // Narrow gauge
    const q0 = at(-3), q1 = at(L - 9);
    k.hit(null, () => k.detail(70, () => { for (const o of [-0.38, 0.38]) k.steel('#5a4234', 0.9).beam([q0[0] - uz * o, q0[1] + 0.12, q0[2] + ux * o], [q1[0] - uz * o, q1[1] + 0.12, q1[2] + ux * o], 0.05, 0.09, { up: [0, 1, 0] }); for (let s = -3; s < L - 9; s += 0.9) { const p = at(s); k.at(p[0], p[1] + 0.04, p[2], () => timber(k, k.r(0.5, 0.8)).box(0, 0, 0, 1.15, 0.1, 0.18), yaw); } }));
    // Ore cart left at the shaft
    { const p = at(hub - 3.4); k.at(p[0] + 1.7 * -uz, p[1], p[2] + 1.7 * ux, () => { k.solid = 'metal'; k.steel('#6b4c3a', 0.85); for (const s of [-1, 1]) { k.quad([-0.42, 0.42, s * 0.7], [0.42, 0.42, s * 0.7], [0.55, 1.2, s * 0.85], [-0.55, 1.2, s * 0.85], { back: true }); k.quad([s * 0.42, 0.42, -0.7], [s * 0.42, 0.42, 0.7], [s * 0.55, 1.2, 0.85], [s * 0.55, 1.2, -0.85], { back: true }); for (const z of [-0.42, 0.42]) k.cyl([s * 0.34, 0.2, z], [s * 0.42, 0.2, z], 0.19, 0.19, 12, { caps: true }); } k.box(0, 0.4, 0, 0.84, 0.05, 1.4); }, yaw + 24); k.solid = 'wood'; }
    // Shaft: cribbing at the collar, rings on the way down
    const c = MESA + 1.2, w = MINE.w / 2 + 0.16;
    for (let r = 0; r < 5; r++) for (const s of [-1, 1]) { const y = c - 1.6 + r * 0.42; timber(k, k.r(0.7, 1)).box(s * w, y, 0, 0.3, 0.4, w * 2 + 0.8); timber(k, k.r(0.7, 1)).box(0, y + 0.02, s * w, w * 2 + 0.8, 0.38, 0.3); }
    for (let y = 15; y < c - 4; y += 4.6) for (const s of [-1, 1]) { timber(k, k.r(0.6, 0.85)).box(s * (w - 0.1), y, 0, 0.26, 0.28, w * 2); timber(k, k.r(0.6, 0.85)).box(0, y, s * (w - 0.1), w * 2, 0.28, 0.26); }
    // Headframe: four legs, two back braces, the wheel under a small roof
    const t = c + 9.6;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) timber(k, k.r(0.75, 1)).beam([sx * (w + 0.8), c - 1.6, sz * (w + 0.8)], [sx * 1.5, t, sz * 1.5], 0.36, 0.36, { bevel: 0.03 });
    for (const sx of [-1, 1]) timber(k, 0.85).beam([sx * 1.4, t - 0.4, 1.5], [sx * 2.6, c - 1.6, 11], 0.34, 0.34);
    for (const s of [-1, 1]) { timber(k, 0.9).box(0, t, s * 1.5, 4, 0.34, 0.34); timber(k, 0.9).box(s * 1.5, t + 0.3, 0, 0.34, 0.34, 4); const y = c + 5.6, r = lerp(w + 0.8, 1.5, (y - c + 1.6) / 11.2); timber(k, 0.85).box(0, y, s * r, r * 2 + 0.5, 0.28, 0.2); timber(k, 0.85).box(s * r, y + 0.25, 0, 0.2, 0.28, r * 2 + 0.5); }
    k.steel('#5a4234', 0.9).tube(Array.from({ length: 25 }, (_, i): P3 => [Math.cos((i / 24) * Math.PI * 2) * 0.95, t + 1.35 + Math.sin((i / 24) * Math.PI * 2) * 0.95, 0]), 0.06, 6, { closed: true });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI; k.beam([Math.cos(a) * 0.92, t + 1.35 + Math.sin(a) * 0.92, 0], [-Math.cos(a) * 0.92, t + 1.35 - Math.sin(a) * 0.92, 0], 0.04, 0.05); }
    k.cyl([0, t + 1.35, -0.7], [0, t + 1.35, 0.7], 0.07, 0.07, 10, { caps: true });
    for (const s of [-1, 1]) for (const e of [-1, 1]) timber(k, 0.85).beam([e * 1.5, t + 0.3, s * 0.7], [0, t + 1.5, s * 0.7], 0.2, 0.22);
    k.tex('rusty_corrugated_iron', { variation: 0.5 }, 0.8); for (const s of [-1, 1]) k.quad([-1.9, t + 2.3, s * 1.9], [1.9, t + 2.3, s * 1.9], [1.9, t + 3.1, 0], [-1.9, t + 3.1, 0], { back: true });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) timber(k, 0.8).beam([sx * 1.6, t, sz * 1.6], [sx * 1.6, t + 2.42, sz * 1.6], 0.16, 0.16);
    const m = at(0), e = at(L - 11);
    k.opening(m[0], m[1] + 1.7, m[2], 3, 2.9, yaw); k.opening(e[0], e[1] + 1.7, e[2], 3, 2.9, yaw); k.opening(0, c + 0.6, 0, MINE.w - 0.2, MINE.w - 0.2, 0, -90);
  },
});

// ───────── huts under the ledge

const huts = prefab({
  id: 'canyon_huts', en: 'Masonry huts', tr: 'Taş kulübeler', cat: 'building', tags: ['ruin', 'canyon'], params: [seed(5)], tex: ['red_sandstone_wall', 'wood_planks_grey'],
  build(k) {
    const wall = (s = 1): Kit => k.tex('red_sandstone_wall', { variation: 0.5, scale: 2.4 }, [1.02 * s, 0.74 * s, 0.56 * s]);
    /** One wall of a room as a plate with holes, the crown broken. Local x along the wall, front towards +z. */
    const plate = (w: number, h: number, holes: [number, number, number, number][], ruin: number): void => {
      const n = Math.max(3, Math.round(w / 0.7)), topEdge: [number, number][] = [];
      let y = h; for (let i = n; i >= 0; i--) { if (k.chance(0.5)) y = h - k.r(0, ruin); topEdge.push([-w / 2 + (i / n) * w, y]); }
      wall(k.r(0.86, 1.02)).poly([[-w / 2, -0.8], [w / 2, -0.8], ...topEdge], holes.map(([cx, cy, a, b]) => [[cx - a / 2, cy - b / 2], [cx + a / 2, cy - b / 2], [cx + a / 2, cy + b / 2], [cx - a / 2, cy + b / 2]]), 0.42, { bevel: 0.03 });
      for (const [cx, cy, a, b] of holes) k.at(0, 0, 0, () => timber(k, 0.8).box(cx, cy + b / 2 + 0.06, 0, a + 0.5, 0.14, 0.46));
    };
    const room = (x: number, z: number, w: number, d: number, h: number, yaw: number, front: [number, number, number, number][], back: [number, number, number, number][], side: [number, number, number, number][], ruin: number, roof: number): void => {
      k.at(x, 0, z, () => {
        k.solid = 'rock'; k.at(0, 0, d / 2, () => plate(w, h, front, ruin)); k.at(0, 0, -d / 2, () => plate(w, h + 0.2, back, ruin * 0.6));
        for (const s of [-1, 1]) k.at(s * (w / 2 - 0.02), 0, 0, () => plate(d, h + 0.1, side, ruin * 0.8), 90);
        k.solid = 'wood'; for (let q = -w / 2 + 0.5; q < w / 2 - 0.2; q += 0.75) if (k.chance(roof)) timber(k, k.r(0.8, 1.1)).cyl([q, h - 0.3, -d / 2 - 0.35], [q + k.r(-0.1, 0.1), h - 0.32, d / 2 + k.r(0.3, 0.6)], 0.09, 0.08, 8, { caps: true });
        if (roof > 0.9) { k.solid = 'rock'; k.tex('red_sandstone_wall', { variation: 0.5, scale: 2.4 }, [0.8, 0.52, 0.38]).box(0, h - 0.12, 0, w - 0.4, 0.2, d - 0.4); }
      }, yaw);
    };
    room(-12.5, -3.2, 6.4, 4.2, 3.2, 6, [[-1.4, 1.35, 1.5, 2.7], [1.6, 1.7, 1.3, 1.3]], [], [[0, 1.7, 1.3, 1.3]], 0.9, 0.5);
    room(-4.6, -3.8, 5.2, 4.4, 6.6, -3, [[0, 1.35, 1.6, 2.7], [0, 4.8, 1.9, 1.9]], [], [[0, 4.8, 1.7, 1.7]], 0.5, 0.96);
    room(3.6, -3.1, 7.2, 4.6, 2.9, 2, [[-2, 1.3, 1.5, 2.6], [1.6, 1.6, 1.8, 1.3]], [], [], 1.4, 0.3);
    room(12.4, -2.6, 5.4, 4, 3.4, -9, [[0.3, 1.5, 2.1, 3]], [], [[0.2, 1.7, 1.2, 1.2]], 1.6, 0.2);
    // loose stones, a ladder, a parapet along the edge
    k.solid = 'rock'; for (let i = 0; i < 40; i++) wall(k.r(0.7, 1)).chunk(k.r(-17, 17), 0.12, k.r(-1, 2.6), k.r(0.25, 0.6), k.r(0.2, 0.4), k.r(0.2, 0.5));
    for (const [a, b, h] of [[-19, -9.5, 0.9], [-1.5, 8, 0.6], [11, 17, 0.8]] as const) k.at((a + b) / 2, 0, 3.6, () => plate(b - a, h, [], 0.4));
    k.solid = 'wood'; for (const s of [-0.26, 0.26]) timber(k, 1.1).beam([-7.9 + s, 0, 0.6], [-7.7 + s, 3.7, -1.2], 0.08, 0.08); for (let y = 0.4; y < 3.6; y += 0.42) timber(k, 1.1).box(-7.88 + y * 0.05, y, 0.6 - y * 0.486, 0.62, 0.06, 0.06);
    k.opening(-4.6, 4.8, -1.6, 1.8, 1.8, 0);
  },
});

registerPrefabs([rocks('canyon_rock', 'Canyon stone', 'Kanyon kayası', rockTiles, [42, 140]), rocks('canyon_far', 'Distant butte', 'Uzak tepe', farRocks, []), trestle, mine, huts]);
void RAIL; void LEDGE;
