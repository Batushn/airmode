// Hierapolis: Frontinus Gate, southern gate, street with its pillars, theatre with its stage, vaults of the baths, tombs of the necropolis.
// Everything is cut from the travertine of the place, honey coloured where it is sheltered and grey where rain reaches it; marble only on the stage and in the attic of the gate. Dimensions: see plan.ts.
import { settings } from '../../core/store';
import type { PrefabDef, PrefabPart } from '../../core/types';
import { bool, num, prefab as define, seed, select } from '../../world/prefabs/industrial/define';
import { lerp, rect, smooth, type Kit, type P2, type P3 } from '../../world/prefabs/industrial/kit';
import { aged, chipped, fractured, keep, topOf, weather } from '../ephesus/ruin';
import { capital, caster, column, entablature, loft, marble, NEW, pedestal, rubble, solidBox, statue, TEX, thrifty, voussoirs, type Rect } from '../ephesus/stone';
import { CAVEA, DEG, noise, STREET_LEN } from './plan';

/** Declares a prefab; from `plain` metres on its stones are drawn without chamfers and round shafts with few sides, nobody can tell from there.
 * `low`: the pilot is always inside, so the low preset has the plain stones everywhere and nothing that ends within this distance. What a craft touches stays the same. */
function prefab({ plain, low, ...spec }: Parameters<typeof define>[0] & { plain?: number; low?: number }): PrefabDef {
  const fine = define(spec); if (!plain && !low) return fine;
  // The same dice, so every stone lies where it lies up close
  const rough = define({ ...spec, build(k, p) { const { box, poly, cyl } = k; k.box = (x, y, z, sx, sy, sz, o) => box.call(k, x, y, z, sx, sy, sz, { ...o, bevel: 0 }) as Kit; k.poly = (a, b, t, o) => poly.call(k, a, b, t, { ...o, bevel: 0 }) as Kit; k.cyl = (a, b, r0, r1, n = 12, o) => cyl.call(k, a, b, r0, r1, Math.min(n, 7), o) as Kit; spec.build(k, p); } });
  const cut = (parts: PrefabPart[], from: number, to: number): PrefabPart[] => parts.flatMap((q) => { const a = Math.max(q.range?.[0] ?? 0, from), b = Math.min(q.range?.[1] ?? 1e5, to); return a < b ? [{ ...q, range: [a, b] as [number, number] }] : []; });
  return { ...fine, build(ctx, raw) {
    const a = fine.build(ctx, raw);
    if (low) { if (settings.value.graphics.quality !== 'low') return a; return { ...a, parts: rough.build(ctx, raw).parts.flatMap((q) => ((q.range?.[1] ?? 1e5) <= low ? [] : [q.range && q.range[0] <= low ? { ...q, range: [0, q.range[1]] as [number, number] } : q])) }; }
    if (!plain) return a; const b = rough.build(ctx, raw); return { ...a, parts: [...cut(a.parts, 0, plain), ...cut(b.parts, plain, 1e5)] }; } };
}
const HONEY: P3 = [0.9, 0.70, 0.47], PALE: P3 = [0.93, 0.80, 0.61], RAIN: P3 = [0.66, 0.60, 0.51], CREAM: P3 = [0.93, 0.87, 0.76];
const tone = (k: Kit, c: P3, q = 0.1): P3 => { const s = k.r(1 - q, 1 + q * 0.6); return [c[0] * s, c[1] * s, c[2] * s * k.r(0.95, 1.03)]; };
const stoneOf = (k: Kit): P3 => tone(k, k.pick([HONEY, PALE, PALE, RAIN]));
/** Outline of a wall with open arches standing on the ground: [centre, half width, spring]. */
function arcade(x0: number, x1: number, y0: number, top: P2[], arches: [number, number, number][], seg = 14): P2[] {
  const p: P2[] = [[x0, y0]];
  for (const [c, r, s] of arches) { p.push([c - r, y0]); for (let i = 0; i <= seg; i++) { const a = Math.PI * (1 - i / seg); p.push([c + Math.cos(a) * r, s + Math.sin(a) * r]); } p.push([c + r, y0]); }
  p.push([x1, y0], ...top); return p;
}
/** Block that has fallen or was put down beside the way: knocked off corners, some half sunk into the ground, some leaning on the others. */
const block = (k: Kit, x: number, y: number, z: number, s = 1): void => {
  marble(k, 'plain', stoneOf(k)); const sx = k.r(0.7, 1.7) * s, sy = k.r(0.45, 0.7) * s, sz = k.r(0.5, 0.95) * s, lean = k.chance(0.18) ? k.r(14, 28) * (k.chance(0.5) ? 1 : -1) : 0, sink = k.chance(0.3) ? k.r(0.1, 0.3) * sy : 0;
  chipped(k, x, y + 0.22 * s - sink + Math.sin(Math.abs(lean) * DEG) * sx * 0.3, z, sx, sy, sz, { yaw: k.r(0, 360), pitch: k.r(-9, 9), roll: k.r(-9, 9) + lean });
};

/** Round tower without a roof. `h(a)` is its broken top; the door looks along local +Z. */
function tower(k: Kit, x: number, z: number, r: number, T: number, h: (a: number) => number, door: number): void {
  const n = 60, w = 0.58 / r, dh = 2.7, at = (u: number): number => -u * Math.PI * 2 + Math.PI / 2;
  k.at(x, 0, z, () => {
    const top = (i: number): number => { const s = Math.floor(((i % n) + n) % n / 4) * 4; return Math.round(h((s / n) * Math.PI * 2) / 0.29) * 0.29; }, cut = Math.round((w / (Math.PI * 2)) * n * 2) / 2;
    for (let i = 0; i < n; i += 4) {
      const ht = top(i), a0 = i / n, a1 = (i + 4) / n, inDoor = i < 1 ? 0 : 0;
      for (const [R, s] of [[r, 1], [r - T, -1]] as const) {
        const y0 = -1; marble(k, 'ashlar', tone(k, s > 0 ? PALE : RAIN, 0.06));
        k.grid(4, 1, (u, v) => { const a = at(s > 0 ? lerp(a0, a1, u) : lerp(a1, a0, u)); return [Math.cos(a) * R, lerp(door && (i === 0 || i === n - 4) ? dh + 0.42 : y0, ht, v), Math.sin(a) * R]; }, { uv: (u, v) => { const a = lerp(a0, a1, s > 0 ? u : 1 - u) * Math.PI * 2 * r; return [a, lerp(door && (i === 0 || i === n - 4) ? dh + 0.42 : y0, ht, v)]; } });
        // Beside the door the wall of these two sectors goes down to the ground
        if (door && (i === 0 || i === n - 4)) { const d0 = (cut / n) + 0.0, [b0, b1] = i === 0 ? [d0, a1] : [a0, 1 - d0]; k.grid(2, 1, (u, v) => { const a = at(s > 0 ? lerp(b0, b1, u) : lerp(b1, b0, u)); return [Math.cos(a) * R, lerp(y0, dh + 0.42, v), Math.sin(a) * R]; }, { uv: (u, v) => [lerp(b0, b1, s > 0 ? u : 1 - u) * Math.PI * 2 * r, lerp(y0, dh + 0.42, v)] }); }
      }
      void inDoor;
      marble(k, 'plain', tone(k, RAIN)); k.grid(4, 1, (u, v) => { const a = at(lerp(a0, a1, u)), R = lerp(r, r - T, v); return [Math.cos(a) * R, ht, Math.sin(a) * R]; });
      for (const [a, q] of [[a0, top(i - 1)], [a1, top(i + 4)]] as const) if (q < ht - 0.05) { const c = Math.cos(at(a)), s = Math.sin(at(a)); k.quad([c * r, q, s * r], [c * (r - T), q, s * (r - T)], [c * (r - T), ht, s * (r - T)], [c * r, ht, s * r], { back: true }); }
    }
    if (door) { marble(k, 'plain', tone(k, CREAM)); for (const s of [-1, 1]) k.box(s * (door / 2 + 0.2), dh / 2, r - T / 2 + 0.05, 0.42, dh, T + 0.35, { bevel: 0.03 }); k.box(0, dh + 0.24, r - T / 2 + 0.08, door + 1.1, 0.5, T + 0.45, { bevel: 0.04 }); k.box(0, -0.25, r - T / 2 + 0.2, door + 1.0, 0.62, T + 0.7, { bevel: 0.03 }); k.opening(0, dh / 2 + 0.05, r - T / 2, door, dh - 0.3); }
    // String courses
    for (const y of [1.15, 4.65]) { marble(k, 'plain', tone(k, RAIN, 0.05)); k.hit(null, () => k.lathe([[r - 0.02, y - 0.16], [r + 0.10, y - 0.08], [r + 0.14, y + 0.06], [r - 0.02, y + 0.12]], 48, y < dh && door ? { a0: Math.PI / 2 + 0.24, a1: Math.PI * 2.5 - 0.24 } : {})); }
  });
}
const frontinus = prefab({
  id: 'pamukkale_frontinus', plain: 60, en: 'Frontinus Gate', tr: 'Frontinus Kapısı', cat: 'structure', tags: ['ruin', 'landmark', 'gap', 'pamukkale'], params: [], tex: TEX,
  build(k) {
    k.solid = 'concrete'; const T = 2.8, A: [number, number, number][] = [[-4.68, 1.56, 3.72], [0, 1.88, 3.72], [4.68, 1.56, 3.72]], H = 6.75;
    marble(k, 'ashlar', PALE).poly(arcade(-7.5, 7.5, -0.8, [[7.5, H], [-7.5, H]], A), [], T, { align: true });
    // Arches of wedge stones with a moulded edge, imposts, heavy foot stones
    k.hit(null, () => {
      for (const [c, r, s] of A) for (const f of [-1, 1]) { voussoirs(k, c, s, r - 0.025, r + 0.5, f > 0 ? T / 2 - 0.25 : -T / 2 - 0.07, f > 0 ? T / 2 + 0.07 : -T / 2 + 0.25, 11, 0, Math.PI, () => tone(k, PALE, 0.14)); voussoirs(k, c, s, r + 0.5, r + 0.64, f > 0 ? T / 2 - 0.2 : -T / 2 - 0.15, f > 0 ? T / 2 + 0.15 : -T / 2 + 0.2, 11, 0, Math.PI, () => tone(k, RAIN, 0.1)); }
      for (const [x0, x1] of [[-7.5, -6.24], [-3.12, -1.88], [1.88, 3.12], [6.24, 7.5]] as const) { marble(k, 'plain', tone(k, CREAM)); loft(k, [x0, -T / 2, x1, T / 2], 3.36, [[0, 0], [0.05, 0.08], [0.05, 0.14], [0.15, 0.27], [0.15, 0.37]]); }
      for (const [c, r, s] of A) for (const e of [-1, 1]) for (let y = 0; y < 5; y++) for (const f of [-1, 1]) if (k.chance(0.8)) { marble(k, 'plain', tone(k, HONEY, 0.16)); k.box(c + e * (r + 0.3), 0.34 + y * 0.67, f * (T / 2 + 0.015), 0.58, 0.645, 0.06, { bevel: 0.02 }); void s; }
      // Square holes of the clamps, robbed for their iron
      k.detail(35, () => { marble(k, 'plain', 0.12); for (let i = 0; i < 40; i++) { const x = k.r(-7.2, 7.2), y = k.r(0.4, 6.4); if (A.some(([c, r, s]) => Math.abs(x - c) < r + 0.7 && y < s + r + 0.7)) continue; for (const f of [-1, 1]) k.box(x, y, f * (T / 2 + 0.002), 0.09, 0.09, 0.012); } });
    });
    for (const [c, r] of A) marble(k, 'plain', tone(k, RAIN)).box(c, -0.2, 0, r * 2 + 0.2, 0.42, T + 0.5, { bevel: 0.05, align: true });
    for (const [x0, x1] of [[-7.5, -6.24], [-3.12, -1.88], [1.88, 3.12], [6.24, 7.5]] as const) weather(k, x0, x1, 0, H, T / 2 + 0.05, { streaks: 1.1, moss: 0.5 });
    // White marble: architrave with the letters for Domitian, and what stands of the brackets above
    marble(k, 'letters', NEW); k.hit(null, () => loft(k, [-7.45, -T / 2 - 0.06, 7.45, T / 2 + 0.06], H, [[0, 0], [0, 0.62]], { top: false, v: (h) => h })); marble(k, 'plain', NEW); k.hit(null, () => loft(k, [-7.45, -T / 2 - 0.06, 7.45, T / 2 + 0.06], H + 0.62, [[0, 0], [0.07, 0.08], [0.18, 0.13], [0.2, 0.3]])); solidBox(k, [-7.5, -T / 2 - 0.1, 7.5, T / 2 + 0.1], H, H + 0.92);
    for (const [x, w, h] of [[-6.75, 1.1, 1.3], [-5.5, 1.25, 1.18], [-4.05, 1.55, 0.55], [-1.5, 1.2, 1.25], [-0.1, 1.45, 1.4], [1.4, 1.35, 1.22], [3.4, 1.0, 0.45], [5.5, 1.5, 1.15], [6.9, 1.1, 1.3]] as const) for (const f of [-1, 1]) { const z = f * (T / 2 - 0.5), q = h * (f > 0 ? 1 : k.r(0.6, 1.05)); marble(k, 'plain', tone(k, k.chance(0.3) ? RAIN : CREAM)); k.box(x, H + 0.92 + q * 0.4, z, w, q * 0.8, 1.05, { bevel: 0.03 }); if (q > 0.7) k.box(x, H + 0.92 + q * 0.9, z + f * 0.1, w + 0.24, q * 0.22, 1.35, { bevel: 0.07 }); }
    rubble(k, [0.9, 0.74, 0.55]).box(0, H + 1.15, 0, 14.4, 0.5, 1.2, { align: true });
    // Towers: the western one stands, of the eastern one less than half is left
    tower(k, -11.7, -0.6, 4.7, 1.05, (a) => 7.4 + 0.55 * noise(a * 2.2, 3, 60) + (Math.cos(a - 2) > 0.4 ? 0.6 : 0), 1.15); tower(k, 11.7, -0.6, 4.7, 1.05, (a) => 3.9 + 1.3 * Math.sin(a * 1.0 + 0.6) + 0.5 * noise(a * 2.4, 8, 61), 1.15);
    for (let i = 0; i < 26; i++) { const x = k.r(6, 19), z = k.r(4.6, 9.5); if (Math.abs(x - 11.7) > 1.6) block(k, x, -0.05, z, k.r(0.7, 1.1)); } for (let i = 0; i < 14; i++) block(k, k.r(-18.5, -8), -0.05, k.r(-10, -6.4), k.r(0.7, 1.15));
    for (const [c, r, s] of [A[1]!, A[0]!, A[2]!]) k.opening(c, (s + r) / 2 + 0.1, 0, r * 2 - 0.2, s + r - 0.5);
  },
});
const south = prefab({
  id: 'pamukkale_south_gate', plain: 60, en: 'Byzantine gate', tr: 'Bizans Kapısı', cat: 'structure', tags: ['ruin', 'gap', 'pamukkale'], params: [seed(4)], tex: TEX,
  build(k) {
    k.solid = 'concrete'; const T = 2.4, r = 1.9, s = 3.1, H = 6.2;
    const front = fractured(k, -3.6, 3.6, 4.4, () => H, { block: 1.1, rough: 0.45, min: keep([[-2.75, 2.75, s + r + 0.7]]) }); marble(k, 'ashlar', HONEY).poly(arcade(-3.6, 3.6, -0.8, front.slice(2), [[0, r, s]]), [], T, { align: true });
    for (const [x0, x1, y0] of [[-3.6, -r - 0.1, 0], [r + 0.1, 3.6, 0], [-r, r, s + r + 0.6]] as const) weather(k, x0, x1, y0, topOf(front), T / 2, { foot: y0 ? 0 : 1.1 });
    for (const f of [-1, 1]) k.hit(null, () => voussoirs(k, 0, s, r - 0.02, r + 0.55, f > 0 ? T / 2 - 0.3 : -T / 2 - 0.08, f > 0 ? T / 2 + 0.08 : -T / 2 + 0.3, 11, 0, Math.PI, () => tone(k, PALE, 0.16)));
    marble(k, 'plain', CREAM); k.hit(null, () => { k.box(0, s - 0.1, 0, r * 2 + 1.2, 0.02, 0.02); });
    // Two square towers built from everything that lay around
    for (const e of [-1, 1]) {
      const x = e * 6.6, h = e < 0 ? 7.6 : 5.4; k.at(x, 0, 0.2, () => { const q = fractured(k, -3, 3, -0.9, (u) => h + 0.5 * Math.sin(u * 1.4 + e), { block: 1.1, rough: 0.6 }); marble(k, 'ashlar', tone(k, PALE)).poly(q, [], 5.4, { align: true }); weather(k, -3, 3, 0, topOf(q), 2.7, { streaks: 0.5 }); k.hit(null, () => { for (let i = 0; i < 18; i++) { marble(k, k.chance(0.25) ? 'carved' : 'plain', stoneOf(k)); k.box(k.r(-2.6, 2.6), k.r(0.2, h - 1), (k.chance(0.5) ? 1 : -1) * 2.71, k.r(0.6, 1.5), k.r(0.35, 0.7), 0.08, { bevel: 0.02 }); } }); });
      k.at(e * 13.6, 0, 0, () => { const q = fractured(k, -4.2, 4.2, -0.9, (u) => 3.2 - 0.42 * u * e + 0.4 * Math.sin(u * 2), { block: 0.9, rough: 0.8 }); marble(k, 'ashlar', tone(k, RAIN)).poly(q, [], 1.9, { align: true }); weather(k, -4.2, 4.2, 0, topOf(q), 0.95); });
    }
    k.opening(0, (s + r) / 2, 0, r * 2 - 0.2, s + r - 0.5);
  },
});

// ───────── street

const paving = prefab({
  id: 'pamukkale_paving', plain: 60, en: 'Travertine paving', tr: 'Traverten döşeme', cat: 'structure', tags: ['pamukkale'], tex: TEX, params: [num('piece', 'Piece', 'Parça', 0, 0, 9)],
  build(k, p) {
    const L = 45, z0 = p.n('piece') * L, W = 14, len = Math.min(L, STREET_LEN + 14 - z0); if (len < 1) return; k.solid = 'concrete'; k.shadow = false; marble(k, 'paving', [0.90, 0.80, 0.67]);
    const y = (x: number, z: number): number => 0.045 * noise(x / 1.7, z / 1.4, 70) + 0.05 * noise(x / 5, z / 6, 71) - 0.05 * Math.max(0, Math.abs(x) - 6.2);
    k.grid(20, Math.round(len / 0.9), (u, v) => [lerp(-W / 2, W / 2, u) + (u === 0 || u === 1 ? 0.5 * noise(v * len / 2, z0, 72) : 0), y(lerp(-W / 2, W / 2, u), -(z0 + v * len)), -(z0 + v * len)], { uv: (u, v) => [u * W, z0 + v * len] }); k.shadow = true;
    for (const e of [-1, 1]) for (let s = z0; s < z0 + len; s += 1.7) if (!k.chance(0.25)) { marble(k, 'plain', stoneOf(k)); k.box(e * (W / 2 + 0.25), 0.03, -s - 0.8, 0.7, 0.42 + k.r(-0.05, 0.12), 1.62, { bevel: 0.05 }); }
  },
});
/** Eight bays of the front of shops: square pillars with a half column towards the street (+Z). */
const pillars = prefab({
  id: 'pamukkale_pillars', plain: 40, en: 'Pillars of the street', tr: 'Cadde sütunları', cat: 'structure', tags: ['ruin', 'gap', 'pamukkale'], tex: TEX, params: [num('ruin', 'Ruin (share)', 'Yıkıklık', 0.3, 0, 1, 0.05), num('count', 'Bays', 'Açıklık sayısı', 7, 2, 10), bool('wall', 'Back wall', 'Arka duvar', true), seed(1)],
  build(k, p) {
    k.solid = 'concrete'; const n = p.n('count') + 1, a = 2.72, H = 4.55, x = (i: number): number => (i - (n - 1) / 2) * a, up = Array.from({ length: n }, () => !k.chance(p.n('ruin'))), beam = Array.from({ length: n - 1 }, (_, i) => up[i]! && up[i + 1]! && k.chance(0.85 - p.n('ruin')));
    // Some that stand lost their capital, then nothing rests on them
    const cap = up.map((u, i) => u && (beam[i - 1] || beam[i] || !k.chance(0.35)));
    for (let i = 0; i < n; i++) {
      const h = up[i] ? H : k.chance(0.35) ? 0.5 : H * k.r(0.25, 0.8), c = tone(k, k.pick([HONEY, HONEY, PALE, CREAM]), 0.12), cx = x(i); marble(k, 'plain', tone(k, RAIN)).box(cx, -0.15, 0.1, 1.05, 0.62, 1.35, { bevel: 0.05 });
      // Drums of the pillar, slightly out of line
      // Beyond a few metres one box throws the shadow of all the drums
      k.range = [0, 1e5]; caster(k, 1e5, () => { marble(k, 'plain', c).box(cx, 0.16 + (h - 0.16) / 2, -0.12, 0.58, Math.max(0.1, h - 0.22), 0.52); });
      let y = 0.16; while (y < h - 0.05) { const q = Math.min(h - y, k.r(0.75, 1.5)), ox = k.r(-0.02, 0.02), oz = k.r(-0.018, 0.018); marble(k, 'plain', k.chance(0.18) ? tone(k, k.pick([RAIN, CREAM]), 0.1) : ((q) => [c[0] * q, c[1] * q, c[2] * q * k.r(0.95, 1.03)] as P3)(k.r(0.8, 1.08))); chipped(k, cx + ox, y + q / 2, -0.12 + oz, 0.62, q - 0.012, 0.56, { bevel: 0.025, chip: 0.22, size: 0.4, end: 0.12 }); k.hit(null, () => k.cyl([cx + ox, y, 0.17 + oz], [cx + ox, y + q - 0.012, 0.17 + oz], 0.29, 0.285, 14, { caps: true })); y += q; } k.range = undefined;
      if (!up[i] && h > 0.6) { marble(k, 'plain', c); k.chunk(cx, h + 0.02, -0.05, 0.62, 0.28, 0.6, 0.3); }
      if (up[i] && !cap[i]) block(k, cx + k.r(-1.1, 1.1), -0.02, k.r(1.1, 2), 0.8);
      if (cap[i]) { marble(k, 'plain', tone(k, RAIN, 0.08)); k.hit(null, () => { k.cyl([cx, H, 0.17], [cx, H + 0.16, 0.17], 0.29, 0.40, 14, { caps: true }); loft(k, [cx - 0.31, -0.40, cx + 0.31, 0.16], H, [[0, 0], [0.04, 0.05], [0.13, 0.15], [0.13, 0.18]]); }); k.box(cx, H + 0.28, 0.03, 0.98, 0.22, 1.02, { bevel: 0.03 }); }
      else if (k.chance(0.6)) block(k, cx + k.r(-0.8, 0.8), -0.02, k.r(1, 1.9));
    }
    for (let i = 0; i < n - 1; i++) {
      if (beam[i]) { marble(k, 'plain', tone(k, k.chance(0.5) ? RAIN : HONEY)); k.box((x(i) + x(i + 1)) / 2, H + 0.72, 0.02, a - 0.015, 0.64, 0.66, { bevel: 0.03 }); k.hit(null, () => { for (const [d, y] of [[0.35, 0.6], [0.39, 0.86]] as const) k.box((x(i) + x(i + 1)) / 2, H + y, d, a - 0.02, 0.2, 0.06); }); if (k.chance(0.45)) { marble(k, 'plain', stoneOf(k)); k.box((x(i) + x(i + 1)) / 2 + k.r(-0.3, 0.3), H + 1.24, 0.08, k.r(1.4, 2.4), 0.4, 0.95, { bevel: 0.05 }); } }
      if (up[i] && up[i + 1]) k.opening((x(i) + x(i + 1)) / 2, H / 2 + 0.2, 0, a - 0.75, H - 0.5);
      // Low walls between some pillars
      if (k.chance(0.32)) { marble(k, 'ashlar', stoneOf(k)); k.box((x(i) + x(i + 1)) / 2, 0.35, -0.1, a - 0.66, 0.95, 0.4, { bevel: 0.03, align: true }); }
    }
    if (p.b('wall')) k.at(0, 0, -5.6, () => { const q = fractured(k, x(0) - 1, x(n - 1) + 1, -0.8, (u) => 2 + 1.1 * Math.sin(u * 0.33 + p.n('seed')) + 0.4 * Math.sin(u * 1.1), { block: 1, rough: 0.7 }); marble(k, 'ashlar', tone(k, PALE)).poly(q, [], 0.8, { align: true }); weather(k, x(0) - 1, x(n - 1) + 1, 0, topOf(q), 0.4); });
    for (let i = 0; i < 9; i++) block(k, k.r(x(0), x(n - 1)), -0.02, k.r(-4.6, -1.2), k.r(0.6, 1));
  },
});
const single = prefab({
  id: 'pamukkale_column', plain: 34, en: 'Travertine column', tr: 'Traverten sütun', cat: 'structure', tags: ['ruin', 'pamukkale'], tex: TEX, params: [select('state', 'State', 'Durum', 'whole', [['whole', 'Whole', 'Tam'], ['shaft', 'Without capital', 'Başlıksız'], ['stump', 'Broken', 'Kırık'], ['lying', 'Lying', 'Yatık']]), num('height', 'Height (m)', 'Boy (m)', 4.6, 0.5, 9, 0.1), num('d', 'Diameter (m)', 'Çap (m)', 0.6, 0.2, 1.4, 0.02), bool('marble', 'Marble', 'Mermer', false), seed(1)],
  build(k, p) {
    const s = p.s('state'), d = p.n('d'), h = p.n('height'), c: P3 = p.b('marble') ? tone(k, NEW) : stoneOf(k); k.solid = 'concrete';
    if (s === 'lying') { let x = -h / 2; while (x < h / 2) { const l = k.r(0.9, 1.8), j = k.r(-0.12, 0.12), r = d / 2; marble(k, 'plain', c); k.at(0, 0, j, () => k.cyl([x, r - 0.08, 0], [x + l, r - 0.08 + k.r(-0.05, 0.05), k.r(-0.1, 0.1)], r, r * 0.97, 18, { caps: true })); x += l + 0.08; } capital(k, h / 2 + 0.9, 0, 0.3, d * 0.42, d * 1.05, c, 30); k.cbox(h / 2 + 0.9, d * 0.5, 0.3, d * 1.2, d, d * 1.2); return; }
    marble(k, 'plain', RAIN).box(0, -0.4, 0, d * 1.75, 0.86, d * 1.75, { bevel: 0.03 }); column(k, 0, 0, 0, h, d, { capital: s === 'whole', broken: s === 'stump', shade: c, far: 38 });
  },
});
const wallDef = prefab({
  id: 'pamukkale_wall', plain: 40, en: 'Wall of travertine blocks', tr: 'Traverten blok duvar', cat: 'structure', tags: ['ruin', 'pamukkale'], tex: TEX,
  params: [num('length', 'Length (m)', 'Uzunluk (m)', 9, 1, 40, 0.5), num('height', 'Height (m)', 'Boy (m)', 1.6, 0.3, 12, 0.1), num('thick', 'Thickness (m)', 'Kalınlık (m)', 0.9, 0.3, 3, 0.1), num('door', 'Door (m)', 'Kapı (m)', 0, 0, 5, 0.1), select('kind', 'Stone', 'Taş', 'ashlar', [['ashlar', 'Squared blocks', 'Kesme taş'], ['rubble', 'Rubble', 'Moloz']]), seed(1)],
  build(k, p) {
    const L = p.n('length'), H = p.n('height'), T = p.n('thick'), w = p.n('door'), ph = k.r(0, 9), kind = p.s('kind'), c = tone(k, k.pick([PALE, RAIN, HONEY])); k.solid = 'concrete';
    const lintel = Math.min(H - 0.7, w * 1.45), rough = kind === 'rubble';
    const top = fractured(k, -L / 2, L / 2, -1.3, (x) => (w && Math.abs(x) < w / 2 + 0.9 ? H : H * (0.72 + 0.26 * Math.sin(x * 0.6 + ph) + 0.1 * Math.sin(x * 1.9 + ph))), { block: rough ? 0.8 : 1, course: rough ? 0.34 : 0.5, rough: rough ? 0.9 : 0.6, min: w ? keep([[-w / 2 - 0.6, w / 2 + 0.6, lintel + 0.64]]) : undefined });
    if (kind === 'rubble') rubble(k, [0.94, 0.8, 0.62]); else marble(k, 'ashlar', c); k.poly(top, w ? [rect(-w / 2, -1.2, w / 2, Math.min(H - 0.7, w * 1.45))] : [], T, { align: true });
    if (w) { const y = Math.min(H - 0.7, w * 1.45); marble(k, 'plain', tone(k, CREAM)); k.box(0, y + 0.3, 0, w + 0.9, 0.6, T + 0.16, { bevel: 0.04 }); for (const s of [-1, 1]) k.box(s * (w / 2 + 0.14), y / 2 - 0.2, 0, 0.3, y + 0.4, T + 0.12, { bevel: 0.03 }); k.opening(0, y / 2, 0, w, y - 0.2); }
    for (const [x0, x1, y0] of (w ? [[-L / 2, -w / 2 - 0.2, 0], [w / 2 + 0.2, L / 2, 0], [-w / 2, w / 2, lintel + 0.6]] : [[-L / 2, L / 2, 0]]) as [number, number, number][]) weather(k, x0, x1, y0, topOf(top), T / 2, { foot: y0 ? 0 : 1, moss: rough ? 0.5 : 0.3 });
    for (let i = 0; i < L / 2.4; i++) block(k, k.r(-L / 2, L / 2), -0.08, (k.chance(0.5) ? 1 : -1) * (T / 2 + k.r(0.4, 1.8)), k.r(0.55, 1));
  },
});
const heap = prefab({
  id: 'pamukkale_blocks', plain: 34, en: 'Fallen blocks', tr: 'Devrik bloklar', cat: 'prop', tags: ['ruin', 'pamukkale'], tex: TEX, params: [num('count', 'Pieces', 'Parça', 14, 1, 60), num('radius', 'Radius (m)', 'Yarıçap (m)', 4, 0.5, 14, 0.5), seed(1)],
  build(k, p) { k.solid = 'concrete'; const n = p.n('count'), R = p.n('radius'); for (let i = 0; i < n; i++) { const a = k.r(0, 6.28), r = R * Math.sqrt(k.rnd()), x = Math.cos(a) * r, z = Math.sin(a) * r, t = k.rnd(); if (t < 0.72) block(k, x, -0.12, z, k.r(0.6, 1.25)); else if (t < 0.88) { const q = k.r(0.24, 0.36), l = k.r(0.8, 1.6), b = k.r(0, 3.14); marble(k, 'plain', stoneOf(k)).cyl([x - Math.cos(b) * l / 2, q - 0.08, z - Math.sin(b) * l / 2], [x + Math.cos(b) * l / 2, q - 0.08, z + Math.sin(b) * l / 2], q, q, 14, { caps: true }); } else marble(k, 'plain', stoneOf(k)).chunk(x, 0.2, z, k.r(0.7, 1.5), k.r(0.5, 0.9), k.r(0.6, 1.2), 0.22); } },
});

// ───────── theatre

const theatre = prefab({
  id: 'pamukkale_theatre', low: 45, en: 'Theatre of Hierapolis', tr: 'Hierapolis Tiyatrosu', cat: 'structure', tags: ['ruin', 'landmark', 'gap', 'pamukkale'], params: [seed(5)], tex: TEX,
  build(k) {
    // Cavea around +X, stage towards -X
    k.solid = 'concrete'; const A = CAVEA.half * DEG, run = 0.72, up = 0.4, R0 = CAVEA.r0;
    const tier = (r: number, y: number, n: number): P2[] => { const p: P2[] = [[r, y - 0.05]]; for (let i = 0; i < n; i++) p.push([r + i * run, y + (i + 1) * up - 0.09], [r + i * run - 0.03, y + (i + 1) * up - 0.07], [r + i * run - 0.03, y + (i + 1) * up], [r + i * run + 0.4, y + (i + 1) * up], [r + i * run + 0.42, y + (i + 1) * up - 0.05], [r + (i + 1) * run, y + (i + 1) * up - 0.05]); return p; };
    const t1 = tier(R0, 1.75, 23), e1 = t1.at(-1)!, w1: P2 = [e1[0] + 2.65, e1[1]], t2 = tier(w1[0], e1[1] + 1.05, 27), e2 = t2.at(-1)!, SEAT: P3 = [0.80, 0.755, 0.68];
    const O = { a0: -A, a1: A, solidSeg: 44, inside: true, crease: 20 }, plainRow = (t: P2[]): P2[] => t.filter((_, i) => i === 0 || i % 6 === 3 || i % 6 === 4 || i % 6 === 0);
    const shade = (a: number, y: number): number => 0.9 + 0.13 * noise(a * 9, y * 0.9, 80) + 0.07 * noise(a * 31, y * 2.5, 81);
    k.range = [0, 14]; k.hit(null, () => { marble(k, 'ashlar', SEAT).lathe(t1.concat([w1]), 96, { ...O, shade }); marble(k, 'ashlar', [0.76, 0.72, 0.64]).lathe([w1, [w1[0], e1[1] + 1.05], ...t2, [e2[0] + 1.6, e2[1]]], 96, { ...O, shade }); });
    // From the next wedge on two edges per row are enough
    k.hit(null, () => { k.range = [14, 210]; const edges = (t: P2[]): P2[] => t.filter((_, i) => i === 0 || i % 6 === 3 || i % 6 === 0); marble(k, 'ashlar', SEAT).lathe(edges(t1).concat([w1]), 72, { ...O, shade }); marble(k, 'ashlar', [0.76, 0.72, 0.64]).lathe([w1, [w1[0], e1[1] + 1.05], ...edges(t2), [e2[0] + 1.6, e2[1]]], 72, { ...O, shade }); });
    k.hit(null, () => { k.range = [210, 1e5]; const far = (t: P2[]): P2[] => t.filter((_, i) => i % 24 === 4 || i % 24 === 16); marble(k, 'ashlar', [0.72, 0.68, 0.6]).lathe([[R0, 1.7], ...far(t1), w1, [w1[0], e1[1] + 1.05], ...far(t2), [e2[0] + 1.6, e2[1]]], 40, { ...O }); }); k.range = undefined;
    k.collide([], []); { const pr = [...plainRow(t1), w1, [w1[0], e1[1] + 1.05] as P2, ...plainRow(t2), [e2[0] + 1.6, e2[1]] as P2], S = 40, pts: P3[] = [], tri: number[] = []; for (let i = 0; i <= S; i++) { const a = lerp(-A, A, i / S); for (const [r, y] of pr) pts.push([Math.cos(a) * r, y, Math.sin(a) * r]); } const m = pr.length; for (let i = 0; i < S; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, c = a + m; tri.push(a, c + 1, a + 1, a, c, c + 1); } k.collide(pts, tri); }
    // Podium of the orchestra, floor
    marble(k, 'plain', CREAM).lathe([[R0 - 0.85, -0.2], [R0 - 0.85, 1.35], [R0 - 0.95, 1.45], [R0 - 0.95, 1.7], [R0, 1.76]], 72, { ...O, a0: -A * 0.985, a1: A * 0.985 }); marble(k, 'paving', [0.82, 0.76, 0.65]).box(1, -0.3, 0, 24, 0.7, 23, { align: true, skip: '-y' });
    // Gaps where seats were taken, grass has not reached them: dark steps of core
    k.hit(null, () => k.detail(160, () => { for (let i = 0; i < 26; i++) { const u = k.chance(0.7), t = u ? t2 : t1, n = u ? 27 : 23, j = k.i(3, n - 2), a = k.r(-A + 0.06, A - 0.06), l = k.r(0.8, 2.6), r = t[0]![0] + j * run, y = t[0]![1] + 0.05 + j * up; k.at(0, 0, 0, () => rubble(k, 0.8).box(r + 0.1, y + 0.1, 0, 0.5, 0.42, l, { bevel: 0.12 }), -a / DEG); } }));
    // Stairways between the wedges
    k.detail(70, () => { for (const [t, m, n] of [[t1, 23, 8], [t2, 27, 9]] as const) for (let i = 0; i <= n; i++) { const a = lerp(-A + 0.025, A - 0.025, i / n); marble(k, 'plain', [0.86, 0.81, 0.72]); k.at(0, 0, 0, () => { for (let j = 0; j < m; j++) k.box(t[0]![0] + j * run - 0.2, t[0]![1] + (j + 0.25) * up - 0.02, 0, 0.42, up * 0.5 + 0.08, 0.72, { skip: '-x-y' }); }, -a / DEG); } }, true);
    // Outer wall and what stands of the gallery
    const edge = e2[0] + 1.6, yTop = e2[1];
    for (let s = 0; s < 34; s++) { const a = lerp(-A, A, (s + 0.5) / 34), g = Math.abs(s - 16.5) / 17; if (s % 9 === 5) continue; k.at(Math.cos(a) * (edge + 0.35), yTop, Math.sin(a) * (edge + 0.35), () => marble(k, 'ashlar', stoneOf(k)).poly(fractured(k, -2.75, 2.75, -7 - 12 * smooth(0.75, 1, g), () => 0.35 + 1.5 * (s % 5 === 2 ? 0.2 : 1) * noise(s * 0.7, 2, 82) ** 2 + 0.5, { block: 1, rough: 0.6 }), [], 0.95, { align: true }), -a / DEG - 90); }
    // End walls of the cavea: mighty blocks on arches
    const sec: P2[] = [[R0 - 0.85, -1.4], [R0 - 0.85, 1.75], ...t1.filter((_, i) => i % 6 === 4), w1, [w1[0], e1[1] + 1.05], ...t2.filter((_, i) => i % 6 === 4), [edge, yTop], [edge, -1.4]];
    for (const e of [-1, 1]) k.at(0, 0, 0, () => { marble(k, 'ashlar', HONEY).poly(sec, [archOpening(34.5, 2.3, 4.6)], 1.4, { z: e * 0.7, align: true }); k.hit(null, () => voussoirs(k, 34.5, 4.6, 2.28, 2.9, e * 0.7 - 0.78, e * 0.7 + 0.78, 13, 0, Math.PI, () => tone(k, PALE, 0.14))); }, (e * -A) / DEG);
    // Stage building, local frame: +Z looks at the seats, floor of the stage at F
    k.at(-7.8, 0, 0, () => stage(k), 90);
  },
});
const archOpening = (c: number, r: number, spring: number, y0 = -1.3): P2[] => { const p: P2[] = [[c - r, y0], [c + r, y0]]; for (let i = 0; i <= 12; i++) { const a = (Math.PI * i) / 12; p.push([c + Math.cos(a) * r, spring + Math.sin(a) * r]); } return p; };
function stage(k: Kit): void {
  const F = 3.25, L = 20, D = 8.6, W = F + 7.3; k.solid = 'concrete';
  // Front of the stage: ten half columns, niches and three doors
  const bays = 11, bw = (L * 2 - 6) / bays, holes: P2[][] = [], deep: [number, boolean][] = []; for (let i = 0; i < bays; i++) { const x = (i - 5) * bw, door = i === 5 || i === 2 || i === 8; holes.push(door ? rect(x - 0.75, 0.05, x + 0.75, 2.3) : (() => { const q = archOpening(x, 0.72, 1.55, 0.55); return q; })()); deep.push([x, door]); }
  marble(k, 'plain', PALE).poly(rect(-L + 3, -0.4, L - 3, F - 0.5), holes, 0.9, { z: -0.45, align: true });
  for (const [x, door] of deep) { k.hit(null, () => rubble(k, door ? 0.16 : 0.55).box(x, 1.3, door ? -1.4 : -0.72, 1.7, 2.6, 0.1)); }
  for (let i = 0; i <= bays; i++) column(k, (i - 5.5) * bw, 0, 0.2, F - 0.5, 0.36, { cap: 0.36, shade: tone(k, CREAM), far: 45 });
  marble(k, 'plain', CREAM); k.hit(null, () => loft(k, [-L + 2.8, -0.9, L - 2.8, 0.28], F - 0.5, [[0, 0], [0, 0.18], [0.05, 0.2], [0.07, 0.34], [0.2, 0.42], [0.2, 0.5]], { sides: '+z+x-x' }));
  marble(k, 'paving', [0.93, 0.88, 0.8]).box(0, F - 0.12, -D / 2 - 0.1, L * 2, 0.24, D + 0.35, { align: true }); marble(k, 'ashlar', HONEY); for (const s of [-1, 1]) k.box(s * (L - 1.5), F / 2 - 0.25, -D / 2 - 0.5, 3, F - 0.1, D - 0.4, { align: true });
  // Wall behind the stage: honey coloured blocks, broken top, five doors that are open to the back
  const doors: [number, number, number][] = [[0, 2.3, 4.5], [-6.9, 1.9, 3.7], [6.9, 1.9, 3.7], [-15, 1.7, 3.1], [15, 1.7, 3.1]], top = (x: number): number => W - 0.4 + 0.9 * noise(x * 0.24, 4, 83) + (x < -16.5 ? 2.2 : 0) - (x > 14 ? 1.4 : 0) + (Math.abs(x - 10.9) < 2 ? 1.1 : 0);
  const wallZ = -D - 0.75; marble(k, 'ashlar', [0.82, 0.55, 0.33]).poly(fractured(k, -L, L, -0.6, top, { block: 1.4, rough: 0.5, min: keep([...doors.map(([x, w, h]) => [x - w / 2 - 0.6, x + w / 2 + 0.6, F + h + 0.95] as const), [9.2, 12.6, F + 7.8]]) }), [...doors.map(([x, w, h]) => rect(x - w / 2, F + 0.02, x + w / 2, F + h)), archOpening(10.9, 1.05, F + 6.2, F + 5.2)], 1.5, { z: wallZ, align: true });
  for (const [x, w, h] of doors) { k.hit(null, () => { for (const [a, d] of [[0.42, 0.12], [0.27, 0.18], [0.13, 0.23]] as const) { marble(k, 'plain', tone(k, CREAM, 0.05)); for (const s of [-1, 1]) k.box(x + s * (w / 2 + a / 2), F + h / 2, wallZ + 0.75 + d / 2, a, h, d, { skip: '-z' }); k.box(x, F + h + a / 2, wallZ + 0.75 + d / 2, w + a * 2, a, d, { skip: '-z' }); } marble(k, 'plain', NEW); loft(k, [x - w / 2 - 0.42, wallZ + 0.75, x + w / 2 + 0.42, wallZ + 0.9], F + h + 0.42, [[0, 0], [0.04, 0.12], [0.18, 0.24], [0.22, 0.36]], { sides: '+z+x-x' }); }); k.opening(x, F + h / 2, wallZ, w, h - 0.15); }
  // Podia with reliefs, on them the lower order that was set up again
  const pod = (x0: number, x1: number, z: number): void => { const r: Rect = [x0, wallZ + 0.72, x1, z]; marble(k, 'plain', CREAM); k.hit(null, () => { loft(k, r, F, [[0.12, 0], [0.12, 0.16], [0, 0.28]], { sides: '+z+x-x', top: false }); marble(k, 'carved', NEW); loft(k, r, F, [[0, 0.28], [0, 0.92]], { sides: '+z+x-x', top: false, v: (h) => (h - 0.28) / 0.64 }); marble(k, 'plain', NEW); loft(k, r, F, [[0, 0.92], [0.13, 1.02], [0.13, 1.14]], { sides: '+z+x-x' }); }); solidBox(k, r, F, F + 1.14, 0.08); };
  const P = F + 1.14, zc = wallZ + 1.62, hc = 4.75, E = 0.78;
  for (const s of [-1, 1]) {
    pod(s > 0 ? 1.75 : -5.35, s > 0 ? 5.35 : -1.75, wallZ + 2.25); pod(s > 0 ? 8.5 : -13.2, s > 0 ? 13.2 : -8.5, wallZ + 2.05);
    const xs = [2.15, 4.95, 8.9, 10.85, 12.8]; xs.forEach((x, i) => column(k, s * x, P, zc, hc, 0.5, { cap: 0.58, shade: i % 2 ? [1, 0.97, 0.92] : [0.93, 0.95, 0.97], far: 75, flutes: i === 1 }));
    // Beams, broken off towards the ends
    for (const [a, b] of [[1.85, 5.25], [8.6, 13.1]] as const) entablature(k, s > 0 ? [a, wallZ + 0.8, b, zc + 0.27] : [-b, wallZ + 0.8, -a, zc + 0.27], P + hc, E, { shade: NEW, sides: '+z+x-x', far: 70 });
    statue(k, s * 3.55, P, zc + 0.05, 1.95, 0, { seed: 11 + s, head: s > 0, shade: [0.92, 0.89, 0.84] }); if (s > 0) statue(k, 10, P, zc, 1.85, 0, { seed: 17, head: false, shade: [0.9, 0.86, 0.8] });
    k.at(s * 3.55, P + hc + E, 0, () => { marble(k, 'plain', NEW); k.chunk(0.2, 0.25, zc - 0.3, 1.9, 0.6, 0.8, 0.12); });
  }
  // Rooms behind the stage and the outer front with its arches
  const back = -17.4, BH = F + 5; marble(k, 'ashlar', HONEY).poly(fractured(k, -L, L, -1.6, (x) => BH - (x > 9 ? 1.2 : 0) + 0.5 * noise(x * 0.3, 5, 84), { block: 1.3, rough: 0.5, min: keep([-14, -10.4, -6.9, -3.45, 0, 3.45, 6.9, 10.4].map((x) => { const r = x === 0 || Math.abs(x) === 6.9 ? 1.25 : 0.85; return [x - r - 0.5, x + r + 0.5, F + 2.1 + r + 0.75] as const; })) }), [-14, -10.4, -6.9, -3.45, 0, 3.45, 6.9, 10.4].map((x) => archOpening(x, x === 0 || Math.abs(x) === 6.9 ? 1.25 : 0.85, F + 2.1, F + 0.05)), 1.2, { z: back, align: true });
  k.hit(null, () => { for (const x of [-14, -10.4, -6.9, -3.45, 0, 3.45, 6.9, 10.4]) { const r = x === 0 || Math.abs(x) === 6.9 ? 1.25 : 0.85; for (const f of [-1, 1]) voussoirs(k, x, F + 2.1, r - 0.02, r + 0.4, back + f * 0.6 - 0.07, back + f * 0.6 + 0.07, 9, 0, Math.PI, () => tone(k, PALE, 0.15)); } });
  for (const x of [0, -6.9, 6.9]) k.opening(x, F + 1.65, back, 2.3, 3);
  marble(k, 'paving', [0.74, 0.66, 0.54]).box(0, F - 0.25, (wallZ - 0.75 + back + 0.6) / 2, L * 2 - 1, 0.5, 7.2, { align: true }); marble(k, 'ashlar', PALE); for (const s of [-1, 1]) k.at(s * (L - 0.6), 0, (wallZ + back) / 2, () => k.poly(fractured(k, -4.6, 4.6, -1.6, (u) => BH + 0.8 + 0.3 * Math.sin(u * 2), { block: 1, rough: 0.6, min: keep([[-2.2, 2.2, 3.9]]) }), [archOpening(0, 1.5, 1.6, -1.5)], 1.2, { align: true }), 90);
  for (let i = 0; i < 26; i++) block(k, k.r(-18, 18), -0.4, back - k.r(1.6, 6), k.r(0.8, 1.3));
}

// ───────── baths, tombs, fortress

/** Halls of the Roman baths, today the museum: barrel vaults of big blocks, both ends open. */
const baths = prefab({
  id: 'pamukkale_baths', plain: 60, en: 'Vaults of the Roman baths', tr: 'Roma Hamamı tonozları', cat: 'structure', tags: ['ruin', 'gap', 'pamukkale'], params: [seed(3)], tex: TEX,
  build(k) {
    k.solid = 'concrete'; const T = 20, B: [number, number, number][] = [[-8.2, 2.9, 5.2], [0, 3.6, 5.6], [8.2, 2.9, 5.2]], H = 11.4, X = 13;
    const top = fractured(k, -X, X, 0, (x) => H - 1.5 * Math.abs(x / X) ** 3 + 0.4 * Math.sin(x * 0.9), { block: 1.4, course: 0.56, rough: 0.6, min: keep(B.map(([c, r, s]) => [c - r - 1, c + r + 1, s + r + 1.3] as const)) }).slice(2);
    marble(k, 'ashlar', PALE).poly(arcade(-X, X, -1.2, top, B, 18), [], T, { align: true });
    k.hit(null, () => { for (const [c, r, s] of B) for (const f of [-1, 1]) voussoirs(k, c, s, r - 0.03, r + 0.75, f * (T / 2) - 0.12, f * (T / 2) + 0.12, 15, 0, Math.PI, () => tone(k, HONEY, 0.16)); for (let i = 0; i < 44; i++) { marble(k, 'plain', tone(k, k.pick([HONEY, RAIN, PALE]), 0.18)); const x = k.r(-X + 0.8, X - 0.8), y = k.r(0.3, H - 2.5), f = k.chance(0.5) ? 1 : -1; if (B.some(([c, r, s]) => Math.abs(x - c) < r + 1.4 && y < s + r + 1.2)) continue; k.box(x, y, f * (T / 2 + 0.02), k.r(0.9, 1.9), 0.56, 0.1, { bevel: 0.03 }); } });
    // Lining of the vaults: courses of long blocks
    k.hit(null, () => { for (const [c, r, s] of B) { marble(k, 'ashlar', [0.86, 0.68, 0.47]); const L = Math.PI * r + s * 2, R = r - 0.02; k.grid(26, 6, (u, v) => { const q = u * L, z = lerp(-T / 2 + 0.06, T / 2 - 0.06, v); if (q < s) return [c + R, q, z]; if (q > L - s) return [c - R, L - q, z]; const a = (q - s) / r; return [c + Math.cos(a) * R, s + Math.sin(a) * R, z]; }, { uv: (u, v) => [v * T, u * L], back: true }); } });
    marble(k, 'paving', [0.8, 0.74, 0.63]).box(0, -0.2, 0, 25, 0.44, T + 2, { align: true, skip: '-y' });
    // Side rooms that lost their roof
    for (const e of [-1, 1]) { k.at(e * 19, 0, -T / 2 + 1, () => { const q = fractured(k, -6, 6, -1.2, (u) => 6.4 - 0.42 * (u * e + 6) * 0.9 + 0.5 * Math.sin(u * 1.7), { block: 1.2, rough: 0.7, min: keep([[-e * 1.5 - 2, -e * 1.5 + 2, 4]]) }); marble(k, 'ashlar', stoneOf(k)).poly(q, [archOpening(-e * 1.5, 1.35, 2, -1)], 1.5, { align: true }); }); k.opening(e * 19 - e * 1.5, 1.7, -T / 2 + 1, 2.5, 3); }
    for (let i = 0; i < 30; i++) block(k, k.r(-24, 24), -0.05, (k.chance(0.5) ? 1 : -1) * k.r(T / 2 + 2, T / 2 + 6), k.r(0.8, 1.4)); for (const x of [-4.4, 4.4]) k.hit(null, () => k.detail(60, () => { for (const z of [-5, 0, 5]) statue(k, x, 0.02, z, 2, x < 0 ? 90 : -90, { seed: Math.round(z) + 30, head: z !== 0, shade: NEW }); }));
    for (const [c, r, s] of [B[1]!, B[0]!, B[2]!]) k.opening(c, (s + r) / 2, 0, r * 2 - 0.4, s + r - 0.7);
  },
});
const lid = (k: Kit, w: number, l: number, y: number, c: P3): void => { marble(k, 'plain', c); k.poly([[-w / 2 - 0.08, y], [w / 2 + 0.08, y], [w / 2 + 0.08, y + 0.14], [0, y + 0.56], [-w / 2 - 0.08, y + 0.14]], [], l + 0.16, { bevel: 0.03, align: false }); k.hit(null, () => k.detail(85, () => { for (const e of [-1, 1]) for (const f of [-1, 1]) k.box(e * (w / 2 - 0.02), y + 0.26, f * (l / 2 - 0.06), 0.24, 0.28, 0.26, { bevel: 0.05 }); })); };
const sarcophagus = prefab({
  id: 'pamukkale_sarcophagus', plain: 32, en: 'Sarcophagus', tr: 'Lahit', cat: 'structure', tags: ['ruin', 'pamukkale'], tex: TEX, params: [select('base', 'Base', 'Kaide', 'steps', [['steps', 'Steps', 'Basamaklı'], ['tall', 'Tall base', 'Yüksek kaide'], ['none', 'On the ground', 'Yerde']]), bool('open', 'Lid has slipped', 'Kapağı kaymış', false), seed(1)],
  build(k, p) {
    k.solid = 'concrete'; const c = stoneOf(k), b = p.s('base'); let y = -0.2;
    if (b !== 'none') for (let i = 0; i < 3; i++) { marble(k, 'plain', stoneOf(k)); const q = 0.32 * (2 - i); k.box(k.r(-0.03, 0.03), y + 0.18, 0, 2.0 + q * 2, 0.36, 3.2 + q * 2, { bevel: 0.05, align: true }); y += 0.35; }
    if (b === 'tall') { marble(k, 'ashlar', tone(k, PALE)); k.box(0, y + 0.75, 0, 1.75, 1.5, 2.9, { bevel: 0.04, align: true }); y += 1.5; marble(k, 'plain', stoneOf(k)); k.hit(null, () => loft(k, [-0.88, -1.45, 0.88, 1.45], y, [[0, 0], [0.08, 0.06], [0.2, 0.18], [0.2, 0.26]])); y += 0.26; }
    k.at(0, 0, 0, () => {
      const w = 1.12, l = 2.35, h = 1.02; marble(k, 'plain', c); k.box(0, y + h / 2, 0, w, h, l, { bevel: 0.035, align: true }); k.hit(null, () => k.detail(85, () => { loft(k, [-w / 2, -l / 2, w / 2, l / 2], y, [[0.06, 0], [0.06, 0.09], [0, 0.16]], { top: false }); loft(k, [-w / 2, -l / 2, w / 2, l / 2], y + h - 0.16, [[0, 0], [0.06, 0.08], [0.06, 0.16]]); marble(k, 'letters', c); for (const e of [-1, 1]) k.box(e * (w / 2 + 0.012), y + 0.52, 0, 0.03, 0.42, 1.2, { align: true }); marble(k, 'plain', c); for (const e of [-1, 1]) for (const z of [-0.78, 0.78]) k.at(e * (w / 2 + 0.005), y + 0.55, z, () => k.cyl([-0.04, 0, 0], [0.05, 0, 0], 0.17, 0.12, 14, { caps: true })); }));
      // The hole of the grave robbers
      if (p.n('seed') % 3 === 0) k.hit(null, () => marble(k, 'plain', 0.1).chunk(w / 2 - 0.02, y + 0.5, 0.3, 0.14, 0.42, 0.55, 0.25));
      if (p.b('open')) k.at(0.42, 0.06, 0.25, () => lid(k, w, l, y + h, tone(k, RAIN)), 9, 0, -11); else lid(k, w, l, y + h, tone(k, k.pick([c, RAIN])));
    }, k.r(-3, 3));
  },
});
const tomb = prefab({
  id: 'pamukkale_tomb', plain: 40, en: 'House tomb', tr: 'Ev tipi mezar', cat: 'structure', tags: ['ruin', 'pamukkale'], tex: TEX, params: [bool('roof', 'Roof', 'Çatı', true), bool('chest', 'Sarcophagus on top', 'Üstünde lahit', false), seed(1)],
  build(k, p) {
    k.solid = 'concrete'; const W = k.r(4.2, 5), D = k.r(5, 6), H = k.r(2.9, 3.4), c = tone(k, k.pick([PALE, HONEY]));
    marble(k, 'plain', tone(k, RAIN)).box(0, -0.25, 0, W + 0.9, 0.9, D + 0.9, { bevel: 0.06, align: true }); const f = 0.2;
    marble(k, 'ashlar', c).poly(rect(-W / 2, f, W / 2, H), [rect(-0.52, f + 0.02, 0.52, f + 1.85)], 0.55, { z: D / 2 - 0.28, align: true }); marble(k, 'ashlar', c); for (const s of [-1, 1]) k.box(s * (W / 2 - 0.28), (H + f) / 2, -0.28, 0.56, H - f, D - 0.56, { align: true }); k.box(0, (H + f) / 2, -D / 2 + 0.28, W - 1.1, H - f, 0.56, { align: true });
    k.hit(null, () => { marble(k, 'plain', CREAM); for (const s of [-1, 1]) k.box(s * 0.64, f + 0.95, D / 2 + 0.05, 0.24, 1.9, 0.14, { bevel: 0.02 }); k.box(0, f + 2.02, D / 2 + 0.08, 1.75, 0.3, 0.24, { bevel: 0.04 }); marble(k, 'plain', 0.07).box(0, f + 0.95, D / 2 - 0.62, 1.3, 1.95, 0.05); marble(k, 'plain', tone(k, RAIN)); loft(k, [-W / 2, -D / 2, W / 2, D / 2], H - 0.05, [[0, 0], [0.06, 0.08], [0.22, 0.2], [0.26, 0.38]]); }); solidBox(k, [-W / 2, -D / 2, W / 2, D / 2], H - 0.05, H + 0.33, 0.2);
    for (const [x0, x1, y0] of [[-W / 2, -0.8, 0], [0.8, W / 2, 0], [-0.8, 0.8, f + 2.25]] as const) weather(k, x0, x1, y0, H, D / 2, { streaks: 0.6, moss: 0.4, foot: y0 ? 0 : 1.1 }); k.at(0, 0, 0, () => weather(k, -D / 2, D / 2, 0, H, W / 2, { streaks: 0.5, moss: 0.4 }), 90);
    if (p.b('roof')) { marble(k, 'ashlar', c).poly([[-W / 2 - 0.05, H + 0.33], [W / 2 + 0.05, H + 0.33], [0, H + 0.33 + W * 0.24]], [], D - 0.1, { align: true }); marble(k, 'plain', tone(k, RAIN)); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) if (!k.chance(0.12)) k.beam([s * (W / 2 + 0.26), H + 0.36, lerp(-D / 2, D / 2, (i + 0.5) / 5)], [0, H + 0.42 + W * 0.255, lerp(-D / 2, D / 2, (i + 0.5) / 5)], D / 5 + 0.02, 0.2, { up: [0, 1, 0], bevel: 0.03 }); }
    if (p.b('chest')) { const y = H + 0.33; marble(k, 'plain', stoneOf(k)).box(0.2, y + 0.5, -0.3, 1.15, 1, 2.4, { bevel: 0.04 }); k.at(0.2, 0, -0.3, () => lid(k, 1.15, 2.4, y + 1, tone(k, RAIN))); }
    for (let i = 0; i < 6; i++) block(k, k.r(-W, W) * 0.8, -0.1, D / 2 + k.r(1, 3), k.r(0.6, 1));
  },
});
const tumulus = prefab({
  id: 'pamukkale_tumulus', plain: 45, en: 'Tumulus', tr: 'Tümülüs', cat: 'structure', tags: ['ruin', 'pamukkale'], tex: [...TEX, 'withered_grass'], params: [num('radius', 'Radius (m)', 'Yarıçap (m)', 5, 3, 9, 0.5), seed(1)],
  build(k, p) {
    const R = p.n('radius'); k.solid = 'concrete'; marble(k, 'ashlar', tone(k, PALE)).lathe([[R, -1.2], [R, 1.05]], 40); marble(k, 'plain', tone(k, RAIN)).lathe([[R, 1.0], [R + 0.1, 1.08], [R + 0.22, 1.2], [R + 0.22, 1.4], [R - 0.5, 1.45]], 40);
    k.hit('dirt', () => k.tex('withered_grass', { triplanar: false, vertexColors: true, variation: 0.5 }, [1.15, 1, 0.8]).lathe([[R - 0.3, 1.3], [R * 0.72, 1.95], [R * 0.4, 2.7], [R * 0.15, 3.05], [0, 3.1]], 28, { crease: 60 }));
    // Passage to the chamber, the phallic stone on top has fallen beside it
    k.at(0, 0, R - 0.1, () => { marble(k, 'plain', tone(k, HONEY)); for (const s of [-1, 1]) k.box(s * 0.75, 0.5, 0, 0.4, 1.7, 0.7, { bevel: 0.03 }); k.box(0, 1.5, 0, 2.1, 0.4, 0.8, { bevel: 0.04 }); k.hit(null, () => marble(k, 'plain', 0.06).box(0, 0.5, 0.12, 1.15, 1.6, 0.05)); }); marble(k, 'plain', stoneOf(k)).cyl([R + 0.9, 0.12, 0.8], [R + 1.4, 0.2, 1.9], 0.3, 0.22, 12, { caps: true }); for (let i = 0; i < 5; i++) block(k, k.r(-R, R), -0.1, R + k.r(1, 2.6), k.r(0.6, 1));
  },
});
/** Seljuk castle on the spur: rubble curtain with a square tower. */
const castle = prefab({
  id: 'pamukkale_castle', plain: 70, en: 'Medieval castle', tr: 'Ortaçağ kalesi', cat: 'structure', tags: ['ruin', 'pamukkale'], tex: TEX, params: [seed(6)],
  build(k) {
    k.solid = 'concrete'; const S: P3 = [0.86, 0.75, 0.6];
    const run = (x0: number, z0: number, x1: number, z1: number, h: number, gate = false): void => { const l = Math.hypot(x1 - x0, z1 - z0); k.at((x0 + x1) / 2, 0, (z0 + z1) / 2, () => { const q = fractured(k, -l / 2, l / 2, -3.4, (u) => h + 0.9 * Math.sin(u * 0.5 + x0) + 0.4 * Math.sin(u * 1.7), { block: 0.8, course: 0.36, rough: 1, min: gate ? keep([[-2.2, 2.2, 4.3]]) : undefined }); rubble(k, S).poly(q, gate ? [archOpening(0, 1.5, 1.9, -1)] : [], 1.6, { align: true }); weather(k, -l / 2, l / 2, 0, topOf(q), 0.8, { moss: 0.5, far: 120 }); if (gate) { voussoirs(k, 0, 1.9, 1.48, 2, -0.9, 0.9, 9, 0, Math.PI, () => tone(k, PALE, 0.1)); k.opening(0, 1.6, 0, 2.8, 3); } }, (-Math.atan2(z1 - z0, x1 - x0) * 180) / Math.PI); };
    run(-13, 9, -13, -9, 3.4); run(-13, -9, 6, -11, 4.2, true); run(6, -11, 14, -3, 2.6); run(-13, 9, 0, 12, 1.8); marble(k, 'ashlar', stoneOf(k)); for (const [x, z, h] of [[-13.2, -9.4, 7.4], [-13.4, 9.4, 4.6]] as const) k.at(x, 0, z, () => { marble(k, 'ashlar', tone(k, RAIN)).poly(fractured(k, -2.5, 2.5, -3.6, () => h, { block: 0.9, rough: 0.8 }), [], 5, { align: true }); rubble(k, S).box(0, h * 0.4, 0, 5.12, h * 0.36, 5.12, { align: true }); });
    pedestal(k, 5, -0.1, 4, 0.8, 1, 0.8, RAIN); for (let i = 0; i < 22; i++) block(k, k.r(-11, 12), -0.1, k.r(-8, 9), k.r(0.6, 1.1));
  },
});
// Age on all of them: dark feet, dark undersides, grass where dust gathers on top
export const HIERAPOLIS = [
  aged(frontinus, { grass: { from: 6.6, every: 5 } }), aged(south, { grass: { from: 4.5, every: 4 } }), aged(paving, { grass: false }), aged(thrifty(pillars), { grass: { from: 4.6, every: 3 } }), aged(single, { grass: false }), aged(wallDef, { grass: { from: 0.3, every: 3 } }),
  aged(heap, { grass: { from: 0.25, every: 5 } }), aged(theatre, { grass: { from: 2, every: 150, size: 0.34 } }), aged(baths, { grass: { from: 8.5, every: 3, size: 0.5 } }), aged(sarcophagus, { grass: false }), aged(tomb, { grass: { from: 3.3, every: 3 } }), aged(tumulus, { grass: false }), aged(castle, { grass: { from: 1, every: 3 } }),
];
