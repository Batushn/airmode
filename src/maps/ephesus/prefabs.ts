// Everything else that stands in Ephesus: theatre, streets, colonnades, walls, vaults of the baths, stone yards, the roof over the Terrace Houses, ropes, boards, poppies, visitors.
import * as THREE from 'three';
import type { PrefabDef, PrefabPart } from '../../core/types';
import { bool, num, prefab, seed, select } from '../../world/prefabs/industrial/define';
import { archRect, lerp, rect, smooth as ease, type Kit, type P2, type P3 } from '../../world/prefabs/industrial/kit';
import { lattice } from '../../world/prefabs/industrial/parts';
import { getPrefab, registerPrefabs, resolveParams } from '../../world/prefabs/registry';
import { num as value, str } from '../../world/prefabs/urban/lib/build';
import { def, pNum, pSel } from '../../world/prefabs/urban/lib/def';
import { person, type Pose } from '../konak/people';
import { MONUMENTS } from './monuments';
import { along, CAVEA, CURETES, ground, HARBOUR, length, MARBLE, noise, ROOF, WIDTH, worn, type Bend } from './plan';
import { group } from '../pamukkale/plants';
import { aged, byQuality, chipped, fractured, keep, ragged, topOf, weather } from './ruin';
import { brick, capital, caster, column, DEG, entablature, marble, only, pedestal, REMOTE, rubble, statue, TEX, thrifty, voussoirs, WARM } from './stone';


// ───────── streets

const STREETS: Record<string, { r: Bend[]; w: number; shade: number | P3; kerb: number }> = { curetes: { r: CURETES, w: WIDTH.curetes, shade: 0.93, kerb: 0.2 }, marble: { r: MARBLE, w: WIDTH.marble, shade: 0.9, kerb: 0.24 }, harbour: { r: HARBOUR, w: WIDTH.harbour, shade: [0.8, 0.82, 0.84], kerb: 0.16 } };
/** The street lies on the plan of the map, so the object stands at the origin. */
const street = prefab({
  id: 'ephesus_street', en: 'Marble street', tr: 'Mermer cadde', cat: 'structure', tags: ['ephesus'], tex: TEX,
  params: [select('way', 'Street', 'Cadde', 'curetes', [['curetes', 'Curetes Street', 'Kuretler Caddesi'], ['marble', 'Marble Road', 'Mermer Cadde'], ['harbour', 'Harbour Street', 'Liman Caddesi']]), num('piece', 'Piece', 'Parça', 0, 0, 19)],
  build(k, p) {
    const { r, w, shade, kerb } = STREETS[p.s('way')]!, L = length(r), s0 = p.n('piece') * 45, s1 = Math.min(L, s0 + 45), n = Math.max(1, Math.ceil((s1 - s0) / 4)); if (s1 <= s0) return;
    const at = (s: number, off: number, up: number): P3 => { const a = along(r, Math.max(0.01, s), 0), b = along(r, Math.max(0.01, s - 3)), c = along(r, Math.min(L, s + 3)), dx = b.dx + c.dx, dz = b.dz + c.dz, l = Math.hypot(dx, dz); return [a.x - (dz / l) * off, a.y + up, a.z + (dx / l) * off]; };
    k.solid = 'concrete'; k.shadow = false; marble(k, 'paving', shade);
    // Slightly hollow in the middle, worn by wheels
    const cross = [-0.5, -0.25, 0, 0.25, 0.5], sag = (o: number): number => 0.05 * (Math.abs(o) * 2) ** 2;
    // Feet and wheels polished the middle, dust lies along the kerbs
    k.grid(4, n, (u, v) => at(lerp(s0, s1, v), cross[Math.round(u * 4)]! * w, sag(cross[Math.round(u * 4)]!)), { uv: (u, v) => [u * w, lerp(s0, s1, v)], shade: (u) => [0.84, 0.97, 1.04, 0.97, 0.84][Math.round(u * 4)]! });
    k.shadow = true;
    const yaw = (s: number): number => { const b = along(r, Math.max(0.01, s), 0); return Math.atan2(-b.dz, b.dx) / DEG; };
    // Slabs that the roots lifted, that sank or broke at a corner
    k.detail(byQuality(55, 35), () => { for (let s = s0 + k.r(0, 4); s < s1 - 1; s += k.r(2.5, 8)) { const o = k.r(-0.42, 0.42), a = at(s, o * w, sag(o) + k.r(-0.035, 0.03)); marble(k, 'paving', typeof shade === 'number' ? shade * k.r(0.84, 0.98) : shade); chipped(k, a[0], a[1], a[2], k.r(0.9, 1.7), k.r(0.6, 1.1), 0.14, { yaw: yaw(s) + k.r(-5, 5), pitch: -90 + k.r(-3, 3), roll: k.r(-3, 3), bevel: 0 }); } });
    k.detail(byQuality(90, 60), () => { for (const e of [-1, 1]) for (let i = 0; i < n; i++) { const s = lerp(s0, s1, (i + 0.5) / n), a = at(s, e * (w / 2 - 0.55), sag(0.43) + 0.012); k.at(a[0], a[1], a[2], () => k.decal('grime', 0, 0, (s1 - s0) / n + 0.8, 1.1, { z: 0, alpha: k.r(0.55, 0.85), tint: '#a8967a', rot: e > 0 ? 0 : 180, flipX: k.chance(0.5) }), yaw(s), -90, 0); }
      // Stains and spalled patches on the slabs, darker where rain stands
      for (let s = s0 + k.r(0, 3); s < s1 - 0.5; s += k.r(1.6, 5)) { const o = k.r(-0.45, 0.45), a = at(s, o * w, sag(o) + 0.014), z = k.r(0.8, 2.6); k.at(a[0], a[1], a[2], () => k.decal(k.pick(['stain0', 'spall0', 'spall1'] as const), 0, 0, z, z * k.r(0.6, 1.4), { z: 0, alpha: k.r(0.3, 0.6), tint: k.pick(['#7a6c58', '#8a7c66', '#857d70']), rot: k.r(0, 360) }), yaw(s), -90, 0); } });
    // Two steps along both sides, with gaps where stones were taken away
    for (const e of [-1, 1]) for (let i = 0; i < n; i++) { if (k.chance(0.16)) continue; const a = at(lerp(s0, s1, i / n), e * (w / 2 + 0.3), 0), b = at(lerp(s0, s1, (i + 1) / n) - 0.03, e * (w / 2 + 0.3), 0); marble(k, 'plain', k.r(0.76, 0.92)); const stone = (o: { bevel?: number; skip?: string }): void => { k.beam([a[0], a[1] + kerb * 0.2, a[2]], [b[0], b[1] + kerb * 0.2, b[2]], 0.62, kerb * 1.9, o); }; k.range = [0, 40]; stone({ bevel: 0.03 }); k.range = undefined; caster(k, 40, () => stone({})); only(k, 40, 1e5, () => stone({})); }
  },
});
const floor = prefab({
  id: 'ephesus_floor', en: 'Marble paving', tr: 'Mermer döşeme', cat: 'structure', tags: ['ephesus'], tex: TEX, params: [num('width', 'Width (m)', 'Genişlik (m)', 12, 1, 60, 0.1), num('depth', 'Depth (m)', 'Derinlik (m)', 12, 1, 60, 0.1), num('height', 'Thickness (m)', 'Kalınlık (m)', 0.5, 0.05, 4, 0.05)],
  build(k, p) {
    k.solid = 'concrete'; const h = p.n('height'), W = p.n('width'), D = p.n('depth'); marble(k, 'paving', [0.86, 0.82, 0.76]).box(0, -h / 2, 0, W, h, D, { align: true, skip: '-y', bevel: 0.03 });
    // Dust drifts along the edges, where no one walks, and the slabs are stained and worn in patches
    k.detail(byQuality(90, 60), () => {
      for (const [x, z, w, d, rot] of [[0, -D / 2 + 0.5, W, 1.2, 0], [0, D / 2 - 0.5, W, 1.2, 180], [-W / 2 + 0.5, 0, D, 1.2, 90], [W / 2 - 0.5, 0, D, 1.2, 270]] as const) if (w > 3) k.floor('grime', x, 0, z, w - 0.4, d, rot, k.r(0.55, 0.85), '#8f7f66');
      const n = Math.min(36, Math.round((W * D) / 22));
      for (let i = 0; i < n; i++) { const s = k.r(1, 3.4); k.floor(k.pick(['stain0', 'spall0', 'spall1'] as const), k.r(-W / 2 + s / 2, W / 2 - s / 2), 0, k.r(-D / 2 + s / 2, D / 2 - s / 2), s, s * k.r(0.6, 1.3), k.r(0, 360), k.r(0.35, 0.65), k.pick(['#7a6c58', '#8a7c66', '#857d70'])); }
    });
  },
});
const steps = prefab({
  id: 'ephesus_steps', en: 'Marble steps', tr: 'Mermer basamaklar', cat: 'structure', tags: ['ephesus'], tex: TEX, params: [num('width', 'Width (m)', 'Genişlik (m)', 8, 1, 40, 0.1), num('rise', 'Rise (m)', 'Yükseklik (m)', 2, 0.2, 8, 0.05), num('run', 'Run (m)', 'Uzunluk (m)', 4, 0.3, 20, 0.1), seed(1)],
  build(k, p) { k.solid = 'concrete'; const W = p.n('width'), H = p.n('rise'), R = p.n('run'), n = Math.max(1, Math.round(H / 0.22)); for (let i = 0; i < n; i++) { const z = R * (1 - i / n); marble(k, 'plain', k.r(0.78, 0.92)).box(0, ((i + 1) / n) * H - H / n / 2 - (i ? 0 : 0.3), z / 2 - 0.2, W, H / n + (i ? 0 : 0.6), z + 0.4, { bevel: 0.025, align: true, skip: '-y' }); } },
});

// ───────── columns, colonnades, walls

const pillar = prefab({
  id: 'ephesus_column', en: 'Ancient column', tr: 'Antik sütun', cat: 'structure', tags: ['ruin', 'ephesus'], tex: TEX,
  params: [select('state', 'State', 'Durum', 'whole', [['whole', 'Whole', 'Tam'], ['shaft', 'Without capital', 'Başlıksız'], ['stump', 'Broken', 'Kırık'], ['base', 'Base only', 'Yalnız kaide']]), num('height', 'Height (m)', 'Boy (m)', 5.4, 0.5, 12, 0.1), num('d', 'Diameter (m)', 'Çap (m)', 0.62, 0.2, 1.6, 0.02), num('pedestal', 'Pedestal (m)', 'Kaide (m)', 0, 0, 2.5, 0.1), bool('flutes', 'Fluted', 'Yivli', false), seed(1)],
  build(k, p) {
    const s = p.s('state'), d = p.n('d'), sh: P3 = k.pick([[0.9, 0.88, 0.84], WARM, [0.78, 0.79, 0.8], [0.88, 0.8, 0.7]]), h = p.n('height'); k.solid = 'concrete';
    marble(k, 'plain', 0.8); k.range = [0, 45]; k.box(0, -0.4, 0, d * 1.75, 0.86, d * 1.75, { bevel: 0.03 }); k.range = undefined; only(k, 45, 1e5, () => k.box(0, -0.4, 0, d * 1.75, 0.86, d * 1.75, { skip: '-y' }));
    if (s === 'base') column(k, 0, 0, 0, 0.62 * d, d, { capital: false, shade: sh, broken: true, far: 24 }); else column(k, 0, 0, 0, h, d, { capital: s === 'whole', broken: s === 'stump', flutes: p.b('flutes'), shade: sh, pedestal: p.n('pedestal'), far: 24 });
  },
});
const stoa = prefab({
  id: 'ephesus_stoa', en: 'Colonnade', tr: 'Sütunlu galeri', cat: 'structure', tags: ['ruin', 'gap', 'ephesus'], tex: TEX,
  params: [num('count', 'Columns', 'Sütun sayısı', 8, 2, 16), num('spacing', 'Spacing (m)', 'Aralık (m)', 2.8, 1.5, 6, 0.1), num('height', 'Height (m)', 'Boy (m)', 4.6, 2, 9, 0.1), num('d', 'Diameter (m)', 'Çap (m)', 0.56, 0.3, 1.2, 0.02), num('beam', 'Beams left (share)', 'Kalan kiriş oranı', 0.4, 0, 1, 0.1), num('ruin', 'Ruin (share)', 'Yıkıklık', 0.4, 0, 1, 0.1), bool('flutes', 'Fluted', 'Yivli', false), seed(1)],
  build(k, p) {
    const n = p.n('count'), a = p.n('spacing'), h = p.n('height'), d = p.n('d'), x = (i: number): number => (i - (n - 1) / 2) * a; k.solid = 'concrete';
    const whole = Array.from({ length: n }, () => !k.chance(p.n('ruin'))), beams = Array.from({ length: n - 1 }, (_, i) => whole[i]! && whole[i + 1]! && k.chance(p.n('beam') * 1.6));
    for (let i = 0; i < n; i++) { marble(k, 'plain', 0.8).box(x(i), -0.35, 0, d * 1.9, 0.74, d * 1.9, { bevel: 0.03 }); const s: P3 = k.pick([[0.9, 0.88, 0.84], WARM, [0.8, 0.81, 0.83]]); if (whole[i]) column(k, x(i), 0, 0, h, d, { shade: s, flutes: p.b('flutes'), far: 20 }); else column(k, x(i), 0, 0, k.chance(0.3) ? 0.5 : h * k.r(0.2, 0.75), d, { capital: false, broken: true, shade: s, flutes: p.b('flutes'), far: 20 }); }
    for (let i = 0; i < n - 1; i++) { if (!beams[i]) continue; let j = i; while (j + 1 < n - 1 && beams[j + 1]) j++; entablature(k, [x(i) - d * 0.45, -d * 0.45, x(j + 1) + d * 0.45, d * 0.45], h, d * 1.15, { shade: 0.88, far: 30 }); i = j; }
    for (let i = 0; i < n - 1; i++) if (beams[i]) k.opening((x(i) + x(i + 1)) / 2, h * 0.5 + 0.1, 0, a - d * 1.6, h - 0.5);
    marble(k, 'plain', 0.84); for (let i = 0; i + 1 < n; i++) if (!k.chance(0.2)) k.box((x(i) + x(i + 1)) / 2, -0.12, 0, a - d * 1.9 - 0.02, 0.3, d * 1.9, { bevel: 0.03, align: true });
  },
});
const KIND: [string, string, string][] = [['rubble', 'Rubble', 'Moloz taş'], ['brick', 'Brick', 'Tuğla'], ['ashlar', 'Marble blocks', 'Mermer blok']];
const face = (k: Kit, kind: string, s = 0.86): Kit => (kind === 'brick' ? brick(k, s) : kind === 'ashlar' ? marble(k, 'ashlar', s) : rubble(k, s));
const wallDef = prefab({
  id: 'ephesus_wall', en: 'Ancient wall', tr: 'Antik duvar', cat: 'structure', tags: ['ruin', 'ephesus'], tex: TEX,
  params: [select('kind', 'Stone', 'Taş', 'rubble', KIND), num('length', 'Length (m)', 'Uzunluk (m)', 8, 1, 40, 0.5), num('height', 'Height (m)', 'Boy (m)', 2.4, 0.3, 14, 0.1), num('rise', 'Rise (m)', 'Eğim (m)', 0, -8, 8, 0.05), num('thick', 'Thickness (m)', 'Kalınlık (m)', 0.8, 0.3, 4, 0.1), num('door', 'Arched door (m)', 'Kemerli kapı (m)', 0, 0, 6, 0.1), num('ruin', 'Broken top (m)', 'Kırık üst (m)', 0.6, 0, 3, 0.1), seed(1)],
  build(k, p) {
    const L = p.n('length'), H = p.n('height'), rise = p.n('rise'), T = p.n('thick'), w = p.n('door'), kind = p.s('kind'), q = p.n('ruin'), ph = k.r(0, 9), y = (x: number): number => (x / L) * rise; k.solid = 'concrete';
    const h = Math.max(1.2, H * 0.62 - w / 2), arch = w ? keep([[-w / 2 - 0.7, w / 2 + 0.7, h + w / 2 + 0.62]]) : () => -1e9;
    // The top broke along the joints; without ruin it stays nearly whole
    const out = ragged(k, -L / 2, L / 2, -40, (x) => y(x) + H - q * (0.5 + 0.5 * Math.sin(x * 0.55 + ph)) - q * 0.4 * Math.sin(x * 1.7 + ph * 2), kind === 'ashlar' ? 1.1 : 0.5, Math.min(0.6, q * 0.7), (x) => Math.max(y(x) + 0.35, arch(x))); out[0] = [-L / 2, y(-L / 2) - 1.6]; out[1] = [L / 2, y(L / 2) - 1.6];
    k.range = [0, 60]; face(k, kind).poly(out, w ? [archRect(-w / 2, -0.9, w / 2, h, w / 2, 10)] : [], T, { align: true });
    // From afar half of the broken steps and a plain arch are enough
    only(k, 60, 1e5, () => face(k, kind).poly(out.filter((_, i) => i < 2 || i % 2 === 1 || i === out.length - 1), w ? [archRect(-w / 2, -0.9, w / 2, h, w / 2, 4)] : [], T, { align: true }));
    if (w) { voussoirs(k, 0, h, w / 2, w / 2 + 0.42, -T / 2 - 0.05, T / 2 + 0.05, 9, 0, Math.PI, () => (kind === 'brick' ? [0.72, 0.5, 0.38] : 0.8)); k.opening(0, (h + w / 2) / 2, 0, w * 0.92, h + w / 2 - 0.2); }
    k.range = undefined;
    // What fell off lies at the foot; on squared walls some stones of the top have tipped over
    const T0 = topOf(out); k.detail(byQuality(70, 45), () => {
      face(k, kind === 'brick' ? 'rubble' : kind, 0.8); for (let i = 0; i < L * (0.15 + q * 0.5); i++) { const x = k.r(-L / 2 + 0.3, L / 2 - 0.3); if (w && Math.abs(x) < w / 2 + 1) continue; const e = k.chance(0.5) ? 1 : -1; chipped(k, x, y(x) + 0.1, e * (T / 2 + k.r(0.25, 1.5)), k.r(0.3, 0.75), k.r(0.22, 0.42), k.r(0.3, 0.6), { yaw: k.r(0, 360), pitch: k.r(-14, 14), roll: k.r(-14, 14), bevel: 0 }); }
      if (kind === 'ashlar' && q > 0.2) for (let i = 0; i < L / 6; i++) { const x = k.r(-L / 2 + 0.8, L / 2 - 0.8); if (w && Math.abs(x) < w / 2 + 1) continue; marble(k, 'plain', k.r(0.76, 0.9)); chipped(k, x, T0(x) + 0.2, k.r(-0.1, 0.1), k.r(0.7, 1.1), 0.42, T * 0.9, { roll: k.r(7, 18) * (k.chance(0.5) ? 1 : -1), yaw: k.r(-6, 6) }); }
    }, true, null);
    for (const [a, b] of (w ? [[-L / 2, -w / 2 - 0.2], [w / 2 + 0.2, L / 2]] : [[-L / 2, L / 2]]) as [number, number][]) weather(k, a, b, Math.min(y(a), y(b)) + 0.05, T0, T / 2, { far: 70, foot: Math.abs(rise) > 0.6 ? 0 : 0.9 });
  },
});
/** Mighty rubble piers with brick arches: what is left of the baths and the gymnasia. */
const vaults = prefab({
  id: 'ephesus_vaults', en: 'Vaults of the baths', tr: 'Hamam tonozları', cat: 'structure', tags: ['ruin', 'gap', 'ephesus'], tex: TEX,
  params: [num('bays', 'Arches', 'Kemer sayısı', 3, 1, 5), num('span', 'Span (m)', 'Açıklık (m)', 4.6, 1.5, 9, 0.1), num('height', 'Height (m)', 'Boy (m)', 8, 3, 16, 0.1), num('thick', 'Thickness (m)', 'Kalınlık (m)', 2.2, 0.6, 12, 0.1), seed(1)],
  build(k, p) {
    const n = p.n('bays'), w = p.n('span'), H = p.n('height'), T = p.n('thick'), pier = 1.5 + w * 0.22, step = w + pier, W = n * step + pier, spring = Math.max(1, H * 0.66 - w / 2), fallen = n > 2 && k.chance(0.6) ? n - 1 : -1, cx = (i: number): number => (i - (n - 1) / 2) * step; k.solid = 'concrete';
    const ph = k.r(0, 9), top = (x: number): number => { const f = fallen >= 0 ? Math.abs(x - cx(fallen)) : 99; return Math.min(H - 0.8 * (0.5 + 0.5 * Math.sin(x * 0.6 + ph)) - 0.15 * Math.sin(x * 1.3 + ph * 0.7), f < w / 2 + 0.4 ? spring - 0.2 : 99) - 1.6 * ease(0.72, 1, Math.abs(x) / (W / 2)); };
    // The pier faces are rubble, above the arches the core of brick and mortar shows
    const pts: P2[] = [[-W / 2, -1.5]]; for (let i = 0; i < n; i++) { const c = cx(i), r = w / 2; pts.push([c - r, -1.5]); if (i === fallen) pts.push([c - r, spring - 0.5], [c - r * 0.8, spring + 0.8], [c - r * 0.62, spring + 1.5], [c - r * 0.6, top(c - r) + 1.6]); else for (let j = 0; j <= 12; j++) { const t = Math.PI * (1 - j / 12); pts.push([c + Math.cos(t) * r, spring + Math.sin(t) * r]); } if (i !== fallen) pts.push([c + r, -1.5]); else break; }
    // A fallen last bay leaves its outer pier alone
    const end = fallen >= 0 ? cx(fallen) - w / 2 * 0.6 : W / 2; if (fallen < 0) pts.push([W / 2, -1.5]);
    // The core broke along its courses; over every arch that still stands enough is left to hold it
    const over = (x: number): number => Math.max(spring + 1.5, ...Array.from({ length: n }, (_, i) => (i === fallen ? 0 : spring + Math.sqrt(Math.max(0, (w / 2 + 0.8) ** 2 - (x - cx(i)) ** 2)) + 0.35)));
    pts.push(...fractured(k, -W / 2, end, -1.5, (x) => (fallen >= 0 && x > end - 0.1 ? H - 1.4 : top(x)), { block: 1.1, rough: 0.9, min: over, soft: true }).slice(2));
    rubble(k, 0.84).poly(pts, [], T, { align: true }); if (fallen >= 0) rubble(k, 0.82).poly(ragged(k, cx(fallen) + w / 2, W / 2, -1.5, (x) => spring + 1.2 - (x - cx(fallen)) * 0.3, 0.6, 0.4), [], T * 0.96, { align: true });
    for (let i = 0; i < n; i++) { if (i === fallen) continue; k.range = [0, 60]; voussoirs(k, cx(i), spring, w / 2 - 0.03, w / 2 + 0.55, -T / 2 - 0.05, T / 2 + 0.05, 13, 0, Math.PI, () => [0.72, 0.5, 0.38]); k.range = undefined;
      only(k, 60, 1e5, () => { const bow = (r: number, back: boolean): P2[] => Array.from({ length: 9 }, (_, j): P2 => { const t = ((back ? 8 - j : j) / 8) * Math.PI; return [cx(i) + Math.cos(t) * r, spring + Math.sin(t) * r]; }); marble(k, 'plain', [0.72, 0.5, 0.38]).poly([...bow(w / 2 + 0.55, false), ...bow(w / 2 - 0.03, true)], [], T + 0.1, { align: true }); });
      k.opening(cx(i), (spring + w / 2) / 2, 0, w * 0.92, spring + w / 2 - 0.3); }
    if (fallen >= 0) k.opening(cx(fallen), spring * 0.55 + 0.8, 0, w * 0.86, spring + 0.8);
    for (let i = 0; i < 16; i++) rubble(k, k.r(0.7, 0.9)).chunk(k.r(-W / 2, W / 2), 0.15, (k.chance(0.5) ? 1 : -1) * (T / 2 + k.r(0.4, 2)), k.r(0.4, 1.4), k.r(0.3, 0.8), k.r(0.4, 1.1), 0.25);
  },
});

/** Finds laid out in rows by the archaeologists: drums, capitals, blocks of architraves. */
const blocks = prefab({
  id: 'ephesus_blocks', en: 'Rows of finds', tr: 'Buluntu sıraları', cat: 'prop', tags: ['ruin', 'ephesus'], tex: TEX,
  params: [num('rows', 'Rows', 'Sıra', 3, 1, 8), num('count', 'Pieces per row', 'Sıradaki parça', 7, 1, 14), select('kind', 'Pieces', 'Parçalar', 'mix', [['mix', 'Mixed', 'Karışık'], ['drums', 'Drums', 'Sütun tamburu'], ['heap', 'Heap', 'Yığın']]), seed(1)],
  build(k, p) {
    const R = p.n('rows'), n = p.n('count'), kind = p.s('kind'); k.solid = 'concrete';
    for (let j = 0; j < R; j++) for (let i = 0; i < n; i++) {
      if (k.chance(0.1)) continue; const heap = kind === 'heap', x = heap ? k.r(-1, 1) * n * 0.55 : (i - (n - 1) / 2) * 1.45 + k.r(-0.15, 0.15), z = heap ? k.r(-1, 1) * R * 0.75 : (j - (R - 1) / 2) * 1.9 + k.r(-0.15, 0.15), yaw = heap ? k.r(0, 360) : k.r(-9, 9), t = kind === 'drums' ? 0.1 : k.rnd(), s: P3 = k.pick([[0.86, 0.84, 0.8], [0.9, 0.82, 0.71], [0.72, 0.73, 0.74], [0.93, 0.9, 0.85]]), y = -0.12;
      k.at(x, y, z, () => {
        marble(k, 'plain', s); const r = k.r(0.24, 0.38), l = k.r(0.7, 1.7), block = (w: number, h: number, d: number): void => only(k, 45, 1e5, () => k.box(0, h / 2, 0, w, h, d, { skip: '-y' })); k.range = [0, 45];
        if (t < 0.34) { k.cyl([-l / 2, r + 0.05, 0], [l / 2, r + 0.05, 0], r, r * 0.95, 14, { caps: true }); block(l, r * 1.9, r * 1.75); }
        else if (t < 0.5) capital(k, 0, 0.05, 0, k.r(0.26, 0.34), k.r(0.5, 0.65), s, 14), k.cbox(0, 0.35, 0, 0.7, 0.6, 0.7);
        else if (t < 0.62) k.hit(null, () => k.lathe([[0.5, 0], [0.5, 0.16], [0.42, 0.18], [0.46, 0.24], [0.4, 0.32], [0.36, 0.34], [0, 0.35]], 16)), k.cbox(0, 0.18, 0, 0.9, 0.36, 0.9), block(0.86, 0.33, 0.86);
        else if (t < 0.86) { const d = k.r(0.42, 0.62); k.box(0, 0.28, 0, l * 0.8, 0.56, d, { bevel: 0.03 }); block(l * 0.8, 0.56, d); if (k.chance(0.6)) k.hit(null, () => k.box(0, 0.52, 0.02, l * 0.8 + 0.08, 0.1, 0.72, { bevel: 0.03 })); }
        else { const w = k.r(0.6, 1.2), h = k.r(0.4, 0.7), d = k.r(0.5, 0.9); k.chunk(0, 0.25, 0, w, h, d, 0.22); block(w * 0.9, 0.25 + h * 0.45, d * 0.9); }
        k.range = undefined;
      }, yaw, heap ? k.r(-14, 14) : 0, heap ? k.r(-16, 16) : 0);
    }
  },
});
const base = prefab({
  id: 'ephesus_pedestal', en: 'Statue base', tr: 'Heykel kaidesi', cat: 'prop', tags: ['ruin', 'ephesus'], tex: TEX, params: [num('height', 'Height (m)', 'Boy (m)', 1.5, 0.5, 3, 0.1), bool('statue', 'Statue', 'Heykel', false), bool('head', 'Head', 'Baş', false), seed(1)],
  build(k, p) { const h = p.n('height'); k.solid = 'concrete'; marble(k, 'plain', 0.78).box(0, -0.35, 0, 1.15, 0.72, 1.15, { bevel: 0.03 }); pedestal(k, 0, 0, 0, 0.74, h, 0.72, k.r(0.8, 0.94), 'letters'); if (p.b('statue')) statue(k, 0, h, 0, 1.9, 0, { head: p.b('head'), seed: p.n('seed'), far: 20 }); },
});

// ───────── the theatre

/** Section of the cavea: rows of seats 0.81 m deep and 0.385 m high in two tiers with walkways, above them the ruined third. */
const A = CAVEA.half * DEG, ROW = 0.81, UP = 0.385, S = 22;
/** Rows of seats from (r, y) outwards. */
const tier = (r: number, y: number, n: number): P2[] => { const p: P2[] = [[r, y - 0.05]]; for (let i = 0; i < n; i++) p.push([r + i * ROW, y + (i + 1) * UP], [r + i * ROW + 0.42, y + (i + 1) * UP], [r + i * ROW + 0.44, y + (i + 1) * UP - 0.05], [r + (i + 1) * ROW, y + (i + 1) * UP - 0.05]); return p; };
/** The same rows with a plain edge at the height of the hollow behind it, so that the shadows of one level fit the other. `back` lies that far inside of them. */
const plain = (r: number, y: number, n: number, back = 0): P2[] => { const p: P2[] = [[r + back, y - 0.05 - back]]; for (let i = 0; i < n; i++) p.push([r + i * ROW + back, y + (i + 1) * UP - 0.05 - back], [r + (i + 1) * ROW + back, y + (i + 1) * UP - 0.05 - back]); return p; };
const r1 = CAVEA.r0 + 0.9, t1 = tier(r1, 1.9, 24), e1 = t1.at(-1)!, w1: P2 = [e1[0] + 1.7, e1[1]], t2 = tier(w1[0], e1[1] + 1.35, 22), e2 = t2.at(-1)!, w2: P2 = [e2[0] + 1.7, e2[1]], r3 = w2[0], y3 = e2[1] + 1.35;
const edge = CAVEA.r1 + 0.6, yTop = CAVEA.top + 0.5, bed = (r: number): number => lerp(y3 - 0.1, yTop, (r - r3) / (edge - r3));
/** The cavea stands in five wedges, each with its own detail. Limits in steps of A / 11. */
const WEDGES = [0, 4, 8, 14, 18, 22];
/** Rows left of the upper tier in every step, the middle is best preserved. */
const LEFT = [0, 8, 5, 9, 6, 13, 14, 13, 11, 14, 15, 13, 14, 16, 18, 10, 9, 13, 13, 4, 6, 3];
const cavea = prefab({
  id: 'ephesus_cavea', en: 'Seats of the Great Theatre', tr: 'Büyük Tiyatro basamakları', cat: 'structure', tags: ['ruin', 'ephesus'], params: [num('wedge', 'Wedge', 'Dilim', 0, 0, 4), seed(5)], tex: [...TEX, 'dry_ground_rocks'],
  build(k, p) {
    k.solid = 'concrete'; const w = p.n('wedge'), s0 = WEDGES[w]!, s1 = WEDGES[w + 1]!, from = lerp(-A, A, s0 / S), to = lerp(-A, A, s1 / S), n = s1 - s0, SEG = n * 3, NEAR = 14, FAR = 210; // all levels have the same corners, a chord in front of a curve would shade it
    // The lower tiers keep their marble: podium of the orchestra, seats, walkway, wall, seats, walkway
    const O = { a0: from, a1: to, solidSeg: n * 2, inside: true }, foot: P2[] = [[r1 - 0.9, -0.3], [r1 - 0.9, 1.6], [r1 - 0.8, 1.78], [r1, 1.8]], wall: P2 = [w1[0], e1[1] + 1.35], q = 0.9 + 0.12 * k.rnd(), low = [0.92 * q, 0.92 * q, 0.9 * q] as P3, high = [0.86 * q, 0.86 * q, 0.84 * q * 0.98] as P3;
    marble(k, 'ashlar', [0.84, 0.85, 0.85]).lathe(foot, SEG, O);
    k.range = [0, NEAR]; marble(k, 'ashlar', low).lathe([...t1, w1], SEG, O); marble(k, 'ashlar', high).lathe([w1, wall, ...t2, w2], SEG, O);
    const rows = (back = 0): void => { marble(k, 'ashlar', low).lathe([...plain(r1, 1.9, 24, back), w1], SEG, O); marble(k, 'ashlar', high).lathe([w1, wall, ...plain(w1[0], e1[1] + 1.35, 22, back), w2], SEG, O); };
    caster(k, NEAR, () => rows(0.03)); only(k, NEAR, FAR, () => rows());
    only(k, FAR, 1e5, () => { const far = (t: P2[]): P2[] => t.filter((_, i) => i % 16 === 2 || i % 16 === 14); marble(k, 'ashlar', [0.82, 0.82, 0.8]).lathe([[r1, 1.8], ...far(t1), w1, wall, ...far(t2), w2], n, { ...O, crease: 20 }); }); k.range = undefined;
    // The upper tier: rows go on in some blocks, in others only the bed of rubble and dry earth is left
    { const o = { triplanar: false, vertexColors: true, variation: 0.42, scale: 2.45 }; k.tex('dry_ground_rocks', o, 1); (k.ctx.material('dry_ground_rocks', o) as THREE.MeshStandardMaterial).color.setRGB(0.88, 1.24, 1.68); }
    for (let s = s0; s < s1; s += 2) { const a0 = lerp(-A, A, s / S), a1 = lerp(-A, A, (s + 2) / S); k.grid(16, 9, (u, v) => { const a = lerp(a0, a1, u), r = lerp(r3 - 0.02, edge, v), e = Math.min(1, Math.min(v, 1 - v) * 9); return [Math.cos(a) * r, bed(r) - worn(Math.abs(a) / DEG, r) - 0.12 + e * (0.32 * noise(a * 20, r / 1.7, 3) + 0.2 * noise(a * 50, r / 0.8, 4) - 0.25), Math.sin(a) * r]; }); }
    for (let s = s0; s < s1; s++) {
      const a0 = lerp(-A, A, s / S), a1 = lerp(-A, A, (s + 1) / S), left = LEFT[s]!; if (!left) continue;
      const t = tier(r3, y3, left), q = t.at(-1)!, shade: P3 = [0.82 + 0.06 * k.rnd(), 0.82, 0.79], L = { a0, a1, solidSeg: 4, inside: true }, back: P2 = [q[0] + 0.02, bed(q[0]) - 0.6], block = (inside = 0): void => { marble(k, 'ashlar', shade).lathe([[r3 + inside, e2[1]], ...plain(r3, y3, left, inside), back], 3, L); };
      k.range = [0, NEAR]; marble(k, 'ashlar', shade).lathe([[r3, e2[1]], ...t, back], 3, L); caster(k, NEAR, () => block(0.03)); only(k, NEAR, 1e5, () => block()); k.range = undefined;
      // Broken ends of the rows
      for (const a of [a0, a1]) k.at(0, 0, 0, () => rubble(k, 0.8).poly([[r3, y3 - 0.9], ...plain(r3, y3, left), [q[0], bed(q[0]) - 0.9]], [], 0.3, { align: true }), -(a + (a === a0 ? 0.0022 : -0.0022)) / DEG);
    }
    // Blocks of lost seats lie about in the bed
    k.hit(null, () => k.detail(90, () => { marble(k, 'plain', 0.84); for (let i = 0; i < n * 4; i++) { const a = k.r(Math.max(-A + 0.05, from), Math.min(A - 0.05, to)), r = lerp(r3 + 7, edge - 1.5, Math.sqrt(k.rnd())), w = k.r(0.4, 1.1); k.chunk(Math.cos(a) * r, bed(r) - worn(Math.abs(a) / DEG, r) + 0.12, Math.sin(a) * r, w, k.r(0.35, 0.5), k.r(0.4, 0.8), 0.2); } }));
    // Rows robbed for their stone: the rough core of the seats shows in patches, a few rows deep
    k.hit(null, () => k.detail(byQuality(170, 110), () => { for (let i = 0; i < n * 3; i++) { const lower = k.chance(0.45), t = lower ? t1 : t2, m = lower ? 24 : 22, j0 = k.i(2, m - 6), rows = k.i(2, 6), a = k.r(from + 0.02, to - 0.02), l = k.r(2.5, 8); rubble(k, k.r(0.34, 0.5)); for (let j = j0; j < Math.min(m - 1, j0 + rows); j++) { const rr = t[0]![0] + j * ROW, y = t[0]![1] + 0.05 + (j + 1) * UP, ll = l * k.r(0.6, 1.1); k.at(0, 0, 0, () => k.box(rr + 0.4, y - 0.09, 0, 0.86, 0.26, ll, { bevel: 0.08 }), -a / DEG); } } }));
    // Stairways between the wedges of seats, worn lighter than the seats, with dark joints beside them so they read from afar
    k.detail(byQuality(170, 110), () => { for (const [t, m, n] of [[t1, 24, 12], [t2, 22, 22]] as const) for (let i = 0; i <= n; i++) { const a = lerp(-A + 0.03, A - 0.03, i / n); if (a < from || a >= to) continue; k.at(0, 0, 0, () => { marble(k, 'plain', [0.5, 0.52, 0.54]); for (let j = 0; j < m; j++) { k.box(t[0]![0] + j * ROW - 0.2, t[0]![1] - 0.05 + (j + 0.25) * UP, 0, 0.42, UP * 0.5 + 0.08, 1.5, { skip: '+x-y' }); k.box(t[0]![0] + j * ROW + 0.215, t[0]![1] + 0.05 + (j + 1) * UP + 0.008, 0, 0.41, 0.016, 1.5, { skip: '-y+x-z+z' }); } marble(k, 'plain', 0.24); for (let j = 0; j < m; j++) for (const e of [-1, 1]) k.box(t[0]![0] + j * ROW + 0.18, t[0]![1] + (j + 1) * UP - 0.02, e * 0.8, 0.82, 0.05, 0.12, { skip: '-y+x-z+z' }); }, -a / DEG); } });
  },
});
const theatre = prefab({
  id: 'ephesus_theatre', en: 'Great Theatre', tr: 'Büyük Tiyatro', cat: 'structure', tags: ['ruin', 'landmark', 'ephesus'], params: [seed(5)], tex: [...TEX, 'dry_ground_rocks'],
  build(k) {
    k.solid = 'concrete'; // the seats: ephesus_cavea
    // Rim: remains of the gallery that ran around the top, then the edge that disappears in the hill
    for (let s = 0; s < 40; s++) { const a = lerp(-A, A, (s + 0.5) / 40), g = Math.abs(s - 19.5) / 20, h = (0.5 + 1.4 * k.rnd()) * (k.chance(0.25) ? 0.3 : 1) ; k.at(Math.cos(a) * (edge + 0.5), yTop - worn(Math.abs(a) / DEG, edge) + 0.4 * ease(0.78, 1, g), Math.sin(a) * (edge + 0.5), () => rubble(k, k.r(0.76, 0.9)).poly(ragged(k, -3.7, 3.7, Math.min(-3.4, ground(57 + Math.cos(a) * (edge + 1.4), -168 + Math.sin(a) * (edge + 1.4)) - 6 - yTop - 2), () => h, 0.9, 0.4), [], 1.3, { align: true }), -a / DEG - 90); }
    // End walls of the cavea and the mighty broken masses beside them
    const sec: P2[] = [[r1 - 0.9, -1.2], [r1 - 0.9, 1.8], ...t1.filter((_, i) => i % 4 !== 3), w1, [w1[0], e1[1] + 1.35], ...t2.filter((_, i) => i % 4 !== 3), w2, [r3, y3], [r3 + 3, y3 + 0.9], [r3 + 3.4, y3 + 0.2], [r3 + 7, y3 + 1.4], [edge - 3, yTop - 5.2], [edge - 2.6, yTop - 6.4], [edge, yTop - 6.6], [edge, -1.2]];
    for (const e of [-1, 1]) k.at(0, 0, 0, () => {
      rubble(k, 0.86).poly(e > 0 ? sec : sec.map(([x, y]): P2 => [-x, y]).reverse(), [], 1.5, { align: true });
      // Blocks of masonry in front of the end wall, one with the vault through which the crowd left
      const X = (x: number): number => e * x; k.at(X(33), -1.2, 3.1, () => { marble(k, 'ashlar', 0.8).poly(ragged(k, -9, 9, 0, (x) => 10.5 + 0.16 * x * e, 1.3, 0.5, keep([[-3.4, 3.4, 8.4]])), [archRect(-2.2, 1.0, 2.2, 5.2, 2.2, 10)], 4.6, { align: true }); voussoirs(k, 0, 5.2, 2.17, 2.8, -2.36, 2.36, 11, 0, Math.PI, () => 0.84);
        // The passage is dark inside: lined with sooty stone, the vault a shade darker still
        k.hit(null, () => { rubble(k, 0.3); for (const s of [-1, 1]) k.box(s * 2.17, 3.1, 0, 0.03, 4.2, 4.5); rubble(k, 0.22); for (let i = 0; i < 9; i++) { const t = ((i + 0.5) / 9) * Math.PI; k.at(Math.cos(t) * 2.14, 5.2 + Math.sin(t) * 2.14, 0, () => k.box(0, 0, 0, 0.78, 0.03, 4.5), 0, 0, (t * 180) / Math.PI - 90); } }); });
      rubble(k, 0.8).poly(ragged(k, X(e > 0 ? 42 : 72), X(e > 0 ? 72 : 42), -1.2, (x) => 13 + Math.abs(x) * 0.1 + 5 * Math.sin(Math.abs(x) * 0.21) + 1.5 * Math.sin(x * 0.9), 1.3, 0.8, keep([[X(56) - 3.3, X(56) + 3.3, 8.9]])), [archRect(X(56) - 2.6, 1, X(56) + 2.6, 5.6, 2.6, 10)], 5.4, { z: 3.5, align: true });
      k.opening(X(33), 3, 3, 4, 5.6);
    }, e > 0 ? -CAVEA.half : CAVEA.half + 180);
    // Orchestra with its marble floor and the gutter around it
    k.shadow = false; marble(k, 'paving', [0.74, 0.76, 0.78]).cyl([0, -0.6, 0], [0, 0.03, 0], 10.6, 10.6, 48, { capB: true }); rubble(k, 0.7).cyl([-4, -0.7, 0], [-4, -0.06, 0], 13.2, 13.2, 40, { capB: true }); k.shadow = true;
    // Stage: half columns of the proskenion, the low wall behind them, the stage floor and what is left of three storeys of facade
    for (let i = 0; i < 17; i++) { const z = (i - 8) * 1.5; if (i === 5 || i === 12) continue; marble(k, 'plain', k.r(0.74, 0.9)).box(-9.4, 1.2, z, 0.44, 2.4 + k.r(-0.5, 0.2), 0.42, { bevel: 0.03 }); if (k.chance(0.45)) k.box(-9.4, 2.62, z + 0.75, 0.5, 0.32, 1.95, { bevel: 0.03 }); }
    k.at(-12.5, 0, 0, () => marble(k, 'ashlar', [0.7, 0.69, 0.67]).poly(ragged(k, -13.5, 13.5, -0.8, () => 2.75, 1.4, 0.12, keep([[-10.2, -7.8, 2.5], [7.8, 10.2, 2.5]])), [-9, 9].map((x) => rect(x - 0.7, 0.05, x + 0.7, 2.1)), 0.9, { align: true }), 90);
    marble(k, 'ashlar', [0.84, 0.82, 0.78]).box(-15.6, 1.05, 0, 5.4, 3.1, 26, { align: true, skip: '-y' }); marble(k, 'paving', [0.8, 0.78, 0.74]).box(-15.6, 2.6, 0, 5.5, 0.12, 26.1, { align: true, skip: '-y' });
    const front = (x: number, z0: number, z1: number, h: number): void => { k.at(x, 2.6, (z0 + z1) / 2, () => { marble(k, 'ashlar', k.r(0.78, 0.9)).poly(ragged(k, -(z1 - z0) / 2, (z1 - z0) / 2, -0.4, () => h, 1.1, 0.7), [], 1.3, { align: true }); marble(k, 'plain', 0.88); for (let i = 0; i < (z1 - z0) / 1.4; i++) k.box((i + 0.5) * 1.4 - (z1 - z0) / 2, 0.35, 0.95, 0.9, 1.1, 0.7, { bevel: 0.04 }); }, 90); };
    front(-17.4, -13, -9.6, 3.4); front(-17.4, -7.4, -2.3, 4.2); front(-17.4, 2.3, 7.4, 3.6); front(-17.4, 9.6, 13, 2.8);
    for (const z of [-5, 5]) for (const y of [0, 1]) column(k, -15.4, 2.6 + y * 0.01, z + (y ? 2 : -2), 3.5 - y * 1.2, 0.5, { capital: !y, broken: !!y, shade: 0.88 });
    k.at(-22.8, 0, 0, () => rubble(k, 0.82).poly(ragged(k, -14, 14, -1, (z) => 2.7 + 0.5 * Math.sin(z * 0.6), 1, 0.4), [], 1, { align: true }), 90);
    k.opening(-17.4, 4.6, 0, 4, 3.6, 90); k.opening(-17.4, 4.6, 8.5, 1.9, 3.4, 90); k.opening(-17.4, 4.6, -8.5, 1.9, 3.4, 90);
  },
});

// ───────── the roof over the terrace houses

const BANDS = 7;
/** Height of the eaves of each band, over the uphill ground of the band below it. */
export const bandY = (i: number): number => { const z0 = ROOF.at[1] - ROOF.d / 2, s = ROOF.d / BANDS; return ground(ROOF.at[0], z0 + (i + 1) * s) + 5.2; };
const isCourt = (band: number, room: number): boolean => (band + room) % 4 === 1;
/** The courts with columns below the roof: [band, room]. */
export const COURTS = Array.from({ length: BANDS * 6 }, (_, i): [number, number] => [Math.floor(i / 6), i % 6]).filter(([i, j]) => isCourt(i, j));
/** One of them, on the plan of the roof. An object of its own, so that its columns lose their detail before the great roof does. */
const terraceCourt = prefab({
  id: 'ephesus_terrace_court', en: 'Court of a Terrace House', tr: 'Yamaç Ev avlusu', cat: 'structure', tags: ['ephesus'], params: [num('band', 'Terrace', 'Teras', 0, 0, BANDS - 1), num('room', 'Room', 'Oda', 1, 0, 5), seed(2)], tex: TEX,
  build(k, p) {
    const i = p.n('band'), j = p.n('room'), z = -ROOF.d / 2 + (i * ROOF.d) / BANDS, x = -ROOF.w / 2 + 4.5 + j * 9, y0 = (a: number, b: number): number => ground(ROOF.at[0] + a, ROOF.at[1] + b), g = y0(x, z + 5); k.solid = 'concrete';
    for (const q of [-2, 2]) for (const e of [1.6, 7]) column(k, x + q, Math.min(y0(x + q, z + e), g + 0.3) - 0.3, z + e, 3.1, 0.34, { shade: k.r(0.76, 0.9), far: 14, broken: (i + j + q) % 3 === 0, capital: (i + j + q) % 3 !== 0 });
    marble(k, 'paving', 0.8).box(x, g + 0.05 - 1.6, z + 5, 7.4, 3.2, 6.6, { align: true, skip: '-y' });
  },
});
const roof = prefab({
  id: 'ephesus_terrace_roof', en: 'Roof over the Terrace Houses', tr: 'Yamaç Evler çatısı', cat: 'structure', tags: ['ephesus', 'gap'], params: [seed(2)], tex: TEX,
  build(k) {
    const { w: W, d: D, at: [cx, cz] } = ROOF, s = D / BANDS, white = '#cfccc2', grey = '#8d9496', y0 = (x: number, z: number): number => ground(cx + x, cz + z);
    for (let i = 0; i < BANDS; i++) {
      const z0 = -D / 2 + i * s, z1 = z0 + s, y = bandY(i), next = i + 1 < BANDS ? bandY(i + 1) : y + 1.2;
      // Membrane in nine fields, pulled into shallow tents
      k.hit('fabric', () => k.matte(white, 0).grid(36, 6, (u, v) => { const x = lerp(W / 2, -W / 2, u), f = (u * 9) % 1; return [x, y + 0.75 + v * 0.7 + 0.42 * Math.sin(f * Math.PI) * Math.sin(v * Math.PI), lerp(z0 - 0.3, z1 + 0.25, v)]; }, { back: true }));
      // Louvres that close the step to the next band
      k.hit('metal', () => { const n = Math.floor((next - y - 1.3) / 0.5); for (let j = 0; j < n; j++) k.at(0, y + 1.6 + j * 0.5, z1 + 0.1, () => k.steel(white, 0.05).box(0, 0, 0, W, 0.3, 0.04), 0, 24); });
      k.hit('metal', () => { for (let j = 0; j <= 4; j++) { const x = -W / 2 + 0.3 + (j / 4) * (W - 0.6); k.steel(grey, 0.12); k.range = [0, 40]; lattice(k, [x, y + 0.42, z0], [x, y + 0.62, z1], { w0: 0.5, bays: 7, chord: 0.07, brace: 0.035, faces: 3 }); k.range = [40, 1e5]; k.hit(null, () => k.beam([x, y + 0.5, z0], [x, y + 0.7, z1], 0.1, 0.22)); k.range = undefined; } });
      k.steel(grey, 0.12); k.hit('metal', () => { k.beam([-W / 2, y + 0.55, z0], [W / 2, y + 0.55, z0], 0.12, 0.26); if (i % 2 === 0) for (let j = 0; j <= 4; j++) { const x = -W / 2 + 0.3 + (j / 4) * (W - 0.6), g = y0(x, z0); if (y + 0.4 - g > 0.5) { k.cyl([x, g - 0.6, z0], [x, y + 0.4, z0], 0.13, 0.13, 10); k.cbox(x, g, z0, 0.5, 0.5, 0.5, 'concrete'); } } });
    }
    // Rooms of the rich below: terraces of rubble walls with plaster, brick arches, a few courts with columns, wooden walkways
    k.solid = 'concrete';
    for (let i = 0; i < BANDS; i++) {
      const z = -D / 2 + i * s; for (let j = 0; j < 6; j++) {
        const x = -W / 2 + 4.5 + j * 9, g = y0(x, z + 5), hall = isCourt(i, j); if (hall) continue; // a court with columns, an object of its own
        k.at(x - 4.5, 0, z + 5, () => rubble(k, k.r(0.74, 0.92)).poly(ragged(k, -5, 5, g - 3, (q) => y0(x - 4.5, z + 5 - q) + 1.9 + 0.4 * Math.sin(q + i), 1, 0.4), [], 0.6, { align: true }), 90);
        k.at(x, 0, z + 0.6, () => (j % 2 ? brick : rubble)(k, k.r(0.74, 0.92)).poly(ragged(k, -4.2, 4.2, g - 5, (q) => y0(x + q, z + 0.6) + (j % 3 ? 2.1 : 1.1), 1, 0.35), [], 0.6, { align: true }), 0);
        if (j % 2) k.at(x, 0, z + 0.98, () => k.hit(null, () => k.matte(['#b98a63', '#c9b48c', '#ab7050', '#d8cbb0'][(i * 3 + (j >> 1)) % 4]!, 0).box(0, y0(x, z + 1) + 0.9, 0, 6.5, 1.5, 0.05)));
      }
    }
    // Slatted ends
    for (const e of [-1, 1]) for (let i = 0; i < BANDS; i++) { const z0 = -D / 2 + i * s, y = bandY(i); k.hit('metal', () => { k.steel(white, 0.05); for (let j = 0; j < 2; j++) k.at(e * W / 2, y - 0.1 - j * 0.55, z0 + s / 2, () => k.box(0, 0, 0, 0.04, 0.34, s), 0, 0, e * 20); }); }
  },
});

// ───────── small things of today

const board = prefab({
  id: 'ephesus_board', en: 'Information board', tr: 'Bilgi panosu', cat: 'prop', tags: ['ephesus'], params: [seed(1)], tex: TEX,
  build(k) {
    k.solid = 'metal'; for (const x of [-0.5, 0.5]) k.steel('#3d4347', 0.1).box(x, 0.65, 0, 0.05, 1.7, 0.05);
    k.at(0, 1.35, 0.05, () => {
      k.steel('#efece4', 0.03).box(0, 0, 0, 1.24, 0.86, 0.03); k.solid = null; k.shadow = false; const c = k.pick(['#8c2f24', '#2f5d6b', '#5d6b2f']); k.range = [0, 60];
      // Title band with the name in light letters, then a plan of the site and two columns of text
      k.matte(c).box(0, 0.36, 0.017, 1.2, 0.1, 0.004); const words = (x0: number, y: number, len: number, h: number, col: string, z = 0.0195): void => { k.matte(col); for (let x = x0; x < x0 + len - 0.02;) { const l = Math.min(x0 + len - x, k.r(0.025, 0.095)); k.quad([x, y - h / 2, z], [x + l, y - h / 2, z], [x + l, y + h / 2, z], [x, y + h / 2, z]); x += l + h * 0.9; } };
      words(-0.55, 0.37, 0.42, 0.034, '#f3efe6'); words(0.1, 0.37, 0.24, 0.02, '#e0d6c4');
      k.range = [0, 30]; k.matte('#d9ceb6').box(-0.3, 0.05, 0.017, 0.56, 0.46, 0.004);
      // The plan: hills shaded, the three streets, the theatre as a half ring, the library as a dark block, the visitor here as a red dot
      k.matte('#c4b596').box(-0.47, 0.13, 0.019, 0.2, 0.26, 0.002); const line = (x0: number, y0: number, x1: number, y1: number, t: number, col: string): void => { k.matte(col); const l = Math.hypot(x1 - x0, y1 - y0) / 2; k.at((x0 + x1) / 2, (y0 + y1) / 2, 0.021, () => k.quad([-l, -t / 2, 0], [l, -t / 2, 0], [l, t / 2, 0], [-l, t / 2, 0]), 0, 0, (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI); };
      line(-0.22, 0.24, -0.06, 0.06, 0.014, '#f7f3ea'); line(-0.22, 0.24, -0.24, -0.15, 0.012, '#f7f3ea'); line(-0.24, -0.15, -0.52, -0.16, 0.016, '#f7f3ea'); for (let i = 0; i < 7; i++) { const a = Math.PI * (0.15 + (0.7 * i) / 6); line(-0.12 + Math.cos(a) * 0.07, -0.11 + Math.sin(a) * 0.07, -0.12 + Math.cos(a + 0.35) * 0.07, -0.11 + Math.sin(a + 0.35) * 0.07, 0.018, '#8f8572'); }
      k.matte('#4a443b').box(-0.25, 0.25, 0.022, 0.05, 0.03, 0.003); k.matte('#b3271a').box(-0.17, 0.17, 0.023, 0.022, 0.022, 0.003); for (let i = 0; i < 3; i++) words(-0.56, -0.12 - i * 0.03, 0.2, 0.012, '#6d6455', 0.021);
      k.range = [0, 25]; for (let i = 0; i < 10; i++) { const head = i === 0 || i === 6; words(0.04 + (head ? 0 : 0.0), 0.26 - i * 0.052, head ? 0.3 : 0.52 - (i % 5 === 4 ? 0.22 : k.r(0, 0.05)), head ? 0.026 : 0.014, head ? '#3a352e' : '#5f594f'); }
      for (let i = 0; i < 3; i++) words(-0.56, -0.24 - i * 0.04, 0.52 - (i === 2 ? 0.2 : 0), 0.014, '#5f594f');
    }, 0, -16);
  },
});
const rope = prefab({
  id: 'ephesus_rope', en: 'Rope barrier', tr: 'İp bariyer', cat: 'prop', tags: ['ephesus'], tex: TEX, params: [num('count', 'Posts', 'Direk', 6, 2, 12), num('spacing', 'Spacing (m)', 'Aralık (m)', 2, 1, 4, 0.1), num('rise', 'Rise per post (m)', 'Direk başına eğim (m)', 0, -0.6, 0.6, 0.01), seed(1)],
  build(k, p) {
    const n = p.n('count'), a = p.n('spacing'), r = p.n('rise'), x = (i: number): number => (i - (n - 1) / 2) * a, y = (i: number): number => (i - (n - 1) / 2) * r;
    for (let i = 0; i < n; i++) k.hit('metal', () => { marble(k, 'plain', 0.8).box(x(i), y(i) + 0.02, 0, 0.3, 0.3, 0.3, { bevel: 0.05 }); k.steel('#4c5356', 0.15).cyl([x(i), y(i), 0], [x(i), y(i) + 0.95, 0], 0.022, 0.022, 8, { caps: true }); });
    k.detail(60, () => { for (let i = 0; i + 1 < n; i++) k.matte('#cfc7b4').tube(Array.from({ length: 7 }, (_, j): P3 => { const t = j / 6; return [lerp(x(i), x(i + 1), t), lerp(y(i), y(i + 1), t) + 0.86 - 0.2 * 4 * t * (1 - t), 0]; }), 0.011, 4, { solid: false }); });
  },
});
const poppies = prefab({
  id: 'ephesus_poppies', en: 'Poppies', tr: 'Gelincikler', cat: 'nature', tags: ['ephesus', 'plant'], params: [num('radius', 'Radius (m)', 'Yarıçap (m)', 1.6, 0.4, 4, 0.1), num('count', 'Flowers', 'Çiçek', 34, 4, 90), seed(1)], tex: [],
  build(k, p) {
    const R = p.n('radius'), n = p.n('count'); k.shadow = false;
    for (let i = 0; i < n; i++) {
      const a = k.r(0, 6.283), q = R * Math.sqrt(k.rnd()), h = k.r(0.24, 0.5), x = Math.cos(a) * q, z = Math.sin(a) * q, lx = k.r(-0.07, 0.07), lz = k.r(-0.07, 0.07);
      k.range = [0, 15]; k.matte('#6f7d3f').tube([[x, -0.03, z], [x + lx * 0.4, h * 0.6, z + lz * 0.4], [x + lx, h, z + lz]], 0.004, 3);
      k.at(x + lx, h, z + lz, () => { k.range = [0, 15]; k.matte(k.pick(['#c8230f', '#d9301a', '#b81c0e'])); for (let j = 0; j < 4; j++) k.at(0, 0, 0, () => k.grid(2, 2, (u, v) => [(u - 0.5) * 0.075 * Math.sin(0.5 + v * 2.2), 0.012 + 0.038 * v * v, 0.052 * v - 0.004], { back: true }), j * 90); k.matte('#17140f').box(0, 0.014, 0, 0.014, 0.018, 0.014); k.range = [15, 85]; k.matte('#c8230f').quad([-0.05, 0.02, 0.05], [0.05, 0.02, 0.05], [0.05, 0.03, -0.05], [-0.05, 0.03, -0.05], { back: true }); k.quad([-0.045, -0.02, 0], [0.045, -0.02, 0], [0.045, 0.06, 0], [-0.045, 0.06, 0], { back: true }); }, k.r(0, 360), k.r(-22, 22), k.r(-22, 22));
    }
    k.range = undefined;
  },
});

/** Tourists, the same figures that walk on Konak square; they face -Z. */
const visitor: PrefabDef = def('ephesus_visitor', ['Visitor', 'Ziyaretçi'], 'urban', [pNum('look', ['Look', 'Görünüm'], 0, 0, 31), pSel('pose', ['Pose', 'Duruş'], 'stand', { stand: ['Standing', 'Ayakta'], walk: ['Walking', 'Yürüyor'], phone: ['With a phone', 'Telefonla'] })], (b, p) => person(b, value(p, 'look', 0), str(p, 'pose', 'stand') as Pose), ['ephesus']);

/** Kermes oak, mastic and thorn grown together, the dark patches on every dry slope here. One object for seven shrubs. */
const maquis: PrefabDef = {
  id: 'ephesus_maquis', name: { en: 'Maquis', tr: 'Maki' }, category: 'tree', tags: ['shrub', 'dry', 'ephesus'], params: [num('seed', 'Variation', 'Varyasyon', 1, 1, 6)], needs: () => ({ textures: ['bark_willow'] }),
  build(ctx, p) {
    const s = Number(p.seed), r = ctx.rng(s * 53 + 7), parts: PrefabPart[] = [], bounds = new THREE.Box3();
    for (let i = 0; i < 7; i++) {
      const kind = i === 6 ? 'bush_dry' : (i + s) % 3 ? 'bush_a' : 'bush_b', d = getPrefab(kind)!, t = d.build(ctx, resolveParams(d, { variant: 1 + ((s + i) % 2), height: kind === 'bush_dry' ? 1 : i % 3 ? 1.6 : 2.4 }));
      const a = i * 2.4 + r(), q = 0.4 + 1.55 * Math.sqrt(i), m = new THREE.Matrix4().makeTranslation(Math.cos(a) * q, -0.18, Math.sin(a) * q);
      // The far picture of a plant turns to the viewer by itself and only takes a shift
      for (const e of t.parts) parts.push(e.geometry.hasAttribute('aCard') ? { ...e, geometry: e.geometry.clone().translate(m.elements[12]!, m.elements[13]!, m.elements[14]!) } : { ...e, matrix: m.clone().multiply(e.matrix ?? new THREE.Matrix4()) });
      bounds.union(t.bounds.clone().applyMatrix4(m));
    }
    return { parts, colliders: [], bounds };
  },
};
/** Weeds in the joints of a street: thick along the kerbs, here and there between the slabs. One group of cards per piece. */
const weedy = (d: PrefabDef): PrefabDef => ({ ...d, build(ctx, p) {
  const out = d.build(ctx, p), way = STREETS[String(p.way ?? 'curetes')], piece = Number(p.piece ?? 0); if (!way) return out;
  const { r, w } = way, s0 = piece * 45, s1 = Math.min(length(r), s0 + 45), list: number[] = []; let h = 977 + piece * 31 + w * 7;
  const rnd = (): number => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return (h >>> 8) / 16777216; };
  for (let s = s0; s < s1; s += 0.45) {
    for (const e of [-1, 1]) if (rnd() < 0.34) { const a = along(r, Math.max(0.01, s), e * (w / 2 - 0.04 - 0.35 * rnd() ** 2)); list.push(a.x, a.y + 0.03, a.z, 0.3 + 0.55 * rnd()); }
    if (rnd() < 0.05) { const a = along(r, Math.max(0.01, s), (rnd() - 0.5) * w * 0.85); list.push(a.x, a.y, a.z, 0.2 + 0.3 * rnd()); }
  }
  const g = group(ctx, 'scrub', list); if (g) out.parts.push({ ...g, castShadow: false, receiveShadow: true, range: [0, 110] });
  return out;
} });
/** How each ruin ages: dark feet, dark undersides and grass where dust gathers on top. The library is kept clean above its steps, it was set up again in the 1970s. */
const AGE: Record<string, Parameters<typeof aged>[1]> = {
  ephesus_library: { foot: 3.4, low: 0.72, grass: false }, ephesus_agora_gate: { grass: { from: 7, every: 4 } }, ephesus_hadrian: { grass: { from: 5.5, every: 4 } }, ephesus_fountain: { grass: { from: 1, every: 5 } }, ephesus_hercules: { grass: { from: 1.2, every: 3 } },
  ephesus_memmius: { grass: { from: 1, every: 3 } }, ephesus_column: { grass: false }, ephesus_stoa: { grass: { from: 4, every: 4 } }, ephesus_wall: { grass: { from: 0.4, every: 3 } }, ephesus_vaults: { grass: { from: 3, every: 2, size: 0.5 } },
  ephesus_blocks: { grass: { from: 0.3, every: 7 } }, ephesus_pedestal: { grass: false }, ephesus_steps: { grass: false }, ephesus_theatre: { grass: { from: 1.5, every: 4 } }, ephesus_cavea: { grass: { from: 2, every: 140, size: 0.34 } },
};
export const EPHESUS: PrefabDef[] = [...MONUMENTS, weedy(street), floor, steps, pillar, stoa, wallDef, vaults, blocks, base, theatre, cavea, roof, terraceCourt, board, rope, poppies, visitor, maquis].map(thrifty).map((d) => (AGE[d.id] ? aged(d, AGE[d.id]) : d));
registerPrefabs(EPHESUS);
