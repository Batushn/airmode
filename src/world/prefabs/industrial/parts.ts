// Building blocks shared by the industrial prefabs: surfaces, railings, ladders, stairs, trusses, windows, rubble, pipes, lamps.
import { clamp, DEG, lerp, rect, rounded, type Kit, type P2, type P3 } from './kit';
import type { Cell } from './surfaces';

// ── canonical surfaces, so that prefabs share materials (one material = one draw call for the whole map)
export const TEX = {
  conc: ['concrete_wall_008', 'damaged_concrete_floor'], slab: ['concrete_slab_wall'], floor: ['garage_floor', 'damaged_concrete_floor'], precast: ['concrete_wall_001'],
  block: ['concrete_block_wall'], brick: ['worn_brick_wall'], red: ['red_brick'], broke: ['broken_brick_wall'], plaster: ['white_plaster_02'], corr: ['corrugated_iron_02'], corrRust: ['rusty_corrugated_iron'],
  cladding: ['box_profile_metal_sheet'], plank: ['wood_planks_grey'], ply: ['plywood'], osb: ['oriented_strand_board'], asphalt: ['asphalt_02'], ballast: ['gravel_floor'], pine: ['raw_plank_wall'], roofing: ['bitumen'],
  plate: ['metal_plate'], gravel: ['gravel_floor'], sand: ['sand_01'], stone: ['rock_wall_08'], shutter: ['painted_metal_shutter'],
} as const;
/** The scanned wall is khaki; the tone brings it back to cement grey. */
export const conc = (k: Kit, s = 1): Kit => k.tex('concrete_wall_008', { variation: 0.6, overlay: { texture: 'damaged_concrete_floor', amount: 0.3, scale: 3.1 } }, [0.75 * s, 0.82 * s, 1.0 * s]);
/** Old slab, dusty. */
/** `wetness` is the share of the rain on the map that reaches the floor, less than 1 under a roof. */
export const concFloor = (k: Kit, s = 0.9, wetness = 1): Kit => k.tex('garage_floor', { variation: 0.6, wetness, overlay: { texture: 'damaged_concrete_floor', amount: 0.14, scale: 3.7 } }, [0.86 * s, 1.0 * s, 1.15 * s]);
export const render = (k: Kit, s = 1): Kit => k.tex('white_plaster_02', { variation: 0.5, scale: 2.4 }, [0.86 * s, 0.93 * s, s]);
export const concSlab = (k: Kit, shade = 0.95): Kit => k.tex('concrete_slab_wall', { variation: 0.4 }, shade);
export const precast = (k: Kit, shade = 0.9): Kit => k.tex('concrete_wall_001', { variation: 0.5 }, shade);
export const block = (k: Kit, shade = 1): Kit => k.tex('concrete_block_wall', { variation: 0.4 }, shade);
export const brick = (k: Kit, shade = 1): Kit => k.tex('worn_brick_wall', { variation: 0.4 }, shade);
/** The scanned set is new and orange; old works brick is browner and sooty. */
export const redBrick = (k: Kit, s = 0.92): Kit => k.tex('red_brick', { variation: 0.5 }, [0.74 * s, 0.82 * s, 0.92 * s]);
export const corr = (k: Kit, shade = 1): Kit => k.tex('corrugated_iron_02', { variation: 0.5 }, shade);
export const corrRust = (k: Kit, shade = 1): Kit => k.tex('rusty_corrugated_iron', { variation: 0.5 }, shade);
/** Crushed stone: the scanned set is tan, quarries and railways are grey. */
export const grit = (k: Kit, s = 1): Kit => k.tex('gravel_floor', { variation: 0.4 }, [0.46 * s, 0.63 * s, 0.96 * s]);
export const plank = (k: Kit, shade = 1): Kit => k.tex('wood_planks_grey', { variation: 0.3 }, shade);
export const ply = (k: Kit, shade = 0.9, wetness = 1): Kit => k.tex('plywood', { variation: 0.3, wetness }, shade);
export const osb = (k: Kit, shade = 0.9): Kit => k.tex('oriented_strand_board', { variation: 0.3 }, shade);
export const asphalt = (k: Kit, shade = 1): Kit => k.tex('asphalt_02', { variation: 0.5 }, shade);
/** Broken stone of 4 to 6 cm, a little brown from the brake dust. */
export const ballast = (k: Kit, s = 1): Kit => k.tex('gravel_floor', { variation: 0.5, scale: 6.2, normalScale: 1.6 }, [0.4 * s, 0.52 * s, 0.76 * s]);
/** Sawn softwood that has been outside for a year: pallets, boards, crates. */
export const pine = (k: Kit, s = 1): Kit => k.tex('raw_plank_wall', { variation: 0.3 }, [0.56 * s, 0.6 * s, 0.66 * s]);
export const roofing = (k: Kit, shade = 1): Kit => k.tex('bitumen', { variation: 0.5 }, shade);
export const chequer = (k: Kit, shade = 1): Kit => k.tex('metal_plate', { variation: 0.3 }, shade);

const mid = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const dist = (a: P3, b: P3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// ── railings and access
/** Handrail with knee rail, posts and toe board along a polyline (points at walking level). */
export function railing(k: Kit, pts: P3[], o: { h?: number; every?: number; toe?: boolean; css?: string; wear?: number; far?: number; r?: number } = {}): void {
  const h = o.h ?? 1.1, every = o.every ?? 1.5, r = o.r ?? 0.022;
  k.detail(o.far ?? 110, () => {
    k.steel(o.css ?? '#c9a227', o.wear ?? 0.3);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.round(dist(a, b) / every));
      for (const y of [h, h * 0.52]) k.beam([a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], r * 2, r * 2, { caps: false });
      if (o.toe !== false) k.hit(null, () => k.beam([a[0], a[1] + 0.07, a[2]], [b[0], b[1] + 0.07, b[2]], 0.008, 0.12, { up: [0, 1, 0] }));
      for (let j = i === 0 ? 0 : 1; j <= n; j++) { const p = mid(a, b, j / n); k.post(p[0], p[1], p[2], r * 2, h, r * 2, { skip: '-y' }); }
    }
  }, true, 'metal');
}
/** Vertical ladder in the local XY plane at z, optional safety cage towards +z. */
export function ladder(k: Kit, x: number, y0: number, y1: number, z: number, o: { cage?: boolean; css?: string; wear?: number; far?: number } = {}): void {
  k.detail(o.far ?? 90, () => {
    k.steel(o.css ?? '#8d8f8c', o.wear ?? 0.45);
    for (const s of [-0.22, 0.22]) k.post(x + s, y0, z, 0.05, y1 - y0 + 1.0, 0.012);
    k.hit(null, () => { for (let y = y0 + 0.3; y < y1 + 0.8; y += 0.3) k.box(x, y, z, 0.44, 0.022, 0.022, { skip: '-x+x' }); for (let y = y0 + 1; y < y1; y += 3) for (const s of [-0.22, 0.22]) k.box(x + s, y, z - 0.1, 0.04, 0.012, 0.2); });
    if (o.cage) {
      const R = 0.38, hoop = Array.from({ length: 9 }, (_, i): P2 => { const a = (-20 + (i / 8) * 220) * DEG; return [Math.cos(a) * R, 0.36 + Math.sin(a) * R]; });
      for (let y = y0 + 2.3; y <= y1 + 1; y += 1.1) for (let i = 0; i < 8; i++) k.hit(null, () => k.beam([x + hoop[i][0], y, z + hoop[i][1]], [x + hoop[i + 1][0], y, z + hoop[i + 1][1]], 0.006, 0.05, { up: [0, 1, 0], caps: false }));
      for (const i of [0, 2, 4, 6, 8]) k.beam([x + hoop[i][0], y0 + 2.3, z + hoop[i][1]], [x + hoop[i][0], y1 + 1, z + hoop[i][1]], 0.04, 0.008, { caps: false });
    }
  }, false, 'metal');
}
/** Straight steel stair from a (bottom) to b (top), both on its centre line. */
export function steelStair(k: Kit, a: P3, b: P3, w = 0.9, o: { css?: string; wear?: number; rail?: boolean; railCss?: string } = {}): void {
  const dy = b[1] - a[1], run = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(2, Math.round(dy / 0.19));
  const dx = (b[0] - a[0]) / run, dz = (b[2] - a[2]) / run, sx = -dz, sz = dx;
  const off = (p: P3, s: number): P3 => [p[0] + sx * s, p[1], p[2] + sz * s];
  k.hit('metal', () => {
    k.steel(o.css ?? '#5d6468', o.wear ?? 0.35);
    for (const s of [-w / 2, w / 2]) k.beam(off(a, s), off(b, s), 0.02, 0.24, { up: [0, 1, 0] });
  });
  k.detail(80, () => {
    k.steel(o.css ?? '#5d6468', o.wear ?? 0.35);
    const yaw = Math.atan2(-dz, dx) / DEG;
    for (let i = 1; i <= n; i++) { const p = mid(a, b, (i - 0.4) / n); k.at(p[0], a[1] + (i / n) * dy, p[2], () => { k.box(0, -0.02, 0, 0.26, 0.035, w - 0.03); }, yaw); }
  }, true);
  k.collide([off(a, -w / 2), off(b, -w / 2), off(b, w / 2), off(a, w / 2)], [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2], 'metal');
  if (o.rail !== false) for (const s of [-w / 2, w / 2]) railing(k, [off(a, s), off(b, s)], { toe: false, css: o.railCss, wear: o.wear });
}
/** Concrete flight along +x: starts at x0, y0 and rises to y0 + rise; width along z. Uses the current material. */
export function concStair(k: Kit, x0: number, y0: number, z: number, run: number, rise: number, w: number, dir: 1 | -1 = 1, waist = 0.16): void {
  const n = Math.max(3, Math.round(rise / 0.175)), p: P2[] = [];
  for (let i = 0; i < n; i++) { p.push([(i / n) * run, ((i + 1) / n) * rise], [((i + 1) / n) * run, ((i + 1) / n) * rise]); }
  const d = waist * Math.hypot(run, rise) / run;
  const o: P2[] = [[0, -0.02], ...p, [run, rise - d], [d * run / rise * 0.4, -0.02]];
  k.at(x0, y0, z, () => k.poly(o.map(([x, y]): P2 => [x, y]), [], w, { align: true }), dir > 0 ? 0 : 180);
}

// ── trusses
export interface LatticeOpts { w0: number; w1?: number; d0?: number; d1?: number; bays: number; chord: number; brace: number; style?: 'x' | 'z' | 'k'; faces?: 3 | 4; /** No horizontals between bays. */ open?: boolean; skipFaces?: number[]; up?: P3; solidBrace?: boolean; far?: number }
/** Three or four legged lattice column or box truss from a to b. Uses the current material. */
export function lattice(k: Kit, a: P3, b: P3, o: LatticeOpts): void {
  const w1 = o.w1 ?? o.w0, d0 = o.d0 ?? o.w0, d1 = o.d1 ?? (o.d0 ? o.d0 * (w1 / o.w0) : w1), nf = o.faces ?? 4;
  k.along(a, b, (len) => {
    const corner = (i: number, t: number): P3 => {
      const w = lerp(o.w0, w1, t) / 2, d = lerp(d0, d1, t) / 2;
      if (nf === 3) { const R = w * 2 / Math.sqrt(3), g = (i % 3) * 120 * DEG + 90 * DEG; return [Math.cos(g) * R, t * len, Math.sin(g) * R]; }
      const j = ((i % 4) + 4) % 4;
      return [j === 0 || j === 3 ? -w : w, t * len, j < 2 ? -d : d];
    };
    // Bays get longer where the tower is wide, like real ones
    const ts: number[] = [0];
    const ratio = o.w0 / w1, q = ratio > 1.2 ? Math.pow(1 / ratio, 1 / o.bays) : 1;
    let sum = 0;
    for (let i = 0; i < o.bays; i++) sum += q ** i;
    let acc = 0;
    for (let i = 0; i < o.bays; i++) { acc += q ** i / sum; ts.push(Math.min(1, acc)); }
    for (let i = 0; i < nf; i++) k.beam(corner(i, 0), corner(i, 1), o.chord, o.chord, { caps: false });
    const solid = k.solid;
    if (o.solidBrace === false) k.solid = null;
    const brace = () => {
      for (let f = 0; f < nf; f++) {
        if (o.skipFaces?.includes(f)) continue;
        for (let i = 0; i < o.bays; i++) {
          const p = corner(f, ts[i]), q1 = corner(f + 1, ts[i]), r = corner(f, ts[i + 1]), s = corner(f + 1, ts[i + 1]);
          const m = (x: P3, y: P3) => k.beam(x, y, o.brace, o.brace, { caps: false });
          if (!o.open && (i > 0)) m(p, q1);
          if (o.style === 'z') { if ((i + f) % 2) m(p, s); else m(q1, r); }
          else if (o.style === 'k') { const h = mid(r, s, 0.5); m(p, h); m(q1, h); m(r, s); }
          else { m(p, s); m(q1, r); }
        }
      }
    };
    if (o.far) { const range = k.range; if (!range) k.near(o.far); brace(); k.range = range; } else brace();
    k.solid = solid;
  }, o.up);
}
/** Plane truss between the lower points a and b, height h along `up`. style: warren, pratt or howe diagonals. */
export function planeTruss(k: Kit, a: P3, b: P3, h: number, bays: number, chord: number, brace: number, style: 'warren' | 'pratt' | 'x' = 'warren', o: { rise?: number; ends?: boolean } = {}): void {
  // `rise` bends the top chord into a gable or bow: extra height in the middle
  const top = (t: number): P3 => { const p = mid(a, b, t); return [p[0], p[1] + h + (o.rise ?? 0) * (1 - Math.abs(2 * t - 1)), p[2]]; };
  const low = (t: number): P3 => mid(a, b, t);
  const m = (x: P3, y: P3, s: number) => k.beam(x, y, s, s, { caps: false });
  m(a, b, chord);
  if (o.rise) { m(top(0), top(0.5), chord); m(top(0.5), top(1), chord); } else m(top(0), top(1), chord);
  for (let i = 0; i <= bays; i++) {
    const t = i / bays;
    if (style !== 'warren' && (o.ends !== false || (i > 0 && i < bays)) && dist(low(t), top(t)) > 0.05) m(low(t), top(t), brace);
    if (i === bays) break;
    const u = (i + 1) / bays;
    if (style === 'warren') { const c = (t + u) / 2; m(low(t), top(c), brace); m(top(c), low(u), brace); }
    else if (style === 'pratt') { if (t < 0.5) m(top(t), low(u), brace); else m(low(t), top(u), brace); }
    else { m(top(t), low(u), brace); m(low(t), top(u), brace); }
  }
}
/** Gusset plates where members meet: small thin plates. */
export function gusset(k: Kit, p: P3, s: number, axis: 'x' | 'z' = 'z'): void { k.hit(null, () => { k.box(p[0], p[1], p[2], axis === 'z' ? s : 0.02, s * 0.8, axis === 'z' ? 0.02 : s); }); }

// ── openings
/** Steel glazing in the local XY plane, lower left corner at x, y. */
export function glazing(k: Kit, x: number, y: number, w: number, h: number, nx: number, ny: number, o: { broken?: number; /** Tint: dark for clean office glass. */ glass?: P3; css?: string; wear?: number; bar?: number; frame?: number; far?: number; z?: number; collide?: boolean } = {}): void {
  const broken = o.broken ?? 0.3, bar = o.bar ?? 0.03, fr = o.frame ?? 0.05, z = o.z ?? 0;
  const paint = () => k.steel(o.css ?? '#59625c', o.wear ?? 0.55);
  k.hit(null, () => {
    paint();
    for (const s of [0, 1]) { k.box(x + s * w + (s ? -fr : fr) / 2, y + h / 2, z, fr, h, 0.06, { skip: '-y+y' }); k.box(x + w / 2, y + s * h + (s ? -fr : fr) / 2, z, w - fr * 2, fr, 0.06, { skip: '-x+x' }); }
  });
  const gone: boolean[] = [];
  for (let i = 0; i < nx * ny; i++) gone.push(k.chance(broken));
  k.detail(o.far ?? 130, () => {
    paint();
    for (let i = 1; i < nx; i++) k.box(x + (i / nx) * w, y + h / 2, z, bar, h - fr * 2, 0.035, { skip: '-y+y' });
    for (let j = 1; j < ny; j++) k.box(x + w / 2, y + (j / ny) * h, z, w - fr * 2, bar, 0.035, { skip: '-x+x' });
  });
  const pw = w / nx, ph = h / ny;
  const old = k.range; if (!old) k.near(260);
  k.hit(null, () => {
    k.use(k.s.glass, o.glass ?? 1, 1);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x0 = x + i * pw, y0 = y + j * ph, x1 = x0 + pw, y1 = y0 + ph;
      const u = k.r(0, 0.6), v = k.r(0, 0.6), f = 0.4;
      const uv = (px: number, py: number): P2 => gone[j * nx + i] ? [u + ((px - x0) / pw) * f, v + ((py - y0) / ph) * f] : [(px - x0) / pw, (py - y0) / ph];
      if (!gone[j * nx + i]) { k.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], { uv: [uv(x0, y0), uv(x1, y0), uv(x1, y1), uv(x0, y1)] }); continue; }
      if (k.chance(0.35)) continue;
      // Teeth left in the putty
      for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]] as const) {
        if (k.chance(0.4)) continue;
        const a: P3 = [cx, cy, z], b: P3 = [cx + sx * pw * k.r(0.3, 0.95), cy, z], c: P3 = [cx + sx * pw * k.r(0.05, 0.4), cy + sy * ph * k.r(0.1, 0.35), z], d: P3 = [cx, cy + sy * ph * k.r(0.3, 0.9), z];
        k.quad(a, b, c, d, { uv: [uv(a[0], a[1]), uv(b[0], b[1]), uv(c[0], c[1]), uv(d[0], d[1])] });
      }
    }
  });
  k.range = old;
  if (o.collide !== false && broken < 0.5) k.cbox(x + w / 2, y + h / 2, z, w, h, 0.05, 'glass');
}

// ── damage
/** Jagged closed loop around a centre: a hole knocked into concrete. */
export function jagged(k: Kit, cx: number, cy: number, rx: number, ry: number, n = 14, rough = 0.28): P2[] {
  return Array.from({ length: n }, (_, i): P2 => { const a = ((i + k.r(-0.25, 0.25)) / n) * Math.PI * 2, s = 1 - rough * k.rnd(); return [cx + Math.cos(a) * rx * s, cy + Math.sin(a) * ry * s]; });
}
/** Broken edge from a to b as a zigzag with depth towards the left of the direction; steps follow brick courses. */
export function brokenEdge(k: Kit, a: P2, b: P2, depth: number, step = 0.24, course = 0): P2[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(len / step)), ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
  const out: P2[] = [];
  let d = k.r(0, depth);
  for (let i = 1; i < n; i++) {
    const t = (i / n) * len;
    const nd = clamp(d + k.r(-0.5, 0.5) * depth * 0.8, 0, depth);
    if (course) { const q = Math.round(nd / course) * course; out.push([a[0] + ux * t - uy * Math.round(d / course) * course, a[1] + uy * t + ux * Math.round(d / course) * course], [a[0] + ux * t - uy * q, a[1] + uy * t + ux * q]); }
    else out.push([a[0] + ux * t - uy * nd, a[1] + uy * t + ux * nd]);
    d = nd;
  }
  return out;
}
/** Bent reinforcement bars sticking out of a break. Direction is a unit vector. */
export function rebar(k: Kit, at: P3, dir: P3, len: number, n: number, spread: P3, sag = 0.3): void {
  k.detail(55, () => {
    k.rust(1);
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? i / (n - 1) - 0.5 : 0, l = len * k.r(0.45, 1.1), b = [k.r(-0.25, 0.25), -k.r(0, 1) * sag, k.r(-0.25, 0.25)];
      const p: P3 = [at[0] + spread[0] * t, at[1] + spread[1] * t, at[2] + spread[2] * t];
      const q: P3 = [p[0] + dir[0] * l * 0.5 + b[0] * l * 0.15, p[1] + dir[1] * l * 0.5 + b[1] * l * 0.25, p[2] + dir[2] * l * 0.5 + b[2] * l * 0.15];
      const e: P3 = [p[0] + dir[0] * l + b[0] * l * 0.55, p[1] + dir[1] * l + b[1] * l, p[2] + dir[2] * l + b[2] * l * 0.55];
      k.tube([p, q, e], 0.009, 4);
    }
  });
}
/** Heap of broken concrete and bricks. */
export function rubble(k: Kit, x: number, y: number, z: number, r: number, h: number, o: { n?: number; bricks?: boolean; collide?: boolean; seedShape?: number } = {}): void {
  const n = o.n ?? Math.round(18 + r * r * 5), a0 = k.r(0, 9), a1 = k.r(0, 9);
  const mound = (a: number) => r * (0.82 + 0.16 * Math.sin(a * 2 + a0) + 0.12 * Math.sin(a * 5 + a1));
  k.hit(null, () => {
    grit(k, 0.8);
    k.at(x, y, z, () => {
      k.grid(30, 6, (u, v) => { const a = -u * Math.PI * 2, R = mound(-a) * (1 + 0.05 * Math.sin(a * 13 + a0) + 0.03 * Math.sin(a * 23 + a1)) * Math.max(0.01, 1 - v), s = 1 - (1 - v) ** 2; return [Math.cos(a) * R, h * s * (0.82 + 0.16 * Math.sin(a * 3 + a1) * (1 - v)) - 0.02, Math.sin(a) * R]; }, { solid: false });
    });
  });
  if (o.collide !== false) k.hit('concrete', () => k.at(x, y, z, () => {
    const m = 12, pts: P3[] = [], tri: number[] = [];
    for (const q of [0.02, 0.4, 0.72, 1]) for (let i = 0; i < m; i++) { const a = (i / m) * Math.PI * 2, R = mound(a) * q; pts.push([Math.cos(a) * R, h * (1 - q * q) * (0.82 + 0.16 * Math.sin(-a * 3 + a1) * q), Math.sin(a) * R]); }
    for (let j = 0; j < 3; j++) for (let i = 0; i < m; i++) { const c = j * m + i, d = j * m + (i + 1) % m; tri.push(c, d, d + m, c, d + m, c + m); }
    k.collide(pts, tri);
  }));
  const place = (s: number, far: number, f: (px: number, py: number, pz: number) => void) => { const old = k.range; if (!old) k.near(far); const a = k.r(0, 6.283), t = Math.sqrt(k.rnd()) * s, R = mound(a) * t; f(x + Math.cos(a) * R, y + h * (1 - t * t) * 0.85 * (t < 1 ? 1 : 0), z + Math.sin(a) * R); k.range = old; };
  k.hit(null, () => {
    conc(k, 0.92);
    for (let i = 0; i < n; i++) { const big = i < n * 0.2; place(big ? 0.75 : 1.08, big ? 200 : 90, (px, py, pz) => { const s = big ? k.r(0.35, 0.95) * Math.min(1, r * 0.4) : k.r(0.09, 0.34); k.chunk(px, py + s * 0.12, pz, s, s * k.r(0.25, 0.6), s * k.r(0.5, 1), 0.4); if (big && o.collide !== false) k.cbox(px, py + s * 0.12, pz, s * 0.72, s * 0.36, s * 0.6, 'concrete'); }); }
    if (o.bricks !== false) { redBrick(k, 0.85); for (let i = 0; i < n * 0.8; i++) place(1.25, 60, (px, py, pz) => k.chunk(px, py + 0.03, pz, 0.24, 0.07, 0.115, 0.12)); }
  });
  rebar(k, [x, y + h * 0.7, z], [0.3, 0.8, 0.2], 0.9, 4, [r * 0.8, 0, r * 0.3], 0.8);
}

// ── stains
/** Row of dirt runs hanging from an edge: local XY plane, top edge at y, from x0 to x1. */
export function streaks(k: Kit, x0: number, x1: number, y: number, h: number, o: { rust?: boolean; z?: number; density?: number; alpha?: number } = {}): void {
  k.detail(170, () => {
    const cells: Cell[] = o.rust ? ['rust0', 'rust1'] : ['streak0', 'streak1', 'streak0', 'leak'];
    let x = x0;
    while (x < x1 - 0.2) {
      const w = Math.min(k.r(1.1, 2.6), x1 - x);
      if (k.chance(o.density ?? 0.75)) { const hh = h * k.r(0.5, 1); k.decal(k.pick(cells), x + w / 2, y - hh / 2, w, hh, { z: (o.z ?? 0) + 0.008, alpha: (o.alpha ?? 0.8) * k.r(0.6, 1), flipX: k.chance(0.5) }); }
      x += w * 0.92;
    }
  });
}
/** Moss and splash dirt along the foot of a wall. */
export function footing(k: Kit, x0: number, x1: number, y: number, h = 0.7, o: { z?: number; moss?: number; alpha?: number } = {}): void {
  k.detail(170, () => {
    // Both ends of the pictures fade out, so neighbours overlap; moss grows in patches on top of the dirt
    const n = Math.max(1, Math.round((x1 - x0) / 4)), w = (x1 - x0) / n, z = (o.z ?? 0) + 0.007;
    for (let i = 0; i < n; i++) k.decal('grime', clamp(x0 + (i + 0.5) * w, x0, x1), y + h / 2, n > 1 && i > 0 && i < n - 1 ? w * 1.18 : w * 1.05, h * k.r(0.85, 1.15), { z, alpha: o.alpha ?? 0.9, flipX: k.chance(0.5) });
    for (let i = 0; i < n; i++) if (k.chance(o.moss ?? 0.45)) { const mw = w * k.r(0.5, 0.95); k.decal('moss', x0 + i * w + mw / 2 + k.rnd() * (w - mw), y + h * 0.42, mw, h * k.r(0.7, 1), { z: z + 0.002, alpha: o.alpha ?? 0.9, flipX: k.chance(0.5) }); }
  });
}
export function graffiti(k: Kit, x: number, y: number, w: number, o: { z?: number; big?: boolean } = {}): void {
  k.detail(220, () => {
    if (o.big ?? w > 2.2) k.decal(k.pick(['graf0', 'graf1', 'graf2']), x, y, w, w / 2, { z: (o.z ?? 0) + 0.011, rot: k.r(-3, 3), alpha: 0.93 });
    else k.decal(k.pick(['tag0', 'tag1', 'tag2', 'tag3', 'tag4', 'tag5']), x, y, w, w, { z: (o.z ?? 0) + 0.011, rot: k.r(-8, 8), alpha: 0.95 });
  });
}
export function sign(k: Kit, cell: Cell, x: number, y: number, s = 0.45, z = 0): void {
  k.detail(70, () => { k.metal('#8c8f90', 0.1).box(x, y, z + 0.012, s, s, 0.01); k.decal(cell, x, y, s, s, { z: z + 0.022 }); });
}
export function puddle(k: Kit, x: number, y: number, z: number, w: number, d: number): void {
  k.detail(140, () => { k.use(k.s.puddle); k.at(x, y + 0.006, z, () => k.quad([-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0, -d / 2], [-w / 2, 0, -d / 2], { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }), k.r(0, 360)); });
}

// ── pipes and lamps
export interface PipeOpts { css?: string; wear?: number; bend?: number; seg?: number; flange?: number; clad?: boolean; far?: number }
/** Pipe with rounded elbows and flanged joints. */
export function pipe(k: Kit, pts: P3[], r: number, o: PipeOpts = {}): void {
  const paint = () => { if (o.clad) k.metal(o.css ?? '#a9adae', o.wear ?? 0.12); else k.steel(o.css ?? '#7c8482', o.wear ?? 0.35); };
  paint();
  const seg = o.seg ?? (r > 0.35 ? 18 : r > 0.12 ? 12 : 8);
  k.tube(rounded(pts, o.bend ?? r * 3, 5), r, seg, { caps: true });
  // Blind flanges on both ends: a bolted ring, then the dished plate
  if (r > 0.06 && !o.clad) k.hit(null, () => {
    k.steel('#5b5750', 0.62);
    for (const [e, n] of [[pts[0], pts[1]], [pts[pts.length - 1], pts[pts.length - 2]]] as const) {
      const l = dist(e, n), at = (m: number): P3 => mid(e, n, m / l), R = r * 1.34 + 0.02;
      k.cyl(at(0.05), at(0), R, R, seg, { caps: true }); k.cyl(at(-0.012), at(-0.055), R, R * 0.97, seg, { caps: true });
      k.detail(35, () => { const nb = r > 0.2 ? 12 : 8; k.along(e, n, () => { for (let i = 0; i < nb; i++) { const a = (i / nb) * 6.2832, q = r * 1.17 + 0.01; k.box(Math.cos(a) * q, 0, Math.sin(a) * q, 0.034, 0.17, 0.034); } }); });
    }
  });
  const every = o.flange ?? 6;
  if (every <= 0) return;
  k.detail(o.far ?? 100, () => {
    paint();
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], len = dist(a, b), n = Math.floor(len / every);
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n, h = (o.clad ? 0.012 : 0.03) / len, R = o.clad ? r * 1.03 + 0.004 : r * 1.28 + 0.02;
        k.cyl(mid(a, b, t - h), mid(a, b, t + h), R, R, o.seg ?? 12, { caps: true });
        if (!o.clad && r > 0.1) { k.cyl(mid(a, b, t - h * 2.2), mid(a, b, t + h * 2.2), r * 1.16, r * 1.16, 6, {}); }
      }
    }
  });
}
export function valve(k: Kit, x: number, y: number, z: number, r: number, css = '#b3312a'): void {
  k.detail(80, () => {
    k.steel('#50565a', 0.4).cyl([x, y, z], [x, y + r * 2.6, z], r * 0.75, r * 0.55, 10, { caps: true });
    k.steel(css, 0.35);
    const R = r * 1.5 + 0.08, n = 12, top = y + r * 3.4;
    k.cyl([x, y + r * 2.6, z], [x, top + 0.05, z], 0.02, 0.02, 6, { caps: true });
    k.tube(Array.from({ length: n + 1 }, (_, i): P3 => [x + Math.cos((i / n) * 6.2832) * R, top, z + Math.sin((i / n) * 6.2832) * R]), 0.018, 5);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.2832; k.beam([x, top, z], [x + Math.cos(a) * R, top, z + Math.sin(a) * R], 0.02, 0.012, { caps: false }); }
  });
}
export const WARM = '#ffd9a0';
export const COOL = '#dfeaff';
export const SODIUM = '#ffb35c';
/** Pendant high-bay reflector hanging from (x, y, z); drop is the length of the chain. */
export function highbay(k: Kit, x: number, y: number, z: number, drop: number, on: boolean, css = WARM, power = 1): void {
  k.at(x, y - drop, z, () => {
    k.hit(null, () => {
      k.steel('#5b6260', 0.3).cyl([0, 0.14, 0], [0, drop, 0], 0.012, 0.012, 4);
      k.steel('#6f7672', 0.25).cyl([0, -0.12, 0], [0, 0.14, 0], 0.09, 0.07, 10, { caps: true });
      k.steel('#7c8984', 0.25).lathe([[0.27, -0.36], [0.24, -0.26], [0.1, -0.12]], 14);
      k.metal('#e6e6e2', 0.02).lathe([[0.265, -0.36], [0.235, -0.26], [0.08, -0.12]], 14, { inside: true });
      if (on) k.use(k.s.lamp(css, 14 * power)); else k.matte('#c9c8bd', 0.1);
      k.cyl([0, -0.335, 0], [0, -0.33, 0], 0.235, 0.235, 14, { capA: true });
    });
    k.ccyl([0, -0.36, 0], [0, 0, 0], 0.25, 0.1, 6, 'metal');
    if (on) k.light({ type: 'spot', pos: [0, -0.4, 0], dir: [0, -1, 0], color: css, intensity: 9 * power, range: 24, angle: 100, bake: true });
  });
}
/** Twin tube batten under a ceiling, long axis x. */
export function batten(k: Kit, x: number, y: number, z: number, on: boolean, len = 1.5, css = COOL, power = 1, yaw = 0): void {
  k.at(x, y, z, () => {
    k.hit(null, () => {
      k.steel('#c9ccc8', 0.18).box(0, -0.04, 0, len, 0.07, 0.17, { bevel: 0.012 });
      if (on) k.use(k.s.lamp(css, 9 * power)); else k.matte('#d9d9d2', 0.1);
      k.cbox(0, -0.058, 0, len, 0.107, 0.17, 'metal');
      for (const s of [-0.045, 0.045]) k.cyl([-len / 2 + 0.04, -0.095, s], [len / 2 - 0.04, -0.095, s], 0.016, 0.016, 6);
    });
    if (on) k.light({ type: 'point', pos: [0, -0.2, 0], color: css, intensity: 2.8 * power * (len / 1.5), range: 13, bake: true });
  }, yaw);
}
/** Flood light head looking along local -Z, tilted down. */
export function flood(k: Kit, x: number, y: number, z: number, yaw: number, tilt: number, on: boolean, s = 0.5, css = COOL, o: { light?: boolean; range?: number; power?: number; angle?: number; realtime?: boolean } = {}): void {
  k.at(x, y, z, () => {
    k.hit(null, () => {
      k.steel('#4a4f52', 0.2).box(0, 0, 0, s, s * 0.72, s * 0.3, { bevel: 0.015 });
      k.box(0, 0, s * 0.2, s * 0.8, s * 0.5, s * 0.14); k.cbox(0, 0, s * 0.06, s, s * 0.72, s * 0.42, 'metal');
      if (on) k.use(k.s.lamp(css, 14)); else k.use(k.s.glass);
      k.quad([s * 0.44, -s * 0.31, -s * 0.153], [-s * 0.44, -s * 0.31, -s * 0.153], [-s * 0.44, s * 0.31, -s * 0.153], [s * 0.44, s * 0.31, -s * 0.153], { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] });
    });
    if (on && o.light !== false) k.light({ type: 'spot', pos: [0, 0, -s * 0.3], dir: [0, 0, -1], color: css, intensity: o.power ?? 6, range: o.range ?? 45, angle: o.angle ?? 74, bake: true, realtime: o.realtime });
  }, yaw, -tilt);
}
/** Steel walkway: grating on two channels, optional railings. a and b on the centre line at walking level. */
export function catwalk(k: Kit, a: P3, b: P3, w: number, o: { rails?: 'both' | 'left' | 'right' | 'none'; css?: string; wear?: number; solidPlate?: boolean; railCss?: string } = {}): void {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, sx = -(b[2] - a[2]) / L * w / 2, sz = (b[0] - a[0]) / L * w / 2;
  const at = (p: P3, s: number, y = 0): P3 => [p[0] + sx * s, p[1] + y, p[2] + sz * s];
  k.hit(null, () => {
    k.steel(o.css ?? '#6a7072', o.wear ?? 0.35);
    for (const s of [-1, 1]) k.beam(at(a, s, -0.09), at(b, s, -0.09), 0.05, 0.16, { up: [0, 1, 0] });
    if (o.solidPlate) { chequer(k); k.quad(at(a, 1), at(b, 1), at(b, -1), at(a, -1), { back: true }); }
    else { k.use(k.s.grating); k.quad(at(a, 1, -0.01), at(b, 1, -0.01), at(b, -1, -0.01), at(a, -1, -0.01), { align: true }); }
  });
  k.along(a, b, (len) => k.cbox(0, len / 2, -0.09, w, len, 0.17, 'metal'), [0, 1, 0]);
  const r = o.rails ?? 'both';
  if (r === 'both' || r === 'left') railing(k, [at(a, 1), at(b, 1)], { css: o.railCss, wear: o.wear });
  if (r === 'both' || r === 'right') railing(k, [at(a, -1), at(b, -1)], { css: o.railCss, wear: o.wear });
}
/** Sheeting made of single sheets with overlap, small misalignment, missing and loose pieces. Local XY plane, ribs along Y. */
export function sheets(k: Kit, x0: number, y0: number, w: number, h: number, o: { sw?: number; sh?: number; missing?: number; loose?: number; z?: number; surface?: (k: Kit, i: number) => void; skip?: (cx: number, cy: number, sw: number, sh: number) => boolean; t?: number; solid?: boolean } = {}): void {
  const nx = Math.max(1, Math.round(w / (o.sw ?? 1.05))), ny = Math.max(1, Math.round(h / (o.sh ?? 3.2))), sw = w / nx, sh = h / ny, t = o.t ?? 0.028;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const cx = x0 + (i + 0.5) * sw, cy = y0 + (j + 0.5) * sh;
    if (o.skip?.(cx, cy, sw, sh)) continue;
    const m = k.rnd();
    if (m < (o.missing ?? 0)) continue;
    (o.surface ?? ((q: Kit) => corr(q)))(k, i + j * nx);
    const loose = k.chance(o.loose ?? 0.05);
    const z = (o.z ?? 0) + (j % 2) * 0.012 + (i % 2) * 0.006;
    k.hit(null, () => k.at(cx, cy + (loose ? -k.r(0, 0.15) : 0), z + (loose ? k.r(0.02, 0.12) : 0), () => k.poly(rect(-sw / 2 - 0.03, -sh / 2 - 0.05, sw / 2 + 0.03, sh / 2 + 0.03), [], t, {}), 0, loose ? k.r(-4, 6) : k.r(-0.3, 0.3), loose ? k.r(-3, 3) : k.r(-0.25, 0.25)));
    if (o.solid !== false) k.cbox(cx, cy, z, sw, sh, 0.05, 'metal');
  }
}
/** Bent sheet of steel, e.g. a mudguard: profile in XY swept along z. */
export function bent(k: Kit, pts: P2[], w: number, z = 0, t = 0.012): void {
  for (let i = 0; i < pts.length - 1; i++) k.beam([pts[i][0], pts[i][1], z], [pts[i + 1][0], pts[i + 1][1], z], t, w, { up: [0, 0, 1] });
}

/** Horizontal plate from a plan outline [x, z]; top surface at y. Top and rest may use different surfaces. */
export function slab(k: Kit, outer: P2[], holes: P2[][], y: number, t: number, top?: (k: Kit) => void, rest?: (k: Kit) => void): void {
  const m = (p: P2): P2 => [p[0], -p[1]];
  const o = outer.map(m), h = holes.map((q) => q.map(m));
  k.at(0, y - t / 2, 0, () => {
    if (top && rest) { rest(k); k.poly(o, h, t, { front: false }); k.hit(null, () => { top(k); k.poly(o, h, t, { back: false, side: false }); }); }
    else { (top ?? rest)?.(k); k.poly(o, h, t); }
  }, 0, -90);
}
/** Vertical wall panel in the local XY plane with its foot at y0. */
export const plan = (x0: number, z0: number, x1: number, z1: number): P2[] => rect(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1));
/** The four sides of a rectangle: calls `f` in a frame whose x runs along the side and whose z points outwards. */
export function sides(k: Kit, w: number, d: number, f: (len: number, side: 0 | 1 | 2 | 3) => void): void {
  k.at(0, 0, d / 2, () => f(w, 0), 0);
  k.at(w / 2, 0, 0, () => f(d, 1), 90);
  k.at(0, 0, -d / 2, () => f(w, 2), 180);
  k.at(-w / 2, 0, 0, () => f(d, 3), -90);
}
