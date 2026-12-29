// The beds of the tuff: where each one lies, how far it stands out and what colour it has. The offline generator takes the relief from here (cappadocia/bake),
// the shader of the stone the colour (cappadocia/prefabs), so that a hard grey bed that sticks out of a wall is also the grey band on it.
/** Lowest and highest bed height, and the step of the tables. */
export const S0 = -12, S1 = 128, STEP = 0.1, N = Math.round((S1 - S0) / STEP);
/** Height in the beds: almost level, gently warped. The same formula runs in the shader (STRATA_GLSL). */
export const strata = (x: number, y: number, z: number): number => y - 1.3 * Math.sin(x / 83 + 1.3) * Math.cos(z / 97 - 0.4) - 0.6 * Math.sin((x + z) / 41 + 2.1) - 0.3 * Math.sin((x - z) / 23 + 0.7);
export const STRATA_GLSL = /* glsl */ `
float cappaStrata(vec3 p) { return p.y - 1.3 * sin(p.x / 83.0 + 1.3) * cos(p.z / 97.0 - 0.4) - 0.6 * sin((p.x + p.z) / 41.0 + 2.1) - 0.3 * sin((p.x - p.z) / 23.0 + 0.7); }`;

const hash = (i: number, j: number, s = 0): number => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 2147483647 ^ 0x2545f491); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const smooth = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

type RGB = [number, number, number];
/** Colour of a bed as a factor on the pale cream of the stone. Ignimbrite of Cappadocia: whitish ash, dusty pink and ochre bands, thin harder grey-brown beds. */
const KINDS: { rgb: RGB; relief: number }[] = [
  { rgb: [1.04, 1.03, 1.02], relief: -0.15 }, // white ash, soft: worn back
  { rgb: [1, 0.97, 0.93], relief: 0 }, // cream
  { rgb: [1.03, 0.83, 0.76], relief: 0.05 }, // dusty pink
  { rgb: [1.05, 0.88, 0.66], relief: 0.15 }, // ochre
  { rgb: [0.74, 0.68, 0.62], relief: 0.9 }, // hard grey-brown bed: stands out as a ledge
];
export interface Beds { relief: Float32Array; rgb: Float32Array }
/** One sample per STEP from S0 up. */
export const BEDS: Beds = ((): Beds => {
  const relief = new Float32Array(N + 1), rgb = new Float32Array((N + 1) * 3);
  let y = S0, i = 0, lastHard = S0;
  while (y < S1) {
    const r = hash(i, 5, 77), hard = y - lastHard > 4.5 + 5 * hash(i, 6, 78) && r < 0.6;
    // Pink in the middle of the walls, ochre low down, white ash everywhere
    const pick = hash(i, 7, 79), pink = smooth(-2, 8, y) * smooth(34, 18, y) * 0.5, ochre = smooth(10, -4, y) * 0.35 + 0.12;
    const kind = hard ? 4 : pick < pink ? 2 : pick < pink + ochre ? 3 : pick < pink + ochre + 0.38 ? 0 : 1;
    const t = hard ? 0.35 + 0.6 * hash(i, 8, 80) : 0.5 + 2.1 * hash(i, 9, 81) ** 1.5, o = KINDS[kind]!, depth = 0.55 + 0.45 * hash(i, 10, 82);
    for (let k = Math.max(0, Math.floor((y - S0) / STEP)); k <= Math.min(N, (y + t - S0) / STEP); k++) {
      const u = ((S0 + k * STEP) - y) / t;
      // Rounded edges: a groove where two beds meet
      relief[k] = (o.relief + (kind === 4 ? 0 : (hash(i, 11, 83) - 0.5) * 0.4)) - 0.55 * Math.abs(2 * u - 1) ** 4;
      for (let c = 0; c < 3; c++) rgb[k * 3 + c] = 1 + (o.rgb[c]! - 1) * depth;
    }
    if (hard) lastHard = y;
    y += t; i++;
  }
  return { relief, rgb };
})();
/** Relief of the bed at bed height s: positive stands out. */
export const bed = (s: number): number => { const v = Math.min(N - 0.001, Math.max(0, (s - S0) / STEP)), i = Math.floor(v), f = v - i; return BEDS.relief[i]! + (BEDS.relief[i + 1]! - BEDS.relief[i]!) * f; };
/** 1 inside a hard bed, for the colour of the generator. */
export const hardness = (s: number): number => { const v = Math.min(N, Math.max(0, Math.round((s - S0) / STEP))); return BEDS.rgb[v * 3 + 2]! < 0.85 ? 1 : 0; };
