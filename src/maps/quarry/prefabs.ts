// Machines that only the quarry has: the screen house with its chutes and the drill rig. The rock itself stands in stone.ts.
import { bool, num, prefab, seed } from '../../world/prefabs/industrial/define';
import { type P3 } from '../../world/prefabs/industrial/kit';
import { chequer, conc, concFloor, corr, corrRust, glazing, grit, highbay, ladder, lattice, railing, sheets, sign, slab, plan as area, steelStair, streaks, TEX } from '../../world/prefabs/industrial/parts';
import { track } from '../../world/prefabs/industrial/vehicle';
import { registerPrefabs } from '../../world/prefabs/registry';
import { rib, wall } from './stone';

export const LEVELS = [7.2, 13.2, 23] as const;
const house = prefab({
  id: 'quarry_screen_house', en: 'Screening tower', tr: 'Eleme kulesi', cat: 'industrial', tags: ['quarry', 'tower', 'gap'],
  params: [num('belt', 'Belt opening at (m)', 'Bant açıklığı (m)', 15, 0, 20, 0.1), bool('chutes', 'Chutes', 'Oluklar', true), seed(3)], tex: [...TEX.conc, ...TEX.floor, ...TEX.corr, ...TEX.corrRust, ...TEX.gravel, 'metal_plate'],
  build(k, p) {
    const W = 14, D = 12, w = W / 2, d = D / 2, [y1, y2, H] = LEVELS, yb = p.n('belt'), ochre = '#b98a2e', grey = '#76807f';
    k.solid = 'concrete'; concFloor(k, 0.95).box(0, -0.2, 0, W + 5, 0.55, D + 5, { bevel: 0.05 });
    // Frame: concrete below, steel above
    for (const x of [-w + 0.4, w - 0.4]) for (const z of [-d + 0.4, d - 0.4]) { conc(k, 1.1).box(x, y1 / 2 - 0.2, z, 0.95, y1, 0.95, { bevel: 0.06 }); k.box(x, 0.35, z, 1.5, 0.5, 1.5, { bevel: 0.05 }); }
    conc(k, 1.05); for (const s of [-1, 1]) { k.box(0, y1 - 0.75, s * (d - 0.4), W, 0.9, 0.6, { bevel: 0.05 }); k.box(s * (w - 0.4), y1 - 0.75, 0, 0.6, 0.9, D, { bevel: 0.05 }); }
    k.hit('metal', () => {
      for (const x of [-w + 0.3, 0, w - 0.3]) for (const z of [-d + 0.3, d - 0.3]) k.steel(ochre, 0.4).ibeam([x, y1, z], [x, H, z], 0.4, 0.34, [1, 0, 0]);
      for (const y of [y2 - 0.3, H]) for (const s of [-1, 1]) { k.steel(ochre, 0.4).ibeam([-w, y, s * (d - 0.3)], [w, y, s * (d - 0.3)], 0.45, 0.24); k.ibeam([s * (w - 0.3), y, -d], [s * (w - 0.3), y, d], 0.45, 0.24); }
    });
    slab(k, area(-w - 1.4, -d, w + 1.4, d), [], y1, 0.3, (q) => chequer(q, 1.2), (q) => q.steel(grey, 0.5));
    slab(k, area(-w, -d, w, d), [area(-2.2, -d + 0.8, 2.2, -1)], y2, 0.24, (q) => chequer(q, 1.2), (q) => q.steel(grey, 0.5));
    for (const s of [-1, 1]) for (const e of [-1, 1]) railing(k, [[s * (w + 1.3), y1, e * 3.4], [s * (w + 1.3), y1, e * d], [s * (w + 0.1), y1, e * d]], { css: '#d9b13a', wear: 0.3, far: 130 });
    // Two decks of vibrating screens beside a corridor
    k.hit('metal', () => { for (const s of [-1, 1]) k.at(0, y1 + 2.3, s * 4.1, () => { k.steel('#3f6f8a', 0.45).box(0, 0, 0, 9, 1.5, 2.2, { bevel: 0.06 }); k.steel('#8b8778', 0.6).box(0, 0.86, 0, 8.6, 0.2, 1.8); for (const x of [-3.6, 3.6]) k.steel('#2f3336', 0.5).cyl([x, -1.5, 0], [x, -0.7, 0], 0.34, 0.34, 12, { caps: true }); k.steel('#c3762a', 0.4).cyl([0, 0.2, s * 1.2], [0, 0.2, s * 1.7], 0.45, 0.45, 16, { caps: true }); }, 0, 0, s * 7); });
    // Cladding with the openings for people, belts and drones
    const open = 6.4;
    for (const [q, yaw, len] of [[0, 0, W], [1, 90, D], [2, 180, W], [3, -90, D]] as const) k.at(0, 0, 0, () => k.at(0, 0, (q % 2 ? w : d) + 0.1, () => {
      const l = len / 2;
      sheets(k, -l - 0.1, y1 + 0.3, len + 0.2, H - y1 + 0.3, { sw: 1.02, sh: 3.18, missing: 0.045, loose: 0.05, surface: (c) => (c.chance(0.16) ? corrRust(c, 1.05) : corr(c, 1.5)), skip: (x, y) => (q % 2 ? Math.abs(x) < open / 2 && y < y1 + 5.2 : false) || (q === 2 && Math.abs(x) < 2.1 && y > yb - 2.4 && y < yb + 4) || (q === 0 && Math.abs(x) < 3 && y > y2 + 2 && y < y2 + 5.6) });
      if (q === 0) glazing(k, -3, y2 + 2.1, 6, 3.3, 8, 4, { broken: 0.25, css: '#5f6b66', far: 200, z: 0.05 });
      streaks(k, -l, l, H, 7, { rust: true, z: 0.07, density: 0.9 }); k.detail(140, () => k.decal('hazard', 0, y1 - 0.75, len - 1.6, 0.45, { z: q % 2 ? -0.4 : 0.02 }));
      if (q % 2) { k.steel(ochre, 0.35).beam([-open / 2, y1 + 0.2, 0], [-open / 2, y1 + 5.4, 0], 0.2); k.beam([open / 2, y1 + 0.2, 0], [open / 2, y1 + 5.4, 0], 0.2); k.beam([-open / 2, y1 + 5.4, 0], [open / 2, y1 + 5.4, 0], 0.24); }
    }), yaw);
    k.hit('metal', () => { corr(k, 1.3); for (const s of [1, -1]) k.at(0, H + 0.95, s * d / 2 + s * 0.12, () => k.box(0, 0, 0, W + 1.2, 0.07, d * 1.14), 0, s * 14); });
    // Dust cyclone and its pipe on the roof
    k.hit('metal', () => { k.steel('#9aa3a3', 0.35).lathe([[0.3, H + 0.6], [1.35, H + 3], [1.35, H + 5.4], [0.5, H + 6]], 20, { crease: 20 }); k.tube([[0, H + 6, 0], [0, H + 7, 0], [2.4, H + 7, 0], [3.4, H + 6.2, 0], [3.4, H + 1, 0]], 0.42, 12); });
    // Stairs up the back
    const z0 = d + 1.1; k.solid = 'metal';
    steelStair(k, [-w + 0.4, 0.1, z0], [w - 2.4, y1, z0], 1, { css: '#d9b13a', wear: 0.35 }); k.steel(grey, 0.5).box(w - 1.3, y1 - 0.06, z0, 2.2, 0.1, 1.4); steelStair(k, [w - 2.4, y1, z0], [-w + 1.8, y2, z0], 1, { css: '#d9b13a', wear: 0.35 }); k.steel(grey, 0.5).box(-w + 0.8, y2 - 0.06, z0, 2.2, 0.1, 1.4);
    k.at(-w - 0.4, 0, -d + 1.4, () => ladder(k, 0, y1, H + 1, 0, { cage: true, far: 170 }), -90);
    for (const x of [-3.5, 3.5]) highbay(k, x, y2 - 0.6, 0, 0.5, true); k.at(0, 0, d + 0.12, () => { sign(k, 'danger', -5.2, 4.6, 0.8, 0); });
    if (p.b('chutes')) for (const [x, z] of [[0.943, -0.332], [0.936, 0.352], [0.506, 0.863]] as const) {
      const a: P3 = [x * 6.9, y1 + 2, z * 6.9], b: P3 = [x * 12.3, 4.1, z * 12.3];
      k.hit('metal', () => { k.steel('#8d8f88', 0.55).beam(a, b, 1.3, 1.1, { bevel: 0.05 }); k.steel(ochre, 0.4).beam([b[0], 0.1, b[2] + 1.5], [b[0], 3.8, b[2] + 0.5], 0.18); k.beam([b[0], 0.1, b[2] - 1.5], [b[0], 3.8, b[2] - 0.5], 0.18); });
    }
    // Spill at the feet
    k.hit(null, () => { for (const x of [-1, 1]) for (const z of [-1, 1]) k.at(x * (w + 0.3), 0, z * (d + 0.4), () => grit(k, 1.5).lathe([[k.r(1.6, 2.4), 0.05], [k.r(0.6, 1), 0.5], [0.05, k.r(0.75, 1.05)]], 14, { crease: 50 })); });
    for (const y of [3.4, y1 + 2.7]) for (const yaw of [90, -90]) k.opening(0, y, 0, y < 6 ? 8.4 : 5, y < 6 ? 5 : 4.2, yaw);
  },
});

const drill = prefab({
  id: 'quarry_drill_rig', en: 'Blast hole drill', tr: 'Patlatma delik makinesi', cat: 'vehicle', tags: ['quarry'], params: [seed(1)], tex: [],
  build(k) {
    const red = '#b23a22'; k.solid = 'metal';
    for (const s of [-1, 1]) k.at(s * 1.15, 0, 0, () => track(k, 3.6, 0.7, 0.5));
    k.steel('#2c3033', 0.35).box(0, 0.95, 0, 1.7, 0.35, 3, { bevel: 0.05 });
    k.steel(red, 0.3).box(0.35, 1.9, 0.7, 1.7, 1.5, 2.4, { bevel: 0.08 }); k.steel('#e3ded2', 0.3).box(-0.65, 2.1, -0.4, 1, 1.9, 1.3, { bevel: 0.07 }); k.matte('#10181c', 0.08).box(-0.65, 2.35, -1.06, 0.84, 1.1, 0.03); k.box(-1.16, 2.35, -0.4, 0.03, 1.1, 1);
    for (let i = 0; i < 5; i++) k.hit(null, () => k.matte('#1b1d1f', 0.5).box(1.21, 1.6 + i * 0.16, 0.7, 0.02, 0.06, 1.8));
    // Mast with the drill string, a boom that holds it
    k.steel(red, 0.3).beam([0.2, 1.4, -1.2], [0.5, 2.7, -2.5], 0.3, 0.36); lattice(k, [0.5, 0.35, -2.9], [0.5, 9.2, -2.9], { w0: 0.5, bays: 11, chord: 0.07, brace: 0.035 }); k.metal('#8a8f90', 0.3).cyl([0.5, -0.4, -3.3], [0.5, 8.4, -3.3], 0.06, 0.06, 8); k.steel('#34393c', 0.3).box(0.5, 6.4, -3.28, 0.5, 0.9, 0.4, { bevel: 0.05 });
    k.tube([[0.9, 2.6, 0], [1.3, 4.6, -1.6], [0.95, 6.4, -3]], 0.06, 6);
  },
});

const raft = prefab({
  id: 'quarry_pump_raft', en: 'Pump raft', tr: 'Pompa dubası', cat: 'industrial', tags: ['quarry', 'water'], params: [num('hose', 'Hose (m)', 'Hortum (m)', 24, 0, 60), seed(1)], tex: ['metal_plate'],
  build(k, p) {
    k.solid = 'metal'; chequer(k, 1.3).box(0, 0.42, 0, 7, 0.1, 5); k.steel('#c9962f', 0.4); for (const z of [-2.5, 2.5]) k.box(0, 0.36, z, 7, 0.16, 0.12);
    for (const z of [-1.7, 0, 1.7]) k.matte('#2f6fa0', 0.45).cyl([-3.4, 0, z], [3.4, 0, z], 0.42, 0.42, 14, { caps: true });
    k.at(0, 0.47, 1.2, () => { k.steel('#2f7a55', 0.35).box(-2.3, 0.7, 0.2, 1.7, 1.1, 1.2, { bevel: 0.06 }); k.steel('#34393c', 0.4).cyl([-1.4, 0.6, 0.2], [-0.6, 0.6, 0.2], 0.34, 0.34, 14, { caps: true }); });
    railing(k, [[3.4, 0.47, 2.4], [-3.4, 0.47, 2.4], [-3.4, 0.47, -2.4]], { css: '#d9b13a', wear: 0.3, far: 90, toe: false });
    const L = p.n('hose'); if (L) k.hit(null, () => k.matte('#1f2224', 0.4).tube(Array.from({ length: 16 }, (_, i): P3 => { const t = i / 15; return [-0.8 - t * L, 0.8 * (1 - t) ** 6 + 0.06 + (t > 0.86 ? (t - 0.86) * 7 : 0), 1.4 + Math.sin(t * 7) * 2.2 * t]; }), 0.16, 8));
  },
});

registerPrefabs([wall, rib, house, drill, raft]);
