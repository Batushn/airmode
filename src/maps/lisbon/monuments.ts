// The square's three monuments in limestone and bronze: the Arco da Rua Augusta, King José I on his horse and the Cais das Colunas.
// Measurements and sources are in plan.ts. The arch stands with its square side looking along +Z, the passage runs to z = -22.
import { prefab } from '../../world/prefabs/industrial/define';
import { archRect, lerp, rect, type Kit, type P2, type P3 } from '../../world/prefabs/industrial/kit';
import { column, entablature, loft, marble, only, pedestal, statue, TEX, thrifty, type Rect } from '../ephesus/stone';

/** Lioz, the cream limestone of Lisbon, a little warmer than the marble of Ephesus. */
export const LIOZ: P3 = [0.96, 0.92, 0.84], LIOZ_DARK: P3 = [0.86, 0.82, 0.74];
const BRONZE = '#3f5a4c';

// ───────── Arco da Rua Augusta

const SPAN = 11, SPRING = 13, CROWN = SPRING + SPAN / 2, DEPTH = 22, HALF = 15.6, ATTIC = 11.2, ENT = 13.4, E = 2.2, TOP = 28.4, DECK = 30.8;
/** A figure lying on its side, propped on one elbow: the rivers Tagus and Douro. e = 1 looks to +x. */
function reclining(k: Kit, x: number, y: number, z: number, yaw: number, s = 1): void {
  const e = 1;
  k.at(x, y, z, () => {
    marble(k, 'plain', [0.95, 0.93, 0.88]);
    const ball = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, n = 10): void => { k.grid(n, 7, (u, v) => { const a = -u * Math.PI * 2, b = (v - 0.5) * Math.PI; return [(cx + Math.cos(a) * Math.cos(b) * rx) * s * e, (cy + Math.sin(b) * ry) * s, (cz + Math.sin(a) * Math.cos(b) * rz) * s]; }); };
    // Drapery over the legs, torso raised, head, the arm on an urn
    ball(-0.2, 0.45, 0, 1.6, 0.45, 0.55, 14); ball(0.9, 0.95, 0, 0.55, 0.8, 0.45); ball(1.05, 1.85, 0.02, 0.24, 0.3, 0.26); ball(1.2, 2.1, 0, 0.3, 0.16, 0.3, 8);
    ball(1.55, 0.75, 0.25, 0.42, 0.42, 0.42); k.tube([[e * 1.25 * s, 1.5 * s, 0.25 * s], [e * 1.5 * s, 1.1 * s, 0.3 * s]], 0.12 * s, 6);
    ball(-1.6, 0.35, 0.15, 0.35, 0.3, 0.3);
  }, yaw);
}
/** Glory: standing, the arms spread out over the two seated figures, a laurel crown in each hand. */
function glory(k: Kit, x: number, y: number, z: number, h: number): void {
  statue(k, x, y, z, h, 0, { shade: [0.97, 0.95, 0.9], seed: 4, far: 60 });
  const s = h / 1.8;
  k.at(x, y, z, () => {
    marble(k, 'plain', [0.97, 0.95, 0.9]);
    for (const e of [-1, 1]) {
      const sh: P3 = [e * 0.2 * s, 1.36 * s, 0], hand: P3 = [e * 0.84 * s, 1.18 * s, 0.2 * s];
      k.tube([sh, [e * 0.52 * s, 1.32 * s, 0.1 * s], hand], 0.06 * s, 7);
      // The crown: a thick ring of laurel leaves held at its rim, tipped towards the square so that it reads from below
      const R = 0.16 * s, q = 0.05 * s;
      k.at(hand[0] + e * R * 0.85, hand[1] - 0.04 * s, hand[2] + 0.04 * s, () => k.grid(28, 6, (u, v) => {
        const a = -u * Math.PI * 2, b = v * Math.PI * 2, t = q * (1 + 0.5 * Math.max(0, Math.sin(u * Math.PI * 36 + v * 9)) + 0.25 * Math.sin(u * Math.PI * 12)), rr = R + Math.cos(b) * t;
        return [Math.cos(a) * rr, Math.sin(b) * t * 0.8, Math.sin(a) * rr];
      }), 0, 35, e * 15);
    }
  });
}
/** Seated figure: Valour with a helmet, Genius bare headed. */
function seated(k: Kit, x: number, y: number, z: number, h: number, e: 1 | -1, helmet: boolean): void {
  const s = h / 1.8;
  k.at(x, y, z, () => {
    marble(k, 'plain', [0.95, 0.93, 0.88]);
    k.box(0, 0.25 * s, 0, 0.9 * s, 0.5 * s, 0.8 * s, { bevel: 0.03 });
    k.grid(16, 8, (u, v) => { const a = -u * Math.PI * 2, yy = 0.5 + v * 0.85, rx = 0.26 - 0.06 * v, rz = 0.2; return [Math.cos(a) * rx * s - e * 0.05 * v * s, yy * s, Math.sin(a) * rz * s]; });
    // Thighs forward and the lower legs down over the step
    for (const q of [-1, 1]) { k.tube([[q * 0.13 * s, 0.6 * s, 0], [q * 0.16 * s, 0.62 * s, 0.5 * s], [q * 0.16 * s, 0.1 * s, 0.6 * s]], 0.1 * s, 7); }
    k.grid(10, 6, (u, v) => { const a = -u * Math.PI * 2, b = (v - 0.5) * Math.PI; return [Math.cos(a) * Math.cos(b) * 0.11 * s, (1.5 + Math.sin(b) * 0.14) * s, Math.sin(a) * Math.cos(b) * 0.12 * s]; });
    if (helmet) { k.cyl([0, 1.58 * s, 0], [0, 1.72 * s, 0], 0.13 * s, 0.08 * s, 8); k.box(0, 1.8 * s, -0.02 * s, 0.05 * s, 0.25 * s, 0.4 * s, {}); }
    k.tube([[e * -0.22 * s, 1.32 * s, 0], [e * -0.4 * s, 1.0 * s, 0.25 * s], [e * -0.45 * s, 0.75 * s, 0.4 * s]], 0.055 * s, 6);
    k.tube([[e * 0.22 * s, 1.32 * s, 0], [e * 0.45 * s, 1.2 * s, 0.05 * s], [e * 0.5 * s, 0.6 * s, 0.1 * s]], 0.055 * s, 6);
  });
}
/** The arms of Portugal under a crown between palms and flags, a relief in the attic. */
function arms(k: Kit, y: number, z: number): void {
  k.at(0, y, z, () => {
    marble(k, 'plain', [0.94, 0.9, 0.82]);
    const shield: P2[] = []; for (let i = 0; i <= 12; i++) { const t = i / 12, a = Math.PI * t; shield.push([-Math.cos(a) * 1.5, -Math.sin(a) * 1.2]); } shield.push([1.5, 1.9], [-1.5, 1.9]);
    k.poly(shield, [], 0.4, { z: 0.2, bevel: 0.06 });
    k.poly(rect(-1.15, -0.6, 1.15, 1.6), [], 0.2, { z: 0.45, bevel: 0.03 });
    for (const [px, py] of [[0, 0.5], [0, 1.15], [0, -0.15], [-0.6, 0.5], [0.6, 0.5]] as const) k.box(px, py, 0.6, 0.32, 0.42, 0.12, { bevel: 0.03 });
    // Crown
    k.cyl([0, 2.0, 0.2], [0, 2.6, 0.2], 1.1, 1.25, 12, { caps: true }); for (let i = 0; i < 5; i++) { const a = (i / 4 - 0.5) * 2.2; k.cyl([Math.sin(a) * 1.1, 2.6, 0.2 + Math.cos(a) * 0.4], [Math.sin(a) * 0.5, 3.4, 0.2], 0.1, 0.08, 5); } k.grid(8, 5, (u, v) => { const a = -u * Math.PI * 2, b = v * Math.PI / 2; return [Math.cos(a) * Math.cos(b) * 0.35, 3.4 + Math.sin(b) * 0.35, 0.2 + Math.sin(a) * Math.cos(b) * 0.35]; });
    // Wings of acanthus and flags to both sides
    for (const e of [-1, 1]) for (let i = 0; i < 7; i++) { const a = (-0.2 + i * 0.22) * e, l = 2.6 - i * 0.15; k.at(e * 1.6, 0.6, 0.2, () => k.poly([[0, -0.18], [l, -0.05], [l + 0.25, 0], [l, 0.08], [0, 0.18]], [], 0.22, { bevel: 0.05 }), 0, 0, (e > 0 ? 0 : 180) + (a * 180) / Math.PI * (e > 0 ? 1 : -1) + (e > 0 ? 20 : -20)); }
    for (const e of [-1, 1]) k.at(e * 3.4, -1.8, 0.15, () => { k.grid(6, 6, (u, v) => [e * (u * 1.4), v * 3.2 + Math.sin(u * 5 + v * 3) * 0.12, 0.1 + 0.15 * Math.sin(u * 6)], { back: true }); });
  });
}
const arch = thrifty(prefab({
  id: 'lx_arch', en: 'Rua Augusta Arch', tr: 'Rua Augusta Takı', cat: 'structure', tags: ['lisbon', 'landmark', 'gap'], tex: TEX,
  build(k) {
    k.solid = 'concrete';
    const pierX = SPAN / 2, ring = (y0: number, z0: number, z1: number, r0: number, r1: number, n: number): void => { for (let i = 0; i < n; i++) { const a = Math.PI * (i / n), b = Math.PI * ((i + 1) / n), p = (r: number, t: number): P2 => [Math.cos(t) * r, y0 + Math.sin(t) * r]; k.poly([p(r0, a), p(r1, a), p(r1, b), p(r0, b)], [], z1 - z0, { z: (z0 + z1) / 2, align: true, bevel: 0.02 }); } };
    // Body: the piers with the passage, ashlar, then the attic
    const body = archRect(-pierX, 0, pierX, SPRING, SPAN / 2, 14);
    marble(k, 'ashlar', LIOZ);
    k.hit(null, () => {
      // The passage is a notch in the outline: a hole touching the edge does not triangulate
      const outline: P2[] = [[-HALF + 0.4, 0], [-pierX, 0], ...body.slice(2).reverse(), [pierX, 0], [HALF - 0.4, 0], [HALF - 0.4, ENT + E], [ATTIC, ENT + E], [ATTIC, TOP], [-ATTIC, TOP], [-ATTIC, ENT + E], [-HALF + 0.4, ENT + E]];
      for (const [z, back] of [[0, false], [-DEPTH, true]] as const) k.at(0, 0, z, () => k.poly(outline, [], 0.01, { front: !back, back, side: false }));
      for (const e of [-1, 1]) k.box(e * (HALF - 0.4), (ENT + E) / 2, -DEPTH / 2, 0.02, ENT + E, DEPTH, { skip: e > 0 ? '-x' : '+x' });
    });
    for (const e of [-1, 1]) k.cbox(e * (pierX + (HALF - pierX) / 2), (ENT + E) / 2, -DEPTH / 2, HALF - pierX, ENT + E, DEPTH);
    // Soffit of the passage: a barrel vault in coffers
    marble(k, 'plain', [0.86, 0.83, 0.77]);
    k.grid(14, 9, (u, v) => { const a = Math.PI * u, r = SPAN / 2; return [Math.cos(a) * r, SPRING + Math.sin(a) * r, -v * DEPTH]; }, { back: false });
    k.hit(null, () => {
      k.detail(70, () => { for (let i = 1; i < 7; i++) for (let j = 0; j < 8; j++) { const a = Math.PI * (i / 7), r = SPAN / 2 - 0.08, zc = -(j + 0.5) * (DEPTH / 8); k.at(Math.cos(a) * r, SPRING + Math.sin(a) * r, zc, () => k.box(0, 0, 0, 0.16, 1.5, 2.4, {}), 0, 0, (a * 180) / Math.PI); }});
    });
    for (const e of [-1, 1]) { k.box(e * (pierX - 0.01), SPRING / 2, -DEPTH / 2, 0.02, SPRING, DEPTH, { skip: e > 0 ? '+x' : '-x' }); }
    k.cbox(0, CROWN + 1.6, -DEPTH / 2, SPAN + 0.4, 3.2, DEPTH);
    // Impost mouldings and the archivolt on both faces
    for (const z of [0, -DEPTH]) {
      const f = z ? -1 : 1;
      k.hit(null, () => {
        marble(k, 'plain', LIOZ);
        for (const e of [-1, 1]) k.box(e * (pierX + 0.5), SPRING - 0.3, z + f * 0.12, 1.4, 0.6, 0.3, { bevel: 0.04 });
        ring(SPRING, z + (f > 0 ? 0 : -0.5), z + (f > 0 ? 0.5 : 0), SPAN / 2, SPAN / 2 + 1.1, 15);
        k.box(0, CROWN + 0.75, z + f * 0.5, 1.2, 1.7, 0.6, { bevel: 0.05 });
      });
    }
    // Six Corinthian columns on pedestals, three a side, their entablature breaks forward over them
    const cols = [7.15, 10.5, 14.2];
    for (const e of [-1, 1]) {
      for (const c of cols) column(k, e * c, 0, 1.05, ENT, 1.12, { pedestal: 2.6, shade: LIOZ, far: 70, flutes: false });
      const r: Rect = e > 0 ? [pierX + 0.4, -DEPTH + 0.3, HALF, -0.1] : [-HALF, -DEPTH + 0.3, -pierX - 0.4, -0.1];
      entablature(k, r, ENT, E, { shade: LIOZ, sides: e > 0 ? '+x-z+z' : '-x-z+z', far: 70 });
      for (const c of cols) entablature(k, [e * c - 0.85, -0.1, e * c + 0.85, 1.9], ENT, E, { shade: LIOZ, sides: '+z+x-x', far: 70, dentils: false });
      // Statues over the inner columns, the rivers at the ends on scrolls
      for (const [i, c] of [cols[0]!, cols[1]!].entries()) { pedestal(k, e * c, ENT + E, 1.05, 1.5, 1.3, 1.5, LIOZ); statue(k, e * c, ENT + E + 1.3, 1.05, 4.1, 0, { shade: [0.95, 0.93, 0.89], seed: 2 + i * 3 + (e > 0 ? 1 : 0), far: 60, fine: 0.7 }); }
      k.at(e * 14.2, ENT + E, 0.6, () => { marble(k, 'plain', LIOZ); k.lathe([[0.9, 0], [0.95, 0.3], [0.6, 0.55], [0.75, 0.9], [0.4, 1.15], [0, 1.2]], 10); });
      reclining(k, e * 13.4, ENT + E + 0.95, 0.2, e > 0 ? 180 : 0, 1.15);
      // Pilasters behind the columns
      k.hit(null, () => { marble(k, 'plain', LIOZ_DARK); for (const c of cols) k.box(e * c, 2.6 + (ENT - 2.6) / 2, 0.07, 1.3, ENT - 2.6, 0.14, { skip: '-z' }); });
    }
    // Attic over the piers and the arch: framed panel with the arms, the top cornice, the band with the inscription
    const at: Rect = [-ATTIC, -DEPTH, ATTIC, 0];
    k.hit(null, () => {
      marble(k, 'ashlar', LIOZ); loft(k, at, ENT + E, [[0, 0], [0, TOP - ENT - E]], { top: false, sides: '+x-x' });
      marble(k, 'plain', LIOZ_DARK);
      // Frame of the panel and its plinth; the panel itself is a step back
      k.box(0, ENT + E + 0.3, at[3] + 0.15, ATTIC * 2 + 0.4, 0.6, 0.3, {});
      for (const e of [-1, 1]) { k.box(e * 6.2, (ENT + E + TOP) / 2 + 0.3, at[3] + 0.12, 0.5, TOP - ENT - E - 1.4, 0.24, {}); k.box(e * 9.4, (ENT + E + TOP) / 2 + 0.3, at[3] + 0.12, 1.1, TOP - ENT - E - 1.4, 0.24, {}); }
      k.box(0, TOP - 0.9, at[3] + 0.12, 12.8, 0.4, 0.24, {});
    });
    k.cbox(0, (ENT + E + TOP) / 2, -DEPTH / 2, ATTIC * 2, TOP - ENT - E, DEPTH - 1);
    arms(k, CROWN + 3.6, at[3] + 0.1);
    entablature(k, at, TOP, 1.4, { shade: LIOZ, far: 80 });
    k.hit(null, () => {
      marble(k, 'letters', LIOZ); loft(k, [-ATTIC + 0.5, -DEPTH + 1.1, ATTIC - 0.5, -0.9], TOP + 1.4, [[0, 0], [0, 1.0]], { top: false });
      marble(k, 'plain', LIOZ); loft(k, [-ATTIC + 0.5, -DEPTH + 1.1, ATTIC - 0.5, -0.9], TOP + 2.4, [[0, 0], [0.2, 0.15], [0.2, 0.4]], { top: true });
    });
    k.cbox(0, (TOP + DECK) / 2, -DEPTH / 2, ATTIC * 2 - 1, DECK - TOP, DEPTH - 2);
    // The terrace with its parapet, the group of Calmels on a stepped throne at the front
    const deck = DECK, px = ATTIC - 0.8;
    k.hit(null, () => { marble(k, 'paving', [0.86, 0.84, 0.8]); k.box(0, deck - 0.1, -DEPTH / 2, px * 2, 0.2, DEPTH - 2.6, { skip: '-y' }); });
    marble(k, 'plain', LIOZ);
    k.detail(90, () => {
      for (const [a, b] of [[[-px, -1.4], [px, -1.4]], [[px, -1.4], [px, -DEPTH + 1.4]], [[px, -DEPTH + 1.4], [-px, -DEPTH + 1.4]], [[-px, -DEPTH + 1.4], [-px, -1.4]]] as [P2, P2][]) {
        k.box((a[0] + b[0]) / 2, deck + 1.0, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) + 0.3, 0.16, Math.abs(b[1] - a[1]) + 0.3, {});
      }
    }, true, 'concrete');
    // Balusters in place, one row of turned stone per side
    k.hit(null, () => k.detail(50, () => {
      for (const [a, b] of [[[-px, -1.4], [px, -1.4]], [[px, -1.4], [px, -DEPTH + 1.4]], [[px, -DEPTH + 1.4], [-px, -DEPTH + 1.4]], [[-px, -DEPTH + 1.4], [-px, -1.4]]] as [P2, P2][]) {
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(L / 0.38); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; k.at(lerp(a[0], b[0], t), deck, lerp(a[1], b[1], t), () => k.lathe([[0.06, 0], [0.1, 0.18], [0.05, 0.45], [0.08, 0.72], [0.06, 0.92]], 4)); }
      }
    }));
    only(k, 70, 1e5, () => { marble(k, 'plain', LIOZ); k.box(0, deck + 0.5, -1.4, px * 2, 1.0, 0.2, {}); k.box(0, deck + 0.5, -DEPTH + 1.4, px * 2, 1.0, 0.2, {}); for (const e of [-1, 1]) k.box(e * px, deck + 0.5, -DEPTH / 2, 0.2, 1.0, DEPTH - 2.8, {}); });
    for (const [a, b] of [[[-px, -1.4], [px, -1.4]], [[px, -1.4], [px, -DEPTH + 1.4]], [[px, -DEPTH + 1.4], [-px, -DEPTH + 1.4]], [[-px, -DEPTH + 1.4], [-px, -1.4]]] as [P2, P2][]) k.cbox((a[0] + b[0]) / 2, deck + 0.55, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) + 0.2, 1.1, Math.abs(b[1] - a[1]) + 0.2);
    // Throne in steps, the inscription block, Glory crowning Valour and Genius
    marble(k, 'plain', LIOZ);
    k.box(0, deck + 0.4, -3.2, 10.5, 0.8, 5.2, { bevel: 0.04 }); k.box(0, deck + 1.1, -3.2, 8.4, 0.6, 4.4, { bevel: 0.04 });
    marble(k, 'letters', LIOZ); k.box(0, deck + 2.3, -3.2, 4.2, 1.8, 2.8, { bevel: 0.03 }); marble(k, 'plain', LIOZ); k.box(0, deck + 3.3, -3.2, 4.6, 0.3, 3.1, { bevel: 0.03 });
    glory(k, 0, deck + 3.45, -3.0, 7);
    seated(k, -3.0, deck + 1.4, -2.6, 4.6, 1, true); seated(k, 3.0, deck + 1.4, -2.6, 4.6, -1, false);
    // The clock on the side of Rua Augusta
    k.at(0, CROWN + 3.8, -DEPTH - 0.25, () => {
      k.hit(null, () => {
        marble(k, 'plain', LIOZ); k.lathe([[1.7, 0], [1.9, 0.15], [1.9, 0.35], [1.5, 0.45]], 24);
        k.matte('#f1ece0').cyl([0, 0.36, 0], [0, 0.42, 0], 1.5, 1.5, 24, { capB: true });
        k.matte('#1b1b1b'); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.box(Math.sin(a) * 1.3, 0.44, Math.cos(a) * 1.3, 0.08, 0.02, 0.24, {}); }
        k.box(0.25, 0.46, -0.35, 0.08, 0.02, 0.9, {}); k.box(-0.4, 0.47, -0.1, 0.06, 0.02, 1.2, {});
      });
    }, 0, -90);
    k.opening(0, CROWN / 2 + 0.2, 0.6, SPAN - 1, CROWN - 1.6, 0);
  },
}));

// ───────── King José I

/** Horse and rider in bronze, walking south (+Z), hooves on y = 0 of the plinth. */
function rider(k: Kit): void {
  const ell = (c: P3, r: P3, n = 14, m = 9, rot = 0): void => void k.at(c[0], c[1], c[2], () => void k.grid(n, m, (u, v) => { const a = -u * Math.PI * 2, b = (v - 0.5) * Math.PI; return [Math.cos(a) * Math.cos(b) * r[0], Math.sin(b) * r[1], Math.sin(a) * Math.cos(b) * r[2]]; }), 0, rot);
  k.steel(BRONZE, 0.05);
  // Barrel, chest, haunches
  ell([0, 3.05, 0.1], [0.78, 0.82, 1.75], 18, 11); ell([0, 3.05, 1.45], [0.72, 0.85, 0.7]); ell([0, 3.25, -1.3], [0.74, 0.85, 0.8]);
  // Neck arched up and the head lowered a little
  k.tube([[0, 3.5, 1.6], [0, 4.4, 2.15], [0, 4.85, 2.35]], 0.38, 12); ell([0, 4.75, 2.65], [0.24, 0.3, 0.55], 12, 8, -35); k.tube([[0, 5.05, 2.25], [0, 5.45, 2.2]], 0.07, 5);
  // Mane
  k.box(0, 4.55, 1.95, 0.12, 0.9, 0.9, { bevel: 0.05 });
  // Legs: the right foreleg raised over the snakes
  const leg = (x: number, z: number, up: boolean, raised: boolean): void => {
    const top: P3 = [x, up ? 2.7 : 2.6, z], knee: P3 = raised ? [x, 2.25, z + 0.55] : [x, 1.35, z + (up ? 0.05 : -0.1)], hoof: P3 = raised ? [x, 1.6, z + 0.35] : [x, 0.08, z + (up ? 0.1 : -0.15)];
    k.tube([top, knee, hoof], 0.16, 9); ell([hoof[0], hoof[1] + 0.06, hoof[2] + 0.04], [0.15, 0.1, 0.17], 8, 5);
  };
  leg(-0.38, 1.45, true, false); leg(0.38, 1.45, true, true); leg(-0.38, -1.35, false, false); leg(0.38, -1.25, false, false);
  k.tube([[0, 3.6, -1.95], [0, 3.1, -2.35], [0, 1.9, -2.4]], 0.2, 8);
  // Rider: saddle cloth, thighs, torso in armour, cape, the plumed helmet, the baton in the right hand
  k.box(0, 3.85, -0.1, 1.75, 0.18, 1.5, { bevel: 0.06 });
  for (const e of [-1, 1]) k.tube([[e * 0.32, 4.1, -0.15], [e * 0.72, 3.65, 0.35], [e * 0.72, 2.75, 0.3]], 0.17, 8);
  ell([0, 4.75, -0.1], [0.42, 0.75, 0.32], 14, 9);
  k.grid(10, 6, (u, v) => { const a = (u - 0.5) * 2.6; return [Math.sin(a) * (0.5 + v * 0.35), 5.3 - v * 1.5, -0.2 - Math.cos(a) * (0.35 + v * 0.55) - v * 0.2]; });
  ell([0, 5.75, -0.05], [0.2, 0.25, 0.22], 10, 7); k.cyl([0, 5.85, -0.05], [0, 6.1, -0.05], 0.22, 0.2, 10, { caps: true });
  for (let i = 0; i < 5; i++) k.tube([[0, 6.08, -0.05], [(i - 2) * 0.12, 6.6, -0.25 - i * 0.04], [(i - 2) * 0.2, 6.85, -0.55]], 0.06, 5);
  k.tube([[0.4, 5.15, 0], [0.62, 4.7, 0.35], [0.7, 4.9, 0.8]], 0.1, 7); k.cyl([0.7, 4.7, 0.7], [0.72, 5.35, 1.05], 0.045, 0.04, 6);
  k.tube([[-0.4, 5.15, 0], [-0.5, 4.6, 0.3], [-0.2, 4.35, 0.55]], 0.1, 7);
  // Snakes under the raised hoof
  for (let i = 0; i < 3; i++) k.tube(Array.from({ length: 7 }, (_, j): P3 => [-0.6 + j * 0.25, 0.12 + 0.05 * Math.sin(j + i), 1.1 + i * 0.3 + 0.18 * Math.sin(j * 1.7 + i)]), 0.07, 6);
}
const king = thrifty(prefab({
  id: 'lx_king', en: 'Statue of King José I', tr: 'Kral I. José heykeli', cat: 'structure', tags: ['lisbon', 'landmark'], tex: TEX,
  build(k) {
    k.solid = 'concrete';
    // Platform of three steps, pedestal with its side groups, die with arms and medallion on the south face
    marble(k, 'paving', LIOZ_DARK); for (let i = 0; i < 3; i++) k.box(0, 0.2 + i * 0.4, 0, 19 - i * 1.6, 0.4, 15 - i * 1.6, { bevel: 0.03, skip: '-y' });
    const y0 = 1.2;
    pedestal(k, 0, y0, 0, 8.6, 1.4, 11.6, LIOZ);
    marble(k, 'ashlar', LIOZ); k.box(0, y0 + 1.4 + 2.0, 0, 6.6, 4.0, 9.4, { bevel: 0.08 });
    marble(k, 'plain', LIOZ); loft(k, [-3.3, -4.7, 3.3, 4.7], y0 + 5.4, [[0, 0], [0.3, 0.25], [0.3, 0.45], [0.1, 0.6]], {});
    pedestal(k, 0, y0 + 6.0, 0, 5.4, 2.2, 7.6, LIOZ);
    // Arms and the medallion of Pombal
    k.hit(null, () => { marble(k, 'plain', [0.95, 0.92, 0.85]); k.at(0, y0 + 3.6, 4.72, () => { k.poly([[-1, 1.2], [1, 1.2], [1, -0.2], [0, -1.2], [-1, -0.2]], [], 0.2, { bevel: 0.04 }); }); });
    k.steel(BRONZE, 0.05).at(0, y0 + 6.9, 3.85, () => { k.cyl([0, 0, 0], [0, 0, 0.15], 0.7, 0.7, 16, { caps: true }); }, 0, 0, 0);
    // Groups on the east and west sides: a horse trampling enemies, a figure holding the reins
    for (const e of [-1, 1]) k.at(e * 4.9, y0 + 1.4, 0, () => {
      k.steel(BRONZE, 0.05);
      k.grid(14, 8, (u, v) => { const a = -u * Math.PI * 2, b = (v - 0.5) * Math.PI; return [Math.cos(a) * Math.cos(b) * 0.7, 1.8 + Math.sin(b) * 0.65, Math.sin(a) * Math.cos(b) * 1.6]; });
      k.tube([[0, 2.0, 1.4], [e * 0.2, 2.9, 1.9]], 0.32, 9); k.tube([[e * 0.2, 2.9, 1.9], [e * 0.3, 2.8, 2.4]], 0.2, 7);
      for (const [lz, up] of [[1.0, 1], [-1.0, 0], [0.9, 0], [-0.9, 1]] as const) k.tube([[0, 1.4, lz], [e * 0.1, up ? 1.1 : 0.7, lz + 0.3], [0, 0.05, lz + 0.2]], 0.13, 6);
      statue(k, e * 0.9, 0, -1.8, 2.6, e * -40, { seed: 7, far: 40 }); k.steel(BRONZE, 0.05).box(e * 0.3, 0.3, 0.6, 1.4, 0.5, 1.0, { bevel: 0.1 });
    }, e > 0 ? 0 : 180);
    // Horse and king
    k.at(0, y0 + 8.2, 0, () => rider(k));
    k.cbox(0, y0 + 8.2 + 3.2, 0, 1.6, 6.4, 5.2);
  },
}));

// ───────── Cais das Colunas

const cais = thrifty(prefab({
  id: 'lx_cais', en: 'Cais das Colunas', tr: 'Cais das Colunas (Sütunlu iskele)', cat: 'structure', tags: ['lisbon', 'landmark', 'water'], tex: TEX,
  params: [],
  build(k) {
    k.solid = 'concrete';
    // Marble steps from the quay into the river, front +Z, top step at y = 0 (the quay), water at -2.6
    const W = 34, n = 16, rise = 0.22, run = 0.62;
    for (let i = 0; i < n; i++) { const y = -i * rise, z = i * run; marble(k, i > 11 ? 'plain' : 'paving', i > 11 ? [0.66, 0.68, 0.64] : [0.9, 0.88, 0.82]).box(0, y - 0.6, z + run / 2, W - i * 0.6, 1.2, run, { bevel: 0.03, skip: '-y' }); }
    // Low walls at both sides of the flight
    for (const e of [-1, 1]) { marble(k, 'ashlar', LIOZ_DARK); k.box(e * (W / 2 + 0.6), -1.6, n * run / 2, 1.2, 4.0, n * run + 0.6, { bevel: 0.04 }); }
    // The two columns stand on the last landing, a ball on each
    for (const e of [-1, 1]) {
      const x = e * 8.2, z = n * run - 1.3, y = -n * rise;
      marble(k, 'plain', LIOZ); k.box(x, y + 0.7, z, 1.9, 1.4, 1.9, { bevel: 0.06 });
      column(k, x, y + 1.4, z, 6.2, 0.9, { shade: LIOZ, far: 60, cap: 0.75 });
      marble(k, 'plain', LIOZ); k.box(x, y + 7.75, z, 1.25, 0.3, 1.25, { bevel: 0.03 });
      k.at(x, y + 7.9, z, () => k.lathe([[0.3, 0], [0.18, 0.15], [0.5, 0.6], [0.5, 0.85], [0.2, 1.25], [0, 1.3]], 14));
    }
  },
}));

// ───────── Quay walls

const quay = prefab({
  id: 'lx_quay', en: 'Stone quay', tr: 'Taş rıhtım', cat: 'structure', tags: ['lisbon', 'water'], tex: TEX,
  params: [],
  build(k) {
    // 60 m of wall from the river bed to the quay, front +Z, top at y = 0
    k.solid = 'concrete';
    marble(k, 'ashlar', [0.8, 0.79, 0.74]); k.box(0, -4.5, -1.5, 60, 9, 3, { skip: '-y-z' });
    marble(k, 'plain', [0.9, 0.88, 0.82]); k.box(0, -0.15, 0.05, 60, 0.3, 0.7, { bevel: 0.04 });
    k.detail(120, () => { k.steel('#2a2c2c', 0.4); for (let i = 0; i < 5; i++) { k.cyl([-24 + i * 12, 0, -0.2], [-24 + i * 12, 0.55, -0.2], 0.16, 0.13, 8, { capB: true }); } }, true, 'metal');
    // Green weed below the waterline
    k.hit(null, () => { k.matte('#3c4a36'); k.quad([-30, -2.4, 0.01], [30, -2.4, 0.01], [30, -1.6, 0.01], [-30, -1.6, 0.01]); });
  },
});

export const MONUMENT_PREFABS = [arch, king, cais, quay];
