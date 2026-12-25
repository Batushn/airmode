// Blocks of flats, offices, glass towers and an unfinished high-rise.
import type { PrefabDef, PrefabParams } from '../../../core/types';
import { brand, fascia } from './lib/art';
import { flag, num, pick, str, type Build, type P2, type P3, type Surf } from './lib/build';
import { def, pBool, pColor, pLit, pNum, pSeed, pSel } from './lib/def';
import { acUnit, railing, roofClutter, wall, windowUnit, type Hole, type WinStyle } from './lib/facade';
import { Windows } from './lib/glass';

/** Weathering of a facade: splash zone at the bottom, soot under the parapet. */
export function facadeWear(b: Build, H: number, amount = 1): void {
  const s = b.rng() * 40;
  b.wear = (x, y, z) => { const n = 0.5 + 0.5 * Math.sin(x * 1.7 + z * 1.3 + s) * Math.sin(x * 0.53 - z * 0.71 + y * 0.3 + s * 2); return [amount * (0.75 * Math.exp(-Math.max(0, y) / 0.45) + 0.4 * Math.exp(-Math.max(0, H - y) / 0.7) * n + 0.1 * n), 0]; };
}
const FACES = (W: number, D: number): { w: number; at: P3; rot: number }[] => [{ w: W, at: [0, 0, D / 2], rot: 0 }, { w: D, at: [W / 2, 0, 0], rot: 90 }, { w: W, at: [0, 0, -D / 2], rot: 180 }, { w: D, at: [-W / 2, 0, 0], rot: -90 }];

/** Flat roof with parapet, coping and membrane. */
export function flatRoof(b: Build, W: number, D: number, H: number, wallS: Surf, o: { parapet?: number; t?: number; coping?: Surf; lod?: 0 | 1 } = {}): void {
  const p = o.parapet ?? 0.9, t = o.t ?? 0.25, roof = b.tex('bitumen'), cop = o.coping ?? b.pal('#8d8f8e', 0.5, 0.6);
  b.quad(roof, [-W / 2 + t, H, D / 2 - t], [W / 2 - t, H, D / 2 - t], [W / 2 - t, H, -D / 2 + t], [-W / 2 + t, H, -D / 2 + t]);
  for (const f of FACES(W, D)) b.at(f.at, () => { // inner side of the parapet, coping
    b.quad(wallS, [f.w / 2 - t, H, -t], [-f.w / 2 + t, H, -t], [-f.w / 2 + t, H + p, -t], [f.w / 2 - t, H + p, -t]);
    b.box(cop, [f.w + 0.1, 0.05, t + 0.1], [0, H + p + 0.025, -t / 2], { bevel: o.lod ? 0 : 0.01 });
  }, [0, f.rot, 0]);
  b.cbox('concrete', [W, 0.3, D], [0, H - 0.15, 0]);
  for (const f of FACES(W, D)) b.at(f.at, () => b.cbox('concrete', [f.w, p, t], [0, H + p / 2, -t / 2]), [0, f.rot, 0]);
}

export function stairHead(b: Build, wallS: Surf, pos: P3, lod: 0 | 1): void {
  b.at(pos, () => {
    b.box(wallS, [3.0, 2.6, 4.2], [0, 1.3, 0], { skip: 'yY', c: 'concrete' }); b.box(b.pal('#7d8081', 0.7), [3.3, 0.14, 4.5], [0, 2.67, 0], { bevel: 0.02 });
    b.box(b.pal('#566066', 0.5, 0.4), [0.95, 2.05, 0.06], [0.4, 1.03, 2.11], { bevel: 0.01 }); if (lod) return;
    b.frame(b.pal('#3b4043', 0.5, 0.4), 1.07, 2.12, 0.06, 0.05, [0.4, 1.06, 2.1], { outer: true }); b.box(b.pal('#c4c6c8', 0.25, 0.9), [0.13, 0.03, 0.06], [0.72, 1.05, 2.17], { bevel: 0.008 });
    b.box(b.pal('#d8d5c4', 0.4), [0.26, 0.14, 0.12], [0.4, 2.32, 2.16], { bevel: 0.03 }); b.box(b.pal('#2b2d2e', 0.8), [0.7, 0.45, 0.03], [-0.85, 1.9, 2.11]);
    for (let i = 0; i < 5; i++) b.box(b.pal('#8a8d8e', 0.5, 0.5), [0.66, 0.05, 0.04], [-0.85, 1.74 + i * 0.08, 2.12], { rot: [30, 0, 0] });
  });
}

function balcony(b: Build, x: number, y: number, w: number, d: number, style: 'bars' | 'glass' | 'solid', slab: Surf, rail: Surf, panel: Surf, lod: 0 | 1, glass: Surf): void {
  b.box(slab, [w, 0.16, d], [x, y - 0.08, d / 2 - 0.02], { bevel: lod ? 0 : 0.012, c: 'concrete' });
  if (style === 'solid') { b.box(panel, [w, 0.95, 0.07], [x, y + 0.47, d - 0.06], { bevel: lod ? 0 : 0.01, c: 'concrete' }); for (const s of [-1, 1]) b.box(panel, [0.07, 0.95, d - 0.1], [x + s * (w / 2 - 0.035), y + 0.47, d / 2 - 0.05], { c: 'concrete' }); b.box(rail, [w + 0.04, 0.04, 0.1], [x, y + 0.97, d - 0.06], { bevel: lod ? 0 : 0.01 }); }
  else railing(b, rail, [[x - w / 2 + 0.03, y, 0], [x - w / 2 + 0.03, y, d - 0.06], [x + w / 2 - 0.03, y, d - 0.06], [x + w / 2 - 0.03, y, 0]], 1.05, { style, lod, glass });
}
/** Far away the bars are thinner than a pixel: slab, rail and corner posts are enough, and at last slab and rail. Only the slab throws a shadow. */
function thinBalcony(b: Build, x: number, y: number, w: number, d: number, slab: Surf, rail: Surf, last: boolean): void {
  b.box(slab, [w, 0.16, d], [x, y - 0.08, d / 2 - 0.02], { skip: 'z' });
  b.shadow(false, () => {
    if (last) { b.box(rail, [w, 0.06, 0.05], [x, y + 1.05, d - 0.06], { skip: 'xXyz' }); return; }
    for (const h of [0.1, 1.05]) { b.box(rail, [w, 0.05, 0.05], [x, y + h, d - 0.06], { skip: 'xXy' }); for (const s of [-1, 1]) b.box(rail, [0.05, 0.05, d - 0.1], [x + s * (w / 2 - 0.03), y + h, d / 2 - 0.05], { skip: 'zZy' }); }
    for (const s of [-1, 0, 1]) b.box(rail, [0.05, 1.05, 0.05], [x + s * (w / 2 - 0.03), y + 0.52, d - 0.06], { skip: 'yYz' });
  });
}
function balconyLife(b: Build, x: number, y: number, w: number, d: number): void {
  const r = b.rng, k = r();
  if (k < 0.32) acUnit(b, [x + (r() < 0.5 ? -1 : 1) * (w / 2 - 0.55), y + 0.02, 0.02], [0, 0, 0]);
  else if (k < 0.55) { const dy = y + 1.35, n = 4 + Math.floor(r() * 4); for (const z of [d - 0.35, d - 0.6]) b.box(b.pal('#cfd0cd', 0.6), [w - 0.4, 0.006, 0.006], [x, dy, z]); for (let i = 0; i < n; i++) { const cw = 0.2 + r() * 0.3, ch = 0.35 + r() * 0.45, c = b.pal(pick(r, ['#d9d7cf', '#3f5877', '#8d3f3a', '#c7a24b', '#5e6b56', '#e8e4da', '#2b2e36', '#9aa9b8']), 0.9), px = x - w / 2 + 0.4 + r() * (w - 0.9), z = r() < 0.5 ? d - 0.35 : d - 0.6; b.grid(c, 3, 3, (u, v) => [px + (u - 0.5) * cw, dy - v * ch, z + 0.012 * Math.sin(u * 7 + i) * v], { double: true }); } }
  else if (k < 0.8) { for (let i = 0; i < 2 + Math.floor(r() * 3); i++) { const px = x - w / 2 + 0.3 + r() * (w - 0.6), h = 0.25 + r() * 0.55, z = d - 0.32; b.cyl(b.pal(pick(r, ['#9a5a3c', '#7c7a74', '#e2dfd6']), 0.8), [0.1, 0.14], 0.26, [px, y + 0.13, z], { seg: 10 }); const g = b.pal(pick(r, ['#3f5a2c', '#56703a', '#2f4a2b']), 0.7); for (let l = 0; l < 14; l++) { const a = r() * 6.3, e = 0.1 + r() * 0.2, q: P3 = [px + Math.cos(a) * e, y + 0.26 + h * (0.4 + r() * 0.6), z + Math.sin(a) * e]; b.quad(g, [px, y + 0.24, z], [q[0] + 0.04, q[1] - 0.08, q[2]], q, [q[0] - 0.05, q[1] - 0.1, q[2] + 0.03]); b.quad(g, [px, y + 0.24, z], [q[0] - 0.05, q[1] - 0.1, q[2] + 0.03], q, [q[0] + 0.04, q[1] - 0.08, q[2]]); } } }
  else { b.box(b.pal('#d9d6ca', 0.6), [0.5, 0.04, 0.5], [x + 0.2, y + 0.7, d - 0.5], { bevel: 0.01 }); b.cyl(b.pal('#d9d6ca', 0.6), 0.03, 0.7, [x + 0.2, y + 0.35, d - 0.5], { seg: 8 }); b.box(b.pal('#4d6b5c', 0.6), [0.42, 0.04, 0.42], [x - 0.5, y + 0.44, d - 0.55], { bevel: 0.01 }); b.box(b.pal('#4d6b5c', 0.6), [0.04, 0.45, 0.42], [x - 0.7, y + 0.68, d - 0.55], { bevel: 0.01 }); }
}

export function downpipe(b: Build, x: number, z: number, H: number, s: Surf): void {
  b.cyl(s, 0.05, H - 0.4, [x, H / 2 + 0.1, z + 0.09], { seg: 8, caps: 0 }); b.box(s, [0.24, 0.22, 0.2], [x, H - 0.15, z + 0.1], { bevel: 0.02 }); b.cyl(s, 0.05, 0.25, [x, 0.24, z + 0.16], { rot: [55, 0, 0], seg: 8 });
  for (let y = 1.2; y < H - 1; y += 2.2) b.box(s, [0.14, 0.03, 0.12], [x, y, z + 0.06]);
}

/** Glazed shop front with stall riser, fascia sign and awning. Hole coordinates of the wall. */
export function shopFront(b: Build, W: Windows, x: number, w: number, h: number, k: number, lit: boolean, lod: 0 | 1, o: { awning?: boolean; door?: 'left' | 'right' | 'none' } = {}): void {
  const br = brand(k), fr = b.pal(['#2a2d30', '#40322a', '#1f3b34', '#6d6a63'][k % 4], 0.45, 0.2), glassH = h - 0.75, dw = o.door === 'none' ? 0 : 1.05, dx = o.door === 'left' ? -w / 2 + dw / 2 : w / 2 - dw / 2, gx = o.door === 'left' ? dw / 2 : -dw / 2, gw = w - dw, room: P3 = [w + 0.6, h + 0.2, 5];
  b.box(fr, [gw, 0.42, 0.12], [x + gx, 0.21, -0.12]);
  W.add(gw, glassH - 0.42, [x + gx, 0.42 + (glassH - 0.42) / 2, -0.1], 0, { panes: [Math.max(1, Math.round(gw / 1.6)), 1], frame: ['#2a2d30', '#40322a', '#1f3b34', '#6d6a63'][k % 4], kind: 'shop', lit, room: { size: room, at: [w / 2 + 0.3 + gx, 0.42 + (glassH - 0.42) / 2] }, wobble: 0.15 });
  if (dw) { W.add(dw - 0.1, glassH - 0.1, [x + dx, glassH / 2, -0.16], 0, { panes: [1, 1], frame: '#2a2d30', kind: 'shop', lit, room: { size: room, at: [w / 2 + 0.3 + dx, glassH / 2] }, wobble: 0.15 }); if (!lod) b.tube(b.pal('#c9ccd0', 0.2, 1), [[x + dx - (o.door === 'left' ? -1 : 1) * 0.36, 0.8, -0.11], [x + dx - (o.door === 'left' ? -1 : 1) * 0.36, 1.5, -0.11]], 0.014, { seg: 6 }); }
  if (!lod) { b.frame(fr, gw, glassH - 0.42, 0.06, 0.06, [x + gx, 0.42 + (glassH - 0.42) / 2, -0.1]); const n = Math.max(1, Math.round(gw / 1.6)); for (let i = 1; i < n; i++) b.box(fr, [0.06, glassH - 0.5, 0.06], [x + gx - gw / 2 + (gw * i) / n, 0.42 + (glassH - 0.42) / 2, -0.08], { skip: 'z' }); }
  b.box(fr, [w + 0.12, 0.62, 0.16], [x, h - 0.36, 0.02], { bevel: lod ? 0 : 0.015 }); b.box(fr, [w, 0.14, 0.1], [x, h - 0.71, -0.12]); if (dw) for (const s of [-1, 1]) b.box(fr, [0.07, glassH, 0.1], [x + dx + s * (dw / 2 - 0.035), glassH / 2, -0.12]);
  b.plane(b.art(`fascia${k % 10}`, 640, 84, fascia(br, k), lit ? 'glow' : 'print'), w - 0.08, 0.46, [x, h - 0.36, 0.106]);
  if (o.awning) {
    const y0 = h - 0.74, d = 1.25, n = 10, c1 = b.pal(br.bg, 0.85), c2 = b.pal(br.fg, 0.85), aw = w - 0.1;
    for (let i = 0; i < n; i++) { const c = i % 2 ? c1 : c2, x0 = x - aw / 2 + (aw * i) / n, x1 = x0 + aw / n; b.grid(c, 1, lod ? 1 : 4, (u, v) => [x0 + (x1 - x0) * u, y0 - 0.55 * v + 0.06 * Math.sin(v * Math.PI), 0.06 + d * v], { double: true }); b.quad(c, [x0, y0 - 0.73, 0.06 + d], [x1, y0 - 0.73, 0.06 + d], [x1, y0 - 0.55, 0.06 + d], [x0, y0 - 0.55, 0.06 + d]); b.quad(c, [x1, y0 - 0.73, 0.06 + d], [x0, y0 - 0.73, 0.06 + d], [x0, y0 - 0.55, 0.06 + d], [x1, y0 - 0.55, 0.06 + d]); }
    if (!lod) for (const s of [-1, 1]) b.tube(b.pal('#55585a', 0.4, 0.8), [[x + s * (aw / 2 - 0.1), y0 - 0.7, 0.04], [x + s * (aw / 2 - 0.1), y0 - 0.56, d]], 0.014, { seg: 5 });
    b.cbox('fabric', [aw, 0.05, d + 0.1], [x, y0 - 0.28, 0.06 + d / 2], [24, 0, 0]);
  }
}

// ───────────────────────────── Apartment block

const APT: Record<string, { wall: string; ground: string; tint?: string; frame: string; trim: string; shutters?: string }> = {
  brick: { wall: 'red_brick', ground: 'red_brick', frame: '#e6e3da', trim: '#c9c2b2' }, plaster: { wall: 'white_plaster_02', ground: 'worn_cracked_plaster', tint: '#ead9b8', frame: '#ece9e1', trim: '#d6cfc0' },
  panel: { wall: 'concrete_slab_wall', ground: 'concrete_wall_008', frame: '#dcdcd8', trim: '#a5a39d' }, old: { wall: 'worn_cracked_plaster', ground: 'rock_wall_08', tint: '#dcc3a0', frame: '#6b4f3a', trim: '#cfc5b0', shutters: '#4c6152' },
};
function apartment(b: Build, p: PrefabParams): void {
  if (b.dry) acUnit(b, [0, 0, 0]);
  b.noScans = !flag(p, 'scans', true);
  const n = num(p, 'floors', 6), bx = num(p, 'bays', 6), bz = num(p, 'side_bays', 3), st = APT[str(p, 'style', 'brick')] ?? APT.brick, shops = flag(p, 'shops', true), lit = num(p, 'lit', 0), balc = flag(p, 'balconies', true), seed = num(p, 'seed', 1);
  const fh = 3.0, g = shops ? 3.9 : 3.3, bay = 3.3, W = bx * bay + 0.8, D = bz * bay + 0.8, H = g + (n - 1) * fh, tint = str(p, 'color', '#ffffff');
  const own = tint !== '#ffffff' ? tint : st.tint, wallS = b.tex(st.wall, { tint: own }), groundS = b.tex(st.ground, { tint: own }), trim = b.pal(st.trim, 0.85), frame = b.pal(st.frame, 0.45), pipe = b.pal('#8b8d8c', 0.5, 0.5), rail = b.pal(['#2f3336', '#73787a', '#4a5a52', '#ddd9cf'][seed % 4], 0.5, 0.4);
  const panel = b.pal(['#b98d55', '#7f98a5', '#a9a79f', '#93584a', '#cfc9ba'][seed % 5], 0.7), balStyle = pick(b.rng, ['bars', 'bars', 'solid', 'glass'] as const), frosted = b.pal('#7f8f92', 0.12);
  const r = b.rng, stairBay = Math.floor(bx / 2), balBay = Array.from({ length: bx }, (_, i) => balc && i !== stairBay && (seed % 3 === 0 ? i % 2 === 0 : r() < 0.55));
  // every flat keeps its own habits on both levels of detail
  const flats = Array.from({ length: n * (bx * 2 + bz * 2 + 4) }, () => ({ lit: r() < lit, curtain: r() < 0.5 ? 0.25 + r() * 0.75 : 0, blind: r() < 0.3 ? 0.2 + r() * 0.8 : 0, seed: r(), open: r() }));
  const ws: WinStyle = { frame: st.frame, frameSurf: frame, sill: trim, lintel: st.wall === 'red_brick' ? b.tex('concrete_wall_001') : undefined, depth: st.wall === 'concrete_slab_wall' ? 0.12 : 0.2, panes: [2, 1], shutters: st.shutters && !balc ? b.pal(st.shutters, 0.7) : undefined };
  facadeWear(b, H + 0.9);
  // Maps with many blocks bring the far shape closer and put one in between: walls, frames and sills stay as they are, what hangs on them gets simple
  const detail = num(p, 'detail', 75), sparing = detail < 75, coarse = sparing ? Math.min(58, detail * 2.6) : 75;
  const build = (lod: 0 | 1, plain: 0 | 1 = lod, last = false): void => {
    const win = new Windows(b); let fi = 0;
    FACES(W, D).forEach((f, side) => b.at(f.at, () => {
      const long = side % 2 === 0, cols = long ? bx : bz, holes: Hole[] = [], deco: (() => void)[] = [];
      const shopBays = shops && side === 0;
      for (let fl = 0; fl < n; fl++) for (let c = 0; c < cols; c++) {
        const x = (c - (cols - 1) / 2) * bay, y = fl === 0 ? 0 : g + (fl - 1) * fh, F = flats[fi++], o = { lit: F.lit, curtain: F.curtain, blind: F.blind, seed: F.seed };
        if (side === 0 && c === stairBay) {
          if (fl === 0) { const q = { x, y: 0.0, w: 1.6, h: 2.6 }; holes.push(q); deco.push(() => entrance(b, win, q, lod, lit > 0, trim)); }
          else { const q = { x, y: y - 0.9, w: 1.1, h: 1.5 }; holes.push(q); deco.push(() => windowUnit(b, win, q, { ...ws, panes: [1, 2], shutters: undefined }, lod, { lit: r() < 0.3 + lit * 0.5 && lit > 0, seed: 0.33, room: { size: [2.6, 2.8, 3], at: [1.3, 1.4] } })); }
          continue;
        }
        if (fl === 0 && shopBays) continue;
        if (!long && (c + seed) % 2 && bz > 1) { if (fl > 0) { const q = { x, y: y + 1.35, w: 0.7, h: 0.75 }; holes.push(q); deco.push(() => windowUnit(b, win, q, { ...ws, panes: [1, 1], shutters: undefined }, lod, { ...o, curtain: 0, blind: F.open < 0.5 ? 1 : 0 })); } continue; }
        if (long && fl > 0 && balBay[side === 0 ? c : bx - 1 - c]) {
          const q = { x, y: y + 0.05, w: 1.7, h: 2.25 }; holes.push(q);
          deco.push(() => { windowUnit(b, win, q, { ...ws, sill: undefined, shutters: undefined }, lod, o); if (lod && sparing && balStyle !== 'solid') thinBalcony(b, x, y + 0.02, 2.9, 1.25, trim, rail, last); else balcony(b, x, y + 0.02, 2.9, 1.25, balStyle, trim, rail, panel, plain, frosted); if (!plain && F.open < 0.75) balconyLife(b, x, y + 0.02, 2.9, 1.25); });
        } else {
          const q = { x, y: y + (fl === 0 ? 1.1 : 0.9), w: 1.5, h: 1.45 }; holes.push(q);
          deco.push(() => { windowUnit(b, win, q, ws, lod, o); if (!lod && fl > 0 && F.open > 0.86) acUnit(b, [x + (F.open > 0.93 ? 0.3 : -0.3), y + 0.12, 0.02], [0, 0, 0], plain); });
        }
      }
      if (shopBays) {
        const seg: { x: number; w: number }[] = []; const left = stairBay * bay, right = (bx - stairBay - 1) * bay;
        for (const [w0, cx] of [[left, -W / 2 + 0.4 + left / 2], [right, W / 2 - 0.4 - right / 2]]) { const k = Math.max(1, Math.round(w0 / 6.6)); if (w0 > 2) for (let i = 0; i < k; i++) seg.push({ x: cx - w0 / 2 + (w0 * (i + 0.5)) / k, w: w0 / k - 0.45 }); }
        seg.forEach((s, i) => { holes.push({ x: s.x, y: 0, w: s.w, h: 3.35 }); deco.push(() => shopFront(b, win, s.x, s.w, 3.35, seed + i * 3, lit > 0, plain, { awning: (seed + i) % 2 === 0, door: i % 2 ? 'left' : 'right' })); });
      }
      const low = holes.filter((q) => q.y < g), up = holes.filter((q) => q.y >= g - 1);
      const split = [g];
      if (st.ground !== st.wall) { wall(b, groundS, f.w, g, low.filter((q) => q.y + q.h <= g + 0.01), { depth: lod ? 0 : ws.depth, cuts: [0.6] }); wall(b, wallS, f.w, H + 0.9 - g, last ? [] : up, { depth: lod ? 0 : ws.depth, y0: g, cuts: [H] }); }
      else wall(b, wallS, f.w, H + 0.9, last ? low : holes, { depth: lod ? 0 : ws.depth, cuts: [0.6, ...split, H] });
      // The last shape has closed walls, its windows lie on them
      b.at([0, 0, last ? 0.03 : 0], () => deco.forEach((d) => d()));
      b.box(trim, [f.w + 0.14, 0.24, 0.12], [0, g - 0.02, 0.02], { bevel: lod ? 0 : 0.015, skip: 'z' }); b.box(trim, [f.w + 0.28, 0.2, 0.22], [0, H + 0.1, 0.05], { bevel: lod ? 0 : 0.02, skip: 'z' });
      if (st.wall !== 'red_brick' || !shopBays) b.box(groundS, [f.w + 0.06, 0.5, 0.03], [0, 0.25, 0.015], { skip: 'zy' });
      if (!plain && long) for (const s of [-1, 1]) downpipe(b, s * (f.w / 2 - 0.25), 0, H, pipe);
    }, [0, f.rot, 0]));
    win.flush();
    flatRoof(b, W, D, H, wallS, { lod });
  };
  b.lod(0, detail, () => build(0));
  b.ghost(() => { if (sparing) b.lod(detail, coarse, () => build(0, 1)); if (sparing) { b.lod(coarse, 72, () => build(1)); b.lod(72, 1e9, () => build(1, 1, true)); } else b.lod(coarse, 1e9, () => build(1)); });
  if (flag(p, 'roof', true)) { stairHead(b, wallS, [(stairBay - (bx - 1) / 2) * bay, H, -D / 2 + 3.2], 0); b.lod(0, sparing ? 100 : 140, () => roofClutter(b, W, D, H, Math.round((W * D) / 38), sparing ? 1 : 0, [{ x: (stairBay - (bx - 1) / 2) * bay, z: -D / 2 + 3.2, r: 2.8 }])); }
  b.wear = undefined;
  b.cbox(st.wall.includes('brick') ? 'brick' : 'concrete', [W, H, D], [0, H / 2, 0]);
  if (lit > 0) b.light({ type: 'point', pos: [(stairBay - (bx - 1) / 2) * bay, 2.9, D / 2 + 0.8], color: '#ffd9a0', intensity: 0.8, range: 9, bake: true });
}
function entrance(b: Build, W: Windows, q: Hole, lod: 0 | 1, lit: boolean, trim: Surf): void {
  const F = b.pal('#3a4146', 0.4, 0.4);
  W.add(q.w, q.h, [q.x, q.y + q.h / 2, lod ? -0.01 : -0.2], 0, { panes: [2, 1], frame: '#3a4146', kind: 'office', lit, room: { size: [2.6, 3, 5], at: [1.3, 1.3] } });
  b.box(trim, [q.w + 0.9, 0.12, 1.2], [q.x, q.y + q.h + 0.12, 0.55], { bevel: lod ? 0 : 0.02, c: 'concrete' }); b.box(trim, [q.w + 0.8, 0.14, 1.1], [q.x, 0.07, 0.5], { bevel: lod ? 0 : 0.02, c: 'concrete' });
  if (lod) return;
  b.frame(F, q.w, q.h, 0.08, 0.06, [q.x, q.h / 2, -0.2]); b.box(F, [0.09, q.h - 0.1, 0.06], [q.x, q.h / 2, -0.17]); b.box(F, [q.w, 0.07, 0.05], [q.x, 2.12, -0.17]);
  for (const s of [-1, 1]) b.tube(b.pal('#c9ccd0', 0.2, 1), [[q.x + s * 0.12, 0.85, -0.12], [q.x + s * 0.12, 1.45, -0.12]], 0.014, { seg: 6 });
  b.box(b.pal('#b9bcbd', 0.35, 0.8), [0.2, 0.36, 0.03], [q.x + q.w / 2 + 0.28, 1.45, 0.012], { bevel: 0.006 }); for (let i = 0; i < 8; i++) b.box(F, [0.05, 0.022, 0.03], [q.x + q.w / 2 + 0.24 + (i % 2) * 0.08, 1.34 + Math.floor(i / 2) * 0.05, 0.016]);
  b.box(b.pal('#ffffff', 0.4, 0, lit ? { color: '#ffe2b0', k: 6 } : undefined), [0.3, 0.08, 0.16], [q.x, q.y + q.h + 0.03, 0.5], { bevel: 0.02 });
}

// ───────────────────────────── Office

function office(b: Build, p: PrefabParams): void {
  b.noScans = !flag(p, 'scans', true);
  const n = num(p, 'floors', 8), bx = num(p, 'bays', 8), bz = num(p, 'side_bays', 5), lit = num(p, 'lit', 0), seed = num(p, 'seed', 1), style = str(p, 'style', 'ribbon');
  const bay = 3.0, fh = 3.6, g = 4.6, W = bx * bay + 0.6, D = bz * bay + 0.6, H = g + (n - 1) * fh, tint = str(p, 'color', '#ffffff');
  const wallS = b.tex(style === 'brick' ? 'brick_wall_10' : 'beige_wall_001', { tint: tint !== '#ffffff' ? tint : style === 'brick' ? undefined : '#c3ccd4' }), fin = b.tex('concrete_wall_001', { tint: '#e4e1da' }), dark = b.pal('#24282b', 0.45, 0.4), metal = b.pal('#8f9598', 0.4, 0.8), r = b.rng;
  const ws: WinStyle = { frame: '#2b3034', frameSurf: dark, sill: metal, depth: style === 'ribbon' ? 0.28 : 0.35, panes: style === 'ribbon' ? [2, 1] : [2, 2], kind: 'office', tint: ['#c8d8d4', '#cfd8e2', '#d8d2c4'][seed % 3], f0: 0.13 };
  const rooms = Array.from({ length: n * (bx + bz) * 2 }, () => ({ lit: r() < lit, blind: r() < 0.4 ? r() * 0.9 : 0, seed: r() }));
  facadeWear(b, H + 1, 0.8);
  const build = (lod: 0 | 1): void => {
    const win = new Windows(b); let k = 0;
    FACES(W, D).forEach((f, side) => b.at(f.at, () => {
      const cols = side % 2 ? bz : bx, up: Hole[] = [], low: Hole[] = [], ww = style === 'ribbon' ? 2.72 : 2.1, wh = style === 'ribbon' ? 1.85 : 2.35, sill = style === 'ribbon' ? 0.95 : 0.7;
      for (let fl = 0; fl < n; fl++) for (let c = 0; c < cols; c++) { const x = (c - (cols - 1) / 2) * bay; if (fl === 0) low.push({ x, y: 0.12, w: 2.62, h: 3.75 }); else up.push({ x, y: g + (fl - 1) * fh + sill, w: ww, h: wh }); }
      wall(b, wallS, f.w, H + 1 - g, up, { depth: lod ? 0 : ws.depth, y0: g, cuts: [H] }); wall(b, fin, f.w, g, low, { depth: lod ? 0 : 0.5, cuts: [0.6] });
      for (const q of low) { const o = rooms[k++]; win.add(q.w, q.h, [q.x, q.y + q.h / 2, lod ? -0.01 : -0.46], 0, { panes: [2, 1], frame: ws.frame, kind: 'office', tint: ws.tint, f0: 0.1, lit: lit > 0, seed: o.seed, room: { size: [6, 4.2, 9], at: [3, 2.1] }, wobble: 0.3 }); if (!lod) { b.frame(dark, q.w, q.h, 0.07, 0.06, [q.x, q.y + q.h / 2, -0.46]); b.box(dark, [0.07, q.h, 0.05], [q.x, q.y + q.h / 2, -0.43], { skip: 'z' }); } }
      for (const q of up) { const o = rooms[k++]; windowUnit(b, win, q, ws, lod, o); }
      if (style !== 'brick') for (let c = 0; c <= cols; c++) b.box(fin, [0.32, H - g + 0.4, 0.34], [(c - cols / 2) * bay, g + (H - g) / 2, 0.12], { bevel: lod ? 0 : 0.02, skip: 'z', grain: 1 });
      b.box(fin, [f.w + 0.3, 0.5, 0.4], [0, g - 0.1, 0.1], { bevel: lod ? 0 : 0.03, skip: 'z' }); b.box(fin, [f.w + 0.3, 0.45, 0.4], [0, H + 0.25, 0.1], { bevel: lod ? 0 : 0.03, skip: 'z' });
    }, [0, f.rot, 0]));
    b.at([0, 0, D / 2], () => { b.box(dark, [5.4, 0.22, 2.6], [0, 3.45, 1.2], { bevel: 0.03, c: 'metal' }); for (const s of [-1, 1]) b.box(metal, [0.12, 3.35, 0.12], [s * 2.4, 1.67, 2.3], { bevel: 0.02, c: 'metal' }); b.box(fin, [6, 0.14, 3], [0, 0.07, 1.4], { bevel: 0.02, c: 'concrete' }); if (lit > 0) b.box(b.pal('#ffffff', 0.4, 0, { color: '#fff0d6', k: 5 }), [4.4, 0.02, 0.1], [0, 3.335, 1.2]); });
    win.flush(); flatRoof(b, W, D, H, wallS, { parapet: 1.0, lod });
  };
  b.lod(0, 90, () => build(0)); b.ghost(() => b.lod(90, 1e9, () => build(1)));
  b.wear = undefined;
  const lou = b.pal('#8d9294', 0.5, 0.5), pw = W * 0.45, pd = D * 0.4; b.box(lou, [pw, 2.8, pd], [0, H + 1.4, 0], { c: 'metal' }); b.lod(0, 120, () => { for (let i = 0; i < 12; i++) for (const s of [-1, 1]) { b.box(b.pal('#5f6466', 0.5, 0.5), [pw + 0.06, 0.05, 0.09], [0, H + 0.35 + i * 0.2, s * (pd / 2 + 0.01)], { rot: [s * 35, 0, 0] }); b.box(b.pal('#5f6466', 0.5, 0.5), [0.09, 0.05, pd + 0.06], [s * (pw / 2 + 0.01), H + 0.35 + i * 0.2, 0], { rot: [0, 0, -s * 35] }); } roofClutter(b, W, D, H, 6, 0, [{ x: 0, z: 0, r: Math.max(pw, pd) / 2 + 1 }]); });
  if (flag(p, 'sign', true)) { const bi = [2, 4, 7][Math.floor(seed) % 3], br = brand(bi), sw = Math.min(W * 0.6, 12); b.at([0, H + 1.5, D / 2 - 0.1], () => { b.plane(b.art(`roof${bi}`, 700, 110, (g2, w, h) => { fascia(br, seed)(g2, w, h); }, lit > 0 ? 'glow' : 'print'), sw, sw * 0.157, [0, 1.1, 0.06]); b.box(dark, [sw + 0.1, sw * 0.157 + 0.1, 0.1], [0, 1.1, 0], { bevel: 0.02, c: 'metal' }); for (const x of [-0.4, 0, 0.4]) b.tube(metal, [[x * sw, 0.4, -0.04], [x * sw, -0.6, -0.9]], 0.04, { seg: 5 }); }); }
  b.cbox('concrete', [W, H, D], [0, H / 2, 0]);
}

// ───────────────────────────── Glass tower

function tower(b: Build, p: PrefabParams): void {
  const n = num(p, 'floors', 32), W0 = num(p, 'width', 27), D0 = num(p, 'depth', 24), lit = num(p, 'lit', 0), shape = str(p, 'shape', 'stepped'), tone = str(p, 'glass', 'blue'), r = b.rng;
  const fh = 3.9, mod = 1.5, G: Record<string, [string, number, string]> = { blue: ['#9fb8c8', 0.26, '#3c4a54'], green: ['#a9c4b4', 0.22, '#3f4c47'], bronze: ['#c4ad8c', 0.24, '#4a3f34'], clear: ['#d5dfe0', 0.12, '#9aa0a3'] }, [gt, f0, mc] = G[tone] ?? G.blue;
  const mull = b.pal(mc, 0.35, 0.7), span = b.pal(mc, 0.16, 0.35), stone = b.tex('concrete_wall_001', { tint: '#cfccc6' });
  const tiers = shape === 'stepped' ? [[0, 0.55, 1], [0.55, 0.82, 0.8], [0.82, 1, 0.58]] : [[0, 1, 1]];
  const on = Array.from({ length: n * 64 }, () => r() < lit), blinds = Array.from({ length: n * 64 }, () => (r() < 0.25 ? r() : 0)), ids = Array.from({ length: n * 64 }, () => r());
  const build = (lod: 0 | 1 | 2): void => {
    const win = new Windows(b);
    for (const [a, e, k] of tiers) {
      const f0i = Math.round(a * n), f1 = Math.round(e * n), W = Math.round((W0 * k) / mod) * mod, D = Math.round((D0 * k) / mod) * mod;
      FACES(W, D).forEach((f, side) => b.at(f.at, () => {
        const m = Math.round(f.w / mod), grp = lod === 0 ? 1 : lod === 1 ? 3 : 7;
        for (let fl = f0i; fl < f1; fl++) {
          const y = fl === 0 ? 0 : fl * fh + 1.2, h = fl === 0 ? fh + 1.2 : fh;
          const vis = fl === 0 ? h - 0.9 : 2.75;
          for (let c = 0; c < m; c += grp) { const cw = Math.min(grp, m - c) * mod, x = -f.w / 2 + c * mod + cw / 2, id = (fl * 64 + side * 16 + Math.floor(c / 3)) % on.length; win.add(cw, vis, [x, y + h - vis / 2 - (fl === 0 ? 0.9 : 0.35), 0], 0, { panes: [Math.min(grp, m - c), 1], frame: mc, kind: 'office', tint: gt, f0, lit: on[id] || (fl === 0 && lit > 0), blind: blinds[id], seed: ids[id], wobble: 0.55, room: { size: [4.5, 3.1, 7], at: [((c % 3) + grp / 2) * 1.5 % 4.5, 1.6] } }); }
          b.quad(span, [-f.w / 2, y + h - 0.35, 0.002], [f.w / 2, y + h - 0.35, 0.002], [f.w / 2, y + h, 0.002], [-f.w / 2, y + h, 0.002]); if (fl > 0) b.quad(span, [-f.w / 2, y, 0.002], [f.w / 2, y, 0.002], [f.w / 2, y + 0.8, 0.002], [-f.w / 2, y + 0.8, 0.002]); else b.quad(stone, [-f.w / 2, y, 0.002], [f.w / 2, y, 0.002], [f.w / 2, y + 0.3, 0.002], [-f.w / 2, y + 0.3, 0.002]);
          if (lod === 0) { b.box(mull, [f.w, 0.06, 0.08], [0, y + h - 0.35, 0.04], { skip: 'zxX' }); if (fl > 0) b.box(mull, [f.w, 0.06, 0.08], [0, y + 0.8, 0.04], { skip: 'zxX' }); }
        }
        const y0 = f0i === 0 ? 0 : f0i * fh + 1.2, y1 = f1 * fh + 1.2 + 1.2;
        b.quad(span, [-f.w / 2, y1 - 1.2, 0.002], [f.w / 2, y1 - 1.2, 0.002], [f.w / 2, y1, 0.002], [-f.w / 2, y1, 0.002]);
        if (lod < 2) for (let c = 0; c <= m; c += lod ? 3 : 1) b.box(mull, [0.07, y1 - y0, 0.16], [-f.w / 2 + c * mod, (y0 + y1) / 2, 0.08], { skip: 'zyY' });
      }, [0, f.rot, 0]));
      const top = f1 * fh + 1.2; flatRoof(b, W, D, top, span, { parapet: 1.2, t: 0.3, coping: mull, lod: lod ? 1 : 0 });
      if (lod === 0) b.cbox('glass', [W, top - (f0i === 0 ? 0 : f0i * fh), D], [0, (top + (f0i === 0 ? 0 : f0i * fh)) / 2, 0]);
    }
    win.flush();
  };
  b.lod(0, 130, () => build(0)); b.ghost(() => { b.lod(130, 420, () => build(1)); b.lod(420, 1e9, () => build(2)); });
  const top = n * fh + 1.2, k = tiers[tiers.length - 1][2], tw = W0 * k * 0.5; b.box(span, [tw, 3.6, D0 * k * 0.45], [0, top + 1.8, 0], { c: 'metal' }); b.box(mull, [tw + 0.3, 0.15, D0 * k * 0.45 + 0.3], [0, top + 3.65, 0]);
  if (flag(p, 'mast', true)) { b.cyl(mull, [0.3, 0.06], 14, [0, top + 10.6, 0], { seg: 10 }); b.ccyl('metal', 0.25, 14, [0, top + 10.6, 0]); for (const y of [4, 8, 13.9]) b.sphere(b.pal('#5a0305', 0.2, 0, { color: '#ff2010', k: 5 }), 0.14, [0, top + 3.6 + y, 0.2], { seg: 8 }); }
  b.at([0, 0, D0 / 2], () => { b.box(mull, [9, 0.3, 4.4], [0, 4.0, 2.1], { bevel: 0.05, c: 'metal' }); for (const s of [-1, 1]) { b.cyl(stone, 0.28, 3.85, [s * 3.8, 1.92, 3.7], { seg: 18, c: 'concrete' }); } b.box(stone, [11, 0.16, 5.6], [0, 0.08, 2.6], { bevel: 0.02, c: 'concrete' }); });
}

// ───────────────────────────── High-rise under construction

function site(b: Build, p: PrefabParams): void {
  const n = num(p, 'floors', 12), nx = num(p, 'bays', 4), nz = num(p, 'side_bays', 3), g = 5.6, fh = 3.5, W = nx * g + 1.6, D = nz * g + 1.6, r = b.rng, H = n * fh;
  const con = b.tex('concrete_wall_008'), slab = b.tex('concrete_wall_001'), rough = b.tex('damaged_concrete_floor'), block = b.tex('concrete_block_wall'), ply = b.tuv('plywood'), steel = b.pal('#8c9093', 0.45, 0.8), red = b.pal('#b2321f', 0.6, 0.2), yellow = b.pal('#d49a14', 0.55, 0.1), rebar = b.pal('#6a4030', 0.85, 0.4), blue = b.pal('#24588f', 0.6);
  // the core fills one bay: lift shaft (open, can be flown) and stairs
  const cx = -W / 2 + 0.8 + g * Math.floor(nx / 2) + g / 2, cz = -D / 2 + 0.8 + g * Math.floor((nz - 1) / 2) + g / 2, sh = 2.6, hole = { x: cx - 1.3, z: cz };
  b.wear = (x, y, z, _a, ny) => [0.12 + 0.2 * (0.5 + 0.5 * Math.sin(x * 2.1 + y + z * 1.7)) + (ny < -0.5 ? 0.15 : 0), 0];
  const slabWithHole = (y: number): void => {
    const t = 0.24, x0 = -W / 2, x1 = W / 2, z0 = -D / 2, z1 = D / 2, a = hole.x - sh / 2, e = hole.x + sh / 2, c = hole.z - sh / 2, d = hole.z + sh / 2;
    for (const [xa, xb, za, zb] of [[x0, a, z0, z1], [e, x1, z0, z1], [a, e, z0, c], [a, e, d, z1]]) b.box(slab, [xb - xa, t, zb - za], [(xa + xb) / 2, y - t / 2, (za + zb) / 2], { c: 'concrete' });
  };
  const cols: P2[] = []; for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) cols.push([-W / 2 + 0.8 + i * g, -D / 2 + 0.8 + j * g]);
  for (let f = 0; f <= n; f++) {
    const y = f * fh; if (f > 0) slabWithHole(y);
    if (f === n) break;
    for (const [x, z] of cols) b.box(con, [0.5, fh - 0.24, 0.5], [x, y + (fh - 0.24) / 2, z], { bevel: 0.02, skip: 'yY', c: 'concrete' });
    // core walls with door openings on alternating sides
    const y1 = fh - 0.24; for (const s of [-1, 1]) {
      b.box(con, [0.25, y1, sh + 0.5], [hole.x + s * (sh / 2 + 0.125), y + y1 / 2, hole.z], { c: s < 0 || f % 3 !== 1 ? 'concrete' : undefined, skip: 'yY' });
      const door = (f + (s > 0 ? 0 : 1)) % 2 === 0, dw = 1.4, dh = 2.3, z = hole.z + s * (sh / 2 + 0.125);
      if (door) { for (const k of [-1, 1]) b.box(con, [(sh - dw) / 2, y1, 0.25], [hole.x + k * (dw / 2 + (sh - dw) / 4), y + y1 / 2, z], { c: 'concrete', skip: 'yY' }); b.box(con, [dw, y1 - dh, 0.25], [hole.x, y + dh + (y1 - dh) / 2, z], { c: 'concrete' }); b.opening([hole.x, y + dh / 2, z], [dw, dh], [0, s > 0 ? 0 : 180, 0]); } else b.box(con, [sh, y1, 0.25], [hole.x, y + y1 / 2, z], { c: 'concrete', skip: 'yY' });
    }
    // stairs
    const sx = hole.x + sh / 2 + 1.15; for (let i = 0; i < 18; i++) { const up = i < 9, k = up ? i : i - 9; b.box(rough, [1.1, 0.19, 0.29], [sx + (up ? 0 : 1.2), y + (i + 0.5) * (fh / 18), cz + (up ? -1.2 + k * 0.28 : 1.3 - k * 0.28)]); }
    b.box(rough, [2.4, 0.2, 1.0], [sx + 0.6, y + fh / 2 - 0.1, cz + 1.75], { c: 'concrete' }); b.cbox('concrete', [1.1, 0.2, 2.9], [sx, y + fh / 4, cz + 0.05], [-34, 0, 0]); b.cbox('concrete', [1.1, 0.2, 2.9], [sx + 1.2, y + fh * 0.75, cz + 0.05], [34, 0, 0]);
    // edge protection, infill walls, props and clutter by the state of progress
    const prog = 1 - f / n, y0 = y;
    for (let side = 0; side < 4; side++) b.at([0, y0, 0], () => {
      const off = (side % 2 ? W : D) / 2 - 0.1;
      const nb = side % 2 ? nz : nx;
      for (let i = 0; i < nb; i++) {
        const x = (i - (nb - 1) / 2) * g, q = r();
        if (q < prog * 0.55 - 0.05) { const wh = r() < 0.6 ? fh - 0.24 : 1.2 + r() * 1.2; if (wh > 3 && r() < 0.7) { b.at([x, 0, off - 0.6], () => { wall(b, block, g - 0.5, wh, [{ x: 0, y: 0.95, w: 2, h: 1.5 }], { depth: 0.2 }); }); b.at([x, 0, off - 0.8], () => wall(b, block, g - 0.5, wh, [{ x: 0, y: 0.95, w: 2, h: 1.5 }]), [0, 180, 0]); for (const s of [-1, 1]) b.cbox('brick', [(g - 2.5) / 2, wh, 0.2], [x + s * (1 + (g - 2.5) / 4), wh / 2, off - 0.7]); b.cbox('brick', [2, 0.95, 0.2], [x, 0.475, off - 0.7]); b.cbox('brick', [2, wh - 2.45, 0.2], [x, 2.45 + (wh - 2.45) / 2, off - 0.7]); } else b.box(block, [g - 0.5, wh, 0.2], [x, wh / 2, off - 0.7], { c: 'brick' }); }
        else if (q < 0.72) b.lod(0, 90, () => { for (const h of [0.5, 1.05]) b.box(yellow, [g, 0.045, 0.03], [x, h, off]); for (let k = 0; k < 3; k++) b.box(steel, [0.045, 1.15, 0.045], [x - g / 2 + (k * g) / 2.02, 0.57, off + 0.02]); b.box(ply, [g, 0.16, 0.025], [x, 0.09, off]); b.cbox('metal', [g, 1.1, 0.04], [x, 0.55, off]); });
        else if (q < 0.86) { const net = b.plain({ color: '#c65a1c', roughness: 0.9, transparent: true, opacity: 0.62, doubleSide: true }); b.shadow(false, () => b.grid(net, 6, 4, (u, v) => [x + (u - 0.5) * (g - 0.3), v * 1.9, off + 0.05 * Math.sin(u * 9 + f) * Math.sin(v * 3)], {})); b.cbox('fabric', [g - 0.3, 1.9, 0.04], [x, 0.95, off]); }
      }
    }, [0, side * 90, 0]);
    b.lod(0, 80, () => {
      if (f >= n - 3) for (let i = 0; i < nx * nz * 5; i++) { const x = (r() - 0.5) * (W - 1.4), z = (r() - 0.5) * (D - 1.4); if (Math.abs(x - hole.x) < 2.2 && Math.abs(z - hole.z) < 2.2) continue; b.cyl(red, 0.032, 2.0, [x, y + 1.0, z], { seg: 6, caps: 0 }); b.cyl(steel, 0.024, fh - 2.24, [x, y + 2 + (fh - 2.24) / 2, z], { seg: 6, caps: 0 }); b.box(steel, [0.14, 0.01, 0.14], [x, y + 0.006, z]); if (r() < 0.4) b.box(yellow, [0.08, 0.2, 1.6], [x, y + fh - 0.35, z]); b.ccyl('metal', 0.035, fh - 0.24, [x, y + (fh - 0.24) / 2, z]); }
      else { for (let i = 0; i < 2 + nx; i++) { const x = (r() - 0.5) * (W - 3), z = (r() - 0.5) * (D - 3), k = r(); if (Math.abs(x - cx) < 3.6 && Math.abs(z - cz) < 3.4) continue;
        b.at([x, y, z], () => { if (k < 0.35) { for (let l = 0; l < 3; l++) b.box(ply, [0.1, 0.09, 1.1], [(l - 1) * 0.5, 0.05, 0]); for (let l = 0; l < 4; l++) b.box(block, [1.16, 0.2, 1.05], [0, 0.22 + l * 0.205, 0], { bevel: 0.01 }); b.cbox('concrete', [1.2, 1, 1.1], [0, 0.5, 0]); } else if (k < 0.6) { for (let l = 0; l < 9; l++) b.box(ply, [1.22, 0.018, 2.44], [(r() - 0.5) * 0.08, 0.1 + l * 0.021, (r() - 0.5) * 0.08], { rot: [0, (r() - 0.5) * 5, 0], grain: 2 }); b.cbox('wood', [1.2, 0.3, 2.4], [0, 0.15, 0]); } else if (k < 0.8) { b.cyl(blue, 0.29, 0.88, [0, 0.44, 0], { seg: 18, bevel: 0.02, c: 'metal' }); b.cyl(blue, 0.29, 0.88, [0.65, 0.44, 0.1], { seg: 18, bevel: 0.02, c: 'metal' }); } else { for (let l = 0; l < 10; l++) b.cyl(steel, 0.025, 3, [(r() - 0.5) * 0.4, 0.04 + Math.floor(l / 5) * 0.05, 0], { rot: [90, (r() - 0.5) * 6, 0], seg: 6 }); } }, [0, r() * 180, 0]); } }
    });
  }
  // starter bars on top, hoist with mast, scaffold on one side
  b.lod(0, 130, () => { for (const [x, z] of cols) { for (const [i, j] of [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]) b.cyl(rebar, 0.013, 1.25, [x + i * 0.18, H + 0.6, z + j * 0.18], { seg: 5, rot: [(r() - 0.5) * 5, 0, (r() - 0.5) * 5] }); for (const y of [0.3, 0.6, 0.9]) b.frame(rebar, 0.4, 0.4, 0.012, 0.012, [x, H + y, z], { rot: [-90, 0, 0], outer: true, back: true }); } for (const [x, z] of cols) b.ccyl('metal', 0.24, 1.2, [x, H + 0.6, z]); });
  const hx = -W / 2 - 1.15, mast = (x: number, z: number, h: number, s: Surf, w: number): void => { for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.box(s, [0.06, h, 0.06], [x + i * w, h / 2, z + j * w], { skip: 'yY' }); b.lod(0, 150, () => { for (let y = 0; y < h; y += w * 2.4) for (let k = 0; k < 4; k++) b.at([x, y, z], () => { b.box(s, [w * 2, 0.035, 0.035], [0, 0, w]); b.box(s, [0.028, w * 3.05, 0.028], [0, w * 1.2, w], { rot: [0, 0, k % 2 ? 40 : -40] }); }, [0, k * 90, 0]); }); };
  mast(hx, 0, H + 3, steel, 0.33); b.cbox('metal', [0.7, H + 3, 0.7], [hx, (H + 3) / 2, 0]);
  const ly = Math.floor(n / 2) * fh + 1.35; b.at([hx, ly, 1.75], () => { b.frame(red, 1.6, 2.5, 0.07, 1.4, [0, 0, 0.65], { rot: [0, 0, 0], outer: true }); b.box(red, [1.6, 0.08, 2.2], [0, -1.25, 0.2], { c: 'metal' }); b.box(red, [1.6, 0.08, 2.2], [0, 1.25, 0.2], { c: 'metal' }); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.box(steel, [0.02, 2.4, 0.03], [s * 0.78, 0, -0.7 + i * 0.55]); });
  const sf = flag(p, 'scaffold', true); if (sf) b.at([W / 2 + 0.35, 0, 0], () => {
    const lv = Math.min(n * 1.75, 24), sh2 = 2.0, bays = Math.floor(D / 2.5), L = bays * 2.5;
    for (let i = 0; i <= bays; i++) for (const x of [0, 0.75]) b.cyl(steel, 0.024, lv * sh2 + 1, [x, (lv * sh2 + 1) / 2, -L / 2 + i * 2.5], { seg: 6, caps: 0, c: 'metal' });
    for (let l = 1; l <= lv; l++) { b.box(ply, [0.62, 0.05, L], [0.38, l * sh2, 0], { grain: 2, c: 'wood' }); b.box(steel, [0.035, 0.035, L], [0.78, l * sh2 + 1.0, 0]); b.box(steel, [0.035, 0.035, L], [0.78, l * sh2 + 0.5, 0]); for (let i = 0; i <= bays; i++) b.box(steel, [0.78, 0.035, 0.035], [0.38, l * sh2 - 0.05, -L / 2 + i * 2.5]); if (l % 2) for (let i = 0; i < bays; i += 2) b.tube(steel, [[0.79, (l - 1) * sh2, -L / 2 + i * 2.5], [0.79, l * sh2, -L / 2 + (i + 1) * 2.5]], 0.02, { seg: 5 }); }
  });
  for (let f = 1; f <= n; f += 2) b.opening([hole.x, f * fh - 0.12, hole.z], [sh, sh], [-90, 0, 0]);
  if (num(p, 'lit', 0) > 0) for (let f = 0; f < n; f += 2) b.light({ type: 'point', pos: [g, f * fh + 2.8, 0], color: '#ffe3b0', intensity: 0.9, range: 14, bake: true });
}

export const buildings: PrefabDef[] = [
  def('apartment_block', ['Apartment block', 'Apartman'], 'urban', [pNum('floors', ['Floors', 'Kat'], 6, 2, 20), pNum('bays', ['Bays', 'Açıklık'], 6, 3, 12), pNum('side_bays', ['Side bays', 'Yan açıklık'], 3, 2, 6), pSel('style', ['Style', 'Tarz'], 'brick', { brick: ['Brick', 'Tuğla'], plaster: ['Plaster', 'Sıva'], panel: ['Concrete panel', 'Beton panel'], old: ['Old town', 'Eski şehir'] }), pColor('color', ['Colour', 'Renk'], '#ffffff'), pBool('balconies', ['Balconies', 'Balkonlar'], true), pBool('shops', ['Shops', 'Dükkanlar'], true), pBool('roof', ['Rooftop clutter', 'Çatı eşyaları'], true), pBool('scans', ['Scanned details (1.6 MB)', 'Taranmış detaylar (1,6 MB)'], true), pNum('detail', ['Fine detail up to (m)', 'İnce detay mesafesi (m)'], 75, 5, 75), pLit(), pSeed()], apartment, ['city']),
  def('office_block', ['Office building', 'Ofis binası'], 'urban', [pNum('floors', ['Floors', 'Kat'], 8, 2, 24), pNum('bays', ['Bays', 'Açıklık'], 8, 3, 16), pNum('side_bays', ['Side bays', 'Yan açıklık'], 5, 2, 10), pSel('style', ['Style', 'Tarz'], 'ribbon', { ribbon: ['Concrete fins', 'Beton lamel'], brick: ['Brick', 'Tuğla'] }), pColor('color', ['Colour', 'Renk'], '#ffffff'), pBool('sign', ['Roof sign', 'Çatı tabelası'], true), pBool('scans', ['Scanned details (1.6 MB)', 'Taranmış detaylar (1,6 MB)'], true), pLit(), pSeed()], office, ['city']),
  def('glass_tower', ['Glass tower', 'Cam kule'], 'urban', [pNum('floors', ['Floors', 'Kat'], 32, 8, 70), pNum('width', ['Width', 'Genişlik'], 27, 12, 60, 1.5), pNum('depth', ['Depth', 'Derinlik'], 24, 12, 60, 1.5), pSel('shape', ['Shape', 'Biçim'], 'stepped', { stepped: ['Stepped', 'Kademeli'], box: ['Box', 'Düz'] }), pSel('glass', ['Glass', 'Cam'], 'blue', { blue: ['Blue', 'Mavi'], green: ['Green', 'Yeşil'], bronze: ['Bronze', 'Bronz'], clear: ['Clear', 'Saydam'] }), pBool('mast', ['Mast', 'Anten'], true), pLit(), pSeed()], tower, ['city']),
  def('highrise_site', ['High-rise under construction', 'İnşaat halinde gökdelen'], 'urban', [pNum('floors', ['Floors', 'Kat'], 12, 2, 30), pNum('bays', ['Bays', 'Açıklık'], 4, 2, 8), pNum('side_bays', ['Side bays', 'Yan açıklık'], 3, 2, 6), pBool('scaffold', ['Scaffolding', 'İskele'], true), pLit(), pSeed()], site, ['city', 'bando', 'freestyle']),
];
