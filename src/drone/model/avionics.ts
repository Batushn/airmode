// Boards, camera, video link, antennas, receiver and accessories.
import * as THREE from 'three';
import type { ExtraSpec } from '../parts/index';
import { actionCamFaces, chip, hash, pcb, plaque, rng } from './atlas';
import type { Build } from './ctx';
import { type Geo, PAT, surf, type UvRect, type V3 } from './geo';
import { circle, cut, cutSoft, polygon, rbox, union } from './sdf';
import { glowU, perArm } from './power';

const PRINT = surf('#ffffff', 0.34, 0, PAT.atlas, 0.4);
const INK = surf('#ffffff', 0.55, 0, PAT.atlas);

/** Bare board: printed top and bottom, mounting holes with grommets, cut corners. */
function board(b: Build, g: Geo, key: string, w: number, l: number, t: number, hole: number, topUv: UvRect, mask: string): void {
  const { q } = b;
  if (q === 2) { g.s = surf(mask, 0.4); g.box(w, t, l); return; }
  const c = hole > 0 ? hole / 2 : 0, ear = 2.9;
  // Whoop and stack boards have notched edges between the mounting ears.
  const f = cutSoft(0.6, union(2, rbox(0, 0, w / 2 - 1.6, l / 2, 1.2), rbox(0, 0, w / 2, l / 2 - 1.6, 1.2), ...(c ? [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => circle(x * c, z * c, ear)) : [])), ...(c ? [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => circle(x * c, z * c, 1.9)) : []));
  const sh = b.shape(`pcb-${key}`, f, [-w / 2 - 4, -l / 2 - 4, w / 2 + 4, l / 2 + 4]);
  g.s = surf('#8a7a4a', 0.6);
  g.plate(sh, -t / 2, t / 2, 0, surf('#7d7348', 0.7));
  // Artwork on both faces, a hair above the laminate
  g.s = PRINT;
  for (const s of [1, -1]) g.put([0, 0, 0], [s > 0 ? 0 : 180, 0, 0], () => {
    const uv = topUv, base: number[] = [];
    for (const lp of sh.loops) for (let i = 0; i < lp.n; i++) { const x = lp.pts[i * 2], z = lp.pts[i * 2 + 1] * s; base.push(g.vert(x, t / 2 + 0.02, z, 0, 1, 0, uv[0] + (uv[2] - uv[0]) * Math.min(1, Math.max(0, x / w + 0.5)), uv[1] + (uv[3] - uv[1]) * Math.min(1, Math.max(0, 0.5 - z / l)))); }
    for (let i = 0; i < sh.tris.length; i += 3) if (s > 0) g.tri(base[sh.tris[i]], base[sh.tris[i + 1]], base[sh.tris[i + 2]]); else g.tri(base[sh.tris[i]], base[sh.tris[i + 2]], base[sh.tris[i + 1]]);
  });
  if (c) { g.s = b.pal.rubber; for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.at([x * c, 0, z * c], () => { g.lathe([[1.55, -2.4], [2.6, -2.2], [2.6, -t / 2 - 0.15], [1.9, -t / 2], [1.9, t / 2], [2.6, t / 2 + 0.15], [2.6, 2.2], [1.55, 2.4], [1.55, -2.4]], b.n(18, 7)); }); }
}
/** Packages: chips with laser marks, passives, connectors. */
function ic(b: Build, g: Geo, x: number, y: number, z: number, w: number, l: number, h: number, name: string, code: string, turn: 0 | 1 = 0): void {
  g.s = surf('#141517', 0.52);
  const uv = b.q === 0 ? chip(b.atlas, name, code) : undefined;
  g.at([x, y + h / 2, z], () => g.box(w, h, l, b.q === 0 ? 0.15 : 0, uv ? { top: { uv, s: INK, turn } } : undefined));
  if (b.q === 0) { g.s = b.pal.tin; g.at([x, y + 0.12, z], () => { g.box(w + 0.7, 0.16, l * 0.88); g.box(w * 0.88, 0.16, l + 0.7); }); }
}
function passives(b: Build, g: Geo, y: number, half: number, n: number, seed: number, keep: (x: number, z: number) => boolean): void {
  if (b.q > 0) return;
  const r = rng(seed), kinds = [surf('#a58a63', 0.5), surf('#1b1b1d', 0.45), surf('#c9b38a', 0.5), surf('#5b4a3a', 0.5)];
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * 2 * half, z = (r() - 0.5) * 2 * half; if (!keep(x, z)) continue;
    const big = r() > 0.85, w = big ? 1.6 : 1, l = big ? 0.85 : 0.5, h = big ? 0.8 : 0.45, t = r() > 0.5 ? 90 : 0;
    g.put([x, y + h / 2, z], [0, t, 0], () => { g.s = kinds[Math.floor(r() * 4)]; g.box(w * 0.6, h, l); g.s = b.pal.tin; for (const s of [-1, 1]) g.at([s * w * 0.4, 0, 0], () => g.box(w * 0.22, h * 1.04, l * 1.02)); });
  }
}
function jst(b: Build, g: Geo, x: number, y: number, z: number, pins: number, yaw: number, wires = 0): void {
  const w = pins + 1.4;
  g.put([x, y, z], [0, yaw, 0], () => {
    g.s = surf('#e8e2d2', 0.42, 0, PAT.grain); g.at([0, 1.4, 0], () => g.box(w, 2.8, 3.8, 0.3));
    if (b.q === 0 && wires) for (let i = 0; i < wires; i++) { const c = ['#c4161c', '#111113', '#e0b61a', '#2f9a4a', '#e6e6e6', '#2a7de0'][i % 6], u = (i - (wires - 1) / 2) * 1; g.s = surf(c, 0.5); g.tube([[u, 1.4, 1.6], [u, 1.8, 4], [u * 0.8, 2.6 + (i % 2) * 0.4, 7.5]], 0.4, 6, 8); }
  });
}

export function buildStack(b: Build): void {
  const { l, q, pal, atlas } = b, B = l.board, H = B.half, size = H * 2, t = 1.2;
  const e = b.group('esc', 'esc', [0, 20, 0]), f = b.group('fc', 'fc', [0, 40, 0]);
  const screwS = l.board.stack / 2, whoop = l.frame.design.build === 'whoop';
  if (!whoop) {
    // Long stack screws with nylon nuts
    const y0 = l.bellyY, y1 = B.fcY + 4;
    for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) e.at([x * screwS, 0, z * screwS], () => { e.s = pal.steel; e.lathe([[1.15, Math.max(y0, -1)], [1.15, y1], [0, y1]], b.n(10, 5, 3)); if (q < 2) { e.s = surf('#0f0f11', 0.5); e.hex(2.4, 2.2, B.fcY + 2.4); } });
  }
  const mosfets = (g: Geo, y: number, dir: 1 | -1, per: number, s: number) => {
    // Six power stages per motor along both long edges
    for (const sx of [-1, 1]) for (let m = 0; m < 2; m++) for (let i = 0; i < per; i++) for (let k = 0; k < 2; k++) {
      const w = 3.1, z = (m ? 1 : -1) * s * 0.52 + (i - (per - 1) / 2) * 3.5, x = sx * (s - 4.6 - k * 3.7);
      g.put([x, y + dir * 0.45, z], [0, 0, 0], () => { g.s = surf('#1a1b1e', 0.5); g.box(w, 0.9, w, q === 0 ? 0.12 : 0); if (q === 0) { g.s = pal.tin; g.at([0, -dir * 0.35, 0], () => g.box(w + 0.5, 0.18, w * 0.8)); } });
    }
  };
  if (B.aio) {
    const uv = pcb(atlas, { key: l.fc.id, mask: l.fc.design.pcb, title: l.fc.name.toUpperCase(), sub: `${l.esc.i_max_a}A AIO`, pads: 'dense' }, size, size);
    f.at([0, B.fcY, 0], () => {
      board(b, f, `aio${size}`, size, size, 1, l.board.stack, uv, l.fc.design.pcb);
      if (q === 2) return;
      ic(b, f, 0, 0.5, -1, 7, 7, 0.9, 'STM32G4', '73CEU6'); ic(b, f, -6.4, 0.5, 4.6, 2.6, 3.1, 0.8, 'IMU', '426');
      if (q === 0) { ic(b, f, 6.4, 0.5, 3.4, 3.4, 3.4, 0.7, 'OSD', '7456'); ic(b, f, 6, 0.5, -6.4, 4, 3, 0.8, 'FLASH', '16M'); }
      passives(b, f, 0.5, H * 0.72, 70, hash(l.fc.id), (x, z) => Math.abs(x) + Math.abs(z) > 6.5);
      f.s = surf('#ff2a2a', 0.3, 0, PAT.glow); const v = f.nv; f.at([-9, 0.9, -4], () => f.box(1, 0.5, 0.6)); f.setUv(v, -1, 0);
      usb(b, f, 0, 0.5, -H + 2.6, 0);
    });
    e.at([0, B.escY - 0.5, 0], () => { if (q < 2) mosfets(e, -0.1, -1, l.esc.design.per_side > 1 ? 2 : 1, H * 0.98); if (q === 0) { e.s = surf('#6b5a42', 0.5); for (const k of [-1, 1]) e.at([k * 3, -1, H * 0.5], () => e.box(2.4, 1.6, 3.2, 0.2)); } });
    return;
  }
  const eu = pcb(atlas, { key: l.esc.id, mask: l.esc.design.pcb, title: l.esc.name.toUpperCase(), sub: `${l.esc.cells[0]}-${l.esc.cells[1]}S  4IN1 ESC`, pads: 'esc' }, size + 2, size + 5);
  const sz = size + 2, lz = size + 5;
  e.at([0, B.escY, 0], () => {
    board(b, e, `esc${size}`, sz, lz, 1.6, l.esc.stack_mm, eu, l.esc.design.pcb);
    if (q === 2) return;
    mosfets(e, 0.8, 1, Math.min(4, l.esc.design.per_side), H); mosfets(e, -0.8, -1, Math.min(4, l.esc.design.per_side), H);
    for (const z of [-1, 1]) ic(b, e, 0, 0.8, z * H * 0.42, 4, 4, 0.8, 'ESC MCU', 'G071');
    passives(b, e, 0.8, H * 0.85, 80, hash(l.esc.id), (x) => Math.abs(x) < H * 0.42);
    jst(b, e, 0, 0.8, -H + 0.6, 8, 180, q === 0 ? 8 : 0);
    e.s = pal.tin; if (q === 0) for (const k of [-1, 1]) e.at([k * 3.6, 0.6, lz / 2 - 2.4], () => e.sphere(2.5, 12, 0, Math.PI / 2));
    if (l.esc.design.sink) {
      e.s = surf('#2a2c31', 0.36, 1, PAT.brushed);
      e.at([0, -2.7, 0], () => e.box(sz * 0.94, 1.8, size * 0.7, 0.3));
      if (q === 0) for (let i = 0; i < 9; i++) e.at([(i - 4) * sz * 0.1, -4.2, 0], () => e.box(1, 1.6, size * 0.7, 0.2));
    }
  });
  const fu = pcb(atlas, { key: l.fc.id, mask: l.fc.design.pcb, title: l.fc.name.toUpperCase(), sub: l.fc.gyro, pads: 'fc' }, size, size);
  f.at([0, B.fcY, 0], () => {
    board(b, f, `fc${size}`, size, size, 1.2, l.fc.stack_mm, fu, l.fc.design.pcb);
    if (q === 2) return;
    ic(b, f, -1.5, 0.6, 1, 10, 10, 1.2, l.fc.name.includes('H7') ? 'STM32H7' : l.fc.name.includes('F4') ? 'STM32F4' : 'STM32F7', '43VIT6');
    ic(b, f, 9, 0.6, -5.5, 3, 3, 0.8, 'IMU', l.fc.gyro.slice(-3)); ic(b, f, 8.6, 0.6, 5, 5, 6.2, 1.4, 'FLASH', '128Mb');
    if (l.fc.design.shield) { f.s = pal.tin; f.at([9, 1.6, -5.5], () => f.box(6.4, 1.8, 6.4, 0.3)); }
    if (q === 0) { f.s = surf('#c9cdd2', 0.3, 1); f.at([-9, 1.5, -7], () => f.box(4.4, 1.7, 3.2, 0.3)); ic(b, f, -9.4, 0.6, 8, 4, 4, 0.8, 'BARO', '280'); }
    passives(b, f, 0.6, H * 0.8, 110, hash(l.fc.id) + 3, (x, z) => Math.abs(x + 1.5) > 6.4 || Math.abs(z - 1) > 6.4);
    jst(b, f, 0, 0.6, H - 2.4, 6, 0, q === 0 ? 6 : 0); jst(b, f, -H * 0.45, 0.6, -H + 2.4, 4, 180, q === 0 ? 4 : 0);
    usb(b, f, l.fc.design.usb === 'side' ? H - 2.8 : 0, 0.6, l.fc.design.usb === 'side' ? 0 : -H + 2.8, l.fc.design.usb === 'side' ? -90 : 0);
    f.s = surf('#3aa0ff', 0.3, 0, PAT.glow); let v = f.nv; f.at([4, 1, -9.5], () => f.box(1, 0.5, 0.6)); f.setUv(v, -1, 0);
    f.s = surf('#ff2a2a', 0.3, 0, PAT.glow); v = f.nv; f.at([6, 1, -9.5], () => f.box(1, 0.5, 0.6)); f.setUv(v, -1, 0);
  });
}
function usb(b: Build, g: Geo, x: number, y: number, z: number, yaw: number): void {
  g.put([x, y + 1.6, z], [0, yaw, 0], () => {
    g.s = b.pal.tin;
    if (b.q > 0) { g.box(8.9, 3.2, 6.5, 0.8); return; }
    const sh = b.shape('usb', cut(rbox(0, 0, 4.5, 1.6, 1.5), rbox(0, 0, 4.1, 1.2, 1.15)), [-6, -3, 6, 3]);
    g.put([0, 0, 0], [90, 0, 0], () => g.plate(sh, -3.4, 3.4, 0.1));
    g.s = surf('#101012', 0.5); g.box(6.6, 0.7, 5.6); g.at([0, 0, 2.6], () => g.box(8.2, 2.4, 0.6));
  });
}

export function buildCapacitor(b: Build): void {
  const { l, q } = b; if (!l.cap || q === 2) return;
  const { pos, d, l: len } = l.cap, e = b.group('lead', 'esc', [0, 6, 26]);
  e.put([pos[0] - len / 2, pos[1], pos[2]], [0, 0, -90], () => {
    const r = d / 2;
    e.s = surf('#152238', 0.34, 0, PAT.plain, 0.5);
    e.lathe([[r - 1, 0], [r, 0.8], [r, 1.6], [r - 0.45, 2.3], [r, 3], [r, len - 0.7], [r - 0.6, len]], b.n(32, 12));
    e.s = surf([0.7, 0.71, 0.73], 0.3, 1, PAT.brushed); e.lathe([[r - 0.6, len], [0, len - 0.2]], b.n(32, 12));
    if (q === 0) { e.s = surf('#c9b85a', 0.4); e.lathe([[r + 0.03, 3.4], [r + 0.03, len - 1]], 4, -0.4, 0.4); }
  });
}

export function buildCamera(b: Build): void {
  const { l, q, pal, atlas } = b, C = l.camera, d = C.design, s = C.size_mm, g = b.group('camera', 'camera', [0, 4, -52]), [cx, cy, cz] = l.camera_.pos;
  g.put([cx, cy, cz], [l.camera_.tilt, 0, 0], () => {
    const body = surf(d.body, 0.42, d.body === '#15161a' ? 0 : 0.6, PAT.grain, 0.1), depth = s * (C.feed === 'analog' ? 0.62 : 0.82), n = b.n(56, 20, 8), br = d.barrel_mm / 2;
    if (d.bare) {
      const uv = pcb(atlas, { key: C.id, mask: '#0f2a18', title: 'NANO', sub: 'CMOS', pads: 'rf' }, s * 0.8, s * 0.8);
      g.put([0, 0, 1.5], [-90, 0, 0], () => { if (q < 2) board(b, g, `cam${s}`, s * 0.8, s * 0.8, 1, 0, uv, '#0f2a18'); });
      g.s = surf('#101114', 0.5, 0, PAT.grain); g.at([0, 0, -1.6], () => g.box(s * 0.56, s * 0.56, 4.4, 0.4));
    } else {
      g.s = body;
      g.box(s * 0.99, s * 0.99, depth, s * 0.06);
      if (q < 2) {
        // Split line, rear cover and the brand on top
        g.s = surf('#0b0b0d', 0.7); g.at([0, 0, depth * 0.14], () => g.box(s, s, 0.35));
        g.s = surf('#101114', 0.5, 0, PAT.grain); g.at([0, 0, depth / 2 + 0.8], () => g.box(s * 0.86, s * 0.86, 1.8, 0.6));
        if (q === 0) { g.s = INK; const uv = plaque(atlas, C.id, 14, 5, { base: d.body, ink: '#c9ccd1', big: C.brand.toUpperCase() }); g.at([0, 0, -depth * 0.12], () => g.label(s * 0.7, s * 0.25, s * 0.495 + 0.03, uv)); for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.put([x * s * 0.42, y * s * 0.42, -depth / 2], [-90, 0, 0], () => { g.s = pal.blackSteel; g.lathe([[0.9, 0], [0.8, 0.35], [0.4, 0.4], [0.35, 0.1], [0, 0.1]], 10); }); }
        for (const k of [-1, 1]) { g.s = pal.steel; g.put([k * s * 0.5, 0, 0], [0, 0, -90 * k], () => g.cyl(1.6, 1, b.n(14, 6), 0.2)); }
      }
    }
    // Barrel looks along -Z. Lathe axis is Y, so tip it forward.
    const z0 = d.bare ? -3.6 : -depth / 2, len = s * (d.bare ? 0.42 : 0.44);
    g.put([0, 0, z0], [-90, 0, 0], () => {
      g.s = surf(d.ring, 0.34, 0.9, PAT.turned);
      if (q === 2) { g.cyl(br, len, n); return; }
      g.lathe([[br * 1.12, 0], [br * 1.12, len * 0.16], [br * 0.98, len * 0.2], [br * 0.98, len * 0.34]], n);
      // Focus ring with real knurling, then the front rim
      g.s = surf(d.ring === '#2a2c31' ? '#17181b' : d.ring, 0.42, 0.7);
      if (q === 0) { const k = 44, y0 = len * 0.34, y1 = len * 0.72; for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI * 2, w = (Math.PI / k) * 1.15; g.lathe([[br * 0.99, y0], [br * 1.05, y0 + 0.25], [br * 1.05, y1 - 0.25], [br * 0.99, y1]], 1, a - w * 0.5, a + w * 0.5); } }
      g.lathe([[br * 0.99, len * 0.34], [br * 0.99, len * 0.76], [br, len * 0.8], [br, len - 0.4], [br * 0.95, len], [br * 0.84, len]], n);
      // Stepped funnel down to the inner element
      g.s = surf('#060607', 0.55);
      g.lathe([[br * 0.84, len], [br * 0.8, len * 0.86], [br * 0.68, len * 0.84], [br * 0.66, len * 0.68], [br * 0.5, len * 0.66], [br * 0.48, len * 0.5]], n);
      const coat = new THREE.Color(d.coat);
      const el = (r: number, y: number, bulge: number, k: number) => { g.s = surf([coat.r * k + 0.01, coat.g * k + 0.01, coat.b * k + 0.012], 0.03, 1); const m = b.n(8, 4); const pr: [number, number][] = []; for (let i = 0; i <= m; i++) { const t = i / m; pr.push([r * Math.cos(t * Math.PI / 2), y + bulge * Math.sin(t * Math.PI / 2)]); } g.lathe(pr, n); };
      el(br * 0.48, len * 0.5, br * 0.12, 0.22); if (q === 0) { el(br * 0.2, len * 0.5 + br * 0.115, br * 0.02, 0.5); }
      if (q > 0) el(br * 0.82, len * 0.84, br * 0.2, 0.12);
    });
    if (q === 0) {
      // Front element: transparent, coated, lives in its own mesh
      const L = b.lens; L.m.copy(g.m);
      L.put([0, 0, z0], [-90, 0, 0], () => { const pr: [number, number][] = [], R = br * 0.83; for (let i = 0; i <= 10; i++) { const t = i / 10; pr.push([R * Math.cos(t * Math.PI / 2), len * 0.86 + br * 0.2 * Math.sin(t * Math.PI / 2)]); } L.lathe(pr, 56); });
      L.m.identity();
    }
  });
  if (q === 0 && !d.bare && l.vtx_) {
    // Ribbon or coax to the transmitter
    const [vx, vy, vz] = l.vtx_.pos, w = l.vtx.size_mm[2];
    g.s = surf('#1a1a1d', 0.6);
    g.tube([[2, cy, cz + s * 0.45], [4, cy - 1, cz + s * 0.45 + 4], [l.width * 0.30, l.board.fcY + 4.5, -l.board.half], [l.width * 0.33, l.board.fcY + 4, l.board.half * 0.6], [vx + 3, vy, vz - w / 2]], 1.1, 8, 28);
  }
}

export function buildVtx(b: Build): void {
  const { l, q, pal, atlas } = b, V = l.vtx, d = V.design;
  if (!l.vtx_) return;
  const g = b.group('vtx', 'vtx', [0, l.vtx_.inStack ? 54 : 12, l.vtx_.inStack ? 0 : 46]), [w, h, len] = V.size_mm;
  g.at(l.vtx_.pos, () => {
    const metal = surf(d.body, 0.36, 0.9, PAT.brushed);
    if (q === 2) { g.s = metal; g.box(w, h, len); return; }
    if (d.form === 'board' || d.form === 'shielded') {
      const uv = pcb(atlas, { key: V.id, mask: '#0d1016', title: V.name.toUpperCase(), sub: `${V.power_mw} mW`, pads: 'rf' }, w, len);
      g.at([0, -h / 2 + 0.6, 0], () => { board(b, g, V.id, w, len, 1, 0, uv, '#0d1016'); });
      if (d.form === 'shielded') { g.s = d.body === '#2b2e34' ? pal.tin : metal; g.at([0, 0.4, -len * 0.08], () => g.box(w * 0.78, h - 1.6, len * 0.66, 0.4)); if (q === 0) { g.s = INK; const lab = plaque(atlas, `${V.id}-l`, 16, 10, { base: '#d9dade', ink: '#17181b', big: V.brand.toUpperCase(), small: V.name, border: true }); g.at([0, 0, -len * 0.08], () => g.label(w * 0.58, len * 0.40, h / 2 - 0.36, lab)); } }
      else { ic(b, g, 0, -h / 2 + 1.1, -2, w * 0.4, w * 0.4, 0.9, 'RF', '5.8'); passives(b, g, -h / 2 + 1.1, w * 0.42, 26, hash(V.id), (x, z) => Math.abs(x) > w * 0.24 || Math.abs(z + 2) > w * 0.24); }
    } else {
      // Milled shell, fins for the hot ones
      const fin = d.form === 'finned', bh = fin ? h * 0.58 : h;
      g.s = metal; g.at([0, -(h - bh) / 2, 0], () => g.box(w, bh, len, 0.9));
      if (fin) { const n = Math.floor(w / 3.2); for (let i = 0; i < n; i++) g.at([(i - (n - 1) / 2) * 3.2, h / 2 - (h - bh) / 2 - 0.3, 0], () => g.box(1.1, h - bh + 0.6, len * 0.94, 0.25)); }
      else if (q === 0) { for (let i = 0; i < 7; i++) { g.s = surf('#0c0d0f', 0.6); g.at([(i - 3) * w * 0.12, h / 2 - 0.05, -len * 0.26], () => g.box(w * 0.06, 0.3, len * 0.3, 0.1)); } }
      if (q === 0) {
        g.s = INK; const lab = plaque(atlas, `${V.id}-l`, 24, 8, { base: d.body, ink: '#d9dce1', big: V.brand.toUpperCase(), small: V.name });
        if (!fin) g.at([0, 0, len * 0.22], () => g.label(w * 0.72, len * 0.26, h / 2 + 0.03, lab));
        for (const s of [-1, 1]) g.put([s * (w / 2 + 0.03), -(h - bh) / 2, 0], [0, s * 90, 0], () => g.put([0, 0, 0], [90, 0, 0], () => g.label(len * 0.55, bh * 0.55, 0, lab)));
        for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.at([x * (w / 2 - 2.4), h / 2 - (fin ? h - bh : 0), z * (len / 2 - 2.4)], () => { g.s = pal.blackSteel; g.lathe([[1.5, 0], [1.4, 0.5], [0.8, 0.7], [0.7, 0.2], [0, 0.2]], 12); });
        g.s = surf('#27d36b', 0.3, 0, PAT.glow); const v = g.nv; g.at([w * 0.3, -(h - bh) / 2 + bh * 0.1, len / 2], () => g.box(1.2, 0.9, 0.4)); g.setUv(v, -1, 0);
      }
    }
    if (q === 0 && !l.vtx_!.inStack) for (let i = 0; i < Math.min(2, l.antennas.length); i++) { g.s = pal.gold; g.put([(i ? 1 : -1) * (l.antennas.length > 1 ? 6 : 0), -h * 0.05, len / 2], [90, 0, 0], () => g.cyl(1.4, 1.8, 12, 0.2)); }
  });
}

export function buildAntennas(b: Build): void {
  const { l, q, pal, atlas } = b, A = l.antenna.design, g = b.group('antenna', 'antenna', [0, 34, 60]), whoop = l.frame.design.build === 'whoop';
  const seg = b.n(28, 10, 5);
  l.antennas.forEach((a, i) => {
    const base = new THREE.Vector3(...a.base), dir = new THREE.Vector3(...a.dir);
    const m = new THREE.Matrix4().compose(base, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), new THREE.Vector3(1, 1, 1));
    const L = A.length_mm, r = A.cap_mm / 2;
    g.at(m, () => {
      const stem = (len: number, rad: number) => { g.s = pal.heat; g.lathe([[rad, -6], [rad, len]], b.n(14, 6, 4)); };
      if (A.form === 'stubby') {
        stem(L * 0.55, 1.6);
        g.s = surf('#141518', 0.36, 0, PAT.grain, 0.15); g.lathe([[2.2, L * 0.46], [3.0, L * 0.5], [r - 0.8, L * 0.60], [r, L * 0.64], [r, L * 0.95], [r - 1.2, L], [0, L]], seg);
        if (q === 0) { const uv = plaque(atlas, `ant-${l.antenna.id}`, 40, 6, { base: '#141518', ink: '#c9ccd1', big: 'TEPE  5.8 RHCP' }), h = Math.min(6, L * 0.2); g.s = INK; g.lathe([[r + 0.02, L * 0.72], [r + 0.02, L * 0.72 + h]], 30, 0, Math.PI * 1.5, (t, y) => [uv[0] + (uv[2] - uv[0]) * (t / (Math.PI * 1.5)), uv[1] + (uv[3] - uv[1]) * Math.min(1, y / h)]); }
      } else if (A.form === 'lollipop') {
        stem(L - r * 1.4, L > 40 ? 1.5 : 0.9);
        g.s = surf(l.config.appearance.tpu_color, 0.3, 0, PAT.grain, 0.3); g.at([0, L - r, 0], () => g.lathe([[1.4, -r * 0.9], [r * 0.8, -r * 0.62], [r, -r * 0.2], [r, r * 0.35], [r * 0.8, r * 0.75], [r * 0.4, r * 0.95], [0, r]], seg));
      } else if (A.form === 'pagoda') {
        g.s = surf([0.72, 0.45, 0.22], 0.35, 1); g.lathe([[1.1, -6], [1.1, L]], b.n(12, 6, 4));
        for (const [y, rr] of [[L * 0.72, r], [L * 0.86, r], [L * 0.94, r * 0.72]]) { g.s = surf('#1c5a2e', 0.4, 0, PAT.plain, 0.4); g.cyl(rr, 0.8, seg, 0, y); g.s = pal.gold; if (q === 0) for (let k = 0; k < 3; k++) g.lathe([[rr * 0.9, y + 0.83], [rr * 0.68, y + 0.83]], 9, k * 2.094, k * 2.094 + 1.6); }
        if (q === 0) { g.s = surf([0.72, 0.45, 0.22], 0.35, 1); for (let k = 0; k < 3; k++) { const t = k * 2.094 + 0.4; g.tube([[Math.sin(t) * r * 0.8, L * 0.73, Math.cos(t) * r * 0.8], [Math.sin(t + 0.5) * r * 0.85, L * 0.80, Math.cos(t + 0.5) * r * 0.85], [Math.sin(t + 1) * r * 0.8, L * 0.86, Math.cos(t + 1) * r * 0.8]], 0.5, 6, 8); } }
      } else if (A.form === 'dipole') {
        stem(L * 0.3, 1.0);
        g.s = surf('#17181b', 0.4, 0, PAT.grain, 0.1); g.lathe([[1.0, L * 0.26], [r, L * 0.3], [r, L - 1.5], [r * 0.55, L], [0, L]], b.n(16, 7, 4));
        if (q === 0) { g.s = pal.tpu; g.ring(r, r + 0.7, 2.5, 16, 0.3, L * 0.32); }
      } else if (A.form === 'cube') {
        g.s = surf('#1d1e22', 0.4, 0, PAT.grain, 0.2); g.at([0, L * 0.5, 0], () => g.box(A.cap_mm, A.cap_mm * 1.2, A.cap_mm, 1.4)); stem(L * 0.3, 1.1);
      } else { g.s = surf('#c98a3a', 0.4, 0.8); g.tube([[0, -2, 0], [0, L * 0.4, 0], [0, L, L * 0.06]], 0.35, b.n(6, 4, 3), 6); g.s = pal.heat; g.lathe([[0.7, 0], [0.7, L * 0.35], [0, L * 0.35]], 8); }
    });
    // Coax back to the transmitter
    if (q < 2 && l.vtx_ && !whoop) {
      const [, vy, vz] = l.vtx_.pos, z1 = l.vtx_.inStack ? l.board.half * 0.5 : vz + l.vtx.size_mm[2] / 2, sx = l.antennas.length > 1 ? (i % 2 ? 6 : -6) : 0;
      const end = base.clone().addScaledVector(dir, -6);
      g.s = surf('#0f0f11', 0.45);
      g.tube([[sx, vy, z1 + 0.6], [sx * 0.9, vy + 0.5, z1 + 5], [end.x * 0.8, (vy + end.y) / 2 - 2, (z1 + end.z) / 2 + 3], [end.x, end.y, end.z]], 0.9, b.n(8, 5), b.n(18, 8));
    }
  });
}

export function buildReceiver(b: Build): void {
  const { l, q, pal, atlas } = b, R = l.receiver.design, g = b.group('receiver', 'receiver', [0, 6, 74]), whoop = l.frame.design.build === 'whoop';
  if (q === 2) return;
  const y = whoop ? l.board.escY + 1 : l.deckY + 3, z = whoop ? l.board.half * 0.6 : l.zBack - 11, x = whoop ? 0 : l.width * 0.26;
  if (R.form !== 'onboard') {
    const w = R.form === 'dual' ? 16 : 11, len = R.form === 'dual' ? 22 : 15;
    const uv = pcb(atlas, { key: l.receiver.id, mask: '#0c1a2c', title: 'ELR', sub: `${l.receiver.rate_hz}`, pads: 'rf' }, w, len);
    g.at([Math.min(x, l.width / 2 - w / 2 - 2), y, z], () => {
      board(b, g, l.receiver.id, w, len, 0.8, 0, uv, '#0c1a2c'); ic(b, g, 0, 0.4, 1, 5, 5, 0.8, 'SX1280', '2G4');
      if (R.form === 'ceramic') { g.s = pal.ceramic; g.at([0, 1, -len / 2 + 2], () => g.box(7, 1.2, 2, 0.2)); }
      g.s = surf('#a9c6ff', 0.16, 0, PAT.plain, 1);
    });
  } else { g.s = pal.ceramic; g.at([l.board.half * 0.5, l.board.fcY + 0.9, l.board.half * 0.5], () => g.box(3.2, 0.9, 1.6, 0.15)); }
  if (R.form === 'tee' || R.form === 'dual') {
    // Dipole across the tail on a printed arm, or two whips in a V
    const L = R.length_mm;
    const el = (p: V3, d: V3) => { const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d).normalize()), new THREE.Vector3(1, 1, 1)); g.at(m, () => { g.s = pal.heat; g.lathe([[1.1, 0], [1.1, L * 0.9], [0.7, L], [0, L]], b.n(10, 5)); }); };
    const yy = l.deckY + 5, zz = l.zBack + 1;
    g.s = surf('#0f0f11', 0.45);
    if (R.form === 'tee') {
      g.tube([[x, y + 0.5, z + 7], [x * 0.6, yy - 1, zz - 2], [0, yy, zz + 5]], 0.55, 6, 14);
      el([0, yy, zz + 6], [1, 0, 0]); el([0, yy, zz + 6], [-1, 0, 0]);
      g.s = surf(l.config.appearance.tpu_color, 0.62, 0, PAT.print); g.at([0, yy, zz + 5.4], () => g.box(9, 4, 4, 0.7));
    } else for (const s of [-1, 1]) { g.s = surf('#0f0f11', 0.45); g.tube([[x, y + 0.5, z + 9], [s * l.width * 0.3, yy, zz - 4], [s * l.width * 0.42, yy + 2, zz + 2]], 0.55, 6, 14); el([s * l.width * 0.42, yy + 2, zz + 2], [s * 0.7, 0.62, 0.35]); }
  }
}

export function buildExtras(b: Build): void {
  const { l, q, pal, atlas } = b;
  for (const { part: e, pos } of l.extras_) {
    const form: ExtraSpec['design']['form'] = e.design.form;
    if (form === 'skid' || form === 'bumper' || form === 'armled' || form === 'guard') { perArm(b, form); continue; }
    const [w, h, len] = e.size_mm, up = /cam/.test(form);
    const g = b.group(e.id, 'extra', up ? [0, 66, -44] : form === 'gps' ? [0, 40, 80] : form === 'ndfilter' ? [0, 6, -84] : [0, 10, 70]);
    const tilt = up ? l.camera_.tilt : 0, n = b.n(48, 18, 8);
    if (form === 'actioncam' || form === 'nakedcam') {
      // Printed cradle first, wedge shaped by the tilt
      g.s = pal.tpu;
      const y0 = l.topPlateTop, wb = Math.min(l.width - 3, w * 0.8);
      const side = b.shape(`wedge${e.id}`, polygon([[-len / 2 - 2, 0], [len / 2 + 5, 0], [len / 2 + 3, -(pos[1] - h / 2 - y0 + 5)], [-len / 2 - 1, -(pos[1] - h / 2 - y0 + 1)]], 1), [-len, -h, len + 6, 4]);
      for (const s of [-1, 1]) g.at(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(s, 0, 0), new THREE.Vector3(0, -1, 0)).setPosition(s * (wb / 2 - 4), y0 + 0.8, pos[2]), () => g.plate(side, 0, 4, q === 2 ? 0 : 0.5, undefined, 0, false));
      g.at([0, y0 + 0.9, pos[2]], () => g.box(wb, 1.8, len + 6, 0.5));
      g.put(pos, [tilt, 0, 0], () => {
        g.s = pal.tpu;
        const t = 2.6;
        g.at([0, -h / 2 + 4, 0], () => { for (const s of [-1, 1]) { g.at([s * (w / 2 + t / 2), 4, 0], () => g.box(t, 20, len * 0.86, 0.8)); } g.at([0, -5, 0], () => g.box(w + t * 2, t, len * 0.86, 0.8)); });
        if (form === 'actioncam') {
          const F = actionCamFaces(atlas), sk = surf('#ffffff', 0.55, 0, PAT.atlas);
          g.s = surf('#25272b', 0.55, 0, PAT.grain);
          g.box(w, h, len, 3.4, { front: { uv: F.front, s: sk }, back: { uv: F.back, s: { ...sk, rough: 0.12 } }, left: { uv: F.side, s: sk }, right: { uv: F.side, s: sk } });
          actionLens(b, g, w * 0.20, h * 0.08, -len / 2, 11.5, 6.5, n);
          g.s = surf('#c3262b', 0.35, 0.4); g.at([w * 0.2, h / 2 - 0.2, 0], () => g.cyl(4.6, 1.2, n, 0.3));
        } else {
          g.s = surf('#2a2c31', 0.45, 0, PAT.grain); g.box(w, h, len, 2.4);
          g.s = surf('#101114', 0.36, 1, PAT.brushed); g.at([-w * 0.24, 0, len / 2], () => g.box(w * 0.42, h * 0.7, 1.4, 0.3)); if (q === 0) for (let i = 0; i < 6; i++) g.at([-w * 0.40 + i * w * 0.064, 0, len / 2 + 1], () => g.box(1, h * 0.7, 1.6, 0.2));
          if (q === 0) { g.s = INK; const uv = plaque(atlas, e.id, 20, 10, { base: '#2a2c31', ink: '#c9ccd1', big: 'ACTIO', small: 'NAKED 4K' }); g.put([-w * 0.24, 0, -len / 2 - 0.03], [-90, 180, 0], () => g.label(w * 0.36, h * 0.3, 0, uv)); }
          actionLens(b, g, w * 0.17, 0, -len / 2, 10.5, 5.5, n);
        }
      });
    } else if (form === 'thumbcam') {
      g.s = pal.tpu; g.at([0, l.topPlateTop + 1.6, pos[2]], () => g.box(w * 0.8, 3.4, len * 0.7, 0.7));
      g.put(pos, [tilt, 0, 0], () => { g.s = surf('#e4e5e7', 0.34, 0, PAT.grain, 0.25); g.box(w, h, len, 8.6); g.s = surf('#17181b', 0.4); g.at([0, 0, -len / 2 + 6], () => g.box(w * 0.98 + 0.4, h * 0.98 + 0.4, 9, 8.4)); actionLens(b, g, 0, 0, -len / 2 + 1.4, 9.4, 4, n); g.s = pal.tpu; g.at([0, 0, 6], () => g.box(w + 2.6, h + 2.6, 13, 6)); });
    } else if (form === 'gps') {
      g.s = pal.tpu; g.put([pos[0], pos[1] - 1, pos[2]], [-12, 0, 0], () => { g.box(w + 4, h - 1, len + 4, 1.2); g.at([0, -4, -len * 0.62], () => g.box(10, 5, 9, 1)); });
      g.put([pos[0], pos[1] + h / 2 - 0.8, pos[2]], [-12, 0, 0], () => { g.s = surf('#17202c', 0.45); g.box(w, 2, len, 0.2); g.s = surf('#bfa77e', 0.62); g.at([0, 2.4, 0], () => g.box(w - 1.6, 3.4, len - 1.6, 0.35)); g.s = surf([0.8, 0.8, 0.78], 0.24, 1); g.at([0, 4.2, 0], () => g.box(w - 4.6, 0.24, len - 4.6)); g.s = pal.tin; g.at([1.4, 4.3, 1], () => g.cyl(1.1, 0.7, 12, 0.2)); });
    } else if (form === 'ledbar') {
      g.s = surf('#101114', 0.45); g.at(pos, () => { g.box(w, h, 1.2, 0.2); for (let i = 0; i < 8; i++) { g.s = surf('#f2f2ee', 0.35); g.at([(i - 3.5) * w / 8, 0, 1.1], () => g.box(3.6, 3.6, 1, 0.15)); g.s = surf('#ffffff', 0.3, 0, PAT.glow); const v = g.nv; g.at([(i - 3.5) * w / 8, 0, 1.7], () => g.box(2.7, 2.7, 0.35)); glowU(g, v, i / 8); } });
    } else if (form === 'buzzer' || form === 'finder') {
      g.at(pos, () => {
        g.s = form === 'buzzer' ? surf('#15181d', 0.45) : surf('#1f5fae', 0.4, 0, PAT.plain, 0.4); g.box(w, h * 0.35, len, 0.3);
        g.s = pal.black; g.at([0, 0, -len * 0.2], () => g.cyl(Math.min(w, len) * 0.38, h * 0.62, n, 0.5)); g.s = surf('#050505', 0.8); g.at([0, h * 0.62 + 0.02, -len * 0.2], () => g.cyl(1.2, 0.1, 12));
        g.s = surf('#c9ccd2', 0.4); g.at([0, h * 0.32, len * 0.28], () => g.box(w * 0.8, h * 0.4, len * 0.34, 0.8));
      });
    } else if (form === 'ndfilter') {
      const r = l.camera.design.barrel_mm / 2, s = l.camera.size_mm, depth = s * (l.camera.feed === 'analog' ? 0.62 : 0.82);
      g.put(l.camera_.pos, [l.camera_.tilt, 0, 0], () => g.put([0, 0, -depth / 2 - s * 0.44], [-90, 0, 0], () => { g.s = surf('#101114', 0.36, 0.9, PAT.turned); g.ring(r * 0.94, r * 1.16, 2.6, n, 0.3, -0.6); g.s = surf([0.02, 0.018, 0.016], 0.04, 1); g.cyl(r * 0.94, 0.5, n, 0, 1); }));
    }
  }
}
function actionLens(b: Build, g: Geo, x: number, y: number, z: number, r: number, h: number, n: number): void {
  g.put([x, y, z], [-90, 0, 0], () => {
    g.s = surf('#0e0f11', 0.4, 0.4); g.lathe([[r, -1], [r, h * 0.7], [r - 0.8, h], [r - 1.8, h], [r - 2, h * 0.55], [r * 0.6, h * 0.5]], n);
    // Two real domes: a flat window would mirror one soft box over its whole face and read as a white disc
    const dome = (R: number, y: number, rise: number, k: number): [number, number][] => Array.from({ length: k + 1 }, (_, i) => { const t = (i / k) * Math.PI / 2; return [R * Math.cos(t), y + rise * Math.sin(t)]; });
    g.s = surf('#050506', 0.6); g.lathe([[r * 0.6, h * 0.5], [r * 0.56, h * 0.4], [r * 0.42, h * 0.38]], n);
    g.s = surf([0.012, 0.010, 0.022], 0.04, 1); g.lathe(dome(r * 0.42, h * 0.38, r * 0.2, b.n(8, 4)), n);
    if (b.q === 0) { const L = b.lens; L.m.copy(g.m); L.lathe(dome(r - 1.9, h * 0.6, r * 0.34, 10), 56); L.m.identity(); }
  });
}
