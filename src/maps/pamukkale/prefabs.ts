// Pieces that only Pamukkale has: the travertine, the ruins of Hierapolis, the antique pool, its visitors and the mountains around the plain.
import * as THREE from 'three';
import type { PrefabDef } from '../../core/types';
import { prefab } from '../../world/prefabs/industrial/define';
import { registerPrefabs } from '../../world/prefabs/registry';
import { harbour } from '../../world/prefabs/urban/harbour';
import { num as value, str } from '../../world/prefabs/urban/lib/build';
import { def, pNum, pSel } from '../../world/prefabs/urban/lib/def';
import { capital, marble, NEW, TEX } from '../ephesus/stone';
import { person, type Pose } from '../konak/people';
import { HIERAPOLIS } from './hierapolis';
import { far } from './far';
import { ground, POOL, POOL_Y, smooth } from './plan';
import { PLANTS } from './plants';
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
/** The rowing boat of the library, which is a plain shell from afar: five of them lie on the lake far below. */
const ROWING = harbour.find((d) => d.id === 'rowing_boat')!;
const boat: PrefabDef = {
  ...ROWING, id: 'pamukkale_boat', name: { en: 'Lake boat', tr: 'Göl sandalı' }, tags: [...(ROWING.tags ?? []), 'pamukkale'],
  build(ctx, p) {
    const r = ROWING.build(ctx, p), end = 70, paint: number[] = [], wood: number[] = [], color = { blue: '#2c6a8f', green: '#46705a', red: '#a8442c', white: '#dedbd0' }[String(p.color)] ?? '#46705a';
    const line = [[0, -1.9, 0.55], [0.5, -1.2, 0.44], [0.71, -0.1, 0.4], [0.68, 0.9, 0.42], [0.46, 1.85, 0.5]] as const, at = (i: number, side: number, y: number | null): number[] => { const [x, z, h] = line[i]!, k = y === null ? 1 : 0.72; return [x * side * k, y ?? h, z * k]; };
    const tri = (to: number[], ...q: number[][]): void => { for (const v of q) to.push(...v); };
    for (let i = 0; i < 4; i++) {
      const a = at(i, 1, null), b = at(i + 1, 1, null), c = at(i, 1, -0.12), d = at(i + 1, 1, -0.12), e = at(i, 1, 0.14), f = at(i + 1, 1, 0.14), m = (v: number[]): number[] => [-v[0]!, v[1]!, v[2]!];
      tri(paint, a, b, c, b, d, c); tri(paint, m(a), m(c), m(b), m(b), m(c), m(d)); tri(wood, a, e, b, b, e, f); tri(wood, m(a), m(b), m(e), m(b), m(f), m(e)); tri(wood, e, m(e), f, f, m(e), m(f));
    }
    { const a = at(4, 1, null), b = at(4, -1, null), c = at(4, 1, -0.12), d = at(4, -1, -0.12); tri(paint, a, b, c, b, d, c); }
    const shell = (V: number[]): THREE.BufferGeometry => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere(); return g; };
    const node = r.parts[0]!.node;
    // the far level of the library boat is replaced by the shell here
    for (let i = r.parts.length - 1; i >= 0; i--) { const q = r.parts[i]!; if ((q.range?.[0] ?? 0) >= end) r.parts.splice(i, 1); else q.range = [q.range?.[0] ?? 0, Math.min(q.range?.[1] ?? end, end)]; }
    for (const [V, c] of [[paint, color], [wood, '#8a6a48']] as const) r.parts.push({ geometry: shell(V), material: ctx.plain({ color: c, roughness: 0.7, doubleSide: true }), ...(node === undefined ? {} : { node }), receiveShadow: true, range: [end, 1e5] });
    return r;
  },
};

registerPrefabs([
  boat, travertine, ...HIERAPOLIS, ...PLANTS, spring, sunken, far,
  def('pamukkale_visitor', ['Visitor', 'Ziyaretçi'], 'urban', [pNum('look', ['Look', 'Görünüm'], 0, 0, 31), pSel('pose', ['Pose', 'Duruş'], 'stand', { stand: ['Standing', 'Ayakta'], walk: ['Walking', 'Yürüyor'], phone: ['With a phone', 'Telefonla'] })], (b, p) => person(b, value(p, 'look', 0), str(p, 'pose', 'stand') as Pose), ['pamukkale']),
]);
