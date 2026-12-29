// Traffic on the riverside road: small European cars with a real side profile (bonnet, windscreen, roof, boot), beige taxis with a roof sign,
// yellow city buses, white vans and the tuk-tuks that carry visitors up to Alfama. No makes and no names. A lane runs from the origin along -Z;
// cars start again from the origin when they reach its end.
import type { Matrix4 } from 'three';
import type { PrefabParams } from '../../core/types';
import { type Build, num, type P2, type Surf, xform } from '../../world/prefabs/urban/lib/build';
import { def, pNum, pSeed } from '../../world/prefabs/urban/lib/def';

const PAINT = ['#d9dbdc', '#1c1e21', '#8e9499', '#2b3d56', '#7a1f1c', '#ecebe6', '#3a3f43', '#b8bcc0', '#5d6a4e', '#9a8a70', '#24476b', '#c9c4b8'];
type Kind = 'car' | 'hatch' | 'taxi' | 'van' | 'bus' | 'tuk';
const glow = (b: Build, color: string, k: number): Surf => b.pal('#ffffff', 0.4, 0, { color, k });

/** Car body from its side profile: the lower body to the waist line, the glass house narrower on top, the roof, pillars, wheels and lamps. Front towards -Z. */
function car(b: Build, kind: Kind, r: () => number): void {
  const tyre = b.pal('#111214', 0.85), rim = b.pal('#9a9ea1', 0.35, 0.8), glass = b.pal('#141b21', 0.06, 0.2), head = glow(b, '#fff2dc', 10), tail = glow(b, '#ff2414', 5), trim = b.pal('#202225', 0.5);
  const wheel = (x: number, z: number, rr: number, w = 0.2): void => { b.cyl(tyre, rr, w, [x, rr, z], { rot: [0, 0, 90], seg: 8 }); b.cyl(rim, rr * 0.58, 0.02, [x + Math.sign(x) * (w / 2 + 0.005), rr, z], { rot: [0, 0, 90], seg: 6, caps: 2 }); };
  if (kind === 'bus') {
    const L = 11.8, paint = b.pal('#f1b51c', 0.35), white = b.pal('#ece9e1', 0.4);
    b.extrude(paint, [[-L / 2, 0.35], [L / 2, 0.35], [L / 2, 1.15], [L / 2 - 0.15, 3.0], [-L / 2 + 0.25, 3.0], [-L / 2, 2.6]], 2.5, [0, 0, 0], { rot: [0, 90, 0] });
    b.box(white, [2.42, 0.12, L - 0.6], [0, 3.06, 0.1]); b.box(trim, [1.6, 0.3, 2.2], [0, 3.25, 1.6]);
    b.box(glass, [2.52, 1.2, L - 1.0], [0, 1.95, 0.3]); b.box(glass, [2.2, 1.5, 0.05], [0, 1.95, -L / 2 - 0.01]); b.box(glow(b, '#ffb340', 3), [1.4, 0.22, 0.04], [0, 2.78, -L / 2 - 0.03]);
    for (const x of [-1, 1]) { for (const z of [-3.6, 3.2]) wheel(x * 1.08, z, 0.5, 0.3); b.box(head, [0.28, 0.14, 0.05], [x * 0.9, 0.7, -L / 2 - 0.02]); b.box(tail, [0.16, 0.4, 0.05], [x * 1.1, 1.0, L / 2 + 0.02]); }
    for (const z of [-4.6, -0.2]) b.box(glass, [0.03, 2.2, 1.1], [1.27, 1.45, z]);
    b.cbox('metal', [2.5, 3.0, L], [0, 1.6, 0]); return;
  }
  if (kind === 'tuk') {
    // Three wheels, a bench under a canvas roof on thin posts
    const paint = b.pal(['#2d6a4f', '#c0392b', '#1f3a5f', '#e0a526'][Math.floor(r() * 4)]!, 0.4), canvas = b.pal('#e9e2cf', 0.9);
    b.extrude(paint, [[-1.4, 0.3], [1.3, 0.3], [1.45, 0.95], [0.9, 1.05], [-1.4, 0.95]], 1.3, [0, 0, 0], { rot: [0, 90, 0] });
    b.box(glass, [1.1, 0.6, 0.04], [0, 1.4, -1.0], { rot: [-15, 0, 0] }); b.box(canvas, [1.4, 0.08, 2.7], [0, 1.95, 0.05]);
    for (const [x, z] of [[-0.62, -0.95], [0.62, -0.95], [-0.62, 1.3], [0.62, 1.3]] as const) b.cyl(trim, 0.025, 1.0, [x, 1.45, z], { seg: 4 });
    wheel(0, -1.05, 0.25, 0.14); for (const x of [-1, 1]) wheel(x * 0.6, 0.9, 0.27, 0.16);
    b.cbox('metal', [1.4, 1.9, 2.9], [0, 1.0, 0]); return;
  }
  const van = kind === 'van', l = van ? 5.0 : kind === 'hatch' ? 3.9 + r() * 0.3 : 4.4 + r() * 0.4, w = van ? 1.95 : 1.76, hw = l / 2;
  const color = kind === 'taxi' ? '#e6dcc2' : van ? (r() < 0.7 ? '#eeeeea' : '#c8ccce') : PAINT[Math.floor(r() * PAINT.length)]!, paint = b.pal(color, 0.25, 0.15);
  // Side profile: x forward (rotated to -Z), y up
  const body: P2[] = van
    ? [[-hw, 0.3], [hw, 0.3], [hw, 0.95], [hw - 0.55, 1.15], [hw - 1.3, 2.05], [-hw + 0.05, 2.1], [-hw, 1.9]]
    : kind === 'hatch'
      ? [[-hw, 0.3], [hw, 0.3], [hw, 0.62], [hw - 0.12, 0.78], [hw - 0.95, 0.92], [-hw + 0.05, 0.96], [-hw, 0.6]]
      : [[-hw, 0.3], [hw, 0.3], [hw, 0.62], [hw - 0.12, 0.76], [hw - 1.1, 0.9], [-hw + 0.5, 0.94], [-hw + 0.05, 0.9], [-hw, 0.62]];
  b.extrude(paint, body, w, [0, 0, 0], { rot: [0, 90, 0], bevel: 0.06, smooth: 50 });
  if (!van) {
    // Glass house over the waist, the roof in body colour on it
    const g: P2[] = kind === 'hatch' ? [[hw - 0.95, 0.92], [-hw + 0.08, 0.95], [-hw + 0.22, 1.38], [hw - 1.75, 1.42]] : [[hw - 1.1, 0.9], [-hw + 0.55, 0.93], [-hw + 1.15, 1.38], [hw - 1.85, 1.42]];
    b.extrude(glass, g, w - 0.2, [0, 0, 0], { rot: [0, 90, 0] });
    const rf = kind === 'hatch' ? [-hw + 0.24, hw - 1.75] : [-hw + 1.15, hw - 1.85];
    b.box(paint, [w - 0.26, 0.06, rf[1] - rf[0] - 0.05], [0, 1.44, -(rf[0] + rf[1]) / 2], { bevel: 0.02 });
    // B pillars and the frames round the side windows
    const mid = -(rf[0] + rf[1]) / 2 + 0.1;
    for (const x of [-1, 1]) b.box(trim, [0.02, 0.45, 0.09], [x * (w / 2 - 0.095), 1.16, mid]);
  } else {
    b.extrude(glass, [[hw - 0.55, 1.15], [hw - 1.3, 2.0], [hw - 1.55, 2.0], [hw - 1.55, 1.12]], w + 0.02, [0, 0, 0], { rot: [0, 90, 0] });
    for (const x of [-1, 1]) b.box(glass, [0.02, 0.5, 0.75], [x * (w / 2 + 0.005), 1.55, -hw + 1.9]);
  }
  if (kind === 'taxi') {
    b.box(b.art('lx-taxi', 128, 40, (g, cw, ch) => { g.fillStyle = '#f4efe2'; g.fillRect(0, 0, cw, ch); g.fillStyle = '#1b1c1e'; g.font = `700 ${ch * 0.7}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TAXI', cw / 2, ch / 2 + 1); }, 'glow'), [0.5, 0.16, 0.2], [0, 1.55, 0.1]);
  }
  const rr = van ? 0.34 : 0.31, wz = hw - (van ? 0.75 : 0.72);
  for (const x of [-1, 1]) {
    for (const z of [-wz, wz]) wheel(x * (w / 2 - 0.12), z, rr);
    b.box(head, [0.34, 0.12, 0.05], [x * (w / 2 - 0.3), 0.7, -hw - 0.01]); b.box(tail, [0.32, 0.12, 0.05], [x * (w / 2 - 0.25), van ? 1.0 : 0.78, hw + 0.01]);
    b.box(trim, [0.16, 0.1, 0.08], [x * (w / 2 + 0.06), van ? 1.25 : 1.0, -hw + (van ? 1.25 : 1.35)]);
  }
  b.box(trim, [w - 0.1, 0.16, 0.08], [0, 0.42, -hw - 0.02]); b.box(trim, [w - 0.1, 0.16, 0.08], [0, 0.42, hw + 0.02]);
  b.cbox('metal', [w, van ? 1.9 : 1.3, l], [0, van ? 1.15 : 0.8, 0]);
}

/** Cars in one lane along -Z. Speed 0 parks them. */
function traffic(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 400), n = num(p, 'count', 8), v = num(p, 'speed', 9), buses = num(p, 'buses', 0.08), r = b.rng;
  const pose = (s: number, out?: Matrix4): Matrix4 => { const m = xform([0, 0, -s], [0, 0, 0]); return out ? out.copy(m) : m; };
  for (let i = 0; i < n; i++) {
    const s0 = ((i + 0.2 + r() * 0.6) / n) * L, k = r(), kind: Kind = k < buses ? 'bus' : k < buses + 0.14 ? 'taxi' : k < buses + 0.24 ? 'tuk' : k < buses + 0.32 ? 'van' : k < buses + 0.6 ? 'hatch' : 'car';
    const seed = Math.floor(r() * 2147483646) + 1, make = (): void => { let q = seed; car(b, kind, () => { q = (q * 16807) % 2147483647; return q / 2147483647; }); };
    b.node((t, out) => { pose((s0 + t * v) % L, out); }, () => b.ghost(make));
  }
}

export const TRAFFIC_PREFABS = [
  def('lx_traffic', ['Lisbon traffic', 'Lizbon trafiği'], 'vehicle', [pNum('length', ['Length', 'Uzunluk'], 400, 20, 1000), pNum('count', ['Vehicles', 'Araç'], 8, 1, 30), pNum('speed', ['Speed (m/s)', 'Hız (m/s)'], 9, 0, 25, 0.5), pNum('buses', ['Share of buses', 'Otobüs oranı'], 0.08, 0, 1, 0.01), pSeed()], traffic, ['lisbon', 'city']),
];
