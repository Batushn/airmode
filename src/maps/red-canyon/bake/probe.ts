// Prints heights: node probe.mjs top|ground x0 z0 x1 z1 step
import { ground, rock, open } from './field';
const [what, ...n] = process.argv.slice(2), [x0, z0, x1, z1, st] = n.map(Number) as [number, number, number, number, number], L = Math.hypot(x1 - x0, z1 - z0), out: string[] = [];
for (let s = 0; s <= L + 1e-6; s += st) { const x = x0 + ((x1 - x0) * s) / L, z = z0 + ((z1 - z0) * s) / L, g = ground(x, z); let t = g; for (let y = 95; y > g; y -= 0.25) if (rock(x, y, z) > 0) { t = y; break; } out.push(`${x.toFixed(0)},${z.toFixed(0)}: g ${g.toFixed(1)} t ${t.toFixed(1)} d ${open(x, z).all.toFixed(0)}`); }
void what; console.log(out.join('\n'));
