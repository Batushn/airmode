// Third step: three levels of detail per tile. node slim.mjs <clean dir> <out dir> <part> <parts>
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { SLOT } from '../layout';
import { load, store } from './files';
import { coarser, TILE } from './mesh';
const [dir, out, part, parts] = process.argv.slice(2) as [string, string, string, string];
mkdirSync(out, { recursive: true });
const sum = [0, 0, 0], verts = [0, 0, 0]; let k = 0;
for (const f of readdirSync(dir).sort()) {
  const l = load(`${dir}/${f}`); if (!l.length) continue; if (k++ % Number(parts) !== Number(part)) continue;
  const [i, j] = f.replace('.bin', '').split('_').map(Number) as [number, number], x = (i + 0.5) * TILE, z = (j + 0.5) * TILE, near = SLOT.some(([a, b]) => Math.abs(a - x) < 28 && Math.abs(b - z) < 28);
  const r = (await coarser(l[0]!, i * TILE, j * TILE, TILE, [{ ratio: 0.05, error: near ? 0.1 : 0.19, colour: near ? 0.1 : 0.16, grain: 0.16, lock: true }, { ratio: 0.03, error: 0.4, colour: 0.3, grain: 0.32, soft: 2 }, { ratio: 0.008, error: 1.25, colour: 0.6, grain: 0.8, soft: 9 }])).filter((q) => q.index.length);
  r.forEach((q, n) => { sum[n]! += q.index.length / 3; verts[n]! += q.position.length / 3; });
  writeFileSync(`${out}/${f}`, store(r));
}
console.log('levels', sum.join(' '), 'vertices', verts.join(' '));
