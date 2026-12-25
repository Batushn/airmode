// Construction and yard machines. All of them stand on y = 0 and look along -z.
import { clamp, DEG, type Kit, type P2, type P3 } from './kit';
import { bool, color, num, prefab, seed, wear } from './define';
import { bent, grit, pine, railing, TEX, WARM } from './parts';
import { cylinder, lamp, track, wheel, windscreen } from './vehicle';

const DARK = '#2b2e31';
const beacon = (k: Kit, x: number, y: number, z: number): void => { k.hit(null, () => { k.matte('#1a1b1d').cyl([x, y, z], [x, y + 0.04, z], 0.08, 0.08, 10, { caps: true }); k.use(k.s.lamp('#ff8a14', 5)).cyl([x, y + 0.04, z], [x, y + 0.18, z], 0.065, 0.055, 10, { capB: true }); }); };
/** Bucket: side profile in the YZ plane swept along x, with cutting edge and teeth. Opening towards -z when curl = 0. */
function bucket(k: Kit, w: number, s: number, css: string, we: number, teeth: number): void {
  const pr: P2[] = [[0.1, 0.05], [-0.12, -0.34], [-0.1, -0.62], [0.1, -0.86], [0.42, -0.95], [0.8, -0.93]].map(([a, b]): P2 => [a * s, b * s]);
  k.at(0, 0, 0, () => {
    for (let i = 0; i < pr.length - 1; i++) k.steel(i > 2 ? '#6d6660' : css, i > 2 ? we + 0.35 : we).beam([0, pr[i][1], -pr[i][0]], [0, pr[i + 1][1], -pr[i + 1][0]], w, 0.03 * s, { up: [0, pr[i + 1][0] - pr[i][0], pr[i + 1][1] - pr[i][1]] });
    const side = [...pr, [0.62 * s, -0.42 * s] as P2, [0.42 * s, 0.05 * s] as P2];
    for (const x of [-1, 1]) k.at(x * w / 2, 0, 0, () => k.steel(css, we + 0.1).poly(side, [], 0.03), 90);
    k.steel('#7a746c', 0.35); for (let i = 0; i < teeth; i++) k.at(-w / 2 + (i + 0.5) * w / teeth, pr[5][1], -pr[5][0], () => k.box(0, 0.01, -0.09 * s, w / teeth * 0.42, 0.06 * s, 0.26 * s, { bevel: 0.015 }), 0, -4);
  });
}
/** Tapered box beam, side profile in the YZ plane (x of the profile runs forward = -z), given thickness. */
const web = (k: Kit, pts: P2[], t: number): void => { k.at(0, 0, 0, () => k.poly(pts, [], t, { bevel: 0.02 }), 90); };

const excavator = prefab({
  id: 'excavator', en: 'Excavator', tr: 'Ekskavatör', cat: 'vehicle', tags: ['construction', 'quarry'],
  params: [num('swing', 'Swing (deg)', 'Kule dönüşü (derece)', 20, -180, 180, 5), num('boom', 'Boom (deg)', 'Bom (derece)', 42, 10, 65), num('stick', 'Stick (deg)', 'Kol (derece)', 95, 45, 140), num('curl', 'Bucket (deg)', 'Kova (derece)', 40, -30, 110), num('size', 'Size', 'Boyut', 1, 0.6, 2.2, 0.05), color('color', 'Colour', 'Renk', '#d0860a'), wear(0.25), seed(1)],
  build(k, p) {
    const css = p.s('color'), w = p.n('wear'), S = p.n('size');
    k.solid = 'metal';
    k.at(0, 0, 0, () => {
      for (const s of [-1, 1]) k.at(s * 1.25, 0, 0, () => track(k, 4.2, 0.95, 0.6));
      k.steel(DARK, 0.45).box(0, 0.62, 0, 1.9, 0.42, 1.9, { bevel: 0.05 }); k.cyl([0, 0.8, 0], [0, 1.08, 0], 0.72, 0.72, 20, { caps: true });
      k.at(0, 1.08, 0, () => {
        k.steel(DARK, w + 0.1).box(0, 0.09, 0.45, 2.75, 0.2, 4.1, { bevel: 0.04 });
        // Engine house, counterweight, tank side
        k.steel(css, w).box(0.35, 0.82, 1.4, 2.0, 1.25, 1.7, { bevel: 0.09 }); k.box(1.02, 0.7, -0.35, 0.72, 1.02, 1.75, { bevel: 0.06 }); k.box(-0.95, 0.55, 1.35, 0.8, 0.7, 1.6, { bevel: 0.06 });
        k.steel(DARK, w); k.lathe([[2.72, 0.2], [2.8, 0.3], [2.8, 1.25], [2.7, 1.42], [1.9, 1.42]], 14, { a0: Math.PI / 2 - 0.52, a1: Math.PI / 2 + 0.52, crease: 25 }); k.box(0, 0.78, 2.28, 2.7, 1.2, 0.36);
        k.steel('#4a4d4f', 0.5).cyl([0.95, 1.4, 1.2], [0.95, 2.0, 1.2], 0.07, 0.07, 10); k.cyl([0.95, 1.44, 1.2], [0.95, 1.8, 1.2], 0.12, 0.12, 10, { caps: true });
        k.at(-0.88, 0.18, -0.62, () => windscreen(k, 1.02, 1.82, 1.75, css, w * 0.7, { rake: 0.1 }));
        railing(k, [[0.75, 1.45, 0.6], [1.3, 1.45, 0.6], [1.3, 1.45, 2]], { h: 0.55, toe: false, css: DARK, wear: 0.3, r: 0.016 });
        k.detail(70, () => { k.at(1.39, 0, 0, () => { k.decal('vent', -1.5, 0.85, 1.1, 0.6); k.decal('hazard', 0.2, 0.42, 1.2, 0.18); }, 90); k.at(-1.36, 0, 0, () => k.decal('vent', 1.4, 0.55, 0.9, 0.42), -90); k.at(0, 0, 2.82, () => { k.decal('hazard', 0, 0.42, 2, 0.22); k.decal('n3', 0, 0.95, 0.5, 0.5, { tint: '#ffffff' }); }); });
        lamp(k, 1.1, 1.28, -1.24, 0.24, 0.12, WARM, 0); beacon(k, -0.9, 2.02, 0);
        // Boom, stick and bucket as a chain of frames; the angles are measured from the horizon
        const bA = p.n('boom'), sA = p.n('stick'), bl = 4.7, sl = 2.45, bx = 0.15;
        const B0: P2 = [0.85, 0.75], dir = (a: number): P2 => [Math.cos(a * DEG), Math.sin(a * DEG)], bd = dir(bA), sd = dir(bA - sA), B1: P2 = [B0[0] + bd[0] * bl, B0[1] + bd[1] * bl], S1: P2 = [B1[0] + sd[0] * sl, B1[1] + sd[1] * sl];
        const pt = (o: P2, d: P2, f: number, g: number): P3 => [bx, o[1] + d[1] * f + d[0] * g, -(o[0] + d[0] * f - d[1] * g)];
        k.at(bx, B0[1], -B0[0], () => { k.steel(css, w); web(k, [[-0.12, -0.2], [0.5, -0.26], [2.2, 0.42], [bl - 0.2, -0.1], [bl + 0.18, -0.14], [bl + 0.2, 0.14], [bl - 0.6, 0.34], [2.3, 0.98], [1.7, 0.98], [-0.1, 0.24]], 0.36); }, 0, bA);
        k.at(bx, B1[1], -B1[0], () => { k.steel(css, w); web(k, [[-0.75, 0.05], [-0.6, -0.16], [0.1, -0.24], [sl, -0.12], [sl + 0.1, 0.1], [0.4, 0.3], [-0.5, 0.34]], 0.27); }, 0, bA - sA);
        k.at(bx, S1[1], -S1[0], () => bucket(k, 1.15, 0.98, '#54504b', w + 0.3, 5), 0, bA - sA - p.n('curl') + 90);
        k.steel('#5a5d5f', 0.4); for (const q of [pt(B0, bd, 0, 0), pt(B1, sd, 0, 0), pt(S1, sd, 0, 0)]) k.cyl([q[0] - 0.27, q[1], q[2]], [q[0] + 0.27, q[1], q[2]], 0.085, 0.085, 12, { caps: true });
        for (const s of [-1, 1]) { const a: P3 = [bx + s * 0.32, 0.35, -1.45], b = pt(B0, bd, 2.0, 0.62); cylinder(k, a, [b[0] + s * 0.24, b[1], b[2]], 0.09); }
        cylinder(k, pt(B0, bd, 2.2, 1.06), pt(B1, sd, -0.62, 0.22), 0.085); cylinder(k, pt(B1, sd, 0.1, 0.38), pt(S1, sd, -0.35, 0.36), 0.07); k.steel('#5a5d5f', 0.35).beam(pt(S1, sd, -0.35, 0.36), pt(S1, sd, 0.12, 0.34), 0.2, 0.07);
        k.detail(40, () => { k.matte('#151516'); for (const s of [-0.1, 0.1]) k.tube([pt(B0, bd, 0.2, 0.3), pt(B0, bd, 1.9, 1.05), pt(B0, bd, 2.4, 1.05), pt(B0, bd, bl - 0.4, 0.35), pt(B1, sd, 0.2, 0.35)].map((q): P3 => [q[0] + s, q[1], q[2]]), 0.022, 5); });
        k.detail(90, () => { for (const s of [-1, 1]) k.at(bx + s * 0.186, B0[1], -B0[0], () => k.at(0, 0, 0, () => k.decal('logo2', s * 3.0, 0.42, 1.7, 0.42, { tint: '#1f2427', rot: s * -19 }), s * 90), 0, bA); });
      }, p.n('swing'));
    }, 0, 0, 0, S);
  },
});

const loader = prefab({
  id: 'wheel_loader', en: 'Wheel loader', tr: 'Lastikli yükleyici', cat: 'vehicle', tags: ['construction', 'quarry'],
  params: [num('lift', 'Arm (deg)', 'Kol açısı (derece)', -20, -38, 40), num('tilt', 'Bucket (deg)', 'Kova (derece)', 20, -50, 50), num('steer', 'Articulation (deg)', 'Belden kırma (derece)', 0, -35, 35), bool('load', 'Loaded', 'Dolu', true), num('size', 'Size', 'Boyut', 1, 0.6, 2, 0.05), color('color', 'Colour', 'Renk', '#d18a0c'), wear(0.25), seed(1)],
  tex: (p) => (p.b('load') ? [...TEX.gravel] : []),
  build(k, p) {
    const css = p.s('color'), w = p.n('wear'), a = p.n('lift');
    k.solid = 'metal';
    k.at(0, 0, 0, () => {
      for (const s of [-1, 1]) k.at(s * 1.02, 0.8, 1.55, () => wheel(k, 0.8, 0.58, css));
      k.steel(DARK, w).box(0, 0.9, 1.4, 1.1, 0.6, 3.3, { bevel: 0.05 }); k.steel(css, w).box(0, 1.62, 2.0, 1.7, 0.95, 2.2, { bevel: 0.14 }); k.steel(DARK, w).box(0, 1.05, 3.15, 2.2, 0.75, 0.6, { bevel: 0.12 });
      k.steel(css, w); for (const s of [-1, 1]) k.at(s * 1.02, 0.72, 1.55, () => bent(k, [[-0.98, 0.72], [-0.72, 1.0], [0, 1.08], [0.72, 1.0], [0.98, 0.72]], 0.62, 0, 0.03), 90);
      k.detail(70, () => { k.at(0, 0, 3.11, () => k.decal('vent', 0, 1.65, 1.3, 0.7)); for (const s of [-1, 1]) k.at(s * 0.86, 0, 0, () => { k.decal('vent', -s * 2.1, 1.75, 1.1, 0.45); k.decal('logo2', -s * 2.0, 1.34, 1.5, 0.3, { tint: '#1f2427' }); }, s * 90); k.at(0, 0, 3.46, () => k.decal('hazard', 0, 1.1, 1.9, 0.24)); });
      k.at(0, 1.3, 0.35, () => windscreen(k, 1.45, 1.85, 1.55, css, w * 0.7, { rake: 0.12 })); beacon(k, 0.4, 3.2, 0.6); k.steel('#4a4d4f', 0.5).cyl([0.45, 2.0, 2.1], [0.45, 2.75, 2.1], 0.06, 0.06, 10);
      for (const s of [-1, 1]) { k.steel(DARK, w).box(s * 0.85, 0.75, 0.25, 0.4, 0.06, 0.5); k.box(s * 0.85, 1.05, 0.25, 0.4, 0.06, 0.5); }
      k.at(0, 0, -0.15, () => {
        for (const s of [-1, 1]) k.at(s * 1.02, 0.8, -1.4, () => wheel(k, 0.8, 0.58, css));
        k.steel(DARK, w).box(0, 0.88, -1.1, 0.9, 0.6, 2.1, { bevel: 0.05 }); k.steel(css, w); for (const s of [-1, 1]) { k.box(s * 0.42, 1.45, -1.0, 0.09, 1.1, 0.9, { bevel: 0.03 }); k.box(s * 1.02, 1.72, -1.4, 0.62, 0.05, 1.5, { bevel: 0.02 }); }
        const P0: P2 = [0.85, 1.85], d: P2 = [Math.cos(a * DEG), Math.sin(a * DEG)], L = 2.35, E: P2 = [P0[0] + d[0] * L, P0[1] + d[1] * L], q = (f: number, g: number): P3 => [0, P0[1] + d[1] * f + d[0] * g, -(P0[0] + d[0] * f - d[1] * g)];
        for (const s of [-1, 1]) { k.at(s * 0.52, P0[1], -P0[0], () => { k.steel(css, w); web(k, [[-0.15, -0.14], [1.3, 0.12], [L - 0.1, -0.12], [L + 0.14, -0.05], [L + 0.1, 0.14], [1.4, 0.5], [0.1, 0.18]], 0.11); }, 0, a); const b = q(1.15, 0.12); cylinder(k, [s * 0.34, 0.95, -1.05], [s * 0.42, b[1], b[2]], 0.075); }
        k.steel(css, w); k.beam([-0.5, q(1.55, 0.25)[1], q(1.55, 0.25)[2]], [0.5, q(1.55, 0.25)[1], q(1.55, 0.25)[2]], 0.22, 0.22); const z0 = q(1.5, 0.75); k.beam(q(1.6, -0.05), z0, 0.12, 0.2); cylinder(k, [0, 2.0, -0.75], z0, 0.07); k.steel(DARK, 0.3).beam(q(1.6, -0.1), [0, E[1] + 0.42, -E[0] - 0.05], 0.1, 0.12);
        k.at(0, E[1] - 0.05, -E[0] - 0.02, () => {
          const we = w + 0.15, W = 2.75, pr: P2[] = [[0.12, 0.82], [0.02, 0.45], [0.06, 0.05], [0.28, -0.2], [0.62, -0.28], [1.25, -0.28]];
          k.steel(css, we); for (let i = 0; i < 5; i++) k.steel(i > 2 ? '#7a736b' : css, i > 2 ? 0.5 : we).beam([0, pr[i][1], -pr[i][0]], [0, pr[i + 1][1], -pr[i + 1][0]], W, 0.035, { up: [0, pr[i + 1][0] - pr[i][0], pr[i + 1][1] - pr[i][1]] });
          for (const s of [-1, 1]) k.at(s * W / 2, 0, 0, () => k.steel(css, we).poly([...pr, [0.85, 0.12], [0.35, 0.72]], [], 0.035), 90); k.steel('#7a746c', 0.4); for (let i = 0; i < 8; i++) k.box(-W / 2 + (i + 0.5) * W / 8, -0.27, -1.32, 0.12, 0.05, 0.24, { bevel: 0.012 });
          if (p.b('load')) k.hit('dirt', () => grit(k, 0.8).grid(14, 7, (u, v) => { const n = Math.sin(u * 19) * Math.sin(v * 13 + u * 5) * 0.03; return [(u - 0.5) * W * 0.97, 0.05 + Math.sin(u * Math.PI) ** 0.6 * Math.sin((0.12 + v * 0.8) * Math.PI) * 0.62 + n - (1 - Math.sin(u * Math.PI)) * 0.1 , -(1.12 - v * 1.0)]; }));
        }, 0, p.n('tilt'));
        lamp(k, -0.75, 1.95, -1.9, 0.22, 0.16, WARM, 0); lamp(k, 0.75, 1.95, -1.9, 0.22, 0.16, WARM, 0);
      }, p.n('steer'));
    }, 0, 0, 0, p.n('size'));
  },
});

const dump = prefab({
  id: 'dump_truck', en: 'Quarry dump truck', tr: 'Damperli kaya kamyonu', cat: 'vehicle', tags: ['quarry', 'construction'],
  params: [num('tip', 'Body raised (deg)', 'Damper açısı (derece)', 0, 0, 58), bool('load', 'Loaded', 'Dolu', true), num('size', 'Size', 'Boyut', 1, 0.6, 1.8, 0.05), color('color', 'Colour', 'Renk', '#cf8a0e'), wear(0.3), seed(1)],
  tex: [...TEX.gravel, ...TEX.stone],
  build(k, p) {
    const css = p.s('color'), w = p.n('wear'), tip = p.n('tip');
    k.solid = 'metal';
    k.at(0, 0, 0, () => {
      for (const s of [-1, 1]) { k.at(s * 1.7, 1.05, -2.3, () => wheel(k, 1.05, 0.78, css, { lugs: 26 })); for (const q of [1.18, 1.98]) k.at(s * q, 1.05, 1.7, () => wheel(k, 1.05, 0.74, css, { lugs: 26 })); }
      k.steel(DARK, w); for (const s of [-1, 1]) k.box(s * 0.62, 1.35, -0.2, 0.28, 0.6, 7, { bevel: 0.04 }); k.cyl([-1.1, 1.05, 1.7], [1.1, 1.05, 1.7], 0.42, 0.42, 16); k.cyl([-1.3, 1.05, -2.3], [1.3, 1.05, -2.3], 0.24, 0.24, 12);
      // Front: bumper, radiator, deck with cab on the left
      k.steel(css, w); k.box(0, 1.35, -4.05, 3.9, 0.5, 0.5, { bevel: 0.08 }); k.box(0, 2.05, -3.55, 1.75, 1.1, 0.9, { bevel: 0.05 }); k.box(0, 2.66, -2.75, 4.2, 0.14, 2.5, { bevel: 0.04 }); for (const s of [-1, 1]) { k.box(s * 1.85, 1.95, -3.7, 0.5, 1.2, 0.35, { bevel: 0.05 }); k.box(s * 1.92, 2.35, -1.5, 0.3, 0.5, 0.3); }
      k.detail(90, () => k.at(0, 0, -4.01, () => { k.decal('vent', 0, 2.08, 1.6, 0.98, { alpha: 1 }); k.at(0, 0, 0.3, () => k.decal('hazard', 0, 1.35, 3.6, 0.3)); }, 180));
      for (const s of [-1, 1]) { lamp(k, s * 1.25, 1.95, -3.95, 0.3, 0.22, WARM, 0); lamp(k, s * 1.25, 1.65, -3.95, 0.3, 0.22, WARM, 0); }
      k.at(-1.1, 2.72, -2.85, () => windscreen(k, 1.55, 1.65, 1.65, css, w * 0.7, { rake: 0.05 }));
      k.steel('#5b5f61', w).box(1.15, 3.1, -2.6, 1.1, 0.75, 1.5, { bevel: 0.05 }); k.steel('#4a4d4f', 0.5).cyl([0.35, 2.7, -2.1], [0.35, 3.7, -2.1], 0.13, 0.13, 12);
      railing(k, [[0.1, 2.73, -3.95], [2.05, 2.73, -3.95], [2.05, 2.73, -1.6]], { h: 1, toe: false, css: '#e0c04a', wear: w, every: 0.9 }); railing(k, [[0.1, 2.73, -3.95], [-2.05, 2.73, -3.95], [-2.05, 2.73, -3.7]], { h: 1, toe: false, css: '#e0c04a', wear: w, every: 0.9 });
      k.detail(70, () => { k.steel('#e0c04a', w); for (let i = 0; i < 9; i++) k.box(1.35 - i * 0.02, 0.6 + i * 0.24, -4.36 + i * 0.02, 0.5, 0.05, 0.12); for (const s of [-0.27, 0.27]) k.beam([1.35 + s, 0.5, -4.38], [1.2 + s, 3.6, -4.2], 0.035); }, true);
      for (const s of [-1, 1]) cylinder(k, [s * 0.62, 1.2, 0.3], [s * 0.62, 2.0 + Math.sin(tip * DEG) * 2.2, 0.55 + Math.cos(tip * DEG) * -0.4], 0.17, DARK, 0.62);
      // Dump body hinged at the rear
      k.at(0, 1.85, 2.75, () => {
        const we = w + 0.08, W0 = 3.3, z0 = -5.0, z1 = 0.9;
        k.steel(css, we);
        k.profile([W0 / 2, 0, 0], [-W0 / 2, 0, 0], [[-z1, 0.35], [2.9, -0.02], [4.4, 0.35], [4.55, 2.66], [6.95, 2.76], [6.95, 2.86], [4.4, 2.77], [4.3, 0.42], [2.88, 0.1], [-z1, 0.47]].map(([a, b]): P2 => [a, b]), [0, 1, 0]);
        for (const s of [-1, 1]) { k.at(s * (W0 / 2 + 0.04), 0, 0, () => k.steel(css, we).poly([[-z1, 0.35], [2.9, -0.02], [4.45, 0.35], [4.6, 2.74], [4.1, 2.74], [3.1, 1.86], [2.5, 1.86], [-z1, 1.35]], [], 0.08), 90); k.steel(css, we + 0.05); for (const f of [0.2, 1.3, 2.4, 3.5]) k.box(s * (W0 / 2 + 0.13), 0.95, -f, 0.12, 1.55, 0.16, { bevel: 0.02 }); k.beam([s * (W0 / 2 + 0.1), 1.36, z1], [s * (W0 / 2 + 0.1), 1.88, -2.5], 0.18, 0.14, { up: [0, 1, 0] }); k.box(s * (W0 / 2 + 0.1), 1.9, -2.85, 0.18, 0.14, 0.8); k.beam([s * (W0 / 2 + 0.1), 1.9, -3.2], [s * (W0 / 2 + 0.1), 2.76, -4.15], 0.18, 0.14, { up: [0, 1, 0] }); }
        k.steel(css, we).box(0, 2.83, z0 - 0.75, W0 + 0.7, 0.1, 2.35, { bevel: 0.02 }); for (let i = -2; i <= 2; i++) k.box(i * 0.75, 2.73, z0 - 0.9, 0.12, 0.14, 1.9);
        k.detail(120, () => { for (const s of [-1, 1]) k.at(s * (W0 / 2 + 0.085), 0, 0, () => k.decal('logo3', s * 1.85, 0.95, 1.9, 0.5, { tint: '#22282c' }), s * 90); });
        if (p.b('load') && tip < 25) { k.hit('rock', () => grit(k, 0.82).grid(12, 14, (u, v) => { const e = Math.sin((0.06 + u * 0.88) * Math.PI), f = Math.sin((0.12 + v * 0.83) * Math.PI); return [(u - 0.5) * W0 * 0.98, 0.95 + 1.35 * e ** 0.7 * f + Math.sin(u * 23 + v * 9) * Math.cos(v * 27) * 0.05 - (1 - f) * 0.25, 0.75 - v * 5.0]; })); k.hit(null, () => { k.tex('rock_wall_08', { variation: 0.4 }, 0.85); for (let i = 0; i < 26; i++) { const u = k.r(0.15, 0.85), v = k.r(0.12, 0.85), s = k.r(0.18, 0.6); k.chunk((u - 0.5) * W0, 0.92 + 1.35 * Math.sin(u * Math.PI) ** 0.7 * Math.sin(v * Math.PI), 0.7 - v * 4.8, s, s * 0.7, s * 0.85, 0.35); } }); }
      }, 0, -tip);
      beacon(k, 1.95, 3.74, -3.9);
    }, 0, 0, 0, p.n('size'));
  },
});

const forklift = prefab({
  id: 'forklift', en: 'Forklift', tr: 'Forklift', cat: 'vehicle', tags: ['warehouse', 'indoor'],
  params: [num('lift', 'Fork height (m)', 'Çatal yüksekliği (m)', 0.35, 0.05, 3.8, 0.05), bool('load', 'Pallet with boxes', 'Kolili palet', false), color('color', 'Colour', 'Renk', '#d0671c'), wear(0.15), seed(1)],
  tex: [...TEX.pine],
  build(k, p) {
    const css = p.s('color'), w = p.n('wear'), f = p.n('lift'), mast = Math.max(2.15, f * 0.55 + 1.3);
    k.solid = 'metal';
    for (const s of [-1, 1]) { k.at(s * 0.46, 0.34, -0.72, () => wheel(k, 0.34, 0.24, '#d8d6cc', { lugs: 0 })); k.at(s * 0.44, 0.27, 0.92, () => wheel(k, 0.27, 0.2, '#d8d6cc', { lugs: 0 })); }
    k.steel(css, w); k.box(0, 0.42, 0.1, 1.06, 0.42, 1.5, { bevel: 0.06 }); k.box(0, 0.78, 0.42, 0.96, 0.4, 0.95, { bevel: 0.08 }); k.steel(DARK, w).box(0, 0.62, 1.12, 1.08, 0.85, 0.5, { bevel: 0.16 }); k.steel(css, w).box(0, 0.78, -0.62, 0.95, 0.55, 0.12, { bevel: 0.03 }); k.steel(DARK, 0.3).box(0, 0.6, -0.25, 0.98, 0.04, 0.62);
    k.matte('#17181a').box(0, 1.04, 0.36, 0.5, 0.13, 0.48, { bevel: 0.05 }); k.box(0, 1.34, 0.62, 0.48, 0.55, 0.12, { bevel: 0.05 }); k.hit(null, () => { k.cyl([0, 1.02, -0.5], [0, 1.18, -0.34], 0.025, 0.025, 6); k.tube(Array.from({ length: 13 }, (_, i): P3 => { const a = i / 12 * 6.2832; return [Math.cos(a) * 0.17, 1.19 + Math.sin(a) * 0.11, -0.34 + Math.sin(a) * 0.12]; }), 0.016, 6); });
    // Overhead guard
    k.steel(DARK, w); for (const s of [-1, 1]) { k.beam([s * 0.48, 0.95, -0.6], [s * 0.45, 2.08, -0.28], 0.06, 0.07); k.beam([s * 0.48, 0.9, 1.0], [s * 0.45, 2.08, 0.62], 0.06, 0.07); k.beam([s * 0.45, 2.08, -0.3], [s * 0.45, 2.08, 0.64], 0.06, 0.06); } k.hit(null, () => { for (let i = 0; i <= 6; i++) k.box(0, 2.08, -0.28 + i * 0.15, 0.88, 0.05, 0.035); }); k.cbox(0, 2.08, 0.16, 0.95, 0.06, 0.95);
    // Mast: outer and inner channels, chains, ram
    k.steel('#3b3f42', w); for (const s of [-1, 1]) { k.box(s * 0.34, 0.15 + 1.0, -0.98, 0.07, 2.0, 0.14, { bevel: 0.01 }); const top = Math.max(2.1, f + 0.9); k.box(s * 0.27, top / 2 + 0.1, -0.99, 0.055, top - 0.1, 0.11); } for (const y of [0.3, 2.1, mast]) k.box(0, y, -0.93, 0.68, 0.08, 0.05); cylinder(k, [0.0, 0.25, -0.94], [0, Math.max(1.9, f + 0.7), -0.94], 0.04);
    k.detail(35, () => { k.steel('#55585a', 0.4); for (const s of [-0.1, 0.1]) k.box(s, 1.2, -1.02, 0.03, 1.8, 0.012); });
    k.steel(DARK, w); for (const y of [0.05, 0.42]) k.box(0, f + y, -1.1, 0.98, 0.1, 0.04); for (const x of [-0.42, -0.14, 0.14, 0.42]) k.box(x, f + 0.75, -1.1, 0.03, 0.7, 0.03); k.box(0, f + 1.1, -1.1, 0.88, 0.04, 0.03);
    k.steel('#5a5c5d', 0.3); for (const s of [-0.26, 0.26]) { k.box(s, f + 0.2, -1.15, 0.12, 0.5, 0.045); k.at(s, f - 0.02, -1.15, () => k.poly([[0, -0.02], [1.12, -0.012], [1.12, 0.0], [0, 0.026]], [], 0.12), 90); }
    lamp(k, -0.38, 1.98, -0.42, 0.13, 0.13, WARM, 6); lamp(k, 0.38, 1.98, -0.42, 0.13, 0.13, WARM, 6); lamp(k, 0.4, 1.0, 1.28, 0.1, 0.16, '#ff2a18', 3, 180); lamp(k, -0.4, 1.0, 1.28, 0.1, 0.16, '#ff2a18', 3, 180); beacon(k, 0, 2.11, 0.55);
    k.detail(50, () => { k.at(0, 0, 1.375, () => { k.decal('hazard', 0, 0.42, 0.85, 0.12); k.decal('n4', 0, 0.75, 0.24, 0.24, { tint: '#f2f0e6' }); }); for (const s of [-1, 1]) k.at(s * 0.485, 0, 0, () => k.decal('logo1', -s * 0.4, 0.8, 0.7, 0.18, { tint: '#1d2226' }), s * 90); });
    if (p.b('load')) k.at(0, f + 0.01, -1.78, () => { k.hit('wood', () => { pallet(k); }); k.hit('foam', () => cartons(k, 0.144, 1.1, 0.78, 3)); });
  },
});
/** Four-way pallet 1.2 x 0.8 m, long side along x, standing on y = 0. */
export function pallet(k: Kit, sx = 1.2, sz = 0.8): void {
  const n = sz > 0.9 ? 7 : 5;
  pine(k, k.r(0.8, 1));
  for (const z of [-1, 0, 1]) { k.hit(null, () => { k.box(0, 0.011, z * (sz / 2 - 0.05), sx, 0.022, 0.1); for (const x of [-1, 0, 1]) k.box(x * (sx / 2 - 0.0725), 0.061, z * (sz / 2 - 0.05), 0.145, 0.078, 0.1); }); }
  k.hit(null, () => { for (const x of [-1, 0, 1]) k.box(x * (sx / 2 - 0.0725), 0.111, 0, 0.145, 0.022, sz); for (let i = 0; i < n; i++) k.box(0, 0.133, -sz / 2 + 0.05 + (i / (n - 1)) * (sz - 0.1), sx, 0.022, i % 2 ? 0.1 : 0.12); });
  k.cbox(0, 0.072, 0, sx, 0.144, sz, 'wood');
}
/** Rows of cardboard boxes on a pallet, `layers` high, slightly out of line. */
export function cartons(k: Kit, y0: number, w: number, d: number, layers: number, o: { h?: number; wrap?: boolean; missing?: number } = {}): void {
  const h = o.h ?? k.pick([0.28, 0.36, 0.42]), nx = k.i(2, 3), nz = 2, css = k.pick(['#a77f52', '#b08a5e', '#9b7348', '#b7b2a6']);
  k.hit(null, () => {
    for (let l = 0; l < layers; l++) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      if (l === layers - 1 && k.chance(o.missing ?? 0.12)) continue;
      const sx = w / nx, sz = d / nz;
      k.at((i + 0.5) * sx - w / 2, y0 + (l + 0.5) * h, (j + 0.5) * sz - d / 2, () => {
        k.matte(css, k.r(0.05, 0.3)).box(0, 0, 0, sx - 0.012, h - 0.004, sz - 0.012, { bevel: 0.006 });
        k.detail(30, () => { k.matte('#c9b184', 0.05).box(0, h / 2 - 0.001, 0, sx - 0.03, 0.003, 0.06, { skip: '-y' }); if (k.chance(0.7)) for (const s of [1, -1]) k.at(0, 0, 0, () => { k.matte('#e6e4dc').box(-sx * 0.2, h * 0.12, sz / 2 - 0.005, 0.11, 0.075, 0.003, { skip: '-z' }); if (k.chance(0.4)) k.decal('fragile', sx * 0.24, -h * 0.1, 0.1, 0.1, { z: sz / 2 - 0.002 }); }, s > 0 ? 0 : 180); });
      }, k.r(-1.5, 1.5));
    }
    if (o.wrap) k.use(k.s.glass, [0.9, 0.95, 1], 0.8).at(0, y0, 0, () => { for (const a of [0, 90, 180, 270]) k.at(0, 0, 0, () => { const q = a % 180 ? w / 2 : d / 2, l = a % 180 ? d / 2 : w / 2; k.quad([-l, 0, q + 0.008], [l, 0, q + 0.008], [l, layers * h, q + 0.004], [-l, layers * h, q + 0.004], { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }); }, a); });
  });
  k.cbox(0, y0 + layers * h / 2, 0, w, layers * h, d, 'foam');
}

/** Cab and chassis of a heavy road truck, front axle at z = -2.6. */
export function chassis(k: Kit, css: string, w: number, axles: number[], len: number): void {
  k.steel(DARK, w); for (const s of [-1, 1]) k.box(s * 0.42, 0.92, len / 2 - 3.6, 0.1, 0.28, len, { bevel: 0.012 });
  for (const z of axles) { const dual = z > 0; for (const s of [-1, 1]) { if (dual) for (const q of [0.78, 1.1]) k.at(s * q, 0.52, z, () => wheel(k, 0.52, 0.28, '#d8d6cc')); else k.at(s * 1.06, 0.52, z, () => wheel(k, 0.52, 0.32, '#d8d6cc')); } k.steel(DARK, 0.4).cyl([-0.9, 0.52, z], [0.9, 0.52, z], 0.12, 0.12, 8); for (const s of [-1, 1]) { k.matte('#1b1c1e', 0.3); k.hit(null, () => k.at(s * (dual ? 0.95 : 1.06), 0.52, z, () => k.lathe([[0.64, -0.3], [0.64, 0.3]], 10, { a0: 0.05, a1: Math.PI - 0.05 }), 0, 0, -90)); } }
  k.at(0, 0.98, -3.05, () => {
    k.steel(css, w * 0.6); k.box(0, 0.35, -0.1, 2.44, 0.75, 1.75, { bevel: 0.09 }); k.at(0, 0.62, -0.06, () => windscreen(k, 2.42, 1.42, 1.72, css, w * 0.6, { rake: 0.2 })); k.steel(css, w * 0.6).box(0, 2.1, 0.12, 2.36, 0.2, 1.45, { bevel: 0.08 });
    k.steel(DARK, 0.15); k.box(0, -0.28, -0.86, 2.46, 0.5, 0.35, { bevel: 0.07 }); for (const s of [-1, 1]) { k.box(s * 1.42, 1.6, -0.78, 0.12, 0.5, 0.2, { bevel: 0.03 }); k.beam([s * 1.2, 1.85, -0.7], [s * 1.42, 1.8, -0.78], 0.03); lamp(k, s * 0.88, -0.22, -1.045, 0.4, 0.2, WARM, 0); }
    k.detail(80, () => k.at(0, 0, -0.985, () => k.decal('vent', 0, 0.36, 1.6, 0.44), 180));
  });
}

const mixer = prefab({
  id: 'mixer_truck', en: 'Concrete mixer truck', tr: 'Beton mikseri', cat: 'vehicle', tags: ['construction'],
  params: [color('color', 'Cab colour', 'Kabin rengi', '#c9c8c0'), color('drum', 'Drum colour', 'Kazan rengi', '#b7432c'), bool('turning', 'Drum turns', 'Kazan döner', true), wear(0.2), seed(1)],
  build(k, p) {
    const w = p.n('wear'), css = p.s('color'), dr = p.s('drum');
    k.solid = 'metal';
    chassis(k, css, w, [-2.6, 1.0, 2.35], 8.2);
    k.steel('#7e8486', w); for (const [z, h] of [[-1.55, 2.35], [3.6, 2.9]] as const) { for (const s of [-1, 1]) k.beam([s * 0.75, 1.05, z], [s * 0.45, h, z], 0.12, 0.16); k.box(0, h * 0.62, z, 1.2, 0.12, 0.14); }
    k.steel('#365f78', 0.25).box(0, 1.35, -1.75, 0.9, 0.6, 0.5, { bevel: 0.05 }); k.steel('#c9ccca', w).cyl([-1.05, 1.32, -0.7], [-1.05, 1.32, 0.4], 0.27, 0.27, 14, { caps: true });
    for (const s of [-1, 1]) k.box(s * 1.12, 1.1, 2.2, 0.5, 0.05, 2.9, { bevel: 0.015 });
    // Drum: axis rises to the rear, spiral stripes, moving node
    const a = 13, o: P3 = [0, 2.0, -1.35], L = 5.0;
    const prof: P2[] = [[0, 0], [0.5, 0.02], [0.72, 0.22], [1.16, 1.35], [1.2, 1.9], [1.17, 2.5], [0.62, 4.6], [0.56, L]];
    const turn = p.b('turning');
    if (turn) { const base = k.world(...o); k.nodes.push({ animate: (t, out) => { const c = Math.cos(t * 0.9), s = Math.sin(t * 0.9), A = -a * DEG, ca = Math.cos(A), sa = Math.sin(A); out.set(c, -s, 0, 0, ca * s, ca * c, -sa, 0, sa * s, sa * c, ca, 0, 0, 0, 0, 1).setPosition(...base); } }); k.node = 0; }
    // In the node frame the drum axis is local z after a quarter turn
    const body = () => k.at(0, 0, 0, () => { k.steel(dr, w).lathe(prof, 28, { solidSeg: 12 }); k.steel('#3a3835', 0.3).lathe([[0.55, L], [0.4, L - 0.5]], 24, { inside: true }); k.detail(120, () => { k.steel('#e2dfd4', w); for (let q = 0; q < 2; q++) { const R = (y: number) => { for (let i = 0; i < prof.length - 1; i++) if (y <= prof[i + 1][1]) { const f = (y - prof[i][1]) / (prof[i + 1][1] - prof[i][1]); return prof[i][0] + (prof[i + 1][0] - prof[i][0]) * f; } return 0.56; }; k.hit(null, () => k.grid(26, 1, (u, v) => { const y = 0.9 + u * 3.3, g = q * Math.PI + u * 5.2 + v * 0.34, r = R(y) + 0.008; return [Math.cos(g) * r, y, Math.sin(g) * r]; }, { back: true })); } }); k.steel('#8b8f90', 0.3).lathe([[0.66, 4.28], [0.76, 4.3], [0.76, 4.42], [0.64, 4.44]], 28); }, 0, turn ? 90 : 0);
    if (turn) { body(); k.node = undefined; } else k.at(...o, body, 0, 90 - a);
    // Hopper, chute, ladder
    k.at(0, 3.55, 3.75, () => { k.steel('#7e8486', w).lathe([[0.3, -0.5], [0.72, 0.25], [0.72, 0.32]], 16); k.steel('#5b5f60', w + 0.1).lathe([[0.28, -0.5], [0.7, 0.25], [0.7, 0.32]], 16, { inside: true }); });
    k.steel('#7e8486', w); k.grid(1, 6, (u, v) => { const g = (0.1 + v * 0.8) * Math.PI; return [Math.cos(g) * 0.3, 2.35 - u * 1.0 - Math.sin(g) * 0.24, 3.9 + u * 1.6]; }, { back: true }); k.beam([0, 1.2, 4.2], [0, 1.95, 4.4], 0.1);
    k.detail(60, () => { for (const s of [-0.2, 0.2]) k.steel('#8b9092', w).beam([0.95 + s, 1.1, 4.1], [0.95 + s, 3.7, 3.9], 0.035); for (let i = 0; i < 9; i++) k.box(0.95, 1.25 + i * 0.28, 4.09 - i * 0.021, 0.4, 0.03, 0.03); }, true);
    for (const s of [-1, 1]) lamp(k, s * 1.0, 0.85, 4.62, 0.28, 0.12, '#ff2a18', 0, 180); k.steel(DARK, w).box(0, 0.8, 4.55, 2.4, 0.18, 0.12);
  },
});

const smallMixer = prefab({
  id: 'concrete_mixer', en: 'Concrete mixer', tr: 'Beton karıştırıcı', cat: 'prop', tags: ['construction'],
  params: [color('color', 'Colour', 'Renk', '#c8622a'), num('tilt', 'Tilt (deg)', 'Eğim (derece)', 35, -30, 80), wear(0.45), seed(1)],
  build(k, p) {
    const css = p.s('color'), w = p.n('wear');
    k.solid = 'metal';
    k.steel('#4d585e', w); for (const s of [-1, 1]) { k.tube([[s * 0.42, 0, -0.42], [s * 0.34, 0.78, 0], [s * 0.42, 0, 0.42]], 0.022, 6); k.beam([s * 0.4, 0.2, -0.32], [s * 0.4, 0.2, 0.32], 0.035); k.at(s * 0.5, 0.17, 0.42, () => wheel(k, 0.17, 0.07, '#5b6468', { lugs: 0 })); } k.beam([-0.42, 0.2, -0.32], [0.42, 0.2, -0.32], 0.035); k.beam([-0.34, 0.78, 0], [0.34, 0.78, 0], 0.05);
    k.at(0, 0.98, 0, () => {
      k.steel(css, w).lathe([[0, -0.36], [0.2, -0.35], [0.33, -0.2], [0.36, 0], [0.34, 0.12], [0.22, 0.42], [0.225, 0.44]], 20, { solidSeg: 10 }); k.steel('#8d8880', 0.4).lathe([[0.02, -0.33], [0.31, -0.19], [0.34, 0], [0.32, 0.11], [0.205, 0.42]], 20, { inside: true, solidSeg: 10 });
      k.steel('#3c4043', 0.5); k.hit(null, () => { k.lathe([[0.365, -0.03], [0.4, -0.025], [0.4, 0.025], [0.36, 0.03]], 24, { crease: 5 }); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.2832; k.at(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4, () => k.box(0, 0, 0, 0.025, 0.05, 0.04), -a / DEG); } });
      k.detail(50, () => { k.matte('#a9a498', 0.2); for (let i = 0; i < 12; i++) { const a = k.r(0, 6.28), y = k.r(-0.1, 0.4); k.chunk(Math.cos(a) * (y < 0.12 ? 0.36 : 0.36 - (y - 0.12) * 0.45), y, Math.sin(a) * (y < 0.12 ? 0.36 : 0.36 - (y - 0.12) * 0.45), 0.045, 0.045, 0.02, 0.8); } });
    }, 0, clamp(p.n('tilt'), -30, 80));
    k.steel(css, w).box(-0.5, 0.92, 0, 0.26, 0.4, 0.36, { bevel: 0.03 }); k.steel('#33383b', w); k.tube([[0.4, 0.92, 0], [0.5, 0.92, 0]], 0.02, 6); k.tube(Array.from({ length: 15 }, (_, i): P3 => [0.5, 0.92 + Math.sin(i / 14 * 6.2832) * 0.21, Math.cos(i / 14 * 6.2832) * 0.21]), 0.014, 6);
  },
});

export const machines = [excavator, loader, dump, forklift, mixer, smallMixer];
