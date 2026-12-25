// Illuminated gates and tunnels: aluminium profile with opal light tubes. The running patterns are scrolling emissive maps, the light on the
// surroundings comes from baked point lights and one real-time light per gate.
import * as THREE from 'three';
import type { ParamSpec, PrefabContext, PrefabDef, PrefabParams, Vec3 } from '../../../core/types';
import { bool, color, N, num, S, B, select } from './gates';
import { Kit } from './kit';
import { coat, rubber, steel } from './mats';
import { canvasTexture, custom } from './print';

const PATTERN = select('pattern', 'Light pattern', 'Işık deseni', 'chase', [['solid', 'Steady', 'Sabit'], ['chase', 'Running light', 'Koşan ışık'], ['blocks', 'Segments', 'Parçalı'], ['pulse', 'Pulse', 'Nabız'], ['rainbow', 'Rainbow', 'Gökkuşağı'], ['duo', 'Two colours', 'İki renk']]);
export const ledParams = (c1: string, c2: string, pattern = 'chase'): ParamSpec[] => [
  color('color', 'Light colour', 'Işık rengi', c1), color('color2', 'Second colour', 'İkinci renk', c2), { ...PATTERN, default: pattern }, num('brightness', 'Brightness', 'Parlaklık', 1, 0.1, 3, 0.05),
];

/** Radiance of a tube at brightness 1, in the units of the material emissive. */
const GLOW = 3.2;

/** Emissive material whose map scrolls along u. One metre of tube is one unit of u, the pattern repeats every 2 m. */
export function tubeMaterial(ctx: PrefabContext, p: PrefabParams): THREE.MeshStandardMaterial {
  const [c1, c2, pattern, bright] = [S(p, 'color'), S(p, 'color2'), S(p, 'pattern'), N(p, 'brightness')];
  return custom(ctx, `led ${c1} ${c2} ${pattern} ${bright}`, () => {
    const map = canvasTexture(`led ${c1} ${c2} ${pattern}`, 512, 4, 1, 1, (c) => {
      const mix = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
      for (let i = 0; i < 512; i++) {
        const u = i / 512;
        let col = c1;
        if (pattern === 'chase') { const t = (u * 2) % 1; col = mix(c2, c1, Math.pow(t, 2.4)); }
        else if (pattern === 'blocks') col = (u * 6) % 1 < 0.6 ? c1 : mix('#000000', c2, 0.25);
        else if (pattern === 'rainbow') col = `hsl(${Math.round(u * 360)} 95% 52%)`;
        else if (pattern === 'duo') { const t = 0.5 + 0.5 * Math.sin(u * Math.PI * 2); col = mix(c1, c2, t * t * (3 - 2 * t)); }
        c.fillStyle = col;
        c.fillRect(u, 0, 1 / 512 + 1e-4, 1);
      }
    }, { repeat: true }).clone();
    map.repeat.set(0.5, 1);
    const m = new THREE.MeshStandardMaterial({ color: '#d9dadb', roughness: 0.35, metalness: 0, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: GLOW * bright });
    const speed = pattern === 'solid' || pattern === 'pulse' ? 0 : pattern === 'rainbow' ? 0.12 : pattern === 'duo' ? 0.16 : 0.62;
    if (speed || pattern === 'pulse') m.onBeforeRender = () => {
      const t = performance.now() / 1000;
      map.offset.x = -((t * speed) % 1);
      if (pattern === 'pulse') m.emissiveIntensity = GLOW * bright * (0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.6), 1.6));
    };
    return m;
  });
}
/** Mean colour and strength for the lights that stand in for the tubes. */
function lamp(p: PrefabParams): { color: string; k: number } {
  const c1 = new THREE.Color(S(p, 'color')), c2 = new THREE.Color(S(p, 'color2'));
  const w = { chase: 0.68, blocks: 0.95, duo: 0.5, solid: 0, pulse: 0, rainbow: 0 }[S(p, 'pattern')] ?? 0;
  const c = S(p, 'pattern') === 'rainbow' ? new THREE.Color('#fff2e6') : c1.lerp(c2, S(p, 'pattern') === 'chase' ? 1 - w : S(p, 'pattern') === 'duo' ? 0.5 : 0);
  return { color: `#${c.getHexString()}`, k: N(p, 'brightness') * (S(p, 'pattern') === 'pulse' ? 0.7 : 1) };
}

type Outline = Vec3[];
const rect = (w: number, h: number, y0: number): Outline => [[-w / 2, y0, 0], [w / 2, y0, 0], [w / 2, y0 + h, 0], [-w / 2, y0 + h, 0]];
const ngon = (n: number, R: number, cy: number, start: number): Outline => Array.from({ length: n }, (_, i): Vec3 => { const a = start + (i / n) * Math.PI * 2; return [Math.cos(a) * R, cy + Math.sin(a) * R, 0]; });
const grow = (o: Outline, d: number): Outline => {
  const cx = o.reduce((s, p) => s + p[0], 0) / o.length, cy = o.reduce((s, p) => s + p[1], 0) / o.length;
  const n = o.length;
  return o.map((p, i) => {
    const a = o[(i + n - 1) % n]!, b = o[(i + 1) % n]!;
    const n0 = norm(p[1] - a[1], a[0] - p[0]), n1 = norm(b[1] - p[1], p[0] - b[0]);
    let x = n0[0] + n1[0], y = n0[1] + n1[1];
    const l = Math.hypot(x, y) || 1;
    x /= l; y /= l;
    const k = d / Math.max(0.3, x * n0[0] + y * n0[1]);
    const s = x * (p[0] - cx) + y * (p[1] - cy) >= 0 ? 1 : -1;
    return [p[0] + x * k * s, p[1] + y * k * s, 0];
  });
};
const norm = (x: number, y: number): [number, number] => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

/** Dark aluminium profile with a light tube on both faces, following a closed outline. */
function frame(k: Kit, o: Outline, light: THREE.Material, z: number, solid: boolean): void {
  const body = coat(k.ctx, '#17191c', { rough: 0.42, metal: 0.6 });
  const mid = grow(o, 0.024);
  const round = o.length > 8;
  const path = k.detail === 0 || !round ? mid : mid.filter((_, i) => i % (k.detail === 1 ? 2 : 3) === 0);
  // square profile: a four-sided pipe turned by 45 degrees looks like an extrusion
  k.at([0, 0, z], null, () => {
    square(k, body, path, 0.021);
    const t = grow(o, 0.02);
    const tp = k.detail === 0 || !round ? t : t.filter((_, i) => i % (k.detail === 1 ? 2 : 3) === 0);
    for (const s of [-1, 1]) k.at([0, 0, s * 0.0265], null, () => k.noShadow(() => k.tube(light, tp, 0.0125, { closed: true, radial: k.detail === 2 ? 14 : 8 })));
    if (k.detail === 0 && !round) for (const p of mid) k.box(coat(k.ctx, '#2a2d31', { rough: 0.35, metal: 0.7 }), [0.07, 0.07, 0.046], [p[0], p[1], 0], 0.005);
    if (solid && k.detail === 0) k.solidBar('metal', o.length > 16 ? mid.filter((_, i) => i % 2 === 0) : mid, 0.046, 0.076, true);
  });
}
function square(k: Kit, m: THREE.Material, path: Outline, h: number): void {
  const n = path.length;
  const inner = grow(path, -h), outer = grow(path, h);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [a, b, c, d] = [inner[i]!, inner[j]!, outer[j]!, outer[i]!];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const f = (p: Vec3, q: Vec3, z0: number, z1: number) => (u: number, v: number): Vec3 => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, z0 + (z1 - z0) * v];
    const face = (p: Vec3, q: Vec3, r: Vec3, s: Vec3, z: number, flip: boolean) => k.cloth(m, 1, 1, (u, v) => [lerp4(p, q, r, s, u, v, 0), lerp4(p, q, r, s, u, v, 1), z], { uv: [0, 0, L, 2 * h], flip });
    face(a, b, c, d, h, area(path) < 0);
    face(a, b, c, d, -h, area(path) > 0);
    k.cloth(m, 1, 1, f(a, b, -h, h), { uv: [0, 0, L, 2 * h], flip: area(path) > 0 });
    k.cloth(m, 1, 1, f(d, c, -h, h), { uv: [0, 0, L, 2 * h], flip: area(path) < 0 });
  }
}
const area = (o: Outline): number => o.reduce((s, p, i) => { const q = o[(i + 1) % o.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
const lerp4 = (p: Vec3, q: Vec3, r: Vec3, s: Vec3, u: number, v: number, i: 0 | 1): number => (p[i] + (q[i] - p[i]) * u) * (1 - v) + (s[i] + (r[i] - s[i]) * u) * v;

function stand(k: Kit, o: Outline, y0: number): void {
  const m = coat(k.ctx, '#1b1d20', { rough: 0.5, metal: 0.4 });
  const w = Math.max(...o.map((p) => p[0]));
  const half = Math.min(w * 0.75, 1.2);
  const low = Math.min(...o.map((p) => p[1]));
  for (const s of [-1, 1]) {
    k.box(m, [0.3, 0.012, 0.62], [s * half, 0.006, 0], 0.003);
    if (k.detail === 0) k.solidBox('metal', [0.3, 0.012, 0.62], [s * half, 0.006, 0]);
    if (y0 > 0.12) {
      k.box(m, [0.05, y0, 0.05], [s * half, y0 / 2 + 0.006, 0], 0.004);
      if (k.detail === 0) k.solidBox('metal', [0.05, y0, 0.05], [s * half, y0 / 2, 0]);
      for (const z of [-1, 1]) k.rod(m, [s * half, Math.min(y0 * 0.75, 0.8), 0], [s * half, 0.015, z * 0.28], 0.01, 6);
    } else k.box(m, [0.05, Math.max(0.03, low + 0.01), 0.05], [s * half, Math.max(0.015, low / 2), 0], 0.004);
    if (k.detail < 2) k.box(rubber(k.ctx), [0.26, 0.04, 0.14], [s * half, 0.032, 0.2], 0.008);
  }
  // supply and controller with a cable to the frame
  if (k.detail < 2) {
    k.box(coat(k.ctx, '#23262a', { rough: 0.55 }), [0.16, 0.09, 0.1], [half - 0.02, 0.057, -0.2], 0.008);
    if (k.detail === 0) k.solidBox('plastic', [0.16, 0.1, 0.1], [half - 0.02, 0.05, -0.2]);
    k.tube(rubber(k.ctx), [[half, 0.06, -0.15], [half + 0.05, 0.02, -0.06], [half + 0.03, Math.max(0.06, y0 * 0.6), -0.03], [half, Math.max(0.05, y0), -0.02]], 0.004, { radial: 6 });
  }
}
function lights(k: Kit, o: Outline, p: PrefabParams, z: number, real: boolean, power: number): void {
  const l = lamp(p);
  const n = o.length;
  const step = Math.max(1, Math.round(n / 4));
  let len = 0;
  for (let i = 0; i < n; i++) len += Math.hypot(o[(i + 1) % n]![0] - o[i]![0], o[(i + 1) % n]![1] - o[i]![1]);
  const each = (l.k * power * len) / Math.ceil(n / step) / 1.6;
  const cx = o.reduce((s, q) => s + q[0], 0) / n, cy = o.reduce((s, q) => s + q[1], 0) / n;
  for (let i = 0; i < n; i += step) {
    const a = o[i]!, b = o[(i + 1) % n]!;
    // slightly towards the centre, so that a probe never sits inside the profile
    const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
    k.light({ type: 'point', pos: [x + (cx - x) * 0.12, y + (cy - y) * 0.12, z], color: l.color, intensity: each, range: 9, bake: true });
  }
  if (real) k.light({ type: 'point', pos: [cx, cy, z], color: l.color, intensity: (l.k * power * len) / 4, range: 9, bake: false, realtime: true });
}

const RAISE = num('raise', 'Height above ground (m)', 'Yerden yükseklik (m)', 0.1, 0.03, 12, 0.05);

export const LED: PrefabDef[] = [
  {
    id: 'gate_led_rect', name: { en: 'LED gate', tr: 'LED kapı' }, category: 'gate', tags: ['gate', 'led', 'night', 'light'],
    params: [num('width', 'Width (m)', 'Genişlik (m)', 1.52, 0.5, 6, 0.02), num('height', 'Height (m)', 'Yükseklik (m)', 1.52, 0.5, 6, 0.02), RAISE, num('levels', 'Levels', 'Kat sayısı', 1, 1, 4, 1), ...ledParams('#19c8ff', '#0a2bff')],
    build(ctx, p) {
      const k = new Kit(ctx);
      const w = N(p, 'width'), h = N(p, 'height'), y0 = N(p, 'raise'), n = Math.round(N(p, 'levels'));
      const light = tubeMaterial(ctx, p);
      k.lods(() => { for (let i = 0; i < n; i++) frame(k, rect(w, h, y0 + i * (h + 0.1)), light, 0, true); stand(k, rect(w, h, y0), y0); }, 18, 60);
      for (let i = 0; i < n; i++) { const o = rect(w, h, y0 + i * (h + 0.1)); lights(k, o, p, 0, i === 0, 1); k.opening([0, y0 + i * (h + 0.1) + h / 2, 0], [w, h]); }
      return k.finish();
    },
  },
  {
    id: 'gate_led_hex', name: { en: 'LED hexagon', tr: 'LED altıgen' }, category: 'gate', tags: ['gate', 'led', 'night', 'light'],
    params: [num('size', 'Inner width (m)', 'İç genişlik (m)', 1.7, 0.5, 6, 0.05), RAISE, ...ledParams('#ff3ea5', '#6a1bff', 'duo')],
    build(ctx, p) {
      const k = new Kit(ctx);
      const s = N(p, 'size'), R = s / Math.sqrt(3), y0 = N(p, 'raise');
      const o = ngon(6, R, y0 + s / 2, 0);
      const light = tubeMaterial(ctx, p);
      k.lods(() => { frame(k, o, light, 0, true); stand(k, o.map((q) => [q[0] * 0.6, q[1], 0] as Vec3), y0); }, 18, 60);
      lights(k, o, p, 0, true, 1);
      k.opening([0, y0 + s / 2, 0], [R * 1.62, s * 0.94]);
      return k.finish();
    },
  },
  {
    id: 'gate_led_circle', name: { en: 'LED ring', tr: 'LED halka' }, category: 'gate', tags: ['gate', 'led', 'night', 'light'],
    params: [num('size', 'Inner diameter (m)', 'İç çap (m)', 1.7, 0.5, 6, 0.05), RAISE, ...ledParams('#38ff7a', '#0a9c6a')],
    build(ctx, p) {
      const k = new Kit(ctx);
      const d = N(p, 'size'), y0 = N(p, 'raise');
      const o = ngon(48, d / 2, y0 + d / 2, Math.PI / 48);
      const light = tubeMaterial(ctx, p);
      k.lods(() => { frame(k, o, light, 0, true); stand(k, [[-d * 0.3, y0 + d * 0.1, 0], [d * 0.3, y0 + d * 0.1, 0]], y0 + d * 0.1); }, 18, 60);
      lights(k, o, p, 0, true, 1);
      k.opening([0, y0 + d / 2, 0], [d * 0.92, d * 0.92]);
      return k.finish();
    },
  },
  {
    id: 'tunnel_led', name: { en: 'LED tunnel', tr: 'LED tünel' }, category: 'gate', tags: ['gate', 'led', 'night', 'light', 'tunnel'],
    params: [
      select('shape', 'Shape', 'Şekil', 'hex', [['rect', 'Square', 'Kare'], ['hex', 'Hexagon', 'Altıgen'], ['circle', 'Round', 'Yuvarlak'], ['arch', 'Arch', 'Kemer']]),
      num('size', 'Inner size (m)', 'İç ölçü (m)', 2.2, 1, 8, 0.1), num('length', 'Length (m)', 'Uzunluk (m)', 7.2, 2, 60, 0.4), num('spacing', 'Ring spacing (m)', 'Halka aralığı (m)', 1.2, 0.6, 5, 0.1),
      bool('rails', 'Light rails along the tunnel', 'Tünel boyunca ışık şeritleri', true), RAISE, ...ledParams('#19c8ff', '#7a18ff', 'chase'),
    ],
    build(ctx, p) {
      const k = new Kit(ctx);
      const s = N(p, 'size'), y0 = N(p, 'raise'), L = N(p, 'length');
      const n = Math.max(2, Math.round(L / N(p, 'spacing')) + 1);
      const shape = S(p, 'shape');
      const o: Outline = shape === 'rect' ? rect(s, s, y0) : shape === 'hex' ? ngon(6, s / Math.sqrt(3), y0 + s / 2, 0) : shape === 'circle' ? ngon(32, s / 2, y0 + s / 2, Math.PI / 32)
        : [[-s / 2, y0, 0], [s / 2, y0, 0], ...Array.from({ length: 13 }, (_, i): Vec3 => { const a = (i / 12) * Math.PI; return [Math.cos(a) * (s / 2), y0 + s / 2 + Math.sin(a) * (s / 2), 0]; })];
      const light = tubeMaterial(ctx, p);
      const zAt = (i: number) => L / 2 - (i / (n - 1)) * L;
      k.lods(() => {
        for (let i = 0; i < n; i++) frame(k, o, light, zAt(i), true);
        const m = coat(ctx, '#1b1d20', { rough: 0.45, metal: 0.5 });
        const g = grow(o, 0.06);
        const corners = shape === 'circle' ? [2, 13, 18, 29] : shape === 'arch' ? [0, 1, 5, 10] : g.map((_, i) => i);
        for (const c of corners) {
          const q = g[c]!;
          k.rod(m, [q[0], q[1], -L / 2], [q[0], q[1], L / 2], 0.018, 8);
          if (k.detail === 0) k.solidRod('metal', [q[0], q[1], -L / 2], [q[0], q[1], L / 2], 0.018);
          if (B(p, 'rails') && q[1] > y0 + 0.02) { const t = grow(o, 0.03)[c]!; k.noShadow(() => k.rod(light, [t[0], t[1], L / 2], [t[0], t[1], -L / 2], 0.009, 8, { caps: false })); }
        }
        const low = Math.min(...o.map((q) => q[1]));
        for (let i = 0; i < n; i += Math.max(1, Math.round(2.4 / (L / (n - 1))))) for (const sx of [-1, 1]) {
          const x = sx * s * 0.3;
          k.box(m, [0.24, 0.012, 0.24], [x, 0.006, zAt(i)], 0.003);
          k.rod(steel(ctx), [x, 0.01, zAt(i)], [x, Math.max(0.03, low - 0.02), zAt(i)], 0.016, 8);
        }
      }, 26, 80);
      const every = Math.max(1, Math.round(n / 6));
      for (let i = 0; i < n; i += every) lights(k, o, p, zAt(i), i === 0 || i + every >= n, 1.1 * every * 0.6);
      const c = y0 + s / 2;
      const size: [number, number] = shape === 'rect' ? [s, s] : [s * 0.93, s * 0.93];
      k.opening([0, c, L / 2], size);
      k.opening([0, c, -L / 2], size);
      return k.finish();
    },
  },
];
