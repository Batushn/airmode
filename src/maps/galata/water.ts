// The Golden Horn: quay, Galata Bridge, ferries, and the old city on the other side with its great mosques.
import type { PrefabParams } from '../../core/types';
import { arcPts, flag, num, type Build, type P2, type P3, type Surf, xform } from '../../world/prefabs/urban/lib/build';
import { def, pBool, pNum, pSeed } from '../../world/prefabs/urban/lib/def';
import { railing } from '../../world/prefabs/urban/lib/facade';
import { Windows } from '../../world/prefabs/urban/lib/glass';
import { loc, onBridge, SHORE, TOWER } from './plan';
import { minaret } from './street';

const glow = (b: Build, c = '#ffc173', k = 9): Surf => b.pal('#ffe6c0', 0.4, 0, { color: c, k });

/** Quay wall along x with its edge at z = 0, water on +Z. */
function quay(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 60), s = b.tex('concrete_wall_001', { tint: '#b7ad9c', scale: 2.4 }), cap = b.tex('concrete_wall_001', { tint: '#cfc6b6', scale: 1.8 }), flag0 = b.tex('concrete_pavers', { tint: '#b9afa0' }), iron = b.pal('#1d1f21', 0.55, 0.5), tyre = b.pal('#141414', 0.9); b.wear = (_x, y) => [0.8 * Math.exp(-Math.abs(y) / 0.7), 0.1];
  b.box(s, [L, 9.6, 3.2], [0, -2.95, -1.5], { c: 'concrete', skip: 'Y' }); b.quad(flag0, [-L / 2, 1.94, 0], [L / 2, 1.94, 0], [L / 2, 1.94, -3.1], [-L / 2, 1.94, -3.1]); const n = Math.round(L / 1.5); for (let i = 0; i < n; i++) b.box(cap, [L / n - 0.015, 0.36, 0.8], [-L / 2 + (L * (i + 0.5)) / n, 1.83, -0.28], { bevel: 0.03, tone: 0.9 + b.rng() * 0.18 }); b.wear = undefined;
  for (let x = -L / 2 + 5; x < L / 2; x += 10) { b.lathe(iron, [[0.22, 0], [0.22, 0.04], [0.14, 0.1], [0.12, 0.34], [0.22, 0.42], [0.2, 0.52], [0, 0.55]], [x, 2.0, -0.35], { seg: 14 }); b.ccyl('metal', 0.2, 0.5, [x, 2.25, -0.35]); b.lod(0, 120, () => b.tube(tyre, arcPts(x + 3, 0.95, 0.42, 0, 360, 14).slice(0, 14).map(([q, y]): P3 => [q, y, 0.24]), 0.14, { seg: 7, closed: true })); }
}

/** Galata Bridge. Origin on the water under its northern end, it runs along -Z. */
function bridge(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 330), W = 42, c0 = L / 2 - 40, c1 = L / 2 + 40, deckY = (t: number): number => (t < 0 ? 5.6 + t * 0.108 : 5.6 + 1.4 * Math.sin((Math.min(1, t / L)) * Math.PI)), tar = b.tex('clean_asphalt'), walk = b.tex('concrete_pavers'), steel = b.pal('#8fb0b3', 0.55, 0.25), white = b.pal('#d5dcdb', 0.6), conc = b.tex('concrete_wall_001', { tint: '#a9a79f', scale: 3 }), dark = b.pal('#2b3134', 0.6), rail = b.pal('#8d9296', 0.35, 0.9);
  const seg = (t0: number, t1: number, n: number, fn: (a: number, c: number, i: number) => void): void => { for (let i = 0; i < n; i++) fn(t0 + ((t1 - t0) * i) / n, t0 + ((t1 - t0) * (i + 1)) / n, i); };
  const strip = (s: Surf, x0: number, x1: number, up: number, t0: number, t1: number, n: number): void => seg(t0, t1, n, (a, c) => b.quad(s, [x0, deckY(a) + up, -a], [x1, deckY(a) + up, -a], [x1, deckY(c) + up, -c], [x0, deckY(c) + up, -c], { uv: [x0, a, x1, a, x1, c, x0, c] }));
  // Deck with pavements, four lanes and the tram in the middle
  const T0 = -30, T1 = L + 26; strip(tar, -16.4, 16.4, 0, T0, T1, 48); for (const g of [-1, 1]) { const a = g > 0 ? 16.4 : -21, c = g > 0 ? 21 : -16.4; strip(walk, a, c, 0.18, T0, T1, 48); seg(T0, T1, 48, (q, w) => { const x = g * 16.4; const lo = (t: number): P3 => [x, deckY(t) - 0.05, -t], hi = (t: number): P3 => [x, deckY(t) + 0.18, -t]; if (g > 0) b.quad(conc, lo(w), lo(q), hi(q), hi(w)); else b.quad(conc, lo(q), lo(w), hi(w), hi(q)); }); }
  strip(walk, -3.9, 3.9, 0.06, T0, T1, 40); for (const x of [-2.55, -1.1, 1.1, 2.55]) strip(rail, x - 0.035, x + 0.035, 0.085, T0, T1, 40); for (const x of [-10.2, 10.2]) seg(0, L, Math.round(L / 7), (a) => b.quad(white, [x - 0.07, deckY(a) + 0.02, -a], [x + 0.07, deckY(a) + 0.02, -a], [x + 0.07, deckY(a + 3) + 0.02, -a - 3], [x - 0.07, deckY(a + 3) + 0.02, -a - 3]));
  // Edge beams with the lattice railing
  for (const g of [-1, 1]) { const e = (t: number, up: number): P3 => [g * 20.95, deckY(t) + up, -t]; b.sweep(steel, [[-0.14, -1.0], [0.14, -1.0], [0.22, -0.1], [0.22, 0.24], [-0.14, 0.24]], Array.from({ length: 41 }, (_, i) => e((L * i) / 40, 0)), {}); b.tube(white, Array.from({ length: 41 }, (_, i) => e((L * i) / 40, 1.32)), 0.05, { seg: 6 }); b.tube(white, Array.from({ length: 41 }, (_, i) => e((L * i) / 40, 0.42)), 0.03, { seg: 5 });
    b.shadow(false, () => { b.lod(0, 110, () => seg(0, L, Math.round(L / 0.55), (a, c, i) => { b.tube(white, [e(a, 0.42), e(c, 1.3)], 0.018, { seg: 3, caps: false }); b.tube(white, [e(a, 1.3), e(c, 0.42)], 0.018, { seg: 3, caps: false }); if (i % 4 === 0) b.box(white, [0.1, 1.15, 0.1], e(a, 0.8), { skip: 'yY' }); })); b.lod(110, 500, () => seg(0, L, Math.round(L / 2.2), (a) => b.box(white, [0.1, 1.15, 0.1], e(a, 0.8), { skip: 'yY' }))); });
    seg(0, L, 12, (a, c) => b.cbar('metal', e(a, 1.0), e(c, 1.0), 0.06)); seg(0, L, 12, (a, c) => b.cbar('metal', e(a, 0.5), e(c, 0.5), 0.06));
    // Rods of the anglers, their buckets and stools
    b.lod(0, 90, () => seg(4, L - 4, Math.round(L / 2.3), (a, _c, i) => { if ((i * 7) % 5 > 2 || (a > c0 - 6 && a < c1 + 6)) return; const h = deckY(a) + 0.18, x = g * 20.8; b.tube(dark, [[x - g * 0.7, h + 0.85, -a], [x + g * 0.4, h + 1.45, -a - 0.1], [x + g * 3.1, h + 2.5 - (i % 3) * 0.3, -a - 0.3]], 0.011, { seg: 4 }); b.cyl(b.pal(['#c8462a', '#2f6fa0', '#dcdcd6'][i % 3]!, 0.6), [0.12, 0.15], 0.28, [x - g * 0.55, h + 0.14, -a + 0.4], { seg: 9 }); if (i % 2) b.box(b.pal('#3f5a48', 0.8), [0.35, 0.03, 0.35], [x - g * 1.0, h + 0.42, -a], {}); }));
  }
  // Under the deck: girders, piers, the lower gallery with its restaurants
  strip(dark, 20.9, -20.9, -1.05, 0, L, 24);
  for (const x of [-15, -7.5, 7.5, 15]) b.sweep(steel, [[-0.18, -0.55], [0.18, -0.55], [0.18, 0], [-0.18, 0]], Array.from({ length: 25 }, (_, i): P3 => [x, deckY((L * i) / 24) - 1.0, -(L * i) / 24]), {});
  const win = new Windows(b); let k = 0;
  for (const [t0, t1] of [[2, c0], [c1, L - 2]] as const) {
    const len = t1 - t0, m = (t0 + t1) / 2;
    for (let t = t0 + 6; t < t1; t += 22) for (const x of [-13, 13]) { b.cyl(conc, 1.3, 9, [x, -3.4, -t], { seg: 16 }); b.box(conc, [6, 1.0, 3], [x, 0.7, -t], { bevel: 0.1 }); b.ccyl('concrete', 1.3, 9, [x, -3.4, -t]); }
    for (const g of [-1, 1]) {
      b.box(conc, [15.5, 0.4, len], [g * 13.25, 1.15, -m], { c: 'concrete' }); b.box(walk, [6, 0.05, len], [g * 18, 1.37, -m], { skip: 'yxXzZ' });
      const bays = Math.round(len / 6.4); for (let i = 0; i < bays; i++) {
        const z = -(t0 + (len * (i + 0.5)) / bays), w = len / bays, h = deckY(-z) - 1.15 - 1.38, cz = ['#c03a2a', '#2a8f9c', '#d98a2a', '#3f7a4a'][(i + (g > 0 ? 1 : 0)) % 4]!;
        win.add(w - 0.4, h - 0.75, [g * 14.6, 1.4 + (h - 0.75) / 2, z], g * 90, { kind: 'shop', lit: true, glow: 0.42, panes: [3, 1], frame: '#4a3524', room: { size: [w, 3, 7], at: [w / 2, 1.4] } }); win.add(w - 0.4, h - 0.75, [g * 6.4, 1.4 + (h - 0.75) / 2, z], g * -90, { kind: 'shop', lit: (i + k++) % 3 !== 0, glow: 0.42, panes: [3, 1], frame: '#4a3524', room: { size: [w, 3, 7], at: [w / 2, 1.4] } });
        b.box(b.pal('#4a3524', 0.6), [8.1, h, 0.4], [g * 10.5, 1.38 + h / 2, z + w / 2], {}); b.box(b.pal('#3a2a1e', 0.6), [8.4, 1.1, w], [g * 10.5, 1.38 + h - 0.2, z], { skip: 'yYzZ' });
        b.plane(b.art(`gl-fish${i % 5}`, 384, 56, (q, x, y) => { q.fillStyle = '#12181b'; q.fillRect(0, 0, x, y); q.fillStyle = ['#ff8f5a', '#7fe3ee', '#ffd27a', '#ffffff', '#ff6d5a'][i % 5]!; q.font = `700 ${Math.round(y * 0.62)}px Arial, sans-serif`; q.fillText(['BALIK EKMEK', 'MEZE  RAKI', 'ÇAY  NARGİLE', 'DENİZ SOFRASI', 'BALIKÇI'][i % 5]!, x / 2, y / 2 + 2, x * 0.9); }, 'glow'), w * 0.62, w * 0.09, [g * 14.76, 1.38 + h - 0.4, z], [0, g * 90, 0]);
        b.box(b.pal(cz, 0.85), [1.5, 0.05, w - 0.7], [g * 15.3, 1.38 + h - 0.85, z], { rot: [0, 0, -g * 14] }); b.box(glow(b, '#ffbf70', 8), [0.05, 0.05, w * 0.8], [g * 17.4, 1.38 + h - 0.1, z]);
        b.box(steel, [0.32, h + 0.2, 0.32], [g * 20.6, 1.4 + h / 2, z + w / 2], { skip: 'yY', c: 'metal' }); b.lod(0, 80, () => { for (const o of [-1.4, 1.4]) { b.box(b.pal('#e9e4d8', 0.8), [0.85, 0.05, 0.85], [g * 18.8, 2.12, z + o]); b.box(dark, [0.07, 0.72, 0.07], [g * 18.8, 1.75, z + o]); for (const e of [-0.68, 0.68]) b.box(b.pal(cz, 0.8), [0.42, 0.45, 0.42], [g * 18.8, 1.62, z + o + e], { skip: 'y' }); b.box(glow(b, '#ffbf70', 6), [0.06, 0.1, 0.06], [g * 18.8, 2.2, z + o]); } });
        if (i % 3 === 1) b.light({ type: 'point', pos: [g * 18, 3.6, z], color: '#ffb060', intensity: 8, range: 16, bake: true, realtime: i % 6 === 1 });
      }
      b.cbox('concrete', [8.4, 4.4, len], [g * 10.5, 3.4, -m]); railing(b, white, [[g * 20.8, 1.38, -t0], [g * 20.8, 1.38, -t1]], 1.0, { style: 'rails', lod: 1, collide: false }); b.cbox('metal', [0.06, 1, len], [g * 20.8, 1.9, -m]);
    }
  }
  win.flush();
  // Bascule span: rounded girders over the channel, big piers, the four towers of the bridge keepers
  for (const g of [-1, 1]) for (const x of [-19, -9.5, 0, 9.5, 19]) b.extrude(steel, [[0, 0], [38, 0], [38, -0.5], [24, -0.75], [8, -1.7], [0, -2.2]], 0.35, [x, deckY(L / 2) - 1.15, -L / 2 + g * 40], { rot: [0, g > 0 ? 90 : -90, 0] });
  for (const g of [-1, 1]) { const z = -L / 2 + g * 46; b.box(conc, [44, 9, 12], [0, -0.9, z], { bevel: 0.3, c: 'concrete' }); for (const s of [-1, 1]) b.at([s * 24, 0, z], () => {
    b.box(steel, [5.4, 7.2, 1.2], [0, 6.6, 4.4], { bevel: 0.06, c: 'metal' }); b.box(steel, [5.4, 7.2, 1.2], [0, 6.6, -4.4], { bevel: 0.06, c: 'metal' }); b.box(steel, [5.4, 0.7, 10], [0, 3.35, 0], { bevel: 0.05, c: 'metal' });
    b.at([0, 10.1, 0], () => { for (const e of [-1, 1]) b.at([e * 2.7, 0, 0], () => b.extrude(steel, [[-5, 0], [-3.4, 0], ...arcPts(0, 0, 3.4, 180, 0, 14), [5, 0], [5, 4.6], [-5, 4.6]], 0.3, [0, -0.02, 0], { rot: [0, 90, 0] })); b.box(steel, [6.2, 0.5, 10.8], [0, 4.8, 0], { bevel: 0.08, c: 'metal' }); b.box(dark, [5, 0.1, 9.6], [0, 3.9, 0]); });
    const w2 = new Windows(b); for (const e of [-1, 1]) for (const q of [-3, 0, 3]) w2.add(2.6, 1.0, [e * 2.88, 13.9, q], e * 90, { lit: true, glow: 0.5, kind: 'office', frame: '#7f9fa2', panes: [2, 1] }); w2.flush(); b.box(glow(b, '#a8e6ff', 5), [5.8, 0.08, 0.1], [0, 14.5, 5.42]); b.cbox('metal', [5.4, 1.4, 10], [0, 14.2, 0]);
    b.light({ type: 'point', pos: [-s * 1, 9, 0], color: '#bfe6ff', intensity: 6, range: 16, bake: true });
  }); }
  // Lamps and wires of the tram
  seg(0, L, 12, (a) => { for (const g of [-1, 1]) b.at([g * 4.6, deckY(a), -a], () => { b.cyl(dark, [0.09, 0.06], 9, [0, 4.5, 0], { seg: 8 }); b.tube(dark, [[0, 8.6, 0], [g * 2.6, 9.0, 0]], 0.04, { seg: 5 }); b.box(glow(b, '#ffd9a8', 13), [0.8, 0.06, 0.24], [g * 2.7, 8.94, 0]); b.ccyl('metal', 0.09, 9, [0, 4.5, 0]); b.light({ type: 'point', pos: [g * 2.7, 8.4, 0], color: '#ffd2a0', intensity: 8, range: 19, bake: true }); b.tube(dark, [[0, 6.6, 0], [-g * 4.6, 6.4, 0]], 0.02, { seg: 4 }); }); });
  for (const x of [-1.8, 1.8]) b.tube(dark, Array.from({ length: 25 }, (_, i): P3 => [x, deckY((L * i) / 24) + 6.1, -(L * i) / 24]), 0.014, { seg: 4 });
  // Cars and yellow taxis on the four lanes
  for (let i = 0; i < 18; i++) { const lane = i % 4, dir = lane < 2 ? 1 : -1, x = [7.0, 13.2, -7.0, -13.2][lane]!, v = 9 + (lane % 2 ? 0 : 3), span = L + 50, s0 = ((i * 0.618) % 1) * span, paint = i % 3 === 0 ? '#e0a516' : ['#c9ccd0', '#23272c', '#7c1f1c', '#e4e2dc', '#3b4a5e'][i % 5]!, bus = i % 9 === 4; b.ghost(() => b.node((t, o) => { const s = (s0 + t * v) % span - 25, q = dir > 0 ? s : L - s, sl = (Math.atan2(deckY(q - dir) - deckY(q + dir), 2) * 180) / Math.PI; o.copy(xform([x, deckY(q), -q], [-sl, dir > 0 ? 0 : 180, 0])); }, () => {
    const p = b.pal(paint, 0.3), gl = b.pal('#0d1318', 0.08), w = bus ? 2.45 : 1.76, l = bus ? 11 : 4.3, h = bus ? 1.1 : 0.62; b.box(bus ? b.pal('#c8372c', 0.35) : p, [w, h, l], [0, 0.32 + h / 2, 0], { bevel: 0.12 }); if (bus) { b.box(b.pal('#20262b', 0.1, 0, { color: '#ffe0b0', k: 0.9 }), [w - 0.06, 1.1, l - 0.1], [0, 1.95, 0]); b.box(b.pal('#e4e2dc', 0.4), [w, 0.35, l], [0, 2.65, 0], { bevel: 0.1 }); }
    else { b.box(gl, [w - 0.2, 0.46, 2.2], [0, 1.14, 0.2], { bevel: 0.14 }); b.box(p, [w - 0.32, 0.07, 1.6], [0, 1.4, 0.2], { bevel: 0.03 }); if (i % 3 === 0) b.box(glow(b, '#ffd27a', 5), [0.5, 0.14, 0.16], [0, 1.5, 0.1]); }
    for (const e of [-1, 1]) { for (const z of [-l * 0.31, l * 0.31]) b.cyl(b.pal('#0d0e10', 0.8), 0.32, 0.2, [e * (w / 2 - 0.1), 0.32, z], { rot: [0, 0, 90], seg: 12 }); b.box(glow(b, '#fff0d6', 13), [0.34, 0.13, 0.05], [e * (w / 2 - 0.3), 0.72, -l / 2 - 0.01]); b.box(glow(b, '#ff1c10', 6), [0.34, 0.12, 0.05], [e * (w / 2 - 0.3), 0.78, l / 2 + 0.01]); }
  })); }
  // The tram, two cars coupled
  if (flag(p, 'tram', true)) for (const dir of [1, -1]) { const span = L + 40; b.node((t, o) => { const s = ((t * 8 + (dir > 0 ? 0 : 150)) % span) - 20, q = dir > 0 ? s : L - s; o.copy(xform([dir * 1.83, deckY(q) + 0.09, -q], [0, dir > 0 ? 0 : 180, 0])); }, () => { const wh = b.pal('#d9dee2', 0.35), bl = b.pal('#1f4f86', 0.35); b.box(wh, [2.5, 1.0, 29], [0, 0.85, 0], { bevel: 0.15 }); b.box(wh, [2.5, 0.5, 29], [0, 3.05, 0], { bevel: 0.2 }); b.box(bl, [2.52, 0.24, 28.6], [0, 1.3, 0]); b.box(dark, [2.1, 0.3, 26], [0, 0.3, 0]); b.box(dark, [2.44, 1.5, 0.3], [0, 2.1, -13.6]); const w = new Windows(b); for (const e of [-1, 1]) for (let i = 0; i < 9; i++) w.add(2.95, 1.45, [e * 1.24, 2.1, -12 + i * 3], e * 90, { kind: 'cabin', lit: true, glow: 0.4, frame: '#20262c', room: { size: [29, 2.3, 2.4], at: [2 + i * 3, 1.5] } }); w.add(2.2, 1.35, [0, 2.1, -14.52], 180, { kind: 'cabin', lit: true, glow: 0.4, frame: '#20262c' }); w.flush(); for (const e of [-0.8, 0.8]) { b.box(glow(b, '#fff2dc', 16), [0.3, 0.12, 0.04], [e, 0.95, -14.52]); b.box(glow(b, '#ff2a18', 5), [0.3, 0.1, 0.04], [e, 0.95, 14.52]); } b.cbox('metal', [2.5, 3, 29], [0, 1.8, 0]); }); }
  b.cmesh('asphalt', (q) => { const s = q.pal('#fff'), n = 26; for (let i = 0; i < n; i++) { const a = T0 + ((T1 - T0) * i) / n, c = T0 + ((T1 - T0) * (i + 1)) / n; q.quad(s, [-21, deckY(a) + 0.1, -a], [21, deckY(a) + 0.1, -a], [21, deckY(c) + 0.1, -c], [-21, deckY(c) + 0.1, -c]); if (a >= 0 && c <= L) q.quad(s, [21, deckY(a) - 1.15, -a], [-21, deckY(a) - 1.15, -a], [-21, deckY(c) - 1.15, -c], [21, deckY(c) - 1.15, -c]); } for (const x of [-21, 21]) for (let i = 0; i < 12; i++) { const a = (L * i) / 12, c = (L * (i + 1)) / 12; q.quad(s, [x, deckY(a) - 1.15, -a], [x, deckY(c) - 1.15, -c], [x, deckY(c) + 0.2, -c], [x, deckY(a) + 0.2, -a]); } });
  // Walls under the ramp on the quay
  for (const g of [-1, 1]) for (let i = 0; i < 6; i++) { const a = -30 + i * 5, c = a + 5; const q: [P3, P3, P3, P3] = [[g * 21, 0, -a], [g * 21, 0, -c], [g * 21, deckY(c) + 0.18, -c], [g * 21, deckY(a) + 0.18, -a]]; if (g > 0) b.quad(conc, ...q); else b.quad(conc, q[1], q[0], q[3], q[2]); } b.box(conc, [42, 6, 1], [0, 2.2, 0.4], { skip: 'yY', c: 'concrete' });
}

/** Ferry of the city lines: black hull, white decks, yellow funnel. */
function ferry(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 48), R = num(p, 'circle', 0), v = 4.2, seed = num(p, 'seed', 1), body = (): void => {
    const hull = b.pal('#15191d', 0.45), red = b.pal('#6e1f1a', 0.6), wh = b.pal('#dfe2e0', 0.42), wood = b.timber('#9a6a40'), dk = b.pal('#6f7c74', 0.75), yel = b.pal('#d9a321', 0.4), B = 5.2, plan = (k: number, y: number): P2[] => { const o: P2[] = []; for (let i = 0; i <= 14; i++) { const u = i / 14, w = B * k * Math.sin(Math.min(1, u * 2.1 + 0.02) * Math.PI / 2) ** 0.75 * (u > 0.82 ? 1 - ((u - 0.82) / 0.18) ** 2 * 0.45 : 1); o.push([w, -L / 2 - (y > 0 ? y * 0.35 * (1 - Math.min(1, u * 5)) : 0) + u * L]); } return [...o, ...[...o].reverse().map(([x, z]): P2 => [-x, z])]; };
    const loft = (s: Surf, y0: number, k0: number, y1: number, k1: number): void => { const a = plan(k0, y0), c = plan(k1, y1); for (let i = 0; i < a.length; i++) { const j = (i + 1) % a.length; b.quad(s, [a[j]![0], y0, a[j]![1]], [a[i]![0], y0, a[i]![1]], [c[i]![0], y1, c[i]![1]], [c[j]![0], y1, c[j]![1]]); } };
    const deck = (s: Surf, y: number, k: number): void => { const a = plan(k, y); b.extrude(s, a.map(([x, z]): P2 => [x, -z]), 0.1, [0, y, 0], { rot: [-90, 0, 0] }); };
    loft(red, -1.4, 0.8, 0.15, 0.94); loft(hull, 0.15, 0.94, 1.5, 1); loft(wh, 1.5, 1, 2.6, 1.04); deck(dk, 1.6, 0.99);
    const w = new Windows(b), house = (y: number, h: number, z0: number, z1: number, bw: number, n: number): void => { b.box(wh, [bw, h, z1 - z0], [0, y + h / 2, (z0 + z1) / 2], { bevel: 0.12 }); for (const e of [-1, 1]) for (let i = 0; i < n; i++) w.add((z1 - z0) / n - 0.5, h * 0.5, [e * (bw / 2 + 0.02), y + h * 0.56, z0 + ((z1 - z0) * (i + 0.5)) / n], e * 90, { kind: 'cabin', lit: true, glow: 0.4, frame: '#6a4a30', panes: [2, 1], room: { size: [z1 - z0, 2.4, bw], at: [((z1 - z0) * (i + 0.5)) / n, 1.5] } }); w.add(bw * 0.7, h * 0.45, [0, y + h * 0.58, z0 - 0.02], 180, { kind: 'cabin', lit: true, glow: 0.4, frame: '#6a4a30', panes: [4, 1] }); w.add(bw * 0.7, h * 0.45, [0, y + h * 0.58, z1 + 0.02], 0, { kind: 'cabin', lit: true, glow: 0.4, frame: '#6a4a30', panes: [4, 1] }); };
    house(1.7, 2.7, -L * 0.34, L * 0.38, 9.4, 11); b.box(wood, [9.7, 0.1, L * 0.76], [0, 4.45, L * 0.02], { bevel: 0.03 }); b.cbox('metal', [9.7, 0.14, L * 0.76], [0, 4.45, L * 0.02]); house(4.5, 2.5, -L * 0.24, L * 0.2, 7.6, 8); b.box(wh, [9.2, 0.14, L * 0.66], [0, 7.1, L * 0.06], { bevel: 0.04 }); house(7.2, 2.3, -L * 0.23, -L * 0.13, 5.2, 2); b.box(wh, [6, 0.12, L * 0.13], [0, 9.6, -L * 0.18], { bevel: 0.03 });
    for (const e of [-1, 1]) for (let i = 0; i < 7; i++) b.box(wh, [0.12, 2.5, 0.12], [e * 4.35, 5.8, L * (0.22 + i * 0.027)], { skip: 'yY' }); railing(b, wh, [[-4.7, 4.5, -L * 0.3], [-4.95, 4.5, L * 0.36], [4.95, 4.5, L * 0.36], [4.7, 4.5, -L * 0.3], [-4.7, 4.5, -L * 0.3]], 1.0, { style: 'rails', lod: 1, collide: false }); railing(b, wh, [[-4.4, 7.17, -L * 0.08], [-4.4, 7.17, L * 0.38], [4.4, 7.17, L * 0.38], [4.4, 7.17, -L * 0.08]], 1.0, { style: 'rails', lod: 1, collide: false });
    for (let i = 0; i < 6; i++) b.box(wood, [6.4, 0.08, 0.45], [0, 7.6, L * (0.1 + i * 0.045)]); b.lathe(yel, [[1.5, 7.1], [1.35, 11.2]], [0, 0, L * 0.02], { seg: 18 }); b.lathe(b.pal('#101214', 0.6), [[1.36, 11.2], [1.32, 12.1], [1.1, 12.1], [1.1, 11.6]], [0, 0, L * 0.02], { seg: 18 }); b.cyl(wh, [0.12, 0.05], 7, [0, 12.6, -L * 0.17], { seg: 7 }); b.box(glow(b, '#ffffff', 18), [0.2, 0.25, 0.2], [0, 15.6, -L * 0.17]); b.box(glow(b, '#ff3322', 14), [0.12, 0.2, 0.3], [-3.05, 9.2, -L * 0.2]); b.box(glow(b, '#30ff70', 14), [0.12, 0.2, 0.3], [3.05, 9.2, -L * 0.2]);
    for (const e of [-1, 1]) for (let i = 0; i < 9; i++) { b.box(glow(b, '#ffd79e', 9), [0.24, 0.05, 0.24], [e * 4.5, 6.98, L * (-0.2 + i * 0.065)]); if (i % 2) b.tube(b.pal('#d8451f', 0.5), arcPts(L * (-0.2 + i * 0.065), 5.0, 0.3, 0, 360, 10).slice(0, 10).map(([z, y]): P3 => [e * 5.0, y, z]), 0.055, { seg: 5, closed: true }); }
    w.flush(); b.cbox('metal', [10, 4.4, L * 0.92], [0, 2.2, 0]); b.cbox('metal', [7.6, 2.6, L * 0.44], [0, 5.8, -L * 0.02]); b.cbox('metal', [9.2, 0.16, L * 0.66], [0, 7.1, L * 0.06]); b.cbox('metal', [5.2, 2.4, L * 0.1], [0, 8.4, -L * 0.18]); b.ccyl('metal', 1.4, 5, [0, 9.6, L * 0.02]);
  };
  b.node((t, o) => { if (R <= 0) { o.copy(xform([0, 0.05 * Math.sin(t * 0.6 + seed), 0], [0.2 * Math.sin(t * 0.5), 0, 0.7 * Math.sin(t * 0.43 + seed)])); return; } const a = seed + (t * v) / R; o.copy(xform([Math.cos(a) * R, 0.04 * Math.sin(t * 0.7), Math.sin(a) * R], [0, (-a * 180) / Math.PI + 180, 1.2])); }, body);
  if (R <= 0) { b.light({ type: 'point', pos: [6, 5, 0], color: '#ffd29a', intensity: 5, range: 15, bake: true }); b.light({ type: 'point', pos: [-6, 5, 8], color: '#ffd29a', intensity: 5, range: 15, bake: true }); }
}

/** Great mosque: prayer hall, dome with half domes on two or four sides, buttress turrets, court, minarets. Light falls on it from below. */
interface Great { at: [number, number]; y: number; k: number; yaw: number; sides: 2 | 4; minarets: [x: number, z: number, h: number, balconies: number][]; warm: string; dim?: number }
function mosque(b: Build, m: Great): void {
  const dim = m.dim ?? 1, st = (k: number): Surf => b.pal('#8e8372', 0.9, 0, { color: m.warm, k: k * dim }), lead = b.pal('#4d5b68', 0.6, 0.25), leadLit = b.pal('#55636f', 0.6, 0.2, { color: m.warm, k: 0.05 * dim }), win = b.pal('#ffe2b0', 0.5, 0, { color: '#ffbe6a', k: 1.5 * dim }), K = m.k;
  const dome = (r: number, x: number, y: number, z: number, s: Surf = lead): void => { b.lathe(s, [...Array.from({ length: 5 }, (_, i): P2 => { const a = (i / 4) * Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r * 0.86]; })], [x, y, z], { seg: r > 6 ? 16 : 8, sharp: 80 }); };
  const block = (w: number, h: number, d: number, x: number, y: number, z: number, k: number): void => { b.box(st(k * 0.55), [w, h * 0.45, d], [x, y + h * 0.225, z], { skip: 'yY' }); b.box(st(k), [w, h * 0.55, d], [x, y + h * 0.725, z], { skip: 'y' }); };
  b.at([m.at[0], m.y, m.at[1]], () => {
    const S = 26 * K, R = 13.2 * K; block(S * 2.1, 15 * K, S * 2.0, 0, 0, 0, 0.32); block(S * 1.55, 9 * K, S * 1.55, 0, 15 * K, 0, 0.42);
    b.lathe(st(0.62), [[R * 1.12, 27 * K], [R * 1.12, 31.4 * K], [R * 1.02, 32 * K]], [0, 0, 0], { seg: 24 }); for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; b.box(win, [1.3 * K, 2.7 * K, 0.3], [Math.sin(a) * R * 1.13, 29.2 * K, Math.cos(a) * R * 1.13], { rot: [0, (a * 180) / Math.PI, 0] }); } dome(R * 1.05, 0, 31.8 * K, 0, leadLit); b.cyl(b.pal('#c99a3c', 0.3, 0.9), [0.35 * K, 0.05], 4.5 * K, [0, 44.8 * K, 0], { seg: 5 });
    for (let s = 0; s < 4; s++) b.at([0, 0, 0], () => { if (m.sides === 4 || s % 2 === 0) { dome(R * 0.98, 0, 22.5 * K, R * 0.98); for (const e of [-1, 1]) dome(R * 0.42, e * R * 0.95, 18.5 * K, R * 1.62); } else { b.extrude(st(0.85), arcPts(0, 0, R * 0.98, 0, 180, 14), 1.5, [0, 18 * K, S * 0.78], {}); b.extrude(win, arcPts(0, 0, R * 0.62, 0, 180, 10), 0.4, [0, 18.6 * K, S * 0.78 + 0.9], {}); } for (const e of [-1, 1]) { b.cyl(st(0.4), 2.3 * K, 9 * K, [e * S * 0.77, 21 * K, S * 0.77], { seg: 8 }); dome(2.6 * K, e * S * 0.77, 25.5 * K, S * 0.77); } for (let i = 0; i < 9; i++) for (const y of [4.5, 10.5]) b.box(win, [1.3 * K, 3 * K, 0.3], [((i - 4) / 4.5) * S * 0.98, y * K, S * 1.03], { skip: 'zyYxX' }); }, [0, s * 90, 0]);
    block(S * 2.0, 9 * K, S * 1.5, 0, 0, S * 1.78, 0.26); for (let i = 0; i < 7; i++) for (const z of [1.15, 2.42]) dome(3.1 * K, ((i - 3) / 3.4) * S * 0.95, 9 * K, S * z);
    for (const [x, z, h, n] of m.minarets) minaret(b, [x * S, 0, z * S], h * K, 1.75 * K, n, st(0.62), lead, b.pal('#fff0cc', 0.5, 0, { color: '#ffd08a', k: 1.5 * dim }), 8);
  }, [0, m.yaw, 0]);
}
/** The old city across the water, seen from the tower in its true directions. Everything is in map coordinates, so the object stands at the origin. */
const SKYLINE: Great[] = (() => {
  const from = (deg: number, d: number): [number, number] => { const a = (deg * Math.PI) / 180; return [TOWER[0] + Math.sin(a) * d, TOWER[1] - Math.cos(a) * d]; }, w = '#ff9d3f', four = (h: number, g: number, n: number, k: number): Great['minarets'] => [[-1.05, 1.02, h, n], [1.05, 1.02, h, n], [-1.05, 2.55, g, k], [1.05, 2.55, g, k]];
  return [
    { at: from(219.4, 940), y: 47, k: 1.18, yaw: 38, sides: 2, minarets: four(76, 56, 3, 2), warm: w }, // Süleymaniye, 53 m to the dome, minarets of 76 and 56 m
    { at: from(194, 660), y: 3.5, k: 0.82, yaw: 24, sides: 4, minarets: [[-1.05, 1.05, 62, 3], [1.05, 1.05, 62, 3]], warm: '#ffb05a' }, // Yeni Cami on the shore
    { at: from(207.5, 690), y: 11, k: 0.42, yaw: 24, sides: 4, minarets: [[1.1, 1.05, 70, 1]], warm: w }, // Rüstem Paşa
    { at: from(174.6, 1500), y: 30, k: 1.05, yaw: 30, sides: 4, minarets: [...four(64, 64, 3, 3), [-1.05, -1.0, 64, 3], [1.05, -1.0, 64, 3]], warm: '#ffc27a', dim: 0.6 }, // Blue Mosque with six
    { at: from(165.2, 1290), y: 34, k: 1.12, yaw: 30, sides: 2, minarets: [[-1.15, 1.1, 60, 1], [1.15, 1.1, 60, 1], [-1.15, -1.1, 60, 1], [1.15, -1.1, 60, 1]], warm: '#ff9b52', dim: 0.6 }, // Hagia Sophia
    { at: from(190, 1230), y: 44, k: 0.66, yaw: 34, sides: 4, minarets: [[-1.05, 1.05, 62, 2], [1.05, 1.05, 62, 2]], warm: w, dim: 0.7 }, // Nuruosmaniye
  ];
})();
const SHORELINE: P2[] = [[-2200, 60], [-1300, 235], [-820, 345], [-420, 398], [-150, 396], [60, 420], [300, 420], [560, 396], [700, 430], [840, 560], [900, 800], [860, 1300], [500, 1900], [-300, 2300], [-1600, 2200], [-2600, 1500]];
/** Ridge of the peninsula: Süleymaniye in the west, a saddle, Topkapı above the point. */
const relief = (x: number, z: number): number => { const inland = Math.max(0, z - (x < -420 ? 398 + (x + 420) * -0.42 * -1 * -1 * 0.3 : 402)), up = Math.min(1, inland / 260), e = up * up * (3 - 2 * up), g = (cx: number, cz: number, r: number, h: number): number => h * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r)); return 2 + e * (24 + g(-600, 620, 330, 26) + g(-1300, 400, 420, 24) + g(150, 1150, 460, 14) + g(560, 760, 260, 14) + 3 * Math.sin(x * 0.011) * Math.sin(z * 0.013 + 1)); };
function oldCity(b: Build): void {
  const r = b.ctx.rng(1453), inPoly = (x: number, z: number): boolean => { let c = false; for (let i = 0, j = SHORELINE.length - 1; i < SHORELINE.length; j = i++) { const [p, q] = SHORELINE[i]!, [u, v] = SHORELINE[j]!; if (q > z !== v > z && x < ((u - p) * (z - q)) / (v - q) + p) c = !c; } return c; };
  const land = b.pal('#232b22', 0.95), quayS = b.pal('#5e5a50', 0.9); b.shadow(false, () => b.ghost(() => {
    // The land as strips from the shore to the back of the peninsula
    const front = SHORELINE.slice(0, 11), at = (u: number): P2 => { const q = u * (front.length - 1), i = Math.min(front.length - 2, Math.floor(q)), t = q - i; return [front[i]![0] + (front[i + 1]![0] - front[i]![0]) * t, front[i]![1] + (front[i + 1]![1] - front[i]![1]) * t]; };
    const N = 80, M = 16, v3 = (i: number, j: number): P3 => { const [x, z] = at(i / N), w = (j / M) ** 1.5, cx = -300 + (x + 300) * 0.5, X = x + (cx - x) * w, Z = z + (1900 - z) * w; return [X, j ? relief(X, Z) : 1.8, Z]; };
    b.grid(land, N, M, (u, v) => v3(Math.round(u * N), Math.round(v * M)), { double: true });
    for (let i = 0; i < N; i++) { const a = v3(i, 0), c = v3(i + 1, 0); b.quad(quayS, [c[0], -3, c[2]], [a[0], -3, a[2]], a, c, {}); b.quad(quayS, [a[0], -3, a[2]], [c[0], -3, c[2]], c, a, {}); }
    // Houses: small dark blocks with a few lit windows, tighter near the water, none on the hills of the great mosques and in the gardens of the palace
    const walls = ['#6f665b', '#5d5a57', '#7a6c5a', '#54565a', '#6a5a50', '#827766'].map((c) => b.pal(c, 0.95)), roofs = [b.pal('#5a3a30', 0.95), b.pal('#4b4a49', 0.95), b.pal('#6a4334', 0.95)], lights = [b.pal('#ffdfae', 0.5, 0, { color: '#ffb75e', k: 2.2 }), b.pal('#ffdfae', 0.5, 0, { color: '#ffd9a0', k: 1.6 }), b.pal('#dfeaff', 0.5, 0, { color: '#cfe2ff', k: 1.5 })], street = b.pal('#ffdfae', 0.5, 0, { color: '#ff9c3c', k: 9 }), tree = [b.pal('#1b2618', 0.95), b.pal('#222e1c', 0.95)];
    for (let i = 0, made = 0; i < 9000 && made < 1500; i++) {
      const x = -1500 + r() * 2500, z = 385 + r() ** 1.6 * 950; if (!inPoly(x, z) || !inPoly(x, z - 14)) continue; if (Math.abs(x + 155) < 26 && z < 470) continue; let shut = false; for (const m of SKYLINE) if (Math.hypot(x - m.at[0], z - m.at[1]) < 74 * m.k) shut = true; if (shut) continue;
      const y = relief(x, z), park = x > 300 + (z - 400) * 0.1, yaw = r() * 40 - 20; if (park && r() < 0.86) { if (r() < 0.5) { const h = 9 + r() * 9; b.at([x, y, z], () => b.lathe(tree[made % 2]!, [[1, 0], [h * 0.42, h * 0.35], [h * 0.36, h * 0.72], [0, h]], [0, 0, 0], { seg: 6, flat: true })); made++; } continue; }
      const w = 9 + r() * 15, d = 9 + r() * 9, h = 9 + r() * 9 + (z < 440 ? 4 : 0), flat = r() < 0.6; made++;
      b.at([x, y, z], () => { b.box(walls[made % 6]!, [w, h + 6, d], [0, h / 2 - 3, 0], { skip: flat ? 'yZ' : 'yYZ' }); if (!flat) { b.quad(roofs[made % 3]!, [-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h + 3, 0], [-w / 2, h + 3, 0]); b.quad(roofs[made % 3]!, [w / 2, h, -d / 2], [-w / 2, h, -d / 2], [-w / 2, h + 3, 0], [w / 2, h + 3, 0]); } const n = 2 + Math.floor(r() * 6); for (let q = 0; q < n; q++) { const f = Math.floor(r() * (h / 3)), c = Math.floor(r() * (w / 2.6)); b.plane(lights[Math.floor(r() * 2.5)]!, 1.3, 1.5, [-w / 2 + 1.6 + c * 2.5, f * 3 + 1.9, -d / 2 - 0.06], [0, 180, 0]); } }, [0, yaw, 0]);
      if (made % 5 === 0) b.box(street, [0.7, 0.7, 0.7], [x + w * 0.7, y + 7, z - d]);
    }
    for (let i = 0; i < 90; i++) { const [x, z] = at(0.12 + (i / 90) * 0.66); b.box(street, [0.55, 0.55, 0.55], [x, 8.5, z + 5]); b.box(b.pal('#3a3d40', 0.7), [0.16, 7, 0.16], [x, 5, z + 5]); } // lamps along the shore road
    for (const m of SKYLINE) { mosque(b, { ...m, y: Math.max(m.y - 6, relief(...m.at)) }); for (let i = 0; i < 26; i++) { const a = r() * 6.3, q = (62 + r() * 24) * m.k, h = 9 + r() * 8, x = m.at[0] + Math.cos(a) * q, z = m.at[1] + Math.sin(a) * q; b.at([x, relief(x, z) - 1, z], () => b.lathe(tree[i % 2]!, [[1, 0], [h * 0.4, h * 0.35], [h * 0.3, h * 0.75], [0, h]], [0, 0, 0], { seg: 6, flat: true })); } }
    // Topkapı: long roofs, chimneys of the kitchens and the Tower of Justice; Beyazıt tower beside Süleymaniye
    { const st = b.pal('#8e8372', 0.9, 0, { color: '#ff9d48', k: 0.13 }), ld = b.pal('#4d5b68', 0.6, 0.25), x = TOWER[0] + Math.sin((154 * Math.PI) / 180) * 1010, z = TOWER[1] - Math.cos((154 * Math.PI) / 180) * 1010, y = relief(x, z) + 5; for (let i = 0; i < 9; i++) { b.box(st, [34, 9, 16], [x - 130 + i * 36, y + 2 + (i % 3) * 2, z + (i % 2) * 14], {}); b.lathe(ld, arcPts(0, 0, 8, 0, 90, 5).map(([p, q]): P2 => [p, q * 0.7]), [x - 130 + i * 36, y + 6.5 + (i % 3) * 2, z + (i % 2) * 14], { seg: 12 }); } for (let i = 0; i < 10; i++) b.cyl(st, [1.7, 1], 12, [x + 60 + i * 9, y + 12, z + 8], { seg: 6 }); b.box(st, [7, 30, 7], [x - 12, y + 15, z], {}); b.cyl(ld, [5, 0.2], 14, [x - 12, y + 37, z], { seg: 8 }); }
    { const st = b.pal('#8e8372', 0.9, 0, { color: '#ffd08a', k: 0.4 }), a = (210.2 * Math.PI) / 180, x = TOWER[0] + Math.sin(a) * 1190, z = TOWER[1] - Math.cos(a) * 1190, y = relief(x, z); b.lathe(st, [[6, 0], [4.4, 8], [3.8, 55], [6.4, 60], [6.4, 66], [4, 66], [4, 74], [3, 74], [3, 82], [0.3, 88]], [x, y, z], { seg: 12 }); }
  }));
}
/** Steamer pier with a waiting hall on the quay. Water on +Z. */
function pierHall(b: Build): void {
  const w = b.tex('beige_wall_001', { tint: '#eadfc8' }), t = b.pal('#d9cdb4', 0.75), tiles = b.tuv('clay_roof_tiles_02', { tint: '#c48f78' }), W = 26, D = 11, H = 5.6, g = new Windows(b); b.box(w, [W, H + 1, D], [0, H / 2 - 0.5, 0], { skip: 'y', c: 'concrete' });
  for (const [z, r] of [[D / 2, 0], [-D / 2, 180]] as const) b.at([0, 0, z], () => { for (let i = 0; i < 7; i++) { const x = (i - 3) * 3.5; g.add(2.1, 3.2, [x, 1.95, 0.03], 0, { kind: 'shop', lit: true, glow: 0.45, panes: [2, 3], frame: '#e8dfca', room: { size: [6, 4.5, 8], at: [3, 2] } }); b.extrude(t, arcPts(0, 0, 1.3, 0, 180, 12), 0.14, [x, 3.58, 0.05], { bevel: 0.02 }); b.extrude(b.pal('#3d8f98', 0.4), arcPts(0, 0, 1.0, 0, 180, 10), 0.16, [x, 3.58, 0.05], {}); b.box(t, [0.36, 5, 0.24], [x + 1.75, 2.5, 0.05], { bevel: 0.03 }); } b.box(t, [W + 0.6, 0.3, 0.5], [0, H - 0.1, 0.1], { bevel: 0.04 }); }, [0, r, 0]);
  g.flush(); const X = W / 2 + 0.9, Z = D / 2 + 0.9; for (const s of [1, -1]) b.quad(tiles, [-X * s, H, Z * s], [X * s, H, Z * s], [(X - 4) * s, H + 2.6, 0], [-(X - 4) * s, H + 2.6, 0], { uv: [0, 0, 2 * X, 0, 2 * X - 4, 7, 4, 7] }); for (const s of [1, -1]) b.mesh(tiles, [X * s, H, Z * s, X * s, H, -Z * s, (X - 4) * s, H + 2.6, 0], [s * 0.6, 0.8, 0, s * 0.6, 0.8, 0, s * 0.6, 0.8, 0], [0, 1, 2], [0, 0, 2 * Z, 0, Z, 5]); b.cbox('concrete', [W + 1, 1.6, 6], [0, H + 0.8, 0]);
  b.plane(b.art('gl-iskele', 640, 96, (q, x, y) => { q.fillStyle = '#17324a'; q.fillRect(0, 0, x, y); q.fillStyle = '#f4ecd8'; q.font = `700 ${Math.round(y * 0.6)}px Georgia, serif`; q.fillText('KARAKÖY İSKELESİ', x / 2, y / 2 + 3, x * 0.92); }, 'glow'), 5, 0.75, [0, 5.2, -D / 2 - 0.42], [0, 180, 0]);
  for (const x of [-9, 0, 9]) b.light({ type: 'point', pos: [x, 3.4, -D / 2 - 2], color: '#ffc27a', intensity: 6, range: 13, bake: true });
}
export const WATER_PREFABS = [
  def('gl_quay', ['Quay wall', 'Rıhtım'], 'urban', [pNum('length', ['Length', 'Uzunluk'], 60, 10, 60)], quay, ['harbour']),
  def('gl_bridge', ['Galata Bridge', 'Galata Köprüsü'], 'structure', [pNum('length', ['Length', 'Uzunluk'], 330, 200, 500, 10), pBool('tram', ['Tram', 'Tramvay'], true)], bridge, ['landmark']),
  def('gl_ferry', ['City ferry', 'Şehir hatları vapuru'], 'vehicle', [pNum('length', ['Length', 'Uzunluk'], 48, 30, 70), pNum('circle', ['Circle radius', 'Daire yarıçapı'], 0, 0, 200), pSeed()], ferry, ['harbour']),
  def('gl_oldcity', ['Old city skyline', 'Tarihî yarımada silueti'], 'urban', [], oldCity, ['landmark']), def('gl_pierhall', ['Ferry pier hall', 'İskele binası'], 'urban', [], pierHall, ['harbour']),
];
export { loc, onBridge, SHORE };
