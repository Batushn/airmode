// The Library of Celsus, the gate of the agora, the Temple of Hadrian, the fountain of Trajan, the gate of Hercules and the Memmius monument.
// Front along local +Z, floor at 0, metres. Dimensions: see plan.ts.
import { prefab, seed } from '../../world/prefabs/industrial/define';
import { archRect, lerp, rect, type Kit, type P2, type P3 } from '../../world/prefabs/industrial/kit';
import { keep, ragged, weather } from './ruin';
import { brick, broken, column, entablature, GREY, loft, marble, NEW, pedestal, rubble, solidBox, statue, TEX, voussoirs, WARM, type Mode, type Rect } from './stone';

/** Door or window frame of three fasciae with a cornice on top; the opening is x0..x1, y0..y1. */
function frame(k: Kit, x0: number, y0: number, x1: number, y1: number, w = 0.3, z = 0, cornice = true, sill = false): void {
  k.hit(null, () => {
    marble(k, 'plain', NEW);
    for (const [a, d] of [[w, 0.1], [w * 0.68, 0.14], [w * 0.36, 0.18]] as const) {
      for (const s of [-1, 1]) { const x = s < 0 ? x0 - a / 2 : x1 + a / 2; k.box(x, (y0 + y1) / 2, z + d / 2, a, y1 - y0, d, { skip: '-z' }); }
      k.box((x0 + x1) / 2, y1 + a / 2, z + d / 2, x1 - x0 + a * 2, a, d, { skip: '-z' }); if (sill) k.box((x0 + x1) / 2, y0 - a / 2, z + d / 2 + 0.03, x1 - x0 + a * 2, a, d, { skip: '-z' });
    }
    if (cornice) { loft(k, [x0 - w, z, x1 + w, z + 0.12], y1 + w, [[0, 0], [0.02, 0.12], [0.06, 0.15], [0.08, 0.22], [0.2, 0.25], [0.24, 0.34]], { sides: '+z+x-x' }); }
  });
}
/** Triangular pediment on a cornice that is `w` wide. */
function gable(k: Kit, cx: number, y: number, w: number, rise: number, z0: number, z1: number): void {
  k.hit('concrete', () => marble(k, 'carved', 0.88).poly([[cx - w / 2 + 0.35, y], [cx + w / 2 - 0.35, y], [cx, y + rise - 0.2]], [], z1 - z0 - 0.34, { z: (z0 + z1) / 2 - 0.17 }));
  marble(k, 'plain', 0.93);
  for (const s of [-1, 1]) { const a = (o: number): P3 => [cx + s * (w / 2 + 0.02), y + o, (z0 + z1) / 2], b = (o: number): P3 => [cx - s * 0.02, y + rise + o, (z0 + z1) / 2]; k.beam(a(0.09), b(0.05), 0.17, z1 - z0, { up: [0, 0, 1], bevel: 0.02 }); k.at(0, 0, 0.09, () => k.beam(a(0.24), b(0.2), 0.13, z1 - z0 + 0.18, { up: [0, 0, 1], bevel: 0.03 })); k.hit(null, () => k.detail(55, () => { for (let i = 1; i < 10; i++) { const p = lerp(0.06, 0.94, i / 10); k.box(cx + s * (w / 2) * (1 - p), y + rise * p - 0.05, z1 - 0.13, 0.09, 0.1, 0.12); } })); }
}
/** Segmental pediment, `miss` = wedge stones that have fallen. */
function segment(k: Kit, cx: number, y: number, w: number, rise: number, z0: number, z1: number, miss: number[] = []): void {
  const R = (w * w / 4 + rise * rise) / (2 * rise), cy = y + rise - R, a = Math.asin(w / 2 / R), m = Math.PI / 2;
  k.hit('concrete', () => marble(k, 'carved', 0.86).poly(archRect(cx - w / 2 + 0.3, y - 0.02, cx + w / 2 - 0.3, y, rise - 0.26, 10), [], z1 - z0 - 0.4, { z: (z0 + z1) / 2 - 0.2 }));
  voussoirs(k, cx, cy, R - 0.24, R - 0.1, z0, z1, 9, m - a, m + a, () => 0.92, miss); voussoirs(k, cx, cy, R - 0.1, R + 0.05, z0, z1 + 0.14, 9, m - a - 0.02, m + a + 0.02, () => 0.95, miss);
}
/** Flat pilaster with tendrils or in courses, and a plain capital. */
function pilaster(k: Kit, x: number, y: number, h: number, w: number, z: number, d = 0.14, ped = 0, face: Mode = 'carved'): void {
  k.hit(null, () => {
    const r: Rect = [x - w / 2, z, x + w / 2, z + d], c = w * 1.05; if (ped) { marble(k, 'plain', 0.9); loft(k, r, y, [[0.06, 0], [0.06, 0.18], [0, 0.25], [0, ped - 0.12], [0.06, ped - 0.06], [0.06, ped]], { sides: '+z+x-x' }); }
    marble(k, face, 0.9); loft(k, r, y + ped, [[0, 0], [0, h - ped - c]], { sides: '+z', top: false, v: (q) => (face === 'carved' ? q / w : q) }); marble(k, 'plain', 0.9); loft(k, r, y + ped, [[0, 0], [0, h - ped - c]], { sides: '+x-x', top: false });
    loft(k, r, y + h - c, [[0, 0], [0.03, 0.04], [0.01, 0.08], [0.03, c * 0.5], [0.13, c * 0.84], [0.16, c * 0.88], [0.16, c]], { sides: '+z+x-x' });
  });
}

const library = prefab({
  id: 'ephesus_library', en: 'Library of Celsus', tr: 'Celsus Kütüphanesi', cat: 'structure', tags: ['ruin', 'landmark', 'ephesus'], params: [], tex: TEX,
  build(k) {
    const F = 1.9, U = F + 8.2, L = [1.85, 4.25, 7.3, 9.7]; k.solid = 'concrete';
    // Nine steps
    // Nine steps of blocks: old marble gone warm, grey ones, and the white ones of the rebuilding
    for (let i = 0; i < 9; i++) { const y0 = i ? (i * F) / 9 : -0.7, y1 = ((i + 1) * F) / 9, z1 = 5.6 - i * 0.33; for (let x = -10.8; x < 10.79;) { const l = Math.min(10.8 - x, k.r(1.3, 2.9)), f = 0.84 + 0.04 * (i % 3) + k.r(-0.03, 0.03), c = k.chance(0.2) ? NEW : k.chance(0.55) ? WARM : ([0.86, 0.86, 0.84] as P3); marble(k, 'plain', [c[0] * f, c[1] * f, c[2] * f]).box(x + l / 2, (y0 + y1) / 2, (z1 - 1) / 2, l - 0.01, y1 - y0, z1 + 1, { bevel: 0.018, align: true, skip: '-y-z' }); x += l; } }
    for (const s of [-1, 1]) { pedestal(k, s * 11.62, -0.5, 4.5, 1.35, 3.0, 2.1, 0.88, 'letters'); marble(k, 'ashlar', 0.84).box(s * 11.55, 1, 1.3, 1.4, 3.6, 4.1, { bevel: 0.03, align: true }); }
    // Front wall with doors, windows and niches
    const doors: [x: number, w: number, h: number][] = [[-5.78, 1.72, 3.55], [0, 2.2, 4.6], [5.78, 1.72, 3.55]], holes: P2[][] = [];
    for (const [x, w, h] of doors) {
      const wl = x ? F + 4.35 : F + 5.35, wh = x ? 1.95 : 1.1, uw = x ? 1.6 : 1.95, uh = x ? 2.15 : 2.7;
      holes.push(rect(x - w / 2, F + 0.12, x + w / 2, F + h), rect(x - w / 2, wl, x + w / 2, wl + wh), rect(x - uw / 2, U + 0.12, x + uw / 2, U + uh));
      frame(k, x - w / 2, F + 0.12, x + w / 2, F + h, 0.34); frame(k, x - w / 2, wl, x + w / 2, wl + wh, 0.16, 0, false); frame(k, x - uw / 2, U + 0.12, x + uw / 2, U + uh, 0.22, 0, true);
      for (const s of [-1, 1]) k.hit(null, () => marble(k, 'plain', 0.9).box(x + s * (w / 2 + 0.2), F + h + 0.42, 0.16, 0.16, 0.5, 0.22, { bevel: 0.05 }));
    }
    for (const x of [-8.5, -3.05, 3.05, 8.5]) {
      holes.push(rect(x - 0.52, F + 1.4, x + 0.52, F + 3.75)); frame(k, x - 0.52, F + 1.4, x + 0.52, F + 3.75, 0.2, 0, false, true);
      // The niche goes deep into the wall: dark back, sides and soffit in its own shade, so the statue stands out against it
      k.hit(null, () => { marble(k, 'plain', 0.34).box(x, F + 2.55, -0.9, 1.1, 2.5, 0.2); marble(k, 'plain', 0.5); for (const e of [-1, 1]) k.box(x + e * 0.51, F + 2.57, -0.45, 0.02, 2.34, 0.86); marble(k, 'plain', 0.4).box(x, F + 3.73, -0.45, 1.04, 0.02, 0.86); marble(k, 'plain', 0.62).box(x, F + 1.41, -0.45, 1.04, 0.02, 0.86); marble(k, 'carved', 0.88); loft(k, [x - 0.78, 0, x + 0.78, 0.07], F + 4.15, [[0, 0], [0, 0.72]], { sides: '+z', top: true, v: (q) => q / 0.72 }); marble(k, 'plain', 0.88); loft(k, [x - 0.8, 0, x + 0.8, 0.08], F + 4.87, [[0, 0], [0.1, 0.08], [0.1, 0.16]], { sides: '+z+x-x', bottom: true }); });
      statue(k, x, F + 1.45, -0.34, 1.98, x * 2, { seed: Math.round(x * 3) + 40, head: x !== 3.05 });
    }
    marble(k, 'ashlar', [0.97, 0.93, 0.85]).poly(broken(k, -10.25, 10.25, F, () => U + 5.95, 1.6, 0.14), holes, 1.0, { z: -0.5, align: true });
    // Rain ran down the wall from under both cornices, between the openings
    k.detail(80, () => { for (const [a, b] of [[-10.25, -9.02], [-7.98, -6.64], [-4.92, -3.57], [-2.53, -1.1], [1.1, 2.53], [3.57, 4.92], [6.64, 7.98], [9.02, 10.25]] as const) for (const [top, len] of [[F + 6.93, 2.3], [U + 5.12, 2.1]] as const) for (let i = 0; i < Math.max(1, Math.round((b - a) / 0.45)); i++) if (k.chance(0.75)) { const sw = k.r(0.22, 0.5), x = k.r(a + sw / 2, b - sw / 2), sh = k.r(0.9, len); k.decal(k.chance(0.5) ? 'streak0' : 'streak1', x, top - sh / 2, sw, sh, { z: 0.012, alpha: k.r(0.6, 0.95), tint: '#7d6c56' }); } });
    // Lower order: four pairs of composite columns, one entablature that steps forward over each pair
    const y1 = F + 6.95, tint: P3[] = [WARM, [0.93, 0.89, 0.84], [0.9, 0.9, 0.92], [0.96, 0.86, 0.78]];
    entablature(k, [-10.2, -0.1, 10.2, 0.16], y1, 1.25, { sides: '+z+x-x', far: 45 });
    for (const s of [-1, 1]) {
      L.forEach((x, i) => { column(k, s * x, F, 1.5, 6.95, 0.64, { pedestal: 1.06, cap: 0.76, shade: tint[(i + (s > 0 ? 2 : 0)) % 4], far: 40 }); pilaster(k, s * x, F, 6.95, 0.62, 0, 0.13, 1.06); });
      for (const [a, b] of [[1.5, 4.6], [6.95, 10.05]] as const) {
        const q: Rect = s > 0 ? [a, 0.02, b, 1.85] : [-b, 0.02, -a, 1.85]; entablature(k, q, y1 + 0.006, 1.25, { sides: '+z+x-x', far: 45 });
        const m = (q[0] + q[2]) / 2; marble(k, 'plain', 0.88); k.hit(null, () => loft(k, [q[0] + 0.05, 0.02, q[2] - 0.05, 1.72], U, [[0.05, 0], [0.05, 0.12], [0, 0.18], [0, 0.42], [0.05, 0.48]], { sides: '+z+x-x' })); solidBox(k, [q[0], 0, q[2], 1.75], U, U + 0.48);
        pedestal(k, m, U + 0.48, 0.72, 0.82, 1.35, 0.7, 0.92, 'letters');
      }
      // Upper order: columns above the lower ones, but paired over the doors
      L.forEach((x, i) => { column(k, s * x, U + 0.48, 1.3, 4.67, 0.52, { cap: 0.62, shade: tint[(i + (s > 0 ? 1 : 3)) % 4], far: 40 }); pilaster(k, s * x, U + 0.1, 5.05, 0.5, 0, 0.12); });
    }
    const y2 = U + 5.15, E2 = 0.86; entablature(k, [-10.15, -0.1, 10.15, 0.14], y2, E2, { sides: '+z+x-x', far: 45 });
    for (const [a, b] of [[-2.2, 2.2], [3.9, 7.65], [-7.65, -3.9], [9.4, 10.02], [-10.02, -9.4]] as const) entablature(k, [a, 0.02, b, 1.62], y2 + 0.006, E2, { sides: '+z+x-x', far: 45 });
    const y3 = y2 + E2 + 0.006; gable(k, 0, y3, 5.0, 1.12, 0.1, 1.86); segment(k, -5.78, y3, 4.4, 1.14, 0.1, 1.86); segment(k, 5.78, y3, 4.4, 1.05, 0.1, 1.86, [5, 6]);
    marble(k, 'plain', 0.86); for (const s of [-1, 1]) { k.beam([s * 10.35, y3 + 0.08, 0.98], [s * 9.45, y3 + 0.5, 0.98], 0.2, 1.5, { up: [0, 0, 1], bevel: 0.03 }); k.chunk(s * 9.7, y3 + 0.3, 0.5, 0.7, 0.5, 0.6, 0.2); } k.chunk(5.1, y3 + 0.25, 0.9, 0.7, 0.5, 0.5, 0.3);
    // The reading room: rubble and brick, open to the sky, niches for 12000 scrolls, the apse opposite the door
    const H = (x: number): number => F + 7 + 0.8 * Math.sin(x * 0.7) + 0.6 * Math.sin(x * 1.9 + 2);
    marble(k, 'paving', 0.82).box(0, F - 0.15, -6.6, 19.6, 0.3, 11.4, { align: true, skip: '-y' });
    const niches = (from: number, to: number, y: number): P2[][] => { const o: P2[][] = [], n = Math.floor((to - from) / 2.05); for (let i = 0; i < n; i++) { const x = lerp(from, to, (i + 0.5) / n); o.push(rect(x - 0.55, y, x + 0.55, y + (y > F + 2 ? 1.85 : 2.35))); } return o; };
    for (const s of [-1, 1]) k.at(s * 9.1, 0, -6.6, () => {
      const top = ragged(k, -5.7, 5.7, F - 2.6, (x) => H(x + s * 3) + (s > 0 ? 0.2 : 0.8), 0.9, 0.35, () => F + 6); rubble(k, 0.82).poly(top, [], 0.85, { z: -0.42, align: true }); brick(k, 0.86).poly(top.map(([x, y]): P2 => [x, Math.max(F, y - 0.25)]), [...niches(-5.2, 5.2, F + 0.95), ...niches(-5.2, 5.2, F + 3.75)], 0.6, { z: 0.31, align: true });
    }, s > 0 ? -90 : 90);
    // Its middle has fallen, so that a craft gets out over it
    const fall = (x: number): number => 2.9 * Math.exp(-((x / 3.4) ** 4));
    const over = keep([[-8.6, -3.4, F + 6], [3.4, 8.6, F + 6], [-2.8, 2.8, F + 4.5]]);
    rubble(k, 0.8).poly([...ragged(k, -9.8, 9.8, F - 2.6, (x) => H(x) + 0.7 - fall(x), 0.9, 0.35, over)], [], 0.7, { z: -13.6, align: true }); brick(k, 0.84).poly(ragged(k, -9.6, 9.6, F, (x) => H(x) + 0.4 - fall(x), 0.9, 0.3, over), [archRect(-2.1, F + 0.9, 2.1, F + 2.5, 1.7, 12), ...[-7.4, -4.6, 4.6, 7.4].flatMap((x) => [rect(x - 0.55, F + 0.95, x + 0.55, F + 3.3), rect(x - 0.55, F + 3.75, x + 0.55, F + 5.6)])], 0.9, { z: -12.75, align: true });
    marble(k, 'ashlar', 0.8).box(0, F + 0.45, -12.0, 19, 0.9, 0.5, { bevel: 0.03, align: true }); k.hit(null, () => rubble(k, 0.6).box(0, F + 2.4, -13.24, 4.6, 3.9, 0.06));
    for (const [x, w, h] of doors) k.opening(x, F + 0.15 + h / 2, 0.6, w - 0.1, h - 0.3); k.opening(0, U + 1.45, 0.3, 1.85, 2.4);
  },
});

/** Outline of a pier wall with an arched passage. */
const passage = (x0: number, x1: number, H: number, a: number, b: number, spring: number): P2[] => { const r = (b - a) / 2, c = (a + b) / 2, arc: P2[] = Array.from({ length: 15 }, (_, i): P2 => { const t = Math.PI * (1 - i / 14); return [c + Math.cos(t) * r, spring + Math.sin(t) * r]; }); return [[x0, 0], [a, 0], ...arc, [b, 0], [x1, 0], [x1, H], [x0, H]]; };
const gate = prefab({
  id: 'ephesus_agora_gate', en: 'Gate of Mazaeus and Mithridates', tr: 'Mazeus ve Mithridates Kapısı', cat: 'structure', tags: ['ruin', 'gap', 'ephesus'], params: [], tex: TEX,
  build(k) {
    k.solid = 'concrete'; const H = 6.1, E = 1.35, grey = (i: number): P3 => { const q = 0.86 + 0.28 * ((i * 7) % 5) / 5; return [GREY[0] * q, GREY[1] * q, GREY[2] * q]; };
    marble(k, 'paving', 0.84).box(0, -0.4, 0.2, 17.2, 0.84, 7.2, { align: true, skip: '-y' });
    const part = (x0: number, x1: number, z0: number, z1: number, a: number, b: number, spring: number): void => {
      const r = (b - a) / 2, c = (a + b) / 2;
      // Grey-blue marble, darker than the library beside it
      marble(k, 'ashlar', [0.76, 0.78, 0.8]).poly(passage(x0, x1, H, a, b, spring), [], z1 - z0, { z: (z0 + z1) / 2, align: true });
      k.hit(null, () => {
        voussoirs(k, c, spring, r - 0.02, r + 0.56, z1 - 0.3, z1 + 0.08, 11, 0, Math.PI, grey); voussoirs(k, c, spring, r - 0.02, r + 0.5, z0 - 0.06, z0 + 0.3, 11, 0, Math.PI, grey); marble(k, 'plain', 0.94); voussoirs(k, c, spring, r + 0.56, r + 0.68, z1 - 0.1, z1 + 0.14, 11);
        marble(k, 'plain', 0.88); for (const x of [a, b]) loft(k, [x - (x === a ? 0.62 : 0.02), z0 + 0.02, x + (x === a ? 0.02 : 0.62), z1 - 0.02], spring - 0.34, [[0, 0], [0.05, 0.1], [0.04, 0.16], [0.13, 0.26], [0.13, 0.34]]);
      });
      // Lying courses on the jambs
      k.hit(null, () => { for (const e of [-1, 1]) marble(k, 'ashlar', 0.88).box(e < 0 ? a : b, spring / 2 - 0.14, (z0 + z1) / 2, 0.03, spring - 0.3, z1 - z0 - 0.02, { align: true }); });
      for (const x of [x0 + 0.42, x1 - 0.42]) pilaster(k, x, 0, H, 0.74, z1 - 0.02, 0.16, 0, 'ashlar');
    };
    // The wings step 1.5 m forward of the central passage
    part(-2.75, 2.75, -1.7, 0.8, -1.95, 1.95, 3.35); entablature(k, [-2.75, -1.7, 2.75, 0.8], H, E, { far: 36 });
    for (const s of [-1, 1]) {
      const x0 = s > 0 ? 2.75 : -8, x1 = x0 + 5.25, c = (x0 + x1) / 2; part(x0, x1, -2.2, 2.3, c - 1.6, c + 1.6, 3.9); entablature(k, [x0, -2.2, x1, 2.3], H + 0.006, E, { far: 36 });
      const y = H + E, top = s > 0 ? 2.1 : 1.75, r: Rect = [x0 + 0.12, -2.0, x1 - 0.12, 2.12];
      marble(k, 'plain', 0.9); loft(k, r, y, [[0.1, 0], [0.1, 0.18], [0, 0.26]], { top: false }); marble(k, 'letters', 0.93); loft(k, r, y, [[0, 0.26], [0, top - 0.35]], { top: false, v: (h) => h }); marble(k, 'plain', 0.9); loft(k, r, y, [[0, top - 0.35], [0.1, top - 0.28], [0.12, top - 0.16], [0.26, top - 0.08], [0.26, top]]); solidBox(k, r, y, y + top, 0.1);
      for (let i = 0; i < 5; i++) k.chunk(lerp(x0 + 0.5, x1 - 0.5, k.rnd()), y + top + 0.12, k.r(-1.6, 1.7), k.r(0.4, 0.9), k.r(0.25, 0.5), k.r(0.4, 0.7), 0.2);
    }
    const y = H + E, r: Rect = [-2.65, -1.5, 2.65, 0.66]; marble(k, 'letters', 0.9); loft(k, r, y, [[0, 0], [0, 0.9]], { top: false, v: (h) => h }); marble(k, 'plain', 0.88); loft(k, r, y, [[0, 0.9], [0.12, 0.98], [0.2, 1.1]]); solidBox(k, r, y, y + 1.1, 0.05);
    k.opening(0, 2.55, 0, 3.5, 4.6); for (const s of [-1, 1]) k.opening(s * 5.375, 2.65, 0, 2.9, 4.7);
  },
});

const hadrian = prefab({
  id: 'ephesus_hadrian', en: 'Temple of Hadrian', tr: 'Hadrian Tapınağı', cat: 'structure', tags: ['ruin', 'gap', 'ephesus'], params: [], tex: TEX,
  build(k) {
    k.solid = 'concrete'; const F = 0.42, h = 4.45, y = F + h, E = 0.9;
    marble(k, 'plain', 0.84).box(0, -0.32, -0.2, 9.1, 1.46, 4.2, { bevel: 0.03, align: true }); k.box(0, 0.1, 2.05, 9.1, 0.22, 0.5, { bevel: 0.02, align: true }); marble(k, 'paving', 0.86).box(0, F - 0.05, -4.6, 8.2, 0.11, 5.4, { align: true });
    for (const s of [-1, 1]) {
      column(k, s * 1.42, F, 1.35, h, 0.56, { cap: 0.66, shade: 0.95, far: 36 });
      // Square pier at the corner, wall behind it
      const p: Rect = [s * 3.5 - 0.36, 0.99, s * 3.5 + 0.36, 1.71]; marble(k, 'plain', 0.95); loft(k, p, F, [[0.12, 0], [0.12, 0.2], [0.02, 0.36], [0, 0.4], [0, h - 0.68], [0.04, h - 0.62], [0.02, h - 0.55], [0.06, h - 0.3], [0.2, h - 0.12], [0.22, h - 0.1], [0.22, h]]); solidBox(k, p, F, F + h, 0.05);
      const r: Rect = s > 0 ? [1.12, 1.03, 3.84, 1.67] : [-3.84, 1.03, -1.12, 1.67]; entablature(k, r, y, E, { shade: 0.96, far: 36 });
      const q: Rect = s > 0 ? [3.2, -2.6, 3.82, 1.02] : [-3.82, -2.6, -3.2, 1.02]; entablature(k, q, y + 0.004, E * 0.86, { shade: 0.93, sides: '+x-x-z', far: 36 });
      k.at(s * 3.52, 0, -3.1, () => rubble(k, 0.86).poly(ragged(k, -3.9, 3.6, F - 0.8, (x) => (x > 0 ? y : y - 0.7 + 0.25 * x), 0.7, 0.2), [], 0.62, { align: true }), -90 * s);
      pedestal(k, s * 1.42, 0, 2.75, 0.72, 1.75, 0.72, 0.94, 'letters'); pedestal(k, s * 3.5, 0, 2.75, 0.72, 1.75, 0.72, 0.9, 'letters');
      marble(k, 'plain', 0.93); k.chunk(s * 3.5, y + E + 0.24, 1.3, 1.1, 0.55, 0.9, 0.18);
    }
    // The architrave bends over the middle: the Syrian arch with Tyche in the keystone
    const arc = (r0: number, r1: number, z0: number, z1: number, n: number, sh: P3 | number, miss: number[] = []): void => { voussoirs(k, 0, y, r0, r1, z0, z1, n, 0, Math.PI, () => sh, miss); };
    arc(1.13, 1.5, 1.06, 1.64, 9, NEW); arc(1.5, 1.72, 1.04, 1.7, 9, [0.95, 0.92, 0.86]); arc(1.72, 2.02, 1.0, 1.98, 9, NEW, [6]); arc(2.02, 2.16, 0.98, 2.12, 9, 0.94, [6]);
    k.hit(null, () => { statue(k, 0, y + 1.18, 1.72, 0.85, 0, { seed: 4 }); k.detail(60, () => { marble(k, 'plain', 0.94); for (let i = 1; i < 26; i++) { const a = (i / 26) * Math.PI; if (i > 16 && i < 20) continue; k.at(Math.cos(a) * 1.79, y + Math.sin(a) * 1.79, 1.86, () => k.box(0, 0, 0, 0.09, 0.1, 0.24), 0, 0, (a * 180) / Math.PI - 90); } }); });
    // Wall of the cella with the tall door, the lunette with the maiden among tendrils above it
    marble(k, 'ashlar', 0.93).poly([[-3.2, F - 0.5], [3.2, F - 0.5], [3.2, y], [1.9, y], [1.7, y + 0.2], [-1.7, y + 0.2], [-1.9, y], [-3.2, y]], [rect(-1, F + 0.08, 1, F + 3.55)], 0.55, { z: -1.6, align: true }); k.at(0, 0, -1.32, () => frame(k, -1, F + 0.08, 1, F + 3.55, 0.36));
    marble(k, 'carved', 0.95).poly(archRect(-1.55, y + 0.02, 1.55, y + 0.05, 1.35, 12), [], 0.34, { z: -1.5 }); voussoirs(k, 0, y + 0.04 + 1.35 - 1.565, 1.565, 1.78, -1.78, -1.24, 7, 0.14, Math.PI - 0.14, () => 0.9, [2]);
    rubble(k, 0.84).poly(ragged(k, -3.8, 3.8, F - 0.8, (x) => 2.7 + 0.5 * Math.sin(x * 1.3), 0.7, 0.25), [], 0.6, { z: -7.2, align: true });
    k.opening(0, F + 2.35, 1.35, 2.1, 4.4); k.opening(0, F + 1.8, -1.6, 1.8, 3.2);
  },
});

const fountain = prefab({
  id: 'ephesus_fountain', en: 'Fountain of Trajan', tr: 'Trajan Çeşmesi', cat: 'structure', tags: ['ruin', 'ephesus'], params: [], tex: TEX,
  build(k) {
    k.solid = 'concrete'; const slab = (x0: number, z0: number, x1: number, z1: number, h: number): void => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 2)); for (let i = 0; i < n; i++) { const a = (i + 0.5) / n; k.at(lerp(x0, x1, a), 0, lerp(z0, z1, a), () => marble(k, 'plain', k.r(0.76, 0.9)).box(0, h / 2 - 0.2, 0, l / n - 0.03, h + 0.4 + k.r(-0.05, 0.03), 0.3, { bevel: 0.03, align: true }), (Math.atan2(-(z1 - z0), x1 - x0) * 180) / Math.PI); } };
    slab(-6.4, 3.6, 6.4, 3.6, 0.95); slab(-6.4, 3.5, -6.4, -1.4, 0.95); slab(6.4, 3.5, 6.4, -1.4, 0.95); slab(-5.4, 1.2, 5.4, 1.2, 1.3); marble(k, 'paving', 0.6).box(0, 0.02, 1.2, 12.6, 0.2, 4.8, { align: true });
    rubble(k, 0.84).poly(ragged(k, -7.6, 7.6, -0.8, (x) => 2.7 + 0.5 * Math.sin(x), 0.8, 0.4), [], 0.8, { z: -2.7, align: true }); marble(k, 'ashlar', 0.84).box(0, 0.75, -0.9, 13, 1.5, 0.5, { align: true, bevel: 0.02 }); brick(k, 0.82).box(0, 0.7, -1.8, 13, 1.4, 1.3, { align: true });
    const y = 1.5, h = 3.05, E = 0.72, order = (xs: number[], z: number): void => { for (const x of xs) column(k, x, y, z, h, 0.42, { pedestal: 1.2, cap: 0.5, base: false, shade: k.r(0.78, 0.92), far: 26 }); };
    order([-6, -3.9, -1.75, 1.75, 3.9, 5.2, 6.4], -1.05); order([-1.75, 1.75, 6.4], -2.2);
    for (const r of [[-6.25, -1.3, -3.65, -0.8], [-2.05, -2.45, -1.45, -0.8], [1.45, -2.45, 4.15, -0.8], [4.95, -1.3, 6.65, -0.8], [6.15, -2.5, 6.66, -1.31]] as Rect[]) entablature(k, r, y + h, E, { shade: 0.88 });
    // What is left of the upper storey, set up at half its height: the tall middle that framed the emperor
    const y2 = y + h + E; for (const x of [-1.75, 1.75]) for (const z of [-1.05, -2.2]) column(k, x, y2, z, 1.75, 0.36, { pedestal: 0.55, cap: 0.42, base: false, shade: 0.88, far: 26 });
    entablature(k, [-2, -2.4, 2, -0.85], y2 + 1.75, 0.5, { shade: 0.93 }); gable(k, 0, y2 + 2.25, 4.4, 0.95, -2.5, -0.62); marble(k, 'plain', 0.82).box(0, 1.8, -1.6, 1, 0.6, 1, { bevel: 0.04 }); k.hit(null, () => k.at(0.1, 2.1, -1.5, () => k.lathe([[0, 0], [0.26, 0.06], [0.3, 0.26], [0.2, 0.44], [0, 0.5]], 14))); k.opening(0, y + 2.1, -1.4, 2.9, 3.6);
  },
});

const hercules = prefab({
  id: 'ephesus_hercules', en: 'Gate of Hercules', tr: 'Herakles Kapısı', cat: 'structure', tags: ['ruin', 'gap', 'ephesus'], params: [seed(1)], tex: TEX,
  build(k) {
    k.solid = 'concrete';
    for (const s of [-1, 1]) {
      marble(k, 'plain', 0.8).box(s * 1.95, -0.32, 0, 1.2, 0.6, 1.2, { bevel: 0.03 }); pedestal(k, s * 1.95, -0.2, 0, 0.95, 0.75, 0.95, 0.86); const r: Rect = [s * 1.95 - 0.36, -0.36, s * 1.95 + 0.36, 0.36]; marble(k, 'plain', [0.9, 0.86, 0.78]); loft(k, r, 0.55, [[0, 0], [0, 2.9], [0.05, 2.96], [0.1, 3.1], [0.1, 3.2]]); solidBox(k, r, 0.5, 3.75, 0.03); k.hit(null, () => statue(k, s * 1.95, 0.78, 0.33, 2.3, 0, { seed: 5 + s, shade: 0.86 }));
      k.at(s * 4.3, 0, 0, () => rubble(k, 0.86).poly(ragged(k, -1.75, 1.75, -0.9, (x) => 2 - 0.35 * x * s, 0.6, 0.35), [], 0.8, { align: true })); pedestal(k, s * 3.2, -0.2, 1.3, 0.8, 1.7, 0.8, 0.84, 'letters');
    }
    k.opening(0, 1.9, 0, 2.9, 3.3);
  },
});
const memmius = prefab({
  id: 'ephesus_memmius', en: 'Memmius monument', tr: 'Memmius Anıtı', cat: 'structure', tags: ['ruin', 'gap', 'ephesus'], params: [seed(3)], tex: TEX,
  build(k) {
    k.solid = 'concrete'; for (let i = 0; i < 4; i++) marble(k, 'ashlar', 0.84).box(0, i * 0.34 - 0.15, 0, 9 - i * 0.8, 0.36, 8.4 - i * 0.8, { bevel: 0.02, align: true, skip: '-y' });
    rubble(k, 0.82).box(0, 1.9, 0, 5.2, 1.8, 4.6, { align: true }); marble(k, 'plain', 0.9); for (const [x, z] of [[-2.6, 2.3], [2.6, 2.3], [2.6, -2.3], [-2.6, -2.3]] as const) { marble(k, 'ashlar', k.r(0.82, 0.94)).box(x, 2.6, z, 1, 3.2, 1, { bevel: 0.03, align: true }); }
    // One of the four niches still has its arch, blocks with the captains of Sulla stand beside it
    marble(k, 'ashlar', 0.9).poly(passage(-3.1, 3.1, 3.4, -1.5, 1.5, 1.35).map(([x, y]): P2 => [x, y + 3]), [], 0.95, { z: 2.3, align: true }); voussoirs(k, 0, 4.35, 1.48, 1.95, 2.76, 2.88, 9, 0, Math.PI, () => [0.82, 0.8, 0.76]); entablature(k, [-3.1, 1.85, 1.2, 2.75], 6.4, 0.7, { shade: 0.88 });
    for (const [x, sd] of [[-2.3, 7], [2.3, 9]] as const) k.hit(null, () => statue(k, x, 3.4, 2.75, 1.9, 0, { seed: sd, shade: 0.86, head: false })); for (let i = 0; i < 9; i++) marble(k, 'plain', k.r(0.76, 0.92)).chunk(k.r(-5.5, 5.5), -0.02, k.r(4.8, 6.4), k.r(0.6, 1.3), k.r(0.5, 0.8), k.r(0.6, 1), 0.16);
    k.opening(0, 4.6, 2.3, 2.7, 2.7);
  },
});
export const MONUMENTS = [library, gate, hadrian, fountain, hercules, memmius];
