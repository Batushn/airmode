// Pieces that only the frozen power station has: cooling towers that are being torn down, coal transfer tower, water mains, transformer,
// and snow on everything the industrial, race and urban kits already know (prefab ids with `cold_` in front).
import * as THREE from 'three';
import type { PrefabDef } from '../../core/types';
import { bool, num, prefab, seed } from '../../world/prefabs/industrial/define';
import { clamp, DEG, lerp, smooth, type Kit, type P2, type P3 } from '../../world/prefabs/industrial/kit';
import { INDUSTRIAL } from '../../world/prefabs/industrial/index';
import { concFloor, corr, corrRust, dist, footing, glazing, jagged, ladder, railing, rebar, rubble, sheets, sign, streaks, TEX } from '../../world/prefabs/industrial/parts';
import { RACE_PREFABS } from '../../world/prefabs/race/index';
import { getPrefab, registerPrefabs } from '../../world/prefabs/registry';
import '../../world/prefabs/urban/index';
import '../alpine-dive/prefabs';
import { extend, swap } from '../../world/vegetation/foliage';
import { INDOORS } from './plan';

const TAU = Math.PI * 2;
/** The scans are khaki; sixty winters of soot and rain are grey. The stains of the towers are their own, so the material hardly varies. */
const shell = (k: Kit, s: number): Kit => k.tex('concrete_slab_wall', { variation: 0.14 }, [0.77 * s, 0.87 * s, 1.01 * s]);
const conc = (k: Kit, s = 1): Kit => k.tex('concrete_wall_008', { variation: 0.22, overlay: { texture: 'damaged_concrete_floor', amount: 0.3, scale: 3.1 } }, [0.84 * s, 0.85 * s, 1.14 * s]);

// ───────── snow

const f = (v: number): string => v.toFixed(2);
const ROOFS = INDOORS.map(([a, b]) => `capIn = max(capIn, step(${f(a[0])}, vAmPos.x) * step(vAmPos.x, ${f(b[0])}) * step(vAmPos.y, ${f(b[1])}) * step(${f(a[2])}, vAmPos.z) * step(vAmPos.z, ${f(b[2])}));`).join('\n');
const frosts = new WeakMap<THREE.Material, THREE.Material>(), bare = new WeakSet<THREE.Material>();
/**
 * Copy of a world material with settled snow on everything that looks up and rime on walls that face the wind, except under the roofs of this map.
 * Decals and wire mesh under snow vanish instead of lying on top of it.
 */
export function frosted<T extends THREE.Material>(m: T): T {
  const s = m as unknown as THREE.MeshStandardMaterial;
  if (!s.isMeshStandardMaterial || bare.has(m) || (s.emissiveIntensity > 0.5 && s.emissive.getHex() !== 0)) return m;
  const hit = frosts.get(m);
  if (hit) return hit as T;
  const c = m.clone() as T;
  extend(c, `cold-towers${m.transparent ? '-t' : ''}`, (q) => {
    q.fragmentShader = swap(q.fragmentShader, '#include <lights_physical_fragment>', /* glsl */ `
      {
        float capIn = 0.0;
        ${ROOFS}
        vec3 capN = transformNormalByInverseViewMatrix(normal, viewMatrix), capG = transformNormalByInverseViewMatrix(nonPerturbedNormal, viewMatrix);
        float capA = texture(amNoise, vAmPos.xz / 3.3 + vAmPos.y * 0.11).r, capB = texture(amNoise, vAmPos.xz / 0.61 + vAmPos.y * 0.4).g;
        float capM = smoothstep(0.34, 0.5, dot(capN, vec3(-0.14, 0.97, -0.1)) + (capA - 0.5) * 0.4 + (capB - 0.5) * 0.3);
        // Across the wind, so that nothing is stretched on the faces that catch the rime
        vec2 capW = vec2(vAmPos.x * 0.5 - vAmPos.z * 0.86, vAmPos.y);
        float capR = texture(amNoise, capW / 71.0).b * 0.62 + texture(amNoise, capW / 23.0 + 0.37).r * 0.38;
        // Nothing stays on steep walls, whatever their normal map says
        capM *= smoothstep(0.42, 0.62, capG.y);
        capM = max(capM, smoothstep(0.35, 0.95, dot(capG, vec3(-0.86, 0.12, -0.5))) * smoothstep(0.38, 0.8, capR) * 0.55) * (1.0 - capIn);
        ${m.transparent ? 'diffuseColor.a *= 1.0 - capM;' : /* glsl */ `
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.70, 0.735, 0.79) * (0.9 + 0.16 * capB), capM);
        roughnessFactor = mix(roughnessFactor, 0.66, capM);
        metalnessFactor *= 1.0 - capM;
        normal = normalize(mix(normal, nonPerturbedNormal, capM * 0.6));`}
      }
      #include <lights_physical_fragment>`);
  });
  frosts.set(m, c);
  return c;
}
/** The same prefab after a winter outside. */
const winter = (d: PrefabDef, id = `cold_${d.id}`): PrefabDef => ({
  id, name: { en: `${d.name.en} in snow`, tr: `${d.name.tr} (karlı)` }, category: d.category, tags: ['snow', ...(d.tags ?? [])], params: d.params, needs: d.needs,
  build(ctx, p) { const r = d.build(ctx, p); return { ...r, parts: r.parts.map((q) => ({ ...q, material: frosted(q.material) })) }; },
});

// ───────── cooling tower

/** Shell of a hyperbolic tower of height H on legs of height h0. */
export function profile(H: number, h0: number): { r: (y: number) => number; t: (y: number) => number; foot: number } {
  const rt = H * 0.235, yt = H * 0.74, rb = H * 0.4, c = (yt - h0) / Math.sqrt((rb / rt) ** 2 - 1), r = (y: number): number => rt * Math.sqrt(1 + ((y - yt) / c) ** 2);
  return { r, t: (y) => lerp(0.75, 0.3, smooth(h0, h0 + H * 0.15, y)), foot: r(0) };
}
export const TOWER_LEGS = 9.5, PORTAL = 9;

const tower = prefab({
  id: 'gutted_cooling_tower', en: 'Cooling tower, half demolished', tr: 'Yıkımı süren soğutma kulesi', cat: 'industrial', tags: ['large', 'dive', 'concrete', 'snow', 'gap'],
  params: [num('height', 'Height (m)', 'Yükseklik (m)', 95, 50, 150, 5), num('p1', '1st portal (deg, -1 none)', '1. giriş (derece, -1 yok)', 0, -1, 360), num('p2', '2nd portal (deg, -1 none)', '2. giriş (derece, -1 yok)', -1, -1, 360),
    num('h1', '1st hole (deg, -1 none)', '1. delik (derece, -1 yok)', -1, -1, 360), num('h2', '2nd hole (deg, -1 none)', '2. delik (derece, -1 yok)', -1, -1, 360), num('hy', 'Height of the holes (m)', 'Delik yüksekliği (m)', 34, 16, 90), num('hr', 'Size of the holes (m)', 'Delik yarıçapı (m)', 7, 3, 12, 0.5),
    num('notch', 'Broken rim (deg, -1 none)', 'Yıkık kenar (derece, -1 yok)', -1, -1, 360), num('depth', 'Depth of the break (m)', 'Yıkık derinliği (m)', 60, 10, 90), num('wide', 'Width of the break (deg)', 'Yıkık genişliği (derece)', 130, 30, 200),
    bool('bands', 'Red bands', 'Kırmızı bantlar', true), bool('lights', 'Warning lights', 'Uyarı ışıkları', true), seed(1)],
  tex: [...TEX.conc, ...TEX.slab, ...TEX.floor, ...TEX.gravel],
  build(k, p) {
    const H = p.n('height'), h0 = TOWER_LEGS, { r, t: th, foot: R0 } = profile(H, h0), uvR = H * 0.27;
    const portals = [p.n('p1'), p.n('p2')].filter((a) => a >= 0), holes = [p.n('h1'), p.n('h2')].filter((a) => a >= 0), nd = p.n('notch'), depth = Math.min(p.n('depth'), H - h0 - 8), hy = p.n('hy'), hr = p.n('hr');
    k.solid = 'concrete';
    // Vertical stains, darker towards the rim
    const st = Array.from({ length: 96 }, () => k.r(0, 1) ** 2);
    const run = (a: number, y: number, d: number): number => { const i = ((Math.round((a / TAU) * 96) % 96) + 96) % 96, q = (H - y) / (H - h0); return 1 - d * st[i]! * (1 - smooth(0.15 + st[(i * 7) % 96]! * 0.7, 1, q)) - d * 0.3 * Math.exp(-(y - h0) / 3); };
    type Edge = (i: number) => number;
    /** Part of the shell between two angles: outside, inside. The edges are given per column so that both skins and the break between them meet. */
    const skin = (a0: number, a1: number, nu: number, nv: number, lo: Edge, hi: Edge): void => {
      shell(k, 0.98);
      k.grid(nu, nv, (u, v) => { const i = Math.round((1 - u) * nu), a = lerp(a0, a1, i / nu), y = lerp(lo(i), hi(i), v), q = r(y); return [Math.cos(a) * q, y, Math.sin(a) * q]; },
        { uv: (u, v) => { const i = Math.round((1 - u) * nu); return [-lerp(a0, a1, i / nu) * uvR, lerp(lo(i), hi(i), v)]; }, shade: (u, v) => { const i = Math.round((1 - u) * nu); return run(lerp(a0, a1, i / nu), lerp(lo(i), hi(i), v), 0.4); } });
      k.grid(nu, nv, (u, v) => { const i = Math.round(u * nu), a = lerp(a0, a1, i / nu), y = lerp(lo(i), hi(i), v), q = r(y) - th(y); return [Math.cos(a) * q, y, Math.sin(a) * q]; },
        { uv: (u, v) => { const i = Math.round(u * nu); return [lerp(a0, a1, i / nu) * uvR, lerp(lo(i), hi(i), v)]; }, shade: (u, v) => { const i = Math.round(u * nu); return 0.8 * run(lerp(a0, a1, i / nu) + 1, lerp(lo(i), hi(i), v), 0.55); } });
    };
    /** Broken concrete between the skins along an edge, with bars that stick out. */
    const broken = (a0: number, a1: number, nu: number, y: Edge, side: 1 | -1): void => {
      conc(k, 1.1).grid(nu, 1, (u, v) => { const i = Math.round(u * nu), a = lerp(a0, a1, i / nu), q = r(y(i)) - v * th(y(i)); return [Math.cos(a) * q, y(i), Math.sin(a) * q]; }, { back: true, solid: false });
      k.detail(130, () => { k.rust(1); for (let i = 1; i < nu * 3; i++) { if (k.chance(0.3)) continue; const c = Math.min(nu - 0.01, i / 3), j = Math.floor(c), e = lerp(y(j), y(j + 1), c - j), a = lerp(a0, a1, c / nu), q = r(e) - th(e) * k.r(0.2, 0.8), l = k.r(0.4, 1.7), s = k.r(-0.5, 0.5); k.hit(null, () => k.tube([[Math.cos(a) * q, e - side * 0.2, Math.sin(a) * q], [Math.cos(a) * q + s * 0.2, e + side * l * 0.6, Math.sin(a) * q], [Math.cos(a) * (q + s) + s * 0.3, e + side * l, Math.sin(a) * (q - s)]], 0.022, 4)); } });
    };
    // Zones of the shell: holes and the break take their share of the circle, plain wall fills the rest
    const zones: { a: number; w: number; make: () => void }[] = [];
    for (const deg of holes) {
      const a = deg * DEG, w = hr / r(hy), n = 24, j0 = Array.from({ length: n + 1 }, () => k.r(0.72, 1.12)), j1 = Array.from({ length: n + 1 }, () => k.r(0.72, 1.12));
      const e = (i: number) => Math.sqrt(Math.max(0, 1 - (2 * i / n - 1) ** 2)) * hr * 1.12, lo: Edge = (i) => hy - e(i) * j0[i]!, hi: Edge = (i) => hy + e(i) * j1[i]!;
      zones.push({ a, w, make: () => { skin(a - w - 0.004, a + w + 0.004, n, 7, () => h0, lo); skin(a - w - 0.004, a + w + 0.004, n, 13, hi, () => H); broken(a - w, a + w, n, lo, 1); broken(a - w, a + w, n, hi, -1); } });
      const q = r(hy), slope = Math.atan2(r(hy - 2) - r(hy + 2), 4) / DEG;
      for (const s of [0, 180]) k.opening(Math.cos(a) * q, hy, Math.sin(a) * q, hr * 1.5, hr * 1.5, 90 - deg + s, s ? slope : -slope);
      // What was knocked out lies at the foot
      for (const [d, s] of [[R0 + 6, 5], [R0 - 9, 4]] as const) rubble(k, Math.cos(a) * d, 0.05, Math.sin(a) * d, s, 1.3, { n: 46, bricks: false });
    }
    if (nd >= 0) {
      const a = nd * DEG, w = (p.n('wide') / 2) * DEG, n = 56, step = Array.from({ length: n + 1 }, () => k.r(-1, 1));
      // Panels broke off in steps: steep flanks with ledges, an uneven bottom
      const hi: Edge = (i) => { const d = Math.abs((i / n) * 2 - 1), s = 1 - smooth(0.3, 1, d) ** 0.8, ledge = Math.round(s * 6) / 6; return H - depth * clamp(lerp(s, ledge, 0.55) + step[i]! * 0.055 * (i > 0 && i < n ? 1 : 0), 0, 1.04) * (i > 0 && i < n ? 1 : 0); };
      zones.push({ a, w, make: () => { skin(a - w - 0.004, a + w + 0.004, n, 20, () => h0, hi); broken(a - w, a + w, n, hi, 1); } });
      const yo = H - depth + 11, q = r(yo); for (const s of [0, 180]) k.opening(Math.cos(a) * q, yo, Math.sin(a) * q, 16, 14, 90 - nd + s);
      for (let i = 0; i < 5; i++) { const b = a + (i - 2) * 0.17 + k.r(-0.05, 0.05), d = R0 + k.r(5, 11), s = k.r(4.5, 7.5); rubble(k, Math.cos(b) * d, 0, Math.sin(b) * d, s, s * 0.36, { n: 60, bricks: false }); }
      for (let i = 0; i < 4; i++) { const b = a + (i - 1.5) * 0.24, d = R0 - k.r(9, 15), s = k.r(4, 6); rubble(k, Math.cos(b) * d, 0.05, Math.sin(b) * d, s, s * 0.3, { n: 44, bricks: false }); }
      // Pieces of the shell as they came down
      for (let i = 0; i < 9; i++) { const b = a + k.r(-0.55, 0.55), out = i < 6, d = out ? R0 + k.r(4, 14) : R0 - k.r(8, 16), rx = k.r(1.8, 4), ry = k.r(1.4, 2.6); k.at(Math.cos(b) * d, k.r(0.5, 1.5), Math.sin(b) * d, () => { shell(k, 0.86).poly(jagged(k, 0, 0, rx, ry, 11, 0.4), [], 0.38); rebar(k, [rx * 0.6, 0.2, 0], [0.9, 0.3, 0.1], 1.5, 5, [0, ry, 0], 0.8); }, k.r(0, 360), k.r(-75, -30), k.r(-20, 20)); }
    }
    zones.sort((x, y) => x.a - y.a);
    const rest = zones.length ? zones.map((z, i) => { const next = zones[(i + 1) % zones.length]!; return [z.a + z.w, next.a - next.w + (i === zones.length - 1 ? TAU : 0)] as const; }) : [[0, TAU] as const];
    for (const z of zones) z.make();
    for (const [a0, a1] of rest) if (a1 - a0 > 0.02) skin(a0, a1, Math.max(3, Math.round((a1 - a0) / TAU * 84)), 21, () => h0, () => H);
    // Ring beam above the legs
    conc(k, 1).lathe([[r(h0) - th(h0) - 0.05, h0], [r(h0) + 0.14, h0], [r(h0) + 0.14, h0 + 0.9], [r(h0 + 0.9), h0 + 1]], 84, { crease: 10 }); k.lathe([[r(h0) + 0.14, h0], [r(h0) - th(h0) - 0.1, h0]], 84, { inside: true });
    // Rim with walkway, railing and paint where it still stands
    const rim = nd >= 0 ? [nd * DEG + (p.n('wide') / 2) * DEG, nd * DEG - (p.n('wide') / 2) * DEG + TAU] as const : [0, TAU] as const, part = (rim[1] - rim[0]) / TAU, seg = Math.round(84 * part);
    conc(k, 1).lathe([[r(H) - 0.35, H - 0.5], [r(H) + 0.9, H - 0.35], [r(H) + 0.9, H], [r(H) - 0.4, H], [r(H) - 0.4, H - 0.6]], seg, { crease: 5, solidSeg: Math.round(40 * part), a0: rim[0], a1: rim[1] });
    railing(k, Array.from({ length: seg / 2 + 1 | 0 }, (_, i): P3 => { const a = lerp(rim[0], rim[1], i / (seg / 2 | 0)); return [Math.cos(a) * (r(H) + 0.8), H, Math.sin(a) * (r(H) + 0.8)]; }), { every: 2.6, toe: false, css: '#9aa0a0', wear: 0.4, far: 120 });
    if (p.b('bands')) k.hit(null, () => { for (const [y0, y1] of [[H - 5.5, H - 1], [H - 14.5, H - 10], [H - 23.5, H - 19]]) k.matte('#9c3426', 0.75).lathe(Array.from({ length: 4 }, (_, i): P2 => { const y = lerp(y0!, y1!, i / 3); return [r(y) + 0.045, y]; }), seg, { a0: rim[0], a1: rim[1], shade: (a, y) => run(a, y, 0.5) }); });
    // Diagonal legs, left out where the machines drive in
    const n = Math.round((R0 * TAU) / 5.6), half = PORTAL / 2, clear = (a: number, m: number) => portals.every((q) => { let d = Math.abs(a - q * DEG) % TAU; d = Math.min(d, TAU - d); return d * R0 > half + m; });
    conc(k, 0.95);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU; let any = false;
      for (const s of [-1, 1]) { const b = ((i + s * 0.5) / n) * TAU, m = (a + b) / 2, R1 = r(h0) - 0.35; if (!clear(m, 1.7)) continue; any = true; k.shade(k.r(0.85, 1)).cyl([Math.cos(a) * R0, 0.2, Math.sin(a) * R0], [Math.cos(b) * R1, h0 + 0.1, Math.sin(b) * R1], 0.56, 0.56, 10); }
      if (any && clear(a, 1)) k.at(Math.cos(a) * R0, 0, Math.sin(a) * R0, () => { k.box(0, 0.25, 0, 1.5, 0.9, 1.5, { bevel: 0.05 }); }, 90 - a / DEG);
    }
    for (const [i, q] of portals.entries()) {
      const a = q * DEG, m = (R0 + r(h0)) / 2;
      k.at(Math.cos(a) * m, 0, Math.sin(a) * m, () => {
        conc(k, 1.05); for (const s of [-1, 1]) { k.box(s * (half + 0.6), h0 / 2, 0, 1.2, h0, 3.6, { bevel: 0.05 }); k.detail(170, () => k.at(0, 0, 1.8, () => { for (let j = 0; j < 5; j++) k.decal('hazard', s * (half + 0.6), 0.9 + j * 0.28, 1.12, 0.28); k.decal('streak0', s * (half + 0.6), h0 - 2.4, 1.1, 2.6, { alpha: 0.7 }); })); }
        k.box(0, h0 - 0.65, 0, PORTAL + 2.4, 1.3, 3.6, { bevel: 0.05 });
        for (const s of [0, 180]) k.at(0, 0, 0, () => { k.detail(260, () => { k.decal((['n1', 'n2'] as const)[i]!, 0, h0 - 0.66, 1.05, 1.05, { z: 1.82, tint: '#c98a1c' }); }); streaks(k, -half, half, h0 - 0.1, 1.2, { z: 1.81, density: 0.8 }); k.opening(0, (h0 - 1.3) / 2 + 0.1, 0, PORTAL - 0.4, h0 - 1.9); }, s);
      }, 90 - q);
    }
    if (nd < 0) k.opening(0, H, 0, r(H) * 1.6, r(H) * 1.6, 0, -90);
    // Basin: rim with gaps at the portals, floor, frozen puddles, stump of the riser
    concFloor(k, 0.62).cyl([0, -0.3, 0], [0, 0.08, 0], R0 + 2.2, R0 + 2.2, 56, { capB: true });
    const gaps = [...portals].sort((x, y) => x - y).map((q) => q * DEG), g = (half + 1.2) / R0;
    for (const [i, a] of (gaps.length ? gaps : [0]).entries()) { const b = gaps.length ? gaps[(i + 1) % gaps.length]! + (i === gaps.length - 1 ? TAU : 0) : TAU, a0 = gaps.length ? a + g : 0, a1 = gaps.length ? b - g : TAU; conc(k, 0.95).lathe([[R0 + 2.2, -0.2], [R0 + 2.2, 0.8], [R0 + 1.95, 0.8], [R0 + 1.95, 0]], Math.max(4, Math.round(64 * (a1 - a0) / TAU)), { crease: 5, solidSeg: Math.max(3, Math.round(40 * (a1 - a0) / TAU)), a0, a1 }); }
    conc(k, 0.95).lathe([[2.2, 0], [2.2, 4.6], [1.85, 4.7], [1.85, 0]], 24, { crease: 5 }); rebar(k, [0, 4.6, 0], [0, 1, 0], 1.6, 10, [3.6, 0, 0.5], 0.3);
    const ice = k.ctx.plain({ color: '#5d727c', roughness: 0.1, metalness: 0 }); bare.add(ice);
    k.hit(null, () => { for (let i = 0; i < 5; i++) { const a = k.r(0, TAU), d = k.r(9, R0 * 0.72), q = k.r(3, 7.5), o = k.r(0, 6); k.use(ice).at(Math.cos(a) * d, 0.088 + i * 0.003, Math.sin(a) * d, () => k.poly(Array.from({ length: 26 }, (_, j): P2 => { const b = (j / 26) * TAU, s = q * (0.72 + 0.2 * Math.sin(b * 2 + o) + 0.12 * Math.sin(b * 5 + o * 2)); return [Math.cos(b) * s, Math.sin(b) * s * 0.7]; }), [], 0.002, { back: false, side: false }), 0, -90); } });
    k.detail(500, () => { for (let i = 0; i < 26; i++) { const top = k.chance(0.7), y = top ? H - 0.6 : k.r(0.4, 0.9) * H, w = k.r(3, 7), a = k.r(rim[0], rim[1]); k.wrap(k.pick(['streak0', 'streak1', 'streak0', 'leak']), (q) => r(q) + 0.05, a, y, w, H * k.r(0.12, 0.4), { alpha: top ? 0.6 : 0.4, rows: 5, seg: 4, flipX: k.chance(0.5), fade: !top }); } });
    if (p.b('lights')) for (let i = 0; i < 6; i++) { const a = lerp(rim[0], rim[1], (i + 0.5) / 6); k.use(k.s.lamp('#ff2a1a', 6)).hit(null, () => k.box(Math.cos(a) * (r(H) + 0.9), H + 1.25, Math.sin(a) * (r(H) + 0.9), 0.35, 0.4, 0.35, { bevel: 0.05 })); }
    // Ladder up the shell, on the side that stands
    const la = (rim[0] + rim[1]) / 2 + 0.35, ys = Array.from({ length: 13 }, (_, i) => lerp(h0 + 1, H - 0.6, i / 12));
    if (!holes.some((q) => Math.abs(((la / DEG - q + 540) % 360) - 180) < 20)) for (let i = 0; i < 12; i++) { const a: P3 = [0, ys[i]!, r(ys[i]!) + 0.2], b: P3 = [0, ys[i + 1]!, r(ys[i + 1]!) + 0.2]; k.at(0, 0, 0, () => { k.steel('#7e8583', 0.5); for (const s of [-0.25, 0.25]) k.hit(null, () => k.beam([s, a[1], a[2]], [s, b[1], b[2]], 0.05, 0.05)); k.detail(110, () => { const d = dist(a, b); for (let q = 0; q < d / 0.35; q++) { const t = (q * 0.35) / d; k.box(0, lerp(a[1], b[1], t), lerp(a[2], b[2], t), 0.5, 0.025, 0.025); } }); }, 90 - la / DEG); }
  },
});

// ───────── coal handling and pipes

/** Corner tower of the coal conveyors. The upper floors are clad, the ground floor is open. Belts enter at +z and leave at -x. */
const transfer = prefab({
  id: 'transfer_tower', en: 'Conveyor transfer tower', tr: 'Bant aktarma kulesi', cat: 'industrial', tags: ['coal', 'tower', 'gap'],
  params: [num('height', 'Height (m)', 'Yükseklik (m)', 23, 14, 40), num('belt', 'Belts at (m)', 'Bant yüksekliği (m)', 15, 8, 30), seed(1)], tex: [...TEX.conc, ...TEX.floor, ...TEX.corr, ...TEX.corrRust, ...TEX.roofing],
  build(k, p) {
    const H = p.n('height'), yb = p.n('belt'), W = 8.4, h = W / 2, y0 = 5.6;
    k.solid = 'concrete'; concFloor(k, 0.8).box(0, -0.1, 0, W + 2, 0.4, W + 2, { bevel: 0.03 });
    k.hit('metal', () => {
      for (const x of [-h, 0, h]) for (const z of [-h, h]) { if (x === 0 && z > 0) continue; k.steel('#5d6b66', 0.5).ibeam([x, 0.1, z], [x, H, z], 0.4, 0.32, [1, 0, 0]); }
      for (const y of [y0, yb - 2.4, H]) { for (const s of [-1, 1]) { k.ibeam([-h, y, s * h], [h, y, s * h], 0.4, 0.2); k.ibeam([s * h, y, -h], [s * h, y, h], 0.4, 0.2); } }
      for (const s of [-1, 1]) { k.beam([s * h, 0.3, -h], [s * h, y0, h], 0.12); }
      k.steel('#6a7072', 0.5).box(0, yb - 2.2, 0, W, 0.08, W); 
      // Chute between the belts
      k.steel('#77706a', 0.6).box(0, yb - 1, 0.4, 2.6, 2.4, 2.6, { bevel: 0.05 }); k.cyl([0, y0, 0.4], [0, yb - 2.2, 0.4], 0.8, 1.2, 4); k.steel('#77706a', 0.6).box(0, y0 - 0.4, 0.4, 1.4, 1.4, 1.4, { bevel: 0.04 });
    });
    for (const [q, yaw] of [[0, 0], [1, 90], [2, 180], [3, -90]] as const) k.at(0, 0, 0, () => k.at(0, 0, h + 0.22, () => {
      const belt = q === 0 || q === 3;
      sheets(k, -h - 0.2, y0, W + 0.4, H - y0, { sw: 1.05, sh: (H - y0) / 4, missing: 0.05, loose: 0.05, surface: (s) => (s.chance(0.3) ? corrRust(s, 0.95) : corr(s, 0.9)), skip: (x, y) => (belt && Math.abs(x) < 1.7 && y > yb - 2.6 && y < yb + 3.4) || (!belt && Math.abs(x) < 1.6 && y > yb - 1 && y < yb + 3) });
      if (!belt) glazing(k, -1.6, yb - 1.6, 3.2, 4, 4, 4, { broken: 0.5, css: '#5f6b66', far: 160, z: 0.05 });
      streaks(k, -h, h, H, 5, { rust: true, z: 0.06, density: 0.8 });
    }), yaw);
    k.hit('metal', () => { corr(k, 0.85); for (const s of [1, -1]) k.at(0, H + 0.75, s * h / 2 + s * 0.1, () => k.box(0, 0, 0, W + 1, 0.06, h * 1.12), 0, s * 14); });
    k.at(h + 0.3, 0, 1.6, () => ladder(k, 0, 0.2, H, 0, { cage: true, far: 160 }), 90);
    k.at(0, 0, h + 0.3, () => sign(k, 'danger', -2.6, 6.6, 0.8, 0.05));
    k.opening(0, y0 / 2, 0, W - 1.4, y0 - 1.6, 0); k.opening(0, y0 / 2, 0, W - 3, y0 - 1.6, 90);
  },
});

/** Cooling water mains on their way to the towers: 2.4 m steel pipes on saddles. One is whole, the other one has been cut open. */
const mains = prefab({
  id: 'water_mains', en: 'Cooling water mains', tr: 'Soğutma suyu ana boruları', cat: 'industrial', tags: ['pipes', 'gap', 'tunnel'],
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 60, 12, 120), num('radius', 'Inner radius (m)', 'İç yarıçap (m)', 1.35, 0.6, 2, 0.05), num('cut', 'Missing piece (m)', 'Kesik parça (m)', 9, 0, 40), seed(1)], tex: [...TEX.conc],
  build(k, p) {
    const L = p.n('length'), R = p.n('radius'), cut = p.n('cut'), y = R + 0.75, gap = R * 2 + 1.1;
    for (const [i, z] of [-gap / 2, gap / 2].entries()) {
      const runs: [number, number][] = i && cut > 0 ? [[-L / 2, L * 0.12 - cut / 2], [L * 0.12 + cut / 2, L / 2]] : [[-L / 2, L / 2]];
      for (const [a, b] of runs) k.hit('metal', () => {
        const m = Math.max(1, Math.round((b - a) / 6));
        // The axis of the lathe is y: turned, y runs along -x
        k.at(0, y, z, () => {
          for (let j = 0; j < m; j++) { const s = lerp(a, b, j / m), e = lerp(a, b, (j + 1) / m); k.steel(k.pick(['#6f7f7a', '#768680', '#6a7873']), k.r(0.35, 0.6)).lathe([[R + 0.07, -e], [R + 0.07, -s]], 28, { solidSeg: 14 }); k.steel('#4a3c33', 0.95).lathe([[R, -e], [R, -s]], 28, { inside: true, solidSeg: 14 }); }
          k.steel('#59645f', 0.6); for (let j = 0; j <= m; j++) { const s = lerp(a, b, j / m), e = j === 0 || j === m ? 0.02 : 0.05; k.lathe([[R + 0.06, -s - e], [R + 0.2, -s - e], [R + 0.2, -s + e], [R + 0.06, -s + e]], 28, { crease: 5, solidSeg: 14 }); if (j === 0 || j === m) k.lathe([[R - 0.004, -s], [R + 0.08, -s]], 28, { solidSeg: 8 }).lathe([[R + 0.08, -s], [R - 0.004, -s]], 28, { solidSeg: 8 }); }
        }, 0, 0, 90);
        k.opening(a, y, z, R * 1.7, R * 1.7, 90); k.opening(b, y, z, R * 1.7, R * 1.7, -90);
      });
    }
    k.hit('concrete', () => { const n = Math.max(2, Math.round(L / 7)); for (let i = 0; i < n; i++) { const x = lerp(-L / 2 + 1.5, L / 2 - 1.5, i / (n - 1)); conc(k, 0.95).box(x, 0.3, 0, 0.9, 1, gap + R * 2 + 0.6, { bevel: 0.05 }); for (const z of [-gap / 2, gap / 2]) for (const s of [-1, 1]) k.box(x, 0.95, z + s * R * 0.85, 0.7, 0.8, 0.5, { bevel: 0.05 }); } });
    k.detail(150, () => { k.at(-L * 0.2, y, gap / 2 + R + 0.08, () => k.decal('graf1', 0, 0, 4.4, 2.1)); k.at(-L * 0.38, y, gap / 2 + R + 0.08, () => k.decal('n3', 0, 0, 1.2, 1.2, { tint: '#d8d5cb' })); });
  },
});

const transformer = prefab({
  id: 'transformer', en: 'Power transformer', tr: 'Güç trafosu', cat: 'industrial', tags: ['electric'],
  params: [bool('wall', 'Blast wall', 'Yangın duvarı', true), seed(1)], tex: [...TEX.conc, ...TEX.gravel],
  build(k, p) {
    k.solid = 'concrete'; conc(k, 0.9).box(0, 0.05, 0, 9, 0.5, 6.4, { bevel: 0.04 });
    if (p.b('wall')) { conc(k, 0.95).box(5.2, 2.9, 0, 0.35, 5.8, 8, { bevel: 0.04 }); k.at(5.4, 0, 0, () => { streaks(k, -4, 4, 5.8, 2.4); footing(k, -4, 4, 0, 0.8); }, 90); }
    k.hit('metal', () => {
      k.steel('#6d7873', 0.4).box(0, 2.2, 0, 5.6, 3.1, 2.5, { bevel: 0.05 }); k.box(0, 3.85, 0, 5.9, 0.2, 2.8, { bevel: 0.03 }); k.box(0, 0.5, 0, 6, 0.4, 2, { bevel: 0.02 });
      for (const s of [-1, 1]) { for (let i = 0; i < 14; i++) k.hit(null, () => k.box(-2.4 + i * 0.37, 2.1, s * 1.75, 0.06, 2.5, 0.8)); k.cbox(0, 2.1, s * 1.75, 5.2, 2.5, 0.8, 'metal'); for (const y of [0.95, 3.25]) k.cyl([-2.6, y, s * 1.75], [2.7, y, s * 1.75], 0.09, 0.09, 8); }
      k.cyl([-3.3, 5.3, -0.9], [0.6, 5.3, -0.9], 0.55, 0.55, 18, { caps: true }); for (const x of [-2.6, -0.2]) k.box(x, 4.4, -0.9, 0.16, 1.2, 0.4); k.tube([[0.2, 4.9, -0.9], [0.9, 4.6, -0.6], [1.1, 3.9, -0.4]], 0.07, 7);
      for (const [x, h] of [[-1.7, 2.1], [0, 2.1], [1.7, 2.1]] as const) { k.at(x, 3.95, 0.55, () => { k.matte('#6b3d2a', 0.05).lathe(Array.from({ length: 23 }, (_, i): P2 => [(i % 2 ? 0.2 : 0.11) * (1 - i / 60), (i / 22) * h]), 14, { crease: 5, solidSeg: 6 }); k.metal().cyl([0, h, 0], [0, h + 0.35, 0], 0.05, 0.05, 8, { capB: true }); }, 0, 12); }
    });
    k.detail(60, () => { k.at(0, 0, 2.2, () => { k.decal('voltage', 0, 2.4, 0.5, 0.5); }); k.at(-2.81, 0, 0, () => { k.steel('#8d9591', 0.2).box(0.6, 1.9, 0.08, 0.7, 1, 0.25); k.decal('danger', -0.6, 2.2, 0.5, 0.5); }, -90); });
  },
});

const own = [tower, transfer, mains, transformer].map((d) => winter(d, d.id));
/** Everything of the shared kits that stands outside on this map. */
const SNOWED = ['power_station', 'hangar', 'chimney', 'concrete_frame', 'factory_hall', 'brick_warehouse', 'site_cabin', 'tank_farm', 'water_tower', 'power_pylon', 'floodlight_mast', 'pipe_rack', 'pipe_bridge', 'conveyor', 'steel_truss',
  'rail_track', 'freight_wagon', 'catenary', 'gantry_crane', 'excavator', 'wheel_loader', 'dump_truck', 'chainlink_fence', 'cable_drum', 'pipe_stack', 'ibeam_stack', 'rubble_pile', 'skip', 'pallet_stack', 'yard_clutter', 'jersey_barrier', 'work_light', 'material_pile',
  'gate_hoop', 'start_podium'];
const shared = [...INDUSTRIAL, ...RACE_PREFABS];
export const COLD: PrefabDef[] = [...own, ...SNOWED.map((id) => winter(shared.find((d) => d.id === id)!))];
/** Cars and piers come from the urban kit, ploughed banks from the mountains; both register themselves. */
for (const id of ['van', 'car', 'pier', 'rowing_boat', 'street_lamp', 'snow_bank']) { const d = getPrefab(id); if (d) COLD.push(winter(d)); }
registerPrefabs(COLD);
