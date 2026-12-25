// Last step: puts the tiles into data/rock.txt: node pack.mjs <tiles dir> <out file>
import { readdirSync, writeFileSync } from 'node:fs';
import { decode, encode, skirt, type Source } from '../codec';
import { load, tidy } from './files';
import { TILE } from './mesh';
const [dir, out] = process.argv.slice(2) as [string, string];
const tiles: Source[] = [], sum = [0, 0, 0], verts = [0, 0, 0];
for (const f of readdirSync(dir).sort()) {
  const l = load(`${dir}/${f}`); if (!l.length) continue;
  const [i, j] = f.replace('.bin', '').split('_').map(Number) as [number, number], levels = (Math.hypot((i + 0.5) * TILE, (j + 0.5) * TILE) > 475 ? l.slice(1) : l).map(tidy); // out of reach: no close-up
  levels.forEach((x, k) => { sum[k]! += x.index.length / 3; verts[k]! += x.position.length / 3; });
  tiles.push({ key: `${i}_${j}`, x: i * TILE, z: j * TILE, y: -4, levels });
}
const text = encode(tiles); writeFileSync(out, text);
const t0 = Date.now(), back = decode(text), ms = Date.now() - t0; const t1 = Date.now(); for (const t of back) t.levels.forEach((c, k) => skirt(c, TILE, [0.5, 0.9, 2.2][k]!, [0.6, 1, 1.8][k]!)); console.log("skirts ms", Date.now() - t1);
let bad = 0; back.forEach((t, a) => t.levels.forEach((l, b) => { const s = tiles[a]!.levels[b]!; for (let i = 0; i < l.index.length; i++) if (l.index[i] !== s.index[i]) bad++; for (let i = 0; i < l.position.length; i += 7) if (Math.abs(l.position[i]! + [tiles[a]!.x, 0, tiles[a]!.z][i % 3]! - s.position[i]!) > 0.02) bad++; }));
console.log(tiles.length, 'tiles', sum, verts, (text.length / 1e6).toFixed(2), 'MB text', ms, 'ms decode, errors', bad);
