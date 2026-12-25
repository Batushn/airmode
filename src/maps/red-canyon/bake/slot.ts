// Free width of the slot canyon along its line at a few heights over the floor
import { SLOT, trace } from '../layout';
import { ground, rock } from './field';
const t = trace(SLOT, 8), mid: number[][] = [];
t.forEach((p, i) => { const a = t[Math.max(0, i - 1)]!, b = t[Math.min(t.length - 1, i + 1)]!, L = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!), nx = -(b[1]! - a[1]!) / L, nz = (b[0]! - a[0]!) / L, x = p[0]!, z = p[1]!, g = ground(x, z);
  const w = [2, 4, 7, 12, 20, 32].map((h) => { const s = [1, -1].map((q) => { let d = 0; while (d < 25 && rock(x + nx * d * q, g + h, z + nz * d * q) < 0) d += 0.2; return d; }); return `${s[1]!.toFixed(1)}|${s[0]!.toFixed(1)}`; });
  const c = [3, 4.5].map((h) => { const s = [1, -1].map((q) => { let d = 0; while (d < 9 && rock(x + nx * d * q, g + h, z + nz * d * q) < 0) d += 0.1; return d; }); return (s[0]! - s[1]!) / 2; }), o = (c[0]! + c[1]!) / 2;
  if (i % 2 === 0 && i > 1 && i < t.length - 4) mid.push([x + nx * o, g + 3.6, z + nz * o].map((v) => Math.round(v * 10) / 10));
  if (process.argv[2]) console.log(i, x.toFixed(0), z.toFixed(0), 'head', ((Math.atan2(b[0]! - a[0]!, -(b[1]! - a[1]!)) * 180) / Math.PI).toFixed(0), 'g', g.toFixed(1), w.join('  ')); });
console.log(JSON.stringify(mid));
