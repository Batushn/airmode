// The stone of the canyon as text: quantised, predicted from the triangle, deflated, base64. Written by bake/pack.ts, read by prefabs.ts.
import { deflateSync, inflateSync } from 'fflate';

/** One level of detail of one tile. Positions in metres relative to the corner of the tile, colour with occlusion in it, dirt in the fourth byte. */
export interface Chunk { position: Float32Array; normal: Int8Array; color: Uint8Array; index: Uint32Array }
export interface Tile { key: string; x: number; z: number; levels: Chunk[] }
/** Steps per metre. Tiles share their border, so the lattice is the same for all of them. */
const Q = 80, NQ = 28, CQ = 42;

export function toText(b: Uint8Array): string { let s = ''; for (let i = 0; i < b.length; i += 8190) s += btoa(String.fromCharCode(...b.subarray(i, i + 8190))); return s; }
export function fromText(s: string): Uint8Array { const t = atob(s.trim()), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; }

const zig = (v: number): number => (v << 1) ^ (v >> 31), zag = (v: number): number => (v >>> 1) ^ -(v & 1);
/** x y z, two of the octahedral normal, r g b dirt: every vertex as whole numbers. */
const W = 9;
/**
 * Walks the triangles; `each(v, a, b)` is called once per vertex in the order of first use with one or two vertices of the same triangle that are known
 * already (-1 for none). Their mean is the prediction.
 */
function walk(index: ArrayLike<number>, n: number, each: (v: number, a: number, b: number) => void): void {
  const seen = new Uint8Array(n); let last = -1;
  for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) {
    const v = index[i + k]!; if (seen[v]) continue;
    const p = index[i + ((k + 1) % 3)]!, q = index[i + ((k + 2) % 3)]!, a = seen[p] ? p : seen[q] ? q : last, b = seen[p] && seen[q] ? q : -1;
    each(v, a, b); seen[v] = 1; last = v;
  }
}
export interface Source { key: string; x: number; z: number; y: number; levels: { position: ArrayLike<number>; normal: ArrayLike<number>; color: ArrayLike<number>; index: ArrayLike<number> }[] }
/** Vertices have to come in the order of their first use. */
export function encode(tiles: Source[]): string {
  const head: (string | number)[][] = [], hi: number[][] = [[], [], []], plane: number[][] = Array.from({ length: W }, () => []), idx: number[] = [];
  for (const t of tiles) {
    const h: (string | number)[] = [t.key, t.x, t.z, t.y];
    for (const l of t.levels) {
      const n = l.position.length / 3, q = new Int32Array(n * W); h.push(n, l.index.length / 3);
      for (let i = 0; i < n; i++) {
        [t.x, t.y, t.z].forEach((o, k) => { q[i * W + k] = Math.round((l.position[i * 3 + k]! - o) * Q); });
        const x = l.normal[i * 3]!, y = l.normal[i * 3 + 1]!, z = l.normal[i * 3 + 2]!, s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let a = x / s, b = z / s;
        if (y < 0) { const u = (1 - Math.abs(b)) * (a < 0 ? -1 : 1), v = (1 - Math.abs(a)) * (b < 0 ? -1 : 1); a = u; b = v; }
        q[i * W + 3] = Math.round(a * NQ); q[i * W + 4] = Math.round(b * NQ);
        for (let k = 0; k < 4; k++) q[i * W + 5 + k] = Math.max(0, Math.min(CQ, Math.round(l.color[i * 4 + k]! * CQ)));
      }
      walk(l.index, n, (v, a, b) => { for (let k = 0; k < W; k++) { const p = a < 0 ? 0 : b < 0 ? q[a * W + k]! : (q[a * W + k]! + q[b * W + k]!) >> 1, d = zig(q[v * W + k]! - p); plane[k]!.push(d & 255); if (k < 3) hi[k]!.push(d >> 8); } });
      let top = 0; for (let i = 0; i < l.index.length; i++) { let d = top - l.index[i]!; if (d === 0) top++; do { idx.push(d > 127 ? (d & 127) | 128 : d); d >>= 7; } while (d); }
    }
    head.push(h);
  }
  const H = new TextEncoder().encode(JSON.stringify([head, plane[0]!.length])), all = [...hi, ...plane, idx], out = new Uint8Array(4 + H.length + all.reduce((s, a) => s + a.length, 0));
  new DataView(out.buffer).setUint32(0, H.length, true); out.set(H, 4); let o = 4 + H.length; for (const a of all) { out.set(a, o); o += a.length; }
  return toText(deflateSync(out, { level: 9 }));
}
export function decode(text: string): Tile[] {
  const b = inflateSync(fromText(text)), hl = new DataView(b.buffer, b.byteOffset).getUint32(0, true), [head, N] = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + hl))) as [(string | number)[][], number];
  const HI = 4 + hl, LO = HI + 3 * N; let at = LO + W * N, v0 = 0;
  return head.map((h) => {
    const y0 = h[3] as number, levels: Chunk[] = [];
    for (let g = 4; g < h.length; g += 2) {
      const n = h[g] as number, t = (h[g + 1] as number) * 3, position = new Float32Array(n * 3), normal = new Int8Array(n * 3), color = new Uint8Array(n * 4), index = new Uint32Array(t), q = new Int32Array(n * W);
      let top = 0; for (let i = 0; i < t; i++) { let d = 0, s = 0, c: number; do { c = b[at++]!; d |= (c & 127) << s; s += 7; } while (c & 128); index[i] = top - d; if (d === 0) top++; }
      walk(index, n, (v, a, c) => {
        const o = v * W, s = v0++;
        for (let k = 0; k < W; k++) { const p = a < 0 ? 0 : c < 0 ? q[a * W + k]! : (q[a * W + k]! + q[c * W + k]!) >> 1; q[o + k] = p + zag(k < 3 ? (b[HI + k * N + s]! << 8) | b[LO + k * N + s]! : b[LO + k * N + s]!); }
        position[v * 3] = q[o]! / Q; position[v * 3 + 1] = q[o + 1]! / Q + y0; position[v * 3 + 2] = q[o + 2]! / Q;
        let x = q[o + 3]! / NQ, z = q[o + 4]! / NQ; const y = 1 - Math.abs(x) - Math.abs(z);
        if (y < 0) { const u = (1 - Math.abs(z)) * (x < 0 ? -1 : 1); z = (1 - Math.abs(x)) * (z < 0 ? -1 : 1); x = u; }
        const l = 127 / (Math.hypot(x, y, z) || 1); normal[v * 3] = x * l; normal[v * 3 + 1] = y * l; normal[v * 3 + 2] = z * l;
        for (let k = 0; k < 4; k++) color[v * 4 + k] = (q[o + 5 + k]! * 255) / CQ;
      });
      levels.push({ position, normal, color, index });
    }
    return { key: h[0] as string, x: h[1] as number, z: h[2] as number, levels };
  });
}

/** Hangs a strip into the stone along the open edges near the border of a tile: the neighbour may show another level of detail. */
export function skirt(c: Chunk, size: number, depth: number, reach: number): Chunk {
  const n = c.position.length / 3, P = c.position, on = (v: number): boolean => { const x = P[v * 3]!, z = P[v * 3 + 2]!; return x < reach || z < reach || x > size - reach || z > size - reach; };
  // vertices split by their normals share a place
  const place = new Map<number, number>(), id = new Int32Array(n).fill(-1), open = new Map<number, number>();
  for (let v = 0; v < n; v++) if (on(v)) { const k = (Math.round(P[v * 3]! * Q) + 400) * 1.6e10 + (Math.round(P[v * 3 + 1]! * Q) + 4000) * 8e4 + Math.round(P[v * 3 + 2]! * Q) + 400, h = place.get(k); if (h === undefined) { place.set(k, v); id[v] = v; } else id[v] = h; }
  const I = c.index; for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = id[I[t + k]!]!, b = id[I[t + ((k + 1) % 3)]!]!; if (a < 0 || b < 0 || a === b) continue; if (!open.delete(b * n + a)) open.set(a * n + b, I[t + k]! * n + I[t + ((k + 1) % 3)]!); }
  const low = new Map<number, number>(), src: number[] = [], idx: number[] = [], drop = (v: number): number => { let d = low.get(v); if (d === undefined) { d = n + src.length; low.set(v, d); src.push(v); } return d; };
  for (const e of open.values()) { const b = e % n, a = (e - b) / n, d = drop(a), f = drop(b); idx.push(a, d, b, b, d, f, a, b, d, b, f, d); }
  const m = n + src.length, out: Chunk = { position: new Float32Array(m * 3), normal: new Int8Array(m * 3), color: new Uint8Array(m * 4), index: new Uint32Array(I.length + idx.length) };
  out.position.set(P); out.normal.set(c.normal); out.color.set(c.color); out.index.set(I); out.index.set(idx, I.length);
  src.forEach((v, i) => { for (let k = 0; k < 3; k++) { out.position[(n + i) * 3 + k] = P[v * 3 + k]! - (c.normal[v * 3 + k]! / 127) * depth; out.normal[(n + i) * 3 + k] = c.normal[v * 3 + k]!; } for (let k = 0; k < 4; k++) out.color[(n + i) * 4 + k] = c.color[v * 4 + k]!; });
  return out;
}
