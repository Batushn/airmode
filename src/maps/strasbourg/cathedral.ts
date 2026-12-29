// Cathédrale Notre-Dame de Strasbourg. Dimensions and sources: plan.ts. Origin on the parvis in the middle of the west face, +x runs along the axis to the
// apse, +z is south. sx_front is the west massif up to the platform at 66 m, sx_spire the octagon, the four stair turrets and the openwork spire up to the cross
// at 142 m (origin on the platform in the middle of the octagon), sx_church the nave, the transept, the crossing tower and the apse.
import type { PrefabParams } from '../../core/types';
import type { Build, P2, P3, Surf } from '../../world/prefabs/urban/lib/build';
import { def } from '../../world/prefabs/urban/lib/def';
import { castLods, pieces } from './pieces';

const TAU = Math.PI * 2;
/** West massif: 51.5 m wide, platform at 66 m. Façade frame: X across (north negative), Y up, Z out of the wall towards the west. */
export const FRONT = { half: 25.75, wall: -2, depth: 18, platform: 66 } as const;
/** Middle of the octagon on the north tower, in the frame of the cathedral. */
export const OCTAGON: P3 = [9.2, 66, -16.9];
export const SPIRE = { flat: 5.8, height: 34, top: 76 } as const;

/** Vosges sandstone, pink-red but greyed by weather and soot. Four tints of the same stone: walls, members, mouldings and the darker repairs. */
const TINTS = ['#ccbccc', '#b8a6b4', '#d2c4cc', '#c0aeb6'];
function stone(b: Build, k = 1): Surf { return b.tex('red_sandstone_wall', { tint: TINTS[(k - 1) % TINTS.length]!, scale: 1.6 }); }
/** How much a face turns into the depth of the work: the back of the rods, the jambs, the inside of the openwork. 0 out in the light, 1 deep inside. */
type Inward = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number;
function weather(b: Build, top: number, inward: Inward = () => 0): void {
  // Rain streaks run down from every ledge, soot sits low and in the depths, the stone is paler where the sun bleaches it; block by block the colour changes
  b.grime = (x, y, z, nx, ny, nz) => {
    const s = 0.5 + 0.5 * Math.sin(x * 2.3 + z * 1.7) * Math.sin(x * 0.61 - z * 0.83 + y * 0.05), h = Math.sin(Math.floor(y / 0.62) * 12.9898 + Math.floor((x + z) / 1.1) * 78.233) * 43758.5453;
    return (0.68 + 0.34 * s) * (0.9 + 0.18 * (h - Math.floor(h))) * (1 - 0.28 * Math.exp(-y / 3)) * (ny > 0.6 ? 1.06 : ny < -0.4 ? 0.62 : 1) * (1 - 0.4 * Math.min(1, inward(x, y, z, nx, ny, nz))) * (y > top - 8 ? 1.03 : 1);
  };
  b.wear = (x, y, z) => { const m = 0.5 + 0.5 * Math.sin(x * 1.3 + z * 0.9 + y * 0.21) * Math.sin(x * 0.4 - y * 0.33); return [Math.min(1, 0.4 * Math.exp(-y / 2) + 0.45 * m), 0.25 * m]; };
}
/** Two-centred pointed arch: from the left foot up the jamb, over the apex, down to the right foot. */
export function arch(hw: number, spring: number, rise: number, n = 7, feet = true): P2[] {
  const R = (hw * hw + rise * rise) / (2 * hw), c = R - hw, end = Math.acos(-c / R), out: P2[] = feet ? [[-hw, 0]] : [];
  for (let i = 0; i <= n; i++) { const a = Math.PI - (Math.PI - end) * (i / n); out.push([c + R * Math.cos(a), spring + R * Math.sin(a)]); }
  for (let i = n - 1; i >= 0; i--) { const a = Math.PI - (Math.PI - end) * (i / n); out.push([-(c + R * Math.cos(a)), spring + R * Math.sin(a)]); }
  if (feet) out.push([hw, 0]);
  return out;
}
const at3 = (pts: P2[], z: number, dx = 0, dy = 0): P3[] => pts.map(([x, y]) => [x + dx, y + dy, z]);
/** Standing figure on a corbel with a canopy, about life size. */
function figure(b: Build, s: Surf, x: number, y: number, z: number, k = 1): void {
  b.lathe(s, [[0, 0], [0.24 * k, 0], [0.27 * k, 0.25 * k], [0.21 * k, 0.9 * k], [0.19 * k, 1.35 * k], [0.13 * k, 1.5 * k], [0, 1.52 * k]], [x, y, z], { seg: 6 });
  b.sphere(s, 0.12 * k, [x, y + 1.64 * k, z + 0.02], { seg: 5 });
  b.box(s, [0.6 * k, 0.16, 0.5 * k], [x, y - 0.08, z], { bevel: 0.03 });
  b.box(s, [0.62 * k, 0.3 * k, 0.48 * k], [x, y + 2.0 * k, z], { bevel: 0.03 }); b.cyl(s, [0.32 * k, 0.02], 0.55 * k, [x, y + 2.42 * k, z], { seg: 4, rot: [0, 45, 0], caps: 1 });
}
/** Pinnacle: shaft, gablets and a spike with a knob. */
function pinnacle(b: Build, s: Surf, x: number, y: number, z: number, w: number, h: number, fine: boolean): void {
  b.box(s, [w, h * 0.45, w], [x, y + h * 0.225, z], { bevel: 0.04 });
  b.cyl(s, [w * 0.72, 0.03], h * 0.55, [x, y + h * 0.725, z], { seg: 4, rot: [0, 45, 0], caps: 1 });
  if (fine) { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; b.extrude(s, [[-w / 2, 0], [w / 2, 0], [0, w * 0.6]], 0.08, [x + Math.sin(a) * w * 0.5, y + h * 0.45, z + Math.cos(a) * w * 0.5], { rot: [0, (a * 180) / Math.PI, 0] }); } b.sphere(s, w * 0.14, [x, y + h + 0.05, z], { seg: 5 }); }
}
/** Gable over an opening: an open triangle with crockets and a finial, the mark of the Strasbourg front. */
function gable(b: Build, s: Surf, x: number, y: number, z: number, hw: number, h: number, fine: boolean): void {
  const t = Math.max(0.35, hw * 0.08), sl = Math.atan2(h, hw), k = t / Math.sin(sl);
  b.extrude(s, [[-hw, 0], [hw, 0], [0, h]], 0.4, [x, y, z], { holes: [[[-hw + k * 1.3, t * 0.8], [hw - k * 1.3, t * 0.8], [0, h - (t * 1.6) / Math.cos(sl)]]] });
  // Tracery inside the gable: a ring with a trefoil and the rods that carry it
  const cy = h * 0.36, r = Math.min(hw * 0.42, h * 0.22);
  b.tube(s, Array.from({ length: 17 }, (_, i): P3 => [x + Math.cos((i / 16) * TAU) * r, y + cy + Math.sin((i / 16) * TAU) * r, z]), 0.09, { seg: 5, closed: true });
  if (fine) for (let j = 0; j < 3; j++) { const a = (j / 3) * TAU + Math.PI / 2; b.tube(s, Array.from({ length: 9 }, (_, i): P3 => { const q = a - Math.PI / 2 + (i / 8) * Math.PI; return [x + Math.cos(a) * r * 0.45 + Math.cos(q) * r * 0.42, y + cy + Math.sin(a) * r * 0.45 + Math.sin(q) * r * 0.42, z]; }), 0.05, { seg: 4 }); }
  for (const g of [-1, 1]) b.tube(s, [[x + g * r * 0.7, y + 0.2, z], [x + g * r * 0.7, y + cy - r * 0.7, z]], 0.07, { seg: 4 });
  if (fine) { const n = Math.max(3, Math.round(Math.hypot(hw, h) / 1.1)); for (const g of [-1, 1]) for (let i = 1; i < n; i++) { const f = i / n; b.box(s, [0.32, 0.22, 0.3], [x + g * hw * (1 - f) + g * 0.12, y + h * f + 0.2, z], { rot: [0, 0, g * -25], skip: 'z' }); } }
  b.box(s, [0.22, 1.5, 0.22], [x, y + h + 0.7, z]); b.box(s, [0.9, 0.2, 0.22], [x, y + h + 0.95, z]); if (fine) b.sphere(s, 0.2, [x, y + h + 1.5, z], { seg: 5 });
}

// ───────── west massif

/** Openings of the front: portals and windows. */
const PORTALS = [{ x: 0, open: 6.4, emb: 12, lintel: 7.6, spring: 9.2, gable: 26.5 }, { x: -16.6, open: 4.2, emb: 8.6, lintel: 5.8, spring: 6.8, gable: 21.5 }, { x: 16.6, open: 4.2, emb: 8.6, lintel: 5.8, spring: 6.8, gable: 21.5 }];
const BUTTRESS = [-23.95, -9.6, 9.6, 23.95];
/** Fields of the harp strings: x0, x1, y0, y1 in the façade frame. The rods stand ROD metres in front of the wall. */
const SCREENS: [number, number, number, number][] = [[11.1, 22.1, 17.6, 42.0], [-22.1, -11.1, 17.6, 42.0], [11.1, 22.1, 46.6, 63.4], [-22.1, -11.1, 46.6, 63.4], [-8.1, 8.1, 46.6, 63.4], [-8.1, 8.1, 17.6, 26.4]];
const ROD = 1.7;
const ROSE = { y: 34.6, r: 7 } as const;

function front(b: Build): void {
  const s = stone(b), s2 = stone(b, 2), dark = b.pal('#1c1d24', 0.25, 0.2), door = b.pal('#3a2b20', 0.6), Wz = FRONT.wall, H = FRONT.platform;
  weather(b, H, (_x, _y, _z, nx, _ny, nz) => Math.max(0, nx) + 0.35 * Math.max(0, -nz));
  b.at([0, 0, 0], () => {
    const build = (lod: 0 | 1 | 2): void => {
      const fine = lod === 0, mid = lod < 2;
      // The wall with its openings: portals, rose, lancets of the towers and of the belfry storey
      const lancets: [number, number, number, number][] = [];
      for (const g of [-1, 1]) { lancets.push([g * 14.2, 29, 2.3, 13], [g * 19.0, 29, 2.3, 13]); lancets.push([g * 13.9, 47.5, 2.4, 13], [g * 19.2, 47.5, 2.4, 13]); }
      for (const u of [-5.4, -1.8, 1.8, 5.4]) lancets.push([u, 47.5, 2.3, 13.2]);
      const holes = [...PORTALS.map((p) => ({ x: p.x, y: 0, w: p.open, h: p.spring + p.open * 0.75 })), ...lancets.map(([x, y, w, h]) => ({ x, y, w, h })), { x: 0, y: ROSE.y - 7.6, w: 15.2, h: 15.2 }];
      b.at([0, 0, Wz], () => {
        // Wall split along the openings, tone by course
        // Behind the harp strings the wall lies in the shade of the screen and of its own glass: darker, so that the lit rods stand out against it
        const xs = [...new Set([-FRONT.half, FRONT.half, ...SCREENS.flatMap((q) => [q[0], q[1]]), ...holes.flatMap((q) => [q.x - q.w / 2, q.x + q.w / 2])])].sort((p, q) => p - q), ys = [...new Set([0, H, 17, 26.8, 42.3, 46.3, 63.8, ...SCREENS.flatMap((q) => [q[2], q[3]]), ...holes.flatMap((q) => [q.y, q.y + q.h])])].sort((p, q) => p - q);
        for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i + 1 < xs.length; i++) { const cx = (xs[i]! + xs[i + 1]!) / 2, cy = (ys[j]! + ys[j + 1]!) / 2; if (holes.some((q) => Math.abs(cx - q.x) < q.w / 2 && cy > q.y && cy < q.y + q.h)) continue; const shade = SCREENS.some(([x0, x1, y0, y1]) => cx > x0 && cx < x1 && cy > y0 && cy < y1) ? 0.5 : 1; b.quad(s, [xs[i]!, ys[j]!, 0], [xs[i + 1]!, ys[j]!, 0], [xs[i + 1]!, ys[j + 1]!, 0], [xs[i]!, ys[j + 1]!, 0], { tone: (0.94 + 0.06 * Math.sin(j * 3.1)) * shade }); }
        // Pointed heads of the lancets, deep reveals and dark glass
        for (const [x, y, w, h] of lancets) {
          const sp = y + h - w * 0.95, ap = arch(w / 2, sp - y, w * 0.95, 6, false).map(([u, v]): P2 => [u, v]);
          b.extrude(s, [[-w / 2, sp - y], ...ap, [w / 2, sp - y], [w / 2, h], [-w / 2, h]].map(([u, v]) => [u + x, v + y] as P2), 0.3, [0, 0, -0.15], { caps: 2 });
          for (const g of [-1, 1]) b.box(s2, [0.3, h, 1.4], [x + g * (w / 2 + 0.0), y + h / 2, -0.7], { skip: g > 0 ? 'X' : 'x' });
          b.box(s2, [w, 0.3, 1.4], [x, y - 0.15, -0.7], { skip: 'y' });
          b.plane(dark, w, h, [x, y + h / 2, -1.3]);
          if (mid) { b.box(s, [0.22, h - w * 0.95, 0.22], [x, y + (h - w * 0.95) / 2, -0.9]); b.tube(s, Array.from({ length: 13 }, (_, i): P3 => [x + Math.cos((i / 12) * TAU) * w * 0.22, sp + w * 0.42 + Math.sin((i / 12) * TAU) * w * 0.22, -0.9]), 0.06, { seg: 4, closed: true }); }
        }
        // Rose: frame, two rings, sixteen spokes with their arches, the hub, the glass behind
        b.at([0, ROSE.y, 0.6], () => {
          const ring = (r: number, t: number, z: number, n = 48): void => b.tube(s, Array.from({ length: n }, (_, i): P3 => [Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r, z]), t, { seg: mid ? 6 : 4, closed: true });
          ring(ROSE.r + 0.15, 0.42, -0.2); ring(ROSE.r - 0.55, 0.16, -0.4); ring(1.7, 0.22, -0.4, 24);
          b.cyl(s2, ROSE.r + 0.3, 1.6, [0, 0, -1.0], { rot: [90, 0, 0], seg: 40, caps: 0 });
          b.cyl(dark, ROSE.r - 0.2, 0.05, [0, 0, -1.5], { rot: [90, 0, 0], seg: 32, caps: 2 }); b.cyl(s, 1.5, 0.3, [0, 0, -0.4], { rot: [90, 0, 0], seg: 16, caps: 2 });
          for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, c = Math.cos(a), sn = Math.sin(a); b.box(s, [0.18, 4.7, 0.3], [c * 4.1, sn * 4.1, -0.4], { rot: [0, 0, (a * 180) / Math.PI - 90] }); if (mid) { const a2 = a + Math.PI / 16; b.tube(s, Array.from({ length: 7 }, (_, k): P3 => { const q = a - 0.12 + ((a2 * 2 - a - (a - 0.12)) * k) / 6, rr = 5.7 + 0.5 * Math.sin((k / 6) * Math.PI); return [Math.cos(q) * rr, Math.sin(q) * rr, -0.4]; }), 0.06, { seg: 4 }); } }
          // Square frame with the spandrels
          for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) b.extrude(s, [[x * 7.6, y * 7.6], [x * 7.6, y * 3.2], ...Array.from({ length: 7 }, (_, i): P2 => { const a = Math.atan2(y * 3.2, x * 7.6) + ((Math.atan2(y * 7.6, x * 3.2) - Math.atan2(y * 3.2, x * 7.6)) * i) / 6; return [Math.cos(a) * (ROSE.r + 0.45), Math.sin(a) * (ROSE.r + 0.45)]; }), [x * 3.2, y * 7.6]], 0.6, [0, 0, -0.5], { caps: 2 });
        });
      });
      // Portals: stepped archivolts with figures in the jambs, tympanum, door, gable
      for (const p of PORTALS) {
        const n = 6, deep = 3.3;
        for (let k = 0; k < n; k++) {
          const f = k / (n - 1), hw = p.emb / 2 + (p.open / 2 - p.emb / 2) * f, z = 1.3 - deep * f, rise = hw * 1.25, spring = p.spring, outer = arch(hw + 0.48, spring, rise + 0.5, lod ? 5 : 9), inner = arch(hw, spring, rise, lod ? 5 : 9);
          b.extrude(k % 2 ? s2 : s, [...outer, ...[...inner].reverse()], deep / n + 0.04, [p.x, 0, Wz + 0.0 + z - deep / n / 2 + 0.6], { caps: 2 });
          if (mid) b.tube(s, at3(arch(hw + 0.24, spring, rise + 0.25, lod ? 5 : 9), Wz + z + 0.62, p.x), 0.14, { seg: 5 });
          if (fine && k > 0 && k < n - 1) for (const g of [-1, 1]) { figure(b, s2, p.x + g * (hw + 0.24), 1.3, Wz + z + 0.75, p.x === 0 ? 1.15 : 1); figure(b, s, p.x + g * (hw + 0.24), spring + 0.3 + (k % 2) * 0.2, Wz + z + 0.75, 0.7); }
        }
        const hw = p.open / 2, rise = hw * 1.25;
        b.extrude(s2, [[-hw, p.lintel], [hw, p.lintel], ...arch(hw, p.spring, rise, 9, false).reverse()].map(([u, v]) => [u + p.x, v] as P2), 0.4, [0, 0, Wz - 2.0 + 0.2], { caps: 2 });
        if (mid) for (const yy of [p.lintel + 0.9, p.lintel + 2.4, p.lintel + 3.9]) b.box(s, [Math.max(0.4, p.open * (1 - (yy - p.lintel) / (p.spring + rise - p.lintel)) - 0.4), 0.9, 0.25], [p.x, yy, Wz - 1.65], { bevel: 0.05 });
        b.box(door, [p.open, p.lintel, 0.2], [p.x, p.lintel / 2, Wz - 2.1], { skip: 'Z' });
        b.box(s, [p.open + 0.2, 0.5, 0.6], [p.x, p.lintel, Wz - 1.8]);
        if (p.x === 0) { b.box(s, [0.7, p.lintel, 0.6], [0, p.lintel / 2, Wz - 1.7]); if (fine) figure(b, s2, 0, 2.6, Wz - 1.1, 1.2); }
        gable(b, s, p.x, p.spring + rise + 0.6, Wz + 3.3, p.emb / 2 + 0.3, p.gable - p.spring - rise - 0.6, fine);
      }
      // Buttresses in three steps with pinnacles, and the harp strings in front of everything
      for (const u of BUTTRESS) {
        const outer = Math.abs(u) > 20, w = outer ? 3.6 : 3.0;
        for (const [y0, y1, front] of [[0, 22, 1.5], [22, 44, 0.7], [44, 63.8, 0]] as const) {
          b.box(s, [w, y1 - y0, front - Wz], [u, (y0 + y1) / 2, (front + Wz) / 2], { skip: 'z' });
          b.box(s2, [w + 0.3, 0.5, 0.5], [u, y1 - 0.25, front + 0.05], { bevel: 0.08 });
          if (y1 < 63) pinnacle(b, s, u, y1, front - 0.6, 1.5, 8.5, fine);
          if (mid) for (const k of [-1, 1]) b.cyl(s, 0.08, y1 - y0 - 0.6, [u + k * w * 0.27, (y0 + y1) / 2, front + 0.45], { seg: 5, caps: 0 });
        }
        b.box(s, [w, 1.4, 2.2], [u, 0.7, 2.4], { bevel: 0.05 });
      }
      // Rods standing free in front of the wall, tied at the top of each storey by small pointed arches and in the middle by a slim transom with trefoils
      const rods = (x0: number, x1: number, y0: number, y1: number, z: number): void => {
        const n = Math.max(2, Math.round((x1 - x0) / 0.62)), d = (x1 - x0) / n;
        for (let i = 0; i <= n; i++) b.cyl(s, fine ? 0.13 : 0.14, y1 - y0, [x0 + i * d, (y0 + y1) / 2, z], { seg: fine ? 6 : 4, caps: 0 });
        // capitals and little arches are too fine to throw a shadow worth its cost
        if (mid) b.shadow(false, () => { for (let i = 0; i <= n; i++) b.cyl(s2, 0.2, 0.24, [x0 + i * d, y1 - d * 0.9 - 0.2, z], { seg: fine ? 5 : 4 }); for (let i = 0; i < n; i++) b.tube(s, at3(arch(d / 2, 0, d * 0.9, 3, false), z, x0 + i * d + d / 2, y1 - d * 0.9 - 0.15), 0.05, { seg: 3 }); });
        if (mid && y1 - y0 > 12) { const ym = y0 + (y1 - y0) * 0.55; b.box(s, [x1 - x0, 0.18, 0.26], [(x0 + x1) / 2, ym, z], {}); if (fine) for (let i = 0; i < n; i++) b.tube(s, at3(arch(d / 2, 0, d * 0.7, 3, false), z, x0 + i * d + d / 2, ym - d * 0.7 - 0.08), 0.04, { seg: 3 }); }
        b.box(s2, [x1 - x0 + 0.3, 0.35, ROD + 0.5], [(x0 + x1) / 2, y1 + 0.17, z - ROD / 2 + 0.25], { bevel: 0.05 }); b.box(s2, [x1 - x0 + 0.3, 0.3, ROD + 0.4], [(x0 + x1) / 2, y0 - 0.15, z - ROD / 2 + 0.2], { bevel: 0.05 });
      };
      if (lod < 2) for (const [x0, x1, y0, y1] of SCREENS) rods(x0, x1, y0, y1, Wz + ROD);
      else { b.box(s, [44, 46, 0.25], [0, 40.5, Wz + 1.0], { skip: 'Z', tone: 0.8 }); }
      // Gables over the lancets of the belfry storey, the apostles' gallery, cornices
      for (const [x] of lancets.filter((l) => l[1] > 40)) gable(b, s, x, 60.6, Wz + ROD + 0.25, 1.5, 3.4, fine);
      if (mid) for (let i = 0; i < 12; i++) { const x = -6.9 + i * 1.255; b.cyl(s, 0.11, 2.6, [x, 43.6, Wz + 1.2], { seg: 5, caps: 0 }); b.tube(s, at3(arch(0.6, 0, 0.6, 3, false), Wz + 1.2, x + 0.63, 44.9), 0.07, { seg: 4 }); if (fine && i < 11) figure(b, s2, x + 0.63, 42.6, Wz + 0.6, 0.62); }
      if (mid) b.box(s, [16.4, 3.6, 0.3], [0, 44.4, Wz + 0.15], { skip: 'z', tone: 0.45 });
      // Galleries that tie the storeys: deep ledges with an open balustrade, each throws a band of shade across the front
      for (const [y, d] of [[26.8, ROD + 0.9], [42.3, ROD + 0.6], [46.3, ROD + 0.5], [63.8, 1.0]] as const) {
        b.box(s2, [FRONT.half * 2 + 0.4, 0.55, d], [0, y, Wz + d / 2 - 0.1], { bevel: 0.1, skip: 'Z' }); b.box(s, [FRONT.half * 2 + 0.2, 0.25, d - 0.3], [0, y - 0.38, Wz + d / 2 - 0.25], { skip: 'z' });
        if (y < 60 && mid) { const front = Wz + d - 0.3, n = Math.round((FRONT.half * 2) / 0.55); b.box(s2, [FRONT.half * 2, 0.16, 0.3], [0, y + 1.05, front], { bevel: 0.03 }); if (fine) b.shadow(false, () => { for (let i = 0; i <= n; i++) b.box(s, [0.1, 0.8, 0.12], [-FRONT.half + (i * FRONT.half * 2) / n, y + 0.6, front], { skip: 'z' }); }); }
      }
      // Platform with its openwork balustrade, the keepers' house on the south tower
      const top = H, ring: [P3, P3][] = [[[-FRONT.half, top, Wz + 0.6], [FRONT.half, top, Wz + 0.6]], [[FRONT.half, top, Wz + 0.6], [FRONT.half, top, -FRONT.depth + Wz + 2]], [[-FRONT.half, top, Wz + 0.6], [-FRONT.half, top, -FRONT.depth + Wz + 2]], [[-FRONT.half, top, -FRONT.depth], [FRONT.half, top, -FRONT.depth]]];
      for (const [a, c] of ring) {
        const len = Math.hypot(c[0] - a[0], c[2] - a[2]), n = Math.round(len / (fine ? 0.7 : 1.5)), dx = (c[0] - a[0]) / len, dz = (c[2] - a[2]) / len, yaw = (Math.atan2(dx, dz) * 180) / Math.PI;
        b.box(s2, [0.5, 0.22, len], [(a[0] + c[0]) / 2, top + 1.15, (a[2] + c[2]) / 2], { rot: [0, yaw, 0], bevel: 0.05 }); b.box(s, [0.6, 0.3, len], [(a[0] + c[0]) / 2, top + 0.15, (a[2] + c[2]) / 2], { rot: [0, yaw, 0] });
        if (mid) for (let i = 0; i <= n; i++) b.box(s, [0.12, 0.95, 0.12], [a[0] + dx * (len * i) / n, top + 0.75, a[2] + dz * (len * i) / n]);
      }
    };
    b.lod(0, 35, () => build(0)); b.ghost(() => { b.lod(35, 520, () => build(1)); b.lod(520, 1e9, () => build(2)); });
    // Body of the massif: sides, back, top
    b.box(s, [FRONT.half * 2, FRONT.platform, FRONT.depth + Wz], [0, FRONT.platform / 2, Wz - (FRONT.depth + Wz) / 2], { skip: 'Z' });
    for (const g of [-1, 1]) for (const y of [29, 47.5]) b.plane(b.pal('#1c1d24', 0.25, 0.2), 2.3, 12, [g * (FRONT.half + 0.02), y + 6, -9], [0, g * 90, 0]);
  }, [0, -90, 0]);
  b.wear = undefined; b.grime = undefined;
  // Keepers' house and the head of the stair on the south tower
  const sl = b.tuv('roof_slates_02', { tint: '#b7b4b8' }), hs = stone(b, 3);
  b.box(hs, [6.4, 3.1, 7.2], [8, FRONT.platform + 1.55, 17.4], { c: 'rock' });
  b.extrude(hs, [[-3.6, 0], [3.6, 0], [0, 2.8]], 6.4, [8, FRONT.platform + 3.1, 17.4], { rot: [0, 90, 0] });
  for (const g of [-1, 1]) b.box(sl, [6.9, 0.14, 4.7], [8, FRONT.platform + 4.55, 17.4 + g * 1.85], { rot: [g * 37.9, 0, 0] });
  b.box(b.pal('#2a2826', 0.6), [0.9, 1.9, 0.08], [4.78, FRONT.platform + 0.95, 17.4], { rot: [0, 90, 0] }); for (const z of [15.2, 19.6]) b.box(b.pal('#20232a', 0.2, 0.3), [0.08, 0.9, 0.7], [4.78, FRONT.platform + 1.9, z]);
  b.cyl(hs, 1.5, 6.4, [14.8, FRONT.platform + 3.2, 21.6], { seg: 8, c: 'rock' }); b.cyl(sl, [1.75, 0.05], 3.2, [14.8, FRONT.platform + 8.0, 21.6], { seg: 8, caps: 1 });
  // Colliders: the solid massif, buttresses, the porches cut back to the doors, the rod screens, gables and balustrade
  const C = (size: P3, pos: P3): void => b.cbox('rock', [size[2], size[1], size[0]], [-pos[2], pos[1], pos[0]]);
  C([FRONT.half * 2, FRONT.platform, FRONT.depth + FRONT.wall], [0, FRONT.platform / 2, FRONT.wall - (FRONT.depth + FRONT.wall) / 2]);
  for (const u of BUTTRESS) { const w = Math.abs(u) > 20 ? 3.6 : 3.0; for (const [y0, y1, fr] of [[0, 22, 1.5], [22, 44, 0.7], [44, 63.8, 0]] as const) C([w, y1 - y0, fr - FRONT.wall], [u, (y0 + y1) / 2, (fr + FRONT.wall) / 2]); }
  for (const p of PORTALS) {
    const top = p.spring + (p.open / 2) * 1.25;
    for (const g of [-1, 1]) C([(p.emb - p.open) / 2, top, 3.3], [p.x + g * (p.emb + p.open) / 4, top / 2, FRONT.wall + 1.65]);
    C([p.emb, p.gable - top, 3.5], [p.x, (p.gable + top) / 2 - 1.5, FRONT.wall + 1.75]); C([p.emb, 1.5, 0.6], [p.x, p.gable - 0.5, FRONT.wall + 3.4]);
  }
  for (const g of [-1, 1]) { C([11, 46, 0.4], [g * 16.6, 40.5, FRONT.wall + ROD]); } C([16.2, 17, 0.4], [0, 55, FRONT.wall + ROD]); C([16.2, 9, 0.4], [0, 22, FRONT.wall + ROD]);
  for (const [y, d] of [[26.8, ROD + 0.9], [42.3, ROD + 0.6], [46.3, ROD + 0.5]] as const) C([FRONT.half * 2, 1.4, d], [0, y + 0.3, FRONT.wall + d / 2 - 0.1]);
  C([FRONT.half * 2, 1.25, 0.6], [0, FRONT.platform + 0.62, FRONT.wall + 0.6]); C([FRONT.half * 2, 1.25, 0.6], [0, FRONT.platform + 0.62, -FRONT.depth]);
  for (const g of [-1, 1]) C([0.6, 1.25, FRONT.depth + 2.6], [g * FRONT.half, FRONT.platform + 0.62, (FRONT.wall + 0.6 - FRONT.depth) / 2]);
  b.cbox('rock', [6.4, 3, 7.2], [8, FRONT.platform + 4.4, 17.4]);
}

// ───────── octagon, stair turrets and openwork spire

function spire(b: Build): void {
  const s = stone(b), s2 = stone(b, 2), s3 = stone(b, 4), A = SPIRE.flat, H = SPIRE.height, side = 2 * A * Math.tan(Math.PI / 8), lw = 2.9, L0 = 2.6, L1 = 28.6;
  weather(b, 80, (x, _y, z, nx, _ny, nz) => { const r = Math.hypot(x, z) || 1; return 0.9 * Math.max(0, -(nx * x + nz * z) / r); });
  const faces = Array.from({ length: 8 }, (_, i) => (i / 8) * TAU);
  const build = (lod: 0 | 1 | 2): void => {
    const fine = lod === 0, mid = lod < 2;
    // Octagon: eight faces, each with a tall open lancet; the corners carry slim shafts, gables crown the lancets
    for (const a of faces) b.at([Math.sin(a) * A, 0, Math.cos(a) * A], () => {
      const pw = (side - lw) / 2, ap = arch(lw / 2, L1 - lw, lw, lod ? 4 : 7, false);
      for (const g of [-1, 1]) b.box(s, [pw, H, 1.1], [g * (lw / 2 + pw / 2), H / 2, -0.55], { skip: 'Z' });
      b.box(s, [lw, L0, 1.1], [0, L0 / 2, -0.55]);
      b.extrude(s, [[-lw / 2, L1 - lw], ...ap, [lw / 2, L1 - lw], [lw / 2, H], [-lw / 2, H]], 1.1, [0, 0, -0.55]);
      for (const g of [-1, 1]) b.box(s2, [0.08, L1 - L0, 1.1], [g * (lw / 2 + 0.04), (L0 + L1) / 2 - 0.5, -0.55], { skip: g > 0 ? 'x' : 'X' });
      if (mid) { b.box(s, [0.18, L1 - 15.5 - lw * 0.6, 0.3], [0, 15.5 + (L1 - 15.5 - lw * 0.6) / 2, -0.4]); b.tube(s, Array.from({ length: 13 }, (_, i): P3 => [Math.cos((i / 12) * TAU) * 0.62, L1 - lw * 0.62 + Math.sin((i / 12) * TAU) * 0.62, -0.35]), 0.07, { seg: 4, closed: true }); b.box(s, [lw, 0.22, 0.35], [0, 15.5, -0.4]); }
      gable(b, s, 0, L1 + 0.6, 0.35, lw / 2 + 0.4, 4.6, fine);
      if (mid) for (const g of [-1, 1]) b.cyl(s, 0.11, H - 1, [g * side / 2, H / 2, 0.15], { seg: 5, caps: 0 });
      b.box(s2, [side + 0.25, 0.5, 0.7], [0, H - 0.2, 0.1], { bevel: 0.08 });
    }, [0, (a * 180) / Math.PI, 0]);
    // Floor of the belfry and the vault under the spire: the inside is open from lancet to lancet
    b.cyl(s2, A / Math.cos(Math.PI / 8) - 0.6, 0.4, [0, 0.2, 0], { seg: 8, rot: [0, 22.5, 0] }); b.cyl(s2, A / Math.cos(Math.PI / 8) - 0.4, 0.8, [0, H - 0.4, 0], { seg: 8, rot: [0, 22.5, 0] });
    // Stair turrets: open cages around a spiral stair, tied to the octagon by small bridges
    for (let t = 0; t < 4; t++) {
      const a = (t / 4) * TAU + Math.PI / 4, cx = Math.sin(a) * 8.6, cz = Math.cos(a) * 8.6, R = 1.5, top = H - 2.6;
      for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU; b.cyl(s, 0.2, top, [cx + Math.sin(q) * R, top / 2, cz + Math.cos(q) * R], { seg: fine ? 8 : 6, caps: 0 }); }
      // Every stage closes with a flat band of stone between the shafts, and under it a pointed arch springs from shaft to shaft
      for (let y = 3.2; y < top; y += 3.2) for (let i = 0; i < 6; i++) {
        const q0 = (i / 6) * TAU, q1 = ((i + 1) / 6) * TAU, qm = (q0 + q1) / 2, rm = R * Math.cos(Math.PI / 6), c0: P3 = [cx + Math.sin(q0) * R, 0, cz + Math.cos(q0) * R], c1: P3 = [cx + Math.sin(q1) * R, 0, cz + Math.cos(q1) * R];
        b.box(s3, [R + 0.12, 0.34, 0.36], [cx + Math.sin(qm) * rm, y, cz + Math.cos(qm) * rm], { rot: [0, (qm * 180) / Math.PI, 0] });
        if (mid) b.shadow(false, () => {
          b.cyl(s2, [0.3, 0.22], 0.26, [c0[0], y + 0.3, c0[2]], { seg: fine ? 5 : 4 });
          b.tube(s, Array.from({ length: 6 }, (_, k): P3 => { const t = k / 5; return [c0[0] + (c1[0] - c0[0]) * t, y - 1.45 + 1.1 * Math.pow(Math.sin(t * Math.PI), 0.55), c0[2] + (c1[2] - c0[2]) * t]; }), 0.08, { seg: 3 });
        });
      }
      if (mid) { b.cyl(s2, 0.32, top, [cx, top / 2, cz], { seg: 6, caps: 0 }); const steps = fine ? 60 : 30; b.shadow(false, () => { for (let k = 0; k < steps; k++) { const q = k * 0.55, y = (k / steps) * top; b.box(s2, [0.25, 0.14, R - 0.35], [cx + Math.sin(q) * (R / 2 + 0.05), y, cz + Math.cos(q) * (R / 2 + 0.05)], { rot: [0, (q * 180) / Math.PI, 0] }); } }); }
      b.cyl(s, [R + 0.25, 0.06], 7.2, [cx, top + 3.6, cz], { seg: 6, caps: 1 }); b.tube(s, Array.from({ length: 7 }, (_, i): P3 => [cx + Math.sin((i / 6) * TAU) * (R + 0.2), top + 0.1, cz + Math.cos((i / 6) * TAU) * (R + 0.2)]), 0.16, { seg: 4, closed: true });
      if (fine) b.sphere(s, 0.18, [cx, top + 7.3, cz], { seg: 5 });
      for (const y of [8.6, 17.2, 25.8]) b.box(s, [0.8, 0.5, 8.6 - R - A + 0.6], [Math.sin(a) * (A + (8.6 - R - A) / 2), y, Math.cos(a) * (A + (8.6 - R - A) / 2)], { rot: [0, (a * 180) / Math.PI, 0] });
    }
    // Spire: eight ribs, eight stages of little turrets that step in, open tracery on every face
    const r0 = A / Math.cos(Math.PI / 8) - 0.4, y0 = H, y1 = H + 32, rAt = (y: number): number => r0 * (1 - ((y - y0) / (y1 - y0)) * 0.86);
    // Each rib a mass of stone with a roll moulding on its edge
    for (let i = 0; i < 8; i++) { const q = (i / 8) * TAU + Math.PI / 8, o = 0.36; b.tube(s, [[Math.sin(q) * r0, y0, Math.cos(q) * r0], [Math.sin(q) * rAt(y1), y1, Math.cos(q) * rAt(y1)]], 0.4, { seg: 6 }); b.shadow(false, () => b.tube(s3, [[Math.sin(q) * (r0 + o), y0, Math.cos(q) * (r0 + o)], [Math.sin(q) * (rAt(y1) + o * 0.5), y1, Math.cos(q) * (rAt(y1) + o * 0.5)]], 0.15, { seg: 5 })); }
    for (let k = 0; k < 8; k++) {
      const ya = y0 + k * 4, yb = ya + 4, ra = rAt(ya), rb = rAt(yb), sc = 1 - k * 0.09;
      b.tube(s2, Array.from({ length: 9 }, (_, i): P3 => { const q = (i / 8) * TAU + Math.PI / 8; return [Math.sin(q) * ra, ya, Math.cos(q) * ra]; }), 0.26, { seg: 5, closed: true }); b.shadow(false, () => b.tube(s3, Array.from({ length: 9 }, (_, i): P3 => { const q = (i / 8) * TAU + Math.PI / 8; return [Math.sin(q) * (ra + 0.12), ya + 0.3, Math.cos(q) * (ra + 0.12)]; }), 0.1, { seg: 4, closed: true }));
      for (let i = 0; i < 8; i++) {
        const q = (i / 8) * TAU + Math.PI / 8, x = Math.sin(q) * ra, z = Math.cos(q) * ra;
        b.cyl(s, 0.36 * sc, 2.4 * sc, [x, ya + 1.2 * sc, z], { seg: 6, caps: 0 }); b.cyl(s, [0.42 * sc, 0.03], 1.7 * sc, [x, ya + 2.4 * sc + 0.85 * sc, z], { seg: 6, caps: 1 });
        if (fine) b.sphere(s, 0.1, [x, ya + 4.1 * sc, z], { seg: 4 });
        if (mid && k > 0) { const m = (i + 0.5) / 8 * TAU + Math.PI / 8, xm = Math.sin(m) * ra * 0.93, zm = Math.cos(m) * ra * 0.93, wf = ra * 0.38 * 0.9; b.at([xm, ya, zm], () => { b.tube(s, at3(arch(wf, 0, Math.min(2.4, wf * 2.2), 4, false), 0, 0, 1.0), 0.07, { seg: 3 }); if (k > 1) b.cyl(s, 0.07, 1.4, [0, 0.7, 0], { seg: 4, caps: 0 }); }, [0, (m * 180) / Math.PI, 0]); }
      }
      if (mid && k === 0) for (let i = 0; i < 8; i++) { const m = ((i + 0.5) / 8) * TAU + Math.PI / 8; b.at([Math.sin(m) * rAt(ya + 3.3) * 0.93, ya + 3.3, Math.cos(m) * rAt(ya + 3.3) * 0.93], () => b.tube(s, at3(arch(1.8, -0.4, 1.1, 5, false), 0), 0.08, { seg: 3 }), [0, (m * 180) / Math.PI, 0]); }
    }
    // Lantern, crown, the small top and the cross at 142 m
    const yl = y1, lr = 1.05;
    for (let i = 0; i < 8; i++) { const q = (i / 8) * TAU; b.cyl(s, 0.1, 3.6, [Math.sin(q) * lr, yl + 1.8, Math.cos(q) * lr], { seg: 4, caps: 0 }); }
    b.tube(s2, Array.from({ length: 9 }, (_, i): P3 => [Math.sin((i / 8) * TAU) * lr, yl + 3.7, Math.cos((i / 8) * TAU) * lr]), 0.18, { seg: 4, closed: true });
    for (let i = 0; i < 8; i++) { const q = (i / 8) * TAU; b.cyl(s, [0.14, 0.02], 0.9, [Math.sin(q) * (lr + 0.05), yl + 4.25, Math.cos(q) * (lr + 0.05)], { seg: 4, caps: 1 }); }
    b.cyl(s, [0.95, 0.12], 2.8, [0, yl + 5.3, 0], { seg: 8, caps: 1 }); b.sphere(s2, 0.28, [0, yl + 6.9, 0], { seg: 6 });
    b.box(b.pal('#3a332c', 0.5, 0.6), [0.1, 2.6, 0.1], [0, yl + 8.3, 0]); b.box(b.pal('#3a332c', 0.5, 0.6), [0.9, 0.1, 0.1], [0, yl + 8.9, 0]);
  };
  b.lod(0, 55, () => build(0)); b.ghost(() => { b.lod(55, 600, () => build(1)); b.lod(600, 1e9, () => build(2)); });
  b.wear = undefined; b.grime = undefined;
  // Colliders: piers of the octagon (the lancets stay open), gables, turrets and their bridges, the ribs and rings of the spire; solid above its third stage
  for (const a of faces) b.at([Math.sin(a) * A, 0, Math.cos(a) * A], () => {
    const pw = (side - lw) / 2;
    for (const g of [-1, 1]) b.cbox('rock', [pw + 0.1, H, 1.1], [g * (lw / 2 + pw / 2), H / 2, -0.55]);
    b.cbox('rock', [lw, L0, 1.1], [0, L0 / 2, -0.55]); b.cbox('rock', [lw, H - L1 + lw * 0.7, 1.1], [0, (H + L1 - lw * 0.7) / 2, -0.55]); b.cbox('rock', [lw, 4.8, 0.5], [0, L1 + 2.6, 0.35]);
    b.cbox('rock', [0.2, L1 - 15.5, 0.3], [0, (L1 + 15.5) / 2, -0.4]); b.cbox('rock', [lw, 0.3, 0.35], [0, 15.5, -0.4]);
  }, [0, (a * 180) / Math.PI, 0]);
  b.ccyl('rock', A / Math.cos(Math.PI / 8) - 0.5, 0.4, [0, 0.2, 0]); b.ccyl('rock', A / Math.cos(Math.PI / 8) - 0.5, 0.8, [0, H - 0.4, 0]);
  for (let t = 0; t < 4; t++) { const a = (t / 4) * TAU + Math.PI / 4, cx = Math.sin(a) * 8.6, cz = Math.cos(a) * 8.6; b.ccyl('rock', 1.65, H + 5, [cx, (H + 5) / 2, cz]); for (const y of [8.6, 17.2, 25.8]) b.cbox('rock', [0.8, 0.5, 8.6 - 1.5 - A + 0.6], [Math.sin(a) * (A + (8.6 - 1.5 - A) / 2), y, Math.cos(a) * (A + (8.6 - 1.5 - A) / 2)], [0, (a * 180) / Math.PI, 0]); }
  const r0 = A / Math.cos(Math.PI / 8) - 0.4, y0 = H, y1 = H + 32, rAt = (y: number): number => r0 * (1 - ((y - y0) / (y1 - y0)) * 0.86);
  for (let i = 0; i < 8; i++) { const q = (i / 8) * TAU + Math.PI / 8; b.cbar('rock', [Math.sin(q) * r0, y0, Math.cos(q) * r0], [Math.sin(q) * rAt(y0 + 8), y0 + 8, Math.cos(q) * rAt(y0 + 8)], 0.45); }
  for (const k of [0, 1]) for (let i = 0; i < 8; i++) { const q = (i / 8) * TAU + Math.PI / 8, q2 = ((i + 1) / 8) * TAU + Math.PI / 8, ra = rAt(y0 + k * 4); b.cbar('rock', [Math.sin(q) * ra, y0 + k * 4 + 0.2, Math.cos(q) * ra], [Math.sin(q2) * ra, y0 + k * 4 + 0.2, Math.cos(q2) * ra], 0.3); b.ccyl('rock', 0.45, 4, [Math.sin(q) * ra, y0 + k * 4 + 2, Math.cos(q) * ra]); }
  b.cmesh('rock', (q) => { const w = q.pal('#fff'); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + Math.PI / 8, c = ((i + 1) / 8) * TAU + Math.PI / 8, ra = rAt(y0 + 8), rb = rAt(y1); q.quad(w, [Math.sin(a) * ra, y0 + 8, Math.cos(a) * ra], [Math.sin(c) * ra, y0 + 8, Math.cos(c) * ra], [Math.sin(c) * rb, y1, Math.cos(c) * rb], [Math.sin(a) * rb, y1, Math.cos(a) * rb]); } });
  b.ccyl('rock', 1.2, 10, [0, y1 + 4.5, 0]);
}

// ───────── nave, transept, crossing tower, apse

function church(b: Build): void {
  const s = stone(b), s2 = stone(b, 2), cu = b.tuv('roof_slates_02', { tint: '#8fa59a' }), dark = b.pal('#1c1d24', 0.25, 0.2), x0 = FRONT.depth, x1 = 81, NV = 8, AI = 18.5, EAV = 33, AE = 14;
  weather(b, 40);
  const bays = 7, bw = (x1 - x0) / bays, ridge = EAV + NV * Math.tan((55 * Math.PI) / 180);
  const build = (lod: 0 | 1 | 2): void => {
    const mid = lod < 2, fine = lod === 0;
    for (const g of [-1, 1]) {
      // Clerestory and aisle walls with their tall windows
      b.box(s, [x1 - x0, EAV, 0.6], [(x0 + x1) / 2, EAV / 2, g * NV], { skip: g > 0 ? 'z' : 'Z' });
      b.box(s, [x1 - x0, AE, 0.8], [(x0 + x1) / 2, AE / 2, g * AI], { skip: g > 0 ? 'z' : 'Z' });
      for (let i = 0; i < bays; i++) {
        const x = x0 + (i + 0.5) * bw;
        for (const [z, y, w, h] of [[g * (NV + 0.31), 18.5, 6.2, 13.5], [g * (AI + 0.41), 2.8, 5.2, 9.6]] as const) b.at([x, 0, z], () => {
          b.extrude(dark, arch(w / 2, h - w * 0.8, w * 0.8, lod ? 3 : 6).slice(1, -1).concat([[w / 2, 0], [-w / 2, 0]]).map(([u, v]) => [u, v + y] as P2), 0.05, [0, 0, 0.01]);
          if (mid) { b.tube(s2, at3(arch(w / 2, h - w * 0.8, w * 0.8, lod ? 3 : 6), 0.12, 0, y), 0.16, { seg: 4 }); for (const u of [-w / 4, 0, w / 4]) b.box(s, [0.16, h - w * 0.8, 0.2], [u, y + (h - w * 0.8) / 2, 0.08]); b.tube(s, Array.from({ length: 13 }, (_, k): P3 => [Math.cos((k / 12) * TAU) * w * 0.24, y + h - w * 0.45 + Math.sin((k / 12) * TAU) * w * 0.24, 0.08]), 0.07, { seg: 4, closed: true }); }
        }, [0, g > 0 ? 0 : 180, 0]);
        // Buttress with pinnacle and the flying buttress over the aisle roof
        const bx = x0 + i * bw + (i === 0 ? 1.2 : 0);
        if (i > 0) { b.box(s, [1.6, 20, 3.2], [bx, 10, g * (AI + 1.6)], { bevel: 0.05 }); pinnacle(b, s, bx, 20, g * (AI + 1.6), 1.3, 6, fine); }
        if (i > 0) { const len = Math.hypot(AI + 1 - NV, 9); b.box(s2, [0.9, 1.0, len], [bx, 25.5, g * (NV + (AI + 1 - NV) / 2)], { rot: [g * -(Math.atan2(9, AI + 1 - NV) * 180) / Math.PI, 0, 0], bevel: 0.05 }); if (mid) b.tube(s, Array.from({ length: 7 }, (_, k): P3 => { const t = k / 6; return [bx, 20.5 + 9 * t - 2.2 * Math.sin(t * Math.PI), g * (AI + 1 - (AI + 1 - NV) * t)]; }), 0.3, { seg: 4 }); }
      }
      // Aisle roof and the nave roof
      const ay0 = AE, ay1 = AE + 4.2;
      b.quad(cu, ...((g > 0 ? [[x0, ay1, NV + 0.3], [x0, ay0, AI + 0.9], [x1, ay0, AI + 0.9], [x1, ay1, NV + 0.3]] : [[x1, ay1, -NV - 0.3], [x1, ay0, -AI - 0.9], [x0, ay0, -AI - 0.9], [x0, ay1, -NV - 0.3]]) as [P3, P3, P3, P3]));
      b.quad(cu, ...((g > 0 ? [[x0, ridge, 0], [x0, EAV - 0.4, NV + 0.8], [x1, EAV - 0.4, NV + 0.8], [x1, ridge, 0]] : [[x1, ridge, 0], [x1, EAV - 0.4, -NV - 0.8], [x0, EAV - 0.4, -NV - 0.8], [x0, ridge, 0]]) as [P3, P3, P3, P3]));
      b.box(s2, [x1 - x0, 0.9, 1.0], [(x0 + x1) / 2, EAV - 0.2, g * (NV + 0.2)], { bevel: 0.1 });
      if (mid) { const n = Math.round((x1 - x0) / 0.8); for (let i = 0; i <= n; i++) b.box(s, [0.12, 0.9, 0.12], [x0 + i * ((x1 - x0) / n), EAV + 0.7, g * (NV + 0.35)]); b.box(s2, [x1 - x0, 0.15, 0.3], [(x0 + x1) / 2, EAV + 1.2, g * (NV + 0.35)]); }
    }
    b.box(b.pal('#5c6f66', 0.5, 0.4), [x1 - x0 + 18, 0.35, 0.35], [(x0 + x1 + 18) / 2, ridge, 0]);
    // Transept with its gables, the double portal on the south side
    const tx0 = x1, tx1 = 100, TW = 27, TE = 28, tr = TE + 9.5 * Math.tan((52 * Math.PI) / 180);
    b.box(s, [tx1 - tx0, TE, TW * 2], [(tx0 + tx1) / 2, TE / 2, 0]);
    for (const g of [-1, 1]) {
      b.extrude(s, [[-9.5, 0], [9.5, 0], [0, tr - TE]], 0.8, [(tx0 + tx1) / 2, TE, g * (TW - 0.4)]);
      b.at([(tx0 + tx1) / 2, 0, g * (TW + 0.02)], () => {
        for (const u of [-3.4, 3.4]) { b.extrude(dark, [...arch(1.6, 4.4, 1.6, 8, false), [1.6, 0], [-1.6, 0]], 0.05, [u, 0, 0.02]); if (mid) for (let k = 0; k < 4; k++) b.tube(s2, at3(arch(1.7 + k * 0.28, 4.4, 1.7 + k * 0.28, 8), 0.1 + k * 0.08, u), 0.13, { seg: 4 }); }
        if (fine) for (const u of [-6.6, 0, 6.6]) figure(b, s2, u, 1.0, 0.5, 1.1);
        for (const u of [-3.6, 3.6]) b.extrude(dark, [...arch(1.5, 11, 1.5, 8, false), [1.5, 9], [-1.5, 9]], 0.05, [u, 0, 0.02]);
        b.cyl(dark, 2.6, 0.05, [0, 20.5, 0.03], { rot: [90, 0, 0], seg: 24 }); if (mid) b.tube(s2, Array.from({ length: 25 }, (_, k): P3 => [Math.cos((k / 24) * TAU) * 2.8, 20.5 + Math.sin((k / 24) * TAU) * 2.8, 0.15]), 0.22, { seg: 5, closed: true });
      }, [0, g > 0 ? 0 : 180, 0]);
    }
    { const cx = (tx0 + tx1) / 2, T = TW + 0.5; b.quad(cu, [cx, tr, T], [cx, tr, -T], [tx0 - 0.4, TE - 0.4, -T], [tx0 - 0.4, TE - 0.4, T]); b.quad(cu, [cx, tr, -T], [cx, tr, T], [tx1 + 0.4, TE - 0.4, T], [tx1 + 0.4, TE - 0.4, -T]); }
    // Crossing tower: an octagon with two rows of round arches under a pointed roof and a little lantern, 58 m
    const cx = (tx0 + tx1) / 2;
    b.cyl(s, 8.4, 17.6, [cx, 38.8, 0], { seg: 8, rot: [0, 22.5, 0], caps: 0 });
    for (let i = 0; i < 8; i++) { const q = (i / 8) * TAU, ap = 8.4 * Math.cos(Math.PI / 8); b.at([cx + Math.sin(q) * (ap + 0.03), 0, Math.cos(q) * (ap + 0.03)], () => { for (const u of [-1.6, 0, 1.6]) b.extrude(dark, [...arch(0.55, 37.4, 0.55, 5, false), [0.55, 35.2], [-0.55, 35.2]], 0.04, [u, 0, 0]); for (const u of [-1.1, 1.1]) b.extrude(dark, [...arch(0.8, 44.6, 0.8, 6, false), [0.8, 41.6], [-0.8, 41.6]], 0.04, [u, 0, 0]); if (mid) b.box(s2, [6.6, 0.5, 0.5], [0, 40.4, 0.2], { bevel: 0.08 }); }, [0, (q * 180) / Math.PI, 0]); }
    b.cyl(s2, 8.9, 0.8, [cx, 47.6, 0], { seg: 8, rot: [0, 22.5, 0] });
    b.cyl(cu, [8.7, 1.2], 7, [cx, 51.1, 0], { seg: 8, rot: [0, 22.5, 0], caps: 0 }); b.cyl(s, 1.2, 1.8, [cx, 55.5, 0], { seg: 8, caps: 0 }); b.cyl(cu, [1.5, 0.05], 2, [cx, 57.4, 0], { seg: 8, caps: 1 });
    // Romanesque apse between the low chapels
    b.box(s, [tx1 - tx0 + 0.1, 26, 18], [cx + 9.5, 13, 0]); b.cyl(s, 9, 26, [103, 13, 0], { seg: 20, arc: [0, 180], caps: 0, rot: [0, 0, 0] });
    b.cyl(cu, [9.6, 0.2], 9, [103, 30.5, 0], { seg: 20, arc: [0, 180], caps: 0 });
    b.quad(cu, [tx1, 26 + 9 * 1.0, 0], [tx1, 25.6, 9.6], [103, 25.6, 9.6], [103, 35, 0]); b.quad(cu, [103, 35, 0], [103, 25.6, -9.6], [tx1, 25.6, -9.6], [tx1, 35, 0]);
    for (let i = 0; i < 5; i++) { const q = ((i + 0.5) / 5) * Math.PI; b.at([103 + Math.sin(q) * 9.05, 0, Math.cos(q) * 9.05], () => b.extrude(dark, [...arch(1.1, 18, 1.1, 6, false), [1.1, 12], [-1.1, 12]], 0.04, [0, 0, 0]), [0, (q * 180) / Math.PI, 0]); }
    for (const g of [-1, 1]) { b.box(s, [16, 15, 9], [100 + 6, 7.5, g * 14], {}); b.quad(cu, ...((g > 0 ? [[98, 19, 9.5], [98, 14.8, 18.8], [114, 14.8, 18.8], [114, 19, 9.5]] : [[114, 19, -9.5], [114, 14.8, -18.8], [98, 14.8, -18.8], [98, 19, -9.5]]) as [P3, P3, P3, P3])); }
  };
  b.lod(0, 45, () => build(0)); b.ghost(() => { b.lod(45, 700, () => build(1)); b.lod(700, 1e9, () => build(2)); });
  b.wear = undefined; b.grime = undefined;
  b.cbox('rock', [x1 - x0, EAV, NV * 2], [(x0 + x1) / 2, EAV / 2, 0]); b.cbox('rock', [x1 - x0, AE + 4, AI * 2 + 2], [(x0 + x1) / 2, (AE + 4) / 2, 0]);
  b.cmesh('rock', (q) => { const w = q.pal('#fff'); q.quad(w, [x0, ridge, 0], [x0, EAV, NV + 0.8], [x1, EAV, NV + 0.8], [x1, ridge, 0]); q.quad(w, [x1, ridge, 0], [x1, EAV, -NV - 0.8], [x0, EAV, -NV - 0.8], [x0, ridge, 0]); });
  for (let i = 1; i < bays; i++) for (const g of [-1, 1]) { const bx = x0 + i * bw; b.cbox('rock', [1.6, 26, 3.2], [bx, 13, g * (AI + 1.6)]); b.cbar('rock', [bx, 20.5, g * (AI + 1)], [bx, 29.5, g * NV], 0.6); }
  b.cbox('rock', [19, 41, 54], [90.5, 20.5, 0]); b.ccyl('rock', 8.4, 48, [90.5, 24, 0]); b.ccyl('rock', 4, 10, [90.5, 53, 0]); b.cbox('rock', [12, 35, 19], [106, 17.5, 0]); for (const g of [-1, 1]) b.cbox('rock', [16, 19, 9], [106, 9.5, g * 14]);
}

/** Cuts in the frame of the cathedral (x along the axis, z south). */
export const FRONT_CUTS = { y: [27.5], z: [-8.6, 8.6] }, CHURCH_CUTS = { x: [50, 82], z: [0] }, SPIRE_CUTS = { y: [18, 36, 56] };
/** Each level of the stone throws the shadow of the next coarser one: the rods, figures and crockets are thinner than a texel of the cascades. */
const STONE_SHADOW = { front: { starts: [0, 35, 520], coarser: [0, 1] }, spire: { starts: [0, 55, 600], coarser: [0, 1] }, church: { starts: [0, 45, 700], coarser: [0, 1] } };
export const CATHEDRAL_PREFABS = [
  // Cut in six (north tower, middle, south tower; below and above the gallery over the portals), the octagon and spire in four storeys and the church
  // in six (west and east nave, transept and choir; north and south): each piece is culled on its own, so a drone at the portals draws neither the
  // belfry storey behind it nor the apse.
  pieces(castLods(def('sx_front', ['Cathedral west front', 'Katedral batı cephesi'], 'structure', [], (b: Build, _p: PrefabParams) => front(b), ['landmark', 'strasbourg']), STONE_SHADOW.front), FRONT_CUTS),
  pieces(castLods(def('sx_spire', ['Cathedral octagon and spire', 'Katedral sekizgeni ve sivri kulesi'], 'structure', [], (b: Build) => spire(b), ['landmark', 'strasbourg']), STONE_SHADOW.spire), SPIRE_CUTS),
  pieces(castLods(def('sx_church', ['Cathedral nave and choir', 'Katedral nefi ve koro'], 'structure', [], (b: Build) => church(b), ['landmark', 'strasbourg']), STONE_SHADOW.church), CHURCH_CUTS),
];
