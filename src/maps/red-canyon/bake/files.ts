import { readFileSync } from 'node:fs';
import { MeshoptEncoder as E } from 'meshoptimizer';
import type { Level } from './mesh';
export function store(l: Level[]): Buffer {
  const out: Buffer[] = [], head = Buffer.alloc(4); head.writeUInt32LE(l.length); out.push(head);
  for (const x of l) { const h = Buffer.alloc(8); h.writeUInt32LE(x.position.length / 3, 0); h.writeUInt32LE(x.index.length, 4); out.push(h); for (const a of [x.position, x.normal, x.color, x.index]) out.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); }
  return Buffer.concat(out);
}
export function load(file: string): Level[] {
  const b = readFileSync(file), a = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), n = new DataView(a).getUint32(0, true), r: Level[] = []; let o = 4;
  for (let k = 0; k < n; k++) { const v = new DataView(a).getUint32(o, true), t = new DataView(a).getUint32(o + 4, true); o += 8; const f = (s: number): Float32Array => { const x = new Float32Array(a.slice(o, o + v * s * 4)); o += v * s * 4; return x; }; const position = f(3), normal = f(3), color = f(4), index = new Uint32Array(a.slice(o, o + t * 4)); o += t * 4; r.push({ position, normal, color, index }); }
  return r;
}
await E.ready;
/** Triangles in cache order, vertices in the order of their first use. */
export function tidy(l: Level): Level {
  const n = l.position.length / 3, [remap, count] = E.reorderMesh(l.index, true, false), m = new Int32Array(count).fill(-1);
  for (let i = 0; i < n; i++) if (remap[i]! !== 0xffffffff) m[remap[i]!] = i;
  const pick = (a: Float32Array, s: number): Float32Array => { const r = new Float32Array(count * s); for (let i = 0; i < count; i++) for (let k = 0; k < s; k++) r[i * s + k] = a[m[i]! * s + k]!; return r; };
  return { position: pick(l.position, 3), normal: pick(l.normal, 3), color: pick(l.color, 4), index: l.index };
}
