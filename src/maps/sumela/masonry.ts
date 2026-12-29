// What the builders of the monastery had: rubble in lime mortar, plaster, hewn window frames, chestnut wood, round tiles.
import * as THREE from 'three';
import type { MaterialOpts, PrefabContext } from '../../core/types';
import { lerp, type Kit, type P2, type P3 } from '../../world/prefabs/industrial/kit';
import { canvasTexture, custom } from '../../world/prefabs/race/print';

export const WALL_TEX = ['rock_wall_10', 'rock_wall_08', 'white_plaster_02', 'clay_roof_tiles_02', 'weathered_planks', 'raw_plank_wall', 'cobblestone_floor_04'];
/** A scan with its own gain: some are photographed far darker than the thing on the mountain is. */
function lit(k: Kit, id: string, opts: MaterialOpts, gain: P3, shade: number | P3): Kit {
  (k.ctx.material(id, { triplanar: false, vertexColors: true, ...opts }) as THREE.MeshStandardMaterial).color.setRGB(...gain);
  return k.tex(id, opts, shade);
}
/** Rubble with much mortar. */
export const rubble = (k: Kit, s: number | P3 = 0.82): Kit => lit(k, 'rock_wall_10', { scale: 2.1, variation: 0.55, normalScale: 0.9 }, [1.56, 2.62, 4.6], s);
/** Coursed walling of large dressed stones: substructures, the aqueduct, the stair, where the builders carried the load. */
export const coursed = (k: Kit, s: number | P3 = 0.82): Kit => lit(k, 'rock_wall_08', { scale: 3.1, variation: 0.55, normalScale: 1.1 }, [2.2, 2.17, 2.12], s);
/** Old lime plaster. */
export const plaster = (k: Kit, s: number | P3 = 0.86): Kit => lit(k, 'white_plaster_02', { scale: 2.8, variation: 0.6 }, [1.72, 1.7, 1.72], s);
export const white = (k: Kit, s: number | P3 = 0.9): Kit => lit(k, 'white_plaster_02', { scale: 2.2, variation: 0.35 }, [2.0, 2.06, 2.22], s);
/** Hewn blocks of yellow tuff around doors and windows. */
export const hewn = (k: Kit, s = 0.9): Kit => lit(k, 'white_plaster_02', { scale: 1.1, variation: 0.6, normalScale: 1.3 }, [1.5, 1.42, 1.24], s);
export const wood = (k: Kit, s = 1): Kit => k.tex('weathered_planks', { variation: 0.4 }, [s, 0.72 * s, 0.52 * s]);
export const plank = (k: Kit, s = 0.7): Kit => k.tex('raw_plank_wall', { variation: 0.4 }, [0.62 * s, 0.57 * s, 0.5 * s]);
/** Round tiles, the orange of the scan taken down a sixth; `age` greys them with lichen and soot. */
export const tiles = (k: Kit, s = 1, age = 0): Kit => k.tex('clay_roof_tiles_02', { variation: 0.5 }, [lerp(0.472, 0.43, age) * s, lerp(0.531, 0.49, age) * s, lerp(0.61, 0.6, age) * s]);
export const setts = (k: Kit, s = 0.8): Kit => k.tex('cobblestone_floor_04', { variation: 0.5, scale: 1.9 }, [s, 0.93 * s, 0.86 * s]);

/** Outline of an opening with a round head, counter clockwise from the lower left corner. */
export const arched = (cx: number, y0: number, w: number, h: number, n = 12): P2[] => { const r = w / 2, y = y0 + h - r; return [[cx - r, y0], [cx + r, y0], ...Array.from({ length: n + 1 }, (_, i): P2 => [cx + r * Math.cos((i / n) * Math.PI), y + r * Math.sin((i / n) * Math.PI)])]; };
export const square = (cx: number, y0: number, w: number, h: number): P2[] => [[cx - w / 2, y0], [cx + w / 2, y0], [cx + w / 2, y0 + h], [cx - w / 2, y0 + h]];
/** Ring of wedge shaped stones around an arch in the plane z. */
export function voussoirs(k: Kit, cx: number, spring: number, r: number, z: number, deep: number, wide = 0.4, a0 = 0, a1 = Math.PI): void {
  const n = Math.max(7, Math.round((r * (a1 - a0)) / 0.36)) | 1;
  k.hit(null, () => { for (let i = 0; i < n; i++) { const a = lerp(a0, a1, (i + 0.04) / n), b = lerp(a0, a1, (i + 0.96) / n), o = r + wide * k.r(0.9, 1.12); hewn(k, k.r(0.74, 0.98)).at(cx, spring, z, () => k.poly([[r * Math.cos(a), r * Math.sin(a)], [o * Math.cos(a), o * Math.sin(a)], [o * Math.cos(b), o * Math.sin(b)], [r * Math.cos(b), r * Math.sin(b)]], [], deep, { bevel: 0.018 })); } });
}

const DARK = ['#17130f', '#0e0c0b', '#231b14', '#1b1713', '#2c2219', '#121516'];
export interface Win { x: number; y: number; w: number; h: number; arch?: boolean; kind?: 'frame' | 'plain' | 'slit' | 'door' }
export const hole = (o: Win): P2[] => (o.arch ? arched(o.x, o.y, o.w, o.h, 8) : square(o.x, o.y, o.w, o.h));
/** What stands in the opening of a wall whose outer face is z = 0: stone surround, casement, panes, the dark room. */
export function fill(k: Kit, o: Win): void {
  const { x, y, w, h } = o, kind = o.kind ?? 'frame', b = 0.13, top = y + h;
  k.hit(null, () => {
    // Rooms behind are not all equally dark: some have a curtain, a lit wall, a deep corridor
    k.matte(DARK[Math.floor(k.r(0, DARK.length - 0.001))]!).quad([x - w / 2, y, -0.46], [x + w / 2, y, -0.46], [x + w / 2, top, -0.46], [x - w / 2, top, -0.46]);
    if (kind === 'slit') return;
    // Chestnut shutters, most of them folded back against the wall, a few shut
    if (kind === 'frame' && !o.arch && k.chance(0.5)) k.detail(150, () => { const shut = k.chance(0.22), t = k.r(0.5, 0.8); for (const s of [-1, 1]) { const cx = shut ? x + (s * w) / 4 : x + s * (w * 0.75 + 0.32); wood(k, t).box(cx, y + h / 2, shut ? -0.17 : 0.035, w / 2 - 0.01, h + 0.04, 0.05, { bevel: 0.01 }); if (!shut) for (const q of [0.2, 0.8]) k.steel('#2a2522', 0.5).box(cx - s * w * 0.18, y + h * q, 0.065, w * 0.3, 0.035, 0.012); } });
    // Surrounds weathered to the wall around them, each window its own, and a dirty streak below many sills
    const tone = k.r(0.5, 0.78);
    if (kind === 'frame' && k.chance(0.45)) { const d = k.r(0.7, 1.4); k.decal('streak0', x + k.r(-0.08, 0.08), y - 0.22 - d / 2, w * k.r(0.7, 1), d, { z: 0.012, alpha: k.r(0.28, 0.5) }); }
    if (kind !== 'plain') k.detail(260, () => {
      const lay = (cx: number, cy: number, sx: number, sy: number): void => { hewn(k, tone * k.r(0.88, 1.1)).box(cx, cy, -0.09, sx, sy, 0.3, { bevel: 0.015, skip: '-z' }); };
      if (o.arch) voussoirs(k, x, top - w / 2, w / 2, -0.09, 0.3, 0.2); else lay(x, top + b, w + 4 * b, 2 * b);
      if (kind === 'frame') lay(x, y - b * 0.8, w + 4.6 * b, 1.6 * b);
      for (const s of [-1, 1]) { const n = Math.max(2, Math.round((h - (o.arch ? w / 2 : 0)) / 0.5)), H = h - (o.arch ? w / 2 : 0); for (let i = 0; i < n; i++) lay(x + s * (w / 2 + b * (i % 2 ? 1 : 1.35)), y + ((i + 0.5) * H) / n, 2 * b * (i % 2 ? 1 : 1.35), H / n - 0.012); }
    }, false);
    if (kind === 'door') { for (let i = 0; i < 4; i++) wood(k, k.r(0.8, 1.1)).box(x - w / 2 + ((i + 0.5) * w) / 4, y + h / 2 - (o.arch ? 0.05 : 0), -0.27, w / 4 - 0.012, h, 0.06); k.detail(40, () => { for (const q of [0.25, 0.72]) k.steel('#2a2522', 0.5).box(x, y + h * q, -0.23, w * 0.9, 0.07, 0.02); }); return; }
    k.detail(170, () => {
      const f = 0.07, z = -0.24; wood(k, 1.5);
      for (const s of [-1, 1]) k.box(x + s * (w / 2 - f / 2), y + h / 2, z, f, h, 0.08); k.box(x, y + f / 2, z, w, f, 0.08); if (!o.arch) k.box(x, top - f / 2, z, w, f, 0.08);
      k.box(x, y + h / 2, z, 0.05, h, 0.06); for (const q of w > 0.7 ? [0.36, 0.68] : [0.5]) k.box(x, y + h * q, z, w, 0.035, 0.05);
    });
    k.use(k.s.glass, 0.9).quad([x - w / 2, y, -0.25], [x + w / 2, y, -0.25], [x + w / 2, top, -0.25], [x - w / 2, top, -0.25]);
  });
}
/** Wall in the plane z = 0 with everything in it, 0.55 m thick. Collision is up to the caller. */
export function wall(k: Kit, x0: number, x1: number, y0: number, y1: number, wins: Win[], paint: (k: Kit) => Kit, open: P2[][] = []): void {
  k.hit(null, () => { paint(k).poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], [...wins.map(hole), ...open], 0.55, { z: -0.275, back: open.length > 0 }); for (const w of wins) fill(k, w); });
}
/** Row of n windows between two edges. */
export const rowOf = (n: number, x0: number, x1: number, y: number, w: number, h: number, more: Partial<Win> = {}): Win[] => Array.from({ length: n }, (_, i) => ({ x: lerp(x0, x1, (i + 0.5) / n), y, w, h, ...more }));

/** Slope between an eave a-b and a ridge c-d above it (seen from outside: a left, b right, c above b, d above a), laid with round tiles. */
export function slope(k: Kit, a: P3, b: P3, c: P3, d: P3, near = 60): void {
  const V = (p: P3): THREE.Vector3 => new THREE.Vector3(...p), A = V(a), u = V(b).sub(A), L = u.length(); u.divideScalar(L);
  const up = V(d).sub(A); up.addScaledVector(u, -up.dot(u)); const H = up.length(); up.divideScalar(H);
  const n = new THREE.Vector3().crossVectors(u, up), l = V(d).sub(A).dot(u), r = V(c).sub(A).dot(u), P = (x: number, y: number, z = 0): P3 => { const p = A.clone().addScaledVector(u, x).addScaledVector(up, y).addScaledVector(n, z); return [p.x, p.y, p.z]; };
  // Some slopes have weathered: under the trees, below the rock, where the snow lies long
  const age = k.chance(0.4) ? k.r(0.35, 0.9) : k.r(0, 0.15);
  tiles(k, 0.92 * (1 - 0.12 * age), age).quad(a, b, c, d, { uv: [[0, 0], [L, 0], [r, H], [l, H]] });
  k.hit(null, () => k.detail(near, () => {
    const m = Math.round(L / 0.27);
    for (let i = 0; i < m; i++) {
      // Cover tiles end at the hips
      const x = ((i + 0.5) * L) / m, end = Math.min(H, l > 0.01 && x < l ? (x / l) * H : H, r < L - 0.01 && x > r ? ((L - x) / (L - r)) * H : H); if (end < 0.3) continue;
      tiles(k, k.r(0.72, 1.02) * (1 - 0.12 * age), age * k.r(0.6, 1.2)).along(P(x, -0.06, 0.01), P(x, end, 0.01), (len) => k.cyl([0, 0, 0], [0, len, 0], 0.092, 0.082, 5, { a0: 0.15, a1: Math.PI - 0.15 }), [n.x, n.y, n.z]);
    }
  }, true));
}
const ridge = (k: Kit, a: P3, b: P3): void => { k.hit(null, () => k.detail(200, () => { tiles(k, 0.85).along(a, b, (len) => k.cyl([0, 0, 0], [0, len, 0], 0.15, 0.14, 7, { a0: -0.4, a1: Math.PI + 0.4 }), [0, 1, 0]); }, true)); };
/** Hipped roof over a rectangle, eaves at y, with boarded soffit and rafters' ends. `flatEnds` leaves out hips where the next house stands: '-' left, '+' right. */
export function hip(k: Kit, x0: number, x1: number, z0: number, z1: number, y: number, rise: number, over = 0.95, flat = ''): void {
  const X0 = x0 - (flat.includes('-') ? 0.05 : over), X1 = x1 + (flat.includes('+') ? 0.05 : over), Z0 = z0 - over, Z1 = z1 + over, D = Z1 - Z0, W = X1 - X0;
  const solid = k.solid; k.solid = 'rock';
  if (W >= D) {
    const zm = (Z0 + Z1) / 2, r0 = X0 + (flat.includes('-') ? 0 : D / 2), r1 = X1 - (flat.includes('+') ? 0 : D / 2), t = y + rise;
    slope(k, [X0, y, Z1], [X1, y, Z1], [r1, t, zm], [r0, t, zm]); slope(k, [X1, y, Z0], [X0, y, Z0], [r0, t, zm], [r1, t, zm]);
    if (!flat.includes('+')) slope(k, [X1, y, Z1], [X1, y, Z0], [r1, t, zm], [r1, t, zm]); if (!flat.includes('-')) slope(k, [X0, y, Z0], [X0, y, Z1], [r0, t, zm], [r0, t, zm]);
    ridge(k, [r0, t, zm], [r1, t, zm]); for (const [x, r] of [[X0, r0], [X1, r1]] as const) if (Math.abs(x - r) > 0.1) for (const z of [Z0, Z1]) ridge(k, [x, y, z], [r, t, zm]);
  } else {
    const xm = (X0 + X1) / 2, r0 = Z0 + W / 2, r1 = Z1 - W / 2, t = y + rise;
    slope(k, [X1, y, Z1], [X1, y, Z0], [xm, t, r0], [xm, t, r1]); slope(k, [X0, y, Z0], [X0, y, Z1], [xm, t, r1], [xm, t, r0]); slope(k, [X0, y, Z1], [X1, y, Z1], [xm, t, r1], [xm, t, r1]); slope(k, [X1, y, Z0], [X0, y, Z0], [xm, t, r0], [xm, t, r0]);
    ridge(k, [xm, t, r0], [xm, t, r1]); for (const x of [X0, X1]) { ridge(k, [x, y, Z0], [xm, t, r0]); ridge(k, [x, y, Z1], [xm, t, r1]); }
  }
  k.solid = null;
  wood(k, 0.8).box((X0 + X1) / 2, y - 0.09, (Z0 + Z1) / 2, W - 0.06, 0.1, D - 0.06); for (const z of [Z0, Z1]) wood(k, 0.7).box((X0 + X1) / 2, y - 0.03, z, W, 0.2, 0.06); for (const x of [X0, X1]) wood(k, 0.7).box(x, y - 0.03, (Z0 + Z1) / 2, 0.06, 0.2, D);
  k.detail(70, () => { for (let x = X0 + 0.3; x < X1; x += 0.62) for (const [z, s] of [[Z1, -1], [Z0, 1]] as const) wood(k, 0.65).box(x, y - 0.2, z + s * over * 0.5, 0.1, 0.13, over); });
  k.solid = solid;
}
/** Whitewashed chimney with a tiled hat. */
export function chimney(k: Kit, x: number, y: number, z: number, h = 1.5, stone = false): void {
  (stone ? rubble(k, 0.8) : white(k, 0.85)).box(x, y + h / 2 - 0.5, z, 0.62, h + 1, 0.62, { bevel: 0.03 });
  k.hit(null, () => { hewn(k, 0.7).box(x, y + h + 0.03, z, 0.78, 0.09, 0.78, { bevel: 0.02 }); for (const s of [-1, 1]) tiles(k, 0.8).beam([x + s * 0.4, y + h + 0.07, z], [x, y + h + 0.34, z], 0.74, 0.05, { up: [0, 1, 0] }); });
}
/** Wooden railing along a line. */
export function rail(k: Kit, a: P3, b: P3, h = 1, gap = 0.16): void {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / 1.9)), at = (t: number, y: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + y, lerp(a[2], b[2], t)];
  k.hit(null, () => {
    for (let i = 0; i <= n; i++) plank(k, k.r(0.6, 0.8)).beam(at(i / n, 0), at(i / n, h + 0.1), 0.1, 0.1, { bevel: 0.01 });
    for (const y of [h, 0.16]) plank(k, 0.75).beam(at(0, y), at(1, y), 0.08, 0.07, { up: [0, 1, 0] });
    k.detail(80, () => { const m = Math.round(L / gap); for (let i = 0; i < m; i++) plank(k, k.r(0.6, 0.8)).beam(at((i + 0.5) / m, 0.16), at((i + 0.5) / m, h), 0.035, 0.035, { caps: false }); }, true);
  });
  k.along(at(0, h / 2), at(1, h / 2), (len) => k.cbox(0, len / 2, 0, 0.1, len, h, 'wood'), [0, 1, 0]);
}

const noiseCss = (r: () => number, a: number, b: number): number => Math.round(a + (b - a) * r());
/** Faded wall painting, own invention: tiers of standing figures in robes with haloes, ochre borders, and large pieces of the plaster gone. */
export function fresco(k: Kit, w: number, h: number, key: number): THREE.Material {
  return custom(k.ctx as PrefabContext, `sumela fresco ${key}`, () => new THREE.MeshStandardMaterial({
    roughness: 0.95, map: canvasTexture(`sumela fresco ${key}`, 1024, Math.round((1024 * h) / w), w, h, (c) => {
      let q = key * 7919 + 5; const r = (): number => { q = (q * 16807) % 2147483647; return q / 2147483647; }, css = (a: number[], o: number): string => `rgba(${a.join(',')},${o})`;
      c.fillStyle = '#b8a98d'; c.fillRect(0, 0, w, h);
      const tiers = Math.max(1, Math.round(h / 1.9)), th = h / tiers, robes = [[116, 62, 48], [78, 88, 104], [128, 98, 52], [92, 104, 82], [140, 112, 92], [70, 66, 78]];
      for (let t = 0; t < tiers; t++) {
        const y = t * th; c.fillStyle = css([72, 88, 102], 0.42); c.fillRect(0, y + 0.08, w, th * 0.66); c.fillStyle = css([110, 104, 66], 0.4); c.fillRect(0, y + th * 0.74, w, th * 0.26);
        const n = Math.max(2, Math.round(w / 0.62));
        for (let i = 0; i < n; i++) {
          const x = ((i + 0.5 + (r() - 0.5) * 0.3) * w) / n, H = th * (0.68 + r() * 0.1), top = y + th - H, s = H * 0.17, robe = robes[Math.floor(r() * robes.length)]!; if ((i * 7 + t * 3 + key) % 9 === 0) continue;
          c.fillStyle = css([172, 134, 62], 0.62); c.beginPath(); c.arc(x, top + s * 0.8, s * 0.95, 0, 7); c.fill(); c.fillStyle = css([142, 104, 74], 0.7); c.beginPath(); c.ellipse(x, top + s * 0.85, s * 0.45, s * 0.58, 0, 0, 7); c.fill();
          c.fillStyle = css(robe, 0.62); c.beginPath(); c.moveTo(x - s * 0.5, top + s * 1.5); c.quadraticCurveTo(x - s * 1.7, top + H * 0.5, x - s * 1.3, y + th * 0.97); c.lineTo(x + s * 1.3, y + th * 0.97); c.quadraticCurveTo(x + s * 1.6, top + H * 0.5, x + s * 0.5, top + s * 1.5); c.fill();
          c.strokeStyle = css([60, 44, 36], 0.3); c.lineWidth = 0.02; for (let f = -2; f <= 2; f++) { c.beginPath(); c.moveTo(x + f * s * 0.2, top + s * 1.7); c.quadraticCurveTo(x + f * s * 0.5, top + H * 0.6, x + f * s * 0.45, y + th * 0.95); c.stroke(); }
        }
        c.fillStyle = css([132, 58, 42], 0.62); c.fillRect(0, y, w, 0.075); c.fillStyle = css([212, 198, 164], 0.5); c.fillRect(0, y + 0.075, w, 0.025);
      }
      // Weather, soot, scratches, bare lime
      for (let i = 0; i < 320; i++) { const g = noiseCss(r, 150, 196); c.fillStyle = `rgba(${g},${g - 8},${g - 26},${0.1 + r() * 0.24})`; c.beginPath(); c.ellipse(r() * w, r() * h, 0.05 + r() * 0.55, 0.04 + r() * 0.3, r() * 3, 0, 7); c.fill(); }
      for (let i = 0; i < 26; i++) { const x = r() * w, y = r() * h, s = 0.1 + r() * 0.42; c.fillStyle = r() < 0.6 ? 'rgba(190,180,158,0.92)' : 'rgba(120,108,92,0.9)'; c.beginPath(); for (let a = 0; a < 11; a++) { const d = s * (0.55 + r() * 0.6); c.lineTo(x + Math.cos((a / 11) * 6.28) * d, y + Math.sin((a / 11) * 6.28) * d * 0.8); } c.fill(); }
      c.strokeStyle = 'rgba(205,196,176,0.5)'; c.lineWidth = 0.012; for (let i = 0; i < 150; i++) { const x = r() * w, y = h * (0.4 + r() * 0.6); c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 0.4, y + (r() - 0.5) * 0.3); c.stroke(); }
    }),
  }));
}
