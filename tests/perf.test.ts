// Optimizations that must not change the picture: the copy into instance batches, skipped empty draws, the light meter's 16 bits.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { isEmpty } from '../src/render/engine';
import { meanOf } from '../src/render/meter';
import { composeMatrix } from '../src/world/gates';
import { InstanceSystem } from '../src/world/instancing';
import { CarBody } from '../src/world/prefabs/urban/lib/carbody';

type Arrays = Map<string, { l: { itemSize: number; normalized: boolean; ctor: string; fill: number }; a: Float32Array | Int8Array | Uint8Array }>;
const _n3 = new THREE.Matrix3();
/** The copy as it was before, through getX() and friends: the reference. */
function reference(s: { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 | null }, arrays: Arrays, index: Uint16Array | Uint32Array, v0: number, i0: number): void {
  const g = s.geometry, n = g.getAttribute('position').count, m = s.matrix?.elements, nm = s.matrix ? _n3.getNormalMatrix(s.matrix).elements.slice() : null;
  for (const [name, { l, a }] of arrays) {
    const src = g.getAttribute(name) as THREE.BufferAttribute | undefined;
    if (!src) continue;
    const q = l.ctor === 'i8' ? 127 : l.ctor === 'u8' ? 255 : 1;
    if (name === 'position') {
      for (let i = 0, o = v0 * 3; i < n; i++, o += 3) {
        const x = src.getX(i), y = src.getY(i), z = src.getZ(i);
        if (m) { a[o] = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!; a[o + 1] = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!; a[o + 2] = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!; } else { a[o] = x; a[o + 1] = y; a[o + 2] = z; }
      }
    } else if (name === 'normal' || name === 'tangent') {
      const rot = name === 'normal' ? nm : m ? _n3.setFromMatrix4(s.matrix!).elements : null;
      for (let i = 0, o = v0 * 4; i < n; i++, o += 4) {
        let x = src.getX(i), y = src.getY(i), z = src.getZ(i);
        if (rot) { const rx = rot[0]! * x + rot[3]! * y + rot[6]! * z, ry = rot[1]! * x + rot[4]! * y + rot[7]! * z, rz = rot[2]! * x + rot[5]! * y + rot[8]! * z; x = rx; y = ry; z = rz; }
        const k = 127 / (Math.hypot(x, y, z) || 1);
        a[o] = Math.round(x * k); a[o + 1] = Math.round(y * k); a[o + 2] = Math.round(z * k);
        a[o + 3] = src.itemSize > 3 ? Math.round(src.getW(i) * 127) : 0;
      }
    } else if (l.ctor === 'f32' && !src.normalized && src.array instanceof Float32Array && !(src as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute && src.itemSize === l.itemSize) {
      a.set(src.array.subarray(0, n * l.itemSize), v0 * l.itemSize);
    } else {
      const k = Math.min(l.itemSize, src.itemSize);
      for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) a[(v0 + i) * l.itemSize + c] = q === 1 ? src.getComponent(i, c) : Math.round(THREE.MathUtils.clamp(src.getComponent(i, c), -1, 1) * q);
    }
  }
  const flip = s.matrix !== null && s.matrix.determinant() < 0, idx = g.index, cnt = g.index?.count ?? n;
  if (idx) for (let i = 0; i < cnt; i++) index[i0 + i] = idx.getX(i) + v0; else for (let i = 0; i < cnt; i++) index[i0 + i] = i + v0;
  if (flip) for (let i = i0; i + 2 < i0 + cnt; i += 3) { const t = index[i]!; index[i] = index[i + 1]!; index[i + 1] = t; }
}

describe('copy into instance batches', () => {
  const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1; })();
  const fill = <T extends THREE.TypedArray>(a: T, f: () => number): T => { for (let i = 0; i < a.length; i++) a[i] = f(); return a; };
  const shapes = (): THREE.BufferGeometry[] => {
    const n = 300, out: THREE.BufferGeometry[] = [];
    // plain floats, quantized normals with a w, an index
    const a = new THREE.BufferGeometry();
    a.setAttribute('position', new THREE.BufferAttribute(fill(new Float32Array(n * 3), () => rnd() * 40), 3));
    a.setAttribute('normal', new THREE.BufferAttribute(fill(new Int8Array(n * 4), () => Math.round(rnd() * 127)), 4, true));
    a.setAttribute('uv', new THREE.BufferAttribute(fill(new Float32Array(n * 2), rnd), 2));
    a.setAttribute('color', new THREE.BufferAttribute(fill(new Uint8Array(n * 3), () => Math.floor((rnd() + 1) * 127.9)), 3, true));
    a.setIndex(new THREE.BufferAttribute(fill(new Uint16Array(n * 3), () => Math.floor((rnd() + 1) * 149.9)), 1));
    out.push(a);
    // interleaved position and uv, float normals and tangents, no index
    const b = new THREE.BufferGeometry(), ib = new THREE.InterleavedBuffer(fill(new Float32Array(n * 5), () => rnd() * 3), 5);
    b.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
    b.setAttribute('uv', new THREE.InterleavedBufferAttribute(ib, 2, 3));
    b.setAttribute('normal', new THREE.BufferAttribute(fill(new Float32Array(n * 3), rnd), 3));
    b.setAttribute('tangent', new THREE.BufferAttribute(fill(new Float32Array(n * 4), () => (rnd() > 0 ? 1 : -1) * Math.abs(rnd())), 4));
    out.push(b);
    // normalized 16 bit uv into a float layout, float colours into bytes
    const c = new THREE.BufferGeometry();
    c.setAttribute('position', new THREE.BufferAttribute(fill(new Float32Array(n * 3), () => rnd() * 1000), 3));
    c.setAttribute('normal', new THREE.BufferAttribute(fill(new Int16Array(n * 3), () => Math.round(rnd() * 32767)), 3, true));
    c.setAttribute('uv', new THREE.BufferAttribute(fill(new Uint16Array(n * 2), () => Math.floor((rnd() + 1) * 32767)), 2, true));
    c.setAttribute('color', new THREE.BufferAttribute(fill(new Float32Array(n * 4), () => rnd() * 1.2), 4));
    out.push(c);
    return out;
  };
  const layout = (n: number): Arrays => new Map([
    ['position', { l: { itemSize: 3, normalized: false, ctor: 'f32', fill: 0 }, a: new Float32Array(n * 3) }],
    ['normal', { l: { itemSize: 4, normalized: true, ctor: 'i8', fill: 0 }, a: new Int8Array(n * 4) }],
    ['tangent', { l: { itemSize: 4, normalized: true, ctor: 'i8', fill: 0 }, a: new Int8Array(n * 4) }],
    ['uv', { l: { itemSize: 2, normalized: false, ctor: 'f32', fill: 0 }, a: new Float32Array(n * 2) }],
    ['color', { l: { itemSize: 4, normalized: true, ctor: 'u8', fill: 255 }, a: new Uint8Array(n * 4).fill(255) }],
  ]);

  it('writes exactly what getX() and friends gave, for every kind of attribute and frame', () => {
    const sys = new InstanceSystem(24), box = new THREE.BoxGeometry();
    const proto = sys.addProto({ parts: [{ geometry: box, material: new THREE.MeshStandardMaterial() }], colliders: [], bounds: new THREE.Box3().setFromBufferAttribute(box.getAttribute('position') as THREE.BufferAttribute) });
    sys.add(proto, composeMatrix([0, 0, 0]));
    sys.flush();
    const batch = sys.root.children.find((c) => (c as { geos?: unknown }).geos) as unknown as { write: (...a: unknown[]) => void; vertexUsed: number; indexUsed: number };
    const frames = [null, composeMatrix([3, -2, 7], [20, 135, -40], 1.7), new THREE.Matrix4().makeScale(-1, 2, 0.5).setPosition(4, 0, 1)];
    let checked = 0;
    for (const g of shapes()) for (const matrix of frames) {
      const n = g.getAttribute('position').count, cnt = g.index?.count ?? n, v0 = 11, i0 = 5;
      const mine = layout(n + v0), theirs = layout(n + v0), a = new Uint32Array(cnt + i0), b = new Uint32Array(cnt + i0);
      batch.vertexUsed = v0; batch.indexUsed = i0;
      batch.write({ geometry: g, matrix }, mine, a);
      reference({ geometry: g, matrix }, theirs, b, v0, i0);
      for (const [name, { a: x }] of mine) { expect(Array.from(x), name).toEqual(Array.from(theirs.get(name)!.a)); checked += x.length; }
      expect(Array.from(a)).toEqual(Array.from(b));
    }
    expect(checked).toBeGreaterThan(30000);
    sys.dispose();
  });
});

describe('draws left out', () => {
  const geo = new THREE.BufferGeometry();
  it('only skips what would draw no instance', () => {
    expect(isEmpty(Object.assign(new THREE.Mesh(), { isBatchedMesh: true, _multiDrawCount: 0 }), geo)).toBe(true);
    expect(isEmpty(Object.assign(new THREE.Mesh(), { isBatchedMesh: true, _multiDrawCount: 3 }), geo)).toBe(false);
    const im = new THREE.InstancedMesh(geo, undefined, 4);
    expect(isEmpty(im, geo)).toBe(false);
    im.count = 0;
    expect(isEmpty(im, geo)).toBe(true);
    const ig = new THREE.InstancedBufferGeometry();
    expect(isEmpty(new THREE.Mesh(ig), ig)).toBe(false); // Infinity: as many as the attributes hold
    ig.instanceCount = 0;
    expect(isEmpty(new THREE.Mesh(ig), ig)).toBe(true);
    expect(isEmpty(new THREE.Mesh(geo), geo)).toBe(false);
  });
});

describe('light meter', () => {
  it('gives back the mean in stops to a third of a thousandth', () => {
    for (const m of [-12, -7.25, -2.01965, -0.5, 0, 0.12345, 3.3, 8]) {
      const q = Math.floor(Math.min(1, Math.max(0, (m + 12) / 20)) * 65535 + 0.5);
      const bits = Array.from({ length: 16 }, (_, i) => ((q >> i) & 1) === 1);
      expect(Math.abs(meanOf(bits) - m)).toBeLessThan(20 / 65535 / 2 + 1e-9);
    }
  });
});

describe('car bodies', () => {
  it('builds one body per model and answers the same as a fresh one', () => {
    const spec = { L: 4.2, W: 1.8, H: 1.45, xf: 0.85, xr: 3.4, R: 0.32, tyre: 0.2, body: [[0, 0.45], [0.2, 0.75], [1.2, 0.95], [3.8, 1], [4.2, 0.6]] as [number, number][], green: [[1.3, 0.9], [1.9, 1.4], [3.2, 1.42], [3.9, 0.95]] as [number, number][], gw: [0.8, 0.62] as [number, number], gy: [0.95, 1.42] as [number, number], nose: 0.12, tail: 0.08, belt: 0.95 };
    const a = CarBody.of(spec);
    expect(CarBody.of(spec)).toBe(a);
    const fresh = new CarBody(spec);
    for (const [x, y, z] of [[0.1, 0.5, 0.2], [2, 1.2, 0.7], [3.9, 0.8, -0.3], [1.5, 0.3, 0.9]] as const) expect(a.sdf(x, y, z)).toBe(fresh.sdf(x, y, z));
  });
});
