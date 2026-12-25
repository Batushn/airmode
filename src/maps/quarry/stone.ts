// Broken limestone: the faces between the benches are ribbons along the plan, the rib between pool and plant is cut out of a density field.
import * as THREE from 'three';
import type { PrefabContext, PrefabDef, PrefabPart, PrefabResult } from '../../core/types';
import { num } from '../../world/prefabs/industrial/define';
import { BEHIND, ground } from './ground';
import { AROUND, at, batter, clamp, climb, crest, FLOOR, hash, lerp, noise, RIB, smooth } from './plan';

type RGB = [number, number, number];
interface Raw { pos: number[]; col: number[]; idx: number[] }

/** Splits an indexed mesh along edges sharper than the limit: rock breaks in facets, not in bubbles. */
function creased(m: Raw, limit = 0.76): THREE.BufferGeometry {
  const nt = m.idx.length / 3, nv = m.pos.length / 3, fn = new Float32Array(nt * 3), fl = new Float32Array(nt), start = new Uint32Array(nv + 1), P = m.pos, I = m.idx;
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3]! * 3, b = I[t * 3 + 1]! * 3, c = I[t * 3 + 2]! * 3, ux = P[b]! - P[a]!, uy = P[b + 1]! - P[a + 1]!, uz = P[b + 2]! - P[a + 2]!, vx = P[c]! - P[a]!, vy = P[c + 1]! - P[a + 1]!, vz = P[c + 2]! - P[a + 2]!;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
    fn[t * 3] = x / l; fn[t * 3 + 1] = y / l; fn[t * 3 + 2] = z / l; fl[t] = l;
    for (let k = 0; k < 3; k++) start[I[t * 3 + k]! + 1]!++;
  }
  for (let i = 0; i < nv; i++) start[i + 1]! += start[i]!;
  const fill = start.slice(), list = new Uint32Array(I.length);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) list[fill[I[t * 3 + k]!]!++] = t;
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx = new Uint32Array(I.length), head = new Int32Array(nv).fill(-1), next: number[] = [];
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const v = I[t * 3 + k]!; let x = 0, y = 0, z = 0;
    for (let q = start[v]!; q < start[v + 1]!; q++) { const f = list[q]!; if (fn[f * 3]! * fn[t * 3]! + fn[f * 3 + 1]! * fn[t * 3 + 1]! + fn[f * 3 + 2]! * fn[t * 3 + 2]! > limit) { x += fn[f * 3]! * fl[f]!; y += fn[f * 3 + 1]! * fl[f]!; z += fn[f * 3 + 2]! * fl[f]!; } }
    const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    let e = head[v]!;
    while (e >= 0 && nor[e * 3]! * x + nor[e * 3 + 1]! * y + nor[e * 3 + 2]! * z < 0.998) e = next[e]!;
    if (e < 0) { e = pos.length / 3; next.push(head[v]!); head[v] = e; pos.push(P[v * 3]!, P[v * 3 + 1]!, P[v * 3 + 2]!); nor.push(x, y, z); col.push(m.col[v * 3]!, m.col[v * 3 + 1]!, m.col[v * 3 + 2]!, 1); }
    idx[t * 3 + k] = e;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(col, (v) => Math.round(clamp(v) * 255)), 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
/** The scan is a brown cliff; gain per channel takes it to pale limestone. Dust lies on everything flat. */
export function limestone(ctx: PrefabContext): THREE.Material {
  const m = ctx.material('rock_face_03', { scale: 5.4, vertexColors: true, variation: 0.42, normalScale: 1.1, overlay: { texture: 'gravel_ground_01', amount: 0.5, scale: 3, level: 1 } }) as THREE.MeshStandardMaterial;
  m.color.setRGB(1.95, 2.5, 3.5);
  return m;
}
const TEXTURES = ['rock_face_03', 'gravel_ground_01'];

/** How far the rock sticks out at `u` metres along the face: blasted panels, beds, blocks between joints. */
function fracture(u: number, y: number, face: number): number {
  const yb = y + 0.5 * noise(u / 13, face) + 40, bed = Math.floor(yb / 2.3), off = hash(bed, face) * 11, w = 3.1 + 1.6 * hash(bed, 7), q = (u + off + 0.35 * (yb % 2.3)) / w, j = Math.floor(q), fq = q - j;
  const panel = Math.floor(u / 17 + 0.12 * Math.sin(y * 0.4)), r = hash(j * 7 + bed * 131, face + 3), big = hash(Math.floor(u / 6.3) + 91, Math.floor(yb / 5.2) + face * 17);
  return 0.25 + (hash(panel, face + 11) - 0.5) * 0.9 + (big > 0.72 ? 0.65 : big < 0.18 ? -0.35 : 0) + (hash(bed, face + 5) - 0.5) * 0.4 + (r - 0.5) * 0.85 + (fq - 0.5) * (hash(j, bed) - 0.5) * 0.9 + (noise(u * 0.9, y * 0.9 + face * 9) - 0.5) * 0.35;
}
/** Beds of cream and grey stone, dark streaks where water comes over the edge, soil on top of the highest face. */
function tone(u: number, y: number, below: number, soil: boolean, face: number): RGB {
  const yb = y + 0.5 * noise(u / 13, face) + 40, bed = Math.floor(yb / 2.3), v = 0.8 + 0.15 * hash(bed, 21) + 0.05 * hash(Math.floor(u / 3.4) + bed * 17, 4), warm = hash(bed, 33) * 0.1;
  const wet = smooth(0.66, 0.9, noise(u / 4.2, face * 3 + 1)) * smooth(11, 1, below) * 0.4, rust = smooth(0.74, 0.92, noise(u / 9 + 30, y / 7)) * 0.22, k = v * (1 - wet);
  const c: RGB = [k, k * (0.985 - warm * 0.35 - rust * 0.4), k * (0.97 - warm - rust)];
  if (!soil) return c;
  const s = smooth(2.3 + noise(u / 5, 8) * 1.6, 0.9, below), e: RGB = [0.36, 0.2, 0.09];
  return [lerp(c[0], e[0], s), lerp(c[1], e[1], s), lerp(c[2], e[2], s)];
}

/** Metres of the ribbon in one object. */
const PIECE = 38;
const PIECES = Math.ceil(AROUND / PIECE);
const heightOf = (face: number, s: number): { low: number; top: number } => {
  const low = face ? FLOOR + climb(face - 1 + s) : FLOOR; if (face < 4) return { low, top: FLOOR + climb(face + s) };
  const [x, z] = at(s, crest(4 + s) + 5); return { low, top: Math.max(low, ground(x, z)) };
};
/** Pieces of all faces that are worth drawing. */
export const WALLS: { face: number; piece: number }[] = [];
for (let face = 0; face < 5; face++) for (let i = 0; i < PIECES; i++) { let tall = 0; for (let q = 0; q <= 8; q++) { const { low, top } = heightOf(face, ((i + q / 8) * PIECE) / AROUND > 1 ? 1 - 1e-6 : ((i + q / 8) * PIECE) / AROUND); tall = Math.max(tall, top - low); } if (tall > 0.7) WALLS.push({ face, piece: i }); }

function ribbon(face: number, piece: number, step: number): Raw {
  const u0 = piece * PIECE, u1 = Math.min(AROUND, u0 + PIECE), nu = Math.max(1, Math.round((u1 - u0) / 4 / 0.54)) * 4 / step, out: Raw = { pos: [], col: [], idx: [] };
  let H = 0; for (let i = 0; i <= 6; i++) { const { low, top } = heightOf(face, Math.min(1 - 1e-6, lerp(u0, u1, i / 6) / AROUND)); H = Math.max(H, top - low); }
  const nv = Math.max(1, Math.round(H / 4 / 0.56)) * 4 / step, rows = nv + 4, reach: number[] = [];
  for (let i = 0; i <= nu; i++) {
    const u = lerp(u0, u1, i / nu), s = Math.min(1 - 1e-6, u / AROUND), { low, top } = heightOf(face, s), h = Math.max(0, top - low), q = crest(face + s), b = batter(h), rough = smooth(0.4, 3.5, h), [fx, fz] = at(s, q - b - 1.2), foot = Math.min(low, ground(fx, fz)) - 0.9;
    const put = (d: number, y: number, tint: RGB): void => { const [x, z] = at(s, d); out.pos.push(x, y, z); out.col.push(...tint); reach.push(d); };
    put(q - b - 0.5 - 0.8 * rough, foot, tone(u, low, h, false, face));
    for (let j = 0; j <= nv; j++) {
      // The upper edge is broken off here and there
      const v = j / nv, y = low + v * h, chip = smooth(0.8, 1, v) * noise(u / 2.7, face + 40) * 1.3, d = lerp(q - b, q, v) - fracture(u, y, face) * rough * (1 - 0.35 * smooth(0.9, 1, v)) + chip * rough;
      put(d, y - chip * 0.5 * rough + (j > 0 && j < nv ? (hash(i * step, j * step * 31) - 0.5) * 0.12 * rough : 0), tone(u, y, top - y, face === 4, face));
    }
    const edge = tone(u, top, 0, face === 4, face), pale: RGB = face === 4 ? edge : [edge[0] * 0.95, edge[1] * 0.95, edge[2] * 0.93];
    const cap = 1.5 + BEHIND * smooth(2, 7, h), back = cap + 1.8;
    put(q + cap, top + 0.05 * rough, pale); { const [x, z] = at(s, q + back); put(q + back, Math.min(ground(x, z), top) - 0.3, pale); }
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j + 1 < rows; j++) {
    // The diagonal follows the crack, so that blocks keep straight edges
    const a = i * rows + j, c = a + rows;
    if (Math.abs(reach[a]! - reach[c + 1]!) < Math.abs(reach[c]! - reach[a + 1]!)) out.idx.push(a, c + 1, a + 1, a, c, c + 1); else out.idx.push(a, c, a + 1, c, c + 1, a + 1);
  }
  return out;
}
const collider = (g: THREE.BufferGeometry): THREE.BufferGeometry => { const c = new THREE.BufferGeometry(); c.setAttribute('position', g.getAttribute('position')); c.setIndex(g.index); return c; };
function levels(ctx: PrefabContext, geo: THREE.BufferGeometry[], far: number[]): PrefabResult {
  const material = limestone(ctx), parts: PrefabPart[] = geo.map((g, i) => ({ geometry: g, material, castShadow: true, receiveShadow: true, range: [i ? far[i - 1]! : 0, i === geo.length - 1 ? 1e5 : far[i]!] }));
  return { parts, colliders: [{ shape: 'mesh', geometry: collider(geo[0]!), material: 'rock' }], bounds: geo[0]!.boundingBox!.clone() };
}
export const wall: PrefabDef = {
  id: 'quarry_wall', name: { en: 'Quarry face', tr: 'Ocak aynası' }, category: 'nature', tags: ['quarry', 'rock'], params: [num('piece', 'Piece', 'Parça', 0, 0, 399)],
  needs: () => ({ textures: TEXTURES }),
  build(ctx, p) { const w = WALLS[Number(p.piece)] ?? WALLS[0]!; return levels(ctx, [1, 2, 4].map((step) => creased(ribbon(w.face, w.piece, step))), [44, 125]); },
};

// ───────── the rib

function nets(f: (x: number, y: number, z: number) => number, min: RGB, max: RGB, step: number, tint: (x: number, y: number, z: number) => RGB): Raw {
  const n = [0, 1, 2].map((a) => Math.ceil((max[a]! - min[a]!) / step) + 1) as RGB, [nx, ny, nz] = n, v = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), out: Raw = { pos: [], col: [], idx: [] }, at3 = (i: number, j: number, k: number): number => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[at3(i, j, k)] = f(min[0] + i * step, min[1] + j * step, min[2] + k * step);
  for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    let c = 0, x = 0, y = 0, z = 0;
    const edge = (i0: number, j0: number, k0: number, i1: number, j1: number, k1: number): void => { const a = v[at3(i + i0, j + j0, k + k0)]!, b = v[at3(i + i1, j + j1, k + k1)]!; if (a < 0 === b < 0) return; const t = a / (a - b); x += lerp(i0, i1, t); y += lerp(j0, j1, t); z += lerp(k0, k1, t); c++; };
    for (const [p, q] of [[0, 0], [0, 1], [1, 0], [1, 1]] as const) { edge(0, p, q, 1, p, q); edge(p, 0, q, p, 1, q); edge(p, q, 0, p, q, 1); }
    if (!c) continue;
    id[at3(i, j, k)] = out.pos.length / 3; const px = min[0] + (i + x / c) * step, py = min[1] + (j + y / c) * step, pz = min[2] + (k + z / c) * step; out.pos.push(px, py, pz); out.col.push(...tint(px, py, pz));
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) out.idx.push(a, c, b, a, d, c); else out.idx.push(a, b, c, a, c, d); };
  for (let k = 1; k + 1 < nz; k++) for (let j = 1; j + 1 < ny; j++) for (let i = 1; i + 1 < nx; i++) {
    const a = v[at3(i, j, k)]! < 0;
    if (a !== v[at3(i + 1, j, k)]! < 0) quad(id[at3(i, j - 1, k - 1)]!, id[at3(i, j, k - 1)]!, id[at3(i, j, k)]!, id[at3(i, j - 1, k)]!, !a);
    if (a !== v[at3(i, j + 1, k)]! < 0) quad(id[at3(i - 1, j, k - 1)]!, id[at3(i - 1, j, k)]!, id[at3(i, j, k)]!, id[at3(i, j, k - 1)]!, !a);
    if (a !== v[at3(i, j, k + 1)]! < 0) quad(id[at3(i - 1, j - 1, k)]!, id[at3(i, j - 1, k)]!, id[at3(i, j, k)]!, id[at3(i - 1, j, k)]!, !a);
  }
  return out;
}
const top = (z: number): number => RIB.height - 7 * smooth(12, 22, z) - 11 * smooth(-12, -23, z) + 2.4 * (hash(Math.floor(z / 5.5), 77) - 0.5);
function field(x: number, y: number, z: number): number {
  const u = z + x * 0.55, side = Math.abs(x) - (RIB.half + 1.3 - 0.13 * y), end = Math.abs(z) - (RIB.length - 0.12 * y), roof = y - top(z) - (hash(Math.floor(x / 3.1) + 5, Math.floor(z / 3.7)) - 0.5) * 1.2;
  // Far from any surface the exact value does not matter
  const rough = Math.max(side, end, roof);
  if (rough > 2.4) return rough;
  if (rough < -2.4 && (y > 9 || Math.abs(z - RIB.tunnel[0]) > 7) && Math.hypot(z - RIB.window[0], y - RIB.window[1]) > 5) return rough;
  let f = rough - (fracture(u, y, x > 0 ? 21 : 22) - 0.25) * (roof > -0.8 ? 0.2 : 1);
  const [tz, , tw, th] = RIB.tunnel, spring = th - tw, tunnel = (y < spring ? Math.abs(z - tz) : Math.hypot(z - tz, y - spring)) - tw - (noise(x * 0.5, (z + y) * 0.45) - 0.5) * 0.7, [wz, wy, ww] = RIB.window, window = Math.hypot(z - wz, y - wy) - ww - 0.4 - (hash(Math.floor(x / 2.3), Math.floor(Math.atan2(y - wy, z - wz) * 1.6)) - 0.5) * 0.7;
  f = Math.max(f, -tunnel, -window);
  return f;
}
export const rib: PrefabDef = {
  id: 'quarry_rib', name: { en: 'Rib of rock with a tunnel', tr: 'Tünelli kaya perdesi' }, category: 'nature', tags: ['quarry', 'rock', 'gap', 'tunnel'], params: [],
  needs: () => ({ textures: TEXTURES }),
  build(ctx) {
    const min: RGB = [-11.5, -3.2, -28], max: RGB = [11.5, 27, 28], tint = (x: number, y: number, z: number): RGB => { const c = tone(z + x * 0.55, y, Math.max(0, top(z) - y), false, 21), inside = Math.abs(x) < 6.6 ? 0.82 : 1; return [c[0] * inside, c[1] * inside, c[2] * inside]; };
    const r = levels(ctx, [0.55, 1.1, 2.2].map((step) => creased(nets(field, min, max, step, tint))), [44, 125]);
    r.openings = [90, -90].flatMap((yaw) => [{ pos: [0, 3.7, RIB.tunnel[0]] as RGB, rot: [0, yaw, 0] as RGB, size: [8.4, 6] as [number, number] }, { pos: [0, RIB.window[1], RIB.window[0]] as RGB, rot: [0, yaw, 0] as RGB, size: [4.6, 4.6] as [number, number] }]);
    return r;
  },
};
