// One storey of the tower: slab, columns, core, brickwork, guard rails, shoring. The plan decides what stands where, the seed only roughens it.
import { lerp, type Kit, type P2 } from '../../world/prefabs/industrial/kit';
import { batten, concStair, footing, graffiti, ply, puddle, redBrick, sign, slab, streaks, WARM } from '../../world/prefabs/industrial/parts';
import { BAY, EDGE, FACADE, GX, GZ, HALF_X, HALF_Z, has, HATCH, HATCH_FLOORS, isAtrium, isCore, LEVEL, NX, NZ, outline, RIM, roof, SHAFTS, slabCuts, slabRects, STAIR, T, TOP, type Rect } from './plan';

/** Fresh concrete: the scanned formwork panels, clouded, without their yellow age. */
export const rc = (k: Kit, s = 1): Kit => k.tex('concrete_wall_008', { variation: 0.6, overlay: { texture: 'concrete_slab_wall', amount: 0.36, scale: 5.3 } }, [0.86 * s, 0.93 * s, s]);
/** Trowelled slab under a film of dust. */
export const deck = (k: Kit, s = 1): Kit => k.tex('garage_floor', { variation: 0.6, overlay: { texture: 'concrete_slab_wall', amount: 0.42, scale: 6.1 } }, [0.84 * s, 0.92 * s, s]);
export const YELLOW = '#d9a520', TIMBER = '#c98f22', ORANGE = '#d4571e';

/** Wall between two plan points with rectangular openings `[x0, y0, x1, y1]`, x measured from the middle. */
export function wall(k: Kit, a: P2, b: P2, h: number, t: number, cuts: Rect[] = [], add: (len: number) => Rect[] = (len) => [[-len / 2, 0, len / 2, h]], then?: () => void): void {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
  k.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, () => { for (const o of outline(add(len), cuts)) k.poly(o.outer, o.holes, t, { align: true }); then?.(); }, (Math.atan2(-dz, dx) * 180) / Math.PI);
}

/** Mesh guard of 1.1 m along the local x axis, centred. */
export function guard(k: Kit, len: number, css = YELLOW): void {
  const n = Math.max(1, Math.round(len / 2.5)), w = len / n;
  k.hit(null, () => {
    k.steel(css, 0.35);
    for (const y of [0.12, 1.08]) k.beam([-len / 2, y, 0], [len / 2, y, 0], 0.035, 0.035, { caps: false });
    for (let i = 0; i <= n; i++) k.post(-len / 2 + i * w, 0, 0, 0.045, 1.16, 0.045, { skip: '-y' });
    k.detail(90, () => {
      for (let i = 0; i < n; i++) for (const s of [0.04, 0.96]) k.post(-len / 2 + (i + s) * w, 0.12, 0, 0.022, 0.96, 0.022, { skip: '-y+y' });
      k.use(k.s.mesh, [1, 0.78, 0.3]); k.quad([-len / 2, 0.12, 0], [len / 2, 0.12, 0], [len / 2, 1.08, 0], [-len / 2, 1.08, 0], { uv: [[0, 0], [len, 0], [len, 0.96], [0, 0.96]] });
    });
  });
  k.cbox(0, 0.57, 0, len, 1.1, 0.045, 'metal');
}

/** Starter bars or a finished cage of a column. */
function cage(k: Kit, x: number, z: number, h: number, s: number): void {
  k.at(x, 0, z, () => {
    k.hit(null, () => {
      k.rust(0.9);
      const e = s / 2 - 0.05;
      for (let i = 0; i < 12; i++) { const side = i >> 2, t = lerp(-e, e, (i % 4) / 3), p: P2 = side === 0 ? [t, -e] : side === 1 ? [t, e] : side === 2 ? [-e, t * 0.4] : [e, t * 0.4], l = h * k.r(0.9, 1.04); k.beam([p[0], -0.02, p[1]], [p[0] + k.r(-0.03, 0.03), l, p[1] + k.r(-0.03, 0.03)], 0.024, 0.024, { caps: false }); }
      k.detail(80, () => { for (let y = 0.15; y < h * 0.82; y += 0.18) for (const q of [-1, 1]) { k.box(0, y, q * (e + 0.015), e * 2 + 0.04, 0.012, 0.012, { skip: '-x+x' }); k.box(q * (e + 0.015), y, 0, 0.012, 0.012, e * 2 + 0.04, { skip: '-z+z' }); } });
    });
    k.cbox(0, h * 0.45, 0, s * 0.85, h * 0.9, s * 0.85, 'metal');
  });
}
/** Column box form with its timber girders. */
function columnForm(k: Kit, x: number, z: number, h: number, s: number): void {
  k.at(x, 0, z, () => k.hit('wood', () => {
    ply(k, 0.8).box(0, h / 2, 0, s + 0.1, h, s + 0.1, { align: true });
    k.hit(null, () => {
      k.matte(TIMBER, 0.2); for (const a of [0, 90, 180, 270]) k.at(0, 0, 0, () => { for (const u of [-0.24, 0, 0.24]) k.box(u * s * 1.3, h / 2, s / 2 + 0.13, 0.08, h, 0.16); }, a);
      k.steel('#a33a25', 0.4); for (let y = 0.35; y < h; y += 0.85) for (const a of [0, 90, 180, 270]) k.at(0, 0, 0, () => k.box(0, y, s / 2 + 0.26, s + 0.75, 0.1, 0.09), a);
      k.metal('#9aa0a2', 0.2); for (const a of [20, 110]) k.at(0, 0, 0, () => k.beam([0, h * 0.72, s / 2 + 0.2], [0, 0.05, h * 0.62], 0.05), a);
    });
  }));
}

/** Telescopic prop. */
function prop(k: Kit, x: number, z: number, h: number, old: boolean): void {
  k.steel(old ? '#a8482c' : '#c3892a', old ? 0.65 : 0.4);
  const m = h * 0.56;
  k.cyl([x, 0.01, z], [x, m, z], 0.032, 0.032, 5);
  k.metal('#9aa0a2', 0.25).cyl([x, m, z], [x, h, z], 0.024, 0.024, 5);
  k.detail(45, () => { k.box(x, 0.008, z, 0.13, 0.014, 0.13, { skip: '-y' }); k.box(x, h - 0.008, z, 0.13, 0.014, 0.13, { skip: '+y' }); k.steel('#4d5254', 0.4).cyl([x, m - 0.05, z], [x, m + 0.07, z], 0.05, 0.05, 6, { caps: true }); });
  k.ccyl([x, 0, z], [x, h, z], 0.035, 0.035, 4, 'metal');
}
/** Shoring of a bay. Fresh slabs still lie on their formwork: ply, secondary and primary timber girders on a forest of props. */
function shoring(k: Kit, i: number, j: number, clear: number, fresh: boolean): void {
  k.at(GX(i) + BAY / 2, 0, GZ(j) + BAY / 2, () => {
    const nx = fresh ? 5 : 3, nz = fresh ? 4 : 3, px = (BAY - (fresh ? 1.4 : 2.2)) / (nx - 1), pz = (BAY - (fresh ? 1.5 : 2.2)) / (nz - 1), h = fresh ? clear - 0.42 : clear;
    k.hit(null, () => { for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) if (fresh || (a + b) % 2 === 0) prop(k, (a - (nx - 1) / 2) * px + k.r(-0.04, 0.04), (b - (nz - 1) / 2) * pz + k.r(-0.04, 0.04), h, k.chance(0.35)); });
    if (!fresh) return;
    const L = BAY - 0.12;
    k.hit(null, () => {
      ply(k, 0.85).quad([-L / 2, clear - 0.022, -L / 2], [L / 2, clear - 0.022, -L / 2], [L / 2, clear - 0.022, L / 2], [-L / 2, clear - 0.022, L / 2], { align: true });
      k.matte(TIMBER, 0.15);
      for (let b = 0; b < nz; b++) k.box(k.r(-0.1, 0.1), clear - 0.32, (b - (nz - 1) / 2) * pz, L - 0.3, 0.2, 0.08);
      for (let a = 0; a < 13; a++) k.box((a - 6) * 0.58 + k.r(-0.03, 0.03), clear - 0.12, k.r(-0.1, 0.1), 0.08, 0.2, L - 0.3);
    });
    k.cbox(0, clear - 0.22, 0, L, 0.4, L, 'wood');
  });
}

/** Infill of a facade bay in the local XY plane, x centred. */
function brickBay(k: Kit, w: number, h: number, kind: 'b' | 'B' | 'h', f: number): void {
  const lintel = (r: Rect): void => { rc(k, 0.9).box((r[0] + r[2]) / 2, r[3] + 0.1, 0, r[2] - r[0] + 0.5, 0.2, 0.22); };
  k.hit('brick', () => {
    redBrick(k, k.r(0.9, 1));
    if (kind === 'h') {
      // Laid in steps from the column inwards
      const n = Math.round(w / 0.5), left = k.chance(0.5), hi = k.r(1.5, 2.6), lo = k.r(0.2, 0.9);
      const rows: Rect[] = Array.from({ length: n }, (_, q): Rect => { const t = left ? q / n : 1 - (q + 1) / n, y = Math.round((hi + (lo - hi) * Math.min(1, t * 1.5) + k.r(-0.15, 0.15)) / 0.19) * 0.19; return [-w / 2 + (q * w) / n, 0, -w / 2 + ((q + 1) * w) / n, Math.max(0.19, y)]; });
      for (const o of outline(rows)) k.poly(o.outer, o.holes, 0.19, { align: true });
      return;
    }
    const p = k.i(0, 2), cuts: Rect[] = kind === 'B' ? [[-1.7, 0, 1.7, 2.55]] : p === 0 ? [[-2.6, 0.9, -0.8, 2.4], [0.8, 0.9, 2.6, 2.4]] : p === 1 ? [[-2.5, 0.9, -0.5, 2.4], [1.1, 0, 2.2, 2.4]] : [[-1.6, 0.6, 1.6, 2.45]];
    for (const o of outline([[-w / 2, 0, w / 2, h]], cuts)) k.poly(o.outer, o.holes, 0.19, { align: true });
    for (const r of cuts) lintel(r);
    if (kind === 'B') k.opening(0, 1.27, 0, 3.4, 2.5); else if (p === 2) k.opening(0, 1.52, 0, 3.2, 1.85);
    k.hit(null, () => { if (f < 3 && k.chance(0.25)) graffiti(k, k.r(-1.5, 1.5), 1.2, 1.6, { z: 0.1 }); });
  });
}

export function storey(k: Kit, f: number, lamps: boolean): void {
  const h = LEVEL(f + 1) - LEVEL(f), clear = h - T, col = f < 4 ? 0.8 : f < 9 ? 0.7 : 0.6, top = f === TOP;
  k.solid = 'concrete';

  for (const o of outline(slabRects(f), slabCuts(f))) slab(k, o.outer, o.holes, 0, f ? T : 0.6, (q) => deck(q, f >= 12 ? 1 : 0.92), (q) => rc(q));
  // Water and laitance run down every edge
  const reach = (side: 0 | 1 | 2 | 3): void => {
    const nx = side % 2 === 0;
    for (let q = 0; q < (nx ? NX : NZ); q++) if (has(f, nx ? q : side === 1 ? NX - 1 : 0, nx ? (side === 0 ? NZ - 1 : 0) : q)) {
      const c = nx ? GX(q) + BAY / 2 : GZ(q) + BAY / 2, off = (nx ? HALF_Z : HALF_X) + EDGE;
      k.at(side === 0 || side === 2 ? c : side === 1 ? off : -off, 0, nx ? (side === 0 ? off : -off) : c, () => streaks(k, -BAY / 2, BAY / 2, -0.01, T - 0.02, { density: 0.7, alpha: 0.7 }), [0, 90, 180, -90][side]);
    }
  };
  if (f) for (const s of [0, 1, 2, 3] as const) reach(s);

  // ── columns, starter bars where the next lift is still missing
  for (let a = 0; a <= NX; a++) for (let b = 0; b <= NZ; b++) {
    if ((a === 2 || a === 3) && (b === 1 || b === 2)) continue;
    const around: [number, number][] = [[a - 1, b - 1], [a, b - 1], [a - 1, b], [a, b]], x = GX(a), z = GZ(b);
    if (around.some(([i, j]) => roof(i, j) >= f + 1)) {
      const height = around.some(([i, j]) => has(f + 1, i, j)) ? clear : h;
      rc(k, k.r(0.9, 1.05)).post(x, 0, z, col, height, col, { bevel: 0.025, skip: '+y-y' });
      if (f === 0) for (const s of [0, 180]) k.at(x, 0, z, () => footing(k, -col / 2, col / 2, 0, 0.8, { z: col / 2, moss: 0 }), s);
      else if (k.chance(0.25)) k.at(x, 0, z, () => sign(k, k.pick(['n1', 'n2', 'n3', 'n4', 'n5', 'n6']), 0, 1.75, 0.3, col / 2), k.pick([0, 90, 180, 270]));
    } else if (f > 8 && around.some(([i, j]) => has(f, i, j) && roof(i, j) === f)) {
      const q = k.rnd();
      if (q < 0.3) columnForm(k, x, z, 2.9, col); else cage(k, x, z, q < 0.7 ? k.r(1.1, 1.6) : 3.1, col);
    }
  }

  // ── core: two shafts to the north, stairs to the south
  const zN = GZ(1), zS = GZ(2), xW = GX(2), xE = GX(3), ground = f === 0, ch = top ? 3.2 : h;
  rc(k);
  const doors: Rect[] = SHAFTS.map(([x0, , x1]): Rect => { const c = -(x0 + x1) / 2, w = ground ? 1.35 : 0.8; return [c - w, 0, c + w, ground ? 4.4 : 2.45]; });
  wall(k, [xE + 0.15, zN], [xW - 0.15, zN], ch, 0.3, doors, undefined, () => {
    for (const r of doors) k.opening((r[0] + r[2]) / 2, r[3] / 2, 0, r[2] - r[0], r[3]);
    k.detail(120, () => { if (!ground) for (const r of doors) sign(k, k.pick(['danger', 'noentry']), r[2] + 0.4, 1.5, 0.34, 0.16); });
  });
  rc(k); wall(k, [xW - 0.15, zS], [xE + 0.15, zS], ch, 0.3);
  rc(k); wall(k, [xW, zN + 0.15], [xW, zS - 0.15], ch, 0.3, [[1.05, 0, 2.15, 2.25]]);
  rc(k); wall(k, [xE, zS - 0.15], [xE, zN + 0.15], ch, 0.3);
  rc(k, 0.9).box(0, ch / 2, (zN + 0.15 + STAIR[1] - 0.26) / 2, 0.2, ch, STAIR[1] - 0.26 - zN - 0.15, { align: true });
  k.box(0, ch / 2, STAIR[1] - 0.13, xE - xW - 0.3, ch, 0.26, { align: true });
  if (!top) {
    const run = STAIR[2] - 1.5 - STAIR[0];
    rc(k, 0.85); concStair(k, STAIR[0], 0, -1.0, run, h / 2, 1.5); concStair(k, STAIR[2] - 1.5, h / 2, -2.9, run, h / 2, 1.5, -1);
    k.box(STAIR[2] - 0.75, h / 2 - 0.1, (STAIR[1] + STAIR[3]) / 2, 1.5, 0.2, STAIR[3] - STAIR[1]);
  }

  // ── facades
  const bays = FACADE[f]!, W = BAY - col;
  const side = (letters: string, s: 0 | 1 | 2 | 3): void => [...letters].forEach((c, q) => {
    const nx = s % 2 === 0, i = nx ? q : s === 1 ? NX - 1 : 0, j = nx ? (s === 0 ? NZ - 1 : 0) : q, m = nx ? GX(q) + BAY / 2 : GZ(q) + BAY / 2;
    if (!has(f, i, j) || c === '.') return;
    const line = nx ? HALF_Z : HALF_X;
    const put = (off: number, g: () => void): void => { k.at(nx ? m : s === 1 ? off : -off, 0, nx ? (s === 0 ? off : -off) : m, g, [0, 90, 180, -90][s]); };
    if (c === 'r') put(line + EDGE - 0.1, () => guard(k, BAY + (q === 0 || q === letters.length - 1 ? 0.6 : 0)));
    else put(line, () => brickBay(k, W, ground ? h - T : clear, c as 'b' | 'B' | 'h', f));
  });
  side(bays.s, 0); side(bays.e, 1); side(bays.n, 2); side(bays.w, 3);
  // Inner edges: stepped roofs, the terrace and the atrium. Some rails of the atrium were taken away for deliveries
  if (f) for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    if (!has(f, i, j)) continue;
    for (const [di, dj, yaw] of [[1, 0, 90], [-1, 0, -90], [0, 1, 0], [0, -1, 180]] as const) {
      const ni = i + di, nj = j + dj;
      if (roof(ni, nj) < 0 || has(f, ni, nj) || isCore(i, j)) continue;
      if (isAtrium(ni, nj) && (f >= 13 || f === 6 || f === 1 || (f * 7 + i * 3 + j) % 4 === 0)) continue;
      const off = BAY / 2 + RIM - 0.08;
      k.at(GX(i) + BAY / 2 + di * off, 0, GZ(j) + BAY / 2 + dj * off, () => guard(k, BAY - 0.9, isAtrium(ni, nj) ? ORANGE : YELLOW), yaw);
    }
  }
  if (f >= HATCH_FLOORS[0] && f <= HATCH_FLOORS[1]) k.at((HATCH[0] + HATCH[2]) / 2, 0, (HATCH[1] + HATCH[3]) / 2, () => { for (const a of f % 2 ? [0, 90, 180, 270] : [90, 270]) k.at(0, 0, 0, () => k.at(0, 0, 1.85, () => guard(k, 3.6, ORANGE)), a); });

  // ── partitions climb up behind the masons, every one has a doorway
  if (f >= 1 && f <= 4) k.hit('brick', () => {
    const chance = [0, 0.5, 0.42, 0.28, 0.12][f]!;
    const part = (a: P2, b: P2): void => {
      const wide = k.chance(0.55), c = k.r(-1.6, 1.6), hw = wide ? 1.15 : 0.55, cut: Rect = [c - hw, 0, c + hw, wide ? 2.4 : 2.2];
      redBrick(k, k.r(0.88, 1));
      wall(k, a, b, clear, 0.14, [cut], undefined, () => { rc(k, 0.9).box(c, cut[3] + 0.09, 0, hw * 2 + 0.4, 0.18, 0.16); if (wide) k.opening(c, 1.2, 0, 2.3, 2.4); });
    };
    const e = col / 2;
    for (let j = 1; j < NZ; j++) for (let i = 0; i < NX; i++) if (i !== 2 && !(i === 3 && j === 1) && !(j === 3 && f === 3) && k.chance(chance)) part([GX(i) + e, GZ(j)], [GX(i + 1) - e, GZ(j)]);
    for (let i = 1; i < NX; i++) for (let j = 0; j < NZ - 1; j++) if (!((i === 2 || i === 3) && (j === 1 || j === 2)) && !(i > 2 && j === 0) && k.chance(chance * 0.7)) part([GX(i), GZ(j) + e], [GX(i), GZ(j + 1) - e]);
  });

  // ── shoring under the youngest slabs
  if (f >= 9) for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    if (isCore(i, j) || isAtrium(i, j) || !has(f + 1, i, j)) continue;
    const left = roof(i, j) - f - 1;
    if (left === 0 && !(i === 1 && j === 3)) shoring(k, i, j, clear, true); else if (left === 1) shoring(k, i, j, clear, false);
  }

  // ── traces of work
  k.detail(130, () => {
    const cells: [number, number][] = [];
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (has(f, i, j) && !isCore(i, j)) cells.push([i, j]);
    for (const [i, j] of cells) { if (k.chance(0.5)) k.floor(k.pick(['stain0', 'soot', 'tyre']), GX(i) + BAY / 2 + k.r(-2, 2), 0.004, GZ(j) + BAY / 2 + k.r(-2, 2), k.r(1.4, 3), k.r(1.4, 3), k.r(0, 360), 0.55); }
    // Rain of the last night still stands on the open decks
    for (const [i, j] of cells) if ((has(f, i, j) && roof(i, j) === f ? 0.45 : i === 0 || j === NZ - 1 ? 0.16 : 0.04) > k.rnd()) puddle(k, GX(i) + BAY / 2 + k.r(-1.6, 1.6), 0.002, GZ(j) + BAY / 2 + k.r(-1.6, 1.6), k.r(1.8, 4.2), k.r(1.4, 3));
  });
  if (lamps) for (const [i, j] of [[0, 0], [1, 1], [3, 1], [4, 2], [1, 3], [3, 3]] as const) if (has(f + 1, i, j) && ((f + i + j) % 2 === 0 || ground)) batten(k, GX(i) + BAY / 2, h - T - 0.02, GZ(j) + BAY / 2, true, 1.5, WARM, ground ? 1.7 : 1.1, j % 2 ? 90 : 0);
}
