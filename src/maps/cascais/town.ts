// Houses of Cascais: lime wash a little off white or in faded ochre, pink and grey-blue, a painted or stone socle, stone or painted dressings round
// the openings, wooden shutters, roller blinds or inner shutters, iron balconies, terracotta roofs with two rows of eave tiles (the beiral), chimneys,
// gutters, some fronts covered with tiles. Terraces share their side walls; behind most houses lies a walled yard with a gate to the back lane.
// Origin in the middle of the ground floor, the front looks along -Z. The ground below is the plane g0 + gx x + gz z (metres below the floor are negative).
import type * as THREE from 'three';
import type { MaterialOpts, PrefabParams } from '../../core/types';
import { flag, num, str, type Build, type P2, type P3, type Surf } from '../../world/prefabs/urban/lib/build';
import { def, pBool, pLit, pNum, pSeed, pSel } from '../../world/prefabs/urban/lib/def';
import { noise3 } from '../../world/vegetation/rand';

export const PAINTS: Record<string, string> = { white: '#eee6d5', cream: '#e8d8b8', ochre: '#d3a55c', yellow: '#dcc07e', pink: '#dcb7a2', rose: '#c99a8a', blue: '#c6cfd2', grey: '#d0cbbf', green: '#c0c8ad' };
const TRIMS: Record<string, string> = { stone: '#c0b59e', ochre: '#b99a66', blue: '#4b6a8e', grey: '#8f9190', green: '#5d7a62', white: '#e6e0d2' };
const SHUTTERS = ['#3d5a46', '#5a3c2a', '#3f5466', '#ddd8ca', '#6a332c', '#2f4a3a', '#7a6a55', '#8a9a8e'];
const TILES: Record<string, string> = { none: '', blue: '#8ea3c0', green: '#93ab9c', yellow: '#d6c697', white: '#e6e7e2' };
/** Socle colours: stone, sand, the blue and ochre bands of the coast, grey cement, a dark green. */
const SOCLES = ['#a39b8b', '#bcae92', '#58718c', '#c0954f', '#8d8f8a', '#61705f'];
const ROOFS: P3[] = [[1, 1, 1], [0.93, 0.91, 0.89], [1.02, 0.95, 0.88], [0.84, 0.82, 0.81], [0.99, 0.97, 0.94], [0.9, 0.8, 0.74], [0.95, 0.88, 0.84]];
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mul = (s: Surf, t: P3): Surf => ({ ...s, tone: [s.tone[0] * t[0], s.tone[1] * t[1], s.tone[2] * t[2]] });

const lifted = new WeakMap<object, Map<string, THREE.Material>>();
/** A texture set made brighter: glazed tiles are much lighter than the scan they come from. Vertex colours cannot go above 1, the material can. */
export function bright(b: Build, id: string, o: MaterialOpts, gain: number): Surf {
  const s = b.tex(id, o); if (b.dry) return s;
  let all = lifted.get(b.ctx); if (!all) lifted.set(b.ctx, (all = new Map()));
  const key = `${s.id}*${gain}`; let m = all.get(key);
  if (!m) { const c = (s.material as THREE.MeshStandardMaterial).clone(); c.color.multiplyScalar(gain); m = c; all.set(key, m); }
  return { ...s, id: key, material: m };
}

export interface HouseOpts {
  w: number; d: number; floors: number; paint: string; trim: string; tiles: string; roof: 'hip' | 'flat' | 'none' | 'gable' | 'parapet'; seed: number; lit: number; fh?: number; door?: boolean; balconies?: number;
  /** Ground plane below the floor: height at the origin and slope along x and z. */
  g0?: number; gx?: number; gz?: number;
  /** Side walls shared with a neighbour: 1 the -x side, 2 the +x side. */
  party?: number;
  /** Depth of the walled yard behind the house, 0 for none. */
  yard?: number;
  /** A lower wing at the back: 0 none, 1 on the -x side, 2 on the +x side. */
  wing?: number;
  /** Corner tower of a villa, one floor above the eaves. */
  tower?: boolean;
  /** Weathering, 0 clean to 1 old. */
  age?: number;
  /** Shutters: 0 wooden, 1 roller blinds, 2 inner shutters only. */
  shutters?: number;
}

export interface Kit { wall: Surf; stone: Surf; tile: Surf | null; roof: Surf; glass: Surf; frame: Surf; iron: Surf; dark: Surf; shut: (i: number) => Surf; warm: Surf; socle: Surf; blind: Surf; eave: Surf; gutter: Surf }
export function kit(b: Build, o: Pick<HouseOpts, 'paint' | 'trim' | 'tiles' | 'lit'>, k = 0): Kit {
  const tile = TILES[o.tiles] ?? '', white = o.paint === 'white' || o.paint === 'cream' || o.paint === 'grey';
  return {
    // Lime wash is brighter than the scan of plaster it is drawn with, coloured washes a little less; never paper white, the sea air dulls it
    wall: bright(b, 'white_plaster_02', { tint: PAINTS[o.paint] ?? o.paint, scale: 2.5, variation: 0.5 }, white ? 1.18 : 1.06),
    stone: o.trim === 'stone' ? b.tex('concrete_wall_001', { tint: TRIMS.stone, scale: 1.6 }) : b.tex('white_plaster_02', { tint: TRIMS[o.trim] ?? o.trim, scale: 2.5 }),
    tile: tile ? bright(b, 'square_tiled_wall', { tint: tile, roughness: 0.4, scale: 1.9, variation: 0.4 }, 1.4) : null,
    roof: b.tuv('clay_roof_tiles_02', { tint: '#bf927e', scale: 2.2, variation: 0.5 }),
    eave: b.tuv('clay_roof_tiles_02', { tint: '#b07a62', scale: 1.4 }),
    socle: b.tex('concrete_wall_001', { tint: SOCLES[k % SOCLES.length]!, scale: 1.6, variation: 0.5 }),
    glass: b.pal('#1e2629', 0.12, 0.3), frame: b.pal('#e4e1d8', 0.5), iron: b.pal('#1d1f20', 0.45, 0.6), dark: b.pal('#121416', 0.9),
    blind: b.pal(['#d9d5c8', '#bdb6a6', '#8c7a62', '#e3e0d6'][k % 4]!, 0.6), gutter: b.pal('#8b8e8c', 0.45, 0.5),
    shut: (i) => b.pal(SHUTTERS[i % SHUTTERS.length]!, 0.6), warm: b.pal('#2a2620', 0.5, 0, { color: '#ffcf8a', k: 1.6 * o.lit }),
  };
}

interface FacadeOpts { door?: boolean; balconies?: number; seed: number; tiled?: boolean; lit?: number; blind?: boolean; shutters?: number; shutColor?: number; win?: number; bay?: number; age?: number; socle?: number }
/** One wall with its windows, outside at z = 0 looking along +Z, the wall going back to z = -t. Ground floor at y = 0. */
export function facade(b: Build, k: Kit, L: number, floors: number, fh: number, o: FacadeOpts): void {
  const t = 0.34, H = floors * fh, rng = b.ctx.rng(o.seed * 17 + Math.round(L * 10)), ww = o.win ?? 1.05, n = Math.max(1, Math.floor((L - 1.0) / (o.bay ?? 2.7))), gap = L / n, age = o.age ?? 0.5;
  const body = o.tiled && k.tile ? k.tile : k.wall, sc = o.shutColor ?? o.seed;
  const box = (s: Surf, x0: number, x1: number, y0: number, y1: number, out = 0): void => { if (x1 - x0 > 0.01 && y1 - y0 > 0.01) b.box(s, [x1 - x0, y1 - y0, t + out], [(x0 + x1) / 2, (y0 + y1) / 2, (out - t) / 2]); };
  if (o.blind) { box(body, -L / 2, L / 2, 0, H); return; }
  const base = b.wear;
  for (let f = 0; f < floors; f++) {
    const y = f * fh, ground = f === 0, sill = y + (ground ? 0.5 : 0.9), head = y + Math.min(fh - 0.5, ground ? 2.55 : 2.4);
    const holes: [number, number, number, boolean, boolean][] = [];
    for (let i = 0; i < n; i++) {
      const cx = -L / 2 + gap * (i + 0.5), door = ground && !!o.door && i === Math.floor(n / 2), balcony = !ground && f === 1 && (o.balconies ?? 0) > rng(), w = door ? 1.2 : ww;
      holes.push([cx, w, door || balcony ? y + 0.02 : sill, balcony, door]);
    }
    // Strips below and above, piers between the openings; the strip under a window carries the dirt that runs off its sill
    const low = Math.min(...holes.map((q) => q[2]));
    box(body, -L / 2, L / 2, y, low);
    let x = -L / 2;
    for (const [cx, w, s] of holes) {
      box(body, x, cx - w / 2, low, head);
      if (s > low) {
        if (base) b.wear = (X, Y, Z, a, c, e) => { const [d, wn] = base(X, Y, Z, a, c, e); return [Math.min(1, d + age * 0.55 * smooth(low, s, Y)), wn]; };
        box(body, cx - w / 2, cx + w / 2, low, s); b.wear = base;
      }
      x = cx + w / 2;
    }
    box(body, x, L / 2, low, head);
    box(body, -L / 2, L / 2, head, y + fh);
    for (const [cx, w, s, balcony, door] of holes) {
      const h = head - s, inner = -t + 0.1;
      b.shadow(false, () => b.frame(k.stone, w + 0.32, h + 0.16, 0.16, 0.05, [cx, s + h / 2 + 0.08, 0], { outer: true, bottom: 0.16 }));
      if (s > y + 0.1) b.box(k.stone, [w + 0.4, 0.08, 0.16], [cx, s - 0.02, 0.05]);
      if (door) {
        // Panelled door in the colour of the shutters, a fanlight over it, the threshold stone
        const dh = h - 0.55, c = k.shut(sc);
        b.box(c, [w, dh, 0.06], [cx, s + dh / 2, inner]);
        b.lod(0, 40, () => { for (const g of [-1, 1]) for (const yy of [0.55, 1.5]) b.box(c, [w * 0.36, 0.7, 0.03], [cx + g * w * 0.22, s + yy, inner + 0.04]); b.box(b.pal('#b9a46a', 0.3, 0.9), [0.05, 0.12, 0.05], [cx + w * 0.38, s + 1.05, inner + 0.06]); });
        b.quad(k.glass, [cx - w / 2, s + dh + 0.06, inner], [cx + w / 2, s + dh + 0.06, inner], [cx + w / 2, head, inner], [cx - w / 2, head, inner]);
        b.box(k.frame, [w, 0.06, 0.08], [cx, s + dh + 0.03, inner + 0.02]);
        continue;
      }
      // What fills the opening: glass behind a white frame, closed inner shutters, or a roller blind let down part of the way
      const mode = o.shutters ?? 0, closed = rng() < (mode === 2 ? 0.4 : 0.14), lit = (o.lit ?? 0) > 0 && rng() < 0.35;
      if (closed) b.box(k.shut(sc + (mode === 2 ? 3 : 0)), [w, h, 0.05], [cx, s + h / 2, inner]);
      else {
        b.quad(lit ? k.warm : k.glass, [cx - w / 2, s, inner], [cx + w / 2, s, inner], [cx + w / 2, head, inner], [cx - w / 2, head, inner]);
        b.ghost(() => { b.box(k.frame, [w, 0.06, 0.06], [cx, s + h * 0.64, inner + 0.03]); b.box(k.frame, [0.06, h, 0.06], [cx, s + h / 2, inner + 0.03]); b.box(k.frame, [w, 0.07, 0.07], [cx, head - 0.035, inner + 0.03]); });
        if (mode === 1) { const down = h * (0.08 + rng() * rng() * 0.85); b.box(k.blind, [w - 0.04, down, 0.04], [cx, head - down / 2, inner + 0.09]); }
      }
      // Wooden shutters folded back against the wall, or a pair of them closed over the opening
      if (mode === 0) {
        const c = k.shut(sc), shut = rng() < 0.2;
        b.ghost(() => { if (shut) b.box(c, [w + 0.02, h + 0.02, 0.05], [cx, s + h / 2, 0.04]); else for (const g of [-1, 1]) b.box(c, [w / 2, h + 0.04, 0.05], [cx + g * (w * 0.75 + 0.2), s + h / 2, 0.05]); });
      }
      if (balcony) {
        b.box(k.stone, [w + 0.8, 0.12, 0.62], [cx, s - 0.04, 0.3], { bevel: 0.02 });
        b.box(k.stone, [w + 0.5, 0.14, 0.4], [cx, s - 0.17, 0.2]);
        b.ghost(() => { b.box(k.iron, [w + 0.74, 0.045, 0.045], [cx, s + 0.98, 0.58]); b.box(k.iron, [w + 0.74, 0.03, 0.03], [cx, s + 0.12, 0.58]); for (let q = 0; q <= 9; q++) b.box(k.iron, [0.018, 0.86, 0.018], [cx - (w + 0.7) / 2 + (q * (w + 0.7)) / 9, s + 0.55, 0.58]); for (const sx of [-1, 1]) b.box(k.iron, [0.03, 0.03, 0.56], [cx + (sx * (w + 0.72)) / 2, s + 0.98, 0.3]); });
        if (rng() < 0.5) b.lod(0, 45, () => { const g = b.pal(['#4f6b39', '#3c5a33', '#6a7a3e'][Math.floor(rng() * 3)]!, 0.8); b.cyl(b.pal('#a0573a', 0.8), [0.12, 0.16], 0.3, [cx + w * 0.3, s + 0.15, 0.38], { seg: 8 }); b.sphere(g, [0.28, 0.24, 0.24], [cx + w * 0.3, s + 0.45, 0.38], { seg: 7 }); });
      }
    }
  }
  b.wear = base;
  // The socle, pilasters at the corners on the dressed fronts, the cornice under the eave
  const sh = o.socle ?? 0.8;
  if (sh > 0.05) b.box(k.socle, [L + 0.08, sh + 2, 0.06], [0, sh / 2 - 1, 0.03]);
  if (o.tiled || (o.seed % 3) !== 1) for (const sx of [-1, 1]) b.box(k.stone, [0.42, H - sh, 0.06], [sx * (L / 2 - 0.21), (H + sh) / 2, 0.03]);
  b.box(k.stone, [L + 0.3, 0.28, 0.26], [0, H - 0.1, 0.09], { bevel: 0.04 });
  b.box(k.stone, [L + 0.16, 0.1, 0.14], [0, H - 0.3, 0.04]);
}

/** A front seen from more than 70 m: the wall, a frame and the glass of every window, the shutters, the socle and the cornice as flat pieces. */
function flatFront(b: Build, k: Kit, L: number, floors: number, fh: number, o: FacadeOpts & { far?: boolean }): void {
  const ww = o.win ?? 1.05, n = Math.max(1, Math.floor((L - 1.0) / (o.bay ?? 2.7))), gap = L / n, rng = b.ctx.rng(o.seed * 17 + Math.round(L * 10)), H = floors * fh, sh = o.socle ?? 0.8, sc = o.shutColor ?? o.seed;
  b.shadow(false, () => {
    if (!o.blind) for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
      const cx = -L / 2 + gap * (i + 0.5), door = f === 0 && !!o.door && i === Math.floor(n / 2), s = f * fh + (door ? 0 : f ? 0.9 : 0.5), head = f * fh + (f ? 2.4 : 2.55), w = door ? 1.2 : ww, h = head - s;
      if (!o.far) b.plane(k.stone, w + 0.32, h + 0.18, [cx, s + h / 2 + 0.02, 0.025]);
      const closed = rng() < 0.16;
      b.plane(door || closed ? k.shut(sc + (closed && o.shutters === 2 ? 3 : 0)) : k.glass, w, h, [cx, s + h / 2, 0.045]);
      if (!o.far && !door && o.shutters === 0) for (const g of [-1, 1]) b.plane(k.shut(sc), w / 2, h, [cx + g * (w * 0.75 + 0.2), s + h / 2, 0.035]);
      if (!o.far && !door && !closed && o.shutters === 1) { const down = h * (0.1 + rng() * 0.6); b.plane(k.blind, w, down, [cx, head - down / 2, 0.05]); }
    }
    if (sh > 0.05) b.plane(k.socle, L, sh + 0.3, [0, sh / 2 - 0.15, 0.02]);
    b.plane(k.stone, L + 0.2, 0.36, [0, H - 0.16, 0.06]);
  });
}

/** Grid on four corners, u along a-b, v along a-d; counter-clockwise from outside. Tone per vertex from `tone`. */
function sheet(b: Build, s: Surf, a: P3, c: P3, e: P3, d: P3, nu: number, nv: number, tone?: (x: number, y: number, z: number) => number, uvk = 1): void {
  const P = (u: number, v: number): P3 => { const p0 = [0, 1, 2].map((i) => a[i]! + (c[i]! - a[i]!) * u), p1 = [0, 1, 2].map((i) => d[i]! + (e[i]! - d[i]!) * u); return [0, 1, 2].map((i) => p0[i]! + (p1[i]! - p0[i]!) * v) as P3; };
  const lu = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), lv = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
  b.grid(s, nu, nv, P, { uv: (u, v) => [u * lu * uvk, v * lv * uvk], tone: tone ? (u, v) => { const p = P(u, v); return tone(p[0], p[1], p[2]); } : undefined });
}

/** Lichen, soot and the dark edge where rain drips off: tone of the roof tiles at a point. */
const roofTone = (seed: number, eaveY: number) => (x: number, y: number, z: number): number => 0.84 + 0.2 * noise3(x * 0.45, y * 0.6, z * 0.45, seed) - 0.12 * Math.exp(-Math.max(0, y - eaveY) / 0.4) - 0.1 * Math.max(0, noise3(x * 1.3, 2, z * 1.3, seed + 5) - 0.55) * 3;

/** Two rows of eave tiles under the edge of the roof from (x0, z) to (x1, z), outward along -z; y is the edge of the roof. */
function beiral(b: Build, k: Kit, x0: number, x1: number, y: number, z: number, out: number): void {
  b.box(k.eave, [x1 - x0, 0.11, 0.26], [(x0 + x1) / 2, y - 0.1, z + out * 0.1], { grain: 0 });
  b.box(k.eave, [x1 - x0 - 0.1, 0.11, 0.22], [(x0 + x1) / 2, y - 0.22, z - out * 0.06], { grain: 0 });
  b.box(k.dark, [x1 - x0 - 0.2, 0.04, 0.2], [(x0 + x1) / 2, y - 0.29, z - out * 0.14]);
}

/** Hipped roof with a beiral; base at y = 0 on the top of the walls, `w` along x, `d` along z. Returns the rise of the ridge. */
export function hipRoof(b: Build, k: Kit, w: number, d: number, o: { pitch?: number; over?: number; pyramid?: boolean; surf?: Surf; tone?: P3; seed?: number; eaves?: boolean } = {}): number {
  const ov = o.over ?? 0.42, tan = Math.tan(((o.pitch ?? 27) * Math.PI) / 180), y = -ov * tan * 0.6, W = w / 2 + ov, D = d / 2 + ov, rise = Math.min(W, D) * tan + y, rx = o.pyramid ? 0 : Math.max(0, W - D), rz = o.pyramid ? 0 : Math.max(0, D - W), s = o.tone ? mul(o.surf ?? k.roof, o.tone) : o.surf ?? k.roof;
  const A: P3 = [-W, y, -D], B: P3 = [W, y, -D], C: P3 = [W, y, D], Dd: P3 = [-W, y, D], along = W >= D;
  const r0: P3 = along ? [-rx, rise, 0] : [0, rise, -rz], r1: P3 = along ? [rx, rise, 0] : [0, rise, rz], end = (p: P3): P3 => ((along ? p[0] : p[2]) < 0 ? r0 : r1);
  const faces: [P3, P3, P3, P3][] = ([[A, B], [B, C], [C, Dd], [Dd, A]] as const).map(([p, q]) => [q, p, end(p), end(q)]), tone = roofTone(o.seed ?? 1, y);
  for (const [p, q, r, u] of faces) sheet(b, s, p, q, r, u, 3, 2, tone);
  b.quad(k.dark, [-W, y - 0.02, D], [W, y - 0.02, D], [W, y - 0.02, -D], [-W, y - 0.02, -D]);
  // The beiral and the round tiles along the hips are thinner than a pixel beyond 120 m
  b.lod(0, 120, () => b.ghost(() => {
    if (o.eaves !== false && !o.surf) for (const r of [0, 90, 180, 270]) b.at([0, 0, 0], () => { const half = r % 180 ? D : W, edge = r % 180 ? W : D; beiral(b, k, -half + 0.3, half - 0.3, y, -edge + 0.18, -1); }, [0, r, 0]);
    const e = b.pal('#a8664a', 0.7);
    if (!o.pyramid && (rx > 0 || rz > 0)) b.tube(e, [[r0[0], r0[1] + 0.05, r0[2]], [r1[0], r1[1] + 0.05, r1[2]]], 0.1, { seg: 5 });
    for (const p of [A, B, C, Dd]) b.tube(e, [[p[0], p[1] + 0.05, p[2]], [end(p)[0], end(p)[1] + 0.05, end(p)[2]]], 0.08, { seg: 5 });
  }));
  b.cmesh('brick', (t) => { for (const [p, q, r, u] of faces) t.quad(s, p, q, r, u); });
  return rise;
}

/** Gabled roof, ridge along x; the gable ends are walls, a shared end has no verge. Returns the rise. */
function gableRoof(b: Build, k: Kit, w: number, d: number, o: { pitch: number; over: number; party: number; tone: P3; seed: number; wall: Surf }): number {
  const tan = Math.tan((o.pitch * Math.PI) / 180), ov = o.over, D = d / 2 + ov, y = -ov * tan, rise = (d / 2) * tan, x0 = -w / 2 - (o.party & 1 ? 0 : 0.22), x1 = w / 2 + (o.party & 2 ? 0 : 0.22), s = mul(k.roof, o.tone), tone = roofTone(o.seed, y);
  sheet(b, s, [x1, y, -D], [x0, y, -D], [x0, rise, 0], [x1, rise, 0], 3, 2, tone);
  sheet(b, s, [x0, y, D], [x1, y, D], [x1, rise, 0], [x0, rise, 0], 3, 2, tone);
  b.quad(k.dark, [x0, y - 0.03, D], [x1, y - 0.03, D], [x1, y - 0.03, -D], [x0, y - 0.03, -D]);
  // The gable walls up to the ridge
  for (const g of [-1, 1]) b.at([(g * w) / 2, 0, 0], () => b.extrude(o.wall, [[-d / 2, -0.02], [d / 2, -0.02], [0, rise - 0.04]], 0.34, [0, 0, -0.17]), [0, 90 * g, 0]);
  b.lod(0, 120, () => b.ghost(() => {
    for (const g of [-1, 1]) beiral(b, k, x0 + 0.05, x1 - 0.05, y, g * (D - 0.18), g);
    b.tube(b.pal('#a8664a', 0.7), [[x0, rise + 0.06, 0], [x1, rise + 0.06, 0]], 0.11, { seg: 5 });
    // Verges: a row of tiles along the slope of a free gable
    for (const g of [-1, 1]) if (!(o.party & (g < 0 ? 1 : 2))) for (const sz of [-1, 1]) b.tube(b.pal('#a8664a', 0.7), [[g * (w / 2 + 0.2), y + 0.04, sz * D], [g * (w / 2 + 0.2), rise + 0.04, 0]], 0.07, { seg: 4 });
  }));
  b.cmesh('brick', (t) => { t.quad(s, [x1, y, -D], [x0, y, -D], [x0, rise, 0], [x1, rise, 0]); t.quad(s, [x0, y, D], [x1, y, D], [x1, rise, 0], [x0, rise, 0]); });
  return rise;
}

/** Chimney standing on a roof at (x, z) whose surface there is at y: plain with a slab, or with a little tiled hood on four posts. */
function chimney(b: Build, k: Kit, x: number, z: number, y: number, kind: number, wall: Surf): void {
  const h = 1.3 + (kind % 2) * 0.5, wd = kind === 2 ? 1.1 : 0.62;
  b.box(wall, [wd, h + 0.6, 0.55], [x, y + (h - 0.6) / 2, z], { c: 'concrete' });
  b.lod(0, 140, () => {
    b.box(k.stone, [wd + 0.14, 0.1, 0.69], [x, y + h + 0.05, z]);
    if (kind === 1) { for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(wall, [0.1, 0.36, 0.1], [x + sx * (wd / 2 - 0.08), y + h + 0.28, z + sz * 0.2]); b.at([x, y + h + 0.46, z], () => hipRoof(b, k, wd + 0.1, 0.7, { pitch: 32, over: 0.06, pyramid: true, eaves: false })); }
    else { b.box(k.dark, [wd - 0.2, 0.1, 0.32], [x, y + h + 0.12, z]); b.box(k.eave, [wd * 0.5, 0.1, 0.4], [x, y + h + 0.32, z], { rot: [0, 0, 10] }); }
  });
}

export function house(b: Build, o: HouseOpts): void {
  const rng = b.ctx.rng(o.seed * 7 + 3), sc = o.seed * 3 + Math.floor(rng() * 7), k = kit(b, o, o.seed), fh = o.fh ?? 3.0 + rng() * 0.35, H = o.floors * fh, { w, d } = o, party = o.party ?? 0, age = o.age ?? 0.5;
  const g0 = o.g0 ?? -0.15, gx = o.gx ?? 0, gz = o.gz ?? 0, G = (x: number, z: number): number => g0 + gx * x + gz * z, low = Math.min(...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => G((sx * w) / 2, (sz * d) / 2)))) - 0.4;
  // A house of its own: the wash a shade lighter or darker, warmer or cooler, the roof tiles of another firing
  const shade = 0.93 + rng() * 0.07, warm = (rng() - 0.5) * 0.05, wallT: P3 = [shade * (1 + warm), shade, shade * (1 - warm)], roofT = ROOFS[Math.floor(rng() * ROOFS.length)]!;
  k.wall = mul(k.wall, wallT);
  const fo: FacadeOpts = { seed: o.seed, lit: o.lit, age, shutters: o.shutters ?? (rng() < 0.5 ? 0 : rng() < 0.6 ? 1 : 2), shutColor: sc, win: 0.95 + rng() * 0.25, bay: 2.4 + rng() * 0.7, socle: 0.6 + rng() * 0.5, tiled: !!k.tile };
  // Rising damp and the grey of the spray at the foot of the walls, a darker band under the eaves, blotches where the wash has worn thin
  const ws = rng() * 40;
  b.wear = (x, y, z) => { const g = G(x, z), n = noise3(x * 0.7 + ws, y * 0.9, z * 0.7, 3), damp = Math.exp(-Math.max(0, y - g - 0.1 - 0.5 * n) / 0.35); return [age * clamp(0.75 * damp + 0.35 * Math.exp(-Math.max(0, H - y) / 0.6) * n + 0.18 * Math.max(0, n - 0.55) * 3), 0]; };
  b.grime = (x, y, z) => 0.9 + 0.1 * clamp((y - G(x, z) + 0.2) / 1.6) - 0.04 * noise3(x * 0.3, y * 0.3, z * 0.3, o.seed);
  const fronts: [P3, number, number, FacadeOpts][] = [
    [[0, 0, -d / 2], 180, w, { ...fo, door: o.door ?? true, balconies: o.balconies ?? 0.5 }],
    [[0, 0, d / 2], 0, w, { ...fo, seed: o.seed + 1, balconies: (o.balconies ?? 0.5) * 0.4, door: !!o.yard && rng() < 0.6 }],
    [[w / 2, 0, 0], 90, d, { ...fo, seed: o.seed + 2, balconies: 0, blind: !!(party & 2) }],
    [[-w / 2, 0, 0], -90, d, { ...fo, seed: o.seed + 3, balconies: 0, blind: !!(party & 1) }],
  ];
  b.lod(0, 70, () => { for (const [p, r, L, f] of fronts) b.at(p, () => facade(b, k, L, o.floors, fh, f), [0, r, 0]); });
  b.lod(70, Infinity, () => {
    b.box(k.wall, [w, H - low, d], [0, (H + low) / 2, 0], { skip: 'y' });
    b.lod(70, 260, () => { for (const [p, r, L, f] of fronts) b.at(p, () => flatFront(b, k, L, o.floors, fh, f), [0, r, 0]); });
    b.lod(260, Infinity, () => { for (const [p, r, L, f] of fronts) b.at(p, () => flatFront(b, k, L, o.floors, fh, { ...f, far: true }), [0, r, 0]); });
  });
  // The foundation goes down into the ground; on a slope the socle shows a step or two below the door
  b.box(k.socle, [w + 0.06, -low, d + 0.06], [0, low / 2 - 0.02, 0], { skip: 'Y' });
  const nf = Math.max(1, Math.floor((w - 1.0) / fo.bay!)), dx = -(-w / 2 + (w / nf) * (Math.floor(nf / 2) + 0.5)), gd = G(dx, -d / 2 - 0.5);
  if (o.door !== false && gd < -0.12) { const nst = Math.min(6, Math.ceil(-gd / 0.18)), rise = -gd / nst; for (let i = 0; i < nst; i++) { const top = -i * rise, bot = gd - 0.4; b.box(k.stone, [1.7, top - bot, 0.32], [dx, (top + bot) / 2, -d / 2 - 0.16 - 0.32 * i], { c: 'concrete' }); } }
  b.cbox('concrete', [w, H - low, d], [0, (H + low) / 2, 0]);
  b.grime = undefined; b.wear = undefined;

  // Roof
  const pitch = 21 + rng() * 11, ov = 0.3 + rng() * 0.35;
  let ridgeAt = (_x: number, _z: number): number => 0.9;
  b.at([0, H, 0], () => {
    if (o.roof === 'hip') { const rise = hipRoof(b, k, w, d, { pitch, over: ov, tone: roofT, seed: o.seed }); const t = Math.tan((pitch * Math.PI) / 180); ridgeAt = (x, z) => Math.min(rise, (w / 2 + ov - Math.abs(x)) * t - ov * t * 0.6, (d / 2 + ov - Math.abs(z)) * t - ov * t * 0.6); }
    else if (o.roof === 'gable') { const rise = gableRoof(b, k, w, d, { pitch, over: ov, party, tone: roofT, seed: o.seed, wall: k.wall }); ridgeAt = (_x, z) => rise - Math.abs(z) * Math.tan((pitch * Math.PI) / 180); }
    else if (o.roof === 'parapet') {
      // The front wall goes on above the eaves and hides a low roof behind it
      for (const [p, r, L] of fronts.slice(0, 1)) b.at(p, () => { b.box(k.wall, [L, 0.95, 0.3], [0, 0.47, -0.15]); b.box(k.stone, [L + 0.2, 0.16, 0.42], [0, 0.98, -0.12], { bevel: 0.03 }); for (let i = 0; i < Math.floor(L / 2.6); i++) b.box(k.stone, [0.5, 0.75, 0.08], [-L / 2 + (i + 0.5) * (L / Math.floor(L / 2.6)), 0.45, 0.02]); }, [0, r, 0]);
      b.at([0, 0.1, 0.15], () => { const rise = hipRoof(b, k, w - 0.5, d - 0.3, { pitch: pitch * 0.8, over: 0.05, tone: roofT, seed: o.seed }); ridgeAt = () => rise * 0.6; });
    } else if (o.roof === 'flat') {
      // Roof terrace: low parapet with a coping, a floor of worn tiles, the box over the stair and what people keep up there
      const par = 0.85;
      for (const [p, r, L] of fronts) b.at(p, () => { b.box(k.wall, [L, par, 0.22], [0, par / 2, -0.11]); b.box(k.stone, [L + 0.12, 0.08, 0.34], [0, par + 0.04, -0.1]); }, [0, r, 0]);
      b.box(b.tex('concrete_floor_worn_001', { tint: '#b9a991' }), [w - 0.4, 0.06, d - 0.4], [0, 0.03, 0]); b.cbox('concrete', [w, par, d], [0, par / 2, 0]);
      const sx = (rng() < 0.5 ? -1 : 1) * (w / 2 - 1.6), sz = d / 2 - 1.8;
      b.box(k.wall, [2.4, 2.3, 2.8], [sx, 1.15, sz], { c: 'concrete' }); b.box(k.stone, [2.6, 0.12, 3.0], [sx, 2.36, sz]); b.box(k.shut(sc), [0.8, 1.9, 0.05], [sx, 0.95, sz - 1.42]);
      b.lod(0, 90, () => {
        b.cyl(b.pal('#d9d8d2', 0.5, 0.3), 0.32, 1.4, [-sx * 0.6, 0.9, -d / 4], { seg: 10, rot: [0, 0, 90] }); b.box(b.pal('#8d8f8e', 0.5, 0.6), [1.3, 0.5, 0.5], [-sx * 0.6, 0.35, -d / 4]);
        if (rng() < 0.6) b.ghost(() => { const z0 = -d / 2 + 1.2; for (const x of [-w / 2 + 0.8, w / 2 - 0.8]) b.box(k.iron, [0.04, 1.7, 0.04], [x, 0.85, z0]); b.box(b.pal('#d8d6cf', 0.6), [w - 1.6, 0.008, 0.008], [0, 1.65, z0]); for (let i = 0; i < 5; i++) b.box(b.pal(['#e8e4da', '#5a7397', '#b0463a', '#d8c27a', '#ffffff'][i]!, 0.9), [0.5, 0.6, 0.01], [-w / 2 + 1.6 + i * ((w - 3) / 5), 1.35, z0], { rot: [0, 0, (rng() - 0.5) * 6] }); });
      });
      ridgeAt = () => 0;
    }
    // Chimneys on the slopes, one or two
    if (o.roof === 'hip' || o.roof === 'gable' || o.roof === 'parapet') {
      const nch = rng() < 0.2 ? 0 : rng() < 0.75 ? 1 : 2;
      for (let i = 0; i < nch; i++) { const cx = (i ? 1 : -1) * (w / 2 - 1.1 - rng() * w * 0.2), cz = (rng() - 0.3) * d * 0.3; chimney(b, k, cx, cz, ridgeAt(cx, cz) - 0.05, Math.floor(rng() * 3), k.wall); }
    }
  });

  // Gutters along the eaves and downpipes at the corners of the street front
  if (o.roof === 'hip' || o.roof === 'gable') b.lod(0, 60, () => b.ghost(() => {
    const ye = H - ov * Math.tan((pitch * Math.PI) / 180) * (o.roof === 'hip' ? 0.6 : 1) - 0.08, ze = d / 2 + ov - 0.12;
    for (const g of [-1, 1]) b.tube(k.gutter, [[-w / 2 - 0.1, ye, g * ze], [w / 2 + 0.1, ye, g * ze]], 0.07, { seg: 5 });
    for (const sx of [-1, 1]) if (!(party & (sx < 0 ? 1 : 2))) { const x = sx * (w / 2 - 0.25); b.tube(k.gutter, [[x, ye, -ze], [x, ye - 0.3, -d / 2 - 0.12], [x, G(x, -d / 2) + 0.15, -d / 2 - 0.12]], 0.045, { seg: 6 }); }
  }));

  // A lower wing at the back, an L in plan
  if (o.wing && (!o.yard || o.yard > 4)) {
    const sx = o.wing === 1 ? -1 : 1, ww = Math.min(w * 0.55, 5.5), wd = Math.min(3.5 + rng() * 2.5, (o.yard ?? 0) > 0 ? o.yard! - 1.4 : 9), wf = Math.max(1, o.floors - 1), wx = sx * (w / 2 - ww / 2), wz = d / 2 + wd / 2, WH = wf * fh;
    b.grime = (x, y, z) => 0.9 + 0.1 * clamp((y - G(x, z) + 0.2) / 1.6);
    b.at([wx, 0, wz], () => {
      b.lod(0, 70, () => { b.at([0, 0, wd / 2], () => facade(b, k, ww, wf, fh, { ...fo, seed: o.seed + 9, door: rng() < 0.5, balconies: 0 })); b.at([-sx * ww / 2, 0, 0], () => facade(b, k, wd, wf, fh, { ...fo, seed: o.seed + 11, balconies: 0 }), [0, -90 * sx, 0]); b.at([sx * ww / 2, 0, 0], () => facade(b, k, wd, wf, fh, { ...fo, seed: o.seed + 12, blind: !!(party & (sx < 0 ? 1 : 2)) }), [0, 90 * sx, 0]); });
      b.lod(70, Infinity, () => b.box(k.wall, [ww, WH - low, wd], [0, (WH + low) / 2, 0], { skip: 'y' }));
      b.box(k.socle, [ww + 0.06, -low, wd + 0.06], [0, low / 2 - 0.02, 0], { skip: 'Y' });
      b.cbox('concrete', [ww, WH - low, wd], [0, (WH + low) / 2, 0]);
      b.at([0, WH, 0], () => { if (rng() < 0.6) hipRoof(b, k, ww, wd, { pitch: pitch - 2, over: 0.3, tone: roofT, seed: o.seed + 1 }); else { for (const [L, x, z, r] of [[ww, 0, wd / 2, 0], [ww, 0, -wd / 2, 180], [wd, ww / 2, 0, 90], [wd, -ww / 2, 0, -90]] as const) b.at([x, 0, z], () => b.box(k.wall, [L, 0.8, 0.2], [0, 0.4, -0.1]), [0, r, 0]); b.box(b.tex('concrete_floor_worn_001', { tint: '#b9a991' }), [ww - 0.3, 0.06, wd - 0.3], [0, 0.03, 0]); } });
    });
    b.grime = undefined;
  }

  // The tower of a villa at a front corner
  if (o.tower) {
    const tw = 3.6, sx = rng() < 0.5 ? -1 : 1, tx = sx * (w / 2 - tw / 2), tz = -d / 2 + tw / 2, TH = H + fh * 0.95;
    b.at([tx, 0, tz], () => {
      b.at([0, H, 0], () => { b.lod(0, 70, () => { for (const r of [0, 90, 180, 270]) b.at([0, 0, 0], () => b.at([0, 0, tw / 2], () => facade(b, k, tw, 1, fh * 0.95, { ...fo, seed: o.seed + 20 + r, win: 0.9, bay: 3, balconies: 0, socle: 0 })), [0, r, 0]); }); b.lod(70, Infinity, () => b.box(k.wall, [tw, fh * 0.95, tw], [0, (fh * 0.95) / 2, 0], { skip: 'yY' })); });
      b.cbox('concrete', [tw, TH, tw], [0, TH / 2, 0]);
      b.at([0, TH, 0], () => hipRoof(b, k, tw, tw, { pyramid: true, pitch: 34, over: 0.45, tone: roofT, seed: o.seed + 3 }));
    });
  }

  // The yard: walls on the boundary that step with the ground, a gate to the lane, what is kept inside
  if (o.yard && o.yard > 0.5) yard(b, k, w, d, o.yard, party, G, rng, sc, age);
}

/** Walled yard behind the house, from z = d/2 to d/2 + Y. */
function yard(b: Build, k: Kit, w: number, d: number, Y: number, party: number, G: (x: number, z: number) => number, rng: () => number, sc: number, age: number): void {
  const wh = 1.5 + rng() * 0.6, tile = rng() < 0.45, cap = tile ? k.eave : k.stone, z0 = d / 2, z1 = d / 2 + Y, gate = (rng() - 0.5) * (w - 2.6), t = 0.24;
  b.wear = (x, y, z) => { const g = G(x, z), n = noise3(x * 0.8, y, z * 0.8, 9); return [age * clamp(0.85 * Math.exp(-Math.max(0, y - g) / (0.3 + 0.3 * n)) + 0.25 * n), 0]; };
  b.grime = (x, y, z) => 0.86 + 0.14 * clamp((y - G(x, z)) / 1.2);
  // Wall from a to c along the boundary (x, z), with its top following the ground
  const run = (a: P2, c: P2, holes: [number, number][] = []): void => {
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]), yaw = (Math.atan2(-(c[1] - a[1]), c[0] - a[0]) * 180) / Math.PI, mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
    const ga = G(a[0], a[1]), gc = G(c[0], c[1]);
    const cuts: [number, number][] = [[-L / 2, L / 2]];
    for (const [h0, h1] of holes) { const last = cuts.pop()!; cuts.push([last[0], h0], [h1, last[1]]); }
    b.at([mx, 0, mz], () => {
      for (const [u0, u1] of cuts) {
        if (u1 - u0 < 0.05) continue;
        const y0 = ga + ((u0 + L / 2) / L) * (gc - ga), y1 = ga + ((u1 + L / 2) / L) * (gc - ga);
        // Near: the wall and its coping. Across the town: the wall alone, without a shadow. Beyond 420 m the walls are a few pixels and go
        b.lod(0, 150, () => { b.extrude(k.wall, [[u0, Math.min(y0, y1) - 0.8], [u1, Math.min(y0, y1) - 0.8], [u1, y1 + wh], [u0, y0 + wh]], t, [0, 0, 0]); b.extrude(cap, [[u0 - 0.04, y0 + wh], [u1 + 0.04, y1 + wh], [u1 + 0.04, y1 + wh + 0.09], [u0 - 0.04, y0 + wh + 0.09]], t + 0.12, [0, 0, 0]); });
        b.lod(150, 420, () => b.shadow(false, () => b.extrude(k.wall, [[u0, Math.min(y0, y1) - 0.3], [u1, Math.min(y0, y1) - 0.3], [u1, y1 + wh + 0.09], [u0, y0 + wh + 0.09]], t + 0.1, [0, 0, 0])));
        b.cbox('concrete', [u1 - u0, wh + 0.8, t], [(u0 + u1) / 2, (y0 + y1) / 2 + wh / 2 - 0.4, 0]);
      }
      // Piers and a wooden gate in the gap
      for (const [h0, h1] of holes) b.lod(0, 150, () => {
        const gy = ga + ((h0 + h1) / 2 / L + 0.5) * (gc - ga);
        for (const u of [h0 - 0.2, h1 + 0.2]) { b.box(k.wall, [0.42, wh + 0.5, 0.42], [u, gy + (wh + 0.5) / 2 - 0.2, 0], { c: 'concrete' }); b.box(k.stone, [0.5, 0.1, 0.5], [u, gy + wh + 0.33, 0]); }
        b.box(k.shut(sc + 1), [h1 - h0, wh - 0.1, 0.06], [(h0 + h1) / 2, gy + (wh - 0.1) / 2 + 0.02, 0], { c: 'wood' });
      });
    }, [0, yaw, 0]);
  };
  run([-w / 2, z1], [w / 2, z1], [[gate - 0.55, gate + 0.55]]);
  run([w / 2, z0], [w / 2, z1]);
  if (!(party & 1)) run([-w / 2, z0], [-w / 2, z1]);
  b.wear = undefined; b.grime = undefined;
  // In the yard: a lemon tree, a vine on a pergola, washing on a line, pots along the wall, a shed
  b.lod(0, 70, () => {
    const pick = rng(), at = (u: number, v: number): P3 => [u, G(u, v), v];
    const leaf = b.pal(['#3f5a2c', '#4a6631', '#2f4a2b'][Math.floor(rng() * 3)]!, 0.75);
    if (pick < 0.3) {
      // A citrus or olive tree: a crooked trunk and a loose crown of clumps in two greens, darker underneath
      const p = at((rng() - 0.5) * (w - 3), z0 + Y * 0.55), lean = (rng() - 0.5) * 0.5, dk = b.pal('#2c3d22', 0.8), olive = rng() < 0.4;
      b.cyl(b.pal('#4e4236', 0.95), [0.11, 0.07], 1.5, [p[0] + lean * 0.3, p[1] + 0.75, p[2]], { seg: 6, rot: [0, 0, lean * 20] });
      const top: P3 = [p[0] + lean * 0.7, p[1] + 1.5, p[2]], R = 1 + rng() * 0.4;
      for (let i = 0; i < 9; i++) { const a = i * 2.4 + rng(), r = (i === 0 ? 0 : 0.45 + rng() * 0.45) * R, y = 0.3 + rng() * 0.9; b.sphere(i < 3 ? dk : olive ? b.pal('#6b7550', 0.85) : leaf, [0.55 + rng() * 0.25, 0.4 + rng() * 0.2, 0.55 + rng() * 0.25], [top[0] + Math.cos(a) * r, top[1] + y, top[2] + Math.sin(a) * r], { seg: 6 }); }
      if (!olive) for (let i = 0; i < 7; i++) b.sphere(b.pal('#d9a62c', 0.55), 0.06, [top[0] + Math.cos(i * 1.7) * R * 0.95, top[1] + 0.35 + (i % 3) * 0.3, top[2] + Math.sin(i * 1.7) * R * 0.9], { seg: 4 });
    }
    else if (pick < 0.55) { const y = G(0, z0 + Y / 2), x0 = -w / 2 + 0.6, x1 = w / 2 - 0.6, zz = z0 + Math.min(Y - 0.5, 2.6); for (const x of [x0, x1]) b.box(b.pal('#6d5a45', 0.85), [0.1, 2.4, 0.1], [x, y + 1.2, zz]); b.box(b.pal('#6d5a45', 0.85), [x1 - x0, 0.1, 0.12], [0, y + 2.4, zz]); for (let i = 0; i < Math.floor((x1 - x0) / 0.9); i++) b.box(b.pal('#6d5a45', 0.85), [0.06, 0.06, zz - z0], [x0 + i * 0.9 + 0.4, y + 2.45, (z0 + zz) / 2]); for (let i = 0; i < 9; i++) b.sphere(leaf, [0.7, 0.25, 0.6], [x0 + rng() * (x1 - x0), y + 2.5, z0 + 0.4 + rng() * (zz - z0 - 0.4)], { seg: 6 }); }
    else if (pick < 0.8) { const y = G(0, z0 + Y / 2), zz = z0 + Y * 0.5; b.ghost(() => { for (const x of [-w / 2 + 0.5, w / 2 - 0.5]) b.box(k.iron, [0.04, 1.9, 0.04], [x, y + 0.95, zz]); b.box(b.pal('#d8d6cf', 0.6), [w - 1, 0.008, 0.008], [0, y + 1.85, zz]); const n = 3 + Math.floor(rng() * 4); for (let i = 0; i < n; i++) b.box(b.pal(['#ece8de', '#5a7397', '#b0463a', '#d8c27a', '#f3f1ea', '#7a8a5a', '#2c3542'][Math.floor(rng() * 7)]!, 0.9), [0.4 + rng() * 0.4, 0.5 + rng() * 0.4, 0.01], [-w / 2 + 1 + (i + 0.5) * ((w - 2) / n), y + 1.5, zz]); }); }
    else { const y = G(w / 2 - 1.4, z1 - 1.3); b.box(k.wall, [2.2, 2.1, 1.9], [w / 2 - 1.4, y + 0.9, z1 - 1.2], { c: 'concrete' }); b.box(k.eave, [2.5, 0.08, 2.3], [w / 2 - 1.4, y + 2.05, z1 - 1.2], { rot: [8, 0, 0] }); b.box(k.shut(sc + 2), [0.8, 1.6, 0.04], [w / 2 - 1.4, y + 0.8, z1 - 2.16]); }
    // Pots along the wall
    for (let i = 0; i < 2 + Math.floor(rng() * 4); i++) { const x = -w / 2 + 0.5 + rng() * (w - 1), z = z1 - 0.45, y = G(x, z); b.cyl(b.pal(['#a0573a', '#8d4a33', '#c9c2b2'][i % 3]!, 0.85), [0.14, 0.2], 0.36, [x, y + 0.18, z], { seg: 8 }); b.sphere(leaf, [0.3, 0.28 + rng() * 0.2, 0.3], [x, y + 0.5, z], { seg: 6 }); }
  });
}

const hp = (p: PrefabParams): HouseOpts => ({
  w: num(p, 'width', 9), d: num(p, 'depth', 10), floors: num(p, 'floors', 2), paint: str(p, 'paint', 'white'), trim: str(p, 'trim', 'stone'), tiles: str(p, 'tiles', 'none'), roof: str(p, 'roof', 'hip') as HouseOpts['roof'], seed: num(p, 'seed', 1), lit: num(p, 'lit', 0), balconies: flag(p, 'balcony', true) ? 0.6 : 0,
  g0: num(p, 'g0', -0.15), gx: num(p, 'gx', 0), gz: num(p, 'gz', 0), party: num(p, 'party', 0), yard: num(p, 'yard', 0), wing: num(p, 'wing', 0), tower: flag(p, 'tower', false), age: num(p, 'age', 0.5), shutters: num(p, 'shutters', -1) < 0 ? undefined : num(p, 'shutters', 0),
});
const sel = (o: Record<string, string>): Record<string, [string, string]> => Object.fromEntries(Object.keys(o).map((k) => [k, [k, k]]));

/** The town hall on the square by the beach: three floors, tiled panels between the windows, a balcony along the first floor, a small bell turret. */
function hall(b: Build): void {
  const w = 26, d = 14, fh = 4, o: HouseOpts = { w, d, floors: 3, paint: 'white', trim: 'stone', tiles: 'none', roof: 'hip', seed: 5, lit: 0 }, k = kit(b, o), tiles = bright(b, 'square_tiled_wall', { tint: '#5a7fb6', roughness: 0.3, scale: 1.2 }, 1.8);
  b.wear = (_x, y) => [0.5 * Math.exp(-Math.max(0, y) / 0.5) + 0.2 * Math.exp(-Math.max(0, 12 - y) / 0.6), 0];
  b.at([0, 0, -d / 2], () => {
    facade(b, k, w, 3, fh, { door: true, balconies: 0, seed: 3, shutters: 2, socle: 1 });
    // Panels of tiles between the upper windows, a portal of stone, the long balcony
    const n = Math.floor((w - 1.0) / 2.7), gap = w / n;
    for (let i = 0; i <= n; i++) for (const f of [1, 2]) { const x = -w / 2 + gap * i, pw = gap - 1.6; if (i > 0 && i < n) b.box(tiles, [pw, 2.2, 0.03], [x, f * fh + 1.6, 0.02]); }
    b.box(k.stone, [3.4, 3.6, 0.3], [0, 1.6, 0.12]); b.box(k.dark, [1.8, 2.8, 0.35], [0, 1.4, 0.1]);
    b.box(k.stone, [w - 2, 0.14, 0.9], [0, fh + 0.02, 0.45]);
    b.ghost(() => { b.box(k.iron, [w - 2.1, 0.05, 0.05], [0, fh + 1.0, 0.88]); for (let q = 0; q <= 60; q++) b.box(k.iron, [0.02, 0.95, 0.02], [-(w - 2.1) / 2 + (q * (w - 2.1)) / 60, fh + 0.52, 0.88]); });
  }, [0, 180, 0]);
  b.at([0, 0, d / 2], () => facade(b, k, w, 3, fh, { seed: 4, shutters: 2 }));
  for (const sx of [-1, 1]) b.at([sx * w / 2, 0, 0], () => facade(b, k, d, 3, fh, { seed: 5 + sx, shutters: 2 }), [0, sx * 90, 0]);
  b.wear = undefined;
  b.box(k.socle, [w + 0.06, 2, d + 0.06], [0, -1, 0], { skip: 'Y' });
  b.cbox('concrete', [w, 3 * fh + 1.2, d], [0, 1.5 * fh - 0.6, 0]);
  b.at([0, 3 * fh, 0], () => hipRoof(b, k, w, d, { pitch: 25, seed: 5 }));
  // Bell turret on the ridge
  b.at([0, 3 * fh + 3.6, -1], () => { b.box(k.wall, [1.6, 2.4, 1.2], [0, 1.2, 0], { c: 'concrete' }); b.box(k.dark, [0.7, 1.2, 1.3], [0, 1.4, 0]); b.box(k.stone, [2, 0.2, 1.6], [0, 2.5, 0]); b.cyl(b.pal('#2f3436', 0.4, 0.6), [0.5, 0.05], 1, [0, 3.1, 0]); });
  // Flag pole above the balcony
  b.ghost(() => b.cyl(k.iron, 0.04, 5, [0, fh * 3 + 0.6, -d / 2 - 0.4], { rot: [-30, 0, 0] }));
}

export const TOWN_PREFABS = [
  def('cs_house', ['Cascais house', 'Cascais evi'], 'urban', [
    pNum('width', ['Width', 'Genişlik'], 9, 4, 40, 0.5), pNum('depth', ['Depth', 'Derinlik'], 10, 5, 20, 0.5), pNum('floors', ['Floors', 'Kat'], 2, 1, 5), pSel('paint', ['Walls', 'Duvar'], 'white', sel(PAINTS)), pSel('trim', ['Dressings', 'Kenar taşı'], 'stone', sel(TRIMS)), pSel('tiles', ['Tiled front', 'Çini cephe'], 'none', sel(TILES)),
    pSel('roof', ['Roof', 'Çatı'], 'hip', { hip: ['Hipped', 'Kırma'], gable: ['Gabled', 'Beşik'], parapet: ['Behind a parapet', 'Korkuluk duvarlı'], flat: ['Terrace', 'Teras'] }), pBool('balcony', ['Balconies', 'Balkon'], true),
    pNum('g0', ['Ground below the floor', 'Zemin (kata göre)'], -0.15, -3, 1, 0.01), pNum('gx', ['Ground slope across', 'Zemin eğimi (en)'], 0, -0.6, 0.6, 0.001), pNum('gz', ['Ground slope along', 'Zemin eğimi (boy)'], 0, -0.6, 0.6, 0.001),
    pNum('party', ['Shared side walls', 'Ortak yan duvarlar'], 0, 0, 3), pNum('yard', ['Yard depth', 'Avlu derinliği'], 0, 0, 14, 0.1), pNum('wing', ['Back wing', 'Arka kanat'], 0, 0, 2), pBool('tower', ['Corner tower', 'Köşe kulesi'], false),
    pNum('age', ['Weathering', 'Eskime'], 0.5, 0, 1, 0.05), pNum('shutters', ['Shutters (-1 any, 0 wood, 1 blinds, 2 inside)', 'Panjur (-1 rastgele, 0 ahşap, 1 stor, 2 iç)'], -1, -1, 2), pLit(), pSeed(),
  ], (b, p) => house(b, hp(p)), ['city', 'cascais']),
  def('cs_hall', ['Cascais town hall', 'Cascais belediye binası'], 'urban', [], hall, ['city', 'cascais', 'landmark']),
];
