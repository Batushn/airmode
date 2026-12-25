// Everything around the course: truss, finish arch, pads, barriers, nets, tents, tables, stands, lights, training aids.
import * as THREE from 'three';
import type { PrefabContext, PrefabDef, Vec3 } from '../../../core/types';
import { rng } from '../context';
import { bool, color, N, num, panel, S, B, sandbag, select, sponsor } from './gates';
import { curve, Kit, lerp, smooth, type Mat, type P2 } from './kit';
import { alu, canvasCloth, coat, foam, rubber, steel } from './mats';
import { advance, brand, BRANDS, canvasTexture, checker, clothMaterial, custom, glyph, hazard, hem, inkOn, logo, normalTexture, reliefTexture, shade, text, textWidth, tileNoise, weather } from './print';

type Ctx = CanvasRenderingContext2D;
/** Printed hard surface (signs, mats). */
const printed = (ctx: PrefabContext, key: string, map: THREE.Texture, o: { rough?: number; double?: boolean } = {}): THREE.MeshStandardMaterial =>
  custom(ctx, `print ${key}`, () => new THREE.MeshStandardMaterial({ map, roughness: o.rough ?? 0.6, side: o.double ? THREE.DoubleSide : THREE.FrontSide }));

// ───────────────────────────── Truss

/** Square aluminium truss along local +X from 0 to `len`, centred on the axis. */
export function truss(k: Kit, pos: Vec3, rot: Vec3 | null, len: number, s = 0.29, solid = true): void {
  const m = alu(k.ctx);
  const h = s / 2 - 0.024;
  k.at(pos, rot, () => {
    for (const y of [-h, h]) for (const z of [-h, h]) {
      k.rod(m, [0, y, z], [len, y, z], 0.024, 12, { caps: false });
      if (k.detail === 0) for (const x of [0.03, len - 0.03]) k.rod(m, [x - 0.03, y, z], [x + 0.03, y, z], 0.029, 12);
    }
    const n = Math.max(1, Math.round(len / 0.5));
    const p = len / n;
    const step = k.detail === 2 ? 2 : 1;
    for (let i = 0; i < n; i += step) for (const side of [0, 1, 2, 3]) {
      const a: P2 = side === 0 ? [-h, -h] : side === 1 ? [h, -h] : side === 2 ? [h, h] : [-h, h];
      const b: P2 = side === 0 ? [h, -h] : side === 1 ? [h, h] : side === 2 ? [-h, h] : [-h, -h];
      const f = (i / step + side) % 2 === 0;
      const x0 = i * p + 0.04, x1 = Math.min(len, (i + step) * p) - 0.04;
      k.rod(m, [f ? x0 : x1, a[0], a[1]], [f ? x1 : x0, b[0], b[1]], 0.0095, 7, { caps: false });
    }
    for (const x of len > 0.6 ? [0.05, len - 0.05] : [0.05]) if (k.detail < 2) for (const q of [-h, h]) { k.rod(m, [x, -h, q], [x, h, q], 0.0095, 7, { caps: false }); k.rod(m, [x, q, -h], [x, q, h], 0.0095, 7, { caps: false }); }
    if (solid && k.detail === 0) k.solidBox('metal', [len, s, s], [len / 2, 0, 0]);
  });
}
const plate = (k: Kit, pos: Vec3, s: number): void => { k.box(steel(k.ctx), [s, 0.012, s], [pos[0], pos[1] + 0.006, pos[2]], 0.003); if (k.detail === 0) for (const x of [-1, 1]) for (const z of [-1, 1]) k.rod(steel(k.ctx), [pos[0] + x * s * 0.42, 0.012, pos[2] + z * s * 0.42], [pos[0] + x * s * 0.42, 0.03, pos[2] + z * s * 0.42], 0.011, 6); };

/** LED flood light head, shining along local -Z. */
function flood(k: Kit, pos: Vec3, rot: Vec3, size: number, on: boolean, tint = '#fff3df'): void {
  k.at(pos, rot, () => {
    const body = coat(k.ctx, '#33363a', { rough: 0.5, metal: 0.4 });
    k.box(body, [size, size * 0.72, size * 0.16], [0, 0, 0], 0.012);
    if (k.detail < 2) for (let i = 0; i < 7; i++) k.box(body, [0.008, size * 0.62, size * 0.13], [(i / 6 - 0.5) * size * 0.8, 0, size * 0.13], 0.002);
    const key = `flood ${on} ${tint}`;
    const m = custom(k.ctx, key, () => {
      const map = canvasTexture('flood', 128, 96, 4, 3, (c) => { c.fillStyle = '#0c0c0c'; c.fillRect(0, 0, 4, 3); for (let x = 0; x < 4; x++) for (let y = 0; y < 3; y++) { const g = c.createRadialGradient(x + 0.5, y + 0.5, 0, x + 0.5, y + 0.5, 0.48); g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#ddd'); g.addColorStop(1, '#222'); c.fillStyle = g; c.fillRect(x + 0.04, y + 0.04, 0.92, 0.92); } });
      return new THREE.MeshStandardMaterial({ map, color: '#cfd3d6', roughness: 0.12, metalness: 0.1, emissive: on ? tint : '#000000', emissiveMap: map, emissiveIntensity: on ? 26 : 0 });
    });
    k.at([0, 0, -size * 0.081], [0, 180, 0], () => k.noShadow(() => k.quad(m, size * 0.92, size * 0.64)));
    if (k.detail < 2) k.tube(body, [[-size * 0.53, 0, 0.02], [-size * 0.53, -size * 0.5, 0.02], [size * 0.53, -size * 0.5, 0.02], [size * 0.53, 0, 0.02]], 0.008, { radial: 6 });
  });
}

// ───────────────────────────── Materials with patterns

/** Stalks lying mostly along the bale, later ones on top. The same pass paints the colour and the height. */
function stalks(c: Ctx, height: boolean): void {
  const r = rng(5);
  c.fillStyle = height ? '#000' : '#3d2f18'; c.fillRect(0, 0, 1, 1);
  c.lineCap = 'butt';
  const N = 6500;
  for (let i = 0; i < N; i++) {
    const v = i / N, x = r(), y = r(), l = 0.05 + r() * r() * 0.22, w = 0.0022 + r() * 0.0042;
    const a = (r() - 0.5) * (r() > 0.75 ? 2.6 : 0.7);
    const hue = 38 + r() * 9, sat = 22 + r() * 24, lum = 17 + v * 38 + r() * 13, bend = (r() - 0.5) * 0.03;
    const dx = Math.cos(a) * l, dy = Math.sin(a) * l;
    for (const ox of [-1, 0, 1]) for (const oy of [-1, 0, 1]) {
      const X = x + ox, Y = y + oy;
      if (X + l < 0 || X - l > 1 || Y + l < 0 || Y - l > 1) continue;
      for (const [k, off] of [[1, 0], [0.42, -0.24]] as const) {
        // a lit ridge on each stalk makes it round
        c.lineWidth = w * k;
        c.strokeStyle = height ? `rgb(${Math.round(40 + v * 150 + (k < 1 ? 50 : 0))} 0 0)` : `hsl(${hue} ${sat}% ${Math.min(78, lum + (k < 1 ? 9 : 0))}%)`;
        c.beginPath(); c.moveTo(X, Y + off * w); c.quadraticCurveTo(X + dx / 2 - dy * bend * 8, Y + dy / 2 + dx * bend * 8 + off * w, X + dx, Y + dy + off * w); c.stroke();
      }
    }
  }
}
const straw = (ctx: PrefabContext): THREE.MeshStandardMaterial => custom(ctx, 'straw', () => new THREE.MeshStandardMaterial({
  map: canvasTexture('straw', 1024, 1024, 1, 1, (c) => stalks(c, false), { repeat: true }),
  normalMap: reliefTexture('straw-n', 512, (c) => stalks(c, true), 0.012), roughness: 0.92,
}));
const treadMap = () => normalTexture('tread', 512, (x, y) => {
  // x around, y across the profile; blocks only on the running surface, letters and ribs on the walls
  const across = Math.abs(y - 0.5), soft = (d: number, w: number) => Math.min(1, Math.max(0, d / w));
  if (across > 0.2) return 0.62 + (across > 0.255 && across < 0.262 ? 0.12 : 0) + (across > 0.3 && across < 0.306 ? 0.1 : 0);
  const saw = (t: number) => Math.abs((((t % 1) + 1) % 1) - 0.5) * 2; // 1 at the seams of the period
  const lug = soft(1 - saw(x * 20 + (y > 0.5 ? 0.5 : 0) + across * 5) - 0.12, 0.1);
  const rib = soft(Math.abs(across - 0.085) - 0.007, 0.005) * soft(across - 0.006, 0.005);
  return 0.62 * Math.min(lug, rib);
}, 0.02);
const tyreMat = (ctx: PrefabContext, paint: string | null): THREE.MeshStandardMaterial => custom(ctx, `tyre ${paint}`, () => new THREE.MeshStandardMaterial({
  map: canvasTexture(`tyre ${paint}`, 512, 256, 1, 1, (c) => {
    c.fillStyle = paint ?? '#1b1b1c'; c.fillRect(0, 0, 1, 1);
    const r = rng(8);
    for (let i = 0; i < 260; i++) { c.fillStyle = r() > (paint ? 0.45 : 0.75) ? `rgba(28,27,26,${r() * (paint ? 0.55 : 0.2)})` : `rgba(150,130,100,${r() * 0.14})`; const w = 0.004 + r() * r() * 0.07; c.beginPath(); c.ellipse(r(), r(), w, w * (0.4 + r()), r() * 3, 0, 7); c.fill(); }
    // paint does not reach into the grooves
    if (paint) { c.strokeStyle = 'rgba(22,22,22,0.6)'; c.lineWidth = 0.004; for (let i = -1; i < 21; i++) for (const q of [0, 1]) { c.beginPath(); c.moveTo((i + (q ? 0 : 0.5)) / 20, 0.5); c.lineTo((i + (q ? 0 : 0.5) - 1) / 20, q ? 0.7 : 0.3); c.stroke(); } }
  }, { repeat: true }), normalMap: treadMap(), normalScale: new THREE.Vector2(1.2, 1.2), roughness: paint ? 0.66 : 0.88,
}));
function tyre(k: Kit, paint: string | null, R = 0.31, w = 0.2): void {
  const m = tyreMat(k.ctx, paint);
  const h = w / 2, ri = R * 0.63;
  k.lathe(m, k.detail === 2 ? [[ri, 0.02], [R * 0.95, 0], [R, h * 0.4], [R, w - h * 0.4], [R * 0.95, w], [ri, w - 0.02]]
    : [[ri + 0.012, w * 0.3], [ri, w * 0.2], [ri + 0.006, w * 0.11], [R * 0.74, w * 0.015], [R * 0.86, 0], [R * 0.945, w * 0.06], [R * 0.985, w * 0.15], [R, w * 0.3], [R * 1.003, w * 0.5], [R, w * 0.7], [R * 0.985, w * 0.85], [R * 0.945, w * 0.94], [R * 0.86, w], [R * 0.74, w * 0.985], [ri + 0.006, w * 0.89], [ri, w * 0.8], [ri + 0.012, w * 0.7]], 40, { uv: 0.62 });
  if (k.detail < 2) k.lathe(rubber(k.ctx), [[ri + 0.012, w * 0.7], [ri + 0.03, w * 0.6], [R * 0.93, w * 0.5], [ri + 0.03, w * 0.4], [ri + 0.012, w * 0.3]], 26);
}

const netMaterial = (ctx: PrefabContext, mesh: number, tint: string): THREE.MeshStandardMaterial => custom(ctx, `net ${mesh} ${tint}`, () => {
  const map = canvasTexture(`net ${tint}`, 256, 256, 4, 4, (c) => {
    c.clearRect(0, 0, 4, 4);
    c.strokeStyle = tint; c.lineWidth = 0.11;
    for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 4); c.moveTo(0, i); c.lineTo(4, i); c.stroke(); }
    c.fillStyle = tint;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { c.beginPath(); c.arc(i, j, 0.12, 0, 7); c.fill(); }
  }, { repeat: true }).clone();
  map.repeat.setScalar(1 / (4 * mesh));
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.85, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.forceSinglePass = true;
  return m;
}, { wind: true });

// ───────────────────────────── Digits

/** Solid letters from the stroke font, extruded along Z, centred on x = 0, baseline at y = 0. */
export function solidText(k: Kit, m: Mat, s: string, h: number, depth: number, weight = 1.3): number {
  const u = h / (6 + weight);
  const W = textWidth(s, weight) * h;
  let x = -W / 2 + (weight / 2) * u;
  const letters = s.toUpperCase();
  for (let n = 0; n < letters.length; n++) {
    const ch = letters[n]!;
    const g = glyph(ch);
    if (g) for (const st of g.s) k.extrude(m, strokeOutline(st, weight).map((p): P2 => [x + p[0] * u, h - (p[1] + weight / 2) * u]), depth, Math.min(depth * 0.12, u * 0.22));
    x += advance(ch, letters[n + 1]) * u;
  }
  return W;
}
/** Outline of a stroke with mitred joints. Closed strokes become a ring that is cut open at the start. */
function strokeOutline(st: readonly (readonly [number, number])[], w: number): P2[] {
  const first = st[0]!, prev = st[st.length - 2]!;
  // glyphs that close repeat their first segment for a clean canvas join, solids stop at the start point
  const closed = st.length > 3 && prev[0] === first[0] && prev[1] === first[1];
  const pts = closed ? st.slice(0, -1) : st;
  const n = pts.length;
  const L: P2[] = [], R: P2[] = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const a = i > 0 ? pts[i - 1]! : closed ? pts[n - 2]! : null, b = i < n - 1 ? pts[i + 1]! : closed ? pts[1]! : null;
    const d = (s: readonly [number, number], t: readonly [number, number]): P2 => { const l = Math.hypot(t[0] - s[0], t[1] - s[1]) || 1; return [(t[0] - s[0]) / l, (t[1] - s[1]) / l]; };
    const d0 = a ? d(a, p) : d(p, b!), d1 = b ? d(p, b) : d0;
    let mx = -(d0[1] + d1[1]), my = d0[0] + d1[0];
    const l = Math.hypot(mx, my) || 1;
    mx /= l; my /= l;
    const k = Math.min(2, 1 / Math.max(0.2, mx * -d0[1] + my * d0[0]));
    const e = closed ? 0 : i === 0 ? -w / 2 : i === n - 1 ? w / 2 : 0;
    const outer = p[1] <= 0 || p[1] >= 6 ? e : e * 0.2;
    const q: P2 = [p[0] + d0[0] * outer, p[1] + d0[1] * outer];
    L.push([q[0] + (mx * w * k) / 2, q[1] + (my * w * k) / 2]);
    R.push([q[0] - (mx * w * k) / 2, q[1] - (my * w * k) / 2]);
  }
  return [...L, ...R.reverse()];
}

// ───────────────────────────── Table top gear

/** Tri-blade seen from above, root at the hub, tip along +X. */
const PROP_BLADE: P2[] = [[0.003, -0.003], [0.014, -0.0062], [0.032, -0.0078], [0.05, -0.0062], [0.061, -0.0022], [0.0635, 0.0008], [0.06, 0.0034], [0.045, 0.0058], [0.025, 0.0064], [0.01, 0.0046], [0.003, 0.003]];
function gear(k: Kit, w: number, seed: number): void {
  const r = rng(seed);
  const dark = coat(k.ctx, '#1d1f22', { rough: 0.5 });
  const items: ((x: number, z: number) => void)[] = [
    // radio
    (x, z) => k.at([x, 0, z], (r() - 0.5) * 40, () => {
      const b = coat(k.ctx, '#2a2d33', { rough: 0.55 });
      k.box(b, [0.19, 0.035, 0.15], [0, 0.03, 0], 0.012); k.box(b, [0.21, 0.028, 0.07], [0, 0.028, 0.02], 0.012);
      if (k.detail < 2) {
        for (const s of [-1, 1]) { k.lathe2(steel(k.ctx), [s * 0.05, 0.047, -0.01], [[0.021, 0], [0.021, 0.003], [0.006, 0.004], [0.004, 0.022], [0.006, 0.026], [0, 0.027]]); k.rod(dark, [s * 0.075, 0.045, -0.06], [s * 0.075, 0.062, -0.066], 0.003, 6); }
        k.box(coat(k.ctx, '#0a1a22', { rough: 0.12 }), [0.055, 0.002, 0.03], [0, 0.049, 0.045], 0.0005);
        k.rod(dark, [0, 0.045, -0.07], [0.02, 0.1, -0.13], 0.005, 8);
      }
    }),
    // goggles
    (x, z) => k.at([x, 0, z], (r() - 0.5) * 60, () => {
      const g = coat(k.ctx, '#e7e6e1', { rough: 0.4 });
      k.box(g, [0.17, 0.085, 0.075], [0, 0.045, 0], 0.024); k.box(dark, [0.15, 0.065, 0.03], [0, 0.045, 0.045], 0.012);
      if (k.detail < 2) { for (const s of [-1, 1]) k.rod(dark, [s * 0.07, 0.08, -0.02], [s * 0.1, 0.15, -0.03], 0.006, 8); k.tube(canvasCloth(k.ctx, '#c8202f'), curve([[-0.085, 0.045, 0.02], [-0.115, 0.032, 0.09], [-0.05, 0.022, 0.165], [0.05, 0.022, 0.17], [0.115, 0.032, 0.1], [0.085, 0.045, 0.02]], k.detail ? 10 : 26), 0.011, { radial: 8 }); }
    }),
    // battery packs
    (x, z) => { for (let i = 0; i < 4; i++) k.at([x + (i % 2) * 0.045, Math.floor(i / 2) * 0.036, z + r() * 0.01], (r() - 0.5) * 16, () => { k.box(coat(k.ctx, ['#1e5fb4', '#2b2d31', '#c8431f', '#2b2d31'][i]!, { rough: 0.45 }), [0.038, 0.034, 0.078], [0, 0.018, 0], 0.004); if (k.detail === 0) k.box(coat(k.ctx, '#e9b41d', { rough: 0.5 }), [0.016, 0.008, 0.018], [0.004, 0.024, -0.052], 0.002); }); },
    // charger
    (x, z) => k.at([x, 0, z], (r() - 0.5) * 30, () => {
      k.box(dark, [0.14, 0.06, 0.12], [0, 0.034, 0], 0.006);
      k.quadUp(custom(k.ctx, 'charger', () => { const map = canvasTexture('charger', 128, 80, 1.6, 1, (c) => { c.fillStyle = '#04141c'; c.fillRect(0, 0, 1.6, 1); c.strokeStyle = '#5fe0ff'; text(c, '16.62V', 0.1, 0.32, 0.26); c.strokeStyle = '#ffb545'; text(c, '6.0A 1480', 0.1, 0.72, 0.18); }); return new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 1.6, roughness: 0.15 }); }), 0.09, 0.055, [0, 0.0645, 0]);
      if (k.detail < 2) k.tube(coat(k.ctx, '#b3201a', { rough: 0.5 }), [[0.07, 0.03, 0], [0.13, 0.01, 0.02], [0.16, 0.012, 0.09]], 0.003, { radial: 5 });
    }),
    // tool box
    (x, z) => k.at([x, 0, z], (r() - 0.5) * 20, () => { const b = coat(k.ctx, '#c2471d', { rough: 0.48 }); k.box(b, [0.3, 0.12, 0.17], [0, 0.062, 0], 0.012); k.box(dark, [0.3, 0.035, 0.17], [0, 0.142, 0], 0.012); if (k.detail < 2) { k.tube(dark, [[-0.07, 0.155, 0], [-0.07, 0.185, 0], [0.07, 0.185, 0], [0.07, 0.155, 0]], 0.007, { radial: 8 }); for (const s of [-1, 1]) k.box(steel(k.ctx), [0.022, 0.04, 0.008], [s * 0.09, 0.115, 0.087], 0.002); } }),
    // spare propellers and a bottle
    (x, z) => { for (let i = 0; i < 3; i++) k.at([x, 0.002 + i * 0.006, z], i * 47, () => { for (let b = 0; b < 3; b++) k.at([0, 0.003, 0], [-90 + 9, b * 120, 0], () => k.extrude(coat(k.ctx, '#19b6d8', { rough: 0.25 }), PROP_BLADE, 0.0014, 0.0003)); k.lathe(coat(k.ctx, '#19b6d8', { rough: 0.25 }), [[0.0026, 0], [0.0065, 0], [0.0065, 0.0058], [0.0026, 0.0058]], 12); }); k.at([x + 0.12, 0, z - 0.06], null, () => { k.lathe(coat(k.ctx, '#5fa6c9', { rough: 0.15 }), [[0, 0], [0.032, 0], [0.034, 0.01], [0.034, 0.15], [0.026, 0.185], [0.013, 0.2], [0.013, 0.215]], 16); k.lathe(coat(k.ctx, '#f0efe9', { rough: 0.4 }), [[0.015, 0.21], [0.015, 0.228], [0, 0.229]], 12); }); },
  ];
  const n = Math.min(items.length, Math.max(3, Math.floor(w / 0.3)));
  const start = Math.floor(r() * items.length);
  for (let i = 0; i < n; i++) items[(start + i) % items.length]!(-w / 2 + 0.2 + ((w - 0.4) * i) / Math.max(1, n - 1), (r() - 0.5) * 0.26);
}
function foldingTable(k: Kit, w: number, d: number, h: number): void {
  const top = coat(k.ctx, '#d9d8d2', { rough: 0.52 }), m = steel(k.ctx);
  k.box(top, [w, 0.042, d], [0, h - 0.021, 0], 0.012);
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.24);
    k.tube(m, [[x, h - 0.04, -d / 2 + 0.08], [x, 0.02, -d / 2 + 0.05], [x, 0.02, d / 2 - 0.05], [x, h - 0.04, d / 2 - 0.08]], 0.0125, { radial: 10 });
    k.rod(m, [x, h * 0.55, -d / 2 + 0.07], [x, h * 0.55, d / 2 - 0.07], 0.01, 8);
    k.rod(m, [x, h * 0.55, 0], [x - s * 0.34, h - 0.045, 0], 0.008, 8);
    if (k.detail === 0) for (const z of [-1, 1]) k.solidRod('metal', [x, 0, z * (d / 2 - 0.05)], [x, h, z * (d / 2 - 0.05)], 0.0125);
  }
  if (k.detail === 0) k.solidBox('plastic', [w, 0.042, d], [0, h - 0.021, 0]);
}
function chair(k: Kit, pos: Vec3, yaw: number, col: string): void {
  k.at(pos, yaw, () => {
    const m = coat(k.ctx, '#3a3d41', { rough: 0.5, metal: 0.5 }), c = canvasCloth(k.ctx, col);
    for (const s of [-1, 1]) { k.rod(m, [s * 0.25, 0.01, 0.24], [s * 0.25, 0.62, -0.22], 0.009, 8); k.rod(m, [s * 0.25, 0.01, -0.24], [s * 0.25, 0.62, 0.22], 0.009, 8); k.rod(m, [s * 0.25, 0.4, -0.2], [s * 0.25, 0.9, -0.3], 0.009, 8); k.box(coat(k.ctx, '#1d1f22', { rough: 0.8 }), [0.045, 0.015, 0.46], [s * 0.25, 0.625, 0], 0.005); }
    k.cloth(c, 8, 6, (u, v) => [(u - 0.5) * 0.5, 0.42 - 0.05 * Math.sin(u * Math.PI) + 0.03 * v, 0.22 - v * 0.44]);
    k.cloth(c, 8, 6, (u, v) => [(u - 0.5) * 0.5, 0.46 + v * 0.42, -0.22 - v * 0.08 - 0.04 * Math.sin(u * Math.PI)]);
    if (k.detail === 0) k.solidBox('fabric', [0.5, 0.88, 0.5], [0, 0.44, 0]);
  });
}

// ───────────────────────────── Definitions

const GLOW_PARAMS = [color('color', 'Colour', 'Renk', '#19c8ff'), num('brightness', 'Brightness', 'Parlaklık', 1, 0, 3, 0.05)];
const glowMat = (ctx: PrefabContext, c: string, b: number): THREE.MeshStandardMaterial => ctx.plain({ color: c, roughness: 0.4, emissive: c, emissiveIntensity: Math.round(b * 30) / 10 });

export const FIELD: PrefabDef[] = [
  {
    id: 'truss', name: { en: 'Truss', tr: 'Kafes kiriş' }, category: 'structure', tags: ['truss', 'metal'],
    params: [num('length', 'Length (m)', 'Uzunluk (m)', 3, 0.5, 20, 0.5), select('direction', 'Direction', 'Yön', 'x', [['x', 'Lying', 'Yatay'], ['y', 'Standing', 'Dikey']]), num('size', 'Section (m)', 'Kesit (m)', 0.29, 0.2, 0.6, 0.01)],
    build(ctx, p) {
      const k = new Kit(ctx);
      const L = N(p, 'length'), s = N(p, 'size');
      if (S(p, 'direction') === 'y') { k.lods(() => { truss(k, [0, 0.012, 0], [0, 0, 90], L, s); plate(k, [0, 0, 0], s + 0.3); }, 18, 60); }
      else k.lods(() => truss(k, [-L / 2, s / 2, 0], null, L, s), 18, 60);
      return k.finish();
    },
  },
  {
    id: 'finish_arch', name: { en: 'Start / finish arch', tr: 'Başlangıç / bitiş kemeri' }, category: 'gate', tags: ['gate', 'race', 'finish', 'large', 'truss'],
    params: [num('width', 'Opening width (m)', 'Açıklık genişliği (m)', 6, 3, 16, 0.5), num('height', 'Opening height (m)', 'Açıklık yüksekliği (m)', 3.5, 2, 9, 0.1), color('color', 'Colour', 'Renk', '#14181d'), color('accent', 'Second colour', 'İkinci renk', '#f26a1b'), sponsor('airmode'), select('text', 'Text', 'Yazı', 'START / FINISH', [['START / FINISH', 'Start / finish', 'Başlangıç / bitiş'], ['START', 'Start', 'Başlangıç'], ['FINISH', 'Finish', 'Bitiş'], ['', 'Sponsor only', 'Sadece sponsor']]), bool('lights', 'Flood lights', 'Projektörler', false)],
    build(ctx, p) {
      const k = new Kit(ctx);
      const w = N(p, 'width'), h = N(p, 'height'), s = 0.29;
      const [c1, c2, label, on] = [S(p, 'color'), S(p, 'accent'), S(p, 'text'), B(p, 'lights')];
      const X = w / 2 + 0.2, bh = Math.min(1.1, 0.55 + w * 0.06), W = w + 0.86;
      const outer = { x0: -W / 2, x1: W / 2, y0: h, y1: h + bh };
      const key = `finish ${W} ${bh} ${c1} ${c2} ${label} ${S(p, 'sponsor')}`;
      const b = brand(S(p, 'sponsor'));
      const mat = clothMaterial(ctx, key, canvasTexture(key, 2048, Math.max(128, Math.round((2048 * bh) / W / 4) * 4), W, bh, (c: Ctx) => {
        c.fillStyle = c1; c.fillRect(0, 0, W, bh);
        checker(c, 0, bh * 0.86, W, bh * 0.14, bh * 0.07); checker(c, 0, 0, W, bh * 0.14, bh * 0.07);
        c.fillStyle = c2; c.fillRect(0, bh * 0.14, W, bh * 0.02); c.fillRect(0, bh * 0.84, W, bh * 0.02);
        if (label) { c.strokeStyle = inkOn(c1); text(c, label, W / 2, bh * 0.5, bh * 0.4, { align: 'center', slant: 0.16, maxWidth: W * 0.52 }); for (const q of [-1, 1]) logo(c, q < 0 ? b : BRANDS[(BRANDS.indexOf(b) + 2) % BRANDS.length]!, W / 2 + q * W * 0.385, bh * 0.5, bh * 0.2, c2, { maxWidth: W * 0.17 }); }
        else logo(c, b, W / 2, bh * 0.5, bh * 0.4, inkOn(c1), { maxWidth: W * 0.7, tag: true });
        weather(c, W, bh, 0.4, false);
        hem(c, 0, 0, W, bh, 0.035);
      }), [W, bh]);
      const legH = h - 0.55;
      const leg = { x0: -0.2, x1: 0.2, y0: 0.35, y1: 0.35 + legH };
      const legMat = (q: number) => { const o = BRANDS[(BRANDS.indexOf(b) + 1 + q * 3) % BRANDS.length]!; const kk = `finish-leg ${legH} ${c1} ${c2} ${o.id}`; return clothMaterial(ctx, kk, canvasTexture(kk, 160, 1024, 0.4, legH, (c: Ctx) => { c.fillStyle = c2; c.fillRect(0, 0, 0.4, legH); c.fillStyle = c1; for (let y = legH; y > legH * 0.7; y -= 0.22) { c.beginPath(); c.moveTo(0, y); c.lineTo(0.2, y - 0.12); c.lineTo(0.4, y); c.lineTo(0.4, y - 0.1); c.lineTo(0.2, y - 0.22); c.lineTo(0, y - 0.1); c.fill(); } c.save(); c.translate(0.2, legH * 0.38); c.rotate(-Math.PI / 2); logo(c, o, 0, 0, 0.15, inkOn(c2), { maxWidth: legH * 0.6 }); c.restore(); weather(c, 0.4, legH, 0.6); hem(c, 0, 0, 0.4, legH, 0.025); }), [0.4, legH]); };
      k.lods(() => {
        const top = h + bh / 2;
        for (const q of [-1, 1]) {
          truss(k, [q * X, 0.012, 0], [0, 0, 90], top + 0.15, s);
          plate(k, [q * X, 0, 0], 0.8);
          for (const z of [-1, 1]) { k.rod(alu(ctx), [q * X, 1.5, z * 0.13], [q * X, 0.03, z * 0.95], 0.024, 10); if (k.detail === 0) k.solidRod('metal', [q * X, 1.5, z * 0.13], [q * X, 0.03, z * 0.95], 0.024); k.box(coat(ctx, '#8f908c', { rough: 0.95 }), [0.5, 0.22, 0.34], [q * X, 0.11, z * 0.82], 0.02); if (k.detail === 0) k.solidBox('concrete', [0.5, 0.22, 0.34], [q * X, 0.11, z * 0.82]); }
          for (const z of [1, -1]) k.at([q * X, 0, z * (s / 2 + 0.024)], z > 0 ? 0 : 180, () => panel(k, legMat(q > 0 ? 1 : 0), leg, leg, { tube: 0.012, folds: 0.5 }));
        }
        truss(k, [-X + s / 2, top, 0], null, 2 * X - s, s);
        for (const z of [1, -1]) k.at([0, 0, z * (s / 2 + 0.03)], z > 0 ? 0 : 180, () => panel(k, mat, outer, outer, { tube: 0.014, folds: 0.8 }));
        const heads = Math.max(2, Math.round(w / 2.5));
        for (let i = 0; i < heads; i++) { const x = -w / 2 + (w * (i + 0.5)) / heads; for (const z of [1, -1]) flood(k, [x, h + bh + 0.24, z * 0.2], [-48, z > 0 ? 180 : 0, 0], 0.26, on); k.rod(steel(ctx), [x, top + s / 2 - 0.02, 0], [x, h + bh + 0.14, 0], 0.017, 8); k.rod(steel(ctx), [x, h + bh + 0.14, -0.27], [x, h + bh + 0.14, 0.27], 0.014, 8); }
        // timing receiver under the beam
        if (k.detail < 2) { k.box(coat(ctx, '#1c1f22', { rough: 0.5 }), [0.26, 0.12, 0.16], [0, h - 0.07, 0], 0.01); k.rod(rubber(ctx), [0.09, h - 0.12, 0], [0.09, h - 0.24, 0], 0.006, 8); }
      }, 30, 110);
      if (on) for (const q of [-1, 1]) for (const z of [-1, 1]) k.light({ type: 'spot', pos: [(q * w) / 4, h + bh + 0.1, z * 0.4], dir: [0, -0.74, z * 0.67], color: '#fff3df', intensity: 7, range: 22, angle: 95, realtime: true, bake: true });
      k.opening([0, h / 2, 0], [w, h]);
      return k.finish();
    },
  },
  {
    id: 'start_podium', name: { en: 'Start blocks', tr: 'Kalkış podyumu' }, category: 'race', tags: ['start', 'podium'],
    params: [num('count', 'Pilots', 'Pilot sayısı', 6, 1, 12, 1), num('spacing', 'Spacing (m)', 'Aralık (m)', 0.9, 0.5, 3, 0.05), num('tilt', 'Launch angle (deg)', 'Kalkış açısı (derece)', 35, 0, 70, 5), color('color', 'Colour', 'Renk', '#f26a1b'), sponsor('airmode')],
    needs: () => ({ textures: ['plywood'] }),
    build(ctx, p) {
      const k = new Kit(ctx);
      const n = Math.round(N(p, 'count')), d = N(p, 'spacing'), tilt = N(p, 'tilt'), c1 = S(p, 'color');
      const W = n * d + 0.3, H = 0.32, D = 1.1;
      const wood = ctx.material('plywood');
      const key = `podium ${W} ${c1} ${S(p, 'sponsor')}`;
      const front = printed(ctx, key, canvasTexture(key, 2048, Math.max(64, Math.round((2048 * H) / W / 4) * 4), W, H, (c) => {
        c.fillStyle = '#15181c'; c.fillRect(0, 0, W, H); hazard(c, 0, H * 0.86, W, H * 0.14, 0.06, c1, '#15181c');
        const m = Math.max(1, Math.round(W / 2.4));
        for (let i = 0; i < m; i++) logo(c, i % 2 ? BRANDS[(i + 2) % BRANDS.length]! : brand(S(p, 'sponsor')), (W * (i + 0.5)) / m, H * 0.43, H * 0.34, i % 2 ? '#e9e9e4' : c1, { maxWidth: (W / m) * 0.8 });
        weather(c, W, H, 0.8);
      }), { rough: 0.5 });
      k.lods(() => {
        k.box(wood, [W, 0.024, D], [0, H - 0.012, 0], 0.004, null, 0.3);
        k.box(alu(ctx), [W + 0.012, 0.045, 0.02], [0, H - 0.028, -D / 2], 0.004);
        k.at([0, H / 2 - 0.012, -D / 2 + 0.01], [0, 180, 0], () => k.quad(front, W, H - 0.03));
        k.at([0, H / 2 - 0.012, D / 2 - 0.01], null, () => k.quad(front, W, H - 0.03));
        for (const s of [-1, 1]) k.box(coat(ctx, '#15181c', { rough: 0.6 }), [0.02, H - 0.03, D - 0.02], [s * (W / 2 - 0.01), H / 2 - 0.012, 0], 0.003);
        for (let i = 0; i < n; i++) {
          const x = (i - (n - 1) / 2) * d;
          // tilted stand: nose points up the course (-Z), tail down
          k.at([x, H, 0.06], null, () => {
            const a = coat(ctx, '#24272b', { rough: 0.45 });
            k.box(a, [0.3, 0.012, 0.34], [0, 0.006, 0], 0.003);
            const lift = Math.sin((tilt * Math.PI) / 180) * 0.13 + 0.035;
            k.at([0, lift, 0], [tilt, 0, 0], () => {
              for (const s of [-1, 1]) k.box(a, [0.022, 0.014, 0.27], [s * 0.052, 0, 0], 0.003);
              for (const z of [-0.1, 0.1]) k.box(a, [0.13, 0.012, 0.02], [0, -0.008, z], 0.003);
              for (const s of [-1, 1]) k.box(foam(ctx, c1), [0.022, 0.012, 0.09], [s * 0.052, 0.013, 0.02], 0.003);
            });
            if (k.detail < 2) { k.rod(steel(ctx), [0, 0.01, -0.09], [0, lift + Math.sin((tilt * Math.PI) / 180) * 0.09, -0.09 * Math.cos((tilt * Math.PI) / 180)], 0.006, 8); }
          });
          const nk = `pilot ${i + 1} ${c1}`;
          k.at([x, H, D / 2 - 0.12], [-32, 0, 0], () => k.quad(printed(ctx, nk, canvasTexture(nk, 128, 96, 0.24, 0.18, (c) => { c.fillStyle = c1; c.fillRect(0, 0, 0.24, 0.18); c.strokeStyle = inkOn(c1); text(c, String(i + 1), 0.12, 0.09, 0.115, { align: 'center', weight: 1.4 }); weather(c, 0.24, 0.18, 0.6, false); }), { double: true }), 0.24, 0.18, [0, 0.1, 0]));
        }
      }, 14, 50);
      k.solidBox('wood', [W, H, D], [0, H / 2, 0]);
      for (let i = 0; i < n; i++) k.solidBox('plastic', [0.13, 0.02, 0.28], [(i - (n - 1) / 2) * d, H + Math.sin((tilt * Math.PI) / 180) * 0.13 + 0.03, 0.06], [tilt, 0, 0]);
      return k.finish();
    },
  },
  {
    id: 'pad_launch', name: { en: 'Launch pad H', tr: 'Kalkış pisti H' }, category: 'race', tags: ['pad', 'start', 'training'],
    params: [num('diameter', 'Diameter (m)', 'Çap (m)', 1.1, 0.4, 5, 0.05), color('color', 'Colour', 'Renk', '#f26a1b'), color('accent', 'Second colour', 'İkinci renk', '#16365c')],
    build(ctx, p) {
      const k = new Kit(ctx);
      const d = N(p, 'diameter'), R = d / 2, [c1, c2] = [S(p, 'color'), S(p, 'accent')];
      const key = `pad ${c1} ${c2}`;
      const m = clothMaterial(ctx, key, canvasTexture(key, 1024, 1024, 2, 2, (c) => {
        c.fillStyle = c2; c.fillRect(0, 0, 2, 2);
        c.fillStyle = c1; c.beginPath(); c.arc(1, 1, 0.92, 0, 7); c.fill();
        c.lineWidth = 0.05; c.strokeStyle = '#f3f2ec'; c.beginPath(); c.arc(1, 1, 0.8, 0, 7); c.stroke();
        c.strokeStyle = '#f3f2ec'; text(c, 'H', 1, 1, 0.86, { align: 'center', weight: 1.35 });
        for (let i = 0; i < 4; i++) { c.save(); c.translate(1, 1); c.rotate((i * Math.PI) / 2); c.fillStyle = '#f3f2ec'; c.beginPath(); c.moveTo(-0.06, -0.62); c.lineTo(0.06, -0.62); c.lineTo(0, -0.72); c.fill(); c.restore(); }
        c.lineWidth = 0.004; c.strokeStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(1, 1, 0.96, 0, 7); c.stroke();
        weather(c, 2, 2, 0.9, false);
      }), [d, d], { roughness: 0.62, normal: 0.7 });
      k.lods(() => {
        // Lies on the ground, folds lift it a few millimetres
        k.disc(m, R, 0.007, 40, (x, z) => 0.004 * Math.abs(Math.sin(x * 9 / d + 1)) * Math.abs(Math.sin(z * 7 / d)));
        if (k.detail < 2) { k.at([0, 0.006, 0], [90, 0, 0], () => k.torus(coat(ctx, c2, { rough: 0.7 }), R, 0.007, 48, 6)); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.rod(steel(ctx), [Math.cos(a) * (R + 0.005), 0.012, Math.sin(a) * (R + 0.005)], [Math.cos(a) * (R + 0.05), 0.006, Math.sin(a) * (R + 0.05)], 0.003, 6); } }
      }, 12, 40);
      k.solidRod('fabric', [0, 0, 0], [0, 0.008, 0], R);
      return k.finish();
    },
  },
  {
    id: 'pad_landing', name: { en: 'Landing target', tr: 'İniş hedefi' }, category: 'training', tags: ['pad', 'training', 'target'],
    params: [num('size', 'Size (m)', 'Ölçü (m)', 3, 0.6, 12, 0.1), color('color', 'Colour', 'Renk', '#c8202f')],
    build(ctx, p) {
      const k = new Kit(ctx);
      const s = N(p, 'size'), c1 = S(p, 'color');
      const key = `landing ${c1}`;
      const m = clothMaterial(ctx, key, canvasTexture(key, 1024, 1024, 2, 2, (c) => {
        c.fillStyle = '#eceae3'; c.fillRect(0, 0, 2, 2);
        for (const [r, f] of [[0.94, c1], [0.76, '#eceae3'], [0.58, c1], [0.4, '#eceae3'], [0.2, c1]] as const) { c.fillStyle = f; c.beginPath(); c.arc(1, 1, r, 0, 7); c.fill(); }
        c.strokeStyle = '#15181c';
        for (const [r, n] of [[0.85, 25], [0.67, 50], [0.49, 75], [0.3, 100]] as const) for (const q of [0, Math.PI]) { c.save(); c.translate(1, 1); c.rotate(q); c.strokeStyle = r === 0.85 || r === 0.49 ? '#f6f5ef' : '#15181c'; text(c, String(n), 0, -r, 0.085, { align: 'center' }); c.restore(); }
        c.strokeStyle = '#f6f5ef'; text(c, 'H', 1, 1, 0.2, { align: 'center', weight: 1.4 });
        c.lineWidth = 0.012; c.strokeStyle = '#15181c'; c.strokeRect(0.02, 0.02, 1.96, 1.96);
        weather(c, 2, 2, 1, false);
        hem(c, 0, 0, 2, 2, 0.05);
      }), [s, s], { roughness: 0.7, normal: 0.7 });
      k.lods(() => {
        k.at([0, 0, 0], [-90, 0, 0], () => k.cloth(m, 14, 14, (u, v) => [(u - 0.5) * s, (v - 0.5) * s, 0.008 + 0.006 * Math.abs(Math.sin(u * 7 + v * 3) * Math.sin(v * 8 - u * 2)) * Math.sin(u * Math.PI) * Math.sin(v * Math.PI)]));
        if (k.detail < 2) for (const x of [-1, 1]) for (const z of [-1, 1]) k.rod(steel(ctx), [x * (s / 2 - 0.04), 0.016, z * (s / 2 - 0.04)], [x * (s / 2 - 0.04), -0.05, z * (s / 2 - 0.04)], 0.012, 8);
      }, 14, 45);
      k.solidBox('fabric', [s, 0.01, s], [0, 0.005, 0]);
      return k.finish();
    },
  },
  {
    id: 'target_rings', name: { en: 'Target rings', tr: 'Hedef halkaları' }, category: 'training', tags: ['training', 'target'],
    params: [num('size', 'Outer diameter (m)', 'Dış çap (m)', 4, 1, 12, 0.1), num('count', 'Rings', 'Halka sayısı', 3, 1, 5, 1), color('color', 'Colour', 'Renk', '#f2c21a'), color('accent', 'Second colour', 'İkinci renk', '#f4f2ea')],
    build(ctx, p) {
      const k = new Kit(ctx);
      const R = N(p, 'size') / 2, n = Math.round(N(p, 'count')), t = 0.032;
      k.lods(() => {
        for (let i = 0; i < n; i++) {
          const r = (R * (n - i)) / n - t;
          k.at([0, t, 0], [90, 0, 0], () => { const q = Math.max(6, Math.round((r * 6.28) / 0.9 / 2) * 2); for (let j = 0; j < q; j++) k.torus(foam(ctx, j % 2 ? S(p, 'color') : S(p, 'accent')), r, t, Math.max(2, Math.round(72 / q)), 10, (Math.PI * 2) / q - 0.01, (j / q) * Math.PI * 2); });
        }
        k.lathe(rubber(ctx), [[0, 0], [0.16, 0], [0.165, 0.01], [0.13, 0.02], [0.05, 0.026], [0, 0.027]], 24);
      }, 14, 45);
      for (let i = 0; i < n; i++) { const r = (R * (n - i)) / n - t; k.solidPath('foam', Array.from({ length: 20 }, (_, j): Vec3 => [Math.cos((j / 20) * 6.2832) * r, t, Math.sin((j / 20) * 6.2832) * r]), t, true); }
      return k.finish();
    },
  },
  {
    id: 'training_ring', name: { en: 'Floating ring', tr: 'Havada duran halka' }, category: 'training', tags: ['training', 'gate', 'light'],
    params: [num('diameter', 'Inner diameter (m)', 'İç çap (m)', 2.2, 0.5, 10, 0.1), num('height', 'Centre height (m)', 'Merkez yüksekliği (m)', 2.5, 0.4, 60, 0.1), ...GLOW_PARAMS, bool('arrow', 'Direction arrows', 'Yön okları', true)],
    build(ctx, p) {
      const k = new Kit(ctx);
      const R = N(p, 'diameter') / 2, cy = Math.max(N(p, 'height'), R + 0.1), c1 = S(p, 'color'), b = N(p, 'brightness');
      const spin = k.node((t, out) => { out.makeRotationZ(t * 0.35).setPosition(0, cy, 0); });
      k.lods(() => {
        const glow = glowMat(ctx, c1, b), shell = coat(ctx, '#e9eaec', { rough: 0.3 });
        k.at([0, cy, 0], null, () => { k.torus(shell, R + 0.05, 0.035, 64, 14); for (const z of [-1, 1]) k.at([0, 0, z * 0.03], null, () => k.noShadow(() => k.torus(glow, R + 0.035, 0.012, 64, 8))); });
        if (B(p, 'arrow') && k.detail < 2) k.inNode(spin, () => { for (let i = 0; i < 4; i++) k.at([0, 0, 0], [0, 0, i * 90], () => k.at([0, R + 0.2, 0], [-90, 0, 0], () => k.noShadow(() => k.extrude(glow, [[-0.09, -0.12], [0, 0.0], [0.09, -0.12], [0.09, -0.02], [0, 0.12], [-0.09, -0.02]], 0.02, 0.004)))); });
      }, 26, 90);
      k.solidPath('foam', Array.from({ length: 20 }, (_, i): Vec3 => { const a = (i / 20) * Math.PI * 2; return [Math.cos(a) * (R + 0.05), cy + Math.sin(a) * (R + 0.05), 0]; }), 0.035, true);
      if (b > 0) k.light({ type: 'point', pos: [0, cy, 0], color: c1, intensity: 1.6 * b * Math.min(2, R), range: 7, realtime: true, bake: false });
      k.opening([0, cy, 0], [R * 1.86, R * 1.86]);
      return k.finish();
    },
  },
  {
    id: 'hover_box', name: { en: 'Hover zone', tr: 'Havada durma alanı' }, category: 'training', tags: ['training', 'zone', 'light'],
    params: [num('size', 'Size (m)', 'Ölçü (m)', 2, 0.4, 20, 0.1), num('height', 'Centre height (m)', 'Merkez yüksekliği (m)', 2, 0.3, 60, 0.1), ...GLOW_PARAMS],
    build(ctx, p) {
      const k = new Kit(ctx);
      const h = N(p, 'size') / 2, cy = Math.max(N(p, 'height'), h + 0.03), l = h * 0.36;
      k.lods(() => k.noShadow(() => {
        const g = glowMat(ctx, S(p, 'color'), N(p, 'brightness'));
        for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
          const c: Vec3 = [x * h, cy + y * h, z * h];
          const r = Math.min(0.016, h * 0.02);
          k.rod(g, c, [c[0] - x * l, c[1], c[2]], r, 8); k.rod(g, c, [c[0], c[1] - y * l, c[2]], r, 8); k.rod(g, c, [c[0], c[1], c[2] - z * l], r, 8);
          k.lathe2(g, [c[0], c[1] - r * 1.6, c[2]], [[0, 0], [r * 1.2, r * 0.5], [r * 1.6, r * 1.6], [r * 1.2, r * 2.7], [0, r * 3.2]]);
        }
      }), 30, 100);
      k.bounds.set(new THREE.Vector3(-h, cy - h, -h), new THREE.Vector3(h, cy + h, h));
      return k.finish();
    },
  },
  {
    id: 'float_number', name: { en: 'Floating number', tr: 'Havada duran numara' }, category: 'training', tags: ['training', 'number', 'sign'],
    params: [num('value', 'Number', 'Sayı', 1, 0, 99, 1), num('size', 'Digit height (m)', 'Rakam yüksekliği (m)', 0.8, 0.1, 6, 0.05), num('height', 'Height above ground (m)', 'Yerden yükseklik (m)', 3, 0, 60, 0.1), color('color', 'Colour', 'Renk', '#ffb21a'), bool('glow', 'Luminous', 'Işıklı', true), bool('turn', 'Turns slowly', 'Yavaşça döner', false)],
    build(ctx, p) {
      const k = new Kit(ctx);
      const s = N(p, 'size'), y = N(p, 'height'), turn = B(p, 'turn');
      const body = B(p, 'glow') ? glowMat(ctx, S(p, 'color'), 0.2) : coat(ctx, S(p, 'color'), { rough: 0.4 });
      const node = k.node((t, out) => { out.makeRotationY(turn ? t * 0.8 : Math.sin(t * 0.9) * 0.22).setPosition(0, y + Math.sin(t * 1.4) * s * 0.05, 0); });
      k.lods(() => k.inNode(node, () => k.noShadow(() => solidText(k, body, String(Math.round(N(p, 'value'))), s, s * 0.2))), 40, 120);
      const w = textWidth(String(Math.round(N(p, 'value'))), 1.3) * s;
      k.bounds.set(new THREE.Vector3(-w / 2, y - s * 0.05, -w / 2), new THREE.Vector3(w / 2, y + s * 1.05, w / 2));
      return k.finish();
    },
  },
  {
    id: 'barrier_tape', name: { en: 'Barrier tape', tr: 'Emniyet şeridi' }, category: 'race', tags: ['fence', 'barrier'],
    params: [num('length', 'Length (m)', 'Uzunluk (m)', 8, 1, 60, 0.5), num('height', 'Post height (m)', 'Direk yüksekliği (m)', 1.05, 0.5, 2, 0.05), num('lines', 'Lines', 'Şerit sayısı', 2, 1, 3, 1), color('color', 'Colour', 'Renk', '#d22b22')],
    build(ctx, p) {
      const k = new Kit(ctx);
      const L = N(p, 'length'), H = N(p, 'height'), n = Math.max(1, Math.round(L / 2.5)), d = L / n, c1 = S(p, 'color');
      const key = `tape ${c1}`;
      const m = custom(ctx, key, () => { const map = canvasTexture(key, 256, 64, 0.32, 0.08, (c) => { hazard(c, 0, 0, 0.32, 0.08, 0.08, c1, '#efeee8'); }, { repeat: true }); return new THREE.MeshStandardMaterial({ map, roughness: 0.42, side: THREE.DoubleSide }); }, { wind: true });
      k.lods(() => {
        for (let i = 0; i <= n; i++) {
          const x = -L / 2 + i * d;
          k.rod(coat(ctx, '#e4e1d8', { rough: 0.45 }), [x, -0.1, 0], [x, H, 0], 0.011, 8);
          if (k.detail < 2) { k.lathe2(coat(ctx, c1, { rough: 0.4 }), [x, H - 0.005, 0], [[0.016, 0], [0.017, 0.02], [0.01, 0.034], [0, 0.037]]); for (let q = 0; q < N(p, 'lines'); q++) k.box(coat(ctx, c1, { rough: 0.5 }), [0.034, 0.03, 0.034], [x, H - 0.09 - q * 0.36, 0], 0.004); }
        }
        for (let i = 0; i < n; i++) for (let q = 0; q < N(p, 'lines'); q++) {
          const y = H - 0.09 - q * 0.36, sd = i * 3.7 + q * 1.9;
          k.cloth(m, 14, 1, (u, v) => { const sag = 4 * u * (1 - u); const tw = sag * (0.5 * Math.sin(u * 7 + sd) + 0.35 * Math.sin(u * 15 + sd * 2)); return [-L / 2 + (i + u) * d, y - 0.05 * sag * (1 + 0.4 * Math.sin(sd)) + (v - 0.5) * 0.075 * Math.cos(tw), 0.012 + (v - 0.5) * 0.075 * Math.sin(tw) + 0.02 * sag * Math.sin(sd)]; }, { uv: [0, 0, d / 0.32, 1], wind: (u) => [0.03 * Math.sin(u * Math.PI), Math.sin(u * Math.PI)], phase: (sd % 7) / 7 });
        }
      }, 16, 55);
      for (let i = 0; i <= n; i++) k.solidRod('plastic', [-L / 2 + i * d, 0, 0], [-L / 2 + i * d, H, 0], 0.011);
      for (let i = 0; i < n; i++) for (let q = 0; q < N(p, 'lines'); q++) {
        const y = H - 0.09 - q * 0.36, sag = 0.05 * (1 + 0.4 * Math.sin(i * 3.7 + q * 1.9)), x = -L / 2 + i * d;
        k.solidBar('fabric', [[x, y, 0.012], [x + d * 0.25, y - sag * 0.75, 0.012], [x + d * 0.75, y - sag * 0.75, 0.012], [x + d, y, 0.012]], 0.075, 0.03);
      }
      return k.finish();
    },
  },
  {
    id: 'safety_net', name: { en: 'Safety net', tr: 'Emniyet ağı' }, category: 'race', tags: ['fence', 'net', 'barrier'],
    params: [num('length', 'Length (m)', 'Uzunluk (m)', 10, 2, 80, 0.5), num('height', 'Height (m)', 'Yükseklik (m)', 4, 1, 12, 0.25), num('mesh', 'Mesh size (cm)', 'Göz aralığı (cm)', 5, 2, 15, 0.5), color('color', 'Net colour', 'Ağ rengi', '#1c1e20')],
    build(ctx, p) {
      const k = new Kit(ctx);
      const L = N(p, 'length'), H = N(p, 'height'), n = Math.max(1, Math.round(L / 5)), d = L / n;
      const net = netMaterial(ctx, N(p, 'mesh') / 100, S(p, 'color'));
      k.lods(() => {
        const m = steel(ctx), rope = coat(ctx, '#2c2e30', { rough: 0.9 });
        for (let i = 0; i <= n; i++) {
          const x = -L / 2 + i * d;
          k.rod(m, [x, 0, 0], [x, H + 0.05, 0], 0.03, 12);
          k.box(m, [0.3, 0.012, 0.3], [x, 0.006, 0], 0.003);
          for (const z of i === 0 || i === n ? [-1, 1] : [1]) k.rod(rope, [x, H, 0], [x, 0.02, z * H * 0.42], 0.004, 5, { caps: false });
          if (k.detail < 2) k.lathe2(coat(ctx, '#d8b11c', { rough: 0.5 }), [x, H + 0.045, 0], [[0.034, 0], [0.034, 0.02], [0, 0.03]]);
        }
        for (let i = 0; i < n; i++) {
          const x0 = -L / 2 + i * d;
          const sag = (u: number) => 0.09 * 4 * u * (1 - u);
          for (const y of [H - 0.04, 0.06]) k.tube(rope, Array.from({ length: k.seg(8, 2) + 1 }, (_, j): Vec3 => { const u = j / k.seg(8, 2); return [x0 + u * d, y - (y > 1 ? sag(u) : 0), 0.034]; }), 0.005, { radial: 5, caps: false });
          k.noShadow(() => k.cloth(net, 12, 8, (u, v) => [x0 + u * d, lerp(0.06, H - 0.04 - sag(u), v), 0.034 + 0.07 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * (1 + 0.5 * Math.sin(u * 9 + v * 4 + i))], { uv: [0, 0, d, H], wind: (u, v) => [0.05 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI), 0.4 * Math.sin(u * Math.PI)], phase: i * 0.23 }));
        }
      }, 24, 80);
      for (let i = 0; i <= n; i++) k.solidRod('metal', [-L / 2 + i * d, 0, 0], [-L / 2 + i * d, H, 0], 0.03);
      k.solidBox('fabric', [L, H, 0.02], [0, H / 2, 0.034]);
      return k.finish();
    },
  },
  {
    id: 'crowd_barrier', name: { en: 'Crowd barrier', tr: 'Bariyer çit' }, category: 'race', tags: ['fence', 'barrier', 'metal'],
    params: [num('count', 'Elements', 'Parça sayısı', 1, 1, 12, 1), bool('banner', 'With banner', 'Pankartlı', false), sponsor('kestrix')],
    build(ctx, p) {
      const k = new Kit(ctx);
      const n = Math.round(N(p, 'count')), W = 2.3, H = 1.1, y0 = 0.17;
      const b = brand(S(p, 'sponsor'));
      const key = `barrier-banner ${b.id}`;
      const r = { x0: -W / 2 + 0.1, x1: W / 2 - 0.1, y0: 0.24, y1: H - 0.04 };
      const cover = B(p, 'banner') ? clothMaterial(ctx, key, canvasTexture(key, 1024, 384, 2.1, 0.82, (c) => { c.fillStyle = b.color; c.fillRect(0, 0, 2.1, 0.82); logo(c, b, 1.05, 0.41, 0.3, b.ink, { tag: true, maxWidth: 1.7 }); weather(c, 2.1, 0.82, 0.7); hem(c, 0, 0, 2.1, 0.82, 0.03); }), [2.1, 0.82]) : null;
      k.lods(() => {
        const m = steel(ctx);
        for (let i = 0; i < n; i++) k.at([(i - (n - 1) / 2) * (W + 0.04), 0, 0], (i % 2 ? 1 : -1) * (n > 1 ? 1.4 : 0), () => {
          const c = 0.09;
          k.tube(m, [[-W / 2, y0, 0], [-W / 2, H - c, 0], [-W / 2 + c * 0.3, H - c * 0.3, 0], [-W / 2 + c, H, 0], [W / 2 - c, H, 0], [W / 2 - c * 0.3, H - c * 0.3, 0], [W / 2, H - c, 0], [W / 2, y0, 0]], 0.0165, { closed: true, radial: 10 });
          const bars = k.detail === 2 ? 9 : 18;
          for (let j = 1; j < bars; j++) { const x = -W / 2 + (W * j) / bars; k.rod(m, [x, y0, 0], [x, H, 0], 0.0065, 6, { caps: false }); }
          for (const s of [-1, 1]) { k.box(m, [0.045, 0.008, 0.62], [s * (W / 2 - 0.3), 0.02, 0], 0.002); k.rod(m, [s * (W / 2 - 0.3), 0.02, 0], [s * (W / 2 - 0.3), y0, 0], 0.014, 8); if (k.detail === 0) k.rod(m, [s * (W / 2 + 0.012), 0.4, 0], [s * (W / 2 + 0.012), 0.52, 0], 0.008, 6); }
          if (cover) for (const s of [1, -1]) k.at([0, 0, s * 0.03], s > 0 ? 0 : 180, () => panel(k, cover, r, r, { tube: 0.006, folds: 0.9, solid: false }));
          if (k.detail === 0) { k.solidBox('metal', [W, H - y0, 0.03], [0, (H + y0) / 2, 0]); for (const s of [-1, 1]) k.solidBox('metal', [0.045, 0.03, 0.62], [s * (W / 2 - 0.3), 0.015, 0]); }
        });
      }, 18, 60);
      return k.finish();
    },
  },
  {
    id: 'cone', name: { en: 'Traffic cone', tr: 'Trafik konisi' }, category: 'race', tags: ['cone', 'marker', 'training'],
    params: [num('height', 'Height (m)', 'Yükseklik (m)', 0.5, 0.15, 1.2, 0.01), color('color', 'Colour', 'Renk', '#ff5a14')],
    build(ctx, p) {
      const k = new Kit(ctx);
      const H = N(p, 'height'), r0 = H * 0.21, r1 = H * 0.045, b = H * 0.38;
      k.lods(() => {
        const o = coat(ctx, S(p, 'color'), { rough: 0.45 }), w = coat(ctx, '#eeeeea', { rough: 0.3 });
        const r = (y: number) => lerp(r0, r1, (y - 0.03 * H) / (H * 0.97));
        const seg = (m: Mat, y0: number, y1: number, tip = false) => k.lathe(m, [[r(y0), y0], [r(y1), y1], ...(tip ? [[r(y1) * 0.7, y1 + 0.004], [r(y1) * 0.6, y1 - 0.02]] as P2[] : [])], 24, { uv: 0.6, dirt: (y) => 1 - smooth(0, H * 0.5, y) });
        seg(o, H * 0.06, H * 0.42); seg(w, H * 0.42, H * 0.6); seg(o, H * 0.6, H * 0.72); seg(w, H * 0.72, H * 0.82); seg(o, H * 0.82, H, true);
        k.box(rubber(ctx), [b * 1.15, H * 0.045, b * 1.15], [0, H * 0.0225, 0], H * 0.014);
        k.lathe(rubber(ctx), [[r0 * 1.12, H * 0.044], [r0 * 1.1, H * 0.06], [r(H * 0.07), H * 0.075]], 24);
      }, 14, 45);
      k.solidRod('rubber', [0, 0, 0], [0, H * 0.5, 0], r0 * 0.8);
      k.solidRod('rubber', [0, H * 0.5, 0], [0, H, 0], r0 * 0.42);
      k.solidBox('rubber', [b * 1.15, H * 0.045, b * 1.15], [0, H * 0.0225, 0]);
      return k.finish();
    },
  },
  {
    id: 'tyre_stack', name: { en: 'Tyre stack', tr: 'Lastik yığını' }, category: 'race', tags: ['barrier', 'tyre'],
    params: [num('height', 'Tyres per stack', 'Yığın yüksekliği', 4, 1, 8, 1), num('count', 'Stacks in a row', 'Yan yana yığın', 1, 1, 12, 1), select('paint', 'Paint', 'Boya', 'red', [['none', 'Black', 'Siyah'], ['red', 'Red and white', 'Kırmızı beyaz'], ['blue', 'Blue and white', 'Mavi beyaz'], ['yellow', 'Yellow and black', 'Sarı siyah']])],
    build(ctx, p) {
      const k = new Kit(ctx);
      const h = Math.round(N(p, 'height')), n = Math.round(N(p, 'count')), pt = S(p, 'paint');
      const pick = (i: number): string | null => pt === 'none' ? null : pt === 'yellow' ? (i % 2 ? '#d9a514' : null) : i % 2 ? '#dcd9d0' : pt === 'red' ? '#b3251c' : '#1c4f9c';
      const r = rng(h * 31 + n);
      const jitter = Array.from({ length: h * n }, () => [(r() - 0.5) * 0.035, (r() - 0.5) * 0.035, r() * 360, (r() - 0.5) * 1.6]);
      k.lods(() => { for (let j = 0; j < n; j++) for (let i = 0; i < h; i++) { const q = jitter[j * h + i]!; k.at([(j - (n - 1) / 2) * 0.63 + q[0]!, i * 0.196, q[1]!], [q[3]!, q[2]!, 0], () => tyre(k, pick(i + j))); } }, 14, 45);
      for (let j = 0; j < n; j++) k.solidRod('rubber', [(j - (n - 1) / 2) * 0.63, 0, 0], [(j - (n - 1) / 2) * 0.63, h * 0.196, 0], 0.31);
      return k.finish();
    },
  },
  {
    id: 'hay_bale', name: { en: 'Hay bale', tr: 'Saman balyası' }, category: 'race', tags: ['barrier', 'farm'],
    params: [select('shape', 'Shape', 'Şekil', 'square', [['square', 'Small, square', 'Küçük, köşeli'], ['round', 'Large, round', 'Büyük, yuvarlak']]), num('count', 'Bales in a row', 'Yan yana', 1, 1, 10, 1), num('layers', 'Layers', 'Kat', 1, 1, 4, 1)],
    build(ctx, p) {
      const k = new Kit(ctx);
      const n = Math.round(N(p, 'count')), layers = Math.round(N(p, 'layers')), round = S(p, 'shape') === 'round';
      const m = straw(ctx), twine = coat(ctx, '#d6791f', { rough: 0.9 });
      const loose = custom(ctx, 'straw-loose', () => new THREE.MeshStandardMaterial({ color: '#b8964f', roughness: 0.9, side: THREE.DoubleSide }));
      const [w, h, d] = round ? [1.25, 1.35, 1.35] : [1.0, 0.38, 0.48];
      const r = rng(77 + n);
      const poses: { pos: Vec3; yaw: number }[] = [];
      for (let l = 0; l < layers; l++) for (let i = 0; i < n - (l % 2); i++) poses.push({ pos: [(i - (n - 1 - (l % 2)) / 2) * (w + 0.015), l * (round ? h * 0.86 : h * 0.985), (r() - 0.5) * 0.04], yaw: (r() - 0.5) * 3 });
      const straws = Array.from({ length: 150 }, () => [r(), r(), r(), r(), r(), r()]);
      k.lods(() => poses.forEach((q, qi) => k.at(q.pos, q.yaw, () => {
        if (round) {
          k.at([-w / 2, h / 2, 0], [0, 0, -90], () => { k.lathe(m, [[0, 0.02], [0.25, 0.01], [0.6, 0.005], [0.655, 0.03], [0.675, 0.1], [0.68, w / 2], [0.675, w - 0.1], [0.655, w - 0.03], [0.6, w - 0.005], [0.25, w - 0.01], [0, w - 0.02]], 34, { uv: 0.8, bump: (a, y) => 0.012 * Math.sin(a * 7 + y * 9) + 0.008 * Math.sin(a * 17 - y * 13) }); if (k.detail < 2) for (let i = 1; i < 9; i++) k.at([0, (w * i) / 9, 0], [90, 0, 0], () => k.torus(twine, 0.682, 0.0022, 40, 4)); });
        } else {
          pillowBox(k, m, w, h, d, qi);
          if (k.detail < 2) for (const x of [-0.22, 0.22]) k.tube(twine, [[x, 0.0, -d / 2 - 0.002], [x, h - 0.004, -d / 2 - 0.002], [x, h + 0.001, -d / 2 + 0.03], [x, h + 0.001, d / 2 - 0.03], [x, h - 0.004, d / 2 + 0.002], [x, 0.0, d / 2 + 0.002]], 0.0028, { radial: 5 });
        }
        if (k.detail === 0) for (const [a, b, c2, e, f, g] of straws as [number, number, number, number, number, number][]) {
          const top = a > 0.5;
          const at: Vec3 = round ? [(b - 0.5) * w, h / 2 + Math.sin(a * 6.28) * 0.68, Math.cos(a * 6.28) * 0.68] : top ? [(b - 0.5) * w * 0.96, h, (c2 - 0.5) * d * 0.94] : [(b - 0.5) * w * 0.96, c2 * h, (e > 0.5 ? 1 : -1) * d * 0.5];
          k.quad(loose, 0.06 + f * 0.1, 0.0035, at, [(g - 0.5) * 80, e * 360, (f - 0.5) * 60]);
        }
      })), 10, 40);
      for (const q of poses) k.at(q.pos, q.yaw, () => (round ? k.solidRod('foliage', [-w / 2, h / 2, 0], [w / 2, h / 2, 0], 0.67) : k.solidBox('foliage', [w, h, d], [0, h / 2, 0])));
      return k.finish();
    },
  },
  {
    id: 'pilot_tent', name: { en: 'Pilot tent', tr: 'Pilot çadırı' }, category: 'race', tags: ['tent', 'pilots'],
    params: [num('width', 'Width (m)', 'Genişlik (m)', 3, 2, 8, 0.5), num('depth', 'Depth (m)', 'Derinlik (m)', 3, 2, 6, 0.5), color('color', 'Colour', 'Renk', '#14181d'), color('accent', 'Second colour', 'İkinci renk', '#f26a1b'), sponsor('airmode'), select('walls', 'Walls', 'Duvarlar', 'back', [['none', 'None', 'Yok'], ['back', 'Back', 'Arka'], ['sides', 'Back and sides', 'Arka ve yanlar']]), bool('table', 'Table and chairs', 'Masa ve sandalyeler', true)],
    build(ctx, p) {
      const k = new Kit(ctx);
      const W = N(p, 'width'), D = N(p, 'depth'), eave = 2.15, peak = eave + 0.32 * Math.min(W, D), drop = 0.3;
      const [c1, c2, walls] = [S(p, 'color'), S(p, 'accent'), S(p, 'walls')];
      const b = brand(S(p, 'sponsor'));
      const side = (len: number, slope: number) => { const kk = `tent ${len} ${slope.toFixed(2)} ${c1} ${c2} ${b.id}`; const h = drop + 1.25; return clothMaterial(ctx, kk, canvasTexture(kk, 1024, Math.round((1024 * h) / len / 4) * 4, len, h, (c) => { c.fillStyle = c1; c.fillRect(0, 0, len, h); c.fillStyle = c2; c.fillRect(0, 0, len, h - drop - Math.min(1.25, slope) + 0.32); c.fillRect(0, h - drop, len, 0.02); logo(c, b, len / 2, h - drop * 0.48, drop * 0.5, inkOn(c1), { maxWidth: len * 0.6 }); logo(c, b, len / 2, h - drop - 0.4, 0.26, inkOn(c1), { maxWidth: len * 0.42, tag: true }); weather(c, len, h, 0.55, false); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 0.006; c.beginPath(); c.moveTo(0, h - drop); c.lineTo(len, h - drop); c.stroke(); }), [len, h], { doubleSide: true, roughness: 0.78 }); };
      const wallMat = canvasCloth(ctx, shade(c1, 1.25));
      k.lods(() => {
        const m = coat(ctx, '#c9ccce', { rough: 0.35, metal: 0.7 });
        for (const x of [-1, 1]) for (const z of [-1, 1]) {
          k.box(m, [0.032, eave, 0.032], [x * (W / 2 - 0.03), eave / 2, z * (D / 2 - 0.03)], 0.003);
          k.box(m, [0.09, 0.006, 0.09], [x * (W / 2 - 0.03), 0.003, z * (D / 2 - 0.03)], 0.001);
          if (k.detail < 2) sandbag(k, [x * (W / 2 - 0.12), 0, z * (D / 2 - 0.12)], x * z * 45, 0.9);
        }
        // scissor bars below the eaves
        if (k.detail < 2) for (const [len, yaw, off] of [[W, 0, D / 2 - 0.03], [W, 180, D / 2 - 0.03], [D, 90, W / 2 - 0.03], [D, -90, W / 2 - 0.03]] as const) k.at([0, 0, 0], yaw, () => { const n = Math.round(len / 0.75); for (let i = 0; i < n; i++) { const x0 = -len / 2 + 0.03 + ((len - 0.06) * i) / n, x1 = x0 + (len - 0.06) / n; k.rod(m, [x0, eave - 0.06, off], [x1, eave - 0.36, off], 0.008, 6); k.rod(m, [x0, eave - 0.36, off], [x1, eave - 0.06, off], 0.008, 6); } });
        k.rod(m, [0, eave - 0.2, 0], [0, peak - 0.02, 0], 0.016, 8);
        // Canopy: four concave faces and their valances in one print each
        for (const [len, dep, yaw] of [[W, D, 0], [W, D, 180], [D, W, 90], [D, W, -90]] as const) k.at([0, 0, 0], yaw, () => {
          const hh = drop + 1.25, vd = drop / hh, sl = Math.min(1.25, Math.hypot(dep / 2, peak - eave)) / hh;
          const mm = side(len, Math.hypot(dep / 2, peak - eave));
          k.cloth(mm, 10, 8, (u, v) => { const half = (len / 2) * (1 - v), x = (u * 2 - 1) * half; const curve = 0.06 * Math.sin(v * Math.PI) * (1 - 0.4 * Math.abs(u * 2 - 1)); return [x, lerp(eave, peak, v) - curve, lerp(dep / 2, 0, v)]; }, { uvAt: (u, v) => [0.5 + (u - 0.5) * (1 - v), vd + v * sl], wind: (u, v) => [0, 0.25 * Math.sin(u * Math.PI) * (1 - v)] });
          k.cloth(mm, 12, 3, (u, v) => [(u - 0.5) * len, eave - drop * (1 - v), dep / 2 + 0.004 + 0.012 * Math.sin(u * 23) * (1 - v)], { uv: [0, 0, 1, vd], wind: (_u, v) => [0, 0.8 * (1 - v)] });
        });
        const wall = (len: number, off: number, yaw: number) => k.at([0, 0, 0], yaw, () => k.cloth(wallMat, 12, 8, (u, v) => [(u - 0.5) * (len - 0.07), 0.03 + v * (eave - 0.06), -off + 0.02 + 0.025 * Math.sin(u * 17 + v * 2) * (1 - v * 0.7)], { uv: [0, 0, len, eave], wind: (u, v) => [0, 0.4 * Math.sin(u * Math.PI) * (1 - v)] }));
        if (walls !== 'none') wall(W, D / 2, 0);
        if (walls === 'sides') { wall(D, W / 2, 90); wall(D, W / 2, -90); }
        if (B(p, 'table')) { k.at([0, 0, -D / 2 + 0.75], null, () => { foldingTable(k, Math.min(1.83, W - 0.8), 0.74, 0.74); k.at([0, 0.74, 0], null, () => gear(k, Math.min(1.83, W - 0.8), 5)); }); chair(k, [-0.5, 0, 0.2], 160, '#24272b'); chair(k, [0.45, 0, 0.32], 192, c2); }
      }, 20, 70);
      for (const x of [-1, 1]) for (const z of [-1, 1]) k.solidBox('metal', [0.034, eave, 0.034], [x * (W / 2 - 0.03), eave / 2, z * (D / 2 - 0.03)]);
      const roof = new THREE.BufferGeometry();
      roof.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-W / 2, eave, D / 2, W / 2, eave, D / 2, W / 2, eave, -D / 2, -W / 2, eave, -D / 2, 0, peak, 0]), 3));
      roof.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]);
      k.colliders.push({ shape: 'mesh', geometry: roof, material: 'fabric' });
      for (const s of [-1, 1]) { k.solidBox('fabric', [W, drop, 0.02], [0, eave - drop / 2, (s * D) / 2]); k.solidBox('fabric', [0.02, drop, D], [(s * W) / 2, eave - drop / 2, 0]); }
      if (walls !== 'none') k.solidBox('fabric', [W, eave, 0.03], [0, eave / 2, -D / 2]);
      if (walls === 'sides') for (const s of [-1, 1]) k.solidBox('fabric', [0.03, eave, D], [(s * W) / 2, eave / 2, 0]);
      return k.finish();
    },
  },
  {
    id: 'gear_table', name: { en: 'Table with gear', tr: 'Ekipman masası' }, category: 'race', tags: ['pilots', 'table'],
    params: [num('width', 'Width (m)', 'Genişlik (m)', 1.83, 0.8, 2.6, 0.05), num('seed', 'Variation', 'Varyasyon', 1, 1, 20, 1), bool('chairs', 'Chairs', 'Sandalyeler', true)],
    build(ctx, p) {
      const k = new Kit(ctx);
      const w = N(p, 'width');
      k.lods(() => { foldingTable(k, w, 0.74, 0.74); k.at([0, 0.74, 0], null, () => gear(k, w, N(p, 'seed') * 13)); if (B(p, 'chairs')) { chair(k, [-w * 0.24, 0, 0.72], 176, '#24272b'); chair(k, [w * 0.26, 0, 0.78], 190, '#12459c'); } }, 12, 40);
      return k.finish();
    },
  },
  {
    id: 'race_generator', name: { en: 'Generator', tr: 'Jeneratör' }, category: 'race', tags: ['power', 'metal'],
    params: [color('color', 'Colour', 'Renk', '#c8431f')],
    build(ctx, p) {
      const k = new Kit(ctx);
      k.lods(() => {
        const f = coat(ctx, '#1b1d1f', { rough: 0.4, metal: 0.3 }), c = coat(ctx, S(p, 'color'), { rough: 0.42 }), m = steel(ctx), r = rubber(ctx);
        for (const z of [-0.24, 0.24]) k.tube(f, [[-0.36, 0.06, z], [-0.36, 0.5, z], [-0.32, 0.54, z], [0.32, 0.54, z], [0.36, 0.5, z], [0.36, 0.06, z], [0.32, 0.03, z], [-0.32, 0.03, z]], 0.0165, { closed: true, radial: 10 });
        for (const x of [-0.36, 0.36]) for (const y of [0.1, 0.48]) k.rod(f, [x, y, -0.24], [x, y, 0.24], 0.0145, 10);
        k.box(c, [0.6, 0.15, 0.4], [0, 0.45, 0], 0.035); k.lathe2(f, [0.1, 0.525, 0], [[0.035, 0], [0.036, 0.018], [0.028, 0.026], [0, 0.027]]);
        k.box(coat(ctx, '#2c2e31', { rough: 0.55 }), [0.27, 0.27, 0.33], [-0.16, 0.22, 0], 0.02); // engine
        if (k.detail < 2) for (let i = 0; i < 7; i++) k.box(m, [0.004, 0.2, 0.3], [-0.02 + i * 0.012, 0.23, 0], 0.001);
        k.at([0.2, 0.21, -0.14], [90, 0, 0], () => k.lathe(m, [[0, 0], [0.105, 0], [0.12, 0.015], [0.12, 0.26], [0.105, 0.275], [0, 0.275]], 24)); // alternator
        k.box(f, [0.32, 0.2, 0.02], [0.1, 0.24, 0.235], 0.006);
        if (k.detail < 2) {
          for (let i = 0; i < 3; i++) { k.at([0.0 + i * 0.09, 0.25, 0.246], [90, 0, 0], () => k.lathe(coat(ctx, i === 2 ? '#1f5fae' : '#d8d6ce', { rough: 0.4 }), [[0, 0], [0.028, 0], [0.028, 0.012], [0.02, 0.012], [0.02, 0.003], [0, 0.003]], 18)); }
          k.box(coat(ctx, '#d22b22', { rough: 0.4 }), [0.03, 0.02, 0.01], [0.22, 0.31, 0.25], 0.003);
          k.at([-0.3, 0.3, -0.12], [0, 0, 90], () => k.lathe(steel(ctx), [[0, 0], [0.055, 0], [0.06, 0.01], [0.06, 0.13], [0.05, 0.14], [0.018, 0.14], [0.018, 0.17]], 18));
          k.tube(r, curve([[0.0, 0.25, 0.25], [0.0, 0.235, 0.3], [0.02, 0.09, 0.34], [0.09, 0.008, 0.42], [0.28, 0.007, 0.56], [0.55, 0.007, 0.5], [0.8, 0.007, 0.36], [1.05, 0.007, 0.42]], k.detail ? 14 : 40), 0.007, { radial: 7 });
        }
        for (const s of [-1, 1]) k.at([0.3, 0.09, s * 0.27], [90, 0, 0], () => { k.lathe(r, [[0.052, -0.02], [0.056, -0.025], [0.08, -0.025], [0.09, -0.014], [0.09, 0.014], [0.08, 0.025], [0.056, 0.025], [0.052, 0.02]], 26); k.lathe(coat(ctx, '#c9c6bd', { rough: 0.45 }), [[0, -0.016], [0.018, -0.016], [0.02, -0.008], [0.054, -0.012], [0.054, 0.012], [0.02, 0.008], [0.018, 0.016], [0, 0.016]], 22); });
        for (const s of [-1, 1]) k.box(r, [0.03, 0.05, 0.05], [-0.3, 0.025, s * 0.2], 0.008);
      }, 10, 35);
      k.solidBox('metal', [0.75, 0.55, 0.52], [0, 0.29, 0]);
      return k.finish();
    },
  },
  {
    id: 'spectator_stand', name: { en: 'Spectator stand', tr: 'Seyirci tribünü' }, category: 'race', tags: ['stand', 'crowd', 'metal'],
    params: [num('length', 'Length (m)', 'Uzunluk (m)', 6, 2, 30, 0.5), num('rows', 'Rows', 'Sıra', 5, 2, 12, 1)],
    build(ctx, p) {
      const k = new Kit(ctx);
      const L = N(p, 'length'), n = Math.round(N(p, 'rows')), rise = 0.22, run = 0.62, D = n * run, frames = Math.max(2, Math.round(L / 1.9) + 1);
      k.lods(() => {
        const a = alu(ctx), m = steel(ctx), seat = coat(ctx, '#b9bdc0', { rough: 0.4, metal: 0.75 });
        for (let i = 0; i < n; i++) {
          const y = 0.18 + i * rise, z = D / 2 - i * run;
          k.box(a, [L, 0.035, 0.25], [0, y, z - 0.12], 0.006); // foot board
          k.box(seat, [L, 0.04, 0.25], [0, y + 0.42, z - 0.47], 0.008); // bench
          if (k.detail === 0) { k.box(a, [L, 0.14, 0.012], [0, y + 0.1, z - 0.25], 0.003); for (let q = -3; q <= 3; q++) k.box(a, [L, 0.003, 0.012], [0, y + 0.0185, z - 0.12 + q * 0.034], 0); }
        }
        for (let f = 0; f < frames; f++) {
          const x = -L / 2 + 0.08 + ((L - 0.16) * f) / (frames - 1);
          k.rod(m, [x, 0.03, D / 2], [x, 0.03, -D / 2 - 0.2], 0.024, 8);
          k.rod(m, [x, 0.12, D / 2], [x, 0.12 + n * rise, D / 2 - D], 0.024, 8);
          for (let i = 0; i < n; i++) { const y = 0.18 + i * rise, z = D / 2 - i * run; k.rod(m, [x, 0.03, z - 0.47], [x, y + 0.4, z - 0.47], 0.02, 8); if (i % 2 === 0 && i + 1 < n && k.detail < 2) k.rod(m, [x, 0.04, z - 0.47], [x, y + rise + 0.2, z - run - 0.47], 0.014, 6); }
          k.rod(m, [x, 0.03, -D / 2 - 0.2], [x, 0.2 + n * rise + 1.0, -D / 2 - 0.2], 0.022, 8);
        }
        for (const y of [0.45, 0.8, 1.15]) k.rod(m, [-L / 2, n * rise + y, -D / 2 - 0.2], [L / 2, n * rise + y, -D / 2 - 0.2], 0.018, 8);
        // side rails follow the slope, posts end in the upper one
        const z0 = D / 2 - 0.1, z1 = -D / 2 - 0.2, rail = (z: number, y: number) => 0.18 + y + ((z0 - z) / (z0 - z1)) * n * rise;
        for (const s of [-1, 1]) {
          for (const y of [0.55, 1.02]) k.rod(m, [(s * L) / 2, rail(z0, y), z0], [(s * L) / 2, rail(z1, y), z1], 0.018, 8);
          for (let i = 0; i < n; i += 2) { const z = z0 - i * run; k.rod(m, [(s * L) / 2, 0.03 + i * rise * 0.2, z], [(s * L) / 2, rail(z, 1.02), z], 0.018, 8); }
          k.rod(m, [(s * L) / 2, 0.03, z1], [(s * L) / 2, n * rise + 1.2, z1], 0.02, 8);
        }
      }, 24, 80);
      for (let i = 0; i < n; i++) { const y = 0.18 + i * rise, z = D / 2 - i * run; k.solidBox('metal', [L, 0.035, 0.25], [0, y, z - 0.12]); k.solidBox('metal', [L, 0.04, 0.25], [0, y + 0.42, z - 0.47]); }
      for (let i = 0; i < n; i++) k.solidBox('metal', [L, 0.14, 0.012], [0, 0.28 + i * rise, D / 2 - i * run - 0.25]);
      for (const s of [-1, 1]) {
        const z0 = D / 2 - 0.1, z1 = -D / 2 - 0.2;
        for (const y of [0.55, 1.02]) k.solidRod('metal', [(s * L) / 2, 0.18 + y, z0], [(s * L) / 2, 0.18 + y + n * rise, z1], 0.02);
        for (let i = 0; i < n; i += 2) { const z = z0 - i * run; k.solidRod('metal', [(s * L) / 2, 0.03 + i * rise * 0.2, z], [(s * L) / 2, 1.2 + ((z0 - z) / (z0 - z1)) * n * rise, z], 0.018); }
      }
      for (const y of [0.45, 0.8, 1.15]) k.solidRod('metal', [-L / 2, n * rise + y, -D / 2 - 0.2], [L / 2, n * rise + y, -D / 2 - 0.2], 0.018);
      for (let f = 0; f < frames; f++) { const x = -L / 2 + 0.08 + ((L - 0.16) * f) / (frames - 1); k.solidRod('metal', [x, 0.12, D / 2], [x, 0.12 + n * rise, -D / 2], 0.024); k.solidRod('metal', [x, 0, -D / 2 - 0.2], [x, n * rise + 1.2, -D / 2 - 0.2], 0.022); for (let i = 0; i < n; i++) { const z = D / 2 - i * run - 0.47; k.solidRod('metal', [x, 0.03, z], [x, 0.58 + i * rise, z], 0.02); } }
      return k.finish();
    },
  },
  {
    id: 'scoreboard', name: { en: 'Scoreboard', tr: 'Skor tabelası' }, category: 'race', tags: ['screen', 'led', 'light', 'truss'],
    params: [num('width', 'Screen width (m)', 'Ekran genişliği (m)', 4, 1.5, 10, 0.5), num('height', 'Height of the lower edge (m)', 'Alt kenar yüksekliği (m)', 1.6, 0.3, 6, 0.1), num('brightness', 'Brightness', 'Parlaklık', 1, 0.2, 3, 0.05)],
    build(ctx, p) {
      const k = new Kit(ctx);
      const W = N(p, 'width'), H = W * 0.5625, y0 = N(p, 'height'), b = N(p, 'brightness');
      const screen = custom(ctx, `scoreboard ${b}`, () => {
        const map = canvasTexture('scoreboard', 1024, 576, 16, 9, (c) => {
          c.fillStyle = '#05080c'; c.fillRect(0, 0, 16, 9);
          c.fillStyle = '#f26a1b'; c.fillRect(0, 0, 16, 1.35);
          c.fillStyle = c.strokeStyle = '#ffffff';
          logo(c, BRANDS[0]!, 2.9, 0.68, 0.62, '#ffffff'); text(c, 'OPEN CUP  HEAT 7', 15.5, 0.68, 0.5, { align: 'right' });
          const rows: [string, string, string, string][] = [['1', 'DENIZ K', '21.486', 'L3'], ['2', 'MARTA V', '21.902', 'L3'], ['3', 'EMRE T', '22.117', 'L3'], ['4', 'JONAS W', '22.640', 'L2'], ['5', 'AYLIN S', '23.055', 'L2'], ['6', 'PIOTR Z', '24.318', 'L2']];
          rows.forEach((r, i) => {
            const y = 2.15 + i * 1.08;
            c.fillStyle = i % 2 ? '#0b131b' : '#101c27'; c.fillRect(0.4, y - 0.46, 15.2, 0.92);
            c.fillStyle = ['#ffd21f', '#cfd6dc', '#d08a4a', '#25506b', '#25506b', '#25506b'][i]!; c.fillRect(0.4, y - 0.46, 0.9, 0.92);
            c.strokeStyle = i < 3 ? '#0b0f14' : '#dfe9f0'; text(c, r[0], 0.86, y, 0.5, { align: 'center' });
            c.strokeStyle = '#eef4f8'; text(c, r[1], 1.8, y, 0.5); c.strokeStyle = '#7fd4ff'; text(c, r[2], 13.1, y, 0.5, { align: 'right' }); c.strokeStyle = '#7a8a96'; text(c, r[3], 15.2, y, 0.42, { align: 'right' });
          });
          // pixel pitch of the panel
          c.fillStyle = 'rgba(0,0,0,0.34)';
          for (let x = 0; x < 16; x += 1 / 16) c.fillRect(x, 0, 1 / 60, 9);
          for (let y = 0; y < 9; y += 1 / 16) c.fillRect(0, y, 16, 1 / 60);
        });
        return new THREE.MeshStandardMaterial({ color: '#0a0b0c', roughness: 0.5, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 2.6 * b });
      });
      k.lods(() => {
        const cab = coat(ctx, '#15171a', { rough: 0.55 });
        for (const s of [-1, 1]) { truss(k, [s * (W / 2 + 0.22), 0.012, -0.1], [0, 0, 90], y0 + H + 0.25); plate(k, [s * (W / 2 + 0.22), 0, -0.1], 0.7); k.rod(alu(ctx), [s * (W / 2 + 0.22), y0 + H * 0.6, -0.24], [s * (W / 2 + 0.22), 0.03, -1.5], 0.024, 8); k.box(coat(ctx, '#8f908c', { rough: 0.95 }), [0.6, 0.35, 0.4], [s * (W / 2 + 0.22), 0.175, -1.5], 0.02); if (k.detail === 0) { k.solidRod('metal', [s * (W / 2 + 0.22), y0 + H * 0.6, -0.24], [s * (W / 2 + 0.22), 0.03, -1.5], 0.024); k.solidBox('concrete', [0.6, 0.35, 0.4], [s * (W / 2 + 0.22), 0.175, -1.5]); } }
        truss(k, [-W / 2 - 0.08, y0 + H + 0.25, -0.1], null, W + 0.16);
        k.box(cab, [W + 0.06, H + 0.06, 0.12], [0, y0 + H / 2, 0], 0.01);
        k.noShadow(() => k.quad(screen, W, H, [0, y0 + H / 2, 0.0615]));
        if (k.detail < 2) { const nx = Math.round(W), ny = Math.max(1, Math.round(H)); for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) k.box(cab, [W / nx - 0.08, H / ny - 0.08, 0.05], [-W / 2 + (W * (x + 0.5)) / nx, y0 + (H * (y + 0.5)) / ny, -0.08], 0.01); }
      }, 26, 90);
      k.solidBox('metal', [W + 0.06, H + 0.06, 0.17], [0, y0 + H / 2, -0.02]);
      k.light({ type: 'point', pos: [0, y0 + H * 0.5, 1.2], color: '#9fb6c8', intensity: 0.9 * b * W * 0.4, range: 10, bake: true });
      return k.finish();
    },
  },
  {
    id: 'light_tower', name: { en: 'Light tower', tr: 'Aydınlatma kulesi' }, category: 'light', tags: ['light', 'night', 'metal'],
    params: [num('height', 'Mast height (m)', 'Direk yüksekliği (m)', 7, 3, 14, 0.5), num('lamps', 'Lamps', 'Lamba sayısı', 4, 1, 6, 1), num('tilt', 'Aim down (deg)', 'Aşağı eğim (derece)', 32, 5, 80, 1), bool('on', 'Switched on', 'Açık', true), num('brightness', 'Brightness', 'Parlaklık', 1, 0.1, 3, 0.05)],
    build(ctx, p) {
      const k = new Kit(ctx);
      const H = N(p, 'height'), n = Math.round(N(p, 'lamps')), tilt = N(p, 'tilt'), on = B(p, 'on');
      k.lods(() => {
        const y = coat(ctx, '#e0a81a', { rough: 0.45 }), d = coat(ctx, '#26292c', { rough: 0.5, metal: 0.3 }), z = steel(ctx), r = rubber(ctx);
        // trailer with power pack
        k.box(y, [1.5, 0.75, 0.95], [0, 0.78, 0.1], 0.05); k.box(d, [1.7, 0.09, 1.05], [0, 0.36, 0.1], 0.01);
        if (k.detail < 2) { for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.box(d, [0.45, 0.018, 0.012], [0.4 * s, 0.62 + i * 0.05, 0.577], 0.003); k.box(d, [0.5, 0.35, 0.01], [-0.4, 0.78, -0.378], 0.003); k.at([0.45, 1.16, 0.3], null, () => k.lathe(z, [[0.04, 0], [0.04, 0.16], [0.045, 0.17], [0.045, 0.2], [0, 0.2]], 14)); }
        for (const s of [-1, 1]) k.at([0.1, 0.3, 0.1 + s * 0.68], [90, 0, 0], () => { k.lathe(r, [[0.17, -0.09], [0.28, -0.09], [0.3, -0.06], [0.3, 0.06], [0.28, 0.09], [0.17, 0.09]], 26); k.lathe(z, [[0, -0.05], [0.17, -0.07], [0.17, 0.07], [0, 0.05]], 20); });
        k.rod(d, [-0.85, 0.36, 0.1], [-1.7, 0.36, 0.1], 0.04, 10); k.rod(z, [-1.6, 0.02, 0.1], [-1.6, 0.55, 0.1], 0.025, 10);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.rod(d, [sx * 0.8, 0.36, 0.1 + sz * 0.5], [sx * 0.95, 0.36, 0.1 + sz * 1.05], 0.028, 8); k.rod(z, [sx * 0.95, 0.03, 0.1 + sz * 1.05], [sx * 0.95, 0.62, 0.1 + sz * 1.05], 0.022, 8); k.box(z, [0.2, 0.012, 0.2], [sx * 0.95, 0.018, 0.1 + sz * 1.05], 0.003); }
        // telescopic mast
        const parts = 4;
        for (let i = 0; i < parts; i++) { const w = 0.13 - i * 0.022, a = 0.3 + ((H - 0.3) * i) / parts - (i ? 0.25 : 0), b = 0.3 + ((H - 0.3) * (i + 1)) / parts; k.box(i % 2 ? z : y, [w, b - a, w], [-0.55, (a + b) / 2, -0.48], 0.006); if (k.detail < 2) k.box(d, [w + 0.03, 0.05, w + 0.03], [-0.55, b - 0.02, -0.48], 0.005); }
        k.box(d, [Math.max(0.6, n * 0.28), 0.06, 0.06], [-0.55, H, -0.48], 0.006);
        for (let i = 0; i < n; i++) flood(k, [-0.55 + (i % 2 ? 1 : -1) * (Math.floor(i / 2) + 0.5) * 0.52 * (n > 1 ? 1 : 0), H + (i > 3 ? 0.52 : 0.02), -0.6], [-tilt, (i % 2 ? -1 : 1) * (Math.floor(i / 2) + 0.5) * 14, 0], 0.46, on);
        if (k.detail < 2) k.tube(r, Array.from({ length: 13 }, (_, i): Vec3 => [-0.47 + 0.05 * Math.cos(i * 2.2), 0.8 + ((H - 1.2) * i) / 12, -0.42 + 0.05 * Math.sin(i * 2.2)]), 0.008, { radial: 6 });
      }, 24, 90);
      k.solidBox('metal', [1.7, 0.85, 1.05], [0, 0.73, 0.1]);
      k.solidBox('metal', [0.13, H, 0.13], [-0.55, H / 2, -0.48]);
      k.solidBox('metal', [Math.max(0.6, n * 0.5), n > 4 ? 1 : 0.4, 0.2], [-0.55, H + (n > 4 ? 0.25 : 0), -0.58]);
      for (const s of [-1, 1]) k.solidRod('rubber', [0.1, 0.3, 0.1 + s * 0.6], [0.1, 0.3, 0.1 + s * 0.77], 0.3);
      if (on) { const a = (tilt * Math.PI) / 180; k.light({ type: 'spot', pos: [-0.55, H, -0.8], dir: [0, -Math.sin(a), -Math.cos(a)], color: '#fff1dc', intensity: 14 * n * N(p, 'brightness'), range: 60, angle: 100, realtime: true, bake: true }); }
      return k.finish();
    },
  },
];

/** Bale with slightly bulging, uneven faces. */
function pillowBox(k: Kit, m: Mat, w: number, h: number, d: number, seed: number): void {
  const f = (nx: number, ny: number, face: (a: number, b: number) => Vec3, n: Vec3, lu: number, lv: number, flip: boolean) => k.cloth(m, nx, ny, (u, v) => {
    const q = face(u * 2 - 1, v * 2 - 1);
    const e = (1 - (u * 2 - 1) ** 6) * (1 - (v * 2 - 1) ** 6);
    const bump = 0.012 * e + e * 0.0035 * (Math.sin(u * 9 + seed + n[0] * 3) + Math.sin(v * 5 + seed * 2 + n[1] * 5));
    return [(q[0] * w) / 2 + n[0] * bump, h / 2 + (q[1] * h) / 2 + n[1] * bump, (q[2] * d) / 2 + n[2] * bump];
  }, { uv: [seed * 0.37, seed * 0.21, seed * 0.37 + lu, seed * 0.21 + lv], flip });
  f(14, 5, (a, b) => [a, b, 1], [0, 0, 1], w, h, false);
  f(14, 5, (a, b) => [a, b, -1], [0, 0, -1], w, h, true);
  f(14, 6, (a, b) => [a, 1, -b], [0, 1, 0], w, d, false);
  f(14, 6, (a, b) => [a, -1, -b], [0, -1, 0], w, d, true);
  f(6, 5, (a, b) => [1, b, -a], [1, 0, 0], d, h, false);
  f(6, 5, (a, b) => [-1, b, -a], [-1, 0, 0], d, h, true);
}
