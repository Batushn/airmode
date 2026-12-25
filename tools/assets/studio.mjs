// Generated photo studio for the garage: a dark room, a big overhead soft box, two strip lights and a rim light. Long soft highlights show
// the shape of carbon, aluminium and plastic better than any photographed room.
import { direction } from './hdr.mjs';

const norm = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** at: direction of the centre, size: half extents as tangents, roll in degrees, falloff: brightness at the edge relative to the centre. */
const BOXES = [
  { at: [-0.12, 1, 0.1], size: [0.95, 0.5], roll: 0, color: [1, 0.985, 0.96], power: 7.5, falloff: 0.55 }, // key, overhead
  { at: [-1, 0.28, -0.35], size: [0.17, 0.95], roll: 4, color: [0.93, 0.97, 1], power: 5.5, falloff: 0.5 }, // cool strip, left
  { at: [1, 0.22, 0.12], size: [0.13, 0.85], roll: -5, color: [1, 0.95, 0.88], power: 4, falloff: 0.5 }, // warm strip, right
  { at: [0.35, 0.42, -1], size: [0.75, 0.16], roll: 0, color: [1, 1, 1], power: 4.5, falloff: 0.45 }, // rim, behind the drone
  { at: [0.25, 0.1, 1], size: [0.7, 0.45], roll: 0, color: [1, 0.98, 0.95], power: 0.5, falloff: 0.3 }, // weak fill from the camera
].map((b) => {
  const f = norm(b.at);
  const side = norm(cross(Math.abs(f[1]) > 0.9 ? [0, 0, -1] : [0, 1, 0], f)), up = cross(f, side);
  const c = Math.cos((b.roll * Math.PI) / 180), s = Math.sin((b.roll * Math.PI) / 180);
  return { ...b, f, u: side.map((v, i) => v * c + up[i] * s), v: up.map((v, i) => v * c - side[i] * s) };
});

export function renderStudio(w, h) {
  const data = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = direction(x, y, w, h);
    // Room: painted dark grey walls, light pool on the floor below the key light, darker ceiling.
    const floor = smooth(0.02, -0.25, d[1]);
    const pool = floor * (0.05 + 0.16 * smooth(-0.15, -0.95, d[1]));
    const wall = (1 - floor) * (0.035 + 0.05 * smooth(0.9, 0, Math.abs(d[1])));
    const c = [(wall + pool) * 1.0, (wall + pool) * 1.0, wall * 1.06 + pool * 0.98];
    for (const b of BOXES) {
      const z = dot(d, b.f);
      if (z <= 0.05) continue;
      const u = dot(d, b.u) / z / b.size[0], v = dot(d, b.v) / z / b.size[1];
      // Wide enough for the gain map of the background to follow.
      const edge = smooth(1 + 0.05 / b.size[0], 1 - 0.05 / b.size[0], Math.abs(u)) * smooth(1 + 0.05 / b.size[1], 1 - 0.05 / b.size[1], Math.abs(v));
      // Spill of the diffuser on the wall around the box.
      const spill = 0.02 * Math.exp(-3 * Math.max(0, Math.hypot(Math.max(0, Math.abs(u) - 1) * b.size[0], Math.max(0, Math.abs(v) - 1) * b.size[1])) ) * b.power * 0.4;
      const inside = edge * b.power * (b.falloff + (1 - b.falloff) * Math.exp(-1.4 * (u * u + v * v)));
      for (let k = 0; k < 3; k++) c[k] += (inside + spill) * b.color[k];
    }
    data.set(c, (y * w + x) * 3);
  }
  return { w, h, data };
}
