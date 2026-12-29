// Pieces that exist only here: the tuff itself (generated offline, see bake/), dovecote fronts, village houses, the furniture of the cave hotel, balloons, the mountains far away.
import * as THREE from 'three';
import type { PrefabContext, PrefabDef, PrefabPart } from '../../core/types';
import { bool, num, prefab, seed, select, type Params } from '../../world/prefabs/industrial/define';
import { archRect, lerp, rect, smooth, type Kit, type P2, type P3 } from '../../world/prefabs/industrial/kit';
import { canvasTexture, custom } from '../../world/prefabs/race/print';
import { registerPrefabs } from '../../world/prefabs/registry';
import { decode, skirt, type Chunk, type Tile } from '../red-canyon/codec';
import { fbm2, n2 } from '../red-canyon/bake/noise';
import rockText from './data/rock.txt?raw';
import places from './data/places.json';
import { HOTEL } from './plan';
import { BEDS, N as BED_N, S0, S1, STRATA_GLSL } from './strata';
import { extend, swap } from '../../world/vegetation/foliage';
import { toned } from '../../world/vegetation/cap';
import { Rng } from '../../world/vegetation/rand';
import { addBoulder, boulderShape, StoneMesh, type BoulderShape } from '../../world/vegetation/rockform';

// ───────── tuff

let tiles: Tile[] | undefined;
export const rockTiles = (): Tile[] => (tiles ??= decode(rockText));
/** Edge of a tile, and per level the depth of its skirt and how close to the border an edge has to be to get one. */
const TILE = 48, RANGES = [50, 160], SLIM = [0.12, 0.35, 0.9], SKIRTS = [0.5, 1, 2.6], REACH = [0.7, 1.2, 2.4];
/** Tiles stand this much below zero, so that nothing of them counts as a floor that keeps the grass away. */
export const SINK = 60;

function geometry(c: Chunk, dx: number, dz: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), n = c.position.length / 3, p = new Float32Array(c.position), wear = new Uint8Array(n * 4), color = new Uint8Array(c.color);
  for (let i = 0; i < n; i++) { p[i * 3]! += dx; p[i * 3 + 1]! += SINK; p[i * 3 + 2]! += dz; wear[i * 4] = c.color[i * 4 + 3]!; wear[i * 4 + 2] = 128; wear[i * 4 + 3] = color[i * 4 + 3] = 255; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(c.normal, 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(color, 4, true)); g.setAttribute('aWear', new THREE.BufferAttribute(wear, 4, true));
  g.setIndex(new THREE.BufferAttribute(c.index, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
/** The same a little thinner, for the shadow map: levels of detail differ by decimetres and would throw shadows on each other. */
function slimmer(g: THREE.BufferGeometry, by: number): THREE.BufferGeometry {
  const o = new THREE.BufferGeometry(), p = (g.getAttribute('position').array as Float32Array).slice(), n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) { p[i * 3]! -= n.getX(i) * by; p[i * 3 + 1]! -= n.getY(i) * by; p[i * 3 + 2]! -= n.getZ(i) * by; }
  o.setAttribute('position', new THREE.BufferAttribute(p, 3)); o.setIndex(g.index); o.boundingBox = g.boundingBox; o.boundingSphere = g.boundingSphere;
  return o;
}
/** Dry, soft, a little cracked. The colour in the vertices is at most one, so the brightness comes from here; `sand_01` leans to green, the blue takes that out. */
const TUFF = [1.92, 2.3, 4.35] as const;
let beds: THREE.DataTexture | undefined;
/** The beds of strata.ts as a strip: colour factor in rgb (over 1.25), relief in a. Mipmaps keep thin beds from shimmering far away. */
function bedStrip(): THREE.DataTexture {
  if (beds) return beds;
  const d = new Uint8Array((BED_N + 1) * 4);
  for (let i = 0; i <= BED_N; i++) { for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.round(Math.min(1, BEDS.rgb[i * 3 + c]! / 1.25) * 255); d[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, BEDS.relief[i]! * 0.5 + 0.5)) * 255); }
  beds = new THREE.DataTexture(d, BED_N + 1, 1, THREE.RGBAFormat);
  beds.magFilter = THREE.LinearFilter; beds.minFilter = THREE.LinearMipmapLinearFilter; beds.generateMipmaps = true; beds.wrapS = beds.wrapT = THREE.ClampToEdgeWrapping; beds.needsUpdate = true;
  return beds;
}
const layered = new WeakMap<THREE.Material, THREE.Material>();
/** The stone with its beds: dusty pink, ochre and white ash bands and thin hard grey beds on every wall, and runnels where the rain comes down. */
export function tuff(ctx: PrefabContext): THREE.Material {
  const m = ctx.material('sand_01', { scale: 5.5, vertexColors: true, variation: 0.4, normalScale: 0.7 }) as THREE.MeshStandardMaterial;
  m.color.setRGB(...TUFF);
  const hit = layered.get(m); if (hit) return hit;
  const c = m.clone();
  // the world position and the noise come from the engine patch, which is applied after this hook
  extend(c, 'cappa-beds', (sh) => {
    sh.uniforms.cappaBeds = { value: bedStrip() };
    sh.fragmentShader = swap(sh.fragmentShader, 'void main() {', `uniform sampler2D cappaBeds;\n${STRATA_GLSL}\nvoid main() {`);
    sh.fragmentShader = swap(sh.fragmentShader, '#include <lights_physical_fragment>', /* glsl */ `
      {
        vec3 cbN = transformNormalByInverseViewMatrix(normal, viewMatrix);
        float cbWall = 1.0 - smoothstep(0.5, 0.88, cbN.y), cbS = cappaStrata(vAmPos);
        vec4 cbB = texture(cappaBeds, vec2((cbS - (${S0.toFixed(1)})) / ${(S1 - S0).toFixed(1)}, 0.5));
        // The beds are clearer on some walls than on others; tops and rounded backs show them through a crust of dust
        float cbK = mix(0.5, 1.0, cbWall) * (0.6 + 0.55 * texture(amNoise, vAmPos.xz / 97.0).r);
        diffuseColor.rgb *= mix(vec3(1.0), cbB.rgb * 1.25, clamp(cbK, 0.0, 1.0));
        // Runnels: thin darker streaks down the walls, most below the hard beds
        float cbH = abs(cbN.x) > abs(cbN.z) ? vAmPos.z : vAmPos.x;
        float cbR = texture(amNoise, vec2(cbH / 1.7, vAmPos.y / 29.0)).r * 0.6 + texture(amNoise, vec2(cbH / 0.53, vAmPos.y / 9.0)).g * 0.4;
        diffuseColor.rgb *= 1.0 - 0.2 * smoothstep(0.56, 0.8, cbR) * cbWall * smoothstep(0.2, 0.8, 1.0 - abs(cbN.y));
      }
      #include <lights_physical_fragment>`);
  });
  layered.set(m, c);
  return c;
}
const rock: PrefabDef = {
  id: 'cappa_rock', name: { en: 'Tuff', tr: 'Tüf kayası' }, category: 'nature', tags: ['rock', 'cappadocia'], params: [num('tile', 'Tile', 'Parça', 0, 0, 999)],
  needs: () => ({ textures: ['sand_01'] }),
  build(ctx, p) {
    // Tiles out of reach come without the finest level. All stand at the origin: the texture is laid out in the space of the object and shall run on from tile to tile
    const t = rockTiles()[Number(p.tile)] ?? rockTiles()[0]!, material = tuff(ctx), n = t.levels.length, off = 3 - n, far = (i: number): number => RANGES[i + off]!;
    const geo = t.levels.map((l, i) => geometry(skirt(l, TILE, SKIRTS[i + off]!, REACH[i + off]!), t.x, t.z));
    const parts: PrefabPart[] = geo.map((g, i) => ({ geometry: g, material, castShadow: true, caster: slimmer(g, SLIM[i + off]!), receiveShadow: true, range: [i ? far(i - 1) : 0, i === n - 1 ? 1e5 : far(i)] }));
    return { parts, colliders: [{ shape: 'mesh', geometry: geometry(t.levels[0]!, t.x, t.z), material: 'rock' }], bounds: geo[0]!.boundingBox!.clone() };
  },
};

/** Blocks that broke from the walls and the caps: soft, squarish tuff, a big one with smaller ones against it. The same stone as the walls, not a grey boulder. */
const blocks: PrefabDef = {
  id: 'cappa_blocks', name: { en: 'Fallen tuff', tr: 'Düşmüş tüf' }, category: 'nature', tags: ['rock', 'cappadocia'],
  params: [num('size', 'Size (m)', 'Boyut (m)', 1.8, 0.5, 5, 0.1), num('count', 'Count', 'Adet', 4, 1, 9), num('variant', 'Variant', 'Çeşit', 1, 1, 9)],
  needs: () => ({ textures: ['sand_01'] }),
  build(ctx, p) {
    const size = Number(p.size ?? 1.8), count = Math.round(Number(p.count ?? 4)), rng = new Rng(Number(p.variant ?? 1) * 7919 + 3), shapes: BoulderShape[] = [], q = Math.sqrt(size);
    for (let i = 0; i < count; i++) {
      const s = size * 0.5 * (i ? lerp(0.7, 0.2, (i / count) ** 0.6) * rng.range(0.8, 1.2) : 1), a = rng.range(0, 6.283), r = i ? size * 0.5 * rng.range(0.9, 1.7) : 0, d: [number, number, number] = [s * rng.range(1, 1.45), s * rng.range(0.7, 1.05), s * rng.range(0.8, 1.15)];
      shapes.push(boulderShape(rng, d, [Math.cos(a) * r, d[1] * rng.range(0.3, 0.55), Math.sin(a) * r], 1.35));
    }
    const material = toned(ctx.material('sand_01', { scale: 2.2, variation: 0.5 }) as THREE.MeshStandardMaterial, [1.16, 1.02, 1.36]), parts: PrefabPart[] = [], ranges: [number, number][] = [[0, 9 * q], [9 * q, 30 * q], [30 * q, size < 1 ? 160 : 400]];
    let far = new StoneMesh();
    ([[0.055, 6, 14], [0.13, 3, 7], [0.3, 1, 3]] as const).forEach(([step, lo, hi], lod) => { const m = new StoneMesh(); for (const s of shapes) addBoulder(m, s, Math.min(hi, Math.max(lo, Math.round((Math.max(...s.size) * 0.62) / (step * q))))); parts.push({ geometry: m.geometry(), material, castShadow: lod < 2, receiveShadow: true, range: ranges[lod]! }); far = m; });
    const bounds = parts[0]!.geometry.boundingBox!.clone(); bounds.min.y = 0;
    return { parts, colliders: [{ shape: 'mesh', geometry: far.collider(), material: 'rock' }], bounds };
  },
};

// ───────── mountains on the horizon

const plainTuff = (k: Kit, c: readonly [number, number, number]): Kit => k.use(custom(k.ctx, 'cappa far', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 })), [...c] as P3);
/** One strip of land with folded flanks towards +z. Colours change with the height, so it is drawn in bands. */
const far = prefab({
  id: 'cappa_far', en: 'Distant land', tr: 'Uzak arazi', cat: 'nature', tags: ['cappadocia'],
  params: [select('kind', 'Kind', 'Tür', 'ridge', [['ridge', 'Tuff ridge', 'Tüf sırtı'], ['mesa', 'Table mountain', 'Masa dağı'], ['volcano', 'Volcano', 'Yanardağ']]), num('length', 'Length (m)', 'Uzunluk (m)', 400, 100, 3000), num('height', 'Height (m)', 'Yükseklik (m)', 40, 10, 500), num('pink', 'Pink', 'Pembe', 0.4, 0, 1, 0.05), num('azimuth', 'Compass direction (deg)', 'Pusula yönü (derece)', 0, 0, 360), num('away', 'Distance (m)', 'Mesafe (m)', 0, 0, 3500), seed()],
  // Stands at the origin of the map and lays the land out there: far beyond the flying area
  build(k, p) { const a = (p.n('azimuth') * Math.PI) / 180, d = p.n('away'); k.at(Math.sin(a) * d, 0, -Math.cos(a) * d, () => land(k, p), -p.n('azimuth')); },
});
function land(k: Kit, p: Params): void {
  const L = p.n('length'), H = p.n('height'), s = p.n('seed'), pink = p.n('pink'); k.shadow = false;
  const mix = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  /** Many narrow bands, so that the colours run into each other. */
  const bands = (n: number, stops: readonly [number, P3][], f: (t0: number, t1: number, c: P3) => void): void => { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; let j = 0; while (j < stops.length - 2 && t > stops[j + 1]![0]) j++; const a = stops[j]!, b = stops[j + 1]!; f(i / n, (i + 1) / n, mix(a[1], b[1], smooth(a[0], b[0], t))); } };
  if (p.s('kind') === 'volcano') {
    // 50 km of morning air lie before it in reality: the haze of the map ends at the plateau, so a part of the sky's light is in the material
    const air = custom(k.ctx, 'cappa air', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, emissive: '#a6a3ba', emissiveIntensity: 0.3 }));
    const nu = 120, rib = (r: number, a: number): number => 1 - Math.abs(n2(a * 7 + 0.6 * n2(r * 9, a * 3, 4), r * 1.6, 3)) * 1.8, h = (r: number, a: number): number => H * (0.74 * Math.exp(-r * 4.2) + 0.26 * (1 - smooth(0, 1, r)) ** 1.4) * (1 + 0.12 * fbm2(Math.cos(a) * 2.6 + r * 3, Math.sin(a) * 2.6 + r * 3, 4, 3)) + H * 0.05 * rib(r, a) * smooth(0, 0.1, r) * smooth(0.6, 0.15, r) - H * 0.05 * smooth(0.05, 0, r) + H * 0.1 * Math.max(0, 1 - Math.hypot(r * Math.cos(a) - 0.16, r * Math.sin(a)) / 0.12);
    bands(26, [[0, [1, 1, 1]], [0.17, [0.95, 0.97, 1]], [0.28, [0.42, 0.45, 0.56]], [0.5, [0.34, 0.35, 0.42]], [1, [0.4, 0.37, 0.32]]], (t0, t1, c) => k.use(air, [...c] as P3).grid(nu, 1, (u, v) => { const a = -u * Math.PI * 2, t = lerp(t0, t1, v), r = Math.max(0.001, t * (1 + 0.5 * smooth(0.02, 0.1, t) * smooth(0.5, 0.2, t) * n2(a * 9, 7, 8))); return [Math.cos(a) * r * L / 2, h(r, a), Math.sin(a) * r * L / 2]; }, { solid: false, shade: (u) => { const a = -u * Math.PI * 2; return 0.86 + 0.2 * rib(t0, a) * smooth(0.02, 0.1, t0); } }));
    return;
  }
  const mesa = p.s('kind') === 'mesa', nu = Math.round(L / 7), deep = H * (mesa ? 2.1 : 1.7), W: P3 = [0.46, 0.385, 0.3], R: P3 = [0.46, 0.3, 0.235], G: P3 = [0.34, 0.3, 0.21];
  /** Folds of uneven width, pushed about, so that nothing hangs like a curtain. */
  const fold = (x: number, t: number, w: number, k0: number): number => 1 - Math.abs(n2((x + 0.5 * w * n2(x / (w * 2.3), t * 2 + s, k0 + 5)) / w, s + t * 0.8, k0)) * 1.9;
  const at = (u: number, t: number): P3 => {
    const x = (u - 0.5) * L, e = Math.sin(Math.PI * Math.min(1, Math.max(0, u))) ** 0.6, env = Math.sin(Math.PI * Math.min(1, t * 1.03)) ** 0.7, dip = fbm2(x / 150, s, 4, 13), top = H * e * (mesa ? 0.95 + 0.12 * dip : 0.62 + 1.1 * dip), out = (0.13 * fold(x, t, 74, 11) + 0.08 * fold(x, t, 27, 12) + 0.03 * fold(x, t, 10, 14)) * deep * env;
    return [x, -8 + (top + 8) * (mesa && t > 0.8 ? lerp(0.7, 1, smooth(0.8, 0.87, t)) : smooth(-0.15, 1.1, t) * (mesa ? 0.7 / smooth(-0.15, 1.1, 0.8) : 1 / smooth(-0.15, 1.1, 1))), deep * (1 - t) + out + 40 * n2(x / 170, s, 14)];
  };
  const rows = mesa ? 18 : 12, stops: [number, P3][] = mesa ? [[0, G], [0.18, mix(W, G, 0.5)], [0.35, mix(W, R, pink)], [0.62, mix(W, R, pink * 0.8)], [0.78, mix(W, R, 0.3)], [0.84, mix(G, W, 0.4)], [1, G]] : [[0, G], [0.2, mix(W, G, 0.4)], [0.45, mix(W, R, pink)], [0.8, mix(W, R, pink * 0.4)], [1, G]];
  bands(rows, stops, (t0, t1, c) => plainTuff(k, mix(c, mix(W, R, 0.4), 0.18 * n2(t0 * 40, s, 17))).grid(nu, 1, (u, v) => at(u, lerp(t0, t1, v)), { solid: false, shade: (u, v) => { const x = (u - 0.5) * L, t = lerp(t0, t1, v), g = fold(x, t, 74, 11), f = fold(x, t, 27, 12); return 0.8 + 0.12 * g + 0.1 * f - 0.22 * smooth(-0.3, -0.85, Math.min(g, f)) * Math.sin(Math.PI * t); } }));
  // Dry grass on the back
  plainTuff(k, G).grid(nu, 3, (u, v) => { const q = at(u, 1); return [q[0], lerp(q[1], -10, smooth(0.3, 1, v)), q[2] - v * H * 3.4]; }, { solid: false });
}

// ───────── dovecotes

/** Distance from which the walls are flat and the windows lie on them. */
const FLAT = 85;
/** Near and far version of the same piece. The far one has the dirt of the first piece, takes no random numbers and is never solid, so that the change is not seen and house and collision stay what they are. */
const twoLevels = (k: Kit, close: () => void, away: () => void): void => { const dice = k as { rnd: () => number }, { rnd } = dice; let first = -1; dice.rnd = () => { const v = rnd(); if (first < 0) first = v; return v; }; k.near(FLAT); close(); dice.rnd = () => first; k.far(FLAT).hit(null, away); dice.rnd = rnd; k.all(); };
const lime = (k: Kit, s = 1): Kit => k.tex('sand_01', { scale: 3 }, [0.98 * s, 1 * s, 1 * s]);
const RED = '#8f2f1e', OCHRE = '#b9781f';
/** White limed front with rows of holes and painted signs, set into the rock. Faces -z, the origin is the middle of its lower edge. */
const dovecote = prefab({
  id: 'cappa_dovecote', en: 'Dovecote front', tr: 'Güvercinlik cephesi', cat: 'structure', tags: ['cappadocia'], tex: ['sand_01'],
  params: [num('width', 'Width (m)', 'Genişlik (m)', 2.7, 1, 4, 0.1), num('height', 'Height (m)', 'Yükseklik (m)', 2.1, 0.8, 4, 0.1), seed()],
  build(k, p) {
    const W = p.n('width') - 0.04, H = p.n('height') - 0.02, n = Math.max(3, Math.round(W / 0.42)), rows = H > 1.8 ? 2 : 1, holes: P2[][] = [], hw = 0.15, hh = 0.2, y0 = H * 0.2;
    k.solid = 'rock';
    // Flush with the rock: nothing that could throw a shadow worth its triangles
    k.shadow = false;
    for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * W * 0.86, y = y0 + r * 0.46; holes.push(archRect(x - hw / 2, y, x + hw / 2, y + hh, hw / 2, 4)); }
    k.at(0, 0, 0, () => {
      const white = k.use(custom(k.ctx, 'cappa lime', () => new THREE.MeshStandardMaterial({ color: '#ddd1ba', roughness: 0.95, vertexColors: true })), 0.95); twoLevels(k, () => white.poly(rect(-W / 2, 0, W / 2, H), holes, 0.16), () => { white.poly(rect(-W / 2, 0, W / 2, H), [], 0.16, { back: false }); k.matte('#17120e', 0); for (const h of holes) k.poly(h, [], 0.02, { z: 0.09, back: false, side: false }); });
      k.hit(null, () => { k.matte('#17120e', 0.0).box(0, H / 2, -0.12, W, H, 0.02); k.matte('#4d3a29', 0.2); for (let r = 0; r < rows; r++) k.box(0, y0 - 0.05 + r * 0.46, 0.13, W * 0.9, 0.035, 0.14); });
      k.detail(90, () => {
        const z = 0.088, dab = (x: number, y: number, w: number, h: number, css: string, rot = 0): void => { k.at(x, y, z, () => { k.matte(css, 0).quad([-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]); }, 0, 0, rot); };
        const top = y0 + rows * 0.46 + 0.02, free = H - top; dab(0, top + 0.02, W * 0.94, 0.04, RED); dab(0, H - 0.05, W * 0.94, 0.05, RED);
        const m = Math.max(2, Math.floor(W / 0.75)); if (free > 0.4) for (let i = 0; i < m; i++) { const x = ((i + 0.5) / m - 0.5) * W * 0.86, y = top + free * 0.5; if ((i + Math.round(p.n('seed'))) % 2) for (let a = 0; a < 6; a++) dab(x + Math.cos(a * 1.047) * 0.13, y + Math.sin(a * 1.047) * 0.13, 0.08, 0.16, a % 2 ? OCHRE : RED, a * 60 - 90); else { dab(x, y, 0.2, 0.2, RED, 45); dab(x, y, 0.12, 0.12, '#ddd1ba', 45 + 1e-3); } }
        else for (let i = 0; i < W / 0.16 - 1; i++) dab(-W / 2 + 0.14 + i * 0.16, H - 0.18, 0.07, 0.14, i % 2 ? OCHRE : RED, 45);
      });
    }, 180);
  },
});

// ───────── houses of cut tuff

/** The scan is a red stone, the houses here are of the pale one: the colour of the material lifts it, the size of the repeat keeps this material apart from that of other maps. */
const ashlar = (k: Kit, s = 1): Kit => {
  const opts = { scale: 3.07 }; (k.ctx.material('red_sandstone_wall', { triplanar: false, vertexColors: true, ...opts }) as THREE.MeshStandardMaterial).color.setRGB(2.5, 3.0, 3.6);
  return k.tex('red_sandstone_wall', opts, [0.84 * s, 0.82 * s, 0.76 * s]);
};
const GLASS = '#1a2126';
/** Village house of cut tuff with arched windows and a flat roof, or with red tiles. Front to -z, foundations reach down the slope. */
const house = prefab({
  id: 'cappa_house', en: 'Tuff house', tr: 'Tüf taşı ev', cat: 'structure', tags: ['cappadocia', 'village'], tex: (p) => ['red_sandstone_wall', 'sand_01', ...(p.s('roof') === 'tile' ? ['clay_roof_tiles_02' as const] : [])],
  params: [num('width', 'Width (m)', 'Genişlik (m)', 9, 5, 16, 0.5), num('depth', 'Depth (m)', 'Derinlik (m)', 8, 5, 14, 0.5), num('floors', 'Floors', 'Kat', 2, 1, 3), num('yard', 'Forecourt (m)', 'Avlu (m)', 0, 0, 8, 0.5), bool('walled', 'Courtyard wall', 'Avlu duvarı', false), select('roof', 'Roof', 'Çatı', 'flat', [['flat', 'Flat', 'Düz'], ['tile', 'Tiles', 'Kiremit']]), bool('lit', 'Lamps on', 'Işıklar açık', false), seed()],
  build(k, p) {
    const width = p.n('width'), depth = p.n('depth'), floors = Math.round(p.n('floors')), fh = 3.15, tone = 0.9 + 0.14 * k.rnd();
    k.solid = 'concrete';
    const block = (W: number, D: number, F: number, foot: number, tile: boolean): void => {
      const H = F * fh + 0.3;
      const n = Math.max(2, Math.round(W / 2.6)), bay = W / n, door = k.i(0, n - 1), back = k.i(0, 1);
      const face = (w: number, m: number, front: boolean): void => {
        const holes: P2[][] = [], b = w / m, spots: [number, number, number, number, boolean][] = [], lit: boolean[] = [];
        for (let f = 0; f < F; f++) for (let i = 0; i < m; i++) { const d = front && f === 0 && i === door, ww = d ? 1.25 : 1.05, x = (i + 0.5) * b - w / 2, y = f * fh + (d ? 0 : 0.95), hh = d ? 2.35 : 1.65; if (!d && !front && (i + f + back) % 2) continue; holes.push(archRect(x - ww / 2, y, x + ww / 2, y + hh, ww * 0.5, 8)); spots.push([x, y, ww, hh, d]); }
        const wall: P2[] = [[-w / 2, foot], [w / 2, foot], [w / 2, H], [-w / 2, H]], pane = (on: boolean): void => { if (on) k.use(custom(k.ctx, 'cappa lamp', () => new THREE.MeshStandardMaterial({ color: '#2a1c10', emissive: '#ffa24a', emissiveIntensity: 1.6, roughness: 0.6 }))); else k.matte(GLASS, 0); };
        twoLevels(k, () => {
          ashlar(k, tone).poly(wall, holes, 0.4, { z: -0.2 });
          for (const [x, y, ww, hh, d] of spots) k.hit(null, () => {
            const on = p.b('lit') && k.chance(0.4); lit.push(on); if (d) k.matte('#5a3a22', 0.1); else pane(on);
            k.quad([x - ww / 2 - 0.02, y, -0.3], [x + ww / 2 + 0.02, y, -0.3], [x + ww / 2 + 0.02, y + hh, -0.3], [x - ww / 2 - 0.02, y + hh, -0.3]);
            k.detail(60, () => { k.matte('#6b4a30', 0.1); k.box(x, y + hh / 2, -0.27, 0.06, hh, 0.05); if (!d) { k.box(x, y + hh * 0.58, -0.27, ww, 0.06, 0.05); ashlar(k, 1.1 * tone).box(x, y - 0.07, 0.05, ww + 0.36, 0.14, 0.3, { bevel: 0.02 }); } const a = 9; for (let j = 0; j <= a; j++) { const w0 = (j / a) * Math.PI; k.at(x + Math.cos(w0) * (ww / 2 + 0.1), y + hh - ww / 2 + Math.sin(w0) * (ww / 2 + 0.1), 0.03, () => { ashlar(k, (1.02 + 0.1 * (j % 2)) * tone).box(0, 0, 0, 0.22, 0.24, 0.1, { bevel: 0.012 }); }, 0, 0, (w0 * 180) / Math.PI); } });
          });
          ashlar(k, 1.12 * tone); for (let f = 1; f <= F; f++) k.box(0, f * fh + 0.02, 0.04, w + 0.16, 0.16, 0.16, { bevel: 0.03 });
        }, () => {
          ashlar(k, tone).poly(wall, [], 0.4, { z: -0.2, back: false, side: false });
          spots.forEach(([x, y, ww, hh, d], i) => { if (d) k.matte('#5a3a22', 0.1); else pane(lit[i]!); k.poly(archRect(x - ww / 2, y, x + ww / 2, y + hh, ww * 0.5, 4), [], 0.04, { z: 0.03, back: false, side: false }); });
          ashlar(k, 1.12 * tone); for (let f = 1; f <= F; f++) k.box(0, f * fh + 0.02, 0.04, w + 0.16, 0.16, 0.16, { skip: '-z' });
        });
      };
      k.at(0, 0, -D / 2, () => face(W, n, true), 180); k.at(0, 0, D / 2, () => face(W, n, false)); const ds = Math.max(1, Math.round(D / 3.4)); k.at(W / 2, 0, 0, () => face(D, ds, false), 90); k.at(-W / 2, 0, 0, () => face(D, ds, false), -90);
      if (tile) {
        const e = 0.45, r = Math.min(W, D) * 0.27, h = Math.max(0, (W - D) / 2), g = Math.max(0, (D - W) / 2); k.tex('clay_roof_tiles_02', {}, [1, 0.94, 0.9]);
        const a: P3 = [-W / 2 - e, H, -D / 2 - e], b: P3 = [W / 2 + e, H, -D / 2 - e], c: P3 = [W / 2 + e, H, D / 2 + e], d: P3 = [-W / 2 - e, H, D / 2 + e], t0: P3 = [-h, H + r, -g], t1: P3 = [h, H + r, g]; k.quad(d, c, t1, t0); k.quad(b, a, t0, t1); k.quad(c, b, t1, t1); k.quad(a, d, t0, t0);
        ashlar(k, tone).box(0, H - 0.08, 0, W + 2 * e, 0.16, D + 2 * e); ashlar(k, tone).box(W * 0.2, H + r * 0.7, D * 0.12, 0.6, 1.8, 0.5);
      } else {
        k.tex('sand_01', {}, 0.95).box(0, H - 0.35, 0, W - 0.7, 0.2, D - 0.7); const parapet = (bevel: number): void => { ashlar(k, 1.05 * tone); for (const s of [-1, 1]) { k.box(0, H + 0.28, s * (D / 2 - 0.16), W, 0.62, 0.32, { bevel }); k.box(s * (W / 2 - 0.16), H + 0.28, 0, 0.32, 0.62, D, { bevel }); } }; twoLevels(k, () => parapet(0.03), () => parapet(0));
        if (k.chance(0.6)) k.box(k.r(-0.25, 0.25) * W, H + 0.7, k.r(-0.2, 0.2) * D, 0.55, 1.6, 0.55);
        k.detail(140, () => { if (k.chance(0.55)) { const x = k.r(-0.2, 0.2) * W; k.metal('#c9ccce', 0.05).cyl([x - 0.6, H + 0.9, 1.2], [x + 0.6, H + 0.9, 1.2], 0.28, 0.28, 12, { caps: true }); k.at(x, H + 0.4, 0.4, () => { k.matte('#16202c', 0).box(0, 0, 0, 1.9, 0.05, 1.1); }, 0, 32); } });
      }
    };
    // Flat houses of more than one floor grow in steps: the last room stands back and leaves a terrace
    if (floors > 1 && p.s('roof') === 'flat') { const w = Math.round(width * 6.2) / 10, side = k.chance(0.5) ? 1 : -1; block(width, depth, floors - 1, -5, false); k.at(side * (width - w) / 2 - side * 0.36, (floors - 1) * fh + 0.2, 0.4, () => block(w, depth - 1.6, 1, 0, false)); }
    else block(width, depth, floors, -5, p.s('roof') === 'tile');
    // Footing of rougher stone where the slope falls away from the house
    ashlar(k, 0.74 * tone).box(0, -2.53, 0, width + 0.16, 4.98, depth + 0.16, { skip: '+y-y' });
    yard(k, width, depth, p.n('yard'), p.b('walled'), tone);
  },
});
/** Dry walls that hold the lanes of the village where they cross the slope. Stands at the origin of the map, the pieces come from the bake. */
const walls = prefab({
  id: 'cappa_walls', en: 'Village terrace walls', tr: 'Köy set duvarları', cat: 'structure', tags: ['cappadocia', 'village'], tex: ['red_sandstone_wall'],
  params: [],
  build(k) {
    k.solid = 'concrete';
    for (const [x, z, yaw, len, top, bottom] of (places as { walls?: number[][] }).walls ?? []) k.at(x!, 0, z!, () => { ashlar(k, 0.7 + 0.12 * Math.abs(Math.sin(x! * 7.3))).box(0, (top! + bottom!) / 2, 0, len!, top! - bottom!, 0.55, { skip: '-y' }); ashlar(k, 0.95).box(0, top! + 0.06, 0, len! + 0.06, 0.12, 0.66, { bevel: 0.02 }); }, yaw!);
  },
});
/** Forecourt in front of the door: paved, held by a retaining wall that runs down into the slope, closed by a low parapet or by a courtyard wall with an arched gate.
 *  Steps run down along its front, so that the door never opens onto the bare hill. Local frame of the house, -z is the front. */
function yard(k: Kit, W: number, D: number, Y: number, walled: boolean, tone: number): void {
  if (Y <= 0) return;
  const z0 = -D / 2, z1 = z0 - Y, w = W + 1.2, zc = (z0 + z1) / 2, low = -4.6, side = k.chance(0.5) ? 1 : -1, gx = side * (w / 2 - 1.5), H = walled ? 2.1 : 0.9;
  k.tex('sand_01', { scale: 2 }, [0.84 * tone, 0.78 * tone, 0.68 * tone]).box(0, -0.07, zc, w - 0.5, 0.14, Y - 0.2, { skip: '-y' });
  // Retaining walls go down with the slope, the courtyard wall or the parapet stand on them in one piece
  const gap: [number, number][] = walled ? [[-w / 2, w / 2]] : [[-w / 2, gx - 0.7], [gx + 0.7, w / 2]];
  ashlar(k, 0.8 * tone); k.at(0, 0, z1 + 0.25, () => { k.poly(rect(-w / 2, low, w / 2, walled ? H : 0), walled ? [archRect(gx - 0.7, 0, gx + 0.7, 1.9, 0.7, 8)] : [], 0.5); });
  if (!walled) for (const [a, b] of gap) k.box((a + b) / 2, H / 2, z1 + 0.25, b - a, H, 0.5);
  for (const s of [-1, 1]) k.box(s * (w / 2 - 0.25), (low + H) / 2, zc + 0.25, 0.5, H - low, Y - 0.5);
  ashlar(k, 1.06 * tone); for (const s of [-1, 1]) k.box(s * (w / 2 - 0.25), H + 0.06, zc, 0.62, 0.12, Y, { bevel: 0.02 }); for (const [a, b] of gap) k.box((a + b) / 2, H + 0.06, z1 + 0.25, b - a, 0.12, 0.62, { bevel: 0.02 });
  // Landing outside the gate, then a flight down along the wall towards the middle
  ashlar(k, 0.88 * tone).box(gx, (low - 0.02) / 2, z1 - 0.6, 1.5, -0.02 - low, 1.2, { skip: '-y' });
  for (let i = 0; i < 6; i++) { const top = -0.3 * (i + 1), x = gx - side * (0.96 + 0.42 * i); k.box(x, (low + top) / 2, z1 - 0.6, 0.44, top - low, 1.2, { skip: '-y' }); }
  // Pots by the door
  k.detail(60, () => { for (const u of [-1, 1]) k.at(u * 1.1 + (k.r(-0.3, 0.3)), 0, z0 - 0.45, () => { k.tex('sand_01', {}, [1, 0.55, 0.38]).lathe([[0, 0.04], [0.16, 0.04], [0.25, 0.32], [0.23, 0.52], [0.28, 0.56], [0, 0.56]], 10); }); });
}

// ───────── the cave hotel

const KILIMS = [['#8e2a22', '#e2d3b1', '#1f3550', '#c9822b'], ['#1f3f55', '#d9c79f', '#a3352a', '#d39a3a'], ['#7a2438', '#ead9b6', '#2f5a4a', '#cf6f2b'], ['#c46a2a', '#f0e2c0', '#7a231d', '#20303f']] as const;
/** Woven pattern: borders and stepped medallions, drawn on the grid of the threads. */
function kilim(k: Kit, i: number): THREE.Material {
  const [a, b, c, d] = KILIMS[i % KILIMS.length]!;
  return custom(k.ctx, `kilim ${i}`, () => new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0, side: THREE.DoubleSide, map: canvasTexture(`kilim ${i}`, 256, 384, 32, 48, (g) => {
    g.fillStyle = a; g.fillRect(0, 0, 32, 48); g.fillStyle = b; g.fillRect(1, 1, 30, 46); g.fillStyle = c; g.fillRect(2, 2, 28, 44); g.fillStyle = a; g.fillRect(4, 4, 24, 40);
    for (let y = 2; y < 46; y += 2) { g.fillStyle = (y / 2) % 2 ? b : d; g.fillRect(2.5, y + 0.3, 1, 1.2); g.fillRect(28.5, y + 0.3, 1, 1.2); }
    for (const cy of [12, 24, 36]) for (let r = 7; r > 0; r--) { g.fillStyle = [b, c, d, a, b, d, c][r - 1]!; for (let s = -r; s <= r; s++) { const h = Math.max(0, r - Math.abs(s)) * 0.8; g.fillRect(16 + s * 1.25 - 0.63, cy - h, 1.27, h * 2 + 0.01); } }
    g.fillStyle = 'rgba(20,10,5,0.10)'; for (let y = 0; y < 48; y += 0.5) g.fillRect(0, y, 32, 0.22);
  }) }));
}
/** Cushions are out of sight from the far side of the valley. */
const FAR_SIDE = 110;
/** Terraces in front of the arched rooms: parapet, carpets, floor cushions around low tables, lamps, a pergola with a vine. Local frame of HOTEL, -z looks into the valley. */
const terrace = prefab({
  id: 'cappa_terrace', en: 'Cave hotel terrace', tr: 'Mağara otel terası', cat: 'structure', tags: ['cappadocia', 'hotel'], tex: ['red_sandstone_wall', 'sand_01', 'weathered_planks'],
  build(k) {
    const W = HOTEL.w, D = HOTEL.d, wood = (s = 1): Kit => k.tex('weathered_planks', {}, [2.6 * s > 1 ? 1 : 2.6 * s, 0.86 * s, 0.7 * s]);
    const lamp = custom(k.ctx, 'cappa lamp', () => new THREE.MeshStandardMaterial({ color: '#2a1c10', emissive: '#ffa24a', emissiveIntensity: 1.6, roughness: 0.6 })), bulb = custom(k.ctx, 'cappa bulb', () => new THREE.MeshStandardMaterial({ color: '#33220f', emissive: '#ffb562', emissiveIntensity: 9, roughness: 0.4 }));
    k.solid = 'concrete';
    // Paved floors, raised a little over the rock
    ashlar(k, 0.95).box(0, 0.02, -D / 2 + 0.3, W - 0.8, 0.12, D - 0.6); ashlar(k, 0.95).box(-2.5, 5.24, 4.45, W - 14.4, 0.1, 7.3);
    // Low walls with a pierced middle: real openings are left at the stairs
    const wall = (x0: number, x1: number, y: number, z: number): void => { ashlar(k, 1).box((x0 + x1) / 2, y + 0.38, z, x1 - x0, 0.76, 0.34, { bevel: 0.03 }); ashlar(k, 1.1).box((x0 + x1) / 2, y + 0.8, z, x1 - x0 + 0.1, 0.12, 0.46, { bevel: 0.03 }); };
    wall(-W / 2 + 0.5, -2.2, 0.05, -D + 0.6); wall(2.2, W / 2 - 0.5, 0.05, -D + 0.6);
    // Up on the second shelf a low parapet in pieces of different height, set back from the broken lip of the rock
    for (const [x0, x1, z, h] of [[-12.6, -8.4, 0.7, 0.8], [-7.2, -2.2, 0.52, 0.95], [-0.2, 4.2, 0.62, 0.74], [5.2, 7.6, 0.8, 0.86]] as const) ashlar(k, 0.94).box((x0 + x1) / 2, 5.25 + h / 2, z, x1 - x0, h, 0.38, { bevel: 0.05 });
    // The rock under the terrace has gaps: a wall closes them, in bays as wide as the rock allowed, with deep blind arches, small windows and stepped buttresses
    { const bays = [4.2, 3, 5.6, 3.4, 4.8, 2.8, 5.4, 4.8], holes: P2[][] = [], spurs: number[] = []; let x = -W / 2;
      bays.forEach((b, i) => { const m = x + b / 2; if (b > 3.5) { const hw = b * 0.31; holes.push(archRect(m - hw, -9.5 + (i % 3) * 0.8, m + hw, -1.4 - 0.45 * ((i * 7) % 3), hw, 10)); } else holes.push(archRect(m - 0.4, -4.6 - (i % 2), m + 0.4, -3.1 - (i % 2), 0.4, 6)); if (i === 2 || i === 4 || i === 6) spurs.push(x); x += b; });
      k.at(0, 0, -D + 1.1, () => {
        ashlar(k, 0.98).poly(rect(-W / 2, -13, W / 2, 0), holes, 0.7);
        k.matte('#2a2119', 0.05).box(0, -6.5, 1.9, W, 13, 0.4, { skip: '+z' });
        ashlar(k, 0.82).box(0, -11.9, -0.5, W + 0.5, 2.2, 0.6, { bevel: 0.06 });
        ashlar(k, 1.06).box(0, -0.95, -0.42, W + 0.2, 0.2, 0.2, { bevel: 0.03 });
        ashlar(k, 1.02); for (const sx of spurs) ([[1.5, 1.5, 4.4], [1.15, 1.05, 3.4], [0.8, 0.62, 2.6]] as const).reduce((y, [w, d, h]) => { k.box(sx, y + h / 2, -0.35 - d / 2, w, h, d, { bevel: 0.05 }); return y + h; }, -13);
      });
    }
    // Fronts of the rooms: wooden doors with small panes, warm light behind them
    const H = places.rooms, front = (u: number, v: number, y: number, w: number, h: number, i: number): void => { k.at(u, y, v + 0.9, () => {
      const outer = archRect(-w / 2 - 0.12, 0, w / 2 + 0.12, h + 0.1, w * 0.5, 12), dw = 1.1, wh = h * 0.56, holes: P2[][] = [archRect(-dw / 2 - (w > 3 ? 0.75 : 0), 0.02, dw / 2 - (w > 3 ? 0.75 : 0), 2.15, dw / 2, 7)]; if (w > 3) holes.push(rect(0.35, 0.9, w / 2 - 0.35, 0.9 + wh * 0.6));
      ashlar(k, 1.02).poly(outer, holes, 0.3); k.hit(null, () => { k.use(i % 3 === 1 ? custom(k.ctx, 'cappa dark', () => new THREE.MeshStandardMaterial({ color: '#141a1f', roughness: 0.15 })) : lamp); k.quad([-w / 2, 0, -0.1], [w / 2, 0, -0.1], [w / 2, h * 0.82, -0.1], [-w / 2, h * 0.82, -0.1]); });
      k.hit(null, () => { k.detail(60, () => { wood(0.8); const x = w > 3 ? -0.75 : 0; k.box(x, 1.05, 0.02, dw - 0.06, 2.0, 0.06); for (const s of [-1, 1]) k.box(x + s * 0.26, 0.6, 0.06, 0.38, 0.7, 0.03); if (w > 3) for (let j = 0; j < 4; j++) k.box(lerp(0.35, w / 2 - 0.35, j / 3), 0.9 + wh * 0.3, 0, 0.05, wh * 0.6, 0.06); }); });
      k.hit(null, () => { k.metal('#3a3129', 0.4).box(w / 2 + 0.34, 2.1, 0.3, 0.05, 0.05, 0.4); k.use(bulb).box(w / 2 + 0.34, 1.9, 0.44, 0.13, 0.24, 0.13); });
    }, 180); };
    const inv = (r: number[]): [number, number] => { const a = (HOTEL.yaw * Math.PI) / 180, dx = r[0]! - HOTEL.x, dz = r[2]! - HOTEL.z; return [dx * Math.cos(a) - dz * Math.sin(a), dx * Math.sin(a) + dz * Math.cos(a)]; };
    H.forEach((r, i) => { const [u, v] = inv(r); front(u, v, r[1]! - HOTEL.y + 0.02, r[3]!, r[4]!, i); });
    for (const [x, y, z] of [[-9, 2.2, -1.2], [1.8, 2.2, -1.2], [11.4, 2.3, -1.2], [-4, 7.4, 6]] as P3[]) k.light({ type: 'point', pos: [x, y, z], color: '#ffa552', intensity: 0.5, range: 9, bake: true, realtime: false });
    // Carpets, cushions, trays with tea
    const group = (x: number, y: number, z: number, yaw: number, i: number): void => { k.at(x, y, z, () => {
      k.hit(null, () => { k.use(kilim(k, i)).grid(6, 8, (u, v) => [lerp(-1.3, 1.3, u), 0.018 + 0.012 * Math.sin(u * 9 + v * 4), lerp(1.95, -1.95, v)], { uv: (u, v) => [u, v], solid: false }); });
      for (const [cx, cz, r] of [[-1.05, -1.1, 80], [-1.05, 0.1, 95], [-1.05, 1.2, 88], [1.05, -0.8, -84], [1.05, 0.5, -96], [0, 1.75, 178]] as const) k.hit('fabric', () => { k.at(cx, 0.02, cz, () => { k.use(kilim(k, i + 1 + Math.abs(Math.round(cx * 3 + cz)))); const cushion = (lx: number, ly: number, lz: number, w: number, h: number, d: number, tilt: number): void => { k.at(lx, ly, lz, () => { for (const [n, from, to] of [[6, 0, 35], [3, 35, FAR_SIDE]] as const) for (const s of [1, -1]) { k.range = [from, to]; k.grid(n, n, (u, v) => { const a = 1 - Math.abs(2 * u - 1) ** 3, b = 1 - Math.abs(2 * v - 1) ** 3; return [lerp(-w / 2, w / 2, u) * (0.94 + 0.06 * b), s * (0.02 + h * 0.5 * Math.sqrt(Math.max(0, a * b))), s * lerp(d / 2, -d / 2, v) * (0.94 + 0.06 * a)]; }, { uv: (u, v) => [0.15 + u * 0.7, 0.2 + v * 0.5], solid: false }); } k.range = [0, FAR_SIDE]; k.cbox(0, 0, 0, w * 0.9, h * 0.8, d * 0.9); }, 0, tilt); }; cushion(0, 0.1, 0, 0.72, 0.2, 0.66, 0); cushion(0, 0.42, 0.36, 0.66, 0.2, 0.5, 72); }, r); });
      wood(1).cyl([0, 0.24, 0], [0, 0.29, 0], 0.5, 0.5, 20, { caps: true }); wood(0.8).cyl([0, 0.02, 0], [0, 0.24, 0], 0.22, 0.12, 10);
      k.detail(35, () => { k.metal('#c9a35a', 0.05).cyl([0, 0.29, 0], [0, 0.305, 0], 0.36, 0.38, 24, { caps: true }); for (let j = 0; j < 4; j++) { const a = j * 1.6 + i; k.matte('#9a2f12', 0).cyl([Math.cos(a) * 0.22, 0.31, Math.sin(a) * 0.22], [Math.cos(a) * 0.22, 0.39, Math.sin(a) * 0.22], 0.022, 0.028, 8, { caps: true }); } k.metal('#c0c4c6', 0.05).lathe([[0, 0.3], [0.07, 0.32], [0.085, 0.38], [0.05, 0.45], [0.045, 0.5], [0, 0.52]], 14); });
    }, yaw); };
    k.detail(FAR_SIDE, () => { [[-12.6, -8.6, 12], [-8, -9.3, 95], [-3.8, -5.2, -8], [5.6, -9, 84], [10.6, -8.2, 4], [13.4, -3.6, 92]].forEach(([x, z, r], i) => group(x!, 0.09, z!, r!, i)); group(-9, 5.3, 2.6, 90, 2); group(-2.4, 5.3, 2.2, 88, 1); group(4, 5.3, 2.8, 96, 3); }, true, 'concrete');
    // Big carpets over the parapet and on the wall
    k.hit(null, () => { for (const [x, i] of [[-10, 1], [-5.6, 0], [6, 3], [11, 2]] as const) k.use(kilim(k, i)).grid(5, 9, (u, v) => { const t = v * 2.1, y = 0.93; return [x + (u - 0.5) * 1.7, t < 0.5 ? y : y - (t - 0.5), -D + 0.85 - Math.min(t, 0.5) - 0.012 * Math.sin(u * 9)]; }, { uv: (u, v) => [u, v], back: true, solid: false }); });
    // Pergola
    k.solid = 'wood'; for (const x of [6.6, 10, 13.4]) for (const z of [-6.6, -2.2]) wood(0.85).cyl([x, 0.05, z], [x, 2.75, z], 0.09, 0.075, 8); for (const z of [-6.6, -2.2]) wood(0.85).beam([6, 2.8, z], [14, 2.8, z], 0.12, 0.14); for (let x = 6.4; x < 14; x += 0.72) k.hit(null, () => { wood(0.75).beam([x, 2.93, -7.1], [x, 2.93, -1.7], 0.07, 0.09); });
    // Pots and lamps on the wall
    for (const [x, z] of [[-15.6, -11.6], [-3, -11.7], [3, -11.7], [15.6, -11.8], [15.7, -1.4]] as const) k.at(x, 0, z, () => { k.tex('sand_01', {}, [1, 0.55, 0.38]).lathe([[0, 0.08], [0.2, 0.08], [0.32, 0.42], [0.3, 0.66], [0.36, 0.72], [0.3, 0.74], [0.27, 0.6], [0, 0.6]], 16); });
    k.hit(null, () => { for (let i = 0; i < 11; i++) k.use(bulb).cyl([-14 + i * 2.7 + (i > 4 ? 1 : 0), 0.94, -D + 0.62], [-14 + i * 2.7 + (i > 4 ? 1 : 0), 1.12, -D + 0.62], 0.06, 0.05, 8, { caps: true }); });
  },
});

// ───────── balloons

const SHAPE: readonly P2[] = [[0, 0.17], [0.1, 0.34], [0.22, 0.56], [0.34, 0.75], [0.46, 0.89], [0.57, 0.975], [0.66, 1], [0.75, 0.975], [0.83, 0.88], [0.9, 0.72], [0.95, 0.52], [0.985, 0.28], [1, 0.02]];
const wide = (t: number): number => { let i = 0; while (i < SHAPE.length - 2 && t > SHAPE[i + 1]![0]) i++; const a = SHAPE[i]!, b = SHAPE[i + 1]!, p = SHAPE[Math.max(0, i - 1)]!, q = SHAPE[Math.min(SHAPE.length - 1, i + 2)]!, h = b[0] - a[0], x = Math.min(1, Math.max(0, (t - a[0]) / h)), m0 = ((b[1] - p[1]) / (b[0] - p[0] || 1)) * h, m1 = ((q[1] - a[1]) / (q[0] - a[0] || 1)) * h, x2 = x * x, x3 = x2 * x; return (2 * x3 - 3 * x2 + 1) * a[1] + (x3 - 2 * x2 + x) * m0 + (3 * x2 - 2 * x3) * b[1] + (x3 - x2) * m1; };
const PALETTE = [['#b3202a', '#f1c02c', '#f4ecd8'], ['#1d3f86', '#f4ecd8', '#e08a1e'], ['#e2701b', '#7a1f4a', '#f6cf57'], ['#12717a', '#f4ecd8', '#d9432f'], ['#6d2a78', '#f0a42a', '#f3dfc0'], ['#c8262b', '#f4ecd8', '#1d3b6e'], ['#e9b11f', '#c0281f', '#24569b'], ['#2f7d43', '#f3e3b4', '#c43a24'], ['#23262e', '#e4582a', '#f1c552']] as const;
const GORES = 24, ROWS = 24;
function envelope(k: Kit, pattern: number, lit: boolean): THREE.Material {
  const [a, b, c] = PALETTE[(pattern - 1) % PALETTE.length]!, name = `cappa balloon ${pattern}`;
  return custom(k.ctx, `${name} ${lit}`, () => {
    const map = canvasTexture(name, 768, 768, GORES, ROWS, (g) => {
      for (let x = 0; x < GORES; x++) for (let r = 0; r < ROWS; r++) {
        const t = [
          Math.floor(x / 2) % 3, (r + ((x % 2) ^ 1)) % 8 < 3 ? 0 : r % 8 < 5 ? 1 : 2, Math.floor((x + r) / 3) % 4 === 0 ? 1 : Math.floor((x + r) / 3) % 4 === 2 ? 2 : 0,
          r > 9 && r < 16 ? (Math.abs((x % 6) - 2.5) + Math.abs(r - 12.5) < 3.4 ? 1 : 0) : r === 9 || r === 16 ? 2 : 0, (x + r * 2) % 8 < 3 ? 1 : (x + r * 2) % 8 < 4 ? 2 : 0, r < 5 ? 2 : r > 19 ? 1 : Math.floor(x / 3) % 2, Math.floor((x - r + 48) / 4) % 3,
          r % 6 === 0 ? 1 : (x + Math.floor(r / 3)) % 12 === 0 ? 2 : 0, r > 7 && r < 11 ? 1 : r > 12 && r < 15 ? 2 : (x + (r > 14 ? 1 : 0)) % 12 < 1 ? 1 : 0,
        ][(pattern - 1) % 9]!, y = ROWS - r - 1;
        g.fillStyle = r < 1 ? '#1b1b22' : [a, b, c][t]!; g.fillRect(x, y, 1.01, 1.01); g.fillStyle = (x * 7 + r * 13) % 5 < 2 ? 'rgba(255,255,255,0.05)' : 'rgba(20,10,0,0.05)'; g.fillRect(x, y, 1.01, 1.01);
      }
      g.strokeStyle = 'rgba(30,16,10,0.4)'; g.lineWidth = 0.05; for (let x = 0; x <= GORES; x++) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, ROWS); g.stroke(); }
      g.strokeStyle = 'rgba(30,16,10,0.16)'; g.lineWidth = 0.03; for (let r = 1; r < ROWS; r++) { g.beginPath(); g.moveTo(0, r); g.lineTo(GORES, r); g.stroke(); }
    }, { repeat: true });
    return new THREE.MeshStandardMaterial({ map, emissive: lit ? '#ffb066' : '#ffe2c4', emissiveMap: map, emissiveIntensity: lit ? 0.75 : 0.1, roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
  });
}
/** Free balloon; the origin is the floor of the basket. With a hover it rises and sinks slowly and the solid moves along. */
const balloon = prefab({
  id: 'cappa_balloon', en: 'Balloon', tr: 'Balon', cat: 'vehicle', tags: ['cappadocia', 'balloon'], tex: ['raw_plank_wall'],
  params: [num('radius', 'Radius (m)', 'Yarıçap (m)', 10, 5, 16, 0.5), num('pattern', 'Pattern', 'Desen', 1, 1, 9), bool('lit', 'Burner on', 'Brülör açık', false), num('hover', 'Rise and fall (m)', 'Alçalıp yükselme (m)', 0, 0, 6, 0.5), num('phase', 'Phase', 'Faz', 0, 0, 60), bool('lying', 'Being filled', 'Şişiriliyor', false), bool('solid', 'Solid', 'Katı', true)],
  build(k, p) {
    const R = p.n('radius'), H = R * 2.25, lying = p.b('lying'), lit = p.b('lit'), hover = p.n('hover'), phase = p.n('phase'), big = R > 9, B = big ? 2.1 : 1.2, D = big ? 1.05 : 0.85, T = 1.15, mouth = 5.1 + R * 0.1, cloth = envelope(k, p.n('pattern'), lit), hit = p.b('solid') ? 'fabric' as const : null;
    if (hover > 0) { k.node = 0; k.nodes.push({ animate: (t, out) => { const w = 0.105 + 0.02 * (phase % 5); out.makeRotationY(0.09 * Math.sin(t * 0.05 + phase)).setPosition(0.5 * Math.sin(t * w * 0.6 + phase), hover * 0.5 * Math.sin(t * w + phase), 0.5 * Math.cos(t * w * 0.5 + phase)); } }); }
    const skin = (nu: number, nv: number, bulge: number): void => { k.use(cloth).grid(nu, nv, (u, v) => { const a = -u * Math.PI * 2, s = Math.abs(Math.sin((u * GORES) * Math.PI)), r = wide(v) * R * (1 + bulge * (Math.sqrt(s) - 0.7) * Math.min(1, v * 6 + 0.3)); let y = Math.sin(a) * r; if (lying) y = Math.max(y, -R * 0.42 + 0.35 * Math.sin(v * 22 + a * 3)); return [Math.cos(a) * r, v * H, y]; }, { uv: (u, v) => [u, v], solid: false }); };
    const env = (): void => {
      k.shadow = p.b('solid'); k.range = [0, 50]; skin(96, 32, 0.05); k.range = [50, 140]; skin(48, 18, 0); k.range = [140, 1e5]; skin(24, 12, 0); k.range = undefined;
      if (hit) { const nu = 16, nv = 10, pts: P3[] = [], tri: number[] = []; for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) { const a = -(i / nu) * Math.PI * 2, r = wide(j / nv) * R; pts.push([Math.cos(a) * r, (j / nv) * H, lying ? Math.max(Math.sin(a) * r, -R * 0.42) : Math.sin(a) * r]); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const e = (i + 1) % nu, q = j * nu; tri.push(q + i, q + e, q + nu + e, q + i, q + nu + e, q + nu + i); } k.collide(pts, tri, hit); }
    };
    if (lying) k.at(0, R * 0.44, -2.6, env, 0, -90); else k.at(0, mouth, 0, env);
    const basket = (): void => {
      const wicker = k.tex('raw_plank_wall', { scale: 0.9 }, [0.95, 0.75, 0.6]); k.shadow = false; k.solid = hit ? 'wood' : null; wicker.box(0, T / 2, 0, B, T, D, { bevel: 0.08, skip: '+y' }); k.hit(null, () => { k.matte('#2a1a10', 0).box(0, T - 0.12, 0, B - 0.16, 0.02, D - 0.16); k.matte('#4a2c17', 0); for (const s of [-1, 1]) { k.box(0, T, s * D / 2, B + 0.12, 0.13, 0.13, { bevel: 0.05 }); k.box(s * B / 2, T, 0, 0.13, 0.13, D + 0.12, { bevel: 0.05 }); } });
      if (lying) return; k.hit(null, () => {
        k.range = [0, 160]; k.metal('#8d9296', 0.1); for (const x of [-1, 1]) for (const z of [-1, 1]) { k.cyl([x * B * 0.46, T, z * D * 0.46], [x * 0.5, 2.7, z * 0.42], 0.035, 0.03, 6); k.matte('#3a332c', 0).cyl([x * 0.5, 2.7, z * 0.42], [x * R * 0.12, mouth, z * R * 0.12], 0.016, 0.016, 4); k.cyl([x * 0.4, 2.7, z * 0.5], [x * R * 0.05, mouth, z * R * 0.16], 0.014, 0.014, 4); k.metal('#8d9296', 0.1); }
        k.box(0, 2.72, 0, 1.1, 0.07, 0.07); for (const s of [-1, 1]) k.cyl([s * 0.22, 2.62, 0], [s * 0.22, 2.95, 0], 0.13, 0.15, 12, { caps: true });
        // The travellers
        const n = big ? 9 : 4, coats = ['#7a2f2a', '#27405e', '#c7b48e', '#3e4a3a', '#8a5a2a', '#5a2f4a', '#d8d2c4', '#22252b', '#b8642c']; for (let i = 0; i < n; i++) { const x = (((i % 5) + 0.5) / Math.min(5, n) - 0.5) * (B - 0.5), z = (i >= 5 ? 1 : n > 5 ? -1 : (i % 2) * 2 - 1) * (D / 2 - 0.26), h = 1.52 + 0.14 * k.rnd(); k.matte(coats[(i + Math.round(phase)) % 9]!, 0.0).cyl([x, 0.7, z], [x, h - 0.18, z], 0.2, 0.17, 8, { caps: true }); k.at(x, h - 0.16, z, () => { k.matte(['#c99a78', '#b98663', '#d6ab8b'][i % 3]!, 0).lathe([[0, 0], [0.08, 0.03], [0.1, 0.12], [0.08, 0.22], [0, 0.26]], 8); }); }
        k.range = undefined;
      });
      k.solid = null; if (lit) { k.use(custom(k.ctx, 'cappa flame', () => new THREE.MeshStandardMaterial({ color: '#000000', emissive: '#ff9238', emissiveIntensity: 16, roughness: 1 }))); for (const s of [-1, 1]) k.at(s * 0.22, 2.95, 0, () => { k.lathe([[0.03, 0], [0.13, 0.3], [0.17, 0.9], [0.1, 1.9], [0.01, 2.7]], 8); }); }
    };
    if (lying) k.at(0, B * 0.3, 1.6, basket, 90, 0, 90); else basket();
  },
});

export const PREFABS: PrefabDef[] = [rock, blocks, far, dovecote, house, walls, terrace, balloon];
registerPrefabs(PREFABS);
