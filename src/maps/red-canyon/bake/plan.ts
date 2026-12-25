// Quick top view of the layout: node plan.mjs out.png
import { writeFileSync } from 'node:fs';
import { png } from './png';
import { bare, ground, open, river, road, rock, mesa } from './field';
if (process.argv[2]) {
  const W = 1024, img = new Uint8Array(W * W * 3);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = (i & ~1) - 512, z = (j & ~1) - 512, q0 = ((j & ~1) * W + (i & ~1)) * 3;
    if (i & 1 || j & 1) { const q = (j * W + i) * 3; img[q] = img[q0]!; img[q + 1] = img[q0 + 1]!; img[q + 2] = img[q0 + 2]!; continue; }
    let y = ground(x, z);
    // top of the stone: march down
    if (!bare(x, z)) for (let k = 84; k > y; k -= 2) if (rock(x, k, z, true) > 0) { y = k; break; }
    const v = Math.min(255, 40 + y * 2.6), rv = river(x, z), q = (j * W + i) * 3;
    img[q] = v; img[q + 1] = v * 0.8; img[q + 2] = v * 0.65;
    if (y < 0.0) { img[q] = 40; img[q + 1] = 110; img[q + 2] = 160; }
    if (y < 20 && Math.abs(road(x, z)) < 1.5) { img[q] = 220; img[q + 1] = 220; img[q + 2] = 60; }
    if (x % 100 === 0 || z % 100 === 0) { img[q]! *= 0.8; img[q + 1]! *= 0.8; img[q + 2] = 200; }
    if (Math.abs(Math.hypot(x, z) - 430) < 1) { img[q] = 255; img[q + 1] = 0; img[q + 2] = 0; }
  }
  writeFileSync(process.argv[2], png(W, W, img));
  void open; void mesa;
}
