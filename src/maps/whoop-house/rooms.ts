// What stands in the rooms. Everything is written in house coordinates (see plan.ts); on() gives the frame of a wall. Small things are only
// drawn from close by: from the next room nobody can tell a mug from none.
import type { Build, P3 } from '../../world/prefabs/urban/lib/build';
import { armchairOf, coffeeOf } from '../../world/prefabs/indoor/lib/classics';
import { cotton } from '../../world/prefabs/indoor/lib/cloth';
import { basket, bed, beanbag, cabinet, chair, fabric, nightstand, officeChair, shelf, sofa, table, tvStand, wardrobe } from '../../world/prefabs/indoor/lib/furniture';
import { curtain, radiator } from '../../world/prefabs/indoor/lib/room';
import {
  ball, black, blocks, books, bottle, bowl, cardboard, clock, floorLamp, frame, goggles, lipo, mug, oak, pendant, plant, rug, stack, tableLamp, toyCar, transmitter, vase, walnut, wallPoster, whoop,
} from '../../world/prefabs/indoor/lib/small';
import { bath, bathMat, counter, front, fridge, mirror, showerScreen, toilet, towelRail, wallUnits, washer, washstand } from '../../world/prefabs/indoor/lib/wet';
import { led, metalShelf, neon, pegboard, quad, workbench } from '../../world/prefabs/indoor/lib/work';
import { pilotDesk } from '../../world/prefabs/indoor/sets';
import { stone } from '../../world/prefabs/urban/lib/stone';
import { GAP, LAMPS, LAWN, LOW, TOP, UP, X, Z } from './plan';
import { on } from './shell';

const near = (b: Build, fn: () => void, far = 9): void => b.lod(0, far, fn);
/** Lamp light for the bake. Next to daylight a real bulb would not show, so the numbers belong to a photographer with a flash. */
const glow = (b: Build, pos: P3, k: number, color = '#ffd9ae', range = 7): void => b.light({ type: 'point', pos, color, intensity: 60 * k, range, bake: true });
/** Where the sun never gets, or where nobody would miss the shadow: saves drawing it again for every shadow map. */
const quiet = (b: Build, fn: () => void): void => b.shadow(false, fn);
/** Painted take-off spot. */
export function pad(b: Build, pos: P3, r: number): void {
  b.at(pos, () => { b.cyl(b.pal('#22252a', 0.8), r, 0.012, [0, 0.006, 0], { seg: 40, c: 'rubber' }); b.shadow(false, () => b.plane(b.art('wh-pad', 256, 256, (g, w) => {
    g.fillStyle = '#22252a'; g.fillRect(0, 0, w, w); g.lineWidth = 14; g.strokeStyle = '#ff7a2f'; g.beginPath(); g.arc(w / 2, w / 2, w * 0.4, 0, 7); g.stroke(); g.fillStyle = '#f4efe4'; g.font = '700 120px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', w / 2, w / 2 + 6);
  }), r * 1.4, r * 1.4, [0, 0.0128, 0], [-90, 0, 0])); });
}

function living(b: Build): void {
  rug(b, 3.0, 2.1, [-3.95, 0, 1.75], 'kilim', 90);
  quiet(b, () => { on(b, 'e', X.w, 1.75, () => { tvStand(b, 1.75, { on: true }); near(b, () => frame(b, 1.5, 1.0, [0, 2.75, 0], 2, oak(b)), 14); });
  on(b, 'e', X.w, 3.75, () => { frame(b, 0.5, 0.7, [0, 1.9, 0], 1, oak(b)); frame(b, 0.5, 0.7, [0, 2.75, 0], 0, oak(b)); }); on(b, 'e', X.w, 0.1, () => frame(b, 0.6, 0.85, [0, 2.3, 0], 3, black(b))); });
  on(b, 'w', -1.62, 1.75, () => sofa(b, 3, fabric(b, 'grey'), { throw: false }));
  b.at([-3.95, 0, 1.75], () => { const y = coffeeOf(b, 'walnut'); near(b, () => { bowl(b, [0.28, y, 0.04], 0.12); stack(b, 3, [-0.22, y, -0.02]); mug(b, [0.05, y, 0.17]); mug(b, [0.02, y, -0.16]); lipo(b, [-0.42, y, 0.14], 30); lipo(b, [-0.4, y, 0.08], 12, '#2f8f5a'); }); }, [0, 90, 0]);
  b.at([-4.75, 0, 3.45], () => armchairOf(b, 'lounge', 'teal'), [0, 158, 0]); b.at([-3.15, 0, 3.6], () => armchairOf(b, 'lounge', 'denim'), [0, 196, 0]);
  quiet(b, () => on(b, 's', Z.mid + 0.06, -3.42, () => { shelf(b, 1.6, 2.0, 0.3, { cols: 4, rows: 5, gaps: [[1, 2], [3, 3]], fill: 0.85 }); near(b, () => { whoop(b, [-0.5, 2.0, 0.15], 30); vase(b, [0.45, 2.0, 0.14], 0.28); }); }));
  floorLamp(b, [-6.12, 0, 0.45], 0.7); plant(b, 'monstera', [-5.78, 0, 3.72], 1.2, '#d7d1c4'); plant(b, 'snake', [-0.45, 0, 4.02], 1.0, '#b7654a'); plant(b, 'snake', [-0.42, 0, -0.55], 1.1, '#5b6a6c');
  near(b, () => { ball(b, 0.11, [-5.4, 0, 0.35], 'football'); blocks(b, [-2.9, 0.012, 0.75], 12); toyCar(b, [-3.3, 0.012, 2.6], 40, '#d23a2b'); toyCar(b, [-4.9, 0.012, 1.1], -70, '#2b6fb5'); basket(b, [-6.15, 0, -0.1], [0.42, 0.34, 0.5]); });
  // Linen from the ceiling to the floor on both sides of the big window
  on(b, 'n', Z.s, 0, () => { const s = cotton(b, '#dcd3c0'), m = b.pal('#2b2d2f', 0.4, 0.4); b.cyl(m, 0.014, 6.3, [3.3, TOP - 0.09, 0.14], { rot: [0, 0, 90], seg: 10 }); curtain(b, s, 6.12, 0.62, 0.02, TOP - 0.1, 0.14); curtain(b, s, 0.4, 0.58, 0.02, TOP - 0.1, 0.14); });
  // Ottoman that serves as start block
  b.at([-1.15, 0, 3.72], () => { b.cushion(fabric(b, 'rust'), [0.6, 0.4, 0.6], [0, 0.23, 0], { puff: 0.03, round: 0.2, n: 8 }); b.cbox('fabric', [0.58, 0.4, 0.58], [0, 0.22, 0]); for (const x of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) b.cyl(oak(b), 0.02, 0.06, [x, 0.03, z], { seg: 10 }); pad(b, [0, 0.43, 0], 0.2); });
  LAMPS.forEach(([x, y, z, r]) => { const k = r / 0.24; b.at([x, TOP, z], () => pendant(b, 'paper', [0, 0, 0], (TOP - y) / k - 0.21, 0.55, { k: 0.01 }), undefined, k); b.ccyl('fabric', r * 0.8, r * 1.3, [x, y, z]); glow(b, [x, y - r - 0.1, z], r * 1.6); });
}

function kitchen(b: Build): void {
  const f = front(b, 'sage'), top = stone(b, '#dedad1', 'quartz');
  quiet(b, () => { on(b, 'w', X.e, 1.4, () => { counter(b, ['drawers', 'dish', 'sink', 'doors', 'oven', 'drawers'], f); });
  on(b, 's', Z.mid + 0.06, 0, () => { b.at([2.62, 0, 0.02], () => fridge(b)); b.at([3.72, 0, 0], () => { counter(b, ['open', 'doors'], f, {}); wallUnits(b, 2, f, 1.47); }); }); });
  // Island on two blocks with a tunnel between them
  b.at([3.5, 0, 1.45], () => { for (const z of [-0.8, 0.8]) b.at([0, 0, z], () => { b.at([0, 0, -0.33], () => cabinet(b, 0.6, 0.87, 0.64, [0, 0, 0], { front: f, body: oak(b), plinth: 0.08, rows: [0.8, 1.2, 1.4], handle: 'bar' }), [0, 90, 0]); }); });
  b.box(top, [0.92, 0.036, 2.46], [3.62, 0.888, 1.45], { bevel: 0.004, c: 'rock' }); b.box(oak(b), [0.62, 0.02, 1.0], [3.5, 0.012, 1.45], { c: 'wood' }); b.opening([3.5, 0.45, 1.45], [0.94, 0.76], [0, 90, 0]);
  near(b, () => { const y = 0.906; bowl(b, [3.7, y, 0.75], 0.16); bottle(b, [3.45, y, 2.3]); mug(b, [3.8, y, 1.9]); mug(b, [3.62, y, 2.1]); b.box(oak(b, '#b98a5a'), [0.3, 0.02, 0.42], [3.55, y + 0.01, 1.45], { bevel: 0.006, rot: [0, 12, 0] }); plant(b, 'succulent', [3.86, y, 2.35], 1.3, '#c8bfae'); transmitter(b, [3.72, y, 1.2], 200); }, 11);
  b.at([4.38, 0, 0.6], () => chair(b, 'bar')); b.at([4.42, 0, 2.35], () => chair(b, 'bar'), [0, 30, 0]);
  for (const z of [0.75, 1.45, 2.15]) { pendant(b, 'cone', [3.62, LOW, z], 0.75, 0.8, { color: '#2f3a34', k: 0.01 }); glow(b, [3.62, 1.62, z], 0.28, '#ffd9ae', 5); }
  b.at([1.62, 0, 3.4], () => { table(b, 1.4, 0.8, 0.74, 'oak'); near(b, () => { vase(b, [0.05, 0.74, 0.02], 0.24); bowl(b, [0.4, 0.74, -0.12], 0.13); mug(b, [-0.42, 0.74, 0.18]); stack(b, 2, [-0.4, 0.74, -0.15]); }, 11); [[-0.36, 0.66, 178, '#e4e0d6'], [0.38, 0.72, 194, '#c98a4c'], [-0.36, -0.68, 4, '#7e8c76'], [0.4, -0.82, -24, '#e4e0d6']].forEach(([x, z, yaw, c]) => b.at([x as number, 0, z as number], () => chair(b, 'shell', c as string), [0, yaw as number, 0])); });
  pendant(b, 'globe', [1.62, LOW, 3.4], 0.72, 0.7, { k: 0.01 }); glow(b, [1.62, 1.6, 3.4], 0.35);
  plant(b, 'snake', [6.18, 0, 4.12], 1.25, '#d7d1c4'); on(b, 'n', Z.s, 3.18, () => near(b, () => { clock(b, 0.16, [0, 1.95, 0]); frame(b, 0.4, 0.5, [0, 1.4, 0], 1, oak(b)); }));
  near(b, () => { b.at([0.42, 0, -0.6], () => { basket(b, [0, 0, 0], [0.4, 0.3, 0.4]); ball(b, 0.12, [0.02, 0.24, 0.02], 'basket'); }); bathMat(b, 1.1, 0.5, [5.55, 0, 1.2], '#c9b48e'); });
}
/** Open shelf between kitchen and living room. Three cells are empty on purpose. */
function divider(b: Build): void {
  const [a0, a1] = GAP.divider.a; b.at([-0.17, 0, (a0 + a1) / 2], () => { shelf(b, a1 - a0 - 0.02, 2.0, 0.34, { cols: 3, rows: 4, gaps: [[1, 2], [0, 1], [2, 3]], fill: 0.9 }); }, [0, 90, 0]);
}

function hall(b: Build): void {
  on(b, 'n', Z.mid - 0.06, 0.05, () => { cabinet(b, 1.1, 0.82, 0.36, [0, 0.1, 0], { front: walnut(b), body: walnut(b), cols: 2, rows: [1], handle: 'knob' }); for (const x of [-0.48, 0.48]) b.cyl(black(b), 0.012, 0.1, [x, 0.05, 0.18], { seg: 8 }); mirror(b, 0.75, 0.75, [0, 1.5, 0], true); near(b, () => { bowl(b, [0.3, 0.92, 0.18], 0.1, false); tableLamp(b, [-0.36, 0.92, 0.18], 0.8, 'mushroom'); books(b, 0.2, 0.24, 0.17, [0.0, 0.92, 0.08], 1); }); });
  glow(b, [-0.3, 1.35, -1.6], 0.35); rug(b, 2.6, 0.75, [0.2, 0, -2.25], 'stripes'); near(b, () => bathMat(b, 0.8, 0.5, [2.25, 0, -4.05], '#6b6259'));
  near(b, () => { cardboard(b, [0.42, 0.3, 0.34], [-0.55, 0, -4.1], 8, { label: 1 }); for (const [x, z, c] of [[1.4, -4.2, '#2b3038'], [1.55, -4.18, '#2b3038'], [1.15, -4.2, '#c0432f'], [1.0, -4.22, '#c0432f']] as [number, number, string][]) b.cushion(b.pal(c, 0.7), [0.1, 0.09, 0.28], [x, 0.045, z], { puff: 0.1, round: 0.45, n: 5 }); basket(b, [0.35, 0, -4.15], [0.5, 0.4, 0.4]); });
  on(b, 'e', X.den + 0.06, -3.6, () => near(b, () => { for (const [x, y, k] of [[0.3, 1.45, 0], [-0.15, 1.6, 2]] as [number, number, number][]) frame(b, 0.34, 0.44, [x, y, 0], k); }));
  pendant(b, 'globe', [0.3, LOW, -2.25], 0.3, 0.9, { k: 0.01 }); glow(b, [0.3, 2.1, -2.25], 0.7, '#ffe2c0');
}

function den(b: Build): void {
  quiet(b, () => on(b, 's', Z.n, -4.9, () => { pilotDesk(b, 1, '#7a4dff'); near(b, () => { wallPoster(b, 0.46, [-1.2, 1.62, 0], 0); wallPoster(b, 0.46, [1.25, 1.62, 0], 3); }); b.box(oak(b), [1.3, 0.028, 0.2], [0, 1.72, 0.1], { bevel: 0.004, c: 'wood' }); near(b, () => { quad(b, [-0.4, 1.734, 0.1], 30); quad(b, [0.02, 1.734, 0.1], -20, '#2b9fd9'); whoop(b, [0.42, 1.734, 0.1], 10, '#3dbb6a'); }); }));
  officeChair(b, 205, [-4.75, 0, -3.3]); rug(b, 1.6, 1.6, [-4.75, 0, -2.45], 'round', 0, '#6b7178'); beanbag(b, [-3.6, 0, -4.0], '#c96a4a', -140);
  on(b, 'e', X.w, -1.62, () => { shelf(b, 0.9, 1.5, 0.32, { cols: 2, rows: 4, gaps: [[1, 2]], fill: 0.8, s: b.pal('#d9d6cd', 0.45) }); near(b, () => { quad(b, [-0.18, 1.5, 0.16], 25, '#3dbb6a'); goggles(b, [0.22, 1.5, 0.14], 10); }); });
  on(b, 'e', X.w, -3.35, () => radiator(b, [0, 0, 0.02], 1.0, 0.55)); on(b, 'w', X.den - 0.06, -3.6, () => neon(b, [0, 1.72, 0], 'drone', 0.8, '#ff3d9a', 1));
  led(b, [[X.w + 0.03, LOW - 0.05, Z.mid - 0.1], [X.w + 0.03, LOW - 0.05, Z.n + 0.03], [X.den - 0.1, LOW - 0.05, Z.n + 0.03], [X.den - 0.1, LOW - 0.05, Z.mid - 0.1]], '#7a4dff', 1, false);
  glow(b, [-4.8, 2.3, -4.1], 0.5, '#8f6bff', 5); glow(b, [-3.4, 1.7, -3.5], 0.3, '#ff6fb4', 4); glow(b, [-4.9, 1.2, -3.6], 0.3, '#a9c8ff', 4);
}
function workshop(b: Build): void { quiet(b, () => {
  on(b, 's', Z.n, 4.35, () => { workbench(b, 2.0, { lamp: 0.8 }); pegboard(b, 1.7, 0.85, [0, 1.45, 0]); }); on(b, 'w', X.e, -3.75, () => metalShelf(b, 1.2, 2.0, 0.42));
  on(b, 'w', X.e, -1.6, () => { washer(b); near(b, () => { cardboard(b, [0.36, 0.26, 0.3], [0.02, 0.86, 0.28], -8, { label: 2 }); }); }); on(b, 'e', X.east + 0.06, -1.42, () => { cardboard(b, [0.5, 0.42, 0.42], [0, 0, 0.26], 5, { label: 0 }); cardboard(b, [0.4, 0.3, 0.36], [0.02, 0.42, 0.25], -12, { label: 1 }); });
  pendant(b, 'panel', [4.7, LOW, -2.7], 0, 0.8, { k: 0.01 }); glow(b, [4.7, 2.2, -2.7], 1.2, '#fff1dc');
}); }

function kids(b: Build): void { quiet(b, () => b.at([0, UP, 0], () => {
  on(b, 'e', X.w, -3.9, () => bed(b, 0.95, 1.95, { cover: '#c96a4a' })); on(b, 's', Z.n, -3.72, () => wardrobe(b, 1.1, 1.95));
  rug(b, 1.9, 1.3, [-4.7, 0, -2.2], 'stripes', 6); near(b, () => { blocks(b, [-5.9, 0, -2.5], 14); toyCar(b, [-4.0, 0.012, -1.6], 30, '#d23a2b'); toyCar(b, [-5.4, 0.012, -1.5], -60, '#2b6fb5'); ball(b, 0.14, [-3.35, 0, -1.4], 'beach'); });
  on(b, 'n', Z.mid - 0.06, -5.95, () => shelf(b, 0.8, 0.52, 0.3, { cols: 2, rows: 1, fill: 1 })); on(b, 's', Z.n, -5.4, () => near(b, () => { wallPoster(b, 0.5, [0, 1.5, 0], 1); wallPoster(b, 0.4, [0.62, 1.42, 0], 2); })); beanbag(b, [-6.0, 0, -1.75], '#7d8fb0', 60);
  pendant(b, 'paper', [-4.7, TOP - UP, -2.7], 0.3, 0.6, { k: 0.01 }); glow(b, [-4.7, 1.7, -2.7], 0.5);
})); }
function gallery(b: Build): void { quiet(b, () => b.at([0, UP, 0], () => {
  b.at([-2.02, 0, -1.6], () => armchairOf(b, 'lounge', 'denim'), [0, -62, 0]); b.at([-2.62, 0, -3.25], () => { table(b, 0.44, 0.44, 0.5, 'round'); near(b, () => { tableLamp(b, [0.02, 0.5, 0], 0.9, 'shade'); mug(b, [0.12, 0.5, 0.12]); }); }); glow(b, [-2.4, 0.95, -3.1], 0.45);
  rug(b, 2.4, 1.1, [-0.7, 0, -2.2], 'plain', 0, '#b8705a'); on(b, 'n', Z.mid - 0.06, 0.5, () => { near(b, () => frame(b, 0.5, 0.7, [0, 1.55, 0], 1, oak(b))); plant(b, 'monstera', [-0.02, 0, 0.5], 0.8, '#c9c4b8'); });
  on(b, 'w', X.east - 0.06, -3.9, () => near(b, () => frame(b, 0.6, 0.8, [0, 1.6, 0], 2)));
})); }
function bathroom(b: Build): void { quiet(b, () => b.at([0, UP, 0], () => {
  on(b, 's', Z.n, 5.42, () => { bath(b, 1.7); showerScreen(b, 0.8, 1.4, [-0.82, 0.58, 0.72]); near(b, () => { bottle(b, [0.6, 0.58, 0.09], 'spray'); bottle(b, [0.72, 0.58, 0.09], 'spray'); }); });
  on(b, 's', Z.n, 3.6, () => { washstand(b, 0.9, oak(b)); mirror(b, 0.75, 0.75, [0, 1.58, 0], true, 0.8); }); on(b, 'w', X.e, -2.75, () => toilet(b)); on(b, 'w', X.e, -1.62, () => towelRail(b, [0, 0.55, 0]));
  bathMat(b, 0.8, 0.55, [5.2, 0, -3.35]); plant(b, 'snake', [3.12, 0, -1.35], 0.9, '#e8e4da'); pendant(b, 'globe', [4.6, TOP - UP, -2.6], 0.12, 0.8, { k: 0.01 }); glow(b, [4.6, 2.0, -2.6], 0.55, '#ffeeda'); glow(b, [3.6, 1.7, -4.0], 0.2, '#ffeeda', 4);
})); }
function bedroom(b: Build): void { b.at([0, UP, 0], () => {
  on(b, 'w', X.e, 1.7, () => { bed(b, 1.6, 2.0, { cover: '#b8714c' }); for (const g of [-1, 1]) b.at([g * 1.12, 0, 0.01], () => { nightstand(b); near(b, () => { if (g > 0) tableLamp(b, [0, 0.54, 0.18], 0.9, 'shade'); else stack(b, 3, [0, 0.54, 0.2]); }); }); near(b, () => frame(b, 1.2, 0.7, [0, 1.65, 0], 2, oak(b)), 11); });
  rug(b, 2.6, 1.7, [4.6, 0, 1.7], 'plain', 90, '#d6cbb9'); on(b, 's', Z.mid + 0.06, 3.02, () => wardrobe(b, 1.7, 2.1));
  on(b, 'w', X.e, -0.35, () => { cabinet(b, 0.9, 0.68, 0.42, [0, 0.12, 0], { front: walnut(b), body: walnut(b), rows: [1, 1, 1], handle: 'knob' }); near(b, () => { plant(b, 'trailing', [0.25, 0.8, 0.2], 1.1, '#c8bfae'); books(b, 0.3, 0.26, 0.18, [-0.2, 0.8, 0.1], 1); }); });
  b.at([0.75, 0, 3.75], () => armchairOf(b, 'lounge', 'grey'), [0, 140, 0]); plant(b, 'monstera', [5.93, 0, 3.85], 0.95, '#d7d1c4');
  on(b, 'n', Z.s, 0, () => { const s = cotton(b, '#8b9ca3'), m = b.pal('#2b2d2f', 0.4, 0.4); for (const [x0, x1] of [[1.0, 3.45], [3.8, 6.05]] as [number, number][]) b.cyl(m, 0.011, x1 - x0, [-(x0 + x1) / 2, 2.3, 0.13], { rot: [0, 0, 90], seg: 10 }); for (const [x, w] of [[1.1, 0.4], [3.3, 0.36], [3.95, 0.4], [5.95, 0.4]] as [number, number][]) curtain(b, s, -x, w, 0.02, 2.285, 0.13); });
  pendant(b, 'ring', [3.4, TOP - UP, 1.7], 0.55, 0.6, { k: 0.01 }); glow(b, [3.4, 1.9, 1.7], 0.5); near(b, () => { ball(b, 0.11, [2.2, 0, 0.55], 'football'); basket(b, [0.35, 0, -0.55], [0.44, 0.5, 0.44]); });
  // Low shelf under the inner window, with a rug and a chair to look down into the living room
  on(b, 'e', X.mid + 0.06, 2, () => { shelf(b, 1.9, 0.62, 0.3, { cols: 4, rows: 2, fill: 0.8 }); near(b, () => { stack(b, 2, [0.62, 0.62, 0.15]); vase(b, [-0.72, 0.62, 0.15], 0.22); }); }); rug(b, 1.7, 1.7, [1.6, 0, 2.5], 'round', 0, '#c9a26a');
}); }
function terrace(b: Build): void {
  const y = -0.02; b.at([0.95, y, 5.45], () => armchairOf(b, 'lounge', 'grey'), [0, 22, 0]); b.at([2.65, y, 5.45], () => armchairOf(b, 'lounge', 'grey'), [0, -26, 0]); b.at([1.8, y, 5.65], () => { table(b, 0.6, 0.6, 0.42, 'round'); near(b, () => { mug(b, [0.1, 0.42, 0.05]); mug(b, [-0.12, 0.42, -0.08]); goggles(b, [0.02, 0.42, -0.14], 30); }, 12); });
  for (const [x, z, k, c] of [[-5.95, 7.7, 'monstera', '#5b6a6c'], [6.35, 7.7, 'snake', '#b7654a'], [6.4, 5.2, 'snake', '#d7d1c4'], [-0.42, 7.75, 'snake', '#c9c4b8']] as [number, number, 'monstera' | 'snake', string][]) plant(b, k, [x, y, z], 1.4, c);
  b.at([-0.15, y, 5.2], () => { cardboard(b, [0.5, 0.4, 0.4], [0, 0, 0], 12, { open: true }); }); near(b, () => { ball(b, 0.11, [-1.6, LAWN + 0.0, 10.2], 'football'); }, 25);
}
export type RoomId = 'living' | 'kitchen' | 'divider' | 'hall' | 'den' | 'workshop' | 'kids' | 'gallery' | 'bathroom' | 'bedroom' | 'terrace';
/** Pivot of each room and the distance from it at which the furniture is not drawn any more: walls hide it long before. */
export const ROOMS: Record<RoomId, { at: P3; far: number; build: (b: Build) => void }> = {
  living: { at: [-3.2, 1, 1.8], far: 1e9, build: living }, kitchen: { at: [3.2, 1, 1.8], far: 22, build: kitchen }, divider: { at: [0, 1, 3.4], far: 22, build: divider }, hall: { at: [0, 1, -2.7], far: 13, build: hall },
  den: { at: [-4.8, 1, -2.7], far: 9.5, build: den }, workshop: { at: [4.7, 1, -2.7], far: 8.5, build: workshop }, kids: { at: [-4.8, 4, -2.7], far: 10.5, build: kids }, gallery: { at: [0, 4, -2.7], far: 13, build: gallery },
  bathroom: { at: [4.7, 4, -2.7], far: 8, build: bathroom }, bedroom: { at: [3.2, 4, 1.8], far: 16, build: bedroom }, terrace: { at: [0, 0, 6.5], far: 1e9, build: terrace },
};
