// On the two hills: the iron lift of Santa Justa with its bridge to Carmo, the roofless church of Carmo, the Sé, the castle of São Jorge and the
// pergola of Santa Luzia. Sources and the changed distances are in plan.ts.
import { num, prefab, seed } from '../../world/prefabs/industrial/define';
import { lerp, rect, type Kit, type P2, type P3 } from '../../world/prefabs/industrial/kit';
import { broken, column, marble, only, TEX, thrifty, voussoirs } from '../ephesus/stone';
import { LIOZ, LIOZ_DARK } from './monuments';

const IRON = '#2e3236';
/** Pointed arch outline from the left foot over the apex, width w, springing at y0, apex `rise` above it. */
function pointed(cx: number, y0: number, w: number, rise: number, n = 8): P2[] {
  const R = (w * w / 4 + rise * rise) / w, out: P2[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n; out.push(t <= 0.5 ? [cx - w / 2 + R - R * Math.cos(Math.asin(Math.min(1, (t * 2) * rise / R))), y0 + (t * 2) * rise] : [cx + w / 2 - R + R * Math.cos(Math.asin(Math.min(1, ((1 - t) * 2) * rise / R))), y0 + ((1 - t) * 2) * rise]); }
  return out;
}

// ───────── Elevador de Santa Justa

const lift = thrifty(prefab({
  id: 'lx_lift', en: 'Santa Justa Lift', tr: 'Santa Justa Asansörü', cat: 'structure', tags: ['lisbon', 'landmark', 'gap'], tex: TEX,
  params: [num('deck', 'Height of the bridge (m)', 'Köprü yüksekliği (m)', 30.5, 20, 40, 0.1), num('bridge', 'Length of the bridge (m)', 'Köprü uzunluğu (m)', 26, 10, 40, 0.5)],
  build(k, p) {
    // Tower 6.6 x 5.4 m, the bridge leaves the west face (-X) at `deck`, the lookout and its roof on top. Origin at the foot.
    const W = 6.6, D = 5.4, deck = p.n('deck'), top = deck + 6.2, L = p.n('bridge'), storeys = 6, sh = deck / storeys;
    k.solid = 'metal'; k.matte(IRON, 0.15);
    // Corner columns: two pillars each
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) for (const o of [-0.22, 0.22]) k.box(x * W / 2 + (x * o > 0 ? 0 : o * 0), top / 2, z * D / 2 + o, 0.26, top, 0.22, { bevel: 0.02 });
    k.cbox(0, top / 2, 0, W + 0.4, top, D + 0.4, 'metal');
    // Belts at every storey and the Gothic tracery of every panel
    const face = (w: number, f: () => void, x: number, z: number, yaw: number): void => void k.at(x, 0, z, f, yaw);
    for (let s = 0; s <= storeys; s++) { const y = s * sh; k.box(0, y + 0.15, D / 2, W + 0.5, 0.3, 0.2, {}); k.box(0, y + 0.15, -D / 2, W + 0.5, 0.3, 0.2, {}); k.box(W / 2, y + 0.15, 0, 0.2, 0.3, D + 0.5, {}); k.box(-W / 2, y + 0.15, 0, 0.2, 0.3, D + 0.5, {}); }
    k.hit(null, () => {
      for (const [w, x, z, yaw] of [[W, 0, D / 2, 0], [W, 0, -D / 2, 180], [D, W / 2, 0, 90], [D, -W / 2, 0, -90]] as const) face(w, () => {
        for (let s = 0; s < storeys; s++) {
          const y = s * sh + 0.3, h = sh - 0.3, half = w / 2 - 0.35;
          k.detail(150, () => {
            // Two lancets under a big pointed arch with a rosette, and a diagonal lattice below the springing
            const big = pointed(0, y + h * 0.45, half * 2, h * 0.5, 10).map(([u, v]): P3 => [u, v, 0.05]);
            k.tube(big, 0.11, 5); k.tube(pointed(0, y + h * 0.45, half * 1.7, h * 0.42, 10).map(([u, v]): P3 => [u, v, 0.08]), 0.05, 4);
            for (const e of [-1, 1]) { k.tube(pointed(e * half / 2, y + h * 0.45, half * 0.95, h * 0.27, 6).map(([u, v]): P3 => [u, v, 0.05]), 0.065, 4); k.box(e * half / 2, y + h * 0.22, 0.05, 0.07, h * 0.45, 0.07, {}); }
            k.at(0, y + h * 0.78, 0.05, () => { k.lathe([[0.5, -0.06], [0.62, 0], [0.5, 0.06]], 14); k.lathe([[0.18, -0.05], [0.26, 0], [0.18, 0.05]], 10); }, 0, 90);
            k.box(0, y + h * 0.22, 0.05, 0.08, h * 0.45, 0.08, {});
            for (let i = 0; i < 5; i++) { const u = -half + (i + 0.5) * (half * 2 / 5); k.beam([u - half / 5, y, 0.05], [u + half / 5, y + h * 0.45, 0.05], 0.08, 0.04); k.beam([u + half / 5, y, 0.05], [u - half / 5, y + h * 0.45, 0.05], 0.08, 0.04); }
          });
          only(k, 150, 1e5, () => { k.box(0, y + h * 0.45, 0.05, w - 0.6, 0.12, 0.06, {}); k.matte('#2b2f33').box(0, y + h / 2, -0.05, w - 0.5, h, 0.04, {}); k.matte(IRON, 0.15); });
        }
      }, x, z, yaw);
    });
    // The two cabins of varnished wood, one high, one low
    k.hit(null, () => { for (const [x, y] of [[-1.4, 3.4], [1.4, deck * 0.62]] as const) { k.matte('#5b3520').box(x, y + 1.4, 0, 2.2, 2.8, 3.6, { bevel: 0.04 }); k.matte('#cfd8d6').box(x, y + 1.8, 1.81, 1.6, 1.0, 0.02, {}); } });
    // Lookout: floor, lattice parapet, the roof of the upper landing with its finials
    k.matte(IRON, 0.15);
    k.box(0, deck + 0.1, 0, W + 1.2, 0.2, D + 1.2, {});
    k.box(0, top, 0, W + 1.6, 0.25, D + 1.6, {});
    k.hit(null, () => k.detail(120, () => {
      for (const [a, b] of [[[-W / 2 - 0.8, D / 2 + 0.8], [W / 2 + 0.8, D / 2 + 0.8]], [[W / 2 + 0.8, D / 2 + 0.8], [W / 2 + 0.8, -D / 2 - 0.8]], [[W / 2 + 0.8, -D / 2 - 0.8], [-W / 2 - 0.8, -D / 2 - 0.8]], [[-W / 2 - 0.8, -D / 2 - 0.8], [-W / 2 - 0.8, D / 2 + 0.8]]] as [P2, P2][]) {
        k.beam([a[0], top + 1.1, a[1]], [b[0], top + 1.1, b[1]], 0.08, 0.08); const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5);
        for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n; k.beam([lerp(a[0], b[0], t0), top + 0.15, lerp(a[1], b[1], t0)], [lerp(a[0], b[0], t1), top + 1.1, lerp(a[1], b[1], t1)], 0.03, 0.03); k.beam([lerp(a[0], b[0], t1), top + 0.15, lerp(a[1], b[1], t1)], [lerp(a[0], b[0], t0), top + 1.1, lerp(a[1], b[1], t0)], 0.03, 0.03); }
      }
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { k.cyl([x * (W / 2 + 0.8), top, z * (D / 2 + 0.8)], [x * (W / 2 + 0.8), top + 1.6, z * (D / 2 + 0.8)], 0.07, 0.05, 6); k.cyl([x * (W / 2 + 0.8), top + 1.6, z * (D / 2 + 0.8)], [x * (W / 2 + 0.8), top + 2.1, z * (D / 2 + 0.8)], 0.12, 0.0, 6); }
    }, true));
    k.cbox(0, top + 0.6, 0, W + 1.6, 1.2, D + 1.6, 'metal');
    // The spiral stair from the walkway up through the lookout to the upper terrace: a post, the steps, the hand rail
    const h0 = deck + 0.2, h1 = top + 2.9, turns = 3, R = 1.05, steps = 54, at = (t: number): number => t * turns * Math.PI * 2;
    k.cyl([0, deck, 0], [0, h1 + 0.3, 0], 0.11, 0.11, 8);
    k.tube(Array.from({ length: 49 }, (_, i): P3 => { const t = i / 48; return [Math.cos(at(t)) * R, lerp(h0, h1, t) + 0.95, Math.sin(at(t)) * R]; }), 0.03, 4);
    k.hit(null, () => k.detail(140, () => { for (let i = 0; i < steps; i++) { const t = (i + 0.5) / steps; k.at(Math.cos(at(t)) * R * 0.52, lerp(h0, h1, t), Math.sin(at(t)) * R * 0.52, () => k.box(0, 0, 0, R * 1.04, 0.05, 0.34, {}), (-at(t) * 180) / Math.PI); } }));
    // Little roofed landing of the spiral stairs
    k.matte(IRON, 0.15); for (const [x, z] of [[-1.6, -1.2], [1.6, -1.2], [1.6, 1.2], [-1.6, 1.2]] as const) k.box(x, top + 1.5, z, 0.14, 3.0, 0.14, {});
    k.box(0, top + 3.1, 0, 4.2, 0.2, 3.4, {}); k.cyl([0, top + 3.2, 0], [0, top + 5.2, 0], 2.0, 0.15, 4, { caps: true });
    // Bridge to Carmo: deck, lattice girders as parapets, a canopy of iron over the gate on the hill side
    const x0 = -W / 2, x1 = -W / 2 - L, bw = 2.6;
    k.box((x0 + x1) / 2, deck - 0.35, 0, L, 0.7, bw + 0.4, {});
    for (const e of [-1, 1]) {
      k.box((x0 + x1) / 2, deck + 1.35, e * bw / 2, L, 0.12, 0.12, {});
      k.hit(null, () => { const n = Math.round(L / 1.1); for (let i = 0; i < n; i++) { const a = lerp(x0, x1, i / n), b = lerp(x0, x1, (i + 1) / n); k.beam([a, deck, e * bw / 2], [b, deck + 1.35, e * bw / 2], 0.05, 0.03); k.beam([b, deck, e * bw / 2], [a, deck + 1.35, e * bw / 2], 0.05, 0.03); if (i % 3 === 0) k.box(a, deck + 0.7, e * bw / 2, 0.1, 1.4, 0.1, {}); } });
      k.cbox((x0 + x1) / 2, deck + 0.7, e * bw / 2, L, 1.4, 0.1, 'metal');
    }
    // Girder under the deck with its arched bracing
    k.hit(null, () => { for (const e of [-1, 1]) for (let i = 0; i < 8; i++) { const a = lerp(x0, x1, i / 8), b = lerp(x0, x1, (i + 1) / 8); k.beam([a, deck - 0.7, e * 1.1], [(a + b) / 2, deck - 1.6, e * 1.1], 0.08, 0.06); k.beam([(a + b) / 2, deck - 1.6, e * 1.1], [b, deck - 0.7, e * 1.1], 0.08, 0.06); } });
    k.cbox((x0 + x1) / 2, deck - 0.9, 0, L, 1.6, bw);
    k.opening(x0 - L * 0.45, deck - 7, 0, 9, 10, 0);
  },
}));

// ───────── Convento do Carmo

const NAVE = 11, AISLE = 6.6, BAY = 8.4, BAYS = 5, PIER = 12.4, APEX = 21.5, CHANCEL = 22;
const carmo = thrifty(prefab({
  id: 'lx_carmo', en: 'Ruins of the Carmo church', tr: 'Carmo Kilisesi kalıntıları', cat: 'structure', tags: ['lisbon', 'landmark', 'ruin', 'gap'], tex: TEX,
  build(k) {
    // West front at z = 0 looking along +Z, the nave runs to -Z, the roofed chancel at its end
    k.solid = 'concrete';
    const L = BAY * BAYS, Wt = NAVE + 2 * AISLE + 2.4, stone: P3 = [0.88, 0.84, 0.76], old: P3 = [0.76, 0.72, 0.64];
    // Floor of the nave: old slabs, gravel
    marble(k, 'paving', [0.78, 0.76, 0.7]).box(0, -0.15, -L / 2, Wt - 1, 0.3, L, { skip: '-y' });
    // Clustered piers and the pointed arcades between nave and aisles; two transverse arches still cross the nave
    for (const e of [-1, 1]) {
      const x = e * NAVE / 2;
      for (let i = 1; i < BAYS; i++) { const z = -i * BAY; marble(k, 'plain', stone); k.cyl([x, 0, z], [x, PIER, z], 0.95, 0.9, 10, { caps: true }); for (const q of [0, 90, 180, 270]) k.cyl([x + Math.sin(q * Math.PI / 180) * 0.75, 0, z + Math.cos(q * Math.PI / 180) * 0.75], [x + Math.sin(q * Math.PI / 180) * 0.75, PIER, z + Math.cos(q * Math.PI / 180) * 0.75], 0.3, 0.3, 6); marble(k, 'plain', LIOZ_DARK).box(x, PIER + 0.3, z, 2.6, 0.6, 2.6, { bevel: 0.05 }); }
      for (let i = 0; i < BAYS; i++) {
        const z0 = -i * BAY, z1 = -(i + 1) * BAY, pts = pointed(0, PIER + 0.6, BAY, APEX - PIER - 0.6, 12);
        k.at(x, 0, (z0 + z1) / 2, () => {
          // Wall above the arch up to the broken top where the vault started
          marble(k, 'ashlar', old);
          const outer: P2[] = [[-BAY / 2, PIER + 0.6], [BAY / 2, PIER + 0.6], ...broken(k, -BAY / 2, BAY / 2, PIER + 0.6, (u) => APEX + 1.6 + 1.2 * Math.cos(u) - (i === 0 ? 1.5 : 0), 0.9, 0.6).slice(2)];
          k.poly([...pts.map(([u, v]): P2 => [u, v]), ...outer.slice(2)], [], 1.4, { bevel: 0.04 });
          marble(k, 'plain', stone); for (let j = 0; j + 1 < pts.length; j++) k.beam([pts[j]![0], pts[j]![1], 0], [pts[j + 1]![0], pts[j + 1]![1], 0], 0.5, 1.5);
        }, 90);
      }
    }
    for (const i of [2, 4]) {
      const z = -i * BAY, pts = pointed(0, PIER + 0.6, NAVE, APEX - PIER - 0.6, 14);
      marble(k, 'plain', stone); for (let j = 0; j + 1 < pts.length; j++) k.beam([pts[j]![0], pts[j]![1], z], [pts[j + 1]![0], pts[j + 1]![1], z], 0.7, 1.1);
      // Ribs of the lost vault over the aisles
      for (const e of [-1, 1]) { const q = pointed(e * (NAVE / 2 + AISLE / 2), PIER * 0.62, AISLE, 3.6, 8); for (let j = 0; j + 1 < q.length; j++) k.beam([q[j]![0], q[j]![1], z], [q[j + 1]![0], q[j + 1]![1], z], 0.45, 0.8); }
    }
    // Outer walls of the aisles, broken along the top, lancet windows, buttresses
    for (const e of [-1, 1]) k.at(e * (Wt / 2 - 0.6), 0, -L / 2, () => {
      marble(k, 'ashlar', old); k.poly([[-L / 2, 0], [L / 2, 0], ...broken(k, -L / 2, L / 2, 0, (u) => 9.4 + 1.6 * Math.sin(u * 0.21 + e), 1.2, 0.8).slice(2)], [], 1.2, { bevel: 0.04 });
      for (let i = 0; i <= BAYS; i++) { marble(k, 'plain', stone); k.box(e * 0.9, 4.6, -L / 2 + i * BAY, 1.2, 9.2, 1.4, { bevel: 0.05 }); }
    }, e > 0 ? 90 : -90);
    // Flying buttresses on the south side, as built after 1399
    for (let i = 0; i < 5; i++) { const z = -(i + 0.6) * BAY * 0.95; marble(k, 'plain', old); k.box(Wt / 2 + 1.6, 6, z, 2.2, 12, 1.6, { bevel: 0.05 }); k.beam([Wt / 2 + 1.0, 11.4, z], [NAVE / 2 + 1.0, PIER + 2.2, z], 0.8, 1.2); }
    // West front: portal of many archivolts, the broken rose, the gable
    k.at(0, 0, 0, () => {
      marble(k, 'ashlar', stone);
      const door = pointed(0, 0, 5.2, 7.6, 10).map(([u, v]): P2 => [u, v]);
      k.poly([[-Wt / 2, 0], ...door, [Wt / 2, 0], [Wt / 2, 12.5], [NAVE / 2 + 0.6, 13.5], ...broken(k, -NAVE / 2 - 0.6, NAVE / 2 + 0.6, 0, (u) => 23 - Math.abs(u) * 0.9, 0.8, 0.5).slice(2).filter(([u]) => Math.abs(u) <= NAVE / 2 + 0.6), [-NAVE / 2 - 0.6, 13.5], [-Wt / 2, 12.5]], [Array.from({ length: 16 }, (_, i): P2 => [Math.cos(-i / 16 * Math.PI * 2) * 2.6, 15 + Math.sin(-i / 16 * Math.PI * 2) * 2.6])], 1.6, { bevel: 0.05 });
      marble(k, 'plain', LIOZ); for (let j = 0; j < 4; j++) { const pts = pointed(0, 0, 5.4 + j * 0.9, 7.8 + j * 0.6, 12); for (let i = 0; i + 1 < pts.length; i++) k.beam([pts[i]![0], pts[i]![1], 0.8 + 0.25 * (3 - j)], [pts[i + 1]![0], pts[i + 1]![1], 0.8 + 0.25 * (3 - j)], 0.32, 0.4); }
      voussoirs(k, 0, 15, 2.6, 3.2, 0.5, 1.2, 14, 0, Math.PI * 2, () => LIOZ, [3, 4]);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; if (i === 1 || i === 2 || i === 8) continue; k.beam([Math.cos(a) * 0.55, 15 + Math.sin(a) * 0.55, 0.8], [Math.cos(a) * 2.5, 15 + Math.sin(a) * 2.5, 0.8], 0.11, 0.18); }
      k.at(0, 15, 0.8, () => k.lathe([[0.45, -0.1], [0.62, 0], [0.45, 0.1]], 12), 0, 90);
    });
    // Roofed chancel, the museum, with tall lancets and buttresses
    k.at(0, 0, -L, () => {
      const w = NAVE + 4, h = 19;
      marble(k, 'ashlar', stone); k.box(0, h / 2, -CHANCEL / 2, w, h, CHANCEL, { skip: '+z' });
      k.tex('clay_roof_tiles_02', { triplanar: false, vertexColors: true }, [0.9, 0.62, 0.48]); k.profile([0, h, 0], [0, h, -CHANCEL], [[-w / 2 - 0.4, 0], [w / 2 + 0.4, 0], [0, 4.5]], undefined, true, true);
      marble(k, 'plain', stone); for (const e of [-1, 1]) for (let i = 0; i < 3; i++) k.box(e * (w / 2 + 0.8), 8, -3 - i * 8, 1.6, 16, 1.4, { bevel: 0.05 });
      k.matte('#2b2d30'); for (const e of [-1, 1]) for (let i = 0; i < 2; i++) k.box(e * (w / 2 + 0.03), 10, -7 - i * 8, 0.06, 8, 1.6, {});
      // Lower side chapels as roofed blocks in the aisles
      marble(k, 'ashlar', old); for (const e of [-1, 1]) k.box(e * (NAVE / 2 + AISLE / 2 + 1.2), 5.5, -CHANCEL * 0.35, AISLE + 1, 11, CHANCEL * 0.7, {});
    });
    k.opening(0, PIER * 0.8, -BAY * 2.5, NAVE - 3, PIER * 1.2, 0);
  },
}));

// ───────── Sé

const se = thrifty(prefab({
  id: 'lx_se', en: 'Lisbon Cathedral', tr: 'Lizbon Katedrali (Sé)', cat: 'structure', tags: ['lisbon', 'landmark'], tex: TEX,
  build(k) {
    // West front at z = 0 looking along +Z, the church reaches to z = -58
    k.solid = 'concrete';
    const T = 9.6, gap = 10.4, Wf = gap + 2 * T, Ht = 28, Hm = 20.5, stone: P3 = [0.86, 0.82, 0.74], dark: P3 = [0.74, 0.7, 0.62], len = 58;
    const merlons = (x0: number, x1: number, z0: number, z1: number, y: number): void => void k.detail(260, () => {
      const run = (a: P3, b: P3): void => { const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / 1.6)); for (let i = 0; i < n; i++) { const t = (i + 0.3) / n; k.box(lerp(a[0], b[0], t + 0.15 / n), y + 0.6, lerp(a[2], b[2], t + 0.15 / n), Math.abs(b[0] - a[0]) > 0.1 ? 0.95 : 0.9, 1.2, Math.abs(b[2] - a[2]) > 0.1 ? 0.95 : 0.9, { bevel: 0.03 }); } };
      run([x0, 0, z1], [x1, 0, z1]); run([x1, 0, z1], [x1, 0, z0]); run([x1, 0, z0], [x0, 0, z0]); run([x0, 0, z0], [x0, 0, z1]);
    }, true, 'concrete');
    // Towers with corner buttresses, small round arched windows, the belfry openings, merlons
    for (const e of [-1, 1]) {
      const cx = e * (gap / 2 + T / 2);
      marble(k, 'ashlar', stone); k.box(cx, Ht / 2, -T / 2 + 0.6, T, Ht, T, {});
      marble(k, 'plain', dark); for (const q of [-1, 1]) k.box(cx + q * (T / 2 - 0.4), Ht * 0.42, 1.0, 1.2, Ht * 0.84, 0.9, { bevel: 0.04 });
      k.matte('#2a2622'); for (const y of [Ht - 6.2]) for (const q of [-1, 1]) { k.box(cx + q * 1.5, y, 1.12, 1.4, 3.2, 0.05, {}); }
      marble(k, 'plain', LIOZ); for (const q of [-1, 1]) { k.at(cx + q * 1.5, Ht - 4.6, 1.15, () => k.lathe([[0.9, -0.15], [0.95, 0], [0.9, 0.15]], 10, { a0: 0, a1: Math.PI }), 0, 90); }
      k.matte('#2a2622').box(cx, 9, 1.12, 0.5, 1.6, 0.05, {});
      marble(k, 'plain', stone); k.box(cx, Ht + 0.15, -T / 2 + 0.6, T + 0.3, 0.3, T + 0.3, {});
      merlons(cx - T / 2, cx + T / 2, -T + 0.6, 0.6, Ht + 0.3);
    }
    // Middle: deep porch of round archivolts, the rose window, battlements
    marble(k, 'ashlar', stone); k.poly([[-gap / 2, 0], [-2.3, 0], ...Array.from({ length: 11 }, (_, i): P2 => { const a = (1 - i / 10) * Math.PI; return [Math.cos(a) * 2.3, 6 + Math.sin(a) * 2.3]; }), [2.3, 0], [gap / 2, 0], [gap / 2, Hm], [-gap / 2, Hm]], [], 1.4, { z: -0.2 });
    marble(k, 'plain', LIOZ); for (let j = 0; j < 4; j++) { const r = 2.5 + j * 0.42; for (let i = 0; i < 12; i++) { const a0 = (i / 12) * Math.PI, a1 = ((i + 1) / 12) * Math.PI; k.beam([Math.cos(a0) * r, 6 + Math.sin(a0) * r, 0.5 + 0.12 * j], [Math.cos(a1) * r, 6 + Math.sin(a1) * r, 0.5 + 0.12 * j], 0.34, 0.5); } k.box(-r, 3, 0.5 + 0.12 * j, 0.34, 6, 0.5, {}); k.box(r, 3, 0.5 + 0.12 * j, 0.34, 6, 0.5, {}); }
    k.matte('#3a2d24').box(0, 3.4, -0.85, 3.8, 6.8, 0.1, {});
    // Rose window
    k.at(0, 13.6, 0.55, () => { marble(k, 'plain', LIOZ); k.lathe([[2.4, -0.3], [2.75, -0.1], [2.75, 0.2], [2.35, 0.35]], 24); k.matte('#1d2330').cyl([0, -0.2, 0], [0, -0.1, 0], 2.36, 2.36, 24, { capB: true }); marble(k, 'plain', LIOZ); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.beam([0, 0, 0], [Math.cos(a) * 2.3, 0, Math.sin(a) * 2.3], 0.1, 0.1); } k.cyl([0, -0.1, 0], [0, 0.15, 0], 0.5, 0.5, 12, { caps: true }); }, 0, 90);
    marble(k, 'plain', stone); k.box(0, Hm + 0.15, -0.5, gap + 0.4, 0.3, 2.2, {}); merlons(-gap / 2, gap / 2, -1.6, 0.6, Hm + 0.3);
    k.box(0, Hm + 0.5, -4, gap, 1, 6, {});
    // Nave, aisles and transept under tiles, the crossing tower with merlons, the apse with buttresses
    const nw = 14, aw = 7, tiles = (): Kit => k.tex('clay_roof_tiles_02', { triplanar: false, vertexColors: true }, [0.92, 0.6, 0.45]);
    marble(k, 'ashlar', stone); k.box(0, 9.5, -T - (len - T) / 2 + 0.6, nw, 19, len - T - 10, { skip: '+z' });
    for (const e of [-1, 1]) { k.box(e * (nw / 2 + aw / 2), 6.5, -T - (len - T - 14) / 2 + 0.6, aw, 13, len - T - 14, { skip: '+z' }); tiles(); k.profile([e * (nw / 2 + aw / 2), 13, -T + 0.6], [e * (nw / 2 + aw / 2), 13, -len + 14.6], [[-aw / 2 - 0.3, 0], [aw / 2 + 0.3, 0], [-e * aw / 2, 3.2]], undefined, true, true); marble(k, 'ashlar', stone); }
    tiles(); k.profile([0, 19, -T + 0.6], [0, 19, -len + 10.6], [[-nw / 2 - 0.4, 0], [nw / 2 + 0.4, 0], [0, 5]], undefined, true, true);
    marble(k, 'ashlar', stone); k.box(0, 10, -len + 12, Wf + 6, 20, 9, {}); tiles(); k.profile([-(Wf + 6) / 2 - 0.3, 20, -len + 12], [(Wf + 6) / 2 + 0.3, 20, -len + 12], [[-4.8, 0], [4.8, 0], [0, 3.6]], undefined, true, true);
    marble(k, 'ashlar', stone); k.box(0, 15, -len + 12, 10, 30 - 2, 10, {}); merlons(-5, 5, -len + 7, -len + 17, 29);
    marble(k, 'ashlar', dark); k.cyl([0, 0, -len + 6], [0, 17, -len + 6], 8, 8, 12, { caps: true, a0: Math.PI, a1: Math.PI * 2 });
    marble(k, 'plain', dark); for (let i = 0; i < 5; i++) { const a = Math.PI + (i + 0.5) / 5 * Math.PI; k.box(Math.cos(a) * 8.6, 8, -len + 6 + Math.sin(a) * 8.6, 1.4, 16, 1.4, { bevel: 0.05 }); }
  },
}));

// ───────── Castelo de São Jorge

const castle = thrifty(prefab({
  id: 'lx_castle', en: 'Castle of São Jorge', tr: 'São Jorge Kalesi', cat: 'structure', tags: ['lisbon', 'landmark', 'gap'], tex: TEX,
  params: [seed(1)],
  build(k) {
    // Walls around the top of the hill, square towers at the corners and along the sides, merlons all along. Origin on the plateau.
    k.solid = 'concrete';
    const ring: P2[] = [[-46, -30], [-12, -36], [24, -33], [46, -20], [48, 14], [34, 32], [-6, 34], [-36, 28], [-48, 6]];
    const wallH = 9, down = 16, th = 2.6, sh: P3 = [1.22, 1.13, 0.98];
    const wall = (a: P2, b: P2, h: number): void => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI - 90;
      k.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, () => {
        k.tex('rock_wall_08', { scale: 2.2, variation: 0.5 }, sh); k.box(0, (h - down) / 2, 0, L, h + down, th, { skip: '-y' });
        k.detail(320, () => { const n = Math.floor(L / 1.7); for (let i = 0; i < n; i++) k.box(-L / 2 + (i + 0.5) * (L / n), h + 0.65, 0, 1.0, 1.3, th, { bevel: 0.04 }); }, true, 'concrete');
      }, yaw);
    };
    for (let i = 0; i < ring.length; i++) wall(ring[i]!, ring[(i + 1) % ring.length]!, wallH);
    // Towers: at every corner, square, a little taller, a door or a slit here and there
    for (const [i, [x, z]] of ring.entries()) {
      const s = i % 3 === 0 ? 9 : 7.5, h = wallH + (i % 2 ? 6 : 8.5);
      k.at(x, 0, z, () => {
        k.tex('rock_wall_08', { scale: 2.2, variation: 0.5 }, sh); k.box(0, (h - down) / 2, 0, s, h + down, s, {});
        k.matte('#26221e'); for (const q of [0, 90, 180, 270]) k.at(0, 0, 0, () => k.box(0, h - 3.5, s / 2 + 0.02, 0.4, 1.6, 0.04, {}), q);
        k.detail(320, () => { k.tex('rock_wall_08', { scale: 2.2, variation: 0.5 }, sh); for (const q of [0, 90, 180, 270]) k.at(0, 0, 0, () => { for (let j = 0; j < 4; j++) k.box(-s / 2 + 0.6 + j * (s - 1.2) / 3, h + 0.65, s / 2 - 0.5, 0.95, 1.3, 1.0, { bevel: 0.04 }); }, q); }, true, 'concrete');
      });
    }
    // The keep in the north-west part of the court, a gate tower to the south
    k.at(-20, 0, -14, () => { k.tex('rock_wall_08', { scale: 2.2, variation: 0.5 }, sh); k.box(0, 9, 0, 14, 18, 12, {}); k.detail(320, () => { for (const [a, b, d] of [[-7, 7, 6], [-7, 7, -6]] as const) for (let j = 0; j < 8; j++) k.box(lerp(a, b, (j + 0.5) / 8), 18.65, d, 0.95, 1.3, 1, {}); }, true, 'concrete'); });
    // Paved paths and a terrace parapet along the south side, from where one looks over Alfama to the river
    marble(k, 'paving', [0.72, 0.68, 0.6]).box(0, 0.05, 18, 70, 0.1, 6, { skip: '-y' });
    k.opening(-6, 6, 34, 6, 5, 0);
    void rect;
  },
}));

// ───────── Miradouro de Santa Luzia

const luzia = prefab({
  id: 'lx_luzia', en: 'Santa Luzia viewpoint', tr: 'Santa Luzia seyir terası', cat: 'structure', tags: ['lisbon'], tex: [...TEX, 'square_tiled_wall'],
  build(k) {
    // Terrace 26 x 16 m over the roofs, front +Z towards the river: a pergola on white columns, azulejo panels on the wall behind
    k.solid = 'concrete';
    marble(k, 'paving', [0.86, 0.84, 0.78]).box(0, -0.3, 0, 26, 0.6, 16, { skip: '-y' });
    marble(k, 'plain', LIOZ); k.box(0, 0.5, 8, 26, 1.0, 0.4, {}); for (const e of [-1, 1]) k.box(e * 13, 0.5, 0, 0.4, 1.0, 16, {});
    for (let i = 0; i < 8; i++) for (const z of [-2, 4]) column(k, -10.5 + i * 3, 0, z, 3.4, 0.36, { shade: LIOZ, far: 40, cap: 0.3, base: true });
    k.matte('#5a3a24'); for (const z of [-2, 4]) k.box(0, 3.55, z, 23, 0.3, 0.3, {}); for (let i = 0; i < 16; i++) k.box(-11 + i * 1.47, 3.85, 1, 0.16, 0.22, 8.4, {});
    // Bougainvillea over the beams
    k.hit(null, () => { k.matte('#b4256a'); for (let i = 0; i < 26; i++) { const x = -11 + (i * 7.3) % 22, z = -2 + (i * 3.7) % 7; k.box(x, 4.0 + (i % 3) * 0.1, z, 1.4 + (i % 4) * 0.3, 0.35, 1.0, { bevel: 0.15 }); } k.matte('#3f6b2e'); for (let i = 0; i < 18; i++) { const x = -10.5 + (i * 5.1) % 21, z = -1.5 + (i * 2.9) % 6; k.box(x, 3.9, z, 1.6, 0.3, 1.3, { bevel: 0.12 }); } });
    // Back wall with tile panels
    k.tex('square_tiled_wall', { scale: 1.2, roughness: 0.3 }, [0.55, 0.68, 0.92]); k.box(0, 1.6, -7.8, 22, 3.2, 0.3, {});
    marble(k, 'plain', LIOZ); k.box(0, 3.3, -7.8, 22.6, 0.3, 0.5, {});
    marble(k, 'plain', LIOZ); for (const x of [-6, 0, 6]) k.box(x, 0.45, 2, 2.2, 0.45, 0.6, {});
  },
});

export const HILL_PREFABS = [lift, carmo, se, castle, luzia];
