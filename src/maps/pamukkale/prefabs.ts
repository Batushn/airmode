// Pieces that only Pamukkale has: the travertine, the ruins of Hierapolis, the antique pool, its visitors and the mountains around the plain.
import * as THREE from 'three';
import type { PrefabDef } from '../../core/types';
import { num, prefab } from '../../world/prefabs/industrial/define';
import { registerPrefabs } from '../../world/prefabs/registry';
import { num as value, str } from '../../world/prefabs/urban/lib/build';
import { def, pNum, pSel } from '../../world/prefabs/urban/lib/def';
import { capital, marble, NEW, TEX } from '../ephesus/stone';
import { person, type Pose } from '../konak/people';
import { HIERAPOLIS } from './hierapolis';
import { ground, noise, POOL, POOL_Y, smooth } from './plan';
import { milk, travertine } from './travertine';

const mix = (a: number[], b: number[], t: number): [number, number, number] => { const q = Math.min(1, Math.max(0, t)); return [a[0]! + (b[0]! - a[0]!) * q, a[1]! + (b[1]! - a[1]!) * q, a[2]! + (b[2]! - a[2]!) * q]; };

/** Water of the antique pool: clear, 36 degrees warm, the bottom shows. */
const spring: PrefabDef = {
  id: 'pamukkale_spring', name: { en: 'Water of the antique pool', tr: 'Antik havuzun suyu' }, category: 'nature', tags: ['water', 'pamukkale'], params: [],
  build(ctx) {
    const R = 23.5, n = 40, m = 72, P: number[] = [], C: number[] = [], I: number[] = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i < m; i++) { const r = R * (j / n) ** 0.8, a = (i / m) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, d = Math.max(0, POOL_Y - ground(POOL[0] + x, POOL[1] + z)), c = mix([0.12, 0.34, 0.33], [0.02, 0.21, 0.24], d / 1.7); P.push(x, 0, z); C.push(...c, 0.05 + 0.85 * smooth(0, 1.7, d)); }
    for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = j * m + i, b = j * m + ((i + 1) % m); I.push(a, b, a + m, b, b + m, a + m); }
    const g = new THREE.BufferGeometry(), N = new Float32Array(P.length); for (let i = 1; i < N.length; i += 3) N[i] = 1;
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(C, (v) => v * 255), 4, true)); g.setIndex(I);
    return { parts: [{ geometry: g, material: milk(ctx, true), castShadow: false, receiveShadow: true }], colliders: [], bounds: new THREE.Box3(new THREE.Vector3(-R, -0.1, -R), new THREE.Vector3(R, 0.1, R)) };
  },
};
/** Shafts, capitals and blocks that fell into the spring in an earthquake, and the stones around the shore. */
const sunken = prefab({
  id: 'pamukkale_sunken', en: 'Sunken columns', tr: 'Batık sütunlar', cat: 'structure', tags: ['ruin', 'pamukkale'], tex: TEX, params: [],
  build(k) {
    k.solid = 'concrete'; const deep = (x: number, z: number): number => ground(POOL[0] + x, POOL[1] + z) - POOL_Y;
    const shaft = (x: number, z: number, yaw: number, l: number, r: number, lift: number, tilt: number): void => { k.at(x, deep(x, z) + lift * 1.3 + r * 0.8, z, () => { marble(k, 'plain', [0.92, 0.9, 0.84]); k.cyl([-l / 2, 0, 0], [l / 2, 0, 0], r, r * 0.93, 20, { caps: true }); k.hit(null, () => { for (const e of [-1, 1]) k.cyl([e * l / 2 - e * 0.02, 0, 0], [e * l / 2 - e * 0.14, 0, 0], r * 1.09, r * 1.09, 20, { caps: true }); }); }, yaw, 0, tilt); };
    shaft(-3, 2, 24, 5.2, 0.42, 0.25, 6); shaft(2.6, -1.4, -38, 4.4, 0.4, 0.55, 11); shaft(5.6, 4.6, 71, 3.8, 0.42, 0.1, 0); shaft(-7.4, -4, 100, 4.8, 0.44, 0.3, -9); shaft(0.4, 7.4, 8, 4, 0.38, 0.2, 5); shaft(-1.6, -8.2, 58, 5, 0.42, 0.2, 0); shaft(8.6, -5, 128, 3.2, 0.4, 0.4, -14); shaft(-9.6, 6, 40, 3, 0.4, 0.9, 16);
    for (let i = 0; i < 16; i++) { const a = k.r(0, 6.28), r = k.r(2, 12), x = Math.cos(a) * r, z = Math.sin(a) * r; marble(k, k.chance(0.3) ? 'carved' : 'plain', NEW); k.at(x, deep(x, z), z, () => { if (i % 5 === 0) capital(k, 0, 0.2, 0, 0.3, 0.66, NEW, 40); else k.box(0, 0.3, 0, k.r(0.7, 1.8), k.r(0.4, 0.8), k.r(0.6, 1), { bevel: 0.06 }); }, k.r(0, 360), k.r(-12, 12), k.r(-12, 12)); }
    // Shore of natural stones, a paved walk and low steps
    for (let i = 0; i < 96; i++) { const a = (i / 96) * Math.PI * 2 + k.r(-0.02, 0.02); let r = 12; while (r < 23 && deep(Math.cos(a) * r, Math.sin(a) * r) < 0.02) r += 0.2; const x = Math.cos(a) * (r + 0.1), z = Math.sin(a) * (r + 0.1); { const q = k.r(0.72, 1.08); marble(k, 'plain', [0.8 * q, 0.74 * q, 0.62 * q * k.r(0.94, 1.03)]); } k.at(x, 0.02, z, () => { k.box(0, 0.05, 0, k.r(0.7, 1.15), k.r(0.55, 0.8), k.r(0.9, 1.6), { bevel: 0.09 }); }, -a * 57.3 + k.r(-9, 9), k.r(-3, 3), k.r(-3, 3)); if (i % 3 === 0) k.at(x * 1.09, 0.3, z * 1.09, () => { k.box(0, 0, 0, k.r(0.5, 1), k.r(0.3, 0.5), k.r(0.5, 1.2), { bevel: 0.08 }); }, k.r(0, 360), k.r(-6, 6), k.r(-6, 6)); }
  },
});

/** Mountains and the plain of the Çürüksu, one quarter of the ring each: 0 south-east, 1 south-west, 2 north-west, 3 north-east. */
const paints = new WeakMap<object, THREE.MeshStandardMaterial>();
const far: PrefabDef = {
  id: 'pamukkale_far', name: { en: 'Mountains of Denizli', tr: 'Denizli dağları' }, category: 'nature', tags: ['pamukkale'], params: [num('part', 'Quarter', 'Çeyrek', 0, 0, 3)],
  build(ctx, p) {
    const part = Number(p.part), W = 96, H = 22, P: number[] = [], C: number[] = [], I: number[] = [];
    let m = paints.get(ctx); if (!m) { m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1 }); m.name = 'pamukkale far'; if (ctx.patch) m = ctx.patch(m, { triplanar: false }); paints.set(ctx, m!); }
    // Angle 90 is south. Babadağ and Honaz stand high in the south, the Çökelez mountains behind the site are lower
    const top = (d: number): number => { const g = (c: number, w: number, h: number): number => h * Math.exp(-(((((d - c + 540) % 360) - 180) / w) ** 2)); return 70 + g(126, 34, 330) + g(160, 30, 200) + g(76, 30, 270) + g(40, 26, 190) + g(205, 34, 150) + g(268, 40, 170) + g(330, 34, 230); };
    // Old, worn massifs: broad backs with shallow valleys, no peaks
    const back = (k: number, x: number, z: number): number => 1 - noise(x * k + 31, z * k + 17, 90 + Math.round(k)) ** 2;
    const f = (k: number, x: number, z: number): number => 1 - Math.abs(noise(x * k + 31, z * k + 17, 90 + Math.round(k)));
    // Land between the map and the mountains. Down is the direction from the plateau to the plain, the step of the fault runs across it
    const sheet = (i0: number, v: (i: number, j: number) => [number, number, number], nx: number, nz: number, col: (p: [number, number, number]) => number[]): void => { for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const q = v(i, j); P.push(...q); C.push(...col(q)); } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = i0 + j * (nx + 1) + i; I.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); } };
    const fall = (x: number, z: number): number => -0.488 * x + 0.873 * z, run = (x: number, z: number): number => 0.873 * x + 0.488 * z;
    const land = (x: number, z: number): number => { const D = fall(x, z) + 16 * noise(x / 70, z / 70, 96) + 6 * noise(x / 24, z / 24, 97), r = Math.hypot(x, z); return D < 330 ? lerp3(D, r, x, z) : 1.3 + 80 * smooth(400, 262, D) + (D < 420 ? 2 * noise(x / 15, z / 15, 98) : 0.5 * noise(x / 90, z / 90, 99)); };
    const lerp3 = (D: number, r: number, x: number, z: number): number => D > 262 ? 1.3 + 80 * smooth(400, 262, D) + 2 * noise(x / 15, z / 15, 98) : 81 + Math.max(0, r - 760) * 0.075 * (0.4 + 0.9 * f(1, x / 300, z / 300)) + smooth(560, 900, r) * 26 * f(1, x / 130, z / 130) - 3;
    // Next to the map the sheet starts under the ground and takes over where the plan fades out; on the high land the generator goes on by itself
    const edge = (x: number, z: number, d: number): number => { const L = land(x, z), w = smooth(250, 275, fall(x, z)), t = smooth(438, 505, d); return L + (t < 1 ? w * (1 - t) * (ground(x, z) - L) : 0) - 4.5 * (1 - smooth(430, 446, d)); };
    const soil = (x: number, z: number, y: number): number[] => { const s = noise(x / 40, z / 40, 95) * 0.5 + 0.5, t = noise(x / 11, z / 11, 94); if (y > 6 && y < 72 && noise(run(x, z) / 9, y / 40, 99) > 0.12) return mix([0.40, 0.36, 0.28], [0.15, 0.15, 0.075], t * 0.5 + 0.5); if (y > 6 || fall(x, z) < 300) { const wood = smooth(-0.05, 0.4, noise(x / 95, z / 95, 89) + 0.35 * t); return mix(mix([0.27, 0.225, 0.135], [0.19, 0.17, 0.095], s * 1.5 - 0.4), [0.065, 0.08, 0.035], Math.max(t > 0.35 ? 0.75 : 0, 0.8 * wood)); } const u = run(x, z) / 150 + 0.3 * noise(x / 500, z / 500, 93), v = fall(x, z) / 85, k = Math.abs(Math.sin(Math.floor(u) * 127.1 + Math.floor(v) * 311.7) * 43758.5) % 1; return mix([[0.36, 0.29, 0.15], [0.11, 0.165, 0.05], [0.20, 0.20, 0.08], [0.085, 0.13, 0.045], [0.27, 0.215, 0.13], [0.15, 0.21, 0.07]][Math.floor(k * 6)]!, [0.05, 0.07, 0.03], Math.min(u - Math.floor(u), v - Math.floor(v)) < 0.07 ? 0.7 : 0.12 * s); };
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { const deg = part * 90 + (i / W) * 90, a = (deg * Math.PI) / 180, t = j / H, d = 2250 + 1550 * t, x = Math.cos(a) * d, z = Math.sin(a) * d, u = x * 0.0021 + 60, v = z * 0.0021 + 60, ridge = back(0.7, u, v) * 0.46 + back(1.7, u, v) * 0.3 + back(3.9, u, v) * 0.16 + back(8.3, u, v) * 0.08, y = -40 + top(deg) * Math.max(0, (t - 0.06) / 0.94) ** 1.1 * (0.12 + 0.9 * ridge) + (j ? 24 : 0), s = noise(x * 0.008, z * 0.008, 95) * 0.5 + 0.5; P.push(x, y, z); C.push(...mix(mix([0.20, 0.185, 0.115], [0.10, 0.115, 0.055], s * 1.6 - 0.3), [0.27, 0.25, 0.215], (y - 260) / 260 + (ridge - 0.8) * 1.4)); }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = j * (W + 1) + i; I.push(a, a + W + 1, a + 1, a + 1, a + W + 1, a + W + 2); }
    { const n0 = P.length / 3, NX = 96, NZ = 48; sheet(n0, (i, j) => { const a = ((part * 90 + (i / NX) * 90) * Math.PI) / 180, d = 430 + 1902 * (j / NZ) ** 1.5, x = Math.cos(a) * d, z = Math.sin(a) * d; return [x, edge(x, z, d), z]; }, NX, NZ, ([x, y, z]) => soil(x, z, y)); }
    // Rows of poplars, orchards and houses of the villages in the plain, dark pines on the high land
    { let s = 771 + part * 97; const rnd = (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s >>> 8) / 16777216; };
      const blob = (x: number, y: number, z: number, w: number, h: number, c: number[]): void => { const o = P.length / 3, far = Math.hypot(x, z) > 900, n = far ? 4 : 7; P.push(x, y + h, z); C.push(...c); const near = !far && h < 9; if (near) { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + x + 0.4; P.push(x + Math.cos(a) * w * 0.68, y + h * 0.84, z + Math.sin(a) * w * 0.68); C.push(...c); } } for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + x; P.push(x + Math.cos(a) * w, y + h * 0.42, z + Math.sin(a) * w); C.push(c[0]! * 0.8, c[1]! * 0.8, c[2]! * 0.8); } for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + x; P.push(x + Math.cos(a) * w * 0.5, y - 0.5, z + Math.sin(a) * w * 0.5); C.push(c[0]! * 0.45, c[1]! * 0.45, c[2]! * 0.45); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(o, o + 1 + i, o + 1 + j); for (let k = 0; k < (near ? 2 : 1); k++) { const q = o + 1 + k * n; I.push(q + i, q + n + i, q + j, q + j, q + n + i, q + n + j); } } };
      // Every face has corners of its own, so that the edges stay sharp
      const home = (x: number, y: number, z: number, w: number, d: number, h: number, a: number, c: number[], roof: number[]): void => {
        const ca = Math.cos(a), sa = Math.sin(a), X = w / 2, Z = d / 2, at = (u: number, q: number, v: number): number[] => [x + u * ca + v * sa, y + q, z - u * sa + v * ca], E = 0.5, R = Z * 0.55, up = Math.max(0.4, X - Z * 0.8);
        const face = (col: number[], ...q: number[][]): void => { const o = P.length / 3; for (const v of q) { P.push(...v); C.push(...col); } I.push(o, o + 2, o + 1); if (q.length > 3) I.push(o, o + 3, o + 2); };
        face(c, at(-X, -2, Z), at(X, -2, Z), at(X, h, Z), at(-X, h, Z)); face(c, at(X, -2, Z), at(X, -2, -Z), at(X, h, -Z), at(X, h, Z)); face(c, at(X, -2, -Z), at(-X, -2, -Z), at(-X, h, -Z), at(X, h, -Z)); face(c, at(-X, -2, -Z), at(-X, -2, Z), at(-X, h, Z), at(-X, h, -Z));
        face(roof, at(-X - E, h, Z + E), at(X + E, h, Z + E), at(up, h + R, 0), at(-up, h + R, 0)); face(roof, at(X + E, h, -Z - E), at(-X - E, h, -Z - E), at(-up, h + R, 0), at(up, h + R, 0)); face(roof, at(X + E, h, Z + E), at(X + E, h, -Z - E), at(up, h + R, 0)); face(roof, at(-X - E, h, -Z - E), at(-X - E, h, Z + E), at(-up, h + R, 0));
        const dark = [0.05, 0.055, 0.065]; if (Math.hypot(x, z) < 1000) for (let f = 0; f * 2.9 + 2.4 < h; f++) for (const s of [-1, 1]) for (const u of [-0.55, 0.1, 0.6]) { const p = u * X, q = f * 2.9 + 1, v = s * (Z + 0.05); if (s > 0) face(dark, at(p, q, v), at(p + 1.1, q, v), at(p + 1.1, q + 1.3, v), at(p, q + 1.3, v)); else face(dark, at(p + 1.1, q, v), at(p, q, v), at(p, q + 1.3, v), at(p + 1.1, q + 1.3, v)); }
      };
      const WALLS = [[0.62, 0.57, 0.48], [0.66, 0.62, 0.55], [0.55, 0.45, 0.33], [0.6, 0.55, 0.5]], RED = [0.34, 0.14, 0.085];
      for (let i = 0; i < 2700; i++) { const a = ((part + rnd()) * Math.PI) / 2, d = 505 + 1500 * rnd() ** 1.6, x = Math.cos(a) * d, z = Math.sin(a) * d, D = fall(x, z), y = land(x, z), n = noise(x / 170, z / 170, 92), q = rnd(); if (D > 425) { if (n > 0.24 && q < 0.6) home(x, y, z, 8 + rnd() * 4, 7 + rnd() * 3, 3.2 + Math.floor(rnd() * 2.6) * 2.9, 0.5 + 0.2 * noise(x / 300, z / 300, 91) + (q < 0.3 ? 1.57 : 0), WALLS[i % 4]!, q < 0.6 ? RED : [0.4, 0.38, 0.35]); else if (q < 0.7) { const tall = q < 0.12; blob(x, y, z, tall ? 1.3 : 2 + 1.7 * rnd(), tall ? 11 + 4 * rnd() : 4 + 2.4 * rnd(), [0.10 + 0.05 * rnd(), 0.145, 0.055]); } } else if (n > -0.15 + (D > 262 ? 0.1 : 0) && q < 0.85) blob(x, y, z, 1.8 + 1.8 * rnd(), 3.5 + 5.5 * rnd(), [0.055, 0.075 + 0.02 * rnd(), 0.035]); }
      // Scrub on the slope of the fault next to the map
      for (let i = 0; i < 1500; i++) { const a = ((part + rnd()) * Math.PI) / 2, d = 452 + 420 * rnd() ** 1.3, x = Math.cos(a) * d, z = Math.sin(a) * d, D = fall(x, z), w = 0.7 + 1.5 * rnd(), g = rnd(); if (D > 268 && D < 405 && noise(x / 24, z / 24, 88) > -0.2) blob(x, edge(x, z, d), z, w, w * (0.9 + 0.5 * rnd()), [0.075 + 0.05 * g, 0.085 + 0.03 * g, 0.035]); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
    const N = g.getAttribute('normal'); if (N.getY(W * 2) < 0) { for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); for (let i = 0; i < I.length; i += 3) { const q = I[i + 1]!; I[i + 1] = I[i + 2]!; I[i + 2] = q; } g.setIndex(I); }
    g.computeBoundingBox(); return { parts: [{ geometry: g, material: m!, castShadow: false, receiveShadow: false }], colliders: [], bounds: g.boundingBox!.clone() };
  },
};
registerPrefabs([
  travertine, ...HIERAPOLIS, spring, sunken, far,
  def('pamukkale_visitor', ['Visitor', 'Ziyaretçi'], 'urban', [pNum('look', ['Look', 'Görünüm'], 0, 0, 31), pSel('pose', ['Pose', 'Duruş'], 'stand', { stand: ['Standing', 'Ayakta'], walk: ['Walking', 'Yürüyor'], phone: ['With a phone', 'Telefonla'] })], (b, p) => person(b, value(p, 'look', 0), str(p, 'pose', 'stand') as Pose), ['pamukkale']),
]);
