// Helpers that only change how a prefab is drawn, never what it looks like.
// - pieces(): cuts a large landmark into boxes. Each piece is culled and picks its level of detail on its own, so the west front no longer draws
//   in full as soon as its 60 m bounding sphere touches the view. The landmark is built once per context. Triangles that cross a cut are clipped
//   there and their attributes interpolated, so the pieces meet without gaps or overlaps. Colliders, lights and openings go to the piece that holds
//   their centre.
// - tamed(): a shared prefab under a new id, with its parts changed after the build (a shorter view range, a cheaper shadow).
import * as THREE from 'three';
import type { ColliderDef, PrefabContext, PrefabDef, PrefabParams, PrefabPart, PrefabResult } from '../../core/types';
import { getPrefab } from '../../world/prefabs/registry';
import { L, pNum } from '../../world/prefabs/urban/lib/def';

export interface Cuts { x?: number[]; y?: number[]; z?: number[] }

/** Number of pieces for these cuts. */
export const pieceCount = (c: Cuts): number => ((c.x?.length ?? 0) + 1) * ((c.y?.length ?? 0) + 1) * ((c.z?.length ?? 0) + 1);

/** The prefab with a `piece` parameter: -1 (default) is the whole, 0 … pieceCount-1 one box of the grid given by the cuts (x fastest, then y, then z). */
export function pieces(d: PrefabDef, cuts: Cuts): PrefabDef {
  const xs = [-Infinity, ...(cuts.x ?? []), Infinity], ys = [-Infinity, ...(cuts.y ?? []), Infinity], zs = [-Infinity, ...(cuts.z ?? []), Infinity];
  const nx = xs.length - 1, ny = ys.length - 1, n = pieceCount(cuts);
  const cache = new WeakMap<PrefabContext, Map<string, PrefabResult>>();
  return {
    ...d,
    params: [...(d.params ?? []), pNum('piece', ['Piece', 'Parça'], -1, -1, n - 1)],
    build(ctx: PrefabContext, p: PrefabParams): PrefabResult {
      const i = Math.round(Number(p.piece ?? -1));
      if (!(i >= 0 && i < n)) return d.build(ctx, p);
      const rest = { ...p };
      delete rest.piece;
      const key = JSON.stringify(rest);
      let byKey = cache.get(ctx);
      if (!byKey) cache.set(ctx, (byKey = new Map()));
      let whole = byKey.get(key);
      if (!whole) byKey.set(key, (whole = d.build(ctx, rest)));
      const ix = i % nx, iy = Math.floor(i / nx) % ny, iz = Math.floor(i / (nx * ny));
      return clipResult(whole, [xs[ix]!, ys[iy]!, zs[iz]!], [xs[ix + 1]!, ys[iy + 1]!, zs[iz + 1]!]);
    },
  };
}

type V3 = [number, number, number];
const inBox = (p: V3, lo: V3, hi: V3): boolean => p[0] >= lo[0] && p[0] < hi[0] && p[1] >= lo[1] && p[1] < hi[1] && p[2] >= lo[2] && p[2] < hi[2];
const _v = new THREE.Vector3();
const _b = new THREE.Box3();

function clipResult(r: PrefabResult, lo: V3, hi: V3): PrefabResult {
  const parts: PrefabPart[] = [], bounds = new THREE.Box3();
  for (const q of r.parts) {
    const m = q.matrix ?? null, geometry = clip(q.geometry, m, lo, hi);
    if (!geometry) continue;
    const part: PrefabPart = { ...q, geometry };
    if (q.caster) {
      const caster = clip(q.caster, m, lo, hi);
      if (caster) part.caster = caster; else { delete part.caster; part.castShadow = false; }
    }
    parts.push(part);
    geometry.computeBoundingBox();
    _b.copy(geometry.boundingBox!);
    if (m) _b.applyMatrix4(m);
    bounds.union(_b);
  }
  const centre = (c: ColliderDef): V3 => {
    if (c.shape !== 'mesh') return c.pos;
    c.geometry.computeBoundingBox();
    c.geometry.boundingBox!.getCenter(_v);
    if (c.matrix) _v.applyMatrix4(c.matrix);
    return [_v.x, _v.y, _v.z];
  };
  return {
    ...r,
    parts,
    colliders: r.colliders.filter((c) => inBox(centre(c), lo, hi)),
    openings: r.openings?.filter((o) => inBox(o.pos, lo, hi)),
    lights: r.lights?.filter((l) => inBox(l.pos, lo, hi)),
    bounds,
  };
}

/** The part of a triangle mesh inside [lo, hi) of the prefab frame (positions are moved by m first). The same geometry if all of it is inside, null if none. */
function clip(g: THREE.BufferGeometry, m: THREE.Matrix4 | null, lo: V3, hi: V3): THREE.BufferGeometry | null {
  const pos = g.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!pos || pos.count === 0) return null;
  const n = pos.count, P = new Float64Array(n * 3), min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    _v.fromBufferAttribute(pos, i);
    if (m) _v.applyMatrix4(m);
    P[i * 3] = _v.x; P[i * 3 + 1] = _v.y; P[i * 3 + 2] = _v.z;
    for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]!; if (v < min[k]!) min[k] = v; if (v > max[k]!) max[k] = v; }
  }
  if (min[0] >= lo[0] && max[0] < hi[0] && min[1] >= lo[1] && max[1] < hi[1] && min[2] >= lo[2] && max[2] < hi[2]) return g;
  for (let k = 0; k < 3; k++) if (max[k]! < lo[k]! || min[k]! >= hi[k]!) return null;

  const names = Object.keys(g.attributes), attrs = names.map((k) => g.getAttribute(k) as THREE.BufferAttribute), sizes = attrs.map((a) => a.itemSize);
  const width = sizes.reduce((s, v) => s + v, 0);
  // Output vertices: the old ones that are used (remapped), then the new ones where an edge crosses a cut
  const remap = new Int32Array(n).fill(-1), oldOf: number[] = [], fresh: number[] = [];
  const use = (i: number): number => { if (remap[i]! < 0) { remap[i] = oldOf.length; oldOf.push(i); } return remap[i]!; };
  const values = (v: Vert, out: number[]): void => {
    if (v.i >= 0) { for (let a = 0; a < attrs.length; a++) for (let k = 0; k < sizes[a]!; k++) out.push(attrs[a]!.getComponent(v.i, k)); }
    else for (let k = 0; k < width; k++) out.push(fresh[v.f * width + k]!);
  };
  interface Vert { i: number; f: number; p: V3 }
  const ta: number[] = [], tb: number[] = [];
  const cut = (a: Vert, b: Vert, t: number): Vert => {
    ta.length = 0; tb.length = 0; values(a, ta); values(b, tb);
    const f = fresh.length / width;
    for (let k = 0; k < width; k++) fresh.push(ta[k]! + (tb[k]! - ta[k]!) * t);
    const p: V3 = [a.p[0] + (b.p[0] - a.p[0]) * t, a.p[1] + (b.p[1] - a.p[1]) * t, a.p[2] + (b.p[2] - a.p[2]) * t];
    return { i: -1, f, p };
  };
  const index = g.index, tris = index ? index.count / 3 : n / 3, out: [Vert, Vert, Vert][] = [];
  const vert = (i: number): Vert => ({ i, f: -1, p: [P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!] });
  for (let t = 0; t < tris; t++) {
    const a = index ? index.getX(t * 3) : t * 3, b = index ? index.getX(t * 3 + 1) : t * 3 + 1, c = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    let poly: Vert[] = [vert(a), vert(b), vert(c)];
    if (poly.every((v) => inBox(v.p, lo, hi))) { out.push(poly as [Vert, Vert, Vert]); continue; }
    for (let k = 0; k < 3 && poly.length; k++) for (const [bound, side] of [[lo[k]!, 1], [hi[k]!, -1]] as const) {
      if (!Number.isFinite(bound) || !poly.length) continue;
      const next: Vert[] = [];
      for (let j = 0; j < poly.length; j++) {
        const p0 = poly[j]!, p1 = poly[(j + 1) % poly.length]!, d0 = (p0.p[k]! - bound) * side, d1 = (p1.p[k]! - bound) * side;
        if (d0 >= 0) next.push(p0);
        if ((d0 >= 0) !== (d1 >= 0)) next.push(cut(p0, p1, d0 / (d0 - d1)));
      }
      poly = next;
    }
    for (let j = 1; j + 1 < poly.length; j++) out.push([poly[0]!, poly[j]!, poly[j + 1]!]);
  }
  if (!out.length) return null;
  // Number the output: used old vertices first, fresh ones after them
  const idx: number[] = [];
  for (const tri of out) for (const v of tri) idx.push(v.i >= 0 ? use(v.i) : -1 - v.f);
  const base = oldOf.length, count = base + fresh.length / width;
  const geo = new THREE.BufferGeometry();
  let off = 0;
  for (let a = 0; a < attrs.length; a++) {
    const src = attrs[a]!, size = sizes[a]!, Arr = src.array.constructor as new (n: number) => THREE.TypedArray, arr = new Arr(count * size);
    const int = !(arr instanceof Float32Array || arr instanceof Float64Array), attr = new THREE.BufferAttribute(arr, size, src.normalized);
    // getComponent and setComponent both work on normalized values, so integer attributes come back as they were
    for (let j = 0; j < base; j++) for (let k = 0; k < size; k++) attr.setComponent(j, k, src.getComponent(oldOf[j]!, k));
    for (let j = base; j < count; j++) for (let k = 0; k < size; k++) { const v = fresh[(j - base) * width + off + k]!; attr.setComponent(j, k, int && !src.normalized ? Math.round(v) : v); }
    if (names[a] === 'normal') for (let j = base; j < count; j++) { _v.fromBufferAttribute(attr, j).normalize(); attr.setXYZ(j, _v.x, _v.y, _v.z); }
    geo.setAttribute(names[a]!, attr);
    off += size;
  }
  const I = count > 65535 ? new Uint32Array(idx.length) : new Uint16Array(idx.length);
  for (let j = 0; j < idx.length; j++) I[j] = idx[j]! >= 0 ? idx[j]! : base - 1 - idx[j]!;
  geo.setIndex(new THREE.BufferAttribute(I, 1));
  geo.userData = { ...g.userData };
  return geo;
}

/** A prefab of the registry under a new id, its parts changed by `fix` after every build. */
export function tamed(id: string, src: string, name: [string, string], fix: (parts: PrefabPart[], p: PrefabParams) => PrefabPart[]): PrefabDef {
  const of = (): PrefabDef => { const d = getPrefab(src); if (!d) throw new Error(`${id}: no prefab ${src}`); return d; };
  return {
    id,
    name: L(name),
    category: 'urban',
    tags: ['strasbourg'],
    get params() { return of().params; },
    needs: (p) => of().needs?.(p) ?? {},
    build(ctx, p) { const r = of().build(ctx, p); return { ...r, parts: fix(r.parts, p) }; },
  };
}

/**
 * Cheaper shadows by level of detail. `starts` are the near ends of the levels of the prefab (0, then where each coarser level begins). Each level in
 * `coarser` stops throwing its own shadow and throws that of the next level instead, merged into one shadow-only mesh: in the shadow cascades a timber
 * or a window sill is less than a texel. With `cap` the last level throws no shadow from there on: with the sun 7° high a house more than its shadow's
 * length beyond the last cascade cannot reach it. Glass and snow never go into these. Parts outside the levels are left as they are.
 */
export function castLods(d: PrefabDef, o: { starts: number[]; coarser: number[]; cap?: number }): PrefabDef {
  const { starts } = o, last = starts.length - 1;
  return {
    ...d,
    build(ctx: PrefabContext, p: PrefabParams): PrefabResult {
      const r = d.build(ctx, p);
      const level = (q: PrefabPart): number => (q.range && !q.shadowOnly && q.node === undefined ? starts.indexOf(q.range[0]) : -1);
      const casts = (q: PrefabPart): boolean => { const n = (q.material as { name?: string }).name ?? ''; return q.castShadow !== false && n !== 'window' && !n.startsWith('snow'); };
      const end = (i: number): number => (i < last ? starts[i + 1]! : Infinity);
      const quiet = new Set<number>(o.coarser), parts: PrefabPart[] = [];
      if (o.cap !== undefined) quiet.add(last);
      for (const q of r.parts) parts.push(quiet.has(level(q)) && q.castShadow !== false ? { ...q, castShadow: false } : q);
      for (const i of quiet) {
        const src = i === last ? last : i + 1, from = r.parts.filter((q) => level(q) === src && casts(q));
        const geometry = positions(from);
        if (geometry) parts.push({ geometry, material: from[0]!.material, shadowOnly: true, castShadow: true, receiveShadow: false, range: [starts[i]!, i === last ? o.cap! : end(i)] });
      }
      return { ...r, parts };
    },
  };
}

/** The triangles of these parts in one geometry, positions only, in the frame of the prefab. */
function positions(parts: PrefabPart[]): THREE.BufferGeometry | null {
  let nv = 0, ni = 0;
  for (const q of parts) { nv += q.geometry.getAttribute('position').count; ni += q.geometry.index ? q.geometry.index.count : q.geometry.getAttribute('position').count; }
  if (!ni) return null;
  const pos = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, k = 0;
  for (const q of parts) {
    const a = q.geometry.getAttribute('position'), ix = q.geometry.index;
    for (let i = 0; i < a.count; i++) { _v.fromBufferAttribute(a, i); if (q.matrix) _v.applyMatrix4(q.matrix); pos[(v + i) * 3] = _v.x; pos[(v + i) * 3 + 1] = _v.y; pos[(v + i) * 3 + 2] = _v.z; }
    if (ix) for (let i = 0; i < ix.count; i++) idx[k++] = v + ix.getX(i); else for (let i = 0; i < a.count; i++) idx[k++] = v + i;
    v += a.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
