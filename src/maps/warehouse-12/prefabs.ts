// Pieces of Warehouse 12: the shell with its rooflights, racking with a cross cut, the spiral buffer in the middle, mezzanine, dock wall,
// tape gates and the light shafts.
import * as THREE from 'three';
import type { PrefabContext } from '../../core/types';
import { bool, color, num, prefab, seed, select } from '../../world/prefabs/industrial/define';
import { clamp, DEG, rect, type Kit, type P2, type P3 } from '../../world/prefabs/industrial/kit';
import { cartons, pallet } from '../../world/prefabs/industrial/machines';
import { batten, conc, concSlab, footing, planeTruss, railing, steelStair, streaks, TEX } from '../../world/prefabs/industrial/parts';
import { canvasTexture, custom, hazard, text } from '../../world/prefabs/race/print';
import { registerPrefabs } from '../../world/prefabs/registry';
import { cell, CHORD, CUT, EAST, EAVE, HATCH, LIGHTS, MEZZ, RACK, RACK_L, RIDGE, roofY, SLOPE, SPIRAL, SUN, WELL, X, YARD, Z } from './plan';

const RED = '#b3261c', WHITE = '#d9dcd8', YELLOW = '#e2b11c', COOL = '#e8f0ff', WARM = '#ffd7a0', STEEL = '#8e989b';

// ───────── prints: signs, numbers and floor paint in one picture

const PX = 1024;
type Box = [number, number, number, number];
const PRINT = {
  big: [0, 0, 420, 420] as Box, name: [430, 0, 590, 100] as Box, clear: [430, 110, 590, 80] as Box, paint: [430, 200, 250, 110] as Box, arrow: [700, 200, 110, 110] as Box, zebra: [820, 200, 200, 110] as Box,
  carton: [430, 320, 200, 100] as Box,
};
const digit = (n: number): Box => [((n - 1) % 10) * 100 + 2, 430 + Math.floor((n - 1) / 10) * 100, 96, 96];
const letter = (c: string): Box => [(c.charCodeAt(0) - 65) * 100 + 2, 640, 96, 96];
function drawPrints(c: CanvasRenderingContext2D): void {
  let s = 7; const r = (): number => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  /** Rubs paint off a cell. */
  const wornCell = (b: Box, n: number, size: number): void => { c.save(); c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { c.globalAlpha = 0.15 + 0.6 * r(); c.beginPath(); const x = b[0] + r() * b[2], y = b[1] + r() * b[3]; c.ellipse(x, y, size * r() + 0.6, size * 0.4 * r() + 0.5, r() * 3, 0, 7); c.fill(); } c.restore(); };
  c.fillStyle = c.strokeStyle = '#ffffff';
  text(c, '12', 210, 210, 390, { align: 'center', weight: 1.5 }); wornCell(PRINT.big, 700, 5);
  text(c, 'WAREHOUSE 12', 725, 50, 74, { align: 'center', weight: 1.3, maxWidth: 570 });
  text(c, 'KEEP CLEAR', 725, 150, 60, { align: 'center', weight: 1.2, maxWidth: 560 }); wornCell(PRINT.clear, 260, 4);
  c.fillRect(436, 206, 238, 98); wornCell(PRINT.paint, 500, 5);
  c.beginPath(); for (const [i, [x, y]] of ([[755, 206], [802, 252], [774, 252], [774, 304], [736, 304], [736, 252], [708, 252]] as const).entries()) if (i) c.lineTo(x, y); else c.moveTo(x, y); c.fill(); wornCell(PRINT.arrow, 200, 4);
  for (let i = 0; i < 4; i++) c.fillRect(826 + i * 50, 206, 26, 98); wornCell(PRINT.zebra, 420, 4);
  // Print on cartons: bar code, two arrows, lines of text
  c.fillStyle = '#2a2320'; for (let i = 0, x = 442; i < 22; i++) { const w = 1 + r() * 3; c.fillRect(x, 332, w, 40); x += w + 1.5 + r() * 2; }
  for (const x of [560, 590]) { c.beginPath(); c.moveTo(x, 330); c.lineTo(x + 12, 346); c.lineTo(x + 4, 346); c.lineTo(x + 4, 372); c.lineTo(x - 4, 372); c.lineTo(x - 4, 346); c.lineTo(x - 12, 346); c.fill(); }
  for (let i = 0; i < 3; i++) c.fillRect(442, 384 + i * 10, 150 - i * 34, 4);
  c.strokeStyle = c.fillStyle = '#ffffff'; for (let i = 1; i <= 20; i++) { const [x, y, w, h] = digit(i); text(c, String(i), x + w / 2, y + h / 2, 74, { align: 'center', weight: 1.35, maxWidth: 88 }); }
  for (const l of 'ABCDEFGH') { const [x, y, w, h] = letter(l); text(c, l, x + w / 2, y + h / 2, 74, { align: 'center', weight: 1.35 }); }
}
const inkMaterial = (ctx: PrefabContext): THREE.Material => custom(ctx, 'w12 ink', () => new THREE.MeshStandardMaterial({
  map: canvasTexture('w12 ink', PX, PX, PX, PX, drawPrints), vertexColors: true, roughness: 0.62, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
}));
/** Print in the local XY plane facing +Z. */
function ink(k: Kit, b: Box, x: number, y: number, w: number, h: number, o: { z?: number; rot?: number; css?: string; alpha?: number } = {}): void {
  const c = new THREE.Color(o.css ?? '#ffffff'), sh = k.shadow; k.shadow = false;
  k.hit(null, () => k.at(x, y, o.z ?? 0.006, () => {
    k.use(inkMaterial(k.ctx), [c.r, c.g, c.b], o.alpha ?? 1);
    const u0 = (b[0] + 1) / PX, u1 = (b[0] + b[2] - 1) / PX, v0 = 1 - (b[1] + b[3] - 1) / PX, v1 = 1 - (b[1] + 1) / PX;
    k.quad([-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0], { uv: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] });
  }, 0, 0, o.rot ?? 0));
  k.shadow = sh;
}
/** The same on the floor; `heading` 0 reads from the south. */
const floorInk = (k: Kit, b: Box, x: number, z: number, w: number, d: number, rot = 0, css = YELLOW, alpha = 0.9, y = 0.004): void => { k.at(x, y, z, () => ink(k, b, 0, 0, w, d, { css, alpha, z: 0 }), rot, -90); };
/** Painted line in pieces, so that the worn spots do not stretch. */
function stripe(k: Kit, ax: number, az: number, bx: number, bz: number, w = 0.12, css = YELLOW, y?: number): void {
  const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 3)), rot = Math.atan2(-(bz - az), bx - ax) / DEG;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; floorInk(k, PRINT.paint, ax + (bx - ax) * t, az + (bz - az) * t, len / n + 0.01, w, rot, css, 0.92, y); }
}
const tapeMaterial = (ctx: PrefabContext): THREE.Material => custom(ctx, 'w12 tape', () => {
  const map = canvasTexture('w12 tape', 128, 128, 128, 128, (c) => { hazard(c, 0, 0, 128, 128, 64, '#17181a', '#efb916'); c.globalAlpha = 0.18; c.fillStyle = '#ffffff'; for (let i = 0; i < 7; i++) c.fillRect(0, (i * 41) % 128, 128, 2); }, { repeat: true });
  map.repeat.set(4, 4);
  return new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.38 });
});
const tape = (k: Kit): Kit => k.use(tapeMaterial(k.ctx));

/** Worn power floated floor. */
const floorTop = (k: Kit): Kit => k.tex('garage_floor', { variation: 0.7, roughness: 0.5, wetness: 0, overlay: { texture: 'damaged_concrete_floor', amount: 0.06, scale: 4.1 } }, [1.14, 1.27, 1.38]);

// ───────── shell

const roofFrame = (k: Kit, s: 1 | -1, f: () => void): void => { k.at(0, RIDGE, 0, f, s > 0 ? 180 : 0, -(90 + SLOPE / DEG)); };
const RUN = Math.hypot(Z, RIDGE - EAVE) + 0.5;

const shell = prefab({
  id: 'w12_shell', en: 'Warehouse shell', tr: 'Depo kabuğu', cat: 'industrial', tags: ['warehouse', 'building'],
  params: [select('part', 'Part', 'Parça', 'roof', [['roof', 'Roof', 'Çatı'], ['floor', 'Floor', 'Zemin'], ['north', 'North wall', 'Kuzey duvarı'], ['west', 'West wall', 'Batı duvarı'], ['east', 'East wall', 'Doğu duvarı'], ['girder', 'Girder', 'Ana kiriş']])],
  tex: [...TEX.floor, ...TEX.conc, ...TEX.precast],
  build(k, p) {
    const part = p.s('part');
    k.solid = 'metal';
    if (part === 'floor') {
      k.hit('concrete', () => { conc(k, 0.85).box(0, YARD / 2 - 0.2, 0, X * 2 + 0.3, -YARD + 0.38, Z * 2 + 0.3, { align: true, skip: '+y-y' }); floorTop(k).quad([-X, 0, Z + 0.15], [X, 0, Z + 0.15], [X, 0, -Z], [-X, 0, -Z], { align: true }); });
      // Saw cut joints every 5 m
      k.detail(70, () => { k.matte('#1b1a18'); for (let x = -X + 5; x < X; x += 5) k.box(x, 0.0005, 0, 0.012, 0.002, Z * 2, { skip: '-y-x+x-z+z' }); for (let z = -Z + 6; z < Z; z += 6) k.box(0, 0.0005, z, X * 2, 0.002, 0.012, { skip: '-y-x+x-z+z' }); });
      return;
    }
    if (part === 'girder') {
      k.steel(WHITE, 0.08); planeTruss(k, [-X + 0.2, CHORD - 1.35, 0], [X - 0.2, CHORD - 1.35, 0], 1.3, 40, 0.15, 0.08, 'warren');
      return;
    }
    if (part === 'roof') {
      for (const s of [1, -1] as const) roofFrame(k, s, () => {
        const e = X + 0.6, holes = LIGHTS.x.map((x) => rect(x - LIGHTS.half, LIGHTS.from, x + LIGHTS.half, LIGHTS.to));
        const outer: P2[] = [[-e, 0], [-HATCH, 0], [-HATCH, HATCH], [HATCH, HATCH], [HATCH, 0], [e, 0], [e, RUN], [-e, RUN]];
        k.ribbed('#9aa3a6', 0.16).poly(outer, holes, 0.08, { z: 0.09 }); k.hit(null, () => k.ribbed('#dfe2df', 0.04).poly(outer, holes, 0.02, { z: 0 }));
        // Rooflights: kerb, twin wall sheets, glazing bars
        for (const x of LIGHTS.x) {
          const w = LIGHTS.half * 2, h = LIGHTS.to - LIGHTS.from, y = (LIGHTS.from + LIGHTS.to) / 2;
          k.steel('#c9cdca', 0.1); for (const q of [-1, 1]) { k.box(x + q * LIGHTS.half, y, 0.14, 0.08, h + 0.1, 0.4); k.box(x, y + q * h / 2, 0.14, w, 0.08, 0.4); }
          k.hit(null, () => { for (let i = 1; i < 5; i++) k.box(x, LIGHTS.from + (i / 5) * h, 0.3, w, 0.05, 0.05, { skip: '-x+x' }); k.box(x, y, 0.3, 0.05, h, 0.05, { skip: '-y+y' }); });
          k.shadow = false;
          k.hit('glass', () => { k.use(k.s.glass, [1, 1, 1], 0.75); for (let i = 0; i < 5; i++) for (const q of [-1, 1]) { const y0 = LIGHTS.from + (i / 5) * h, x0 = q < 0 ? x - LIGHTS.half : x; k.quad([x0, y0, 0.33], [x0 + LIGHTS.half, y0, 0.33], [x0 + LIGHTS.half, y0 + h / 5, 0.33], [x0, y0 + h / 5, 0.33], { uv: [[0, 0], [0.8, 0], [0.8, 0.8], [0, 0.8]] }); } });
          // Seen from below the twin wall sheets are the brightest thing in the hall
          k.hit(null, () => { k.use(k.s.lamp('#eef4ff', 1.5)); for (let i = 0; i < 5; i++) { const y0 = LIGHTS.from + (i / 5) * h; k.quad([x + LIGHTS.half, y0, 0.327], [x - LIGHTS.half, y0, 0.327], [x - LIGHTS.half, y0 + h / 5, 0.327], [x + LIGHTS.half, y0 + h / 5, 0.327]); } });
          k.shadow = true;
        }
        // Purlins
        k.hit(null, () => { k.metal('#b2b8b9', 0.03); for (let j = 1; j <= 13; j++) { const y = j * 2.12; if (y < HATCH + 0.1) for (const q of [-1, 1]) k.channel([q * HATCH, y, -0.1], [q * X, y, -0.1], 0.2, 0.07, [0, 0, 1]); else k.channel([-X, y, -0.1], [X, y, -0.1], 0.2, 0.07, [0, 0, 1]); } });
        // Smoke hatch: red kerb and the wing that stands open
        k.steel(RED, 0.12); k.box(0, HATCH + 0.04, 0.12, HATCH * 2 + 0.2, 0.12, 0.5); for (const q of [-1, 1]) k.box(q * (HATCH + 0.04), HATCH / 2, 0.12, 0.12, HATCH, 0.5);
        k.at(0, HATCH + 0.12, 0.42, () => { k.steel('#c9cdca', 0.08).box(0, 1.25, 0, HATCH * 2, 2.5, 0.06); k.steel(RED, 0.1); for (const q of [-1, 0, 1]) k.box(q * HATCH * 0.92, 1.25, -0.06, 0.08, 2.5, 0.08); for (const q of [-1, 1]) k.beam([q * HATCH * 0.8, 1.3, -0.05], [q * HATCH * 0.8, 0.2, -0.9], 0.04); }, 0, 66);
        k.steel('#c9cdca', 0.1).box(0, RUN + 0.1, -0.05, e * 2, 0.24, 0.26);
      });
      // Ridge cap
      k.steel('#7f888b', 0.15); for (const q of [-1, 1]) k.box(q * (X + 0.6 + HATCH) / 2, RIDGE + 0.17, 0, X + 0.6 - HATCH, 0.05, 0.7);
      return;
    }
    // Walls: concrete upstand, white liner inside, dark cladding outside, rails and wind posts
    const long = part === 'north', L = long ? X * 2 : Z * 2, east = part === 'east';
    const at = (f: () => void): void => { if (long) k.at(0, 0, -Z, f, 180); else k.at(east ? X : -X, 0, 0, f, east ? 90 : -90); };
    at(() => {
      const gable: P2[] = [[-L / 2, YARD], [L / 2, YARD], [L / 2, EAVE], ...(long ? [] : [[0, RIDGE] as P2]), [-L / 2, EAVE]], door = east ? [rect(-EAST.z - EAST.w / 2, 0, -EAST.z + EAST.w / 2, EAST.h)] : [];
      k.ribbed('#59666c', 0.12).poly(gable, door, 0.1, { z: 0.11 }); k.hit(null, () => k.ribbed(WHITE, 0.05).poly(gable, door, 0.03, { z: 0.03 }));
      k.hit(null, () => k.steel(RED, 0.1).box(0, EAVE - 1.1, 0.17, L, 0.7, 0.03));
      const up = (x0: number, x1: number): void => { k.hit('concrete', () => k.tex('concrete_wall_001', { variation: 0.4 }, [0.86, 0.92, 1]).box((x0 + x1) / 2, 0.9, -0.05, x1 - x0, 1.8, 0.26, { align: true, skip: '-y' })); k.at(0, 0, -0.19, () => footing(k, x0, x1, 0, 0.5, { moss: 0, alpha: 0.5 }), 180); };
      if (east) { up(-L / 2, -EAST.z - EAST.w / 2); up(-EAST.z + EAST.w / 2, L / 2); } else up(-L / 2, L / 2);
      k.hit(null, () => { k.metal('#b2b8b9', 0.03); for (const y of [3.4, 5.6, 7.8, 10]) { if (y < EAST.h && east) { k.channel([-L / 2, y, -0.09], [-EAST.z - EAST.w / 2, y, -0.09], 0.2, 0.07, [0, 0, 1]); k.channel([-EAST.z + EAST.w / 2, y, -0.09], [L / 2, y, -0.09], 0.2, 0.07, [0, 0, 1]); } else k.channel([-L / 2, y, -0.09], [L / 2, y, -0.09], 0.2, 0.07, [0, 0, 1]); } });
      if (!long) { k.steel(WHITE, 0.08); for (const x of [-9, 0, 9]) k.ibeam([x, 0, -0.38], [x, roofY(x) - 0.25, -0.38], 0.36, 0.2, [0, 0, 1]); }
      if (long) {
        // The number behind the spiral, seen from the whole hall
        k.at(0, 0, -0.24, () => { k.hit(null, () => k.steel('#e6e8e4', 0.04).box(0, 6.7, 0, 17, 8, 0.05)); ink(k, PRINT.big, 0, 6.7, 7.6, 7.6, { z: 0.03, css: RED }); }, 180);
      }
      if (east) {
        const x = -EAST.z, w = EAST.w, h = EAST.h;
        k.steel(YELLOW, 0.2); for (const q of [-1, 1]) k.box(x + q * (w / 2 + 0.09), h / 2, -0.05, 0.2, h, 0.4); k.box(x, h + 0.1, -0.05, w + 0.4, 0.22, 0.4); k.steel('#c4c9c8', 0.1).cyl([x - w / 2 - 0.2, h + 0.55, -0.45], [x + w / 2 + 0.2, h + 0.55, -0.45], 0.34, 0.34, 16, { caps: true });
        for (const q of [-1, 1]) k.at(x + q * (w / 2 + 0.75), 0, -0.55, () => { k.steel(YELLOW, 0.25).cyl([0, 0, 0], [0, 1.1, 0], 0.09, 0.09, 12, { capB: true }); });
        k.opening(x, h / 2, 0, w - 0.2, h - 0.2);
        // Ramp down to the yard
        k.hit('concrete', () => k.at(x, 0, 0.17, () => conc(k, 0.9).poly([[0, YARD], [12, YARD], [0, 0]], [], w + 1.6), -90));
      }
      k.at(0, 0, 0.16, () => { streaks(k, -L / 2, L / 2, EAVE - 0.3, 2.4, { density: 0.35, alpha: 0.5 }); });
      ink(k, PRINT.name, long ? 0 : 6, 8.2, long ? 26 : 20, long ? 4.4 : 3.4, { z: 0.19, css: '#e6e8e4' });
    });
  },
});

const truss = prefab({
  id: 'w12_truss', en: 'Roof truss', tr: 'Çatı makası', cat: 'industrial', tags: ['warehouse', 'gap'],
  params: [bool('columns', 'Inner columns', 'İç kolonlar', false)], tex: [...TEX.conc],
  build(k, p) {
    // Origin on the floor in the middle of the hall, the truss runs along z
    k.solid = 'metal'; k.steel(WHITE, 0.08);
    k.at(0, 0, 0, () => planeTruss(k, [-Z + 0.5, CHORD, 0], [Z - 0.5, CHORD, 0], EAVE - CHORD - 0.35, 14, 0.15, 0.08, 'pratt', { rise: RIDGE - EAVE - 0.05 }), 90);
    for (const s of [-1, 1]) { k.steel(WHITE, 0.08).ibeam([0, 0, s * (Z - 0.42)], [0, EAVE - 0.2, s * (Z - 0.42)], 0.36, 0.22, [0, 0, 1]); guard(k, 0, s * (Z - 0.75), 0.4); }
    if (p.b('columns')) for (const z of [-9, 9]) { k.steel(WHITE, 0.08).ibeam([0, 0, z], [0, CHORD, z], 0.34, 0.3, [1, 0, 0]); k.box(0, 0.02, z, 0.5, 0.04, 0.5); }
  },
});
/** Column protector in hazard tape. */
function guard(k: Kit, x: number, z: number, s: number): void { k.at(x, 0, z, () => { tape(k); for (const [a, b, sx, sz] of [[0, 1, s, 0.06], [1, 0, 0.06, s], [-1, 0, 0.06, s], [0, -1, s, 0.06]] as const) k.box(a * s / 2, 0.45, b * s / 2, sx, 0.9, sz, { align: true }); }); }

// ───────── racking

const BROWN = ['#a77f52', '#b08a5e', '#9b7348', '#bfa378', '#8f6c44', '#b9b4a8'], CRATES = ['#27588c', '#a5291f', '#2f6b4a', '#51595e'];
/** What stands on one pallet place. */
function goods(k: Kit, h: number): void {
  const w = 0.8, d = 1.16, t = k.rnd(), y = 0.15; let top = y;
  k.hit(null, () => {
    k.tex('raw_plank_wall', { variation: 0.3 }, [0.56, 0.6, 0.66]); for (const x of [-1, 0, 1]) k.box(x * (w / 2 - 0.05), 0.055, 0, 0.1, 0.09, d, { skip: '-y+y' }); k.box(0, 0.125, 0, w, 0.045, d);
    if (t < 0.08) { for (let i = 1; i < 6; i++) k.box(k.r(-0.02, 0.02), 0.125 + i * 0.14, k.r(-0.02, 0.02), w, 0.1, d); top = 0.9; return; }
    if (t < 0.62) {
      const css = k.pick(BROWN), nx = k.i(1, 2), bh = k.pick([0.3, 0.36, 0.45]), ny = Math.max(1, Math.round((h * k.r(0.6, 1)) / bh)); top = y + ny * bh;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (j === ny - 1 && ny > 1 && k.chance(0.18)) continue; k.matte(css, k.r(0.05, 0.3)).box((i + 0.5) * w / nx - w / 2 + k.r(-0.008, 0.008), y + (j + 0.5) * bh, k.r(-0.012, 0.012), w / nx - 0.014, bh - 0.008, d - 0.04, { skip: '-y' }); }
      k.detail(26, () => { for (const s of [1, -1]) k.at(0, 0, 0, () => { for (let i = 0; i < nx; i++) ink(k, PRINT.carton, (i + 0.5) * w / nx - w / 2, y + bh * (k.i(0, ny - 1) + 0.5), 0.3, 0.15, { z: d / 2 - 0.005 }); }, s > 0 ? 0 : 180); });
    } else if (t < 0.78) { top = y + h * k.r(0.7, 0.95); const css = k.pick(['#c9cfcf', '#aebcc4', '#cfc6b2', '#33393d']), n = Math.max(2, Math.round((top - y) / 0.27)), q = (top - y) / n; for (let j = 0; j < n; j++) k.matte(css, 0.06 + 0.1 * (j % 2)).box(k.r(-0.008, 0.008), y + (j + 0.5) * q, k.r(-0.008, 0.008), w - 0.04, q + 0.004, d - 0.06, { bevel: 0.028, skip: '-y' }); k.matte('#eef2f3', 0.04); for (let j = 1; j < n; j += 2) k.box(0, y + j * q, 0, w - 0.028, 0.07, d - 0.048, { skip: '-y+y' }); }
    else if (t < 0.9) { const css = k.pick(CRATES), n = Math.max(2, Math.floor(h / 0.3)); top = y + n * 0.3; k.steel(css, 0.06); for (let j = 0; j < n; j++) for (const z of [-1, 1]) { k.box(0, y + j * 0.3 + 0.13, z * d / 4, w - 0.06, 0.26, d / 2 - 0.05, { skip: '-y' }); k.box(0, y + j * 0.3 + 0.279, z * d / 4, w - 0.03, 0.042, d / 2 - 0.03); } }
    else { const css = k.pick(['#24568c', '#24568c', '#8c2f28', '#d9d6cc']); top = y + 0.9; for (const z of [-0.29, 0.29]) { k.steel(css, 0.08).cyl([0, y, z], [0, top, z], 0.285, 0.285, 14, { capB: true }); k.steel(css, 0.2); for (const q of [0.3, 0.6]) k.cyl([0, y + q, z], [0, y + q + 0.025, z], 0.296, 0.296, 14); } }
  });
  k.cbox(0, top / 2, 0, w, top, d - 0.03, 'foam');
}
const rack = prefab({
  id: 'w12_rack', en: 'Racking module', tr: 'Raf modülü', cat: 'industrial', tags: ['warehouse', 'gap'],
  params: [bool('double', 'Back to back', 'Sırt sırta', true), bool('cut', 'Tunnel bay', 'Tünel gözü', false), select('end', 'End frame', 'Son dikme', 'none', [['none', 'None', 'Yok'], ['west', 'West end', 'Batı ucu'], ['east', 'East end', 'Doğu ucu']]), num('fill', 'Filled', 'Doluluk', 0.86, 0, 1, 0.02), seed(1)],
  tex: [...TEX.pine],
  build(k, p) {
    const n = RACK.bays, B = RACK.bay, D = RACK.depth, lh = RACK.level, lv = RACK.levels, H = lv * lh + 0.3, dbl = p.b('double'), end = p.s('end'), x = (i: number) => i * B - RACK_L / 2, cut = p.b('cut') ? CUT.bay : -1;
    k.solid = 'metal';
    for (const s of dbl ? [1, -1] : [1]) k.at(0, 0, dbl ? s * (D + RACK.flue) / 2 : 0, () => {
      // The right hand frame belongs to the next module
      for (let i = 0; i <= n; i++) {
        if (i === n && end !== 'east') continue;
        const tunnel = i === cut || i === cut + 1;
        for (const z of [-1, 1]) { k.steel('#1f4a78', 0.1).box(x(i), H / 2, z * (D / 2 - 0.045), 0.1, H, 0.085); k.hit(null, () => k.box(x(i), 0.008, z * (D / 2 - 0.045), 0.17, 0.016, 0.15)); }
        k.hit(null, () => { k.steel('#1f4a78', 0.1); const m = 6; for (let j = 0; j < m; j++) { const a = 0.2 + j * (H - 0.3) / m, b = 0.2 + (j + 1) * (H - 0.3) / m; k.beam([x(i), a, (j % 2 ? 1 : -1) * (D / 2 - 0.08)], [x(i), b, (j % 2 ? -1 : 1) * (D / 2 - 0.08)], 0.03, 0.04, { caps: false }); } });
        k.cbox(x(i), H / 2, 0, 0.06, H, D - 0.1);
        if (tunnel || (i === 0 && end === 'west') || (i === n && end === 'east')) { tape(k); k.box(x(i), 0.24, s * (D / 2 + 0.05), 0.2, 0.48, 0.07, { align: true }); }
        if (tunnel) { tape(k); k.box(x(i), CUT.h / 2, s * (D / 2 + 0.003), 0.106, CUT.h, 0.02, { align: true }); }
      }
      for (let l = 1; l <= lv; l++) for (let i = 0; i < n; i++) {
        if (i === cut && l === 1) continue;
        for (const z of [-1, 1]) { if (i === cut && l === 2) tape(k).box(x(i) + B / 2, l * lh - 0.08, z * (D / 2 - 0.03), B - 0.1, 0.16, 0.055, { skip: '-x+x', align: true }); else k.steel('#cf5a18', 0.1).box(x(i) + B / 2, l * lh - 0.06, z * (D / 2 - 0.03), B - 0.1, 0.12, 0.05, { skip: '-x+x' }); }
      }
      if (cut >= 0) { k.steel('#8d9395', 0.1).box(x(cut) + B / 2, lh * 2 - 0.03, 0, B - 0.1, 0.03, D - 0.1); }
      for (let l = 0; l <= lv; l++) for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) {
        if (i === cut && l < 2) continue;
        if (!k.chance(p.n('fill') * (l === 0 ? 0.92 : l === lv ? 0.8 : 1))) continue;
        k.at(x(i) + 0.05 + (q + 0.5) * (B - 0.1) / 3 + k.r(-0.02, 0.02), l * lh, k.r(-0.03, 0.03), () => goods(k, l === lv ? 1.15 : lh - 0.42), k.r(-1.5, 1.5));
      }
      k.detail(24, () => { for (let l = 1; l <= lv; l++) for (let i = 0; i < n; i++) if (!(i === cut && l < 3)) for (let q = 0; q < 3; q++) k.matte('#e9e7dc').box(x(i) + 0.45 + q * 0.87, l * lh - 0.06, s * (D / 2 - 0.004), 0.1, 0.07, 0.003, { skip: '-x+x-y+y' }); });
    });
    if (cut >= 0) k.opening(x(cut) + B / 2, CUT.h / 2, 0, B - 0.3, CUT.h - 0.15);
  },
});
/** Clear width between two double rows. */
const AISLE = 6 - RACK.depth * 2 - RACK.flue;
const aisleSign = prefab({
  id: 'w12_aisle', en: 'Aisle sign', tr: 'Koridor tabelası', cat: 'industrial', tags: ['warehouse'],
  params: [num('n', 'Letter', 'Harf', 1, 1, 8)],
  build(k, p) {
    // Bar from rack to rack across the aisle, readable from both sides
    const l = letter(String.fromCharCode(64 + p.n('n')));
    k.solid = 'metal'; k.steel('#1f4a78', 0.08).box(0, 0, 0, AISLE, 0.12, 0.08);
    k.steel('#1f4a78', 0.05).box(0, -0.5, 0, 1.3, 0.9, 0.05); for (const s of [0, 180]) k.at(0, -0.5, 0, () => ink(k, l, 0, 0, 0.72, 0.72, { z: 0.03 }), s);
  },
});

// ───────── spiral buffer: cartons go down through the middle of the hall

const helix = (t: number): number => SPIRAL.top - (SPIRAL.top - SPIRAL.low) * t;
const spiral = prefab({
  id: 'w12_spiral', en: 'Spiral conveyor', tr: 'Spiral konveyör', cat: 'industrial', tags: ['warehouse', 'animated', 'dive'],
  build(k) {
    const { ri, ro, turns, leg, top, low } = SPIRAL, seg = turns * 32, A = (t: number): number => t * turns * Math.PI * 2, on = (r: number, t: number, y = 0): P3 => [Math.cos(A(t)) * r, helix(t) + y, Math.sin(A(t)) * r];
    k.solid = 'metal';
    // Sliding bed, its underside, side guards inside and outside
    k.metal('#c3c9cb', 0.02).grid(seg, 1, (u, v) => on(ri + 0.06 + v * (ro - ri - 0.12), u, 0.02), { back: false });
    k.steel('#8d2018', 0.05).grid(seg, 1, (u, v) => on(ro - v * (ro - ri), u, -0.1), {});
    for (const [r, s] of [[ro, 1], [ri, -1]] as const) for (const o of [0, 1]) k.steel(RED, 0.06).grid(seg, 1, (u, v) => on(r + (o ? -0.03 * s : 0), u, ((s > 0) === !o ? 1 - v : v) * 0.44 - 0.1), { solid: o === 0 });
    for (const [r, s] of [[ro, 1], [ri, -1]] as const) k.hit(null, () => k.metal('#d5d9da', 0.03).tube(Array.from({ length: seg + 1 }, (_, i): P3 => on(r - s * 0.015, i / seg, 0.36)), 0.028, 5, { solid: false }));
    // Six columns with rings and brackets
    for (let i = 0; i < 4; i++) {
      const a = (45 + i * 90) * DEG, c = Math.cos(a), s = Math.sin(a);
      k.steel('#33393d', 0.1).cyl([c * leg, 0, s * leg], [c * leg, top + 1, s * leg], 0.13, 0.13, 14, { capB: true }); k.hit(null, () => k.cyl([c * leg, 0, s * leg], [c * leg, 0.03, s * leg], 0.28, 0.28, 14, { capB: true }));
      k.hit(null, () => { tape(k).cyl([c * leg, 0.03, s * leg], [c * leg, 1.3, s * leg], 0.136, 0.136, 14); k.steel('#33393d', 0.1); for (let t = (i + 0.5) / 4 / turns; t < 1; t += 1 / turns) k.beam([c * leg, helix(t) - 0.17, s * leg], [c * ri, helix(t) - 0.17, s * ri], 0.07, 0.12); });
    }
    const ring = (r: number, y: number, w: number, h: number): void => { const n = 32; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; k.beam([Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(b) * r, y, Math.sin(b) * r], w, h, { caps: false }); } };
    k.steel(RED, 0.06); ring(leg, top + 1, 0.16, 0.22); ring(ro, low - 0.32, 0.1, 0.16);
    // A band of light under the lowest turn marks the way out
    k.hit(null, () => { k.use(k.s.lamp('#fff2dc', 9)); ring(ro - 0.2, low - 0.42, 0.05, 0.03); ring(leg, top + 1.13, 0.06, 0.04); });
    for (let i = 0; i < 4; i++) { const a = (i * 90 + 20) * DEG; k.light({ type: 'point', pos: [Math.cos(a) * 2.6, low - 0.6, Math.sin(a) * 2.6], color: '#fff2dc', intensity: 14, range: 12, bake: true }); }
    k.opening(0, top + 0.5, 0, ri * 2 - 0.1, ri * 2 - 0.1, 0, -90); k.opening(0, low - 0.2, 0, ri * 2 - 0.1, ri * 2 - 0.1, 0, -90);
    for (const yaw of [0, 90, 180, 270]) k.opening(Math.sin(yaw * DEG) * leg * 0.72, (low - 0.4) / 2, Math.cos(yaw * DEG) * leg * 0.72, 4.4, low - 0.6, yaw);
    // Cartons on their way down
    const n = 15, r = (ri + ro) / 2, T = 46;
    for (let i = 0; i < n; i++) {
      const s: P3 = [k.r(0.4, 0.62), k.r(0.2, 0.42), k.r(0.34, 0.52)], off = i / n + k.r(-0.02, 0.02), css = k.pick(['#a77f52', '#b08a5e', '#d9d6cc', '#27588c', '#9b7348']), tilt = Math.atan2(top - low, turns * Math.PI * 2 * r), R = r + k.r(-0.12, 0.12);
      const m = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YXZ');
      k.nodes.push({ animate: (t, out) => { const u = (((off + t / T) % 1) + 1) % 1, a = A(u); out.makeRotationFromEuler(e.set(tilt, -a, 0)); m.makeTranslation(Math.cos(a) * R, helix(u) + 0.03, Math.sin(a) * R); out.premultiply(m); } });
      k.node = k.nodes.length - 1; k.hit(null, () => { k.matte(css, 0.12).box(0, s[1] / 2, 0, s[2], s[1], s[0], { bevel: 0.008 }); k.detail(24, () => { for (const q of [0, 180]) k.at(0, 0, 0, () => ink(k, PRINT.carton, 0, s[1] * 0.55, 0.22, 0.11, { z: s[0] / 2 + 0.003 }), q); }); }); k.node = undefined;
    }
  },
});
/** Belt between two levels on slim trestles, along local +x from (0, y0) to (run, y1). */
const incline = prefab({
  id: 'w12_incline', en: 'Inclined belt', tr: 'Eğimli bant', cat: 'industrial', tags: ['warehouse', 'conveyor'],
  params: [num('run', 'Length (m)', 'Uzunluk (m)', 12, 2, 40, 0.1), num('y0', 'Start (m)', 'Başlangıç (m)', 5.5, 0, 12, 0.05), num('y1', 'End (m)', 'Bitiş (m)', 9.9, 0, 12, 0.05), num('legs', 'Trestles', 'Ayak', 1, 0, 6), bool('hang', 'Hung from the trusses', 'Makasa asılı', false), num('at', 'First trestle', 'İlk ayak', 0.3, 0, 1, 0.05), num('count', 'Parcels', 'Koli', 5, 0, 16), seed(1)],
  build(k, p) {
    const L = p.n('run'), a: P3 = [0, p.n('y0'), 0], b: P3 = [L, p.n('y1'), 0], W = 0.8, up = (x: number): number => a[1] + (b[1] - a[1]) * x / L, legs = p.n('legs');
    k.solid = 'metal';
    k.matte('#1d1f21', 0.2).beam(a, b, W, 0.05, { up: [0, 1, 0] });
    for (const s of [-1, 1]) { k.steel(RED, 0.08).beam([0, a[1] + 0.05, s * 0.45], [L, b[1] + 0.05, s * 0.45], 0.05, 0.3, { up: [0, 1, 0] }); k.hit(null, () => { k.steel('#33393d', 0.1).beam([0, a[1] - 0.45, s * 0.42], [L, b[1] - 0.45, s * 0.42], 0.06, 0.06); for (let x = 0; x < L - 0.4; x += 1.2) k.beam([x, up(x) - 0.1, s * 0.43], [Math.min(L, x + 0.6), up(Math.min(L, x + 0.6)) - 0.45, s * 0.43], 0.03).beam([Math.min(L, x + 0.6), up(Math.min(L, x + 0.6)) - 0.45, s * 0.43], [Math.min(L, x + 1.2), up(Math.min(L, x + 1.2)) - 0.1, s * 0.43], 0.03); }); }
    for (let i = 0; i < legs; i++) { const x = L * clamp(p.n('at') + i * 0.35, 0, 1), y = up(x) - 0.45; for (const s of [-1, 1]) { k.steel('#33393d', 0.1).beam([x, 0, s * 0.62], [x, y, s * 0.42], 0.09); k.hit(null, () => k.box(x, 0.012, s * 0.62, 0.26, 0.024, 0.26)); } k.hit(null, () => { k.beam([x, y * 0.35, -0.55], [x, y * 0.65, 0.5], 0.045); k.beam([x, y * 0.65, -0.5], [x, y * 0.35, 0.55], 0.045); }); }
    if (p.b('hang')) for (let x = 2.2; x < L; x += 10) for (const s of [-1, 1]) k.hit('metal', () => { k.metal('#8d9395', 0.1).cyl([x, up(x) - 0.45, s * 0.46], [x, CHORD, s * 0.46], 0.02, 0.02, 6); });
    const tilt = Math.atan2(b[1] - a[1], L), c = p.n('count');
    for (let i = 0; i < c; i++) {
      const s: P3 = [k.r(0.34, 0.56), k.r(0.18, 0.38), k.r(0.3, 0.55)], off = (i + k.r(0.1, 0.6)) / c, z = k.r(-0.08, 0.08), css = k.pick(['#a77f52', '#b08a5e', '#d9d6cc', '#9b7348']);
      k.nodes.push({ animate: (t, out) => { const u = 0.02 + 0.96 * ((((off + t * 0.7 / L) % 1) + 1) % 1); out.makeRotationZ(tilt).setPosition(L * u, up(L * u) + 0.03, z); } });
      k.node = k.nodes.length - 1; k.hit(null, () => k.matte(css, 0.12).box(0, s[1] / 2, 0, s[0], s[1], s[2], { bevel: 0.008 })); k.node = undefined;
    }
  },
});

// ───────── mezzanine

const mezz = prefab({
  id: 'w12_mezz', en: 'Pick mezzanine', tr: 'Toplama asma katı', cat: 'industrial', tags: ['warehouse', 'gap'], tex: [...TEX.floor, ...TEX.conc],
  build(k) {
    const { x0, x1, z0, z1, y: H, nx, nz } = MEZZ, w = (x1 - x0) / nx, d = (z1 - z0) / nz, well = cell(WELL.i, WELL.j), css = '#2e6a70';
    k.solid = 'metal';
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const x = x0 + i * w, z = z0 + j * d; k.steel(css, 0.08).box(x, H / 2 - 0.2, z, 0.2, H - 0.4, 0.2, { bevel: 0.012 }); k.hit(null, () => k.box(x, 0.012, z, 0.4, 0.024, 0.4)); k.hit(null, () => { tape(k); k.box(x, 0.55, z, 0.206, 1.1, 0.206, { align: true, skip: '-y+y' }); }); }
    for (let i = 0; i <= nx; i++) k.steel(css, 0.08).ibeam([x0 + i * w, H - 0.25, z0 - 0.08], [x0 + i * w, H - 0.25, z1 + 0.08], 0.36, 0.18);
    for (let j = 0; j <= nz; j++) k.steel(css, 0.08).ibeam([x0 - 0.08, H - 0.22, z0 + j * d], [x1 + 0.08, H - 0.22, z0 + j * d], 0.28, 0.14);
    k.hit(null, () => { k.metal('#a9afb1', 0.04); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (i !== WELL.i || j !== WELL.j) for (let q = 1; q < 6; q++) k.channel([x0 + i * w, H - 0.14, z0 + (j + q / 6) * d], [x0 + (i + 1) * w, H - 0.14, z0 + (j + q / 6) * d], 0.18, 0.06, [0, 1, 0], 0.006); });
    // Boards above, white sheet below
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      if (i === WELL.i && j === WELL.j) continue;
      const c = cell(i, j); k.hit(null, () => { k.tex('garage_floor', { variation: 0.35, roughness: 0.7 }, [1.12, 1.1, 1.02]).quad([c.x - w / 2, H, c.z + d / 2], [c.x + w / 2, H, c.z + d / 2], [c.x + w / 2, H, c.z - d / 2], [c.x - w / 2, H, c.z - d / 2], { align: true }); k.steel(WHITE, 0.04).quad([c.x - w / 2, H - 0.045, c.z - d / 2], [c.x + w / 2, H - 0.045, c.z - d / 2], [c.x + w / 2, H - 0.045, c.z + d / 2], [c.x - w / 2, H - 0.045, c.z + d / 2]); });
      k.detail(45, () => { k.matte('#24221f'); for (let q = 0; q < 5; q++) k.box(c.x, H + 0.001, c.z + (q / 5 - 0.5) * d, w, 0.002, 0.008, { skip: '-y-x+x-z+z' }); for (let q = 0; q < 10; q++) k.box(c.x + ((q % 5) / 5 - 0.5 + (q >= 5 ? 0.1 : 0)) * w, H + 0.001, c.z + (Math.floor(q / 5) * 2 + 0.5 - 2.5) * d / 5 + (q >= 5 ? -d / 5 : 0), 0.008, 0.002, d / 5, { skip: '-y-x+x-z+z' }); });
      k.cbox(c.x, H - 0.03, c.z, w, 0.06, d);
      if ((i + j) % 2 === 0) batten(k, c.x, H - 0.4, c.z, true, 1.5, WARM, 14);
    }
    // Toe plate and railing, open where the belt leaves and at the stair
    const r = (pts: P3[]): void => railing(k, pts, { css: YELLOW, wear: 0.1, every: 1.75 }), e = 0.06;
    r([[x0 + e, H, -0.9], [x0 + e, H, z0 + e], [x1 - e, H, z0 + e], [x1 - e, H, z1 - e], [x0 + 6.4, H, z1 - e]]); r([[x0 + 5.2, H, z1 - e], [x0 + e, H, z1 - e], [x0 + e, H, 0.9]]);
    const a = well.x - w / 2, b = well.x + w / 2, c0 = well.z - d / 2, c1 = well.z + d / 2; r([[a, H, c0], [b, H, c0], [b, H, c1], [a, H, c1], [a, H, c0]]);
    k.steel(YELLOW, 0.1); for (const [px, pz, sx, sz] of [[well.x, c0, w, 0.08], [well.x, c1, w, 0.08], [a, well.z, 0.08, d], [b, well.z, 0.08, d]] as const) k.box(px, H - 0.05, pz, sx, 0.34, sz);
    steelStair(k, [x0 + 5.8, 0, z1 + 5.6], [x0 + 5.8, H, z1], 1.1, { css, wear: 0.1, railCss: YELLOW });
    k.opening(well.x, H, well.z, w - 0.4, d - 0.4, 0, -90); for (let j = 0; j < nz; j++) k.opening(x0, (H - 0.45) / 2, z0 + (j + 0.5) * d, d - 0.4, H - 0.6, 90);
  },
});
/** Glass office of the shift leader; stands on the mezzanine. */
const office = prefab({
  id: 'w12_office', en: 'Shift office', tr: 'Vardiya ofisi', cat: 'industrial', tags: ['warehouse'],
  build(k) {
    const W = 7, D = 9, H = 2.9; k.solid = 'metal';
    k.steel('#dfe2df', 0.03).box(0, H + 0.08, 0, W + 0.3, 0.16, D + 0.3); k.steel(RED, 0.05).box(0, H + 0.02, 0, W + 0.34, 0.12, D + 0.34);
    for (const [x, z, sx, sz] of [[0, D / 2, W, 0.1], [0, -D / 2, W, 0.1], [W / 2, 0, 0.1, D], [-W / 2, 0, 0.1, D]] as const) k.steel('#dfe2df', 0.03).box(x, 0.45, z, sx, 0.9, sz);
    const glass = (len: number): void => { k.shadow = false; k.hit('glass', () => { k.use(k.s.glass, [0.12, 0.17, 0.18], 0.34).quad([-len / 2, 0.9, 0], [len / 2, 0.9, 0], [len / 2, H, 0], [-len / 2, H, 0], { uv: [[0, 0], [3, 0], [3, 1], [0, 1]] }); }); k.shadow = true; k.steel('#3a4247', 0.05); const n = Math.round(len / 1.5); for (let i = 0; i <= n; i++) k.box(-len / 2 + (i / n) * len, (H + 0.9) / 2, 0, 0.06, H - 0.9, 0.08); };
    k.at(0, 0, D / 2, () => glass(W)); k.at(0, 0, -D / 2, () => glass(W), 180); k.at(W / 2, 0, 0, () => glass(D), 90); k.at(-W / 2, 0, 0, () => glass(D), -90);
    // Desks, screens, somebody left the lights on
    for (const z of [-2.4, 1.2]) { k.hit(null, () => { k.matte('#b9a27f').box(-1.9, 0.74, z, 0.8, 0.04, 2); k.steel('#3a4247', 0.05).box(-1.9, 0.36, z, 0.7, 0.72, 1.6); for (const q of [-0.45, 0.45]) { k.matte('#16181a').box(-2.05, 1.08, z + q, 0.04, 0.38, 0.62); k.use(k.s.lamp('#9fd0ff', 1.6)).box(-2.026, 1.08, z + q, 0.01, 0.33, 0.57, { skip: '-x' }); } }); }
    for (const z of [-2.5, 1.5]) batten(k, 0.4, H - 0.02, z, true, 1.5, COOL, 12, 90);
  },
});
const shelf = prefab({
  id: 'w12_shelf', en: 'Pick shelving', tr: 'Toplama rafı', cat: 'industrial', tags: ['warehouse'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 8, 2, 16, 1), seed(1)],
  build(k, p) {
    const L = p.n('length'), H = 2.2, D = 0.9, css = ['#c79a1c', '#27588c', '#a5291f', '#c79a1c', '#51595e']; k.solid = null;
    for (let x = -L / 2; x <= L / 2 + 0.01; x += 1) { k.metal('#a9afb1', 0.05); for (const z of [-1, 1]) k.box(x, H / 2, z * D / 2, 0.04, H, 0.04, { skip: '-y' }); }
    for (let l = 0; l < 5; l++) { const y = 0.12 + l * 0.46; k.metal('#a9afb1', 0.05).box(0, y, 0, L, 0.03, D); for (const z of [-1, 1]) for (let x = -L / 2 + 0.05; x < L / 2 - 0.2;) { const w = k.pick([0.23, 0.31]), h = k.r(0.16, 0.34); if (x + w > L / 2) break; if (!k.chance(0.14)) { if (k.chance(0.62)) k.steel(css[(l + (z > 0 ? 2 : 0)) % 5]!, 0.04); else k.matte(k.pick(BROWN), 0.1); k.box(x + w / 2, y + 0.015 + h / 2, z * (D / 4 + 0.01), w - 0.015, h, D / 2 - 0.05, { skip: '-y' }); } x += w; } }
    k.cbox(0, H / 2, 0, L, H, D, 'metal');
  },
});

// ───────── south wall, 5 m per bay: inside is -z, floor level y = 0

const dock = prefab({
  id: 'w12_dock', en: 'Dock bay', tr: 'Rampa gözü', cat: 'industrial', tags: ['warehouse', 'gap'],
  params: [select('kind', 'Kind', 'Tür', 'open', [['wall', 'Wall', 'Duvar'], ['shut', 'Closed door', 'Kapalı kapı'], ['open', 'Open door', 'Açık kapı'], ['gate', 'Drive-in gate', 'Araç kapısı']]), num('n', 'Number', 'Numara', 1, 1, 20), seed(1)],
  tex: [...TEX.conc, ...TEX.precast],
  build(k, p) {
    const kind = p.s('kind'), B = 5, big = kind === 'gate', dw = big ? 4.2 : 3.2, dh = big ? 4.7 : 3.4, hole = kind === 'wall' ? [] : [rect(-dw / 2, 0.001, dw / 2, dh)], N = p.n('n');
    k.solid = 'metal';
    k.ribbed('#59666c', 0.12).poly(rect(-B / 2, 0, B / 2, EAVE), hole, 0.1, { z: 0.11 }); k.hit(null, () => k.ribbed(WHITE, 0.05).poly(rect(-B / 2, 0, B / 2, EAVE), hole, 0.03, { z: 0.03 }));
    k.hit('concrete', () => concSlab(k, 0.8).box(0, YARD / 2, 0.1, B, -YARD, 0.32, { align: true, skip: '-x+x' })); k.at(0, 0, 0.27, () => streaks(k, -B / 2, B / 2, 0, 1.1, { density: 0.7 }));
    k.hit(null, () => { k.steel(RED, 0.1).box(0, EAVE - 1.1, 0.17, B, 0.7, 0.03); k.metal('#b2b8b9', 0.03); for (const y of [5.6, 7.8, 10]) k.channel([-B / 2, y, -0.09], [B / 2, y, -0.09], 0.2, 0.07, [0, 0, 1]); });
    const up = (x0: number, x1: number): void => { k.hit('concrete', () => k.tex('concrete_wall_001', { variation: 0.4 }, [0.86, 0.92, 1]).box((x0 + x1) / 2, 0.9, -0.06, x1 - x0, 1.8, 0.24, { align: true, skip: '-y' })); };
    if (kind === 'wall') { up(-B / 2, B / 2); return; }
    up(-B / 2, -dw / 2 - 0.1); up(dw / 2 + 0.1, B / 2);
    k.metal('#a3a9ab', 0.08); for (const s of [-1, 1]) k.box(s * (dw / 2 + 0.05), dh / 2, -0.14, 0.1, dh, 0.16); k.box(0, dh + 0.06, -0.1, dw + 0.2, 0.12, 0.2);
    if (kind !== 'shut') {
      // Door panels under the ceiling rails
      k.steel('#d9dbd6', 0.06); for (let q = 0; q < 5; q++) k.box(0, dh + 0.3, -0.5 - q * 0.6, dw + 0.05, 0.05, 0.58, { bevel: 0.008 }); k.hit(null, () => { k.metal('#a3a9ab', 0.08); for (const s of [-1, 1]) k.box(s * (dw / 2 + 0.05), dh + 0.3, -1.7, 0.05, 0.08, 3.3); for (const s of [-1, 1]) k.beam([s * (dw / 2 + 0.05), dh + 0.32, -3.2], [s * (dw / 2 + 0.05), dh + 2.4, -0.1], 0.03); });
      k.opening(0, dh / 2, 0, dw - 0.2, dh - 0.15, 180);
    } else { for (let q = 0; q < 6; q++) k.steel('#d9dbd6', 0.08).box(0, (q + 0.5) * dh / 6, -0.05, dw + 0.05, dh / 6 - 0.012, 0.05, { bevel: 0.01 }); k.hit(null, () => { k.use(k.s.lamp('#eaf2ff', 0.35)); for (const x of [-0.8, 0, 0.8]) k.box(x, dh * 0.58, -0.05, 0.5, 0.2, 0.054); }); }
    if (big) { k.hit('concrete', () => k.at(0, 0, 0.25, () => conc(k, 0.9).poly([[0, YARD], [8, YARD], [0, 0]], [], dw + 1.4), -90)); tape(k); for (const s of [-1, 1]) k.box(s * (dw / 2 + 0.2), 0.6, -0.45, 0.16, 1.2, 0.16, { align: true }); }
    else {
      k.hit('rubber', () => { k.matte('#17181a', 0.3); for (const s of [-1, 1]) k.box(s * (dw / 2 + 0.2), dh / 2 + 0.05, 0.42, 0.46, dh + 0.3, 0.54, { bevel: 0.03 }); k.box(0, dh + 0.36, 0.42, dw + 0.86, 0.5, 0.54, { bevel: 0.03 }); for (const s of [-1, 1]) k.box(s * 1.05, -0.26, 0.36, 0.26, 0.46, 0.22, { bevel: 0.03 }); });
      k.steel('#5b6063', 0.35).box(0, 0.002, -0.95, 2.2, 0.02, 1.9); k.detail(60, () => { for (const s of [-1, 1]) k.floor('hazard', s * 1.05, 0.016, -0.95, 1.9, 0.12, 90, 0.8); });
      tape(k); for (const s of [-1, 1]) k.box(s * (dw / 2 + 0.24), 0.5, -0.5, 0.14, 1, 0.14, { align: true });
    }
    for (const s of [1, -1]) k.at(0, dh + (s > 0 ? 1.4 : 1.7), s > 0 ? 0.17 : -0.22, () => { k.hit(null, () => k.steel(s > 0 ? '#e6e8e4' : '#1f4a78', 0.05).box(0, 0, 0, 1.15, 1.15, 0.04)); ink(k, digit(N), 0, 0, 0.92, 0.92, { z: 0.026, css: s > 0 ? '#20272b' : '#ffffff' }); }, s > 0 ? 0 : 180);
    // Signal inside: green when the lorry stands or the door is open
    k.at(dw / 2 + 0.55, 2.3, -0.2, () => k.hit(null, () => { k.steel('#23272a', 0.05).box(0, 0, 0, 0.2, 0.42, 0.12, { bevel: 0.01 }); for (const [y, c, lit] of [[0.1, '#ff2a18', kind === 'shut'], [-0.1, '#23ff66', kind !== 'shut']] as const) { if (lit) k.use(k.s.lamp(c, 5)); else k.matte('#2a2320'); k.cyl([0, y, 0.06], [0, y, 0.075], 0.065, 0.065, 12, { capB: true }); } }), 180);
  },
});

// ───────── tape gates

const gate = prefab({
  id: 'w12_gate', en: 'Tape gate', tr: 'Bant kapı', cat: 'gate', tags: ['warehouse', 'indoor'],
  params: [num('width', 'Opening width (m)', 'Açıklık genişliği (m)', 2.4, 0.6, 6, 0.1), num('height', 'Opening height (m)', 'Açıklık yüksekliği (m)', 2.1, 0.6, 5, 0.1), num('raise', 'Raise (m)', 'Yükseklik (m)', 0.12, 0.05, 12, 0.05), select('mount', 'Mount', 'Montaj', 'stand', [['stand', 'On the floor', 'Yerde'], ['hang', 'Hanging', 'Asılı']]), num('chain', 'Chain (m)', 'Zincir (m)', 2, 0, 10, 0.1), num('number', 'Number', 'Numara', 0, 0, 20), color('color', 'Board', 'Pano', RED)],
  tex: [...TEX.pine],
  build(k, p) {
    const w = p.n('width'), h = p.n('height'), y = p.n('raise'), hang = p.s('mount') === 'hang', T = 0.1, n = p.n('number');
    k.solid = 'foam'; tape(k);
    for (const s of [-1, 1]) k.box(s * (w / 2 + T / 2), y + h / 2, 0, T, h + T * 2, T, { align: true }); k.box(0, y + h + T / 2, 0, w, T, T, { align: true, skip: '-x+x' }); k.box(0, y - T / 2, 0, w, T, T, { align: true, skip: '-x+x' });
    // Light strips on both faces keep it visible against the bright doors
    k.hit(null, () => { k.use(k.s.lamp('#ffcf55', 7)); for (const z of [-1, 1]) { for (const s of [-1, 1]) k.box(s * (w / 2 + T / 2), y + h / 2, z * (T / 2 + 0.006), 0.026, h, 0.012); k.box(0, y + h + T / 2, z * (T / 2 + 0.006), w, 0.026, 0.012); } });
    if (n) k.at(0, y + h + T + 0.32, 0, () => { k.steel(p.s('color'), 0.05).box(0, 0, 0, Math.min(w, 1.5), 0.56, 0.05); for (const s of [0, 180]) k.at(0, 0, 0, () => ink(k, digit(n), 0, 0, 0.5, 0.5, { z: 0.028 }), s); });
    if (hang) k.hit(null, () => { k.metal('#8d9395', 0.1); for (const s of [-1, 1]) k.cyl([s * w * 0.42, y + h + T, 0], [s * w * 0.42, y + h + T + p.n('chain'), 0], 0.012, 0.012, 5); });
    else for (const s of [-1, 1]) k.at(s * (w / 2 + T / 2), 0, 0, () => { k.hit('wood', () => pallet(k, 1, 0.7)); k.hit('concrete', () => k.tex('concrete_wall_001', { variation: 0.4 }, [0.9, 0.95, 1]).box(0, 0.32, 0, 0.42, 0.36, 0.42, { bevel: 0.02 })); if (y > 0.4) { tape(k); k.box(0, y / 2, 0, T, y, T, { align: true }); } }, 90);
    k.opening(0, y + h / 2, 0, w, h);
  },
});

// ───────── floor paint, lamps, shafts of light

const paint = prefab({
  id: 'w12_paint', en: 'Floor markings', tr: 'Zemin çizgileri', cat: 'industrial', tags: ['warehouse'],
  params: [bool('yard', 'Yard', 'Avlu', false)],
  build(k, p) {
    k.shadow = false; k.solid = null;
    k.range = [0, p.b('yard') ? 260 : 140];
    if (p.b('yard')) {
      const y = YARD + 0.012;
      for (let i = 0; i <= 20; i++) { const x = -50 + i * 5; stripe(k, x, Z + 1.4, x, Z + 13.5, 0.14, '#d8dad4', y); if (i < 20) floorInk(k, digit(i + 1), x + 2.5, Z + 15.4, 1.9, 1.9, 0, '#d8dad4', 0.7, y); }
      stripe(k, -56, Z + 17.4, 56, Z + 17.4, 0.16, YELLOW, y); for (const x of [-40, -8, 28]) floorInk(k, PRINT.arrow, x, Z + 21, 3.2, 2.6, 90, '#d8dad4', 0.75, y);
      for (let i = 0; i < 17; i++) stripe(k, -54 + i * 6.6, Z + 24.6, -51.4 + i * 6.6, Z + 24.6, 0.14, '#d8dad4', y);
      let s = 9; const r = (): number => { s = (s * 48271) % 2147483647; return s / 2147483647; };
      for (let i = 0; i < 70; i++) k.at(-50 + Math.floor(r() * 20) * 5 + 1.6 + (r() < 0.5 ? 0 : 1.9), y - 0.004, Z + 5 + r() * 14, () => k.decal('tyre', 0, 0, 4 + r() * 5, 0.5, { alpha: 0.3 + r() * 0.35, z: 0 }), 90 + r() * 16 - 8, -90);
      for (let i = 0; i < 40; i++) k.at(-52 + r() * 104, y - 0.006, Z + 3 + r() * 24, () => k.decal('stain0', 0, 0, 1 + r() * 2.6, 1 + r() * 2.2, { alpha: 0.2 + r() * 0.35, z: 0 }), r() * 360, -90);
      return;
    }
    // Packing hall: lanes between the columns of the mezzanine
    for (const z of [-15.4, -11.6, -6.4]) stripe(k, 17, z, 43, z, 0.09, '#d8dad4'); for (const x of [17, 22.4, 30.6, 36.4, 37.6, 43.4]) stripe(k, x, -11.6, x, -6.4, 0.09, '#d8dad4'); for (const [x, z] of [[33.5, 1.5], [21, 1.5]] as const) floorInk(k, PRINT.arrow, x, z, 1.5, 1.5, -90, YELLOW, 0.75);
    for (const z of [11.6, 22.2]) stripe(k, -47, z, 47, z, 0.14); for (const x of [-11, 11]) stripe(k, x, -26, x, 11.6, 0.14); stripe(k, -11, -8, 11, -8, 0.14); stripe(k, -11, 7.4, 11, 7.4, 0.14);
    for (const z of [-16.35, -13.65, -10.35, -7.65, -4.35, -1.65, 1.65, 4.35, 7.65].filter((_, i) => i !== 8)) stripe(k, -44, z, -12.5, z, 0.09, '#d8dad4');
    // Staging lanes in front of the doors, walkway with zebra at the plaza
    for (let i = 0; i <= 20; i++) if (i < 9 || i > 11) stripe(k, -50 + i * 5, 22.4, -50 + i * 5, 27.4, 0.09, '#d8dad4');
    for (const x of [-11.9, 12.6]) for (const z of [13, 16, 19]) floorInk(k, PRINT.zebra, x, z + 0.6, 2.7, 1.5, 90, '#d8dad4', 0.8);
    for (const x of [36, 20, -20, -34]) floorInk(k, PRINT.arrow, x, 19, 1.6, 1.6, 90, YELLOW, 0.75);
    for (const z of [6, -6]) floorInk(k, PRINT.arrow, -40.5, z, 1.2, 1.2, -90, YELLOW, 0.75); for (const z of [-18]) floorInk(k, PRINT.arrow, -14.5, z, 1.2, 1.2, 90, YELLOW, 0.75);
    floorInk(k, PRINT.clear, 5.2, 24.6, 4, 0.66, 0, YELLOW, 0.8);
    // Rubber on the floor where forklifts turn
    k.range = [0, 70]; let s = 3; const r = (): number => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 60; i++) k.at(-46 + r() * 92, 0.003, 12 + r() * 13, () => k.decal('tyre', 0, 0, 2 + r() * 2.5, 0.35 + r() * 0.3, { alpha: 0.35 + r() * 0.3, z: 0 }), r() < 0.7 ? r() * 24 - 12 : r() * 180, -90);
    for (let i = 0; i < 26; i++) k.at(-10 + r() * 20, 0.003, -24 + r() * 32, () => k.decal('stain0', 0, 0, 0.8 + r() * 1.4, 0.8 + r() * 1.2, { alpha: 0.2 + r() * 0.3, z: 0 }), r() * 360, -90);
  },
});
const lamp = prefab({
  id: 'w12_lamp', en: 'LED high bay', tr: 'LED tavan armatürü', cat: 'light', tags: ['warehouse'],
  params: [num('drop', 'Suspension (m)', 'Askı (m)', 1, 0.1, 6, 0.1), num('power', 'Power', 'Güç', 90, 0, 400, 5), color('tone', 'Tone', 'Ton', COOL)],
  build(k, p) {
    const d = p.n('drop'), W = p.n('power');
    k.hit(null, () => { k.metal('#8d9395', 0.05); for (const s of [-0.5, 0.5]) k.cyl([s, -d, 0], [s, 0, 0], 0.005, 0.005, 4); k.steel('#c9ccc8', 0.05).box(0, -d - 0.04, 0, 1.3, 0.08, 0.36, { bevel: 0.02 }); if (W > 0) k.use(k.s.lamp(p.s('tone'), 16)); else k.matte('#b9bbb4'); for (const z of [-0.09, 0.09]) k.box(0, -d - 0.082, z, 1.2, 0.012, 0.13); });
    k.cbox(0, -d - 0.04, 0, 1.3, 0.1, 0.36, 'metal');
    if (W > 0) k.light({ type: 'spot', pos: [0, -d - 0.2, 0], dir: [0, -1, 0], color: p.s('tone'), intensity: W, range: 26, angle: 125, bake: true });
  },
});

/** Dust in the sun under every rooflight. The box of each shaft leans along the sun; the shader finds the way of the view ray through it. */
const SHAFT = /* glsl */ `
float w12n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7)), dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
vec3 shaft(vec3 wp, vec4 box) {
  vec3 d = wp - cameraPosition; float len = length(d); d /= len;
  vec2 o = cameraPosition.xz - LEAN * cameraPosition.y - box.xy, v = d.xz - LEAN * d.y;
  v += vec2(lessThan(abs(v), vec2(1e-4))) * 1e-4;
  vec2 a = (-box.zw - o) / v, b = (box.zw - o) / v, lo = min(a, b), hi = max(a, b);
  float t0 = max(max(lo.x, lo.y), 0.0), t1 = min(hi.x, hi.y);
  float ty = d.y < 0.0 ? cameraPosition.y / -d.y : (14.5 - cameraPosition.y) / max(d.y, 1e-4); t1 = min(t1, ty);
  float way = max(t1 - t0, 0.0); vec3 m = cameraPosition + d * (t0 + way * 0.5); vec2 q = m.xz - LEAN * m.y;
  float dust = 0.45 + 0.75 * w12n(q * vec2(1.6, 1.6)) * w12n(q * 0.6 + 3.0) + 0.3 * w12n(vec2(m.y * 0.35, q.x));
  return vec3(1.0, 0.95, 0.86) * (1.0 - exp(-way * 0.05)) * dust * smoothstep(0.4, 4.0, t0 + way) * exp(-max(t0 - 6.0, 0.0) * 0.022) * smoothstep(0.0, 5.0, m.y + 1.2);
}`;
const shaftMaterial = (ctx: PrefabContext): THREE.Material => custom(ctx, 'w12 shafts', () => {
  const m = new THREE.MeshStandardMaterial({ color: '#000000', roughness: 1, metalness: 1, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, map: canvasTexture('w12 white', 2, 2, 2, 2, (c) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, 2, 2); }) });
  const c = Math.cos(SUN.elevation * DEG) / Math.sin(SUN.elevation * DEG), lean = `const vec2 LEAN = vec2(${(Math.sin(SUN.azimuth * DEG) * c).toFixed(4)}, ${(-Math.cos(SUN.azimuth * DEG) * c).toFixed(4)});`;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = `varying vec3 vShaftP; varying vec2 vShaftC;\n${sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 shP = vec4(transformed, 1.0);
      #ifdef USE_BATCHING
        shP = batchingMatrix * shP;
      #endif
      vShaftP = (modelMatrix * shP).xyz; vShaftC = uv; }`)}`;
    sh.fragmentShader = `varying vec3 vShaftP; varying vec2 vShaftC;\n${lean}\n${SHAFT}\n${sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += shaft(vShaftP, vec4(vShaftC, HALF)) * 0.46;\n#include <emissivemap_fragment>').replace(/HALF/g, `vec2(${LIGHTS.half.toFixed(2)}, ${((LIGHTS.to - LIGHTS.from) * Math.cos(SLOPE) / 2).toFixed(2)})`)}`;
  };
  m.customProgramCacheKey = () => 'w12-shafts';
  return m;
});
const shafts = prefab({
  id: 'w12_shafts', en: 'Light shafts', tr: 'Işık huzmeleri', cat: 'light', tags: ['warehouse'],
  build(k) {
    const c = 1 / Math.tan(SUN.elevation * DEG), lx = Math.sin(SUN.azimuth * DEG) * c, lz = -Math.cos(SUN.azimuth * DEG) * c, hz = (LIGHTS.to - LIGHTS.from) * Math.cos(SLOPE) / 2, hx = LIGHTS.half, zc = ((LIGHTS.from + LIGHTS.to) / 2) * Math.cos(SLOPE);
    k.shadow = false; k.solid = null; k.use(shaftMaterial(k.ctx));
    for (const s of [-1, 1]) for (const x of LIGHTS.x) {
      const z = s * zc, y1 = roofY(z) - 0.15, cx = x - lx * y1, cz = z - lz * y1, P = (sx: number, sz: number, y: number): P3 => [cx + sx * hx + lx * y, y, cz + sz * hz + lz * y], uv: [P2, P2, P2, P2] = [[cx, cz], [cx, cz], [cx, cz], [cx, cz]];
      const q = (a: P3, b: P3, d: P3, e: P3): void => { k.quad(a, b, d, e, { uv }); }, lo = 0.02;
      q(P(-1, 1, lo), P(1, 1, lo), P(1, 1, y1), P(-1, 1, y1)); q(P(1, -1, lo), P(-1, -1, lo), P(-1, -1, y1), P(1, -1, y1)); q(P(1, 1, lo), P(1, -1, lo), P(1, -1, y1), P(1, 1, y1)); q(P(-1, -1, lo), P(-1, 1, lo), P(-1, 1, y1), P(-1, -1, y1));
    }
  },
});

// ───────── outside

const shed = prefab({
  id: 'w12_shed', en: 'Neighbour hall', tr: 'Komşu hangar', cat: 'industrial', tags: ['warehouse', 'building'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 70, 20, 140, 1), num('width', 'Width (m)', 'Genişlik (m)', 34, 12, 70, 1), num('height', 'Height (m)', 'Yükseklik (m)', 10, 5, 18, 0.5), color('color', 'Cladding', 'Kaplama', '#a4adb0'), color('band', 'Band', 'Bant', '#2e6a70'), seed(1)], tex: [...TEX.precast],
  build(k, p) {
    const L = p.n('length'), W = p.n('width'), H = p.n('height'), r = W * 0.06; k.solid = 'metal';
    k.ribbed(p.s('color'), 0.12).box(0, H / 2, 0, L, H, W, { align: true, skip: '-y+y' }); for (const s of [1, -1]) k.at(0, H + r, 0, () => k.ribbed('#8f989b', 0.18).quad([-L / 2 - 0.4, 0, 0], [L / 2 + 0.4, 0, 0], [L / 2 + 0.4, Math.hypot(W / 2, r) + 0.4, 0], [-L / 2 - 0.4, Math.hypot(W / 2, r) + 0.4, 0], { align: true }), s > 0 ? 180 : 0, -(90 + Math.atan2(r, W / 2) / DEG));
    for (const s of [1, -1]) k.at(s * L / 2, 0, 0, () => k.ribbed(p.s('color'), 0.12).poly([[-W / 2, H - 0.01], [W / 2, H - 0.01], [0, H + r]], [], 0.05), s * 90);
    k.hit(null, () => { k.steel(p.s('band'), 0.1).box(0, H - 0.8, 0, L + 0.12, 1.1, W + 0.12, { skip: '-y+y' }); k.tex('concrete_wall_001', { variation: 0.4 }, 0.85).box(0, 0.6, 0, L + 0.1, 1.2, W + 0.1, { align: true, skip: '-y' });
      for (const s of [0, 180]) k.at(0, 0, 0, () => { const n = Math.floor(L / 7); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 7; k.at(x, 0, W / 2 + 0.06, () => { k.matte('#17181a', 0.2).box(0, 3, 0.1, 3.9, 3.9, 0.3); k.steel(k.chance(0.2) ? '#2a2f32' : '#d9dbd6', 0.1).box(0, 2.9, 0.27, 3, 3.3, 0.02); }); } }, s); });
    for (let i = 0; i < Math.floor(L / 12); i++) k.at((i + 0.5) * 12 - L / 2, H + r * 0.55, k.pick([-1, 1]) * W * 0.22, () => k.steel('#b9bfbf', 0.1).box(0, 0.5, 0, 2.2, 1.2, 1.6, { bevel: 0.05 }));
  },
});
/** Pallet of cartons in stretch film, waiting in a lane. */
const lot = prefab({
  id: 'w12_lot', en: 'Pallets in a lane', tr: 'Sıradaki paletler', cat: 'prop', tags: ['warehouse'],
  params: [num('count', 'Pallets', 'Palet', 3, 1, 6), num('layers', 'Layers', 'Kat', 4, 1, 6), seed(1)], tex: [...TEX.pine],
  build(k, p) { const n = p.n('count'); for (let i = 0; i < n; i++) k.at(k.r(-0.06, 0.06), 0, (i - (n - 1) / 2) * 1.32, () => { k.solid = 'wood'; k.hit(null, () => pallet(k)); if (k.chance(0.75)) cartons(k, 0.144, 1.14, 0.78, Math.max(1, p.n('layers') - k.i(0, 1)), { wrap: k.chance(0.7) }); else k.at(0, 0, 0, () => goods(k, 1.2), 90); }, k.r(-3, 3)); },
});

export const WAREHOUSE = [shell, truss, rack, aisleSign, spiral, incline, mezz, office, shelf, dock, gate, paint, lamp, shafts, shed, lot];
registerPrefabs(WAREHOUSE);
