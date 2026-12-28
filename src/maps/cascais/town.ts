// Houses of Cascais: whitewashed walls, stone dressings or painted bands at the corners and the base, shutters, iron balconies, terracotta roofs with a
// tiled eave, some fronts covered with tiles. Origin in the middle of the ground floor, the front looks along -Z.
import type * as THREE from 'three';
import type { MaterialOpts, PrefabParams } from '../../core/types';
import { num, str, flag, type Build, type P3, type Surf } from '../../world/prefabs/urban/lib/build';
import { def, pBool, pLit, pNum, pSeed, pSel } from '../../world/prefabs/urban/lib/def';

export const PAINTS: Record<string, string> = { white: '#f3f1ea', cream: '#efe4c8', ochre: '#dcb056', pink: '#e8c2b0', blue: '#cfdbe6', grey: '#d9d6cf' };
const TRIMS: Record<string, string> = { stone: '#c8bea8', ochre: '#d39a3a', blue: '#3d6ea8', grey: '#8f9193', green: '#5d7f63' };
const SHUTTERS = ['#3b5e4a', '#6a4632', '#2f4f73', '#7b2f2a', '#e9e6dc'];
const TILES: Record<string, string> = { none: '', blue: '#5f87bf', green: '#6f9c8c', yellow: '#d8c27a', white: '#eef0f0' };

const lifted = new WeakMap<object, Map<string, THREE.Material>>();
/** A texture set made brighter: glazed tiles are much lighter than the scan they come from. Vertex colours cannot go above 1, the material can. */
export function bright(b: Build, id: string, o: MaterialOpts, gain: number): Surf {
  const s = b.tex(id, o); if (b.dry) return s;
  let all = lifted.get(b.ctx); if (!all) lifted.set(b.ctx, (all = new Map()));
  const key = `${s.id}*${gain}`; let m = all.get(key);
  if (!m) { const c = (s.material as THREE.MeshStandardMaterial).clone(); c.color.multiplyScalar(gain); m = c; all.set(key, m); }
  return { ...s, id: key, material: m };
}

export interface HouseOpts { w: number; d: number; floors: number; paint: string; trim: string; tiles: string; roof: 'hip' | 'flat' | 'none'; seed: number; lit: number; fh?: number; door?: boolean; balconies?: number }

export interface Kit { wall: Surf; stone: Surf; tile: Surf | null; roof: Surf; glass: Surf; frame: Surf; iron: Surf; dark: Surf; shut: (i: number) => Surf; warm: Surf }
export function kit(b: Build, o: Pick<HouseOpts, 'paint' | 'trim' | 'tiles' | 'lit'>): Kit {
  const tile = TILES[o.tiles] ?? '';
  return {
    // Lime wash is brighter than the scan of plaster it is drawn with; coloured washes a little less
    wall: bright(b, 'white_plaster_02', { tint: PAINTS[o.paint] ?? o.paint, scale: 2.5, variation: 0.4 }, o.paint === 'white' || o.paint === 'cream' ? 1.3 : 1.12),
    stone: o.trim === 'stone' ? b.tex('concrete_wall_001', { tint: TRIMS.stone, scale: 1.6 }) : b.tex('white_plaster_02', { tint: TRIMS[o.trim] ?? o.trim, scale: 2.5 }),
    tile: tile ? bright(b, 'square_tiled_wall', { tint: tile, roughness: 0.35, scale: 1.2 }, 2) : null,
    roof: b.tuv('clay_roof_tiles_02', { tint: '#e0a487', scale: 2.2 }),
    glass: b.pal('#20282c', 0.12, 0.3), frame: b.pal('#ecebe6', 0.5), iron: b.pal('#1d1f20', 0.45, 0.6), dark: b.pal('#121416', 0.9),
    shut: (i) => b.pal(SHUTTERS[i % SHUTTERS.length]!, 0.55), warm: b.pal('#2a2620', 0.5, 0, { color: '#ffcf8a', k: 1.6 * o.lit }),
  };
}

/** One wall with its windows, outside at z = 0 looking along +Z, wall going back to z = -t. Ground floor at y = 0. */
export function facade(b: Build, k: Kit, L: number, floors: number, fh: number, o: { door?: boolean; balconies?: number; seed: number; tiled?: boolean; lit?: number; blind?: boolean }): void {
  const t = 0.34, H = floors * fh, n = Math.max(1, Math.floor((L - 1.4) / 2.7)), gap = L / n, rng = b.ctx.rng(o.seed * 17 + Math.round(L * 10));
  const body = o.tiled && k.tile ? k.tile : k.wall;
  const box = (s: Surf, x0: number, x1: number, y0: number, y1: number, out = 0): void => { if (x1 - x0 > 0.01 && y1 - y0 > 0.01) b.box(s, [x1 - x0, y1 - y0, t + out], [(x0 + x1) / 2, (y0 + y1) / 2, (out - t) / 2]); };
  if (o.blind) { box(body, -L / 2, L / 2, 0, H); return; }
  for (let f = 0; f < floors; f++) {
    const y = f * fh, ground = f === 0, sill = y + (ground ? 0.35 : 0.85), head = y + Math.min(fh - 0.55, ground ? 2.5 : 2.45);
    const holes: [number, number, number, boolean][] = [];
    for (let i = 0; i < n; i++) {
      const cx = -L / 2 + gap * (i + 0.5), door = ground && o.door && i === Math.floor(n / 2), balcony = !ground && f === 1 && (o.balconies ?? 0) > rng(), w = door ? 1.25 : 1.05;
      holes.push([cx, w, door || balcony ? y + 0.02 : sill, balcony]);
    }
    // Strips below and above, piers between the openings
    const low = Math.min(...holes.map((q) => q[2]));
    box(body, -L / 2, L / 2, y, low);
    let x = -L / 2;
    for (const [cx, w, s] of holes) { box(body, x, cx - w / 2, low, head); if (s > low) box(body, cx - w / 2, cx + w / 2, low, s); x = cx + w / 2; }
    box(body, x, L / 2, low, head);
    box(body, -L / 2, L / 2, head, y + fh);
    for (const [i, [cx, w, s, balcony]] of holes.entries()) {
      const h = head - s, inner = -t + 0.09;
      b.shadow(false, () => b.frame(k.stone, w + 0.3, h + 0.15, 0.15, 0.045, [cx, s + h / 2 + 0.07, 0], { outer: true, bottom: 0.15 }));
      // Sill that sticks out, and the opening itself: glass in a white frame, or closed shutters
      if (s > y + 0.1) b.box(k.stone, [w + 0.36, 0.07, 0.12], [cx, s - 0.02, 0.03]);
      const shut = rng() < 0.32 && !(ground && o.door && i === Math.floor(n / 2)), lit = (o.lit ?? 0) > 0 && rng() < 0.35;
      if (shut) b.box(k.shut(Math.floor(rng() * 5) + o.seed), [w, h, 0.05], [cx, s + h / 2, inner]);
      else {
        b.quad(lit ? k.warm : k.glass, [cx - w / 2, s, inner], [cx + w / 2, s, inner], [cx + w / 2, head, inner], [cx - w / 2, head, inner]);
        b.ghost(() => { b.box(k.frame, [w, 0.06, 0.06], [cx, s + h * 0.62, inner + 0.03]); b.box(k.frame, [0.06, h, 0.06], [cx, s + h / 2, inner + 0.03]); });
        // Half open shutters against the reveal
        if (rng() < 0.45) { const c = k.shut(Math.floor(rng() * 5) + o.seed); b.box(c, [0.04, h, w * 0.5], [cx - w / 2 + 0.03, s + h / 2, inner + w * 0.25 + 0.02]); }
      }
      if (balcony) {
        b.box(k.stone, [w + 0.7, 0.1, 0.55], [cx, s - 0.03, 0.27]);
        b.ghost(() => { b.box(k.iron, [w + 0.66, 0.04, 0.04], [cx, s + 0.95, 0.52]); for (let q = 0; q <= 8; q++) b.box(k.iron, [0.018, 0.95, 0.018], [cx - (w + 0.6) / 2 + (q * (w + 0.6)) / 8, s + 0.5, 0.52]); for (const sx of [-1, 1]) b.box(k.iron, [0.03, 0.03, 0.5], [cx + (sx * (w + 0.62)) / 2, s + 0.95, 0.27]); });
      }
    }
  }
  // Band at the base, pilasters at the corners, the cornice under the eave
  b.box(k.stone, [L + 0.1, 1.5, 0.08], [0, -0.45, 0.02]);
  for (const sx of [-1, 1]) b.box(k.stone, [0.4, H, 0.08], [sx * (L / 2 - 0.2), H / 2, 0.02]);
  b.box(k.stone, [L + 0.3, 0.26, 0.24], [0, H - 0.08, 0.08], { bevel: 0.04 });
}

/** Hipped roof with a tiled eave; base at y = 0, `w` along x, `d` along z. */
export function hipRoof(b: Build, k: Kit, w: number, d: number, o: { pitch?: number; over?: number; pyramid?: boolean; surf?: Surf } = {}): number {
  const ov = o.over ?? 0.38, W = w / 2 + ov, D = d / 2 + ov, tan = Math.tan(((o.pitch ?? 27) * Math.PI) / 180), rise = Math.min(W, D) * tan, rx = o.pyramid ? 0 : Math.max(0, W - D), rz = o.pyramid ? 0 : Math.max(0, D - W), s = o.surf ?? k.roof, y = 0.05;
  const A: P3 = [-W, y, -D], B: P3 = [W, y, -D], C: P3 = [W, y, D], Dd: P3 = [-W, y, D], along = W >= D;
  const r0: P3 = along ? [-rx, y + rise, 0] : [0, y + rise, -rz], r1: P3 = along ? [rx, y + rise, 0] : [0, y + rise, rz], end = (p: P3): P3 => ((along ? p[0] : p[2]) < 0 ? r0 : r1);
  // Each face from the eave up to the ridge, counter-clockwise seen from outside; the ends of a hip are triangles
  const faces: [P3, P3, P3, P3][] = ([[A, B], [B, C], [C, Dd], [Dd, A]] as const).map(([p, q]) => [q, p, end(p), end(q)]);
  for (const [p, q, r, u] of faces) b.quad(s, p, q, r, u);
  // Underside of the eave and the row of round tiles at the edge
  b.quad(k.dark, [-W, y - 0.02, D], [W, y - 0.02, D], [W, y - 0.02, -D], [-W, y - 0.02, -D]);
  // the round tiles along the eaves and hips are thinner than a pixel beyond 120 m
  b.lod(0, 120, () => b.ghost(() => { const e = b.pal('#b4643f', 0.7); for (const [p, q] of [[A, B], [B, C], [C, Dd], [Dd, A]] as const) b.tube(e, [[p[0], p[1] + 0.02, p[2]], [q[0], q[1] + 0.02, q[2]]], 0.09, { seg: 5 }); if (!o.pyramid && (rx > 0 || rz > 0)) b.tube(e, [[r0[0], r0[1] + 0.05, r0[2]], [r1[0], r1[1] + 0.05, r1[2]]], 0.1, { seg: 5 }); for (const p of [A, B, C, Dd]) b.tube(e, [[p[0], p[1] + 0.05, p[2]], [end(p)[0], end(p)[1] + 0.05, end(p)[2]]], 0.08, { seg: 5 }); }));
  b.cmesh('brick', (t) => { for (const [p, q, r, u] of faces) t.quad(s, p, q, r, u); });
  return rise;
}

export function house(b: Build, o: HouseOpts): void {
  const k = kit(b, o), fh = o.fh ?? 3.15, H = o.floors * fh, { w, d } = o, rng = b.ctx.rng(o.seed * 7 + 3);
  b.grime = (_x, y) => 0.82 + 0.18 * Math.min(1, Math.max(0, (y + 0.6) / 2.2));
  b.lod(0, 75, () => {
    b.at([0, 0, -d / 2], () => facade(b, k, w, o.floors, fh, { door: o.door ?? true, balconies: o.balconies ?? 0.5, seed: o.seed, tiled: !!k.tile, lit: o.lit }), [0, 180, 0]);
    // Windows on every side: from the air every wall of a house is seen
    b.at([0, 0, d / 2], () => facade(b, k, w, o.floors, fh, { seed: o.seed + 1, balconies: 0.2, lit: o.lit }));
    b.at([w / 2, 0, 0], () => facade(b, k, d, o.floors, fh, { seed: o.seed + 2, balconies: 0, lit: o.lit }), [0, 90, 0]);
    b.at([-w / 2, 0, 0], () => facade(b, k, d, o.floors, fh, { seed: o.seed + 3, balconies: 0, lit: o.lit }), [0, -90, 0]);
  });
  b.lod(75, Infinity, () => {
    b.box(k.wall, [w, H + 1.2, d], [0, H / 2 - 0.6, 0], { skip: 'y' });
    // the windows of all four sides, as the near level has them
    b.shadow(false, () => { for (let f = 0; f < o.floors; f++) for (const [r, L, D] of [[180, w, d], [0, w, d], [90, d, w], [-90, d, w]] as const) { const n = Math.max(1, Math.floor((L - 1.4) / 2.7)); for (let i = 0; i < n; i++) { const cx = -L / 2 + (L / n) * (i + 0.5), y = f * fh + (f ? 0.85 : 0.35); b.at([0, 0, 0], () => b.plane(k.glass, 1.05, 1.6, [cx, y + 0.8, D / 2 + 0.01], [0, 0, 0]), [0, r, 0]); } } });
  });
  b.cbox('concrete', [w, H + 1.2, d], [0, H / 2 - 0.6, 0]);
  b.grime = undefined;
  b.at([0, H, 0], () => {
    if (o.roof === 'hip') hipRoof(b, k, w, d, { pitch: 24 + rng() * 6 });
    else if (o.roof === 'flat') { b.box(k.wall, [w, 0.9, 0.2], [0, 0.45, -d / 2 + 0.1]); b.box(k.wall, [w, 0.9, 0.2], [0, 0.45, d / 2 - 0.1]); b.box(k.wall, [0.2, 0.9, d], [w / 2 - 0.1, 0.45, 0]); b.box(k.wall, [0.2, 0.9, d], [-w / 2 + 0.1, 0.45, 0]); b.box(b.tex('concrete_floor_worn_001', { tint: '#c9c3b6' }), [w - 0.4, 0.06, d - 0.4], [0, 0.03, 0]); b.cbox('concrete', [w, 0.9, d], [0, 0.45, 0]); }
    if (o.roof !== 'none' && rng() < 0.7) { const cx = (rng() - 0.5) * w * 0.5, cz = (rng() - 0.5) * d * 0.4; b.box(k.wall, [0.7, 2.6, 0.55], [cx, 1.3, cz], { c: 'concrete' }); b.lod(0, 120, () => { b.box(k.stone, [0.9, 0.12, 0.75], [cx, 2.66, cz]); b.box(k.roof, [0.95, 0.08, 0.8], [cx, 2.95, cz], { rot: [0, 0, 8] }); b.box(k.dark, [0.5, 0.2, 0.35], [cx, 2.8, cz]); }); }
  });
}

const hp = (p: PrefabParams): HouseOpts => ({ w: num(p, 'width', 9), d: num(p, 'depth', 10), floors: num(p, 'floors', 2), paint: str(p, 'paint', 'white'), trim: str(p, 'trim', 'stone'), tiles: str(p, 'tiles', 'none'), roof: str(p, 'roof', 'hip') as HouseOpts['roof'], seed: num(p, 'seed', 1), lit: num(p, 'lit', 0), balconies: flag(p, 'balcony', true) ? 0.6 : 0 });
const sel = (o: Record<string, string>): Record<string, [string, string]> => Object.fromEntries(Object.keys(o).map((k) => [k, [k, k]]));

/** The town hall on the square by the beach: three floors, tiled panels between the windows, a balcony along the first floor, a small bell turret. */
function hall(b: Build): void {
  const w = 26, d = 14, fh = 4, o: HouseOpts = { w, d, floors: 3, paint: 'white', trim: 'stone', tiles: 'none', roof: 'hip', seed: 5, lit: 0 }, k = kit(b, o), tiles = bright(b, 'square_tiled_wall', { tint: '#5a7fb6', roughness: 0.3, scale: 1.2 }, 1.8);
  b.at([0, 0, -d / 2], () => {
    facade(b, k, w, 3, fh, { door: true, balconies: 0, seed: 3 });
    // Panels of tiles between the upper windows, a portal of stone, the long balcony
    const n = Math.floor((w - 1.4) / 2.7), gap = w / n;
    for (let i = 0; i <= n; i++) for (const f of [1, 2]) { const x = -w / 2 + gap * i, pw = gap - 1.6; if (i > 0 && i < n) b.box(tiles, [pw, 2.2, 0.03], [x, f * fh + 1.6, 0.02]); }
    b.box(k.stone, [3.4, 3.6, 0.3], [0, 1.6, 0.12]); b.box(k.dark, [1.8, 2.8, 0.35], [0, 1.4, 0.1]);
    b.box(k.stone, [w - 2, 0.14, 0.9], [0, fh + 0.02, 0.45]);
    b.ghost(() => { b.box(k.iron, [w - 2.1, 0.05, 0.05], [0, fh + 1.0, 0.88]); for (let q = 0; q <= 60; q++) b.box(k.iron, [0.02, 0.95, 0.02], [-(w - 2.1) / 2 + (q * (w - 2.1)) / 60, fh + 0.52, 0.88]); });
  }, [0, 180, 0]);
  b.at([0, 0, d / 2], () => facade(b, k, w, 3, fh, { seed: 4 }));
  for (const sx of [-1, 1]) b.at([sx * w / 2, 0, 0], () => facade(b, k, d, 3, fh, { seed: 5 + sx }), [0, sx * 90, 0]);
  b.cbox('concrete', [w, 3 * fh + 1.2, d], [0, 1.5 * fh - 0.6, 0]);
  b.at([0, 3 * fh, 0], () => hipRoof(b, k, w, d, { pitch: 25 }));
  // Bell turret on the ridge
  b.at([0, 3 * fh + 3.6, -1], () => { b.box(k.wall, [1.6, 2.4, 1.2], [0, 1.2, 0], { c: 'concrete' }); b.box(k.dark, [0.7, 1.2, 1.3], [0, 1.4, 0]); b.box(k.stone, [2, 0.2, 1.6], [0, 2.5, 0]); b.cyl(b.pal('#2f3436', 0.4, 0.6), [0.5, 0.05], 1, [0, 3.1, 0]); });
  // Flag pole above the balcony
  b.ghost(() => b.cyl(k.iron, 0.04, 5, [0, fh * 3 + 0.6, -d / 2 - 0.4], { rot: [-30, 0, 0] }));
}

export const TOWN_PREFABS = [
  def('cs_house', ['Cascais house', 'Cascais evi'], 'urban', [pNum('width', ['Width', 'Genişlik'], 9, 5, 40, 0.5), pNum('depth', ['Depth', 'Derinlik'], 10, 6, 20, 0.5), pNum('floors', ['Floors', 'Kat'], 2, 1, 5), pSel('paint', ['Walls', 'Duvar'], 'white', sel(PAINTS)), pSel('trim', ['Dressings', 'Kenar taşı'], 'stone', sel(TRIMS)), pSel('tiles', ['Tiled front', 'Çini cephe'], 'none', sel(TILES)), pSel('roof', ['Roof', 'Çatı'], 'hip', { hip: ['Tiled', 'Kiremit'], flat: ['Terrace', 'Teras'] }), pBool('balcony', ['Balconies', 'Balkon'], true), pLit(), pSeed()], (b, p) => house(b, hp(p)), ['city', 'cascais']),
  def('cs_hall', ['Cascais town hall', 'Cascais belediye binası'], 'urban', [], hall, ['city', 'cascais', 'landmark']),
];
