// Abandoned concrete buildings: frame building ("bando"), parking garage, bunker.
import { DEG, lerp, rect, type Kit, type P2, type P3 } from './kit';
import { bool, broken, num, prefab, seed, select } from './define';
import { batten, block, brick, brokenEdge, conc, concFloor, concSlab, concStair, COOL, footing, glazing, graffiti, jagged, ladder, osb, plan, puddle, railing, rebar, redBrick, render, rubble, sides, sign, slab, streaks, TEX } from './parts';

const bando = prefab({
  id: 'concrete_frame', en: 'Abandoned concrete building', tr: 'Terk edilmiş beton bina', cat: 'structure', tags: ['bando', 'building', 'ruin'],
  params: [
    num('bays_x', 'Bays along X', 'X yönünde aks', 5, 2, 10), num('bays_z', 'Bays along Z', 'Z yönünde aks', 3, 1, 6), num('floors', 'Floors', 'Kat sayısı', 4, 1, 16),
    num('bay', 'Bay width (m)', 'Aks aralığı (m)', 6, 4.5, 8, 0.5), num('floor_h', 'Floor height (m)', 'Kat yüksekliği (m)', 3.7, 3, 5, 0.1),
    broken(0.5), num('walls', 'Infill walls', 'Dolgu duvar oranı', 0.55, 0, 1, 0.05),
    select('infill', 'Wall type', 'Duvar tipi', 'red', [['red', 'Red brick', 'Kırmızı tuğla'], ['brick', 'Old brick', 'Eski tuğla'], ['block', 'Concrete block', 'Briket']]),
    bool('stairs', 'Stairs', 'Merdiven', true), bool('shaft', 'Lift shaft', 'Asansör boşluğu', true), num('graffiti', 'Graffiti', 'Grafiti', 0.6, 0, 1, 0.1), seed(1),
  ],
  tex: (p) => [...TEX.conc, ...TEX.floor, ...TEX.slab, ...TEX.osb, ...TEX.gravel, ...TEX.red, ...TEX.plaster, ...(p.s('infill') === 'red' ? [] : p.s('infill') === 'brick' ? TEX.brick : TEX.block)],
  models: ['Barrel_01', 'old_tyre', 'trashbag'],
  build(k, p) {
    const nx = p.n('bays_x'), nz = p.n('bays_z'), nf = p.n('floors'), b = p.n('bay'), fh = p.n('floor_h'), dmg = p.n('broken'), walls = p.n('walls'), gr = p.n('graffiti');
    const W = nx * b, D = nz * b, T = 0.22, G = 0.15, C = 0.42, BH = 0.36, eav = 0.3;
    const X = (i: number) => -W / 2 + i * b, Z = (j: number) => -D / 2 + j * b, Y = (f: number) => G + f * fh;
    const infill = p.s('infill') === 'red' ? redBrick : p.s('infill') === 'brick' ? brick : block;
    const course = p.s('infill') === 'block' ? 0.2 : 0.075;
    const hasS = p.b('stairs') && b >= 5, hasL = p.b('shaft') && nx > (hasS ? 1 : 0);
    const si = Math.min(nx - 1, Math.floor(nx / 2)), sj = 0, li = hasS ? (si + 1 < nx ? si + 1 : si - 1) : si;
    const sx = X(si) + b / 2, sz = Z(sj) + b / 2, lx = X(li) + b / 2, lz = Z(0) + b / 2, LS = 2.5;
    const run = 2.9, x0 = sx - 2.2;
    k.solid = 'concrete';

    // Ground slab and foundation edge
    slab(k, plan(-W / 2 - 0.5, -D / 2 - 0.5, W / 2 + 0.5, D / 2 + 0.5), [], G, 0.35, (q) => concFloor(q, 0.8), (q) => conc(q, 0.85));

    // Which panels are gone; the ones above a hole tend to go too
    const holes: P2[][][] = [];
    const heaps: P3[] = [];
    for (let f = 1; f <= nf; f++) {
      const hs: P2[][] = [];
      if (hasS) hs.push(plan(x0 - 0.1, sz - 1.45, x0 + run + 1.5, sz + 1.45));
      if (hasL) hs.push(plan(lx - LS / 2, lz - LS / 2, lx + LS / 2, lz + LS / 2));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        if ((hasS && i === si && j === sj) || (hasL && i === li && j === 0)) continue;
        const cx = X(i) + b / 2, cz = Z(j) + b / 2;
        if (!k.chance(dmg * 0.42)) continue;
        const r = k.r(0.9, b * 0.36);
        hs.push(jagged(k, cx + k.r(-0.4, 0.4), cz + k.r(-0.4, 0.4), r, r * k.r(0.75, 1), 16, 0.3));
        heaps.push([cx, Y(f - 1), cz]);
      }
      holes.push(hs);
    }
    for (let f = 1; f <= nf; f++) {
      const e = eav, x1 = W / 2 + e, z1 = D / 2 + e;
      let outer: P2[] = plan(-x1, -z1, x1, z1);
      // One bitten corner per damaged floor
      if (k.chance(dmg * 0.8)) {
        const q = k.r(0.25, 0.42) * b, c = k.i(0, 3), sxx = c === 0 || c === 3 ? -1 : 1, szz = c < 2 ? -1 : 1;
        const cut: P2[] = [[sxx * x1, szz * (z1 - q)], ...brokenEdge(k, [sxx * x1, szz * (z1 - q)], [sxx * (x1 - q), szz * z1], 0.35, 0.4).map((v): P2 => v), [sxx * (x1 - q), szz * z1]];
        outer = outer.flatMap((v): P2[] => (Math.sign(v[0]) === sxx && Math.sign(v[1]) === szz ? (sxx * szz > 0 ? cut : [...cut].reverse()) : [v]));
        rebar(k, [sxx * (x1 - q * 0.4), Y(f) - 0.1, szz * (z1 - q * 0.4)], [sxx * 0.7, 0, szz * 0.7], 0.8, 7, [sxx * q * 0.8, 0, -szz * q * 0.8], 0.6);
      }
      slab(k, outer, holes[f - 1], Y(f), T, (q) => concFloor(q, f === nf ? 0.72 : 0.85), (q) => conc(q, 0.95));
      // Bars left across the holes
      for (const h of holes[f - 1].slice((hasS ? 1 : 0) + (hasL ? 1 : 0))) k.detail(50, () => {
        k.rust(1);
        const xs = h.map((v) => v[0]), zs = h.map((v) => v[1]), ax = Math.min(...xs), bx = Math.max(...xs), az = Math.min(...zs), bz = Math.max(...zs), y = Y(f) - 0.12;
        for (let q = 1; q < 6; q++) { const x = lerp(ax, bx, q / 6), l = k.r(0.25, 0.6); for (const s of [0, 1]) k.tube([[x, y, s ? bz + 0.1 : az - 0.1], [x + k.r(-0.05, 0.05), y - k.r(0.02, 0.1), s ? bz - l * 0.5 : az + l * 0.5], [x + k.r(-0.2, 0.2), y - k.r(0.1, 0.5), s ? bz - l : az + l]], 0.009, 4); }
        for (let q = 1; q < 5; q++) { const z = lerp(az, bz, q / 5), l = k.r(0.2, 0.6); for (const s of [0, 1]) k.tube([[s ? bx + 0.1 : ax - 0.1, y, z], [s ? bx - l * 0.5 : ax + l * 0.5, y - k.r(0.02, 0.1), z], [s ? bx - l : ax + l, y - k.r(0.1, 0.5), z + k.r(-0.2, 0.2)]], 0.009, 4); }
      });
    }

    // Frame
    for (let f = 0; f < nf; f++) {
      const y = Y(f), top = Y(f + 1) - T;
      conc(k);
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
        k.shade(k.r(0.86, 1)).post(X(i), y, Z(j), C, top - y, C, { bevel: 0.018, skip: '+y-y' });
        if (f === 0) k.shade(0.85).post(X(i), y - 0.02, Z(j), C + 0.16, 0.14, C + 0.16, { bevel: 0.02, skip: '-y' });
      }
      for (let j = 0; j <= nz; j++) for (let i = 0; i < nx; i++) k.shade(k.r(0.88, 1)).box(X(i) + b / 2, top - BH / 2, Z(j), b - C, BH, 0.3, { bevel: 0.015, skip: '+y-x+x' });
      for (let i = 0; i <= nx; i++) for (let j = 0; j < nz; j++) k.shade(k.r(0.88, 1)).box(X(i), top - BH * 0.4, Z(j) + b / 2, 0.28, BH * 0.8, b - C, { bevel: 0.015, skip: '+y-z+z' });
    }

    // Facades
    const clear = b - C, wh = fh - T - BH;
    const sideLen: [number, number][] = [[nx, 0], [nz, 1], [nx, 2], [nz, 3]];
    sides(k, W, D, (len, side) => {
      const n = sideLen[side][0];
      for (let f = 0; f < nf; f++) for (let i = 0; i < n; i++) {
        const cx = -len / 2 + (i + 0.5) * b, y = Y(f), z = 0.06;
        k.at(cx, y, z, () => facadeBay(f, side, i));
      }
      // Dirt running down from every slab edge
      for (let f = 1; f <= nf; f++) if (k.chance(0.85)) streaks(k, -len / 2 - eav + 0.05, len / 2 + eav - 0.05, Y(f), T, { z: eav, alpha: 0.95, density: 0.9 });
      footing(k, -len / 2 - 0.4, len / 2 + 0.4, 0, 0.16, { z: 0.5, moss: 0.8 });
      for (let i = 0; i <= n; i++) { footing(k, -len / 2 + i * b - C / 2, -len / 2 + i * b + C / 2, G, 0.8, { z: C / 2, moss: 0.4 }); if (k.chance(0.5)) streaks(k, -len / 2 + i * b - C / 2, -len / 2 + i * b + C / 2, Y(k.i(1, nf)) - T, 1.6, { z: C / 2, density: 1 }); }
    });

    function facadeBay(f: number, side: number, i: number): void {
      const t = 0.2, hw = clear / 2;
      const out = t / 2;
      const kind = k.rnd() < walls ? (k.chance(dmg * 0.45) ? 'broken' : 'full') : k.chance(0.35) ? 'low' : 'open';
      const door = f === 0 && (i + side) % 3 === 0;
      k.hit('brick', () => {
        if (kind === 'open') { if (k.chance(0.25)) k.opening(0, wh / 2, 0, clear, wh); return; }
        if (kind === 'low') {
          infill(k, k.r(0.85, 1));
          k.poly([[-hw, 0], [hw, 0], [hw, k.r(0.5, 1.1)], ...brokenEdge(k, [hw, 1], [-hw, 1], 0.4, 0.24, course), [-hw, k.r(0.4, 1.1)]], [], t);
          return;
        }
        infill(k, k.r(0.85, 1));
        const wins: [number, number, number, number][] = [];
        const blank = !door && kind === 'full' && k.chance(0.22);
        if (door) wins.push([-0.95, 0, 0.95, 2.35]);
        else if (blank) { /* closed wall, the place for graffiti */ }
        else if (clear > 4.6 && k.chance(0.7)) { const w = Math.min(1.75, clear / 2 - 0.7), o = clear / 4 + 0.05; wins.push([-o - w / 2, 0.95, -o + w / 2, 2.45], [o - w / 2, 0.95, o + w / 2, 2.45]); }
        else { const w = Math.min(3.1, clear - 1.2); wins.push([-w / 2, 0.95, w / 2, 2.45]); }
        let outer: P2[] = rect(-hw, 0, hw, wh);
        let keep = wins;
        if (kind === 'broken') {
          const cut = k.r(0.35, 0.75) * wh, left = k.chance(0.5);
          outer = [[-hw, 0], [hw, 0], [hw, left ? wh : cut], ...brokenEdge(k, [hw, left ? wh : cut], [-hw, left ? cut : wh], 0.7, 0.24, course), [-hw, left ? cut : wh]];
          // Windows that would cut the broken edge fall away with it
          keep = wins.filter((q) => q[3] + 0.35 < Math.min(cut, wh) - 0.6);
          if (!keep.length && door) outer = [[-hw, 0], [-0.95, 0], ...brokenEdge(k, [-0.95, 0], [-1.1, cut], 0.2, 0.24, course), [-hw, cut]];
        }
        k.poly(outer, keep.map((q) => rect(q[0], q[1], q[2], q[3])), t);
        for (const q of keep) {
          const w = q[2] - q[0], c = (q[0] + q[2]) / 2;
          k.hit('concrete', () => {
            conc(k, 0.9).box(c, q[3] + 0.1, 0.005, w + 0.4, 0.2, t + 0.03, { bevel: 0.01 });
            if (q[1] > 0) k.box(c, q[1] - 0.03, 0.04, w + 0.16, 0.07, t + 0.12, { bevel: 0.01 });
          });
          if (q[1] > 0) {
            const m = k.rnd();
            if (m < 0.55 - dmg * 0.2) glazing(k, q[0], q[1], w, q[3] - q[1], Math.max(2, Math.round(w / 0.6)), 2, { broken: 0.35 + dmg * 0.6, css: k.pick(['#6d7a74', '#8a8f86', '#5f5148']), wear: 0.6, far: 120 });
            else if (m < 0.68) k.hit('wood', () => { osb(k, 0.82).at(c, (q[1] + q[3]) / 2, 0.11, () => k.poly(rect(-w / 2 - 0.08, -0.8, w / 2 + 0.08, 0.8), [], 0.018, { align: false }), 0, 0, k.r(-2, 2)); });
            streaks(k, q[0], q[2], q[1] - 0.06, 0.85, { z: out, density: 0.95, alpha: 0.9 });
          } else k.opening(c, q[3] / 2, 0, w, q[3]);
        }
        if (kind === 'full') { streaks(k, -hw, hw, wh, 1.1, { z: out, density: 0.5, alpha: 0.6 }); if (f === 0) footing(k, -hw, door ? -0.95 : hw, 0, 0.7, { z: out }); }
        // Remains of render: thin jagged patches, brick shows between them
        if (kind === 'full' && k.chance(0.45)) k.hit(null, () => {
          render(k, k.r(0.78, 1));
          const lo = keep.length ? Math.min(...keep.map((q) => q[1])) : wh, hi = keep.length ? Math.max(...keep.map((q) => q[3])) + 0.25 : 0;
          const patch = (x0: number, x1: number, y0: number, y1: number) => { if (x1 - x0 > 0.5 && y1 - y0 > 0.25) k.poly([[x0, y0], ...brokenEdge(k, [x0, y0], [x1, y0], (y1 - y0) * 0.2, 0.3), [x1, y0], ...brokenEdge(k, [x1, y0], [x1, y1], 0.25, 0.3), [x1, y1], ...brokenEdge(k, [x1, y1], [x0, y1], (y1 - y0) * 0.45, 0.22), [x0, y1], ...brokenEdge(k, [x0, y1], [x0, y0], 0.25, 0.3)], [], 0.022, { z: out + 0.006, back: false }); };
          if (!door && lo > 0.6) patch(-hw + 0.02, k.r(0, hw), 0.05, lo - 0.1);
          patch(k.r(-hw, -0.2), hw - 0.02, hi, wh - 0.02);
          if (!keep.length) patch(-hw + 0.05, k.r(0.2, hw), k.r(0.1, 1), wh - 0.05);
        });
        if (k.chance(gr * (f === 0 ? 0.75 : 0.35))) {
          const inward = k.chance(0.35);
          k.at(0, 0, 0, () => {
            if (kind === 'full' && !keep.length) graffiti(k, 0, 1.3, Math.min(4.6, clear * 0.85), { z: out + (inward ? 0 : 0.018), big: true });
            else if (!door && keep.length === 2) graffiti(k, k.pick([0, 0, -hw + 0.5, hw - 0.5]), k.r(0.55, 1.5), 0.85, { z: out + (inward ? 0 : 0.018), big: false });
            else if (kind === 'full') graffiti(k, (k.chance(0.5) ? 1 : -1) * (hw - 0.65), k.r(0.75, 1.5), k.r(0.8, 1.1), { z: out + (inward ? 0 : 0.018), big: false });
          }, inward ? 180 : 0);
        }
      });
    }

    // Inner walls on some column lines, with a doorway wide enough to fly
    k.hit('brick', () => {
      for (let f = 0; f < nf; f++) for (let i = 0; i < nx; i++) for (let j = 1; j < nz; j++) {
        if (!k.chance(walls * 0.4)) continue;
        k.at(X(i) + b / 2, Y(f), Z(j), () => {
          infill(k, 0.95);
          const d = k.r(-0.25, 0.25) * clear, hw = clear / 2;
          if (k.chance(dmg * 0.5)) k.poly([[-hw, 0], [hw, 0], [hw, 0.4], ...brokenEdge(k, [hw, 0.4], [-hw, wh], 0.7, 0.24, course), [-hw, wh]], [], 0.14);
          else { k.poly(rect(-hw, 0, hw, wh), [rect(d - 0.75, 0, d + 0.75, 2.25)], 0.14); k.opening(d, 1.12, 0, 1.5, 2.25); if (k.chance(gr * 0.6)) graffiti(k, d > 0 ? d - 1.9 : d + 1.9, 1.4, 1.5, { z: 0.07 }); }
        });
      }
    });

    if (hasS) {
      for (let f = 0; f < nf; f++) {
        const y = Y(f), h = fh / 2;
        conc(k, 0.9);
        concStair(k, x0, y, sz + 0.72, run, h, 1.32);
        concStair(k, x0 + run, y + h, sz - 0.72, run, h, 1.32, -1);
        k.box(x0 + run + 0.72, y + h - 0.09, sz, 1.46, 0.18, 2.86, { bevel: 0.01 });
        if (k.chance(0.8 - dmg * 0.4)) railing(k, [[x0 + 0.1, y + 0.1, sz + 0.1], [x0 + run, y + h, sz + 0.1]], { toe: false, css: '#5b6a66', wear: 0.7, h: 0.95 });
        if (k.chance(0.8 - dmg * 0.4)) railing(k, [[x0 + run, y + h, sz - 0.1], [x0 + 0.1, y + fh, sz - 0.1]], { toe: false, css: '#5b6a66', wear: 0.7, h: 0.95 });
      }
      // Hut over the stair head
      k.at(x0 + run / 2 + 0.6, Y(nf), sz, () => {
        const w = run + 2.2, d = 3.2, h = 2.5;
        concSlab(k, 0.95);
        sides(k, w, d, (len, s) => { const u = len / 2; k.at(0, 0, -0.1, () => k.poly(rect(-u, 0, u, h), s === 3 ? [rect(-0.7, 0, 0.7, 2.1)] : [], 0.2)); streaks(k, -u, u, h, 1.4, { density: 0.8 }); if (s === 0 && k.chance(gr)) graffiti(k, 0, 1.2, 3.2); });
        slab(k, plan(-w / 2 - 0.25, -d / 2 - 0.25, w / 2 + 0.25, d / 2 + 0.25), [], h + 0.18, 0.18, (q) => concFloor(q, 0.75), (q) => conc(q, 0.9));
        ladder(k, 1.4, 0, h, d / 2 + 0.2);
      });
    }
    if (hasL) {
      const H = Y(nf) + 1.0, o = LS / 2 + 0.1;
      concSlab(k, 0.88);
      const doors: P2[][] = [];
      for (let f = 0; f < nf; f++) doors.push(rect(-0.7, Y(f), 0.7, Y(f) + 2.25));
      k.at(lx, 0, lz + o, () => { k.poly(rect(-o - 0.1, 0, o + 0.1, H), doors, 0.2); for (const d of doors) { conc(k, 0.75).box(0, d[2][1] + 0.08, 0.02, 1.7, 0.16, 0.24); concSlab(k, 0.88); } });
      k.at(lx, 0, lz - o, () => k.poly(rect(-o - 0.1, 0, o + 0.1, H), [], 0.2));
      for (const s of [-1, 1]) k.at(lx + s * o, 0, lz, () => k.poly(rect(-o + 0.1, 0, o - 0.1, H), [], 0.2), 90);
      k.detail(60, () => { k.steel('#4a4540', 0.85); for (const s of [-1, 1]) k.ibeam([lx + s * (LS / 2 - 0.08), G, lz - 0.4], [lx + s * (LS / 2 - 0.08), H - 0.4, lz - 0.4], 0.12, 0.1, [1, 0, 0]); });
      k.opening(lx, H, lz, LS, LS, 0, -90);
      for (let f = 0; f < nf; f++) k.opening(lx, Y(f) + 1.12, lz + o, 1.4, 2.25);
    }

    // Roof edge, stubs of the next floor that was never built
    sides(k, W + eav * 2 - 0.2, D + eav * 2 - 0.2, (len) => {
      const h = 0.85;
      let x = -len / 2 - 0.1;
      while (x < len / 2) {
        const l = Math.min(k.r(2.5, 5.5), len / 2 + 0.1 - x);
        if (!k.chance(dmg * 0.35)) {
          conc(k, 0.92);
          const cut = k.chance(dmg * 0.6);
          k.at(x + l / 2, Y(nf), 0, () => { if (cut) k.poly([[-l / 2, 0], [l / 2, 0], [l / 2, h * k.r(0.3, 1)], ...brokenEdge(k, [l / 2, h * 0.95], [-l / 2, h * 0.95], 0.45, 0.3), [-l / 2, h * k.r(0.3, 1)]], [], 0.18); else { k.poly(rect(-l / 2, 0, l / 2, h), [], 0.18, { bevel: 0.015 }); streaks(k, -l / 2, l / 2, h, 0.8, { z: 0.09, density: 0.9 }); } });
        }
        x += l;
      }
    });
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) if (k.chance(0.45)) {
      const h = k.r(0.2, 0.7);
      conc(k, 0.92).post(X(i), Y(nf), Z(j), C, h, C, { bevel: 0.018, skip: '-y' });
      rebar(k, [X(i), Y(nf) + h - 0.05, Z(j)], [0, 1, 0], 0.95, 4, [0.3, 0, 0.12], 0.1);
      rebar(k, [X(i), Y(nf) + h - 0.05, Z(j) + 0.1], [0, 1, 0], 0.8, 3, [0.3, 0, -0.1], 0.1);
    }

    // Drain pipes, cables torn from the ceiling, vents on the roof
    for (let i = 0; i <= nx; i += 2) for (const s of [-1, 1]) if (k.chance(0.6)) k.hit(null, () => { k.steel('#8b8f8a', 0.55); const x = X(i) + C / 2 + 0.1, z = s * (D / 2 + 0.02), y0 = Y(k.i(0, 1)) + 0.3; k.tube([[x, y0, z], [x, Y(nf) - 0.3, z]], 0.055, 8); for (let f = 1; f <= nf; f++) if (Y(f) > y0) k.cyl([x, Y(f) - 0.55, z], [x, Y(f) - 0.47, z], 0.07, 0.07, 8, { caps: true }); });
    k.detail(60, () => {
      k.matte('#1d1c1b', 0.2);
      for (let i = 0; i < nx * nz * nf * 0.5; i++) { const f = k.i(0, nf - 1), x = k.r(-W / 2 + 1, W / 2 - 1), z = k.r(-D / 2 + 1, D / 2 - 1), y = Y(f + 1) - T; if (holes[f].some((q) => inside(q, x, z, 0))) continue; const l = k.r(0.5, 1.7), a = k.r(0, 6.28); k.tube([[x + Math.cos(a) * 1.4, y - 0.03, z + Math.sin(a) * 1.4], [x + 0.2, y - 0.05, z], [x, y - l * 0.6, z], [x + k.r(-0.2, 0.2), y - l, z + k.r(-0.2, 0.2)]], 0.011, 4); }
    });
    for (let i = 0; i < 2 + nx * 0.4; i++) { const x = X(k.i(0, nx - 1)) + b * k.r(0.3, 0.7), z = Z(k.i(0, nz - 1)) + b * k.r(0.3, 0.7); if (holes[nf - 1].some((q) => inside(q, x, z, 1)) || (hasS && Math.hypot(x - sx, z - sz) < 5)) continue; conc(k, 0.85).box(x, Y(nf) + 0.35, z, 0.8, 0.7, 0.8, { bevel: 0.03 }); k.box(x, Y(nf) + 0.82, z, 1.05, 0.08, 1.05, { bevel: 0.02 }); k.at(x, Y(nf) + 0.35, z, () => streaks(k, -0.4, 0.4, 0.35, 0.6, { z: 0.4, density: 1 })); }

    // What fell down stays where it landed
    for (const h of heaps) if (h[1] < G + 0.1 || k.chance(0.45)) rubble(k, h[0], h[1], h[2], k.r(1, 1.9), k.r(0.35, 0.75), { n: 26 });
    const loose = Math.round((nx * nz * nf) * (0.6 + dmg));
    k.hit(null, () => {
      for (let i = 0; i < loose; i++) {
        const f = k.i(0, nf - 1), px = k.r(-W / 2 + 0.5, W / 2 - 0.5), pz = k.r(-D / 2 + 0.5, D / 2 - 0.5);
        if (f > 0 && holes[f - 1].some((q) => inside(q, px, pz))) continue;
        k.near(60);
        if (k.chance(0.5)) { redBrick(k, 0.8); for (let q = 0; q < 5; q++) k.chunk(px + k.r(-0.6, 0.6), Y(f) + 0.035, pz + k.r(-0.6, 0.6), 0.24, 0.07, 0.11, 0.15); }
        else { conc(k, 0.85); for (let q = 0; q < 4; q++) { const s = k.r(0.08, 0.3); k.chunk(px + k.r(-0.7, 0.7), Y(f) + s * 0.2, pz + k.r(-0.7, 0.7), s, s * 0.5, s, 0.4); } }
        k.all();
      }
    });
    k.detail(120, () => {
      for (let i = 0; i < nx * nz * nf * 0.7; i++) { const f = k.i(0, nf), px = k.r(-W / 2 + 1, W / 2 - 1), pz = k.r(-D / 2 + 1, D / 2 - 1); if (f > 0 && holes[f - 1].some((q) => inside(q, px, pz, 1.2))) continue; k.floor('stain0', px, Y(f), pz, k.r(1, 2.8), k.r(1, 2.8), k.r(0, 360), 0.65); }
    });
    for (let i = 0; i < 2 + nx * nz * 0.3; i++) { const px = k.r(-W / 2 + 1.5, W / 2 - 1.5), pz = k.r(-D / 2 + 1.5, D / 2 - 1.5); if (!hasL || Math.hypot(px - lx, pz - lz) > 3) puddle(k, px, G, pz, k.r(1.2, 3.2), k.r(1, 2.4)); }
    for (let i = 0; i < Math.min(8, nx * 2); i++) {
      const px = k.r(-W / 2 + 1, W / 2 - 1), pz = k.r(-D / 2 + 0.8, D / 2 - 0.8), up = k.chance(0.7);
      if (hasS && Math.abs(px - sx) < 3 && Math.abs(pz - sz) < 2) continue;
      k.model(k.pick(['Barrel_01', 'old_tyre', 'trashbag']), px, G, pz, k.r(0, 360), 1, { roll: up ? 0 : 0, far: 90, material: 'metal' });
    }
  },
});
/** Point in polygon with a margin measured from the centre of the loop. */
function inside(q: P2[], x: number, z: number, m = 0.4): boolean {
  let cx = 0, cz = 0;
  for (const v of q) { cx += v[0] / q.length; cz += v[1] / q.length; }
  let r = 0;
  for (const v of q) r = Math.max(r, Math.hypot(v[0] - cx, v[1] - cz));
  return Math.hypot(x - cx, z - cz) < r + m;
}

const garage = prefab({
  id: 'parking_garage', en: 'Parking garage', tr: 'Katlı otopark', cat: 'structure', tags: ['building', 'concrete'],
  params: [
    num('bays', 'Length in bays', 'Uzunluk (aks)', 5, 2, 10), num('modules', 'Aisles', 'Koridor sayısı', 1, 1, 3), num('levels', 'Levels', 'Kat sayısı', 3, 1, 7),
    num('floor_h', 'Floor height (m)', 'Kat yüksekliği (m)', 3.4, 3, 4.5, 0.1), bool('ramp', 'Ramps', 'Rampa', true), num('wells', 'Light wells', 'Işıklık sayısı', 1, 0, 4), bool('lights', 'Lights', 'Işıklar', true), num('graffiti', 'Graffiti', 'Grafiti', 0.3, 0, 1, 0.1), seed(1),
  ],
  tex: [...TEX.conc, ...TEX.floor, ...TEX.asphalt], models: ['covered_car'],
  build(k, p) {
    const nb = p.n('bays'), nm = p.n('modules'), nl = p.n('levels'), fh = p.n('floor_h'), on = p.b('lights'), gr = p.n('graffiti');
    const B = 7.8, M = 16.4, L = nb * B, D = nm * M, T = 0.24, RW = 7.2, G = 0.12;
    const ramp = p.b('ramp');
    k.solid = 'concrete';
    const Y = (f: number) => G + f * fh;
    const x1 = L / 2, z1 = D / 2;
    const grey = (q: Kit) => concFloor(q, 0.82), pale = (q: Kit) => conc(q, 0.96);
    // Light wells take the place of three parking bays, from the roof down to the ground
    const nw = Math.min(p.n('wells'), nb), HX = B / 2 - 0.75;
    const wells = Array.from({ length: nw }, (_, q) => { const m = q % nm, sd = q % 2 ? 1 : -1; return { x: -x1 + (Math.floor((q + 0.5) * nb / nw) + 0.5) * B, z: -z1 + (m + 0.5) * M + sd * 4.95 }; });
    const inWell = (x: number, z: number, e: number) => wells.some((w) => Math.abs(x - w.x) < HX + e && Math.abs(z - w.z) < 2.25 + e);
    slab(k, plan(-x1 - 0.4, -z1 - 0.4, x1 + (ramp ? RW : 0) + 0.4, z1 + 0.4), [], G, 0.4, grey, pale);
    for (let f = 1; f <= nl; f++) {
      slab(k, plan(-x1 - 0.35, -z1 - 0.35, x1 + 0.35, z1 + 0.35), wells.map((w) => plan(w.x - HX, w.z - 2.25, w.x + HX, w.z + 2.25)), Y(f), T, grey, pale);
      for (const w of wells) {
        k.at(w.x, 0, w.z, () => {
          for (const [yaw, l, d] of [[0, HX, 2.25], [180, HX, 2.25], [90, 2.25, HX], [-90, 2.25, HX]] as const) k.at(0, Y(f), 0, () => {
            conc(k, 0.95).box(0, 0.4, d + 0.08, l * 2 + 0.32, 0.8, 0.16, { bevel: 0.02, skip: '-y' });
            railing(k, [[-l, 0.55, d + 0.08], [l, 0.55, d + 0.08]], { h: 0.5, every: 2, toe: false, css: '#9aa3a6', wear: 0.2 });
            k.at(0, 0, d, () => k.at(0, 0, 0, () => streaks(k, -l, l, 0.78, 1, { density: 0.9, alpha: 0.9 }), 180));
          }, yaw);
        });
        k.opening(w.x, Y(f), w.z, HX * 2, 4.5, 0, -90);
      }
    }
    for (let f = 0; f <= nl; f++) {
      const y = Y(f), top = Y(f + 1) - T, roof = f === nl;
      for (let i = 0; i <= nb; i++) {
        const x = -x1 + i * B;
        for (let m = 0; m <= nm; m++) {
          const z = -z1 + m * M;
          if (!roof) {
            conc(k, k.r(0.9, 1)).post(x, y, z, 0.5, top - y, 0.62, { bevel: 0.03, skip: '+y-y' });
            for (const [yaw, dz, w] of [[0, 0.31, 0.44], [180, 0.31, 0.44], [90, 0.25, 0.56], [-90, 0.25, 0.56]]) k.at(x, y, z, () => { k.detail(110, () => { k.decal('hazard', 0, 0.42, w, 0.5, { z: dz + 0.006, alpha: 0.95 }); if (yaw === 0 || yaw === 180) k.decal(`n${Math.min(6, f + 1)}` as 'n1', 0, 1.7, 0.4, 0.4, { z: dz + 0.006, tint: '#22456f' }); }); footing(k, -w / 2, w / 2, 0, 0.3, { z: dz, moss: 0.05 }); }, yaw);
          }
        }
        if (!roof) for (let m = 0; m < nm; m++) { conc(k, k.r(0.9, 1)).box(x, top - 0.3, -z1 + (m + 0.5) * M, 0.42, 0.6, M - 0.6, { bevel: 0.025, skip: '+y-z+z' }); }
      }
      if (!roof) for (let i = 0; i < nb; i++) for (const s of [-1, 1]) conc(k, 0.94).box(-x1 + (i + 0.5) * B, top - 0.14, s * z1, B - 0.5, 0.28, 0.3, { bevel: 0.02, skip: '+y-x+x' });
      if (f > 0) {
        // Upstand with rail on the open sides
        sides(k, L + 0.5, D + 0.5, (len, s) => {
          if (s === 1 && ramp) return;
          conc(k, 0.97).box(0, y + 0.45, 0, len + 0.2, 0.9, 0.16, { bevel: 0.02 });
          railing(k, [[-len / 2, y + 0.62, 0], [len / 2, y + 0.62, 0]], { h: 0.55, every: 2.6, toe: false, css: '#9aa3a6', wear: 0.2 });
          streaks(k, -len / 2, len / 2, y + 0.88, 1.05, { z: 0.08, density: 0.85, alpha: 0.9 });
          k.at(0, 0, 0, () => streaks(k, -len / 2, len / 2, y + 0.88, 0.8, { z: 0.08, density: 0.4, alpha: 0.6 }), 180);
        });
      } else sides(k, L + 0.5, D + 0.5, (len, s) => {
        if (s === 1 && ramp) return;
        for (let i = 0; i < Math.round(len / B); i++) if (k.chance(0.45)) { conc(k, 0.95).box(-len / 2 + (i + 0.5) * B, y + 0.45, 0, B - 0.7, 0.9, 0.16, { bevel: 0.02 }); footing(k, -len / 2 + i * B + 0.4, -len / 2 + (i + 1) * B - 0.4, y, 0.6, { z: 0.08 }); }
      });
      // Bays and arrows
      k.detail(130, () => {
        for (let m = 0; m < nm; m++) {
          const cz = -z1 + (m + 0.5) * M, n = Math.floor((L - 0.6) / 2.55);
          for (const s of [-1, 1]) for (let i = 0; i <= n; i++) if (f === 0 || !inWell(-x1 + 0.4 + i * 2.55, cz + s * 4.95, 0.3)) k.floor('line', -x1 + 0.4 + i * 2.55, y, cz + s * (M / 2 - 0.4 - 2.45), 4.9, 0.11, 90, 0.85);
          for (let i = 0; i < nb; i += 2) k.floor('arrow', -x1 + (i + 0.7) * B, y, cz + (i % 4 ? 1.4 : -1.4), 1.3, 2.6, i % 4 ? 90 : -90, 0.8);
          for (let i = 0; i < nb * 3; i++) { const px = -x1 + k.r(2, L - 2), pz = cz + k.r(-6, 6); if (f && inWell(px, pz, 1.4)) continue; k.floor(k.chance(0.5) ? 'stain0' : 'tyre', px, y, pz, k.r(0.8, 2.6), k.r(0.6, 1.4), k.r(-20, 20), 0.55); }
        }
      });
      if (!roof) for (let m = 0; m < nm; m++) for (let i = 0; i < nb; i++) batten(k, -x1 + (i + 0.5) * B, top - 0.02, -z1 + (m + 0.5) * M, on && !k.chance(0.12), 1.5, COOL, 1.2, 0);
      if (roof) for (let i = 0; i <= nb; i += 2) { k.steel('#8d9698', 0.25); k.cyl([-x1 + i * B, y, 0], [-x1 + i * B, y + 5, 0], 0.07, 0.05, 8); k.box(-x1 + i * B, y + 5, 0, 0.5, 0.09, 0.24, { bevel: 0.02 }); }
      if (!roof) k.detail(90, () => { k.metal('#a7acae', 0.12); for (let m = 0; m < nm; m++) { const z = -z1 + (m + 0.5) * M + 2; k.tube([[-x1, top - 0.75, z], [x1, top - 0.75, z]], 0.06, 8); k.steel('#a33a2e', 0.2).tube([[-x1, top - 0.72, z + 0.3], [x1, top - 0.72, z + 0.3]], 0.045, 8); k.metal('#a7acae', 0.12); } });
      if (k.chance(0.8)) for (let i = 0; i < nb * nm * 0.4; i++) { const px = -x1 + 1.7 + k.i(0, Math.floor((L - 3) / 2.55)) * 2.55, pz = -z1 + k.i(0, nm - 1) * M + (k.chance(0.5) ? 2.9 : M - 2.9); if (!f || !inWell(px, pz, 1.2)) k.model('covered_car', px, y, pz, k.chance(0.5) ? 0 : 180, 1, { far: 120 }); }
      if (!roof && k.chance(gr)) k.at(-x1 + B / 2, y, z1 + 0.33, () => graffiti(k, 0, 0.45, 1.4));
      if (!roof) for (let i = 0; i < nb; i++) k.opening(-x1 + (i + 0.5) * B, y + (f ? 0.9 : 0) + (fh - T - (f ? 0.9 : 0) - 0.28) / 2, z1, B - 0.6, fh - T - 0.28 - (f ? 0.9 : 0));
    }
    if (ramp) {
      const rx = x1 + RW / 2 + 0.1, run = Math.min(D - 1, 15.4);
      for (let f = 0; f < nl; f++) {
        const a: P3 = [rx, Y(f) - T / 2, run / 2], c: P3 = [rx, Y(f + 1) - T / 2, -run / 2];
        concFloor(k, 0.8).beam(a, c, RW - 0.5, T, { up: [0, 1, 0], align: true });
        conc(k, 0.95);
        for (const s of [-1, 1]) k.beam([rx + s * (RW / 2 - 0.2), a[1] + 0.45, a[2]], [rx + s * (RW / 2 - 0.2), c[1] + 0.45, c[2]], 0.18, 0.95, { up: [0, 1, 0], bevel: 0.02 });
        slab(k, plan(x1, -z1 - 0.35, x1 + RW + 0.35, -run / 2), [], Y(f + 1), T, grey, pale);
        slab(k, plan(x1, run / 2, x1 + RW + 0.35, z1 + 0.35), [], Y(f + 1), T, grey, pale);
        conc(k, 0.97);
        for (const s of [-1, 1]) k.box(rx, Y(f + 1) + 0.45, s * (z1 + 0.27), RW + 0.4, 0.9, 0.16, { bevel: 0.02 });
        for (const s of [-1, 1]) for (const q of [-1, 1]) k.post(x1 + RW, Y(f), s * (z1 - (q > 0 ? 0 : 4)), 0.45, fh - T, 0.45, { bevel: 0.03, skip: '+y-y' });
        k.detail(120, () => { for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6; k.at(rx, lerp(a[1], c[1], t) + T / 2 + 0.012, lerp(a[2], c[2], t), () => k.decal('tyre', 0, 0, 2.6, 0.5, { z: 0.004, rot: 90, alpha: 0.5 }), 0, -90 + Math.atan2(fh, run) / DEG); } });
        batten(k, rx, Y(f + 1) - T - 0.02, z1 - 1.5, on, 1.5, COOL, 1);
      }
    }
  },
});

const bunker = prefab({
  id: 'bunker', en: 'Concrete bunker', tr: 'Beton sığınak', cat: 'structure', tags: ['ruin', 'concrete'],
  params: [num('width', 'Width (m)', 'Genişlik (m)', 13, 8, 30), num('depth', 'Depth (m)', 'Derinlik (m)', 9, 7, 20), num('graffiti', 'Graffiti', 'Grafiti', 0.6, 0, 1, 0.1), broken(0.4), seed(1)],
  tex: [...TEX.conc, ...TEX.slab, ...TEX.floor, ...TEX.gravel, ...TEX.red],
  build(k, p) {
    const W = p.n('width'), D = p.n('depth'), H = 2.9, t = 1.1, R = 1.2, gr = p.n('graffiti'), dmg = p.n('broken');
    k.solid = 'concrete';
    slab(k, plan(-W / 2 - 0.8, -D / 2 - 0.8, W / 2 + 0.8, D / 2 + 0.8), [], 0.05, 0.4, (q) => concFloor(q, 0.7), (q) => conc(q, 0.8));
    const face = (q: Kit) => concSlab(q, 0.82);
    // Front with stepped embrasures, back with two doorways: straight lines to fly through
    sides(k, W - t, D - t, (len, s) => {
      const u = len / 2 + t / 2;
      const hs: P2[][] = [];
      if (s === 0) { const n = Math.max(1, Math.floor(W / 6)); for (let i = 0; i < n; i++) { const c = (i + 0.5 - n / 2) * (len / n); hs.push(rect(c - 1.35, 0.85, c + 1.35, 2.4)); } }
      if (s === 2) hs.push(rect(-W * 0.28 - 0.75, 0.05, -W * 0.28 + 0.75, 2.2), rect(W * 0.28 - 0.75, 0.05, W * 0.28 + 0.75, 2.2));
      const inner = s === 1 || s === 3 ? u - t : u;
      face(k);
      // Into the slab and into the roof, otherwise light creeps through the joint
      k.poly(rect(-inner, -0.2, inner, H + 0.25), hs, t);
      for (const h of hs) {
        const c = (h[0][0] + h[1][0]) / 2, w = h[1][0] - h[0][0], y0 = h[0][1], y1 = h[2][1];
        if (s === 0) { conc(k, 0.8); for (let q = 0; q < 3; q++) { const o = 0.18 * q; k.poly(rect(c - w / 2 - 0.02, y0 - 0.02, c + w / 2 + 0.02, y1 + 0.02), [rect(c - w / 2 + 0.02 + o, y0 + 0.02 + o * 0.35, c + w / 2 - 0.02 - o, y1 - 0.02 - o * 0.35)], 0.2, { z: t / 2 - 0.12 - q * 0.22 }); } }
        k.opening(c, (y0 + y1) / 2, 0, w - (s === 0 ? 0.75 : 0), y1 - y0 - (s === 0 ? 0.25 : 0));
        streaks(k, c - w / 2, c + w / 2, y0, 0.9, { z: t / 2, density: 1 });
      }
      streaks(k, -u, u, H, 2.1, { z: t / 2, density: 0.9 }); footing(k, -u, u, 0, 1, { z: t / 2, moss: 0.8 });
      if (k.chance(gr)) graffiti(k, s === 2 ? 0 : -len * 0.32 * (s === 0 ? 0 : 1), 1.3, s === 0 ? 1.1 : 3, { z: t / 2, big: s !== 0 });
      if (k.chance(gr * 0.8)) k.at(0, 0, 0, () => graffiti(k, 0, 1.4, 1.8, { z: t / 2, big: false }), 180);
      k.detail(120, () => { for (let i = 0; i < 5 * dmg + 1; i++) k.decal(k.pick(['spall0', 'spall1', 'crack0']), k.r(-u + 0.6, u - 0.6), k.r(0.6, H - 0.4), k.r(0.5, 1.1), k.r(0.5, 1.2), { z: t / 2 + 0.009, rot: k.r(-20, 20) }); });
    });
    // Dividing wall with a gap
    face(k);
    k.at(0, 0, 0, () => k.poly(rect(-D / 2 + t, 0, D / 2 - t, H), [rect(-0.8, 0, 0.8, 2.2)], 0.5), 90);
    k.opening(0, 1.1, 0, 1.6, 2.2, 90);
    // Thick roof with chamfered rim and an observation shaft to dive through
    const r = 1.05, hx = W * 0.27, hz = -D * 0.12;
    const ring: P2[] = Array.from({ length: 16 }, (_, i): P2 => [hx + Math.cos(i / 16 * 6.2832) * r, hz + Math.sin(i / 16 * 6.2832) * r]);
    k.at(0, H + R / 2, 0, () => { conc(k, 0.66); k.poly(plan(-W / 2 - 0.25, -D / 2 - 0.25, W / 2 + 0.25, D / 2 + 0.25).map((q): P2 => [q[0], -q[1]]), [ring.map((q): P2 => [q[0], -q[1]])], R, { bevel: 0.16 }); }, 0, -90);
    k.at(hx, H + R, hz, () => { conc(k, 0.8).lathe([[r + 0.45, -0.02], [r + 0.4, 0.3], [r, 0.3], [r, -0.1]], 16); });
    k.opening(hx, H + R + 0.3, hz, r * 2, r * 2, 0, -90);
    k.detail(60, () => { k.rust(0.95); for (let i = 0; i < 7; i++) k.tube([[hx - r + 0.02, 0.6 + i * 0.5, hz - 0.2], [hx - r + 0.16, 0.6 + i * 0.5, hz - 0.2], [hx - r + 0.16, 0.6 + i * 0.5, hz + 0.2], [hx - r + 0.02, 0.6 + i * 0.5, hz + 0.2]], 0.012, 4); });
    k.detail(120, () => { for (let i = 0; i < 8; i++) k.floor('stain0', k.r(-W / 2 + 1, W / 2 - 1), H + R, k.r(-D / 2 + 1, D / 2 - 1), k.r(1.5, 3.5), k.r(1.5, 3), k.r(0, 360), 0.8); });
    if (dmg > 0.2) rubble(k, -W * 0.33, 0.05, D * 0.1, 0.9 + dmg, 0.3 + dmg * 0.5, { n: 26 });
    puddle(k, W * 0.2, 0.05, D * 0.15, 2.4, 1.8);
    k.at(0, 0, -D / 2, () => sign(k, 'noentry', 0, 1.6, 0.45), 180);
  },
});

export const ruins = [bando, garage, bunker];
