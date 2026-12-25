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
// The contour leaves small windows where it skipped a block that the surface just touches: rings of open edges above the ground get a lid
const open = new Map<string, [file: string, a: number, b: number]>();
for (const [f, l] of loaded) { const n = names.get(f)!; for (let q = 0; q < l.index.length; q += 3) for (let k = 0; k < 3; k++) { const a = l.index[q + k]!, b = l.index[q + ((k + 1) % 3)]!, back = `${n[b]}_${n[a]}`; if (n[a] === n[b]) continue; if (!open.delete(back)) open.set(`${n[a]}_${n[b]}`, [f, a, b]); } }
const from = new Map<number, string[]>(); for (const k of open.keys()) { const a = Number(k.split('_')[0]); (from.get(a) ?? from.set(a, []).get(a)!).push(k); }
const used = new Set<string>(); let lids = 0, wide = 0;
for (const first of open.keys()) {
  if (used.has(first)) continue;
  const ring: string[] = []; let k: string | undefined = first;
  while (k && !used.has(k) && ring.length < 400) { used.add(k); ring.push(k); k = from.get(Number(k.split('_')[1]))?.find((e) => !used.has(e)); }
  if (ring.at(-1)!.split('_')[1] !== first.split('_')[0]) continue;
  const at = ring.map((e) => { const [f, a] = open.get(e)!; return { l: loaded.get(f)!, a }; }), pos = at.map(({ l, a }) => [0, 1, 2].map((c) => l.position[a * 3 + c]!));
  if (pos.some(([x, y, z]) => y! < ground(x!, z!) - 0.8 || Math.max(Math.abs(x!), Math.abs(z!)) > 505)) continue;
  if (ring.length > 160) { wide++; console.log('left open', ring.length, pos[0]!.map((v) => v.toFixed(0)).join()); continue; }
  const file = open.get(first)![0], own = loaded.get(file)!, base = own.position.length / 3, m = ring.length;
  const grow = (key: 'position' | 'normal' | 'color', w: number): void => { const o = new Float32Array((base + m + 1) * w); o.set(own[key]); at.forEach(({ l, a }, i) => { for (let c = 0; c < w; c++) { const v = l[key][a * w + c]!; o[(base + i) * w + c] = v; o[(base + m) * w + c]! += v / m; } }); own[key] = o; };
  grow('color', own.color.length / base); grow('normal', 3); grow('position', 3);
  const lid: number[] = []; for (let i = 0; i < m; i++) lid.push(base + ((i + 1) % m), base + i, base + m);
  own.index = new Uint32Array([...own.index, ...lid]); lids++;
}
console.log('windows closed', lids, 'too wide', wide);
for (const [f, l] of loaded) writeFileSync(`${out}/${f}`, store(l.index.length ? [l] : []));
