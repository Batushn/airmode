// Mesas and buttes on the horizon, one eighth of their size: node far.mjs <out file>
import { writeFileSync } from 'node:fs';
import { encode, type Source } from '../codec';
import { tidy } from './files';
import { BEDS, bedAt, shade } from './field';
import { contour, levels } from './mesh';
import { cells, clamp, lerp, n2, n3, smooth } from './noise';
/** half axes, height, share of the scree slope, how square, seed; then thinner towers beside it */
interface Form { a: number; b: number; h: number; talus: number; p: number; s: number; more?: [x: number, z: number, a: number, b: number, h: number][] }
const FORMS: Form[] = [
  { a: 150, b: 95, h: 150, talus: 0.42, p: 3, s: 1 },
  { a: 46, b: 32, h: 185, talus: 0.5, p: 2.6, s: 2, more: [[78, 6, 9, 11, 165]] },
  { a: 30, b: 17, h: 165, talus: 0.44, p: 2.4, s: 3, more: [[52, 8, 8, 9, 172], [-50, -6, 13, 10, 138], [80, -4, 6, 6, 120]] },
  { a: 215, b: 80, h: 105, talus: 0.5, p: 3.4, s: 4 },
  { a: 88, b: 78, h: 128, talus: 0.4, p: 2.4, s: 5 },
];
const out: Source[] = [];
for (const f of FORMS) {
  const wide = Math.max(f.a, f.b, ...(f.more ?? []).map((m) => Math.abs(m[0]) + m[2])), size = 2 * Math.ceil((wide + f.h * f.talus * 1.75 + 35) / 10) * 10, h = 5;
  const body = (x: number, y: number, z: number, a: number, b: number, H: number, top: number): number => {
    const wx = x + 14 * n2(x / 70, z / 70, f.s) + 5 * n2(x / 24, z / 24, f.s + 3), wz = z + 14 * n2(x / 70, z / 70, f.s + 7) + 5 * n2(x / 24, z / 24, f.s + 9), q = Math.pow(Math.abs(wx / a) ** f.p + Math.abs(wz / b) ** f.p, 1 / f.p), m = Math.min(a, b), d = (1 - q) * m * (q > 1 ? Math.max(1, Math.hypot(x, z) / m / q) : 1);
    const t = f.talus * H, B = BEDS[bedAt((y - t) / 3.1)]!, c = cells(x / 27, z / 27, f.s + 20), cliff = y > t ? 0.05 * (y - t) + B.off * 3.2 + (c.cell - 0.5) * 7 + 3.5 * (1 - smooth(0, 0.1, c.edge)) + (y > top * 0.86 ? 6 * smooth(top * 0.86, top * 0.88, y) : 0) : 0;
    // scree: a straight slope with a few hard benches and gullies
    const scree = y < t ? -(t - y) * 1.45 * (1 + 0.16 * n2(Math.atan2(z, x) * 5, f.s, 31)) - 4 + 3 * Math.sin(y * 0.24 + n2(x / 60, z / 60, 32) * 3) : 0;
    return Math.min(d - cliff - scree, top - y) + 1.4 * n3(x / 17, y / 13, z / 17, f.s);
  };
  const field = (x: number, y: number, z: number): number => { let r = body(x, y, z, f.a, f.b, f.h, f.h); for (const m of f.more ?? []) r = Math.max(r, body(x - m[0], y, z - m[1], m[2], m[3], f.h, m[4])); return r; };
  const raw = contour(-size / 2, -size / 2, h, size, field, () => -4, () => false, f.h * 1.2, -15);
  const l = await levels(raw, [{ ratio: 0.12, error: 1.6, colour: 2 }, { ratio: 0.045, error: 3.4, colour: 0.9 }], field, (x, y, z, ny, ao, c) => { shade(x / 4, y / 4 + 12, z / 4, ny, ao, c); const t = smooth(f.talus * f.h * 1.05, f.talus * f.h * 0.8, y); for (let k = 0; k < 3; k++) c[k] = lerp(c[k]!, [0.56, 0.5, 0.45][k]! * (0.85 + 0.2 * clamp(n2(x / 30, z / 30, 9) + 0.5)), t * 0.85); }, false);
  const S = 8, two = l.map(tidy); for (const L of two) for (let i = 0; i < L.position.length; i++) L.position[i]! /= S;
  out.push({ key: `far${f.s}`, x: -size / 2 / S, z: -size / 2 / S, y: -20 / S, levels: two }); console.log(size, raw.idx.length / 3, ...two.map((L) => L.index.length / 3));
}
const text = encode(out); writeFileSync(process.argv[2]!, text); console.log(text.length);
