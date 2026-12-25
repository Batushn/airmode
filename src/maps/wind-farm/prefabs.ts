// Pieces that only the wind farm has: the old mill with turning sails, tower sections to fly through, a turbine that is being put up by a crawler crane,
// blades and nacelle waiting on the ground, and the combine that is at work in the wheat.
import * as THREE from 'three';
import type { PrefabDef } from '../../core/types';
import { bool, color, num, prefab, seed } from '../../world/prefabs/industrial/define';
import { DEG, lerp, smooth, type Kit, type P2, type P3 } from '../../world/prefabs/industrial/kit';
import { conc, ladder, lattice, railing, steelStair, TEX } from '../../world/prefabs/industrial/parts';
import { lamp, track, wheel, windscreen } from '../../world/prefabs/industrial/vehicle';
import { registerPrefabs } from '../../world/prefabs/registry';

const TAU = Math.PI * 2, WHITE = '#dfe1df', DARK = '#2b2e30';

// ───────── old tower mill

const mill = prefab({
  id: 'tower_mill', en: 'Old windmill', tr: 'Eski yel değirmeni', cat: 'structure', tags: ['farm', 'landmark', 'animated', 'gap'],
  params: [num('height', 'Tower (m)', 'Kule (m)', 11, 7, 18, 0.5), num('sail', 'Sail length (m)', 'Kanat boyu (m)', 9, 5, 13, 0.5), num('rpm', 'Speed (rpm)', 'Hız (dev/dk)', 5, 0, 15, 0.5), seed(1)],
  tex: ['worn_cracked_plaster', 'rock_wall_08', 'wood_planks_grey', 'weathered_planks'],
  build(k, p) {
    const H = p.n('height'), S = p.n('sail'), r0 = H * 0.32, r1 = r0 * 0.76, r = (y: number): number => lerp(r0, r1, y / H);
    const wood = (s = 1): Kit => k.tex('weathered_planks', { variation: 0.4 }, [0.7 * s, 0.62 * s, 0.56 * s]);
    k.solid = 'brick';
    // the plaster has come off at the foot
    k.tex('rock_wall_08', { variation: 0.4 }, [0.9, 0.86, 0.8]).lathe([[r0 + 0.14, -0.8], [r0 + 0.12, 0.9], [r(1.1), 1.1]], 40, { solidSeg: 14 });
    k.tex('worn_cracked_plaster', { variation: 0.5 }, [0.98, 0.95, 0.88]).lathe([[r(1.05), 1.05], [r(H * 0.5), H * 0.5], [r1, H]], 40, { solidSeg: 14, shade: (_a, y) => lerp(0.8, 1, smooth(1, 4, y)) * lerp(1, 0.86, smooth(H - 1.2, H, y)) });
    k.solid = 'wood';
    const opening = (a: number, y: number, w: number, h: number, door = false): void => { k.at(0, 0, 0, () => k.at(0, y, r(y) - 0.02, () => {
      k.hit(null, () => { k.matte('#141312').box(0, 0, 0, w, h, 0.1); wood(0.8); for (const s of [-1, 1]) k.box(s * (w / 2 + 0.05), 0, 0.03, 0.12, h + 0.2, 0.16, { bevel: 0.01 }); k.box(0, h / 2 + 0.07, 0.04, w + 0.32, 0.16, 0.2, { bevel: 0.01 }); if (!door) k.box(0, -h / 2 - 0.06, 0.08, w + 0.3, 0.1, 0.24, { bevel: 0.01 });
        if (door) { wood(0.62).box(0, -0.02, 0.05, w, h, 0.06); k.steel('#3a3633', 0.7); for (const q of [-0.3, 0.3]) k.box(0, q * h, 0.09, w * 0.9, 0.07, 0.02); } else { k.steel('#d9d4c6', 0.1).box(0, 0, 0.055, 0.05, h, 0.04); k.box(0, 0.1, 0.055, w, 0.05, 0.04); } });
    }), a); };
    opening(152, 1.15, 1.2, 2.3, true); opening(205, H * 0.5, 0.7, 1, false); opening(-60, H * 0.42, 0.7, 1, false); opening(62, H * 0.62, 0.7, 1, false); opening(0, H * 0.36, 0.7, 1, false);
    k.at(0, 0, 0, () => k.at(0, 0, r0 + 0.7, () => { k.tex('rock_wall_08', {}, 0.9).box(0, 0.06, 0, 2, 0.24, 1.3, { bevel: 0.03 }); }), 152);
    // stage around the tower with braces, the miller set the sails from here
    const ys = H * 0.27, w = 1.35, n = 14;
    k.at(0, ys, 0, () => {
      k.hit('wood', () => { for (let i = 0; i < n; i++) k.at(0, 0, 0, () => { const q = r(ys); wood(0.9); k.poly([[-Math.tan(Math.PI / n) * q, q - 0.05], [Math.tan(Math.PI / n) * q, q - 0.05], [Math.tan(Math.PI / n) * (q + w), q + w], [-Math.tan(Math.PI / n) * (q + w), q + w]], [], 0.08); }, (i / n) * 360, -90); });
      const ring: P3[] = Array.from({ length: n + 1 }, (_, i) => { const a = ((i + 0.5) / n) * TAU, q = (r(ys) + w - 0.06) / Math.cos(Math.PI / n); return [Math.sin(a) * q, 0, Math.cos(a) * q]; });
      for (const a of ring.slice(0, n)) { wood(0.8).beam([a[0], 0, a[2]], [a[0], 1.02, a[2]], 0.09); k.hit(null, () => k.beam([a[0] * 0.96, -0.05, a[2] * 0.96], [a[0] * (r(ys - 1.3) / (r(ys) + w)), -1.35, a[2] * (r(ys - 1.3) / (r(ys) + w))], 0.12)); }
      for (let i = 0; i < n; i++) for (const y of [0.55, 1]) k.beam([ring[i]![0], y, ring[i]![2]], [ring[i + 1]![0], y, ring[i + 1]![2]], 0.07);
    });
    // turning cap with the tail pole
    const cap = r1 * 1.05, ch = r1 * 1.25;
    k.solid = 'wood'; wood(0.75).lathe([[r1 + 0.1, H - 0.08], [r1 + 0.28, H + 0.02], [r1 + 0.28, H + 0.22], [r1, H + 0.24]], 28, { crease: 10, solidSeg: 10 });
    k.tex('wood_planks_grey', { variation: 0.5 }, [0.6, 0.57, 0.55]).lathe([[cap + 0.22, H + 0.2], [cap * 0.96, H + ch * 0.36], [cap * 0.68, H + ch * 0.72], [cap * 0.3, H + ch * 0.96], [0, H + ch]], 28, { solidSeg: 12 });
    k.steel('#5b4a3a', 0.4).cyl([0, H + ch - 0.05, 0], [0, H + ch + 0.7, 0], 0.05, 0.02, 8); k.hit(null, () => k.box(0, H + ch + 0.55, -0.2, 0.02, 0.22, 0.5));
    const tail = 180 - 18; k.at(0, 0, 0, () => { wood(0.7).beam([0, H + 0.4, -r1], [0, 1.2, -r0 - 5.4], 0.24); for (const s of [-1, 1]) k.beam([s * r1 * 0.9, H + 0.3, -r1 * 0.4], [0, 1.5, -r0 - 5.1], 0.14); }, tail - 180);
    // shaft and sails
    const y = H + ch * 0.3, z = r1 + 1.15;
    k.solid = 'metal'; k.steel('#4a4038', 0.5).cyl([0, y, r1 * 0.5], [0, y + 0.02, z + 0.35], 0.24, 0.24, 14, { caps: true });
    const frame = new THREE.Matrix4().makeRotationX(-4 * DEG).setPosition(0, y, z), spin = new THREE.Matrix4(), phase = k.r(0, TAU), rpm = p.n('rpm');
    k.nodes.push({ animate: (t, out) => { out.multiplyMatrices(frame, spin.makeRotationZ(-(phase + (t * rpm * TAU) / 60))); } });
    k.node = 0; k.solid = 'wood';
    k.hit(null, () => k.steel('#4a4038', 0.5).box(0, 0, 0.02, 0.62, 0.62, 0.5, { bevel: 0.05 }));
    for (let b = 0; b < 4; b++) k.at(0, 0, b % 2 ? 0.16 : -0.1, () => {
      wood(0.8).beam([0, 0, 0], [0, S, 0], 0.24, 0.2);
      k.at(0, 0, 0, () => {
        const a = 1.7, L = S - 0.15, wd = S * 0.21, rows = Math.round((L - a) / 0.52);
        k.hit(null, () => {
          wood(0.95); for (let i = 0; i <= rows; i++) k.box(wd / 2 - 0.12, lerp(a, L, i / rows), 0.02, wd + 0.28, 0.06, 0.05);
          for (const x of [wd * 0.36, wd * 0.7, wd]) k.box(x, (a + L) / 2, 0.05, 0.06, L - a + 0.08, 0.045); k.box(-0.24, (a + L) / 2, 0.05, 0.05, L - a, 0.04);
          // canvas, reefed differently on every sail and patched
          const top = L - 0.1, low = lerp(a, L, [0, 0.12, 0, 0.3][b]!);
          k.matte(b === 2 ? '#d8c7a2' : '#e4d8bc', 0.12).grid(5, 14, (u, v) => { const q = Math.sin(u * Math.PI) * 0.16 * (0.6 + 0.4 * Math.sin(v * 9 + b)); return [lerp(0.06, wd, u), lerp(low, top, v), -0.04 - q]; }, { back: true });
        });
        k.cbox(wd / 2 - 0.1, (a + L) / 2, 0, wd + 0.3, L - a, 0.12, 'wood');
      }, -11);
    }, 0, 0, b * 90);
    k.node = undefined;
    // the first sail position leaves a way between sail and ground
    k.opening(0, y - S * 0.62, z, S * 0.7, S * 0.5);
  },
});

// ───────── tower sections

/** Steel tube with flanges at both ends, axis along local y, open. */
function section(k: Kit, r0: number, r1: number, L: number, y0 = 0): void {
  const t = 0.05, a = r0 - t, b = r1 - t;
  k.steel(WHITE, 0.05).lathe([[r0, y0], [r1, y0 + L]], 36, { solidSeg: 16 });
  k.steel('#c9cdcb', 0.07).lathe([[a, y0], [b, y0 + L]], 36, { inside: true, solidSeg: 16 });
  k.hit(null, () => {
    k.metal('#8f9496', 0.12).lathe([[a - 0.22, y0 + 0.14], [a - 0.22, y0], [r0, y0]], 36, { crease: 10 }); k.lathe([[a, y0 + 0.14], [a - 0.22, y0 + 0.14]], 36, { crease: 10 });
    k.lathe([[r1, y0 + L], [b - 0.22, y0 + L]], 36, { crease: 10 }); k.lathe([[b - 0.22, y0 + L], [b - 0.22, y0 + L - 0.14]].reverse() as P2[], 36, { crease: 10, inside: true });
    k.detail(90, () => {
      // weld seams, cable ladder, bolts of the flanges
      k.steel('#b3b8b6', 0.25); for (let i = 1; i < Math.round(L / 2.8); i++) { const y = y0 + (i / Math.round(L / 2.8)) * L, q = lerp(r0, r1, (y - y0) / L); k.lathe([[q + 0.004, y - 0.02], [q + 0.012, y], [q + 0.004, y + 0.02]], 36); k.lathe([[q - t - 0.004, y - 0.02], [q - t - 0.014, y], [q - t - 0.004, y + 0.02]], 36, { inside: true }); }
      k.metal('#aeb4b6'); for (const s of [-1, 1]) k.beam([s * 0.22, y0 + 0.3, -a + 0.16], [s * 0.22, y0 + L - 0.3, -b + 0.16], 0.05, 0.025); for (let i = 0; i < L / 0.6 - 1; i++) { const f = (i * 0.6 + 0.4) / L; k.box(0, y0 + f * L, -lerp(a, b, f) + 0.16, 0.44, 0.03, 0.03); }
      k.metal('#6d7274', 0.2); for (const [y, q] of [[y0 - 0.02, a - 0.11], [y0 + L + 0.02, b - 0.11]] as const) for (let i = 0; i < 40; i++) { const g = (i / 40) * TAU; k.box(Math.cos(g) * q, y, Math.sin(g) * q, 0.05, 0.05, 0.05); }
    });
  });
}
const lying = prefab({
  id: 'tower_section', en: 'Turbine tower section', tr: 'Türbin kule parçası', cat: 'industrial', tags: ['construction', 'gap', 'tunnel'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 22, 6, 32), num('radius', 'Radius (m)', 'Yarıçap (m)', 2.2, 1.4, 3, 0.1), num('taper', 'Taper', 'Daralma', 0.04, 0, 0.3, 0.02)],
  tex: [...TEX.plank],
  build(k, p) {
    const L = p.n('length'), r = p.n('radius'), r1 = r * (1 - p.n('taper')), y = r + 0.42;
    k.solid = 'metal';
    k.at(0, y, L / 2, () => section(k, r, r1, L), 0, -90);
    // cradles of steel with timber wedges
    for (const z of [-L * 0.34, L * 0.34]) k.at(0, 0, z, () => {
      k.steel('#c9961c', 0.35).box(0, 0.12, 0, r * 2.1, 0.26, 0.5, { bevel: 0.02 });
      for (const s of [-1, 1]) { k.at(s * r * 0.62, 0.46, 0, () => k.box(0, 0, 0, 0.9, 0.3, 0.46, { bevel: 0.02 }), 0, 0, s * 36); k.beam([s * r * 0.95, 0.2, 0], [s * r * 0.82, 1.1, 0], 0.22, 0.4); }
      k.hit(null, () => { k.tex('wood_planks_grey', {}, 0.9); for (const s of [-1, 1]) k.box(s * r * 0.98, 0.08, 0.55, 0.9, 0.16, 0.24); });
    });
    k.opening(0, y, L / 2, r * 1.85, r * 1.85); k.opening(0, y, -L / 2, r1 * 1.85, r1 * 1.85);
  },
});
/** Lower half of a tower: foundation, door, open flange on top with a deck just below it. */
const stump = prefab({
  id: 'tower_stump', en: 'Unfinished turbine tower', tr: 'Yarım türbin kulesi', cat: 'industrial', tags: ['construction', 'tower'],
  params: [num('height', 'Height (m)', 'Yükseklik (m)', 46, 10, 80), num('radius', 'Radius (m)', 'Yarıçap (m)', 2.4, 1.6, 3, 0.1)],
  tex: [...TEX.conc],
  build(k, p) {
    const H = p.n('height'), r0 = p.n('radius'), r1 = r0 - H * 0.0117, n = Math.max(2, Math.round(H / 15));
    k.hit('concrete', () => conc(k, 0.88).cyl([0, -0.6, 0], [0, 0.5, 0], r0 * 2.5, r0 * 2.1, 28, { capB: true }));
    k.solid = 'metal';
    for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; k.steel(WHITE, 0.05).lathe([[lerp(r0, r1, a), lerp(0.5, H, a)], [lerp(r0, r1, b), lerp(0.5, H, b)]], 36, { solidSeg: 14, shade: (_g, y) => lerp(0.86, 1, smooth(0.5, 6, y)) }); if (i) k.hit(null, () => k.metal('#a9aeb0', 0.1).lathe([[lerp(r0, r1, a) + 0.01, lerp(0.5, H, a) - 0.05], [lerp(r0, r1, a) + 0.05, lerp(0.5, H, a)], [lerp(r0, r1, a) + 0.01, lerp(0.5, H, a) + 0.05]], 36)); }
    k.metal('#8f9496', 0.12).lathe([[r1, H], [r1 - 0.3, H], [r1 - 0.3, H - 0.4]], 36, { crease: 10, solidSeg: 14 }); k.steel('#6d7375', 0.3).cyl([0, H - 0.5, 0], [0, H - 0.4, 0], r1 - 0.06, r1 - 0.06, 24, { capB: true });
    k.hit(null, () => { k.metal('#6d7274', 0.2); for (let i = 0; i < 36; i++) { const g = (i / 36) * TAU; k.cyl([Math.cos(g) * (r1 - 0.15), H, Math.sin(g) * (r1 - 0.15)], [Math.cos(g) * (r1 - 0.15), H + 0.22, Math.sin(g) * (r1 - 0.15)], 0.025, 0.025, 6, { capB: true }); } });
    k.at(0, 0.5, r0, () => { k.steel('#8d9492', 0.1).box(0, 1.3, 0.02, 0.95, 2.1, 0.12, { bevel: 0.02 }); }); steelStair(k, [0, 0.4, r0 + 1.6], [0, 0.95, r0 + 0.4], 1, { css: '#8d9492' });
  },
});

// ───────── parts on the ground

const chord = (t: number): number => (t < 0.2 ? lerp(1.9, 3.5, smooth(0.03, 0.2, t)) : lerp(3.5, 0.55, ((t - 0.2) / 0.8) ** 0.85));
const blade = prefab({
  id: 'rotor_blade', en: 'Rotor blade on stands', tr: 'Sehpada rotor kanadı', cat: 'industrial', tags: ['construction'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 42, 15, 70), bool('stripes', 'Red tip', 'Kırmızı uç', true)],
  build(k, p) {
    const L = p.n('length'), u = L / 43, lift = 1.9 * u;
    const at = (a: number, t: number): P3 => {
      const c = chord(t) * u, th = lerp(1, 0.17, smooth(0.02, 0.3, t)) * c, g = a * TAU, y = Math.sin(g) * (t > 0.08 ? 0.62 - 0.38 * Math.cos(g) * smooth(0.05, 0.25, t) : 1);
      return [(Math.cos(g) * 0.5 - 0.18 * smooth(0.05, 0.25, t)) * c, lift + y * 0.5 * th - t * t * 1.1 * u, (0.5 - t) * L];
    };
    const seg = (t0: number, t1: number, rows: number, css: string): void => { k.hit(null, () => k.steel(css, 0.03).grid(16, rows, (a, v) => at(1 - a, lerp(t0, t1, v)), { solid: false })); };
    if (p.b('stripes')) { seg(0, 0.8, 24, WHITE); seg(0.8, 0.87, 2, '#a5281f'); seg(0.87, 0.93, 2, WHITE); seg(0.93, 0.998, 3, '#a5281f'); } else seg(0, 0.998, 30, WHITE);
    k.hit(null, () => k.at(0, lift, L / 2 - 0.03, () => { k.matte('#1b1d1e').cyl([0, 0, 0], [0, 0, 0.02], 0.88 * u, 0.88 * u, 24, { capB: true, capA: true }); k.metal('#8f9496'); for (let i = 0; i < 28; i++) { const g = (i / 28) * TAU; k.cyl([Math.cos(g) * 0.92 * u, Math.sin(g) * 0.92 * u, 0], [Math.cos(g) * 0.92 * u, Math.sin(g) * 0.92 * u, 0.2], 0.02, 0.02, 6); } }));
    for (let i = 0; i < 10; i++) { const t = (i + 0.5) / 10, c = chord(t) * u; k.cbox(-0.12 * c, lift - t * t * 1.1 * u, (0.5 - t) * L, c, Math.max(0.12, lerp(1, 0.17, smooth(0.02, 0.3, t)) * c * 0.8), L / 10, 'plastic'); }
    // yellow frames under the root and two thirds out
    k.solid = 'metal';
    for (const t of [0.03, 0.66]) k.at(0, 0, (0.5 - t) * L, () => { const c = Math.max(1.5, chord(t) * u) * 0.66, h = lift - (t < 0.1 ? 0.95 * u : 0.55 * u); k.steel('#c9961c', 0.3).box(0, 0.09, 0, c * 2, 0.16, 0.9, { bevel: 0.02 }); for (const s of [-1, 1]) { k.beam([s * c * 0.9, 0.1, 0], [s * c * 0.62, h, 0], 0.14); k.beam([s * c * 0.9, 0.1, 0.38], [s * c * 0.62, h, 0], 0.08); } k.box(0, h, 0, c * 1.5, 0.12, 0.5); k.matte('#1d1f20').box(0, h + 0.09, 0, c * 1.4, 0.08, 0.5); });
  },
});
const nacelle = prefab({
  id: 'nacelle_ground', en: 'Nacelle on its transport frame', tr: 'Nakliye sehpasında nasel', cat: 'industrial', tags: ['construction'],
  params: [num('size', 'Size', 'Boyut', 1, 0.5, 1.6, 0.05)],
  build(k, p) {
    const u = p.n('size'), y = 2.6 * u, sec: [number, number, number, number][] = [[-7, 1.35, 1.35, 0.15], [-6.6, 1.7, 1.65, 0], [-1, 1.9, 1.9, 0], [2.4, 1.7, 1.7, 0], [3, 1.35, 1.35, 0]];
    const loop = (q: [number, number, number, number], v: number): P3 => { const a = v * TAU, c = Math.cos(a), s = Math.sin(a), e = 0.42; return [Math.sign(c) * Math.abs(c) ** e * q[1] * u, y + q[3] * u + Math.sign(s) * Math.abs(s) ** e * q[2] * u, q[0] * u]; };
    k.hit(null, () => { k.steel(WHITE, 0.05).grid(32, 4, (a, b) => loop(sec[Math.round(b * 4)]!, a)); k.box(0, y + 0.15 * u, -7 * u, 2.5 * u, 2.5 * u, 0.05); k.steel('#9ca3a3', 0.1).box(0, y + 2.15 * u, -5.4 * u, 1.2 * u, 0.6 * u, 1.6 * u, { bevel: 0.05 });
      k.matte('#26292b').cyl([0, y, 2.9 * u], [0, y, 3.04 * u], 1.25 * u, 1.25 * u, 24, { caps: true }); k.metal('#8f9496').cyl([0, y, 3 * u], [0, y, 3.5 * u], 0.62 * u, 0.62 * u, 20, { caps: true }); });
    k.cbox(0, y, -2 * u, 3.7 * u, 3.7 * u, 10 * u, 'metal');
    k.solid = 'metal'; k.steel('#c9961c', 0.35); for (const s of [-1, 1]) { k.box(s * 1.3 * u, 0.2, -2 * u, 0.3, 0.3, 9 * u, { bevel: 0.02 }); for (const z of [-5.5, 1.5]) k.box(s * 1.3 * u, 0.5, z * u, 0.34, 0.6, 0.5); } for (const z of [-5.5, -2, 1.5]) k.box(0, 0.2, z * u, 2.6 * u, 0.24, 0.24);
  },
});

// ───────── crawler crane

const crane = prefab({
  id: 'crawler_crane', en: 'Crawler crane', tr: 'Paletli vinç', cat: 'industrial', tags: ['construction', 'landmark', 'large'],
  params: [num('height', 'Hook height (m)', 'Kanca yüksekliği (m)', 84, 30, 130), num('reach', 'Reach (m)', 'Erişim (m)', 26, 12, 50), bool('load', 'Tower section on the hook', 'Kancada kule parçası', true), num('gap', 'Load above ground (m)', 'Yükün yerden yüksekliği (m)', 53, 5, 100), num('section', 'Length of the load (m)', 'Yükün boyu (m)', 20, 8, 30), color('color', 'Colour', 'Renk', '#c8501c'), seed(1)],
  build(k, p) {
    const top = p.n('height') + 9, reach = p.n('reach'), css = p.s('color'), foot: P3 = [0, 2.6, -1.9], tip: P3 = [0, top, -reach], back: P3 = [0, top * 0.42, reach * 0.62];
    k.solid = 'metal';
    for (const s of [-1, 1]) k.at(s * 3.5, 0, 0, () => track(k, 9.6, 1.5, 1.25));
    k.steel(DARK, 0.3).box(0, 1.05, 0, 6, 0.8, 3.4, { bevel: 0.06 }); k.cyl([0, 1.4, 0], [0, 1.9, 0], 1.5, 1.5, 24, { capB: true });
    k.steel(css, 0.12).box(0, 2.9, 2.2, 3.1, 1.9, 7.4, { bevel: 0.08 }); k.steel(DARK, 0.2).box(0, 3.95, 1.4, 2.4, 0.3, 4.6, { bevel: 0.05 });
    k.hit(null, () => k.detail(120, () => { for (const s of [-1, 1]) k.at(s * 1.56, 0, 0, () => { for (const z of [0.4, 2, 3.6]) k.decal('vent', -s * z, 2.95, 1.2, 0.9); }, s * 90); }));
    for (let i = 0; i < 5; i++) k.steel(i % 2 ? '#3b3f42' : '#43474a', 0.25).box(0, 2.35 + i * 0.62, 6.4, 5.6, 0.58, 1.7, { bevel: 0.04 });
    k.at(-2.3, 2.1, -1.6, () => windscreen(k, 1.3, 2, 1.9, css, 0.1, { rake: 0.12 }));
    // boom, mast and the ropes between them
    const paint = (): Kit => k.steel(css, 0.14); paint(); lattice(k, foot, tip, { w0: 2.3, w1: 1.7, bays: Math.round(top / 4), chord: 0.17, brace: 0.085, up: [0, 0, 1], far: 420, solidBrace: false });
    paint(); lattice(k, [0, 3.6, 1.2], back, { w0: 1.9, w1: 1.1, bays: Math.round(top / 9), chord: 0.15, brace: 0.08, up: [0, 0, 1], far: 420, solidBrace: false });
    k.steel('#2d3032', 0.2).box(0, top + 0.2, -reach - 0.2, 1.5, 1.3, 1.9, { bevel: 0.05 });
    k.hit(null, () => { k.metal('#3c4042', 0.1); for (const s of [-1, 1]) { k.tube([[s * 0.5, back[1], back[2]], [s * 0.6, top, -reach + 0.6]], 0.045, 6); k.tube([[s * 1.1, 4.2, 6], [s * 0.5, back[1], back[2]]], 0.05, 6); } });
    const y = p.n('height');
    k.hit(null, () => { k.metal('#33373a', 0.1); for (const s of [-1, 1]) k.tube([[s * 0.22, top - 0.4, -reach], [s * 0.18, y + 0.7, -reach]], 0.03, 5); });
    k.steel('#c9961c', 0.2).box(0, y + 0.2, -reach, 0.8, 1.2, 0.5, { bevel: 0.08 });
    if (p.b('load')) {
      const y0 = p.n('gap'), L = p.n('section'), r0 = 1.86, r1 = 1.7;
      k.at(0, 0, -reach, () => {
        section(k, r0, r1, L, y0);
        k.hit(null, () => { k.metal('#33373a', 0.1); for (let i = 0; i < 4; i++) { const a = (i / 4 + 0.125) * TAU; k.tube([[0, y - 0.3, 0], [Math.cos(a) * r1, y0 + L, Math.sin(a) * r1]], 0.03, 5); } });
        k.opening(0, y0 + L, 0, 3, 3, 0, -90); k.opening(0, y0, 0, 3.2, 3.2, 0, -90);
      });
    }
    k.light({ type: 'point', pos: [0, top + 1.2, -reach], color: '#ff3a22', intensity: 0.4, range: 12, bake: false }); k.hit(null, () => k.use(k.s.lamp('#ff3a22', 6)).cyl([0, top + 0.85, -reach], [0, top + 1.1, -reach], 0.12, 0.12, 10, { caps: true }));
  },
});

// ───────── combine harvester

const combine = prefab({
  id: 'combine', en: 'Combine harvester', tr: 'Biçerdöver', cat: 'vehicle', tags: ['farm', 'field'],
  params: [color('color', 'Colour', 'Renk', '#2f6b2f'), num('width', 'Header (m)', 'Tabla (m)', 7.6, 4, 12, 0.2), seed(1)],
  build(k, p) {
    const css = p.s('color'), W = p.n('width'), we = 0.16;
    k.solid = 'metal';
    for (const s of [-1, 1]) { k.at(s * 1.65, 0.98, -1.5, () => wheel(k, 0.98, 0.72, '#d8b93a', { lugs: 22 })); k.at(s * 1.4, 0.62, 2.9, () => wheel(k, 0.62, 0.42, '#d8b93a')); }
    k.steel(DARK, 0.25).box(0, 1.1, 0.6, 2.4, 0.7, 6, { bevel: 0.05 });
    // body with a skirt that rises to the back, tank on top, hood of the straw chopper
    k.hit(null, () => k.at(0, 0, 0, () => k.steel(css, we).poly([[-2.9, 1.5], [2.1, 1.5], [2.7, 2.2], [2.5, 3.3], [-1.6, 3.3], [-3.6, 3.05], [-4.6, 2.5], [-4.4, 1.9]], [], 2.9, { bevel: 0.09 }), 90));
    k.cbox(0, 2.4, 0.6, 2.9, 1.8, 6.8, 'metal');
    k.steel(css, we).box(0, 3.62, 0.2, 2.7, 0.62, 2.9, { bevel: 0.1 }); k.hit(null, () => { k.steel('#23262a', 0.1); for (const s of [-1, 1]) k.at(s * 1.2, 4.05, 0.2, () => k.box(0, 0, 0, 0.05, 0.55, 2.7), 0, 0, -s * 24); });
    k.hit(null, () => { k.steel('#d8b93a', 0.1); for (const s of [-1, 1]) k.box(s * 1.47, 1.72, 0.5, 0.03, 0.16, 5.6); k.steel(DARK, 0.3); for (const s of [-1, 1]) { k.box(s * 1.47, 2.5, 1.7, 0.04, 1, 1.5, { bevel: 0.01 }); k.box(s * 1.47, 2.5, -0.4, 0.04, 0.9, 1.7, { bevel: 0.01 }); } });
    k.hit(null, () => k.detail(80, () => { for (const s of [-1, 1]) k.at(s * 1.5, 0, 0, () => { k.decal('vent', -s * 1.7, 2.5, 1.3, 0.85); }, s * 90); }));
    k.at(0, 2.05, -2.5, () => windscreen(k, 1.9, 1.95, 1.7, css, 0.1, { rake: -0.12 })); k.at(-1.62, 0, -2.2, () => { ladder(k, 0, 0.6, 2.1, 0, { css: '#d8b93a' }); }, 90); railing(k, [[-1.75, 2.05, -1.7], [-1.75, 2.05, -3.1]], { h: 0.9, css: '#33373a' });
    for (const s of [-1, 1]) { lamp(k, s * 0.7, 4.12, -3.2, 0.24, 0.13, '#ffe9c4', 0); k.hit(null, () => { k.matte('#1d1f20').box(s * 1.35, 3.55, -3.5, 0.3, 0.5, 0.05); k.beam([s * 0.95, 3.9, -3.2], [s * 1.35, 3.75, -3.5], 0.035); }); }
    // unloading pipe folded back, exhaust, straw coming out behind
    k.steel(css, we).cyl([1.55, 3.35, -0.9], [1.75, 3.75, 4.9], 0.2, 0.2, 14, { caps: true }); k.steel(DARK, 0.2).cyl([1.76, 3.77, 4.9], [1.78, 3.35, 5.35], 0.2, 0.24, 14); k.steel('#5a5d5f', 0.4).cyl([-0.9, 3.6, 2], [-0.9, 4.4, 2], 0.08, 0.08, 10);
    k.hit(null, () => { for (let i = 0; i < 60; i++) k.matte(i % 2 ? '#c9a95e' : '#b4924a', 0).at(k.r(-0.8, 0.8), k.r(0.1, 2), k.r(3.9, 5.6), () => k.box(0, 0, 0, 0.012, 0.012, k.r(0.15, 0.4)), k.r(0, 360), k.r(-60, 60)); });
    // feeder house and header with reel, auger and knife
    k.steel(DARK, 0.25).beam([0, 1.75, -2.4], [0, 0.95, -4.2], 1.5, 0.7);
    k.at(0, 0, -4.5, () => {
      k.steel(css, we).box(0, 0.98, 0.18, W, 1.15, 0.12, { bevel: 0.02 }); k.box(0, 0.36, -0.35, W, 0.08, 1.2); for (const s of [-1, 1]) k.at(s * W / 2, 0, 0, () => k.steel(css, we).poly([[-0.3, 0.3], [-0.3, 1.5], [0.4, 1.3], [1.7, 0.55], [2, 0.25]], [], 0.07, { bevel: 0.015 }), 90);
      k.hit(null, () => { k.metal('#a8adaf', 0.1).cyl([-W / 2 + 0.1, 0.72, -0.18], [W / 2 - 0.1, 0.72, -0.18], 0.2, 0.2, 14); k.steel('#8c1f18', 0.1); });
      const node = k.nodes.length, spin = new THREE.Matrix4(), hub = new THREE.Vector3(0, 1.28, -0.95); k.nodes.push({ animate: (t, out) => { out.copy(spin.makeRotationX(-t * 2.6)).setPosition(hub.x, hub.y, hub.z - 4.5); } });
      k.node = node;
      k.hit(null, () => { k.at(0, 0, 4.5, () => { k.steel('#d8b93a', 0.15).cyl([-W / 2 + 0.15, 0, 0], [W / 2 - 0.15, 0, 0], 0.07, 0.07, 10); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, c: P3 = [0, Math.sin(a) * 0.62, Math.cos(a) * 0.62]; k.steel('#8c1f18', 0.2).beam([-W / 2 + 0.15, c[1], c[2]], [W / 2 - 0.15, c[1], c[2]], 0.06, 0.06); for (const x of [-W / 2 + 0.2, 0, W / 2 - 0.2]) k.beam([x, 0, 0], [x, c[1], c[2]], 0.05, 0.05); k.detail(50, () => { k.matte('#26292b'); for (let q = 0; q < W / 0.3; q++) k.box(-W / 2 + 0.3 + q * 0.3, c[1] - 0.12, c[2], 0.012, 0.24, 0.012); }); } }); });
      k.node = undefined;
      k.cbox(0, 0.9, -0.6, W, 1.5, 1.6, 'metal');
      k.hit(null, () => k.detail(50, () => { k.metal('#8f9496', 0.3); for (let q = 0; q < W / 0.15; q++) k.box(-W / 2 + 0.08 + q * 0.15, 0.3, -1, 0.04, 0.03, 0.2); }));
    });
  },
});

// ───────── telephone line

const pole = prefab({
  id: 'phone_pole', en: 'Telephone pole', tr: 'Telefon direği', cat: 'structure', tags: ['road', 'cable'],
  params: [num('span', 'Wire to the next pole (m, 0 = none)', 'Sonraki direğe tel (m, 0 = yok)', 46, 0, 80, 0.1), num('rise', 'Next pole is higher by (m)', 'Sonraki direk bu kadar yüksek (m)', 0, -20, 20, 0.05), num('turn', 'Direction of the wire (deg)', 'Telin yönü (derece)', 0, -45, 45, 0.5), seed(1)],
  tex: ['weathered_planks'],
  build(k, p) {
    const H = 8.2, S = p.n('span'), wood = (s: number): Kit => k.tex('weathered_planks', { variation: 0.4 }, [0.62 * s, 0.55 * s, 0.5 * s]);
    k.solid = 'wood'; k.at(0, 0, 0, () => wood(1).cyl([0, -0.8, 0], [0, H, 0], 0.15, 0.105, 12, { capB: true }), 0, k.r(-0.8, 0.8), k.r(-0.8, 0.8));
    wood(0.9).box(0, H - 0.55, 0.12, 1.7, 0.11, 0.09);
    k.hit(null, () => {
      k.metal('#7d8284', 0.3); for (const s of [-1, 1]) k.beam([s * 0.5, H - 0.6, 0.12], [0, H - 1.1, 0.12], 0.03);
      k.detail(120, () => { for (const x of [-0.75, 0.75, -0.3]) { k.steel('#d8dcd6', 0).cyl([x, H - 0.5, 0.12], [x, H - 0.34, 0.12], 0.045, 0.03, 8, { capB: true }); } });
      if (S) k.detail(260, () => { const a = p.n('turn') * DEG; k.metal('#2f3234', 0); for (const x of [-0.75, 0.75, -0.3]) k.tube(Array.from({ length: 11 }, (_, i): P3 => { const t = i / 10; return [x + Math.sin(a) * S * t, H - 0.34 + p.n('rise') * t - 4 * 0.75 * t * (1 - t), 0.12 - Math.cos(a) * S * t]; }), 0.011, 3); });
    });
  },
});

export const DEFS: PrefabDef[] = [pole, mill, lying, stump, blade, nacelle, crane, combine];
registerPrefabs(DEFS);
