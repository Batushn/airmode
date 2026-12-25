// Frames: carbon plates and arms, standoffs, ducts, moulded whoop rings, canopies and printed parts.
import * as THREE from 'three';
import { plaque } from './atlas';
import { tapScrew, type Build } from './ctx';
import { PAT, surf, type V2, type V3 } from './geo';
import { circle, cut, cutSoft, polygon, rbox, slot, taper, union, type Sdf } from './sdf';

const sign = Math.sign;

/** Where the root of an arm sits, so that swept arms leave the body at different stations. */
export function armRoot(b: Build, i: number): V2 { const [mx, mz] = b.l.motors[i], L = b.l.zBack - b.l.zFront; return [mx * 0.1, sign(mz) * Math.min(Math.abs(mz) * 0.16, L * 0.1)]; }

function stackHoles(b: Build, r = 1.65): Sdf[] {
  const out: Sdf[] = [];
  for (const s of new Set([b.l.board.stack, ...b.l.frame.stack_mm])) for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) out.push(circle(x * s / 2, z * s / 2, s === b.l.board.stack ? r : r * 0.8));
  return out;
}

/** Outline of one arm in its own frame: root at the origin, motor at z = -len. */
function armShape(b: Build, len: number): Sdf {
  const f = b.l.frame, d = f.design, w = f.arm_width_mm / 2, mr = f.motor_mount_mm / 2, pad = Math.max(mr + 3.6, w * 1.02), k = pad * 0.9;
  const root = d.arm === 'straight' ? w : w * 1.22;
  let body: Sdf;
  if (d.arm === 'bowed') body = union(k, taper(0, 0, w * 0.34, -len * 0.5, root, w * 0.92), taper(w * 0.34, -len * 0.5, 0, -len, w * 0.92, w * 0.86), circle(0, -len, pad));
  else if (d.arm === 'slim') body = union(k, taper(0, 0, 0, -len * 0.45, root, w * 0.86), taper(0, -len * 0.45, 0, -len, w * 0.86, w * 0.7), circle(0, -len, pad));
  else body = union(k, taper(0, 0, 0, -len, root, d.arm === 'straight' ? w : w * 0.78), circle(0, -len, pad));
  const holes: Sdf[] = [circle(0, -len, mr * 0.42 + 0.3)];
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; holes.push(slot(Math.sin(a) * mr, -len + Math.cos(a) * mr, f.motor_mount_mm >= 16 ? 0.9 : 0.3, f.motor_mount_mm >= 16 ? 1.6 : f.motor_mount_mm > 10 ? 1.15 : 0.85, -a)); }
  const from = len * 0.36, to = len - pad - 5;
  if (d.cut === 'slot' && to - from > 12) holes.push(slot(0, -(from + to) / 2, (to - from) / 2 - w * 0.3, w * 0.3));
  if (d.cut === 'holes') for (let z = from + 4; z < to - 2; z += w * 1.7) holes.push(circle(0, -z, w * (0.42 - 0.12 * (z - from) / (to - from))));
  if (d.cut === 'truss') { const n = Math.max(2, Math.round((to - from) / (w * 1.9))), st = (to - from) / n; for (let i = 0; i < n; i++) { const z = from + (i + 0.5) * st, s = i % 2 ? 1 : -1; holes.push(polygon([[-w * 0.42 * s, -(z - st * 0.32)], [w * 0.42 * s, -(z - st * 0.32)], [w * 0.42 * s, -(z + st * 0.3)]], 0.9)); } }
  return cutSoft(0.5, body, ...holes);
}

export function buildFrame(b: Build): void {
  const { l, pal, q } = b, f = l.frame, d = f.design;
  if (d.build === 'whoop') { buildWhoop(b); return; }
  const W = l.width, L = l.zBack - l.zFront, hw = W / 2;
  const arms: V3 = [0, -38, 0];
  const bottom = b.group('frame-bottom', 'frame', d.build === 'plate' ? [0, -70, 0] : arms);
  const uni = d.build !== 'plate';

  // Arms
  const armPaths = l.motors.map(([mx, mz], i) => { const [rx, rz] = armRoot(b, i), dx = mx - rx, dz = mz - rz; return { rx, rz, len: Math.hypot(dx, dz), a: Math.atan2(-dx, -dz) }; });
  const cham = q === 2 ? 0 : 0.42;
  if (!uni) armPaths.forEach((p, i) => {
    const [mx, mz] = l.motors[i], g = b.group(`arm${i}`, 'frame', [sign(mx) * 34, -38, sign(mz) * 34]);
    const sh = b.shape(`arm-${Math.round(p.len * 10)}`, armShape(b, p.len), [-f.arm_width_mm * 1.3 - 4, -p.len - f.motor_mount_mm - 4, f.arm_width_mm * 1.3 + 4, f.arm_width_mm + 2]);
    g.s = pal.armCarbon;
    g.put([p.rx, 0, p.rz], [0, p.a * 180 / Math.PI, 0], () => g.plate(sh, l.armBottom, 0, cham * 1.3, pal.armEdge));
    if (q === 0) for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2 + p.a, r = f.motor_mount_mm / 2; tapScrew(b, g, mx + Math.sin(a) * r, l.armBottom, mz + Math.cos(a) * r, f.motor_mount_mm >= 16 ? 2.7 : 1.9, true); }
  });

  // Bottom plate, or the one-piece cut with arms
  const zF = l.zFront * (uni ? 0.94 : 0.9), zB = l.zBack * (uni ? 0.94 : 0.84);
  const waist = cutBody(b, W, zF, zB);
  let plate: Sdf = waist;
  if (uni) {
    const parts = armPaths.map((p) => { const c = Math.cos(-p.a), s = Math.sin(-p.a), g = armShape(b, p.len); return ((x: number, z: number) => { const dx = x - p.rx, dz = z - p.rz; return g(dx * c + dz * s, -dx * s + dz * c); }) as Sdf; });
    // Unite the solids first, then cut the holes of arms and body again: a smooth union would close them.
    plate = union(d.build === 'cine' ? 9 : 12, waist, ...parts);
    const extra: Sdf[] = [];
    armPaths.forEach((p, i) => { const [mx, mz] = l.motors[i], mr = f.motor_mount_mm / 2; extra.push(circle(mx, mz, mr * 0.42 + 0.3)); for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2 + p.a; extra.push(circle(mx + Math.sin(a) * mr, mz + Math.cos(a) * mr, f.motor_mount_mm > 10 ? 1.2 : 0.9)); } });
    plate = cut(plate, ...extra);
  } else {
    // Ears that clamp the arms.
    const ears = armPaths.map((p) => taper(p.rx, p.rz, p.rx - Math.sin(p.a) * p.len * 0.30, p.rz - Math.cos(p.a) * p.len * 0.30, f.arm_width_mm * 0.62, f.arm_width_mm * 0.40));
    plate = union(14, waist, ...ears);
  }
  const holes = [...stackHoles(b), ...bodyCuts(b, W, zF, zB)];
  if (!uni) armPaths.forEach((p) => holes.push(circle(p.rx - Math.sin(p.a) * p.len * 0.26, p.rz - Math.cos(p.a) * p.len * 0.26, 1.6)));
  const ext = uni ? Math.max(...l.motors.flat().map(Math.abs)) + 16 : Math.max(hw + 10, ...armPaths.map((p) => Math.max(Math.abs(p.rx - Math.sin(p.a) * p.len * 0.3), 0) + 14));
  const extZ = Math.max(ext, -zF + 3, zB + 3);
  const sh = b.shape('bottom', cutSoft(0.5, plate, ...holes), [-ext, -extZ, ext, extZ]);
  bottom.s = uni ? pal.armCarbon : pal.carbon;
  if (uni) bottom.plate(sh, l.armBottom, 0, cham * 1.2, pal.armEdge, Math.PI / 4);
  else {
    bottom.plate(sh, l.bellyY, l.armBottom, cham, pal.edge, Math.PI / 4);
    if (d.mid) {
      const mid = b.group('frame-mid', 'frame', [0, -20, 0]);
      const ears = armPaths.map((p) => taper(p.rx, p.rz, p.rx - Math.sin(p.a) * p.len * 0.27, p.rz - Math.cos(p.a) * p.len * 0.27, f.arm_width_mm * 0.55, f.arm_width_mm * 0.36));
      const m = cutSoft(0.5, union(12, rbox(0, 0, hw * 0.86, L * 0.27, 6), ...ears), ...stackHoles(b), rbox(0, 0, l.board.stack * 0.32, l.board.stack * 0.32, 3), ...armPaths.map((p) => circle(p.rx - Math.sin(p.a) * p.len * 0.26, p.rz - Math.cos(p.a) * p.len * 0.26, 1.6)));
      mid.s = pal.carbon;
      mid.plate(b.shape('mid', m, [-ext, -ext, ext, ext]), 0, d.mid, cham, pal.edge, Math.PI / 4);
      armPaths.forEach((p) => { const x = p.rx - Math.sin(p.a) * p.len * 0.26, z = p.rz - Math.cos(p.a) * p.len * 0.26; tapScrew(b, mid, x, d.mid, z); if (q === 0) tapScrew(b, bottom, x, l.bellyY, z, 2.8, true); });
    }
  }
  if (q === 0) for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) tapScrew(b, bottom, x * l.board.stack / 2, uni ? l.armBottom : l.bellyY, z * l.board.stack / 2, l.board.stack > 30 ? 2.8 : 2, true);

  // Standoffs
  const hwGroup = b.group('frame-posts', 'frame', [0, 18, 0]);
  const top = d.topShape !== 'none';
  const posts = standoffs(b);
  if (top) for (const [x, z] of posts) {
    hwGroup.s = pal.accent;
    const y0 = uni || Math.abs(z) > L * 0.27 ? (uni ? 0 : l.armBottom) : l.deckY, y1 = l.topPlateY, r = L > 100 ? 2.6 : 2.1, n = b.n(18, 8, 5);
    hwGroup.put([x, 0, z], [0, 0, 0], () => {
      if (q === 0) { const kn = (y1 - y0) * 0.24; hwGroup.lathe([[r, y0], [r, y0 + kn], [r * 0.82, y0 + kn + 0.8], [r * 0.82, y1 - kn - 0.8], [r, y1 - kn], [r, y1]], n); }
      else hwGroup.lathe([[r, y0], [r, y1]], n);
    });
  }

  // Top plate
  if (top) {
    const g = b.group('frame-top', 'frame', [0, 62, 0]);
    const zf = l.zFront, zb = l.zBack, bar = d.topShape === 'bar';
    const outline = bar
      ? union(10, rbox(0, (zf + zb) / 2, hw * 0.58, L / 2, 6), ...posts.map(([x, z]) => circle(x, z, 5.4)))
      : cut(rbox(0, 0, hw, L / 2, 8), ((x, z) => { const t = Math.max(0, (Math.abs(z) - L * 0.32) / (L * 0.18)); return hw - t * hw * 0.24 - Math.abs(x); }) as Sdf);
    const th: Sdf[] = posts.map(([x, z]) => circle(x, z, 1.6));
    // Strap slots and lightening pockets
    const sw = Math.min(hw - 5.5, 14.5);
    const by = Math.min(L * 0.18, l.battery_.size[2] * 0.26) , bz = l.battery_.top ? l.battery_.pos[2] : 0;
    for (const z of [bz - by, bz + by]) if (Math.abs(z) < L / 2 - 14) for (const s of [-1, 1]) th.push(rbox(s * sw, z, 1.7, 10.5, 1.5));
    const inner = sw - 4.5;
    if (inner > 4) for (const [z0, z1] of [[zf + 15, bz - by - 13], [bz - by + 4, bz + by - 4], [bz + by + 13, zb - 14]]) if (z1 - z0 > 12) {
      if (bar || q === 2) th.push(rbox(0, (z0 + z1) / 2, inner * 0.62, (z1 - z0) / 2, 4));
      else { const m = (z0 + z1) / 2, hz = (z1 - z0) / 2 - 1.2, x = inner; th.push(polygon([[-x * 0.12, m - hz], [x * 0.8, m - hz], [x * 0.12, m + hz], [-x * 0.8, m + hz]], 1.2), polygon([[-x, m - hz * 0.8], [-x * 0.42, m - hz * 0.8], [-x, m + hz * 0.5]], 1.2), polygon([[x, m + hz * 0.8], [x * 0.42, m + hz * 0.8], [x, m - hz * 0.5]], 1.2)); }
    }
    g.s = pal.carbon;
    g.plate(b.shape('top', cutSoft(0.4, outline, ...th), [-hw - 2, zf - 2, hw + 2, zb + 2]), l.topPlateY, l.topPlateTop, cham, pal.edge, Math.PI / 4);
    for (const [x, z] of posts) tapScrew(b, g, x, l.topPlateTop, z, L > 100 ? 2.8 : 2.1);
    if (q === 0 && !bar && L > 110) {
      const uv = plaque(b.atlas, `frame-${f.id}`, 40, 7, { base: '#1b1c1f', ink: '#aeb3ba', big: f.name.toUpperCase() });
      const free = zb - (l.battery_.top ? l.battery_.pos[2] + l.battery_.size[2] / 2 : 0);
      if (free > 34) { g.s = surf('#ffffff', 0.55, 0, PAT.atlas); g.at([0, 0, zb - 7], () => g.label(Math.min(22, W * 0.55), 4, l.topPlateTop + 0.03, uv)); }
    }
  }
  if (d.side === 'plates' || d.side === 'cage') sidePlates(b);
  if (d.duct) ducts(b);
  if (l.config.appearance.canopy !== 'none' || d.side === 'pod') canopyPod(b);
  if (d.build !== 'unibody' || top) printed(b, posts);
}

function standoffs(b: Build): V2[] {
  const { l } = b, d = l.frame.design, hw = l.width / 2, zf = l.zFront, zb = l.zBack, s = l.board.half + 4;
  const out: V2[] = [[hw - 4.2, zb - 6], [-hw + 4.2, zb - 6]];
  const fz = zf + l.camera_.size * 0.42 + (d.side === 'cage' ? 6 : 24);
  if (d.standoffs >= 6) { const z = Math.max(fz, -s - 2); out.push([hw - 4.2, z], [-hw + 4.2, z]); }
  if (d.standoffs >= 8) { const z = Math.min(s + 3, zb - 22); out.push([hw - 4.2, z], [-hw + 4.2, z]); }
  const cz = zf + 5;
  out.push([hw * 0.72 - 1.5, cz], [-hw * 0.72 + 1.5, cz]);
  return out;
}
function cutBody(b: Build, W: number, zf: number, zb: number): Sdf {
  const hw = W / 2, c = (zf + zb) / 2, h = (zb - zf) / 2, stackW = b.l.board.half * 0.94;
  return union(10, rbox(0, c, hw * 0.78, h, 6), rbox(0, 0, Math.max(stackW, hw * 0.9), stackW, 5));
}
function bodyCuts(b: Build, W: number, zf: number, zb: number): Sdf[] {
  const s = b.l.board.half, hw = W / 2, out: Sdf[] = [];
  if (s > 15) out.push(rbox(0, 0, s * 0.42, s * 0.42, 3.5, Math.PI / 4));
  for (const [z0, z1] of [[zf + 6, -s - 1], [s + 1, zb - 6]]) {
    const n = z1 - z0; if (n < 10) continue;
    const c = (z0 + z1) / 2;
    out.push(rbox(-hw * 0.34, c, hw * 0.17, n / 2, hw * 0.16), rbox(hw * 0.34, c, hw * 0.17, n / 2, hw * 0.16));
  }
  return out;
}

/** Vertical camera plates. */
function sidePlates(b: Build): void {
  const { l, pal, q } = b, d = l.frame.design, t = 2, cage = d.side === 'cage';
  const inner = Math.max(l.camera_.size, d.cam_mm) / 2 + 0.8, h = d.gap, cy = l.camera_.pos[1] - l.deckY, cz = l.camera_.pos[2];
  const z0 = l.zFront - (cage ? 5 : 1), z1 = z0 + (cage ? 40 : 31);
  // Drawn in (z, y): x of the field runs backwards, z of the field runs downwards.
  const y = (v: number) => -(v);
  const nose: Sdf = polygon([[z0 + 9, y(0)], [z1, y(0)], [z1 - 4, y(h * 0.35)], [z1 - 4, y(h * 0.65)], [z1, y(h)], [z0 + (cage ? 3 : 10), y(h)], [z0 + 1, y(cy + 3)], [z0 + 1, y(cy - 3)]], 1);
  const holes: Sdf[] = [circle(cz, y(cy), 1.35), slot(cz + 6.5, y(cy), 3.2, 1.1, 0.5)];
  if (h > 18) holes.push(polygon([[z0 + 21, y(h * 0.24)], [z1 - 9, y(h * 0.24)], [z1 - 9, y(h * 0.76)], [z0 + 21, y(h * 0.76)]], 1.2));
  const tabs = [rbox(z0 + 14, y(-1), 3.4, 1.4, 0.3), rbox(z0 + 14, y(h + 1), 3.4, 1.4, 0.3), rbox(z1 - 7, y(-1), 3, 1.4, 0.3), rbox(z1 - 7, y(h + 1), 3, 1.4, 0.3)];
  const sh = b.shape('side', cutSoft(0.4, union(0.4, nose, ...tabs), ...holes), [z0 - 2, -h - 4, z1 + 2, 4]);
  for (const s of [-1, 1]) {
    const g = b.group(s < 0 ? 'side-l' : 'side-r', 'frame', [s * 34, 14, -26]);
    g.s = pal.carbon;
    // Field x -> body z, field z -> body -y, plate thickness -> body x.
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(s, 0, 0), new THREE.Vector3(0, -1, 0)); m.setPosition(s * inner, l.deckY, 0);
    g.at(m, () => g.plate(sh, 0, t, q === 2 ? 0 : 0.4, pal.edge, Math.PI / 4));
    if (q < 2) g.put([s * (inner + t), l.camera_.pos[1], cz], [0, 0, -90 * s], () => { tapScrew(b, g, 0, 0, 0, 2); });
  }
}

/** Printed parts every build has: antenna holder at the tail, camera wedges, strap pad. */
function printed(b: Build, posts: V2[]): void {
  const { l, pal, q } = b, d = l.frame.design;
  if (d.topShape === 'none') return;
  const g = b.group('tpu-tail', 'frame', [0, 26, 40]);
  g.s = pal.tpu;
  const [x] = posts[0], y = l.topPlateY - 7.5, h = 11, z = l.zBack - 6;
  // Clamp around the two rear standoffs with a bridge between them.
  const sh = b.shape('tail', cutSoft(0.6, union(4, circle(x, z, 4.7), circle(-x, z, 4.7), rbox(0, z + 3.5, x + 1, 3, 2)), circle(x, z, 2.6), circle(-x, z, 2.6)), [-x - 7, z - 7, x + 7, z + 9]);
  g.plate(sh, y - h / 2, y + h / 2, 0.5, undefined, 0, false);
  for (const a of l.antennas) {
    const base = new THREE.Vector3(...a.base), dir = new THREE.Vector3(...a.dir);
    const m = new THREE.Matrix4().compose(base.clone().addScaledVector(dir, -5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), new THREE.Vector3(1, 1, 1));
    g.at(m, () => g.ring(1.7, 4, 10, b.n(18, 8, 5), 0.5));
  }
  if (q < 2 && l.battery_.top) {
    // Grippy pad under the pack.
    const p = b.group('pad', 'battery', [0, 74, 0]); p.s = pal.foam;
    p.at([0, l.topPlateTop + 1, l.battery_.pos[2]], () => p.box(Math.min(l.width - 6, l.battery_.size[0]), 2, l.battery_.size[2] * 0.86, 0.5));
  }
}

function ducts(b: Build): void {
  const { l, pal, q } = b, u = l.duct!, f = l.frame, seg = b.n(72, 30, 16);
  for (let i = 0; i < 4; i++) {
    const [mx, mz] = l.motors[i], g = b.group(`duct${i}`, 'frame', [sign(mx) * 52, 0, sign(mz) * 52]);
    if (u.style === 'carbon') {
      // Rail: carbon hoop above the prop plane on printed risers.
      g.s = pal.carbon;
      const outer = u.rOut + 4.5;
      const hoop = cut(union(6, circle(mx, mz, outer), rbox(mx * 0.62, mz, Math.abs(mx) * 0.4, 5, 2)), circle(mx, mz, u.rIn + 0.6));
      const sh = b.shape(`hoop${i}`, cutSoft(0.4, hoop, ...Array.from({ length: 5 }, (_, k) => { const a = Math.atan2(mx, mz) + (k - 2) * 0.62; return slot(mx + Math.sin(a) * (u.rIn + 2.8), mz + Math.cos(a) * (u.rIn + 2.8), 5.5, 0.9, a + Math.PI / 2); })), [mx - outer - 6, mz - outer - 6, mx + outer + 6, mz + outer + 6]);
      for (const y of [u.y1 - 2, u.y0]) g.plate(sh, y, y + 2, q === 2 ? 0 : 0.35, pal.edge, Math.PI / 4);
      g.s = pal.tpu;
      for (let k = 0; k < 4; k++) { const a = Math.atan2(mx, mz) + (k - 1.5) * 1.05, r = u.rIn + 3; g.put([mx + Math.sin(a) * r, u.y0 + 2, mz + Math.cos(a) * r], [0, a * 180 / Math.PI, 0], () => g.box(9, (u.y1 - u.y0 - 4) * 2, 3.4, 0.7)); }
      continue;
    }
    g.s = u.style === 'pc' ? surf(l.config.appearance.tpu_color, 0.3, 0, PAT.grain, 0.5) : pal.tpu;
    const w = u.rOut - u.rIn, lip = w * 1.5;
    g.at([mx, 0, mz], () => g.lathe([[u.rIn + 0.4, u.y0], [u.rOut, u.y0], [u.rOut, u.y1 - lip * 1.1], [u.rOut + lip * 0.7, u.y1 - lip * 0.35], [u.rOut + lip * 0.45, u.y1 + lip * 0.25], [u.rIn + w * 0.4, u.y1 + lip * 0.1], [u.rIn, u.y1 - lip * 0.8], [u.rIn, u.y0 + 1.5], [u.rIn + 0.4, u.y0]], seg));
    // Struts from the motor seat to the ring.
    const y = Math.max(u.y0 + 1.6, -1.2);
    const inner = Math.atan2(-mx, -mz);
    for (let k = 0; k < 3; k++) {
      const a = inner + Math.PI + (k - 1) * 1.15, r0 = f.motor_mount_mm / 2 + 4, r1 = u.rIn + 0.5;
      g.put([mx + Math.sin(a) * (r0 + r1) / 2, y, mz + Math.cos(a) * (r0 + r1) / 2], [0, a * 180 / Math.PI, 0], () => g.box(3.2, 2.6, r1 - r0 + 2, 0.6));
    }
    if (q < 2) { g.at([mx, y - 1.6, mz], () => g.ring(f.motor_mount_mm * 0.3, f.motor_mount_mm / 2 + 5, 1.6, b.n(28, 12), 0.4)); }
  }
}

/** Injection moulded ring frame of whoops. */
function buildWhoop(b: Build): void {
  const { l, q } = b, u = l.duct!, f = l.frame, ap = l.config.appearance;
  const g = b.group('frame-bottom', 'frame', [0, -26, 0]);
  const P = surf(ap.frame_color, 0.36, 0, PAT.grain, 0.12);
  g.s = P;
  const w = u.rOut - u.rIn, seg = b.n(64, 28, 14);
  for (const [mx, mz] of l.motors) {
    g.at([mx, 0, mz], () => {
      // Ring with a stiffening bead at the top and the bottom.
      g.lathe([[u.rIn + w * 0.2, u.y0], [u.rOut + 0.5, u.y0 + 0.2], [u.rOut + 0.5, u.y0 + 1.0], [u.rOut, u.y0 + 1.5], [u.rOut, u.y1 - 1.6], [u.rOut + 0.8, u.y1 - 0.9], [u.rOut + 0.7, u.y1 - 0.1], [u.rIn + w * 0.3, u.y1], [u.rIn, u.y1 - 0.8], [u.rIn, u.y0 + 0.4], [u.rIn + w * 0.2, u.y0]], seg);
      // Motor cup and three curved spokes
      const mr = f.motor_mount_mm / 2;
      g.ring(mr * 0.5, mr + 1.5, 1.2, b.n(28, 12, 8), 0.25, -1.2);
      const a0 = Math.atan2(mx, mz);
      for (let k = 0; k < 4; k++) {
        const a = a0 + Math.PI + (k - 1.5) * 1.3, da = k < 2 ? 0.16 : -0.16, r0 = mr + 1, r1 = u.rIn + w * 0.5;
        const p: V3[] = [[Math.sin(a) * r0, -0.6, Math.cos(a) * r0], [Math.sin(a + da) * (r0 + r1) / 2, -0.4, Math.cos(a + da) * (r0 + r1) / 2], [Math.sin(a) * r1, Math.max(u.y0 + 1.2, -0.5), Math.cos(a) * r1]];
        g.tube(p, 0.95, b.n(8, 5, 3), b.n(8, 3, 2));
      }
    });
  }
  // Centre: board mounts, spine and battery cradle
  const B = l.board, h = B.stack / 2;
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.at([x * h * 1.414 * 0.99, 0, z * h * 1.414 * 0.99], () => g.lathe([[2, -1.2], [1.8, B.escY - 1.4], [0.9, B.escY - 1.4]], b.n(12, 6, 4))); }
  const bar = (a: V2, c: V2, y: number, r = 1.0) => g.tube([[a[0], y, a[1]], [(a[0] + c[0]) / 2, y, (a[1] + c[1]) / 2], [c[0], y, c[1]]], r, b.n(8, 5, 3), 2);
  const e = h * 1.414;
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { bar([x * e, 0], [0, z * e], -0.6); const m = l.motors.find((p) => sign(p[0]) === x && sign(p[1]) === z)!, r = f.motor_mount_mm / 2 + 1; bar([x * e * 0.5, z * e * 0.5], [m[0] - x * r * 0.7, m[1] - z * r * 0.7], -0.6, 1.15); }
  // Links between neighbouring rings
  for (const [i, j] of [[0, 1], [2, 3], [0, 2], [1, 3]]) {
    const [ax, az] = l.motors[i], [bx, bz] = l.motors[j], dx = bx - ax, dz = bz - az, n = Math.hypot(dx, dz), k = u.rOut / n;
    if (n - 2 * u.rOut > 0.5) for (const y of [u.y0 + 1.5, u.y1 - 1.5]) bar([ax + dx * k, az + dz * k], [bx - dx * k, bz - dz * k], y, 0.9);
  }
  const [bw, bh, bl] = l.battery_.size;
  if (!l.battery_.top) {
    const y = l.battery_.pos[1], wall = 0.9, len = Math.min(bl * 0.42, 24);
    for (const z of [-len / 2, len / 2]) {
      const sh = b.shape(`cradle${z}`, cut(rbox(0, 0, bw / 2 + wall + 0.3, bh / 2 + wall + 0.3, 1.4), rbox(0, 0, bw / 2 + 0.3, bh / 2 + 0.3, 1)), [-bw / 2 - 3, -bh / 2 - 3, bw / 2 + 3, bh / 2 + 3]);
      g.put([0, y, z + l.battery_.pos[2]], [90, 0, 0], () => g.plate(sh, -1.6, 1.6, 0.25, undefined, 0, false));
    }
  }
  if (ap.canopy !== 'none') whoopCanopy(b);
  // Plug lead
  if (q === 0) { const c = b.group('frame-bottom', 'frame', [0, 0, 0]); c.s = b.pal.blackSteel; for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.at([x * h * 1.4, B.escY + 1.2, z * h * 1.4], () => c.lathe([[1.3, 0], [1.2, 0.8], [0.5, 1], [0.4, 0.5], [0, 0.5]], 12)); }
}

/** Shell lofted over stations from nose to tail; the bottom stays open. `st` lists z, half width, height and a squareness 2..6. */
function shell(b: Build, g: ReturnType<Build['group']>, st: [z: number, hw: number, h: number, y0: number, sq: number][], t = 0.6): void {
  const n = b.n(28, 14, 8), m = b.n(26, 12, 7);
  const at = (u: number): number[] => { const x = u * (st.length - 1), i = Math.min(st.length - 2, Math.floor(x)), f = x - i, s = f * f * (3 - 2 * f); return st[i].map((v, k) => v + (st[i + 1][k] - v) * (k === 0 ? f : s)); };
  const P = (u: number, a: number, off: number): V3 => { const [z, hw, h, y0, sq] = at(u), c = Math.cos(a), s = Math.sin(a), e = 2 / sq; return [sign(c) * Math.abs(c) ** e * (hw - off), y0 + Math.abs(s) ** e * (h - off), z]; };
  for (const side of [0, 1]) {
    const rows: number[][] = [];
    for (let i = 0; i <= m; i++) {
      const u = i / m, r: number[] = [];
      for (let k = 0; k <= n; k++) {
        const a = Math.PI * (k / n), p = P(u, a, side * t);
        const du = P(Math.min(1, u + 0.01), a, 0), d0 = P(Math.max(0, u - 0.01), a, 0), ea = P(u, Math.min(Math.PI, a + 0.03), 0), e0 = P(u, Math.max(0, a - 0.03), 0);
        const tu = [du[0] - d0[0], du[1] - d0[1], du[2] - d0[2]], ta = [ea[0] - e0[0], ea[1] - e0[1], ea[2] - e0[2]];
        const nn = [ta[1] * tu[2] - ta[2] * tu[1], ta[2] * tu[0] - ta[0] * tu[2], ta[0] * tu[1] - ta[1] * tu[0]], s = side ? -1 : 1;
        // The outward side is the one pointing away from the axis.
        const w = nn[0] * p[0] + nn[1] * (p[1] - at(u)[3] * 1) >= 0 ? s : -s;
        r.push(g.vert(p[0], p[1], p[2], nn[0] * w, nn[1] * w, nn[2] * w, u * 40, a * 12));
      }
      rows.push(r);
    }
    for (let i = 0; i < m; i++) for (let k = 0; k < n; k++) if (!side) g.quad(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]); else g.quad(rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]);
  }
}
/** Height over y0 and half width of a canopy that clears the corners of the tilted camera. */
function hood(l: Build['l'], y0: number): { top: number; hw: number } {
  const c = l.camera_, a = c.tilt * Math.PI / 180, corner = c.size * (0.5 * Math.cos(a) + (l.camera.feed === 'analog' ? 0.31 : 0.41) * Math.abs(Math.sin(a)));
  // At the corner of the camera the rounded section has 0.92 of its height left.
  return { top: (c.pos[1] + corner + 1 - y0) / 0.92, hw: c.size / 2 + 2 };
}
function whoopCanopy(b: Build): void {
  const { l } = b, full = l.canopy === 'full', ap = l.config.appearance, g = b.group('canopy', 'frame', [0, 34, 0]);
  g.s = surf(ap.tpu_color, 0.32, 0, PAT.grain, 0.25);
  const c = l.camera_, y0 = l.board.escY - 1, zf = c.pos[2] - c.size * 0.3, { top, hw } = hood(l, y0);
  shell(b, g, full
    ? [[zf, hw, top, y0, 5], [zf + 9, hw * 1.12, top * 1.0, y0, 4.2], [zf + 20, hw * 1.16, top * 0.72, y0, 2.8], [l.zBack - 1, hw * 0.7, top * 0.34, y0, 2.4]]
    : [[zf, hw, top, y0, 5], [zf + 7, hw * 1.05, top * 0.97, y0, 4.2], [zf + 13, hw * 0.98, top * 0.55, y0, 2.8]]);
  if (b.q < 2) {
    // Collar around the lens and feet to the frame screws
    g.put([0, c.pos[1], zf + 0.4], [90 - 0, 0, 0], () => g.ring(l.camera.design.barrel_mm / 2 + 0.6, hw * 0.98, 1, b.n(28, 14), 0.3));
    for (const s of [-1, 1]) g.tube([[s * hw * 0.9, y0 + 1, zf + 6], [s * (hw + 3), y0 + 0.4, zf + 7], [s * l.board.stack * 0.69, y0 + 0.6, 0]], 0.8, 6, 6);
  }
}
/** Lightweight pod of toothpicks and the optional canopy of plate frames. */
function canopyPod(b: Build): void {
  const { l } = b, d = l.frame.design, ap = l.config.appearance, g = b.group('canopy', 'frame', [0, 44, -10]);
  const pod = d.topShape === 'none';
  g.s = surf(ap.tpu_color, 0.34, 0, PAT.grain, 0.3);
  const c = l.camera_, zf = c.pos[2] - c.size * 0.28;
  if (pod) {
    const y0 = l.deckY + 1.5, { top, hw } = hood(l, y0), full = l.canopy !== 'low';
    shell(b, g, full
      ? [[zf, hw, top, y0, 5], [zf + 11, hw * 1.18, top * 1.02, y0, 4], [zf + 24, l.board.half * 0.92, top * 0.8, y0, 2.8], [l.zBack * 0.86, hw * 0.6, top * 0.36, y0, 2.4]]
      : [[zf, hw, top, y0, 5], [zf + 9, hw * 1.1, top, y0, 4], [zf + 18, hw, top * 0.6, y0, 2.6]]);
    if (b.q < 2) g.put([0, c.pos[1], zf + 0.4], [90, 0, 0], () => g.ring(l.camera.design.barrel_mm / 2 + 0.6, hw * 0.98, 1.1, b.n(28, 14), 0.3));
    return;
  }
  // Side skins between the plates: low covers the stack, full runs from camera to tail.
  const h = d.gap - 1, z0 = l.zFront + 30, z1 = l.canopy === 'full' ? l.zBack - 12 : l.board.half + 6;
  for (const s of [-1, 1]) {
    const f = cutSoft(1, polygon([[z0, -1], [z1, -1], [z1 - 5, -h], [z0 + 5, -h]], 1.5), ...(b.q === 2 ? [] : Array.from({ length: Math.max(2, Math.floor((z1 - z0) / 13)) }, (_, i, ) => slot(z0 + 12 + i * 11, -h / 2, h * 0.24, 1.6, 0.5))));
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(s, 0, 0), new THREE.Vector3(0, -1, 0)); m.setPosition(s * (l.width / 2 - 0.4), l.deckY, 0);
    g.at(m, () => g.plate(b.shape('skin', f, [z0 - 3, -h - 3, z1 + 3, 3]), 0, 1.4, 0.4, undefined, 0, false));
  }
}
