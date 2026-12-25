// Pieces only this stadium has: stand modules with their crowd, the crown of truss arches with the tilted halo, the big screen, LED boards, track lights, beams.
import * as THREE from 'three';
import type { PrefabContext, PrefabDef, PrefabParams, Vec3 } from '../../core/types';
import { truss } from '../../world/prefabs/race/field';
import { bool, color, N, num, S, B, select } from '../../world/prefabs/race/gates';
import { Kit, type Mat, type P2 } from '../../world/prefabs/race/kit';
import { ledParams, tubeMaterial } from '../../world/prefabs/race/led';
import { alu, coat, steel } from '../../world/prefabs/race/mats';
import { brand, BRANDS, canvasTexture, custom, logo, text } from '../../world/prefabs/race/print';
import { registerPrefabs } from '../../world/prefabs/registry';
import { crowd, type Person } from './crowd';
import { curve, LANE, MODULE, PITCH, TRACK, type XZ } from './plan';

const ORANGE = '#f26a1b', CYAN = '#19c8ff', INK = '#0d1116', DEG = 180 / Math.PI;
type C2D = CanvasRenderingContext2D;

const glow = (ctx: PrefabContext, tint: string, k: number): THREE.MeshStandardMaterial => custom(ctx, `night glow ${tint} ${k}`, () => new THREE.MeshStandardMaterial({ color: '#c9ced2', emissive: tint, emissiveIntensity: k, roughness: 0.4 }));

// ───────────────────────────── LED surfaces

/** Diodes of an LED wall. Close up one sees the pixels, far away they average out. */
function pixels(c: C2D, W: number, H: number, pitch: number): void {
  c.fillStyle = 'rgba(0,0,0,0.3)';
  for (let x = 0; x < W; x += pitch) c.fillRect(x, 0, pitch * 0.26, H);
  for (let y = 0; y < H; y += pitch) c.fillRect(0, y, W, pitch * 0.26);
}
/** Emissive picture that scrolls (`speed`, pictures per second) or turns pages (`pages`, one every six seconds). */
function screenMaterial(ctx: PrefabContext, key: string, map: () => THREE.Texture, o: { k: number; speed?: number; pages?: number }): THREE.MeshStandardMaterial {
  return custom(ctx, `night screen ${key}`, () => {
    const t = map().clone(), m = new THREE.MeshStandardMaterial({ color: '#07090b', roughness: 0.42, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: o.k });
    if (o.pages) t.repeat.set(0.5, 0.5);
    m.onBeforeRender = () => {
      const s = performance.now() / 1000;
      if (o.speed) t.offset.x = (s * o.speed) % 1;
      if (o.pages) { const p = Math.floor(s / 6) % 4; t.offset.set((p % 2) * 0.5, p < 2 ? 0.5 : 0); }
    };
    return m;
  });
}

const RIBBON_W = 24, RIBBON_H = 0.75;
/** Sponsors running along the boards, 24 m of them. */
const ribbon = (ctx: PrefabContext, k: number): THREE.MeshStandardMaterial => screenMaterial(ctx, `ribbon ${k}`, () => canvasTexture('night-ribbon', 4096, 128, RIBBON_W, RIBBON_H, (c) => {
  const parts = 6, w = RIBBON_W / parts;
  for (let i = 0; i < parts; i++) {
    const b = [BRANDS[0]!, brand('nordprop'), brand('volterra'), BRANDS[0]!, brand('signal9'), brand('gyrello')][i]!;
    c.fillStyle = i % 3 === 0 ? ORANGE : b.color; c.fillRect(i * w, 0, w + 0.01, RIBBON_H);
    c.fillStyle = 'rgba(255,255,255,0.16)'; for (let q = 0; q < 3; q++) { c.beginPath(); c.moveTo(i * w + q * 0.24, 0); c.lineTo(i * w + q * 0.24 + 0.12, 0); c.lineTo(i * w + q * 0.24 - 0.18, RIBBON_H); c.lineTo(i * w + q * 0.24 - 0.3, RIBBON_H); c.fill(); }
    if (i % 3 === 0) { c.strokeStyle = '#ffffff'; text(c, i ? 'GECE PISTI' : 'NIGHT CIRCUIT', (i + 0.5) * w + 0.2, RIBBON_H / 2, 0.36, { align: 'center', weight: 1.4, slant: 0.16 }); }
    else logo(c, b, (i + 0.5) * w + 0.2, RIBBON_H / 2, 0.36, b.ink);
  }
  pixels(c, RIBBON_W, RIBBON_H, 0.047);
}, { repeat: true }), { k, speed: 0.045 });
/** Boards in a row show one running strip when each says how far along it begins. */
const START = num('start', 'Picture begins at (m)', 'Görüntü başlangıcı (m)', 0, 0, RIBBON_W, 1);
/** Strip of LED ribbon facing +Z, `w` metres wide. */
function ribbonStrip(k: Kit, w: number, h: number, pos: Vec3, start: number, power = 1.1): void {
  const u = start / RIBBON_W;
  k.noShadow(() => k.quad(ribbon(k.ctx, power), w, h, pos, null, [u, 0, u + w / RIBBON_W, 1]));
}

/** Four pages of 2:1: title, standings, track map, next heat. */
const pages = (): THREE.Texture => canvasTexture('night-pages', 2048, 1024, 32, 16, (c) => {
  const page = (px: number, py: number, draw: () => void): void => { c.save(); c.translate(px * 16, py * 8); c.beginPath(); c.rect(0, 0, 16, 8); c.clip(); draw(); c.restore(); };
  const back = (a: string, b: string): void => { const g = c.createLinearGradient(0, 0, 16, 8); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, 16, 8); };
  const head = (t: string): void => { c.fillStyle = ORANGE; c.fillRect(0, 0, 16, 1.1); logo(c, BRANDS[0]!, 2.7, 0.56, 0.5, '#ffffff'); c.strokeStyle = '#ffffff'; text(c, t, 15.5, 0.56, 0.44, { align: 'right' }); };
  const map = (x: number, y: number, s: number, w: number, tint: string): void => {
    c.save(); c.translate(x, y); c.scale(s, s); c.rotate(-Math.PI / 2); c.lineJoin = c.lineCap = 'round'; c.strokeStyle = tint; c.lineWidth = w / s; c.beginPath();
    curve(TRACK, 2).forEach((p, i) => (i ? c.lineTo(p[0] + 10, p[1]) : c.moveTo(p[0] + 10, p[1]))); c.closePath(); c.stroke(); c.restore();
  };
  page(0, 0, () => {
    back('#1a0b2e', '#03283a');
    for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(${i % 2 ? '242,106,27' : '25,200,255'},${0.05 + (i % 5) * 0.022})`; c.beginPath(); c.moveTo(i * 0.9 - 4, 8); c.lineTo(i * 0.9 - 3.4, 8); c.lineTo(i * 0.9 + 1.4, 0); c.lineTo(i * 0.9 + 0.8, 0); c.fill(); }
    c.strokeStyle = '#ffffff'; text(c, 'NIGHT CIRCUIT', 8, 3.4, 1.7, { align: 'center', weight: 1.5, slant: 0.16, maxWidth: 14.4 });
    c.strokeStyle = CYAN; text(c, 'GRAND FINAL', 8, 5.5, 0.8, { align: 'center', slant: 0.16 }); logo(c, BRANDS[0]!, 8, 7, 0.5, ORANGE);
  });
  page(1, 0, () => {
    back('#05080c', '#0a1620'); head('LAP 3 OF 3');
    ([['1', 'DENIZ K', '1:06.214'], ['2', 'MARTA V', '+0.418'], ['3', 'EMRE T', '+1.902'], ['4', 'JONAS W', '+2.377'], ['5', 'AYLIN S', '+4.051'], ['6', 'PIOTR Z', '+6.640']] as const).forEach((r, i) => {
      const y = 1.78 + i * 1.02; c.fillStyle = i % 2 ? '#0c1720' : '#122230'; c.fillRect(0.4, y - 0.44, 15.2, 0.88); c.fillStyle = ['#ffd21f', '#cfd6dc', '#d08a4a', '#25506b', '#25506b', '#25506b'][i]!; c.fillRect(0.4, y - 0.44, 0.9, 0.88);
      c.strokeStyle = i < 3 ? INK : '#dfe9f0'; text(c, r[0], 0.86, y, 0.46, { align: 'center' }); c.strokeStyle = '#eef4f8'; text(c, r[1], 1.8, y, 0.5); c.strokeStyle = '#7fd4ff'; text(c, r[2], 15.1, y, 0.5, { align: 'right' });
    });
  });
  page(0, 1, () => { back('#041018', '#0b2230'); head(`TRACK ${Math.round(curve(TRACK).reduce((l, q, i, a) => l + (i ? Math.hypot(q[0] - a[i - 1]![0], q[1] - a[i - 1]![1]) : 0), 0))} M`); map(8.3, 4.6, 0.055, 0.42, 'rgba(25,200,255,0.25)'); map(8.3, 4.6, 0.055, 0.13, '#e8f8ff'); c.strokeStyle = ORANGE; text(c, '14 GATES', 0.7, 7.3, 0.42); c.strokeStyle = CYAN; text(c, '1 HALO', 15.3, 7.3, 0.42, { align: 'right' }); });
  page(1, 1, () => {
    back('#2a0f05', '#12060f'); head('NEXT HEAT');
    for (const [x, n, t, col] of [[4, 'DENIZ K', 'TEAM POYRAZ', CYAN], [12, 'MARTA V', 'TEAM KESTRIX', '#ffd21f']] as const) {
      c.fillStyle = col; c.globalAlpha = 0.16; c.fillRect(x - 3.4, 1.6, 6.8, 5.8); c.globalAlpha = 1; c.fillRect(x - 3.4, 7.2, 6.8, 0.2);
      // helmet with goggles
      c.beginPath(); c.arc(x, 3.7, 1.35, Math.PI, 0); c.lineTo(x + 1.2, 4.9); c.lineTo(x - 1.2, 4.9); c.fill(); c.fillStyle = INK; c.fillRect(x - 1.15, 3.3, 2.3, 1.0); c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(x - 0.95, 3.4, 0.9, 0.28);
      c.strokeStyle = '#ffffff'; text(c, n, x, 5.65, 0.6, { align: 'center' }); c.strokeStyle = col; text(c, t, x, 6.55, 0.34, { align: 'center' });
    }
    c.strokeStyle = ORANGE; text(c, 'VS', 8, 4.3, 1.1, { align: 'center', weight: 1.5, slant: 0.16 });
  });
  for (let x = 0; x < 32; x += 1 / 16) { c.fillStyle = 'rgba(0,0,0,0.16)'; c.fillRect(x, 0, 1 / 60, 16); }
}, { repeat: true });

// ───────────────────────────── Stands

interface Tier { y: number; z: number; rows: number; rise: number; run: number }
const LOWER: Tier = { y: 1.25, z: -0.5, rows: 8, rise: 0.42, run: 0.82 };
const UPPER: Tier = { y: 6.7, z: -6.1, rows: 10, rise: 0.5, run: 0.82 };
const TERRACE: Tier = { y: 1.25, z: -0.5, rows: 15, rise: 0.42, run: 0.82 };
const HALF = MODULE / 2, TUNNEL = { w: 5, h: 3.4 };
const top = (t: Tier): Vec3 => [0, t.y + (t.rows - 1) * t.rise, t.z - t.rows * t.run];

const conc = (ctx: PrefabContext): Mat => ctx.material('concrete_wall_008', { scale: 3.2, tint: '#b9bbbd' });
const floorMat = (ctx: PrefabContext): Mat => ctx.material('concrete_floor_worn_001', { tint: '#a9abad' });

/** Steps, seats and stairs of one tier. `hole` keeps the lower rows clear of the tunnel. */
function tier(k: Kit, t: Tier, tint: string, hole: (row: number, x: number) => boolean): void {
  const c = conc(k.ctx), seat = coat(k.ctx, tint, { rough: 0.42 }), alt = coat(k.ctx, '#c9cdd0', { rough: 0.42 }), dark = coat(k.ctx, '#1f2328', { rough: 0.6 });
  for (let i = 0; i < t.rows; i++) {
    const y = t.y + i * t.rise, z = t.z - (i + 0.5) * t.run, open = hole(i, 0);
    const spans: [number, number][] = open ? [[-HALF, -TUNNEL.w / 2 - 0.25], [TUNNEL.w / 2 + 0.25, HALF]] : [[-HALF, HALF]];
    for (const [a, b] of spans) k.box(c, [b - a, t.rise + 0.16, t.run], [(a + b) / 2, y - t.rise / 2 - 0.08, z], 0);
    const row = i === t.rows - 1 ? alt : seat, zs = z - 0.12;
    if (k.detail === 0) for (let j = 0; j < 22; j++) {
      const x = -4.75 + j * 0.5; if (hole(i, x)) continue;
      const flip = (i * 31 + j * 17) % 13 === 0;
      k.box(row, flip ? [0.42, 0.36, 0.05] : [0.42, 0.05, 0.38], flip ? [x, y + 0.6, zs - 0.1] : [x, y + 0.42, zs + 0.04], 0); k.box(row, [0.42, 0.36, 0.045], [x, y + 0.62, zs - 0.17], 0, [-8, 0, 0]);
    } else for (const [a, b] of open ? [[-5, -TUNNEL.w / 2 - 0.3], [TUNNEL.w / 2 + 0.3, HALF]] : [[-5, HALF]]) { k.box(row, [b! - a!, 0.05, 0.36], [(a! + b!) / 2, y + 0.42, zs + 0.04], 0); k.box(row, [b! - a!, 0.32, 0.045], [(a! + b!) / 2, y + 0.62, zs - 0.17], 0); }
    // stairs in the aisle with a lit edge
    k.box(c, [0.94, t.rise / 2, t.run / 2], [-5.5, y + t.rise / 4, z - t.run / 4], 0);
    if (k.detail < 2) k.noShadow(() => k.box(glow(k.ctx, '#ffd9a0', 1.6), [0.7, 0.03, 0.02], [-5.5, y + 0.06, z + t.run / 2 + 0.005], 0));
    if (k.detail === 0) k.box(dark, [MODULE, 0.02, 0.05], [0, y + 0.005, t.z - i * t.run - 0.03], 0);
  }
}
function people(k: Kit, t: Tier, seed: number, fill: number, hole: (row: number, x: number) => boolean): Person[] {
  const r = k.ctx.rng(seed * 977 + Math.round(t.y * 31)), out: Person[] = [];
  for (let i = 0; i < t.rows; i++) for (let j = 0; j < 22; j++) {
    const x = -4.75 + j * 0.5, gap = Math.sin(i * 1.7 + seed) + Math.sin(j * 0.55 + seed * 2.3 + i * 0.3), roll = r(), up = r(), arms = r();
    if (hole(i, x) || roll > fill - (gap < -1.2 ? 0.55 : 0)) continue;
    const stand = up < 0.17 + (i < 2 ? 0.14 : 0);
    out.push({ x, y: t.y + i * t.rise, z: t.z - (i + 0.5) * t.run - (stand ? -0.2 : 0.14), yaw: 0, pose: stand ? 'stand' : 'sit', arms: arms < (stand ? 0.34 : 0.05) ? 2 : arms < (stand ? 0.62 : 0.13) ? 1 : 0, seed: 1 + Math.floor(r() * 1e6) });
  }
  return out;
}
/** Sloped solid over seats and people, so that a drone lands on heads and not between them. */
function tierSolid(k: Kit, t: Tier, x0: number, x1: number, from = 0, to = t.rows): void {
  const a = Math.atan2(t.rise, t.run), n = to - from, L = Math.hypot(n * t.rise, n * t.run), y = t.y + ((from + to) / 2) * t.rise + 0.45, z = t.z - ((from + to) / 2) * t.run;
  k.solidBox('fabric', [x1 - x0, 1.1, L], [(x0 + x1) / 2, y - 0.1, z], [a * DEG, 0, 0]);
}
/** Closing wall at the end of a row of modules: the outline of the steps in the (z, y) plane. */
function gable(k: Kit, t: Tier, side: 1 | -1, base: (z: number) => number): void {
  const pts: P2[] = [[-t.z + 0.3, base(t.z)], [-t.z + 0.3, t.y + 0.9]];
  for (let i = 0; i <= t.rows; i += t.rows) pts.push([-(t.z - i * t.run), t.y + i * t.rise + 0.9]);
  const zb = t.z - t.rows * t.run; pts.push([-zb + 0.2, t.y + t.rows * t.rise + 0.9], [-zb + 0.2, base(zb)]);
  k.at([side * (HALF + 0.14), 0, 0], [0, 90, 0], () => k.extrude(conc(k.ctx), pts.slice(1).concat([pts[0]!]), 0.28, 0.02));
}

function mainStand(k: Kit, p: PrefabParams): void {
  const { ctx } = k, tunnel = B(p, 'tunnel'), end = S(p, 'end'), seed = N(p, 'seed'), tint = S(p, 'color');
  const hole = (i: number, x: number): boolean => tunnel && LOWER.y + i * LOWER.rise < TUNNEL.h + 0.75 && Math.abs(x) < TUNNEL.w / 2 + 0.45, none = (): boolean => false;
  const [, yb, zb] = top(LOWER), [, yu, zu] = top(UPPER), back = -14.6, roofB = 16.4, roofF = 17.5, front = 1.6, slope = Math.atan2(roofF - roofB, front - back - 1);
  const c = conc(ctx), dark = coat(ctx, '#1d2126', { rough: 0.55, metal: 0.3 }), white = coat(ctx, '#d4d8db', { rough: 0.5, metal: 0.2 }), sheet = ctx.material('box_profile_metal_sheet', { tint: '#c8ced3' });
  /** Columns between the module's edges: a pair beside the tunnel, so that its way through to the forecourt stays free. */
  const inner = tunnel ? [-TUNNEL.w / 2 - 0.6, TUNNEL.w / 2 + 0.6] : [0];
  k.lods(() => {
    // lower tier: front wall, steps, back wall towards the concourse
    for (const [a, b] of tunnel ? [[-HALF, -TUNNEL.w / 2], [TUNNEL.w / 2, HALF]] : [[-HALF, HALF]]) {
      k.box(c, [b! - a!, 1.2, 0.3], [(a! + b!) / 2, 0.6, -0.25], 0.01); k.box(white, [b! - a!, 0.05, 0.06], [(a! + b!) / 2, 2.15, -0.25], 0.01);
      k.box(c, [b! - a!, yb + 0.05, 0.3], [(a! + b!) / 2, (yb + 0.05) / 2, zb - 0.15], 0.01);
    }
    if (tunnel) { const y = yb - TUNNEL.h; k.box(c, [TUNNEL.w, y, 0.3], [0, TUNNEL.h + y / 2, zb - 0.15], 0); }
    tier(k, LOWER, tint, hole);
    if (tunnel) {
      const zf = -0.1, zl = zb - 0.3, len = zf - zl, mid = (zf + zl) / 2;
      for (const s of [-1, 1]) k.box(c, [0.25, TUNNEL.h + 0.25, len], [s * (TUNNEL.w / 2 + 0.125), (TUNNEL.h + 0.25) / 2, mid], 0.01);
      k.box(c, [TUNNEL.w + 0.5, 0.35, len], [0, TUNNEL.h + 0.175, mid], 0.01);
      const tube = tubeMaterial(ctx, { color: '#ffb066', color2: ORANGE, pattern: 'chase', brightness: 0.8 });
      for (let i = 0; i < 4; i++) { const z = zf - 0.1 - (i * (len - 0.3)) / 3, w = TUNNEL.w / 2 - 0.06; k.noShadow(() => k.tube(tube, [[-w, 0.05, z], [-w, TUNNEL.h - 0.06, z], [w, TUNNEL.h - 0.06, z], [w, 0.05, z]], 0.035, { radial: 6 })); }
      k.box(dark, [TUNNEL.w + 0.9, 0.62, 0.12], [0, TUNNEL.h + 0.42, 0.02], 0.01);
      const sign = custom(ctx, 'night tunnel sign', () => { const map = canvasTexture('night-tunnel', 1024, 96, 5.4, 0.5, (q) => { q.fillStyle = '#0a0503'; q.fillRect(0, 0, 5.4, 0.5); q.strokeStyle = '#ff9a4a'; text(q, 'TUNNEL', 2.7, 0.25, 0.34, { align: 'center', weight: 1.3 }); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { q.lineWidth = 0.05; q.beginPath(); q.moveTo(2.7 + s * (1.5 + i * 0.28), 0.1); q.lineTo(2.7 + s * (1.38 + i * 0.28), 0.25); q.lineTo(2.7 + s * (1.5 + i * 0.28), 0.4); q.stroke(); } }); return new THREE.MeshStandardMaterial({ color: '#0a0a0a', emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 1.8, roughness: 0.5 }); });
      k.noShadow(() => k.quad(sign, TUNNEL.w + 0.6, 0.5, [0, TUNNEL.h + 0.42, 0.085]));
    }
    // concourse: columns, kiosks and doors, lamps. The sloped slab above is the underside of the upper tier.
    const a = Math.atan2(UPPER.rise, UPPER.run), L = Math.hypot(UPPER.rows * UPPER.rise, UPPER.rows * UPPER.run);
    k.box(c, [MODULE, 0.3, L], [0, UPPER.y - 1.05 + (UPPER.rows * UPPER.rise) / 2, (UPPER.z + zu) / 2], 0, [a * DEG, 0, 0]);
    for (const x of [-HALF, ...inner]) {
      if (x !== -HALF || end !== 'none' || k.detail < 2) { k.box(c, [0.5, yu - 0.9, 0.5], [x + (x === -HALF ? 0.25 : 0), (yu - 0.9) / 2, zu + 0.35], 0.03); }
      k.box(c, [0.42, UPPER.y - 1.1, 0.42], [x + (x === -HALF ? 0.25 : 0), (UPPER.y - 1.1) / 2, zb - 0.55], 0.03);
      k.box(c, [0.36, 0.6, L], [x + (x === -HALF ? 0.25 : 0), UPPER.y - 1.45 + (UPPER.rows * UPPER.rise) / 2, (UPPER.z + zu) / 2], 0, [a * DEG, 0, 0]);
    }
    if (!tunnel) {
      const z = zb - 0.33, kiosk = seed % 3;
      k.at([-2.7, 0, z], 180, () => { k.box(kiosk ? dark : coat(ctx, '#b0481c', { rough: 0.5 }), [4.2, 2.9, 0.12], [0, 1.5, 0], 0.01); k.noShadow(() => k.quad(kiosk === 1 ? glow(ctx, '#ffdca8', 1.5) : glow(ctx, '#ffe9c9', 1.1), 3.4, 1.1, [0, 1.75, 0.07])); k.box(alu(ctx), [3.8, 0.06, 0.4], [0, 1.12, 0.2], 0.01); k.noShadow(() => k.quad(ribbon(ctx, 0.9), 3.9, 0.42, [0, 2.65, 0.07], null, [kiosk * 0.166, 0, kiosk * 0.166 + 0.163, 1])); });
      k.at([3, 0, z], 180, () => { k.box(coat(ctx, '#3c444c', { rough: 0.45, metal: 0.4 }), [2, 2.3, 0.08], [0, 1.15, 0], 0.01); k.noShadow(() => k.box(glow(ctx, '#4dff9a', 1.4), [0.5, 0.18, 0.04], [0, 2.55, 0.03], 0)); });
    }
    k.noShadow(() => k.box(glow(ctx, '#ffe2b8', 5), [3.2, 0.05, 0.16], [0, UPPER.y - 0.88, zb - 2.1], 0));
    // upper tier: fascia with LED ribbon, glass, steps, back wall
    k.box(dark, [MODULE, 1.5, 0.22], [0, UPPER.y - 0.45, UPPER.z + 0.12], 0.01); ribbonStrip(k, MODULE, 0.95, [0, UPPER.y - 0.42, UPPER.z + 0.236], N(p, 'start'));
    k.box(white, [MODULE, 0.05, 0.06], [0, UPPER.y + 0.95, UPPER.z + 0.05], 0.01);
    tier(k, UPPER, tint, none);
    k.box(sheet, [MODULE, 4.6, 0.14], [0, yu + 0.75, zu - 0.3], 0); k.box(white, [MODULE, 0.16, 0.3], [0, yu + 3.1, zu - 0.3], 0.02);
    // roof: tapered trusses above a sheet that is lit from below
    const rl = Math.hypot(front - back + 1, roofF - roofB), rz = (front + back - 1) / 2, ry = (roofB + roofF) / 2;
    k.box(sheet, [MODULE, 0.08, rl], [0, ry, rz], 0, [-slope * DEG, 0, 0]);
    for (const q of [0.12, 0.37, 0.62, 0.87]) k.box(white, [MODULE, 0.22, 0.12], [0, roofB + (roofF - roofB) * q + 0.15, back - 1 + (front - back + 1) * q], 0);
    k.box(white, [MODULE, 0.55, 0.12], [0, roofF + 0.08, front + 0.04], 0.02);
    for (const x of [-HALF, 0]) {
      const zr = back - 0.7;
      if (x < 0) k.box(white, [0.42, roofB + 2.6, 0.5], [x + 0.25, (roofB + 2.6) / 2, zr], 0.03);
      const bx = x + (x < 0 ? 0.25 : 0), lo = (t: number): Vec3 => [bx, roofB + 0.3 + (roofF - roofB) * t, zr + (front - zr) * t], hi = (t: number): Vec3 => [bx, roofB + 2.5 + (roofF + 0.45 - roofB - 2.5) * t, zr + (front - zr) * t], steps = k.detail === 2 ? 4 : 8;
      k.rod(white, lo(0), lo(1), 0.09, 8); k.rod(white, hi(0), hi(1), 0.09, 8);
      for (let i = 0; i < steps; i++) { k.rod(white, lo(i / steps), hi((i + 0.5) / steps), 0.045, 6, { caps: false }); k.rod(white, hi((i + 0.5) / steps), lo((i + 1) / steps), 0.045, 6, { caps: false }); }
    }
    // light: banks of floodlights on the edge, strips under the sheet
    for (const x of [-3, 3]) k.at([x, roofF - 0.1, front + 0.25], [-38, 180, 0], () => { k.box(dark, [2.6, 0.62, 0.22], [0, 0, 0], 0.02); for (let i = 0; i < 4; i++) k.noShadow(() => k.box(glow(ctx, '#eef4ff', 26), [0.5, 0.42, 0.02], [-0.96 + i * 0.64, 0, -0.115], 0)); });
    k.noShadow(() => { for (const q of [0.3, 0.72]) k.box(glow(ctx, '#dfeaff', 4), [MODULE - 0.6, 0.05, 0.12], [0, roofB + (roofF - roofB) * q - 0.07, back - 1 + (front - back + 1) * q], 0); });
    if (end === 'left' || end === 'both') { gable(k, LOWER, -1, () => 0); gable(k, UPPER, -1, (z) => UPPER.y - 1.2 + ((UPPER.z - z) / UPPER.run) * UPPER.rise); }
    if (end === 'right' || end === 'both') { gable(k, LOWER, 1, () => 0); gable(k, UPPER, 1, (z) => UPPER.y - 1.2 + ((UPPER.z - z) / UPPER.run) * UPPER.rise); }
  }, 34, 90);
  crowd(k, [...people(k, LOWER, seed, 0.93, hole), ...people(k, UPPER, seed + 40, 0.86, none)]);

  // ── solids
  const tw = TUNNEL.w / 2;
  if (tunnel) {
    for (const s of [-1, 1]) { const x0 = Math.min(s * tw, s * HALF), x1 = Math.max(s * tw, s * HALF); tierSolid(k, LOWER, x0, x1); k.solidBox('concrete', [x1 - x0, 2.1, 0.3], [(x0 + x1) / 2, 1.05, -0.25]); k.solidBox('concrete', [x1 - x0, yb + 0.9, 0.3], [(x0 + x1) / 2, (yb + 0.9) / 2, zb - 0.15]); k.solidBox('concrete', [0.25, TUNNEL.h + 0.25, -0.1 - zb + 0.3], [s * (tw + 0.125), (TUNNEL.h + 0.25) / 2, (zb - 0.4) / 2]); }
    k.solidBox('concrete', [TUNNEL.w + 0.5, 0.7, -0.1 - zb + 0.3], [0, TUNNEL.h + 0.35, (zb - 0.4) / 2]); tierSolid(k, LOWER, -tw, tw, 6);
    k.opening([0, TUNNEL.h / 2, -0.1], [TUNNEL.w - 0.2, TUNNEL.h - 0.1], [0, 180, 0]); k.opening([0, TUNNEL.h / 2, zb - 0.3], [TUNNEL.w - 0.2, TUNNEL.h - 0.1], [0, 180, 0]);
  } else { tierSolid(k, LOWER, -HALF, HALF); k.solidBox('concrete', [MODULE, 2.1, 0.3], [0, 1.05, -0.25]); k.solidBox('concrete', [MODULE, yb + 0.9, 0.3], [0, (yb + 0.9) / 2, zb - 0.15]); k.solidBox('wood', [4.2, 2.95, 0.4], [-2.7, 1.475, zb - 0.5]); }
  tierSolid(k, UPPER, -HALF, HALF);
  { const a = Math.atan2(UPPER.rise, UPPER.run), L = Math.hypot(UPPER.rows * UPPER.rise, UPPER.rows * UPPER.run); k.solidBox('concrete', [MODULE, 0.9, L], [0, UPPER.y - 0.85 + (UPPER.rows * UPPER.rise) / 2, (UPPER.z + zu) / 2], [a * DEG, 0, 0]); for (const x of [-HALF + 0.25, ...inner]) k.solidBox('concrete', [0.36, 0.6, L], [x, UPPER.y - 1.45 + (UPPER.rows * UPPER.rise) / 2, (UPPER.z + zu) / 2], [a * DEG, 0, 0]); }
  k.solidBox('metal', [MODULE, 2.2, 0.22], [0, UPPER.y - 0.1, UPPER.z + 0.12]); k.solidBox('metal', [MODULE, 4.7, 0.2], [0, yu + 0.8, zu - 0.3]);
  for (const x of [-HALF + 0.25, ...inner]) { k.solidBox('concrete', [0.5, yu, 0.5], [x, yu / 2, zu + 0.35]); k.solidBox('concrete', [0.42, UPPER.y - 1.1, 0.42], [x, (UPPER.y - 1.1) / 2, zb - 0.55]); }
  k.solidBox('metal', [0.42, roofB + 2.6, 0.5], [-HALF + 0.25, (roofB + 2.6) / 2, back - 0.7]);
  const rl = Math.hypot(front - back + 1, roofF - roofB); k.solidBox('metal', [MODULE, 0.35, rl], [0, (roofB + roofF) / 2 + 0.1, (front + back - 1) / 2], [-slope * DEG, 0, 0]);
  k.solidBox('metal', [MODULE, 0.8, 0.5], [0, roofF, front + 0.2]);
  for (const x of [-HALF + 0.25, 0]) for (const [t, h] of [[0.16, 2.2], [0.5, 1.5], [0.84, 0.8]] as const) k.solidBox('metal', [0.18, h, 5.8], [x, roofB + (roofF - roofB) * t + h / 2, back - 0.7 + (front - back + 0.7) * t]);
  for (const [on, s] of [[end === 'left' || end === 'both', -1], [end === 'right' || end === 'both', 1]] as const) if (on) { for (const t of [LOWER, UPPER]) { const a = Math.atan2(t.rise, t.run), n = t.rows, L = Math.hypot(n * t.rise, n * t.run); k.solidBox('concrete', [0.3, 1.5, L], [s * (HALF + 0.14), t.y + (n * t.rise) / 2 + 0.2, t.z - (n * t.run) / 2], [a * DEG, 0, 0]); } k.solidBox('concrete', [0.3, 1.6, 7], [s * (HALF + 0.14), 0.8, -3.6]); k.solidBox('concrete', [0.3, 3.4, 3], [s * (HALF + 0.14), 1.7, zb + 1.4]); }

  // ── lamps
  if (!B(p, 'lights')) return;
  k.light({ type: 'spot', pos: [0, roofF - 0.4, front + 0.9], dir: [0, -0.62, 0.78], color: '#eaf1ff', intensity: 58, range: 95, angle: 118, bake: true });
  k.light({ type: 'point', pos: [0, 15.4, -5], color: '#dfeaff', intensity: 9, range: 22, bake: true });
  k.light({ type: 'spot', pos: [0, UPPER.y - 1.3, zb - 2.6], dir: [0, -1, -0.12], color: '#ffdcae', intensity: 3.4, range: 15, angle: 150, bake: true, realtime: true });
}

function terrace(k: Kit, p: PrefabParams): void {
  const { ctx } = k, end = S(p, 'end'), seed = N(p, 'seed'), none = (): boolean => false, [, yt, zt] = top(TERRACE), wall = zt - 2.4;
  const c = conc(ctx), white = coat(ctx, '#d4d8db', { rough: 0.5, metal: 0.2 }), sheet = ctx.material('box_profile_metal_sheet', { tint: '#9aa4ad' });
  k.lods(() => {
    k.box(c, [MODULE, 1.2, 0.3], [0, 0.6, -0.25], 0.01); k.box(white, [MODULE, 0.05, 0.06], [0, 2.15, -0.25], 0.01);
    tier(k, TERRACE, S(p, 'color'), none);
    // walkway behind the last row with a railing, outer wall
    k.box(floorMat(ctx), [MODULE, 0.3, 2.4], [0, yt + 0.27, zt - 1.2], 0); k.box(sheet, [MODULE, yt + 0.1, 0.16], [0, (yt + 0.1) / 2, wall + 0.1], 0); k.box(c, [MODULE, 0.9, 0.3], [0, 0.45, wall], 0.02);
    for (const y of [0.5, 0.95, 1.4]) k.rod(white, [-HALF, yt + 0.42 + y - 0.3, wall + 0.1], [HALF, yt + 0.42 + y - 0.3, wall + 0.1], 0.024, 8);
    for (const x of [-HALF + 0.05, -2, 2]) k.rod(white, [x, yt, wall + 0.1], [x, yt + 1.54, wall + 0.1], 0.028, 8);
    if (end === 'left' || end === 'both') gable(k, TERRACE, -1, () => 0);
    if (end === 'right' || end === 'both') gable(k, TERRACE, 1, () => 0);
  }, 34, 90);
  crowd(k, people(k, TERRACE, seed, 0.9, none));
  tierSolid(k, TERRACE, -HALF, HALF); k.solidBox('concrete', [MODULE, 2.1, 0.3], [0, 1.05, -0.25]); k.solidBox('concrete', [MODULE, 0.3, 2.4], [0, yt + 0.27, zt - 1.2]); k.solidBox('metal', [MODULE, yt + 1.5, 0.2], [0, (yt + 1.5) / 2, wall + 0.1]);
  for (const [on, s] of [[end === 'left' || end === 'both', -1], [end === 'right' || end === 'both', 1]] as const) if (on) { const a = Math.atan2(TERRACE.rise, TERRACE.run), n = TERRACE.rows, L = Math.hypot(n * TERRACE.rise, n * TERRACE.run); for (let i = 0; i < 4; i++) { const h = TERRACE.y + (i * n * TERRACE.rise) / 4 + 0.6; k.solidBox('concrete', [0.3, h, L / 4], [s * (HALF + 0.14), h / 2, TERRACE.z - ((i + 0.5) * n * TERRACE.run) / 4]); } k.solidBox('concrete', [0.3, 1.3, L], [s * (HALF + 0.14), TERRACE.y + (n * TERRACE.rise) / 2 + 0.25, TERRACE.z - (n * TERRACE.run) / 2], [a * DEG, 0, 0]); }
}

// ───────────────────────────── The crown

/** Truss of square section along a curve in the XY plane, with light tubes on its inner chords. */
function archTruss(k: Kit, path: readonly P2[], s: number, light: Mat): void {
  const m = alu(k.ctx), h = s / 2, n = path.length;
  const normal = (i: number): P2 => { const a = path[Math.max(0, i - 1)]!, b = path[Math.min(n - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  const at = (i: number, o: number, z: number): Vec3 => { const p = path[i]!, q = normal(i); return [p[0] + q[0] * o, p[1] + q[1] * o, z]; };
  const every = k.detail === 2 ? 2 : 1, ids = path.map((_, i) => i).filter((i) => i % every === 0 || i === n - 1);
  for (const o of [-h, h]) for (const z of [-h, h]) k.tube(m, ids.map((i) => at(i, o, z)), 0.05, { radial: 8, caps: false });
  for (let a = 0; a + 1 < ids.length; a++) for (const [o0, z0, o1, z1] of [[-h, -h, h, -h], [h, -h, h, h], [h, h, -h, h], [-h, h, -h, -h]] as const) {
    const f = a % 2 === 0, i = ids[a]!, j = ids[a + 1]!; k.rod(m, at(i, f ? o0 : o1, f ? z0 : z1), at(j, f ? o1 : o0, f ? z1 : z0), 0.02, 6, { caps: false });
    if (k.detail === 0) k.rod(m, at(i, o0, z0), at(i, o1, z1), 0.016, 6, { caps: false });
  }
  k.noShadow(() => { for (const z of [-h - 0.05, h + 0.05]) k.tube(light, ids.map((i) => at(i, -h, z)), 0.045, { radial: 6, caps: false }); });
  if (k.detail === 0) k.solidBar('metal', path.filter((_, i) => i % 2 === 0).map(([x, y]): Vec3 => [x, y, 0]), s + 0.1, s + 0.12);
}

const crown: PrefabDef = {
  id: 'nc_crown', name: { en: 'Crown with halo', tr: 'Halkalı taç' }, category: 'structure', tags: ['truss', 'led', 'night', 'landmark', 'dive'],
  params: [num('span', 'Span (m)', 'Açıklık (m)', 32, 16, 60, 1), num('height', 'Height (m)', 'Yükseklik (m)', 18, 8, 40, 0.5), num('halo', 'Halo diameter (m)', 'Halka çapı (m)', 7, 3, 14, 0.5), num('level', 'Halo height (m)', 'Halka yüksekliği (m)', 9, 3, 30, 0.5), num('tilt', 'Halo dive angle (deg)', 'Halka dalış açısı (derece)', 65, 30, 90, 5), ...ledParams(CYAN, '#1a4dff', 'chase')],
  build(ctx, p) {
    const k = new Kit(ctx), W = N(p, 'span') / 2, H = N(p, 'height'), R = N(p, 'halo') / 2, y = N(p, 'level'), tilt = N(p, 'tilt'), n = 40;
    const light = tubeMaterial(ctx, p), warm = tubeMaterial(ctx, { color: '#ff8a2a', color2: ORANGE, pattern: 'chase', brightness: 1 });
    const path: P2[] = Array.from({ length: n + 1 }, (_, i): P2 => { const a = Math.PI - (i / n) * Math.PI; return [Math.cos(a) * W, 0.35 + Math.sin(a) ** 0.9 * (H - 0.35)]; });
    const pose = (draw: () => void): void => k.at([0, y, 0], [-tilt, -90, 0], draw);
    k.lods(() => {
      // the second arch passes a little higher, so that they do not share their middle
      k.at([0, 0, 0], 45, () => archTruss(k, path, 0.62, light));
      k.at([0, 0, 0], -45, () => archTruss(k, path.map(([a, b]): P2 => [a, b * (1 + 0.8 / H)]), 0.62, light));
      for (const a of [45, 135, 225, 315]) k.at([Math.cos(a / DEG) * W, 0, -Math.sin(a / DEG) * W], a, () => { k.box(coat(ctx, '#8f908c', { rough: 0.95 }), [1.7, 0.4, 1.5], [0, 0.2, 0], 0.04); k.box(coat(ctx, '#1b1e22', { rough: 0.5 }), [1.1, 0.06, 1], [0, 0.43, 0], 0.01); if (k.detail === 0) k.solidBox('concrete', [1.7, 0.45, 1.5], [0, 0.22, 0]); });
      pose(() => {
        const body = coat(ctx, '#17191c', { rough: 0.42, metal: 0.6 });
        for (const [r, z] of [[R + 0.06, -0.22], [R + 0.06, 0.22], [R + 0.46, 0]] as const) k.at([0, 0, z], null, () => k.torus(body, r, 0.055, 56, 8));
        for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); for (const z of [-0.22, 0.22]) k.rod(body, [c * (R + 0.06), s * (R + 0.06), z], [c * (R + 0.46), s * (R + 0.46), 0], 0.02, 6, { caps: false }); }
        k.noShadow(() => { for (const z of [-0.24, 0, 0.24]) k.at([0, 0, z], null, () => k.torus(z ? warm : light, R - 0.02, 0.05, 56, 8)); });
        if (k.detail === 0) k.solidBar('metal', Array.from({ length: 24 }, (_, i): Vec3 => [Math.cos((i / 24) * Math.PI * 2) * (R + 0.24), Math.sin((i / 24) * Math.PI * 2) * (R + 0.24), 0]), 0.56, 0.6, true);
      });
      // hung from both arches
      const e = new THREE.Euler(-tilt / DEG, -Math.PI / 2, 0, 'YXZ');
      for (const a of [45, 135, 225, 315]) {
        const q = new THREE.Vector3(Math.cos(a / DEG) * (R + 0.46), Math.sin(a / DEG) * (R + 0.46), 0).applyEuler(e), x = Math.sign(q.x) * 5.2, z = Math.sign(q.z) * 5.2, u = Math.hypot(x, z) / W, v = 0.35 + Math.sqrt(1 - u * u) ** 0.9 * (H - 0.35);
        k.rod(steel(ctx), [q.x, y + q.y, q.z], [x, v, z], 0.018, 5, { caps: false }); if (k.detail === 0) k.solidRod('metal', [q.x, y + q.y, q.z], [x, v, z], 0.02);
      }
    }, 45, 110);
    for (const a of [0, 90, 180, 270]) k.light({ type: 'point', pos: [Math.cos(a / DEG) * R * 0.8, y, Math.sin(a / DEG) * R * 0.8], color: '#ff9a4a', intensity: 2.6, range: 14, bake: true });
    k.light({ type: 'point', pos: [0, y - 0.4, 0], color: '#ff9a55', intensity: 6, range: 16, bake: false, realtime: true });
    for (const a of [45, 135, 225, 315]) k.light({ type: 'point', pos: [Math.cos(a / DEG) * (W - 1.6), 3.2, -Math.sin(a / DEG) * (W - 1.6)], color: S(p, 'color'), intensity: 3, range: 12, bake: true, realtime: true });
    k.opening([0, y, 0], [R * 1.75, R * 1.75], [-tilt, -90, 0]);
    k.opening([0, 2.6, 0], [W * 1.1, 4.6], [0, 0, 0]); k.opening([0, 2.6, 0], [W * 1.1, 4.6], [0, -90, 0]);
    return k.finish();
  },
};

// ───────────────────────────── Screen, boards, markers

const screen: PrefabDef = {
  id: 'nc_screen', name: { en: 'Stadium screen', tr: 'Stadyum ekranı' }, category: 'race', tags: ['screen', 'led', 'night', 'landmark'],
  params: [num('width', 'Width (m)', 'Genişlik (m)', 24, 8, 40, 1), num('height', 'Height of the lower edge (m)', 'Alt kenar yüksekliği (m)', 4.6, 1, 12, 0.1), num('brightness', 'Brightness', 'Parlaklık', 1, 0.2, 3, 0.05)],
  build(ctx, p) {
    const k = new Kit(ctx), W = N(p, 'width'), H = W / 2, y0 = N(p, 'height'), b = N(p, 'brightness'), cab = coat(ctx, '#14171a', { rough: 0.55, metal: 0.3 }), top = y0 + H;
    const mat = screenMaterial(ctx, `pages ${b}`, pages, { k: 0.95 * b, pages: 4 }), tube = tubeMaterial(ctx, { color: '#ff8a2a', color2: ORANGE, pattern: 'chase', brightness: 0.9 });
    k.lods(() => {
      k.box(cab, [W + 0.3, H + 0.3, 0.3], [0, y0 + H / 2, 0], 0.02); k.noShadow(() => k.quad(mat, W, H, [0, y0 + H / 2, 0.156]));
      k.noShadow(() => k.tube(tube, [[-W / 2 - 0.25, y0 - 0.25, 0.1], [W / 2 + 0.25, y0 - 0.25, 0.1], [W / 2 + 0.25, top + 0.25, 0.1], [-W / 2 - 0.25, top + 0.25, 0.1]], 0.05, { closed: true, radial: 6 }));
      if (k.detail < 2) for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) k.box(cab, [W / 12 - 0.12, H / 6 - 0.12, 0.08], [-W / 2 + ((i + 0.5) * W) / 12, y0 + ((j + 0.5) * H) / 6, -0.18], 0);
      // truss towers and their ballast; two of them stand behind the picture and leave the way under it free
      for (const x of [-W / 2 - 0.7, -W / 6 - 1.6, W / 6 + 1.6, W / 2 + 0.7]) {
        const outer = Math.abs(x) > W / 2; truss(k, [x, 0, -0.6], [0, 0, 90], top + (outer ? 1.6 : 0), 0.5); truss(k, [x, 0, -4.2], [0, 0, 90], top * 0.72, 0.4);
        k.rod(alu(ctx), [x, top * 0.95, -0.8], [x, top * 0.72, -4.2], 0.05, 8); for (const q of [0.25, 0.5]) k.rod(alu(ctx), [x, top * q, -0.8], [x, top * q, -4.2], 0.04, 8);
        k.box(coat(ctx, '#8f908c', { rough: 0.95 }), [1.5, 0.8, 1.2], [x, 0.4, -4.2], 0.03); if (k.detail === 0) { k.solidBox('concrete', [1.5, 0.8, 1.2], [x, 0.4, -4.2]); for (const q of [0.25, 0.5]) k.solidRod('metal', [x, top * q, -0.8], [x, top * q, -4.2], 0.05); k.solidRod('metal', [x, top * 0.95, -0.8], [x, top * 0.72, -4.2], 0.06); }
      }
      truss(k, [-W / 2 - 0.9, top + 1.1, -0.6], null, W + 1.8, 0.5);
      // loudspeakers hang on both sides
      for (const s of [-1, 1]) for (let i = 0; i < 8; i++) k.box(cab, [1.25, 0.4, 0.7], [s * (W / 2 + 2.3), top - 0.4 - i * 0.42, -0.2 - Math.sin(i * 0.12) * i * 0.05], 0.03, [i * 2.4, 0, 0]);
      for (const s of [-1, 1]) truss(k, [s > 0 ? W / 2 + 0.7 : -W / 2 - 3, top + 0.2, -0.4], null, 2.3, 0.3);
    }, 45, 120);
    k.solidBox('metal', [W + 0.5, H + 0.5, 0.5], [0, y0 + H / 2, -0.05]);
    for (const s of [-1, 1]) k.solidBox('metal', [1.25, 3.5, 0.9], [s * (W / 2 + 2.3), top - 1.9, -0.3]);
    for (const x of [-W / 3, 0, W / 3]) k.light({ type: 'spot', pos: [x, y0 + H * 0.5, 0.9], dir: [0, -0.35, 1], color: '#9fc4e8', intensity: 7 * b, range: 34, angle: 140, bake: true });
    k.light({ type: 'spot', pos: [0, y0 + H * 0.4, 0.9], dir: [0, -0.45, 1], color: '#a9cdf0', intensity: 16 * b, range: 30, angle: 140, bake: false, realtime: true });
    k.opening([0, y0 / 2, 0], [W / 3 + 2, y0 - 0.7]);
    return k.finish();
  },
};

const board: PrefabDef = {
  id: 'nc_board', name: { en: 'LED board', tr: 'LED reklam panosu' }, category: 'race', tags: ['led', 'night', 'barrier'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 6, 1, 24, 0.5), num('height', 'Height (m)', 'Yükseklik (m)', 0.9, 0.5, 2, 0.05), bool('light', 'Lights the ground', 'Zemini aydınlatır', false), START],
  build(ctx, p) {
    const k = new Kit(ctx), L = N(p, 'length'), H = N(p, 'height'), n = Math.max(1, Math.round(L / 1.5)), cab = coat(ctx, '#15181b', { rough: 0.55, metal: 0.2 });
    k.lods(() => {
      k.box(cab, [L, H, 0.09], [0, H / 2 + 0.06, 0], 0.01); ribbonStrip(k, L - 0.03, H - 0.06, [0, H / 2 + 0.06, 0.049], N(p, 'start'), 1.15);
      if (k.detail < 2) for (let i = 0; i <= n; i++) { const x = -L / 2 + 0.05 + (i * (L - 0.1)) / n; k.box(cab, [0.05, 0.05, 0.62], [x, 0.03, -0.3], 0); k.rod(cab, [x, H * 0.85, -0.05], [x, 0.05, -0.56], 0.016, 6); }
      k.box(coat(ctx, '#2a2d31', { rough: 0.9 }), [L, 0.08, 0.13], [0, H + 0.08, 0], 0.02);
    }, 26, 80);
    k.solidBox('plastic', [L, H + 0.1, 0.13], [0, H / 2 + 0.06, 0]);
    if (B(p, 'light')) k.light({ type: 'point', pos: [0, H * 0.6, 0.7], color: '#ffb98a', intensity: 0.5 * L * 0.4, range: 8, bake: true });
    return k.finish();
  },
};

/** LED totem next to a gate: number on both sides and the way to go. Without a number it is the pylon to turn around. */
const marker: PrefabDef = {
  id: 'nc_marker', name: { en: 'LED marker', tr: 'LED işaret' }, category: 'race', tags: ['led', 'night', 'marker'],
  params: [num('number', 'Number (0 = pylon)', 'Numara (0 = direk)', 1, 0, 24, 1), select('turn', 'Next', 'Sonraki', 'ahead', [['ahead', 'Ahead', 'Düz'], ['left', 'Left', 'Sol'], ['right', 'Right', 'Sağ'], ['up', 'Up', 'Yukarı'], ['down', 'Dive', 'Dalış']]), num('height', 'Height (m)', 'Yükseklik (m)', 2.4, 1.2, 8, 0.1), select('side', 'Fly past on the', 'Geçiş tarafı', 'left', [['left', 'Left', 'Sol'], ['right', 'Right', 'Sağ']]), ...ledParams(CYAN, '#0a2bff', 'solid')],
  build(ctx, p) {
    const k = new Kit(ctx), n = Math.round(N(p, 'number')), H = N(p, 'height'), tint = S(p, 'color'), turn = S(p, 'turn'), tube = tubeMaterial(ctx, p), dark = coat(ctx, '#15181b', { rough: 0.5, metal: 0.3 });
    if (!n) {
      k.lods(() => { k.lathe(dark, [[0, 0], [0.5, 0], [0.5, 0.1], [0.2, 0.16], [0.17, H], [0, H + 0.1]], 16); k.noShadow(() => { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.rod(tube, [Math.cos(a) * 0.19, 0.2, Math.sin(a) * 0.19], [Math.cos(a) * 0.175, H, Math.sin(a) * 0.175], 0.022, 6); } for (let i = 1; i < 5; i++) k.at([0, (i * H) / 5, 0], [90, 0, 0], () => k.torus(tube, 0.23, 0.025, 20, 6)); }); }, 24, 80);
      k.solidRod('plastic', [0, 0, 0], [0, H, 0], 0.22); k.light({ type: 'point', pos: [0, 1.6, 0], color: tint, intensity: 1.6, range: 9, bake: true, realtime: true });
      const s = S(p, 'side') === 'left' ? -1 : 1; k.opening([s * 3, 2.2, 0], [5.4, 4.2]);
      return k.finish();
    }
    const W = 0.86, key = `night-mark ${n} ${turn} ${tint}`;
    const face = custom(ctx, key, () => {
      const map = canvasTexture(key, 256, 512, 1, 2, (c) => {
        c.fillStyle = '#04070a'; c.fillRect(0, 0, 1, 2); c.strokeStyle = tint; c.lineWidth = 0.035; c.strokeRect(0.05, 0.05, 0.9, 1.9);
        c.strokeStyle = '#ffffff'; text(c, String(n), 0.5, 0.62, 0.78, { align: 'center', weight: 1.4, maxWidth: 0.76 });
        c.save(); c.translate(0.5, 1.5); c.rotate({ ahead: 0, up: 0, right: Math.PI / 2, left: -Math.PI / 2, down: Math.PI }[turn]!); c.strokeStyle = tint; c.lineWidth = 0.1; c.lineJoin = 'miter';
        for (const y of [-0.16, 0.06, 0.28]) { c.globalAlpha = y < 0 ? 1 : y < 0.1 ? 0.65 : 0.35; c.beginPath(); c.moveTo(-0.26, y + 0.14); c.lineTo(0, y - 0.1); c.lineTo(0.26, y + 0.14); c.stroke(); } c.restore(); c.globalAlpha = 1; pixels(c, 1, 2, 0.032);
      });
      return new THREE.MeshStandardMaterial({ color: '#07090b', roughness: 0.4, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 1.7 });
    });
    k.lods(() => {
      k.box(dark, [W + 0.08, H - 0.1, 0.12], [0, (H - 0.1) / 2 + 0.1, 0], 0.02); k.box(dark, [W + 0.3, 0.1, 0.7], [0, 0.05, 0], 0.02);
      k.noShadow(() => { for (const s of [0, 180]) k.at([0, H - W - 0.05, 0], s, () => k.quad(face, W, W * 2, [0, 0, 0.063])); for (const s of [-1, 1]) k.rod(tube, [s * (W / 2 + 0.05), 0.15, 0], [s * (W / 2 + 0.05), H, 0], 0.018, 6); });
    }, 22, 80);
    k.solidBox('plastic', [W + 0.12, H, 0.16], [0, H / 2, 0]); k.solidBox('plastic', [W + 0.3, 0.1, 0.7], [0, 0.05, 0]);
    return k.finish();
  },
};

/** Points between the two edges of a band along a curve: `s` metres to the right of the line at place `i`, `y` above the ground. */
function lane(line: readonly XZ[]): { at(i: number, s: number, y: number): Vec3; bend(i: number): number } {
  const n = line.length - 1, dir = (i: number): XZ => { const a = line[Math.max(0, i - 1)]!, b = line[Math.min(n, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  return {
    at(i, s, y) {
      const j = Math.min(n - 1, Math.floor(i)), t = i - j, a = line[j]!, b = line[j + 1]!, u = dir(j), v = dir(j + 1);
      return [a[0] + (b[0] - a[0]) * t - (u[1] + (v[1] - u[1]) * t) * s, y, a[1] + (b[1] - a[1]) * t + (u[0] + (v[0] - u[0]) * t) * s];
    },
    /** Turn over four metres in radians, + to the right. */
    bend(i) { const a = dir(Math.max(0, i - 2)), b = dir(Math.min(n, i + 2)); return Math.asin(Math.max(-1, Math.min(1, a[0] * b[1] - a[1] * b[0]))); },
  };
}
const band = (k: Kit, m: Mat, l: ReturnType<typeof lane>, places: readonly number[], s0: number, s1: number, y: number): void => k.grid(m, places, [s0, s1], (i, s) => l.at(i, s, y), (i, s) => [i, s], true);

/** Football markings under the race: worn white paint on the grass. */
const pitch: PrefabDef = {
  id: 'nc_pitch', name: { en: 'Pitch markings', tr: 'Saha çizgileri' }, category: 'urban', tags: ['pitch', 'marking'], params: [],
  build(ctx) {
    const k = new Kit(ctx), X = 32, Z = 52, m = custom(ctx, 'night chalk', () => new THREE.MeshStandardMaterial({ color: '#d5ddcf', roughness: 0.9, transparent: true, opacity: 0.7, depthWrite: false }));
    const draw = (pts: readonly XZ[]): void => band(k, m, lane(pts), pts.map((_, i) => i), -0.06, 0.06, 0.007);
    const arc = (x: number, z: number, r: number, a0: number, a1: number): XZ[] => { const n = Math.ceil(((a1 - a0) * r) / 0.5); return Array.from({ length: n + 1 }, (_, i): XZ => { const a = a0 + ((a1 - a0) * i) / n; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; }); };
    k.noShadow(() => {
      for (const s of [-1, 1]) {
        draw([[s * X, -Z], [s * X, Z]]); draw([[-X, s * Z], [X, s * Z]]);
        for (const [w, d] of [[20.15, 16.5], [9.15, 5.5]] as const) { for (const e of [-1, 1]) draw([[e * w, s * Z], [e * w, s * (Z - d)]]); draw([[-w, s * (Z - d)], [w, s * (Z - d)]]); }
        const half = Math.acos(5.5 / 9.15); draw(arc(0, s * (Z - 11), 9.15, -s * (Math.PI / 2) - half, -s * (Math.PI / 2) + half));
      }
      draw([[-X, 0], [X, 0]]); draw(arc(0, 0, 9.15, 0, Math.PI * 2));
    });
    return k.finish();
  },
};

/** The race track: a mat of dark rubber with painted edges and kerbs, lights along both sides and arrows on it, one object per eighth of the lap. */
const trail: PrefabDef = {
  id: 'nc_trail', name: { en: 'Track lights', tr: 'Pist ışıkları' }, category: 'race', tags: ['led', 'night', 'track'],
  params: [num('part', 'Section', 'Bölüm', 0, 0, 7, 1), ...ledParams(CYAN, '#f26a1b', 'solid')],
  build(ctx, p) {
    const k = new Kit(ctx), line = curve(TRACK, 1), part = Math.round(N(p, 'part')), from = Math.floor((part * line.length) / 8), to = Math.floor(((part + 1) * line.length) / 8);
    const a = glow(ctx, '#7fdcff', 5), b = glow(ctx, '#ff9a4a', 5), base = coat(ctx, '#1b1e22', { rough: 0.6 });
    const arrow = custom(ctx, 'night arrow', () => { const map = canvasTexture('night-arrow', 128, 256, 1, 2, (c) => { c.clearRect(0, 0, 1, 2); c.strokeStyle = '#ffffff'; c.lineWidth = 0.17; c.lineJoin = 'miter'; for (const y of [0.35, 0.95, 1.55]) { c.globalAlpha = 1 - (y - 0.35) * 0.5; c.beginPath(); c.moveTo(0.1, y + 0.3); c.lineTo(0.5, y - 0.12); c.lineTo(0.9, y + 0.3); c.stroke(); } }); return new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, color: '#7fd6ff', roughness: 0.6, emissive: '#3fc4ff', emissiveMap: map, emissiveIntensity: 0.34 }); });
    const l0 = lane(line), n = line.length - 1, last = Math.min(n, to), places = Array.from({ length: last - from + 1 }, (_, i) => from + i);
    const mat = ctx.material('clean_asphalt', { tint: '#c6d3ea', roughness: 0.8, wetness: 0 }), white = coat(ctx, '#e4e7e8', { rough: 0.55 }), red = coat(ctx, ORANGE, { rough: 0.5 });
    /** Where the lap crosses itself the edges stop, like the lines of a junction. */
    const crosses = (i: number, s: number): boolean => { const p = l0.at(i + 0.5, s, 0); return line.some((q, j) => { const d = Math.abs(i - j); return Math.min(d, n - d) > 20 && Math.hypot(q[0] - p[0], q[1] - p[2]) < LANE + 0.1; }); };
    k.lods(() => {
      k.noShadow(() => {
        band(k, mat, l0, places, -LANE, LANE, 0.016);
        for (let i = from; i < last; i++) for (const s of [-1, 1]) {
          if (crosses(i, s * LANE)) continue;
          const kerb = l0.bend(i) * s > 0.2;
          band(k, kerb && i % 2 ? red : white, l0, [i, i + 1], s > 0 ? LANE - (kerb ? 0.4 : 0.14) : -LANE, s > 0 ? LANE : -LANE + (kerb ? 0.4 : 0.14), 0.022);
        }
      });
      for (let i = from; i < to; i++) {
        const q = line[i]!, r = line[Math.min(line.length - 1, i + 1)]!, l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1, dx = (r[0] - q[0]) / l, dz = (r[1] - q[1]) / l, side = i % 2;
        if (i % 2 === 0) for (const s of [-1, 1]) {
          const x = q[0] - dz * s * (LANE + 0.2), z = q[1] + dx * s * (LANE + 0.2);
          if (Math.abs(x) > PITCH.x + 1 && Math.abs(x) < 46) continue;
          k.box(base, [0.2, 0.03, 0.2], [x, 0.015, z], 0, [0, -Math.atan2(dz, dx) * DEG, 0]); k.noShadow(() => k.box(s < 0 ? a : b, [0.13, 0.035, 0.05], [x, 0.03, z], 0, [0, -Math.atan2(dz, dx) * DEG, 0]));
        }
        if (i % 11 === 5 && side >= 0 && k.detail < 2) k.noShadow(() => k.quad(arrow, 1.7, 3.4, [q[0], 0.028, q[1]], [-90, Math.atan2(-dx, -dz) * DEG, 0]));
      }
    }, 60, 160);
    k.solidBox('plastic', [0.02, 0.01, 0.02], [line[from]![0], 0.005, line[from]![1]]);
    return k.finish();
  },
};

const fans: PrefabDef = {
  id: 'nc_fans', name: { en: 'Standing crowd', tr: 'Ayakta seyirciler' }, category: 'race', tags: ['crowd', 'people'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 8, 1, 14, 0.5), num('rows', 'Rows', 'Sıra', 3, 1, 5, 1), num('fill', 'How full', 'Doluluk', 0.8, 0.1, 1, 0.05), num('seed', 'Variant', 'Varyant', 1, 1, 99, 1)],
  build(ctx, p) {
    const k = new Kit(ctx), L = N(p, 'length'), n = Math.round(N(p, 'rows')), r = ctx.rng(N(p, 'seed') * 131), list: Person[] = [];
    for (let i = 0; i < n; i++) for (let x = -L / 2 + 0.3; x < L / 2 - 0.2; x += 0.55 + r() * 0.2) if (r() < N(p, 'fill')) { const arms = r(); list.push({ x: x + (r() - 0.5) * 0.15, y: 0, z: -i * 0.7 + (r() - 0.5) * 0.25, yaw: (r() - 0.5) * 0.8, pose: 'stand', arms: arms < 0.16 ? 2 : arms < 0.34 ? 1 : 0, seed: 1 + Math.floor(r() * 1e6) }); }
    crowd(k, list, 17, 46);
    k.solidBox('fabric', [L, 1.7, n * 0.7], [0, 0.85, -(n - 1) * 0.35]);
    return k.finish();
  },
};

// ───────────────────────────── Light: beams and masts

/** Light of a street lamp on the ground. Real lamps shine only near the drone, this shows the streets from the roofs and from high up. */
const pool: PrefabDef = {
  id: 'nc_pool', name: { en: 'Pool of light', tr: 'Işık havuzu' }, category: 'light', tags: ['light', 'night', 'street'],
  params: [num('radius', 'Radius (m)', 'Yarıçap (m)', 11, 2, 30, 0.5)],
  build(ctx, p) {
    const k = new Kit(ctx), d = N(p, 'radius') * 2;
    const m = custom(ctx, 'night pool', () => {
      const map = canvasTexture('night-pool', 128, 128, 1, 1, (c) => { for (let i = 0; i < 128; i++) for (let j = 0; j < 128; j++) { const r = Math.hypot(i - 63.5, j - 63.5) / 63.5, q = Math.round(255 * Math.max(0, 1 - r) ** 1.5 / (1 + 3 * r * r)); c.fillStyle = `rgb(${q} ${q} ${q})`; c.fillRect(i / 128, j / 128, 1 / 128 + 1e-3, 1 / 128 + 1e-3); } });
      return new THREE.MeshBasicMaterial({ map, color: new THREE.Color('#ffdca6').multiplyScalar(0.075), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    });
    k.noShadow(() => k.quadUp(m, d, d, [0, 0.032, 0]));
    return k.finish();
  },
};

/** Four crossed sheets with a soft picture look like a beam in thin haze from every side. */
const beamMaterial = (ctx: PrefabContext, tint: string, k: number): THREE.MeshBasicMaterial => custom(ctx, `night beam ${tint} ${k}`, () => {
  const map = canvasTexture('night-beam', 64, 256, 1, 1, (c) => { for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) { const u = (i + 0.5) / 32 - 1, v = (j + 0.5) / 64, w = Math.exp(-u * u * 5) * (1 - v) ** 1.6 * (1 - u ** 8) * Math.min(1, (1 - v) * 40); const q = Math.round(255 * w); c.fillStyle = `rgb(${q} ${q} ${q})`; c.fillRect(i / 64, 1 - (j + 1) / 64, 1 / 64 + 1e-3, 1 / 64 + 1e-3); } });
  return new THREE.MeshBasicMaterial({ map, color: new THREE.Color(tint).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
});
const beam: PrefabDef = {
  id: 'nc_beam', name: { en: 'Moving light', tr: 'Hareketli spot' }, category: 'light', tags: ['light', 'night', 'animated', 'stage'],
  params: [num('length', 'Beam length (m)', 'Işın boyu (m)', 30, 5, 80, 1), num('width', 'Width at the end (m)', 'Uçtaki genişlik (m)', 2.4, 0.3, 8, 0.1), num('power', 'Strength', 'Güç', 0.12, 0.01, 1, 0.01), num('lean', 'Lean (deg)', 'Eğim (derece)', 24, 0, 80, 1), num('sweep', 'Movement (deg)', 'Hareket (derece)', 16, 0, 60, 1), num('phase', 'Phase', 'Faz', 0, 0, 10, 0.1), color('color', 'Colour', 'Renk', CYAN)],
  build(ctx, p) {
    const k = new Kit(ctx), L = N(p, 'length'), w = N(p, 'width'), lean = N(p, 'lean') / DEG, sweep = N(p, 'sweep') / DEG, ph = N(p, 'phase'), dark = coat(ctx, '#15181b', { rough: 0.5, metal: 0.3 }), e = new THREE.Euler();
    k.lods(() => { k.box(dark, [0.42, 0.14, 0.36], [0, 0.07, 0], 0.02); for (const s of [-1, 1]) k.box(dark, [0.06, 0.4, 0.14], [s * 0.2, 0.3, 0], 0.02); }, 16, 60);
    k.solidBox('metal', [0.46, 0.62, 0.4], [0, 0.31, 0]);
    const node = k.node((t, out) => { e.set(lean + Math.sin(t * 0.37 + ph) * sweep * 0.6, Math.sin(t * 0.23 + ph * 1.7) * sweep * 1.4, 0, 'YXZ'); out.makeRotationFromEuler(e).setPosition(0, 0.42, 0); });
    k.inNode(node, () => {
      k.rod(dark, [0, -0.16, 0], [0, 0.2, 0], 0.14, 14); k.noShadow(() => k.at([0, 0.205, 0], [-90, 0, 0], () => k.quad(glow(ctx, S(p, 'color'), 12), 0.2, 0.2)));
      const m = beamMaterial(ctx, S(p, 'color'), N(p, 'power'));
      k.noShadow(() => { for (let i = 0; i < 3; i++) k.at([0, 0, 0], i * 60, () => k.cloth(m, 1, 1, (u, v): Vec3 => [(u - 0.5) * (0.24 + (w - 0.24) * v), 0.2 + v * L, 0], { uv: [0, 0, 1, 1] })); });
    });
    return k.finish();
  },
};

const mast: PrefabDef = {
  id: 'nc_mast', name: { en: 'Stadium floodlight', tr: 'Stadyum projektörü' }, category: 'light', tags: ['light', 'night', 'tower'],
  params: [num('height', 'Height (m)', 'Yükseklik (m)', 30, 12, 50, 1), num('tilt', 'Aim down (deg)', 'Aşağı eğim (derece)', 34, 5, 80, 1), num('power', 'Strength', 'Güç', 150, 1, 600, 1)],
  build(ctx, p) {
    const k = new Kit(ctx), H = N(p, 'height'), tilt = N(p, 'tilt'), white = coat(ctx, '#c9ced2', { rough: 0.5, metal: 0.5 }), dark = coat(ctx, '#22262a', { rough: 0.5, metal: 0.4 });
    // The light comes from up here, so nothing of it may throw a shadow on the pitch
    k.noShadow(() => k.lods(() => {
      k.box(conc(ctx), [2.2, 0.9, 2.2], [0, 0.45, 0], 0.03); k.lathe(white, [[0.42, 0.9], [0.2, H]], 14); k.box(dark, [0.4, 1.1, 0.12], [0, 2, 0.4], 0.02);
      k.at([0, H, -0.35], [-tilt, 0, 0], () => {
        for (const y of [-1.5, 0, 1.5]) k.box(white, [6.4, 0.12, 0.12], [0, y, 0.2], 0.01); for (const x of [-2.8, 0, 2.8]) k.box(white, [0.12, 4.4, 0.12], [x, 0, 0.3], 0.01);
        for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const x = (i - 2.5) * 1.06, y = (j - 1.5) * 1.06; k.box(dark, [0.92, 0.92, 0.3], [x, y, 0], 0.02); k.noShadow(() => k.at([x, y, -0.155], 180, () => k.quad(glow(ctx, '#eef4ff', 26), 0.78, 0.78))); }
      });
    }, 60, 140));
    k.solidBox('concrete', [2.2, 0.9, 2.2], [0, 0.45, 0]); k.solidRod('metal', [0, 0.9, 0], [0, H, 0], 0.32); k.solidBox('metal', [6.5, 4.4, 0.6], [0, H, -0.35], [-tilt, 0, 0]);
    k.light({ type: 'spot', pos: [0, H, -1.2], dir: [0, -Math.sin(tilt / DEG), -Math.cos(tilt / DEG)], color: '#eaf1ff', intensity: N(p, 'power'), range: 150, angle: 80, bake: true });
    return k.finish();
  },
};

const stand: PrefabDef = {
  id: 'nc_stand', name: { en: 'Stand with crowd', tr: 'Seyircili tribün' }, category: 'structure', tags: ['stadium', 'stand', 'crowd', 'night'],
  params: [select('kind', 'Kind', 'Tür', 'main', [['main', 'Two tiers with roof', 'Çatılı iki kat'], ['terrace', 'Open terrace', 'Açık tribün']]), bool('tunnel', 'Tunnel', 'Tünel', false), select('end', 'Closing wall', 'Kapanış duvarı', 'none', [['none', 'None', 'Yok'], ['left', 'Left', 'Sol'], ['right', 'Right', 'Sağ'], ['both', 'Both', 'İki yan']]), bool('lights', 'Lights', 'Işıklar', true), color('color', 'Seats', 'Koltuk rengi', '#1c3f78'), num('seed', 'Crowd', 'Seyirci', 1, 1, 99, 1), START],
  needs: () => ({ textures: ['concrete_wall_008', 'concrete_floor_worn_001', 'box_profile_metal_sheet'] }),
  build(ctx, p) { const k = new Kit(ctx); if (S(p, 'kind') === 'main') mainStand(k, p); else terrace(k, p); return k.finish(); },
};

const deck: PrefabDef = {
  id: 'nc_stage', name: { en: 'Stage', tr: 'Sahne' }, category: 'structure', tags: ['stage', 'night'],
  params: [num('width', 'Width (m)', 'Genişlik (m)', 18, 4, 40, 1), num('depth', 'Depth (m)', 'Derinlik (m)', 4, 2, 12, 0.5)],
  build(ctx, p) {
    const k = new Kit(ctx), W = N(p, 'width'), D = N(p, 'depth'), H = 0.9, black = coat(ctx, '#16181b', { rough: 0.62 }), tube = tubeMaterial(ctx, { color: CYAN, color2: '#1a4dff', pattern: 'chase', brightness: 0.8 });
    k.lods(() => {
      k.box(black, [W, H, D], [0, H / 2, 0], 0.02); k.noShadow(() => { k.rod(tube, [-W / 2, H - 0.05, D / 2 + 0.03], [W / 2, H - 0.05, D / 2 + 0.03], 0.025, 6); k.quad(ribbon(ctx, 0.9), W - 0.2, H - 0.25, [0, H / 2 - 0.06, D / 2 + 0.012], null, [0, 0, (W - 0.2) / RIBBON_W, 1]); });
      // podium with the cup
      for (const [x, h, w] of [[0, 0.62, 1.2], [-1.25, 0.42, 1.2], [1.25, 0.28, 1.2]] as const) { k.box(coat(ctx, '#e7e4dc', { rough: 0.5 }), [w, h, 1], [x, H + h / 2, -D * 0.1], 0.02); }
      k.at([0, H + 0.62, -D * 0.1], null, () => k.lathe(coat(ctx, '#e2a72c', { rough: 0.2, metal: 0.95 }), [[0, 0], [0.13, 0], [0.13, 0.05], [0.035, 0.1], [0.03, 0.24], [0.1, 0.32], [0.16, 0.5], [0.17, 0.62], [0.15, 0.62], [0.08, 0.36]], 20));
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) k.box(black, [0.9, 1.1, 0.7], [s * (W / 2 - 0.7), H + 0.56 + i * 1.12, -D * 0.2], 0.03);
    }, 30, 90);
    k.solidBox('wood', [W, H, D], [0, H / 2, 0]); k.solidBox('wood', [3.7, 0.5, 1], [0, H + 0.25, -D * 0.1]); for (const s of [-1, 1]) k.solidBox('wood', [0.9, 2.24, 0.7], [s * (W / 2 - 0.7), H + 1.12, -D * 0.2]);
    return k.finish();
  },
};

/** White lines of a row of parking bays along x, open towards -Z. */
const bays: PrefabDef = {
  id: 'nc_bays', name: { en: 'Parking bays', tr: 'Park yerleri' }, category: 'urban', tags: ['parking', 'marking'],
  params: [num('count', 'Bays', 'Yer sayısı', 12, 1, 60, 1)],
  build(ctx, p) {
    const k = new Kit(ctx), n = Math.round(N(p, 'count')), w = 2.6, m = custom(ctx, 'night bays', () => new THREE.MeshStandardMaterial({ color: '#aeb2b2', roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    k.noShadow(() => k.lods(() => { for (let i = 0; i <= n; i++) k.quad(m, 0.1, 5, [(i - n / 2) * w, 0.015, 0], [-90, 0, 0]); k.quad(m, n * w + 0.1, 0.1, [0, 0.015, 2.5], [-90, 0, 0]); }, 60, 150));
    return k.finish();
  },
};

registerPrefabs([stand, crown, screen, board, marker, trail, pitch, fans, pool, beam, mast, deck, bays]);
