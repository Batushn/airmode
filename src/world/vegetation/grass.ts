// Grass, flowers, weeds, crops and reeds around the camera. The CPU only decides which cells of the ground are visible; where a tuft stands,
// what it is and how it moves is worked out in the vertex shader from the live textures of the terrain. Edits of the ground show at once.
import * as THREE from 'three';
import type { GraphicsSettings, TerrainDef, TerrainLayer } from '../../core/types';
import { TERRAIN_HEIGHT, type TerrainUniforms } from '../terrain/shader';
import { useRenderer } from './bake';
import { COLS, COVERS, COVER_ROWS, FLOOR, KIND_COUNT, MIX_SLOTS, ROWS, SUN_BACK, clampDensity, coverAtlas, coverRow, guessCover, kindTable, mixTexture } from './cover';
import { LEAF_LIGHT, SMOOTH_TAP, extend, swap, GRAIN } from './foliage';
import { Rng } from './rand';

/** What the grass needs from the terrain; Terrain fits. */
export interface GrassGround {
  readonly size: number;
  readonly uniforms: TerrainUniforms;
  readonly def: { layers: TerrainLayer[] };
  height(x: number, z: number): number;
  grassDensity(x: number, z: number): number;
}
export interface GrassEngine {
  readonly renderer: THREE.WebGLRenderer;
  readonly settings: GraphicsSettings;
  readonly materials: { patch<T extends THREE.Material>(m: T, o?: { wind?: boolean }): T };
  readonly camera?: THREE.Camera;
  readonly beforeDraw?: Set<(eyes: readonly THREE.PerspectiveCamera[]) => void>;
}
/** Rectangle on the ground where nothing grows: floors, foundations, parked containers. */
export interface GrassGap { x: number; z: number; hx: number; hz: number; /** radians around +Y */ yaw?: number }

/** `cards` upright pictures per tuft plus one that lies on the ground. `blades` rings draw single blades of real geometry instead. */
interface Ring { cell: number; from: number; to: number; tufts: number; cards: number; segments: number; wide: number; tall: number; blades?: boolean }
const RINGS: Record<GraphicsSettings['quality'], Ring[]> = {
  low: [
    { cell: 4, from: 0, to: 9, tufts: 8, cards: 2, segments: 1, wide: 1.25, tall: 1 },
    { cell: 12, from: 9, to: 42, tufts: 2.3, cards: 1, segments: 1, wide: 2.2, tall: 1.1 },
  ],
  medium: [
    { cell: 1, from: 0, to: 2.2, tufts: 210, cards: 1, segments: 4, wide: 1.15, tall: 1, blades: true },
    { cell: 3, from: 0, to: 8, tufts: 12, cards: 3, segments: 1, wide: 1.05, tall: 1 },
    { cell: 8, from: 8, to: 27, tufts: 6, cards: 2, segments: 1, wide: 1.6, tall: 1.04 },
    { cell: 24, from: 27, to: 72, tufts: 1.7, cards: 1, segments: 1, wide: 2.8, tall: 1.12 },
  ],
  high: [
    { cell: 1, from: 0, to: 2.6, tufts: 330, cards: 1, segments: 4, wide: 1, tall: 1, blades: true },
    { cell: 3, from: 0, to: 9, tufts: 16, cards: 3, segments: 2, wide: 1, tall: 1 },
    { cell: 8, from: 9, to: 30, tufts: 8, cards: 2, segments: 1, wide: 1.45, tall: 1.03 },
    { cell: 24, from: 30, to: 90, tufts: 2.2, cards: 1, segments: 1, wide: 2.6, tall: 1.1 },
  ],
  ultra: [
    { cell: 1, from: 0, to: 3.8, tufts: 420, cards: 1, segments: 6, wide: 1, tall: 1, blades: true },
    { cell: 3, from: 0, to: 12, tufts: 20, cards: 4, segments: 2, wide: 1, tall: 1 },
    { cell: 8, from: 12, to: 40, tufts: 10, cards: 2, segments: 1, wide: 1.4, tall: 1.02 },
    { cell: 24, from: 40, to: 130, tufts: 2.8, cards: 2, segments: 1, wide: 2.4, tall: 1.08 },
  ],
};
const ATLAS_CELL = { low: 192, medium: 256, high: 256, ultra: 384 } as const;

const VERTEX_PARS = /* glsl */ `
#ifdef GRASS_BLADES
  #define SIDE_BEND 1.3
  #define SIDE_PHASE 0.0
#else
  #define SIDE_PHASE 2.0
  #define SIDE_BEND 0.35
#endif
attribute vec4 aTuft; attribute vec4 aCard; attribute vec2 aCell;
uniform vec4 terGeo; uniform vec4 terWide; uniform vec4 terLod;
uniform highp sampler2D terH; uniform highp sampler2D terHO; uniform sampler2D terF; uniform highp sampler2DArray terS; uniform highp sampler2DArray terSO;
uniform vec3 terTint[6]; uniform vec4 terAvg[6]; uniform vec4 terLay[6];
uniform vec4 grLayer[6]; // density, first row of the mix table, height factor, row distance or -patchiness
uniform vec4 grKindA[${KIND_COUNT}]; uniform vec4 grKindB[${KIND_COUNT}];
uniform vec4 grRing; // from, to, cell, -
uniform vec4 grLook; // height of the map, dryness, width factor, height factor
uniform vec4 grTint; // colour of the map, weight
uniform vec4 grWash[2]; // position and strength of the rotor wash, its radius and time
uniform sampler2D grMix; uniform sampler2D grGap;
uniform sampler2D map;
varying vec4 vGrass; // height in the tuft, light of the ground, random, share of the light that passes
varying vec3 vGrassTint; varying vec3 vGrassSoil;
varying float vGrassBack;
float grHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
${TERRAIN_HEIGHT}
// The same surface as the terrain mesh: two triangles per sample, and beyond the square the scenery
float grGround(vec2 xz, float od) {
  vec2 l = (xz + terGeo.w) / terGeo.x;
  if (od > 0.0) return terWideH(xz) + terEdgeOffset(l);
  float m = terGeo.z - 1.0;
  vec2 b = min(floor(l), vec2(m - 1.0)); vec2 t = l - b; ivec2 i = ivec2(b);
  float a = texelFetch(terH, i, 0).r, d = texelFetch(terH, i + ivec2(1, 1), 0).r;
  float h = t.x >= t.y
    ? a + t.x * (texelFetch(terH, i + ivec2(1, 0), 0).r - a) + t.y * (d - texelFetch(terH, i + ivec2(1, 0), 0).r)
    : a + t.y * (texelFetch(terH, i + ivec2(0, 1), 0).r - a) + t.x * (d - texelFetch(terH, i + ivec2(0, 1), 0).r);
  return h;
}
`;

const VERTEX = /* glsl */ `
vec4 mvPosition = vec4(0.0, 0.0, 1.0, 1.0);
gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
vGrass = vec4(0.0); vGrassTint = vec3(0.0); vGrassSoil = vec3(0.0); vGrassBack = 0.0;
do {
  float cellHash = grHash(aCell * 0.37 + 11.0);
  vec2 q = aTuft.xy - 0.5;
  // eight ways to lay the same patch
  float turn = floor(cellHash * 8.0);
  if (mod(turn, 2.0) > 0.5) q.x = -q.x;
  if (mod(floor(turn * 0.5), 2.0) > 0.5) q.y = -q.y;
  if (turn > 3.5) q = q.yx;
  vec2 xz = aCell + (q + 0.5) * grRing.z;
  // most of a big cell lies outside the ring, and everything below costs texture reads
  if (distance(xz, cameraPosition.xz) * 0.9 > grRing.y) break;
  float r1 = fract(aTuft.z + cellHash * 7.13), r2 = fract(aTuft.w + cellHash * 3.71);

  float od = length(max(abs(xz) - terGeo.w, 0.0));
  float wide = smoothstep(0.0, terWide.z, od);
  vec2 uv = xz / terGeo.y + 0.5, muv = 1.0 - abs(mod(uv, 2.0) - 1.0);
  vec4 s0 = textureLod(terS, vec3(muv, 0.0), 0.0), s1 = textureLod(terS, vec3(muv, 1.0), 0.0);
  if (wide > 0.0) {
    vec2 g = 1.0 - abs(mod(xz / terWide.x + 0.5, 2.0) - 1.0);
    s0 = mix(s0, textureLod(terSO, vec3(g, 0.0), 0.0), wide); s1 = mix(s1, textureLod(terSO, vec3(g, 1.0), 0.0), wide);
    vec4 cover = textureLod(terSO, vec3(g, 2.0), 0.0) * wide;
    // woods, fields of the farmers and streets of the towns
    if (max(cover.r, max(cover.g, cover.b)) > 0.25) break;
  }
  float w[6]; w[0] = s0.x; w[1] = s0.y; w[2] = s0.z; w[3] = s0.w; w[4] = s1.x; w[5] = s1.y;
  float all = 0.0; int layer = -1; vec3 ground = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    ground += w[i] * terAvg[i].rgb * terTint[i];
    all += w[i] * grLayer[i].x;
    if (layer < 0 && r1 < all) layer = i;
  }
  if (layer < 0) break;
  vec4 lay = grLayer[layer];
  // tufts that stand alone keep their shape, only a closed meadow may be made of wide pictures
  float broad = mix(grLook.z, min(grLook.z, 1.12), clamp(-lay.w * 2.0, 0.0, 1.0));
  float row = lay.y, tall = lay.z;
  if (lay.w > 0.0) xz.x = (floor(xz.x / lay.w) + 0.5 + (r2 - 0.5) * 0.14) * lay.w;
  if (textureLod(grGap, uv, 0.0).r > 0.5) break;

  float h0 = grGround(xz, od);
  vec4 f = textureLod(terF, muv * ((terGeo.z - 1.0) / terGeo.z) + 0.5 / terGeo.z, 0.0);
  vec2 slope = f.xy;
  if (od > 0.0) slope = vec2(grGround(xz + vec2(1.0, 0.0), od) - h0, grGround(xz + vec2(0.0, 1.0), od) - h0);
  if (r2 < smoothstep(0.62, 1.05, length(slope))) break;
  vec4 n1 = textureLod(amNoise, xz / 61.0, 0.0), n2 = textureLod(amNoise, xz / 9.7, 0.0), n3 = textureLod(amNoise, xz.yx / 430.0, 0.0);
  if (lay.w < 0.0 && fract(r1 * 53.7 + r2 * 29.3) > mix(1.0, smoothstep(0.4, 0.64, n2.r * 0.55 + n1.g * 0.45), -lay.w)) break;
  float level = terLod.w;
  if (level > -1e5) {
    // the shore belongs to the reeds, deeper water to nobody
    float over = h0 - level;
    if (over < 0.22 && over > -0.55 && n1.b + 0.35 * n2.r > 0.68) { row = ${(coverRow('reeds') * 2).toFixed(1)}; tall = 1.0; if (r2 > 0.55) break; }
    else if (over < 0.04) break;
  }
  if (row == ${(coverRow('meadow') * 2).toFixed(1)} && fract(r2 * 5.7 + n2.g * 0.6) < grLook.y * (0.6 + 0.8 * n1.g)) row = ${(coverRow('dry') * 2).toFixed(1)};
  if (n1.r * 0.65 + n2.b * 0.35 > 0.585) row += 1.0;
  float kindF = floor(texelFetch(grMix, ivec2(int(fract(r2 * 13.7 + r1 * 3.1) * ${MIX_SLOTS.toFixed(1)}), int(row)), 0).r * 255.0 + 0.5);
  int kind = int(kindF);
  vec4 A = grKindA[kind], B = grKindB[kind];

  #ifdef GRASS_BLADES
    if (fract(r1 * 31.7 + r2 * 7.3) > B.y) break;
  #endif
  vec3 base = vec3(xz.x, h0, xz.y);
  float dist = distance(base, cameraPosition) * (1.0 + (r2 - 0.5) * 0.18);
  float band = max(grRing.y * (grRing.y > 55.0 ? 0.5 : 0.24), 1.2);
  float show = (grRing.x > 0.0 ? smoothstep(grRing.x * 0.76, grRing.x, dist) : 1.0) * (1.0 - smoothstep(grRing.y - band, grRing.y, dist));
  #ifndef GRASS_BLADES
    // pictures dissolve in front of the lens, where single blades take over
    if (grRing.x == 0.0) show *= smoothstep(0.3, 0.95, dist);
  #endif
  if (show < 0.03) break;

  float grow = mix(1.0, grLook.x / 0.27, B.x) * mix(1.0, tall, B.x);
  float size = mix(0.72, 1.28, fract(r2 * 7.9)) * mix(1.0, 0.62 + 0.76 * n2.r, B.x);
  float H = A.y * grow * size * grLook.w * show;
  float W = A.x * mix(1.0, sqrt(grow), 0.8) * mix(1.0, size, 0.5) * broad * min(1.0, show * 1.6);
  float v = aCard.y, u = aCard.x;
  float az = (r2 * 1.7 + r1) * 6.2832 + aCard.z * 6.2832;
  float tilt = (aCard.w - 0.35) * 0.62, off = (aCard.w - 0.5) * 0.24;
  bool lies = aCard.w < -0.5;
  bool sun = kind == ${SUN_BACK - 2};
  if (lies) {
    if (B.z < 0.5) break;
    kindF = ${FLOOR.toFixed(1)} + B.z - 1.0;
  } else if (sun) {
    // one picture from the front, one from the side; all of them look towards the morning sun
    if (aCard.z > 0.4) break;
    az = 1.35 + (r2 - 0.5) * 0.5 + (aCard.z > 0.01 ? 1.5708 : 0.0); tilt = 0.03; off = 0.0;
    W = A.x * size * show;
    bool flank = aCard.z > 0.01;
    if (grRing.w > 0.5 && abs(dot(normalize(cameraPosition.xz - base.xz), vec2(-sin(az), cos(az)))) < 0.6) { az += 1.5708; flank = true; } // a single picture shows the better side
    if (flank) kindF += 1.0;
  } else if (B.w > 0.0) {
    float ci = aCard.z < 0.01 ? 0.0 : aCard.z < 0.3 ? 1.0 : aCard.z < 0.7 ? 2.0 : 3.0;
    az = (r2 * 1.7 + r1) * 6.2832 + ci * ${((Math.PI * 2) / 3).toFixed(4)}; tilt = B.w * (0.75 + 0.5 * aCard.w) * (grRing.w > 0.5 ? 0.3 : 1.0); off = 0.03; // one picture alone stands up
  } else if (A.z < 0.01) { tilt *= 0.25; off *= 1.7; }
  vec3 side = vec3(cos(az), 0.0, sin(az)), face = vec3(-side.z, 0.0, side.x);
  // cards never show their edge to the lens in the distance
  vec3 toCam = normalize(cameraPosition - base);
  #ifdef GRASS_BLADES
    W = mix(0.003, 0.0072, fract(r1 * 91.7)) * grLook.z * (0.7 + 0.3 * H / 0.3) * (1.0 - v * v * v) * mix(0.7, 1.0, smoothstep(0.0, 0.3, v));
    H *= mix(0.5, 1.05, fract(r2 * 41.3));
    tilt = (fract(r1 * 57.1) - 0.25) * 1.7;
    vec3 p = side * (u * W) + face * (tilt * H * v * v);
    p.y -= H * v * (1.0 - cos(tilt * v)) * 0.8;
  #else
    // seen from above the cards lie down, a crown of blades instead of a row of edges
    float over = smoothstep(0.42, 0.92, toCam.y);
    tilt = mix(tilt, B.w > 0.0 ? tilt * 1.25 : sun || A.z < 0.01 ? tilt * 2.5 : (aCard.w < 0.35 ? -1.0 : 1.0) * (0.75 + 0.5 * abs(aCard.w - 0.35)), over);
    vec3 p = side * (u * W) + face * (off * W + sin(tilt) * H * v);
    p.y -= H * v * (1.0 - cos(tilt));
    if (lies) {
      float span = A.x * mix(1.0, sqrt(grow), 0.8) * broad * show * 1.9;
      p = (side * u + face * (v - 0.5)) * span;
    }
  #endif

  float time = amCam.w, speed = length(amWind.xz);
  vec2 wd = speed > 0.01 ? amWind.xz / speed : vec2(1.0, 0.0);
  float wave = textureLod(amNoise, (xz - amWind.xz * time * 0.85) / 26.0, 0.0).r;
  float gust = textureLod(amNoise, (xz - amWind.xz * time * 0.7) / 9.0 + 0.3, 0.0).g;
  float lean = A.w * min(speed * (0.018 + 0.095 * wave * wave * (0.6 + amWind.w)) + speed * amWind.y * 0.05 * gust, 1.15);
  float shake = A.w * (0.012 + 0.012 * min(speed, 8.0) * gust) * sin(time * (5.0 + 3.0 * r1) + r2 * 40.0 + u * SIDE_PHASE);
  vec2 push = wd * lean + vec2(-wd.y, wd.x) * shake * 2.0;
  // rotor wash: a ring of air that runs outwards along the ground
  if (grWash[0].w > 0.0) {
    vec3 a = base - grWash[0].xyz;
    float high = max(-a.y, 0.0), R = grWash[1].x * (1.0 + high * 0.9), x = length(a.xz) / R;
    float blow = grWash[0].w * exp(-high * 0.75) * x * exp(1.0 - x) * (0.72 + 0.28 * sin(time * 31.0 + r1 * 50.0));
    push += normalize(a.xz + 1e-4) * blow * 1.5 * mix(A.w, 1.0, 0.5);
  }
  float amount = min(length(push), 1.35);
  if (amount > 1e-3 && !lies) {
    vec2 dir = push / length(push);
    float s = amount * v;
    // bends along an arc and keeps its length
    p.xz += dir * H * v * sin(s) * 0.85;
    p.y -= H * v * (1.0 - cos(s)) * 0.85;
  }
  if (lies) p = vec3(p.x + push.x * 0.02, (0.012 + 0.03 * r1) * min(grow, 1.5) + 0.0012 * dist, p.z + push.y * 0.02); else p.y += H * v - 0.012;
  p.y += dot(slope, p.xz);
  vec4 worldP = vec4(base + p, 1.0);
  mvPosition = viewMatrix * worldP;
  gl_Position = projectionMatrix * mvPosition;

  vec2 grid = vec2(${COLS.toFixed(1)}, ${ROWS.toFixed(1)});
  vec2 corner = vec2(mod(kindF, grid.x), floor(kindF / grid.x));
  float mirror = r1 > 0.5 || sun ? u : -u;
  vMapUv = (corner + vec2(0.5 + mirror * 0.985, 0.004 + v * 0.98)) / grid;
  if (sun && kindF < ${(SUN_BACK - 1.5).toFixed(1)}) vGrassBack = 2.0 / grid.x;

  // The mean of the picture is replaced by the colour of the ground below it, large blotches included, so that the meadow continues where the tufts end
  vec3 mean = max(textureLod(map, (corner + 0.5) / grid, log2(float(textureSize(map, 0).x) / grid.x)).rgb, vec3(0.004));
  float blot = (n1.r - 0.5) * 0.55 + (n3.g - 0.5) * 0.75;
  vec3 want = ground * (1.0 + blot * 0.42);
  want = mix(want, want * vec3(1.13, 1.0, 0.78), clamp((n3.r - 0.35) * 1.1 + (n1.b - 0.5) * 0.5, 0.0, 1.0) * 0.55);
  float far = smoothstep(18.0, 70.0, dist);
  want = mix(want * (1.16 - 0.14 * far), grTint.rgb, grTint.w);
  float lum = dot(want, vec3(0.2126, 0.7152, 0.0722));
  // earth between the blades is not the colour of the blades: too red a ground is pulled towards grass
  want = mix(want, vec3(0.86, 1.06, 0.44) * lum, 0.38 * smoothstep(0.95, 1.3, want.r / max(want.g, 1e-3)));
  float match = A.z * mix(0.8, 1.0, far);
  if (lies) match = max(match, 0.7);
  vGrassTint = mix(vec3(1.0), want / mean, match);
  float hue = fract(r1 * 17.3) - 0.5;
  vGrassTint *= vec3(1.0 + hue * 0.2, 1.0 + hue * 0.07, 1.0 - hue * 0.14) * (0.86 + 0.28 * fract(r2 * 23.1)) * (1.0 + 0.22 * (wave - 0.5) * lean);
  #ifdef GRASS_BLADES
    vGrassTint *= mean * vec3(0.8, 0.86, 0.78);
    vMapUv = vec2(u * 2.0, v);
  #endif
  // the lower edge of a picture takes the colour of the soil, a line of dark feet would give the cards away
  vGrassSoil = ground * 0.8;
  // what is open to the sky or far away has no dark roots
  float open = lies ? 0.0 : max(0.72 * smoothstep(0.16, 0.7, toCam.y), 0.8 * far);
  vGrass = vec4(lies ? 0.3 + 0.12 * r2 + 0.3 * far : v, mix(f.z, 1.0, wide), f.w, open);
  vec3 up = normalize(vec3(-slope.x, 1.0, -slope.y));
  vec3 nW = lies ? up : normalize(up + face * (dot(face, toCam) > 0.0 ? 0.32 : -0.32) + side * u * SIDE_BEND + vec3(push.x, 0.0, push.y) * 0.4 * v);
  vNormal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
} while (false);
`;

function patchGeometry(ring: Ring, density: number): THREE.InstancedBufferGeometry {
  const rng = new Rng(71 + ring.cell);
  const count = Math.max(1, Math.min(3200, Math.round(ring.tufts * density * ring.cell * ring.cell)));
  const flat = ring.blades ? 0 : 1;
  const per = ring.cards * (ring.segments + 1) * 2 + flat * 4;
  const tuft = new Float32Array(count * per * 4), card = new Float32Array(count * per * 4);
  const index = new Uint32Array(count * (ring.cards * ring.segments + flat) * 6);
  // a jittered grid covers more evenly than pure chance
  const side = Math.ceil(Math.sqrt(count));
  const spots = Array.from({ length: side * side }, (_, i) => i);
  for (let i = spots.length - 1; i > 0; i--) { const j = rng.int(i + 1); [spots[i], spots[j]] = [spots[j]!, spots[i]!]; }
  let v = 0, k = 0;
  for (let i = 0; i < count; i++) {
    const x = ((spots[i]! % side) + rng.range(0.05, 0.95)) / side, z = (Math.floor(spots[i]! / side) + rng.range(0.05, 0.95)) / side;
    const r1 = rng.next(), r2 = rng.next();
    if (flat) {
      for (const s of [0, 1]) for (const u of [-0.5, 0.5]) { tuft.set([x, z, r1, r2], v * 4); card.set([u, s, 0, -1], v * 4); v++; }
      index.set([v - 4, v - 3, v - 1, v - 4, v - 1, v - 2], k); k += 6;
    }
    for (let c = 0; c < ring.cards; c++) {
      const angle = (c * 0.5) / Math.max(1, Math.ceil(ring.cards / 2)) + (c >= 2 ? 0.125 : 0), lean = rng.next();
      const start = v;
      for (let s = 0; s <= ring.segments; s++) for (const u of [-0.5, 0.5]) {
        tuft.set([x, z, r1, r2], v * 4);
        card.set([u, s / ring.segments, c === 0 ? 0 : c === 1 ? 0.25 : angle, lean], v * 4);
        v++;
      }
      for (let s = 0; s < ring.segments; s++) { const b = start + s * 2; index.set([b, b + 1, b + 3, b, b + 3, b + 2], k); k += 6; }
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v * 3), 3));
  // three.js switches to flat shading without this attribute
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(v * 4), 4, true));
  g.setAttribute('aTuft', new THREE.BufferAttribute(tuft, 4));
  g.setAttribute('aCard', new THREE.BufferAttribute(card, 4));
  g.setIndex(new THREE.BufferAttribute(v > 65535 ? index : new Uint16Array(index), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  return g;
}

/** Cells around the camera, stored in a ring buffer: a cell is only looked at again when it comes into reach. */
class Cells {
  readonly n: number;
  private readonly ix: Int32Array;
  private readonly iz: Int32Array;
  private readonly lo: Float32Array;
  private readonly hi: Float32Array;
  private readonly full: Uint8Array;
  private readonly order: Uint16Array;
  private readonly near: Float32Array;
  /** Bit per view that sees a cell. */
  private readonly seen: Uint8Array;
  private scan = 0;
  /** One mesh per view of the lens, they share everything except the list of cells. */
  readonly meshes: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>[] = [];
  private readonly at: THREE.InstancedBufferAttribute[] = [];
  private readonly counts = [0, 0];
  private second: THREE.Camera | null = null;

  constructor(readonly ring: Ring, geometry: THREE.InstancedBufferGeometry, material: THREE.Material, private readonly ground: GrassGround) {
    const m = Math.ceil(ring.to / ring.cell) + 1;
    this.n = 2 * m + 1;
    const c = this.n * this.n;
    this.ix = new Int32Array(c).fill(1 << 30); this.iz = new Int32Array(c);
    this.lo = new Float32Array(c); this.hi = new Float32Array(c); this.full = new Uint8Array(c);
    this.order = new Uint16Array(c); this.near = new Float32Array(c); this.seen = new Uint8Array(c);
    for (const v of [0, 1]) {
      const g = v ? new THREE.InstancedBufferGeometry() : geometry;
      if (v) { for (const [name, a] of Object.entries(geometry.attributes)) if (name !== 'aCell') g.setAttribute(name, a); g.setIndex(geometry.index); g.boundingSphere = geometry.boundingSphere; }
      const at = new THREE.InstancedBufferAttribute(new Float32Array(c * 2), 2);
      at.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aCell', at);
      g.instanceCount = 0;
      const mesh = new THREE.Mesh(g, material);
      mesh.name = `grass ${ring.from.toFixed(0)}-${ring.to.toFixed(0)} m${v ? ' side' : ''}`;
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.receiveShadow = true;
      mesh.visible = false;
      mesh.raycast = () => undefined;
      // A camera that is not the second view (a reflection) draws the first list.
      mesh.onBeforeRender = (_r, _s, camera) => { g.instanceCount = (camera === this.second) === (v === 1) ? this.counts[v]! : 0; };
      this.at.push(at);
      this.meshes.push(mesh);
    }
  }

  private look(i: number): void {
    const { cell } = this.ring, g = this.ground, x = this.ix[i]! * cell, z = this.iz[i]! * cell;
    const half = g.size / 2 + 90;
    if (x > half || z > half || x + cell < -half || z + cell < -half) { this.full[i] = 0; return; }
    let any = 0, lo = 1e9, hi = -1e9;
    const k = cell > 10 ? 6 : 3, inside = g.size / 2 - 0.5;
    for (let b = 0; b <= k; b++) for (let a = 0; a <= k; a++) {
      const px = x + (a / k) * cell, pz = z + (b / k) * cell;
      if (!any && g.grassDensity(Math.min(inside, Math.max(-inside, px)), Math.min(inside, Math.max(-inside, pz))) > 0.004) any = 1;
      if (a % 3 === 0 && b % 3 === 0) { const h = g.height(px, pz); if (h < lo) lo = h; if (h > hi) hi = h; }
    }
    const margin = 0.3 + (hi - lo) * 0.25;
    this.lo[i] = lo - margin; this.hi[i] = hi + margin + 1.9;
    this.full[i] = any;
  }
  /** Everything has to be looked at again. */
  reset(): void { this.ix.fill(1 << 30); }

  /** `eyes` and `frusta` of the one or two views that draw the picture. */
  update(eye: THREE.Vector3, eyes: readonly THREE.Camera[], frusta: readonly THREE.Frustum[]): void {
    const { n, order, near, seen, counts } = this, { cell, from, to } = this.ring, views = Math.min(2, eyes.length);
    const m = (n - 1) / 2, cx = Math.floor(eye.x / cell), cz = Math.floor(eye.z / cell);
    let count = 0;
    for (let dz = -m; dz <= m; dz++) for (let dx = -m; dx <= m; dx++) {
      const ix = cx + dx, iz = cz + dz, i = (((iz % n) + n) % n) * n + (((ix % n) + n) % n);
      if (this.ix[i] !== ix || this.iz[i] !== iz) { this.ix[i] = ix; this.iz[i] = iz; this.look(i); }
      if (!this.full[i]) continue;
      const x = ix * cell, z = iz * cell;
      BOX.min.set(x - 0.6, this.lo[i]!, z - 0.6); BOX.max.set(x + cell + 0.6, this.hi[i]!, z + cell + 0.6);
      const d = BOX.distanceToPoint(eye);
      if (d > to * 1.1) continue;
      if (from > 0) {
        // the far corner still lies inside the next finer ring
        const fx = Math.max(eye.x - x, x + cell - eye.x), fz = Math.max(eye.z - z, z + cell - eye.z), fy = Math.max(Math.abs(eye.y - this.lo[i]!), Math.abs(eye.y - this.hi[i]!));
        if (fx * fx + fy * fy + fz * fz < (from * 0.69) ** 2) continue;
      }
      let bits = 0;
      for (let v = 0; v < views; v++) if (frusta[v]!.intersectsBox(BOX)) bits |= 1 << v;
      if (!bits) continue;
      // near cells first, they hide the others
      let j = count++;
      for (; j > 0 && near[order[j - 1]!]! > d; j--) order[j] = order[j - 1]!;
      order[j] = i; near[i] = d; seen[i] = bits;
    }
    this.second = eyes[1] ?? null;
    for (let v = 0; v < 2; v++) {
      const at = this.at[v]!, a = at.array as Float32Array;
      let k = 0;
      if (v < views) for (let j = 0; j < count; j++) { const i = order[j]!; if (seen[i]! & (1 << v)) { a[k * 2] = this.ix[i]! * cell; a[k * 2 + 1] = this.iz[i]! * cell; k++; } }
      counts[v] = k;
      at.clearUpdateRanges();
      if (k) { at.addUpdateRange(0, k * 2); at.needsUpdate = true; }
      this.meshes[v]!.geometry.instanceCount = k;
      this.meshes[v]!.visible = k > 0;
    }
    // edits of the ground reach every cell within a second or two
    for (let k = 0; k < 6; k++) { this.scan = (this.scan + 1) % (n * n); if (this.ix[this.scan] !== 1 << 30) this.look(this.scan); }
  }
  get cells(): number { return this.counts[0]! + this.counts[1]!; }
  get triangles(): number { return ((this.meshes[0]!.geometry.index?.count ?? 0) / 3) * this.cells; }
}
const BOX = new THREE.Box3();
const PV = new THREE.Matrix4();
const NO_GAP = new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
NO_GAP.needsUpdate = true;

export class Grass {
  readonly root = new THREE.Group();
  private rings: Cells[] = [];
  private readonly material: THREE.MeshStandardMaterial[] = [];
  private readonly frusta = [new THREE.Frustum(), new THREE.Frustum()];
  private readonly one: THREE.Camera[] = [];
  private readonly eye = new THREE.Vector3();
  private readonly mix = mixTexture();
  private gap: THREE.DataTexture = NO_GAP;
  private layers: TerrainLayer[] | null = null;
  private state = '';
  private maxCover = 1;
  private tall = false;
  private washOwn = false;
  private readonly shared = {
    grLayer: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
    grKindA: { value: kindTable().a }, grKindB: { value: kindTable().b },
    grTint: { value: new THREE.Vector4() },
    grWash: { value: [new THREE.Vector4(), new THREE.Vector4(0.4, 0, 0, 0)] },
    grMix: { value: this.mix as THREE.Texture }, grGap: { value: NO_GAP as THREE.Texture },
  };

  constructor(private readonly ground: GrassGround, public def: NonNullable<TerrainDef['grass']>, private readonly engine: GrassEngine) {
    this.root.name = 'grass';
    useRenderer(engine.renderer);
    this.configure();
    engine.beforeDraw?.add(this.cull);
  }

  /** Air pushed down by the rotors: position of the drone, strength 0 (off) .. 1 (full throttle of a 5 inch quad) and size of the rotor disc in metres. Without a call the camera is taken for a hovering drone. */
  setRotorWash(pos: THREE.Vector3 | null, strength: number, radius = 0.4): void {
    this.washOwn = true;
    this.wash(pos, strength, radius);
  }
  private wash(pos: THREE.Vector3 | null, strength: number, radius: number): void {
    const [a, b] = this.shared.grWash.value;
    if (pos) a!.set(pos.x, pos.y, pos.z, Math.min(1.5, Math.max(0, strength))); else a!.w = 0;
    b!.x = radius;
  }

  /** Areas without plants, replaces the previous list. */
  setGaps(list: readonly GrassGap[]): void {
    if (this.gap !== NO_GAP) { this.gap.dispose(); this.gap = NO_GAP; }
    if (list.length) {
      const size = this.ground.size, n = Math.min(2048, Math.max(256, Math.ceil(size / 0.3)));
      const data = new Uint8Array(n * n), k = n / size;
      for (const g of list) {
        const c = Math.cos(g.yaw ?? 0), s = Math.sin(g.yaw ?? 0);
        const ex = Math.abs(c) * g.hx + Math.abs(s) * g.hz, ez = Math.abs(s) * g.hx + Math.abs(c) * g.hz;
        const i0 = Math.max(0, Math.floor((g.x - ex + size / 2) * k)), i1 = Math.min(n - 1, Math.ceil((g.x + ex + size / 2) * k));
        const j0 = Math.max(0, Math.floor((g.z - ez + size / 2) * k)), j1 = Math.min(n - 1, Math.ceil((g.z + ez + size / 2) * k));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const dx = (i + 0.5) / k - size / 2 - g.x, dz = (j + 0.5) / k - size / 2 - g.z;
          if (Math.abs(dx * c - dz * s) <= g.hx && Math.abs(dx * s + dz * c) <= g.hz) data[j * n + i] = 255;
        }
      }
      this.gap = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.UnsignedByteType);
      this.gap.unpackAlignment = 1;
      this.gap.needsUpdate = true;
    }
    this.shared.grGap.value = this.gap;
  }

  /** New look without a new terrain. */
  setDef(def: NonNullable<TerrainDef['grass']>): void { this.def = def; this.state = ''; this.layers = null; }

  private configure(): void {
    const g = this.engine.settings, def = this.def;
    if (this.layers !== this.ground.def.layers) {
      this.layers = this.ground.def.layers;
      const list = this.layers.slice(0, 6).map((l) => ({ l, id: guessCover(l) }));
      this.tall = list.some(({ l, id }) => !!l.grass && (id === 'wheat' || id === 'reeds' || id === 'sunflowers'));
      this.maxCover = Math.max(0.05, ...list.map(({ l, id }) => (l.grass ? COVERS[id].density : 0)));
      for (let i = 0; i < 6; i++) {
        const e = list[i], v = this.shared.grLayer.value[i]!;
        if (!e?.l.grass) { v.set(0, 0, 1, 0); continue; }
        const c = COVERS[e.id];
        v.set((e.l.grass * c.density) / this.maxCover, coverRow(e.id) * 2, c.height, c.rows);
      }
      for (const r of this.rings) r.reset();
      this.state = '';
    }
    const far = Math.min(1.5, Math.max(0.6, g.view_distance));
    const density = clampDensity(def.density) * g.foliage * this.maxCover;
    const state = `${g.quality}|${far}|${density}|${def.height}|${def.dry}|${def.color}`;
    if (state === this.state) return;
    this.state = state;
    const tint = def.color ? new THREE.Color(def.color) : null;
    this.shared.grTint.value.set(tint?.r ?? 0, tint?.g ?? 0, tint?.b ?? 0, tint ? 0.7 : 0);
    this.clear();
    if (density < 0.02) return;
    const atlas = coverAtlas(ATLAS_CELL[g.quality]);
    // fewer, larger tufts when the density goes down keeps the ground covered
    const loose = Math.min(1.5, Math.max(1, 1 / Math.sqrt(Math.max(0.3, density / this.maxCover))));
    RINGS[g.quality].forEach((ring) => {
      if (ring.blades && def.height > 0.7) return;
      // tall plants need more joints to bend in a curve
      const r: Ring = { ...ring, from: ring.from * far, to: ring.to * far, segments: ring.segments > 1 && !ring.blades && this.tall ? 4 : ring.segments };
      const m = this.makeMaterial(atlas, r, new THREE.Vector4(def.height, def.dry ?? 0, r.wide * loose, r.tall));
      this.material.push(m);
      const cells = new Cells(r, patchGeometry(r, density), m, this.ground);
      this.rings.push(cells);
      this.root.add(...cells.meshes);
    });
  }

  private makeMaterial(atlas: THREE.WebGLRenderTarget, ring: Ring, look: THREE.Vector4): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ name: 'grass', map: atlas.textures[0]!, roughness: 0.62, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.36 });
    if (ring.blades) { m.alphaTest = 0; m.defines = { ...m.defines, GRASS_BLADES: 1 }; } else m.alphaToCoverage = true;
    const u = this.ground.uniforms;
    const uniforms: Record<string, THREE.IUniform> = {
      ...this.shared, grRing: { value: new THREE.Vector4(ring.from, ring.to, ring.cell, ring.cards === 1 ? 1 : 0) }, grLook: { value: look }, grData: { value: atlas.textures[1]! }, grAtlas: { value: new THREE.Vector2(atlas.width, atlas.height) },
      terGeo: u.terGeo, terWide: u.terWide, terLod: u.terLod, terH: u.terH, terHO: u.terHO, terEdge: u.terEdge, terF: u.terF, terS: u.terS, terSO: u.terSO, terTint: u.terTint, terAvg: u.terAvg, terLay: u.terLay,
    };
    extend(m, 'veg-grass', (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = swap(s.vertexShader, '#include <common>', `#include <common>\n${VERTEX_PARS}`);
      s.vertexShader = swap(s.vertexShader, '#include <project_vertex>', VERTEX);
      let f = s.fragmentShader;
      f = swap(f, '#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LEAF_LIGHT}`);
      f = swap(f, '#include <common>', '#include <common>\nvarying vec4 vGrass; varying vec3 vGrassTint; varying vec3 vGrassSoil; varying float vGrassBack; uniform sampler2D grData; uniform vec2 grAtlas;\n' + SMOOTH_TAP + GRAIN);
      f = swap(f, '#include <map_fragment>', /* glsl */ `
        #ifdef GRASS_BLADES
          float grAo = smoothstep(-0.05, 0.6, vGrass.x);
          // a crease along the middle and fine veins
          diffuseColor.rgb *= vGrassTint * mix(0.4, 1.0, grAo) * (0.88 + 0.16 * smoothstep(0.0, 0.35, abs(vMapUv.x)) + 0.05 * sin(vMapUv.x * 19.0)) * mix(vec3(1.0), vec3(1.12, 1.06, 0.8), smoothstep(0.6, 1.0, vMapUv.y));
          vec4 grT = vec4(1.0);
        #else
        vec2 grUv = vMapUv + (gl_FrontFacing ? vec2(0.0) : vec2(vGrassBack, 0.0));
        vec4 grT = smoothTap(map, grUv, grAtlas, LEAF_BIAS + 0.15);
        {
          vec2 x = dFdx(vMapUv) * grAtlas, y = dFdy(vMapUv) * grAtlas;
          float grLod = clamp(0.5 * log2(max(dot(x, x), dot(y, y))), 0.0, 5.0);
          #ifdef ALPHA_TO_COVERAGE
            grT.a *= 1.0 + max(grLod - 0.8, 0.0) * 0.42;
          #else
            // the grain decides, the fixed threshold behind it lets everything through
            float grFine = smoothstep(0.0, 1.2, grLod);
            grT.a = mix(grT.a, step(mix(0.36, grainCut(vMapUv * grAtlas, 0.3), grFine), grT.a), grFine);
          #endif
        }
        float grAo = mix(smoothstep(-0.06, 0.62, vGrass.x), 1.0, vGrass.w);
        // straw keeps its hue, only its brightness follows the ground
        vec3 grK = mix(vec3(dot(vGrassTint, vec3(0.3, 0.6, 0.1))), vGrassTint, smoothstep(-0.12, 0.12, (grT.g - grT.r) / max(grT.g, 1e-3)));
        diffuseColor.rgb = mix(vGrassSoil, grT.rgb * grK * mix(0.46, 1.0, grAo), smoothstep(0.0, 0.16, vGrass.x));
        #endif
        diffuseColor.a *= grT.a;`);
      f = swap(f, '#include <normal_fragment_begin>', /* glsl */ `
        float faceDirection = 1.0;
        #ifdef GRASS_BLADES
          vec4 grD = vec4(0.5, 0.5, 1.0, 0.9);
          vec3 normal = normalize(vNormal);
        #else
          vec4 grD = texture2D(grData, grUv);
          vec3 normal = normalize(normalize(vNormal) + vec3(grD.xy * 2.0 - 1.0, 0.0) * 0.45);
        #endif
        vec3 nonPerturbedNormal = normalize(vNormal);
        leafSun = mix(0.34, 1.0, grAo) * vGrass.y;
        leafThrough = diffuseColor.rgb * vec3(1.25, 1.32, 0.62) * (grD.a * (1.0 - 0.4 * vGrass.w));`);
      f = swap(f, '#include <aomap_fragment>', /* glsl */ `#include <aomap_fragment>
        {
          float ao = mix(0.3, 1.0, grAo) * vGrass.z;
          reflectedLight.indirectDiffuse *= ao;
          reflectedLight.indirectSpecular *= ao * ao * 0.35;
          reflectedLight.directSpecular *= 0.45 * grAo;
        }`);
      s.fragmentShader = f;
    });
    // wind: true only asks for the noise texture in the vertex shader, the movement is ours
    return this.engine.materials.patch(m, { wind: true });
  }

  update(dt: number, t: number, camera: THREE.Camera): void {
    void dt; void t;
    this.configure();
    camera.updateMatrixWorld();
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    if (!this.washOwn) this.wash(this.eye, 0.5, 0.4);
    // The picture itself is culled when it is drawn, see Engine.beforeDraw
    if (camera !== this.engine.camera || !this.engine.beforeDraw) { this.one[0] = camera; this.cull(this.one); }
  }
  private readonly cull = (eyes: readonly THREE.Camera[]): void => {
    for (let v = 0; v < eyes.length && v < 2; v++) {
      const c = eyes[v]!;
      PV.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
      this.frusta[v]!.setFromProjectionMatrix(PV, c.coordinateSystem, (c as THREE.Camera & { reversedDepth?: boolean }).reversedDepth === true);
    }
    for (const r of this.rings) r.update(this.eye, eyes, this.frusta);
  };

  /** Tufts and triangles of the last frame. */
  get stats(): { cells: number; triangles: number } {
    let cells = 0, triangles = 0;
    for (const r of this.rings) { cells += r.cells; triangles += r.triangles; }
    return { cells, triangles };
  }

  private clear(): void {
    for (const r of this.rings) for (const m of r.meshes) { m.removeFromParent(); m.geometry.dispose(); }
    for (const m of this.material) m.dispose();
    this.rings = []; this.material.length = 0;
  }
  dispose(): void {
    this.engine.beforeDraw?.delete(this.cull);
    this.clear();
    this.mix.dispose();
    if (this.gap !== NO_GAP) this.gap.dispose();
    this.root.removeFromParent();
  }
}

/** For tests: number of rows the shader may read. */
export const GRASS_ROWS = COVER_ROWS;
