// What stands around the map: Kadifekale with its houses in the east, the hill of the south, the gulf with Karşıyaka and the mountains on the other shore.
import * as THREE from 'three';
import type { AtlasDraw } from '../../world/prefabs/urban/lib/atlas';
import type { Build, P3, Surf } from '../../world/prefabs/urban/lib/build';
import { noise } from './plan';
import { crescent } from './square';

const fbm = (x: number, z: number): number => noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1) * 0.28 + noise(x * 4.3, z * 4.3 + 3) * 0.17;
const HILLS = [{ x: 735, z: 185, r: 530, h: 128 }, { x: 150, z: 690, r: 460, h: 84 }] as const;
const hill = (x: number, z: number): number => { let y = -6; for (const q of HILLS) { const d = Math.hypot(x - q.x, z - q.z) / q.r; if (d < 1) y = Math.max(y, q.h * (0.5 + 0.5 * Math.cos(d * Math.PI)) ** 0.85 * (0.86 + 0.28 * fbm(x * 0.008, z * 0.008)) - 2); } return y; };
const paints = new WeakMap<object, THREE.MeshStandardMaterial>();
const land = (b: Build): Surf => { let m = paints.get(b.ctx); if (!m) { m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1 }); m.name = 'konak-land'; if (!b.dry && b.ctx.patch) m = b.ctx.patch(m, { triplanar: false }); paints.set(b.ctx, m); } return { ...b.custom('konak-far', m, 'none'), vc: true }; };
const facade = (wall: string, dark: string, n: number, k: number): AtlasDraw => (g, w, h) => { g.fillStyle = wall; g.fillRect(0, 0, w, h); for (let y = 0; y < k; y++) for (let x = 0; x < n; x++) { g.fillStyle = (x * 7 + y * 13) % 11 === 0 ? '#ffd9a0' : dark; g.fillRect(((x + 0.28) * w) / n, ((y + 0.25) * h) / k, (w / n) * 0.44, (h / k) * 0.5); if ((x + y) % 3 === 0) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(((x + 0.15) * w) / n, ((y + 0.78) * h) / k, (w / n) * 0.7, (h / k) * 0.09); } } };
const WALLS = ['#bfae90', '#ab9676', '#a9aaa2', '#b48a6d', '#9d8a72', '#c4bdac'] as const;

function sheet(b: Build, s: Surf, nx: number, nz: number, f: (i: number, j: number) => P3, color: (p: P3, up: number) => P3, under = -1e9): void {
  const P: number[] = [], C: number[] = [], I: number[] = [], N: number[] = [], W = nx + 1; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) P.push(...f(i, j));
  const at = (i: number, j: number): THREE.Vector3 => { const k = (Math.min(nz, Math.max(0, j)) * W + Math.min(nx, Math.max(0, i))) * 3; return new THREE.Vector3(P[k], P[k + 1], P[k + 2]); };
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const n = at(i, j + 1).sub(at(i, j - 1)).cross(at(i + 1, j).sub(at(i - 1, j))).normalize(); if (n.y < 0) n.negate(); N.push(n.x, n.y, n.z); const k = (j * W + i) * 3; C.push(...color([P[k]!, P[k + 1]!, P[k + 2]!], n.y)); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * W + i, q = [a, a + W, a + W + 1, a + 1]; if (q.every((k) => P[k * 3 + 1]! < under)) continue; const u = at(i, j + 1).sub(at(i, j)), v = at(i + 1, j).sub(at(i, j)); if (u.cross(v).y > 0) I.push(q[0]!, q[1]!, q[2]!, q[0]!, q[2]!, q[3]!); else I.push(q[0]!, q[2]!, q[1]!, q[0]!, q[3]!, q[2]!); }
  b.mesh(s, P, N, I, undefined, 1, C);
}
const mix = (a: P3, c: P3, t: number): P3 => { const k = Math.min(1, Math.max(0, t)); return [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k, a[2] + (c[2] - a[2]) * k]; };

// Everything out there is cut into directions (24 near, 12 far) and four rings, so that a view leaves out what lies beside and behind it. The slopes, the castle and
// the ground between the houses are parts of their own.
const NEAR = 48, SECTOR = 30, SLOPE = 72, CASTLE = 74, GROUND = 75;
const partOf = (x: number, z: number): number => { const d = Math.hypot(x, z), a = (Math.atan2(z, x) * 180) / Math.PI; return d < 900 ? (d < 560 ? 0 : 24) + Math.floor((a + 360) / 15) % 24 : NEAR + (d < 2000 ? 0 : 12) + Math.floor((a + 360) / SECTOR) % 12; };
interface House { x: number; y: number; z: number; w: number; d: number; h: number; yaw: number; k: number; tiles: boolean }
interface Bush { k: number; r: P3; at: P3 }
interface Plan { houses: House[][]; bushes: Bush[][] }
let plan: Plan | undefined;
const shore = (a: number): number => 2150 + 130 * Math.sin(a * 0.05) + 180 * noise(a * 0.09, 4) + (a > 160 && a < 205 ? 500 * Math.sin(((a - 160) / 45) * Math.PI) : 0);
/** Where the houses and trees stand, the same for all parts. */
function layout(): Plan {
  if (plan) return plan;
  let state = 20931; const rnd = (): number => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  const houses: House[][] = Array.from({ length: SLOPE }, () => []), bushes: Bush[][] = Array.from({ length: SLOPE }, () => []);
  const house = (x: number, y: number, z: number, w: number, d: number, h: number, yaw: number, k: number, tiles: boolean): void => { houses[partOf(x, z)]!.push({ x, y, z, w, d, h, yaw, k, tiles }); };
  const bush = (k: number, r: P3, at: P3): void => { bushes[partOf(at[0], at[2])]!.push({ k, r, at }); };
  HILLS.forEach((q, n) => { for (let u = -q.r; u < q.r; u += 15.5) for (let v = -q.r; v < q.r; v += 15.5) { const x = q.x + u + (rnd() - 0.5) * 7, z = q.z + v + (rnd() - 0.5) * 7, y = hill(x, z), top = y / q.h; if (y < 0 || Math.hypot(x, z) < 262 || (n ? z > q.z + 60 : x > q.x + 90) || Math.hypot(u, v) > q.r * 0.96) continue; const keep = n ? 0.74 : top > 0.8 ? 0 : 0.8 - 0.3 * Math.max(0, fbm(x * 0.012, z * 0.012) - 0.5) * 6; if (!n && top > 0.86 && x < q.x + 10) continue; if (rnd() < keep) { const w = 8 + rnd() * 5, d = 8 + rnd() * 4, h = (top < 0.3 ? 9 : 6) + Math.floor(rnd() * 3) * 3; house(x, y, z, w, d, h, (Math.atan2(u, v) * 180) / Math.PI + (rnd() - 0.5) * 24, Math.floor(rnd() * 6), rnd() < 0.55); if (rnd() < 0.45) { const r = 2.5 + rnd() * 2; bush(Math.floor(rnd() * 3), [r, r * 1.3, r], [x - 7, y + r * 0.6, z + 5]); } } else if (rnd() < 0.85) { const r = 3 + rnd() * 3.5; bush(Math.floor(rnd() * 3), [r, r * 1.25, r], [x, y + r * 0.7, z]); } } });
  for (let u = -90; u < 1850; u += 46) for (let v = -1850; v < 1850; v += 42) { const x = u + (rnd() - 0.5) * 10, z = v + (rnd() - 0.5) * 8, d = Math.hypot(x, z); const inner = Math.abs(x) < 274 && Math.abs(z) < 274; if ((inner && (x < 66 || (Math.abs(z) < 206 && x < 258))) || (u < -60 && Math.abs(z) < 420) || d > 1880 || hill(x, z) > -1 || rnd() < 0.1 + d / 4200) continue; if (noise(x * 0.006, z * 0.006 + 9) > 0.74) { bush(Math.floor(rnd() * 3), [13, 9, 13], [x, 4, z]); continue; } const h = rnd() < 0.035 ? 42 + rnd() * 40 : 14 + Math.floor(rnd() * 5) * 3; house(x, 0, z, h > 40 ? 22 : 24 + rnd() * 12, h > 40 ? 20 : 15 + rnd() * 5, h, (rnd() < 0.5 ? 0 : 90) + 4 * noise(x * 0.004, 3), Math.floor(rnd() * 6), h < 20 && rnd() < 0.35); }
  for (let i = 0; i < 1500; i++) { const a = 118 + rnd() * 190, r = (a * Math.PI) / 180, d = shore(a) + 30 + rnd() ** 1.7 * 420; if (a > 172 && a < 196) continue; const dense = noise(a * 0.13, 2) > 0.34; if (!dense && rnd() < 0.6) continue; const x = Math.cos(r) * d, z = Math.sin(r) * d; house(x, 0, z, 22 + rnd() * 26, 18, 16 + rnd() * 20 + (rnd() < 0.03 ? 45 : 0), -a + 90 + (rnd() - 0.5) * 30, Math.floor(rnd() * 6), false); }
  for (let i = 0; i < 160; i++) { const a = 200 + rnd() * 80, r = (a * Math.PI) / 180, d = shore(a) + 8; bush(i % 3, [26, 9, 12], [Math.cos(r) * d, 3, Math.sin(r) * d]); }
  return (plan = { houses, bushes });
}
/** The parts that have something in them. */
export const farParts = (): number[] => { const p = layout(); return Array.from({ length: GROUND + 1 }, (_, i) => i).filter((i) => i >= NEAR + 12 || p.houses[i]!.length + p.bushes[i]!.length > 0); };
/** Nobody comes further from the tower than this. Walls that look away from there are left out. */
const REACH = 260;

export function far(b: Build, part: number): void {
  const s = land(b), sector = part >= NEAR + 12 && part < SLOPE ? part - NEAR - 12 : -1;
  b.shadow(false, () => {
    // Slopes
    for (const [k, q] of HILLS.entries()) if (SLOPE + k === part) sheet(b, s, 44, 44, (i, j) => { const x = q.x + (i / 22 - 1) * q.r, z = q.z + (j / 22 - 1) * q.r; return [x, hill(x, z), z]; }, (p) => mix([0.19, 0.17, 0.115], [0.095, 0.125, 0.055], fbm(p[0] * 0.02, p[2] * 0.02) * 2.4 - 0.6), 0);
    // Houses: rows along the contour, dense below, thinner towards the walls
    const art = WALLS.map((c, i) => b.art(`kk_far${i}`, 96, 84, facade(c, i % 2 ? '#30363a' : '#3f3d39', 4, 4))), tall = WALLS.map((c, i) => b.art(`kk_tall${i}`, 128, 128, facade(c, i % 2 ? '#30363a' : '#3f3d39', 8, 9))), red = b.pal('#8a4a35', 0.9), flat = b.pal('#a89f90', 0.95);
    const green = [b.pal('#33421f', 0.95), b.pal('#28381d', 0.95), b.pal('#46502a', 0.95)];
    for (const q of layout().houses[part] ?? []) b.at([q.x, q.y, q.z], () => {
      const { w, d, h } = q, X = w / 2, Z = d / 2, a = (h > 13 ? tall : art)[q.k % 6]!, v = Math.min(1, h / (h > 13 ? 28 : 12)), uv = [0, 0, 1, 0, 1, v, 0, v], c = Math.cos((q.yaw * Math.PI) / 180), n = Math.sin((q.yaw * Math.PI) / 180), away = Math.hypot(q.x, q.z);
      // Does the side with the normal (x, z) face the map? Slopes of a roof show their back only to somebody who is close and high
      const wall = (x: number, z: number): boolean => (x * c + z * n) * q.x + (z * c - x * n) * q.z < REACH, slope = (x: number, z: number): boolean => away < 700 || wall(x, z);
      if (wall(0, 1)) b.quad(a, [-X, -5, Z], [X, -5, Z], [X, h, Z], [-X, h, Z], { uv }); if (wall(1, 0)) b.quad(a, [X, -5, Z], [X, -5, -Z], [X, h, -Z], [X, h, Z], { uv }); if (wall(-1, 0)) b.quad(a, [-X, -5, -Z], [-X, -5, Z], [-X, h, Z], [-X, h, -Z], { uv }); if (wall(0, -1)) b.quad(a, [X, -5, -Z], [-X, -5, -Z], [-X, h, -Z], [X, h, -Z], { uv });
      if (!q.tiles) { b.quad(flat, [-X, h, Z], [X, h, Z], [X, h, -Z], [-X, h, -Z]); return; }
      const r = h + w * 0.2, end = (g: number): void => { const N = Math.hypot(r - h, X * 0.6 + 0.4), nx = (g * (r - h)) / N, ny = (X * 0.6 + 0.4) / N; b.mesh(red, [g * (X + 0.4), h, g * (Z + 0.4), g * (X + 0.4), h, -g * (Z + 0.4), g * X * 0.4, r, 0], [nx, ny, 0, nx, ny, 0, nx, ny, 0], [0, 1, 2]); };
      if (slope(0, 1)) b.quad(red, [-X - 0.4, h, Z + 0.4], [X + 0.4, h, Z + 0.4], [X * 0.4, r, 0], [-X * 0.4, r, 0]); if (slope(0, -1)) b.quad(red, [X + 0.4, h, -Z - 0.4], [-X - 0.4, h, -Z - 0.4], [-X * 0.4, r, 0], [X * 0.4, r, 0]); if (slope(1, 0)) end(1); if (slope(-1, 0)) end(-1);
    }, [0, q.yaw, 0]);
    for (const q of layout().bushes[part] ?? []) b.at(q.at, () => b.lathe(green[q.k]!, [[0.82, -0.55], [0.86, 0.35], [0, 1]], [0, 0, 0], { seg: 5, sharp: 80 }), undefined, q.r);
    // Walls of Kadifekale: a ring of curtain and towers along the top, the west side stands best
    const c = HILLS[0], wall = b.pal('#a08c6a', 0.95), pts = Array.from({ length: 22 }, (_, i): P3 => { const a = (i / 22) * Math.PI * 2, x = c.x - 26 + Math.cos(a) * 118, z = c.z + Math.sin(a) * 82; return [x, hill(x, z), z]; });
    if (part === CASTLE) pts.forEach((p, i) => { const q = pts[(i + 1) % 22]!, west = p[0] < c.x + 20, h = west ? 15 + (i % 3) * 1.6 : 6; if (i % 7 === 5 && !west) return; const L = Math.hypot(q[0] - p[0], q[2] - p[2]), yaw = (-Math.atan2(q[2] - p[2], q[0] - p[0]) * 180) / Math.PI, y = Math.min(p[1], q[1]); b.box(wall, [L, h + 8, 2.4], [(p[0] + q[0]) / 2, y + h / 2 - 4, (p[2] + q[2]) / 2], { rot: [0, yaw, 0] }); for (let k = 0; k < L / 3; k++) b.box(wall, [1.7, 1.6, 1], [p[0] + ((q[0] - p[0]) * (k + 0.5) * 3) / L, y + h + 0.5, p[2] + ((q[2] - p[2]) * (k + 0.5) * 3) / L], { rot: [0, yaw, 0] }); if (i % 2 === 0 && west) b.box(wall, [12, h + 18, 12], [p[0], y + h / 2, p[2]], { rot: [0, yaw + 10, 0] }); });
    const fx = c.x - 128, fz = c.z + 6, fy = hill(fx, fz); if (part === CASTLE) b.cyl(b.pal('#d9dcdd', 0.4, 0.4), 0.35, 38, [fx, fy + 19, fz], { seg: 8 }); if (part === CASTLE) b.node((t, m) => { m.makeRotationY(-Math.PI / 2 - 0.3 + 0.06 * Math.sin(t * 0.8)); m.setPosition(fx, fy + 32, fz); }, () => { const f = b.art('kk_tc', 240, 160, crescent); b.grid(f, 12, 2, (u, v) => [u * 15, v * 10 - 5 - u * u * 1.4, 0.8 * Math.sin(u * 7) * u], { double: true }); });
    // The other shore: low town, then the mountains. Angle 180 is west, 90 is south, 270 north
    const prof = (a: number): number => { const d = (((a % 360) + 360) % 360); const g = (m: number, w: number, h: number): number => h * Math.exp(-(((d - m) / w) ** 2)); return 40 + g(232, 26, 430) + g(268, 24, 330) + g(300, 26, 250) + g(142, 18, 380) + g(112, 22, 330) + g(72, 26, 150) + g(20, 40, 120) + g(345, 30, 160); };
    // Mountains, a twelfth of the ring each
    if (sector >= 0) sheet(b, s, 24, 16, (i, j) => { const a = (sector + i / 24) * SECTOR, r = (a * Math.PI) / 180, t = j / 16, d = shore(a) + (3850 - shore(a)) * t, X = Math.cos(r) * d * 0.0021 + 40, Z = Math.sin(r) * d * 0.0021 + 40, rd = (k: number): number => 1 - (2 * noise(X * k, Z * k + k) - 1) ** 2, ridge = rd(1) * 0.5 + rd(2.1) * 0.28 * rd(1) + rd(4.7) * 0.16 + rd(9.1) * 0.07; return [Math.cos(r) * d, -4 + (j ? 5 : 0) + prof(a) * Math.max(0, (t - 0.12) / 0.88) ** 1.15 * (0.38 + 0.66 * ridge), Math.sin(r) * d]; }, (p, up) => mix(mix([0.17, 0.16, 0.14], [0.085, 0.1, 0.055], p[1] / 40), [0.2, 0.175, 0.13], (0.95 - up) * 4 + 1.2 * fbm(p[0] * 0.009, p[2] * 0.009) - 0.5));
    // The city that goes on along the coast, in blocks and streets
    const ground = b.pal('#6b675f', 0.95); if (part === GROUND) for (const [x0, z0, x1, z1] of [[256, -256, 1900, 256], [-113, 256, 1900, 1900], [-113, -1900, 1900, -256]] as const) b.quad(ground, [x0, 0.6, z1], [x1, 0.6, z1], [x1, 0.6, z0], [x0, 0.6, z0]);
    if (part === GROUND) for (const [z0, z1] of [[-1900, -256], [256, 1900]] as const) b.quad(ground, [-113, -4, z0], [-113, -4, z1], [-113, 0.6, z1], [-113, 0.6, z0]);
  });
}
