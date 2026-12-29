// The volcanic rock of the Karadağ. A heightfield cannot lean over, so every cliff is a sheet of its own: columns along the plan, rows from the foot to the rim, and for
// both the depth of the face. The ground climbs hidden behind it.
import * as THREE from 'three';
import type { PrefabContext, PrefabDef, PrefabPart } from '../../core/types';
import { num } from '../../world/prefabs/industrial/define';
import { cave, clamp, CLIFF, face, face2, face3, FALL, fbm, foot, footing, ground, has2, has3, hash, ledge, LEDGE_NORTH, LEDGE_SOUTH, lerp, noise, recess, rim, smooth, sOf, upland, VEIL } from './plan';

type RGB = [number, number, number];
interface Raw { pos: number[]; col: number[]; idx: number[] }

/** Splits an indexed mesh along edges sharper than the limit: rock breaks in facets, not in bubbles. */
function creased(m: Raw, limit = 0.72): THREE.BufferGeometry {
  const nt = m.idx.length / 3, nv = m.pos.length / 3, fn = new Float32Array(nt * 3), P = m.pos, I = m.idx, at: number[][] = Array.from({ length: nv }, () => []);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3]! * 3, b = I[t * 3 + 1]! * 3, c = I[t * 3 + 2]! * 3, ux = P[b]! - P[a]!, uy = P[b + 1]! - P[a + 1]!, uz = P[b + 2]! - P[a + 2]!, vx = P[c]! - P[a]!, vy = P[c + 1]! - P[a + 1]!, vz = P[c + 2]! - P[a + 2]!;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; fn[t * 3] = x / l; fn[t * 3 + 1] = y / l; fn[t * 3 + 2] = z / l;
    for (let k = 0; k < 3; k++) at[I[t * 3 + k]!]!.push(t);
  }
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx = new Uint32Array(I.length), made: number[][] = Array.from({ length: nv }, () => []);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const v = I[t * 3 + k]!; let x = 0, y = 0, z = 0;
    for (const f of at[v]!) if (fn[f * 3]! * fn[t * 3]! + fn[f * 3 + 1]! * fn[t * 3 + 1]! + fn[f * 3 + 2]! * fn[t * 3 + 2]! > limit) { x += fn[f * 3]!; y += fn[f * 3 + 1]!; z += fn[f * 3 + 2]!; }
    const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    let e = made[v]!.find((q) => nor[q * 3]! * x + nor[q * 3 + 1]! * y + nor[q * 3 + 2]! * z > 0.995);
    if (e === undefined) { e = pos.length / 3; made[v]!.push(e); pos.push(P[v * 3]!, P[v * 3 + 1]!, P[v * 3 + 2]!); nor.push(x, y, z); col.push(m.col[v * 3]!, m.col[v * 3 + 1]!, m.col[v * 3 + 2]!, 1); }
    idx[t * 3 + k] = e;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(col, (v) => Math.round(clamp(v) * 255)), 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
/** The scan is a warm brown cliff, gain per channel takes it to the dark grey of the volcanic rock. Moss and grass hold on whatever is flat enough. */
export function basalt(ctx: PrefabContext): THREE.Material {
  const m = ctx.material('rock_face_03', { scale: 6, vertexColors: true, variation: 0.5, normalScale: 1.25, roughness: 0.95, overlay: { texture: 'leafy_grass', amount: 0.62, scale: 2.4, level: 1 } }) as THREE.MeshStandardMaterial;
  m.color.setRGB(0.37, 0.65, 1.24);
  return m;
}
export const ROCK_TEX = ['rock_face_03', 'leafy_grass'];

/** How far the rock steps back at `u` metres along the face: pillars between upright joints, blocks, splinters. 0 to about 9. */
export function broken(u: number, y: number, k: number): number {
  const w = u + (fbm(y / 27 + k, u / 70) - 0.5) * 13, big = 1 - Math.abs(2 * noise(w / 37, y / 170 + k * 7) - 1), rib = 1 - Math.abs(2 * noise(w / 13.5, y / 74 + k * 3) - 1);
  // Rows of blocks of uneven height that wander up and down along the wall, so that no seam runs through as a band
  const yb = y + 9 * noise(u / 19, k) + 6 * (fbm(u / 47 + k * 3, y / 90) - 0.5), tall = 8.5 + 6 * noise(u / 83 + 4, k + 1), row = Math.floor(yb / tall), q = (w + hash(row, k) * 9) / (5 + 3 * hash(row, k + 2)), c = Math.floor(q), row2 = Math.floor((yb + c * 1.7) / (2.8 + 1.6 * hash(c, row + 9))), q2 = (w * 1.03 + hash(row2, k + 5) * 5) / 2.5, c2 = Math.floor(q2);
  // Benches where a bed of softer rock weathers out: they break off and start again, an overhang above some of them
  const bench = (yb / 31 + noise(u / 55, k + 9) * 1.5) % 1, keep = smooth(0.38, 0.62, noise(u / 23 + 7, Math.floor(yb / 31) + k)), lip = smooth(0.55, 0.8, noise(u / 17 + 3, Math.floor(yb / 31) + k + 4));
  return big * 4.2 + rib * 4 + (hash(c * 13 + row * 101, k) - 0.5) * 1.5 + (q - c - 0.5) * (hash(c, row + 40) - 0.5) * 2.2 + (hash(c2 * 7 + row2 * 131, k + 3) - 0.5) * 0.7 + (q2 - c2 - 0.5) * (hash(c2, row2) - 0.5) * 0.7 + (noise(u * 0.8, y * 0.8 + k * 9) - 0.5) * 0.45 + 1.7 * keep * smooth(0, 0.8, bench) * smooth(1, 0.94, bench) - 1.3 * lip * smooth(0.1, 0.02, bench) * smooth(0, 0.01, bench);
}
/** Patches of ochre and rose, pale lichen, black streaks where water comes down. */
function tone(u: number, y: number, k: number, shade: number): RGB {
  const v = 0.6 + 0.26 * fbm(u / 17 + k, y / 23) + 0.12 * hash(Math.floor((u + 3 * noise(y / 9, k)) / 6.4), Math.floor(y / 11.5)), warm = smooth(0.46, 0.72, fbm(u / 34 + 5, y / 46 + k)), pale = smooth(0.62, 0.8, noise(u / 11, y / 15 + 8)) * 0.2;
  const wet = Math.max(smooth(0.55, 0.8, noise(u / 5.5 + noise(y / 21, k) * 1.4, y / 120 + k * 3)) * (0.35 + 0.65 * noise(u / 40, 77 + k)), k === 1 ? 0.85 * smooth(19, 4, Math.abs(u - VEIL.z) + 6 * noise(y / 7, 5)) : k === 2 ? 0.8 * smooth(15, 3, Math.abs(u - FALL.z) + 5 * noise(y / 6, 6)) : 0,
      // Damp channels: thin dark runs down from the benches and the rim
      0.7 * smooth(0.9, 0.97, 1 - Math.abs(2 * noise(u / 2.6 + noise(y / 15, k + 2) * 0.8, y / 200 + k) - 1)) * smooth(0.35, 0.6, noise(u / 31, k + 11))),
    // Upright joints, black in the shade of their own edges, and the seams between the beds
    bow = u + (fbm(y / 27 + k, u / 70) - 0.5) * 13, joint = Math.max(smooth(0.9, 0.99, 1 - Math.abs(2 * noise(bow / 8.5, y / 61 + k * 5) - 1)), 0.8 * smooth(0.93, 1, 1 - Math.abs(2 * noise(bow / 19, y / 9 + k) - 1))), moss = smooth(0.62, 0.86, noise(u / 13 + 31, y / 19 + k)) * 0.75, g = (v + pale) * (1 - 0.66 * wet) * (1 - 0.6 * joint) * shade;
  return [g * (0.98 + 0.13 * warm - 0.24 * moss), g * (0.96 - 0.02 * moss), g * (0.98 - 0.15 * warm - 0.42 * moss)];
}

interface Strip { from: number; to: number; tiles: number; rows: number; /** Out of the rock: 1 = +x, -1 = -x. */ out: 1 | -1; line(z: number): number; lo(z: number): number; hi(z: number): number; depth(z: number, y: number): number; /** The top as [depth, height] behind the rim. */ cap(z: number, d: number): [number, number][]; seed: number }

/** Depth of the overhang above the ledge, as a share of its depth at the floor. */
const ROOF: [number, number][] = [[0, 1], [5, 1], [12, 0.93], [20, 0.74], [30, 0.5], [45, 0.29], [65, 0.15], [90, 0.07], [130, 0.04]];
const roof = (h: number): number => { for (let i = 1; i < ROOF.length; i++) if (h < ROOF[i]![0]) return lerp(ROOF[i - 1]![1], ROOF[i]![1], smooth(ROOF[i - 1]![0], ROOF[i]![0], h) * 0.5 + 0.5 * clamp((h - ROOF[i - 1]![0]) / (ROOF[i]![0] - ROOF[i - 1]![0]))); return 0.04; };
const main = (z: number, y: number): number => { const h = rim(z) - foot(z), live = smooth(1, 14, h) * smooth(0, 5, y - foot(z)); return clamp(0.035 * (y - foot(z)) + (broken(z, y, 1) - 5) * live + 3.5 * smooth(12, 0, rim(z) - y) * live, -5, 9.4); };
/** The waterfall in the north drops free of the wall. */
const behindVeil = (z: number, y: number): number => 7 * smooth(13, 5, Math.abs(z - VEIL.z)) * smooth(rim(VEIL.z) - 4, rim(VEIL.z) - 24, y);
const high = (z: number, y: number): number => { const W = recess(z), h = y - ledge(z), r = roof(h); return Math.max(-3.2, W * r + main(z, y) * lerp(0.9, 0.42, smooth(0, 14, W * r)) * lerp(1, 0.55, smooth(12, 0, h) * smooth(0, 9, W))); };
/** How far the rock reaches up over the foot of the walls: nothing in places, up to three metres in others, with a broken top. */
const climb = (z: number): number => 2.8 * smooth(0.42, 0.78, noise(z / 5.5, 3.3)) + 1.1 * (noise(z / 1.9, 5.1) - 0.5) - 0.4;
const lowFace = (z: number, y: number): number => {
  const s = sOf(z), on = smooth(-1, 1, s) * smooth(90, 86, s), ft = lerp(ledge(z), footing(z), on) + on * climb(z), free = Math.min(main(z, y), 2.2) - 0.6;
  // The substructure of the houses stands on noses of rock that climb up over its foot in places, and the bench of the stair ends straight
  const stand = Math.min(free, -0.7 - 0.6 * noise(z / 3.1, y / 3)), at = lerp(free, stand, smooth(9, 1, ft - y)); return y > ft ? lerp(lerp(-0.2, 0.25, noise(z / 2, y / 2)), 1.9, on) : at;
};
const seat = (z: number): number => ledge(z) - 0.06;
const overUp = (x: number, z: number): number => upland(x, z) + 0.12;
const capMain = (z: number, d: number, reach: number): [number, number][] => [0.08, 0.24, 0.45, 0.7, 1].map((t, i) => { const q = lerp(d, reach, t), h = rim(z) - foot(z), y = overUp(face(z) - q, z); return [q, i === 4 ? y - 0.7 : i === 0 ? Math.max(rim(z) + 0.4, y) : y - (h < 3 ? 0.6 : 0)]; });
/** Lower cliff: free space behind the water, deep enough to fly through. */
const grotto = (z: number, y: number, top: number): number => 9.5 * smooth(17, 8, Math.abs(z - FALL.z)) * smooth(top - 3, top - 15, y);

const strips: Strip[] = [
  { from: CLIFF.south, to: LEDGE_SOUTH, tiles: 2, rows: 48, out: 1, line: face, lo: (z) => foot(z) - 4, hi: rim, depth: main, cap: (z, d) => capMain(z, d, 18), seed: 1 },
  { from: LEDGE_SOUTH, to: LEDGE_NORTH, tiles: 1, rows: 56, out: 1, line: face, lo: (z) => foot(z) - 5, hi: ledge, depth: lowFace, cap: (z, d) => { const s = sOf(z), e = s < 0 ? 3.6 : 8.5; return [[lerp(d, e, 0.5), seat(z)], [e, seat(z) - 0.35]]; }, seed: 1 },
  { from: LEDGE_SOUTH, to: LEDGE_NORTH, tiles: 3, rows: 52, out: 1, line: face, lo: (z) => ledge(z) - 1.5, hi: rim, depth: high, cap: (z, d) => capMain(z, d, Math.max(18, recess(z) + 12)), seed: 1 },
  { from: LEDGE_NORTH, to: CLIFF.north, tiles: 4, rows: 48, out: 1, line: face, lo: (z) => foot(z) - 4, hi: rim, depth: (z, y) => clamp(main(z, y) + behindVeil(z, y), -5, 10.4), cap: (z, d) => capMain(z, d, 18), seed: 1 },
  { from: 186, to: 50, tiles: 1, rows: 64, out: 1, line: face2, lo: (z) => ground(face2(z) + 1.5, z) - 3.5, hi: (z) => Math.max(ground(face2(z) - 8.5 - cave(z), z), ground(face2(z) + 1.5, z) - 3.4), depth: (z, y) => { const top = ground(face2(z) - 8.5 - cave(z), z); return clamp(1 + (broken(z, y, 2) - 5) * 0.55 * has2(z), -3.4, 3) + grotto(z, y, top) * has2(z) - 0.4; }, cap: (z, d) => { const X = face2(z), far = Math.max(9.5, d + 2) + cave(z), g = (q: number): number => ground(X - Math.max(q, 8.5 + cave(z)), z); return [[Math.min(d, 3) + 1.2, g(8.5) + 0.35], [Math.max(6, Math.min(d, 3) + 3), g(8.5) + 0.3], [far, g(far) - 0.5]]; }, seed: 2 },
  { from: -154, to: -22, tiles: 1, rows: 40, out: -1, line: face3, lo: (z) => ground(face3(z) - 2, z) - 3.5, hi: (z) => Math.max(ground(face3(z) + 9, z), ground(face3(z) - 2, z) - 3.4), depth: (z, y) => clamp(1 + (broken(z, y, 3) - 5) * 0.6 * has3(z), -2.5, 3.4), cap: (z, d) => { const X = face3(z), g = (q: number): number => ground(X + q, z); return [[d + 1.2, g(9) + 0.25], [8, g(9) + 0.1], [11, g(11) - 0.6]]; }, seed: 3 },
];
const TILE = 40, STEP = 0.8;
export const PIECES: { strip: number; column: number; row: number }[] = strips.flatMap((s, strip) => Array.from({ length: Math.ceil(Math.abs(s.from - s.to) / TILE) }, (_, column) => Array.from({ length: s.tiles }, (_, row) => ({ strip, column, row }))).flat());

function sheet(s: Strip, column: number, row: number, step: number, cx: number, cy: number, cz: number, inset = 0): Raw {
  const len = Math.abs(s.from - s.to), count = Math.ceil(len / TILE), w = len / count, dir = Math.sign(s.to - s.from), nu = Math.round(w / STEP / 4) * 4 / step, nv = s.rows / step, last = row === s.tiles - 1, out: Raw = { pos: [], col: [], idx: [] }, reach: number[] = [];
  let per = nv + 1;
  for (let i = 0; i <= nu; i++) {
    const z = s.from + dir * w * (column + i / nu), X = s.line(z), lo = s.lo(z), hi = s.hi(z);
    const put = (d: number, y: number, shade: number): void => { out.pos.push(X - s.out * (d + inset) - cx, y - cy, z - cz); out.col.push(...tone(z, y, s.seed, shade)); reach.push(d); };
    let d = 0; per = nv + 1;
    for (let j = 0; j <= nv; j++) { const t = (row + j / nv) / s.tiles, y = lerp(lo, hi, t); d = s.depth(z, y); put(d, y, s.depth === lowFace ? lerp(1, 0.42, smooth(1.55, 1.85, d)) : s.seed === 1 ? lerp(1, 0.5, smooth(6, 26, d)) * lerp(1, 0.82, smooth(3, 12, d) * smooth(150, 175, y)) : lerp(1, 0.7, smooth(4, 10, d))); }
    if (last) for (const [q, y] of s.cap(z, d)) { put(q, y, 0.8); per++; }
  }
  const flip = (dir < 0) !== (s.out < 0);
  for (let i = 0; i < nu; i++) for (let j = 0; j + 1 < per; j++) {
    // The diagonal follows the crack, so that blocks keep straight edges
    const a = i * per + j, c = a + per, t = Math.abs(reach[a]! - reach[c + 1]!) < Math.abs(reach[c]! - reach[a + 1]!) ? [a, c + 1, a + 1, a, c, c + 1] : [a, c, a + 1, c, c + 1, a + 1];
    if (flip) out.idx.push(...t); else for (let k = 0; k < 6; k += 3) out.idx.push(t[k]!, t[k + 2]!, t[k + 1]!);
  }
  return out;
}
/** Middle of a piece: its object stands there, so that levels of detail change with the distance to it. Whole repeats of the texture apart, so that it runs on. */
export function pieceAt(n: number): [number, number, number] {
  const { strip, column, row } = PIECES[n] ?? PIECES[0]!, s = strips[strip]!, len = Math.abs(s.from - s.to), count = Math.ceil(len / TILE), z = s.from + Math.sign(s.to - s.from) * (len / count) * (column + 0.5), y = lerp(s.lo(z), s.hi(z), (row + 0.5) / s.tiles);
  const snap = (v: number): number => Math.round(v / 6) * 6; return [snap(s.line(z)), snap(y), snap(z)];
}
/** Point on the surface of the great cliff, for plants that hold on in the rock. */
export const onCliff = (z: number, y: number): [number, number, number] => { const d = z < LEDGE_SOUTH && z > LEDGE_NORTH && y > ledge(z) ? high(z, y) : z < LEDGE_NORTH ? main(z, y) + behindVeil(z, y) : main(z, y); return [face(z) - d, y, z]; };
/** The same below the ledge, where ivy and hazel climb towards the houses. */
export const belowLedge = (z: number, y: number): [number, number, number] => [face(z) - lowFace(z, y), y, z];

const collider = (g: THREE.BufferGeometry): THREE.BufferGeometry => { const c = new THREE.BufferGeometry(); c.setAttribute('position', g.getAttribute('position')); c.setIndex(g.index); return c; };
export const cliff: PrefabDef = {
  id: 'sumela_cliff', name: { en: 'Karadağ cliff', tr: 'Karadağ kayalığı' }, category: 'nature', tags: ['rock', 'cliff', 'sumela'], params: [num('piece', 'Piece', 'Parça', 0, 0, 199)],
  needs: () => ({ textures: ROCK_TEX }),
  build(ctx, p) {
    const n = Number(p.piece), { strip, column, row } = PIECES[n] ?? PIECES[0]!, c = pieceAt(n), geo = [1, 2, 4].map((step) => creased(sheet(strips[strip]!, column, row, step, ...c))), cast = [geo[0]!, ...([[2, 0.7], [4, 1.1]] as const).map(([step, inset]) => { const m = sheet(strips[strip]!, column, row, step, ...c, inset), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3)); g.setIndex(m.idx); g.computeVertexNormals(); return g; })], far = [70, 190], material = basalt(ctx);
    // Shadows choose their level at one and a half times the distance: another sheet than the one in sight would stand out of the rock in places and stain it, so those lie deeper
    const parts: PrefabPart[] = geo.map((g, i) => ({ geometry: g, caster: cast[i]!, material, castShadow: true, receiveShadow: true, range: [i ? far[i - 1]! : 0, i === 2 ? 1e5 : far[i]!] }));
    return { parts, colliders: [{ shape: 'mesh', geometry: collider(geo[0]!), material: 'rock' }], bounds: geo[0]!.boundingBox!.clone() };
  },
};
