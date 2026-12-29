// Things that move and things far away, and the black and white paving laid on the ground of the plan: tram 28 on its line through the Baixa and up past the Sé, the ferries on the Tagus, and the south bank
// with the statue on its pedestal and the red suspension bridge as hazy silhouettes.
import { num, xform, type Build, type P3 } from '../../world/prefabs/urban/lib/build';
import { def, pNum, pSeed } from '../../world/prefabs/urban/lib/def';
import { along, EW, ground, KING, lengthOf, TRAM, tramY } from './plan';

// ───────── Tram 28

const CAR = 8.4, GAUGE = 0.9;
/** One Remodelado car, front -Z: yellow body, white roof, the trolley pole, a number board at both ends. */
function car(b: Build): void {
  const yellow = b.pal('#f2b705', 0.45), cream = b.pal('#efe9d8', 0.5), dark = b.pal('#2b2c2b', 0.6), glass = b.pal('#2c3640', 0.15, 0.3), iron = b.pal('#1e2021', 0.5, 0.5), wood = b.pal('#6b4024', 0.6);
  b.box(dark, [1.9, 0.55, CAR - 1.4], [0, 0.45, 0], {});
  for (const z of [-2.4, 2.4]) for (const x of [-GAUGE / 2, GAUGE / 2]) b.cyl(iron, 0.34, 0.12, [x, 0.34, z], { rot: [0, 0, 90], seg: 10 });
  b.box(yellow, [2.3, 1.0, CAR], [0, 1.25, 0], { bevel: 0.05 });
  b.box(cream, [2.32, 0.12, CAR + 0.02], [0, 1.72, 0], {});
  // Window band: posts in yellow between dark panes, the ends rounded a little
  b.box(glass, [2.26, 0.95, CAR - 0.5], [0, 2.3, 0], {});
  for (let i = 0; i <= 8; i++) { const z = -CAR / 2 + 0.25 + i * ((CAR - 0.5) / 8); for (const e of [-1, 1]) b.box(yellow, [0.06, 0.95, 0.14], [e * 1.14, 2.3, z], {}); }
  for (const e of [-1, 1]) { b.box(yellow, [2.3, 0.95, 0.12], [0, 2.3, e * (CAR / 2 - 0.06)], {}); b.box(glass, [1.5, 0.75, 0.04], [0, 2.32, e * (CAR / 2 + 0.01)], {}); }
  b.box(yellow, [2.32, 0.18, CAR + 0.02], [0, 2.86, 0], {});
  b.box(cream, [2.1, 0.32, CAR - 0.2], [0, 3.08, 0], { bevel: 0.12 });
  b.box(dark, [0.9, 0.18, 3.2], [0, 3.3, 0], {});
  // Number boards
  const sign = b.art('lx-28', 256, 64, (g, w, h) => { g.fillStyle = '#16181a'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd36a'; g.font = `700 ${Math.round(h * 0.7)}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('28  PRAZERES', w / 2, h / 2 + 2, w * 0.94); }, 'glow');
  for (const e of [-1, 1]) b.plane(sign, 1.5, 0.36, [0, 2.92, e * (CAR / 2 + 0.07)], [0, e > 0 ? 0 : 180, 0]);
  // Platforms, buffers, the lamp
  for (const e of [-1, 1]) { b.box(dark, [2.0, 0.12, 0.6], [0, 0.95, e * (CAR / 2 + 0.25)], {}); b.box(iron, [1.4, 0.16, 0.2], [0, 0.6, e * (CAR / 2 + 0.55)], {}); b.cyl(b.pal('#fff4d8', 0.2, 0, { color: '#fff1cc', k: 3 }), 0.1, 0.06, [0, 1.55, e * (CAR / 2 + 0.03)], { rot: [90, 0, 0], seg: 8 }); }
  b.box(wood, [0.06, 0.6, 0.9], [1.17, 1.3, -CAR / 2 + 0.9], {});
  // Trolley pole up to the wire
  b.tube(iron, [[0, 3.4, 1.4], [0, 4.6, -1.6], [0, 5.62, -3.6]], 0.035, { seg: 5 });
  b.cbox('metal', [2.3, 3.2, CAR + 0.8], [0, 1.7, 0]);
}
function tramline(b: Build, p: Record<string, number | string | boolean>): void {
  const L = lengthOf(TRAM), cars = num(p, 'cars', 2), speed = num(p, 'speed', 5.5), steel = b.pal('#8d8f8f', 0.35, 0.9), groove = b.pal('#3a3b3b', 0.8), pole = b.pal('#2f3433', 0.5, 0.5), wire = b.pal('#1b1c1c', 0.5, 0.6);
  // Rails sunk in the paving, the wire overhead on poles and spans
  b.shadow(false, () => {
    for (let s = 0; s < L - 2; s += 2) {
      const a = along(TRAM, s), c = along(TRAM, Math.min(L, s + 2)), ya = tramY(s) + 0.03, yc = tramY(Math.min(L, s + 2)) + 0.03;
      for (const e of [-1, 1]) { const o = (e * GAUGE) / 2, nx = -a.dir[1], nz = a.dir[0], mx = -c.dir[1], mz = c.dir[0]; b.quad(steel, [a.p[0] + nx * (o - 0.04), ya, a.p[1] + nz * (o - 0.04)], [a.p[0] + nx * (o + 0.04), ya, a.p[1] + nz * (o + 0.04)], [c.p[0] + mx * (o + 0.04), yc, c.p[1] + mz * (o + 0.04)], [c.p[0] + mx * (o - 0.04), yc, c.p[1] + mz * (o - 0.04)]); b.quad(groove, [a.p[0] + nx * (o - 0.09), ya - 0.005, a.p[1] + nz * (o - 0.09)], [a.p[0] + nx * (o - 0.04), ya - 0.005, a.p[1] + nz * (o - 0.04)], [c.p[0] + mx * (o - 0.04), yc - 0.005, c.p[1] + mz * (o - 0.04)], [c.p[0] + mx * (o - 0.09), yc - 0.005, c.p[1] + mz * (o - 0.09)]); }
    }
  });
  const wireAt = (s: number): P3 => { const a = along(TRAM, s); return [a.p[0], tramY(s) + 5.7, a.p[1]]; };
  for (let s = 0; s < L; s += 4) { const q0 = wireAt(s), q1 = wireAt(Math.min(L, s + 4)); b.tube(wire, [q0, q1], 0.012, { seg: 3 }); }
  for (let s = 6; s < L; s += 26) { const a = along(TRAM, s), y = tramY(s), x = a.p[0] - a.dir[1] * 4.6, z = a.p[1] + a.dir[0] * 4.6; b.cyl(pole, [0.12, 0.09], 6.6, [x, y + 3.3, z], { seg: 8 }); b.tube(pole, [[x, y + 6.1, z], [a.p[0], y + 5.85, a.p[1]]], 0.03, { seg: 4 }); b.cbox('metal', [0.3, 6.6, 0.3], [x, y + 3.3, z]); }
  // The cars go up and come down again
  for (let i = 0; i < cars; i++) {
    const phase = i / cars;
    b.node((t, o) => {
      const u = (t * speed + phase * 2 * L) % (2 * L), s = Math.min(L - CAR / 2, Math.max(CAR / 2, u < L ? u : 2 * L - u)), a = along(TRAM, s), up = u < L;
      const y0 = tramY(s - 3), y1 = tramY(s + 3), pitch = Math.atan2(y1 - y0, 6) * 180 / Math.PI, yaw = Math.atan2(-a.dir[0], -a.dir[1]) * 180 / Math.PI;
      o.copy(xform([a.p[0], tramY(s), a.p[1]], [up ? pitch : -pitch, up ? yaw : yaw + 180, 0]));
    }, () => car(b));
  }
}

// ───────── Ferries

function ferry(b: Build, p: Record<string, number | string | boolean>): void {
  const R = num(p, 'circle', 0), seed = num(p, 'seed', 1), v = 6.5, white = b.pal('#eeeeea', 0.4), orange = b.pal('#e86a1c', 0.4), dark = b.pal('#24292d', 0.2, 0.3), grey = b.pal('#8a8f92', 0.6);
  b.node((t, o) => { if (R <= 0) { o.copy(xform([0, 0.05 * Math.sin(t * 0.6 + seed), 0], [0.3 * Math.sin(t * 0.5), 0, 0.5 * Math.sin(t * 0.43 + seed)])); return; } const a = seed + (t * v) / R; o.copy(xform([Math.cos(a) * R, 0.04 * Math.sin(t * 0.7), Math.sin(a) * R], [0, (-a * 180) / Math.PI, 0])); }, () => {
    // Twin hulls, the main deck, a cabin with a band of windows, the wheelhouse on top; bow along -Z
    for (const e of [-1, 1]) { b.box(white, [2.4, 2.2, 38], [e * 4.4, 0.4, 0], { bevel: 0.4 }); b.box(orange, [2.42, 0.5, 38.02], [e * 4.4, 1.1, 0], {}); }
    b.box(white, [11.4, 1.0, 36], [0, 1.9, 0], { bevel: 0.2 });
    b.box(orange, [11.0, 2.6, 26], [0, 3.7, 1.5], { bevel: 0.25 });
    b.box(dark, [11.08, 1.2, 24.5], [0, 3.9, 1.5], {});
    b.box(white, [11.2, 0.3, 27], [0, 5.15, 1.5], {});
    b.box(white, [6, 2.0, 6], [0, 6.3, -5], { bevel: 0.2 }); b.box(dark, [6.05, 0.8, 5], [0, 6.7, -5.4], {});
    b.cyl(grey, 0.1, 3, [0, 8.6, -5], { seg: 6 });
    for (const e of [-1, 1]) b.box(grey, [0.08, 1.0, 30], [e * 5.65, 2.9, 0], {});
    b.cbox('metal', [11.4, 7, 38], [0, 2.8, 0]);
  });
}

// ───────── The south bank

function farShore(b: Build): void {
  // Hills of Almada beyond the water, the statue on its pedestal on the cliff, the bridge to the west. All in haze, so plain colours suffice.
  const land = b.pal('#6c7258', 0.95), cliff = b.pal('#6e6550', 0.95), town = b.pal('#e3ddd0', 0.9), roofs = b.pal('#b56a4a', 0.9), stone = b.pal('#d8d2c4', 0.8), red = b.pal('#b4452e', 0.6, 0.2);
  const shore = (x: number): number => 1450 + 180 * Math.sin(x * 0.0011 + 0.6) + 90 * Math.sin(x * 0.0037);
  // Almada stands high on its cliffs to the south-west, towards Seixal and Barreiro in the east the bank falls low and flat
  const ramp = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const top = (x: number): number => 70 + 30 * Math.sin(x * 0.0019 + 1.3) + 18 * Math.sin(x * 0.006) + 55 * ramp(-300, -1300, x) - 45 * ramp(400, 1500, x);
  b.shadow(false, () => {
    const rise = (x: number, v: number): number => (v < 0.12 ? v / 0.12 * top(x) * 0.9 : top(x) * (0.9 + 0.1 * Math.min(1, (v - 0.12) / 0.05) + 0.2 * (v - 0.12))) - 2;
    b.grid(land, 64, 20, (u, v) => { const x = -4200 + u * 8400; return [x, rise(x, v), shore(x) + v * 900]; });
    b.grid(cliff, 90, 1, (u, v) => { const x = -4200 + u * 8400, z = shore(x); return [x, v * top(x) * 0.85 - 2, z - 6 + v * 40]; });
    // White houses and red roofs scattered on the slopes
    for (let i = 0; i < 320; i++) {
      // On the top only, sitting on the same ground as the grid (no house hangs over the slope)
      const x = -2500 + ((i * 977) % 3700), q = ((i * 613) % 100) / 100, z = shore(x) + 170 + q * 480, w = 10 + (i % 5) * 6, d = 9 + (i % 3) * 5, H = 8 + (i % 7) * 3;
      const h = Math.min(rise(x - w / 2, (z - d / 2 - shore(x - w / 2)) / 900), rise(x + w / 2, (z - d / 2 - shore(x + w / 2)) / 900)) + 2;
      // Seen only from the north: no bottoms, no backs
      b.box(town, [w, H, d], [x, h + H / 2 - 3, z], { skip: 'yZ' }); b.box(roofs, [w + 1, 1.5, d + 1], [x, h + H - 2.3, z], { skip: 'yZ' });
    }
    // Cristo Rei: a portal of four legs, the figure with its arms spread, about 2 km to the south-west; a third larger than true, so that
    // it still reads at the shortened distance through the haze
    const cx = -1340, cz = shore(cx) + 190, base = rise(cx, 190 / 900) - 4;
    b.at([cx, base, cz], () => {
      // The pedestal of 75 m is a portal of four legs, the figure of 28 m spreads its arms over the river
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) b.box(stone, [6, 70, 6], [x * 10, 35, z * 10], {});
      b.box(stone, [30, 6, 30], [0, 72, 0], {}); b.box(stone, [14, 5, 14], [0, 77.5, 0], {});
      b.cyl(stone, [4.4, 2.8], 21, [0, 90.5, 0], { seg: 10 }); b.sphere(stone, 2.3, [0, 103.4, 0], { seg: 10 });
      b.box(stone, [28, 3, 3.4], [0, 98.5, 0], {}); b.box(stone, [9, 6, 4.2], [0, 97, 0], {});
    }, [0, 40, 0], 1.3);
    // The suspension bridge: two red towers, the deck, the main cables; about 2.6 km to the west-south-west
    const bx = -2350, bz = 1050, yaw = -12;
    b.at([bx, 0, bz], () => {
      const tower = 190, span = 1013, deck = 70;
      for (const e of [-1, 1]) { const z = e * span / 2; for (const s of [-1, 1]) b.box(red, [7, tower, 7], [s * 13, tower / 2, z], {}); for (const y of [deck + 6, 120, tower - 8]) b.box(red, [26, 7, 6], [0, y, z], {}); b.box(stone, [40, 12, 30], [0, 4, z], {}); }
      b.box(red, [27, 9, span * 1.9], [0, deck, 0], {});
      for (const s of [-1, 1]) { const pts: P3[] = []; for (let i = 0; i <= 24; i++) { const t = i / 24, z = (t - 0.5) * span, y = tower - 2 - (tower - deck - 6) * (1 - (2 * t - 1) ** 2); pts.push([s * 13, y, z]); } b.tube(red, pts, 1.2, { seg: 5 }); for (const e of [-1, 1]) b.tube(red, [[s * 13, tower - 2, e * span / 2], [s * 13, deck + 2, e * span * 0.95]], 1.2, { seg: 5 }); }
    }, [0, yaw, 0]);
  });
}

// ───────── Calçada

/**
 * Black basalt and white limestone setts in waves, one tile of 5.6 m that repeats seamlessly. The limestone has gone ivory and the basalt grey
 * under the feet; three variants: plain, a patch relaid in cement, a few setts lost and a stain.
 */
const calcadaTile = (variant: number) => (g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number): void => {
  let a = 91; const r = (): number => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  const cell = 5, wave = (x: number, y: number): boolean => { const t = (y + Math.sin((x / w) * Math.PI * 4) * h * 0.09) / (h / 4); return t - Math.floor(t) < 0.4; };
  // Dirt that repeats with the tile: darker in broad soft bands
  const dirt = (x: number, y: number): number => 0.92 + 0.08 * Math.sin((x / w) * Math.PI * 2 + 1.3) * Math.sin((y / h) * Math.PI * 4 + 0.4);
  g.fillStyle = '#625e56'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += cell) for (let x = 0, o = (y / cell) % 2 ? cell / 2 : 0; x < w + cell; x += cell) {
    const px = x - o + (r() - 0.5), py = y + (r() - 0.5) * 0.6, black = wave(px + cell / 2, py + cell / 2), v = r(), d = dirt(px, py);
    g.fillStyle = black ? `rgb(${(94 + v * 22) * d},${(91 + v * 20) * d},${(86 + v * 20) * d})` : `rgb(${(190 + v * 24) * d},${(182 + v * 24) * d},${(165 + v * 22) * d})`;
    g.fillRect(((px % w) + w) % w, py, cell - 1, cell - 1);
  }
  let q = 17 + variant * 131; const rv = (): number => { q = (q * 16807) % 2147483647; return q / 2147483647; };
  if (variant === 1) {
    // Relaid in a hurry: a patch of cement with setts pressed in at random, its edge ragged
    const cx = w * (0.3 + rv() * 0.4), cy = h * (0.3 + rv() * 0.4), rx = w * 0.13, ry = h * 0.09;
    g.fillStyle = '#8b867b'; g.beginPath(); for (let i = 0; i < 14; i++) { const t = (i / 14) * Math.PI * 2, k = 0.8 + rv() * 0.35; g.lineTo(cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k); } g.closePath(); g.fill();
    for (let i = 0; i < 70; i++) { const x = cx + (rv() - 0.5) * rx * 1.5, y = cy + (rv() - 0.5) * ry * 1.5, v = rv(); g.fillStyle = v < 0.3 ? `rgb(${86 + v * 30},${84 + v * 30},${80 + v * 30})` : `rgb(${188 + v * 30},${182 + v * 30},${168 + v * 28})`; g.save(); g.translate(x, y); g.rotate(rv()); g.fillRect(-2, -2, cell - 1, cell - 1); g.restore(); }
  } else if (variant === 2) {
    // Setts lost: dark holes with sand in them, and an old stain
    for (let i = 0; i < 9; i++) { const x = w * (0.15 + rv() * 0.7), y = h * (0.15 + rv() * 0.7); g.fillStyle = '#4a4339'; g.fillRect(x, y, cell * (1 + Math.floor(rv() * 2)), cell); }
    const sx = w * (0.25 + rv() * 0.5), sy = h * (0.25 + rv() * 0.5), grd = g.createRadialGradient(sx, sy, 2, sx, sy, w * 0.16);
    grd.addColorStop(0, 'rgba(40,34,26,0.32)'); grd.addColorStop(1, 'rgba(40,34,26,0)'); g.fillStyle = grd; g.fillRect(sx - w * 0.16, sy - w * 0.16, w * 0.32, w * 0.32);
  }
};
/** Rua Augusta in black and white waves, a band of the same round the platform of the king. Laid on the ground of the plan. */
function calcada(b: Build): void {
  const S = [0, 1, 2].map((i) => b.art(`lx-calcada-${i}`, 512, 512, calcadaTile(i) as never)), T = 5.6, lift = 0.035;
  const tile = (x0: number, z0: number, x1: number, z1: number): void => { const h = Math.abs(Math.round(x0 * 7.3 + z0 * 3.1)) % 7, s = S[h === 3 ? 1 : h === 5 ? 2 : 0]!; b.quad(s, [x0, ground(x0, z1) + lift, z1], [x1, ground(x1, z1) + lift, z1], [x1, ground(x1, z0) + lift, z0], [x0, ground(x0, z0) + lift, z0]); };
  b.shadow(false, () => {
    // Across the streets with traffic the paving is broken off
    const road = (z: number): boolean => EW.some((e) => (e.id === 'comercio' || e.id === 'conceicao') && Math.abs(z - e.z) < e.half - 1.2);
    for (let z = -34; z > -456; z -= T) { if (road(z - T / 2)) continue; for (const x of [-T, 0]) tile(x, z - T, x + T, z); }
    const [kx, kz] = KING, hx = 10.5, hz = 8.5, wd = 4.2;
    for (let x = kx - hx - wd; x < kx + hx + wd - 0.01; x += (2 * (hx + wd)) / 8) { const x1 = x + (2 * (hx + wd)) / 8; tile(x, kz - hz - wd, x1, kz - hz); tile(x, kz + hz, x1, kz + hz + wd); }
    for (let z = kz - hz; z < kz + hz - 0.01; z += hz / 2) { tile(kx - hx - wd, z, kx - hx, z + hz / 2); tile(kx + hx, z, kx + hx + wd, z + hz / 2); }
  });
}

export const RIVER_PREFABS = [
  def('lx_calcada', ['Calçada of Rua Augusta', 'Rua Augusta’nın calçada’sı'], 'structure', [], calcada, ['lisbon']),
  def('lx_tram', ['Tram 28 and its line', '28 numaralı tramvay ve hattı'], 'urban', [pNum('cars', ['Cars', 'Araç'], 2, 1, 4), pNum('speed', ['Speed', 'Hız'], 5.5, 2, 9, 0.5)], tramline, ['lisbon']),
  def('lx_ferry', ['River ferry', 'Nehir vapuru'], 'vehicle', [pNum('circle', ['Circle radius', 'Daire yarıçapı'], 0, 0, 600), pSeed()], ferry, ['lisbon', 'water']),
  def('lx_far', ['South bank of the Tagus', 'Tejo’nun güney kıyısı'], 'structure', [], farShore, ['lisbon']),
];
