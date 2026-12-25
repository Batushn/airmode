// Pieces that exist only in this canyon: the stone itself (generated offline, see bake/), the timber trestle, the mine and the adobe huts under the ledge.
import * as THREE from 'three';
import type { PrefabContext, PrefabDef, PrefabPart } from '../../core/types';
import { num, prefab, seed } from '../../world/prefabs/industrial/define';
import { lerp, type Kit, type P3 } from '../../world/prefabs/industrial/kit';
import { rails } from '../../world/prefabs/industrial/rail';
import { registerPrefabs } from '../../world/prefabs/registry';
import { decode, skirt, type Chunk, type Tile } from './codec';
import rockText from './data/rock.txt?raw';
import farText from './data/far.txt?raw';
import { DRIFT, driftHeight, LEDGE, MESA, MINE, RAIL, TRESTLE } from './layout';

// ───────── stone

let tiles: Tile[] | undefined, far: Tile[] | undefined;
export const rockTiles = (): Tile[] => (tiles ??= decode(rockText));
export const farRocks = (): Tile[] => (far ??= decode(farText));
/** Edge of a tile, and per level the depth of its skirt and how close to the border an edge has to be to get one. */
const TILE = 48, RANGES = [46, 155], SLIM = [0.1, 0.3, 0.7], SKIRTS = [0.5, 0.9, 2.2], REACH = [0.6, 1, 1.8];
/** Tiles stand this much below zero, so that nothing of them counts as a floor that keeps the grass away. */
export const SINK = 60;

function geometry(c: Chunk, sink: number, dx = 0, dz = 0): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), n = c.position.length / 3, p = new Float32Array(c.position), wear = new Uint8Array(n * 4), color = new Uint8Array(c.color);
  for (let i = 0; i < n; i++) { p[i * 3 + 1]! += sink; wear[i * 4] = c.color[i * 4 + 3]! * (1 - 0.8 * Math.min(1, Math.max(0, (c.normal[i * 3 + 1]! / 127 - 0.6) * 4))); wear[i * 4 + 2] = 128; wear[i * 4 + 3] = 255; color[i * 4 + 3] = 255; p[i * 3]! += dx; p[i * 3 + 2]! += dz; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(c.normal, 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(color, 4, true)); g.setAttribute('aWear', new THREE.BufferAttribute(wear, 4, true));
  g.setIndex(new THREE.BufferAttribute(c.index, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
/** The same a little thinner, for the shadow map: levels of detail differ by decimetres and would throw shadows on each other. */
function slimmer(g: THREE.BufferGeometry, by: number): THREE.BufferGeometry {
  const o = new THREE.BufferGeometry(), p = (g.getAttribute('position').array as Float32Array).slice(), n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) { p[i * 3]! -= n.getX(i) * by; p[i * 3 + 1]! -= n.getY(i) * by; p[i * 3 + 2]! -= n.getZ(i) * by; }
  o.setAttribute('position', new THREE.BufferAttribute(p, 3)); o.setIndex(g.index); o.boundingBox = g.boundingBox; o.boundingSphere = g.boundingSphere;
  return o;
}
/** The scan is a dark, saturated cliff. The colour in the vertices is at most one, so the brightness comes from here. Sand (the overlay) lies on what is flat. */
function stone(ctx: PrefabContext): THREE.Material {
  const m = ctx.material('cliff_side', { scale: 9.6, vertexColors: true, variation: 0.4, normalScale: 0.9, overlay: { texture: 'dirt_floor', amount: 0.52, scale: 3, level: 1 } }) as THREE.MeshStandardMaterial;
  m.color.setRGB(2.1, 2, 2.3);
  return m;
}
const rock: PrefabDef = {
  id: 'canyon_rock', name: { en: 'Canyon stone', tr: 'Kanyon kayası' }, category: 'nature', tags: ['rock', 'canyon'], params: [num('tile', 'Tile', 'Parça', 0, 0, 999)],
  needs: () => ({ textures: ['cliff_side', 'dirt_floor'] }),
  build(ctx, p) {
    // Tiles out of reach come without the finest level. All stand at the origin: the texture is laid out in the space of the object and shall run on from tile to tile
    const t = rockTiles()[Number(p.tile)] ?? rockTiles()[0]!, material = stone(ctx), n = t.levels.length, off = 3 - n, far = (i: number): number => RANGES[i + off]!;
    const geo = t.levels.map((l, i) => geometry(skirt(l, TILE, SKIRTS[i + off]!, REACH[i + off]!), SINK, t.x, t.z));
    const parts: PrefabPart[] = geo.map((g, i) => ({ geometry: g, material, castShadow: true, caster: slimmer(g, SLIM[i + off]!), receiveShadow: true, range: [i ? far(i - 1) : 0, i === n - 1 ? 1e5 : far(i)] }));
    return { parts, colliders: [{ shape: 'mesh', geometry: geometry(t.levels[0]!, SINK, t.x, t.z), material: 'rock' }], bounds: geo[0]!.boundingBox!.clone() };
  },
};
/** Heading, distance, which one, turned by, size, height of the foot: low mesas just outside the flying area, the big ones on the horizon. The first one takes the railway in. */
const HORIZON: [number, number, number, number, number, number][] = [
  [73.7, 640, 0, 8, 0.62, 41], [24, 760, 3, 75, 0.5, 40], [-31, 860, 1, 30, 0.6, 44], [104, 900, 4, 40, 0.62, 39], [138, 740, 3, 160, 0.42, 39], [172, 880, 2, 20, 0.62, 43], [248, 760, 0, 115, 0.5, 44], [274, 980, 1, 80, 0.66, 42], [328, 700, 4, 200, 0.42, 45], [2, 1050, 0, 95, 0.7, 42],
  [-22, 1450, 1, 20, 1, 44], [-6, 1900, 2, 65, 1.25, 52], [11, 2500, 0, 10, 1.5, 60], [36, 1500, 4, 40, 1.05, 40], [52, 2100, 3, 100, 1.3, 56], [64, 1350, 1, 200, 1.1, 50], [94, 2300, 0, 60, 1.4, 65], [121, 1500, 2, 250, 1, 42],
  [152, 2200, 3, 20, 1.5, 54], [184, 1700, 4, 130, 1.2, 49], [201, 1400, 1, 300, 0.9, 45], [226, 2400, 0, 150, 1.5, 62], [259, 1450, 2, 15, 1.15, 42], [285, 2100, 4, 220, 1.4, 64], [329, 2400, 1, 110, 1.5, 70],
];
const horizon: PrefabDef = {
  id: 'canyon_horizon', name: { en: 'Distant mesas', tr: 'Uzak mesalar' }, category: 'nature', tags: ['rock', 'canyon'], params: [num('side', 'Quarter', 'Çeyrek', 0, 0, 3)],
  needs: () => ({ textures: ['cliff_side', 'dirt_floor'] }),
  build(ctx, p) {
    const material = stone(ctx), parts: PrefabPart[] = [], bounds = new THREE.Box3();
    for (const [h, d, i, turn, s, y] of HORIZON) {
      if (Math.floor((((h + 45 + 360) % 360) / 90)) !== Number(p.side)) continue;
      const t = farRocks()[i]!, g = geometry(t.levels[d > 1200 ? 1 : 0]!, 0, t.x, t.z), a = (h * Math.PI) / 180;
      const matrix = new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(a) * d, y, -Math.cos(a) * d), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (turn * Math.PI) / 180), new THREE.Vector3(8 * s, 8 * s, 8 * s));
      parts.push({ geometry: g, material, matrix, castShadow: false, receiveShadow: false }); bounds.union(g.boundingBox!.clone().applyMatrix4(matrix));
    }
    return { parts, colliders: [], bounds };
  },
};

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

/** Two rusty plate girders over the slot, without a parapet and with holes where sleepers were. */
const girder = prefab({
  id: 'canyon_girder', en: 'Plate girder bridge', tr: 'Dolu gövdeli köprü', cat: 'structure', tags: ['bridge', 'railway', 'canyon'], params: [num('length', 'Length (m)', 'Uzunluk (m)', 28, 8, 40), seed(4)], tex: ['wood_planks_grey'],
  build(k, p) {
    const L = p.n('length'), D = 0.438; k.solid = 'metal';
    for (const s of [-0.95, 0.95]) {
      k.steel('#6b4334', 0.85).box(0, D - 0.95, s, L, 1.3, 0.05); for (const y of [-0.3, -1.6]) k.box(0, D + y, s, L, 0.06, 0.42);
      for (let q = -L / 2 + 0.7; q < L / 2; q += 1.75) k.hit(null, () => k.steel('#6b4334', 0.95).box(q, D - 0.95, s, 0.05, 1.24, 0.34));
    }
    for (let q = -L / 2 + 1.5; q < L / 2; q += 3.5) k.steel('#5c3b2f', 0.9).box(q, D - 1.1, 0, 0.12, 0.5, 1.9);
    for (let q = -L / 2 + 0.2; q < L / 2; q += 0.56) if (!k.chance(0.16)) k.hit(null, () => timber(k, k.r(0.6, 1.05)).box(q, D - 0.14, k.r(-0.06, 0.06), 0.25, 0.24, 2.7));
    k.cbox(0, D - 0.13, 0, L, 0.2, 2.6, 'wood'); k.at(0, D, 0, () => rails(k, -L / 2, L / 2, 0, 0.9));
    // stone seats
    k.hit('rock', () => { for (const s of [-1, 1]) k.tex('cliff_side', { scale: 2.5 }, 1.6).box(s * (L / 2 - 0.8), D - 2.4, 0, 1.8, 1.7, 3.6, { bevel: 0.08 }); });
  },
});

/** Telegraph line along the track: a row of poles with cross arms, glass insulators and what is left of the wires. Starts at the origin, runs along +x. */
const poles = prefab({
  id: 'canyon_poles', en: 'Telegraph line', tr: 'Telgraf hattı', cat: 'structure', tags: ['railway', 'old', 'canyon'], params: [num('count', 'Poles', 'Direk', 4, 2, 8), num('span', 'Span (m)', 'Açıklık (m)', 38, 20, 60), seed(6)], tex: ['wood_planks_grey'],
  build(k, p) {
    const n = Math.round(p.n('count')), span = p.n('span'), arms = [-0.95, -0.55, 0.55, 0.95], tip: P3[][] = [];
    for (let i = 0; i < n; i++) {
      const x = i * span + k.r(-1.2, 1.2), z = k.r(-0.25, 0.25), lx = k.r(-0.35, 0.35), lz = k.r(-0.3, 0.3), h = k.r(6.9, 7.5), at = (y: number): P3 => [x + (lx * y) / h, y, z + (lz * y) / h];
      k.solid = 'wood'; timber(k, k.r(0.75, 1)).cyl(at(-2.6), at(h), 0.15, 0.1, 9, { caps: true });
      const a = at(h - 0.55), tilt = k.r(-0.07, 0.07);
      k.hit(null, () => {
        timber(k, 0.9).beam([a[0] + 0.12, a[1] - 1.15 * tilt, a[2] - 1.15], [a[0] + 0.12, a[1] + 1.15 * tilt, a[2] + 1.15], 0.09, 0.12); for (const s of [-1, 1]) k.steel('#5a4234', 0.9).beam([a[0] + 0.1, a[1] - 0.62, a[2]], [a[0] + 0.1, a[1] - 0.04, a[2] + s * 0.6], 0.012, 0.035);
        tip.push(arms.map((s) => [a[0] + 0.12, a[1] + 0.2 + s * tilt, a[2] + s]));
        k.detail(120, () => { for (const t of tip[i]!) { k.steel('#5a4234', 0.8).cyl([t[0], t[1] - 0.16, t[2]], [t[0], t[1], t[2]], 0.012, 0.012, 5); k.steel('#5f8f86', 0.05).cyl([t[0], t[1] - 0.06, t[2]], [t[0], t[1] + 0.04, t[2]], 0.04, 0.026, 8, { caps: true }); } });
      });
    }
    k.hit(null, () => { for (let i = 0; i + 1 < n; i++) for (let w = 0; w < 4; w++) {
      const a = tip[i]![w]!, b = tip[i + 1]![w]!, sag = k.r(0.7, 1.1), broken = k.chance(0.28), end = broken ? k.r(0.12, 0.2) : 1, m = broken ? 5 : 12;
      k.steel('#3b3028', 0.6).tube(Array.from({ length: m + 1 }, (_, j): P3 => { const t = (j / m) * end; return [lerp(a[0], b[0], t), Math.max(0.02, broken ? a[1] - 6.8 * (j / m) ** 1.4 : lerp(a[1], b[1], t) - sag * 4 * t * (1 - t)), lerp(a[2], b[2], t)]; }), 0.011, 3);
    } });
  },
});

/** Water tank for steam engines: a tub of staves on a timber stand, with the spout towards the track (local +z). */
const tank = prefab({
  id: 'canyon_tank', en: 'Timber water tank', tr: 'Ahşap su kulesi', cat: 'structure', tags: ['railway', 'old', 'canyon'], params: [seed(2)], tex: ['wood_planks_grey', 'rusty_corrugated_iron'],
  build(k) {
    const H = 6.4, R = 2.75, T = 4.3, n = 34, ring = (r: number, a: number, y: number): P3 => [Math.cos(a) * r, y, Math.sin(a) * r];
    k.solid = 'wood';
    for (const x of [-1.75, 0, 1.75]) for (const z of [-1.75, 0, 1.75]) { timber(k, k.r(0.7, 0.95)).beam([x * 1.16, -1.2, z * 1.16], [x, H - 0.5, z], 0.3, 0.3, { bevel: 0.02 }); k.hit('rock', () => k.tex('cliff_side', { scale: 2.5 }, 1.5).box(x * 1.14, 0, z * 1.14, 0.75, 0.5, 0.75, { bevel: 0.06 })); }
    for (const s of [-1, 1]) for (const [y0, y1] of [[0.5, 3], [3.1, 5.7]] as const) for (const d of [-1, 1]) {
      const f = (y: number): number => 1.75 * lerp(1.16, 1, (y + 1.2) / (H + 0.7)) + 0.17;
      timber(k, k.r(0.65, 0.9)).beam([d * f(y0), y0, s * f(y0)], [-d * f(y1), y1, s * f(y1)], 0.08, 0.22, { up: [0, 0, 1], caps: false }); timber(k, k.r(0.65, 0.9)).beam([s * f(y0), y0, d * f(y0)], [s * f(y1), y1, -d * f(y1)], 0.08, 0.22, { up: [1, 0, 0], caps: false });
    }
    for (const x of [-1.75, 0, 1.75]) timber(k, k.r(0.7, 0.9)).box(x, H - 0.33, 0, 0.32, 0.36, 5.3);
    for (let i = 0; i < 13; i++) k.hit(null, () => timber(k, k.r(0.65, 1)).box(0, H - 0.09, -2.7 + i * 0.45, 5.7 - Math.abs(i - 6) * 0.12, 0.12, 0.38));
    k.cbox(0, H - 0.09, 0, 5.4, 0.14, 5.4, 'wood');
    // The tub: staves held by hoops, dark where it leaked
    k.hit(null, () => {
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, w = ((Math.PI * 2 * R) / n) * 1.02, wet = k.chance(0.2) ? 0.55 : 1; k.at(...ring(R, a, H), () => timber(k, k.r(0.8, 1.1) * wet).box(0, T / 2, 0, 0.1, T + k.r(-0.03, 0.05), w), (-a * 180) / Math.PI); }
      for (const y of [0.35, 0.95, 1.65, 2.5, 3.5]) k.steel('#5a3a2c', 0.9).tube(Array.from({ length: 33 }, (_, i) => ring(R + 0.065, (i / 32) * Math.PI * 2, H + y)), 0.03, 4, { closed: true });
      k.tex('rusty_corrugated_iron', { variation: 0.5 }, 0.85); const seg = 16; for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2; k.quad(ring(R + 0.35, b, H + T - 0.05), ring(R + 0.35, a, H + T - 0.05), ring(0.12, a, H + T + 1.35), ring(0.12, b, H + T + 1.35), { back: true }); }
    });
    k.ccyl([0, H, 0], [0, H + T, 0], R + 0.05, R + 0.05, 14, 'wood'); k.ccyl([0, H + T - 0.05, 0], [0, H + T + 1.35, 0], R + 0.35, 0.12, 12, 'metal');
    k.solid = 'metal'; k.steel('#4d3a30', 0.85).cyl([0, H + 0.5, R], [0, H + 0.5, R + 1], 0.16, 0.16, 12); k.steel('#4d3a30', 0.85).cyl([0, H + 0.55, R + 0.95], [0, H + 2.4, R + 1.75], 0.15, 0.19, 12, { caps: true });
    k.hit(null, () => { k.steel('#4d3a30', 0.8).tube([[0, H + 2.35, R + 1.7], [0, H + T + 0.1, R + 0.4]], 0.018, 4); k.steel('#5a3a2c', 0.8).tube([[0.35, H + 2.2, R + 1.6], [0.36, H - 1.6, R + 1.55]], 0.014, 4); });
    for (const s of [-0.24, 0.24]) timber(k, 0.9).beam([R * 0.72 + 0.6 + s, 0, -R * 0.72 - 0.9 - s], [R * 0.72 + 0.1 + s, H + T, -R * 0.72 - 0.1 - s], 0.07, 0.09);
    k.hit(null, () => { for (let y = 0.4; y < H + T; y += 0.42) { const t = y / (H + T), cx = R * 0.72 + lerp(0.6, 0.1, t), cz = -R * 0.72 - lerp(0.9, 0.1, t); timber(k, 0.9).beam([cx - 0.26, y, cz + 0.26], [cx + 0.26, y, cz - 0.26], 0.05, 0.05); } });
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
    const lx = DRIFT.w / 2 - 0.57;
    for (let s = 4; s < L - 8; s += 5.2) {
      if (Math.abs(s - hub) < MINE.room + 0.6) continue;
      const p = at(s), h = driftHeight(s / L) - 0.32, ly = h - 0.46;
      k.at(p[0], p[1], p[2], () => {
        const w = DRIFT.w / 2 - 0.13;
        for (const q of [-1, 1]) timber(k, k.r(0.65, 0.95)).beam([q * (w + 0.12), -0.4, 0], [q * w, h, 0], 0.24, 0.24, { bevel: 0.02 });
        timber(k, k.r(0.7, 0.95)).box(0, h + 0.12, 0, w * 2 + 0.6, 0.26, 0.26, { bevel: 0.02 });
        k.hit(null, () => { for (let j = 0; j < 5; j++) if (k.chance(0.7)) timber(k, k.r(0.6, 1)).box(w * (-0.87 + j * 0.435), h + 0.28, -0.8, 0.3, 0.05, k.r(1.2, 2.2)); });
      }, yaw);
      if (Math.round((s - 4) / 5.2) % 2 === 0) k.at(p[0], p[1], p[2], () => {
        k.hit(null, () => { k.steel('#3a3a38', 0.6).cyl([lx, ly, 0], [lx, ly + 0.34, 0], 0.02, 0.02, 6); k.use(k.s.lamp('#ffab5e', 9)).cyl([lx, ly - 0.2, 0], [lx, ly - 0.02, 0], 0.055, 0.055, 10, { caps: true }); k.steel('#3a3a38', 0.6).cyl([lx, ly - 0.02, 0], [lx, ly + 0.02, 0], 0.1, 0.06, 10, { caps: true }); });
        k.light({ type: 'point', pos: [lx - 0.18, ly - 0.17, 0], color: '#ffb066', intensity: 90, range: 13, bake: true, realtime: true });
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
    k.opening(m[0], m[1] + DRIFT.h / 2, m[2], DRIFT.w - 0.5, DRIFT.h - 0.5, yaw); k.opening(e[0], e[1] + driftHeight(1) / 2, e[2], DRIFT.w - 0.5, driftHeight(1) - 0.5, yaw); k.opening(0, c + 0.6, 0, MINE.w - 0.2, MINE.w - 0.2, 0, -90);
  },
});

// ───────── huts under the ledge

const huts = prefab({
  id: 'canyon_huts', en: 'Adobe huts', tr: 'Kerpiç kulübeler', cat: 'structure', tags: ['ruin', 'canyon'], params: [seed(5)], tex: ['mud_cracked_dry_03', 'wood_planks_grey'],
  build(k) {
    const wall = (s = 1): Kit => k.tex('mud_cracked_dry_03', { variation: 0.9, scale: 3.4, normalScale: 0.7 }, [0.62 * s, 0.46 * s, 0.38 * s]);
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
        if (roof > 0.9) { k.solid = 'rock'; k.tex('mud_cracked_dry_03', { variation: 0.9, scale: 3.4 }, [0.54, 0.4, 0.33]).box(0, h - 0.12, 0, w - 0.4, 0.2, d - 0.4); }
      }, yaw);
    };
    room(-12.5, -3.2, 6.4, 4.2, 3.2, 6, [[-1.4, 1.35, 1.5, 2.7], [1.6, 1.7, 1.3, 1.3]], [], [[0, 1.7, 1.3, 1.3]], 0.9, 0.5);
    room(-4.6, -3.8, 5.2, 4.4, 6.6, -3, [[0, 1.35, 1.6, 2.7], [0, 4.8, 1.9, 1.9]], [], [[0, 4.8, 1.7, 1.7]], 0.5, 0.96);
    room(3.6, -3.1, 7.2, 4.6, 2.9, 2, [[-2, 1.3, 1.5, 2.6], [1.6, 1.6, 1.8, 1.3]], [], [], 1.4, 0.3);
    room(12.4, -2.6, 5.4, 4, 3.4, -9, [[0.3, 1.5, 2.1, 3]], [], [[0.2, 1.7, 1.2, 1.2]], 1.6, 0.2);
    // loose stones, a ladder, a parapet along the edge
    k.solid = 'rock'; for (let i = 0; i < 40; i++) wall(k.r(0.7, 1)).chunk(k.r(-17, 17), 0.12, k.r(-1, 2.6), k.r(0.25, 0.6), k.r(0.2, 0.4), k.r(0.2, 0.5));
    for (const [a, b, h] of [[-18.4, -15.8, 0.8], [-15.4, -13.2, 0.3], [-11.8, -9.8, 1], [-1.5, 1.6, 0.55], [2.4, 6.2, 0.2], [11, 13.4, 0.8], [14.2, 16.6, 0.3]] as const) k.at((a + b) / 2, 0, 3.5 + k.r(-0.3, 0.2), () => plate(b - a, h, [], 0.5), k.r(-7, 7));
    k.solid = 'wood'; for (const s of [-0.26, 0.26]) timber(k, 1.1).beam([-7.9 + s, 0, 0.6], [-7.7 + s, 3.7, -1.2], 0.08, 0.08); for (let y = 0.4; y < 3.6; y += 0.42) timber(k, 1.1).box(-7.88 + y * 0.05, y, 0.6 - y * 0.486, 0.62, 0.06, 0.06);
    k.opening(-4.6, 4.8, -1.6, 1.8, 1.8, 0);
  },
});

registerPrefabs([rock, horizon, trestle, girder, poles, tank, mine, huts]);
void RAIL; void LEDGE;
