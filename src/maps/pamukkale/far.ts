// The country around the site: the fault slope that goes on beside the white one, the plain of the Çürüksu with its villages, the high land, the mountains.
import * as THREE from 'three';
import type { PrefabContext, PrefabDef, PrefabPart } from '../../core/types';
import { settings } from '../../core/store';
import { num } from '../../world/prefabs/industrial/define';
import { extend, swap } from '../../world/vegetation/foliage';
import { ground, lerp, noise, smooth } from './plan';
import { group, type Sort } from './plants';

type P3 = [number, number, number];
const mix = (a: number[], b: number[], t: number): P3 => { const q = Math.min(1, Math.max(0, t)); return [a[0]! + (b[0]! - a[0]!) * q, a[1]! + (b[1]! - a[1]!) * q, a[2]! + (b[2]! - a[2]!) * q]; };

/** The ring in sectors, each with near land, far land and mountains, and the slope of the fault on both sides in runs: small pieces, so that what lies beside and behind the pilot is not drawn. */
const SECTORS = 16, RUNS = 4;
export const PIECES = SECTORS * 3 + RUNS * 2;
const TURN = (Math.PI * 2) / SECTORS;

// ───────── ground

/** Metres from the plateau down to the plain, and metres along the fault (east is positive). */
const fall = (x: number, z: number): number => -0.488 * x + 0.873 * z, run = (x: number, z: number): number => 0.873 * x + 0.488 * z;
/** The slope lies between these two. Its fine mesh and the coarse land around it overlap at the border. */
const HEAD = 252, TOE = 414, END = 2200;
const onFault = (x: number, z: number, d: number): boolean => { const D = fall(x, z); return D > HEAD + 10 && D < TOE - 14 && d < END; };
const fold = (x: number, z: number): number => 1 - Math.abs(noise(x + 31, z + 17, 91));
/** Ravines that run down the slope, ribs between them, ledges of hard stone. Also says how much of the place is ravine and ledge. */
function relief(x: number, z: number, D: number): [y: number, ravine: number, ledge: number] {
  const s = run(x, z), mid = smooth(258, 296, D) * smooth(408, 372, D); if (mid <= 0) return [0, 0, 0];
  const a = (1 - Math.abs(noise(s / 52 + 0.4 * noise(s / 70, D / 60, 71), D / 210, 72))) ** 5, b = (1 - Math.abs(noise(s / 19 + 0.5 * noise(s / 30, D / 30, 73), D / 90, 74))) ** 4;
  const ledge = smooth(0.12, 0.42, noise(s / 27, D / 13, 75) + 0.3 * noise(s / 8, D / 6, 76));
  return [mid * (-8.5 * a - 2.6 * b + 2.8 * ledge + 1.5 * noise(s / 9, D / 9, 77)), mid * Math.max(a, b * 0.6), mid * ledge];
}
/** The generator goes on with the plateau and its step up to the horizon. Farther out this land lies a little above it. */
const land = (x: number, z: number): number => rise(x, z) + 6 * lerp(smooth(450, 560, Math.hypot(x, z)), smooth(620, 1000, Math.hypot(x, z)), smooth(250, 275, fall(x, z)));
function rise(x: number, z: number): number {
  const D = fall(x, z) + 16 * noise(x / 70, z / 70, 96) + 6 * noise(x / 24, z / 24, 97), r = Math.hypot(x, z), slope = 1.3 + 80 * smooth(400, 262, D);
  if (D > 262) return slope + relief(x, z, D)[0] + (D < 420 ? 2 * noise(x / 15, z / 15, 98) * smooth(420, 390, D) : 0) + 0.5 * noise(x / 90, z / 90, 99) * smooth(390, 420, D);
  // Hills only behind the edge: the plateau runs out level into the slope
  return 78.4 + smooth(240, 20, D) * (Math.max(0, r - 760) * 0.075 * (0.4 + 0.9 * fold(x / 300, z / 300)) + smooth(560, 900, r) * 26 * fold(x / 130, z / 130)) + smooth(240, 262, D) * 2.6;
}
/** Next to the map the land starts under the ground and takes over where the plan fades out; on the high land the generator goes on by itself. */
export function edge(x: number, z: number, d: number): number {
  const L = land(x, z), t = smooth(438, 505, d), w = smooth(250, 275, fall(x, z));
  return L + (t < 1 ? w * (1 - t) * (ground(x, z) - L) : 0) - lerp(4.5 * (1 - smooth(430, 446, d)), 1.7 * (1 - smooth(423, 433, d)), w) + 0.6 * smooth(436, 452, d);
}
// The colours of the terrain layers of the map: withered grass, dry earth, limestone
const STRAW: P3 = [0.315, 0.235, 0.105], EARTH: P3 = [0.33, 0.25, 0.14], STONE: P3 = [0.50, 0.44, 0.335], MAQUIS: P3 = [0.115, 0.115, 0.052], WOOD: P3 = [0.085, 0.095, 0.042];
function soil(x: number, z: number): [...P3, number] {
  const D = fall(x, z) + 16 * noise(x / 70, z / 70, 96) + 6 * noise(x / 24, z / 24, 97), s = noise(x / 40, z / 40, 95) * 0.5 + 0.5, t = noise(x / 11, z / 11, 94);
  // Next to the map the plain has the dry grass of the map, the fields start behind it
  if (D > 408) { const n = smooth(470, 580, Math.hypot(x, z) + 30 * t); return [...mix(STRAW, [0.24, 0.215, 0.12], n), 1 - 0.5 * n]; }
  if (D > 262) { const [, ravine, ledge] = relief(x, z, D); return [...mix(mix(mix(STRAW, EARTH, s + 0.3 * t), STONE, ledge * 0.85), MAQUIS, ravine * 1.1 - 0.15), 1]; }
  return [...mix(mix(STRAW, EARTH, s * 1.4 - 0.3), WOOD, 0.75 * smooth(0, 0.42, noise(x / 95, z / 95, 89) + 0.35 * t)), 1];
}

/** Dry land up close and far away. Vertex colour: mean colour, alpha: 1 stony land, 0.5 fields of the plain, 0 something that was built. */
const paints = new WeakMap<THREE.Material, THREE.MeshStandardMaterial>();
function earth(ctx: PrefabContext): THREE.MeshStandardMaterial {
  const base = ctx.material('rock_face_03', { vertexColors: true, scale: 9, variation: 0.3 }), have = paints.get(base); if (have) return have;
  const m = base.clone(); m.name = 'pamukkale far';
  extend(m, 'pamukkale-far', (s) => {
    if (!s.fragmentShader.includes('#include <lights_physical_fragment>')) return;
    s.fragmentShader = swap(s.fragmentShader, '#include <lights_physical_fragment>', /* glsl */ `
      // Relief of stony ground in metres: humps of some metres with crumbs on them, and the folds of the land where it is far away
      #define pfRel(p) (3.4 * texture(amNoise, (p) / 67.0).r + 0.8 * texture(amNoise, (p).yx / 15.0).g + 7.0 * texture(amNoise, (p) / 310.0 + 0.4).g)
      // The scan of a rock face lends its grain to all of the dry land, only fields and houses do without
      diffuseColor.rgb = vColor.rgb; float grain = clamp(dot(amAlbedo, vec3(0.3, 0.5, 0.2)) / 0.16, 0.3, 1.9), own = smoothstep(0.6, 0.9, vColor.a), low = max(1.0 - smoothstep(4.0, 15.0, vAmPos.y), smoothstep(68.0, 78.0, vAmPos.y) * (1.0 - smoothstep(445.0, 600.0, length(vAmPos.xz))));
      // The foot of the slope and the first strip of the plain and of the high land are earth with dry grass like the map, not rock
      grain = mix(grain, 1.0, 0.75 * low);
      normal = normalize(mix(nonPerturbedNormal, normal, own * (1.0 - 0.6 * low))); metalnessFactor = 0.0; roughnessFactor = mix(0.95, roughnessFactor, own);
      if (vColor.a > 0.25) {
        vec3 P = vAmPos, N = transformNormalByInverseViewMatrix(normal, viewMatrix); float px = max(length(dFdx(P)), length(dFdy(P))), e = max(0.3, px * 0.7);
        vec4 A = texture(amNoise, P.xz / 67.0), B = texture(amNoise, P.zx / 15.0), C = texture(amNoise, P.xz / 310.0 + 0.4), D = texture(amNoise, P.xz / 5.3);
        float h = pfRel(P.xz); vec2 g = vec2(pfRel(P.xz + vec2(e, 0.0)) - h, pfRel(P.xz + vec2(0.0, e)) - h) / e;
        vec3 up = vec3(g.x, 0.0, g.y); N = normalize(N - (up - N * dot(up, N)) * (0.12 + 0.83 * own * (1.0 - 0.8 * low))); normal = normalize(mat3(viewMatrix) * N);
        vec3 dry = diffuseColor.rgb * grain;
        dry *= (0.74 + 0.52 * B.r) * (0.88 + 0.24 * D.g) * mix(vec3(1.10, 1.0, 0.84), vec3(0.90, 0.98, 1.08), A.g);
        // Bare limestone looks out where the ground is steep, in bands
        float rock = smoothstep(0.64, 0.78, A.g * 0.42 + B.g * 0.24 + C.r * 0.34 + (1.0 - N.y) * 0.30) * (1.0 - low);
        dry = mix(dry, vec3(0.52, 0.455, 0.35) * (0.35 + 0.65 * grain) * (0.8 + 0.4 * B.r), rock * 0.72);
        // Low scrub that is too small and too much to be planted one by one: tufts up close, a grey green breath from afar
        float tuft = smoothstep(0.60, 0.70, texture(amNoise, P.xz / 38.0 + 0.7).r * 0.55 + B.b * 0.15 + D.r * 0.30) * (1.0 - 0.7 * rock) * (0.48 - 0.26 * low);
        dry = mix(dry, vec3(0.088, 0.092, 0.040) * (0.6 + 0.8 * D.g), tuft);
        // Fields: long strips with furrows, hedges and ways between them
        // Two lots of land with the strips at different angles, rows of different length, the strips bent a little by the lie of the land
        vec4 Z = texture(amNoise, P.xz / 1100.0 + 0.2); vec2 ax = Z.b > 0.52 ? vec2(0.62, 0.785) : vec2(0.873, 0.488);
        vec2 f = vec2(dot(P.xz, ax) / 150.0 + 0.09 * sin(P.x / 83.0 + P.z / 131.0) + 0.22 * (C.g - 0.5), dot(P.xz, vec2(-ax.y, ax.x)) / 74.0 + 0.12 * sin(P.x / 160.0) + 0.16 * (C.r - 0.5));
        float rr = fract(sin(floor(f.y) * 78.233 + Z.b * 9.0) * 43758.5); f.x = f.x * mix(0.5, 1.8, rr) + 0.37 * floor(f.y) + rr * 5.0; vec2 c = floor(f), q = fract(f);
        float r1 = fract(sin(dot(c, vec2(12.71, 31.17))) * 4375.85), r2 = fract(r1 * 57.31), edge = min(min(q.x, 1.0 - q.x) * 150.0, min(q.y, 1.0 - q.y) * 74.0);
        vec3 crop = r1 < 0.22 ? vec3(0.34, 0.27, 0.13) : r1 < 0.42 ? vec3(0.105, 0.15, 0.05) : r1 < 0.62 ? vec3(0.235, 0.18, 0.11) : r1 < 0.80 ? vec3(0.15, 0.185, 0.068) : vec3(0.29, 0.25, 0.12);
        float rows = 0.5 + 0.5 * sin((r2 < 0.5 ? q.x * 150.0 : q.y * 74.0) * 2.1); crop *= (0.80 + 0.40 * B.r) * (1.0 - 0.28 * rows * (1.0 - smoothstep(0.4, 1.4, px)));
        crop = mix(vec3(0.075, 0.09, 0.038) * (0.7 + 0.7 * D.r), crop, smoothstep(1.2, 3.2, edge + 2.2 * (B.g - 0.5)));
        diffuseColor.rgb = mix(crop, dry, own);
      }
      #include <lights_physical_fragment>`);
  });
  paints.set(base, m); return m;
}

/** Vertices, colours and triangles that share the material above. */
class Mesh {
  readonly P: number[] = []; readonly N: number[] = []; readonly C: number[] = []; readonly I: number[] = [];
  /** Grid from column i0 to i1 and row j0 to j1. `v` gives place and colour, also one step outside: neighbours have the same light at their common border. `skip` leaves a triangle out. */
  sheet(i0: number, i1: number, j0: number, j1: number, v: (i: number, j: number) => [P3, [...P3, number]], skip?: (a: P3, b: P3, c: P3) => boolean): void {
    const o = this.P.length / 3, S = i1 - i0 + 1, wide: P3[][] = [], all: P3[] = [], col: number[][] = [];
    for (let j = j0 - 1; j <= j1 + 1; j++) { const line: P3[] = []; for (let i = i0 - 1; i <= i1 + 1; i++) { const [p, c] = v(i, j); line.push(p); if (i >= i0 && i <= i1 && j >= j0 && j <= j1) { all.push(p); col.push(c); } } wide.push(line); }
    for (let j = 0; j <= j1 - j0; j++) for (let i = 0; i < S; i++) {
      const a = wide[j + 1]![i]!, b = wide[j + 1]![i + 2]!, c = wide[j]![i + 1]!, d = wide[j + 2]![i + 1]!, u: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w: P3 = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
      this.N.push(...across(u, w)); this.P.push(...all[j * S + i]!); this.C.push(...col[j * S + i]!);
    }
    const tri = (a: number, b: number, c: number): void => { if (!skip?.(all[a]!, all[b]!, all[c]!)) this.I.push(o + a, o + b, o + c); };
    for (let j = 0; j < j1 - j0; j++) for (let i = 0; i < S - 1; i++) { const a = j * S + i, b = a + 1, c = a + S, d = c + 1; tri(a, b, c); tri(b, d, c); }
  }
  finish(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(this.C, (v) => Math.min(255, Math.round(v * 255))), 4, true)); g.setIndex(this.I);
    g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}
/** Unit vector across both, as the triangles above are laid out. */
function across(u: P3, w: P3): P3 { const n: P3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l, n[2] / l]; }

// ───────── villages

const WALLS: P3[] = [[0.62, 0.57, 0.48], [0.66, 0.62, 0.55], [0.55, 0.45, 0.33], [0.6, 0.55, 0.5]], TILES: P3 = [0.34, 0.14, 0.085], CONCRETE: P3 = [0.4, 0.38, 0.35], GLASS: P3 = [0.05, 0.055, 0.065];
/** Every face has corners of its own, so that the edges stay sharp. */
/** Out to here the houses have windows; the smaller presets leave them off sooner. */
const glazed = (): number => ({ low: 300, medium: 480, high: 800, ultra: 800 })[settings.value.graphics.quality];
function home(m: Mesh, x: number, y: number, z: number, w: number, d: number, h: number, a: number, wall0: P3, roof0: P3): void {
  // Far away the houses sink into the haze, or the same box repeats sharp to the horizon
  const haze = 0.55 * smooth(650, 1800, Math.hypot(x, z)), wall = mix(wall0, HAZE, haze), roof = mix(roof0, HAZE, haze * 0.8);
  const ca = Math.cos(a), sa = Math.sin(a), X = w / 2, Z = d / 2, at = (u: number, q: number, v: number): P3 => [x + u * ca + v * sa, y + q, z - u * sa + v * ca], E = 0.5, R = Z * 0.55, up = Math.max(0.4, X - Z * 0.8);
  const face = (col: P3, ...q: P3[]): void => { const o = m.P.length / 3, [a, b, c] = q as [P3, P3, P3], n = across([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]); for (const v of q) { m.P.push(...v); m.N.push(...n); m.C.push(...col, 0); } m.I.push(o, o + 1, o + 2); if (q.length > 3) m.I.push(o, o + 2, o + 3); };
  face(wall, at(-X, -2, Z), at(X, -2, Z), at(X, h, Z), at(-X, h, Z)); face(wall, at(X, -2, Z), at(X, -2, -Z), at(X, h, -Z), at(X, h, Z)); face(wall, at(X, -2, -Z), at(-X, -2, -Z), at(-X, h, -Z), at(X, h, -Z)); face(wall, at(-X, -2, -Z), at(-X, -2, Z), at(-X, h, Z), at(-X, h, -Z));
  face(roof, at(-X - E, h, Z + E), at(X + E, h, Z + E), at(up, h + R, 0), at(-up, h + R, 0)); face(roof, at(X + E, h, -Z - E), at(-X - E, h, -Z - E), at(-up, h + R, 0), at(up, h + R, 0)); face(roof, at(X + E, h, Z + E), at(X + E, h, -Z - E), at(up, h + R, 0)); face(roof, at(-X - E, h, -Z - E), at(-X - E, h, Z + E), at(-up, h + R, 0));
  if (Math.hypot(x, z) < glazed()) for (let f = 0; f * 2.9 + 2.4 < h; f++) for (const s of [-1, 1]) for (const u of [-0.55, 0.1, 0.6]) { const p = u * X, q = f * 2.9 + 1, v = s * (Z + 0.05); if (s > 0) face(GLASS, at(p, q, v), at(p + 1.1, q, v), at(p + 1.1, q + 1.3, v), at(p, q + 1.3, v)); else face(GLASS, at(p + 1.1, q, v), at(p, q, v), at(p, q + 1.3, v), at(p + 1.1, q + 1.3, v)); }
}

/** Villages of the plain, laid out once for all pieces: a centre, lanes that wind out of it with the houses along them, some round a yard, orchards and
 * gardens in clumps around them, farmsteads alone in the fields. Invented, not the real villages of the plain. */
interface Lot { x: number; z: number; a: number; w: number; d: number; h: number; tone: number; tiles: boolean }
interface Towns { lots: Lot[]; lanes: [number, number][][]; trees: [Sort, number, number, number][] }
let towns: Towns | null = null;
export function villages(): Towns {
  if (towns) return towns;
  const rnd = dice(4242), lots: Lot[] = [], lanes: [number, number][][] = [], trees: Towns['trees'] = [], centres: [number, number][] = [], cell = new Map<string, Lot[]>();
  const plain = (x: number, z: number): boolean => fall(x, z) > 445 && Math.hypot(x, z) > 480 && Math.hypot(x, z) < 2150;
  const free = (x: number, z: number, r: number): boolean => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const l of cell.get(`${Math.floor(x / 24) + i},${Math.floor(z / 24) + j}`) ?? []) if (Math.hypot(l.x - x, l.z - z) < r) return false; return true; };
  const lot = (x: number, z: number, a: number, big: number): boolean => {
    if (!plain(x, z) || !free(x, z, 10.5)) return false;
    const l: Lot = { x, z, a, w: 7.5 + 4.5 * rnd() * big, d: 6.5 + 3 * rnd(), h: 3.2 + 2.9 * Math.floor(rnd() * rnd() * 2.6 * big), tone: rnd(), tiles: rnd() < 0.62 };
    lots.push(l); const k = `${Math.floor(x / 24)},${Math.floor(z / 24)}`; (cell.get(k) ?? cell.set(k, []).get(k)!).push(l); return true;
  };
  for (let tries = 0; centres.length < 19 && tries < 600; tries++) {
    const a = rnd() * Math.PI * 2, d = 560 + 1350 * rnd() ** 1.25, cx = Math.cos(a) * d, cz = Math.sin(a) * d;
    if (!plain(cx, cz) || centres.some(([x, z]) => Math.hypot(x - cx, z - cz) < 300)) continue;
    centres.push([cx, cz]);
    const size = 0.55 + rnd() * (centres.length < 4 ? 1.3 : 0.8), n = 2 + Math.floor(rnd() * (2 + size)), th0 = rnd() * Math.PI * 2;
    // A square in the middle, the mosque and the coffee house are just bigger houses
    for (let i = 0; i < 4; i++) lot(cx + Math.cos(th0 + i * 1.57 + 0.4) * 15, cz + Math.sin(th0 + i * 1.57 + 0.4) * 15, -th0 - i * 1.57, 1.3);
    for (let l = 0; l < n; l++) {
      let th = th0 + (l * Math.PI * 2) / n + (rnd() - 0.5) * 0.9, x = cx, z = cz; const L = (120 + 240 * rnd()) * size, bend = (rnd() - 0.5) * 0.05, pts: [number, number][] = [[x, z]];
      for (let s = 0; s < L; s += 13) {
        th += bend * 13 * 0.1 + 0.22 * (rnd() - 0.5); x += Math.cos(th) * 13; z += Math.sin(th) * 13; if (!plain(x, z)) break; pts.push([x, z]);
        const t = s / L, keep = 0.95 - 0.62 * t;
        for (const side of [-1, 1]) {
          const off = 8.5 + 2.5 * rnd(), nx = -Math.sin(th) * side, nz = Math.cos(th) * side;
          if (rnd() > keep) { if (rnd() < 0.5) trees.push([rnd() < 0.3 ? 'poplar' : 'olive', x + nx * (off + 4), z + nz * (off + 4), 0.7 + 0.5 * rnd()]); continue; }
          // Gable to the lane, a few turned
          if (!lot(x + nx * off, z + nz * off, -th + (rnd() < 0.2 ? 1.57 : 0) + (rnd() - 0.5) * 0.14, 1)) continue;
          // Behind it a second house across a yard, and the yard has a tree
          if (rnd() < 0.42 * (1 - t)) { lot(x + nx * (off + 17), z + nz * (off + 17), -th + 1.57 + (rnd() - 0.5) * 0.2, 0.8); if (rnd() < 0.6) trees.push(['olive', x + nx * (off + 9) + Math.cos(th) * 6, z + nz * (off + 9) + Math.sin(th) * 6, 0.6 + 0.4 * rnd()]); }
        }
        // Side lanes now and then
        if (s > 40 && rnd() < 0.06) { const b = th + (rnd() < 0.5 ? 1.4 : -1.4), sp: [number, number][] = [[x, z]]; let bx = x, bz = z; for (let q = 0; q < 70 * size; q += 13) { bx += Math.cos(b) * 13; bz += Math.sin(b) * 13; if (!plain(bx, bz)) break; sp.push([bx, bz]); for (const side of [-1, 1]) if (rnd() < 0.6) lot(bx - Math.sin(b) * side * 9, bz + Math.cos(b) * side * 9, -b + (rnd() - 0.5) * 0.14, 0.8); } if (sp.length > 1) lanes.push(sp); }
      }
      if (pts.length > 1) lanes.push(pts);
    }
    // Orchards and gardens in clumps around the houses
    for (let c = 0; c < 5 + 6 * size; c++) {
      const a = rnd() * 6.28, r = (60 + 160 * rnd()) * size, gx = cx + Math.cos(a) * r, gz = cz + Math.sin(a) * r, sort: Sort = rnd() < 0.55 ? 'olive' : rnd() < 0.5 ? 'poplar' : 'maquis', m = 6 + Math.floor(rnd() * 16);
      for (let i = 0; i < m; i++) { const b = rnd() * 6.28, q = 26 * Math.sqrt(rnd()), x = gx + Math.cos(b) * q, z = gz + Math.sin(b) * q; if (plain(x, z) && free(x, z, 6)) trees.push([sort, x, z, 0.6 + 0.6 * rnd()]); }
    }
  }
  // Farmsteads alone in the fields, with a tree or two
  for (let i = 0; i < 90; i++) { const a = rnd() * 6.28, d = 520 + 1550 * rnd() ** 1.4, x = Math.cos(a) * d, z = Math.sin(a) * d, th = rnd() * 6.28; if (lot(x, z, th, 0.9)) { if (rnd() < 0.6) lot(x + Math.cos(th) * 14, z - Math.sin(th) * 14, th + 1.57, 0.6); for (let t = 0; t < 3; t++) if (rnd() < 0.6) trees.push([rnd() < 0.5 ? 'poplar' : 'olive', x + (rnd() - 0.5) * 30, z + (rnd() - 0.5) * 30, 0.7 + 0.5 * rnd()]); } }
  return (towns = { lots, lanes, trees });
}
const HAZE: P3 = [0.5, 0.47, 0.41], LANE: P3 = [0.42, 0.37, 0.28];
/** Which piece a place belongs to. */
const pieceOf = (x: number, z: number): number => { const a = Math.atan2(z, x); return Math.floor((((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / TURN) % SECTORS; };
/** Lanes of beaten earth, a little above the coarse ground. */
function lane(m: Mesh, pts: [number, number][], part: number, inRing: (d: number) => boolean): void {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i]!, [x1, z1] = pts[i + 1]!, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; if (pieceOf(mx, mz) !== part || !inRing(Math.hypot(mx, mz))) continue;
    const l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = (-(z1 - z0) / l) * 2.4, nz = ((x1 - x0) / l) * 2.4, o = m.P.length / 3, y0 = edge(x0, z0, Math.hypot(x0, z0)) + 0.45, y1 = edge(x1, z1, Math.hypot(x1, z1)) + 0.45;
    for (const [x, y, z] of [[x0 - nx, y0, z0 - nz], [x0 + nx, y0, z0 + nz], [x1 + nx, y1, z1 + nz], [x1 - nx, y1, z1 - nz]] as P3[]) { m.P.push(x, y, z); m.N.push(0, 1, 0); m.C.push(...LANE, 0); }
    m.I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
}

// ───────── mountains

/** Cells of a grid on the present quality preset. */
const grid = (n: number): number => Math.round(n * { low: 0.6, medium: 0.8, high: 1, ultra: 1 }[settings.value.graphics.quality]);

/** Angle 90 is south. Babadağ and Honaz stand high in the south, the Çökelez mountains behind the site are lower. */
const top = (d: number): number => { const g = (c: number, w: number, h: number): number => h * Math.exp(-(((((d - c + 540) % 360) - 180) / w) ** 2)); return 70 + g(126, 34, 330) + g(160, 30, 200) + g(76, 30, 270) + g(40, 26, 190) + g(205, 34, 150) + g(268, 40, 170) + g(330, 34, 230); };
/** Old, worn massifs: broad backs with shallow valleys, no peaks. */
const back = (k: number, x: number, z: number): number => 1 - noise(x * k + 31, z * k + 17, 90 + Math.round(k)) ** 2;
function range(m: Mesh, part: number): void {
  const W = grid(24), H = grid(20);
  m.sheet(0, W, 0, H, (i, j) => {
    const a = (part + i / W) * TURN, deg = (a * 180) / Math.PI, t = Math.max(0, j / H), d = 2250 + 1550 * t, x = Math.cos(a) * d, z = Math.sin(a) * d, u = x * 0.0021 + 60, v = z * 0.0021 + 60, ridge = back(0.7, u, v) * 0.46 + back(1.7, u, v) * 0.3 + back(3.9, u, v) * 0.16 + back(8.3, u, v) * 0.08;
    // The step of the fault goes on under them, see land()
    const y = Math.max(j > 0 ? 10 + 80 * smooth(430, 290, fall(x, z)) : -99, -40 + top(deg) * Math.max(0, (t - 0.06) / 0.94) ** 1.1 * (0.12 + 0.9 * ridge) + (j > 0 ? 24 : 0)), s = noise(x * 0.008, z * 0.008, 95) * 0.5 + 0.5;
    return [[x, y, z], [...mix(mix([0.20, 0.185, 0.115], [0.10, 0.115, 0.055], s * 1.6 - 0.3), [0.27, 0.25, 0.215], (y - 260) / 260 + (ridge - 0.8) * 1.4), 1]];
  });
}

// ───────── pieces

const dice = (seed: number): (() => number) => { let s = seed; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s >>> 8) / 16777216; }; };
/** Number of plants on the small presets. */
const share = (): number => ({ low: 0.4, medium: 0.7, high: 1, ultra: 1.3 })[settings.value.graphics.quality];
const plant = (ctx: PrefabContext, parts: PrefabPart[], by: Map<Sort, number[]>, near: boolean): void => { for (const [sort, list] of by) { const g = group(ctx, sort, list); if (g) parts.push({ ...g, castShadow: near, receiveShadow: near }); } };
const put = (by: Map<Sort, number[]>, sort: Sort, x: number, y: number, z: number, size: number): void => { const l = by.get(sort); if (l) l.push(x, y, z, size); else by.set(sort, [x, y, z, size]); };

function sector(ctx: PrefabContext, part: number, ring: number): PrefabPart[] {
  const m = new Mesh(), by = new Map<Sort, number[]>(), parts: PrefabPart[] = [], NX = grid(20), NZ = grid(44), J = grid(20), far = (j: number): number => 418 + 1914 * Math.max(0, j / NZ) ** 1.5, edgeD = far(J);
  if (ring === 2) { range(m, part); return [{ geometry: m.finish(), material: earth(ctx), castShadow: false, receiveShadow: false }]; }
  // The slope of the fault is a finer mesh of its own. This one leaves it out and dives under its border
  m.sheet(0, NX, ring ? J : 0, ring ? NZ : J, (i, j) => { const a = (part + i / NX) * TURN, d = far(j), x = Math.cos(a) * d, z = Math.sin(a) * d; return [[x, edge(x, z, d) - (onFault(x, z, d) ? 2.5 : 0), z], soil(x, z)]; },
    (...t) => t.every(([x, , z]) => onFault(x, z, Math.hypot(x, z))));
  // Villages, rows of poplars and orchards in the plain, pines on the high land
  const rnd = dice(771 + part * 97), n = 750;
  for (let i = 0; i < n; i++) {
    const a = (part + rnd()) * TURN, d = 505 + 1500 * rnd() ** 1.6, x = Math.cos(a) * d, z = Math.sin(a) * d, D = fall(x, z), w = noise(x / 170, z / 170, 92), q = rnd(), size = rnd(), roll = rnd(), more = i < n * share(); if (d < edgeD !== (ring === 0)) continue;
    // Trees of the plain in clumps and along the ditches, the houses come from villages()
    if (D > 425) { if (more && q < 0.8 && noise(x / 140, z / 140, 93) + 0.35 * noise(x / 40, z / 40, 94) > 0.12 - 0.2 * roll) put(by, q < 0.14 ? 'poplar' : q < 0.6 ? 'olive' : 'maquis', x, land(x, z) - 0.2, z, 0.8 + 0.7 * size); void w; }
    else if (more && D < 262 && w > -0.2 && q < 0.9) put(by, q < 0.55 ? 'pine' : q < 0.7 ? 'olive' : 'maquis', x, land(x, z) - 0.3, z, 0.6 + 0.8 * size);
  }
  const T = villages(), inRing = (d: number): boolean => d < edgeD === (ring === 0);
  for (const [i, l] of T.lots.entries()) { const d = Math.hypot(l.x, l.z); if (pieceOf(l.x, l.z) !== part || !inRing(d) || (d > 1300 && i % 3 === 0 && share() < 1)) continue; home(m, l.x, land(l.x, l.z), l.z, l.w, l.d, l.h, l.a, WALLS[Math.floor(l.tone * 4)]!, l.tiles ? TILES : CONCRETE); }
  for (const p of T.lanes) lane(m, p, part, inRing);
  for (const [i, [sort, x, z, size]] of T.trees.entries()) if (pieceOf(x, z) === part && inRing(Math.hypot(x, z)) && (i % 10) / 10 < share()) put(by, sort, x, land(x, z) - 0.2, z, size);
  parts.push({ geometry: m.finish(), material: earth(ctx), castShadow: false, receiveShadow: false }); plant(ctx, parts, by, false);
  return parts;
}
/** The slope of the fault in runs, from the map outwards. Side 0 goes on to the west, 1 to the south-east. */
function slope(ctx: PrefabContext, side: number, part: number): PrefabPart[] {
  const m = new Mesh(), by = new Map<Sort, number[]>(), parts: PrefabPart[] = [], e = side ? 1 : -1, at = (s: number, D: number): [number, number] => [0.873 * s - 0.488 * D, 0.488 * s + 0.873 * D], S = [150], cell = 88 / grid(20); while (S.at(-1)! < END + 20) S.push(S.at(-1)! + cell * Math.max(1, (S.at(-1)! - 380) / 260));
  const rows = grid(40), W = S.length - 1, K = [0, 480, 700, 1100, 1e5].map((s) => { const k = S.findIndex((v) => v >= s); return k < 0 ? W : k; }), k0 = K[part]!, k1 = K[part + 1]!;
  // Seen from above both sides are laid out the same way round, else one of them would show its underside
  m.sheet(side ? W - k1 : k0, side ? W - k0 : k1, 0, rows, (i, j) => {
    const k = Math.min(W, Math.max(0, side ? W - i : i)), D = lerp(HEAD - 6, TOE + 10, j / rows), [x, z] = at(e * S[k]!, D), d = Math.hypot(x, z), rim = j === 0 || j === rows || k === W; return [[x, edge(x, z, d) - (rim ? 3 : 0), z], soil(x, z)];
  }, (...t) => t.every(([x, , z]) => Math.hypot(x, z) < 420));
  const rnd = dice(1213 + side * 31), n = Math.round(5200 * share());
  for (let i = 0; i < n; i++) {
    const s = 150 + 1150 * rnd() ** 1.5, [x, z] = at(e * s, lerp(HEAD + 6, TOE - 8, rnd())), q = rnd(), size = rnd(), d = Math.hypot(x, z); if (d < 436 || s < S[k0]! || s >= S[k1]!) continue;
    const [, ravine, ledge] = relief(x, z, fall(x, z) + 16 * noise(x / 70, z / 70, 96) + 6 * noise(x / 24, z / 24, 97)), thick = noise(x / 24, z / 24, 88) + ravine * 1.4 - ledge * 0.5; if (thick < -0.25 + 0.5 * q) continue;
    const y = edge(x, z, d) - 0.12; if (ravine > 0.3 && q < 0.09) put(by, 'pine', x, y - 0.3, z, 0.5 + 0.55 * size); else if (q < 0.07) put(by, 'olive', x, y - 0.1, z, 0.55 + 0.4 * size); else if (q < 0.46) put(by, 'maquis', x, y, z, 0.45 + 0.75 * size * size); else put(by, 'scrub', x, y, z, 0.7 + 1.1 * size);
  }
  parts.push({ geometry: m.finish(), material: earth(ctx), castShadow: false, receiveShadow: true }); plant(ctx, parts, by, part < 2);
  return parts;
}
export const far: PrefabDef = {
  id: 'pamukkale_far', name: { en: 'Mountains of Denizli', tr: 'Denizli dağları' }, category: 'nature', tags: ['pamukkale'], needs: () => ({ textures: ['rock_face_03'] }), params: [num('part', 'Piece', 'Parça', 0, 0, PIECES - 1)],
  build(ctx, p) {
    const k = Number(p.part), s = k - SECTORS * 3, parts = s < 0 ? sector(ctx, k % SECTORS, Math.floor(k / SECTORS)) : slope(ctx, s < RUNS ? 0 : 1, s % RUNS), bounds = new THREE.Box3(); for (const q of parts) bounds.union(q.geometry.boundingBox!);
    return { parts, colliders: [], bounds };
  },
};
