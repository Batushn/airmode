// Warehouse interior: racking, belt conveyor, loading dock, lamps.
import type { Cell } from './surfaces';
import { rect, type Kit } from './kit';
import { bool, color, num, prefab, seed, select, wear } from './define';
import { batten, conc, concSlab, COOL, flood, highbay, pine, sign, SODIUM, streaks, TEX, WARM } from './parts';

/** Light pallet load for racks: few triangles, many copies. */
function rackLoad(k: Kit, w: number, h: number, d: number): void {
  const kind = k.rnd();
  let top = 0.14;
  k.hit(null, () => {
    pine(k, k.r(0.7, 0.95)); for (const x of [-1, 0, 1]) k.box(x * (w / 2 - 0.06), 0.055, 0, 0.1, 0.09, d, { skip: '-y+y' }); k.box(0, 0.12, 0, w, 0.04, d);
    if (kind < 0.12) return;
    const y = 0.142;
    if (kind < 0.7) { const css = k.pick(['#a77f52', '#b08a5e', '#9b7348', '#b9b4a8', '#8f6c44']), nx = k.i(2, 3), ny = Math.max(1, Math.round(h * k.r(0.55, 1) / 0.36)), bh = 0.34; top = y + ny * bh; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (j === ny - 1 && ny > 1 && k.chance(0.2)) continue; k.matte(css, k.r(0.05, 0.3)).box((i + 0.5) * w / nx - w / 2 + k.r(-0.01, 0.01), y + (j + 0.5) * bh, k.r(-0.015, 0.015), w / nx - 0.014, bh - 0.008, d - 0.05, { skip: '-y' }); } k.detail(24, () => { for (const s of [1, -1]) k.at(0, 0, 0, () => { for (let i = 0; i < nx; i++) k.matte('#e6e4dc').box((i + 0.3) * w / nx - w / 2, y + bh * 0.62, d / 2 - 0.022, 0.13, 0.09, 0.003, { skip: '-z-x+x-y+y' }); }, s > 0 ? 0 : 180); }); }
    else if (kind < 0.86) { top = y + h * 0.8; k.matte(k.pick(['#d8dbda', '#c9d3d8', '#dcd6c8']), 0.1).box(0, y + h * 0.4, 0, w - 0.06, h * 0.8, d - 0.06, { bevel: 0.05, skip: '-y' }); }
    else { const css = k.pick(['#2f5f8a', '#8c2f28', '#3f4a50', '#c9b23a']); top = y + Math.min(0.88, h); for (const x of [-0.29, 0.29]) k.steel(css, 0.1).cyl([x, y, 0], [x, y + Math.min(0.88, h), 0], 0.28, 0.28, 14, { capB: true }); }
  });
  k.cbox(0, top / 2, 0, w, top, d - 0.03, 'foam');
}

const rack = prefab({
  id: 'pallet_rack', en: 'Pallet racking', tr: 'Palet rafı', cat: 'industrial', tags: ['indoor', 'warehouse', 'gap'],
  params: [num('bays', 'Bays (2.7 m)', 'Göz (2,7 m)', 5, 1, 20), num('levels', 'Beam levels', 'Kiriş katı', 4, 1, 8), num('level_h', 'Level height (m)', 'Kat yüksekliği (m)', 1.9, 1.3, 3, 0.1), num('rows', 'Aisles + 1', 'Koridor + 1', 1, 1, 6), num('aisle', 'Aisle (m)', 'Koridor (m)', 3.2, 2.4, 6, 0.1), num('fill', 'Filled', 'Doluluk', 0.75, 0, 1, 0.05), bool('double', 'Back to back', 'Sırt sırta', true), color('frame', 'Frames', 'Dikme rengi', '#25507e'), color('beam', 'Beams', 'Kiriş rengi', '#d0641c'), wear(0.12), seed(1)],
  tex: [...TEX.pine],
  build(k, p) {
    const n = p.n('bays'), lv = p.n('levels'), lh = p.n('level_h'), rows = p.n('rows'), B = 2.7, D = 1.1, gap = 0.25, w = p.n('wear'), dbl = p.b('double'), deep = dbl ? D * 2 + gap : D, pitch = deep + p.n('aisle'), L = n * B, X = (i: number) => i * B - L / 2, H = lv * lh + 0.35;
    k.solid = 'metal';
    for (let r = 0; r < rows; r++) for (let q = 0; q < (dbl ? 2 : 1); q++) k.at(0, 0, (r - (rows - 1) / 2) * pitch + (dbl ? (q ? 1 : -1) * (D + gap) / 2 : 0), () => {
      for (let i = 0; i <= n; i++) {
        for (const z of [-1, 1]) { k.steel(p.s('frame'), w).box(X(i), H / 2, z * (D / 2 - 0.045), 0.1, H, 0.085); k.box(X(i), 0.008, z * (D / 2 - 0.045), 0.15, 0.016, 0.14); }
        k.hit(null, () => { const m = Math.max(2, Math.round(H / 1.1)); k.steel(p.s('frame'), w); for (let j = 0; j < m; j++) { const a = 0.2 + j * (H - 0.3) / m, b = 0.2 + (j + 1) * (H - 0.3) / m; k.beam([X(i), a, (j % 2 ? 1 : -1) * (D / 2 - 0.08)], [X(i), b, (j % 2 ? -1 : 1) * (D / 2 - 0.08)], 0.03, 0.04, { caps: false }); if (j % 2 === 0) k.box(X(i), a, 0, 0.03, 0.04, D - 0.14, { skip: '-z+z' }); } }); k.cbox(X(i), H / 2, 0, 0.06, H, D - 0.1);
        k.detail(26, () => { k.matte('#101214'); for (const z of [-1, 1]) for (let y = 0.15; y < Math.min(H, 9); y += 0.1) k.at(X(i), y, z * (D / 2 - 0.0015), () => k.box(0, 0, 0, 0.022, 0.034, 0.003, { skip: z > 0 ? '-z-x+x-y+y' : '+z-x+x-y+y' })); });
        if (i === 0 || i === n) { k.steel('#d8a516', 0.2 + w); k.box(X(i) + (i ? 0.14 : -0.14), 0.2, 0, 0.06, 0.4, D + 0.2, { bevel: 0.01 }); }
      }
      for (let l = 1; l <= lv; l++) for (const z of [-1, 1]) { k.steel(p.s('beam'), w); for (let i = 0; i < n; i++) k.box(X(i) + B / 2, l * lh - 0.06, z * (D / 2 - 0.03), B - 0.1, 0.12, 0.05, { skip: '-x+x' }); }
      for (let l = 0; l <= lv; l++) for (let i = 0; i < n; i++) for (let s = 0; s < 3; s++) { if (!k.chance(p.n('fill') * (l === 0 ? 0.9 : 1))) continue; k.at(X(i) + 0.05 + (s + 0.5) * (B - 0.1) / 3 + k.r(-0.02, 0.02), l * lh, k.r(-0.04, 0.04), () => rackLoad(k, 0.8, Math.min(lh - 0.42, 1.35), 1.18), k.r(-1.5, 1.5)); }
    });
    for (let r = 0; r < rows; r++) for (const s of [-1, 1]) k.at(s * (L / 2 + 0.06), 0, (r - (rows - 1) / 2) * pitch, () => sign(k, `n${1 + (r % 6)}` as Cell, 0, Math.min(H - 0.5, 3), 0.5), s * 90);
    for (let r = 0; r < rows - 1; r++) k.opening(X(0), Math.min(H, 6) / 2, (r + 0.5 - (rows - 1) / 2) * pitch, p.n('aisle') - 0.4, Math.min(H, 6) - 0.4, 90);
    if (p.n('fill') < 0.05) for (let i = 0; i < n; i += 2) k.opening(X(i) + B / 2, lh * 1.5, 0, B - 0.35, Math.max(1.2, lh - 0.3));
  },
});

const belt = prefab({
  id: 'belt_conveyor', en: 'Belt conveyor', tr: 'Bant konveyör', cat: 'industrial', tags: ['indoor', 'warehouse', 'animated'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 12, 2, 60, 0.5), num('width', 'Width (m)', 'Genişlik (m)', 0.8, 0.4, 1.6, 0.1), num('height', 'Height (m)', 'Yükseklik (m)', 0.9, 0.4, 6, 0.1), num('rise', 'Rise (m)', 'Yükselme (m)', 0, 0, 6, 0.1), num('parcels', 'Parcels', 'Koli', 6, 0, 20), num('speed', 'Speed (m/s)', 'Hız (m/s)', 0.6, 0, 3, 0.1), select('type', 'Type', 'Tip', 'belt', [['belt', 'Belt', 'Bant'], ['rollers', 'Rollers', 'Rulolu']]), color('color', 'Colour', 'Renk', '#3c6f8c'), wear(0.15), seed(1)],
  build(k, p) {
    const L = p.n('length'), W = p.n('width'), H = p.n('height'), R = p.n('rise'), css = p.s('color'), w = p.n('wear'), a = Math.atan2(R, L), len = Math.hypot(L, R), pt = (d: number, y: number): [number, number] => [-L / 2 + Math.cos(a) * d - Math.sin(a) * y, H + Math.sin(a) * d + Math.cos(a) * y];
    k.solid = 'metal';
    k.at(-L / 2, H, 0, () => {
      for (const s of [-1, 1]) { k.steel(css, w).box(len / 2, -0.03, s * (W / 2 + 0.03), len, 0.2, 0.045, { bevel: 0.008 }); k.metal('#a9afb1', w * 0.5).box(len / 2, 0.16, s * (W / 2 + 0.05), len, 0.06, 0.02); k.detail(40, () => { k.metal('#8d9395', 0.1); for (let x = 0.4; x < len; x += 1.2) k.box(x, 0.1, s * (W / 2 + 0.06), 0.04, 0.14, 0.012); }); }
      if (p.s('type') === 'belt') { k.hit('rubber', () => { k.matte('#1d1f21', 0.2).box(len / 2, 0, 0, len - 0.12, 0.012, W); k.box(len / 2, -0.14, 0, len - 0.12, 0.012, W); }); for (const x of [0.06, len - 0.06]) k.matte('#1d1f21', 0.2).cyl([x, -0.067, -W / 2], [x, -0.067, W / 2], 0.073, 0.073, 12); }
      else { k.cbox(len / 2, -0.03, 0, len, 0.06, W); k.metal('#b4b9bb', 0.05).hit(null, () => { for (let x = 0.08; x < len; x += 0.12) k.cyl([x, -0.02, -W / 2], [x, -0.02, W / 2], 0.027, 0.027, 7); }); }
      k.steel('#d8d9d4', w).box(len * 0.72, -0.26, W / 2 - 0.12, 0.5, 0.2, 0.26, { bevel: 0.02 }); k.steel('#2f3a42', w).cyl([len * 0.72 - 0.42, -0.26, W / 2 - 0.12], [len * 0.72 - 0.22, -0.26, W / 2 - 0.12], 0.1, 0.1, 12, { caps: true });
    }, 0, 0, a * 180 / Math.PI);
    const n = Math.max(2, Math.round(L / 2.2) + 1); for (let i = 0; i < n; i++) { const d = 0.3 + (i / (n - 1)) * (len - 0.6), [x, y] = pt(d, -0.12); if (y < 0.12) continue; for (const s of [-1, 1]) { k.steel(css, w).box(x, y / 2, s * (W / 2 + 0.03), 0.06, y, 0.06); k.steel('#2b2e30', 0.2).box(x, 0.01, s * (W / 2 + 0.03), 0.12, 0.02, 0.12); } k.box(x, Math.min(0.25, y * 0.5), 0, 0.04, 0.04, W); if (y > 1.8) k.hit(null, () => { k.steel(css, w); k.beam([x, 0.3, -W / 2], [x, y - 0.1, W / 2], 0.03); }); }
    if (H > 1.8) k.opening(0, H * 0.46, 0, Math.max(1.25, L / (n - 1) - 0.3), H * 0.75);
    // Parcels run along the belt; a parcel at the end starts again at the beginning
    const m = p.n('parcels'), v = p.n('speed'), span = len - 0.5;
    for (let i = 0; i < m; i++) {
      const sx = k.r(0.28, 0.52), sy = k.r(0.16, 0.4), sz = Math.min(W - 0.12, k.r(0.24, 0.5)), off = (i / m) * span + k.r(-0.2, 0.2), z = k.r(-0.5, 0.5) * (W - sz - 0.06), yaw = k.r(-14, 14), css2 = k.pick(['#a77f52', '#b08a5e', '#9b7348', '#d9d6cc', '#5b7f9a']);
      const box = () => { k.hit('foam', () => k.matte(css2, 0.12).box(0, sy / 2 + 0.008, 0, sx, sy, sz, { bevel: 0.006 })); k.detail(20, () => { k.matte('#cbb389').box(0, sy + 0.009, 0, sx * 0.99, 0.002, 0.05, { skip: '-y' }); k.matte('#e9e7df').box(sx * 0.2, sy + 0.01, -sz * 0.24, 0.12, 0.002, 0.08, { skip: '-y' }); }); };
      if (v <= 0) { const [x, y] = pt(0.25 + ((off % span) + span) % span, 0); k.at(x, y, z, () => k.at(0, 0, 0, box, yaw), 0, 0, a * 180 / Math.PI); continue; }
      const c = Math.cos(a), s = Math.sin(a), o = k.world(-L / 2, H, z), ex = k.world(-L / 2 + 1, H, z), ux = ex[0] - o[0], uz = ex[2] - o[2];
      k.nodes.push({ animate: (t, out) => { const d = 0.25 + (((off + t * v) % span) + span) % span, r = c * d, u = s * d; out.set(ux * c, -ux * s, -uz, o[0] + ux * r, s, c, 0, o[1] + u, uz * c, -uz * s, ux, o[2] + uz * r, 0, 0, 0, 1); } });
      k.node = k.nodes.length - 1; k.at(0, 0, 0, box, yaw); k.node = undefined;
    }
  },
});

const dock = prefab({
  id: 'loading_dock', en: 'Loading docks', tr: 'Yükleme rampaları', cat: 'industrial', tags: ['warehouse', 'gap', 'wall'],
  params: [num('doors', 'Doors', 'Kapı', 3, 1, 12), num('height', 'Wall height (m)', 'Duvar yüksekliği (m)', 6, 4.5, 14, 0.5), num('drop', 'Yard below the floor (m)', 'Avlu kotu (m)', 1.2, 0, 2, 0.1), num('open', 'Open doors', 'Açık kapı', 0.5, 0, 1, 0.1), bool('lights', 'Lights', 'Işıklar', true), color('color', 'Cladding', 'Kaplama', '#8f9a9f'), wear(0.2), seed(1)],
  tex: [...TEX.conc, ...TEX.slab],
  build(k, p) {
    const n = p.n('doors'), H = p.n('height'), dr = p.n('drop'), B = 4.4, L = n * B, X = (i: number) => (i - (n - 1) / 2) * B, dw = 2.8, dh = 3.1, w = p.n('wear');
    // Floor inside is y = 0, the yard lies `drop` lower on the +z side
    const y0 = -dr; k.solid = 'concrete';
    if (dr > 0.05) { concSlab(k, 0.88).box(0, y0 / 2, -0.12, L, dr, 0.36, { align: true }); k.at(0, 0, 0.06, () => { streaks(k, -L / 2, L / 2, 0, dr * 0.9, { density: 0.8 }); }); }
    k.hit('metal', () => k.ribbed(p.s('color'), w * 0.5).poly(rect(-L / 2, 0, L / 2, H), Array.from({ length: n }, (_, i) => rect(X(i) - dw / 2, 0.001, X(i) + dw / 2, dh)), 0.12)); k.steel('#4c565b', w).box(0, H, 0.02, L, 0.2, 0.24, { bevel: 0.02 });
    k.at(0, 0, 0.065, () => streaks(k, -L / 2, L / 2, H - 0.1, 1.8, { density: 0.4, rust: true, alpha: 0.6 }));
    for (let i = 0; i < n; i++) k.at(X(i), 0, 0, () => {
      const up = k.chance(p.n('open')) ? 1 : 0; k.solid = 'metal';
      k.metal('#a3a9ab', 0.1); for (const s of [-1, 1]) k.box(s * (dw / 2 + 0.04), dh / 2, -0.12, 0.09, dh, 0.14);
      if (up) { k.steel('#d9dbd6', w * 0.5); for (let q = 0; q < 5; q++) k.box(0, dh + 0.12, -0.5 - q * 0.56, dw + 0.05, 0.05, 0.54, { bevel: 0.008 }); k.metal('#a3a9ab', 0.1); for (const s of [-1, 1]) k.box(s * (dw / 2 + 0.05), dh + 0.12, -1.6, 0.05, 0.08, 3.1); k.opening(0, dh / 2, 0, dw - 0.2, dh - 0.15); }
      else { for (let q = 0; q < 5; q++) { k.steel('#d9dbd6', w * 0.5).box(0, (q + 0.5) * dh / 5, -0.12, dw + 0.05, dh / 5 - 0.012, 0.05, { bevel: 0.01 }); } k.hit(null, () => { k.use(k.s.glass); for (const x of [-0.7, 0.7]) k.quad([x - 0.25, dh * 0.5, -0.092], [x + 0.25, dh * 0.5, -0.092], [x + 0.25, dh * 0.58, -0.092], [x - 0.25, dh * 0.58, -0.092], { uv: [[0, 0], [1, 0], [1, 0.4], [0, 0.4]] }); }); }
      // Shelter of black flaps, bumpers, leveller, number and traffic light
      k.hit('rubber', () => { k.matte('#17181a', 0.35); for (const s of [-1, 1]) k.box(s * (dw / 2 + 0.22), dh / 2 + 0.05, 0.34, 0.5, dh + 0.3, 0.56, { bevel: 0.03 }); k.box(0, dh + 0.36, 0.34, dw + 0.94, 0.52, 0.56, { bevel: 0.03 }); if (dr > 0.3) for (const s of [-1, 1]) k.box(s * 1.05, -0.24, 0.16, 0.26, 0.46, 0.22, { bevel: 0.03 }); });
      k.detail(80, () => { for (const s of [-1, 1]) k.at(s * (dw / 2 + 0.22), 0, 0.622, () => k.decal('hazard', 0, 0.9, 1.6, 0.2, { rot: 90 })); }); k.steel('#5b6063', 0.4).box(0, 0.0, -0.9, 2.1, 0.03, 1.9); k.detail(60, () => { for (const s of [-1, 1]) k.floor('hazard', s * 1.0, 0.016, -0.9, 1.9, 0.12, 90, 0.8); });
      k.at(0, dh + 1.05, 0.066, () => { k.steel('#25455c', 0.1).box(0, 0, 0.01, 0.62, 0.62, 0.02); k.detail(160, () => k.decal(`n${1 + (i % 6)}` as Cell, 0, 0, 0.52, 0.52, { z: 0.025, tint: '#f2f1ea' })); });
      k.at(dw / 2 + 0.72, 1.7, 0.1, () => { k.steel('#23272a', 0.1).box(0, 0, 0, 0.16, 0.34, 0.12, { bevel: 0.01 }); for (const [y, c, on] of [[0.075, '#ff2a18', !up], [-0.075, '#23ff66', up]] as const) { if (on && p.b('lights')) k.use(k.s.lamp(c, 4)); else k.matte('#2a2320'); k.hit(null, () => k.cyl([0, y, 0.06], [0, y, 0.075], 0.05, 0.05, 12, { capB: true })); } });
      if (p.b('lights')) flood(k, 0, Math.min(H - 0.4, dh + 1.65), 0.3, 180, 62, true, 0.3, COOL, { power: 8, range: 18 });
    });
    conc(k, 0.8); if (dr > 0.05) k.box(0, y0 - 0.1, 0.0, L, 0.2, 0.5, { align: true });
  },
});

const lampDef = prefab({
  id: 'industrial_lamp', en: 'Industrial lamp', tr: 'Endüstriyel lamba', cat: 'light', tags: ['light', 'indoor'],
  params: [select('type', 'Type', 'Tip', 'highbay', [['highbay', 'High bay', 'Yüksek tavan'], ['tube', 'Twin tube', 'Çift tüp'], ['row', 'Row of tubes', 'Tüp sırası'], ['cage', 'Caged bulkhead', 'Kafesli duvar'], ['flood', 'Floodlight', 'Projektör']]), num('drop', 'Suspension (m)', 'Askı (m)', 0.8, 0, 8, 0.1), num('power', 'Power', 'Güç', 1, 0.2, 4, 0.1), select('tone', 'Tone', 'Ton', 'warm', [['warm', 'Warm', 'Sıcak'], ['cool', 'Cool', 'Soğuk'], ['sodium', 'Sodium', 'Sodyum']]), bool('on', 'On', 'Açık', true)],
  build(k, p) {
    const css = p.s('tone') === 'cool' ? COOL : p.s('tone') === 'sodium' ? SODIUM : WARM, on = p.b('on'), pw = p.n('power'), d = p.n('drop'), t = p.s('type');
    // Origin is the fixing point; lamps hang below it, wall lamps look along +z
    if (t === 'highbay') highbay(k, 0, 0, 0, Math.max(0.2, d), on, css, pw);
    else if (t === 'tube' || t === 'row') { const n = t === 'row' ? 4 : 1; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 1.6; k.hit(null, () => { k.metal('#8d9395', 0.1); if (d > 0.05) for (const s of [-0.5, 0.5]) k.cyl([x + s, -d, 0], [x + s, 0, 0], 0.004, 0.004, 4); }); batten(k, x, -d, 0, on, 1.5, css, pw); } }
    else if (t === 'cage') { k.hit('metal', () => { k.steel('#4a5254', 0.35).box(0, 0, 0.03, 0.18, 0.28, 0.06, { bevel: 0.015 }); }); k.hit(null, () => { if (on) k.use(k.s.lamp(css, 7 * pw)); else k.metal('#cfd3d0', 0); k.at(0, 0, 0.06, () => k.lathe([[0.075, 0], [0.075, 0.09], [0.05, 0.13], [0, 0.14]], 14), 0, 90); k.steel('#8d9395', 0.3); for (const a of [0, 45, 90, 135]) k.at(0, 0, 0.06, () => k.tube([[-0.095, 0, 0], [-0.095, 0, 0.1], [-0.05, 0, 0.16], [0.05, 0, 0.16], [0.095, 0, 0.1], [0.095, 0, 0]] as [number, number, number][], 0.005, 5), 0, 0, a); }); if (on) k.light({ type: 'point', pos: [0, 0, 0.3], color: css, intensity: 0.9 * pw, range: 9, bake: true }); }
    else { k.hit('metal', () => { k.steel('#4a5254', 0.2); k.tube([[-0.26, 0, 0], [-0.26, 0, 0.3], [0.26, 0, 0.3], [0.26, 0, 0]], 0.016, 6); }); flood(k, 0, 0, 0.32, 180, 25, on, 0.42, css, { power: 20 * pw, range: 40 }); }
  },
});

export const indoor = [rack, belt, dock, lampDef];
