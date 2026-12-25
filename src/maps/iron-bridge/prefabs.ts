// Pieces that only Iron Bridge needs: the ferry with its open car deck, piers of the demolished railway bridge, moored floats for gates,
// road surfaces that follow the ground, and the painters' cradle under the deck.
import * as THREE from 'three';
import type { PrefabContext } from '../../core/types';
import { registerPrefabs } from '../../world/prefabs/registry';
import { bool, color, num, prefab, seed, select, wear } from '../../world/prefabs/industrial/define';
import { clamp, lerp, type Kit, type P3 } from '../../world/prefabs/industrial/kit';
import { asphalt, batten, brick, conc, flood, footing, railing, SODIUM, streaks, TEX, WARM } from '../../world/prefabs/industrial/parts';
import { canvasTexture, custom } from '../../world/prefabs/race/print';
import { curve, ROADS, seeded, SUN } from './plan';

const WHITE = '#dcdad0', BUFF = '#c9a05a';

/** Row of windows in a wall in the local XY plane, some of them lit. */
function windows(k: Kit, x0: number, x1: number, y: number, h: number, w: number, gap: number, lit: number): void {
  const n = Math.max(1, Math.floor((x1 - x0) / (w + gap))), s = (x1 - x0) / n;
  k.hit(null, () => { for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * s;
    k.steel('#2a2f31', 0.2).box(x, y, 0.02, w + 0.16, h + 0.16, 0.05);
    if (k.chance(lit)) k.use(k.s.lamp(WARM, 1.5)); else k.use(k.s.glass);
    k.quad([x - w / 2, y - h / 2, 0.05], [x + w / 2, y - h / 2, 0.05], [x + w / 2, y + h / 2, 0.05], [x - w / 2, y + h / 2, 0.05]);
  } });
}

const ferry = prefab({
  id: 'strait_ferry', en: 'Car ferry', tr: 'Arabalı vapur', cat: 'vehicle', tags: ['harbour', 'landmark', 'gap'],
  params: [num('length', 'Length (m)', 'Boy (m)', 64, 40, 100), color('color', 'Hull colour', 'Gövde rengi', '#17382f'), wear(0.3), bool('lights', 'Lights', 'Işıklar', true), seed(1)],
  build(k, p) {
    // Double ended: both ends look alike, the car deck is open from ramp to ramp along z. Waterline y = 0
    const L = p.n('length'), css = p.s('color'), w = p.n('wear'), on = p.b('lights'), B = 15.6, F = 2.1, C = 7.4, H = L / 2, lane = 4.75, E = H * 0.66;
    k.solid = 'metal';
    const half = (t: number, y: number): number => { const a = Math.abs(t * 2 - 1), e = clamp((a - 0.62) / 0.38, 0, 1); return (B / 2) * (1 - 0.36 * e ** 1.8) * (y < 0.4 ? 0.95 - 0.1 * e : 1); };
    const zAt = (t: number, y: number): number => { const s = t * 2 - 1; return s * (H - (F - y) * 0.5 * Math.abs(s) ** 6); };
    // Hull: boot topping, sides, rubbing strake
    const side = (y0: number, y1: number, col: string, we: number, nv: number): void => { for (const s of [1, -1]) k.steel(col, we).grid(36, nv, (u, v) => { const t = s > 0 ? 1 - u : u, y = lerp(y0, y1, v); return [s * half(t, y), y, zAt(t, y)]; }); };
    side(-1.8, 0.45, '#6e2a20', w + 0.15, 2); side(0.45, F, css, w * 0.8, 3);
    for (const s of [1, -1]) { k.steel(css, w).quad([s * -half(1, 0), -1.8, s * zAt(1, -1.8)], [s * half(1, 0), -1.8, s * zAt(1, -1.8)], [s * half(1, 1), F, s * H], [s * -half(1, 1), F, s * H]); }
    k.steel('#565c5a', w + 0.1); for (let i = 0; i < 18; i++) { const a = i / 18, b = (i + 1) / 18; k.quad([-half(b, 1), F, zAt(b, F)], [half(b, 1), F, zAt(b, F)], [half(a, 1), F, zAt(a, F)], [-half(a, 1), F, zAt(a, F)]); }
    k.matte('#1b1c1d', 0.2); for (const s of [-1, 1]) for (let i = 0; i < 24; i++) { const a = i / 24, b = (i + 1) / 24; k.hit(null, () => k.beam([s * (half(a, 1) + 0.08), F - 0.25, zAt(a, F)], [s * (half(b, 1) + 0.08), F - 0.25, zAt(b, F)], 0.3, 0.34)); }
    // Ramps, lowered a hand's breadth above the waves
    for (const s of [1, -1]) k.at(0, F - 0.05, s * H, () => { k.steel('#4d5554', w + 0.2).box(0, -0.1, 3, 8.6, 0.24, 6, { bevel: 0.04 }); k.detail(120, () => { for (let z = 0.6; z < 6; z += 0.6) k.box(0, 0.04, z, 8, 0.04, 0.08); }); }, s > 0 ? 0 : 180, 5);
    k.detail(200, () => { for (const x of [-1.6, 1.6]) for (let z = -H + 3; z < H - 3; z += 5) k.floor('line', x, F + 0.006, z + 1.6, 3.2, 0.14, 90, 0.8); });
    // Casings beside the car deck
    for (const s of [-1, 1]) {
      const cx = s * (lane + (B / 2 - 0.35 - lane) / 2), cw = B / 2 - 0.35 - lane;
      k.steel(WHITE, w * 0.8).box(cx, (F + C) / 2, 0, cw, C - F, E * 2, { bevel: 0.06 });
      for (const e of [-1, 1]) k.steel(WHITE, w).box(s * (lane + 0.9), (F + C) / 2, e * (E + 3.6), 0.35, C - F, 0.35);
      k.at(s * (B / 2 - 0.35), 0, 0, () => { windows(k, -E + 2, E - 2, F + 3.2, 0.8, 0.8, 1.7, on ? 0.45 : 0); k.detail(320, () => streaks(k, -E, E, C, 3.4, { rust: true, density: w * 1.6, z: 0.03 })); }, s * 90);
      k.at(s * lane, 0, 0, () => k.detail(160, () => { k.steel('#b8342a', w); for (let z = -E + 6; z < E - 3; z += 11) k.box(z, F + 1.1, 0.12, 0.7, 0.9, 0.22, { bevel: 0.03 }); k.decal('hazard', 0, F + 0.35, E * 1.9, 0.3, { z: 0.02, alpha: 0.8 }); }), s * -90);
    }
    // Passenger deck over the cars
    k.steel(WHITE, w).box(0, C + 0.1, 0, B - 0.2, 0.32, E * 2 + 8.4, { bevel: 0.05 });
    k.steel('#7f8785', w); k.hit(null, () => { for (let z = -E - 3; z <= E + 3; z += 3) k.box(0, C - 0.2, z, lane * 2, 0.3, 0.16); });
    const top = C + 0.26, S = E * 0.72;
    k.steel(WHITE, w * 0.7).box(0, top + 1.45, 0, B - 3.6, 2.9, S * 2, { bevel: 0.12 }); k.box(0, top + 3, 0, B - 1.6, 0.2, S * 2 + 3.4, { bevel: 0.05 });
    for (const s of [0, 180]) k.at(0, 0, 0, () => k.at(0, 0, B / 2 - 1.8, () => windows(k, -S + 1, S - 1, top + 1.75, 1.1, 1.5, 0.45, on ? 0.7 : 0)), s + 90);
    for (const s of [0, 180]) k.at(0, 0, 0, () => k.at(0, 0, S, () => windows(k, -B / 2 + 2.6, B / 2 - 2.6, top + 1.75, 1.1, 1.3, 0.4, on ? 0.8 : 0)), s);
    // Wheelhouse on a mezzanine, funnels, masts
    const up = top + 3.1; k.steel(WHITE, w * 0.6).box(0, up + 1.35, 0, 7.4, 2.7, 6.4, { bevel: 0.15 }); k.box(0, up + 2.8, 0, 8.6, 0.18, 7.8, { bevel: 0.05 });
    for (const a of [0, 90, 180, 270]) k.at(0, 0, 0, () => k.at(0, 0, a % 180 ? 3.7 : 3.2, () => windows(k, a % 180 ? -2.9 : -3.4, a % 180 ? 2.9 : 3.4, up + 1.75, 1.15, 1.05, 0.12, 0)), a);
    for (const z of [-1, 1]) { k.steel(BUFF, w).box(0, up + 1.7, z * (S * 0.62), 2.2, 3.6, 2.6, { bevel: 0.35 }); k.steel('#1f2223', 0.35).box(0, up + 3.7, z * (S * 0.62), 2.24, 0.7, 2.64, { bevel: 0.3 }); }
    k.steel(BUFF, w).cyl([0, up + 2.8, 0], [0, up + 8.6, 0], 0.16, 0.08, 8); k.box(0, up + 6, 0, 2.8, 0.1, 0.1); k.steel(WHITE, 0.05).box(0, up + 4.6, 0, 2.2, 0.2, 0.3, { bevel: 0.04 });
    if (on) { k.use(k.s.lamp('#fff3da', 9)).hit(null, () => { k.box(0, up + 8.7, 0, 0.3, 0.35, 0.3); }); for (const [x, c] of [[-1, '#ff2a1a'], [1, '#23ff66']] as const) k.use(k.s.lamp(c, 6)).hit(null, () => k.box(x * 4.35, up + 1.9, 0, 0.2, 0.35, 0.5)); }
    railing(k, [[-B / 2 + 0.3, top, -E - 4], [-B / 2 + 0.3, top, E + 4], [B / 2 - 0.3, top, E + 4], [B / 2 - 0.3, top, -E - 4], [-B / 2 + 0.3, top, -E - 4]], { css: WHITE, wear: w, toe: false, every: 2.2, far: 170 });
    railing(k, [[-B / 2 + 1, up, -S - 1.5], [-B / 2 + 1, up, S + 1.5], [B / 2 - 1, up, S + 1.5], [B / 2 - 1, up, -S - 1.5], [-B / 2 + 1, up, -S - 1.5]], { css: WHITE, wear: w, toe: false, every: 2.4, far: 150 });
    // Boats and rafts, seats
    k.hit('plastic', () => { for (const s of [-1, 1]) for (const z of [-1, 1]) k.steel('#d8672a', 0.1).cyl([s * (B / 2 - 1.6), up + 0.75, z * S * 0.5 - 2], [s * (B / 2 - 1.6), up + 0.75, z * S * 0.5 + 2], 0.62, 0.62, 10, { caps: true }); });
    k.detail(120, () => { k.steel('#8a5a34', 0.25); for (const e of [-1, 1]) for (let i = 0; i < 3; i++) for (const x of [-3.6, 0, 3.6]) k.box(x, top + 0.45, e * (S + 2 + i * 1.6), 2.6, 0.08, 0.5); }, true, 'wood');
    if (on) { for (const z of [-0.8, -0.4, 0, 0.4, 0.8]) for (const x of [-2.6, 2.6]) batten(k, x, C - 0.3, z * E, true, 1.5, WARM, 1.6, 90); }
    k.opening(0, F + 2.35, H - 6, lane * 2 - 1.4, 3.9, 0); k.opening(0, F + 2.35, 0, lane * 2 - 1.4, 3.9, 0);
  },
});

const pier = prefab({
  id: 'old_pier', en: 'Pier of the old bridge', tr: 'Eski köprü ayağı', cat: 'structure', tags: ['bridge', 'ruin', 'gap'],
  params: [num('height', 'Height over water (m)', 'Su üstü yükseklik (m)', 14, 2, 30, 0.5), num('deep', 'Goes down (m)', 'Aşağı uzanma (m)', 15, 1, 30), num('broken', 'Broken off', 'Kırık', 0.3, 0, 1, 0.05), bool('light', 'Beacon', 'İkaz lambası', true), seed(1)],
  tex: [...TEX.conc, ...TEX.brick],
  build(k, p) {
    const H = p.n('height'), D = p.n('deep'), dmg = p.n('broken'), n = Math.max(2, Math.round(H / 2.4));
    k.solid = 'concrete';
    // Courses of masonry with pointed cutwaters towards the current
    const course = (y0: number, y1: number, sx: number, sz: number): void => { const x = sx / 2, z = sz / 2, c = sx * 0.62; k.at(0, y0, 0, () => k.poly([[-x, -z], [0, -z - c], [x, -z], [x, z], [0, z + c], [-x, z]], [], y1 - y0, { z: (y1 - y0) / 2, bevel: 0.08 }), 0, -90); };
    conc(k, 0.62); course(-D, 1.1, 5.4, 9.6); conc(k, 0.8); course(1.1, 1.7, 5.7, 10);
    for (let i = 0; i < n; i++) { const a = lerp(1.7, H, i / n), b = lerp(1.7, H, (i + 1) / n), g = 1 - (i / n) * 0.055; if (i === n - 1 && dmg > 0.05) continue; brick(k, k.r(0.54, 0.6)); course(a, b, 4.1 * g, 8.2 * g); }
    const yt = lerp(1.7, H, (n - 1) / n);
    if (dmg > 0.05) for (let i = 0; i < 9; i++) { const x = ((i % 3) - 1) * 1.05, z = (Math.floor(i / 3) - 1) * 2.1, h = (H - yt) * k.r(0.1, 1.1 - dmg * 0.5); if (h < 0.3) continue; brick(k, k.r(0.46, 0.62)).box(x, yt + h / 2, z, 1.08, h, 2.15, { bevel: 0.06 }); }
    else { conc(k, 0.84); course(H, H + 0.55, 4.2, 8.4); }
    for (const a of [0, 180]) k.at(0, 0, 0, () => { streaks(k, -4, 4, yt, yt * 0.6, { z: 2.06, density: 1 }); footing(k, -4.6, 4.6, 0.1, 1.9, { z: 2.9 }); }, a + 90);
    k.detail(140, () => { k.steel('#5a4336', 0.9); for (let y = 2.2; y < yt - 0.5; y += 0.42) k.box(2.1, y, 1.4, 0.22, 0.04, 0.44); });
    if (p.b('light')) k.at(0, yt + 0.1, -3, () => { k.steel('#c9b23a', 0.35).cyl([0, 0, 0], [0, 2.4, 0], 0.08, 0.08, 6); k.hit(null, () => k.use(k.s.lamp('#ffb52a', 9)).cyl([0, 2.4, 0], [0, 2.75, 0], 0.13, 0.11, 10, { caps: true })); });
  },
});

const float = prefab({
  id: 'gate_float', en: 'Moored float', tr: 'Demirli duba', cat: 'race', tags: ['water', 'gate'],
  params: [num('width', 'Width (m)', 'Genişlik (m)', 7.4, 2, 14, 0.2), color('color', 'Colour', 'Renk', '#e06a1c'), seed(1)],
  build(k, p) {
    // Steel pontoon with drums under a plank deck, freeboard half a metre
    const W = p.n('width'), css = p.s('color');
    k.solid = 'metal';
    for (const z of [-0.95, 0.95]) k.steel(css, 0.4).cyl([-W / 2, 0.05, z], [W / 2, 0.05, z], 0.42, 0.42, 12, { caps: true });
    k.steel('#8b7a5e', 0.35).box(0, 0.5, 0, W, 0.1, 2.7, { bevel: 0.02 });
    k.hit(null, () => { k.steel('#3d4244', 0.6); for (let x = -W / 2 + 0.6; x < W / 2; x += 1.2) k.box(x, 0.42, 0, 0.12, 0.1, 2.6); k.matte('#1a1b1c', 0.2); for (const x of [-1, 1]) for (const z of [-1, 1]) k.tube([[x * W / 2 * 0.9, 0.5, z * 1.3], [x * (W / 2 + 1.4), -0.6, z * 2.4], [x * (W / 2 + 2.6), -3, z * 3.6]], 0.03, 4); });
    for (const s of [-1, 1]) { k.steel('#e8e6dc', 0.15).cyl([s * (W / 2 - 0.35), 0.5, 0.9], [s * (W / 2 - 0.35), 1.5, 0.9], 0.05, 0.05, 6); k.hit(null, () => k.use(k.s.lamp(s < 0 ? '#ff3a22' : '#2cff74', 5)).box(s * (W / 2 - 0.35), 1.58, 0.9, 0.14, 0.18, 0.14)); }
  },
});

const cradle = prefab({
  id: 'deck_cradle', en: 'Painters’ cradle', tr: 'Boyacı iskelesi', cat: 'industrial', tags: ['bridge', 'gap'],
  params: [num('width', 'Width (m)', 'Genişlik (m)', 18, 8, 30, 0.5), num('drop', 'Drop (m)', 'Sarkma (m)', 6, 3, 12, 0.5), wear(0.35)],
  tex: [...TEX.plank],
  build(k, p) {
    // Origin at the lower chords of the truss, everything hangs below. Runs across the bridge along z, flown along x
    const W = p.n('width') / 2, D = p.n('drop'), w = p.n('wear'), Y = '#c79a1e';
    k.solid = 'metal';
    k.steel(Y, w); for (const z of [-1, 1]) for (const x of [-1.3, 1.3]) { k.box(x, -D / 2, z * W, 0.18, D, 0.18); k.box(x, 0.05, z * W, 0.5, 0.5, 0.7, { bevel: 0.04 }); }
    for (const z of [-1, 1]) { const n = Math.round(D / 2); for (let i = 0; i < n; i++) k.beam([i % 2 ? 1.3 : -1.3, -i * D / n, z * W], [i % 2 ? -1.3 : 1.3, -(i + 1) * D / n, z * W], 0.09, 0.09, { caps: false }); }
    for (const x of [-1.3, 1.3]) { k.steel(Y, w).box(x, -D, 0, 0.16, 0.34, W * 2 + 0.2); k.box(x, -D + 1.1, 0, 0.06, 0.06, W * 2); }
    k.hit('wood', () => { k.steel('#7a6a50', 0.5).box(0, -D + 0.18, 0, 2.6, 0.07, W * 2); });
    k.detail(120, () => { k.steel(Y, w); for (let z = -W + 1.5; z < W; z += 1.5) for (const x of [-1.3, 1.3]) k.box(x, -D + 0.65, z, 0.05, 0.9, 0.05); for (let i = 0; i < 9; i++) { const x = k.r(-0.9, 0.9), z = k.r(-W + 1, W - 1); k.steel(k.pick(['#8d3526', '#d8d4c8', '#7a2c20']), 0.2).cyl([x, -D + 0.21, z], [x, -D + 0.6, z], 0.17, 0.17, 10, { caps: true }); } });
    for (const z of [-0.6, 0.6]) flood(k, 1.25, -D + 1.5, z * W, 0, -50, true, 0.34, WARM, { power: 22, range: 16 });
    k.opening(0, -D / 2 + 0.5, 0, W * 2 - 2, D - 2.4, 90);
  },
});

const road = prefab({
  id: 'strait_road', en: 'Road along the shore', tr: 'Kıyı yolu', cat: 'urban', tags: ['road'],
  params: [select('way', 'Road', 'Yol', 'west', Object.entries(ROADS).filter(([, r]) => r.paved).map(([k]) => [k, k, k])), bool('rail', 'Guard rail', 'Bariyer', true)],
  tex: [...TEX.asphalt],
  build(k, p) {
    // Built in place: the points are map coordinates
    const { pts, half } = ROADS[p.s('way') as keyof typeof ROADS], line = curve(pts, 1), step = 4, at: { c: P3; s: [number, number] }[] = [];
    for (let i = 0; i < line.length; i += step) { const a = line[Math.max(0, i - 2)]!, b = line[Math.min(line.length - 1, i + 2)]!, l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; at.push({ c: line[i]!, s: [-(b[2] - a[2]) / l, (b[0] - a[0]) / l] }); }
    const edge = (i: number, off: number, up: number): P3 => { const { c, s } = at[i]!; return [c[0] + s[0] * off, c[1] + up, c[2] + s[1] * off]; };
    k.shadow = false;
    let run = 0; const lat = at.map((q, i) => (i ? (run += Math.hypot(q.c[0] - at[i - 1]!.c[0], q.c[2] - at[i - 1]!.c[2])) : 0));
    asphalt(k, 0.9); for (let i = 0; i + 1 < at.length; i++) k.quad(edge(i, half, 0.06), edge(i + 1, half, 0.06), edge(i + 1, -half, 0.06), edge(i, -half, 0.06), { uv: [[lat[i]!, 0], [lat[i + 1]!, 0], [lat[i + 1]!, half * 2], [lat[i]!, half * 2]] });
    k.detail(260, () => { for (let i = 0; i + 1 < at.length; i++) {
      const a = at[i]!.c, b = at[i + 1]!.c, yaw = -Math.atan2(b[2] - a[2], b[0] - a[0]) * 180 / Math.PI, len = lat[i + 1]! - lat[i]!, pitch = Math.atan2(b[1] - a[1], len) * 180 / Math.PI;
      const mark = (off: number, l: number, alpha: number): void => { const m = edge(i, off, 0.075), n = edge(i + 1, off, 0.075); k.at((m[0] + n[0]) / 2, (m[1] + n[1]) / 2, (m[2] + n[2]) / 2, () => k.floor('line', 0, 0, 0, l, 0.13, 0, alpha), yaw, 0, pitch); };
      if (i % 2) mark(0, 3, 0.85);
      mark(half - 0.3, len * 1.02, 0.7); mark(-half + 0.3, len * 1.02, 0.7);
    } });
    if (p.b('rail')) { k.shadow = true; k.hit('metal', () => { for (let i = 2; i + 1 < at.length; i++) { k.metal('#969c9c', 0.2).beam(edge(i, half + 0.7, 0.62), edge(i + 1, half + 0.7, 0.62), 0.07, 0.32); if (i % 1 === 0) k.post(...edge(i, half + 0.78, -0.2), 0.1, 0.85, 0.1); } }); }
  },
});

/** Loose lamps of a fishing quay: warm light bulbs on a line between posts. */
const bulbs = prefab({
  id: 'quay_bulbs', en: 'String of bulbs', tr: 'Ampul dizisi', cat: 'light', tags: ['harbour', 'light'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 24, 6, 60), num('height', 'Height (m)', 'Yükseklik (m)', 4.4, 3, 8, 0.2)],
  build(k, p) {
    const L = p.n('length'), H = p.n('height'), n = Math.max(1, Math.round(L / 8)), s = L / n, y = (t: number): number => H - 4 * t * (1 - t) * 0.6;
    k.hit('wood', () => { k.steel('#4a3b2c', 0.4); for (let i = 0; i <= n; i++) k.cyl([-L / 2 + i * s, 0, 0], [-L / 2 + i * s, H + 0.15, 0], 0.07, 0.05, 6); });
    for (let i = 0; i < n; i++) { const x = -L / 2 + i * s; k.hit(null, () => { k.matte('#141414').tube(Array.from({ length: 9 }, (_, q): P3 => [x + s * q / 8, y(q / 8), 0]), 0.012, 3); k.use(k.s.lamp(SODIUM, 7)); for (let q = 1; q < 8; q++) k.box(x + s * q / 8, y(q / 8) - 0.09, 0, 0.09, 0.13, 0.09); }); k.light({ type: 'point', pos: [x + s / 2, H - 0.8, 0], color: SODIUM, intensity: 5, range: 11, bake: true }); }
  },
});

/** Wisps of fog: cards that turn to the camera around the vertical, warm towards the sun, thin next to the lens. */
const fogMaterial = (ctx: PrefabContext, strength: number): THREE.MeshBasicMaterial => custom(ctx, `strait fog ${strength}`, () => {
  const map = canvasTexture('strait-fog', 256, 128, 256, 128, (c) => {
    c.clearRect(0, 0, 256, 128);
    const rnd = seeded(19);
    // Many soft blobs, dense in the lower half and torn at the top
    for (let i = 0; i < 150; i++) {
      const t = rnd() * 2 - 1, x = 128 + t * 100 * (0.4 + 0.6 * rnd()), top = 1 - Math.abs(t) ** 1.6, y = 104 - rnd() ** 1.7 * 78 * top, r = (9 + 22 * rnd()) * (0.5 + 0.6 * top), g = c.createRadialGradient(x, y, 0, x, y, r), a = 0.05 + 0.1 * rnd();
      g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.5, `rgba(255,255,255,${a * 0.45})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const a = (SUN.azimuth * Math.PI) / 180;
  m.onBeforeCompile = (s) => {
    s.vertexShader = `varying vec3 vFog;\n${s.vertexShader.replace('#include <project_vertex>', `
      mat4 fogAt = modelMatrix;
      #ifdef USE_BATCHING
        fogAt = modelMatrix * batchingMatrix;
      #endif
      vec3 fogC = ( fogAt * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz, fogTo = cameraPosition - fogC;
      vec3 fogR = normalize( vec3( fogTo.z, 0.0, - fogTo.x ) + vec3( 1e-4, 0.0, 0.0 ) );
      vec3 fogW = fogC + fogR * transformed.x + vec3( 0.0, transformed.y, 0.0 );
      vFog = fogW - cameraPosition;
      vec4 mvPosition = viewMatrix * vec4( fogW, 1.0 );
      gl_Position = projectionMatrix * mvPosition;`)}`;
    s.fragmentShader = `varying vec3 vFog;\n${s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { float d = length( vFog ), q = max( dot( vFog / d, vec3( ${Math.sin(a).toFixed(3)}, 0.05, ${(-Math.cos(a)).toFixed(3)} ) ), 0.0 );
        diffuseColor.rgb = mix( vec3( 0.36, 0.37, 0.46 ), vec3( 0.86, 0.6, 0.48 ), q * q );
        diffuseColor.a *= ${strength.toFixed(2)} * smoothstep( 6.0, 60.0, d ) * smoothstep( 900.0, 500.0, d ) * smoothstep( 0.42, 0.16, abs( vFog.y ) / d ); }`)}`;
  };
  m.customProgramCacheKey = () => `strait-fog ${strength}`;
  return m;
});
const wisp = prefab({
  id: 'fog_wisp', en: 'Wisp of fog', tr: 'Sis öbeği', cat: 'nature', tags: ['fog', 'water'],
  params: [num('width', 'Width (m)', 'Genişlik (m)', 90, 10, 200), num('height', 'Height (m)', 'Yükseklik (m)', 20, 4, 60), num('strength', 'Density', 'Yoğunluk', 0.6, 0.05, 1, 0.05)],
  build(k, p) {
    const w = p.n('width') / 2, h = p.n('height');
    k.shadow = false;
    k.hit(null, () => { k.use(fogMaterial(k.ctx as PrefabContext, p.n('strength'))); k.quad([-w, -h * 0.2, 0], [w, -h * 0.2, 0], [w, h * 0.8, 0], [-w, h * 0.8, 0], { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }); });
  },
});

export const STRAIT_PREFABS = [ferry, pier, float, cradle, road, bulbs, wisp];
registerPrefabs(STRAIT_PREFABS);
