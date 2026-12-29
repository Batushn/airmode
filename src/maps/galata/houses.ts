// Houses of Galata: five and six storeys from the 1880s to the 1930s with bay windows on corbels, iron balconies and heavy cornices, a few plain ones from the 1960s,
// under tiles or with a terrace full of water tanks, dishes and washing. Front at z = 0 looking along +Z, the house reaches to z = -depth. Foundations go down the slope.
import type { PrefabParams } from '../../core/types';
import { arcPts, flag, num, pick, str, type Build, type P2, type P3, type Surf } from '../../world/prefabs/urban/lib/build';
import { def, pBool, pLit, pNum, pSeed, pSel } from '../../world/prefabs/urban/lib/def';
import { acUnit, antenna, dish, railing, wall, windowUnit, type Hole, type WinStyle } from '../../world/prefabs/urban/lib/facade';
import { Windows } from '../../world/prefabs/urban/lib/glass';
import type { AtlasDraw } from '../../world/prefabs/urban/lib/atlas';

export const GROUND = 4.2, FLOOR = 3.35, SOCLE = 7;
export const eave = (floors: number): number => GROUND + (floors - 1) * FLOOR + 0.35;
/** Paint of the plaster: ochre, brick rose, stone, pistachio, faded yellow, smoke blue, terracotta, cream. */
const PAINT = ['#d9b36c', '#b9675a', '#cbbfa9', '#93a487', '#e0c98e', '#8d9aa5', '#c07a50', '#e2d6bd'];
const SIGNS = ['KAHVE', 'LOKANTA', 'FIRIN', 'KİTAP', 'MÜZİK ALETLERİ', 'ELEKTRİK', 'ÇAY BAHÇESİ', 'BALIKÇI', 'PLAK', 'HIRDAVAT', 'TATLICI', 'BERBER', 'TERZİ', 'MEYHANE'];
type Lod = 0 | 1 | 2;

function sign(b: Build, k: number, w: number, pos: P3, rot?: P3, glow = true): void {
  const bg = ['#1d2a26', '#3a1614', '#14202e', '#2c2015', '#e9dfc6', '#20322b'][k % 6]!, fg = k % 6 === 4 ? '#5a2417' : ['#ffd98f', '#ffe7c0', '#ffc65c'][k % 3]!;
  b.plane(b.art(`gl-sign${k % SIGNS.length}`, 512, 72, (g, x, y) => { g.fillStyle = bg; g.fillRect(0, 0, x, y); g.fillStyle = fg; g.font = `600 ${Math.round(y * 0.58)}px ${k % 2 ? 'Georgia, serif' : 'Arial, sans-serif'}`; g.fillText(SIGNS[k % SIGNS.length]!, x / 2, y / 2 + 2, x * 0.92); g.strokeStyle = fg; g.globalAlpha = 0.5; g.strokeRect(6, 6, x - 12, y - 12); }, glow ? 'glow' : 'print'), w, w * 0.141, pos, rot);
}
/** A board out from the wall on a bracket, the trade on it, lit from inside. */
const bladeArt = (b: Build, k: number): Surf => { const bg = ['#1d2a26', '#3a1614', '#14202e', '#e9dfc6', '#5a1f19'][k % 5]!, fg = k % 5 === 3 ? '#5a2417' : '#ffd98f', word = SIGNS[(k * 7) % SIGNS.length]!; return b.art(`gl-blade${(k * 7) % SIGNS.length}-${k % 5}`, 256, 160, (g, x, y) => { g.fillStyle = bg; g.fillRect(0, 0, x, y); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, x - 16, y - 16); g.fillStyle = fg; g.font = `700 ${Math.round(y * 0.3)}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word, x / 2, y / 2, x * 0.84); }, 'glow'); };
/** Glass takes the colour of the lamps: from a bulb of long ago to a cool tube in every ninth room. */
/** A paint in another light: k < 1 darker, k > 1 paler. */
const shade = (hex: string, k: number): string => '#' + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');
const FRAMES = ['#e9e4d8', '#4a2f22', '#2c4038', '#e3dccb', '#57606a', '#7a3b2a', '#3d5a6b', '#d8cfb8', '#6b5a3a'];
/** A kilim aired over the railing. */
const kilim: AtlasDraw = (g, w, h) => { g.fillStyle = '#8e2a22'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9b46a'; g.fillRect(w * 0.08, h * 0.06, w * 0.84, h * 0.88); g.fillStyle = '#7a2420'; g.fillRect(w * 0.16, h * 0.12, w * 0.68, h * 0.76); for (let i = 0; i < 4; i++) { const y = h * (0.22 + i * 0.19); g.fillStyle = i % 2 ? '#1f3d5a' : '#e8dcc2'; g.beginPath(); g.moveTo(w / 2, y - h * 0.07); g.lineTo(w * 0.68, y); g.lineTo(w / 2, y + h * 0.07); g.lineTo(w * 0.32, y); g.fill(); } };
const hbTint = (i: number): string => (i % 9 === 4 ? '#e8f0ff' : ['#ffc98a', '#ffdcb0', '#ffb872', '#ffd29a'][i % 4]!);
interface Bay { x: number; w: number; d: number; from: number; to: number }

function house(b: Build, p: PrefabParams): void {
  const W = num(p, 'width', 8), D = num(p, 'depth', 12), n = num(p, 'floors', 5), st = str(p, 'style', 'levant'), roof = str(p, 'roof', 'tile'), seed = num(p, 'seed', 1), lit = num(p, 'lit', 0.45), clear = flag(p, 'clear', false), tone = PAINT[(num(p, 'paint', 1) - 1) % PAINT.length]!, H = eave(n), r = b.rng, look = num(p, 'look', 0), open = num(p, 'open', 0);
  const modern = st === 'plain', bank = st === 'bank', brick = st === 'brick';
  const ws = bank ? b.tex('concrete_wall_001', { tint: '#c9c0ae', scale: 2.2 }) : brick ? b.tex('brick_wall_10', { tint: '#d8a48c' }) : b.tex(seed % 3 === 0 ? 'beige_wall_001' : 'white_plaster_02', { tint: tone }), low = b.tex(bank ? 'concrete_wall_001' : 'rock_wall_08', { tint: bank ? '#cfc4ae' : '#ded3c0', ...(bank ? { scale: 2.2 } : {}) }), side = b.tex('beige_wall_001', { tint: ['#e2d6c0', '#d3c3b0', '#e6cba8', '#c9c2b4'][seed % 4]! });
  const trim = brick || seed % 2 ? b.pal('#bfb49d', 0.85) : b.tex('white_plaster_02', { tint: '#e6dcc8' }), wood = b.pal(['#e9e4d8', '#4a2f22', '#2c4038', '#e3dccb', '#57606a'][seed % 5]!, 0.5), iron = b.pal('#1c1f20', 0.5, 0.5), frame = ['#e9e4d8', '#4a2f22', '#2c4038', '#e3dccb', '#57606a'][seed % 5]!, tiles = b.tuv('clay_roof_tiles_02', { tint: ['#f0b48c', '#dba581', '#c9ae96'][seed % 3]! });
  // What sets one house apart from the next (look > 0): frames, the depth of the reveals, shutters, repairs in another paint, dirt running from the sills, the
  // downpipe, life on the balconies, a sign out over the lane. Decided before the shapes, so that every distance shows the same house; look 0 is the house as before.
  const vary = look > 0, lr = b.ctx.rng(look * 7919 + seed * 31 + 13), plaster = !bank && !brick, wallTex = seed % 3 === 0 ? 'beige_wall_001' : 'white_plaster_02';
  const fc = vary ? FRAMES[Math.floor(lr() * FRAMES.length)]! : frame, reveal = vary ? 0.12 + 0.05 * Math.floor(lr() * 5) : 0.2;
  const shut = vary && !modern && !bank && lr() < 0.4 ? b.pal(pick(lr, ['#3f5a3a', '#5a3b28', '#6f7a72', '#8a8070', '#2f4652', '#7d4a2e']), 0.75) : null;
  const streak = vary ? 0.3 + 0.6 * lr() : 0, pipeSide = vary && lr() < 0.5 ? -1 : 1, pipeC = vary ? pick(lr, ['#7b7d7c', '#6d4a36', '#8c8a80', tone]) : '#7b7d7c';
  const patches = vary && plaster ? Array.from({ length: 1 + Math.floor(lr() * 3.5) }, () => ({ f: 1 + Math.floor(lr() * Math.max(1, n - 2)), x: (lr() - 0.5) * (W - 2.4), w: 1.4 + lr() * 2.6, dark: lr() < 0.5, ph: lr() * 6 })) : [];
  const patchL = b.tex(wallTex, { tint: shade(tone, 1.1) }), patchD = b.tex(wallTex, { tint: shade(tone, 0.84) });
  const life = Array.from({ length: n }, () => (vary ? Math.floor(lr() * 5) : 0)), blade = vary && !clear && lr() < 0.55 ? (lr() < 0.5 ? -1 : 1) : 0, ks = Array.from({ length: 64 }, () => lr());
  /** Dirt that rain carries down from a sill: strongest under it, fading to the window below. Only the front wall, only on its grid of vertices. */
  const run = (x: number, y: number, z: number): number => {
    if (!streak || Math.abs(z) > 0.05 || y < GROUND + 0.2) return 0;
    const i = Math.round((x + W / 2 - 0.5) / pitch - 0.5); if (i < 0 || i >= cols || Math.abs(x - hx(i)) > ww / 2 + 0.02) return 0;
    const f = Math.ceil((y - GROUND - sill - 1e-3) / FLOOR) + 1, d = fy(f) + sill - y; return f < 1 || f >= n || d < -1e-3 ? 0 : streak * (0.35 + 0.65 * ks[(i * 7 + f * 3) % 64]!) * Math.exp(-d / 1.1);
  };
  b.wear = (x, y, z) => { const m = 0.5 + 0.5 * Math.sin(x * 1.7 + z * 1.3 + seed) * Math.sin(x * 0.53 - z * 0.71 + y * 0.3 + seed * 2); return [Math.min(1, 0.55 * Math.exp(-Math.max(0, y) / 0.7) + 0.5 * Math.exp(-Math.max(0, H - y) / 0.9) * m + 0.22 * m + run(x, y, z)), 0.1 * m]; };
  const cols = Math.max(2, Math.round((W - 0.6) / (modern ? 2.4 : 2.15))), pitch = (W - 1.0) / cols, ww = modern ? Math.min(1.75, pitch - 0.35) : Math.min(1.08, pitch - 0.7), wh = modern ? 1.5 : 2.05, sill = modern ? 0.9 : 0.62;
  const bay: Bay | null = st === 'levant' || (brick && seed % 2) ? { x: cols % 2 ? 0 : (seed % 2 ? -1 : 1) * pitch * 0.5, w: pitch * (cols > 3 ? 2 : cols % 2 ? 1.35 : 1.06), d: 0.85, from: 1, to: n - (seed % 3 ? 1 : 0) } : null;
  const habit = Array.from({ length: 90 }, () => ({ glow: 0.34 + 0.36 * r(), lit: r() < lit, curtain: r() < 0.75 ? 0.15 + r() * 0.6 : 0, seed: r() }));
  const hx = (i: number): number => -W / 2 + 0.5 + pitch * (i + 0.5), fy = (f: number): number => (f ? GROUND + (f - 1) * FLOOR : 0), inBay = (x: number, f: number): boolean => !!bay && f >= bay.from && f < bay.to && Math.abs(x - bay.x) < bay.w / 2 + 0.2;
  const win: WinStyle = { frame: fc, frameSurf: vary ? b.pal(fc, 0.5) : wood, depth: reveal, panes: modern ? [2, 1] : [2, 2], ...(modern ? {} : { sill: trim }) }, dk = vary ? (seed + look) % cols : seed % cols;
  const kind = Array.from({ length: cols }, (_, i) => (clear ? (i % 3 === 1 ? 'door' : 'window') : i === dk ? 'door' : seed % 4 === 3 ? 'window' : 'shop'));
  const balcony = modern || st === 'classic' ? Array.from({ length: n - 1 }, (_, f) => (modern ? (f + 1) % 1 === 0 : f === 1 || f === 3)) : [];
  const roofLit = roof === 'cafe';
  const build = (lod: Lod): void => {
    const glass = new Windows(b); let q = 0; const half: Lod = lod, flat: 0 | 1 = lod ? 1 : 0;
    const face = (w: number, holes: Hole[], s: Surf, y0: number, h: number): void => { if (lod === 2) b.quad(s, [-w / 2, y0, 0], [w / 2, y0, 0], [w / 2, y0 + h, 0], [-w / 2, y0 + h, 0]); else wall(b, s, w, h, lod ? [] : holes, { y0, depth: lod ? 0 : reveal, cuts: y0 > 0 ? [] : lod ? [0.7, H - 1.4] : [0.7] }); };
    const pane = (h: Hole, o: Parameters<Windows['add']>[4] = {}, sty = win): void => { const hb = { tint: hbTint(q), ...habit[q++ % habit.length]! }; if (lod) { glass.add(h.w, h.h, [h.x, h.y + h.h / 2, 0.02], 0, { frame: fc, panes: sty.panes, ...hb, ...o }); if (lod === 1 && sty.shutters) for (const g of [-1, 1]) { const x0 = h.x + g * (h.w / 2 + 0.03), x1 = h.x + g * (h.w / 2 + 0.03 + h.w * 0.42); b.quad(sty.shutters, [Math.min(x0, x1), h.y, 0.015], [Math.max(x0, x1), h.y, 0.015], [Math.max(x0, x1), h.y + h.h, 0.015], [Math.min(x0, x1), h.y + h.h, 0.015]); } } else windowUnit(b, glass, h, sty, 0, { ...hb, ...o }); };
    /** Shutters on most windows of a house that has them; some were taken down long ago. */
    const sty = (h: Hole): WinStyle => (shut && ks[Math.round(h.x * 7 + h.y * 3) & 63]! < 0.82 ? { ...win, shutters: shut } : win);
    /** Plaster frame with a keystone, a small gable or a round head; no side pieces where shutters fold back. */
    const dress = (h: Hole, k: number): void => {
      if (lod || modern) return; const t = 0.13;
      if (sty(h) === win) for (const g of [-1, 1]) b.box(trim, [t, h.h, 0.07], [h.x + g * (h.w / 2 + t / 2), h.y + h.h / 2, 0.02], { skip: 'zyY' });
      if (k % 3 === 0) { b.box(trim, [h.w + 0.5, 0.12, 0.2], [h.x, h.y + h.h + 0.2, 0.07], { bevel: 0.02, skip: 'z' }); b.box(trim, [h.w + 0.26, 0.14, 0.08], [h.x, h.y + h.h + 0.07, 0.02], { skip: 'z' }); for (const g of [-1, 1]) b.box(trim, [0.12, 0.3, 0.13], [h.x + g * (h.w / 2 + 0.1), h.y + h.h + 0.02, 0.05], { bevel: 0.03, skip: 'z' }); }
      else if (k % 3 === 1) { const R = h.w / 2 + 0.13; b.extrude(trim, [...arcPts(0, 0, R, 0, 180, 10)], 0.06, [h.x, h.y + h.h + 0.02, 0.02], { bevel: 0.012, caps: 2 }); b.extrude(ws, [...arcPts(0, 0, R - 0.13, 0, 180, 8)], 0.07, [h.x, h.y + h.h + 0.02, 0.022], { caps: 2, }); b.box(trim, [0.16, 0.3, 0.14], [h.x, h.y + h.h + R - 0.06, 0.05], { bevel: 0.02, skip: 'z' }); }
      else { b.extrude(trim, [[-h.w / 2 - 0.26, 0], [h.w / 2 + 0.26, 0], [h.w / 2 + 0.26, 0.09], [0, 0.44], [-h.w / 2 - 0.26, 0.09]], 0.16, [h.x, h.y + h.h + 0.06, 0.06], { bevel: 0.015, caps: 2 }); }
    };
    /**
     * A side wall that the lane can see is a front too: windows on every floor, a shop at the corner with its board and awning, a side door, on a free wall a
     * bay window on corbels. Drawn in the frame of the party wall, whose x runs from the front (-g D/2) to the back.
     */
    const corner = (g: number, free: boolean): void => {
      const X = (u: number): number => g * (u - D / 2), m = Math.max(1, Math.floor((D - 1.6) / 2.5)), us = Array.from({ length: m }, (_, i) => 1.1 + ((D - 2.2) * (i + 0.5)) / m);
      const oriel = free && !modern && !bank && D >= 9 && n > 3 ? { u: us[Math.min(1, m - 1)]!, w: 2.3, d: 0.7 } : null, inOriel = (u: number): boolean => !!oriel && Math.abs(u - oriel.u) < oriel.w / 2 + 0.3;
      const shop: Hole = { x: X(2.2), y: 0.42, w: 2.6, h: GROUND - 1.65 }, door: Hole = { x: X(Math.min(D - 1.2, 5.6)), y: 0, w: 1.1, h: 2.6 };
      face(D, [shop, door], low, -SOCLE, GROUND + SOCLE);
      const on = lit > 0 && (seed + look) % 4 !== 0; pane(shop, { kind: 'shop', lit: on, curtain: 0, tint: '#ffd3a0', glow: 0.75, room: { size: [3.6, 3.6, 4], at: [1.8, shop.y + shop.h / 2] } }, { frame: '#2a2622', frameSurf: b.pal('#2a2622', 0.5), depth: 0.12, panes: [2, 1] });
      if (lod < 2) sign(b, seed * 3 + look + 5, 2.4, [shop.x, GROUND - 0.6, 0.05], undefined, on);
      b.box(b.pal(['#5a1f19', '#1f3a35', '#33261c', '#28344a'][(seed + look + 1) % 4]!, 0.4), [door.w, door.h, 0.06], [door.x, door.h / 2, lod ? 0 : -0.14], { skip: 'z' }); b.plane(b.pal('#6b5238', 0.3, 0, { color: '#ff9440', k: lit > 0 ? 0.4 : 0 }), door.w - 0.1, 0.3, [door.x, door.h - 0.16, lod ? 0.05 : -0.1]);
      if (!lod && !clear) { const c1 = b.pal(['#6b1f1d', '#1f4a3c', '#e4d8bd', '#23364f'][(seed + look) % 4]!, 0.85), w = shop.w + 0.3; b.grid(c1, 1, 3, (u, v) => [shop.x + (u - 0.5) * w, 3.05 - 0.5 * v, 0.06 + 1.0 * v], { double: true }); b.grid(c1, 6, 1, (u, v) => [shop.x + (u - 0.5) * w, 2.55 - v * (0.14 + 0.05 * Math.sin(u * 19)), 1.06], { double: true }); }
      if (!lod) b.box(trim, [D, 0.28, 0.16], [0, GROUND - 0.12, 0.05], { skip: 'z' });
      const holes: Hole[] = []; for (let f = 1; f < n; f++) for (const u of us) if (!(oriel && f < n - 1 && inOriel(u))) holes.push({ x: X(u), y: fy(f) + sill, w: Math.min(ww, 1.05), h: wh });
      face(D, holes, ws, GROUND, H - GROUND); for (const h of holes) { pane(h, {}, sty(h)); dress(h, seed + look + Math.round(h.y)); }
      if (!lod) for (let f = 1; f < n; f++) b.box(trim, [D, 0.13, 0.09], [0, fy(f) + 0.03, 0.03], { bevel: 0.02, skip: 'z' });
      if (!modern) b.box(trim, [D + 0.1, 0.2, 0.34], [0, H - 0.05, 0.1], { bevel: lod ? 0 : 0.03, skip: 'z' });
      if (oriel) b.at([X(oriel.u), 0, oriel.d], () => {
        const bw = oriel.w, d = oriel.d, y0 = fy(1), y1 = fy(n - 1);
        for (let f = 1; f < n - 1; f++) {
          const y = fy(f), hs: Hole[] = [-1, 1].map((s) => ({ x: (s * bw) / 4, y: y + sill, w: Math.min(ww, bw / 2 - 0.36), h: wh })); face(bw, hs, ws, y, FLOOR); for (const h of hs) { pane(h); dress(h, seed + f); }
          for (const s of [-1, 1]) b.at([(s * bw) / 2, 0, -d / 2], () => { const sh: Hole = { x: 0, y: y + sill, w: 0.36, h: wh }; face(d, [sh], ws, y, FLOOR); pane(sh, {}, { ...win, panes: [1, 2] }); }, [0, s * 90, 0]);
          if (!lod) b.box(trim, [bw + 0.1, 0.13, 0.09], [0, y + 0.03, 0.02], { bevel: 0.02, skip: 'z' });
        }
        b.quad(trim, [-bw / 2, y0, 0], [-bw / 2, y0, -d], [bw / 2, y0, -d], [bw / 2, y0, 0]); if (lod < 2) b.sweep(trim, [[0, 0], [d - 0.06, 0], [d - 0.12, -0.1], [d * 0.62, -0.18], [d * 0.34, -0.42], [0.06, -0.62], [0, -0.62]], [[-bw / 2 + 0.05, y0, -d], [bw / 2 - 0.05, y0, -d]], { caps: true });
        b.box(trim, [bw + 0.3, 0.14, d + 0.16], [0, y1 + 0.02, -d / 2 + 0.05], { bevel: lod ? 0 : 0.02 });
      });
      if (!lod) { const pipe = b.pal('#7b7d7c', 0.5, 0.5); b.cyl(pipe, 0.05, H - 0.6, [X(D - 0.2), H / 2, 0.1], { seg: 7, caps: 0 }); }
    };
    // Front, storey by storey
    { // ground floor
      const holes: Hole[] = [], h = GROUND - 0.35;
      kind.forEach((k, i) => { const x = hx(i); if (k === 'shop') holes.push({ x, y: 0.42, w: pitch - 0.34, h: h - 1.25 }); else if (k === 'door') holes.push({ x, y: 0, w: Math.min(1.3, pitch - 0.5), h: 2.75 }); else holes.push({ x, y: 1.1, w: ww, h: 1.9 }); });
      face(W, holes, low, 0, GROUND);
      kind.forEach((k, i) => {
        const o = holes[i]!, on = lit > 0 && (i + seed) % 5 !== 0;
        if (k === 'shop') { pane(o, { kind: 'shop', lit: on, curtain: 0, tint: '#ffd3a0', glow: 0.75, room: { size: [o.w + 1, 3.6, 5], at: [(o.w + 1) / 2, o.y + o.h / 2] } }, { frame: '#2a2622', frameSurf: b.pal('#2a2622', 0.5), depth: 0.12, panes: [2, 1] }); if (lod < 2) sign(b, seed * 3 + i, Math.min(o.w, 3.2), [o.x, GROUND - 0.6, 0.05], undefined, on); }
        else if (k === 'door') { b.box(b.pal(['#5a1f19', '#1f3a35', '#33261c', '#28344a'][(vary ? seed + look : seed) % 4]!, 0.4), [o.w, o.h, 0.06], [o.x, o.h / 2, lod ? 0 : -0.14], { skip: 'z' }); if (!lod) { for (const g of [-1, 1]) for (const [y, hh] of [[0.75, 1.0], [1.75, 0.7]] as const) b.frame(b.pal('#2b2019', 0.5), o.w / 2 - 0.12, hh, 0.05, 0.02, [o.x + g * o.w / 4, y, -0.11], { outer: true }); b.box(trim, [o.w + 0.4, 0.22, 0.22], [o.x, o.h + 0.2, 0.06], { bevel: 0.03, skip: 'z' }); } b.plane(b.pal('#6b5238', 0.3, 0, { color: '#ff9440', k: lit > 0 ? ((i + seed) % 2 ? 0.55 : 0.08) : 0 }), o.w - 0.1, 0.3, [o.x, o.h - 0.16, lod ? 0.05 : -0.1]); }
        else { pane(o); if (!lod) for (let g = 0; g < 5; g++) b.box(iron, [0.018, o.h, 0.018], [o.x + (g - 2) * (o.w / 5), o.y + o.h / 2, 0.02], { skip: 'yY' }); }
      });
      if (!lod && !bank) for (let y = 0.55; y < GROUND - 0.5; y += 0.48) for (const g of [-1, 1]) b.box(low, [0.36, 0.42, 0.06], [g * (W / 2 - 0.19), y + 0.2, 0.02], { skip: 'z' });
      b.box(trim, [W, 0.28, 0.16], [0, GROUND - 0.12, 0.05], { bevel: lod ? 0 : 0.03, skip: 'z' });
      if (!lod && !clear && seed % 2 === 0) kind.forEach((k, i) => { if (k !== 'shop' || (i + seed) % 3 === 0) return; const c1 = b.pal(['#6b1f1d', '#1f4a3c', '#e4d8bd', '#23364f'][(seed + i) % 4]!, 0.85), x = hx(i), w = pitch - 0.2; b.grid(c1, 1, 3, (u, v) => [x + (u - 0.5) * w, 3.05 - 0.5 * v, 0.06 + 1.1 * v], { double: true }); b.grid(c1, 6, 1, (u, v) => [x + (u - 0.5) * w, 2.55 - v * (0.14 + 0.05 * Math.sin(u * 19)), 1.16], { double: true }); });
    }
    for (let f = 1; f < n; f++) {
      const y = fy(f), holes: Hole[] = [], out: Hole[] = []; for (let i = 0; i < cols; i++) { const x = hx(i), door = balcony[f - 1] && (modern ? i < cols - (cols > 2 ? 1 : 0) : Math.abs(i - (cols - 1) / 2) < 1); const h: Hole = door ? { x, y: y + 0.12, w: ww, h: wh + sill - 0.12 } : { x, y: y + sill, w: ww, h: wh }; if (!inBay(x, f)) holes.push(h); else out.push(h); }
      face(W, holes, ws, y, FLOOR); for (const h of holes) { pane(h, {}, sty(h)); dress(h, seed + (f === n - 1 ? 1 : f)); }
      // Repainted patches between the rows of windows, paler or darker than the wall
      if (lod < 2 && f < n - 1) for (const pt of patches) if (pt.f === f) { const y0 = y + sill + wh + 0.08, y1 = fy(f + 1) + sill - 0.08, m = lod ? 14 : 28; if (y1 - y0 > 0.4) b.extrude(pt.dark ? patchD : patchL, Array.from({ length: m }, (_, i): P2 => { const a = (i / m) * Math.PI * 2, k = 0.8 + 0.12 * Math.sin(a * 2 + pt.ph) + 0.08 * Math.sin(a * 5 + pt.ph * 2); return [Math.max(-W / 2 + 0.05, Math.min(W / 2 - 0.05, pt.x + (Math.cos(a) * pt.w * k) / 2)), (y0 + y1) / 2 + (Math.sin(a) * (y1 - y0) * k) / 2]; }), 0.008, [0, 0, 0.004], { caps: 2 }); }
      if (!lod) { b.box(trim, [W, 0.13, 0.09], [0, y + 0.03, 0.03], { bevel: 0.02, skip: 'z' }); if (st === 'classic' && f > 1) b.box(trim, [W, 0.06, 0.05], [0, y + sill - 0.14, 0.02], { skip: 'z' }); }
      if (balcony[f - 1]) { // iron balcony, some with a life of their own
        const bw = modern ? pitch * (cols > 2 ? cols - 1 : cols) - 0.1 : W * (f === 2 ? 0.62 : 0.42), bx = modern ? -W / 2 + 0.55 + bw / 2 : 0, d = modern ? 1.1 : 0.85; b.box(modern ? ws : trim, [bw, 0.14, d], [bx, y + 0.02, d / 2], { bevel: lod ? 0 : 0.015 }); if (!lod && !modern) for (const g of [-1, 1]) b.extrude(trim, [[0, 0], [0.62, 0], [0.62, -0.08], [0.2, -0.3], [0, -0.62]], 0.16, [bx + g * (bw / 2 - 0.3), y - 0.04, 0], { rot: [0, -90, 0], bevel: 0.02 });
        if (lod < 2) railing(b, iron, [[bx - bw / 2 + 0.04, y + 0.09, 0], [bx - bw / 2 + 0.04, y + 0.09, d - 0.05], [bx + bw / 2 - 0.04, y + 0.09, d - 0.05], [bx + bw / 2 - 0.04, y + 0.09, 0]], 0.98, { lod: flat, collide: false, gap: 0.16 }); else b.quad(iron, [bx - bw / 2, y + 0.95, d], [bx + bw / 2, y + 0.95, d], [bx + bw / 2, y + 1.05, d], [bx - bw / 2, y + 1.05, d]);
        if (!lod && modern && (f + seed) % 2) laundry(b, [bx - bw / 2 + 0.2, y + 1.5, d - 0.15], [bx + bw / 2 - 0.2, y + 1.5, d - 0.15], seed + f, 0.7);
        const use = life[f]!;
        if (!lod && (use === 0 ? (f + seed) % 3 === 0 : use === 3)) for (let k = 0; k < (use === 3 ? Math.floor(bw / 0.42) - 1 : 3); k++) pot(b, [bx - bw / 2 + 0.3 + k * 0.42, y + 0.09, d - 0.22], seed + k + f);
        if (use === 1 && lod < 2) { const x = bx + (f % 2 ? -0.2 : 0.2) * bw, rw = Math.min(0.95, bw * 0.4); b.quad(b.art('gl-kilim', 96, 128, kilim), [x - rw / 2, y + 0.02, d + 0.03], [x + rw / 2, y + 0.02, d + 0.03], [x + rw / 2, y + 1.1, d + 0.03], [x - rw / 2, y + 1.1, d + 0.03]); if (!lod) b.box(b.pal('#7a2420', 0.9), [rw, 0.04, 0.12], [x, y + 1.11, d - 0.02]); }
        if (use === 2 && !lod) { const c = b.pal(pick(lr, ['#3a2a20', '#d8d2c4', '#2f4a3a']), 0.6); for (const g of [-1, 1]) { const x = bx + g * 0.45; b.box(c, [0.38, 0.03, 0.36], [x, y + 0.53, d * 0.45]); b.box(c, [0.38, 0.4, 0.03], [x, y + 0.75, d * 0.45 - g * 0.0 - 0.17]); for (const u of [-0.16, 0.16]) for (const v of [-0.15, 0.15]) b.box(c, [0.025, 0.45, 0.025], [x + u, y + 0.3, d * 0.45 + v], { skip: 'yY' }); } b.cyl(c, 0.2, 0.03, [bx, y + 0.62, d * 0.45], { seg: 10 }); b.cyl(c, 0.02, 0.55, [bx, y + 0.35, d * 0.45], { seg: 5 }); }
      }
      if (bay && f >= bay.from && f < bay.to) b.at([bay.x, 0, bay.d], () => {
        const hs = out.map((h) => ({ ...h, x: h.x - bay.x })), bw = bay.w; face(bw, hs, ws, y, FLOOR); for (const h of hs) { pane(h); dress(h, seed + f); }
        for (const g of [-1, 1]) b.at([(g * bw) / 2, 0, -bay.d / 2], () => { const sh: Hole = { x: 0, y: y + sill, w: 0.46, h: wh }; face(bay.d, [sh], ws, y, FLOOR); pane(sh, {}, { ...win, panes: [1, 2] }); }, [0, g * 90, 0]);
        if (!lod) { b.box(trim, [bw + 0.1, 0.13, 0.09], [0, y + 0.03, 0.02], { bevel: 0.02, skip: 'z' }); for (const g of [-1, 1]) b.box(trim, [0.16, FLOOR - 0.1, 0.05], [g * (bw / 2 - 0.09), y + FLOOR / 2, 0.012], { skip: 'z' }); }
        if (f === bay.from) { b.quad(trim, [-bw / 2, y, 0], [-bw / 2, y, -bay.d], [bw / 2, y, -bay.d], [bw / 2, y, 0]); if (lod < 2) { b.sweep(trim, [[0, 0], [bay.d - 0.06, 0], [bay.d - 0.12, -0.1], [bay.d * 0.62, -0.18], [bay.d * 0.34, -0.42], [0.06, -0.62], [0, -0.62]], [[-bw / 2 + 0.05, y, -bay.d], [bw / 2 - 0.05, y, -bay.d]], { caps: true }); } }
        if (f === bay.to - 1) { b.box(trim, [bw + 0.3, 0.14, bay.d + 0.16], [0, y + FLOOR + 0.02, -bay.d / 2 + 0.05], { bevel: lod ? 0 : 0.02 }); if (lod < 2 && f < n - 1) railing(b, iron, [[-bw / 2, y + FLOOR + 0.09, -bay.d], [-bw / 2, y + FLOOR + 0.09, 0], [bw / 2, y + FLOOR + 0.09, 0], [bw / 2, y + FLOOR + 0.09, -bay.d]], 0.95, { lod: flat, collide: false, gap: 0.16 }); }
      });
    }
    // Head of the wall and the main cornice
    b.quad(ws, [-W / 2, H - 0.35, 0], [W / 2, H - 0.35, 0], [W / 2, H, 0], [-W / 2, H, 0]);
    if (!modern) { b.box(trim, [W + 0.1, 0.2, 0.34], [0, H - 0.05, 0.1], { bevel: lod ? 0 : 0.03, skip: 'z' }); b.box(trim, [W + 0.24, 0.13, 0.56], [0, H + 0.1, 0.18], { bevel: lod ? 0 : 0.03 }); if (!lod) { const m = Math.round(W / 0.42); for (let i = 0; i < m; i++) b.box(trim, [0.15, 0.17, 0.2], [-W / 2 + (W * (i + 0.5)) / m, H - 0.22, 0.1], { skip: 'zY' }); } }
    // Party walls and the back
    for (const g of [-1, 1]) b.at([(g * W) / 2, 0, -D / 2], () => { if (open & (g < 0 ? 1 : 2)) { corner(g, (open & (g < 0 ? 4 : 8)) > 0); return; } const hs: Hole[] = lod === 2 ? [] : Array.from({ length: Math.max(0, n - 3) }, (_, f) => ({ x: ((seed + f) % 2 ? 1 : -1) * D * 0.2, y: fy(f + 3) + 0.9, w: 0.75, h: 1.15 })); face(D, hs, side, -SOCLE, H + SOCLE); for (const h of hs) pane(h, {}, { ...win, panes: [1, 1] }); blind(b, D, H, blindKey(seed, n, g), lod, flag(p, 'ivy', true)); }, [0, g * 90, 0]);
    b.at([0, 0, -D], () => {
      const hs: Hole[] = []; for (let f = 1; f < n; f++) for (let i = 0; i < cols; i++) if ((i + f + seed) % 4) hs.push({ x: hx(i), y: fy(f) + 0.8, w: Math.min(1.1, ww + 0.1), h: 1.4 }); face(W, hs, side, -SOCLE, H + SOCLE); for (const h of hs) pane(h, {}, { ...win, panes: [2, 1] });
      if (!lod) for (let f = 1; f < n; f += 2) acUnit(b, [((seed + f) % 2 ? 1 : -1) * (W / 2 - 1.0), fy(f) + 0.15, 0.02], undefined, 1);
    }, [0, 180, 0]);
    b.quad(low, [-W / 2, -SOCLE, 0], [W / 2, -SOCLE, 0], [W / 2, 0, 0], [-W / 2, 0, 0]);
    if (!lod) { // pipes, cables, units on the wall
      const pipe = b.pal(pipeC, 0.5, pipeC === tone ? 0 : 0.5), px = pipeSide * (W / 2 - 0.12); b.cyl(pipe, 0.05, H - 0.6, [px, H / 2, 0.1], { seg: 7, caps: 0 }); for (let y = 2; y < H - 1; y += 2.4) b.box(pipe, [0.13, 0.03, 0.12], [px, y, 0.06]);
      if (vary) { b.box(pipe, [0.24, 0.22, 0.22], [px, H - 0.4, 0.12], { bevel: 0.02 }); b.box(pipe, [0.12, 0.1, 0.34], [px, 0.32, 0.2]); if (plaster) b.quad(b.tex(wallTex, { tint: shade(tone, 0.7) }), [px - 0.11, 0.2, 0.003], [px + 0.11, 0.2, 0.003], [px + 0.11, H - 0.5, 0.003], [px - 0.11, H - 0.5, 0.003]); }
      if (!bank && seed % 3) { const f = 1 + (seed % (n - 1)); acUnit(b, [hx(cols - 1) + (modern ? 0 : pitch / 2 - 0.05), fy(f) + 0.02, 0.02], undefined, f > 2 ? 1 : 0); }
      b.tube(b.pal('#15171a', 0.7), Array.from({ length: 6 }, (_, i): P3 => [-W / 2 + (W * i) / 5, GROUND + 0.16 - 0.05 * Math.sin((i / 5) * Math.PI * 2), 0.13]), 0.012, { seg: 4 });
    }
    if (blade && lod < 2) { const x = blade * (W / 2 - 0.5), k = seed * 5 + look; if (!lod) b.box(iron, [0.03, 0.03, 0.95], [x, GROUND + 0.86, 0.48]); for (const g of [-1, 1]) b.plane(bladeArt(b, k), 0.8, 0.5, [x + g * 0.012, GROUND + 0.55, 0.6], [0, g * 90, 0]); }
    // Roof
    if (roof === 'tile') {
      const rise = Math.min(2.6, D * 0.2), o = 0.32, y = H + 0.16, X = W / 2 + 0.06, sl = Math.hypot(D / 2 + o, rise);
      for (const g of [1, -1]) { const e = g > 0 ? o : -D - o, a: P3 = [-X * g, y, e], c: P3 = [X * g, y, e], d: P3 = [X * g, y + rise, -D / 2], f: P3 = [-X * g, y + rise, -D / 2]; b.quad(tiles, a, c, d, f, { uv: [0, 0, 2 * X, 0, 2 * X, sl, 0, sl] }); b.quad(trim, [c[0], c[1] - 0.12, c[2]], [a[0], a[1] - 0.12, a[2]], [f[0], f[1] - 0.12, f[2]], [d[0], d[1] - 0.12, d[2]]); b.quad(trim, [a[0], a[1] - 0.12, a[2]], [c[0], c[1] - 0.12, c[2]], c, a); }
      for (const g of [1, -1]) b.mesh(side, [g * W / 2, H, 0, g * W / 2, H, -D, g * W / 2, y + rise - 0.05, -D / 2], [g, 0, 0, g, 0, 0, g, 0, 0], g > 0 ? [0, 1, 2] : [0, 2, 1]);
      if (!lod) { const m = Math.round(W / 0.4); for (let i = 0; i < m; i++) b.lathe(b.pal('#a0573d', 0.85), [[0.1, -W / m / 2], [0.12, W / m / 2]], [-W / 2 + (W * (i + 0.5)) / m, y + rise - 0.01, -D / 2], { rot: [0, 0, -90], arc: [0, 180], seg: 6, tone: 0.8 + r() * 0.3 }); }
      if (lod < 2) { const cx = W * (seed % 2 ? 0.26 : -0.26), cz = -D * 0.36; b.box(b.tex('red_brick'), [0.95, 2.4, 0.55], [cx, y + rise * 0.72 + 0.7, cz], {}); b.box(trim, [1.1, 0.1, 0.7], [cx, y + rise * 0.72 + 1.94, cz]); if (!lod) for (let i = 0; i < 3; i++) b.cyl(b.pal('#9c5a3e', 0.85), [0.1, 0.08], 0.42, [cx - 0.3 + i * 0.3, y + rise * 0.72 + 2.18, cz], { seg: 8 }); }
      if (!lod) { b.at([-W * 0.2, y + rise * 0.5, -D * 0.25], () => dish(b, [0, 0, 0], seed * 47, 0.42)); if (seed % 2) antenna(b, [W * 0.1, y + rise - 0.1, -D * 0.5], 2.6); }
    } else {
      // Puddles mirror the bright sky: seen from the tower they look like torn paper when every roof has some
      const t = 0.24, ph = 0.95, dk = b.tex(roof === 'cafe' ? 'interior_tiles' : 'bitumen', roof === 'cafe' ? { tint: '#b9a78e', wetness: 0.2 } : { wetness: seed % 3 ? 0 : 0.2 }); b.quad(dk, [-W / 2 + t, H + 0.12, -t], [W / 2 - t, H + 0.12, -t], [W / 2 - t, H + 0.12, -D + t], [-W / 2 + t, H + 0.12, -D + t]);
      for (const [w, x, z, rot] of [[W, 0, 0, 0], [W, 0, -D, 180], [D, W / 2, -D / 2, 90], [D, -W / 2, -D / 2, -90]] as const) b.at([x, 0, z], () => { b.quad(rot === 0 ? ws : side, [-w / 2, H, 0], [w / 2, H, 0], [w / 2, H + ph, 0], [-w / 2, H + ph, 0]); b.quad(side, [w / 2 - t, H + 0.12, -t], [-w / 2 + t, H + 0.12, -t], [-w / 2 + t, H + ph, -t], [w / 2 - t, H + ph, -t]); b.box(trim, [w + 0.08, 0.07, t + 0.08], [0, H + ph + 0.03, -t / 2], { bevel: lod ? 0 : 0.012 }); }, [0, rot, 0]);
      if (roof === 'terrace') terrace(b, W, D, H + 0.12, seed, lod);
    }
    glass.flush();
  };
  b.lod(0, 21, () => build(0)); b.ghost(() => { b.lod(21, 62, () => build(1)); b.lod(62, 1e9, () => build(2)); });
  b.wear = undefined;
  b.cbox('concrete', [W, H + SOCLE, D], [0, (H - SOCLE) / 2, -D / 2]);
  if (bay) { const y0 = fy(bay.from), y1 = fy(bay.to - 1) + FLOOR; b.cbox('concrete', [bay.w, y1 - y0, bay.d], [bay.x, (y0 + y1) / 2, bay.d / 2]); }
  for (const g of [-1, 1]) if (open & (g < 0 ? 4 : 8) && !modern && !bank && D >= 9 && n > 3) { const m = Math.max(1, Math.floor((D - 1.6) / 2.5)), u = 1.1 + ((D - 2.2) * (Math.min(1, m - 1) + 0.5)) / m, y0 = fy(1), y1 = fy(n - 1); b.cbox('concrete', [0.7, y1 - y0, 2.3], [g * (W / 2 + 0.35), (y0 + y1) / 2, -u]); }
  balcony.forEach((on, i) => { if (!on) return; const f = i + 1, bw = modern ? pitch * (cols > 2 ? cols - 1 : cols) - 0.1 : W * (f === 2 ? 0.62 : 0.42), bx = modern ? -W / 2 + 0.55 + bw / 2 : 0, d = modern ? 1.1 : 0.85; b.cbox('metal', [bw, 1.1, d], [bx, fy(f) + 0.5, d / 2]); });
  if (roof === 'tile') b.cmesh('concrete', (q) => { const s = q.pal('#fff'), rise = Math.min(2.6, D * 0.2), y = H + 0.16, X = W / 2; q.quad(s, [-X, y, 0.3], [X, y, 0.3], [X, y + rise, -D / 2], [-X, y + rise, -D / 2]); q.quad(s, [X, y, -D - 0.3], [-X, y, -D - 0.3], [-X, y + rise, -D / 2], [X, y + rise, -D / 2]); for (const g of [X, -X]) q.mesh(s, [g, y, 0.3, g, y, -D - 0.3, g, y + rise, -D / 2], [1, 0, 0, 1, 0, 0, 1, 0, 0], [0, 1, 2]); });
  else for (const [w, x, z, rot] of [[W, 0, 0, 0], [W, 0, -D, 180], [D, W / 2, -D / 2, 90], [D, -W / 2, -D / 2, -90]] as const) b.at([x, 0, z], () => b.cbox('concrete', [w, 1.0, 0.26], [0, H + 0.5, -0.13]), [0, rot, 0]);
  if (roofLit) b.light({ type: 'point', pos: [0, H + 3, -D / 2], color: '#ffc27a', intensity: 1.4, range: 13, bake: true, realtime: true });
}
/** Number that decides what is on a party wall; g = 1 right, -1 left. */
const blindKey = (seed: number, floors: number, g: number): number => seed * 7 + floors * 3 + g;
const hasIvy = (k: number): boolean => k % 4 === 0;
/** Side of a house that ivy grows on, 0 = none. Its thousands of leaves are left out (`ivy: false`) where the neighbour hides the wall. */
export const ivySide = (seed: number, floors: number): number => [-1, 1].find((g) => hasIvy(blindKey(seed, floors, g))) ?? 0;
/** What years leave on a wall without windows: plaster fallen from the brick, repairs in another colour, flues, cables, ivy. Wall at z = 0 looking along +Z. */
function blind(b: Build, D: number, H: number, k: number, lod: Lod, ivy: boolean): void {
  const r = b.ctx.rng(k * 131 + 17), blob = (x: number, y: number, w: number, h: number, n = 34): P2[] => { const ph = r() * 6; return Array.from({ length: n }, (_, i): P2 => { const a = (i / n) * Math.PI * 2, q = 0.74 + 0.16 * Math.sin(a * 2 + ph) + 0.12 * Math.sin(a * 3 + ph * 2) + 0.06 * Math.sin(a * 7 + ph) + r() * 0.1; return [Math.max(-D / 2 + 0.05, Math.min(D / 2 - 0.05, x + (Math.cos(a) * w * q) / 2)), Math.min(H - 0.3, y + (Math.sin(a) * h * q) / 2)]; }); };
  /** Same outline with fewer points further away. */
  const thin = (p: P2[]): P2[] => (lod ? p.filter((_, i) => i % (lod === 1 ? 2 : 5) === 0) : p);
  const br = b.tex('brick_wall_10', { tint: '#ffe0c8' }), edge = b.tex('beige_wall_001', { tint: '#e8dcc8' }), pale = b.tex('beige_wall_001', { tint: k % 2 ? '#b9ae9f' : '#f0e2ca' });
  // Repairs stay below the first window of the wall
  const low = GROUND + 2 * FLOOR + 0.7; if (k % 3) b.extrude(pale, thin(blob((r() - 0.5) * D * 0.4, 5.6 + r() * 1.6, D * 0.7, 5 + r() * 4, 64)).map(([x, y]): P2 => [x, Math.min(low, y)]), 0.01, [0, 0, 0.002], { caps: 2 }); if (k % 3 !== 1) { const P = blob((r() - 0.5) * D * 0.6, 1.4 + r() * 3, 1.6 + r() * 2.2, 1 + r() * 1.6, 46), Q = thin(P), mx = P.reduce((a, p) => a + p[0], 0) / P.length, my = P.reduce((a, p) => a + p[1], 0) / P.length; if (lod < 2) b.extrude(edge, Q.map(([x, y]): P2 => [mx + (x - mx) * 1.07, my + (y - my) * 1.09]), 0.014, [0, 0, 0.004], { caps: 2 }); b.extrude(br, Q, 0.012, [0, 0, 0.0105], { caps: 2 }); }
  if (lod < 2) { const x = (r() - 0.5) * D * 0.5, m = b.pal('#6f6a62', 0.6, 0.4); b.cyl(m, 0.09, H * 0.62, [x, H * 0.72, 0.14], { seg: 8 }); b.cyl(m, 0.15, 0.2, [x, H * 1.03 + 0.12, 0.14], { seg: 8 }); b.tube(b.pal('#1d1e1f', 0.8), [[-D / 2, H * 0.55, 0.03], [-D * 0.1, H * 0.53, 0.03], [D * 0.15, H * 0.56, 0.03], [D / 2, H * 0.54, 0.03]], 0.018, { seg: 4 }); }
  if (ivy && hasIvy(k)) { const x = (r() - 0.5) * D * 0.4, h = H * (0.5 + r() * 0.35), g = [b.pal('#33472a', 0.9), b.pal('#3a5028', 0.85), b.pal('#48612f', 0.8)], w = D * 0.42; b.extrude(g[0]!, thin(blob(x, h * 0.4, w * 0.8, h * 0.84, 40)), 0.05, [0, 0, 0.01], { caps: 2 });
    // Leaves like small shields, denser towards the stem, with loose shoots at the rim
    if (lod < 2) for (let i = 0, n = lod ? 480 : 2200; i < n; i++) {
      const a = r() * 6.3, q = Math.sqrt(r()) * (1.02 + 0.12 * Math.sin(a * 5 + k) + 0.08 * Math.sin(a * 11)), px = x + (Math.cos(a) * w * q) / 2, py = h * 0.42 + (Math.sin(a) * h * q) / 2, l = (lod ? 0.24 : 0.135) * (0.7 + 0.6 * r()), t = (r() - 0.5) * 1.5, c = Math.cos(t), e = Math.sin(t), z = 0.07 + r() * 0.1, tip = 0.05 + r() * 0.06;
      if (px < -D / 2 || px > D / 2 || py < 0) continue; const at = (u: number, v: number, d: number): P3 => [px + (u * c - v * e) * l, py + (u * e + v * c) * l, z + d]; b.quad(g[i % 3]!, at(0, -1.1, tip), at(0.95, 0.35, 0.02), at(0, 0.75, 0), at(-0.95, 0.35, 0.02), { tone: 0.75 + r() * 0.6 });
    } }
}
/** Flower pots, a stool and a crate beside a door. Wall behind at z = 0. */
function doorside(b: Build, p: PrefabParams): void {
  const k = num(p, 'seed', 1), n = 3 + (k % 3); b.lod(0, 48, () => { for (let i = 0; i < n; i++) pot(b, [(i - (n - 1) / 2) * 0.36, 0, 0.22 + (i % 2) * 0.06], k * 5 + i); const w = b.timber('#8a6544'); if (k % 2) { b.box(w, [0.36, 0.03, 0.3], [n * 0.2 + 0.3, 0.42, 0.24], { bevel: 0.008 }); for (const x of [-0.14, 0.14]) for (const z of [-0.11, 0.11]) b.box(w, [0.03, 0.42, 0.03], [n * 0.2 + 0.3 + x, 0.21, 0.24 + z], { skip: 'yY' }); } else for (let i = 0; i < 4; i++) for (const z of [0.08, 0.4]) b.box(w, [0.5, 0.07, 0.015], [n * 0.2 + 0.42, 0.06 + i * 0.09, z]); });
}
function pot(b: Build, pos: P3, k: number): void {
  const r = b.ctx.rng(k * 77 + 5), g = b.pal(pick(r, ['#3f5a2c', '#56703a', '#2f4a2b']), 0.7), fl = b.pal(pick(r, ['#b8322f', '#d8574a', '#e3c9d0', '#c44a7a']), 0.6); b.cyl(b.pal(pick(r, ['#9a5a3c', '#8a8378', '#c9c2b0']), 0.85), [0.11, 0.15], 0.27, [pos[0], pos[1] + 0.135, pos[2]], { seg: 9 });
  for (let l = 0; l < 16; l++) { const a = r() * 6.3, e = 0.06 + r() * 0.2, h = 0.3 + r() * 0.35, x = pos[0] + Math.cos(a) * e, z = pos[2] + Math.sin(a) * e; b.box(l % 4 === 0 ? fl : g, [0.09, 0.02, 0.06], [x, pos[1] + h, z], { rot: [r() * 60 - 30, a * 57, r() * 60 - 30], skip: 'xXzZ' }); }
}
/** Washing between two points: cloth that hangs in soft folds. */
export function laundry(b: Build, a: P3, c: P3, seed: number, k = 1): void {
  const r = b.ctx.rng(seed * 31 + 7), L = Math.hypot(c[0] - a[0], c[2] - a[2]), sag = L * 0.035, at = (t: number): P3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t], ux = (c[0] - a[0]) / L, uz = (c[2] - a[2]) / L;
  b.tube(b.pal('#d8d4c8', 0.7), Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.007, { seg: 4 });
  for (let s = 0.35 + r() * 0.3; s < L - 0.7;) {
    const w = (0.35 + r() * 0.75) * k, h = (0.5 + r() * 0.75) * k, col = b.pal(pick(r, ['#e9e4d6', '#d8dfe4', '#e6dcc6', '#a8432f', '#3e5b7a', '#c9a24b', '#5d7a63', '#d8a6a0', '#efeee8']), 0.92), ph = r() * 6, p0 = s;
    b.grid(col, 4, 4, (u, v) => { const p = at((p0 + u * w) / L), f = 0.05 * k * Math.sin(u * 8 + ph) * v + 0.05 * v * v; return [p[0] - uz * f, p[1] - v * h - 0.01, p[2] + ux * f]; }, { double: true, lean: [0, 0.4, 0] }); s += w + 0.06 + r() * 0.35;
  }
}
/** What stands on a flat roof in İstanbul: blue and white water tanks on a frame, dishes, aerials, a shed for the stairs, washing. */
function terrace(b: Build, W: number, D: number, y: number, seed: number, lod: Lod): void {
  const r = b.ctx.rng(seed * 13 + 3), s = seed % 2 ? 1 : -1, z0 = -D + 2.0;
  b.at([s * (W / 2 - 1.75), y, z0], () => { const w = b.tex('beige_wall_001', { tint: '#c9bda8' }); b.box(w, [2.6, 2.4, 2.6], [0, 1.2, 0], { skip: 'yY' }); b.box(b.tuv('clay_roof_tiles_02', { tint: '#c48f78' }), [3.0, 0.1, 3.0], [0, 2.5, 0], { rot: [6, 0, 0] }); b.box(b.pal('#5b3a2a', 0.6), [0.9, 2, 0.05], [-s * 0.2, 1, 1.31]); });
  if (lod < 2) for (let i = 0; i < 2; i++) b.at([-s * (W / 2 - 1.1), y, z0 + 0.2 + i * 1.35], () => { const m = b.pal('#6d7072', 0.6, 0.5); for (const x of [-0.4, 0.4]) for (const z of [-0.4, 0.4]) b.box(m, [0.05, 0.8, 0.05], [x, 0.4, z], { skip: 'yY' }); b.cyl(b.pal(i ? '#d5d6d2' : '#3f6fa3', 0.5), 0.52, 1.15, [0, 1.38, 0], { seg: lod ? 10 : 18, bevel: 0.08 }); b.cyl(b.pal('#2c2f31', 0.6), 0.2, 0.08, [0, 1.99, 0], { seg: 10 }); });
  if (lod) return;
  for (let i = 0; i < 2 + (seed % 3); i++) dish(b, [-W / 2 + 0.9 + r() * (W - 1.8), y, -0.7 - r() * 1.2], 150 + r() * 60, 0.36 + r() * 0.18); antenna(b, [s * (W / 2 - 0.7), y, z0 + 2.4], 2.8);
  if (seed % 2) { const p = b.pal('#8a8d8e', 0.5, 0.6), z = -D * 0.45; for (const x of [-W / 2 + 0.8, W / 2 - 0.8]) b.cyl(p, 0.03, 2.1, [x, y + 1.05, z], { seg: 6 }); laundry(b, [-W / 2 + 0.8, y + 2.05, z], [W / 2 - 0.8, y + 2.05, z], seed); laundry(b, [-W / 2 + 0.8, y + 1.95, z - 0.5], [W / 2 - 0.8, y + 1.95, z - 0.5], seed + 9); }
  else for (let k = 0; k < 4; k++) pot(b, [-W / 2 + 0.6 + k * 0.5, y, -0.55], seed + k);
}

/** A closed row of houses for the slopes further away: walls, windows, cornices and roofs of three to five houses in one piece. */
function row(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 26), D = num(p, 'depth', 11), seed = num(p, 'seed', 1), r = b.rng, parts: { x: number; w: number; n: number; paint: string; flat: boolean; wear: number; h: number }[] = [];
  const m = Math.max(1, Math.round(L / 8.5)); let x = -L / 2; for (let i = 0; i < m; i++) { const w = i === m - 1 ? L / 2 - x : L / m + (r() - 0.5) * 1.6, n = 3 + Math.floor(r() * 3.4); parts.push({ x: x + w / 2, w, n, paint: pick(r, PAINT), flat: r() < 0.45, wear: r(), h: 3.6 + (n - 1) * 3.2 + r() * 0.8 }); x += w; }
  const hb = Array.from({ length: 120 }, () => ({ glow: 0.34 + 0.36 * r(), lit: r() < 0.36, curtain: r() * 0.7, seed: r() }));
  const build = (near: boolean): void => {
    const g = new Windows(b); let q = 0;
    for (const h of parts) b.at([h.x, 0, 0], () => {
      const s = b.tex('beige_wall_001', { tint: h.paint }), side = h.wear < 0.45 ? s : b.tex('beige_wall_001', { tint: h.wear < 0.7 ? '#d2c4b0' : '#c4b6a6' }), H = h.h, cols = Math.max(2, Math.round(h.w / 2.5)), pt = h.w / cols, trim = b.pal('#d3cab6', 0.8);
      for (const [z, f] of [[0, 1], [-D, -1]] as const) b.at([0, 0, z], () => { b.quad(s, [-h.w / 2, -9, 0], [h.w / 2, -9, 0], [h.w / 2, H, 0], [-h.w / 2, H, 0]); for (let k = 0; k < h.n; k++) for (let i = 0; i < cols; i++) { const o = hb[q++ % 120]!; if (!near && (q * 7) % 5 === 0 && !o.lit) continue; const shop = !k && f > 0; g.add(shop ? pt - 0.5 : 1.0, shop ? 2.1 : 1.65, [-h.w / 2 + pt * (i + 0.5), (k ? 3.6 + (k - 1) * 3.2 + 1.65 : 1.6), 0.03], 0, { ...o, panes: [2, k ? 2 : 1], frame: '#d9d2c2', tint: shop ? '#ffd3a0' : hbTint(q), kind: shop ? 'shop' : 'home', lit: shop ? (q * 3) % 4 > 0 : o.lit }); } if (near) { for (let k = 1; k <= h.n; k++) b.box(trim, [h.w, 0.14, 0.12], [0, k === h.n ? H - 0.1 : 3.6 + (k - 1) * 3.2, 0.04], { skip: 'z' }); } b.box(trim, [h.w + 0.1, 0.22, 0.4], [0, H + 0.05, 0.12], { skip: 'z' }); }, [0, f > 0 ? 0 : 180, 0]);
      for (const e of [-1, 1]) b.at([(e * h.w) / 2, 0, -D / 2], () => { b.quad(side, [-D / 2, -9, 0], [D / 2, -9, 0], [D / 2, H, 0], [-D / 2, H, 0]); for (let k = 1; k < h.n; k++) { const o = hb[q++ % 120]!; for (const x of h.wear < 0.5 ? [-D * 0.24, D * 0.2] : [D * 0.12]) if ((q * 5 + k) % 4) g.add(0.8, 1.3, [x, 3.6 + (k - 1) * 3.2 + 1.7, 0.03], 0, { ...o, panes: [1, 2], frame: '#d9d2c2', tint: hbTint(q), kind: 'home' }); if (near) b.box(trim, [D, 0.09, 0.05], [0, 3.6 + (k - 1) * 3.2, 0.01], { skip: 'z' }); } }, [0, e * 90, 0]);
      if (h.flat) { b.quad(b.tex('bitumen', { wetness: 0 }), [-h.w / 2, H, 0], [h.w / 2, H, 0], [h.w / 2, H, -D], [-h.w / 2, H, -D]); for (const [w, xx, z, a] of [[h.w, 0, -0.12, 0], [h.w, 0, -D + 0.12, 0], [D, h.w / 2 - 0.12, -D / 2, 90], [D, -h.w / 2 + 0.12, -D / 2, 90]] as const) b.box(side, [w, 0.8, 0.24], [xx, H + 0.4, z], { rot: [0, a, 0], skip: 'y' }); b.box(side, [2.4, 2.3, 2.6], [h.w * 0.2, H + 1.15, -D * 0.65], { skip: 'y' }); if (near) { b.cyl(b.pal(h.wear > 0.5 ? '#3f6fa3' : '#d5d6d2', 0.5), 0.55, 1.2, [-h.w * 0.25, H + 1.2, -D * 0.7], { seg: 9 }); b.box(b.pal('#6d7072', 0.6, 0.5), [0.9, 0.6, 0.9], [-h.w * 0.25, H + 0.3, -D * 0.7], { skip: 'y' }); dish(b, [h.w * 0.1, H, -1.2], 170, 0.45); } }
      else { const t = b.tuv('clay_roof_tiles_02', { tint: ['#f0b48c', '#dba581', '#c9ae96'][Math.floor(h.wear * 3)]! }), rise = 2.2, X = h.w / 2 + 0.1, y = H + 0.14, sl = Math.hypot(D / 2 + 0.3, rise); for (const f of [1, -1]) { const e = f > 0 ? 0.3 : -D - 0.3; b.quad(t, [-X * f, y, e], [X * f, y, e], [X * f, y + rise, -D / 2], [-X * f, y + rise, -D / 2], { uv: [0, 0, 2 * X, 0, 2 * X, sl, 0, sl] }); } for (const e of [1, -1]) b.mesh(side, [e * h.w / 2, H, 0, e * h.w / 2, H, -D, e * h.w / 2, y + rise, -D / 2], [e, 0, 0, e, 0, 0, e, 0, 0], e > 0 ? [0, 1, 2] : [0, 2, 1]); if (near) b.box(b.tex('red_brick'), [0.8, 1.9, 0.5], [h.w * 0.25, y + rise + 0.1, -D * 0.4]); }
    });
    g.flush();
  };
  b.lod(0, 62, () => build(true)); b.ghost(() => b.lod(62, 1e9, () => build(false)));
  for (const h of parts) b.cbox('concrete', [h.w, h.h + 9 + (h.flat ? 0.8 : 1.2), D], [h.x, (h.h - 9 + (h.flat ? 0.8 : 1.2)) / 2, -D / 2]);
}

export const HOUSE_PREFABS = [
  def('gl_house', ['Galata house', 'Galata evi'], 'urban', [
    pNum('width', ['Width', 'Genişlik'], 8, 5, 20, 0.5), pNum('depth', ['Depth', 'Derinlik'], 12, 6, 20, 0.5), pNum('floors', ['Floors', 'Kat'], 5, 2, 7),
    pSel('style', ['Style', 'Tarz'], 'levant', { levant: ['Bay window', 'Cumbalı'], classic: ['Balconies', 'Balkonlu'], brick: ['Brick', 'Tuğla'], bank: ['Bank', 'Banka'], plain: ['1960s', '1960’lar'] }),
    pSel('roof', ['Roof', 'Çatı'], 'tile', { tile: ['Tiles', 'Kiremit'], terrace: ['Terrace', 'Teras'], cafe: ['Open terrace', 'Boş teras'] }), pNum('paint', ['Paint', 'Boya'], 1, 1, 8), pBool('clear', ['No awnings', 'Tentesiz'], false), pBool('ivy', ['Ivy', 'Sarmaşık'], true), pLit(0.45), pSeed(),
    pNum('look', ['Variant', 'Çeşit'], 0, 0, 999), pNum('open', ['Open sides (1 left, 2 right, +4/+8 free)', 'Açık yanlar (1 sol, 2 sağ, +4/+8 boş)'], 0, 0, 15),
  ], house, ['old town']),
  def('gl_doorside', ['Pots beside a door', 'Kapı önü saksıları'], 'urban', [pSeed()], doorside, ['old town']),
  def('gl_row', ['Row of houses', 'Ev sırası'], 'urban', [pNum('length', ['Length', 'Uzunluk'], 26, 6, 40, 0.5), pNum('depth', ['Depth', 'Derinlik'], 11, 6, 16, 0.5), pSeed()], row, ['old town']),
];
export type { P2 };
