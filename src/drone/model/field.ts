// Ambient occlusion of the airframe as a small 3D texture: which part of the sphere is open, per cell, as first order harmonics.
// It works per pixel and per normal, so big flat plates get the soft shade of the battery or the stack without extra vertices.
import * as THREE from 'three';
import type { Geo, V3 } from './geo';

export interface Field { texture: THREE.Data3DTexture; min: V3; size: V3; cell: number }

/** 26 directions of a cube, normalised, with the solid angle they stand for. */
const DIRS: [number, number, number, number][] = [];
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
  const n = Math.hypot(x, y, z);
  if (n) DIRS.push([x / n, y / n, z / n, [0, 0.0417, 0.0350, 0.0410][Math.round(n * n)]]);
}
const TOTAL = DIRS.reduce((a, d) => a + d[3], 0);

/** `solids` are in mm. `res` is the number of cells along the longest side. */
export function bakeField(solids: { geo: Geo; m?: THREE.Matrix4 }[], res: number): Field {
  const lo = new THREE.Vector3(1e9, 1e9, 1e9), hi = lo.clone().negate(), p = new THREE.Vector3();
  for (const { geo, m } of solids) { const { pos, nv } = geo.raw; for (let i = 0; i < nv; i++) { p.fromArray(pos, i * 3); if (m) p.applyMatrix4(m); lo.min(p); hi.max(p); } }
  const span = Math.max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z), cell = span / res;
  lo.subScalar(cell * 2.5); hi.addScalar(cell * 2.5);
  const nx = Math.ceil((hi.x - lo.x) / cell), ny = Math.ceil((hi.y - lo.y) / cell), nz = Math.ceil((hi.z - lo.z) / cell);

  // Occupancy at half the cell size, by dense sampling of the triangles. The empty border lets the rays run without bounds checks.
  const f = 2, reach = 26, pad = reach + 2, sx = nx * f + 2 * pad, sy = ny * f + 2 * pad, sz = nz * f + 2 * pad, h = cell / f;
  const occ = new Uint8Array(sx * sy * sz), near = new Uint8Array(nx * ny * nz);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), ox = lo.x - pad * h, oy = lo.y - pad * h, oz = lo.z - pad * h;
  for (const { geo, m } of solids) {
    const { pos, idx, ni } = geo.raw;
    for (let t = 0; t < ni; t += 3) {
      a.fromArray(pos, idx[t] * 3); b.fromArray(pos, idx[t + 1] * 3); c.fromArray(pos, idx[t + 2] * 3);
      if (m) { a.applyMatrix4(m); b.applyMatrix4(m); c.applyMatrix4(m); }
      const n = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / (h * 0.8)));
      const x0 = (a.x - ox) / h, y0 = (a.y - oy) / h, z0 = (a.z - oz) / h, ux = (b.x - a.x) / h / n, uy = (b.y - a.y) / h / n, uz = (b.z - a.z) / h / n, vx = (c.x - a.x) / h / n, vy = (c.y - a.y) / h / n, vz = (c.z - a.z) / h / n;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) occ[((x0 + ux * i + vx * j) | 0) + sx * (((y0 + uy * i + vy * j) | 0) + sy * ((z0 + uz * i + vz * j) | 0))] = 1;
    }
  }
  // Only cells that a surface can sample are worth tracing.
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const q = 2 * x + pad + sx * (2 * y + pad + sy * (2 * z + pad)), r = q + sx * sy;
    if (!(occ[q] | occ[q + 1] | occ[q + sx] | occ[q + sx + 1] | occ[r] | occ[r + 1] | occ[r + sx] | occ[r + sx + 1])) continue;
    for (let k = Math.max(0, z - 2); k <= Math.min(nz - 1, z + 2); k++) for (let j = Math.max(0, y - 2); j <= Math.min(ny - 1, y + 2); j++) near.fill(1, nx * (j + ny * k) + Math.max(0, x - 2), nx * (j + ny * k) + Math.min(nx - 1, x + 2) + 1);
  }
  // Every ray starts at the same place inside its cell, so its steps are fixed offsets. Far blockers cover less of the cone.
  const rays = DIRS.map((d) => {
    const at: number[] = [], open: number[] = [];
    for (let s = 1.2; s < reach; s += s < 5 ? 1 : 1.6) {
      const o = Math.floor(1 + d[0] * s) + sx * (Math.floor(1 + d[1] * s) + sy * Math.floor(1 + d[2] * s));
      if (at.at(-1) !== o) { at.push(o); open.push(Math.max(0, (s / reach - 0.25) * 0.9)); }
    }
    const w = d[3] / TOTAL;
    return { at: Int32Array.from(at), open, w, wx: w * d[0], wy: w * d[1], wz: w * d[2] };
  });
  const out = new Uint8Array(nx * ny * nz * 4);
  for (let z = 0, o = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, o++) {
    let l0 = 0, x1 = 0, y1 = 0, z1 = 0;
    if (!near[o]) l0 = 1;
    else {
      const q = 2 * x + pad + sx * (2 * y + pad + sy * (2 * z + pad));
      for (const r of rays) {
        const { at } = r; let open = 1;
        for (let i = 0; i < at.length; i++) if (occ[q + at[i]]) { open = r.open[i]; break; }
        l0 += r.w * open; x1 += r.wx * open; y1 += r.wy * open; z1 += r.wz * open;
      }
    }
    // AO(n) = L0 + 2 L1 . n
    out[o * 4] = 255 * Math.min(1, Math.max(0, x1 + 0.5)); out[o * 4 + 1] = 255 * Math.min(1, Math.max(0, y1 + 0.5)); out[o * 4 + 2] = 255 * Math.min(1, Math.max(0, z1 + 0.5)); out[o * 4 + 3] = 255 * Math.min(1, l0);
  }
  const texture = new THREE.Data3DTexture(out, nx, ny, nz);
  texture.format = THREE.RGBAFormat; texture.type = THREE.UnsignedByteType;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1; texture.needsUpdate = true;
  return { texture, min: [lo.x, lo.y, lo.z], size: [nx * cell, ny * cell, nz * cell], cell };
}
