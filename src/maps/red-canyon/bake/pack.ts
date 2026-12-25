// Puts the tiles into data/rock.txt: node pack.mjs <tiles dir> <out file>
import { readdirSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder as E } from 'meshoptimizer';
import { decode, encode, type Source } from '../codec';
import { ground } from './field';
import { load } from './files';
import { coarser, TILE, type Level } from './mesh';
const [dir, out] = process.argv.slice(2) as [string, string];
await E.ready;
/** Triangles in cache order, vertices in the order of their first use. */
export function tidy(l: Level): Level {
  const n = l.position.length / 3, [remap, count] = E.reorderMesh(l.index, true, false), m = new Int32Array(count).fill(-1);
  for (let i = 0; i < n; i++) if (remap[i]! !== 0xffffffff) m[remap[i]!] = i;
  const pick = (a: Float32Array, s: number): Float32Array => { const r = new Float32Array(count * s); for (let i = 0; i < count; i++) for (let k = 0; k < s; k++) r[i * s + k] = a[m[i]! * s + k]!; return r; };
  return { position: pick(l.position, 3), normal: pick(l.normal, 3), color: pick(l.color, 4), index: l.index };
}
// Splinters of stone that hang in the air: joined over all tiles, dropped when nothing of them reaches the ground
const loaded = new Map<string, Level>(), id = new Map<string, number>(), parent: number[] = [], firm: boolean[] = [];
const find = (a: number): number => { while (parent[a] !== a) { parent[a] = parent[parent[a]!]!; a = parent[a]!; } return a; };
const nodeOf = (l: Level, i: number): number => { const x = l.position[i * 3]!, y = l.position[i * 3 + 1]!, z = l.position[i * 3 + 2]!, k = `${Math.round(x * 200)},${Math.round(y * 200)},${Math.round(z * 200)}`; let v = id.get(k); if (v === undefined) { v = parent.length; id.set(k, v); parent.push(v); firm.push(y < ground(x, z) - 0.2 || Math.max(Math.abs(x), Math.abs(z)) > 505); } return v; };
const names = new Map<string, Int32Array>();
for (const f of readdirSync(dir)) { const l = load(`${dir}/${f}`)[0]; if (!l?.index.length) continue; const n = new Int32Array(l.position.length / 3); for (let i = 0; i < n.length; i++) n[i] = nodeOf(l, i); for (let q = 0; q < l.index.length; q += 3) { const a = find(n[l.index[q]!]!); for (const k of [1, 2]) { const b = find(n[l.index[q + k]!]!); if (b !== a) { parent[b] = a; firm[a] ||= firm[b]!; } } } loaded.set(f, l); names.set(f, n); }
let dropped = 0;
for (const [f, l] of loaded) { const n = names.get(f)!, keep: number[] = []; for (let q = 0; q < l.index.length; q += 3) if (firm[find(n[l.index[q]!]!)]) keep.push(l.index[q]!, l.index[q + 1]!, l.index[q + 2]!); else dropped++; l.index = new Uint32Array(keep); }
console.log('loose triangles dropped', dropped);
const tiles: Source[] = [], sum = [0, 0, 0], verts = [0, 0, 0];
for (const [f, first] of loaded) {
  const l = [first]; if (!first.index.length) continue;
  const [i, j] = f.replace('.bin', '').split('_').map(Number) as [number, number], levels = (await coarser(l[0]!, i * TILE, j * TILE, TILE, [{ ratio: 0.04, error: 0.34, colour: 0.3, skirt: 0.9, grain: 0.3 }, { ratio: 0.01, error: 1.1, colour: 0.6, skirt: 2.2, grain: 0.7 }])).filter((x) => x.index.length).map(tidy);
  levels.forEach((x, k) => { sum[k]! += x.index.length / 3; verts[k]! += x.position.length / 3; });
  tiles.push({ key: `${i}_${j}`, x: i * TILE, z: j * TILE, y: -4, levels });
}
const text = encode(tiles); writeFileSync(out, text);
const t0 = Date.now(), back = decode(text), ms = Date.now() - t0;
let bad = 0; back.forEach((t, a) => t.levels.forEach((l, b) => { const s = tiles[a]!.levels[b]!; for (let i = 0; i < l.index.length; i++) if (l.index[i] !== s.index[i]) bad++; for (let i = 0; i < l.position.length; i += 7) if (Math.abs(l.position[i]! + [tiles[a]!.x, 0, tiles[a]!.z][i % 3]! - s.position[i]!) > 0.01) bad++; }));
console.log(tiles.length, 'tiles', sum, verts, (text.length / 1e6).toFixed(2), 'MB text', ms, 'ms decode, errors', bad);
