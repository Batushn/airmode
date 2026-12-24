// Quadtree over the global lattice. Every frame it lists the patches of the ground: one instanced draw for the view, one for the shadows.
import * as THREE from 'three';

export interface LodSource {
  /** Samples per side of the playable square, cell size. */
  n: number; cell: number;
  /** Conservative height range of a lattice square, may be approximate outside the playable square. */
  bounds(x: number, z: number, size: number, out: [number, number]): void;
}

const MAX_PATCHES = 1600;
/** Horizontal distances up to which patches are drawn into shadow maps of increasing size. */
const SHADOW_STEPS = [140, 260, 560, 1500];

/** Patch with `quads` cells per side, diagonal from (x, z) to (x + 1, z + 1) as in the collision mesh. */
function patchGeometry(quads: number): THREE.InstancedBufferGeometry {
  const s = quads + 1;
  const pos = new Float32Array(s * s * 3);
  for (let z = 0; z < s; z++) for (let x = 0; x < s; x++) { pos[(z * s + x) * 3] = x; pos[(z * s + x) * 3 + 1] = z; }
  const idx = new Uint16Array(quads * quads * 6);
  let k = 0;
  for (let z = 0; z < quads; z++) for (let x = 0; x < quads; x++) {
    const a = z * s + x, b = a + 1, c = a + s, d = c + 1;
    idx[k++] = a; idx[k++] = d; idx[k++] = b; idx[k++] = a; idx[k++] = c; idx[k++] = d;
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.setAttribute('terPatch', new THREE.InstancedBufferAttribute(new Float32Array(MAX_PATCHES * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  return g;
}

export class PatchLod {
  readonly quads: number;
  readonly view: THREE.InstancedBufferGeometry;
  readonly shadow: THREE.InstancedBufferGeometry;
  /** Distance up to which the collision resolution is drawn. */
  readonly near: number;
  readonly morphStart = 0.8;
  /** Patches per shadow step, see `shadowCount`. */
  private readonly shadowEnd = new Int32Array(SHADOW_STEPS.length);
  private readonly shadowTmp: Float32Array[] = SHADOW_STEPS.map(() => new Float32Array(MAX_PATCHES * 4));
  private readonly shadowN = new Int32Array(SHADOW_STEPS.length);
  private readonly origin: number;
  private readonly top: number;
  private readonly planes = new Float32Array(24);
  private readonly frustum = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private readonly cache = new Map<number, [number, number]>();
  private readonly tmp: [number, number] = [0, 0];
  private count = 0;
  private cx = 0; private cy = 0; private cz = 0;
  private half = 0;

  /** `reach` is the finest range in cells, `extent` the side of the whole ground in metres. */
  constructor(private readonly src: LodSource, reach: number, extent: number) {
    // Smaller patches follow a small range more closely; below 38 cells the morph could not finish within a patch
    const cells = Math.max(38, reach);
    this.quads = cells >= 76 ? 16 : 8;
    this.near = cells * src.cell;
    const inner = src.n - 1;
    let m = inner;
    while (m * src.cell < extent) m *= 2;
    this.origin = -(m - inner) / 2;
    this.top = Math.round(Math.log2(m / this.quads));
    this.half = (inner * src.cell) / 2;
    this.view = patchGeometry(this.quads);
    this.shadow = patchGeometry(this.quads);
  }

  get patches(): number { return this.count; }

  /** Forgets the height ranges of changed ground (lattice range), or all. */
  invalidate(x0 = -1e9, z0 = -1e9, x1 = 1e9, z1 = 1e9): void {
    if (x0 <= -1e9) { this.cache.clear(); return; }
    for (const k of this.cache.keys()) {
      const level = Math.floor(k / 2 ** 44), rest = k - level * 2 ** 44, i = Math.floor(rest / 2 ** 22), j = rest - i * 2 ** 22;
      const s = this.quads * 2 ** level, x = this.origin + i * s, z = this.origin + j * s;
      if (x <= x1 && z <= z1 && x + s >= x0 && z + s >= z0) this.cache.delete(k);
    }
  }

  update(camera: THREE.Camera, eye: THREE.Vector3): void {
    this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.matrix, camera.coordinateSystem, (camera as { reversedDepth?: boolean }).reversedDepth);
    for (let i = 0; i < 6; i++) {
      const p = this.frustum.planes[i];
      this.planes[i * 4] = p.normal.x; this.planes[i * 4 + 1] = p.normal.y; this.planes[i * 4 + 2] = p.normal.z;
      // the far plane never hides the horizon, its scenery is clamped to it
      this.planes[i * 4 + 3] = i >= 4 ? 1e12 : p.constant;
    }
    this.cx = eye.x; this.cy = eye.y; this.cz = eye.z;
    this.count = 0;
    this.shadowN.fill(0);
    this.visit(this.top, 0, 0, false);
    const attr = this.view.getAttribute('terPatch') as THREE.InstancedBufferAttribute;
    attr.clearUpdateRanges(); attr.addUpdateRange(0, this.count * 4); attr.needsUpdate = true;
    this.view.instanceCount = this.count;

    const sh = this.shadow.getAttribute('terPatch') as THREE.InstancedBufferAttribute;
    let at = 0;
    for (let s = 0; s < SHADOW_STEPS.length; s++) {
      const c = Math.min(this.shadowN[s], MAX_PATCHES - at), a = sh.array as Float32Array, t = this.shadowTmp[s];
      for (let i = 0; i < c * 4; i++) a[at * 4 + i] = t[i];
      at += c;
      this.shadowEnd[s] = at;
    }
    sh.clearUpdateRanges(); sh.addUpdateRange(0, at * 4); sh.needsUpdate = true;
    this.shadow.instanceCount = 0;
  }

  /** Number of leading shadow patches that matter for a shadow camera covering `radius` metres. */
  shadowCount(radius: number): number {
    const reach = radius * 1.6 + 90;
    for (let s = 0; s < SHADOW_STEPS.length; s++) if (reach <= SHADOW_STEPS[s]) return this.shadowEnd[s];
    return this.shadowEnd[SHADOW_STEPS.length - 1];
  }

  private visit(level: number, i: number, j: number, inside: boolean): void {
    const step = 2 ** level, s = this.quads * step, cell = this.src.cell;
    const x = this.origin + i * s, z = this.origin + j * s;
    const key = level * 2 ** 44 + i * 2 ** 22 + j;
    let b = this.cache.get(key);
    if (!b) { this.src.bounds(x, z, s, this.tmp); b = [this.tmp[0], this.tmp[1]]; this.cache.set(key, b); }
    const x0 = x * cell - this.half, z0 = z * cell - this.half, x1 = x0 + s * cell, z1 = z0 + s * cell, y0 = b[0], y1 = b[1];
    const dx = Math.max(x0 - this.cx, 0, this.cx - x1), dz = Math.max(z0 - this.cz, 0, this.cz - z1), dy = Math.max(y0 - this.cy, 0, this.cy - y1);
    const flat = Math.sqrt(dx * dx + dz * dz);
    let seen = true, all = inside;
    if (!inside) {
      all = true;
      const p = this.planes;
      for (let k = 0; k < 24; k += 4) {
        const nx = p[k], ny = p[k + 1], nz = p[k + 2], d = p[k + 3];
        if (nx * (nx > 0 ? x1 : x0) + ny * (ny > 0 ? y1 : y0) + nz * (nz > 0 ? z1 : z0) + d < 0) { seen = false; break; }
        if (all && nx * (nx > 0 ? x0 : x1) + ny * (ny > 0 ? y0 : y1) + nz * (nz > 0 ? z0 : z1) + d < 0) all = false;
      }
    }
    if (!seen && flat > SHADOW_STEPS[SHADOW_STEPS.length - 1]) return;
    if (level > 0 && Math.sqrt(dx * dx + dy * dy + dz * dz) < this.near * step * 0.5) {
      // near children first, the depth test then rejects what hills hide
      const a = this.cx > (x0 + x1) / 2 ? 1 : 0, c = this.cz > (z0 + z1) / 2 ? 1 : 0;
      this.visit(level - 1, i * 2 + a, j * 2 + c, seen && all);
      this.visit(level - 1, i * 2 + 1 - a, j * 2 + c, seen && all);
      this.visit(level - 1, i * 2 + a, j * 2 + 1 - c, seen && all);
      this.visit(level - 1, i * 2 + 1 - a, j * 2 + 1 - c, seen && all);
      return;
    }
    if (seen && this.count < MAX_PATCHES) {
      const a = (this.view.getAttribute('terPatch') as THREE.InstancedBufferAttribute).array as Float32Array, o = this.count++ * 4;
      a[o] = x; a[o + 1] = z; a[o + 2] = step; a[o + 3] = level;
    }
    for (let k = 0; k < SHADOW_STEPS.length; k++) if (flat <= SHADOW_STEPS[k]) {
      const o = this.shadowN[k]++ * 4, t = this.shadowTmp[k];
      if (o < t.length) { t[o] = x; t[o + 1] = z; t[o + 2] = step; t[o + 3] = level; } else this.shadowN[k]--;
      break;
    }
  }

  dispose(): void { this.view.dispose(); this.shadow.dispose(); }
}
