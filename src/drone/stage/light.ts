// Light of the photo studio: soft boxes around a workbench, painted into an environment map. Radiance is in display units (1 = white paper).
import * as THREE from 'three';
import type { Vec3 } from '../../core/types';

export interface SoftBox { pos: Vec3; /** Direction the box shines in, it is turned towards it. */ aim: Vec3; w: number; h: number; color: Vec3; power: number; /** Edge falloff 0..1 */ soft: number }
/** Island bench in the middle, the camera may come from any side. Units: metres from the drone. */
export const BOXES: SoftBox[] = [
  // Overhead bank: long gradients on every top face
  { pos: [-0.2, 1.3, 0.15], aim: [0.12, -1, -0.1], w: 1.9, h: 1.05, color: [1, 0.975, 0.94], power: 4.6, soft: 0.5 },
  // Four tall strips of different width: whatever the angle, two of them draw the edge of a motor bell
  { pos: [-1.5, 0.72, 1.0], aim: [1, -0.25, -0.66], w: 0.5, h: 1.5, color: [0.88, 0.94, 1], power: 7.0, soft: 0.3 },
  { pos: [1.65, 0.66, 0.75], aim: [-1, -0.2, -0.45], w: 0.24, h: 1.35, color: [1, 0.90, 0.78], power: 7.5, soft: 0.3 },
  { pos: [1.35, 0.7, -1.3], aim: [-1, -0.25, 0.96], w: 0.62, h: 1.3, color: [0.92, 0.96, 1], power: 5.0, soft: 0.35 },
  { pos: [-1.6, 0.6, -1.05], aim: [1, -0.18, 0.66], w: 0.22, h: 1.3, color: [1, 0.86, 0.70], power: 8.5, soft: 0.3 },
];
/** Light of the room itself by height: bench below, ceiling above. */
function room(y: number, out: Float32Array): void {
  const up = Math.max(0, y), dn = Math.max(0, -y), wall = 1 - Math.abs(y);
  out[0] = 0.085 * wall + 0.06 * up + 0.085 * dn; out[1] = 0.080 * wall + 0.06 * up + 0.075 * dn; out[2] = 0.082 * wall + 0.066 * up + 0.070 * dn;
}

const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const sets = BOXES.map((b) => {
  const n = new THREE.Vector3(...b.aim).normalize(), x = new THREE.Vector3(0, 1, 0).cross(n).normalize(), y = n.clone().cross(x), p = new THREE.Vector3(...b.pos);
  return { b, n, x, y, pn: p.dot(n), px: p.dot(x), py: p.dot(y) };
});
/** Radiance that arrives at the drone from direction `d`. */
export function radiance(d: THREE.Vector3, c: Float32Array): void {
  room(d.y, c);
  for (const s of sets) {
    const dn = d.dot(s.n);
    if (dn > -1e-3) continue;
    const t = s.pn / dn;
    if (t < 0) continue;
    const u = Math.abs(t * d.dot(s.x) - s.px) / (s.b.w / 2), v = Math.abs(t * d.dot(s.y) - s.py) / (s.b.h / 2);
    if (u > 1.05 || v > 1.05) continue;
    // Brighter in the middle where the lamp sits behind the cloth
    const e = (1 - smooth(1 - s.b.soft * 0.18, 1.02, u)) * (1 - smooth(1 - s.b.soft * 0.18, 1.02, v)), hot = 1 - s.b.soft * 0.62 * Math.min(1, Math.hypot(u, v) / 1.2);
    for (let q = 0; q < 3; q++) c[q] = c[q]! * (1 - e) + s.b.color[q]! * s.b.power * e * hot;
  }
}

/** Equirectangular picture of the studio as seen from the drone. */
export function studioLight(gain: number, w = 512): THREE.DataTexture {
  const h = w / 2, px = new Uint16Array(w * h * 4), c = new Float32Array(3), half = THREE.DataUtils.toHalfFloat, d = new THREE.Vector3();
  for (let j = 0; j < h; j++) {
    const lat = ((j + 0.5) / h - 0.5) * Math.PI, sy = Math.sin(lat), cy = Math.cos(lat);
    for (let i = 0; i < w; i++) {
      const lon = ((i + 0.5) / w - 0.5) * 2 * Math.PI, o = (j * w + i) * 4;
      radiance(d.set(Math.cos(lon) * cy, sy, Math.sin(lon) * cy), c);
      for (let q = 0; q < 3; q++) px[o + q] = half(c[q]! * gain);
      px[o + 3] = half(1);
    }
  }
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

export interface LightSample { dir: THREE.Vector3; color: THREE.Color }
/** Directions distributed like the light that falls on the bench. The colours of all samples add up to white: an open bench receives 1. */
export function lightSamples(n: number): LightSample[] {
  const nu = 96, nv = 32, cdf = new Float64Array(nu * nv), c = new Float32Array(3), d = new THREE.Vector3();
  let sum = 0;
  const dir = (u: number, y: number) => { const r = Math.sqrt(1 - y * y), a = u * Math.PI * 2; return d.set(Math.cos(a) * r, y, Math.sin(a) * r); };
  // Equal steps in y are equal solid angles.
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const y = (j + 0.5) / nv; radiance(dir((i + 0.5) / nu, y), c); sum += (c[0]! + c[1]! + c[2]!) * y; cdf[j * nu + i] = sum; }
  const out: LightSample[] = [], total = new THREE.Color(0, 0, 0);
  for (let k = 0; k < n; k++) {
    // Golden ratio order: every prefix of the list covers the lamps evenly.
    const t = ((k + 0.5) * 0.61803398875) % 1 * sum;
    let lo = 0, hi = cdf.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m]! < t) lo = m + 1; else hi = m; }
    const i = lo % nu, j = Math.floor(lo / nu), ju = ((k + 0.5) * 0.7548776662) % 1, jv = ((k + 0.5) * 0.5698402909) % 1;
    const s = dir((i + ju) / nu, Math.max(0.1, (j + jv) / nv)).clone();
    radiance(s, c);
    // The strips are bare tubes in the reflections, but their shadows should read as large cloth panels.
    const q = 0.085 * Math.sqrt(((k + 0.5) * 0.4502775) % 1), b = k * 2.39996;
    s.x += Math.cos(b) * q; s.z += Math.sin(b) * q; s.normalize();
    const l = (c[0]! + c[1]! + c[2]!) / 3, color = new THREE.Color(c[0]! / l, c[1]! / l, c[2]! / l);
    out.push({ dir: s, color }); total.add(color);
  }
  for (const s of out) { s.color.r /= total.r; s.color.g /= total.g; s.color.b /= total.b; }
  return out;
}
