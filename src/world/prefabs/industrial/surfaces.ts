// Materials the industrial kit makes itself. Painted steel is one shader for every colour: the vertex colour is the paint and its alpha the
// amount of wear, so a red crane, a rusty rail and a galvanised handrail are one material and one draw call.
import * as THREE from 'three';
import type { MaterialOpts, PrefabContext } from '../../../core/types';
import { ATLAS, CELLS, drawAtlas, drawGlass, drawGrating, drawMesh, drawPuddle, drawSolar, field, mulberry, type Cell } from './atlas';

export { ATLAS, CELLS, type Cell };

export interface Surfaces {
  steel: THREE.Material; galv: THREE.Material; matte: THREE.Material;
  /** Painted steel with the folds of a container wall in the shader: pitch 278 mm along u, 36 mm deep. */
  ribbed: THREE.Material;
  decals: THREE.Material; glass: THREE.Material; puddle: THREE.Material;
  mesh: THREE.Material; grating: THREE.Material; net: THREE.Material; solar: THREE.Material;
  /** Lamp glass by colour, HDR emissive. */
  lamp(color: string, power: number): THREE.Material;
}

/** Pixels of the wear pattern per side; one repeat covers WEAR_M metres. */
const N = 512;
const WEAR_M = 2.4;

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
/** Tileable value noise, bilinear with smoothstep, added to `out`. */
function octave(out: Float32Array, fx: number, fy: number, amp: number, r: () => number): void {
  const g = Float32Array.from({ length: fx * fy }, () => r());
  const ix = new Int32Array(N), jx = new Int32Array(N), wx = new Float32Array(N);
  for (let i = 0; i < N; i++) { const x = (i / N) * fx, k = Math.floor(x), f = x - k; ix[i] = k; jx[i] = (k + 1) % fx; wx[i] = f * f * (3 - 2 * f); }
  for (let j = 0, o = 0; j < N; j++) {
    const y = (j / N) * fy, k = Math.floor(y);
    let f = y - k; f = f * f * (3 - 2 * f);
    const a = k * fx, b = ((k + 1) % fy) * fx;
    for (let i = 0; i < N; i++, o++) { const w = wx[i], p = ix[i], q = jx[i]; out[o] += amp * ((g[a + p] * (1 - w) + g[a + q] * w) * (1 - f) + (g[b + p] * (1 - w) + g[b + q] * w) * f); }
  }
}
/** Rank transform: afterwards a threshold t covers exactly the share t of the surface. */
function equalize(a: Float32Array): Uint8Array {
  let lo = Infinity, hi = -Infinity;
  for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const bins = 4096, h = new Uint32Array(bins), k = (bins - 1) / (hi - lo || 1);
  for (const v of a) h[Math.floor((v - lo) * k)]++;
  let sum = 0;
  const rank = new Uint8Array(bins), out = new Uint8Array(a.length);
  for (let i = 0; i < bins; i++) { sum += h[i]; rank[i] = (sum / a.length) * 255; }
  for (let i = 0; i < a.length; i++) out[i] = rank[Math.floor((a[i] - lo) * k)];
  return out;
}

function wearTextures(): { map: THREE.DataTexture; normal: THREE.DataTexture } {
  const r = mulberry(99);
  const chip = new Float32Array(N * N), fine = new Float32Array(N * N), run = new Float32Array(N * N), cloud = new Float32Array(N * N);
  for (const [f, a] of [[5, 1], [11, 0.8], [23, 0.62], [47, 0.5], [97, 0.42], [201, 0.3]]) octave(chip, f, f, a, r);
  for (const [f, a] of [[31, 0.5], [83, 0.8], [190, 1]]) octave(fine, f, f, a, r);
  for (const [f, g, a] of [[17, 2, 1], [41, 3, 0.9], [101, 4, 0.7]]) octave(run, f, g, a, r);
  for (const [f, a] of [[3, 1], [7, 0.7], [15, 0.4]]) octave(cloud, f, f, a, r);
  // Ridges in the chip pattern turn round blobs into flakes with sharp ends
  for (let i = 0; i < chip.length; i++) chip[i] += Math.abs(fine[i] - 1.15) * 0.35;
  const c = [chip, fine, run, cloud].map(equalize);
  const px = new Uint8Array(N * N * 4), nm = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) for (let k = 0; k < 4; k++) px[i * 4 + k] = c[k][i];
  // The shader uses these pits where there is rust; paint is smooth sheet metal
  const hgt = new Float32Array(N * N);
  for (let i = 0; i < hgt.length; i++) hgt[i] = clamp01((200 - c[0][i]) / 90) * (c[1][i] / 255 - 0.4) * 2.24 + c[3][i] * 0.0011;
  for (let y = 0; y < N; y++) {
    const up = ((y + N - 1) % N) * N, dn = ((y + 1) % N) * N, at = y * N;
    for (let x = 0; x < N; x++) {
      const dx = hgt[at + ((x + N - 1) % N)] - hgt[at + ((x + 1) % N)], dy = hgt[up + x] - hgt[dn + x], l = 0.5 / Math.sqrt(dx * dx + dy * dy + 1), o = (at + x) * 4;
      nm[o] = (dx * l + 0.5) * 255; nm[o + 1] = (dy * l + 0.5) * 255; nm[o + 2] = (l + 0.5) * 255; nm[o + 3] = 255;
    }
  }
  const make = (d: Uint8Array) => {
    const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.anisotropy = 4;
    t.repeat.set(1 / WEAR_M, 1 / WEAR_M);
    t.needsUpdate = true;
    return t;
  };
  return { map: make(px), normal: make(nm) };
}

function canvasTexture(draw: () => HTMLCanvasElement, repeat = false, scale = 1): THREE.Texture {
  // Unit tests run without a DOM
  if (typeof document === 'undefined') return new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1);
  const t = new THREE.CanvasTexture(draw());
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (scale !== 1) t.repeat.set(scale, scale);
  return t;
}

const WEAR_GLSL = /* glsl */ `
	vec4 iw1 = texture2D( map, vMapUv );
	vec4 iw2 = texture2D( map, vMapUv * 0.271 + vec2( 0.37, 0.11 ) );
	float iWear = vColor.a;
	vec3 iUp = transformNormalByInverseViewMatrix( normalize( vNormal ), viewMatrix );
	// Flakes: small pattern inside large patches. Runs of rust go down from every flake on upright faces.
	float iChip = iw1.r * 0.7 + iw2.r * 0.3;
	float iEdge = 1.06 * pow( iWear, 1.9 ) * mix( 0.25 + 1.5 * iw2.a, 1.0, iWear * iWear ) - iChip;
	float iRust = smoothstep( -0.025, 0.05, iEdge );
	float iHalo = smoothstep( -0.16, 0.0, iEdge ) * ( 1.0 - iRust );
	vec3 iPaint = pow( vColor.rgb, vec3( 2.2 ) ) * 0.88;
	float iPl = dot( iPaint, vec3( 0.3, 0.6, 0.1 ) );
	iPaint = mix( iPaint, vec3( iPl ), 0.06 + 0.24 * iWear ) * ( 0.80 + 0.34 * iw2.a );
	iPaint = mix( iPaint, iPaint * vec3( 0.52, 0.44, 0.38 ) + vec3( 0.010, 0.005, 0.002 ), clamp( iHalo * WEAR_HALO + iw1.b * iw2.b * iWear * 1.5 * ( 1.0 - abs( iUp.y ) ), 0.0, 0.85 ) );
	iPaint *= 1.0 - 0.22 * iw1.g * iw2.g;
	vec3 iOxide = mix( vec3( 0.050, 0.021, 0.012 ), vec3( 0.118, 0.054, 0.027 ), iw1.g * 0.65 + iw2.a * 0.35 );
	iOxide = mix( iOxide, vec3( 0.155, 0.080, 0.043 ), smoothstep( 0.72, 1.0, iw1.b ) * 0.4 );
	vec3 iCol = mix( iPaint, iOxide, iRust * WEAR_RUST );
	// Dust settles on whatever faces the sky
	float iDust = smoothstep( 0.55, 0.95, iUp.y ) * ( 0.12 + 0.34 * iw2.g ) * ( 0.35 + iWear );
	iCol = mix( iCol, vec3( 0.23, 0.205, 0.17 ), clamp( iDust, 0.0, 0.6 ) );
	diffuseColor.rgb = iCol;
`;

/** Trapezoid folds, box filtered over the pixel footprint so they fade into the right average instead of a moire. */
const RIB_GLSL = /* glsl */ `
	float iRibAt( float x ) { float f = fract( x ), i = floor( x ); float s = f < 0.26 ? f : f < 0.5 ? 0.26 + ( f - 0.26 ) - ( f - 0.26 ) * ( f - 0.26 ) / 0.48 : f < 0.76 ? 0.38 : 0.38 + ( f - 0.76 ) * ( f - 0.76 ) / 0.48; return i * 0.5 + s; }
	float iRibH( float x ) { float f = fract( x ); return f < 0.26 ? 1.0 : f < 0.5 ? 1.0 - ( f - 0.26 ) / 0.24 : f < 0.76 ? 0.0 : ( f - 0.76 ) / 0.24; }
`;

/** Puts code around the shader of a patched material without disturbing the patch. */
function extend(m: THREE.MeshStandardMaterial, key: string, edit: (s: string) => string): void {
  const before = m.onBeforeCompile, keyBefore = m.customProgramCacheKey;
  m.onBeforeCompile = function (shader, renderer) { shader.fragmentShader = edit(shader.fragmentShader); before.call(this, shader, renderer); };
  m.customProgramCacheKey = function () { return `${keyBefore.call(this)}|${key}`; };
}

function wearMaterial(patch: Patch, t: ReturnType<typeof wearTextures>, o: { rough: number; rustRough: number; metal: number; rust: number; normal: number; rib?: boolean }): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: o.rough, metalness: o.metal, vertexColors: true, map: t.map, normalMap: t.normal });
  m.normalScale.setScalar(o.normal);
  extend(m, `wear${o.rust}|${o.rustRough}|${o.rib ? 1 : 0}`, (s) => (o.rib ? rib(s) : s)
    .replace('#include <map_fragment>', '')
    .replace('#include <color_fragment>', WEAR_GLSL.replace('WEAR_RUST', o.rust.toFixed(2)).replace('WEAR_HALO', (0.2 + 0.65 * o.rust).toFixed(2)))
    .replace('#include <normal_fragment_maps>', `vec2 iNs = normalScale * iRust;\n#define normalScale iNs\n#include <normal_fragment_maps>\n#undef normalScale`)
    .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp( mix( roughness * ( 0.78 + 0.5 * iw1.g * iw2.a ) + iHalo * 0.15, ${o.rustRough.toFixed(2)}, iRust ) + iDust * 0.3, 0.05, 1.0 );`)
    .replace('#include <metalnessmap_fragment>', `float metalnessFactor = metalness * ( 1.0 - iRust * ${o.rust.toFixed(2)} ) * ( 1.0 - iDust );`));
  return patch(m, { triplanar: false, vertexColors: true });
}

const rib = (s: string): string => s
  .replace(/void\s+main\s*\(/, (m) => `${RIB_GLSL}\n${m}`)
  .replace('#include <roughnessmap_fragment>', `
	float iRx = vMapUv.x * ${(WEAR_M / 0.278).toFixed(4)}, iRw = max( fwidth( iRx ), 0.02 );
	float iRibLit = ( iRibAt( iRx + iRw * 0.5 ) - iRibAt( iRx - iRw * 0.5 ) ) / iRw;
	float iRibTilt = ( iRibH( iRx - iRw * 0.5 ) - iRibH( iRx + iRw * 0.5 ) ) / iRw * ${(0.036 / 0.278).toFixed(4)};
	diffuseColor.rgb *= mix( 0.66, 1.04, clamp( iRibLit, 0.0, 1.0 ) );
	#include <roughnessmap_fragment>`)
  .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n\ttbn[2] = normalize( tbn[2] + tbn[0] * iRibTilt );');

type Patch = <T extends THREE.Material>(m: T, opts?: MaterialOpts & { wind?: boolean }) => T;
// One set per material library: the shared white material identifies it, whatever context object asks.
const cache = new WeakMap<object, Surfaces>();

export function surfaces(ctx: PrefabContext): Surfaces {
  const key = ctx.plain({ color: '#ffffff', roughness: 1 });
  const hit = cache.get(key);
  if (hit) return hit;
  const patch: Patch = ctx.patch ? (m, o) => ctx.patch!(m, o) : (m) => m;
  const wear = wearTextures();

  const std = (p: THREE.MeshStandardMaterialParameters, opts: MaterialOpts = {}): THREE.Material => patch(new THREE.MeshStandardMaterial({ vertexColors: true, ...p }), { triplanar: false, vertexColors: true, ...opts });
  const overlay = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } as const;
  const netTex = () => {
    const n = 128, cv = document.createElement('canvas'), g = (cv.width = cv.height = n, cv.getContext('2d')!), f = field(7, 16);
    g.fillStyle = 'rgba(58,76,60,0.5)'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < n; i += 4) { g.fillStyle = `rgba(84,104,82,${0.3 + 0.35 * f(i / n, 0.3)})`; g.fillRect(i, 0, 2, n); g.fillRect(0, i, n, 2); }
    return cv;
  };
  const lamps = new Map<string, THREE.Material>();
  const s: Surfaces = {
    steel: wearMaterial(patch, wear, { rough: 0.5, rustRough: 0.93, metal: 0.0, rust: 1, normal: 0.13 }),
    ribbed: wearMaterial(patch, wear, { rough: 0.5, rustRough: 0.93, metal: 0.0, rust: 1, normal: 0.13, rib: true }),
    galv: wearMaterial(patch, wear, { rough: 0.52, rustRough: 0.9, metal: 0.72, rust: 1, normal: 0.12 }),
    matte: wearMaterial(patch, wear, { rough: 0.82, rustRough: 0.95, metal: 0, rust: 0.12, normal: 0.4 }),
    decals: std({ map: canvasTexture(drawAtlas), roughness: 0.9, metalness: 0, ...overlay }),
    glass: std({ map: canvasTexture(drawGlass, true), color: '#c8cfc6', roughness: 0.16, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide }, { glass: true } as MaterialOpts),
    puddle: std({ map: canvasTexture(drawPuddle), color: '#17140f', roughness: 0.045, metalness: 0, opacity: 0.86, ...overlay }),
    mesh: std({ map: canvasTexture(drawMesh, true, 1 / 0.24), roughness: 0.55, metalness: 0.5, transparent: true, depthWrite: false, side: THREE.DoubleSide, alphaTest: 0.02 }),
    grating: std({ map: canvasTexture(drawGrating, true, 1 / 0.4), roughness: 0.7, metalness: 0.4, transparent: true, side: THREE.DoubleSide, alphaTest: 0.2 }),
    net: std({ map: canvasTexture(netTex, true, 1 / 1.1), roughness: 0.95, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    solar: std({ map: canvasTexture(drawSolar), roughness: 0.14, metalness: 0.15 }),
    lamp(color, power) {
      const k = `${color}|${power}`;
      let m = lamps.get(k);
      if (!m) lamps.set(k, (m = patch(new THREE.MeshStandardMaterial({ color: '#d8d6d0', emissive: color, emissiveIntensity: power, roughness: 0.4, vertexColors: true }), { triplanar: false, vertexColors: true })));
      return m;
    },
  };
  cache.set(key, s);
  return s;
}
