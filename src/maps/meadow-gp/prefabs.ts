// Pieces only this meadow has: the tethered hot air balloon that marks the field from everywhere, the truss table for the dive, bunting, a grain bin, a scarecrow.
import * as THREE from 'three';
import type { PrefabContext, PrefabDef, Vec3 } from '../../core/types';
import { truss } from '../../world/prefabs/race/field';
import { color, N, num, S, sandbag, sponsor } from '../../world/prefabs/race/gates';
import { curve, Kit, lerp, type P2 } from '../../world/prefabs/race/kit';
import { coat, steel } from '../../world/prefabs/race/mats';
import { brand, canvasTexture, checker, clothMaterial, custom, hazard, hem, inkOn, logo, normalTexture, text } from '../../world/prefabs/race/print';
import { registerPrefabs } from '../../world/prefabs/registry';

const RED = '#c4242c', ORANGE = '#ef7d1a', YELLOW = '#f7c52b', CREAM = '#f6eedd', NAVY = '#16264a';

// ───────────────────────────── Hot air balloon

/** Radius of the envelope as a share of the largest one, from the mouth to the crown. */
const SHAPE: readonly P2[] = [[0, 0.17], [0.09, 0.32], [0.2, 0.52], [0.31, 0.71], [0.42, 0.86], [0.53, 0.96], [0.63, 1], [0.72, 0.985], [0.8, 0.915], [0.87, 0.79], [0.93, 0.6], [0.97, 0.39], [0.992, 0.2], [1, 0.02]];
const GORES = 24;
function profile(t: number): number {
  let i = 0;
  while (i < SHAPE.length - 2 && t > SHAPE[i + 1]![0]) i++;
  const at = (j: number): P2 => SHAPE[Math.min(SHAPE.length - 1, Math.max(0, j))]!;
  const a = at(i), b = at(i + 1), h = b[0] - a[0], k = (t - a[0]) / h;
  const ma = i ? ((b[1] - at(i - 1)[1]) / (b[0] - at(i - 1)[0])) * h : (b[1] - a[1]) * 1.1;
  const mb = i < SHAPE.length - 2 ? ((at(i + 2)[1] - a[1]) / (at(i + 2)[0] - a[0])) * h : (b[1] - a[1]) * 1.4;
  const k2 = k * k, k3 = k2 * k;
  return (2 * k3 - 3 * k2 + 1) * a[1] + (k3 - 2 * k2 + k) * ma + (3 * k2 - 2 * k3) * b[1] + (k3 - k2) * mb;
}

/** Nylon panels climb around the envelope like a staircase, with a dark belt that carries the name. Fabric lets some sun through, so it glows a little. */
const nylon = (ctx: PrefabContext, name: string): THREE.MeshStandardMaterial => custom(ctx, `balloon ${name}`, () => {
  const W = 24, H = 24, ROWS = 24;
  const map = canvasTexture(`balloon ${name}`, 2048, 2048, W, H, (c) => {
    const cols = [RED, ORANGE, YELLOW, CREAM];
    for (let g = 0; g < GORES; g++) for (let r = 0; r < ROWS; r++) {
      const y = H - ((r + 1) * H) / ROWS;
      c.fillStyle = r < 2 ? NAVY : cols[(((g - Math.floor(r / 2) + 24) >> 1) + 24) % 4]!;
      c.fillRect(g, y, 1.01, H / ROWS + 0.01);
      // every panel comes from another roll of cloth and has faded differently
      c.fillStyle = (g * 7 + r * 13) % 5 < 2 ? 'rgba(255,255,255,0.05)' : 'rgba(20,10,0,0.045)';
      c.fillRect(g, y, 1.01, H / ROWS + 0.01);
    }
    c.fillStyle = NAVY; c.fillRect(0, H * 0.4, W, H * 0.125);
    c.fillStyle = CREAM; c.fillRect(0, H * 0.392, W, 0.2); c.fillRect(0, H * 0.525, W, 0.2);
    c.fillStyle = c.strokeStyle = CREAM;
    for (let i = 0; i < 3; i++) text(c, name, (i + 0.5) * (W / 3), H * 0.465, 1.5, { align: 'center', weight: 1.5, maxWidth: 6.9 });
    c.strokeStyle = 'rgba(30,16,10,0.42)'; c.lineWidth = 0.035;
    for (let g = 0; g <= GORES; g++) { c.beginPath(); c.moveTo(g, 0); c.lineTo(g, H); c.stroke(); }
    c.strokeStyle = 'rgba(30,16,10,0.2)'; c.lineWidth = 0.02;
    for (let r = 1; r < ROWS; r++) { c.beginPath(); c.moveTo(0, (r * H) / ROWS); c.lineTo(W, (r * H) / ROWS); c.stroke(); }
  }, { repeat: true });
  return new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.16, roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
});

const wicker = (ctx: PrefabContext): THREE.MeshStandardMaterial => custom(ctx, 'wicker', () => {
  const N0 = 8;
  const weave = (x: number, y: number): number => {
    const i = Math.floor(x * N0), j = Math.floor(y * N0 * 2);
    const over = (i + j) % 2 === 0, u = (x * N0) % 1, v = (y * N0 * 2) % 1;
    return over ? Math.sin(v * Math.PI) * (0.55 + 0.45 * Math.sin(u * Math.PI)) : Math.sin(u * Math.PI) * 0.55 * Math.sin(v * Math.PI);
  };
  const map = canvasTexture('wicker', 256, 256, 1, 1, (c) => {
    c.fillStyle = '#3f2611'; c.fillRect(0, 0, 1, 1);
    for (let i = 0; i < N0; i++) for (let j = 0; j < N0 * 2; j++) {
      const over = (i + j) % 2 === 0, k = ((i * 31 + j * 17) % 11) / 11;
      c.fillStyle = `hsl(${29 + k * 6}, ${46 + k * 10}%, ${(over ? 40 : 27) + k * 9}%)`;
      c.fillRect(i / N0 + (over ? -0.01 : 0.03), j / (N0 * 2) + 0.007, over ? 1.16 / N0 : 0.5 / N0, 0.8 / (N0 * 2));
    }
  }, { repeat: true });
  return new THREE.MeshStandardMaterial({ map, normalMap: normalTexture('wicker-n', 128, weave, 0.05), roughness: 0.78, metalness: 0 });
});

/** Envelope between two heights as a collision mesh, coarser than the picture but with the same outline. */
function shell(R: number, H: number, y0: number): THREE.BufferGeometry {
  const pts = Array.from({ length: 19 }, (_, i) => new THREE.Vector2(Math.max(0.01, profile(i / 18) * R), y0 + (i / 18) * H));
  return new THREE.LatheGeometry(pts, 36);
}

function balloon(k: Kit, R: number, up: number, name: string): void {
  const H = R * 2.35, ring = up + 3.1, mouth = ring + 0.9;
  const cloth = nylon(k.ctx, name), rope = coat(k.ctx, '#d8d2c2', { rough: 0.95 }), leather = coat(k.ctx, '#4a2c17', { rough: 0.7 }), metal = steel(k.ctx);
  // The basket hangs still on its four lines, only the envelope leans with the wind around the load ring
  const lean = k.node((t, out) => {
    const a = 0.012 * Math.sin(t * 0.37) + 0.006 * Math.sin(t * 0.91 + 1), b = 0.01 * Math.sin(t * 0.29 + 2);
    out.makeRotationFromEuler(new THREE.Euler(a, 0, b)).setPosition(0, ring, 0);
  });
  const burn = k.node((t, out) => {
    const p = (t % 8.5) / 1.7, on = p < 1 ? Math.min(1, p * 9, (1 - p) * 6) : 0;
    out.makeScale(0.02 + on * (0.95 + 0.05 * Math.sin(t * 43)), 0.02 + on * (0.92 + 0.08 * Math.sin(t * 31)), 0.02 + on).setPosition(0, up + 2.55, 0);
  });
  // four lines on the diagonals leave a clear way below the basket along both axes
  const anchors: Vec3[] = [0, 1, 2, 3].map((i) => { const a = (i + 0.5) * Math.PI * 0.5; return [Math.sin(a) * up * 0.95, 0, Math.cos(a) * up * 0.95]; });
  const B = 0.68, D = 0.56, T = 1.12; // half width, half depth and height of the basket

  k.lods(() => {
    k.inNode(lean, () => {
      const y0 = mouth - ring, bulge = k.detail < 2 ? 0.05 : 0;
      k.cloth(cloth, 144, 54, (u, v) => {
        const a = u * Math.PI * 2, s = Math.abs(Math.sin((a * GORES) / 2));
        const r = profile(v) * R * (1 + bulge * (Math.sqrt(s) - 0.7) * Math.min(1, v * 6 + 0.3));
        return [Math.cos(a) * r, y0 + v * H, -Math.sin(a) * r];
      }, { uv: [0, 0, 1, 1] });
      // the skirt keeps the wind out of the flame
      k.cloth(coat(k.ctx, NAVY, { rough: 0.8, double: true }), 28, 3, (u, v) => {
        const a = u * Math.PI * 2, r = R * lerp(0.13, 0.17, v) * (1 + 0.03 * Math.sin(a * 12));
        return [Math.cos(a) * r, y0 - 1 + v * 1.02, -Math.sin(a) * r];
      });
      if (k.detail < 2) for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, r = R * 0.17;
        k.rod(rope, [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5], [Math.cos(a) * r, y0, -Math.sin(a) * r], 0.008, 5, { caps: false });
      }
    });
    k.at([0, up, 0], null, () => {
      const w = wicker(k.ctx);
      for (const s of [-1, 1]) {
        k.cloth(w, 6, 6, (u, v) => [lerp(-B, B, u) * s, v * T, (D + 0.05 * Math.sin(v * Math.PI)) * s], { uvAt: (u, v) => [u * 2.7, v * 2.2] });
        k.cloth(w, 6, 6, (u, v) => [(B + 0.05 * Math.sin(v * Math.PI)) * s, v * T, lerp(D, -D, u) * s], { uvAt: (u, v) => [u * 2.2, v * 2.2] });
        k.cloth(leather, 6, 2, (u, v) => [lerp(B, -B, u) * s, v * T, (D - 0.05) * s]);
        k.cloth(leather, 6, 2, (u, v) => [(B - 0.05) * s, v * T, lerp(-D, D, u) * s]);
      }
      k.box(leather, [B * 2, 0.07, D * 2], [0, 0.02, 0], 0.02);
      const rim: Vec3[] = [[-B, T, -D], [B, T, -D], [B, T, D], [-B, T, D]];
      k.tube(leather, rim, 0.055, { closed: true, radial: 10 });
      k.tube(leather, rim.map((p): Vec3 => [p[0], 0.03, p[2]]), 0.045, { closed: true, radial: 8 });
      for (const [x, , z] of rim) {
        k.rod(leather, [x, T, z], [x * 0.72, 2.35, z * 0.8], 0.032, 8);
        k.rod(rope, [x, 0.4, z], [x, T, z], 0.01, 5, { caps: false });
      }
      const top = rim.map((p): Vec3 => [p[0] * 0.72, 2.35, p[2] * 0.8]);
      k.tube(metal, top, 0.026, { closed: true, radial: 8 });
      for (const p of top) k.rod(rope, p, [p[0] * 0.98, 3.1, p[2] * 1.05], 0.009, 5, { caps: false });
      if (k.detail < 2) for (const s of [-1, 1]) {
        k.at([s * 0.17, 2.32, 0], null, () => {
          k.rod(metal, [0, -0.1, 0], [0, 0.06, 0], 0.075, 14);
          for (let i = 0; i < 4; i++) k.at([0, 0.1 + i * 0.055, 0], [90, 0, 0], () => k.torus(metal, 0.1, 0.011, 16, 6));
          k.tube(coat(k.ctx, '#20201f', { rough: 0.6 }), curve([[0, -0.1, 0], [0.06 * s, -0.5, 0.2], [0.2 * s, -1.2, 0.34]], 10), 0.011, { radial: 6 });
        });
        k.lathe2(steel(k.ctx), [s * 0.42, 0.1, 0.24], [[0, 0], [0.15, 0.02], [0.155, 0.8], [0.1, 0.92], [0.03, 0.96]], 16);
      }
    });
    k.at([0, ring, 0], [90, 0, 0], () => k.torus(metal, 0.5, 0.02, 28, 8));
    anchors.forEach((p, i) => {
      // a taut line, thick enough to be seen at speed, with cloth strips like on a glider winch
      const from: Vec3 = [Math.sign(p[0]) * 0.36, ring, Math.sign(p[2]) * 0.36];
      k.rod(rope, from, [p[0], -0.15, p[2]], 0.022, 7, { caps: false });
      for (let j = 1; j < 7; j++) {
        const t = j / 7, q: Vec3 = [lerp(from[0], p[0], t), lerp(ring, 0, t), lerp(from[2], p[2], t)];
        k.at(q, (i * 90 + j * 25) % 360, () => k.cloth(coat(k.ctx, j % 2 ? '#e8541c' : CREAM, { rough: 0.8, double: true }), 3, 3, (u, v) => [u * 0.42 * (1 - v * 0.2), -v * 0.17 - u * 0.05, Math.sin(u * 5) * 0.03]));
      }
      if (k.detail < 2) k.at([p[0], 0, p[2]], i * 90 + 23, () => {
        k.box(coat(k.ctx, '#a7a39a', { rough: 0.95 }), [0.9, 0.42, 0.9], [0, 0.17, 0], 0.03);
        k.at([0, 0.42, 0], null, () => k.torus(metal, 0.09, 0.014, 16, 6));
      });
    });
    k.inNode(burn, () => k.noShadow(() => k.lathe(custom(k.ctx, 'burner', () => new THREE.MeshStandardMaterial({ color: '#000000', emissive: '#ff9a3a', emissiveIntensity: 14, roughness: 1 })), [[0.02, 0], [0.11, 0.25], [0.15, 0.7], [0.1, 1.4], [0.01, 2.2]], 12)));
  }, 34, 130);

  k.colliders.push({ shape: 'mesh', geometry: shell(R, H, mouth - ring), material: 'fabric', node: lean });
  k.solidBox('wood', [B * 2 + 0.1, T + 0.1, D * 2 + 0.1], [0, up + T / 2, 0]);
  k.solidBox('metal', [B * 1.44, 0.4, D * 1.6], [0, up + 2.4, 0]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.solidRod('wood', [x * B, up + T, z * D], [x * B * 0.72, up + 2.3, z * D * 0.8], 0.035);
  for (const p of anchors) {
    k.solidRod('fabric', [Math.sign(p[0]) * 0.36, ring, Math.sign(p[2]) * 0.36], [p[0], 0, p[2]], 0.03);
    k.solidBox('concrete', [0.9, 0.42, 0.9], [p[0], 0.17, p[2]]);
  }
  k.opening([0, up * 0.46, 0], [up * 0.62, up * 0.7]);
}

// ───────────────────────────── Dive table

/** Truss table with a printed collar around a square hole. Openings: 0 dive down, 1 up through the hole, 2..5 out below to the front, right, back, left. */
function diveTable(k: Kit, size: number, y: number, col: string, accent: string, by: string): void {
  const TR = 0.29, o = size / 2 + TR / 2, W = size + 2 * TR + 0.06, h = 0.85, b = brand(by), key = `dive ${col} ${accent} ${by} ${W}`;
  const print = clothMaterial(k.ctx, key, canvasTexture(key, 1024, 320, W, h, (c) => {
    c.fillStyle = col; c.fillRect(0, 0, W, h);
    hazard(c, 0, h * 0.8, W, h * 0.2, 0.22, accent, col);
    checker(c, 0, 0, W, h * 0.12, h * 0.06);
    logo(c, b, W / 2, h * 0.47, 0.32, inkOn(col), { maxWidth: W * 0.72 });
    hem(c, 0, 0, W, h, 0.03);
  }), [W, h], { doubleSide: true });
  const arrow = clothMaterial(k.ctx, `${key} arrow`, canvasTexture(`${key} arrow`, 256, 512, 0.62, 1.5, (c) => {
    c.fillStyle = accent; c.fillRect(0, 0, 0.62, 1.5);
    c.fillStyle = col;
    for (let i = 0; i < 3; i++) { const t = 0.18 + i * 0.42; c.beginPath(); c.moveTo(0.08, t); c.lineTo(0.31, t + 0.2); c.lineTo(0.54, t); c.lineTo(0.54, t + 0.2); c.lineTo(0.31, t + 0.4); c.lineTo(0.08, t + 0.2); c.closePath(); c.fill(); }
    hem(c, 0, 0, 0.62, 1.5, 0.02);
  }), [0.62, 1.5], { doubleSide: true });
  k.lods(() => {
    for (const s of [-1, 1]) {
      truss(k, [-size / 2 - TR, y - TR / 2, s * o], null, size + 2 * TR, TR);
      truss(k, [s * o, y - TR / 2, size / 2], [0, 90, 0], size, TR);
    }
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      truss(k, [x * o, 0.02, z * o], [0, 0, 90], y - TR - 0.02, TR);
      k.box(steel(k.ctx), [0.62, 0.014, 0.62], [x * (o + 0.08), 0.007, z * (o + 0.08)], 0.003);
      sandbag(k, [x * (o + 0.33), 0.01, z * (o + 0.05)], x * 20 + z * 12);
      // the arrows hang on the outer faces of the front and back legs
      k.at([x * o, y * 0.52, z * (o + TR / 2 + 0.012)], z > 0 ? 0 : 180, () => k.cloth(arrow, 4, 8, (u, v) => [lerp(-0.17, 0.17, u), lerp(-0.42, 0.42, v), 0.004 * Math.sin(v * 9)], { wind: () => [0, 0.05] }));
    }
    for (let i = 0; i < 4; i++) k.at([0, y - 0.27, 0], i * 90, () => k.cloth(print, 24, 6, (u, v) => {
      const sag = 0.02 * Math.sin(u * Math.PI * 6) * (1 - v);
      return [lerp(-W / 2, W / 2, u), lerp(-h / 2, h / 2, v), W / 2 + 0.005 + sag];
    }, { wind: (_u, v) => [0, 0.16 * (1 - v)], phase: i * 0.27 }));
  }, 26, 80);
  for (let i = 0; i < 4; i++) k.at([0, y - 0.27, 0], i * 90, () => k.solidBox('fabric', [W, h, 0.03], [0, 0, W / 2]));
  const clear = y - 0.7;
  k.opening([0, y, 0], [size, size], [-90, 0, 0]);
  k.opening([0, y, 0], [size, size], [90, 0, 0]);
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; k.opening([Math.sin(a) * o, clear / 2, -Math.cos(a) * o], [size, clear - 0.1], [0, -i * 90, 0]); }
}

// ───────────────────────────── Bunting and scarecrow

/** A line of pennants between two poles along X. Placed end to end the poles stand inside each other. */
function bunting(k: Kit, len: number, h: number): void {
  const COLS = [RED, YELLOW, '#1d5fa8', CREAM, '#2c7d46'];
  const flags = clothMaterial(k.ctx, 'bunting', canvasTexture('bunting', 320, 64, 5, 1, (c) => {
    COLS.forEach((col, i) => { c.fillStyle = col; c.fillRect(i, 0, 1, 1); c.fillStyle = 'rgba(0,0,0,0.16)'; c.fillRect(i, 0, 1, 0.07); });
  }), [0.3, 0.36], { doubleSide: true });
  const sag = len * 0.055, line = (t: number): Vec3 => [lerp(-len / 2, len / 2, t), h - 0.05 - sag * 4 * t * (1 - t), 0];
  const n = Math.round(len / 0.34);
  k.lods(() => {
    for (const x of [-len / 2, len / 2]) {
      k.rod(coat(k.ctx, CREAM, { rough: 0.5 }), [x, -0.3, 0], [x, h, 0], 0.024, 10);
      if (k.detail < 2) k.lathe2(coat(k.ctx, '#22262a', { rough: 0.8 }), [x, 0, 0], [[0, 0], [0.24, 0], [0.24, 0.05], [0.05, 0.1], [0.04, 0.3]], 18);
    }
    const steps = k.seg(24, 6);
    k.tube(coat(k.ctx, CREAM, { rough: 0.9 }), Array.from({ length: steps + 1 }, (_, i) => line(i / steps)), 0.006, { radial: 4, caps: false });
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, p = line(t), c = i % COLS.length;
      k.at(p, [0, 0, 0], () => k.cloth(flags, 2, 2, (u, v) => [(u - 0.5) * 0.28 * v, -0.36 * (1 - v), 0.05 * Math.sin(i * 1.7) * (1 - v)], { uv: [(c + 0.04) / 5, 0, (c + 0.96) / 5, 1], wind: (_u, v) => [0, 0.5 * (1 - v)], phase: i * 0.13 }));
    }
  }, 24, 90);
  for (const x of [-len / 2, len / 2]) k.solidRod('metal', [x, 0, 0], [x, h, 0], 0.03);
  for (let i = 0; i < 6; i++) { const a = line(i / 6), b = line((i + 1) / 6); k.solidBox('fabric', [b[0] - a[0], 0.32, 0.03], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.16, 0]); }
}

/** Old clothes on a cross of poles, tall enough to look over the sunflowers. */
function scarecrow(k: Kit): void {
  const pole = coat(k.ctx, '#6a4d32', { rough: 0.95 }), shirt = coat(k.ctx, '#8e2f2a', { rough: 0.95, double: true }), sack = coat(k.ctx, '#c9a870', { rough: 0.95 }), straw = coat(k.ctx, '#d9b45a', { rough: 0.95, double: true });
  k.lods(() => {
    k.rod(pole, [0, -0.4, 0], [0, 2.9, 0], 0.035, 8);
    k.rod(pole, [-0.95, 2.3, 0], [0.95, 2.42, 0], 0.026, 8);
    k.lathe(shirt, [[0.36, 1.45], [0.27, 1.75], [0.24, 2.05], [0.27, 2.3], [0.16, 2.46], [0.06, 2.5]], 16, { bump: (a, y) => 0.12 * Math.sin(a * 5 + y * 3) });
    for (const s of [-1, 1]) {
      k.tube(shirt, [[s * 0.18, 2.36, 0], [s * 0.5, 2.34 + s * 0.035, 0.02], [s * 0.82, 2.33 + s * 0.05, 0]], 0.1, { radial: 10, r1: 0.075 });
      for (let i = 0; i < 9; i++) k.rod(straw, [s * 0.8, 2.34 + s * 0.05, 0], [s * (0.96 + (i % 3) * 0.05), 2.26 + s * 0.05 + ((i * 7) % 5) * 0.035, ((i % 4) - 1.5) * 0.045], 0.006, 4, { caps: false });
    }
    k.lathe2(sack, [0, 2.48, 0], [[0.05, 0], [0.14, 0.05], [0.175, 0.17], [0.155, 0.3], [0.08, 0.38], [0, 0.4]], 14);
    k.at([0.02, 2.79, 0], [6, 30, -5], () => k.lathe(straw, [[0.36, -0.03], [0.2, 0.01], [0.16, 0.03], [0.14, 0.17], [0.07, 0.21], [0, 0.215]], 18, { bump: (a) => 0.05 * Math.sin(a * 3) }));
  }, 22, 80);
  k.solidRod('wood', [0, 0, 0], [0, 2.9, 0], 0.05);
  k.solidRod('wood', [-0.95, 2.3, 0], [0.95, 2.42, 0], 0.05);
  k.solidRod('fabric', [0, 1.45, 0], [0, 2.9, 0], 0.22);
}

// ───────────────────────────── Grain bin

/** Round bin of corrugated sheets with a cone roof. The auger that fills it leans on the roof and points along +X. */
function grainBin(k: Kit, R: number, H: number): void {
  const rise = R * 0.52, W = Math.PI * 2 * R, rows = Math.round(H / 1.12), key = `bin ${R} ${H}`;
  const sheet = custom(k.ctx, key, () => {
    const map = canvasTexture(key, 1024, 1024, W, H, (c) => {
      const n = 10, w = W / n, h = H / rows, r = (i: number): number => { const q = Math.sin(i * 127.1 + 3.7) * 43758.5; return q - Math.floor(q); };
      for (let j = 0; j < rows; j++) for (let i = -1; i <= n; i++) {
        // the courses are laid like bricks, no two sheets have dulled the same way
        const x = (i + (j % 2) * 0.5) * w, y = j * h, a = 172 + r(((i + n) % n) * 3 + j * 17) * 26;
        c.fillStyle = `rgb(${a},${a + 3},${a + 4})`; c.fillRect(x, y, w + 0.01, h + 0.01);
        c.fillStyle = 'rgba(40,42,44,0.45)'; c.fillRect(x, y, 0.02, h); c.fillRect(x, y, w, 0.018);
        c.fillStyle = 'rgba(52,48,44,0.6)'; for (let q = 0; q < 8; q++) { c.fillRect(x + 0.05, y + (q + 0.4) * h / 8, 0.022, 0.022); c.fillRect(x + (q + 0.4) * w / 8, y + 0.045, 0.022, 0.022); }
      }
      for (let i = 0; i < 70; i++) {
        const x = r(i + 40) * W, y = Math.floor(r(i + 140) * rows) * (H / rows), l = 0.3 + r(i + 240) * 1.7, g = c.createLinearGradient(0, y, 0, y + l);
        g.addColorStop(0, i % 3 ? 'rgba(66,62,58,0.3)' : 'rgba(128,72,34,0.55)'); g.addColorStop(1, 'rgba(90,70,50,0)');
        c.fillStyle = g; c.fillRect(x, y, 0.03 + r(i + 340) * 0.1, l);
      }
      const foot = c.createLinearGradient(0, H, 0, H - 1.1); foot.addColorStop(0, 'rgba(88,72,50,0.6)'); foot.addColorStop(1, 'rgba(88,72,50,0)');
      c.fillStyle = foot; c.fillRect(0, H - 1.1, W, 1.1);
    }, { repeat: true });
    const waves = normalTexture('bin waves', 64, (_x, y) => Math.sin(y * Math.PI * 8), 0.022).clone();
    waves.repeat.set(1, H / 0.42);
    return new THREE.MeshStandardMaterial({ map, normalMap: waves, roughness: 0.5, metalness: 0.55 });
  });
  const zinc = steel(k.ctx), pad = coat(k.ctx, '#a7a39a', { rough: 0.95 }), red = coat(k.ctx, '#a3352a', { rough: 0.55 }), tyre = coat(k.ctx, '#1c1c1d', { rough: 0.9 });
  // steep enough to pass over the eave, the spout ends above a hatch in the roof
  const to: Vec3 = [R * 0.8, H + 1.3, 0], from: Vec3 = [to[0] + (H + 0.55) / 1.3, 0.75, 0], hub = lerp(from[0], to[0], 0.5), on = (t: number): Vec3 => [lerp(from[0], to[0], t), lerp(from[1], to[1], t), 0];
  k.lods(() => {
    k.lathe(pad, [[0, -0.5], [R + 0.5, -0.5], [R + 0.5, 0.16], [R + 0.44, 0.2], [0, 0.2]], 40);
    k.lathe(sheet, [[R, 0.2], [R, H]], 56, { uv: H - 0.2 });
    k.lathe(zinc, [[R + 0.02, H - 0.08], [R + 0.16, H - 0.07], [R + 0.16, H - 0.03], [0.42, H + rise], [0.42, H + rise + 0.28], [0.5, H + rise + 0.3], [0, H + rise + 0.5]], 56);
    const ribs = k.detail < 2 ? 20 : 10;
    for (let i = 0; i < ribs; i++) {
      const a = (i / ribs) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a);
      k.rod(zinc, [c * (R + 0.14), H - 0.02, d * (R + 0.14)], [c * 0.42, H + rise + 0.01, d * 0.42], 0.03, 5, { caps: false });
      if (k.detail < 2) k.box(zinc, [0.07, H - 0.3, 0.05], [c * (R + 0.02), H / 2 + 0.1, d * (R + 0.02)], 0.004, [0, (-a * 180) / Math.PI, 0]);
    }
    // ladder and door face north
    for (const x of [-0.2, 0.2]) k.rod(zinc, [x, 0.4, -R - 0.17], [x, H + 0.6, -R - 0.17], 0.02, 6);
    if (k.detail < 2) for (let i = 0; i < H / 0.32; i++) k.rod(zinc, [-0.2, 0.55 + i * 0.32, -R - 0.17], [0.2, 0.55 + i * 0.32, -R - 0.17], 0.012, 5, { caps: false });
    k.at([-R * Math.sin(0.55), 1.25, -R * Math.cos(0.55)], [0, 31.5, 0], () => { k.box(zinc, [0.95, 1.7, 0.1], [0, 0, -0.01], 0.02); k.box(red, [0.8, 0.72, 0.05], [0, 0.4, -0.08], 0.02); k.box(red, [0.8, 0.72, 0.05], [0, -0.4, -0.08], 0.02); });
    // auger: tube, hopper, motor, a pair of wheels on a scissor frame
    k.rod(red, on(0), on(1), 0.12, 14);
    k.rod(zinc, on(0.995), [to[0], H + rise * 0.24, 0], 0.13, 12);
    k.box(red, [0.9, 0.42, 1.1], [from[0] + 0.1, 0.45, 0], 0.04);
    k.box(coat(k.ctx, '#2c3a45', { rough: 0.5 }), [0.5, 0.32, 0.32], [on(0.1)[0], on(0.1)[1] + 0.32, 0], 0.03);
    for (const s of [-1, 1]) {
      k.rod(red, [hub, 0.38, s * 1.05], on(0.68), 0.04, 8); k.rod(red, [hub, 0.38, s * 1.05], on(0.22), 0.04, 8);
      k.at([hub, 0.38, s * 1.15], null, () => { k.torus(tyre, 0.29, 0.09, 26, 10); k.rod(zinc, [0, 0, -0.05], [0, 0, 0.05], 0.2, 16); });
    }
    k.rod(red, [hub, 0.38, -1.1], [hub, 0.38, 1.1], 0.045, 8);
  }, 30, 110);
  const wall = new THREE.CylinderGeometry(R, R, H, 24), roof = new THREE.CylinderGeometry(0.42, R + 0.16, rise, 24);
  k.colliders.push({ shape: 'mesh', geometry: wall.translate(0, H / 2, 0), material: 'metal' }, { shape: 'mesh', geometry: roof.translate(0, H + rise / 2, 0), material: 'metal' });
  k.colliders.push({ shape: 'cylinder', pos: [0, H + rise + 0.2, 0], r: 0.45, h: 0.5, material: 'metal' }, { shape: 'cylinder', pos: [0, -0.15, 0], r: R + 0.5, h: 0.7, material: 'concrete' });
  k.solidRod('metal', on(0), on(1), 0.13);
  k.solidBox('metal', [0.9, 0.62, 1.1], [from[0] + 0.1, 0.35, 0]);
  k.solidBox('metal', [0.45, H, 0.06], [0, H / 2 + 0.4, -R - 0.17]);
  for (const s of [-1, 1]) { k.solidRod('metal', [hub, 0.38, s * 1.05], on(0.68), 0.045); k.solidRod('metal', [hub, 0.38, s * 1.05], on(0.22), 0.045); k.solidBox('rubber', [0.76, 0.76, 0.2], [hub, 0.38, s * 1.15]); }
}

const build = (draw: (k: Kit) => void) => (ctx: PrefabContext) => { const k = new Kit(ctx); draw(k); return k.finish(); };

const DEFS: PrefabDef[] = [
  {
    id: 'hot_air_balloon', name: { en: 'Hot air balloon', tr: 'Sıcak hava balonu' }, category: 'race', tags: ['balloon', 'landmark', 'large'],
    params: [num('radius', 'Radius', 'Yarıçap', 8, 5, 12, 0.5), num('height', 'Basket height', 'Sepet yüksekliği', 9, 3, 30, 0.5)],
    build: (ctx, p) => build((k) => balloon(k, N(p, 'radius'), N(p, 'height'), 'AIRMODE'))(ctx),
  },
  {
    id: 'dive_table', name: { en: 'Dive table', tr: 'Dalış masası' }, category: 'gate', tags: ['gate', 'race', 'dive', 'truss'],
    params: [num('size', 'Opening', 'Açıklık', 2.6, 1.5, 5), num('height', 'Height', 'Yükseklik', 7, 3, 14), color('color', 'Colour', 'Renk', '#12459c'), color('accent', 'Accent', 'Vurgu', '#f2f1ec'), sponsor('nordprop')],
    build: (ctx, p) => build((k) => diveTable(k, N(p, 'size'), N(p, 'height'), S(p, 'color'), S(p, 'accent'), S(p, 'sponsor')))(ctx),
  },
  {
    id: 'bunting', name: { en: 'Bunting', tr: 'Flama dizisi' }, category: 'race', tags: ['flag', 'decoration'],
    params: [num('length', 'Length', 'Uzunluk', 10, 3, 30), num('height', 'Height', 'Yükseklik', 3.4, 1.5, 8)],
    build: (ctx, p) => build((k) => bunting(k, N(p, 'length'), N(p, 'height')))(ctx),
  },
  {
    id: 'grain_bin', name: { en: 'Grain bin with auger', tr: 'Helezonlu tahıl silosu' }, category: 'industrial', tags: ['farm', 'tower'],
    params: [num('radius', 'Radius', 'Yarıçap', 2.6, 1.8, 5, 0.1), num('height', 'Height', 'Yükseklik', 9, 4, 14, 0.5)],
    build: (ctx, p) => build((k) => grainBin(k, N(p, 'radius'), N(p, 'height')))(ctx),
  },
  { id: 'scarecrow', name: { en: 'Scarecrow', tr: 'Korkuluk' }, category: 'prop', tags: ['farm', 'field'], params: [], build: build(scarecrow) },
];
registerPrefabs(DEFS);
