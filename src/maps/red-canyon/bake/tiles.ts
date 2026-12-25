// Builds the tiles of the canyon: node tiles.mjs <out dir> <part> <parts> [x0 z0 x1 z1]. Every tile becomes one file, `pack` puts them together.
import { mkdirSync, writeFileSync } from 'node:fs';
import { SLOT } from '../layout';
import { store } from './files';
import { contour, levels, TILE } from './mesh';
const [dir, part, parts, ...box] = process.argv.slice(2), [bx0, bz0, bx1, bz1] = box.length ? box.map(Number) as [number, number, number, number] : [-528, -528, 528, 528];
mkdirSync(dir!, { recursive: true });
let k = 0; const t0 = Date.now(), sum = [0, 0, 0];
for (let j = Math.floor(bz0 / TILE); j < bz1 / TILE; j++) for (let i = Math.floor(bx0 / TILE); i < bx1 / TILE; i++) {
  if (k++ % Number(parts) !== Number(part)) continue;
  const far = Math.hypot((i + 0.5) * TILE, (j + 0.5) * TILE) > 470, raw = contour(i * TILE, j * TILE, far ? 1 : 0.5);
  if (!raw.idx.length) { writeFileSync(`${dir}/${i}_${j}.bin`, store([])); continue; }
  // the slot is flown at arm's length: finer there. Coarser levels are made by pack.ts.
  const near = SLOT.some(([x, z]) => Math.abs(x - (i + 0.5) * TILE) < 30 && Math.abs(z - (j + 0.5) * TILE) < 30), l = await levels(raw, [{ ratio: 0.05, error: far ? 0.3 : near ? 0.065 : 0.1, colour: 0.16 }]);
  l.forEach((x, q) => { sum[q]! += x.index.length / 3; });
  writeFileSync(`${dir}/${i}_${j}.bin`, store(l));
  console.log(i, j, raw.idx.length / 3, l.map((x) => `${x.index.length / 3}/${x.position.length / 3}`).join(' '), ((Date.now() - t0) / 1000).toFixed(0) + 's');
}
console.log('sum', sum.join(' '));
