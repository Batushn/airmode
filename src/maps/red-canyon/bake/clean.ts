// Second step: drops stone that hangs in the air. node clean.mjs <tiles dir> <out dir>
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { ground } from './field';
import { load, store } from './files';
import type { Level } from './mesh';
const [dir, out] = process.argv.slice(2) as [string, string];
mkdirSync(out, { recursive: true });
// Pieces are joined over all tiles and dropped when nothing of them reaches the ground
const loaded = new Map<string, Level>(), id = new Map<string, number>(), parent: number[] = [], firm: boolean[] = [];
const find = (a: number): number => { while (parent[a] !== a) { parent[a] = parent[parent[a]!]!; a = parent[a]!; } return a; };
const nodeOf = (l: Level, i: number): number => { const x = l.position[i * 3]!, y = l.position[i * 3 + 1]!, z = l.position[i * 3 + 2]!, k = `${Math.round(x * 200)},${Math.round(y * 200)},${Math.round(z * 200)}`; let v = id.get(k); if (v === undefined) { v = parent.length; id.set(k, v); parent.push(v); firm.push(y < ground(x, z) - 0.2 || Math.max(Math.abs(x), Math.abs(z)) > 505); } return v; };
const names = new Map<string, Int32Array>();
for (const f of readdirSync(dir)) { const l = load(`${dir}/${f}`)[0]; if (!l?.index.length) continue; const n = new Int32Array(l.position.length / 3); for (let i = 0; i < n.length; i++) n[i] = nodeOf(l, i); for (let q = 0; q < l.index.length; q += 3) { const a = find(n[l.index[q]!]!); for (const k of [1, 2]) { const b = find(n[l.index[q + k]!]!); if (b !== a) { parent[b] = a; firm[a] ||= firm[b]!; } } } loaded.set(f, l); names.set(f, n); }
let dropped = 0;
for (const [f, l] of loaded) { const n = names.get(f)!, keep: number[] = []; for (let q = 0; q < l.index.length; q += 3) if (firm[find(n[l.index[q]!]!)]) keep.push(l.index[q]!, l.index[q + 1]!, l.index[q + 2]!); else dropped++; l.index = new Uint32Array(keep); }
console.log('loose triangles dropped', dropped);
for (const [f, l] of loaded) writeFileSync(`${out}/${f}`, store(l.index.length ? [l] : []));
