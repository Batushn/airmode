// Draws every prefab object of a map with one instanced multi-draw per material and pass.
//
// All instances live in one matrix texture (4 texels each: 3 rows of the world matrix and a colour). For every camera or shadow cascade
// ("view") the CPU culls cells and objects, picks LODs and writes one small id texture shared by all batches:
//   word[g] for g = 1..G          offset of the id list of geometry g
//   word[offset + gl_InstanceID]  bits 0..23 instance slot, bits 24..31 LOD fade (0..254 -> -1..1)
// Each vertex knows its geometry number (attribute batchGeo), so the shader needs neither gl_DrawID nor per-batch uniforms.
// three.js draws the batches because they look like a BatchedMesh; the only hook is WEBGL_multi_draw, which is turned into its instanced form.
import * as THREE from 'three';
import type { PrefabPart, PrefabResult } from '../core/types';

const WIDTH = 1024;
const SLOT_TEXELS = 4;
const SLOT_FLOATS = SLOT_TEXELS * 4;
const SLOTS_PER_ROW = WIDTH / SLOT_TEXELS;
const FADE_BAND = 0.1; // share of the switch distance used for the cross-fade
const OPAQUE = 254;
const INF = 1e9;
const SEAL_VERTICES = 60000;

// ───────────────────────────── Shader chunks

// Stock BatchedMesh objects keep working: without the batchGeo attribute its value is 0 and the original layout is read.
THREE.ShaderChunk.batching_pars_vertex = /* glsl */`
#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	#define AM_BATCH_FADE
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	attribute float batchGeo;
	uint amBatchWord = 0u;
	uint amBatchFetch( const in int i ) {
		int w = textureSize( batchingIdTexture, 0 ).x;
		return texelFetch( batchingIdTexture, ivec2( i % w, i / w ), 0 ).r;
	}
	uint amBatchId() {
		if ( amBatchWord == 0u ) amBatchWord = amBatchFetch( int( amBatchFetch( int( batchGeo ) ) ) + gl_InstanceID );
		return amBatchWord;
	}
	float getIndirectIndex( const in int i ) {
		return batchGeo > 0.5 ? float( amBatchId() & 0xffffffu ) : float( amBatchFetch( i ) );
	}
	float getBatchingFade() {
		return batchGeo > 0.5 ? ( float( amBatchId() >> 24u ) - 127.0 ) / 127.0 : 1.0;
	}
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		ivec2 p = ivec2( j % size, j / size );
		vec4 v1 = texelFetch( batchingTexture, p, 0 );
		vec4 v2 = texelFetch( batchingTexture, p + ivec2( 1, 0 ), 0 );
		vec4 v3 = texelFetch( batchingTexture, p + ivec2( 2, 0 ), 0 );
		if ( batchGeo > 0.5 ) return transpose( mat4( v1, v2, v3, vec4( 0.0, 0.0, 0.0, 1.0 ) ) );
		return mat4( v1, v2, v3, texelFetch( batchingTexture, p + ivec2( 3, 0 ), 0 ) );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform highp sampler2D batchingColorTexture;
	vec4 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = batchGeo > 0.5 ? int( i ) * 4 + 3 : int( i );
		return texelFetch( batchingColorTexture, ivec2( j % size, j / size ), 0 );
	}
#endif
`;

// ───────────────────────────── Instanced multi-draw

let active: InstanceBatch | null = null;
interface MultiDraw {
  multiDrawElementsWEBGL(mode: number, counts: Int32Array, co: number, type: number, starts: Int32Array, so: number, n: number): void;
  multiDrawElementsInstancedWEBGL?(mode: number, counts: Int32Array, co: number, type: number, starts: Int32Array, so: number, inst: Int32Array, io: number, n: number): void;
}
const patched = new WeakSet<THREE.WebGLRenderer>();

function hookRenderer(renderer: THREE.WebGLRenderer): void {
  if (patched.has(renderer)) return;
  patched.add(renderer);
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const exts = renderer.extensions as unknown as { has(n: string): boolean; get(n: string): unknown };
  const native = exts.has('WEBGL_multi_draw') ? exts.get('WEBGL_multi_draw') as MultiDraw : null;
  const stock = native?.multiDrawElementsWEBGL.bind(native);
  const instanced = native?.multiDrawElementsInstancedWEBGL?.bind(native);
  const draw: MultiDraw['multiDrawElementsWEBGL'] = (mode, counts, co, type, starts, so, n) => {
    const b = active;
    if (!b || starts !== b._multiDrawStarts) { stock?.(mode, counts, co, type, starts, so, n); return; }
    const inst = b.instances;
    if (instanced && n > 1) instanced(mode, counts, 0, type, starts, 0, inst, 0, n);
    else for (let i = 0; i < n; i++) gl.drawElementsInstanced(mode, counts[i]!, type, starts[i]!, inst[i]!);
    // three counts every range once, add the other instances
    let extra = 0;
    for (let i = 0; i < n; i++) extra += counts[i]! * (inst[i]! - 1);
    renderer.info.render.triangles += extra / 3;
  };
  if (native) native.multiDrawElementsWEBGL = draw;
  else {
    const get = exts.get;
    const polyfill: MultiDraw = { multiDrawElementsWEBGL: draw };
    exts.get = (name) => (name === 'WEBGL_multi_draw' ? polyfill : get(name));
  }
}

// ───────────────────────────── Batches

interface Source { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 | null }
interface Geo { id: number; batch: InstanceBatch; sources: Source[]; vertices: number; indices: number; start: number; count: number; key: string; uses: number }
interface Layout { itemSize: number; normalized: boolean; ctor: 'f32' | 'i8' | 'u8' | 'other'; fill: number }

const countOf = (g: THREE.BufferGeometry) => g.getAttribute('position').count;
const indexCount = (g: THREE.BufferGeometry) => g.index?.count ?? countOf(g);
/** What three.js divides a normalized integer by (BufferAttribute getX), 0 for floats that are read as they are. */
function normScale(a: THREE.TypedArray): number {
  return a instanceof Int8Array ? 127 : a instanceof Uint8Array || a instanceof Uint8ClampedArray ? 255 : a instanceof Int16Array ? 32767 : a instanceof Uint16Array ? 65535
    : a instanceof Int32Array ? 2147483647 : a instanceof Uint32Array ? 4294967295 : 0;
}
/** Where the values of an attribute sit in memory: value c of vertex i is arr[offset + i * stride + c]. */
function view(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): { arr: THREE.TypedArray; stride: number; offset: number } {
  return (a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? { arr: (a as THREE.InterleavedBufferAttribute).data.array, stride: (a as THREE.InterleavedBufferAttribute).data.stride, offset: (a as THREE.InterleavedBufferAttribute).offset } : { arr: a.array as THREE.TypedArray, stride: a.itemSize, offset: 0 };
}

/** One material (plus shadow flags) with all geometries that use it. */
export class InstanceBatch extends THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  readonly isBatchedMesh = true;
  // Fields read by WebGLRenderer
  _multiDrawStarts = new Int32Array(8);
  _multiDrawCounts = new Int32Array(8);
  _multiDrawCount = 0;
  _matricesTexture: THREE.DataTexture;
  _colorsTexture: THREE.DataTexture;
  _indirectTexture: THREE.DataTexture | null = null;

  instances = new Int32Array(8);
  geos: Geo[] = [];
  layout = new Map<string, Layout>();
  dirty = false;
  /** The vertex buffers exist. From here on a big batch takes no more geometry, a sibling does: edits must not copy a whole map. */
  sealed = false;
  /** Vertices of removed geometry that still sit in the buffers. */
  waste = 0;
  /** World bounds of all instances, for whole-batch culling. */
  readonly box = new THREE.Box3();
  private vertexUsed = 0;
  private indexUsed = 0;

  constructor(private readonly system: InstanceSystem, material: THREE.Material, readonly shadowOnly: boolean, readonly castsSelf: boolean, private readonly positionsOnly: boolean) {
    super(new THREE.BufferGeometry(), material);
    this._matricesTexture = this._colorsTexture = system.matrices;
    this.matrixAutoUpdate = false;
    this.castShadow = shadowOnly || castsSelf;
    this.frustumCulled = true;
    this.visible = false; // until the first flush
    const depth = shadowOnly ? system.depthMaterial : material.userData.depthMaterial as THREE.Material | undefined;
    if (depth) this.customDepthMaterial = depth;
    this.onBeforeRender = (renderer, _scene, camera) => system.begin(this, renderer as THREE.WebGLRenderer, camera, camera.userData.shadow === true, null);
    (this as { onBeforeShadow: unknown }).onBeforeShadow = (renderer: THREE.WebGLRenderer, _o: unknown, camera: THREE.Camera, shadowCamera: THREE.Camera) =>
      system.begin(this, renderer, shadowCamera, true, camera);
  }

  override raycast(): void { /* picking goes through InstanceSystem.raycast */ }
  intersectsFrustum(f: THREE.Frustum): boolean { return !this.box.isEmpty() && f.intersectsBox(this.box); }

  addLayout(g: THREE.BufferGeometry): void {
    for (const [name, a] of Object.entries(g.attributes)) {
      if (this.positionsOnly && name !== 'position') continue;
      if (this.layout.has(name)) continue;
      const arr = (a as THREE.BufferAttribute).array;
      const n = a.normalized;
      const l: Layout = name === 'normal' || name === 'tangent' ? { itemSize: 4, normalized: true, ctor: 'i8', fill: 0 }
        : name === 'color' ? { itemSize: 4, normalized: true, ctor: 'u8', fill: 255 }
        : arr instanceof Float32Array || arr instanceof Float64Array ? { itemSize: a.itemSize, normalized: false, ctor: 'f32', fill: 0 }
        : { itemSize: a.itemSize, normalized: n, ctor: n && arr instanceof Uint8Array ? 'u8' : 'f32', fill: 0 };
      if (l.ctor === 'f32') l.normalized = false;
      this.layout.set(name, l);
    }
    this.dirty = true;
  }

  /** Rebuilds the vertex buffers from the sources of all geometries. CPU copies are dropped after the upload. */
  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    this.sealed = this.visible = true;
    this.waste = 0;
    let vertices = 0, indices = 0;
    for (const g of this.geos) { vertices += g.vertices; indices += g.indices; }
    this.vertexUsed = this.indexUsed = 0;
    const old = this.geometry;
    const geometry = new THREE.BufferGeometry();
    const arrays = new Map<string, { l: Layout; a: Float32Array | Int8Array | Uint8Array }>();
    for (const [name, l] of this.layout) {
      const n = vertices * l.itemSize;
      const a = l.ctor === 'i8' ? new Int8Array(n) : l.ctor === 'u8' ? new Uint8Array(n) : new Float32Array(n);
      if (l.fill) a.fill(l.fill);
      arrays.set(name, { l, a });
    }
    const ids = new Float32Array(vertices);
    const index = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
    for (const g of this.geos) {
      ids.fill(g.id, this.vertexUsed, this.vertexUsed + g.vertices);
      g.start = this.indexUsed;
      for (const s of g.sources) this.write(s, arrays, index);
      g.count = this.indexUsed - g.start;
    }
    const drop = function (this: THREE.BufferAttribute): void { (this as { array: ArrayLike<number> }).array = this.array.subarray(0, 0) as never; };
    for (const [name, { l, a }] of arrays) geometry.setAttribute(name, new THREE.BufferAttribute(a, l.itemSize, l.normalized).onUpload(drop));
    geometry.setAttribute('batchGeo', new THREE.BufferAttribute(ids, 1).onUpload(drop));
    geometry.setIndex(new THREE.BufferAttribute(index, 1).onUpload(drop));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
    this.geometry = geometry;
    old.dispose();
    const n = this.geos.length;
    if (this.instances.length < n) {
      this._multiDrawStarts = new Int32Array(n + 8);
      this._multiDrawCounts = new Int32Array(n + 8);
      this.instances = new Int32Array(n + 8);
    }
  }

  private write(s: Source, arrays: Map<string, { l: Layout; a: Float32Array | Int8Array | Uint8Array }>, index: Uint16Array | Uint32Array): void {
    // Plain array reads in place of getX() and friends, with the same conversion of normalized values: a city has millions of vertices.
    const g = s.geometry;
    const v0 = this.vertexUsed;
    const n = countOf(g);
    const m = s.matrix?.elements;
    const nm = s.matrix ? _n3.getNormalMatrix(s.matrix).elements : null;
    for (const [name, { l, a }] of arrays) {
      const src = g.getAttribute(name) as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
      if (!src) continue;
      const q = l.ctor === 'i8' ? 127 : l.ctor === 'u8' ? 255 : 1;
      const { arr, stride, offset } = view(src), norm = src.normalized;
      const scale = norm ? normScale(arr) : 0;
      if (name === 'position') {
        for (let i = 0, o = v0 * 3, k = offset; i < n; i++, o += 3, k += stride) {
          let x = arr[k]!, y = arr[k + 1]!, z = arr[k + 2]!;
          if (scale) { x = Math.max(x / scale, -1); y = Math.max(y / scale, -1); z = Math.max(z / scale, -1); }
          if (m) {
            a[o] = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!;
            a[o + 1] = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!;
            a[o + 2] = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!;
          } else { a[o] = x; a[o + 1] = y; a[o + 2] = z; }
        }
      } else if (name === 'normal' || name === 'tangent') {
        const rot = name === 'normal' ? nm : m ? _n3.setFromMatrix4(s.matrix!).elements : null, w = src.itemSize > 3;
        for (let i = 0, o = v0 * 4, k = offset; i < n; i++, o += 4, k += stride) {
          let x = arr[k]!, y = arr[k + 1]!, z = arr[k + 2]!;
          if (scale) { x = Math.max(x / scale, -1); y = Math.max(y / scale, -1); z = Math.max(z / scale, -1); }
          if (rot) {
            const rx = rot[0]! * x + rot[3]! * y + rot[6]! * z, ry = rot[1]! * x + rot[4]! * y + rot[7]! * z, rz = rot[2]! * x + rot[5]! * y + rot[8]! * z;
            x = rx; y = ry; z = rz;
          }
          // sqrt in place of hypot: a third of the time, and in a test of millions of directions not one byte came out different
          const f = 127 / (Math.sqrt(x * x + y * y + z * z) || 1);
          a[o] = Math.round(x * f); a[o + 1] = Math.round(y * f); a[o + 2] = Math.round(z * f);
          a[o + 3] = w ? Math.round((scale ? Math.max(arr[k + 3]! / scale, -1) : arr[k + 3]!) * 127) : 0;
        }
      } else if (l.ctor === 'f32' && !norm && arr instanceof Float32Array && src.itemSize === l.itemSize && stride === l.itemSize && offset === 0) {
        a.set(arr.subarray(0, n * l.itemSize), v0 * l.itemSize);
      } else {
        const c = Math.min(l.itemSize, src.itemSize);
        for (let i = 0, k = offset; i < n; i++, k += stride) {
          const o = (v0 + i) * l.itemSize;
          for (let j = 0; j < c; j++) { const v = scale ? Math.max(arr[k + j]! / scale, -1) : arr[k + j]!; a[o + j] = q === 1 ? v : Math.round(THREE.MathUtils.clamp(v, -1, 1) * q); }
        }
      }
    }
    const flip = s.matrix !== null && s.matrix.determinant() < 0;
    const i0 = this.indexUsed;
    const idx = g.index?.array;
    const cnt = indexCount(g);
    if (idx) for (let i = 0; i < cnt; i++) index[i0 + i] = idx[i]! + v0;
    else for (let i = 0; i < cnt; i++) index[i0 + i] = i + v0;
    if (flip) for (let i = i0; i + 2 < i0 + cnt; i += 3) { const t = index[i]!; index[i] = index[i + 1]!; index[i + 1] = t; }
    this.vertexUsed += n;
    this.indexUsed += cnt;
  }

  get vertices(): number { return this.vertexUsed; }
  destroy(): void {
    this.geometry.dispose();
    this.removeFromParent();
  }
}
const _n3 = new THREE.Matrix3();

// ───────────────────────────── Prototypes and objects

interface ProtoPart { geo: Geo | null; shadow: Geo | null; slot: number; near0: number; near: number; far0: number; far: number }
/** Everything objects with equal prefab and params share. */
export interface Proto {
  id: number;
  parts: ProtoPart[];
  /** One instance slot per distinct local transform. */
  locals: { matrix: THREE.Matrix4 | null; node: number }[];
  nodes: NonNullable<PrefabResult['nodes']>;
  nodeMatrices: THREE.Matrix4[];
  center: THREE.Vector3;
  radius: number;
  far: number;
  bounds: THREE.Box3;
  result: PrefabResult;
  /** Objects with moving nodes, updated every frame. */
  movers: Set<number>;
  uses: number;
}
interface Cell { x: number; z: number; objects: number[]; box: THREE.Box3; stale: boolean }

export interface InstanceSettings {
  /** Multiplies all LOD distances. */
  lod: number;
  /** Objects smaller than this on screen are skipped (pixels at 1080p). */
  minPixels: number;
}

class View {
  readonly matrix = new Float64Array(16).fill(NaN);
  readonly lod = new THREE.Vector3(NaN);
  shadow = false;
  version = -1;
  used = 0;
  words = new Uint32Array(WIDTH);
  counts = new Int32Array(0);
  texture = makeIdTexture(this.words);
  ensure(n: number): void {
    if (n <= this.words.length) return;
    this.texture.dispose();
    this.words = new Uint32Array(Math.ceil((n * 1.4) / WIDTH) * WIDTH);
    this.texture = makeIdTexture(this.words);
  }
}
function makeIdTexture(words: Uint32Array): THREE.DataTexture {
  const t = new THREE.DataTexture(words as Uint32Array<ArrayBuffer>, WIDTH, words.length / WIDTH, THREE.RedIntegerFormat, THREE.UnsignedIntType);
  t.internalFormat = 'R32UI';
  t.needsUpdate = true;
  return t;
}

export class InstanceSystem {
  readonly root = new THREE.Group();
  readonly settings: InstanceSettings = { lod: 1, minPixels: 1.2 };
  readonly depthMaterial = new THREE.MeshDepthMaterial();
  matrices: THREE.DataTexture;
  /** Objects drawn in the last main view, for statistics. */
  visible = 0;

  private data: Float32Array;
  private slotCount = 0;
  private freeSlots = new Map<number, number[]>();
  private batches = new Map<string, InstanceBatch>();
  private geoCache = new Map<string, Geo>();
  private geos: (Geo | null)[] = [null];
  private freeGeos: number[] = [];
  private protos: (Proto | null)[] = [];
  private freeProtos: number[] = [];
  private readonly shadowMaterials = {
    // Both faces: with the back faces alone the sun shines through the joints of walls and ceilings
    single: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.DoubleSide }),
    double: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }),
  };

  // Objects, structure of arrays
  private cap = 256;
  private count = 0;
  private freeObjects: number[] = [];
  private px = new Float32Array(this.cap);
  private py = new Float32Array(this.cap);
  private pz = new Float32Array(this.cap);
  private pr = new Float32Array(this.cap);
  private protoOf = new Int32Array(this.cap).fill(-1);
  private slotOf = new Int32Array(this.cap);
  private world: THREE.Matrix4[] = [];
  private colors: THREE.Color[] = [];
  private cellOf: (Cell | null)[] = [];
  private cells = new Map<string, Cell>();
  private cellList: Cell[] = [];

  private views: View[] = [];
  private version = 0;
  private clock = 0;
  private readonly lodCenter = new THREE.Vector3();
  private readonly frustum = new THREE.Frustum();
  private readonly planes = new Float64Array(24);
  private pairGeo = new Uint16Array(4096);
  private pairWord = new Uint32Array(4096);
  private order = new Float64Array(64);
  /** Per cell: 1 when its box lies inside every plane of the view, so its objects need no test of their own. */
  private inside = new Uint8Array(64);

  constructor(private readonly cellSize = 48) {
    this.data = new Float32Array(WIDTH * 4 * 4);
    this.matrices = this.newMatrixTexture();
    this.root.name = 'instances';
    this.root.matrixAutoUpdate = false;
  }

  get objectCount(): number { return this.count - this.freeObjects.length; }
  get batchCount(): number { return this.batches.size; }
  get slotTotal(): number { return this.slotCount; }

  // ── prototypes

  addProto(result: PrefabResult): Proto {
    const parts: ProtoPart[] = [];
    const locals: Proto['locals'] = [];
    const slotFor = (matrix: THREE.Matrix4 | null, node: number): number => {
      const i = locals.findIndex((l) => l.node === node && (l.matrix === matrix || (l.matrix !== null && matrix !== null && l.matrix.equals(matrix))));
      return i >= 0 ? i : locals.push({ matrix, node }) - 1;
    };
    // Local transforms are baked into fused geometry, except for rotated parts with object-space (triplanar) texturing: there the texture has to turn
    // with the part, so it keeps its own instance slot. Heavy geometry that repeats inside the prefab stays instanced as well.
    const groups = new Map<string, PrefabPart[]>();
    const uses = new Map<THREE.BufferGeometry, number>();
    for (const p of result.parts) uses.set(p.geometry, (uses.get(p.geometry) ?? 0) + 1);
    for (const p of result.parts) {
      if (!p.geometry.getAttribute('position') || countOf(p.geometry) === 0) continue;
      const heavy = uses.get(p.geometry)! > 3 && countOf(p.geometry) > 400;
      const mapped = (p.material as THREE.MeshStandardMaterial).map ?? null;
      const fuse = !p.matrix || p.matrix.determinant() < 0 || (!heavy && (mapped !== null || isUnrotated(p.matrix)));
      const key = fuse ? `${p.material.uuid}|${p.castShadow !== false}|${p.receiveShadow !== false}|${p.range?.join() ?? ''}|${p.node ?? -1}${p.shadowOnly ? '|shadow' : ''}` : `solo${groups.size}`;
      const g = groups.get(key);
      if (g) g.push(p); else groups.set(key, [p]);
    }
    for (const [key, group] of groups) {
      const p = group[0]!;
      const solo = key.startsWith('solo');
      const slot = slotFor(solo ? p.matrix ?? null : null, p.node ?? -1);
      const sources: Source[] = group.map((x) => ({ geometry: x.geometry, matrix: solo ? null : x.matrix && !isIdentity(x.matrix) ? x.matrix : null }));
      const cast = p.castShadow ?? !p.material.transparent;
      const own = cast && !p.shadowOnly && (p.material.alphaTest > 0 || p.material.userData.depthMaterial !== undefined);
      const geo = p.shadowOnly ? null : this.geo(p.material, sources, own, p.receiveShadow !== false);
      const shadow = !cast ? null : own ? geo : this.shadowGeo(p.material, group.some((x) => x.caster) ? sources.map((s, i) => ({ ...s, geometry: group[i]!.caster ?? s.geometry })) : sources);
      const near = p.range?.[0] ?? 0;
      const far = p.range?.[1] ?? INF;
      parts.push({ geo, shadow, slot, near, near0: near * (1 - FADE_BAND), far: Number.isFinite(far) ? far : INF, far0: Number.isFinite(far) ? far * (1 - FADE_BAND) : INF });
    }
    const bounds = result.bounds.clone();
    if (bounds.isEmpty()) bounds.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    const proto: Proto = {
      id: this.freeProtos.pop() ?? this.protos.length, parts, locals, nodes: result.nodes ?? [], nodeMatrices: (result.nodes ?? []).map(() => new THREE.Matrix4()),
      center: sphere.center, radius: sphere.radius, far: parts.reduce((m, p) => Math.max(m, p.far), 0), bounds, result, movers: new Set(), uses: 0,
    };
    proto.nodes.forEach((n, i) => n.animate(0, proto.nodeMatrices[i]!));
    if (proto.nodes.length) this.growForMotion(proto);
    this.protos[proto.id] = proto;
    return proto;
  }
  /** Frees the geometry of a prototype without objects. Its place in the vertex buffers is reused at the next rebuild of the batch. */
  removeProto(proto: Proto): void {
    if (proto.uses > 0 || this.protos[proto.id] !== proto) return;
    this.protos[proto.id] = null;
    this.freeProtos.push(proto.id);
    for (const p of proto.parts) {
      if (p.geo) this.release(p.geo);
      if (p.shadow && p.shadow !== p.geo) this.release(p.shadow);
    }
    this.version++;
  }
  private release(geo: Geo): void {
    if (--geo.uses > 0) return;
    const b = geo.batch;
    b.geos.splice(b.geos.indexOf(geo), 1);
    b.waste += geo.vertices;
    if (b.waste > b.vertices / 2) b.dirty = true;
    this.geos[geo.id] = null;
    this.freeGeos.push(geo.id);
    if (geo.key) this.geoCache.delete(geo.key);
  }

  /** The culling sphere has to hold every pose of the moving parts. */
  private growForMotion(proto: Proto): void {
    const box = proto.bounds.clone();
    const m = new THREE.Matrix4();
    const b = new THREE.Box3();
    for (const p of proto.result.parts) {
      if (p.node === undefined || !proto.nodes[p.node]) continue;
      if (!p.geometry.boundingBox) p.geometry.computeBoundingBox();
      for (let i = 0; i < 24; i++) {
        proto.nodes[p.node]!.animate(i * 0.83, m);
        if (p.matrix) m.multiply(p.matrix);
        box.union(b.copy(p.geometry.boundingBox!).applyMatrix4(m));
      }
    }
    const s = box.getBoundingSphere(new THREE.Sphere());
    proto.center.copy(s.center);
    proto.radius = s.radius;
  }

  private geo(material: THREE.Material, sources: Source[], own: boolean, receive: boolean): Geo {
    return this.addGeo(`${material.uuid}|${own}|${receive}`, sources, () => {
      const b = new InstanceBatch(this, material, false, own, false);
      b.receiveShadow = receive;
      return b;
    });
  }
  private shadowGeo(material: THREE.Material, sources: Source[]): Geo {
    const double = material.side === THREE.DoubleSide;
    return this.addGeo(double ? 'shadow2' : 'shadow1', sources, () => new InstanceBatch(this, double ? this.shadowMaterials.double : this.shadowMaterials.single, true, true, true));
  }
  private batch(key: string, make: () => InstanceBatch): InstanceBatch {
    let k = key;
    let b = this.batches.get(k);
    while (b && b.sealed && b.vertices > SEAL_VERTICES) b = this.batches.get((k += '+'));
    if (!b) { this.batches.set(k, (b = make())); b.name = k; this.root.add(b); }
    return b;
  }
  private addGeo(batchKey: string, sources: Source[], make: () => InstanceBatch): Geo {
    const plain = sources.length === 1 && !sources[0]!.matrix;
    const key = plain ? `${batchKey}|${sources[0]!.geometry.uuid}` : '';
    const hit = plain ? this.geoCache.get(key) : undefined;
    if (hit) { hit.uses++; return hit; }
    const batch = this.batch(batchKey, make);
    const geo: Geo = { id: this.freeGeos.pop() ?? this.geos.length, batch, sources, vertices: 0, indices: 0, start: 0, count: 0, key, uses: 1 };
    for (const s of sources) { geo.vertices += countOf(s.geometry); geo.indices += indexCount(s.geometry); batch.addLayout(s.geometry); }
    this.geos[geo.id] = geo;
    batch.geos.push(geo);
    if (plain) this.geoCache.set(key, geo);
    return geo;
  }

  /** Uploads new geometry. Called once after a build and after each edit. */
  flush(): void {
    for (const [k, b] of this.batches) if (b.geos.length) b.flush(); else { b.destroy(); this.batches.delete(k); }
    this.updateBatchBounds();
    this.version++;
  }

  // ── objects

  add(proto: Proto, matrix: THREE.Matrix4, color?: THREE.Color): number {
    const o = this.freeObjects.pop() ?? this.count++;
    if (o >= this.cap) this.grow();
    this.protoOf[o] = proto.id;
    this.world[o] = matrix.clone();
    this.colors[o] = color ? color.clone() : WHITE;
    this.slotOf[o] = this.allocSlots(proto.locals.length);
    proto.uses++;
    if (proto.nodes.length) proto.movers.add(o);
    this.place(o);
    return o;
  }
  move(o: number, matrix: THREE.Matrix4, color?: THREE.Color): void {
    this.world[o]!.copy(matrix);
    if (color) this.colors[o] = color.clone();
    this.unlink(o);
    this.place(o);
  }
  remove(o: number): void {
    const proto = this.protos[this.protoOf[o]!]!;
    proto.uses--;
    proto.movers.delete(o);
    this.unlink(o);
    const n = proto.locals.length;
    const free = this.freeSlots.get(n);
    if (free) free.push(this.slotOf[o]!); else this.freeSlots.set(n, [this.slotOf[o]!]);
    this.protoOf[o] = -1;
    this.freeObjects.push(o);
    this.version++;
  }
  matrixOf(o: number): THREE.Matrix4 { return this.world[o]!; }
  protoAt(o: number): Proto { return this.protos[this.protoOf[o]!]!; }

  private grow(): void {
    this.cap *= 2;
    const f = (a: Float32Array) => { const b = new Float32Array(this.cap); b.set(a); return b; };
    this.px = f(this.px); this.py = f(this.py); this.pz = f(this.pz); this.pr = f(this.pr);
    const p = new Int32Array(this.cap).fill(-1); p.set(this.protoOf); this.protoOf = p;
    const s = new Int32Array(this.cap); s.set(this.slotOf); this.slotOf = s;
  }
  private allocSlots(n: number): number {
    const free = this.freeSlots.get(n);
    if (free?.length) return free.pop()!;
    const at = this.slotCount;
    this.slotCount += n;
    if (this.slotCount * SLOT_FLOATS > this.data.length) {
      const rows = Math.ceil((this.slotCount * 1.6) / SLOTS_PER_ROW);
      const d = new Float32Array(rows * WIDTH * 4);
      d.set(this.data);
      this.data = d;
      this.matrices.dispose();
      this.matrices = this.newMatrixTexture();
      for (const b of this.batches.values()) b._matricesTexture = b._colorsTexture = this.matrices;
    }
    return at;
  }

  private place(o: number): void {
    const proto = this.protoAt(o);
    const m = this.world[o]!;
    _v.copy(proto.center).applyMatrix4(m);
    this.px[o] = _v.x; this.py[o] = _v.y; this.pz[o] = _v.z;
    this.pr[o] = proto.radius * m.getMaxScaleOnAxis();
    const cx = Math.floor(_v.x / this.cellSize), cz = Math.floor(_v.z / this.cellSize);
    const key = `${cx},${cz}`;
    let cell = this.cells.get(key);
    if (!cell) { this.cells.set(key, (cell = { x: cx, z: cz, objects: [], box: new THREE.Box3(), stale: true })); this.cellList.push(cell); }
    cell.objects.push(o);
    cell.stale = true;
    this.cellOf[o] = cell;
    this.writeSlots(o, proto);
    this.touch(this.slotOf[o]!, proto.locals.length);
    this.growBatches(o, proto);
    this.version++;
  }
  private unlink(o: number): void {
    const cell = this.cellOf[o];
    if (!cell) return;
    const i = cell.objects.indexOf(o);
    if (i >= 0) { cell.objects[i] = cell.objects[cell.objects.length - 1]!; cell.objects.pop(); }
    cell.stale = true;
    this.cellOf[o] = null;
  }

  private writeSlots(o: number, proto: Proto, nodesOnly = false): void {
    const d = this.data;
    const w = this.world[o]!;
    const c = this.colors[o]!;
    for (let i = 0; i < proto.locals.length; i++) {
      const l = proto.locals[i]!;
      if (nodesOnly && l.node < 0) continue;
      let m = w;
      if (l.node >= 0 && proto.nodeMatrices[l.node]) m = _m.multiplyMatrices(m, proto.nodeMatrices[l.node]!);
      if (l.matrix) m = _m.multiplyMatrices(m, l.matrix);
      const e = m.elements;
      const a = (this.slotOf[o]! + i) * SLOT_FLOATS;
      d[a] = e[0]!; d[a + 1] = e[4]!; d[a + 2] = e[8]!; d[a + 3] = e[12]!;
      d[a + 4] = e[1]!; d[a + 5] = e[5]!; d[a + 6] = e[9]!; d[a + 7] = e[13]!;
      d[a + 8] = e[2]!; d[a + 9] = e[6]!; d[a + 10] = e[10]!; d[a + 11] = e[14]!;
      d[a + 12] = c.r; d[a + 13] = c.g; d[a + 14] = c.b; d[a + 15] = 1;
    }
  }
  /** Marks slots for upload. Whole rows, so that neighbouring changes merge into few calls. A new texture is uploaded completely first. */
  private touch(slot: number, n: number): void {
    const t = this.matrices;
    if (t.userData.uploaded === true) {
      const r0 = Math.floor(slot / SLOTS_PER_ROW), r1 = Math.floor((slot + n - 1) / SLOTS_PER_ROW);
      for (let r = r0; r <= r1; r++) {
        if (this.touchedRows.has(r)) continue;
        this.touchedRows.add(r);
        t.addUpdateRange(r * WIDTH * 4, WIDTH * 4);
      }
    }
    t.needsUpdate = true;
  }
  private readonly touchedRows = new Set<number>();

  private newMatrixTexture(): THREE.DataTexture {
    const t = new THREE.DataTexture(this.data as Float32Array<ArrayBuffer>, WIDTH, this.data.length / 4 / WIDTH, THREE.RGBAFormat, THREE.FloatType);
    t.onUpdate = () => { t.userData.uploaded = true; this.touchedRows.clear(); };
    t.needsUpdate = true;
    this.touchedRows.clear();
    return t;
  }

  private updateBatchBounds(): void {
    for (const b of this.batches.values()) b.box.makeEmpty();
    for (let o = 0; o < this.count; o++) {
      const id = this.protoOf[o]!;
      if (id < 0) continue;
      this.growBatches(o, this.protos[id]!);
    }
  }
  private growBatches(o: number, proto: Proto): void {
    const r = this.pr[o]!;
    _box.min.set(this.px[o]! - r, this.py[o]! - r, this.pz[o]! - r);
    _box.max.set(this.px[o]! + r, this.py[o]! + r, this.pz[o]! + r);
    for (const p of proto.parts) { p.geo?.batch.box.union(_box); p.shadow?.batch.box.union(_box); }
  }
  boundsOf(o: number, out = new THREE.Box3()): THREE.Box3 { return out.copy(this.protoAt(o).bounds).applyMatrix4(this.world[o]!); }

  // ── per frame

  /** Poses of moving parts and the point from which LODs are chosen in shadow passes. `each` sees every moving object after its nodes changed. */
  update(t: number, eye: THREE.Vector3, each?: (o: number, proto: Proto) => void): void {
    this.lodCenter.copy(eye);
    this.clock++;
    for (const proto of this.protos) {
      if (!proto?.movers.size) continue;
      proto.nodes.forEach((n, i) => n.animate(t, proto.nodeMatrices[i]!));
      for (const o of proto.movers) {
        const dx = this.px[o]! - eye.x, dy = this.py[o]! - eye.y, dz = this.pz[o]! - eye.z;
        if (Math.sqrt(dx * dx + dy * dy + dz * dz) - this.pr[o]! < 900) {
          this.writeSlots(o, proto, true);
          this.touch(this.slotOf[o]!, proto.locals.length);
        }
        each?.(o, proto);
      }
    }
  }

  setLod(lod: number, minPixels: number): void {
    if (lod === this.settings.lod && minPixels === this.settings.minPixels) return;
    this.settings.lod = lod;
    this.settings.minPixels = minPixels;
    this.version++;
  }

  /** Called by a batch right before three.js draws it. */
  begin(batch: InstanceBatch, renderer: THREE.WebGLRenderer, camera: THREE.Camera, shadow: boolean, main: THREE.Camera | null): void {
    hookRenderer(renderer);
    active = batch;
    batch._multiDrawCount = 0;
    const view = this.view(camera, shadow, main);
    batch._indirectTexture = view.texture;
    if (shadow ? !batch.castsSelf : batch.shadowOnly) return;
    const size = batch.geometry.index!.array instanceof Uint32Array ? 4 : 2;
    let n = 0;
    const geos = batch.geos;
    for (let i = 0; i < geos.length; i++) {
      const g = geos[i]!;
      const c = view.counts[g.id]!;
      if (!c || !g.count) continue;
      batch._multiDrawStarts[n] = g.start * size;
      batch._multiDrawCounts[n] = g.count;
      batch.instances[n] = c;
      n++;
    }
    batch._multiDrawCount = n;
  }

  private view(camera: THREE.Camera, shadow: boolean, main: THREE.Camera | null): View {
    _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const e = _m.elements;
    if (!shadow) _v.setFromMatrixPosition(camera.matrixWorld);
    else if (main) _v.setFromMatrixPosition(main.matrixWorld);
    else _v.copy(this.lodCenter);
    let oldest: View | undefined;
    search: for (const v of this.views) {
      if (!oldest || v.used < oldest.used) oldest = v;
      if (v.version !== this.version || v.shadow !== shadow) continue;
      if (shadow && v.lod.distanceToSquared(_v) > 1) continue;
      for (let i = 0; i < 16; i++) if (v.matrix[i] !== e[i]) continue search;
      v.used = this.clock;
      return v;
    }
    // Views of this frame must stay alive until their draws are done; more than 12 passes per frame would still work, only slower
    if (!oldest || (oldest.used === this.clock && this.views.length < 12) || this.views.length < 6) this.views.push((oldest = new View()));
    oldest.matrix.set(e);
    oldest.lod.copy(_v);
    oldest.shadow = shadow;
    oldest.version = this.version;
    oldest.used = this.clock;
    this.collect(oldest, camera, shadow, _v.x, _v.y, _v.z);
    return oldest;
  }

  private collect(view: View, camera: THREE.Camera, shadow: boolean, ex: number, ey: number, ez: number): void {
    const cam = camera as THREE.PerspectiveCamera;
    this.frustum.setFromProjectionMatrix(_m, cam.coordinateSystem, cam.reversedDepth);
    const P = this.planes;
    // Casters between the light and the near plane still throw shadows: side planes only
    const planes = shadow ? 4 : 6;
    for (let i = 0; i < 6; i++) { const p = this.frustum.planes[i]!; P[i * 4] = p.normal.x; P[i * 4 + 1] = p.normal.y; P[i * 4 + 2] = p.normal.z; P[i * 4 + 3] = p.constant; }
    const pe = camera.projectionMatrix.elements;
    const ortho = pe[15] === 1;
    // radius in pixels: perspective r * k / distance, orthographic r * k
    const k = ortho ? Math.abs(pe[0]!) * 1024 : Math.abs(pe[5]!) * 540;
    const minPx = ortho ? 1.5 : this.settings.minPixels;
    const inv = 1 / this.settings.lod;
    // A cascade shows as much detail as the eye sees where a pixel is as large as its texel. From there on the shape for that distance is enough.
    // The small presets have larger texels, by about the factor of their smallest object.
    const coarse = shadow && ortho ? (0.3 * this.settings.minPixels) / Math.abs(pe[0]!) : 0;
    const G = this.geos.length;
    if (view.counts.length < G) view.counts = new Int32Array(G + 64); else view.counts.fill(0);
    const counts = view.counts;
    let pairs = 0;
    let seen = 0;

    const cells = this.cellList;
    if (this.order.length < cells.length) { this.order = new Float64Array(cells.length * 2); this.inside = new Uint8Array(cells.length * 2); }
    const order = this.order, inside = this.inside;
    let m = 0;
    for (let c = 0; c < cells.length; c++) {
      const cell = cells[c]!;
      if (!cell.objects.length) continue;
      if (cell.stale) this.refreshCell(cell);
      const b = cell.box;
      let out = false, all = 1;
      for (let i = 0; i < planes; i++) {
        const nx = P[i * 4]!, ny = P[i * 4 + 1]!, nz = P[i * 4 + 2]!, d = P[i * 4 + 3]!;
        if (nx * (nx > 0 ? b.max.x : b.min.x) + ny * (ny > 0 ? b.max.y : b.min.y) + nz * (nz > 0 ? b.max.z : b.min.z) + d < 0) { out = true; break; }
        // The box holds the whole sphere of each of its objects: with its farthest corner inside, none of them can be outside this plane.
        if (all && nx * (nx > 0 ? b.min.x : b.max.x) + ny * (ny > 0 ? b.min.y : b.max.y) + nz * (nz > 0 ? b.min.z : b.max.z) + d < 0) all = 0;
      }
      if (out) continue;
      inside[c] = all;
      const dx = Math.max(b.min.x - ex, 0, ex - b.max.x), dy = Math.max(b.min.y - ey, 0, ey - b.max.y), dz = Math.max(b.min.z - ez, 0, ez - b.max.z);
      // near cells first keeps overdraw low; the integer part is the distance, the fraction the cell
      order[m++] = Math.floor(Math.sqrt(dx * dx + dy * dy + dz * dz)) + c / 65536;
    }
    const sorted = order.subarray(0, m).sort();

    const { px, py, pz, pr, protoOf, slotOf, protos } = this;
    for (let s = 0; s < m; s++) {
      const c = Math.round((sorted[s]! % 1) * 65536), objects = cells[c]!.objects, test = inside[c] ? 0 : planes;
      objects: for (let j = 0; j < objects.length; j++) {
        const o = objects[j]!;
        const x = px[o]!, y = py[o]!, z = pz[o]!, r = pr[o]!;
        for (let i = 0; i < test; i++) if (P[i * 4]! * x + P[i * 4 + 1]! * y + P[i * 4 + 2]! * z + P[i * 4 + 3]! < -r) continue objects;
        const dx = x - ex, dy = y - ey, dz = z - ez;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (ortho ? r * k < minPx : r * k < minPx * dist) continue;
        const proto = protos[protoOf[o]!]!;
        // measured from the surface of the bounding sphere: big buildings must not drop detail while the drone is at the wall
        let d = Math.max(0, dist - r) * inv;
        if (shadow) d = Math.min(Math.max(d * 1.5, coarse), Math.max(d, proto.far * 0.999));
        if (d >= proto.far) continue;
        seen++;
        const base = slotOf[o]!;
        const parts = proto.parts;
        for (let q = 0; q < parts.length; q++) {
          const p = parts[q]!;
          const geo = shadow ? p.shadow : p.geo;
          if (geo === null) continue;
          let fade = OPAQUE;
          if (shadow) { if (d < p.near || d >= p.far) continue; }
          else if (d < p.near) {
            if (d <= p.near0) continue;
            fade = 127 + Math.max(1, Math.round((127 * (d - p.near0)) / (p.near - p.near0)));
          } else if (d >= p.far0) {
            if (d >= p.far) continue;
            fade = 127 - Math.round(127 * (1 - (d - p.far0) / (p.far - p.far0)));
          }
          if (pairs === this.pairGeo.length) this.growPairs();
          this.pairGeo[pairs] = geo.id;
          this.pairWord[pairs++] = ((base + p.slot) | (fade << 24)) >>> 0;
          counts[geo.id]!++;
        }
      }
    }
    if (!shadow) this.visible = seen;

    view.ensure(G + pairs);
    const words = view.words;
    let at = G;
    for (let g = 1; g < G; g++) { words[g] = at; at += counts[g]!; }
    // Transparent geometry is filled from the back so that far instances come first
    const { pairGeo, pairWord } = this;
    const cursor = this.cursorFor(G), step = this.steps;
    for (let g = 1; g < G; g++) {
      const back = this.geos[g]?.batch.material.transparent === true;
      step[g] = back ? -1 : 1;
      cursor[g] = back ? words[g]! + counts[g]! - 1 : words[g]!;
    }
    for (let i = 0; i < pairs; i++) {
      const g = pairGeo[i]!;
      words[cursor[g]!] = pairWord[i]!;
      cursor[g]! += step[g]!;
    }
    const t = view.texture;
    t.clearUpdateRanges();
    // three.js assumes 4 components per texel in update ranges, this texture has one
    for (let row = 0; row * WIDTH < at; row++) t.addUpdateRange(row * WIDTH * 4, WIDTH * 4);
    t.needsUpdate = true;
  }
  private cursors = new Uint32Array(64);
  private steps = new Int8Array(64);
  private cursorFor(n: number): Uint32Array {
    if (this.cursors.length < n) { this.cursors = new Uint32Array(n * 2); this.steps = new Int8Array(n * 2); }
    return this.cursors;
  }
  private growPairs(): void {
    const g = new Uint16Array(this.pairGeo.length * 2); g.set(this.pairGeo); this.pairGeo = g;
    const w = new Uint32Array(this.pairWord.length * 2); w.set(this.pairWord); this.pairWord = w;
  }
  private refreshCell(cell: Cell): void {
    cell.stale = false;
    cell.box.makeEmpty();
    for (const o of cell.objects) {
      const r = this.pr[o]!;
      _box.min.set(this.px[o]! - r, this.py[o]! - r, this.pz[o]! - r);
      _box.max.set(this.px[o]! + r, this.py[o]! + r, this.pz[o]! + r);
      cell.box.union(_box);
    }
  }

  // ── picking

  /** Nearest object hit by a world-space ray, tested against the triangles of the most detailed LOD. */
  raycast(ray: THREE.Ray, maxDistance = Infinity, accept?: (o: number) => boolean): { object: number; distance: number } | null {
    let best = maxDistance;
    let hit = -1;
    const local = new THREE.Ray();
    const inverse = new THREE.Matrix4();
    const candidates: { o: number; d: number }[] = [];
    for (const cell of this.cellList) {
      if (cell.stale) this.refreshCell(cell);
      if (!cell.objects.length || !ray.intersectsBox(cell.box)) continue;
      for (const o of cell.objects) {
        _sphere.center.set(this.px[o]!, this.py[o]!, this.pz[o]!);
        _sphere.radius = this.pr[o]!;
        if (ray.intersectsSphere(_sphere) && (!accept || accept(o))) candidates.push({ o, d: Math.max(0, _sphere.center.distanceTo(ray.origin) - _sphere.radius) });
      }
    }
    candidates.sort((a, b) => a.d - b.d);
    const point = new THREE.Vector3();
    for (const { o, d } of candidates) {
      if (d > best) break;
      const proto = this.protoAt(o);
      for (const p of proto.result.parts) {
        if (p.range && p.range[0] > 0) continue;
        const m = _m2.copy(this.world[o]!);
        if (p.node !== undefined && proto.nodeMatrices[p.node]) m.multiply(proto.nodeMatrices[p.node]!);
        if (p.matrix) m.multiply(p.matrix);
        local.copy(ray).applyMatrix4(inverse.copy(m).invert());
        if (!p.geometry.boundingBox) p.geometry.computeBoundingBox();
        if (!local.intersectsBox(p.geometry.boundingBox!)) continue;
        const pos = p.geometry.getAttribute('position');
        const idx = p.geometry.index;
        const n = indexCount(p.geometry);
        for (let i = 0; i + 2 < n; i += 3) {
          _a.fromBufferAttribute(pos, idx ? idx.getX(i) : i);
          _b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1);
          _c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2);
          if (!local.intersectTriangle(_a, _b, _c, false, point)) continue;
          const dist = point.applyMatrix4(m).distanceTo(ray.origin);
          if (dist < best) { best = dist; hit = o; }
        }
      }
    }
    return hit < 0 ? null : { object: hit, distance: best };
  }

  stats(): { objects: number; visible: number; batches: number; geometries: number; protos: number; slots: number } {
    return { objects: this.objectCount, visible: this.visible, batches: this.batches.size, geometries: this.geos.length - 1 - this.freeGeos.length, protos: this.protos.length - this.freeProtos.length, slots: this.slotCount };
  }

  dispose(): void {
    for (const b of this.batches.values()) b.destroy();
    this.batches.clear();
    for (const v of this.views) v.texture.dispose();
    this.views = [];
    this.matrices.dispose();
    this.depthMaterial.dispose();
    this.shadowMaterials.single.dispose();
    this.shadowMaterials.double.dispose();
    this.protos = [];
    this.freeProtos = [];
    this.geos = [null];
    this.freeGeos = [];
    this.geoCache.clear();
    this.cells.clear();
    this.cellList = [];
    this.root.removeFromParent();
    if (active && !active.parent) active = null;
  }
}

const WHITE = new THREE.Color(1, 1, 1);
const _v = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _box = new THREE.Box3();
const _sphere = new THREE.Sphere();

function isUnrotated(m: THREE.Matrix4): boolean {
  const e = m.elements;
  return e[0]! > 0 && e[5]! > 0 && e[10]! > 0 && Math.abs(e[1]!) + Math.abs(e[2]!) + Math.abs(e[4]!) + Math.abs(e[6]!) + Math.abs(e[8]!) + Math.abs(e[9]!) < 1e-5;
}
const IDENTITY = new THREE.Matrix4();
const isIdentity = (m: THREE.Matrix4): boolean => m.equals(IDENTITY);
