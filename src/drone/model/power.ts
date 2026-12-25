// Motors, propellers, batteries and the wiring between them.
import * as THREE from 'three';
import type { Layout } from '../layout';
import type { BatterySpec } from '../parts/index';
import { DEFAULT_APPEARANCE } from '../presets';
import { batteryFaces, bellBand, hash, rng } from './atlas';
import { armRoot } from './airframe';
import type { Build } from './ctx';
import { Geo, PAT, surf, tint, type V3 } from './geo';
import { circle, cut, cutSoft, polygon, rbox, slot, union, type Sdf } from './sdf';

/** Standing part of a motor: base, stator and windings. y = 0 is the arm. */
export function motorStator(b: Build): Geo {
  const g = new Geo(), { l, q, pal } = b, m = l.motor, D = l.motorDim, R = D.od / 2, r = D.d / 2, small = D.d < 14;
  const base = surf(m.design.base_color, 0.36, 1, PAT.turned);
  const bh = small ? 1.2 : D.d < 20 ? 1.7 : 2.2, y0 = small ? 1.8 : 3.4, seg = b.n(48, 18, 8);
  g.s = base;
  if (q === 2) { g.cyl(R * 0.9, D.height * 0.3, seg); return g; }
  const mr = m.mount_mm / 2;
  const legs: Sdf[] = [circle(0, 0, r * 0.52)];
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; legs.push(slot(Math.sin(a) * mr * 0.6, Math.cos(a) * mr * 0.6, mr * 0.5, small ? 1.5 : D.d < 20 ? 2.3 : 3.4, a)); }
  const f = cut(union(small ? 1.5 : 4, ...legs, ...(small ? [] : [cut(circle(0, 0, R * 0.93), circle(0, 0, R * 0.80))])), ...[0, 1, 2, 3].map((i) => { const a = Math.PI / 4 + i * Math.PI / 2; return circle(Math.sin(a) * mr, Math.cos(a) * mr, small ? 0.75 : 1.5); }), circle(0, 0, D.shaft / 2 + 0.6));
  g.plate(b.shape('motorbase', f, [-R - 1, -R - 1, R + 1, R + 1]), 0, bh, q === 0 ? 0.3 : 0);
  g.lathe([[r * 0.42, bh], [r * 0.40, y0 + D.h * 1.05 + 0.6], [D.shaft / 2, y0 + D.h * 1.05 + 0.6]], b.n(24, 10));
  // Stator: lamination stack with twelve (small motors nine) wound teeth.
  const teeth = D.d < 20 ? 9 : 12, h = D.h * 1.05;
  g.s = pal.stator;
  if (q === 1) { g.cyl(r - 0.3, h, 16, 0, y0); return g; }
  const w = (2 * Math.PI * r) / teeth, copper = { ...pal.copper, c: surf(m.design.copper).c };
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    g.put([0, y0, 0], [0, a * 180 / Math.PI, 0], () => {
      g.s = pal.stator;
      const half = (w * 0.40) / r;
      g.lathe([[r - Math.min(1.1, r * 0.14), 0], [r - 0.25, 0], [r - 0.25, h], [r - Math.min(1.1, r * 0.14), h]], 4, -half, half);
      g.at([0, h / 2, r * 0.6], () => g.box(w * 0.22, h * 0.98, r * 0.62));
      // Coil: a fat rounded block with turns running around the tooth.
      g.s = copper;
      const cw = Math.min(w * 0.72, w * 0.5 + 0.6), ch = h + Math.min(2.2, D.h * 0.32), cl = r * 0.46;
      g.at([0, h / 2, r * 0.63], () => coil(g, cw, ch, cl, small ? 4 : 6));
    });
  }
  g.s = copper;
  g.at([0, y0 - 0.5, 0], () => g.ring(r * 0.40, r * 0.52, 0.9, 24, 0.3));
  return g;
}
/** Rounded box whose v coordinate runs outwards along the tooth, so the wire pattern shows single turns. */
function coil(g: Geo, w: number, h: number, l: number, n: number): void {
  const rows: number[][] = [], pts: [number, number, number, number][] = [], k = n * 4;
  for (let i = 0; i <= k; i++) { const a = (i / k) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 0.42; pts.push([Math.sign(c) * Math.abs(c) ** e * w / 2, Math.sign(s) * Math.abs(s) ** e * h / 2, c, s]); }
  for (const [z, k2, nz] of [[-l / 2, 0.86, -0.4], [-l / 2 + 0.4, 1, 0], [l / 2 - 0.4, 1, 0], [l / 2, 0.86, 0.4]] as V3[]) rows.push(pts.map(([x, y, nx, ny], i) => g.vert(x * k2, y * k2, z, nx, ny, nz, i, z)));
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < k; j++) g.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
  for (const s of [0, 3]) { const c = g.vert(0, 0, s ? l / 2 : -l / 2, 0, 0, s ? 1 : -1, 0, 0), o = rows[s]; for (let j = 0; j < k; j++) if (s) g.tri(c, o[j], o[j + 1]); else g.tri(c, o[j + 1], o[j]); }
}

/** The default black of the appearance stands for the finish the maker delivers, any other colour is anodised over it. */
export const bellColor = (l: Layout): string => { const c = l.config.appearance.motor_color.toLowerCase(); return c === DEFAULT_APPEARANCE.motor_color ? l.motor.design.bell_color : c; };

/** Spinning part: bell, magnets, shaft, nut. */
export function motorBell(b: Build): Geo {
  const g = new Geo(), { l, q, pal } = b, m = l.motor, D = l.motorDim, R = D.od / 2, r = D.d / 2, small = D.d < 14, d = m.design, tone = bellColor(l);
  const col = surf(tone, 0.33, 1, PAT.turned), raw = surf([0.78, 0.79, 0.8], 0.22, 1, PAT.turned);
  const y0 = small ? 1.6 : 2.9, top = D.height - (small ? 1.2 : D.d < 20 ? 2.2 : 4), seg = b.n(72, 24, 10), wall = small ? 0.55 : D.d < 20 ? 0.9 : 1.25;
  const crown = small ? 0.7 : 1.3;
  g.s = col;
  if (q === 2) { g.lathe([[R, D.height * 0.28], [R, top], [R * 0.9, top + 0.1], [r * 0.45, D.height], [0, D.height]], seg); g.cyl(D.shaft / 2 + 0.6, l.hubHeight + 3, 5, 0, D.height); return g; }
  // Flux ring with two diamond cut edges
  g.lathe([[R - wall, y0], [R - 0.3, y0], [R, y0 + 0.3], [R, top - 0.9]], seg);
  g.s = raw; g.lathe([[R, top - 0.9], [R - 0.55, top - 0.25]], seg);
  g.s = col; g.lathe([[R - 0.55, top - 0.25], [R - wall - 0.7, top + 0.05]], seg);
  g.s = { ...pal.steel, rough: 0.45 }; g.lathe([[R - wall, top - 0.6], [R - wall, y0]], seg);
  if (q === 0) {
    g.s = surf('#ffffff', 0.36, 0.7, PAT.atlas);
    const uv = bellBand(b.atlas, l, tone), hBand = Math.min(4.4, (top - y0) * 0.45), yb = (y0 + top) / 2 - hBand / 2;
    g.lathe([[R + 0.02, yb], [R + 0.02, yb + hBand]], 60, 0, Math.PI * 2, (a, t) => [uv[0] + (uv[2] - uv[0]) * (a / (Math.PI * 2)), uv[1] + (uv[3] - uv[1]) * Math.min(1, t / hBand)]);
    g.s = pal.magnet;
    for (let i = 0; i < m.poles; i++) { const a = (i / m.poles) * Math.PI * 2, h = (Math.PI / m.poles) * 0.88; g.lathe([[R - wall - 0.9, y0 + 0.4], [R - wall, y0 + 0.4]], 2, a - h, a + h); g.lathe([[R - wall - 0.9, y0 + 0.5 + D.h], [R - wall - 0.9, y0 + 0.4]], 2, a - h, a + h); }
  }
  // Cap with the spokes of this product line
  const n = d.spokes, ri = Math.max(D.shaft / 2 + 1.4, r * 0.42), ro = R - wall - 0.8;
  const wins: Sdf[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, st = Math.PI / n;
    const p = (rad: number, ang: number): [number, number] => [Math.sin(ang) * rad, Math.cos(ang) * rad];
    if (d.bell === 'solid') wins.push(circle(...p((ri + ro) / 2 + 0.4, a), (ro - ri) * 0.34), ...(q === 0 ? [circle(...p(ro - 1.2, a + st), 0.7)] : []));
    else if (d.bell === 'turbine') wins.push(polygon([p(ri + 0.6, a - st * 0.5), p(ro - 0.4, a + st * 0.35), p(ro - 0.4, a + st * 1.45), p(ri + 0.6, a + st * 0.35)], 0.35));
    else if (d.bell === 'cage') wins.push(polygon([p(ri + 0.2, a - st * 0.55), p(ro, a - st * 0.82), p(ro + 0.3, a), p(ro, a + st * 0.82), p(ri + 0.2, a + st * 0.55)], 0.3));
    else if (d.bell === 'unibell') wins.push(polygon([p(ri + 0.2, a - st * 0.5), p(ro, a - st * 0.72), p(ro + 0.2, a), p(ro, a + st * 0.72), p(ri + 0.2, a + st * 0.5)], 0.25));
    else wins.push(polygon([p(ri + 0.7, a - st * 0.42), p(ro - 0.3, a - st * 0.66), p(ro, a), p(ro - 0.3, a + st * 0.66), p(ri + 0.7, a + st * 0.42)], 0.5));
  }
  const cap = cutSoft(0.4, circle(0, 0, R - wall - 0.5), ...wins);
  const dome = (x: number, z: number) => crown * (1 - Math.min(1, Math.hypot(x, z) / (R - wall)) ** 2);
  g.plate(b.shape(q === 0 ? 'bell' : 'bell-mid', cap, [-R, -R, R, R]), top - (small ? 1 : 1.9), top + 0.05, q === 0 ? 0.25 : 0, undefined, 0, true, dome);
  // Prop seat, shaft and fixing
  const seat = D.height, hub = l.hubHeight, s2 = b.n(28, 12);
  g.s = col; g.lathe([[ri + 0.2, top + crown * 0.7], [ri, seat - 0.3], [ri - 0.3, seat], [0, seat]], s2);
  if (d.mount === 'nut') {
    g.s = pal.steel; g.at([0, seat, 0], () => { g.s = { ...pal.steel, pat: PAT.turned }; g.lathe([[D.shaft / 2, 0], [D.shaft / 2, hub + 7.4], [D.shaft / 2 - 0.6, hub + 8], [0, hub + 8]], s2); });
    const nut = surf(d.base_color === tone ? '#101114' : d.base_color, 0.3, 1);
    g.at([0, seat + hub, 0], () => { g.s = nut; g.lathe([[2.6, 0], [5.2, 0], [5.4, 0.5], [5.0, 1.2], [4.4, 1.3]], s2); g.hex(4.55, 4.3, 1.1, 6, 0.5); g.s = surf('#2b6bd0', 0.5); g.ring(2.55, 3.3, 0.5, s2, 0, 5.1); });
  } else if (d.mount === 'tmount') {
    g.s = pal.steel; g.cyl(D.shaft / 2, hub + 2.2, s2, 0.3, seat);
    for (const k of [-1, 1]) g.at([k * Math.min(2.5, ri * 0.8), seat + hub, 0], () => { g.s = pal.blackSteel; g.lathe([[1.7, 0], [1.7, 0.7], [1.2, 1.3], [0.7, 1.3], [0.6, 0.5], [0, 0.5]], b.n(14, 7)); });
  } else { g.s = pal.steel; g.cyl(D.shaft / 2, hub + 1.6, s2, 0.15, seat); }
  return g;
}

// ── Propellers
export interface BladeCut { /** Remaining length 0..1 per blade. */ len: number[]; nick: number }
/** Clear dyed polycarbonate comes out of a polished mould, the dark glass filled nylon is matte. */
const gloss = (color: string): number => { const c = new THREE.Color(color); return 0.13 + 0.20 * Math.max(0, 1 - (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 0.12); };
/**
 * One propeller around its own hub centre. `dir` is +1 for props that turn counter-clockwise seen from above. Vertex alpha carries the optical thickness of the plastic.
 */
export function propGeo(l: Layout, dir: 1 | -1, q: 0 | 1 | 2, dmg?: BladeCut): Geo {
  const g = new Geo(), p = l.prop, R = l.propRadius, hubR = p.design.hub_mm / 2, hub = l.hubHeight, carbon = !!p.design.carbon;
  const base = carbon ? surf([0.05, 0.05, 0.053], 0.3, 0, PAT.twill) : tint(surf(l.config.appearance.prop_color, gloss(l.config.appearance.prop_color), 0, PAT.plain), 0.42);
  const alphaAt = (th: number) => (carbon ? 1 : 1 - Math.exp(-(0.26 + th * 0.52)));
  const setA = (a: number) => { g.raw.col[(g.nv - 1) * 4 + 3] = Math.round(255 * a); };
  g.s = base;
  // Hub with a stepped bore
  const nh = q === 0 ? 40 : q === 1 ? 14 : 7, bore = l.motorDim.shaft / 2 + 0.05, start = g.nv;
  g.lathe([[bore, -hub / 2], [hubR - 0.4, -hub / 2], [hubR, -hub / 2 + 0.4], [hubR, hub / 2 - 0.6], [hubR - 0.6, hub / 2], [bore, hub / 2], [bore, -hub / 2]], nh);
  for (let i = start; i < g.nv; i++) g.raw.col[i * 4 + 3] = Math.round(255 * (carbon ? 1 : 0.93));
  const nr = q === 0 ? 26 : q === 1 ? 10 : 5, nc = q === 0 ? 11 : q === 1 ? 5 : 2;
  const rand = rng(hash(p.id) + (dmg ? 7 : 0));
  // Chord distribution, normalised to the mean chord of the data sheet
  const shape = (t: number): number => {
    const rise = 0.62 + 0.75 * Math.sin(Math.min(1, t * 1.55 + 0.12) * Math.PI * 0.5) - 0.42 * Math.max(0, t - 0.42) ** 1.3;
    const e = 1 - t;
    const tip = p.design.tip;
    const cap = tip === 'square' ? Math.min(1, (e / 0.035 + 0.35)) : tip === 'bullnose' ? Math.min(1, e / 0.02 + 0.75) : tip === 'sickle' ? Math.min(1, Math.sqrt(Math.max(0, e / 0.16)) + 0.10) : Math.min(1, Math.sqrt(Math.max(0, e / 0.11)) + 0.08);
    return rise * cap;
  };
  const sweep = (t: number) => (p.design.tip === 'sickle' ? 0.55 * Math.max(0, t - 0.55) ** 1.6 * 2.2 : 0.12 * t * t);
  for (let k = 0; k < p.blades; k++) {
    const a0 = (k / p.blades) * Math.PI * 2, ca = Math.cos(a0), sa = Math.sin(a0), len = dmg?.len[k % dmg.len.length] ?? 1;
    if (len <= 0) continue;
    const rows: number[][] = [];
    const jag = Array.from({ length: nc + 1 }, () => (rand() - 0.5) * 0.09);
    const nick = Array.from({ length: nr + 1 }, () => (dmg && rand() < dmg.nick ? 0.06 + rand() * 0.16 : 0));
    const sect = (i: number, c: number, side: 1 | -1): V3 => {
      const f0 = i / nr, f = 0.52 * f0 + 0.48 * (1 - (1 - f0) ** 2.4), root = hubR * 0.72, cs = c / nc;
      const end = len < 1 ? len + jag[c] : 1;
      const t = f * end, r = root + (R - root) * t;
      const chord = p.chord_mm * shape(t) * (1 + 0.55 * Math.max(0, 0.16 - t) / 0.16 * 0);
      const beta = Math.min(0.95, Math.atan2(p.pitch_in * 25.4, 2 * Math.PI * Math.max(r, R * 0.24)) + 0.03);
      // s runs from the trailing (0) to the leading edge (1)
      const s0 = Math.max(cs, nick[i]), x = (s0 - 0.42) * chord - sweep(t) * p.chord_mm;
      const thick = p.chord_mm * (carbon ? 0.07 : 0.115) * (1 - 0.55 * t) * Math.min(1, 0.4 + shape(t));
      const prof = Math.sqrt(Math.max(0, 1 - ((s0 - 0.62) / (s0 > 0.62 ? 0.38 : 0.62)) ** 2)) * 0.5, camber = 0.055 * chord * (1 - ((s0 - 0.45) / 0.55) ** 2);
      const y = camber + side * thick * prof * (side > 0 ? 1.15 : 0.7);
      const along = x * Math.cos(beta) - y * Math.sin(beta), up = x * Math.sin(beta) + y * Math.cos(beta);
      return [dir * along, up + hub * 0.06 - t * t * R * 0.008, r];
    };
    for (const side of [1, -1] as const) {
      const grid: number[][] = [];
      for (let i = 0; i <= nr; i++) {
        const row: number[] = [];
        for (let c = 0; c <= nc; c++) {
          const P = sect(i, c, side), du = sect(Math.min(nr, i + 1), c, side), d0 = sect(Math.max(0, i - 1), c, side), cu = sect(i, Math.min(nc, c + 1), side), c0 = sect(i, Math.max(0, c - 1), side);
          const e1 = [du[0] - d0[0], du[1] - d0[1], du[2] - d0[2]], e2 = [cu[0] - c0[0], cu[1] - c0[1], cu[2] - c0[2]];
          let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
          if (ny * side < 0) { nx = -nx; ny = -ny; nz = -nz; }
          const edge = c === 0 || c === nc ? 0.35 : 1;
          // Rounded edges: lean the normal outwards at the leading and trailing edge.
          const lean = (c === nc ? 1 : c === 0 ? -1 : 0) * 0.9 * Math.hypot(nx, ny, nz) * dir;
          nx += lean;
          const X = P[0] * ca + P[2] * sa, Z = -P[0] * sa + P[2] * ca;
          row.push(g.vert(X, P[1], Z, nx * ca + nz * sa, ny, -nx * sa + nz * ca, P[0], P[2]));
          const t0 = i / nr, t = 0.52 * t0 + 0.48 * (1 - (1 - t0) ** 2.4); setA(alphaAt(p.chord_mm * 0.115 * (1 - 0.6 * t) * edge));
        }
        grid.push(row);
      }
      const fwd = side * dir > 0;
      for (let i = 0; i < nr; i++) for (let c = 0; c < nc; c++) if (fwd) g.quad(grid[i][c], grid[i + 1][c], grid[i + 1][c + 1], grid[i][c + 1]); else g.quad(grid[i][c], grid[i][c + 1], grid[i + 1][c + 1], grid[i + 1][c]);
      rows.push(grid[nr]);
    }
    // Close the tip (visible on broken blades)
    for (let c = 0; c < nc; c++) { const [u, d2] = rows; if (dir > 0) g.quad(u[c], d2[c], d2[c + 1], u[c + 1]); else g.quad(u[c], u[c + 1], d2[c + 1], d2[c]); }
  }
  return g;
}
/** Volume swept by the blades: an upper and a lower skin. Attribute aDisc = (radius 0..1, angular width of a blade). */
export function discGeometry(l: Layout, seg = 56): THREE.BufferGeometry {
  const p = l.prop, R = l.propRadius, r0 = p.design.hub_mm * 0.46, rings = 9, pos: number[] = [], nor: number[] = [], disc: number[] = [], idx: number[] = [];
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= rings; i++) {
      const t = i / rings, r = r0 + (R - r0) * t, beta = Math.min(0.95, Math.atan2(p.pitch_in * 25.4, 2 * Math.PI * Math.max(r, R * 0.24))), c = p.chord_mm * (0.75 + 0.45 * Math.sin(Math.min(1, t * 1.5) * 1.57) - 0.35 * t * t);
      const h = side * c * Math.sin(beta) * 0.45;
      for (let k = 0; k <= seg; k++) { const a = (k / seg) * Math.PI * 2; pos.push(Math.sin(a) * r * 0.001, h * 0.001, Math.cos(a) * r * 0.001); nor.push(0, 1, 0); disc.push(r / R, Math.min(1.6, (c * Math.cos(beta)) / r)); }
    }
    for (let i = 0; i < rings; i++) for (let k = 0; k < seg; k++) { const a = base + i * (seg + 1) + k, b2 = a + seg + 1; idx.push(a, b2, b2 + 1, a, b2 + 1, a + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aDisc', new THREE.Float32BufferAttribute(disc, 2)); g.setIndex(idx); g.computeBoundingSphere();
  return g;
}

// ── Battery
export function buildBattery(b: Build): void {
  const { l, q, pal, atlas } = b, B = l.battery, [w, h, len] = B.size_mm, d = B.design, up = l.battery_.top ? 1 : -1;
  const g = b.group('battery', 'battery', [0, up * 96, 0]), p = l.battery_.pos;
  const F = batteryFaces(atlas, B), lab = surf('#ffffff', 0.34, 0, PAT.atlas, 0.55), endS = surf('#ffffff', 0.4, 0, PAT.atlas, 0.2);
  g.put([p[0], p[1], p[2]], [0, 0, 0], () => {
    if (d.cell && q < 2) {
      // Cylindrical cells under a tight wrap: the bumps show on the long side.
      const cd = d.cell === '18650' ? 18.4 : 21.3, nx = Math.round(w / cd), ny = Math.max(1, Math.round(h / cd)), nl = Math.max(1, Math.round(len / (d.cell === '18650' ? 69 : 74)));
      const base = surf(d.base, 0.4, 0, PAT.plain, 0.4);
      for (let k = 0; k < nl; k++) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const cl = len / nl - 3;
        g.s = base;
        g.put([(i - (nx - 1) / 2) * cd, (j - (ny - 1) / 2) * cd * 0.93, (k - (nl - 1) / 2) * (len / nl) - cl / 2], [90, 0, 0], () => g.cyl(cd / 2, cl, b.n(26, 12), 0.8));
      }
      g.s = lab;
      g.at([0, 0, 0], () => g.box(w * 0.985 - cd * 0.55, h + 0.5, len * 0.62, 0.6, { top: { uv: F.wide, s: lab, turn: 1 }, bottom: { uv: F.wide, s: lab, turn: 1 } }));
      g.s = base;
      g.box(w + 0.4, h * 0.5, len * 0.6, 0.4);
    } else if (q === 2) { g.s = surf(d.base, 0.4); g.box(w, h, len, 0, { top: { uv: F.wide, s: lab, turn: 1 }, left: { uv: F.side, s: lab }, right: { uv: F.side, s: lab } }); } else {
      g.s = surf(d.base, 0.36, 0, PAT.plain, 0.5);
      // Pouch cells bulge a little; two stacked boxes with big bevels read as shrink wrap.
      g.box(w, h, len - 3, Math.min(2.2, h * 0.2), { top: { uv: F.wide, s: lab, turn: 1 }, bottom: { uv: F.wide, s: lab, turn: 1 }, left: { uv: F.side, s: lab }, right: { uv: F.side, s: lab }, front: { uv: F.end, s: endS } });
      g.at([0, 0, 0], () => g.box(w - 3, h - 3, len, 1.2));
    }
  });
  leads(b, g, B, up);
  if (q < 2 && !(l.frame.design.build === 'whoop')) strap(b, w, h);
}

/** Main lead, balance plug and the mated power connector. */
function leads(b: Build, g: Geo, B: BatterySpec, up: number): void {
  const { l, q, pal } = b, [w, h, len] = B.size_mm, p = l.battery_.pos, z = p[2] + len / 2 - 0.5, plug = B.design.plug, n = b.n(8, 5, 3);
  if (l.frame.design.build === 'whoop') {
    if (q === 2) return;
    // Single cell plug on two short wires
    const zc = l.zBack + 5;
    g.s = pal.red; g.tube([[p[0] + 1.6, p[1], z], [2, p[1] + 1, z + 4], [1.4, l.board.escY - 1, zc + 3], [1.2, l.board.escY, zc]], 0.75, n, 12);
    g.s = pal.black; g.tube([[p[0] - 1.6, p[1], z], [-2, p[1] + 1, z + 4.4], [-1.4, l.board.escY - 1, zc + 3.4], [-1.2, l.board.escY, zc]], 0.75, n, 12);
    g.s = surf('#e9e4d4', 0.45, 0, PAT.grain); g.at([0, l.board.escY, zc - 3], () => g.box(6, 3.8, 6.6, 0.5));
    const e = b.group('esc', 'esc', [0, 0, 0]); e.s = pal.red; e.tube([[1, l.board.escY, zc - 5], [1.2, l.board.escY + 0.4, zc - 9], [1.4, l.board.escY + 0.4, l.board.half - 2]], 0.7, n, 6); e.s = pal.black; e.tube([[-1, l.board.escY, zc - 5], [-1.2, l.board.escY + 0.4, zc - 9], [-1.4, l.board.escY + 0.4, l.board.half - 2]], 0.7, n, 6);
    return;
  }
  const big = plug === 'xt90', gauge = plug === 'xt30' ? 1.15 : big ? 2.6 : 1.75, cw = plug === 'xt30' ? 10 : big ? 20 : 15.8, ch = plug === 'xt30' ? 5 : big ? 10.5 : 8, cl = plug === 'xt30' ? 13 : big ? 23 : 17;
  // Connector lies on the side of the tail, half in the air like on every bench.
  const side = 1, cx = side * (l.width / 2 + 3), cy = l.topPlateY - 3, cz = Math.min(l.zBack - 2, z + 6);
  const yb = p[1] - up * h * 0.12;
  g.s = pal.red; g.tube([[p[0] + w * 0.2, yb, z], [p[0] + w * 0.24, yb, z + gauge * 5], [cx * 0.8, (yb + cy) / 2 + 2, z + gauge * 7], [cx + cw * 0.25, cy, cz + cl * 0.9], [cx + cw * 0.25, cy, cz + cl * 0.42]], gauge, n, b.n(26, 12, 5));
  g.s = pal.black; g.tube([[p[0] + w * 0.02, yb, z], [p[0] + w * 0.05, yb, z + gauge * 5.6], [cx * 0.6, (yb + cy) / 2 + 1, z + gauge * 8.4], [cx - cw * 0.25, cy, cz + cl * 0.95], [cx - cw * 0.25, cy, cz + cl * 0.42]], gauge, n, b.n(26, 12, 5));
  const con = (gg: Geo, zz: number, hollow: boolean) => gg.at([cx, cy, zz], () => { gg.s = pal.yellow; gg.box(cw, ch, cl * 0.52, 0.9); if (q === 0) { gg.s = tint(pal.yellow, 0.8); for (const k of [-0.6, 0, 0.6]) gg.at([0, 0, k * cl * 0.36], () => gg.box(cw + 0.5, ch * 0.7, 0.8, 0.2)); } if (!hollow && q < 2) { gg.s = pal.gold; for (const k of [-1, 1]) gg.put([k * cw * 0.25, 0, -cl * 0.26], [-90, 0, 0], () => gg.cyl(gauge * 0.95, cl * 0.2, n)); } });
  con(g, cz + cl * 0.27, false);
  const e = b.group('lead', 'esc', [0, 6, 26]);
  con(e, cz - cl * 0.27, true);
  const ez = l.board.half - 1.5, ey = l.board.escY + 2;
  e.s = pal.red; e.tube([[cx + cw * 0.25, cy, cz - cl * 0.5], [cx + cw * 0.2, cy, cz - cl * 0.9], [l.width * 0.34, (cy + ey) / 2, (cz + ez) / 2], [4, ey + 2, ez + 5], [3.6, ey, ez]], gauge, n, b.n(24, 11, 4));
  e.s = pal.black; e.tube([[cx - cw * 0.25, cy, cz - cl * 0.5], [cx - cw * 0.25, cy - 1, cz - cl * 0.9], [l.width * 0.2, (cy + ey) / 2 - 2, (cz + ez) / 2], [-3, ey + 2.4, ez + 5], [-3.6, ey, ez]], gauge, n, b.n(24, 11, 4));
  if (q === 2 || B.cells < 2) return;
  // Balance lead
  const cols = ['#101012', '#c4161c', '#e0b61a', '#2a7de0', '#e6e6e6', '#2f9a4a', '#e07a1a', '#8a55c8', '#c4161c'], m = B.cells + 1, bx = -w * 0.26, bz = z - len * 0.02;
  const end: V3 = [-l.width * 0.42, l.topPlateTop + 3 * up, z + 9];
  const rows = q === 0 ? m : Math.min(m, 3);
  for (let i = 0; i < rows; i++) {
    const k = (i / Math.max(1, rows - 1) - 0.5);
    g.s = surf(cols[i], 0.5);
    g.tube([[bx + k * 5, yb + h * 0.12, bz], [bx + k * 7, yb + h * 0.1, bz + 8 + k * 2], [end[0] + 7 + k * 5, (yb + end[1]) / 2, z + 15 + k * 2], [end[0] + k * m * 2, end[1] + 3.6 * up, end[2] + 4], [end[0] + k * m * 2, end[1], end[2]]], 0.55, b.n(6, 3), b.n(18, 8));
  }
  g.s = surf('#ece7da', 0.45, 0, PAT.grain); g.at([end[0], end[1] - 3 * up, end[2]], () => g.box(m * 2.2, 6.4, 5, 0.4));
}

/** Webbing around pack and top plate, with buckle and hook-and-loop tail. */
function strap(b: Build, w: number, h: number): void {
  const { l, q, pal } = b, top = l.battery_.top, [, y, z] = l.battery_.pos, g = b.group('battery', 'battery', [0, 96, 0]);
  const plateY = top ? l.topPlateY - 0.8 : l.bellyY + l.frame.design.bottom + 1, hw = w / 2 + 0.9, up = top ? 1 : -1, yTop = y + up * (h / 2 + 0.9), sw = Math.min(l.width / 2 - 5.5, 14.5);
  const by = Math.min((l.zBack - l.zFront) * 0.18, l.battery_.size[2] * 0.26), count = l.battery_.size[2] > 100 ? 2 : 1, half = Math.min(10, l.battery_.size[2] * 0.12);
  for (let c = 0; c < count; c++) {
    const zc = z + (count === 2 ? (c ? by : -by) : l.battery_.size[2] * 0.06);
    // Closed loop profile in x/y, extruded along z
    const P: [number, number][] = [[-sw, plateY], [sw, plateY], [hw, y - up * h * 0.42], [hw, yTop - up * 1.6], [hw - 1.6, yTop], [-hw + 1.6, yTop], [-hw, yTop - up * 1.6], [-hw, y - up * h * 0.42]];
    g.s = pal.strap;
    const t = 0.7;
    let per = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], e = P[(i + 1) % P.length], dx = e[0] - a[0], dy = e[1] - a[1], n = Math.hypot(dx, dy), nx = (dy / n) * up, ny = (-dx / n) * up;
      for (const [o, s] of [[t, 1], [0, -1]]) {
        const v = [[a, -half], [e, -half], [e, half], [a, half]].map(([pt, zz], k) => { const q2 = pt as [number, number]; return g.vert(q2[0] + nx * (o as number), q2[1] + ny * (o as number), zc + (zz as number), nx * (s as number), ny * (s as number), 0, (zz as number), per + (k === 1 || k === 2 ? n : 0)); });
        if ((s as number) * up > 0) g.quad(v[0], v[1], v[2], v[3]); else g.quad(v[3], v[2], v[1], v[0]);
      }
      for (const zz of [-half, half]) { const v = [g.vert(a[0], a[1], zc + zz, 0, 0, Math.sign(zz)), g.vert(e[0], e[1], zc + zz, 0, 0, Math.sign(zz)), g.vert(e[0] + nx * t, e[1] + ny * t, zc + zz, 0, 0, Math.sign(zz)), g.vert(a[0] + nx * t, a[1] + ny * t, zc + zz, 0, 0, Math.sign(zz))]; if (zz * up > 0) g.quad(v[0], v[1], v[2], v[3]); else g.quad(v[3], v[2], v[1], v[0]); }
      per += n;
    }
    if (q === 0) {
      // Doubled tail with stitching and a steel buckle at the edge
      g.at([w * 0.10, yTop + up * 1.15, zc], () => g.box(w * 0.62, 0.8, half * 1.94, 0.25));
      g.s = pal.blackSteel;
      for (const k of [-1, 1]) g.at([hw - 2.4, yTop + up * 1.5, zc + k * (half + 0.9)], () => g.box(5, 1.5, 1.3, 0.4));
      g.at([hw - 4.6, yTop + up * 1.6, zc], () => g.box(1.3, 1.5, half * 2 + 3, 0.4));
      g.s = surf('#d7d9dc', 0.7);
      for (let i = 0; i < 9; i++) g.at([-w * 0.17, yTop + up * 1.62, zc + (i - 4) * half * 0.2], () => g.box(0.35, 0.2, half * 0.11));
    }
  }
}

/** Three phase wires per motor, flat along the arm, plus the tape that holds them. */
export function buildWires(b: Build): void {
  const { l, q, pal } = b, D = l.motorDim, whoop = l.frame.design.build === 'whoop', small = D.d < 14;
  const r = small ? 0.42 : D.d < 20 ? 0.7 : D.d < 28 ? 0.95 : 1.4, gap = r * 2.15;
  const wire = [surf('#17171a', 0.5), surf('#17171a', 0.5), surf('#17171a', 0.5)];
  l.motors.forEach(([mx, mz], i) => {
    const g = b.group(`wires${i}`, 'motor', [Math.sign(mx) * 34, 4, Math.sign(mz) * 34]);
    const [rx, rz] = whoop ? [0, 0] : armRoot(b, i), dx = mx - rx, dz = mz - rz, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, px = -uz, pz = ux;
    const bx = Math.sign(mx) * (l.board.half - 1.2), sx = Math.sign(mz), by = l.board.escY + 1;
    const lift = whoop ? 0.9 : 0;
    for (let k = -1; k <= 1; k++) {
      const o = k * gap, at = (d: number, y: number, s = 1): V3 => [rx + ux * d + px * o * s, y + lift, rz + uz * d + pz * o * s];
      const pad: V3 = [bx, by, sx * l.board.half * 0.52 + k * (l.board.half * 0.2)];
      const near = Math.max(l.board.half + 7, len * 0.30);
      g.s = wire[k + 1];
      g.tube([at(len - D.od * 0.30, small ? 1.6 : 2.7, 1.3), at(len - D.od * 0.62, r * 1.5 + 0.2, 1.2), at(len * 0.72, r + 0.15), at((len * 0.72 + near) / 2, r + 0.15), at(near, r + 0.4 + (l.deckY > 0 && !whoop ? l.deckY : 0)), [(bx + rx + ux * near) / 2, by + 1.2, (pad[2] + rz + uz * near + pz * o) / 2], pad], r, b.n(8, 5, 3), b.n(34, 15, 5));
      if (q === 0) { g.s = pal.tin; g.at(pad, () => g.sphere(r * 1.35, 8)); }
    }
    if (q < 2 && !whoop) {
      const a = Math.atan2(-ux, -uz) * 180 / Math.PI, W = l.frame.arm_width_mm + 0.5, H = l.frame.arm_thickness_mm + r * 2 + 0.7, m = len * 0.62;
      g.s = pal.heat;
      g.put([rx + ux * m, r + 0.2 - H / 2 + 0.2, rz + uz * m], [0, a, 0], () => g.box(W, H, Math.min(16, len * 0.17), 0.9));
    }
  });
}
/** Colour matched led strips, guards, skids and bumpers that repeat on every arm. */
export function perArm(b: Build, form: string): void {
  const { l, q, pal } = b, id = l.extras_.find((e) => e.part.design.form === form)!.part.id;
  l.motors.forEach(([mx, mz], i) => {
    const g = b.group(`${id}${i}`, 'extra', [Math.sign(mx) * 60, form === 'armled' ? -14 : -20, Math.sign(mz) * 60]);
    const [rx, rz] = armRoot(b, i), dx = mx - rx, dz = mz - rz, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, yaw = Math.atan2(-ux, -uz) * 180 / Math.PI;
    const ta = l.frame.arm_thickness_mm, R = l.motorDim.od / 2;
    if (form === 'skid') {
      g.s = pal.tpu;
      g.put([mx, l.armBottom - 5.5, mz], [0, yaw, 0], () => { g.lathe([[2.2, -5.5], [4.4, -4.6], [5.2, 0], [R * 0.62, 5.5], [0, 5.5]], b.n(24, 10, 5)); });
    } else if (form === 'bumper') {
      g.s = pal.tpu;
      const f = cutSoft(0.6, union(3, circle(0, 0, R + 4.4), rbox(0, -3, R * 0.8, R + 2.4, 4)), circle(0, 0, R + 1.6), rbox(0, R + 6, l.frame.arm_width_mm * 0.62, R + 6, 1));
      g.put([mx, 0, mz], [0, yaw, 0], () => g.plate(b.shape('bumper', f, [-R - 6, -R - 8, R + 6, R + 8]), l.armBottom - 1.4, 4.2, q === 2 ? 0 : 0.7, undefined, 0, false));
    } else if (form === 'armled') {
      // The strip follows the edge of the arm, which gets narrower towards the motor.
      const w = l.frame.arm_width_mm / 2, arm = l.frame.design.arm, half = (d: number) => w * (arm === 'straight' ? 1 : arm === 'slim' ? (d < len * 0.45 ? 1.22 - 0.8 * d / len : 0.86 - 0.29 * (d / len - 0.45)) : 1.22 - 0.44 * d / len);
      const a0 = len * 0.42, a1 = len - R - 4, n = Math.max(3, Math.floor((a1 - a0) / 5.6)), h0 = half(a0), h1 = half(a1), turn = Math.atan2(h0 - h1, a1 - a0) * 180 / Math.PI;
      for (const s of [-1, 1]) {
        const at = (d: number, out: number): V3 => { const o = (h0 + (h1 - h0) * (d - a0) / (a1 - a0) + out) * s; return [rx + ux * d - uz * o, -ta * 0.5, rz + uz * d + ux * o]; };
        g.s = surf('#e8e8e6', 0.5);
        g.put(at((a0 + a1) / 2, 0.45), [0, yaw + turn * s, 0], () => g.box(0.7, ta * 0.86, a1 - a0));
        for (let k = 0; k < n; k++) { g.s = surf('#ffffff', 0.3, 0, PAT.glow); const v0 = g.nv; g.put(at(a0 + ((k + 0.5) / n) * (a1 - a0), 0.95), [0, yaw + turn * s, 0], () => g.box(1.1, ta * 0.62, 3.4, 0.2)); glowU(g, v0, (k + 0.5) / n); }
      }
    } else if (form === 'guard') {
      // Hoop with three arms, clipped under the motor
      g.s = pal.tpu;
      const y = l.propY - 9, hr = l.hoopRadius;
      g.at([mx, y, mz], () => { g.lathe([[hr - 1.2, -3], [hr + 1.4, -3], [hr + 1.8, 0], [hr + 1.4, 3], [hr - 1.2, 3], [hr - 1.7, 0], [hr - 1.2, -3]], b.n(80, 34, 16)); });
      const a0 = Math.atan2(ux, uz);
      for (const k of [-1, 0, 1]) { const a = a0 + k * 0.95; g.tube([[mx + Math.sin(a) * R * 0.7, l.armBottom - 1.5, mz + Math.cos(a) * R * 0.7], [mx + Math.sin(a) * (R + 9), l.armBottom - 0.5, mz + Math.cos(a) * (R + 9)], [mx + Math.sin(a) * hr * 0.72, y - 5, mz + Math.cos(a) * hr * 0.72], [mx + Math.sin(a) * (hr - 0.6), y, mz + Math.cos(a) * (hr - 0.6)]], 2.1, b.n(8, 5, 3), b.n(16, 7, 3)); }
      g.put([mx, l.armBottom - 2.4, mz], [0, 0, 0], () => g.ring(4, R * 0.86, 2.2, b.n(30, 12, 6), 0.4));
    }
  });
}
/** Position along a user strip for the LED animation. */
export function glowU(g: Geo, from: number, u: number): void { g.setUv(from, Math.max(0, u), 0); }
