// Everything around the monastery: falling water, cloud banks, crag martins, woods, the viewing deck and the tea house by the stream.
import * as THREE from 'three';
import type { PrefabContext, PrefabDef, PrefabPart } from '../../core/types';
import { bool, num, prefab, seed, select } from '../../world/prefabs/industrial/define';
import { lerp, type P3 } from '../../world/prefabs/industrial/kit';
import { custom } from '../../world/prefabs/race/print';
import { getPrefab, resolveParams } from '../../world/prefabs/registry';
import { extend, swap } from '../../world/vegetation/foliage';
import { brookLevel, BROOKS, stream, wide } from './plan';
import { chimney, hewn, hip, plank, rail, rowOf, rubble, setts, slope, wall, WALL_TEX, white, wood } from './masonry';

/** Lit like snow, moved and cut out by noise. `body` sets diffuseColor.rgb and .a from uv, time t and the distance d to the eye. */
const veil = (ctx: PrefabContext, key: string, color: string, body: string, o: { rough?: number } = {}): THREE.MeshStandardMaterial => custom(ctx, `sumela ${key}`, () => {
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 1, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.defines = { ...m.defines, USE_UV: '' };
  extend(m, `sumela-${key}`, (s) => {
    if (!s.fragmentShader.includes('#include <map_fragment>')) return;
    s.vertexShader = swap(s.vertexShader, 'void main() {', 'varying vec3 vVeil;\nvoid main() {'); s.vertexShader = swap(s.vertexShader, '#include <project_vertex>', '#include <project_vertex>\nvVeil = mvPosition.xyz;');
    s.fragmentShader = swap(s.fragmentShader, 'void main() {', 'varying vec3 vVeil;\nvoid main() {');
    s.fragmentShader = swap(s.fragmentShader, '#include <map_fragment>', `{ float t = amCam.w, d = length(vVeil); vec2 u = vUv; vec3 P = vAmPos; ${body} }`);
    // Drops scatter in all directions: the light of both sides, no hard terminator
    s.fragmentShader = swap(s.fragmentShader, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, normalize((viewMatrix * vec4(amSun.xyz * 0.6 + vec3(0.0, 0.8, 0.0), 0.0)).xyz), 0.86));');
  });
  return m;
});
/** Streaks that fall ever faster: uv.x number of the sheet plus the share across it, uv.y seconds since the lip. */
const falling = (ctx: PrefabContext): THREE.Material => veil(ctx, 'fall', '#ccd6d9', /* glsl */ `
  float s = u.y - t, own = floor(u.x), bend = (texture(amNoise, vec2(own * 0.37 + 0.1, u.y * 0.21)).r - 0.5) * 0.7 + (texture(amNoise, vec2(own * 0.21, u.y * 0.83 - t * 0.05)).g - 0.5) * 0.35, rim = abs(fract(u.x) * 2.0 - 1.0), edge = max(min(1.0, abs((fract(u.x) + bend) * 2.0 - 1.0)), smoothstep(0.55, 1.0, rim)); u.x *= 8.0; float age = clamp(u.y / 3.4, 0.0, 1.0);
  // Strands across, clots that fall, and slow changes of the whole curtain
  vec4 a = texture(amNoise, vec2(u.x / 6.1 + own * 0.31, s * 0.46)), b = texture(amNoise, vec2(u.x / 2.3 + own * 0.17, s * 1.15)), c = texture(amNoise, vec2(u.x / 9.0 + own * 0.23, s * 0.13));
  vec3 q = normalize(cross(dFdx(vVeil), dFdy(vVeil))); float side = smoothstep(0.06, 0.5, abs(dot(q, normalize(vVeil))));
  float n = a.r * 0.5 + b.g * 0.5 + (c.r - 0.5) * 0.9 - 0.42 * edge * edge - 0.12 * age, w = smoothstep(0.32, 0.72, n);
  diffuseColor.rgb *= 0.66 + 0.34 * smoothstep(0.3, 0.75, n); diffuseColor.a = w * side * mix(0.8, 0.5, age) * mix(1.0, 0.62, smoothstep(50.0, 220.0, d)) * smoothstep(0.35, 1.6, d) * (1.0 - smoothstep(0.8, 1.0, edge));`);
const mist = (ctx: PrefabContext, k: number): THREE.Material => veil(ctx, `mist ${k}`, '#c3ccd2', /* glsl */ `
  vec2 q = u * 2.0 - 1.0; float r = dot(q, q); vec4 a = texture(amNoise, P.xz / 61.0 + vec2(P.y / 47.0 - t * 0.012, t * 0.017)), b = texture(amNoise, P.zy / 23.0 + vec2(P.x / 31.0, -t * 0.03));
  vec3 n = normalize(cross(dFdx(vVeil), dFdy(vVeil))); float side = abs(dot(n, normalize(vVeil)));
  diffuseColor.a = ${k.toFixed(3)} * smoothstep(1.0, -0.1, r + (0.5 - a.r) * 0.75 + (0.5 - b.g) * 0.35) * smoothstep(0.03, 0.45, side) * smoothstep(3.0, 40.0, d);`);

const fall: PrefabDef = prefab({
  id: 'sumela_waterfall', en: 'Mountain waterfall', tr: 'Dağ şelalesi', cat: 'nature', tags: ['water', 'gap', 'sumela'],
  params: [num('height', 'Height (m)', 'Yükseklik (m)', 40, 6, 160, 0.5), num('width', 'Width (m)', 'Genişlik (m)', 5, 1, 14, 0.5), num('throw', 'Reach (m)', 'Atış (m)', 3, 0.5, 9, 0.1), bool('spray', 'Spray', 'Su tozu', true), seed(2)],
  build(k, p) {
    const H = p.n('height'), W = p.n('width'), R = p.n('throw'), m = falling(k.ctx), T = Math.sqrt((2 * H) / 9.8), rows = Math.max(8, Math.round(H / 3)); k.shadow = false; k.hit(null, () => {
      // A main sheet and strands that the lip splits off: some thin, some wide, at different distances from the rock
      for (const [i, [dx, w, dz]] of ([[0, 1, 0], [-0.24, 0.62, 0.34], [0.27, 0.5, -0.3], [0.04, 0.74, 0.7], [-0.52, 0.26, 0.12], [0.55, 0.22, 0.45], [-0.36, 0.18, 0.9]] as const).entries()) {
        // Free fall: the sheet widens and leaves the wall
        const at = (u: number, t: number): P3 => { const q = t / T; return [dx * W + (u - 0.5) * W * w * (0.65 + 1.15 * q) + Math.sin(q * 5 + i) * 0.12 * W * q, -4.9 * t * t, 0.35 + R * q + dz * (0.25 + q) + 0.5 * Math.sin(u * 4 + i * 2) * q]; };
        k.use(m).grid(6, rows, (u, v) => at(u, v * T), { uv: (u, v) => [i + u, v * T], back: false });
      }
    });
    // Spray where it lands, rising and drifting off the rock, and a thinner haze along the lower half of the drop
    if (p.b('spray')) k.hit(null, () => { const f = mist(k.ctx, 0.55), g = mist(k.ctx, 0.22), s = Math.min(14, 3 + H * 0.16); for (let i = 0; i < 8; i++) { const q = s * k.r(0.7, 1.15); k.at(k.r(-0.4, 0.4) * W, -H + q * 0.4, R + k.r(-1, 4), () => k.use(f).quad([-q, -q * 0.6, 0], [q, -q * 0.6, 0], [q, q * 0.85, 0], [-q, q * 0.85, 0], { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }), i * 23); }
      for (let i = 0; i < 3; i++) k.at(0, -H * (0.55 + 0.15 * i), R + 1.5 + i, () => k.use(g).quad([-W * 1.2, -H * 0.18, 0], [W * 1.2, -H * 0.18, 0], [W * 1.2, H * 0.18, 0], [-W * 1.2, H * 0.18, 0], { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }), i * 60); });
    k.opening(0, -H + 6, R * 0.35, W * 2, 9, 90);
  },
});

const cloud: PrefabDef = prefab({
  id: 'sumela_cloud', en: 'Cloud bank', tr: 'Bulut kümesi', cat: 'nature', tags: ['mist', 'sumela'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 120, 20, 400, 5), num('height', 'Height (m)', 'Yükseklik (m)', 26, 6, 90, 1), num('dense', 'Density', 'Yoğunluk', 0.4, 0.05, 0.9, 0.05), num('drift', 'Drift (m)', 'Sürüklenme (m)', 14, 0, 60, 1), seed(1)],
  build(k, p) {
    const L = p.n('length'), H = p.n('height'), f = mist(k.ctx, p.n('dense')), way = p.n('drift'), ph = p.n('seed') * 1.7; k.shadow = false;
    k.nodes.push({ animate: (t, o) => { o.makeTranslation(Math.sin(t * 0.021 + ph) * way, Math.sin(t * 0.034 + ph * 2) * H * 0.1, Math.cos(t * 0.017 + ph) * way * 0.3); } }); k.node = 0;
    k.hit(null, () => { const n = Math.max(4, Math.round(L / 24)); for (let i = 0; i < n; i++) { const q = (i + 0.5) / n, big = Math.sin(Math.PI * q) * 0.6 + 0.4, w = (L / n) * k.r(1.5, 2.3) * big + H * 0.5, h = H * big * k.r(0.7, 1.05); k.at((q - 0.5) * L + k.r(-6, 6), k.r(-0.12, 0.2) * H, k.r(-0.4, 0.4) * H, () => { for (const y of [0, 74]) k.at(0, 0, 0, () => k.use(f).quad([-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0], { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }), y); k.at(0, 0, 0, () => k.use(f).quad([-w / 2, -h * 0.7, 0], [w / 2, -h * 0.7, 0], [w / 2, h * 0.7, 0], [-w / 2, h * 0.7, 0], { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }), 0, -90); }, k.r(-24, 24), k.r(-8, 8)); } });
  },
});

const brook: PrefabDef = prefab({
  id: 'sumela_brook', en: 'Mountain brook', tr: 'Dağ deresi', cat: 'nature', tags: ['water', 'sumela'], params: [num('part', 'Part', 'Bölüm', 0, 0, 1)],
  build(k, p) {
    const line = BROOKS[p.n('part') as 0 | 1], end = p.n('part') ? line.length - 5 : line.length - 1; k.shadow = false;
    // The falling water is a prefab of its own: the ribbon stops at the lip and goes on below it
    const drop = line.findIndex(([x, z], i) => i > 0 && Math.abs(brookLevel(x, z) - brookLevel(line[i - 1]![0], line[i - 1]![1])) > 4), runs = drop > 1 && drop < end - 1 ? [[0, drop - 1], [drop, end]] as const : [[0, end]] as const;
    const m = veil(k.ctx, `brook ${p.n('part')}`, '#cfdad8', /* glsl */ `
  float s = u.y - t * 1.9, edge = abs(u.x * 2.0 - 1.0); vec4 a = texture(amNoise, vec2(u.x * 0.7, s * 0.09)), b = texture(amNoise, vec2(u.x * 1.9 + 0.4, s * 0.31)), c = texture(amNoise, vec2(u.x * 4.7, s * 1.13));
  float foam = smoothstep(0.4, 0.8, a.r * 0.4 + b.g * 0.35 + c.r * 0.25 + 0.06 * edge); diffuseColor.rgb = mix(vec3(0.05, 0.075, 0.07), diffuseColor.rgb * 0.8, foam); diffuseColor.a = (0.62 + 0.35 * foam) * (1.0 - smoothstep(0.72, 1.0, edge + (b.r - 0.5) * 0.5)) * smoothstep(0.0, 5.0, ${end.toFixed(1)} - u.y) * smoothstep(1.0, 5.0, abs(u.y - ${(drop < 0 ? -99 : drop).toFixed(1)}));`, { rough: 0.12 });
    k.hit(null, () => { for (const [a0, a1] of runs) k.use(m).grid(1, a1 - a0, (u, v) => { const i = a0 + Math.round(v * (a1 - a0)), [x, z] = line[i]!, [ax, az] = line[Math.max(0, i - 1)]!, [bx, bz] = line[Math.min(line.length - 1, i + 1)]!, l = Math.hypot(bx - ax, bz - az) || 1, w = (u - 0.5) * 3.4; return [x - ((bz - az) / l) * w, brookLevel(x, z), z + ((bx - ax) / l) * w]; }, { uv: (u, v) => [u, a0 + v * (a1 - a0)], back: true }); });
  },
});

/** Crag martins that hunt along the wall. */
const birds: PrefabDef = prefab({
  id: 'sumela_birds', en: 'Crag martins', tr: 'Kaya kırlangıçları', cat: 'nature', tags: ['animal', 'moving', 'sumela'], params: [num('count', 'Count', 'Sayı', 7, 1, 16), num('radius', 'Radius (m)', 'Yarıçap (m)', 20, 5, 60), seed(3)],
  build(k, p) {
    const n = p.n('count'), R = p.n('radius'); k.shadow = false;
    k.hit(null, () => { for (let i = 0; i < n; i++) {
      const r = R * k.r(0.45, 1.1), sp = k.r(9, 13) / r, ph = k.r(0, 6.3), dir = i % 3 ? 1 : -1, ox = k.r(-0.3, 0.3) * R, oz = k.r(-0.3, 0.3) * R, oy = k.r(-6, 6), e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
      const pose = (t: number, o: THREE.Matrix4): void => { const a = ph + t * sp * dir, w = 0.35 * Math.sin(a * 3 + ph); v.set(ox + Math.cos(a) * r * (1 + w * 0.3), oy + Math.sin(t * 0.7 + ph) * 3, oz + Math.sin(a) * r * 0.6); e.set(0.05, -a + (dir > 0 ? Math.PI : 0), dir * (0.5 + w)); o.compose(v, q.setFromEuler(e), one); };
      const flap = new THREE.Matrix4();
      k.nodes.push({ animate: pose }); k.node = k.nodes.length - 1; k.matte('#4a4038', 0).cyl([0, 0, 0.09], [0, 0, -0.07], 0.012, 0.024, 6, { caps: true }); k.quad([-0.02, 0, 0.08], [0.02, 0, 0.08], [0.035, 0, 0.17], [-0.035, 0, 0.17], { back: true });
      for (const s of [-1, 1]) { k.nodes.push({ animate: (t, o) => { pose(t, o); const beat = Math.max(0, Math.sin(t * 0.9 + ph * 3)) * Math.sin(t * 24 + ph) * 0.6; o.multiply(flap.makeRotationZ(s * (0.12 + beat))); } }); k.node = k.nodes.length - 1; k.matte('#3b332c', 0).quad([s * 0.012, 0.005, -0.05], [s * 0.012, 0.005, 0.04], [s * 0.17, 0.005, 0.07], [s * 0.17, 0.005, 0.02], { back: true }); }
    } k.node = undefined; });
  },
});

/** Four trees in a row along the slope, for woods that nobody flies through closely. Local x follows the contour line. */
const masses = new Map<string, THREE.BufferGeometry>();
/** Lumpy low dome over the four trees of a grove: three rings, about thirty triangles. */
function canopy(kind: string, s: number): THREE.BufferGeometry {
  const key = `${kind} ${s}`, hit = masses.get(key); if (hit) return hit;
  const top = kind === 'spruce' ? 12 : 10.5, rings: [number, number, number][] = [[13.5, 6.4, -1.5], [11.5, 5.4, top * 0.55], [6.5, 2.8, top * 0.82]], n = 8, pos: number[] = [], idx: number[] = [];
  rings.forEach(([a, b, y], j) => { for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2, w = 1 + 0.16 * Math.sin(i * 2.7 + s * 1.3 + j), lift = j ? 1.4 * Math.sin(i * 1.9 + s + j * 2) : 0; pos.push(Math.cos(t) * a * w, y + lift, Math.sin(t) * b * w); } });
  pos.push(0, top * 0.9, 0);
  for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + ((i + 1) % n), c = a + n, d = b + n; idx.push(a, c, b, b, c, d); }
  for (let i = 0; i < n; i++) idx.push(2 * n + i, 3 * n, 2 * n + ((i + 1) % n));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
  masses.set(key, g); return g;
}
const crowns = (ctx: PrefabContext, kind: string): THREE.Material => custom(ctx, `sumela crowns ${kind}`, () => new THREE.MeshStandardMaterial({ color: kind === 'spruce' ? '#2b3d24' : kind === 'beech' ? '#3f5229' : '#344828', roughness: 1, metalness: 0 }));

const grove: PrefabDef = {
  id: 'sumela_grove', name: { en: 'Mountain wood', tr: 'Dağ ormanı' }, category: 'tree', tags: ['forest', 'sumela'],
  params: [select('kind', 'Trees', 'Ağaçlar', 'spruce', [['spruce', 'Spruce', 'Ladin'], ['mixed', 'Mixed', 'Karışık'], ['beech', 'Beech', 'Kayın']]), num('seed', 'Variation', 'Varyasyon', 1, 1, 6)],
  needs: () => ({ textures: ['bark_brown_02', 'bark_willow'] }),
  build(ctx, p) {
    const s = Number(p.seed), kind = String(p.kind), parts: PrefabPart[] = [], colliders: ReturnType<PrefabDef['build']>['colliders'] = [], bounds = new THREE.Box3(), r = ctx.rng(s * 37 + kind.length);
    for (let i = 0; i < 4; i++) {
      const leaf = kind === 'beech' || (kind === 'mixed' && i % 2 === s % 2), d = getPrefab(leaf ? 'tree_beech' : 'tree_spruce')!, h = leaf ? 16 + 3 * ((s + i) % 3) : 19 + 3 * ((s + i) % 4), t = d.build(ctx, resolveParams(d, { variant: 1 + ((s + i * 2) % 3), height: h }));
      const m = new THREE.Matrix4().compose(new THREE.Vector3((i - 1.5) * 6.6 + (r() - 0.5) * 2.4, leaf ? -2.4 : -0.7, (r() - 0.5) * 2.6), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28), new THREE.Vector3(1, 0.9 + r() * 0.25, 1));
      // The far picture of a tree turns to the viewer by itself and only takes a shift
      for (const q of t.parts) parts.push(q.geometry.hasAttribute('aCard') ? { ...q, geometry: q.geometry.clone().translate(m.elements[12]!, m.elements[13]!, m.elements[14]!) } : { ...q, matrix: m.clone().multiply(q.matrix ?? new THREE.Matrix4()) });
      const b = t.bounds.clone().applyMatrix4(m); bounds.union(b); colliders.push({ shape: 'cylinder', pos: [m.elements[12]!, h * 0.42, m.elements[14]!], r: 0.24, h: h * 0.85, material: 'wood' });
    }
    // Seen from across the valley the crowns run together: a dark mass under them, so the wood reads as canopy and not as single strokes
    parts.push({ geometry: canopy(kind, s), material: crowns(ctx, kind), castShadow: false, receiveShadow: true, range: [120, 1e5] });
    return { parts, colliders, bounds };
  },
};

/** Young beech, hazel and spruce in a row along the slope, as they push up to the foot of the walls. Local x follows the contour line. */
const thicket: PrefabDef = {
  id: 'sumela_thicket', name: { en: 'Thicket', tr: 'Çalılık' }, category: 'tree', tags: ['forest', 'shrub', 'sumela'],
  params: [select('kind', 'Height', 'Boy', 'low', [['low', 'Low', 'Alçak'], ['high', 'High', 'Yüksek']]), num('seed', 'Variation', 'Varyasyon', 1, 1, 6)],
  needs: () => ({ textures: ['bark_brown_02', 'bark_willow'] }),
  build(ctx, p) {
    const s = Number(p.seed), high = p.kind === 'high', parts: PrefabPart[] = [], bounds = new THREE.Box3(), r = ctx.rng(s * 71 + (high ? 5 : 0));
    for (let i = 0; i < (high ? 6 : 9); i++) {
      const [id, h, down] = high ? ([['tree_beech', 7, 1.3], ['bush_b', 4, 0.2], ['sapling_spruce', 5, 0.2], ['tree_beech', 6, 1.1], ['bush_b', 3.4, 0.2], ['bush_a', 2.4, 0.2]] as const)[(i + s) % 6]! : ([['bush_b', 3, 0.3], ['bush_a', 2.2, 0.2], ['bush_b', 2.4, 0.3], ['bush_a', 2.6, 0.2], ['sapling_spruce', 2.4, 0.1], ['bush_b', 2.8, 0.3]] as const)[(i + s) % 6]!, back = i < 6 ? 0 : 1;
      const d = getPrefab(id)!, t = d.build(ctx, resolveParams(d, { variant: 1 + ((s + i) % 2), height: h })), m = new THREE.Matrix4().makeTranslation((i - 2.5 - back * 5) * 2.1 + (r() - 0.5) * 1.2, -down, back * 2.6 + (r() - 0.5) * 2.4);
      for (const q of t.parts) parts.push(q.geometry.hasAttribute('aCard') ? { ...q, geometry: q.geometry.clone().translate(m.elements[12]!, m.elements[13]!, m.elements[14]!) } : { ...q, matrix: m.clone().multiply(q.matrix ?? new THREE.Matrix4()) });
      bounds.union(t.bounds.clone().applyMatrix4(m));
    }
    return { parts, colliders: [], bounds };
  },
};

/** White water of the stream: streaks that run over the shallows, quiet pools between them. */
const rapids: PrefabDef = prefab({
  id: 'sumela_rapids', en: 'White water', tr: 'Köpüklü su', cat: 'nature', tags: ['water', 'sumela'], params: [num('piece', 'Piece', 'Parça', 0, 0, 11)],
  build(k, p) {
    const z0 = 330 - p.n('piece') * 50, n = 25; k.shadow = false;
    const m = veil(k.ctx, 'rapids', '#a9b6b5', /* glsl */ `
  float edge = abs(u.x * 2.0 - 1.0), s = u.y - t * 2.3; vec2 v = vec2(u.x * 3.0, u.y); vec4 w = texture(amNoise, vec2(u.y / 61.0, 0.37)), k0 = texture(amNoise, v / vec2(2.6, 9.0)), a = texture(amNoise, vec2(u.x * 1.6 + 0.25 * k0.g, s / 7.3)), b = texture(amNoise, vec2(u.x * 3.7, s / 2.6)), c = texture(amNoise, vec2(u.x * 9.0, s / 1.1));
  float shallow = smoothstep(0.38, 0.66, w.r), foam = a.r * 0.34 + b.g * 0.3 + c.r * 0.2 + (k0.r - 0.5) * 0.75 + 0.34 * shallow - 0.1 - 0.16 * edge * edge;
  diffuseColor.rgb *= 0.75 + 0.3 * c.g; diffuseColor.a = 0.72 * smoothstep(0.48, 0.8, foam) * (1.0 - smoothstep(0.78, 1.0, edge + (b.r - 0.5) * 0.4)) * smoothstep(0.3, 1.5, d);`, { rough: 0.8 });
    k.hit(null, () => k.use(m).grid(4, n, (u, v) => { const z = z0 - v * 50, w = wide(z) * 1.05; return [stream(z) + (0.5 - u) * 2 * w, 0.1, z]; }, { uv: (u, v) => [u, p.n('piece') * 50 + v * 50], back: true }));
  },
});

/** Viewing deck of larch on posts, open towards the monastery, with a board and a bench. Front towards -z. */
const deck: PrefabDef = prefab({
  id: 'sumela_deck', en: 'Viewing deck', tr: 'Seyir terası', cat: 'structure', tags: ['wood', 'sumela'], params: [num('width', 'Width (m)', 'Genişlik (m)', 9, 4, 16), num('depth', 'Depth (m)', 'Derinlik (m)', 7, 3, 12), seed(2)], tex: ['raw_plank_wall', 'weathered_planks'],
  build(k, p) {
    const W = p.n('width'), D = p.n('depth'), Y = 0.9; k.solid = 'wood';
    for (let i = 0, n = Math.round(D / 0.16); i < n; i++) k.hit(null, () => plank(k, k.r(0.55, 0.85)).box(k.r(-0.02, 0.02), Y - 0.025, -D / 2 + (i + 0.5) * (D / n), W, 0.05, D / n - 0.012)); k.cbox(0, Y - 0.05, 0, W, 0.1, D);
    for (let i = 0; i <= 3; i++) { const x = lerp(-W / 2 + 0.3, W / 2 - 0.3, i / 3); plank(k, 0.55).box(x, Y - 0.16, 0, 0.14, 0.2, D); for (const z of [-D / 2 + 0.3, 0, D / 2 - 0.3]) plank(k, 0.5).beam([x, -6, z], [x, Y - 0.2, z], 0.2, 0.2); }
    const a = -W / 2 + 0.08, b = W / 2 - 0.08, f = -D / 2 + 0.08, g = D / 2 - 0.08; rail(k, [a, Y, f], [a, Y, g], 1.05); rail(k, [b, Y, f], [b, Y, g], 1.05); rail(k, [a, Y, f], [-1.8, Y, f], 1.05); rail(k, [1.8, Y, f], [b, Y, f], 1.05);
    for (let i = 0; i < 4; i++) plank(k, 0.7).box(0, Y - 0.12 - i * 0.2, g + 0.25 + i * 0.3, 2.6, 0.07, 0.32);
    k.at(b - 1.1, Y, g - 1.2, () => { for (const x of [-0.7, 0.7]) wood(k, 0.9).box(x, 0.22, 0, 0.1, 0.44, 0.4); for (let i = 0; i < 3; i++) plank(k, 0.8).box(0, 0.47, -0.14 + i * 0.14, 1.8, 0.05, 0.12); }, 90);
  },
});

/** Tea house in the manner of the valley: stone below, chestnut boards above, a deep veranda under the tiles. Veranda towards +z. */
const tea: PrefabDef = prefab({
  id: 'sumela_teahouse', en: 'Tea house by the stream', tr: 'Dere kenarındaki çay evi', cat: 'structure', tags: ['building', 'gap', 'sumela'], params: [seed(4)], tex: WALL_TEX,
  build(k) {
    k.solid = 'rock'; const W = 13, D = 7.5, V = 5.2, H = 3.1;
    setts(k, 0.6).box(0, 0.1, 2.2, W + 2.4, 0.5, D + V + 1.2); k.solid = null;
    wall(k, -W / 2, W / 2, -0.4, H, [{ x: -4.6, y: 1, w: 1.1, h: 1.35 }, { x: -1.6, y: 0.36, w: 1.2, h: 2.25, kind: 'door' }, { x: 1.4, y: 1, w: 1.1, h: 1.35 }, { x: 4.5, y: 1, w: 1.1, h: 1.35 }], (q) => rubble(q, 0.86));
    for (const s of [-1, 1]) k.at((s * W) / 2, 0, -D / 2, () => wall(k, -D / 2, D / 2, -0.4, H, rowOf(2, -D / 2, D / 2, 1, 1, 1.3), (q) => rubble(q, 0.84)), s * 90); k.at(0, 0, -D, () => wall(k, -W / 2, W / 2, -0.4, H, rowOf(3, -W / 2, W / 2, 1, 0.9, 1.2), (q) => rubble(q, 0.8)), 180);
    k.cbox(0, 2.9, -D / 2, W, 6.4, D, 'rock');
    // Upper floor of boards, set out a little on beams
    const U = 2.7; for (const [x, z, w, yaw] of [[0, 0.35, W + 0.7, 0], [0, -D - 0.35, W + 0.7, 180], [W / 2 + 0.35, -D / 2, D + 0.7, 90], [-W / 2 - 0.35, -D / 2, D + 0.7, -90]] as const) k.at(x, H + 0.1, z, () => { wall(k, -w / 2, w / 2, 0, U, rowOf(Math.round(w / 2.7), -w / 2, w / 2, 0.8, 0.85, 1.25, { kind: 'plain' }), (q) => wood(q, 1.15)); for (let i = 0; i <= Math.round(w / 2.7); i++) wood(k, 0.7).box(-w / 2 + (i * w) / Math.round(w / 2.7), U / 2, 0.04, 0.18, U, 0.12); for (let i = 0; i < 9; i++) wood(k, 0.65).box(-w / 2 + ((i + 0.5) * w) / 9, -0.06, -0.3, 0.16, 0.18, 0.9); }, yaw);
    hip(k, -W / 2 - 0.35, W / 2 + 0.35, -D - 0.35, 0.35, H + U + 0.1, 2.6, 1); chimney(k, 3.4, H + U + 1.7, -4.6, 1.6, true); k.hit('rock', () => rubble(k, 0.8).box(-W / 2 - 0.5, 3.2, -5, 0.9, 7, 1.3));
    // Veranda: posts, lean-to roof, tables with red cloths, tea glasses, samovar
    k.solid = 'wood'; const py = H - 0.1; for (let i = 0; i <= 4; i++) { const x = lerp(-W / 2 + 0.3, W / 2 - 0.3, i / 4); wood(k, k.r(0.9, 1.2)).box(x, py / 2 + 0.1, V, 0.2, py - 0.2, 0.2, { bevel: 0.02 }); hewn(k, 0.7).box(x, 0.45, V, 0.42, 0.3, 0.42, { bevel: 0.04 }); for (const s of [-1, 1]) if ((i || s > 0) && (i < 4 || s < 0)) wood(k, 0.8).beam([x, py - 0.9, V], [x + s * 0.75, py - 0.1, V], 0.1, 0.12); }
    wood(k, 0.85).box(0, py, V, W, 0.22, 0.2); slope(k, [-W / 2 - 0.4, py + 0.1, V + 0.8], [W / 2 + 0.4, py + 0.1, V + 0.8], [W / 2 + 0.4, H + 1.0, 0.3], [-W / 2 - 0.4, H + 1.0, 0.3]); k.hit(null, () => { plank(k, 0.45).quad([-W / 2 - 0.4, H + 0.93, 0.3], [W / 2 + 0.4, H + 0.93, 0.3], [W / 2 + 0.4, py + 0.03, V + 0.8], [-W / 2 - 0.4, py + 0.03, V + 0.8]); for (let i = 0; i < 12; i++) { const x = lerp(-W / 2, W / 2, i / 11); wood(k, 0.6).beam([x, H + 0.85, 0.3], [x, py - 0.02, V + 0.75], 0.09, 0.12); } });
    for (const [x, z, y] of [[-4.6, 2.6, 8], [-1.2, 3.1, -5], [2.2, 2.4, 12], [5, 3.2, 0]] as const) k.at(x, 0.35, z, () => {
      k.cbox(0, 0.36, 0, 0.9, 0.72, 0.9); k.hit(null, () => { plank(k, 0.8).box(0, 0.72, 0, 0.9, 0.05, 0.9); for (const a of [-1, 1]) for (const b of [-1, 1]) plank(k, 0.6).box(a * 0.38, 0.35, b * 0.38, 0.06, 0.7, 0.06); k.matte('#8e2f26', 0).box(0, 0.752, 0, 0.94, 0.012, 0.94); for (const s of [-1, 1]) { k.box(0, 0.62, s * 0.472, 0.94, 0.27, 0.008); }
        for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) { plank(k, 0.65).box(a * 0.85, 0.42, b * 0.85, 0.4, 0.05, 0.4); for (const c of [-1, 1]) for (const d of [-1, 1]) plank(k, 0.5).box(a * 0.85 + c * 0.16, 0.2, b * 0.85 + d * 0.16, 0.045, 0.42, 0.045); }
        k.detail(40, () => { for (const [a, b] of [[0.2, 0.15], [-0.22, -0.1], [0.05, -0.25]] as const) { k.matte('#ddd8cf', 0).cyl([a, 0.76, b], [a, 0.77, b], 0.055, 0.06, 10, { caps: true }); k.matte('#8a2a10', 0).cyl([a, 0.77, b], [a, 0.85, b], 0.02, 0.026, 8, { caps: true }); } }); }); }, y);
    k.at(-5.9, 0.35, 0.9, () => k.hit(null, () => { plank(k, 0.7).box(0, 0.42, 0, 0.9, 0.84, 0.5); k.metal('#b98a4a', 0.1).lathe([[0.09, 0.84], [0.13, 0.9], [0.16, 1.05], [0.17, 1.25], [0.12, 1.36], [0.05, 1.42], [0.05, 1.6], [0.07, 1.62]], 14); }));
    // Plaster of the hearth wall, a lamp above the door, firewood along the side
    k.hit(null, () => { white(k, 0.8).box(-3.1, 2.7, 0.06, 0.5, 0.5, 0.06); for (let i = 0; i < 60; i++) plank(k, k.r(0.45, 0.8)).cyl([W / 2 + 0.62, 0.45 + Math.floor(i / 12) * 0.2, -1.4 - (i % 12) * 0.42], [W / 2 + 1.12, 0.45 + Math.floor(i / 12) * 0.2, -1.4 - (i % 12) * 0.42], 0.095, 0.09, 7, { caps: true }); k.use(k.s.lamp('#ffce8e', 5)).cyl([-1.6, 2.72, 0.42], [-1.6, 2.92, 0.42], 0.07, 0.07, 10, { caps: true }); }); k.light({ type: 'point', pos: [-1.6, 2.5, 0.9], color: '#ffc27a', intensity: 9, range: 9, bake: true });
    k.opening(0, 1.7, V, 2.8, 2.4); k.opening(-W / 2, 1.75, V / 2 + 0.3, 3.4, 2.4, 90);
  },
});
export const VALLEY = [fall, brook, cloud, birds, grove, thicket, rapids, deck, tea];
