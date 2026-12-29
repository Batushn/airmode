// The Galata Tower. Dimensions and sources: plan.ts. Origin on the ground in the middle of the shaft, the door looks along +Z rotated by DOOR.
import type { PrefabParams } from '../../core/types';
import { num, type Build, type P2, type P3, type Surf } from '../../world/prefabs/urban/lib/build';
import { def, pNum } from '../../world/prefabs/urban/lib/def';
import { Windows } from '../../world/prefabs/urban/lib/glass';
import { flooded } from './flood';

const TAU = Math.PI * 2, R = 8.225, BAYS = 14;
/** Heights of the storeys. */
export const T = { cornice: 31.1, arcade: 32.6, spring: 36.15, gallery: 40.04, eaves: 44.3, tip: 62.59, top: 69.6, rail: 8.52, drum: 7.2 } as const;
const DOOR = 40;
type Lod = 0 | 1 | 2;

/** Warm light: from the ground up the shaft, inside every niche, behind the railing on the drum and the cone. */
const LIGHT = /* glsl */ `
  float r = length(p.xz), h = p.y; vec3 c = vec3(1.0, 0.64, 0.32);
  // Courses of cut stone on arcade, gallery and ledges: every block has its own tone, the joints take less light
  if (h > 31.0 && h < 44.15) {
    float row = floor(h / 0.46), u = atan(p.x, p.z) * 8.2 / 0.98 + mod(row, 2.0) * 0.5, tone = fract(sin(row * 71.3 + floor(u) * 13.7) * 4375.5);
    vec2 q = abs(fract(vec2(u, h / 0.46)) - 0.5) * vec2(0.98, 0.46), e = vec2(0.49, 0.23) - q; float fw = fwidth(h) + 1e-4, joint = 1.0 - smoothstep(0.006, 0.02 + fw, min(e.x, e.y)) * 1.0;
    c *= (0.8 + 0.34 * tone) * (1.0 - 0.45 * joint * clamp(0.03 / fw, 0.0, 1.0));
    // Rain runs off the gallery: dark streaks down the piers of the arcade
    float ang = atan(p.x, p.z); c *= 1.0 - 0.4 * smoothstep(35.4, 38.6, h) * step(h, 38.9) * (0.45 + 0.55 * sin(ang * 53.0 + sin(ang * 9.0) * 2.0) * sin(ang * 23.0 + 1.3));
  }
  if (h < 32.62 && r > 7.9) {
    vec3 o = vec3(p.x, 0.0, p.z) / r, L = normalize(o * 0.42 + vec3(0.0, -1.0, 0.0));
    float a = atan(p.x, p.z) * 12.0 / 6.2831853, s = cos(fract(a) * 6.2831853) * 0.5 + 0.5, rise = smoothstep(0.0, 3.5, h);
    // Cones of the spots: narrow at the foot and still apart higher up, darker stone between them; no two lamps quite alike
    float kb = 0.6 + 0.6 * fract(sin(mod(floor(a + 0.5), 12.0) * 12.9898 + 4.1) * 43758.5453);
    float wash = mix(mix(0.2, 1.9 * kb, s * s), mix(0.42, 1.35 * kb, pow(s, 1.6)), smoothstep(1.0, 13.0, h)) * rise, relief = max(dot(n, L), 0.0) * 0.8 + 0.6 * pow(max(dot(n, L), 0.0), 3.0) + 0.55 * max(dot(n, o) - 0.35, 0.0);
    float up = h > 31.0 ? 1.5 : 0.0;
    return c * (1.9 * wash * relief * mix(1.0, 0.62, smoothstep(4.0, 30.0, h)) + up * max(-n.y, 0.0) * 0.6) * mix(vec3(1.0), vec3(1.0, 0.92, 0.82), smoothstep(16.0, 0.0, h));
  }
  if (h < 39.0) {
    // Lamps on the sill of every niche
    float w = 6.2831853 / 14.0, a = (floor(atan(p.x, p.z) / w) + 0.5) * w, R0 = 7.55; vec3 L = vec3(sin(a) * R0, 32.75, cos(a) * R0) - p; float d = dot(L, L), i = max(dot(n, L) / sqrt(d), 0.0) / (0.35 + d * 0.16);
    float deep = smoothstep(8.35, 7.7, r);
    return c * vec3(1.0, 0.94, 0.86) * (i * 3.4 * deep + deep * 0.5 + 0.055 + 0.16 * smoothstep(33.6, 32.6, h));
  }
  // The gallery slab: weathered edge, its blocks not all alike
  if (h < 40.2) return c * (0.62 * max(-n.y + 0.4, 0.0) + 0.08) * (0.62 + 0.38 * fract(sin(floor(atan(p.x, p.z) * 40.0 / 6.2831853) * 17.3) * 913.7));
  if (h < 44.6 && r < 7.6) return c * (floodRing(p, n, 8.35, 41.3, 14.0, 1.5) * 1.5 + 0.12);
  if (h > 62.4) return c * 0.3 * smoothstep(70.0, 63.0, h);
  if (h < 44.15) return c * 0.5;
  // The cone: lead panels of different age, streaked by rain, lit softer at the eaves than a ring of bulbs would
  float ang = atan(p.x, p.z), s2 = cos(ang * 7.0) * 0.5 + 0.5, k = h - 44.2, pid = mod(floor(ang * 32.0 / 6.2831853), 32.0);
  float age = (0.7 + 0.42 * fract(sin(pid * 91.7 + 3.0) * 4375.85)) * (0.8 + 0.2 * sin(ang * 257.0 + sin(ang * 41.0 + h * 0.3) * 2.5)) * mix(0.78, 1.0, smoothstep(44.2, 47.0, h));
  return vec3(1.0, 0.72, 0.42) * (0.12 + (0.3 + 1.15 * s2 * exp(-k * 0.16)) * 1.25 * exp(-k / 8.0)) * age * (0.5 + 0.5 * max(dot(n, normalize(vec3(p.x, -2.0, p.z))), 0.0));
`;

/** Opening in the round wall: angle, sill, size. The head is a pointed or round arch. */
interface Hole { a: number; y: number; w: number; h: number; arch: number }
const outline = (q: Hole, n: number): P2[] => { // from the left foot over the arch to the right foot, u around the wall
  const s = q.h - q.w / 2 * q.arch, out: P2[] = [[-q.w / 2, 0]];
  for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI; out.push([(-Math.cos(t) * q.w) / 2, s + Math.sin(t) ** (q.arch > 1 ? 0.86 : 1) * (q.w / 2) * q.arch]); }
  out.push([q.w / 2, 0]); return out;
};
const polar = (r: number, a: number, y: number): P3 => [Math.sin(a) * r, y, Math.cos(a) * r];

/** Round wall with openings; every opening gets reveals that run straight into the wall. */
function roundWall(b: Build, s: Surf, rad: number, y0: number, y1: number, holes: Hole[], seg: number, depth: number, cutsY: number[] = [], inner = 1): void {
  const as = new Set<number>(), ys = new Set<number>([y0, y1, ...cutsY]); for (let i = 0; i < seg; i++) as.add(+((i / seg) * TAU).toFixed(5));
  const span = (q: Hole): P2 => [q.a - q.w / 2 / rad, q.a + q.w / 2 / rad];
  for (const q of holes) { const [l, r] = span(q); as.add(+(((l % TAU) + TAU) % TAU).toFixed(5)); as.add(+(((r % TAU) + TAU) % TAU).toFixed(5)); ys.add(q.y); ys.add(q.y + q.h); }
  const A = [...as].sort((p, q) => p - q), Y = [...ys].filter((y) => y >= y0 && y <= y1).sort((p, q) => p - q); A.push(A[0]! + TAU);
  const hit = (a: number, y: number): boolean => holes.some((q) => { let d = (a - q.a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return Math.abs(d) * rad < q.w / 2 && y > q.y && y < q.y + q.h; });
  const P: number[] = [], N: number[] = [], I: number[] = [], v = (a: number, y: number, r = rad): number => { P.push(...polar(r, a, y)); N.push(Math.sin(a), 0, Math.cos(a)); return P.length / 3 - 1; };
  for (let i = 0; i + 1 < A.length; i++) { if (A[i + 1]! - A[i]! < 1e-4) continue; for (let j = 0; j + 1 < Y.length; j++) { if (hit((A[i]! + A[i + 1]!) / 2, (Y[j]! + Y[j + 1]!) / 2)) continue; const k = v(A[i]!, Y[j]!); v(A[i + 1]!, Y[j]!); v(A[i + 1]!, Y[j + 1]!); v(A[i]!, Y[j + 1]!); I.push(k, k + 1, k + 2, k, k + 2, k + 3); } }
  // Spandrels beside the arches
  for (const q of holes) { const o = outline(q, 8), H = q.h; for (let i = 1; i + 2 < o.length; i++) { const [u0, t0] = o[i]!, [u1, t1] = o[i + 1]!; const k = v(q.a + u0 / rad, q.y + t0); v(q.a + u1 / rad, q.y + t1); v(q.a + u1 / rad, q.y + H); v(q.a + u0 / rad, q.y + H); I.push(k, k + 1, k + 2, k, k + 2, k + 3); } }
  b.mesh(s, P, N, I);
  if (depth > 0) for (const q of holes) {
    const o = outline(q, 8), pt = (i: number, d: number): P3 => { const [u, t] = o[i]!, k = d ? inner : 1, a = q.a, f = rad - d, x = u * k; return [Math.sin(a) * f + Math.cos(a) * x, q.y + (d ? Math.min(t, q.h * (0.5 + 0.5 * inner)) : t), Math.cos(a) * f - Math.sin(a) * x]; };
    for (let i = 0; i + 1 < o.length; i++) b.quad(s, pt(i + 1, 0), pt(i, 0), pt(i, depth), pt(i + 1, depth));
    b.quad(s, pt(0, 0), pt(o.length - 1, 0), pt(o.length - 1, depth), pt(0, depth));
  }
}
/** Stones of the shaft laid one by one: courses of uneven height, every stone stands a little out of the joint. `flat`: only the front face of each, a little deeper, for further away. */
function rubble(b: Build, s: Surf, y0: number, y1: number, holes: Hole[], keep: (angle: number, y: number) => boolean, flat = false): void {
  const r = b.ctx.rng(1348), P: number[] = [], N: number[] = [], I: number[] = [], C: number[] = [];
  for (let y = y0; y < y1 - 0.12;) {
    const red = Math.abs(y - 13.1) < 0.36 || Math.abs(y - 17.1) < 0.36, big = y < 6 ? 1.3 : 1, h = red ? 0.13 : Math.min(y1 - y, (0.2 + r() * 0.2) * big);
    for (let a = r() * 0.1, end = a + TAU; a < end;) {
      let w = (red ? 0.34 : (0.26 + r() * r() * 0.75) * big) / R; if (end - a - w < 0.02) w = end - a; const m = a + w / 2;
      if (!holes.some((q) => { let d = (m - q.a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return Math.abs(d) * R < q.w / 2 + 0.2 + (w * R) / 2 && y + h > q.y - 0.1 && y < q.y + q.h + 0.24; })) {
        const out = 0.018 + r() * 0.05, j = 0.012, e = 0.045, t = red ? 0.8 : 0.72 + r() * 0.42, tint = r(), col = red ? [0.95 * t, 0.7 * t, 0.55 * t] : tint < 0.1 ? [t, 0.82 * t, 0.68 * t] : tint < 0.3 ? [0.82 * t, 0.82 * t, 0.84 * t] : [t, 0.95 * t, 0.85 * t];
        const mine = keep((((m % TAU) + TAU) % TAU), y), l = a + j / R, q = a + w - j / R, skew = (r() - 0.5) * 0.03;
        const lay = (y: number, h: number): void => { if (!mine) return; const k = P.length / 3; for (const [x, yy, o, nx, ny] of flat ? ([[l + 0.02 / R, y + j + 0.015, out - 0.014, -0.35, -0.35], [q - 0.02 / R, y + j + 0.015, out + skew - 0.014, 0.35, -0.35], [q - 0.02 / R, y + h - j - 0.015, out + skew - 0.014, 0.35, 0.35], [l + 0.02 / R, y + h - j - 0.015, out - 0.014, -0.35, 0.35]] as const) : ([[l, y + j, -0.02, -1, -1], [q, y + j, -0.02, 1, -1], [q, y + h - j, -0.02, 1, 1], [l, y + h - j, -0.02, -1, 1], [l + e / R, y + j + e * 0.8, out, -0.35, -0.35], [q - e / R, y + j + e * 0.8, out + skew, 0.35, -0.35], [q - e / R, y + h - j - e * 0.8, out + skew, 0.35, 0.35], [l + e / R, y + h - j - e * 0.8, out, -0.35, 0.35]] as const)) {
          P.push(...polar(R + o, x, yy)); const sn = Math.sin(x), cs = Math.cos(x), n = [sn + cs * nx * 0.6, ny * 0.6, cs - sn * nx * 0.6], g = Math.hypot(n[0]!, n[1]!, n[2]!); N.push(n[0]! / g, n[1]! / g, n[2]! / g); C.push(col[0]!, col[1]!, col[2]!);
        }
        for (const f of flat ? ([[0, 1, 2, 3]] as const) : ([[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]] as const)) I.push(k + f[0], k + f[1], k + f[2], k + f[0], k + f[2], k + f[3]); };
        // Rubble: some stones are two thin ones, none keeps the line of its course
        if (!red && h > 0.27 && r() < 0.34) { const m = h * (0.38 + r() * 0.24); lay(y, m); lay(y + m, h - m); } else if (red) lay(y, h); else { const a0 = (r() - 0.5) * 0.04, a1 = (r() - 0.5) * 0.04; lay(y + a0, h - a0 + a1); }
      }
      a += w;
    }
    y += h;
  }
  b.mesh(s, P, N, I, undefined, 1, C);
}

const LOW: P2[] = [[R, 30.9], [8.3, 31.0], [8.36, 31.2], [8.36, 31.34], [8.5, 31.46], [8.74, 31.62], [8.88, 31.86], [8.9, 32.1], [8.82, 32.32], [8.62, 32.46], [8.62, 32.6], [6.2, 32.64]];
const HIGH: P2[] = [[8.16, 38.85], [8.24, 38.95], [8.24, 39.1], [8.4, 39.2], [8.62, 39.36], [8.76, 39.58], [8.76, 39.8], [8.7, 39.92], [8.7, 40.04], [7.1, 40.06]];
const EAVE: P2[] = [[7.15, 43.3], [7.24, 43.36], [7.24, 43.55], [7.4, 43.7], [7.62, 44.02], [7.62, 44.12]];
const ROOF: P2[] = [[7.66, 44.1], [7.66, 44.22], [6.42, 44.5], [6.3, 44.62], [0.34, 62.3], [0.2, 62.59]];
/** Radius of the cone at a height. */
export const coneAt = (y: number): number => 6.3 + ((0.34 - 6.3) * (y - 44.62)) / (62.3 - 44.62);

const OPENINGS = (() => {
  const bay = TAU / BAYS;
  const big: Hole[] = Array.from({ length: 7 }, (_, i) => ({ a: (i + 0.25) * (TAU / 7), y: 24.7, w: 1.15, h: 1.95, arch: 1.15 })), small: Hole[] = Array.from({ length: 14 }, (_, i) => ({ a: (i + 0.5) * bay, y: 28.3, w: 0.62, h: 1.15, arch: 1.15 })), slit: Hole[] = Array.from({ length: 5 }, (_, i) => ({ a: 0.5 + i * 1.21, y: 9.4 + (i % 3) * 3.6, w: 0.26, h: 0.62, arch: 0.4 })), four: Hole[] = Array.from({ length: 7 }, (_, i) => ({ a: (i + 0.8) * (TAU / 7), y: 21.1, w: 0.4, h: 0.62, arch: 0.4 }));
  const door: Hole = { a: (DOOR * Math.PI) / 180, y: 2.3, w: 1.5, h: 2.9, arch: 1 }, holes = [...big, ...small, ...slit, ...four, door];
  return { big, small, slit, four, door, holes };
})();
const wear = (x: number, y: number, z: number): [number, number] => [0.5 * Math.exp(-Math.max(0, y) / 1.2) + 0.35 * Math.exp(-Math.abs(y - 30.6) / 1.4) + 0.18 * (0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 9 + y * 0.12)), 0.12];

const AROUND = 6, FLOORS = [0.75, 11, 21, 30.85];
/** Pieces the stones of the shaft come in close up, each culled on its own: all of them at once are 170 000 triangles. Part RUBBLE is the whole shaft with two triangles
 * a stone. It lies under the pieces and goes as a whole, so no edge between pieces shows from the square. */
export const RUBBLE = AROUND * (FLOORS.length - 1);
function stones(b: Build, p: PrefabParams): void {
  const part = num(p, 'part', 0), k = part % AROUND, f = Math.floor(part / AROUND);
  b.wear = wear;
  const all = part === RUBBLE; b.lod(0, all ? 50 : 13, () => rubble(b, flooded(b, b.tex('rock_face_03', { tint: '#c4e1ff', scale: 1.7, variation: 0.5 }), 'galata', LIGHT), FLOORS[0]!, FLOORS[3]!, OPENINGS.holes, (a, y) => all || Math.floor((a / TAU) * AROUND) === k && y >= FLOORS[f]! && y < FLOORS[f + 1]!, all));
  b.wear = undefined;
}

function tower(b: Build, _p: PrefabParams): void {
  const lit = (s: Surf): Surf => flooded(b, s, 'galata', LIGHT);
  const stone = lit(b.tex('rock_wall_08', { tint: '#f6eddc', scale: 2.4, variation: 0.6 })), ashlar = lit(b.tex('concrete_wall_001', { tint: '#dfd0b2', scale: 1.7 })), brick = lit(b.tex('concrete_wall_001', { tint: '#e2bd92', scale: 1.2 })), lead = lit(b.tuv('concrete_wall_008', { tint: '#c4ccd8', roughness: 0.75, scale: 2.4 }));
  const iron = b.pal('#17191b', 0.5, 0.5), gold = lit(b.pal('#b98a3c', 0.35, 0.9)), bulb = b.pal('#ffd9a0', 0.4, 0, { color: '#ffca82', k: 14 }), oak = b.tuv('weathered_planks', { tint: '#6b4a30' });
  const fr = '#2f3336', bay = TAU / BAYS, { big, small, slit, four, door, holes } = OPENINGS;
  const build = (lod: Lod): void => {
    const W = new Windows(b), seg = lod === 0 ? 84 : lod === 1 ? 56 : 36, glaze = (q: Hole, rad: number, d: number, on: boolean, k = 1): void => { const a = q.a, f = rad - d + 0.03; W.add(q.w * k, q.h * (0.5 + 0.5 * k), [Math.sin(a) * f, q.y + (q.h * (0.5 + 0.5 * k)) / 2, Math.cos(a) * f], (a * 180) / Math.PI, { panes: [q.w > 1 ? 2 : 1, q.h > 1.5 ? 2 : 1], frame: fr, lit: on, kind: 'home', wobble: 0.4, seed: (q.a * 7.3) % 1, curtain: 0, tint: '#ffcf94', glow: 0.6, room: { size: [4, 3.2, 3.4], at: [2, 1.5] } }); };
    // Shaft: a core with the openings, and in front of it stone by stone (gl_stones)
    roundWall(b, stone, lod ? R + 0.025 : R - 0.015, 0, 31, lod === 2 ? [] : holes, seg, lod === 2 ? 0 : 0.75, [2, 6, 12.9, 13.45, 16.9, 17.45, 22]);
    b.lathe(stone, [[R + 0.5, -2.5], [R + 0.5, 0.35], [R + 0.28, 0.62], [R + 0.02, 0.8]], [0, 0, 0], { seg });
    if (lod === 2) for (const q of [...big, ...small]) glaze(q, R + 0.12, 0, true); else for (const q of [...big, ...small, ...slit, ...four]) glaze(q, R, 0.7, q.y > 24);
    // Arches of cut stone and brick around the windows
    if (lod < 2) for (const q of [...big, ...small, door]) {
      const o = outline(q, lod ? 6 : 12), t = q.w > 1 ? 0.26 : 0.17, up = o.slice(1, -1);
      for (let i = 0; i + 1 < up.length; i++) { const [u0, t0] = up[i]!, [u1, t1] = up[i + 1]!, c0 = [u0 * (1 + (2 * t) / q.w), (t0 - (q.h - (q.w / 2) * q.arch)) * (1 + (2 * t) / (q.w * q.arch)) + q.h - (q.w / 2) * q.arch], c1 = [u1 * (1 + (2 * t) / q.w), (t1 - (q.h - (q.w / 2) * q.arch)) * (1 + (2 * t) / (q.w * q.arch)) + q.h - (q.w / 2) * q.arch], z = R + 0.075, at = (u: number, y: number, r = z): P3 => polar(r, q.a + u / R, q.y + y), k = i % 2 ? 0.86 : 1.06; b.quad(brick, at(u0, t0), at(u1, t1), at(c1[0]!, c1[1]!), at(c0[0]!, c0[1]!), { tone: k }); b.quad(brick, at(c0[0]!, c0[1]!), at(c1[0]!, c1[1]!), at(c1[0]!, c1[1]!, R - 0.02), at(c0[0]!, c0[1]!, R - 0.02), { tone: k * 0.8 }); }
      for (const g of [-1, 1]) for (let y = 0; y < q.h - q.w / 2 - 0.05; y += 0.3) b.at(polar(R + 0.02, q.a + (g * (q.w / 2 + t / 2)) / R, q.y + y + 0.15), () => b.box(ashlar, [t * (Math.round(y / 0.3) % 2 ? 1 : 1.25), 0.28, 0.13], [0, 0, 0], { bevel: lod ? 0 : 0.012, tone: 0.92 + b.rng() * 0.14 }), [0, (q.a * 180) / Math.PI, 0]);
      b.at(polar(R + 0.03, q.a, q.y - 0.07), () => b.box(ashlar, [q.w + 2 * t, 0.14, 0.2], [0, 0, 0], { bevel: lod ? 0 : 0.015 }), [0, (q.a * 180) / Math.PI, 0]);
    }
    // Ledges
    b.lathe(ashlar, LOW, [0, 0, 0], { seg, sharp: 34 }); b.lathe(ashlar, HIGH, [0, 0, 0], { seg, sharp: 34 }); b.lathe(ashlar, EAVE, [0, 0, 0], { seg, sharp: 34 });
    if (!lod) for (const [rr, y, n] of [[8.905, 32.0, 56], [8.77, 39.7, 56]] as const) for (let i = 0; i < n; i++) b.at(polar(rr - 0.05, ((i + 0.5) / n) * TAU, y), () => b.box(b.pal('#7d7058', 0.95), [0.05, 0.3, 0.09], [0, -0.05, 0.028], { skip: 'z' }), [0, ((i + 0.5) / n) * 360, 0]);
    // Arcade: niches that narrow towards the windows
    const niches: Hole[] = Array.from({ length: BAYS }, (_, i) => ({ a: (i + 0.5) * bay, y: T.arcade, w: 2.62, h: T.spring - T.arcade + 1.31, arch: 1 }));
    roundWall(b, lod === 2 ? ashlar : ashlar, 8.2, T.arcade, 38.95, niches, lod === 2 ? 28 : 56, 0);
    for (const q of niches) {
      const n = lod === 0 ? 14 : lod === 1 ? 8 : 5, o = outline(q, n), D = 1.95, win: Hole = { a: q.a, y: T.arcade + 0.32, w: 1.12, h: 2.55, arch: 1 }, iw = 1.72 / 2.62, pt = (i: number, d: number): P3 => { const [u, t] = o[i]!, a = q.a, k = d ? iw : 1, x = u * k, y = d ? Math.min(t, 3.1 + Math.max(0, t - 3.55) * 0.62) : t; if (!d) return polar(8.2, a + u / 8.2, q.y + y); const f = 8.2 * Math.cos(1.31 / 8.2) - D; return [Math.sin(a) * f + Math.cos(a) * x, q.y + y, Math.cos(a) * f - Math.sin(a) * x]; };
      for (let i = 0; i + 1 < o.length; i++) { // cheeks of cut stone, vault of brick
        const s = i > 0 && i + 2 < o.length ? brick : ashlar; b.quad(s, pt(i + 1, 0), pt(i, 0), pt(i, 1), pt(i + 1, 1));
      }
      const f = 8.2 * Math.cos(1.31 / 8.2) - D, deg = (q.a * 180) / Math.PI;
      b.at([Math.sin(q.a) * f, q.y, Math.cos(q.a) * f], () => {
        const top = 3.82, hw = 0.88; // back wall around the arched window
        if (lod === 2) b.quad(ashlar, [-hw, 0, 0], [hw, 0, 0], [hw, top, 0], [-hw, top, 0]);
        else {
          const w = outline(win, lod ? 6 : 10); b.quad(ashlar, [-hw, 0, 0], [hw, 0, 0], [hw, 0.32, 0], [-hw, 0.32, 0]); for (const g of [-1, 1]) b.quad(ashlar, [g > 0 ? 0.56 : -hw, 0.32, 0], [g > 0 ? hw : -0.56, 0.32, 0], [g > 0 ? hw : -0.56, top, 0], [g > 0 ? 0.56 : -hw, top, 0]);
          for (let i = 1; i + 2 < w.length; i++) { const [u0, t0] = w[i]!, [u1, t1] = w[i + 1]!; b.quad(ashlar, [u0, 0.32 + t0, 0], [u1, 0.32 + t1, 0], [u1, top, 0], [u0, top, 0]); }
          for (let i = 0; i + 1 < w.length; i++) { const [u0, t0] = w[i]!, [u1, t1] = w[i + 1]!; b.quad(ashlar, [u1, 0.32 + t1, 0], [u0, 0.32 + t0, 0], [u0, 0.32 + t0, -0.2], [u1, 0.32 + t1, -0.2]); }
          if (!lod) { for (const g of [-1, 1]) b.box(ashlar, [0.12, 0.14, 1.9], [g * 1.02, 3.52, 0.95], { rot: [0, g * 12, 0], bevel: 0.02 }); b.box(iron, [0.5, 0.1, 0.16], [0, 0.07, 0.75], { bevel: 0.02 }); b.box(bulb, [0.4, 0.02, 0.08], [0, 0.125, 0.75]); }
        }
        W.add(1.12, 2.55, [0, 0.32 + 1.275, lod === 2 ? 0.03 : -0.17], 0, { panes: [2, 3], frame: fr, lit: true, kind: 'home', wobble: 0.3, seed: (q.a * 3.7) % 1, tint: '#ffcf94', glow: 0.7, room: { size: [4.5, 3.6, 4], at: [2.25, 1.7] } });
      }, [0, deg, 0]);
      if (lod < 2) { // moulding around the arch
        const m = o.slice(1, -1), sp = q.h - q.w / 2, up = ([u, t]: P2): P2 => [u * 1.13, sp + (t - sp) * 1.13]; for (let i = 0; i + 1 < m.length; i++) { const p0 = m[i]!, p1 = m[i + 1]!, q0 = up(p0), q1 = up(p1), at = (p: P2, r = 8.27): P3 => polar(r, q.a + p[0] / 8.2, q.y + p[1]); b.quad(ashlar, at(p0), at(p1), at(q1), at(q0), { tone: i % 2 ? 0.9 : 1.08 }); b.quad(ashlar, at(q0), at(q1), at(q1, 8.18), at(q0, 8.18), { tone: 0.7 }); }
      }
      if (!lod) b.at(polar(8.24, q.a + bay / 2, T.spring), () => b.box(ashlar, [1.16, 0.16, 0.14], [0, 0, 0], { bevel: 0.03 }), [0, deg + 180 / BAYS, 0]);
    }
    // Drum behind the gallery with its arched doors
    const drum: Hole[] = Array.from({ length: BAYS }, (_, i) => ({ a: (i + 0.5) * bay, y: T.gallery + 0.12, w: 1.02, h: 2.3, arch: 1 }));
    roundWall(b, ashlar, T.drum, T.gallery, 43.4, lod === 2 ? [] : drum, lod === 2 ? 28 : 56, lod === 2 ? 0 : 0.34); for (const q of drum) glaze(q, T.drum + (lod === 2 ? 0.36 : 0), 0.32, true);
    // Lead on the roof: sheets with standing seams
    b.lathe(lead, ROOF, [0, 0, 0], { seg: lod === 2 ? 28 : 56, sharp: 25 }); b.lathe(b.pal('#2b2722', 0.9), [[7.2, 43.95], [7.66, 44.1]], [0, 0, 0], { seg: 40 });
    if (lod < 2) {
      const n = 32; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, y1 = i % 4 === 0 ? 62 : i % 2 === 0 ? 57.5 : 52.8; b.sweep(lead, [[-0.025, 0], [0.025, 0], [0.012, 0.07], [-0.012, 0.07]], [polar(7.62, a, 44.24), polar(6.44, a, 44.51), polar(6.3, a, 44.64), polar(coneAt(y1), a, y1)], { up: [Math.sin(a), 0.36, Math.cos(a)] }); }
      if (!lod) for (let y = 46.1; y < 61; y += 1.5) b.lathe(lead, [[coneAt(y) + 0.004, y], [coneAt(y) + 0.028, y + 0.01], [coneAt(y + 0.06) + 0.006, y + 0.06]], [0, 0, 0], { seg: 56 });
      for (const deg of [0, 90, 180, 270]) { // dormers to the four winds
        const a = ((deg + 22) * Math.PI) / 180, y = 48.7, f = coneAt(y) + 0.12; b.at([Math.sin(a) * f, y, Math.cos(a) * f], () => {
          b.box(lead, [0.12, 1.2, 1.0], [-0.42, 0.6, -0.42]); b.box(lead, [0.12, 1.2, 1.0], [0.42, 0.6, -0.42]); b.box(b.pal('#0e1012', 0.4), [0.74, 1.05, 0.04], [0, 0.62, -0.16]); b.box(lead, [0.96, 0.1, 0.16], [0, 0.06, 0]);
          for (const g of [-1, 1]) b.quad(lead, ...(g > 0 ? [[0, 1.72, 0.12], [0.62, 1.14, 0.12], [0.62, 1.14, -1.1], [0, 1.72, -1.3]] : [[-0.62, 1.14, 0.12], [0, 1.72, 0.12], [0, 1.72, -1.3], [-0.62, 1.14, -1.1]]) as [P3, P3, P3, P3]); b.mesh(lead, [-0.56, 1.18, 0.02, 0.56, 1.18, 0.02, 0, 1.7, 0.02], [0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2], [0, 0, 1, 0, 0.5, 0.5]);
        }, [0, deg + 22, 0]);
      }
    }
    // Finial of gilded bronze: ball, bulb, spire
    b.lathe(gold, [[0.34, 62.3], [0.3, 62.6], [0.2, 62.8], [0.24, 62.95], [0.62, 63.35], [0.72, 63.75], [0.6, 64.15], [0.26, 64.45], [0.2, 64.65], [0.36, 64.9], [0.42, 65.2], [0.3, 65.5], [0.18, 65.7], [0.24, 66.1], [0.3, 66.9], [0.2, 67.7], [0.1, 68.2], [0.05, 69.6], [0, 69.62]], [0, 0, 0], { seg: lod ? 10 : 20, sharp: 60 });
    // Railing: posts with stone balls, iron between them, a lamp on every post
    for (let i = 0; i < BAYS; i++) {
      const a = i * bay, deg = (a * 180) / Math.PI;
      if (lod < 2) b.at(polar(T.rail, a, T.gallery), () => { b.box(ashlar, [0.3, 1.12, 0.3], [0, 0.56, 0], { bevel: lod ? 0 : 0.02 }); b.box(ashlar, [0.38, 0.08, 0.38], [0, 1.14, 0], { bevel: lod ? 0 : 0.02 }); b.sphere(ashlar, 0.175, [0, 1.34, 0], { seg: lod ? 8 : 16 }); }, [0, deg, 0]);
      b.at(polar(8.0, a, 0), () => b.sphere(bulb, lod === 2 ? 0.16 : 0.085, [0, 41.0, 0], { seg: 8 })); if (!lod) b.tube(iron, [polar(8.0, a, 40.06), polar(8.0, a, 40.95)], 0.02, { seg: 6 });
      const n = lod === 0 ? 5 : lod === 1 ? 3 : 1; for (let k = 0; k < n; k++) {
        const a0 = a + (bay * (k + (k ? 0 : 0.045))) / n, a1 = a + (bay * (k + 1 - (k === n - 1 ? 0.045 : 0))) / n, p = polar(T.rail, a0, 0), q = polar(T.rail, a1, 0), bar = (y: number, t: number): void => b.tube(iron, [[p[0], T.gallery + y, p[2]], [q[0], T.gallery + y, q[2]]], t, { seg: 5, caps: false }); bar(1.1, 0.032); bar(0.12, 0.018); if (lod === 0) { bar(0.86, 0.014); for (let j = 0; j < 6; j++) { const t = (j + 0.5) / 6, x = p[0] + (q[0] - p[0]) * t, z = p[2] + (q[2] - p[2]) * t; b.box(iron, [0.018, 0.98, 0.018], [x, T.gallery + 0.6, z], { skip: 'yY' }); if (j % 2) b.tube(iron, Array.from({ length: 8 }, (_, m): P3 => { const w = (m / 8) * TAU, c = Math.cos(a0), s = -Math.sin(a0); return [x + c * Math.cos(w) * 0.07, T.gallery + 0.62 + Math.sin(w) * 0.16, z + s * Math.cos(w) * 0.07]; }), 0.009, { seg: 4, closed: true }); } } else if (lod === 1) { for (const t of [0.25, 0.75]) b.box(iron, [0.03, 1, 0.03], [p[0] + (q[0] - p[0]) * t, T.gallery + 0.6, p[2] + (q[2] - p[2]) * t], { skip: 'yY' }); }
      }
    }
    // Bulbs under the eaves, one by one, a few dark; far away a faint line
    if (lod === 2) b.lathe(b.pal('#ffd9a0', 0.4, 0, { color: '#ffca82', k: 4 }), [[7.655, 43.99], [7.7, 44.03], [7.655, 44.08]], [0, 0, 0], { seg: 28 });
    else for (let i = 0; i < 112; i++) if ((i * 37) % 23 !== 5) b.at(polar(7.69, (i / 112) * TAU, 44.03), () => b.sphere(bulb, 0.045, [0, 0, 0], { seg: lod ? 4 : 6 }));
    // Door above a double flight of marble steps
    b.at([0, 0, 0], () => {
      const m = lit(b.tex('concrete_wall_008', { tint: '#e8dcd0' })); if (lod < 2) { b.box(oak, [1.5, 2.9, 0.08], [0, 3.72, R - 0.5]); b.box(m, [1.95, 0.24, 0.5], [0, 5.32, R + 0.12], { bevel: 0.03 }); }
      b.box(m, [2.4, 0.16, 1.7], [0, 2.22, R + 0.95], { bevel: lod ? 0 : 0.02 }); b.box(stone, [2.3, 2.9, 1.6], [0, 0.7, R + 0.9], { skip: 'yY' });
      for (const g of [-1, 1]) for (let i = 0; i < 12; i++) { const y = 2.22 - ((i + 1) * 2.3) / 12; b.box(i ? m : m, [0.36, 2.6, 1.5], [g * (1.36 + i * 0.32), y - 1.22, R + 0.95 + i * 0.06], { bevel: lod ? 0 : 0.012, skip: 'y' }); }
      if (lod < 2) for (const g of [-1, 1]) { b.tube(iron, [[g * 1.15, 3.3, R + 1.72], [g * 1.2, 3.3, R + 1.72], [g * 5.0, 0.95, R + 2.4]], 0.025, { seg: 6 }); for (let i = 0; i <= 8; i++) { const t = i / 8; b.box(iron, [0.025, 1.0, 0.025], [g * (1.2 + 3.8 * t), 2.82 - 2.32 * t, R + 1.72 + 0.68 * t], { skip: 'yY' }); } } if (lod < 2) b.tube(iron, [[-1.15, 3.3, R + 1.72], [1.15, 3.3, R + 1.72]], 0.025, { seg: 6 });
    }, [0, DOOR, 0]);
    W.flush();
  };
  b.wear = wear;
  b.lod(0, 6, () => build(0)); b.ghost(() => { b.lod(6, 170, () => build(1)); b.lod(170, 1e9, () => build(2)); }); b.wear = undefined;
  // Colliders follow what is seen: niches, ledges, the walk behind the railing, the cone
  b.cmesh('rock', (q) => {
    const s = q.pal('#fff'); q.lathe(s, [[R + 0.5, -2.5], [R + 0.5, 0.4], [R + 0.05, 0.8], [R + 0.05, 30.95], [8.36, 31.3], [8.9, 31.9], [8.62, 32.5], [6.3, 32.62]], [0, 0, 0], { seg: 40 }); q.lathe(s, [[6.3, 32.62], [6.3, 38.9]], [0, 0, 0], { seg: 42 });
    const holes: Hole[] = Array.from({ length: BAYS }, (_, i) => ({ a: (i + 0.5) * bay, y: T.arcade, w: 2.62, h: T.spring - T.arcade + 1.31, arch: 1 })); roundWall(q, s, 8.2, T.arcade, 38.95, holes, 28, 0);
    for (const h of holes) { const o = outline(h, 5), pt = (i: number, d: number): P3 => { const [u, t] = o[i]!, k = d ? 0.66 : 1, f = 8.09 - (d ? 1.9 : 0); return [Math.sin(h.a) * f + Math.cos(h.a) * u * k, h.y + (d ? Math.min(t, 3.7) : t), Math.cos(h.a) * f - Math.sin(h.a) * u * k]; }; for (let i = 0; i + 1 < o.length; i++) q.quad(s, pt(i + 1, 0), pt(i, 0), pt(i, 1), pt(i + 1, 1)); }
    q.lathe(s, [[8.2, 38.95], [8.76, 39.6], [8.7, 40.04], [T.drum, 40.06], [T.drum, 43.4], [7.66, 44.1], [6.42, 44.5], [6.3, 44.62], [0.34, 62.3], [0.6, 63.7], [0.2, 64.6], [0.3, 66.9], [0.05, 69.6]], [0, 0, 0], { seg: 40 });
  });
  for (let i = 0; i < BAYS; i++) { const a = (i + 0.5) * bay; b.at(polar(T.rail * Math.cos(bay / 2), a, T.gallery + 0.55), () => b.cbox('metal', [2 * T.rail * Math.sin(bay / 2), 1.12, 0.07], [0, 0, 0]), [0, (a * 180) / Math.PI, 0]); }
  b.at([0, 0, 0], () => { b.cbox('rock', [2.4, 3, 1.7], [0, 0.8, R + 0.95]); for (const g of [-1, 1]) b.cbox('rock', [4.4, 0.6, 1.5], [g * 3.1, 1.0, R + 1.2], [0, 0, -g * 31]); }, [0, DOOR, 0]);
  // What the lamps throw at the houses and the square
  for (let i = 0; i < 7; i++) b.light({ type: 'point', pos: polar(12.5, (i / 7) * TAU, 5), color: '#ffb163', intensity: 22, range: 28, bake: true });
  for (let i = 0; i < 4; i++) b.light({ type: 'point', pos: polar(10.5, (i / 4) * TAU + 0.4, 35), color: '#ffb163', intensity: 5, range: 22, bake: true });
}
export const TOWER_PREFABS = [def('gl_tower', ['Galata Tower', 'Galata Kulesi'], 'urban', [], tower, ['landmark']), def('gl_stones', ['Stones of the Galata Tower', 'Galata Kulesi taşları'], 'urban', [pNum('part', ['Part', 'Parça'], 0, 0, RUBBLE)], stones, ['landmark'])];
