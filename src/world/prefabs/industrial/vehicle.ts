// Pieces shared by vehicles and mobile cranes: wheels, hydraulic rams, cabs, tracks.
import { DEG, lerp, type Kit, type P2, type P3 } from './kit';

const TAU = Math.PI * 2;
/** Tyre on a dished steel rim. Centre at the origin, axle along local x, outside (hub) towards +x and -x alike. */
export function wheel(k: Kit, r: number, w: number, rim = '#c9c7bd', o: { lugs?: number; far?: number } = {}): void {
  const h = w / 2, rr = r * 0.56;
  k.at(0, 0, 0, () => {
    // Lathe axis is y, so the wheel lies on its side here
    k.hit('rubber', () => k.matte('#1b1b1c', 0.35).lathe([[rr, -h * 0.82], [r * 0.8, -h * 1.02], [r * 0.93, -h * 0.94], [r * 0.985, -h * 0.7], [r, 0], [r * 0.985, h * 0.7], [r * 0.93, h * 0.94], [r * 0.8, h * 1.02], [rr, h * 0.82]], 22, { crease: 26, solidSeg: 10 }));
    k.hit(null, () => {
      k.steel(rim, 0.25);
      for (const s of [1, -1]) k.at(0, 0, 0, () => k.lathe([[rr, h * 0.84], [rr * 0.93, h * 0.78], [rr * 0.86, h * 0.42], [rr * 0.42, h * 0.34], [rr * 0.36, h * 0.7], [0, h * 0.74]], 18, { crease: 20 }), 0, s > 0 ? 0 : 180);
    });
    k.detail(o.far ?? 45, () => {
      const n = o.lugs ?? Math.round(r * 26);
      k.matte('#171718', 0.4);
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) k.at(0, 0, 0, () => k.at(r * 0.992, s * h * 0.46, 0, () => k.box(0, 0, 0, r * 0.045, h * 0.8, (r * TAU / n) * 0.5), 0, s * 24), ((i + (s > 0 ? 0.5 : 0)) / n) * 360);
      k.steel('#6a6d6d', 0.45); for (const s of [1, -1]) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.cyl([Math.cos(a) * rr * 0.62, s * h * 0.36, Math.sin(a) * rr * 0.62], [Math.cos(a) * rr * 0.62, s * h * 0.46, Math.sin(a) * rr * 0.62], rr * 0.05, rr * 0.05, 6, { caps: true }); }
    }, true);
  }, 0, 0, -90);
}
/** Hydraulic ram: barrel, chrome rod, eyes at both ends. */
export function cylinder(k: Kit, a: P3, b: P3, r: number, css = '#3a3f43', split = 0.56): void {
  const m = (t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  k.hit('metal', () => { k.steel(css, 0.2).cyl(a, m(split), r, r, 12, { caps: true }); });
  k.hit(null, () => { k.steel(css, 0.25).cyl(m(split - 0.04), m(split + 0.01), r * 1.14, r * 1.14, 12, { caps: true }); k.metal('#d6dadc', 0).cyl(m(split), b, r * 0.56, r * 0.56, 10); for (const p of [a, b]) k.cyl([p[0] - r * 0.8, p[1], p[2]], [p[0] + r * 0.8, p[1], p[2]], r * 1.05, r * 1.05, 10, { caps: true }); });
}
/** Operator cab: floor at y = 0, windscreen towards -z. */
export function windscreen(k: Kit, w: number, h: number, d: number, css: string, we: number, o: { rake?: number; door?: boolean } = {}): void {
  const r = o.rake ?? 0.16, x = w / 2, z0 = -d / 2, z1 = d / 2, s = 0.36 * h, t = 0.07;
  k.hit(null, () => {
    k.steel(css, we);
    k.box(0, 0.05, 0, w, 0.1, d, { bevel: 0.02 }); k.box(0, h - 0.04, r / 2, w + 0.06, 0.12, d - r + 0.12, { bevel: 0.035 });
    for (const q of [-1, 1]) {
      k.beam([q * (x - t / 2), 0.1, z0 + t / 2], [q * (x - t / 2), h - 0.08, z0 + r + t / 2], t, t, { up: [0, 0, 1] });
      k.beam([q * (x - t / 2), 0.1, z1 - t / 2], [q * (x - t / 2), h - 0.08, z1 - t / 2], t, t, { up: [0, 0, 1] });
      k.box(q * (x - t / 2), h * 0.55, d * 0.1, t * 0.8, h * 0.95, t * 0.8); k.box(q * (x - 0.02), s / 2 + 0.08, 0, 0.04, s, d - t * 2);
    }
    k.box(0, s * 0.42 + 0.08, z0 + 0.04, w - t * 2, s * 0.8, 0.05); k.box(0, s / 2 + 0.08, z1 - 0.03, w - t * 2, s, 0.05);
    k.matte('#16171a', 0.05).box(0, h * 0.28, d * 0.14, 0.5, 0.14, 0.5, { bevel: 0.05 }); k.box(0, h * 0.46, d * 0.14 + 0.24, 0.48, 0.62, 0.12, { bevel: 0.05 }); k.box(0, h * 0.36, z0 + 0.3, w * 0.62, 0.3, 0.22, { bevel: 0.05 }); k.cyl([0, h * 0.42, z0 + 0.42], [0, h * 0.44, z0 + 0.46], 0.18, 0.18, 12, { caps: true });
    k.use(k.s.glass, [0.2, 0.25, 0.26]);
    const uv: [P2, P2, P2, P2] = [[0.05, 0.05], [0.95, 0.05], [0.95, 0.95], [0.05, 0.95]], y0 = s + 0.1, y1 = h - 0.1, f = (y: number) => z0 + (y / h) * r + 0.03;
    k.quad([x - t, s * 0.84, f(s * 0.84)], [-x + t, s * 0.84, f(s * 0.84)], [-x + t, y1, f(y1)], [x - t, y1, f(y1)], { uv });
    k.quad([-x + t, y0, z1 - 0.04], [x - t, y0, z1 - 0.04], [x - t, y1, z1 - 0.04], [-x + t, y1, z1 - 0.04], { uv });
    for (const q of [-1, 1]) k.quad([q * (x - 0.025), y0, q > 0 ? z1 - t : f(y0) + t], [q * (x - 0.025), y0, q > 0 ? f(y0) + t : z1 - t], [q * (x - 0.025), y1, q > 0 ? f(y1) + t : z1 - t], [q * (x - 0.025), y1, q > 0 ? z1 - t : f(y1) + t], { uv });
  });
  k.cbox(0, h / 2, 0, w, h, d, 'glass');
}
/** Crawler track: long oval of shoes around sprocket and idler, running along local z. */
export function track(k: Kit, len: number, h: number, w: number): void {
  const r = h / 2, L = len - h, per = 2 * L + TAU * r, n = Math.round(per / 0.19);
  const on = (t: number): { y: number; z: number; a: number } => {
    let q = ((t % 1) + 1) % 1 * per;
    if (q < L) return { y: h, z: -L / 2 + q, a: 0 };
    q -= L; if (q < Math.PI * r) { const a = q / r; return { y: r + Math.cos(a) * r, z: L / 2 + Math.sin(a) * r, a: a / DEG }; }
    q -= Math.PI * r; if (q < L) return { y: 0, z: L / 2 - q, a: 180 };
    q -= L; const a = Math.PI + q / r; return { y: r + Math.cos(a) * r, z: -L / 2 + Math.sin(a) * r, a: a / DEG };
  };
  k.hit(null, () => {
    k.detail(60, () => { k.steel('#4a4441', 0.6); for (let i = 0; i < n; i++) { const p = on(i / n); k.at(0, p.y, p.z, () => { k.box(0, -0.03, 0, w, 0.04, (per / n) * 0.92); k.box(0, 0.005, 0.02, w * 0.98, 0.045, 0.025, { skip: '-y' }); }, 0, p.a); } }, true);
    const old = k.range; if (!old) k.far(60); k.steel('#3e3a38', 0.6); for (let i = 0; i < 20; i++) { const a = on(i / 20), b = on((i + 1) / 20); k.quad([-w / 2, a.y, a.z], [-w / 2, b.y, b.z], [w / 2, b.y, b.z], [w / 2, a.y, a.z]); } k.range = old;
    k.steel('#2f3133', 0.45).box(0, r, 0, w * 0.55, h * 0.5, L * 0.96, { bevel: 0.03 });
    for (const z of [-1, 1]) k.cyl([-w * 0.3, r, z * L / 2], [w * 0.3, r, z * L / 2], r * 0.84, r * 0.84, 16, { caps: true });
    const m = Math.max(3, Math.round(L / 0.42)); k.steel('#3a3c3e', 0.5); for (let i = 0; i < m; i++) k.cyl([-w * 0.36, 0.17, -L / 2 + (i + 0.5) * L / m], [w * 0.36, 0.17, -L / 2 + (i + 0.5) * L / m], 0.12, 0.12, 10, { caps: true });
  });
  k.cbox(0, r, 0, w, h, len, 'metal');
}
/** Head or tail lamp: dark housing with a bright glass, facing -z. */
export function lamp(k: Kit, x: number, y: number, z: number, w: number, h: number, css: string, power: number, yaw = 0): void {
  k.at(x, y, z, () => k.hit(null, () => { k.matte('#1a1b1d').box(0, 0, 0.03, w, h, 0.08, { bevel: 0.012 }); if (power) k.use(k.s.lamp(css, power)); else k.metal('#cfd4d6', 0); k.box(0, 0, -0.012, w * 0.8, h * 0.74, 0.01); }), yaw);
}
