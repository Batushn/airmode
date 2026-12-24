// What a listener outside of the drone hears: distance, doppler, air absorption, direction and the reflection from the ground.
export interface Outside { doppler: number; gain: number; panL: number; panR: number; absorb: number; echoDelay: number; echoGain: number; axial: number; distance: number }
export interface Ears {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  /** Unit vector to the right of the listener. */
  rx: number; ry: number; rz: number;
  /** Above the ground, m */
  height: number;
}
export const makeOutside = (): Outside => ({ doppler: 1, gain: 1, panL: 0.7, panR: 0.7, absorb: 16000, echoDelay: 0, echoGain: 0, axial: 0.5, distance: 1 });

const C = 343;
/** Loudness over distance. Gentler than 1/d, otherwise a quad behind the next tree would be silent on laptop speakers. */
export const distanceGain = (d: number): number => 1.5 / Math.pow(1 + d / 1.6, 0.82);
/** Distance at which the air has taken 3 dB, solved for the frequency (about 0.01 dB/m at 2 kHz, growing with f^1.7). */
export const absorption = (d: number): number => Math.min(17000, 2000 * Math.pow(300 / Math.max(d, 1), 0.59));

export function outside(o: Outside, e: Ears, x: number, y: number, z: number, vx: number, vy: number, vz: number, upX: number, upY: number, upZ: number, agl: number): Outside {
  const dx = x - e.x, dy = y - e.y, dz = z - e.z;
  const d = Math.max(0.3, Math.hypot(dx, dy, dz));
  const nx = dx / d, ny = dy / d, nz = dz / d;
  const away = vx * nx + vy * ny + vz * nz, chase = e.vx * nx + e.vy * ny + e.vz * nz;
  o.distance = d;
  o.doppler = Math.min(1.6, Math.max(0.6, (C + chase) / Math.max(60, C + away)));
  o.gain = distanceGain(d);
  o.absorb = absorption(d);
  // Sound bends around the head: never fully on one side, and centred when very close.
  const side = (nx * e.rx + ny * e.ry + nz * e.rz) * 0.8 * Math.min(1, d / 1.5);
  const a = (1 + side) * (Math.PI / 4);
  o.panL = Math.cos(a);
  o.panR = Math.sin(a);
  const flat = Math.hypot(dx, dz), hs = Math.max(0.05, agl), he = Math.max(0.1, e.height);
  const d2 = Math.hypot(flat, hs + he);
  o.echoDelay = Math.max(0, d2 - Math.hypot(flat, hs - he)) / C;
  o.echoGain = (0.62 * d) / Math.max(d, d2);
  o.axial = Math.abs(nx * upX + ny * upY + nz * upZ);
  return o;
}
