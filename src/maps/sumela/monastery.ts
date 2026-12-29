// The buildings on the ledge. Local frames: x runs north along the facade, z out of the mountain, y = 0 is the courtyard, 170 m above the stream.
import { num, prefab, seed } from '../../world/prefabs/industrial/define';
import { lerp, type Kit, type P2, type P3 } from '../../world/prefabs/industrial/kit';
import { arched, chimney, coursed, fresco, hewn, hip, plank, plaster, rail, rowOf, rubble, setts, voussoirs, wall, WALL_TEX, white, wood, type Win } from './masonry';
import { clamp } from './plan';

/** Every block of the front: along the facade from-to, front and depth, foot, eaves, height where the plaster begins. */
export interface Block { s0: number; s1: number; z: number; deep: number; foot: number; eave: number; lime: number; rise: number }
export const BLOCKS: Block[] = [
  { s0: 0, s1: 9.6, z: -1.6, deep: 7.9, foot: 0.8, eave: 13.4, lime: 99, rise: 2.6 },
  { s0: 9.6, s1: 16.6, z: -0.5, deep: 9, foot: -1.2, eave: 11.2, lime: 5.2, rise: 2.1 },
  { s0: 16.6, s1: 27, z: 1.6, deep: 11, foot: -9.5, eave: 9.6, lime: 3.2, rise: 2.9 },
  { s0: 27, s1: 45.4, z: -0.9, deep: 11.5, foot: -15.5, eave: 6, lime: 99, rise: 2.5 },
  { s0: 45.4, s1: 54, z: 1.2, deep: 14, foot: -21, eave: 6.9, lime: -12.4, rise: 2.8 },
  { s0: 54, s1: 80.4, z: 0.6, deep: 13.6, foot: -24, eave: 6.9, lime: -11.6, rise: 2.8 },
  { s0: 80.4, s1: 85.4, z: -1.2, deep: 9, foot: -19.5, eave: 6.3, lime: 99, rise: 1.9 },
];
const GALLERY = 1.9;

/** Side walls, back wall towards the courtyard, floors that only collide. */
function shell(k: Kit, b: Block, W: number, paint: (k: Kit) => Kit, n: number, back: (at: number) => Win[], skip = ''): void {
  const zb = -b.deep, mid = -b.deep / 2;
  for (const s of [-1, 1]) { if (skip.includes(s < 0 ? '-' : '+')) continue; k.at((s * W) / 2, 0, mid, () => { const y0 = s < 0 ? BLOCKS[n - 1]?.eave ?? -99 : BLOCKS[n + 1]?.eave ?? -99, wins = b.eave - y0 > 2.4 && y0 > -90 ? rowOf(2, -b.deep * 0.4, b.deep * 0.4, b.eave - 2.1, 0.7, 1.1) : []; wall(k, -b.deep / 2, b.deep / 2, b.foot - 2, b.eave, wins, paint); }, s * 90); }
  k.at(0, 0, zb, () => wall(k, -W / 2, W / 2, -1, b.eave, back(W), (q) => white(q, 0.8)), 180);
  k.cbox(0, (b.foot - 2 + b.eave) / 2, mid - (n === 5 ? 1.6 : 0.1), W, b.eave - b.foot + 2, b.deep - (n === 5 ? 3.2 : 0.2), 'rock');
}
const cornice = (k: Kit, x0: number, x1: number, y: number, z: number): void => { k.hit(null, () => { for (const [o, h, w] of [[0, 0.16, 0.14], [0.16, 0.1, 0.24]] as const) hewn(k, 0.92).box((x0 + x1) / 2, y + o + h / 2, z, x1 - x0, h, w * 2, { bevel: 0.03 }); }); };
const courtSide = (doors: number, y = 0.1) => (W: number): Win[] => [...rowOf(Math.max(2, Math.round(W / 2.7)), -W / 2, W / 2, 3.4, 0.75, 1.25), ...rowOf(doors, -W / 2, W / 2, y, 1, 2.1, { kind: 'door' })];

/** Per block: top of the blank substructure under its lowest windows, top of its highest opening, and heights the levelling courses keep clear of. */
const BLANK = [5, 2.6, -2.5, -4.4, -9.4, -9.8, -9], HIGHEST = [11.45, 9.45, 8.4, 4.9, 5.3, 5.6, 5.4], CLEAR_OF: [number, number][][] = [[], [], [], [[-14.9, -12]], [], [[-14.5, -13.2]], [[-8.6, -7.3]]];
/** Where the house meets the mountain and how the weather has worked on it (the rock climbing over the foot is in rock.ts): a stepped footing, buttresses at the corners,
 *  quoins, levelling courses with putlog holes in the blank substructure, damp rising from the rock, plaster lost at its foot, soot under the eaves, runoff. */
function weathered(k: Kit, n: number, b: Block, W: number): void {
  const L = -W / 2, R = W / 2, ft = b.foot, lime = b.lime < 50 ? b.lime : 99;
  k.hit(null, () => {
    // Stepped footing, each piece set on what the rock offered
    const cut = [L, ...(W > 9 ? [lerp(L, R, k.r(0.28, 0.42)), lerp(L, R, k.r(0.6, 0.74))] : [lerp(L, R, k.r(0.38, 0.62))]), R];
    for (let i = 0; i + 1 < cut.length; i++) { const a = cut[i]!, c = cut[i + 1]!, h = k.r(0.6, 2.4), d = k.r(0.28, 0.55); rubble(k, k.r(0.6, 0.7)).box((a + c) / 2, ft - 3 + (h + 3) / 2, d / 2, c - a + 0.04, h + 3, d, { skip: '-y' }); hewn(k, 0.62).box((a + c) / 2, ft + h + 0.05, d / 2 + 0.02, c - a + 0.08, 0.1, d + 0.1, { bevel: 0.03 }); k.decal('grime', (a + c) / 2, ft + h * 0.55, c - a, h * 1.1 + 0.4, { z: d + 0.012, alpha: 0.9 }); }
    // Buttresses at the corners, battered in three steps
    for (const [x, sd] of [[L, 1], [R, -1]] as const) { if ((n === 5 && sd > 0) || !k.chance(0.75)) continue; const top = ft + (Math.min(b.eave - 1, BLANK[n]! + 1) - ft) * k.r(0.5, 0.85); let y = ft - 3; for (const [w, d, f] of [[1.5, 1.4, 0.42], [1.2, 1.0, 0.33], [0.9, 0.62, 0.25]] as const) { const h = (top - ft + 3) * f; rubble(k, k.r(0.66, 0.78)).box(x + (sd * w) / 2, y + h / 2, d / 2, w, h, d, { skip: '-y' }); hewn(k, 0.66).box(x + (sd * w) / 2, y + h + 0.04, d / 2 + 0.03, w + 0.06, 0.08, d + 0.06, { bevel: 0.02 }); y += h; } }
    k.detail(220, () => {
      // Quoins of hewn stone up the corners of the rubble
      for (const [x, sd] of [[L, 1], [R, -1]] as const) for (let y = ft + 0.2, i = 0; y < Math.min(b.eave, lime) - 0.45; y += 0.42, i++) { const w = i % 2 ? 0.42 : 0.74; hewn(k, k.r(0.6, 0.8)).box(x + (sd * w) / 2, y + 0.19, 0.025, w, 0.38, 0.06, { bevel: 0.02, skip: '-z' }); }
      // Levelling courses, with the holes of the scaffold above them
      const clear = (y: number): boolean => CLEAR_OF[n]!.every(([a, c]) => y < a || y > c);
      for (let y = ft + k.r(1.4, 2.2); y < Math.min(BLANK[n]!, lime) - 0.4; y += k.r(2.3, 3.1)) { if (!clear(y) || !clear(y + 0.5)) continue; if (n === 0 || n === 2) hewn(k, k.r(0.44, 0.56)).box(0, y, 0.02, W - 0.1, 0.17, 0.05, { skip: '-z' }); for (let x = L + k.r(0.8, 1.6); x < R - 0.6; x += k.r(1.6, 2.4)) k.matte('#100d0b').quad([x - 0.08, y + 0.3, 0.006], [x + 0.08, y + 0.3, 0.006], [x + 0.08, y + 0.46, 0.006], [x - 0.08, y + 0.46, 0.006]); }
    });
    // Damp rising from the rock, and plaster lost at its foot
    k.decal('grime', 0, ft + 1.6, W, 3.2, { alpha: 0.75 }); if (lime < 50) { k.decal('grime', 0, lime + 0.7, W, 1.4, { alpha: 0.55 }); for (let x = L + k.r(0.5, 2); x < R - 0.8; x += k.r(2.2, 4.4)) k.decal(k.chance(0.5) ? 'spall0' : 'spall1', x, lime + k.r(0.5, 0.9), k.r(1, 2.1), k.r(0.7, 1.2), { alpha: 0.85, rot: k.r(-8, 8) }); }
    // Soot and shade under the eaves, runoff where the roof drips
    k.decal('grime', 0, b.eave - 0.32, W, 0.7, { alpha: 0.95, z: 0.01 }); const room = b.eave - HIGHEST[n]! - 0.25;
    if (room > 0.5) for (let x = L + k.r(0.4, 1.4); x < R - 0.4; x += k.r(1.4, 2.6)) { const h = k.r(0.6, 1) * room; k.decal(k.chance(0.5) ? 'streak0' : 'streak1', x, b.eave - h / 2 - 0.05, k.r(0.5, 1), h, { alpha: k.r(0.35, 0.6), z: 0.011 }); }
    for (const x of [L + 0.55, R - 0.55]) { const h = k.r(3, 6); k.decal('streak1', x, b.eave - h / 2, 0.9, h, { alpha: 0.5, z: 0.012 }); }
  });
}

function front(k: Kit, n: number): void {
  const b = BLOCKS[n]!, W = b.s1 - b.s0, L = -W / 2, R = W / 2;
  const upper = b.lime < 50 ? (q: Kit): Kit => plaster(q, 0.86) : (q: Kit): Kit => rubble(q, 0.84);
  k.solid = 'rock';
  if (n === 0) {
    wall(k, L, R, b.foot - 2, b.eave, [...rowOf(5, L + 0.7, R - 0.9, 10.5, 0.62, 0.95), ...rowOf(2, L + 3.2, R - 0.6, 5.6, 0.62, 0.95)], (q) => rubble(q, 0.84)); shell(k, b, W, (q) => rubble(q, 0.8), n, () => rowOf(3, L, R, 10.4, 0.7, 1.1));
  } else if (n === 1) {
    wall(k, L, R, b.lime, b.eave, rowOf(2, L + 0.5, R - 0.5, 7.9, 0.95, 1.55), upper); wall(k, L, R, b.foot - 2, b.lime, rowOf(2, L + 0.8, R - 0.8, 3.1, 0.72, 0.95), (q) => coursed(q, 0.8)); shell(k, b, W, (q) => rubble(q, 0.8), n, () => rowOf(2, L, R, 8, 0.7, 1.2));
  } else if (n === 2) tower(k, b, W);
  else if (n === 3) {
    const vault = [arched(5, -14.6, 1.5, 2.1), arched(7.5, -14.6, 1.5, 2.1)];
    wall(k, L, R, -5, b.eave, [3.6, -0.1, -3.9].flatMap((y, i) => rowOf(i === 2 ? 8 : 9, L + 0.3, R - 0.5, y, 0.86, 1.3)), (q) => rubble(q, 0.88)); wall(k, L, R, b.foot - 2, -5, [], (q) => coursed(q, 0.84), vault);
    k.hit(null, () => { for (const x of [5, 7.5]) { voussoirs(k, x, -13.25, 0.75, 0, 0.12, 0.3); k.matte('#14110e').quad([x - 0.8, -14.6, -0.56], [x + 0.8, -14.6, -0.56], [x + 0.8, -12.3, -0.56], [x - 0.8, -12.3, -0.56]); } });
    shell(k, b, W, (q) => rubble(q, 0.8), n, courtSide(3));
  } else if (n === 4) {
    const two = (y: number, w: number, h: number, more: Partial<Win> = {}): Win[] => rowOf(2, L + 0.7, R - 0.4, y, w, h, more);
    wall(k, L, R, b.lime, b.eave, [...two(3.8, 0.92, 1.5), ...two(-0.3, 1, 1.5), ...two(-4.6, 0.72, 1.05), ...two(-8.9, 0.7, 1.05, { arch: true })], upper); wall(k, L, R, b.foot - 2, b.lime, [], (q) => coursed(q, 0.86)); shell(k, b, W, upper, n, courtSide(1));
  } else if (n === 5) wing(k, b, W);
  else {
    wall(k, L, R, b.foot - 2, 1.6, [{ x: 0.4, y: -8.4, w: 0.6, h: 0.9 }, { x: 0.4, y: -3.6, w: 0.6, h: 0.9 }], (q) => coursed(q, 0.8)); wall(k, L, R, 1.6, b.eave, [], (q) => plaster(q, 0.8), [arched(0, 2, 2.2, 3.4)]); voussoirs(k, 0, 4.3, 1.1, 0, 0.12, 0.26);
    // The gallery runs out into this open room
    k.hit(null, () => plank(k, 0.6).box(0, 1.85, -b.deep / 2, W - 0.2, 0.12, b.deep - 0.4)); k.cbox(0, (b.foot + 1.9) / 2 - 1, -b.deep / 2, W, 1.9 - b.foot + 2, b.deep - 0.1, 'rock'); k.cbox(0, 4.2, 3 - b.deep, W, 4.6, 5.6, 'rock'); k.at(0, 0, -b.deep, () => wall(k, L, R, -1, b.eave, [{ x: 0, y: 3.4, w: 0.7, h: 1.2 }], (q) => white(q, 0.8)), 180); k.at(R, 0, -b.deep / 2, () => wall(k, -b.deep / 2, b.deep / 2, b.foot - 2, b.eave, [{ x: 2, y: 2.9, w: 0.8, h: 1.3 }], (q) => rubble(q, 0.78)), 90); k.cbox(R - 0.2, 4.2, -b.deep / 2, 0.4, 4.6, b.deep, 'rock');
  }
  // Eaves meet: only the outer ends of a row of houses have hips
  const flat = n === 3 || n > 4 ? '-' : '';
  hip(k, L, R, -b.deep, 0, b.eave, b.rise, n === 6 ? 0.95 : 1.25, flat);
  const top = (z: number): number => { const half = b.deep / 2 + 1; return b.eave + b.rise * clamp(1 - Math.abs(z + b.deep / 2) / half); };
  weathered(k, n, b, W);
  if (n === 5) for (let i = 0; i < 9; i++) chimney(k, L + 5.6 + i * 2.35, top(-1.6), -1.6, 0.95);
  else if (n < 5) for (const [x, z] of ([[0.2, -4], [0.72, -7.4]] as const).slice(0, n === 1 ? 1 : 2)) chimney(k, lerp(L, R, x), top(z), z, 1.2, n < 4);
}

/** Tower house with timber framing and two balconies on beams. */
function tower(k: Kit, b: Block, W: number): void {
  const L = -W / 2, R = W / 2, x0 = L + 3.4, x1 = R - 0.6;
  wall(k, L, x0, b.foot - 2, b.eave, [{ x: L + 1.7, y: 6.1, w: 0.85, h: 1.35 }, { x: L + 1.7, y: 2.1, w: 0.85, h: 1.35 }, { x: L + 1.7, y: -2, w: 0.85, h: 1.35 }], (q) => rubble(q, 0.84));
  wall(k, x1, R, b.foot - 2, b.eave, [], (q) => rubble(q, 0.84)); wall(k, x0, x1, b.foot - 2, -1.6, [], (q) => rubble(q, 0.82));
  const w = x1 - x0, floors = [6, 2.2, -1.6], doorOn = [1, 1, 0];
  floors.forEach((y, i) => {
    const h = i === 0 ? b.eave - y : 3.8, m = (x0 + x1) / 2, wins: Win[] = [{ x: x0 + 1.05, y: y + 1, w: 0.9, h: 1.4, kind: 'plain' }, { x: x1 - 1.05, y: y + 1, w: 0.9, h: 1.4, kind: 'plain' }, doorOn[i] ? { x: m, y: y + 0.2, w: 1, h: 2.2, kind: 'door' } : { x: m, y: y + 1, w: 0.9, h: 1.4, kind: 'plain' }];
    wall(k, x0, x1, y, y + h, wins, (q) => plaster(q, 0.94));
    k.hit(null, () => k.detail(300, () => {
      // Studs, rails and braces lie in the plaster
      for (const x of [x0 + 0.1, x0 + 0.42, x0 + 1.66, m - 0.68, m + 0.68, x1 - 1.66, x1 - 0.42, x1 - 0.1]) wood(k, k.r(0.6, 0.9)).box(x, y + h / 2, 0.015, 0.16, h, 0.12, { bevel: 0.01 });
      for (const q of [0.08, h - 0.1]) wood(k, 0.7).box(m, y + q, 0.03, w, 0.2, 0.16, { bevel: 0.01 });
      for (const s of [-1, 1]) wood(k, 0.7).beam([m + s * (w / 2 - 0.5), y + 0.2, 0.012], [m + s * (w / 2 - 1.6), y + 0.95, 0.012], 0.12, 0.1, { up: [0, 0, 1] });
    }, true));
    if (doorOn[i]) {
      for (let q = 0; q < 6; q++) { const x = lerp(x0 + 0.3, x1 - 0.3, q / 5); k.hit(null, () => { wood(k, k.r(0.7, 0.95)).box(x, y - 0.02, 0.45, 0.16, 0.18, 1.35, { bevel: 0.015 }); wood(k, 0.7).beam([x, y - 0.95, 0.02], [x, y - 0.12, 0.85], 0.11, 0.12); }); }
      for (let q = 0; q < 7; q++) k.hit(null, () => plank(k, k.r(0.55, 0.85)).box(m, y + 0.1, 0.2 + q * 0.135, w - 0.3, 0.045, 0.125)); k.cbox(m, y + 0.06, 0.55, w - 0.3, 0.12, 1.1, 'wood');
      rail(k, [x0 + 0.2, y + 0.12, 1.08], [x1 - 0.2, y + 0.12, 1.08], 0.95); for (const s of [x0 + 0.2, x1 - 0.2]) rail(k, [s, y + 0.12, 0.05], [s, y + 0.12, 1.08], 0.95);
    }
  });
  shell(k, b, W, (q) => rubble(q, 0.82), 2, (q) => [...rowOf(2, -q / 2, q / 2, 6.2, 0.8, 1.3), { x: 0, y: 2.2, w: 1.1, h: 2.2, kind: 'door' }, { x: -3, y: 2.6, w: 0.7, h: 1 }]);
}

/** The long wing of 1840: nine arches in front of an open gallery, and the stack of loggias at its southern end. */
function wing(k: Kit, b: Block, W: number): void {
  const L = -W / 2, R = W / 2, A = L + 5, n = 9, top = b.eave, spring = 4.35, pitch = (R - A - 0.6) / n, r = pitch / 2 - 0.2, x = (i: number): number => A + 0.45 + (i + 0.5) * pitch;
  // Lower wall with its rows of windows
  wall(k, A, R, b.lime, GALLERY - 0.3, [...rowOf(8, A + 0.4, R - 0.5, -1.4, 0.95, 1.55), ...rowOf(8, A + 0.4, R - 0.5, -5.3, 0.62, 0.95), ...rowOf(8, A + 0.4, R - 0.5, -9.3, 0.66, 1, { arch: true })], (q) => plaster(q, 0.9));
  wall(k, A, R, b.foot - 2, b.lime, rowOf(5, A + 6.6, R - 0.8, -14.2, 0.45, 0.7, { kind: 'slit' }), (q) => coursed(q, 0.88)); cornice(k, A, R, GALLERY - 0.3, 0);
  // Arcade: spandrels on slender white columns
  const lower: P2[] = [[R, 1.6], [R, top], [A, top], [A, 1.6], [A + 0.25, 1.6], [A + 0.25, spring]], arcs: P2[] = []; for (let i = 0; i < n; i++) for (let j = 0; j <= 10; j++) { const a = Math.PI * (1 - j / 10); arcs.push([x(i) + r * Math.cos(a), spring + r * Math.sin(a)]); }
  k.hit(null, () => { plaster(k, 0.94).poly([...lower, ...arcs, [R - 0.25, spring], [R - 0.25, 1.6]], [], 0.4, { z: -0.24 }); for (let i = 0; i < n; i++) voussoirs(k, x(i), spring, r, -0.2, 0.42, 0.17); });
  k.collide([[A, spring + r + 0.02, 0], [R, spring + r + 0.02, 0], [R, top, 0], [A, top, 0], [A, spring + r + 0.02, -0.5], [R, spring + r + 0.02, -0.5], [R, top, -0.5], [A, top, -0.5]], [0, 1, 2, 0, 2, 3, 5, 4, 7, 5, 7, 6, 4, 5, 1, 4, 1, 0]);
  k.hit(null, () => { for (let i = 1; i < n; i++) k.at(A + 0.45 + i * pitch, 0, -0.24, () => { white(k, 0.95).lathe([[0.2, GALLERY], [0.2, GALLERY + 0.14], [0.155, GALLERY + 0.2], [0.135, GALLERY + 0.27], [0.115, spring - 0.42], [0.145, spring - 0.38], [0.13, spring - 0.32], [0.2, spring - 0.12]], 12); white(k, 0.95).box(0, spring - 0.06, 0, 0.44, 0.13, 0.44, { bevel: 0.02 }); }); });
  for (let i = 1; i < n; i++) k.ccyl([A + 0.45 + i * pitch, GALLERY, -0.24], [A + 0.45 + i * pitch, spring, -0.24], 0.14, 0.14, 6, 'rock');
  for (let i = 0; i < n; i++) rail(k, [x(i) - pitch / 2 + 0.16, GALLERY, -0.24], [x(i) + pitch / 2 - 0.16, GALLERY, -0.24], 0.82, 0.14);
  // Gallery: boards, back wall with doors and windows, ceiling
  const gz = -2.9; k.hit(null, () => { for (let i = 0; i < 9; i++) plank(k, k.r(0.5, 0.75)).box((A + R) / 2, GALLERY - 0.03, gz + 0.35 + i * 0.29, R - A, 0.05, 0.28); plank(k, 0.42).quad([A, top - 0.12, gz], [R, top - 0.12, gz], [R, top - 0.12, 0], [A, top - 0.12, 0]); for (let i = 0; i <= 2 * n; i++) wood(k, 0.6).box(A + (i * (R - A)) / (2 * n), top - 0.22, gz / 2, 0.12, 0.16, -gz); });
  k.at(0, 0, gz, () => wall(k, A, R, GALLERY - 0.2, top, rowOf(9, A, R, 2.75, 0.85, 1.4).map((q, i) => (i % 3 === 1 ? { ...q, kind: 'door' as const, y: GALLERY + 0.02, h: 2.3 } : q)), (q) => white(q, 0.86)));
  k.cbox((A + R) / 2, (b.foot - 2 + GALLERY) / 2, -b.deep / 2, R - A, GALLERY - b.foot + 2, b.deep - 0.1, 'rock');
  k.opening(x(2), 3.9, 0.1, r * 1.9, 2.6); k.opening((A + R) / 2, 4, gz / 2 - 0.1, 2.3, 3.6, 90);
  // Loggias: a pier 5 m wide in front of the wall, four floors of arches
  const D = 2.2, m = L + 2.5, w = 5, lv: [number, number, number, number][] = [[GALLERY, 2, 1.86, 3.7], [-2.35, 2, 1.8, 3.35], [-6.1, 1, 3.5, 3.05], [-9.8, 1, 3, 2.75]];
  const holes = lv.flatMap(([y, c, aw, h]) => (c === 2 ? [-1, 1].map((s) => arched(m + s * 1.08, y + 0.05, aw, h)) : [arched(m, y + 0.05, aw, h)]));
  k.at(0, 0, D, () => {
    k.hit(null, () => { rubble(k, [0.92, 0.8, 0.64]).poly([[L, -12.6], [L + w, -12.6], [L + w, top], [L, top]], holes, 0.42, { z: -0.21 }); rubble(k, 0.88).poly([[L, b.foot - 1], [L + w, b.foot - 1], [L + w, -12.6], [L, -12.6]], [], 0.42, { z: -0.21 }); });
    for (const [y, c, aw, h] of lv) for (const q of c === 2 ? [-1.08, 1.08] : [0]) voussoirs(k, m + q, y + 0.05 + h - aw / 2, aw / 2, 0, 0.1, 0.24);
    for (const [y] of lv) { cornice(k, L - 0.05, L + w + 0.05, y - 0.34, 0); rail(k, [L + 0.5, y, -0.2], [L + w - 0.5, y, -0.2], 0.85, 0.15); }
    // The two upper pairs of arches meet on a column
    for (const y of [GALLERY, -2.35]) { k.hit(null, () => k.at(m, 0, 0.02, () => hewn(k, 0.85).lathe([[0.19, y], [0.19, y + 0.2], [0.13, y + 0.3], [0.12, y + 1.75], [0.2, y + 2.1]], 12))); k.ccyl([m, y, -0.2], [m, y + 3.4, -0.2], 0.2, 0.2, 6, 'rock'); }
  });
  for (const s of [L, L + w]) k.at(s, 0, D / 2 - 0.3, () => { k.hit(null, () => { rubble(k, [0.9, 0.78, 0.63]).poly([[-1.9, b.foot - 1], [1.4, b.foot - 1], [1.4, top], [-1.9, top]], [], 0.4, { z: s === L ? 0.2 : -0.2 }); }); }, 90);
  for (const [y] of lv) { k.hit(null, () => { for (let i = 0; i < 8; i++) plank(k, k.r(0.5, 0.75)).box(m, y - 0.02, -1.4 + i * 0.44, w - 0.4, 0.06, 0.43); }); k.cbox(m, y - 0.2, D / 2 - 0.6, w, 0.36, 3.2, 'wood'); }
  k.at(m, 0, 0, () => { for (const [y] of lv.slice(1)) wall(k, -2.3, 2.3, y, y + 3.5, [{ x: 0.9, y: y + 0.05, w: 1, h: 2.1, kind: 'door' }, { x: -1, y: y + 1, w: 0.8, h: 1.2 }], (q) => white(q, 0.72)); });
  // What collides of the loggias: the pier below, corner posts, beams of the floors
  k.cbox(m, (b.foot - 13) / 2 - 0.5, D / 2, w, -12 - b.foot + 1, D, 'rock'); for (const s of [L + 0.2, L + w - 0.2]) k.cbox(s, -3, D - 0.2, 0.4, 20, 0.4, 'rock'); k.cbox(m, top - 0.25, D - 0.2, w, 0.5, 0.4, 'rock'); k.cbox(m, 1.1, D - 0.2, w, 1.5, 0.4, 'rock'); k.cbox(m, -3, D - 0.2, w, 0.9, 0.4, 'rock'); k.cbox(m, -6.7, D - 0.2, w, 0.9, 0.4, 'rock'); k.cbox(m, -10.4, D - 0.2, w, 1.4, 0.4, 'rock');
  k.cbox(m, (b.foot + GALLERY) / 2 - 1, -b.deep / 2 - 1.4, w, GALLERY - b.foot + 2, b.deep - 3, 'rock'); k.cbox(m, 4.4, gz - 0.2, w, 5, 0.4, 'rock');
  k.at(0, 0, gz, () => wall(k, L, A, GALLERY, top, [{ x: m, y: GALLERY + 0.05, w: 1.1, h: 2.3, kind: 'door' }], (q) => white(q, 0.8)));
  // Roof over the loggias, a little higher than the long one
  hip(k, L, L + w, -3, D, top + 0.02, 1.7, 0.8);
  k.at(0, 0, -b.deep, () => wall(k, L, R, -1, top, courtSide(3)(W), (q) => white(q, 0.8)), 180); k.cbox(0, 3.2, gz - 0.1 - (b.deep + gz) / 2, W, 7.4, b.deep + gz, 'rock');
  k.at(R, 0, -b.deep / 2, () => wall(k, -b.deep / 2, b.deep / 2 - 3, 1.5, top, [], (q) => plaster(q, 0.8)), 90);
}
export const cells = prefab({
  id: 'sumela_cells', en: 'Sümela: house on the edge', tr: 'Sümela: uçurum kenarındaki yapı', cat: 'structure', tags: ['landmark', 'monastery', 'sumela'], params: [num('block', 'Block', 'Blok', 5, 0, 6), seed(3)], tex: WALL_TEX,
  build(k, p) { const n = p.n('block'); k.at(0, 0, BLOCKS[n]!.z, () => front(k, n)); },
});

// ───────── aqueduct and stair. Origin at s = -50, d = 0 on the ledge level 0 = 170

export const STAIR = { from: 2.4, to: 45, low: -6.4, high: 14, wide: 2.7 } as const;
const PIERS = 8, P0 = 1.4, PITCH = 5.55, CROWN = 17;
/** Middle of an arch of the aqueduct: along, height, clear height. */
export const archOf = (i: number): { x: number; y: number; h: number } => { const x = P0 + (i + 0.5) * PITCH + 0.6, floor = lerp(6.4, 10.4, clamp((x - 7) / 40)); return { x, y: (floor + CROWN - 2.1) / 2, h: CROWN - 2.1 - floor }; };
export const aqueduct = prefab({
  id: 'sumela_aqueduct', en: 'Sümela: aqueduct and stair', tr: 'Sümela: su kemeri ve merdiven', cat: 'structure', tags: ['landmark', 'monastery', 'gap', 'sumela'], params: [seed(5)], tex: WALL_TEX,
  build(k) {
    const S = STAIR, n = 100, len = S.to - S.from, rise = S.high - S.low, y = (x: number): number => S.low + rise * clamp((x - S.from) / len), zf = -3.5, t = 1.9, w = 4.35, r = w / 2, spring = CROWN - 2.1 - r;
    k.solid = 'rock';
    // Stair: solid masonry, worn steps, a wall towards the drop
    k.hit(null, () => coursed(k, 0.8).poly([[-1, -11], [S.to + 3, -4], [S.to + 3, S.high], [S.to, S.high], [S.from, S.low], [-1, S.low]], [], 0.4, { z: -0.2 }));
    k.collide([[-1, S.low, 0], [S.from, S.low, 0], [S.to, S.high, 0], [S.to + 3, S.high, 0], [-1, S.low, -S.wide - 0.8], [S.from, S.low, -S.wide - 0.8], [S.to, S.high, -S.wide - 0.8], [S.to + 3, S.high, -S.wide - 0.8], [-1, -11, 0], [S.to + 3, -4, 0]], [0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 8, 9, 3, 8, 3, 2, 8, 2, 1, 8, 1, 0]);
    k.hit(null, () => {
      for (let i = 0; i < n; i++) hewn(k, k.r(0.55, 0.78)).box(S.from + ((i + 0.5) * len) / n + 0.06, S.low + ((i + 0.5) * rise) / n - 0.03, -S.wide / 2 - 0.5, len / n + 0.12, rise / n + 0.05, S.wide, { bevel: 0.02, skip: '-x' });
      setts(k).box(0.7, S.low - 0.1, -1.8, 3.4, 0.22, 3.4); setts(k).box(S.to + 1.5, S.high - 0.1, -1.8, 3.2, 0.24, 3.5);
    });
    const para: P3[] = [[-1, S.low, -0.22], [S.from, S.low, -0.22], [S.to, S.high, -0.22], [S.to + 1.6, S.high, -0.22]];
    for (let i = 0; i < 3; i++) { const a = para[i]!, b = para[i + 1]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]); k.collide([[a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1] + 0.95, 0], [a[0], a[1] + 0.95, 0], [a[0], a[1], -0.44], [b[0], b[1], -0.44], [b[0], b[1] + 0.95, -0.44], [a[0], a[1] + 0.95, -0.44]], [0, 1, 2, 0, 2, 3, 5, 4, 7, 5, 7, 6, 3, 2, 6, 3, 6, 7]); k.hit(null, () => { rubble(k, 0.86).poly([[a[0], a[1] - 0.3], [b[0], b[1] - 0.3], [b[0], b[1] + 0.86], [a[0], a[1] + 0.86]], [], 0.44, { z: -0.22 }); for (let q = 0, m = Math.max(1, Math.round(L / 0.9)); q < m; q++) hewn(k, k.r(0.66, 0.84)).beam([lerp(a[0], b[0], (q + 0.02) / m), lerp(a[1], b[1], (q + 0.02) / m) + 0.93, -0.22], [lerp(a[0], b[0], (q + 0.98) / m), lerp(a[1], b[1], (q + 0.98) / m) + 0.93, -0.22], 0.54, 0.14, { up: [0, 1, 0], bevel: 0.025 }); }); }
    // Arches: piers that step up with the stair, barrel vaults, voussoirs, tie beams
    const holes: P2[][] = Array.from({ length: PIERS }, (_, i) => { const a = archOf(i), x0 = a.x - r, f = a.y - a.h / 2 - 1.5; return arched(x0 + r, f, w, a.h + 1.5, 18); }), foot = (x: number): number => Math.min(y(x), lerp(6.4, 10.4, clamp((x - 7) / 40))) - 3, x0 = P0 - 1, x1 = P0 + PIERS * PITCH + 1.6;
    k.at(0, 0, zf - t / 2, () => {
      coursed(k, 0.88).poly([[x0, foot(x0)], [x1, foot(x1)], [x1, CROWN], [x0, CROWN]], holes, t, { bevel: 0.03 });
      for (let i = 0; i < PIERS; i++) { const a = archOf(i); for (const s of [1, -1]) k.at(0, 0, (s * t) / 2, () => voussoirs(k, a.x, spring, r, 0, 0.1, 0.36)); k.hit('wood', () => wood(k, k.r(0.8, 1.05)).box(a.x, spring + 0.1, t / 2 - 0.3, w + 0.5, 0.2, 0.2, { bevel: 0.015 })); k.opening(a.x, spring - 1.9, 0, w - 0.3, 3.5); k.opening(a.x, spring + 1.05, 0, w - 1.4, 1.5); }
      // Channel on top, covered with slabs, grass between them
      k.hit(null, () => { for (let q = x0, i = 0; q < x1; q += 0.95, i++) hewn(k, k.r(0.5, 0.72)).box(q + 0.47, CROWN + 0.08, k.r(-0.04, 0.04), 0.92, 0.17, t + 0.24, { bevel: 0.03 }); });
      k.cbox((x0 + x1) / 2, CROWN + 0.08, 0, x1 - x0, 0.17, t + 0.2);
      // Damp at the foot, runoff from the channel down the piers, dirt washed out under each arch
      k.hit(null, () => {
        const f = t / 2 + 0.012;
        for (let x = x0; x < x1 - 0.5; x += 3.6) k.decal('grime', x + 1.8, foot(x + 1.8) + 3 + k.r(1, 1.8), 3.9, k.r(2.6, 4), { z: f, alpha: k.r(0.6, 0.85) });
        for (let i = 0; i <= PIERS; i++) { const px = P0 + i * PITCH + 0.6, h = k.r(3.5, 8); k.decal(k.chance(0.5) ? 'streak0' : 'streak1', px + k.r(-0.4, 0.4), CROWN - h / 2 - 0.1, k.r(0.8, 1.4), h, { z: f + 0.002, alpha: k.r(0.45, 0.7) }); }
        for (let i = 0; i < PIERS; i++) { const a = archOf(i), sill = a.y - a.h / 2 - 1.5, h = k.r(1.4, 3.2); k.decal('streak0', a.x + k.r(-0.6, 0.6), sill - h / 2, k.r(1.2, 2), h, { z: f + 0.004, alpha: k.r(0.35, 0.6) }); if (k.chance(0.5)) k.decal('moss', a.x + k.r(-1.4, 1.4), CROWN - 0.5, k.r(1.2, 2.4), 0.8, { z: f + 0.006, alpha: 0.8 }); }
      });
    });
    // The stair wall: dark where the steps drain through it, streaks below the parapet
    k.hit(null, () => {
      for (let x = 0; x < S.to + 2; x += 3.4) { const top = y(x + 1.7); k.decal('grime', x + 1.7, lerp(-11, -4, (x + 1.7) / (S.to + 4)) + 2.2, 3.7, 4.4, { z: 0.012, alpha: 0.75 }); const h = k.r(1.4, 3.6); k.decal(k.chance(0.5) ? 'streak0' : 'streak1', x + k.r(0.6, 2.8), top - 0.3 - h / 2, k.r(0.7, 1.3), h, { z: 0.014, alpha: k.r(0.35, 0.6) }); }
    });
    // Struts of masonry tie the piers to the rock behind
    for (const i of [0, 3, 8]) coursed(k, 0.8).box(P0 + i * PITCH + 0.6, CROWN - 1.3, zf - t - 3.8, 1.1, 1.1, 7.8);
    // Gate wall at the head of the stair with the narrow door, a ruined flank climbs up the rock
    const g = S.to + 2.2;
    k.at(g, 0, 0, () => rubble(k, 0.86).poly([[-1.6, -5], [12, 4], [12, 26], [10.4, 25.4], [9.6, 23.2], [8.2, 22.6], [7.3, 20.9], [5.2, 20.5], [4.6, 19.1], [2.6, 18.9], [1.4, 18.2], [0.6, 17], [-0.5, 16.9], [-1.6, 15.6]], [arched(1.95, S.high + 0.05, 1.5, 2.45)], 1.1, { bevel: 0.03 }), 90);
    k.at(g - 0.56, 0, 0, () => voussoirs(k, 1.95, S.high + 1.75, 0.75, 0, 0.1, 0.34), 90); k.opening(g, S.high + 1.2, -1.95, 1.3, 2.2, 90);
  },
});

// ───────── courtyard. Origin at s = 45, d = 0

const at = (s: number): number => s - 45;
export const court = prefab({
  id: 'sumela_court', en: 'Sümela: courtyard and rock church', tr: 'Sümela: avlu ve kaya kilisesi', cat: 'structure', tags: ['landmark', 'monastery', 'sumela'], params: [seed(7)], tex: WALL_TEX,
  build(k) {
    k.solid = 'rock';
    const slab = (s0: number, s1: number, d0: number, d1: number, y: number, h = 0.5): void => { k.cbox(at((s0 + s1) / 2), y - h / 2, -(d0 + d1) / 2, s1 - s0, h, d1 - d0); k.hit(null, () => { rubble(k, 0.74).box(at((s0 + s1) / 2), y - h / 2 - 0.05, -(d0 + d1) / 2, s1 - s0, h, d1 - d0, { skip: '+y' }); }); };
    /** Flags of the court, laid in courses. */
    const paved = (s0: number, s1: number, d0: number, d1: number, y: number): void => { k.hit(null, () => { let z = d0; while (z < d1 - 0.05) { const row = Math.min(k.r(0.5, 0.78), d1 - z); let s = s0; while (s < s1 - 0.05) { const l = Math.min(k.r(0.6, 1.35), s1 - s); hewn(k, k.r(0.42, 0.62)).box(at(s + l / 2), y - 0.05 + k.r(-0.008, 0.008), -(z + row / 2), l - 0.018, 0.12, row - 0.018, { bevel: 0.012, skip: '-y' }); s += l; } z += row; } setts(k, 0.5).box(at((s0 + s1) / 2), y - 0.09, -(d0 + d1) / 2, s1 - s0, 0.12, d1 - d0, { skip: '-y' }); }); };
    const low = (a: [number, number], b: [number, number], y: number, h = 0.95): void => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); k.at(at((a[0] + b[0]) / 2), y, -(a[1] + b[1]) / 2, () => { rubble(k, 0.85).box(0, h / 2, 0, L, h, 0.5); k.hit(null, () => { for (let q = 0, m = Math.round(L / 0.85); q < m; q++) hewn(k, k.r(0.6, 0.85)).box(-L / 2 + ((q + 0.5) * L) / m, h + 0.05, 0, L / m - 0.015, 0.13, 0.62, { bevel: 0.03 }); }); }, (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI); };
    // The lane along the houses, and the raised court with its parapet
    slab(17, 86, 9, 38, 0.1, 0.6); paved(18, 84, 10.5, 16.2, 0.12); slab(24, 48, 16.2, 33, 0.95, 1.4); paved(24, 48, 16.6, 27, 1); low([24, 16.4], [40.5, 16.4], 0.95); low([24, 16.4], [24, 21], 0.95); for (let i = 0; i < 5; i++) hewn(k, 0.6).box(at(42), 0.1 + (i + 0.5) * 0.17, -(14.9 + i * 0.32 + 0.16), 3, 0.17, 0.34, { bevel: 0.015 });
    low([43.6, 16.4], [48, 16.4], 0.95);
    // Inner stair: from the landing behind the gate down to the court, beside the backs of the upper houses
    { const s0 = 2.5, s1 = 21.5, y0 = 14, y1 = 0.12, n = 70, d0 = 9.7, d1 = 12.3;
      k.collide([[at(s0), y0, -d0], [at(s1), y1, -d0], [at(s1), y1, -d1], [at(s0), y0, -d1], [at(s0), y0 - 14, -d1], [at(s0), y0 - 14, -d0], [at(-3.2), y0, -d1], [at(-3.2), y0, -0.3], [at(-0.1), y0, -0.3], [at(-0.1), y0, -d1]], [0, 1, 2, 0, 2, 3, 3, 2, 4, 1, 0, 5, 6, 7, 8, 6, 8, 9]); k.cbox(at(1.2), y0 - 0.2, -(d0 + d1) / 2, 2.8, 0.4, d1 - d0);
      k.hit(null, () => { for (let i = 0; i < n; i++) hewn(k, k.r(0.55, 0.75)).box(at(lerp(s0, s1, (i + 0.5) / n)), lerp(y0, y1, (i + 0.5) / n), -(d0 + d1) / 2, (s1 - s0) / n + 0.05, 0.22, d1 - d0, { bevel: 0.015 }); rubble(k, 0.76).poly([[at(s0), 0], [at(s1), -0.2], [at(s1), y1], [at(s0), y0]], [], d1 - d0 - 0.1, { z: -(d0 + d1) / 2 }); setts(k, 0.62).box(at(-1.65), y0 - 0.12, -(d1 + 0.3) / 2, 3.1, 0.25, d1 - 0.3); setts(k, 0.62).box(at(1.2), y0 - 0.12, -(d0 + d1) / 2, 2.7, 0.25, d1 - d0); rubble(k, 0.76).box(at(1.2), y0 - 7.2, -(d0 + d1) / 2, 2.6, 14, d1 - d0 - 0.1); rubble(k, 0.76).box(at(-1.65), y0 - 6.2, -(d1 + 0.3) / 2, 3, 12, d1 - 0.5); }); k.cbox(at(-1.65), y0 - 6.2, -(d1 + 0.3) / 2, 3, 12, d1 - 0.5);
      rail(k, [at(s0), y0, -d1 + 0.1], [at(s1), y1, -d1 + 0.1], 0.95); }
    // Terraces in the southern corner step down to the court
    for (const [s0, s1, d1, y] of [[2, 9, 26, 11.6], [9, 13.4, 26, 8.6], [13.4, 17.8, 26, 5.8], [17.8, 22, 25, 3.1]] as const) { slab(s0, s1, 12.4, d1, y, 6); paved(s0 + 0.5, s1, 12.8, d1 - 4, y + 0.03); low([s1 - 0.25, 12.6], [s1 - 0.25, d1 - 5], y, 0.7); }
    // Kitchen with its oven and the library: two stone houses with tiled roofs against the rock
    const house = (s0: number, s1: number, d0: number, d1: number, y: number, h: number, wins: Win[], paint: (q: Kit) => Kit = (q) => rubble(q, 0.86)): void => {
      const W = s1 - s0, D = d1 - d0; k.at(at((s0 + s1) / 2), y, -d0, () => { wall(k, -W / 2, W / 2, -1, h, wins, paint); for (const s of [-1, 1]) k.at((s * W) / 2, 0, -D / 2, () => wall(k, -D / 2, D / 2, -1, h, [{ x: -s * D * 0.12, y: 1.1, w: 0.7, h: 1.05 }], paint), s * 90); k.cbox(0, h / 2 - 0.5, -D / 2, W, h + 1, D); });
    };
    house(26.4, 33.2, 23.4, 31, 1, 6.2, [{ x: -1.8, y: 0.1, w: 1.1, h: 2.2, kind: 'door', arch: true }, { x: 1.6, y: 1, w: 0.8, h: 1.2 }, { x: -1.4, y: 3.9, w: 0.75, h: 1.1 }, { x: 1.4, y: 3.9, w: 0.75, h: 1.1 }]); k.at(at(29.8), 0, -27.2, () => hip(k, -3.4, 3.4, -3.8, 3.8, 7.2, 1.9, 0.5)); chimney(k, at(32.4), 7.6, -29.5, 2.6, true);
    house(35.4, 41.2, 24.8, 31.6, 1, 5, [{ x: -1.4, y: 1, w: 0.8, h: 1.2 }, { x: 1.4, y: 0.1, w: 1.05, h: 2.1, kind: 'door' }]); k.at(at(38.3), 0, -28.2, () => hip(k, -2.9, 2.9, -3.4, 3.4, 6, 1.6, 0.45)); chimney(k, at(36.2), 6.4, -30, 2, true);
    // Wall with arched doors between them, the fountain of the holy spring in its niche
    k.at(at(34.3), 1, -25.6, () => wall(k, -1.2, 1.2, -1, 3.2, [{ x: 0, y: 0, w: 1, h: 2.1, kind: 'door', arch: true }], (q) => rubble(q, 0.84))); k.cbox(at(34.3), 2.5, -25.9, 2.4, 3.4, 0.6);
    k.at(at(44.4), 1, -25.4, () => { wall(k, -3.2, 3.2, -1, 3.6, [], (q) => white(q, 0.74), [arched(0, 0.55, 1.9, 2.2)]); voussoirs(k, 0, 1.8, 0.95, 0.02, 0.14, 0.34); k.hit(null, () => { hewn(k, 0.7).quad([-1, 0.5, -0.5], [1, 0.5, -0.5], [1, 2.9, -0.5], [-1, 2.9, -0.5]); hewn(k, 0.66).box(0, 0.32, 0.32, 2.3, 0.62, 0.9, { bevel: 0.05 }); k.matte('#2c3a3a', 0).box(0, 0.6, 0.32, 1.9, 0.08, 0.55); k.steel('#8a7a55', 0.4).cyl([0, 1.25, -0.5], [0, 1.2, -0.2], 0.035, 0.03, 8, { caps: true }); }); k.cbox(0, 1.8, -0.5, 6.4, 3.6, 0.9); hewn(k, 0.75).box(0, 3.72, -0.2, 6.8, 0.2, 1.2, { bevel: 0.04 }); });
    // Chapel with a round apse and a roof of slabs, painted outside
    { const s = 53, d = 22.6, R = 2.9, seg = 20, mat = fresco(k, 9, 3.8, 2);
      k.at(at(s), 0.1, -d, () => {
        k.ccyl([0, -0.6, 0], [0, 4.4, 0], R, R, 14); k.cbox(0, 1.9, -3.4, R * 2, 5, 6.8);
        k.hit(null, () => {
          hewn(k, 0.62).lathe([[R + 0.22, -0.6], [R + 0.22, 0.32], [R + 0.05, 0.4]], seg, { a0: 0, a1: Math.PI });
          k.use(mat); for (let i = 0; i < seg; i++) { const a = Math.PI * (1 - i / seg), b = Math.PI * (1 - (i + 1) / seg), u = i / seg, v = (i + 1) / seg; k.quad([R * Math.cos(a), 0.4, R * Math.sin(a)], [R * Math.cos(b), 0.4, R * Math.sin(b)], [R * Math.cos(b), 4.2, R * Math.sin(b)], [R * Math.cos(a), 4.2, R * Math.sin(a)], { uv: [[u, 0], [v, 0], [v, 1], [u, 1]] }); }
          for (const x of [-1, 1]) k.at(x * R, 0, -3.4, () => { white(k, 0.7).box(0, 1.9, 0, 6.8, 5, 0.3); k.at(0, 0, 0.16, () => k.use(fresco(k, 6, 2.4, x > 0 ? 3 : 4)).quad([-3, 1.5, 0], [3, 1.5, 0], [3, 3.9, 0], [-3, 3.9, 0], { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] })); }, x * 90);
          hewn(k, 0.8).lathe([[R + 0.05, 4.2], [R + 0.4, 4.3], [R + 0.4, 4.45], [R * 0.55, 5.1], [0.01, 5.5]], seg, { a0: 0, a1: Math.PI }); for (const x of [-1, 1]) k.quad(...((x < 0 ? [[-R - 0.35, 4.35, -6.8], [-R - 0.35, 4.35, 0], [0, 5.5, 0], [0, 5.5, -6.8]] : [[R + 0.35, 4.35, 0], [R + 0.35, 4.35, -6.8], [0, 5.5, -6.8], [0, 5.5, 0]]) as [P3, P3, P3, P3]), { back: true });
          k.matte('#15110e').at(0, 2.6, R + 0.01, () => k.quad([-0.22, -0.55, 0], [0.22, -0.55, 0], [0.22, 0.55, 0], [-0.22, 0.55, 0])); voussoirs(k, 0, 3.15, 0.22, R, 0.1, 0.14);
        });
      }); }
    // The rock church: a wall across the mouth of the cave, painted from end to end, below the overhang
    const face = (s0: number, s1: number, d: number, y: number, h: number, key: number, wins: Win[]): void => { const W = s1 - s0; k.at(at((s0 + s1) / 2), y, -d, () => {
      wall(k, -W / 2, W / 2, -1.2, h, wins, (q) => white(q, 0.66)); k.cbox(0, h / 2 - 0.6, -0.6, W, h + 1.2, 1.2);
      k.hit(null, () => { const cuts = wins.map((q) => [q.x - q.w / 2 - 0.3, q.x + q.w / 2 + 0.3] as const).sort((a, b) => a[0] - b[0]), m = fresco(k, W, h - 1.2, key); let x = -W / 2 + 0.1; for (const [a, b] of [...cuts, [W / 2 - 0.1, 0] as const]) { if (a > x) k.use(m).quad([x, 1, 0.012], [a, 1, 0.012], [a, h - 0.2, 0.012], [x, h - 0.2, 0.012], { uv: [[x / W + 0.5, 0], [a / W + 0.5, 0], [a / W + 0.5, 1], [x / W + 0.5, 1]] }); x = b; } });
    }); };
    slab(48, 76, 16.4, 38, 0.6, 1); paved(48, 74, 16.6, 28.5, 0.64); for (let i = 0; i < 3; i++) hewn(k, 0.6).box(at(60), 0.12 + (i + 0.5) * 0.17, -(15.5 + i * 0.32), 5, 0.17, 0.34, { bevel: 0.015 });
    face(57.5, 70.5, 29.4, 0.6, 9, 5, [{ x: -3.6, y: 5, w: 0.9, h: 1.3, kind: 'plain' }, { x: 0.4, y: 5, w: 0.9, h: 1.3, kind: 'plain' }, { x: 4, y: 0.05, w: 1.25, h: 2.4, kind: 'door', arch: true }]); face(70.5, 77, 27.2, 0.6, 6, 6, [{ x: -0.6, y: 2, w: 0.8, h: 1.2, kind: 'plain' }]);
    // Small chapels and cells one above the other in the back of the cave
    house(64, 70, 30.5, 34.5, 7.4, 4.2, [{ x: -1.2, y: 1, w: 0.7, h: 1 }, { x: 1.5, y: 0.1, w: 0.95, h: 2, kind: 'door', arch: true }], (q) => white(q, 0.7)); k.at(at(67), 0, -32.4, () => hip(k, -3, 3, -2, 2, 11.6, 1.1, 0.4)); slab(57, 72, 29.2, 31, 9.7, 0.4); rail(k, [at(57.4), 9.7, -29.4], [at(71.8), 9.7, -29.4], 0.95);
    { const c = at(59.6); k.at(c, 9.7, -32, () => { rubble(k, 0.84).lathe([[1.7, -4], [1.7, 2.9]], 10, { crease: 10 }); k.hit(null, () => { tiles8(k, 1.95, 2.9, 1.15); k.matte('#15110e').at(0, 1.4, 1.66, () => k.quad([-0.28, -0.45, 0], [0.28, -0.45, 0], [0.28, 0.45, 0], [-0.28, 0.45, 0])); }); }); }
    // White annex and the kitchen terrace north of the church, railings of chestnut
    house(77.4, 83.6, 17.5, 22.5, 0.1, 5.4, [{ x: -1.4, y: 0.05, w: 1.1, h: 2.1, kind: 'door', arch: true }, { x: 1.2, y: 1, w: 0.8, h: 1.2 }, { x: 0, y: 3.4, w: 0.7, h: 1 }], (q) => white(q, 0.8)); k.at(at(80.5), 0, -20, () => hip(k, -3.1, 3.1, -2.5, 2.5, 5.5, 1.4, 0.5));
    rail(k, [at(48.4), 0.62, -16.6], [at(57.2), 0.62, -16.6]); rail(k, [at(62.8), 0.62, -16.6], [at(74), 0.62, -16.6]);
    // Parapet where the ledge ends in the north
    low([85.4, 0.4], [87.2, 8], 0, 1.1);
    // Wood for the oven, a bench, jars
    k.hit(null, () => k.detail(90, () => { for (let i = 0; i < 26; i++) plank(k, k.r(0.5, 0.8)).cyl([at(25.2) + (i % 9) * 0.2, 1.12 + Math.floor(i / 9) * 0.18, -21.6], [at(25.2) + (i % 9) * 0.2, 1.12 + Math.floor(i / 9) * 0.18, -22.7], 0.085, 0.08, 7, { caps: true }); for (const s of [46, 71.5]) { plank(k, 0.7).box(at(s), s > 60 ? 1.1 : 1.48, -(s > 60 ? 17.6 : 24.3), 1.7, 0.07, 0.4); for (const e of [-0.65, 0.65]) hewn(k, 0.6).box(at(s) + e, s > 60 ? 0.85 : 1.22, -(s > 60 ? 17.6 : 24.3), 0.25, 0.45, 0.36); } }, true));
  },
});
/** Eight sided roof of tiles. */
function tiles8(k: Kit, r: number, y: number, rise: number): void { k.tex('clay_roof_tiles_02', { variation: 0.5 }, [0.85, 0.73, 0.68]); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832, b = ((i + 1) / 8) * 6.2832; k.quad([r * Math.cos(b), y, r * Math.sin(b)], [r * Math.cos(a), y, r * Math.sin(a)], [0.02 * Math.cos(a), y + rise, 0.02 * Math.sin(a)], [0.02 * Math.cos(b), y + rise, 0.02 * Math.sin(b)], { back: true }); } }
