// Small software renderer to judge shapes without a browser: node view.mjs <tiles dir> <out.png> <lod> "x,y,z,tx,ty,tz,fov;..."
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { ground } from './field';
import { png } from './png';
import { TILE } from './mesh';
const [dir, out, lodArg, cams] = process.argv.slice(2) as [string, string, string, string];
interface M { p: Float32Array; n: Float32Array; c: Float32Array; i: Uint32Array; x: number; z: number }
const all: M[][] = [];
export function load(file: string): Omit<M, 'x' | 'z'>[] {
  const b = readFileSync(file), a = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), n = new DataView(a).getUint32(0, true), r: Omit<M, 'x' | 'z'>[] = []; let o = 4;
  for (let k = 0; k < n; k++) { const v = new DataView(a).getUint32(o, true), t = new DataView(a).getUint32(o + 4, true); o += 8; const f = (s: number): Float32Array => { const x = new Float32Array(a.slice(o, o + v * s * 4)); o += v * s * 4; return x; }; const p = f(3), nn = f(3), c = f(4), i = new Uint32Array(a.slice(o, o + t * 4)); o += t * 4; r.push({ p, n: nn, c, i }); }
  return r;
}
for (const f of readdirSync(dir)) { const [i, j] = f.replace('.bin', '').split('_').map(Number) as [number, number]; const l = load(`${dir}/${f}`); if (l.length) all.push(l.map((m) => ({ ...m, x: (i + 0.5) * TILE, z: (j + 0.5) * TILE }))); }
// terrain as a mesh, cached
const G = 1025, gf = `${dir}/../ground.f32`; let H: Float32Array;
if (existsSync(gf) && !process.env.FRESH) { const b = readFileSync(gf); H = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); } else { H = new Float32Array(G * G); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) H[j * G + i] = ground(i - 512, j - 512); writeFileSync(gf, Buffer.from(H.buffer)); }
const terr = (s: number): M => {
  const n = Math.floor((G - 1) / s) + 1, p = new Float32Array(n * n * 3), nn = new Float32Array(n * n * 3), c = new Float32Array(n * n * 4), I = new Uint32Array((n - 1) * (n - 1) * 6); let t = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = i * s, b = j * s, q = (j * n + i), y = H[b * G + a]!, dx = (H[b * G + Math.min(G - 1, a + 1)]! - H[b * G + Math.max(0, a - 1)]!) / 2, dz = (H[Math.min(G - 1, b + 1) * G + a]! - H[Math.max(0, b - 1) * G + a]!) / 2, l = Math.hypot(dx, 1, dz); p.set([a - 512, y, b - 512], q * 3); nn.set([-dx / l, 1 / l, -dz / l], q * 3); c.set(y < 0.02 ? [0.12, 0.25, 0.35, 0] : [0.95, 0.85, 0.75, 0], q * 4); if (i < n - 1 && j < n - 1) { I.set([q, q + n, q + 1, q + 1, q + n, q + n + 1], t); t += 6; } }
  return { p, n: nn, c, i: I, x: 0, z: 0 };
};
const T = terr(1);
const sun = [-0.62, 0.315, 0.717], SL = Math.hypot(...sun), sd = sun.map((v) => v / SL) as [number, number, number];
type V3 = [number, number, number];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// shadow map
const SW = 4096, SR = nrm(cross([0, 1, 0], sd)), SU = cross(sd, SR), SM = new Float32Array(SW * SW).fill(-1e9), scale = SW / 1100;
function raster(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, W: number, Hh: number, f: (q: number, a: number, b: number, c: number) => void): void {
  const ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(ar) < 1e-9) return;
  const ax = Math.max(0, Math.ceil(Math.min(x0, x1, x2))), bx = Math.min(W - 1, Math.floor(Math.max(x0, x1, x2))), ay = Math.max(0, Math.ceil(Math.min(y0, y1, y2))), by = Math.min(Hh - 1, Math.floor(Math.max(y0, y1, y2)));
  for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) { const a = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / ar, b = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / ar, c = 1 - a - b; if (a >= -1e-6 && b >= -1e-6 && c >= -1e-6) f(y * W + x, a, b, c); }
}
const shadowOf = (m: M): void => { const { p, i } = m; for (let t = 0; t < i.length; t += 3) { const v = [i[t]! * 3, i[t + 1]! * 3, i[t + 2]! * 3].map((k) => { const w: V3 = [p[k]!, p[k + 1]!, p[k + 2]!]; return [dot(w, SR) * scale + SW / 2, dot(w, SU) * scale + SW / 2, dot(w, sd)]; }) as [V3, V3, V3]; raster(v[0][0], v[0][1], 0, v[1][0], v[1][1], 0, v[2][0], v[2][1], 0, SW, SW, (q, a, b, c) => { const d = v[0][2] * a + v[1][2] * b + v[2][2] * c; if (d > SM[q]!) SM[q] = d; }); } };
for (const m of all) shadowOf(m[Math.min(1, m.length - 1)]!);
shadowOf(terr(2));
const W = 960, Hh = 540, list = cams.split(';').map((s) => s.split(',').map(Number)), img = new Uint8Array(W * Hh * 3 * list.length);
list.forEach((c, ci) => {
  const e: V3 = [c[0]!, c[1]!, c[2]!], fw = nrm([c[3]! - e[0], c[4]! - e[1], c[5]! - e[2]]), rt = nrm(cross(fw, [0, 1, 0])), up = cross(rt, fw), k = Hh / 2 / Math.tan(((c[6] ?? 70) * Math.PI) / 360);
  const Z = new Float32Array(W * Hh).fill(1e9), col = new Float32Array(W * Hh * 3);
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const q = (y * W + x) * 3, t = y / Hh; col[q] = 0.25 + 0.4 * t; col[q + 1] = 0.42 + 0.3 * t; col[q + 2] = 0.75 + 0.1 * t; }
  let tris = 0;
  const draw = (m: M): void => {
    const { p, n, i } = m; const C = m.c;
    for (let t = 0; t < i.length; t += 3) {
      const id = [i[t]!, i[t + 1]!, i[t + 2]!], v = id.map((j) => { const d: V3 = [p[j * 3]! - e[0], p[j * 3 + 1]! - e[1], p[j * 3 + 2]! - e[2]]; return [dot(d, rt), dot(d, up), dot(d, fw)] as V3; });
      if (v[0]![2] < 0.3 || v[1]![2] < 0.3 || v[2]![2] < 0.3) continue;
      const s = v.map((a) => [W / 2 + (a[0] * k) / a[2], Hh / 2 - (a[1] * k) / a[2], 1 / a[2]] as V3) as [V3, V3, V3];
      const ar = (s[1][0] - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (s[1][1] - s[0][1]); if (ar >= 0) continue; // back faces
      tris++;
      raster(s[0][0], s[0][1], 0, s[1][0], s[1][1], 0, s[2][0], s[2][1], 0, W, Hh, (q, a, b, cc) => {
        const iz = s[0][2] * a + s[1][2] * b + s[2][2] * cc, z = 1 / iz; if (z >= Z[q]!) return; Z[q] = z;
        const wa = a * s[0][2] * z, wb = b * s[1][2] * z, wc = cc * s[2][2] * z, g = (A: Float32Array, w: number, o: number): number => A[id[0]! * w + o]! * wa + A[id[1]! * w + o]! * wb + A[id[2]! * w + o]! * wc;
        const N = nrm([g(n, 3, 0), g(n, 3, 1), g(n, 3, 2)]), P: V3 = [g(p, 3, 0), g(p, 3, 1), g(p, 3, 2)], S: V3 = [P[0] + N[0] * 0.4, P[1] + N[1] * 0.4, P[2] + N[2] * 0.4], sx = Math.round(dot(S, SR) * scale + SW / 2), sy = Math.round(dot(S, SU) * scale + SW / 2), lit = sx >= 0 && sy >= 0 && sx < SW && sy < SW && SM[sy * SW + sx]! > dot(S, sd) + 0.35 ? 0 : 1;
        const L = lit * Math.max(0, dot(N, sd)) * 3.2, amb = 0.34 + 0.3 * N[1], bounce = 0.16, f = 1 - Math.exp(-z / 1500);
        const tex = m.x || m.z ? [0.42, 0.2, 0.1] : [0.5, 0.33, 0.2];
        for (let o = 0; o < 3; o++) { const al = g(C, 4, o) * tex[o]!; const v = al * (L * [1, 0.83, 0.64][o]! + amb * [0.55, 0.75, 1.1][o]! + bounce * [1.3, 0.7, 0.4][o]!); col[q * 3 + o] = v * (1 - f) + [0.55, 0.6, 0.7][o]! * f; }
      });
    }
  };
  for (const m of all) { const d = Math.hypot(m[0]!.x - e[0], m[0]!.z - e[2]) - 42, l = lodArg === 'auto' ? (d < 45 ? 0 : d < 150 ? 1 : 2) : Number(lodArg); draw(m[Math.min(l, m.length - 1)]!); }
  draw(T);
  for (let q = 0; q < W * Hh * 3; q++) { const v = col[q]! * 1.5; img[ci * W * Hh * 3 + q] = 255 * Math.pow(Math.min(1, (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14)), 1 / 2.2); }
  console.log(ci, tris);
});
writeFileSync(out, png(W, Hh * list.length, img));
