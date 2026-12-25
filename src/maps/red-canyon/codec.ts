// The stone of the canyon as text: quantised, delta coded, deflated, base64. Written by bake/pack.ts, read by prefabs.ts.
import { deflateSync, inflateSync } from 'fflate';

/** One level of detail of one tile. Positions in metres relative to the corner of the tile, colour with occlusion in it, dirt in the fourth byte. */
export interface Chunk { position: Float32Array; normal: Int8Array; color: Uint8Array; index: Uint32Array }
export interface Tile { key: string; x: number; z: number; levels: Chunk[] }
/** Steps per metre. Tiles share their border, so the lattice is the same for all of them. */
const Q = 200;

export function toText(b: Uint8Array): string { let s = ''; for (let i = 0; i < b.length; i += 8190) s += btoa(String.fromCharCode(...b.subarray(i, i + 8190))); return s; }
export function fromText(s: string): Uint8Array { const t = atob(s.trim()), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; }

const zig = (v: number): number => (v << 1) ^ (v >> 31), zag = (v: number): number => (v >>> 1) ^ -(v & 1);
export interface Source { key: string; x: number; z: number; y: number; levels: { position: ArrayLike<number>; normal: ArrayLike<number>; color: ArrayLike<number>; index: ArrayLike<number> }[] }
export function encode(tiles: Source[]): string {
  const head: (string | number)[][] = [], hi: number[] = [], lo: number[] = [], nrm: number[] = [], col: number[] = [], idx: number[] = [];
  for (const t of tiles) {
    const h: (string | number)[] = [t.key, t.x, t.z, t.y];
    for (const l of t.levels) {
      const n = l.position.length / 3; h.push(n, l.index.length / 3);
      const p = [0, 0, 0], q = [0, 0], c = [0, 0, 0, 0], o = [t.x, t.y, t.z];
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 3; k++) { const v = Math.round((l.position[i * 3 + k]! - o[k]!) * Q), d = zig(v - p[k]!); p[k] = v; hi.push(d >> 8); lo.push(d & 255); }
        const x = l.normal[i * 3]!, y = l.normal[i * 3 + 1]!, z = l.normal[i * 3 + 2]!, s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let a = x / s, b = z / s;
        if (y < 0) { const u = (1 - Math.abs(b)) * (a < 0 ? -1 : 1), v = (1 - Math.abs(a)) * (b < 0 ? -1 : 1); a = u; b = v; }
        const e = [Math.round(a * 60), Math.round(b * 60)]; for (let k = 0; k < 2; k++) { nrm.push((e[k]! - q[k]!) & 255); q[k] = e[k]!; }
        for (let k = 0; k < 4; k++) { const v = Math.max(0, Math.min(127, Math.round(l.color[i * 4 + k]! * 127))); col.push((v - c[k]!) & 255); c[k] = v; }
      }
      let top = 0; for (let i = 0; i < l.index.length; i++) { let d = top - l.index[i]!; if (d === 0) top++; do { idx.push(d > 127 ? (d & 127) | 128 : d); d >>= 7; } while (d); }
    }
    head.push(h);
  }
  const H = new TextEncoder().encode(JSON.stringify([head, hi.length, nrm.length, col.length, idx.length])), out = new Uint8Array(4 + H.length + hi.length * 2 + nrm.length + col.length + idx.length);
  new DataView(out.buffer).setUint32(0, H.length, true); let o = 4; out.set(H, o); o += H.length;
  // planes per component compress better than records
  const plane = (a: number[], w: number): void => { for (let k = 0; k < w; k++) for (let i = k; i < a.length; i += w) out[o++] = a[i]!; };
  plane(hi, 3); plane(lo, 3); plane(nrm, 2); plane(col, 4); out.set(idx, o);
  return toText(deflateSync(out, { level: 9 }));
}
export function decode(text: string): Tile[] {
  const b = inflateSync(fromText(text)), hl = new DataView(b.buffer, b.byteOffset).getUint32(0, true), [head, np] = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + hl))) as [(string | number)[][], number];
  const N = np / 3, HI = 4 + hl, LO = HI + np, NR = LO + np, CO = NR + 2 * N; let at = CO + 4 * N, v0 = 0;
  return head.map((h) => {
    const y0 = h[3] as number, levels: Chunk[] = [];
    for (let g = 4; g < h.length; g += 2) {
      const n = h[g] as number, t = (h[g + 1] as number) * 3, position = new Float32Array(n * 3), normal = new Int8Array(n * 3), color = new Uint8Array(n * 4), index = new Uint32Array(t);
      for (let k = 0; k < 3; k++) { let p = 0; for (let i = 0; i < n; i++) { const q = v0 + i; p += zag((b[HI + k * N + q]! << 8) | b[LO + k * N + q]!); position[i * 3 + k] = p / Q + (k === 1 ? y0 : 0); } }
      let a = 0, c = 0;
      for (let i = 0; i < n; i++) {
        a = ((a + b[NR + v0 + i]!) << 24) >> 24; c = ((c + b[NR + N + v0 + i]!) << 24) >> 24;
        let x = a / 60, z = c / 60; const y = 1 - Math.abs(x) - Math.abs(z);
        if (y < 0) { const u = (1 - Math.abs(z)) * (x < 0 ? -1 : 1); z = (1 - Math.abs(x)) * (z < 0 ? -1 : 1); x = u; }
        const l = 127 / (Math.hypot(x, y, z) || 1); normal[i * 3] = x * l; normal[i * 3 + 1] = y * l; normal[i * 3 + 2] = z * l;
      }
      for (let k = 0; k < 4; k++) { let p = 0; for (let i = 0; i < n; i++) { p = (p + b[CO + k * N + v0 + i]!) & 255; color[i * 4 + k] = p * 2; } }
      let top = 0; for (let i = 0; i < t; i++) { let d = 0, s = 0, q: number; do { q = b[at++]!; d |= (q & 127) << s; s += 7; } while (q & 128); index[i] = top - d; if (d === 0) top++; }
      v0 += n; levels.push({ position, normal, color, index });
    }
    return { key: h[0] as string, x: h[1] as number, z: h[2] as number, levels };
  });
}
