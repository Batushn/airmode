// What stands on the floor, room by room, in world coordinates (see plan.ts). Small things are only drawn from close by.
import type { Build, P2, P3 } from '../../world/prefabs/urban/lib/build';
import { pick } from '../../world/prefabs/urban/lib/build';
import { armchairOf, coffeeOf } from '../../world/prefabs/indoor/lib/classics';
import { cotton } from '../../world/prefabs/indoor/lib/cloth';
import { basket, beanbag, cabinet, chair, fabric, keyboard, monitor, mouse, officeChair, shelf, sofa } from '../../world/prefabs/indoor/lib/furniture';
import { ball, black, bottle, bowl, cable, cardboard, clock, floorLamp, goggles, lipo, mug, oak, pendant, plant, rug, stack, steel, tableLamp, transmitter, walnut, wallPoster, whoop } from '../../world/prefabs/indoor/lib/small';
import { counter, fridge, front, wallUnits } from '../../world/prefabs/indoor/lib/wet';
import { arcade, copier, cubicleWall, foosball, ladder, led, meetingTable, metalShelf, neon, officeDesk, papers, pinned, quad, serverRack, vending, waterCooler, whiteboard } from '../../world/prefabs/indoor/lib/work';
import { stone } from '../../world/prefabs/urban/lib/stone';
import { BENCH, BOX, BOX_MID, CEIL, GAP, holeAt, OPEN_TILES, RACKS, SLAB, X, Z } from './plan';

const near = (b: Build, fn: () => void, far = 9): void => b.lod(0, far, fn);
type Face = 'n' | 'e' | 's' | 'w';
const YAW: Record<Face, number> = { s: 0, n: 180, e: 90, w: -90 };
/** Frame of a wall whose room lies in direction `face`: x along the wall, z into the room. */
const on = (b: Build, face: Face, pos: P3, fn: () => void): void => b.at(pos, fn, [0, YAW[face], 0]);
/** Light for the bake: a lamp next to a sky of 80 lux. */
const glow = (b: Build, pos: P3, k: number, color = '#ffd3a0', range = 7): void => b.light({ type: 'point', pos, color, intensity: 4 * k, range, bake: true });
const sign = (b: Build, key: string, w: number, h: number, pos: P3, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, kind: 'glow' | 'print' = 'glow', px = 200): void => b.shadow(false, () => b.plane(b.art(`office-${key}`, w * px, h * px, draw, kind), w, h, pos));

/** Painted take-off spot. */
export function pad(b: Build, pos: P3, r: number): void {
  b.at(pos, () => { b.cyl(b.pal('#1d2024', 0.8), r, 0.012, [0, 0.006, 0], { seg: 40, c: 'rubber' }); b.shadow(false, () => b.plane(b.art('office-pad', 256, 256, (g, w) => { g.fillStyle = '#1d2024'; g.fillRect(0, 0, w, w); g.lineWidth = 14; g.strokeStyle = '#e2a02a'; g.beginPath(); g.arc(w / 2, w / 2, w * 0.4, 0, 7); g.stroke(); g.fillStyle = '#f4efe4'; g.font = '700 120px Arial'; g.fillText('H', w / 2, w / 2 + 6); }), r * 1.4, r * 1.4, [0, 0.0128, 0], [-90, 0, 0])); });
}

/** Four work places back to back. From further away a desk is a top, two legs and its screens. */
export function cluster(b: Build, seed: number): void {
  const w = 1.7, d = 1.65, h = seed % 2 ? 1.35 : 1.2, tint = ['#7fa3b4', '#c0935c', '#6b93ad', '#93ad86', '#9a92b4'][seed % 5]!;
  for (let i = 0; i < 4; i++) {
    const g = i % 2 ? 1 : -1, x = (Math.floor(i / 2) - 0.5) * w, k = seed * 3 + i, n = 1 + ((i + seed) % 2), lit = (seed * 7 + i * 5) % 9 < 5, late = seed === 3 && i === 1, W = w - 0.12, col = pick(b.rng, ['#25282d', '#2f4a5c', '#5a6066']), yaw = 158 + b.rng() * 64, cx = (b.rng() - 0.5) * 0.3, cz = 1.1 + b.rng() * 0.16;
    b.at([x, 0, 0], () => b.at([0, 0, 0.03], () => {
      b.lod(0, 9, () => { officeDesk(b, W, 0.78, { screens: n, k, on: lit || late, lamp: late ? 1.4 : 0 }); pinned(b, 1.2, h - 0.85, [0, 0.44 + h / 2, 0], 5); if ((i + seed) % 4 === 1) { whoop(b, [0.42, 0.735, 0.3], 40, '#3dbb6a'); lipo(b, [0.5, 0.735, 0.42], 20); } if ((i * 3 + seed) % 5 === 2) { goggles(b, [-0.42, 0.735, 0.34], -20); transmitter(b, [-0.2, 0.735, 0.62], 12); } b.box(b.pal('#c9cbc9', 0.5), [0.4, 0.56, 0.5], [W / 2 - 0.3, 0.29, 0.42], { bevel: 0.006, c: 'metal' }); for (const y of [0.16, 0.34, 0.5]) b.box(black(b), [0.37, 0.004, 0.004], [W / 2 - 0.3, y, 0.672]); });
      b.lod(9, 60, () => b.ghost(() => { const top = b.tuv('laminate_floor_02', { tint: '#e6ddcf' }); b.box(top, [W, 0.026, 0.78], [0, 0.722, 0.39], { grain: 0 }); for (const q of [-1, 1]) b.box(b.pal('#d5d6d4', 0.4, 0.3), [0.05, 0.71, 0.7], [q * (W / 2 - 0.06), 0.355, 0.39]); for (let s = 0; s < n; s++) monitor(b, n > 1 ? 0.53 : 0.6, [n > 1 ? (s - 0.5) * 0.56 : 0.02, 0.735, 0.2], k + s, n > 1 ? (s ? -11 : 11) : 0, lit || late); }));
      officeChair(b, yaw, [cx, 0, cz], col); if (lit || late) b.light({ type: 'point', pos: [0, 1.15, 0.5], color: '#a9c8ee', intensity: 0.75, range: 3.4, bake: true });
      if ((seed + i) % 3 === 0) near(b, () => { b.cyl(b.pal('#3b4046', 0.6), 0.13, 0.3, [-W / 2 + 0.26, 0.15, 0.32], { seg: 18, c: 'plastic' }); });
    }), [0, g > 0 ? 0 : 180, 0]);
  }
  cubicleWall(b, 2 * w, h, [0, 0, 0], 0, tint); for (const [i, x] of [-w, 0, w].entries()) for (const g of [-1, 1]) cubicleWall(b, d - 0.05, i === 1 ? h : h * 0.84, [x, 0, (g * d) / 2], 90, tint);
  for (const q of [-1, 1]) for (const g of [-1, 1]) if ((seed + q + g) % 3 !== 0) b.lod(0, 16, () => b.at([q * (w + 0.0225), 0.62, (g * d) / 2], () => pinned(b, 1.05, 0.62, [0, 0, 0], 4), [0, q * 90, 0]));
  if (seed === 4) b.at([-w + 0.15, h, 0], () => { ball(b, 0.11, [0.2, 0, 0], 'football'); }); if (seed === 5) plant(b, 'trailing', [0.4, h, 0], 1.1);
}

function lobby(b: Build): void {
  const m = b.pal('#8d9093', 0.42, 0.35), dark = b.pal('#1c1e21', 0.4, 0.5), dig = (k: string): ((g: CanvasRenderingContext2D, w: number, h: number) => void) => (g, w, h) => { g.fillStyle = '#050505'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff7a1f'; g.font = `700 ${h * 0.8}px "Courier New", monospace`; g.fillText(k, w / 2, h * 0.54); };
  on(b, 's', [-13.5, 0, Z.n], () => { b.frame(dark, 1.3, 2.25, 0.1, 0.03, [0, 1.125, 0], { outer: true }); for (const g of [-1, 1]) b.box(m, [0.545, 2.13, 0.02], [g * 0.275, 1.07, 0.008], { bevel: 0.003, c: 'metal' }); sign(b, 'floor-g', 0.24, 0.12, [0, 2.38, 0.012], dig('G')); b.box(dark, [0.28, 0.16, 0.01], [0, 2.38, 0.005]); });
  // The open lift: a steel box with a mirror
  const [x0, x1] = GAP.lift.a, cx = (x0 + x1) / 2, w = 1.5, z1 = Z.n - 0.2, d = 1.35; b.at([cx, 0, z1 - d / 2], () => {
    b.box(m, [w, 2.3, 0.04], [0, 1.15, -d / 2 - 0.02], { c: 'metal' }); for (const g of [-1, 1]) { b.box(m, [0.04, 2.3, d], [g * (w / 2 + 0.02), 1.15, 0], { c: 'metal' }); b.box(steel(b), [0.03, 0.04, d - 0.2], [g * (w / 2 - 0.05), 0.95, 0], { bevel: 0.01 }); b.box(m, [0.21, 2.12, 0.03], [g * 0.645, 1.06, d / 2 - 0.03], { c: 'metal' }); }
    b.box(b.pal('#dfe4e6', 0.03, 1), [w - 0.2, 1.1, 0.01], [0, 1.55, -d / 2 + 0.006]); b.box(b.pal('#e9e6dc', 0.4), [w, 0.05, d], [0, 2.32, 0], { c: 'metal' }); b.box(b.pal('#ffffff', 0.4, 0, { color: '#fff3e0', k: 7 }), [0.9, 0.01, 0.7], [0, 2.292, 0]); b.box(b.pal('#4a4d52', 0.7), [w, 0.02, d + 0.2], [0, -0.006, 0.1]); glow(b, [0, 1.9, 0.1], 0.8, '#ffeccc', 5);
    near(b, () => { b.box(dark, [0.02, 0.5, 0.18], [w / 2 - 0.012, 1.25, 0.2], { bevel: 0.004 }); for (let i = 0; i < 8; i++) b.cyl(b.pal('#e8e4da', 0.4, 0, i === 5 ? { color: '#ffb23a', k: 5 } : undefined), 0.014, 0.008, [w / 2 - 0.026, 1.08 + i * 0.045, 0.2], { rot: [0, 0, 90], seg: 14 }); });
  });
  on(b, 's', [cx, 0, Z.n], () => { sign(b, 'floor-7', 0.24, 0.12, [0, 2.38, 0.012], dig('7')); b.box(dark, [0.28, 0.16, 0.01], [0, 2.38, 0.005]); b.box(dark, [0.09, 0.2, 0.012], [0.95, 1.15, 0.006], { bevel: 0.003 }); });
  on(b, 'e', [X.w, 0, -7.3], () => { sign(b, 'logo', 2.5, 0.62, [0, 1.62, 0.02], (g, W, H) => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#ffd08a'; g.font = `800 ${H * 0.46}px Arial`; g.fillText('DRAG & DROP', W / 2, H * 0.4); g.font = `600 ${H * 0.17}px Arial`; g.fillText('S O F T W A R E', W / 2, H * 0.8); }); glow(b, [0, 1.6, 0.4], 0.35, '#ffcf90', 5); });
  b.at([-14.35, 0, -7.4], () => { b.box(walnut(b), [0.42, 0.06, 1.8], [0, 0.43, 0], { bevel: 0.01, c: 'wood' }); for (const z of [-0.7, 0.7]) b.box(dark, [0.36, 0.4, 0.05], [0, 0.2, z], { bevel: 0.004, c: 'metal' }); near(b, () => { stack(b, 3, [0, 0.46, 0.5]); goggles(b, [0, 0.46, -0.45], 80); }); });
  plant(b, 'ficus', [-14.5, 0, -8.45], 1.25, '#3a3d42'); plant(b, 'snake', [-9.5, 0, -8.55], 1.2, '#d7d1c4'); on(b, 'w', [X.print - 0.07, 0, -8.35], () => near(b, () => clock(b, 0.17, [0, 1.95, 0]))); b.box(b.pal('#6b5f52', 0.95), [2.0, 0.012, 1.1], [-11.6, 0.006, -7.6], { bevel: 0.003 });
  for (const x of [-13.5, -11.2, -9.9]) for (const z of [-8.2, -6.5]) { b.cyl(b.pal('#ffffff', 0.4, 0, { color: '#ffd9a8', k: 9 }), 0.045, 0.006, [x, 2.697, z], { seg: 16 }); if (x > -13 && x < -10) glow(b, [x, 2.45, z], 0.45, '#ffd9a8', 6); }
}

function print(b: Build): void {
  on(b, 'n', [-5.2, 0, Z.rooms - 0.07], () => { copier(b); b.at([-1.0, 0, 0], () => copier(b)); }); on(b, 's', [-7.55, 0, Z.n], () => metalShelf(b, 1.9, 2.0, 0.42)); on(b, 's', [-5.1, 0, Z.n], () => { wallPoster(b, 0.5, [0.1, 1.55, 0], 2); }); on(b, 'n', [-8.1, 0, Z.rooms - 0.07], () => { cabinet(b, 1.3, 0.92, 0.5, [0, 0, 0], { front: b.pal('#c9cbc9', 0.45), cols: 2, rows: [1], handle: 'bar', plinth: 0.06, c: 'metal' }); near(b, () => { papers(b, [-0.3, 0.921, 0.25], 6); cardboard(b, [0.3, 0.22, 0.24], [0.35, 0.92, 0.24], 12, { label: 1 }); }); });
  near(b, () => { for (let i = 0; i < 3; i++) cardboard(b, [0.4, 0.28, 0.3], [-4.5, i * 0.281, -7.0 + i * 0.03], 86 + i * 5, { label: 1 }); papers(b, [-5.6, 0.004, -7.0], 7); papers(b, [-6.4, 0.004, -7.35], 4, 40); }, 12);
  glow(b, [-6.2, 1.1, -6.6], 0.12, '#8cc8ff', 3);
}

function corridor(b: Build): void {
  on(b, 's', [0, 0, Z.n], () => { // stair door, posters and the green sign
    b.at([-2.7, 0, 0], () => { b.frame(b.pal('#33363b', 0.4, 0.4), 1.12, 2.2, 0.06, 0.025, [0, 1.1, 0], { outer: true }); b.box(b.pal('#8b3a2c', 0.45), [1.0, 2.13, 0.014], [0, 1.07, 0.007], { c: 'metal' }); b.box(steel(b), [0.86, 0.05, 0.04], [0, 1.02, 0.05], { bevel: 0.01 }); });
    for (const [x, k] of [[-0.6, 0], [0.4, 1], [1.4, 3], [2.4, 2]] as P2[]) wallPoster(b, 0.55, [x, 1.55, 0], k); b.at([4.7, 0, 0], () => { cabinet(b, 2.4, 1.1, 0.4, [0, 0, 0], { front: b.pal('#d3a03a', 0.42), body: b.pal('#c9cbc9', 0.45), cols: 4, rows: [1], handle: 'knob', plinth: 0.06, c: 'metal' }); near(b, () => { stack(b, 4, [-0.8, 1.1, 0.2]); plant(b, 'succulent', [0.9, 1.1, 0.2], 1.6, '#d8d3c6'); quad(b, [0.1, 1.1, 0.2], 24); }, 12); });
    b.at([-3.55, 1.25, 0], () => { b.cyl(b.pal('#c0261c', 0.3), 0.075, 0.5, [0, -0.72, 0.09], { seg: 20, bevel: 0.03 }); b.cyl(black(b), 0.025, 0.07, [0, -0.43, 0.09], { seg: 12 }); });
  });
  for (const yaw of [90, -90]) b.at([-3.2, 2.52, -8.1], () => sign(b, 'exit', 0.42, 0.2, [0, 0, 0.012], (g, w, h) => { g.fillStyle = '#0a7a3c'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2fff6'; g.font = `800 ${h * 0.5}px Arial`; g.fillText('EXIT', w / 2, h * 0.54); }, 'glow', 300), [0, yaw, 0]); b.box(black(b), [0.02, 0.22, 0.44], [-3.2, 2.52, -8.1]); b.box(black(b), [0.01, 0.17, 0.01], [-3.2, 2.71, -8.1]); glow(b, [-3.2, 2.3, -8.1], 0.12, '#3dff8a', 4);
  on(b, 'w', [X.server - 0.07, 0, -5.9], () => { copier(b); b.at([-0.75, 0, 0], () => waterCooler(b)); whiteboard(b, 1.2, 0.7, [0.95, 1.5, 0]); });
}

function glassBox(b: Build): void {
  b.at([BOX_MID.x, 0, BOX_MID.z], () => {
    meetingTable(b, 3.5, 1.15); for (const [i, x] of [-1.35, -0.75, 0.75, 1.35].entries()) for (const g of [-1, 1]) officeChair(b, (g > 0 ? 180 : 0) + (b.rng() - 0.5) * 34, [x, 0, g * (0.8 + b.rng() * 0.2)], i % 2 ? '#8a5a24' : '#2b2f36');
    near(b, () => { papers(b, [-0.9, 0.754, 0.1], 5); papers(b, [0.85, 0.754, -0.22], 4, 50); mug(b, [-0.4, 0.753, -0.3]); mug(b, [1.2, 0.753, 0.28]); mug(b, [0.62, 0.753, 0.3]); whoop(b, [0.15, 0.753, 0.12], 25); lipo(b, [0.3, 0.753, 0.02], 60); b.box(b.pal('#c5c8ca', 0.3, 0.8), [0.32, 0.014, 0.22], [-1.2, 0.76, -0.26], { bevel: 0.004, rot: [0, 12, 0] }); }, 12);
    for (const x of [-1.15, 1.15]) pendant(b, 'ring', [x, CEIL, 0], 0.62, 1.35, { k: 0.01, warm: '#ffc985' }); for (const x of [-1.9, 0, 1.9]) glow(b, [x, 1.95, 0], 1.15, '#ffc985', 8);
    rug(b, 4.6, 2.9, [0, 0.004, 0], 'plain', 0, '#7c5a34');
  });
  led(b, [[BOX.x0 + 0.05, CEIL - 0.08, BOX.z0 + 0.05], [BOX.x1 - 0.05, CEIL - 0.08, BOX.z0 + 0.05], [BOX.x1 - 0.05, CEIL - 0.08, BOX.z1 - 0.05], [BOX.x0 + 0.05, CEIL - 0.08, BOX.z1 - 0.05], [BOX.x0 + 0.05, CEIL - 0.08, BOX.z0 + 0.05]], '#ffb347', 1.1, false);
  on(b, 'w', [BOX.x0 - 0.045, 1.72, -3.3], () => neon(b, [0, 0, 0], 'drone', 1.15, '#ff3d7a', 1)); glow(b, [BOX.x0 - 0.7, 1.7, -3.3], 0.5, '#ff3d7a', 6);
}

function server(b: Build): void {
  for (const [x, yaw] of [[RACKS.west, 90], [RACKS.east, -90]] as P2[]) { for (let i = 0; i < RACKS.n; i++) serverRack(b, [x, 0, RACKS.z0 + 0.305 + i * 0.61], yaw, { on: 1, open: false }); const z0 = RACKS.z0, z1 = RACKS.z0 + RACKS.n * 0.61, fx = x + (yaw > 0 ? 0.52 : -0.52); led(b, [[fx, 2.075, z0], [fx, 2.075, z1]], '#25b8ff', 1.2, false); led(b, [[fx, 0.03, z0], [fx, 0.03, z1]], '#25b8ff', 0.8, false); for (const g of [z0 - 0.012, z1 + 0.012]) b.box(b.pal('#22252a', 0.4, 0.4), [1.0, 2.04, 0.02], [x, 1.03, g], { bevel: 0.003 }); }
  for (const z of [-6.9, -5.9, -4.9]) { glow(b, [RACKS.aisle, 2.0, z], 0.6, '#2f9cff', 6); glow(b, [RACKS.aisle, 0.5, z], 0.14, '#25d8ff', 5); } glow(b, [7.0, 2.3, -6.2], 0.5, '#5aa4ff', 6); glow(b, [13.8, 2.3, -6.4], 0.7, '#9fc6ff', 7); glow(b, [10.2, 2.3, -8.3], 0.4, '#7fb4ff', 6);
  on(b, 'w', [X.e, 0, -6.6], () => { b.box(b.pal('#d9dad6', 0.4), [1.9, 2.0, 0.6], [0, 1.0, 0.3], { bevel: 0.012, c: 'metal' }); for (const x of [-0.48, 0.48]) for (let i = 0; i < 16; i++) b.box(b.pal('#3f4246', 0.6), [0.78, 0.022, 0.006], [x, 1.2 + i * 0.045, 0.603], { rot: [24, 0, 0] }); b.box(b.pal('#e8e4da', 0.4, 0, { color: '#3cff7a', k: 5 }), [0.03, 0.03, 0.01], [0.8, 1.05, 0.603]); });
  b.at([14.4, 0, -8.4], () => { b.cyl(b.pal('#c0261c', 0.3), 0.14, 1.3, [0, 0.65, 0], { seg: 20, bevel: 0.05, c: 'metal' }); b.cyl(b.pal('#c0261c', 0.3), 0.14, 1.3, [-0.32, 0.65, 0], { seg: 20, bevel: 0.05, c: 'metal' }); b.tube(steel(b), [[-0.32, 1.32, 0], [-0.32, 1.42, 0], [0, 1.42, 0], [0, 1.32, 0]], 0.02, { seg: 8 }); });
  near(b, () => { cardboard(b, [0.5, 0.34, 0.4], [6.65, 0, -4.4], 8, { open: true }); cable(b, [[6.9, 0.01, -4.6], [7.3, 0.01, -5.1], [7.6, 0.01, -4.7], [7.1, 0.01, -4.3]], 0.006, '#e0b52c'); });
}

/** Where the first spawn stands: an ottoman in the lounge. */
export const PAD = [-11.5, 1.75] as const;
/** Spots on a rail under the slab, aimed at the floor of the start. */
function trackLights(b: Build): void {
  const k = black(b), y = 3.02, z = 3.35; b.box(k, [8.6, 0.035, 0.04], [-9.4, y, z], { bevel: 0.004, c: 'metal' }); for (const x of [-13.2, -11.2, -7.2, -5.6]) b.cyl(k, 0.004, SLAB - y, [x, (SLAB + y) / 2, z], { seg: 5 });
  for (const [i, x] of [-13, -11.4, -9.8, -8.6, -7, -5.6].entries()) b.at([x, y - 0.11, z], () => { b.cyl(k, 0.045, 0.16, [0, 0, 0], { seg: 18, bevel: 0.006, c: 'metal' }); b.cyl(b.pal('#ffffff', 0.4, 0, { color: '#ffdcb0', k: 10 }), 0.034, 0.004, [0, -0.081, 0], { seg: 16 }); }, [i % 2 ? 24 : 30, 0, (i % 3) * 8 - 8]);
  for (const [x, q] of [[-12.4, 0.5], [-9.6, 0.75], [-6.8, 0.75]] as P2[]) glow(b, [x, 2.5, 2.2], q, '#ffdcb0', 7);
}
/** Race night: tape on the floor, a banner at the edge of the ceiling and the pit with its flight cases. */
function raceNight(b: Build): void {
  const tape = b.pal('#e2a02a', 0.8), strip = (x0: number, z0: number, x1: number, z1: number): void => { const L = Math.hypot(x1 - x0, z1 - z0); b.box(tape, [L + 0.03, 0.002, 0.05], [(x0 + x1) / 2, 0.002, (z0 + z1) / 2], { rot: [0, (Math.atan2(-(z1 - z0), x1 - x0) * 180) / Math.PI, 0], skip: 'yxXzZ' }); };
  b.shadow(false, () => {
    b.plane(b.art('office-checker', 96, 384, (g, w, h) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 16; j++) { g.fillStyle = (i + j) % 2 ? '#f1ede2' : '#17181b'; g.fillRect((i * w) / 4, (j * h) / 16, w / 4 + 1, h / 16 + 1); } }), 0.33, 1.3, [-7.0, 0.0025, 1.6], [-90, 0, 0]);
    for (const [z, a, c] of [[0.95, 2.72, -4.9], [2.25, 3.88, -5.35]] as P3[]) { strip(-10.2, z, -7.0, z); strip(-7.0, z, c, a); strip(c, a, X.open - 0.04, a); }
    for (const [i, x] of [-10.0, -9.4, -8.8].entries()) for (const g of [-1, 1]) b.box(tape, [0.4, 0.002, 0.07], [x + 0.12, 0.002, 1.6 + g * 0.13], { rot: [0, g * 45, 0], skip: 'yxXzZ', tone: 0.7 + i * 0.15 });
  });
  on(b, 'w', [X.open - 0.07, 3.13, 3.05], () => {
    const art = b.art('office-banner', 1040, 200, (g, w, h) => {
      g.fillStyle = '#e8412f'; g.fillRect(0, 0, w, h); for (const q of [0, 1]) for (let i = 0; i < 5; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#f6f1e4' : '#17181b'; g.fillRect((q ? w - 125 : 0) + i * 25, j * 25, 25, 25); }
      g.fillStyle = '#fbf6ea'; g.font = '900 104px "Arial Black", Arial, sans-serif'; g.fillText('LATE SHIFT GP', w / 2, h * 0.42, w - 300); g.font = '700 38px Arial, sans-serif'; g.fillStyle = '#ffd9a8'; g.fillText('FAZLA MESAİ KUPASI   /   7. KAT   /   22:00', w / 2, h * 0.83, w - 310);
    });
    b.plane(art, 2.6, 0.5, [0, 0, 0.004]); b.plane(b.pal('#8f2a20', 0.9), 2.6, 0.5, [0, 0, -0.004], [0, 180, 0]); b.cbox('fabric', [2.6, 0.5, 0.012], [0, 0, 0]); for (const g of [-1, 1]) { b.cyl(steel(b), 0.012, 0.012, [g * 1.27, 0.22, 0.006], { rot: [90, 0, 0], seg: 12 }); b.cyl(black(b), 0.003, 0.5, [g * 1.27, 0.47, 0], { seg: 5 }); }
  });
  const kase = (pos: P3, yaw: number, w: number, h: number, d: number, fn?: (y: number) => void): void => b.at(pos, () => {
    const al = b.pal('#c3c6c8', 0.32, 0.9), B = b.pal('#22252b', 0.55); b.box(B, [w, h, d], [0, h / 2 + 0.06, 0], { bevel: 0.008, c: 'wood' }); for (const gx of [-1, 1]) for (const gz of [-1, 1]) { b.box(al, [0.036, h + 0.012, 0.036], [gx * (w / 2 - 0.011), h / 2 + 0.06, gz * (d / 2 - 0.011)], { bevel: 0.003, c: 'metal' }); b.cyl(black(b), 0.028, 0.022, [gx * (w / 2 - 0.08), 0.03, gz * (d / 2 - 0.08)], { rot: [0, 0, 90], seg: 14 }); }
    for (const y of [0.062, 0.06 + h * 0.62, 0.058 + h]) { for (const g of [-1, 1]) { b.box(al, [w - 0.04, 0.026, 0.02], [0, y, g * (d / 2 - 0.005)], { bevel: 0.002, c: 'metal' }); b.box(al, [0.02, 0.026, d - 0.04], [g * (w / 2 - 0.005), y, 0], { bevel: 0.002, c: 'metal' }); } }
    near(b, () => { for (const x of [-w * 0.28, w * 0.28]) b.box(al, [0.09, 0.11, 0.008], [x, 0.06 + h * 0.62, d / 2 + 0.006], { bevel: 0.003 }); sign(b, 'case', 0.24, 0.1, [0, 0.06 + h * 0.3, d / 2 + 0.002], (g, W, H) => { g.fillStyle = '#e8412f'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.font = `900 ${H * 0.62}px Arial`; g.fillText('PIT 7', W / 2, H * 0.55); }, 'print', 400); }, 14); fn?.(h + 0.07);
  }, [0, yaw, 0]);
  kase([-9.75, 0, 3.35], 196, 0.95, 0.5, 0.55, (y) => near(b, () => {
    quad(b, [-0.24, y, -0.06], 30); whoop(b, [0.05, y, -0.12], 12, '#2b9fd9'); b.box(b.pal('#2b2e34', 0.5), [0.16, 0.05, 0.12], [0.3, y + 0.025, -0.1], { bevel: 0.008 }); b.box(b.pal('#9fe8ff', 0.3, 0, { color: '#58c8ff', k: 4 }), [0.07, 0.002, 0.04], [0.3, y + 0.051, -0.1]); for (let i = 0; i < 4; i++) lipo(b, [0.2 + i * 0.05, y, 0.12], 0, i % 2 ? '#c9a227' : '#2f8f5a'); goggles(b, [-0.12, y, 0.16], 170); cable(b, [[0.3, y + 0.02, -0.17], [0.3, y + 0.01, -0.3], [0.32, 0.01, -0.34], [0.7, 0.005, -0.9]], 0.004);
  }, 16));
  kase([-10.6, 0, 3.8], 158, 0.62, 0.36, 0.5, (y) => near(b, () => { transmitter(b, [-0.1, y, 0], 15); cardboard(b, [0.2, 0.12, 0.16], [0.16, y, 0.02], -14, { label: 1 }); }, 16));
}

function lounge(b: Build): void {
  const f = front(b, 'navy'), wall = Z.rooms + 0.07;
  on(b, 's', [-7.3, 0, wall], () => { b.at([-3.05, 0, 0.02], () => fridge(b)); b.at([-0.6, 0, 0], () => { counter(b, ['drawers', 'dish', 'sink', 'doors', 'open', 'doors', 'drawers'], f); b.at([-0.3, 0, 0], () => wallUnits(b, 6, oak(b, '#c99a68'), 1.52)); led(b, [[-2.0, 1.5, 0.3], [1.5, 1.5, 0.3]], '#ffc98a', 0.9, false); }); b.at([2.35, 0, 0.02], () => vending(b)); });
  for (const x of [-9.0, -8, -7]) glow(b, [x, 1.4, wall + 0.6], 0.3, '#ffc98a', 4); glow(b, [-4.95, 1.4, wall + 1.3], 0.35, '#e6f0ff', 4.5);
  b.at([-7.9, 0, -2.5], () => { // coffee bar
    b.box(f, [2.7, 1.0, 0.62], [0, 0.55, 0], { bevel: 0.004, c: 'wood' }); b.box(black(b), [2.64, 0.06, 0.54], [0, 0.03, 0]); b.box(stone(b, '#dedad1', 'quartz'), [2.86, 0.04, 0.86], [0, 1.07, 0.05], { bevel: 0.006, c: 'rock' }); for (let i = 0; i < 18; i++) b.box(oak(b, '#c99a68'), [0.1, 0.98, 0.02], [-1.275 + i * 0.15, 0.55, 0.315], { bevel: 0.006, grain: 1 });
    b.at([-0.75, 1.09, -0.05], () => { b.box(b.pal('#b9bcbe', 0.25, 0.9), [0.62, 0.36, 0.42], [0, 0.2, 0], { bevel: 0.02, c: 'metal' }); b.box(black(b), [0.56, 0.1, 0.05], [0, 0.3, -0.2]); for (const x of [-0.14, 0.14]) b.cyl(steel(b), 0.032, 0.06, [x, 0.16, -0.22], { seg: 14 }); near(b, () => { for (let i = 0; i < 6; i++) mug(b, [-0.22 + i * 0.09, 0.38, 0.03 * (i % 2)], '#e4dfd2'); }); });
    near(b, () => { bowl(b, [0.5, 1.09, 0.1], 0.16); bottle(b, [0.95, 1.09, -0.12]); mug(b, [0.1, 1.09, 0.2]); }, 12); for (const x of [-0.95, -0.1, 0.8]) b.at([x, 0, 0.82], () => chair(b, 'bar'), [0, x * 20, 0]);
    for (const x of [-0.9, 0, 0.9]) { pendant(b, 'cone', [x, SLAB, 0.05], 1.75, 1.2, { color: '#2f3a44', k: 0.01, warm: '#ffc985' }); glow(b, [x, 1.7, 0.05], 0.55, '#ffc985', 6); }
  });
  on(b, 's', [-14.55, 0, wall], () => arcade(b, 1)); on(b, 's', [-13.8, 0, wall], () => arcade(b, 0)); glow(b, [-14.2, 1.3, wall + 1.1], 0.3, '#ff6ab0', 4);
  // sofas around a rug at the corner of the glass
  rug(b, 3.4, 2.5, [-12.3, 0.002, 6.35], 'kilim', 0); b.at([-12.3, 0, 8.55], () => sofa(b, 3, fabric(b, 'rust'), { throw: false }), [0, 180, 0]); b.at([-14.35, 0, 6.3], () => sofa(b, 2, fabric(b, 'grey'), { throw: true }), [0, 90, 0]); b.at([-10.6, 0, 5.3], () => armchairOf(b, 'lounge', 'teal'), [0, 220, 0]);
  b.at([-12.3, 0, 6.35], () => { const y = coffeeOf(b, 'walnut'); near(b, () => { stack(b, 3, [-0.25, y, 0]); mug(b, [0.1, y, 0.12]); whoop(b, [0.3, y, -0.06], 30, '#2b9fd9'); lipo(b, [0.12, y, -0.14], 20); }); }); floorLamp(b, [-14.45, 0, 8.4], 1.3); glow(b, [-14.3, 1.7, 8.2], 0.6, '#ffc985', 6);
  b.at([-5.55, 0, 6.2], () => foosball(b), [0, 82, 0]); beanbag(b, [-9.9, 0, 7.9], '#c96a4a', 200); plant(b, 'monstera', [-14.45, 0, 3.7], 1.5, '#d7d1c4'); plant(b, 'palm', [-8.55, 0, 4.95], 1.45, '#3a3d42'); plant(b, 'ficus', [-4.75, 0, 8.35], 1.35, '#b7654a'); plant(b, 'snake', [-5.2, 0, -2.2], 1.3, '#d7d1c4');
  pendant(b, 'paper', [-12.3, SLAB, 6.35], 1.15, 1.2, { k: 0.01 }); glow(b, [-12.3, 2.3, 6.35], 0.9, '#ffce96', 8); trackLights(b);
  // ottoman with the take-off pad
  b.at([PAD[0], 0, PAD[1]], () => { b.cushion(fabric(b, 'denim'), [0.72, 0.4, 0.72], [0, 0.23, 0], { puff: 0.03, round: 0.2, n: 8 }); b.cbox('fabric', [0.7, 0.4, 0.7], [0, 0.22, 0]); pad(b, [0, 0.43, 0], 0.22); });
  raceNight(b);
  // shelf between lounge and desks, some cells are empty on purpose
  b.at([-4.25, 0, 5.0], () => shelf(b, 1.5, 1.85, 0.36, { cols: 2, rows: 3, gaps: [[0, 1], [1, 2]], fill: 0.85 }), [0, 90, 0]);
  near(b, () => { ball(b, 0.12, [-13.7, 0, 0.2], 'basket'); basket(b, [-4.6, 0, 3.75], [0.4, 0.34, 0.4]); }, 14);
}

function hotDesks(b: Build): void {
  const { x, z0, z1, w } = BENCH, L = z1 - z0, H = 0.76, top = b.tuv('oak_veneer_01', { tint: '#d8b184' }), k = b.pal('#23262a', 0.4, 0.5);
  b.box(top, [w, 0.035, L], [x, H - 0.0175, (z0 + z1) / 2], { bevel: 0.006, c: 'wood', grain: 2 }); for (let i = 0; i <= 3; i++) { const z = z0 + 0.12 + (i / 3) * (L - 0.24); b.box(k, [w - 0.06, 0.05, 0.05], [x, H - 0.06, z], { bevel: 0.004, c: 'metal' }); for (const g of [-1, 1]) b.box(k, [0.05, H - 0.04, 0.05], [x + g * (w / 2 - 0.05), (H - 0.04) / 2, z], { bevel: 0.004, c: 'metal' }); }
  led(b, [[x - w / 2 + 0.06, H - 0.045, z0 + 0.1], [x - w / 2 + 0.06, H - 0.045, z1 - 0.1]], '#ffb347', 0.8, false); led(b, [[x + w / 2 - 0.06, H - 0.045, z0 + 0.1], [x + w / 2 - 0.06, H - 0.045, z1 - 0.1]], '#ffb347', 0.8, false); for (let i = 0; i < 4; i++) glow(b, [x, 0.45, z0 + 0.5 + i * 1.1], 0.14, '#ffb347', 3);
  b.opening([x, 0.35, z1], [w - 0.2, 0.62]); for (const [i, z] of [3.0, 4.2, 5.5].entries()) for (const g of [-1, 1]) if (g > 0 || i !== 0) b.at([x + g * (w / 2 + 0.32), 0, z + g * 0.1], () => chair(b, 'stool'), [0, 40 * i, 0]);
  near(b, () => { for (const [i, z] of [3.1, 4.4, 5.8].entries()) { b.at([x + (i % 2 ? 0.3 : -0.3), H, z], () => { b.box(b.pal('#c5c8ca', 0.3, 0.8), [0.22, 0.014, 0.32], [0, 0.008, 0], { bevel: 0.004 }); }, [0, 8 - i * 9, 0]); mug(b, [x + (i % 2 ? -0.3 : 0.25), H, z + 0.3]); } stack(b, 2, [x + 0.3, H, 3.6]); plant(b, 'succulent', [x - 0.1, H, 5.1], 1.5, '#d8d3c6'); }, 12);
  for (const z of [3.7, 5.5]) { pendant(b, 'cone', [x, CEIL, z], 0.55, 1.1, { color: '#e2a02a', k: 0.01, warm: '#ffc985' }); glow(b, [x, 1.75, z], 0.6, '#ffc985', 6); }
  plant(b, 'monstera', [14.45, 0, 1.4], 1.35, '#d7d1c4'); plant(b, 'palm', [14.4, 0, 8.3], 1.35, '#3a3d42'); beanbag(b, [14.3, 0, 0.1], '#5f7d8a', -110);
  on(b, 's', [7.55, 0, Z.server + 0.07], () => { shelf(b, 1.9, 1.35, 0.34, { cols: 3, rows: 3, fill: 0.9, back: true }); near(b, () => { quad(b, [-0.6, 1.35, 0.17], 20); quad(b, [0.2, 1.35, 0.17], -30, '#2b9fd9'); plant(b, 'trailing', [0.75, 1.35, 0.17], 1); }, 12); }); plant(b, 'ficus', [12.45, 0, -3.45], 1.2, '#b7654a');
}

/** In the middle of the desks: a big table with drones in pieces, a rolling whiteboard, and the ladder of whoever took the tiles out. */
function workshop(b: Build): void {
  b.at([4.7, 0, 5.8], () => {
    const top = walnut(b), k = b.pal('#23262a', 0.4, 0.5), H = 0.92; b.box(top, [2.5, 0.05, 1.25], [0, H - 0.025, 0], { bevel: 0.006, c: 'wood', grain: 0 }); for (const gx of [-1, 1]) for (const gz of [-1, 1]) b.box(k, [0.06, H - 0.05, 0.06], [gx * 1.17, (H - 0.05) / 2, gz * 0.54], { bevel: 0.005, c: 'metal' }); for (const gz of [-1, 1]) b.box(k, [2.3, 0.06, 0.04], [0, H - 0.09, gz * 0.54], { bevel: 0.004, c: 'metal' }); b.opening([0, 0.42, 0], [2.2, 0.78]);
    near(b, () => { quad(b, [-0.75, H, 0.1], 25); quad(b, [-0.2, H, -0.25], -35, '#2b9fd9'); quad(b, [0.35, H, 0.28], 70, '#3dbb6a'); transmitter(b, [0.0, H, 0.32], 20); goggles(b, [-0.95, H, -0.35], 30); for (let i = 0; i < 5; i++) lipo(b, [0.62 + i * 0.05, H, -0.35], 0, i % 2 ? '#c9a227' : '#2f8f5a'); tableLamp(b, [1.05, H, 0.3], 1.3, 'desk'); papers(b, [0.35, H + 0.001, -0.3], 3); keyboard(b, [-0.55, H, 0.42], 5); mouse(b, [-0.25, H, 0.45]); }, 14); glow(b, [0.9, 1.35, 0.35], 0.35, '#ffdcae', 4); glow(b, [0, 2.2, 0], 0.4, '#ffe9cd', 6);
    for (const [x, z, y] of [[-0.8, 1.0, 0], [0.5, 1.05, 30], [-0.3, -1.0, 80]] as P3[]) b.at([x, 0, z], () => chair(b, 'bar'), [0, y, 0]);
    b.at([0.9, 0, 1.55], () => { b.at([0, 0, 0.02], () => whiteboard(b, 1.4, 0.82, [0, 1.42, 0])); b.at([0, 0, -0.02], () => b.box(b.pal('#e6e7e4', 0.3), [1.42, 0.84, 0.012], [0, 1.42, 0], { c: 'plastic' })); for (const g of [-1, 1]) { b.box(steel(b), [0.03, 1.85, 0.03], [g * 0.73, 0.95, 0], { bevel: 0.004, c: 'metal' }); b.box(steel(b), [0.03, 0.03, 0.5], [g * 0.73, 0.06, 0], { bevel: 0.004 }); for (const z of [-0.22, 0.22]) b.cyl(black(b), 0.03, 0.02, [g * 0.73, 0.03, z], { rot: [0, 0, 90], seg: 12 }); } }, [0, 188, 0]);
  });
  const [hx, hz] = holeAt(OPEN_TILES, 1); b.at([hx - 0.1, 0, hz + 1.15], () => ladder(b, 2.5, [0, 0, 0], 12), [0, 180, 0]); near(b, () => { for (let i = 0; i < 3; i++) b.box(b.pal('#dcdad2', 0.85), [0.58, 0.58, 0.015], [hx + 0.55, 0.3, hz + 1.12 + i * 0.03], { rot: [-10 - i * 2, 0, 0], bevel: 0.002 }); }, 14);
}

function terraceThings(b: Build): void {
  const conc = b.tex('concrete_wall_008', { tint: '#c9c6be' }), dark = b.pal('#24272b', 0.45, 0.4); b.shadow(false, () => {
    for (const [i, x] of [-10.4, -4.2, 2.0, 8.2].entries()) { b.box(conc, [1.8, 0.45, 0.42], [x, 0.225, Z.rail - 0.42], { bevel: 0.012, c: 'concrete' }); for (let k = 0; k < 3; k++) plant(b, (['palm', 'snake', 'ficus'] as const)[(i + k) % 3]!, [x - 0.55 + k * 0.55, 0.3, Z.rail - 0.42], 0.85, '#6f6a60'); }
    b.at([-13.2, 0, 11.0], () => { b.cyl(dark, 0.34, 0.025, [0, 0.72, 0], { seg: 30, c: 'metal', bevel: 0.006 }); b.cyl(dark, 0.025, 0.7, [0, 0.36, 0], { seg: 12, c: 'metal' }); b.cyl(dark, 0.22, 0.02, [0, 0.01, 0], { seg: 24 }); for (const [x, z, y] of [[-0.62, 0.1, 90], [0.6, -0.15, -70]] as P3[]) b.at([x, 0, z], () => chair(b, 'shell', '#e2a02a'), [0, y, 0]); });
    for (const x of [3.9, 5.3]) b.at([x, 0, 10.0], () => { b.box(cotton(b, '#4c6470'), [0.62, 0.09, 1.25], [0, 0.32, 0.1], { bevel: 0.03, c: 'fabric' }); b.box(cotton(b, '#4c6470'), [0.62, 0.09, 0.72], [0, 0.56, -0.72], { rot: [38, 0, 0], bevel: 0.03, c: 'fabric' }); for (const g of [-1, 1]) b.box(oak(b, '#a9805a'), [0.05, 0.27, 1.3], [g * 0.3, 0.135, 0.05], { bevel: 0.006, c: 'wood' }); }, [0, 8 - x * 2, 0]);
    // bulbs on a wire between the front and the posts at the balustrade
    const P: P3[] = []; for (let i = 0; i <= 10; i++) P.push([X.w + 0.8 + i * 2.84, i % 2 ? 2.75 : 3.3, i % 2 ? Z.rail - 0.1 : Z.s + 0.32]); for (let i = 1; i <= 9; i += 2) b.cyl(dark, 0.022, 2.8, [P[i]![0], 1.4, Z.rail - 0.1], { seg: 10, c: 'metal' });
    const lamp = b.pal('#ffffff', 0.3, 0, { color: '#ffc27a', k: 11 }); for (let i = 0; i < 10; i++) { const a = P[i]!, c = P[i + 1]!, at = (t: number): P3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - 0.5 * 4 * t * (1 - t) * 0.5, a[2] + (c[2] - a[2]) * t]; b.tube(black(b), Array.from({ length: 9 }, (_, k) => at(k / 8)), 0.005, { seg: 5 }); for (const t of [0.17, 0.39, 0.61, 0.83]) { const p = at(t); b.sphere(lamp, 0.028, [p[0], p[1] - 0.05, p[2]], { seg: 10 }); } glow(b, [(a[0] + c[0]) / 2, 2.3, 10.7], 0.3, '#ffc27a', 5); }
  });
}

export const ZONES = {
  lobby: { at: [-12, 0, -7.3], far: 45, build: lobby }, print: { at: [-6.5, 0, -7.3], far: 30, build: print }, corridor: { at: [1, 0, -8], far: 40, build: corridor }, box: { at: [BOX_MID.x, 0, BOX_MID.z], far: 60, build: glassBox },
  server: { at: [10.5, 0, -6.4], far: 40, build: server }, lounge: { at: [-9.5, 0, 1.5], far: 60, build: lounge }, desks: { at: [13.3, 0, 3], far: 60, build: hotDesks }, workshop: { at: [4.7, 0, 5.8], far: 60, build: workshop }, terrace: { at: [0, 0, 10.6], far: 60, build: terraceThings },
} as const satisfies Record<string, { at: P3; far: number; build: (b: Build) => void }>;
export type ZoneId = keyof typeof ZONES;
